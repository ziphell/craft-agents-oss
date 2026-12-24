/**
 * @craft-agent/ui - Shared React UI components for Craft Agent
 *
 * This package provides platform-agnostic UI components that work in both:
 * - Electron desktop app (full interactive mode)
 * - Web session viewer (read-only mode)
 *
 * Key components:
 * - SessionViewer: Read-only session transcript viewer (used by web viewer)
 * - TurnCard: Email-like display for assistant turns
 * - Markdown: Customizable markdown renderer with syntax highlighting
 *
 * Platform abstraction:
 * - PlatformProvider/usePlatform: Inject platform-specific actions
 */

// Context
export {
  PlatformProvider,
  usePlatform,
  type PlatformActions,
  type PlatformProviderProps,
  ShikiThemeProvider,
  useShikiTheme,
  type ShikiThemeProviderProps,
} from './context'

// Chat components
export {
  SessionViewer,
  TurnCard,
  TurnCardActionsMenu,
  TurnRail,
  buildTurnRailItems,
  buildTurnRailItemsFromQuestions,
  ScrollToBottomButton,
  type ScrollToBottomButtonProps,
  ResponseCard,
  UserMessageBubble,
  SystemMessage,
  FileTypeIcon,
  getFileTypeLabel,
  MentionIcon,
  mentionIconSvg,
  mentionIconComponent,
  mentionIconKindFor,
  fileMentionIconKind,
  type MentionIconKind,
  asRecord,
  getAnnotationNoteText,
  getAnnotationFollowUpState,
  isAnnotationFollowUpSent,
  extractAnnotationSelectedText,
  normalizeFollowUpText,
  // Inline execution for EditPopover
  InlineExecution,
  mapToolEventToActivity,
  SIZE_CONFIG,
  ActivityStatusIcon,
  type SessionViewerProps,
  type SessionViewerMode,
  type TurnCardProps,
  type TurnCardActionsMenuProps,
  type OpenAnnotationRequest,
  type TurnRailProps,
  type TurnRailItem,
  type TurnRailQuestion,
  type ResponseCardProps,
  type UserMessageBubbleProps,
  type SystemMessageProps,
  type SystemMessageType,
  type FileTypeIconProps,
  type ActivityItem,
  type ActivityStatus,
  type ResponseContent,
  type TodoItem,
  type InlineExecutionProps,
  type InlineExecutionStatus,
  type InlineActivityItem,
} from './components/chat'

// Markdown
export {
  Markdown,
  MemoizedMarkdown,
  CodeBlock,
  InlineCode,
  CollapsibleMarkdownProvider,
  useCollapsibleMarkdown,
  MarkdownDatatableBlock,
  MarkdownSpreadsheetBlock,
  MarkdownImageBlock,
  ImageCardStack,
  type MarkdownProps,
  type RenderMode,
  TiptapMarkdownEditor,
  type TiptapMarkdownEditorProps,
  type MarkdownEngine,
  type MarkdownDatatableBlockProps,
  type MarkdownSpreadsheetBlockProps,
  type DisablablePreviewBlock,
  resolveDocumentPath,
  documentDir,
  type MarkdownImageBlockProps,
  type ImageCardStackProps,
  type ImageCardStackItem,
  MarkdownEditorPane,
  preprocessLinks,
  type MarkdownEditorPaneProps,
  SourceText,
  type SourceTextProps,
  describeFileLinkClick,
  describeFileContextMenu,
  resolveMarkdownLinkTarget,
  type FileLinkClick,
  type FileLinkClickEvent,
  type FileOpenHandler,
} from './components/markdown'
export { SourceFilePane, type SourceFilePaneProps } from './components/editors/SourceFilePane'

// drawio — the diagram frames, the file-bound editor, and the origin they need
export {
  DrawioViewer,
  DrawioEditorFrame,
  DrawioEditorPane,
  DrawioOverlay,
  useDrawioOrigin,
  type DrawioOrigin,
  type DrawioEditorPaneProps,
  type DrawioOverlayProps,
} from './components/drawio'

// xmind — the mind-map frame, its full-size window, and the editor they point at
export {
  XmindFrame,
  XmindOverlay,
  type XmindFrameHandle,
  type XmindFrameProps,
  type XmindOverlayProps,
} from './components/xmind'

// UI primitives
export {
  Spinner,
  LoadingIndicator,
  SimpleDropdown,
  SimpleDropdownItem,
  PreviewHeader,
  PreviewHeaderBadge,
  PREVIEW_BADGE_VARIANTS,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuShortcut,
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
  StyledDropdownMenuSeparator,
  StyledDropdownMenuSubTrigger,
  StyledDropdownMenuSubContent,
  BrowserShader,
  BrowserControls,
  BrowserEmptyStateCard,
  FilterableSelectPopover,
  Island,
  IslandContentView,
  IslandFollowUpContentView,
  useIslandNavigation,
  type SpinnerProps,
  type LoadingIndicatorProps,
  type SimpleDropdownProps,
  type SimpleDropdownItemProps,
  type PreviewHeaderProps,
  type PreviewHeaderBadgeProps,
  type PreviewBadgeVariant,
  type BrowserShaderProps,
  type BrowserControlsProps,
  type BrowserEmptyStateCardProps,
  type BrowserEmptyPromptSample,
  type FilterableSelectPopoverProps,
  type FilterableSelectRenderState,
  type IslandProps,
  type IslandContentViewProps,
  type IslandTransitionConfig,
  type IslandActiveViewSize,
  type IslandMorphTarget,
  type IslandFollowUpContentViewProps,
  type IslandFollowUpMode,
  type IslandNavigation,
  type IslandDialogBehavior,
  type AnchorX,
  type AnchorY,
} from './components/ui'

// Tooltip
export {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from './components/tooltip'

export { useReleaseStaleInteraction } from './hooks/useReleaseStaleInteraction'
export { useTimelineFrameSize } from './hooks/useTimelineFrameSize'
export { focusFrame } from './lib/focus-frame'

// Code viewer components
export {
  ShikiCodeViewer,
  ShikiDiffViewer,
  getDiffStats,
  UnifiedDiffViewer,
  getUnifiedDiffStats,
  DiffViewerControls,
  DiffSplitIcon,
  DiffUnifiedIcon,
  DiffBackgroundIcon,
  LANGUAGE_MAP,
  getLanguageFromPath,
  formatFilePath,
  truncateFilePath,
  type ShikiCodeViewerProps,
  type ShikiDiffViewerProps,
  type UnifiedDiffViewerProps,
  type DiffViewerControlsProps,
} from './components/code-viewer'

// Terminal components
export {
  TerminalOutput,
  parseAnsi,
  stripAnsi,
  isGrepContentOutput,
  parseGrepOutput,
  ANSI_COLORS,
  type TerminalOutputProps,
  type ToolType,
  type AnsiSpan,
  type GrepLine,
} from './components/terminal'

// Overlay components
export {
  // Base overlay components
  FullscreenOverlayBase,
  FullscreenOverlayBaseHeader,
  requestWindowControlsHidden,
  releaseWindowControlsHidden,
  PreviewOverlay,
  ContentFrame,
  CopyButton,
  type FullscreenOverlayBaseProps,
  type FullscreenOverlayBaseHeaderProps,
  type OverlayTypeBadge,
  type PreviewOverlayProps,
  type ContentFrameProps,
  type BadgeVariant,
  type CopyButtonProps,
  // Specialized overlays
  CodePreviewOverlay,
  MultiDiffPreviewOverlay,
  TerminalPreviewOverlay,
  GenericOverlay,
  JSONPreviewOverlay,
  DataTableOverlay,
  DocumentFormattedMarkdownOverlay,
  MarkdownFileOverlay,
  ImagePreviewOverlay,
  PDFPreviewOverlay,
  HTMLPreviewOverlay,
  detectLanguage,
  detectLanguageFromPath,
  type CodePreviewOverlayProps,
  type MultiDiffPreviewOverlayProps,
  type FileChange,
  type DiffViewerSettings,
  type TerminalPreviewOverlayProps,
  type GenericOverlayProps,
  type JSONPreviewOverlayProps,
  type DataTableOverlayProps,
  type DocumentFormattedMarkdownOverlayProps,
  type MarkdownFileOverlayProps,
  type ImagePreviewOverlayProps,
  type PDFPreviewOverlayProps,
  type HTMLPreviewOverlayProps,
  ActivityCardsOverlay,
  type ActivityCardsOverlayProps,
} from './components/overlay'

// office — the vendored document editors, hosted in a frame (see shared/office)
export { OfficeFrame, type OfficeFrameProps, type OfficeFrameFile, type OfficeFrameLabels } from './components/office/OfficeFrame'
export { OfficePreviewOverlay, type OfficePreviewOverlayProps } from './components/office/OfficePreviewOverlay'
export {
  applyOfficeEdit,
  hasOfficeEditTarget,
  registerOfficeEditTarget,
  type OfficeEditTarget,
} from './components/office/office-edits'

// Saving on request — the editors' answer to "the agent is about to read this file"
export {
  flushDocument,
  registerDocumentFlusher,
  clearDocumentFlushers,
} from './components/editors/document-flush'

// File classification (for link interceptor)
export {
  classifyFile,
  officeAppFor,
  type FilePreviewType,
  type FileClassification,
} from './lib/file-classification'

// Utilities
export { cn } from './lib/utils'
export { mediaUrl } from './lib/media-url'
export {
  openExternalUrl,
  type OpenExternalUrlResult,
} from './lib/open-external-url'
export {
  setDismissibleLayerBridge,
  getDismissibleLayerBridge,
  type DismissibleLayerBridge,
  type DismissibleLayerRegistration,
  type DismissibleLayerSnapshot,
  type DismissibleLayerType,
} from './lib/dismissible-layer-bridge'

// Layout constants and hooks
export {
  CHAT_LAYOUT,
  CHAT_CLASSES,
  OVERLAY_LAYOUT,
  useOverlayMode,
  type OverlayMode,
} from './lib/layout'

// Tool result parsers
export {
  parseReadResult,
  parseBashResult,
  parseGrepResult,
  parseGlobResult,
  extractOverlayData,
  extractOverlayCards,
  type ReadResult,
  type BashResult,
  type GrepResult,
  type GlobResult,
  type CodeOverlayData,
  type TerminalOverlayData,
  type GenericOverlayData,
  type JSONOverlayData,
  type DocumentOverlayData,
  type OverlayData,
  type OverlayCard,
} from './lib/tool-parsers'

// Turn utilities (pure functions)
export * from './components/chat/turn-utils'

// Scroll position (pure functions) — one "at the bottom" judgement for the
// sticky-follow behaviour and the return-to-bottom button
export * from './components/chat/scroll-position'

// Icons
export {
  Icon_Folder,
  Icon_Home,
  Icon_Inbox,
  type IconProps,
} from './components/icons'
export {
  layoutMarkdown,
  blockTexts,
  commonAffixes,
  spliceBlocks,
  spliceRange,
  planLanding,
  landingTarget,
  type MarkdownChunk,
  type MarkdownLayout,
  type Landing,
  type SavePlan,
} from './components/editors/markdown-blocks'
export { landMarkdown, documentBlocks, type LandResult } from './components/editors/markdown-land'
export {
  buildBlockTable,
  planLandingFromTable,
  planSaveFromTable,
  type BlockBridge,
  type BlockRow,
  type BlockTable,
} from './components/editors/block-table'
export {
  parseDocText,
  serializeDocText,
  frontmatterInner,
  buildFrontmatterRaw,
  type DocEnvelope,
} from './components/editors/markdown-envelope'
export { bridgeOf, saveBlocks, blockMarkdown, type SaveResult, type EditedRanges } from './components/editors/markdown-save'
