/**
 * Motion components — the editable-content contract and parameter schema.
 *
 * A timeline bundle owns its components under `templates/<id>/`: `component.json` declares what a
 * person may edit (copy, selling points, assets) and optional control parameters; `component.js`
 * is the deterministic renderer. This module is the pure half shared by the source compiler, the
 * panel, the runtime and `timeline_tool check` — no fs, no DOM.
 */

import { projectFontError, projectFontIdOf } from './fonts.ts'

export type MotionParamType =
  | 'string'
  | 'multiline'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'color'
  | 'asset'
  | 'list'

export type MotionParamValue = string | number | boolean | null | string[]

export interface MotionParamDefinition {
  key: string
  label?: string
  type: MotionParamType
  default?: MotionParamValue
  min?: number
  max?: number
  step?: number
  /** Allowed values for `enum`. */
  options?: string[]
  description?: string
}

export interface MotionBox {
  x: number
  y: number
  w: number
  h: number
}

/** A component's manifest and source text, ready for a motion host (preview/export/runtime). */
export interface MotionComponentSource {
  manifest: MotionComponentManifest
  /** Source text of `component.js` (classic script calling `CraftMotion.define`). */
  code: string
  /** Absolute URL ending with `/` that relative asset paths resolve against. */
  assetBase?: string | null
  /** Source text of the shared `timeline-three.js`, for components that declare `three: true`. */
  threeCode?: string
}

export interface MotionComponentManifest {
  version?: number
  three?: boolean
  defaultDuration?: number
  defaultBox?: MotionBox
  /** Project font id the template draws text with (default noto-sans-sc); exposed to the component as `host.fontFamily`. */
  fontFamily?: string
  /** Required: the content a person must be able to edit after delivery. */
  contentParams: MotionParamDefinition[]
  /** Optional controls for internal animation parameters. */
  params?: MotionParamDefinition[]
}

export interface MotionManifestIssue {
  code: string
  message: string
  path?: string
  hint?: string
}

export interface MotionManifestResult {
  manifest: MotionComponentManifest | null
  issues: MotionManifestIssue[]
}

const PARAM_TYPES = new Set<string>([
  'string',
  'multiline',
  'number',
  'boolean',
  'enum',
  'color',
  'asset',
  'list',
])

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

function readParamDef(raw: unknown, path: string): { def?: MotionParamDefinition; issues: MotionManifestIssue[] } {
  const issues: MotionManifestIssue[] = []
  if (!raw || typeof raw !== 'object') {
    return {
      issues: [{ code: 'motion-param-invalid', path, message: `${path} must be an object.` }],
    }
  }
  const value = raw as Record<string, unknown>
  const key = typeof value.key === 'string' ? value.key.trim() : ''
  if (!key) {
    issues.push({ code: 'motion-param-key', path, message: `${path}.key must be a non-empty string.` })
  }
  const type = typeof value.type === 'string' ? value.type : ''
  if (!PARAM_TYPES.has(type)) {
    issues.push({
      code: 'motion-param-type',
      path,
      message: `${path}.type must be one of ${[...PARAM_TYPES].join(', ')}.`,
    })
  }
  if (issues.length > 0) return { issues }
  const def: MotionParamDefinition = { key, type: type as MotionParamType }
  if (typeof value.label === 'string' && value.label.trim()) def.label = value.label.trim()
  if (typeof value.description === 'string' && value.description.trim()) def.description = value.description.trim()
  if (isFiniteNumber(value.min)) def.min = value.min
  if (isFiniteNumber(value.max)) def.max = value.max
  if (isFiniteNumber(value.step) && value.step > 0) def.step = value.step
  if (type === 'enum') {
    const options = Array.isArray(value.options)
      ? value.options.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
      : []
    if (options.length === 0) {
      issues.push({ code: 'motion-param-options', path, message: `${path}.options must list enum values.` })
    }
    def.options = options
  }
  if (type === 'number' && def.min !== undefined && def.max !== undefined && def.min > def.max) {
    issues.push({ code: 'motion-param-range', path, message: `${path}.min cannot exceed max.` })
  }
  if (value.default !== undefined && issues.length === 0) {
    const parsed = parseMotionParamValue(def, value.default)
    if (parsed.error) {
      issues.push({ code: 'motion-param-default', path, message: `${path}.default: ${parsed.error}` })
    } else {
      def.default = parsed.value
    }
  }
  if (issues.length > 0) return { issues }
  return { def, issues }
}

function readParamList(
  raw: unknown,
  path: string,
  issues: MotionManifestIssue[],
): MotionParamDefinition[] {
  if (!Array.isArray(raw)) {
    issues.push({ code: 'motion-params-invalid', path, message: `${path} must be an array.` })
    return []
  }
  const seen = new Set<string>()
  const list: MotionParamDefinition[] = []
  for (const [index, entry] of raw.entries()) {
    const read = readParamDef(entry, `${path}[${index}]`)
    issues.push(...read.issues)
    if (!read.def) continue
    if (seen.has(read.def.key)) {
      issues.push({
        code: 'motion-param-duplicate',
        path: `${path}[${index}]`,
        message: `Duplicate parameter key "${read.def.key}".`,
      })
      continue
    }
    seen.add(read.def.key)
    list.push(read.def)
  }
  return list
}

/** Parse and validate `component.json`. `contentParams` must exist; it may be empty for pure decor. */
export function parseMotionComponentManifest(raw: unknown): MotionManifestResult {
  const issues: MotionManifestIssue[] = []
  if (!raw || typeof raw !== 'object') {
    return {
      manifest: null,
      issues: [{ code: 'motion-manifest-invalid', message: 'component.json must be a JSON object.' }],
    }
  }
  const value = raw as Record<string, unknown>
  if (!Array.isArray(value.contentParams)) {
    issues.push({
      code: 'motion-content-params-required',
      path: 'contentParams',
      message: 'component.json must declare a contentParams array.',
      hint: 'Declare headline/copy/points/assets a person may edit, even if the list is empty for pure decoration.',
    })
  }
  const contentParams = Array.isArray(value.contentParams)
    ? readParamList(value.contentParams, 'contentParams', issues)
    : []
  const params =
    value.params === undefined ? [] : readParamList(value.params, 'params', issues)
  const contentKeys = new Set(contentParams.map((def) => def.key))
  for (const [index, def] of params.entries()) {
    if (contentKeys.has(def.key)) {
      issues.push({
        code: 'motion-param-duplicate',
        path: `params[${index}]`,
        message: `Parameter "${def.key}" is declared in both contentParams and params.`,
      })
    }
  }

  const manifest: MotionComponentManifest = {
    contentParams,
    ...(params.length > 0 ? { params } : {}),
  }
  if (typeof value.version === 'number' && Number.isInteger(value.version) && value.version > 0) {
    manifest.version = value.version
  } else if (value.version !== undefined) {
    issues.push({ code: 'motion-version-invalid', path: 'version', message: 'version must be a positive integer.' })
  }
  if (value.three !== undefined) {
    if (typeof value.three === 'boolean') manifest.three = value.three
    else issues.push({ code: 'motion-three-invalid', path: 'three', message: 'three must be boolean.' })
  }
  if (value.fontFamily !== undefined) {
    if (typeof value.fontFamily === 'string') {
      const fontId = projectFontIdOf(value.fontFamily)
      if (fontId) manifest.fontFamily = fontId
      else
        issues.push({
          code: 'motion-font-invalid',
          path: 'fontFamily',
          message: projectFontError(value.fontFamily),
          hint: 'Use a project font id and put its .ttf/.otf in timelines/fonts/.',
        })
    } else {
      issues.push({
        code: 'motion-font-invalid',
        path: 'fontFamily',
        message: 'fontFamily must be a project font id string.',
      })
    }
  }
  if (value.defaultDuration !== undefined) {
    const duration = Number(value.defaultDuration)
    if (Number.isFinite(duration) && duration > 0) manifest.defaultDuration = duration
    else issues.push({ code: 'motion-duration-invalid', path: 'defaultDuration', message: 'defaultDuration must be positive.' })
  }
  if (value.defaultBox !== undefined) {
    const box = value.defaultBox as Record<string, unknown>
    if (
      box &&
      typeof box === 'object' &&
      ['x', 'y', 'w', 'h'].every((key) => isFiniteNumber(box[key]))
    ) {
      manifest.defaultBox = {
        x: Math.min(1, Math.max(0, box.x as number)),
        y: Math.min(1, Math.max(0, box.y as number)),
        w: Math.min(1, Math.max(0.01, box.w as number)),
        h: Math.min(1, Math.max(0.01, box.h as number)),
      }
    } else {
      issues.push({
        code: 'motion-box-invalid',
        path: 'defaultBox',
        message: 'defaultBox must have numeric x, y, w and h.',
      })
    }
  }
  if (issues.length > 0) return { manifest: null, issues }
  return { manifest, issues: [] }
}

export function declaredMotionParams(manifest: MotionComponentManifest): MotionParamDefinition[] {
  return [...manifest.contentParams, ...(manifest.params ?? [])]
}

/** Parse one parameter value from its TLML/text or JSON form according to its schema. */
export function parseMotionParamValue(
  def: MotionParamDefinition,
  raw: unknown,
): { value?: MotionParamValue; error?: string } {
  if (Array.isArray(raw)) {
    if (def.type !== 'list') return { error: `expects ${def.type}` }
    if (!raw.every((entry) => typeof entry === 'string')) return { error: 'list entries must be strings' }
    return { value: [...raw] }
  }
  if (def.type === 'list') {
    if (typeof raw !== 'string') return { error: 'expects a JSON string array' }
    try {
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === 'string')) {
        return { error: 'expects a JSON string array' }
      }
      return { value: parsed }
    } catch {
      return { error: 'expects a JSON string array' }
    }
  }
  if (def.type === 'number') {
    const value = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN
    if (!Number.isFinite(value)) return { error: 'expects a number' }
    if (def.min !== undefined && value < def.min) return { error: `must be at least ${def.min}` }
    if (def.max !== undefined && value > def.max) return { error: `must be at most ${def.max}` }
    return { value }
  }
  if (def.type === 'boolean') {
    if (typeof raw === 'boolean') return { value: raw }
    if (typeof raw === 'string') {
      const lowered = raw.trim().toLowerCase()
      if (lowered === 'true' || lowered === '1') return { value: true }
      if (lowered === 'false' || lowered === '0') return { value: false }
    }
    return { error: 'expects true or false' }
  }
  if (typeof raw !== 'string') return { error: `expects a string` }
  if (def.type === 'enum') {
    if (!def.options || !def.options.includes(raw)) {
      return { error: `must be one of: ${(def.options ?? []).join(', ')}` }
    }
    return { value: raw }
  }
  return { value: raw }
}

/** Normalize a stored `params` object without a schema (only legal value shapes survive). */
export function normalizeMotionParamRecord(raw: unknown): Record<string, MotionParamValue> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const result: Record<string, MotionParamValue> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const name = key.trim()
    if (!name) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) {
      result[name] = value
    } else if (Array.isArray(value) && value.every((entry) => typeof entry === 'string')) {
      result[name] = [...value]
    }
  }
  return Object.keys(result).length > 0 ? result : undefined
}

/** Parameter defaults merged with explicit overrides; used by the runtime host. */
export function resolveMotionParams(
  manifest: MotionComponentManifest | null | undefined,
  explicit: Record<string, MotionParamValue> | undefined,
): Record<string, MotionParamValue> {
  const result: Record<string, MotionParamValue> = {}
  for (const def of manifest ? declaredMotionParams(manifest) : []) {
    if (def.default !== undefined) result[def.key] = def.default
  }
  if (explicit) Object.assign(result, explicit)
  return result
}

/** One value as the text written into a TLML `<param value="…">` attribute. */
export function motionParamText(value: MotionParamValue): string {
  if (value === null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}
