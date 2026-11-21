/**
 * AndroidControlSettingsPage
 *
 * The phone switch, plus the device check that tells a person why the phone is not usable.
 *
 * The check is deliberately independent of the switch: a cable, an unauthorized debugging prompt
 * or a disabled developer option is worth diagnosing before handing the agent the phone. It asks
 * the main process (`androidPane.diagnose`) because adb and the USB device live on this machine.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  RefreshCw,
  Smartphone,
  XCircle,
} from 'lucide-react'
import { PanelHeader } from '@/components/app-shell/PanelHeader'
import { ScrollArea } from '@/components/ui/scroll-area'
import { HeaderMenu } from '@/components/ui/HeaderMenu'
import { routes } from '@/lib/navigate'
import type { DetailsPageMeta } from '@/lib/navigation-registry'
import type { AndroidDiagnostics } from '../../../shared/types'
import { SettingsSection, SettingsCard, SettingsToggle } from '@/components/settings'
import { cn } from '@/lib/utils'

export const meta: DetailsPageMeta = {
  navigator: 'settings',
  slug: 'android',
}

type Tone = 'ok' | 'warn' | 'error' | 'unknown'

interface Check {
  id: string
  label: string
  tone: Tone
  detail: string
}

const TONE_ICON = {
  ok: CheckCircle2,
  warn: AlertTriangle,
  error: XCircle,
  unknown: HelpCircle,
} as const

const TONE_CLASS: Record<Tone, string> = {
  ok: 'text-emerald-600 dark:text-emerald-400',
  warn: 'text-amber-600 dark:text-amber-400',
  error: 'text-destructive',
  unknown: 'text-muted-foreground',
}

function deviceStateLabel(state: string, t: TFunction): string {
  if (state === 'device') return t('settings.android.state.device', '已连接')
  if (state === 'unauthorized') return t('settings.android.state.unauthorized', '未授权')
  if (state === 'offline') return t('settings.android.state.offline', '离线')
  return state
}

export default function AndroidControlSettingsPage() {
  const { t } = useTranslation()
  const stateLabel = useCallback((state: string) => deviceStateLabel(state, t), [t])
  const [enabled, setEnabled] = useState(false)
  const [diagnostics, setDiagnostics] = useState<AndroidDiagnostics | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const runningRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const value = await window.electronAPI.getAndroidUseEnabled()
        if (!cancelled) setEnabled(value)
      } catch (cause) {
        console.error('Failed to load Android control setting:', cause)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const runCheck = useCallback(async () => {
    if (runningRef.current) return
    runningRef.current = true
    setChecking(true)
    setError(null)
    try {
      const result = await window.electronAPI.androidPane.diagnose()
      setDiagnostics(result)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      runningRef.current = false
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    void runCheck()
    // Plugging a phone in answers "did the cable work?" on its own, without a second click.
    return window.electronAPI.androidPane.onDevicesChanged(() => {
      void runCheck()
    })
  }, [runCheck])

  const handleEnabledChange = useCallback(async (next: boolean) => {
    setEnabled(next)
    await window.electronAPI.setAndroidUseEnabled(next)
  }, [])

  const checks: Check[] = []
  if (diagnostics) {
    // adb itself
    if (!diagnostics.adbAvailable) {
      checks.push({
        id: 'adb',
        label: t('settings.android.check.adb', 'adb 工具'),
        tone: 'error',
        detail: t(
          'settings.android.check.adbMissing',
          '未找到 adb，请安装 Android platform-tools 后重新检测',
        ),
      })
    } else if (diagnostics.adbProblem) {
      checks.push({
        id: 'adb',
        label: t('settings.android.check.adb', 'adb 工具'),
        tone: 'error',
        detail: diagnostics.adbProblem,
      })
    } else {
      checks.push({
        id: 'adb',
        label: t('settings.android.check.adb', 'adb 工具'),
        tone: 'ok',
        detail: diagnostics.adbVersion
          ? t('settings.android.check.adbOk', '可用 · {{version}}', {
              version: diagnostics.adbVersion,
            })
          : t('settings.android.check.adbReady', '可用'),
      })
    }

    // USB presence
    const attached = diagnostics.devices.length
    checks.push({
      id: 'usb',
      label: t('settings.android.check.usb', 'USB 连接'),
      tone: attached > 0 ? 'ok' : 'error',
      detail:
        attached > 0
          ? t('settings.android.check.usbFound', '检测到 {{count}} 台设备', { count: attached })
          : t(
              'settings.android.check.usbNone',
              '未检测到设备 —— 用数据线连接手机并允许 USB 调试',
            ),
    })

    // USB debugging authorization
    const authorized = diagnostics.devices.filter((device) => device.state === 'device')
    const pending = diagnostics.devices.some((device) => device.state === 'unauthorized')
    checks.push({
      id: 'authorization',
      label: t('settings.android.check.auth', 'USB 调试授权'),
      tone: authorized.length > 0 ? 'ok' : pending ? 'warn' : 'unknown',
      detail:
        authorized.length > 0
          ? t('settings.android.check.authOk', '已授权')
          : pending
            ? t(
                'settings.android.check.authPending',
                '未授权 —— 在手机上允许「USB 调试」',
              )
            : diagnostics.devices.length > 0
              ? t(
                  'settings.android.check.authOffline',
                  '设备离线 —— 重新插拔数据线后再检测',
                )
              : t('settings.android.check.authUnknown', '未连接设备'),
    })

    const primary = authorized[0] ?? null
    // Developer options
    checks.push({
      id: 'developer',
      label: t('settings.android.check.developer', '开发者选项'),
      tone:
        primary?.developerOptionsEnabled === true
          ? 'ok'
          : primary?.developerOptionsEnabled === false
            ? 'warn'
            : 'unknown',
      detail:
        primary?.developerOptionsEnabled === true
          ? t('settings.android.check.developerOn', '已开启')
          : primary?.developerOptionsEnabled === false
            ? t(
                'settings.android.check.developerOff',
                '未开启 —— 在「关于手机」中连点版本号 7 次',
              )
            : t('settings.android.check.unknown', '无法读取'),
    })

    // USB debugging switch
    checks.push({
      id: 'debugging',
      label: t('settings.android.check.debugging', 'USB 调试'),
      tone:
        primary?.usbDebuggingEnabled === true
          ? 'ok'
          : primary?.usbDebuggingEnabled === false
            ? 'warn'
            : 'unknown',
      detail:
        primary?.usbDebuggingEnabled === true
          ? t('settings.android.check.debuggingOn', '已开启')
          : primary?.usbDebuggingEnabled === false
            ? t(
                'settings.android.check.debuggingOff',
                '未开启 —— 在开发者选项中打开「USB 调试」',
              )
            : t('settings.android.check.unknown', '无法读取'),
    })
  }

  return (
    <div className="h-full flex flex-col">
      <PanelHeader
        title={t('settings.android.title', '安卓手机控制')}
        actions={<HeaderMenu route={routes.view.settings('android')} />}
      />
      <div className="flex-1 min-h-0 mask-fade-y">
        <ScrollArea className="h-full">
          <div className="px-5 py-7 max-w-3xl mx-auto">
            <div className="space-y-8">
              <SettingsSection
                title={t('settings.android.title', '安卓手机控制')}
                description={t(
                  'settings.android.description',
                  '连接安卓手机，检测 USB 与调试授权。',
                )}
              >
                <SettingsCard>
                  <SettingsToggle
                    label={t('settings.tools.androidDevice')}
                    description={t('settings.tools.androidDeviceDesc')}
                    checked={enabled}
                    onCheckedChange={handleEnabledChange}
                  />
                </SettingsCard>
              </SettingsSection>

              <SettingsSection
                title={t('settings.android.detect.title', '设备检测')}
                description={t(
                  'settings.android.detect.description',
                  '检查 adb、USB 连接、开发者选项与 USB 调试授权。检测不影响上面的开关。',
                )}
                action={
                  <button
                    type="button"
                    onClick={() => void runCheck()}
                    disabled={checking}
                    className="h-8 inline-flex items-center gap-1 rounded-md border border-border px-2.5 text-[13px] disabled:opacity-40 hover:bg-foreground/[0.03]"
                  >
                    {checking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {checking
                      ? t('settings.android.detect.running', '检测中…')
                      : t('settings.android.detect.run', '开始检测')}
                  </button>
                }
              >
                <SettingsCard>
                  {error ? (
                    <div className="px-4 py-3 text-[13px] text-destructive">
                      {t('settings.android.detect.failed', '检测失败：{{message}}', {
                        message: error,
                      })}
                    </div>
                  ) : !diagnostics ? (
                    <div className="flex items-center gap-2 px-4 py-3 text-[13px] text-muted-foreground">
                      {checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {t('settings.android.detect.waiting', '尚未检测')}
                    </div>
                  ) : (
                    <div className="divide-y divide-border/50">
                      {checks.map((check) => {
                        const Icon = TONE_ICON[check.tone]
                        return (
                          <div
                            key={check.id}
                            className="flex items-start gap-2.5 px-4 py-2.5"
                          >
                            <Icon
                              className={cn(
                                'mt-0.5 h-4 w-4 shrink-0',
                                TONE_CLASS[check.tone],
                              )}
                            />
                            <span className="w-32 shrink-0 text-[13px] font-medium">
                              {check.label}
                            </span>
                            <span className="min-w-0 flex-1 text-[12px] text-muted-foreground">
                              {check.detail}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </SettingsCard>
              </SettingsSection>

              {diagnostics && diagnostics.devices.length > 0 && (
                <SettingsSection
                  title={t('settings.android.devices', '已连接设备')}
                  description={
                    diagnostics.checkedAt
                      ? t('settings.android.detect.checkedAt', '检测于 {{time}}', {
                          time: new Date(diagnostics.checkedAt).toLocaleTimeString(),
                        })
                      : undefined
                  }
                >
                  <SettingsCard>
                    <div className="divide-y divide-border/50">
                      {diagnostics.devices.map((device) => (
                        <div key={device.serial} className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Smartphone className="h-4 w-4 shrink-0 text-foreground/60" />
                            <span className="min-w-0 truncate text-sm font-medium">
                              {device.model ?? device.serial}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                              {device.serial}
                            </span>
                            <span
                              className={cn(
                                'ml-auto shrink-0 text-[11px]',
                                device.state === 'device'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400',
                              )}
                            >
                              {stateLabel(device.state)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 pl-6 text-[12px] text-muted-foreground">
                            <span>
                              {device.transport === 'usb'
                                ? t('settings.android.transport.usb', 'USB')
                                : t('settings.android.transport.tcp', '网络')}
                            </span>
                            {device.androidVersion && (
                              <span>Android {device.androidVersion}</span>
                            )}
                            <span>
                              {t('settings.android.check.developer', '开发者选项')}:{' '}
                              {device.developerOptionsEnabled === true
                                ? t('settings.android.value.on', '开')
                                : device.developerOptionsEnabled === false
                                  ? t('settings.android.value.off', '关')
                                  : t('settings.android.value.unknown', '未知')}
                            </span>
                            <span>
                              {t('settings.android.check.debugging', 'USB 调试')}:{' '}
                              {device.usbDebuggingEnabled === true
                                ? t('settings.android.value.on', '开')
                                : device.usbDebuggingEnabled === false
                                  ? t('settings.android.value.off', '关')
                                  : t('settings.android.value.unknown', '未知')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </SettingsCard>
                </SettingsSection>
              )}
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}
