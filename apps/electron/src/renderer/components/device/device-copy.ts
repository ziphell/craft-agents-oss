/**
 * Copy shared by the phone surfaces.
 *
 * adb's states and the reasons a phone cannot be driven arrive as tokens and English sentences.
 * The settings check, the top-bar menu and the pane all describe the same phone, so they take the
 * wording from here instead of each writing its own — the same device read as "未授权" in one place
 * and "unauthorized" in another is the copy equivalent of a bug.
 */

import type { TFunction } from 'i18next'
import type { AndroidInputRefusal, AndroidPaneStatus } from '../../../shared/types'

/** `adb devices` state, in the person's language. */
export function deviceStateLabel(state: string, t: TFunction): string {
  if (state === 'device') return t('settings.android.state.device')
  if (state === 'unauthorized') return t('settings.android.state.unauthorized')
  if (state === 'offline') return t('settings.android.state.offline')
  return t('settings.android.state.unavailable')
}

/** Why no phone can be driven, as one sentence — or `null` when there is no such reason. */
export function paneProblemText(
  kind: AndroidPaneStatus['problemKind'],
  t: TFunction,
): string | null {
  if (kind === 'adb') {
    return t('androidPane.problemAdb')
  }
  if (kind === 'unauthorized') {
    return t('androidPane.problemUnauthorized')
  }
  if (kind === 'no-device') {
    return t('androidPane.problemNoDevice')
  }
  return null
}

/**
 * Why the phone would not take the text, in the person's language.
 *
 * The host classifies (`AndroidInputRefusal`) and writes its own account for the log and for the
 * agent; this is the half a person reads. Each case asks for something different — wake it, move
 * what covers it, close the dialog, tap a field first — so none of them say "please try again".
 */
export function inputRefusalText(refusal: AndroidInputRefusal, t: TFunction): string {
  switch (refusal) {
    case 'helper-not-ready':
      return t(
        'androidPane.refusal.helperNotReady',
      )
    case 'helper-outdated':
      return t(
        'androidPane.refusal.helperOutdated',
      )
    case 'asleep':
      return t('androidPane.refusal.asleep')
    case 'mistouch':
      return t(
        'androidPane.refusal.mistouch',
      )
    case 'ime-window':
      return t(
        'androidPane.refusal.imeWindow',
      )
    case 'no-focus':
      return t('androidPane.refusal.noFocus')
    case 'field-refuses':
      return t(
        'androidPane.refusal.fieldRefuses',
      )
    default:
      return t('androidPane.refusal.refused')
  }
}
