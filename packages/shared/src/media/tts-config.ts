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

import { BAILIAN_VOICES_BY_MODEL } from './bailian-voices.ts'
import { cleanBaseUrl } from './base-url.ts'
export { BAILIAN_VOICES_BY_MODEL } from './bailian-voices.ts'

export interface TtsVoice {
  id: string
  name: string
  /** The scene the voice was made for, its language, and a familiar label when there is one. */
  hint?: string
  /** The official preview clip, played by the settings page before a voice is chosen. */
  preview?: string
}

/**
 * Every Seed TTS 3.0 voice, in the catalogue's scene order.
 *
 * Preview clips are the samples published with the voice list; the settings page plays them from
 * the CDN instead of bundling ~20 MB of audio into the app.
 */
export const TTS_VOICES: readonly TtsVoice[] = [
  { id: 'multi_female_tuanzi_v3_uranus_bigtts', name: '团子', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4bedf8ea04e52978d56b00d358f397ca.wav' },
  { id: 'multi_male_taocheng_v3_uranus_bigtts', name: '小天', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4b5db3c199e94e5eaa70e32e882243ff.wav' },
  { id: 'multi_male_m191_v3_uranus_bigtts', name: '云舟', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_0f913f682e40df02f45e4a00d1a2d5cb.wav' },
  { id: 'multi_female_zhixingnv_v3_uranus_bigtts', name: '知性女声', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_11dec51cfb1a88f6eb9188742d7f36c3.mp3' },
  { id: 'multi_female_xinlingjitang_v3_uranus_bigtts', name: '心灵鸡汤', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_0fe84b3ef7c4c67a9d768ded583257df.mp3' },
  { id: 'multi_male_jamie_v3_uranus_bigtts', name: 'Jamie', hint: '通用 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_35c066d67b737bbf96e476798142f72c.wav' },
  { id: 'multi_female_wenrouxiaoya_v3_uranus_bigtts', name: '温柔小雅', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_82c2782b2bf6b13700dac469f9c27e00.mp3' },
  { id: 'multi_male_youyoujunzi_v3_uranus_bigtts', name: '悠悠君子', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_2f5df3b5f1f2262dee2244d5553a4fa2.mp3' },
  { id: 'multi_female_wenroushunv_v3_uranus_bigtts', name: '温柔淑女', hint: '通用 · 中文 · 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_2cc58593ed9eaffcf7a44bd95bc344e5.mp3' },
  { id: 'multi_male_yangguangqingnian_v3_uranus_bigtts', name: '阳光青年', hint: '通用 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cdf55bd5cc6a40816bafd9f2983871e3.mp3' },
  { id: 'multi_female_kefunvsheng_v3_uranus_bigtts', name: '暖阳女声', hint: '客服 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cc09ebca7afa026dc3b307f7561f63dc.mp3' },
  { id: 'multi_female_huoliyingxiao_nv_v3_uranus_bigtts', name: '活力小满', hint: '客服 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_fac4b75253fbdf4d078e897a630a9e21.mp3' },
  { id: 'multi_female_wenroucuishou_lingling_v3_uranus_bigtts', name: '外呼凌凌', hint: '客服 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_d8a4c80b4af5b86ed696c8ea01c69bb1.mp3' },
  { id: 'multi_female_jietingkefu_wanjun_v3_uranus_bigtts', name: '客服婉君', hint: '客服 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_83856546fe42ac22371a1e4b78abe2d9.mp3' },
  { id: 'multi_female_yingxiaokefu_xiaonan_v3_uranus_bigtts', name: '营销小楠', hint: '客服 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_21df81ad5eaa3d1029f4eeb4338967b0.mp3' },
  { id: 'multi_female_sarah_v3_uranus_bigtts', name: 'Sarah', hint: '客服 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_aca21fe274c60aab2352b57bd23b59e2.mp3' },
  { id: 'multi_female_wenrouzhishijieshuonv_v3_uranus_bigtts', name: 'Megan', hint: '客服 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_272c2094bedeac0d2ec771c219f86c6f.mp3' },
  { id: 'multi_female_scarlet_p1_v3_uranus_bigtts', name: 'Scarlet', hint: '客服 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_5c5ed3a5b9509254984e5e1008772449.mp3' },
  { id: 'multi_female_lana_del_rey_parky_s_p1_v3_uranus_bigtts', name: 'Ivy', hint: '客服 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_5e8acb408c1dda707dab340ec78cf47b.mp3' },
  { id: 'multi_female_jenny_v3_uranus_bigtts', name: 'Jenny', hint: '客服 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_2d4a5e0fa77052381bb5aca6e3d0d173.mp3' },
  { id: 'multi_female_yingyujiaoxue_v3_uranus_bigtts', name: 'Tina老师', hint: '教学 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cb866e18319a23d839e70fafc39f7892.mp3' },
  { id: 'multi_female_zendaya_p1_v3_uranus_bigtts', name: 'Zendaya', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7ce85a5b1a5df874c61ff5bbc40501a2.mp3' },
  { id: 'multi_female_myra_cmb_v3_uranus_bigtts', name: 'Sunny', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7608f74673225ee7b9507783cae1d6c6.mp3' },
  { id: 'multi_female_myra_v3_uranus_bigtts', name: 'Myra', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c9412869f09850dc5da5fc1e8fe42a1f.mp3' },
  { id: 'multi_male_michael_kevin_v3_uranus_bigtts', name: 'Michael_Kevin', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_79c1d3a020acf1c4180009477c3fc5f8.mp3' },
  { id: 'multi_male_michael_v3_uranus_bigtts', name: 'Hank', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_9913131949cb1b9c79d8c1904860435c.mp3' },
  { id: 'multi_female_mel_v3_uranus_bigtts', name: 'Mel', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c7ca69cf05600613d16a3edd04702b6f.mp3' },
  { id: 'multi_male_kevin_v3_uranus_bigtts', name: 'Kevin', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e8911393a7375d50ab04a099e105e091.mp3' },
  { id: 'multi_male_josh_coery_v3_uranus_bigtts', name: 'Josiah', hint: '教学 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_bb1371b05c5e47b664ad7c63396a4b70.mp3' },
  { id: 'multi_female_xiaoxue_v3_uranus_bigtts', name: '儿童绘本', hint: '有声阅读 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_543785cdd323900a3930b6f284685b7c.mp3' },
  { id: 'multi_male_xuanyijieshuo_v3_uranus_bigtts', name: '悬疑解说', hint: '有声阅读 · 中文 · 抖音同款 / 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_451d50f750c70fb7b7901607340b7a7f.mp3' },
  { id: 'multi_female_shaoergushi_v3_uranus_bigtts', name: '少儿故事', hint: '有声阅读 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_5414e25366990b1048bb81abd4af10bf.mp3' },
  { id: 'multi_male_shenyeboke_v3_uranus_bigtts', name: '深夜播客', hint: '有声阅读 · 中文 · 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_edf95a8990534a957eaf08d9c01eae1b.mp3' },
  { id: 'multi_male_qingcang_v3_uranus_bigtts', name: '擎苍', hint: '有声阅读 · 中文 · 抖音同款 / 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_fbd5817a9532ae4762ce99ec540f4551.mp3' },
  { id: 'multi_male_m208_v3_uranus_bigtts', name: 'Levi', hint: '有声阅读 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4360efca59d39be6f7dec5bb75038cf4.wav' },
  { id: 'multi_male_audiobooknick_v3_uranus_bigtts', name: 'Peter', hint: '有声阅读 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_02e8eabb0cf31639eb382a3caa5666d9.mp3' },
  { id: 'multi_male_mpho_v3_uranus_bigtts', name: 'Owen', hint: '有声阅读 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_22545a2d1b0e8781d6b2a7e38b6c9dcc.mp3' },
  { id: 'multi_male_benukaudiobook_v3_uranus_bigtts', name: 'Tobias', hint: '有声阅读 · 英语（英式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_8d139c4217d637f61fd32627f16e52d6.wav' },
  { id: 'multi_male_marcus_v3_uranus_bigtts', name: 'Marcus', hint: '有声阅读 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_01dbe28f815a36c57e6bbe48fdaa174d.mp3' },
  { id: 'multi_female_tvbnv_v3_uranus_bigtts', name: 'TVB女声', hint: '视频配音 · 中文 · 抖音同款 / 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7c040c352a50a65fe6032ebd9ed1fef8.mp3' },
  { id: 'multi_male_yizhipiannan_v3_uranus_bigtts', name: '译制片男', hint: '视频配音 · 中文 · 抖音同款 / 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e9686873da60cd89c4d508415c2309a1.mp3' },
  { id: 'multi_female_qiaopinv_v3_uranus_bigtts', name: '俏皮女声', hint: '视频配音 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_44f04954fdbe35cd6a1bf2715d00fa23.mp3' },
  { id: 'multi_male_sunwukong_v3_uranus_bigtts', name: '猴哥', hint: '视频配音 · 中文 · 抖音同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_d755a4d1a72c2e3d13be0597b1c88b54.mp3' },
  { id: 'multi_female_peiqi_v3_uranus_bigtts', name: '佩奇猪', hint: '视频配音 · 中文 · 抖音同款 / 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_be41d54411b9dfcee24757ecde663d41.mp3' },
  { id: 'multi_male_ruyayichen_v3_uranus_bigtts', name: '儒雅逸辰', hint: '视频配音 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_b316a4beeb06943c618d7d5c8a6caf34.mp3' },
  { id: 'multi_female_mizai_v3_uranus_bigtts', name: '黑猫侦探社咪仔', hint: '视频配音 · 中文 · 抖音同款 / 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c24ef8a71861ba40dde4e5dab5fd0bc9.mp3' },
  { id: 'multi_male_liangsangmengzai_v3_uranus_bigtts', name: '亮嗓萌仔', hint: '视频配音 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_a791d8ff3b92708361c6fcb907fd57df.mp3' },
  { id: 'multi_female_liuchangnv_v3_uranus_bigtts', name: '流畅女声', hint: '视频配音 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_308b020a84a8394223cb405d8f16c0bc.mp3' },
  { id: 'multi_male_lanyinmianbao_v3_uranus_bigtts', name: '懒音绵宝', hint: '视频配音 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_ba145c25d700a0ba6cf8a64ab6532cf1.mp3' },
  { id: 'multi_female_chunribu_v3_uranus_bigtts', name: '春日部姐姐', hint: '陪聊 · 中文 · 剪映同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cb2098f9f4e7c998c3c6d89e95749555.mp3' },
  { id: 'multi_female_xiaohe_taiwan_v3_uranus_bigtts', name: '小何', hint: '陪聊 · 中文', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_6092144ee11ad988d864d5bb4da0ba0a.mp3' },
  { id: 'multi_male_kailangdidi_v3_uranus_bigtts', name: '开朗弟弟', hint: '陪聊 · 中文 · 剪映同款 / 抖音同款', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4e2efd8d7e09442bd4b3cbd8ccdccbcb.mp3' },
  { id: 'multi_male_tim_v3_uranus_bigtts', name: 'Tim', hint: '陪聊 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7daa5dfcecce8c4533d1dd51431f73a8.wav' },
  { id: 'multi_female_stokie_v3_uranus_bigtts', name: 'Stokie', hint: '陪聊 · 英语（英式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_dcaf69e39765b812985fc5293ff384bd.wav' },
  { id: 'multi_female_lisa_v3_uranus_bigtts', name: 'Lisa', hint: '陪聊 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_1059a6649e671c939e0f0ddff6f9c38e.wav' },
  { id: 'multi_female_lisaamused_v3_uranus_bigtts', name: 'Grace', hint: '陪聊 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_25340f84ae4dfbe89ad6455da55c02ad.wav' },
  { id: 'multi_female_dacey_v3_uranus_bigtts', name: 'Dacey', hint: '陪聊 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c97050c55b0d411225eb466b5dacfee2.wav' },
  { id: 'multi_male_emompho_v3_uranus_bigtts', name: 'Mpho', hint: '陪聊 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_176aca1fa6748ffcd818794fb96e24d3.mp3' },
  { id: 'multi_female_emosarah_v3_uranus_bigtts', name: 'Naomi', hint: '陪聊 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_59324592638d0a304178f0fb86c2cd59.mp3' },
  { id: 'multi_female_changshadialectfemalevoicedb_1_v3_uranus_bigtts', name: '长沙小湘', hint: '趣味口音 · 长沙话', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_1a17b0dd71659fbb53c869f6b467ad6d.mp3' },
  { id: 'multi_male_cantonesemalevoicedb_3_v3_uranus_bigtts', name: '粤语小滨', hint: '趣味口音 · 粤语（香港口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e38f383301bffd330ed06812c87ab53e.mp3' },
  { id: 'multi_female_henandialectfemalevoicedb_1_v3_uranus_bigtts', name: '豫州小妮', hint: '趣味口音 · 河南话', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_b138168bb04b0ad36ae296eb006e1ad0.mp3' },
  { id: 'multi_female_sichuandialectfemalevoicedb_3_v3_uranus_bigtts', name: '安逸川妹', hint: '趣味口音 · 四川话', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_48ec5c531d3be00908909c4aa8fbd10c.mp3' },
  { id: 'multi_female_cantonesefemalevoicedb_4_v3_uranus_bigtts', name: '粤语小洁', hint: '趣味口音 · 粤语（香港口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_347ddab5aa5101d95dffe14dfe6fb043.mp3' },
  { id: 'multi_female_sharron_v3_uranus_bigtts', name: 'Sharron', hint: '趣味口音 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_fc5e44ea5d1535f3cc627fe7bd10440f.mp3' },
  { id: 'multi_male_motivational-coach_v3_uranus_bigtts', name: 'Rory', hint: '趣味口音 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_0c01f50174289df86172326e0db0c46a.mp3' },
  { id: 'multi_female_rachel_p1_v3_uranus_bigtts', name: 'Rachel', hint: '趣味口音 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_41c3a28bb48bdb28d2d5ae7172c34600.mp3' },
  { id: 'multi_male_michael-mouse_v3_uranus_bigtts', name: 'Chip', hint: '趣味口音 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_068fe83b0898a8bb3a94604f6d4225ef.mp3' },
  { id: 'multi_male_joker_v3_uranus_bigtts', name: 'Joker', hint: '趣味口音 · 英语（美式口音）', preview: 'https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e0062e52630ab48b37484a620b8daf4d.mp3' },
]

/**
 * The Bailian models this app offers. 3.0 is charged by characters; 3.1 by tokens.
 * Flash is for low-latency interaction; plus is for content production (audiobooks, dubbing).
 */
export const BAILIAN_MODELS = [
  'qwen-audio-3.0-tts-flash',
  'qwen-audio-3.1-tts-flash',
  'qwen-audio-3.1-tts-plus',
  'qwen-audio-3.0-tts-plus',
] as const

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

/**
 * The default voice for a Bailian model: 3.1 voices carry `_v3.1`, 3.0 flash voices `_v3.6`, and
 * 3.0 plus owns neither suffix (`longanlingxin` / `longanlufeng`).
 */
export function defaultBailianVoice(model: string): string {
  if (model === 'qwen-audio-3.0-tts-plus') return 'longanlingxin'
  return model.startsWith('qwen-audio-3.1') ? 'longanhuan_v3.1' : 'longanhuan_v3.6'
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

/** Default API roots per wire; `TtsConfig.baseUrl` overrides them (e.g. a gateway). */
export const VOLCENGINE_TTS_DEFAULT_BASE_URL = 'https://voice.cn-beijing.volces.com'
export const OPENAI_TTS_DEFAULT_BASE_URL = 'http://127.0.0.1:8000/v1'

/**
 * The streaming endpoint for 火山 Seed TTS 3.0.
 *
 * Accepts the shapes people paste from a gateway: a host, a host + `/api/v3`, a base ending in
 * `/text-to-speech`, a full endpoint ending in `/streaming`, or a template containing `{voice}`.
 */
export function resolveVolcengineTtsEndpoint(baseUrl: string | undefined, voiceId: string): string {
  const voice = encodeURIComponent(voiceId)
  const base = cleanBaseUrl(baseUrl) ?? VOLCENGINE_TTS_DEFAULT_BASE_URL
  if (/\{voice(_?id)?\}/i.test(base)) return base.replace(/\{voice(_?id)?\}/gi, voice)
  if (/\/streaming$/i.test(base)) return base
  if (/\/text-to-speech\/[^/]+$/i.test(base)) return `${base}/streaming`
  if (/\/text-to-speech$/i.test(base)) return `${base}/${voice}/streaming`
  if (/\/api\/v3$/i.test(base)) return `${base}/text-to-speech/${voice}/streaming`
  return `${base}/api/v3/text-to-speech/${voice}/streaming`
}

/**
 * The 百炼 Qwen-Audio-TTS endpoint. A custom base may be a gateway root, a base ending in
 * `/api/v1` (or further along the route), or the full `…/SpeechSynthesizer` endpoint. Without a
 * custom base the workspace id is the subdomain of the regional host.
 */
export function resolveBailianTtsEndpoint(input: {
  baseUrl?: string
  workspaceId?: string
  region?: string
}): string | null {
  const path = '/api/v1/services/audio/tts/SpeechSynthesizer'
  const custom = cleanBaseUrl(input.baseUrl)
  if (custom) {
    if (/\/speechsynthesizer$/i.test(custom)) return custom
    if (/\/services\/audio\/tts$/i.test(custom)) return `${custom}/SpeechSynthesizer`
    if (/\/services\/audio$/i.test(custom)) return `${custom}/tts/SpeechSynthesizer`
    if (/\/services$/i.test(custom)) return `${custom}/audio/tts/SpeechSynthesizer`
    if (/\/api\/v1$/i.test(custom)) return `${custom}/services/audio/tts/SpeechSynthesizer`
    return `${custom}${path}`
  }
  const workspaceId = input.workspaceId?.trim()
  if (!workspaceId) return null
  const host =
    input.region === 'ap-southeast-1'
      ? 'ap-southeast-1.maas.aliyuncs.com'
      : 'cn-beijing.maas.aliyuncs.com'
  return `https://${workspaceId}.${host}${path}`
}

/** The OpenAI-compatible speech endpoint; accepts a host, `/v1`, `/audio`, or the full path. */
export function resolveOpenAiSpeechEndpoint(baseUrl: string | undefined): string {
  const base = cleanBaseUrl(baseUrl) ?? OPENAI_TTS_DEFAULT_BASE_URL
  if (/\/audio\/speech$/i.test(base)) return base
  if (/\/audio$/i.test(base)) return `${base}/speech`
  if (/\/v1$/i.test(base)) return `${base}/audio/speech`
  return `${base}/v1/audio/speech`
}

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
  /**
   * Optional API base URL override for any provider (a gateway/proxy). Accepts a host, a prefix
   * path, or the full endpoint; empty uses the provider's official endpoint. For OpenAI-compatible
   * servers this defaults to `http://127.0.0.1:8000/v1`.
   */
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
  const baseUrl = cleanBaseUrl(text(source.baseUrl))

  if (provider.id === 'openai') {
    return {
      version: 1,
      provider: 'openai',
      voiceId: text(source.voiceId) ?? provider.defaultVoice,
      model: text(source.model) ?? provider.defaultModel,
      language: 'auto',
      speed: clampSpeed(source.speed, 1),
      instructions,
      baseUrl: baseUrl ?? OPENAI_TTS_DEFAULT_BASE_URL,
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
      ...(baseUrl ? { baseUrl } : {}),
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
    ...(baseUrl ? { baseUrl } : {}),
  }
}
