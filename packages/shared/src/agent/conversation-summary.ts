import type { RecoveryMessage } from './core/index.ts';

const MAX_MESSAGE_CHARS = 500;
const MAX_TRANSCRIPT_CHARS = 12_000;

export interface ConversationSummaryOptions {
  maxMessageChars?: number;
  maxTranscriptChars?: number;
}

export function buildConversationSummaryTranscript(
  messages: RecoveryMessage[],
  options?: ConversationSummaryOptions,
): string {
  const maxMessageChars = options?.maxMessageChars ?? MAX_MESSAGE_CHARS;
  const maxTranscriptChars = options?.maxTranscriptChars ?? MAX_TRANSCRIPT_CHARS;

  const transcript = messages
    .map((message) => `${message.type === 'user' ? 'User' : 'Assistant'}: ${message.content.slice(0, maxMessageChars)}`)
    .join('\n\n');

  return transcript.slice(0, maxTranscriptChars);
}

export function buildConversationSummaryPrompt(messages: RecoveryMessage[]): string | null {
  if (messages.length === 0) return null;

  const transcript = buildConversationSummaryTranscript(messages);
  if (!transcript) return null;

  return (
    'Summarize this conversation concisely. Preserve: key decisions, ongoing tasks, ' +
    `technical context, and the user's current goal. Be specific, not generic.\n\n${transcript}`
  );
}

export async function generateConversationSummary(
  messages: RecoveryMessage[],
  runMiniCompletion: (prompt: string) => Promise<string | null>,
): Promise<string | null> {
  const prompt = buildConversationSummaryPrompt(messages);
  if (!prompt) return null;
  return runMiniCompletion(prompt);
}

export function buildTransferredSessionContext(summary: string): string {
  return buildCarriedContext({ kind: 'transfer', summary });
}

/** Why a conversation starts with a summary in front of it. */
export type CarriedContextKind = 'transfer' | 'reset';

export interface CarriedContext {
  kind: CarriedContextKind;
  summary: string;
}

/**
 * The hidden block a summarized conversation starts with.
 *
 * Two ways to arrive with prior context, and they must not say the same thing: a **transfer**
 * moved the work from another workspace, while a **reset** kept the same session and folded the
 * earlier conversation into a summary. The transfer wording is unchanged so existing handoffs read
 * exactly as before.
 */
export function buildCarriedContext(carried: CarriedContext): string {
  if (carried.kind === 'reset') {
    return `<carried_context>
This conversation was reset, and the one before it was summarized first. Treat the summary below
as prior context for this turn. The earlier conversation is still in this session's history and can
be switched back to.

${carried.summary}
</carried_context>`;
  }

  return `<session_transfer_summary>
This session was transferred from another workspace. The original conversation was summarized before transfer.
Use the summary below as prior context for the next turn.

${carried.summary}
</session_transfer_summary>`;
}
