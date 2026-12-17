/**
 * Where text becomes speech: one workspace-wide voice, on 火山 Seed TTS or 百炼 Qwen-Audio-TTS.
 *
 * Like recognition and understanding, the wire is written down in `tts-config.ts` and only the key
 * belongs to the person. 百炼 also needs its business workspace id (the endpoint subdomain), and
 * the person picks the model there: 3.0 is charged by characters, 3.1 by tokens.
 *
 * The saved file is `~/.craft-agent/tts.json`; the key never leaves the credential store.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Play, RefreshCw, Save, Square } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SettingsCard } from './SettingsCard'
import { SettingsRow } from './SettingsRow'
import { SettingsInput, SettingsSecretInput } from './SettingsInput'
import { SettingsMenuSelect } from './SettingsMenuSelect'
import { SettingsSection } from './SettingsSection'
import {
  BAILIAN_LANGUAGES,
  BAILIAN_MODELS,
  BAILIAN_REGIONS,
  DEFAULT_TTS_CONFIG,
  OPENAI_TTS_DEFAULT_BASE_URL,
  TTS_LANGUAGES,
  TTS_PROVIDERS,
  TTS_VOICES,
  VOLCENGINE_TTS_DEFAULT_BASE_URL,
  bailianVoices,
  defaultBailianVoice,
  normalizeTtsConfig,
  resolveBailianTtsEndpoint,
  resolveOpenAiSpeechEndpoint,
  resolveVolcengineTtsEndpoint,
  ttsProvider,
  ttsVoice,
  type BailianRegion,
  type TtsConfig,
  type TtsVoice,
} from '@craft-agent/shared/media/tts-config'

const SPEEDS = ['0.8', '0.9', '1', '1.1', '1.2', '1.5', '1.8']

export function TtsSection() {
  const { t } = useTranslation()
  const [config, setConfig] = React.useState<TtsConfig>(DEFAULT_TTS_CONFIG)
  const [hasKey, setHasKey] = React.useState(false)
  const [savedProvider, setSavedProvider] = React.useState<TtsConfig['provider'] | undefined>()
  const [apiKey, setApiKey] = React.useState('')
  const [problem, setProblem] = React.useState<string | undefined>()
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  /** The official sample currently playing, if any. */
  const previewAudio = React.useRef<HTMLAudioElement | null>(null)
  const [previewing, setPreviewing] = React.useState<string | null>(null)

  const stopPreview = React.useCallback(() => {
    previewAudio.current?.pause()
    previewAudio.current = null
    setPreviewing(null)
  }, [])

  React.useEffect(() => stopPreview, [stopPreview])
  React.useEffect(() => {
    stopPreview()
  }, [config.provider, config.voiceId, stopPreview])

  const togglePreview = (voice: TtsVoice) => {
    if (!voice.preview) return
    if (previewing === voice.id) {
      stopPreview()
      return
    }
    stopPreview()
    const audio = new Audio(voice.preview)
    const fail = () => {
      if (previewAudio.current !== audio) return
      previewAudio.current = null
      setPreviewing(null)
      toast.error(t('settings.tts.previewFailed'))
    }
    audio.onended = () => {
      if (previewAudio.current === audio) stopPreview()
    }
    audio.onerror = fail
    previewAudio.current = audio
    setPreviewing(voice.id)
    void audio.play().catch(fail)
  }

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const saved = await window.electronAPI.ttsConfig()
      const loaded = normalizeTtsConfig(saved.config)
      setConfig(loaded)
      setHasKey(saved.hasKey)
      setSavedProvider(loaded.provider)
      setApiKey('')
      setProblem(saved.problem)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  const setProvider = (value: string) => {
    const provider = ttsProvider(value) ?? TTS_PROVIDERS[0]!
    setConfig((current) => ({
      ...current,
      provider: provider.id,
      model: provider.defaultModel,
      voiceId:
        provider.id === 'bailian'
          ? defaultBailianVoice(provider.defaultModel)
          : provider.defaultVoice,
      language: 'auto',
      ...(provider.id === 'bailian'
        ? { region: current.region ?? ('cn-beijing' as BailianRegion) }
        : {}),
      baseUrl: provider.id === 'openai' ? OPENAI_TTS_DEFAULT_BASE_URL : undefined,
    }))
    setApiKey('')
  }

  const setBailianModel = (model: string) => {
    setConfig((current) => ({
      ...current,
      model,
      // 3.0 voices carry `_v3.6`, 3.1 voices `_v3.1`; a model change resets to its default voice
      // rather than sending a voice the new model does not own.
      voiceId: defaultBailianVoice(model),
    }))
  }

  const save = async (clearKey = false) => {
    if (saving) return
    setSaving(true)
    try {
      const reply = await window.electronAPI.ttsConfigSave({
        config,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(clearKey ? { clearKey: true } : {}),
      })
      if (!reply.ok) {
        toast.error(reply.message ?? t('settings.tts.saveFailed'))
        return
      }
      if (!clearKey) toast.success(t('settings.tts.saved'))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  const disabled = loading || saving
  const provider = ttsProvider(config.provider) ?? TTS_PROVIDERS[0]!
  const selectedVoice = ttsVoice(config.voiceId)
  const keyPresent = hasKey && config.provider === savedProvider
  const bailian = provider.id === 'bailian'
  /** Each wire asks for its own key, from its own console — never one shared sentence. */
  const keyPlaceholderKey =
    provider.id === 'bailian'
      ? 'settings.tts.apiKeyPlaceholderBailian'
      : provider.id === 'openai'
        ? 'settings.tts.apiKeyPlaceholderOpenai'
        : 'settings.tts.apiKeyPlaceholderVolcengine'
  const docsHintKey =
    provider.id === 'bailian'
      ? 'settings.tts.docsHintBailian'
      : provider.id === 'openai'
        ? 'settings.tts.docsHintOpenai'
        : 'settings.tts.docsHintVolcengine'
  const endpointPreview = React.useMemo(() => {
    if (provider.id === 'bailian') {
      return resolveBailianTtsEndpoint({
        baseUrl: config.baseUrl,
        workspaceId: config.workspaceId,
        region: config.region,
      })
    }
    if (provider.id === 'openai') return resolveOpenAiSpeechEndpoint(config.baseUrl)
    return resolveVolcengineTtsEndpoint(config.baseUrl, config.voiceId)
  }, [provider.id, config.baseUrl, config.workspaceId, config.region, config.voiceId])
  const bailianVoiceOptions = React.useMemo(() => {
    const voices = bailianVoices(config.model)
    const options = voices.map((voice) => ({
      value: voice.id,
      label: voice.hint ? `${voice.name} · ${voice.hint}` : voice.name,
    }))
    // A saved voice that this model's catalogue does not list (a custom or cloned id) is kept as
    // an option instead of silently disappearing from the form.
    if (config.voiceId && !voices.some((voice) => voice.id === config.voiceId)) {
      options.unshift({ value: config.voiceId, label: config.voiceId })
    }
    return options
  }, [config.model, config.voiceId])

  return (
    <SettingsSection
      title={t('settings.tts.title')}
      description={t('settings.tts.description')}
      action={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={disabled}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            {t('settings.tts.refresh')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void save()} disabled={disabled}>
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {saving ? t('settings.tts.saving') : t('settings.tts.save')}
          </Button>
        </div>
      }
    >
      <SettingsCard>
        {problem ? (
          <div className="px-4 py-3 text-sm text-amber-600 dark:text-amber-400">{problem}</div>
        ) : null}

        <SettingsRow label={t('settings.tts.provider')}>
          <SettingsMenuSelect
            value={config.provider}
            onValueChange={setProvider}
            options={TTS_PROVIDERS.map((entry) => ({ value: entry.id, label: entry.name }))}
            disabled={disabled}
          />
        </SettingsRow>

        {bailian ? (
          <>
            <SettingsInput
              inCard
              label={t('settings.tts.workspaceId')}
              description={t('settings.tts.workspaceIdHint')}
              value={config.workspaceId ?? ''}
              onChange={(workspaceId) => setConfig((current) => ({ ...current, workspaceId }))}
              placeholder={t('settings.tts.workspaceIdPlaceholder')}
              disabled={disabled}
            />

            <SettingsRow label={t('settings.tts.region')}>
              <SettingsMenuSelect
                value={config.region ?? 'cn-beijing'}
                onValueChange={(region) =>
                  setConfig((current) => ({ ...current, region: region as BailianRegion }))
                }
                options={BAILIAN_REGIONS.map((region) => ({ value: region, label: region }))}
                disabled={disabled}
              />
            </SettingsRow>

            <SettingsRow label={t('settings.tts.model')}>
              <SettingsMenuSelect
                value={config.model}
                onValueChange={setBailianModel}
                options={BAILIAN_MODELS.map((model) => ({ value: model, label: model }))}
                disabled={disabled}
              />
            </SettingsRow>

            <SettingsRow label={t('settings.tts.voice')}>
              <SettingsMenuSelect
                value={config.voiceId}
                onValueChange={(voiceId) => setConfig((current) => ({ ...current, voiceId }))}
                options={bailianVoiceOptions}
                disabled={disabled}
              />
            </SettingsRow>

            <SettingsRow label={t('settings.tts.language')}>
              <SettingsMenuSelect
                value={config.language}
                onValueChange={(language) => setConfig((current) => ({ ...current, language }))}
                options={BAILIAN_LANGUAGES.map((language) => ({
                  value: language,
                  label: language,
                }))}
                disabled={disabled}
              />
            </SettingsRow>

            <SettingsInput
              inCard
              label={t('settings.tts.baseUrl')}
              description={t('settings.tts.baseUrlOverrideHint')}
              value={config.baseUrl ?? ''}
              onChange={(baseUrl) => setConfig((current) => ({ ...current, baseUrl }))}
              placeholder="https://<workspaceId>.cn-beijing.maas.aliyuncs.com"
              disabled={disabled}
            />
          </>
        ) : provider.id === 'openai' ? (
          <>
            <SettingsInput
              inCard
              label={t('settings.tts.baseUrl')}
              description={t('settings.tts.baseUrlHint')}
              value={config.baseUrl ?? ''}
              onChange={(baseUrl) => setConfig((current) => ({ ...current, baseUrl }))}
              placeholder={t('settings.tts.baseUrlPlaceholder')}
              disabled={disabled}
            />

            <SettingsInput
              inCard
              label={t('settings.tts.model')}
              description={t('settings.tts.compatModelHint')}
              value={config.model}
              onChange={(model) => setConfig((current) => ({ ...current, model }))}
              placeholder={provider.defaultModel}
              disabled={disabled}
            />

            <SettingsInput
              inCard
              label={t('settings.tts.voice')}
              description={t('settings.tts.openaiVoiceHint')}
              value={config.voiceId}
              onChange={(voiceId) => setConfig((current) => ({ ...current, voiceId }))}
              placeholder={provider.defaultVoice}
              disabled={disabled}
            />
          </>
        ) : (
          <>
            <SettingsRow label={t('settings.tts.model')} description={t('settings.tts.modelFixedHint')}>
              <span className="text-[13px] text-muted-foreground">{provider.defaultModel}</span>
            </SettingsRow>

            <SettingsRow label={t('settings.tts.voice')}>
              <div className="flex items-center gap-2">
                <SettingsMenuSelect
                  value={config.voiceId}
                  onValueChange={(voiceId) => setConfig((current) => ({ ...current, voiceId }))}
                  options={TTS_VOICES.map((voice) => ({
                    value: voice.id,
                    label: voice.hint ? `${voice.name} · ${voice.hint}` : voice.name,
                  }))}
                  disabled={disabled}
                  className="max-w-[260px]"
                />
                {selectedVoice?.preview ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => togglePreview(selectedVoice)}
                    disabled={disabled}
                    title={
                      previewing === selectedVoice.id
                        ? t('settings.tts.previewStop')
                        : t('settings.tts.preview')
                    }
                  >
                    {previewing === selectedVoice.id ? (
                      <Square className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    <span className="ml-1.5">
                      {previewing === selectedVoice.id
                        ? t('settings.tts.previewStop')
                        : t('settings.tts.preview')}
                    </span>
                  </Button>
                ) : null}
              </div>
            </SettingsRow>

            <SettingsRow label={t('settings.tts.language')}>
              <SettingsMenuSelect
                value={config.language}
                onValueChange={(language) => setConfig((current) => ({ ...current, language }))}
                options={TTS_LANGUAGES.map((language) => ({ value: language, label: language }))}
                disabled={disabled}
              />
            </SettingsRow>

            <SettingsInput
              inCard
              label={t('settings.tts.baseUrl')}
              description={t('settings.tts.baseUrlOverrideHint')}
              value={config.baseUrl ?? ''}
              onChange={(baseUrl) => setConfig((current) => ({ ...current, baseUrl }))}
              placeholder={VOLCENGINE_TTS_DEFAULT_BASE_URL}
              disabled={disabled}
            />
          </>
        )}

        <SettingsRow label={t('settings.tts.speed')}>
          <SettingsMenuSelect
            value={String(config.speed)}
            onValueChange={(speed) =>
              setConfig((current) => ({ ...current, speed: Number(speed) }))
            }
            options={SPEEDS.map((speed) => ({ value: speed, label: `${speed}×` }))}
            disabled={disabled}
          />
        </SettingsRow>

        <SettingsInput
          inCard
          label={t('settings.tts.instructions')}
          description={t('settings.tts.instructionsHint')}
          value={config.instructions.join(', ')}
          onChange={(value) =>
            setConfig((current) => ({
              ...current,
              instructions: value
                .split(/[,，]/)
                .map((entry) => entry.trim())
                .filter(Boolean)
                .slice(0, 4),
            }))
          }
          placeholder={t('settings.tts.instructionsPlaceholder')}
          disabled={disabled}
        />

        <p className="px-4 pb-3 text-[11px] text-muted-foreground break-all">
          {endpointPreview
            ? t('settings.tts.endpointPreview', { url: endpointPreview })
            : t('settings.tts.endpointNeedsWorkspace')}
        </p>

        <div>
          <SettingsSecretInput
            inCard
            label={t('settings.tts.apiKey')}
            value={apiKey}
            onChange={setApiKey}
            placeholder={keyPresent ? t('settings.tts.apiKeySaved') : t(keyPlaceholderKey)}
            disabled={disabled}
          />
          {keyPresent ? (
            <button
              type="button"
              className="-mt-2 px-4 pb-3 text-[11px] text-muted-foreground underline-offset-2 hover:underline"
              disabled={disabled}
              onClick={() => void save(true)}
            >
              {t('settings.tts.apiKeyClear')}
            </button>
          ) : null}
        </div>

        <p className="px-4 pb-3 text-[11px] text-muted-foreground">{t(docsHintKey)}</p>
      </SettingsCard>
    </SettingsSection>
  )
}
