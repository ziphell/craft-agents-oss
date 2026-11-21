/**
 * Copy shared by the phone surfaces.
 *
 * adb's states and the reasons a phone cannot be driven arrive as tokens and English sentences.
 * The settings check, the top-bar menu and the pane all describe the same phone, so they take the
 * wording from here instead of each writing its own — the same device read as "未授权" in one place
 * and "unauthorized" in another is the copy equivalent of a bug.
 */

import type { TFunction } from 'i18next'
import type { AndroidPaneStatus } from '../../../shared/types'

/** `adb devices` state, in the person's language. */
export function deviceStateLabel(state: string, t: TFunction): string {
  if (state === 'device') return t('settings.android.state.device', '已连接')
  if (state === 'unauthorized') return t('settings.android.state.unauthorized', '未授权')
  if (state === 'offline') return t('settings.android.state.offline', '离线')
  return t('settings.android.state.unavailable', '不可用')
}

/** Why no phone can be driven, as one sentence — or `null` when there is no such reason. */
export function paneProblemText(
  kind: AndroidPaneStatus['problemKind'],
  t: TFunction,
): string | null {
  if (kind === 'adb') {
    return t('androidPane.problemAdb', '未找到 adb，请安装 Android platform-tools 后重试')
  }
  if (kind === 'unauthorized') {
    return t('androidPane.problemUnauthorized', '手机已连接但未授权，请在手机上允许 USB 调试')
  }
  if (kind === 'no-device') {
    return t('androidPane.problemNoDevice', '未检测到手机，请用 USB 连接并允许 USB 调试')
  }
  return null
}
