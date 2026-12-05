/**
 * Task creation core — shared by the tasks:create RPC handler (fresh-create
 * path) and the create_task session tool. Creates the task on the board only:
 * task.yaml + orchestrator parent session + reserved TASK label + spec sources.
 * Never starts a run — running is tasks:run / TaskRunner.
 */
import { saveTaskSpec, type TaskSpec } from '@craft-agent/shared/tasks'
import { createLogger } from '@craft-agent/shared/utils'
import type { ISessionManager } from '../handlers/session-manager-interface'

const log = createLogger('tasks-create')

export interface TaskOrchestratorSetupResult {
  taskLabelId?: string
  warnings: string[]
}

export interface CreateTaskFromSpecResult {
  slug: string
  orchestratorSessionId: string
  taskLabelId?: string
  warnings: string[]
}

/**
 * Agent-created Tasks follow the same project inheritance rule as spawned
 * sessions: an explicit project wins; otherwise keep work in the invoking
 * session's project. An unbound invoking session leaves the Task unbound.
 */
export function resolveCreateTaskProjectId(
  requestedProjectId: string | undefined,
  currentProjectId: string | undefined,
): string | undefined {
  return requestedProjectId ?? currentProjectId
}

/**
 * Post-create setup shared by ALL orchestrator paths (attach / adopt / fresh):
 * apply the reserved "Task" label and enable the spec's sources on the
 * orchestrator session. Fail-soft — neither a label nor a sources problem may
 * fail task creation; problems surface as warnings instead.
 */
export async function finishTaskOrchestrator(
  sessionManager: ISessionManager,
  orchestratorSessionId: string,
  spec: TaskSpec,
): Promise<TaskOrchestratorSetupResult> {
  const warnings: string[] = []
  const applied = await sessionManager.applyTaskLabel(orchestratorSessionId).catch((err: unknown) => {
    log.warn('applyTaskLabel failed for orchestrator', { orchestratorSessionId, err })
    warnings.push('The reserved Task label could not be applied.')
    return undefined
  })
  if (spec.sources?.length) {
    await Promise.resolve(sessionManager.setSessionSources(orchestratorSessionId, spec.sources)).catch(
      (err: unknown) => {
        log.warn('setSessionSources failed for orchestrator', { orchestratorSessionId, err })
        warnings.push(`Sources could not be enabled on the orchestrator: ${spec.sources!.join(', ')}`)
      },
    )
  }
  return { taskLabelId: applied?.labelId, warnings }
}

/**
 * Fresh-create: persist task.yaml (unless the caller already saved it) and
 * create the orchestrator parent session bound to the slug. Creation only —
 * no child sessions, no run log, no TaskRunner.
 */
export async function createTaskFromSpec(
  sessionManager: ISessionManager,
  workspaceId: string,
  workspaceRoot: string,
  spec: TaskSpec,
  opts?: {
    save?: boolean
    /**
     * The conversation creating this task, recorded on the spec as `created_by`.
     *
     * Callers pass the invoking session when there is one. It is written **into the file** rather
     * than kept in memory because the reader (Craft Bot's workbench) is answering "which tasks did
     * I start" after a restart, and an in-memory link would answer nothing then.
     */
    createdBy?: string
  },
): Promise<CreateTaskFromSpecResult> {
  const stored: TaskSpec = opts?.createdBy && !spec.created_by
    ? { ...spec, created_by: opts.createdBy }
    : spec
  if (opts?.save !== false) saveTaskSpec(workspaceRoot, stored)

  const orchestrator = await sessionManager.createSession(workspaceId, {
    name: spec.title,
    projectId: spec.project,
    sessionStatus: 'todo',
    // Stable linkage: this session orchestrates task `spec.id` across all of its runs.
    taskSlug: spec.id,
    // Explicit cwd from the spec seeds the orchestrator; children inherit it at dispatch.
    // Omitted → the project's working directory, else the orchestrator's own session folder.
    ...(spec.cwd ? { workingDirectory: spec.cwd } : {}),
    ...(spec.defaults?.model ? { model: spec.defaults.model } : {}),
    ...(spec.defaults?.llmConnection ? { llmConnection: spec.defaults.llmConnection } : {}),
    // Persisted task autonomy also seeds the orchestrator session (children read it via the runner).
    ...(spec.defaults?.permissionMode ? { permissionMode: spec.defaults.permissionMode } : {}),
  })
  const setup = await finishTaskOrchestrator(sessionManager, orchestrator.id, spec)
  return { slug: spec.id, orchestratorSessionId: orchestrator.id, ...setup }
}
