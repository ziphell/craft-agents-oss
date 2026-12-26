/**
 * MarkdownMediaBlock - a `video-preview` / `audio-preview` fence, played where it is written.
 *
 * The file is **served**, through `mediaUrl`, and never read into a data URL: a player has to seek,
 * and a base64 copy of a clip is memory that stays with the message for as long as it is on screen.
 *
 * A block mounts only near the viewport (`useInView`), the rule the pdf block already follows. The
 * transcript pages older turns in, but what is mounted has no per-turn windowing: a long turn can
 * hold a dozen players, and each would keep a decoder and a buffer at scroll position zero. **A player that is playing stays mounted** — the
 * browser's own rule, and the one a person expects: scrolling past a clip does not stop it. What
 * unmounting costs is paid only by a player nobody is using: paused **and** out of view.
 *
 * Players do not pause each other: several clips may sound at once, and the person pressing play
 * on each one is the one who decides that.
 *
 * A video's cover is its **first frame**, read once from a muted element that is thrown away as soon
 * as the frame is drawn. The frame is a small JPEG in a bounded cache — the cover is what is shown
 * while the player is not mounted, and decoding the clip again to draw it would be the cost the
 * unmounting above exists to avoid. **Only a file this app serves is read**: a remote host's CORS,
 * range support and redirects are not ours to promise, so an online address keeps the icon cover
 * instead of a request that probably fails.
 *
 * A fence may name one clip (`src`) or a list (`items`, each with a `label`), the shape the sibling
 * preview blocks use. Only the item on screen gets a player: each mounted player holds a decoder
 * and a buffer, so the list is a navigator over one player rather than several hidden ones.
 *
 * In an editor the block is a cover rather than a player: a click there belongs to the document, and
 * a player would take it.
 */

import * as React from 'react'
import { FileAudio, Video } from 'lucide-react'
import { isPublicHttpsUrl } from '@craft-agent/shared/utils/url-safety'
import { cn } from '../../lib/utils'
import { mediaUrl } from '../../lib/media-url'
import { useInView } from '../../hooks/useInView'
import { CodeBlock } from './CodeBlock'
import { parseMarkdownPreviewSpec, normalizePreviewItems } from './markdown-preview-helpers'
import { describeFileContextMenu, resolveMarkdownLinkTarget, type FileLinkClick, type FileOpenHandler } from './link-target'
import { ItemNavigator } from '../overlay/ItemNavigator'

export type MarkdownMediaKind = 'video' | 'audio'

export interface MarkdownMediaBlockProps {
  /** The fence's body, verbatim: `{"src": "/path/clip.mp4", "title": "…"}`. */
  code: string
  kind: MarkdownMediaKind
  className?: string
  /** A right click asks for the file's menu, at the pointer. */
  onFileClick?: FileOpenHandler
  /** A right click on a source the browser fetches itself asks for its address's menu. */
  onUrlClick?: (url: string, click?: FileLinkClick) => void
  /**
   * Whether the block may take the mouse. False in an editor, where a click places the cursor.
   * Absent in a conversation and in a document opened to be read.
   */
  interactive?: boolean
}

/** A destination the browser fetches itself — no workspace path to serve. */
function isRemoteSource(src: string): boolean {
  return /^(?:https?|blob|data):/i.test(src)
}

/** Bytes the page already holds: no address to open and nothing a file menu can act on. */
function isInlineSource(src: string): boolean {
  return /^(?:data|blob):/i.test(src)
}

/**
 * A `file:` URL names a path, and the player is served **paths** — the same spelling a file link
 * uses. Without this the `file:` form would be handed to the media server as a path it does not
 * recognize, and the block would fail without saying why.
 */
function normalizeMediaSource(src: string | null): string | null {
  if (!src || !/^file:/i.test(src)) return src
  const target = resolveMarkdownLinkTarget(src)
  return target.kind === 'file' ? target.path : src
}

/**
 * The element this block is playing from, paused when it leaves the DOM.
 *
 * An unmounted `<video>` still holds its decoder and buffered bytes; pausing it on the way out
 * lets the browser release them. React calls a ref callback with `null` when the element goes.
 *
 * The source is captured **at attach time** and given back with the element: a change of `src`
 * unmounts the old element after the new source is already in hand, and the old place must be
 * filed under the old source, not the new one. `onDetach` lives in a ref so the returned callback
 * stays stable — a changing identity would detach and re-attach the element on every render.
 */
function useMediaElementRef(
  src: string | null,
  onDetach: (element: HTMLMediaElement, src: string) => void,
): (element: HTMLMediaElement | null) => void {
  const attached = React.useRef<{ element: HTMLMediaElement; src: string } | null>(null)
  const srcRef = React.useRef(src)
  srcRef.current = src
  const detachRef = React.useRef(onDetach)
  detachRef.current = onDetach

  return React.useCallback((element: HTMLMediaElement | null) => {
    const previous = attached.current
    if (previous && previous.element !== element) {
      detachRef.current(previous.element, previous.src)
      previous.element.pause()
      attached.current = null
    }
    if (element) attached.current = { element, src: srcRef.current ?? '' }
  }, [])
}

/**
 * A frame and the dimensions it was drawn from, so the block can reserve the player's exact box
 * while the player is unmounted. Without the dimensions the cover and the player can have
 * different heights, which moves everything below the block as it scrolls in and out of view.
 */
interface VideoFrame {
  frame: string
  width: number
  height: number
}

/**
 * First frames, as small JPEG data URLs, least recently used last.
 *
 * The bound is a count rather than bytes because every entry is a thumbnail-sized JPEG — what a
 * transcript can grow without limit is the number of clips, not the size of one frame.
 */
const POSTER_CACHE_MAX = 24
const posters = new Map<string, VideoFrame>()
const posterRequests = new Map<string, Promise<VideoFrame | null>>()

/** Dimensions seen on a mounted player, for clips with no cover (a remote address). */
const SIZES_CACHE_MAX = 64
const sizes = new Map<string, { width: number; height: number }>()

function rememberSize(src: string, width: number, height: number): void {
  if (!src || !width || !height) return
  sizes.delete(src)
  sizes.set(src, { width, height })
  while (sizes.size > SIZES_CACHE_MAX) {
    const oldest = sizes.keys().next().value
    if (oldest === undefined) break
    sizes.delete(oldest)
  }
}

function knownSize(src: string): { width: number; height: number } | undefined {
  return sizes.get(src)
}

function rememberPoster(src: string, entry: VideoFrame): VideoFrame {
  posters.set(src, entry)
  rememberSize(src, entry.width, entry.height)
  while (posters.size > POSTER_CACHE_MAX) {
    const oldest = posters.keys().next().value
    if (oldest === undefined) break
    posters.delete(oldest)
  }
  return entry
}

/** A frame already read for this file, moved to the front of the line by the look. */
function knownPoster(src: string): VideoFrame | undefined {
  const hit = posters.get(src)
  if (hit === undefined) return undefined
  posters.delete(src)
  posters.set(src, hit)
  return hit
}

/** A frame of `video` as a small JPEG data URL, or null when it has no frame to give. */
function frameDataUrl(video: HTMLVideoElement): string | null {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null
  try {
    const scale = Math.min(1, 640 / video.videoWidth)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.7)
  } catch {
    // A tainted canvas — a host that would not answer with CORS — has no frame to give.
    return null
  }
}

/** Resolve when `video` fires `event`, or after `ms` — whichever comes first. */
function waitForVideoEvent(video: HTMLVideoElement, event: 'loadeddata' | 'seeked', ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false
    const finish = (): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      video.removeEventListener(event, finish)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    video.addEventListener(event, finish, { once: true })
  })
}

/**
 * Draw one frame of `url` into a canvas, then let the element go.
 *
 * The cover is the clip's own first frame. The element asks for the bytes with CORS (`media-host`
 * answers `access-control-allow-origin: *`), which is what keeps the canvas readable — without it,
 * drawing a served frame taints it and no data URL can be taken. A file whose codec will not
 * decode, or a remote host that refuses CORS, simply has no cover; the caller falls back to the
 * icon.
 */
async function readFirstFrame(src: string, url: string): Promise<VideoFrame | null> {
  const video = document.createElement('video')
  try {
    video.crossOrigin = 'anonymous'
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.src = url

    const hasMetadata = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 8000)
      const finish = (ok: boolean) => {
        clearTimeout(timer)
        video.removeEventListener('loadedmetadata', onLoaded)
        video.removeEventListener('error', onError)
        resolve(ok)
      }
      const onLoaded = () => finish(true)
      const onError = () => finish(false)
      video.addEventListener('loadedmetadata', onLoaded)
      video.addEventListener('error', onError)
    })
    if (!hasMetadata || !video.videoWidth || !video.videoHeight) return null

    // The first frame: a browser only paints a frame it has decoded, so wait for `loadeddata`
    // instead of reading the element while it is still at metadata.
    if (video.readyState < 2) await waitForVideoEvent(video, 'loadeddata', 3000)
    if (!video.videoWidth || !video.videoHeight) return null

    let frame = frameDataUrl(video)
    if (!frame) {
      // No frame at zero (some files only decode once asked): nudge a millisecond past zero and
      // take the frame that seek yields.
      const duration = Number.isFinite(video.duration) ? Math.max(0, video.duration) : 0
      const nudge = duration > 0 ? Math.min(0.001, duration / 2) : 0.001
      try {
        video.currentTime = nudge
      } catch {
        /* not seekable — nothing left to try */
      }
      await waitForVideoEvent(video, 'seeked', 3000)
      if (!video.videoWidth || !video.videoHeight) return null
      frame = frameDataUrl(video)
    }
    return frame ? rememberPoster(src, { frame, width: video.videoWidth, height: video.videoHeight }) : null
  } catch {
    return null
  } finally {
    // Let the decoder and its buffer go now, not when the element happens to be collected.
    video.removeAttribute('src')
    video.load()
  }
}

/** The cover for a clip: the cached frame, or a read that lands after it is drawn. */
function useVideoPoster(src: string | null, url: string | null, enabled: boolean): VideoFrame | null {
  const [poster, setPoster] = React.useState<VideoFrame | null>(() => (src ? posters.get(src) ?? null : null))

  React.useEffect(() => {
    if (!src) {
      setPoster(null)
      return
    }
    const cached = knownPoster(src)
    setPoster(cached ?? null)
    if (cached || !url || !enabled) return
    let cancelled = false
    const pending = posterRequests.get(src) ?? readFirstFrame(src, url)
    posterRequests.set(src, pending)
    void pending
      .then((frame) => {
        if (!cancelled && frame) setPoster(frame)
      })
      .finally(() => {
        if (posterRequests.get(src) === pending) posterRequests.delete(src)
      })
    return () => {
      cancelled = true
    }
  }, [src, url, enabled])

  return poster
}

export function MarkdownMediaBlock({
  code,
  kind,
  className,
  onFileClick,
  onUrlClick,
  interactive = true,
}: MarkdownMediaBlockProps) {
  const spec = React.useMemo(() => parseMarkdownPreviewSpec(code), [code])
  /** One clip (`src`) or a list (`items`): the same spec shape the sibling preview blocks use. */
  const items = React.useMemo(() => normalizePreviewItems(spec), [spec])
  const [activeIndex, setActiveIndex] = React.useState(0)
  // A streamed fence can be rewritten with fewer items; the index follows the list down.
  const safeIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0
  React.useEffect(() => {
    if (activeIndex > items.length - 1) setActiveIndex(0)
  }, [activeIndex, items.length])
  const activeItem = items[safeIndex]
  const src = normalizeMediaSource(activeItem?.src ?? null)
  const title = activeItem?.label ?? spec?.title ?? (src ? src.split(/[\\/]/).pop() ?? src : '')
  const hasMultiple = items.length > 1
  const [viewportRef, inView] = useInView<HTMLDivElement>({ rootMargin: '300px 0px' })
  /** Playback survives scrolling: the element stays mounted while it is playing. */
  const [isPlaying, setIsPlaying] = React.useState(false)
  /**
   * The frame the player was paused on, filed under the clip it belongs to.
   *
   * A remote element cannot be read into a canvas without the host's CORS, so it has no held frame
   * — its paused picture is restored by seeking when it comes back. For a served file the paused
   * frame becomes the cover, so scrolling away and back keeps the exact picture you stopped on.
   *
   * The source is stored with the frame rather than reset by an effect: a block whose `src` changes
   * renders once with the old state, and an old picture under a new clip is a flash nobody asked for.
   */
  const [held, setHeld] = React.useState<{ src: string } & VideoFrame | null>(null)
  /** The last capture, so leaving the element without moving does not encode the same frame twice. */
  const heldRef = React.useRef<{ src: string; at: number } & VideoFrame | null>(null)
  const heldFrameTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Size read from a mounted player, for a clip whose cover is not available (a remote address). */
  const [measured, setMeasured] = React.useState<{ src: string; width: number; height: number } | null>(null)
  const remote = !!src && isRemoteSource(src)
  const online = !!src && /^https?:\/\//i.test(src)
  const source = src ? (remote ? src : mediaUrl(src)) : null
  // An address that names the person's own machine or network is never requested: the block keeps
  // its cover, and the address's menu is still one deliberate click away.
  const blocked = online && !isPublicHttpsUrl(src ?? '')
  /** Keep the frame the player is on, filed under the clip it belongs to. */
  const captureHeldFrame = (media: HTMLMediaElement, frameSrc: string) => {
    if (kind !== 'video' || online || media.ended) return
    const video = media as HTMLVideoElement
    const frame = frameDataUrl(video)
    if (!frame) return
    const entry = { frame, width: video.videoWidth, height: video.videoHeight }
    heldRef.current = { src: frameSrc, at: media.currentTime, ...entry }
    setHeld({ src: frameSrc, ...entry })
  }
  /**
   * Where this block's clips were left, in seconds — one place per item.
   *
   * A paused player is unmounted once it leaves the viewport — its decoder and buffer are the cost
   * unmounting exists to avoid. The places are kept per **block**, not per file: two blocks naming
   * the same clip are two players, and one must not move the other (the comparison case: pause
   * each at a different frame and scroll between them). The map lives with the block, so it is
   * bounded by the items in the fence and needs no shared cache.
   */
  const savedPositions = React.useRef(new Map<string, number>())
  const mediaElementRef = useMediaElementRef(src, (element, elementSrc) => {
    savedPositions.current.set(elementSrc, element.ended ? 0 : element.currentTime)
    if (kind !== 'video' || online || elementSrc !== src || element.ended) return
    // A pause or a settled scrub may already have kept this exact frame.
    const last = heldRef.current
    if (last && last.src === elementSrc && Math.abs(last.at - element.currentTime) < 0.05) return
    captureHeldFrame(element, elementSrc)
  })
  // Read the frame only for a file this app serves. A remote host's CORS, range support and
  // redirects are not ours to promise, so its cover is the icon — not a request that probably
  // fails, and not a seek whose cost depends on somebody else's server.
  const poster = useVideoPoster(
    kind === 'video' ? src : null,
    kind === 'video' ? source : null,
    inView && !online,
  )

  React.useEffect(() => () => {
    if (heldFrameTimer.current) clearTimeout(heldFrameTimer.current)
  }, [])

  if (!spec || !src) {
    return <CodeBlock code={code} language="json" mode="full" className={className} />
  }

  // The editor's block is a cover: a click there belongs to the document, not to the player.
  const drawPlayer = (inView || isPlaying) && interactive && !blocked
  const Icon = kind === 'video' ? Video : FileAudio

  /**
   * What a freshly mounted player should show.
   *
   * A remembered place wins — coming back resumes there. Otherwise a **remote video** is nudged a
   * hair past zero: the value has to change for the browser to decode and paint a frame without
   * playing, and a millisecond is not a place a person can see. A local file already has its
   * cover, and audio has no frame at all, so neither pays that seek.
   */
  const preparePlayback = (media: HTMLMediaElement) => {
    const saved = (src ? savedPositions.current.get(src) : undefined) ?? 0
    const duration = media.duration
    const resumable = saved >= 0.5 && !(Number.isFinite(duration) && saved >= duration - 0.25)
    if (resumable) {
      media.currentTime = saved
      return
    }
    // `readyState >= 2` means a frame is already there — a fast remount can have one, and a seek
    // would buy nothing.
    if (kind === 'video' && online && duration > 0 && media.readyState < 2) {
      media.currentTime = 0.001
    }
  }

  /** Keep the frame the player is on; a remote element cannot be read. */
  const rememberHeldFrame = (media: HTMLMediaElement) => captureHeldFrame(media, src)

  /**
   * Move the block's one player to another item.
   *
   * The element is keyed by source, so the outgoing player unmounts (and pauses) on its own; the
   * playing flag is cleared here rather than left to that pause, because a pause from an element
   * that is already gone is not a state to draw from.
   */
  const selectItem = React.useCallback((index: number) => {
    setIsPlaying(false)
    setActiveIndex(index)
  }, [])

  /** Keep the size the player reports: a remote clip has no cover, and its box must still hold still. */
  const handleLoadedMetadata = (media: HTMLMediaElement) => {
    if (kind === 'video' && src) {
      const video = media as HTMLVideoElement
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        rememberSize(src, video.videoWidth, video.videoHeight)
        setMeasured((previous) =>
          previous && previous.src === src && previous.width === video.videoWidth && previous.height === video.videoHeight
            ? previous
            : { src, width: video.videoWidth, height: video.videoHeight },
        )
      }
    }
    preparePlayback(media)
  }

  // The paused frame wins over the first-frame poster: it is the picture the person stopped on.
  // It is only the cover for the clip it was captured from, never a picture under another one.
  const cover = held && held.src === src ? held : poster
  // The box is sized by the clip's own dimensions in every state — player, cover, or icon — so
  // mounting and unmounting the player as it scrolls past never changes the block's height.
  const dimensions: { width: number; height: number } | null =
    kind === 'video'
      ? cover ??
        (measured && measured.src === src ? measured : null) ??
        (src ? knownSize(src) ?? null : null)
      : null
  const videoBoxStyle: React.CSSProperties | undefined = dimensions
    ? { aspectRatio: `${dimensions.width} / ${dimensions.height}`, maxHeight: 420 }
    : undefined

  return (
    <div
      ref={viewportRef}
      className={cn('relative my-2 overflow-hidden rounded-[8px] bg-background shadow-minimal', className)}
      onContextMenu={(event) => {
        // An editor's block leaves the right click to the document: a click there belongs to the
        // editor, and a player would take it. (The editor stops the event itself; this keeps the
        // block honest when a host renders it without that wrapper.)
        if (!interactive) return
        // A served file and an online address have different menus: the file's (open, reveal, copy)
        // and the address's (open in a browser). A host with neither leaves the click alone.
        // A player's left click plays or pauses; it does not open a preview.
        const click = describeFileContextMenu(event, 'file', { preview: false })
        if (remote) {
          // A `data:`/`blob:` source is the page's own bytes: there is no address to open, and a
          // menu offering one would be the only broken action. Leave the click alone.
          if (isInlineSource(src)) return
          if (!onUrlClick) return
          event.preventDefault()
          onUrlClick(src, click)
          return
        }
        if (!onFileClick) return
        event.preventDefault()
        onFileClick(src, click)
      }}
    >
      {(spec.title || hasMultiple) && (
        <div className="flex items-center gap-2 border-b border-border/50 px-3 py-1.5 text-[12px] text-muted-foreground">
          {spec.title ? <span className="min-w-0 flex-1 truncate">{spec.title}</span> : <span className="flex-1" />}
          {hasMultiple && (
            <ItemNavigator items={items} activeIndex={safeIndex} onSelect={selectItem} />
          )}
        </div>
      )}

      {drawPlayer ? (
        kind === 'video' ? (
          <div className="relative w-full bg-black" style={videoBoxStyle}>
            <video
              ref={mediaElementRef}
              key={source}
              src={source ?? undefined}
              // A served file is read back into a canvas for the paused frame, which needs a CORS
              // request (`media-host` answers `*`). A remote address is left alone: playback must
              // not start depending on whether that host sends the header.
              crossOrigin={online ? undefined : 'anonymous'}
              poster={cover?.frame}
              controls
              controlsList="nodownload noremoteplayback"
              preload="metadata"
              playsInline
              className={videoBoxStyle ? 'h-full w-full object-contain' : 'max-h-[420px] w-full bg-black'}
              onLoadedMetadata={(event) => handleLoadedMetadata(event.currentTarget)}
              onPlay={() => setIsPlaying(true)}
              onPause={(event) => {
                setIsPlaying(false)
                rememberHeldFrame(event.currentTarget)
              }}
              onSeeked={(event) => {
                // A scrub that settles while paused is the picture the person chose — even without
                // ever pressing play. Debounced, so dragging does not encode a frame per pixel.
                const media = event.currentTarget
                if (!media.paused) return
                if (heldFrameTimer.current) clearTimeout(heldFrameTimer.current)
                heldFrameTimer.current = setTimeout(() => rememberHeldFrame(media), 250)
              }}
              onEnded={() => setIsPlaying(false)}
            />
          </div>
        ) : (
          // Same height as the offscreen cover below: mounting and unmounting the player while
          // scrolling must not move the message, or the scroll position jumps under the reader.
          <div className="flex h-[120px] items-center px-3">
            <audio
              ref={mediaElementRef}
              key={source}
              src={source ?? undefined}
              controls
              controlsList="nodownload noremoteplayback"
              preload="metadata"
              className="w-full"
              onLoadedMetadata={(event) => preparePlayback(event.currentTarget)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
            />
          </div>
        )
      ) : cover ? (
        <div className="relative w-full bg-black" style={videoBoxStyle}>
          <img
            src={cover.frame}
            alt={title}
            className={videoBoxStyle ? 'h-full w-full object-contain' : 'max-h-[420px] w-full bg-black object-contain'}
            draggable={false}
          />
        </div>
      ) : (
        <div
          title={blocked ? src : undefined}
          className={cn(
            'flex items-center justify-center gap-2 text-muted-foreground',
            videoBoxStyle ? 'w-full' : 'h-[120px]',
          )}
          style={videoBoxStyle}
        >
          <Icon className="h-5 w-5" />
          <span className="truncate text-[13px]">{title}</span>
        </div>
      )}
    </div>
  )
}
