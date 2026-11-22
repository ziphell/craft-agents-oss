/**
 * What a phone's helper can do — decided by what it advertises, not by a version number.
 *
 * The rule exists because of a measured failure: the host required an equal `protocol_version`,
 * so a helper one bump behind lost *every* capability at once, including the input method that had
 * nothing to do with the change (用户报告). These cases are the ones that decide whether text
 * reaches the phone, so they are pinned here rather than trusted to a comparison that reads
 * plausible.
 */
import { describe, expect, test } from 'bun:test'
import { helperFeatures } from '../android-helper'

describe('helper feature negotiation', () => {
  test('a helper that lists features is taken at its word', () => {
    const features = helperFeatures({
      success: true,
      authenticated: true,
      features: ['snapshot', 'gestures', 'type', 'clipboard', 'ime'],
    })
    expect([...features].sort()).toEqual(['clipboard', 'gestures', 'ime', 'snapshot', 'type'])
  })

  test('a newer helper with more features does not have to match a number', () => {
    // The whole point: protocol 9 is not a reason to refuse anything.
    const features = helperFeatures({
      success: true,
      authenticated: true,
      protocol_version: 9,
      features: ['snapshot', 'type', 'ime', 'something-added-later'],
    })
    expect(features.has('type')).toBe(true)
    expect(features.has('ime')).toBe(true)
    // An unknown name is ignored rather than trusted: this build cannot ask for what it cannot name.
    expect([...features]).not.toContain('something-added-later')
  })

  test('a helper that predates the list gets what its protocol shipped', () => {
    // Protocol 2 is token authentication: tree, gestures, field writes, clipboard — no input method.
    const features = helperFeatures({ success: true, authenticated: true, protocol_version: 2 })
    expect(features.has('type')).toBe(true)
    expect(features.has('clipboard')).toBe(true)
    expect(features.has('ime')).toBe(false)
  })

  test('a helper too old for token authentication has nothing to offer', () => {
    const features = helperFeatures({ success: true, protocol_version: 1 })
    expect(features.size).toBe(0)
  })

  test('a helper that lists features but omits typing cannot type', () => {
    // Declared, not inferred: an empty or partial list is an answer, and it is a "no".
    const features = helperFeatures({ success: true, authenticated: true, features: ['snapshot'] })
    expect(features.has('type')).toBe(false)
  })
})
