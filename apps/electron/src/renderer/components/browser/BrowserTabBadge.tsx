/**
 * BrowserTabBadge
 *
 * Compact badge used in the top bar browser strip.
 * Render-only surface that acts as a dropdown trigger in BrowserTabStrip.
 */

import { forwardRef, useEffect, useState, type ButtonHTMLAttributes } from 'react'
import * as Icons from 'lucide-react'
import { Spinner } from '@craft-agent/ui'
import type { BrowserInstanceInfo } from '../../../shared/types'
import { getHostname, getThemeLuminance } from './utils'

interface BrowserTabBadgeProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  instance: BrowserInstanceInfo
  isActive: boolean
}

export const BrowserTabBadge = forwardRef<HTMLButtonElement, BrowserTabBadgeProps>(function BrowserTabBadge(
  { instance, isActive: _isActive, className, style, ...buttonProps },
  ref
) {
  const hostname = getHostname(instance.url)
  const displayLabel = instance.title.trim() || hostname || 'Local File'
  const themedBackground = instance.themeColor || undefined

  const themeLuminance = instance.themeColor ? getThemeLuminance(instance.themeColor) : null
  const isDarkThemeColor = themeLuminance !== null && themeLuminance < 0.42

  const foregroundClass = instance.themeColor
    ? (isDarkThemeColor
      ? 'text-white/90 hover:bg-white/10'
      : 'text-black/80 hover:bg-black/5')
    : 'text-foreground hover:bg-foreground/[0.03]'

  const [faviconFailed, setFaviconFailed] = useState(false)

  useEffect(() => {
    setFaviconFailed(false)
  }, [instance.favicon])

  return (
    <button
      ref={ref}
      type="button"
      className={`
        group relative flex items-center gap-1 h-[26px] pl-2.5 pr-1.5 rounded-lg cursor-pointer select-none titlebar-no-drag
        text-[11px] leading-tight transition-colors max-w-[160px] shadow-minimal
        bg-background
        ${foregroundClass}
        ${className ?? ''}
      `}
      style={{
        backgroundColor: themedBackground,
        transition: 'background-color 200ms ease, border-color 200ms ease',
        ...style,
      }}
      aria-label={`${displayLabel} actions`}
      {...buttonProps}
    >
      {/*
        While the agent drives this window, an accent light travels around the
        badge's edge — the "it is working here" cue now lives in the top bar,
        where the window is, instead of over the composer's controls.

        Two parts, and they answer different questions. The halo is the state —
        the badge is lit, so the window is being driven — and it is static, so it
        never competes with the light. The orbit is the only thing that moves: a
        single arc going round the lit edge. An arc alone on a 1px line at this
        size was a smudge nobody would notice, which is why the halo is there.
      */}
      {instance.agentControlActive && (
        <>
          <span aria-hidden className="browser-badge-halo" />
          <span aria-hidden className="browser-badge-orbit" />
        </>
      )}
      <span className={`shrink-0 flex items-center justify-center ${isDarkThemeColor ? 'h-3.5 w-3.5' : 'h-3 w-3'}`}>
        {instance.isLoading ? (
          <Spinner className="text-[9px] leading-none" />
        ) : instance.favicon && !faviconFailed ? (
          isDarkThemeColor ? (
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] bg-white/90 p-[1px] leading-none">
              <img
                src={instance.favicon}
                alt=""
                className="h-3 w-3 aspect-square rounded-none object-cover block"
                onError={() => setFaviconFailed(true)}
              />
            </span>
          ) : (
            <img
              src={instance.favicon}
              alt=""
              className="h-3 w-3 rounded-sm block"
              onError={() => setFaviconFailed(true)}
            />
          )
        ) : (
          <Icons.Globe className="h-3 w-3" />
        )}
      </span>

      <span className="truncate ml-0.5 leading-[12px]">{displayLabel}</span>

      {/*
        How many tabs this window holds. Only when there is more than one: a
        window is one thing in the strip, and "1" beside every badge would be
        noise stating the default.
      */}
      {(instance.tabs?.length ?? 0) > 1 && (
        <span className="shrink-0 rounded-[3px] px-1 text-[9px] leading-[12px] bg-foreground/[0.08] opacity-70">
          {instance.tabs!.length}
        </span>
      )}

      <span className="shrink-0 h-3 w-3 flex items-center justify-center opacity-55 group-hover:opacity-90 transition-opacity">
        <Icons.ChevronDown className="h-2.5 w-2.5" />
      </span>
    </button>
  )
})

BrowserTabBadge.displayName = 'BrowserTabBadge'
