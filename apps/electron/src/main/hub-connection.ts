/**
 * The app-level connections to saved hubs.
 *
 * One link per saved server. It exists for two independent reasons: it is how this machine makes
 * requests on its own behalf (workspace creation, directory browsing), and it is how a hub reaches
 * this machine as a device.
 *
 * Connecting is offering: every link advertises this machine's tools. The folder list only bounds
 * where those tools may work — an empty list means the per-hub working directory the device keeps
 * for calls without `cwd` — and whether the hub actually uses them is decided there. Which
 * direction a pairing is for is the invite's business (the token's scope).
 *
 * A link exists exactly while its server is in the saved list, and reconnects on its own.
 */

import {
  CLIENT_BROWSER_INVOKE,
  CLIENT_COMPUTER_INVOKE,
  CLIENT_DEVICE_EXEC,
  CLIENT_DEVICE_FS,
} from '@craft-agent/server-core/transport'
import type { ComputerPaneFns } from '@craft-agent/shared/agent'
import { isComputerUseAdvertised } from './computer-use-manager'
import type { RemoteConnection } from '@craft-agent/shared/config/client-config'
import type { TransportConnectionStatus } from '../shared/types'
import { WsRpcClient } from '../transport/client'
import { attachDeviceCapabilities } from './device-access'
import type { BrowserPaneManager } from './browser-pane-manager'
import { mainLog } from './logger'

/** This install's identity, as the hub sees it (the handshake's `clientInfo`). */
export interface HubClientIdentity {
  deviceId: string
  name: string
  platform: string
  /** App version, shown beside this device on the hub; never used to gate compatibility. */
  version?: string
  /** Base identity sends none; each device link replaces this with its connection's authorized folders. */
  allowedRoots: string[]
  hubRootBase?: string
}

export interface HubConnectionDeps {
  /** This install's identity, as advertised on the handshake (same as `__get-client-identity`). */
  identity: () => HubClientIdentity
  /** The browser this process runs, if one exists yet. */
  browserPaneManager: () => BrowserPaneManager | null
  /** This machine's desktop, offered to hubs only once a driver actually answered. */
  computerUseManager: () => { fnsForSession(sessionId: string): Promise<ComputerPaneFns> } | null
}

/** What one saved server is allowed to use on this machine. */
export interface LinkGrants {
  /** Commands and files — one switch, `deviceUseEnabled`. */
  files: boolean
  shell: boolean
  browser: boolean
  computer: boolean
}

interface Link {
  client: WsRpcClient
  url: string
  token: string
  allowedRoots: string[]
  grants: LinkGrants
  /**
   * What the handshake announced. Compared as well as the grants, because a driver that resolved
   * (or went away) changes the advertised surface without changing a saved setting.
   */
  capabilities: string[]
}

/** Same folders, in the same order — used to decide whether a saved edit needs a new handshake. */
function sameRoots(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((root, index) => root === b[index])
}

/**
 * The four grants, resolved from a saved connection.
 *
 * `deviceUseEnabled` covers commands **and** files; the browser and the desktop are their own
 * consent. The desktop additionally requires this build to have a driver that answered — the
 * capability is fail-closed.
 */
export function grantsOf(connection: RemoteConnection): LinkGrants {
  const files = connection.deviceUseEnabled !== false
  return {
    files,
    shell: files,
    // **Files and the shell are the prerequisite**: a browser on this machine is offered only on
    // top of them, so `browserEnabled` can narrow that surface and never create one by itself.
    browser: files && connection.browserEnabled !== false,
    computer: connection.computerEnabled === true && isComputerUseAdvertised(),
  }
}

function sameGrants(a: LinkGrants, b: LinkGrants): boolean {
  return a.files === b.files && a.shell === b.shell
    && a.browser === b.browser && a.computer === b.computer
}

/** The capabilities a link advertises, given its grants. */
export function capabilitiesFor(grants: LinkGrants): string[] {
  const out: string[] = []
  if (grants.shell) out.push(CLIENT_DEVICE_EXEC)
  if (grants.files) out.push(CLIENT_DEVICE_FS)
  if (grants.browser) out.push(CLIENT_BROWSER_INVOKE)
  if (grants.computer) out.push(CLIENT_COMPUTER_INVOKE)
  return out
}

/** Same capabilities, in the same order — the handshake advertises exactly this list. */
function sameCapabilities(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((capability, index) => capability === b[index])
}

/**
 * Whether a live link still describes its saved connection.
 *
 * Capabilities are fixed at handshake, so a grant change — or the desktop driver answering, or no
 * longer answering — needs a new one. The folders travel in the same handshake.
 */
function linkMatches(link: Link, connection: RemoteConnection): boolean {
  if (connection.url !== link.url || connection.token !== link.token) return false
  const grants = grantsOf(connection)
  return sameGrants(grants, link.grants)
    && sameCapabilities(capabilitiesFor(grants), link.capabilities)
    && sameRoots(connection.allowedRoots ?? [], link.allowedRoots)
}

/** One live link per saved connection id. */
const links = new Map<string, Link>()

/**
 * Make the app-level links match `connections` — one link per saved server.
 *
 * Idempotent per connection: an unchanged URL and token keep the socket they already have, so
 * editing an unrelated server never drops the others. A changed URL or token replaces that one
 * link, because the token is part of the handshake and cannot be swapped on a live socket.
 */
export function syncHubConnections(
  connections: readonly RemoteConnection[],
  connectionDeps: HubConnectionDeps,
): void {
  const wanted = new Map(
    connections
      .filter((connection) => connection.url.trim() && connection.token.trim())
      .map((connection) => [connection.id, connection]),
  )

  for (const [id, link] of links) {
    const next = wanted.get(id)
    if (next && linkMatches(link, next)) continue
    stopLink(link)
    links.delete(id)
  }

  for (const [id, connection] of wanted) {
    if (links.has(id)) continue

    // Capabilities are fixed at handshake. The person can turn this machine's use off without
    // dropping the connection: the link stays up (remote control, workspace browsing) but declares
    // no device tools, and the hub shows the device as not authorized. The folder list is still
    // kept — it says where the tools may work once authorization is back on.
    const allowedRoots = connection.allowedRoots ?? []
    const grants = grantsOf(connection)
    const capabilities = capabilitiesFor(grants)
    const identity = connectionDeps.identity()
    // Never this install's whole workspace list: only the folders saved on this connection.
    // `role` is declared, not inferred: this link is this machine lending itself, whether or not
    // the person has turned device use off.
    const clientInfo = { ...identity, allowedRoots, role: 'device' as const }
    const client = new WsRpcClient(connection.url, {
      token: connection.token,
      autoReconnect: true,
      mode: 'remote',
      // Fail-closed: a desktop is offered only when this build has a driver that answered. Listing
      // it without one advertises a door whose every command fails.
      clientCapabilities: capabilities,
      clientInfo,
      // The person typed this URL, so a hub with a self-signed certificate is accepted — the same
      // policy a window's hub connection uses.
      tlsRejectUnauthorized: false,
    })
    attachDeviceCapabilities(
      client,
      connectionDeps.browserPaneManager,
      connectionDeps.computerUseManager,
      connection.id,
      allowedRoots,
      grants,
    )
    client.connect()
    links.set(id, { client, url: connection.url, token: connection.token, allowedRoots, grants, capabilities })
    mainLog.info(
      `[hub] link opened to ${connection.url} (${connection.name}, ` +
        `shell=${grants.shell} browser=${grants.browser} computer=${grants.computer}, ` +
        `${allowedRoots.length} extra folders)`
    )
  }
}

/** Drop every app-level link (quit, or when the saved list is cleared). */
export function stopHubConnections(): void {
  for (const link of links.values()) stopLink(link)
  links.clear()
}

/**
 * The live link to one saved server, for requests this machine makes **on its own behalf**.
 *
 * Narrow on purpose: the only caller is workspace creation, which has to ask a server the person
 * picked in a dialog — not the server this window happens to be showing. `invoke` waits for the
 * link to be connected, so a freshly saved server answers as soon as its socket is up.
 */
export function getHubConnectionClient(connectionId: string): WsRpcClient | null {
  return links.get(connectionId)?.client ?? null
}

/**
 * Whether this machine is currently able to reach one saved server.
 *
 * `null` when no link exists (nothing saved under that id, or no token yet). The saved-server list
 * shows this so "saved" and "reachable right now" are not confused.
 */
export function getHubConnectionStatus(connectionId: string): TransportConnectionStatus | null {
  return links.get(connectionId)?.client.getConnectionState().status ?? null
}

function stopLink(link: Link): void {
  try {
    link.client.destroy()
  } catch (error) {
    mainLog.warn('[hub] failed to close the device connection:', error)
  }
}
