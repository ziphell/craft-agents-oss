/**
 * Desktop pane handlers — the RPC surface of `desktop-pane-manager`.
 *
 * Same rules as the browser and phone panes: `stream-start` subscribes the calling client and
 * frames travel on `stream-frame` to that one client only. A desktop is somebody's screen.
 */

import { networkInterfaces } from "node:os";
import {
  RPC_CHANNELS,
  type DesktopStreamInput,
} from "../../shared/types";
import { pushTyped, type RpcServer } from "@craft-agent/server-core/transport";
import type { HandlerDeps } from "./handler-deps";
import { desktopPaneManager } from "../desktop-pane-manager";

/** Whether a socket address belongs to this machine (loopback or one of its interfaces). */
function isThisMachine(address: string | null | undefined): boolean {
  if (!address) return false;
  const normalize = (value: string) => (value.startsWith("::ffff:") ? value.slice(7) : value);
  const peer = normalize(address);
  if (peer === "127.0.0.1" || peer === "::1") return true;
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (normalize(entry.address) === peer) return true;
    }
  }
  return false;
}

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.desktopPane.STREAM_START,
  RPC_CHANNELS.desktopPane.STREAM_STOP,
  RPC_CHANNELS.desktopPane.STREAM_INPUT,
];

export function registerDesktopHandlers(
  server: RpcServer,
  deps: HandlerDeps,
): void {
  server.handle(
    RPC_CHANNELS.desktopPane.STREAM_START,
    async (ctx) => {
      const clientId = ctx.clientId;
      // A local window watches this machine's own screen, so the stream captures the pane
      // itself. Hand the manager that window so injected input landing on it can be dropped
      // instead of looping through the pane's own handlers. A remote client has no local
      // window to guard (and its coordinates are not ours to resolve).
      const local = !ctx.clientId || (server.isLocalClient?.(ctx.clientId) ?? true);
      const viewerWindow =
        local && typeof ctx.webContentsId === "number"
          ? deps.windowManager?.getWindowByWebContentsId(ctx.webContentsId) ?? null
          : null;
      return await desktopPaneManager.start({
        clientId,
        viewerWindow,
        // The WebUI is a browser client, so it has no Electron window to hand over — but when
        // the browser runs on this same machine it still sits on the screen it streams. Treat it
        // like the local window (read-only) so it cannot drive itself.
        viewerOnHost: local || isThisMachine(ctx.remoteAddress),
        onFrame: (frame) =>
          pushTyped(
            server,
            RPC_CHANNELS.desktopPane.STREAM_FRAME,
            { to: "client", clientId },
            frame,
          ),
        onEnded: (streamId, reason) =>
          pushTyped(
            server,
            RPC_CHANNELS.desktopPane.STREAM_ENDED,
            { to: "client", clientId },
            streamId,
            reason,
          ),
        onState: (event) =>
          pushTyped(
            server,
            RPC_CHANNELS.desktopPane.STREAM_STATE,
            { to: "client", clientId },
            event,
          ),
      });
    },
  );

  server.handle(
    RPC_CHANNELS.desktopPane.STREAM_STOP,
    async (ctx, streamId: string) => {
      // One stream belongs to the client that opened it; closing it gives the lease back.
      if (!desktopPaneManager.ownsStream(streamId, ctx.clientId)) return;
      await desktopPaneManager.stop(streamId);
    },
  );

  server.handle(
    RPC_CHANNELS.desktopPane.STREAM_INPUT,
    async (ctx, streamId: string, events: DesktopStreamInput[]) => {
      if (!desktopPaneManager.ownsStream(streamId, ctx.clientId)) {
        throw new Error("That desktop stream belongs to another client.");
      }
      await desktopPaneManager.input(streamId, events);
    },
  );
}
