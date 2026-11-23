/**
 * Android pane handlers — the RPC surface of `android-pane-manager`.
 *
 * The same four verbs the browser pane answers, with the same rule about who receives frames:
 * `stream-start` subscribes **the calling client**, and frames travel on `stream-frame` to that
 * one client and nobody else. A phone screen is somebody's screen.
 *
 * These live in Electron main because the phone hangs off this machine — see the manager's
 * header for why that makes this a pane and not a device link.
 */

import {
  RPC_CHANNELS,
  type AndroidInputResult,
  type AndroidPaneRecordStart,
  type AndroidPaneRecordStop,
  type AndroidStreamInput,
  type AndroidStreamStartRequest,
} from "../../shared/types";
import { pushTyped, type RpcServer } from "@craft-agent/server-core/transport";
import type { HandlerDeps } from "./handler-deps";
import { androidPaneManager } from "../android-pane-manager";
import { AndroidInputError } from "../android-helper";
import { getPersonRecordsDir } from "../person-records";

/** The person's record button has a ceiling like every other recording (the command's own). */
const PERSON_RECORDING_TTL_MS = 10 * 60_000;

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.androidPane.STATUS,
  RPC_CHANNELS.androidPane.DIAGNOSE,
  RPC_CHANNELS.androidPane.SETUP_HELPER,
  RPC_CHANNELS.androidPane.STREAM_START,
  RPC_CHANNELS.androidPane.STREAM_STOP,
  RPC_CHANNELS.androidPane.STREAM_INPUT,
  RPC_CHANNELS.androidPane.RECORD_START,
  RPC_CHANNELS.androidPane.RECORD_STOP,
];

export function registerAndroidHandlers(
  server: RpcServer,
  _deps: HandlerDeps,
): void {
  // A phone's pointer changing hands concerns every pane watching it, in every window: an agent
  // taking it must lock the person's pane, and an agent finishing must unlock it.
  androidPaneManager.setControlListener((event) => {
    pushTyped(
      server,
      RPC_CHANNELS.androidPane.CONTROL_CHANGED,
      { to: "all" },
      event,
    );
  });
  // The phone's keyboard is shared property: whoever holds it, every pane showing that phone should
  // say the same thing about it.
  androidPaneManager.setStateListener((event) => {
    pushTyped(server, RPC_CHANNELS.androidPane.STATE_CHANGED, { to: "all" }, event);
  });
  // Availability changes are global too: a pane in any window has to hear that the phone it was
  // showing was unplugged, or that the one it was waiting for came back.
  androidPaneManager.setDeviceListener((event) => {
    pushTyped(
      server,
      RPC_CHANNELS.androidPane.DEVICES_CHANGED,
      { to: "all" },
      event,
    );
  });

  server.handle(RPC_CHANNELS.androidPane.STATUS, async () =>
    androidPaneManager.status(),
  );
  server.handle(RPC_CHANNELS.androidPane.DIAGNOSE, async () =>
    androidPaneManager.diagnose(),
  );
  server.handle(
    RPC_CHANNELS.androidPane.SETUP_HELPER,
    async (_ctx, serial: string) => androidPaneManager.setupHelper(serial),
  );

  server.handle(
    RPC_CHANNELS.androidPane.STREAM_START,
    async (ctx, input: AndroidStreamStartRequest) => {
      const clientId = ctx.clientId;
      return await androidPaneManager.start({
        serial: input?.serial,
        clientId,
        onFrame: (frame) =>
          pushTyped(
            server,
            RPC_CHANNELS.androidPane.STREAM_FRAME,
            { to: "client", clientId },
            frame,
          ),
        onEnded: (streamId, reason) =>
          pushTyped(
            server,
            RPC_CHANNELS.androidPane.STREAM_ENDED,
            { to: "client", clientId },
            streamId,
            reason,
          ),
      });
    },
  );

  server.handle(
    RPC_CHANNELS.androidPane.STREAM_STOP,
    async (_ctx, streamId: string) => {
      // One stream belongs to the client that opened it; closing it gives that capture back.
      await androidPaneManager.stop(streamId);
    },
  );

  server.handle(
    RPC_CHANNELS.androidPane.RECORD_START,
    async (ctx, streamId: string): Promise<AndroidPaneRecordStart> => {
      // The pane records the picture it opened — not somebody else's stream.
      if (!androidPaneManager.ownsStream(streamId, ctx.clientId)) {
        return { started: false, reason: "no-capture" };
      }
      const started = await androidPaneManager.startRecording(streamId, {
        dir: getPersonRecordsDir(),
        ttlMs: PERSON_RECORDING_TTL_MS,
        // A person pressing Record is a deliberate start; asking for a key frame now keeps even
        // a short recording from being an empty file, even when an agent currently holds the pointer.
        requestKeyframe: true,
      });
      if (!started.started) {
        return {
          started: false,
          reason: started.reason === "already-recording" ? "already-recording" : "no-capture",
        };
      }
      return {
        started: true,
        file: started.recording.file,
        startedAt: started.recording.startedAt,
        ttlMs: PERSON_RECORDING_TTL_MS,
      };
    },
  );

  server.handle(
    RPC_CHANNELS.androidPane.RECORD_STOP,
    async (ctx, streamId: string): Promise<AndroidPaneRecordStop | null> => {
      if (!androidPaneManager.ownsStream(streamId, ctx.clientId)) return null;
      const finished = await androidPaneManager.stopRecording(streamId, "asked");
      if (!finished) return null;
      return {
        files: finished.files.map(({ file, seconds, bytes }) => ({ file, seconds, bytes })),
        seconds: finished.seconds,
        reason: finished.reason,
      };
    },
  );

  server.handle(
    RPC_CHANNELS.androidPane.OPEN_TEXT_SETUP,
    async (_ctx, serial: string) => androidPaneManager.openTextSetup(serial),
  );

  server.handle(
    RPC_CHANNELS.androidPane.OPEN_ACCESSIBILITY_SETTINGS,
    async (_ctx, serial: string) => androidPaneManager.openAccessibilitySettings(serial),
  );

  server.handle(
    RPC_CHANNELS.androidPane.OPEN_IME_SETTINGS,
    async (_ctx, serial: string) => androidPaneManager.openImeSettings(serial),
  );

  server.handle(
    RPC_CHANNELS.androidPane.STREAM_INPUT,
    async (
      _ctx,
      streamId: string,
      events: AndroidStreamInput[],
    ): Promise<AndroidInputResult> => {
      // A pointer burst arrives as a batch; the order is the gesture, so they are applied in it.
      for (const event of Array.isArray(events) ? events : []) {
        try {
          await androidPaneManager.input(streamId, event);
        } catch (error) {
          void error;
          // A refused write is an answer, not a fault: the pane turns the case into its own words
          // instead of showing the host's English to someone reading a Chinese interface.
          if (error instanceof AndroidInputError) {
            return { refusal: error.refusal, detail: error.message };
          }
          throw error;
        }
      }
      // A paste replaced whatever the phone had on its clipboard; the pane says so once.
      return androidPaneManager.takePasted(streamId)
        ? { refusal: null, via: "paste" }
        : { refusal: null };
    },
  );
}
