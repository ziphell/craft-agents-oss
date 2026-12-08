/**
 * `reel_tool` — the agent's hands on the workspace's cuts.
 *
 * **Named `reel`, not `edit`.** "edit" already means "change a file" in this tool surface, and an
 * agent that confuses the two will rewrite a document when it meant to trim a clip. A cut is a
 * reel: `<workspace>/reels/<slug>.reel`, a workspace document rather than a project's own file —
 * every conversation can open and edit one, with or without a project binding.
 *
 * The document is ours (`@craft-agent/shared/reel/document`), and the panel showing a cut reads
 * that same file — so a batch written here appears in the timeline without a bridge, a message
 * protocol or an embedded editor. The file is the contract; the panel notices a new revision and
 * takes it as **one undo step**, so the person's Ctrl+Z covers the agent's batch the way it covers
 * their own gesture. (A panel that still owes a write of its own asks before reloading instead.)
 *
 * Every write states the revision it read. A write against a stale one is refused rather than
 * merged: two writers guessing at each other's intent is how an edit is lost quietly.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { getWorkspaceReelsPath } from '@craft-agent/shared/workspaces'
import { allowReelMedia } from '@craft-agent/shared/reel/media-allowlist'
import {
  isInside,
  resolveContentFolders,
  resolveFilePath,
  type ContentFolders,
} from '@craft-agent/shared/agent/content-paths'
import {
  addClip,
  addMarker,
  addOverlay,
  addTrack,
  clearClipDucking,
  clearMask,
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
  itemFitsTrack,
  itemTracksOf,
  itemsOf,
  markersOf,
  masksOf,
  MIN_CLIP,
  moveClip,
  moveTrack,
  normalizeDocument,
  normalizeFrameRate,
  NEUTRAL_TRANSFORM,
  removeClip,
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
  REEL_EXTENSION,
  isReelPath,
  reelNameOf,
  setClipAudio,
  setClipAudioEffect,
  setClipAutomation,
  setClipDucking,
  setClipEffect,
  setClipFade,
  setClipCrop,
  setClipKeyframes,
  setClipSpeed,
  setClipTransform,
  setMask,
  setTrack,
  setTrackAudio,
  setTransition,
  sliceDocument,
  splitClip,
  trimClip,
  trimEdges,
  trackOfClip,
  TRANSITIONS,
  updateOverlay,
  setOverlayFrame,
  type ClipTransform,
  type CropRect,
  type EditDocument,
  type EditSettings,
  type MaskKeyframe,
  type MaskShape,
  type TransformKeyframe,
  type TransitionKind,
} from '@craft-agent/shared/reel/document'
import {
  normalizeOverlay,
  isTextPreset,
  resolveOverlayVolume,
  TEXT_PRESETS,
  type TextPreset,
  type TextStyle,
} from '@craft-agent/shared/reel/overlay'
import {
  EFFECT_PRESETS,
  type ClipEffect,
  type EffectPreset,
} from '@craft-agent/shared/reel/effects'
import type { AudioEffect } from '@craft-agent/shared/reel/audio-effects'
import {
  cuesFromOverlays,
  formatSrt,
  normalizeCues,
  overlaysFromCues,
  parseSrt,
  type SubtitleCue,
} from '@craft-agent/shared/reel/srt'
import { reelTranscriber } from '@craft-agent/shared/reel/transcribe-host'
import { reelSynthesizer } from '@craft-agent/shared/reel/synth-host'
import { toFcpxml } from '@craft-agent/shared/reel/fcpxml'
import { toJianyingDraft, type JianyingFlavor } from '@craft-agent/shared/reel/jianying'
import { reelJianyingHost } from '@craft-agent/shared/reel/jianying-host'
import { TEXT_TEMPLATE_IDS, textTemplateOf } from '@craft-agent/shared/reel/text-templates'
import {
  clearSubtitles,
  dedupeSubtitles,
  replaceSubtitleText,
  shiftSubtitles,
  styleSubtitles,
  subtitleOverlaysOf,
} from '@craft-agent/shared/reel/subtitles'
import { reelSnapshot } from '@craft-agent/shared/reel/snapshot'
import { reelExportHost, type ExportContainer, type ReelExportJob } from '@craft-agent/shared/reel/export-host'
import {
  EXPORT_PRESETS,
  findExportPreset,
  resolveExportSettings,
  type ExportQuality,
  type ExportSettings,
} from '@craft-agent/shared/reel/export-presets'
import { reelProbe } from '@craft-agent/shared/reel/probe'
import { reelAudio } from '@craft-agent/shared/reel/audio'
import {
  DEFAULT_DUCKING,
  DUCKING_PRESETS,
  duckingEnvelope,
  type DuckingAmounts,
  type DuckingPreset,
} from '@craft-agent/shared/reel/ducking'
import {
  analyzeBeats,
  clipBeatsOf,
  cutPointsFromBeats,
  type BeatAnalysis,
  type BeatPoint,
} from '@craft-agent/shared/reel/beats'
import { arrangeOnCutPoints, type ArrangeSource } from '@craft-agent/shared/reel/arrange'
import type { SessionToolContext } from '../context.ts'
import type { ToolResult } from '../types.ts'

export interface ReelToolArgs {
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
  "reel_tool — this workspace's cuts: <workspace>/reels/<slug>.reel, the same file the editor shows.",
  '',
  'Read',
  '  list                                  cuts here (name, revision, duration)',
  '  state [--file <path>] [--json]        settings, duration, tracks, clips; --json is exact',
  '  probe --src <path>                    duration, size, frame rate, frame count, sound',
  '  beats --src <path> [--clip <id>] [--json]',
  '                                        tempo, beat grid and downbeats; --clip maps them',
  '                                        onto the timeline (speed included)',
  '  snapshot [--at <s>] [--clip <id> --edge first|last] [--out <path>]',
  '                                        one frame as JPEG, drawn by the export compositor',
  '',
  'Write',
  '  create [--name <name>] [--width W --height H --fps N]',
  '                                        a new cut at <workspace>/reels/<name>.reel',
  '  apply --ops <json|@file> [--expected-revision N] [--label "…"]',
  '                                        1–50 ops, applied whole or not at all',
  '  voice --text "…" | --text-file <path> [--voice <id>] [--language zh-CN|…] [--speed 0.5-2]',
  '         [--instructions "温柔自然,热情"] [--track <id>] [--at <s>] [--subtitles [--replace]]',
  '                                        火山 Seed TTS → an audio track, optionally with captions',
  '',
  'Output',
  '  export [--out <path>] [--container mp4|webm|mp3] [--audio-only] [--from <s> --to <s>]',
  '         [--preset <id[,id]>] [--width W --height H --fps N] [--bitrate <kbps>]',
  '         [--quality low|medium|high|very-high]',
  '                                        start a render (returns at once); a range exports',
  '                                        only that slice and starts the file at 0; several',
  '                                        presets render several files (竖屏 + 方形…)',
  '  export --status [<id>] / export --cancel <id>',
  '  subtitles [--track <id>] [--out <path>]',
  '                                        SRT from every caption track, or one named track',
  '  subtitles --auto (--src <path> | --clip <id>) [--track <id>] [--language zh|en|…]',
  '         [--preset <name>] [--replace]  speech → subtitle overlays on that track',
  '  fcpxml [--out <path>]                 FCPXML 1.9 for FCP / Resolve / Premiere',
  '  jianying [--flavor jianying|capcut] [--name <draft>]',
  '                                        剪映 / CapCut 草稿（需桌面端；装进草稿列表）',
  '',
  `Presets (export --preset <id>): ${EXPORT_PRESETS.map((preset) => preset.id).join(', ')}`,
  '  project follows the cut’s own size and frame rate; the rest are delivery sizes for',
  '  短视频 / 电商. Explicit --width/--height/--fps/--bitrate (kbps) /--quality win over the',
  '  preset. A preset never reframes: a different aspect letterboxes, because changing the',
  '  composition is a document setting, not an export one.',
  '',
  'Captions & voice',
  '  Speech → subtitles: `subtitles --auto --clip <id>` (or --src <path>) — one call; --replace',
  '  clears that caption track first. A host without a recogniser can still do it in two:',
  '  `asr_tool transcribe <file> --format srt --out x.srt`, then `apply add_subtitles`.',
  '  Captions live on caption tracks; titles/花字 live on text tracks; PiP on graphics tracks.',
  '  `add_track { kind: "caption" }` adds a second language; `--track` / `trackId` scopes a',
  '  caption batch to one track, and each track exports its own SRT.',
  '  Voice-over: `voice --text "…" [--voice <id>] [--speed 1.0] [--instructions "温柔自然"]`',
  '  — 火山 Seed TTS writes the file and places it on an audio track; `--subtitles` also lays',
  '  the script down. Duck the music under it with `apply_ducking` afterwards.',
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
  '  picture     set_transform, set_keyframes, clear_keyframes, set_crop, set_effect,',
  '              set_overlay_frame, set_mask, clear_mask',
  '  sound       set_audio, detach_audio, set_fade, set_track_audio, set_automation,',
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
  '',
  '卡点 (cut on the music)',
  '  `beats --src assets/music.mp3 --clip <id> --json` reads the sound: BPM, a beat grid with',
  '  strength, and downbeats every four beats. Then `auto_edit` fills a video track from those',
  '  times — sources taken in turn, cut points closer than minClipDuration dropped, gaps past',
  '  maxClipDuration capped. Without `--clip` the times are source seconds, not timeline seconds.',
  '',
  'Mask',
  '  `set_mask` puts one shape mask on a clip: rectangle, ellipse or polygon, with bounds in',
  '  composition fractions, feather and expansion in pixels, and inverted/opacity. Coordinates are',
  '  fractions of the frame, so the mask stays put while the clip moves underneath it. `clear_mask`',
  '  removes it; `state` lists the mask and its clip.',
  '  `keyframes` animate the box: [{ time, x, y, width, height, opacity?, easing? }] with times',
  '  clip-local, so the animation travels with the clip. A tracked face is this with two or three',
  '  boxes; `[]` removes the animation and keeps the static mask.',
  '',
  'Regional blur',
  '  `set_effect` also takes `regions`: [{ x, y, w, h, mode: blur|mosaic, strength }] in frame',
  '  fractions, to hide a watermark or logo. `clearRegions: true` drops them and keeps the grade.',
  '  `set_transform { flipX: true }` mirrors a clip horizontally.',
  '',
  'Notes',
  '  Cuts live at the workspace level (`reels/`), so every conversation can create and read them.',
  '  With more than one cut in the conversation, name the one you mean with `--file`.',
  '  `add_clip` may omit duration — the host probes the file and the window runs from `in` to',
  '  the end. A batch is one edit: an open panel takes the new revision as one undo step.',
  '  Markers are named points (`add_marker`, `remove_marker`); `state` lists their ids.',
  '  `help all` prints the full reference.',
].join('\n')

const HELP_DETAIL = [
  "reel_tool — this conversation's cuts, as files the person and the agent both edit.",
  '',
  "  list                                  the conversation's cuts (name, revision, duration)",
  '  create [--name <name>] [--file <path>] [--width W --height H --fps N]',
  '                                        a new cut; defaults to <workspace>/reels/<name>.reel',
  '  state [--file <path>] [--json]        the cut: settings, duration, tracks and clips',
  '  probe --src <path>                    a source’s duration, size, frame rate and frame count',
  '  snapshot [--file <path>] [--at <seconds>] [--clip <id> [--edge first|last]]',
  '           [--out <path>] [--max-edge <px>]',
  '                                        one frame as a JPEG, drawn by the same compositor the',
  '                                        preview and the export use',
  '  export [--file <path>] [--out <path>] [--container mp4|webm|mp3] [--audio-only]',
  '         [--preset <id[,id]>] [--width W --height H --fps N] [--bitrate <kbps>]',
  '         [--quality low|medium|high|very-high]',
  '                                        render the whole cut in the background (this returns',
  '                                        at once; nothing waits for the encode); a comma list',
  '                                        of presets renders one file per delivery spec',
  '  export --status [<id>]                how a render is doing; no id lists this conversation’s',
  '                                        exports',
  '  export --cancel <id>                  stop a render; the partial file is removed',
  '  subtitles [--file <path>] [--track <id>] [--out <path>]',
  '                                        the cut’s subtitles as SRT from every caption track,',
  '                                        or from the one --track names (stdout, or --out)',
  '  subtitles --auto [--src <path> | --clip <id>] [--track <id>] [--language zh|en|…]',
  '           [--preset <name>] [--replace]',
  '                                        transcribe a source with the person’s speech settings',
  '                                        and write the cues onto that caption track; --clip maps',
  '                                        source seconds through that clip’s window and speed',
  '  voice --text "…" | --text-file <path> [--voice <id>] [--language zh-CN|…]',
  '        [--speed 0.5-2] [--instructions "温柔自然,…"] [--track <id>] [--at <s>]',
  '        [--subtitles [--replace]]',
  '                                        synthesize with 火山 Seed TTS, write the mp3 under',
  '                                        reels/assets, and place it on an audio track; --subtitles',
  '                                        splits the script across the audio as caption lines',
  '  fcpxml [--file <path>] [--out <path>]',
  '                                        the cut as FCPXML for FCP / Resolve / Premiere',
  '  jianying [--file <path>] [--flavor jianying|capcut] [--name <draft>] [--json]',
  '                                        install a 剪映 / CapCut draft beside the app’s own drafts',
  '  apply [--file <path>] --ops <json|@file> [--expected-revision N] [--label "…"]',
  '                                        one batch, applied whole or not at all',
  '',
  'A cut lives at <workspace>/reels/<slug>.reel: { schemaVersion, revision, name, settings, tracks, overlays }.',
  'Cuts belong to the workspace, not a project; every conversation in it shares them.',
  'A clip is { id, src, start, in, duration } — src is stored as an absolute path (a relative',
  '`assets/a.mp4` is resolved against the conversation’s own folder when it is added), `start` is',
  'where it sits on its track, `in`/`duration` are the window of the source it uses. Times are',
  'seconds (float), never frames: a batch snaps timeline values — clip start, duration, cue and',
  'keyframe times — to the nearest frame of settings.frameRate (0.25s at 30fps lands on 0.2667s),',
  'while a source `in` is left as written because it addresses another file’s timebase. `state --json`',
  'carries the exact numbers; the text view rounds to two decimals.',
  'Tracks are video | audio | caption | text | graphics. Caption, text and graphics tracks carry',
  'no clips — their items live inside the track as `items`. A later track paints above an earlier',
  'one; item tracks always paint above the picture. Each track has hidden / locked flags.',
  '`add_clip` may omit `duration`: the host reads it from the container and the window runs from',
  '`in` to the end of the file, so a batch of sources is one probe rather than one guess per clip.',
  '',
  '`snapshot` is how you see your own work: it draws the frame at `--at` seconds with the same',
  'compositor the panel and the export use, writes it as a JPEG (default `reels/frames/`) and',
  'answers the path — read that file to look at it. It reflects what is on disk, so write, then look.',
  '`--clip <id> --edge first|last` looks at that clip’s boundary frame directly (the last is sampled',
  'just inside its end) and the reply names the source second that was drawn. The picture is the',
  'composite at that moment, so an upper track or overlay is part of what you see.',
  '',
  '`probe --src <path>` reads a source’s container: duration, pixel size, frame rate, frame count,',
  'codec and whether it has sound. The reply also shows how a source frame converts to seconds,',
  'which is what to use for `in` (a cut’s timeline is snapped to its own frame rate; the source',
  'window is not). `add_clip` uses the same probe silently when a batch leaves out `duration`.',
  '',
  '`export` renders the whole cut — picture, sound and overlays — to `reels/exports/` (or `--out`).',
  'It answers as soon as the encode starts: ask `export --status <id>` for the result, and the',
  'conversation is woken when the file lands. Same encode as the panel’s Export button, so check',
  'what you are about to deliver with `snapshot` first. `--container mp3` is sound only;',
  '`--audio-only` writes `.m4a` from an MP4. With `--from` / `--to` it exports only that slice:',
  'clips crossing the head move their source window, overlays are clipped, markers are dropped,',
  'and the file starts at 0 — a range is a slice of the cut, not a second timeline.',
  '',
  'Markers are named points on the timeline and do not render: `add_marker` ({ time, name? }),',
  '`rename_marker` ({ markerId, name }) and `remove_marker` ({ markerId }), with the ids listed by',
  '`state`. They are the chapter list a person sees and the handles a range export uses.',
  '',
  'Items live on caption, text and graphics tracks — the lanes above the picture. A caption track',
  'holds dialogue cues; a text track holds titles and 花字; a graphics track holds picture-in-picture',
  'boxes. Items are contained by their lane, so a track\'s `hidden` / `locked` flags apply to them.',
  'Subtitles usually arrive from speech recognition as SRT; `add_subtitles` turns cues into one',
  'caption per line on the named (or first) caption track. Add a second language with',
  '`add_track { kind: "caption" }`, then place its cues with `trackId`.',
  'A batch can tidy one transcript without touching titles or 花字: `shift_subtitles` moves every',
  'caption by `by` seconds, `replace_subtitle_text` rewords them, `dedupe_subtitles` drops the',
  'shorter copy of a repeated line, and `style_subtitles` merges one style into all of them. Each',
  'accepts optional `from` / `to` timeline seconds and a `trackId` to limit the batch. Re-transcribing',
  'is `clear_subtitles` (same range/track) followed by `add_subtitles`, so the old lines do not stack.',
  '`move_overlay` moves an item to another matching lane; `add_overlay.trackId` picks one at',
  'creation. A track paints above the ones before it, and `state` names each item\'s lane.',
  'A text overlay can arrive and leave — `animation: { preset, inDuration?, outDuration? }` with',
  'fade / slide-left / slide-right / slide-up / slide-down / scale / typewriter — and `state` prints',
  'the preset it carries. Preview and export evaluate the same formula.',
  'A text overlay may also name a 花字 template instead of hand-writing a style: `add_overlay` with',
  '"template": "<id>" (neon, impact, badge, lower-third, quote, bar, stamp, glow). The catalog is',
  'shared with the panel gallery, so both produce the same overlay; stated fields win.',
  '',
  'Every clip carries its own sound: `volume` (0..1) and `muted` apply to that clip alone. A video',
  'clip can hand its sound to an audio clip with `detach_audio`; the picture is then muted so the',
  'same sound is not heard twice. `fade` ({ fadeIn, fadeOut } in seconds) ramps a clip in and out.',
  'Mute and solo belong to a track (`set_track_audio`) and affect sound only — the picture keeps',
  'playing. A picture-in-picture overlay is silent unless it sets "muted": false.',
  '',
  'Volume keyframes (`automation`) are how ducking is stored. `apply_ducking` ({ id, sourceTrackId,',
  'preset? }) analyses the trigger track and bakes the envelope onto the ducked clip (the panel’s',
  'button does the same with its own waveform peaks); `set_automation` writes points by hand, and',
  '`clear_ducking` removes both. `state` shows the keyframe count and whether a duck was baked.',
  '',
  '`cut_on_beats` ({ id, src?, mode? }) analyses a clip’s sound and cuts every track at its beats,',
  'downbeats or onsets — one call for what `beats --clip` + `cut_at` does in two.',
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
  'picture keeps the look it had. The ripple covers the whole cut by default, so captions and',
  'detached sound follow the picture; pass "ripple": "track" to move only the frozen lane. It is',
  'silent — add audio if the hold should be heard.',
  '',
  '`effect` is colour grading: brightness / contrast / saturation 0..2 (1 is neutral), hue in',
  'degrees -180..180, blur in composition pixels 0..20, plus a named preset (cinema, warm, cool,',
  'vivid, mono, fade). Preview and export apply the same filter string, so a graded frame matches.',
  '`set_effect` with `clear: true` removes the grade.',
  '',
  '`audioEffect` is the tone of the clip\'s own sound: `highpass` in Hz (0 off), `bass` / `mid` /',
  '`treble` in dB -12..12, and `compress` for a gentle compressor. Two mastering switches sit beside',
  'them: `normalize` brings the clip to a common RMS (about -18 dBFS), and `denoise` gates steady',
  'hiss between sentences — a downward expander, not spectral repair. Both are measured from the',
  'source and applied as gain curves, so the preview and the exported file match.',
  '`set_audio_effect` merges; `clear: true` removes the tone.',
  '',
  '`speed` (0.1..100) retimes a clip: the source window it uses stays the same and its timeline',
  'length scales with the rate (2x halves it, 0.5x doubles it), and its own sound runs at the same',
  'rate (varispeed, pitch follows). The rest of the track ripples with it, so a packed cut stays',
  'packed; pass "ripple": false to rescale the clip alone and arrange the neighbours yourself.',
  'Only moving material has a rate — a still or a held frame is resized with trim_clip instead.',
  '`set_speed` writes it.',
  '',
  'Tracks carry a name, and three flags beyond sound: `locked` refuses clip edits (the panel too),',
  '`hidden` drops a video track\'s picture while its sound keeps playing, and `move_track` reorders',
  'the stack — for video, a higher position paints above the ones below it. `remove_track` drops a',
  'track with its clips; the only video track is kept so the cut still has a picture.',
  '',
  '`set_settings` changes the composition: width and height are the output frame. Text sizes,',
  'stroke widths, shadow blur, picture-in-picture frame widths and clip blur scale with the height',
  'ratio, so a 16:9 cut moved to 9:16 keeps the same share of the frame; boxes and positions are',
  'normalized and need no work. Pass "rescale": false to resize the canvas alone.',
  '',
  '`cut_at` cuts every track at the moments you give it (a beat grid, a shot list) in one pass;',
  'split_clip does one clip at one moment. A split keeps volume, mute, transform and a baked duck,',
  'keeps fades on the edges they belong to, and leaves the incoming transition on the head.',
  '',
  '`fcpxml` writes the cut as FCPXML 1.9 — the base video track becomes the spine (gaps keep the',
  'holes), upper video tracks and sound tracks become connected clips on their own lanes. Speed',
  'changes travel as `timeMap`s, and a held frame is a constant one; transitions, overlays, grades',
  'and gains stay behind in the .reel.',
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
  'starting exactly where it does. It is centred on the cut: crossfade blends the two pictures,',
  'wipe-left reveals it from the left, slide-left pushes it in from the right, zoom settles it from',
  '85% while fading, and dip-black / dip-white pass through that colour. The side outside its own',
  'window holds its edge frame, so the picture never jumps.',
  '',
  '`set_mask` masks a clip\'s picture with a rectangle, ellipse or polygon. Bounds are fractions of',
  'the **composition**, so the mask does not travel with the clip\'s transform or keyframes;',
  '`feather` softens the edge (px), `expansion` grows or shrinks it (px), `inverted` keeps the',
  'outside, and `opacity` makes the reveal partial. A polygon\'s `points` are 0..1 inside its own',
  'bounds. One mask per clip in this version — setting it again replaces it; `clear_mask` removes it.',
  'Add `keyframes: [{ time, x, y, width, height, opacity?, easing? }]` to animate the box — a face',
  'track, a growing spotlight, a reveal that follows a pan. Times are clip-local and interpolation',
  'holds at both ends; `easing` is the segment arriving at that keyframe. `keyframes: []` clears the',
  'animation and keeps the last static box.',
  '',
  '`set_effect` carries regional blur too: `regions: [{ x, y, w, h, mode: "blur"|"mosaic", strength }]`',
  'in composition fractions — a watermark, a logo, a face. The region is sampled from the clip after',
  'its grade and before its mask; `strength` is the blur radius or the mosaic cell size in pixels.',
  '`clearRegions: true` removes them and leaves the grade alone. `set_transform` takes',
  '`flipX: true` to mirror the picture horizontally (a keyframed flip switches halfway through).',
  '',
  'Operations (a batch of 1–50):',
  '  { "op": "add_track",   "kind": "video" | "audio" | "caption" | "text" | "graphics" }',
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
  '  { "op": "add_subtitles", "path": "assets/voice.srt", "trackId": "subtitle-1" }',
  '  { "op": "add_subtitles", "srt": "1\\n00:00:01,000 --> 00:00:03,000\\n你好\\n" }',
  '  { "op": "add_subtitles", "cues": [{ "start": 1, "end": 3, "text": "你好" }], "style": { "fontSize": 54 } }',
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
  '  { "op": "set_track_audio", "trackId": "audio-1", "muted": false, "solo": true }',
  '  { "op": "set_track",   "trackId": "video-1", "name": "主画面", "locked": false, "hidden": false }',
  '  { "op": "move_track",  "trackId": "video-2", "index": 0 }',
  '  { "op": "remove_track", "trackId": "video-2" }',
  '  { "op": "set_automation", "id": "clip-1", "points": [{ "time": 0, "value": 1 }, { "time": 4.2, "value": 0.35 }] }',
  '  { "op": "apply_ducking", "id": "clip-music", "sourceTrackId": "audio-2", "preset": "moderate" }',
  '  { "op": "cut_on_beats", "id": "clip-music", "mode": "beats" }',
  '  { "op": "clear_ducking", "id": "clip-1" }',
  '  { "op": "set_transform", "id": "clip-1", "scale": 1.1, "x": 0.05, "opacity": 0.9 }',
  '  { "op": "set_keyframes", "id": "clip-1", "keyframes": [',
  '      { "time": 0, "transform": { "scale": 1 }, "opacity": 1 },',
  '      { "time": 4, "transform": { "scale": 1.3, "x": 0.2 }, "opacity": 0.6, "easing": "ease-in-out" } ] }',
  '  { "op": "clear_keyframes", "id": "clip-1" }',
  '  { "op": "set_crop",  "id": "clip-1", "x": 0.1, "y": 0, "w": 0.8, "h": 1 }',
  '  { "op": "set_crop",  "id": "clip-1", "clear": true }',
  '  { "op": "set_mask",  "id": "clip-1", "shape": "ellipse", "x": 0.3, "y": 0.2, "width": 0.4, "height": 0.6, "feather": 24 }',
  '  { "op": "set_mask",  "id": "clip-1", "shape": "polygon", "points": [{ "x": 0.5, "y": 0 }, { "x": 1, "y": 1 }, { "x": 0, "y": 1 }], "inverted": true }',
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
  '  { "op": "set_transform", "id": "clip-1", "flipX": true }',
  '  { "op": "set_speed",   "id": "clip-1", "speed": 2 }',
  '  { "op": "set_effect",  "id": "clip-1", "clear": true }',
  '  { "op": "set_audio_effect", "id": "clip-1", "highpass": 120, "bass": 2, "compress": true }',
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
  'A batch is one edit: it applies whole or not at all. A panel showing this cut takes the new',
  'revision as one undo step; one that still owes a write of its own asks before reloading.',
].join('\n')

/**
 * Every verb this tool answers. Checked before a cut is resolved, so a typo is named rather than
 * read as a cut handle (and a conversation with no cuts still gets a useful answer).
 */
const VERBS = new Set([
  'list',
  'create',
  'state',
  'probe',
  'beats',
  'snapshot',
  'export',
  'subtitles',
  'voice',
  'fcpxml',
  'jianying',
  'apply',
])

function tokenize(command: string | string[]): string[] {
  if (Array.isArray(command)) return command
  return command.match(/"[^"]*"|'[^']*'|\S+/g)?.map((token) => token.replace(/^["']|["']$/g, '')) ?? []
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
 * A media overlay stores its source as an absolute path, like a clip does. A relative one is
 * resolved once, when the overlay is written; the cut is workspace-level and read by any
 * conversation, so the file must not depend on who opens it.
 */
function absoluteOverlaySource<T>(overlay: T, roots: ContentFolders): T {
  const record = overlay as Record<string, unknown>
  if (record.kind !== 'media' || typeof record.src !== 'string') return overlay
  const resolved = resolveFilePath(record.src, roots)
  if (!resolved.ok) throw new Error(resolved.error)
  return { ...record, src: resolved.path } as T
}

function cutsOf(workspaceRoot: string): string[] {
  const dir = getWorkspaceReelsPath(workspaceRoot)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => isReelPath(name))
    .map((name) => join(dir, name))
}

const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path
const cutNameOf = (path: string) => reelNameOf(path)

/** A name a file can carry on every platform; a cut is addressed by its path. */
const safeName = (value: string) => value.replace(/[\\/:*?"<>|]/g, '_').trim() || 'cut'

/** One export job, in the words the agent will repeat to the person. */
function describeExport(job: ReelExportJob): string {
  const elapsed = ((job.completedAt ?? Date.now()) - job.startedAt) / 1000
  const what = job.audioOnly ? `sound only, ${job.container === 'mp3' ? 'mp3' : 'm4a'}` : job.container
  if (job.status === 'running') {
    const percent = job.progress !== undefined ? `${Math.round(job.progress * 100)}%, ` : ''
    return `${job.id}: still rendering (${percent}${elapsed.toFixed(0)}s) → ${job.outPath} (${what})`
  }
  if (job.status === 'failed') {
    return `${job.id}: failed — ${job.message ?? 'no reason given'} (the cut itself is untouched)`
  }
  if (job.status === 'cancelled') {
    return `${job.id}: cancelled — no file was kept (the cut itself is untouched)`
  }
  const timeline = job.duration ? `, ${job.duration.toFixed(1)}s of timeline` : ''
  return `${job.id}: completed in ${elapsed.toFixed(1)}s → ${job.outPath} (${what}${timeline})`
}


function readCut(path: string): EditDocument {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
  return normalizeDocument(parsed, cutNameOf(path))
}

/**
 * Write one revision, refusing a stale base.
 *
 * The composite verbs (`voice`, `subtitles --auto`) commit the same way a batch does: frame-snap
 * first, then re-read and refuse if the panel landed a revision while this one was being built.
 * Without that guard two writers silently replace each other.
 */
function commitCut(
  path: string,
  doc: EditDocument,
  next: EditDocument,
): { written?: EditDocument; error?: ToolResult } {
  const quantized = quantizeDocument(next)
  const written: EditDocument = { ...quantized, revision: doc.revision + 1 }
  try {
    const latest = readCut(path)
    if (latest.revision !== doc.revision) {
      return {
        error: fail(
          `This cut moved to revision ${latest.revision} while the change was being built (you read ${doc.revision}). Read it again, then retry.`,
        ),
      }
    }
    writeFileSync(path, JSON.stringify(written, null, 2))
  } catch (error) {
    return { error: fail(`Could not write ${path}: ${(error as Error).message}`) }
  }
  return { written }
}

function summarize(path: string, doc: EditDocument): string {
  const fps = doc.settings.frameRate
  const lines = [
    `${nameOf(path)} — ${doc.name} (rev ${doc.revision})`,
    `${doc.settings.width}×${doc.settings.height} @ ${doc.settings.frameRate}fps · ${durationOf(doc).toFixed(2)}s (${Math.round(durationOf(doc) * doc.settings.frameRate)}f) · ${clipsOf(doc).length} clip(s)`,
  ]
  for (const track of doc.tracks) {
    const flags = `${track.name ? ` · ${track.name}` : ''}${track.muted ? ' · muted' : ''}${track.solo ? ' · solo' : ''}${track.locked ? ' · locked' : ''}${track.hidden ? ' · hidden' : ''}`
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
        ? ` · effect${clip.effect.regions?.length ? ` +${clip.effect.regions.length} region(s)` : ''}`
        : ''
      const tone = clip.audioEffect
        ? ` · tone${clip.audioEffect.normalize ? ' +norm' : ''}${clip.audioEffect.denoise ? ' +denoise' : ''}`
        : ''
      const rate = clipSpeed(clip) !== 1 ? ` · ${clipSpeed(clip)}x` : ''
      const transition = clip.transition
        ? ` · transition ${Math.round(clip.transition.duration * fps)}f`
        : ''
      lines.push(
        `    ${clip.id}  ${clip.src}  start ${clip.start.toFixed(2)}s (f${Math.round(clip.start * fps)}) · in ${clip.in.toFixed(2)}s · ${clip.duration.toFixed(2)}s (${Math.round(clip.duration * fps)}f)${audio}${fade}${automation}${ducking}${placement}${crop}${freeze}${grade}${tone}${rate}${transition}`,
      )
    }
  }
  if (clipsOf(doc).length === 0) lines.push('  (empty — add media in the panel, or with add_clip)')
  for (const track of itemTracksOf(doc)) {
    for (const overlay of track.items) {
      const label = overlay.kind === 'media' ? overlay.src : JSON.stringify(overlay.text ?? '')
      const level = resolveOverlayVolume(overlay)
      const audio = overlay.kind === 'media' ? (level > 0 ? ` · vol ${Math.round(level * 100)}%` : ' · silent') : ''
      const animation = overlay.animation ? ` · ${overlay.animation.preset}` : ''
      const frame = overlay.frame ? ` · frame ${overlay.frame.width}px` : ''
      lines.push(
        `  ${overlay.id} (${overlay.kind}${overlay.preset ? `/${overlay.preset}` : ''}) @ ${track.id}  start ${overlay.start.toFixed(2)}s (f${Math.round(overlay.start * fps)}) · ${overlay.duration.toFixed(2)}s (${Math.round(overlay.duration * fps)}f)${audio}${animation}${frame}  ${label}`,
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
      `  ${mask.id} (mask/${mask.shape})  clip ${mask.clipId} · x ${mask.x.toFixed(2)} y ${mask.y.toFixed(2)} w ${mask.width.toFixed(2)} h ${mask.height.toFixed(2)} · feather ${mask.feather}px · expand ${mask.expansion}px${mask.inverted ? ' · inverted' : ''}${mask.opacity < 1 ? ` · opacity ${Math.round(mask.opacity * 100)}%` : ''}${animated}`,
    )
  }
  return lines.join('\n')
}

/**
 * One overlay, cleaned up and given an id nothing else in this cut uses. Shared by
 * `add_overlay` and `add_subtitles`, so a cue and a hand-made box take the same path in.
 */
function appendOverlay(doc: EditDocument, raw: unknown): EditDocument {
  const all = itemsOf(doc)
  const requestedTrack =
    raw && typeof raw === 'object' && typeof (raw as { trackId?: unknown }).trackId === 'string'
      ? String((raw as { trackId: string }).trackId).trim()
      : ''
  const normalized = normalizeOverlay(raw, all.length)
  if (!normalized) throw new Error('an overlay needs text (caption|text) or src (media)')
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
  if (!track) throw new Error(`no track ${raw} in this cut`)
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

export async function handleReelTool(ctx: SessionToolContext, args: ReelToolArgs): Promise<ToolResult> {
  const tokens = tokenize(args.command ?? [])
  const { verb, flags } = parse(tokens)
  if (verb === 'help' || verb === '--help' || verb === '-h') {
    const topic = tokens[1]?.toLowerCase()
    return text(topic === 'all' || topic === 'full' || topic === '--all' ? HELP_DETAIL : HELP)
  }
  if (!VERBS.has(verb)) {
    return text(`Unknown command "${verb}" — try ${[...VERBS].join(', ')}.\n\n${HELP}`)
  }

  // Cuts live at the workspace level, like tweaks: `<workspace>/reels/`. A conversation needs no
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
    return fail('这个会话没有工作区，剪辑没有地方可放：先在一个工作区里打开它。')
  }
  const cutsDir = getWorkspaceReelsPath(workspaceRoot)
  const cuts = cutsOf(workspaceRoot)

  if (verb === 'create') {
    const requested = (flags.get('name') ?? '').trim()
    const namedFile = flags.get('file')
    let path: string
    if (namedFile) {
      const resolved = resolveFilePath(namedFile, roots)
      if (!resolved.ok) return fail(resolved.error)
      if (!isInside(cutsDir, resolved.path)) {
        return fail(`剪辑要放在工作区的 reels 文件夹里：${resolved.path} 不在 ${cutsDir} 内。`)
      }
      path = resolved.path
    } else {
      path = join(cutsDir, `${safeName(requested || `剪辑 ${cuts.length + 1}`)}${REEL_EXTENSION}`)
    }
    if (existsSync(path)) {
      return fail(`${path} already exists. Open it with state, or pick another name.`)
    }
    const name = requested || cutNameOf(path)
    const settings: EditSettings = { ...DEFAULT_SETTINGS }
    for (const key of ['width', 'height', 'frameRate'] as const) {
      const raw = key === 'frameRate' ? flags.get('fps') : flags.get(key)
      if (raw === undefined) continue
      const value = Number(raw)
      if (!Number.isFinite(value) || value <= 0) return fail(`${key} must be a positive number.`)
      settings[key] = key === 'frameRate' ? normalizeFrameRate(value) : value
    }
    try {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, `${JSON.stringify(emptyDocument(name, settings), null, 2)}\n`)
    } catch (error) {
      return fail(`Could not create ${path}: ${(error as Error).message}`)
    }
    return text(
      `Created ${path} — ${settings.width}×${settings.height} @ ${settings.frameRate}fps, revision 0.\n` +
        `Add clips with apply --file ${path} --ops '[{"op":"add_clip","src":"${join(workspaceRoot, 'assets', 'a.mp4')}","duration":4}]'.`,
    )
  }

  if (verb === 'list') {
    if (!cuts.length) {
      return text('This workspace has no cuts yet. Create one with `create --name 预告`, or from the 剪辑 view.')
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
    const probe = reelProbe()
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
    // The conversion is stated with the source's own rate: a cut is written in project seconds,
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
    const reader = reelAudio()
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

    // `--clip` maps source seconds onto the timeline, speed included — that is what a cut needs.
    const clipId = (flags.get('clip') ?? '').trim()
    let clipName = ''
    if (clipId) {
      const wanted = flags.get('file') ?? (cuts.length === 1 ? cuts[0]! : null)
      if (!wanted) {
        return fail('beats --clip needs a cut: this conversation has more than one, so name one with --file.')
      }
      const resolvedCut = resolveFilePath(wanted, roots)
      if (!resolvedCut.ok) return fail(resolvedCut.error)
      let clipDoc: EditDocument
      try {
        clipDoc = readCut(resolvedCut.path)
      } catch (error) {
        return fail(`Could not read ${resolvedCut.path}: ${(error as Error).message}`)
      }
      const clip = findClip(clipDoc, clipId)
      if (!clip) return fail(`no clip ${clipId} in ${reelNameOf(resolvedCut.path)}`)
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

  // `export --status` answers about jobs, not about one cut: a render may have been started before
  // the folder changed, and asking "is it done?" must not require naming the cut again.
  if (verb === 'export' && flags.has('status')) {
    const host = reelExportHost()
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
    const host = reelExportHost()
    if (!host) {
      return fail('这个宿主没有渲染器：导出要由桌面端窗口来编码，这里只有文件。')
    }
    const wanted = (flags.get('cancel') ?? '').trim()
    if (!wanted) return fail('--cancel needs a job id (`export --status` lists them).')
    const job = host.status(wanted)
    if (!job || job.sessionId !== ctx.sessionId) {
      return fail(`No export "${wanted}" in this conversation.`)
    }
    if (job.status !== 'running') {
      return fail(`${wanted} is already ${job.status} — there is nothing to cancel.`)
    }
    if (!host.cancel(wanted)) {
      return fail(`Could not stop ${wanted}; it may have just finished. Ask \`export --status ${wanted}\`.`)
    }
    return text(`Cancelling ${wanted}. Its partial file is removed; the cut itself is untouched.`)
  }

  // Which cut: `--file` (an absolute path or one relative to the session folder), or the only one there is.
  let path: string | null = null
  const named = flags.get('file')
  if (named) {
    const resolved = resolveFilePath(named, roots)
    if (!resolved.ok) return fail(resolved.error)
    path = resolved.path
  } else if (cuts.length === 1) {
    path = cuts[0]!
  } else if (cuts.length === 0) {
    return fail('This conversation has no cuts yet. Create one with `create --name 预告`.')
  } else {
    return fail(
      `This conversation has ${cuts.length} cuts — name one with --file:\n${cuts
        .map((cut) => `  ${cut}`)
        .join('\n')}`,
    )
  }

  if (!existsSync(path)) return fail(`No cut at ${path}.`)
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

  // One frame, drawn by the same compositor the preview and the export use — so what the agent
  // looks at is what the panel shows at that moment, not an approximation of it.
  if (verb === 'snapshot') {
    const render = reelSnapshot()
    if (!render) {
      return fail('这个宿主没有画面渲染器：快照要由桌面端窗口或渲染宿主来画，这里只有文件。')
    }
    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return fail('This cut is empty — add a clip before asking to look at a frame.')
    }
    const clipFlag = (flags.get('clip') ?? '').trim()
    const edgeChoice = (flags.get('edge') ?? '').trim()
    if (edgeChoice && !clipFlag) return fail('--edge needs --clip <id>.')
    if (edgeChoice && edgeChoice !== 'first' && edgeChoice !== 'last') {
      return fail('--edge must be first or last.')
    }
    if (clipFlag && flags.has('at')) return fail('Use --at (timeline seconds) or --clip, not both.')
    const target = clipFlag ? findClip(doc, clipFlag) : null
    if (clipFlag && !target) return fail(`No clip ${clipFlag} in this cut.`)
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
    // for a time the cut does not have". Say which is which.
    const total = durationOf(doc)
    if (total > 0 && at >= total) {
      return fail(`This cut is ${total.toFixed(2)}s long — ${at}s is past its end.`)
    }
    const edgeFlag = flags.get('max-edge')
    const maxEdge = edgeFlag === undefined ? undefined : Number(edgeFlag)
    if (maxEdge !== undefined && (!Number.isFinite(maxEdge) || maxEdge <= 0)) {
      return fail('--max-edge must be a positive number of pixels.')
    }

    const namedOut = (flags.get('out') ?? '').trim()
    let outPath: string
    if (namedOut) {
      const resolved = resolveFilePath(namedOut, roots)
      if (!resolved.ok) return fail(resolved.error)
      outPath = resolved.path
    } else {
      outPath = join(
        cutsDir,
        'frames',
        target
          ? `${safeName(doc.name)}-${target.id}-${edge}.jpg`
          : `${safeName(doc.name)}-${at.toFixed(3)}.jpg`,
      )
    }

    const result = await render({
      document: doc,
      at,
      outPath,
      ...(maxEdge === undefined ? {} : { maxEdge }),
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
    return text(
      `Frame at ${at.toFixed(3)}s${origin} → ${result.path} (${result.width}×${result.height}). Read the file to look at it.${gaps}`,
    )
  }

  // The finished film, as a job. Rendering takes minutes, so nothing here waits: `export` starts
  // it, `export --status` answers, and the host wakes the conversation when the file lands.
  if (verb === 'export') {
    const host = reelExportHost()
    if (!host) {
      return fail('这个宿主没有渲染器：导出要由桌面端窗口来编码，这里只有文件。')
    }

    if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
      return fail('This cut is empty — add a clip before exporting.')
    }

    // A range export is the same renderer over a slice of the cut: clips that cross the head move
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
        return fail(`--from ${from}s is past the end of this cut (${total.toFixed(2)}s).`)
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
      if (containerFlag !== 'mp4' && containerFlag !== 'webm' && containerFlag !== 'mp3') {
        return fail('--container must be mp4, webm or mp3.')
      }
      container = containerFlag
    } else {
      // The name decides when no container is stated, so `--out draft.webm` needs no second flag.
      container = namedExtension === '.webm' ? 'webm' : namedExtension === '.mp3' ? 'mp3' : 'mp4'
    }
    // MP3 carries no picture, so it implies the sound-only render; so does naming the file `.m4a`.
    const audioOnly =
      flags.has('audio-only') || namedExtension === '.m4a' || container === 'mp3'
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
    const overrides: ExportSettings = {
      ...(widthFlag !== undefined ? { width: widthFlag } : {}),
      ...(heightFlag !== undefined ? { height: heightFlag } : {}),
      ...(fpsFlag !== undefined ? { fps: fpsFlag } : {}),
      ...(bitrateFlag !== undefined ? { bitrate: Math.round(bitrateFlag * 1000) } : {}),
      ...(qualityFlag ? { quality: qualityFlag as ExportQuality } : {}),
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
        options: settings,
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
                  `[clip-export-completed] The cut you exported ("${finished.name}") has finished rendering.`,
                  `File: ${finished.outPath} (${finished.duration?.toFixed(1) ?? '?'}s of timeline, ${finished.container}).`,
                  'Tell the user the film is ready and where it is. Do not call export again.',
                ].join('\n')
              : finished.status === 'cancelled'
                ? `[clip-export-cancelled] The export of "${finished.name}" was stopped, and no file was kept. Tell the user briefly.`
                : [
                    `[clip-export-failed] The export of "${finished.name}" did not finish: ${finished.message ?? 'no reason given'}.`,
                    'Tell the user briefly; the cut itself is untouched.',
                  ].join('\n'),
          )
        },
      })
      started.push({ id: job.id, outPath: job.outPath, settings })
    }

    const describe = (entry: (typeof started)[number]): string => {
      const output = resolveExportSettings(exportDoc, entry.settings)
      const what = audioOnly
        ? `sound only, ${container === 'mp3' ? 'mp3' : 'm4a'}`
        : `${output.width}×${output.height} @ ${output.fps}fps, ${container}${
            entry.settings.bitrate !== undefined
              ? `, ${Math.round(entry.settings.bitrate / 1000)} kbps`
              : ''
          }`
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
      `Rendering ${started.length} versions of this cut:\n${started
        .map(describe)
        .join('\n')}\nThey run in the background — do not wait. Ask \`export --status <id>\` for ` +
        'each; the conversation is also woken as each lands.',
    )
  }

  // Speech → subtitles in one call. The recogniser is a host seam (the agent runtime has the
  // person's speech settings and decoder), and a clip maps the source's clock onto the timeline —
  // its window and speed decide where a cue lands.
  if (verb === 'subtitles' && flags.has('auto')) {
    const transcriber = reelTranscriber()
    if (!transcriber) {
      return fail(
        '这个宿主没有语音识别器：自动字幕要由 agent 运行时提供。先用 asr_tool 转写，再用 add_subtitles。',
      )
    }
    const clipFlag = (flags.get('clip') ?? '').trim()
    const target = clipFlag ? findClip(doc, clipFlag) : null
    if (clipFlag && !target) return fail(`No clip ${clipFlag} in this cut.`)
    const srcFlag = (flags.get('src') ?? '').trim()
    let source: string | null = target?.src ?? null
    if (srcFlag) {
      const resolved = resolveFilePath(srcFlag, roots)
      if (!resolved.ok) return fail(resolved.error)
      source = resolved.path
    }
    if (!source) {
      return fail('subtitles --auto needs --src <media>, or --clip <id> to use that clip’s file.')
    }

    const language = (flags.get('language') ?? '').trim()
    const transcript = await transcriber({
      sessionId: ctx.sessionId,
      workspaceRootPath: ctx.workspacePath,
      path: source,
      ...(language && language !== 'auto' ? { language } : {}),
    })
    if (!transcript.ok || !transcript.cues?.length) {
      return fail(transcript.message ?? 'No speech was detected in that recording.')
    }

    const speed = Math.max(0.1, target?.speed ?? 1)
    const cues: SubtitleCue[] = target
      ? transcript.cues.flatMap((cue) => {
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
      : transcript.cues
    if (cues.length === 0) {
      return fail('Speech was found, but none of it falls inside that clip’s window.')
    }

    const presetFlag = (flags.get('preset') ?? '').trim()
    if (presetFlag && !isTextPreset(presetFlag)) {
      return fail(
        `Unknown subtitle preset ${presetFlag}. Choose: ${Object.keys(TEXT_PRESETS).join(', ')}.`,
      )
    }
    const trackFlag = (flags.get('track') ?? '').trim()
    let subtitleTrack: string | undefined
    if (trackFlag) {
      const track = doc.tracks.find((candidate) => candidate.id === trackFlag)
      if (!track) return fail(`No track ${trackFlag} in this cut.`)
      if (track.kind !== 'caption') {
        return fail(`${trackFlag} is a ${track.kind} track; subtitles live on caption tracks.`)
      }
      subtitleTrack = track.id
    } else {
      subtitleTrack = doc.tracks.find((track) => track.kind === 'caption')?.id
    }
    // `--replace` is the retake path: re-transcribing should not stack the old lines. It only
    // clears the target track, so a second language keeps its own captions.
    let next = flags.has('replace')
      ? clearSubtitles(doc, subtitleTrack ? { trackId: subtitleTrack } : undefined)
      : doc
    for (const overlay of overlaysFromCues(cues, {
      ...(presetFlag ? { preset: presetFlag as TextPreset } : {}),
    })) {
      next = addOverlay(next, subtitleTrack ? { ...overlay, trackId: subtitleTrack } : overlay)
    }
    next = quantizeDocument(next)
    const written: EditDocument = { ...next, revision: doc.revision + 1 }
    try {
      const latest = readCut(path)
      if (latest.revision !== doc.revision) {
        return fail(
          `This cut moved to revision ${latest.revision} while the transcript was being built (you read ${doc.revision}). Read it again, then retry.`,
        )
      }
      writeFileSync(path, JSON.stringify(written, null, 2))
    } catch (error) {
      return fail(`Could not write ${path}: ${(error as Error).message}`)
    }
    return text(
      `Transcribed ${source} into ${cues.length} subtitle cue(s)${target ? ` mapped onto clip ${target.id}` : ''} → ${path}, now revision ${written.revision}.`,
    )
  }

  // Text → a voice-over in one call: synthesize, write the file, place it on an audio track, and
  // (when asked) lay the script down as subtitles. The audio is the artifact; the timeline points
  // at it. Music ducking stays a separate `apply_ducking`, because it needs the music's peaks.
  if (verb === 'voice') {
    const synth = reelSynthesizer()
    if (!synth) {
      return fail('这个宿主没有语音合成器：要由 agent 运行时提供。')
    }
    const fileFlag = (flags.get('text-file') ?? '').trim()
    let spoken = (flags.get('text') ?? '').trim()
    if (fileFlag) {
      const resolved = resolveFilePath(fileFlag, roots)
      if (!resolved.ok) return fail(resolved.error)
      spoken = readFileSync(resolved.path, 'utf8').trim()
    }
    if (!spoken) return fail('voice needs --text "…" or --text-file <path>.')

    const voiceId = (flags.get('voice') ?? '').trim()
    const language = (flags.get('language') ?? '').trim()
    const speedFlag = flags.get('speed')
    const speed = speedFlag === undefined ? undefined : Number(speedFlag)
    if (speed !== undefined && (!Number.isFinite(speed) || speed < 0.5 || speed > 2)) {
      return fail('--speed must be between 0.5 and 2.0.')
    }
    const instructions = (flags.get('instructions') ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
    const atFlag = flags.get('at')
    const at = atFlag === undefined ? undefined : Number(atFlag)
    if (at !== undefined && (!Number.isFinite(at) || at < 0)) {
      return fail('--at must be seconds on the timeline.')
    }

    const result = await synth({
      sessionId: ctx.sessionId,
      workspaceRootPath: ctx.workspacePath,
      text: spoken,
      ...(voiceId ? { voiceId } : {}),
      ...(language && language !== 'auto' ? { language } : {}),
      ...(speed !== undefined ? { speed } : {}),
      ...(instructions.length > 0 ? { instructions } : {}),
      // Bailian returns sentence clocks only on its streaming route; ask when captions are wanted.
      ...(flags.has('subtitles') ? { wantTimestamps: true } : {}),
    })
    if (!result.ok || !result.audio) return fail(result.message ?? '语音合成失败。')

    const format = result.format ?? 'mp3'
    const outPath = join(
      cutsDir,
      'assets',
      `${safeName(doc.name)}-voice-${Date.now().toString(36)}.${format}`,
    )
    try {
      mkdirSync(dirname(outPath), { recursive: true })
      writeFileSync(outPath, result.audio)
    } catch (error) {
      return fail(`Could not write ${outPath}: ${(error as Error).message}`)
    }

    let duration = result.duration ?? 0
    if (!(duration > 0)) {
      const probe = reelProbe()
      if (probe) {
        try {
          const [info] = await probe([outPath])
          duration = info?.duration ?? 0
        } catch {
          // Measured as zero below, with a sentence naming the file.
        }
      }
    }
    if (!(duration > 0)) {
      return fail(`合成好了，但量不出这段音频的长度：${outPath}。用 add_clip 手动放上时间线。`)
    }
    duration = Math.max(0.05, Math.round(duration * 1000) / 1000)

    // Target track: the one named, the first audio track, or a new one.
    const trackFlag = (flags.get('track') ?? '').trim()
    let next = doc
    let track = trackFlag ? doc.tracks.find((candidate) => candidate.id === trackFlag) : undefined
    if (trackFlag && !track) return fail(`No track ${trackFlag} in this cut.`)
    if (track && track.kind !== 'audio') {
      return fail(`${track.id} is a ${track.kind} track; a voice-over needs an audio track.`)
    }
    if (!track) {
      track = doc.tracks.find((candidate) => candidate.kind === 'audio')
      if (!track) {
        next = addTrack(next, 'audio')
        track = next.tracks[next.tracks.length - 1]!
      }
    }
    const start =
      at ?? track.clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0)
    next = addClip(next, { src: outPath, duration, start, trackId: track.id })

    // `--subtitles` lays the script down with the voice. A provider that returns sentence clocks
    // (Bailian streaming) gives exact cues; otherwise the script is split across the audio.
    let cueCount = 0
    if (flags.has('subtitles')) {
      let cues: SubtitleCue[]
      if (result.sentences && result.sentences.length > 0) {
        cues = result.sentences.map((sentence) => ({
          start: start + sentence.start,
          end: start + sentence.end,
          text: sentence.text,
        }))
      } else {
        const lines = spoken
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
        const total = lines.reduce((sum, line) => sum + line.length, 0) || 1
        let cursor = start
        cues = []
        for (const line of lines) {
          const span = (line.length / total) * duration
          cues.push({ start: cursor, end: cursor + span, text: line })
          cursor += span
        }
      }
      const subtitleTrack = next.tracks.find((candidate) => candidate.kind === 'caption')?.id
      if (flags.has('replace')) {
        next = clearSubtitles(next, subtitleTrack ? { trackId: subtitleTrack } : undefined)
      }
      for (const overlay of overlaysFromCues(cues)) {
        next = addOverlay(next, subtitleTrack ? { ...overlay, trackId: subtitleTrack } : overlay)
      }
      cueCount = cues.length
    }

    const committed = commitCut(path, doc, next)
    if (committed.error) return committed.error
    return text(
      `Voice-over: ${outPath} (${duration.toFixed(2)}s, ${result.voice ?? 'default voice'}) on ` +
        `${track.id} at ${start.toFixed(2)}s` +
        `${cueCount > 0 ? `, with ${cueCount} subtitle line(s)` : ''} → ${path}, now revision ` +
        `${committed.written!.revision}. Duck music under it with \`apply_ducking\`.`,
    )
  }

  // Subtitles out: the same overlays the panel shows, as SRT another tool can take.
  if (verb === 'subtitles') {
    const trackFlag = (flags.get('track') ?? '').trim()
    let subtitleTrack: string | undefined
    if (trackFlag) {
      const track = doc.tracks.find((candidate) => candidate.id === trackFlag)
      if (!track) return fail(`No track ${trackFlag} in this cut.`)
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
          : 'This cut has no subtitle overlays yet. Add them with add_subtitles (srt, path or cues), or import an .srt in the panel.',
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

  // The cut as FCPXML: the structure (timing, layers, sources) another editor can open.
  if (verb === 'fcpxml') {
    if (clipsOf(doc).length === 0) return text('This cut has no clips to export yet.')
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
      `Wrote ${path} as FCPXML to ${resolved.path}. Picture, timing and layers travel; transitions, overlays and grades stay in the .reel.`,
    )
  }

  // The cut as a 剪映 / CapCut draft — the panel's "导出为剪映" button, for the agent. The draft
  // JSON is shared (`toJianyingDraft`); installing it (draft folder, scaffold, registration) is the
  // desktop's job, so this asks through the same host seam `snapshot` and `export` use.
  if (verb === 'jianying') {
    if (clipsOf(doc).length === 0) return text('This cut has no clips to export yet.')
    const host = reelJianyingHost()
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
    if (flags.has('json')) {
      return text(JSON.stringify({ path: result.path, flavor, warnings: draft.warnings }, null, 2))
    }
    const warnings = draft.warnings.length ? `\n${draft.warnings.join('\n')}` : ''
    return text(
      `Installed a ${appName} draft at ${result.path}. Restart ${appName} to see it in the draft list.${warnings}`,
    )
  }

  // Every other verb returned above; `apply` is the only one left.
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
          const resolved = resolveFilePath(opsValue.slice(1), roots)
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
    return fail(`This cut is at revision ${doc.revision}, not ${stated}. Read it again, then retry.`)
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
  const probe = reelProbe()
  if (probe && unresolved.length) {
    const files: Array<{ path: string }> = []
    for (const src of unresolved) {
      const file = resolveFilePath(src, roots)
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
    const file = resolveFilePath(src, roots)
    if (!file.ok) return null
    const known = probed.get(file.path)
    if (known !== undefined) return known
    if (unknownSources.has(file.path)) return null
    const host = reelProbe()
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
  try {
    for (const [index, op] of ops.entries()) {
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
          next = addTrack(next, kind)
          break
        }
        case 'add_clip': {
          const src = typeof op.src === 'string' ? op.src : ''
          if (!src) throw new Error('add_clip needs a src (an absolute path, or relative to the conversation’s own folder)')
          const file = resolveFilePath(src, roots)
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
            throw new Error(`no track ${trackId} in this cut`)
          }
          const targetTrack = trackId ? next.tracks.find((track) => track.id === trackId) : undefined
          if (targetTrack && isItemTrackKind(targetTrack.kind)) {
            throw new Error(`track ${trackId} is a ${targetTrack.kind} track; media needs a video or audio track`)
          }
          if (targetTrack?.locked) {
            throw new Error(`track ${trackId} is locked (unlock it with set_track)`)
          }
          // A cut stores an absolute path: `assets/a.mp4` is resolved once, here, not on every read.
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
          if (!track) throw new Error(`no track ${trackId} in this cut (state lists them)`)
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
              const file = resolveFilePath(src, roots)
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
              const file = resolveFilePath(src, roots)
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
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          const start = Number(op.start)
          if (!Number.isFinite(start) || start < 0) throw new Error('move_clip needs a start >= 0')
          next = moveClip(next, id, start)
          break
        }
        case 'trim_clip': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this cut`)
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
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
            throw new Error('add_overlay needs an overlay object (kind caption|text|media, start, duration; text or src)')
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
          const statedKind = (overlay as { kind?: string }).kind
          if (!template && statedKind === undefined) {
            const source = (overlay as { src?: unknown }).src
            const preset = (overlay as { preset?: unknown }).preset
            ;(overlay as { kind: string }).kind =
              typeof source === 'string' && source.trim()
                ? 'media'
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
            if (!track) throw new Error(`no track ${statedTrackId} in this cut`)
            const kind =
              (overlay as { kind?: string }).kind === 'media'
                ? 'media'
                : (overlay as { kind?: string }).kind === 'caption'
                  ? 'caption'
                  : 'text'
            if (!itemFitsTrack({ kind }, track.kind)) {
              throw new Error(
                `overlay kind ${kind} cannot sit on ${track.id} (${track.kind}); use a ${kind === 'media' ? 'graphics' : kind} track`,
              )
            }
          }
          next = appendOverlay(next, absoluteOverlaySource(overlay, roots))
          break
        }
        case 'add_subtitles': {
          let cues: SubtitleCue[] = []
          if (typeof op.srt === 'string') {
            cues = parseSrt(op.srt)
          } else if (typeof op.path === 'string' && op.path.trim()) {
            const resolved = resolveFilePath(op.path.trim(), roots)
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
          const trackId = subtitleTrackId(next, op, true)
          const style = op.style && typeof op.style === 'object' ? (op.style as TextStyle) : undefined
          for (const overlay of overlaysFromCues(cues, {
            ...(typeof op.preset === 'string' ? { preset: op.preset as TextPreset } : {}),
            ...(style ? { style } : {}),
          })) {
            next = appendOverlay(next, trackId ? { ...overlay, trackId } : overlay)
          }
          break
        }
        case 'clear_subtitles': {
          const range = subtitleRange(next, op)
          const before = subtitleOverlaysOf(next, range.trackId).length
          if (before === 0) throw new Error('this cut has no subtitle overlays to clear')
          next = clearSubtitles(next, range)
          if (subtitleOverlaysOf(next, range.trackId).length === before) {
            throw new Error('clear_subtitles found no subtitle starting inside that from/to range')
          }
          break
        }
        case 'shift_subtitles': {
          const range = subtitleRange(next, op)
          if (subtitleOverlaysOf(next, range.trackId).length === 0) {
            throw new Error('this cut has no subtitle overlays to shift')
          }
          const by = Number(op.by)
          if (!Number.isFinite(by)) throw new Error('shift_subtitles needs `by` in seconds')
          next = shiftSubtitles(next, by, range)
          break
        }
        case 'replace_subtitle_text': {
          const trackId = subtitleTrackId(next, op)
          if (subtitleOverlaysOf(next, trackId).length === 0) {
            throw new Error('this cut has no subtitle overlays to edit')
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
            throw new Error('this cut has no subtitle overlays to dedupe')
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
            throw new Error('this cut has no subtitle overlays to style')
          }
          if (!op.style || typeof op.style !== 'object') {
            throw new Error('style_subtitles needs a style object')
          }
          if (op.preset !== undefined && !isTextPreset(op.preset)) {
            throw new Error(`style_subtitles.preset must be one of ${Object.keys(TEXT_PRESETS).join(', ')}`)
          }
          next = styleSubtitles(next, op.style as TextStyle, {
            ...(op.preset === undefined ? {} : { preset: op.preset }),
            range,
          })
          break
        }
        case 'update_overlay': {
          const id = String(op.id ?? '')
          const existing = findOverlay(next, id)
          if (!existing) throw new Error(`no overlay ${id} in this cut`)
          const change = op.change
          if (!change || typeof change !== 'object') throw new Error('update_overlay needs a change object')
          const merged = normalizeOverlay(
            { ...existing, ...(change as Record<string, unknown>), id },
            itemsOf(next).indexOf(existing),
          )
          if (!merged) throw new Error('update_overlay produced an invalid overlay')
          const trackIdChange =
            typeof (change as Record<string, unknown>).trackId === 'string'
              ? String((change as Record<string, unknown>).trackId).trim()
              : undefined
          if (trackIdChange !== undefined) {
            const track = next.tracks.find((candidate) => candidate.id === trackIdChange)
            if (!track) throw new Error(`no track ${trackIdChange} in this cut`)
            if (!itemFitsTrack(merged, track.kind)) {
              throw new Error(`overlay ${id} cannot sit on ${track.id} (${track.kind})`)
            }
          }
          next = updateOverlay(next, id, {
            ...absoluteOverlaySource(merged, roots),
            ...(trackIdChange !== undefined ? { trackId: trackIdChange } : {}),
          })
          break
        }
        case 'move_overlay': {
          const id = String(op.id ?? '')
          const overlay = findOverlay(next, id)
          if (!overlay) throw new Error(`no overlay ${id} in this cut`)
          const trackId = String(op.trackId ?? '')
          const track = next.tracks.find((candidate) => candidate.id === trackId)
          if (!track) throw new Error(`no track ${trackId} in this cut`)
          if (!itemFitsTrack(overlay, track.kind)) {
            throw new Error(`overlay ${id} (${overlay.kind}) cannot sit on ${track.id} (${track.kind})`)
          }
          next = updateOverlay(next, id, { trackId: track.id })
          break
        }
        case 'remove_overlay': {
          const id = String(op.id ?? '')
          if (!findOverlay(next, id)) throw new Error(`no overlay ${id} in this cut`)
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
          if (!overlay) throw new Error(`no clip or overlay ${id} in this cut`)
          if (overlay.kind !== 'media') throw new Error(`overlay ${id} has no sound`)
          next = updateOverlay(next, id, change)
          break
        }
        case 'detach_audio': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          const after = detachAudio(next, id)
          if (after === next) {
            throw new Error(`clip ${id} is already a sound clip, or its sound is already on a sound track`)
          }
          next = after
          break
        }
        case 'set_fade': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
          if (!track) throw new Error(`no track ${trackId} in this cut`)
          if (isItemTrackKind(track.kind)) {
            throw new Error(`${trackId} is a ${track.kind} track; mute and solo belong to sound tracks`)
          }
          const change: { muted?: boolean; solo?: boolean } = {}
          if (typeof op.muted === 'boolean') change.muted = op.muted
          if (typeof op.solo === 'boolean') change.solo = op.solo
          if (Object.keys(change).length === 0) throw new Error('set_track_audio needs muted or solo')
          next = setTrackAudio(next, trackId, change)
          break
        }
        case 'set_track': {
          const trackId = String(op.trackId ?? op.id ?? '')
          if (!next.tracks.some((track) => track.id === trackId)) throw new Error(`no track ${trackId} in this cut`)
          const change: {
            name?: string | null
            locked?: boolean
            hidden?: boolean
            muted?: boolean
            solo?: boolean
          } = {}
          if (op.name !== undefined) change.name = op.name === null ? null : String(op.name)
          for (const key of ['locked', 'hidden', 'muted', 'solo'] as const) {
            if (typeof op[key] === 'boolean') change[key] = op[key] as boolean
          }
          if (Object.keys(change).length === 0) {
            throw new Error('set_track needs a name, locked, hidden, muted or solo')
          }
          next = setTrack(next, trackId, change)
          break
        }
        case 'remove_track': {
          const trackId = String(op.trackId ?? op.id ?? '')
          const track = next.tracks.find((item) => item.id === trackId)
          if (!track) throw new Error(`no track ${trackId} in this cut`)
          if (track.kind === 'video' && next.tracks.filter((item) => item.kind === 'video').length === 1) {
            throw new Error(
              `track ${trackId} is this cut's only video track — add another video track before removing it`,
            )
          }
          next = removeTrack(next, trackId)
          break
        }
        case 'move_track': {
          const trackId = String(op.trackId ?? op.id ?? '')
          if (!next.tracks.some((track) => track.id === trackId)) throw new Error(`no track ${trackId} in this cut`)
          const index = Number(op.index)
          if (!Number.isFinite(index)) throw new Error('move_track needs an index (0-based, in the track stack)')
          next = moveTrack(next, trackId, index)
          break
        }
        case 'set_automation': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
          if (!target) throw new Error(`no clip ${id} in this cut`)
          const sourceTrackId = String(op.sourceTrackId ?? '')
          const sourceTrack = next.tracks.find((track) => track.id === sourceTrackId)
          if (!sourceTrack) throw new Error(`no track ${sourceTrackId} in this cut`)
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
          const reader = reelAudio()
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
          const file = resolveFilePath(rawSrc, roots)
          if (!file.ok) throw new Error(file.error)
          const reader = reelAudio()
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
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          next = clearClipDucking(next, id)
          break
        }
        case 'set_transform': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
          if (!clip) throw new Error(`no clip ${id} in this cut`)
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
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          next = setClipKeyframes(next, id, null)
          break
        }
        case 'set_crop': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
        case 'set_overlay_frame': {
          const id = String(op.id ?? '')
          if (!findOverlay(next, id)) throw new Error(`no overlay ${id} in this cut`)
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
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
          if (op.inverted !== undefined) patch.inverted = op.inverted === true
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
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          next = clearMask(next, id)
          break
        }
        case 'freeze_frame': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
          if (!clip) throw new Error(`no clip ${id} in this cut`)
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
          if (!clip) throw new Error(`no clip ${id} in this cut`)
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
          // Only what the caller names is stored; a preset alone stays a preset, so its numbers
          // keep resolving fresh and the panel's sliders still show them.
          const effect: ClipEffect = {}
          for (const key of ['brightness', 'contrast', 'saturation', 'hue', 'blur'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_effect.${key} must be a number`)
            effect[key] = value
          }
          const cleared = op.clear === true || op.preset === 'none'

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
          } else if (op.clearRegions !== true && !cleared && clip.effect?.regions?.length) {
            effect.regions = clip.effect.regions
          }
          if (op.clearRegions === true) delete effect.regions

          // Removing only the regions is its own edit: keep the grade the clip already has.
          const namesGrade = ['brightness', 'contrast', 'saturation', 'hue', 'blur'].some(
            (key) => op[key] !== undefined,
          )
          if (
            op.clearRegions === true &&
            !cleared &&
            !namesGrade &&
            op.preset === undefined &&
            op.regions === undefined
          ) {
            const base: ClipEffect = { ...(clip.effect ?? {}) }
            delete base.regions
            next = setClipEffect(next, id, Object.keys(base).length > 0 ? base : null)
            break
          }

          if (named) effect.preset = named
          // Leaving the preset out means "keep the look's name"; `preset: "none"` drops it.
          else if (!cleared && op.preset === undefined && clip.effect?.preset) {
            effect.preset = clip.effect.preset
          }
          if (!cleared && Object.keys(effect).length === 0) {
            throw new Error(
              'set_effect needs a preset, a value (brightness/contrast/saturation/hue/blur), regions or clear',
            )
          }
          next = setClipEffect(next, id, Object.keys(effect).length > 0 ? effect : null)
          break
        }
        case 'set_audio_effect': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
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
          for (const key of ['bass', 'mid', 'treble'] as const) {
            if (op[key] === undefined) continue
            const value = Number(op[key])
            if (!Number.isFinite(value)) throw new Error(`set_audio_effect.${key} must be a number (dB)`)
            change[key] = value
          }
          if (typeof op.compress === 'boolean') change.compress = op.compress
          if (typeof op.normalize === 'boolean') change.normalize = op.normalize
          if (typeof op.denoise === 'boolean') change.denoise = op.denoise
          if (Object.keys(change).length === 0) {
            throw new Error(
              'set_audio_effect needs highpass, bass, mid, treble, compress, normalize, denoise or clear',
            )
          }
          next = setClipAudioEffect(next, id, change)
          break
        }
        case 'duplicate_clip': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          next = duplicateClip(next, id)
          break
        }
        case 'ripple_delete': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          next = rippleDelete(next, id)
          break
        }
        case 'close_gap': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          next = closeGap(next, id)
          break
        }
        case 'remove_gaps': {
          const trackId = typeof op.trackId === 'string' ? op.trackId : undefined
          if (trackId && !next.tracks.some((track) => track.id === trackId)) {
            throw new Error(`no track ${trackId} in this cut`)
          }
          next = removeGaps(next, trackId)
          break
        }
        case 'set_transition': {
          const id = String(op.id ?? '')
          const clip = findClip(next, id)
          if (!clip) throw new Error(`no clip ${id} in this cut`)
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
                  ? ` (existing ends: ${ends}s). A transition is centred on a cut, so move this clip onto one first.`
                  : '. Put a clip before it on the same track.'),
            )
          }
          // Centred on the cut, so it may not outrun either side.
          const limit = Math.min(clip.duration, before.duration)
          next = setTransition(next, id, {
            kind: kind as TransitionKind,
            duration: Math.min(wanted, limit),
          })
          const applied = findClip(next, id)?.transition?.duration
          if (applied !== undefined && Math.abs(applied - wanted) > 1e-6) {
            notes.push(
              `${id}: transition ${kind} is ${applied.toFixed(3)}s, not the requested ${wanted.toFixed(3)}s — ` +
                `it is centred on the cut and may not be longer than either neighbour (${before.duration.toFixed(2)}s before, ${clip.duration.toFixed(2)}s here).`,
            )
          }
          break
        }
        case 'clear_transition': {
          const id = String(op.id ?? '')
          if (!findClip(next, id)) throw new Error(`no clip ${id} in this cut`)
          next = clearTransition(next, id)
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
            throw new Error(`no marker ${markerId} in this cut (state lists them)`)
          }
          next = renameMarker(next, markerId, typeof op.name === 'string' ? op.name : '')
          break
        }
        case 'remove_marker': {
          const markerId = String(op.markerId ?? op.id ?? '')
          if (!markerId) throw new Error('remove_marker needs markerId')
          if (!markersOf(next).some((marker) => marker.id === markerId)) {
            throw new Error(`no marker ${markerId} in this cut (state lists them)`)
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
    return fail(`Nothing was written: ${(error as Error).message}`)
  }

  // A batch lands on the frame grid: every cut, cue and keyframe written here is frame accurate.
  next = quantizeDocument(next)

  const written: EditDocument = { ...next, revision: doc.revision + 1 }
  // Media may live outside the workspace; the media host serves absolute picks (never a folder),
  // so a source this batch references is recorded the same way the person's own pick is.
  allowReelMedia([
    ...clipsOf(written).map((clip) => clip.src),
    ...itemsOf(written).flatMap((overlay) =>
      overlay.kind === 'media' && overlay.src ? [overlay.src] : [],
    ),
  ].filter((src) => isAbsolute(src) && !isInside(workspaceRoot, src)))
  try {
    // Re-read right before writing. The panel writes the same file, and it may have landed a
    // revision between this call's read and this line — applying our batch over it would replace
    // their edit while claiming the revision we read. Refuse instead; the caller re-reads.
    const latest = readCut(path)
    if (latest.revision !== doc.revision) {
      return fail(
        `This cut moved to revision ${latest.revision} while the batch was being built (you read ${doc.revision}). Read it again, then retry.`,
      )
    }
    writeFileSync(path, JSON.stringify(written, null, 2))
  } catch (error) {
    return fail(`Could not write ${path}: ${(error as Error).message}`)
  }

  const label = flags.get('label')
  return text(
    `Applied ${ops.length} operation(s) to ${path} — now revision ${written.revision}, ${durationOf(written).toFixed(2)}s (${Math.round(durationOf(written) * written.settings.frameRate)}f at ${written.settings.frameRate}fps)${label ? ` (${label})` : ''}.\n` +
      (notes.length ? `${notes.map((note) => `Note: ${note}`).join('\n')}\n` : '') +
      'Timeline times are seconds on that frame grid; `state --json` has the exact values.\n' +
      'An open panel takes the new revision as one undo step; a panel that owes its own write asks before reloading.',
  )
}
