/**
 * The phone each conversation drives, as the prompt needs it.
 *
 * A module-level map keyed by session, beside the browser-profile state: the volatile context
 * builder reads it once per turn, and the host writes it when a turn starts. It is deliberately
 * not in the system prompt — the phone comes and goes with a cable, and re-stamping the cached
 * prefix on every swap is what issue #862 is about.
 *
 * The stored `Session.androidSerial` remains the truth. This state is only how the turn's answer
 * is described to the model: which phone it drives, why it moved, or why nothing can be driven.
 */

/** One attached phone, for the "the bound one is gone, here is what is attached" answer. */
export interface AndroidPhoneChoice {
  serial: string
  model: string | null
}

export interface AndroidPhonePromptState {
  /** The serial this conversation drives (the stored one, or the one this turn switched to). */
  serial: string
  model?: string | null
  /** One-shot: the previous phone was not attached, so this turn's start moved the binding. */
  changedFrom?: string
  /** The bound phone is attached but not usable — its adb state, e.g. `unauthorized`. */
  problem?: string
  /**
   * The bound phone is not attached. `serial` stays the old value (the choice is kept), and
   * `attached` lists what could be chosen instead.
   */
  missing?: string
  attached?: AndroidPhoneChoice[]
}

const states = new Map<string, AndroidPhonePromptState>()

/**
 * Record what this turn drives.
 *
 * An unannounced switch from an earlier write survives a later update, so a turn never loses the
 * "it moved" fact just because another write landed before the prompt was built.
 */
export function setAndroidPhonePromptState(
  sessionId: string,
  state: AndroidPhonePromptState,
): void {
  const current = states.get(sessionId)
  // The first unannounced source wins: two swaps before a turn read as "old → current", not as
  // the last hop of a chain the model never saw.
  const changedFrom = current?.changedFrom ?? state.changedFrom
  states.set(sessionId, {
    serial: state.serial,
    ...(state.model ? { model: state.model } : {}),
    ...(changedFrom ? { changedFrom } : {}),
    ...(state.problem ? { problem: state.problem } : {}),
    ...(state.missing ? { missing: state.missing } : {}),
    ...(state.attached ? { attached: state.attached } : {}),
  })
}

export function getAndroidPhonePromptState(sessionId: string): AndroidPhonePromptState | undefined {
  return states.get(sessionId)
}

/**
 * The switch this session has not announced yet, if there is one.
 *
 * Consuming rather than reading: the note belongs to the first turn after the switch, and a turn
 * that repeated it would claim the phone moved again.
 */
export function consumeAndroidPhoneChange(
  sessionId: string,
): { from: string; to: string } | null {
  const current = states.get(sessionId)
  if (!current?.changedFrom) return null
  const from = current.changedFrom
  const next = { ...current }
  delete next.changedFrom
  states.set(sessionId, next)
  return { from, to: current.serial }
}

/** The conversation is gone — so is what it was driving. */
export function clearAndroidPhonePromptState(sessionId: string): void {
  states.delete(sessionId)
}
