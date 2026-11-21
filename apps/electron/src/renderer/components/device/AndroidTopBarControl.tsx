/**
 * The phone control in the top bar — the browser control's sibling.
 *
 * The browser has a badge and a menu here; the phone used to be a bare button that opened a
 * full-screen pane, and the choice of phone lived inside that pane. Choosing a phone is a
 * conversation-level act like choosing a browser profile, so it belongs in this menu: the trigger
 * follows the focused conversation, the list is the machine's attached phones, and picking one
 * writes the conversation's `androidSerial`. The pane is then only the viewer.
 */

import { useCallback, useEffect, useState } from 'react'
import { useAtomValue } from 'jotai'
import { useTranslation } from 'react-i18next'
import * as Icons from 'lucide-react'
import { Tooltip, TooltipTrigger, TooltipContent } from '@craft-agent/ui'
import { TopBarButton } from '../ui/TopBarButton'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
  StyledDropdownMenuSeparator,
} from '@/components/ui/styled-dropdown'
import { sessionAtomFamily } from '@/atoms/sessions'
import type { AndroidDeviceInfo } from '../../../shared/types'

export function AndroidTopBarControl({
  sessionId,
  onOpenPane,
}: {
  /** The focused conversation, or `null` when no conversation is open. */
  sessionId: string | null
  onOpenPane: () => void
}) {
  const { t } = useTranslation()
  const session = useAtomValue(sessionAtomFamily(sessionId ?? ''))
  const [devices, setDevices] = useState<AndroidDeviceInfo[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  /** Whether the device list has been asked for. Until then the trigger says "phone", not "none". */
  const [loaded, setLoaded] = useState(false)

  const read = useCallback(async () => {
    try {
      const status = await window.electronAPI.androidPane.status()
      setDevices(status.devices)
      setProblem(status.problem ?? null)
    } catch (error) {
      // No adb, no phone, or a host without the pane: the menu says so rather than opening empty.
      setDevices([])
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    // No status read on mount: `status` starts the adb watcher, and the top bar is always up. Ask
    // when the menu opens, and keep following changes once something else has started the watcher.
    return window.electronAPI.androidPane.onDevicesChanged(() => {
      void read()
    })
  }, [read])

  const ready = devices.filter((device) => device.state === 'device')
  const bound = session?.androidSerial ?? null
  const attached = bound ? devices.find((device) => device.serial === bound) : undefined
  // What this conversation drives right now: its own pick when that phone is usable, otherwise the
  // only attached phone (the same rule the agent follows). Several phones and no pick is "none".
  const effective =
    attached?.state === 'device' ? attached : !bound && ready.length === 1 ? ready[0] : undefined

  const choose = useCallback(
    (serial: string) => {
      if (!sessionId) return
      void window.electronAPI
        .sessionCommand(sessionId, { type: 'setAndroidSerial', serial })
        .catch(() => {})
    },
    [sessionId],
  )

  const label = effective
    ? effective.model ?? effective.serial
    : bound
      ? loaded && !attached
        ? t('androidPane.boundPhoneMissing', '已绑定的手机未连接')
        : bound
      : !loaded
        ? t('androidPane.open', '手机')
        : ready.length > 1
          ? t('androidPane.severalPhones', '多台手机')
          : t('androidPane.noPhone', '未检测到手机')

  return (
    <DropdownMenu onOpenChange={(open) => open && void read()}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <TopBarButton
              aria-label={t('androidPane.open', '手机')}
              className="relative h-7 w-7 rounded-lg"
            >
              <Icons.Smartphone className="h-4 w-4 text-foreground/70" strokeWidth={1.5} />
              {/* A bound phone that is gone is the one state worth marking on the trigger. */}
              {loaded && bound && !attached && (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" />
              )}
            </TopBarButton>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {effective ? t('androidPane.currentPhone', '手机：{{name}}', { name: label }) : label}
        </TooltipContent>
      </Tooltip>

      <StyledDropdownMenuContent align="end" minWidth="min-w-64">
        <div className="flex items-baseline gap-2 px-2 py-1.5">
          <span className="truncate text-xs font-medium">{label}</span>
          {effective ? (
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {effective.serial}
            </span>
          ) : (
            bound && (
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{bound}</span>
            )
          )}
        </div>

        {!loaded ? (
          <div className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
            {t('androidPane.readingPhones', '正在读取手机…')}
          </div>
        ) : devices.length === 0 ? (
          <div className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
            {problem ?? t('androidPane.noPhoneHint', '用 USB 连接手机并允许 USB 调试')}
          </div>
        ) : (
          devices.map((device) => {
            const usable = device.state === 'device'
            const current = effective?.serial === device.serial
            return (
              <StyledDropdownMenuItem
                key={device.serial}
                disabled={!sessionId || !usable}
                onSelect={() => choose(device.serial)}
              >
                <div className="flex w-full items-center gap-2">
                  <Icons.Check
                    className={current ? 'h-3.5 w-3.5 shrink-0' : 'h-3.5 w-3.5 shrink-0 opacity-0'}
                  />
                  <span className="flex-1 truncate">{device.model ?? device.serial}</span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {device.serial}
                  </span>
                  {!usable && (
                    <span className="shrink-0 text-[11px] text-amber-600 dark:text-amber-400">
                      {device.state}
                    </span>
                  )}
                </div>
              </StyledDropdownMenuItem>
            )
          })
        )}

        {!sessionId && (
          <div className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
            {t('androidPane.needsConversation', '打开一个对话后可选择手机')}
          </div>
        )}

        <StyledDropdownMenuSeparator />
        <StyledDropdownMenuItem onSelect={onOpenPane}>
          <div className="flex items-center gap-2">
            <Icons.Smartphone className="h-3.5 w-3.5" />
            {t('androidPane.openScreen', '打开手机画面')}
          </div>
        </StyledDropdownMenuItem>
      </StyledDropdownMenuContent>
    </DropdownMenu>
  )
}
