/**
 * The mind-map editor, in a frame.
 *
 * The frame is `simple-mind-map` served from the app's own origin; this component is the other
 * end of `craft-xmind/v1`. It reads the workbook's bytes, hands them to the editor, takes the
 * editor's own xmind export back, and writes that to disk through the platform. Nothing about
 * the document is parsed here — the editor owns the format, which is the point of using it.
 *
 * **Saving is the frame's job, not a button's.** A change schedules a save a moment after typing
 * stops, the same way the drawio editor works, so closing a window cannot lose the map. The
 * header's Save button exists for the person who wants it now; it calls the same path.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import {
  XMIND_BRIDGE_PROTOCOL,
  XMIND_EDITOR_PATH,
} from '@craft-agent/shared/xmind/editor-shell'
import { mergeEditedSheet } from '@craft-agent/shared/xmind'
import { usePlatform } from '../../context/PlatformContext'
import { cn } from '../../lib/utils'

interface BridgeMessage {
  protocol?: string
  type?: string
  bytes?: ArrayBuffer
  sheets?: string[]
  sheet?: string
  fileName?: string
  message?: string
  dirty?: boolean
  theme?: string
}

export interface XmindFrameHandle {
  /** Ask the editor to export and write now; resolves once the file is on disk. */
  saveNow: () => Promise<void>
}

export interface XmindFrameProps {
  filePath: string
  readOnly?: boolean
  theme?: 'light' | 'dark'
  /** Which sheet to open on, by the name the workbook gives it. */
  initialSheet?: string
  className?: string
  onDirtyChange?: (dirty: boolean) => void
  onSaved?: () => void
  onError?: (message: string) => void
}

const SAVE_DELAY_MS = 700

export const XmindFrame = React.forwardRef<XmindFrameHandle, XmindFrameProps>(
  function XmindFrame(
    { filePath, readOnly = false, theme, initialSheet, className, onDirtyChange, onSaved, onError },
    ref,
  ) {
    const { t } = useTranslation()
    const { onGetXmindOrigin, onReadFileBinary, onWriteFileBinary } = usePlatform()
    const frameRef = React.useRef<HTMLIFrameElement>(null)

    const [origin, setOrigin] = React.useState<string | null>(null)
    const [problem, setProblem] = React.useState<string | null>(null)
    const [ready, setReady] = React.useState(false)
    const [dirty, setDirty] = React.useState(false)
    const [sheets, setSheets] = React.useState<string[]>([])
    const [activeSheet, setActiveSheet] = React.useState<string | undefined>(initialSheet)
    const saveResolver = React.useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null)
    const savePromise = React.useRef<Promise<void> | null>(null)
    /** The last export the editor handed back — kept so a refused write can be retried. */
    const lastSavedBytes = React.useRef<Uint8Array | null>(null)
    /** The workbook as it was last read/written, so a multi-sheet save can merge into it. */
    const originalBytes = React.useRef<Uint8Array | null>(null)

    const name = filePath.split(/[\\/]/).pop() ?? filePath

    React.useEffect(() => {
      if (!onGetXmindOrigin) {
        setProblem(t('preview.xmindUnavailable'))
        return
      }
      let cancelled = false
      onGetXmindOrigin()
        .then((next) => {
          if (!cancelled) setOrigin(next)
        })
        .catch((error: unknown) => {
          if (!cancelled) setProblem(error instanceof Error ? error.message : String(error))
        })
      return () => {
        cancelled = true
      }
    }, [onGetXmindOrigin, t])

    const post = React.useCallback((message: Record<string, unknown>, transfer: Transferable[] = []) => {
      frameRef.current?.contentWindow?.postMessage(
        { protocol: XMIND_BRIDGE_PROTOCOL, ...message },
        '*',
        transfer,
      )
    }, [])

    const load = React.useCallback(
      async (sheet?: string) => {
        if (!onReadFileBinary) {
          setProblem(t('preview.xmindUnavailable'))
          return
        }
        try {
          const bytes = await onReadFileBinary(filePath)
          const copy = new Uint8Array(bytes)
          originalBytes.current = new Uint8Array(bytes)
          post(
            { type: 'load', bytes: copy.buffer, fileName: name, sheet },
            [copy.buffer],
          )
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          setProblem(message)
          onError?.(message)
        }
      },
      [filePath, name, onError, onReadFileBinary, post, t],
    )

    const saveNow = React.useCallback((): Promise<void> => {
      if (readOnly || !ready) return Promise.resolve()
      if (savePromise.current) return savePromise.current
      let resolve!: () => void
      let reject!: (error: Error) => void
      const promise = new Promise<void>((onResolve, onReject) => {
        resolve = onResolve
        reject = onReject
      })
      saveResolver.current = { resolve, reject }
      const timer = setTimeout(() => {
        reject(new Error(t('preview.xmindSaveTimedOut')))
      }, 15_000)
      savePromise.current = promise.finally(() => {
        clearTimeout(timer)
        savePromise.current = null
        saveResolver.current = null
      })
      post({ type: 'save' })
      return savePromise.current
    }, [post, readOnly, ready])

    React.useImperativeHandle(ref, () => ({ saveNow }), [saveNow])

    /** Autosave: one write a moment after the last change, as the drawio pane does. */
    React.useEffect(() => {
      if (!dirty || readOnly) return
      const timer = setTimeout(() => {
        void saveNow().catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error)
          setProblem(message)
          onError?.(message)
        })
      }, SAVE_DELAY_MS)
      return () => clearTimeout(timer)
    }, [dirty, onError, readOnly, saveNow])

    React.useEffect(() => {
      if (ready) void load(activeSheet)
      // A sheet pick calls `load` itself; this effect is the first read after the frame boots.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, load])

    React.useEffect(() => {
      const onMessage = (event: MessageEvent<BridgeMessage>) => {
        if (event.source !== frameRef.current?.contentWindow) return
        const message = event.data
        if (!message || message.protocol !== XMIND_BRIDGE_PROTOCOL) return

        switch (message.type) {
          case 'ready':
            setReady(true)
            break
          case 'sheets': {
            const next = message.sheets ?? []
            setSheets(next)
            setActiveSheet((current) =>
              current && next.includes(current) ? current : next[0],
            )
            break
          }
          case 'loaded':
            setDirty(false)
            onDirtyChange?.(false)
            break
          case 'dirty':
            setDirty(true)
            onDirtyChange?.(true)
            break
          case 'saved': {
            const bytes = message.bytes ? new Uint8Array(message.bytes) : null
            if (!bytes || !onWriteFileBinary) {
              saveResolver.current?.reject(new Error(t('preview.xmindSaveUnavailable')))
              break
            }
            lastSavedBytes.current = bytes
            let output: Uint8Array = bytes
            try {
              // The editor exports one sheet. A workbook with several is merged so the sheets
              // that were not open survive the save.
              if (sheets.length > 1 && originalBytes.current) {
                output = mergeEditedSheet(originalBytes.current, bytes, message.sheet)
              }
            } catch (error) {
              const reason = error instanceof Error ? error.message : String(error)
              setProblem(reason)
              onError?.(reason)
              saveResolver.current?.reject(new Error(reason))
              break
            }
            onWriteFileBinary(filePath, output)
              .then(() => {
                originalBytes.current = output
                setDirty(false)
                onDirtyChange?.(false)
                onSaved?.()
                saveResolver.current?.resolve()
              })
              .catch((error: unknown) => {
                const reason = error instanceof Error ? error.message : String(error)
                setProblem(reason)
                onError?.(reason)
                saveResolver.current?.reject(new Error(reason))
              })
            break
          }
          case 'error': {
            const messageText = message.message ?? t('preview.xmindRenderFailed')
            setProblem(messageText)
            onError?.(messageText)
            saveResolver.current?.reject(new Error(messageText))
            break
          }
          default:
            break
        }
      }
      window.addEventListener('message', onMessage)
      return () => window.removeEventListener('message', onMessage)
    }, [filePath, onDirtyChange, onError, onSaved, onWriteFileBinary, sheets, t])

    React.useEffect(() => {
      if (!ready) return
      post({ type: 'theme', theme: theme === 'dark' ? 'dark' : 'default' })
    }, [post, ready, theme])

    const overwrite = React.useCallback(async () => {
      const bytes = lastSavedBytes.current
      if (!bytes || !onWriteFileBinary) return
      try {
        await onWriteFileBinary(filePath, bytes, true)
        setProblem(null)
        setDirty(false)
        onDirtyChange?.(false)
        onSaved?.()
        saveResolver.current?.resolve()
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        setProblem(message)
        onError?.(message)
      }
    }, [filePath, onDirtyChange, onError, onSaved, onWriteFileBinary])

    const src = origin
      ? `${origin}${XMIND_EDITOR_PATH}${readOnly ? '?readonly=1' : ''}`
      : undefined

    return (
      <div className={cn('flex h-full min-h-0 w-full flex-col', className)}>
        {sheets.length > 1 ? (
          <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-surface px-2 py-1">
            {sheets.map((sheet) => (
              <button
                key={sheet}
                type="button"
                className={cn(
                  'shrink-0 rounded-md px-2 py-1 text-xs',
                  sheet === activeSheet
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/60',
                )}
                onClick={() => {
                  if (sheet === activeSheet) return
                  void saveNow()
                    .catch(() => undefined)
                    .finally(() => {
                      setActiveSheet(sheet)
                      void load(sheet)
                    })
                }}
              >
                {sheet}
              </button>
            ))}
          </div>
        ) : null}
        <div className="relative min-h-0 flex-1">
          {problem ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 whitespace-pre-wrap p-6 text-center text-sm text-destructive">
              <span>{problem}</span>
              {!readOnly && lastSavedBytes.current && onWriteFileBinary ? (
                <button
                  type="button"
                  className="rounded-md border border-destructive/40 px-3 py-1 text-xs text-destructive hover:bg-destructive/10"
                  onClick={() => void overwrite()}
                >
                  {t('preview.xmindOverwrite')}
                </button>
              ) : null}
            </div>
          ) : src ? (
            <iframe
              ref={frameRef}
              src={src}
              title={t('preview.xmindDiagram')}
              className="h-full w-full border-0"
              sandbox="allow-scripts allow-same-origin allow-downloads"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              {t('preview.loadingEditor')}
            </div>
          )}
        </div>
      </div>
    )
  },
)
