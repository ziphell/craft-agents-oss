#!/usr/bin/env bun
/**
 * @craft-agent/server — standalone headless Craft Agent server.
 *
 * Usage:
 *   CRAFT_SERVER_TOKEN=<secret> bun run packages/server/src/index.ts
 *
 * Environment:
 *   CRAFT_SERVER_TOKEN         — required bearer token for client auth
 *   CRAFT_RPC_HOST             — bind address (default: 127.0.0.1)
 *   CRAFT_RPC_PORT             — bind port (default: 9100)
 *   CRAFT_RPC_TLS_CERT         — path to PEM certificate file (enables TLS/wss)
 *   CRAFT_RPC_TLS_KEY          — path to PEM private key file (required with cert)
 *   CRAFT_RPC_TLS_CA           — path to PEM CA chain file (optional)
 *   CRAFT_APP_ROOT             — app root path (default: cwd)
 *   CRAFT_RESOURCES_PATH       — resources path (default: cwd/resources)
 *   CRAFT_IS_PACKAGED          — 'true' for production (default: false)
 *   CRAFT_VERSION              — app version (default: 0.0.0-dev)
 *   CRAFT_DEBUG                — 'true' for debug logging
 *   CRAFT_WEBUI_DIR            — path to built web UI assets (no bundle → protocol routes only)
 *   CRAFT_WEBUI_PASSWORD       — Web UI login password (generated and printed when unset)
 *   CRAFT_WEBUI_SECURE_COOKIE  — optional true/false override for the session cookie Secure flag
 *   CRAFT_WEBUI_WS_URL         — optional browser-facing ws:// or wss:// URL returned by /api/config
 *   CRAFT_MESSAGING_WA_WORKER  — absolute path to worker.cjs (default: packages/messaging-whatsapp-worker/dist/worker.cjs)
 *   CRAFT_MESSAGING_NODE_BIN   — Node binary used to spawn the WhatsApp worker (default: node)
 */

import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { abandonExportDir, createExportDir, storeExport } from '@craft-agent/server-core/services/export-store'
import { installRenderHostTimelineHosts } from '@craft-agent/server-core/timeline'
import { version as packageVersion } from '../package.json'
import { enableDebug } from '@craft-agent/shared/utils/debug'
import { getBundledAssetsDir } from '@craft-agent/shared/utils'
import { preparePythonRuntimeEnv } from '@craft-agent/shared/utils/python-runtime'
import { ensureCraftPythonShim, ensurePythonFallbackShims, runtimeShimsDir } from '@craft-agent/shared/utils/runtime-shims'
import { configureEnvSnapshot, getProxyEnvVars } from '@craft-agent/shared/config/env-snapshot'
import { bootstrapServer, startHealthHttpServer, generateServerToken } from '@craft-agent/server-core/bootstrap'
import { validateSession, deriveWebuiSessionKey, createWebuiHandler, nodeHttpAdapter } from '@craft-agent/server-core/webui'
import type { WebuiHandler } from '@craft-agent/server-core/webui'
import { getCredentialManager } from '@craft-agent/shared/credentials'
import { configureOfficePrint, createCliPrint } from './office-print.ts'
import { createHubExporter } from './office-export.ts'
import { configureOfficePageCapture, configureOfficeWebShot } from './office-capture.ts'
import { configureXmindRender } from './xmind-capture.ts'
import { getWorkspaces } from '@craft-agent/shared/config'
import { CONFIG_DIR } from '@craft-agent/shared/config/paths'
import { createMessagingBootstrap, type MessagingBootstrapHandle } from '@craft-agent/messaging-gateway'

// --generate-token: print a crypto-random token and exit
if (process.argv.includes('--generate-token')) {
  console.log(generateServerToken())
  process.exit(0)
}
import type { WsRpcTlsOptions } from '@craft-agent/server-core/transport'
import { ServerTokenRegistry, bearerToken } from '@craft-agent/server-core/transport'
import { pushTyped } from '@craft-agent/server-core/transport'
import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import { registerCoreRpcHandlers, cleanupSessionFileWatchForClient, cleanupProjectFilesWatchForClient } from '@craft-agent/server-core/handlers/rpc'
import { SessionManager, setSessionPlatform, setSessionRuntimeHooks } from '@craft-agent/server-core/sessions'
import { initModelRefreshService, setFetcherPlatform } from '@craft-agent/server-core/model-fetchers'
import { setSearchPlatform, setImageProcessor } from '@craft-agent/server-core/services'
import type { HandlerDeps } from '@craft-agent/server-core/handlers'
import {
  checkDocument,
  clearRecords,
  hostRuntime,
  setOfficeDeliver,
  officeDeckCall,
  officePdfCall,
  officeWorkbookCall,
  recordDocument,
  setDocumentWrittenListener,
  setOfficeRuntime,
  stopWorkbookHost,
} from '@craft-agent/office-host'

process.env.CRAFT_IS_PACKAGED ??= 'false'

// Python script runtime: build the app-level venv from the bundled interpreter and expose it
// to Bash and the script tools before any session starts. The hub snapshot keeps the server's
// PATH (no login-shell/registry refresh here) and computes proxy env from settings.
{
  const inheritedPath = process.env.PATH ?? ''
  const pythonRuntime = preparePythonRuntimeEnv()
  // Explicit helper shim: `craft-python` points at the app venv.
  const shimsDir = runtimeShimsDir()
  const fallbackPythonDir = pythonRuntime.ready ? ensurePythonFallbackShims(pythonRuntime.python) : ''
  if (pythonRuntime.ready) ensureCraftPythonShim(pythonRuntime.python)
  configureEnvSnapshot({
    basePath: inheritedPath,
    overlayPathEntries: [shimsDir],
    fallbackPathEntries: pythonRuntime.ready ? [fallbackPythonDir, pythonRuntime.binDir] : [],
    proxy: getProxyEnvVars(),
  })
  if (!pythonRuntime.ready && (process.env.CRAFT_IS_PACKAGED === 'true' || process.env.CRAFT_IS_PACKAGED === '1')) {
    console.warn(`[server] Python runtime unavailable: ${pythonRuntime.error}`)
  }
}

// Prevent unhandled rejections from crashing the server.
// SDK subprocess abort can reject promises that propagate up unhandled;
// Bun (unlike Node) terminates the process on unhandled rejections by default.
process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason)
  console.error(`[server] Unhandled rejection (caught, not crashing): ${msg}`)
})

if (process.env.CRAFT_DEBUG === 'true' || process.env.CRAFT_DEBUG === '1') {
  enableDebug()
}

function parseOptionalBooleanEnv(name: string, value: string | undefined): boolean | undefined {
  if (value == null || value.trim() === '') return undefined

  const normalized = value.trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false

  console.error(`Invalid ${name}: expected one of true/false/1/0/yes/no/on/off.`)
  process.exit(1)
}

function parseOptionalWebSocketUrl(name: string, value: string | undefined): string | undefined {
  if (value == null || value.trim() === '') return undefined

  try {
    const url = new URL(value)
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
      throw new Error('must use ws:// or wss://')
    }
    return value
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`Invalid ${name}: ${message}`)
    process.exit(1)
  }
}

// In dev (monorepo), bundled assets root is the repo root (4 levels up from this file).
// In packaged mode, use CRAFT_BUNDLED_ASSETS_ROOT env or cwd.
const bundledAssetsRoot = process.env.CRAFT_BUNDLED_ASSETS_ROOT
  ?? join(import.meta.dir, '..', '..', '..', '..')

// TLS configuration — when cert + key paths are provided, server listens on wss://
let tls: WsRpcTlsOptions | undefined
const tlsCertPath = process.env.CRAFT_RPC_TLS_CERT
const tlsKeyPath = process.env.CRAFT_RPC_TLS_KEY
if (tlsCertPath || tlsKeyPath) {
  if (!tlsCertPath || !tlsKeyPath) {
    console.error('TLS requires both CRAFT_RPC_TLS_CERT and CRAFT_RPC_TLS_KEY.')
    process.exit(1)
  }
  tls = {
    cert: readFileSync(tlsCertPath),
    key: readFileSync(tlsKeyPath),
    ...(process.env.CRAFT_RPC_TLS_CA ? { ca: readFileSync(process.env.CRAFT_RPC_TLS_CA) } : {}),
  }
}

const serverToken = process.env.CRAFT_SERVER_TOKEN

// Web UI configuration
const webuiDir = process.env.CRAFT_WEBUI_DIR || undefined
// The Web UI is served whenever this process is a hub. Its password is optional: when unset,
// the server token is accepted as a browser login. Sessions are signed with a key derived from
// the token and this value — so changing either one ends browser sessions.
const webuiPassword = process.env.CRAFT_WEBUI_PASSWORD || ''
// One key for both the HTTP handler and the WebSocket upgrade; empty until a token is present,
// in which case bootstrap refuses to start anyway.
const webuiSessionKey = serverToken ? deriveWebuiSessionKey(serverToken, webuiPassword) : ''
const webuiSecureCookies = parseOptionalBooleanEnv('CRAFT_WEBUI_SECURE_COOKIE', process.env.CRAFT_WEBUI_SECURE_COOKIE)
const webuiWsUrl = parseOptionalWebSocketUrl('CRAFT_WEBUI_WS_URL', process.env.CRAFT_WEBUI_WS_URL)

// ---------------------------------------------------------------------------
// Create WebUI handler early so it can be embedded in the WsRpcServer.
// The handler is a pure function — it doesn't need the session manager yet
// because health checks are injected lazily via getHealthCheck().
// ---------------------------------------------------------------------------

let webuiHandler: WebuiHandler | null = null
let webuiNodeHandler: ReturnType<typeof nodeHttpAdapter> | undefined
/** Filled by bootstrapServer; read by the export endpoint's bearer check in the meantime. */
const tokens = new ServerTokenRegistry()

// Health check is injected lazily — the session manager isn't ready until
// after bootstrap completes, but the handler captures the closure.
let healthCheckFn: (() => { status: string }) | null = null

/**
 * The HTTP handler exists whenever this process is a hub: it serves the Web UI and the protocol
 * routes (export downloads). Without a bundle the page is absent but the routes still answer.
 */
if (serverToken) {
  const rpcPort = parseInt(process.env.CRAFT_RPC_PORT ?? '9100', 10)
  const rpcProtocol = tls ? 'wss' as const : 'ws' as const

  webuiHandler = createWebuiHandler({
    webuiDir,
    // Served same-origin so the web UI's editor sits behind the session cookie.
    drawioDir: getBundledAssetsDir('drawio') ?? undefined,
    // Same arrangement for the mind-map editor.
    xmindDir: getBundledAssetsDir('xmind') ?? undefined,
    // Same arrangement for the office editors: the hub is the only thing that can serve them an
    // origin, and same-origin is what puts them behind the session cookie.
    officeDir: getBundledAssetsDir('office') ?? undefined,
    password: webuiPassword,
    // The token this hub hands to other machines also logs a browser in, and is half of the
    // session signing key.
    serverToken,
    // Export downloads also accept a hub credential, for a native client that holds no cookie.
    // A device token is not one: it may answer capability calls and nothing else.
    authorizeBearer: (header) => {
      const token = bearerToken(header)
      const grant = token ? tokens.validate(token) : null
      return grant !== null && grant.scope !== 'device'
    },
    secureCookies: webuiSecureCookies,
    publicWsUrl: webuiWsUrl,
    wsProtocol: rpcProtocol,
    // WebUI is served on the same port as WS — wsPort matches the RPC port
    wsPort: rpcPort,
    getHealthCheck: () => healthCheckFn?.() ?? { status: 'starting' },
    logger: { info: console.log, warn: console.warn, error: console.error } as any,
  })

  webuiNodeHandler = nodeHttpAdapter(webuiHandler.fetch)
}

// Resolve WhatsApp worker paths up-front so the helper + Docker env stay in sync.
// The worker is a Node subprocess — Bun cannot run it directly — so we must
// pass an explicit `nodeBin` (Electron defaults nodeBin to process.execPath
// which is correct there but wrong under Bun).
const waWorkerEntry = process.env.CRAFT_MESSAGING_WA_WORKER
  ?? join(bundledAssetsRoot, 'packages', 'messaging-whatsapp-worker', 'dist', 'worker.cjs')
const waNodeBin = process.env.CRAFT_MESSAGING_NODE_BIN ?? 'node'

// Built inside createHandlerDeps (needs sessionManager), populated with the WS
// publisher after bootstrapServer resolves.
let messagingHandle: MessagingBootstrapHandle | null = null

const instance = await (async () => {
  try {
    /**
     * Where a produced document file goes on a hub: **to the person who asked for it**.
     *
     * The hub's disk is not theirs, and a path it printed would be meaningless. So the bytes are
     * published to the export scratch (`storeExport`, the same store a design export uses) and the
     * answer carries a `/api/exports/<id>` id; the frame turns that into a browser download. Several
     * files (page images) are zipped first — a browser blocks a burst of downloads, and one archive
     * is what someone exporting nine pages actually wants.
     */
    setOfficeDeliver(async (files) => {
      const dir = createExportDir()
      try {
        const published: Array<{ id: string; name: string; size: number; mime: string }> = []
        if (files.length === 1) {
          const file = files[0]!
          const path = join(dir, file.name)
          await writeFile(path, file.bytes)
          published.push(storeExport({ path, name: file.name, mime: file.mime }))
        } else {
          const { zipSync } = await import('fflate')
          const archive = zipSync(
            Object.fromEntries(files.map((file) => [file.name, file.bytes])),
            { level: 6 },
          )
          const name = `${files[0]!.name.replace(/-[^-]*$/, '')}.zip`
          const path = join(dir, name)
          await writeFile(path, archive)
          published.push(storeExport({ path, name, mime: 'application/zip' }))
        }
        return { downloads: published }
      } catch (error) {
        abandonExportDir(dir)
        throw error
      }
    })

    // Before any host is asked for anything: which binary runs the bundled GenOffice CLI here.
    // A hub runs it on Node (`hostRuntime`), the runtime its CommonJS bundle and jsdom target;
    // `CRAFT_OFFICE_RUNTIME` overrides that when a compiled single binary is the host.
    setOfficeRuntime(hostRuntime())

    /**
     * The renderer, when this image carries one.
     *
     * `genoffice convert … --to pdf` and `render` are the conversions the engine cannot do alone: it
     * spawns "the app" as `<GENOFFICE_APP_BIN> --headless-export …` and waits. On a hub that app is
     * `packages/render-host`'s launcher — a headless Chromium printing the document's own editor —
     * and only the image knows whether it was staged (`Dockerfile.server` copies it into
     * `resources/render-host/`).
     *
     * Set only when the file is there. Pointing the engine at a binary that *exists but cannot
     * print* is the one failure mode worth avoiding by construction: measured, a bare Electron in
     * that slot makes every conversion wait out the engine's 180-second timeout, where a missing
     * variable answers "app not found" at once and the tool says so in words.
     */
    const renderCli = join(
      process.env.CRAFT_RESOURCES_PATH ?? join(bundledAssetsRoot, 'resources'),
      'render-host',
      'craft-headless-export',
    )
    if (!process.env.GENOFFICE_APP_BIN && existsSync(renderCli)) {
      process.env.GENOFFICE_APP_BIN = renderCli
      // Named separately from `GENOFFICE_APP_BIN`: the engine's variable may point at a GenOffice
      // install, while this one means "the launcher that also draws diagrams" — the tool reaches it
      // for `drawio_tool`, which the engine never calls.
      process.env.CRAFT_RENDER_CLI = renderCli
      console.log(`  Printing host: ${renderCli}`)
    } else if (!process.env.GENOFFICE_APP_BIN) {
      console.log('  Printing host: none (no renderer staged; PDF export will be refused by name)')
    }

    /**
     * A cut's four host questions — probe, one frame, a source's sound, the finished film.
     *
     * The hub answers them with the same launcher it prints with, when the image staged one. Left
     * uninstalled, `timeline_tool` refuses each of them in words; the panel's export door says the
     * same. Nothing here touches the desktop, which installs its own answers in Electron's main.
     */
    const timelineHost = process.env.CRAFT_RENDER_CLI?.trim() || (existsSync(renderCli) ? renderCli : null)
    if (timelineHost) installRenderHostTimelineHosts({ command: timelineHost })
    else console.log('  Cut host: none (no renderer staged; timeline rendering will be refused by name)')
    /**
     * The launcher as one value, because three callers want the same answer.
     *
     * - the **engine** reads `GENOFFICE_APP_BIN` (set above) and spawns it itself;
     * - the editors' own **“Export as PDF”** asks by callback (`officePrint()`), so it is installed
     *   here with `configureOfficePrint`;
     * - the **UI's two export doors** — `office:exportPdf` and `office:exportPages`, the ones a
     *   button and a preview call — are answered below by a printer built from the same command,
     *   one process per export, exactly as the engine does it.
     *
     * `existsSync` is the test, not the variable, for the reason above: a binary that exists but
     * cannot print is the failure this arrangement exists to avoid, and a missing one answers
     * "no renderer" in words.
     */
    const printLauncher =
      process.env.GENOFFICE_APP_BIN && existsSync(process.env.GENOFFICE_APP_BIN)
        ? process.env.GENOFFICE_APP_BIN
        : null
    configureOfficePrint(printLauncher)
    // The same launcher, asked for a picture instead of a PDF: `docx_tool render` draws a page the
    // way a poster does, in the child that owns the browser.
    configureOfficePageCapture(printLauncher)
    // `html_tool shot`: the same launcher draws a page — its scripts run, after they paint.
    configureOfficeWebShot(printLauncher)
    // `xmind_tool render`: the same launcher photographs a workbook in the bundled mind-map editor.
    configureXmindRender(printLauncher)
    const hubExport = printLauncher ? createHubExporter(createCliPrint({ command: printLauncher })) : null

    return await bootstrapServer<SessionManager, HandlerDeps>({
      bundledAssetsRoot,
      serverVersion: process.env.CRAFT_VERSION ?? packageVersion,
      tls,
      // Session cookies are a Web UI credential, verified with the key derived from this hub's
      // token and Web UI password.
      webuiPassword,
      validateSessionCookie: async (cookieHeader) =>
        (await validateSession(cookieHeader, webuiSessionKey)) !== null,
      tokenRegistry: tokens,
      // Embed the WebUI HTTP handler on the WS server's port
      httpHandler: webuiNodeHandler,
      applyPlatformToSubsystems: (platform) => {
        setFetcherPlatform(platform)
        setSessionPlatform(platform)
        setSessionRuntimeHooks({
          updateBadgeCount: () => {},
          captureException: (error) => {
            const err = error instanceof Error ? error : new Error(String(error))
            platform.captureError?.(err)
          },
        })
        setSearchPlatform(platform)
        setImageProcessor(platform.imageProcessor)
      },
      initModelRefreshService: () => initModelRefreshService(async (slug: string) => {
        const manager = getCredentialManager()
        const [apiKey, oauth] = await Promise.all([
          manager.getLlmApiKey(slug).catch(() => null),
          manager.getLlmOAuth(slug).catch(() => null),
        ])
        return {
          apiKey: apiKey ?? undefined,
          oauthAccessToken: oauth?.accessToken,
          oauthRefreshToken: oauth?.refreshToken,
          oauthIdToken: oauth?.idToken,
        }
      }),
      createSessionManager: () => new SessionManager(),
      bindRpcServer: (sm, server) => sm.setRpcServer(server),
      createHandlerDeps: ({ sessionManager, platform, oauthFlowStore }) => {
        messagingHandle = createMessagingBootstrap({
          sessionManager,
          credentialManager: getCredentialManager(),
          getMessagingDir: (wsId: string) =>
            join(CONFIG_DIR, 'workspaces', wsId, 'messaging'),
          // Headless has no legacy messaging dir — workspaces start clean.
          whatsapp: {
            workerEntry: waWorkerEntry,
            nodeBin: waNodeBin,
            pairingMode: 'qr',
          },
        })
        return {
          sessionManager,
          platform,
          oauthFlowStore,
          messagingRegistry: messagingHandle.registry,

          // The document editors, hosted here as well as in the app.
          //
          // The bundle is served under `/office/` on this origin (`officeDir` above), and what the
          // editors ask of their host is the same in a browser as in a window: the deck's document
          // lives on this side, a workbook is parsed by a sidecar process, a pdf is written by the
          // engine. Those hosts are plain Node (`@craft-agent/office-host`), so a hub runs them —
          // the one thing it must decide is which binary runs the bundled CLI, which is what
          // `hostRuntime()` answers here.
          //
          // Printing: a hub *does* have it, when the image staged `resources/render-host` — a
          // headless Chromium the launcher drives, not one this process launches (see
          // `office-print.ts`). Both doors a UI uses are installed from that same launcher, so
          // "Export as PDF" and page images answer here as they do in the app.
          //
          // When the image carries no renderer, `hubExport` is null and both stay absent — which is
          // how the handler says "this host cannot print" in words instead of failing obscurely.
          ...(hubExport
            ? { officeExportPdf: hubExport.exportPdf, officeExportPages: hubExport.exportPages }
            : {}),
          officeDeck: (method, args) => officeDeckCall(method, args),
          officeWorkbook: (method, args) => officeWorkbookCall(method, args),
          officePdf: (method, args) => officePdfCall(method, args),
          officeDisk: {
            record: (path, bytes) => recordDocument(path, bytes),
            check: (path) => checkDocument(path),
          },
          // The hub has a data folder of its own too, so a restart of the server does not make the
          // first visitor pay a parse of every transcript (see `creations/cache-file.ts`).
          creationsIndex: {
            dir: (workspaceRootPath: string) =>
              join(CONFIG_DIR, 'creations-index', createHash('sha1').update(workspaceRootPath).digest('hex').slice(0, 12)),
          },
        }
      },
      // Same announcement as the app's: a save by the office hosts reaches every client, so a view
      // showing that file can say it is looking at an older copy.
      registerAllRpcHandlers: (server, deps, serverCtx) => {
        setDocumentWrittenListener((path) => pushTyped(server, RPC_CHANNELS.office.FILE_WRITTEN, { to: 'all' }, path))
        return registerCoreRpcHandlers(server, deps, serverCtx)
      },
      setSessionEventSink: (sessionManager, sink) => {
        if (!messagingHandle) {
          // createHandlerDeps always runs before setSessionEventSink, but be
          // defensive in case bootstrapServer's ordering ever changes.
          sessionManager.setEventSink(sink)
          return
        }
        sessionManager.setEventSink(messagingHandle.wrapSink(sink))
      },
      initializeSessionManager: async (sessionManager) => {
        await sessionManager.initialize()
      },
      cleanupSessionManager: async (sessionManager) => {
        try {
          await sessionManager.flushAllSessions()
        } finally {
          sessionManager.cleanup()
        }
      },
      cleanupClientResources: (clientId) => {
        cleanupSessionFileWatchForClient(clientId)
        cleanupProjectFilesWatchForClient(clientId)
      },
    })
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
})()

// ---------------------------------------------------------------------------
// Messaging post-bootstrap: bind the WS publisher and initialize local
// workspaces. Remote-owned workspaces are skipped because their messaging
// runs on the remote server.
// ---------------------------------------------------------------------------
// CRAFT_DISABLE_MESSAGING lets a dev/test server share a config dir with a live app
// without both processes fighting over the same Telegram/WhatsApp connections (409s).
const messagingDisabled = process.env.CRAFT_DISABLE_MESSAGING === 'true' || process.env.CRAFT_DISABLE_MESSAGING === '1'
if (messagingHandle !== null && !messagingDisabled) {
  const handle: MessagingBootstrapHandle = messagingHandle
  handle.setPublisher(instance.wsServer.push.bind(instance.wsServer))
  try {
    const localWorkspaceIds = getWorkspaces().map((ws) => ws.id)
    await handle.initializeWorkspaces(localWorkspaceIds)
  } catch (error) {
    console.error('[messaging] Workspace initialization failed:', error)
  }
} else if (messagingDisabled) {
  console.log('[messaging] Disabled via CRAFT_DISABLE_MESSAGING — skipping workspace messaging init')
}

// Wire up the lazy health check now that the session manager is ready
if (webuiHandler) {
  const { getHealthCheck } = await import('@craft-agent/server-core/handlers/rpc/server')
  const depsLike = { sessionManager: instance.sessionManager } as any
  healthCheckFn = () => getHealthCheck(depsLike)

  // Wire up OAuth callback deps so /api/oauth/callback works
  const { getSourceCredentialManager, loadWorkspaceSources } = await import('@craft-agent/shared/sources')
  const { getWorkspaceByNameOrId } = await import('@craft-agent/shared/config')
  const { pushTyped } = await import('@craft-agent/server-core/transport')
  const { RPC_CHANNELS } = await import('@craft-agent/shared/protocol')

  webuiHandler.setOAuthCallbackDeps({
    flowStore: instance.oauthFlowStore,
    credManager: getSourceCredentialManager(),
    sessionManager: instance.sessionManager,
    pushSourcesChanged: (workspaceId: string) => {
      const ws = getWorkspaceByNameOrId(workspaceId)
      const sources = ws ? loadWorkspaceSources(ws.rootPath) : []
      pushTyped(instance.wsServer, RPC_CHANNELS.sources.CHANGED, { to: 'workspace', workspaceId }, workspaceId, sources)
    },
  })
}

// Start HTTP health endpoint if CRAFT_HEALTH_PORT is set
const healthPort = parseInt(process.env.CRAFT_HEALTH_PORT ?? '0', 10)
const healthServer = await startHealthHttpServer({
  port: healthPort,
  deps: { sessionManager: instance.sessionManager },
  wsServer: instance.wsServer,
  platform: instance.platform,
})

const serverProto = instance.protocol === 'wss' ? 'https' : 'http'
const { setTimelinePreviewOriginResolver, previewHttpBaseFromUrl } = await import('@craft-agent/shared/timeline/preview-host')
const publicPreviewOrigin = webuiWsUrl ? previewHttpBaseFromUrl(webuiWsUrl) : null
setTimelinePreviewOriginResolver(() => publicPreviewOrigin ?? `${serverProto}://127.0.0.1:${instance.port}`)
console.log(`CRAFT_SERVER_URL=${instance.protocol}://${instance.host}:${instance.port}`)
console.log(`CRAFT_SERVER_TOKEN=${instance.token}`)
if (webuiDir && webuiHandler) {
  console.log(`CRAFT_WEBUI_URL=${serverProto}://0.0.0.0:${instance.port}`)
  // Printed only when this process has one that is not the server token: the two are separate
  // credentials, so logging one never leaks the other. Without a password the token is the login.
  if (!process.env.CRAFT_WEBUI_PASSWORD) {
    console.log(webuiPassword
      ? `CRAFT_WEBUI_PASSWORD=${webuiPassword}`
      : 'CRAFT_WEBUI_PASSWORD unset — sign in to the Web UI with CRAFT_SERVER_TOKEN')
  }
}

// A network bind without TLS sends the token in cleartext. That is a valid setup when the
// network is trusted (LAN, VPN, SSH tunnel, container network), so warn — the operator decides.
const isLocalBind = instance.host === '127.0.0.1' || instance.host === 'localhost' || instance.host === '::1'
if (!isLocalBind && instance.protocol === 'ws') {
  console.warn(
    '\n⚠️  WARNING: Server is listening on a network address without TLS.\n' +
    '   Authentication tokens will be sent in cleartext.\n' +
    '   Set CRAFT_RPC_TLS_CERT and CRAFT_RPC_TLS_KEY to enable wss://.\n'
  )
}

const shutdown = async () => {
  // The workbook sidecar is a child process; it must not outlive the hub that started it.
  try {
    stopWorkbookHost()
    clearRecords()
  } catch (error) {
    console.error('[office] cleanup failed:', error)
  }
  webuiHandler?.dispose()
  healthServer?.stop()
  if (messagingHandle) {
    try {
      await messagingHandle.dispose()
    } catch (error) {
      console.error('[messaging] dispose failed:', error)
    }
  }
  await instance.stop()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
