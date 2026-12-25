/**
 * The timeline's editable command catalog: one schema per `apply` op.
 *
 * The agent's `vocabulary --json`, the CLI and any UI can read the same names, types, ranges,
 * defaults and examples instead of guessing them from prose. It describes the JSON op shapes the
 * timeline tool accepts; it is not a second document format.
 */

export type CommandFieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'time'
  | 'seconds'
  | 'object'
  | 'array'
  | 'json'

export interface CommandField {
  type: CommandFieldType
  required?: boolean
  enum?: readonly string[]
  min?: number
  max?: number
  default?: unknown
  description: string
}

export type CommandArea =
  | 'timeline'
  | 'picture'
  | 'sound'
  | 'text'
  | 'tracks'
  | 'document'
  | 'transition'

export interface TimelineCommandSpec {
  op: string
  area: CommandArea
  summary: string
  fields: Record<string, CommandField>
  example: Record<string, unknown>
}

const id = (description = 'clip id'): CommandField => ({
  type: 'string',
  required: true,
  description,
})
const track = (description = 'track id', required = true): CommandField => ({
  type: 'string',
  required,
  description,
})
const str = (description: string, required = false): CommandField => ({
  type: 'string',
  required,
  description,
})
const text = (description: string): CommandField => ({ type: 'string', description })
const num = (
  description: string,
  extra: Omit<Partial<CommandField>, 'type' | 'description'> = {},
): CommandField => ({ type: 'number', description, ...extra })
const time = (
  description: string,
  extra: Omit<Partial<CommandField>, 'type' | 'description'> = {},
): CommandField => ({ type: 'time', description, ...extra })
const seconds = (
  description: string,
  extra: Omit<Partial<CommandField>, 'type' | 'description'> = {},
): CommandField => ({ type: 'seconds', description, ...extra })
const bool = (
  description: string,
  extra: Omit<Partial<CommandField>, 'type' | 'description'> = {},
): CommandField => ({ type: 'boolean', description, ...extra })
const obj = (description: string): CommandField => ({ type: 'object', description })
const arr = (description: string): CommandField => ({ type: 'array', description })
const en = (
  values: readonly string[],
  description: string,
  extra: Omit<Partial<CommandField>, 'type' | 'description' | 'enum'> = {},
): CommandField => ({
  type: 'enum',
  enum: values,
  description,
  ...extra,
})

const cmd = (
  op: string,
  area: CommandArea,
  summary: string,
  fields: Record<string, CommandField>,
  example: Record<string, unknown>,
): TimelineCommandSpec => ({ op, area, summary, fields, example })

const maskShape = ['rectangle', 'ellipse', 'polygon'] as const
const trackKind = ['video', 'audio', 'caption', 'text', 'graphics'] as const
const animationPreset = [
  'fade-in',
  'fade-out',
  'fade',
  'slide-up',
  'slide-down',
  'slide-left',
  'slide-right',
  'scale-in',
  'slow-zoom',
  'none',
] as const

/** Every `apply` op, in the same vocabulary the panel and the agent share. */
export const TIMELINE_COMMAND_CATALOG: readonly TimelineCommandSpec[] = [
  cmd(
    'add_track',
    'tracks',
    'Add a lane; overlay kinds get their own track.',
    {
      kind: en(trackKind, 'track kind'),
      index: num('insertion index', { min: 0 }),
      language: str('caption track language tag'),
      style: obj('default text style for items on this track'),
      volume: num('audio/video track level', { min: 0, max: 1, default: 1 }),
      fadeIn: seconds('track fade-in length', { min: 0 }),
      fadeOut: seconds('track fade-out length', { min: 0 }),
    },
    { op: 'add_track', kind: 'caption' },
  ),
  cmd(
    'add_clip',
    'timeline',
    'Place a clip on a video or audio track.',
    {
      src: str('bundle- or absolute media path', true),
      trackId: track('target track id', false),
      start: time('timeline start', { default: 0 }),
      duration: seconds('clip length; probed from the file when omitted', { min: 0 }),
      in: seconds('source offset', { min: 0, default: 0 }),
      volume: num('clip level', { min: 0, max: 1, default: 1 }),
      muted: bool('mute this clip'),
      fadeIn: seconds('audio fade in', { min: 0 }),
      fadeOut: seconds('audio fade out', { min: 0 }),
      transition: obj('picture transition {kind, duration}'),
      audioTransition: obj('sound transition {kind, duration}'),
    },
    { op: 'add_clip', src: 'assets/a.mp4', duration: 4.2, start: 0, trackId: 'video-1' },
  ),
  cmd(
    'auto_edit',
    'timeline',
    'Fill a track from beat-driven sources.',
    {
      trackId: track('target track id', false),
      mode: en(['beats', 'downbeats'], 'cut grid'),
      sources: arr('source paths or {src, duration}'),
      beats: arr('beat points [{time, strength}]'),
      downbeats: arr('downbeat times'),
      minClipDuration: seconds('shortest allowed cut', { min: 0 }),
      maxClipDuration: seconds('longest allowed cut', { min: 0 }),
      beatsPerCut: num('beats per cut', { min: 1 }),
      inPoint: en(['walk', 'hold'], 'source in-point strategy'),
    },
    {
      op: 'auto_edit',
      trackId: 'video-1',
      mode: 'downbeats',
      sources: [{ src: 'assets/a.mp4', duration: 8 }],
      downbeats: [0, 2, 4, 6],
    },
  ),
  cmd(
    'move_clip',
    'timeline',
    'Move a clip on the timeline.',
    { id: id(), start: time('new timeline start', { required: true }) },
    { op: 'move_clip', id: 'clip-1', start: 4.5 },
  ),
  cmd(
    'trim_clip',
    'timeline',
    'Trim a clip head/tail or set its source window.',
    {
      id: id(),
      head: seconds('cut from the front', { min: 0 }),
      tail: seconds('cut from the back', { min: 0 }),
      in: seconds('new source offset', { min: 0 }),
      duration: seconds('new clip length', { min: 0 }),
    },
    { op: 'trim_clip', id: 'clip-1', head: 1.2, tail: 0.8 },
  ),
  cmd(
    'split_clip',
    'timeline',
    'Split one clip at a timeline moment.',
    { id: id(), at: time('timeline split moment', { required: true }) },
    { op: 'split_clip', id: 'clip-1', at: 6 },
  ),
  cmd(
    'remove_clip',
    'timeline',
    'Remove a clip from its track.',
    { id: id() },
    { op: 'remove_clip', id: 'clip-1' },
  ),
  cmd(
    'cut_at',
    'timeline',
    'Cut every clip at a list of timeline moments.',
    { times: { type: 'array', required: true, description: 'timeline moments in seconds' } },
    { op: 'cut_at', times: [2.5, 5, 7.5] },
  ),
  cmd(
    'add_overlay',
    'text',
    'Add a caption, title, media, motion or shape overlay.',
    {
      overlay: obj(
        'overlay object. Common: kind (caption|text|media|motion|shape), start, duration (time on the timeline), box {x,y,w,h}, style, trackId, preset, template, opacity, blendMode, animation {preset, inDuration?, outDuration?}, keyframes. Text: text. Media: src. Shape: shape, fill, gradient, stroke, radius, rotate. Motion: componentId ("builtin/<id>" or a project templates/<id>), params (record from `component list`), seed?, componentVersion?. Note: a motion component’s own params.duration is its internal animation timing, distinct from the overlay duration.',
      ),
    },
    {
      op: 'add_overlay',
      overlay: {
        kind: 'motion',
        componentId: 'builtin/kinetic-title',
        params: { headline: 'CYBER PULSE', subline: '第 1 集', duration: 1.2 },
        start: 0,
        duration: 2.4,
        trackId: 'graphics-1',
        animation: { preset: 'fade', inDuration: 0.3, outDuration: 0.4 },
      },
    },
  ),
  cmd(
    'add_subtitles',
    'text',
    'Add cues from SRT text, a file or a cue list.',
    {
      srt: str('SRT text'),
      path: str('path to an .srt file'),
      cues: arr('cues [{start, end, text}]'),
      trackId: track('caption track id', false),
      sourceClipId: str('map source times through this clip window'),
      style: obj('caption style overrides'),
      box: obj('overlay box override'),
      animation: obj('text animation override'),
      preset: str('text preset id'),
      template: str('text template id'),
    },
    { op: 'add_subtitles', path: 'assets/voice.srt', trackId: 'subtitle-1' },
  ),
  cmd(
    'clear_subtitles',
    'text',
    'Remove captions, optionally in a range or on one track.',
    {
      from: time('range start'),
      to: time('range end'),
      trackId: track('caption track id', false),
    },
    { op: 'clear_subtitles', from: 10, to: 20 },
  ),
  cmd(
    'shift_subtitles',
    'text',
    'Shift captions in time.',
    {
      by: seconds('offset in seconds', { required: true }),
      trackId: track('caption track id', false),
    },
    { op: 'shift_subtitles', by: 0.4 },
  ),
  cmd(
    'replace_subtitle_text',
    'text',
    'Find and replace caption wording.',
    {
      id: str('single overlay id'),
      find: str('text to find', true),
      replace: str('replacement text', true),
      wholeWords: bool('match whole words only'),
      trackId: track('caption track id', false),
    },
    { op: 'replace_subtitle_text', find: 'AI', replace: '人工智能' },
  ),
  cmd(
    'dedupe_subtitles',
    'text',
    'Drop duplicate captions, keeping the longer copy.',
    {
      window: seconds('overlap window', { min: 0, default: 0.05 }),
      trackId: track('caption track id', false),
    },
    { op: 'dedupe_subtitles', window: 0.05 },
  ),
  cmd(
    'style_subtitles',
    'text',
    'Merge a style into every caption.',
    {
      style: obj('text style overrides'),
      trackId: track('caption track id', false),
    },
    { op: 'style_subtitles', style: { fontSize: 52 } },
  ),
  cmd(
    'update_overlay',
    'text',
    'Change fields on an existing overlay.',
    { id: id('overlay id'), change: obj('partial overlay fields to merge') },
    { op: 'update_overlay', id: 'ov-1', change: { text: '改一句', start: 1 } },
  ),
  cmd(
    'move_overlay',
    'text',
    'Move an overlay to another compatible track.',
    { id: id('overlay id'), trackId: track('target track id', false), start: time('new start') },
    { op: 'move_overlay', id: 'ov-1', trackId: 'subtitle-2' },
  ),
  cmd(
    'remove_overlay',
    'text',
    'Remove an overlay.',
    { id: id('overlay id') },
    { op: 'remove_overlay', id: 'ov-1' },
  ),
  cmd(
    'set_audio',
    'sound',
    'Set clip or media-overlay level and mute.',
    {
      id: id('clip or media overlay id'),
      volume: num('level', { min: 0, max: 1, default: 1 }),
      muted: bool('mute'),
    },
    { op: 'set_audio', id: 'clip-1', volume: 0.6 },
  ),
  cmd(
    'detach_audio',
    'sound',
    'Give a clip its own sound on an audio track.',
    { id: id() },
    { op: 'detach_audio', id: 'clip-1' },
  ),
  cmd(
    'set_fade',
    'sound',
    'Set clip audio fade in/out.',
    {
      id: id(),
      fadeIn: seconds('fade-in length', { min: 0 }),
      fadeOut: seconds('fade-out length', { min: 0 }),
    },
    { op: 'set_fade', id: 'clip-1', fadeIn: 0.5, fadeOut: 0.8 },
  ),
  cmd(
    'set_track_audio',
    'sound',
    'Set track mute, solo, volume and fades.',
    {
      trackId: track(),
      muted: bool('mute the track'),
      solo: bool('solo the track'),
      volume: num('track level', { min: 0, max: 1, default: 1 }),
      fadeIn: seconds('track fade in', { min: 0 }),
      fadeOut: seconds('track fade out', { min: 0 }),
    },
    { op: 'set_track_audio', trackId: 'audio-1', volume: 0.8, fadeIn: 0.5, fadeOut: 2 },
  ),
  cmd(
    'set_audio_transition',
    'sound',
    'Crossfade the incoming clip with its same-track predecessor.',
    {
      id: id('incoming clip id'),
      kind: en(['crossfade'], 'audio transition kind'),
      duration: seconds('full crossfade length (clamped to both clips)', { min: 0, default: 0.5 }),
    },
    { op: 'set_audio_transition', id: 'clip-2', kind: 'crossfade', duration: 0.6 },
  ),
  cmd(
    'clear_audio_transition',
    'sound',
    'Remove a clip audio crossfade.',
    { id: id() },
    { op: 'clear_audio_transition', id: 'clip-2' },
  ),
  cmd(
    'set_master_fade',
    'sound',
    'Fade the whole cut sound in/out; 0 clears a side.',
    {
      fadeIn: seconds('whole-cut fade in', { min: 0 }),
      fadeOut: seconds('whole-cut fade out', { min: 0 }),
    },
    { op: 'set_master_fade', fadeIn: 0.8, fadeOut: 1.5 },
  ),
  cmd(
    'set_track',
    'tracks',
    'Change track flags, language or default style.',
    {
      trackId: track(),
      locked: bool('refuse clip edits on this track'),
      hidden: bool('hide the track picture'),
      muted: bool('mute track sound'),
      solo: bool('solo track sound'),
      language: str('caption track language'),
      style: obj('default text style'),
    },
    { op: 'set_track', trackId: 'video-1', locked: true },
  ),
  cmd(
    'move_track',
    'tracks',
    'Move a track to another stack index.',
    { trackId: track(), index: num('target index', { required: true, min: 0 }) },
    { op: 'move_track', trackId: 'video-1', index: 1 },
  ),
  cmd(
    'remove_track',
    'tracks',
    'Remove a track and its clips/overlays.',
    { trackId: track() },
    { op: 'remove_track', trackId: 'video-2' },
  ),
  cmd(
    'set_automation',
    'sound',
    'Write clip volume keyframes.',
    {
      id: id(),
      points: arr('points [{time, value}] in clip-local seconds'),
    },
    { op: 'set_automation', id: 'clip-1', points: [{ time: 0, value: 1 }, { time: 4, value: 0.35 }] },
  ),
  cmd(
    'apply_ducking',
    'sound',
    'Bake a ducking envelope under another track.',
    {
      id: id('ducked clip id'),
      sourceTrackId: track('speech track id'),
      preset: en(['gentle', 'moderate', 'strong'], 'ducking intensity'),
    },
    { op: 'apply_ducking', id: 'clip-music', sourceTrackId: 'audio-2' },
  ),
  cmd(
    'cut_on_beats',
    'sound',
    'Cut every track at a clip beat grid.',
    { id: id('beat source clip id'), mode: en(['beats', 'downbeats'], 'grid') },
    { op: 'cut_on_beats', id: 'clip-music', mode: 'beats' },
  ),
  cmd(
    'clear_ducking',
    'sound',
    'Remove baked ducking automation.',
    { id: id() },
    { op: 'clear_ducking', id: 'clip-1' },
  ),
  cmd(
    'set_transform',
    'picture',
    'Set clip placement, opacity and mirror.',
    {
      id: id(),
      x: num('horizontal offset, fraction of frame', { min: -1, max: 1 }),
      y: num('vertical offset, fraction of frame', { min: -1, max: 1 }),
      scale: num('scale factor', { min: 0.05, max: 4 }),
      rotation: num('rotation in degrees'),
      radius: num('corner radius, fraction of shorter side', { min: 0, max: 0.5 }),
      opacity: num('opacity', { min: 0, max: 1 }),
      flipX: bool('mirror horizontally'),
    },
    { op: 'set_transform', id: 'clip-1', scale: 1.1, opacity: 0.9 },
  ),
  cmd(
    'set_keyframes',
    'picture',
    'Write clip placement keyframes.',
    {
      id: id(),
      keyframes: arr('entries [{time, transform, opacity?, easing?}] in clip-local seconds'),
    },
    {
      op: 'set_keyframes',
      id: 'clip-1',
      keyframes: [{ time: 0, transform: { scale: 1 } }, { time: 4, transform: { scale: 1.3 } }],
    },
  ),
  cmd(
    'clear_keyframes',
    'picture',
    'Remove placement keyframes and keep the static transform.',
    { id: id() },
    { op: 'clear_keyframes', id: 'clip-1' },
  ),
  cmd(
    'set_clip_animation',
    'picture',
    'Apply, layer or clear an entrance/exit preset.',
    {
      id: id(),
      preset: en(animationPreset, 'animation preset'),
      inDuration: seconds('entrance length', { min: 0 }),
      outDuration: seconds('exit length', { min: 0 }),
      distance: num('slide distance, fraction of frame', { min: 0, max: 1, default: 0.08 }),
      easing: en(['linear', 'ease-in', 'ease-out', 'ease-in-out'], 'curve override'),
      replaceExisting: bool('replace existing keyframes instead of layering'),
    },
    { op: 'set_clip_animation', id: 'clip-1', preset: 'fade-in', inDuration: 0.6 },
  ),
  cmd(
    'set_crop',
    'picture',
    'Set or clear the source crop window.',
    {
      id: id(),
      x: num('crop x, fraction', { min: 0, max: 1 }),
      y: num('crop y, fraction', { min: 0, max: 1 }),
      w: num('crop width, fraction', { min: 0, max: 1 }),
      h: num('crop height, fraction', { min: 0, max: 1 }),
      clear: bool('restore the whole frame'),
    },
    { op: 'set_crop', id: 'clip-1', x: 0.1, y: 0, w: 0.8, h: 1 },
  ),
  cmd(
    'set_blend_mode',
    'picture',
    'Set a clip or overlay blend mode.',
    {
      id: id('clip or overlay id'),
      mode: str('blend mode name (see blendModes); "normal" clears'),
    },
    { op: 'set_blend_mode', id: 'clip-1', mode: 'screen' },
  ),
  cmd(
    'set_overlay_frame',
    'picture',
    'Draw or clear a frame around a media overlay.',
    {
      id: id('overlay id'),
      width: num('stroke width', { min: 0 }),
      color: str('CSS colour'),
      radius: num('corner radius, fraction', { min: 0, max: 0.5 }),
      clear: bool('remove the frame'),
    },
    { op: 'set_overlay_frame', id: 'ov-1', width: 6, color: '#ffffff', radius: 0.08 },
  ),
  cmd(
    'set_mask',
    'picture',
    'Put a shape mask on a clip, or update it.',
    {
      id: id(),
      shape: en(maskShape, 'mask shape'),
      x: num('bounds x, fraction', { min: 0, max: 1 }),
      y: num('bounds y, fraction', { min: 0, max: 1 }),
      width: num('bounds width, fraction', { min: 0, max: 1 }),
      height: num('bounds height, fraction', { min: 0, max: 1 }),
      points: arr('polygon vertices [{x, y}] normalized in bounds'),
      feather: num('soft edge in pixels', { min: 0, max: 200, default: 0 }),
      expansion: num('grow/shrink in pixels', { min: -200, max: 200, default: 0 }),
      combine: en(['add', 'subtract', 'intersect'], 'how the mask joins earlier ones', { default: 'add' }),
      inverted: bool('legacy alias: cut this shape away (subtract)'),
      opacity: num('mask alpha', { min: 0, max: 1, default: 1 }),
      keyframes: arr('animated bounds [{time, x, y, width, height, opacity?, easing?}]'),
    },
    { op: 'set_mask', id: 'clip-1', shape: 'ellipse', x: 0.3, y: 0.2, width: 0.4, height: 0.6, feather: 24 },
  ),
  cmd(
    'clear_mask',
    'picture',
    'Remove masks from a clip.',
    { id: id(), maskId: str('specific mask id') },
    { op: 'clear_mask', id: 'clip-1' },
  ),
  cmd(
    'add_clip_take',
    'picture',
    'Add another take to a clip.',
    { id: id(), src: str('take media path', true) },
    { op: 'add_clip_take', id: 'clip-1', src: 'assets/take-2.mp4' },
  ),
  cmd(
    'set_clip_take',
    'picture',
    'Make a take the active source.',
    { id: id(), src: str('take media path', true) },
    { op: 'set_clip_take', id: 'clip-1', src: 'assets/take-2.mp4' },
  ),
  cmd(
    'remove_clip_take',
    'picture',
    'Remove a take from a clip.',
    { id: id(), src: str('take media path', true) },
    { op: 'remove_clip_take', id: 'clip-1', src: 'assets/take-2.mp4' },
  ),
  cmd(
    'set_generation',
    'picture',
    'Record or clear generation provenance.',
    {
      id: id(),
      prompt: str('generation prompt'),
      model: str('model id'),
      params: obj('model parameters'),
      references: arr('reference paths'),
      clear: bool('remove provenance'),
    },
    { op: 'set_generation', id: 'clip-1', prompt: '海边日落', model: 'seedream-4.0' },
  ),
  cmd(
    'add_clip_marker',
    'timeline',
    'Add a marker in source time on a clip.',
    {
      id: id(),
      time: seconds('source seconds', { required: true, min: 0 }),
      duration: seconds('marker span', { min: 0 }),
      name: str('marker name'),
      comment: str('marker note'),
      color: str('marker colour (see clipMarkerColors)'),
    },
    { op: 'add_clip_marker', id: 'clip-1', time: 2.5, name: '回头', color: 'red' },
  ),
  cmd(
    'update_clip_marker',
    'timeline',
    'Edit one clip marker.',
    {
      id: id(),
      markerId: str('marker id', true),
      time: seconds('source seconds', { min: 0 }),
      duration: seconds('marker span; null clears', { min: 0 }),
      name: str('marker name; null clears'),
      comment: str('note; null clears'),
      color: str('colour; null clears'),
    },
    { op: 'update_clip_marker', id: 'clip-1', markerId: 'cm-1', name: '最佳镜头' },
  ),
  cmd(
    'remove_clip_marker',
    'timeline',
    'Remove one clip marker.',
    { id: id(), markerId: str('marker id', true) },
    { op: 'remove_clip_marker', id: 'clip-1', markerId: 'cm-1' },
  ),
  cmd(
    'freeze_frame',
    'timeline',
    'Hold a frame and insert a still.',
    {
      id: id(),
      at: seconds('source or timeline second', { required: true, min: 0 }),
      duration: seconds('hold length', { required: true, min: 0 }),
      ripple: en(['all', 'track', 'none'], 'what moves to make room'),
    },
    { op: 'freeze_frame', id: 'clip-1', at: 2, duration: 3 },
  ),
  cmd(
    'set_speed',
    'timeline',
    'Change playback speed and keep the source window.',
    { id: id(), speed: num('speed multiplier', { required: true, min: 0.1, max: 100 }) },
    { op: 'set_speed', id: 'clip-1', speed: 2 },
  ),
  cmd(
    'set_effect',
    'picture',
    'Set a grade, effect preset, regional blur, chroma key or sticker outline.',
    {
      id: id(),
      preset: str('effect preset id'),
      brightness: num('multiplier', { min: 0 }),
      contrast: num('multiplier', { min: 0 }),
      saturation: num('multiplier', { min: 0 }),
      hue: num('degrees', { min: -180, max: 180 }),
      blur: num('pixels', { min: 0 }),
      regions: arr('regional blurs [{x, y, w, h, mode, strength}]'),
      clearRegions: bool('drop regional blurs and keep the grade'),
      key: obj('chroma key { color, similarity?, softness?, spill? } — cuts the screen colour to transparent'),
      clearKey: bool('drop the chroma key and keep the rest of the look'),
      outline: obj('sticker outline { color?, width? } — draws a stroke around the visible silhouette'),
      clearOutline: bool('drop the outline and keep the rest of the look'),
      clear: bool('drop the whole grade'),
    },
    { op: 'set_effect', id: 'clip-1', preset: 'cinema', brightness: 1.05 },
  ),
  cmd(
    'set_audio_effect',
    'sound',
    'Set the clip tone chain.',
    {
      id: id(),
      highpass: num('low-cut in Hz', { min: 20, max: 500 }),
      lowpass: num('high-cut in Hz', { min: 500, max: 20000 }),
      bass: num('low shelf gain in dB', { min: -12, max: 12 }),
      mid: num('mid gain in dB', { min: -12, max: 12 }),
      treble: num('high shelf gain in dB', { min: -12, max: 12 }),
      compress: bool('even out speech'),
      threshold: num('compressor threshold in dB', { min: -60, max: 0, default: -24 }),
      ratio: num('compressor ratio', { min: 1, max: 20, default: 4 }),
      attack: num('compressor attack in seconds', { min: 0, max: 1, default: 0.003 }),
      release: num('compressor release in seconds', { min: 0, max: 2, default: 0.25 }),
      normalize: bool('normalise to -18 dBFS RMS'),
      denoise: bool('gate steady hiss'),
      clear: bool('remove the tone'),
    },
    { op: 'set_audio_effect', id: 'clip-1', highpass: 120, compress: true },
  ),
  cmd(
    'duplicate_clip',
    'timeline',
    'Copy a clip next to itself.',
    { id: id(), start: time('placement of the copy') },
    { op: 'duplicate_clip', id: 'clip-1' },
  ),
  cmd(
    'ripple_delete',
    'timeline',
    'Remove a clip and pull the track left.',
    { id: id() },
    { op: 'ripple_delete', id: 'clip-1' },
  ),
  cmd(
    'close_gap',
    'timeline',
    'Pull a clip left to close the gap before it.',
    { id: id() },
    { op: 'close_gap', id: 'clip-1' },
  ),
  cmd(
    'remove_gaps',
    'timeline',
    'Close every gap on one track.',
    { trackId: track('target track id', false) },
    { op: 'remove_gaps', trackId: 'video-1' },
  ),
  cmd(
    'set_transition',
    'transition',
    'Add a picture transition on the incoming clip.',
    {
      id: id('incoming clip id'),
      kind: en(
        ['crossfade', 'dip-black', 'dip-white', 'wipe-left', 'slide-left', 'zoom'],
        'transition kind',
      ),
      duration: seconds('full transition length', { min: 0, default: 0.5 }),
    },
    { op: 'set_transition', id: 'clip-2', kind: 'crossfade', duration: 0.6 },
  ),
  cmd(
    'clear_transition',
    'transition',
    'Remove a picture transition.',
    { id: id() },
    { op: 'clear_transition', id: 'clip-2' },
  ),
  cmd(
    'add_marker',
    'document',
    'Add a named timeline marker.',
    {
      time: time('timeline moment', { required: true, min: 0 }),
      name: str('marker name'),
      comment: str('marker note'),
      color: str('marker colour'),
    },
    { op: 'add_marker', time: 12.5, name: '第二章' },
  ),
  cmd(
    'rename_marker',
    'document',
    'Rename a timeline marker.',
    { markerId: str('marker id', true), name: str('new name', true) },
    { op: 'rename_marker', markerId: 'marker-1', name: '尾声' },
  ),
  cmd(
    'remove_marker',
    'document',
    'Remove a timeline marker.',
    { markerId: str('marker id', true) },
    { op: 'remove_marker', markerId: 'marker-1' },
  ),
  cmd(
    'rename',
    'document',
    'Rename the timeline.',
    { name: str('new timeline name', true) },
    { op: 'rename', name: '预告片' },
  ),
  cmd(
    'set_settings',
    'document',
    'Change composition size and/or frame rate.',
    {
      width: num('composition width in px', { min: 1 }),
      height: num('composition height in px', { min: 1 }),
      frameRate: num('frames per second', { min: 1, max: 240 }),
      rescale: bool('scale typography with the composition', { default: true }),
    },
    { op: 'set_settings', width: 1080, height: 1920, frameRate: 30 },
  ),
]

/** Look up one command schema by op name. */
export function timelineCommandSpec(op: string): TimelineCommandSpec | undefined {
  return TIMELINE_COMMAND_CATALOG.find((entry) => entry.op === op)
}
