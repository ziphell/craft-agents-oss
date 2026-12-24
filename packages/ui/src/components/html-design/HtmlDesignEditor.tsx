/**
 * The visual HTML editor, bound to one file on disk.
 *
 * Editing is not done in the message the preview belongs to: the block stays a
 * picture, and the pencil opens this in the overlay. That is the same split the
 * diagram editor uses, for the same reason — a page editor wedged into a message
 * would take the page out of the conversation.
 *
 * Three decisions are *not* made here: **when to write**, **whether the write will be
 * allowed** (never pre-checked — the host's refusal comes back as the refusal) and
 * **what to do when the file changed underneath** are `useFileWriter`, the same chain
 * the diagram editor and the markdown pane answer those three with, so the three cannot
 * drift. What is here is the page editor itself: the toolbar and the line beside it, the
 * selection and the history, and the source patches a frame's edits are applied as.
 *
 * The frame is cross-origin on purpose (see `design-document.ts`): it can draw the
 * selection and report what changed, and it cannot reach the app. So everything the
 * editor knows about the document arrives as a message, and every change is applied
 * to the *source* — the frame's DOM already looks right, while the file is what has
 * to stay right, and only the changed span is written.
 *
 * **Two frames, one file.** Reading is the file itself at the address its folder is served at —
 * `craft-local://html-…` in a desktop window, the hub's origin in a browser tab (`onGetHtmlOrigin`)
 * — so a relative stylesheet, a module script and `fetch` behave as they do in a browser. Editing needs the probe,
 * and a probe only exists inside a document this process builds — so the editor draws the file
 * from the text it already holds. The consequence is stated where it is felt: switching between
 * the two mounts the other frame, which is a reload of the page (its scroll is not carried across).
 * A host that serves nothing has only the drawn document, and its two faces stay one frame
 * switched by a message.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import {
  Bold,
  Italic,
  Minus,
  Plus,
  Redo2,
  Send,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { digestOf } from '../../lib/digest'
import { focusFrame } from '../../lib/focus-frame'
import { previewFileNameOf } from '@craft-agent/shared/html-preview'
import { usePlatform } from '../../context/PlatformContext'
import { useFileWriter } from '../editors/useFileWriter'
import { registerTextEditTarget, type TextEditResult } from '../editors/text-edits'
import { FileSaveStatus } from '../editors/FileSaveStatus'
import { HTML_EDIT_MESSAGE_KEY, buildDesignDoc, type RestoreScroll } from '../../lib/html-edit/design-document'
import { adoptChangedElements } from '../../lib/html-edit/frame-adopt'
import {
  indexHtml,
  patchInnerText,
  replaceOnce,
  patchStyleAttr,
  removeElementFromSource,
} from '../../lib/html-edit/source-edits'

/** How long the frame gets to say `ready` after loading before the probe is called dead. */
const PROBE_TIMEOUT_MS = 600
/** How long the frame gets to answer a scroll question before the rebuild goes on without it. */
const SCROLL_REPLY_TIMEOUT_MS = 300
/** Whole-source snapshots. Small strings, and a page editor without undo is not one. */
const MAX_HISTORY = 50

interface SelRect {
  x: number
  y: number
  w: number
  h: number
}

interface FmtState {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
}

interface FrameMessage {
  action?: string
  path?: string
  tag?: string
  text?: string
  attrStyle?: string
  rect?: SelRect
  style?: FmtState
  frac?: number
}

function newToken(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now())
}

export interface HtmlDesignEditorProps {
  /** Absolute path of the HTML file being edited. */
  src: string
  /**
   * Whether the page is editable, or only being read.
   *
   * `browse` is the same document in the same frame — one builder, one sandbox — with the probe
   * out of the way: the page's own links, forms and scripts behave, and nothing is drawn over it.
   * `inspect` is the editor. Switching rebuilds the frame (asking it where the reader was first),
   * so the document is never replaced by a different kind of frame to start editing.
   */
  mode?: 'inspect' | 'browse'
  /**
   * The pixel offset the preview was scrolled to.
   *
   * The caller measures it on the frame it was drawing, because that frame is same-origin and this
   * one deliberately is not. Pixels rather than a fraction because it is the *same page in the same
   * box*: the same offset is the same place, exactly — which is the point of opening the editor
   * without moving the document the person was reading. Read once, on mount.
   */
  initialScrollPx?: number
  /**
   * Every version that reached the disk, including the one this editor writes on its
   * way out. A caller that showed the page read-only needs the newest document, and
   * the editor is the only thing holding it.
   */
  onSaved?: (html: string) => void
  /** Hand keyboard focus to the page as soon as its frame loads (an overlay's reading face). */
  autoFocus?: boolean
}

export function HtmlDesignEditor({ src, mode = 'inspect', initialScrollPx = 0, onSaved, autoFocus = false }: HtmlDesignEditorProps) {
  const { t } = useTranslation()
  const { onSendToChat, onGetHtmlOrigin } = usePlatform()
  /** The chain: the file, when it is written, and what a competing write means. */
  const { document, problem, report, saveState, conflict, keepMine, reloadFromDisk, flush, reloadToken } =
    useFileWriter(src, onSaved)

  const [token] = React.useState(newToken)
  const [status, setStatus] = React.useState<{ kind: 'error' | 'hint'; text: string } | null>(null)
  const [ready, setReady] = React.useState(false)
  /** The frame's document and the key that remounts it. Rebuilt only for undo/redo or an outside write. */
  const [frame, setFrame] = React.useState<{ html: string; key: number } | null>(null)

  /**
   * The origin the file's own folder is served at, with the trailing slash a base needs.
   *
   * `undefined` while the host is being asked — the first build waits for the answer, so a relative
   * reference is never resolved against the app even once. `null` means this host serves nothing
   * (a file that lives on another machine) and the document is drawn without a base, as before.
   */
  const [baseHref, setBaseHref] = React.useState<string | null | undefined>(undefined)
  React.useEffect(() => {
    let cancelled = false
    setBaseHref(undefined)
    if (!onGetHtmlOrigin) {
      setBaseHref(null)
      return
    }
    onGetHtmlOrigin(src)
      .then((origin) => {
        if (!cancelled) setBaseHref(origin ? `${origin}/` : null)
      })
      .catch(() => {
        if (!cancelled) setBaseHref(null)
      })
    return () => {
      cancelled = true
    }
  }, [src, onGetHtmlOrigin])

  /**
   * The file itself, at that origin — what the reading face navigates to.
   *
   * Not every host answers (`baseHref === null`), and a frame has nothing to show before it does:
   * both fall back to the drawn document, which is what every reading face was.
   */
  const address = React.useMemo(() => {
    const name = previewFileNameOf(src)
    return baseHref && name ? `${baseHref}${encodeURIComponent(name)}` : null
  }, [baseHref, src])

  /**
   * Whether that address is an origin of its own, rather than the app's.
   *
   * It decides one thing: whether the reading frame may keep its origin. A previewed file that
   * shares the app's origin (a hub serves `/api/html/…` on the app's own address) must stay opaque,
   * because `allow-same-origin` there would hand it the app's storage, cookies and DOM. A
   * `craft-local://` label is not the app's origin, so the frame may have its own — which is what
   * lets the page use `history.pushState` for client-side routing, and its own storage, while still
   * being unable to reach the app.
   */
  const ownOrigin = React.useMemo(() => {
    if (!address) return false
    try {
      return new URL(address).origin !== window.location.origin
    } catch {
      return false
    }
  }, [address])

  const [selPath, setSelPath] = React.useState('')
  const [selTag, setSelTag] = React.useState('')
  /** Where the selected element is in the frame, which is where the controls go. */
  const [selRect, setSelRect] = React.useState<SelRect | null>(null)
  const [selStyle, setSelStyle] = React.useState<FmtState>({})
  /** Depths of the history stacks. They are refs, so their sizes are mirrored here to render. */
  const [history, setHistory] = React.useState({ undo: 0, redo: 0 })
  /** The bar's own size and the box it is placed in, both measured: it must fit inside the page. */
  const [placement, setPlacement] = React.useState({ barW: 0, barH: 0, boxW: 0 })

  const iframeRef = React.useRef<HTMLIFrameElement>(null)
  /** The page's box, and the controls that are placed inside it. */
  const boxRef = React.useRef<HTMLDivElement>(null)
  const barRef = React.useRef<HTMLDivElement>(null)

  /** The working copy: patched locally on every committed edit, so each patch re-parses the newest state. */
  const draftRef = React.useRef('')
  const statusTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const probeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const frameKeyRef = React.useRef(0)
  const readyRef = React.useRef(false)

  const undoRef = React.useRef<string[]>([])
  const redoRef = React.useRef<string[]>([])
  const pendingScrollRef = React.useRef<((frac: number) => void) | null>(null)
  /**
   * Held rather than read from the prop each build, and cleared after the first: the effect below
   * must not depend on this value, or a later change to it would re-read the file and throw away
   * whatever is being edited.
   */
  const initialScrollRef = React.useRef(initialScrollPx)

  const flash = React.useCallback((kind: 'error' | 'hint', text: string) => {
    setStatus({ kind, text })
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
    statusTimerRef.current = setTimeout(() => setStatus(null), 3000)
  }, [])

  /**
   * The two sizes placing the controls needs: the bar's own, and the page's.
   *
   * Written only when they change, so measuring after every render cannot feed itself — and
   * measured at all because neither is knowable in CSS: the bar's width is what its buttons add up
   * to, and the page's is whatever the window gave it.
   */
  React.useLayoutEffect(() => {
    const barW = barRef.current?.offsetWidth ?? 0
    const barH = barRef.current?.offsetHeight ?? 0
    const boxW = boxRef.current?.offsetWidth ?? 0
    setPlacement((previous) =>
      previous.barW === barW && previous.barH === barH && previous.boxW === boxW
        ? previous
        : { barW, barH, boxW },
    )
  })

  const buildFrame = React.useCallback(
    (source: string, scroll: RestoreScroll = {}) => {
      frameKeyRef.current += 1
      readyRef.current = false
      setReady(false)
      setFrame({
        // Built to be *read*: the probe is in place but stands aside, and `inspect` turns it on
        // through the frame's own channel. One document for both modes — so switching cannot
        // flash a repaint or lose the reader's place.
        html: buildDesignDoc(source, token, scroll, false, baseHref),
        key: frameKeyRef.current,
      })
    },
    [token, baseHref],
  )

  const postToFrame = React.useCallback((action: string, extra?: Record<string, unknown>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { [HTML_EDIT_MESSAGE_KEY]: token, action, ...(extra ?? {}) },
        '*',
      )
    } catch {
      /* the frame is gone */
    }
  }, [token])

  /** The fraction of the document the frame is scrolled to, asked of the frame itself. */
  const captureScrollFrac = React.useCallback((): Promise<number> => {
    return new Promise((resolve) => {
      if (!readyRef.current) return resolve(0)
      pendingScrollRef.current = (frac) => resolve(frac)
      postToFrame('report-scroll')
      setTimeout(() => {
        if (pendingScrollRef.current) {
          pendingScrollRef.current = null
          resolve(0)
        }
      }, SCROLL_REPLY_TIMEOUT_MS)
    })
  }, [postToFrame])

  /**
   * The write loop lives in `useFileWriter` — `report` is the whole of what this editor has to say
   * to it. What stays on this side is the working copy (`draftRef`), which the chain knows nothing
   * about because a frame's edit arrives as a patch to the source rather than as a new document,
   * and the history that makes those patches undoable.
   */

  const refreshHistory = React.useCallback(() => {
    setHistory({ undo: undoRef.current.length, redo: redoRef.current.length })
  }, [])

  const pushUndo = React.useCallback(() => {
    const stack = undoRef.current
    undoRef.current = stack.length >= MAX_HISTORY ? stack.slice(1) : stack
    undoRef.current = [...undoRef.current, draftRef.current]
    redoRef.current = []
    refreshHistory()
  }, [refreshHistory])

  const clearSelectionState = React.useCallback(() => {
    setSelPath('')
    setSelTag('')
    setSelRect(null)
    setSelStyle({})
  }, [])

  const rebuildWithScroll = React.useCallback(
    async (source: string) => {
      const frac = await captureScrollFrac()
      draftRef.current = source
      buildFrame(source, { frac })
    },
    [buildFrame, captureScrollFrac],
  )

  /**
   * Within one document, the two faces are a message rather than a reload.
   *
   * The probe starts or stops intercepting when told, so a drawn document can be read and then
   * edited without a repaint. A host that serves the file changes what is on screen, though — the
   * reading face is that file at its own address and carries no probe — so this message is only
   * heard by the drawn frame, and switching between the two faces mounts the other one.
   */
  const modeRef = React.useRef(mode)
  React.useEffect(() => {
    if (modeRef.current === mode) return
    modeRef.current = mode
    postToFrame(mode === 'inspect' ? 'inspect' : 'browse')
  }, [mode, postToFrame])

  /** The first frame is built read-only, so a mount straight into the editor has to say so. */
  React.useEffect(() => {
    if (mode !== 'inspect' || !ready) return
    postToFrame('inspect')
  }, [mode, ready, postToFrame])

  /**
   * On the way back from editing, the page *is* the file — so what is owed has to be on disk before
   * the frame asks for it. `flush` is that write; the generation is what mounts the frame after it,
   * and holding the frame back until then is what keeps the reader from being handed the version
   * before their last edit.
   */
  const [servedGeneration, setServedGeneration] = React.useState(0)
  const previousModeRef = React.useRef(mode)
  const leavingEditor = previousModeRef.current === 'inspect' && mode !== 'inspect'
  React.useEffect(() => {
    previousModeRef.current = mode
  }, [mode])
  React.useEffect(() => {
    if (!leavingEditor) return
    void flush().finally(() => setServedGeneration((count) => count + 1))
  }, [leavingEditor, flush])

  /**
   * Which document is on screen, as one string: the drawn one keyed by its rebuild, or the served
   * file keyed by its address.
   *
   * The readiness handshake belongs to whichever frame is mounted — the probe announces itself
   * once per document. Switching faces mounts a different frame, so the previous answer must not
   * stand: without this, going back to editing would post `inspect` at a document that has not
   * booted yet, and the page would come up readable but not editable.
   */
  const frameIdentity = mode === 'inspect' || !address
    ? `drawn:${frame?.key ?? 0}`
    : `served:${address}:${reloadToken}:${servedGeneration}`
  React.useEffect(() => {
    readyRef.current = false
    setReady(false)
  }, [frameIdentity])

  const applySnapshot = React.useCallback(
    async (next: string) => {
      await rebuildWithScroll(next)
      report(next)
      clearSelectionState()
    },
    [clearSelectionState, rebuildWithScroll, report],
  )

  const doUndo = React.useCallback(() => {
    const prev = undoRef.current[undoRef.current.length - 1]
    if (prev === undefined) return
    undoRef.current = undoRef.current.slice(0, -1)
    redoRef.current = [...redoRef.current, draftRef.current]
    refreshHistory()
    void applySnapshot(prev)
  }, [applySnapshot, refreshHistory])

  const doRedo = React.useCallback(() => {
    const next = redoRef.current[redoRef.current.length - 1]
    if (next === undefined) return
    redoRef.current = redoRef.current.slice(0, -1)
    undoRef.current = [...undoRef.current, draftRef.current]
    refreshHistory()
    void applySnapshot(next)
  }, [applySnapshot, refreshHistory])

  /**
   * Record a source patch — the one place a new source becomes *the* source: the history, the
   * working copy, and the write that follows. It returns whether the patch applied, so a caller can
   * skip the rest of its own work when it could not be located.
   *
   * Nothing is applied optimistically on this side: the frame is ahead of the source by one edit,
   * and when the patch cannot be located the frame is the one that has to undo it.
   *
   * A patch that produced the source we are already holding **changed nothing**, and is not
   * recorded: applying the same style twice, or saving text nobody touched, would otherwise leave a
   * step on the undo stack that undoes nothing and ask the file to be written with what it already
   * has. Asking "is this different from what we hold" once, here, is what keeps the three patch
   * paths from answering it three different ways.
   */
  const commitPatch = React.useCallback(
    (patched: string | null, revertAction: string): boolean => {
      if (patched === null) {
        postToFrame(revertAction)
        flash('error', t('preview.htmlEditPatchFailed'))
        return false
      }
      if (patched === draftRef.current) return true
      pushUndo()
      draftRef.current = patched
      report(patched)
      return true
    },
    [flash, postToFrame, pushUndo, report, t],
  )

  /**
   * An edit addressed to this page — by `html_tool`, or by `Edit` routed through the editor.
   *
   * It goes through `commitPatch`, which is how this editor makes any change: one undo step, the draft updated, and
   * the file written on the debounce. That is the same promise the markdown editor keeps, reached by the path this
   * editor already had — and it is why an agent's edit lands here rather than in the file behind the frame.
   */
  const applyAddressedEdit = React.useCallback(
    (request: { kind: 'replace'; text: string } | { kind: 'replace-span'; expectedText: string; text: string }): TextEditResult => {
      const current = draftRef.current
      if (current === null) return { ok: false, message: 'the page has not been read yet' }

      let next: string
      if (request.kind === 'replace') {
        next = request.text
      } else {
        const outcome = replaceOnce(current, request.expectedText, request.text)
        if ('problem' in outcome) return { ok: false, message: outcome.problem }
        next = outcome.text
      }
      if (next === current) return { ok: true, text: current }
      if (!commitPatch(next, 'revert-text')) return { ok: false, message: 'the page could not take that change' }

      // The frame drew the *previous* source, so the change has to be shown in it as well — in place, and marked,
      // exactly as an outside write is. Nothing is rebuilt: the person's scroll and focus stay where they were.
      const live = iframeRef.current?.contentDocument
      if (live) adoptChangedElements(live, current, next)
      return { ok: true, text: next }
    },
    [commitPatch],
  )

  // The table `text-edits.ts` keeps: `html_tool edit` and any other caller finds this page by its path.
  React.useEffect(
    () => registerTextEditTarget(src, { applyEdit: (request) => applyAddressedEdit(request) }),
    [src, applyAddressedEdit],
  )

  const applyStyleFromReply = React.useCallback(
    (path: string, attrStyle: string, rect?: SelRect, style?: FmtState) => {
      const info = indexHtml(draftRef.current).get(path)
      const patched = info ? patchStyleAttr(draftRef.current, info, attrStyle) : null
      // Through `commitPatch`, so a style that is already what the source says is not a change.
      if (!commitPatch(patched, 'revert-style')) return
      if (rect) setSelRect(rect)
      if (style) setSelStyle(style)
    },
    [commitPatch],
  )

  // The frame talks; this is the only place that hears it. Registered once and reading
  // refs, so a long-lived listener cannot act on a stale draft or token.
  React.useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return
      const message = event.data as Record<string, unknown> | null
      if (!message || message[HTML_EDIT_MESSAGE_KEY] !== token) return
      const m = message as FrameMessage

      switch (m.action) {
        case 'ready':
          readyRef.current = true
          setReady(true)
          break
        case 'select':
          setSelPath(String(m.path ?? ''))
          setSelTag(String(m.tag ?? ''))
          if (m.rect) setSelRect(m.rect)
          if (m.style) setSelStyle(m.style)
          break
        case 'select-move':
          if (m.rect) setSelRect(m.rect)
          break
        case 'clear-select':
          clearSelectionState()
          break
        case 'not-editable':
          flash('hint', t('preview.htmlEditNotEditable'))
          break
        case 'text-committed': {
          const info = indexHtml(draftRef.current).get(String(m.path ?? ''))
          const patched = info ? patchInnerText(draftRef.current, info, String(m.text ?? '')) : null
          commitPatch(patched, 'revert-text')
          break
        }
        case 'style-applied':
          applyStyleFromReply(String(m.path ?? ''), String(m.attrStyle ?? ''), m.rect, m.style)
          break
        case 'style-reverted':
          if (m.rect) setSelRect(m.rect)
          if (m.style) setSelStyle(m.style)
          flash('error', t('preview.htmlEditPatchFailed'))
          break
        case 'element-removed': {
          const info = indexHtml(draftRef.current).get(String(m.path ?? ''))
          const patched = info ? removeElementFromSource(draftRef.current, info) : null
          if (!commitPatch(patched, 'restore-element')) break
          clearSelectionState()
          break
        }
        case 'scroll-report': {
          const resolve = pendingScrollRef.current
          pendingScrollRef.current = null
          if (resolve) {
            const frac = Number(m.frac)
            resolve(Number.isFinite(frac) ? Math.min(1, Math.max(0, frac)) : 0)
          }
          break
        }
        case 'undo':
          doUndo()
          break
        case 'redo':
          doRedo()
          break
        // The key was pressed in the frame, where no window listener can hear it: the editor saves
        // now, exactly as ⌘S in the app's own document would (`useFileWriter`'s `flush`).
        case 'save':
          flush()
          break
      }
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [
    applyStyleFromReply,
    clearSelectionState,
    commitPatch,
    doRedo,
    doUndo,
    flash,
    flush,
    t,
    token,
  ])

  /**
   * Every version the chain hands over is drawn into the frame, and becomes the working copy the
   * next patch is applied to. Reading the file — first, on a change from outside, or on a reload
   * after a conflict — is `useFileWriter`'s; what this editor does with the result is this effect.
   *
   * The reload token is part of the dependency for a reason the text alone cannot carry: reloading
   * from disk can hand back a version this editor has already been given, and the frame still has
   * to be rebuilt. The frame is *ahead* of the source by one edit — that is what applying a patch
   * means — so it cannot be brought up to date by passing it a new string.
   */
  React.useEffect(() => {
    if (document === null) return
    // The first build waits for the host's answer about the document's own address: a frame built
    // without it would resolve a relative reference against the app and load the wrong thing.
    if (baseHref === undefined) return
    // An outside write (an agent's) arrives as a new document. Recording the version this editor
    // was holding first makes adopting it **one step of the person's undo** — which is the only
    // way to refuse it: undo, and the frame rebuilds from the version before the write.
    // An outside write (an agent's) arrives as a new document. Recording the version this editor
    // was holding first makes adopting it **one step of the person's undo** — which is the only
    // way to refuse it: undo, and the frame rebuilds from the version before the write.
    const previous = draftRef.current
    if (previous !== null && previous !== document) pushUndo()
    draftRef.current = document

    // **Before rebuilding, try not to.** The frame is a view of the source, so the difference can be
    // applied to the live page: the elements that changed are replaced in place, and the page keeps
    // its scroll, its focus and the field somebody is halfway through. A rebuild is the fallback for
    // when the difference cannot be placed — and it costs all three, which is why it comes second.
    const live = iframeRef.current?.contentDocument
    if (previous !== null && previous !== document && live) {
      const adopted = adoptChangedElements(live, previous, document)
      if (adopted.applied) {
        refreshHistory()
        return
      }
      // Nothing to log: the reason is the rebuild's own explanation, and a rebuild is a correct answer.
    }
    // Where to open, on the first draw only: it describes the preview this editor replaced, not
    // anything about the document. After that the frame is the only thing that knows where it is,
    // and a rebuild asks it rather than being told (`rebuildWithScroll`).
    buildFrame(document, { px: initialScrollRef.current })
    initialScrollRef.current = 0
  }, [document, reloadToken, buildFrame, pushUndo, baseHref])

  // A different file is a different page: its history and its selection belong to the document that
  // was open, not to the one that just opened, and the old frame is not something to show meanwhile.
  React.useEffect(() => {
    undoRef.current = []
    redoRef.current = []
    refreshHistory()
    clearSelectionState()
    setFrame(null)
  }, [src, clearSelectionState, refreshHistory])

  React.useEffect(
    () => () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current)
      if (probeTimerRef.current) clearTimeout(probeTimerRef.current)
    },
    [],
  )

  const sendSelectionToChat = React.useCallback(() => {
    if (!onSendToChat || !selPath) return
    const source = draftRef.current
    const info = indexHtml(source).get(selPath)
    if (!info) return
    // The element's **source range** travels with the fragment: the agent can then work on that
    // span instead of searching for text that may occur twice. The digest names the version the
    // offsets belong to, so a stale anchor is visible rather than silently wrong.
    void digestOf(source).then((hash) => {
      onSendToChat({
        path: src,
        html: source.slice(info.start, info.end),
        start: info.start,
        end: info.end,
        hash,
        coords: 'file',
      })
    })
  }, [onSendToChat, selPath, src])

  const sendStyle = (op: string, value?: string) => {
    if (!selPath) return
    postToFrame('style', { op, value })
  }

  // Escape peels one layer: with something selected it clears that selection and stops
  // there, so the overlay is not closed by the keypress that was meant to deselect.
  // Undo/redo has to be answered here too, because focus can be on the app document.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!selPath) return
        event.preventDefault()
        event.stopImmediatePropagation()
        postToFrame('clear-select')
        return
      }
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      event.preventDefault()
      if ((key === 'y' && !event.shiftKey) || (key === 'z' && event.shiftKey)) doRedo()
      else doUndo()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [doRedo, doUndo, postToFrame, selPath])

  const handleFrameLoad = React.useCallback(() => {
    if (probeTimerRef.current) clearTimeout(probeTimerRef.current)
    // A document with its own CSP can forbid the probe. Failing silently would leave
    // a page that looks editable and is not, so a missing handshake is said out loud.
    probeTimerRef.current = setTimeout(() => {
      if (!readyRef.current) flash('error', t('preview.htmlEditProbeBlocked'))
    }, PROBE_TIMEOUT_MS)
  }, [flash, t])

  /**
   * What the page's own corner says: which element is selected, what a click would do with it, and
   * the two things said instead of a page — a notice from the editor, and the wait for one to load.
   *
   * The save is deliberately not in this list. It is news about the *file*, and a save is only a
   * word in the surface's top-right corner (`FileSaveStatus`) — while the corner here is for
   * readings of the content, which is also why a notice outranks the selection.
   */
  const statusLine =
    status
      ? status.text
      : !ready
        ? t('common.loading')
        : selPath
          ? selTag
          : t('preview.htmlEditHint')

  /**
   * Where to put the controls: just above the selected element's own box, inside the page.
   *
   * Above because that is where a tool palette belongs relative to what it acts on, and *below* the
   * box when there is no room above it (an element at the top of a page has none) — the two rules
   * open-webui settled on. The frame fills the same box the controls are drawn in, so the rect the
   * frame reports is already in this coordinate space, and the only arithmetic left is keeping the
   * bar inside the page's edges when the selection sits against one.
   */
  const barPosition = React.useMemo(() => {
    if (!selRect) return null
    const gap = 8
    const edge = 4
    // Before the first measurement the bar is not on screen yet; its own width would be 0 and the
    // clamp would be meaningless, so it is placed at the selection's left edge and corrected.
    const left = placement.boxW > 0
      ? Math.max(edge, Math.min(selRect.x, placement.boxW - placement.barW - edge))
      : selRect.x
    const above = selRect.y - placement.barH - gap
    return { left, top: above < edge ? selRect.y + selRect.h + gap : above }
  }, [selRect, placement])

  if (problem) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center px-6 text-center">
        <span className="text-destructive/70 text-[13px]">{problem}</span>
      </div>
    )
  }

  const editingMode = mode === 'inspect'
  const hasSelection = editingMode && Boolean(selPath)
  const canUndo = history.undo > 0
  const canRedo = history.redo > 0

  return (
    /* The page's box, and nothing else: whichever face is on screen fills it at the same size, so
       switching between reading and editing moves nothing around the page. The controls are inside
       this box rather than above it — they come and go with the selection, and a row that appeared
       would take a strip of the page with it every time somebody clicked an element. */
    <div ref={boxRef} className="relative flex-1 min-h-0 rounded-[12px] overflow-hidden bg-white shadow-minimal">
      {mode !== 'inspect' && address && !leavingEditor ? (
        /* The file itself, at the address its folder is served at. Its own server answers, so a
           relative stylesheet, a module script and `fetch` all mean what the file says — none of
           which a document drawn from text can promise. Reading only: editing needs the probe, and
           the probe only exists inside the drawn document below.

           The frame shares no origin with the app (`file://` or the hub's own address stays
           opaque), so `allow-same-origin` stays off — otherwise it would be this app. A
           `craft-local://` label is an origin of its own, so the frame may keep it. Top
           navigation, popups and downloads also stay off — a previewed page is read, and those
           three are how one leaves. */
        <iframe
          key={`served:${address}:${reloadToken}:${servedGeneration}`}
          sandbox={
            ownOrigin
              ? 'allow-scripts allow-same-origin allow-forms'
              : 'allow-scripts allow-forms'
          }
          src={address}
          title={src}
          onLoad={autoFocus ? (event) => focusFrame(event.currentTarget) : undefined}
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        frame && (
          <iframe
            key={`drawn:${frame.key}`}
            ref={iframeRef}
            sandbox="allow-scripts allow-forms"
            srcDoc={frame.html}
            onLoad={(event) => {
              handleFrameLoad()
              if (autoFocus) focusFrame(event.currentTarget)
            }}
            title={src}
            className="absolute inset-0 h-full w-full border-0"
          />
        )
      )}

      {/* Reading the page: the frame, and nothing over it. No status chip, no save word, no
          controls — a page someone is only *looking at* should not be decorated with the editor's
          chrome. */}
      {editingMode && (
        <>
          {/* What is selected, and what a click does: the page's own bottom-left corner, which is where
              the element picker puts its chip and out of the way of the thing it names. Not interactive
              — a chip that swallowed a click aimed at the page would be worse than no chip. */}
          <div className="absolute bottom-2 left-2 max-w-[70%] flex items-center gap-2 px-2 py-0.5 rounded-[6px] text-[12px] bg-background/85 backdrop-blur-sm shadow-minimal text-muted-foreground pointer-events-none">
            <span className={cn('truncate', status?.kind === 'error' && 'text-destructive/80')}>{statusLine}</span>
          </div>

          {/* The file: a word at the top-right, and the decision in the middle if it changed on disk
              under edits of our own. */}
          <FileSaveStatus
            saveState={saveState}
            conflict={conflict !== null}
            onReloadFromDisk={reloadFromDisk}
            onKeepMine={keepMine}
          />
        </>
      )}

      {/* The controls, over the page, following what they act on. Positioned, not laid out: the
          page behind them is never resized by their appearing. */}
      {editingMode && hasSelection && barPosition && (
        <div
          ref={barRef}
          style={{ left: barPosition.left, top: barPosition.top }}
          className="absolute z-10 flex items-center gap-1 px-1 py-0.5 rounded-[8px] border bg-background/90 backdrop-blur-sm shadow-minimal"
        >
          <FormatButton label={t('editor.bold')} active={selStyle.bold} onClick={() => sendStyle('bold')}>
            <Bold className="w-3.5 h-3.5" />
          </FormatButton>
          <FormatButton label={t('editor.italic')} active={selStyle.italic} onClick={() => sendStyle('italic')}>
            <Italic className="w-3.5 h-3.5" />
          </FormatButton>
          <FormatButton label={t('editor.underline')} active={selStyle.underline} onClick={() => sendStyle('underline')}>
            <Underline className="w-3.5 h-3.5" />
          </FormatButton>
          <FormatButton label={t('editor.strikethrough')} active={selStyle.strike} onClick={() => sendStyle('strike')}>
            <Strikethrough className="w-3.5 h-3.5" />
          </FormatButton>
          <FormatButton label={t('preview.htmlEditSmaller')} onClick={() => sendStyle('fontSize', '-')}>
            <Minus className="w-3.5 h-3.5" />
          </FormatButton>
          <FormatButton label={t('preview.htmlEditBigger')} onClick={() => sendStyle('fontSize', '+')}>
            <Plus className="w-3.5 h-3.5" />
          </FormatButton>

          <span className="mx-1 h-4 w-px bg-border" />

          <FormatButton label={t('menu.undo')} disabled={!canUndo} onClick={doUndo}>
            <Undo2 className="w-3.5 h-3.5" />
          </FormatButton>
          <FormatButton label={t('menu.redo')} disabled={!canRedo} onClick={doRedo}>
            <Redo2 className="w-3.5 h-3.5" />
          </FormatButton>

          <FormatButton
            label={t('preview.htmlEditSendToChat')}
            disabled={!onSendToChat}
            onClick={sendSelectionToChat}
          >
            <Send className="w-3.5 h-3.5" />
          </FormatButton>

          <span className="mx-1 h-4 w-px bg-border" />

          <FormatButton label={t('common.delete')} onClick={() => postToFrame('remove-selection')}>
            <Trash2 className="w-3.5 h-3.5" />
          </FormatButton>
        </div>
      )}
    </div>
  )
}

function FormatButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'p-1 rounded-[6px] transition-all select-none',
        'text-muted-foreground/60 hover:text-foreground',
        active && 'bg-background shadow-minimal text-foreground',
        'disabled:opacity-30 disabled:hover:text-muted-foreground/60',
        'focus:outline-none focus-visible:ring-1 focus-visible:ring-ring',
      )}
    >
      {children}
    </button>
  )
}
