/**
 * What the request trace is costing, and a way to clear it.
 *
 * The trace itself is not configured here — it is always on, because the only reason to want
 * it is the moment something looks wrong, and a switch you have to remember cannot help then.
 * What a person does need is the two things a growing folder implies: how big it is, and how to
 * make it stop. Deleting is by **whole days**; that is the only unit that cannot leave a
 * half-reconstructable entry behind.
 */

import * as React from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SettingsCard } from './SettingsCard'
import { SettingsRow } from './SettingsRow'
import { SettingsSection } from './SettingsSection'

interface Usage {
  entries: number
  days: number
  bytes: number
}

/** A size a person can weigh at a glance. */
const formatBytes = (bytes: number): string => {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function TraceSection({ sessionId }: { sessionId?: string }) {
  const [usage, setUsage] = React.useState<Usage | undefined>(undefined)
  const [busy, setBusy] = React.useState(false)
  const [problem, setProblem] = React.useState<string | undefined>(undefined)

  const refresh = React.useCallback(async () => {
    if (!sessionId) return
    try {
      const result = await window.electronAPI.traceUsage(sessionId)
      if (!result.ok || !result.usage) {
        setProblem(result.message ?? 'Could not read the trace')
        return
      }
      setProblem(undefined)
      setUsage(result.usage)
    } catch (error) {
      setProblem((error as Error).message)
    }
  }, [sessionId])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const clear = async () => {
    if (!sessionId) return
    setBusy(true)
    try {
      // `keepDays: 0` removes everything; the answer carries the usage afterwards, so the
      // panel never has to guess what the deletion did.
      const result = await window.electronAPI.tracePrune({ sessionId, keepDays: 0 })
      if (!result.ok) {
        toast.error(result.message ?? 'Could not clear the trace')
        return
      }
      setUsage(result.usage)
      toast.success(`Cleared ${result.deletedDays?.length ?? 0} day(s) of request trace`)
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsSection
      title="Request trace"
      description="Every request the model receives, and every answer, kept beside the conversation. It is always on: a couple of KB per turn, and the only way to see what was actually sent."
    >
      <SettingsCard>
        <SettingsRow
          label="This session"
          description={
            problem
              ? problem
              : usage
                ? `${usage.entries} exchange(s) over ${usage.days} day(s) · ${formatBytes(usage.bytes)}`
                : 'Measuring…'
          }
        >
          <Button variant="outline" size="sm" onClick={clear} disabled={busy || !usage || usage.entries === 0}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            {busy ? 'Clearing…' : 'Clear'}
          </Button>
        </SettingsRow>
      </SettingsCard>
    </SettingsSection>
  )
}
