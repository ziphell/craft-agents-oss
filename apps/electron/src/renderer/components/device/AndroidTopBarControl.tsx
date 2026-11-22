/**
 * The phone control in the top bar — the browser control's sibling.
 *
 * Pressing the button is the ask. Nothing here reads adb on mount or on hover: hovering only shows
 * the hint, and the read happens on the press, so a stray pointer over the top bar never wakes the
 * watcher (用户报告). The read then decides the shape: one usable phone for this conversation opens
 * the phone itself, because a menu whose only real item is "open the phone" is a click of ceremony;
 * several usable phones, or a lost bound one with a replacement attached, open the menu first, so
 * the choice is made before looking.
 *
 * The tooltip is hover-only and controlled. An uncontrolled one outlived what it described: it
 * stayed up over the open menu, and focus returning to the trigger after the menu closed brought it
 * back by itself (用户报告) — the same bug `BrowserTabStrip` fixed the same way.
 */

import { useCallback, useEffect, useState } from 'react'
import { useAtomValue } from 'jotai'
import { androidViewOpenAtom } from '@/atoms/android-pane'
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
import { deviceStateLabel, paneProblemText } from './device-copy'
import type { AndroidDeviceInfo, AndroidPaneStatus } from '../../../shared/types'

/**
 * Whether a status holds a choice this conversation has to make: several usable phones, or a lost
 * bound one with a replacement attached. Without a conversation there is nothing to write a pick
 * to, so the pane's own picker is the right place there.
 */
function statusNeedsChoice(
  status: AndroidPaneStatus | null,
  bound: string | null,
  sessionId: string | null,
): boolean {
  if (!sessionId || !status) return false
  const ready = status.devices.filter((device) => device.state === 'device')
  const attached = bound ? status.devices.find((device) => device.serial === bound) : undefined
  const effective =
    attached?.state === 'device' ? attached : !bound && ready.length === 1 ? ready[0] : undefined
  return ready.length > 1 || (bound !== null && !effective && ready.length > 0)
}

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
  const paneOpen = useAtomValue(androidViewOpenAtom)
  const [devices, setDevices] = useState<AndroidDeviceInfo[]>([])
  /** The reason no phone is usable, as a token the copy is chosen from — not adb's sentence. */
  const [problemKind, setProblemKind] = useState<AndroidPaneStatus['problemKind']>(null)
  /** An unexpected failure (no `problemKind` for it): shown only when nothing better is known. */
  const [problem, setProblem] = useState<string | null>(null)
  /** Whether the device list has been asked for. Until then the trigger says "phone", not "none". */
  const [loaded, setLoaded] = useState(false)
  /** A press is reading adb; the icon says so rather than the press looking dead. */
  const [reading, setReading] = useState(false)
  /** Hover-only hint. Uncontrolled, it outlived the menu and the click (see the file comment). */
  const [tipOpen, setTipOpen] = useState(false)
  /** The menu is opened by `activate` after the read, never by the trigger's own toggle. */
  const [menuOpen, setMenuOpen] = useState(false)

  const read = useCallback(async (): Promise<AndroidPaneStatus | null> => {
    try {
      const status = await window.electronAPI.androidPane.status()
      setDevices(status.devices)
      setProblemKind(status.problemKind)
      setProblem(status.problem ?? null)
      return status
    } catch (error) {
      // No adb, no phone, or a host without the pane: the menu says so rather than opening empty.
      setDevices([])
      setProblemKind(null)
      setProblem(error instanceof Error ? error.message : String(error))
      return null
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    // The hint belongs to the trigger, and the pane covers that trigger. A covered element gets no
    // `pointerleave`, so the hint stayed up over the picture until the pointer finally moved
    // (用户报告). Opening the pane is the end of the hint, state or no state.
    if (paneOpen) setTipOpen(false)
  }, [paneOpen])

  useEffect(() => {
    // No status read on mount: `status` starts the adb watcher, and the top bar is always up. A
    // click is the ask, and changes are followed once that click started the watcher.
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

  // What the hint says. Before the first read there is no phone to name, so it names the action
  // instead of repeating the button's own "手机" back at the person.
  const label = !loaded
    ? t('androidPane.openScreen', '打开手机画面')
    : effective
      ? effective.model ?? effective.serial
      : bound
        ? !attached
          ? t('androidPane.boundPhoneMissing', '已绑定的手机未连接')
          : t('androidPane.phoneUnavailable', '手机不可用（{{state}}）', {
              state: deviceStateLabel(attached.state, t),
            })
        : ready.length > 1
          ? t('androidPane.severalPhones', '多台手机')
          : t('androidPane.noPhone', '未检测到手机')

  /** Read the phones now, then open the menu only when there is a choice — otherwise the phone. */
  const activate = useCallback(() => {
    if (reading) return
    setTipOpen(false)
    setReading(true)
    void read()
      .then((status) => {
        if (statusNeedsChoice(status, bound, sessionId)) setMenuOpen(true)
        else onOpenPane()
      })
      .finally(() => setReading(false))
  }, [bound, onOpenPane, read, reading, sessionId])

  const trigger = (
    <TopBarButton
      aria-label={t('androidPane.open', '手机')}
      className="relative h-7 w-7 rounded-lg"
      onPointerEnter={() => setTipOpen(true)}
      onPointerLeave={() => setTipOpen(false)}
      onPointerDown={(event) => {
        setTipOpen(false)
        if (event.button !== 0) return
        // This press is how an open menu is dismissed; reading here would reopen it at once.
        if (menuOpen) return
        activate()
      }}
      // Keyboard and assistive activation have no pointer press; a pointer click already ran
      // `activate` above, and letting it through here would read a second time.
      onClick={(event) => {
        if (event.detail === 0) activate()
      }}
      onKeyDown={(event) => {
        // Radix would take these keys for its own toggle, and the open request is ours to answer
        // after the read — so take them first and do what a press does.
        if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) return
        event.preventDefault()
        if (menuOpen) {
          setMenuOpen(false)
          return
        }
        activate()
      }}
    >
      {reading ? (
        <Icons.Loader2 className="h-4 w-4 animate-spin text-foreground/70" />
      ) : (
        <Icons.Smartphone className="h-4 w-4 text-foreground/70" strokeWidth={1.5} />
      )}
      {/* A bound phone that is gone is the one state worth marking on the trigger. */}
      {loaded && bound && !attached && (
        <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" />
      )}
    </TopBarButton>
  )

  const hint = (
    <TooltipContent side="bottom">
      {effective ? t('androidPane.currentPhone', '手机：{{name}}', { name: label }) : label}
    </TooltipContent>
  )

  return (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(open) => {
        // Opening waits for the press's read (see `activate`); only a close is taken from here.
        if (!open) setMenuOpen(false)
      }}
    >
      <Tooltip open={tipOpen}>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        </TooltipTrigger>
        {hint}
      </Tooltip>

      <StyledDropdownMenuContent align="end" minWidth="min-w-64">
        {/* Looking at the phone is what the button is for; choosing only says which one. */}
        <StyledDropdownMenuItem onSelect={onOpenPane}>
          <div className="flex items-center gap-2">
            <Icons.Smartphone className="h-3.5 w-3.5" />
            {t('androidPane.openScreen', '打开手机画面')}
          </div>
        </StyledDropdownMenuItem>

        <StyledDropdownMenuSeparator />

        {bound && !attached && (
          <div className="px-2 pb-1 pt-1.5 text-[11px] text-amber-600 dark:text-amber-400">
            {t('androidPane.boundPhoneMissing', '已绑定的手机未连接')}
          </div>
        )}

        {!loaded ? (
          <div className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
            {t('androidPane.readingPhones', '正在读取手机…')}
          </div>
        ) : devices.length === 0 ? (
          <div className="px-2 pb-2 pt-1 text-xs text-muted-foreground">
            {paneProblemText(problemKind, t) ??
              problem ??
              t('androidPane.noPhoneHint', '用 USB 连接手机并允许 USB 调试')}
          </div>
        ) : (
          <>
            <div className="px-2 pb-0.5 pt-1.5 text-[10px] font-medium text-foreground/40">
              {t('androidPane.chooseDevice', '选择要操作的手机')}
            </div>
            {devices.map((device) => {
              const usable = device.state === 'device'
              const current = effective?.serial === device.serial
              return (
                <StyledDropdownMenuItem
                  key={device.serial}
                  disabled={!usable}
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
                        {deviceStateLabel(device.state, t)}
                      </span>
                    )}
                  </div>
                </StyledDropdownMenuItem>
              )
            })}
          </>
        )}
      </StyledDropdownMenuContent>
    </DropdownMenu>
  )
}
