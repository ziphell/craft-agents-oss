/**
 * The mind-map door (`xmind_tool`).
 *
 * A `.xmind` is a file, not a reply: a workbook a person opens in XMind, edits, and hands on.
 * The tool is how an agent reads one, creates one, and changes one without ever writing the zip's
 * JSON by hand. The reading, writing and guard live in `xmind-commands.ts`; this file is the
 * tool-shaped front so the Claude and Pi adapters see the same schema and the same brief.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { TOOL_DESCRIPTIONS } from '@craft-agent/session-tools-core'
import { executeXmindToolCommand } from './xmind-commands.ts'

type ToolResult = {
  content: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mimeType: string }
  >
  isError?: boolean
}

export interface XmindToolOptions {
  /** Where a relative path counts from — the session's working directory. */
  workspaceRootPath?: string
  /** Live read: the conversation's project binding can change during its life. */
  getSessionInfo?: () => { projectId?: string; workingDirectory?: string } | null
  /** The session whose files these are, when the command needs its content root. */
  sessionId?: string
}

const COMMAND_DESCRIPTION =
  'Mind-map command as a string (e.g., "outline mind/plan.xmind") or array (e.g., ["apply", "mind/plan.xmind", "--ops", "ops.json"]). One command per call — batches are not supported here.'

export function createXmindTools(options: XmindToolOptions = {}) {
  return [
    tool(
      'xmind_tool',
      TOOL_DESCRIPTIONS.xmind_tool,
      { command: z.union([z.string(), z.array(z.string())]).describe(COMMAND_DESCRIPTION) },
      async (args) => {
        try {
          const session = options.getSessionInfo?.()
          const result = await executeXmindToolCommand({
            command: args.command,
            workspaceRootPath: options.workspaceRootPath,
            ...(options.sessionId ? { sessionId: options.sessionId } : {}),
            ...(session?.projectId ? { projectId: session.projectId } : {}),
            ...(session?.workingDirectory
              ? { sessionWorkingDirectory: session.workingDirectory }
              : {}),
          })
          // `render` puts the map in the reply: the point of looking at a picture is that a model
          // can see it, and a path it cannot see is not that.
          if (result.image) {
            return {
              content: [
                { type: 'text' as const, text: result.output },
                {
                  type: 'image' as const,
                  data: result.image.data,
                  mimeType: result.image.mimeType,
                },
              ],
            }
          }
          return success(result.output)
        } catch (error) {
          return errorResult(error instanceof Error ? error.message : String(error))
        }
      },
    ),
  ]
}

function success(text: string): ToolResult {
  return { content: [{ type: 'text', text }] }
}

function errorResult(message: string): ToolResult {
  return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true }
}
