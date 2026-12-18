/**
 * What draws each fence — the heavy half of `fences`, kept apart from it.
 *
 * `fences` is the table everything can afford to read (the code block, the picker, the type of a
 * fence name). This module is the one that has to import a PDF viewer and a spreadsheet, so only the
 * two callers that actually draw something import it: the reader (`Markdown`) and the editor's
 * in-place blocks (`SourceEditor`).
 *
 * **One implementation per block, and one place that says how each is called.** Before this, the
 * `minimal` and `full` render modes each had their own chain of `if`s naming the same nine
 * components, and the rich editor had a third copy of the mapping with slightly different arguments
 * (a drawio block told to leave the mouse alone, for instance). A fence's arguments are a property
 * of the fence, so they live here with it rather than at each call site.
 */

import * as React from 'react'
import { MarkdownDatatableBlock } from './MarkdownDatatableBlock'
import { MarkdownDiffBlock } from './MarkdownDiffBlock'
import { MarkdownDocBlock } from './MarkdownDocBlock'
import { MarkdownDrawioBlock } from './MarkdownDrawioBlock'
import { MarkdownHtmlBlock } from './MarkdownHtmlBlock'
import { MarkdownTimelineBlock } from './MarkdownTimelineBlock'
import { MarkdownImageBlock } from './MarkdownImageBlock'
import { MarkdownMediaBlock } from './MarkdownMediaBlock'
import { MarkdownJsonBlock } from './MarkdownJsonBlock'
import { MarkdownLatexBlock } from './MarkdownLatexBlock'
import { MarkdownMermaidBlock } from './MarkdownMermaidBlock'
import { MarkdownMindmapBlock } from './MarkdownMindmapBlock'
import { MarkdownXmindBlock } from './MarkdownXmindBlock'
import { MarkdownOfficeBlock } from './MarkdownOfficeBlock'
import { MarkdownPdfBlock } from './MarkdownPdfBlock'
import { MarkdownSpreadsheetBlock } from './MarkdownSpreadsheetBlock'
import type { FenceDrawing } from './fences'
import type { FileLinkClick, FileOpenHandler } from './link-target'

export interface FenceRenderContext {
  /** A link inside the block goes where the document's links go. */
  onUrlClick?: (url: string, click?: FileLinkClick) => void
  /** A file named inside the block opens where the document's files open. */
  onFileClick?: FileOpenHandler
  /**
   * A diagram's own expand button.
   *
   * False for the first mermaid fence of a message, whose corner is already taken by the turn's
   * fullscreen button — the rule the renderer has always applied, kept with the block it applies to.
   */
  showExpandButton?: boolean
  /**
   * Whether a block may take the mouse.
   *
   * A conversation is read, so its diagrams and pages are live. An *editor* is not: a click there
   * belongs to the document — it places the cursor — so the blocks drawn in one are told to leave
   * the mouse alone.
   */
  interactive?: boolean
}

export interface FenceRenderProps {
  /** The fence's body, verbatim. */
  code: string
  className?: string
  ctx: FenceRenderContext
}

/** A component that draws one fence. Uniform, so the table below can be exhaustive. */
export type FenceRenderer = React.ComponentType<FenceRenderProps>

/**
 * The implementation of every drawing.
 *
 * Typed as a complete record of `FenceDrawing` rather than a lookup, so the two cannot drift: a
 * drawing this table is missing is a type error, and a key it should not have is one too. That is
 * the check the old `preview-block-languages` docstring described, in the one place it still holds.
 */
const FENCE_COMPONENTS: Record<FenceDrawing, FenceRenderer> = {
  datatable: ({ code, className }) => <MarkdownDatatableBlock code={code} className={className} />,
  spreadsheet: ({ code, className, ctx }) => (
    <MarkdownSpreadsheetBlock code={code} className={className} onFileClick={ctx.onFileClick} />
  ),
  diff: ({ code, className }) => <MarkdownDiffBlock code={code} className={className} />,
  json: ({ code, className }) => <MarkdownJsonBlock code={code} className={className} />,
  latex: ({ code, className }) => <MarkdownLatexBlock code={code} className={className} />,
  mermaid: ({ code, className, ctx }) => (
    <MarkdownMermaidBlock
      code={code}
      className={className}
      showExpandButton={ctx.showExpandButton ?? true}
      interactive={ctx.interactive ?? true}
    />
  ),
  mindmap: ({ code, className, ctx }) => (
    <MarkdownMindmapBlock
      code={code}
      className={className}
      showExpandButton={ctx.showExpandButton ?? true}
      interactive={ctx.interactive ?? true}
    />
  ),
  'drawio-preview': ({ code, className, ctx }) => (
    <MarkdownDrawioBlock
      code={code}
      className={className}
      onFileClick={ctx.onFileClick}
      interactive={ctx.interactive ?? true}
    />
  ),
  'xmind-preview': ({ code, className, ctx }) => (
    <MarkdownXmindBlock code={code} className={className} onFileClick={ctx.onFileClick} />
  ),
  'html-preview': ({ code, className, ctx }) => (
    <MarkdownHtmlBlock code={code} className={className} onFileClick={ctx.onFileClick} />
  ),
  'timeline-preview': ({ code, className, ctx }) => (
    <MarkdownTimelineBlock code={code} className={className} onFileClick={ctx.onFileClick} />
  ),
  'office-preview': ({ code, className, ctx }) => (
    <MarkdownOfficeBlock code={code} className={className} onFileClick={ctx.onFileClick} />
  ),
  'pdf-preview': ({ code, className, ctx }) => (
    <MarkdownPdfBlock code={code} className={className} onFileClick={ctx.onFileClick} />
  ),
  'image-preview': ({ code, className, ctx }) => (
    <MarkdownImageBlock
      code={code}
      className={className}
      onFileClick={ctx.onFileClick}
      onUrlClick={ctx.onUrlClick}
    />
  ),
  'video-preview': ({ code, className, ctx }) => (
    <MarkdownMediaBlock
      code={code}
      kind="video"
      className={className}
      onFileClick={ctx.onFileClick}
      onUrlClick={ctx.onUrlClick}
      interactive={ctx.interactive}
    />
  ),
  'audio-preview': ({ code, className, ctx }) => (
    <MarkdownMediaBlock
      code={code}
      kind="audio"
      className={className}
      onFileClick={ctx.onFileClick}
      onUrlClick={ctx.onUrlClick}
      interactive={ctx.interactive}
    />
  ),
  'markdown-preview': ({ code, className, ctx }) => (
    <MarkdownDocBlock
      code={code}
      className={className}
      onUrlClick={ctx.onUrlClick}
      onFileClick={ctx.onFileClick}
    />
  ),
}

/** The block for a drawing, or null for one this build has no component for. */
export function renderFence(
  drawing: FenceDrawing,
  code: string,
  className: string | undefined,
  ctx: FenceRenderContext,
): React.ReactElement | null {
  const Block = FENCE_COMPONENTS[drawing]
  if (!Block) return null
  return <Block code={code} className={className} ctx={ctx} />
}

export { FENCE_COMPONENTS }
