/**
 * Loop mode — one conversation keeps working toward the person's goal on its own.
 *
 * There is no state file: after a turn ends naturally, the server forks the conversation into
 * a hidden judge session, appends the requirement below and reads one verdict line from it.
 * The main agent never sees the verdict protocol — only the judge does, and when the goal is
 * not done the verdict's note is fed back as the next round's instruction.
 */

/** Automatic continuation rounds allowed before the loop stops and waits for the person. */
export const LOOP_MAX_ROUNDS = 10;

export type LoopVerdict = 'done' | 'continue' | 'blocked';

/** The three verdict lines — read by the model in the judge prompt. */
export const LOOP_VERDICT_RULES = [
  '`LOOP: DONE` — the goal is achieved and checked',
  '`LOOP: CONTINUE — <what is still left to do>` — work remains and can still be done',
  '`LOOP: BLOCKED — <what only the person can provide>` — you cannot proceed without the person',
] as const;

const VERDICT_RE = /^[\s>*_`#-]*LOOP:\s*(DONE|CONTINUE|BLOCKED)\b(?:[ \t]*[—:-]+[ \t]*([^\n]*))?/i;

export interface LoopVerdictLine {
  verdict: LoopVerdict;
  /** The text after the dash on a CONTINUE/BLOCKED line, when the judge wrote one. */
  note?: string;
}

/**
 * Read the verdict from a judge reply: the last `LOOP: …` line wins, tolerant of markdown
 * wrappers around it. `null` when the reply carried none.
 */
export function parseLoopVerdict(text: string | undefined | null): LoopVerdictLine | null {
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const match = VERDICT_RE.exec(lines[i]!);
    if (!match) continue;
    const verdict = match[1]!.toLowerCase() as LoopVerdict;
    const note = match[2]?.trim();
    return note ? { verdict, note } : { verdict };
  }
  return null;
}

/**
 * The instruction appended inside the hidden judge fork. It asks for a judgement only — no
 * tools are executed in that session, and the reply is read for its verdict line.
 */
export function buildLoopJudgePrompt(): string {
  return [
    '<loop-judge>',
    'You are not continuing the work. Decide whether the goal — what the person asked for in this conversation (their most recent request) — is fully achieved, using the conversation above and the assistant\'s last reply.',
    'Do not call any tools and do not modify anything; answer in text only.',
    'Reply with exactly one verdict line of its own, with no other text before or after it:',
    ...LOOP_VERDICT_RULES,
    'Use `LOOP: DONE` only when the result actually meets the goal; use `LOOP: CONTINUE` when work remains that can still be done; use `LOOP: BLOCKED` when you cannot proceed without something only the person can provide, and name it.',
    '</loop-judge>',
  ].join('\n');
}

/**
 * The system message that starts the next round of the main conversation. It carries the
 * round number and — when the judge named it — what is still left; the verdict protocol stays
 * out of the main agent's context.
 */
export function buildLoopContinuePrompt(round: number, maxRounds: number, note?: string): string {
  const isLastRound = round >= maxRounds;
  const lines = [
    `<loop round="${round}" of="${maxRounds}">`,
    'The goal is not done yet — keep working on it. Do not ask the person whether to continue.',
    ...(note ? [`Still left to do: ${note}`] : []),
    ...(isLastRound
      ? ['This is the last round: do what you can, then wrap up with a clear summary of the result and what is still left.']
      : []),
    'Before you stop, confirm the goal against the real result: run the check, read the output, look at the files. Never assume it worked.',
    'If only the person can provide something you need (a credential, a login, or a choice only they can make), stop and say clearly what you need.',
    '</loop>',
  ];
  return lines.join('\n');
}
