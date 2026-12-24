import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const readRuntime = (file: string) =>
  readFileSync(fileURLToPath(new URL(`../runtime/${file}`, import.meta.url)), 'utf8')

/** Size budgets kept in CI so runtime bloat or an accidental Three import fails a test. */
// Raised for the shared sound envelope (crossfade, track mix, whole-cut fade) in the preview graph,
// overlay easing/loop/keyframe evaluation and the builtin motion component library (including the
// Three.js particle templates).
const RUNTIME_MAX_BYTES = 540_000
// 51 KB: the shared WebAudio preview graph + clock (decoded buffers, schedules ahead) and the
// element fallback kept for `file://` pages, where fetch cannot decode neighbouring media.
const RUNTIME_MAX_GZIP_BYTES = 130_000
const THREE_MAX_BYTES = 900_000
const THREE_MAX_GZIP_BYTES = 220_000

describe('timeline-runtime.js bundle', () => {
  test('is present, parses as a classic browser script and stays within its size budget', () => {
    const code = readRuntime('timeline-runtime.js')
    expect(code.length).toBeGreaterThan(1000)
    expect(code).toContain('__timeline')
    // Reads the raw timeline markup from the `<script type="text/tlml">` block, not the DOM tree.
    expect(code).toContain('text/tlml')
    // Sound is scheduled as decoded buffers against `AudioContext.currentTime` (with the clip tone
    // chain when one is set); only the `file://` fallback still uses hidden <audio> elements.
    expect(code).toContain('playbackRate')
    expect(code).toContain('createBufferSource')
    expect(code).toContain('createMediaElementSource')
    // Normalize measures the decoded buffer; denoise gates with the measured curve, with live fallbacks.
    expect(code).toContain('decodeAudioData')
    expect(code).toContain('createScriptProcessor')
    // Built-in motion components ride along so a bundle can reference `builtin/<id>` with no files.
    expect(code).toContain('builtin/title-rise')
    expect(code).toContain('builtin/glass-card-three')
    // CSP-friendly: no dynamic code evaluation anywhere in the runtime.
    expect(code).not.toContain('eval(')
    expect(code).not.toContain('new Function(')
    expect(() => new Function(code)).not.toThrow()

    const raw = Buffer.byteLength(code)
    const gz = gzipSync(Buffer.from(code)).length
    expect(raw).toBeLessThanOrEqual(RUNTIME_MAX_BYTES)
    expect(gz).toBeLessThanOrEqual(RUNTIME_MAX_GZIP_BYTES)
  })

  test('timeline-three.js loads on demand, stays within its size budget and is CSP-friendly', () => {
    const code = readRuntime('timeline-three.js')
    expect(code.length).toBeGreaterThan(100_000)
    expect(code).not.toContain('eval(')
    expect(code).not.toContain('new Function(')
    expect(() => new Function(code)).not.toThrow()

    const raw = Buffer.byteLength(code)
    const gz = gzipSync(Buffer.from(code)).length
    expect(raw).toBeLessThanOrEqual(THREE_MAX_BYTES)
    expect(gz).toBeLessThanOrEqual(THREE_MAX_GZIP_BYTES)
  })
})
