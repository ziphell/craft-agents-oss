/**
 * The model that listens: one omni model for the whole workspace, asked by `understand_tool`.
 *
 * The providers are written down in `omni-config.ts` — omni models are few and every one speaks
 * the same OpenAI-compatible wire — so picking 火山引擎 or 阿里云百炼 asks for one key and nothing
 * else, while the OpenAI-compatible entry also asks where its server lives and what it calls its
 * model. The default is this conversation's own connection, exactly like `call_llm`; choosing a
 * provider is the opt-in for native audio.
 *
 * The saved file is `~/.craft-agent/omni.json`; the key never leaves the credential store.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SettingsCard } from './SettingsCard'
import { SettingsRow } from './SettingsRow'
import { SettingsInput, SettingsSecretInput } from './SettingsInput'
import { SettingsMenuSelect } from './SettingsMenuSelect'
import { SettingsSection } from './SettingsSection'
import { SettingsToggle } from './SettingsToggle'
import {
  CONNECTED_PROVIDER,
  OMNI_PROVIDERS,
  normalizeOmniConfig,
  omniProvider,
  type OmniConfig,
  type OmniProviderChoice,
} from '@craft-agent/shared/media/omni-config'

const CUSTOM_MODEL = '__custom__'

export function OmniSection() {
  const { t } = useTranslation()
  const [config, setConfig] = React.useState<OmniConfig>({ version: 1 })
  const [hasKey, setHasKey] = React.useState(false)
  const [savedProvider, setSavedProvider] = React.useState<OmniProviderChoice | undefined>(undefined)
  const [customModel, setCustomModel] = React.useState(false)
  const [apiKey, setApiKey] = React.useState('')
  const [problem, setProblem] = React.useState<string | undefined>()
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const saved = await window.electronAPI.omniConfig()
      const loaded = normalizeOmniConfig(saved.config)
      // Nothing saved yet means "not configured", and that is the default the form shows:
      // `understand_tool` is not registered until a model is chosen and saved.
      setConfig(loaded)
      setHasKey(saved.hasKey)
      setSavedProvider(loaded.provider)
      const loadedProvider = omniProvider(loaded.provider)
      setCustomModel(
        Boolean(
          loadedProvider &&
            loadedProvider.id !== 'openai' &&
            loaded.model?.trim() &&
            !(loadedProvider.models as readonly string[]).includes(loaded.model),
        ),
      )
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
    const next = value === CONNECTED_PROVIDER ? null : omniProvider(value)
    setConfig((current) => {
      // A custom address belongs to the provider it was typed for; switching providers starts
      // from the new provider's default so one vendor's relay never receives another's request.
      const sameProvider = current.provider === (next ? next.id : CONNECTED_PROVIDER)
      // The model is kept across providers when the new provider serves it — or on the
      // OpenAI-compatible wire, where any id is valid — so switching away and back keeps a pick.
      const model = current.model?.trim()
      const keepModel = model && (!next || next.id === 'openai' || (next.models as readonly string[]).includes(model))
      return {
        version: 1,
        provider: next ? next.id : CONNECTED_PROVIDER,
        ...(sameProvider && current.baseUrl ? { baseUrl: current.baseUrl } : {}),
        ...(keepModel ? { model } : {}),
        ...(current.audioDataUri !== undefined ? { audioDataUri: current.audioDataUri } : {}),
        // Capability declarations follow the form; a preset ignores them and uses its own.
        ...(current.inputAudio !== undefined ? { inputAudio: current.inputAudio } : {}),
        ...(current.inputImages !== undefined ? { inputImages: current.inputImages } : {}),
        ...(current.maxAudioSeconds !== undefined
          ? { maxAudioSeconds: current.maxAudioSeconds }
          : {}),
      }
    })
    setCustomModel(false)
    setApiKey('')
  }

  const provider = omniProvider(config.provider)
  /** A key belongs to the provider that was saved; another provider in the form has none yet. */
  const keyPresent = hasKey && config.provider !== undefined && config.provider === savedProvider

  const save = async (clearKey = false) => {
    if (saving) return
    setSaving(true)
    try {
      const reply = await window.electronAPI.omniConfigSave({
        config,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(clearKey ? { clearKey: true } : {}),
      })
      if (!reply.ok) {
        toast.error(reply.message ?? t('settings.omni.saveFailed'))
        return
      }
      if (!clearKey) toast.success(t('settings.omni.saved'))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  const disabled = loading || saving

  return (
    <SettingsSection
      title={t('settings.omni.title')}
      description={t('settings.omni.description')}
      action={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={disabled}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            {t('settings.omni.refresh')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void save()} disabled={disabled}>
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {saving ? t('settings.omni.saving') : t('settings.omni.save')}
          </Button>
        </div>
      }
    >
      <SettingsCard>
        {problem ? (
          <div className="px-4 py-3 text-sm text-amber-600 dark:text-amber-400">{problem}</div>
        ) : null}

        <SettingsRow label={t('settings.omni.provider')}>
          <SettingsMenuSelect
            value={config.provider ?? ''}
            onValueChange={setProvider}
            options={[
              { value: CONNECTED_PROVIDER, label: t('settings.omni.connected') },
              ...OMNI_PROVIDERS.map((entry) => ({ value: entry.id as string, label: entry.name })),
            ]}
            placeholder={t('settings.omni.connected')}
            disabled={disabled}
          />
        </SettingsRow>

        {config.provider === CONNECTED_PROVIDER ? (
          <div className="px-4 pb-3 text-xs text-muted-foreground">
            {t('settings.omni.connectedHint')}
          </div>
        ) : null}

        {provider ? (
          <SettingsInput
            inCard
            label={t('settings.omni.baseUrl')}
            description={t('settings.omni.baseUrlHint')}
            value={config.baseUrl ?? ''}
            onChange={(baseUrl) => setConfig((current) => ({ ...current, baseUrl }))}
            placeholder={provider.baseUrl}
            disabled={disabled}
          />
        ) : null}

        {provider ? (
          provider.models.length > 0 ? (
            <>
              <SettingsRow label={t('settings.omni.model')}>
                <SettingsMenuSelect
                  value={
                    customModel
                      ? CUSTOM_MODEL
                      : config.model && (provider.models as readonly string[]).includes(config.model)
                        ? config.model
                        : (provider.models[0] ?? '')
                  }
                  onValueChange={(model) => {
                    if (model === CUSTOM_MODEL) {
                      setCustomModel(true)
                      setConfig((current) => ({
                        ...current,
                        model: current.model?.trim() || provider.models[0] || '',
                      }))
                      return
                    }
                    setCustomModel(false)
                    setConfig((current) => ({ ...current, model }))
                  }}
                  options={[
                    ...provider.models.map((id) => ({ value: id, label: id })),
                    { value: CUSTOM_MODEL, label: t('settings.omni.modelCustom') },
                  ]}
                  disabled={disabled}
                />
              </SettingsRow>
              {customModel ? (
                <SettingsInput
                  inCard
                  label={t('settings.omni.modelCustomId')}
                  value={config.model ?? ''}
                  onChange={(model) => setConfig((current) => ({ ...current, model }))}
                  placeholder={provider.models[0]}
                  disabled={disabled}
                />
              ) : null}
            </>
          ) : (
            <SettingsInput
              inCard
              label={t('settings.omni.model')}
              value={config.model ?? ''}
              onChange={(model) => setConfig((current) => ({ ...current, model }))}
              placeholder={t('settings.omni.modelFreePlaceholder')}
              disabled={disabled}
            />
          )
        ) : null}

        {provider?.id === 'openai' ? (
          <>
            <SettingsRow label={t('settings.omni.audioFormat')} description={t('settings.omni.audioFormatDesc')}>
              <SettingsMenuSelect
                value={config.audioDataUri === true ? 'data-uri' : 'base64'}
                onValueChange={(value) =>
                  setConfig((current) => ({ ...current, audioDataUri: value === 'data-uri' }))
                }
                options={[
                  { value: 'base64', label: t('settings.omni.audioFormatBase64') },
                  { value: 'data-uri', label: t('settings.omni.audioFormatDataUri') },
                ]}
                disabled={disabled}
              />
            </SettingsRow>
            {/* What this server's model accepts: a multimodal model may read frames without an
                audio path, and a route that needs what it lacks is simply not offered. */}
            <SettingsToggle
              inCard
              label={t('settings.omni.inputImages')}
              description={t('settings.omni.inputImagesDesc')}
              checked={config.inputImages !== false}
              onCheckedChange={(inputImages) =>
                setConfig((current) => ({ ...current, inputImages }))
              }
              disabled={disabled}
            />
            <SettingsToggle
              inCard
              label={t('settings.omni.inputAudio')}
              description={t('settings.omni.inputAudioDesc')}
              checked={config.inputAudio !== false}
              onCheckedChange={(inputAudio) =>
                setConfig((current) => ({ ...current, inputAudio }))
              }
              disabled={disabled}
            />
            {config.inputImages === false && config.inputAudio === false ? (
              <div className="px-4 pb-3 text-xs text-muted-foreground">
                {t('settings.omni.inputsTextOnly')}
              </div>
            ) : null}
            {/* A model with a short native window (Gemma 4, for example) declares it here;
                a longer clip then takes the transcript route instead of being truncated. */}
            <SettingsInput
              inCard
              label={t('settings.omni.maxAudioSeconds')}
              description={t('settings.omni.maxAudioSecondsDesc')}
              value={config.maxAudioSeconds !== undefined ? String(config.maxAudioSeconds) : ''}
              onChange={(value) => {
                const digits = value.replace(/\D/g, '')
                const seconds = digits ? Math.min(30 * 60, Math.max(1, Number(digits))) : undefined
                setConfig((current) => ({ ...current, maxAudioSeconds: seconds }))
              }}
              placeholder={t('settings.omni.maxAudioSecondsPlaceholder')}
              disabled={disabled}
            />
          </>
        ) : null}

        {provider ? (
          <div>
            <SettingsSecretInput
              inCard
              label={t('settings.omni.apiKey')}
              value={apiKey}
              onChange={setApiKey}
              placeholder={keyPresent ? t('settings.omni.apiKeySaved') : t('settings.omni.apiKeyPlaceholder')}
              disabled={disabled}
            />
            {keyPresent ? (
              <button
                type="button"
                className="-mt-2 px-4 pb-3 text-[11px] text-muted-foreground underline-offset-2 hover:underline"
                disabled={disabled}
                onClick={() => void save(true)}
              >
                {t('settings.omni.apiKeyClear')}
              </button>
            ) : null}
          </div>
        ) : null}
      </SettingsCard>
    </SettingsSection>
  )
}
