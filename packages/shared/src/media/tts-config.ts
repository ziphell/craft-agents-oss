/**
 * Where speech is made: one provider, chosen for the whole workspace.
 *
 * Like recognition (`asr.json`) and understanding (`omni.json`), speech synthesis is not a media
 * generation channel — the wire is provider knowledge, and only the key belongs to the person.
 * Three wires are offered:
 *
 * - 火山引擎 Seed TTS 3.0 — fixed endpoint, the default.
 * - 阿里云百炼 Qwen-Audio-TTS — regional endpoint keyed by a business workspace id; the person
 *   picks 3.0 (charged by characters) or 3.1 (charged by tokens).
 * - OpenAI-compatible — any server answering `POST /audio/speech` (OpenAI, vLLM, Kokoro, a relay);
 *   the base URL is the person's, and a server on this machine may ask for no key.
 *
 * This module is deliberately pure: the settings page imports it, and nothing here touches disk.
 */

export interface TtsVoice {
  id: string
  name: string
  /** The scene the voice was made for, as the catalogue names it. */
  hint?: string
}

/**
 * The Volcengine voices worth offering in a menu.
 *
 * A curated slice of the catalogue, not the whole thing: enough range for e-commerce, ad reads,
 * narration and short drama, with the platform-native voices called out. Any other 3.0 voice id
 * can still be passed explicitly by the agent.
 */
export const TTS_VOICES: readonly TtsVoice[] = [
  { id: 'multi_female_tuanzi_v3_uranus_bigtts', name: '团子', hint: '通用 · 女声' },
  { id: 'multi_male_taocheng_v3_uranus_bigtts', name: '小天', hint: '通用 · 男声' },
  { id: 'multi_male_m191_v3_uranus_bigtts', name: '云舟', hint: '通用 · 男声' },
  { id: 'multi_female_zhixingnv_v3_uranus_bigtts', name: '知性女声', hint: '通用 · 女声' },
  { id: 'multi_female_wenroushunv_v3_uranus_bigtts', name: '温柔淑女', hint: '通用 · 剪映同款' },
  { id: 'multi_male_yangguangqingnian_v3_uranus_bigtts', name: '阳光青年', hint: '通用 · 男声' },
  { id: 'multi_female_huoliyingxiao_nv_v3_uranus_bigtts', name: '活力小满', hint: '营销 · 女声' },
  { id: 'multi_female_yingxiaokefu_xiaonan_v3_uranus_bigtts', name: '营销小楠', hint: '营销 · 女声' },
  { id: 'multi_female_tvbnv_v3_uranus_bigtts', name: 'TVB女声', hint: '视频配音 · 抖音/剪映同款' },
  { id: 'multi_male_yizhipiannan_v3_uranus_bigtts', name: '译制片男', hint: '视频配音 · 抖音/剪映同款' },
  { id: 'multi_male_xuanyijieshuo_v3_uranus_bigtts', name: '悬疑解说', hint: '有声阅读 · 抖音/剪映同款' },
  { id: 'multi_male_qingcang_v3_uranus_bigtts', name: '擎苍', hint: '有声阅读 · 抖音/剪映同款' },
  { id: 'multi_female_changshadialectfemalevoicedb_1_v3_uranus_bigtts', name: '长沙小湘', hint: '方言 · 长沙话' },
  { id: 'multi_female_sichuandialectfemalevoicedb_3_v3_uranus_bigtts', name: '安逸川妹', hint: '方言 · 四川话' },
]

/** The Bailian models this app offers. 3.0 is charged by characters; 3.1 by tokens. */
export const BAILIAN_MODELS = ['qwen-audio-3.0-tts-flash', 'qwen-audio-3.1-tts-flash'] as const

/**
 * Bailian's system voices, per model.
 *
 * Voices are model-specific and cannot be mixed across versions: 3.0 voices carry the `_v3.6`
 * suffix, 3.1 voices `_v3.1`. The 3.0 list is the small set documented as available for that model;
 * the 3.1 list is a curated slice of its much larger catalogue.
 */
export const BAILIAN_VOICES_BY_MODEL: Record<string, readonly TtsVoice[]> = {
  'qwen-audio-3.0-tts-flash': [
    { id: 'longanhuan_v3.6', name: '龙安欢', hint: '3.0 默认 · 女声' },
    { id: 'longchuanshu_v3.6', name: '龙川叔', hint: '3.0 · 四川口音男声' },
  ],
  'qwen-audio-3.1-tts-flash': [
    { id: 'longanhuan_v3.1', name: '龙安欢', hint: '多语种/方言 · 女声' },
    { id: 'longanlingxin_v3.1', name: '龙安灵心', hint: '多语种/方言 · 女声' },
    { id: 'longanfengyue_v3.1', name: '龙安风悦', hint: '多语种/方言 · 女声' },
    { id: 'xunanchuan_v3.1', name: '许南川', hint: '多语种/方言 · 男声' },
    { id: 'yuxiaoyun_v3.1', name: '于小云', hint: '广告营销 · 女声' },
    { id: 'qiaoxiaojiao_v3.1', name: '乔小娇', hint: '广告营销 · 女声' },
    { id: 'xiaxiaochen_v3.1', name: '夏小晨', hint: '广告营销 · 女声' },
    { id: 'anmingyuan_v3.1', name: '安明远', hint: '广告营销 · 男声' },
    { id: 'wenhuaiqing_v3.1', name: '温怀清', hint: '广告/新闻 · 女声' },
    { id: 'anxiaolan_v3.1', name: '安小岚', hint: '旁白/广告 · 女声' },
    { id: 'xieshurou_v3.1', name: '谢舒柔', hint: '旁白 · 女声' },
    { id: 'baiqinglan_v3.1', name: '白清岚', hint: '客服/助手 · 女声' },
    { id: 'xuyuyuan_v3.1', name: '许玉远', hint: '广告/新闻 · 女声' },
    { id: 'anruorou_v3.1', name: '安若柔', hint: '旁白 · 女声' },
    { id: 'yeqinghe_v3.1', name: '叶清禾', hint: '有声书/广告 · 女声' },
    { id: 'yunhuanhuan_v3.1', name: '云欢欢', hint: '有声书 · 女声' },
    { id: 'baianran_v3.1', name: '白安然', hint: '配音讲解 · 女声' },
    { id: 'xuyanchu_v3.1', name: '许言初', hint: '新闻/有声书 · 女声' },
    { id: 'longxiaobai_v3.1', name: '龙小白', hint: '新闻播报 · 女声' },
    { id: 'longshuo_v3.1', name: '龙硕', hint: '新闻播报 · 男声' },
    { id: 'longtian_v3.1', name: '龙天', hint: '社交陪伴 · 男声' },
    { id: 'longlaotie_v3.1', name: '龙老铁', hint: '东北话 · 男声' },
    { id: 'longke_v3.1', name: '龙可', hint: '童声' },
    { id: 'loongbella_v3.1', name: 'Bella', hint: '英文/新闻 · 女声' },
    { id: 'Emily_v3.1', name: 'Emily', hint: '英文 · 英式女声' },
    { id: 'Eric_v3.1', name: 'Eric', hint: '英文 · 英式男声' },
    { id: 'Abby_v3.1', name: 'Abby', hint: '英文 · 美式女声' },
  ],
}

/** The voices a Bailian model owns; an unknown model falls back to the 3.1 catalogue. */
export function bailianVoices(model: string): readonly TtsVoice[] {
  return (
    BAILIAN_VOICES_BY_MODEL[model] ??
    BAILIAN_VOICES_BY_MODEL['qwen-audio-3.1-tts-flash'] ??
    []
  )
}

/** Regional endpoints; the workspace id is the subdomain. */
export const BAILIAN_REGIONS = ['cn-beijing', 'ap-southeast-1'] as const
export type BailianRegion = (typeof BAILIAN_REGIONS)[number]

export const BAILIAN_LANGUAGES = [
  'auto',
  'zh',
  'yue',
  'en',
  'ja',
  'ko',
  'fr',
  'de',
  'es',
  'pt',
  'it',
  'ru',
  'th',
  'vi',
  'id',
  'ms',
  'ar',
] as const

/** The default voice for a Bailian model: 3.0 voices carry `_v3.6`, 3.1 voices `_v3.1`. */
export function defaultBailianVoice(model: string): string {
  return model.startsWith('qwen-audio-3.1')
    ? 'longanhuan_v3.1'
    : 'longanhuan_v3.6'
}

export interface TtsProviderDef {
  id: 'volcengine' | 'bailian' | 'openai'
  name: string
  docs: string
  defaultModel: string
  models: readonly string[]
  defaultVoice: string
}

export const TTS_PROVIDERS: readonly TtsProviderDef[] = [
  {
    id: 'volcengine',
    name: '火山引擎（豆包 Seed TTS 3.0）',
    docs: 'https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-http-streaming',
    defaultModel: 'doubao-seed-tts-3.0',
    models: ['doubao-seed-tts-3.0'],
    defaultVoice: 'multi_female_tuanzi_v3_uranus_bigtts',
  },
  {
    id: 'bailian',
    name: '阿里云百炼（Qwen-Audio-TTS）',
    docs: 'https://docs.bailian.console.aliyun.com/zh/model-studio/qwen-audio-tts-http-api',
    defaultModel: 'qwen-audio-3.0-tts-flash',
    models: BAILIAN_MODELS,
    defaultVoice: defaultBailianVoice('qwen-audio-3.0-tts-flash'),
  },
  {
    id: 'openai',
    name: 'OpenAI 兼容',
    docs: 'https://platform.openai.com/docs/api-reference/audio/createSpeech',
    defaultModel: 'tts-1',
    models: ['tts-1', 'tts-1-hd', 'gpt-4o-mini-tts'],
    defaultVoice: 'alloy',
  },
]

export type TtsProvider = TtsProviderDef['id']

/** Volcengine's language codes; Bailian has its own list above. */
export const TTS_LANGUAGES = ['auto', 'zh-CN', 'zh-CN-x-sichuan', 'en-US'] as const

export interface TtsConfig {
  version: 1
  provider: TtsProvider
  voiceId: string
  /** The model id the wire answers to. */
  model: string
  /** `auto`, a language code, or a dialect code; each provider maps it to its own vocabulary. */
  language: string
  /** 0.5–2.0. */
  speed: number
  /** Expression instructions, e.g. `["温柔自然"]`; empty means the voice's own default. */
  instructions: string[]
  /** Bailian only: the business workspace id from the console (the endpoint subdomain). */
  workspaceId?: string
  /** Bailian only: which regional endpoint. */
  region?: BailianRegion
  /** OpenAI-compatible only: the server's base URL (`https://host/v1` or just `https://host`). */
  baseUrl?: string
}

export const DEFAULT_TTS_CONFIG: TtsConfig = {
  version: 1,
  provider: 'volcengine',
  voiceId: TTS_PROVIDERS[0]!.defaultVoice,
  model: TTS_PROVIDERS[0]!.defaultModel,
  language: 'auto',
  speed: 1,
  instructions: [],
}

const text = (value: unknown): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed || undefined
}

const clampSpeed = (value: unknown, fallback: number): number => {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.min(2, Math.max(0.5, Math.round(number * 100) / 100))
}

export function ttsProvider(value: string | undefined): TtsProviderDef | null {
  const wanted = value?.trim()
  return TTS_PROVIDERS.find((provider) => provider.id === wanted) ?? null
}

export function ttsVoice(id: string | undefined): TtsVoice | undefined {
  const wanted = id?.trim()
  return TTS_VOICES.find((voice) => voice.id === wanted)
}

/** A file on disk read as the settings this app understands; unknown keys are dropped. */
export function normalizeTtsConfig(value: unknown): TtsConfig {
  const source = (value ?? {}) as Record<string, unknown>
  const provider = ttsProvider(text(source.provider)) ?? TTS_PROVIDERS[0]!
  const instructions = Array.isArray(source.instructions)
    ? source.instructions
        .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
        .filter((entry) => entry.length > 0)
        .slice(0, 4)
    : []

  if (provider.id === 'openai') {
    return {
      version: 1,
      provider: 'openai',
      voiceId: text(source.voiceId) ?? provider.defaultVoice,
      model: text(source.model) ?? provider.defaultModel,
      language: 'auto',
      speed: clampSpeed(source.speed, 1),
      instructions,
      baseUrl: text(source.baseUrl) ?? 'http://127.0.0.1:8000/v1',
    }
  }

  if (provider.id === 'bailian') {
    const requestedModel = text(source.model)
    const model =
      requestedModel && (BAILIAN_MODELS as readonly string[]).includes(requestedModel)
        ? requestedModel
        : provider.defaultModel
    const voiceId = text(source.voiceId) ?? defaultBailianVoice(model)
    const region = BAILIAN_REGIONS.includes(text(source.region) as BailianRegion)
      ? (text(source.region) as BailianRegion)
      : 'cn-beijing'
    const workspaceId = text(source.workspaceId)
    return {
      version: 1,
      provider: 'bailian',
      voiceId,
      model,
      language: text(source.language) ?? 'auto',
      speed: clampSpeed(source.speed, 1),
      instructions,
      ...(workspaceId ? { workspaceId } : {}),
      region,
    }
  }

  return {
    version: 1,
    provider: 'volcengine',
    voiceId: ttsVoice(text(source.voiceId))?.id ?? provider.defaultVoice,
    // Seed TTS 3.0 exposes one model id; a value left in the file is not a choice.
    model: provider.defaultModel,
    language: text(source.language) ?? 'auto',
    speed: clampSpeed(source.speed, 1),
    instructions,
  }
}
