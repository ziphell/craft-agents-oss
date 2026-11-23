/**
 * `android_tool` — the phone door, as a Claude-SDK tool.
 *
 * Its own door, like `computer_tool`: this drives the phone attached to **this** machine, which is
 * a pane here, not a `device` (that word means another Electron install lending itself).
 *
 * Brought in when Settings → Tools → *Android phone* is on, and kept in the list until the next
 * compaction after it is turned off (the call itself refuses in the meantime). A phone that is not
 * attached also refuses by name rather than disappearing, because "the person turned it off" and
 * "nothing is plugged in" are different answers and the second one is worth a sentence.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk'
import { TOOL_DESCRIPTIONS, AndroidToolSchema } from '@craft-agent/session-tools-core'
import { executeAndroidToolCommand } from './android-commands.ts'
import type { AndroidPaneFns } from './android-pane-fns.ts'
import { getAndroidUseEnabled } from '../config/storage.ts'

export interface AndroidToolOptions {
  sessionId: string
  workspaceRootPath?: string
  /** Read at execution time: the device comes and goes with a cable. */
  getAndroidPaneFns: () => Promise<AndroidPaneFns | undefined>
}

type ToolResult = {
  content: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mimeType: string }
  >
  isError?: boolean
}

function errorResult(message: string): ToolResult {
  return { content: [{ type: 'text', text: `[ERROR] ${message}` }], isError: true }
}

export function createAndroidTools(options: AndroidToolOptions) {
  return [
    tool(
      'android_tool',
      TOOL_DESCRIPTIONS.android_tool,
      // The same zod-v3/v4 variance bridge `registryTool` uses in session-scoped-tools.ts.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      AndroidToolSchema.shape as any,
      async (input) => {
        // The door stays in the tool list until the next compaction, but the switch is still the
        // answer: a call made after it was turned off must be refused, not routed to the phone.
        if (!getAndroidUseEnabled()) {
          return errorResult('The phone door is turned off in Settings → Tools → Android phone.')
        }
        const args = input as { command?: string | string[] }
        let fns: AndroidPaneFns | undefined
        try {
          fns = await options.getAndroidPaneFns()
        } catch (error) {
          return errorResult(error instanceof Error ? error.message : String(error))
        }
        if (!fns) {
          return errorResult(
            'The phone door is not available on this host. It needs the Craft Agent desktop app ' +
              'with a phone attached over USB.',
          )
        }
        try {
          const result = await executeAndroidToolCommand({
            command: args.command ?? '',
            fns,
            sessionId: options.sessionId,
            ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
          })
          const content: ToolResult['content'] = [{ type: 'text', text: result.output }]
          const images = result.images ?? (result.image ? [result.image] : [])
          for (const image of images) {
            content.push({ type: 'image', data: image.data, mimeType: image.mimeType })
          }
          return { content, isError: false }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          return errorResult(`android_tool failed: ${message}`)
        }
      },
    ),
  ]
}
