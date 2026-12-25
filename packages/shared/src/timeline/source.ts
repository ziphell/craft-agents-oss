/**
 * The text source of a timeline: a restricted markup fragment compiled into an EditDocument.
 *
 * One timeline is one directory (`timelines/<slug>/`) whose source is `index.tlml.html` — an
 * ordinary HTML document. The composition lives verbatim inside
 * `<script type="text/tlml" id="timeline-source">…</script>`: `<track>` is a void HTML element and
 * `<clip/>` is not a void one, so markup placed directly in the page is rewritten by the browser's
 * HTML parser before any script can read it. Inside a `<script>` block the text is raw, so the
 * browser runtime reads exactly what the file says.
 *
 * The vocabulary is closed and covers every field of EditDocument:
 *   <timeline width height fps fade-in? fade-out? revision?>
 *     <track kind="video|audio|caption|text|graphics" id? lang?
 *            muted? solo? volume? fade-in? fade-out? locked? hidden? ...style attrs>
 *       <clip id? src at? in? for transition? audio-transition?
 *             x? y? scale? rotate? border-radius? opacity?
 *             flip-x? blend? volume? muted? fade-in? fade-out? speed? freeze? crop-x? crop-y? crop-w? crop-h?>
 *         <take src/>                              (other takes of the same shot)
 *         <clip-marker id? at? for? name? comment? color?/>  (notes pinned to source time)
 *         <generation model? prompt? params? references?/>
 *         <keyframe at easing? x? y? scale? rotate? border-radius? opacity? flip-x?/>
 *         <automation><gain at value/></automation>
 *         <ducking source-track threshold reduction attack release hold-time/>
 *         <effect preset? brightness? contrast? saturation? hue? blur?><region x y w h mode strength/><key color similarity? softness? spill?/><outline color? width?/></effect>
 *         <audio-effect highpass? lowpass? bass? mid? treble? compress? threshold? ratio? attack? release? normalize? denoise?/>
 *       </clip>
 *       <cue id? at for ...overlay attrs>text</cue>       (caption tracks)
 *       <title id? at for ...overlay attrs>text</title>   (text tracks)
 *       <media id? at for src ...overlay attrs/>          (graphics tracks)
 *       <motion id? component at for ...overlay attrs>    (graphics tracks)
 *         <param name value/>
 *       </motion>
 *     </track>
 *     <marker id? at name?/>
 *     <mask id? clip shape x? y? w? h? feather? expansion? combine? inverted? opacity?>
 *       <point x y/>
 *       <mask-keyframe at x y w h opacity? easing?/>
 *     </mask>
 *   </timeline>
 *
 * Attribute names are CSS-shaped on purpose: an agent already knows `left`, `border-radius`,
 * `font-size`, seconds and percentages. Anything outside the lists below is a validation issue
 * with a hint — never silently ignored.
 */

import {
  AUDIO_TRANSITIONS,
  CLIP_MARKER_COLORS,
  DEFAULT_SETTINGS,
  isClipMarkerColor,
  isItemTrackKind,
  isKeyframeEasing,
  isMaskCombine,
  MAX_FPS,
  MIN_FPS,
  normalizeDocument,
  TRANSITIONS,
  type AudioTransitionKind,
  type ClipAudioTransition,
  type ClipGeneration,
  type ClipMarker,
  type ClipTransition,
  type ClipTransform,
  type CropRect,
  type EditDocument,
  type EditSettings,
  type EditMarker,
  type EditMask,
  type KeyframeEasing,
  type MaskKeyframe,
  type MaskPoint,
  type MaskShape,
  type TrackKind,
  type TransformKeyframe,
  type TransitionKind,
} from './document.ts'
import {
  ANIMATION_EASINGS,
  ANIMATION_LOOPS,
  TEXT_ANIMATIONS,
  TEXT_PRESETS,
  formatBackgroundStroke,
  formatTextGradient,
  isTextPreset,
  parseBackgroundStroke,
  parseTextGradient,
  type OverlayBox,
  type OverlayFrame,
  type OverlayKeyframe,
  type TextAnimation,
  type TextAnimationEasing,
  type TextAnimationLoop,
  type TextAnimationPreset,
  type TextStyle,
  type TextPreset,
} from './overlay.ts'
import { EFFECT_PRESETS, type BlurRegion, type BlurRegionMode, type ClipEffect, type EffectPreset } from './effects.ts'
import { CHROMA_KEY_DEFAULTS, normalizeHexColor, type ChromaKey } from './keying.ts'
import { OUTLINE_DEFAULTS, OUTLINE_MAX_WIDTH, type ClipOutline } from './outline.ts'
import { BLEND_MODES, isBlendMode, type BlendMode } from './blend.ts'
import { isRestrictedFontFamily, projectFontError, projectFontIdOf } from './fonts.ts'
import type { AudioEffect } from './audio-effects.ts'
import type { DuckingSettings, VolumePoint } from './ducking.ts'
import {
  declaredMotionParams,
  motionParamText,
  parseMotionParamValue,
  type MotionComponentManifest,
  type MotionParamValue,
} from './motion-component.ts'

export const SOURCE_FORMAT = 'timeline-source@1'
export const SOURCE_FILENAME = 'index.tlml.html'
export const RUNTIME_FILENAME = 'timeline-runtime.js'

/** Whether a path names a timeline bundle's source (`index.tlml.html`) rather than a plain page. */
export const isTimelineSourcePath = (path: string): boolean => {
  const base = path.split(/[\\/]/).pop() ?? ''
  return base.toLowerCase() === SOURCE_FILENAME
}
/** The script block holding the raw timeline markup (`<track>`/`<clip>` cannot sit bare in HTML). */
export const SOURCE_SCRIPT_TYPE = 'text/tlml'
export const SOURCE_SCRIPT_ID = 'timeline-source'

export type SourceSeverity = 'error' | 'warning'

export interface SourceIssue {
  severity: SourceSeverity
  code: string
  /** 1-based line in the source HTML, when it is known. */
  line?: number
  path?: string
  message: string
  hint?: string
  example?: string
}

// ============================================================
// Tokenizer — enough HTML for our subset, strict about structure
// ============================================================

interface RawTag {
  name: string
  attrs: Record<string, string>
  selfClose: boolean
  closing: boolean
  line: number
}

type Token = { kind: 'tag'; tag: RawTag } | { kind: 'text'; text: string; line: number }

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

function findTagEnd(html: string, from: number): number {
  let quote: string | null = null
  for (let index = from; index < html.length; index += 1) {
    const ch = html[index]
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return index
    }
  }
  return -1
}

function tokenize(html: string): { tokens: Token[]; issues: SourceIssue[] } {
  const tokens: Token[] = []
  const issues: SourceIssue[] = []
  let index = 0
  let line = 1
  const countLines = (text: string) => {
    for (const ch of text) if (ch === '\n') line += 1
  }

  while (index < html.length) {
    const lt = html.indexOf('<', index)
    if (lt < 0) {
      tokens.push({ kind: 'text', text: decodeEntities(html.slice(index)), line })
      break
    }
    if (lt > index) {
      const text = html.slice(index, lt)
      tokens.push({ kind: 'text', text: decodeEntities(text), line })
      countLines(text)
    }
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4)
      const stop = end < 0 ? html.length : end + 3
      countLines(html.slice(lt, stop))
      index = stop
      continue
    }
    if (html.startsWith('<!', lt)) {
      const end = html.indexOf('>', lt)
      const stop = end < 0 ? html.length : end + 1
      countLines(html.slice(lt, stop))
      index = stop
      continue
    }
    const end = findTagEnd(html, lt + 1)
    if (end < 0) {
      issues.push({ severity: 'error', code: 'unterminated-tag', line, message: 'A `<` never closed with `>`.' })
      break
    }
    const raw = html.slice(lt + 1, end)
    countLines(html.slice(lt, end + 1))
    const tagLine = line
    index = end + 1
    const match = /^(\/?)\s*([a-zA-Z][\w:-]*)([\s\S]*)$/.exec(raw)
    if (!match) {
      issues.push({ severity: 'error', code: 'bad-tag', line: tagLine, message: `Could not read the tag <${raw.slice(0, 24)}>.` })
      continue
    }
    const closing = match[1] === '/'
    const name = match[2]!.toLowerCase()
    let rest = match[3] ?? ''
    const selfClose = /\/\s*$/.test(rest)
    if (selfClose) rest = rest.replace(/\/\s*$/, '')
    const attrs: Record<string, string> = {}
    const attrRe = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
    let am: RegExpExecArray | null
    while ((am = attrRe.exec(rest))) {
      attrs[am[1]!.toLowerCase()] = decodeEntities(am[2] ?? am[3] ?? am[4] ?? '')
    }
    tokens.push({ kind: 'tag', tag: { name, attrs, selfClose, closing, line: tagLine } })
    const isSourceScript = name === 'script' && (attrs.type ?? '').toLowerCase() === SOURCE_SCRIPT_TYPE
    if (!closing && !selfClose && (name === 'script' || name === 'style') && !isSourceScript) {
      const closeRe = new RegExp(`</${name}\\s*>`, 'i')
      const restHtml = html.slice(index)
      const cm = closeRe.exec(restHtml)
      const stop = cm ? index + cm.index + cm[0].length : html.length
      countLines(html.slice(index, stop))
      index = stop
    }
  }
  return { tokens, issues }
}

// ============================================================
// AST
// ============================================================

export interface SourceKeyframe {
  attrs: Record<string, string>
  line: number
}

export interface SourceGain {
  attrs: Record<string, string>
  line: number
}

export interface SourceDucking {
  attrs: Record<string, string>
  line: number
}

export interface SourceRegion {
  attrs: Record<string, string>
  line: number
}

export interface SourceKey {
  attrs: Record<string, string>
  line: number
}

export interface SourceOutline {
  attrs: Record<string, string>
  line: number
}

export interface SourceEffect {
  attrs: Record<string, string>
  regions: SourceRegion[]
  key?: SourceKey
  outline?: SourceOutline
  line: number
}

export interface SourceTake {
  attrs: Record<string, string>
  line: number
}

export interface SourceClipMarker {
  attrs: Record<string, string>
  line: number
}

export interface SourceGeneration {
  attrs: Record<string, string>
  line: number
}

export interface SourceClip {
  type: 'clip'
  attrs: Record<string, string>
  takes: SourceTake[]
  markers: SourceClipMarker[]
  generation?: SourceGeneration
  keyframes: SourceKeyframe[]
  automation: SourceGain[]
  ducking?: SourceDucking
  effect?: SourceEffect
  audioEffect?: { attrs: Record<string, string>; line: number }
  line: number
}

export interface SourceTextItem {
  type: 'cue' | 'title' | 'media' | 'shape'
  attrs: Record<string, string>
  text: string
  line: number
}

export interface SourceMotionParam {
  name?: string
  value?: string
  line: number
}

export interface SourceMotionItem {
  type: 'motion'
  attrs: Record<string, string>
  params: SourceMotionParam[]
  line: number
}

export interface SourceTrack {
  kind: string
  attrs: Record<string, string>
  items: (SourceClip | SourceTextItem | SourceMotionItem)[]
  line: number
}

export interface SourceMarker {
  attrs: Record<string, string>
  line: number
}

export interface SourcePoint {
  attrs: Record<string, string>
  line: number
}

export interface SourceMaskKeyframe {
  attrs: Record<string, string>
  line: number
}

export interface SourceMask {
  attrs: Record<string, string>
  points: SourcePoint[]
  keyframes: SourceMaskKeyframe[]
  line: number
}

export interface SourceTimelineAst {
  attrs: Record<string, string>
  tracks: SourceTrack[]
  markers: SourceMarker[]
  masks: SourceMask[]
  line: number
}

export interface SourceParseResult {
  ok: boolean
  issues: SourceIssue[]
  ast?: SourceTimelineAst
}

const TIMELINE_ATTRS = new Set(['width', 'height', 'fps', 'fade-in', 'fade-out', 'revision', 'cover'])
const STYLE_ATTRS = [
  'font-family',
  'font-size',
  'font-weight',
  'letter-spacing',
  'color',
  'align',
  'bold',
  'italic',
  'stroke-color',
  'stroke-width',
  'gradient',
  'background-color',
  'background-gradient',
  'background-radius',
  'background-stroke',
  'background-fit',
  'background-padding',
  'shadow-color',
  'shadow-blur',
  'shadow-offset-x',
  'shadow-offset-y',
  'rotate',
  'underline-color',
  'underline-width',
  'underline-offset',
  'line-height',
  'typesetting',
]
// "name" remains accepted on legacy files but is ignored: tracks have no custom names.
const TRACK_ATTRS = new Set([
  'kind', 'id', 'name', 'lang', 'muted', 'solo', 'volume', 'fade-in', 'fade-out', 'locked', 'hidden', ...STYLE_ATTRS,
])
const CLIP_ATTRS = new Set([
  'id', 'src', 'at', 'in', 'for', 'transition', 'audio-transition', 'blend',
  'x', 'y', 'scale', 'rotate', 'border-radius', 'opacity', 'flip-x',
  'volume', 'muted', 'fade-in', 'fade-out',
  'speed', 'freeze', 'crop-x', 'crop-y', 'crop-w', 'crop-h',
])
const KEYFRAME_ATTRS = new Set(['at', 'easing', 'x', 'y', 'scale', 'rotate', 'border-radius', 'opacity', 'flip-x'])
const ANIMATION_ATTRS = [
  'animation', 'animation-in', 'animation-out', 'animation-delay', 'animation-distance',
  'animation-easing', 'animation-loop', 'animation-loop-period', 'keyframes',
]
const OVERLAY_ATTRS_LIST = [
  'id', 'at', 'for', 'x', 'y', 'w', 'h', 'preset', 'opacity', 'blend', 'volume', 'muted', 'in',
  ...ANIMATION_ATTRS, 'frame-width', 'frame-color', 'frame-radius',
  ...STYLE_ATTRS,
]
const CUE_ATTRS = new Set(OVERLAY_ATTRS_LIST)
const TITLE_ATTRS = new Set(OVERLAY_ATTRS_LIST)
const MEDIA_ATTRS = new Set([...OVERLAY_ATTRS_LIST, 'src'])
const SHAPE_ATTRS = new Set([
  'id', 'at', 'for', 'x', 'y', 'w', 'h', 'shape', 'fill', 'gradient', 'stroke', 'radius', 'rotate', 'opacity', 'blend',
  ...ANIMATION_ATTRS,
])
const MOTION_ATTRS = new Set(['id', 'component', 'version', 'at', 'for', 'in', 'x', 'y', 'w', 'h', 'opacity', 'blend', 'seed', ...ANIMATION_ATTRS])
const TAKE_ATTRS = new Set(['src'])
const CLIP_MARKER_ATTRS = new Set(['id', 'at', 'for', 'name', 'comment', 'color'])
const GENERATION_ATTRS = new Set(['prompt', 'model', 'params', 'references'])
const PARAM_ATTRS = new Set(['name', 'value'])
const AUTOMATION_ATTRS = new Set<string>([])
const GAIN_ATTRS = new Set(['at', 'value'])
const DUCKING_ATTRS = new Set(['source-track', 'threshold', 'reduction', 'attack', 'release', 'hold-time'])
const EFFECT_ATTRS = new Set(['preset', 'brightness', 'contrast', 'saturation', 'hue', 'blur'])
const REGION_ATTRS = new Set(['x', 'y', 'w', 'h', 'mode', 'strength'])
const KEY_ATTRS = new Set(['color', 'similarity', 'softness', 'spill'])
const OUTLINE_ATTRS = new Set(['color', 'width'])
const AUDIO_EFFECT_ATTRS = new Set([
  'highpass',
  'lowpass',
  'bass',
  'mid',
  'treble',
  'compress',
  'threshold',
  'ratio',
  'attack',
  'release',
  'normalize',
  'denoise',
])
const MARKER_ATTRS = new Set(['id', 'at', 'name'])
const MASK_ATTRS = new Set(['id', 'clip', 'shape', 'x', 'y', 'w', 'h', 'feather', 'expansion', 'combine', 'inverted', 'opacity'])
const POINT_ATTRS = new Set(['x', 'y'])
const MASK_KEYFRAME_ATTRS = new Set(['at', 'x', 'y', 'w', 'h', 'opacity', 'easing'])
const TRACK_KINDS = new Set<TrackKind>(['video', 'audio', 'caption', 'text', 'graphics'])

const VOCABULARY_HINT =
  'Inside <timeline>: <track>, <marker>, <mask>. Inside <track>: <clip>, <cue>, <title>, <media>, <motion>, <shape>. ' +
  'Inside <motion>: <param>. Inside <clip>: <take>, <clip-marker>, <generation>, <keyframe>, <automation>, <ducking>, <effect>, <audio-effect>.'

function checkAttrs(
  element: string,
  attrs: Record<string, string>,
  allowed: Set<string>,
  line: number,
  issues: SourceIssue[],
): void {
  for (const name of Object.keys(attrs)) {
    if (allowed.has(name)) continue
    issues.push({
      severity: 'error',
      code: 'unknown-attribute',
      line,
      message: `<${element}> has no attribute "${name}".`,
      hint: `Allowed: ${[...allowed].join(', ')}.`,
      example: `<${element} ${[...allowed][0] ?? 'id'}="…">`,
    })
  }
}

/** Parse the `<timeline>` element of an HTML document into an AST. */
export function parseTimelineSource(html: string): SourceParseResult {
  const { tokens, issues } = tokenize(html)
  let index = tokens.findIndex((token) => token.kind === 'tag' && !token.tag.closing && token.tag.name === 'timeline')
  if (index < 0) {
    issues.push({
      severity: 'error',
      code: 'missing-timeline',
      message: 'No <timeline> element was found in this source.',
      hint: 'The source is an HTML file whose <timeline>…</timeline> element describes the timeline.',
      example: '<timeline width="1080" height="1920" fps="30">…</timeline>',
    })
    return { ok: false, issues }
  }

  const root = (tokens[index] as { kind: 'tag'; tag: RawTag }).tag
  checkAttrs('timeline', root.attrs, TIMELINE_ATTRS, root.line, issues)
  const ast: SourceTimelineAst = { attrs: root.attrs, tracks: [], markers: [], masks: [], line: root.line }

  let track: SourceTrack | null = null
  let clip: SourceClip | null = null
  let motion: SourceMotionItem | null = null
  let mask: SourceMask | null = null
  let inAutomation = false
  let inEffect: SourceEffect | null = null
  let pendingText: {
    type: 'cue' | 'title'
    attrs: Record<string, string>
    line: number
    text: string
    track: SourceTrack
  } | null = null

  const finishPendingText = () => {
    if (!pendingText) return
    pendingText.track.items.push({
      type: pendingText.type,
      attrs: pendingText.attrs,
      text: pendingText.text,
      line: pendingText.line,
    })
    pendingText = null
  }

  for (index += 1; index < tokens.length; index += 1) {
    const token = tokens[index]!
    if (token.kind === 'text') {
      if (pendingText) pendingText.text += token.text
      continue
    }
    const tag = token.tag
    const name = tag.name

    if (tag.closing) {
      if (name === 'timeline') {
        if (clip) {
          issues.push({ severity: 'error', code: 'unclosed-clip', line: clip.line, message: 'A <clip> was not closed before </timeline>.' })
        }
        if (motion) {
          issues.push({ severity: 'error', code: 'unclosed-motion', line: motion.line, message: 'A <motion> was not closed before </timeline>.' })
        }
        break
      }
      if (pendingText) {
        if (name === pendingText.type) {
          finishPendingText()
          continue
        }
        issues.push({
          severity: 'error',
          code: 'unexpected-tag',
          line: tag.line,
          message: `<${pendingText.type}> only holds text — found </${name}> inside it.`,
        })
        finishPendingText()
        continue
      }
      if (name === 'track') {
        if (clip) {
          issues.push({ severity: 'error', code: 'unclosed-clip', line: clip.line, message: 'A <clip> was not closed before </track>.' })
          clip = null
          inAutomation = false
          inEffect = null
        }
        if (motion) {
          issues.push({ severity: 'error', code: 'unclosed-motion', line: motion.line, message: 'A <motion> was not closed before </track>.' })
          motion = null
        }
        track = null
        continue
      }
      if (name === 'motion') {
        if (motion) motion = null
        else issues.push({ severity: 'error', code: 'stray-closing-tag', line: tag.line, message: 'A </motion> has no matching <motion>.' })
        continue
      }
      if (name === 'param') {
        if (!motion) issues.push({ severity: 'error', code: 'stray-closing-tag', line: tag.line, message: 'A </param> has no matching <param>.' })
        continue
      }
      if (name === 'clip') {
        if (clip) {
          clip = null
          inAutomation = false
          inEffect = null
        } else {
          issues.push({ severity: 'error', code: 'stray-closing-tag', line: tag.line, message: 'A </clip> has no matching <clip>.' })
        }
        continue
      }
      if (name === 'mask') {
        if (mask) mask = null
        else issues.push({ severity: 'error', code: 'stray-closing-tag', line: tag.line, message: 'A </mask> has no matching <mask>.' })
        continue
      }
      if (name === 'automation') {
        if (clip && inAutomation) inAutomation = false
        else issues.push({ severity: 'error', code: 'stray-closing-tag', line: tag.line, message: 'A </automation> has no matching <automation>.' })
        continue
      }
      if (name === 'effect') {
        if (clip && inEffect) inEffect = null
        else issues.push({ severity: 'error', code: 'stray-closing-tag', line: tag.line, message: 'A </effect> has no matching <effect>.' })
        continue
      }
      if (name === 'cue' || name === 'title') {
        issues.push({ severity: 'error', code: 'stray-closing-tag', line: tag.line, message: `A </${name}> has no matching <${name}>.` })
        continue
      }
      if (
        name === 'media' || name === 'shape' || name === 'keyframe' || name === 'region' || name === 'key' ||
        name === 'outline' || name === 'gain' ||
        name === 'point' || name === 'mask-keyframe' || name === 'ducking' || name === 'audio-effect' || name === 'marker' ||
        name === 'take' || name === 'clip-marker' || name === 'generation'
      ) {
        continue
      }
      issues.push({
        severity: 'error',
        code: 'unknown-element',
        line: tag.line,
        message: `Unexpected </${name}>.`,
        hint: VOCABULARY_HINT,
      })
      continue
    }

    // ── opening and self-closing tags ─────────────────────────────────────────
    if (pendingText) {
      issues.push({
        severity: 'error',
        code: 'unexpected-tag',
        line: tag.line,
        message: `<${pendingText.type}> only holds text — found <${name}> inside it.`,
      })
      finishPendingText()
      // fall through: handle the tag at its own level
    }

    if (motion) {
      if (name === 'param') {
        checkAttrs('param', tag.attrs, PARAM_ATTRS, tag.line, issues)
        if (!tag.attrs.name) {
          issues.push({
            severity: 'error',
            code: 'param-name-required',
            line: tag.line,
            message: '<param> needs name="…".',
            example: '<param name="headline" value="蓝蝶"/>',
          })
        }
        if (tag.attrs.value === undefined) {
          issues.push({
            severity: 'error',
            code: 'param-value-required',
            line: tag.line,
            message: '<param> needs value="…".',
            example: '<param name="headline" value="蓝蝶"/>',
          })
        }
        motion.params.push({ name: tag.attrs.name, value: tag.attrs.value ?? '', line: tag.line })
        continue
      }
      issues.push({
        severity: 'error',
        code: 'element-misplaced',
        line: tag.line,
        message: `<${name}> cannot sit inside <motion> — only <param> children are allowed.`,
        hint: VOCABULARY_HINT,
      })
      continue
    }

    if (name === 'track') {
      if (track) {
        issues.push({ severity: 'error', code: 'nested-track', line: tag.line, message: 'A <track> cannot contain another <track>.' })
        continue
      }
      checkAttrs('track', tag.attrs, TRACK_ATTRS, tag.line, issues)
      if (!tag.attrs.kind) {
        issues.push({
          severity: 'error',
          code: 'track-kind-required',
          line: tag.line,
          message: '<track> needs kind="…".',
          example: '<track kind="video">…</track>',
          hint: `One of: ${[...TRACK_KINDS].join(', ')}.`,
        })
      } else if (!TRACK_KINDS.has(tag.attrs.kind as TrackKind)) {
        issues.push({
          severity: 'error',
          code: 'unknown-track-kind',
          line: tag.line,
          message: `Unknown track kind "${tag.attrs.kind}".`,
          hint: `Use one of: ${[...TRACK_KINDS].join(', ')}.`,
        })
      }
      track = { kind: tag.attrs.kind ?? 'video', attrs: tag.attrs, items: [], line: tag.line }
      ast.tracks.push(track)
      continue
    }

    if (name === 'marker' || name === 'mask') {
      if (track || clip || mask) {
        issues.push({
          severity: 'error',
          code: 'element-misplaced',
          line: tag.line,
          message: `<${name}> belongs directly under <timeline>.`,
          hint: VOCABULARY_HINT,
        })
        continue
      }
      if (name === 'marker') {
        checkAttrs('marker', tag.attrs, MARKER_ATTRS, tag.line, issues)
        if (tag.attrs.at === undefined) {
          issues.push({
            severity: 'error',
            code: 'marker-at-required',
            line: tag.line,
            message: '<marker> needs at="…" (its time on the timeline).',
            example: '<marker at="1.5s" name="chorus"/>',
          })
        }
        ast.markers.push({ attrs: tag.attrs, line: tag.line })
        continue
      }
      checkAttrs('mask', tag.attrs, MASK_ATTRS, tag.line, issues)
      if (!tag.attrs.clip) {
        issues.push({
          severity: 'error',
          code: 'mask-clip-required',
          line: tag.line,
          message: '<mask> needs clip="…" (the clip it masks).',
          example: '<mask clip="clip-id" shape="rectangle" x="0.2" y="0.2" w="0.6" h="0.6"/>',
        })
      }
      const node: SourceMask = { attrs: tag.attrs, points: [], keyframes: [], line: tag.line }
      ast.masks.push(node)
      if (!tag.selfClose) mask = node
      continue
    }

    if (name === 'motion') {
      if (!track) {
        issues.push({ severity: 'error', code: 'element-outside-track', line: tag.line, message: '<motion> belongs inside a <track>.' })
        continue
      }
      if (track.kind !== 'graphics') {
        issues.push({
          severity: 'error',
          code: 'motion-on-wrong-track',
          line: tag.line,
          message: '<motion> belongs on a graphics track.',
          hint: '<track kind="graphics">…</track>',
        })
      }
      checkAttrs('motion', tag.attrs, MOTION_ATTRS, tag.line, issues)
      if (!tag.attrs.component) {
        issues.push({
          severity: 'error',
          code: 'motion-component-required',
          line: tag.line,
          message: '<motion> needs component="…" (the template id).',
          example: '<motion component="blue-butterfly" at="0s" for="12s"/>',
        })
      }
      if (!tag.attrs.for) {
        issues.push({
          severity: 'error',
          code: 'item-duration-required',
          line: tag.line,
          message: '<motion> needs for="…" (how long it stays on screen).',
          example: '<motion component="blue-butterfly" at="0s" for="12s"/>',
        })
      }
      if (!tag.attrs.at) {
        issues.push({
          severity: 'error',
          code: 'item-start-required',
          line: tag.line,
          message: '<motion> needs at="…" (when it appears).',
          example: '<motion component="blue-butterfly" at="0s" for="12s"/>',
        })
      }
      const item: SourceMotionItem = { type: 'motion', attrs: tag.attrs, params: [], line: tag.line }
      track.items.push(item)
      if (!tag.selfClose) motion = item
      continue
    }

    if (name === 'param') {
      issues.push({
        severity: 'error',
        code: 'param-outside-motion',
        line: tag.line,
        message: '<param> belongs inside <motion>…</motion>.',
        example: '<motion component="blue-butterfly"><param name="headline" value="蓝蝶"/></motion>',
      })
      continue
    }

    if (name === 'clip' || name === 'cue' || name === 'title' || name === 'media' || name === 'shape') {
      if (!track) {
        issues.push({ severity: 'error', code: 'element-outside-track', line: tag.line, message: `<${name}> belongs inside a <track>.` })
        continue
      }
      if (name === 'clip') {
        if (clip) {
          issues.push({ severity: 'error', code: 'nested-clip', line: tag.line, message: 'A <clip> cannot contain another <clip>.', hint: 'Put each clip on the track, one after another.' })
          continue
        }
        checkAttrs('clip', tag.attrs, CLIP_ATTRS, tag.line, issues)
        if (!tag.attrs.src) {
          issues.push({ severity: 'error', code: 'clip-src-required', line: tag.line, message: '<clip> needs a src="…" file.', example: '<clip src="assets/a.mp4" at="0s" for="4s"/>' })
        }
        if (!tag.attrs.for) {
          issues.push({ severity: 'error', code: 'clip-duration-required', line: tag.line, message: '<clip> needs for="…" (how many seconds it occupies).', example: '<clip src="assets/a.mp4" at="0s" for="4s"/>', hint: 'Time units: 4s (seconds) or 120f (frames at the timeline fps).' })
        }
        if (track.kind === 'caption' || track.kind === 'text' || track.kind === 'graphics') {
          issues.push({ severity: 'error', code: 'clip-on-item-track', line: tag.line, message: `<clip> cannot sit on a ${track.kind} track.`, hint: 'Clips belong on video or audio tracks.' })
        }
        const next: SourceClip = {
          type: 'clip',
          attrs: tag.attrs,
          takes: [],
          markers: [],
          keyframes: [],
          automation: [],
          line: tag.line,
        }
        track.items.push(next)
        if (!tag.selfClose) clip = next
        continue
      }

      const attrSet =
        name === 'cue' ? CUE_ATTRS : name === 'title' ? TITLE_ATTRS : name === 'shape' ? SHAPE_ATTRS : MEDIA_ATTRS
      checkAttrs(name, tag.attrs, attrSet, tag.line, issues)
      if (name === 'cue' && track.kind !== 'caption') {
        issues.push({ severity: 'error', code: 'cue-on-wrong-track', line: tag.line, message: '<cue> belongs on a caption track.', hint: '<track kind="caption">…</track>' })
      }
      if (name === 'title' && track.kind !== 'text') {
        issues.push({ severity: 'error', code: 'title-on-wrong-track', line: tag.line, message: '<title> belongs on a text track.', hint: '<track kind="text">…</track>' })
      }
      if (name === 'media' && track.kind !== 'graphics') {
        issues.push({ severity: 'error', code: 'media-on-wrong-track', line: tag.line, message: '<media> belongs on a graphics track.', hint: '<track kind="graphics">…</track>' })
      }
      if (name === 'shape' && track.kind !== 'graphics') {
        issues.push({ severity: 'error', code: 'shape-on-wrong-track', line: tag.line, message: '<shape> belongs on a graphics track.', hint: '<track kind="graphics">…</track>' })
      }
      if (!tag.attrs.for) {
        issues.push({ severity: 'error', code: 'item-duration-required', line: tag.line, message: `<${name}> needs for="…" (how long it stays on screen).`, example: `<${name} at="0s" for="2s">…</${name}>` })
      }
      if (!tag.attrs.at) {
        issues.push({ severity: 'error', code: 'item-start-required', line: tag.line, message: `<${name}> needs at="…" (when it appears).`, example: `<${name} at="0s" for="2s">…</${name}>` })
      }
      if (name === 'media') {
        if (!tag.attrs.src) {
          issues.push({ severity: 'error', code: 'overlay-src-required', line: tag.line, message: '<media> needs a src="…" file.', example: '<media src="assets/pip.mp4" at="0s" for="3s" x="0.7" y="0.05" w="0.25" h="0.25"/>' })
        }
        track.items.push({ type: 'media', attrs: tag.attrs, text: '', line: tag.line })
        continue
      }
      if (name === 'shape') {
        if (tag.attrs.shape !== undefined && !['rect', 'ellipse', 'line', 'arrow'].includes(tag.attrs.shape)) {
          issues.push({ severity: 'error', code: 'bad-shape', line: tag.line, message: `shape="${tag.attrs.shape}" must be rect, ellipse, line or arrow.` })
        }
        track.items.push({ type: 'shape', attrs: tag.attrs, text: '', line: tag.line })
        continue
      }
      const pendingType: 'cue' | 'title' = name === 'cue' ? 'cue' : 'title'
      if (tag.selfClose) {
        track.items.push({ type: pendingType, attrs: tag.attrs, text: '', line: tag.line })
      } else {
        pendingText = { type: pendingType, attrs: tag.attrs, line: tag.line, text: '', track }
      }
      continue
    }

    if (name === 'take') {
      if (!clip || inEffect || inAutomation) {
        issues.push({
          severity: 'error',
          code: 'take-outside-clip',
          line: tag.line,
          message: '<take> belongs inside a <clip>…</clip>.',
          example: '<clip src="assets/a.mp4" for="4s"><take src="assets/b.mp4"/></clip>',
        })
        continue
      }
      checkAttrs('take', tag.attrs, TAKE_ATTRS, tag.line, issues)
      if (!tag.attrs.src) {
        issues.push({
          severity: 'error',
          code: 'take-src-required',
          line: tag.line,
          message: '<take> needs src="…" file.',
          example: '<take src="assets/b.mp4"/>',
        })
      }
      clip.takes.push({ attrs: tag.attrs, line: tag.line })
      continue
    }

    if (name === 'clip-marker') {
      if (!clip || inEffect || inAutomation) {
        issues.push({
          severity: 'error',
          code: 'clip-marker-outside-clip',
          line: tag.line,
          message: '<clip-marker> belongs inside a <clip>…</clip>.',
          example: '<clip src="assets/a.mp4" for="4s"><clip-marker at="1.5s" name="回头" color="red"/></clip>',
        })
        continue
      }
      checkAttrs('clip-marker', tag.attrs, CLIP_MARKER_ATTRS, tag.line, issues)
      if (tag.attrs.at === undefined) {
        issues.push({
          severity: 'error',
          code: 'clip-marker-at-required',
          line: tag.line,
          message: '<clip-marker> needs at="…" (its time in the source).',
          example: '<clip-marker at="1.5s" name="回头"/>',
        })
      }
      if (tag.attrs.color !== undefined && !isClipMarkerColor(tag.attrs.color)) {
        issues.push({
          severity: 'error',
          code: 'bad-clip-marker-color',
          line: tag.line,
          message: `color="${tag.attrs.color}" must be one of: ${CLIP_MARKER_COLORS.join(', ')}.`,
          example: 'color="red"',
        })
      }
      clip.markers.push({ attrs: tag.attrs, line: tag.line })
      continue
    }

    if (name === 'generation') {
      if (!clip || inEffect || inAutomation) {
        issues.push({
          severity: 'error',
          code: 'generation-outside-clip',
          line: tag.line,
          message: '<generation> belongs inside a <clip>…</clip>.',
          example: '<clip src="assets/a.mp4" for="4s"><generation model="seedream-4.0" prompt="一只猫"/></clip>',
        })
        continue
      }
      checkAttrs('generation', tag.attrs, GENERATION_ATTRS, tag.line, issues)
      clip.generation = { attrs: tag.attrs, line: tag.line }
      continue
    }

    if (name === 'keyframe') {
      if (!clip) {
        issues.push({ severity: 'error', code: 'keyframe-outside-clip', line: tag.line, message: '<keyframe> belongs inside a <clip>…</clip>.' })
        continue
      }
      if (inEffect || inAutomation) {
        issues.push({ severity: 'error', code: 'element-misplaced', line: tag.line, message: `<${name}> does not belong here.`, hint: VOCABULARY_HINT })
        continue
      }
      checkAttrs('keyframe', tag.attrs, KEYFRAME_ATTRS, tag.line, issues)
      if (!tag.attrs.at) {
        issues.push({ severity: 'error', code: 'keyframe-at-required', line: tag.line, message: '<keyframe> needs at="…".', example: '<keyframe at="0s" scale="1.05"/>', hint: 'Clip-local seconds (0.5s, 30f) or a percentage (50%, 100%).' })
      }
      clip.keyframes.push({ attrs: tag.attrs, line: tag.line })
      continue
    }

    if (name === 'automation') {
      if (!clip || inEffect) {
        issues.push({ severity: 'error', code: 'element-misplaced', line: tag.line, message: '<automation> belongs inside a <clip>…</clip>.', hint: '<clip …><automation><gain at="0.5s" value="0.4"/></automation></clip>' })
        continue
      }
      checkAttrs('automation', tag.attrs, AUTOMATION_ATTRS, tag.line, issues)
      if (!tag.selfClose) inAutomation = true
      continue
    }

    if (name === 'gain') {
      if (!clip || !inAutomation) {
        issues.push({ severity: 'error', code: 'gain-outside-automation', line: tag.line, message: '<gain> belongs inside <automation>…</automation>.', example: '<automation><gain at="0.5s" value="0.4"/></automation>' })
        continue
      }
      checkAttrs('gain', tag.attrs, GAIN_ATTRS, tag.line, issues)
      if (tag.attrs.at === undefined) {
        issues.push({ severity: 'error', code: 'gain-at-required', line: tag.line, message: '<gain> needs at="…" (clip-local seconds).', example: '<gain at="0.5s" value="0.4"/>' })
      }
      if (tag.attrs.value === undefined) {
        issues.push({ severity: 'error', code: 'gain-value-required', line: tag.line, message: '<gain> needs value="…" (0–1).', example: '<gain at="0.5s" value="0.4"/>' })
      }
      clip.automation.push({ attrs: tag.attrs, line: tag.line })
      continue
    }

    if (name === 'ducking') {
      if (!clip || inEffect || inAutomation) {
        issues.push({ severity: 'error', code: 'element-misplaced', line: tag.line, message: '<ducking> belongs inside a <clip>…</clip>.', hint: '<ducking source-track="dialogue-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>' })
        continue
      }
      checkAttrs('ducking', tag.attrs, DUCKING_ATTRS, tag.line, issues)
      clip.ducking = { attrs: tag.attrs, line: tag.line }
      continue
    }

    if (name === 'effect') {
      if (!clip || inAutomation) {
        issues.push({ severity: 'error', code: 'element-misplaced', line: tag.line, message: '<effect> belongs inside a <clip>…</clip>.', hint: '<effect brightness="0.95" contrast="1.1"/>' })
        continue
      }
      checkAttrs('effect', tag.attrs, EFFECT_ATTRS, tag.line, issues)
      const node: SourceEffect = clip.effect ?? { attrs: tag.attrs, regions: [], line: tag.line }
      clip.effect = node
      if (!tag.selfClose) inEffect = node
      continue
    }

    if (name === 'region') {
      if (!clip || !inEffect) {
        issues.push({ severity: 'error', code: 'region-outside-effect', line: tag.line, message: '<region> belongs inside <effect>…</effect>.', example: '<effect><region x="0.1" y="0.1" w="0.3" h="0.2" mode="blur" strength="12"/></effect>' })
        continue
      }
      checkAttrs('region', tag.attrs, REGION_ATTRS, tag.line, issues)
      inEffect.regions.push({ attrs: tag.attrs, line: tag.line })
      continue
    }

    if (name === 'key') {
      if (!clip || !inEffect) {
        issues.push({
          severity: 'error',
          code: 'key-outside-effect',
          line: tag.line,
          message: '<key> belongs inside <effect>…</effect>.',
          example: '<effect><key color="#00ff00" similarity="0.25" softness="0.1" spill="0.5"/></effect>',
        })
        continue
      }
      checkAttrs('key', tag.attrs, KEY_ATTRS, tag.line, issues)
      inEffect.key = { attrs: tag.attrs, line: tag.line }
      continue
    }

    if (name === 'outline') {
      if (!clip || !inEffect) {
        issues.push({
          severity: 'error',
          code: 'outline-outside-effect',
          line: tag.line,
          message: '<outline> belongs inside <effect>…</effect>.',
          example: '<effect><outline color="#ffffff" width="8"/></effect>',
        })
        continue
      }
      checkAttrs('outline', tag.attrs, OUTLINE_ATTRS, tag.line, issues)
      inEffect.outline = { attrs: tag.attrs, line: tag.line }
      continue
    }

    if (name === 'audio-effect') {
      if (!clip || inEffect || inAutomation) {
        issues.push({ severity: 'error', code: 'element-misplaced', line: tag.line, message: '<audio-effect> belongs inside a <clip>…</clip>.', hint: '<audio-effect highpass="120" bass="3" compress="true"/>' })
        continue
      }
      checkAttrs('audio-effect', tag.attrs, AUDIO_EFFECT_ATTRS, tag.line, issues)
      clip.audioEffect = { attrs: tag.attrs, line: tag.line }
      continue
    }

    if (name === 'point' || name === 'mask-keyframe') {
      if (!mask) {
        issues.push({
          severity: 'error',
          code: name === 'point' ? 'point-outside-mask' : 'mask-keyframe-outside-mask',
          line: tag.line,
          message: `<${name}> belongs inside <mask>…</mask>.`,
        })
        continue
      }
      if (name === 'point') {
        checkAttrs('point', tag.attrs, POINT_ATTRS, tag.line, issues)
        mask.points.push({ attrs: tag.attrs, line: tag.line })
        continue
      }
      checkAttrs('mask-keyframe', tag.attrs, MASK_KEYFRAME_ATTRS, tag.line, issues)
      if (!tag.attrs.at) {
        issues.push({ severity: 'error', code: 'mask-keyframe-at-required', line: tag.line, message: '<mask-keyframe> needs at="…".', example: '<mask-keyframe at="0.5s" x="0.1" y="0.1" w="0.4" h="0.4"/>' })
      }
      mask.keyframes.push({ attrs: tag.attrs, line: tag.line })
      continue
    }

    issues.push({
      severity: 'error',
      code: 'unknown-element',
      line: tag.line,
      message: `<${name}> is not part of the timeline source.`,
      hint: VOCABULARY_HINT,
    })
  }

  if (pendingText) finishPendingText()
  const ok = !issues.some((issue) => issue.severity === 'error')
  return { ok, issues, ast }
}

// ============================================================
// Value parsing
// ============================================================

function parseTimeValue(value: string, fps: number): number | null {
  const v = value.trim()
  if (v === '0') return 0
  const match = /^(-?\d+(?:\.\d+)?)(s|f)$/.exec(v)
  if (!match) return null
  const amount = Number(match[1])
  return match[2] === 's' ? amount : amount / fps
}

function parseNumberOf(value: string): number | null {
  const v = value.trim()
  if (!/^-?\d+(?:\.\d+)?$/.test(v)) return null
  return Number(v)
}

function parseRatio(value: string): number | null {
  const v = value.trim()
  const percent = /^(-?\d+(?:\.\d+)?)%$/.exec(v)
  if (percent) return Number(percent[1]) / 100
  return parseNumberOf(v)
}

function parseAngle(value: string): number | null {
  const v = value.trim()
  const deg = /^(-?\d+(?:\.\d+)?)deg$/.exec(v)
  if (deg) return Number(deg[1])
  return parseNumberOf(v)
}

function parseBoolean(value: string): boolean | null {
  const v = value.trim().toLowerCase()
  if (v === 'true' || v === '' || v === '1') return true
  if (v === 'false' || v === '0') return false
  return null
}

/** Shortest decimal text that parses back to the same number, without scientific notation. */
function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0'
  if (Object.is(value, -0)) return '0'
  const text = String(value)
  if (!/[eE]/.test(text)) return text
  return value.toFixed(12).replace(/\.?0+$/, '')
}

function formatTime(seconds: number): string {
  return `${formatNumber(seconds)}s`
}

// ============================================================
// Compiler
// ============================================================

export interface CompileOptions {
  /** The timeline's name (the `<title>` of the source, or the folder's slug). */
  name: string
  /** Resolve a source-relative path (`assets/a.mp4`) to the path stored in the document. */
  resolveSrc?: (src: string) => string
  /**
   * Motion component manifests keyed by component id. When supplied, `<motion>` references and
   * parameters are validated against their schema; without it the source still compiles (the
   * runtime/host validates against `component.json`).
   */
  motionComponents?: Record<string, MotionComponentManifest>
}

export interface TimelineCompileResult {
  ok: boolean
  issues: SourceIssue[]
  doc?: EditDocument
}

const TRANSITION_KINDS = new Set<string>(Object.keys(TRANSITIONS))
const AUDIO_TRANSITION_KINDS = new Set<string>(Object.keys(AUDIO_TRANSITIONS))
const EFFECT_PRESET_NAMES = new Set<string>(Object.keys(EFFECT_PRESETS))
const ANIMATION_NAMES = new Set<string>(Object.keys(TEXT_ANIMATIONS))

export function compileTimelineSource(sourceHtml: string, options: CompileOptions): TimelineCompileResult {
  const parsed = parseTimelineSource(sourceHtml)
  const issues: SourceIssue[] = [...parsed.issues]
  if (!parsed.ast) return { ok: false, issues }
  const ast = parsed.ast

  let totalErrors = issues.filter((issue) => issue.severity === 'error').length
  const add = (issue: SourceIssue) => {
    if (issue.severity === 'error') totalErrors += 1
    issues.push(issue)
  }

  const ANIMATION_EASING_NAMES = new Set<string>(Object.keys(ANIMATION_EASINGS))
  const ANIMATION_LOOP_NAMES = new Set<string>(Object.keys(ANIMATION_LOOPS))

  /** Read animation preset/tuning attributes into a TextAnimation; issues are added, never thrown. */
  const parseOverlayAnimation = (attrs: Record<string, string>, line: number): TextAnimation | undefined => {
    const tuningAttrNames = ANIMATION_ATTRS.filter((name) => name !== 'keyframes')
    if (!tuningAttrNames.some((name) => attrs[name] !== undefined)) return undefined
    let preset: TextAnimationPreset = 'fade'
    if (attrs.animation !== undefined && attrs.animation !== '') {
      if (!ANIMATION_NAMES.has(attrs.animation)) {
        add({
          severity: 'error', code: 'unknown-animation', line,
          message: `Unknown animation "${attrs.animation}".`,
          hint: `Use one of: ${[...ANIMATION_NAMES].join(', ')}.`,
          example: 'animation="fade"',
        })
        return undefined
      }
      preset = attrs.animation as TextAnimationPreset
    }
    const animation: TextAnimation = { preset }
    const durationAttr = (name: 'animation-in' | 'animation-out' | 'animation-delay' | 'animation-loop-period') => {
      const value = timeAttr(attrs, name, line)
      if (value === undefined) return undefined
      if (value < 0) {
        add({ severity: 'error', code: 'out-of-range', line, message: `${name} cannot be negative.` })
        return undefined
      }
      if (name === 'animation-loop-period' && (value <= 0 || value > 60)) {
        add({ severity: 'error', code: 'out-of-range', line, message: 'animation-loop-period must be between 0 and 60 seconds.' })
        return undefined
      }
      return value
    }
    const inDuration = durationAttr('animation-in')
    const outDuration = durationAttr('animation-out')
    const delay = durationAttr('animation-delay')
    const loopPeriod = durationAttr('animation-loop-period')
    if (inDuration !== undefined) animation.inDuration = inDuration
    if (outDuration !== undefined) animation.outDuration = outDuration
    if (delay !== undefined && delay > 0) animation.delay = delay
    if (loopPeriod !== undefined) animation.loopPeriod = loopPeriod
    if (attrs['animation-distance'] !== undefined) {
      const distance = parseNumberOf(attrs['animation-distance'])
      if (distance === null || distance < 0 || distance > 1) {
        add({ severity: 'error', code: 'out-of-range', line, message: 'animation-distance must be a number between 0 and 1.', example: 'animation-distance="0.25"' })
      } else animation.distance = distance
    }
    if (attrs['animation-easing'] !== undefined) {
      if (!ANIMATION_EASING_NAMES.has(attrs['animation-easing'])) {
        add({
          severity: 'error', code: 'bad-animation-easing', line,
          message: `Unknown animation easing "${attrs['animation-easing']}".`,
          hint: `Use one of: ${[...ANIMATION_EASING_NAMES].join(', ')}.`,
        })
      } else animation.easing = attrs['animation-easing'] as TextAnimationEasing
    }
    if (attrs['animation-loop'] !== undefined) {
      if (!ANIMATION_LOOP_NAMES.has(attrs['animation-loop'])) {
        add({
          severity: 'error', code: 'bad-animation-loop', line,
          message: `Unknown animation loop "${attrs['animation-loop']}".`,
          hint: `Use one of: ${[...ANIMATION_LOOP_NAMES].join(', ')}.`,
        })
      } else animation.loop = attrs['animation-loop'] as TextAnimationLoop
    }
    return animation
  }

  /** Read the keyframes JSON attribute ([{at, x?, y?, scale?, rotate?, opacity?, easing?}]). */
  const parseOverlayKeyframes = (attrs: Record<string, string>, line: number): OverlayKeyframe[] | undefined => {
    const raw = attrs.keyframes
    if (raw === undefined || raw.trim() === '') return undefined
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (error) {
      add({
        severity: 'error', code: 'bad-overlay-keyframes', line,
        message: `keyframes is not valid JSON: ${error instanceof Error ? error.message : String(error)}.`,
        example: 'keyframes="[{\"at\":0,\"scale\":0.8},{\"at\":0.4,\"scale\":1,\"easing\":\"back\"}]"',
      })
      return undefined
    }
    if (!Array.isArray(parsed)) {
      add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: 'keyframes must be a JSON array of objects.' })
      return undefined
    }
    if (parsed.length > 200) {
      add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `Too many keyframes (${parsed.length} > 200).` })
      return undefined
    }
    const out: OverlayKeyframe[] = []
    const allowed = new Set(['at', 'x', 'y', 'scale', 'rotate', 'opacity', 'easing'])
    for (let i = 0; i < parsed.length; i++) {
      const entry = parsed[i]
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `keyframes[${i}] must be an object.` })
        continue
      }
      const record = entry as Record<string, unknown>
      for (const name of Object.keys(record)) {
        if (!allowed.has(name)) {
          add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `keyframes[${i}] has unknown field "${name}".` })
        }
      }
      const at = record.at
      if (typeof at !== 'number' || !Number.isFinite(at) || at < 0) {
        add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `keyframes[${i}].at must be a number >= 0 (local seconds).` })
        continue
      }
      const kf: OverlayKeyframe = { at }
      const numeric = (name: 'x' | 'y' | 'rotate'): number | undefined => {
        const value = record[name]
        if (value === undefined) return undefined
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `keyframes[${i}].${name} must be a finite number.` })
          return undefined
        }
        return value
      }
      const x = numeric('x')
      const y = numeric('y')
      const rotate = numeric('rotate')
      if (x !== undefined) kf.x = x
      if (y !== undefined) kf.y = y
      if (rotate !== undefined) kf.rotate = Math.min(3600, Math.max(-3600, rotate))
      if (record.scale !== undefined) {
        const scale = record.scale
        if (typeof scale !== 'number' || !Number.isFinite(scale) || scale < 0 || scale > 20) {
          add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `keyframes[${i}].scale must be between 0 and 20.` })
        } else kf.scale = scale
      }
      if (record.opacity !== undefined) {
        const opacity = record.opacity
        if (typeof opacity !== 'number' || !Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
          add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `keyframes[${i}].opacity must be between 0 and 1.` })
        } else kf.opacity = opacity
      }
      if (record.easing !== undefined) {
        if (typeof record.easing !== 'string' || !ANIMATION_EASING_NAMES.has(record.easing)) {
          add({ severity: 'error', code: 'bad-overlay-keyframes', line, message: `keyframes[${i}].easing must be one of: ${[...ANIMATION_EASING_NAMES].join(', ')}.` })
        } else kf.easing = record.easing as TextAnimationEasing
      }
      out.push(kf)
    }
    out.sort((left, right) => left.at - right.at)
    return out.length > 0 ? out : undefined
  }

  // ── settings ────────────────────────────────────────────────────────────────
  const rootAttrs = ast.attrs
  const settings: EditSettings = { ...DEFAULT_SETTINGS }
  let revision = 0
  if (rootAttrs.revision !== undefined) {
    const n = parseNumberOf(rootAttrs.revision)
    if (n === null || n < 0 || !Number.isInteger(n)) {
      add({ severity: 'error', code: 'bad-revision', line: ast.line, message: `revision must be a non-negative integer (got "${rootAttrs.revision}").` })
    } else revision = n
  }
  if (rootAttrs.width !== undefined) {
    const n = parseNumberOf(rootAttrs.width)
    if (n === null || n <= 0) {
      add({ severity: 'error', code: 'bad-width', line: ast.line, message: `width must be a positive number (got "${rootAttrs.width}").`, example: 'width="1080"' })
    } else settings.width = n
  }
  if (rootAttrs.height !== undefined) {
    const n = parseNumberOf(rootAttrs.height)
    if (n === null || n <= 0) {
      add({ severity: 'error', code: 'bad-height', line: ast.line, message: `height must be a positive number (got "${rootAttrs.height}").`, example: 'height="1920"' })
    } else settings.height = n
  }
  if (rootAttrs.fps !== undefined) {
    const n = parseNumberOf(rootAttrs.fps)
    if (n === null || n < MIN_FPS || n > MAX_FPS) {
      add({ severity: 'error', code: 'bad-fps', line: ast.line, message: `fps must be ${MIN_FPS}–${MAX_FPS} (got "${rootAttrs.fps}").`, example: 'fps="30"' })
    } else settings.frameRate = n
  }
  // Whole-cut sound fades: seconds from the cut's own start and end.
  const settingsFade: { fadeIn: number; fadeOut: number } = { fadeIn: 0, fadeOut: 0 }
  for (const [attr, key] of [['fade-in', 'fadeIn'], ['fade-out', 'fadeOut']] as const) {
    const raw = rootAttrs[attr]
    if (raw === undefined) continue
    const parsed = parseTimeValue(raw, settings.frameRate)
    if (parsed === null || parsed < 0) {
      add({
        severity: 'error', code: 'bad-master-fade', line: ast.line,
        message: `${attr}="${raw}" is not a non-negative time.`,
        example: `${attr}="0.8s"`,
      })
    } else settingsFade[key] = parsed
  }
  if (settingsFade.fadeIn > 0 || settingsFade.fadeOut > 0) settings.masterFade = settingsFade

  const resolveSrc = options.resolveSrc ?? ((src: string) => src)
  const coverAttr = (rootAttrs.cover ?? '').trim()
  const cover = coverAttr ? resolveSrc(coverAttr) : undefined

  const blendAttr = (attrs: Record<string, string>, line: number): BlendMode | undefined => {
    if (attrs.blend === undefined) return undefined
    if (isBlendMode(attrs.blend)) {
      return attrs.blend === 'normal' ? undefined : attrs.blend
    }
    add({
      severity: 'error',
      code: 'unknown-blend-mode',
      line,
      message: `Unknown blend mode "${attrs.blend}".`,
      hint: `Use one of: ${Object.keys(BLEND_MODES).join(', ')}.`,
      example: 'blend="screen"',
    })
    return undefined
  }

  // ── value helpers ───────────────────────────────────────────────────────────
  const timeOrIssue = (value: string, line: number, field: string): number | null => {
    const parsedTime = parseTimeValue(value, settings.frameRate)
    if (parsedTime === null) {
      add({
        severity: 'error', code: 'bad-time', line,
        message: `${field}="${value}" is not a time.`,
        hint: 'Write seconds as 4s (or 1.5s) and frames as 120f.',
        example: `${field}="2s"`,
      })
    }
    return parsedTime
  }

  const timeAttr = (attrs: Record<string, string>, name: string, line: number): number | undefined => {
    const raw = attrs[name]
    if (raw === undefined) return undefined
    return timeOrIssue(raw, line, name) ?? undefined
  }

  const numAttr = (
    attrs: Record<string, string>,
    name: string,
    line: number,
    min?: number,
    max?: number,
    example?: string,
  ): number | undefined => {
    const raw = attrs[name]
    if (raw === undefined) return undefined
    const value = parseNumberOf(raw)
    if (value === null) {
      add({ severity: 'error', code: 'bad-number', line, message: `${name}="${raw}" is not a number.`, ...(example ? { example } : {}) })
      return undefined
    }
    if (min !== undefined && value < min) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be at least ${min}.` })
      return undefined
    }
    if (max !== undefined && value > max) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be at most ${max}.` })
      return undefined
    }
    return value
  }

  const ratioAttr = (
    attrs: Record<string, string>,
    name: string,
    line: number,
    min?: number,
    max?: number,
    example?: string,
  ): number | undefined => {
    const raw = attrs[name]
    if (raw === undefined) return undefined
    const value = parseRatio(raw)
    if (value === null) {
      add({ severity: 'error', code: 'bad-number', line, message: `${name}="${raw}" is not a number.`, ...(example ? { example } : {}) })
      return undefined
    }
    if (min !== undefined && value < min) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be at least ${min}.` })
      return undefined
    }
    if (max !== undefined && value > max) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be at most ${max}.` })
      return undefined
    }
    return value
  }

  const angleAttr = (
    attrs: Record<string, string>,
    name: string,
    line: number,
    min?: number,
    max?: number,
  ): number | undefined => {
    const raw = attrs[name]
    if (raw === undefined) return undefined
    const value = parseAngle(raw)
    if (value === null) {
      add({ severity: 'error', code: 'bad-number', line, message: `${name}="${raw}" is not an angle.`, example: `${name}="15deg"` })
      return undefined
    }
    if (min !== undefined && value < min) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be at least ${min}.` })
      return undefined
    }
    if (max !== undefined && value > max) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be at most ${max}.` })
      return undefined
    }
    return value
  }

  const boolAttr = (attrs: Record<string, string>, name: string, line: number): boolean | undefined => {
    const raw = attrs[name]
    if (raw === undefined) return undefined
    const flag = parseBoolean(raw)
    if (flag === null) {
      add({ severity: 'error', code: 'bad-boolean', line, message: `${name}="${raw}" must be true or false.`, example: `${name}="true"` })
      return undefined
    }
    return flag
  }

  const positiveAttr = (attrs: Record<string, string>, name: string, line: number, min = 0.0001, max?: number): number | undefined => {
    const raw = attrs[name]
    if (raw === undefined) return undefined
    const value = parseNumberOf(raw)
    if (value === null) {
      add({ severity: 'error', code: 'bad-number', line, message: `${name}="${raw}" is not a number.`, example: `${name}="48"` })
      return undefined
    }
    if (value < min) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be greater than ${min}.` })
      return undefined
    }
    if (max !== undefined && value > max) {
      add({ severity: 'error', code: 'out-of-range', line, message: `${name}="${raw}" must be at most ${max}.` })
      return undefined
    }
    return value
  }

  const readStyle = (attrs: Record<string, string>, line: number): TextStyle | undefined => {
    const style: TextStyle = {}
    if (attrs['font-family'] !== undefined) {
      const raw = attrs['font-family']!
      const id = projectFontIdOf(raw)
      if (id) style.fontFamily = id
      else if (isRestrictedFontFamily(raw)) {
        // Keep the written value so `check` can name it as `restricted-font`; preview/export
        // refuse it anyway because it is not a project font id.
        style.fontFamily = raw
      } else {
        add({
          severity: 'error',
          code: 'bad-font-family',
          line,
          message: projectFontError(raw),
          example: 'font-family="noto-sans-sc"',
        })
      }
    }
    const fontSize = positiveAttr(attrs, 'font-size', line)
    if (fontSize !== undefined) style.fontSize = fontSize
    const fontWeight = numAttr(attrs, 'font-weight', line, 100, 900)
    if (fontWeight !== undefined) style.fontWeight = Math.round(fontWeight / 100) * 100
    const letterSpacing = numAttr(attrs, 'letter-spacing', line, -50, 200)
    if (letterSpacing !== undefined) style.letterSpacing = letterSpacing
    if (attrs.color !== undefined) style.color = attrs.color!
    if (attrs.align !== undefined) {
      if (attrs.align === 'left' || attrs.align === 'center' || attrs.align === 'right') {
        style.align = attrs.align
      } else {
        add({ severity: 'error', code: 'bad-align', line, message: `align="${attrs.align}" must be left, center or right.` })
      }
    }
    const bold = boolAttr(attrs, 'bold', line)
    if (bold !== undefined) style.bold = bold
    const italic = boolAttr(attrs, 'italic', line)
    if (italic !== undefined) style.italic = italic
    if (attrs['stroke-color'] !== undefined) style.strokeColor = attrs['stroke-color']!
    const strokeWidth = numAttr(attrs, 'stroke-width', line, 0)
    if (strokeWidth !== undefined) style.strokeWidth = strokeWidth
    if (attrs.gradient !== undefined) {
      const gradient = parseTextGradient(attrs.gradient)
      if (gradient) style.gradient = gradient
      else {
        add({ severity: 'error', code: 'bad-gradient', line, message: `gradient="${attrs.gradient}" is not a linear gradient.`, example: 'gradient="linear-gradient(180deg, #ffde59, #ff7a00)"' })
      }
    }
    if (attrs['background-color'] !== undefined) style.backgroundColor = attrs['background-color']!
    if (attrs['background-gradient'] !== undefined) {
      const backgroundGradient = parseTextGradient(attrs['background-gradient'])
      if (backgroundGradient) style.backgroundGradient = backgroundGradient
      else {
        add({ severity: 'error', code: 'bad-gradient', line, message: `background-gradient="${attrs['background-gradient']}" is not a linear gradient.`, example: 'background-gradient="linear-gradient(180deg, #1f2937, #111827)"' })
      }
    }
    const backgroundRadius = numAttr(attrs, 'background-radius', line, 0, 400)
    if (backgroundRadius !== undefined) style.backgroundRadius = backgroundRadius
    if (attrs['background-stroke'] !== undefined) {
      const backgroundStroke = parseBackgroundStroke(attrs['background-stroke'])
      if (backgroundStroke) style.backgroundStroke = backgroundStroke
      else {
        add({ severity: 'error', code: 'bad-background-stroke', line, message: `background-stroke="${attrs['background-stroke']}" must be "<width>px <colour>".`, example: 'background-stroke="2px #ffffff"' })
      }
    }
    if (attrs['background-fit'] !== undefined) {
      if (attrs['background-fit'] === 'text' || attrs['background-fit'] === 'box') {
        style.backgroundFit = attrs['background-fit']
      } else {
        add({ severity: 'error', code: 'bad-background-fit', line, message: `background-fit="${attrs['background-fit']}" must be text or box.` })
      }
    }
    const backgroundPadding = numAttr(attrs, 'background-padding', line, 0, 200)
    if (backgroundPadding !== undefined) style.backgroundPadding = backgroundPadding
    if (attrs['shadow-color'] !== undefined) style.shadowColor = attrs['shadow-color']!
    const shadowBlur = numAttr(attrs, 'shadow-blur', line, 0)
    if (shadowBlur !== undefined) style.shadowBlur = shadowBlur
    const shadowOffsetX = numAttr(attrs, 'shadow-offset-x', line, -300, 300)
    if (shadowOffsetX !== undefined) style.shadowOffsetX = shadowOffsetX
    const shadowOffsetY = numAttr(attrs, 'shadow-offset-y', line, -300, 300)
    if (shadowOffsetY !== undefined) style.shadowOffsetY = shadowOffsetY
    const rotate = angleAttr(attrs, 'rotate', line, -360, 360)
    if (rotate !== undefined) style.rotate = rotate
    const underlineColor = attrs['underline-color']?.trim()
    const underlineWidth = numAttr(attrs, 'underline-width', line, 0.5, 50)
    const underlineOffset = numAttr(attrs, 'underline-offset', line, -50, 100)
    if (underlineColor || underlineWidth !== undefined || underlineOffset !== undefined) {
      style.underline = {
        ...(underlineColor ? { color: underlineColor } : {}),
        ...(underlineWidth !== undefined ? { width: underlineWidth } : {}),
        ...(underlineOffset !== undefined ? { offset: underlineOffset } : {}),
      }
    }
    const lineHeight = positiveAttr(attrs, 'line-height', line)
    if (lineHeight !== undefined) style.lineHeight = lineHeight
    if (attrs.typesetting !== undefined) {
      if (attrs.typesetting === 'vertical' || attrs.typesetting === 'horizontal') {
        if (attrs.typesetting === 'vertical') style.typesetting = 'vertical'
      } else {
        add({ severity: 'error', code: 'bad-typesetting', line, message: `typesetting="${attrs.typesetting}" must be horizontal or vertical.` })
      }
    }
    return Object.keys(style).length > 0 ? style : undefined
  }

  const usedIds = new Set<string>()
  const claimId = (id: string, line: number): boolean => {
    if (usedIds.has(id)) {
      add({
        severity: 'error', code: 'duplicate-id', line,
        message: `id "${id}" is used more than once.`,
        hint: 'Clip, item, track and mask ids must be unique in one timeline.',
      })
      return false
    }
    usedIds.add(id)
    return true
  }

  let autoClip = 0
  let autoOverlay = 0

  // ── tracks ──────────────────────────────────────────────────────────────────
  const rawTracks: Array<Record<string, unknown>> = []
  const usedTrackIds = new Set<string>()
  const kindCounts = new Map<TrackKind, number>()

  for (const sourceTrack of ast.tracks) {
    const kind = sourceTrack.kind as TrackKind
    if (!TRACK_KINDS.has(kind)) continue // already reported by the parser
    const trackAttrs = sourceTrack.attrs
    const line = sourceTrack.line

    let trackId: string
    if (trackAttrs.id !== undefined && trackAttrs.id !== '') {
      if (usedTrackIds.has(trackAttrs.id)) {
        add({ severity: 'error', code: 'duplicate-id', line, message: `track id "${trackAttrs.id}" is used more than once.` })
      }
      usedTrackIds.add(trackAttrs.id)
      trackId = trackAttrs.id
    } else {
      let n = (kindCounts.get(kind) ?? 0) + 1
      let candidate = `${kind}-${n}`
      while (usedTrackIds.has(candidate)) {
        n += 1
        candidate = `${kind}-${n}`
      }
      usedTrackIds.add(candidate)
      trackId = candidate
    }
    kindCounts.set(kind, (kindCounts.get(kind) ?? 0) + 1)

    const trackMuted = boolAttr(trackAttrs, 'muted', line)
    const trackSolo = boolAttr(trackAttrs, 'solo', line)
    const trackLocked = boolAttr(trackAttrs, 'locked', line)
    const trackHidden = boolAttr(trackAttrs, 'hidden', line)
    const trackVolume = numAttr(trackAttrs, 'volume', line, 0, 1)
    const trackFadeIn = timeAttr(trackAttrs, 'fade-in', line)
    const trackFadeOut = timeAttr(trackAttrs, 'fade-out', line)
    if (trackFadeIn !== undefined && trackFadeIn < 0) {
      add({ severity: 'error', code: 'out-of-range', line, message: 'track fade-in cannot be negative.' })
    }
    if (trackFadeOut !== undefined && trackFadeOut < 0) {
      add({ severity: 'error', code: 'out-of-range', line, message: 'track fade-out cannot be negative.' })
    }
    if (
      isItemTrackKind(kind) &&
      (trackAttrs.volume !== undefined || trackAttrs['fade-in'] !== undefined || trackAttrs['fade-out'] !== undefined)
    ) {
      add({
        severity: 'error', code: 'track-not-sound', line,
        message: `<track kind="${kind}"> cannot carry volume, fade-in or fade-out; those belong to sound tracks.`,
        hint: 'Set them on a video or audio track (or on the clip itself).',
      })
    }
    const trackStyle = readStyle(trackAttrs, line)

    const clips: Array<Record<string, unknown>> = []
    const items: Array<Record<string, unknown>> = []
    let cursor = 0

    for (const node of sourceTrack.items) {
      const before = totalErrors

      if (node.type === 'motion') {
        const attrs = node.attrs
        const mline = node.line
        if (attrs.at === undefined || attrs.for === undefined) continue // parser reported
        const start = timeOrIssue(attrs.at, mline, 'at')
        const duration = timeOrIssue(attrs.for, mline, 'for')
        if (start === null || duration === null) continue
        if (duration <= 0 || start < 0) {
          add({
            severity: 'error',
            code: 'item-time',
            line: mline,
            message: '<motion> needs a non-negative start and a positive duration.',
            example: '<motion component="blue-butterfly" at="0s" for="12s"/>',
          })
          continue
        }
        const desiredId = attrs.id
        if (desiredId !== undefined && desiredId !== '' && !claimId(desiredId, mline)) continue
        let overlayId: string
        if (desiredId !== undefined && desiredId !== '') {
          overlayId = desiredId
        } else {
          do {
            autoOverlay += 1
            overlayId = `ov-${autoOverlay}`
          } while (usedIds.has(overlayId))
          usedIds.add(overlayId)
        }

        const componentId = attrs.component?.trim()
        if (!componentId) continue // parser reported motion-component-required
        const components = options.motionComponents
        const manifest = components?.[componentId]
        if (components && !manifest) {
          add({
            severity: 'error',
            code: 'unknown-motion-component',
            line: mline,
            message: `Unknown motion component "${componentId}".`,
            hint: `Available: ${Object.keys(components).sort().join(', ') || '(none)'}.`,
            example: '<motion component="blue-butterfly" at="0s" for="12s"/>',
          })
          continue
        }

        let componentVersion: number | undefined
        if (attrs.version !== undefined) {
          const parsed = parseNumberOf(attrs.version)
          if (parsed === null || !Number.isInteger(parsed) || parsed <= 0) {
            add({
              severity: 'error',
              code: 'bad-motion-version',
              line: mline,
              message: `version="${attrs.version}" must be a positive integer.`,
              example: 'version="1"',
            })
          } else {
            componentVersion = parsed
          }
        }

        let seed: number | undefined
        if (attrs.seed !== undefined) {
          const parsed = parseNumberOf(attrs.seed)
          if (parsed === null) {
            add({
              severity: 'error',
              code: 'bad-motion-seed',
              line: mline,
              message: `seed="${attrs.seed}" must be a number.`,
              example: 'seed="42"',
            })
          } else {
            seed = parsed
          }
        }

        let box: OverlayBox | undefined
        if (['x', 'y', 'w', 'h'].some((name) => attrs[name] !== undefined)) {
          const bx = ratioAttr(attrs, 'x', mline, 0, 1, 'x="10%"')
          const by = ratioAttr(attrs, 'y', mline, 0, 1, 'y="10%"')
          const bw = ratioAttr(attrs, 'w', mline, 0.01, 1, 'w="80%"')
          const bh = ratioAttr(attrs, 'h', mline, 0.01, 1, 'h="60%"')
          box = { x: bx ?? 0, y: by ?? 0, w: bw ?? 1, h: bh ?? 1 }
        }
        // A component's declared defaultBox applies when the timeline omits the box attrs.
        if (!box && manifest?.defaultBox) box = { ...manifest.defaultBox }

        const opacity = numAttr(attrs, 'opacity', mline, 0, 1)
        const blendMode = blendAttr(attrs, mline)
        const inPoint = timeAttr(attrs, 'in', mline)
        if (inPoint !== undefined && inPoint < 0) {
          add({ severity: 'error', code: 'out-of-range', line: mline, message: 'in cannot be negative.' })
        }
        const animation = parseOverlayAnimation(attrs, mline)
        const keyframes = parseOverlayKeyframes(attrs, mline)

        const declared = manifest
          ? new Map(declaredMotionParams(manifest).map((def) => [def.key, def]))
          : null
        const params: Record<string, MotionParamValue> = {}
        let paramErrors = false
        for (const entry of node.params) {
          const name = entry.name?.trim()
          if (!name) continue // parser reported param-name-required
          if (Object.prototype.hasOwnProperty.call(params, name)) {
            add({
              severity: 'error',
              code: 'duplicate-motion-param',
              line: entry.line,
              message: `Parameter "${name}" appears more than once.`,
              hint: 'Each <param> name may be set once.',
            })
            paramErrors = true
            continue
          }
          const def = declared?.get(name)
          if (declared && !def) {
            add({
              severity: 'error',
              code: 'unknown-motion-param',
              line: entry.line,
              message: `Component "${componentId}" has no parameter "${name}".`,
              hint: `Allowed: ${[...declared.keys()].sort().join(', ') || '(none)'}.`,
            })
            paramErrors = true
            continue
          }
          if (def) {
            const parsed = parseMotionParamValue(def, entry.value ?? '')
            if (parsed.error) {
              add({
                severity: 'error',
                code: 'bad-motion-param',
                line: entry.line,
                message: `${name}: ${parsed.error}.`,
                example: `<param name="${name}" value="…"/>`,
              })
              paramErrors = true
              continue
            }
            params[name] = parsed.value ?? ''
          } else {
            params[name] = entry.value ?? ''
          }
        }
        if (totalErrors > before || paramErrors) continue

        items.push({
          id: overlayId,
          kind: 'motion',
          componentId,
          ...(componentVersion !== undefined ? { componentVersion } : {}),
          ...(Object.keys(params).length > 0 ? { params } : {}),
          ...(seed !== undefined ? { seed } : {}),
          start,
          duration,
          ...(inPoint !== undefined ? { in: inPoint } : {}),
          ...(box ? { box } : {}),
          ...(opacity !== undefined ? { opacity } : {}),
          ...(blendMode ? { blendMode } : {}),
          ...(animation ? { animation } : {}),
          ...(keyframes ? { keyframes } : {}),
        })
        continue
      }

      if (node.type === 'clip') {
        const attrs = node.attrs
        const clipLine = node.line
        const src = attrs.src
        if (!src) continue // parser reported clip-src-required
        const duration = attrs.for !== undefined ? timeOrIssue(attrs.for, clipLine, 'for') : null
        if (duration === null) continue
        if (duration <= 0) {
          add({ severity: 'error', code: 'clip-duration', line: clipLine, message: `for="${attrs.for}" must be greater than 0.` })
          continue
        }
        const startValue = attrs.at !== undefined ? timeOrIssue(attrs.at, clipLine, 'at') : null
        if (attrs.at !== undefined && startValue === null) continue
        if (startValue !== null && startValue < 0) {
          add({ severity: 'error', code: 'clip-start', line: clipLine, message: `at="${attrs.at}" cannot be negative.` })
          continue
        }
        const inPoint = attrs.in !== undefined ? timeOrIssue(attrs.in, clipLine, 'in') : 0
        if (inPoint === null) continue

        const desiredId = attrs.id
        if (desiredId !== undefined && desiredId !== '' && !claimId(desiredId, clipLine)) continue
        let clipId: string
        if (desiredId !== undefined && desiredId !== '') {
          clipId = desiredId
        } else {
          do {
            autoClip += 1
            clipId = `clip-${autoClip}`
          } while (usedIds.has(clipId))
          usedIds.add(clipId)
        }

        // transform
        const x = ratioAttr(attrs, 'x', clipLine, -1, 1)
        const y = ratioAttr(attrs, 'y', clipLine, -1, 1)
        const scale = numAttr(attrs, 'scale', clipLine, 0.05, 4)
        const rotation = angleAttr(attrs, 'rotate', clipLine, -360, 360)
        const radius = ratioAttr(attrs, 'border-radius', clipLine, 0, 0.5)
        const opacity = numAttr(attrs, 'opacity', clipLine, 0, 1)
        const blendMode = blendAttr(attrs, clipLine)
        const flipX = boolAttr(attrs, 'flip-x', clipLine)
        const volume = numAttr(attrs, 'volume', clipLine, 0, 1)
        const muted = boolAttr(attrs, 'muted', clipLine)
        const fadeIn = timeAttr(attrs, 'fade-in', clipLine)
        const fadeOut = timeAttr(attrs, 'fade-out', clipLine)
        if (fadeIn !== undefined && fadeIn < 0) add({ severity: 'error', code: 'out-of-range', line: clipLine, message: 'fade-in cannot be negative.' })
        if (fadeOut !== undefined && fadeOut < 0) add({ severity: 'error', code: 'out-of-range', line: clipLine, message: 'fade-out cannot be negative.' })
        const speed = numAttr(attrs, 'speed', clipLine, 0.1, 100)
        const freeze = boolAttr(attrs, 'freeze', clipLine)

        // crop
        const cropX = ratioAttr(attrs, 'crop-x', clipLine, 0, 1)
        const cropY = ratioAttr(attrs, 'crop-y', clipLine, 0, 1)
        const cropW = ratioAttr(attrs, 'crop-w', clipLine, 0.02, 1)
        const cropH = ratioAttr(attrs, 'crop-h', clipLine, 0.02, 1)
        const hasCrop = ['crop-x', 'crop-y', 'crop-w', 'crop-h'].some((name) => attrs[name] !== undefined)

        // transition
        let transition: ClipTransition | undefined
        if (attrs.transition !== undefined) {
          const parts = attrs.transition.trim().split(/\s+/)
          const kind = parts[0] as TransitionKind
          if (!TRANSITION_KINDS.has(kind)) {
            add({
              severity: 'error', code: 'unknown-transition', line: clipLine,
              message: `Unknown transition "${parts[0]}".`,
              hint: `Use one of: ${[...TRANSITION_KINDS].join(', ')}.`,
              example: 'transition="crossfade 0.4s"',
            })
          } else {
            let durationValue = 0.5
            if (parts[1] !== undefined) {
              const parsedDuration = parseTimeValue(parts[1], settings.frameRate)
              if (parsedDuration === null || parsedDuration <= 0) {
                add({ severity: 'error', code: 'bad-transition-duration', line: clipLine, message: `transition duration "${parts[1]}" is not a positive time.`, example: 'transition="crossfade 0.4s"' })
              } else durationValue = parsedDuration
            }
            transition = { kind, duration: durationValue }
          }
        }
        // sound crossfade, same shape as the picture transition but its own attribute
        let audioTransition: ClipAudioTransition | undefined
        if (attrs['audio-transition'] !== undefined) {
          const parts = attrs['audio-transition'].trim().split(/\s+/)
          const kind = parts[0] as AudioTransitionKind
          if (!AUDIO_TRANSITION_KINDS.has(kind)) {
            add({
              severity: 'error', code: 'unknown-audio-transition', line: clipLine,
              message: `Unknown audio transition "${parts[0]}".`,
              hint: `Use one of: ${[...AUDIO_TRANSITION_KINDS].join(', ')}.`,
              example: 'audio-transition="crossfade 0.5s"',
            })
          } else {
            let durationValue = 0.5
            if (parts[1] !== undefined) {
              const parsedDuration = parseTimeValue(parts[1], settings.frameRate)
              if (parsedDuration === null || parsedDuration <= 0) {
                add({ severity: 'error', code: 'bad-audio-transition-duration', line: clipLine, message: `audio-transition duration "${parts[1]}" is not a positive time.`, example: 'audio-transition="crossfade 0.5s"' })
              } else durationValue = parsedDuration
            }
            audioTransition = { kind, duration: durationValue }
          }
        }

        // alternate takes
        const takes: string[] = []
        for (const takeNode of node.takes) {
          const takeSrc = (takeNode.attrs.src ?? '').trim()
          if (!takeSrc) continue // parser reported take-src-required
          takes.push(resolveSrc(takeSrc))
        }

        // clip markers (source-time notes)
        const markers: ClipMarker[] = []
        for (const markerNode of node.markers) {
          const ma = markerNode.attrs
          const mline = markerNode.line
          if (ma.at === undefined) continue // parser reported clip-marker-at-required
          const mtime = timeOrIssue(ma.at, mline, 'at')
          if (mtime === null) continue
          if (mtime < 0) {
            add({ severity: 'error', code: 'out-of-range', line: mline, message: '<clip-marker> at cannot be negative.' })
            continue
          }
          const mfor = ma.for !== undefined ? timeOrIssue(ma.for, mline, 'for') : undefined
          if (mfor === null) continue
          if (mfor !== undefined && mfor <= 0) {
            add({ severity: 'error', code: 'out-of-range', line: mline, message: '<clip-marker> for must be greater than 0.' })
            continue
          }
          if (ma.color !== undefined && !isClipMarkerColor(ma.color)) continue // parser reported
          const mname = ma.name?.trim() || undefined
          const mcomment = ma.comment?.trim() || undefined
          const desiredMarkerId = ma.id?.trim()
          if (desiredMarkerId && !claimId(desiredMarkerId, mline)) continue
          markers.push({
            id: desiredMarkerId || `cm-${clipId}-${markers.length + 1}`,
            time: mtime,
            ...(mfor !== undefined ? { duration: mfor } : {}),
            ...(mname ? { name: mname } : {}),
            ...(mcomment ? { comment: mcomment } : {}),
            ...(ma.color !== undefined ? { color: ma.color } : {}),
          })
        }

        // generation provenance
        let generation: ClipGeneration | undefined
        if (node.generation) {
          const ga = node.generation.attrs
          const gline = node.generation.line
          const prompt = ga.prompt?.trim() || undefined
          const model = ga.model?.trim() || undefined
          let params: Record<string, unknown> | undefined
          if (ga.params !== undefined) {
            try {
              const parsed = JSON.parse(ga.params) as unknown
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                params = parsed as Record<string, unknown>
              } else {
                add({ severity: 'error', code: 'bad-generation-params', line: gline, message: 'generation params must be a JSON object.', example: 'params=\'{"seed":42}\'' })
              }
            } catch {
              add({ severity: 'error', code: 'bad-generation-params', line: gline, message: 'generation params is not valid JSON.', example: 'params=\'{"seed":42}\'' })
            }
          }
          let references: string[] | undefined
          if (ga.references !== undefined) {
            try {
              const parsed = JSON.parse(ga.references) as unknown
              if (Array.isArray(parsed) && parsed.every((entry) => typeof entry === 'string')) {
                references = (parsed as string[]).map((entry) => resolveSrc(entry.trim())).filter(Boolean)
              } else {
                add({ severity: 'error', code: 'bad-generation-references', line: gline, message: 'generation references must be a JSON string array.', example: 'references=\'["assets/ref.png"]\'' })
              }
            } catch {
              add({ severity: 'error', code: 'bad-generation-references', line: gline, message: 'generation references is not valid JSON.', example: 'references=\'["assets/ref.png"]\'' })
            }
          }
          generation = {
            ...(prompt ? { prompt } : {}),
            ...(model ? { model } : {}),
            ...(params ? { params } : {}),
            ...(references && references.length > 0 ? { references } : {}),
          }
        }

        // keyframes
        const keyframes: TransformKeyframe[] = []
        for (const sourceKeyframe of node.keyframes) {
          const ka = sourceKeyframe.attrs
          const kline = sourceKeyframe.line
          if (ka.at === undefined) continue // parser reported keyframe-at-required
          const kin = totalErrors
          let time: number | null
          const percent = /^(-?\d+(?:\.\d+)?)%$/.exec(ka.at.trim())
          if (percent) time = (Number(percent[1]) / 100) * duration
          else time = parseTimeValue(ka.at, settings.frameRate)
          if (time === null) {
            add({
              severity: 'error', code: 'bad-time', line: kline,
              message: `keyframe at="${ka.at}" is not a time or percentage.`,
              hint: 'Use 0s, 0.5s, 30f or 100%.',
              example: '<keyframe at="100%" scale="1"/>',
            })
            continue
          }
          let easing: KeyframeEasing | undefined
          if (ka.easing !== undefined) {
            if (isKeyframeEasing(ka.easing)) easing = ka.easing
            else {
              add({
                severity: 'error', code: 'unknown-easing', line: kline,
                message: `Unknown easing "${ka.easing}".`,
                hint: 'Use linear, ease-in, ease-out or ease-in-out.',
                example: 'easing="ease-out"',
              })
            }
          }
          const kx = ratioAttr(ka, 'x', kline, -1, 1)
          const ky = ratioAttr(ka, 'y', kline, -1, 1)
          const kscale = numAttr(ka, 'scale', kline, 0.05, 4)
          const krotation = angleAttr(ka, 'rotate', kline, -360, 360)
          const kradius = ratioAttr(ka, 'border-radius', kline, 0, 0.5)
          const kopacity = numAttr(ka, 'opacity', kline, 0, 1)
          const kflip = boolAttr(ka, 'flip-x', kline)
          if (totalErrors > kin) continue
          const transform: ClipTransform = {
            x: kx ?? 0,
            y: ky ?? 0,
            scale: kscale ?? 1,
            rotation: krotation ?? 0,
            radius: kradius ?? 0,
            ...(kflip === true ? { flipX: true } : {}),
          }
          keyframes.push({
            time,
            transform,
            ...(kopacity !== undefined ? { opacity: kopacity } : {}),
            ...(easing !== undefined ? { easing } : {}),
          })
        }

        // automation (volume keyframes)
        const automation: VolumePoint[] = []
        for (const gain of node.automation) {
          const ga = gain.attrs
          const gline = gain.line
          if (ga.at === undefined || ga.value === undefined) continue // parser reported
          const gtime = timeOrIssue(ga.at, gline, 'at')
          if (gtime === null) continue
          if (gtime < 0) {
            add({ severity: 'error', code: 'out-of-range', line: gline, message: `<gain> at cannot be negative.` })
            continue
          }
          const value = numAttr(ga, 'value', gline, 0, 1)
          if (value === undefined) continue
          automation.push({ time: gtime, value })
        }

        // ducking
        let ducking: DuckingSettings | undefined
        if (node.ducking) {
          const da = node.ducking.attrs
          const dline = node.ducking.line
          const sourceTrackId = (da['source-track'] ?? '').trim()
          if (!sourceTrackId) {
            add({
              severity: 'error', code: 'ducking-source-required', line: dline,
              message: '<ducking> needs source-track="…" (the track whose sound triggers the duck).',
              example: '<ducking source-track="video-1" threshold="-30" reduction="0.6" attack="0.1" release="0.3" hold-time="0.2"/>',
            })
          } else {
            const threshold = numAttr(da, 'threshold', dline, -60, 0)
            const reduction = numAttr(da, 'reduction', dline, 0, 1)
            const attack = numAttr(da, 'attack', dline, 0.01)
            const release = numAttr(da, 'release', dline, 0.01)
            const holdTime = numAttr(da, 'hold-time', dline, 0)
            ducking = {
              sourceTrackId,
              threshold: threshold ?? -30,
              reduction: reduction ?? 0.6,
              attack: attack ?? 0.1,
              release: release ?? 0.3,
              holdTime: holdTime ?? 0.2,
            }
          }
        }

        // effect (colour grade + blur regions)
        let effect: ClipEffect | undefined
        if (node.effect) {
          const ea = node.effect.attrs
          const eline = node.effect.line
          const grade: ClipEffect = {}
          if (ea.preset !== undefined) {
            if (EFFECT_PRESET_NAMES.has(ea.preset)) grade.preset = ea.preset as EffectPreset
            else {
              add({
                severity: 'error', code: 'unknown-effect-preset', line: eline,
                message: `Unknown effect preset "${ea.preset}".`,
                hint: `Use one of: ${[...EFFECT_PRESET_NAMES].join(', ')}.`,
                example: 'preset="cinema"',
              })
            }
          }
          const brightness = numAttr(ea, 'brightness', eline, 0, 2)
          if (brightness !== undefined) grade.brightness = brightness
          const contrast = numAttr(ea, 'contrast', eline, 0, 2)
          if (contrast !== undefined) grade.contrast = contrast
          const saturation = numAttr(ea, 'saturation', eline, 0, 2)
          if (saturation !== undefined) grade.saturation = saturation
          const hue = numAttr(ea, 'hue', eline, -180, 180)
          if (hue !== undefined) grade.hue = hue
          const blur = numAttr(ea, 'blur', eline, 0, 20)
          if (blur !== undefined) grade.blur = blur
          if (node.effect.regions.length > 0) {
            const regions: BlurRegion[] = []
            for (const sourceRegion of node.effect.regions) {
              const ra = sourceRegion.attrs
              const rline = sourceRegion.line
              const rbefore = totalErrors
              const rx = ratioAttr(ra, 'x', rline, 0, 1)
              const ry = ratioAttr(ra, 'y', rline, 0, 1)
              const rw = ratioAttr(ra, 'w', rline, 0.01, 1)
              const rh = ratioAttr(ra, 'h', rline, 0.01, 1)
              let mode: BlurRegionMode = 'blur'
              if (ra.mode !== undefined) {
                if (ra.mode === 'blur' || ra.mode === 'mosaic') mode = ra.mode
                else add({ severity: 'error', code: 'unknown-region-mode', line: rline, message: `Unknown region mode "${ra.mode}".`, hint: 'Use blur or mosaic.', example: 'mode="mosaic"' })
              }
              const strength = numAttr(ra, 'strength', rline, 1, 60)
              if (totalErrors > rbefore) continue
              regions.push({
                x: rx ?? 0,
                y: ry ?? 0,
                w: rw ?? 0.2,
                h: rh ?? 0.2,
                mode,
                strength: strength ?? (mode === 'mosaic' ? 16 : 12),
              })
            }
            if (regions.length > 0) grade.regions = regions
          }
          if (node.effect.key) {
            const ka = node.effect.key.attrs
            const kline = node.effect.key.line
            const kbefore = totalErrors
            const color = ka.color === undefined ? null : normalizeHexColor(ka.color)
            if (ka.color === undefined) {
              add({
                severity: 'error', code: 'key-color-required', line: kline,
                message: '<key> needs color="…" (the screen colour).',
                example: 'color="#00ff00"',
              })
            } else if (!color) {
              add({
                severity: 'error', code: 'bad-key-color', line: kline,
                message: `key color "${ka.color}" is not a colour.`,
                hint: 'Use #rrggbb or #rgb.',
                example: 'color="#00ff00"',
              })
            }
            const kSimilarity = numAttr(ka, 'similarity', kline, 0, 1)
            const kSoftness = numAttr(ka, 'softness', kline, 0, 1)
            const kSpill = numAttr(ka, 'spill', kline, 0, 1)
            if (totalErrors === kbefore && color) {
              const key: ChromaKey = {
                color,
                similarity: kSimilarity ?? CHROMA_KEY_DEFAULTS.similarity,
                softness: kSoftness ?? CHROMA_KEY_DEFAULTS.softness,
                spill: kSpill ?? CHROMA_KEY_DEFAULTS.spill,
              }
              grade.key = key
            }
          }
          if (node.effect.outline) {
            const oa = node.effect.outline.attrs
            const oline = node.effect.outline.line
            const obefore = totalErrors
            const color = oa.color === undefined ? OUTLINE_DEFAULTS.color : normalizeHexColor(oa.color)
            if (!color) {
              add({
                severity: 'error', code: 'bad-outline-color', line: oline,
                message: `outline color "${oa.color}" is not a colour.`,
                hint: 'Use #rrggbb or #rgb.',
                example: 'color="#ffffff"',
              })
            }
            const width = numAttr(oa, 'width', oline, 0, OUTLINE_MAX_WIDTH)
            if (totalErrors === obefore && color) {
              const outline: ClipOutline = {
                color,
                width: width ?? OUTLINE_DEFAULTS.width,
              }
              if (outline.width > 0) grade.outline = outline
            }
          }
          if (Object.keys(grade).length > 0) effect = grade
        }

        // audio tone
        let audioEffect: AudioEffect | undefined
        if (node.audioEffect) {
          const aa = node.audioEffect.attrs
          const aline = node.audioEffect.line
          const tone: AudioEffect = {}
          const highpass = numAttr(aa, 'highpass', aline, 20, 500)
          if (highpass !== undefined) tone.highpass = highpass
          const lowpass = numAttr(aa, 'lowpass', aline, 500, 20000)
          if (lowpass !== undefined) tone.lowpass = lowpass
          const bass = numAttr(aa, 'bass', aline, -12, 12)
          if (bass !== undefined) tone.bass = bass
          const mid = numAttr(aa, 'mid', aline, -12, 12)
          if (mid !== undefined) tone.mid = mid
          const treble = numAttr(aa, 'treble', aline, -12, 12)
          if (treble !== undefined) tone.treble = treble
          const compress = boolAttr(aa, 'compress', aline)
          if (compress !== undefined) tone.compress = compress
          const threshold = numAttr(aa, 'threshold', aline, -60, 0)
          if (threshold !== undefined) tone.threshold = threshold
          const ratio = numAttr(aa, 'ratio', aline, 1, 20)
          if (ratio !== undefined) tone.ratio = ratio
          const attack = numAttr(aa, 'attack', aline, 0, 1)
          if (attack !== undefined) tone.attack = attack
          const release = numAttr(aa, 'release', aline, 0, 2)
          if (release !== undefined) tone.release = release
          const normalize = boolAttr(aa, 'normalize', aline)
          if (normalize !== undefined) tone.normalize = normalize
          const denoise = boolAttr(aa, 'denoise', aline)
          if (denoise !== undefined) tone.denoise = denoise
          if (Object.keys(tone).length > 0) audioEffect = tone
        }

        if (totalErrors > before) continue

        const hasTransform =
          x !== undefined || y !== undefined || scale !== undefined || rotation !== undefined ||
          radius !== undefined || flipX === true
        const transform: ClipTransform | undefined = hasTransform
          ? {
              x: x ?? 0,
              y: y ?? 0,
              scale: scale ?? 1,
              rotation: rotation ?? 0,
              radius: radius ?? 0,
              ...(flipX === true ? { flipX: true } : {}),
            }
          : undefined
        const fade = fadeIn !== undefined || fadeOut !== undefined
          ? { fadeIn: fadeIn ?? 0, fadeOut: fadeOut ?? 0 }
          : undefined
        const crop: CropRect | undefined = hasCrop
          ? { x: cropX ?? 0, y: cropY ?? 0, w: cropW ?? 1, h: cropH ?? 1 }
          : undefined
        const start = startValue ?? cursor

        clips.push({
          id: clipId,
          src: resolveSrc(src),
          start,
          in: inPoint,
          duration,
          ...(takes.length > 0 ? { takes } : {}),
          ...(markers.length > 0
            ? { markers: [...markers].sort((left, right) => left.time - right.time) }
            : {}),
          ...(blendMode ? { blendMode } : {}),
          ...(generation && Object.keys(generation).length > 0 ? { generation } : {}),
          ...(speed !== undefined ? { speed } : {}),
          ...(volume !== undefined ? { volume } : {}),
          ...(muted !== undefined ? { muted } : {}),
          ...(fade ? { fade } : {}),
          ...(automation.length > 0 ? { automation } : {}),
          ...(ducking ? { ducking } : {}),
          ...(transform ? { transform } : {}),
          ...(crop ? { crop } : {}),
          ...(freeze === true ? { freeze: true } : {}),
          ...(opacity !== undefined ? { opacity } : {}),
          ...(effect ? { effect } : {}),
          ...(audioEffect ? { audioEffect } : {}),
          ...(transition ? { transition } : {}),
          ...(audioTransition ? { audioTransition } : {}),
          ...(keyframes.length > 0 ? { keyframes } : {}),
        })
        cursor = Math.max(cursor, start + duration)
        continue
      }

      // ── cue / title / media overlay ─────────────────────────────────────────
      const attrs = node.attrs
      const oline = node.line
      if (attrs.at === undefined || attrs.for === undefined) continue // parser reported
      const start = timeOrIssue(attrs.at, oline, 'at')
      const duration = timeOrIssue(attrs.for, oline, 'for')
      if (start === null || duration === null) continue
      if (duration <= 0 || start < 0) {
        add({ severity: 'error', code: 'item-time', line: oline, message: `<${node.type}> needs a non-negative start and a positive duration.`, example: `<${node.type} at="0s" for="2s">…</${node.type}>` })
        continue
      }
      if ((node.type === 'cue' || node.type === 'title') && node.text.length === 0) {
        add({ severity: 'warning', code: 'empty-text', line: oline, message: `<${node.type}> has no text.` })
      }

      const desiredId = attrs.id
      if (desiredId !== undefined && desiredId !== '' && !claimId(desiredId, oline)) continue
      let overlayId: string
      if (desiredId !== undefined && desiredId !== '') {
        overlayId = desiredId
      } else {
        do {
          autoOverlay += 1
          overlayId = `ov-${autoOverlay}`
        } while (usedIds.has(overlayId))
        usedIds.add(overlayId)
      }

      const kind: 'caption' | 'text' | 'media' | 'shape' =
        node.type === 'cue'
          ? 'caption'
          : node.type === 'media'
            ? 'media'
            : node.type === 'shape'
              ? 'shape'
              : 'text'

      let box: OverlayBox | undefined
      if (['x', 'y', 'w', 'h'].some((name) => attrs[name] !== undefined)) {
        const bx = ratioAttr(attrs, 'x', oline, 0, 1, 'x="50%"')
        const by = ratioAttr(attrs, 'y', oline, 0, 1, 'y="50%"')
        const bw = ratioAttr(attrs, 'w', oline, 0.01, 1, 'w="80%"')
        const bh = ratioAttr(attrs, 'h', oline, 0.01, 1, 'h="20%"')
        box = { x: bx ?? 0.1, y: by ?? 0.75, w: bw ?? 0.8, h: bh ?? 0.15 }
      }

      const style = readStyle(attrs, oline)

      let preset: TextPreset | undefined
      if (attrs.preset !== undefined) {
        if (isTextPreset(attrs.preset)) preset = attrs.preset
        else {
          add({
            severity: 'error', code: 'unknown-preset', line: oline,
            message: `Unknown preset "${attrs.preset}".`,
            hint: `Use one of: ${Object.keys(TEXT_PRESETS).join(', ')}.`,
            example: 'preset="title"',
          })
        }
      }

      const opacity = numAttr(attrs, 'opacity', oline, 0, 1)
      const blendMode = blendAttr(attrs, oline)
      const volume = numAttr(attrs, 'volume', oline, 0, 1)
      const muted = boolAttr(attrs, 'muted', oline)
      const inPoint = timeAttr(attrs, 'in', oline)
      if (inPoint !== undefined && inPoint < 0) {
        add({ severity: 'error', code: 'out-of-range', line: oline, message: 'in cannot be negative.' })
      }

      const animation = parseOverlayAnimation(attrs, oline)
      const keyframes = parseOverlayKeyframes(attrs, oline)

      let frame: OverlayFrame | undefined
      if (kind === 'media' && attrs['frame-width'] !== undefined) {
        const width = numAttr(attrs, 'frame-width', oline, 0.5, 40)
        if (width !== undefined) {
          const radius = numAttr(attrs, 'frame-radius', oline, 0, 0.5)
          frame = {
            width,
            color: attrs['frame-color'] ?? '#ffffff',
            ...(radius !== undefined ? { radius } : {}),
          }
        }
      }

      let shapeName: 'rect' | 'ellipse' | 'line' | 'arrow' = 'rect'
      let shapeFill: string | undefined
      let shapeGradient: ReturnType<typeof parseTextGradient>
      let shapeStroke: ReturnType<typeof parseBackgroundStroke>
      let shapeRadius: number | undefined
      let shapeRotate: number | undefined
      if (kind === 'shape') {
        if (attrs.shape === 'ellipse' || attrs.shape === 'line' || attrs.shape === 'arrow') {
          shapeName = attrs.shape
        }
        shapeFill = attrs.fill?.trim() || undefined
        if (attrs.gradient !== undefined) {
          shapeGradient = parseTextGradient(attrs.gradient)
          if (!shapeGradient) {
            add({ severity: 'error', code: 'bad-gradient', line: oline, message: `gradient="${attrs.gradient}" is not a linear gradient.` })
          }
        }
        if (attrs.stroke !== undefined) {
          shapeStroke = parseBackgroundStroke(attrs.stroke)
          if (!shapeStroke) {
            add({ severity: 'error', code: 'bad-shape-stroke', line: oline, message: `stroke="${attrs.stroke}" must be "<width>px <colour>".`, example: 'stroke="6px #ffffff"' })
          }
        }
        shapeRadius = numAttr(attrs, 'radius', oline, 0, 0.5)
        shapeRotate = angleAttr(attrs, 'rotate', oline, -360, 360)
      }

      if (totalErrors > before) continue

      const src = kind === 'media' ? (attrs.src ? resolveSrc(attrs.src) : undefined) : undefined
      if (kind === 'media' && !src) continue // parser reported overlay-src-required

      if (kind === 'shape') {
        items.push({
          id: overlayId,
          kind: 'shape',
          shape: shapeName,
          start,
          duration,
          ...(box ? { box } : {}),
          ...(shapeFill ? { fill: shapeFill } : {}),
          ...(shapeGradient ? { gradient: shapeGradient } : {}),
          ...(shapeStroke ? { stroke: shapeStroke } : {}),
          ...(shapeRadius !== undefined ? { radius: shapeRadius } : {}),
          ...(shapeRotate !== undefined ? { rotate: shapeRotate } : {}),
          ...(opacity !== undefined ? { opacity } : {}),
          ...(blendMode ? { blendMode } : {}),
          ...(animation ? { animation } : {}),
          ...(keyframes ? { keyframes } : {}),
        })
      } else {
        items.push({
          id: overlayId,
          kind,
          ...(kind === 'media' ? { src } : { text: node.text }),
          start,
          duration,
          ...(inPoint !== undefined ? { in: inPoint } : {}),
          ...(box ? { box } : {}),
          ...(frame ? { frame } : {}),
          ...(preset ? { preset } : {}),
          ...(style ? { style } : {}),
          ...(opacity !== undefined ? { opacity } : {}),
          ...(blendMode ? { blendMode } : {}),
          ...(volume !== undefined ? { volume } : {}),
          ...(muted !== undefined ? { muted } : {}),
          ...(animation ? { animation } : {}),
          ...(keyframes ? { keyframes } : {}),
        })
      }
    }

    rawTracks.push({
      id: trackId,
      kind,
      clips,
      items,
      ...(trackAttrs.lang !== undefined && trackAttrs.lang.trim() ? { language: trackAttrs.lang } : {}),
      ...(trackStyle ? { style: trackStyle } : {}),
      ...(trackMuted === true ? { muted: true } : {}),
      ...(trackSolo === true ? { solo: true } : {}),
      ...(trackVolume !== undefined && !isItemTrackKind(kind) ? { volume: trackVolume } : {}),
      ...(!isItemTrackKind(kind) && (trackFadeIn || 0) + (trackFadeOut || 0) > 0
        ? { fade: { fadeIn: trackFadeIn ?? 0, fadeOut: trackFadeOut ?? 0 } }
        : {}),
      ...(trackLocked === true ? { locked: true } : {}),
      ...(trackHidden === true ? { hidden: true } : {}),
    })
  }

  // ── markers ────────────────────────────────────────────────────────────────
  const markers: Array<Record<string, unknown>> = []
  for (const markerNode of ast.markers) {
    const attrs = markerNode.attrs
    if (attrs.at === undefined) continue // parser reported marker-at-required
    const time = timeOrIssue(attrs.at, markerNode.line, 'at')
    if (time === null) continue
    if (time < 0) {
      add({ severity: 'error', code: 'marker-time', line: markerNode.line, message: '<marker> at cannot be negative.' })
      continue
    }
    markers.push({
      ...(attrs.id ? { id: attrs.id } : {}),
      time,
      ...(attrs.name && attrs.name.trim() ? { name: attrs.name } : {}),
    })
  }

  // ── masks ──────────────────────────────────────────────────────────────────
  const masks: Array<Record<string, unknown>> = []
  for (const maskNode of ast.masks) {
    const attrs = maskNode.attrs
    const mline = maskNode.line
    const before = totalErrors
    const clipId = attrs.clip
    if (!clipId) continue // parser reported mask-clip-required

    let shape: MaskShape
    const shapeRaw = attrs.shape ?? 'rectangle'
    if (shapeRaw === 'rectangle' || shapeRaw === 'ellipse' || shapeRaw === 'polygon') shape = shapeRaw
    else {
      add({
        severity: 'error', code: 'unknown-mask-shape', line: mline,
        message: `Unknown mask shape "${shapeRaw}".`,
        hint: 'Use rectangle, ellipse or polygon.',
        example: 'shape="ellipse"',
      })
      continue
    }

    const mx = ratioAttr(attrs, 'x', mline, 0, 1)
    const my = ratioAttr(attrs, 'y', mline, 0, 1)
    const mw = ratioAttr(attrs, 'w', mline, 0.02, 1)
    const mh = ratioAttr(attrs, 'h', mline, 0.02, 1)
    const feather = numAttr(attrs, 'feather', mline, 0, 200)
    const expansion = numAttr(attrs, 'expansion', mline, -200, 200)
    let combine: 'add' | 'subtract' | 'intersect' | undefined
    if (attrs.combine !== undefined) {
      if (isMaskCombine(attrs.combine)) combine = attrs.combine
      else {
        add({
          severity: 'error',
          code: 'unknown-mask-combine',
          line: mline,
          message: `Unknown mask combine "${attrs.combine}".`,
          hint: 'Use add, subtract or intersect.',
          example: 'combine="intersect"',
        })
        continue
      }
    }
    const inverted = boolAttr(attrs, 'inverted', mline)
    if (!combine && inverted === true) combine = 'subtract'
    const opacity = numAttr(attrs, 'opacity', mline, 0, 1)

    const points: MaskPoint[] = []
    for (const pointNode of maskNode.points) {
      const px = ratioAttr(pointNode.attrs, 'x', pointNode.line, 0, 1)
      const py = ratioAttr(pointNode.attrs, 'y', pointNode.line, 0, 1)
      if (px === undefined || py === undefined) continue
      points.push({ x: px, y: py })
    }

    const keyframes: MaskKeyframe[] = []
    for (const keyframeNode of maskNode.keyframes) {
      const ka = keyframeNode.attrs
      const kline = keyframeNode.line
      if (ka.at === undefined) continue // parser reported
      const kbefore = totalErrors
      const time = timeOrIssue(ka.at, kline, 'at')
      if (time === null) continue
      if (time < 0) {
        add({ severity: 'error', code: 'out-of-range', line: kline, message: '<mask-keyframe> at cannot be negative.' })
        continue
      }
      const x = ratioAttr(ka, 'x', kline, 0, 1)
      const y = ratioAttr(ka, 'y', kline, 0, 1)
      const width = ratioAttr(ka, 'w', kline, 0.02, 1)
      const height = ratioAttr(ka, 'h', kline, 0.02, 1)
      const kOpacity = numAttr(ka, 'opacity', kline, 0, 1)
      let easing: KeyframeEasing | undefined
      if (ka.easing !== undefined) {
        if (isKeyframeEasing(ka.easing)) easing = ka.easing
        else add({ severity: 'error', code: 'unknown-easing', line: kline, message: `Unknown easing "${ka.easing}".`, hint: 'Use linear, ease-in, ease-out or ease-in-out.', example: 'easing="ease-out"' })
      }
      if (totalErrors > kbefore) continue
      keyframes.push({
        time,
        x: x ?? 0,
        y: y ?? 0,
        width: width ?? 0.5,
        height: height ?? 0.5,
        ...(kOpacity !== undefined ? { opacity: kOpacity } : {}),
        ...(easing !== undefined ? { easing } : {}),
      })
    }

    if (totalErrors > before) continue
    masks.push({
      ...(attrs.id ? { id: attrs.id } : {}),
      clipId,
      shape,
      ...(mx !== undefined ? { x: mx } : {}),
      ...(my !== undefined ? { y: my } : {}),
      ...(mw !== undefined ? { width: mw } : {}),
      ...(mh !== undefined ? { height: mh } : {}),
      ...(shape === 'polygon' && points.length >= 3 ? { points } : {}),
      ...(feather !== undefined ? { feather } : {}),
      ...(expansion !== undefined ? { expansion } : {}),
      ...(combine ? { combine } : {}),
      ...(opacity !== undefined ? { opacity } : {}),
      ...(keyframes.length > 0 ? { keyframes } : {}),
    })
  }

  if (totalErrors > 0) return { ok: false, issues }

  const rawDoc = {
    schemaVersion: 3,
    revision,
    name: options.name,
    settings,
    tracks: rawTracks,
    ...(markers.length > 0 ? { markers } : {}),
    ...(masks.length > 0 ? { masks } : {}),
    ...(cover ? { cover } : {}),
  }

  let doc: EditDocument
  try {
    doc = normalizeDocument(rawDoc, options.name)
  } catch (error) {
    add({ severity: 'error', code: 'internal', message: `The compiled document did not validate: ${(error as Error).message}` })
    return { ok: false, issues }
  }
  return { ok: true, issues, doc }
}

// ============================================================
// Printer — EditDocument → source (fast, lossless inverse)
// ============================================================

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function styleAttrPairs(style: TextStyle | undefined): string[] {
  if (!style) return []
  const pairs: string[] = []
  const push = (name: string, value: string | number | boolean | undefined) => {
    if (value === undefined) return
    pairs.push(`${name}="${escapeAttr(String(value))}"`)
  }
  push('font-family', style.fontFamily)
  push('font-size', style.fontSize)
  push('font-weight', style.fontWeight)
  push('letter-spacing', style.letterSpacing)
  push('color', style.color)
  push('align', style.align)
  push('bold', style.bold)
  push('italic', style.italic)
  push('stroke-color', style.strokeColor)
  push('stroke-width', style.strokeWidth)
  push('gradient', style.gradient ? formatTextGradient(style.gradient) : undefined)
  push('background-color', style.backgroundColor)
  push('background-gradient', style.backgroundGradient ? formatTextGradient(style.backgroundGradient) : undefined)
  push('background-radius', style.backgroundRadius)
  push('background-stroke', style.backgroundStroke ? formatBackgroundStroke(style.backgroundStroke) : undefined)
  push('background-fit', style.backgroundFit)
  push('background-padding', style.backgroundPadding)
  push('shadow-color', style.shadowColor)
  push('shadow-blur', style.shadowBlur)
  push('shadow-offset-x', style.shadowOffsetX)
  push('shadow-offset-y', style.shadowOffsetY)
  push('rotate', style.rotate !== undefined ? `${formatNumber(style.rotate)}deg` : undefined)
  push('underline-color', style.underline?.color)
  push('underline-width', style.underline?.width)
  push('underline-offset', style.underline?.offset)
  push('line-height', style.lineHeight)
  push('typesetting', style.typesetting)
  return pairs
}

function printKeyframe(keyframe: TransformKeyframe, indent: string): string[] {
  const attrs: string[] = [`at="${formatTime(keyframe.time)}"`]
  const t = keyframe.transform
  if (t.x !== 0) attrs.push(`x="${formatNumber(t.x)}"`)
  if (t.y !== 0) attrs.push(`y="${formatNumber(t.y)}"`)
  if (t.scale !== 1) attrs.push(`scale="${formatNumber(t.scale)}"`)
  if (t.rotation !== 0) attrs.push(`rotate="${formatNumber(t.rotation)}deg"`)
  if (t.radius !== 0) attrs.push(`border-radius="${formatNumber(t.radius)}"`)
  if (t.flipX === true) attrs.push('flip-x="true"')
  if (keyframe.opacity !== undefined) attrs.push(`opacity="${formatNumber(keyframe.opacity)}"`)
  if (keyframe.easing) attrs.push(`easing="${keyframe.easing}"`)
  return [`${indent}<keyframe ${attrs.join(' ')}/>`]
}

/** Render one clip (and every child element) as a `<clip>` element. */
function printClip(clip: EditDocument['tracks'][number]['clips'][number], indent: string): string[] {
  const attrs: string[] = []
  const push = (name: string, value: string | number | boolean) => {
    attrs.push(`${name}="${escapeAttr(String(value))}"`)
  }
  if (clip.id) push('id', clip.id)
  push('src', clip.src)
  push('at', formatTime(clip.start))
  if (clip.in > 0) push('in', formatTime(clip.in))
  push('for', formatTime(clip.duration))
  if (clip.speed !== undefined && clip.speed !== 1) push('speed', formatNumber(clip.speed))
  if (clip.freeze === true) push('freeze', 'true')
  if (clip.blendMode) push('blend', clip.blendMode)
  if (clip.transition) push('transition', `${clip.transition.kind} ${formatTime(clip.transition.duration)}`)
  if (clip.audioTransition) {
    push('audio-transition', `${clip.audioTransition.kind} ${formatTime(clip.audioTransition.duration)}`)
  }
  const t = clip.transform
  if (t) {
    if (t.x !== 0) push('x', formatNumber(t.x))
    if (t.y !== 0) push('y', formatNumber(t.y))
    if (t.scale !== 1) push('scale', formatNumber(t.scale))
    if (t.rotation !== 0) push('rotate', `${formatNumber(t.rotation)}deg`)
    if (t.radius !== 0) push('border-radius', formatNumber(t.radius))
    if (t.flipX === true) push('flip-x', 'true')
  }
  if (clip.opacity !== undefined) push('opacity', formatNumber(clip.opacity))
  if (clip.crop) {
    push('crop-x', formatNumber(clip.crop.x))
    push('crop-y', formatNumber(clip.crop.y))
    push('crop-w', formatNumber(clip.crop.w))
    push('crop-h', formatNumber(clip.crop.h))
  }
  if (clip.volume !== undefined) push('volume', formatNumber(clip.volume))
  if (clip.muted === true) push('muted', 'true')
  if (clip.fade?.fadeIn) push('fade-in', formatTime(clip.fade.fadeIn))
  if (clip.fade?.fadeOut) push('fade-out', formatTime(clip.fade.fadeOut))

  const childLines: string[] = []
  for (const take of clip.takes ?? []) {
    childLines.push(`${indent}  <take src="${escapeAttr(take)}"/>`)
  }
  for (const marker of clip.markers ?? []) {
    const markerAttrs: string[] = [`id="${escapeAttr(marker.id)}"`, `at="${formatTime(marker.time)}"`]
    if (marker.duration !== undefined) markerAttrs.push(`for="${formatTime(marker.duration)}"`)
    if (marker.name) markerAttrs.push(`name="${escapeAttr(marker.name)}"`)
    if (marker.comment) markerAttrs.push(`comment="${escapeAttr(marker.comment)}"`)
    if (marker.color) markerAttrs.push(`color="${marker.color}"`)
    childLines.push(`${indent}  <clip-marker ${markerAttrs.join(' ')}/>`)
  }
  if (clip.generation) {
    const g = clip.generation
    const ga: string[] = []
    const pushG = (name: string, value: string | undefined) => {
      if (value !== undefined && value !== '') ga.push(`${name}="${escapeAttr(value)}"`)
    }
    pushG('model', g.model)
    pushG('prompt', g.prompt)
    if (g.params && Object.keys(g.params).length > 0) pushG('params', JSON.stringify(g.params))
    if (g.references && g.references.length > 0) pushG('references', JSON.stringify(g.references))
    childLines.push(`${indent}  <generation${ga.length > 0 ? ` ${ga.join(' ')}` : ''}/>`)
  }
  for (const keyframe of clip.keyframes ?? []) childLines.push(...printKeyframe(keyframe, `${indent}  `))

  if (clip.automation && clip.automation.length > 0) {
    childLines.push(`${indent}  <automation>`)
    for (const point of clip.automation) {
      childLines.push(`${indent}    <gain at="${formatTime(point.time)}" value="${formatNumber(point.value)}"/>`)
    }
    childLines.push(`${indent}  </automation>`)
  }

  if (clip.ducking) {
    const d = clip.ducking
    childLines.push(
      `${indent}  <ducking source-track="${escapeAttr(d.sourceTrackId)}" threshold="${formatNumber(d.threshold)}" reduction="${formatNumber(d.reduction)}" attack="${formatNumber(d.attack)}" release="${formatNumber(d.release)}" hold-time="${formatNumber(d.holdTime)}"/>`,
    )
  }

  if (clip.effect) {
    const e = clip.effect
    const ea: string[] = []
    const pushE = (name: string, value: string | number | undefined) => {
      if (value === undefined) return
      ea.push(`${name}="${escapeAttr(String(value))}"`)
    }
    pushE('preset', e.preset)
    pushE('brightness', e.brightness !== undefined ? formatNumber(e.brightness) : undefined)
    pushE('contrast', e.contrast !== undefined ? formatNumber(e.contrast) : undefined)
    pushE('saturation', e.saturation !== undefined ? formatNumber(e.saturation) : undefined)
    pushE('hue', e.hue !== undefined ? formatNumber(e.hue) : undefined)
    pushE('blur', e.blur !== undefined ? formatNumber(e.blur) : undefined)
    if ((e.regions && e.regions.length > 0) || e.key || e.outline) {
      childLines.push(`${indent}  <effect${ea.length > 0 ? ` ${ea.join(' ')}` : ''}>`)
      for (const r of e.regions ?? []) {
        childLines.push(
          `${indent}    <region x="${formatNumber(r.x)}" y="${formatNumber(r.y)}" w="${formatNumber(r.w)}" h="${formatNumber(r.h)}" mode="${r.mode}" strength="${formatNumber(r.strength)}"/>`,
        )
      }
      if (e.key) {
        childLines.push(
          `${indent}    <key color="${escapeAttr(e.key.color)}" similarity="${formatNumber(e.key.similarity)}" softness="${formatNumber(e.key.softness)}" spill="${formatNumber(e.key.spill)}"/>`,
        )
      }
      if (e.outline) {
        childLines.push(
          `${indent}    <outline color="${escapeAttr(e.outline.color)}" width="${formatNumber(e.outline.width)}"/>`,
        )
      }
      childLines.push(`${indent}  </effect>`)
    } else {
      childLines.push(`${indent}  <effect${ea.length > 0 ? ` ${ea.join(' ')}` : ''}/>`)
    }
  }

  if (clip.audioEffect) {
    const ae = clip.audioEffect
    const parts: string[] = []
    if (ae.highpass !== undefined) parts.push(`highpass="${formatNumber(ae.highpass)}"`)
    if (ae.lowpass !== undefined) parts.push(`lowpass="${formatNumber(ae.lowpass)}"`)
    if (ae.bass !== undefined) parts.push(`bass="${formatNumber(ae.bass)}"`)
    if (ae.mid !== undefined) parts.push(`mid="${formatNumber(ae.mid)}"`)
    if (ae.treble !== undefined) parts.push(`treble="${formatNumber(ae.treble)}"`)
    if (ae.compress !== undefined) parts.push(`compress="${String(ae.compress)}"`)
    if (ae.threshold !== undefined) parts.push(`threshold="${formatNumber(ae.threshold)}"`)
    if (ae.ratio !== undefined) parts.push(`ratio="${formatNumber(ae.ratio)}"`)
    if (ae.attack !== undefined) parts.push(`attack="${formatNumber(ae.attack)}"`)
    if (ae.release !== undefined) parts.push(`release="${formatNumber(ae.release)}"`)
    if (ae.normalize !== undefined) parts.push(`normalize="${String(ae.normalize)}"`)
    if (ae.denoise !== undefined) parts.push(`denoise="${String(ae.denoise)}"`)
    childLines.push(`${indent}  <audio-effect${parts.length > 0 ? ` ${parts.join(' ')}` : ''}/>`)
  }

  const open = `${indent}<clip ${attrs.join(' ')}`
  if (childLines.length === 0) return [`${open}/>`]
  return [`${open}>`, ...childLines, `${indent}</clip>`]
}

function printOverlay(item: EditDocument['tracks'][number]['items'][number], indent: string): string[] {
  const pushAnimationAttrs = (
    push: (name: string, value: string | number | boolean) => void,
    overlay: EditDocument['tracks'][number]['items'][number],
  ) => {
    const animation = overlay.animation
    if (animation) {
      push('animation', animation.preset)
      if (animation.inDuration !== undefined) push('animation-in', formatTime(animation.inDuration))
      if (animation.outDuration !== undefined) push('animation-out', formatTime(animation.outDuration))
      if (animation.delay !== undefined) push('animation-delay', formatTime(animation.delay))
      if (animation.distance !== undefined) push('animation-distance', formatNumber(animation.distance))
      if (animation.easing !== undefined) push('animation-easing', animation.easing)
      if (animation.loop !== undefined) push('animation-loop', animation.loop)
      if (animation.loopPeriod !== undefined) push('animation-loop-period', formatTime(animation.loopPeriod))
    }
    if (overlay.keyframes && overlay.keyframes.length > 0) push('keyframes', JSON.stringify(overlay.keyframes))
  }
  if (item.kind === 'motion') {
    const attrs: string[] = []
    const push = (name: string, value: string | number | boolean) => {
      attrs.push(`${name}="${escapeAttr(String(value))}"`)
    }
    if (item.id) push('id', item.id)
    push('component', item.componentId ?? '')
    if (item.componentVersion !== undefined) push('version', item.componentVersion)
    push('at', formatTime(item.start))
    push('for', formatTime(item.duration))
    if (item.in !== undefined) push('in', formatTime(item.in))
    if (item.box) {
      push('x', formatNumber(item.box.x))
      push('y', formatNumber(item.box.y))
      push('w', formatNumber(item.box.w))
      push('h', formatNumber(item.box.h))
    }
    if (item.opacity !== undefined) push('opacity', formatNumber(item.opacity))
    if (item.blendMode) push('blend', item.blendMode)
    if (item.seed !== undefined) push('seed', formatNumber(item.seed))
    pushAnimationAttrs(push, item)
    const open = `${indent}<motion ${attrs.join(' ')}`
    const entries = Object.entries(item.params ?? {}).sort(([left], [right]) => left.localeCompare(right))
    if (entries.length === 0) return [`${open}/>`]
    const paramLines = entries.map(
      ([name, value]) =>
        `${indent}  <param name="${escapeAttr(name)}" value="${escapeAttr(motionParamText(value))}"/>`,
    )
    return [`${open}>`, ...paramLines, `${indent}</motion>`]
  }
  if (item.kind === 'shape') {
    const attrs: string[] = []
    const push = (name: string, value: string | number | boolean) => {
      attrs.push(`${name}="${escapeAttr(String(value))}"`)
    }
    if (item.id) push('id', item.id)
    push('at', formatTime(item.start))
    push('for', formatTime(item.duration))
    const box = item.box ?? { x: 0.1, y: 0.3, w: 0.8, h: 0.4 }
    push('x', formatNumber(box.x))
    push('y', formatNumber(box.y))
    push('w', formatNumber(box.w))
    push('h', formatNumber(box.h))
    if (item.shape && item.shape !== 'rect') push('shape', item.shape)
    if (item.fill) push('fill', item.fill)
    if (item.gradient) push('gradient', formatTextGradient(item.gradient))
    if (item.stroke) push('stroke', formatBackgroundStroke(item.stroke))
    if (item.radius !== undefined) push('radius', formatNumber(item.radius))
    if (item.rotate !== undefined) push('rotate', `${formatNumber(item.rotate)}deg`)
    if (item.opacity !== undefined) push('opacity', formatNumber(item.opacity))
    if (item.blendMode) push('blend', item.blendMode)
    pushAnimationAttrs(push, item)
    return [`${indent}<shape ${attrs.join(' ')}/>`]
  }
  const tag = item.kind === 'caption' ? 'cue' : item.kind === 'text' ? 'title' : 'media'
  const attrs: string[] = []
  const push = (name: string, value: string | number | boolean) => {
    attrs.push(`${name}="${escapeAttr(String(value))}"`)
  }
  if (item.id) push('id', item.id)
  push('at', formatTime(item.start))
  push('for', formatTime(item.duration))
  if (tag === 'media' && item.src !== undefined) push('src', item.src)
  if (item.box) {
    push('x', formatNumber(item.box.x))
    push('y', formatNumber(item.box.y))
    push('w', formatNumber(item.box.w))
    push('h', formatNumber(item.box.h))
  }
  if (item.in !== undefined) push('in', formatTime(item.in))
  if (item.preset !== undefined) push('preset', item.preset)
  if (item.opacity !== undefined) push('opacity', formatNumber(item.opacity))
  if (item.blendMode) push('blend', item.blendMode)
  if (item.volume !== undefined) push('volume', formatNumber(item.volume))
  if (item.muted !== undefined) push('muted', String(item.muted))
  pushAnimationAttrs(push, item)
  if (item.frame) {
    push('frame-width', formatNumber(item.frame.width))
    push('frame-color', item.frame.color)
    if (item.frame.radius !== undefined) push('frame-radius', formatNumber(item.frame.radius))
  }
  attrs.push(...styleAttrPairs(item.style))
  const attrText = attrs.join(' ')
  if (tag === 'media') return [`${indent}<media ${attrText}/>`]
  return [`${indent}<${tag} ${attrText}>${escapeText(item.text ?? '')}</${tag}>`]
}

/** Render an EditDocument back into the text source. Lossless for every EditDocument field. */
export function printTimelineSource(doc: EditDocument): string {
  const lines: string[] = []
  lines.push('<!doctype html>')
  lines.push('<meta charset="utf-8">')
  lines.push(`<title>${escapeText(doc.name)}</title>`)
  lines.push(`<script src="${RUNTIME_FILENAME}"></script>`)
  lines.push('')
  lines.push(`<script type="${SOURCE_SCRIPT_TYPE}" id="${SOURCE_SCRIPT_ID}">`)
  const revisionAttr = doc.revision > 0 ? ` revision="${doc.revision}"` : ''
  const coverAttr = doc.cover ? ` cover="${escapeAttr(doc.cover)}"` : ''
  const masterFadeIn = doc.settings.masterFade?.fadeIn ? ` fade-in="${formatTime(doc.settings.masterFade.fadeIn)}"` : ''
  const masterFadeOut = doc.settings.masterFade?.fadeOut ? ` fade-out="${formatTime(doc.settings.masterFade.fadeOut)}"` : ''
  lines.push(`<timeline width="${formatNumber(doc.settings.width)}" height="${formatNumber(doc.settings.height)}" fps="${formatNumber(doc.settings.frameRate)}"${masterFadeIn}${masterFadeOut}${coverAttr}${revisionAttr}>`)
  for (const track of doc.tracks) {
    const trackAttrs: string[] = [`kind="${track.kind}"`]
    if (track.id) trackAttrs.push(`id="${escapeAttr(track.id)}"`)
    if (track.language) trackAttrs.push(`lang="${escapeAttr(track.language)}"`)
    if (track.muted === true) trackAttrs.push('muted="true"')
    if (track.solo === true) trackAttrs.push('solo="true"')
    if (track.volume !== undefined) trackAttrs.push(`volume="${formatNumber(track.volume)}"`)
    if (track.fade?.fadeIn) trackAttrs.push(`fade-in="${formatTime(track.fade.fadeIn)}"`)
    if (track.fade?.fadeOut) trackAttrs.push(`fade-out="${formatTime(track.fade.fadeOut)}"`)
    if (track.locked === true) trackAttrs.push('locked="true"')
    if (track.hidden === true) trackAttrs.push('hidden="true"')
    trackAttrs.push(...styleAttrPairs(track.style))
    lines.push(`  <track ${trackAttrs.join(' ')}>`)
    for (const clip of track.clips) lines.push(...printClip(clip, '    '))
    for (const item of track.items) lines.push(...printOverlay(item, '    '))
    lines.push('  </track>')
  }
  for (const marker of doc.markers ?? []) {
    const markerAttrs: string[] = [`id="${escapeAttr(marker.id)}"`, `at="${formatTime(marker.time)}"`]
    if (marker.name) markerAttrs.push(`name="${escapeAttr(marker.name)}"`)
    lines.push(`  <marker ${markerAttrs.join(' ')}/>`)
  }
  for (const mask of doc.masks ?? []) {
    const maskAttrs: string[] = [
      `id="${escapeAttr(mask.id)}"`,
      `clip="${escapeAttr(mask.clipId)}"`,
      `shape="${mask.shape}"`,
      `x="${formatNumber(mask.x)}"`,
      `y="${formatNumber(mask.y)}"`,
      `w="${formatNumber(mask.width)}"`,
      `h="${formatNumber(mask.height)}"`,
      `feather="${formatNumber(mask.feather)}"`,
      `expansion="${formatNumber(mask.expansion)}"`,
    ]
    const combine = mask.combine ?? (mask.inverted ? 'subtract' : 'add')
    if (combine !== 'add') maskAttrs.push(`combine="${combine}"`)
    maskAttrs.push(`opacity="${formatNumber(mask.opacity)}"`)
    const childLines: string[] = []
    if (mask.shape === 'polygon') {
      for (const point of mask.points ?? []) {
        childLines.push(`    <point x="${formatNumber(point.x)}" y="${formatNumber(point.y)}"/>`)
      }
    }
    for (const keyframe of mask.keyframes ?? []) {
      const kfAttrs: string[] = [
        `at="${formatTime(keyframe.time)}"`,
        `x="${formatNumber(keyframe.x)}"`,
        `y="${formatNumber(keyframe.y)}"`,
        `w="${formatNumber(keyframe.width)}"`,
        `h="${formatNumber(keyframe.height)}"`,
      ]
      if (keyframe.opacity !== undefined) kfAttrs.push(`opacity="${formatNumber(keyframe.opacity)}"`)
      if (keyframe.easing) kfAttrs.push(`easing="${keyframe.easing}"`)
      childLines.push(`    <mask-keyframe ${kfAttrs.join(' ')}/>`)
    }
    if (childLines.length === 0) {
      lines.push(`  <mask ${maskAttrs.join(' ')}/>`)
    } else {
      lines.push(`  <mask ${maskAttrs.join(' ')}>`)
      lines.push(...childLines)
      lines.push('  </mask>')
    }
  }
  lines.push('</timeline>')
  lines.push('</script>')
  lines.push('')
  return lines.join('\n')
}
