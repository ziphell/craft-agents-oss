/**
 * The masking switches a person can actually reach.
 *
 * Two toggles, both workspace defaults (a session can still override them):
 *
 * - **Mask before sending** — the master switch. Off by default, and off means no detection,
 *   no model, no cost.
 * - **Mask tool descriptions** — the one grey area worth exposing. A description is prose that
 *   leaves the machine, so masking it is the safer default; but it is also what teaches the
 *   model how to use a tool, and a term list holding a common word can turn it into
 *   placeholders. The tool's name and schema are never touched, so the call still works.
 *
 * The term list and custom patterns are not here yet — they are a list editor, not a switch,
 * and they need the same "invalid entry" reporting the normalizer already produces.
 */

import * as React from 'react'
import { toast } from 'sonner'
import { SettingsCard } from './SettingsCard'
import { SettingsSection } from './SettingsSection'
import { SettingsToggle } from './SettingsToggle'
import type { MaskingSettingsInput } from '@craft-agent/shared/masking'

interface Props {
  /** Absent while the shell is still resolving a workspace; both toggles stay disabled. */
  workspaceId?: string
}

export function MaskingSection({ workspaceId }: Props) {
  const [settings, setSettings] = React.useState<MaskingSettingsInput | undefined>(undefined)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!workspaceId) return
    let alive = true
    void window.electronAPI.getWorkspaceSettings(workspaceId).then((value) => {
      if (alive) setSettings(value?.masking ?? {})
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
      // The handler normalizes and reports; a rejected pattern comes back as an issue rather
      // than being stored, so this is also the validation path for the list editor to come.
      await window.electronAPI.updateWorkspaceSetting(workspaceId, 'masking', next)
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const enabled = settings?.enabled === true

  return (
    <SettingsSection
      title="Masking"
      description="Replace names, numbers and addresses with placeholders before anything leaves this machine. Off by default; when it is on, the model never reads the real value."
    >
      <SettingsCard>
        <SettingsToggle
          inCard
          label="Mask before sending"
          description={
            enabled
              ? 'On for new conversations in this workspace. A conversation can turn it off on its own.'
              : 'Off. Requests are sent exactly as typed.'
          }
          checked={enabled}
          disabled={saving || settings === undefined}
          onCheckedChange={(checked) => void save({ enabled: checked })}
        />

        <SettingsToggle
          inCard
          label="Also mask tool descriptions"
          description="A tool's name and parameters are never masked, so calls keep working; only the prose description is replaced. Turn this off if a tool becomes hard to use."
          checked={settings?.maskToolDescriptions !== false}
          disabled={saving || !enabled}
          onCheckedChange={(checked) => void save({ maskToolDescriptions: checked })}
        />
      </SettingsCard>
    </SettingsSection>
  )
}
