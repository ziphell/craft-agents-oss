/**
 * The NLE's export task list.
 *
 * Renders run on the host that owns the encoder, not in this window, so the rows here are read
 * from its job table (`timeline:exportJobs`) while anything is alive — or while the panel is open.
 * A task starts as a local row the moment Export is clicked, then binds to the host's job by its
 * output path; cancelling asks the host to abort, and queued rows settle as soon as they abort.
 *
 * A browser export (Web UI only) has no host job at all: its row is local from start to finish,
 * with progress fed by the tab's own renderer and cancel wired to its AbortController.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, ListTodo, Loader2, X, XCircle } from 'lucide-react'
import type { ExportLoudness, TimelineExportJob, TimelineExportStatus } from '@craft-agent/shared/timeline/export-host'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export interface ExportTask {
  key: string
  jobId?: string
  /** A task rendered by this tab (Web UI browser export), with no host job behind it. */
  local?: boolean
  name: string
  outPath: string
  container: 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp'
  audioOnly: boolean
  status: TimelineExportStatus
  progress?: number
  message?: string
  startedAt: number
  completedAt?: number
  duration?: number
  /** Present when the export was given a loudness target: what the sound came out as. */
  loudness?: ExportLoudness
}

export interface ExportTaskInput {
  outPath: string
  name: string
  container: ExportTask['container']
  audioOnly: boolean
}

export interface LocalExportTaskInput {
  name: string
  container: ExportTask['container']
  audioOnly: boolean
  onCancel?: () => void
}

export interface LocalExportTaskHandle {
  key: string
  progress: (ratio: number) => void
  finish: (result: ExportTaskResult) => void
}

export interface ExportTaskResult {
  ok: boolean
  cancelled?: boolean
  message?: string
  loudness?: ExportLoudness
}

export interface UseExportTasksResult {
  tasks: ExportTask[]
  activeCount: number
  runningTask?: ExportTask
  begin: (input: ExportTaskInput) => void
  beginLocal: (input: LocalExportTaskInput) => LocalExportTaskHandle
  settle: (outPath: string, result: ExportTaskResult) => void
  cancel: (task: ExportTask) => Promise<void>
  clearFinished: () => void
  open: boolean
  setOpen: React.Dispatch<React.SetStateAction<boolean>>
}

const isActiveStatus = (status: TimelineExportStatus): boolean =>
  status === 'queued' || status === 'running'

function mergeJobs(
  previous: ExportTask[],
  jobs: TimelineExportJob[],
  dismissed: Set<string>,
): ExportTask[] {
  const byKey = new Map(previous.map((task) => [task.key, task]))
  const seen = new Set<string>()
  for (const job of jobs) {
    if (dismissed.has(job.outPath)) continue
    seen.add(job.outPath)
    const existing = byKey.get(job.outPath)
    byKey.set(job.outPath, {
      key: job.outPath,
      jobId: job.id,
      name: job.name || existing?.name || job.outPath,
      outPath: job.outPath,
      container: job.container,
      audioOnly: job.audioOnly,
      status: job.status,
      ...(job.progress !== undefined ? { progress: job.progress } : {}),
      ...(job.message ? { message: job.message } : {}),
      startedAt: job.startedAt,
      ...(job.completedAt !== undefined ? { completedAt: job.completedAt } : {}),
      ...(job.duration !== undefined ? { duration: job.duration } : {}),
      ...(job.loudness ? { loudness: job.loudness } : {}),
    })
  }
  // Rows that came from the host and are no longer there were pruned or dismissed; local-only
  // rows (a request rejected before a job existed) stay until cleared.
  for (const [key, task] of byKey) {
    if (task.jobId && !seen.has(key)) byKey.delete(key)
  }
  return [...byKey.values()].sort((left, right) => right.startedAt - left.startedAt)
}

export function useExportTasks(): UseExportTasksResult {
  const [tasks, setTasks] = React.useState<ExportTask[]>([])
  const [open, setOpen] = React.useState(false)
  const dismissedRef = React.useRef<Set<string>>(new Set())
  const mountedRef = React.useRef(true)
  const requestRef = React.useRef(0)
  const localSeqRef = React.useRef(0)
  const localCancelsRef = React.useRef<Map<string, () => void>>(new Map())

  React.useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const refresh = React.useCallback(async () => {
    const listJobs = window.electronAPI?.listEditExportJobs
    if (typeof listJobs !== 'function') return
    const ticket = ++requestRef.current
    try {
      const answer = await listJobs()
      if (!mountedRef.current || ticket !== requestRef.current) return
      const jobs = answer?.jobs ?? []
      setTasks((previous) => mergeJobs(previous, jobs, dismissedRef.current))
    } catch {
      /* the host may be restarting; keep the rows already on screen */
    }
  }, [])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const activeCount = tasks.filter((task) => isActiveStatus(task.status)).length
  const runningTask =
    tasks.find((task) => task.status === 'running') ??
    tasks.find((task) => task.status === 'queued')

  React.useEffect(() => {
    if (activeCount === 0 && !open) return
    const timer = window.setInterval(() => {
      void refresh()
    }, 450)
    return () => window.clearInterval(timer)
  }, [activeCount, open, refresh])

  const begin = React.useCallback(
    (input: ExportTaskInput) => {
      const task: ExportTask = {
        key: input.outPath,
        name: input.name,
        outPath: input.outPath,
        container: input.container,
        audioOnly: input.audioOnly,
        status: 'queued',
        progress: 0,
        startedAt: Date.now(),
      }
      setTasks((previous) => [task, ...previous.filter((item) => item.key !== task.key)])
      setOpen(true)
      // Bind the host row (and its cancel button) without waiting for the slow poll tick.
      window.setTimeout(() => {
        void refresh()
      }, 200)
    },
    [refresh],
  )

  const settleKey = React.useCallback((key: string, result: ExportTaskResult) => {
    // A poll started before the render answered must not put the row back to "running".
    requestRef.current += 1
    localCancelsRef.current.delete(key)
    setTasks((previous) =>
      previous.map((task) => {
        if (task.key !== key) return task
        if (result.ok) {
          return {
            ...task,
            status: 'completed',
            progress: 1,
            message: undefined,
            completedAt: Date.now(),
            ...(result.loudness ? { loudness: result.loudness } : {}),
          }
        }
        if (result.cancelled) {
          return { ...task, status: 'cancelled', message: undefined, completedAt: Date.now() }
        }
        return { ...task, status: 'failed', message: result.message, completedAt: Date.now() }
      }),
    )
  }, [])

  const settle = React.useCallback(
    (outPath: string, result: ExportTaskResult) => {
      settleKey(outPath, result)
      window.setTimeout(() => {
        void refresh()
      }, 100)
    },
    [refresh, settleKey],
  )

  const beginLocal = React.useCallback(
    (input: LocalExportTaskInput): LocalExportTaskHandle => {
      localSeqRef.current += 1
      const key = `local:${Date.now().toString(36)}-${localSeqRef.current}`
      const task: ExportTask = {
        key,
        local: true,
        name: input.name,
        outPath: input.name,
        container: input.container,
        audioOnly: input.audioOnly,
        status: 'queued',
        progress: 0,
        startedAt: Date.now(),
      }
      setTasks((previous) => [task, ...previous.filter((item) => item.key !== key)])
      setOpen(true)
      if (input.onCancel) localCancelsRef.current.set(key, input.onCancel)
      return {
        key,
        progress: (ratio) => {
          const value = Math.max(0, Math.min(1, ratio))
          setTasks((previous) =>
            previous.map((item) =>
              item.key === key && isActiveStatus(item.status)
                ? { ...item, status: 'running', progress: value }
                : item,
            ),
          )
        },
        finish: (result) => settleKey(key, result),
      }
    },
    [settleKey],
  )

  const cancel = React.useCallback(
    async (task: ExportTask) => {
      if (task.local) {
        localCancelsRef.current.get(task.key)?.()
        return
      }
      if (!task.jobId) return
      const cancelJob = window.electronAPI?.cancelEditExportJob
      if (typeof cancelJob !== 'function') return
      try {
        const answer = await cancelJob(task.jobId)
        if (answer?.ok) {
          requestRef.current += 1
          setTasks((previous) =>
            previous.map((item) =>
              item.jobId === task.jobId
                ? { ...item, status: 'cancelled', message: undefined, completedAt: Date.now() }
                : item,
            ),
          )
        }
      } catch {
        /* the next poll will say whether it stopped */
      }
      window.setTimeout(() => {
        void refresh()
      }, 150)
    },
    [refresh],
  )

  const clearFinished = React.useCallback(() => {
    setTasks((previous) => {
      const active = previous.filter((task) => isActiveStatus(task.status))
      for (const task of previous) {
        if (!isActiveStatus(task.status)) dismissedRef.current.add(task.key)
      }
      return active
    })
  }, [])

  React.useEffect(() => {
    if (open && tasks.length === 0) setOpen(false)
  }, [open, tasks.length])

  return { tasks, activeCount, runningTask, begin, beginLocal, settle, cancel, clearFinished, open, setOpen }
}

const formatOf = (task: ExportTask): string =>
  task.audioOnly ? (task.container === 'mp3' ? 'MP3' : 'M4A') : task.container.toUpperCase()

function TaskStatusIcon({ status }: { status: TimelineExportStatus }) {
  if (status === 'queued') {
    return <span className="h-2.5 w-2.5 rounded-full border border-muted-foreground/50" />
  }
  if (status === 'running') return <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
  if (status === 'completed') return <CheckCircle2 className="h-3.5 w-3.5 text-green-600 dark:text-green-500" />
  if (status === 'failed') return <XCircle className="h-3.5 w-3.5 text-destructive" />
  return <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
}

function TaskRow({ task, onCancel }: { task: ExportTask; onCancel: (task: ExportTask) => void }) {
  const { t } = useTranslation()
  const active = isActiveStatus(task.status)
  const percent = Math.round(Math.max(0, Math.min(1, task.progress ?? 0)) * 100)
  const statusText =
    task.status === 'queued'
      ? t('edit.exportTaskStatusQueued')
      : task.status === 'running'
        ? `${t('edit.exportTaskStatusRunning')} ${percent}%`
        : task.status === 'completed'
          ? t('edit.exportTaskStatusCompleted')
          : task.status === 'failed'
            ? t('edit.exportTaskStatusFailed')
            : t('edit.exportTaskStatusCancelled')

  return (
    <li className="rounded-md px-2 py-1.5 hover:bg-foreground/[0.03]">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          <TaskStatusIcon status={task.status} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[12px] font-medium text-foreground" title={task.outPath}>
              {task.name}
            </span>
            <span className="shrink-0 rounded bg-foreground/[0.06] px-1 py-px text-[10px] font-medium text-muted-foreground">
              {formatOf(task)}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">{statusText}</div>
          {task.loudness ? (
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {t('edit.exportTaskLoudness', {
                target: task.loudness.target,
                actual:
                  task.loudness.integratedLufs === null
                    ? '—'
                    : task.loudness.integratedLufs.toFixed(1),
              })}
            </div>
          ) : null}
          {active ? (
            <div className="mt-1 h-1 w-full overflow-hidden rounded bg-foreground/10">
              <div
                className="h-full bg-foreground/60 transition-[width] duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
          ) : null}
          {task.status === 'failed' && task.message ? (
            <p className="mt-1 break-words text-[11px] leading-snug text-destructive">{task.message}</p>
          ) : null}
        </div>
        {active && (task.jobId || task.local) ? (
          <button
            type="button"
            onClick={() => onCancel(task)}
            title={t('edit.exportTaskCancel')}
            aria-label={t('edit.exportTaskCancel')}
            className="grid h-5 w-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    </li>
  )
}

export function ExportTasksButton({
  tasks,
  activeCount,
  runningTask,
  open,
  onOpenChange,
  onCancel,
  onClearFinished,
  compact,
}: {
  tasks: ExportTask[]
  activeCount: number
  runningTask?: ExportTask
  open: boolean
  onOpenChange: React.Dispatch<React.SetStateAction<boolean>>
  onCancel: (task: ExportTask) => void
  onClearFinished: () => void
  compact?: boolean
}) {
  const { t } = useTranslation()
  if (tasks.length === 0) return null
  const finishedCount = tasks.length - activeCount
  const percent =
    runningTask && runningTask.progress !== undefined
      ? Math.round(Math.max(0, Math.min(1, runningTask.progress)) * 100)
      : runningTask
        ? 0
        : null
  const badge =
    activeCount > 0
      ? runningTask && percent !== null
        ? `${activeCount > 1 ? `${activeCount} · ` : ''}${percent}%`
        : String(activeCount)
      : null

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={t('edit.exportTasks')}
          aria-label={t('edit.exportTasks')}
          className={`flex h-7 shrink-0 items-center rounded-md border border-border/60 text-muted-foreground hover:bg-foreground/[0.05] ${
            compact ? 'w-7 justify-center' : 'gap-1.5 px-2 text-[12px]'
          }`}
        >
          {activeCount > 0 ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ListTodo className="h-3.5 w-3.5" />
          )}
          {!compact ? <span>{t('edit.exportTasks')}</span> : null}
          {badge ? (
            <span className="rounded bg-foreground/[0.08] px-1 text-[10.5px] font-medium tabular-nums text-foreground">
              {badge}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-1.5">
        <div className="flex items-center justify-between px-1.5 py-1">
          <span className="text-[12px] font-medium">{t('edit.exportTasks')}</span>
          {finishedCount > 0 ? (
            <button
              type="button"
              onClick={onClearFinished}
              className="text-[11px] text-muted-foreground hover:text-foreground"
            >
              {t('edit.exportTaskClearFinished')}
            </button>
          ) : null}
        </div>
        <ul className="max-h-[320px] space-y-0.5 overflow-y-auto">
          {tasks.map((task) => (
            <TaskRow key={task.key} task={task} onCancel={onCancel} />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
