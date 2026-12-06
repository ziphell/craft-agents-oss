/**
 * Privacy filtering controls, shared by the workspace default and the project override.
 *
 * The user-facing model is deliberately small: one master switch, one "what gets replaced"
 * block that stays collapsed behind a summary, one list of extra words, and a collapsed
 * advanced block for PDF handling. Detail is available, but it never competes with the switch.
 *
 * Layers are section-level, not field-level: a project either follows the workspace (read-only
 * summary) or customizes the section. Inside a customized section, a control that is changed
 * back to the inherited value drops its override automatically, so "reset per field" and its
 * badge noise are unnecessary.
 *
 * Custom terms are the part a person actually needs: client names, project codes and internal
 * systems that neither the regex layer nor the name model can know. They are matched case- and
 * width-insensitively (NFKC), with a minimum length so a one-character CJK term cannot erase
 * every sentence that contains it.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, X } from 'lucide-react'
import { toast } from 'sonner'
import { SettingsCard, SettingsCardContent } from './SettingsCard'
import { SettingsInputRow } from './SettingsInput'
import { SettingsSection } from './SettingsSection'
import { SettingsSegmentedControl } from './SettingsSegmentedControl'
import { SettingsToggle } from './SettingsToggle'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { settingsUI } from './SettingsUIConstants'
import type { MaskingSettingsInput } from '@craft-agent/shared/masking'
import { MASKABLE_ENTITY_TYPES, type MaskableEntityType } from '@craft-agent/shared/masking/types'

interface Props {
  /** Absent while the shell is still resolving a workspace; the toggle stays disabled. */
  workspaceId?: string
}

/** Mirrors `termsDetector`: a CJK term needs two characters, a Latin one three. */
const CJK = /[\u2e80-\u9fff\u3040-\u30ff\uac00-\ud7af]/

/**
 * Mirrors `MASKING_LIMITS` in the normalizer. Kept local so the renderer does not import the
 * masking package's index (which also pulls the Node-side runtime).
 */
const MAX_TERMS = 500
const MAX_TERM_LENGTH = 100

/** Why a typed term will not be applied, expressed as a translated message. */
function termIssue(term: string): { key: string; values: Record<string, string | number> } | undefined {
  const trimmed = term.trim()
  if (!trimmed) return { key: 'settings.ai.masking.termsEmpty', values: {} }
  if (trimmed.length > MAX_TERM_LENGTH) {
    return { key: 'settings.ai.masking.termsTooLong', values: { max: MAX_TERM_LENGTH } }
  }
  const min = CJK.test(trimmed) ? 2 : 3
  if (trimmed.length < min) return { key: 'settings.ai.masking.termsTooShort', values: { min } }
  return undefined
}

/** A layer's terms as a record; legacy arrays mean every listed term is enabled. */
function termRecord(input: MaskingSettingsInput['terms']): Record<string, boolean> {
  if (!input) return {}
  if (Array.isArray(input)) return Object.fromEntries(input.map((term) => [term, true]))
  return { ...(input as Record<string, boolean>) }
}

/** Mirrors `termsDetector`: NFKC plus case folding is what makes two spellings one term. */
const canonicalTermValue = (value: string) => value.trim().normalize('NFKC').toLowerCase()

/** One label per switchable type; `TRM` is handled by the per-term list instead. */
const TYPE_LABEL_KEY: Record<MaskableEntityType, string> = {
  PER: 'settings.ai.masking.type.per',
  ORG: 'settings.ai.masking.type.org',
  ADR: 'settings.ai.masking.type.adr',
  PHN: 'settings.ai.masking.type.phn',
  EML: 'settings.ai.masking.type.eml',
  IDN: 'settings.ai.masking.type.idn',
  BNK: 'settings.ai.masking.type.bnk',
  PWD: 'settings.ai.masking.type.pwd',
}

export interface MaskingFieldsProps {
  settings: MaskingSettingsInput | undefined
  saving: boolean
  /** Where these defaults apply; only the hint text and layer controls change. */
  scope: 'workspace' | 'project'
  /** The next layer up, shown when a project follows the workspace. */
  inherited?: MaskingSettingsInput
  /** Clears every project-level override so this project follows the workspace again. */
  onUseWorkspace?: () => void
  onChange: (patch: MaskingSettingsInput) => void
}

/** The masking controls, controlled: the caller decides where the value is stored. */
export function MaskingFields({ settings, saving, scope, inherited, onUseWorkspace, onChange }: MaskingFieldsProps) {
  const { t } = useTranslation()
  const [widthDraft, setWidthDraft] = React.useState('1240')
  const [termDraft, setTermDraft] = React.useState('')
  const [typesOpen, setTypesOpen] = React.useState(false)
  const [advancedOpen, setAdvancedOpen] = React.useState(false)

  const layer = settings ?? {}
  const parent = inherited ?? {}
  const canInherit = scope === 'project' && !!onUseWorkspace
  /** A project with no overrides of its own follows the workspace outright. */
  const following = scope === 'project' && Object.keys(layer).length === 0

  /** The value the person actually gets: this layer if set, otherwise the one above. */
  const enabled = layer.enabled !== undefined ? layer.enabled : parent.enabled === true
  const seal = (layer.seal ?? parent.seal) ?? true
  const audioFiltering = (layer.audioFiltering ?? parent.audioFiltering) ?? true
  const pdfPageWidth = (layer.pdfPageWidth ?? parent.pdfPageWidth) ?? 1240

  // Terms resolve per entry: start with the layer above, then let this layer override
  // individual entries (a `false` here switches off an inherited term).
  const layerTerms = termRecord(layer.terms)
  const parentTerms = termRecord(parent.terms)
  const termEntries: Array<{ value: string; enabled: boolean; inherited: boolean }> = (() => {
    const byKey = new Map<string, { value: string; enabled: boolean; inherited: boolean }>()
    for (const [value, on] of Object.entries(parentTerms)) {
      byKey.set(canonicalTermValue(value), { value, enabled: on, inherited: true })
    }
    for (const [value, on] of Object.entries(layerTerms)) {
      const key = canonicalTermValue(value)
      const existing = byKey.get(key)
      byKey.set(key, { value, enabled: on, inherited: !!existing })
    }
    return [...byKey.values()]
  })()
  const layerTermKey = (value: string) =>
    Object.keys(layerTerms).find((key) => canonicalTermValue(key) === canonicalTermValue(value))

  // Types resolve the same way as terms: nearest layer wins per type, missing means on.
  const layerTypes = { ...(layer.types ?? {}) } as Partial<Record<MaskableEntityType, boolean>>
  const parentTypes = { ...(parent.types ?? {}) } as Partial<Record<MaskableEntityType, boolean>>
  const typeEntries = MASKABLE_ENTITY_TYPES.map((type) => ({
    type,
    enabled: layerTypes[type] ?? parentTypes[type] ?? true,
  }))

  const setType = (type: MaskableEntityType, nextEnabled: boolean) => {
    const next = { ...layerTypes }
    if (canInherit) {
      const inheritedValue = parentTypes[type] ?? true
      if (nextEnabled === inheritedValue) delete next[type]
      else next[type] = nextEnabled
    } else {
      next[type] = nextEnabled
    }
    void save({ types: next })
  }

  React.useEffect(() => {
    setWidthDraft(String(pdfPageWidth))
  }, [pdfPageWidth])

  const save = (patch: MaskingSettingsInput) => onChange(patch)

  /** Set one term for this layer. A project toggling back to the inherited value drops its override. */
  const setTerm = (entry: { value: string; enabled: boolean; inherited: boolean }, nextEnabled: boolean) => {
    const key = layerTermKey(entry.value)
    const next = { ...layerTerms }
    if (canInherit && entry.inherited) {
      const parentKey = Object.keys(parentTerms).find((k) => canonicalTermValue(k) === canonicalTermValue(entry.value))
      const inheritedEnabled = parentKey === undefined ? undefined : parentTerms[parentKey]
      if (key !== undefined) {
        if (nextEnabled === inheritedEnabled) delete next[key]
        else next[key] = nextEnabled
      } else if (nextEnabled !== inheritedEnabled) {
        next[entry.value] = nextEnabled
      }
    } else if (key !== undefined) {
      next[key] = nextEnabled
    } else {
      next[entry.value] = nextEnabled
    }
    void save({ terms: next })
  }

  const removeTerm = (entry: { value: string }) => {
    const key = layerTermKey(entry.value)
    if (key === undefined) return
    const next = { ...layerTerms }
    delete next[key]
    void save({ terms: next })
  }

  const addTerm = () => {
    const term = termDraft.trim()
    if (!term) return
    // The detector folds NFKC and case before comparing; match that so the list cannot hold
    // two entries that will collapse into one.
    const existing = termEntries.find((entry) => canonicalTermValue(entry.value) === canonicalTermValue(term))
    if (existing) {
      if (!existing.enabled) setTerm(existing, true)
      setTermDraft('')
      return
    }
    const issue = termIssue(term)
    if (issue) {
      toast.error(t(issue.key, issue.values))
      return
    }
    if (termEntries.length >= MAX_TERMS) {
      toast.error(t('settings.ai.masking.termsLimit', { max: MAX_TERMS }))
      return
    }
    setTermDraft('')
    void save({ terms: { ...layerTerms, [term]: true } })
  }

  /**
   * Start a project-level override. Only `enabled` is written: everything else stays inherited
   * until the person changes it, so an inherited term can still be toggled off without being
   * copied and then "undeletable" when it falls back.
   */
  const startCustomizing = () => {
    onChange({ enabled: parent.enabled === true })
  }

  const disabledTypeLabels = typeEntries
    .filter((entry) => !entry.enabled)
    .map((entry) => t(TYPE_LABEL_KEY[entry.type]))
  const typesSummary = disabledTypeLabels.length === 0
    ? t('settings.ai.masking.typesSummaryAll', { total: MASKABLE_ENTITY_TYPES.length })
    : t('settings.ai.masking.typesSummarySome', {
        types: disabledTypeLabels.join(t('settings.ai.masking.typesSeparator')),
      })

  const followTermCount = Object.values(parentTerms).filter(Boolean).length

  const layerControl = scope === 'project' ? (
    <SettingsCardContent className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className={settingsUI.label}>{t('settings.ai.masking.mode')}</div>
        <p className={cn(settingsUI.descriptionSmall, 'mt-0.5')}>
          {following ? t('settings.ai.masking.modeFollowDesc') : t('settings.ai.masking.modeCustomDesc')}
        </p>
      </div>
      <div className="shrink-0 rounded-lg bg-muted/50 p-0.5">
        <SettingsSegmentedControl
          size="sm"
          value={following ? 'follow' : 'custom'}
          onValueChange={(value) => {
            if (value === 'follow') onUseWorkspace?.()
            else startCustomizing()
          }}
          options={[
            { value: 'follow', label: t('settings.ai.masking.modeFollow') },
            { value: 'custom', label: t('settings.ai.masking.modeCustom') },
          ]}
        />
      </div>
    </SettingsCardContent>
  ) : null

  // Following the workspace: show what that means, not an editable copy of it.
  if (following) {
    return (
      <SettingsCard>
        {layerControl}
        <SettingsCardContent className="space-y-1">
          <p className="text-[13px]">
            {parent.enabled === true
              ? t('settings.ai.masking.followOn')
              : t('settings.ai.masking.followOff')}
          </p>
          {parent.enabled === true && (
            <p className="text-xs text-muted-foreground">
              {t('settings.ai.masking.followDetail', { terms: followTermCount })}
            </p>
          )}
        </SettingsCardContent>
      </SettingsCard>
    )
  }

  return (
    <SettingsCard>
      {layerControl}

      <SettingsToggle
        inCard
        label={t('settings.ai.masking.enable')}
        description={
          enabled
            ? scope === 'project'
              ? t('settings.ai.masking.enableDescProject')
              : t('settings.ai.masking.enableDescWorkspace')
            : t('settings.ai.masking.enableDescOff')
        }
        checked={enabled}
        disabled={saving || settings === undefined}
        onCheckedChange={(checked) => void save({ enabled: checked })}
      />

      {/* Everything below only matters once the switch is on, so it stays out of the way when off. */}
      {enabled && (
        <>
          <SettingsCardContent className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Label className={settingsUI.label}>{t('settings.ai.masking.types')}</Label>
                <p className={cn(settingsUI.description, settingsUI.labelDescriptionGap)}>
                  {typesSummary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTypesOpen((open) => !open)}
                aria-expanded={typesOpen}
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              >
                {typesOpen ? t('settings.ai.masking.typesCollapse') : t('settings.ai.masking.typesAdjust')}
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', typesOpen && 'rotate-180')} />
              </button>
            </div>
            {typesOpen && (
              <>
                <p className={cn(settingsUI.descriptionSmall, 'mt-0.5')}>
                  {t('settings.ai.masking.typesDesc')}
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {typeEntries.map((entry) => (
                    <div key={entry.type} className="flex items-center gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
                      <Switch
                        checked={entry.enabled}
                        onCheckedChange={(checked) => setType(entry.type, checked)}
                        disabled={saving}
                        className="shrink-0"
                      />
                      <span
                        className={cn(
                          'min-w-0 flex-1 text-[13px]',
                          !entry.enabled && 'text-muted-foreground line-through',
                        )}
                      >
                        {t(TYPE_LABEL_KEY[entry.type])}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </SettingsCardContent>

          <SettingsCardContent className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <Label className={settingsUI.label}>{t('settings.ai.masking.seal')}</Label>
              <p className={cn(settingsUI.description, settingsUI.labelDescriptionGap)}>
                {t('settings.ai.masking.sealDesc')}
              </p>
            </div>
            <Switch
              checked={seal}
              onCheckedChange={(checked) => void save({ seal: checked })}
              disabled={saving}
            />
          </SettingsCardContent>

          <SettingsCardContent className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <Label className={settingsUI.label}>{t('settings.ai.masking.audioFiltering')}</Label>
              <p className={cn(settingsUI.description, settingsUI.labelDescriptionGap)}>
                {t('settings.ai.masking.audioFilteringDesc')}
              </p>
              {!audioFiltering && (
                <p className={cn(settingsUI.descriptionSmall, 'mt-1 text-amber-600')}>
                  {t('settings.ai.masking.audioFilteringOffImpact')}
                </p>
              )}
            </div>
            <Switch
              checked={audioFiltering}
              onCheckedChange={(checked) => void save({ audioFiltering: checked })}
              disabled={saving}
              className="shrink-0"
            />
          </SettingsCardContent>

          <SettingsCardContent className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Label className={settingsUI.label}>{t('settings.ai.masking.terms')}</Label>
                <p className={cn(settingsUI.description, settingsUI.labelDescriptionGap)}>
                  {t('settings.ai.masking.termsDesc')}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {t('settings.ai.masking.termsCount', { used: termEntries.length, max: MAX_TERMS })}
              </span>
            </div>

            <div className="flex gap-2">
              <Input
                value={termDraft}
                onChange={(event) => setTermDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    addTerm()
                  }
                }}
                placeholder={t('settings.ai.masking.termsPlaceholder')}
                disabled={saving}
                className="bg-muted/50 border-0 shadow-none focus-visible:ring-0 focus-visible:outline-none"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={addTerm}
                disabled={saving || !termDraft.trim()}
              >
                {t('settings.ai.masking.add')}
              </Button>
            </div>

            {termEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {termEntries.map((entry) => {
                  const issue = termIssue(entry.value)
                  const owned = layerTermKey(entry.value) !== undefined
                  return (
                    <span
                      key={canonicalTermValue(entry.value)}
                      className="inline-flex items-center gap-1 rounded-full bg-muted/60 py-0.5 pl-2.5 pr-1 text-[12px]"
                    >
                      <button
                        type="button"
                        onClick={() => setTerm(entry, !entry.enabled)}
                        disabled={saving}
                        title={entry.enabled ? t('settings.ai.masking.valueOn') : t('settings.ai.masking.valueOff')}
                        className={cn(
                          'max-w-[16rem] truncate text-left',
                          !entry.enabled && 'text-muted-foreground line-through',
                        )}
                      >
                        {entry.value}
                      </button>
                      {issue && (
                        <span className="shrink-0 text-[10px] text-amber-600">{t(issue.key, issue.values)}</span>
                      )}
                      {owned && (
                        <button
                          type="button"
                          onClick={() => removeTerm(entry)}
                          disabled={saving}
                          className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-50"
                          title={t('settings.ai.masking.termsRemove')}
                          aria-label={t('settings.ai.masking.termsRemove')}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  )
                })}
              </div>
            )}
          </SettingsCardContent>

          <SettingsCardContent className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <Label className={settingsUI.label}>{t('settings.ai.masking.advanced')}</Label>
              <p className={cn(settingsUI.description, settingsUI.labelDescriptionGap)}>
                {t('settings.ai.masking.advancedDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdvancedOpen((open) => !open)}
              aria-expanded={advancedOpen}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            >
              {advancedOpen ? t('settings.ai.masking.typesCollapse') : t('settings.ai.masking.typesAdjust')}
              <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', advancedOpen && 'rotate-180')} />
            </button>
          </SettingsCardContent>

          {advancedOpen && (
            <SettingsInputRow
              label={t('settings.ai.masking.pdfWidth')}
              description={t('settings.ai.masking.pdfWidthDesc')}
              value={widthDraft}
              onChange={setWidthDraft}
              onBlur={() => {
                const parsed = Number(widthDraft)
                if (!Number.isFinite(parsed)) {
                  setWidthDraft(String(pdfPageWidth))
                  return
                }
                const clamped = Math.min(2400, Math.max(600, Math.round(parsed)))
                setWidthDraft(String(clamped))
                if (clamped !== pdfPageWidth) void save({ pdfPageWidth: clamped })
              }}
              placeholder="1240"
              disabled={saving}
            />
          )}
        </>
      )}
    </SettingsCard>
  )
}

/** Workspace default: fetches the setting and writes it back through the workspace RPC. */
export function MaskingSection({ workspaceId }: Props) {
  const { t } = useTranslation()
  const [settings, setSettings] = React.useState<MaskingSettingsInput | undefined>(undefined)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!workspaceId) return
    let alive = true
    void window.electronAPI.getWorkspaceSettings(workspaceId).then((value) => {
      if (!alive) return
      setSettings(value?.masking ?? {})
    })
    return () => {
      alive = false
    }
  }, [workspaceId])

  const save = async (patch: MaskingSettingsInput) => {
    if (!workspaceId) return
    const next = { ...(settings ?? {}), ...patch }
    setSettings(next)
    setSaving(true)
    try {
      // The handler normalizes and reports; a value it refuses comes back as an issue rather
      // than being stored.
      await window.electronAPI.updateWorkspaceSetting(workspaceId, 'masking', next)
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsSection title={t('settings.ai.privacy')} description={t('settings.ai.privacyDesc')}>
      <MaskingFields
        settings={settings}
        saving={saving}
        scope="workspace"
        onChange={(patch) => void save(patch)}
      />
    </SettingsSection>
  )
}
