/**
 * Font policy for timeline text: which fonts a timeline may name, and which are refused.
 *
 * Text styles name a **project font id** from the catalog below (default `noto-sans-sc`), never a
 * CSS family stack or a system font. Font files live in the project as
 * `<workspace>/timelines/fonts/<id>.ttf` (or `.otf`); the panel preview and the exporter load them
 * explicitly, check every visible glyph against the font's cmap, and refuse the render when the
 * font or a glyph is missing — so the browser can never fall back to a proprietary system font
 * such as Microsoft YaHei or PingFang.
 *
 * The legacy refusal rules still name the common proprietary system and foundry families so tool
 * writes and `check` report them as `restricted-font`.
 */

export interface SafeFont {
  id: string
  label: string
  family: string
  aliases: string[]
  license: string
  category: 'sans' | 'serif' | 'display' | 'hand' | 'mono'
}

/** The default project font id when a text overlay names no font. */
export const DEFAULT_SAFE_FONT_ID = 'noto-sans-sc'
/**
 * Kept as a named constant for callers that still read it as a "default": the value is now a
 * **project font id**, never a CSS family stack. Nothing is allowed to fall back to system fonts.
 */
export const DEFAULT_FONT_ID = DEFAULT_SAFE_FONT_ID
/** @deprecated Use `DEFAULT_FONT_ID`; this alias exists only so older imports keep compiling. */
export const DEFAULT_FONT_FAMILY = DEFAULT_FONT_ID

/** Fonts we can name as commercial-safe choices (OFL or equivalent free-commercial licence). */
export const SAFE_FONTS: SafeFont[] = [
  {
    id: 'noto-sans-sc',
    label: '思源黑体',
    family: 'Noto Sans SC',
    aliases: ['思源黑体', 'Source Han Sans SC', 'Noto Sans CJK SC'],
    license: 'OFL-1.1',
    category: 'sans',
  },
  {
    id: 'alibaba-puhuiti',
    label: '阿里巴巴普惠体',
    family: 'Alibaba PuHuiTi 3.0',
    aliases: [
      '阿里巴巴普惠体',
      'Alibaba PuHuiTi',
      'Alibaba PuHuiTi 2.0',
      'Alibaba PuHuiTi 3.0',
    ],
    license: 'Alibaba PuHuiTi License (free commercial use)',
    category: 'sans',
  },
  {
    id: 'noto-serif-sc',
    label: '思源宋体',
    family: 'Noto Serif SC',
    aliases: ['思源宋体', 'Source Han Serif SC', 'Noto Serif CJK SC'],
    license: 'OFL-1.1',
    category: 'serif',
  },
  {
    id: 'smiley-sans',
    label: '得意黑',
    family: 'Smiley Sans',
    aliases: ['得意黑'],
    license: 'OFL-1.1',
    category: 'display',
  },
  {
    id: 'lxgw-wenkai',
    label: '霞鹜文楷',
    family: 'LXGW WenKai',
    aliases: ['霞鹜文楷'],
    license: 'OFL-1.1',
    category: 'serif',
  },
  {
    id: 'sarasa-gothic',
    label: '更纱黑体',
    family: 'Sarasa Gothic SC',
    aliases: ['更纱黑体', 'Sarasa Gothic'],
    license: 'OFL-1.1',
    category: 'sans',
  },
  {
    id: 'zcool-kuaile',
    label: '站酷快乐体',
    family: 'ZCOOL KuaiLe',
    aliases: ['站酷快乐体'],
    license: 'OFL-1.1',
    category: 'display',
  },
  {
    id: 'zcool-qingke',
    label: '站酷庆科黄油体',
    family: 'ZCOOL QingKe HuangYou',
    aliases: ['站酷庆科黄油体'],
    license: 'OFL-1.1',
    category: 'display',
  },
  {
    id: 'zcool-xiaowei',
    label: '站酷小薇',
    family: 'ZCOOL XiaoWei',
    aliases: ['站酷小薇'],
    license: 'OFL-1.1',
    category: 'serif',
  },
  {
    id: 'ma-shan-zheng',
    label: '马善政毛笔楷书',
    family: 'Ma Shan Zheng',
    aliases: ['马善政毛笔楷书'],
    license: 'OFL-1.1',
    category: 'hand',
  },
  {
    id: 'zhi-mang-xing',
    label: '志莽行书',
    family: 'Zhi Mang Xing',
    aliases: ['志莽行书'],
    license: 'OFL-1.1',
    category: 'hand',
  },
  {
    id: 'long-cang',
    label: '龙藏体',
    family: 'Long Cang',
    aliases: ['龙藏体'],
    license: 'OFL-1.1',
    category: 'hand',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    family: 'JetBrains Mono',
    aliases: ['JetBrains Mono', 'JetBrainsMono'],
    license: 'OFL-1.1',
    category: 'mono',
  },
  {
    id: 'noto-sans-mono',
    label: 'Noto Sans Mono',
    family: 'Noto Sans Mono',
    aliases: ['Noto Sans Mono'],
    license: 'OFL-1.1',
    category: 'mono',
  },
]

const normalizeFont = (value: string): string =>
  value
    .toLowerCase()
    .replace(/^['"]|['"]$/g, '')
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, '')

/** Proprietary system / foundry families that must not be named in a timeline. */
const RESTRICTED_EXACT = new Set(
  [
    '微软雅黑',
    'microsoftyahei',
    'microsoftyaheiui',
    '微软正黑体',
    'microsoftjhenghei',
    'microsoftjhengheiui',
    '苹方',
    '苹方简体',
    '苹方繁体',
    'pingfang',
    'pingfangsc',
    'pingfangtc',
    'pingfanghk',
    'pingfangui',
    '冬青黑体',
    '冬青黑体简体中文',
    'hiraginosansgb',
    'hiraginosans',
    '华文黑体',
    '华文细黑',
    '华文宋体',
    '华文楷体',
    '华文仿宋',
    '华文中宋',
    '华文琥珀',
    '华文彩云',
    '华文新魏',
    '华文行楷',
    '华文隶书',
    'stheiti',
    'stxihei',
    'stsong',
    'stkaiti',
    'stfangsong',
    'stzhongsong',
    'sthupo',
    'stcaiyun',
    'stxinwei',
    'stxingkai',
    'stliti',
    '宋体',
    'simsun',
    '新宋体',
    'nsimsun',
    '黑体',
    'simhei',
    '楷体',
    'simkai',
    'kaiti',
    '仿宋',
    'simfang',
    'fangsong',
    '等线',
    'dengxian',
    '细明体',
    'mingliu',
    '新细明体',
    'pmingliu',
    '标楷体',
    'dfkaisb',
    '隶书',
    'lisu',
    '幼圆',
    'youyuan',
    'songtisc',
    'songtihk',
    'songtist',
    'kaitisc',
    'kaithk',
    'heitisc',
    'yuanti',
    'yuantisc',
    'sanfrancisco',
    'sfpro',
    'sfprodisplay',
    'sfprotext',
    'helveticaneue',
  ].map(normalizeFont),
)

/** Foundry names and prefixes: anything carrying one of these is a proprietary family. */
const RESTRICTED_CONTAINS = [
  '微软雅黑',
  'microsoftyahei',
  'microsoftjhenghei',
  '微软正黑体',
  '苹方',
  'pingfang',
  '冬青黑体',
  'hiragino',
  '方正',
  'fangzheng',
  '汉仪',
  'hanyi',
  '造字工房',
  '华康',
  'huakang',
  '文鼎',
  'arphic',
  '蒙纳',
  'monotype',
  '字魂',
  '上首',
  '锐字',
].map(normalizeFont)

const RESTRICTED_PREFIXES = [/^fz[a-z0-9]/, /^hy[a-z0-9]/, /^df[a-z0-9]/]

/** Whether one CSS family stack names any restricted font. */
export function isRestrictedFontFamily(value: string | undefined | null): boolean {
  if (typeof value !== 'string' || !value.trim()) return false
  for (const layer of value.split(',')) {
    const name = normalizeFont(layer)
    if (!name) continue
    if (RESTRICTED_EXACT.has(name)) return true
    if (RESTRICTED_CONTAINS.some((token) => token.length > 0 && name.includes(token))) return true
    if (RESTRICTED_PREFIXES.some((pattern) => pattern.test(name))) return true
  }
  return false
}

/** The refusal text used by both the tool surface and `check`. */
export function restrictedFontError(family: string): string {
  return (
    `fontFamily "${family}" is a restricted proprietary font; choose a commercial-safe font ` +
    '(default Noto Sans SC / Source Han Sans SC; also Alibaba PuHuiTi, Smiley Sans, LXGW WenKai).'
  )
}

/** The OS-reported family name matching a catalog font, when it is installed. */
export function installedFamilyOf(
  font: SafeFont,
  installed: readonly string[],
): string | undefined {
  const keys = [font.family, font.label, ...font.aliases].map(normalizeFont).filter(Boolean)
  let partial: string | undefined
  for (const name of installed) {
    const candidate = normalizeFont(name)
    if (!candidate) continue
    if (keys.some((key) => candidate === key)) return name
    if (!partial && keys.some((key) => candidate.startsWith(key))) partial = name
  }
  return partial
}

/** The commercial-safe catalog entry matching an id, family or alias, when one exists. */
export function safeFontOf(value: string | undefined | null): SafeFont | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  const wanted = normalizeFont(value.split(',')[0] ?? '')
  if (!wanted) return undefined
  return SAFE_FONTS.find((font) =>
    [font.id.replace(/-/g, ''), font.id, font.family, font.label, ...font.aliases].some(
      (name) => normalizeFont(name) === wanted,
    ),
  )
}

/** Every project font id a timeline may name. */
export const PROJECT_FONT_IDS: readonly string[] = SAFE_FONTS.map((font) => font.id)

/** Canonical project font id for an id, catalog family or alias; undefined for anything else. */
export function projectFontIdOf(value: string | undefined | null): string | undefined {
  return safeFontOf(value)?.id
}

/** The refusal for a value that is not a project font id (including system families and stacks). */
export function projectFontError(value: string): string {
  return (
    `fontFamily "${value}" is not a project font id. Use one of: ${PROJECT_FONT_IDS.join(', ')}. ` +
    'System fonts, CSS family stacks and generic families are refused — a fallback could pick a ' +
    'commercial system font.'
  )
}

/** The catalog entry for a required project font id, or a throw naming the valid ids. */
export function requireProjectFont(value: string | undefined | null): SafeFont {
  if (value === undefined || value === null || !value.trim()) return SAFE_FONTS[0]!
  const font = safeFontOf(value)
  if (!font) throw new Error(projectFontError(value))
  return font
}

/** The project font id a style names, defaulting when it names none. Throws on non-project values. */
export function resolveProjectFontId(value: string | undefined | null): string {
  return requireProjectFont(value).id
}

/** Unique FontFace family a loaded project font is registered under, so system fonts never match. */
export function projectFontAlias(id: string): string {
  return `CraftTimelineFont-${id}`
}

/** Quote a family name for a canvas `font` string. */
export function quoteFontFamily(family: string): string {
  return /\s/.test(family) ? `"${family}"` : family
}

/**
 * CSS family for paths that draw with the catalog family itself (standalone runtime / tests).
 * Guarded preview and export paths use `loadedFontFamilyCss` instead, which names the FontFace
 * alias registered by the font loader.
 */
export function timelineFontCss(value?: string | null): string {
  if (!value || !value.trim()) return quoteFontFamily(SAFE_FONTS[0]!.family)
  const font = safeFontOf(value)
  // Unknown names only reach unguarded legacy paths; preview/export reject them before drawing.
  return font ? quoteFontFamily(font.family) : value.trim()
}


