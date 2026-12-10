/**
 * MarkdownImage - the `<img>` a document's pictures are drawn with.
 *
 * A plain `<img>` for everything a browser fetches on its own. For a destination that names a
 * file — beside the document, or spelled out as an absolute path — the file is read through the
 * platform and shown as a data URL. A path is a fact about the machine, not an address, so it is
 * never handed to the browser, which would either strip it or fetch it from its own origin.
 *
 * The picture is only ever an `<img>`, and that is the point: an SVG shown this way is drawn
 * in the browser's static image mode, so nothing inside it runs and nothing inside it is
 * fetched. Inlining the same markup into the DOM would be a different question, and one this
 * component does not ask.
 */

import * as React from 'react'
import { isPublicHttpsUrl } from '@craft-agent/shared/utils/url-safety'
import { usePlatform } from '../../context/PlatformContext'
import { imageFilePath } from './document-path'
import { describeFileContextMenu, type FileLinkClick, type FileOpenHandler } from './link-target'

export interface MarkdownImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** The folder the document lives in; a relative `src` is read from there. */
  baseDir?: string
  /** A right click on a picture of a file asks for that file's menu, at the pointer. */
  onFileClick?: FileOpenHandler
  /** A right click on an online picture asks for its address's menu, at the pointer. */
  onUrlClick?: (url: string, click?: FileLinkClick) => void
  /** react-markdown's own node, dropped here rather than spread onto the element. */
  node?: unknown
}

/** An address a browser loads — the pictures a document names online. */
function isOnlineImage(src: string): boolean {
  return /^https?:\/\//i.test(src)
}

/** A picture the page already holds — no address to open, only bytes to copy. */
function isInlineImage(src: string): boolean {
  return /^(?:data|blob):/i.test(src)
}

/**
 * An address that names this machine or the network it sits on.
 *
 * Such a picture is not fetched when the message is drawn — a message (or a model quoting one)
 * must not be able to probe the person's intranet from their own browser. The host still resolves
 * names, so this catches the direct form a message can spell.
 */
function isBlockedAddress(src: string | null | undefined): boolean {
  return typeof src === 'string' && /^https?:\/\//i.test(src.trim()) && !isPublicHttpsUrl(src)
}

export function MarkdownImage({ src, alt, baseDir, onFileClick, onUrlClick, node, ...props }: MarkdownImageProps) {
  const { onReadFileDataUrl } = usePlatform()
  // A destination that names a file is read through the platform — relative to the document,
  // or absolute as written. A URL a browser fetches has no file and keeps its address.
  const filePath = imageFilePath(baseDir, src)
  const [dataUrl, setDataUrl] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!filePath || !onReadFileDataUrl) return
    let cancelled = false
    setDataUrl(null)
    onReadFileDataUrl(filePath)
      .then((url) => {
        if (!cancelled) setDataUrl(url)
      })
      .catch(() => {
        // The host refused the read, or there is no such file. There is then no picture to
        // show, and the read is the thing that said so — this is a document's picture, not a
        // report about one.
      })
    return () => {
      cancelled = true
    }
  }, [filePath, onReadFileDataUrl])

  // A picture that names the person's own machine or network is not requested when the message
  // is drawn. It keeps its words: dropping it silently would read as a broken document.
  if (isBlockedAddress(src)) {
    const label = typeof alt === 'string' && alt.trim() ? alt : String(src)
    return (
      <span
        title={typeof src === 'string' ? src : undefined}
        className="inline-block max-w-full truncate align-middle text-muted-foreground"
      >
        {label}
      </span>
    )
  }

  // A relative destination is never handed to the browser: it would be requested from the
  // renderer's origin, which is not where the document is. Until the file has been read there
  // is nothing to put in `src`.
  return (
    <img
      {...props}
      src={filePath ? dataUrl ?? undefined : src}
      alt={alt}
      onContextMenu={(event) => {
        // A picture written in a document has no click of its own: the left button does not
        // preview it, so the menu does not offer to.
        const click = describeFileContextMenu(event, 'file', { preview: false })
        if (filePath) {
          if (!onFileClick) return
          event.preventDefault()
          onFileClick(filePath, click)
          return
        }
        const source = typeof src === 'string' ? src.trim() : ''
        if (!source) return
        if (isInlineImage(source)) {
          if (!onUrlClick) return
          event.preventDefault()
          onUrlClick(source, { ...click, image: true, inline: true })
          return
        }
        if (!isOnlineImage(source) || !onUrlClick) return
        event.preventDefault()
        onUrlClick(source, { ...click, image: true })
      }}
    />
  )
}
