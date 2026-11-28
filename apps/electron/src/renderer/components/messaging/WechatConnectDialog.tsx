/**
 * WechatConnectDialog — QR binding for the WeChat (iLink) channel.
 *
 * Unlike Telegram/Lark there is no credential form: the bot is bound by
 * scanning a code from the phone. The dialog owns the whole loop — request a
 * code, poll its status, follow an expiry (iLink replaces the code server-side
 * and hands back a new payload), and close on confirmation.
 *
 * Cancelling on unmount matters: a live session keeps iLink's code reserved,
 * and abandoning the dialog without telling the server leaks it until TTL.
 */

import * as React from 'react'
import { Check } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Spinner } from '@craft-agent/ui'

interface WechatConnectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConnected?: () => void
}

type Phase =
  | { kind: 'starting' }
  | { kind: 'show_qr'; qr: string }
  | { kind: 'scaned'; qr: string }
  | { kind: 'connected' }
  | { kind: 'error'; message: string }

/** iLink's phone-side confirmation is not instantaneous; 2s keeps it snappy. */
const POLL_INTERVAL_MS = 2_000

export function WechatConnectDialog({ open, onOpenChange, onConnected }: WechatConnectDialogProps) {
  const { t } = useTranslation()
  const [phase, setPhase] = React.useState<Phase>({ kind: 'starting' })

  React.useEffect(() => {
    if (!open) return

    let cancelled = false
    let sessionId: string | null = null
    let timer: ReturnType<typeof setTimeout> | null = null

    const stop = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }

    const fail = (message: string) => {
      if (cancelled) return
      stop()
      setPhase({ kind: 'error', message })
    }

    const poll = async () => {
      if (!sessionId || cancelled) return
      try {
        const status = await window.electronAPI.getWechatQrStatus(sessionId)
        if (cancelled) return

        if (status.status === 'confirmed') {
          stop()
          setPhase({ kind: 'connected' })
          setTimeout(() => {
            if (cancelled) return
            if (onConnected) onConnected()
            else onOpenChange(false)
          }, 900)
          return
        }

        if (status.status === 'error') {
          fail(status.error ?? t('dialog.wechat.failed'))
          return
        }

        // A refreshed code arrives as a new payload on the same session, so
        // the image is replaced instead of leaving an expired code on screen.
        if (status.qrPayload) {
          setPhase(
            status.status === 'scaned'
              ? { kind: 'scaned', qr: status.qrPayload }
              : { kind: 'show_qr', qr: status.qrPayload },
          )
        }

        timer = setTimeout(poll, POLL_INTERVAL_MS)
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err))
      }
    }

    void (async () => {
      try {
        const started = await window.electronAPI.startWechatQrLogin()
        if (cancelled) {
          void window.electronAPI.cancelWechatQrLogin(started.sessionId).catch(() => {})
          return
        }
        sessionId = started.sessionId
        setPhase({ kind: 'show_qr', qr: started.qrPayload })
        timer = setTimeout(poll, POLL_INTERVAL_MS)
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err))
      }
    })()

    return () => {
      cancelled = true
      stop()
      if (sessionId) {
        void window.electronAPI.cancelWechatQrLogin(sessionId).catch(() => {})
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{t('dialog.wechat.title')}</DialogTitle>
          <DialogDescription>{t('dialog.wechat.description')}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          {phase.kind === 'starting' && (
            <StatusRow icon={<Spinner className="text-[16px]" />}>
              {t('dialog.wechat.starting')}
            </StatusRow>
          )}

          {(phase.kind === 'show_qr' || phase.kind === 'scaned') && (
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-lg bg-white p-4">
                <QRCodeSVG value={phase.qr} size={240} level="M" />
              </div>
              <p className="whitespace-pre-line text-center text-sm text-muted-foreground">
                {phase.kind === 'scaned'
                  ? t('dialog.wechat.scaned')
                  : t('dialog.wechat.qrInstructions')}
              </p>
            </div>
          )}

          {phase.kind === 'connected' && (
            <StatusRow icon={<Check className="h-4 w-4 text-emerald-500" />}>
              {t('dialog.wechat.connected')}
            </StatusRow>
          )}

          {phase.kind === 'error' && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {phase.message}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function StatusRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      {icon}
      <span>{children}</span>
    </div>
  )
}
