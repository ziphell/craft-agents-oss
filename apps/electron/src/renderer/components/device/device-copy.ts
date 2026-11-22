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
        '手机端无障碍助手未就绪，本次文字未送达。请重试；若持续失败，请在手机的无障碍设置中重新启用 Craft Helper。',
      )
    case 'helper-outdated':
      return t(
        'androidPane.refusal.helperOutdated',
        '手机上的无障碍助手版本过低，缺少本应用需要的能力，文字未能送达。升级它即可恢复。',
      )
    case 'asleep':
      return t('androidPane.refusal.asleep', '手机屏幕已熄灭，输入未送达。请先唤醒屏幕。')
    case 'mistouch':
      return t(
        'androidPane.refusal.mistouch',
        '手机处于防误触模式（屏幕顶部被遮挡），注入事件均被丢弃。请解除遮挡后重试。',
      )
    case 'ime-window':
      return t(
        'androidPane.refusal.imeWindow',
        '输入法窗口挡在最前，未送达；已尝试关闭该窗口但未成功。请在手机上结束它后重试。',
      )
    case 'no-focus':
      return t('androidPane.refusal.noFocus', '手机上没有正在接收文字的输入框。请先在画面里选中要输入的位置。')
    case 'field-refuses':
      return t(
        'androidPane.refusal.fieldRefuses',
        '当前输入框不接受直接写入，浏览器地址栏等由应用自行绘制的输入框属此类。可改用英文，或改用手机上的输入法。',
      )
    default:
      return t('androidPane.refusal.refused', '手机拒绝了本次输入，原因未能确定。')
  }
}
