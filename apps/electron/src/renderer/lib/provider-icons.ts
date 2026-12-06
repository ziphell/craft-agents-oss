/**
 * Provider Icons
 *
 * Maps LLM provider types and base URLs to their respective brand icons.
 * Used in AI Settings page and anywhere connection logos are needed.
 */

import awsIcon from '@/assets/provider-icons/aws.svg'
import azureIcon from '@/assets/provider-icons/azure.svg'
import claudeIcon from '@/assets/provider-icons/claude.svg'
import copilotIcon from '@/assets/provider-icons/copilot.svg'
import googleIcon from '@/assets/provider-icons/google.svg'
import huggingfaceIcon from '@/assets/provider-icons/huggingface.svg'
import kimiIcon from '@/assets/provider-icons/kimi.svg'
import minimaxIcon from '@/assets/provider-icons/minimax.svg'
import mistralIcon from '@/assets/provider-icons/mistral.svg'
import ollamaIcon from '@/assets/provider-icons/ollama.svg'
import openaiIcon from '@/assets/provider-icons/openai.svg'
import openrouterIcon from '@/assets/provider-icons/openrouter.svg'
import piIcon from '@/assets/provider-icons/pi.svg'
import vercelIcon from '@/assets/provider-icons/vercel.svg'

import type { LlmProviderType } from '@craft-agent/shared/config/llm-connections'

/**
 * Icon URLs for each provider
 */
export const providerIcons = {
  anthropic: claudeIcon,
  aws: awsIcon,
  azure: azureIcon,
  copilot: copilotIcon,
  google: googleIcon,
  huggingface: huggingfaceIcon,
  kimi: kimiIcon,
  minimax: minimaxIcon,
  mistral: mistralIcon,
  ollama: ollamaIcon,
  openai: openaiIcon,
  openrouter: openrouterIcon,
  pi: piIcon,
  vercel: vercelIcon,
} as const

export type ProviderIconKey = keyof typeof providerIcons

/** Human-readable provider names */
const providerDisplayNames: Record<string, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  openai_compat: 'OpenAI',
  copilot: 'GitHub Copilot',
  deepseek: 'DeepSeek',
  kimi: 'Kimi',
  minimax: 'Minimax',
  ollama: 'Ollama',
  openrouter: 'OpenRouter',
  pi: 'Craft Agents Backend',
  pi_compat: 'Craft Agents Backend',
  vercel: 'Vercel',
}

/** Get a human-readable provider name from provider type and optional base URL */
export function getProviderDisplayName(providerType: string, baseUrl?: string | null): string {
  // Try URL detection first for compat providers
  if (baseUrl) {
    const url = baseUrl.toLowerCase()
    if (url.includes('openrouter.ai')) return 'OpenRouter'
    if (url.includes('ollama')) return 'Ollama'
    if (url.includes('kimi.com')) return 'Kimi'
    if (url.includes('moonshot.ai') || url.includes('moonshot.cn')) return 'Moonshot AI'
    if (url.includes('minimax.io') || url.includes('minimaxi.com')) return 'Minimax'
    if (url.includes('v0.dev') || url.includes('vercel')) return 'Vercel'
    if (url.includes('manifest.build')) return 'Manifest'
  }
  return providerDisplayNames[providerType] || providerType
}

/** Google Favicon V2 URL for a provider domain (the same trick used for MCP logos). */
function faviconUrl(domain: string): string {
  return `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=https://${domain}`
}

/**
 * Brand fingerprints for logo heuristics.
 *
 * A custom endpoint stores a base URL, arbitrary model ids and a protocol hint —
 * never the vendor. These fingerprints let us infer the vendor from the endpoint
 * host, the model id and the connection name, in that order. A bundled SVG is
 * used where one ships with the app; everything else falls back to that vendor's
 * favicon.
 *
 * Order matters (first match wins), so specific brands come before broad ones —
 * Azure before OpenAI, for example.
 */
const BRAND_HINTS: ReadonlyArray<{
  icon?: ProviderIconKey
  domain?: string
  pattern: RegExp
}> = [
  // Brands with a bundled SVG
  { icon: 'anthropic', pattern: /anthropic|claude/ },
  { icon: 'azure', pattern: /azure/ },
  { icon: 'copilot', pattern: /copilot/ },
  { icon: 'openai', pattern: /\bopenai\b|gpt[-_.]|\bgpt\b|chatgpt|\bo[1345]\b|codex|dall-?e|whisper/ },
  { icon: 'google', pattern: /\bgoogle\b|generativelanguage|gemini|gemma|vertex/ },
  { icon: 'openrouter', pattern: /openrouter/ },
  { icon: 'vercel', pattern: /\bvercel\b|v0\.dev/ },
  { icon: 'aws', pattern: /bedrock|amazonaws|\baws\b/ },
  { icon: 'huggingface', pattern: /huggingface|hf\.co/ },
  { icon: 'ollama', pattern: /ollama/ },
  { icon: 'mistral', pattern: /mistral|mixtral|codestral|devstral|magistral/ },
  { icon: 'kimi', pattern: /moonshot|\bkimi\b|kimi[-_.]/ },
  { icon: 'minimax', pattern: /minimax|abab/ },

  // Brands without a bundled SVG → vendor favicon
  { domain: 'deepseek.com', pattern: /deepseek/ },
  { domain: 'x.ai', pattern: /\bxai\b|x\.ai|\bgrok\b/ },
  { domain: 'groq.com', pattern: /\bgroq\b/ },
  { domain: 'cerebras.ai', pattern: /cerebras/ },
  { domain: 'z.ai', pattern: /\bzai\b|z\.ai|\bglm\b|chatglm|zhipu|bigmodel/ },
  { domain: 'qwen.ai', pattern: /qwen|qwq|tongyi|dashscope|aliyun/ },
  { domain: 'doubao.com', pattern: /doubao|volcengine|ark\.cn/ },
  { domain: 'hunyuan.tencent.com', pattern: /hunyuan/ },
  { domain: 'ernie.baidu.com', pattern: /ernie|wenxin/ },
  { domain: 'siliconflow.cn', pattern: /siliconflow/ },
  { domain: 'together.ai', pattern: /together\.ai|together[-_]/ },
  { domain: 'fireworks.ai', pattern: /fireworks/ },
  { domain: 'perplexity.ai', pattern: /perplexity|\bsonar\b/ },
  { domain: 'cohere.com', pattern: /cohere|command-r/ },
  { domain: 'nvidia.com', pattern: /nvidia|nemotron/ },
  { domain: 'stepfun.com', pattern: /stepfun|step[-_]\d/ },
  { domain: '01.ai', pattern: /\byi\b|yi[-_]/ },
  { domain: 'baichuan-ai.com', pattern: /baichuan/ },
  { domain: 'xfyun.cn', pattern: /spark|xinghuo|xfyun/ },
  { domain: 'manifest.build', pattern: /manifest/ },
]

/** Extra signals a connection can offer when its provider type says nothing. */
export interface ProviderIconHints {
  /**
   * The single model the icon represents (the picker's currently selected
   * model). Ranked above the endpoint host so a custom endpoint serving several
   * vendors shows the logo of the model actually chosen.
   */
  model?: string | null
  /** Connection default model, ranked after the endpoint host. */
  defaultModel?: string | null
  /** All models served by the connection. */
  models?: readonly (string | { id: string })[]
  /** Connection display name (e.g. "DeepSeek 中转"). */
  name?: string | null
}

function matchBrand(text: string): { icon?: ProviderIconKey; domain?: string } | null {
  const value = text.toLowerCase()
  for (const hint of BRAND_HINTS) {
    if (hint.pattern.test(value)) return hint
  }
  return null
}

function brandToIcon(brand: { icon?: ProviderIconKey; domain?: string }): string | null {
  if (brand.icon) return providerIcons[brand.icon]
  if (brand.domain) return faviconUrl(brand.domain)
  return null
}

function safeHostname(baseUrl: string | null | undefined): string | null {
  if (!baseUrl) return null
  try {
    const url = baseUrl.includes('://') ? baseUrl : `https://${baseUrl}`
    return new URL(url).hostname || null
  } catch {
    return null
  }
}

/** Local endpoints have no vendor to look up; never send them to the favicon service. */
function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    /^[\d.]+$/.test(host) ||
    host.startsWith('[')
  )
}

function listedModelIds(hints?: ProviderIconHints): string[] {
  if (!hints) return []
  const ids: string[] = []
  if (hints.defaultModel) ids.push(hints.defaultModel)
  for (const entry of hints.models ?? []) {
    ids.push(typeof entry === 'string' ? entry : entry.id)
  }
  return ids
}

/**
 * Infer a brand for an endpoint that has no usable provider type.
 *
 * Model first (the selected model's vendor is what the user expects to see),
 * then the endpoint host, then the connection's other models, then its name,
 * and finally the endpoint's own favicon — so an unknown custom provider still
 * shows *a* real logo instead of the generic brain.
 */
function inferBrandIcon(
  baseUrl: string | null | undefined,
  hints?: ProviderIconHints,
): string | null {
  if (hints?.model) {
    const brand = matchBrand(hints.model)
    if (brand) return brandToIcon(brand)
  }

  const host = safeHostname(baseUrl)
  const remoteHost = host && !isLocalHostname(host) ? host : null

  if (remoteHost) {
    const brand = matchBrand(remoteHost)
    if (brand) return brandToIcon(brand)
  }

  for (const id of listedModelIds(hints)) {
    const brand = matchBrand(id)
    if (brand) return brandToIcon(brand)
  }

  if (hints?.name) {
    const brand = matchBrand(hints.name)
    if (brand) return brandToIcon(brand)
  }

  return remoteHost ? faviconUrl(remoteHost) : null
}

/**
 * Map Pi SDK auth provider names to icon keys.
 * For Pi connections, we show the actual upstream provider's icon
 * instead of the generic Pi logo.
 */
function piAuthProviderToIcon(piAuthProvider: string): ProviderIconKey | null {
  switch (piAuthProvider) {
    case 'openai':
    case 'openai-codex':
      return 'openai'
    case 'anthropic':
      return 'anthropic'
    case 'github-copilot':
      return 'copilot'
    case 'openrouter':
      return 'openrouter'
    case 'google':
      return 'google'
    case 'kimi-coding':
    case 'moonshotai':
    case 'moonshotai-cn':
      return 'kimi'
    case 'minimax':
    case 'minimax-global':
    case 'minimax-cn':
      return 'minimax'
    case 'mistral':
      return 'mistral'
    case 'amazon-bedrock':
      return 'aws'
    case 'azure-openai-responses':
      return 'azure'
    case 'huggingface':
      return 'huggingface'
    case 'vercel-ai-gateway':
      return 'vercel'
    default:
      return null
  }
}

/**
 * Domain map for providers without static SVG icons.
 * Used to generate Google Favicon V2 URLs as fallback.
 */
const PI_AUTH_PROVIDER_DOMAINS: Record<string, string> = {
  groq: 'groq.com',
  xai: 'x.ai',
  cerebras: 'cerebras.ai',
  deepseek: 'deepseek.com',
  zai: 'z.ai',
}

/**
 * Get provider icon URL for a given provider type and optional base URL.
 *
 * For Pi connections, resolves to the upstream provider's icon via
 * `piAuthProvider`. Custom endpoints (`pi_compat` / legacy `openai_compat`)
 * carry no vendor — their `piAuthProvider` is only a protocol hint — so the
 * brand is inferred from the endpoint host, model ids and connection name
 * instead (see {@link ProviderIconHints}).
 *
 * @param providerType - The LLM provider type
 * @param baseUrl - Optional custom base URL for detection
 * @param piAuthProvider - Optional Pi SDK auth provider (e.g. 'openai-codex', 'github-copilot')
 * @param hints - Optional model/name hints for custom endpoints
 * @returns Icon URL string or null if no matching icon
 */
export function getProviderIcon(
  providerType: LlmProviderType | string,
  baseUrl?: string | null,
  piAuthProvider?: string | null,
  hints?: ProviderIconHints,
): string | null {
  // Map explicit provider types to their fixed brand
  switch (providerType) {
    case 'anthropic':
      return providerIcons.anthropic
    case 'openai':
      return providerIcons.openai
    case 'copilot':
      return providerIcons.copilot
  }

  if (providerType === 'pi') {
    // Resolve to actual upstream provider icon
    if (piAuthProvider) {
      const iconKey = piAuthProviderToIcon(piAuthProvider)
      if (iconKey) return providerIcons[iconKey]
      // Favicon fallback for providers without static SVGs
      const domain = PI_AUTH_PROVIDER_DOMAINS[piAuthProvider]
      if (domain) return faviconUrl(domain)
    }
    return inferBrandIcon(baseUrl, hints)
  }

  if (providerType === 'pi_compat' || providerType === 'openai_compat') {
    // Custom endpoints have no vendor field: `piAuthProvider` there is only a
    // protocol hint ('openai'/'anthropic'). Inferring from URL/model/name must
    // come first, otherwise every third-party endpoint wears the OpenAI logo.
    const inferred = inferBrandIcon(baseUrl, hints)
    if (inferred) return inferred
    return providerType === 'openai_compat' ? providerIcons.openai : null
  }

  // A caller may pass a brand key directly (kanban provider groups do), then
  // fall back to whatever the base URL / hints reveal.
  const brand = matchBrand(providerType)
  if (brand) return brandToIcon(brand)
  return inferBrandIcon(baseUrl, hints)
}
