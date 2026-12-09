import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { BubbleMenu } from '@tiptap/react/menus'
import type { Editor } from '@tiptap/react'
import { NodeSelection } from '@tiptap/pm/state'
import {
  BetweenHorizontalEnd,
  BetweenHorizontalStart,
  BetweenVerticalEnd,
  BetweenVerticalStart,
  Bold,
  Code,
  Columns3,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Rows3,
  Sigma,
  Strikethrough,
  TextQuote,
  Trash2,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { RICH_BLOCK_EDIT_EVENT } from './rich-block-events'

// Custom event name used to signal "open inline math editor"
const INLINE_MATH_EDIT_EVENT = 'inlineMathEdit'

// ============================================================================
// Bubble menu toolbar button
// ============================================================================

function BubbleButton({
  onClick,
  isActive,
  danger,
  title,
  children,
}: {
  onClick: () => void
  isActive?: boolean
  danger?: boolean
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      // Keep the document's selection: a bubble button acts on what is selected, and moving focus
      // to the button before the click fires would leave it with nothing to act on.
      onMouseDown={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onClick={onClick}
      title={title}
      className={cn(
        'tiptap-bubble-btn',
        isActive && 'is-active',
        danger && 'is-danger',
      )}
    >
      {children}
    </button>
  )
}

// ============================================================================
// Text formatting bubble menu — Bold, Italic, Strike, Code
// ============================================================================

function linkHrefAtSelection(editor: Editor): string {
  // The link the selection is *in*, read from its edges rather than from the whole range: a range
  // that merely contains a link ("shortcut to the docs") is a new link, not an edit of that one.
  const { $from, $to } = editor.state.selection
  const mark = $from.marks().find((item) => item.type.name === 'link')
    ?? $to.marks().find((item) => item.type.name === 'link')
  return mark ? String(mark.attrs.href ?? '') : ''
}

function TextFormattingMenu({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  const [linkEditing, setLinkEditing] = React.useState(false)
  const [linkValue, setLinkValue] = React.useState('')
  const linkInputRef = React.useRef<HTMLInputElement>(null)

  const openLinkEditor = React.useCallback(() => {
    setLinkValue(linkHrefAtSelection(editor))
    setLinkEditing(true)
    queueMicrotask(() => {
      linkInputRef.current?.focus()
      linkInputRef.current?.select()
    })
  }, [editor])

  const commitLink = React.useCallback(() => {
    const href = linkValue.trim()
    const chain = editor.chain().focus()
    if (href) chain.setLink({ href }).run()
    else chain.unsetLink().run()
    setLinkEditing(false)
  }, [editor, linkValue])

  if (linkEditing) {
    return (
      <div className="tiptap-bubble-menu tiptap-bubble-menu--link">
        <input
          ref={linkInputRef}
          type="text"
          value={linkValue}
          placeholder={t('editor.linkPlaceholder')}
          onChange={(event) => setLinkValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commitLink()
              return
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              setLinkEditing(false)
              editor.commands.focus()
              return
            }
            event.stopPropagation()
          }}
          onBlur={commitLink}
          className="tiptap-bubble-link-input"
          spellCheck={false}
        />
      </div>
    )
  }

  return (
    <div className="tiptap-bubble-menu">
      <BubbleButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        isActive={editor.isActive('heading', { level: 1 })}
        title={t('editor.heading1')}
      >
        <Heading1 className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        isActive={editor.isActive('heading', { level: 2 })}
        title={t('editor.heading2')}
      >
        <Heading2 className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        isActive={editor.isActive('heading', { level: 3 })}
        title={t('editor.heading3')}
      >
        <Heading3 className="w-3.5 h-3.5" />
      </BubbleButton>

      <span className="tiptap-bubble-sep" />

      <BubbleButton
        onClick={() => editor.chain().focus().toggleBold().run()}
        isActive={editor.isActive('bold')}
        title={t('editor.bold')}
      >
        <Bold className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleItalic().run()}
        isActive={editor.isActive('italic')}
        title={t('editor.italic')}
      >
        <Italic className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleStrike().run()}
        isActive={editor.isActive('strike')}
        title={t('editor.strikethrough')}
      >
        <Strikethrough className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleCode().run()}
        isActive={editor.isActive('code')}
        title={t('editor.code')}
      >
        <Code className="w-3.5 h-3.5" />
      </BubbleButton>

      <span className="tiptap-bubble-sep" />

      <BubbleButton
        onClick={openLinkEditor}
        isActive={editor.isActive('link')}
        title={t('editor.link')}
      >
        <Link2 className="w-3.5 h-3.5" />
      </BubbleButton>

      <span className="tiptap-bubble-sep" />

      <BubbleButton
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        isActive={editor.isActive('bulletList')}
        title={t('editor.bulletList')}
      >
        <List className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        isActive={editor.isActive('orderedList')}
        title={t('editor.orderedList')}
      >
        <ListOrdered className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleTaskList().run()}
        isActive={editor.isActive('taskList')}
        title={t('editor.taskList')}
      >
        <ListChecks className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        isActive={editor.isActive('blockquote')}
        title={t('editor.blockquote')}
      >
        <TextQuote className="w-3.5 h-3.5" />
      </BubbleButton>

      <span className="tiptap-bubble-sep" />

      <BubbleButton
        onClick={() => {
          const { from, to } = editor.state.selection
          const selectedText = editor.state.doc.textBetween(from, to)
          // Delete selected text, then insert inlineMath node with that text as latex
          editor.chain().focus()
            .deleteSelection()
            .insertInlineMath({ latex: selectedText })
            .run()
          // Open the edit popover on the newly created node
          const newPos = editor.state.selection.from - 1
          const node = editor.state.doc.nodeAt(newPos)
          if (node?.type.name === 'inlineMath') {
            editor.chain().setNodeSelection(newPos).run()
            queueMicrotask(() => (editor as any).emit(INLINE_MATH_EDIT_EVENT))
          }
        }}
        title={t('editor.math')}
      >
        <Sigma className="w-3.5 h-3.5" />
      </BubbleButton>
    </div>
  )
}

// ============================================================================
// Table bubble menu — the row and column operations
// ============================================================================

function TableToolsMenu({ editor }: { editor: Editor }) {
  const { t } = useTranslation()
  return (
    <div className="tiptap-bubble-menu tiptap-bubble-menu--table">
      <BubbleButton
        onClick={() => editor.chain().focus().addRowBefore().run()}
        title={t('editor.addRowAbove')}
      >
        <BetweenHorizontalStart className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().addRowAfter().run()}
        title={t('editor.addRowBelow')}
      >
        <BetweenHorizontalEnd className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().deleteRow().run()}
        title={t('editor.deleteRow')}
        danger
      >
        <Rows3 className="w-3.5 h-3.5" />
      </BubbleButton>

      <span className="tiptap-bubble-sep" />

      <BubbleButton
        onClick={() => editor.chain().focus().addColumnBefore().run()}
        title={t('editor.addColumnLeft')}
      >
        <BetweenVerticalStart className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().addColumnAfter().run()}
        title={t('editor.addColumnRight')}
      >
        <BetweenVerticalEnd className="w-3.5 h-3.5" />
      </BubbleButton>

      <BubbleButton
        onClick={() => editor.chain().focus().deleteColumn().run()}
        title={t('editor.deleteColumn')}
        danger
      >
        <Columns3 className="w-3.5 h-3.5" />
      </BubbleButton>

      <span className="tiptap-bubble-sep" />

      <BubbleButton
        onClick={() => editor.chain().focus().deleteTable().run()}
        title={t('editor.deleteTable')}
        danger
      >
        <Trash2 className="w-3.5 h-3.5" />
      </BubbleButton>
    </div>
  )
}

// ============================================================================
// Code block edit bubble menu — edit popover for mermaid / mind map / latex blocks
// ============================================================================

const VISUAL_LANGUAGES = new Set(['mermaid', 'mindmap', 'latex', 'math', 'tex', 'katex'])

function getEditableBlockMeta(editor: Editor): { label: string; code: string; update: (next: string) => void } | null {
  const { selection } = editor.state

  if (selection instanceof NodeSelection) {
    const node = selection.node
    const pos = selection.from

    if (node.type.name === 'mermaidBlock') {
      return {
        label: 'Mermaid',
        code: String(node.attrs.code ?? ''),
        update: (next) => {
          editor.chain().focus().setNodeSelection(pos).updateAttributes('mermaidBlock', { code: next }).run()
        },
      }
    }

    if (node.type.name === 'mindmapBlock') {
      return {
        label: 'Mind map',
        code: String(node.attrs.code ?? ''),
        update: (next) => {
          editor.chain().focus().setNodeSelection(pos).updateAttributes('mindmapBlock', { code: next }).run()
        },
      }
    }

    if (node.type.name === 'latexBlock') {
      return {
        label: 'LaTeX',
        code: String(node.attrs.code ?? ''),
        update: (next) => {
          editor.chain().focus().setNodeSelection(pos).updateAttributes('latexBlock', { code: next }).run()
        },
      }
    }

    // A preview block is drawn by its own component, so the fence — the file it names, the rows
    // it holds — has no place on screen to be edited. Its language is the label rather than a
    // word for the family, because the fence is what is being edited: `drawio-preview` says what
    // it is, "preview" does not.
    if (node.type.name === 'previewBlock') {
      return {
        label: String(node.attrs.lang ?? 'preview'),
        code: String(node.attrs.code ?? ''),
        update: (next) => {
          editor.chain().focus().setNodeSelection(pos).updateAttributes('previewBlock', { code: next }).run()
        },
      }
    }

    return null
  }

  // Legacy fallback while old docs/code paths still contain codeBlock language variants.
  const { $from } = selection
  for (let depth = $from.depth; depth >= 0; depth--) {
    const node = $from.node(depth)
    if (node.type.name !== 'codeBlock') continue

    const lang = (node.attrs.language as string | undefined)?.toLowerCase() ?? ''
    if (!VISUAL_LANGUAGES.has(lang)) return null

    const label = lang === 'mermaid' ? 'Mermaid' : lang === 'mindmap' ? 'Mind map' : 'LaTeX'
    const pos = $from.before(depth)

    return {
      label,
      code: node.textContent,
      update: (next) => {
        const tr = editor.state.tr.replaceWith(
          pos + 1,
          pos + node.nodeSize - 1,
          next.length > 0 ? editor.schema.text(next) : editor.schema.text(' '),
        )
        editor.view.dispatch(tr)
      },
    }
  }

  return null
}

function RichBlockEditMenu({ editor }: { editor: Editor }) {
  const [isEditing, setIsEditing] = React.useState(false)
  const [positionReady, setPositionReady] = React.useState(false)
  const [code, setCode] = React.useState('')
  const [label, setLabel] = React.useState('Block')
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  const openEditor = React.useCallback(() => {
    const meta = getEditableBlockMeta(editor)
    if (!meta) return
    setLabel(meta.label)
    setCode(meta.code)
    setPositionReady(false)
    setIsEditing(true)
  }, [editor])

  React.useEffect(() => {
    const activate = () => {
      openEditor()
    }
    ;(editor as any).on(RICH_BLOCK_EDIT_EVENT, activate)
    return () => { (editor as any).off(RICH_BLOCK_EDIT_EVENT, activate) }
  }, [editor, openEditor])

  const commitEdit = React.useCallback(() => {
    const meta = getEditableBlockMeta(editor)
    if (!meta) {
      setPositionReady(false)
      setIsEditing(false)
      return
    }

    meta.update(code)
    setPositionReady(false)
    setIsEditing(false)
  }, [editor, code])

  React.useEffect(() => {
    if (!isEditing) return

    const syncOrClose = () => {
      const meta = getEditableBlockMeta(editor)
      if (!meta) {
        setPositionReady(false)
        setIsEditing(false)
        return
      }
      setLabel(meta.label)
    }

    editor.on('selectionUpdate', syncOrClose)
    return () => {
      editor.off('selectionUpdate', syncOrClose)
    }
  }, [editor, isEditing])

  // Auto-resize textarea
  React.useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus()
      const el = textareaRef.current
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`

      // Content height changes after first render; force BubbleMenu to recalculate.
      requestAnimationFrame(() => {
        if (editor.isDestroyed) return
        const tr = editor.state.tr.setMeta('richBlockEdit', 'updatePositionAfterResize')
        editor.view.dispatch(tr)
      })
    }
  }, [editor, isEditing, code])

  // BubbleMenu positions on ProseMirror transactions/resize, not React-only state changes.
  // Opening edit mode changes popover content size/anchor context, so force re-position.
  React.useEffect(() => {
    if (!isEditing) return

    let raf2: number | null = null
    let raf3: number | null = null
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const tr = editor.state.tr.setMeta('richBlockEdit', 'updatePosition')
        editor.view.dispatch(tr)

        // Reveal on the next frame so floating-ui has applied computed position.
        raf3 = requestAnimationFrame(() => {
          setPositionReady(true)
        })
      })
    })

    return () => {
      cancelAnimationFrame(raf1)
      if (raf2 != null) cancelAnimationFrame(raf2)
      if (raf3 != null) cancelAnimationFrame(raf3)
    }
  }, [editor, isEditing])

  if (!isEditing) {
    return null
  }

  return (
    <div
      className="tiptap-bubble-menu tiptap-bubble-menu--editing"
      style={!positionReady ? { opacity: 0, pointerEvents: 'none' } : undefined}
    >
      <div className="tiptap-bubble-edit-header">
        <span className="tiptap-bubble-label tiptap-bubble-panel-title">{label}</span>
        <button
          type="button"
          className="tiptap-bubble-done-btn"
          onClick={commitEdit}
        >
          Done
        </button>
      </div>
      <div className="tiptap-bubble-textarea-shell">
        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              commitEdit()
            }
            e.stopPropagation()
          }}
          className="tiptap-bubble-textarea"
          spellCheck={false}
        />
      </div>
    </div>
  )
}

// ============================================================================
// Inline math edit menu — edit popover for $...$ math nodes
// ============================================================================

function InlineMathEditMenu({ editor }: { editor: Editor }) {
  const [editActive, setEditActive] = React.useState(false)
  const [latex, setLatex] = React.useState('')
  const [nodePos, setNodePos] = React.useState<number | null>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)

  // Listen for the custom "activate edit" event (fired by click handler and Enter key handler)
  React.useEffect(() => {
    const activate = () => {
      setEditActive(true)
      // Sync latex value from the current selection
      const { selection } = editor.state
      if (selection instanceof NodeSelection && selection.node.type.name === 'inlineMath') {
        setLatex(selection.node.attrs.latex as string)
        setNodePos(selection.from)
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => inputRef.current?.focus())
      })
    }
    ;(editor as any).on(INLINE_MATH_EDIT_EVENT, activate)
    return () => { (editor as any).off(INLINE_MATH_EDIT_EVENT, activate) }
  }, [editor])

  // Also sync latex/nodePos on selectionUpdate when active (e.g. if doc changes around the node)
  React.useEffect(() => {
    if (!editActive) return
    const sync = () => {
      const { selection } = editor.state
      if (selection instanceof NodeSelection && selection.node.type.name === 'inlineMath') {
        setNodePos(selection.from)
      }
    }
    editor.on('selectionUpdate', sync)
    return () => { editor.off('selectionUpdate', sync) }
  }, [editor, editActive])

  const deactivateAndMove = React.useCallback((targetPos: number) => {
    setEditActive(false)
    editor.chain().focus().setTextSelection(targetPos).run()
  }, [editor])

  const commitEdit = React.useCallback(() => {
    if (nodePos == null) return
    setEditActive(false)
    if (latex.trim().length === 0) {
      editor.chain().focus().deleteInlineMath({ pos: nodePos }).run()
    } else {
      const node = editor.state.doc.nodeAt(nodePos)
      const afterPos = node ? nodePos + node.nodeSize : nodePos + 1
      editor.chain().focus().updateInlineMath({ latex, pos: nodePos }).setTextSelection(afterPos).run()
    }
  }, [editor, latex, nodePos])

  return (
    <div
      className="tiptap-bubble-menu tiptap-bubble-menu--inline-math"
      style={!editActive ? { opacity: 0, pointerEvents: 'none' } : undefined}
    >
      <input
        ref={inputRef}
        type="text"
        value={latex}
        onChange={(e) => setLatex(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commitEdit()
            return
          }
          if (e.key === 'Escape') {
            e.preventDefault()
            if (nodePos != null) {
              const node = editor.state.doc.nodeAt(nodePos)
              const afterPos = node ? nodePos + node.nodeSize : nodePos + 1
              deactivateAndMove(afterPos)
            }
            return
          }
          // Arrow left at start of input → commit and place cursor before the node
          if (e.key === 'ArrowLeft' && inputRef.current?.selectionStart === 0) {
            e.preventDefault()
            if (nodePos != null && latex.trim().length > 0) {
              setEditActive(false)
              editor.chain().focus().updateInlineMath({ latex, pos: nodePos }).setTextSelection(nodePos).run()
            } else if (nodePos != null) {
              const node = editor.state.doc.nodeAt(nodePos)
              const afterPos = node ? nodePos + node.nodeSize : nodePos + 1
              deactivateAndMove(afterPos)
            }
            return
          }
          // Arrow right at end of input → commit and place cursor after the node
          if (e.key === 'ArrowRight' && inputRef.current?.selectionStart === latex.length) {
            e.preventDefault()
            commitEdit()
            return
          }
          e.stopPropagation()
        }}
        onBlur={commitEdit}
        className="tiptap-bubble-math-input"
        spellCheck={false}
      />
    </div>
  )
}

// ============================================================================
// Exported composite: all bubble menus for the TipTap editor
// ============================================================================

export { INLINE_MATH_EDIT_EVENT }

const TIPTAP_BUBBLE_MENU_Z_INDEX = 'var(--z-floating-menu, 400)'
const TIPTAP_BUBBLE_MENU_BASE_OPTIONS = {
  // Keep default positioning strategy/portal behavior.
  // `fixed + appendTo(body)` can drift in nested/animated layouts on first show.
  zIndex: TIPTAP_BUBBLE_MENU_Z_INDEX,
}

/** A range of cells rather than a range of text — prosemirror-tables' own selection. */
function isCellSelection(selection: { anchorCell?: unknown; empty?: boolean }): boolean {
  return selection.anchorCell != null
}

/** The table cell the caret is in, as a floating element the toolbar can sit above. */
function tableAnchorOf(editor: Editor): Element | null {
  const { from } = editor.state.selection
  try {
    const node = editor.view.domAtPos(from).node
    const element = node.nodeType === 1 ? (node as HTMLElement) : node.parentElement
    return element?.closest('td, th') ?? element?.closest('table') ?? null
  } catch {
    return null
  }
}

export function TiptapBubbleMenus({ editor }: { editor: Editor }) {
  const getRichBlockEditAnchor = React.useCallback(() => {
    const { selection } = editor.state
    if (!(selection instanceof NodeSelection)) return null

    const name = selection.node.type.name
    if (name !== 'mermaidBlock' && name !== 'mindmapBlock' && name !== 'latexBlock') return null

    const getRect = () => {
      // Preferred path: edit button bounds inside selected node DOM.
      const selectedNodeDom = editor.view.nodeDOM(selection.from)
      if (selectedNodeDom instanceof HTMLElement) {
        const selectedButton = selectedNodeDom.querySelector('.rich-block-edit-button')
        if (selectedButton instanceof HTMLElement) {
          return selectedButton.getBoundingClientRect()
        }

        // Fallback: selected node wrapper rect.
        const nodeRect = selectedNodeDom.getBoundingClientRect()
        if (nodeRect.width > 0 && nodeRect.height > 0) {
          return nodeRect
        }
      }

      // Final fallback: ProseMirror coords (always available once the selection exists).
      // Use a tiny virtual rect near the top-left of the node as deterministic anchor.
      const coords = editor.view.coordsAtPos(selection.from)
      return new DOMRect(coords.left, coords.top, 1, 1)
    }

    return {
      getBoundingClientRect: getRect,
      getClientRects: () => [getRect()],
    }
  }, [editor])

  const getTableAnchor = React.useCallback(() => {
    const table = tableAnchorOf(editor)
    if (!table) return null
    const getRect = () => table.getBoundingClientRect()
    return {
      getBoundingClientRect: getRect,
      getClientRects: () => [getRect()],
    }
  }, [editor])

  return (
    <>
      {/* Text formatting — shows on text selection, hidden in code blocks */}
      <BubbleMenu
        editor={editor}
        pluginKey="textFormatting"
        updateDelay={0}
        shouldShow={({ editor: e, state }) => {
          const { selection } = state
          if (selection.from === selection.to) return false
          if (selection instanceof NodeSelection) return false
          // A cell selection is a table operation, not a text one: two toolbars over the same table
          // would say different things about the same selection.
          if (isCellSelection(selection)) return false
          if (e.isActive('codeBlock')) return false
          return true
        }}
        options={{ ...TIPTAP_BUBBLE_MENU_BASE_OPTIONS, placement: 'top', offset: 8 }}
      >
        <TextFormattingMenu editor={editor} />
      </BubbleMenu>

      {/* Table tools — shows while the caret is in a table, anchored above the table itself */}
      <BubbleMenu
        editor={editor}
        pluginKey="tableTools"
        updateDelay={0}
        shouldShow={({ editor: e, state }) => {
          const { selection } = state
          // Text selected inside a cell keeps the text toolbar; a caret (or a selection of cells)
          // gets the table's own row and column operations.
          if (!selection.empty && !isCellSelection(selection)) return false
          return e.isEditable && e.isActive('table')
        }}
        getReferencedVirtualElement={getTableAnchor}
        options={{ ...TIPTAP_BUBBLE_MENU_BASE_OPTIONS, placement: 'top-start', offset: 8 }}
      >
        <TableToolsMenu editor={editor} />
      </BubbleMenu>

      {/* Rich block edit — shows for selected Mermaid/Mind map/LaTeX rich blocks (and legacy codeBlock fallback). */}
      <BubbleMenu
        editor={editor}
        pluginKey="richBlockEdit"
        updateDelay={0}
        shouldShow={({ state, editor: e }) => {
          if (state.selection instanceof NodeSelection) {
            const name = state.selection.node.type.name
            if (name === 'mermaidBlock' || name === 'mindmapBlock' || name === 'latexBlock') return true
          }

          if (!e.isActive('codeBlock')) return false
          const lang = (e.getAttributes('codeBlock').language as string | undefined)?.toLowerCase()
          return lang != null && VISUAL_LANGUAGES.has(lang)
        }}
        getReferencedVirtualElement={getRichBlockEditAnchor}
        options={{
          ...TIPTAP_BUBBLE_MENU_BASE_OPTIONS,
          placement: 'left-start',
          offset: { mainAxis: 8, crossAxis: 0 },
        }}
      >
        <RichBlockEditMenu editor={editor} />
      </BubbleMenu>

      {/* Inline math edit — always mounted when inlineMath selected; content visibility controlled by InlineMathEditMenu */}
      <BubbleMenu
        editor={editor}
        pluginKey="inlineMathEdit"
        updateDelay={0}
        shouldShow={({ state }) => {
          const { selection } = state
          return selection instanceof NodeSelection && selection.node.type.name === 'inlineMath'
        }}
        options={{ ...TIPTAP_BUBBLE_MENU_BASE_OPTIONS, placement: 'top', offset: 8 }}
      >
        <InlineMathEditMenu editor={editor} />
      </BubbleMenu>
    </>
  )
}
