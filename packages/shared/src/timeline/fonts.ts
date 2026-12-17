/**
 * Font policy for timeline text: which installed fonts may be named, and which are refused.
 *
 * The app does not ship fonts — the person installs what they want. That makes it easy for an
 * agent (or a hand-written style) to pick a proprietary system font such as Microsoft YaHei or
 * PingFang and publish a commercial video without a licence. The catalog below lists fonts with a
 * clear open/commercial-safe licence; the refusal rules cover the common proprietary system and
 * foundry families so the tool surface and `check` can catch them before a render ships.
 */

export interface SafeFont {
  id: string
  label: string
  family: string
  aliases: string[]
  license: string
  category: 'sans' | 'serif' | 'display' | 'hand' | 'mono'
}

/** The default font stack when a text overlay names no font: 思源黑体 first, then generic sans. */
export const DEFAULT_SAFE_FONT_ID = 'noto-sans-sc'
export const DEFAULT_FONT_FAMILY =
  'Noto Sans SC, Source Han Sans SC, 思源黑体, sans-serif'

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

/** The commercial-safe catalog entry matching a family/alias, when one exists. */
export function safeFontOf(value: string | undefined | null): SafeFont | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  const wanted = normalizeFont(value.split(',')[0] ?? '')
  if (!wanted) return undefined
  return SAFE_FONTS.find((font) =>
    [font.id.replace(/-/g, ''), font.family, font.label, ...font.aliases].some(
      (name) => normalizeFont(name) === wanted,
    ),
  )
}
