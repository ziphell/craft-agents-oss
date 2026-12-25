/**
 * Delivery specs for a cut, one list shared by the panel and the agent.
 *
 * A preset is only a named bundle of encoder settings: size, frame rate, video bitrate and a
 * quality tier. It never changes the composition — the document's own aspect decides what the
 * picture looks like; a preset whose size has a different aspect simply letterboxes, because the
 * compositor fits rather than stretches. That is deliberate: reframing is a visual decision, and
 * this editor keeps every capability expressible as one deterministic op.
 *
 * `resolveExportSettings` is the single place that turns "the document, plus what the caller
 * asked for" into the numbers an encoder needs, so the browser's menu and `timeline_tool export` can
 * never disagree about what 1080×1920 means.
 */

import type { EditDocument } from './document.ts'

/** The named quality tiers MediaBunny understands, minus the ones nobody delivers to a platform. */
export type ExportQuality = 'low' | 'medium' | 'high' | 'very-high'

export interface ExportSettings {
  /** Output width in pixels. Omitted means the composition's own width. */
  width?: number
  /** Output height in pixels. Omitted means the composition's own height. */
  height?: number
  /** Output frame rate. Omitted means the composition's own frame rate. */
  fps?: number
  /** Video bitrate in bits per second. When present it wins over `quality`. */
  bitrate?: number
  /** Named quality tier, used when no explicit bitrate is given. */
  quality?: ExportQuality
  /**
   * Integrated loudness target in LUFS for the rendered sound. Present: the mix is measured as a
   * whole, brought to this loudness and peak-limited; omitted: mixed as it plays.
   */
  loudnessTarget?: number
}

/** The delivery loudness targets the panel offers, in LUFS — short video, podcast, broadcast. */
export const EXPORT_LOUDNESS_TARGETS = [
  { id: 'short', target: -14 },
  { id: 'podcast', target: -16 },
  { id: 'broadcast', target: -23 },
] as const

export type ExportLoudnessId = (typeof EXPORT_LOUDNESS_TARGETS)[number]['id']

export interface ExportPreset {
  id: string
  label: string
  /** One line for the panel's menu and the agent's `help`. */
  hint: string
  settings: ExportSettings
}

/**
 * The presets worth naming.
 *
 * `project` is the default and changes nothing; the others are delivery sizes for the platforms
 * this editor targets. A short video is usually authored vertical, so the vertical presets are the
 * common path; the square and landscape ones exist for feed and site placements of the same cut.
 */
export const EXPORT_PRESETS: readonly ExportPreset[] = [
  {
    id: 'project',
    label: '跟随工程',
    hint: '用时间线自己的分辨率与帧率，画质高',
    settings: { quality: 'high' },
  },
  {
    id: 'vertical',
    label: '竖屏 1080×1920',
    hint: '抖音 / 快手 / 视频号，30fps，6 Mbps',
    settings: { width: 1080, height: 1920, fps: 30, bitrate: 6_000_000 },
  },
  {
    id: 'vertical-lite',
    label: '竖屏 720×1280',
    hint: '轻量竖屏，30fps，2.5 Mbps',
    settings: { width: 720, height: 1280, fps: 30, bitrate: 2_500_000 },
  },
  {
    id: 'square',
    label: '方形 1080×1080',
    hint: '信息流方图，30fps，4 Mbps',
    settings: { width: 1080, height: 1080, fps: 30, bitrate: 4_000_000 },
  },
  {
    id: 'landscape',
    label: '横屏 1920×1080',
    hint: '横屏投放，30fps，6 Mbps',
    settings: { width: 1920, height: 1080, fps: 30, bitrate: 6_000_000 },
  },
  {
    id: 'sticker',
    label: '表情包 512×512',
    hint: '透明底动图，聊天表情常用尺寸，15fps',
    settings: { width: 512, height: 512, fps: 15, quality: 'medium' },
  },
  {
    id: 'sticker-small',
    label: '表情包 240×240',
    hint: '小尺寸轻量动图，12fps，体积更小',
    settings: { width: 240, height: 240, fps: 12, quality: 'low' },
  },
]

export function findExportPreset(id: string): ExportPreset | undefined {
  const wanted = id.trim().toLowerCase()
  return EXPORT_PRESETS.find((preset) => preset.id === wanted)
}

export interface ResolvedExportSettings {
  width: number
  height: number
  fps: number
  bitrate?: number
  quality?: ExportQuality
  loudnessTarget?: number
}

/** A GPU encoder's practical ceiling; above this the page would fail to configure. */
const MAX_EDGE = 7680
const MIN_EDGE = 2
const MIN_BITRATE = 100_000
const MAX_BITRATE = 100_000_000
/** Loudness targets outside this span are typos, not deliveries. */
const MIN_LOUDNESS = -40
const MAX_LOUDNESS = -5

/** Even pixels only: encoders reject odd dimensions, and a half-pixel is never wanted. */
function clampEdge(value: number | undefined, fallback: number): number {
  const chosen = value !== undefined && Number.isFinite(value) ? value : fallback
  const even = Math.round(chosen / 2) * 2
  return Math.min(MAX_EDGE, Math.max(MIN_EDGE, even))
}

function clampFps(value: number | undefined, fallback: number): number {
  const chosen = value !== undefined && Number.isFinite(value) ? value : fallback
  return Math.min(240, Math.max(1, Math.round(chosen * 1000) / 1000))
}

/**
 * The document's composition, overridden by whatever the caller asked for.
 *
 * Explicit numbers always win over the preset that carried them; a preset is a starting point,
 * not a lock. Bad values are clamped rather than rejected here — the tool layer is where a caller
 * gets a sentence explaining why its number was wrong.
 */
export function resolveExportSettings(
  doc: Pick<EditDocument, 'settings'>,
  settings?: ExportSettings,
): ResolvedExportSettings {
  const width = clampEdge(settings?.width, doc.settings.width)
  const height = clampEdge(settings?.height, doc.settings.height)
  const fps = clampFps(settings?.fps, doc.settings.frameRate)
  const bitrate =
    settings?.bitrate !== undefined && Number.isFinite(settings.bitrate)
      ? Math.min(MAX_BITRATE, Math.max(MIN_BITRATE, Math.round(settings.bitrate)))
      : undefined
  const loudnessTarget =
    settings?.loudnessTarget !== undefined && Number.isFinite(settings.loudnessTarget)
      ? Math.min(MAX_LOUDNESS, Math.max(MIN_LOUDNESS, Math.round(settings.loudnessTarget * 10) / 10))
      : undefined
  return {
    width,
    height,
    fps,
    ...(bitrate !== undefined ? { bitrate } : {}),
    ...(settings?.quality ? { quality: settings.quality } : {}),
    ...(loudnessTarget !== undefined ? { loudnessTarget } : {}),
  }
}
