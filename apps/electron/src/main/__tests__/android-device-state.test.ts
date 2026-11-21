import { describe, expect, it } from 'bun:test'
import { deviceListSignature } from '../android-device-state'

describe('deviceListSignature', () => {
  it('is order-independent', () => {
    const a = deviceListSignature([
      { serial: 'A', state: 'device' },
      { serial: 'B', state: 'device' },
    ])
    const b = deviceListSignature([
      { serial: 'B', state: 'device' },
      { serial: 'A', state: 'device' },
    ])
    expect(a).toBe(b)
  })

  it('changes when a phone is added, removed, or changes state', () => {
    const base = deviceListSignature([{ serial: 'A', state: 'device' }])
    expect(deviceListSignature([])).not.toBe(base)
    expect(deviceListSignature([
      { serial: 'A', state: 'device' },
      { serial: 'B', state: 'device' },
    ])).not.toBe(base)
    expect(deviceListSignature([{ serial: 'A', state: 'unauthorized' }])).not.toBe(base)
  })
})
