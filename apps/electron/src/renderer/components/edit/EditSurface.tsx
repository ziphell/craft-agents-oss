/**
 * A cut, on screen — our own surface, laid out like the editing table it is compared with.
 *
 * The composition is the one every timeline editor converges on, and the one MiniMax Design
 * ships (whose clip studio is OpenReel's layout with its own chrome): a top bar that names the
 * document and exports it, a media column with searchable assets, a player over a transport bar,
 * and a timeline whose toolbar sits above a ruler and its tracks.
 *
 * What is ours is everything underneath: the document is `<workspace>/timelines/<slug>/index.tlml.html`
 * (`@craft-agent/shared/timeline/document`), each clip's media is an absolute path to the file the
 * person picked, and the agent writes the same file through `timeline_tool`. No second app, no
 * project store, no chat.
 */

import { viewportPxToOwnPx } from '@/lib/input-viewport'
import * as React from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  ArrowDown,
  Blend,
  ArrowLeft,
  ArrowUp,
  AudioLines,
  ChevronDown,
  Copy,
  Download,
  Captions,
  Eye,
  EyeOff,
  Film,
  Flag,
  Grid3x3,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Magnet,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Search,
  Shapes,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { toast } from 'sonner'
import { useContainerWidth } from '@/hooks/useContainerWidth'
import { mediaUrl } from '@/lib/media-url'
import { filmstripPicks, getFilmstrip, subscribeFilmstrip } from './filmstrip'
import { chooseBrowserExportTarget, type BrowserExportTarget } from './browser-export-target'
import { isWebUI } from '@/lib/platform'
import {
  addClip,
  addClipTake,
  addClipMarker,
  addMarker,
  addOverlay,
  addTrack,
  BLEND_MODES,
  CLIP_MARKER_COLORS,
  clipMarkersOf,
  clipSpeed,
  clipVolume,
  clipsOf,
  clearClipDucking,
  clearMask,
  clearTransition,
  closeGap,
  cutAt,
  detachAudio,
  duplicateClip,
  durationOf,
  emptyDocument,
  MAX_SPEED,
  MIN_SPEED,
  moveClip,
  moveClipToTrack,
  moveTrack,
  NEUTRAL_TRANSFORM,
  normalizeDocument,
  overlappingItemsOnTrack,
  primaryTrack,
  removeClip,
  removeClipMarker,
  removeClipTake,
  removeGaps,
  removeMarker,
  removeOverlay,
  renameMarker,
  removeTrack,
  rippleDelete,
  setClipAudio,
  setClipAudioEffect,
  setClipAutomation,
  setClipBlendMode,
  setClipDucking,
  setClipEffect,
  setClipFade,
  setClipGeneration,
  setClipTake,
  setClipSpeed,
  setClipTransform,
  setAudioTransition,
  clearAudioTransition,
  renameDocument,
  setTrack,
  setTrackAudio,
  setTransition,
  splitClip,
  takeSourcesOf,
  tracksOf,
  trackOfClip,
  TRANSITIONS,
  trimClip,
  trimEdges,
  findClip,
  findMarker,
  updateClipMarker,
  updateOverlay,
  videoClipAt,
  clipVisualAt,
  insertFreezeFrame,
  isItemTrackKind,
  isStaleRevision,
  itemFitsTrack,
  itemTracksOf,
  itemsOf,
  markersOf,
  maskAt,
  masksForClip,
  masksOf,
  nextRevision,
  trackOfItem,
  quantizeDocument,
  resizeComposition,
  setClipCrop,
  setClipKeyframes,
  setMask,
  sliceDocument,
  KEYFRAME_EASINGS,
  MAX_FPS,
  MIN_FPS,
  type BlendMode,
  type ClipMarkerChange,
  type ClipMarkerColor,
  type ClipPlacement,
  type ClipTransform,
  type CropRect,
  type EditClip,
  type EditDocument,
  type EditMask,
  type EditTrack,
  type KeyframeEasing,
  type MaskCombine,
  type MaskKeyframe,
  type MaskPoint,
  type MaskShape,
  type TransformKeyframe,
  type TransitionKind,
} from '@craft-agent/shared/timeline/document'
import {
  isTextOverlay,
  resolveOverlayBox,
  resolveOverlayVolume,
  resolveTextStyle,
  TEXT_ANIMATIONS,
  TEXT_PRESETS,
  type EditOverlay,
  type ShapeKind,
  type TextAnimationPreset,
  type TextGradient,
  type TextPreset,
  type TextStyle,
} from '@craft-agent/shared/timeline/overlay'
import {
  DEFAULT_FONT_ID,
  SAFE_FONTS,
  projectFontIdOf,
  timelineFontCss,
} from '@craft-agent/shared/timeline/fonts'
import {
  ensureTimelineFonts,
  loadedFontFamilyCss,
} from '@craft-agent/shared/timeline/font-loader'
import {
  applyClipAnimation,
  CLIP_ANIMATION_PRESETS,
  type ClipAnimationPreset,
} from '@craft-agent/shared/timeline/clip-animation'
import {
  cuesFromOverlays,
  formatSrt,
  overlaysFromCues,
  parseSrt,
  type SubtitleCue,
} from '@craft-agent/shared/timeline/srt'
import {
  DEFAULT_TTS_CONFIG,
  MINIMAX_VOICES,
  TTS_VOICES,
} from '@craft-agent/shared/media/tts-config'
import { TEXT_TEMPLATES, type TextTemplate } from '@craft-agent/shared/timeline/text-templates'
import {
  clearSubtitles,
  dedupeSubtitles,
  replaceSubtitleText,
  shiftSubtitles,
  styleSubtitles,
  subtitleOverlaysOf,
  type SubtitleRange,
} from '@craft-agent/shared/timeline/subtitles'
import { analyzeBeats, clipBeatsOf } from '@craft-agent/shared/timeline/beats'
import { arrangeOnCutPoints, type ArrangeSource } from '@craft-agent/shared/timeline/arrange'
import { toFcpxml } from '@craft-agent/shared/timeline/fcpxml'
import { toJianyingDraft } from '@craft-agent/shared/timeline/jianying'
import { toJianyingOtio } from '@craft-agent/shared/timeline/jianying-otio'
import { exportPlanOf } from '@craft-agent/shared/timeline/export-job'
import { renderItemsOf } from '@craft-agent/shared/timeline/render-clips'
import {
  EXPORT_LOUDNESS_TARGETS,
  EXPORT_PRESETS,
  findExportPreset,
} from '@craft-agent/shared/timeline/export-presets'
import { readTimelineFileText, timelineBundleDir, writeTimelineFileText } from './timeline-file'
import { nearestSnap, snapGroupMove } from './snap'
import {
  declaredMotionParams,
  parseMotionComponentManifest,
  parseMotionParamValue,
  type MotionParamValue,
} from '@craft-agent/shared/timeline/motion-component'
import { BUILTIN_MOTION_IDS, builtinMotionSource } from '@craft-agent/shared/timeline/builtin-motion'
import { MotionHost, type MotionComponentSource } from '@craft-agent/shared/timeline/motion-host'
import timelineThreeSource from '@craft-agent/shared/timeline/runtime/timeline-three.js?raw'
import { MotionSandbox } from './motion-sandbox'
import type { MotionFrameSource } from '@craft-agent/shared/timeline/canvas-compositor'
import { MasterTimelineClock, PLAY_START_LEAD } from '@craft-agent/shared/timeline/preview/master-clock'
import { RealtimeAudioGraph } from '@craft-agent/shared/timeline/preview/realtime-audio-graph'
import {
  createPlayheadStore,
  PlayheadMarker,
  PlayheadPreviewStage,
  PlayheadTimecode,
  timecode,
} from './preview/playhead'
import {
  AUDIO_EFFECT_PRESETS,
  AUDIO_EFFECT_PRESET_IDS,
  audioEffectPresetOf,
  resolveAudioEffect,
  type AudioEffect,
  type AudioEffectPreset,
} from '@craft-agent/shared/timeline/audio-effects'
import { ExportTasksButton, useExportTasks } from './export-tasks'
import {
  EFFECT_PRESETS,
  resolveEffect,
  type BlurRegion,
  type ClipEffect,
  type EffectPreset,
  type ResolvedEffect,
} from '@craft-agent/shared/timeline/effects'
import {
  CHROMA_KEY_DEFAULTS,
  type ChromaKey,
} from '@craft-agent/shared/timeline/keying'
import {
  OUTLINE_DEFAULTS,
  OUTLINE_MAX_WIDTH,
  type ClipOutline,
} from '@craft-agent/shared/timeline/outline'
import {
  DUCKING_PRESETS,
  duckingEnvelope,
  type DuckingPreset,
  type VolumePoint,
} from '@craft-agent/shared/timeline/ducking'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

type SaveState = 'idle' | 'loading' | 'saving' | 'saved' | 'error' | 'conflict'
type LeftTab = 'media' | 'text' | 'graphics'
type InspectorTab = 'adjust' | 'effects' | 'transitions'

/** The two screens an editor reaches for first; any other colour comes from the picker or the preview. */
const CHROMA_KEY_COLORS: ReadonlyArray<{ color: string; labelKey: string }> = [
  { color: '#00ff00', labelKey: 'edit.chromaKeyGreen' },
  { color: '#0000ff', labelKey: 'edit.chromaKeyBlue' },
]

/** The two stroke colours stickers almost always use; any other comes from the colour picker. */
const OUTLINE_COLORS: ReadonlyArray<{ color: string; labelKey: string }> = [
  { color: '#ffffff', labelKey: 'edit.outlineWhite' },
  { color: '#000000', labelKey: 'edit.outlineBlack' },
]

const nameOf = (path: string) => (path.split(/[\\/]/).pop() ?? path)
const cutNameOf = (path: string) => {
  const parts = path.split(/[\\/]/)
  const base = parts.at(-1) ?? path
  return /^index\.tlml\.html$/i.test(base) ? (parts.at(-2) ?? base) : base
}
/** Cuts and their media are absolute paths now; a relative one still joins the workspace root. */
const absolute = (root: string, src: string) =>
  /^([a-zA-Z]:[\\/]|[\\/])/.test(src) ? src : `${root.replace(/[\\/]+$/, '')}/${src.replace(/^[\\/]+/, '')}`

const VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i
const IMAGE = /\.(png|jpe?g|webp|gif|avif)$/i
const AUDIO = /\.(mp3|wav|m4a|aac|ogg)$/i
const MEDIA = /\.(mp4|mov|m4v|webm|mkv|png|jpe?g|webp|gif|avif|mp3|wav|m4a|aac|ogg)$/i

/** A track's colour identity: header tint, lane tint, clip/overlay block and icon accent. */
interface TrackTone {
  lane: string
  header: string
  edge: string
  block: string
  text: string
}
/** Timeline tick colours for source-time clip markers, matching OTIO's marker palette. */
const CLIP_MARKER_CSS: Record<ClipMarkerColor, string> = {
  red: '#ef4444',
  orange: '#f97316',
  yellow: '#eab308',
  green: '#22c55e',
  cyan: '#06b6d4',
  blue: '#3b82f6',
  purple: '#a855f7',
  pink: '#ec4899',
  magenta: '#d946ef',
  black: '#111827',
  white: '#f8fafc',
}

const TRACK_TONES_BY_KIND: Record<EditTrack['kind'], TrackTone> = {
  video: {
    lane: 'bg-sky-500/[0.04]',
    header: 'bg-sky-500/[0.07]',
    edge: 'border-l-sky-500/70',
    block: 'border-sky-400/45 bg-sky-500/[0.13]',
    text: 'text-sky-600 dark:text-sky-300',
  },
  audio: {
    lane: 'bg-emerald-500/[0.04]',
    header: 'bg-emerald-500/[0.07]',
    edge: 'border-l-emerald-500/70',
    block: 'border-emerald-400/45 bg-emerald-500/[0.13]',
    text: 'text-emerald-600 dark:text-emerald-300',
  },
  caption: {
    lane: 'bg-amber-500/[0.045]',
    header: 'bg-amber-500/[0.08]',
    edge: 'border-l-amber-500/70',
    block: 'border-amber-400/45 bg-amber-500/[0.14]',
    text: 'text-amber-600 dark:text-amber-300',
  },
  text: {
    lane: 'bg-rose-500/[0.04]',
    header: 'bg-rose-500/[0.07]',
    edge: 'border-l-rose-500/70',
    block: 'border-rose-400/45 bg-rose-500/[0.13]',
    text: 'text-rose-600 dark:text-rose-300',
  },
  graphics: {
    lane: 'bg-violet-500/[0.04]',
    header: 'bg-violet-500/[0.07]',
    edge: 'border-l-violet-500/70',
    block: 'border-violet-400/45 bg-violet-500/[0.13]',
    text: 'text-violet-600 dark:text-violet-300',
  },
}
const trackToneOf = (tracks: EditTrack[], trackId: string): TrackTone => {
  const kind = tracks.find((track) => track.id === trackId)?.kind ?? 'video'
  return TRACK_TONES_BY_KIND[kind]
}

/** Output shapes offered in the top bar; the project's short edge is kept. */
const ASPECTS = [
  { id: '16:9', label: '16:9', ratio: 16 / 9, portrait: false },
  { id: '9:16', label: '9:16', ratio: 9 / 16, portrait: true },
  { id: '1:1', label: '1:1', ratio: 1, portrait: false },
  { id: '4:3', label: '4:3', ratio: 4 / 3, portrait: false },
] as const

/** Encoders prefer even dimensions, and it costs nothing to keep them. */
const even = (value: number) => Math.max(2, Math.round(value / 2) * 2)

function aspectSize(
  entry: (typeof ASPECTS)[number],
  current: { width: number; height: number },
): { width: number; height: number } {
  // The short edge is the constant: a 1080p landscape cut becomes 1080×1920 vertically and
  // 1080×1080 squarely, rather than growing into a larger render.
  const short = Math.min(current.width, current.height)
  if (entry.id === '1:1') return { width: even(short), height: even(short) }
  return entry.portrait
    ? { width: even(short), height: even(short / entry.ratio) }
    : { width: even(short * entry.ratio), height: even(short) }
}

/** Which offered shape a width × height pair reads as, or `custom`. */
function aspectIdOf(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'custom'
  }
  const ratio = width / height
  return ASPECTS.find((entry) => Math.abs(ratio - entry.ratio) < 0.01)?.id ?? 'custom'
}



/** The shortcuts the surface answers, in the order the help panel lists them. */
const SHORTCUT_ROWS = [
  ['Space', 'edit.keyPlayPause'],
  ['← / →', 'edit.keyStep'],
  ['Alt+← / →', 'edit.keyNudge'],
  ['↑ ↓ ← →', 'edit.keyNudgeOverlay'],
  ['↑ / ↓', 'edit.keyJump'],
  ['Home / End', 'edit.keyStartEnd'],
  ['I / O', 'edit.keyRange'],
  ['M / Shift+M', 'edit.keyMarker'],
  ['[ / ]', 'edit.keyEdges'],
  ['S', 'edit.keySplit'],
  ['Q / W', 'edit.keyTrim'],
  ['Delete', 'edit.keyDelete'],
  ['Ctrl/⌘+Z', 'edit.keyUndo'],
  ['Ctrl/⌘+D', 'edit.keyDuplicate'],
  ['Ctrl/⌘+C / X / V', 'edit.keyClipboard'],
  ['Ctrl/⌘+A', 'edit.keySelectAll'],
  ['Ctrl/⌘+S', 'edit.keySave'],
  ['Ctrl/⌘+E', 'edit.keyExport'],
  ['+ / − / Ctrl/⌘+0', 'edit.keyZoom'],
  ['Esc', 'edit.keyDeselect'],
  ['?', 'edit.keyHelp'],
] as const

function probeDuration(url: string, still: boolean): Promise<number> {
  return new Promise((resolve) => {
    if (still) return resolve(5)
    const el = document.createElement(VIDEO.test(url) ? 'video' : 'audio')
    el.preload = 'metadata'
    el.onloadedmetadata = () =>
      resolve(Number.isFinite((el as HTMLMediaElement).duration) ? (el as HTMLMediaElement).duration : 0)
    el.onerror = () => resolve(0)
    el.src = url
  })
}

const inputClass =
  'h-6 min-w-0 rounded border border-border/60 bg-transparent px-1 text-[12px] tabular-nums outline-none focus:border-foreground/40'

/** A colour input speaks `#rrggbb`; a translucent CSS colour falls back to the swatch value. */
const hexColor = (value: string | undefined, fallback: string): string =>
  value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback

/** A fresh clip id for a paste; the document itself only owns ids it created. */
const newClipId = () =>
  `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

const newOverlayId = () =>
  `ov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`

const cloneOverlay = (overlay: EditOverlay): EditOverlay => JSON.parse(JSON.stringify(overlay)) as EditOverlay

/** A clip's track is locked: the edit is refused, the same rule the drag gestures follow. */
const clipLocked = (doc: EditDocument, clipId: string): boolean => trackOfClip(doc, clipId)?.locked === true

/** An overlay's track is locked. */
const overlayLocked = (doc: EditDocument, overlayId: string): boolean => trackOfItem(doc, overlayId)?.locked === true

type ClipboardEntry =
  | { kind: 'clip'; trackId: string; clip: EditClip; masks: EditMask[] }
  | { kind: 'overlay'; trackId: string; overlay: EditOverlay }

const newMaskId = () =>
  `mask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

/** The closest start where a clip of `duration` fits on a track without covering another clip. */
function nearestFreeClipStart(
  doc: EditDocument,
  trackId: string,
  excludeIds: Set<string>,
  desiredStart: number,
  duration: number,
): number {
  const track = doc.tracks.find((candidate) => candidate.id === trackId)
  if (!track) return Math.max(0, desiredStart)
  const others = track.clips.filter((clip) => !excludeIds.has(clip.id))
  if (others.length === 0) return Math.max(0, desiredStart)
  const overlaps = (start: number) =>
    others.some(
      (clip) =>
        start < clip.start + clip.duration - 1e-6 && start + duration > clip.start + 1e-6,
    )
  const clamped = Math.max(0, desiredStart)
  if (!overlaps(clamped)) return clamped
  const candidates = [
    0,
    ...others.flatMap((clip) => [Math.max(0, clip.start - duration), clip.start + clip.duration]),
  ]
  let best = clamped
  let bestDistance = Number.POSITIVE_INFINITY
  for (const candidate of candidates) {
    if (candidate < 0 || overlaps(candidate)) continue
    const distance = Math.abs(candidate - clamped)
    if (distance < bestDistance) {
      best = candidate
      bestDistance = distance
    }
  }
  return best
}

/** Duplicate a clip, sliding the copy to the nearest free slot when the next one is occupied. */
function duplicateClipSafe(doc: EditDocument, clipId: string): EditDocument {
  const before = new Set(clipsOf(doc).map((clip) => clip.id))
  const next = duplicateClip(doc, clipId)
  if (next === doc) return doc
  const copy = clipsOf(next).find((clip) => !before.has(clip.id))
  const track = copy ? trackOfClip(next, copy.id) : undefined
  if (!copy || !track) return next
  const free = nearestFreeClipStart(next, track.id, new Set([copy.id]), copy.start, copy.duration)
  return free === copy.start ? next : moveClip(next, copy.id, free)
}

/** Duplicate an overlay, sliding the copy to the nearest free slot on its lane. */
function duplicateOverlaySafe(
  doc: EditDocument,
  overlayId: string,
  offset = 0.25,
): { doc: EditDocument; id: string | null } {
  const target = itemsOf(doc).find((item) => item.id === overlayId)
  if (!target) return { doc, id: null }
  const before = new Set(itemsOf(doc).map((item) => item.id))
  const { id: _id, ...rest } = target
  const sourceTrack = trackOfItem(doc, target.id)
  let next = addOverlay(doc, {
    ...cloneOverlay({ ...rest, id: target.id }),
    id: undefined,
    start: Math.max(0, target.start + offset),
    ...(sourceTrack ? { trackId: sourceTrack.id } : {}),
  })
  const added = itemsOf(next).find((item) => !before.has(item.id))
  if (!added) return { doc, id: null }
  const free = nearestFreeOverlayStart(next, added, added.start)
  if (free !== added.start) next = updateOverlay(next, added.id, { start: free })
  return { doc: next, id: added.id }
}

/** The closest start where an overlay does not share its lane window with another item. */
function nearestFreeOverlayStart(
  doc: EditDocument,
  overlay: EditOverlay,
  desired: number,
  ignoreIds?: ReadonlySet<string>,
): number {
  const track = doc.tracks.find((candidate) => candidate.items.some((item) => item.id === overlay.id))
  if (!track) return desired
  const others = track.items.filter(
    (item) => item.id !== overlay.id && !(ignoreIds?.has(item.id) ?? false),
  )
  const overlaps = (start: number) =>
    others.some(
      (item) =>
        start < item.start + item.duration - 1e-6 && start + overlay.duration > item.start + 1e-6,
    )
  if (!overlaps(desired)) return desired
  const candidates = [
    0,
    ...others.flatMap((item) => [item.start - overlay.duration, item.start + item.duration]),
  ].filter((candidate) => candidate >= 0 && !overlaps(candidate))
  if (candidates.length === 0) return overlay.start
  return candidates.reduce((best, candidate) =>
    Math.abs(candidate - desired) < Math.abs(best - desired) ? candidate : best,
  )
}

/** A gradient primitive: add/clear plus preview, endpoints and angle (keeps middle stops). */
function GradientRow({
  label,
  value,
  fallbackColor,
  onChange,
}: {
  label: string
  value: TextGradient | undefined
  fallbackColor: string
  onChange: (gradient: TextGradient | undefined) => void
}) {
  const { t } = useTranslation()
  if (!value) {
    return (
      <div className="flex items-center gap-1.5">
        <span className="w-12 shrink-0 text-muted-foreground">{label}</span>
        <button
          type="button"
          onClick={() => onChange({ angle: 180, colors: [fallbackColor, '#000000'] })}
          className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
        >
          + {t('edit.gradient')}
        </button>
      </div>
    )
  }
  const first = value.colors[0] ?? fallbackColor
  const last = value.colors[value.colors.length - 1] ?? '#000000'
  const replaceEnds = (nextFirst: string, nextLast: string) => {
    const colors =
      value.colors.length > 2
        ? [nextFirst, ...value.colors.slice(1, -1), nextLast]
        : [nextFirst, nextLast]
    onChange({ ...value, colors })
  }
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <span className="w-12 shrink-0 text-muted-foreground">{label}</span>
        <span
          className="h-5 min-w-0 flex-1 rounded border border-border/60"
          style={{ background: `linear-gradient(${value.angle ?? 180}deg, ${value.colors.join(', ')})` }}
          title={value.colors.join(' → ')}
        />
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="text-[11px] text-muted-foreground hover:underline"
        >
          {t('edit.clear')}
        </button>
      </div>
      <div className="flex items-center gap-1.5 pl-12">
        <input
          type="color"
          value={hexColor(first, fallbackColor)}
          onChange={(event) => replaceEnds(event.target.value, last)}
          className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
        />
        <input
          type="color"
          value={hexColor(last, '#000000')}
          onChange={(event) => replaceEnds(first, event.target.value)}
          className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
        />
        <input
          type="number"
          min={0}
          max={360}
          step={5}
          value={value.angle ?? 180}
          onChange={(event) => onChange({ ...value, angle: Number(event.target.value) || 0 })}
          className={`${inputClass} w-12`}
          title={value.colors.join(' → ')}
        />
        <span className="shrink-0 text-muted-foreground">°</span>
        {value.colors.length > 2 ? (
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {value.colors.length} colors
          </span>
        ) : null}
      </div>
    </div>
  )
}

/** The fields for one overlay. Drafts are local and written on blur, so typing is one undo step. */
function OverlayInspector({
  overlay,
  inheritedStyle,
  onChange,
  onRemove,
  onLiveChange,
  onLiveEnd,
  fontWarning,
}: {
  overlay: EditOverlay
  /** Style merged from the item's track, shown as the effective look until overridden. */
  inheritedStyle?: TextStyle
  /** Preview is using a fallback font, so export is blocked until the font is fixed. */
  fontWarning?: boolean
  onChange: (patch: Partial<EditOverlay>) => void
  onRemove: () => void
  /** A slider being dragged: published on every tick, committed once the drag ends. */
  onLiveChange?: (patch: Partial<EditOverlay>) => void
  onLiveEnd?: () => void
}) {
  const { t } = useTranslation()
  const [text, setText] = React.useState(overlay.text ?? '')
  const [start, setStart] = React.useState(String(overlay.start))
  const [duration, setDuration] = React.useState(String(overlay.duration))

  React.useEffect(() => {
    setText(overlay.text ?? '')
    setStart(String(overlay.start))
    setDuration(String(overlay.duration))
  }, [overlay.id, overlay.text, overlay.start, overlay.duration])

  const box = resolveOverlayBox(overlay)
  const frame = overlay.frame ?? { width: 6, color: '#ffffff', radius: 0 }
  const style = resolveTextStyle({
    ...overlay,
    ...(inheritedStyle ? { style: { ...inheritedStyle, ...overlay.style } } : {}),
  })
  const silent = resolveOverlayVolume(overlay) === 0
  const live = onLiveChange ?? onChange

  const commitNumber = (key: 'start' | 'duration', raw: string) => {
    const value = Number(raw)
    if (!Number.isFinite(value)) return
    if (key === 'start' && value < 0) return
    if (key === 'duration' && value <= 0) return
    onChange({ [key]: value })
  }

  return (
    <div className="mt-2 space-y-2 rounded-md border border-border/60 bg-foreground/[0.02] p-2 text-[12px]">
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-muted-foreground">{t('edit.blendMode')}</span>
        <select
          value={overlay.blendMode ?? 'normal'}
          onChange={(event) =>
            onChange({
              blendMode:
                event.target.value === 'normal' ? undefined : (event.target.value as BlendMode),
            })
          }
          className={inputClass}
        >
          {(Object.keys(BLEND_MODES) as BlendMode[]).map((mode) => (
            <option key={mode} value={mode}>
              {t(`edit.blend.${mode}`)}
            </option>
          ))}
        </select>
      </div>
      {isTextOverlay(overlay) ? (
        <>
          <textarea
            data-overlay-text={overlay.id}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={() => onChange({ text })}
            rows={2}
            className="w-full resize-none rounded border border-border/60 bg-transparent px-1.5 py-1 text-[12px] leading-relaxed outline-none focus:border-foreground/40"
            placeholder={t('edit.overlayText')}
          />
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.preset')}</span>
            <select
              value={overlay.preset ?? 'subtitle'}
              onChange={(event) => onChange({ preset: event.target.value as TextPreset })}
              className={inputClass}
            >
              {(Object.keys(TEXT_PRESETS) as TextPreset[]).map((preset) => (
                <option key={preset} value={preset}>
                  {t(`edit.textPreset.${preset}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.animation')}</span>
            <select
              value={overlay.animation?.preset ?? 'none'}
              onChange={(event) => {
                const preset = event.target.value
                onChange({
                  animation:
                    preset === 'none'
                      ? undefined
                      : {
                          ...overlay.animation,
                          preset: preset as TextAnimationPreset,
                        },
                })
              }}
              className={inputClass}
            >
              <option value="none">{t('edit.animationNone')}</option>
              {(Object.keys(TEXT_ANIMATIONS) as TextAnimationPreset[]).map((preset) => (
                <option key={preset} value={preset}>
                  {t(`edit.textAnimation.${preset}`)}
                </option>
              ))}
            </select>
          </div>
          {overlay.animation ? (
            <div className="flex items-center gap-1.5">
              <span className="w-12 shrink-0 text-muted-foreground">{t('edit.animationIn')}</span>
              <input
                type="number"
                min={0}
                max={5}
                step={0.1}
                defaultValue={overlay.animation.inDuration ?? 0.4}
                key={`in-${overlay.id}-${overlay.animation.inDuration ?? ''}`}
                onBlur={(event) =>
                  onChange({
                    animation: {
                      ...overlay.animation!,
                      inDuration: Math.max(0, Number(event.target.value) || 0),
                    },
                  })
                }
                className={`${inputClass} w-14`}
              />
              <span className="shrink-0 text-muted-foreground">{t('edit.animationOut')}</span>
              <input
                type="number"
                min={0}
                max={5}
                step={0.1}
                defaultValue={overlay.animation.outDuration ?? 0.3}
                key={`out-${overlay.id}-${overlay.animation.outDuration ?? ''}`}
                onBlur={(event) =>
                  onChange({
                    animation: {
                      ...overlay.animation!,
                      outDuration: Math.max(0, Number(event.target.value) || 0),
                    },
                  })
                }
                className={`${inputClass} w-14`}
              />
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.fontFamily')}</span>
            <select
              value={projectFontIdOf(style.fontFamily) ?? ''}
              onChange={(event) =>
                onChange({ style: { ...overlay.style, fontFamily: event.target.value || undefined } })
              }
              className={`${inputClass} min-w-0 flex-1`}
            >
              <option value="">{t('edit.fontFamilyDefault', { id: DEFAULT_FONT_ID })}</option>
              {SAFE_FONTS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label} · {font.id}
                </option>
              ))}
            </select>
          </div>
          {fontWarning ? (
            <div className="pl-14 text-[11px] leading-snug text-amber-600">
              {t('edit.inspectorFontWarning')}
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.fontSize')}</span>
            <input
              type="number"
              min={8}
              max={400}
              value={style.fontSize}
              onChange={(event) =>
                onChange({ style: { ...overlay.style, fontSize: Number(event.target.value) } })
              }
              className={`${inputClass} w-14`}
            />
            <span className="shrink-0 text-muted-foreground">{t('edit.color')}</span>
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(style.color) ? style.color : '#ffffff'}
              onChange={(event) => onChange({ style: { ...overlay.style, color: event.target.value } })}
              className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
            />
          </div>
          <GradientRow
            label={t('edit.gradient')}
            value={style.gradient}
            fallbackColor={hexColor(style.color, '#ffffff')}
            onChange={(gradient) => onChange({ style: { ...overlay.style, gradient } })}
          />
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.fontWeight')}</span>
            <select
              value={String(style.fontWeight ?? (style.bold ? 700 : 400))}
              onChange={(event) =>
                onChange({ style: { ...overlay.style, fontWeight: Number(event.target.value) } })
              }
              className={`${inputClass} w-16`}
            >
              {[300, 400, 500, 600, 700, 800, 900].map((weight) => (
                <option key={weight} value={weight}>
                  {weight}
                </option>
              ))}
            </select>
            <span className="shrink-0 text-muted-foreground">{t('edit.letterSpacing')}</span>
            <input
              type="number"
              step={0.5}
              value={style.letterSpacing ?? 0}
              onChange={(event) =>
                onChange({
                  style: {
                    ...overlay.style,
                    letterSpacing: Number(event.target.value) || undefined,
                  },
                })
              }
              className={`${inputClass} w-14`}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.typesetting')}</span>
            {(['horizontal', 'vertical'] as const).map((mode) => {
              const active = (style.typesetting ?? 'horizontal') === mode
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    onChange({
                      style: {
                        ...overlay.style,
                        typesetting: mode === 'vertical' ? 'vertical' : undefined,
                      },
                    })
                  }
                  className={`h-6 flex-1 rounded border text-[11px] ${
                    active
                      ? 'border-foreground/60 bg-foreground/[0.08]'
                      : 'border-border/60 hover:bg-foreground/[0.05]'
                  }`}
                >
                  {t(mode === 'vertical' ? 'edit.typesettingVertical' : 'edit.typesettingHorizontal')}
                </button>
              )
            })}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.align')}</span>
            {(['left', 'center', 'right'] as const).map((align) => (
              <button
                key={align}
                type="button"
                onClick={() => onChange({ style: { ...overlay.style, align } })}
                className={`h-6 flex-1 rounded border text-[11px] ${
                  style.align === align
                    ? 'border-foreground/60 bg-foreground/[0.08]'
                    : 'border-border/60 hover:bg-foreground/[0.05]'
                }`}
              >
                {t(
                  align === 'left'
                    ? 'edit.alignLeft'
                    : align === 'center'
                      ? 'edit.alignCenter'
                      : 'edit.alignRight',
                )}
              </button>
            ))}
            {([
              ['bold', t('edit.bold'), style.bold === true],
              ['italic', t('edit.italic'), style.italic === true],
            ] as const).map(([key, label, active]) => (
              <button
                key={key}
                type="button"
                onClick={() =>
                  onChange({ style: { ...overlay.style, [key]: active ? undefined : true } })
                }
                className={`h-6 w-7 rounded border text-[11px] ${
                  active
                    ? 'border-foreground/60 bg-foreground/[0.08]'
                    : 'border-border/60 hover:bg-foreground/[0.05]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.stroke')}</span>
            <input
              type="color"
              value={hexColor(style.strokeColor, '#000000')}
              onChange={(event) =>
                onChange({ style: { ...overlay.style, strokeColor: event.target.value } })
              }
              className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
            />
            <input
              type="number"
              min={0}
              max={20}
              step={0.5}
              value={style.strokeWidth ?? 0}
              onChange={(event) =>
                onChange({
                  style: {
                    ...overlay.style,
                    strokeWidth: Number(event.target.value) || undefined,
                  },
                })
              }
              className={`${inputClass} w-12`}
              title={t('edit.strokeWidth')}
            />
            <button
              type="button"
              onClick={() =>
                onChange({ style: { ...overlay.style, strokeColor: undefined, strokeWidth: undefined } })
              }
              className="text-[11px] text-muted-foreground hover:underline"
            >
              {t('edit.clear')}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.background')}</span>
            <input
              type="color"
              value={hexColor(style.backgroundColor, '#000000')}
              onChange={(event) =>
                onChange({ style: { ...overlay.style, backgroundColor: event.target.value } })
              }
              className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
            />
            <button
              type="button"
              onClick={() => onChange({ style: { ...overlay.style, backgroundColor: undefined } })}
              className="text-[11px] text-muted-foreground hover:underline"
            >
              {t('edit.clear')}
            </button>
          </div>
          <GradientRow
            label={t('edit.backgroundGradient')}
            value={style.backgroundGradient}
            fallbackColor={hexColor(style.backgroundColor, '#000000')}
            onChange={(backgroundGradient) =>
              onChange({ style: { ...overlay.style, backgroundGradient } })
            }
          />
          {style.backgroundColor || style.backgroundGradient ? (
            <>
              <div className="flex items-center gap-1.5">
                <span className="w-12 shrink-0 text-muted-foreground">{t('edit.backgroundStroke')}</span>
                {style.backgroundStroke ? (
                  <>
                    <input
                      type="color"
                      value={hexColor(style.backgroundStroke.color, '#000000')}
                      onChange={(event) =>
                        onChange({
                          style: {
                            ...overlay.style,
                            backgroundStroke: {
                              width: style.backgroundStroke?.width ?? 2,
                              color: event.target.value,
                            },
                          },
                        })
                      }
                      className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
                    />
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step={0.5}
                      value={style.backgroundStroke.width}
                      onChange={(event) =>
                        onChange({
                          style: {
                            ...overlay.style,
                            backgroundStroke: {
                              width: Math.max(0, Number(event.target.value) || 0),
                              color: style.backgroundStroke?.color ?? '#000000',
                            },
                          },
                        })
                      }
                      className={`${inputClass} w-12`}
                      title={t('edit.strokeWidth')}
                    />
                    <button
                      type="button"
                      onClick={() => onChange({ style: { ...overlay.style, backgroundStroke: undefined } })}
                      className="text-[11px] text-muted-foreground hover:underline"
                    >
                      {t('edit.clear')}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        style: {
                          ...overlay.style,
                          backgroundStroke: { width: 2, color: '#000000' },
                        },
                      })
                    }
                    className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                  >
                    + {t('edit.backgroundStroke')}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-12 shrink-0 text-muted-foreground">{t('edit.backgroundRadius')}</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step={1}
                  value={style.backgroundRadius ?? 0}
                  onChange={(event) =>
                    onChange({
                      style: {
                        ...overlay.style,
                        backgroundRadius: Number(event.target.value) || undefined,
                      },
                    })
                  }
                  className={`${inputClass} w-12`}
                />
                <span className="shrink-0 text-muted-foreground">{t('edit.backgroundPadding')}</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step={1}
                  value={style.backgroundPadding ?? ''}
                  onChange={(event) => {
                    const raw = event.target.value.trim()
                    onChange({
                      style: {
                        ...overlay.style,
                        backgroundPadding: raw === '' ? undefined : Math.max(0, Number(raw) || 0),
                      },
                    })
                  }}
                  className={`${inputClass} w-12`}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-12 shrink-0 text-muted-foreground">{t('edit.backgroundFit')}</span>
                <select
                  value={style.backgroundFit ?? 'text'}
                  onChange={(event) =>
                    onChange({
                      style: {
                        ...overlay.style,
                        backgroundFit: event.target.value as 'text' | 'box',
                      },
                    })
                  }
                  className={`${inputClass} min-w-0 flex-1`}
                >
                  <option value="text">{t('edit.backgroundFitText')}</option>
                  <option value="box">{t('edit.backgroundFitBox')}</option>
                </select>
              </div>
            </>
          ) : null}
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.shadow')}</span>
            <input
              type="color"
              value={hexColor(style.shadowColor, '#000000')}
              onChange={(event) =>
                onChange({ style: { ...overlay.style, shadowColor: event.target.value } })
              }
              className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
            />
            <input
              type="number"
              min={0}
              max={40}
              step={1}
              value={style.shadowBlur ?? 0}
              onChange={(event) =>
                onChange({
                  style: { ...overlay.style, shadowBlur: Number(event.target.value) || undefined },
                })
              }
              className={`${inputClass} w-12`}
              title={t('edit.shadowBlur')}
            />
            <button
              type="button"
              onClick={() =>
                onChange({
                  style: {
                    ...overlay.style,
                    shadowColor: undefined,
                    shadowBlur: undefined,
                    shadowOffsetX: undefined,
                    shadowOffsetY: undefined,
                  },
                })
              }
              className="text-[11px] text-muted-foreground hover:underline"
            >
              {t('edit.clear')}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.shadowOffsetX')}</span>
            <input
              type="number"
              min={-300}
              max={300}
              step={1}
              value={style.shadowOffsetX ?? 0}
              onChange={(event) =>
                onChange({
                  style: {
                    ...overlay.style,
                    shadowOffsetX: Number(event.target.value) || undefined,
                  },
                })
              }
              className={`${inputClass} w-14`}
            />
            <span className="shrink-0 text-muted-foreground">{t('edit.shadowOffsetY')}</span>
            <input
              type="number"
              min={-300}
              max={300}
              step={1}
              value={style.shadowOffsetY ?? 0}
              onChange={(event) =>
                onChange({
                  style: {
                    ...overlay.style,
                    shadowOffsetY: Number(event.target.value) || undefined,
                  },
                })
              }
              className={`${inputClass} w-14`}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.underline')}</span>
            {style.underline ? (
              <>
                <input
                  type="color"
                  value={hexColor(style.underline.color, hexColor(style.color, '#ffffff'))}
                  onChange={(event) =>
                    onChange({
                      style: {
                        ...overlay.style,
                        underline: { ...style.underline, color: event.target.value },
                      },
                    })
                  }
                  className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
                />
                <input
                  type="number"
                  min={0.5}
                  max={50}
                  step={0.5}
                  value={style.underline.width ?? ''}
                  onChange={(event) => {
                    const raw = event.target.value.trim()
                    onChange({
                      style: {
                        ...overlay.style,
                        underline: {
                          ...style.underline,
                          ...(raw === '' ? {} : { width: Math.max(0.5, Number(raw) || 0.5) }),
                        },
                      },
                    })
                  }}
                  className={`${inputClass} w-12`}
                  title={t('edit.underlineWidth')}
                />
                <input
                  type="number"
                  min={-50}
                  max={100}
                  step={1}
                  value={style.underline.offset ?? ''}
                  onChange={(event) => {
                    const raw = event.target.value.trim()
                    onChange({
                      style: {
                        ...overlay.style,
                        underline: {
                          ...style.underline,
                          ...(raw === '' ? {} : { offset: Number(raw) || 0 }),
                        },
                      },
                    })
                  }}
                  className={`${inputClass} w-12`}
                  title={t('edit.underlineOffset')}
                />
                <button
                  type="button"
                  onClick={() => onChange({ style: { ...overlay.style, underline: undefined } })}
                  className="text-[11px] text-muted-foreground hover:underline"
                >
                  {t('edit.clear')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    style: {
                      ...overlay.style,
                      underline: { color: hexColor(style.color, '#ffffff') },
                    },
                  })
                }
                className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
              >
                + {t('edit.underline')}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.lineHeight')}</span>
            <input
              type="number"
              min={0.8}
              max={2}
              step={0.05}
              value={style.lineHeight ?? 1.3}
              onChange={(event) =>
                onChange({ style: { ...overlay.style, lineHeight: Number(event.target.value) } })
              }
              className={`${inputClass} w-12`}
            />
            <span className="shrink-0 text-muted-foreground">{t('edit.opacity')}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={overlay.opacity ?? 1}
              onChange={(event) =>
                (onLiveChange ?? onChange)({ opacity: Number(event.target.value) })
              }
              onPointerUp={() => onLiveEnd?.()}
              onKeyUp={() => onLiveEnd?.()}
              className="h-1 min-w-0 flex-1 accent-foreground"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.rotation')}</span>
            <input
              type="number"
              min={-360}
              max={360}
              step={1}
              value={style.rotate ?? 0}
              onChange={(event) =>
                onChange({
                  style: { ...overlay.style, rotate: Number(event.target.value) || undefined },
                })
              }
              className={`${inputClass} w-14`}
            />
            <span className="shrink-0 text-muted-foreground">°</span>
          </div>
        </>
      ) : null}
      {!isTextOverlay(overlay) ? (
        <div className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-muted-foreground">{t('edit.opacity')}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={overlay.opacity ?? 1}
            onChange={(event) =>
              (onLiveChange ?? onChange)({ opacity: Number(event.target.value) })
            }
            onPointerUp={() => onLiveEnd?.()}
            onKeyUp={() => onLiveEnd?.()}
            className="h-1 min-w-0 flex-1 accent-foreground"
          />
          <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground">
            {Math.round((overlay.opacity ?? 1) * 100)}%
          </span>
        </div>
      ) : null}
      {overlay.kind === 'media' ? (
        <div className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-muted-foreground">{t('edit.volume')}</span>
          <button
            type="button"
            onClick={() => onChange({ muted: !silent })}
            title={silent ? t('edit.unmute') : t('edit.mute')}
            className="grid h-6 w-6 shrink-0 place-items-center rounded border border-border/60 text-muted-foreground hover:bg-foreground/[0.05]"
          >
            {silent ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round((silent ? 0 : overlay.volume ?? 1) * 100)}
            onChange={(event) => live({ volume: Number(event.target.value) / 100, muted: false })}
            onPointerUp={() => onLiveEnd?.()}
            onKeyUp={() => onLiveEnd?.()}
            className="h-1 min-w-0 flex-1 accent-foreground"
          />
        </div>
      ) : null}
      {overlay.kind === 'shape' ? (
        <div className="space-y-1.5 rounded border border-border/50 p-1.5">
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.shape')}</span>
            <select
              value={overlay.shape ?? 'rect'}
              onChange={(event) => onChange({ shape: event.target.value as ShapeKind })}
              className={`${inputClass} min-w-0 flex-1`}
            >
              {(
                [
                  ['rect', 'edit.shapeRect'],
                  ['ellipse', 'edit.shapeEllipse'],
                  ['line', 'edit.shapeLine'],
                  ['arrow', 'edit.shapeArrow'],
                ] as const
              ).map(([kind, label]) => (
                <option key={kind} value={kind}>
                  {t(label)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.fill')}</span>
            <input
              type="color"
              value={hexColor(overlay.fill, '#ffffff')}
              onChange={(event) => onChange({ fill: event.target.value })}
              className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
            />
            <button
              type="button"
              onClick={() => onChange({ fill: undefined })}
              className="text-[11px] text-muted-foreground hover:underline"
            >
              {t('edit.clear')}
            </button>
            <span className="ml-auto shrink-0 text-muted-foreground">{t('edit.radius')}</span>
            <input
              type="number"
              min={0}
              max={0.5}
              step={0.02}
              value={overlay.radius ?? 0}
              onChange={(event) => onChange({ radius: Number(event.target.value) || undefined })}
              className={`${inputClass} w-14`}
            />
          </div>
          <GradientRow
            label={t('edit.gradient')}
            value={overlay.gradient}
            fallbackColor={hexColor(overlay.fill, '#ffffff')}
            onChange={(gradient) => onChange({ gradient })}
          />
          <div className="flex items-center gap-1.5">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.stroke')}</span>
            <input
              type="color"
              value={overlay.stroke?.color ?? '#ffffff'}
              onChange={(event) =>
                onChange({
                  stroke: { width: overlay.stroke?.width ?? 2, color: event.target.value },
                })
              }
              className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
            />
            <input
              type="number"
              min={0}
              max={40}
              step={0.5}
              value={overlay.stroke?.width ?? 0}
              onChange={(event) => {
                const width = Math.max(0, Number(event.target.value) || 0)
                onChange({
                  stroke: width > 0 ? { width, color: overlay.stroke?.color ?? '#ffffff' } : undefined,
                })
              }}
              className={`${inputClass} w-14`}
            />
            <span className="ml-auto shrink-0 text-muted-foreground">{t('edit.rotation')}</span>
            <input
              type="number"
              min={-180}
              max={180}
              step={1}
              value={overlay.rotate ?? 0}
              onChange={(event) => onChange({ rotate: Number(event.target.value) || undefined })}
              className={`${inputClass} w-14`}
            />
          </div>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-muted-foreground">{t('edit.start')}</span>
        <input
          type="number"
          step="0.1"
          min={0}
          value={start}
          onChange={(event) => setStart(event.target.value)}
          onBlur={() => commitNumber('start', start)}
          className={`${inputClass} w-14`}
        />
        <span className="shrink-0 text-muted-foreground">{t('edit.duration')}</span>
        <input
          type="number"
          step="0.1"
          min={0.1}
          value={duration}
          onChange={(event) => setDuration(event.target.value)}
          onBlur={() => commitNumber('duration', duration)}
          className={`${inputClass} w-14`}
        />
      </div>
      <div className="flex items-center gap-2">
        {overlay.kind === 'media' || overlay.kind === 'motion' ? (
          <>
            <span className="shrink-0 text-muted-foreground">{t('edit.sourceIn')}</span>
            <input
              type="number"
              min={0}
              step={0.1}
              defaultValue={overlay.in ?? 0}
              key={`src-in-${overlay.id}-${overlay.in ?? 0}`}
              onBlur={(event) => onChange({ in: Math.max(0, Number(event.target.value) || 0) })}
              className={`${inputClass} w-14`}
            />
          </>
        ) : null}
        {overlay.kind === 'motion' ? (
          <>
            <span className="shrink-0 text-muted-foreground">{t('edit.seed')}</span>
            <input
              type="number"
              min={0}
              step={1}
              defaultValue={overlay.seed ?? ''}
              key={`seed-${overlay.id}-${overlay.seed ?? ''}`}
              onBlur={(event) => {
                const raw = event.target.value.trim()
                onChange({ seed: raw === '' ? undefined : Math.max(0, Math.round(Number(raw) || 0)) })
              }}
              className={`${inputClass} w-14`}
            />
            <span className="ml-auto shrink-0 text-muted-foreground">
              {t('edit.componentVersion')}
            </span>
            <input
              type="number"
              min={1}
              step={1}
              defaultValue={overlay.componentVersion ?? ''}
              key={`ver-${overlay.id}-${overlay.componentVersion ?? ''}`}
              onBlur={(event) => {
                const raw = event.target.value.trim()
                onChange({
                  componentVersion:
                    raw === '' ? undefined : Math.max(1, Math.round(Number(raw) || 1)),
                })
              }}
              className={`${inputClass} w-12`}
            />
          </>
        ) : null}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="w-12 shrink-0 text-muted-foreground">{t('edit.box')}</span>
        {(['x', 'y', 'w', 'h'] as const).map((key) => (
          <input
            key={key}
            type="number"
            step="0.01"
            min={0}
            max={1}
            value={box[key]}
            onChange={(event) => onChange({ box: { ...box, [key]: Number(event.target.value) } })}
            className={`${inputClass} w-12`}
            title={key}
          />
        ))}
      </div>
      {overlay.kind === 'media' ? (
        <div className="space-y-1.5 rounded border border-border/50 p-1.5">
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.frame')}</span>
            <input
              type="number"
              min={0}
              max={40}
              step={0.5}
              value={frame.width}
              onChange={(event) =>
                onChange({ frame: { ...frame, width: Number(event.target.value) } })
              }
              className={`${inputClass} w-14`}
              title={t('edit.frameWidth')}
            />
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(frame.color) ? frame.color : '#ffffff'}
              onChange={(event) => onChange({ frame: { ...frame, color: event.target.value } })}
              className="h-6 w-8 cursor-pointer rounded border border-border/60 bg-transparent"
              title={t('edit.frameColor')}
            />
            <button
              type="button"
              onClick={() => onChange({ frame: undefined })}
              className="ml-auto text-[11px] text-muted-foreground hover:underline"
            >
              {t('edit.frameClear')}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-muted-foreground">{t('edit.radius')}</span>
            <input
              type="range"
              min={0}
              max={0.5}
              step={0.01}
              value={frame.radius ?? 0}
              onChange={(event) =>
                live({ frame: { ...frame, radius: Number(event.target.value) } })
              }
              onPointerUp={() => onLiveEnd?.()}
              onKeyUp={() => onLiveEnd?.()}
              className="h-1 min-w-0 flex-1 accent-foreground"
              title={t('edit.frameRadius')}
            />
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={onRemove}
        className="text-[12px] text-destructive hover:underline"
      >
        {t('edit.removeOverlay')}
      </button>
    </div>
  )
}

/**
 * One lane of overlays in the timeline — the same objects that paint above the picture.
 *
 * Subtitles and graphics each get a lane: both live in `overlays`, but they occupy the same
 * seconds without covering each other, so one lane would hide one behind the other.
 */
function OverlayLane({
  overlays,
  selected,
  pxPerSecond,
  label,
  tone,
  locked,
  hidden,
  onSeek,
  onPick,
  onResize,
  onMove,
  onEnd,
  onMenu,
}: {
  overlays: EditOverlay[]
  selected: readonly string[]
  pxPerSecond: number
  label: string
  tone: TrackTone
  locked?: boolean
  hidden?: boolean
  onSeek: (event: React.PointerEvent) => void
  onPick: (event: React.PointerEvent, overlay: EditOverlay) => void
  onResize: (event: React.PointerEvent, overlay: EditOverlay, edge: 'left' | 'right') => void
  onMove: (event: React.PointerEvent) => void
  onEnd: () => void
  onMenu: (event: React.MouseEvent, overlay: EditOverlay) => void
}) {
  return (
    <div
      className={`relative h-12 border-b border-border/40 ${tone.lane} ${hidden ? 'opacity-45' : ''}`}
      onPointerDown={onSeek}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
    >
      {overlays.length === 0 ? (
        <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-[11px] text-muted-foreground/50">
          {label}
        </span>
      ) : null}
      {overlays.map((overlay) => (
        <div
          key={overlay.id}
          data-overlay={overlay.id}
          className={`absolute top-1.5 h-9 overflow-hidden rounded border px-1.5 text-[11px] leading-9 ${
            locked ? 'cursor-default' : 'cursor-grab'
          } ${
            selected.includes(overlay.id)
              ? 'border-foreground/80 bg-foreground/[0.22]'
              : `${tone.block} hover:border-foreground/40`
          }`}
          style={{
            left: overlay.start * pxPerSecond,
            width: Math.max(overlay.duration * pxPerSecond, 6),
          }}
          onPointerDown={(event) => {
            onPick(event, overlay)
          }}
          onContextMenu={(event) => onMenu(event, overlay)}
          title={overlay.kind === 'media' ? nameOf(overlay.src ?? '') : overlay.text ?? ''}
        >
          <span className="pointer-events-none block truncate">
            {overlay.kind === 'media' ? nameOf(overlay.src ?? '') : overlay.text || label}
          </span>
          {locked ? null : (
            <>
              <span
                className="absolute left-0 top-0 z-10 h-full w-1.5 cursor-ew-resize bg-transparent hover:bg-foreground/30"
                onPointerDown={(event) => {
                  event.stopPropagation()
                  onResize(event, overlay, 'left')
                }}
              />
              <span
                className="absolute right-0 top-0 z-10 h-full w-1.5 cursor-ew-resize bg-transparent hover:bg-foreground/30"
                onPointerDown={(event) => {
                  event.stopPropagation()
                  onResize(event, overlay, 'right')
                }}
              />
            </>
          )}
        </div>
      ))}
    </div>
  )
}

/** One labelled slider: live while dragging, one undo step when released. */
function ClipSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  onChange: (value: number) => void
  onCommit: () => void
}) {
  return (
    <div className="flex items-center gap-2 text-[12px]">
      <span className="w-16 shrink-0 text-muted-foreground">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        className="h-1 min-w-0 flex-1 accent-foreground"
      />
      <span className="w-12 shrink-0 text-right tabular-nums text-muted-foreground">{display}</span>
    </div>
  )
}

/** The grading sliders, in the order the panel shows them. */
const EFFECT_SLIDERS: Array<{
  key: keyof ResolvedEffect
  label: string
  min: number
  max: number
  step: number
  display: (value: number) => string
}> = [
  {
    key: 'brightness',
    label: 'edit.effectBrightness',
    min: 0,
    max: 2,
    step: 0.01,
    display: (value) => `${Math.round(value * 100)}%`,
  },
  {
    key: 'contrast',
    label: 'edit.effectContrast',
    min: 0,
    max: 2,
    step: 0.01,
    display: (value) => `${Math.round(value * 100)}%`,
  },
  {
    key: 'saturation',
    label: 'edit.effectSaturation',
    min: 0,
    max: 2,
    step: 0.01,
    display: (value) => `${Math.round(value * 100)}%`,
  },
  {
    key: 'hue',
    label: 'edit.effectHue',
    min: -180,
    max: 180,
    step: 1,
    display: (value) => `${Math.round(value)}°`,
  },
  {
    key: 'blur',
    label: 'edit.effectBlur',
    min: 0,
    max: 20,
    step: 0.5,
    display: (value) => `${value.toFixed(1)}px`,
  },
]

/** The transition tab: pick a kind and duration for the cut before the selected clip. */
function TransitionPanel({
  clip,
  previous,
  onApply,
  onClear,
}: {
  clip: EditClip
  previous: EditClip | null
  onApply: (kind: TransitionKind, duration: number) => void
  onClear: () => void
}) {
  const { t } = useTranslation()
  const [kind, setKind] = React.useState<TransitionKind>(clip.transition?.kind ?? 'crossfade')
  const [duration, setDuration] = React.useState(clip.transition?.duration ?? 0.6)

  if (!previous) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 text-center text-[12px] leading-relaxed text-muted-foreground">
        {t('edit.transitionNeedsNeighbour')}
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-auto px-3 py-2 text-[12px]">
      <div className="truncate text-muted-foreground" title={`${previous.src} → ${clip.src}`}>
        {nameOf(previous.src)} → {nameOf(clip.src)}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {(Object.keys(TRANSITIONS) as TransitionKind[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setKind(id)}
            className={`h-7 rounded-md border px-2 ${
              kind === id
                ? 'border-foreground/60 bg-foreground/[0.08]'
                : 'border-border/60 hover:bg-foreground/[0.05]'
            }`}
          >
            {t(`edit.transition.${id}`)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-muted-foreground">{t('edit.duration')}</span>
        <input
          type="range"
          min={0.2}
          max={2}
          step={0.1}
          value={duration}
          onChange={(event) => setDuration(Number(event.target.value))}
          className="h-1 min-w-0 flex-1 accent-foreground"
        />
        <span className="w-10 shrink-0 text-right tabular-nums text-muted-foreground">
          {duration.toFixed(1)}s
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onApply(kind, duration)}
          className="h-7 rounded-md border border-border/60 px-2 hover:bg-foreground/[0.05]"
        >
          {clip.transition ? t('edit.replaceTransition') : t('edit.applyTransition')}
        </button>
        {clip.transition ? (
          <button
            type="button"
            onClick={onClear}
            className="h-7 rounded-md border border-border/60 px-2 hover:bg-foreground/[0.05]"
          >
            {t('edit.removeTransition')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

const LEFT_TABS: Array<{ id: LeftTab; labelKey: string; icon: React.ReactNode }> = [
  { id: 'media', labelKey: 'edit.tabMedia', icon: <Film className="h-4 w-4" /> },
  { id: 'text', labelKey: 'edit.tabText', icon: <Type className="h-4 w-4" /> },
  { id: 'graphics', labelKey: 'edit.tabGraphics', icon: <Shapes className="h-4 w-4" /> },
]

const SHAPE_LABEL_KEYS: Record<ShapeKind, string> = {
  rect: 'edit.shapeRect',
  ellipse: 'edit.shapeEllipse',
  line: 'edit.shapeLine',
  arrow: 'edit.shapeArrow',
}

/** One titled block inside the left panel (text / graphics), separated by a hairline. */
function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="shrink-0 space-y-1.5 border-b border-border/50 px-2 py-2">
      <div className="px-0.5 text-[11px] font-medium text-muted-foreground">{title}</div>
      {children}
    </section>
  )
}

const INSPECTOR_TABS: Array<{ id: InspectorTab; labelKey: string; icon: React.ReactNode }> = [
  { id: 'adjust', labelKey: 'edit.tabAdjust', icon: <SlidersHorizontal className="h-4 w-4" /> },
  { id: 'effects', labelKey: 'edit.tabEffects', icon: <Wand2 className="h-4 w-4" /> },
  { id: 'transitions', labelKey: 'edit.tabTransitions', icon: <Blend className="h-4 w-4" /> },
]

export function EditSurface({
  workspaceRoot,
  path,
  active = true,
  onBack,
}: {
  /** The workspace root: exports and any relative `src` resolve against it, never a project. */
  workspaceRoot: string
  path: string
  /** False while another tab is in front: the surface is still mounted, but not the one typing. */
  active?: boolean
  /** Back to the library. Present when the editor took the whole panel; the overlay has its own close. */
  onBack?: () => void
}) {
  const { t } = useTranslation()
  const [doc, setDoc] = React.useState<EditDocument | null>(null)
  const [selected, setSelected] = React.useState<string | null>(null)
  /** The clips in the selection. `selected` is the primary one the inspector edits. */
  const [selectedIds, setSelectedIds] = React.useState<string[]>([])
  /** Companions of the dragged clip, snapshotted at press so a group moves by one delta. */
  const dragCompanions = React.useRef<Array<{ id: string; start: number; duration: number }>>([])

  const selectClips = React.useCallback((ids: string[]) => {
    const unique = Array.from(new Set(ids))
    setSelectedIds(unique)
    setSelected(unique.length > 0 ? unique[unique.length - 1]! : null)
  }, [])

  const clearClipSelection = React.useCallback(() => {
    setSelectedIds([])
    setSelected(null)
  }, [])
  /** Overlays in the selection; the last one is the primary the inspector edits. */
  const [selectedOverlays, setSelectedOverlays] = React.useState<string[]>([])
  const selectedOverlay =
    selectedOverlays.length > 0 ? selectedOverlays[selectedOverlays.length - 1]! : null
  const setSelectedOverlay = React.useCallback((id: string | null) => {
    setSelectedOverlays((previous) => {
      if (id === null) return previous.length === 0 ? previous : []
      return previous.length === 1 && previous[0] === id ? previous : [id]
    })
  }, [])
  const [pipSource, setPipSource] = React.useState('')
  /** Ducking: which preset to bake, and which track's speech triggers it. */
  const [duckingPreset, setDuckingPreset] = React.useState<DuckingPreset>('moderate')
  const [duckingSource, setDuckingSource] = React.useState('')
  const [duckingBusy, setDuckingBusy] = React.useState(false)
  /** True while a clip's sound is being analysed for a beat grid. */
  const [beatBusy, setBeatBusy] = React.useState(false)
  /** Export range: in/out points in timeline seconds; null means unbounded on that side. */
  const [inPoint, setInPoint] = React.useState<number | null>(null)
  const [outPoint, setOutPoint] = React.useState<number | null>(null)
  /** True while the chroma-key eyedropper waits for a click on the preview picture. */
  const [keyPicking, setKeyPicking] = React.useState(false)
  const [save, setSave] = React.useState<SaveState>('loading')
  /** Non-null when the source on disk does not compile; the editor stays closed rather than blank. */
  const [sourceError, setSourceError] = React.useState<string | null>(null)
  /**
   * The playhead lives in a tiny external store: the preview, timecode and marker subscribe to it
   * every frame, while the editor itself only re-renders at a low rate for panels that show
   * playhead-derived values. Scrubbing/playback no longer re-renders this whole surface per tick.
   */
  const playheadStore = React.useMemo(() => createPlayheadStore(0), [])
  const [, bumpPlayheadView] = React.useState(0)
  const playhead = playheadStore.get()
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let last = 0
    const renderNow = () => {
      timer = null
      last = performance.now()
      bumpPlayheadView((value) => value + 1)
    }
    const unsubscribe = playheadStore.subscribe(() => {
      if (timer) return
      const wait = Math.max(0, 90 - (performance.now() - last))
      if (wait <= 0) renderNow()
      else timer = setTimeout(renderNow, wait)
    })
    return () => {
      unsubscribe()
      if (timer) clearTimeout(timer)
    }
  }, [playheadStore])
  const [playing, setPlaying] = React.useState(false)
  const [pxPerSecond, setPxPerSecond] = React.useState(64)
  const [external, setExternal] = React.useState<number | null>(null)
  const [tab, setTab] = React.useState<LeftTab>('media')
  const [inspectorTab, setInspectorTab] = React.useState<InspectorTab>('adjust')
  const [query, setQuery] = React.useState('')
  const [assets, setAssets] = React.useState<string[]>([])
  const [snap, setSnap] = React.useState(true)
  /** How long a freeze frame holds, in seconds. */
  const [freezeSeconds, setFreezeSeconds] = React.useState('2')
  const [past, setPast] = React.useState<EditDocument[]>([])
  const [future, setFuture] = React.useState<EditDocument[]>([])
  /** Clips and overlays copied with Cmd/Ctrl+C, with the lane they came from. */
  const clipboard = React.useRef<ClipboardEntry[]>([])
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false)
  /** Export tasks of this workspace: live rows from the host, plus the one just clicked. */
  const exportTasks = useExportTasks()
  /** Export loudness target in LUFS; empty renders the mix as it plays. Kept across sessions. */
  const [exportLoudness, setExportLoudness] = React.useState<number | undefined>(() => {
    try {
      const raw = window.localStorage.getItem('nle.exportLoudness')
      const value = raw ? Number(raw) : NaN
      return Number.isFinite(value) && value < 0 ? value : undefined
    } catch {
      return undefined
    }
  })
  const chooseExportLoudness = (target: number | undefined) => {
    setExportLoudness(target)
    try {
      if (target === undefined) window.localStorage.removeItem('nle.exportLoudness')
      else window.localStorage.setItem('nle.exportLoudness', String(target))
    } catch {
      /* storage unavailable: the choice still holds for this panel */
    }
  }
  const { begin: beginExportTask, settle: settleExportTask, beginLocal: beginLocalExportTask } = exportTasks
  /** The cut's own name, drafted locally so typing is one undo step. */
  const [nameDraft, setNameDraft] = React.useState('')
  /** Canvas settings: width, height, frame rate, and whether content scales with the height. */
  const [canvasDraft, setCanvasDraft] = React.useState({
    width: '1920',
    height: '1080',
    frameRate: '30',
    rescale: true,
    fadeIn: '0',
    fadeOut: '0',
  })
  /** The desktop popover and the compact dialog share one draft and one open seed. */
  const [canvasOpen, setCanvasOpen] = React.useState(false)
  const [canvasDialogOpen, setCanvasDialogOpen] = React.useState(false)
  const canvasSettingsOpen = canvasOpen || canvasDialogOpen
  /** Which beat grid the auto-arrangement uses. */
  const [arrangeMode, setArrangeMode] = React.useState<'beats' | 'downbeats'>('beats')
  /** Optional subtitle batch range, in timeline seconds; empty means the whole cut. */
  const [subtitleFrom, setSubtitleFrom] = React.useState('')
  const [subtitleTo, setSubtitleTo] = React.useState('')

  // Primitive dependencies: a document object changes on every edit, and resetting the drafts
  // then would fight the person's typing.
  const docName = doc?.name
  const docWidth = doc?.settings.width
  const docHeight = doc?.settings.height
  const docFrameRate = doc?.settings.frameRate
  React.useEffect(() => {
    if (docName !== undefined) setNameDraft(docName)
  }, [docName, path])
  // The panel edits a draft: every open starts from the committed document, and a write that
  // lands while it is open never overwrites half-typed values.
  React.useLayoutEffect(() => {
    if (!canvasSettingsOpen) return
    const current = docRef.current
    if (!current) return
    setCanvasDraft({
      width: String(current.settings.width),
      height: String(current.settings.height),
      frameRate: String(current.settings.frameRate),
      rescale: true,
      fadeIn: String(current.settings.masterFade?.fadeIn ?? 0),
      fadeOut: String(current.settings.masterFade?.fadeOut ?? 0),
    })
  }, [canvasSettingsOpen, path])

  // A range belongs to one cut: opening another one starts with no range.
  React.useEffect(() => {
    setInPoint(null)
    setOutPoint(null)
  }, [path])

  /**
   * The preview's clock is the audio context's own time (OpenReel's `MasterTimelineClock`), not a
   * RAF sum: picture frames and scheduled sound read the same number, so they cannot drift. The
   * `playhead` state below is only the rendered projection of it.
   */
  const clock = React.useMemo(() => new MasterTimelineClock(), [])
  /**
   * The sound is the audio graph's, not a media element's: the same decoded buffers, the same
   * scheduling against the clock, the same tone chain the exporter builds.
   */
  const audio = React.useMemo(() => new RealtimeAudioGraph(clock), [clock])
  const playingRef = React.useRef(false)
  playingRef.current = playing
  const playheadRef = React.useRef(0)
  playheadRef.current = playhead
  /** The cut's own length (hidden tracks included), kept in step with the document. */
  const durationLimitRef = React.useRef(Number.POSITIVE_INFINITY)
  const seekPlayhead = React.useCallback(
    (value: number | ((previous: number) => number)) => {
      const raw =
        typeof value === 'function'
          ? (value as (previous: number) => number)(playheadRef.current)
          : value
      // The ruler ends at the cut's own length (hidden tracks included); a scrub past the end
      // stops on the end frame, never a moment the export does not contain.
      const next = Math.max(0, Math.min(durationLimitRef.current, Number.isFinite(raw) ? raw : 0))
      playheadRef.current = next
      clock.seek(next)
      audio.seek(next)
      playheadStore.set(next)
    },
    [clock, audio, playheadStore],
  )

  /** The time axis: every scrub is measured against this element, so ticks and pointer agree. */
  const rulerRef = React.useRef<HTMLDivElement>(null)
  /** The timeline's scroller: wheel zoom, horizontal wheel, and playback follow all use it. */
  const timelineScrollRef = React.useRef<HTMLDivElement>(null)
  /** The surface itself. Keyboard shortcuts are bound here, not to `window` — a hidden or
      unfocused editor must never answer for the app. */
  const surfaceRef = React.useRef<HTMLDivElement>(null)
  /** The player column, so fullscreen shows the picture and its transport together. */
  const playerRef = React.useRef<HTMLDivElement>(null)
  /**
   * Narrow panels: the media and inspector columns stop being permanent and become sheets
   * opened from the top bar. The editor used to keep 232px + 232px fixed — more than the
   * panel's own 440px minimum — so any panel narrower than that squeezed the player to a sliver.
   */
  const [compactSheet, setCompactSheet] = React.useState<'left' | 'right' | null>(null)
  const surfaceWidth = useContainerWidth(surfaceRef)
  const compact = surfaceWidth > 0 && surfaceWidth < 780
  /** Between the sheet breakpoint and a comfortable desktop panel the side columns slim down. */
  const medium = surfaceWidth >= 780 && surfaceWidth < 1120
  const sideWidth = medium ? 'w-[192px]' : 'w-[232px]'

  React.useEffect(() => {
    if (!compact) setCompactSheet(null)
  }, [compact])
  const [isFullscreen, setIsFullscreen] = React.useState(false)
  /** Preview loudness only; the document's clips keep their own levels. */
  const [previewVolume, setPreviewVolume] = React.useState(1)
  /** Composition guides over the preview (thirds, safe frames) — viewer only, never exported. */
  const [viewerGuides, setViewerGuides] = React.useState(false)
  /** A frame the preview could not paint, shown instead of a silent black player. */
  const [previewError, setPreviewError] = React.useState<string | null>(null)
  const handleRenderError = React.useCallback((message: string | null) => {
    setPreviewError(message)
  }, [])
  const lastPreviewVolume = React.useRef(1)
  /** True while a scrub owns the pointer, so the timeline shows a grabbing hand. */
  const [scrubbing, setScrubbing] = React.useState(false)

  React.useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === playerRef.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  React.useEffect(() => {
    audio.setVolume(previewVolume)
  }, [audio, previewVolume])

  const toggleFullscreen = () => {
    const node = playerRef.current
    if (!node) return
    if (document.fullscreenElement === node) {
      void document.exitFullscreen().catch(() => undefined)
    } else {
      void node.requestFullscreen().catch(() => undefined)
    }
  }

  const togglePreviewMute = () => {
    if (previewVolume > 0) {
      lastPreviewVolume.current = previewVolume
      setPreviewVolume(0)
    } else {
      setPreviewVolume(lastPreviewVolume.current || 1)
    }
  }

  /**
   * Zoom around a screen point, keeping the time under it where it is. The reference timeline does
   * the same on Ctrl/Cmd+wheel; anchoring at the pointer is what makes zoom feel like a lens rather
   * than a jump to the start.
   */
  const zoomTo = React.useCallback(
    (next: number, anchorClientX?: number) => {
      const clamped = Math.round(Math.min(240, Math.max(16, next)))
      if (clamped === pxPerSecond) return
      const scroller = timelineScrollRef.current
      const ruler = rulerRef.current
      if (!scroller || !ruler || anchorClientX === undefined) {
        setPxPerSecond(clamped)
        return
      }
      const timeAtCursor = Math.max(0, (anchorClientX - ruler.getBoundingClientRect().left) / pxPerSecond)
      setPxPerSecond(clamped)
      requestAnimationFrame(() => {
        const moved = rulerRef.current
        const box = timelineScrollRef.current
        if (!moved || !box) return
        const drift = moved.getBoundingClientRect().left + timeAtCursor * clamped - anchorClientX
        box.scrollLeft = Math.max(0, box.scrollLeft + drift)
      })
    },
    [pxPerSecond],
  )

  React.useEffect(() => {
    const scroller = timelineScrollRef.current
    if (!scroller) return
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        zoomTo(pxPerSecond * (event.deltaY < 0 ? 1.12 : 1 / 1.12), event.clientX)
        return
      }
      // Shift turns a vertical wheel into the horizontal scroll every editor uses for a timeline.
      if (event.shiftKey && event.deltaY !== 0) {
        event.preventDefault()
        scroller.scrollLeft += event.deltaY
      }
    }
    scroller.addEventListener('wheel', onWheel, { passive: false })
    return () => scroller.removeEventListener('wheel', onWheel)
  }, [pxPerSecond, zoomTo])

  /**
   * Keep the playhead visible while playing: when it crosses the right margin, page the view so it
   * lands back near the left with the upcoming timeline as lookahead. Same rule as the reference.
   */
  React.useEffect(() => {
    if (!playing) return
    const scroller = timelineScrollRef.current
    const ruler = rulerRef.current
    if (!scroller || !ruler) return
    // Measuring every tick forces a synchronous layout on every playback frame; the geometry only
    // changes on resize, so it is read once and then kept up to date by the observer.
    let view: DOMRect | null = null
    /** Where time 0 sits inside the scroller's content, in px from the scroller's left edge. */
    let origin = 0
    const measure = () => {
      view = scroller.getBoundingClientRect()
      origin = ruler.getBoundingClientRect().left - view.left + scroller.scrollLeft
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    const follow = () => {
      if (!view) return
      const head = view.left + origin - scroller.scrollLeft + playheadStore.get() * pxPerSecond
      // The track-header column is sticky, so the usable view starts after it.
      const left = view.left + 104
      const margin = Math.min(220, Math.max(60, (view.right - left) * 0.12))
      if (head > view.right - margin || head < left) {
        scroller.scrollLeft = Math.max(0, scroller.scrollLeft + head - (left + margin))
      }
    }
    follow()
    const unsubscribe = playheadStore.subscribe(follow)
    return () => {
      unsubscribe()
      observer.disconnect()
    }
  }, [playing, pxPerSecond, playheadStore])

  /**
   * Start scrubbing on pointer down and keep following the pointer until release.
   *
   * The press itself is the gesture: `absolute` seeks to where the axis was pressed (ruler), while
   * `relative` keeps the offset the grab started with (the playhead), so grabbing the head never
   * jumps it. Pointer capture is what makes "press, then keep dragging" one gesture instead of a
   * click that has to be followed by a second press.
   */
  const beginScrub = React.useCallback(
    (event: React.PointerEvent<HTMLElement>, mode: 'absolute' | 'relative') => {
      if (event.button !== 0) return
      const ruler = rulerRef.current
      if (!ruler) return
      event.preventDefault()
      event.stopPropagation()
      setPlaying(false)
      const element = event.currentTarget
      const rect = ruler.getBoundingClientRect()
      const startX = event.clientX
      const startTime = playheadRef.current
      const timeAt = (clientX: number) =>
        mode === 'relative'
          ? startTime + viewportPxToOwnPx(clientX - startX) / pxPerSecond
          : viewportPxToOwnPx(clientX - rect.left) / pxPerSecond
      // Edges the scrub may catch on. A slow drag snaps within 8px; a fast drag passes through,
      // so crossing a busy timeline never feels sticky.
      const edges = snap
        ? [
            0,
            ...clipsOf(docRef.current ?? emptyDocument('x')).flatMap((clip) => [
              clip.start,
              clip.start + clip.duration,
            ]),
            ...(docRef.current ? itemsOf(docRef.current) : []).flatMap((overlay) => [
              overlay.start,
              overlay.start + overlay.duration,
            ]),
          ]
        : []
      let lastX = event.clientX
      const settle = (clientX: number) => {
        let time = Math.max(0, timeAt(clientX))
        const moved = Math.abs(clientX - lastX)
        lastX = clientX
        if (edges.length > 0 && moved <= 3) {
          const threshold = 8 / pxPerSecond
          let caught: number | null = null
          for (const edge of edges) {
            if (Math.abs(time - edge) > threshold) continue
            if (caught === null || Math.abs(time - edge) < Math.abs(time - caught)) caught = edge
          }
          if (caught !== null) time = Math.max(0, caught)
        }
        seekPlayhead(time)
      }
      element.setPointerCapture(event.pointerId)
      setScrubbing(true)
      // The press lands exactly where the axis was pressed; snapping starts with the drag.
      if (mode === 'absolute') seekPlayhead(Math.max(0, timeAt(event.clientX)))
      const move = (next: PointerEvent) => settle(next.clientX)
      const end = () => {
        element.removeEventListener('pointermove', move)
        element.removeEventListener('pointerup', end)
        element.removeEventListener('pointercancel', end)
        setScrubbing(false)
      }
      element.addEventListener('pointermove', move)
      element.addEventListener('pointerup', end)
      element.addEventListener('pointercancel', end)
    },
    [pxPerSecond, seekPlayhead, snap],
  )

  /** The hidden picker behind "import SRT". */
  const srtInput = React.useRef<HTMLInputElement>(null)
  /** Speech → subtitles for the selected clip, in one button. */
  const [captionBusy, setCaptionBusy] = React.useState(false)
  /** Text → a voice-over clip, in one popover. */
  const [voiceOpen, setVoiceOpen] = React.useState(false)
  const [voiceBusy, setVoiceBusy] = React.useState(false)
  const [voiceText, setVoiceText] = React.useState('')
  const [voiceId, setVoiceId] = React.useState(DEFAULT_TTS_CONFIG.voiceId)
  const [voiceSpeed, setVoiceSpeed] = React.useState('1')
  /** Which wire the saved speech settings use. */
  const [ttsProviderId, setTtsProviderId] = React.useState<
    'volcengine' | 'minimax' | 'openai' | null
  >(null)

  React.useEffect(() => {
    if (!voiceOpen) return
    let cancelled = false
    void window.electronAPI
      .ttsConfig()
      .then((saved) => {
        if (cancelled) return
        setTtsProviderId(saved.config.provider)
        setVoiceId(saved.config.voiceId ?? '')
      })
      .catch(() => {
        /* The popover still opens; the saved default voice applies. */
      })
    return () => {
      cancelled = true
    }
  }, [voiceOpen])
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const docRef = React.useRef<EditDocument | null>(null)
  const lastWrite = React.useRef(0)
  /** The last source text this panel read or wrote — content is the truth, revision may lag. */
  const lastText = React.useRef<string | null>(null)
  /** True while this panel's own write is in flight, so the poll does not adopt our own echo. */
  const writing = React.useRef(false)
  const pending = React.useRef<EditDocument | null>(null)
  const gestureStart = React.useRef<EditDocument | null>(null)
  docRef.current = doc

  /**
   * Take a revision written outside this panel as **one undo step**.
   *
   * drawio and the office editor get this by routing an agent's edit into the live document; here
   * the file is already written, so adopting is the whole of it — push what the panel held onto
   * the undo stack, replace it, and leave the file alone (the writer already bumped the revision).
   *
   * It is not done while a debounced write is owed or a gesture is in flight: adopting then would
   * drop the person's own edit, so the banner stays and they decide.
   */
  const adoptExternal = React.useCallback(
    (parsed: unknown) => {
      const current = docRef.current
      if (current) setPast((stack) => [...stack.slice(-49), current])
      setFuture([])
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      pending.current = null
      gestureStart.current = null
      setExternal(null)
      setDoc(normalizeDocument(parsed, cutNameOf(path)))
      setSave('idle')
    },
    [path],
  )

  // ── Read, and keep reading: the agent writes the same file ───────────────────────────────
  React.useEffect(() => {
    let live = true
    const load = async (first: boolean) => {
      try {
        const text = await window.electronAPI.readFile(path)
        if (!live || writing.current) return
        if (!first && lastText.current !== null && text === lastText.current) return
        const parsed = readTimelineFileText(text, path)
        const revision = parsed.revision || 0
        const current = docRef.current
        if (!first && current) {
          // Somebody else wrote the file: a newer revision, or a direct edit of the source
          // (the agent's Write/Edit cannot bump `<timeline revision>`) — the text changed either
          // way. Take it as an undo step unless this panel owes a write or holds a gesture; then
          // say so instead of clobbering their edit.
          if (pending.current || gestureStart.current) {
            setExternal(Math.max(revision, current.revision + 1))
            return
          }
          lastText.current = text
          setSourceError(null)
          adoptExternal(parsed)
          return
        }
        lastText.current = text
        setSourceError(null)
        setDoc(normalizeDocument(parsed, cutNameOf(path)))
        setSave('idle')
      } catch (error) {
        if (!live) return
        // A source that does not compile is shown as an error — never replaced by an empty timeline
        // (which the next gesture would then save over the person's work).
        setSourceError(error instanceof Error ? error.message : String(error))
        setSave('error')
      }
    }
    void load(true)
    const poll = setInterval(() => void load(false), 1500)
    return () => {
      live = false
      clearInterval(poll)
    }
  }, [adoptExternal, path])

  React.useEffect(() => {
    lastText.current = null
    writing.current = false
    setSourceError(null)
    setDoc(null)
    clearClipSelection()
    setSelectedOverlay(null)
    seekPlayhead(0)
    setPlaying(false)
    setExternal(null)
    setPreviewError(null)
  }, [clearClipSelection, path])

  // ── Motion components: read each referenced component from the bundle, host it in a worker ──
  const motionHostRef = React.useRef<{ host: MotionHost; width: number; height: number; version: number } | null>(null)
  const motionComponentsRef = React.useRef<Record<string, MotionComponentSource>>({})
  const motionLoadsRef = React.useRef(new Map<string, Promise<void>>())
  const motionFileCacheRef = React.useRef(new Map<string, { manifestText: string; code: string }>())
  const motionVersionRef = React.useRef(0)
  /** Web UI runs project components' Workers in an opaque-origin frame instead of this page. */
  const motionSandboxRef = React.useRef<MotionSandbox | null>(null)
  /** The bundle's hub folder address + preview token, asked once per source path. */
  const motionSandboxRouteRef = React.useRef<{
    path: string
    promise: Promise<{ base: string; token: string } | null>
  } | null>(null)
  const motionThreeRef = React.useRef<string | null | undefined>(undefined)
  const motionFailedRef = React.useRef(new Set<string>())
  const [motionManifests, setMotionManifests] = React.useState<Record<string, import('@craft-agent/shared/timeline/motion-component').MotionComponentManifest>>({})
  /** Bumped after a component file changes on disk so the preview redraws with the new source. */
  const [motionEpoch, setMotionEpoch] = React.useState(0)

  React.useEffect(() => {
    return () => {
      motionHostRef.current?.host.dispose()
      motionHostRef.current = null
      motionSandboxRef.current?.dispose()
      motionSandboxRef.current = null
      motionSandboxRouteRef.current = null
      motionComponentsRef.current = {}
      motionLoadsRef.current.clear()
      motionFileCacheRef.current.clear()
      motionVersionRef.current = 0
      motionThreeRef.current = undefined
      motionFailedRef.current.clear()
      setMotionManifests({})
      setMotionEpoch(0)
    }
  }, [path])

  const motionProjectIdsKey = React.useMemo(() => {
    if (!doc) return ''
    const ids = new Set<string>()
    for (const item of itemsOf(doc)) {
      if (item.kind === 'motion' && item.componentId && !builtinMotionSource(item.componentId)) {
        ids.add(item.componentId)
      }
    }
    return [...ids].sort().join('|')
  }, [doc])

  const readThreeRuntime = React.useCallback(async (bundleDir: string, sep: string): Promise<string | undefined> => {
    if (motionThreeRef.current === undefined) {
      try {
        motionThreeRef.current = await window.electronAPI.readFile(`${bundleDir}${sep}timeline-three.js`)
      } catch {
        // Older bundles predate the bundled timeline-three.js copy; the shared runtime is the
        // same Three.js build the export/snapshot hosts load, so the NLE preview can use it too.
        motionThreeRef.current = timelineThreeSource
      }
    }
    return motionThreeRef.current ?? undefined
  }, [])

  /**
   * The bundle's hub folder + preview token in the Web UI, so a sandboxed component Worker can
   * fetch its own assets through the tokenised `/api/html/<folder>/` route without the session.
   */
  const sandboxRoute = React.useCallback((): Promise<{ base: string; token: string } | null> => {
    if (!isWebUI) return Promise.resolve(null)
    const cached = motionSandboxRouteRef.current
    if (cached && cached.path === path) return cached.promise
    const promise = (async () => {
      try {
        const result = await window.electronAPI.getTimelinePlayerUrl(path)
        if (!result) return null
        let route = result.route
        if (!route) {
          const parsed = new URL(result.url)
          route = `${parsed.pathname}${parsed.search}`
        }
        const cut = route.indexOf('?')
        const routePath = cut === -1 ? route : route.slice(0, cut)
        const token = new URLSearchParams(cut === -1 ? '' : route.slice(cut + 1)).get('preview')
        if (!token) return null
        const folder = routePath.slice(0, routePath.lastIndexOf('/') + 1)
        return { base: `${window.location.origin}${folder}`, token }
      } catch {
        return null
      }
    })()
    motionSandboxRouteRef.current = { path, promise }
    return promise
  }, [path])

  const motionAssetBaseFor = React.useCallback(
    async (localBase: string, id: string | null): Promise<string> => {
      if (!isWebUI) return localBase
      const route = await sandboxRoute()
      // No player route/token: the component still runs, only its relative assets cannot load.
      if (!route) return localBase
      // Built-ins have no component folder: their assets are the timeline bundle's own files.
      if (!id) return `${route.base}?preview=${encodeURIComponent(route.token)}`
      const encodedId = id.split('/').map(encodeURIComponent).join('/')
      return `${route.base}templates/${encodedId}/?preview=${encodeURIComponent(route.token)}`
    },
    [sandboxRoute],
  )

  const motionOf = React.useCallback<MotionFrameSource>(
    async (overlay, local) => {
      const id = overlay.componentId?.trim()
      if (!id) return null
      const bundleDir = timelineBundleDir(path)
      const sep = bundleDir.includes('\\') ? '\\' : '/'
      const builtin = builtinMotionSource(id)
      if (builtin) {
        if (!motionComponentsRef.current[id]) {
          const threeCode = builtin.manifest.three ? await readThreeRuntime(bundleDir, sep) : undefined
          const assetBase = await motionAssetBaseFor(
            `craft-local://media/?path=${encodeURIComponent(`${bundleDir}${sep}`)}`,
            null,
          )
          motionComponentsRef.current = {
            ...motionComponentsRef.current,
            [id]: { ...builtin, assetBase, ...(threeCode ? { threeCode } : {}) },
          }
          setMotionManifests((previous) => (previous[id] ? previous : { ...previous, [id]: builtin.manifest }))
          motionVersionRef.current += 1
        }
      } else if (!motionComponentsRef.current[id]) {
        let loading = motionLoadsRef.current.get(id)
        if (!loading) {
          loading = (async () => {
            try {
              const dir = [bundleDir.replace(/[\\/]+$/, ''), 'templates', ...id.split('/')].join(sep)
              const [manifestText, code] = await Promise.all([
                window.electronAPI.readFile(`${dir}${sep}component.json`),
                window.electronAPI.readFile(`${dir}${sep}component.js`),
              ])
              const parsed = parseMotionComponentManifest(JSON.parse(manifestText))
              if (!parsed.manifest) return
              const threeCode = parsed.manifest.three === true ? await readThreeRuntime(bundleDir, sep) : undefined
              // Component assets live under the bundle folder and resolve relative to it: the app
              // media host on the desktop, or the hub's tokenised folder route in the Web UI.
              const assetBase = await motionAssetBaseFor(`craft-local://media/?path=${encodeURIComponent(`${dir}${sep}`)}`, id)
              motionFileCacheRef.current.set(id, { manifestText, code })
              motionComponentsRef.current = {
                ...motionComponentsRef.current,
                [id]: {
                  manifest: parsed.manifest,
                  code,
                  assetBase,
                  ...(threeCode ? { threeCode } : {}),
                },
              }
              setMotionManifests((previous) => ({ ...previous, [id]: parsed.manifest! }))
              motionVersionRef.current += 1
            } catch {
              /* Missing/invalid component: overlay renders nothing until fixed. */
            }
          })()
          motionLoadsRef.current.set(id, loading)
        }
        await loading
      }
      const width = docWidth ?? 1920
      const height = docHeight ?? 1080
      const existing = motionHostRef.current
      if (
        !existing ||
        existing.width !== width ||
        existing.height !== height ||
        existing.version !== motionVersionRef.current
      ) {
        existing?.host.dispose()
        // The Web UI runs project component Workers inside an opaque-origin frame: the page
        // carries the session, and a same-origin Worker could call the hub as the user.
        const sandbox = isWebUI
          ? (motionSandboxRef.current ??= new MotionSandbox())
          : null
        motionHostRef.current = {
          host: new MotionHost({
            width,
            height,
            components: motionComponentsRef.current,
            fontReader: { fontDirectory, readFile: readWorkspaceFile },
            allowFontFallback: true,
            ...(sandbox ? { createWorker: (script: string) => sandbox.createWorker(script) } : {}),
            onFailure: ({ componentId, message, kind }) => {
              const key = `${componentId}:${kind}:${message}`
              if (motionFailedRef.current.has(key)) return
              motionFailedRef.current.add(key)
              if (kind === 'font-fallback') {
                recordMotionFontWarning(message)
                toast.warning(t('edit.previewFontWarning', { message }))
              } else {
                toast.error(t('edit.motionRenderFailed', { component: componentId, message }))
              }
            },
          }),
          width,
          height,
          version: motionVersionRef.current,
        }
      }
      const host = motionHostRef.current
      if (!host) return null
      return host.host.frame(
        {
          id: overlay.id,
          componentId: overlay.componentId,
          params: overlay.params,
          seed: overlay.seed,
        },
        local,
      )
    },
    [path, docWidth, docHeight, readThreeRuntime, motionAssetBaseFor, motionEpoch],
  )

  // Hot reload: component.js / component.json edits on disk invalidate the worker and redraw.
  React.useEffect(() => {
    const ids = motionProjectIdsKey ? motionProjectIdsKey.split('|') : []
    if (ids.length === 0) return
    let cancelled = false
    let busy = false
    const bundleDir = timelineBundleDir(path)
    const sep = bundleDir.includes('\\') ? '\\' : '/'
    const root = bundleDir.replace(/[\\/]+$/, '')
    const check = async () => {
      if (cancelled || busy) return
      busy = true
      try {
        let changed = false
        for (const id of ids) {
          if (cancelled) break
          const dir = [root, 'templates', ...id.split('/')].join(sep)
          try {
            const [manifestText, code] = await Promise.all([
              window.electronAPI.readFile(`${dir}${sep}component.json`),
              window.electronAPI.readFile(`${dir}${sep}component.js`),
            ])
            const cached = motionFileCacheRef.current.get(id)
            if (cached && cached.manifestText === manifestText && cached.code === code) continue
            const parsed = parseMotionComponentManifest(JSON.parse(manifestText))
            if (!parsed.manifest) continue
            const threeCode = parsed.manifest.three === true ? await readThreeRuntime(bundleDir, sep) : undefined
            const assetBase = await motionAssetBaseFor(`craft-local://media/?path=${encodeURIComponent(`${dir}${sep}`)}`, id)
            motionFileCacheRef.current.set(id, { manifestText, code })
            motionComponentsRef.current = {
              ...motionComponentsRef.current,
              [id]: {
                manifest: parsed.manifest,
                code,
                assetBase,
                ...(threeCode ? { threeCode } : {}),
              },
            }
            setMotionManifests((previous) => ({ ...previous, [id]: parsed.manifest! }))
            changed = true
          } catch {
            /* The file may be mid-write; the next tick retries. */
          }
        }
        if (changed && !cancelled) {
          motionVersionRef.current += 1
          motionFailedRef.current.clear()
          motionHostRef.current?.host.dispose()
          motionHostRef.current = null
          setMotionEpoch((value) => value + 1)
        }
      } finally {
        busy = false
      }
    }
    const poll = setInterval(() => void check(), 1200)
    return () => {
      cancelled = true
      clearInterval(poll)
    }
  }, [motionProjectIdsKey, path, readThreeRuntime, motionAssetBaseFor])

  // Release workers for motion overlays that left the timeline.
  React.useEffect(() => {
    const host = motionHostRef.current?.host
    if (!host || !doc) return
    const active = itemsOf(doc)
      .filter((item) => item.kind === 'motion')
      .map((item) => item.id)
    host.prune(active)
  }, [doc])

  const write = React.useCallback(
    async (next: EditDocument, allowStale = false) => {
      // Another writer may have moved the file since this panel read it — the agent applies batches
      // to the same document. Writing anyway would replace their revision with ours, silently and
      // at the same number. So the revision on disk is checked first: a gesture made against a
      // stale base is refused, and the polling loop adopts the newer document as one undo step —
      // the person's edit is not lost, it is one Ctrl+Z away. Undo and redo pass `allowStale`: they
      // are the person saying "this older document is what I want", so they do write.
      let diskRevision: number | null = null
      let diskChanged = false
      try {
        const text = await window.electronAPI.readFile(path)
        diskChanged = lastText.current !== null && text !== lastText.current
        diskRevision = readTimelineFileText(text, path).revision || 0
      } catch {
        // No file yet, or unreadable: the write below is what creates it.
        diskRevision = null
      }
      if (!allowStale && (isStaleRevision(next.revision, diskRevision) || diskChanged)) {
        pending.current = null
        gestureStart.current = null
        setExternal(diskRevision ?? next.revision)
        setSave('conflict')
        return
      }

      // Whenever the file moved on, the next revision must be past it: two writers both landing on
      // R+1 would make a later reader believe nothing changed.
      const bumped = { ...next, revision: nextRevision(next.revision, diskRevision) }
      const textToWrite = writeTimelineFileText(bumped, path)
      lastWrite.current = bumped.revision
      pending.current = null
      setDoc(bumped)
      setSave('saving')
      writing.current = true
      try {
        await window.electronAPI.writeFile(path, textToWrite)
        lastText.current = textToWrite
        writing.current = false
        setSave('saved')
      } catch {
        lastText.current = null
        writing.current = false
        setSave('error')
      }
    },
    [path],
  )

  /** One gesture, one undo step and one file write. */
  const commit = React.useCallback(
    (next: EditDocument, options: { undoable?: boolean; allowStale?: boolean } = {}) => {
      const before = gestureStart.current ?? docRef.current
      // Every gesture lands on the frame grid, so preview, snapshot and export agree on the cut.
      const snapped = quantizeDocument(next)
      if (options.undoable !== false && before) {
        setPast((stack) => [...stack.slice(-49), before])
        setFuture([])
      }
      gestureStart.current = null
      setDoc(snapped)
      pending.current = snapped
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void write(snapped, options.allowStale === true), 500)
    },
    [write],
  )

  /** Write a debounced edit now, so host work that reads the file (covers, exports) sees it. */
  const flushPending = React.useCallback(async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    const held = pending.current
    if (held) await write(held)
  }, [write])

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      const held = pending.current
      if (held) void write(held)
    },
    [write],
  )

  const undo = React.useCallback(() => {
    setPast((stack) => {
      if (stack.length === 0) return stack
      const previous = stack[stack.length - 1]!
      setFuture((forward) => [docRef.current ?? previous, ...forward].slice(0, 50))
      // Undo is explicit: it may deliberately land on top of a revision somebody else wrote.
      commit(previous, { undoable: false, allowStale: true })
      return stack.slice(0, -1)
    })
  }, [commit])

  const redo = React.useCallback(() => {
    setFuture((stack) => {
      if (stack.length === 0) return stack
      const next = stack[0]!
      setPast((back) => [...back, docRef.current ?? next].slice(-50))
      commit(next, { undoable: false, allowStale: true })
      return stack.slice(1)
    })
  }, [commit])

  // ── Media ────────────────────────────────────────────────────────────────────────────────
  const [, bumpStrips] = React.useReducer((value: number) => value + 1, 0)
  React.useEffect(() => subscribeFilmstrip(() => bumpStrips()), [])

  /** The frames of one clip's source window, mapped onto the source's cached filmstrip. */
  const filmstrip = React.useCallback(
    (src: string, inPoint: number, duration: number): string[] => {
      if (AUDIO.test(src) || IMAGE.test(src)) return []
      const path = absolute(workspaceRoot, src)
      const strip = getFilmstrip(path, mediaUrl(path))
      return strip ? filmstripPicks(strip, inPoint, duration) : []
    },
    [workspaceRoot],
  )

  /**
   * Peaks and RMS per source: one decode, 100 buckets a second, and every clip on the track draws
   * its own window of them. Peaks paint the waveform; RMS is what the beat analysis reads — an
   * average level is steadier than a single sample when an attack is only a few milliseconds long.
   */
  const peaks = React.useRef(
    new Map<string, { values: Float32Array; rms: Float32Array; duration: number; bucketSeconds: number }>(),
  )
  const peakLoads = React.useRef(
    new Map<
      string,
      Promise<{ values: Float32Array; rms: Float32Array; duration: number; bucketSeconds: number } | null>
    >(),
  )
  const [, bumpPeaks] = React.useReducer((value: number) => value + 1, 0)

  /**
   * Decode a source once and sample it into 100 buckets a second (capped so a long file stays a
   * small answer). The waveform, the ducking analysis and beat detection all come through here.
   */
  const loadPeaks = React.useCallback(
    (
      src: string,
    ): Promise<{
      values: Float32Array
      rms: Float32Array
      duration: number
      bucketSeconds: number
    } | null> => {
      const known = peakLoads.current.get(src)
      if (known) return known
      const loading = (async () => {
        try {
          const response = await fetch(mediaUrl(absolute(workspaceRoot, src)))
          const buffer = await response.arrayBuffer()
          const context = new AudioContext()
          const audio = await context.decodeAudioData(buffer.slice(0))
          await context.close()
          const channel = audio.getChannelData(0)
          // 10 ms buckets: fine enough to place an onset, and capped so a ten-minute track does
          // not turn into millions of samples in memory.
          const buckets = Math.min(30_000, Math.max(160, Math.round(audio.duration * 100)))
          const bucketSeconds = audio.duration / buckets
          const step = Math.max(1, Math.floor(channel.length / buckets))
          const values = new Float32Array(buckets)
          const rms = new Float32Array(buckets)
          for (let bucket = 0; bucket < buckets; bucket += 1) {
            let peak = 0
            let sum = 0
            let counted = 0
            const start = bucket * step
            const stop = Math.min(start + step, channel.length)
            for (let index = start; index < stop; index += 1) {
              const sample = channel[index] ?? 0
              const magnitude = Math.abs(sample)
              if (magnitude > peak) peak = magnitude
              sum += sample * sample
              counted += 1
            }
            values[bucket] = peak
            rms[bucket] = Math.sqrt(sum / Math.max(1, counted))
          }
          const result = { values, rms, duration: audio.duration, bucketSeconds }
          peaks.current.set(src, result)
          bumpPeaks()
          return result
        } catch {
          // A file with no audio track (or a codec the decoder will not take) simply has no
          // waveform; ducking analysis of it says the same.
          return null
        }
      })()
      peakLoads.current.set(src, loading)
      return loading
    },
    [workspaceRoot],
  )

  const peaksFor = React.useCallback(
    (
      src: string,
    ): { values: Float32Array; rms: Float32Array; duration: number; bucketSeconds: number } | null => {
      const known = peaks.current.get(src)
      if (known) return known.values.length > 0 ? known : null
      void loadPeaks(src)
      return null
    },
    [loadPeaks],
  )

  /** The part of the peaks a clip uses, as an SVG path across a 0–100 box. */
  const wavePath = React.useCallback(
    (src: string, clipIn: number, clipDuration: number): string | null => {
      const strip = peaksFor(src)
      if (!strip || strip.duration <= 0) return null
      const from = Math.floor((clipIn / strip.duration) * strip.values.length)
      const to = Math.ceil(((clipIn + clipDuration) / strip.duration) * strip.values.length)
      const count = Math.max(2, Math.min(240, to - from))
      const points: string[] = []
      for (let index = 0; index < count; index += 1) {
        const at = from + Math.round(((to - from) * index) / Math.max(1, count - 1))
        const value = strip.values[Math.min(strip.values.length - 1, Math.max(0, at))] ?? 0
        const x = (index / Math.max(1, count - 1)) * 100
        const height = Math.min(48, value * 96)
        points.push(`M ${x.toFixed(2)} ${(50 - height).toFixed(2)} V ${(50 + height).toFixed(2)}`)
      }
      return points.join(' ')
    },
    [peaksFor],
  )

  /** `assets/x.mp4` → a URL the player can seek in (see `lib/media-url`). */
  const urlOf = React.useCallback(
    (src: string) => (src ? mediaUrl(absolute(workspaceRoot, src)) : null),
    [workspaceRoot],
  )

  /**
   * How long each source file itself is, so a right-edge trim cannot reach past the material.
   * Probed once per source; an unknown length simply does not clamp, rather than blocking the
   * gesture while a header loads.
   */
  const sourceLengths = React.useRef(new Map<string, number>())
  const lengthAsked = React.useRef(new Set<string>())
  const ensureSourceLength = React.useCallback(
    (src: string) => {
      if (!src || IMAGE.test(src) || sourceLengths.current.has(src) || lengthAsked.current.has(src)) {
        return
      }
      const url = urlOf(src)
      if (!url) return
      lengthAsked.current.add(src)
      void probeDuration(url, false).then((seconds) => {
        if (seconds > 0) sourceLengths.current.set(src, seconds)
        else lengthAsked.current.delete(src)
      })
    },
    [urlOf],
  )

  /** `<workspace>/timelines` — the one home for cuts, their frames and their renders. */
  const timelinesRoot = React.useMemo(
    () => `${workspaceRoot.replace(/[\\/]+$/, '')}/timelines`,
    [workspaceRoot],
  )
  /** Project font files live beside the other timeline assets: `<workspace>/timelines/fonts/`. */
  const fontDirectory = React.useMemo(() => `${timelinesRoot}/fonts`, [timelinesRoot])
  const readWorkspaceFile = React.useCallback(
    async (absolutePath: string): Promise<Uint8Array> => {
      const response = await fetch(mediaUrl(absolutePath))
      if (!response.ok) throw new Error(`media request failed: ${response.status}`)
      return new Uint8Array(await response.arrayBuffer())
    },
    [],
  )
  /**
   * Preview font check: a missing font/glyph is only a warning here (preview keeps working with a
   * catalog fallback); exports run the same check and refuse instead.
   */
  const [fontCheck, setFontCheck] = React.useState<{
    state: 'checking' | 'ready' | 'warning'
    message?: string
  }>({ state: 'checking' })
  /** Motion templates that fell back to a system family in preview (export will be refused). */
  const [motionFontWarnings, setMotionFontWarnings] = React.useState<string[]>([])
  const recordMotionFontWarning = React.useCallback((message: string) => {
    setMotionFontWarnings((previous) => (previous.includes(message) ? previous : [...previous, message]))
  }, [])
  React.useEffect(() => {
    setMotionFontWarnings([])
  }, [doc])
  /** Why export is blocked before it even starts, or null when fonts are fine. */
  const fontBlockOf = React.useCallback((): string | null => {
    if (fontCheck.state === 'warning') return fontCheck.message ?? ''
    if (motionFontWarnings.length > 0) return motionFontWarnings.join('；')
    return null
  }, [fontCheck, motionFontWarnings])
  React.useEffect(() => {
    if (!doc) return
    let cancelled = false
    const overlays = renderItemsOf(doc)
    const hasText = overlays.some(
      (item) => isTextOverlay(item) && (item.text ?? '').trim().length > 0,
    )
    if (!hasText) {
      setFontCheck({ state: 'ready' })
      return
    }
    setFontCheck({ state: 'checking' })
    void ensureTimelineFonts(overlays, { fontDirectory, readFile: readWorkspaceFile })
      .then(() => {
        if (!cancelled) setFontCheck({ state: 'ready' })
      })
      .catch((error) => {
        if (!cancelled) {
          setFontCheck({
            state: 'warning',
            message: error instanceof Error ? error.message : String(error),
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [doc, fontDirectory, readWorkspaceFile])

  const refreshAssets = React.useCallback(async () => {
    // A cut stores absolute paths, so the media column is: every source already in this document,
    // plus whatever media sits in the workspace's `timelines/` (and `timelines/assets/`) folder.
    const found = new Set<string>()
    const current = docRef.current
    if (current) {
      for (const clip of clipsOf(current)) {
        for (const src of takeSourcesOf(clip)) found.add(absolute(workspaceRoot, src))
        for (const reference of clip.generation?.references ?? []) {
          found.add(absolute(workspaceRoot, reference))
        }
      }
      for (const overlay of itemsOf(current)) {
        if (overlay.kind === 'media' && overlay.src) found.add(absolute(workspaceRoot, overlay.src))
      }
    }
    for (const dir of [timelinesRoot, `${timelinesRoot}/assets`]) {
      try {
        const listing = await window.electronAPI.listServerDirectory(dir, { includeFiles: true })
        for (const entry of listing.entries) {
          if (!entry.isDirectory && MEDIA.test(entry.name)) found.add(entry.path)
        }
      } catch {
        // The folder does not exist until the first cut or media file lands there.
      }
    }
    setAssets([...found].filter((candidate) => MEDIA.test(candidate)))
  }, [timelinesRoot, workspaceRoot])

  React.useEffect(() => {
    void refreshAssets()
  }, [refreshAssets])

  // The document arrives after the first refresh: once it is here, its own sources join the list.
  const assetsLoadedFor = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (!doc || assetsLoadedFor.current === path) return
    assetsLoadedFor.current = path
    void refreshAssets()
  }, [doc, path, refreshAssets])

  const insert = React.useCallback(
    async (sources: string[]) => {
      let next = docRef.current ?? emptyDocument(cutNameOf(path))
      for (const src of sources) {
        const duration = (await probeDuration(absolute(workspaceRoot, src), IMAGE.test(src))) || 5
        // A recording belongs on a sound track, not on the picture track: one clip under the
        // playhead is the viewer's picture, and sound is allowed to mix.
        if (AUDIO.test(src) && tracksOf(next, 'audio').length === 0) next = addTrack(next, 'audio')
        const trackId = AUDIO.test(src)
          ? tracksOf(next, 'audio')[0]?.id
          : primaryTrack(next).id
        next = addClip(next, { src, duration, ...(trackId ? { trackId } : {}) })
      }
      commit(next)
    },
    [commit, path, workspaceRoot],
  )

  /** Pick media anywhere on disk and reference it by absolute path — nothing is copied. */
  const pickMedia = React.useCallback(async () => {
    const chosen = await window.electronAPI.openFileDialog()
    const media = chosen.filter((candidate) => MEDIA.test(candidate))
    if (media.length === 0) return
    // Picked files may live outside the workspace; the media host serves these exact paths.
    const root = workspaceRoot.replace(/[\\/]+$/, '')
    const outside = media.filter((candidate) => !candidate.startsWith(`${root}/`) && !candidate.startsWith(`${root}\\`))
    if (outside.length > 0) await window.electronAPI.allowTimelineMedia(outside)
    await insert(media)
    await refreshAssets()
  }, [insert, refreshAssets, workspaceRoot])

  // ── Playback ─────────────────────────────────────────────────────────────────────────────
  const total = doc ? durationOf(doc) : 0
  /** What the viewer is looking at: the topmost picture clip under the playhead. */
  const current: ClipPlacement | null = doc ? videoClipAt(doc, playhead) : null
  const fps = doc?.settings.frameRate ?? 30

  // The clock is the only time source: its subscription projects the moment into state, and the
  // end of the cut stops playback from the clock itself.
  React.useEffect(
    () =>
      clock.subscribe((time, running) => {
        playheadRef.current = time
        playheadStore.set(time)
        if (!running) setPlaying(false)
      }),
    [clock, playheadStore],
  )

  React.useEffect(() => {
    if (!doc) return
    const length = durationOf(doc)
    durationLimitRef.current = length
    clock.setLimit(length)
    // A cut can shrink under the playhead (the clip under it deleted, an undo, an external
    // edit): keep the ruler inside the cut — an empty cut returns to 0.
    if (playheadRef.current > length + 1e-6) seekPlayhead(length)
  }, [clock, doc, seekPlayhead])

  // The document is what the audio graph plays: decode what it names, update gains and tone, and
  // queue anything that starts inside the look-ahead window.
  React.useEffect(() => {
    if (doc) audio.apply(doc, urlOf)
  }, [audio, doc, urlOf])

  React.useEffect(() => {
    if (!playing) {
      audio.pause()
      clock.pause()
      return
    }
    let cancelled = false
    void (async () => {
      try {
        // Decode what the first look-ahead needs before the clock moves: a cold decode must not
        // let the playhead run past the head of the sound.
        await audio.prepare()
        if (cancelled) return
        await clock.play(PLAY_START_LEAD)
        if (cancelled) {
          // The click was cancelled (or restarted) while the context was resuming.
          if (!playingRef.current) clock.pause()
          return
        }
        if (!clock.playing) return
        audio.play()
      } catch {
        if (!cancelled) setPlaying(false)
        else if (!playingRef.current) clock.pause()
      }
    })()
    return () => {
      cancelled = true
    }
  }, [audio, clock, playing])

  React.useEffect(() => () => audio.dispose(), [audio])

  const addTextOverlay = React.useCallback(
    (preset: TextPreset) => {
      const current = docRef.current
      if (!current) return
      const kind = preset === 'subtitle' ? 'caption' : 'text'
      const track = current.tracks.find((candidate) => candidate.kind === kind)
      if (track && overlappingItemsOnTrack(current, track.id, playhead, 2.5).length > 0) {
        toast.error(t('edit.itemOverlap'))
        return
      }
      const overlayId = `ov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
      commit(
        addOverlay(current, {
          id: overlayId,
          kind,
          text:
            preset === 'subtitle'
              ? t('edit.defaultCaption')
              : preset === 'title'
                ? t('edit.defaultTitle')
                : t('edit.defaultFlower'),
          start: playhead,
          duration: 2.5,
          preset,
        }),
      )
      setSelectedOverlay(overlayId)
      setTab('text')
    },
    [commit, playhead, t],
  )

  const addPipOverlay = React.useCallback(
    (src: string) => {
      const current = docRef.current
      if (!current || !src) return
      const track = current.tracks.find((candidate) => candidate.kind === 'graphics')
      if (track && overlappingItemsOnTrack(current, track.id, playhead, 5).length > 0) {
        toast.error(t('edit.itemOverlap'))
        return
      }
      const overlayId = `ov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
      commit(
        addOverlay(current, {
          id: overlayId,
          kind: 'media',
          src,
          start: playhead,
          duration: 5,
          in: 0,
          box: { x: 0.68, y: 0.06, w: 0.28, h: 0.28 },
        }),
      )
      setSelectedOverlay(overlayId)
      setTab('graphics')
    },
    [commit, playhead, t],
  )

  /** A catalog template — the same overlay the agent writes with `add_overlay.template`. */
  const addTemplateOverlay = React.useCallback(
    (template: TextTemplate) => {
      const current = docRef.current
      if (!current) return
      const track = current.tracks.find((candidate) => candidate.kind === 'text')
      if (track && overlappingItemsOnTrack(current, track.id, playhead, 2.5).length > 0) {
        toast.error(t('edit.itemOverlap'))
        return
      }
      const overlayId = `ov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
      commit(
        addOverlay(current, {
          id: overlayId,
          kind: 'text',
          text: template.sample,
          start: playhead,
          duration: 2.5,
          preset: template.preset,
          style: template.style,
          box: template.box,
          ...(template.animation ? { animation: template.animation } : {}),
        }),
      )
      setSelectedOverlay(overlayId)
      setTab('text')
    },
    [commit, playhead, t],
  )

  /** A basic shape on the graphics lane; its fill, border and rotation live in the inspector. */
  const addShapeOverlay = React.useCallback(
    (shape: ShapeKind) => {
      const current = docRef.current
      if (!current) return
      const track = current.tracks.find((candidate) => candidate.kind === 'graphics')
      if (track && overlappingItemsOnTrack(current, track.id, playhead, 4).length > 0) {
        toast.error(t('edit.itemOverlap'))
        return
      }
      const overlayId = newOverlayId()
      const box =
        shape === 'line' || shape === 'arrow'
          ? { x: 0.3, y: 0.44, w: 0.4, h: 0.12 }
          : { x: 0.32, y: 0.3, w: 0.36, h: 0.36 }
      commit(
        addOverlay(current, {
          id: overlayId,
          kind: 'shape',
          shape,
          start: playhead,
          duration: 4,
          box,
          fill: '#ffffff',
          ...(shape === 'rect' ? { radius: 0.08 } : {}),
        }),
      )
      setSelectedOverlay(overlayId)
      setTab('graphics')
    },
    [commit, playhead, t],
  )

  /** A built-in motion component on the graphics lane, with its manifest's default params. */
  const addMotionOverlay = React.useCallback(
    (componentId: string) => {
      const current = docRef.current
      if (!current) return
      const source = builtinMotionSource(componentId)
      if (!source) return
      const manifest = source.manifest
      const duration = manifest.defaultDuration ?? 4
      const track = current.tracks.find((candidate) => candidate.kind === 'graphics')
      if (track && overlappingItemsOnTrack(current, track.id, playhead, duration).length > 0) {
        toast.error(t('edit.itemOverlap'))
        return
      }
      const params: Record<string, MotionParamValue> = {}
      for (const def of declaredMotionParams(manifest)) {
        if (def.default !== undefined) params[def.key] = def.default
      }
      const overlayId = newOverlayId()
      commit(
        addOverlay(current, {
          id: overlayId,
          kind: 'motion',
          componentId,
          start: playhead,
          duration,
          box: manifest.defaultBox ?? { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
          ...(Object.keys(params).length > 0 ? { params } : {}),
        }),
      )
      setSelectedOverlay(overlayId)
      setTab('graphics')
    },
    [commit, playhead, t],
  )

  // ── Subtitle batches ────────────────────────────────────────────────────────────────────
  const [shiftSeconds, setShiftSeconds] = React.useState('0.2')
  const [findText, setFindText] = React.useState('')
  const [replaceValue, setReplaceValue] = React.useState('')

  /** The optional from/to window, in timeline seconds; empty fields mean the whole cut. */
  const subtitleRange = (): SubtitleRange | undefined => {
    const from = subtitleFrom.trim() === '' ? undefined : Number(subtitleFrom)
    const to = subtitleTo.trim() === '' ? undefined : Number(subtitleTo)
    // A selected cue scopes the batch to its subtitle track, so one language can be retimed
    // without moving the other.
    const current = docRef.current
    const chosen = current && selectedOverlay
      ? itemsOf(current).find((overlay) => overlay.id === selectedOverlay)
      : undefined
    const track = current && chosen ? trackOfItem(current, chosen.id) : undefined
    const trackId = track?.kind === 'caption' ? track.id : undefined
    if (from === undefined && to === undefined && trackId === undefined) return undefined
    return {
      ...(from !== undefined && Number.isFinite(from) ? { from: Math.max(0, from) } : {}),
      ...(to !== undefined && Number.isFinite(to) ? { to: Math.max(0, to) } : {}),
      ...(trackId !== undefined ? { trackId } : {}),
    }
  }

  const shiftAllSubtitles = () => {
    const current = docRef.current
    const by = Number(shiftSeconds)
    if (!current || !Number.isFinite(by) || by === 0) return
    commit(shiftSubtitles(current, by, subtitleRange()))
  }

  /** Drop every subtitle in the range — the agent's `clear_subtitles`. */
  const clearAllSubtitles = () => {
    const current = docRef.current
    if (current) commit(clearSubtitles(current, subtitleRange()))
  }

  const replaceAllSubtitles = () => {
    const current = docRef.current
    if (!current || !findText) return
    const trackId = subtitleRange()?.trackId
    commit(
      replaceSubtitleText(current, findText, replaceValue, trackId ? { trackId } : {}),
    )
  }

  const dedupeAllSubtitles = () => {
    const current = docRef.current
    if (!current) return
    const trackId = subtitleRange()?.trackId
    commit(dedupeSubtitles(current, 0.02, trackId ? { trackId } : {}))
  }

  /** Copy the selected text's look — but not its words or timing — onto every subtitle. */
  const styleAllSubtitles = () => {
    const current = docRef.current
    if (!current) return
    const source = itemsOf(current).find((overlay) => overlay.id === selectedOverlay)
    if (!source?.style) return
    // The base look travels only when the source is itself a subtitle; a title's preset must not
    // turn every subtitle into a title.
    const preset = source.preset === 'subtitle' ? ('subtitle' as const) : undefined
    commit(styleSubtitles(current, source.style, { ...(preset ? { preset } : {}), range: subtitleRange() }))
  }

  /** Default the PiP picker to the first picture or clip the project has. */
  React.useEffect(() => {
    if (pipSource && assets.includes(pipSource)) return
    setPipSource(assets.find((src) => VIDEO.test(src) || IMAGE.test(src)) ?? '')
  }, [assets, pipSource])

  /**
   * A transcript from speech recognition, on the subtitle track: one overlay per cue, one undo
   * step, and the same objects the agent writes with `add_subtitles`.
   */
  const importSrt = React.useCallback(
    async (file: File) => {
      const cues = parseSrt(await file.text())
      if (cues.length === 0) {
        toast.error(t('edit.srtEmpty'))
        return
      }
      let current = docRef.current
      if (!current) return
      for (const cue of cues) {
        current = addOverlay(current, {
          kind: 'caption',
          preset: 'subtitle',
          text: cue.text,
          start: cue.start,
          duration: Math.max(0.05, cue.end - cue.start),
        })
      }
      commit(current)
      toast.success(t('edit.srtImported', { count: cues.length }))
    },
    [commit, t],
  )

  /**
   * A generated sidecar (SRT / FCPXML) reaches the person.
   *
   * The desktop asks where to save it. A browser tab cannot: the hub's disk is not the person's,
   * so the file is written into the project and downloaded from `/api/media` — the same door the
   * preview plays media through.
   */
  const deliverSidecar = React.useCallback(
    async (
      fileName: string,
      content: string,
      title: string,
      filters: Array<{ name: string; extensions: string[] }>,
      successKey: string,
    ) => {
      if (isWebUI) {
        const target = `${timelinesRoot}/exports/${fileName}`
        await window.electronAPI.writeFile(target, content)
        const link = document.createElement('a')
        link.href = mediaUrl(target)
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        link.remove()
        toast.success(t(successKey))
        return
      }
      const answer = await window.electronAPI.saveFileDialog({
        title,
        defaultPath: `${timelinesRoot}/exports/${fileName}`,
        filters,
      })
      if (answer.canceled || !answer.filePath) return
      await window.electronAPI.writeFile(answer.filePath, content)
      toast.success(t(successKey))
    },
    [timelinesRoot, t],
  )

  /** The cut's subtitles as SRT — the same cues `timeline_tool subtitles --track` prints. */
  const exportSubtitles = React.useCallback(async () => {
    const current = docRef.current
    if (!current) return
    // One track is one language: a selected cue chooses its track, otherwise the first subtitle
    // track. Exporting every track at once would mix two languages into one SRT.
    const chosen = selectedOverlay
      ? itemsOf(current).find((overlay) => overlay.id === selectedOverlay)
      : undefined
    const chosenTrack = chosen ? trackOfItem(current, chosen.id) : undefined
    const trackId =
      chosenTrack?.kind === 'caption'
        ? chosenTrack.id
        : current.tracks.find((track) => track.kind === 'caption')?.id
    const cues = cuesFromOverlays(subtitleOverlaysOf(current, trackId))
    if (cues.length === 0) {
      toast.error(t('edit.srtEmpty'))
      return
    }
    try {
      // SRT is the one subtitle envelope this app writes; every player and translator takes it.
      await deliverSidecar(
        `${current.name}.srt`,
        formatSrt(cues),
        t('edit.exportSubtitles'),
        [{ name: 'SubRip', extensions: ['srt'] }],
        'edit.srtExported',
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }, [deliverSidecar, selectedOverlay, t])

  /**
   * Speech → subtitles for the selected clip, in one button.
   *
   * This is the panel's door onto the same `asr_tool` the agent uses: the person's local/cloud
   * choice applies, a video's soundtrack is separated by the same decoder, and the cues are mapped
   * through the clip's source window and speed. Existing subtitles are replaced, so a retake does
   * not stack — the same shape as `clear_subtitles` followed by `add_subtitles { sourceClipId }`.
   */
  const autoCaption = React.useCallback(async () => {
    const current = docRef.current
    const clip =
      current && selected ? clipsOf(current).find((entry) => entry.id === selected) ?? null : null
    if (!current || !clip) {
      toast.error(t('edit.captionNeedsClip'))
      return
    }
    setCaptionBusy(true)
    try {
      const result = await window.electronAPI.asrTranscribe({
        audioPath: absolute(workspaceRoot, clip.src),
      })
      if (!result.ok) {
        toast.error(result.message ?? t('edit.captionFailed'))
        return
      }
      const cues = result.srt ? parseSrt(result.srt) : []
      const speed = clipSpeed(clip)
      const mapped: SubtitleCue[] = cues.flatMap((cue) => {
        const from = Math.max(cue.start, clip.in)
        const to = Math.min(cue.end, clip.in + clip.duration * speed)
        if (to - from <= 0.01) return []
        return [
          {
            start: clip.start + (from - clip.in) / speed,
            end: clip.start + (to - clip.in) / speed,
            text: cue.text,
          },
        ]
      })
      if (mapped.length === 0) {
        toast.error(t('edit.captionEmpty'))
        return
      }
      const subtitleTrack = current.tracks.find((track) => track.kind === 'caption')?.id
      let next = clearSubtitles(current, subtitleTrack ? { trackId: subtitleTrack } : undefined)
      for (const overlay of overlaysFromCues(mapped)) {
        next = addOverlay(next, subtitleTrack ? { ...overlay, trackId: subtitleTrack } : overlay)
      }
      commit(next)
      toast.success(t('edit.captionDone', { count: mapped.length }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setCaptionBusy(false)
    }
  }, [commit, selected, t, workspaceRoot])

  /**
   * Text → a voice-over clip, in one popover.
   *
   * Synthesis writes an mp3 beside the cut's own assets; adding it is the same `addClip` the agent
   * uses, on the first audio track (created when there is none). The whole insert is one undo step.
   */
  const generateVoice = React.useCallback(async () => {
    const current = docRef.current
    const text = voiceText.trim()
    if (!current || !text) return
    setVoiceBusy(true)
    try {
      const outPath = `${timelinesRoot}/assets/${current.name}-voice-${Date.now().toString(36)}.mp3`
      const result = await window.electronAPI.ttsSynthesize({
        text,
        outPath,
        ...(voiceId.trim() ? { voiceId: voiceId.trim() } : {}),
        speed: Number(voiceSpeed),
      })
      if (!result.ok || !result.path) {
        toast.error(result.message ?? t('edit.voiceFailed'))
        return
      }
      if (!result.duration || result.duration <= 0) {
        toast.error(t('edit.voiceNoDuration'))
        return
      }
      let next = current
      let track = current.tracks.find((entry) => entry.kind === 'audio')
      if (!track) {
        next = addTrack(next, 'audio')
        track = next.tracks[next.tracks.length - 1]!
      }
      const start = track.clips.reduce(
        (end, entry) => Math.max(end, entry.start + entry.duration),
        0,
      )
      next = addClip(next, {
        src: result.path,
        duration: result.duration,
        start,
        trackId: track.id,
      })
      commit(next)
      toast.success(t('edit.voiceInserted'))
      setVoiceOpen(false)
      setVoiceText('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setVoiceBusy(false)
    }
  }, [commit, timelinesRoot, t, voiceId, voiceSpeed, voiceText])

  /**
   * The cover image to carry into an export: the document's own image, or the first-frame cover
   * rendered beside the bundle when none is set.
   */
  const coverForExport = React.useCallback(async (): Promise<string | undefined> => {
    // The host reads the cut from disk and resolves a missing or unset cover through the same rule
    // the library card uses; flushing first makes that the cut currently on screen.
    await flushPending()
    const ensured = await window.electronAPI.ensureTimelineCover(path)
    return ensured.ok ? ensured.path : undefined
  }, [flushPending, path])

  /**
   * The cut as FCPXML — the same timeline another editor can open. Each source is named by its
   * absolute path because the file will be read outside this project.
   */
  const exportFcpxml = React.useCallback(async () => {
    const current = docRef.current
    if (!current) return
    if (clipsOf(current).length === 0) {
      toast.error(t('edit.projectEmpty'))
      return
    }
    try {
      await deliverSidecar(
        `${current.name}.fcpxml`,
        toFcpxml(current, { fileFor: (src) => absolute(workspaceRoot, src) }),
        t('edit.exportProject'),
        [{ name: 'FCPXML', extensions: ['fcpxml'] }],
        'edit.projectExported',
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }, [deliverSidecar, workspaceRoot, t])

  /**
   * A 剪映 draft, installed into the editor's own draft folder. The JSON is built here (this is
   * where the document lives); the main process copies the media and registers the draft.
   */
  const exportJianying = React.useCallback(async () => {
    const current = docRef.current
    if (!current) return
    if (clipsOf(current).length === 0) {
      toast.error(t('edit.projectEmpty'))
      return
    }
    const api = window.electronAPI as unknown as {
      editJianying?: (request: {
        draftName: string
        flavor: 'jianying' | 'capcut'
        content: Record<string, unknown>
        meta: Record<string, unknown>
        media: Array<{ srcPath: string; destName: string }>
        coverPath?: string
      }) => Promise<{ ok: boolean; path?: string; message?: string }>
    }
    if (!api.editJianying) {
      toast.error(t('edit.jianyingUnavailable'))
      return
    }
    const draft = toJianyingDraft(current, { draftName: current.name, flavor: 'jianying' })
    const coverPath = await coverForExport()
    const result = await api.editJianying({
      draftName: current.name,
      flavor: 'jianying',
      content: draft.content,
      meta: draft.meta,
      media: draft.media.map((file) => ({
        srcPath: absolute(workspaceRoot, file.src),
        destName: file.destName,
      })),
      ...(coverPath ? { coverPath } : {}),
    })
    if (!result.ok) {
      toast.error(result.message ?? t('edit.jianyingFailed'))
      return
    }
    toast.success(t('edit.jianyingDone'))
    if (draft.warnings.length > 0) toast.message(draft.warnings.join('；'))
  }, [coverForExport, workspaceRoot, t])

  /**
   * A 剪映 OTIO package (.otioz), imported from 剪映专业版's 「导入外部剪映草稿」. The document is
   * built here; main reads the media and writes the ZIP to the path the person picked.
   */
  const exportJianyingOtio = React.useCallback(async () => {
    const current = docRef.current
    if (!current) return
    if (clipsOf(current).length === 0 && itemsOf(current).length === 0) {
      toast.error(t('edit.projectEmpty'))
      return
    }
    const api = window.electronAPI as unknown as {
      editJianyingOtio?: (request: {
        outPath: string
        content: Record<string, unknown>
        media: Array<{ srcPath: string; zipPath: string }>
      }) => Promise<{ ok: boolean; path?: string; message?: string }>
    }
    if (!api.editJianyingOtio) {
      toast.error(t('edit.jianyingOtioUnavailable'))
      return
    }
    try {
      const answer = await window.electronAPI.saveFileDialog({
        title: t('edit.jianyingOtio'),
        defaultPath: `${timelinesRoot}/exports/${current.name}.otioz`,
        filters: [{ name: 'Jianying OTIO', extensions: ['otioz'] }],
      })
      if (answer.canceled || !answer.filePath) return
      const coverPath = await coverForExport()
      const pkg = toJianyingOtio(current, { name: current.name, ...(coverPath ? { cover: coverPath } : {}) })
      const result = await api.editJianyingOtio({
        outPath: answer.filePath,
        content: pkg.content,
        media: pkg.media.map((file) => ({
          srcPath: absolute(workspaceRoot, file.src),
          zipPath: file.zipPath,
        })),
      })
      if (!result.ok) {
        toast.error(result.message ?? t('edit.jianyingOtioFailed'))
        return
      }
      toast.success(t('edit.jianyingOtioDone'))
      if (pkg.warnings.length > 0) toast.message(pkg.warnings.join('；'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }, [coverForExport, timelinesRoot, workspaceRoot, t])

  // ── Timeline gestures ────────────────────────────────────────────────────────────────────
  const [drag, setDrag] = React.useState<{
    id: string
    mode: 'move' | 'left' | 'right'
    x: number
    /** The scroller's position at press, so auto-scroll is part of the drag distance. */
    scrollLeft: number
    origin: EditClip
  } | null>(null)
  /** The live pointer x/y while dragging; auto-scroll and cross-track targeting read them. */
  const pointerX = React.useRef(0)
  const pointerY = React.useRef(0)
  const applyDragAtRef = React.useRef<(clientX: number) => void>(() => {})
  /** Where the drag was caught by an edge (seconds), for the guide line. */
  const [snapGuide, setSnapGuide] = React.useState<number | null>(null)
  /** Where a media item dragged from the column would land. */
  const [dropAt, setDropAt] = React.useState<number | null>(null)

  const beginDrag = (event: React.PointerEvent, clip: EditClip, mode: 'move' | 'left' | 'right') => {
    if (event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    setPlaying(false)
    setSelectedOverlay(null)
    // Trimming is where a source can be asked for more than it holds; start reading its length
    // now, so the first clamp is already informed.
    ensureSourceLength(clip.src)
    // Shift/Ctrl/Cmd adds to the selection; pressing one of several selected clips keeps the set
    // so the whole group moves together, which is how the reference editor behaves.
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    const already = selectedIds.includes(clip.id)
    const ids = additive
      ? Array.from(new Set([...selectedIds, clip.id]))
      : already && selectedIds.length > 1
        ? selectedIds
        : [clip.id]
    selectClips(ids)
    const current = docRef.current
    dragCompanions.current =
      mode === 'move' && ids.length > 1 && current
        ? ids
            .filter((id) => id !== clip.id)
            .map((id) => {
              const companion = clipsOf(current).find((candidate) => candidate.id === id)
              return companion ? { id, start: companion.start, duration: companion.duration } : null
            })
            .filter(
              (entry): entry is { id: string; start: number; duration: number } => entry !== null,
            )
        : []
    gestureStart.current = docRef.current
    pointerX.current = event.clientX
    pointerY.current = event.clientY
    setDrag({
      id: clip.id,
      mode,
      x: event.clientX,
      scrollLeft: timelineScrollRef.current?.scrollLeft ?? 0,
      origin: { ...clip },
    })
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  /**
   * What a dragged edge is allowed to catch on: the start of the cut, the playhead, markers, and
   * the edges of every clip and overlay that is not moving with the gesture. 10 screen pixels,
   * not seconds — how close a snap feels is a property of the pointer, not of the zoom.
   */
  const snapTargets = React.useCallback(
    (ignoreIds: readonly string[]): number[] => {
      const current = docRef.current
      if (!current) return []
      const ignored = new Set(ignoreIds)
      const edges = [0, playhead]
      for (const clip of clipsOf(current)) {
        if (ignored.has(clip.id)) continue
        edges.push(clip.start, clip.start + clip.duration)
      }
      for (const overlay of itemsOf(current)) {
        if (ignored.has(overlay.id)) continue
        edges.push(overlay.start, overlay.start + overlay.duration)
      }
      for (const marker of markersOf(current)) edges.push(marker.time)
      return edges
    },
    [playhead],
  )

  /** The clip-track row under the pointer while moving a clip, if any. */
  const trackIdAtY = (clientY: number): string | null => {
    if (typeof document.elementsFromPoint !== 'function') return null
    const row = document
      .elementsFromPoint(pointerX.current, clientY)
      .map((node) =>
        node instanceof HTMLElement ? node.closest<HTMLElement>('[data-clip-track]') : null,
      )
      .find((node): node is HTMLElement => !!node)
    return row?.dataset.clipTrack ?? null
  }

  const applyDragAt = (clientX: number) => {
    if (!drag || !doc) return
    // A drag that scrolled the timeline moved the content under the pointer, so that distance
    // counts as movement even when the pointer itself stayed still.
    const scrolled = (timelineScrollRef.current?.scrollLeft ?? 0) - drag.scrollLeft
    // 指针距离是视口 px，scrolled 与 pxPerSecond 是子树 px
    const seconds = (viewportPxToOwnPx(clientX - drag.x) + scrolled) / pxPerSecond
    const threshold = 10 / pxPerSecond
    const movedIds = new Set([drag.id, ...dragCompanions.current.map((companion) => companion.id)])
    const targets = snap ? snapTargets([...movedIds]) : []

    let next = doc
    let guide: number | null = null

    if (drag.mode === 'move') {
      let start = Math.max(0, drag.origin.start + seconds)
      // Either edge of any selected clip may catch; the closer edge of the group wins.
      const snapped = snapGroupMove(
        [
          { start: drag.origin.start, duration: drag.origin.duration },
          ...dragCompanions.current.map((companion) => ({
            start: companion.start,
            duration: companion.duration,
          })),
        ],
        start - drag.origin.start,
        targets,
        threshold,
      )
      const snappedStart = drag.origin.start + snapped.delta
      start = Math.max(0, snappedStart)
      guide = start === snappedStart ? snapped.guide : null
      let baseDoc = doc
      let dragTrack = trackOfClip(baseDoc, drag.id)
      // Dragging a clip onto another compatible, unlocked row moves the whole selection there,
      // preserving each clip's relative track position within its own kind.
      const hoveredId = trackIdAtY(pointerY.current)
      if (hoveredId && dragTrack && hoveredId !== dragTrack.id) {
        const destination = baseDoc.tracks.find((track) => track.id === hoveredId)
        if (
          destination &&
          !destination.locked &&
          !isItemTrackKind(destination.kind) &&
          destination.kind === dragTrack.kind
        ) {
          const kindTracks = tracksOf(baseDoc, dragTrack.kind).filter(
            (track) => !isItemTrackKind(track.kind),
          )
          const trackDelta =
            kindTracks.findIndex((track) => track.id === destination.id) -
            kindTracks.findIndex((track) => track.id === dragTrack!.id)
          if (trackDelta !== 0) {
            baseDoc = moveClipToTrack(baseDoc, drag.id, destination.id)
            for (const companion of dragCompanions.current) {
              if (clipLocked(baseDoc, companion.id)) continue
              const fromTrack = trackOfClip(baseDoc, companion.id)
              if (!fromTrack) continue
              const siblingTracks = tracksOf(baseDoc, fromTrack.kind).filter(
                (track) => !isItemTrackKind(track.kind),
              )
              const target = siblingTracks[siblingTracks.findIndex((track) => track.id === fromTrack.id) + trackDelta]
              if (!target || target.locked || target.id === fromTrack.id) continue
              baseDoc = moveClipToTrack(baseDoc, companion.id, target.id)
            }
            dragTrack = destination
          }
        }
      }
      const freeStart = dragTrack
        ? nearestFreeClipStart(baseDoc, dragTrack.id, movedIds, start, drag.origin.duration)
        : start
      if (freeStart !== start) guide = null
      start = freeStart
      next = moveClip(baseDoc, drag.id, start)
      const delta = start - drag.origin.start
      if (delta !== 0) {
        for (const companion of dragCompanions.current) {
          if (clipLocked(next, companion.id)) continue
          const moving = clipsOf(next).find((clip) => clip.id === companion.id)
          if (!moving) continue
          const track = trackOfClip(next, companion.id)
          const desired = Math.max(0, companion.start + delta)
          const free = track
            ? nearestFreeClipStart(next, track.id, movedIds, desired, moving.duration)
            : desired
          next = moveClip(next, companion.id, free)
        }
      }
    }

    if (drag.mode === 'left') {
      const speed = clipSpeed(drag.origin)
      // A left trim can only reach the source's own first frame: `in` covers `in / speed` timeline
      // seconds. A held frame has no such limit — the one frame is the whole content — so it can
      // grow either way.
      const floor = drag.origin.freeze
        ? -(drag.origin.duration - 0.05)
        : -(drag.origin.in / speed)
      const shift = Math.max(floor, Math.min(seconds, drag.origin.duration - 0.05))
      const track = trackOfClip(doc, drag.id)
      const previousEnd = track
        ? track.clips
            .filter((clip) => clip.id !== drag.id && clip.start + clip.duration <= drag.origin.start + 1e-6)
            .reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0)
        : 0
      let start = Math.max(previousEnd, 0, drag.origin.start + shift)
      const caught = nearestSnap(start, targets, threshold)
      if (caught !== null && caught >= previousEnd - 1e-6) {
        start = Math.max(previousEnd, caught)
        guide = caught
      }
      start = Math.max(previousEnd, start)
      const delta = start - drag.origin.start
      next = trimClip(doc, drag.id, {
        // Timeline seconds become source seconds at the clip's rate — a 2x piece walks two source
        // seconds for every second of head removed.
        in: drag.origin.freeze ? drag.origin.in : Math.max(0, drag.origin.in + delta * speed),
        duration: Math.max(0.05, drag.origin.duration - delta),
      })
      next = moveClip(next, drag.id, start)
    }

    if (drag.mode === 'right') {
      const speed = clipSpeed(drag.origin)
      // A held frame has no source to run out of; a real clip stops at its own last sample.
      const material = drag.origin.freeze ? undefined : sourceLengths.current.get(drag.origin.src)
      const maxEnd =
        material === undefined
          ? Number.POSITIVE_INFINITY
          : drag.origin.start + Math.max(0.05, (material - drag.origin.in) / speed - 1e-6)
      const track = trackOfClip(doc, drag.id)
      const nextStart = track
        ? track.clips
            .filter(
              (clip) => clip.id !== drag.id && clip.start >= drag.origin.start + drag.origin.duration - 1e-6,
            )
            .reduce((earliest, clip) => Math.min(earliest, clip.start), Number.POSITIVE_INFINITY)
        : Number.POSITIVE_INFINITY
      const limitEnd = Math.min(maxEnd, nextStart)
      let end = Math.min(drag.origin.start + drag.origin.duration + seconds, limitEnd)
      const caught = nearestSnap(end, targets, threshold)
      if (caught !== null && caught <= limitEnd) {
        end = caught
        guide = caught
      }
      end = Math.min(end, limitEnd)
      next = trimClip(doc, drag.id, { duration: Math.max(0.05, end - drag.origin.start) })
    }

    setSnapGuide(guide)
    setDoc(next)
  }

  // Holding a dragged clip near either edge pages the timeline, so a long cut can be crossed in
  // one gesture. The speed ramps with depth into the 48px zone, like the reference's auto-scroll.
  React.useEffect(() => {
    if (!drag) return
    let raf = 0
    const tick = () => {
      const scroller = timelineScrollRef.current
      if (scroller) {
        const rect = scroller.getBoundingClientRect()
        const left = rect.left + 104
        const x = pointerX.current
        let delta = 0
        if (x < left + 48) delta = -Math.min(18, 2 + (left + 48 - x) / 4)
        else if (x > rect.right - 48) delta = Math.min(18, 2 + (x - rect.right + 48) / 4)
        if (delta !== 0) {
          const before = scroller.scrollLeft
          scroller.scrollLeft = Math.max(0, before + delta)
          if (scroller.scrollLeft !== before) applyDragAtRef.current(pointerX.current)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [drag])

  React.useEffect(() => {
    applyDragAtRef.current = applyDragAt
  })

  /**
   * Finish a gesture: a press that never moved anything is a selection, not an edit, so it must
   * not spend an undo step or a write. A real change is committed with the document the gesture
   * started from as its undo state.
   */
  const commitGesture = React.useCallback(
    (next: EditDocument | null) => {
      const before = gestureStart.current
      if (!next) {
        gestureStart.current = null
        return
      }
      if (!before || JSON.stringify(next) === JSON.stringify(before)) {
        gestureStart.current = null
        return
      }
      commit(next)
    },
    [commit],
  )

  const endDrag = () => {
    if (!drag) return
    dragCompanions.current = []
    setDrag(null)
    setSnapGuide(null)
    commitGesture(docRef.current)
  }
  const endDragRef = React.useRef<() => void>(() => {})
  React.useEffect(() => {
    endDragRef.current = endDrag
  })

  // Listen on the window while a clip is held: dragging between tracks reparents the clip node,
  // which drops its pointer capture, but the pointer stream still reaches the window.
  React.useEffect(() => {
    if (!drag) return
    const move = (event: PointerEvent) => {
      pointerX.current = event.clientX
      pointerY.current = event.clientY
      applyDragAtRef.current(event.clientX)
    }
    const up = () => endDragRef.current()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [drag])

  // ── Overlay track gestures ───────────────────────────────────────────────────────────────
  /** A subtitle block dragged along its lane: the window moves, the words stay. */
  const [overlayDrag, setOverlayDrag] = React.useState<{
    id: string
    x: number
    start: number
    /** The dragged item's length, so both its edges can catch a cut while it moves. */
    duration: number
    /** The scroller's position at press, so auto-scroll is part of the drag distance. */
    scrollLeft: number
  } | null>(null)
  const applyOverlayDragAtRef = React.useRef<(clientX: number) => void>(() => {})
  /** Companions of the dragged overlay, snapshotted at press so a group moves by one delta. */
  const overlayDragCompanions = React.useRef<Array<{ id: string; start: number; duration: number }>>([])

  const beginOverlayDrag = (event: React.PointerEvent, overlay: EditOverlay) => {
    if (event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    const already = selectedOverlays.includes(overlay.id)
    if (additive && already) {
      setSelectedOverlays(selectedOverlays.filter((id) => id !== overlay.id))
      return
    }
    const selection = additive
      ? [...selectedOverlays, overlay.id]
      : already && selectedOverlays.length > 1
        ? selectedOverlays
        : [overlay.id]
    setSelectedOverlays(selection)
    clearClipSelection()
    setPlaying(false)
    setTab(
      overlay.kind === 'media' || overlay.kind === 'motion' || overlay.kind === 'shape'
        ? 'graphics'
        : 'text',
    )
    const current = docRef.current
    if (!current || overlayLocked(current, overlay.id)) return
    overlayDragCompanions.current = selection
      .filter((id) => id !== overlay.id)
      .map((id) => {
        const item = itemsOf(current).find((candidate) => candidate.id === id)
        return item ? { id, start: item.start, duration: item.duration } : null
      })
      .filter(
        (entry): entry is { id: string; start: number; duration: number } => entry !== null,
      )
    gestureStart.current = current
    pointerX.current = event.clientX
    setOverlayDrag({
      id: overlay.id,
      x: event.clientX,
      start: overlay.start,
      duration: overlay.duration,
      scrollLeft: timelineScrollRef.current?.scrollLeft ?? 0,
    })
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  const applyOverlayDragAt = (clientX: number) => {
    if (!overlayDrag) return
    const current = docRef.current
    if (!current) return
    const scrolled = (timelineScrollRef.current?.scrollLeft ?? 0) - overlayDrag.scrollLeft
    const seconds = (viewportPxToOwnPx(clientX - overlayDrag.x) + scrolled) / pxPerSecond
    let start = Math.max(0, overlayDrag.start + seconds)
    const movedIds = new Set([
      overlayDrag.id,
      ...overlayDragCompanions.current.map((companion) => companion.id),
    ])
    let guide: number | null = null
    if (snap) {
      // Like clips, either edge of any selected item may catch; the group shifts together.
      const snapped = snapGroupMove(
        [
          { start: overlayDrag.start, duration: overlayDrag.duration },
          ...overlayDragCompanions.current.map((companion) => ({
            start: companion.start,
            duration: companion.duration,
          })),
        ],
        start - overlayDrag.start,
        snapTargets([...movedIds]),
        10 / pxPerSecond,
      )
      const snappedStart = overlayDrag.start + snapped.delta
      start = Math.max(0, snappedStart)
      guide = start === snappedStart ? snapped.guide : null
    }
    const delta = start - overlayDrag.start
    let next = current
    const members = [{ id: overlayDrag.id, start: overlayDrag.start }, ...overlayDragCompanions.current]
    for (const member of members) {
      const dragged = itemsOf(next).find((overlay) => overlay.id === member.id)
      if (!dragged) continue
      // A lane holds one item at a time: slide to the nearest free edge instead of stacking.
      const desired = Math.max(0, member.start + delta)
      const free = nearestFreeOverlayStart(next, dragged, desired, movedIds)
      // A guide only belongs on screen when the item really landed on that line.
      if (member.id === overlayDrag.id && free !== desired) guide = null
      next = updateOverlay(next, member.id, { start: free })
    }
    setSnapGuide(guide)
    setDoc(next)
  }

  React.useEffect(() => {
    applyOverlayDragAtRef.current = applyOverlayDragAt
  })

  // Holding an overlay near either edge pages the timeline, the same gesture clips already have.
  React.useEffect(() => {
    if (!overlayDrag) return
    let raf = 0
    const tick = () => {
      const scroller = timelineScrollRef.current
      if (scroller) {
        const rect = scroller.getBoundingClientRect()
        const left = rect.left + 104
        const x = pointerX.current
        let delta = 0
        if (x < left + 48) delta = -Math.min(18, 2 + (left + 48 - x) / 4)
        else if (x > rect.right - 48) delta = Math.min(18, 2 + (x - rect.right + 48) / 4)
        if (delta !== 0) {
          const before = scroller.scrollLeft
          scroller.scrollLeft = Math.max(0, before + delta)
          if (scroller.scrollLeft !== before) applyOverlayDragAtRef.current(pointerX.current)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [overlayDrag])

  const onOverlayDrag = (event: React.PointerEvent) => {
    if (!overlayDrag) return
    pointerX.current = event.clientX
    applyOverlayDragAt(event.clientX)
  }

  const endOverlayDrag = () => {
    if (!overlayDrag) return
    overlayDragCompanions.current = []
    setOverlayDrag(null)
    setSnapGuide(null)
    commitGesture(docRef.current)
  }

  /** Resizing an overlay block by one of its edges; duration and start change together. */
  const [overlayResize, setOverlayResize] = React.useState<{
    id: string
    edge: 'left' | 'right'
    x: number
    start: number
    duration: number
    scrollLeft: number
  } | null>(null)

  const beginOverlayResize = (
    event: React.PointerEvent,
    overlay: EditOverlay,
    edge: 'left' | 'right',
  ) => {
    if (event.button !== 0) return
    event.preventDefault()
    setSelectedOverlay(overlay.id)
    clearClipSelection()
    setPlaying(false)
    const current = docRef.current
    if (!current || overlayLocked(current, overlay.id)) return
    gestureStart.current = current
    pointerX.current = event.clientX
    setOverlayResize({
      id: overlay.id,
      edge,
      x: event.clientX,
      start: overlay.start,
      duration: overlay.duration,
      scrollLeft: timelineScrollRef.current?.scrollLeft ?? 0,
    })
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  const applyOverlayResizeAt = (clientX: number) => {
    if (!overlayResize) return
    const current = docRef.current
    if (!current) return
    const item = itemsOf(current).find((overlay) => overlay.id === overlayResize.id)
    if (!item) return
    const track = trackOfItem(current, item.id)
    const others = track?.items.filter((other) => other.id !== item.id) ?? []
    const scrolled = (timelineScrollRef.current?.scrollLeft ?? 0) - overlayResize.scrollLeft
    const seconds = (viewportPxToOwnPx(clientX - overlayResize.x) + scrolled) / pxPerSecond
    const minDuration = 0.1
    const threshold = 10 / pxPerSecond
    const targets = snap ? snapTargets([overlayResize.id]) : []
    const end = overlayResize.start + overlayResize.duration
    if (overlayResize.edge === 'left') {
      const previousEnd = others
        .filter((other) => other.start + other.duration <= overlayResize.start + 1e-6)
        .reduce((minimum, other) => Math.max(minimum, other.start + other.duration), 0)
      let start = Math.max(
        previousEnd,
        0,
        Math.min(end - minDuration, overlayResize.start + seconds),
      )
      let guide: number | null = null
      const caught = nearestSnap(start, targets, threshold)
      if (caught !== null && caught >= previousEnd - 1e-6 && caught <= end - minDuration + 1e-6) {
        start = caught
        guide = caught
      }
      setSnapGuide(guide)
      setDoc(updateOverlay(current, overlayResize.id, { start, duration: end - start }))
    } else {
      const nextStart = others
        .filter((other) => other.start >= overlayResize.start + overlayResize.duration - 1e-6)
        .reduce((maximum, other) => Math.min(maximum, other.start), Number.POSITIVE_INFINITY)
      let nextEnd = Math.min(
        nextStart,
        Math.max(overlayResize.start + minDuration, end + seconds),
      )
      let guide: number | null = null
      const caught = nearestSnap(nextEnd, targets, threshold)
      if (
        caught !== null &&
        caught <= nextStart + 1e-6 &&
        caught >= overlayResize.start + minDuration - 1e-6
      ) {
        nextEnd = caught
        guide = caught
      }
      setSnapGuide(guide)
      setDoc(updateOverlay(current, overlayResize.id, { duration: nextEnd - overlayResize.start }))
    }
  }

  const endOverlayResize = () => {
    if (!overlayResize) return
    setOverlayResize(null)
    setSnapGuide(null)
    commitGesture(docRef.current)
  }

  /** Escape during any timeline gesture: drop the live preview and restore the document. */
  const cancelActiveGesture = React.useCallback(() => {
    if (!drag && !overlayDrag && !overlayResize) return
    dragCompanions.current = []
    overlayDragCompanions.current = []
    setDrag(null)
    setOverlayDrag(null)
    setOverlayResize(null)
    setSnapGuide(null)
    const before = gestureStart.current
    gestureStart.current = null
    if (before) setDoc(before)
  }, [drag, overlayDrag, overlayResize])

  const onOverlayPointerMove = (event: React.PointerEvent) => {
    if (overlayResize) {
      pointerX.current = event.clientX
      applyOverlayResizeAt(event.clientX)
      return
    }
    onOverlayDrag(event)
  }

  const endOverlayGesture = () => {
    if (overlayResize) endOverlayResize()
    else endOverlayDrag()
  }

  /** Clicking an empty part of an overlay lane moves the playhead there. */
  const seekOverlayLane = (event: React.PointerEvent) => {
    if (event.target !== event.currentTarget) return
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    setPlaying(false)
    seekPlayhead(Math.max(0, (event.clientX - rect.left) / pxPerSecond))
    setSelectedOverlay(null)
    clearClipSelection()
  }

  /**
   * Marquee selection: press an empty part of the timeline and drag a box. A press that never
   * moves is the ordinary seek; a real box selects every clip it touches (Shift/Ctrl/Cmd adds).
   * Like the reference, the box is measured in the timeline's own coordinates, so scrolling or
   * zoom does not move the selection out from under the pointer.
   */
  const [marquee, setMarquee] = React.useState<{
    startX: number
    startY: number
    currentX: number
    currentY: number
    additive: boolean
  } | null>(null)
  const marqueeRef = React.useRef<typeof marquee>(null)
  /** The clip menu: right-clicking a clip offers the edits the toolbar already has. */
  const [clipMenu, setClipMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  /** The overlay menu: the same idea for subtitles and graphics. */
  const [overlayMenu, setOverlayMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  /** The marker menu: rename or delete a marker without a browser prompt. */
  const [markerMenu, setMarkerMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const markerDrag = React.useRef<{ id: string; x: number; start: number } | null>(null)

  const openClipMenu = (event: React.MouseEvent, clip: EditClip) => {
    event.preventDefault()
    event.stopPropagation()
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    selectClips(additive ? [...selectedIds, clip.id] : [clip.id])
    setSelectedOverlay(null)
    setOverlayMenu(null)
    setClipMenu({
      id: clip.id,
      x: Math.min(event.clientX, window.innerWidth - 190),
      y: Math.min(event.clientY, window.innerHeight - 210),
    })
  }

  const openOverlayMenu = (event: React.MouseEvent, overlay: EditOverlay) => {
    event.preventDefault()
    event.stopPropagation()
    setSelectedOverlay(overlay.id)
    clearClipSelection()
    setClipMenu(null)
    setTab(
      overlay.kind === 'media' || overlay.kind === 'motion' || overlay.kind === 'shape'
        ? 'graphics'
        : 'text',
    )
    setOverlayMenu({
      id: overlay.id,
      x: Math.min(event.clientX, window.innerWidth - 190),
      y: Math.min(event.clientY, window.innerHeight - 120),
    })
  }

  const beginMarquee = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement | null
    if (target?.closest('[data-clip],[data-overlay],[data-playhead],[data-timeline-ruler]')) return
    const element = event.currentTarget
    const box = element.getBoundingClientRect()
    const next = {
      startX: event.clientX - box.left,
      startY: event.clientY - box.top,
      currentX: event.clientX - box.left,
      currentY: event.clientY - box.top,
      additive: event.shiftKey || event.metaKey || event.ctrlKey,
    }
    marqueeRef.current = next
    setMarquee(next)
    element.setPointerCapture(event.pointerId)
    const move = (pointer: PointerEvent) => {
      const current = marqueeRef.current
      if (!current) return
      const updated = {
        ...current,
        currentX: pointer.clientX - box.left,
        currentY: pointer.clientY - box.top,
      }
      marqueeRef.current = updated
      setMarquee(updated)
    }
    const end = (pointer: PointerEvent | null) => {
      const current = marqueeRef.current
      marqueeRef.current = null
      setMarquee(null)
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', up)
      element.removeEventListener('pointercancel', cancel)
      if (!current || !pointer) return
      const dragged =
        Math.abs(current.currentX - current.startX) > 3 || Math.abs(current.currentY - current.startY) > 3
      if (!dragged) return
      const left = Math.min(current.startX, current.currentX)
      const right = Math.max(current.startX, current.currentX)
      const top = Math.min(current.startY, current.currentY)
      const bottom = Math.max(current.startY, current.currentY)
      const boxNow = element.getBoundingClientRect()
      const hitsIn = (selector: string) =>
        Array.from(element.querySelectorAll<HTMLElement>(selector))
          .filter((node) => {
            const rect = node.getBoundingClientRect()
            const local = {
              left: rect.left - boxNow.left,
              right: rect.right - boxNow.left,
              top: rect.top - boxNow.top,
              bottom: rect.bottom - boxNow.top,
            }
            return local.left < right && local.right > left && local.top < bottom && local.bottom > top
          })
      const clipHits = hitsIn('[data-clip]')
        .map((node) => node.dataset.clip)
        .filter((id): id is string => !!id)
      const overlayHits = hitsIn('[data-overlay]')
        .map((node) => node.dataset.overlay)
        .filter((id): id is string => !!id)
      selectClips(current.additive ? [...selectedIds, ...clipHits] : clipHits)
      setSelectedOverlays((previous) => {
        const next = current.additive ? [...previous, ...overlayHits] : overlayHits
        return Array.from(new Set(next))
      })
    }
    const up = (pointer: PointerEvent) => end(pointer)
    const cancel = () => end(null)
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', up)
    element.addEventListener('pointercancel', cancel)
  }

  const split = React.useCallback(() => {
    const doc = docRef.current
    if (!doc) return
    const wanted = selectedIds.length > 0 ? selectedIds : current?.clip.id ? [current.clip.id] : []
    if (wanted.length === 0) return
    const ids = wanted.filter((id) => !clipLocked(doc, id))
    if (ids.length === 0) {
      toast.error(t('edit.trackLocked'))
      return
    }
    let next = doc
    for (const id of ids) next = splitClip(next, id, playhead)
    if (next !== doc) commit(next)
  }, [commit, current?.clip.id, playhead, selectedIds, t])

  const removeSelected = React.useCallback(() => {
    const current = docRef.current
    const wanted = selectedIds.length > 0 ? selectedIds : selected ? [selected] : []
    const wantedOverlays = selectedOverlays
    if (!current || (wanted.length === 0 && wantedOverlays.length === 0)) return
    const ids = wanted.filter((id) => !clipLocked(current, id))
    const overlayIds = wantedOverlays.filter((id) => !overlayLocked(current, id))
    if (ids.length === 0 && overlayIds.length === 0) {
      toast.error(t('edit.trackLocked'))
      return
    }
    let next = current
    for (const id of ids) next = removeClip(next, id)
    for (const id of overlayIds) next = removeOverlay(next, id)
    commit(next)
    if (ids.length > 0) clearClipSelection()
    if (overlayIds.length > 0) {
      setSelectedOverlays((previous) => previous.filter((id) => !overlayIds.includes(id)))
    }
  }, [clearClipSelection, commit, selected, selectedIds, selectedOverlays, t])

  const saveNow = React.useCallback(() => {
    const current = docRef.current
    if (!current) return
    if (timer.current) clearTimeout(timer.current)
    void write(current)
  }, [write])

  const copySelection = React.useCallback(
    (mode: 'copy' | 'cut') => {
      const current = docRef.current
      if (!current) return
      const ids = selectedIds.length > 0 ? selectedIds : selected ? [selected] : []
      const entries: ClipboardEntry[] = []
      for (const track of current.tracks) {
        for (const clip of track.clips) {
          if (ids.includes(clip.id)) {
            entries.push({
              kind: 'clip',
              trackId: track.id,
              clip: { ...clip },
              masks: masksForClip(current, clip.id).map((mask) => JSON.parse(JSON.stringify(mask)) as EditMask),
            })
          }
        }
      }
      for (const overlayId of selectedOverlays) {
        const overlay = itemsOf(current).find((item) => item.id === overlayId)
        const track = overlay ? trackOfItem(current, overlay.id) : undefined
        if (overlay) {
          entries.push({ kind: 'overlay', trackId: track?.id ?? '', overlay: cloneOverlay(overlay) })
        }
      }
      if (entries.length === 0) return
      if (mode !== 'cut') {
        clipboard.current = entries
        return
      }
      const removable = entries.filter((entry) =>
        entry.kind === 'clip'
          ? !clipLocked(current, entry.clip.id)
          : !overlayLocked(current, entry.overlay.id),
      )
      if (removable.length === 0) {
        toast.error(t('edit.trackLocked'))
        return
      }
      clipboard.current = removable
      let next = current
      let cutClip = false
      let cutOverlay = false
      for (const entry of removable) {
        if (entry.kind === 'clip') {
          next = removeClip(next, entry.clip.id)
          cutClip = true
        } else {
          next = removeOverlay(next, entry.overlay.id)
          cutOverlay = true
        }
      }
      commit(next)
      if (cutClip) clearClipSelection()
      if (cutOverlay) {
        setSelectedOverlays((previous) =>
          previous.filter((id) => itemsOf(next).some((item) => item.id === id)),
        )
      }
    },
    [clearClipSelection, commit, selected, selectedIds, selectedOverlays, t],
  )

  const pasteClipboard = React.useCallback(() => {
    const current = docRef.current
    if (!current || clipboard.current.length === 0) return
    const anchor = Math.min(
      ...clipboard.current.map((entry) =>
        entry.kind === 'clip' ? entry.clip.start : entry.overlay.start,
      ),
    )
    const offset = playhead - anchor
    let next = current
    const createdClips: string[] = []
    const createdOverlays: string[] = []
    for (const entry of clipboard.current) {
      if (entry.kind === 'clip') {
        const originalKind = current.tracks.find((track) => track.id === entry.trackId)?.kind
        const kind =
          originalKind === 'audio' || originalKind === 'video'
            ? originalKind
            : AUDIO.test(entry.clip.src)
              ? 'audio'
              : 'video'
        const track =
          next.tracks.find((candidate) => candidate.id === entry.trackId && !candidate.locked) ??
          next.tracks.find((candidate) => candidate.kind === kind && !candidate.locked)
        if (!track) continue
        const pasted: EditClip = {
          ...entry.clip,
          id: newClipId(),
          start: nearestFreeClipStart(
            next,
            track.id,
            new Set(),
            Math.max(0, entry.clip.start + offset),
            entry.clip.duration,
          ),
        }
        createdClips.push(pasted.id)
        next = {
          ...next,
          tracks: next.tracks.map((candidate) =>
            candidate.id === track.id ? { ...candidate, clips: [...candidate.clips, pasted] } : candidate,
          ),
          ...(entry.masks.length
            ? {
                masks: [
                  ...masksOf(next),
                  ...entry.masks.map((mask) => ({
                    ...(JSON.parse(JSON.stringify(mask)) as EditMask),
                    id: newMaskId(),
                    clipId: pasted.id,
                  })),
                ],
              }
            : {}),
        }
      } else {
        const originalKind = current.tracks.find((track) => track.id === entry.trackId)?.kind
        const fits = (track: EditTrack) => !track.locked && itemFitsTrack(entry.overlay, track.kind)
        const track =
          next.tracks.find((candidate) => candidate.id === entry.trackId && fits(candidate)) ??
          next.tracks.find((candidate) => candidate.kind === originalKind && fits(candidate)) ??
          next.tracks.find(fits)
        if (!track) continue
        const id = newOverlayId()
        const pasted: EditOverlay = {
          ...cloneOverlay(entry.overlay),
          id,
          start: Math.max(0, entry.overlay.start + offset),
        }
        next = addOverlay(next, { ...pasted, trackId: track.id })
        const added = itemsOf(next).find((item) => item.id === id)
        if (added) {
          const free = nearestFreeOverlayStart(next, added, added.start)
          if (free !== added.start) next = updateOverlay(next, id, { start: free })
        }
        createdOverlays.push(id)
      }
    }
    if (next === current) {
      toast.error(t('edit.trackLocked'))
      return
    }
    commit(next)
    if (createdClips.length > 0) {
      selectClips(createdClips)
      setSelectedOverlays([])
    }
    if (createdOverlays.length > 0) {
      setSelectedOverlays(createdOverlays)
      if (createdClips.length === 0) clearClipSelection()
      const last = createdOverlays[createdOverlays.length - 1]!
      const overlay = itemsOf(next).find((item) => item.id === last)
      if (overlay) {
        setTab(
          overlay.kind === 'media' || overlay.kind === 'motion' || overlay.kind === 'shape'
            ? 'graphics'
            : 'text',
        )
      }
    }
  }, [clearClipSelection, commit, playhead, selectClips, t])

  const trimToPlayhead = React.useCallback(
    (edge: 'head' | 'tail') => {
      const current = docRef.current
      const wanted = selectedIds.length > 0 ? selectedIds : selected ? [selected] : []
      if (!current || wanted.length === 0) return
      const ids = wanted.filter((id) => !clipLocked(current, id))
      if (ids.length === 0) {
        toast.error(t('edit.trackLocked'))
        return
      }
      let next = current
      let changed = false
      for (const id of ids) {
        const clip = findClip(next, id)
        if (!clip) continue
        const end = clip.start + clip.duration
        if (playhead <= clip.start + 0.001 || playhead >= end - 0.001) continue
        next = trimEdges(
          next,
          id,
          edge === 'head' ? { head: playhead - clip.start } : { tail: end - playhead },
        )
        changed = true
      }
      if (changed) commit(next)
    },
    [commit, playhead, selected, selectedIds, t],
  )

  const selectAllClips = React.useCallback(() => {
    const current = docRef.current
    if (!current) return
    selectClips(clipsOf(current).map((clip) => clip.id))
    setSelectedOverlays(itemsOf(current).map((overlay) => overlay.id))
  }, [selectClips])

  const fitTimeline = React.useCallback(() => {
    const current = docRef.current
    const total = current ? durationOf(current) : 0
    const width = surfaceRef.current?.clientWidth ?? 0
    if (!current || total <= 0 || width < 80) return
    // `zoomTo` clamps to the slider's range; the visible width is the timeline minus headers.
    zoomTo((width - 140) / total)
  }, [zoomTo])

  /** `runExport` is declared below, so the key handler reaches it through a ref. */
  const runExportRef = React.useRef<((audioOnly: boolean) => void) | null>(null)
  /** The surface element exists only once the cut has loaded; keys attach after that. */
  const docReady = doc !== null

  React.useEffect(() => {
    if (!active || !docReady) return
    const onKey = (event: KeyboardEvent) => {
      // A cut stays mounted behind another tab (its undo history is worth more than a remount),
      // so a hidden surface must not answer for the window — not Space, not S, not Ctrl+Z.
      if (!active) return
      const target = event.target instanceof Element ? (event.target as HTMLElement) : null
      // Only text-entry controls own the keyboard. `tagName` is not enough on its own: the
      // assistant's composer is a contentEditable div (RichTextInput), not a textarea. Toolbar
      // buttons keep focus after a click, and in a standard NLE Space still plays and S still
      // splits — an editor is not frozen because a button was pressed.
      const ownsKeys = !!target && (
        target.isContentEditable
        || /INPUT|TEXTAREA|SELECT/.test(target.tagName)
      )
      if (ownsKeys) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (drag || overlayDrag || overlayResize) {
          cancelActiveGesture()
          return
        }
        if (clipMenu || overlayMenu || markerMenu) {
          setClipMenu(null)
          setOverlayMenu(null)
          setMarkerMenu(null)
          return
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false)
          return
        }
        if (selectedOverlays.length > 0) {
          setSelectedOverlays([])
          return
        }
        clearClipSelection()
        return
      }
      const mod = event.metaKey || event.ctrlKey
      // Chords first: a document command must never be mistaken for a tool letter.
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault()
        saveNow()
        return
      }
      if (mod && event.key.toLowerCase() === 'e') {
        event.preventDefault()
        runExportRef.current?.(false)
        return
      }
      if (mod && event.key === '0') {
        event.preventDefault()
        fitTimeline()
        return
      }
      if (mod && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        selectAllClips()
        return
      }
      if (mod && event.key.toLowerCase() === 'c') {
        event.preventDefault()
        copySelection('copy')
        return
      }
      if (mod && event.key.toLowerCase() === 'x') {
        event.preventDefault()
        copySelection('cut')
        return
      }
      if (mod && event.key.toLowerCase() === 'v') {
        event.preventDefault()
        pasteClipboard()
        return
      }
      if (!mod && event.key === '?') {
        event.preventDefault()
        setShortcutsOpen(true)
        return
      }
      if (!mod && event.key.toLowerCase() === 't') {
        event.preventDefault()
        addTextOverlay('title')
        return
      }
      if (!mod && (event.key.toLowerCase() === 'q' || event.key.toLowerCase() === 'w')) {
        event.preventDefault()
        trimToPlayhead(event.key.toLowerCase() === 'q' ? 'head' : 'tail')
        return
      }
      // In / out points bound the export. Shift clears the side, and setting one past the other
      // drops the conflicting bound so the range is always valid.
      if (!mod && (event.key.toLowerCase() === 'i' || event.key.toLowerCase() === 'o')) {
        event.preventDefault()
        setPlaying(false)
        const at = Math.max(0, playheadRef.current)
        if (event.key.toLowerCase() === 'i') {
          if (event.shiftKey) {
            setInPoint(null)
            return
          }
          setInPoint(at)
          setOutPoint((current) => (current !== null && current <= at ? null : current))
        } else {
          if (event.shiftKey) {
            setOutPoint(null)
            return
          }
          setOutPoint(at)
          setInPoint((current) => (current !== null && current >= at ? null : current))
        }
        return
      }
      // M drops a named point at the playhead; Shift+M removes the nearest one.
      if (!mod && event.key.toLowerCase() === 'm') {
        event.preventDefault()
        const current = docRef.current
        if (!current) return
        const at = playheadRef.current
        if (event.shiftKey) {
          let nearest: { id: string; distance: number } | null = null
          for (const marker of markersOf(current)) {
            const distance = Math.abs(marker.time - at)
            if (distance <= 0.15 && (!nearest || distance < nearest.distance)) {
              nearest = { id: marker.id, distance }
            }
          }
          if (nearest) commit(removeMarker(current, nearest.id))
          return
        }
        commit(addMarker(current, { time: at }))
        return
      }
      if (event.key === ' ') {
        event.preventDefault()
        setPlaying((value) => !value)
        return
      }
      // Alt + arrows nudge the selection by frame (Shift: one second) instead of moving the playhead.
      if (event.altKey && !mod && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        event.preventDefault()
        const current = docRef.current
        if (!current) return
        const direction = event.key === 'ArrowRight' ? 1 : -1
        const step = (event.shiftKey ? 1 : 1 / fps) * direction
        let next = current
        let changed = false
        for (const id of selectedIds) {
          if (clipLocked(next, id)) continue
          const clip = clipsOf(next).find((candidate) => candidate.id === id)
          if (!clip) continue
          const start = Math.max(0, clip.start + step)
          if (start === clip.start) continue
          next = moveClip(next, id, start)
          changed = true
        }
        for (const overlayId of selectedOverlays) {
          if (overlayLocked(next, overlayId)) continue
          const overlay = itemsOf(next).find((item) => item.id === overlayId)
          if (!overlay) continue
          const start = Math.max(0, overlay.start + step)
          if (start !== overlay.start) {
            next = updateOverlay(next, overlay.id, { start })
            changed = true
          }
        }
        if (changed) commit(next)
        return
      }
      // With an overlay on screen at the playhead the arrows move it on the frame — 1 px, or
      // 10 px with Shift; otherwise they keep stepping the playhead.
      if (
        !event.altKey &&
        selectedOverlays.length > 0 &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown')
      ) {
        const current = docRef.current
        if (current) {
          const at = playheadRef.current
          const visible = selectedOverlays
            .map((id) => itemsOf(current).find((item) => item.id === id))
            .filter(
              (item): item is EditOverlay =>
                !!item && at >= item.start && at < item.start + item.duration,
            )
          if (visible.length > 0) {
            event.preventDefault()
            const pixels = event.shiftKey ? 10 : 1
            const dx =
              (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0) *
              (pixels / current.settings.width)
            const dy =
              (event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0) *
              (pixels / current.settings.height)
            let next = current
            let changed = false
            for (const overlay of visible) {
              if (overlayLocked(next, overlay.id)) continue
              const box = resolveOverlayBox(overlay)
              const moved = {
                ...box,
                x: Math.min(Math.max(0, 1 - box.w), Math.max(0, box.x + dx)),
                y: Math.min(Math.max(0, 1 - box.h), Math.max(0, box.y + dy)),
              }
              if (moved.x === box.x && moved.y === box.y) continue
              next = updateOverlay(next, overlay.id, { box: moved })
              changed = true
            }
            if (changed) commit(next)
            return
          }
        }
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        setPlaying(false)
        const frames = event.shiftKey ? fps : 1
        const step = ((event.key === 'ArrowRight' ? 1 : -1) * frames) / fps
        seekPlayhead((previous) => Math.max(0, Math.min(durationOf(docRef.current ?? emptyDocument('x')), previous + step)))
        return
      }
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        setPlaying(false)
        const step = event.key === 'ArrowUp' ? -5 : 5
        seekPlayhead((previous) =>
          Math.max(0, Math.min(durationOf(docRef.current ?? emptyDocument('x')), previous + step)),
        )
        return
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault()
        setPlaying(false)
        seekPlayhead(event.key === 'Home' ? 0 : durationOf(docRef.current ?? emptyDocument('x')))
        return
      }
      if (event.key === '[' || event.key === ']') {
        event.preventDefault()
        setPlaying(false)
        const edges = clipsOf(docRef.current ?? emptyDocument('x'))
          .flatMap((clip) => [clip.start, clip.start + clip.duration])
          .sort((a, b) => a - b)
        const at = playheadRef.current
        const target =
          event.key === '['
            ? [...edges].reverse().find((edge) => edge < at - 1e-3)
            : edges.find((edge) => edge > at + 1e-3)
        if (target !== undefined) seekPlayhead(target)
        return
      }
      if (event.key === '+' || event.key === '=' || event.key === '-' || event.key === '_') {
        event.preventDefault()
        const inwards = event.key === '+' || event.key === '='
        zoomTo(pxPerSecond * (inwards ? 1.25 : 0.8))
        return
      }
      if (event.key.toLowerCase() === 'n' && !mod) {
        event.preventDefault()
        setSnap((value) => !value)
        return
      }
      if (event.key.toLowerCase() === 's' && !mod) {
        event.preventDefault()
        split()
        return
      }
      if (mod && event.key.toLowerCase() === 'd' && (selectedIds.length > 0 || selectedOverlays.length > 0)) {
        event.preventDefault()
        const current = docRef.current
        if (!current) return
        let next = current
        const created: string[] = []
        for (const id of selectedIds) {
          if (clipLocked(next, id)) continue
          const before = new Set(clipsOf(next).map((clip) => clip.id))
          next = duplicateClipSafe(next, id)
          for (const clip of clipsOf(next)) {
            if (!before.has(clip.id)) created.push(clip.id)
          }
        }
        const duplicatedOverlays: string[] = []
        for (const overlayId of selectedOverlays) {
          if (overlayLocked(next, overlayId)) continue
          const result = duplicateOverlaySafe(next, overlayId)
          if (result.id) {
            next = result.doc
            duplicatedOverlays.push(result.id)
          }
        }
        if (next === current) {
          toast.error(t('edit.trackLocked'))
          return
        }
        commit(next)
        if (created.length > 0) selectClips(created)
        if (duplicatedOverlays.length > 0) {
          setSelectedOverlays(duplicatedOverlays)
          if (created.length === 0) clearClipSelection()
        }
        return
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        (selectedOverlays.length > 0 || selectedIds.length > 0 || selected)
      ) {
        event.preventDefault()
        const current = docRef.current
        if (!current) return
        const wantedClips = selectedIds.length > 0 ? selectedIds : selected ? [selected] : []
        const clipIds = wantedClips.filter((id) => !clipLocked(current, id))
        const overlayIds = selectedOverlays.filter((id) => !overlayLocked(current, id))
        const blocked =
          (wantedClips.length > 0 && clipIds.length === 0 && selectedOverlays.length === 0) ||
          (selectedOverlays.length > 0 && overlayIds.length === 0 && wantedClips.length === 0)
        if (clipIds.length === 0 && overlayIds.length === 0) {
          if (blocked) toast.error(t('edit.trackLocked'))
          return
        }
        let next = current
        for (const id of clipIds) next = event.shiftKey ? rippleDelete(next, id) : removeClip(next, id)
        for (const id of overlayIds) next = removeOverlay(next, id)
        commit(next)
        if (clipIds.length > 0) clearClipSelection()
        if (overlayIds.length > 0) {
          setSelectedOverlays((previous) =>
            previous.filter((id) => !overlayIds.includes(id)),
          )
        }
        return
      }
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      }
    }
    const surface = surfaceRef.current
    if (!surface) return
    surface.addEventListener('keydown', onKey)
    return () => surface.removeEventListener('keydown', onKey)
  }, [active, docReady, addTextOverlay, cancelActiveGesture, clearClipSelection, clipMenu, commit, copySelection, drag, fitTimeline, fps, markerMenu, overlayDrag, overlayMenu, overlayResize, pasteClipboard, pxPerSecond, redo, removeSelected, selectAllClips, selectClips, selected, selectedIds, selectedOverlays, shortcutsOpen, split, saveNow, t, trimToPlayhead, undo, zoomTo])

  /**
   * The surface owns the keys, so it takes focus when this tab becomes active. Nothing is bound on
   * `window`: a key is answered only while focus is inside this editor, and controls keep theirs.
   * The timeline is read asynchronously, and the surface is not in the DOM while `doc` is null, so
   * focus waits for the first load — otherwise Space only starts working after a click gives the
   * surface focus.
   */
  React.useEffect(() => {
    if (!active || !docReady) return
    const surface = surfaceRef.current
    if (!surface) return
    const focused = document.activeElement
    if (focused && surface.contains(focused)) return
    surface.focus({ preventScroll: true })
  }, [active, path, docReady])

  /**
   * Keyboard shortcuts belong to this surface, so a pointer press on a non-text control moves
   * focus back into it. Only fields that need to keep typing focus (inputs, textareas, selects,
   * editors, sliders) are left alone — a clicked button should not swallow Space / S / Delete.
   */
  const focusSurface = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null
    // Floating layers are portals but still bubble through this tree: stealing focus on pointer
    // down dismisses them before the click lands, so leave them alone.
    if (
      target?.closest(
        'input,textarea,select,[contenteditable="true"],[role="slider"],[data-radix-popper-content-wrapper]',
      )
    ) {
      return
    }
    surfaceRef.current?.focus({ preventScroll: true })
  }
  /**
   * Mouse interaction with a slider or checkbox leaves focus on it, where the shortcut handler
   * yields the keyboard. Hand focus back once the click has settled so Space still plays and
   * letters still split; keyboard-only focus (Tab) is untouched.
   */
  const releaseControlFocus = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof HTMLElement ? event.target : null
    const control = target?.closest<HTMLElement>(
      'input[type="range"], input[type="checkbox"], input[type="radio"]',
    )
    if (!control) return
    window.setTimeout(() => {
      if (document.activeElement === control) control.blur()
    }, 0)
  }
  const runExport = React.useCallback(
    async (
      audioOnly: boolean,
      container: 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp' = 'mp4',
      presetIds: string[] = ['project'],
      transparent = false,
    ) => {
    const doc = docRef.current
    if (!doc || (clipsOf(doc).length === 0 && itemsOf(doc).length === 0)) return
    // In/out points export a slice of the cut, with the same renderer: clips crossing the head
    // advance their source window and everything is placed from 0.
    const hasRange = inPoint !== null || outPoint !== null
    const rangeStart = Math.max(0, inPoint ?? 0)
    const rangeEnd = Math.min(outPoint ?? durationOf(doc), durationOf(doc))
    if (hasRange && rangeEnd <= rangeStart) {
      toast.error(t('edit.rangeInvalid'))
      return
    }
    const exported = hasRange ? sliceDocument(doc, rangeStart, rangeEnd) : doc
    if (clipsOf(exported).length === 0 && itemsOf(exported).length === 0) {
      toast.error(t('edit.rangeEmpty'))
      return
    }
    const fontBlocked = fontBlockOf()
    if (fontBlocked) {
      toast.error(t('edit.exportBlockedFonts', { message: fontBlocked }))
      return
    }
    const api = window.electronAPI as unknown as {
      editExport?: (request: {
        clips: Array<{
          path: string
          in: number
          duration: number
          start: number
          kind: 'video' | 'image' | 'audio'
          track: number
          volume?: number
          muted?: boolean
          fadeIn?: number
          fadeOut?: number
          automation?: VolumePoint[]
          transform?: ClipTransform
          opacity?: number
          /** Colour grading; the renderer applies it as the same CSS filter string. */
          effect?: ClipEffect
          /** Tone of the clip's own sound; the renderer builds the same EQ chain. */
          audioEffect?: AudioEffect
          speed?: number
          transition?: { kind: TransitionKind; duration: number }
          /**
           * A hidden video track keeps its sound; the render draws no picture for it. A hidden
           * sound track arrives with `muted: true`.
           */
          hidden?: boolean
        }>
        overlays: EditOverlay[]
        audioOverlays?: EditOverlay[]
        width: number
        height: number
        fps: number
        duration?: number
        videoBitrate?: number
        quality?: 'low' | 'medium' | 'high' | 'very-high'
        loudnessTarget?: number
        outPath: string
        container?: 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp'
        audioOnly?: boolean
        transparent?: boolean
        name?: string
        motionComponents?: Record<string, unknown>
        fontDirectory?: string
      }) => Promise<{ ok: boolean; path?: string; message?: string; cancelled?: boolean }>
    }
    if (!api.editExport) {
      toast.error(t('edit.exportUnavailable'))
      return
    }
    // Make sure every motion component referenced by the exported cut has been read and parsed
    // before the plan captures the sources; the preview host may not have reached a later overlay.
    const motionOverlays = itemsOf(exported).filter((item) => item.kind === 'motion')
    if (motionOverlays.length > 0) {
      await Promise.all(
        motionOverlays.map(async (item) => {
          try {
            await motionOf(item, 0)
          } catch {
            /* missing/broken component: the export paints it as empty */
          }
        }),
      )
    }
    try {
      // One preset is the normal path; several render the same timeline once per delivery spec.
      for (const presetId of presetIds) {
        const preset = findExportPreset(presetId)
        const plan = exportPlanOf(
          exported,
          (src) => absolute(workspaceRoot, src),
          {
            ...(preset?.settings ?? {}),
            ...(exportLoudness !== undefined ? { loudnessTarget: exportLoudness } : {}),
          },
        )
        const suffix = presetIds.length > 1 ? `-${presetId}` : ''
        const name = presetIds.length > 1 ? `${doc.name} · ${preset?.label ?? presetId}` : doc.name
        // The render lands beside the cuts it was made from, in the project's `timelines/exports/`:
        // it belongs to that project's editing work, not to the generation history or the library.
        const outPath = `${timelinesRoot}/exports/${doc.name}-${Date.now().toString(36)}${suffix}.${
          container === 'mp3' ? 'mp3' : audioOnly ? 'm4a' : container
        }`
        beginExportTask({ outPath, name, container, audioOnly })
        // Every task is its own render: queued on the host, tracked here while it runs.
        void api
          .editExport({
            ...plan,
            fontDirectory: `${timelinesRoot}/fonts`,
            ...(Object.keys(motionComponentsRef.current).length > 0
              ? { motionComponents: motionComponentsRef.current }
              : {}),
            outPath,
            container,
            audioOnly,
            ...(transparent ? { transparent: true } : {}),
            name,
          })
          .then((result) => {
            settleExportTask(outPath, result)
            if (result.ok) toast.success(audioOnly ? t('edit.audioExported') : t('edit.exported'))
            else if (!result.cancelled) toast.error(result.message ?? t('edit.exportFailed'))
          })
          .catch((error) => {
            const message = error instanceof Error ? error.message : String(error)
            settleExportTask(outPath, { ok: false, message })
            toast.error(message)
          })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
    },
    [timelinesRoot, workspaceRoot, t, inPoint, outPoint, exportLoudness, beginExportTask, settleExportTask, motionOf, fontBlockOf],
  )

  /**
   * Export in this tab: the person's browser encodes the cut and writes it to their own disk.
   *
   * Independent from the hub's export queue and the workspace — only `/api/media` is read, and the
   * film never goes back to the server. Web UI only.
   */
  const runBrowserExport = React.useCallback(async () => {
    const doc = docRef.current
    if (!doc || (clipsOf(doc).length === 0 && itemsOf(doc).length === 0)) return
    const hasRange = inPoint !== null || outPoint !== null
    const rangeStart = Math.max(0, inPoint ?? 0)
    const rangeEnd = Math.min(outPoint ?? durationOf(doc), durationOf(doc))
    if (hasRange && rangeEnd <= rangeStart) {
      toast.error(t('edit.rangeInvalid'))
      return
    }
    const exported = hasRange ? sliceDocument(doc, rangeStart, rangeEnd) : doc
    if (clipsOf(exported).length === 0 && itemsOf(exported).length === 0) {
      toast.error(t('edit.rangeEmpty'))
      return
    }
    const fontBlocked = fontBlockOf()
    if (fontBlocked) {
      toast.error(t('edit.exportBlockedFonts', { message: fontBlocked }))
      return
    }
    const plan = exportPlanOf(
      exported,
      (src) => absolute(workspaceRoot, src),
      {
        ...(findExportPreset('project')?.settings ?? {}),
        ...(exportLoudness !== undefined ? { loudnessTarget: exportLoudness } : {}),
      },
    )
    // WebCodecs needs a secure context; a cut with sound also needs the audio decoders/encoders,
    // or the mix would silently come out silent.
    const hasSound =
      plan.clips.some((clip) => clip.kind !== 'image' && !clip.muted && (clip.volume ?? 1) > 0) ||
      plan.overlays.some(
        (overlay) =>
          overlay.kind === 'media' &&
          !!overlay.src &&
          !/\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(overlay.src) &&
          overlay.muted === false &&
          (overlay.volume ?? 1) > 0,
      )
    if (
      typeof VideoEncoder === 'undefined' ||
      typeof VideoDecoder === 'undefined' ||
      (hasSound && (typeof AudioDecoder === 'undefined' || typeof AudioEncoder === 'undefined'))
    ) {
      toast.error(t('edit.exportUnavailable'))
      return
    }
    // The save picker has to be called straight from the click, before anything is awaited.
    let target: BrowserExportTarget | null = null
    try {
      target = await chooseBrowserExportTarget(doc.name, 'mp4')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
      return
    }
    if (!target) return
    const controller = new AbortController()
    const task = beginLocalExportTask({
      name: target.fileName,
      container: 'mp4',
      audioOnly: false,
      onCancel: () => controller.abort(),
    })
    try {
      // Make sure every motion component referenced by the exported cut has been read and parsed
      // before the plan captures the sources; the preview host may not have reached a later overlay.
      const motionOverlays = itemsOf(exported).filter((item) => item.kind === 'motion')
      if (motionOverlays.length > 0) {
        await Promise.all(
          motionOverlays.map(async (item) => {
            try {
              await motionOf(item, 0)
            } catch {
              /* missing/broken component: the export paints it as empty */
            }
          }),
        )
      }
      const components = motionComponentsRef.current
      // Loaded only when needed: MediaBunny and the encoder core stay out of the editor bundle.
      const { renderBrowserExport } = await import('./browser-export')
      const result = await renderBrowserExport(
        target,
        {
          ...plan,
          container: 'mp4',
          audioOnly: false,
          fontDirectory: `${timelinesRoot}/fonts`,
          ...(Object.keys(components).length > 0 ? { motionComponents: components } : {}),
        },
        {
          signal: controller.signal,
          onProgress: (ratio) => task.progress(ratio),
        },
      )
      task.finish(result)
      if (result.ok) toast.success(t('edit.exported'))
      else if (!result.cancelled) toast.error(result.message ?? t('edit.exportFailed'))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      task.finish({ ok: false, message })
      toast.error(message)
    }
  }, [workspaceRoot, timelinesRoot, t, inPoint, outPoint, exportLoudness, motionOf, beginLocalExportTask, fontBlockOf])

  // The key handler is declared above this callback, so it reaches the exporter through a ref.
  runExportRef.current = runExport

  if (sourceError) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border/60 px-3">
          <Film className="h-4 w-4 text-muted-foreground" />
          <span className="min-w-0 truncate text-[14px] font-medium">{cutNameOf(path)}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <AlertTriangle className="h-6 w-6 text-destructive" />
          <p className="text-sm font-medium text-foreground">{t('edit.timelineBrokenTitle')}</p>
          <pre className="max-h-64 max-w-[720px] overflow-auto whitespace-pre-wrap rounded border border-border/60 bg-foreground/[0.03] p-3 text-left text-[12px] leading-relaxed text-muted-foreground">
            {sourceError}
          </pre>
          <p className="text-[12px] text-muted-foreground">{t('edit.timelineBrokenHint')}</p>
        </div>
      </div>
    )
  }

  if (!doc) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    )
  }

  const tracks: EditTrack[] = doc.tracks
  // Drawn the way the preview paints the stack: overlays top-most first, then the picture with
  // the highest video layer on top, and sound underneath.
  const overlayTracks = tracks.filter((track) => isItemTrackKind(track.kind))
  const clipTracks = [
    ...tracks.filter((track) => track.kind === 'video').reverse(),
    ...tracks.filter((track) => track.kind === 'audio'),
  ]
  const markers = markersOf(doc)
  const textOverlays = itemsOf(doc).filter(
    (overlay) => overlay.kind === 'caption' || overlay.kind === 'text',
  )
  const graphicOverlays = itemsOf(doc).filter(
    (overlay) => overlay.kind === 'media' || overlay.kind === 'motion' || overlay.kind === 'shape',
  )
  const textSelected =
    itemsOf(doc).find(
      (overlay) =>
        overlay.id === selectedOverlay && (overlay.kind === 'caption' || overlay.kind === 'text'),
    ) ?? null
  const graphicSelected =
    itemsOf(doc).find(
      (overlay) =>
        overlay.id === selectedOverlay &&
        (overlay.kind === 'media' || overlay.kind === 'motion' || overlay.kind === 'shape'),
    ) ?? null
  const textSelectedLocked = textSelected ? overlayLocked(doc, textSelected.id) : false
  const graphicSelectedLocked = graphicSelected ? overlayLocked(doc, graphicSelected.id) : false
  const mediaSelected = graphicSelected
  const shown = assets.filter((src) => !query || src.toLowerCase().includes(query.toLowerCase()))
  /** The committed shape, shown on the top-bar button. */
  const aspectId = aspectIdOf(doc.settings.width, doc.settings.height)
  /** The shape the settings panel's draft currently reads as. */
  const draftAspectId = aspectIdOf(Number(canvasDraft.width), Number(canvasDraft.height))
  const draftWidth = Math.round(Number(canvasDraft.width))
  const draftHeight = Math.round(Number(canvasDraft.height))
  const draftFrameRate = Number(canvasDraft.frameRate)
  const canvasDraftValid =
    Number.isFinite(draftWidth) &&
    draftWidth >= 16 &&
    Number.isFinite(draftHeight) &&
    draftHeight >= 16 &&
    Number.isFinite(draftFrameRate) &&
    draftFrameRate >= MIN_FPS &&
    draftFrameRate <= MAX_FPS

  /** Pick a shape for the panel's draft; Apply is what resizes the cut. */
  const selectAspect = (id: string) => {
    const entry = ASPECTS.find((item) => item.id === id)
    if (!entry) return
    setCanvasDraft((previous) => {
      const typedWidth = Math.round(Number(previous.width))
      const typedHeight = Math.round(Number(previous.height))
      // A cleared or out-of-range field falls back to the committed frame rather than doing nothing.
      const usable = (value: number) => Number.isFinite(value) && value >= 16
      const committed = docRef.current?.settings
      const width = usable(typedWidth) ? typedWidth : (committed?.width ?? 1920)
      const height = usable(typedHeight) ? typedHeight : (committed?.height ?? 1080)
      const size = aspectSize(entry, { width, height })
      return { ...previous, width: String(size.width), height: String(size.height) }
    })
  }

  /** Rename the cut — the same field `timeline_tool rename` writes. */
  const commitName = () => {
    const current = docRef.current
    if (!current) return
    const name = nameDraft.trim()
    if (!name || name === current.name) {
      setNameDraft(current.name)
      return
    }
    commit(renameDocument(current, name))
  }

  /** Canvas settings, with the agent's `set_settings` semantics: rescale is the default. */
  const applyCanvas = (): boolean => {
    const current = docRef.current
    if (!current) return false
    if (!canvasDraftValid) return false
    // Encoders prefer even dimensions; the draft fields round to them on commit.
    const width = even(draftWidth)
    const height = even(draftHeight)
    const frameRate = draftFrameRate
    const fadeIn = Math.max(0, Number(canvasDraft.fadeIn) || 0)
    const fadeOut = Math.max(0, Number(canvasDraft.fadeOut) || 0)
    const next = {
      width: String(width),
      height: String(height),
      frameRate: String(frameRate),
      fadeIn: String(fadeIn),
      fadeOut: String(fadeOut),
    }
    const currentFadeIn = current.settings.masterFade?.fadeIn ?? 0
    const currentFadeOut = current.settings.masterFade?.fadeOut ?? 0
    // An unchanged draft is not an edit: no undo step, no revision bump, no file write.
    if (
      width === current.settings.width &&
      height === current.settings.height &&
      frameRate === current.settings.frameRate &&
      fadeIn === currentFadeIn &&
      fadeOut === currentFadeOut
    ) {
      setCanvasDraft((previous) => ({ ...previous, ...next }))
      return true
    }
    commit(
      resizeComposition(
        current,
        {
          width,
          height,
          frameRate,
          masterFade: { fadeIn, fadeOut },
        },
        { rescale: canvasDraft.rescale },
      ),
    )
    setCanvasDraft((previous) => ({ ...previous, ...next }))
    return true
  }

  /** Apply the panel and close it, from the Apply button or Enter in a field. */
  const submitCanvasSettings = () => {
    if (!applyCanvas()) return
    setCanvasOpen(false)
    setCanvasDialogOpen(false)
  }
  const enterAppliesCanvas = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    submitCanvasSettings()
  }

  /** The clip whose sound is controllable: the selection, or the picture under the playhead. */
  const audioClipId = selected ?? current?.clip.id ?? null
  const audioClip = audioClipId ? clipsOf(doc).find((clip) => clip.id === audioClipId) ?? null : null
  const selectedMotionOverlay =
    selectedOverlay ? itemsOf(doc).find((item) => item.id === selectedOverlay && item.kind === 'motion') ?? null : null
  const selectedMotionManifest = selectedMotionOverlay?.componentId
    ? motionManifests[selectedMotionOverlay.componentId] ?? builtinMotionSource(selectedMotionOverlay.componentId)?.manifest
    : undefined
  const selectedMask = audioClip ? masksForClip(doc, audioClip.id)[0] : undefined
  /** The box as it looks at the playhead — what the sliders edit when the mask is animated. */
  const maskLocal = audioClip
    ? Math.min(audioClip.duration, Math.max(0, playhead - audioClip.start))
    : 0
  const selectedMaskAt = selectedMask ? maskAt(selectedMask, maskLocal) : undefined
  const maskKeyframes = selectedMask?.keyframes ?? []
  const maskKeyframeAt =
    maskKeyframes.find((frame) => Math.abs(frame.time - maskLocal) <= 0.02) ?? null
  const audioOnSoundTrack = audioClip ? trackOfClip(doc, audioClip.id)?.kind === 'audio' : false
  const audioLevel = audioClip ? clipVolume(audioClip) : 0
  const audioLocked = audioClip ? clipLocked(doc, audioClip.id) : false
  const selectionIds = selectedIds.length > 0 ? selectedIds : selected ? [selected] : []
  const canRemoveSelection =
    selectionIds.some((id) => !clipLocked(doc, id)) ||
    selectedOverlays.some((id) => !overlayLocked(doc, id))
  const splitIds = selectedIds.length > 0 ? selectedIds : current?.clip.id ? [current.clip.id] : []
  const canSplitSelection = splitIds.some((id) => !clipLocked(doc, id))

  /** A track can trigger a duck only if it is not the one being ducked and it has sound. */
  const ownTrackId = audioClip ? trackOfClip(doc, audioClip.id)?.id : undefined
  const duckingCandidates = doc.tracks.filter(
    (track) => track.id !== ownTrackId && track.clips.length > 0,
  )
  const duckingSourceId = duckingCandidates.some((track) => track.id === duckingSource)
    ? duckingSource
    : duckingCandidates[0]?.id ?? ''

  /** A transition needs the clip immediately before the selected one on the same track. */
  const selectedTrack = audioClip ? trackOfClip(doc, audioClip.id) : undefined
  const previousClip =
    audioClip && selectedTrack
      ? [...selectedTrack.clips]
          .filter(
            (clip) =>
              clip.id !== audioClip.id &&
              Math.abs(clip.start + clip.duration - audioClip.start) < 1e-6,
          )
          .sort((left, right) => left.start - right.start)[0] ?? null
      : null

  /**
   * The trigger track's level across the ducked clip's own window, 50 ticks a second — the same
   * analysis MiniMax does before it writes keyframes.
   */
  const buildDuckingPeaks = async (
    currentDoc: EditDocument,
    target: EditClip,
    sourceTrackId: string,
  ): Promise<Float32Array | null> => {
    const track = currentDoc.tracks.find((candidate) => candidate.id === sourceTrackId)
    if (!track) return null
    const bucketsPerSecond = 50
    const count = Math.max(1, Math.ceil(target.duration * bucketsPerSecond))
    const values = new Float32Array(count)
    let heard = false
    for (const clip of track.clips) {
      const overlapStart = Math.max(clip.start, target.start)
      const overlapEnd = Math.min(clip.start + clip.duration, target.start + target.duration)
      if (overlapEnd <= overlapStart) continue
      const strip = await loadPeaks(clip.src)
      if (!strip || strip.duration <= 0) continue
      heard = true
      const gain = clipVolume(clip)
      for (let index = 0; index < count; index += 1) {
        const time = target.start + index / bucketsPerSecond
        if (time < overlapStart || time >= overlapEnd) continue
        const at = clip.in + (time - clip.start)
        const bucket = Math.min(
          strip.values.length - 1,
          Math.max(0, Math.floor((at / strip.duration) * strip.values.length)),
        )
        const level = (strip.values[bucket] ?? 0) * gain
        if (level > values[index]!) values[index] = level
      }
    }
    return heard ? values : null
  }

  /** Bake the envelope onto the selected clip. The keyframes are what the preview and export use. */
  const applyDucking = async () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip || !duckingSourceId) return
    setDuckingBusy(true)
    try {
      const peaks = await buildDuckingPeaks(currentDoc, audioClip, duckingSourceId)
      if (!peaks) {
        toast.error(t('edit.duckingNoAudio'))
        return
      }
      const amounts = DUCKING_PRESETS[duckingPreset].settings
      const points = duckingEnvelope({
        peaks,
        bucketSeconds: 1 / 50,
        duration: audioClip.duration,
        settings: amounts,
      })
      if (points.length === 0) {
        toast.error(t('edit.duckingNoSpeech'))
        return
      }
      const latest = docRef.current ?? currentDoc
      commit(
        setClipDucking(latest, audioClip.id, { sourceTrackId: duckingSourceId, ...amounts }, points),
      )
      toast.success(t('edit.duckingApplied'))
    } finally {
      setDuckingBusy(false)
    }
  }

  const clearDucking = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(clearClipDucking(currentDoc, audioClip.id))
  }

  /**
   * Cut on the beat: analyse the selected clip's own sound, then cut every track at those
   * moments. Tempo is estimated on the whole source and the grid is moved into this clip's
   * window, so a music bed under the picture drives the cuts — the same rule `timeline_tool beats`
   * runs, and the same grid the agent's `auto_edit` arranges on. A source with no steady pulse
   * falls back to its onsets rather than refusing to cut.
   */
  const cutOnBeats = async () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    setBeatBusy(true)
    try {
      // Let the busy state paint: the threshold pass is a few hundred milliseconds on a long
      // track and runs on this thread.
      await new Promise((resolve) => setTimeout(resolve, 0))
      const strip = await loadPeaks(audioClip.src)
      if (!strip || strip.duration <= 0) {
        toast.error(t('edit.beatsNoAudio'))
        return
      }
      const mapped = clipBeatsOf(
        audioClip,
        analyzeBeats(strip.rms, { bucketSeconds: strip.bucketSeconds }),
      )
      const times = mapped.beats.length ? mapped.beats.map((beat) => beat.time) : mapped.onsets
      if (times.length === 0) {
        toast.error(t('edit.beatsNone'))
        return
      }
      commit(cutAt(docRef.current ?? currentDoc, times))
      toast.success(t('edit.beatsDone', { count: times.length }))
    } finally {
      setBeatBusy(false)
    }
  }

  /**
   * Fill the picture track from the beat grid — the UI form of `timeline_tool auto_edit`.
   *
   * The sources are the media already in this cut's library, taken in turn; the plan is the same
   * `arrangeOnCutPoints` the agent uses, so the result is ordinary clips the person can drag.
   */
  const arrangeOnBeats = async () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    setBeatBusy(true)
    try {
      await new Promise((resolve) => setTimeout(resolve, 0))
      const strip = await loadPeaks(audioClip.src)
      if (!strip || strip.duration <= 0) {
        toast.error(t('edit.beatsNoAudio'))
        return
      }
      const mapped = clipBeatsOf(
        audioClip,
        analyzeBeats(strip.rms, { bucketSeconds: strip.bucketSeconds }),
      )
      const times =
        arrangeMode === 'downbeats'
          ? mapped.downbeats
          : mapped.beats.length
            ? mapped.beats.map((beat) => beat.time)
            : mapped.onsets
      if (times.length === 0) {
        toast.error(t('edit.beatsNone'))
        return
      }
      const unique = [...new Set(assets.filter((src) => VIDEO.test(src) || IMAGE.test(src)))]
      if (unique.length === 0) {
        toast.error(t('edit.arrangeNoSources'))
        return
      }
      const sources: ArrangeSource[] = []
      for (const src of unique.slice(0, 20)) {
        const known = sourceLengths.current.get(src)
        const duration = known ?? (await probeDuration(urlOf(src) ?? '', IMAGE.test(src)))
        if (duration > 0) sources.push({ src, duration })
      }
      if (sources.length === 0) {
        toast.error(t('edit.arrangeNoSources'))
        return
      }
      const plan = arrangeOnCutPoints({
        cutPoints: times,
        sources,
        totalDuration: durationOf(currentDoc),
        inPoint: 'walk',
      })
      if (plan.clips.length === 0) {
        toast.error(t('edit.arrangeNone'))
        return
      }
      let next = currentDoc
      const track = primaryTrack(currentDoc)
      if (track.locked) {
        toast.error(t('edit.arrangeLocked'))
        return
      }
      for (const clip of track.clips) next = removeClip(next, clip.id)
      for (const clip of plan.clips) {
        next = addClip(next, {
          src: clip.src,
          duration: clip.duration,
          in: clip.in,
          start: clip.start,
          trackId: track.id,
        })
      }
      commit(next)
      toast.success(t('edit.arrangeDone', { count: plan.clips.length }))
    } finally {
      setBeatBusy(false)
    }
  }

  // ── Transform and clip operations (the "adjust" tab) ────────────────────────────────────────
  /** Where the playhead sits inside the selected clip, in clip-local seconds. */
  const clipLocal = audioClip
    ? Math.min(audioClip.duration, Math.max(0, playhead - audioClip.start))
    : 0
  const editVisual = audioClip
    ? clipVisualAt(audioClip, clipLocal)
    : { transform: NEUTRAL_TRANSFORM, opacity: 1 }
  const editTransform = editVisual.transform
  const editOpacity = editVisual.opacity ?? 1
  const clipKeyframes = audioClip?.keyframes ?? []
  // Volume keyframes — the same `automation` list `set_automation` writes and ducking bakes.
  const automationPoints = audioClip?.automation ?? []
  const automationAt =
    automationPoints.find((point) => Math.abs(point.time - clipLocal) <= 0.02) ?? null

  const commitAutomation = (points: VolumePoint[] | undefined) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(setClipAutomation(currentDoc, audioClip.id, points))
  }

  const recordAutomationPoint = () => {
    if (!audioClip) return
    const at = Math.round(clipLocal * 1000) / 1000
    const value = Math.min(1, Math.max(0, audioLevel))
    commitAutomation(
      [...automationPoints.filter((point) => Math.abs(point.time - at) > 1e-4), { time: at, value }].sort(
        (left, right) => left.time - right.time,
      ),
    )
  }

  const removeAutomationPoint = (time: number) => {
    commitAutomation(automationPoints.filter((point) => Math.abs(point.time - time) > 1e-4))
  }

  const setAutomationPointValue = (time: number, value: number) => {
    commitAutomation(
      automationPoints.map((point) =>
        Math.abs(point.time - time) <= 1e-4
          ? { ...point, value: Math.min(1, Math.max(0, value)) }
          : point,
      ),
    )
  }

  /** Slider drag: repaint on every tick, commit once the drag ends. */
  const previewAutomationPointValue = (time: number, value: number) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    setDoc(
      setClipAutomation(
        currentDoc,
        audioClip.id,
        automationPoints.map((point) =>
          Math.abs(point.time - time) <= 1e-4
            ? { ...point, value: Math.min(1, Math.max(0, value)) }
            : point,
        ),
      ),
    )
  }

  /**
   * Write one value into the keyframe at the playhead — creating it when that moment has none.
   * Move the playhead, drag a slider, and the clip remembers what it looked like there.
   */
  const upsertKeyframe = (
    clip: EditClip,
    local: number,
    patch: Partial<ClipTransform> & { opacity?: number },
  ): TransformKeyframe[] => {
    const frames = (clip.keyframes ?? []).slice()
    const at = Math.round(local * 1000) / 1000
    const current = clipVisualAt(clip, at)
    const { opacity, ...transformPatch } = patch
    const nextFrame: TransformKeyframe = {
      time: at,
      transform: { ...current.transform, ...transformPatch },
      ...(opacity !== undefined
        ? { opacity: Math.min(1, Math.max(0, opacity)) }
        : current.opacity !== undefined
          ? { opacity: current.opacity }
          : {}),
    }
    const index = frames.findIndex((frame) => Math.abs(frame.time - at) <= 0.02)
    if (index >= 0) frames[index] = nextFrame
    else frames.push(nextFrame)
    return frames.sort((left, right) => left.time - right.time)
  }

  const updateClipVisual = (patch: Partial<ClipTransform> & { opacity?: number }) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    if (audioClip.keyframes?.length) {
      setDoc(setClipKeyframes(currentDoc, audioClip.id, upsertKeyframe(audioClip, clipLocal, patch)))
      return
    }
    setDoc(setClipTransform(currentDoc, audioClip.id, patch))
  }

  const commitClipVisual = () => {
    const currentDoc = docRef.current
    if (currentDoc) commit(currentDoc)
  }

  const switchTake = (src: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip || src === audioClip.src) return
    commit(setClipTake(currentDoc, audioClip.id, src))
  }

  const addTake = (src: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip || !src) return
    commit(addClipTake(currentDoc, audioClip.id, src))
  }

  const removeTake = (src: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(removeClipTake(currentDoc, audioClip.id, src))
  }

  const clearGeneration = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(setClipGeneration(currentDoc, audioClip.id, null))
  }

  /** Sliders repaint while dragging; the commit (one undo step) is `commitClipVisual`. */
  const updateCrop = (patch: Partial<CropRect>) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    setDoc(setClipCrop(currentDoc, audioClip.id, patch))
  }

  const toggleCrop = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(
      setClipCrop(
        currentDoc,
        audioClip.id,
        audioClip.crop ? null : { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
      ),
    )
  }

  /** A mask is one per clip: adding it again from the panel switches its shape in place. */
  const addMask = (shape: MaskShape) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(setMask(currentDoc, { clipId: audioClip.id, shape }))
  }

  /** Sliders repaint while dragging; `commitMask` is the one undo step. */
  const updateMask = (patch: {
    x?: number
    y?: number
    width?: number
    height?: number
    feather?: number
    expansion?: number
    opacity?: number
    combine?: MaskCombine
    inverted?: boolean
    points?: MaskPoint[]
    shape?: MaskShape
  }) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    const mask = masksForClip(currentDoc, audioClip.id)[0]
    const animated = (mask?.keyframes?.length ?? 0) > 0
    const boxKeys = ['x', 'y', 'width', 'height', 'opacity'] as const
    // Once a mask is animated, moving its box writes a keyframe at the playhead instead of
    // rewriting the whole clip's shape. Feather and expansion stay properties of the mask.
    if (mask && animated && boxKeys.some((key) => patch[key] !== undefined)) {
      const at = Math.min(audioClip.duration, Math.max(0, playheadRef.current - audioClip.start))
      const box = maskAt(mask, at)
      const existing = mask.keyframes!.find((frame) => Math.abs(frame.time - at) < 1e-4)
      const frame: MaskKeyframe = {
        time: at,
        x: patch.x ?? box.x,
        y: patch.y ?? box.y,
        width: patch.width ?? box.width,
        height: patch.height ?? box.height,
        opacity: patch.opacity ?? box.opacity,
        ...(existing?.easing ? { easing: existing.easing } : {}),
      }
      const keyframes = [
        ...mask.keyframes!.filter((item) => Math.abs(item.time - at) >= 1e-4),
        frame,
      ].sort((left, right) => left.time - right.time)
      const { x: _x, y: _y, width: _width, height: _height, opacity: _opacity, ...rest } = patch
      setDoc(setMask(currentDoc, { clipId: audioClip.id, ...rest, keyframes }))
      return
    }
    setDoc(setMask(currentDoc, { clipId: audioClip.id, ...patch }))
  }

  /** Pin the box where it is at the playhead; the next move elsewhere adds the second point. */
  const recordMaskKeyframe = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const mask = masksForClip(currentDoc, audioClip.id)[0]
    if (!mask) return
    const at = Math.min(audioClip.duration, Math.max(0, playheadRef.current - audioClip.start))
    const box = maskAt(mask, at)
    const existing = mask.keyframes?.find((frame) => Math.abs(frame.time - at) < 1e-4)
    const keyframes: MaskKeyframe[] = [
      ...(mask.keyframes ?? []).filter((frame) => Math.abs(frame.time - at) >= 1e-4),
      {
        time: at,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        opacity: box.opacity,
        ...(existing?.easing ? { easing: existing.easing } : {}),
      },
    ].sort((left, right) => left.time - right.time)
    commit(setMask(currentDoc, { clipId: audioClip.id, keyframes }))
  }

  /** Drop the animation and hold the box the playhead currently shows. */
  const clearMaskAnimation = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const mask = masksForClip(currentDoc, audioClip.id)[0]
    if (!mask?.keyframes?.length) return
    const at = Math.min(audioClip.duration, Math.max(0, playheadRef.current - audioClip.start))
    const box = maskAt(mask, at)
    commit(
      setMask(currentDoc, {
        clipId: audioClip.id,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        opacity: box.opacity,
        keyframes: [],
      }),
    )
  }

  const commitMask = () => {
    const currentDoc = docRef.current
    if (currentDoc) commit(currentDoc)
  }

  /** Change how the segment arriving at the mask keyframe under the playhead travels. */
  const changeMaskEasing = (easing: KeyframeEasing) => {
    const currentDoc = docRef.current
    const mask = currentDoc && audioClip ? masksForClip(currentDoc, audioClip.id)[0] : undefined
    if (!currentDoc || !audioClip || !mask?.keyframes?.length) return
    const at = maskLocal
    const keyframes = mask.keyframes.map((frame) =>
      Math.abs(frame.time - at) <= 0.02 ? { ...frame, easing } : frame,
    )
    commit(setMask(currentDoc, { clipId: audioClip.id, keyframes }))
  }

  const removeMaskKeyframeAt = (time: number) => {
    const currentDoc = docRef.current
    const mask = currentDoc && audioClip ? masksForClip(currentDoc, audioClip.id)[0] : undefined
    if (!currentDoc || !audioClip || !mask?.keyframes?.length) return
    const keyframes = mask.keyframes.filter((frame) => Math.abs(frame.time - time) > 1e-4)
    commit(setMask(currentDoc, { clipId: audioClip.id, keyframes }))
  }

  const removeMask = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(clearMask(currentDoc, audioClip.id))
  }

  /** Hold the frame under the playhead: split the clip and insert a silent still between the halves. */
  const insertFreezeAtPlayhead = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const seconds = Number(freezeSeconds)
    if (!Number.isFinite(seconds) || seconds <= 0) {
      toast.error(t('edit.freezeInvalid'))
      return
    }
    const held = insertFreezeFrame(currentDoc, audioClip.id, playhead, seconds)
    if (!held) {
      toast.error(t('edit.freezeOutside'))
      return
    }
    commit(held)
  }

  const toggleKeyframes = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (audioClip.keyframes?.length) {
      commit(setClipKeyframes(currentDoc, audioClip.id, null))
      return
    }
    const visual = clipVisualAt(audioClip, clipLocal)
    commit(
      setClipKeyframes(currentDoc, audioClip.id, [
        {
          time: clipLocal,
          transform: visual.transform,
          ...(visual.opacity !== undefined ? { opacity: visual.opacity } : {}),
        },
      ]),
    )
  }

  const removeKeyframeAt = (time: number) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const rest = (audioClip.keyframes ?? []).filter((frame) => Math.abs(frame.time - time) > 1e-6)
    commit(setClipKeyframes(currentDoc, audioClip.id, rest.length ? rest : null))
  }

  /**
   * The keyframe the playhead's segment arrives at: easing belongs to that frame, so editing it
   * here changes the curve the user is currently looking at, not an arbitrary one.
   */
  const easingFrame =
    (audioClip?.keyframes ?? []).find((frame) => frame.time >= clipLocal - 1e-6) ??
    audioClip?.keyframes?.[audioClip.keyframes.length - 1]

  const changeEasing = (easing: KeyframeEasing) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip?.keyframes?.length || !easingFrame) return
    commit(
      setClipKeyframes(
        currentDoc,
        audioClip.id,
        audioClip.keyframes.map((frame) =>
          Math.abs(frame.time - easingFrame.time) > 1e-6 ? frame : { ...frame, easing },
        ),
      ),
    )
  }

  const resetTransform = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const cleared = setClipKeyframes(currentDoc, audioClip.id, null)
    commit(setClipTransform(cleared, audioClip.id, { ...NEUTRAL_TRANSFORM, opacity: 1 }))
  }

  const applyClipAnimationPreset = (preset: ClipAnimationPreset | null) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(applyClipAnimation(currentDoc, audioClip.id, preset))
  }

  /** A clip marker lives in source seconds, so the playhead maps through the clip's window. */
  const addMarkerAtPlayhead = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (playhead < audioClip.start - 1e-6 || playhead > audioClip.start + audioClip.duration + 1e-6) {
      toast.error(t('edit.freezeOutside'))
      return
    }
    const source = audioClip.freeze
      ? audioClip.in
      : audioClip.in + clipLocal * clipSpeed(audioClip)
    commit(addClipMarker(currentDoc, audioClip.id, { time: Math.round(source * 1000) / 1000 }))
  }

  const changeClipMarker = (markerId: string, change: ClipMarkerChange) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(updateClipMarker(currentDoc, audioClip.id, markerId, change))
  }

  const removeMarkerOfClip = (markerId: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(removeClipMarker(currentDoc, audioClip.id, markerId))
  }

  // ── Speed (the top of the "adjust" tab) ─────────────────────────────────────────────────────
  const changeSpeed = (speed: number) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip || !Number.isFinite(speed)) return
    commit(setClipSpeed(currentDoc, audioClip.id, speed))
  }

  // ── Colour grading (the "effects" tab) ──────────────────────────────────────────────────────
  const effectValues = resolveEffect(audioClip?.effect)
  const effectRegions = audioClip?.effect?.regions ?? []
  const chromaKey = audioClip?.effect?.key ?? null
  const outline = audioClip?.effect?.outline ?? null

  /** A preset replaces the grade; "orignal" clears it. Regional blur, keying and outline stay. */
  const applyEffectPreset = (preset: EffectPreset) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const regions = audioClip.effect?.regions
    const key = audioClip.effect?.key
    const outline = audioClip.effect?.outline
    const kept: ClipEffect = {
      ...(regions?.length ? { regions } : {}),
      ...(key ? { key } : {}),
      ...(outline ? { outline } : {}),
    }
    const next: ClipEffect | null =
      preset === 'none'
        ? Object.keys(kept).length > 0
          ? kept
          : null
        : { preset, ...kept }
    commit(setClipEffect(currentDoc, audioClip.id, next))
  }

  /** Dragging a slider pins every number, so the look stops following the preset. */
  const updateEffect = (key: keyof ResolvedEffect, value: number) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    setDoc(
      setClipEffect(currentDoc, audioClip.id, {
        ...effectValues,
        [key]: value,
        ...(audioClip.effect?.preset ? { preset: audioClip.effect.preset } : {}),
        ...(effectRegions.length ? { regions: effectRegions } : {}),
        ...(chromaKey ? { key: chromaKey } : {}),
        ...(outline ? { outline } : {}),
      }),
    )
  }

  /** Turn the key on with the shared defaults; the grade and regions stay as they are. */
  const enableChromaKey = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(
      setClipEffect(currentDoc, audioClip.id, {
        ...(audioClip.effect ?? {}),
        key: { ...CHROMA_KEY_DEFAULTS },
      }),
    )
  }

  /** Sliders and the colour picker publish live and commit once the gesture ends, like grading. */
  const updateChromaKey = (patch: Partial<ChromaKey>) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    const effect: ClipEffect = { ...(audioClip.effect ?? {}) }
    effect.key = { ...CHROMA_KEY_DEFAULTS, ...(chromaKey ?? {}), ...patch }
    setDoc(setClipEffect(currentDoc, audioClip.id, effect))
  }

  const commitChromaKey = () => {
    const currentDoc = docRef.current
    if (currentDoc) commit(currentDoc)
  }

  /** Picking a colour (preset, picker or eyedropper) is one edit: write it without waiting for a render. */
  const setChromaKeyColor = (color: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const effect: ClipEffect = { ...(audioClip.effect ?? {}) }
    effect.key = { ...CHROMA_KEY_DEFAULTS, ...(chromaKey ?? {}), color }
    commit(setClipEffect(currentDoc, audioClip.id, effect))
  }

  const clearChromaKey = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const effect: ClipEffect = { ...(audioClip.effect ?? {}) }
    delete effect.key
    commit(setClipEffect(currentDoc, audioClip.id, Object.keys(effect).length > 0 ? effect : null))
    setKeyPicking(false)
  }

  /** Turn the outline on with the shared defaults (white, 8px); the rest of the look stays. */
  const enableOutline = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(
      setClipEffect(currentDoc, audioClip.id, {
        ...(audioClip.effect ?? {}),
        outline: { ...OUTLINE_DEFAULTS },
      }),
    )
  }

  /** Width slider publishes live and commits once the gesture ends, like grading. */
  const updateOutline = (patch: Partial<ClipOutline>) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    const effect: ClipEffect = { ...(audioClip.effect ?? {}) }
    effect.outline = { ...OUTLINE_DEFAULTS, ...(outline ?? {}), ...patch }
    setDoc(setClipEffect(currentDoc, audioClip.id, effect))
  }

  const commitOutline = () => {
    const currentDoc = docRef.current
    if (currentDoc) commit(currentDoc)
  }

  /** Picking a stroke colour is one edit: write it without waiting for a render. */
  const setOutlineColor = (color: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const effect: ClipEffect = { ...(audioClip.effect ?? {}) }
    effect.outline = { ...OUTLINE_DEFAULTS, ...(outline ?? {}), color }
    commit(setClipEffect(currentDoc, audioClip.id, effect))
  }

  const clearOutline = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const effect: ClipEffect = { ...(audioClip.effect ?? {}) }
    delete effect.outline
    commit(setClipEffect(currentDoc, audioClip.id, Object.keys(effect).length > 0 ? effect : null))
  }

  /** Replace the region list; the grade is left as it is. */
  const writeRegions = (regions: BlurRegion[]) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    const effect: ClipEffect = { ...(audioClip.effect ?? {}) }
    if (regions.length > 0) effect.regions = regions
    else delete effect.regions
    setDoc(setClipEffect(currentDoc, audioClip.id, Object.keys(effect).length > 0 ? effect : null))
  }

  const commitRegions = () => {
    const currentDoc = docRef.current
    if (currentDoc) commit(currentDoc)
  }

  const addRegion = () => {
    writeRegions([
      ...effectRegions,
      { x: 0.68, y: 0.04, w: 0.28, h: 0.12, mode: 'blur', strength: 18 },
    ])
    commitRegions()
  }

  const updateRegion = (index: number, patch: Partial<BlurRegion>) => {
    writeRegions(effectRegions.map((region, position) => (position === index ? { ...region, ...patch } : region)))
  }

  const removeRegion = (index: number) => {
    writeRegions(effectRegions.filter((_, position) => position !== index))
    commitRegions()
  }

  // ── Tone of the clip's own sound (the lower half of the same tab) ────────────────────────────
  const audioEffectValues = resolveAudioEffect(audioClip?.audioEffect)
  const audioPreset = audioEffectPresetOf(audioEffectValues)

  /** A preset replaces the clip's tone whole; `null` clears it back to untouched. */
  const applyAudioPreset = (preset: AudioEffectPreset | null) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const cleared = setClipAudioEffect(currentDoc, audioClip.id, null)
    commit(preset ? setClipAudioEffect(cleared, audioClip.id, AUDIO_EFFECT_PRESETS[preset]) : cleared)
  }

  /** Sliders publish live and commit once on release, like grading. */
  const updateAudioEffect = (change: Partial<AudioEffect>) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    setDoc(setClipAudioEffect(currentDoc, audioClip.id, change))
  }

  const commitAudioEffect = (change: Partial<AudioEffect>) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(setClipAudioEffect(currentDoc, audioClip.id, change))
  }

  const duplicateSelectedClip = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (clipLocked(currentDoc, audioClip.id)) {
      toast.error(t('edit.trackLocked'))
      return
    }
    commit(duplicateClipSafe(currentDoc, audioClip.id))
  }

  const rippleDeleteSelectedClip = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (clipLocked(currentDoc, audioClip.id)) {
      toast.error(t('edit.trackLocked'))
      return
    }
    commit(rippleDelete(currentDoc, audioClip.id))
    clearClipSelection()
  }

  const closeSelectedGap = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(closeGap(currentDoc, audioClip.id))
  }

  const removeAllGaps = () => {
    const currentDoc = docRef.current
    if (!currentDoc) return
    commit(removeGaps(currentDoc))
  }

  const applyTransition = (kind: TransitionKind, duration: number) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(setTransition(currentDoc, audioClip.id, { kind, duration }))
  }

  const removeTransition = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    commit(clearTransition(currentDoc, audioClip.id))
  }

  const changeAudio = (change: { volume?: number; muted?: boolean }, undoable = true) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (clipLocked(currentDoc, audioClip.id)) {
      toast.error(t('edit.trackLocked'))
      return
    }
    commit(setClipAudio(currentDoc, audioClip.id, change), { undoable })
  }

  const toggleMute = () => {
    if (!audioClip) return
    changeAudio({ muted: !audioClip.muted })
  }

  /** "Separate the sound": the picture stays, a new audio clip carries what was inside it. */
  const detachSelectedAudio = () => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    if (clipLocked(currentDoc, audioClip.id)) {
      toast.error(t('edit.trackLocked'))
      return
    }
    const next = detachAudio(currentDoc, audioClip.id)
    if (next === currentDoc) {
      toast.error(t('edit.audioAlreadySeparated'))
      return
    }
    commit(next)
    toast.success(t('edit.audioDetached'))
  }

  /** Dragging the level is a request to hear it, so a muted clip turns its sound back on. */
  const setAudioLevel = (percent: number) => {
    if (!audioClip) return
    if (!gestureStart.current) gestureStart.current = docRef.current
    const currentDoc = docRef.current
    if (!currentDoc) return
    setDoc(
      setClipAudio(currentDoc, audioClip.id, {
        volume: Math.min(1, Math.max(0, percent / 100)),
        ...(audioClip.muted ? { muted: false } : {}),
      }),
    )
  }

  /** Fade in/out, in seconds from each edge — the same envelope the exporter schedules. */
  const setFade = (key: 'fadeIn' | 'fadeOut', raw: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const value = Number(raw)
    if (!Number.isFinite(value) || value < 0) return
    commit(setClipFade(currentDoc, audioClip.id, key === 'fadeIn' ? { fadeIn: value } : { fadeOut: value }))
  }

  /** Sound crossfade at the clip's incoming cut, in seconds (centred on the cut). 0 clears it. */
  const setAudioCrossfade = (raw: string) => {
    const currentDoc = docRef.current
    if (!currentDoc || !audioClip) return
    const value = Number(raw)
    if (!Number.isFinite(value) || value < 0) return
    commit(
      value > 0
        ? setAudioTransition(currentDoc, audioClip.id, { kind: 'crossfade', duration: value })
        : clearAudioTransition(currentDoc, audioClip.id),
    )
  }

  /** Track level, dragged on the fly like a clip's volume; commit closes the undo step. */
  const setTrackLevel = (trackId: string, percent: number) => {
    const currentDoc = docRef.current
    if (!currentDoc) return
    if (!gestureStart.current) gestureStart.current = currentDoc
    setDoc(setTrackAudio(currentDoc, trackId, { volume: Math.min(1, Math.max(0, percent / 100)) }))
  }

  const setTrackFade = (trackId: string, key: 'fadeIn' | 'fadeOut', raw: string) => {
    const currentDoc = docRef.current
    if (!currentDoc) return
    const value = Number(raw)
    if (!Number.isFinite(value) || value < 0) return
    commit(setTrackAudio(currentDoc, trackId, { fade: key === 'fadeIn' ? { fadeIn: value } : { fadeOut: value } }))
  }

  /** Mute/solo belong to the track, so one click silences a whole lane. */
  const toggleTrackAudio = (trackId: string, key: 'muted' | 'solo') => {
    const currentDoc = docRef.current
    const track = currentDoc?.tracks.find((candidate) => candidate.id === trackId)
    if (!currentDoc || !track) return
    commit(
      setTrackAudio(currentDoc, trackId, key === 'muted' ? { muted: !track.muted } : { solo: !track.solo }),
    )
  }

  /** Lock, hide and rename are track properties — the document remembers them, not the panel. */
  const toggleTrackFlag = (trackId: string, key: 'locked' | 'hidden') => {
    const currentDoc = docRef.current
    const track = currentDoc?.tracks.find((candidate) => candidate.id === trackId)
    if (!currentDoc || !track) return
    commit(setTrack(currentDoc, trackId, { [key]: !track[key] }))
  }

  const moveTrackTo = (trackId: string, toIndex: number) => {
    const currentDoc = docRef.current
    if (!currentDoc) return
    commit(moveTrack(currentDoc, trackId, toIndex))
  }

  /**
   * Move a media track one row in the panel. Video rows are the layer stack, top-most first, so
   * raising one puts it later in the document (painted above the ones below); sound rows have no
   * paint order and simply swap with their neighbour.
   */
  const moveClipTrack = (trackId: string, direction: -1 | 1) => {
    const currentDoc = docRef.current
    const track = currentDoc?.tracks.find((candidate) => candidate.id === trackId)
    if (!currentDoc || !track) return
    const sameKind = currentDoc.tracks.filter((candidate) => candidate.kind === track.kind)
    const at = sameKind.findIndex((candidate) => candidate.id === trackId)
    const neighbour = track.kind === 'video' ? sameKind[at - direction] : sameKind[at + direction]
    if (!neighbour) return
    const rest = currentDoc.tracks.filter((candidate) => candidate.id !== trackId)
    const neighbourAt = rest.findIndex((candidate) => candidate.id === neighbour.id)
    const afterNeighbour = track.kind === 'video' ? direction < 0 : direction > 0
    commit(moveTrack(currentDoc, trackId, afterNeighbour ? neighbourAt + 1 : neighbourAt))
  }

  /** A track can go, with its clips. The last video track stays so the cut keeps a picture. */
  const deleteTrack = (trackId: string) => {
    const currentDoc = docRef.current
    const track = currentDoc?.tracks.find((candidate) => candidate.id === trackId)
    if (!currentDoc || !track) return
    if (track.kind === 'video' && tracksOf(currentDoc, 'video').length === 1) {
      toast.error(t('edit.lastVideoTrack'))
      return
    }
    if (
      (track.clips.length > 0 || track.items.length > 0) &&
      !window.confirm(t('edit.deleteTrackConfirm', { name: track.id }))
    ) {
      return
    }
    clearClipSelection()
    commit(removeTrack(currentDoc, trackId))
  }

  /** The frame shape / size / frame-rate fields, shared by the desktop popover and the compact dialog. */
  const canvasSettingsFields = (
    <>
      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-muted-foreground">{t('edit.aspect')}</span>
        <div className="flex flex-1 gap-1">
          {ASPECTS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={draftAspectId === entry.id}
              onClick={() => selectAspect(entry.id)}
              className={`h-6 flex-1 rounded border text-[11px] tabular-nums transition-colors ${
                draftAspectId === entry.id
                  ? 'border-foreground/40 bg-foreground/[0.08] text-foreground'
                  : 'border-border/60 text-muted-foreground hover:bg-foreground/[0.04]'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-muted-foreground">{t('edit.canvasWidth')}</span>
        <input
          type="number"
          min={16}
          step={2}
          value={canvasDraft.width}
          onChange={(event) => setCanvasDraft((previous) => ({ ...previous, width: event.target.value }))}
          onKeyDown={enterAppliesCanvas}
          className={`${inputClass} flex-1`}
        />
      </div>
      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-muted-foreground">{t('edit.canvasHeight')}</span>
        <input
          type="number"
          min={16}
          step={2}
          value={canvasDraft.height}
          onChange={(event) => setCanvasDraft((previous) => ({ ...previous, height: event.target.value }))}
          onKeyDown={enterAppliesCanvas}
          className={`${inputClass} flex-1`}
        />
      </div>
      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-muted-foreground">{t('edit.canvasFrameRate')}</span>
        <input
          type="number"
          min={1}
          max={120}
          step={1}
          value={canvasDraft.frameRate}
          onChange={(event) => setCanvasDraft((previous) => ({ ...previous, frameRate: event.target.value }))}
          onKeyDown={enterAppliesCanvas}
          className={`${inputClass} flex-1`}
        />
      </div>
      <label className="flex items-center gap-1.5 text-muted-foreground">
        <input
          type="checkbox"
          checked={canvasDraft.rescale}
          onChange={() => setCanvasDraft((previous) => ({ ...previous, rescale: !previous.rescale }))}
          className="h-3 w-3 accent-foreground"
        />
        {t('edit.canvasRescale')}
      </label>
      <div className="border-t border-border/50 pt-2 text-[11px] text-muted-foreground">
        {t('edit.masterFade')}
      </div>
      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-muted-foreground">{t('edit.masterFadeIn')}</span>
        <input
          type="number"
          min={0}
          step={0.1}
          value={canvasDraft.fadeIn}
          onChange={(event) => setCanvasDraft((previous) => ({ ...previous, fadeIn: event.target.value }))}
          onKeyDown={enterAppliesCanvas}
          title={t('edit.masterFadeIn')}
          className={`${inputClass} flex-1`}
        />
        <span className="shrink-0 text-[11px] text-muted-foreground">s</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-muted-foreground">{t('edit.masterFadeOut')}</span>
        <input
          type="number"
          min={0}
          step={0.1}
          value={canvasDraft.fadeOut}
          onChange={(event) => setCanvasDraft((previous) => ({ ...previous, fadeOut: event.target.value }))}
          onKeyDown={enterAppliesCanvas}
          title={t('edit.masterFadeOut')}
          className={`${inputClass} flex-1`}
        />
        <span className="shrink-0 text-[11px] text-muted-foreground">s</span>
      </div>
    </>
  )

  return (
    <div
      ref={surfaceRef}
      tabIndex={-1}
      onPointerDownCapture={focusSurface}
      onPointerUpCapture={releaseControlFocus}
      data-nle="true"
      data-nle-compact={compact ? 'true' : undefined}
      className="relative flex h-full min-h-0 flex-col bg-background text-foreground outline-none"
    >
      {shortcutsOpen ? (
        <div
          className="absolute inset-0 z-50 grid place-items-center bg-background/70 p-6"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-border bg-background p-4 shadow-strong"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[14px] font-medium">{t('edit.shortcuts')}</span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="h-6 w-6 rounded text-muted-foreground hover:bg-foreground/[0.06]"
              >
                ×
              </button>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12px]">
              {SHORTCUT_ROWS.map(([keys, labelKey]) => (
                <React.Fragment key={keys}>
                  <dt className="text-right font-mono text-muted-foreground">{keys}</dt>
                  <dd>{t(labelKey)}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        </div>
      ) : null}
      {compact && canvasDialogOpen ? (
        <div
          className="absolute inset-0 z-50 grid place-items-center bg-background/70 p-4"
          onClick={() => setCanvasDialogOpen(false)}
        >
          <div
            className="w-full max-w-xs space-y-2 rounded-lg border border-border bg-background p-4 text-[12px] shadow-strong"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium">{t('edit.canvasSettings')}</span>
              <button
                type="button"
                onClick={() => setCanvasDialogOpen(false)}
                className="h-6 w-6 rounded text-muted-foreground hover:bg-foreground/[0.06]"
              >
                ×
              </button>
            </div>
            {canvasSettingsFields}
            <button
              type="button"
              disabled={!canvasDraftValid}
              onClick={submitCanvasSettings}
              className="h-7 w-full rounded-md bg-foreground text-[12px] font-medium text-background hover:bg-foreground/90 disabled:opacity-40"
            >
              {t('edit.apply')}
            </button>
          </div>
        </div>
      ) : null}
      {/* Top bar: what this is, and the one thing to do with it. */}
      <div
        data-nle-topbar="true"
        className={`flex shrink-0 items-center border-b border-border/60 ${
          compact ? 'h-12 gap-1.5 px-2' : 'h-11 gap-2 px-3'
        }`}
      >
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            title={t('edit.back')}
            aria-label={t('edit.back')}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border/60 text-muted-foreground hover:bg-foreground/[0.05]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
        ) : null}
        {compact ? (
          <button
            type="button"
            onClick={() => setCompactSheet((previous) => (previous === 'left' ? null : 'left'))}
            aria-pressed={compactSheet === 'left'}
            title={t('edit.media')}
            aria-label={t('edit.media')}
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border text-muted-foreground ${
              compactSheet === 'left'
                ? 'border-foreground/30 bg-foreground/[0.08] text-foreground'
                : 'border-border/60 hover:bg-foreground/[0.05]'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <input
          value={nameDraft}
          onChange={(event) => setNameDraft(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') setNameDraft(doc.name)
          }}
          title={t('edit.renameHint')}
          className={`min-w-0 truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-[14px] font-medium outline-none hover:border-border/60 focus:border-foreground/40 ${
            compact ? 'flex-1' : 'max-w-[240px]'
          }`}
        />
        <span className="text-[12px] text-muted-foreground/70">
          {save === 'saving'
            ? t('canvas.saving')
            : save === 'error'
              ? t('canvas.saveFailed')
              : save === 'conflict'
                ? t('edit.conflict')
                : ''}
        </span>
        {inPoint !== null || outPoint !== null ? (
          <button
            type="button"
            onClick={() => {
              setInPoint(null)
              setOutPoint(null)
            }}
            title={t('edit.clearRange')}
            className="flex h-7 shrink-0 items-center gap-1 rounded-md border border-amber-400/60 bg-amber-400/10 px-1.5 text-[11px] tabular-nums text-amber-600 hover:bg-amber-400/20"
          >
            {`${(inPoint ?? 0).toFixed(2)}–${(outPoint ?? total).toFixed(2)}s`}
            <span className="text-[13px] leading-none">×</span>
          </button>
        ) : null}
        {!compact ? (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Popover open={canvasOpen} onOpenChange={setCanvasOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  title={t('edit.canvasSettings')}
                  className="flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border/60 px-2 text-[12px] tabular-nums text-muted-foreground hover:bg-foreground/[0.05]"
                >
                  {aspectId !== 'custom' ? (
                    <>
                      <span>{aspectId}</span>
                      <span className="text-muted-foreground/50">·</span>
                    </>
                  ) : null}
                  <span>{`${doc.settings.width}×${doc.settings.height}`}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-2 text-[12px]">
                {canvasSettingsFields}
                <button
                  type="button"
                  disabled={!canvasDraftValid}
                  onClick={submitCanvasSettings}
                  className="h-7 w-full rounded-md bg-foreground text-[12px] font-medium text-background hover:bg-foreground/90 disabled:opacity-40"
                >
                  {t('edit.apply')}
                </button>
              </PopoverContent>
            </Popover>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title={t('edit.shortcuts')}
              className="h-7 w-7 shrink-0 rounded-md border border-border/60 text-[12px] text-muted-foreground hover:bg-foreground/[0.05]"
            >
              ?
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setCompactSheet((previous) => (previous === 'right' ? null : 'right'))}
              aria-pressed={compactSheet === 'right'}
              title={t('edit.inspector')}
              aria-label={t('edit.inspector')}
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border text-muted-foreground ${
                compactSheet === 'right'
                  ? 'border-foreground/30 bg-foreground/[0.08] text-foreground'
                  : 'border-border/60 hover:bg-foreground/[0.05]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title={t('edit.more')}
                  aria-label={t('edit.more')}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border/60 text-muted-foreground hover:bg-foreground/[0.05]"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => setCanvasDialogOpen(true)}>
                  <SlidersHorizontal className="h-4 w-4" />
                  {t('edit.canvasSettings')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setShortcutsOpen(true)}>
                  <span className="grid h-4 w-4 place-items-center font-mono text-[12px]">?</span>
                  {t('edit.shortcuts')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
        <ExportTasksButton
          tasks={exportTasks.tasks}
          activeCount={exportTasks.activeCount}
          runningTask={exportTasks.runningTask}
          open={exportTasks.open}
          onOpenChange={exportTasks.setOpen}
          onCancel={(task) => void exportTasks.cancel(task)}
          onClearFinished={exportTasks.clearFinished}
          compact={compact}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={`flex h-7 shrink-0 items-center rounded-md bg-foreground text-[13px] font-medium text-background hover:bg-foreground/90 disabled:opacity-40 ${
                compact ? 'gap-1 px-2' : 'gap-1.5 px-3'
              }`}
              disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
            >
              <Download className="h-3.5 w-3.5" />
              {!compact ? t('edit.export') : null}
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem
              disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              onSelect={() => void runExport(false)}
            >
              {t('edit.exportVideo')}
              <DropdownMenuShortcut>MP4</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              title={t('edit.exportTransparentWebmHint')}
              onSelect={() => void runExport(false, 'webm', ['project'], true)}
            >
              {t('edit.exportTransparentWebm')}
              <DropdownMenuShortcut>WebM</DropdownMenuShortcut>
            </DropdownMenuItem>
            {isWebUI ? (
              <DropdownMenuItem
                disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
                onSelect={() => void runBrowserExport()}
              >
                {t('edit.exportInBrowser')}
                <DropdownMenuShortcut>MP4</DropdownMenuShortcut>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger
                disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              >
                {t('edit.exportPreset')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-56">
                {EXPORT_PRESETS.filter((preset) => !preset.id.startsWith('sticker')).map((preset) => (
                  <DropdownMenuItem
                    key={preset.id}
                    title={preset.hint}
                    onSelect={() => void runExport(false, 'mp4', [preset.id])}
                  >
                    {preset.label}
                    {preset.id === 'project' ? (
                      <DropdownMenuShortcut>{t('edit.exportPresetDefault')}</DropdownMenuShortcut>
                    ) : null}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void runExport(false, 'mp4', ['vertical', 'square'])}>
                  {t('edit.exportMulti')}
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger
                disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              >
                {t('edit.exportGif')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-56">
                {EXPORT_PRESETS.filter((preset) => preset.id.startsWith('sticker')).map((preset) => (
                  <DropdownMenuItem
                    key={preset.id}
                    title={preset.hint}
                    onSelect={() => void runExport(false, 'gif', [preset.id])}
                  >
                    {preset.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger
                disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              >
                {t('edit.exportWebp')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-56">
                {EXPORT_PRESETS.filter((preset) => preset.id.startsWith('sticker')).map((preset) => (
                  <DropdownMenuItem
                    key={preset.id}
                    title={preset.hint}
                    onSelect={() => void runExport(false, 'webp', [preset.id])}
                  >
                    {preset.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger
                disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              >
                {t('edit.exportAudio')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-44">
                <DropdownMenuItem onSelect={() => void runExport(true)}>
                  {t('edit.exportM4a')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void runExport(true, 'mp3')}>
                  {t('edit.exportMp3')}
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger
                disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              >
                {t('edit.exportLoudness')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-56">
                <DropdownMenuItem onSelect={() => chooseExportLoudness(undefined)}>
                  {t('edit.exportLoudnessOff')}
                  {exportLoudness === undefined ? <DropdownMenuShortcut>✓</DropdownMenuShortcut> : null}
                </DropdownMenuItem>
                {EXPORT_LOUDNESS_TARGETS.map((entry) => (
                  <DropdownMenuItem
                    key={entry.id}
                    onSelect={() => chooseExportLoudness(entry.target)}
                  >
                    {t(`edit.exportLoudness.${entry.id}`)}
                    {exportLoudness === entry.target ? <DropdownMenuShortcut>✓</DropdownMenuShortcut> : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={clipsOf(doc).length === 0}
              onSelect={() => void exportJianying()}
            >
              {t('timelines.exportJianying')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={clipsOf(doc).length === 0 && itemsOf(doc).length === 0}
              onSelect={() => void exportJianyingOtio()}
            >
              {t('timelines.exportJianyingOtio')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={clipsOf(doc).length === 0}
              onSelect={() => void exportFcpxml()}
            >
              {t('timelines.exportFcpxml')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {external !== null ? (
        <button
          type="button"
          className="flex h-8 shrink-0 items-center gap-2 border-b border-border/60 bg-foreground/[0.04] px-3 text-[12px] hover:bg-foreground/[0.07]"
          onClick={() => {
            void window.electronAPI
              .readFile(path)
              .then((text) => {
                lastText.current = text
                adoptExternal(readTimelineFileText(text, path))
              })
              .catch(() => undefined)
          }}
        >
          {t('edit.changedOutside')}
        </button>
      ) : null}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {compact && compactSheet ? (
          <div
            className="absolute inset-0 z-30 bg-black/20"
            onClick={() => setCompactSheet(null)}
            aria-hidden
          />
        ) : null}
        {/* Media library: files referenced by this cut plus media in the workspace's timelines folder. */}
        <div
          data-nle-sheet="left"
          className={
            compact
              ? compactSheet === 'left'
                ? 'absolute inset-2 z-40 flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-strong'
                : 'hidden'
              : `flex ${sideWidth} shrink-0 flex-col border-r border-border/60`
          }
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-1 border-b border-border/60 px-1">
            {LEFT_TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                className={`flex h-12 w-full flex-col items-center justify-center gap-1 rounded-md text-[11px] ${
                  tab === entry.id
                    ? 'bg-foreground/[0.08] text-foreground'
                    : 'text-muted-foreground hover:bg-foreground/[0.04]'
                }`}
              >
                {entry.icon}
                {t(entry.labelKey)}
              </button>
            ))}
          </div>

          {tab === 'media' ? (
            <>
              <div className="flex shrink-0 items-center gap-1.5 px-2 py-2">
                <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border/60 px-2 text-[12px] text-muted-foreground">
                  <Search className="h-3 w-3 shrink-0" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('edit.searchMedia')}
                    className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground/70"
                  />
                </div>
                <button
                  type="button"
                  className="grid h-7 w-7 place-items-center rounded-md border border-border/60 text-muted-foreground hover:bg-foreground/[0.05]"
                  onClick={() => void pickMedia()}
                  title={t('edit.addClip')}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* The selected clip's own sound. A video carries it inside the file; separating it
                  moves it to an audio track so picture and sound can be trimmed apart. */}
              {audioClip && !IMAGE.test(audioClip.src) ? (
                <div
                  className={`shrink-0 space-y-1.5 border-b border-border/60 px-2 pb-2 text-[12px] ${
                    audioLocked ? 'pointer-events-none opacity-50' : ''
                  }`}
                  title={audioLocked ? t('edit.trackLocked') : undefined}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate" title={audioClip.src}>
                      {nameOf(audioClip.src)}
                    </span>
                    {audioOnSoundTrack ? (
                      <span className="shrink-0 rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        {t('edit.audioClip')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={detachSelectedAudio}
                        title={t('edit.detachAudio')}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded border border-border/60 text-muted-foreground hover:bg-foreground/[0.05]"
                      >
                        <AudioLines className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleMute}
                      title={audioClip.muted ? t('edit.unmute') : t('edit.mute')}
                      className="grid h-6 w-6 shrink-0 place-items-center rounded border border-border/60 text-muted-foreground hover:bg-foreground/[0.05]"
                    >
                      {audioClip.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audioLevel * 100)}
                      onChange={(event) => setAudioLevel(Number(event.target.value))}
                      onPointerUp={() => {
                        const currentDoc = docRef.current
                        if (currentDoc) commit(currentDoc)
                      }}
                      onKeyUp={() => {
                        const currentDoc = docRef.current
                        if (currentDoc) commit(currentDoc)
                      }}
                      title={t('edit.volume')}
                      className="h-1 min-w-0 flex-1 accent-foreground"
                    />
                    <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground">
                      {Math.round(audioLevel * 100)}%
                    </span>
                  </div>
                  {/* Fades are seconds from each edge; the preview and the export share the ramp. */}
                  <div className="flex items-center gap-1.5">
                    <span className="w-12 shrink-0 text-muted-foreground">{t('edit.fade')}</span>
                    <input
                      key={`fade-in-${audioClip.id}-${audioClip.fade?.fadeIn ?? 0}`}
                      type="number"
                      min={0}
                      step={0.1}
                      defaultValue={audioClip.fade?.fadeIn ?? 0}
                      onBlur={(event) => setFade('fadeIn', event.target.value)}
                      title={t('edit.fadeIn')}
                      className={`${inputClass} w-12`}
                    />
                    <span className="shrink-0 text-muted-foreground">/</span>
                    <input
                      key={`fade-out-${audioClip.id}-${audioClip.fade?.fadeOut ?? 0}`}
                      type="number"
                      min={0}
                      step={0.1}
                      defaultValue={audioClip.fade?.fadeOut ?? 0}
                      onBlur={(event) => setFade('fadeOut', event.target.value)}
                      title={t('edit.fadeOut')}
                      className={`${inputClass} w-12`}
                    />
                    <span className="shrink-0 text-[11px] text-muted-foreground">s</span>
                  </div>
                  {/* Sound crossfade at the cut with the clip before it on the same track. */}
                  <div className="flex items-center gap-1.5">
                    <span className="w-12 shrink-0 text-muted-foreground">{t('edit.audioTransition')}</span>
                    <input
                      key={`audio-xfade-${audioClip.id}-${audioClip.audioTransition?.duration ?? 0}`}
                      type="number"
                      min={0}
                      step={0.1}
                      disabled={!previousClip}
                      defaultValue={audioClip.audioTransition?.duration ?? 0}
                      onBlur={(event) => setAudioCrossfade(event.target.value)}
                      title={previousClip ? t('edit.audioTransition') : t('edit.audioTransitionNeedsClip')}
                      className={`${inputClass} w-12 disabled:opacity-40`}
                    />
                    <span className="shrink-0 text-[11px] text-muted-foreground">s</span>
                    {audioClip.audioTransition ? (
                      <button
                        type="button"
                        onClick={() => setAudioCrossfade('0')}
                        title={t('edit.audioTransitionClear')}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                  {/* Ducking: analyse the chosen track, bake the result as keyframes. */}
                  {duckingCandidates.length > 0 ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="w-12 shrink-0 text-muted-foreground">{t('edit.ducking')}</span>
                        <select
                          value={duckingSourceId}
                          onChange={(event) => setDuckingSource(event.target.value)}
                          className={`${inputClass} flex-1`}
                          title={t('edit.duckingSource')}
                        >
                          {duckingCandidates.map((track) => (
                            <option key={track.id} value={track.id}>
                              {track.id}
                            </option>
                          ))}
                        </select>
                        <select
                          value={duckingPreset}
                          onChange={(event) => setDuckingPreset(event.target.value as DuckingPreset)}
                          className={`${inputClass} shrink-0`}
                        >
                          {(Object.keys(DUCKING_PRESETS) as DuckingPreset[]).map((id) => (
                            <option key={id} value={id}>
                              {t(`edit.duckingPreset.${id}`)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-1.5 pl-12">
                        <button
                          type="button"
                          disabled={duckingBusy || !duckingSourceId}
                          onClick={() => void applyDucking()}
                          className="flex h-6 items-center gap-1 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05] disabled:opacity-40"
                        >
                          {duckingBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                          {audioClip.ducking ? t('edit.duckingRedo') : t('edit.duckingApply')}
                        </button>
                        {audioClip.ducking ? (
                          <button
                            type="button"
                            onClick={clearDucking}
                            className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                          >
                            {t('edit.duckingClear')}
                          </button>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                  {/* Volume keyframes: the list `set_automation` writes and ducking bakes. */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="w-12 shrink-0 text-muted-foreground">
                      {t('edit.volumeKeyframes')}
                    </span>
                    <button
                      type="button"
                      onClick={recordAutomationPoint}
                      className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.volumePointAdd')}
                    </button>
                    {automationPoints.length ? (
                      <button
                        type="button"
                        onClick={() => commitAutomation(undefined)}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        {t('edit.volumePointClear')}
                      </button>
                    ) : null}
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {automationPoints.length} pts
                    </span>
                  </div>
                  {automationPoints.length ? (
                    <div className="flex flex-wrap items-center gap-1 pl-12">
                      {automationPoints.map((point) => (
                        <span
                          key={point.time}
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] tabular-nums ${
                            Math.abs(point.time - clipLocal) <= 0.02
                              ? 'border-foreground/60 bg-foreground/[0.08]'
                              : 'border-border/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => seekPlayhead(audioClip.start + point.time)}
                          >
                            {point.time.toFixed(2)}s · {Math.round(point.value * 100)}%
                          </button>
                          <button
                            type="button"
                            onClick={() => removeAutomationPoint(point.time)}
                            title={t('edit.keyframeRemove')}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {automationAt ? (
                    <div className="flex items-center gap-1.5 pl-12">
                      <span className="shrink-0 text-muted-foreground">{t('edit.volumeAtPoint')}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(automationAt.value * 100)}
                        onChange={(event) =>
                          previewAutomationPointValue(automationAt.time, Number(event.target.value) / 100)
                        }
                        onPointerUp={commitClipVisual}
                        onKeyUp={commitClipVisual}
                        className="h-1 min-w-0 flex-1 accent-foreground"
                      />
                      <span className="w-9 shrink-0 text-right tabular-nums text-muted-foreground">
                        {Math.round(automationAt.value * 100)}%
                      </span>
                    </div>
                  ) : null}
                  {/* Beat cutting and arrangement: the selected clip's sound sets the grid. */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="w-12 shrink-0 text-muted-foreground">{t('edit.beats')}</span>
                    <button
                      type="button"
                      disabled={beatBusy}
                      onClick={() => void cutOnBeats()}
                      className="flex h-6 items-center gap-1 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05] disabled:opacity-40"
                      title={t('edit.beatsHint')}
                    >
                      {beatBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                      {t('edit.beatsApply')}
                    </button>
                    <select
                      value={arrangeMode}
                      onChange={(event) => setArrangeMode(event.target.value as 'beats' | 'downbeats')}
                      className={`${inputClass} w-16`}
                    >
                      <option value="beats">{t('edit.beatsModeBeats')}</option>
                      <option value="downbeats">{t('edit.beatsModeDownbeats')}</option>
                    </select>
                    <button
                      type="button"
                      disabled={beatBusy}
                      onClick={() => void arrangeOnBeats()}
                      className="flex h-6 items-center gap-1 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05] disabled:opacity-40"
                      title={t('edit.arrangeHint')}
                    >
                      {t('edit.arrangeApply')}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
                {shown.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 px-3 py-10 text-center">
                    <div className="grid h-12 w-12 place-items-center rounded-lg border border-border/60 text-muted-foreground">
                      <Film className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-[13px]">{t('edit.noMedia')}</div>
                      <div className="text-[11px] leading-relaxed text-muted-foreground">{t('edit.dropHint')}</div>
                    </div>
                    <button
                      type="button"
                      className="h-7 rounded-md border border-border/60 px-3 text-[12px] hover:bg-foreground/[0.05]"
                      onClick={() => void pickMedia()}
                    >
                      {t('edit.importMedia')}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {shown.map((src) => {
                      const preview = IMAGE.test(src) ? urlOf(src) : null
                      return (
                        <button
                          key={src}
                          type="button"
                          draggable
                          onDragStart={(event) => {
                            event.dataTransfer.setData('text/craft-media', src)
                            event.dataTransfer.effectAllowed = 'copy'
                          }}
                          className="group relative aspect-video cursor-grab overflow-hidden rounded-md border border-border/60 bg-foreground/[0.04] hover:border-foreground/50 active:cursor-grabbing"
                          onClick={() => void insert([src])}
                          title={src}
                        >
                          {preview ? (
                            <img src={preview} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <span className="grid h-full w-full place-items-center text-muted-foreground">
                              {AUDIO.test(src) ? <Music2 className="h-4 w-4" /> : <Film className="h-4 w-4" />}
                            </span>
                          )}
                          <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-left text-[11px] text-white">
                            {nameOf(src)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          ) : tab === 'text' ? (
            <>
              <PanelSection title={t('edit.panelAddText')}>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['subtitle', t('edit.subtitle')],
                      ['neon', t('edit.flowerText')],
                      ['title', t('edit.titleText')],
                    ] as Array<[TextPreset, string]>
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => addTextOverlay(preset)}
                      className="h-7 rounded-md border border-border/60 px-1 text-[12px] hover:bg-foreground/[0.05]"
                    >
                      + {label}
                    </button>
                  ))}
                </div>
              </PanelSection>
              <PanelSection title={t('edit.subtitle')}>
                <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => srtInput.current?.click()}
                  className="h-7 rounded-md border border-border/60 px-1 text-[12px] hover:bg-foreground/[0.05]"
                >
                  {t('edit.importSrt')}
                </button>
                <button
                  type="button"
                  onClick={() => void exportSubtitles()}
                  className="h-7 rounded-md border border-border/60 px-1 text-[12px] hover:bg-foreground/[0.05]"
                >
                  {t('edit.exportSubtitles')}
                </button>
                <button
                  type="button"
                  onClick={() => void autoCaption()}
                  disabled={captionBusy}
                  title={t('edit.autoCaptionHint')}
                  className="h-7 rounded-md border border-border/60 px-1 text-[12px] hover:bg-foreground/[0.05] disabled:opacity-50"
                >
                  {captionBusy ? t('edit.captionBusy') : t('edit.autoCaption')}
                </button>
                <Popover open={voiceOpen} onOpenChange={setVoiceOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title={t('edit.voiceHint')}
                      className="h-7 rounded-md border border-border/60 px-2 text-[12px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.voiceOver')}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-80 space-y-2 p-3">
                    <div className="text-[13px] font-medium">{t('edit.voiceTitle')}</div>
                    <textarea
                      value={voiceText}
                      onChange={(event) => setVoiceText(event.target.value)}
                      placeholder={t('edit.voicePlaceholder')}
                      rows={3}
                      className="w-full resize-y rounded-md border border-border/60 bg-transparent px-2 py-1.5 text-[13px] outline-none placeholder:text-muted-foreground/70"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                      <span className="text-muted-foreground">{t('edit.voiceVoice')}</span>
                      {ttsProviderId === 'openai' ? (
                        <input
                          value={voiceId}
                          onChange={(event) => setVoiceId(event.target.value)}
                          placeholder="alloy"
                          className="w-[110px] rounded border border-border/60 bg-transparent px-1 py-0.5 text-[12px] outline-none"
                        />
                      ) : (
                        <select
                          value={voiceId}
                          onChange={(event) => setVoiceId(event.target.value)}
                          className="max-w-[150px] rounded border border-border/60 bg-transparent px-1 py-0.5 text-[12px] outline-none"
                        >
                          {(ttsProviderId === 'minimax' ? MINIMAX_VOICES : TTS_VOICES).map((voice) => (
                            <option key={voice.id} value={voice.id}>
                              {voice.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <span className="ml-1 text-muted-foreground">{t('edit.voiceSpeed')}</span>
                      <select
                        value={voiceSpeed}
                        onChange={(event) => setVoiceSpeed(event.target.value)}
                        className="rounded border border-border/60 bg-transparent px-1 py-0.5 text-[12px] outline-none"
                      >
                        {['0.8', '0.9', '1', '1.1', '1.2', '1.5', '1.8'].map((speed) => (
                          <option key={speed} value={speed}>
                            {speed}×
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => void generateVoice()}
                      disabled={voiceBusy || !voiceText.trim()}
                      className="h-7 w-full rounded-md bg-foreground px-2 text-[13px] font-medium text-background hover:bg-foreground/90 disabled:opacity-40"
                    >
                      {voiceBusy ? t('edit.voiceBusy') : t('edit.voiceGenerate')}
                    </button>
                  </PopoverContent>
                </Popover>
                </div>
              </PanelSection>
              {/* 花字 gallery: the same catalog the agent names in `add_overlay.template`, drawn
                  from the same fields the canvas paints, so a thumbnail cannot drift. */}
              <PanelSection title={t('edit.panelTemplates')}>
                <div className="flex gap-1 overflow-x-auto pb-0.5">
                {TEXT_TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    title={`${t(`edit.textTemplate.${template.id}`)} · ${template.style.fontSize ?? 48}px`}
                    onClick={() => addTemplateOverlay(template)}
                    className="relative h-12 w-20 shrink-0 overflow-hidden rounded border border-border/60 bg-black/60 hover:border-foreground/50"
                  >
                    <span
                      className="absolute inset-0 grid place-items-center whitespace-pre-wrap px-1 text-center leading-tight"
                      style={{
                        color: template.style.color ?? '#ffffff',
                        fontSize: 10,
                        fontWeight: template.style.bold ? 700 : 400,
                        fontStyle: template.style.italic ? 'italic' : 'normal',
                        WebkitTextStroke: template.style.strokeColor
                          ? `0.3px ${template.style.strokeColor}`
                          : undefined,
                        textShadow: template.style.shadowColor
                          ? `0 0 4px ${template.style.shadowColor}`
                          : undefined,
                        background: template.style.backgroundColor,
                      }}
                    >
                      {t(`edit.textTemplate.${template.id}`)}
                    </span>
                  </button>
                ))}
                </div>
              </PanelSection>
              {/* Subtitle batches: shift, find/replace, dedupe and one style for every line. */}
              {textOverlays.length > 0 ? (
                <details className="group shrink-0 border-b border-border/50 px-2 py-2 text-[11px]">
                  <summary className="flex cursor-pointer list-none items-center gap-1 px-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                    <span className="transition-transform group-open:rotate-90">▸</span>
                    {t('edit.subtitleBatch')}
                  </summary>
                  <div className="mt-2 space-y-1.5">
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        value={subtitleFrom}
                        onChange={(event) => setSubtitleFrom(event.target.value)}
                        placeholder={t('edit.subtitleFrom')}
                        className={`${inputClass} w-full`}
                        title={t('edit.subtitleRange')}
                      />
                      <input
                        value={subtitleTo}
                        onChange={(event) => setSubtitleTo(event.target.value)}
                        placeholder={t('edit.subtitleTo')}
                        className={`${inputClass} w-full`}
                        title={t('edit.subtitleRange')}
                      />
                    </div>
                    <div className="grid grid-cols-[1fr_auto] gap-1">
                      <input
                        value={shiftSeconds}
                        onChange={(event) => setShiftSeconds(event.target.value)}
                        placeholder={t('edit.subtitleShift')}
                        className={`${inputClass} w-full`}
                        title={t('edit.subtitleShift')}
                      />
                      <button
                        type="button"
                        onClick={shiftAllSubtitles}
                        className="h-6 rounded border border-border/60 px-1.5 hover:bg-foreground/[0.05]"
                      >
                        {t('edit.subtitleShiftApply')}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <input
                        value={findText}
                        onChange={(event) => setFindText(event.target.value)}
                        placeholder={t('edit.subtitleFind')}
                        className={`${inputClass} w-full`}
                      />
                      <input
                        value={replaceValue}
                        onChange={(event) => setReplaceValue(event.target.value)}
                        placeholder={t('edit.subtitleReplace')}
                        className={`${inputClass} w-full`}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={replaceAllSubtitles}
                        className="h-6 rounded border border-border/60 px-1 hover:bg-foreground/[0.05]"
                      >
                        {t('edit.subtitleReplaceApply')}
                      </button>
                      <button
                        type="button"
                        onClick={dedupeAllSubtitles}
                        className="h-6 rounded border border-border/60 px-1 hover:bg-foreground/[0.05]"
                      >
                        {t('edit.subtitleDedupe')}
                      </button>
                      <button
                        type="button"
                        onClick={styleAllSubtitles}
                        className="h-6 rounded border border-border/60 px-1 hover:bg-foreground/[0.05]"
                      >
                        {t('edit.subtitleStyleAll')}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={clearAllSubtitles}
                      className="h-6 w-full rounded border border-border/60 px-1.5 text-muted-foreground hover:bg-foreground/[0.05] hover:text-destructive"
                    >
                      {t('edit.subtitleClearAll')}
                    </button>
                  </div>
                </details>
              ) : null}
              <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
                <div className="flex items-center justify-between px-0.5 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">
                  <span>{t('edit.panelLayers')}</span>
                  <span className="tabular-nums">{textOverlays.length}</span>
                </div>
                {textOverlays.length === 0 ? (
                  <div className="px-2 py-6 text-center text-[12px] text-muted-foreground">
                    {t('edit.noOverlays')}
                  </div>
                ) : (
                  textOverlays.map((overlay) => (
                    <div
                      key={overlay.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedOverlay(overlay.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') setSelectedOverlay(overlay.id)
                      }}
                      className={`mt-1 cursor-pointer rounded-md border px-2 py-1.5 text-[12px] ${
                        selectedOverlays.includes(overlay.id)
                          ? 'border-foreground/40 bg-foreground/[0.08]'
                          : 'border-border/60 hover:bg-foreground/[0.04]'
                      }`}
                    >
                      <div className="truncate">{overlay.text || t('edit.overlayText')}</div>
                      <div className="text-[11px] tabular-nums text-muted-foreground">
                        {overlay.start.toFixed(2)}s · {overlay.duration.toFixed(2)}s
                        {overlay.preset ? ` · ${t(`edit.textPreset.${overlay.preset}`)}` : ''}
                      </div>
                    </div>
                  ))
                )}
                {textSelected ? (
                  textSelectedLocked ? (
                    <div className="mt-2 rounded-md border border-border/60 bg-foreground/[0.02] px-2 py-2 text-[12px] text-muted-foreground">
                      {t('edit.trackLocked')}
                    </div>
                  ) : (
                    <OverlayInspector
                      overlay={textSelected}
                      inheritedStyle={trackOfItem(doc, textSelected.id)?.style}
                      fontWarning={fontCheck.state === 'warning'}
                      onChange={(patch) => {
                        const current = docRef.current
                        if (current && !overlayLocked(current, textSelected.id)) {
                          commit(updateOverlay(current, textSelected.id, patch))
                        }
                      }}
                      onRemove={() => {
                        const current = docRef.current
                        if (!current) return
                        if (overlayLocked(current, textSelected.id)) {
                          toast.error(t('edit.trackLocked'))
                          return
                        }
                        commit(removeOverlay(current, textSelected.id))
                        setSelectedOverlay(null)
                      }}
                    />
                  )
                ) : null}
              </div>
            </>
          ) : tab === 'graphics' ? (
            <>
              <PanelSection title={t('edit.pip')}>
                <div className="flex items-center gap-1">
                  <select
                    value={pipSource}
                    onChange={(event) => setPipSource(event.target.value)}
                    className="h-7 min-w-0 flex-1 rounded-md border border-border/60 bg-transparent px-1 text-[12px] outline-none"
                  >
                    {assets
                      .filter((src) => VIDEO.test(src) || IMAGE.test(src))
                      .map((src) => (
                        <option key={src} value={src}>
                          {nameOf(src)}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!pipSource}
                    onClick={() => addPipOverlay(pipSource)}
                    className="h-7 shrink-0 rounded-md border border-border/60 px-2 text-[12px] hover:bg-foreground/[0.05] disabled:opacity-40"
                  >
                    {t('edit.add')}
                  </button>
                </div>
              </PanelSection>
              <PanelSection title={t('edit.panelShapes')}>
                <div className="grid grid-cols-4 gap-1">
                  {(Object.keys(SHAPE_LABEL_KEYS) as ShapeKind[]).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => addShapeOverlay(kind)}
                      className="h-7 rounded-md border border-border/60 px-1 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t(SHAPE_LABEL_KEYS[kind])}
                    </button>
                  ))}
                </div>
              </PanelSection>
              <PanelSection title={t('edit.addMotion')}>
                <select
                  value=""
                  onChange={(event) => {
                    if (event.target.value) addMotionOverlay(event.target.value)
                  }}
                  className={`${inputClass} w-full`}
                  title={t('edit.addMotion')}
                >
                  <option value="" disabled>
                    {t('edit.chooseMotion')}
                  </option>
                  {BUILTIN_MOTION_IDS.map((id) => (
                    <option key={id} value={id}>
                      {id.replace(/^builtin\//, '')}
                    </option>
                  ))}
                </select>
              </PanelSection>
              <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
                <div className="flex items-center justify-between px-0.5 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">
                  <span>{t('edit.panelLayers')}</span>
                  <span className="tabular-nums">{graphicOverlays.length}</span>
                </div>
                {graphicOverlays.length === 0 ? (
                  <div className="px-2 py-6 text-center text-[12px] text-muted-foreground">
                    {t('edit.noGraphics')}
                  </div>
                ) : (
                  graphicOverlays.map((overlay) => (
                    <div
                      key={overlay.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedOverlay(overlay.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') setSelectedOverlay(overlay.id)
                      }}
                      className={`mt-1 cursor-pointer rounded-md border px-2 py-1.5 text-[12px] ${
                        selectedOverlays.includes(overlay.id)
                          ? 'border-foreground/40 bg-foreground/[0.08]'
                          : 'border-border/60 hover:bg-foreground/[0.04]'
                      }`}
                    >
                      <div className="truncate">
                        {overlay.kind === 'media'
                          ? nameOf(overlay.src ?? '')
                          : overlay.kind === 'motion'
                            ? `${t('edit.addMotion')} · ${(overlay.componentId ?? '').replace(/^builtin\//, '')}`
                            : overlay.kind === 'shape'
                              ? t(SHAPE_LABEL_KEYS[overlay.shape ?? 'rect'])
                              : nameOf(overlay.src ?? '')}
                      </div>
                      <div className="text-[11px] tabular-nums text-muted-foreground">
                        {overlay.start.toFixed(2)}s · {overlay.duration.toFixed(2)}s
                      </div>
                    </div>
                  ))
                )}
                {mediaSelected ? (
                  graphicSelectedLocked ? (
                    <div className="mt-2 rounded-md border border-border/60 bg-foreground/[0.02] px-2 py-2 text-[12px] text-muted-foreground">
                      {t('edit.trackLocked')}
                    </div>
                  ) : (
                    <OverlayInspector
                      overlay={mediaSelected}
                      inheritedStyle={trackOfItem(doc, mediaSelected.id)?.style}
                      fontWarning={fontCheck.state === 'warning'}
                      onChange={(patch) => {
                        const current = docRef.current
                        if (current && !overlayLocked(current, mediaSelected.id)) {
                          commit(updateOverlay(current, mediaSelected.id, patch))
                        }
                      }}
                      onLiveChange={(patch) => {
                        const current = docRef.current
                        if (!current || overlayLocked(current, mediaSelected.id)) return
                        if (!gestureStart.current) gestureStart.current = current
                        setDoc(updateOverlay(current, mediaSelected.id, patch))
                      }}
                      onLiveEnd={() => {
                        const current = docRef.current
                        if (current) commit(current)
                      }}
                      onRemove={() => {
                        const current = docRef.current
                        if (!current) return
                        if (overlayLocked(current, mediaSelected.id)) {
                          toast.error(t('edit.trackLocked'))
                          return
                        }
                        commit(removeOverlay(current, mediaSelected.id))
                        setSelectedOverlay(null)
                      }}
                    />
                  )
                ) : null}
              </div>
            </>
          ) : null}
        </div>

        {/* Player over its transport bar. */}
        <div ref={playerRef} className="flex min-w-0 flex-1 flex-col bg-background">
          <div className="flex min-h-0 flex-1 items-center justify-center bg-black/50 p-3">
            {/* The player is a letterbox: the frame's own shape is decided by the canvas's
                intrinsic size (the composition's), not by the panel's, so a 9:16 cut in a wide
                player is pillarboxed instead of stretched. */}
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-sm bg-neutral-900 p-2">
              {/* One canvas paints the whole composition — picture, transition, words, boxes — with
                  the same painter the exported file uses. Sound is the audio graph's. */}
              <PlayheadPreviewStage
                playhead={playheadStore}
                doc={doc}
                playing={playing}
                urlOf={urlOf}
                selectedOverlay={selectedOverlay}
                selectedOverlays={selectedOverlays}
                onSelectOverlay={setSelectedOverlay}
                motionOf={motionOf}
                fontFamilyOf={fontCheck.state === 'ready' ? loadedFontFamilyCss : timelineFontCss}
                showGuides={viewerGuides}
                snap={snap}
                onRenderError={handleRenderError}
                onToggleOverlay={(id) => {
                  clearClipSelection()
                  setSelectedOverlays((previous) =>
                    previous.includes(id)
                      ? previous.filter((candidate) => candidate !== id)
                      : [...previous, id],
                  )
                }}
                onEditOverlayText={(id) => {
                  setSelectedOverlay(id)
                  setTab('text')
                  if (compact) setCompactSheet('left')
                  // The inspector text field mounts on this render; focus it once it exists.
                  requestAnimationFrame(() => {
                    const root = surfaceRef.current
                    if (!root) return
                    const area = Array.from(
                      root.querySelectorAll<HTMLTextAreaElement>('textarea[data-overlay-text]'),
                    ).find((element) => element.dataset.overlayText === id)
                    if (!area) return
                    area.focus()
                    area.select()
                  })
                }}
                onOverlayContextMenu={(overlay, event) => openOverlayMenu(event, overlay)}
                pickingColor={keyPicking}
                onPickColor={(hex) => {
                  setChromaKeyColor(hex)
                  setKeyPicking(false)
                }}
                onOverlayBox={(id, box) => {
                  const base = docRef.current
                  if (!base || overlayLocked(base, id)) return
                  if (!gestureStart.current) gestureStart.current = base
                  // A group drag publishes several boxes in one event; the updater keeps each one.
                  setDoc((previous) => updateOverlay(previous ?? base, id, { box }))
                }}
                onOverlayBoxEnd={() => commitGesture(docRef.current)}
                onOverlayDragCancel={() => {
                  const before = gestureStart.current
                  gestureStart.current = null
                  if (before) setDoc(before)
                }}
              />
              {total === 0 ? (
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-[12px] text-muted-foreground">
                  {t('edit.importToStart')}
                </div>
              ) : null}
              {previewError || fontCheck.state === 'warning' ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col">
                  {previewError ? (
                    <div className="flex items-start gap-1.5 bg-red-600/95 px-2 py-1.5 text-[11px] leading-snug text-white">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 break-words">
                        {t('edit.previewError', { message: previewError })}
                      </span>
                    </div>
                  ) : null}
                  {fontCheck.state === 'warning' ? (
                    <div className="flex items-start gap-1.5 bg-amber-500/95 px-2 py-1.5 text-[11px] leading-snug text-black">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 break-words">
                        {t('edit.previewFontWarning', { message: fontCheck.message ?? '' })}
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div
            data-nle-transport="true"
            className="flex h-12 shrink-0 items-center gap-3 border-t border-border/60 px-3"
          >
            <PlayheadTimecode
              playhead={playheadStore}
              fps={fps}
              className="text-[12px] tabular-nums text-foreground/80"
            />
            <span className="text-[12px] tabular-nums text-muted-foreground">/ {timecode(total, fps)}</span>
            <div className="mx-auto flex items-center gap-1">
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded hover:bg-foreground/[0.06]"
                onClick={() => seekPlayhead(0)}
                title={t('edit.toStart')}
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="grid h-8 w-9 place-items-center rounded bg-foreground text-background hover:bg-foreground/90"
                onClick={() => setPlaying((value) => !value)}
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
              </button>
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded hover:bg-foreground/[0.06]"
                onClick={() => seekPlayhead(total)}
                title={t('edit.toEnd')}
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-muted-foreground">
              <button
                type="button"
                onClick={() => setViewerGuides((value) => !value)}
                aria-pressed={viewerGuides}
                title={t('edit.guides')}
                aria-label={t('edit.guides')}
                className={`grid h-7 w-7 place-items-center rounded hover:bg-foreground/[0.06] ${
                  viewerGuides ? 'bg-foreground/[0.08] text-foreground' : ''
                }`}
              >
                <Grid3x3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={togglePreviewMute}
                className="grid h-7 w-7 place-items-center rounded hover:bg-foreground/[0.06]"
                title={previewVolume > 0 ? t('edit.mute') : t('edit.unmute')}
              >
                {previewVolume > 0 ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(previewVolume * 100)}
                onChange={(event) => {
                  const next = Number(event.target.value) / 100
                  if (next > 0) lastPreviewVolume.current = next
                  setPreviewVolume(next)
                }}
                title={t('edit.volume')}
                className="h-1 w-16 accent-foreground"
              />
              <button
                type="button"
                onClick={toggleFullscreen}
                className="grid h-7 w-7 place-items-center rounded hover:bg-foreground/[0.06]"
                title={isFullscreen ? t('edit.exitFullscreen') : t('edit.fullscreen')}
              >
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Inspector column: the selected clip's transform, effects and transitions. */}
        <div
          data-nle-sheet="right"
          className={
            compact
              ? compactSheet === 'right'
                ? 'absolute inset-2 z-40 flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-strong'
                : 'hidden'
              : `flex ${sideWidth} shrink-0 flex-col border-l border-border/60`
          }
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-1 border-b border-border/60 px-1">
            {INSPECTOR_TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setInspectorTab(entry.id)}
                className={`flex h-12 w-full flex-col items-center justify-center gap-1 rounded-md text-[11px] ${
                  inspectorTab === entry.id
                    ? 'bg-foreground/[0.08] text-foreground'
                    : 'text-muted-foreground hover:bg-foreground/[0.04]'
                }`}
              >
                {entry.icon}
                {t(entry.labelKey)}
              </button>
            ))}
          </div>

          {audioLocked && !selectedMotionOverlay ? (
            <div className="flex flex-1 items-center justify-center px-4 text-center text-[12px] leading-relaxed text-muted-foreground">
              {t('edit.trackLocked')}
            </div>
          ) : inspectorTab === 'adjust' ? (
            <div className="flex min-h-0 flex-1 flex-col">
              {selectedMotionOverlay ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-2 py-2 text-[12px]">
                    <span className="min-w-0 truncate">Motion · {selectedMotionOverlay.componentId}</span>
                    {selectedMotionOverlay.params ? (
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {t('edit.paramCount', { count: Object.keys(selectedMotionOverlay.params).length })}
                      </span>
                    ) : null}
                  </div>
                  <div className="min-h-0 flex-1 space-y-2 overflow-auto px-3 py-2 text-[12px]">
                    <label className="flex items-center gap-2">
                      <span className="w-20 shrink-0 text-muted-foreground">{t('edit.blendMode')}</span>
                      <select
                        value={selectedMotionOverlay.blendMode ?? 'normal'}
                        onChange={(event) => {
                          const currentDoc = docRef.current
                          if (!currentDoc) return
                          commit(
                            updateOverlay(currentDoc, selectedMotionOverlay.id, {
                              blendMode:
                                event.target.value === 'normal'
                                  ? undefined
                                  : (event.target.value as BlendMode),
                            }),
                          )
                        }}
                        className={`${inputClass} min-w-0 flex-1`}
                      >
                        {(Object.keys(BLEND_MODES) as BlendMode[]).map((mode) => (
                          <option key={mode} value={mode}>
                            {t(`edit.blend.${mode}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!selectedMotionManifest ? (
                      <p className="text-muted-foreground">
                        {t('edit.motionManifestMissing', { id: selectedMotionOverlay.componentId })}
                      </p>
                    ) : (
                      declaredMotionParams(selectedMotionManifest).map((def) => {
                        const raw = selectedMotionOverlay.params?.[def.key] ?? def.default
                        const value = raw === undefined || raw === null ? '' : raw
                        const commitValue = (next: unknown) => {
                          const parsed = parseMotionParamValue(def, next)
                          if (parsed.error || parsed.value === undefined) return
                          const currentDoc = docRef.current ?? doc
                          if (overlayLocked(currentDoc, selectedMotionOverlay.id)) {
                            toast.error(t('edit.trackLocked'))
                            return
                          }
                          commit(
                            updateOverlay(currentDoc, selectedMotionOverlay.id, {
                              params: { ...(selectedMotionOverlay.params ?? {}), [def.key]: parsed.value },
                            }),
                          )
                        }
                        const label = def.label ?? def.key
                        if (def.type === 'boolean') {
                          return (
                            <label key={def.key} className="flex items-center gap-1.5 text-muted-foreground">
                              <input
                                type="checkbox"
                                checked={value === true}
                                onChange={(event) => commitValue(event.target.checked)}
                                className="h-3 w-3 accent-foreground"
                              />
                              {label}
                            </label>
                          )
                        }
                        if (def.type === 'enum') {
                          return (
                            <label key={def.key} className="block space-y-1">
                              <span className="block text-muted-foreground">{label}</span>
                              <select
                                value={String(value)}
                                onChange={(event) => commitValue(event.target.value)}
                                className={inputClass}
                              >
                                {(def.options ?? []).map((option) => (
                                  <option key={option} value={option}>{option}</option>
                                ))}
                              </select>
                            </label>
                          )
                        }
                        if (def.type === 'multiline' || def.type === 'list') {
                          return (
                            <label key={def.key} className="block space-y-1">
                              <span className="block text-muted-foreground">{label}</span>
                              <textarea
                                key={`${selectedMotionOverlay.id}-${def.key}-${String(value)}`}
                                defaultValue={def.type === 'list' && Array.isArray(value) ? JSON.stringify(value) : String(value)}
                                rows={def.type === 'list' ? 3 : 2}
                                onBlur={(event) => commitValue(event.target.value)}
                                className="w-full resize-y rounded border border-border/60 bg-transparent px-2 py-1 text-[12px] outline-none focus:border-foreground/40"
                              />
                            </label>
                          )
                        }
                        if (def.type === 'number') {
                          return (
                            <label key={def.key} className="flex items-center gap-2">
                              <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
                              <input
                                key={`${selectedMotionOverlay.id}-${def.key}-${String(value)}`}
                                type="number"
                                min={def.min}
                                max={def.max}
                                step={def.step ?? 0.1}
                                defaultValue={String(value)}
                                onBlur={(event) => commitValue(event.target.value)}
                                className={`${inputClass} min-w-0 flex-1`}
                              />
                            </label>
                          )
                        }
                        if (def.type === 'color') {
                          return (
                            <label key={def.key} className="flex items-center gap-2">
                              <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
                              <input
                                type="color"
                                value={/^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : '#ffffff'}
                                onChange={(event) => commitValue(event.target.value)}
                                className="h-6 w-10 rounded border border-border/60 bg-transparent"
                              />
                              <input
                                key={`${selectedMotionOverlay.id}-${def.key}-${String(value)}`}
                                defaultValue={String(value)}
                                onBlur={(event) => commitValue(event.target.value)}
                                className={`${inputClass} min-w-0 flex-1`}
                              />
                            </label>
                          )
                        }
                        return (
                          <label key={def.key} className="flex items-center gap-2">
                            <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
                            <input
                              key={`${selectedMotionOverlay.id}-${def.key}-${String(value)}`}
                              defaultValue={String(value)}
                              onBlur={(event) => commitValue(event.target.value)}
                              className={`${inputClass} min-w-0 flex-1`}
                            />
                          </label>
                        )
                      })
                    )}
                  </div>
                </div>
              ) : audioClip ? (
                <>
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-2 py-2 text-[12px]">
                    <span className="min-w-0 truncate" title={audioClip.src}>
                      {nameOf(audioClip.src)}
                    </span>
                    <button
                      type="button"
                      onClick={resetTransform}
                      className="shrink-0 rounded border border-border/60 px-1.5 py-0.5 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.resetTransform')}
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 space-y-2 overflow-auto px-3 py-2 text-[12px]">
                    <div className="flex items-center gap-2">
                      <span className="w-16 shrink-0 text-muted-foreground">{t('edit.blendMode')}</span>
                      <select
                        value={audioClip.blendMode ?? 'normal'}
                        onChange={(event) => {
                          const currentDoc = docRef.current
                          if (!currentDoc || !audioClip) return
                          commit(
                            setClipBlendMode(
                              currentDoc,
                              audioClip.id,
                              event.target.value === 'normal'
                                ? undefined
                                : (event.target.value as BlendMode),
                            ),
                          )
                        }}
                        className={inputClass}
                      >
                        {(Object.keys(BLEND_MODES) as BlendMode[]).map((mode) => (
                          <option key={mode} value={mode}>
                            {t(`edit.blend.${mode}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                    {takeSourcesOf(audioClip).length > 1 || assets.length > 0 ? (
                      <div className="space-y-1 rounded border border-border/50 p-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">{t('edit.takes')}</span>
                          <select
                            value=""
                            onChange={(event) => {
                              const src = event.target.value
                              if (!src) return
                              addTake(src)
                            }}
                            className={`${inputClass} w-24`}
                          >
                            <option value="">{t('edit.addTake')}</option>
                            {assets
                              .filter(
                                (asset) =>
                                  !takeSourcesOf(audioClip).some(
                                    (src) => absolute(workspaceRoot, src) === asset,
                                  ),
                              )
                              .map((asset) => (
                                <option key={asset} value={asset}>
                                  {nameOf(asset)}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          {takeSourcesOf(audioClip).map((src) => {
                            const active = src === audioClip.src
                            return (
                              <div
                                key={src}
                                className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] ${
                                  active
                                    ? 'border-foreground/50 bg-foreground/[0.06]'
                                    : 'border-border/50'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => switchTake(src)}
                                  disabled={active}
                                  title={src}
                                  className="min-w-0 flex-1 truncate text-left disabled:cursor-default"
                                >
                                  {nameOf(src)}
                                </button>
                                {active ? (
                                  <span className="shrink-0 text-muted-foreground">
                                    {t('edit.takeActive')}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => removeTake(src)}
                                    title={t('edit.takeRemove')}
                                    className="shrink-0 text-muted-foreground hover:text-foreground"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ) : null}
                    {audioClip.generation ? (
                      <div className="space-y-1 rounded border border-border/50 p-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">{t('edit.generation')}</span>
                          <button
                            type="button"
                            onClick={clearGeneration}
                            className="text-[11px] text-muted-foreground hover:underline"
                          >
                            {t('edit.clear')}
                          </button>
                        </div>
                        {audioClip.generation.model ? (
                          <div className="truncate text-[11px]" title={audioClip.generation.model}>
                            <span className="text-muted-foreground">
                              {t('edit.generationModel')}
                            </span>{' '}
                            {audioClip.generation.model}
                          </div>
                        ) : null}
                        {audioClip.generation.prompt ? (
                          <div className="max-h-24 overflow-auto whitespace-pre-wrap text-[11px] leading-snug">
                            {audioClip.generation.prompt}
                          </div>
                        ) : null}
                        {audioClip.generation.params &&
                        Object.keys(audioClip.generation.params).length > 0 ? (
                          <div
                            className="truncate font-mono text-[11px] text-muted-foreground"
                            title={JSON.stringify(audioClip.generation.params)}
                          >
                            {JSON.stringify(audioClip.generation.params)}
                          </div>
                        ) : null}
                        {audioClip.generation.references?.length ? (
                          <div
                            className="truncate text-[11px] text-muted-foreground"
                            title={audioClip.generation.references.join(', ')}
                          >
                            {t('edit.generationReferences')}:{' '}
                            {audioClip.generation.references.map((ref) => nameOf(ref)).join(', ')}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {/* Clip markers: notes pinned to source time, independent of where the clip sits. */}
                    <div className="space-y-1 rounded border border-border/50 p-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">{t('edit.clipMarkers')}</span>
                        <button
                          type="button"
                          onClick={addMarkerAtPlayhead}
                          className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                        >
                          + {t('edit.clipMarkerAdd')}
                        </button>
                      </div>
                      {clipMarkersOf(audioClip).length > 0 ? (
                        <div className="space-y-1">
                          {clipMarkersOf(audioClip).map((marker) => (
                            <div key={marker.id} className="space-y-1 rounded border border-border/50 p-1">
                              <div className="flex items-center gap-1">
                                <select
                                  value={marker.color ?? ''}
                                  onChange={(event) =>
                                    changeClipMarker(marker.id, {
                                      color:
                                        event.target.value === ''
                                          ? null
                                          : (event.target.value as ClipMarkerColor),
                                    })
                                  }
                                  className={`${inputClass} w-16`}
                                  title={t('edit.clipMarkerColor')}
                                >
                                  <option value="">{t('edit.clipMarkerNoColor')}</option>
                                  {CLIP_MARKER_COLORS.map((color) => (
                                    <option key={color} value={color}>
                                      {t(`edit.markerColor.${color}`)}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min={0}
                                  step={0.1}
                                  key={`${marker.id}-${marker.time}`}
                                  defaultValue={marker.time}
                                  onBlur={(event) => {
                                    const value = Number(event.target.value)
                                    if (Number.isFinite(value) && value >= 0 && value !== marker.time) {
                                      changeClipMarker(marker.id, { time: value })
                                    }
                                  }}
                                  className={`${inputClass} w-14`}
                                  title={t('edit.clipMarkerTime')}
                                />
                                <input
                                  type="number"
                                  min={0}
                                  step={0.1}
                                  key={`${marker.id}-d-${marker.duration ?? ''}`}
                                  defaultValue={marker.duration ?? ''}
                                  placeholder="—"
                                  onBlur={(event) => {
                                    const raw = event.target.value.trim()
                                    const next = raw === '' ? null : Number(raw)
                                    if (next !== null && (!Number.isFinite(next) || next <= 0)) return
                                    if (next !== (marker.duration ?? null)) {
                                      changeClipMarker(marker.id, { duration: next })
                                    }
                                  }}
                                  className={`${inputClass} w-14`}
                                  title={t('edit.clipMarkerDuration')}
                                />
                                <input
                                  type="text"
                                  key={`${marker.id}-n-${marker.name ?? ''}`}
                                  defaultValue={marker.name ?? ''}
                                  placeholder={t('edit.clipMarkerName')}
                                  onBlur={(event) => {
                                    const value = event.target.value.trim()
                                    if (value !== (marker.name ?? '')) {
                                      changeClipMarker(marker.id, { name: value || null })
                                    }
                                  }}
                                  className={`${inputClass} min-w-0 flex-1`}
                                />
                                <button
                                  type="button"
                                  onClick={() => removeMarkerOfClip(marker.id)}
                                  title={t('edit.clipMarkerRemove')}
                                  className="shrink-0 text-muted-foreground hover:text-foreground"
                                >
                                  ×
                                </button>
                              </div>
                              <input
                                type="text"
                                key={`${marker.id}-c-${marker.comment ?? ''}`}
                                defaultValue={marker.comment ?? ''}
                                placeholder={t('edit.clipMarkerComment')}
                                onBlur={(event) => {
                                  const value = event.target.value.trim()
                                  if (value !== (marker.comment ?? '')) {
                                    changeClipMarker(marker.id, { comment: value || null })
                                  }
                                }}
                                className={`${inputClass} w-full`}
                              />
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <ClipSlider
                      label={t('edit.positionX')}
                      value={editTransform.x}
                      min={-1}
                      max={1}
                      step={0.01}
                      display={`${Math.round(editTransform.x * 100)}%`}
                      onChange={(value) => updateClipVisual({ x: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.positionY')}
                      value={editTransform.y}
                      min={-1}
                      max={1}
                      step={0.01}
                      display={`${Math.round(editTransform.y * 100)}%`}
                      onChange={(value) => updateClipVisual({ y: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.scale')}
                      value={editTransform.scale}
                      min={0.05}
                      max={4}
                      step={0.01}
                      display={`${Math.round(editTransform.scale * 100)}%`}
                      onChange={(value) => updateClipVisual({ scale: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.rotation')}
                      value={editTransform.rotation}
                      min={-180}
                      max={180}
                      step={1}
                      display={`${Math.round(editTransform.rotation)}°`}
                      onChange={(value) => updateClipVisual({ rotation: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.radius')}
                      value={editTransform.radius}
                      min={0}
                      max={0.5}
                      step={0.01}
                      display={`${Math.round(editTransform.radius * 100)}%`}
                      onChange={(value) => updateClipVisual({ radius: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.opacity')}
                      value={editOpacity}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(editOpacity * 100)}%`}
                      onChange={(value) => updateClipVisual({ opacity: value })}
                      onCommit={commitClipVisual}
                    />
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-muted-foreground">{t('edit.flipX')}</span>
                      <button
                        type="button"
                        onClick={() => updateClipVisual({ flipX: editTransform.flipX !== true })}
                        className={`h-6 rounded border px-2 text-[11px] ${
                          editTransform.flipX
                            ? 'border-foreground/60 bg-foreground/[0.08]'
                            : 'border-border/60 hover:bg-foreground/[0.05]'
                        }`}
                      >
                        {t('edit.flipX')}
                      </button>
                    </div>
                    {/* Cropping is a window onto the source: the picture is fitted as if the crop
                        were the frame, so a 4:3 window of a 16:9 clip fills a 4:3 composition. */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-muted-foreground">{t('edit.crop')}</span>
                      <button
                        type="button"
                        onClick={toggleCrop}
                        className={`h-6 rounded border px-2 text-[11px] ${
                          audioClip.crop
                            ? 'border-foreground/60 bg-foreground/[0.08]'
                            : 'border-border/60 hover:bg-foreground/[0.05]'
                        }`}
                      >
                        {audioClip.crop ? t('edit.cropClear') : t('edit.cropEnable')}
                      </button>
                    </div>
                    {audioClip.crop ? (
                      <>
                        <ClipSlider
                          label={t('edit.cropX')}
                          value={audioClip.crop.x}
                          min={0}
                          max={0.9}
                          step={0.01}
                          display={`${Math.round(audioClip.crop.x * 100)}%`}
                          onChange={(value) => updateCrop({ x: value })}
                          onCommit={commitClipVisual}
                        />
                        <ClipSlider
                          label={t('edit.cropY')}
                          value={audioClip.crop.y}
                          min={0}
                          max={0.9}
                          step={0.01}
                          display={`${Math.round(audioClip.crop.y * 100)}%`}
                          onChange={(value) => updateCrop({ y: value })}
                          onCommit={commitClipVisual}
                        />
                        <ClipSlider
                          label={t('edit.cropWidth')}
                          value={audioClip.crop.w}
                          min={0.1}
                          max={1}
                          step={0.01}
                          display={`${Math.round(audioClip.crop.w * 100)}%`}
                          onChange={(value) => updateCrop({ w: value })}
                          onCommit={commitClipVisual}
                        />
                        <ClipSlider
                          label={t('edit.cropHeight')}
                          value={audioClip.crop.h}
                          min={0.1}
                          max={1}
                          step={0.01}
                          display={`${Math.round(audioClip.crop.h * 100)}%`}
                          onChange={(value) => updateCrop({ h: value })}
                          onCommit={commitClipVisual}
                        />
                      </>
                    ) : null}
                    {/* A shape mask over the picture: coordinates are fractions of the frame, so it
                        stays put while the clip moves underneath it. Feather and expansion are in
                        composition pixels; the preview and the export paint the same mask. */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-muted-foreground">{t('edit.mask')}</span>
                      <button
                        type="button"
                        onClick={() => (selectedMask ? removeMask() : addMask('rectangle'))}
                        className={`h-6 rounded border px-2 text-[11px] ${
                          selectedMask
                            ? 'border-foreground/60 bg-foreground/[0.08]'
                            : 'border-border/60 hover:bg-foreground/[0.05]'
                        }`}
                      >
                        {selectedMask ? t('edit.maskClear') : t('edit.maskAdd')}
                      </button>
                    </div>
                    {audioClip && selectedMask && selectedMaskAt ? (
                      <>
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              ['rectangle', 'edit.maskRectangle'],
                              ['ellipse', 'edit.maskEllipse'],
                              ['polygon', 'edit.maskPolygon'],
                            ] as const
                          ).map(([shape, label]) => (
                            <button
                              key={shape}
                              type="button"
                              onClick={() => addMask(shape)}
                              className={`h-6 rounded border px-2 text-[11px] ${
                                selectedMask.shape === shape
                                  ? 'border-foreground/60 bg-foreground/[0.08]'
                                  : 'border-border/60 hover:bg-foreground/[0.05]'
                              }`}
                            >
                              {t(label)}
                            </button>
                          ))}
                          <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            {t('edit.maskCombine')}
                            <select
                              value={selectedMask.combine ?? (selectedMask.inverted ? 'subtract' : 'add')}
                              onChange={(event) => commit(setMask(docRef.current ?? doc, {
                                clipId: audioClip.id,
                                combine: event.target.value as MaskCombine,
                              }))}
                              className="h-6 rounded border border-border/60 bg-transparent px-1 text-[11px]"
                            >
                              <option value="add">{t('edit.maskCombineAdd')}</option>
                              <option value="subtract">{t('edit.maskCombineSubtract')}</option>
                              <option value="intersect">{t('edit.maskCombineIntersect')}</option>
                            </select>
                          </label>
                        </div>
                        {selectedMask.shape === 'polygon' ? (
                          <div className="space-y-1">
                            <span className="text-[11px] text-muted-foreground">{t('edit.maskPoints')}</span>
                            <textarea
                              key={`mask-points-${selectedMask.id}-${JSON.stringify(selectedMask.points ?? [])}`}
                              defaultValue={(selectedMask.points ?? [])
                                .map((point) => `${point.x.toFixed(3)}, ${point.y.toFixed(3)}`)
                                .join('\n')}
                              onBlur={(event) => {
                                const points = event.target.value
                                  .split('\n')
                                  .map((line) => line.split(/[,，\s]+/).map(Number))
                                  .filter((pair) => pair.length >= 2 && pair.slice(0, 2).every(Number.isFinite))
                                  .map(([x, y]) => ({
                                    x: Math.min(1, Math.max(0, x!)),
                                    y: Math.min(1, Math.max(0, y!)),
                                  }))
                                const current = docRef.current
                                if (current && points.length >= 3) {
                                  commit(setMask(current, { clipId: audioClip.id, points }))
                                }
                              }}
                              rows={3}
                              placeholder={t('edit.maskPointsHint')}
                              className="w-full resize-none rounded border border-border/60 bg-transparent px-1.5 py-1 font-mono text-[11px] leading-relaxed outline-none focus:border-foreground/40"
                            />
                          </div>
                        ) : null}
                        {/* A tracked box is a mask with two or more keyframes: pin the box here,
                            move the playhead, drag again. Times are clip-local. */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={recordMaskKeyframe}
                            className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                          >
                            {t('edit.maskAddKeyframe')}
                          </button>
                          {selectedMask.keyframes?.length ? (
                            <>
                              <button
                                type="button"
                                onClick={clearMaskAnimation}
                                className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                              >
                                {t('edit.maskClearAnimation')}
                              </button>
                              <span className="text-[11px] tabular-nums text-muted-foreground">
                                {t('edit.maskKeyframeCount', {
                                  count: selectedMask.keyframes.length,
                                })}
                              </span>
                            </>
                          ) : null}
                        </div>
                        {maskKeyframes.length ? (
                          <>
                            <div className="flex flex-wrap items-center gap-1">
                              {maskKeyframes.map((frame) => (
                                <span
                                  key={frame.time}
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] tabular-nums ${
                                    Math.abs(frame.time - maskLocal) <= 0.02
                                      ? 'border-foreground/60 bg-foreground/[0.08]'
                                      : 'border-border/60'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => seekPlayhead(audioClip.start + frame.time)}
                                  >
                                    {frame.time.toFixed(2)}s
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeMaskKeyframeAt(frame.time)}
                                    title={t('edit.keyframeRemove')}
                                    className="text-muted-foreground hover:text-foreground"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-16 shrink-0 text-muted-foreground">
                                {t('edit.maskEasing')}
                              </span>
                              <select
                                value={maskKeyframeAt?.easing ?? 'linear'}
                                disabled={!maskKeyframeAt}
                                onChange={(event) => changeMaskEasing(event.target.value as KeyframeEasing)}
                                className={inputClass}
                              >
                                {(Object.keys(KEYFRAME_EASINGS) as KeyframeEasing[]).map((easing) => (
                                  <option key={easing} value={easing}>
                                    {t(`edit.easing.${easing}`)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </>
                        ) : null}
                        <ClipSlider
                          label={t('edit.maskX')}
                          value={selectedMaskAt.x}
                          min={0}
                          max={Math.max(0, 1 - selectedMaskAt.width)}
                          step={0.01}
                          display={`${Math.round(selectedMaskAt.x * 100)}%`}
                          onChange={(value) => updateMask({ x: value })}
                          onCommit={commitMask}
                        />
                        <ClipSlider
                          label={t('edit.maskY')}
                          value={selectedMaskAt.y}
                          min={0}
                          max={Math.max(0, 1 - selectedMaskAt.height)}
                          step={0.01}
                          display={`${Math.round(selectedMaskAt.y * 100)}%`}
                          onChange={(value) => updateMask({ y: value })}
                          onCommit={commitMask}
                        />
                        <ClipSlider
                          label={t('edit.maskWidth')}
                          value={selectedMaskAt.width}
                          min={0.05}
                          max={1 - selectedMaskAt.x}
                          step={0.01}
                          display={`${Math.round(selectedMaskAt.width * 100)}%`}
                          onChange={(value) => updateMask({ width: value })}
                          onCommit={commitMask}
                        />
                        <ClipSlider
                          label={t('edit.maskHeight')}
                          value={selectedMaskAt.height}
                          min={0.05}
                          max={1 - selectedMaskAt.y}
                          step={0.01}
                          display={`${Math.round(selectedMaskAt.height * 100)}%`}
                          onChange={(value) => updateMask({ height: value })}
                          onCommit={commitMask}
                        />
                        <ClipSlider
                          label={t('edit.maskFeather')}
                          value={selectedMaskAt.feather}
                          min={0}
                          max={200}
                          step={1}
                          display={`${Math.round(selectedMaskAt.feather)}px`}
                          onChange={(value) => updateMask({ feather: value })}
                          onCommit={commitMask}
                        />
                        <ClipSlider
                          label={t('edit.maskExpansion')}
                          value={selectedMaskAt.expansion}
                          min={-200}
                          max={200}
                          step={1}
                          display={`${Math.round(selectedMaskAt.expansion)}px`}
                          onChange={(value) => updateMask({ expansion: value })}
                          onCommit={commitMask}
                        />
                        <ClipSlider
                          label={t('edit.maskOpacity')}
                          value={selectedMaskAt.opacity}
                          min={0}
                          max={1}
                          step={0.01}
                          display={`${Math.round(selectedMaskAt.opacity * 100)}%`}
                          onChange={(value) => updateMask({ opacity: value })}
                          onCommit={commitMask}
                        />
                      </>
                    ) : null}
                    {/* A held frame: the picture stops for a few seconds, the timeline grows by
                        that much, and the still is silent. */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <span className="w-16 shrink-0 text-muted-foreground">
                        {t('edit.freezeFrame')}
                      </span>
                      <input
                        type="number"
                        min={0.1}
                        step={0.1}
                        value={freezeSeconds}
                        onChange={(event) => setFreezeSeconds(event.target.value)}
                        className={`${inputClass} w-14`}
                      />
                      <span className="shrink-0 text-[11px] text-muted-foreground">s</span>
                      <button
                        type="button"
                        onClick={insertFreezeAtPlayhead}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        {t('edit.freezeInsert')}
                      </button>
                    </div>
                    {/* Placement over time. Off, the sliders above are the clip's one look; on,
                        each slider writes a keyframe at the playhead. */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-muted-foreground">{t('edit.keyframes')}</span>
                      <button
                        type="button"
                        onClick={toggleKeyframes}
                        className={`h-6 rounded border px-2 text-[11px] ${
                          clipKeyframes.length
                            ? 'border-foreground/60 bg-foreground/[0.08]'
                            : 'border-border/60 hover:bg-foreground/[0.05]'
                        }`}
                      >
                        {clipKeyframes.length ? t('edit.keyframesOff') : t('edit.keyframesOn')}
                      </button>
                    </div>
                    {clipKeyframes.length ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {clipKeyframes.map((frame) => (
                          <span
                            key={frame.time}
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] tabular-nums ${
                              Math.abs(frame.time - clipLocal) <= 0.02
                                ? 'border-foreground/60 bg-foreground/[0.08]'
                                : 'border-border/60'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => seekPlayhead(audioClip.start + frame.time)}
                              className="tabular-nums"
                            >
                              {frame.time.toFixed(2)}s
                            </button>
                            <button
                              type="button"
                              onClick={() => removeKeyframeAt(frame.time)}
                              title={t('edit.keyframeRemove')}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {clipKeyframes.length ? (
                      <div className="flex items-center gap-1.5 text-[12px]">
                        <span className="w-16 shrink-0 text-muted-foreground">
                          {t('edit.keyframeEasing')}
                        </span>
                        <select
                          value={easingFrame?.easing ?? 'linear'}
                          onChange={(event) => changeEasing(event.target.value as KeyframeEasing)}
                          className={inputClass}
                        >
                          {(Object.keys(KEYFRAME_EASINGS) as KeyframeEasing[]).map((easing) => (
                            <option key={easing} value={easing}>
                              {t(`edit.easing.${easing}`)}
                            </option>
                          ))}
                        </select>
                        <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                          {t('edit.keyframeEasingHint')}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-center gap-1.5 pt-1">
                      <span className="w-16 shrink-0 text-muted-foreground">
                        {t('edit.clipAnimation')}
                      </span>
                      <select
                        value=""
                        onChange={(event) => {
                          const value = event.target.value
                          if (value === 'none') applyClipAnimationPreset(null)
                          else if (value) applyClipAnimationPreset(value as ClipAnimationPreset)
                        }}
                        className={inputClass}
                      >
                        <option value="">{t('edit.clipAnimationChoose')}</option>
                        {(Object.keys(CLIP_ANIMATION_PRESETS) as ClipAnimationPreset[]).map((preset) => (
                          <option key={preset} value={preset}>
                            {t(`edit.clipAnimationPreset.${preset}`)}
                          </option>
                        ))}
                        <option value="none">{t('edit.clipAnimationNone')}</option>
                      </select>
                    </div>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {t('edit.keyframesHint')}
                    </p>
                    {/* Speed changes the picture and its own sound together; stills and held
                        frames have no rate, so the row is only there for time-based media. */}
                    {!IMAGE.test(audioClip.src) && !audioClip.freeze ? (
                      <div className="flex items-center gap-1.5 pt-1 text-[12px]">
                        <span className="w-16 shrink-0 text-muted-foreground">{t('edit.speed')}</span>
                        {[0.5, 1, 1.5, 2, 4].map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => changeSpeed(rate)}
                            className={`h-6 rounded border px-1.5 text-[11px] tabular-nums ${
                              Math.abs(clipSpeed(audioClip) - rate) < 1e-6
                                ? 'border-foreground/60 bg-foreground/[0.08]'
                                : 'border-border/60 hover:bg-foreground/[0.05]'
                            }`}
                          >
                            {rate}x
                          </button>
                        ))}
                        <input
                          key={`speed-${audioClip.id}-${audioClip.speed ?? 1}`}
                          type="number"
                          min={MIN_SPEED}
                          max={MAX_SPEED}
                          step={0.1}
                          defaultValue={clipSpeed(audioClip)}
                          onBlur={(event) => changeSpeed(Number(event.target.value))}
                          className={`${inputClass} w-14`}
                        />
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <button
                        type="button"
                        onClick={duplicateSelectedClip}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        {t('edit.duplicateClip')}
                      </button>
                      <button
                        type="button"
                        onClick={rippleDeleteSelectedClip}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        {t('edit.rippleDelete')}
                      </button>
                      <button
                        type="button"
                        onClick={closeSelectedGap}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        {t('edit.closeGap')}
                      </button>
                      <button
                        type="button"
                        onClick={removeAllGaps}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        {t('edit.removeGaps')}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center px-4 text-center text-[12px] leading-relaxed text-muted-foreground">
                  {t('edit.selectClip')}
                </div>
              )}
            </div>
          ) : inspectorTab === 'effects' ? (
            audioClip ? (
              <div className="min-h-0 flex-1 space-y-3 overflow-auto px-3 py-2 text-[12px]">
                <div className="truncate text-muted-foreground" title={audioClip.src}>
                  {nameOf(audioClip.src)}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(Object.keys(EFFECT_PRESETS) as EffectPreset[]).map((preset) => {
                    const active = (audioClip.effect?.preset ?? 'none') === preset
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyEffectPreset(preset)}
                        className={`h-7 rounded-md border px-2 ${
                          active
                            ? 'border-foreground/60 bg-foreground/[0.08]'
                            : 'border-border/60 hover:bg-foreground/[0.05]'
                        }`}
                      >
                        {t(`edit.effectPreset.${preset}`)}
                      </button>
                    )
                  })}
                </div>
                {EFFECT_SLIDERS.map((slider) => (
                  <ClipSlider
                    key={slider.key}
                    label={t(slider.label)}
                    value={effectValues[slider.key]}
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    display={slider.display(effectValues[slider.key])}
                    onChange={(value) => updateEffect(slider.key, value)}
                    onCommit={commitClipVisual}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => applyEffectPreset('none')}
                  className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                >
                  {t('edit.effectReset')}
                </button>

                {/* Regional blur/mosaic: hide a watermark or logo without touching the grade. */}
                <div className="h-px bg-border/60" />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('edit.regionBlur')}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={addRegion}
                      className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.regionAdd')}
                    </button>
                    {effectRegions.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          writeRegions([])
                          commitRegions()
                        }}
                        className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        {t('edit.regionClear')}
                      </button>
                    ) : null}
                  </div>
                </div>
                {effectRegions.map((region, index) => (
                  <div
                    key={index}
                    className="space-y-1 rounded border border-border/60 bg-foreground/[0.02] p-1.5"
                  >
                    <div className="flex items-center gap-1">
                      <select
                        value={region.mode}
                        onChange={(event) => {
                          updateRegion(index, { mode: event.target.value as BlurRegion['mode'] })
                          commitRegions()
                        }}
                        className={inputClass}
                      >
                        <option value="blur">{t('edit.regionBlurMode')}</option>
                        <option value="mosaic">{t('edit.regionMosaicMode')}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => removeRegion(index)}
                        className="ml-auto h-6 rounded border border-border/60 px-1.5 text-[11px] hover:bg-foreground/[0.05]"
                      >
                        ×
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          ['x', 'edit.regionX'],
                          ['y', 'edit.regionY'],
                          ['w', 'edit.regionW'],
                          ['h', 'edit.regionH'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
                          <span>{t(label)}</span>
                          <input
                            type="number"
                            min={0}
                            max={1}
                            step={0.01}
                            value={Number(region[key].toFixed(2))}
                            onChange={(event) => updateRegion(index, { [key]: Number(event.target.value) })}
                            onBlur={commitRegions}
                            className={inputClass}
                          />
                        </label>
                      ))}
                    </div>
                    <ClipSlider
                      label={t('edit.regionStrength')}
                      value={region.strength}
                      min={1}
                      max={60}
                      step={1}
                      display={`${Math.round(region.strength)}px`}
                      onChange={(value) => updateRegion(index, { strength: value })}
                      onCommit={commitRegions}
                    />
                  </div>
                ))}

                {/* Chroma key: cut the screen colour to transparent so lower tracks show through. */}
                <div className="h-px bg-border/60" />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('edit.chromaKey')}</span>
                  {chromaKey ? (
                    <button
                      type="button"
                      onClick={clearChromaKey}
                      className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.chromaKeyClear')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={enableChromaKey}
                      className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.chromaKeyEnable')}
                    </button>
                  )}
                </div>
                {chromaKey ? (
                  <>
                    <div className="flex flex-wrap items-center gap-1">
                      {CHROMA_KEY_COLORS.map((option) => {
                        const active = chromaKey.color === option.color
                        return (
                          <button
                            key={option.color}
                            type="button"
                            onClick={() => setChromaKeyColor(option.color)}
                            className={`flex h-7 items-center gap-1.5 rounded-md border px-2 ${
                              active
                                ? 'border-foreground/60 bg-foreground/[0.08]'
                                : 'border-border/60 hover:bg-foreground/[0.05]'
                            }`}
                          >
                            <span
                              aria-hidden
                              className="inline-block h-3 w-3 rounded-sm ring-1 ring-white/20"
                              style={{ background: option.color }}
                            />
                            {t(option.labelKey)}
                          </button>
                        )
                      })}
                      <input
                        type="color"
                        aria-label={t('edit.color')}
                        value={chromaKey.color}
                        onChange={(event) => updateChromaKey({ color: event.target.value })}
                        onBlur={commitChromaKey}
                        className="h-7 w-8 cursor-pointer rounded border border-border/60 bg-transparent p-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => setKeyPicking((previous) => !previous)}
                        className={`h-7 rounded-md border px-2 ${
                          keyPicking
                            ? 'border-foreground/60 bg-foreground/[0.08]'
                            : 'border-border/60 hover:bg-foreground/[0.05]'
                        }`}
                      >
                        {keyPicking ? t('edit.chromaKeyPickCancel') : t('edit.chromaKeyPick')}
                      </button>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {chromaKey.color}
                      </span>
                    </div>
                    <ClipSlider
                      label={t('edit.chromaSimilarity')}
                      value={chromaKey.similarity}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(chromaKey.similarity * 100)}%`}
                      onChange={(value) => updateChromaKey({ similarity: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.chromaSoftness')}
                      value={chromaKey.softness}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(chromaKey.softness * 100)}%`}
                      onChange={(value) => updateChromaKey({ softness: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.chromaSpill')}
                      value={chromaKey.spill}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(chromaKey.spill * 100)}%`}
                      onChange={(value) => updateChromaKey({ spill: value })}
                      onCommit={commitClipVisual}
                    />
                  </>
                ) : null}

                {/* Sticker outline: a stroke behind the visible silhouette (after the key cut). */}
                <div className="h-px bg-border/60" />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('edit.outline')}</span>
                  {outline ? (
                    <button
                      type="button"
                      onClick={clearOutline}
                      className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.outlineClear')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={enableOutline}
                      className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05]"
                    >
                      {t('edit.outlineEnable')}
                    </button>
                  )}
                </div>
                {outline ? (
                  <>
                    <div className="flex flex-wrap items-center gap-1">
                      {OUTLINE_COLORS.map((option) => {
                        const active = outline.color === option.color
                        return (
                          <button
                            key={option.color}
                            type="button"
                            onClick={() => setOutlineColor(option.color)}
                            className={`flex h-7 items-center gap-1.5 rounded-md border px-2 ${
                              active
                                ? 'border-foreground/60 bg-foreground/[0.08]'
                                : 'border-border/60 hover:bg-foreground/[0.05]'
                            }`}
                          >
                            <span
                              aria-hidden
                              className="inline-block h-3 w-3 rounded-sm ring-1 ring-white/20"
                              style={{ background: option.color }}
                            />
                            {t(option.labelKey)}
                          </button>
                        )
                      })}
                      <input
                        type="color"
                        aria-label={t('edit.color')}
                        value={outline.color}
                        onChange={(event) => updateOutline({ color: event.target.value })}
                        onBlur={commitOutline}
                        className="h-7 w-8 cursor-pointer rounded border border-border/60 bg-transparent p-0.5"
                      />
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {outline.color}
                      </span>
                    </div>
                    <ClipSlider
                      label={t('edit.outlineWidth')}
                      value={outline.width}
                      min={1}
                      max={OUTLINE_MAX_WIDTH}
                      step={1}
                      display={`${Math.round(outline.width)}px`}
                      onChange={(value) => updateOutline({ width: value })}
                      onCommit={commitClipVisual}
                    />
                  </>
                ) : null}

                {/* The same tab carries the clip's own sound: presets, a low cut / high cut, three
                    bands and a compressor. Preview and export build the same WebAudio chain. */}
                <div className="h-px bg-border/60" />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('edit.audioTone')}</span>
                  <button
                    type="button"
                    disabled={!audioClip.audioEffect}
                    onClick={() => applyAudioPreset(null)}
                    className="h-6 rounded border border-border/60 px-2 text-[11px] hover:bg-foreground/[0.05] disabled:opacity-40"
                  >
                    {t('edit.audioToneReset')}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {AUDIO_EFFECT_PRESET_IDS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyAudioPreset(preset)}
                      className={`h-7 rounded-md border px-2 text-[11px] ${
                        audioPreset === preset
                          ? 'border-foreground/60 bg-foreground/[0.08]'
                          : 'border-border/60 hover:bg-foreground/[0.05]'
                      }`}
                    >
                      {t(`edit.audioPreset.${preset}`)}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={audioEffectValues.normalize}
                      onChange={() => commitAudioEffect({ normalize: !audioEffectValues.normalize })}
                      className="h-3 w-3 accent-foreground"
                    />
                    {t('edit.normalize')}
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={audioEffectValues.denoise}
                      onChange={() => commitAudioEffect({ denoise: !audioEffectValues.denoise })}
                      className="h-3 w-3 accent-foreground"
                    />
                    {t('edit.denoise')}
                  </label>
                </div>
                <div className="flex items-center gap-2 text-[12px]">
                  <span className="w-16 shrink-0 text-muted-foreground">{t('edit.highpass')}</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    step={10}
                    defaultValue={audioEffectValues.highpass}
                    key={`highpass-${audioClip.id}-${audioEffectValues.highpass}`}
                    onBlur={(event) =>
                      commitAudioEffect({ highpass: Math.min(500, Math.max(0, Number(event.target.value) || 0)) })
                    }
                    className={`${inputClass} w-16`}
                  />
                  <span className="text-[11px] text-muted-foreground">Hz · 0 = {t('edit.off')}</span>
                </div>
                <div className="flex items-center gap-2 text-[12px]">
                  <span className="w-16 shrink-0 text-muted-foreground">{t('edit.lowpass')}</span>
                  <input
                    type="number"
                    min={0}
                    max={20000}
                    step={100}
                    defaultValue={audioEffectValues.lowpass}
                    key={`lowpass-${audioClip.id}-${audioEffectValues.lowpass}`}
                    onBlur={(event) =>
                      commitAudioEffect({ lowpass: Math.min(20000, Math.max(0, Number(event.target.value) || 0)) })
                    }
                    className={`${inputClass} w-16`}
                  />
                  <span className="text-[11px] text-muted-foreground">Hz · 0 = {t('edit.off')}</span>
                </div>
                {(
                  [
                    ['bass', 'edit.bass'],
                    ['mid', 'edit.mid'],
                    ['treble', 'edit.treble'],
                  ] as const
                ).map(([key, label]) => (
                  <ClipSlider
                    key={key}
                    label={t(label)}
                    value={audioEffectValues[key]}
                    min={-12}
                    max={12}
                    step={0.5}
                    display={`${audioEffectValues[key] > 0 ? '+' : ''}${audioEffectValues[key].toFixed(1)}dB`}
                    onChange={(value) => updateAudioEffect({ [key]: value })}
                    onCommit={commitClipVisual}
                  />
                ))}
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{t('edit.compress')}</span>
                  <input
                    type="checkbox"
                    checked={audioEffectValues.compress}
                    onChange={() => commitAudioEffect({ compress: !audioEffectValues.compress })}
                    className="h-3 w-3 accent-foreground"
                  />
                </div>
                {audioEffectValues.compress ? (
                  <>
                    <ClipSlider
                      label={t('edit.compressThreshold')}
                      value={audioEffectValues.threshold}
                      min={-60}
                      max={0}
                      step={1}
                      display={`${Math.round(audioEffectValues.threshold)} dB`}
                      onChange={(value) => updateAudioEffect({ threshold: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.compressRatio')}
                      value={audioEffectValues.ratio}
                      min={1}
                      max={20}
                      step={0.5}
                      display={`${audioEffectValues.ratio.toFixed(1)}:1`}
                      onChange={(value) => updateAudioEffect({ ratio: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.compressAttack')}
                      value={audioEffectValues.attack}
                      min={0}
                      max={1}
                      step={0.001}
                      display={`${Math.round(audioEffectValues.attack * 1000)} ms`}
                      onChange={(value) => updateAudioEffect({ attack: value })}
                      onCommit={commitClipVisual}
                    />
                    <ClipSlider
                      label={t('edit.compressRelease')}
                      value={audioEffectValues.release}
                      min={0}
                      max={2}
                      step={0.01}
                      display={`${Math.round(audioEffectValues.release * 1000)} ms`}
                      onChange={(value) => updateAudioEffect({ release: value })}
                      onCommit={commitClipVisual}
                    />
                  </>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center px-4 text-center text-[12px] leading-relaxed text-muted-foreground">
                {t('edit.selectClip')}
              </div>
            )
          ) : inspectorTab === 'transitions' ? (
            audioClip ? (
              <TransitionPanel
                key={audioClip.id}
                clip={audioClip}
                previous={previousClip}
                onApply={applyTransition}
                onClear={removeTransition}
              />
            ) : (
              <div className="flex flex-1 items-center justify-center px-4 text-center text-[12px] leading-relaxed text-muted-foreground">
                {t('edit.selectClip')}
              </div>
            )
          ) : null}
        </div>
      </div>

      {/* Timeline: toolbar, ruler, track. */}
      <div
        data-nle-toolbar="true"
        className={`flex shrink-0 items-center border-t border-border/60 bg-foreground/[0.02] ${
          compact
            ? 'min-h-[42px] flex-wrap gap-x-2 gap-y-1 px-2 py-1'
            : 'h-[42px] gap-3 px-3'
        }`}
      >
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] disabled:opacity-30"
          disabled={past.length === 0}
          onClick={undo}
          title={t('edit.undo')}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] disabled:opacity-30"
          disabled={future.length === 0}
          onClick={redo}
          title={t('edit.redo')}
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <span className="h-4 w-px bg-border" />
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06]"
          onClick={() => void pickMedia()}
          title={t('edit.addClip')}
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06]"
          onClick={() => commit(addTrack(docRef.current ?? doc, 'video'))}
          title={t('edit.addVideoTrack')}
        >
          <Film className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06]"
          onClick={() => commit(addTrack(docRef.current ?? doc, 'audio'))}
          title={t('edit.addAudioTrack')}
        >
          <Music2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06]"
          onClick={() => commit(addTrack(docRef.current ?? doc, 'caption'))}
          title={t('edit.addSubtitleTrack')}
        >
          <Captions className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06]"
          onClick={() => commit(addTrack(docRef.current ?? doc, 'text'))}
          title={t('edit.addTextTrack')}
        >
          <Type className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06]"
          onClick={() => commit(addTrack(docRef.current ?? doc, 'graphics'))}
          title={t('edit.addGraphicsTrack')}
        >
          <Shapes className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] disabled:opacity-30"
          disabled={!canSplitSelection}
          onClick={split}
          title={t('edit.split')}
        >
          <Scissors className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] disabled:opacity-30"
          disabled={!canRemoveSelection}
          onClick={removeSelected}
          title={t('edit.removeClip')}
        >
          <Trash2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] disabled:opacity-30"
          disabled={!audioClip || audioLocked || audioOnSoundTrack || IMAGE.test(audioClip.src)}
          onClick={detachSelectedAudio}
          title={t('edit.detachAudio')}
        >
          <AudioLines className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] disabled:opacity-30"
          disabled={!audioClip || audioLocked || IMAGE.test(audioClip.src)}
          onClick={toggleMute}
          title={audioClip?.muted ? t('edit.unmute') : t('edit.mute')}
        >
          {audioClip?.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06]"
          onClick={() => {
            const currentDoc = docRef.current
            if (!currentDoc) return
            commit(addMarker(currentDoc, { time: playhead }))
          }}
          title={t('edit.addMarker')}
        >
          <Flag className="h-4 w-4" />
        </button>
        <span className="h-4 w-px bg-border" />
        <button
          type="button"
          onClick={() => setSnap((value) => !value)}
          className={`grid h-8 w-8 place-items-center rounded ${snap ? 'bg-foreground/[0.08] text-foreground' : 'text-muted-foreground hover:bg-foreground/[0.06]'}`}
          title={t('edit.snap')}
        >
          <Magnet className="h-4 w-4" />
        </button>

        <div className="ml-auto flex items-center gap-2 text-muted-foreground">
          <ZoomOut className="h-3.5 w-3.5" />
          <input
            type="range"
            min={16}
            max={240}
            step={4}
            value={pxPerSecond}
            onChange={(event) => setPxPerSecond(Number(event.target.value))}
            className={`h-1 accent-foreground ${compact ? 'w-20' : 'w-28'}`}
          />
          <ZoomIn className="h-3.5 w-3.5" />
        </div>
      </div>

      {/* The timeline has a height of its own rather than sharing the leftovers: in a short
          panel the player would otherwise take everything and the track would collapse to a
          line — which reads as "there is no timeline". */}
      <div
        className={`relative flex shrink-0 flex-col overflow-hidden ${compact ? 'min-h-[160px]' : 'min-h-[188px]'}`}
        style={{ height: compact ? '38%' : '42%' }}
      >
        <div ref={timelineScrollRef} className="flex min-h-0 flex-1 items-start overflow-auto">
          {/* Track headers: the rows below line up one-for-one with these. Sticky so scrolling the
              timeline right keeps the labels visible instead of sliding them off the surface. */}
          <div
            className={`sticky left-0 z-30 min-h-full shrink-0 border-r border-border/60 bg-background ${
              compact ? 'w-[96px]' : 'w-[104px]'
            }`}
          >
            <div className="sticky top-0 z-40 h-6 border-b border-border/60 bg-background" />
            {/* The overlay tracks: what is painted above the picture. Later tracks paint above
                earlier ones, so the stack is drawn top-most first. */}
            {[...overlayTracks].reverse().map((track) => {
              const index =
                overlayTracks.filter((candidate) => candidate.kind === track.kind).indexOf(track) + 1
              const overlayIndex = overlayTracks.findIndex((candidate) => candidate.id === track.id)
              const moveOverlayTrack = (direction: 1 | -1) => {
                const target = overlayTracks[overlayIndex + direction]
                if (!target) return
                moveTrackTo(track.id, tracks.indexOf(target))
              }
              const tone = trackToneOf(tracks, track.id)
              const baseLabel = `${track.kind === 'caption' ? 'S' : track.kind === 'text' ? 'T' : 'G'}${index}`
              const label = track.language ? `${baseLabel} · ${track.language}` : baseLabel
              const styleKeys = track.style ? Object.keys(track.style) : []
              const trackHint = [
                ...(track.language ? [`${t('edit.trackLanguage')}: ${track.language}`] : []),
                ...(styleKeys.length > 0 ? [`${t('edit.trackStyle')}: ${styleKeys.join(', ')}`] : []),
              ].join(' · ')
              return (
                <div
                  key={track.id}
                  className={`flex h-12 flex-col justify-center gap-0.5 border-b border-l-2 border-border/40 px-2 text-[11px] ${tone.header} ${tone.edge} ${
                    track.hidden ? 'text-muted-foreground/50' : 'text-muted-foreground'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    {track.kind === 'caption' ? (
                      <Captions className={`h-3 w-3 shrink-0 ${tone.text}`} />
                    ) : track.kind === 'text' ? (
                      <Type className={`h-3 w-3 shrink-0 ${tone.text}`} />
                    ) : (
                      <Shapes className={`h-3 w-3 shrink-0 ${tone.text}`} />
                    )}
                    <button
                      type="button"
                      onClick={() => clearClipSelection()}
                      title={trackHint || undefined}
                      className="min-w-0 flex-1 truncate text-left hover:text-foreground"
                    >
                      {label}
                    </button>
                    {styleKeys.length > 0 ? (
                      <span
                        title={`${t('edit.trackStyle')}: ${styleKeys.join(', ')}`}
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.text} opacity-80`}
                      />
                    ) : null}
                    <button
                      type="button"
                      disabled={overlayIndex === overlayTracks.length - 1}
                      onClick={() => moveOverlayTrack(1)}
                      title={t('edit.moveTrack')}
                      className="grid h-4 w-3.5 shrink-0 place-items-center rounded hover:bg-foreground/[0.08] disabled:opacity-25"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={overlayIndex === 0}
                      onClick={() => moveOverlayTrack(-1)}
                      title={t('edit.moveTrack')}
                      className="grid h-4 w-3.5 shrink-0 place-items-center rounded hover:bg-foreground/[0.08] disabled:opacity-25"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTrack(track.id)}
                      title={t('edit.deleteTrack')}
                      className="grid h-4 w-3.5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-red-500/15 hover:text-red-500"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => toggleTrackFlag(track.id, 'locked')}
                      title={track.locked ? t('edit.unlockTrack') : t('edit.lockTrack')}
                      className={`grid h-4 w-4 place-items-center rounded ${
                        track.locked ? 'bg-foreground text-background' : 'hover:bg-foreground/[0.08]'
                      }`}
                    >
                      {track.locked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTrackFlag(track.id, 'hidden')}
                      title={track.hidden ? t('edit.showTrack') : t('edit.hideTrack')}
                      className="grid h-4 w-4 place-items-center rounded hover:bg-foreground/[0.08]"
                    >
                      {track.hidden ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                    </button>
                  </div>
                </div>
              )
            })}
            {clipTracks.map((track) => {
              const sameKind = tracks.filter((candidate) => candidate.kind === track.kind)
              const index = sameKind.indexOf(track) + 1
              const atInKind = sameKind.findIndex((candidate) => candidate.id === track.id)
              // Video rows read top-most layer first; sound rows in list order.
              const canMoveUp =
                track.kind === 'video' ? atInKind < sameKind.length - 1 : atInKind > 0
              const canMoveDown =
                track.kind === 'video' ? atInKind > 0 : atInKind < sameKind.length - 1
              const tone = trackToneOf(tracks, track.id)
              const baseLabel = `${track.kind === 'audio' ? 'A' : 'V'}${index}`
              const label = track.language ? `${baseLabel} · ${track.language}` : baseLabel
              const styleKeys = track.style ? Object.keys(track.style) : []
              const trackHint = [
                ...(track.language ? [`${t('edit.trackLanguage')}: ${track.language}`] : []),
                ...(styleKeys.length > 0 ? [`${t('edit.trackStyle')}: ${styleKeys.join(', ')}`] : []),
              ].join(' · ')
              return (
                <div
                  key={track.id}
                  className={`flex h-20 flex-col justify-center gap-1 border-b border-l-2 border-border/40 px-2 text-[11px] ${tone.header} ${tone.edge} ${
                    track.hidden ? 'text-muted-foreground/50' : 'text-muted-foreground'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    {track.kind === 'audio' ? (
                      <Music2 className={`h-3 w-3 shrink-0 ${tone.text}`} />
                    ) : (
                      <Film className={`h-3 w-3 shrink-0 ${tone.text}`} />
                    )}
                    <button
                      type="button"
                      onClick={() => clearClipSelection()}
                      title={trackHint || undefined}
                      className="min-w-0 flex-1 truncate text-left hover:text-foreground"
                    >
                      {label}
                    </button>
                    {styleKeys.length > 0 ? (
                      <span
                        title={`${t('edit.trackStyle')}: ${styleKeys.join(', ')}`}
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.text} opacity-80`}
                      />
                    ) : null}
                    <button
                      type="button"
                      disabled={!canMoveUp}
                      onClick={() => moveClipTrack(track.id, -1)}
                      title={t('edit.moveTrack')}
                      className="grid h-4 w-3.5 shrink-0 place-items-center rounded hover:bg-foreground/[0.08] disabled:opacity-25"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={!canMoveDown}
                      onClick={() => moveClipTrack(track.id, 1)}
                      title={t('edit.moveTrack')}
                      className="grid h-4 w-3.5 shrink-0 place-items-center rounded hover:bg-foreground/[0.08] disabled:opacity-25"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={track.kind === 'video' && tracksOf(doc, 'video').length === 1}
                      onClick={() => deleteTrack(track.id)}
                      title={
                        track.kind === 'video' && tracksOf(doc, 'video').length === 1
                          ? t('edit.lastVideoTrack')
                          : t('edit.deleteTrack')
                      }
                      className="grid h-4 w-3.5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-red-500/15 hover:text-red-500 disabled:opacity-25"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </div>
                  {/* Mute and solo are about sound; the picture on a video track keeps playing.
                      Lock protects the lane from the panel's pointer edits; hide drops its picture. */}
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => toggleTrackAudio(track.id, 'muted')}
                      title={t('edit.muteTrack')}
                      className={`h-4 w-4 rounded text-[11px] leading-4 ${
                        track.muted ? 'bg-foreground text-background' : 'hover:bg-foreground/[0.08]'
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTrackAudio(track.id, 'solo')}
                      title={t('edit.soloTrack')}
                      className={`h-4 w-4 rounded text-[11px] leading-4 ${
                        track.solo ? 'bg-amber-400 text-black' : 'hover:bg-foreground/[0.08]'
                      }`}
                    >
                      S
                    </button>
                    {/* Track level and edge fades: the lane's own mixer strip. */}
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          title={t('edit.trackMix')}
                          className="grid h-4 w-4 place-items-center rounded hover:bg-foreground/[0.08]"
                        >
                          <SlidersHorizontal className="h-2.5 w-2.5" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-60 space-y-2 p-3 text-[12px]">
                        <div className="truncate text-[11px] text-muted-foreground">
                          {track.id} · {t('edit.trackMix')}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-12 shrink-0 text-muted-foreground">{t('edit.volume')}</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round((track.volume ?? 1) * 100)}
                            onChange={(event) => setTrackLevel(track.id, Number(event.target.value))}
                            onPointerUp={() => {
                              const currentDoc = docRef.current
                              if (currentDoc) commit(currentDoc)
                            }}
                            onKeyUp={() => {
                              const currentDoc = docRef.current
                              if (currentDoc) commit(currentDoc)
                            }}
                            title={t('edit.trackVolume')}
                            className="h-1 min-w-0 flex-1 accent-foreground"
                          />
                          <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground">
                            {Math.round((track.volume ?? 1) * 100)}%
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-12 shrink-0 text-muted-foreground">{t('edit.fade')}</span>
                          <input
                            key={`track-fade-in-${track.id}-${track.fade?.fadeIn ?? 0}`}
                            type="number"
                            min={0}
                            step={0.1}
                            defaultValue={track.fade?.fadeIn ?? 0}
                            onBlur={(event) => setTrackFade(track.id, 'fadeIn', event.target.value)}
                            title={t('edit.fadeIn')}
                            className={`${inputClass} w-12`}
                          />
                          <span className="shrink-0 text-muted-foreground">/</span>
                          <input
                            key={`track-fade-out-${track.id}-${track.fade?.fadeOut ?? 0}`}
                            type="number"
                            min={0}
                            step={0.1}
                            defaultValue={track.fade?.fadeOut ?? 0}
                            onBlur={(event) => setTrackFade(track.id, 'fadeOut', event.target.value)}
                            title={t('edit.fadeOut')}
                            className={`${inputClass} w-12`}
                          />
                          <span className="shrink-0 text-[11px] text-muted-foreground">s</span>
                        </div>
                      </PopoverContent>
                    </Popover>
                    <button
                      type="button"
                      onClick={() => toggleTrackFlag(track.id, 'locked')}
                      title={track.locked ? t('edit.unlockTrack') : t('edit.lockTrack')}
                      className={`grid h-4 w-4 place-items-center rounded ${
                        track.locked ? 'bg-foreground text-background' : 'hover:bg-foreground/[0.08]'
                      }`}
                    >
                      {track.locked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                    </button>
                    {track.kind === 'video' ? (
                      <button
                        type="button"
                        onClick={() => toggleTrackFlag(track.id, 'hidden')}
                        title={track.hidden ? t('edit.showTrack') : t('edit.hideTrack')}
                        className="grid h-4 w-4 place-items-center rounded hover:bg-foreground/[0.08]"
                      >
                        {track.hidden ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>

          <div
            className={`relative min-h-full min-w-0 flex-1 pl-1.5 ${scrubbing ? 'cursor-grabbing' : ''}`}
            style={{ minWidth: Math.max(total * pxPerSecond, 320) }}
            onPointerDown={beginMarquee}
          >
            {/* Ruler: a label every five seconds, a tick every second. It stays pinned to the top
                while the tracks scroll vertically, so times stay readable on a tall stack. */}
            <div
              ref={rulerRef}
              className="sticky top-0 z-10 h-6 cursor-crosshair border-b border-border/60 bg-background text-[11px] tabular-nums text-muted-foreground/70 active:cursor-crosshair"
              onPointerDown={(event) => beginScrub(event, 'absolute')}
            >
              {/* In/out range: the part `runExport` renders when it is set. */}
              {inPoint !== null || outPoint !== null ? (
                <div
                  className="pointer-events-none absolute inset-y-0 bg-amber-400/20"
                  style={{
                    left: (inPoint ?? 0) * pxPerSecond,
                    width: Math.max(0, ((outPoint ?? total) - (inPoint ?? 0)) * pxPerSecond),
                  }}
                />
              ) : null}
              {/* Markers: diamonds on the ruler, click to jump to one. */}
              {markers.map((marker) => (
                <button
                  key={marker.id}
                  type="button"
                  onPointerDown={(event) => {
                    event.stopPropagation()
                    if (event.button !== 0) return
                    const current = docRef.current
                    const target = current ? findMarker(current, marker.id) : undefined
                    if (!current || !target) return
                    gestureStart.current = current
                    markerDrag.current = { id: marker.id, x: event.clientX, start: target.time }
                    event.currentTarget.setPointerCapture(event.pointerId)
                  }}
                  onPointerMove={(event) => {
                    const held = markerDrag.current
                    if (!held || held.id !== marker.id) return
                    const current = docRef.current
                    if (!current) return
                    const delta = viewportPxToOwnPx(event.clientX - held.x) / pxPerSecond
                    const time = Math.max(0, held.start + delta)
                    const markers = markersOf(current)
                      .map((entry) => (entry.id === held.id ? { ...entry, time } : entry))
                      .sort((left, right) => left.time - right.time)
                    setDoc({ ...current, markers })
                  }}
                  onPointerUp={(event) => {
                    if (!markerDrag.current) return
                    markerDrag.current = null
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                      event.currentTarget.releasePointerCapture(event.pointerId)
                    }
                    commitGesture(docRef.current)
                  }}
                  onPointerCancel={() => {
                    if (!markerDrag.current) return
                    markerDrag.current = null
                    commitGesture(docRef.current)
                  }}
                  onClick={(event) => {
                    event.stopPropagation()
                    setPlaying(false)
                    seekPlayhead(marker.time)
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    setClipMenu(null)
                    setOverlayMenu(null)
                    setMarkerMenu({
                      id: marker.id,
                      x: Math.min(event.clientX, window.innerWidth - 190),
                      y: Math.min(event.clientY, window.innerHeight - 150),
                    })
                  }}
                  title={marker.name ?? t('edit.marker')}
                  className="absolute top-0.5 z-20 -translate-x-1/2 text-amber-500 hover:text-amber-400"
                  style={{ left: marker.time * pxPerSecond }}
                >
                  <span className="block h-2 w-2 rotate-45 bg-current" />
                </button>
              ))}
              {Array.from({ length: Math.ceil(total) + 1 }).map((_, second) => (
                <span
                  key={second}
                  className={`absolute bottom-0 ${second % 5 === 0 ? 'h-2.5 border-l border-border' : 'h-1.5 border-l border-border/40'}`}
                  style={{ left: second * pxPerSecond }}
                >
                  {second % 5 === 0 ? (
                    <span className="absolute bottom-2.5 left-2">
                      {`${String(Math.floor(second / 60)).padStart(2, '0')}:${String(second % 60).padStart(2, '0')}`}
                    </span>
                  ) : null}
                </span>
              ))}
            </div>

            {/* The overlay tracks, above the picture tracks exactly as they paint. Blocks are
                dragged in time here; the inspector edits what they say and how they look. */}
            {[...overlayTracks].reverse().map((track) => {
              const index =
                overlayTracks.filter((candidate) => candidate.kind === track.kind).indexOf(track) + 1
              return (
                <OverlayLane
                  key={track.id}
                  overlays={track.items}
                  selected={selectedOverlays}
                  pxPerSecond={pxPerSecond}
                  label={`${track.kind === 'caption' ? 'S' : track.kind === 'text' ? 'T' : 'G'}${index}`}
                  tone={trackToneOf(tracks, track.id)}
                  locked={track.locked}
                  hidden={track.hidden}
                  onSeek={seekOverlayLane}
                  onPick={beginOverlayDrag}
                  onResize={beginOverlayResize}
                  onMove={onOverlayPointerMove}
                  onEnd={endOverlayGesture}
                  onMenu={openOverlayMenu}
                />
              )
            })}

            {/* One row per track; a drop lands on the row it was aimed at. */}
            {clipTracks.map((track) => {
              const tone = trackToneOf(tracks, track.id)
              return (
              <div
                key={track.id}
                data-clip-track={track.id}
                className={`relative h-20 border-b border-border/40 ${tone.lane} ${
                  track.locked ? 'bg-foreground/[0.05]' : ''
                } ${track.hidden ? 'opacity-55' : ''}`}
                onDragOver={(event) => {
                  if (track.locked || !event.dataTransfer.types.includes('text/craft-media')) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'copy'
                  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
                  const raw = Math.max(0, (event.clientX - rect.left) / pxPerSecond)
                  const guide = snap
                    ? nearestSnap(raw, snapTargets([]), 10 / pxPerSecond)
                    : null
                  const at = guide ?? raw
                  setSnapGuide(guide)
                  setDropAt(at)
                }}
                onDragLeave={() => {
                  setSnapGuide(null)
                  setDropAt(null)
                }}
                onDrop={(event) => {
                  if (track.locked) return
                  const src = event.dataTransfer.getData('text/craft-media')
                  const at = dropAt
                  setSnapGuide(null)
                  setDropAt(null)
                  if (!src) return
                  event.preventDefault()
                  void (async () => {
                    const duration = (await probeDuration(absolute(workspaceRoot, src), IMAGE.test(src))) || 5
                    let current = docRef.current
                    if (!current) return
                    // A drop routes by what the file is, not only by the row it landed on:
                    // sound goes to a sound track (created if this is the first one), and a
                    // picture never lands on a sound track.
                    const audio = AUDIO.test(src)
                    let trackId = track.id
                    if (audio && track.kind !== 'audio') {
                      if (tracksOf(current, 'audio').length === 0) current = addTrack(current, 'audio')
                      trackId = tracksOf(current, 'audio')[0]!.id
                    } else if (!audio && track.kind !== 'video') {
                      trackId = primaryTrack(current).id
                    }
                    const start =
                      at === null
                        ? undefined
                        : nearestFreeClipStart(current, trackId, new Set(), at, duration)
                    commit(
                      addClip(current, {
                        src,
                        duration,
                        ...(start !== undefined ? { start } : {}),
                        trackId,
                      }),
                    )
                  })()
                }}
                onPointerDown={(event) => {
                  if (event.target !== event.currentTarget) return
                  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
                  setPlaying(false)
                  seekPlayhead(Math.max(0, (event.clientX - rect.left) / pxPerSecond))
                  clearClipSelection()
                }}
              >
                {track.clips.map((clip) => {
                  const active = selectedIds.includes(clip.id)
                  const preview = IMAGE.test(clip.src) ? urlOf(clip.src) : null
                  const strip = preview
                    ? []
                    : filmstrip(clip.src, clip.in, clip.duration * clipSpeed(clip))
                  return (
                    <div
                      key={clip.id}
                      data-clip={clip.id}
                      title={[
                        clip.src,
                        ...(clip.takes?.length ? [`${t('edit.takes')}: ${clip.takes.length}`] : []),
                        ...(clip.generation?.model
                          ? [`${t('edit.generationModel')}: ${clip.generation.model}`]
                          : []),
                        ...(clip.blendMode
                          ? [`${t('edit.blendMode')}: ${t(`edit.blend.${clip.blendMode}`)}`]
                          : []),
                        ...(clipMarkersOf(clip).length
                          ? [
                              `${t('edit.clipMarkers')}: ${clipMarkersOf(clip)
                                .map((marker) =>
                                  marker.name ? marker.name : `${marker.time.toFixed(2)}s`,
                                )
                                .join(', ')}`,
                            ]
                          : []),
                      ].join('\n')}
                      className={`absolute top-1 h-[72px] overflow-hidden rounded border ${
                        active
                          ? 'border-foreground/80 bg-foreground/[0.18]'
                          : `${tone.block} hover:border-foreground/40`
                      }`}
                      style={{ left: clip.start * pxPerSecond, width: Math.max(clip.duration * pxPerSecond, 4) }}
                      onPointerDown={(event) => {
                        if (track.locked) {
                          event.stopPropagation()
                          const additive = event.shiftKey || event.metaKey || event.ctrlKey
                          selectClips(additive ? [...selectedIds, clip.id] : [clip.id])
                          return
                        }
                        beginDrag(event, clip, 'move')
                      }}
                      onContextMenu={(event) => openClipMenu(event, clip)}
                    >
                      {(() => {
                        const wave = wavePath(clip.src, clip.in, clip.duration)
                        return wave ? (
                          <svg
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            className="absolute inset-x-0 bottom-0 h-[26px] w-full text-foreground/75"
                          >
                            <path
                              d={wave}
                              stroke="currentColor"
                              strokeWidth="1.4"
                              fill="none"
                              vectorEffect="non-scaling-stroke"
                            />
                          </svg>
                        ) : null
                      })()}
                      {preview ? (
                        <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
                      ) : strip.length > 0 ? (
                        <div className="absolute inset-0 flex opacity-60">
                          {strip.map((shot, index) => (
                            <img key={index} src={shot} alt="" className="h-full min-w-0 flex-1 object-cover" />
                          ))}
                        </div>
                      ) : null}
                      <div className="relative px-1.5 pt-1 text-[11px] text-foreground/90">
                        <span className="block truncate">{nameOf(clip.src)}</span>
                        <span className="block text-[11px] tabular-nums text-muted-foreground">
                          {clip.duration.toFixed(2)}s · in {clip.in.toFixed(2)}s
                        </span>
                      </div>
                      {clipSpeed(clip) !== 1 ? (
                        <span className="absolute right-1.5 top-1 rounded bg-foreground/85 px-1 text-[11px] font-medium tabular-nums text-background">
                          {clipSpeed(clip)}x
                        </span>
                      ) : null}
                      {/* Every placement keyframe, at its own moment in the clip; clicking one
                          moves the playhead there, and the title names its easing. */}
                      {/* Clip markers live in source seconds: map the source window onto the block. */}
                      {clipMarkersOf(clip).map((marker) => {
                        const speed = clipSpeed(clip)
                        const sourceEnd = clip.freeze ? clip.in : clip.in + clip.duration * speed
                        const markerEnd = marker.time + (marker.duration ?? 0)
                        if (markerEnd < clip.in - 1e-6 || marker.time > sourceEnd + 1e-6) return null
                        const localStart = clip.freeze
                          ? 0
                          : Math.max(0, (marker.time - clip.in) / speed)
                        const localEnd = clip.freeze
                          ? 0
                          : Math.min(
                              clip.duration,
                              Math.max(localStart, (Math.min(sourceEnd, markerEnd) - clip.in) / speed),
                            )
                        const blockWidth = clip.duration * pxPerSecond
                        const left = Math.min(
                          Math.max(0, localStart * pxPerSecond),
                          Math.max(0, blockWidth - 2),
                        )
                        const width = marker.duration
                          ? Math.max(4, (localEnd - localStart) * pxPerSecond)
                          : 8
                        const color = marker.color ? CLIP_MARKER_CSS[marker.color] : '#f59e0b'
                        const markerTitle = [
                          marker.name ?? t('edit.clipMarkers'),
                          marker.comment,
                          `${t('edit.clipMarkerTime')}: ${marker.time.toFixed(2)}s`,
                          marker.color ? t(`edit.markerColor.${marker.color}`) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                        return (
                          <button
                            key={`cm-${marker.id}`}
                            type="button"
                            tabIndex={-1}
                            title={markerTitle}
                            aria-label={markerTitle}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                              event.stopPropagation()
                              setPlaying(false)
                              seekPlayhead(clip.start + localStart)
                            }}
                            className="absolute bottom-0 top-0 z-10 cursor-pointer border-0 bg-transparent p-0"
                            style={{ left, width }}
                          >
                            {marker.duration ? (
                              <span
                                className="absolute inset-0 opacity-30"
                                style={{ backgroundColor: color }}
                              />
                            ) : null}
                            <span
                              className="absolute bottom-0 left-0 top-0 w-[2px]"
                              style={{
                                backgroundColor: color,
                                boxShadow: '0 0 0 1px rgba(0,0,0,0.28)',
                              }}
                            />
                            <span
                              className="absolute left-0 top-0 h-2 w-1.5 rounded-br-sm"
                              style={{
                                backgroundColor: color,
                                boxShadow: '0 0 0 1px rgba(0,0,0,0.28)',
                              }}
                            />
                          </button>
                        )
                      })}
                      {clip.keyframes?.map((frame) => (
                        <span
                          key={`kf-${frame.time}`}
                          title={`${frame.time.toFixed(2)}s · ${t(`edit.easing.${frame.easing ?? 'linear'}`)}`}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation()
                            seekPlayhead(clip.start + frame.time)
                          }}
                          className="absolute bottom-1 h-2 w-2 -translate-x-1/2 rotate-45 border border-foreground/80 bg-background"
                          style={{ left: frame.time * pxPerSecond }}
                        />
                      ))}
                      {track.locked ? null : (
                        <>
                          <span
                            className="absolute left-0 top-0 h-full w-1.5 cursor-ew-resize bg-foreground/25 hover:bg-foreground/60"
                            onPointerDown={(event) => beginDrag(event, clip, 'left')}
                          />
                          <span
                            className="absolute right-0 top-0 h-full w-1.5 cursor-ew-resize bg-foreground/25 hover:bg-foreground/60"
                            onPointerDown={(event) => beginDrag(event, clip, 'right')}
                          />
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
              )
            })}

            {dropAt !== null ? (
              <div
                className="pointer-events-none absolute bottom-0 top-6 w-0.5 rounded bg-foreground/80"
                style={{ left: `calc(0.375rem + ${dropAt * pxPerSecond}px)` }}
              />
            ) : null}

            {marquee &&
            (Math.abs(marquee.currentX - marquee.startX) > 3 ||
              Math.abs(marquee.currentY - marquee.startY) > 3) ? (
              <div
                className="pointer-events-none absolute z-10 border border-foreground/60 bg-foreground/10"
                style={{
                  left: Math.min(marquee.startX, marquee.currentX),
                  top: Math.min(marquee.startY, marquee.currentY),
                  width: Math.abs(marquee.currentX - marquee.startX),
                  height: Math.abs(marquee.currentY - marquee.startY),
                }}
              />
            ) : null}

            {/* The edge a drag caught on, so a snap is something you can see. */}
            {snapGuide !== null ? (
              <div
                className="pointer-events-none absolute bottom-0 top-0 w-px bg-amber-400/80"
                style={{ left: `calc(0.375rem + ${snapGuide * pxPerSecond}px)` }}
              />
            ) : null}

            {/* Playhead: a line the height of the timeline, a head you can grab, and it can be
                dragged. It subscribes to the playhead store itself so moving it never re-renders
                the editor around it. */}
            <PlayheadMarker
              playhead={playheadStore}
              pxPerSecond={pxPerSecond}
              total={total}
              label={t('edit.playhead')}
              onPointerDown={(event) => beginScrub(event, 'relative')}
            />
          </div>
        </div>
      </div>

      <input
        ref={srtInput}
        type="file"
        accept=".srt,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void importSrt(file)
        }}
      />

      {clipMenu
        ? (() => {
            const target = clipsOf(docRef.current ?? emptyDocument('x')).find(
              (clip) => clip.id === clipMenu.id,
            )
            if (!target) return null
            const inside =
              playhead > target.start + 0.001 && playhead < target.start + target.duration - 0.001
            const sourceDoc = docRef.current ?? emptyDocument('x')
            const locked = clipLocked(sourceDoc, target.id)
            const sourceTrackId = trackOfClip(sourceDoc, target.id)?.id
            const close = () => setClipMenu(null)
            const edit = (change: (current: EditDocument, id: string) => EditDocument) => {
              const current = docRef.current
              if (!current) return
              if (clipLocked(current, target.id)) {
                toast.error(t('edit.trackLocked'))
                close()
                return
              }
              const next = change(current, target.id)
              if (next !== current) commit(next)
              close()
            }
            const isVideo = !IMAGE.test(target.src) && !AUDIO.test(target.src)
            const wantsAudio = AUDIO.test(target.src)
            return (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onPointerDown={close}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    close()
                  }}
                />
                <div
                  role="menu"
                  className="popover-styled fixed z-50 min-w-[176px] p-1 text-[13px]"
                  style={{ left: clipMenu.x, top: clipMenu.y }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!inside || locked}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-foreground/5 disabled:opacity-40"
                    onClick={() => edit((current, id) => splitClip(current, id, playhead))}
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    {t('edit.split')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={locked}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-foreground/5 disabled:opacity-40"
                    onClick={() => edit((current, id) => duplicateClipSafe(current, id))}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t('edit.duplicateClip')}
                  </button>
                  {isVideo ? (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={locked}
                      className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-foreground/5 disabled:opacity-40"
                      onClick={() => edit((current, id) => detachAudio(current, id))}
                    >
                      <AudioLines className="h-3.5 w-3.5" />
                      {t('edit.detachAudio')}
                    </button>
                  ) : null}
                  {sourceDoc.tracks
                    .filter(
                      (track) =>
                        !isItemTrackKind(track.kind) &&
                        track.kind === (wantsAudio ? 'audio' : 'video') &&
                        track.id !== sourceTrackId &&
                        !track.locked,
                    )
                    .map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        role="menuitem"
                        disabled={locked}
                        className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-foreground/5 disabled:opacity-40"
                        onClick={() =>
                          edit((current, id) => {
                            const clip = findClip(current, id)
                            if (!clip) return current
                            const free = nearestFreeClipStart(
                              current,
                              track.id,
                              new Set([id]),
                              clip.start,
                              clip.duration,
                            )
                            return moveClip(moveClipToTrack(current, id, track.id), id, free)
                          })
                        }
                      >
                        {wantsAudio ? (
                          <Music2 className="h-3.5 w-3.5" />
                        ) : (
                          <Film className="h-3.5 w-3.5" />
                        )}
                        {t('edit.moveOverlayTo', { name: track.id })}
                      </button>
                    ))}
                  <div className="my-1 h-px bg-border" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={locked}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-foreground/5 disabled:opacity-40"
                    onClick={() => {
                      edit((current, id) => rippleDelete(current, id))
                      if (!locked) clearClipSelection()
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('edit.rippleDelete')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={locked}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-destructive hover:bg-destructive/10 disabled:opacity-40"
                    onClick={() => {
                      edit((current, id) => removeClip(current, id))
                      if (!locked) clearClipSelection()
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('edit.removeClip')}
                  </button>
                </div>
              </>
            )
          })()
        : null}

      {markerMenu
        ? (() => {
            const current = docRef.current
            const target = current ? findMarker(current, markerMenu.id) : undefined
            if (!current || !target) return null
            const close = () => setMarkerMenu(null)
            const commitName = (raw: string) => {
              const name = raw.trim()
              if (name !== (target.name ?? '')) commit(renameMarker(current, target.id, name))
            }
            return (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onPointerDown={close}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    close()
                  }}
                />
                <div
                  role="menu"
                  className="popover-styled fixed z-50 min-w-[176px] space-y-1 p-1 text-[13px]"
                  style={{ left: markerMenu.x, top: markerMenu.y }}
                >
                  <input
                    autoFocus
                    defaultValue={target.name ?? ''}
                    placeholder={t('edit.markerName')}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitName(event.currentTarget.value)
                        close()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        close()
                      }
                    }}
                    onBlur={(event) => commitName(event.currentTarget.value)}
                    className="h-7 w-full rounded-sm border border-border/60 bg-transparent px-2 text-[12px] outline-none focus:border-foreground/40"
                  />
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-destructive hover:bg-destructive/10"
                    onClick={() => {
                      commit(removeMarker(current, target.id))
                      close()
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('edit.removeMarker')}
                  </button>
                </div>
              </>
            )
          })()
        : null}

      {overlayMenu
        ? (() => {
            const current = docRef.current
            const target = current ? itemsOf(current).find((overlay) => overlay.id === overlayMenu.id) : undefined
            if (!current || !target) return null
            const locked = overlayLocked(current, target.id)
            const close = () => setOverlayMenu(null)
            return (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onPointerDown={close}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    close()
                  }}
                />
                <div
                  role="menu"
                  className="popover-styled fixed z-50 min-w-[176px] p-1 text-[13px]"
                  style={{ left: overlayMenu.x, top: overlayMenu.y }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={locked}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-foreground/5 disabled:opacity-40"
                    onClick={() => {
                      const result = duplicateOverlaySafe(current, target.id)
                      if (result.doc !== current) commit(result.doc)
                      if (result.id) setSelectedOverlay(result.id)
                      close()
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t('edit.duplicateClip')}
                  </button>
                  {current.tracks
                    .filter(
                      (track) =>
                        isItemTrackKind(track.kind) &&
                        !track.locked &&
                        itemFitsTrack(target, track.kind) &&
                        trackOfItem(current, target.id)?.id !== track.id,
                    )
                    .map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        role="menuitem"
                        disabled={locked}
                        className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-foreground/5 disabled:opacity-40"
                        onClick={() => {
                          commit(updateOverlay(current, target.id, { trackId: track.id }))
                          close()
                        }}
                      >
                        <Type className="h-3.5 w-3.5" />
                        {t('edit.moveOverlayTo', { name: track.id })}
                      </button>
                    ))}
                  <div className="my-1 h-px bg-border" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={locked}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-destructive hover:bg-destructive/10 disabled:opacity-40"
                    onClick={() => {
                      commit(removeOverlay(current, target.id))
                      setSelectedOverlay(null)
                      close()
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('edit.removeOverlay')}
                  </button>
                </div>
              </>
            )
          })()
        : null}

    </div>
  )
}
