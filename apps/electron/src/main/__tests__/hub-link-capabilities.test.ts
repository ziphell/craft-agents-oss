/**
 * What a device link advertises to a hub, given its saved grants.
 *
 * The handshake's capability list is fixed when the link is built, so these are the values the hub
 * sees. The desktop needs both its own consent and a driver that answered; tests only pin the
 * consent half, which is deterministic without a machine.
 */

import { describe, expect, it } from 'bun:test'
import {
  CLIENT_BROWSER_INVOKE,
  CLIENT_COMPUTER_INVOKE,
  CLIENT_DEVICE_EXEC,
  CLIENT_DEVICE_FS,
} from '@craft-agent/server-core/transport'
import type { RemoteConnection } from '@craft-agent/shared/config/client-config'
import { capabilitiesFor, grantsOf } from '../hub-connection'

function connection(overrides: Partial<RemoteConnection> = {}): RemoteConnection {
  return {
    id: 'conn-1',
    name: 'Hub',
    url: 'ws://hub.local:1234',
    token: 'token',
    ...overrides,
  }
}

describe('hub link capabilities', () => {
  it('turns device use into commands and files', () => {
    expect(capabilitiesFor(grantsOf(connection({ browserEnabled: false })))).toEqual([
      CLIENT_DEVICE_EXEC,
      CLIENT_DEVICE_FS,
    ])
  })

  it('declares nothing device-side when device use is off', () => {
    expect(capabilitiesFor(grantsOf(connection({ deviceUseEnabled: false })))).toEqual([])
  })

  it('offers the browser only on top of device use', () => {
    expect(capabilitiesFor(grantsOf(connection({ browserEnabled: true }))))
      .toContain(CLIENT_BROWSER_INVOKE)
    expect(capabilitiesFor(grantsOf(connection({ deviceUseEnabled: false, browserEnabled: true }))))
      .not.toContain(CLIENT_BROWSER_INVOKE)
  })

  it('withholds the desktop when its own consent is absent', () => {
    expect(capabilitiesFor(grantsOf(connection({ computerEnabled: false }))))
      .not.toContain(CLIENT_COMPUTER_INVOKE)
  })
})
