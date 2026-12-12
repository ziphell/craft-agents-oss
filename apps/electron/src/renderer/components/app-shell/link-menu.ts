/**
 * Pure parts of the link menu (`LinkActionMenu`): its state, how a click routes, and the file
 * helpers its file branch needs.
 */

import type { FileLinkClick } from '@craft-agent/ui'

/** The open link menu: a file or a URL, and where the right click landed. */
export type LinkMenuState =
  | {
      kind: 'file'
      target: string
      /**
       * The path the host will open — the target after its own interpretation (a Windows shell's
       * `/c/…`, a `~`, a relative name). Copying a path copies this one, so what is pasted is
       * what the menu's open actions would use.
       */
      resolvedPath?: string
      x: number
      y: number
      /** A folder from a tree: it has no preview, and its file-manager action opens it. */
      directory?: boolean
      /** Nothing is at this path (checked before the menu opens): the open actions are disabled. */
      missing?: boolean
      /**
       * Whether a left click here previews. False where the click came from a face that does
       * something else (an editor's editing state, a file already in a preview, a page's own
       * link); the menu then has no "Preview" row.
       */
      preview?: boolean
      /** The link this file's picture sits inside, when there is one — Chrome shows both. */
      link?: FileLinkClick['link']
    }
  | {
      kind: 'url'
      target: string
      x: number
      y: number
      sessionId?: string
      /** The address is a picture: the menu can also copy the image itself. */
      image?: boolean
      /** A picture the page already holds (`data:`/`blob:`): copying is the only action. */
      inline?: boolean
      /** The link this picture sits inside, when there is one — Chrome shows both. */
      link?: FileLinkClick['link']
    }
  | {
      kind: 'text'
      text: string
      x: number
      y: number
      editable?: boolean
      /**
       * The click was inside a preview frame, not this document.
       *
       * There is no field here to restore a selection into: the command has to be put back where
       * the click was by the main process (see `editable-frame.ts`), so the menu must not try.
       */
      inFrame?: boolean
      /** The same selection as the document's own markup, when the frame could give it. */
      html?: string
    }

export type LinkOpenRoute =
  | { kind: 'menu'; x: number; y: number }
  | { kind: 'direct' }
  | { kind: 'none' }

/**
 * How a link click is handled.
 *
 * A plain click opens the link (a file previews, an address goes to the browser the person chose);
 * a right click opens the menu at the pointer. A host with no menu (the Web UI) has nothing to
 * offer, and must not turn a right click into an open.
 */
export function routeLinkOpen(click: FileLinkClick | undefined, menuEnabled: boolean): LinkOpenRoute {
  if (!click) return { kind: 'direct' }

  if (click.button === 'right') {
    return menuEnabled ? { kind: 'menu', x: click.x, y: click.y } : { kind: 'none' }
  }

  return { kind: 'direct' }
}

/** `.html`/`.htm` pages get the two browser choices instead of "open in default app". */
export function opensInBrowser(path: string): boolean {
  return /\.html?$/i.test(path)
}

/**
 * The file's name, for the menu's title.
 *
 * The folder is deliberately not shown: the menu opens on the file the person right-clicked, and
 * the link's own hover tooltip already carries the full path. Repeating it here only adds height.
 */
export function linkMenuName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '') || path
  const cut = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  return cut < 0 ? trimmed : trimmed.slice(cut + 1)
}
