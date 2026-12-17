/**
 * How a picture blends with what is below it — the CSS/canvas `mix-blend-mode` vocabulary.
 *
 * One list shared by the document, the TLML source, the compositor and the panel, so a mode the
 * user picks is the same string the canvas receives and the file stores.
 */

export const BLEND_MODES = {
  normal: { label: '正常' },
  multiply: { label: '正片叠底' },
  screen: { label: '滤色' },
  overlay: { label: '叠加' },
  darken: { label: '变暗' },
  lighten: { label: '变亮' },
  'soft-light': { label: '柔光' },
  difference: { label: '差值' },
} as const

export type BlendMode = keyof typeof BLEND_MODES

const NAMES = new Set<string>(Object.keys(BLEND_MODES))

export const isBlendMode = (value: unknown): value is BlendMode =>
  typeof value === 'string' && NAMES.has(value)

/** The canvas composite operation for a mode; `normal` is the canvas default `source-over`. */
export const blendModeOperation = (
  mode: BlendMode | undefined,
): Exclude<BlendMode, 'normal'> | 'source-over' =>
  !mode || mode === 'normal' ? 'source-over' : mode
