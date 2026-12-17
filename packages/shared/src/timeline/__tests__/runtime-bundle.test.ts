import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

describe('timeline-runtime.js bundle', () => {
  test('is present and parses as a classic browser script', () => {
    const path = fileURLToPath(new URL('../runtime/timeline-runtime.js', import.meta.url))
    const code = readFileSync(path, 'utf8')
    expect(code.length).toBeGreaterThan(1000)
    expect(code).toContain('__timeline')
    // Reads the raw timeline markup from the `<script type="text/tlml">` block, not the DOM tree.
    expect(code).toContain('text/tlml')
    // Plays sound through hidden <audio> elements (and the clip tone chain when one is set).
    expect(code).toContain('playbackRate')
    // Normalize measures the decoded buffer; denoise gates with the measured curve, with live fallbacks.
    expect(code).toContain('decodeAudioData')
    expect(code).toContain('createScriptProcessor')
    expect(() => new Function(code)).not.toThrow()
  })
})
