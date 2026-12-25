/**
 * Audio generation: Doubao Seed-Audio 1.5 on 火山方舟 (Ark), used by `audio_tool`.
 *
 * One Ark API key and a default model (overridable for compatible deployments); `audio.json` is
 * written on save, which is what offers `audio_tool` to conversations. The key lives in the
 * credential store, never in `audio.json`.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SettingsCard } from './SettingsCard'
import { SettingsRow } from './SettingsRow'
import { SettingsInput, SettingsSecretInput } from './SettingsInput'
import { SettingsSection } from './SettingsSection'
import {
  DEFAULT_AUDIO_CONFIG,
  SEED_AUDIO_BASE_URL,
  SEED_AUDIO_MODEL,
  audioGenerationEndpoint,
  normalizeAudioConfig,
  type AudioConfig,
} from '@craft-agent/shared/media/audio-config'

export function AudioSection() {
  const { t } = useTranslation()
  const [config, setConfig] = React.useState<AudioConfig>(DEFAULT_AUDIO_CONFIG)
  const [hasKey, setHasKey] = React.useState(false)
  const [apiKey, setApiKey] = React.useState('')
  const [problem, setProblem] = React.useState<string | undefined>()
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const saved = await window.electronAPI.audioConfig()
      setConfig(normalizeAudioConfig(saved.config))
      setHasKey(saved.hasKey)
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

  const save = async (clearKey = false) => {
    if (saving) return
    setSaving(true)
    try {
      const reply = await window.electronAPI.audioConfigSave({
        config,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(clearKey ? { clearKey: true } : {}),
      })
      if (!reply.ok) {
        toast.error(reply.message ?? t('settings.audio.saveFailed'))
        return
      }
      if (!clearKey) toast.success(t('settings.audio.saved'))
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  const disabled = loading || saving
  const keyPresent = hasKey

  return (
    <SettingsSection
      title={t('settings.audio.title')}
      description={t('settings.audio.description')}
      action={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={disabled}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            {t('settings.audio.refresh')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void save()} disabled={disabled}>
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {saving ? t('settings.audio.saving') : t('settings.audio.save')}
          </Button>
        </div>
      }
    >
      <SettingsCard>
        {problem ? (
          <div className="px-4 py-3 text-sm text-amber-600 dark:text-amber-400">{problem}</div>
        ) : null}

        <SettingsInput
          inCard
          label={t('settings.audio.model')}
          description={t('settings.audio.modelHint')}
          value={config.model ?? ''}
          onChange={(model) => setConfig((current) => ({ ...current, model }))}
          placeholder={SEED_AUDIO_MODEL}
          disabled={disabled}
        />

        <SettingsInput
          inCard
          label={t('settings.audio.baseUrl')}
          description={t('settings.audio.baseUrlHint')}
          value={config.baseUrl ?? ''}
          onChange={(baseUrl) => setConfig((current) => ({ ...current, baseUrl }))}
          placeholder={SEED_AUDIO_BASE_URL}
          disabled={disabled}
          footer={
            <div className="rounded-md bg-muted/50 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground break-all">
              {t('settings.audio.endpointPreview', { url: audioGenerationEndpoint(config) })}
            </div>
          }
        />

        <SettingsSecretInput
          inCard
          label={t('settings.audio.apiKey')}
          value={apiKey}
          onChange={setApiKey}
          placeholder={keyPresent ? t('settings.audio.apiKeySaved') : t('settings.audio.apiKeyPlaceholder')}
          disabled={disabled}
          footer={
            <div className="space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
              {keyPresent ? (
                <button
                  type="button"
                  className="underline-offset-2 hover:underline"
                  disabled={disabled}
                  onClick={() => void save(true)}
                >
                  {t('settings.audio.apiKeyClear')}
                </button>
              ) : null}
              <p>{t('settings.audio.docsHint')}</p>
            </div>
          }
        />
      </SettingsCard>
    </SettingsSection>
  )
}
