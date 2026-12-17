import type { RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'

import { registerAuthHandlers } from './auth'
import { registerBotHandlers } from './bot'
import { registerAutomationsHandlers } from './automations'
import { registerBrowserProfileHandlers } from './browser-profiles'
import { registerDecisionsHandlers } from './decisions'
import { registerFilesHandlers } from './files'
import { registerAsrHandlers } from './asr'
import { registerTtsHandlers } from './tts'
import { registerAudioHandlers } from './audio'
import { registerOmniHandlers } from './omni'
import { registerImgHandlers } from './img'
import { registerTraceHandlers } from './trace'
import { registerLabelsHandlers } from './labels'
import { registerLlmConnectionsHandlers } from './llm-connections'
import { registerOAuthHandlers } from './oauth'
import { registerResourcesHandlers } from './resources'
import { registerOnboardingHandlers } from './onboarding'
import { registerSessionsHandlers } from './sessions'
export { registerSessionsHandlers, cleanupSessionFileWatchForClient } from './sessions'
import { registerProjectFilesHandlers } from './project-files'
export { registerProjectFilesHandlers, cleanupProjectFilesWatchForClient } from './project-files'
import { registerServerHandlers } from './server'
import type { ServerHandlerContext } from '../../bootstrap/headless-start'
export type { ServerHandlerContext } from '../../bootstrap/headless-start'
export { getHealthCheck } from './server'
import { registerSettingsHandlers } from './settings'
import { registerProjectsHandlers } from './projects'
import { registerTimelineHandlers } from './timeline'
import { registerDrawioHandlers } from './drawio'
import { registerXmindHandlers } from './xmind'
import { registerOfficeHandlers } from './office'
import { registerTweaksHandlers } from './tweaks'
import { registerCreationsHandlers } from './creations'
import { registerSkillsHandlers } from './skills'
import { registerSourcesHandlers } from './sources'
import { registerStatusesHandlers } from './statuses'
import { registerSystemCoreHandlers } from './system'
import { registerTasksHandlers } from './tasks'
import { registerTransferHandlers } from './transfer'
import { registerWorkspaceCoreHandlers } from './workspace'
import { registerMessagingHandlers } from './messaging'

export function registerCoreRpcHandlers(
  server: RpcServer,
  deps: HandlerDeps,
  serverCtx?: ServerHandlerContext,
): void {
  registerAuthHandlers(server, deps)
  registerBotHandlers(server, deps)
  registerAutomationsHandlers(server, deps)
  registerBrowserProfileHandlers(server, deps)
  registerDecisionsHandlers(server, deps)
  registerFilesHandlers(server, deps)
  registerAsrHandlers(server, deps)
  registerTtsHandlers(server, deps)
  registerAudioHandlers(server, deps)
  registerOmniHandlers(server, deps)
  registerImgHandlers(server, deps)
  registerTraceHandlers(server, deps)
  registerLabelsHandlers(server, deps)
  registerLlmConnectionsHandlers(server, deps)
  registerOAuthHandlers(server, deps)
  registerOnboardingHandlers(server, deps)
  registerResourcesHandlers(server, deps)
  registerSessionsHandlers(server, deps)
  registerProjectFilesHandlers(server, deps)
  if (serverCtx) registerServerHandlers(server, deps, serverCtx)
  registerSettingsHandlers(server, deps, serverCtx)
  registerProjectsHandlers(server, deps)
  registerTimelineHandlers(server, deps)
  registerDrawioHandlers(server, deps)
  registerXmindHandlers(server, deps)
  registerOfficeHandlers(server, deps)
  registerTweaksHandlers(server, deps)
  registerCreationsHandlers(server, deps)
  registerSkillsHandlers(server, deps)
  registerSourcesHandlers(server, deps)
  registerStatusesHandlers(server, deps)
  registerSystemCoreHandlers(server, deps)
  registerTasksHandlers(server, deps)
  registerTransferHandlers(server)
  registerWorkspaceCoreHandlers(server, deps)
  registerMessagingHandlers(server, deps)
}
