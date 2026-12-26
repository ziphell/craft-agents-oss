/**
 * `timeline_tool` — the agent's hands on the workspace's timelines.
 *
 * **Named `timeline`, not `edit`.** "edit" already means "change a file" in this tool surface, and an
 * agent that confuses the two will rewrite a document when it meant to trim a clip. A timeline is a
 * timeline: `<workspace>/timelines/<slug>/index.tlml.html`, a workspace document rather than a project's own file —
 * every conversation can open and edit one, with or without a project binding.
 *
 * The document is ours (`@craft-agent/shared/timeline/document`), and the panel showing a timeline reads
 * that same file — so a batch written here appears in the timeline without a bridge, a message
 * protocol or an embedded editor. The file is the contract; the panel notices a new revision and
 * takes it as **one undo step**, so the person's Ctrl+Z covers the agent's batch the way it covers
 * their own gesture. (A panel that still owes a write of its own asks before reloading instead.)
 *
 * Every write states the revision it read. A write against a stale one is refused rather than
 * merged: two writers guessing at each other's intent is how an edit is lost quietly.
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { getWorkspaceTimelinesPath } from '@craft-agent/shared/workspaces'
import { allowTimelineMedia } from '@craft-agent/shared/timeline/media-allowlist'
import {
  isInside,
  resolveContentFolders,
  resolveFilePath,
  type ContentFolders,
  type ResolvedFilePath,
} from '@craft-agent/shared/agent/content-paths'
import {
  addClip,
  addClipTake,
  addMarker,
  addOverlay,
  addTrack,
  AUDIO_TRANSITIONS,
  BLEND_MODES,
  isBlendMode,
  clearClipDucking,
  clearMask,
  clearAudioTransition,
  clearTransition,
  clipSourceTime,
  clipSpeed,
  clipVolume,
  clipsOf,
  closeGap,
  cutAt,
  DEFAULT_SETTINGS,
  detachAudio,
  duplicateClip,
  durationOf,
  emptyDocument,
  findClip,
  findOverlay,
  insertFreezeFrame,
  isItemTrackKind,
  isKeyframeEasing,
  ITEM_TRACK_KINDS,
  KEYFRAME_EASINGS,
  MAX_FPS,
  MIN_FPS,
  itemFitsTrack,
  itemTracksOf,
  itemsOf,
  markersOf,
  masksOf,
  MIN_CLIP,
  moveClip,
  moveTrack,
  normalizeFrameRate,
  NEUTRAL_TRANSFORM,
  overlappingItemsOnTrack,
  removeClip,
  removeClipTake,
  removeGaps,
  removeMarker,
  removeOverlay,
  renameMarker,
  findMarker,
  removeTrack,
  renameDocument,
  quantizeDocument,
  resizeComposition,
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
  setClipCrop,
  setClipKeyframes,
  setClipSpeed,
  setAudioTransition,
  setClipTransform,
  setMasterFade,
  addClipMarker,
  updateClipMarker,
  removeClipMarker,
  clipMarkersOf,
  isClipMarkerColor,
  CLIP_MARKER_COLORS,
  setMask,
  setTrack,
  setTrackAudio,
  setTransition,
  sliceDocument,
  splitClip,
  trimClip,
  trimEdges,
  takeSourcesOf,
  trackOfClip,
  TRANSITIONS,
  updateOverlay,
  setOverlayFrame,
  type AudioTransitionKind,
  type BlendMode,
  type ClipGeneration,
  type ClipMarkerChange,
  type ClipMarkerColor,
  type ClipTransform,
  type CropRect,
  type EditDocument,
  type EditSettings,
  type MaskKeyframe,
  type MaskShape,
  type TransformKeyframe,
  type TransitionKind,
} from '@craft-agent/shared/timeline/document'
import {
  normalizeOverlay,
  isTextOverlay,
  isTextPreset,
  resolveOverlayVolume,
  TEXT_ANIMATIONS,
  TEXT_PRESETS,
  type TextPreset,
  type TextStyle,
} from '@craft-agent/shared/timeline/overlay'
import {
  EFFECT_PRESETS,
  type ClipEffect,
  type EffectPreset,
} from '@craft-agent/shared/timeline/effects'
import {
  CHROMA_KEY_DEFAULTS,
  normalizeHexColor,
  type ChromaKey,
} from '@craft-agent/shared/timeline/keying'
import {
  OUTLINE_DEFAULTS,
  OUTLINE_MAX_WIDTH,
  type ClipOutline,
} from '@craft-agent/shared/timeline/outline'
import {
  applyClipAnimation,
  CLIP_ANIMATION_PRESETS,
  isClipAnimationPreset,
  type ClipAnimationOptions,
  type ClipAnimationPreset,
} from '@craft-agent/shared/timeline/clip-animation'
import type { AudioEffect } from '@craft-agent/shared/timeline/audio-effects'
import {
  cuesFromOverlays,
  formatSrt,
  normalizeCues,
  overlaysFromCues,
  parseSrt,
  type SubtitleCue,
} from '@craft-agent/shared/timeline/srt'
import {
  DEFAULT_SAFE_FONT_ID,
  SAFE_FONTS,
  installedFamilyOf,
  isRestrictedFontFamily,
  projectFontError,
  projectFontIdOf,
  restrictedFontError,
  safeFontOf,
} from '@craft-agent/shared/timeline/fonts'
import {
  describeMissingGlyphs,
  missingTextCodePoints,
  readFontCoverage,
} from '@craft-agent/shared/timeline/font-coverage'
import { timelineFontProbe } from '@craft-agent/shared/timeline/font-host'
import { toFcpxml } from '@craft-agent/shared/timeline/fcpxml'
import { toJianyingDraft, type JianyingFlavor } from '@craft-agent/shared/timeline/jianying'
import { toJianyingOtio } from '@craft-agent/shared/timeline/jianying-otio'
import { buildOtioz } from '@craft-agent/shared/timeline/jianying-otio-zip'
import { timelineJianyingHost } from '@craft-agent/shared/timeline/jianying-host'
import {
  TEXT_TEMPLATES,
  TEXT_TEMPLATE_CATEGORIES,
  TEXT_TEMPLATE_IDS,
  templateFontNeeds,
  textTemplateOf,
} from '@craft-agent/shared/timeline/text-templates'
import {
  declaredMotionParams,
  parseMotionComponentManifest,
  type MotionComponentManifest,
  type MotionComponentSource,
  type MotionParamValue,
} from '@craft-agent/shared/timeline/motion-component'
import { BUILTIN_MOTION_IDS, builtinMotionManifests, builtinMotionSource } from '@craft-agent/shared/timeline/builtin-motion'
import {
  clearSubtitles,
  dedupeSubtitles,
  replaceSubtitleText,
  shiftSubtitles,
  styleSubtitles,
  subtitleOverlaysOf,
} from '@craft-agent/shared/timeline/subtitles'
import { timelineSnapshot } from '@craft-agent/shared/timeline/snapshot'
import { analyzeTimelineMotion } from '@craft-agent/shared/timeline/analyze'
import {
  readBundleMotionComponents as readMotionComponents,
  readBundleMotionSources as readMotionSources,
  readTimelineBundleDoc as readBundleDoc,
  bundleSourceTitle as sourceTitleOf,
} from '@craft-agent/shared/timeline/bundle'
import {
  MOTION_ANALYSIS_DEFAULT_FPS,
  MOTION_ANALYSIS_DEFAULT_MAX_EDGE,
  MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES,
  MOTION_ANALYSIS_DEFAULT_THRESHOLD,
} from '@craft-agent/shared/recording/motion-analysis'
import { timelineExportHost, type ExportContainer, type TimelineExportJob } from '@craft-agent/shared/timeline/export-host'
import {
  EXPORT_PRESETS,
  findExportPreset,
  resolveExportSettings,
  type ExportQuality,
  type ExportSettings,
} from '@craft-agent/shared/timeline/export-presets'
import { timelineProbe } from '@craft-agent/shared/timeline/probe'
import { timelineAudio } from '@craft-agent/shared/timeline/audio'
import { judgeLoudnessTarget, LOUDNESS_TOLERANCE_LU } from '@craft-agent/shared/timeline/loudness'
import {
  DEFAULT_DUCKING,
  DUCKING_PRESETS,
  duckingEnvelope,
  type DuckingAmounts,
  type DuckingPreset,
} from '@craft-agent/shared/timeline/ducking'
import {
  analyzeBeats,
  clipBeatsOf,
  cutPointsFromBeats,
  type BeatAnalysis,
  type BeatPoint,
} from '@craft-agent/shared/timeline/beats'
import { arrangeOnCutPoints, type ArrangeSource } from '@craft-agent/shared/timeline/arrange'
import {
  compileTimelineSource,
  printTimelineSource,
  RUNTIME_FILENAME,
  SOURCE_FILENAME,
  type SourceIssue,
} from '@craft-agent/shared/timeline/source'
import { encodePreviewFolder, HTML_PREVIEW_ROUTE_BASE } from '@craft-agent/shared/html-preview'
import { previewHttpBaseFromUrl, timelineCraftOriginFor, timelinePreviewOrigin } from '@craft-agent/shared/timeline/preview-host'
import { formatFidelity, timelineFidelity } from '@craft-agent/shared/timeline/fidelity'
import { bakeToClip } from '@craft-agent/shared/timeline/bake'
import { TIMELINE_COMMAND_CATALOG } from '@craft-agent/shared/timeline/commands'
import { getBundledAssetsDir } from '@craft-agent/shared/utils/paths'
import type { SessionToolContext } from '../context.ts'
import type { ToolResult } from '../types.ts'

export interface TimelineToolArgs {
  command: string | string[]
}

const text = (value: string): ToolResult => ({ content: [{ type: 'text', text: value }] })
const fail = (value: string): ToolResult => ({ content: [{ type: 'text', text: value }], isError: true })

/** A still picture, as opposed to a clip with frames — the same test the renderer uses. */
const STILL = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i

/** A container's stated length can sit a few frames short of its last sample. */
const SOURCE_SLACK = 0.05

/**
 * The short reference: what a batch needs to get right, and where to look things up.
 *
 * Kept small on purpose — a long help is a help nobody reads, and an agent that guesses at op
 * shapes from a wall of text is worse off than one that knows `help all` exists. The full reference
 * (`HELP_DETAIL`) is one flag away.
 */
const HELP = [
  "timeline_tool — this workspace's timelines: <workspace>/timelines/<slug>/index.tlml.html, the same source the editor reads and writes.",
  '',
  'Read',
  '  list                                  timelines here (name, revision, duration)',
  '  check [--timeline <id|path>] [--json] [--render]  validate a timeline; --render draws samples twice and checks determinism',
  '  component list [--timeline <id|path>] [--json]',
  '                                        motion components: built-in schemas always, plus a bundle’s templates/ when --timeline is given',
  '  vocabulary [--json]                   the names and command catalog this format uses',
  '  fonts [--json]                        commercial-safe font catalog with installed status on this host',
  '  templates [--category <c>] [--json]   text/caption looks with category, usage hint and required fonts',
  '  preview [--timeline <id|bundle|source>] [--json]',
  '                                        make a timeline playable in a browser (timeline-runtime.js + path)',
  '  poster [--at <s>] [--out <path>]      one cover frame (alias of snapshot; at defaults to 0s)',
  '  storyboard [--every <s>] [--from <s> --to <s>] [--out <path>] [--json]',
  '                                        a contact sheet (HTML + frames) to see the whole timeline',
  '  analyze [--timeline <id|path>] [--from <s> --to <s>] [--fps <n>] [--max <n>] [--max-edge <n>] [--threshold <r>]',
  '                                        measure cuts, transitions and motion peaks on the rendered cut (JSON)',
  '  state [--timeline <id|path>] [--json]        settings, duration, tracks, clips; --json is exact',
  '  probe --src <path>                    duration, size, frame rate, frame count, sound',
  '  beats --src <path> [--clip <id>] [--json]',
  '                                        tempo, beat grid and downbeats; --clip maps them',
  '                                        onto the timeline (speed included)',
  '  loudness --src <path> [--target <LUFS>] [--json]',
  '                                        measured loudness of a source: integrated LUFS, true peak dBTP,',
  '                                        max short-term LUFS and loudness range (ITU-R BS.1770-4 / EBU R128);',
  '                                        --target compares the measurement with a delivery target and',
  '                                        reports the deviation and whether it is within ±0.5 LU',
  '  snapshot [--at <s>] [--clip <id> --edge first|last] [--out <path>] [--transparent]',
  '           [--format jpeg|png|webp]',
  '                                        one frame as JPEG, or transparent PNG/WebP with',
  '                                        --transparent; drawn by the export compositor',
  '',
  'Write',
  '  create [--name <name>] [--width W --height H --fps N]',
  '                                        a new timeline at <workspace>/timelines/<slug>/index.tlml.html',
  '  apply --ops <json|@file> [--expected-revision N] [--label "…"] [--dry-run] [--json]',
  '                                        1–50 ops, applied whole or not at all; answers a diff of the',
  '                                        source (--dry-run shows it and writes nothing)',
  '',
  'Output',
  '  export [--out <path>] [--container mp4|webm|mp3|gif|webp] [--transparent] [--audio-only] [--from <s> --to <s>]',
  '         [--preset <id[,id]>] [--width W --height H --fps N] [--bitrate <kbps>]',
  '         [--quality low|medium|high|very-high] [--loudness <LUFS>]',
  '                                        start a render (returns at once); a range exports',
  '                                        only that slice and starts the file at 0; several',
  '                                        presets render several files (竖屏 + 方形…)',
  '                                        --loudness brings the exported sound to a target',
  '                                        (e.g. -14 short video, -16 podcast, -23 broadcast)',
  '                                        and peak-limits it at -1 dBFS; omitted = as mixed',
  '                                        --container gif|webp writes a transparent animated',
  '                                        sticker (表情包); --container webp keeps 8-bit alpha',
  '                                        and is much smaller; sticker preset = 512×512 @ 15fps',
  '                                        --container webm --transparent keeps the alpha',
  '                                        channel (VP9/VP8 alpha) for keyed video overlays',
  '  export --status [<id>] / export --cancel <id>',
  '  bake [--out <path>] [--name <timeline>] [--from <s> --to <s>]',
  '                                        render the cut once and write it as one clip in a new',
  '                                        timeline — a fully baked edit for another NLE',
  '  subtitles [--track <id>] [--out <path>]',
  '                                        SRT from every caption track, or one named track',
  '  fcpxml [--out <path>]                 FCPXML 1.9 for FCP / Resolve / Premiere',
  '  jianying [--flavor jianying|capcut] [--name <draft>]',
  '                                        剪映 / CapCut 草稿（需桌面端；装进草稿列表）',
  '  jianying-otio [--out <path>]          剪映专业版 OTIO 包（.otioz，需剪映 12.0+ 导入）',
  '',
  `Presets (export --preset <id>): ${EXPORT_PRESETS.map((preset) => preset.id).join(', ')}`,
  '  project follows the timeline’s own size and frame rate; the rest are delivery sizes for',
  '  短视频 / 电商. Explicit --width/--height/--fps/--bitrate (kbps) /--quality win over the',
  '  preset. A preset never reframes: a different aspect letterboxes, because changing the',
  '  composition is a document setting, not an export one.',
  '',
  'Motion components',
  '  A bundle may carry deterministic Canvas2D / Three.js components at templates/<id>/:',
  '  component.json (contentParams required, optional params/three/defaultBox) + component.js',
  '  (classic script calling CraftMotion.define({ mount(host, params), renderFrame(time), dispose })).',
  '  Place them on a graphics track: <motion component="<id>" at="0s" for="12s"><param name="…" value="…"/></motion>.',
  '  Via apply: add_overlay { "overlay": { "kind": "motion", "componentId": "builtin/<id>", "params": { … },',
  '    "start": 0, "duration": 4, "trackId": "graphics-1" } }. The field is componentId (not component) and',
  '  params; overlay duration is its time on the timeline, while a component param named duration is its',
  '  internal entrance rhythm (defaults vary — e.g. kinetic-title 1.2s, logo-reveal-3d 1.2s, line-chart 1.8s,',
  '  bar-chart 1.6s, product-stand 1s, vlog-stamp 0.8s; `component list` prints every default and range).',
  '  Built-in asset params resolve against the timeline bundle (e.g. "assets/photo.jpg") or accept',
  '  data: URIs; project component assets resolve inside their own templates/<id>/ folder.',
  '  `component list` shows every built-in component without needing a timeline (add --timeline for a',
  '  bundle’s own templates/); `check` validates params, assets and deterministic APIs;',
  '  `check --render` double-renders samples across the timeline and each motion act; `storyboard --every` renders dense frames.',
  '  Guide: docs/design/motion-components-guide.md; sample bundle: examples/motion/blue-butterfly-ad.',
  '',
  'Captions & voice',
  '  Voice-over: `tts_tool synthesize "<script>" --out <file>` writes the audio, then `apply`',
  '  `add_clip` places it on an audio track; duck music under it with `apply_ducking`. For cues',
  '  on the speech clock, add `--srt` to `tts_tool` or run `asr_tool transcribe <file>` and pass',
  '  the SRT/cues to `apply` `add_subtitles`.',
  '  Speech → subtitles: `asr_tool transcribe <file> --format srt --out x.srt`, then `apply`',
  '  `add_subtitles`; pass `sourceClipId` to map source seconds through that clip’s window and',
  '  speed. To retake a track, `clear_subtitles` first so the old lines do not stack.',
  '  Captions live on caption tracks; titles/花字 live on text tracks; PiP on graphics tracks.',
  '  One track is one lane: items on the same track cannot overlap in time (a colliding write is',
  '  refused; hand-edited overlaps are reported by `check` as warning `item-overlap`). Put simultaneous',
  '  subtitles on separate caption tracks and give them different `box` positions.',
  '  `add_track { kind: "caption" }` adds a second language; `--track` / `trackId` scopes a',
  '  caption batch to one track, and each track exports its own SRT.',
  '  Text overlays wrap and shrink themselves: balanced lines (no orphan character, no split',
  '  Latin word, no closing punctuation at a line start), captions and the subtitle preset at',
  '  most 2 lines, font shrinking from the declared size down to 60% only when the box cannot',
  '  hold the text. Write full sentences and pick a box/style; do not hand-wrap lines.',
  '  fontFamily must be a project font id from `fonts` (default noto-sans-sc); restricted system',
  '  fonts (微软雅黑, 苹方, 宋体…), CSS stacks and generic families are refused on writes and',
  '  reported by `check`. A project font id resolves from <workspace>/timelines/fonts/<id>.ttf (or',
  '  .otf), or from the same commercial-safe font installed on this machine (e.g. Noto Sans SC /',
  '  思源黑体); preview and export refuse the render when neither exists or a project file lacks a glyph.',
  '',
  'Time',
  '  Times are seconds (float), never frames. A batch snaps timeline values — clip start,',
  '  duration, cue and keyframe times, transition length — to the nearest frame of',
  '  settings.frameRate (0.25s at 30fps becomes 0.2667s). A source `in` is not snapped: it',
  '  addresses another file’s timebase. `state --json` has the exact numbers; `state` rounds and',
  '  prints frame numbers (f5).',
  '',
  'apply ops, by area (`help all` lists every shape and field)',
  '  timeline    add_track, add_clip, move_clip, trim_clip, split_clip, cut_at, cut_on_beats,',
  '              remove_clip, duplicate_clip, ripple_delete, close_gap, remove_gaps, set_speed,',
  '              freeze_frame, auto_edit',
  '  picture     set_transform, set_keyframes, clear_keyframes, set_clip_animation, set_crop, set_blend_mode, set_effect,',
  '              add_clip_take, set_clip_take, remove_clip_take, set_generation,',
  '              add_clip_marker, update_clip_marker, remove_clip_marker,',
  '              set_overlay_frame, set_mask, clear_mask',
  '  sound       set_audio, detach_audio, set_fade, set_track_audio, set_audio_transition,',
  '              clear_audio_transition, set_master_fade, set_automation,',
  '              apply_ducking, clear_ducking, set_audio_effect',
  '  text        add_overlay, add_subtitles, update_overlay, move_overlay, remove_overlay,',
  '              clear_subtitles, shift_subtitles, replace_subtitle_text, dedupe_subtitles,',
  '              style_subtitles',
  '  tracks      set_track, move_track, add_track (video|audio|caption|text|graphics), remove_track',
  '  document    rename, set_settings, add_marker, rename_marker, remove_marker',
  '  transition  set_transition, clear_transition',
  '',
  'Transitions',
  '  crossfade, dip-black, dip-white, wipe-left, slide-left, zoom. A transition belongs to the',
  '  incoming clip and needs a clip on the same track ending where it starts. Its length is',
  '  clamped to the shorter of the two clips, and the reply says so when that happens.',
  '  Sound has its own cut-level transition: `set_audio_transition { id, duration }` sets',
  '  audio-transition="crossfade 0.5s" on the incoming clip (same-track adjacency, centred on the',
  '  cut; the outgoing tail and incoming head each take half). `clear_audio_transition` removes it.',
  '  A clip can carry a picture transition, a sound crossfade, or both independently.',
  '',
  '卡点 (cut on the music)',
  '  `beats --src assets/music.mp3 --clip <id> --json` reads the sound: BPM, a beat grid with',
  '  strength, and downbeats every four beats. Then `auto_edit` fills a video track from those',
  '  times — sources taken in turn, cut points closer than minClipDuration dropped, gaps past',
  '  maxClipDuration capped. Without `--clip` the times are source seconds, not timeline seconds.',
  '',
  'Mask',
  '  `set_mask` puts one shape mask on a clip: rectangle, ellipse or polygon, with bounds in',
  '  composition fractions, feather and expansion in pixels, combine (add, subtract or intersect)',
  '  and opacity. Coordinates are fractions of the frame, so the mask stays put while the clip moves underneath it. `clear_mask`',
  '  removes it; `state` lists the mask and its clip.',
  '  `keyframes` animate the box: [{ time, x, y, width, height, opacity?, easing? }] with times',
  '  clip-local, so the animation travels with the clip. A tracked face is this with two or three',
  '  boxes; `[]` removes the animation and keeps the static mask.',
  '',
  'Regional blur, chroma key and sticker outline',
  '  `set_effect` also takes `regions`: [{ x, y, w, h, mode: blur|mosaic, strength }] in frame',
  '  fractions, to hide a watermark or logo. `clearRegions: true` drops them and keeps the grade.',
  '  And `key`: { color, similarity?, softness?, spill? } — a chroma key that cuts the screen colour',
  '  (a green screen, or a generated subject on pure #00ff00) to transparent so lower tracks show',
  '  through. `clearKey: true` drops it; fields left out keep the clip’s current key.',
  '  And `outline`: { color?, width? } — a stroke around the visible silhouette, drawn behind the',
  '  picture (default #ffffff, 4px); `clearOutline: true` drops it. A keyed subject plus a white',
  '  outline is the classic 表情包 sticker: export with `--container gif` (1-bit alpha, widest',
  '  support) or `--container webp` (8-bit alpha, smaller) for an animated sticker, or',
  '  `snapshot --transparent` for a transparent still. For a keyed video overlay (人物/虚拟场景),',
  '  use `export --container webm --transparent` — WebM VP9/VP8 alpha, sound included.',
  '  `set_transform { flipX: true }` mirrors a clip horizontally.',
  '',
  'Notes',
  '  Timelines live at the workspace level (`timelines/`), so every conversation can create and read them.',
  '  With more than one timeline in the conversation, name the one you mean with `--timeline`.',
  '  `add_clip` may omit duration — the host probes the file and the window runs from `in` to',
  '  the end. A batch is one edit: an open panel takes the new revision as one undo step.',
  '  apply replies with the diff it wrote; a batch that changes nothing bumps no revision.',
  '  Markers are named points (`add_marker`, `remove_marker`); `state` lists their ids.',
  '  `help all` prints the full reference.',
].join('\n')

const HELP_DETAIL = [
  "timeline_tool — this conversation's timelines, as files the person and the agent both edit.",
  '',
  "  list                                  the conversation's timelines (name, revision, duration)",
  '  check [--timeline <id|path>] [--json] [--render]  validate a timeline and list every problem with a hint; --render checks determinism',
  '  component list [--timeline <id|path>] [--json]',
  '                                        motion components: built-in schemas always, plus a bundle’s templates/ when --timeline is given',
  '  vocabulary [--json]                   the names this format uses, plus commandCatalog: every',
  '                                        apply op with field types, enums, defaults, ranges, examples',
  '  fonts [--json]                        commercial-safe font catalog; installed says whether this host has it',
  '  templates [--category subtitle|title|label|promo|utility] [--json]',
  '                                        text/caption looks with label, tags, when-to-use, sample, box and',
  '                                        required fonts; categories are hints, not restrictions',
  '  preview [--timeline <id|dir|index.tlml.html>] [--json]',
  '                                        validate the source, place timeline-runtime.js beside it and answer the path',
  '  poster [--timeline <id|path>] [--at <seconds>] [--out <path>]',
  '                                        a cover frame (same renderer as snapshot; at defaults to 0)',
  '  storyboard [--timeline <id|path>] [--every <seconds>] [--out <path>] [--json]',
  '                                        draw frames every N seconds and write one HTML contact sheet',
  '  analyze [--timeline <id|path>] [--from <seconds> --to <seconds>] [--fps <0.1-10>]',
  '          [--max <samples>] [--max-edge <px>] [--threshold <0.01-1>]',
  '                                        measure cuts, transitions and motion peaks from rendered frames —',
  '                                        same JSON shape as `recording_tool analyze`, no export needed',
  '  create [--name <name>] [--width W --height H --fps N]',
  '                                        a new timeline at <workspace>/timelines/<slug>/index.tlml.html',
  '  state [--timeline <id|path>] [--json]        the timeline: settings, duration, tracks and clips',
  '  probe --src <path>                    a source’s duration, size, frame rate and frame count',
  '  snapshot [--timeline <id|path>] [--at <seconds>] [--clip <id> [--edge first|last]]',
  '           [--out <path>] [--max-edge <px>] [--transparent] [--format jpeg|png|webp]',
  '                                        one frame as a JPEG (or transparent PNG/WebP with',
  '                                        --transparent), drawn by the same compositor the',
  '                                        preview and the export use',
  '  export [--timeline <id|path>] [--out <path>] [--container mp4|webm|mp3|gif|webp] [--transparent] [--audio-only]',
  '         [--preset <id[,id]>] [--width W --height H --fps N] [--bitrate <kbps>]',
  '         [--quality low|medium|high|very-high] [--loudness <LUFS>]',
  '                                        render the whole timeline in the background (this returns',
  '                                        at once; nothing waits for the encode); a comma list',
  '                                        of presets renders one file per delivery spec',
  '  export --status [<id>]                how a render is doing; no id lists this conversation’s',
  '                                        exports',
  '  export --cancel <id>                  stop a render; the partial file is removed',
  '  subtitles [--timeline <id|path>] [--track <id>] [--out <path>]',
  '                                        the timeline’s subtitles as SRT from every caption track,',
  '                                        or from the one --track names (stdout, or --out)',
  '  fcpxml [--timeline <id|path>] [--out <path>]',
  '                                        the timeline as FCPXML for FCP / Resolve / Premiere',
  '  jianying [--timeline <id|path>] [--flavor jianying|capcut] [--name <draft>] [--json]',
  '                                        install a 剪映 / CapCut draft beside the app’s own drafts',
  '  jianying-otio [--timeline <id|path>] [--out <path>] [--name <name>] [--json]',
  '                                        an OTIOZ package for 剪映专业版 12.0+ (首页 → 导入外部剪映草稿)',
  '  apply [--timeline <id|path>] --ops <json|@file> [--expected-revision N] [--label "…"] [--dry-run] [--json]',
  '                                        one batch, applied whole or not at all; the reply carries a unified',
  '                                        diff of index.tlml.html (revision attribute ignored); --dry-run',
  '                                        answers the same diff without writing; --json returns it structured',
  '',
  'A timeline lives at <workspace>/timelines/<slug>/: index.tlml.html is the source both the editor and you edit.',
  '`list` prints each timeline’s id (its folder name); pass it with `--timeline <id>` instead of a path.',
  'Timelines belong to the workspace, not a project; every conversation in it shares them.',
  'A clip is { id, src, start, in, duration } — src is stored as an absolute path (a relative',
  '`assets/a.mp4` is resolved against the timeline bundle, or the conversation’s own folder when',
  'the file only exists there), `start` is',
  'where it sits on its track, `in`/`duration` are the window of the source it uses. Times are',
  'seconds (float), never frames: a batch snaps timeline values — clip start, duration, cue and',
  'keyframe times — to the nearest frame of settings.frameRate (0.25s at 30fps lands on 0.2667s),',
  'while a source `in` is left as written because it addresses another file’s timebase. `state --json`',
  'carries the exact numbers; the text view rounds to two decimals.',
  'Tracks are video | audio | caption | text | graphics. Caption, text and graphics tracks carry',
  'no clips — their items live inside the track as `items`. A later track paints above an earlier',
  'one; item tracks always paint above the picture. `add_track` places a new track right after the',
  'ones of its kind (a second video track above V1; another caption/text lane above its own kind;',
  'the first graphics lane between video and captions; sound at the end), or at an explicit 0-based',
  '`index` in the track stack; `move_track` reorders by that same index. Each track has hidden /',
  'locked flags.',
  '`add_clip` may omit `duration`: the host reads it from the container and the window runs from',
  '`in` to the end of the file, so a batch of sources is one probe rather than one guess per clip.',
  '',
  '`snapshot` is how you see your own work: it draws the frame at `--at` seconds with the same',
  'compositor the panel and the export use, writes it as a JPEG (default `timelines/frames/`) and',
  'answers the path — read that file to look at it. It reflects what is on disk, so write, then look.',
  'With `--transparent` the background is cleared to alpha 0 and the frame is written as a PNG that',
  'keeps partial transparency (a keyed + outlined clip becomes a sticker cut-out).',
  '`--format jpeg|png|webp` picks the encoding: png (lossless alpha) and webp (small, alpha) both',
  'keep partial transparency; `--transparent --format webp` is the compact cut-out, and omitting',
  '`--format` follows `--transparent` (PNG) or writes JPEG.',
  '`--clip <id> --edge first|last` looks at that clip’s boundary frame directly (the last is sampled',
  'just inside its end) and the reply names the source second that was drawn. The picture is the',
  'composite at that moment, so an upper track or overlay is part of what you see.',
  '',
  '`probe --src <path>` reads a source’s container: duration, pixel size, frame rate, frame count,',
  'codec and whether it has sound. The reply also shows how a source frame converts to seconds,',
  'which is what to use for `in` (a timeline’s timeline is snapped to its own frame rate; the source',
  'window is not). `add_clip` uses the same probe silently when a batch leaves out `duration`.',
  '',
  '`analyze` measures picture change on the rendered cut — cuts, transitions and motion peaks, same JSON shape as',
  '`recording_tool analyze` — without exporting it. `understand_tool` also takes a timeline id (`path: "<id>"`) for a model review.',
  '',
  '`export` renders the whole timeline — picture, sound and overlays — to `timelines/exports/` (or `--out`).',
  'It answers as soon as the encode starts: ask `export --status <id>` for the result, and the',
  'conversation is woken when the file lands. Same encode as the panel’s Export button, so check',
  'what you are about to deliver with `snapshot` first. `--container mp3` is sound only;',
  '`--audio-only` writes `.m4a` from an MP4. With `--from` / `--to` it exports only that slice:',
  'clips crossing the head move their source window, overlays are clipped, markers are dropped,',
  'and the file starts at 0 — a range is a slice of the timeline, not a second timeline.',
  '`--container gif` writes an animated GIF with a transparent background (same duration and fps,',
  'one shared 255-colour palette, 1-bit alpha) — the format chat apps show as 表情包; `--preset',
  'sticker` picks 512×512 @ 15fps. GIF has only 1-bit transparency, so soft/moving edges look',
  'crisper than the preview; `--container webp` writes the same animation as WebP with eight bits',
  'of alpha (smooth outlines, much smaller; Telegram/Discord/Slack friendly). For a still, use',
  '`snapshot --transparent` (PNG) or `snapshot --transparent --format webp`.',
  '`--container webm --transparent` writes a transparent VP9/VP8 alpha video (WebM alpha side',
  'data) with the sound kept — keyed footage/characters become an overlay layer for virtual',
  'scenes and compositing, and can be placed back on an upper track. MP4 has no alpha channel',
  'and refuses the flag; players that ignore WebM alpha show a black background.',
  '',
  'Markers are named points on the timeline and do not render: `add_marker` ({ time, name? }),',
  '`rename_marker` ({ markerId, name }) and `remove_marker` ({ markerId }), with the ids listed by',
  '`state`. They are the chapter list a person sees and the handles a range export uses.',
  '',
  'Items live on caption, text and graphics tracks — the lanes above the picture. A caption track',
  'holds dialogue cues; a text track holds titles and 花字; a graphics track holds picture-in-picture',
  'boxes. Items are contained by their lane, so a track\'s `hidden` / `locked` flags apply to them.',
  'Subtitles usually arrive from speech recognition as SRT; `add_subtitles` turns cues into one',
  'caption per line on the named (or first) caption track, and accepts shared overlay fields',
  '(`box`, `animation`, `opacity`, `style`, `preset`) so a second lane can be positioned in one call.',
  'It can also start from a 花字 `template` (e.g. bilingual-main / bilingual-sub), with explicit',
  'fields overriding the template defaults. Pass `sourceClipId` when the cues are in a source file’s',
  'seconds: each cue is clipped to that clip’s window and mapped through its `in` / `start` / speed',
  'Add a second language with `add_track { kind: "caption", language?, style? }`, then place',
  'its cues with `trackId`; `set_track` can change language/style/flags later, and a track style is',
  'merged into every item on the lane.',
  'A batch can tidy one transcript without touching titles or 花字: `shift_subtitles` moves every',
  'caption by `by` seconds, `replace_subtitle_text` rewords them, `dedupe_subtitles` drops the',
  'shorter copy of a repeated line, and `style_subtitles` merges one style into all of them. Each',
  'accepts optional `from` / `to` timeline seconds and a `trackId` to limit the batch. Re-transcribing',
  'is `clear_subtitles` (same range/track) followed by `add_subtitles`, so the old lines do not stack.',
  '`move_overlay` moves an item to another matching lane; `add_overlay.trackId` picks one at',
  'creation. A track paints above the ones before it, and `state` names each item\'s lane.',
  'One lane holds one item at a time: `add_overlay`, `add_subtitles`, `update_overlay` and',
  '`move_overlay` refuse an item whose window overlaps another on the same',
  'track (use a second caption/text/graphics track for simultaneous content; `check` reports',
  'hand-edited overlaps as `item-overlap` warnings, since one lane has no defined paint order).',
  'A text overlay can arrive and leave — `animation: { preset, inDuration?, outDuration? }` with',
  'fade / slide-left / slide-right / slide-up / slide-down / scale / typewriter — and `state` prints',
  'the preset it carries. Preview and export evaluate the same formula.',
  'Text layout is automatic: lines are balanced (no orphan last character, Latin words stay whole,',
  'closing punctuation never starts a line); captions and the `subtitle` preset take at most two',
  'lines; the font shrinks from `style.fontSize` down to 60% only when the box cannot hold the',
  'text, and past that the last line is ellipsized. Preview, snapshot and export share this, so',
  'write whole sentences and choose the box/font rather than hand-inserting line breaks.',
  '`fontFamily` takes a project font id (`fonts --json` lists ids; default noto-sans-sc), e.g.',
  '"noto-sans-sc", "alibaba-puhuiti", "smiley-sans", "lxgw-wenkai". Font files live at',
  '<workspace>/timelines/fonts/<id>.ttf (or .otf) — or use the same commercial-safe font installed',
  'on this machine; restricted system fonts (微软雅黑, 苹方…), CSS stacks and generic families are',
  'refused on style writes (`add_overlay`, `add_subtitles`, `update_overlay`, `style_subtitles`,',
  '`add_track`, `set_track`) and flagged by `check`. Preview and export refuse to draw text when',
  'neither the font file nor an installed copy exists, or when the project file lacks a glyph.',
  'A text overlay may also name a 花字 template instead of hand-writing a style: `add_overlay` with',
  `"template": "<id>" (${TEXT_TEMPLATE_IDS.join(', ')}). The catalog is`,
  'shared with the panel gallery, so both produce the same overlay; stated fields win.',
  'Text style primitives: `fontWeight` (100–900, overrides `bold`), `letterSpacing` (px),',
  '`gradient` (text fill: { angle?, colors, stops? }), `backgroundGradient`, `backgroundRadius`,',
  '`backgroundStroke` ({ width, color }), `backgroundFit` ("text"|"box"), `backgroundPadding`,',
  '`shadowOffsetX/Y` (hard shadow), `rotate` (degrees), `underline` ({ color?, width?, offset? }),',
  '`typesetting` ("horizontal"|"vertical" — 竖排 stacks characters top-to-bottom in right-to-left',
  'columns). Preview, snapshot, export and runtime all render them.',
  'Shape overlays (`graphics` track): `add_overlay` with `{ kind: "shape", shape: "rect"|"ellipse"|"line"|"arrow",',
  'box, fill?, gradient?, stroke?: { width, color }, radius? (0..0.5), rotate?, opacity? }` —',
  'annotations, highlight bars, arrows and solid panels; they follow the same one-item-per-lane rule.',
  'Motion overlays (`graphics` track): `add_overlay` with `{ kind: "motion", componentId: "builtin/<id>"',
  'or "<project-id>", params: { … }, start, duration, box?, seed?, opacity?, animation?, keyframes? }`.',
  'The field is `componentId`, never `component`. `component list` gives each component’s params',
  '(contentParams/params), ranges and defaults; the overlay’s `duration` is its time on the timeline,',
  'not the component’s internal `params.duration` — its entrance rhythm varies by component (e.g.',
  'kinetic-title 1.2s, logo-reveal-3d 1.2s, photo-card-3d 1s, line-chart 1.8s, bar-chart 1.6s,',
  'product-stand 1s, vlog-stamp 0.8s; component `defaultDuration` is the whole internal run).',
  'Asset params (`type: "asset"`) on built-in components resolve against the timeline bundle — e.g.',
  '`image: "assets/photo.jpg"` — or accept a `data:` URI; project components resolve assets inside',
  'their own `templates/<id>/` folder. `check` verifies each asset exists in that base.',
  'Motion overlays accept `animation` (same presets as text) and `keyframes`.',
  '',
  'Every clip carries its own sound: `volume` (0..1) and `muted` apply to that clip alone. A video',
  'clip can hand its sound to an audio clip with `detach_audio`; the picture is then muted so the',
  'same sound is not heard twice. `fade` ({ fadeIn, fadeOut } in seconds) ramps a clip in and out.',
  '`set_audio_transition` crossfades the cut between adjacent clips in both directions.',
  'Mute, solo, `volume` and `fadeIn`/`fadeOut` belong to a track (`set_track_audio`): track volume',
  'multiplies every clip on it and track fades run over the track’s own audible span (first clip',
  'start to last clip end). `set_master_fade { fadeIn?, fadeOut? }` fades the whole mix over the',
  'cut’s duration; 0 clears a side. All of these affect sound only — the picture keeps playing.',
  'A picture-in-picture overlay is silent unless it sets "muted": false.',
  '',
  'Volume keyframes (`automation`) are how ducking is stored. `apply_ducking` ({ id, sourceTrackId,',
  'preset? }) analyses the trigger track and bakes the envelope onto the ducked clip (the panel’s',
  'button does the same with its own waveform peaks); `set_automation` writes points by hand, and',
  '`clear_ducking` removes both. `state` shows the keyframe count and whether a duck was baked.',
  '',
  '`cut_on_beats` ({ id, src?, mode? }) analyses a clip’s sound and cuts every track at its beats,',
  'downbeats or onsets — one call for what `beats --clip` + `cut_at` does in two.',
  '',
  '`set_blend_mode` blends a clip or overlay with what is below it: normal, multiply, screen,',
  'overlay, darken, lighten, soft-light or difference (the CSS/canvas mix-blend-mode set).',
  '',
  '`add_clip_take` stores another source for the same shot; `set_clip_take` switches the clip to',
  'that source and keeps the previous one as an alternate take; `remove_clip_take` drops one.',
  'Timing, transform, keyframes and masks stay on the clip while the source changes.',
  '',
  '`set_generation` records how a source was generated: prompt, model, params and references',
  '(paths). Pass generation: null (or clear: true) to remove it.',
  '',
  '`add_clip_marker` pins a note to a moment of the clip’s **source** (source seconds, not',
  'timeline): `{ id, time, duration?, name?, comment?, color? }`. Moving, trimming or splitting the',
  'clip keeps the mark on its frame; a split gives each half the marks inside its own source',
  'window. `update_clip_marker` edits one (pass null to clear an optional field),',
  '`remove_clip_marker` drops it; `state` lists each clip’s markers with their ids.',
  '',
  '`set_clip_animation` writes a ready-made entrance/exit look as ordinary keyframes:',
  `"${Object.keys(CLIP_ANIMATION_PRESETS).join('", "')}". Optional inDuration / outDuration (seconds),`,
  'distance (fraction of the frame for slides) and easing; with "none" the animation is removed and',
  'the static look returns. Every keyframe stays editable afterwards. On a clip that already has',
  'keyframes the preset layers onto them (existing motion and opacity are kept, and the reply says',
  'so); pass "replaceExisting": true to replace those keyframes instead.',
  '',
  'The picture has its own placement — `transform` (x/y as fractions of the composition, scale,',
  'rotation in degrees, corner radius 0..0.5) and `opacity` — and the usual clip housekeeping:',
  'duplicate_clip, ripple_delete (removes it and pulls the track left), close_gap, remove_gaps.',
  '',
  '`trim_clip` with `head` / `tail` (timeline seconds) is “cut two seconds off the front/back”:',
  'head moves the clip’s start right and advances the source window by head × speed (the rest of',
  'the piece keeps its timeline moment), tail only shortens it. The `in` / `duration` form writes',
  'the window directly — source seconds and timeline seconds — and is for slip edits. Neither form',
  'ripples; call remove_gaps if a hole should close. A window may not run past the source itself:',
  'the reply says how long the file is when the host can read it.',
  '',
  '`set_keyframes` makes that placement move: each entry is a moment in **clip-local seconds**',
  '(from the clip’s start, not the timeline) plus the transform and opacity it should have there.',
  'The segment arriving at a keyframe can carry `easing`: linear, ease-in, ease-out or',
  'ease-in-out. The picture is mixed by that easing and held at the first and last keyframe, so a',
  'clip with keyframes ignores the static `transform`/`opacity` until `clear_keyframes` turns them',
  'off again. At most 50 per clip.',
  '',
  '`set_crop` is a window onto the source, in fractions of its own frame (x/y/w/h, 0..1): the',
  'picture is fitted as if the crop were the whole frame. `set_overlay_frame` draws a border around',
  'a picture-in-picture — width in composition pixels — and mats the box black behind the picture.',
  '',
  '`freeze_frame` holds the frame at `at` (timeline seconds) for `duration`: the clip is split and',
  'a still clip is inserted between the halves, everything after it moves right, and the held',
  'picture keeps the look it had. The ripple covers the whole timeline by default, so captions and',
  'detached sound follow the picture; pass "ripple": "track" to move only the frozen lane. It is',
  'silent — add audio if the hold should be heard.',
  '',
  '`effect` is colour grading: brightness / contrast / saturation 0..2 (1 is neutral), hue in',
  'degrees -180..180, blur in composition pixels 0..20, plus a named preset (cinema, warm, cool,',
  'vivid, mono, fade). Preview and export apply the same filter string, so a graded frame matches.',
  '`set_effect` with `clear: true` removes the grade.',
  '',
  '`audioEffect` is the tone of the clip\'s own sound: `highpass` in Hz (0 off), `lowpass` in Hz (0',
  'off), `bass` / `mid` / `treble` in dB -12..12, and `compress` for a compressor — tune it with',
  '`threshold` (dB -60..0), `ratio` (1..20), `attack` (s 0..1) and `release` (s 0..2); setting any',
  'of those switches it on. Two mastering switches sit beside',
  'them: `normalize` brings the clip to a common RMS (about -18 dBFS), and `denoise` gates steady',
  'hiss between sentences — a downward expander, not spectral repair. Both are measured from the',
  'source and applied as gain curves, so the preview and the exported file match.',
  '`set_audio_effect` merges; `clear: true` removes the tone.',
  '',
  '`speed` (0.1..100) retimes a clip: the source window it uses stays the same and its timeline',
  'length scales with the rate (2x halves it, 0.5x doubles it), and its own sound runs at the same',
  'rate (varispeed, pitch follows). The rest of the track ripples with it, so a packed timeline stays',
  'packed; pass "ripple": false to rescale the clip alone and arrange the neighbours yourself.',
  'Only moving material has a rate — a still or a held frame is resized with trim_clip instead.',
  '`set_speed` writes it.',
  '',
  'Tracks carry a name, and three flags beyond sound: `locked` refuses clip edits (the panel too),',
  '`hidden` hides a track\'s picture only — sound is controlled by `muted` / `solo` / `volume`',
  '(a hidden video track or picture-in-picture keeps its sound unless muted; a legacy hidden sound',
  'track is treated as silent), `add_track` can take an explicit 0-based `index`, and `move_track` reorders',
  'the stack by index (0-based, as `state` lists them) — a later track paints above an earlier',
  'one. `remove_track` drops a track with its clips; the last video track is kept only while it',
  'still holds clips — an empty picture lane can be removed on a motion/audio-only timeline.',
  '',
  '`set_settings` changes the composition: width and height are the output frame. Text sizes,',
  'stroke widths, shadow blur, picture-in-picture frame widths and clip blur scale with the height',
  'ratio, so a 16:9 timeline moved to 9:16 keeps the same share of the frame; boxes and positions are',
  'normalized and need no work. Pass "rescale": false to resize the canvas alone.',
  '',
  '`cut_at` cuts every track at the moments you give it (a beat grid, a shot list) in one pass;',
  'split_clip does one clip at one moment. A split keeps volume, mute, transform and a baked duck,',
  'keeps fades on the edges they belong to, and leaves the incoming transition on the head.',
  '',
  '`fcpxml` writes the timeline as FCPXML 1.9 — the base video track becomes the spine (gaps keep the',
  'holes), upper video tracks and sound tracks become connected clips on their own lanes. Speed',
  'changes travel as `timeMap`s, and a held frame is a constant one; transitions, overlays, grades',
  'and gains stay behind in the timeline source.',
  '',
  '`jianying-otio` writes a 剪映专业版 OTIO (.otioz) exchange package: content.otio with the',
  'protocol\'s metadata.jianying extensions plus every referenced media file under media/. Timing,',
  'speed, volume, audio fades/volume keyframes, transforms, crops and text travel; transitions,',
  'text animations, effects/filters and 剪映 resource-dependent edits are reported in warnings',
  'instead of guessed.',
  '',
  '卡点: `beats --src assets/music.mp3 --clip <id> --json` decodes the sound (a hidden window has the',
  'decoder) and answers tempo, a beat grid with strength, downbeats every fourth beat, and the raw',
  'onsets. With `--clip` the grid is timeline seconds, mapped through the clip window and its speed;',
  'without it they are source seconds. `auto_edit` then fills a video track from that grid: one',
  'clip per accepted cut point, sources taken in turn, points closer than minClipDuration dropped,',
  'gaps past maxClipDuration capped, and each clip placed at its own beat (a capped gap leaves a',
  'short hole — `remove_gaps` closes it). `mode` is beats / downbeats / segments, and `beatsPerCut`',
  'spaces segments. The op takes the beat data, so a batch never decodes twice.',
  '',
  'A transition belongs to the incoming clip (`transition: { kind, duration }`) and needs a clip',
  'starting exactly where it does. It is centred on the timeline: crossfade blends the two pictures,',
  'wipe-left reveals it from the left, slide-left pushes it in from the right, zoom settles it from',
  '85% while fading, and dip-black / dip-white pass through that colour. The side outside its own',
  'window holds its edge frame, so the picture never jumps.',
  '',
  '`set_mask` masks a clip\'s picture with a rectangle, ellipse or polygon. Bounds are fractions of',
  'the **composition**, so the mask does not travel with the clip\'s transform or keyframes;',
  '`feather` softens the edge (px), `expansion` grows or shrinks it (px), `combine` chooses how it',
  'joins the previous mask (`add`, `subtract` or `intersect`; legacy `inverted: true` means',
  'subtract), and `opacity` makes the reveal partial. A polygon\'s `points` are 0..1 inside its own',
  'bounds. One mask per clip in this version — setting it again replaces it; `clear_mask` removes it.',
  'Add `keyframes: [{ time, x, y, width, height, opacity?, easing? }]` to animate the box — a face',
  'track, a growing spotlight, a reveal that follows a pan. Times are clip-local and interpolation',
  'holds at both ends; `easing` is the segment arriving at that keyframe. `keyframes: []` clears the',
  'animation and keeps the last static box.',
  '',
  '`set_effect` carries regional blur too: `regions: [{ x, y, w, h, mode: "blur"|"mosaic", strength }]`',
  'in composition fractions — a watermark, a logo, a face. The region is sampled from the clip after',
  'its grade and before its mask; `strength` is the blur radius or the mosaic cell size in pixels.',
  '`clearRegions: true` removes them and leaves the grade alone.',
  '',
  '`set_effect` also takes a chroma key: `key: { color, similarity?, softness?, spill? }` cuts the',
  'screen colour to transparent so the tracks below show through. `color` is the screen colour',
  '(hex, e.g. "#00c040"); `similarity` (0..1, default 0.25) is how close in chroma counts as screen;',
  '`softness` (0..1, default 0.1) is the edge fade; `spill` (0..1, default 0.5) pulls the screen tint',
  'out of the kept pixels. Fields left out keep what the clip already has (or the defaults). For',
  'generated material, prompt for a pure solid #00ff00 background with no gradient or cast shadow.',
  '`clearKey: true` removes the key and leaves the rest of the look alone. `set_transform` takes',
  '`flipX: true` to mirror the picture horizontally (a keyframed flip switches halfway through).',
  '',
  '`set_effect` also takes an outline: `outline: { color?, width? }` draws a stroke behind the',
  'clip’s visible silhouette — `width` in composition pixels (0..200, default 4), `color` a hex',
  'value (default "#ffffff"). After a key, it wraps the remaining subject, which is what makes a',
  'chat sticker read on any background. Fields left out keep the clip’s current outline;',
  '`clearOutline: true` removes it without touching the grade, key or regions.',
  '',
  'Operations (a batch of 1–50):',
  '  { "op": "add_track",   "kind": "video" | "audio" | "caption" | "text" | "graphics", "index"?: 1, "language"?: "zh-CN", "style"?: { "fontSize": 46 } }',
  '  { "op": "add_clip",    "src": "assets/a.mp4", "duration": 4.2, "in": 0, "start": 0, "trackId": "video-1", "volume": 0.8 }',
  '  { "op": "move_clip",   "id": "clip-1", "start": 4.5 }',
  '  { "op": "trim_clip",   "id": "clip-1", "head": 1.2, "tail": 0.8 }',
  '  { "op": "trim_clip",   "id": "clip-1", "in": 2.0, "duration": 3.5 }',
  '  { "op": "split_clip",  "id": "clip-1", "at": 6.0 }',
  '  { "op": "cut_at",      "times": [2.5, 5, 7.5] }',
  '  { "op": "auto_edit",   "trackId": "video-1", "mode": "beats", "sources": ["assets/a.mp4", "assets/b.mp4"],',
  '      "beats": [{ "time": 0.5, "strength": 1 }, { "time": 1, "strength": 1 }], "downbeats": [0.5],',
  '      "minClipDuration": 0.3, "maxClipDuration": 10, "beatsPerCut": 4, "inPoint": "walk" }',
  '  { "op": "auto_edit",   "trackId": "video-1", "mode": "downbeats", "sources": [{ "src": "assets/a.mp4", "duration": 8 }],',
  '      "downbeats": [0, 2, 4, 6] }',
  '  { "op": "remove_clip", "id": "clip-1" }',
  '  { "op": "add_overlay", "overlay": { "kind": "caption", "text": "你好", "start": 0, "duration": 2, "preset": "subtitle", "trackId": "caption-1" } }',
  '  { "op": "add_overlay", "overlay": { "template": "impact", "text": "第 1 集", "start": 0, "duration": 3 } }',
  '  { "op": "add_overlay", "overlay": { "kind": "media", "src": "assets/face.mp4", "start": 1, "duration": 4, "box": { "x": 0.7, "y": 0.06, "w": 0.26, "h": 0.26 } } }',
  '  { "op": "add_overlay", "overlay": { "kind": "motion", "componentId": "builtin/kinetic-title", "params": { "headline": "CYBER PULSE", "subline": "第 1 集", "duration": 1.2 }, "start": 0, "duration": 2.4, "trackId": "graphics-1", "animation": { "preset": "fade", "inDuration": 0.3, "outDuration": 0.4 } } }',
  '  { "op": "add_overlay", "overlay": { "kind": "shape", "shape": "arrow", "start": 1, "duration": 2, "box": { "x": 0.2, "y": 0.5, "w": 0.3, "h": 0.08 }, "stroke": { "width": 8, "color": "#ff3b30" }, "rotate": -15 } }',
  '  { "op": "add_overlay", "overlay": { "kind": "shape", "shape": "ellipse", "start": 1, "duration": 2, "box": { "x": 0.3, "y": 0.3, "w": 0.4, "h": 0.4 }, "fill": "#ffe066", "stroke": { "width": 4, "color": "#111111" }, "opacity": 0.9 } }',
  '  { "op": "add_subtitles", "path": "assets/voice.srt", "trackId": "subtitle-1" }',
  '  { "op": "add_subtitles", "path": "assets/a.srt", "sourceClipId": "clip-1", "trackId": "subtitle-1" }',
  '  { "op": "add_subtitles", "srt": "1\\n00:00:01,000 --> 00:00:03,000\\n你好\\n" }',
  '  { "op": "add_subtitles", "cues": [{ "start": 1, "end": 3, "text": "你好" }], "style": { "fontSize": 54 },',
  '      "box": { "x": 0.08, "y": 0.78, "w": 0.84, "h": 0.16 }, "animation": { "preset": "fade" } }',
  '  { "op": "shift_subtitles", "by": 0.4, "trackId": "subtitle-1" }',
  '  { "op": "clear_subtitles" }',
  '  { "op": "clear_subtitles", "from": 10, "to": 20 }',
  '  { "op": "replace_subtitle_text", "find": "AI", "replace": "人工智能", "wholeWords": true }',
  '  { "op": "dedupe_subtitles", "window": 0.05 }',
  '  { "op": "style_subtitles", "style": { "fontSize": 52, "backgroundColor": "rgba(0,0,0,0.6)" } }',
  '  { "op": "update_overlay", "id": "ov-1", "change": { "text": "改一句", "start": 1 } }',
  '  { "op": "move_overlay", "id": "ov-1", "trackId": "subtitle-2" }',
  '  { "op": "remove_overlay", "id": "ov-1" }',
  '  { "op": "set_audio",   "id": "clip-1", "volume": 0.6, "muted": false }',
  '  { "op": "detach_audio", "id": "clip-1" }',
  '  { "op": "set_fade",    "id": "clip-1", "fadeIn": 0.5, "fadeOut": 0.8 }',
  '  { "op": "set_audio_transition", "id": "clip-2", "kind": "crossfade", "duration": 0.6 }',
  '  { "op": "clear_audio_transition", "id": "clip-2" }',
  '  { "op": "set_track_audio", "trackId": "audio-1", "muted": false, "solo": true }',
  '  { "op": "set_track_audio", "trackId": "audio-1", "volume": 0.8, "fadeIn": 0.5, "fadeOut": 2 }',
  '  { "op": "set_master_fade", "fadeIn": 0.8, "fadeOut": 1.5 }',
  '  { "op": "set_track",   "trackId": "video-1", "locked": false, "hidden": false }',
  '  { "op": "set_track",   "trackId": "caption-2", "language": "en", "style": { "fontSize": 38, "color": "#ffe066" } }',
  '  { "op": "move_track",  "trackId": "video-1", "index": 1 }',
  '  { "op": "remove_track", "trackId": "video-2" }',
  '  { "op": "set_automation", "id": "clip-1", "points": [{ "time": 0, "value": 1 }, { "time": 4.2, "value": 0.35 }] }',
  '  { "op": "apply_ducking", "id": "clip-music", "sourceTrackId": "audio-2", "preset": "moderate" }',
  '  { "op": "cut_on_beats", "id": "clip-music", "mode": "beats" }',
  '  { "op": "clear_ducking", "id": "clip-1" }',
  '  { "op": "set_transform", "id": "clip-1", "scale": 1.1, "x": 0.05, "opacity": 0.9 }',
  '  { "op": "set_blend_mode", "id": "clip-1", "mode": "screen" }',
  '  { "op": "add_clip_take", "id": "clip-1", "src": "assets/take-2.mp4" }',
  '  { "op": "set_clip_take", "id": "clip-1", "src": "assets/take-2.mp4" }',
  '  { "op": "remove_clip_take", "id": "clip-1", "src": "assets/take-2.mp4" }',
  '  { "op": "set_generation", "id": "clip-1", "prompt": "海边日落", "model": "seedream-4.0", "params": { "seed": 42 } }',
  '  { "op": "set_clip_animation", "id": "clip-1", "preset": "fade-in", "inDuration": 0.6 }',
  '  { "op": "set_clip_animation", "id": "clip-1", "preset": "none" }',
  '  { "op": "add_clip_marker", "id": "clip-1", "time": 2.5, "name": "回头", "comment": "这里再收紧一点", "color": "red" }',
  '  { "op": "add_clip_marker", "id": "clip-1", "time": 4, "duration": 1.5, "name": "口播" }',
  '  { "op": "update_clip_marker", "id": "clip-1", "markerId": "cm-1", "name": "最佳镜头", "duration": null }',
  '  { "op": "remove_clip_marker", "id": "clip-1", "markerId": "cm-1" }',
  '  { "op": "set_keyframes", "id": "clip-1", "keyframes": [',
  '      { "time": 0, "transform": { "scale": 1 }, "opacity": 1 },',
  '      { "time": 4, "transform": { "scale": 1.3, "x": 0.2 }, "opacity": 0.6, "easing": "ease-in-out" } ] }',
  '  { "op": "clear_keyframes", "id": "clip-1" }',
  '  { "op": "set_crop",  "id": "clip-1", "x": 0.1, "y": 0, "w": 0.8, "h": 1 }',
  '  { "op": "set_crop",  "id": "clip-1", "clear": true }',
  '  { "op": "set_mask",  "id": "clip-1", "shape": "ellipse", "x": 0.3, "y": 0.2, "width": 0.4, "height": 0.6, "feather": 24 }',
  '  { "op": "set_mask",  "id": "clip-1", "shape": "polygon", "points": [{ "x": 0.5, "y": 0 }, { "x": 1, "y": 1 }, { "x": 0, "y": 1 }], "combine": "subtract" }',
  '  { "op": "set_mask",  "id": "clip-1", "shape": "ellipse", "keyframes": [',
  '      { "time": 0, "x": 0.3, "y": 0.2, "width": 0.3, "height": 0.35 },',
  '      { "time": 2, "x": 0.45, "y": 0.3, "width": 0.3, "height": 0.35, "easing": "ease-in-out" } ] }',
  '  { "op": "clear_mask", "id": "clip-1" }',
  '  { "op": "set_overlay_frame", "id": "ov-1", "width": 6, "color": "#ffffff", "radius": 0.08 }',
  '  { "op": "set_overlay_frame", "id": "ov-1", "clear": true }',
  '  { "op": "freeze_frame", "id": "clip-1", "at": 2, "duration": 3 }',
  '  { "op": "set_effect",  "id": "clip-1", "preset": "cinema", "brightness": 1.05 }',
  '  { "op": "set_effect",  "id": "clip-1", "regions": [{ "x": 0.68, "y": 0.04, "w": 0.28, "h": 0.1, "mode": "blur", "strength": 18 }] }',
  '  { "op": "set_effect",  "id": "clip-1", "clearRegions": true }',
  '  { "op": "set_effect",  "id": "clip-1", "key": { "color": "#00c040", "similarity": 0.25, "softness": 0.1, "spill": 0.5 } }',
  '  { "op": "set_effect",  "id": "clip-1", "key": { "color": "#00c040", "softness": 0.15 } }',
  '  { "op": "set_effect",  "id": "clip-1", "clearKey": true }',
  '  { "op": "set_effect",  "id": "clip-1", "outline": { "color": "#ffffff", "width": 8 } }',
  '  { "op": "set_effect",  "id": "clip-1", "outline": { "width": 12 } }',
  '  { "op": "set_effect",  "id": "clip-1", "clearOutline": true }',
  '  { "op": "set_transform", "id": "clip-1", "flipX": true }',
  '  { "op": "set_speed",   "id": "clip-1", "speed": 2 }',
  '  { "op": "set_effect",  "id": "clip-1", "clear": true }',
  '  { "op": "set_audio_effect", "id": "clip-1", "highpass": 120, "bass": 2, "compress": true }',
  '  { "op": "set_audio_effect", "id": "clip-1", "lowpass": 8000, "threshold": -18, "ratio": 6 }',
  '  { "op": "set_audio_effect", "id": "clip-1", "normalize": true, "denoise": true }',
  '  { "op": "set_audio_effect", "id": "clip-1", "clear": true }',
  '  { "op": "duplicate_clip", "id": "clip-1" }',
  '  { "op": "ripple_delete", "id": "clip-1" }',
  '  { "op": "close_gap", "id": "clip-1" }',
  '  { "op": "remove_gaps", "trackId": "video-1" }',
  '  { "op": "set_transition", "id": "clip-2", "kind": "crossfade", "duration": 0.6 }',
  '  { "op": "clear_transition", "id": "clip-2" }',
  '  { "op": "rename",      "name": "预告片" }',
  '  { "op": "add_marker",  "time": 12.5, "name": "第二章" }',
  '  { "op": "rename_marker", "markerId": "marker-1", "name": "尾声" }',
  '  { "op": "remove_marker", "markerId": "marker-1" }',
  '  { "op": "set_settings", "width": 1080, "height": 1920, "frameRate": 30 }',
  '',
  'A batch is one edit: it applies whole or not at all. A panel showing this timeline takes the new',
  'revision as one undo step; one that still owes a write of its own asks before reloading.',
].join('\n')

interface CreatedIds {
  tracks: string[]
  clips: string[]
  overlays: string[]
  markers: string[]
  masks: string[]
  clipMarkers: string[]
}

function emptyCreatedIds(): CreatedIds {
  return { tracks: [], clips: [], overlays: [], markers: [], masks: [], clipMarkers: [] }
}

/** Every addressable id in a document, grouped the way batches create them. */
function documentIdSets(doc: EditDocument): Record<keyof CreatedIds, Set<string>> {
  const sets: Record<keyof CreatedIds, Set<string>> = {
    tracks: new Set(),
    clips: new Set(),
    overlays: new Set(),
    markers: new Set((doc.markers ?? []).map((marker) => marker.id)),
    masks: new Set((doc.masks ?? []).map((mask) => mask.id)),
    clipMarkers: new Set(),
  }
  for (const track of doc.tracks) {
    sets.tracks.add(track.id)
    for (const clip of track.clips) {
      sets.clips.add(clip.id)
      for (const marker of clip.markers ?? []) sets.clipMarkers.add(marker.id)
    }
    for (const item of track.items) sets.overlays.add(item.id)
  }
  return sets
}

function createdIdsBetween(before: EditDocument, after: EditDocument): CreatedIds {
  const previous = documentIdSets(before)
  const current = documentIdSets(after)
  const created = emptyCreatedIds()
  for (const key of Object.keys(created) as Array<keyof CreatedIds>) {
    created[key] = [...current[key]].filter((id) => !previous[key].has(id))
  }
  return created
}

function hasCreatedIds(created: CreatedIds): boolean {
  return Object.values(created).some((ids) => ids.length > 0)
}

function formatCreatedIds(created: CreatedIds): string {
  return Object.entries(created)
    .filter(([, ids]) => ids.length > 0)
    .map(([group, ids]) => `${group}: ${ids.join(', ')}`)
    .join('; ')
}

/**
 * Every verb this tool answers. Checked before a timeline is resolved, so a typo is named rather than
 * read as a timeline handle (and a conversation with no cuts still gets a useful answer).
 */
const VERBS = new Set([
  'list',
  'create',
  'state',
  'fonts',
  'templates',
  'probe',
  'beats',
  'loudness',
  'snapshot',
  'analyze',
  'export',
  'bake',
  'subtitles',
  'fcpxml',
  'jianying',
  'jianying-otio',
  'apply',
  'check',
  'component',
  'vocabulary',
  'storyboard',
  'preview',
  'poster',
  'help',
])

function tokenize(command: string | string[]): string[] {
  if (Array.isArray(command)) return command
  const trimmed = command.trim()
  // A provider may serialise an argv array as JSON text; treat it as the array it was.
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (Array.isArray(parsed) && parsed.every((part) => typeof part === 'string')) return parsed
    } catch {
      // Not JSON — an ordinary command line that happens to start with a bracket.
    }
  }
  const tokens = command.match(/@?"[^"]*"|@?'[^']*'|\S+/g) ?? []
  return tokens.map((token) => {
    const prefix = token.startsWith('@') ? '@' : ''
    const body = token.slice(prefix.length)
    if (
      (body.startsWith('"') && body.endsWith('"')) ||
      (body.startsWith("'") && body.endsWith("'"))
    ) {
      return prefix + body.slice(1, -1)
    }
    return token
  })
}

function parse(tokens: string[]): { verb: string; flags: Map<string, string> } {
  const [verb = 'help', ...rest] = tokens
  const flags = new Map<string, string>()
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index]
    if (!token?.startsWith('--')) continue
    const value = rest[index + 1]
    // A flag with no value is still a flag: `--json` is the whole statement, and dropping it here
    // would make the caller's choice disappear without a word.
    if (value === undefined || value.startsWith('--')) {
      flags.set(token.slice(2), '')
      continue
    }
    flags.set(token.slice(2), value)
    index += 1
  }
  return { verb: verb.toLowerCase(), flags }
}

/** A source path as a file this host can open: absolute stays absolute, relative joins the root. */
const sourcePath = (src: string, root: string) => (isAbsolute(src) ? src : resolve(root, src))

/**
 * Resolve a media path named inside a timeline op.
 *
 * A relative path counts from the **timeline bundle** (`<workspace>/timelines/<slug>/`), which is
 * how the source itself reads it. A file that only exists in the conversation's folder (an output
 * that has not been moved into the bundle yet) is still found, so older callers keep working;
 * when neither exists the bundle path is kept, matching the documented base.
 */
function resolveTimelineMedia(
  raw: string,
  roots: ContentFolders,
  bundleDir: string,
): ResolvedFilePath {
  const value = raw.trim()
  if (!value) return { ok: false, error: 'A path is needed.' }
  if (isAbsolute(value)) return resolveFilePath(value, roots)
  const inBundle = resolve(bundleDir, value)
  if (!isInside(bundleDir, inBundle)) {
    return resolveFilePath(value, roots)
  }
  if (existsSync(inBundle)) return { ok: true, path: inBundle }
  const legacy = resolveFilePath(value, roots)
  if (legacy.ok && existsSync(legacy.path)) return legacy
  return { ok: true, path: inBundle }
}

/**
 * A media overlay stores its source as an absolute path, like a clip does. A relative one is
 * resolved once, when the overlay is written; the timeline is workspace-level and read by any
 * conversation, so the file must not depend on who opens it.
 */
function absoluteOverlaySource<T>(overlay: T, roots: ContentFolders, bundleDir: string): T {
  const record = overlay as Record<string, unknown>
  if (record.kind !== 'media' || typeof record.src !== 'string') return overlay
  const resolved = resolveTimelineMedia(record.src, roots, bundleDir)
  if (!resolved.ok) throw new Error(resolved.error)
  return { ...record, src: resolved.path } as T
}

function cutsOf(workspaceRoot: string): string[] {
  const dir = getWorkspaceTimelinesPath(workspaceRoot)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, SOURCE_FILENAME)))
    .map((entry) => join(dir, entry.name, SOURCE_FILENAME))
    .sort((a, b) => basename(dirname(a)).localeCompare(basename(dirname(b))))
}

const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path
const isBundleSourcePath = (path: string): boolean => /(^|[\\/])index\.tlml\.html$/i.test(path)
const cutNameOf = (path: string) => basename(dirname(path))

/** A name a file can carry on every platform; a timeline is addressed by its path. */
const safeName = (value: string) => value.replace(/[\\/:*?"<>|]/g, '_').trim() || 'timeline'

/** One export job, in the words the agent will repeat to the person. */
function describeExport(job: TimelineExportJob): string {
  const elapsed = ((job.completedAt ?? Date.now()) - job.startedAt) / 1000
  const what = job.audioOnly ? `sound only, ${job.container === 'mp3' ? 'mp3' : 'm4a'}` : job.container
  if (job.status === 'queued') {
    return `${job.id}: queued (waiting for the render ahead) → ${job.outPath} (${what})`
  }
  if (job.status === 'running') {
    const percent = job.progress !== undefined ? `${Math.round(job.progress * 100)}%, ` : ''
    return `${job.id}: still rendering (${percent}${elapsed.toFixed(0)}s) → ${job.outPath} (${what})`
  }
  if (job.status === 'failed') {
    return `${job.id}: failed — ${job.message ?? 'no reason given'} (the timeline itself is untouched)`
  }
  if (job.status === 'cancelled') {
    return `${job.id}: cancelled — no file was kept (the timeline itself is untouched)`
  }
  const timeline = job.duration ? `, ${job.duration.toFixed(1)}s of timeline` : ''
  const loud =
    job.loudness !== undefined
      ? `, loudness target ${job.loudness.target} LUFS → actual ${
          job.loudness.integratedLufs === null ? '—' : `${job.loudness.integratedLufs.toFixed(1)} LUFS`
        }`
      : ''
  return `${job.id}: completed in ${elapsed.toFixed(1)}s → ${job.outPath} (${what}${timeline}${loud})`
}


const canonicalTimelineTarget = (path: string): string => {
  try {
    if (existsSync(path) && statSync(path).isDirectory() && existsSync(join(path, SOURCE_FILENAME))) {
      return join(path, SOURCE_FILENAME)
    }
  } catch {
    /* not a directory — leave the path as given */
  }
  return path
}

/** Which timeline a command names: `--timeline <id|path>`; `--file` stays as a legacy alias. */
const timelineArgFlag = (flags: Map<string, string>): string | undefined =>
  flags.get('timeline') ?? flags.get('file')

/**
 * Resolve a timeline named with `--timeline`: a timeline id (the folder name `list` prints), a
 * directory holding `index.tlml.html`, or a path (absolute, session-relative, workspace-relative).
 */
function resolveTimelineArg(raw: string, roots: ContentFolders, cutsDir: string): ResolvedFilePath {
  const value = raw.trim()
  if (!value) return { ok: false, error: 'A timeline id or path is needed.' }
  if (!/[\\/]/.test(value)) {
    const byId = join(cutsDir, value, SOURCE_FILENAME)
    if (existsSync(byId)) return { ok: true, path: byId }
  }
  const resolved = resolveFilePath(raw, roots)
  if (resolved.ok && existsSync(resolved.path)) return resolved
  if (!isAbsolute(value) && roots.workspaceRoot) {
    const fromWorkspace = resolveFilePath(resolve(roots.workspaceRoot, value), roots)
    if (fromWorkspace.ok && existsSync(fromWorkspace.path)) return fromWorkspace
  }
  return resolved
}

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)

/**
 * Find a shared timeline runtime (`timeline-runtime.js` / `timeline-three.js`).
 *
 * A source/bun run resolves the sibling file beside this module; a bundled Electron or server
 * build has no `import.meta.url` path into the monorepo, so it also checks the staged
 * `<resources>/timeline/` copy (see `electron-build-main.ts` / `build-server-dist.ts`), the
 * bundled-assets root and the working tree layouts.
 */
function sharedTimelineRuntimePath(filename: string): string | null {
  const candidates: string[] = []
  try {
    candidates.push(fileURLToPath(new URL(`../../../shared/src/timeline/runtime/${filename}`, import.meta.url)))
  } catch {
    /* CJS bundle: import.meta.url is unavailable */
  }
  const bundled = getBundledAssetsDir('timeline')
  if (bundled) candidates.push(join(bundled, filename))
  const envRoot = process.env.CRAFT_BUNDLED_ASSETS_ROOT?.trim()
  if (envRoot) {
    candidates.push(join(envRoot, 'packages', 'shared', 'src', 'timeline', 'runtime', filename))
    candidates.push(join(envRoot, 'resources', 'timeline', filename))
  }
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath
  if (resourcesPath) {
    candidates.push(join(resourcesPath, 'app.asar', 'dist', 'resources', 'timeline', filename))
    candidates.push(join(resourcesPath, 'app', 'dist', 'resources', 'timeline', filename))
  }
  candidates.push(join(process.cwd(), 'packages', 'shared', 'src', 'timeline', 'runtime', filename))
  candidates.push(join(process.cwd(), 'apps', 'electron', 'resources', 'timeline', filename))
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

/**
 * The browser-facing base URL of this hub's HTTP Web UI, when one is configured.
 *
 * A hub already serves the WebUI, `/api/html/<folder>/…` and `/api/media?path=…` on its own origin;
 * `preview` prefers that origin over a `file://` link so `fetch`/`decodeAudioData` and video seeking
 * behave the same way they do in the WebUI. Locally (no hub address) the caller still gets a file URL.
 */
function hubHttpBase(): string | null {
  return (
    timelinePreviewOrigin() ??
    previewHttpBaseFromUrl(process.env.CRAFT_WEBUI_WS_URL ?? process.env.CRAFT_WEBUI_URL ?? '')
  )
}

/**
 * Resolve a component-relative asset value against the component folder.
 *
 * External URLs and absolute paths are left alone (they are not files this check owns); a `..`
 * segment is reported as outside, because the worker's `resolveAsset` refuses to climb out too.
 */
function motionAssetTarget(componentDir: string, value: string): { path?: string; outside?: boolean } {
  const clean = value.trim().replace(/\\/g, '/')
  if (!clean) return {}
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.startsWith('/')) return {}
  const parts = clean.split('/')
  if (parts.some((part) => part === '..')) return { outside: true }
  return { path: join(componentDir, ...parts) }
}

/** Static hints for APIs that undermine deterministic motion components. */
const MOTION_CODE_CHECKS: Array<{ pattern: RegExp; code: string; message: string; hint: string }> = [
  {
    pattern: /\bDate\.now\s*\(|\bnew\s+Date\s*\(/,
    code: 'motion-wall-clock',
    message: 'component.js reads the wall clock (Date.now / new Date).',
    hint: 'Drive the picture from renderFrame(time) only; the host stubs clocks so preview and export agree.',
  },
  {
    pattern: /\bperformance\.now\s*\(/,
    code: 'motion-performance-clock',
    message: 'component.js reads performance.now().',
    hint: 'Use the time argument of renderFrame(time); the host replaces performance.now for determinism.',
  },
  {
    pattern: /\brequestAnimationFrame\s*\(/,
    code: 'motion-free-raf',
    message: 'component.js calls requestAnimationFrame().',
    hint: 'Workers have no free rAF; draw a frame per renderFrame(time) so seeking and export stay exact.',
  },
  {
    pattern: /\bsetInterval\s*\(/,
    code: 'motion-timer',
    message: 'component.js uses setInterval().',
    hint: 'Timers keep running between frames and break determinism; compute motion from renderFrame(time).',
  },
  {
    pattern: /\bMath\.random\s*\(/,
    code: 'motion-unseeded-random',
    message: 'component.js uses Math.random(); the host seeds it per overlay, but an explicit seeded PRNG is clearer.',
    hint: 'Derive random values once in mount() from host.seed (e.g. mulberry32) so layout survives seek and re-render.',
  },
  {
    pattern: /system-ui|Segoe UI|Microsoft YaHei|PingFang|sans-serif|monospace/i,
    code: 'motion-system-font',
    message: 'component.js names a system/generic font instead of the project font.',
    hint: 'Draw text with `host.fontFamily` (loaded from component.json fontFamily / timelines/fonts/<id>.ttf); system fonts are not allowed.',
  },
]

/** Turn absolute sources under the bundle folder back into relative paths for the printed source. */
function relativeSourceForPrint(doc: EditDocument, dir: string): EditDocument {
  const rel = (src: string): string => {
    if (!isAbsolute(src)) return src
    const target = resolve(src)
    const root = resolve(dir)
    if (target === root || !target.startsWith(root + sep)) return src
    return relative(root, target).split(sep).join('/')
  }
  return {
    ...doc,
    tracks: doc.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => ({ ...clip, src: rel(clip.src) })),
      items: track.items.map((item) => (item.kind === 'media' && item.src ? { ...item, src: rel(item.src) } : item)),
    })),
  }
}

/** Write a timeline bundle: the source (the one file both writers edit). */
function writeTimelineFile(path: string, doc: EditDocument): void {
  const dir = dirname(path)
  writeFileSync(path, printTimelineSource(relativeSourceForPrint(doc, dir)))
}

function readCut(path: string): EditDocument {
  if (!isBundleSourcePath(path)) {
    throw new Error(`${path} is not a timeline source — a timeline is a folder with ${SOURCE_FILENAME} inside.`)
  }
  return readBundleDoc(path)
}

/**
 * Whether the file on disk has moved on from what this call read.
 *
 * A hand edit of the source (Read/Edit/Write) cannot bump `<timeline revision>`, so comparing the
 * revision alone would let an `apply` overwrite that edit while claiming the same base. Comparing
 * the compiled content catches it.
 */
function cutChanged(base: EditDocument, latest: EditDocument): boolean {
  return latest.revision !== base.revision || printTimelineSource(latest) !== printTimelineSource(base)
}

// ── Source diff: what an `apply` actually changed ────────────────────────────

/** One line of a unified diff: ` ` context, `-` removed, `+` added. */
type SourceLineOp = { kind: ' ' | '-' | '+'; text: string }

/**
 * Rows of the tlml source to compare, with the `<timeline … revision="N">` bump masked.
 *
 * Every write bumps `revision`, so comparing the raw text would report the `<timeline>` line as
 * changed whatever the batch did. The receipt states the new revision on its own line; the diff
 * is about everything else.
 */
function comparableSourceLines(text: string): string[] {
  return text.split('\n').map((line) => line.replace(/(<timeline\b[^>]*?)\s+revision="\d+"/, '$1'))
}

function lcsLineOps(before: string[], after: string[]): SourceLineOp[] {
  const n = before.length
  const m = after.length
  const width = m + 1
  const lcs = new Int32Array((n + 1) * width)
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lcs[i * width + j] =
        before[i] === after[j]
          ? lcs[(i + 1) * width + j + 1]! + 1
          : Math.max(lcs[(i + 1) * width + j]!, lcs[i * width + j + 1]!)
    }
  }
  const ops: SourceLineOp[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      ops.push({ kind: ' ', text: before[i]! })
      i += 1
      j += 1
    } else if (lcs[(i + 1) * width + j]! >= lcs[i * width + j + 1]!) {
      ops.push({ kind: '-', text: before[i]! })
      i += 1
    } else {
      ops.push({ kind: '+', text: after[j]! })
      j += 1
    }
  }
  while (i < n) {
    ops.push({ kind: '-', text: before[i]! })
    i += 1
  }
  while (j < m) {
    ops.push({ kind: '+', text: after[j]! })
    j += 1
  }
  return ops
}

/** For a source too large for the LCS table: one hunk replacing the differing middle (still exact). */
function coarseLineOps(before: string[], after: string[]): SourceLineOp[] {
  let prefix = 0
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1
  let suffix = 0
  while (
    suffix < before.length - prefix &&
    suffix < after.length - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) {
    suffix += 1
  }
  const ops: SourceLineOp[] = []
  for (let i = 0; i < prefix; i += 1) ops.push({ kind: ' ', text: before[i]! })
  for (let i = prefix; i < before.length - suffix; i += 1) ops.push({ kind: '-', text: before[i]! })
  for (let i = prefix; i < after.length - suffix; i += 1) ops.push({ kind: '+', text: after[i]! })
  for (let i = before.length - suffix; i < before.length; i += 1) ops.push({ kind: ' ', text: before[i]! })
  return ops
}

/**
 * Unified line diff of the printed tlml source, `before` → `after`.
 *
 * `''` means the batch changed nothing that is printed (the revision attribute is ignored): the
 * caller reports a no-op instead of writing a revision nobody needs.
 */
function timelineSourceDiff(beforeText: string, afterText: string, context = 2): string {
  const before = comparableSourceLines(beforeText)
  const after = comparableSourceLines(afterText)
  if (before.length === after.length && before.every((line, index) => line === after[index])) return ''
  const ops =
    before.length * after.length > 4_000_000 ? coarseLineOps(before, after) : lcsLineOps(before, after)

  // Where each op lands in the before/after files (1-based), for the @@ headers.
  const oldAt: number[] = []
  const newAt: number[] = []
  let oldLine = 1
  let newLine = 1
  for (const op of ops) {
    oldAt.push(oldLine)
    newAt.push(newLine)
    if (op.kind !== '+') oldLine += 1
    if (op.kind !== '-') newLine += 1
  }

  const changed: number[] = []
  ops.forEach((op, index) => {
    if (op.kind !== ' ') changed.push(index)
  })

  const hunks: string[] = []
  let cursor = 0
  while (cursor < changed.length) {
    const first = changed[cursor]!
    let last = first
    cursor += 1
    // Changed runs whose context windows touch become one hunk.
    while (cursor < changed.length && changed[cursor]! - last <= context * 2 + 1) {
      last = changed[cursor]!
      cursor += 1
    }
    const start = Math.max(0, first - context)
    const end = Math.min(ops.length - 1, last + context)
    const slice = ops.slice(start, end + 1)
    const oldCount = slice.filter((op) => op.kind !== '+').length
    const newCount = slice.filter((op) => op.kind !== '-').length
    const oldStart = oldCount === 0 ? Math.max(0, oldAt[start]! - 1) : oldAt[start]!
    const newStart = newCount === 0 ? Math.max(0, newAt[start]! - 1) : newAt[start]!
    hunks.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`)
    for (const op of slice) hunks.push(`${op.kind}${op.text}`)
  }
  return hunks.join('\n')
}

function summarize(path: string, doc: EditDocument): string {
  const fps = doc.settings.frameRate
  const masterFade = doc.settings.masterFade
    ? ` · master fade ${doc.settings.masterFade.fadeIn.toFixed(2)}/${doc.settings.masterFade.fadeOut.toFixed(2)}s`
    : ''
  const lines = [
    `${cutNameOf(path)} — ${doc.name} (rev ${doc.revision})`,
    `${doc.settings.width}×${doc.settings.height} @ ${doc.settings.frameRate}fps · ${durationOf(doc).toFixed(2)}s (${Math.round(durationOf(doc) * doc.settings.frameRate)}f) · ${clipsOf(doc).length} clip(s)${masterFade}`,
  ]
  for (const track of doc.tracks) {
    const trackSound = `${track.volume !== undefined ? ` · vol ${Math.round(track.volume * 100)}%` : ''}${
      track.fade ? ` · fade ${track.fade.fadeIn.toFixed(2)}/${track.fade.fadeOut.toFixed(2)}s` : ''
    }`
    const flags = `${track.muted ? ' · muted' : ''}${track.solo ? ' · solo' : ''}${trackSound}${track.locked ? ' · locked' : ''}${track.hidden ? ' · hidden' : ''}`
    lines.push(`  ${track.id} (${track.kind})${flags}`)
    for (const clip of track.clips) {
      const audio = clip.muted
        ? ' · muted'
        : clip.volume !== undefined
          ? ` · vol ${Math.round(clip.volume * 100)}%`
          : ''
      const fade = clip.fade
        ? ` · fade ${clip.fade.fadeIn.toFixed(2)}/${clip.fade.fadeOut.toFixed(2)}s`
        : ''
      const automation = clip.automation?.length ? ` · ${clip.automation.length} keyframes` : ''
      const ducking = clip.ducking ? ' · duck' : ''
      const placement = clip.keyframes?.length
        ? ` · ${clip.keyframes.length} placement keyframes (${clip.keyframes
            .slice(0, 8)
            .map((keyframe) => `f${Math.round(keyframe.time * fps)}`)
            .join(',')}${clip.keyframes.length > 8 ? ',…' : ''})`
        : clip.transform || clip.opacity !== undefined
          ? ' · transform'
          : ''
      const crop = clip.crop ? ' · crop' : ''
      const freeze = clip.freeze ? ' · freeze' : ''
      const grade = clip.effect
        ? ` · effect${clip.effect.regions?.length ? ` +${clip.effect.regions.length} region(s)` : ''}${clip.effect.key ? ' +key' : ''}${clip.effect.outline ? ' +outline' : ''}`
        : ''
      const tone = clip.audioEffect
        ? ` · tone${clip.audioEffect.normalize ? ' +norm' : ''}${clip.audioEffect.denoise ? ' +denoise' : ''}`
        : ''
      const rate = clipSpeed(clip) !== 1 ? ` · ${clipSpeed(clip)}x` : ''
      const transition = clip.transition
        ? ` · transition ${Math.round(clip.transition.duration * fps)}f`
        : ''
      const audioTransition = clip.audioTransition
        ? ` · audio-transition ${clip.audioTransition.kind} ${Math.round(clip.audioTransition.duration * fps)}f`
        : ''
      const blend = clip.blendMode ? ` · blend ${clip.blendMode}` : ''
      const takes = clip.takes?.length ? ` · ${clip.takes.length + 1} takes` : ''
      const generation = clip.generation
        ? ` · generated${clip.generation.model ? ` by ${clip.generation.model}` : ''}`
        : ''
      const clipMarks = clip.markers?.length ? ` · ${clip.markers.length} marker(s)` : ''
      lines.push(
        `    ${clip.id}  ${clip.src}  start ${clip.start.toFixed(2)}s (f${Math.round(clip.start * fps)}) · in ${clip.in.toFixed(2)}s · ${clip.duration.toFixed(2)}s (${Math.round(clip.duration * fps)}f)${audio}${fade}${automation}${ducking}${placement}${crop}${freeze}${grade}${tone}${rate}${transition}${audioTransition}${blend}${takes}${generation}${clipMarks}`,
      )
      for (const marker of clipMarkersOf(clip)) {
        lines.push(
          `      marker ${marker.id}  source ${marker.time.toFixed(2)}s${marker.duration !== undefined ? ` for ${marker.duration.toFixed(2)}s` : ''}${marker.color ? ` · ${marker.color}` : ''}${marker.name ? `  ${marker.name}` : ''}${marker.comment ? ` — ${marker.comment}` : ''}`,
        )
      }
    }
  }
  if (clipsOf(doc).length === 0) lines.push('  (empty — add media in the panel, or with add_clip)')
  for (const track of itemTracksOf(doc)) {
    for (const overlay of track.items) {
      const label =
        overlay.kind === 'media'
          ? overlay.src
          : overlay.kind === 'motion'
            ? `${overlay.componentId ?? ''}${overlay.params && Object.keys(overlay.params).length > 0 ? ` ${JSON.stringify(overlay.params)}` : ''}`
            : JSON.stringify(overlay.text ?? '')
      const level = resolveOverlayVolume(overlay)
      const audio = overlay.kind === 'media' ? (level > 0 ? ` · vol ${Math.round(level * 100)}%` : ' · silent') : ''
      const animation = overlay.animation ? ` · ${overlay.animation.preset}` : ''
      const frame = overlay.frame ? ` · frame ${overlay.frame.width}px` : ''
      const blend = overlay.blendMode ? ` · blend ${overlay.blendMode}` : ''
      lines.push(
        `  ${overlay.id} (${overlay.kind}${overlay.preset ? `/${overlay.preset}` : ''}) @ ${track.id}  start ${overlay.start.toFixed(2)}s (f${Math.round(overlay.start * fps)}) · ${overlay.duration.toFixed(2)}s (${Math.round(overlay.duration * fps)}f)${audio}${animation}${frame}${blend}  ${label}`,
      )
    }
  }
  for (const marker of markersOf(doc)) {
    lines.push(
      `  ${marker.id} (marker)  ${marker.time.toFixed(2)}s (f${Math.round(marker.time * fps)})${marker.name ? `  ${marker.name}` : ''}`,
    )
  }
  for (const mask of masksOf(doc)) {
    const animated = mask.keyframes?.length
      ? ` · ${mask.keyframes.length} keyframes (f${Math.round(mask.keyframes[0]!.time * fps)}–f${Math.round(mask.keyframes[mask.keyframes.length - 1]!.time * fps)})`
      : ''
    lines.push(
      `  ${mask.id} (mask/${mask.shape})  clip ${mask.clipId} · x ${mask.x.toFixed(2)} y ${mask.y.toFixed(2)} w ${mask.width.toFixed(2)} h ${mask.height.toFixed(2)} · feather ${mask.feather}px · expand ${mask.expansion}px${(mask.combine ?? (mask.inverted ? 'subtract' : 'add')) !== 'add' ? ` · ${mask.combine ?? 'subtract'}` : ''}${mask.opacity < 1 ? ` · opacity ${Math.round(mask.opacity * 100)}%` : ''}${animated}`,
    )
  }
  return lines.join('\n')
}

/**
 * One overlay, cleaned up and given an id nothing else in this timeline uses. Shared by
 * `add_overlay` and `add_subtitles`, so a cue and a hand-made box take the same path in.
 */
function appendOverlay(doc: EditDocument, raw: unknown): EditDocument {
  const all = itemsOf(doc)
  const requestedTrack =
    raw && typeof raw === 'object' && typeof (raw as { trackId?: unknown }).trackId === 'string'
      ? String((raw as { trackId: string }).trackId).trim()
      : ''
  const normalized = normalizeOverlay(raw, all.length)
  if (!normalized) {
    throw new Error('an overlay needs text (caption|text), src (media), or componentId (motion)')
  }
  const targetTrack = requestedTrack
    ? doc.tracks.find((track) => track.id === requestedTrack)
    : doc.tracks.find((track) => itemFitsTrack(normalized, track.kind))
  if (targetTrack) {
    const conflict = overlaySlotConflict(doc, targetTrack.id, normalized.start, normalized.duration)
    if (conflict) throw new Error(conflict)
  }
  const used = new Set(all.map((overlay) => overlay.id))
  let overlayId = normalized.id
  let suffix = 2
  while (used.has(overlayId)) {
    overlayId = `ov-${all.length + suffix}`
    suffix += 1
  }
  return addOverlay(doc, {
    ...normalized,
    id: overlayId,
    ...(requestedTrack ? { trackId: requestedTrack } : {}),
  })
}

/** Refuse any font that is not a project font id (proprietary system fonts included). */
function checkTextStyle(style: unknown, where: string): void {
  if (!style || typeof style !== 'object' || Array.isArray(style)) return
  const family = (style as { fontFamily?: unknown }).fontFamily
  if (typeof family !== 'string' || !family.trim()) return
  if (isRestrictedFontFamily(family)) {
    throw new Error(`${where}: ${restrictedFontError(family)}`)
  }
  if (!projectFontIdOf(family)) {
    throw new Error(`${where}: ${projectFontError(family)}`)
  }
}

/** Motion components may name a project font through a `fontFamily` param. */
function checkMotionParams(params: unknown, where: string): void {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return
  checkTextStyle({ fontFamily: (params as { fontFamily?: unknown }).fontFamily }, where)
}

/** Why a new/moved item cannot sit in this lane window, or null when the slot is free. */
function overlaySlotConflict(
  doc: EditDocument,
  trackId: string,
  start: number,
  duration: number,
  excludeIds: ReadonlySet<string> = new Set(),
): string | null {
  const conflict = overlappingItemsOnTrack(doc, trackId, start, duration, excludeIds)[0]
  if (!conflict) return null
  return (
    `${trackId} already has "${conflict.id}" at ${conflict.start.toFixed(2)}–${(
      conflict.start + conflict.duration
    ).toFixed(2)}s; items on one track cannot overlap. ` +
    'Trim or shift one of them, or put this on another track (add_track).'
  )
}

/** The optional `from` / `to` window a subtitle batch may carry. */
/**
 * The caption track an op names. Omitted means every caption track for a batch edit; callers
 * that place new cues ask for the first caption track instead.
 */
function subtitleTrackId(
  doc: EditDocument,
  op: Record<string, unknown>,
  fallback = false,
): string | undefined {
  const raw = typeof op.trackId === 'string' ? op.trackId.trim() : ''
  if (!raw) {
    return fallback ? doc.tracks.find((track) => track.kind === 'caption')?.id : undefined
  }
  const track = doc.tracks.find((candidate) => candidate.id === raw)
  if (!track) throw new Error(`no track ${raw} in this timeline`)
  if (track.kind !== 'caption') {
    throw new Error(`track ${raw} is a ${track.kind} track; subtitles need a caption track`)
  }
  return track.id
}

/** The optional `from` / `to` window and `trackId` a subtitle batch may carry. */
function subtitleRange(
  doc: EditDocument,
  op: Record<string, unknown>,
  fallbackTrack = false,
): { from?: number; to?: number; trackId?: string } {
  const read = (key: 'from' | 'to'): number | undefined => {
    if (op[key] === undefined) return undefined
    const value = Number(op[key])
    if (!Number.isFinite(value) || value < 0) throw new Error(`subtitle range ${key} must be >= 0`)
    return value
  }
  const from = read('from')
  const to = read('to')
  const trackId = subtitleTrackId(doc, op, fallbackTrack)
  return {
    ...(from !== undefined ? { from } : {}),
    ...(to !== undefined ? { to } : {}),
    ...(trackId !== undefined ? { trackId } : {}),
  }
}

const TRACK_KINDS = ['video', 'audio', 'caption', 'text', 'graphics'] as const
const MASK_SHAPES: readonly MaskShape[] = ['rectangle', 'ellipse', 'polygon']
const TIMELINE_OPS = [
  'add_track', 'add_clip', 'auto_edit', 'move_clip', 'trim_clip', 'split_clip', 'remove_clip', 'cut_at',
  'add_overlay', 'add_subtitles', 'clear_subtitles', 'shift_subtitles', 'replace_subtitle_text', 'dedupe_subtitles', 'style_subtitles',
  'update_overlay', 'move_overlay', 'remove_overlay',
  'set_audio', 'detach_audio', 'set_fade', 'set_track_audio', 'set_track', 'remove_track', 'move_track',
  'set_audio_transition', 'clear_audio_transition', 'set_master_fade',
  'set_automation', 'apply_ducking', 'cut_on_beats', 'clear_ducking',
  'set_transform', 'set_keyframes', 'clear_keyframes', 'set_clip_animation', 'set_crop', 'set_blend_mode', 'set_overlay_frame', 'set_mask', 'clear_mask',
  'add_clip_take', 'set_clip_take', 'remove_clip_take', 'set_generation',
  'add_clip_marker', 'update_clip_marker', 'remove_clip_marker',
  'freeze_frame', 'set_speed', 'set_effect', 'set_audio_effect', 'duplicate_clip', 'ripple_delete', 'close_gap', 'remove_gaps',
  'set_transition', 'clear_transition', 'add_marker', 'rename_marker', 'remove_marker', 'rename', 'set_settings',
] as const

function timelineVocabulary() {
  return {
    format: { schemaVersion: 3, source: SOURCE_FILENAME, timeUnits: 'seconds (float)' },
    settings: { defaults: DEFAULT_SETTINGS, minFps: MIN_FPS, maxFps: MAX_FPS },
    tracks: { kinds: [...TRACK_KINDS], itemTrackKinds: [...ITEM_TRACK_KINDS] },
    transitions: Object.entries(TRANSITIONS).map(([kind, value]) => ({ kind, label: value.label })),
    audioTransitions: Object.entries(AUDIO_TRANSITIONS).map(([kind, value]) => ({ kind, label: value.label })),
    blendModes: Object.keys(BLEND_MODES),
    keyframeEasings: Object.keys(KEYFRAME_EASINGS),
    clipAnimations: Object.keys(CLIP_ANIMATION_PRESETS),
    clipMarkerColors: [...CLIP_MARKER_COLORS],
    maskShapes: [...MASK_SHAPES],
    textPresets: Object.keys(TEXT_PRESETS),
    textAnimations: Object.keys(TEXT_ANIMATIONS),
    textTemplates: [...TEXT_TEMPLATE_IDS],
    textTemplateCategories: [...TEXT_TEMPLATE_CATEGORIES],
    builtinMotion: [...BUILTIN_MOTION_IDS],
    effectPresets: Object.keys(EFFECT_PRESETS),
    chromaKey: { defaults: { ...CHROMA_KEY_DEFAULTS } },
    outline: { defaults: { ...OUTLINE_DEFAULTS }, maxWidth: OUTLINE_MAX_WIDTH },
    duckingPresets: Object.entries(DUCKING_PRESETS).map(([id, value]) => ({ id, label: value.label })),
    exportPresets: EXPORT_PRESETS.map((preset) => ({ id: preset.id, label: preset.label, hint: preset.hint })),
    ops: [...TIMELINE_OPS],
    commands: [...VERBS],
    commandCatalog: TIMELINE_COMMAND_CATALOG,
  }
}

function formatTimelineVocabulary(v: ReturnType<typeof timelineVocabulary>): string {
  return [
    'timeline_tool vocabulary — the names this format uses (pass --json for the exact list).',
    '',
    `format: schemaVersion ${v.format.schemaVersion}, source ${v.format.source}, times in ${v.format.timeUnits}`,
    `settings: ${v.settings.defaults.width}×${v.settings.defaults.height} @${v.settings.defaults.frameRate}fps default; fps ${v.settings.minFps}–${v.settings.maxFps}`,
    `tracks: ${v.tracks.kinds.join(', ')} (item tracks: ${v.tracks.itemTrackKinds.join(', ')})`,
    `commandCatalog: ${v.commandCatalog.length} apply ops with field types, enums, defaults, ranges and examples (vocabulary --json)`,
    `transitions: ${v.transitions.map((item) => item.kind).join(', ')}`,
    `audio transitions: ${v.audioTransitions.map((item) => item.kind).join(', ')}`,
    `blend modes: ${v.blendModes.join(', ')}`,
    `keyframe easings: ${v.keyframeEasings.join(', ')}`,
    `clip animations: ${v.clipAnimations.join(', ')}`,
    `clip marker colors: ${v.clipMarkerColors.join(', ')}`,
    `mask shapes: ${v.maskShapes.join(', ')}`,
    `text presets: ${v.textPresets.join(', ')}`,
    `text animations: ${v.textAnimations.join(', ')}`,
    `text templates: ${v.textTemplates.join(', ')}`,
    `built-in motion components (${v.builtinMotion.length}): ${v.builtinMotion.join(', ')}`,
    '  (`component list` gives every component’s params; pass --timeline <id> to add its templates/)',
    `effect presets: ${v.effectPresets.join(', ')}`,
    `chroma key: color (hex) + similarity ${v.chromaKey.defaults.similarity}, softness ${v.chromaKey.defaults.softness}, spill ${v.chromaKey.defaults.spill} (0..1; defaults shown)`,
    `outline: color (hex) + width 0..${v.outline.maxWidth} composition px (defaults ${v.outline.defaults.color} ${v.outline.defaults.width}px)`,
    `ducking presets: ${v.duckingPresets.map((item) => item.id).join(', ')}`,
    `export presets: ${v.exportPresets.map((item) => item.id).join(', ')}`,
    `commands: ${v.commands.join(', ')}`,
    `apply ops (${v.ops.length}): ${v.ops.join(', ')}`,
  ].join('\n')
}

type TimelineCheckSeverity = 'error' | 'warning'

interface TimelineCheckIssue {
  severity: TimelineCheckSeverity
  code: string
  path?: string
  message: string
  hint?: string
  example?: string
}

interface TimelineCheckReport {
  ok: boolean
  file: string
  summary: {
    name: string
    width: number
    height: number
    frameRate: number
    duration: number
    tracks: number
    clips: number
    items: number
  } | null
  issues: TimelineCheckIssue[]
  /** `check --render`: sample frames rendered twice and compared for determinism. */
  render?: {
    times: number[]
    deterministic: boolean
    frames: Array<{ time: number; bytes: number; identical: boolean }>
  }
}

/**
 * `check --render`: draw sample frames twice and compare the encoded bytes.
 *
 * Catches what static validation cannot: a component that throws, produces nothing, or renders a
 * different frame at the same timestamp. Runs inside the host's snapshot renderer (the same path
 * the preview and export use).
 */
async function renderCheckTimeline(report: TimelineCheckReport, file: string, roots: ContentFolders): Promise<void> {
  const add = (issue: TimelineCheckIssue) => report.issues.push(issue)
  const render = timelineSnapshot()
  if (!render) {
    add({
      severity: 'error',
      code: 'no-renderer',
      message: 'check --render needs the host picture renderer; this host only has files.',
      hint: 'Run it in the desktop app or a render host, or omit --render for static checks.',
    })
    report.ok = false
    return
  }
  let doc: EditDocument
  try {
    doc = readCut(file)
  } catch {
    return
  }
  const total = durationOf(doc)
  const motion = itemsOf(doc).filter((item) => item.kind === 'motion')
  const times: number[] = []
  const addTime = (raw: number) => {
    const time = Math.min(Math.max(0, total > 0 ? total - 1e-3 : 0), raw)
    if (!times.some((seen) => Math.abs(seen - time) < 1e-3)) times.push(Number(time.toFixed(3)))
  }
  if (total > 0) {
    // Spread samples over the whole timeline so a late act is rendered, not just the opening.
    const count = Math.min(8, Math.max(4, Math.ceil(total / 2)))
    for (let step = 0; step < count; step += 1) addTime(((step + 0.5) / count) * total)
  }
  // Every motion component gets a frame inside its own window, however far down the timeline it is.
  for (const item of motion) {
    addTime(item.start + item.duration * 0.5)
    addTime(item.start + item.duration * (1 / 3))
    addTime(item.start + item.duration * (2 / 3))
  }
  if (times.length === 0) times.push(0)
  times.sort((left, right) => left - right)
  const dir = mkdtempSync(join(tmpdir(), 'craft-check-render-'))
  const frames: Array<{ time: number; bytes: number; identical: boolean }> = []
  try {
    for (const [index, at] of times.entries()) {
      const first = join(dir, `t${index}-a.jpg`)
      const second = join(dir, `t${index}-b.jpg`)
      const input = {
        document: doc,
        at,
        maxEdge: 480,
        motionComponents: readMotionSources(dirname(file)),
        fontDirectory: join(dirname(dirname(file)), 'fonts'),
        pathOf: (src: string) => {
          const resolved = resolveFilePath(src, roots)
          return resolved.ok ? resolved.path : sourcePath(src, roots.sessionDir)
        },
      }
      const a = await render({ ...input, outPath: first })
      const b = await render({ ...input, outPath: second })
      if (!a.ok || !b.ok) {
        add({
          severity: 'error',
          code: 'render-failed',
          path: `at ${at}s`,
          message: `Frame at ${at}s did not render: ${a.message ?? b.message ?? 'unknown error'}`,
        })
        continue
      }
      const bytesA = readFileSync(first)
      const bytesB = readFileSync(second)
      const identical = bytesA.equals(bytesB)
      frames.push({ time: at, bytes: bytesA.length, identical })
      const motionFailures = [...(a.warnings ?? []), ...(b.warnings ?? [])].filter((line) =>
        line.startsWith('motion '),
      )
      if (motionFailures.length > 0) {
        add({
          severity: 'error',
          code: 'render-component-failed',
          path: `at ${at}s`,
          message: `Motion component failed at ${at}s: ${motionFailures[0]}`,
          hint: 'Fix the component error or run `component list` to check its manifest and assets.',
        })
      }
      if (!identical) {
        add({
          severity: 'error',
          code: 'render-nondeterministic',
          path: `at ${at}s`,
          message: `Rendering ${at}s twice produced different frames — the component is not deterministic.`,
          hint: 'Use only renderFrame(time), params and seed; avoid wall clock, unseeded random and free-running rAF.',
        })
      }
      if (bytesA.length < 500) {
        add({
          severity: 'warning',
          code: 'render-blank',
          path: `at ${at}s`,
          message: `Frame at ${at}s is suspiciously small (${bytesA.length} bytes) — the component may have drawn nothing.`,
        })
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  report.render = { times, deterministic: frames.every((frame) => frame.identical), frames }
  if (!report.render.deterministic) report.ok = false
  if (report.issues.some((issue) => issue.severity === 'error')) report.ok = false
}

/** Validate one timeline file; every issue carries a hint the agent can act on. */
async function checkTimelineFile(file: string): Promise<TimelineCheckReport> {
  const issues: TimelineCheckIssue[] = []
  const add = (issue: TimelineCheckIssue) => { issues.push(issue) }

  if (!existsSync(file)) {
    add({ severity: 'error', code: 'missing-file', message: `No timeline file at ${file}.`, hint: 'List what exists with `list`, or create one with `create --name <name>`.' })
    return { ok: false, file, summary: null, issues }
  }

  let raw: string
  try {
    raw = readFileSync(file, 'utf8')
  } catch (error) {
    add({ severity: 'error', code: 'unreadable', message: `Could not read the file: ${(error as Error).message}` })
    return { ok: false, file, summary: null, issues }
  }

  if (!isBundleSourcePath(file)) {
    add({
      severity: 'error',
      code: 'not-a-timeline',
      message: `Not a timeline source: ${file}.`,
      hint: `A timeline is a folder with ${SOURCE_FILENAME} inside; pass the folder or its ${SOURCE_FILENAME}.`,
      example: 'timelines/预告/index.tlml.html',
    })
    return { ok: false, file, summary: null, issues }
  }

  const dir = dirname(file)
  const motion = readMotionComponents(dir)
  for (const issue of motion.issues) issues.push(issue)
  for (const [id, component] of Object.entries(motion.components)) {
    if (builtinMotionSource(id)) continue
    const componentDir = join(dir, 'templates', ...id.split('/'))
    for (const def of declaredMotionParams(component)) {
      if (def.type !== 'asset' || typeof def.default !== 'string') continue
      const target = motionAssetTarget(componentDir, def.default)
      if (target.outside) {
        add({
          severity: 'error',
          code: 'motion-asset-outside',
          path: `templates/${id}/component.json#${def.key}`,
          message: `Asset default "${def.default}" leaves the component folder.`,
          hint: 'Keep assets inside templates/<id>/assets/ and reference them relatively.',
        })
      } else if (target.path && !existsSync(target.path)) {
        add({
          severity: 'error',
          code: 'motion-asset-missing',
          path: `templates/${id}/${def.default}`,
          message: `Motion component "${id}" default asset for "${def.key}" is missing: templates/${id}/${def.default}`,
          hint: 'Add the file under the component folder, or update the default path in component.json.',
        })
      }
    }
    const entryPath = join(componentDir, 'component.js')
    if (!existsSync(entryPath)) continue
    let code = ''
    try {
      code = readFileSync(entryPath, 'utf8')
    } catch {
      continue
    }
    for (const scan of MOTION_CODE_CHECKS) {
      if (!scan.pattern.test(code)) continue
      add({
        severity: 'warning',
        code: scan.code,
        path: `templates/${id}/component.js`,
        message: scan.message,
        hint: scan.hint,
      })
    }
  }
  const hasThree = Object.values(motion.components).some((manifest) => manifest.three === true)
  const threeRuntime = sharedTimelineRuntimePath('timeline-three.js')
  if (hasThree && !threeRuntime) {
    issues.push({
      severity: 'warning',
      code: 'motion-three-runtime-missing',
      path: 'timeline-three.js',
      message: 'A Three.js motion component is declared, but the shared timeline-three.js runtime is missing from this build.',
      hint: 'Run timeline_tool preview to copy the runtime into the bundle, or rebuild the app.',
    })
  }
  const compiled = compileTimelineSource(raw, {
    name: sourceTitleOf(raw) ?? basename(dir),
    resolveSrc: (src) => (isAbsolute(src) ? src : resolve(dir, src)),
    motionComponents: motion.components,
  })
  for (const issue of compiled.issues) {
    issues.push({
      severity: issue.severity,
      code: issue.code,
      ...(issue.path || issue.line ? { path: issue.path ?? `line ${issue.line}` } : {}),
      message: issue.message,
      ...(issue.hint ? { hint: issue.hint } : {}),
      ...(issue.example ? { example: issue.example } : {}),
    })
  }
  if (!compiled.ok || !compiled.doc) return { ok: false, file, summary: null, issues }
  const doc = compiled.doc

  const eps = 1e-3
  const seenIds = new Map<string, string>()
  const claimId = (id: string, where: string) => {
    const previous = seenIds.get(id)
    if (previous !== undefined) {
      add({ severity: 'error', code: 'duplicate-id', path: where, message: `Duplicate id "${id}" (also at ${previous}).`, hint: 'Track, clip, item and marker ids must be unique inside one timeline.' })
    } else {
      seenIds.set(id, where)
    }
  }

  const { width, height, frameRate } = doc.settings
  if (!(Number.isFinite(width) && width > 0 && Number.isInteger(width))) {
    add({ severity: 'error', code: 'settings-width', path: 'settings.width', message: `width must be a positive integer (got ${String(width)}).`, example: '"set_settings": {"width": 1080}' })
  }
  if (!(Number.isFinite(height) && height > 0 && Number.isInteger(height))) {
    add({ severity: 'error', code: 'settings-height', path: 'settings.height', message: `height must be a positive integer (got ${String(height)}).`, example: '"set_settings": {"height": 1920}' })
  }
  if (!(Number.isFinite(frameRate) && frameRate >= MIN_FPS && frameRate <= MAX_FPS)) {
    add({ severity: 'error', code: 'settings-frame-rate', path: 'settings.frameRate', message: `frameRate must be ${MIN_FPS}–${MAX_FPS} (got ${String(frameRate)}).`, example: '"set_settings": {"frameRate": 30}' })
  }

  /** Rendered text overlays, grouped later by project font id for file + glyph checks. */
  const fontChecks: Array<{ fontId: string; text: string; where: string }> = []

  doc.tracks.forEach((track, trackIndex) => {
    const trackWhere = `tracks[${trackIndex}] (${track.id})`
    claimId(track.id, trackWhere)

    const ordered = [...track.clips].sort((a, b) => a.start - b.start)
    ordered.forEach((clip, clipIndex) => {
      const clipWhere = `${trackWhere}.clips[${clipIndex}] (${clip.id})`
      claimId(clip.id, clipWhere)
      if (!(Number.isFinite(clip.duration) && clip.duration > 0)) {
        add({ severity: 'error', code: 'clip-duration', path: clipWhere, message: `Clip duration must be greater than 0 (got ${String(clip.duration)}).`, example: '"trim_clip" or "set_speed" fixes a zero-length window.' })
      }
      if (!(clip.start >= 0)) {
        add({ severity: 'error', code: 'clip-start', path: clipWhere, message: `Clip start cannot be negative (got ${String(clip.start)}).` })
      }
      if (clip.speed !== undefined && (clip.speed < 0.1 || clip.speed > 100)) {
        add({ severity: 'error', code: 'clip-speed', path: clipWhere, message: `Clip speed must be 0.1–100 (got ${String(clip.speed)}).` })
      }
      if (!isAbsolute(clip.src)) {
        add({ severity: 'warning', code: 'relative-source', path: clipWhere, message: `Clip source is a relative path: ${clip.src}`, hint: 'Sources are stored as absolute paths so every conversation opens the same media; re-add the clip or fix src.' })
      } else if (!existsSync(clip.src)) {
        add({ severity: 'error', code: 'missing-source', path: clipWhere, message: `Source file not found: ${clip.src}`, hint: 'Move the file back, or replace the clip with an existing source.' })
      }
      for (const [takeIndex, take] of (clip.takes ?? []).entries()) {
        const takeWhere = `${clipWhere}.takes[${takeIndex}]`
        if (!isAbsolute(take)) {
          add({ severity: 'warning', code: 'relative-take-source', path: takeWhere, message: `Take source is a relative path: ${take}`, hint: 'Alternate takes are stored as absolute paths like the active source.' })
        } else if (!existsSync(take)) {
          add({ severity: 'error', code: 'missing-take-source', path: takeWhere, message: `Take source file not found: ${take}`, hint: 'Move the file back, or remove the stale take and add it again.' })
        }
      }
      for (const [referenceIndex, reference] of (clip.generation?.references ?? []).entries()) {
        if (!existsSync(reference)) {
          add({ severity: 'warning', code: 'missing-generation-reference', path: `${clipWhere}.generation.references[${referenceIndex}]`, message: `Generation reference not found: ${reference}`, hint: 'Provenance references are metadata; the clip still renders, but update the reference if it moved.' })
        }
      }
      if (clip.markers?.length) {
        const sourceStart = clip.in
        const sourceEnd = clip.freeze ? clip.in : clip.in + clip.duration * clipSpeed(clip)
        for (const marker of clip.markers) {
          const markerEnd = marker.time + (marker.duration ?? 0)
          if (marker.time < sourceStart - eps || markerEnd > sourceEnd + eps) {
            add({ severity: 'warning', code: 'clip-marker-outside-window', path: `${clipWhere}.markers (${marker.id})`, message: `Clip marker "${marker.id}" at source ${marker.time}s is outside the clip's source window (${sourceStart.toFixed(2)}s–${sourceEnd.toFixed(2)}s).`, hint: 'Clip markers are pinned to source seconds; move the marker into the clip window or keep it for a wider take.' })
          }
        }
      }
      if (clip.keyframes !== undefined) {
        clip.keyframes.forEach((keyframe, keyframeIndex) => {
          if (!(keyframe.time >= -eps && keyframe.time <= clip.duration + eps)) {
            add({ severity: 'warning', code: 'keyframe-range', path: `${clipWhere}.keyframes[${keyframeIndex}]`, message: `Keyframe time ${keyframe.time}s is outside the clip (0–${clip.duration}s).`, hint: 'Keyframe times are clip-local seconds; move it inside the clip or extend the clip.' })
          }
        })
      }
      if (clip.transition !== undefined) {
        if (!(clip.transition.kind in TRANSITIONS)) {
          add({ severity: 'error', code: 'transition-kind', path: clipWhere, message: `Unknown transition kind "${String(clip.transition.kind)}".`, example: `Use one of: ${Object.keys(TRANSITIONS).join(', ')}` })
        }
        if (!(clip.transition.duration > 0)) {
          add({ severity: 'error', code: 'transition-duration', path: clipWhere, message: `Transition duration must be greater than 0 (got ${String(clip.transition.duration)}).` })
        }
        const previous = ordered
          .filter((candidate) => candidate.id !== clip.id && candidate.start < clip.start + eps)
          .sort((a, b) => (a.start + a.duration) - (b.start + b.duration))
          .at(-1)
        if (previous === undefined || Math.abs((previous.start + previous.duration) - clip.start) > eps) {
          add({ severity: 'warning', code: 'transition-no-predecessor', path: clipWhere, message: 'This clip has a transition but no clip on the same track ending where it starts.', hint: 'A transition belongs to the incoming clip and needs a clip immediately before it on the same track.' })
        }
      }
      if (clip.audioTransition !== undefined) {
        if (!(clip.audioTransition.kind in AUDIO_TRANSITIONS)) {
          add({ severity: 'error', code: 'audio-transition-kind', path: clipWhere, message: `Unknown audio transition kind "${String(clip.audioTransition.kind)}".`, example: `Use one of: ${Object.keys(AUDIO_TRANSITIONS).join(', ')}` })
        }
        if (!(clip.audioTransition.duration > 0)) {
          add({ severity: 'error', code: 'audio-transition-duration', path: clipWhere, message: `Audio transition duration must be greater than 0 (got ${String(clip.audioTransition.duration)}).` })
        }
        const previous = ordered
          .filter((candidate) => candidate.id !== clip.id && candidate.start < clip.start + eps)
          .sort((a, b) => (a.start + a.duration) - (b.start + b.duration))
          .at(-1)
        if (previous === undefined || Math.abs((previous.start + previous.duration) - clip.start) > eps) {
          add({ severity: 'warning', code: 'audio-transition-no-predecessor', path: clipWhere, message: 'This clip has an audio transition but no clip on the same track ending where it starts.', hint: 'An audio crossfade belongs to the incoming clip and needs a clip immediately before it on the same track.' })
        } else if (clip.audioTransition.duration > 2 * Math.min(previous.duration, clip.duration) + eps) {
          add({ severity: 'warning', code: 'audio-transition-long', path: clipWhere, message: `Audio transition ${clip.audioTransition.duration}s is longer than twice the shorter neighbour (${(2 * Math.min(previous.duration, clip.duration)).toFixed(2)}s); the effective ramp is clamped to what both clips can hold.`, hint: 'Shorten the crossfade to at most twice the shorter clip.' })
        }
      }
    })

    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1]!
      const current = ordered[index]!
      if (current.start < previous.start + previous.duration - eps) {
        add({ severity: 'warning', code: 'overlap', path: `${trackWhere} (${previous.id} → ${current.id})`, message: `Clip "${current.id}" starts at ${current.start}s, inside the previous clip "${previous.id}" (ends at ${previous.start + previous.duration}s).`, hint: 'Move or trim one of the two; overlapping clips on one track have no defined picture.' })
      }
    }

    const orderedItems = [...track.items].sort((left, right) => left.start - right.start || left.duration - right.duration)
    for (let index = 1; index < orderedItems.length; index += 1) {
      const previous = orderedItems[index - 1]!
      const current = orderedItems[index]!
      if (current.start < previous.start + previous.duration - eps) {
        add({ severity: 'warning', code: 'item-overlap', path: `${trackWhere} (${previous.id} → ${current.id})`, message: `Item "${current.id}" starts at ${current.start}s, inside "${previous.id}" (ends at ${previous.start + previous.duration}s).`, hint: 'Move one to another track (add_track), or shift/trim them; overlapping items on one track have no defined paint order.' })
      }
    }

    if (track.style?.fontFamily && isRestrictedFontFamily(track.style.fontFamily)) {
      add({
        severity: 'error',
        code: 'restricted-font',
        path: `${trackWhere}.style.fontFamily`,
        message: restrictedFontError(track.style.fontFamily),
        hint: 'Choose a project font id (default noto-sans-sc); put its .ttf/.otf in timelines/fonts/.',
      })
    } else if (track.style?.fontFamily && !projectFontIdOf(track.style.fontFamily)) {
      add({
        severity: 'error',
        code: 'bad-font',
        path: `${trackWhere}.style.fontFamily`,
        message: projectFontError(track.style.fontFamily),
        hint: 'Use a project font id from `fonts` and put its .ttf/.otf in timelines/fonts/.',
      })
    }

    track.items.forEach((item, itemIndex) => {
      const itemWhere = `${trackWhere}.items[${itemIndex}] (${item.id})`
      claimId(item.id, itemWhere)
      if (!(Number.isFinite(item.duration) && item.duration > 0)) {
        add({ severity: 'error', code: 'item-duration', path: itemWhere, message: `Item duration must be greater than 0 (got ${String(item.duration)}).` })
      }
      if (!(item.start >= 0)) {
        add({ severity: 'error', code: 'item-start', path: itemWhere, message: `Item start cannot be negative (got ${String(item.start)}).` })
      }
      if (item.kind === 'media' && typeof item.src === 'string') {
        if (!existsSync(item.src)) {
          add({ severity: 'error', code: 'missing-source', path: itemWhere, message: `Media file not found: ${item.src}`, hint: 'Move the file back or replace the item.' })
        }
      }
      if (isTextOverlay(item) && typeof item.text === 'string' && item.text.trim().length === 0) {
        add({ severity: 'warning', code: 'empty-text', path: itemWhere, message: 'Text item has no text.' })
      }
      if (!track.hidden && isTextOverlay(item) && typeof item.text === 'string' && item.text.trim().length > 0) {
        const mergedStyle = track.style ? { ...track.style, ...item.style } : item.style
        const rawFamily = mergedStyle?.fontFamily
        const fontId = rawFamily ? projectFontIdOf(rawFamily) : DEFAULT_SAFE_FONT_ID
        if (fontId) fontChecks.push({ fontId, text: item.text, where: `${itemWhere}.style.fontFamily` })
      }
      if (item.style?.fontFamily && isRestrictedFontFamily(item.style.fontFamily)) {
        add({
          severity: 'error',
          code: 'restricted-font',
          path: `${itemWhere}.style.fontFamily`,
          message: restrictedFontError(item.style.fontFamily),
          hint: 'Choose a project font id (default noto-sans-sc); put its .ttf/.otf in timelines/fonts/.',
        })
      } else if (item.style?.fontFamily && !projectFontIdOf(item.style.fontFamily)) {
        add({
          severity: 'error',
          code: 'bad-font',
          path: `${itemWhere}.style.fontFamily`,
          message: projectFontError(item.style.fontFamily),
          hint: 'Use a project font id from `fonts` and put its .ttf/.otf in timelines/fonts/.',
        })
      }
      if (item.kind === 'motion' && item.componentId) {
        const builtin = builtinMotionSource(item.componentId)
        const component = motion.components[item.componentId]
        const rawParamFont = item.params && typeof item.params.fontFamily === 'string' ? item.params.fontFamily : ''
        if (rawParamFont.trim() && isRestrictedFontFamily(rawParamFont)) {
          add({
            severity: 'error',
            code: 'restricted-font',
            path: `${itemWhere}.params.fontFamily`,
            message: restrictedFontError(rawParamFont),
            hint: 'Choose a project font id (default noto-sans-sc); put its .ttf/.otf in timelines/fonts/.',
          })
        } else if (rawParamFont.trim() && !projectFontIdOf(rawParamFont)) {
          add({
            severity: 'error',
            code: 'bad-font',
            path: `${itemWhere}.params.fontFamily`,
            message: projectFontError(rawParamFont),
            hint: 'Use a project font id from `fonts` and put its .ttf/.otf in timelines/fonts/.',
          })
        } else if (rawParamFont.trim() && item.componentId === 'builtin/particle-text') {
          const fontId = projectFontIdOf(rawParamFont)!
          const fontText = [item.params?.text, item.params?.subline]
            .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
            .join('\n')
          if (fontText) fontChecks.push({ fontId, text: fontText, where: `${itemWhere}.params.fontFamily` })
        }
        // Project components resolve assets beside their templates/<id>/ folder; built-ins resolve
        // them against the timeline bundle (the folder the cut's own media lives in).
        const assetDir = builtin ? dir : join(dir, 'templates', ...item.componentId.split('/'))
        for (const [key, value] of Object.entries(item.params ?? {})) {
          const def = declaredMotionParams(component ?? { contentParams: [] }).find((entry) => entry.key === key)
          if (!def || def.type !== 'asset' || typeof value !== 'string' || !value.trim()) continue
          const target = motionAssetTarget(assetDir, value)
          if (target.outside) {
            add({
              severity: 'error',
              code: 'motion-asset-outside',
              path: `${itemWhere}.${key}`,
              message: builtin
                ? `Asset "${value}" leaves the timeline bundle.`
                : `Asset "${value}" leaves the component folder.`,
              hint: builtin
                ? 'Keep assets inside the timeline bundle and reference them relatively (assets/photo.jpg).'
                : 'Keep assets inside templates/<id>/assets/ and reference them relatively.',
            })
          } else if (target.path && !existsSync(target.path)) {
            add({
              severity: 'error',
              code: 'motion-asset-missing',
              path: `${itemWhere}.${key}`,
              message: builtin
                ? `Motion asset not found in the timeline bundle: ${value}`
                : `Motion asset not found: templates/${item.componentId}/${value}`,
              hint: builtin
                ? 'Put the file in the timeline bundle (e.g. assets/photo.jpg) and pass a relative path; a data: URI also works.'
                : 'Put the file under the component folder and use a relative path such as assets/glow.png.',
            })
          }
        }
      }
    })
  })

  const markers = markersOf(doc)
  markers.forEach((marker, markerIndex) => {
    claimId(marker.id, `markers[${markerIndex}] (${marker.id})`)
    if (!(marker.time >= 0)) {
      add({ severity: 'error', code: 'marker-time', path: `markers[${markerIndex}] (${marker.id})`, message: `Marker time cannot be negative (got ${String(marker.time)}).` })
    }
  })

  const duration = durationOf(doc)
  for (const [markerIndex, marker] of markers.entries()) {
    if (marker.time > duration + eps) {
      add({ severity: 'warning', code: 'marker-past-end', path: `markers[${markerIndex}] (${marker.id})`, message: `Marker "${marker.id}" is at ${marker.time}s, past the end of the timeline (${duration.toFixed(2)}s).` })
    }
  }

  // Static font validation: every rendered text overlay needs a commercial-safe font — its project
  // font file with a glyph for every visible character, or the same catalog font installed on this
  // machine. Same rules the preview/export enforce at draw time — caught here without rendering so
  // a missing font or missing glyph is a report, not a failed export.
  if (fontChecks.length > 0) {
    const fontDirectory = join(dirname(dir), 'fonts')
    let installedFamilies: string[] | null = null
    const probe = timelineFontProbe()
    if (probe) {
      try {
        const result = await probe()
        if (result.available) installedFamilies = result.families
      } catch {
        /* a host that cannot list fonts falls back to requiring the project file */
      }
    }
    const byFont = new Map<string, Array<{ text: string; where: string }>>()
    for (const entry of fontChecks) {
      const list = byFont.get(entry.fontId) ?? []
      list.push({ text: entry.text, where: entry.where })
      byFont.set(entry.fontId, list)
    }
    for (const [fontId, entries] of byFont) {
      let bytes: Uint8Array | null = null
      let fontPath = ''
      for (const extension of ['.ttf', '.otf']) {
        const candidate = join(fontDirectory, `${fontId}${extension}`)
        if (!existsSync(candidate)) continue
        try {
          bytes = readFileSync(candidate)
          fontPath = candidate
          break
        } catch (error) {
          add({
            severity: 'error',
            code: 'bad-font',
            path: `fonts/${fontId}`,
            message: `Project font "${fontId}" at ${candidate} could not be read: ${
              error instanceof Error ? error.message : String(error)
            }`,
            hint: 'Make the font file readable, or choose another project font id.',
          })
        }
      }
      if (!bytes) {
        const font = safeFontOf(fontId)
        const systemFamily =
          font && installedFamilies ? installedFamilyOf(font, installedFamilies) : undefined
        if (
          !systemFamily &&
          !issues.some((issue) => issue.code === 'bad-font' && issue.path === `fonts/${fontId}`)
        ) {
          add({
            severity: 'error',
            code: 'missing-font',
            path: `fonts/${fontId}`,
            message: `Project font "${fontId}" is missing: expected ${join(fontDirectory, `${fontId}.ttf`)} (or .otf).`,
            hint: `Put the font file in timelines/fonts/ or install "${font?.family ?? fontId}" on this machine; restricted system fonts are never used as a fallback.`,
          })
        }
        continue
      }
      let coverage: ReturnType<typeof readFontCoverage>
      try {
        coverage = readFontCoverage(bytes)
      } catch (error) {
        add({
          severity: 'error',
          code: 'bad-font',
          path: `fonts/${fontId}`,
          message: `Project font "${fontId}" at ${fontPath} could not be read: ${
            error instanceof Error ? error.message : String(error)
          }`,
          hint: 'Use a valid .ttf or .otf font file.',
        })
        continue
      }
      for (const entry of entries) {
        const missing = missingTextCodePoints(coverage, entry.text)
        if (missing.length === 0) continue
        const preview = entry.text.length > 24 ? `${entry.text.slice(0, 24)}…` : entry.text
        add({
          severity: 'error',
          code: 'missing-glyph',
          path: entry.where,
          message: `Project font "${fontId}" has no glyph for ${describeMissingGlyphs(missing)} in "${preview}".`,
          hint: 'Change the text or choose a font that covers it; preview and export refuse to fall back to a system font.',
        })
      }
    }
  }

  const ok = !issues.some((issue) => issue.severity === 'error')
  return {
    ok,
    file,
    summary: {
      name: doc.name,
      width: doc.settings.width,
      height: doc.settings.height,
      frameRate: doc.settings.frameRate,
      duration,
      tracks: doc.tracks.length,
      clips: clipsOf(doc).length,
      items: itemsOf(doc).length,
    },
    issues,
  }
}

function formatTimelineCheck(report: TimelineCheckReport): string {
  const errors = report.issues.filter((issue) => issue.severity === 'error').length
  const warnings = report.issues.filter((issue) => issue.severity === 'warning').length
  const lines: string[] = []
  if (report.ok) {
    lines.push(`✔ ${report.file} — OK${warnings > 0 ? ` (${warnings} warning${warnings === 1 ? '' : 's'})` : ''}`)
  } else {
    lines.push(`✖ ${report.file} — ${errors} error${errors === 1 ? '' : 's'}${warnings > 0 ? `, ${warnings} warning${warnings === 1 ? '' : 's'}` : ''}`)
  }
  if (report.summary) {
    const s = report.summary
    lines.push(`  ${s.tracks} track(s), ${s.clips} clip(s), ${s.items} item(s), ${s.duration.toFixed(2)}s · ${s.width}×${s.height} @ ${s.frameRate}fps`)
  }
  if (report.render) {
    const times = report.render.times.map((time) => `${time}s`).join(', ')
    lines.push(
      `  render: ${report.render.times.length} frame(s) at ${times} — ${
        report.render.deterministic ? 'deterministic' : 'NOT deterministic'
      }`,
    )
  }
  for (const issue of report.issues) {
    lines.push(`  ${issue.severity} [${issue.code}]${issue.path ? ` ${issue.path}` : ''}: ${issue.message}`)
    if (issue.hint) lines.push(`    hint: ${issue.hint}`)
    if (issue.example) lines.push(`    example: ${issue.example}`)
  }
  if (report.issues.length === 0) lines.push('  No problems found.')
  return lines.join('\n')
}

function storyboardEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** One self-contained HTML contact sheet pointing at the frame JPEGs written beside it. */
function buildStoryboardHtml(
  doc: EditDocument,
  total: number,
  frames: readonly { at: number; path: string }[],
  htmlPath: string,
): string {
  const cards = frames.map((frame) => {
    const rel = relative(dirname(htmlPath), frame.path).split(sep).join('/')
    const frameNumber = Math.round(frame.at * doc.settings.frameRate)
    return [
      '    <figure>',
      `      <img src="${storyboardEscape(rel)}" alt="frame at ${frame.at.toFixed(2)}s" loading="lazy">`,
      `      <figcaption><span class="time">${frame.at.toFixed(2)}s</span><span class="frame">f${frameNumber}</span></figcaption>`,
      '    </figure>',
    ].join('\n')
  }).join('\n')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${storyboardEscape(doc.name)} — Storyboard</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; padding: 24px; background: #101014; color: #e8e8ec; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; margin-bottom: 16px; }
  h1 { margin: 0; font-size: 18px; font-weight: 600; }
  .meta { color: #9a9aa5; font-size: 12px; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
  figure { margin: 0; background: #18181f; border: 1px solid #2a2a34; border-radius: 8px; overflow: hidden; }
  img { display: block; width: 100%; height: auto; background: #000; }
  figcaption { display: flex; justify-content: space-between; padding: 6px 10px; font-size: 12px; color: #b8b8c2; }
  .frame { color: #7d7d88; font-variant-numeric: tabular-nums; }
</style>
</head>
<body>
  <header>
    <h1>${storyboardEscape(doc.name)}</h1>
    <span class="meta">${doc.settings.width}×${doc.settings.height} @ ${doc.settings.frameRate}fps · ${total.toFixed(2)}s · ${frames.length} frame(s)</span>
  </header>
  <main>
${cards}
  </main>
</body>
</html>
`
}

function formatSourceIssues(file: string, issues: SourceIssue[]): string {
  const lines = [`✖ ${file} — source did not compile`]
  for (const issue of issues) {
    lines.push(`  ${issue.severity} [${issue.code}]${issue.line ? ` line ${issue.line}` : ''}: ${issue.message}`)
    if (issue.hint) lines.push(`    hint: ${issue.hint}`)
    if (issue.example) lines.push(`    example: ${issue.example}`)
  }
  return lines.join('\n')
}

export async function handleTimelineTool(ctx: SessionToolContext, args: TimelineToolArgs): Promise<ToolResult> {
  const tokens = tokenize(args.command ?? [])
  const { verb, flags } = parse(tokens)
  if (verb === 'help' || verb === '--help' || verb === '-h') {
    const topic = tokens[1]?.toLowerCase()
    return text(topic === 'all' || topic === 'full' || topic === '--all' ? HELP_DETAIL : HELP)
  }
  if (!VERBS.has(verb)) {
    return text(`Unknown command "${verb}" — try ${[...VERBS].join(', ')}.\n\n${HELP}`)
  }

  // Vocabulary is a pure description of the format — it needs no workspace or timeline.
  // Commercial-safe fonts the render host actually has installed: the agent picks `family` from a
  // row with `installed: true`, never a proprietary system/foundry font.
  if (verb === 'fonts') {
    const probe = timelineFontProbe()
    let installed: string[] | null = null
    let unavailable: string | undefined
    if (!probe) {
      unavailable = '这个宿主不能检查已安装字体；请让用户确认已安装再使用 family 名称。'
    } else {
      try {
        const result = await probe()
        if (result.available) installed = result.families
        else unavailable = result.message ?? '这个宿主不能检查已安装字体。'
      } catch (error) {
        unavailable = `无法检查已安装字体：${error instanceof Error ? error.message : String(error)}`
      }
    }
    const fonts = SAFE_FONTS.map((font) => {
      const installedFamily = installed ? installedFamilyOf(font, installed) : undefined
      return {
        id: font.id,
        label: font.label,
        family: font.family,
        aliases: font.aliases,
        license: font.license,
        category: font.category,
        default: font.id === DEFAULT_SAFE_FONT_ID,
        installed: installed ? Boolean(installedFamily) : null,
        ...(installedFamily ? { installedFamily } : {}),
      }
    })
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            available: installed !== null,
            ...(unavailable ? { message: unavailable } : {}),
            fonts,
          },
          null,
          2,
        ),
      )
    }
    const lines = [
      unavailable
        ? `Note: ${unavailable}`
        : 'Project fonts (use the id in style.fontFamily; an installed copy on this machine, or put <id>.ttf/.otf in timelines/fonts/):',
    ]
    for (const font of fonts) {
      const state =
        font.installed === null
          ? 'unknown'
          : font.installed
            ? `installed${font.installedFamily && font.installedFamily !== font.family ? ` as ${font.installedFamily}` : ''}`
            : 'not installed — install it first'
      lines.push(
        `  ${font.label} (${font.family})${font.default ? ' [default]' : ''} — ${state} · ${font.license}`,
      )
    }
    return text(lines.join('\n'))
  }
  // Text/caption looks with enough metadata to choose between them. Classes are advisory: any
  // template still works anywhere an overlay is accepted, and stated fields override its defaults.
  if (verb === 'templates') {
    const categoryFlag = (flags.get('category') ?? '').trim().toLowerCase()
    if (
      categoryFlag &&
      !TEXT_TEMPLATE_CATEGORIES.includes(categoryFlag as (typeof TEXT_TEMPLATE_CATEGORIES)[number])
    ) {
      return fail(
        `Unknown template category "${categoryFlag}". Use one of: ${TEXT_TEMPLATE_CATEGORIES.join(', ')}.`,
      )
    }
    const list = TEXT_TEMPLATES.filter(
      (template) => !categoryFlag || template.category === categoryFlag,
    )
    const templates = list.map((template) => ({
      id: template.id,
      label: template.label,
      category: template.category ?? 'utility',
      tags: template.tags ?? [],
      when: template.when ?? '',
      sample: template.sample,
      requiresFont: templateFontNeeds(template),
      ...(template.preset ? { preset: template.preset } : {}),
      box: template.box,
      ...(template.animation
        ? {
            animation: {
              preset: template.animation.preset,
              ...(template.animation.inDuration !== undefined
                ? { inDuration: template.animation.inDuration }
                : {}),
              ...(template.animation.outDuration !== undefined
                ? { outDuration: template.animation.outDuration }
                : {}),
            },
          }
        : {}),
    }))
    const note =
      'Categories are hints, not restrictions: any template may be used on any text or caption item, and stated style/box/preset/animation fields override the template defaults.'
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            categories: [...TEXT_TEMPLATE_CATEGORIES],
            note,
            templates,
          },
          null,
          2,
        ),
      )
    }
    const lines = [
      `Text templates — ${note}`,
      'Use: add_overlay { overlay: { template: "<id>", text, start, duration, … } } for a text track, or add_subtitles { template: "<id>", cues/path, trackId } for a caption track.',
    ]
    for (const category of TEXT_TEMPLATE_CATEGORIES) {
      const inCategory = templates.filter((template) => template.category === category)
      if (inCategory.length === 0) continue
      lines.push('', `[${category}]`)
      for (const template of inCategory) {
        const tags = template.tags.length > 0 ? ` · ${template.tags.join('/')}` : ''
        const fonts =
          template.requiresFont.length > 0 ? ` · fonts: ${template.requiresFont.join(' / ')}` : ''
        const sample = template.sample.replace(/\s*\n\s*/g, ' / ')
        lines.push(
          `  ${template.id} — ${template.label} · ${template.when} · 示例「${sample}」${tags}${fonts}`,
        )
      }
    }
    return text(lines.join('\n'))
  }
  if (verb === 'vocabulary') {
    const vocabulary = timelineVocabulary()
    return text(flags.has('json') ? JSON.stringify(vocabulary, null, 2) : formatTimelineVocabulary(vocabulary))
  }

  // Timelines live at the workspace level, like tweaks: `<workspace>/timelines/`. A conversation needs no
  // project binding to cut, and the folder is one home for every conversation in the workspace.
  const info = ctx.getSessionInfo?.()
  const resolvedRoots = resolveContentFolders({
    sessionId: ctx.sessionId,
    workspaceRootPath: ctx.workspacePath,
    sessionDir: ctx.sessionPath,
    projectId: info?.projectId,
    workingDirectory: ctx.workingDirectory,
    // A host running this outside a conversation names the folder it uses instead.
    hostFolder: ctx.workingDirectory,
  })
  if (!resolvedRoots.ok) return fail(resolvedRoots.error)
  const roots = resolvedRoots.roots
  const workspaceRoot = roots.workspaceRoot
  if (!workspaceRoot) {
    return fail('这个会话没有工作区，时间线没有地方可放：先在一个工作区里打开它。')
  }
  const cutsDir = getWorkspaceTimelinesPath(workspaceRoot)
  const cuts = cutsOf(workspaceRoot)

  // Motion components are listed without a timeline: the built-ins belong to the format, not to a
  // bundle. Passing --timeline adds that bundle's own templates/ on top.
  if (verb === 'component') {
    const sub = (tokens[1] ?? 'list').toLowerCase()
    if (sub !== 'list') {
      return fail(`Unknown component command "${sub}". Try \`component list [--timeline <id|path>] [--json]\`.`)
    }
    const named = timelineArgFlag(flags)
    let bundle: string | null = null
    if (named) {
      const resolved = resolveTimelineArg(named, roots, cutsDir)
      if (!resolved.ok) return fail(resolved.error)
      const target = canonicalTimelineTarget(resolved.path)
      if (!isBundleSourcePath(target)) {
        return fail(`${target} is not a timeline source — a timeline is a folder with ${SOURCE_FILENAME} inside.`)
      }
      bundle = dirname(target)
    }
    const found = bundle
      ? readMotionComponents(bundle)
      : { components: builtinMotionManifests(), issues: [] as TimelineCheckIssue[] }
    const ids = Object.keys(found.components).sort()
    const projectIds = ids.filter((id) => !builtinMotionSource(id))
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            bundle,
            components: ids.map((id) => ({
              id,
              builtin: builtinMotionSource(id) !== null,
              ...found.components[id],
            })),
            issues: found.issues,
          },
          null,
          2,
        ),
      )
    }
    const lines: string[] = []
    if (projectIds.length === 0) {
      lines.push(
        bundle
          ? `No project motion components in ${bundle}. Built-in components can be used directly;`
          : 'Built-in motion components (pass --timeline <id> to include that bundle’s templates/).',
        'Add project ones at templates/<id>/ with component.json (contentParams required) + component.js.',
        '',
      )
    }
    for (const id of ids) {
      const component = found.components[id]!
      const kind = component.three === true ? 'Three.js' : 'Canvas2D'
      const builtin = builtinMotionSource(id) !== null
      const duration = component.defaultDuration
        ? ` · component defaultDuration ${component.defaultDuration}s (internal timing; the overlay's own duration is its length on the timeline)`
        : ''
      lines.push(`${id}  [${kind}]${builtin ? ' · builtin' : ''}${duration}`)
      for (const def of component.contentParams) {
        const fallback = def.default === undefined ? '' : ` = ${JSON.stringify(def.default)}`
        lines.push(`  content  ${def.key}: ${def.type}${fallback}${def.label ? ` — ${def.label}` : ''}`)
      }
      for (const def of component.params ?? []) {
        const fallback = def.default === undefined ? '' : ` = ${JSON.stringify(def.default)}`
        const range =
          def.min !== undefined || def.max !== undefined
            ? ` (${def.min ?? '-∞'}..${def.max ?? '∞'})`
            : ''
        lines.push(`  control  ${def.key}: ${def.type}${range}${fallback}${def.label ? ` — ${def.label}` : ''}`)
      }
    }
    if (found.issues.length > 0) {
      lines.push('', `Issues (${found.issues.length}):`)
      for (const issue of found.issues) {
        lines.push(`  [${issue.code}] ${issue.path ?? ''} ${issue.message}`.trimEnd())
      }
    }
    lines.push('', 'Use on a graphics track: <motion component="<id>" at="0s" for="12s"><param name="…" value="…"/></motion>.')
    lines.push('Asset params on built-in components resolve against the timeline bundle (e.g. assets/photo.jpg) or accept data: URIs; project components resolve assets inside templates/<id>/.')
    return text(lines.join('\n'))
  }

  if (verb === 'create') {
    const requested = (flags.get('name') ?? '').trim()
    if (flags.has('path') || flags.has('file')) {
      return fail('create puts a new timeline in timelines/<slug>; pass --name <name> instead of a folder.')
    }
    const fallbackName = `时间线 ${cuts.length + 1}`
    const requestedName = requested || fallbackName
    const dir = join(cutsDir, slugify(requestedName) || safeName(requestedName))
    if (existsSync(dir)) {
      return fail(`${dir} already exists. Open it with state, or pick another name.`)
    }
    const name = requested || basename(dir)
    const settings: EditSettings = { ...DEFAULT_SETTINGS }
    for (const key of ['width', 'height', 'frameRate'] as const) {
      const raw = key === 'frameRate' ? flags.get('fps') : flags.get(key)
      if (raw === undefined) continue
      const value = Number(raw)
      if (!Number.isFinite(value) || value <= 0) return fail(`${key} must be a positive number.`)
      settings[key] = key === 'frameRate' ? normalizeFrameRate(value) : value
    }

    // A timeline is a bundle: timelines/<slug>/{index.tlml.html, timeline-runtime.js}
    const slug = basename(dir)
    const sourcePath = join(dir, SOURCE_FILENAME)
    const runtimeFile = sharedTimelineRuntimePath(RUNTIME_FILENAME)
    if (!runtimeFile) return fail('The timeline runtime bundle is missing from this build.')
    try {
      mkdirSync(dir, { recursive: true })
      const doc = emptyDocument(name, settings)
      writeFileSync(sourcePath, printTimelineSource(doc))
      writeFileSync(join(dir, RUNTIME_FILENAME), readFileSync(runtimeFile))
      const threeRuntimeFile = sharedTimelineRuntimePath('timeline-three.js')
      if (threeRuntimeFile) writeFileSync(join(dir, 'timeline-three.js'), readFileSync(threeRuntimeFile))
    } catch (error) {
      return fail(`Could not create ${dir}: ${(error as Error).message}`)
    }
    return text(
      `Created timeline ${dir} — ${settings.width}×${settings.height} @ ${settings.frameRate}fps, revision 0.\n` +
        `Source: ${sourcePath} (open it in a browser to play; timeline-runtime.js sits beside it).\n` +
        `Edit it with apply --timeline ${slug} --ops '…' or Write/Edit the source; list shows it as ${slug}.`,
    )
  }

  if (verb === 'list') {
    if (!cuts.length) {
      return text('This workspace has no timelines yet. Create one with `create --name 预告`, or from the 时间线 view.')
    }
    return text(
      cuts
        .map((path) => {
          try {
            const doc = readCut(path)
            return `${cutNameOf(path)}\t rev ${doc.revision}\t ${durationOf(doc).toFixed(1)}s\t ${clipsOf(doc).length} clip(s)`
          } catch {
            return `${cutNameOf(path)}\t unreadable`
          }
        })
        .join('\n'),
    )
  }

  // A source's own shape — duration, size, rate, frame count. `add_clip` reads the duration from
  // here when a batch omits it; asking directly is how an agent plans frame-accurate cuts.
  if (verb === 'probe') {
    const src = (flags.get('src') ?? '').trim()
    if (!src) return fail('probe needs --src <path> (absolute, or relative to the conversation’s own folder, e.g. assets/a.mp4).')
    const resolved = resolveFilePath(src, roots)
    if (!resolved.ok) return fail(resolved.error)
    if (STILL.test(resolved.path)) {
      return text(`${resolved.path} — still image (no source duration; the clip's length is the one you place).`)
    }
    const probe = timelineProbe()
    if (!probe) {
      return fail('这个宿主没有素材探测器：读取容器信息要由桌面端完成，这里只有文件。')
    }
    const [info] = await probe([resolved.path], { stats: true })
    if (!info) return fail(`No information for ${src}.`)
    if (info.message) return fail(info.message)
    if (info.duration === null) {
      return fail(`${resolved.path}: the container does not state a duration.`)
    }
    const shape = [
      info.width && info.height ? `${info.width}×${info.height}` : null,
      info.fps ? `${info.fps.toFixed(3)}fps` : null,
      info.frameCount ? `${info.frameCount} frames` : null,
      info.codec ?? null,
      info.hasAudio === undefined ? null : info.hasAudio ? 'audio' : 'no audio',
    ].filter((part): part is string => !!part)
    // The conversion is stated with the source's own rate: a timeline is written in project seconds,
    // but `in` addresses this file, so frame N lives at N / sourceFps.
    const conversion = info.fps
      ? (() => {
          const span = info.frameCount ?? Math.max(1, Math.round(info.duration * info.fps!))
          const frame = Math.max(0, Math.min(span - 1, Math.round(span / 2)))
          return `Source frames → seconds: frame ${frame} = ${frame} / ${info.fps!.toFixed(3)} = ${(frame / info.fps!).toFixed(3)}s (frame N is at N / ${info.fps!.toFixed(3)}s).`
        })()
      : null
    return text(
      `${resolved.path} — ${info.duration.toFixed(3)}s${shape.length ? ` · ${shape.join(' · ')}` : ''}${conversion ? `\n${conversion}` : ''}`,
    )
  }

  // The pulse of a source: tempo, a beat grid and downbeats. With `--clip` the grid is moved onto
  // the timeline, which is the form `auto_edit` consumes. The host decodes; `beats.ts` decides.
  if (verb === 'beats') {
    const src = (flags.get('src') ?? '').trim()
    if (!src) return fail('beats needs --src <path> (absolute, or relative to the conversation’s own folder, e.g. assets/music.mp3).')
    const resolvedSource = resolveFilePath(src, roots)
    if (!resolvedSource.ok) return fail(resolvedSource.error)
    if (STILL.test(resolvedSource.path)) {
      return fail(`${resolvedSource.path} is a still image — it has no sound to analyse.`)
    }
    const reader = timelineAudio()
    if (!reader) {
      return fail('这个宿主没有音频解码器：卡点分析要由桌面端窗口完成，这里只有文件。')
    }
    const bucket = Number(flags.get('bucket') ?? 0.01)
    const decoded = await reader(resolvedSource.path, {
      bucketSeconds: Number.isFinite(bucket) && bucket > 0 ? bucket : 0.01,
    })
    if (!decoded.ok) return fail(decoded.message)

    const readNumber = (flag: string, fallback: number): number => {
      const value = Number(flags.get(flag) ?? fallback)
      return Number.isFinite(value) ? value : fallback
    }
    let analysis: BeatAnalysis = analyzeBeats(decoded.levels.rms, {
      bucketSeconds: decoded.levels.bucketSeconds,
      sensitivity: readNumber('sensitivity', 0.5),
      minBpm: readNumber('min-bpm', 60),
      maxBpm: readNumber('max-bpm', 200),
    })

    // `--clip` maps source seconds onto the timeline, speed included — that is what a timeline needs.
    const clipId = (flags.get('clip') ?? '').trim()
    let clipName = ''
    if (clipId) {
      const wanted = timelineArgFlag(flags) ?? (cuts.length === 1 ? cuts[0]! : null)
      if (!wanted) {
        return fail('beats --clip needs a timeline: this conversation has more than one, so name one with --timeline.')
      }
      const resolvedCut = resolveTimelineArg(wanted, roots, cutsDir)
      if (!resolvedCut.ok) return fail(resolvedCut.error)
      let clipDoc: EditDocument
      try {
        clipDoc = readCut(canonicalTimelineTarget(resolvedCut.path))
      } catch (error) {
        return fail(`Could not read ${resolvedCut.path}: ${(error as Error).message}`)
      }
      const clip = findClip(clipDoc, clipId)
      if (!clip) return fail(`no clip ${clipId} in ${cutNameOf(canonicalTimelineTarget(resolvedCut.path))}`)
      analysis = clipBeatsOf(clip, analysis)
      clipName = clipId
    }

    const timebase = clipName ? 'timeline' : 'source'
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            source: resolvedSource.path,
            ...(clipName ? { clip: clipName } : {}),
            timebase,
            duration: analysis.duration,
            bpm: analysis.bpm,
            confidence: analysis.confidence,
            beats: analysis.beats,
            downbeats: analysis.downbeats,
            onsets: analysis.onsets,
          },
          null,
          2,
        ),
      )
    }

    const times = (values: number[]): string =>
      values.length ? values.map((value) => value.toFixed(3)).join(' ') : '—'
    const interval = analysis.bpm > 0 ? 60 / analysis.bpm : 0
    const pulse = analysis.bpm
      ? `${analysis.bpm} BPM (confidence ${(analysis.confidence * 100).toFixed(0)}%, ${interval.toFixed(3)}s apart)`
      : 'no steady pulse found — onsets only'
    return text(
      `${resolvedSource.path}${clipName ? ` · clip ${clipName}` : ''} — ${analysis.duration.toFixed(2)}s · ${pulse}\n` +
        `beats ${analysis.beats.length} · downbeats ${analysis.downbeats.length} · onsets ${analysis.onsets.length}\n` +
        `beats (${timebase} s): ${times(analysis.beats.map((beat) => beat.time))}\n` +
        `downbeats (${timebase} s): ${times(analysis.downbeats)}\n` +
        (clipName
          ? 'Times are timeline seconds — pass them to auto_edit (or cut_at).'
          : 'Times are source seconds — add --clip <id> to map them onto the timeline.'),
    )
  }

  // How loud a source is, the way broadcast delivery measures it: BS.1770 programme loudness and
  // true peak. The host decodes and measures (samples, not buckets); this door only reports.
  if (verb === 'loudness') {
    const src = (flags.get('src') ?? '').trim()
    if (!src) return fail('loudness needs --src <path> (absolute, or relative to the conversation’s own folder, e.g. assets/music.mp3).')
    const targetRaw = (flags.get('target') ?? '').trim()
    let target: number | undefined
    if (targetRaw !== '') {
      const value = Number(targetRaw)
      if (!Number.isFinite(value) || value < -40 || value > -5) {
        return fail('--target is an integrated loudness target in LUFS, between -40 and -5 (e.g. -14).')
      }
      target = value
    }
    const resolvedSource = resolveFilePath(src, roots)
    if (!resolvedSource.ok) return fail(resolvedSource.error)
    if (STILL.test(resolvedSource.path)) {
      return fail(`${resolvedSource.path} is a still image — it has no sound to measure.`)
    }
    const reader = timelineAudio()
    if (!reader) {
      return fail('这个宿主没有音频解码器：响度测量要由桌面端窗口完成，这里只有文件。')
    }
    const decoded = await reader(resolvedSource.path)
    if (!decoded.ok) return fail(decoded.message)
    const report = decoded.levels.loudness
    if (!report) {
      return fail('这个宿主的解码器只给出了电平包络，没有响度测量 — 请更新桌面端或服务端。')
    }
    const verdict = target !== undefined ? judgeLoudnessTarget(target, report.integratedLufs) : undefined
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            source: resolvedSource.path,
            ...report,
            ...(verdict
              ? {
                  target: verdict.target,
                  deviationLu: verdict.deviationLu,
                  withinTolerance: verdict.withinTolerance,
                }
              : {}),
          },
          null,
          2,
        ),
      )
    }
    const lu = (value: number | null): string => (value === null ? '—' : `${value.toFixed(1)} LUFS`)
    const verdictLine = verdict
      ? `Loudness target ${verdict.target} LUFS — ${
          verdict.deviationLu === null || verdict.measured === null
            ? 'nothing measurable to compare'
            : verdict.withinTolerance
              ? `on target (${verdict.measured.toFixed(1)} LUFS, within ±${LOUDNESS_TOLERANCE_LU} LU)`
              : `off by ${verdict.deviationLu > 0 ? '+' : ''}${verdict.deviationLu.toFixed(1)} LU (${verdict.measured.toFixed(1)} LUFS)`
        }`
      : ''
    if (report.integratedLufs === null) {
      return text(
        `${resolvedSource.path} — ${report.duration.toFixed(2)}s · no measurable loudness ` +
          '(silence, or shorter than one 400 ms block).' +
          (verdictLine ? `\n${verdictLine}` : ''),
      )
    }
    return text(
      `${resolvedSource.path} — ${report.duration.toFixed(2)}s · integrated ${lu(report.integratedLufs)} · ` +
        `true peak ${report.truePeakDbtp === null ? '—' : `${report.truePeakDbtp.toFixed(1)} dBTP`} · ` +
        `sample peak ${report.samplePeakDbfs === null ? '—' : `${report.samplePeakDbfs.toFixed(1)} dBFS`}\n` +
        `max momentary ${lu(report.maxMomentaryLufs)} · max short-term ${lu(report.maxShortTermLufs)} · ` +
        `loudness range ${report.loudnessRangeLu === null ? '—' : `${report.loudnessRangeLu.toFixed(1)} LU`}` +
        (verdictLine ? `\n${verdictLine}` : ''),
    )
  }

  // `export --status` answers about jobs, not about one cut: a render may have been started before
  // the folder changed, and asking "is it done?" must not require naming the timeline again.
  if (verb === 'export' && flags.has('status')) {
    const host = timelineExportHost()
    if (!host) {
      return fail('这个宿主没有渲染器：导出要由桌面端窗口来编码，这里只有文件。')
    }
    const wanted = (flags.get('status') ?? '').trim()
    if (wanted) {
      const job = host.status(wanted)
      // A job id is quotable, not public: another conversation's export is not this one's business.
      if (!job || job.sessionId !== ctx.sessionId) {
        return fail(
          `No export "${wanted}" here — it may have been pruned, or the app restarted. The file, if it was written, is still on disk.`,
        )
      }
      return text(describeExport(job))
    }
    const jobs = host.list(ctx.sessionId)
    if (jobs.length === 0) return text('This conversation has not started an export yet.')
    return text(jobs.map(describeExport).join('\n'))
  }

  // `export --cancel` stops a running encode. Scoped like `--status`: another conversation's job
  // is not this one's to stop.
  if (verb === 'export' && flags.has('cancel')) {
    const host = timelineExportHost()
    if (!host) {
      return fail('这个宿主没有渲染器：导出要由桌面端窗口来编码，这里只有文件。')
    }
    const wanted = (flags.get('cancel') ?? '').trim()
    if (!wanted) return fail('--cancel needs a job id (`export --status` lists them).')
    const job = host.status(wanted)
    if (!job || job.sessionId !== ctx.sessionId) {
      return fail(`No export "${wanted}" in this conversation.`)
    }
    if (job.status !== 'running' && job.status !== 'queued') {
      return fail(`${wanted} is already ${job.status} — there is nothing to cancel.`)
    }
    if (!host.cancel(wanted)) {
      return fail(`Could not stop ${wanted}; it may have just finished. Ask \`export --status ${wanted}\`.`)
    }
    return text(`Cancelling ${wanted}. Its partial file is removed; the timeline itself is untouched.`)
  }

  // Validate one timeline: structured, teachable issues instead of a thrown exception.
  if (verb === 'check') {
    let checkPath: string | null = null
    const namedCheck = timelineArgFlag(flags)
    if (namedCheck) {
      const resolved = resolveTimelineArg(namedCheck, roots, cutsDir)
      if (!resolved.ok) return fail(resolved.error)
      checkPath = canonicalTimelineTarget(resolved.path)
    } else if (cuts.length === 1) {
      checkPath = cuts[0]!
    } else if (cuts.length === 0) {
      return fail('This workspace has no timelines yet. Create one with `create --name 预告`.')
    } else {
      return fail(
        `This workspace has ${cuts.length} timelines — name one with --timeline <id>:\n${cuts
          .map((cut) => `  ${cutNameOf(cut)}`)
          .join('\n')}`,
      )
    }
    const report = await checkTimelineFile(checkPath)
    if (flags.has('render') && report.summary) {
      await renderCheckTimeline(report, checkPath, roots)
    }
    return text(flags.has('json') ? JSON.stringify(report, null, 2) : formatTimelineCheck(report))
  }

  // Make a timeline playable in a browser: validate its text source, place the runtime beside it,
  // and answer the path to open.
  if (verb === 'preview') {
    const runtimeSource = sharedTimelineRuntimePath(RUNTIME_FILENAME)
    if (!runtimeSource) {
      return fail('The timeline runtime bundle is missing from this build.')
    }
    const named = timelineArgFlag(flags)
    let target: string
    if (named) {
      const resolved = resolveTimelineArg(named, roots, cutsDir)
      if (!resolved.ok) return fail(resolved.error)
      target = canonicalTimelineTarget(resolved.path)
    } else {
      if (cuts.length === 0) return fail('This workspace has no timelines yet. Create one with `create --name 预告`.')
      if (cuts.length > 1) {
        return fail(`This workspace has ${cuts.length} timelines — name one with --timeline <id>:\n${cuts.map((candidate) => `  ${cutNameOf(candidate)}`).join('\n')}`)
      }
      target = cuts[0]!
    }

    if (!existsSync(target)) return fail(`No timeline at ${target}.`)
    if (!isBundleSourcePath(target)) {
      return fail(`${target} is not a timeline source — a timeline is a folder with ${SOURCE_FILENAME} inside.`)
    }
    const bundleDir = dirname(target)
    const html = readFileSync(target, 'utf8')
    const compiled = compileTimelineSource(html, {
      name: sourceTitleOf(html) ?? basename(bundleDir),
      motionComponents: readMotionComponents(bundleDir).components,
    })
    if (!compiled.ok) return fail(formatSourceIssues(target, compiled.issues))
    writeFileSync(join(bundleDir, RUNTIME_FILENAME), readFileSync(runtimeSource))
      const threeRuntimeSource = sharedTimelineRuntimePath('timeline-three.js')
    if (threeRuntimeSource) {
      writeFileSync(join(bundleDir, 'timeline-three.js'), readFileSync(threeRuntimeSource))
    }

    const fileUrl = pathToFileURL(target).href
    const hubBase = hubHttpBase()
    const httpUrl = hubBase
      ? `${hubBase}${HTML_PREVIEW_ROUTE_BASE}/${encodePreviewFolder(bundleDir)}/${SOURCE_FILENAME}`
      : null
    const craftOrigin = timelineCraftOriginFor(bundleDir)
    const craftUrl = craftOrigin ? `${craftOrigin}/${SOURCE_FILENAME}` : null
    const url = httpUrl ?? fileUrl
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            ok: true,
            source: target,
            runtime: join(bundleDir, RUNTIME_FILENAME),
            url,
            mode: httpUrl ? 'http' : 'file',
            ...(httpUrl ? { fileUrl } : {}),
            ...(craftUrl ? { craftUrl } : {}),
          },
          null,
          2,
        ),
      )
    }
    if (httpUrl || craftUrl) {
      const lines = ['Timeline preview — open this in a browser:']
      if (httpUrl) lines.push(`  ${httpUrl}`, 'Served by the hub on its own origin (sign in to the Web UI if it asks).')
      if (craftUrl) lines.push(`App browser: ${craftUrl}`)
      lines.push('Add #t=12.5 to open at that second.')
      return text(lines.join('\n'))
    }
    return text(
      `Timeline preview — open this in a browser:\n  ${target}\nFile URL: ${fileUrl}\nAdd #t=12.5 to open at that second. The page compiles the source and plays it with ${RUNTIME_FILENAME}.`,
    )
  }

  // Which cut: `--timeline` (id, or an absolute/session-relative path), or the only one there is.
  let path: string | null = null
  const named = timelineArgFlag(flags)
  if (named) {
    const resolved = resolveTimelineArg(named, roots, cutsDir)
    if (!resolved.ok) return fail(resolved.error)
    path = canonicalTimelineTarget(resolved.path)
  } else if (cuts.length === 1) {
    path = cuts[0]!
  } else if (cuts.length === 0) {
    return fail('This workspace has no timelines yet. Create one with `create --name 预告`.')
  } else {
    return fail(
      `This workspace has ${cuts.length} timelines — name one with --timeline <id>:\n${cuts
        .map((cut) => `  ${cutNameOf(cut)}`)
        .join('\n')}`,
    )
  }

  if (!existsSync(path)) return fail(`No timeline at ${path}.`)
  let doc: EditDocument
  try {
    doc = readCut(path)
  } catch (error) {
    return fail(`Could not read ${path}: ${(error as Error).message}`)
  }

  if (verb === 'state') {
    if (flags.has('json')) return text(JSON.stringify(doc, null, 2))
    return text(summarize(path, doc))
  }

  // The whole timeline as one contact sheet: sample frames through the host renderer, write the
  // JPEGs beside one self-contained HTML page. Same frames as `snapshot`, so what the agent reads
  // is what the panel shows.
  if (verb === 'storyboard') {
    const render = timelineSnapshot()
    if (!render) {
      return fail('这个宿主没有画面渲染器：分镜板要由桌面端窗口或渲染宿主来画，这里只有文件。')
    }
    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return fail('This timeline is empty — add a clip before asking for a storyboard.')
    }
    const total = durationOf(doc)
    const everyFlag = flags.get('every')
    let step: number
    if (everyFlag !== undefined) {
      step = Number(everyFlag)
      if (!Number.isFinite(step) || step <= 0) return fail('--every must be a positive number of seconds.')
    } else {
      step = total <= 8 ? 1 : Math.ceil(total / 8)
    }
    const fromFlag = flags.get('from')
    const toFlag = flags.get('to')
    const from = fromFlag === undefined ? 0 : Number(fromFlag)
    const to = toFlag === undefined ? total : Math.min(total, Number(toFlag))
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) {
      return fail('storyboard needs 0 <= --from < --to (seconds) within the timeline.')
    }
    const times: number[] = []
    for (let t = from; t < to - 1e-6; t += step) times.push(Math.round(t * 1000) / 1000)
    const last = Math.max(from, to - 1e-3)
    if (times.length === 0 || last - (times.at(-1) ?? 0) > 1e-3) times.push(Math.round(last * 1000) / 1000)
    if (times.length > 24) {
      return fail(`--every ${step}s gives ${times.length} frames; use a larger --every (at most 24 frames).`)
    }

    const outDir = join(cutsDir, 'frames', `${safeName(doc.name)}-storyboard`)
    mkdirSync(outDir, { recursive: true })
    const frames: { at: number; path: string }[] = []
    const warnings: string[] = []
    for (const [index, at] of times.entries()) {
      const framePath = join(outDir, `frame-${String(index + 1).padStart(2, '0')}-${at.toFixed(2)}s.jpg`)
      const result = await render({
        document: doc,
        at,
        outPath: framePath,
        maxEdge: 480,
        motionComponents: readMotionSources(dirname(path)),
        fontDirectory: join(cutsDir, 'fonts'),
        pathOf: (src) => {
          const resolved = resolveFilePath(src, roots)
          return resolved.ok ? resolved.path : sourcePath(src, roots.sessionDir)
        },
      })
      if (!result.ok) {
        warnings.push(`frame at ${at.toFixed(2)}s: ${result.message ?? 'could not be drawn'}`)
        continue
      }
      frames.push({ at, path: result.path ?? framePath })
      for (const warning of result.warnings ?? []) warnings.push(`${at.toFixed(2)}s: ${warning}`)
    }
    if (frames.length === 0) {
      return fail(`No storyboard frames could be drawn.${warnings.length ? `\n${warnings.join('\n')}` : ''}`)
    }

    const namedOut = (flags.get('out') ?? '').trim()
    let htmlPath: string
    if (namedOut) {
      const resolved = resolveFilePath(namedOut, roots)
      if (!resolved.ok) return fail(resolved.error)
      htmlPath = resolved.path
    } else {
      htmlPath = join(cutsDir, 'frames', `${safeName(doc.name)}-storyboard.html`)
    }
    mkdirSync(dirname(htmlPath), { recursive: true })
    writeFileSync(htmlPath, buildStoryboardHtml(doc, total, frames, htmlPath))

    if (flags.has('json')) {
      return text(JSON.stringify({ ok: true, name: doc.name, duration: total, html: htmlPath, frames, warnings }, null, 2))
    }
    const warningText = warnings.length ? `\nWarnings:\n${warnings.map((warning) => `  ${warning}`).join('\n')}` : ''
    return text(
      `Storyboard — ${frames.length} frame(s) every ${step}s of ${total.toFixed(2)}s → ${htmlPath}\nFrames: ${outDir}${warningText}`,
    )
  }

  // Measure picture change on the cut itself: frames come from the same renderer snapshot uses,
  // measured with the same code `recording_tool analyze` runs on a file — no export, no video file.
  if (verb === 'analyze') {
    const render = timelineSnapshot()
    if (!render) {
      return fail('这个宿主没有画面渲染器：分析要由桌面端窗口或渲染宿主来画，这里只有文件。')
    }
    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return fail('This timeline is empty — add a clip before analyzing it.')
    }
    const total = durationOf(doc)
    const from = flags.has('from') ? Number(flags.get('from')) : 0
    const to = flags.has('to') ? Math.min(total, Number(flags.get('to'))) : total
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) {
      return fail('analyze needs 0 <= --from < --to (seconds) within the timeline.')
    }
    const fpsFlag = flags.get('fps')
    const fps = fpsFlag === undefined ? MOTION_ANALYSIS_DEFAULT_FPS : Number(fpsFlag)
    if (!Number.isFinite(fps) || fps < 0.1 || fps > 10) {
      return fail('--fps must be between 0.1 and 10.')
    }
    const maxFlag = flags.get('max')
    const maxSamples = maxFlag === undefined ? MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES : Number(maxFlag)
    if (!Number.isFinite(maxSamples) || maxSamples < 10 || maxSamples > 1000) {
      return fail('--max must be between 10 and 1000 samples.')
    }
    const edgeFlag = flags.get('max-edge')
    const maxEdge = edgeFlag === undefined ? MOTION_ANALYSIS_DEFAULT_MAX_EDGE : Number(edgeFlag)
    if (!Number.isFinite(maxEdge) || maxEdge < 64 || maxEdge > 1024) {
      return fail('--max-edge must be between 64 and 1024 pixels.')
    }
    const thresholdFlag = flags.get('threshold')
    const threshold = thresholdFlag === undefined ? undefined : Number(thresholdFlag)
    if (threshold !== undefined && (!Number.isFinite(threshold) || threshold < 0.01 || threshold > 1)) {
      return fail('--threshold must be between 0.01 and 1.')
    }
    let result
    try {
      result = await analyzeTimelineMotion({
        render,
        document: doc,
        fromMs: Math.round(from * 1000),
        toMs: Math.round(to * 1000),
        fps,
        maxSamples,
        maxEdge,
        ...(threshold !== undefined ? { threshold } : {}),
        motionComponents: readMotionSources(dirname(path)),
        fontDirectory: join(cutsDir, 'fonts'),
        pathOf: (src) => {
          const resolved = resolveFilePath(src, roots)
          return resolved.ok ? resolved.path : sourcePath(src, roots.sessionDir)
        },
      })
    } catch (error) {
      return fail(`Could not analyze ${path}: ${(error as Error).message}`)
    }
    if (result.frames === 0) {
      return fail(
        `No frames could be drawn to analyze.${result.warnings.length ? `\n${result.warnings.join('\n')}` : ''}`,
      )
    }
    return text(
      JSON.stringify(
        {
          ok: true,
          name: doc.name,
          source: path,
          picture: { width: doc.settings.width, height: doc.settings.height },
          frameRate: doc.settings.frameRate,
          ...result.analysis,
          ...(result.warnings.length ? { warnings: result.warnings } : {}),
        },
        null,
        2,
      ),
    )
  }

  // One frame, drawn by the same compositor the preview and the export use — so what the agent
  // looks at is what the panel shows at that moment, not an approximation of it.
  if (verb === 'snapshot' || verb === 'poster') {
    const render = timelineSnapshot()
    if (!render) {
      return fail('这个宿主没有画面渲染器：快照要由桌面端窗口或渲染宿主来画，这里只有文件。')
    }
    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return fail('This timeline is empty — add a clip before asking to look at a frame.')
    }
    const clipFlag = (flags.get('clip') ?? '').trim()
    const edgeChoice = (flags.get('edge') ?? '').trim()
    if (edgeChoice && !clipFlag) return fail('--edge needs --clip <id>.')
    if (edgeChoice && edgeChoice !== 'first' && edgeChoice !== 'last') {
      return fail('--edge must be first or last.')
    }
    if (clipFlag && flags.has('at')) return fail('Use --at (timeline seconds) or --clip, not both.')
    const target = clipFlag ? findClip(doc, clipFlag) : null
    if (clipFlag && !target) return fail(`No clip ${clipFlag} in this timeline.`)
    const edge = target ? (edgeChoice === 'last' ? 'last' : 'first') : null
    // A clip's last frame is the one covering its final instant, so sample just inside the piece:
    // the composition only owns a moment while `time < start + duration`.
    const at = target
      ? edge === 'last'
        ? Math.max(target.start, target.start + target.duration - 1e-3)
        : target.start
      : flags.has('at')
        ? Number(flags.get('at'))
        : 0
    if (!Number.isFinite(at) || at < 0) {
      return fail('--at must be a non-negative number of seconds.')
    }
    // A moment past the end draws black, which reads as "my edit is broken" rather than "you asked
    // for a time the timeline does not have". Say which is which.
    const total = durationOf(doc)
    if (total > 0 && at >= total) {
      return fail(`This timeline is ${total.toFixed(2)}s long — ${at}s is past its end.`)
    }
    const edgeFlag = flags.get('max-edge')
    const maxEdge = edgeFlag === undefined ? undefined : Number(edgeFlag)
    if (maxEdge !== undefined && (!Number.isFinite(maxEdge) || maxEdge <= 0)) {
      return fail('--max-edge must be a positive number of pixels.')
    }

    const transparent = flags.has('transparent')
    const formatFlag = (flags.get('format') ?? '').trim().toLowerCase()
    const namedOut = (flags.get('out') ?? '').trim()
    const namedExtension = namedOut ? extname(namedOut).toLowerCase() : ''
    const extensionFormat =
      namedExtension === '.png'
        ? ('png' as const)
        : namedExtension === '.webp'
          ? ('webp' as const)
          : namedExtension === '.jpg' || namedExtension === '.jpeg'
            ? ('jpeg' as const)
            : null
    let snapshotFormat: 'jpeg' | 'png' | 'webp'
    if (formatFlag) {
      if (formatFlag === 'jpg' || formatFlag === 'jpeg') snapshotFormat = 'jpeg'
      else if (formatFlag === 'png') snapshotFormat = 'png'
      else if (formatFlag === 'webp') snapshotFormat = 'webp'
      else return fail('--format must be jpeg, png or webp.')
    } else if (extensionFormat) {
      // The output name picks the encoding when --format is not stated.
      snapshotFormat = extensionFormat
    } else {
      snapshotFormat = transparent ? 'png' : 'jpeg'
    }
    if (transparent && snapshotFormat === 'jpeg') {
      return fail(
        '--transparent keeps alpha — write a PNG or WebP (name the file .png/.webp, or pass --format png or webp), not JPEG.',
      )
    }
    if (formatFlag && extensionFormat && snapshotFormat !== extensionFormat) {
      const label = snapshotFormat === 'png' ? 'PNG' : snapshotFormat === 'webp' ? 'WebP' : 'JPEG'
      const expected = snapshotFormat === 'jpeg' ? '.jpg' : `.${snapshotFormat}`
      return fail(
        `--format ${snapshotFormat} writes a ${label} — name the file ${expected} or omit --out.`,
      )
    }
    let outPath: string
    if (namedOut) {
      const resolved = resolveFilePath(namedOut, roots)
      if (!resolved.ok) return fail(resolved.error)
      outPath = resolved.path
    } else {
      const extension = snapshotFormat === 'jpeg' ? 'jpg' : snapshotFormat
      outPath = join(
        cutsDir,
        'frames',
        target
          ? `${safeName(doc.name)}-${target.id}-${edge}.${extension}`
          : verb === 'poster'
            ? `${safeName(doc.name)}-poster-${at.toFixed(3)}.${extension}`
            : `${safeName(doc.name)}-${at.toFixed(3)}.${extension}`,
      )
    }

    const result = await render({
      document: doc,
      at,
      outPath,
      ...(maxEdge === undefined ? {} : { maxEdge }),
      ...(transparent ? { transparent: true } : {}),
      format: snapshotFormat,
      motionComponents: readMotionSources(dirname(path)),
      fontDirectory: join(cutsDir, 'fonts'),
      // A source is stored as an absolute path; a relative one in a hand-written or older cut
      // still resolves against the conversation's own folder.
      pathOf: (src) => {
        const resolved = resolveFilePath(src, roots)
        return resolved.ok ? resolved.path : sourcePath(src, roots.sessionDir)
      },
    })
    if (!result.ok) return fail(result.message ?? 'Could not draw that frame.')
    const gaps = result.warnings?.length
      ? `\nNote — the picture is missing these sources: ${result.warnings.join(' | ')}`
      : ''
    // The source moment is what makes an edge frame checkable: two files can look alike, but this
    // number says which instant of the material was actually drawn.
    const origin = target
      ? ` (${target.id} ${edge} frame, source ${clipSourceTime(target, Math.max(0, at - target.start)).toFixed(3)}s)`
      : ''
    const formatLabel = snapshotFormat === 'webp' ? 'WebP' : snapshotFormat.toUpperCase()
    const kind =
      snapshotFormat === 'jpeg' ? '' : `, ${transparent ? 'transparent ' : ''}${formatLabel}`
    return text(
      `Frame at ${at.toFixed(3)}s${origin} → ${result.path} (${result.width}×${result.height}${kind}). Read the file to look at it.${gaps}`,
    )
  }

  // Bake-to-clip: render the cut once and wrap the rendered file as a single clip in a new
  // timeline. Plain NLEs cannot replay grades, masks or keyframes; this hands them a clip whose
  // pixels and sound already contain the whole edit.
  if (verb === 'bake') {
    const host = timelineExportHost()
    if (!host) {
      return fail('这个宿主没有渲染器：烘焙要由桌面端窗口来编码，这里只有文件。')
    }
    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return fail('This timeline is empty — add a clip before baking.')
    }
    const total = durationOf(doc)
    const fromFlag = flags.get('from')
    const toFlag = flags.get('to')
    let bakeDoc = doc
    let range: { from: number; to: number } | null = null
    if (fromFlag !== undefined || toFlag !== undefined) {
      const from = fromFlag === undefined ? 0 : Number(fromFlag)
      const to = toFlag === undefined ? total : Number(toFlag)
      if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) {
        return fail('A bake range needs 0 <= --from < --to (seconds).')
      }
      if (from >= total) {
        return fail(`--from ${from}s is past the end of this timeline (${total.toFixed(2)}s).`)
      }
      const clippedTo = Math.min(to, total)
      bakeDoc = sliceDocument(doc, from, clippedTo)
      if (clipsOf(bakeDoc).length === 0 && itemsOf(bakeDoc).length === 0) {
        return fail(`That range (${from}s–${clippedTo.toFixed(2)}s) covers no clips or items.`)
      }
      range = { from, to: clippedTo }
    }

    const timelineName = (flags.get('name') ?? '').trim() || `${doc.name} (baked)`
    const timelineDir = join(cutsDir, slugify(timelineName) || safeName(timelineName))
    if (existsSync(timelineDir)) {
      return fail(`${timelineDir} already exists. Pick another --name, or edit that timeline.`)
    }
    const namedOut = (flags.get('out') ?? '').trim()
    let outPath: string
    if (namedOut) {
      const resolved = resolveFilePath(namedOut, roots)
      if (!resolved.ok) return fail(resolved.error)
      outPath = resolved.path
    } else {
      outPath = join(cutsDir, 'exports', `${safeName(doc.name)}-baked-${Date.now().toString(36)}.mp4`)
    }
    const extension = extname(outPath).toLowerCase()
    if (extension === '.mp3' || extension === '.m4a') {
      return fail('bake writes a picture file (mp4 or webm) — drop the audio-only extension.')
    }
    const container: ExportContainer = extension === '.webm' ? 'webm' : 'mp4'

    const job = host.start({
      sessionId: ctx.sessionId,
      document: bakeDoc,
      name: `${doc.name} (bake)`,
      outPath,
      container,
      motionComponents: readMotionSources(dirname(path)),
      fontDirectory: join(cutsDir, 'fonts'),
      pathOf: (src) => {
        const resolved = resolveFilePath(src, roots)
        return resolved.ok ? resolved.path : sourcePath(src, roots.sessionDir)
      },
      onFinished: (finished) => {
        const notify = ctx.notifyBackgroundResult
        const sourceFile = join(timelineDir, SOURCE_FILENAME)
        if (finished.status === 'completed') {
          try {
            const baked = bakeToClip(doc, {
              src: finished.outPath,
              ...(range ? { start: range.from, end: range.to } : {}),
              name: timelineName,
            })
            mkdirSync(timelineDir, { recursive: true })
            writeTimelineFile(sourceFile, baked)
            const runtimeFile = sharedTimelineRuntimePath(RUNTIME_FILENAME)
            if (runtimeFile) writeFileSync(join(timelineDir, RUNTIME_FILENAME), readFileSync(runtimeFile))
            const threeRuntimeFile = sharedTimelineRuntimePath('timeline-three.js')
            if (threeRuntimeFile) writeFileSync(join(timelineDir, 'timeline-three.js'), readFileSync(threeRuntimeFile))
          } catch (error) {
            notify?.(
              `[clip-export-failed] The bake of "${doc.name}" rendered ${finished.outPath}, but the new timeline could not be written: ${(error as Error).message}`,
            )
            return
          }
          notify?.(
            [
              `[clip-export-completed] The timeline you baked ("${finished.name}") has finished rendering.`,
              `Baked media: ${finished.outPath} (${finished.duration?.toFixed(1) ?? '?'}s).`,
              `New timeline: ${timelineName} → ${sourceFile} — one clip pointing at the baked file.`,
              'Tell the user both paths; the baked timeline can be handed to another NLE as-is.',
            ].join('\n'),
          )
          return
        }
        notify?.(
          finished.status === 'cancelled'
            ? `[clip-export-cancelled] The bake of "${doc.name}" was stopped, and no file or timeline was kept. Tell the user briefly.`
            : [
                `[clip-export-failed] The bake of "${doc.name}" did not finish: ${finished.message ?? 'no reason given'}.`,
                'Tell the user briefly; the timeline itself is untouched.',
              ].join('\n'),
        )
      },
    })
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            id: job.id,
            outPath: job.outPath,
            timeline: timelineDir,
            name: timelineName,
            ...(range ? { from: range.from, to: range.to } : {}),
          },
          null,
          2,
        ),
      )
    }
    return text(
      `Bake started: ${job.id} → ${outPath}. When it finishes, a new timeline "${timelineName}" will hold one clip pointing at the baked file (${join(timelineDir, SOURCE_FILENAME)}). It runs in the background — do not wait. Ask \`export --status ${job.id}\` for the result.`,
    )
  }

  // The finished film, as a job. Rendering takes minutes, so nothing here waits: `export` starts
  // it, `export --status` answers, and the host wakes the conversation when the file lands.
  if (verb === 'export') {
    const host = timelineExportHost()
    if (!host) {
      return fail('这个宿主没有渲染器：导出要由桌面端窗口来编码，这里只有文件。')
    }

    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return fail('This timeline is empty — add a clip before exporting.')
    }

    // A range export is the same renderer over a slice of the timeline: clips that cross the head move
    // their source window, and everything is placed from 0. The file therefore starts at `--from`.
    const total = durationOf(doc)
    const fromFlag = flags.get('from')
    const toFlag = flags.get('to')
    let exportDoc = doc
    let range: { from: number; to: number } | null = null
    if (fromFlag !== undefined || toFlag !== undefined) {
      const from = fromFlag === undefined ? 0 : Number(fromFlag)
      const to = toFlag === undefined ? total : Number(toFlag)
      if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) {
        return fail('An export range needs 0 <= --from < --to (seconds).')
      }
      if (from >= total) {
        return fail(`--from ${from}s is past the end of this timeline (${total.toFixed(2)}s).`)
      }
      const clippedTo = Math.min(to, total)
      exportDoc = sliceDocument(doc, from, clippedTo)
      if (clipsOf(exportDoc).length === 0 && itemsOf(exportDoc).length === 0) {
        return fail(`That range (${from}s–${clippedTo.toFixed(2)}s) covers no clips or items.`)
      }
      range = { from, to: clippedTo }
    }

    const namedOut = (flags.get('out') ?? '').trim()
    const namedExtension = namedOut ? extname(namedOut).toLowerCase() : ''
    const containerFlag = (flags.get('container') ?? '').trim().toLowerCase()
    let container: ExportContainer
    if (containerFlag) {
      if (
        containerFlag !== 'mp4' &&
        containerFlag !== 'webm' &&
        containerFlag !== 'mp3' &&
        containerFlag !== 'gif' &&
        containerFlag !== 'webp'
      ) {
        return fail('--container must be mp4, webm, mp3, gif or webp.')
      }
      container = containerFlag
    } else {
      // The name decides when no container is stated, so `--out draft.webm` needs no second flag.
      container =
        namedExtension === '.webm'
          ? 'webm'
          : namedExtension === '.mp3'
            ? 'mp3'
            : namedExtension === '.gif'
              ? 'gif'
              : namedExtension === '.webp'
                ? 'webp'
                : 'mp4'
    }
    // MP3 carries no picture, so it implies the sound-only render; so does naming the file `.m4a`.
    const audioOnly =
      flags.has('audio-only') || namedExtension === '.m4a' || container === 'mp3'
    if ((container === 'gif' || container === 'webp') && audioOnly) {
      return fail(`--container ${container} renders a picture; drop --audio-only.`)
    }
    const transparent = flags.has('transparent')
    if (transparent && (container === 'gif' || container === 'webp')) {
      return fail(
        `--container ${container} is already transparent — drop --transparent (it is for WebM alpha video).`,
      )
    }
    if (transparent && (container === 'mp4' || container === 'mp3')) {
      return fail(
        '--transparent keeps alpha — export with --container webm (VP9/VP8 alpha); MP4 has no alpha channel.',
      )
    }
    const transparentWebm = transparent && container === 'webm'
    // A sound-only render is MP4's `.m4a` unless MP3 was asked for. A WebM container has no such
    // name, and writing one into a `.m4a` would be a file whose name lies about its bytes.
    if (audioOnly && container === 'webm') container = 'mp4'
    const extension = container === 'mp3' ? 'mp3' : audioOnly ? 'm4a' : container

    // Delivery specs: one preset id, or a comma list for several files from one cut.
    const presetFlag = (flags.get('preset') ?? '').trim()
    const presetIds = presetFlag
      ? presetFlag
          .split(',')
          .map((id) => id.trim().toLowerCase())
          .filter(Boolean)
      : ['project']
    const presets = presetIds.map((id) => findExportPreset(id))
    const unknown = presetIds.filter((_, index) => !presets[index])
    if (unknown.length > 0) {
      return fail(
        `Unknown --preset ${unknown.join(', ')}. Choose one of: ${EXPORT_PRESETS.map(
          (preset) => preset.id,
        ).join(', ')}.`,
      )
    }
    if (audioOnly && presetIds.length > 1) {
      return fail('An audio-only render is one file — pass one --preset, or drop --preset.')
    }
    if (presetIds.length > 1 && namedOut) {
      return fail(
        '--out names one file; pass one --preset, or drop --out to get one file per preset.',
      )
    }

    // Explicit numbers win over the preset that carried them — the same rule the panel follows.
    const numeric = (name: string): number | undefined => {
      const raw = flags.get(name)
      if (raw === undefined || raw === '') return undefined
      const value = Number(raw)
      return Number.isFinite(value) ? value : NaN
    }
    const widthFlag = numeric('width')
    const heightFlag = numeric('height')
    const fpsFlag = numeric('fps')
    const bitrateFlag = numeric('bitrate')
    if (
      Number.isNaN(widthFlag) ||
      Number.isNaN(heightFlag) ||
      Number.isNaN(fpsFlag) ||
      Number.isNaN(bitrateFlag)
    ) {
      return fail('--width, --height, --fps and --bitrate take numbers.')
    }
    if (widthFlag !== undefined && widthFlag < 2) return fail('--width must be at least 2 pixels.')
    if (heightFlag !== undefined && heightFlag < 2) {
      return fail('--height must be at least 2 pixels.')
    }
    if (fpsFlag !== undefined && (fpsFlag < 1 || fpsFlag > 240)) {
      return fail('--fps must be between 1 and 240.')
    }
    if (bitrateFlag !== undefined && bitrateFlag <= 0) {
      return fail('--bitrate is in kbps and must be positive.')
    }
    const qualityFlag = (flags.get('quality') ?? '').trim().toLowerCase()
    if (
      qualityFlag &&
      qualityFlag !== 'low' &&
      qualityFlag !== 'medium' &&
      qualityFlag !== 'high' &&
      qualityFlag !== 'very-high'
    ) {
      return fail('--quality must be low, medium, high or very-high.')
    }
    const loudnessFlag = numeric('loudness')
    if (
      Number.isNaN(loudnessFlag) ||
      (loudnessFlag !== undefined && (loudnessFlag < -40 || loudnessFlag > -5))
    ) {
      return fail('--loudness is an integrated loudness target in LUFS, between -40 and -5 (e.g. -14).')
    }
    const overrides: ExportSettings = {
      ...(widthFlag !== undefined ? { width: widthFlag } : {}),
      ...(heightFlag !== undefined ? { height: heightFlag } : {}),
      ...(fpsFlag !== undefined ? { fps: fpsFlag } : {}),
      ...(bitrateFlag !== undefined ? { bitrate: Math.round(bitrateFlag * 1000) } : {}),
      ...(qualityFlag ? { quality: qualityFlag as ExportQuality } : {}),
      ...(loudnessFlag !== undefined ? { loudnessTarget: loudnessFlag } : {}),
    }

    let namedPath: string | null = null
    if (namedOut) {
      const resolved = resolveFilePath(namedOut, roots)
      if (!resolved.ok) return fail(resolved.error)
      namedPath = resolved.path
    }

    const span = range ? `, ${range.from.toFixed(2)}s–${range.to.toFixed(2)}s` : ''
    const started: Array<{ id: string; outPath: string; settings: ExportSettings }> = []
    for (const preset of presets as NonNullable<(typeof presets)[number]>[]) {
      const settings: ExportSettings = { ...preset.settings, ...overrides }
      const suffix = presets.length > 1 ? `-${preset.id}` : ''
      const outPath =
        namedPath ??
        join(cutsDir, 'exports', `${safeName(doc.name)}-${Date.now().toString(36)}${suffix}.${extension}`)

      const job = host.start({
        sessionId: ctx.sessionId,
        document: exportDoc,
        name: presets.length > 1 ? `${doc.name} · ${preset.label}` : doc.name,
        outPath,
        container,
        ...(audioOnly ? { audioOnly: true } : {}),
        ...(transparentWebm ? { transparent: true } : {}),
        options: settings,
        motionComponents: readMotionSources(dirname(path)),
        fontDirectory: join(cutsDir, 'fonts'),
        pathOf: (src) => {
          const resolved = resolveFilePath(src, roots)
          return resolved.ok ? resolved.path : sourcePath(src, roots.sessionDir)
        },
        // Read the getter when the job settles, not now: the callbacks registry is live.
        onFinished: (finished) => {
          const notify = ctx.notifyBackgroundResult
          if (!notify) return
          notify(
            finished.status === 'completed'
              ? [
                  `[clip-export-completed] The timeline you exported ("${finished.name}") has finished rendering.`,
                  `File: ${finished.outPath} (${finished.duration?.toFixed(1) ?? '?'}s of timeline, ${finished.container}).`,
                  ...(finished.loudness
                    ? [
                        `Sound: loudness target ${finished.loudness.target} LUFS, actual ${
                          finished.loudness.integratedLufs === null
                            ? '—'
                            : `${finished.loudness.integratedLufs.toFixed(1)} LUFS`
                        }${
                          finished.loudness.samplePeakDbfs === null
                            ? ''
                            : `, peak ${finished.loudness.samplePeakDbfs.toFixed(1)} dBFS`
                        }.`,
                      ]
                    : []),
                  'Tell the user the film is ready and where it is. Do not call export again.',
                ].join('\n')
              : finished.status === 'cancelled'
                ? `[clip-export-cancelled] The export of "${finished.name}" was stopped, and no file was kept. Tell the user briefly.`
                : [
                    `[clip-export-failed] The export of "${finished.name}" did not finish: ${finished.message ?? 'no reason given'}.`,
                    'Tell the user briefly; the timeline itself is untouched.',
                  ].join('\n'),
          )
        },
      })
      started.push({ id: job.id, outPath: job.outPath, settings })
    }

    const describe = (entry: (typeof started)[number]): string => {
      const output = resolveExportSettings(exportDoc, entry.settings)
      const what = audioOnly
        ? `sound only, ${container === 'mp3' ? 'mp3' : 'm4a'}${
            output.loudnessTarget !== undefined ? `, ${output.loudnessTarget} LUFS` : ''
          }`
        : `${output.width}×${output.height} @ ${output.fps}fps, ${container}${container === 'gif' || container === 'webp' || transparentWebm ? ' (transparent)' : ''}${
            entry.settings.bitrate !== undefined
              ? `, ${Math.round(entry.settings.bitrate / 1000)} kbps`
              : ''
          }${output.loudnessTarget !== undefined ? `, ${output.loudnessTarget} LUFS` : ''}`
      return `${entry.id} → ${entry.outPath} (${what}${span})`
    }

    if (started.length === 1) {
      const entry = started[0]!
      return text(
        `Rendering started: ${describe(entry)}. It runs in the background — do not ` +
          `wait. Ask \`export --status ${entry.id}\` for the result; the conversation is also woken when it lands.`,
      )
    }
    return text(
      `Rendering ${started.length} versions of this timeline:\n${started
        .map(describe)
        .join('\n')}\nThey run in the background — do not wait. Ask \`export --status <id>\` for ` +
        'each; the conversation is also woken as each lands.',
    )
  }

  // Subtitles out: the same overlays the panel shows, as SRT another tool can take.
  if (verb === 'subtitles') {
    const trackFlag = (flags.get('track') ?? '').trim()
    let subtitleTrack: string | undefined
    if (trackFlag) {
      const track = doc.tracks.find((candidate) => candidate.id === trackFlag)
      if (!track) return fail(`No track ${trackFlag} in this timeline.`)
      if (track.kind !== 'caption') {
        return fail(`${trackFlag} is a ${track.kind} track; subtitles live on caption tracks.`)
      }
      subtitleTrack = track.id
    }
    const cues = cuesFromOverlays(subtitleOverlaysOf(doc, subtitleTrack))
    if (cues.length === 0) {
      return text(
        subtitleTrack
          ? `Track ${subtitleTrack} has no subtitle overlays yet. Add them with add_subtitles, or import an .srt in the panel.`
          : 'This timeline has no subtitle overlays yet. Add them with add_subtitles (srt, path or cues), or import an .srt in the panel.',
      )
    }
    const requested = (flags.get('format') ?? '').trim().toLowerCase()
    if (requested && requested !== 'srt') {
      return fail('Subtitles are written as SRT; WebVTT is not produced. Drop --format, or pass srt.')
    }
    const out = (flags.get('out') ?? '').trim()
    if (out.toLowerCase().endsWith('.vtt')) {
      return fail('Subtitles are written as SRT — name the file .srt, or drop --out to print them.')
    }
    const body = formatSrt(cues)
    if (!out) return text(body)
    const resolved = resolveFilePath(out, roots)
    if (!resolved.ok) return fail(resolved.error)
    const target = resolved.path
    try {
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, body)
    } catch (error) {
      return fail(`Could not write ${resolved.path}: ${(error as Error).message}`)
    }
    return text(`Wrote ${cues.length} cue(s) as SRT from ${path} to ${resolved.path}.`)
  }

  // The timeline as FCPXML: the structure (timing, layers, sources) another editor can open.
  if (verb === 'fcpxml') {
    if (clipsOf(doc).length === 0) return text('This timeline has no clips to export yet.')
    const xml = toFcpxml(doc, {
      fileFor: (src) => {
        const resolved = resolveFilePath(src, roots)
        return resolved.ok ? resolved.path : sourcePath(src, roots.sessionDir)
      },
    })
    const out = (flags.get('out') ?? '').trim()
    if (!out) return text(xml)
    const resolved = resolveFilePath(out, roots)
    if (!resolved.ok) return fail(resolved.error)
    const target = resolved.path
    try {
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, xml)
    } catch (error) {
      return fail(`Could not write ${resolved.path}: ${(error as Error).message}`)
    }
    return text(
      `Wrote ${path} as FCPXML to ${resolved.path}. Picture, timing and layers travel; transitions, overlays and grades stay in the timeline source.\n${formatFidelity(timelineFidelity(doc))}`,
    )
  }

  // The timeline as a 剪映 / CapCut draft — the panel's "导出为剪映" button, for the agent. The draft
  // JSON is shared (`toJianyingDraft`); installing it (draft folder, scaffold, registration) is the
  // desktop's job, so this asks through the same host seam `snapshot` and `export` use.
  if (verb === 'jianying') {
    if (clipsOf(doc).length === 0) return text('This timeline has no clips to export yet.')
    const host = timelineJianyingHost()
    if (!host) {
      return fail('这个宿主没有剪映安装器：导出成剪映草稿要由桌面端完成，这里只有文件。')
    }
    const requestedFlavor = (flags.get('flavor') ?? 'jianying').trim().toLowerCase()
    if (requestedFlavor !== 'jianying' && requestedFlavor !== 'capcut') {
      return fail('--flavor must be jianying or capcut.')
    }
    const flavor = requestedFlavor as JianyingFlavor
    const appName = flavor === 'capcut' ? 'CapCut' : '剪映'
    const draftName = (flags.get('name') ?? '').trim() || doc.name
    const draft = toJianyingDraft(doc, { draftName, flavor })
    const result = await host({
      draftName,
      flavor,
      content: draft.content,
      meta: draft.meta,
      media: draft.media.map((file) => {
        const resolved = resolveFilePath(file.src, roots)
        return {
          srcPath: resolved.ok ? resolved.path : sourcePath(file.src, roots.sessionDir),
          destName: file.destName,
        }
      }),
    })
    if (!result.ok) return fail(result.message ?? `${appName}草稿写入失败。`)
    const fidelity = timelineFidelity(doc)
    if (flags.has('json')) {
      return text(JSON.stringify({ path: result.path, flavor, warnings: draft.warnings, fidelity }, null, 2))
    }
    const warnings = draft.warnings.length ? `\n${draft.warnings.join('\n')}` : ''
    return text(
      `Installed a ${appName} draft at ${result.path}. Restart ${appName} to see it in the draft list.${warnings}\n${formatFidelity(fidelity)}`,
    )
  }

  // 剪映专业版 OTIO exchange package (OTIOZ): content.otio + media/, imported from 剪映's
  // 「导入外部剪映草稿」. The timeline JSON is shared (`toJianyingOtio`); the ZIP is written here.
  if (verb === 'jianying-otio') {
    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return text('This timeline has no clips or text to export yet.')
    }
    const namedOut = (flags.get('out') ?? '').trim()
    let outPath: string
    if (namedOut) {
      const resolved = resolveFilePath(namedOut, roots)
      if (!resolved.ok) return fail(resolved.error)
      outPath = resolved.path
    } else {
      outPath = join(cutsDir, 'exports', `${safeName(doc.name)}.otioz`)
    }
    const requestedName = (flags.get('name') ?? '').trim()
    const pkg = toJianyingOtio(doc, requestedName ? { name: requestedName } : {})
    try {
      const media = pkg.media.map((file) => {
        const resolved = resolveFilePath(file.src, roots)
        const srcPath = resolved.ok ? resolved.path : sourcePath(file.src, roots.sessionDir)
        return { zipPath: file.zipPath, data: new Uint8Array(readFileSync(srcPath)) }
      })
      mkdirSync(dirname(outPath), { recursive: true })
      writeFileSync(outPath, buildOtioz(pkg.content, media))
    } catch (error) {
      return fail(`Could not write the 剪映 OTIO package to ${outPath}: ${(error as Error).message}`)
    }
    const fidelity = timelineFidelity(doc)
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            path: outPath,
            name: pkg.content.name,
            media: pkg.media.map((file) => file.zipPath),
            warnings: pkg.warnings,
            fidelity,
          },
          null,
          2,
        ),
      )
    }
    const warningText = pkg.warnings.length ? `\n${pkg.warnings.join('\n')}` : ''
    return text(
      `Wrote ${path} as a 剪映 OTIO package to ${outPath}. Open it in 剪映专业版 12.0.0+ (… → 导入外部剪映草稿).${warningText}\n${formatFidelity(fidelity)}`,
    )
  }

  // Every other verb returned above; `apply` is the only one left.
  const bundleDir = dirname(path)
  const opsValue = flags.get('ops')
  if (!opsValue) {
    return text(
      'apply needs --ops <json|@file>, e.g. ' +
        `--ops '[{"op":"move_clip","id":"clip-1","start":0}]'.\n\n${HELP}`,
    )
  }
  let ops: Array<Record<string, unknown>>
  try {
    const raw = opsValue.startsWith('@')
      ? (() => {
          // A quoted path (`@"C:\…\ops.json"`, or the tokenizer keeping the quotes on an argv
          // item) must not reach `resolveFilePath`, or an absolute path reads as relative.
          const named = opsValue.slice(1).trim().replace(/^(["'])([\s\S]*)\1$/, '$2')
          const resolved = resolveFilePath(named, roots)
          if (!resolved.ok) throw new Error(resolved.error)
          return readFileSync(resolved.path, 'utf8')
        })()
      : opsValue
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('--ops must be a non-empty JSON array')
    if (parsed.length > 50) throw new Error('a batch is at most 50 operations')
    ops = parsed as Array<Record<string, unknown>>
  } catch (error) {
    return fail(`Could not read --ops: ${(error as Error).message}`)
  }

  const stated = flags.has('expected-revision') ? Number(flags.get('expected-revision')) : doc.revision
  if (stated !== doc.revision) {
    return fail(`This timeline is at revision ${doc.revision}, not ${stated}. Read it again, then retry.`)
  }

  // A batch may add clips without saying how long they are. The host reads that from the
  // container, so it is asked once for the whole batch — and only for the sources that need it.
  const probed = new Map<string, number>()
  const probeErrors = new Map<string, string>()
  const unresolved = [
    ...new Set(
      ops
        .filter((op) => op.op === 'add_clip' && !(Number(op.duration) > 0))
        .map((op) => (typeof op.src === 'string' ? op.src : ''))
        .filter((src) => src.length > 0),
    ),
  ]
  const probe = timelineProbe()
  if (probe && unresolved.length) {
    const files: Array<{ path: string }> = []
    for (const src of unresolved) {
      const file = resolveTimelineMedia(src, roots, bundleDir)
      if (file.ok) files.push({ path: file.path })
    }
    if (files.length) {
      const infos = await probe(files.map((entry) => entry.path))
      for (const info of infos) {
        if (info.duration && info.duration > 0) probed.set(info.path, info.duration)
        else if (info.message) probeErrors.set(info.path, info.message)
      }
    }
  }

  /**
   * How long the material itself is, when the host can say. `null` means "unknown", and an unknown
   * source is let through: refusing a trim because a host has no probe would be worse than showing
   * the held edge frame in a snapshot.
   */
  const unknownSources = new Set<string>()
  const sourceLength = async (src: string): Promise<number | null> => {
    if (STILL.test(src)) return null
    const file = resolveTimelineMedia(src, roots, bundleDir)
    if (!file.ok) return null
    const known = probed.get(file.path)
    if (known !== undefined) return known
    if (unknownSources.has(file.path)) return null
    const host = timelineProbe()
    if (!host) return null
    const [info] = await host([file.path])
    if (info?.duration && info.duration > 0) {
      probed.set(file.path, info.duration)
      return info.duration
    }
    unknownSources.add(file.path)
    return null
  }

  // Applied on a copy: a batch lands whole or not at all, like every other write in this app.
  let next = doc
  // A change the batch made on the caller's behalf (a clamped transition length, say). The write
  // stands; saying so here is what keeps the reply honest about what the file now holds.
  const notes: string[] = []
  /** Which op threw, so the refusal names it instead of only its message. */
  let activeOp: { index: number; name: string } | null = null
  try {
    for (const [index, op] of ops.entries()) {
      activeOp = { index, name: typeof op.op === 'string' ? op.op : '?' }
      // A locked track refuses edits to its clips — the same rule the panel enforces. Changing
      // the track's own flags (`set_track`, `set_track_audio`, keyed by trackId) is still allowed,
      // so a track can always be unlocked.
      const targetId = typeof op.id === 'string' ? op.id : ''
      if (targetId) {
        const targetClip = findClip(next, targetId)
        const targetTrack = targetClip ? trackOfClip(next, targetClip.id) : undefined
        if (targetTrack?.locked) throw new Error(`track ${targetTrack.id} is locked (unlock it with set_track)`)
      }
      switch (op.op) {
        case 'add_track': {
          const kind =
            op.kind === 'audio'
              ? 'audio'
              : op.kind === 'video'
                ? 'video'
                : op.kind === 'caption'
                  ? 'caption'
                  : op.kind === 'text'
                    ? 'text'
                    : op.kind === 'graphics'
                      ? 'graphics'
                      : null
          if (!kind) {
            throw new Error('add_track needs kind: "video", "audio", "caption", "text" or "graphics"')
          }
          if (
            op.style !== undefined &&
            (op.style === null || typeof op.style !== 'object' || Array.isArray(op.style))
          ) {
            throw new Error('add_track.style must be a style object')
          }
          const language = typeof op.language === 'string' ? op.language.trim() : undefined
          let at: number | undefined
          if (op.index !== undefined) {
            const value = Number(op.index)
            if (!Number.isFinite(value) || value < 0) {
              throw new Error('add_track.index must be a 0-based position in the track stack')
            }
            at = Math.round(value)
          }
          checkTextStyle(op.style, 'add_track.style')
          const style = op.style && typeof op.style === 'object' ? (op.style as TextStyle) : undefined
          next = addTrack(next, kind, {
            ...(language ? { language } : {}),
            ...(style ? { style } : {}),
            ...(at === undefined ? {} : { index: at }),
          })
          break
        }
        case 'add_clip': {
          const src = typeof op.src === 'string' ? op.src : ''
          if (!src) throw new Error('add_clip needs a src (an absolute path, or relative to the timeline bundle)')
          const file = resolveTimelineMedia(src, roots, bundleDir)
          const inPoint = op.in === undefined ? 0 : Number(op.in)
          if (!Number.isFinite(inPoint) || inPoint < 0) throw new Error('add_clip.in must be >= 0')
          const startPoint = op.start === undefined ? undefined : Number(op.start)
          if (startPoint !== undefined && (!Number.isFinite(startPoint) || startPoint < 0)) {
            throw new Error('add_clip.start must be >= 0')
          }
          const stated = Number(op.duration)
          let duration: number | null = Number.isFinite(stated) && stated > 0 ? stated : null
          // The material's own length decides the window: an unstated duration is the rest of the
          // file after `in` (not the whole file), and a stated one may not ask for more than exists.
          const length = await sourceLength(src)
          if (duration === null) {
            if (length === null) {
              const why = file.ok ? probeErrors.get(file.path) : file.error
              throw new Error(
                why
                  ? `add_clip could not read how long ${src} is: ${why}`
                  : 'add_clip needs a duration in seconds — read it from the file before placing it',
              )
            }
            duration = length - inPoint
            if (duration < MIN_CLIP) {
              throw new Error(
                `add_clip.in ${inPoint.toFixed(2)}s is at or past the end of ${src} (${length.toFixed(2)}s)`,
              )
            }
          } else if (length !== null && inPoint + duration > length + SOURCE_SLACK) {
            throw new Error(
              `add_clip would run past the source: ${src} is ${length.toFixed(2)}s, but in ` +
                `${inPoint.toFixed(2)}s + ${duration.toFixed(2)}s needs ${(inPoint + duration).toFixed(2)}s`,
            )
          }
          const trackId = typeof op.trackId === 'string' ? op.trackId : undefined
          if (trackId && !next.tracks.some((track) => track.id === trackId)) {
            throw new Error(`no track ${trackId} in this timeline`)
          }
          const targetTrack = trackId ? next.tracks.find((track) => track.id === trackId) : undefined
          if (targetTrack && isItemTrackKind(targetTrack.kind)) {
            throw new Error(`track ${trackId} is a ${targetTrack.kind} track; media needs a video or audio track`)
          }
          if (targetTrack?.locked) {
            throw new Error(`track ${trackId} is locked (unlock it with set_track)`)
          }
          // A timeline stores an absolute path: `assets/a.mp4` is resolved once, here, not on every read.
          // A path the roots refuse is an error, never stored as written.
          if (!file.ok) throw new Error(file.error)
          next = addClip(next, {
            src: file.path,
            duration,
            in: inPoint,
            start: startPoint,
            ...(trackId ? { trackId } : {}),
            ...(Number.isFinite(Number(op.volume)) ? { volume: Number(op.volume) } : {}),
            ...(op.muted === true ? { muted: true } : {}),
            ...(Number.isFinite(Number(op.fadeIn)) ? { fadeIn: Number(op.fadeIn) } : {}),
            ...(Number.isFinite(Number(op.fadeOut)) ? { fadeOut: Number(op.fadeOut) } : {}),
          })
          break
        }
        case 'auto_edit': {
          const trackId = String(op.trackId ?? op.id ?? '')
          const track = next.tracks.find((candidate) => candidate.id === trackId)
          if (!track) throw new Error(`no track ${trackId} in this timeline (state lists them)`)
          if (track.kind !== 'video') {
            throw new Error(`auto_edit fills a video track; ${trackId} is an audio track`)
          }
          if (track.locked) throw new Error(`track ${trackId} is locked (unlock it with set_track)`)

          const mode = op.mode === 'downbeats' || op.mode === 'segments' ? op.mode : 'beats'
          const start = Number(op.start ?? 0)
          if (!Number.isFinite(start) || start < 0) throw new Error('auto_edit.start must be >= 0')

          // Beats are data the caller already has (`beats --json`), so this op takes them as
          // numbers or as the {time,strength} objects that command prints — no second decode.
          const beatPoints: BeatPoint[] = []
          if (Array.isArray(op.beats)) {
            op.beats.forEach((entry, index) => {
              if (typeof entry === 'number' && Number.isFinite(entry)) {
                beatPoints.push({ time: entry, strength: 1, index })
                return
              }
              if (!entry || typeof entry !== 'object') return
              const value = entry as Record<string, unknown>
              const time = Number(value.time)
              if (!Number.isFinite(time)) return
              const strength = Number(value.strength)
              beatPoints.push({ time, strength: Number.isFinite(strength) ? strength : 1, index })
            })
          }
          const downbeats = Array.isArray(op.downbeats)
            ? op.downbeats.map(Number).filter((time) => Number.isFinite(time))
            : []
          if (mode === 'downbeats' ? downbeats.length < 2 : beatPoints.length < 2) {
            throw new Error(
              mode === 'downbeats'
                ? 'auto_edit mode "downbeats" needs downbeats[...] — `beats --clip <id> --json` has them'
                : 'auto_edit needs beats[...] (numbers or {time,strength}) — `beats --clip <id> --json` has them',
            )
          }

          const sensitivity = Number(op.sensitivity ?? 0.5)
          const beatsPerCut = Number(op.beatsPerCut ?? 4)
          const cutPoints = cutPointsFromBeats(
            {
              bpm: Number(op.bpm) || 0,
              confidence: 0,
              duration: 0,
              onsets: [],
              beats: beatPoints,
              downbeats,
            },
            {
              mode,
              sensitivity: Number.isFinite(sensitivity) ? sensitivity : 0.5,
              beatsPerCut: Number.isFinite(beatsPerCut) ? beatsPerCut : 4,
              start,
            },
          )

          const listed: unknown[] = Array.isArray(op.sources)
            ? op.sources
            : typeof op.src === 'string'
              ? [op.src]
              : []
          if (listed.length === 0) {
            throw new Error('auto_edit needs sources[...] (absolute paths, relative paths, or {src,duration})')
          }
          const sources: ArrangeSource[] = []
          for (const entry of listed) {
            if (typeof entry === 'string') {
              const src = entry.trim()
              if (!src) continue
              const file = resolveTimelineMedia(src, roots, bundleDir)
              if (!file.ok) throw new Error(file.error)
              const length = await sourceLength(src)
              if (length === null || !(length > 0)) {
                throw new Error(
                  `auto_edit could not read how long ${src} is — pass {"src":"${src}","duration":<seconds>}`,
                )
              }
              sources.push({ src: file.path, duration: length })
              continue
            }
            if (entry && typeof entry === 'object') {
              const value = entry as Record<string, unknown>
              const src = typeof value.src === 'string' ? value.src.trim() : ''
              const duration = Number(value.duration)
              if (!src || !Number.isFinite(duration) || duration <= 0) continue
              const file = resolveTimelineMedia(src, roots, bundleDir)
              if (!file.ok) throw new Error(file.error)
              sources.push({ src: file.path, duration })
            }
          }
          if (sources.length === 0) throw new Error('auto_edit needs at least one source with a duration')

          const minClip = Number(op.minClipDuration ?? 0.3)
          const maxClip = Number(op.maxClipDuration ?? 10)
          const total = op.totalDuration === undefined ? undefined : Number(op.totalDuration)
          const plan = arrangeOnCutPoints({
            cutPoints,
            sources,
            minClipDuration: minClip > 0 ? minClip : 0.3,
            maxClipDuration: maxClip > 0 ? maxClip : 10,
            start,
            ...(total !== undefined && Number.isFinite(total) ? { totalDuration: total } : {}),
            inPoint: op.inPoint === 'hold' ? 'hold' : 'walk',
          })
          if (plan.clips.length === 0) {
            throw new Error(
              'auto_edit produced no clips — the beats are closer together than minClipDuration, or the sources are too short',
            )
          }

          if (op.replace !== false) {
            next = {
              ...next,
              tracks: next.tracks.map((candidate) =>
                candidate.id === trackId ? { ...candidate, clips: [] } : candidate,
              ),
            }
          }
          for (const clip of plan.clips) {
            next = addClip(next, {
              src: clip.src,
              start: clip.start,
              in: clip.in,
              duration: clip.duration,
              trackId,
            })
          }
          const span = plan.clips.reduce(
            (furthest, clip) => Math.max(furthest, clip.start + clip.duration),
            0,
          )
          notes.push(
            `auto_edit placed ${plan.clips.length} clip(s) on ${trackId} over ${span.toFixed(2)}s` +
              (plan.skipped ? `, dropping ${plan.skipped} cut point(s) closer than ${minClip}s` : '') +
              (plan.shortened ? `, shortening ${plan.shortened} clip(s) to fit the source` : '') +
              '.',
          )
          break
        }
        case 'move_clip': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const start = Number(op.start)
          if (!Number.isFinite(start) || start < 0) throw new Error('move_clip needs a start >= 0')
          next = moveClip(next, id, start)
          break
        }
        case 'trim_clip': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          const edge = op.head !== undefined || op.tail !== undefined
          if (edge && (op.in !== undefined || op.duration !== undefined)) {
            throw new Error('trim_clip takes head/tail (timeline seconds) or in/duration, not both')
          }
          if (edge) {
            const head = Number(op.head ?? 0)
            const tail = Number(op.tail ?? 0)
            if (!Number.isFinite(head) || head < 0) throw new Error('trim_clip.head must be >= 0')
            if (!Number.isFinite(tail) || tail < 0) throw new Error('trim_clip.tail must be >= 0')
            if (head + tail >= clip.duration - MIN_CLIP) {
              throw new Error(
                `trim_clip would leave ${id} shorter than ${MIN_CLIP}s — trim less from head/tail`,
              )
            }
            next = trimEdges(next, id, { head, tail })
            break
          }
          const change: { in?: number; duration?: number } = {}
          if (op.in !== undefined) {
            const value = Number(op.in)
            if (!Number.isFinite(value) || value < 0) throw new Error('trim_clip.in must be >= 0')
            change.in = value
          }
          if (op.duration !== undefined) {
            const value = Number(op.duration)
            if (!Number.isFinite(value) || value <= 0) throw new Error('trim_clip.duration must be > 0')
            change.duration = value
          }
          if (change.in === undefined && change.duration === undefined) {
            throw new Error('trim_clip needs head/tail, in, or duration')
          }
          // A window is `in` plus `duration × speed` seconds of material; asking for more than the
          // file holds would preview as a held last frame and export as a missing sample.
          if (!clip.freeze) {
            const length = await sourceLength(clip.src)
            if (length !== null) {
              const windowIn = change.in ?? clip.in
              const windowDuration = change.duration ?? clip.duration
              const need = windowIn + windowDuration * clipSpeed(clip)
              if (need > length + SOURCE_SLACK) {
                throw new Error(
                  `trim_clip would run past the source: ${clip.src} is ${length.toFixed(2)}s, but ` +
                    `in ${windowIn.toFixed(2)}s + ${windowDuration.toFixed(2)}s × ${clipSpeed(clip)}x ` +
                    `needs ${need.toFixed(2)}s`,
                )
              }
            }
          }
          next = trimClip(next, id, change)
          break
        }
        case 'split_clip': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const at = Number(op.at)
          if (!Number.isFinite(at) || at < 0) throw new Error('split_clip needs an `at` in seconds')
          const before = clipsOf(next).length
          next = splitClip(next, id, at)
          if (clipsOf(next).length === before) {
            throw new Error(`split_clip at ${at}s is not inside clip ${id}`)
          }
          break
        }
        case 'remove_clip': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = removeClip(next, id)
          break
        }
        case 'cut_at': {
          if (!Array.isArray(op.times) || op.times.length === 0) {
            throw new Error('cut_at needs times[...] in seconds (e.g. a beat grid)')
          }
          const times = op.times.map(Number).filter((time) => Number.isFinite(time) && time >= 0)
          if (times.length === 0) throw new Error('cut_at needs at least one time >= 0')
          const before = clipsOf(next).length
          next = cutAt(next, times)
          if (clipsOf(next).length === before) {
            throw new Error('cut_at found no clip spanning those times')
          }
          break
        }
        case 'add_overlay': {
          const raw = op.overlay
          if (!raw || typeof raw !== 'object') {
            throw new Error('add_overlay needs an overlay object (kind caption|text|media|motion|shape, start, duration; text, src, componentId or shape)')
          }
          const input = raw as Record<string, unknown>
          const templateId = typeof input.template === 'string' ? input.template : ''
          const template = templateId ? textTemplateOf(templateId) : undefined
          if (templateId && !template) {
            throw new Error(`unknown text template ${templateId} (${TEXT_TEMPLATE_IDS.join(', ')})`)
          }
          const { template: _template, ...rest } = input
          // A template supplies the look; anything stated beside it wins, so a caller can start
          // from a catalog entry and change one number.
          const overlay = template
            ? {
                ...rest,
                kind: 'text',
                text: typeof rest.text === 'string' ? rest.text : template.sample,
                box: rest.box ?? template.box,
                preset: rest.preset ?? template.preset,
                style: {
                  ...template.style,
                  ...(rest.style && typeof rest.style === 'object'
                    ? (rest.style as Record<string, unknown>)
                    : {}),
                },
                ...(rest.animation === undefined && template.animation
                  ? { animation: template.animation }
                  : {}),
              }
            : rest
          // A caller that names no kind gets the obvious one: a source is a picture-in-picture,
          // the subtitle preset is dialogue, anything else is a title.
          checkTextStyle(
            (overlay as { style?: unknown }).style,
            'add_overlay.overlay.style',
          )
          checkMotionParams(
            (overlay as { params?: unknown }).params,
            'add_overlay.overlay.params',
          )
          const statedKind = (overlay as { kind?: string }).kind
          if (!template && statedKind === undefined) {
            const source = (overlay as { src?: unknown }).src
            const component = (overlay as { componentId?: unknown }).componentId
            const preset = (overlay as { preset?: unknown }).preset
            const shape = (overlay as { shape?: unknown }).shape
            ;(overlay as { kind: string }).kind =
              typeof component === 'string' && component.trim()
                ? 'motion'
                : typeof source === 'string' && source.trim()
                  ? 'media'
                  : typeof shape === 'string' && shape.trim()
                    ? 'shape'
                    : preset === 'subtitle'
                      ? 'caption'
                      : 'text'
          }
          const statedTrackId =
            typeof (overlay as Record<string, unknown>).trackId === 'string'
              ? String((overlay as Record<string, unknown>).trackId).trim()
              : ''
          if (statedTrackId) {
            const track = next.tracks.find((candidate) => candidate.id === statedTrackId)
            if (!track) throw new Error(`no track ${statedTrackId} in this timeline`)
            const kind =
              (overlay as { kind?: string }).kind === 'media'
                ? 'media'
                : (overlay as { kind?: string }).kind === 'caption'
                  ? 'caption'
                  : (overlay as { kind?: string }).kind === 'motion'
                    ? 'motion'
                    : (overlay as { kind?: string }).kind === 'shape'
                      ? 'shape'
                      : 'text'
            if (!itemFitsTrack({ kind }, track.kind)) {
              throw new Error(
                `overlay kind ${kind} cannot sit on ${track.id} (${track.kind}); use a ${kind === 'media' || kind === 'motion' || kind === 'shape' ? 'graphics' : kind} track`,
              )
            }
          }
          next = appendOverlay(next, absoluteOverlaySource(overlay, roots, bundleDir))
          break
        }
        case 'add_subtitles': {
          let cues: SubtitleCue[] = []
          if (typeof op.srt === 'string') {
            cues = parseSrt(op.srt)
          } else if (typeof op.path === 'string' && op.path.trim()) {
            const resolved = resolveTimelineMedia(op.path.trim(), roots, bundleDir)
            if (!resolved.ok) throw new Error(resolved.error)
            cues = parseSrt(readFileSync(resolved.path, 'utf8'))
          } else if (Array.isArray(op.cues)) {
            cues = normalizeCues(op.cues)
          }
          if (cues.length === 0) {
            throw new Error(
              'add_subtitles needs srt text, a path to an .srt file, or cues[{start,end,text}] — and found no cues',
            )
          }
          const sourceClipId =
            typeof op.sourceClipId === 'string' ? op.sourceClipId.trim() : ''
          if (sourceClipId) {
            const target = findClip(next, sourceClipId)
            if (!target) {
              throw new Error(`add_subtitles.sourceClipId: no clip ${sourceClipId} in this timeline`)
            }
            const speed = Math.max(0.1, target.speed ?? 1)
            cues = cues.flatMap((cue) => {
              const from = Math.max(cue.start, target.in)
              const to = Math.min(cue.end, target.in + target.duration * speed)
              if (to - from <= 0.01) return []
              return [
                {
                  start: target.start + (from - target.in) / speed,
                  end: target.start + (to - target.in) / speed,
                  text: cue.text,
                },
              ]
            })
            if (cues.length === 0) {
              throw new Error(
                `add_subtitles.sourceClipId: no cue falls inside clip ${target.id}'s source window`,
              )
            }
          }
          const trackId = subtitleTrackId(next, op, true)
          const templateId = typeof op.template === 'string' ? op.template.trim() : ''
          const template = templateId ? textTemplateOf(templateId) : undefined
          if (templateId && !template) {
            throw new Error(`unknown text template ${templateId} (${TEXT_TEMPLATE_IDS.join(', ')})`)
          }
          const explicitStyle =
            op.style && typeof op.style === 'object' && !Array.isArray(op.style)
              ? (op.style as TextStyle)
              : undefined
          const style: TextStyle | undefined =
            template || explicitStyle
              ? { ...(template?.style ?? {}), ...(explicitStyle ?? {}) }
              : undefined
          checkTextStyle(style, 'add_subtitles.style')
          const extra = {
            ...(op.box && typeof op.box === 'object' && !Array.isArray(op.box)
              ? { box: op.box }
              : template?.box
                ? { box: template.box }
                : {}),
            ...(op.animation && typeof op.animation === 'object' && !Array.isArray(op.animation)
              ? { animation: op.animation }
              : template?.animation
                ? { animation: template.animation }
                : {}),
            ...(typeof op.opacity === 'number' ? { opacity: op.opacity } : {}),
          }
          for (const overlay of overlaysFromCues(cues, {
            ...(typeof op.preset === 'string'
              ? { preset: op.preset as TextPreset }
              : template?.preset
                ? { preset: template.preset }
                : {}),
            ...(style ? { style } : {}),
          })) {
            const merged = { ...overlay, ...extra }
            next = appendOverlay(next, trackId ? { ...merged, trackId } : merged)
          }
          break
        }
        case 'clear_subtitles': {
          const range = subtitleRange(next, op)
          const before = subtitleOverlaysOf(next, range.trackId).length
          if (before === 0) throw new Error('this timeline has no subtitle overlays to clear')
          next = clearSubtitles(next, range)
          if (subtitleOverlaysOf(next, range.trackId).length === before) {
            throw new Error('clear_subtitles found no subtitle starting inside that from/to range')
          }
          break
        }
        case 'shift_subtitles': {
          const range = subtitleRange(next, op)
          if (subtitleOverlaysOf(next, range.trackId).length === 0) {
            throw new Error('this timeline has no subtitle overlays to shift')
          }
          const by = Number(op.by)
          if (!Number.isFinite(by)) throw new Error('shift_subtitles needs `by` in seconds')
          next = shiftSubtitles(next, by, range)
          break
        }
        case 'replace_subtitle_text': {
          const trackId = subtitleTrackId(next, op)
          if (subtitleOverlaysOf(next, trackId).length === 0) {
            throw new Error('this timeline has no subtitle overlays to edit')
          }
          const find = typeof op.find === 'string' ? op.find : ''
          if (!find) throw new Error('replace_subtitle_text needs a non-empty `find`')
          next = replaceSubtitleText(
            next,
            find,
            typeof op.replace === 'string' ? op.replace : '',
            {
              ...(op.matchCase === true ? { matchCase: true } : {}),
              ...(op.wholeWords === true ? { wholeWords: true } : {}),
              ...(trackId !== undefined ? { trackId } : {}),
            },
          )
          break
        }
        case 'dedupe_subtitles': {
          const trackId = subtitleTrackId(next, op)
          if (subtitleOverlaysOf(next, trackId).length === 0) {
            throw new Error('this timeline has no subtitle overlays to dedupe')
          }
          const window = op.window === undefined ? 0.02 : Number(op.window)
          if (!Number.isFinite(window) || window < 0) {
            throw new Error('dedupe_subtitles.window must be >= 0')
          }
          next = dedupeSubtitles(next, window, trackId !== undefined ? { trackId } : {})
          break
        }
        case 'style_subtitles': {
          const range = subtitleRange(next, op)
          if (subtitleOverlaysOf(next, range.trackId).length === 0) {
            throw new Error('this timeline has no subtitle overlays to style')
          }
          if (!op.style || typeof op.style !== 'object') {
            throw new Error('style_subtitles needs a style object')
          }
          if (op.preset !== undefined && !isTextPreset(op.preset)) {
            throw new Error(`style_subtitles.preset must be one of ${Object.keys(TEXT_PRESETS).join(', ')}`)
          }
          checkTextStyle(op.style, 'style_subtitles.style')
          next = styleSubtitles(next, op.style as TextStyle, {
            ...(op.preset === undefined ? {} : { preset: op.preset }),
            range,
          })
          break
        }
        case 'update_overlay': {
          const id = String(op.id ?? '')
          const existing = findOverlay(next, id)
          if (!existing) throw new Error(`no overlay ${id} in this timeline`)
          const change = op.change
          if (!change || typeof change !== 'object') throw new Error('update_overlay needs a change object')
          const changeRecord = change as Record<string, unknown>
          // A motion overlay's params merge by key so callers can patch one value.
          const mergedChange =
            existing.kind === 'motion' && changeRecord.params && typeof changeRecord.params === 'object' && !Array.isArray(changeRecord.params)
              ? {
                  ...changeRecord,
                  params: {
                    ...(existing.params ?? {}),
                    ...(changeRecord.params as Record<string, MotionParamValue>),
                  },
                }
              : changeRecord
          const merged = normalizeOverlay(
            { ...existing, ...mergedChange, id },
            itemsOf(next).indexOf(existing),
          )
          if (!merged) throw new Error('update_overlay produced an invalid overlay')
          checkTextStyle(merged.style, 'update_overlay.style')
          checkMotionParams(merged.params, 'update_overlay.change.params')
          const trackIdChange =
            typeof (change as Record<string, unknown>).trackId === 'string'
              ? String((change as Record<string, unknown>).trackId).trim()
              : undefined
          if (trackIdChange !== undefined) {
            const track = next.tracks.find((candidate) => candidate.id === trackIdChange)
            if (!track) throw new Error(`no track ${trackIdChange} in this timeline`)
            if (!itemFitsTrack(merged, track.kind)) {
              throw new Error(`overlay ${id} cannot sit on ${track.id} (${track.kind})`)
            }
          }
          const sourceTrack = next.tracks.find((candidate) =>
            candidate.items.some((item) => item.id === id),
          )
          const destinationTrackId = trackIdChange ?? sourceTrack?.id
          if (destinationTrackId) {
            const conflict = overlaySlotConflict(
              next,
              destinationTrackId,
              merged.start,
              merged.duration,
              new Set([id]),
            )
            if (conflict) throw new Error(conflict)
          }
          next = updateOverlay(next, id, {
            ...absoluteOverlaySource(merged, roots, bundleDir),
            ...(trackIdChange !== undefined ? { trackId: trackIdChange } : {}),
          })
          break
        }
        case 'move_overlay': {
          const id = String(op.id ?? '')
          const overlay = findOverlay(next, id)
          if (!overlay) throw new Error(`no overlay ${id} in this timeline`)
          const trackId = String(op.trackId ?? '')
          const track = next.tracks.find((candidate) => candidate.id === trackId)
          if (!track) throw new Error(`no track ${trackId} in this timeline`)
          if (!itemFitsTrack(overlay, track.kind)) {
            throw new Error(`overlay ${id} (${overlay.kind}) cannot sit on ${track.id} (${track.kind})`)
          }
          const conflict = overlaySlotConflict(
            next,
            track.id,
            overlay.start,
            overlay.duration,
            new Set([id]),
          )
          if (conflict) throw new Error(conflict)
          next = updateOverlay(next, id, { trackId: track.id })
          break
        }
        case 'remove_overlay': {
          const id = String(op.id ?? '')
          if (!findOverlay(next, id)) throw new Error(`no overlay ${id} in this timeline`)
          next = removeOverlay(next, id)
          break
        }
        case 'set_audio': {
          const id = String(op.id ?? '')
          const change: { volume?: number; muted?: boolean } = {}
          if (op.volume !== undefined) {
            const value = Number(op.volume)
            if (!Number.isFinite(value) || value < 0 || value > 1) {
              throw new Error('set_audio.volume must be between 0 and 1')
            }
            change.volume = value
          }
          if (typeof op.muted === 'boolean') change.muted = op.muted
          if (Object.keys(change).length === 0) throw new Error('set_audio needs volume (0..1) or muted')
          if (findClip(next, id)) {
            next = setClipAudio(next, id, change)
            break
          }
          const overlay = findOverlay(next, id)
          if (!overlay) throw new Error(`no clip or overlay ${id} in this timeline`)
          if (overlay.kind !== 'media') throw new Error(`overlay ${id} has no sound`)
          next = updateOverlay(next, id, change)
          break
        }
        case 'detach_audio': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const after = detachAudio(next, id)
          if (after === next) {
            throw new Error(`clip ${id} is already a sound clip, or its sound is already on a sound track`)
          }
          next = after
          break
        }
        case 'set_fade': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const change: { fadeIn?: number; fadeOut?: number } = {}
          for (const key of ['fadeIn', 'fadeOut'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value) || value < 0) throw new Error(`set_fade.${key} must be >= 0`)
            change[key] = value
          }
          if (Object.keys(change).length === 0) throw new Error('set_fade needs fadeIn or fadeOut')
          next = setClipFade(next, id, change)
          break
        }
        case 'set_track_audio': {
          const trackId = String(op.trackId ?? '')
          const track = next.tracks.find((candidate) => candidate.id === trackId)
          if (!track) throw new Error(`no track ${trackId} in this timeline`)
          if (isItemTrackKind(track.kind)) {
            throw new Error(`${trackId} is a ${track.kind} track; mute, solo, volume and fades belong to sound tracks`)
          }
          const change: {
            muted?: boolean
            solo?: boolean
            volume?: number
            fade?: { fadeIn?: number; fadeOut?: number }
          } = {}
          if (typeof op.muted === 'boolean') change.muted = op.muted
          if (typeof op.solo === 'boolean') change.solo = op.solo
          if (op.volume !== undefined) {
            const value = Number(op.volume)
            if (!Number.isFinite(value) || value < 0 || value > 1) {
              throw new Error('set_track_audio.volume must be between 0 and 1')
            }
            change.volume = value
          }
          const fade: { fadeIn?: number; fadeOut?: number } = {}
          for (const key of ['fadeIn', 'fadeOut'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value) || value < 0) {
              throw new Error(`set_track_audio.${key} must be >= 0`)
            }
            fade[key] = value
          }
          if (Object.keys(fade).length > 0) change.fade = fade
          if (Object.keys(change).length === 0) {
            throw new Error('set_track_audio needs muted, solo, volume, fadeIn or fadeOut')
          }
          next = setTrackAudio(next, trackId, change)
          break
        }
        case 'set_track': {
          const trackId = String(op.trackId ?? op.id ?? '')
          if (!next.tracks.some((track) => track.id === trackId)) throw new Error(`no track ${trackId} in this timeline`)
          const change: {
            locked?: boolean
            hidden?: boolean
            muted?: boolean
            solo?: boolean
            language?: string | null
            style?: TextStyle | null
          } = {}
          if (op.language !== undefined) {
            change.language = op.language === null ? null : String(op.language)
          }
          if (op.style !== undefined) {
            if (op.style === null) {
              change.style = null
            } else if (typeof op.style === 'object' && !Array.isArray(op.style)) {
              checkTextStyle(op.style, 'set_track.style')
              change.style = op.style as TextStyle
            } else {
              throw new Error('set_track.style must be a style object or null')
            }
          }
          for (const key of ['locked', 'hidden', 'muted', 'solo'] as const) {
            if (typeof op[key] === 'boolean') change[key] = op[key] as boolean
          }
          if (Object.keys(change).length === 0) {
            throw new Error('set_track needs a language, style, locked, hidden, muted or solo')
          }
          next = setTrack(next, trackId, change)
          break
        }
        case 'remove_track': {
          const trackId = String(op.trackId ?? op.id ?? '')
          const track = next.tracks.find((item) => item.id === trackId)
          if (!track) throw new Error(`no track ${trackId} in this timeline`)
          if (
            track.kind === 'video' &&
            next.tracks.filter((item) => item.kind === 'video').length === 1 &&
            track.clips.length > 0
          ) {
            throw new Error(
              `track ${trackId} is this timeline's only video track and still holds clips — move or remove them first`,
            )
          }
          next = removeTrack(next, trackId)
          break
        }
        case 'move_track': {
          const trackId = String(op.trackId ?? op.id ?? '')
          if (!next.tracks.some((track) => track.id === trackId)) throw new Error(`no track ${trackId} in this timeline`)
          const index = Number(op.index)
          if (!Number.isFinite(index)) throw new Error('move_track needs an index (0-based, in the track stack)')
          next = moveTrack(next, trackId, index)
          break
        }
        case 'set_automation': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          if (!Array.isArray(op.points)) throw new Error('set_automation needs points[{time,value}]')
          const points: Array<{ time: number; value: number }> = []
          for (const entry of op.points) {
            if (!entry || typeof entry !== 'object') continue
            const value = entry as Record<string, unknown>
            const time = Number(value.time)
            const gain = Number(value.value)
            if (!Number.isFinite(time) || !Number.isFinite(gain) || time < 0) {
              throw new Error('set_automation points need time >= 0 and value between 0 and 1')
            }
            points.push({ time, value: gain })
          }
          next = setClipAutomation(next, id, points)
          break
        }
        case 'apply_ducking': {
          const id = String(op.id ?? op.clipId ?? '')
          const target = id ? findClip(next, id) : undefined
          if (!target) throw new Error(`no clip ${id} in this timeline`)
          const sourceTrackId = String(op.sourceTrackId ?? '')
          const sourceTrack = next.tracks.find((track) => track.id === sourceTrackId)
          if (!sourceTrack) throw new Error(`no track ${sourceTrackId} in this timeline`)
          if (trackOfClip(next, id)?.id === sourceTrackId) {
            throw new Error('a clip cannot duck itself — name another track as the trigger')
          }
          const preset = typeof op.preset === 'string' ? op.preset : undefined
          if (preset && !(preset in DUCKING_PRESETS)) {
            throw new Error(`apply_ducking.preset must be one of ${Object.keys(DUCKING_PRESETS).join(', ')}`)
          }
          const settings: DuckingAmounts = {
            ...(preset ? DUCKING_PRESETS[preset as DuckingPreset].settings : DEFAULT_DUCKING),
          }
          for (const key of ['threshold', 'reduction', 'attack', 'release', 'holdTime'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`apply_ducking.${key} must be a number`)
            settings[key] = value
          }
          const reader = timelineAudio()
          if (!reader) throw new Error('这个宿主没有音频解码器：ducking 要分析触发轨的声音，只有桌面端窗口能听。')
          const bucketSeconds = 0.02
          const count = Math.max(1, Math.ceil(target.duration / bucketSeconds))
          const peaks = new Float32Array(count)
          let heard = false
          // The trigger track's own clips supply the level, at the same 50 ticks a second the panel
          // uses, so the keyframe envelope is the one a person would get from the same button.
          for (const clip of sourceTrack.clips) {
            const overlapStart = Math.max(clip.start, target.start)
            const overlapEnd = Math.min(clip.start + clip.duration, target.start + target.duration)
            if (overlapEnd <= overlapStart) continue
            const decoded = await reader(sourcePath(clip.src, roots.sessionDir), {
              bucketSeconds: 0.01,
            })
            if (!decoded.ok) continue
            heard = true
            const levels = decoded.levels
            const gain = clipVolume(clip)
            const span = Math.max(1e-6, levels.duration)
            for (let index = 0; index < count; index += 1) {
              const time = target.start + index * bucketSeconds
              if (time < overlapStart || time >= overlapEnd) continue
              const at = clip.in + (time - clip.start)
              const bucket = Math.min(
                levels.rms.length - 1,
                Math.max(0, Math.floor((at / span) * levels.rms.length)),
              )
              const level = (levels.rms[bucket] ?? 0) * gain
              if (level > peaks[index]!) peaks[index] = level
            }
          }
          if (!heard) throw new Error('the trigger track has no readable sound to analyse')
          const points = duckingEnvelope({
            peaks,
            bucketSeconds,
            duration: target.duration,
            settings,
          })
          if (points.length === 0) {
            throw new Error(
              'no speech crossed the ducking threshold — lower threshold, or try another preset',
            )
          }
          next = setClipDucking(next, id, { sourceTrackId, ...settings }, points)
          break
        }
        case 'cut_on_beats': {
          const id = String(op.id ?? op.clipId ?? '')
          const clip = id ? findClip(next, id) : undefined
          if (!clip) throw new Error('cut_on_beats needs clipId so the beat grid can be mapped onto the timeline')
          const rawSrc = typeof op.src === 'string' && op.src.trim() ? op.src.trim() : clip.src
          const file = resolveTimelineMedia(rawSrc, roots, bundleDir)
          if (!file.ok) throw new Error(file.error)
          const reader = timelineAudio()
          if (!reader) throw new Error('这个宿主没有音频解码器：卡点切割要由桌面端窗口分析声音。')
          const decoded = await reader(file.path, { bucketSeconds: 0.01 })
          if (!decoded.ok) throw new Error(decoded.message)
          const mode = typeof op.mode === 'string' ? op.mode : 'beats'
          if (mode !== 'beats' && mode !== 'downbeats' && mode !== 'onsets') {
            throw new Error('cut_on_beats.mode must be beats, downbeats or onsets')
          }
          const analysis = clipBeatsOf(
            clip,
            analyzeBeats(decoded.levels.rms, { bucketSeconds: decoded.levels.bucketSeconds }),
          )
          const times =
            mode === 'downbeats'
              ? analysis.downbeats
              : mode === 'onsets'
                ? analysis.onsets
                : analysis.beats.map((beat) => beat.time)
          if (times.length === 0) throw new Error('no beats or onsets were found in that source')
          next = cutAt(next, times)
          break
        }
        case 'clear_ducking': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = clearClipDucking(next, id)
          break
        }
        case 'set_transform': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const change: Partial<ClipTransform> & { opacity?: number } = {}
          for (const key of ['x', 'y', 'scale', 'rotation', 'radius', 'opacity'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_transform.${key} must be a number`)
            change[key] = value
          }
          if (op.flipX !== undefined) change.flipX = op.flipX === true
          if (Object.keys(change).length === 0) {
            throw new Error('set_transform needs x, y, scale, rotation, radius, opacity or flipX')
          }
          next = setClipTransform(next, id, change)
          break
        }
        case 'set_keyframes': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          const raw = Array.isArray(op.keyframes) ? op.keyframes : []
          if (raw.length === 0) {
            throw new Error('set_keyframes needs at least one keyframe; use clear_keyframes to remove them')
          }
          if (raw.length > 50) throw new Error('a clip takes at most 50 placement keyframes')
          const frames: TransformKeyframe[] = raw.map((entry, index) => {
            const value = (entry ?? {}) as Record<string, unknown>
            const time = Number(value.time)
            if (!Number.isFinite(time) || time < 0) {
              throw new Error(`keyframe ${index} needs a time in seconds >= 0`)
            }
            const transform: Partial<ClipTransform> = {}
            const transformValue =
              value.transform && typeof value.transform === 'object'
                ? (value.transform as Record<string, unknown>)
                : {}
            for (const key of ['x', 'y', 'scale', 'rotation', 'radius'] as const) {
              const field = transformValue[key]
              if (field === undefined) continue
              const parsed = Number(field)
              if (!Number.isFinite(parsed)) throw new Error(`keyframe ${index}.${key} must be a number`)
              transform[key] = parsed
            }
            const opacityValue = value.opacity
            if (opacityValue !== undefined && !Number.isFinite(Number(opacityValue))) {
              throw new Error(`keyframe ${index}.opacity must be a number between 0 and 1`)
            }
            const easing = value.easing
            if (easing !== undefined && !isKeyframeEasing(easing)) {
              throw new Error(
                `keyframe ${index}.easing must be linear, ease-in, ease-out or ease-in-out`,
              )
            }
            return {
              // Clamped to the clip by `setClipKeyframes`, which knows its duration.
              time,
              transform: { ...NEUTRAL_TRANSFORM, ...transform },
              ...(opacityValue === undefined ? {} : { opacity: Number(opacityValue) }),
              ...(isKeyframeEasing(easing) ? { easing } : {}),
            }
          })
          next = setClipKeyframes(next, id, frames)
          break
        }
        case 'clear_keyframes': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = setClipKeyframes(next, id, null)
          break
        }
        case 'set_crop': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          if (op.clear === true) {
            next = setClipCrop(next, id, null)
            break
          }
          const change: Partial<CropRect> = {}
          for (const key of ['x', 'y', 'w', 'h'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_crop.${key} must be a number between 0 and 1`)
            change[key] = value
          }
          if (Object.keys(change).length === 0) {
            throw new Error('set_crop needs x, y, w, h or clear')
          }
          next = setClipCrop(next, id, change)
          break
        }
        case 'set_blend_mode': {
          const id = String(op.id ?? '')
          const rawMode = String(op.mode ?? op.blend ?? '').trim().toLowerCase()
          if (rawMode !== 'normal' && !isBlendMode(rawMode)) {
            throw new Error(`set_blend_mode.mode must be one of: ${Object.keys(BLEND_MODES).join(', ')}`)
          }
          const mode: BlendMode | undefined = rawMode === 'normal' ? undefined : (rawMode as BlendMode)
          if (findClip(next, id)) {
            next = setClipBlendMode(next, id, mode)
            break
          }
          if (findOverlay(next, id)) {
            next = updateOverlay(next, id, { blendMode: mode })
            break
          }
          throw new Error(`no clip or overlay ${id} in this timeline`)
        }
        case 'add_clip_take': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const src = typeof op.src === 'string' ? op.src.trim() : ''
          if (!src) throw new Error('add_clip_take needs src')
          const resolved = resolveTimelineMedia(src, roots, bundleDir)
          if (!resolved.ok) throw new Error(resolved.error)
          next = addClipTake(next, id, resolved.path)
          break
        }
        case 'set_clip_take': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const src = typeof op.src === 'string' ? op.src.trim() : ''
          if (!src) throw new Error('set_clip_take needs src')
          const resolved = resolveTimelineMedia(src, roots, bundleDir)
          if (!resolved.ok) throw new Error(resolved.error)
          next = setClipTake(next, id, resolved.path)
          break
        }
        case 'remove_clip_take': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const src = typeof op.src === 'string' ? op.src.trim() : ''
          if (!src) throw new Error('remove_clip_take needs src')
          const resolved = resolveTimelineMedia(src, roots, bundleDir)
          if (!resolved.ok) throw new Error(resolved.error)
          next = removeClipTake(next, id, resolved.path)
          break
        }
        case 'set_generation': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          if (op.generation === null || op.clear === true) {
            next = setClipGeneration(next, id, null)
            break
          }
          const source =
            op.generation && typeof op.generation === 'object' && !Array.isArray(op.generation)
              ? (op.generation as Record<string, unknown>)
              : op
          const generation: ClipGeneration = {}
          if (typeof source.prompt === 'string') generation.prompt = source.prompt
          if (typeof source.model === 'string') generation.model = source.model
          if (source.params !== undefined) {
            if (!source.params || typeof source.params !== 'object' || Array.isArray(source.params)) {
              throw new Error('set_generation.params must be a JSON object')
            }
            generation.params = source.params as Record<string, unknown>
          }
          if (source.references !== undefined) {
            if (
              !Array.isArray(source.references) ||
              !source.references.every((entry) => typeof entry === 'string')
            ) {
              throw new Error('set_generation.references must be an array of source paths')
            }
            generation.references = (source.references as string[]).map((entry) => {
              const trimmed = entry.trim()
              if (!trimmed) return ''
              const resolved = resolveTimelineMedia(trimmed, roots, bundleDir)
              if (!resolved.ok) throw new Error(resolved.error)
              return resolved.path
            }).filter(Boolean)
          }
          if (Object.keys(generation).length === 0) {
            throw new Error('set_generation needs prompt, model, params or references (or clear: true)')
          }
          next = setClipGeneration(next, id, generation)
          break
        }
        case 'set_clip_animation': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const rawPreset = typeof op.preset === 'string' ? op.preset.trim() : ''
          if (op.preset === null || op.clear === true || rawPreset === '' || rawPreset === 'none') {
            next = applyClipAnimation(next, id, null)
            break
          }
          if (!isClipAnimationPreset(rawPreset)) {
            throw new Error(
              `set_clip_animation.preset must be one of: none, ${Object.keys(CLIP_ANIMATION_PRESETS).join(', ')}`,
            )
          }
          const options: ClipAnimationOptions = {}
          for (const key of ['inDuration', 'outDuration', 'distance'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value) || value < 0) {
              throw new Error(`set_clip_animation.${key} must be a number >= 0`)
            }
            options[key] = value
          }
          if (op.easing !== undefined) {
            if (!isKeyframeEasing(op.easing)) {
              throw new Error('set_clip_animation.easing must be linear, ease-in, ease-out or ease-in-out')
            }
            options.easing = op.easing
          }
          const existingFrames = findClip(next, id)?.keyframes?.length ?? 0
          if (op.replaceExisting === true) options.replaceExisting = true
          next = applyClipAnimation(next, id, rawPreset, options)
          if (existingFrames > 0 && op.replaceExisting !== true) {
            notes.push(
              `set_clip_animation layered "${rawPreset}" onto ${existingFrames} existing keyframe(s); set replaceExisting: true to replace them instead.`,
            )
          }
          break
        }
        case 'add_clip_marker': {
          const id = String(op.id ?? op.clipId ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const time = Number(op.time)
          if (!Number.isFinite(time) || time < 0) {
            throw new Error('add_clip_marker needs time >= 0 (source seconds)')
          }
          let duration: number | undefined
          if (op.duration !== undefined && op.duration !== null) {
            duration = Number(op.duration)
            if (!Number.isFinite(duration) || duration <= 0) {
              throw new Error('add_clip_marker.duration must be greater than 0 (source seconds)')
            }
          }
          let color: ClipMarkerColor | undefined
          if (op.color !== undefined && op.color !== null && String(op.color).trim() !== '') {
            const rawColor = String(op.color).trim().toLowerCase()
            if (!isClipMarkerColor(rawColor)) {
              throw new Error(`add_clip_marker.color must be one of: ${CLIP_MARKER_COLORS.join(', ')}`)
            }
            color = rawColor
          }
          next = addClipMarker(next, id, {
            time,
            ...(duration !== undefined ? { duration } : {}),
            ...(typeof op.name === 'string' ? { name: op.name } : {}),
            ...(typeof op.comment === 'string' ? { comment: op.comment } : {}),
            ...(color ? { color } : {}),
          })
          break
        }
        case 'update_clip_marker': {
          const id = String(op.id ?? op.clipId ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          const markerId = String(op.markerId ?? op.marker ?? '')
          if (!markerId) throw new Error('update_clip_marker needs markerId')
          if (!clipMarkersOf(clip).some((marker) => marker.id === markerId)) {
            throw new Error(`no clip marker ${markerId} on clip ${id} (state lists them)`)
          }
          const change: ClipMarkerChange = {}
          if (op.time !== undefined) {
            const value = Number(op.time)
            if (!Number.isFinite(value) || value < 0) {
              throw new Error('update_clip_marker.time must be >= 0 (source seconds)')
            }
            change.time = value
          }
          if (op.duration !== undefined) {
            if (op.duration === null) change.duration = null
            else {
              const value = Number(op.duration)
              if (!Number.isFinite(value) || value <= 0) {
                throw new Error('update_clip_marker.duration must be > 0 or null')
              }
              change.duration = value
            }
          }
          for (const key of ['name', 'comment'] as const) {
            if (op[key] === undefined) continue
            if (op[key] === null) change[key] = null
            else if (typeof op[key] === 'string') change[key] = op[key] as string
            else throw new Error(`update_clip_marker.${key} must be a string or null`)
          }
          if (op.color !== undefined) {
            if (op.color === null || op.color === '') change.color = null
            else {
              const rawColor = String(op.color).trim().toLowerCase()
              if (!isClipMarkerColor(rawColor)) {
                throw new Error(`update_clip_marker.color must be one of: ${CLIP_MARKER_COLORS.join(', ')}`)
              }
              change.color = rawColor
            }
          }
          if (Object.keys(change).length === 0) {
            throw new Error('update_clip_marker needs time, duration, name, comment or color')
          }
          next = updateClipMarker(next, id, markerId, change)
          break
        }
        case 'remove_clip_marker': {
          const id = String(op.id ?? op.clipId ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          const markerId = String(op.markerId ?? op.marker ?? '')
          if (!markerId) throw new Error('remove_clip_marker needs markerId')
          if (!clipMarkersOf(clip).some((marker) => marker.id === markerId)) {
            throw new Error(`no clip marker ${markerId} on clip ${id} (state lists them)`)
          }
          next = removeClipMarker(next, id, markerId)
          break
        }
        case 'set_overlay_frame': {
          const id = String(op.id ?? '')
          if (!findOverlay(next, id)) throw new Error(`no overlay ${id} in this timeline`)
          if (op.clear === true) {
            next = setOverlayFrame(next, id, null)
            break
          }
          const width = op.width === undefined ? 6 : Number(op.width)
          if (!Number.isFinite(width) || width < 0) {
            throw new Error('set_overlay_frame.width must be a number of pixels >= 0')
          }
          const radius = op.radius === undefined ? 0 : Number(op.radius)
          if (!Number.isFinite(radius) || radius < 0) {
            throw new Error('set_overlay_frame.radius must be a number >= 0')
          }
          const color = typeof op.color === 'string' && op.color.trim() ? op.color.trim() : '#ffffff'
          next = setOverlayFrame(next, id, { width, color, radius })
          break
        }
        case 'set_mask': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const shapeFlag = String(op.shape ?? 'rectangle')
          if (shapeFlag !== 'rectangle' && shapeFlag !== 'ellipse' && shapeFlag !== 'polygon') {
            throw new Error('set_mask.shape must be rectangle, ellipse or polygon')
          }
          const patch: {
            shape: MaskShape
            x?: number
            y?: number
            width?: number
            height?: number
            feather?: number
            expansion?: number
            combine?: 'add' | 'subtract' | 'intersect'
            inverted?: boolean
            opacity?: number
            points?: Array<{ x: number; y: number }>
            keyframes?: MaskKeyframe[]
          } = { shape: shapeFlag }
          for (const key of ['x', 'y', 'width', 'height'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_mask.${key} must be a number (0..1)`)
            patch[key] = value
          }
          for (const key of ['feather', 'expansion'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_mask.${key} must be a number of pixels`)
            patch[key] = value
          }
          if (op.opacity !== undefined) {
            const value = Number(op.opacity)
            if (!Number.isFinite(value)) throw new Error('set_mask.opacity must be 0..1')
            patch.opacity = value
          }
          if (op.combine !== undefined) {
            const combine = String(op.combine)
            if (combine !== 'add' && combine !== 'subtract' && combine !== 'intersect') {
              throw new Error('set_mask.combine must be add, subtract or intersect')
            }
            patch.combine = combine
          } else if (op.inverted !== undefined) {
            patch.inverted = op.inverted === true
          }
          if (op.points !== undefined) {
            if (!Array.isArray(op.points)) throw new Error('set_mask.points must be an array')
            const points = op.points.flatMap((entry) => {
              if (!entry || typeof entry !== 'object') return []
              const point = entry as Record<string, unknown>
              const x = Number(point.x)
              const y = Number(point.y)
              if (!Number.isFinite(x) || !Number.isFinite(y)) return []
              return [{ x, y }]
            })
            if (points.length < 3) {
              throw new Error('set_mask.points needs at least three {x,y} vertices in 0..1')
            }
            patch.points = points
          }
          if (op.keyframes !== undefined) {
            if (!Array.isArray(op.keyframes)) throw new Error('set_mask.keyframes must be an array')
            if (op.keyframes.length > 50) {
              throw new Error('a mask takes at most 50 keyframes')
            }
            patch.keyframes = op.keyframes.map((entry, index) => {
              const value = (entry ?? {}) as Record<string, unknown>
              const time = Number(value.time)
              if (!Number.isFinite(time) || time < 0) {
                throw new Error(`set_mask keyframe ${index} needs a time in seconds >= 0`)
              }
              const box: Partial<Record<'x' | 'y' | 'width' | 'height', number>> = {}
              for (const key of ['x', 'y', 'width', 'height'] as const) {
                const parsed = Number(value[key])
                if (!Number.isFinite(parsed)) {
                  throw new Error(`set_mask keyframe ${index}.${key} must be a number (0..1)`)
                }
                box[key] = parsed
              }
              const opacity = Number(value.opacity)
              if (value.opacity !== undefined && !Number.isFinite(opacity)) {
                throw new Error(`set_mask keyframe ${index}.opacity must be 0..1`)
              }
              const easing = value.easing
              if (easing !== undefined && !isKeyframeEasing(easing)) {
                throw new Error(
                  `set_mask keyframe ${index}.easing must be linear, ease-in, ease-out or ease-in-out`,
                )
              }
              return {
                // Times are clip-local and clamped to the clip by `setMask`.
                time,
                x: box.x!,
                y: box.y!,
                width: box.width!,
                height: box.height!,
                ...(value.opacity === undefined ? {} : { opacity }),
                ...(isKeyframeEasing(easing) ? { easing } : {}),
              }
            })
          }
          next = setMask(next, { clipId: id, ...patch })
          break
        }
        case 'clear_mask': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = clearMask(next, id)
          break
        }
        case 'freeze_frame': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          const at = Number(op.at)
          if (!Number.isFinite(at) || at < 0) {
            throw new Error('freeze_frame needs `at` — the timeline moment to hold, in seconds')
          }
          const duration = Number(op.duration)
          if (!Number.isFinite(duration) || duration <= 0) {
            throw new Error('freeze_frame needs a duration > 0')
          }
          if (duration > 60) throw new Error('a freeze frame holds for at most 60 seconds')
          const ripple = op.ripple === undefined ? 'all' : String(op.ripple)
          if (ripple !== 'track' && ripple !== 'all') {
            throw new Error('freeze_frame.ripple must be "track" or "all"')
          }
          const held = insertFreezeFrame(next, id, at, duration, { ripple })
          if (!held) throw new Error(`nothing to hold at ${at}s in ${id} — the moment is on or outside its edges`)
          next = held
          break
        }
        case 'set_speed': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          // Speed is a property of moving material. A held frame or a still has no rate — its
          // length is what a caller actually wants to change.
          if (clip.freeze) {
            throw new Error(`${id} is a held frame — change its duration with trim_clip, not its speed`)
          }
          if (STILL.test(clip.src)) {
            throw new Error(`${id} is a still — change its duration with trim_clip, not its speed`)
          }
          const value = Number(op.speed)
          if (!Number.isFinite(value) || value <= 0) throw new Error('set_speed needs speed > 0')
          next = setClipSpeed(next, id, value, { ripple: op.ripple !== false })
          break
        }
        case 'set_effect': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          if (
            op.preset !== undefined &&
            (typeof op.preset !== 'string' || !(op.preset in EFFECT_PRESETS))
          ) {
            throw new Error(
              `unknown effect preset ${String(op.preset)} (${Object.keys(EFFECT_PRESETS).join(', ')})`,
            )
          }
          const named =
            typeof op.preset === 'string' && op.preset !== 'none'
              ? (op.preset as EffectPreset)
              : undefined
          const cleared = op.clear === true || op.preset === 'none'
          if (op.key !== undefined && op.clearKey === true) {
            throw new Error('set_effect takes either key or clearKey, not both')
          }
          if (op.outline !== undefined && op.clearOutline === true) {
            throw new Error('set_effect takes either outline or clearOutline, not both')
          }
          const namesGrade = ['brightness', 'contrast', 'saturation', 'hue', 'blur'].some(
            (key) => op[key] !== undefined,
          )
          // A partial edit — regions or the key, or dropping either — keeps the rest of the look;
          // naming a preset or a grade number replaces the look, as before. Only what the caller
          // names is stored, so a preset alone stays a preset and its numbers keep resolving fresh.
          const keepsLook = !cleared && !namesGrade && !named && op.preset === undefined
          const effect: ClipEffect = keepsLook ? { ...(clip.effect ?? {}) } : {}
          for (const key of ['brightness', 'contrast', 'saturation', 'hue', 'blur'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_effect.${key} must be a number`)
            effect[key] = value
          }

          // Local blur/mosaic rectangles travel with the grade. Naming none keeps the ones the
          // clip already has; `regions` replaces the list, `clearRegions` drops it.
          if (Array.isArray(op.regions)) {
            const regions = op.regions.flatMap((entry) => {
              if (!entry || typeof entry !== 'object') return []
              const region = entry as Record<string, unknown>
              if (region.mode !== undefined && region.mode !== 'blur' && region.mode !== 'mosaic') {
                throw new Error('set_effect.regions[].mode must be "blur" or "mosaic"')
              }
              const mode = region.mode === 'mosaic' ? ('mosaic' as const) : ('blur' as const)
              const x = Number(region.x ?? 0)
              const y = Number(region.y ?? 0)
              const w = Number(region.w ?? 0.3)
              const h = Number(region.h ?? 0.15)
              const strength = Number(region.strength ?? (mode === 'mosaic' ? 16 : 12))
              if (![x, y, w, h, strength].every((value) => Number.isFinite(value))) {
                throw new Error('set_effect.regions[] needs numeric x, y, w, h and strength')
              }
              return [{ x, y, w, h, mode, strength }]
            })
            if (regions.length > 0) effect.regions = regions
            else delete effect.regions
          } else if (op.clearRegions !== true && !cleared && clip.effect?.regions?.length) {
            effect.regions = clip.effect.regions
          }
          if (op.clearRegions === true) delete effect.regions

          // Chroma key travels with the look too: `key` sets or updates it (fields left out keep
          // what the clip has), `clearKey` drops it without touching the rest.
          if (op.key !== undefined) {
            if (!op.key || typeof op.key !== 'object' || Array.isArray(op.key)) {
              throw new Error('set_effect.key must be an object { color, similarity?, softness?, spill? }')
            }
            const raw = op.key as Record<string, unknown>
            const existing = clip.effect?.key
            const color = raw.color === undefined ? existing?.color : normalizeHexColor(raw.color)
            if (!color) {
              throw new Error('set_effect.key.color must be a hex colour like "#00ff00"')
            }
            const keyValue = (name: 'similarity' | 'softness' | 'spill'): number => {
              if (raw[name] === undefined) return existing?.[name] ?? CHROMA_KEY_DEFAULTS[name]
              const value = Number(raw[name])
              if (!Number.isFinite(value) || value < 0 || value > 1) {
                throw new Error(`set_effect.key.${name} must be 0..1`)
              }
              return value
            }
            const key: ChromaKey = {
              color,
              similarity: keyValue('similarity'),
              softness: keyValue('softness'),
              spill: keyValue('spill'),
            }
            effect.key = key
          } else if (op.clearKey !== true && !cleared && clip.effect?.key) {
            effect.key = clip.effect.key
          }
          if (op.clearKey === true) delete effect.key

          // Sticker outline travels with the look too: `outline` sets or updates it (fields left
          // out keep the clip's own), `clearOutline` drops it and leaves everything else alone.
          if (op.outline !== undefined) {
            if (!op.outline || typeof op.outline !== 'object' || Array.isArray(op.outline)) {
              throw new Error('set_effect.outline must be an object { color?, width? }')
            }
            const raw = op.outline as Record<string, unknown>
            const existing = clip.effect?.outline
            let color = existing?.color ?? OUTLINE_DEFAULTS.color
            if (raw.color !== undefined) {
              const normalized = normalizeHexColor(raw.color)
              if (!normalized) {
                throw new Error('set_effect.outline.color must be a hex colour like "#ffffff"')
              }
              color = normalized
            }
            let width = existing?.width ?? OUTLINE_DEFAULTS.width
            if (raw.width !== undefined) {
              const value = Number(raw.width)
              if (!Number.isFinite(value) || value < 0 || value > OUTLINE_MAX_WIDTH) {
                throw new Error(`set_effect.outline.width must be 0..${OUTLINE_MAX_WIDTH} (composition px)`)
              }
              width = value
            }
            const outline: ClipOutline = { color, width }
            if (outline.width > 0) effect.outline = outline
            else delete effect.outline
          } else if (op.clearOutline !== true && !cleared && clip.effect?.outline) {
            effect.outline = clip.effect.outline
          }
          if (op.clearOutline === true) delete effect.outline

          if (named) effect.preset = named
          // Leaving the preset out means "keep the look's name"; `preset: "none"` drops it.
          else if (!cleared && op.preset === undefined && clip.effect?.preset && effect.preset === undefined) {
            effect.preset = clip.effect.preset
          }
          if (!cleared && Object.keys(effect).length === 0) {
            throw new Error(
              'set_effect needs a preset, a value (brightness/contrast/saturation/hue/blur), regions, key, outline or clear',
            )
          }
          next = setClipEffect(next, id, Object.keys(effect).length > 0 ? effect : null)
          break
        }
        case 'set_audio_effect': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          if (op.clear === true) {
            next = setClipAudioEffect(next, id, null)
            break
          }
          const change: AudioEffect = {}
          if (op.highpass !== undefined) {
            const value = Number(op.highpass)
            if (!Number.isFinite(value)) throw new Error('set_audio_effect.highpass must be a number (Hz)')
            change.highpass = value
          }
          if (op.lowpass !== undefined) {
            const value = Number(op.lowpass)
            if (!Number.isFinite(value)) throw new Error('set_audio_effect.lowpass must be a number (Hz)')
            change.lowpass = value
          }
          for (const key of ['bass', 'mid', 'treble'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_audio_effect.${key} must be a number (dB)`)
            change[key] = value
          }
          if (typeof op.compress === 'boolean') change.compress = op.compress
          for (const key of ['threshold', 'ratio', 'attack', 'release'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_audio_effect.${key} must be a number`)
            change[key] = value
          }
          if (typeof op.normalize === 'boolean') change.normalize = op.normalize
          if (typeof op.denoise === 'boolean') change.denoise = op.denoise
          if (Object.keys(change).length === 0) {
            throw new Error(
              'set_audio_effect needs highpass, lowpass, bass, mid, treble, compress, threshold, ratio, attack, release, normalize, denoise or clear',
            )
          }
          next = setClipAudioEffect(next, id, change)
          break
        }
        case 'duplicate_clip': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = duplicateClip(next, id)
          break
        }
        case 'ripple_delete': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = rippleDelete(next, id)
          break
        }
        case 'close_gap': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = closeGap(next, id)
          break
        }
        case 'remove_gaps': {
          const trackId = typeof op.trackId === 'string' ? op.trackId : undefined
          if (trackId && !next.tracks.some((track) => track.id === trackId)) {
            throw new Error(`no track ${trackId} in this timeline`)
          }
          next = removeGaps(next, trackId)
          break
        }
        case 'set_transition': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          const kind = String(op.kind ?? '')
          if (!(kind in TRANSITIONS)) {
            throw new Error(
              `unknown transition ${JSON.stringify(kind)} — pick one of ${Object.keys(TRANSITIONS).join(', ')}`,
            )
          }
          const wanted = Number(op.duration ?? 0.6)
          if (!Number.isFinite(wanted) || wanted <= 0) {
            throw new Error('set_transition.duration must be > 0 (seconds)')
          }
          const track = trackOfClip(next, id)
          // Adjacency is read on the frame grid: a batch is quantized after the loop, so a
          // neighbour that was written here may sit a hair off the exact cut.
          const before = track?.clips
            .filter((item) => item.id !== id && Math.abs(item.start + item.duration - clip.start) <= 0.001)
            .sort((left, right) => left.start - right.start)
            .at(-1)
          if (!before) {
            const ends = (track?.clips ?? [])
              .filter((item) => item.id !== id)
              .map((item) => (item.start + item.duration).toFixed(2))
              .join(', ')
            throw new Error(
              `clip ${id} starts at ${clip.start.toFixed(2)}s, but no adjacent clip on ${track?.id ?? 'its track'} ends there` +
                (ends
                  ? ` (existing ends: ${ends}s). A transition is centred on a timeline, so move this clip onto one first.`
                  : '. Put a clip before it on the same track.'),
            )
          }
          // Centred on the timeline, so it may not outrun either side.
          const limit = Math.min(clip.duration, before.duration)
          next = setTransition(next, id, {
            kind: kind as TransitionKind,
            duration: Math.min(wanted, limit),
          })
          const applied = findClip(next, id)?.transition?.duration
          if (applied !== undefined && Math.abs(applied - wanted) > 1e-6) {
            notes.push(
              `${id}: transition ${kind} is ${applied.toFixed(3)}s, not the requested ${wanted.toFixed(3)}s — ` +
                `it is centred on the timeline and may not be longer than either neighbour (${before.duration.toFixed(2)}s before, ${clip.duration.toFixed(2)}s here).`,
            )
          }
          break
        }
        case 'clear_transition': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = clearTransition(next, id)
          break
        }
        case 'set_audio_transition': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this timeline`)
          const kind = String(op.kind ?? 'crossfade')
          if (!(kind in AUDIO_TRANSITIONS)) {
            throw new Error(
              `unknown audio transition ${JSON.stringify(kind)} — pick one of ${Object.keys(AUDIO_TRANSITIONS).join(', ')}`,
            )
          }
          const wanted = Number(op.duration ?? 0.5)
          if (!Number.isFinite(wanted) || wanted <= 0) {
            throw new Error('set_audio_transition.duration must be > 0 (seconds)')
          }
          const track = trackOfClip(next, id)
          if (!track || isItemTrackKind(track.kind)) {
            throw new Error(`clip ${id} is not on a clip track`)
          }
          const before = track.clips
            .filter((item) => item.id !== id && Math.abs(item.start + item.duration - clip.start) <= 0.001)
            .sort((left, right) => left.start - right.start)
            .at(-1)
          if (!before) {
            const ends = track.clips
              .filter((item) => item.id !== id)
              .map((item) => (item.start + item.duration).toFixed(2))
              .join(', ')
            throw new Error(
              `clip ${id} starts at ${clip.start.toFixed(2)}s, but no adjacent clip on ${track.id} ends there` +
                (ends
                  ? ` (existing ends: ${ends}s). An audio crossfade is centred on a cut, so move this clip onto one first.`
                  : `. Put a clip before it on the same track.`),
            )
          }
          // Centred on the cut: half the length sits on each side of it.
          const limit = Math.min(clip.duration, before.duration) * 2
          next = setAudioTransition(next, id, {
            kind: kind as AudioTransitionKind,
            duration: Math.min(wanted, limit),
          })
          const applied = findClip(next, id)?.audioTransition?.duration
          if (applied !== undefined && Math.abs(applied - wanted) > 1e-6) {
            notes.push(
              `${id}: audio transition ${kind} is ${applied.toFixed(3)}s, not the requested ${wanted.toFixed(3)}s — ` +
                `it is centred on the cut and may not be longer than twice either neighbour (${before.duration.toFixed(2)}s before, ${clip.duration.toFixed(2)}s here).`,
            )
          }
          break
        }
        case 'clear_audio_transition': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this timeline`)
          next = clearAudioTransition(next, id)
          break
        }
        case 'set_master_fade': {
          const fade: { fadeIn?: number; fadeOut?: number } = {}
          for (const key of ['fadeIn', 'fadeOut'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value) || value < 0) {
              throw new Error(`set_master_fade.${key} must be >= 0`)
            }
            fade[key] = value
          }
          if (Object.keys(fade).length === 0) {
            throw new Error('set_master_fade needs fadeIn or fadeOut (0 clears that side)')
          }
          next = setMasterFade(next, fade)
          break
        }
        case 'add_marker': {
          const time = Number(op.time)
          if (!Number.isFinite(time) || time < 0) {
            throw new Error('add_marker needs a time >= 0 (timeline seconds)')
          }
          next = addMarker(next, {
            time,
            ...(typeof op.name === 'string' ? { name: op.name } : {}),
          })
          break
        }
        case 'rename_marker': {
          const markerId = String(op.markerId ?? op.id ?? '')
          if (!markerId) throw new Error('rename_marker needs markerId')
          if (!findMarker(next, markerId)) {
            throw new Error(`no marker ${markerId} in this timeline (state lists them)`)
          }
          next = renameMarker(next, markerId, typeof op.name === 'string' ? op.name : '')
          break
        }
        case 'remove_marker': {
          const markerId = String(op.markerId ?? op.id ?? '')
          if (!markerId) throw new Error('remove_marker needs markerId')
          if (!markersOf(next).some((marker) => marker.id === markerId)) {
            throw new Error(`no marker ${markerId} in this timeline (state lists them)`)
          }
          next = removeMarker(next, markerId)
          break
        }
        case 'rename': {
          const name = typeof op.name === 'string' ? op.name.trim() : ''
          if (!name) throw new Error('rename needs a name')
          next = renameDocument(next, name)
          break
        }
        case 'set_settings': {
          const change: Record<string, number> = {}
          for (const key of ['width', 'height', 'frameRate'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value) || value <= 0) throw new Error(`set_settings.${key} must be positive`)
            change[key] = value
          }
          if (Object.keys(change).length === 0) throw new Error('set_settings needs width, height or frameRate')
          next = resizeComposition(next, change, { rescale: op.rescale !== false })
          break
        }
        default:
          throw new Error(`unknown op ${String(op.op)} (index ${index})`)
      }
    }
  } catch (error) {
    const where = activeOp ? `op index ${activeOp.index} (${activeOp.name}): ` : ''
    return fail(`Nothing was written: ${where}${(error as Error).message}`)
  }

  // A batch lands on the frame grid: every cut, cue and keyframe written here is frame accurate.
  next = quantizeDocument(next)

  const dir = dirname(path)
  const dryRun = flags.has('dry-run')
  const written: EditDocument = { ...next, revision: doc.revision + 1 }
  const createdIds = createdIdsBetween(doc, written)
  // What this batch did to the printed source. `revision` is masked out — every write bumps it,
  // and the receipt names it on its own line; the diff is about everything else.
  const sourceDiff = timelineSourceDiff(
    printTimelineSource(relativeSourceForPrint(doc, dir)),
    printTimelineSource(relativeSourceForPrint(written, dir)),
  )
  const label = flags.get('label')
  const fps = written.settings.frameRate
  const shape = `${durationOf(written).toFixed(2)}s (${Math.round(durationOf(written) * fps)}f at ${fps}fps)`

  // Nothing that is printed changed: no write, and no revision nobody needs.
  if (!sourceDiff) {
    if (flags.has('json')) {
      return text(
        JSON.stringify(
          {
            ok: true,
            path,
            dryRun,
            changed: false,
            revision: doc.revision,
            applied: ops.length,
            createdIds: emptyCreatedIds(),
            notes,
            diff: '',
          },
          null,
          2,
        ),
      )
    }
    return text(
      `No change: the batch left ${path} as it was (still revision ${doc.revision}). Nothing was written.\n` +
        (notes.length ? `${notes.map((note) => `Note: ${note}`).join('\n')}\n` : ''),
    )
  }

  // Motion components are validated against the bundle's templates before anything lands on disk.
  const motion = readMotionComponents(dir)
  const motionIssue = motion.issues[0]
  if (motionIssue) return fail(`Nothing was written: [${motionIssue.code}] ${motionIssue.message}`)
  const compiled = compileTimelineSource(printTimelineSource(relativeSourceForPrint(written, dir)), {
    name: written.name,
    resolveSrc: (src) => (isAbsolute(src) ? src : resolve(dir, src)),
    motionComponents: motion.components,
  })
  if (!compiled.ok) {
    const first = compiled.issues.find((issue) => issue.severity === 'error') ?? compiled.issues[0]
    return fail(
      `Nothing was written: source error${first ? ` [${first.code}]${first.line ? ` line ${first.line}` : ''}: ${first.message}` : ''}`,
    )
  }

  if (!dryRun) {
    // Media may live outside the workspace; the media host serves absolute picks (never a folder),
    // so a source this batch references is recorded the same way the person's own pick is.
    allowTimelineMedia([
      ...clipsOf(written).flatMap((clip) => takeSourcesOf(clip)),
      ...clipsOf(written).flatMap((clip) => clip.generation?.references ?? []),
      ...itemsOf(written).flatMap((overlay) =>
        overlay.kind === 'media' && overlay.src ? [overlay.src] : [],
      ),
    ].filter((src) => isAbsolute(src) && !isInside(workspaceRoot, src)))
    try {
      // Re-read right before writing. The panel writes the same file, and it may have landed a
      // revision between this call's read and this line — applying our batch over it would replace
      // their edit while claiming the revision we read. Refuse instead; the caller re-reads.
      const latest = readCut(path)
      if (cutChanged(doc, latest)) {
        return fail(
          `This timeline moved to revision ${latest.revision} while the batch was being built (you read ${doc.revision}). Read it again, then retry.`,
        )
      }
      writeTimelineFile(path, written)
    } catch (error) {
      return fail(`Could not write ${path}: ${(error as Error).message}`)
    }
  }

  if (flags.has('json')) {
    return text(
      JSON.stringify(
        {
          ok: true,
          path,
          dryRun,
          changed: true,
          revision: dryRun ? doc.revision : written.revision,
          ...(dryRun ? { wouldBeRevision: written.revision } : {}),
          applied: ops.length,
          createdIds,
          notes,
          diff: sourceDiff,
        },
        null,
        2,
      ),
    )
  }

  const head = dryRun
    ? `Dry run — ${ops.length} operation(s) would apply to ${path} (still revision ${doc.revision}; a real write would make it ${written.revision}), ${shape}. Nothing was written.`
    : `Applied ${ops.length} operation(s) to ${path} — now revision ${written.revision}, ${shape}${label ? ` (${label})` : ''}.`
  return text(
    `${head}\n` +
      (notes.length ? `${notes.map((note) => `Note: ${note}`).join('\n')}\n` : '') +
      (hasCreatedIds(createdIds)
        ? `${dryRun ? 'Would create' : 'Created'}: ${formatCreatedIds(createdIds)}\n`
        : '') +
      `Source diff (index.tlml.html):\n${sourceDiff}\n` +
      'Timeline times are seconds on that frame grid; `state --json` has the exact values.\n' +
      (dryRun
        ? 'Nothing was written — re-run without --dry-run to apply this batch.'
        : 'An open panel takes the new revision as one undo step; a panel that owes its own write asks before reloading.'),
  )
}
