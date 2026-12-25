/**
 * Tests for `recording_tool`'s command line.
 *
 * The door itself is covered in `tool-commands.test.ts`; what is checked here is the reading of
 * the command — the path resolution, the flag parsing, the defaults — and the exact wording of
 * what the command reports back.
 */

import { resolve, join } from 'node:path'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { describe, it, expect } from 'bun:test'
import {
  durationText,
  executeRecordingToolCommand,
  frameFileName,
  getRecordingToolHelp,
} from '../recording-commands'
import {
  chooseUnderstandStrategy,
  understandImages,
  understandMedia,
  understandRouteMenu,
} from '../understand-media'
import { executeUnderstandTool } from '../understand-tool'
import type { BrowserPaneFns } from '../browser-pane'
import type { TraceDrillDownEvent } from '../trace-hook'
import type { MotionAnalysis } from '../../recording/motion-analysis'
import type { OmniModelRequest } from '../../media/workspace-model'

const WORKSPACE = '/tmp/video-workspace'

/** Only the decoder calls this door makes are stubbed; everything else is absent on purpose. */
function stubFns(
  sampleVideo: BrowserPaneFns['sampleVideo'],
  extractAudio: BrowserPaneFns['extractAudio'] = async () => {
    throw new Error('no audio decoder in this stub')
  },
): BrowserPaneFns {
  return { sampleVideo, extractAudio } as unknown as BrowserPaneFns
}

function frames(count: number, withPaths = false) {
  return Array.from({ length: count }, (_unused, i) => ({
    offsetMs: i * 2000,
    bytes: new Uint8Array([i + 1]),
    path: withPaths ? `/tmp/video-out/frame-${String(i + 1).padStart(4, '0')}.jpg` : null,
  }))
}

/** The measured events of the reported 30s clip: one transition cut, one fast doorway move. */
function sampleAnalysis(): MotionAnalysis {
  const cut = {
    tMs: 5_100,
    peakMs: 5_100,
    heuristicType: 'transition' as const,
    hintOnly: true as const,
    score: 0.72,
    confidence: 0.8,
    subScores: { mad: 0.1, hist: 0.53, ssim: 0.4, aligned: 0.85 },
    windowMs: [5_000, 5_500] as [number, number],
    needsVerification: true as const,
    suggestedFollowUp: { fromMs: 4_600, toMs: 5_600, fps: 10, frames: 12 },
  }
  const motion = {
    tMs: 11_800,
    peakMs: 11_800,
    heuristicType: 'fast_camera_move' as const,
    hintOnly: true as const,
    score: 0.68,
    confidence: 0.75,
    subScores: { mad: 0.33, hist: 0.12, ssim: 0.62, aligned: 0.45 },
    windowMs: [11_700, 12_300] as [number, number],
    needsVerification: true as const,
    suggestedFollowUp: { fromMs: 11_300, toMs: 12_300, fps: 10, frames: 12 },
  }
  return {
    durationMs: 30_667,
    sampleFps: 6,
    samples: 184,
    threshold: 0.35,
    note: 'candidates are measured change windows, not final cut verdicts; verify each window with frames',
    peaks: [cut, motion],
    hintCuts: [cut],
    colorTimeline: [{ tMs: 5_100, r: 120, g: 100, b: 90, brightness: 0.42 }],
    changeTimeline: [{ tMs: 5_100, score: 0.72, mad: 0.1, hist: 0.53, ssim: 0.4, aligned: 0.85 }],
    audioEnergyTimeline: [],
  }
}

async function run(command: string | string[], fns: BrowserPaneFns) {
  return executeRecordingToolCommand({
    command,
    fns,
    sessionId: 'test-session',
    // Relative paths anchor to the folder the host names, used here as the conversation folder.
    sessionWorkingDirectory: WORKSPACE,
  })
}

describe('recording_tool commands', () => {
  it('answers --help with every command and their flags', async () => {
    const help = getRecordingToolHelp()
    expect(help).toContain('recording_tool — read a recording on this machine')
    expect(help).toContain('probe <path>')
    expect(help).toContain('frames <path> [--out <dir>] [--every <dur>] [--changes] [--threshold <r>] [--from <dur>] [--to <dur>] [--first] [--last] [--max-edge <n>] [--max <n>]')
    expect(help).toContain('analyze <path> [--from <dur>] [--to <dur>] [--fps <n>] [--max-edge <n>] [--threshold <r>] [--max <n>]')
    expect(help).toContain('loudness <path> [--from <dur>] [--to <dur>]')
    expect(help).not.toContain('strip-audio')
    // Asking is another door now, and the decoder's help says so.
    expect(help).toContain('understand_tool')

    const result = await run('--help', stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] })))
    expect(result.output).toBe(help)
    // No capture is touched for help: nothing to release.
    expect(result.appendReleaseHint).toBe(false)
  })

  it('probes the header only: length and picture size, no frames', async () => {
    const seen: Array<Record<string, unknown>> = []
    const fns = stubFns(async (args) => {
      seen.push(args)
      return {
        durationMs: 65_000,
        viewport: { width: 1920, height: 1080 },
        truncated: false,
        frames: [],
      }
    })

    const result = await run('probe demo.mp4', fns)

    expect(seen[0]).toMatchObject({ probeOnly: true, mode: 'timeline', maxFrames: 1 })
    expect(seen[0]!.path).toBe(resolve(WORKSPACE, 'demo.mp4'))
    expect(seen[0]!.out).toBeUndefined()
    expect(result.output).toContain('demo.mp4 — 1m 5s (65000 ms), 1920x1080.')
    expect(result.output).toContain('Understand (settings):')
  })

  it('anchors a relative path to the session folder when the conversation is in no project', async () => {
    const seen: string[] = []
    const fns = stubFns(async ({ path }) => {
      seen.push(path)
      return { durationMs: 1, viewport: null, truncated: false, frames: [] }
    })

    await executeRecordingToolCommand({
      command: 'probe assets/demo.mp4',
      fns,
      sessionId: 's-9',
      workspaceRootPath: '/tmp/ws',
    })
    await executeRecordingToolCommand({
      command: 'probe assets/demo.mp4',
      fns,
      sessionId: 's-9',
      workspaceRootPath: '/tmp/ws',
    })

    const expected = resolve('/tmp/ws', 'sessions', 's-9', 'assets', 'demo.mp4')
    expect(seen).toEqual([expected, expected])
  })

  it('says when the decoder reported no picture size', async () => {
    const fns = stubFns(async () => ({ durationMs: 500, viewport: null, truncated: false, frames: [] }))

    const result = await run('probe demo.webm', fns)

    expect(result.output).toContain('500 ms')
    expect(result.output).toContain('picture size not reported')
  })

  it('refuses a probe with no recording', async () => {
    const fns = stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] }))
    await expect(run('probe', fns)).rejects.toThrow('Which recording?')
    await expect(run('probe --out dir', fns)).rejects.toThrow('Which recording?')
  })

  it('passes --threshold through, and refuses one that is not a ratio', async () => {
    const seen: Array<number | undefined> = []
    const fns = stubFns(async (args: any) => {
      seen.push(args.changeThreshold)
      return { durationMs: 0, truncated: false, frames: [] }
    })

    await run('frames demo.mp4 --changes --threshold 0.05', fns)
    expect(seen).toEqual([0.05])

    // Omitted is the sampler's own default, not zero.
    await run('frames demo.mp4 --changes', fns)
    expect(seen[1]).toBeUndefined()

    // Smaller keeps more, so the scale *is* the answer: out of range is refused rather than
    // quietly becoming the default, which would reply to a different question.
    await expect(run('frames demo.mp4 --changes --threshold 5', fns)).rejects.toThrow('(0, 1]')
    await expect(run('frames demo.mp4 --changes --threshold soon', fns)).rejects.toThrow('(0, 1]')
  })

  it('passes the window, the two ends and the scale through', async () => {
    const seen: Array<Record<string, unknown>> = []
    const fns = stubFns(async (args: any) => {
      seen.push(args)
      return { durationMs: 0, truncated: false, frames: [] }
    })

    await run('frames demo.mp4 --from 12s --to 13s --max-edge 720 --first --last', fns)
    expect(seen[0]).toMatchObject({ fromMs: 12_000, toMs: 13_000, maxEdge: 720, first: true, last: true })

    // `--to` absent has to *stay* absent: it means "to the end", which no number can express.
    // `--from 0` and no `--from` are the same thing, so a plain 0 is right there.
    await run('frames demo.mp4', fns)
    expect(seen[1]!.toMs).toBeUndefined()
    expect(seen[1]!.fromMs).toBe(0)
    expect(seen[1]!.first).toBe(false)
    expect(seen[1]!.last).toBe(false)
    expect(seen[1]!.maxEdge).toBe(0)

    // Out of range is clamped, not refused — the same way `--max` behaves, and the ceiling is
    // the one the format's own scale parameter uses.
    await run('frames demo.mp4 --max-edge 99999', fns)
    expect(seen[2]!.maxEdge).toBe(4096)
  })

  it('refuses an empty command', async () => {
    await expect(run('   ', stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] }))))
      .rejects.toThrow('Missing command')
  })

  it('refuses frames with no recording', async () => {
    const fns = stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] }))
    await expect(run('frames', fns)).rejects.toThrow('Which recording?')
    await expect(run('frames --out frames', fns)).rejects.toThrow('Which recording?')
  })

  it('refuses --out without a directory', async () => {
    const fns = stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] }))
    await expect(run('frames demo.mp4 --out', fns)).rejects.toThrow('--out needs a directory')
  })

  it('refuses a command that is not its own, with its own help as the way out', async () => {
    const fns = stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] }))
    const result = await run('status', fns)

    expect(result.output).toContain('Unknown recording_tool command "status"')
    expect(result.output).toContain('--help')
    expect(result.output).not.toContain('browser_tool')
    expect(result.appendReleaseHint).toBe(true)
  })

  it('decodes on a timeline every 1000 ms, at most 1000 frames, by default', async () => {
    const seen: Array<Record<string, unknown>> = []
    const fns = stubFns(async (args) => {
      seen.push(args)
      return { durationMs: 6000, truncated: false, frames: frames(3) }
    })

    await run('frames demo.mp4', fns)

    expect(seen[0]).toMatchObject({ mode: 'timeline', everyMs: 1000, maxFrames: 1000 })
    expect(seen[0]!.path).toBe(resolve(WORKSPACE, 'demo.mp4'))
    expect(seen[0]!.out).toBeUndefined()
  })

  it('reads --every in ms/s/m and clamps it, and --max within bounds', async () => {
    const seen: Array<Record<string, unknown>> = []
    const fns = stubFns(async (args) => {
      seen.push(args)
      return { durationMs: 6000, truncated: false, frames: frames(1) }
    })

    await run('frames demo.mp4 --every 500ms', fns)
    await run('frames demo.mp4 --every 2s', fns)
    await run('frames demo.mp4 --every nonsense', fns)
    await run('frames demo.mp4 --max 100000', fns)

    // The two that name no interval take the default: one second.
    expect(seen.map((args) => args.everyMs)).toEqual([500, 2000, 1000, 1000])
    expect(seen[3]!.maxFrames).toBe(1000)
  })

  it('switches to `changes` mode with --changes', async () => {
    let receivedMode: string | undefined
    const fns = stubFns(async ({ mode }) => {
      receivedMode = mode
      return { durationMs: 6000, truncated: false, frames: frames(1) }
    })

    await run('frames demo.mp4 --changes', fns)

    expect(receivedMode).toBe('changes')
  })

  it('resolves a relative --out from the conversation folder', async () => {
    let receivedOut: string | undefined
    const fns = stubFns(async ({ out }) => {
      receivedOut = out
      return { durationMs: 6000, truncated: false, frames: frames(1, true) }
    })

    await run('frames demo.mp4 --out frames/demo', fns)

    expect(receivedOut).toBe(resolve(WORKSPACE, 'frames/demo'))
  })

  it('reports duration, every offset, and that nothing was written when no --out is given', async () => {
    const fns = stubFns(async () => ({ durationMs: 6500, truncated: false, frames: frames(3) }))

    const result = await run('frames demo.mp4', fns)

    expect(result.output).toContain('Decoded 3 frames out of demo.mp4 (6.5s long) — no files written:')
    expect(result.output).toContain('• frame-0001.jpg  @ 0ms')
    expect(result.output).toContain('• frame-0002.jpg  @ 2000ms')
    expect(result.output).toContain('• frame-0003.jpg  @ 4000ms')
    expect(result.output).toContain('Nothing was written to disk')
    expect(result.output).toContain('--out <dir>')
    // Nothing was written, so no frame carries a file.
    expect(result.images?.every((image) => image.path === undefined)).toBe(true)
  })

  it('names the output directory and every frame file when --out is given', async () => {
    const fns = stubFns(async () => ({ durationMs: 4000, truncated: false, frames: frames(2, true) }))

    const result = await run('frames demo.mp4 --out frames/demo', fns)

    expect(result.output).toContain('Decoded 2 frames out of demo.mp4 (4s long) into frames/demo, as:')
    expect(result.output).toContain('• frame-0001.jpg  @ 0ms')
    expect(result.output).not.toContain('Nothing was written to disk')
    // The files travel with the images, which is how a door shows them from disk.
    expect(result.images?.map((image) => image.path)).toEqual([
      '/tmp/video-out/frame-0001.jpg',
      '/tmp/video-out/frame-0002.jpg',
    ])
  })

  it('says so when the ceiling came before the end of the range', async () => {
    const fns = stubFns(async () => ({ durationMs: 600_000, truncated: true, frames: frames(40) }))

    const result = await run('frames demo.mp4', fns)

    expect(result.output).toContain('Decoded 40 frames')
    expect(result.output).toContain('More moments moved here than the ceiling holds')
  })

  it('says when the frames came out further apart than the interval asked for', async () => {
    // What the sampler does when the ceiling cannot hold the recording at the detail asked for: the
    // same number of frames spread across the whole span — never the start of it and nothing after.
    const framesAt = (offsets: number[]) =>
      offsets.map((offsetMs) => ({ offsetMs, bytes: new Uint8Array([1]), path: null }))
    const fns = stubFns(async () => ({ durationMs: 600_000, truncated: false, frames: framesAt([0, 15_000, 30_000]) }))

    const widened = await run('frames demo.mp4', fns)

    expect(widened.output).toContain('One frame every 15s rather than the 1s asked for')
    // Widened, not cut short: the whole recording was looked at.
    expect(widened.output).not.toContain('was not examined')

    // And says nothing at all when the spacing is the one that was asked for.
    const exact = stubFns(async () => ({ durationMs: 4_000, truncated: false, frames: framesAt([0, 1_000, 2_000]) }))
    expect((await run('frames demo.mp4', exact)).output).not.toContain('rather than the')
  })

  it('hands every frame back as a JPEG image', async () => {
    const fns = stubFns(async () => ({ durationMs: 4000, truncated: false, frames: frames(2) }))

    const result = await run('frames demo.mp4', fns)

    expect(result.images?.length).toBe(2)
    expect(result.images?.[0]).toMatchObject({ mimeType: 'image/jpeg', sizeBytes: 1 })
    expect(result.images?.[0]!.data).toBe(Buffer.from(new Uint8Array([1])).toString('base64'))
  })

  it('lets a decode failure through unchanged', async () => {
    const message =
      'Could not read the recording: this browser cannot decode the recording (media error 4). ' +
      'Chromium reads mp4 (H.264), webm and most mov files. HEVC reads only where the machine ' +
      'has a hardware decoder for it, and ProRes does not read at all — a file that will not open ' +
      'has to be converted first.'
    const fns = stubFns(async () => { throw new Error(message) })

    await expect(run('frames demo.mov', fns)).rejects.toThrow(message)
  })

  it('takes the same command in array mode', async () => {
    let received: Record<string, unknown> | undefined
    const fns = stubFns(async (args) => {
      received = args
      return { durationMs: 2000, truncated: false, frames: frames(1) }
    })

    await run(['frames', 'demo.mp4', '--changes', '--max', '5'], fns)

    expect(received).toMatchObject({ mode: 'changes', maxFrames: 5 })
  })

  it('names frames the way the files are named', () => {
    expect(frameFileName(1)).toBe('frame-0001.jpg')
    expect(frameFileName(12)).toBe('frame-0012.jpg')
  })

  it('analyze measures picture change locally and prints JSON', async () => {
    const seen: Array<Record<string, unknown>> = []
    const measured = sampleAnalysis()
    const fns = stubFns(async (args) => {
      seen.push(args)
      return {
        durationMs: 30_667,
        viewport: { width: 768, height: 1344 },
        truncated: false,
        frames: [],
        analysis: measured,
      }
    })

    const result = await run(
      'analyze demo.mp4 --from 4s --to 6.5s --fps 8 --max-edge 320 --threshold 0.5 --max 300',
      fns,
    )

    expect(seen[0]).toMatchObject({
      mode: 'analyze',
      everyMs: 125,
      fromMs: 4_000,
      toMs: 6_500,
      maxEdge: 320,
      changeThreshold: 0.5,
      maxFrames: 300,
    })
    const parsed = JSON.parse(result.output) as MotionAnalysis
    expect(parsed.hintCuts).toHaveLength(1)
    expect(parsed.hintCuts[0]!.heuristicType).toBe('transition')
    expect(parsed.hintCuts[0]!.hintOnly).toBe(true)
    expect(parsed.hintCuts[0]!.needsVerification).toBe(true)
    expect(parsed.note).toContain('not final cut verdicts')
    expect(parsed.peaks.map((peak) => peak.heuristicType)).toEqual(['transition', 'fast_camera_move'])
    expect(parsed.colorTimeline).toHaveLength(1)
    expect(parsed.colorTimeline[0]).toMatchObject({ tMs: 5_100, r: 120, g: 100, b: 90 })
    expect(parsed.changeTimeline).toHaveLength(1)
    expect(parsed.changeTimeline[0]).toMatchObject({ tMs: 5_100, score: 0.72 })
    expect(parsed.audioEnergyTimeline).toEqual([])
  })

  it('analyze defaults to 2 fps (0.5s per sample), a 256px edge and the whole recording', async () => {
    const seen: Array<Record<string, unknown>> = []
    const fns = stubFns(async (args) => {
      seen.push(args)
      return { durationMs: 30_667, truncated: false, frames: [], analysis: sampleAnalysis() }
    })

    await run('analyze demo.mp4', fns)

    expect(seen[0]).toMatchObject({ mode: 'analyze', everyMs: 500, maxEdge: 256, fromMs: 0 })
    expect(seen[0]!.toMs).toBeUndefined()
    expect(seen[0]!.maxFrames).toBe(600)
  })

  it('analyze includes colour/change timelines and a best-effort audio energy envelope', async () => {
    const fns = stubFns(
      async () => ({ durationMs: 2_000, truncated: false, frames: [], analysis: sampleAnalysis() }),
      async ({ out }) => {
        writeTinyWav(out, 2)
        return { path: out, durationMs: 2_000, sampleRate: 16_000, byteLength: 64_044 }
      },
    )
    const result = await run('analyze demo.mp4', fns)
    const parsed = JSON.parse(result.output) as MotionAnalysis
    expect(parsed.colorTimeline.length).toBeGreaterThan(0)
    expect(parsed.changeTimeline.length).toBeGreaterThan(0)
    expect(parsed.audioEnergyTimeline.length).toBeGreaterThan(0)
    expect(parsed.audioEnergyTimeline.every((point) => point.rms > 0 && point.rms <= 1)).toBe(true)
  })

  it('analyze accepts hour-long windows and fractional fps', async () => {
    const seen: Array<Record<string, unknown>> = []
    const fns = stubFns(async (args) => {
      seen.push(args)
      return { durationMs: 2 * 3_600_000, truncated: false, frames: [], analysis: sampleAnalysis() }
    })

    await run('analyze demo.mp4 --from 20m --to 1h --fps 0.5', fns)

    expect(seen[0]).toMatchObject({
      mode: 'analyze',
      fromMs: 1_200_000,
      toMs: 3_600_000,
      everyMs: 2_000,
    })
  })

  it('loudness measures the sound: LUFS, true peak, peaks and range as JSON', async () => {
    const fns = stubFns(
      async () => ({ durationMs: 0, truncated: false, frames: [] }),
      async ({ out }) => {
        writeTinyWav(out, 2)
        return { path: out, durationMs: 2_000, sampleRate: 16_000, byteLength: 64_044 }
      },
    )
    const result = await run('loudness demo.mp4', fns)
    const parsed = JSON.parse(result.output) as Record<string, unknown>
    expect(String(parsed.source)).toEndWith('demo.mp4')
    expect(parsed.duration as number).toBeCloseTo(2, 1)
    expect(parsed.sampleRate).toBe(16_000)
    expect(parsed.channels).toBe(1)
    // 440 Hz at ±3000/32768 (-20.8 dBFS peak) in one channel: audible, below 0 LUFS, no clipping.
    expect(parsed.integratedLufs as number).toBeGreaterThan(-28)
    expect(parsed.integratedLufs as number).toBeLessThan(-18)
    expect(parsed.truePeakDbtp as number).toBeLessThanOrEqual(0)
    expect(parsed.truePeakDbtp as number).toBeCloseTo(-20.8, 0)
  })

  it('loudness measures only the --from/--to window asked for', async () => {
    const fns = stubFns(
      async () => ({ durationMs: 0, truncated: false, frames: [] }),
      async ({ out }) => {
        writeTinyWav(out, 4)
        return { path: out, durationMs: 4_000, sampleRate: 16_000, byteLength: 128_044 }
      },
    )
    const parsed = JSON.parse((await run('loudness demo.mp4 --from 1s --to 1.5s', fns)).output) as {
      duration: number
    }
    expect(parsed.duration).toBeCloseTo(0.5, 2)
  })

  it('loudness needs a path and says so when the sound cannot be decoded', async () => {
    const fns = stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] }))
    await expect(run('loudness', fns)).rejects.toThrow('loudness <path>')
    await expect(run('loudness silent.mp4', fns)).rejects.toThrow('no audio decoder')
  })

  it('rejects retired audio/strip-audio verbs', async () => {
    const fns = stubFns(async () => ({ durationMs: 0, truncated: false, frames: [] }))
    const result = await run('audio demo.mp4 --out assets/demo.wav', fns)
    expect(result.output).toContain('Unknown recording_tool command "audio"')
    expect(result.output).toContain('--help')

    const strip = await run('strip-audio demo.mp4 --out silent.mp4', fns)
    expect(strip.output).toContain('Unknown recording_tool command "strip-audio"')
  })

  it('reads a duration the way a person does', () => {
    expect(durationText(500)).toBe('0.5s')
    expect(durationText(6500)).toBe('6.5s')
    expect(durationText(60_000)).toBe('1m')
    expect(durationText(65_000)).toBe('1m 5s')
  })
})

/** A valid 16 kHz mono WAV, so `understand` really compresses something. */
function writeTinyWav(path: string, seconds = 1): void {
  const rate = 16_000
  const frames = Math.round(seconds * rate)
  const data = Buffer.alloc(frames * 2)
  for (let index = 0; index < frames; index += 1) {
    data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * index) / rate) * 3000), index * 2)
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(data.length, 40)
  writeFileSync(path, Buffer.concat([header, data]))
}

describe('understand_tool', () => {
  const CAPABILITIES = { omni: true, audio: true, images: true, asr: true }

  it('sends the sound as MP3 and the clip’s frames in time order, and answers with facts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const seen: OmniModelRequest[] = []
      const drillDowns: TraceDrillDownEvent[] = []

      const result = await understandMedia({
        path: '/tmp/demo.mp4',
        prompt: 'What happens here?',
        mode: 'frames-audio',
        // The clip is a minute long; pin the budget so the local settings cannot decide the test.
        audioBudget: { bytes: 10 * 1024 * 1024, maxMs: 120 * 60_000 },
        capabilities: CAPABILITIES,
        fns: {
          sampleVideo: (async (args: { probeOnly?: boolean }) =>
            args.probeOnly
              ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
              : { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
          extractAudio: async ({ out }) => {
            writeTinyWav(out, 1)
            return { path: out, durationMs: 1_000, sampleRate: 16_000, byteLength: 32_044 }
          },
        },
        ask: async (request) => {
          seen.push(request)
          return { ok: true, text: 'A cat crosses the room.', model: 'qwen-omni' }
        },
        onDrillDown: (event) => drillDowns.push(event),
      })

      expect(seen).toHaveLength(1)
      expect(seen[0]!.audio?.format).toBe('mp3')
      expect(seen[0]!.audio!.data.length).toBeGreaterThan(1_000)
      expect(seen[0]!.images).toHaveLength(2)
      // The trace carries the media that was sent: images and the soundtrack.
      const content = drillDowns[0]!.content ?? []
      expect(content.filter((block) => block.type === 'image')).toHaveLength(2)
      const audioBlock = content.find((block) => block.type === 'audio') as
        | { source?: { media_type?: string; data?: string } }
        | undefined
      expect(audioBlock?.source?.media_type).toBe('audio/mpeg')
      expect((audioBlock?.source?.data ?? '').length).toBeGreaterThan(1_000)
      // Each frame carries its moment to the wire; the prose no longer lists them.
      expect(seen[0]!.images![0]).toMatchObject({ atMs: 0 })
      expect(seen[0]!.images![1]).toMatchObject({ atMs: 2_000 })
      // The stable facts stay in `instruction`; the question is sent last as its own part.
      expect(seen[0]!.question).toBe('What happens here?')
      expect(seen[0]!.instruction).not.toContain('What happens here?')
      expect(seen[0]!.instruction).not.toContain('Frames, in time order')
      expect(result.output).toContain('A cat crosses the room.')
      expect(result.output).toContain('heard 1s')
      expect(result.output).toContain('looked at 2 frames')
      expect(result.output).toContain('model qwen-omni')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('keeps the media prefix identical when the question changes', async () => {
    const seen: OmniModelRequest[] = []
    const run = (prompt: string) =>
      understandMedia({
        path: '/tmp/demo.mp4',
        prompt,
        mode: 'frames-audio',
        audioBudget: { bytes: 10 * 1024 * 1024, maxMs: 120 * 60_000 },
        capabilities: CAPABILITIES,
        fns: {
          sampleVideo: (async (args: { probeOnly?: boolean }) =>
            args.probeOnly
              ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
              : { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
          extractAudio: async ({ out }) => {
            writeTinyWav(out, 1)
            return { path: out, durationMs: 1_000, sampleRate: 16_000, byteLength: 32_044 }
          },
        },
        ask: async (request) => {
          seen.push(request)
          return { ok: true, text: 'An answer.', model: 'qwen-omni' }
        },
      })

    await run('What happens here?')
    await run('Who is on screen?')

    expect(seen).toHaveLength(2)
    // Everything before the question is byte-identical — the prefix a provider caches.
    expect(seen[1]!.instruction).toBe(seen[0]!.instruction)
    expect(seen[0]!.instruction).not.toContain('What happens here?')
    expect(seen[0]!.question).toBe('What happens here?')
    expect(seen[1]!.question).toBe('Who is on screen?')
    // The media itself is identical too, so the whole prefix in front of the question matches.
    expect(seen[1]!.images).toEqual(seen[0]!.images)
    expect(seen[1]!.audio!.data).toEqual(seen[0]!.audio!.data)
  })

  it('reuses the first extraction for a second question about the same recording', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-reuse-'))
    try {
      const file = join(dir, 'demo.mp4')
      writeFileSync(file, Buffer.from('a recording on disk'))
      const seen: OmniModelRequest[] = []
      let probeCalls = 0
      let frameCalls = 0
      let audioCalls = 0
      const fns = stubFns(
        (async (args: { probeOnly?: boolean }) => {
          if (args.probeOnly) {
            probeCalls += 1
            return { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
          }
          frameCalls += 1
          return { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }
        }) as BrowserPaneFns['sampleVideo'],
        async ({ out }) => {
          audioCalls += 1
          writeTinyWav(out, 1)
          return { path: out, durationMs: 1_000, sampleRate: 16_000, byteLength: 32_044 }
        },
      )
      const run = (prompt: string) =>
        understandMedia({
          path: file,
          prompt,
          mode: 'frames-audio',
          audioBudget: { bytes: 10 * 1024 * 1024, maxMs: 120 * 60_000 },
          capabilities: CAPABILITIES,
          sessionId: 'reuse-session',
          workspaceRootPath: dir,
          fns,
          ask: async (request) => {
            seen.push(request)
            return { ok: true, text: 'An answer.', model: 'qwen-omni' }
          },
        })

      await run('What happens here?')
      expect(probeCalls).toBe(1)
      expect(audioCalls).toBe(1)
      expect(frameCalls).toBeGreaterThan(0)
      const first = { probeCalls, frameCalls, audioCalls }

      await run('Who is on screen?')
      expect(seen).toHaveLength(2)
      // The same file and media options reuse the prepared prefix without decoding again.
      expect({ probeCalls, frameCalls, audioCalls }).toEqual(first)
      expect(seen[1]!.question).toBe('Who is on screen?')
      expect(seen[1]!.instruction).toBe(seen[0]!.instruction)
      expect(seen[1]!.images).toEqual(seen[0]!.images)
      expect(seen[1]!.audio!.data).toEqual(seen[0]!.audio!.data)

      // A changed file is a new input: it is sampled again rather than answered from the stale entry.
      writeFileSync(file, Buffer.from('a recording on disk, edited'))
      await run('What changed?')
      expect(probeCalls).toBe(first.probeCalls + 1)
      expect(audioCalls).toBe(first.audioCalls + 1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('masks a still image once and reuses its bytes for a second question', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-image-reuse-'))
    try {
      const image = join(dir, 'chart.png')
      writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      const seen: OmniModelRequest[] = []
      let masks = 0
      const run = (prompt: string) =>
        understandMedia({
          path: image,
          prompt,
          capabilities: { omni: true, audio: false, images: true, asr: false },
          sessionId: 'image-reuse-session',
          workspaceRootPath: dir,
          fns: stubFns(async () => {
            throw new Error('an image needs no decoder')
          }),
          masking: {
            maskImage: async (data, mimeType) => {
              masks += 1
              return { data: `MASKED:${data}`, mimeType }
            },
          },
          ask: async (request) => {
            seen.push(request)
            return { ok: true, text: 'A chart.', model: 'omni-1' }
          },
        })

      await run('What is shown?')
      await run('What colour is the line?')
      expect(seen).toHaveLength(2)
      expect(masks).toBe(1)
      expect(seen[1]!.question).toBe('What colour is the line?')
      expect(seen[1]!.instruction).toBe(seen[0]!.instruction)
      expect(seen[1]!.images).toEqual(seen[0]!.images)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('quotes an unreadable soundtrack instead of calling the file silent', async () => {
    const result = await understandMedia({
      path: '/tmp/demo.mp4',
      prompt: 'What happens here?',
      mode: 'audio',
      audioBudget: { bytes: 10 * 1024 * 1024, maxMs: 120 * 60_000 },
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('the decoder is not available')
        },
      },
      ask: async () => {
        throw new Error('the model must not be asked')
      },
    })

    expect(result.output).toContain('声音没有读出来')
    expect(result.output).toContain('the decoder is not available')
    expect(result.output).not.toContain('文件没有声音')
  })

  it('sends a still image as one picture, with no decoding', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const image = join(dir, 'frame.png')
      writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      const seen: OmniModelRequest[] = []
      let decoded = false

      const result = await understandMedia({
        path: image,
        prompt: 'What is shown?',
        capabilities: { omni: true, audio: false, images: true, asr: false, connected: true },
        fns: {
          sampleVideo: (async () => {
            decoded = true
            return { durationMs: 0, truncated: false, frames: [] }
          }) as BrowserPaneFns['sampleVideo'],
          extractAudio: async ({ out }) => {
            decoded = true
            return { path: out, durationMs: 0, sampleRate: 16_000, byteLength: 0 }
          },
        },
        ask: async (request) => {
          seen.push(request)
          return { ok: true, text: 'A chart.', model: 'vision-1' }
        },
      })

      expect(decoded).toBe(false)
      expect(seen).toHaveLength(1)
      expect(seen[0]!.images).toHaveLength(1)
      expect(seen[0]!.images![0] as string).toContain('data:image/png;base64,')
      expect(seen[0]!.audio).toBeUndefined()
      expect(result.output).toContain('A chart.')
      expect(result.output).toContain('looked at 1 image')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('sends several images in one call', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const first = join(dir, 'a.png')
      const second = join(dir, 'b.jpg')
      writeFileSync(first, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      writeFileSync(second, Buffer.from([0xff, 0xd8, 0xff]))
      const seen: OmniModelRequest[] = []
      const capabilities = {
        omni: true,
        audio: false,
        images: true,
        asr: false,
        connected: true,
      } as const

      const result = await understandImages(
        {
          path: first,
          prompt: 'Compare them.',
          capabilities,
          fns: stubFns((async () => ({ durationMs: 0, truncated: false, frames: [] })) as BrowserPaneFns['sampleVideo']),
          ask: async (request) => {
            seen.push(request)
            return { ok: true, text: 'Two pictures.', model: 'vision-1' }
          },
        },
        [first, second],
        capabilities,
      )

      expect(seen[0]!.images).toHaveLength(2)
      expect(result.output).toContain('looked at 2 images')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses a recording among several image paths', async () => {
    const result = await understandImages(
      {
        path: '/tmp/a.png',
        prompt: 'Compare.',
        fns: stubFns((async () => ({ durationMs: 0, truncated: false, frames: [] })) as BrowserPaneFns['sampleVideo']),
        ask: async () => {
          throw new Error('should not ask')
        },
      },
      ['/tmp/a.png', '/tmp/demo.mp4'],
      { omni: true, audio: false, images: true, asr: false, connected: true },
    )

    expect(result.output).toContain('多个输入只支持图片')
  })

  it('refuses an image when the model cannot see', async () => {
    const result = await understandMedia({
      path: '/tmp/no-such.png',
      prompt: 'What is shown?',
      capabilities: { omni: true, audio: true, images: false, asr: true, connected: true },
      fns: stubFns((async () => ({ durationMs: 0, truncated: false, frames: [] })) as BrowserPaneFns['sampleVideo']),
      ask: async () => {
        throw new Error('should not ask')
      },
    })

    expect(result.output).toContain('不能读画面')
  })

  it('masks a still image before it leaves', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const image = join(dir, 'frame.png')
      writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      const seen: OmniModelRequest[] = []

      await understandMedia({
        path: image,
        prompt: 'What is shown?',
        capabilities: { omni: true, audio: false, images: true, asr: false, connected: true },
        masking: {
          maskImage: async (data, mimeType) => ({ data: `MASKED:${data}`, mimeType }),
        },
        fns: stubFns((async () => ({ durationMs: 0, truncated: false, frames: [] })) as BrowserPaneFns['sampleVideo']),
        ask: async (request) => {
          seen.push(request)
          return { ok: true, text: 'Masked chart.', model: 'vision-1' }
        },
      })

      expect(seen[0]!.images![0] as string).toContain('MASKED:')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses before decoding when no multimodal model is configured', async () => {
    let decoded = false
    const result = await understandMedia({
      path: '/tmp/demo.mp4',
      prompt: 'What happens?',
      capabilities: { omni: false, audio: false, images: false, asr: true },
      fns: {
        sampleVideo: (async () => {
          decoded = true
          return { durationMs: 60_000, truncated: false, frames: [] }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          decoded = true
          return { path: out, durationMs: 0, sampleRate: 16_000, byteLength: 0 }
        },
      },
      ask: async () => {
        decoded = true
        return { ok: true, text: 'never' }
      },
    })

    expect(decoded).toBe(false)
    expect(result.output).toContain('还没有配置多模态模型')
  })

  it('asks about one window: frames are sampled inside it and the soundtrack is sliced to it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const seen: OmniModelRequest[] = []
      const samplers: Array<{ probeOnly?: boolean; fromMs?: number; toMs?: number }> = []

      const result = await understandMedia({
        path: '/tmp/demo.mp4',
        prompt: 'What happens in this stretch?',
        from: 30,
        to: 45,
        mode: 'frames-audio',
        capabilities: CAPABILITIES,
        audioBudget: { bytes: 10 * 1024 * 1024, maxMs: 120 * 60_000 },
        fns: {
          sampleVideo: (async (args: { probeOnly?: boolean; fromMs?: number; toMs?: number }) => {
            samplers.push(args)
            return args.probeOnly
              ? { durationMs: 120_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
              : { durationMs: 120_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }
          }) as BrowserPaneFns['sampleVideo'],
          extractAudio: async ({ out }) => {
            writeTinyWav(out, 120)
            return { path: out, durationMs: 120_000, sampleRate: 16_000, byteLength: 44 + 120 * 16_000 * 2 }
          },
        },
        ask: async (request) => {
          seen.push(request)
          return { ok: true, text: 'A cat crosses.', model: 'qwen-omni' }
        },
      })

      // Every sampler call is confined to the window, the two end frames included.
      for (const call of samplers.filter((call) => !call.probeOnly)) {
        expect(call.fromMs).toBe(30_000)
        expect(call.toMs).toBe(45_000)
      }
      expect(samplers.filter((call) => !call.probeOnly).length).toBeGreaterThanOrEqual(2)
      expect(seen[0]!.instruction).toContain('This question covers 30.00s–45.00s of it.')
      expect(seen[0]!.instruction).toContain("Frame times are on the recording's clock")
      // The attached audio file starts at 0, so its place on the recording's clock is stated.
      expect(seen[0]!.instruction).toContain('in the recording it begins at 30.00s')
      // The attached soundtrack is the 15-second window, not the whole recording.
      expect(result.output).toContain('heard 15s')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('recognises speech from the window alone, not the whole recording', async () => {
    let heardBytes = 0
    let askedInstruction = ''

    const result = await understandMedia({
      path: '/tmp/demo.mp4',
      prompt: 'What was said?',
      from: 50,
      to: 60,
      // An explicit transcript route: with a multimodal model the automatic choice would listen.
      mode: 'transcript',
      capabilities: CAPABILITIES,
      audioBudget: { bytes: 10 * 1024 * 1024, maxMs: 120 * 60_000 },
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 120_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 120_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 120)
          return { path: out, durationMs: 120_000, sampleRate: 16_000, byteLength: 44 + 120 * 16_000 * 2 }
        },
      },
      transcribe: async (path) => {
        // The recogniser is handed a file of the window: 10 seconds of 16 kHz mono PCM.
        heardBytes = readFileSync(path).length
        return 'We ship on Friday.'
      },
      ask: (async (request: { instruction: string }) => {
        askedInstruction = request.instruction
        return { ok: true, text: 'Shipping on Friday.', model: 'omni-1' }
      }) as unknown as typeof import('../../media/workspace-model').askOmniModel,
    })

    expect(heardBytes).toBe(44 + 10 * 16_000 * 2)
    // The words are labelled as belonging to the window, not the whole recording.
    expect(askedInstruction).toContain('Transcript for 50.00s–60.00s only')
    expect(result.output).toContain('via transcript')
  })

  it('reuses a transcript for a second question, and never across ASR models', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-cache-'))
    // The cache keys on the file on disk, so the clip has to exist.
    const clip = join(dir, 'clip.mp4')
    writeFileSync(clip, 'not really a video')
    try {
      let heard = 0
      let modelKey = 'local:sensevoice:auto'
      const run = (prompt: string) =>
        understandMedia({
          path: clip,
          prompt,
          mode: 'transcript',
          // A conversation gives the cache its lifetime; the model key separates recognisers.
          sessionId: 'session-cache',
          capabilities: CAPABILITIES,
          asrModelKey: () => modelKey,
          fns: {
            sampleVideo: (async (args: { probeOnly?: boolean }) =>
              args.probeOnly
                ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
                : { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
            extractAudio: async ({ out }) => {
              writeTinyWav(out, 1)
              return { path: out, durationMs: 1_000, sampleRate: 16_000, byteLength: 32_044 }
            },
          },
          transcribe: async () => {
            heard += 1
            return 'We ship on Friday.'
          },
          ask: async () => ({ ok: true, text: 'Friday.', model: 'omni-1' }),
        })

      await run('When do we ship?')
      await run('Say that again')
      expect(heard).toBe(1)

      // A different recogniser is a different transcript, even for the same clip.
      modelKey = 'cloud:openai::::auto'
      await run('And now?')
      expect(heard).toBe(2)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses an empty window without asking a model', async () => {
    let asked = false
    const result = await understandMedia({
      path: '/tmp/demo.mp4',
      prompt: 'What happens?',
      from: 90,
      to: 10,
      capabilities: CAPABILITIES,
      fns: stubFns((async (args: { probeOnly?: boolean }) =>
        args.probeOnly
          ? { durationMs: 120_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
          : { durationMs: 120_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo']),
      ask: async () => {
        asked = true
        return { ok: true, text: 'never' }
      },
    })

    expect(asked).toBe(false)
    expect(result.output).toContain('这个时间窗口是空的')
  })

  it('judges the provider ceiling on the window, not the whole recording', async () => {
    const seen: OmniModelRequest[] = []
    const result = await understandMedia({
      path: '/tmp/long.mp4',
      prompt: 'What is shown in the first minute?',
      to: 60,
      capabilities: CAPABILITIES,
      audioBudget: { bytes: 7.5 * 1024 * 1024, maxMs: 30 * 60_000, providerName: '阿里云百炼（Qwen Omni）' },
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 90 * 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 90 * 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 1)
          return { path: out, durationMs: 1_000, sampleRate: 16_000, byteLength: 32_044 }
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'A dashboard.', model: 'qwen-omni' }
      },
    })

    // 90 minutes would exceed DashScope's 30-minute ceiling; a one-minute window does not.
    expect(seen).toHaveLength(1)
    expect(result.output).toContain('via frames-audio')
  })

  it('files the inner model call as a drill-down with its prompt and answer', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const drillDowns: TraceDrillDownEvent[] = []

      await understandMedia({
        path: '/tmp/demo.mp4',
        prompt: 'What happens here?',
        mode: 'frames',
        capabilities: CAPABILITIES,
        fns: {
          sampleVideo: (async (args: { probeOnly?: boolean }) =>
            args.probeOnly
              ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
              : { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(1) }) as BrowserPaneFns['sampleVideo'],
          extractAudio: async () => {
            throw new Error('picture-only route')
          },
        },
        ask: async () => ({ ok: true, text: 'A cat.', model: 'omni-1' }),
        onDrillDown: (event) => drillDowns.push(event),
        traceParentId: 'q_understand',
      })

      expect(drillDowns).toHaveLength(1)
      expect(drillDowns[0]!.origin).toBe('ask_model')
      expect(drillDowns[0]!.parentRequestId).toBe('q_understand')
      expect(drillDowns[0]!.model).toBe('omni-1')
      expect(drillDowns[0]!.prompt).toContain('What happens here?')
      // The trace body carries the images actually sent, each after its moment label.
      const content = drillDowns[0]!.content ?? []
      expect(content.some((block) => block.type === 'image' && (block.source as { data?: string })?.data === 'AQ==')).toBe(true)
      expect(content.some((block) => block.type === 'text' && block.text === '0.00 second')).toBe(true)
      expect(content[content.length - 1]).toEqual({ type: 'text', text: 'What happens here?' })
      expect(drillDowns[0]!.responseText).toBe('A cat.')
      expect(drillDowns[0]!.ms).toBeGreaterThanOrEqual(0)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('under masking with a remote omni, sends masked frames only and no raw media', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const asked: OmniModelRequest[] = []

      const result = await understandMedia({
        path: '/tmp/demo.mp4',
        prompt: 'What happens here?',
        capabilities: CAPABILITIES,
        masking: {
          maskImage: async (data, mimeType) => ({ data: `MASKED:${data}`, mimeType }),
          maskText: async (text) => `MASKED:${text}`,
          omniLocal: false,
          asrLocal: false,
        },
        fns: {
          sampleVideo: (async (args: { probeOnly?: boolean }) =>
            args.probeOnly
              ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
              : { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
          extractAudio: async ({ out }) => {
            writeTinyWav(out, 1)
            return { path: out, durationMs: 1_000, sampleRate: 16_000, byteLength: 32_044 }
          },
        },
        ask: async (request) => {
          asked.push(request)
          return { ok: true, text: 'A cat crosses the room.', model: 'omni-1' }
        },
      })

      expect(asked).toHaveLength(1)
      // Masking keeps raw audio off the remote model, so the frames route answers.
      expect(asked[0]!.audio).toBeUndefined()
      const first = asked[0]!.images![0]!
      expect(typeof first === 'string' ? first : first.url).toContain('MASKED:')
      expect(result.output).toContain('masked')
      expect(result.output).not.toContain('heard 1s')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('under masking with local ASR, masks the transcript and the frames', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const asked: OmniModelRequest[] = []

      const result = await understandMedia({
        path: '/tmp/demo.mp4',
        prompt: 'What happens here?',
        capabilities: CAPABILITIES,
        masking: {
          maskImage: async (data, mimeType) => ({ data: `MASKED:${data}`, mimeType }),
          maskText: async (text) => `MASKED:${text}`,
          omniLocal: false,
          asrLocal: true,
        },
        transcribe: async () => 'secret words',
        fns: {
          sampleVideo: (async (args: { probeOnly?: boolean }) =>
            args.probeOnly
              ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
              : { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
          extractAudio: async ({ out }) => {
            writeTinyWav(out, 1)
            return { path: out, durationMs: 1_000, sampleRate: 16_000, byteLength: 32_044 }
          },
        },
        ask: async (request) => {
          asked.push(request)
          return { ok: true, text: 'ok', model: 'omni-1' }
        },
      })

      expect(asked).toHaveLength(1)
      expect(asked[0]!.instruction).toContain('MASKED:secret words')
      const first = asked[0]!.images![0]!
      expect(typeof first === 'string' ? first : first.url).toContain('MASKED:')
      expect(result.output).toContain('masked')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('samples by movement first, and spreads evenly when too little moved', async () => {
    const modes: string[] = []

    const result = await understandMedia({
      path: '/tmp/slide.mp4',
      prompt: 'What is shown?',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean; mode?: string }) =>
          args.probeOnly
            ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : (args.mode !== 'analyze' && modes.push(args.mode ?? ''),
              {
                durationMs: 60_000,
                viewport: { width: 1280, height: 720 },
                truncated: false,
                frames: frames(args.mode === 'changes' ? 1 : 4),
              })) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async () => ({ ok: true, text: 'A slide.', model: 'omni-1' }),
    })

    expect(modes).toEqual(['changes', 'timeline', 'timeline'])
    expect(result.output).toContain('via frames')
    expect(result.output).toContain('looked at 4 frames')
  })

  it('samples uniformly at the asked fps when the caller picks timeline', async () => {
    const calls: Array<{ mode?: string; everyMs?: number }> = []

    await understandMedia({
      path: '/tmp/sport.mp4',
      prompt: 'What happened?',
      sampling: 'timeline',
      fps: 2,
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean; mode?: string; everyMs?: number }) =>
          args.probeOnly
            ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : (args.mode !== 'analyze' && calls.push({ mode: args.mode, everyMs: args.everyMs }),
              {
                durationMs: 60_000,
                viewport: { width: 1280, height: 720 },
                truncated: false,
                frames: frames(4),
              })) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async () => ({ ok: true, text: 'A race.', model: 'omni-1' }),
    })

    // 2 fps is one frame every 500 ms; no movement pass is made. The second call is the
    // first/last guarantee.
    expect(calls[0]).toEqual({ mode: 'timeline', everyMs: 500 })
    expect(calls[1]).toEqual({ mode: 'timeline', everyMs: 1_000 })
  })

  it('takes an explicit changes sampler at its word, without an even-spread fallback', async () => {
    const calls: Array<{ mode?: string; maxFrames?: number; first?: boolean; last?: boolean }> = []

    await understandMedia({
      path: '/tmp/screen.mp4',
      prompt: 'What changed?',
      sampling: 'changes',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: {
          probeOnly?: boolean
          mode?: string
          maxFrames?: number
          first?: boolean
          last?: boolean
        }) =>
          args.probeOnly
            ? { durationMs: 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : (args.mode !== 'analyze' && calls.push({ mode: args.mode, maxFrames: args.maxFrames, first: args.first, last: args.last }),
              {
                durationMs: 60_000,
                viewport: { width: 1280, height: 720 },
                truncated: false,
                frames: frames(args.first ? 2 : 1),
              })) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async () => ({ ok: true, text: 'One change.', model: 'omni-1' }),
    })

    // One movement pass, and one first/last call — never a uniform fallback for the body.
    expect(calls[0]?.mode).toBe('changes')
    expect(calls[0]?.maxFrames).toBe(20)
    expect(calls.filter((call) => call.mode === 'timeline')).toEqual([
      { mode: 'timeline', maxFrames: 2, first: true, last: true },
    ])
  })

  it('names what is missing when neither a file nor the question is given', async () => {
    const result = await executeUnderstandTool({
      path: '',
      prompt: '',
      fns: {} as Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>,
    })

    expect(result.output).toContain('understand-tool.md')
  })

  it('samples a short clip uniformly by default', async () => {
    const calls: Array<{ mode?: string; maxFrames?: number }> = []

    await understandMedia({
      path: '/tmp/short.mp4',
      prompt: 'What is shown?',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean; mode?: string; maxFrames?: number }) =>
          args.probeOnly
            ? { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : (args.mode !== 'analyze' && calls.push({ mode: args.mode, maxFrames: args.maxFrames }),
              {
                durationMs: 30_000,
                viewport: { width: 1280, height: 720 },
                truncated: false,
                frames: frames(4),
              })) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async () => ({ ok: true, text: 'A slide.', model: 'omni-1' }),
    })

    // Under a minute the default is a uniform pass, not a movement pass — one frame per 3s.
    expect(calls[0]).toMatchObject({ mode: 'timeline', maxFrames: 10 })
  })

  it('spreads a short window over the whole span instead of a 1s floor', async () => {
    const calls: Array<Record<string, unknown>> = []

    await understandMedia({
      path: '/tmp/one-second.mp4',
      prompt: 'What is shown?',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: Record<string, unknown>) => {
          if (args.probeOnly) {
            return { durationMs: 1_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
          }
          if (args.mode !== 'analyze') calls.push(args)
          return {
            durationMs: 1_000,
            viewport: { width: 1280, height: 720 },
            truncated: false,
            frames: Array.from({ length: 6 }, (_unused, i) => ({
              offsetMs: i * 200,
              bytes: new Uint8Array([i + 1]),
              path: null,
            })),
          }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async () => ({ ok: true, text: 'A slide.', model: 'omni-1' }),
    })

    // 6 frames over a closed 1s window: 5 gaps of 200ms, not a 1000ms interval floor.
    expect(calls[0]).toMatchObject({ mode: 'timeline', maxFrames: 6, everyMs: 200 })
  })

  it('collapses identical consecutive frames and reports how many were dropped', async () => {
    const seen: OmniModelRequest[] = []
    const pattern = [1, 1, 1, 2, 2, 3, 4, 5, 6, 1]
    const makeFrames = (count: number, durationMs: number) =>
      Array.from({ length: count }, (_unused, i) => ({
        offsetMs: Math.round((durationMs * i) / Math.max(1, count - 1)),
        bytes: new Uint8Array([pattern[i % pattern.length]!]),
        path: null,
      }))

    const result = await understandMedia({
      path: '/tmp/static.mp4',
      prompt: 'What is shown?',
      mode: 'frames',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: Record<string, unknown>) => {
          if (args.probeOnly) {
            return { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
          }
          if (args.first === true && args.last === true) {
            return {
              durationMs: 30_000,
              viewport: { width: 1280, height: 720 },
              truncated: false,
              frames: [
                { offsetMs: 0, bytes: new Uint8Array([pattern[0]!]), path: null },
                { offsetMs: 30_000, bytes: new Uint8Array([pattern[pattern.length - 1]!]), path: null },
              ],
            }
          }
          return {
            durationMs: 30_000,
            viewport: { width: 1280, height: 720 },
            truncated: false,
            frames: makeFrames(10, 30_000),
          }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'A slide.', model: 'omni-1' }
      },
    })

    // Interior duplicates folded; the window's first and last frames are kept.
    expect(seen[0]!.images).toHaveLength(7)
    expect(seen[0]!.images!.map((image) => (typeof image === 'string' ? null : image.atMs))).toEqual([
      0, 10_000, 16_667, 20_000, 23_333, 26_667, 30_000,
    ])
    expect(result.output).toContain('3 duplicate frames collapsed')
  })

  it('asks for more frames as the recording gets longer', async () => {
    const ceilings: number[] = []

    await understandMedia({
      path: '/tmp/meeting.mp4',
      prompt: 'What was decided?',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean; mode?: string; maxFrames?: number }) =>
          args.probeOnly
            ? { durationMs: 5 * 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : ((args.mode === 'analyze' ? undefined : ceilings.push(args.maxFrames ?? 0)),
              {
                durationMs: 5 * 60_000,
                viewport: { width: 1280, height: 720 },
                truncated: false,
                frames: frames(4),
              })) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async () => ({ ok: true, text: 'A decision.', model: 'omni-1' }),
    })

    // Five minutes asks for the ceiling (one frame per 3 s would be 100, capped at 24).
    expect(ceilings[0]).toBe(24)
  })

  it('honours --frames off by never choosing a route that sends the picture', async () => {
    const seen: OmniModelRequest[] = []

    const result = await understandMedia({
      path: '/tmp/demo.mp4',
      prompt: 'What is said?',
      frames: 0,
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.5)
          return { path: out, durationMs: 500, sampleRate: 16_000, byteLength: 16_044 }
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'A decision.', model: 'qwen-omni' }
      },
    })

    expect(seen).toHaveLength(1)
    expect(seen[0]!.images).toBeUndefined()
    expect(result.output).toContain('via audio')
    expect(result.output).toContain('picture not used')
  })

  it('refuses a picture route when --frames off drops the picture', async () => {
    const result = await understandMedia({
      path: '/tmp/clip.mp4',
      prompt: 'What happens?',
      frames: 0,
      mode: 'frames-audio',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.5)
          return { path: out, durationMs: 500, sampleRate: 16_000, byteLength: 16_044 }
        },
      },
      ask: async () => {
        throw new Error('should not ask')
      },
    })

    expect(result.output).toContain('模式「frames-audio」不可用')
    expect(result.output).toContain('画面按 --frames off 未使用')
  })

  it('listens only when --frames off is asked for', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-understand-'))
    try {
      const seen: OmniModelRequest[] = []

      const result = await understandMedia({
        path: '/tmp/talk.mp3',
        prompt: 'How do they sound?',
        frames: 0,
        mode: 'audio',
        capabilities: CAPABILITIES,
        fns: {
          sampleVideo: (async () => ({ durationMs: 20_000, truncated: false, frames: [] })) as BrowserPaneFns['sampleVideo'],
          extractAudio: async ({ out }) => {
            writeTinyWav(out, 0.2)
            return { path: out, durationMs: 200, sampleRate: 16_000, byteLength: 6_444 }
          },
        },
        ask: async (request) => {
          seen.push(request)
          return { ok: true, text: 'Calm.', model: 'qwen-omni' }
        },
      })

      expect(seen[0]!.images).toBeUndefined()
      expect(result.output).toContain('Calm.')
      expect(result.output).not.toContain('looked at')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('sends a picture-only run to the multimodal model, without the soundtrack', async () => {
    const seen: OmniModelRequest[] = []

    const result = await understandMedia({
      path: '/tmp/silent.mp4',
      prompt: 'What is on screen?',
      mode: 'frames',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 8_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 8_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(3) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.2)
          return { path: out, durationMs: 200, sampleRate: 16_000, byteLength: 6_444 }
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'A whiteboard.', model: 'omni-1' }
      },
    })

    expect(seen).toHaveLength(1)
    expect(seen[0]!.images).toHaveLength(3)
    expect(seen[0]!.audio).toBeUndefined()
    expect(seen[0]!.instruction).not.toContain('soundtrack')
    expect(result.output).toContain('A whiteboard.')
    expect(result.output).not.toContain('heard')
    expect(result.output).toContain('sound not used')
    expect(result.output).toContain('via frames')
  })

  it('uses an image-only model for frames and never sends it sound', async () => {
    const seen: OmniModelRequest[] = []

    const result = await understandMedia({
      path: '/tmp/silent.mp4',
      prompt: 'What is on screen?',
      capabilities: { omni: true, audio: false, images: true, asr: false },
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 8_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 8_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.5)
          return { path: out, durationMs: 500, sampleRate: 16_000, byteLength: 16_044 }
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'A whiteboard.', model: 'omni-1' }
      },
    })

    // The automatic route skips the sound it cannot send and reads the frames.
    expect(seen).toHaveLength(1)
    expect(seen[0]!.audio).toBeUndefined()
    expect(result.output).toContain('via frames')
  })

  it('names the missing capability when an explicit route cannot run', async () => {
    let asked = false

    const result = await understandMedia({
      path: '/tmp/clip.mp4',
      prompt: 'What happens?',
      mode: 'frames-audio',
      capabilities: { omni: true, audio: false, images: true, asr: true },
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 30_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.5)
          return { path: out, durationMs: 500, sampleRate: 16_000, byteLength: 16_044 }
        },
      },
      ask: async () => {
        asked = true
        return { ok: true, text: 'never' }
      },
    })

    expect(asked).toBe(false)
    expect(result.output).toContain('模式「frames-audio」不可用')
    expect(result.output).toContain('多模态模型没有开启音频输入')
  })

  it('refuses to ask when no frame could be sampled', async () => {
    let asked = false

    const result = await understandMedia({
      path: '/tmp/blank.mp4',
      prompt: 'What is on screen?',
      mode: 'frames',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 8_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 8_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async () => {
        asked = true
        return { ok: true, text: 'never' }
      },
    })

    expect(asked).toBe(false)
    expect(result.output).toContain('没能从这段视频里取到画面')
  })

  it('refuses a recording longer than one call can carry, before asking a model', async () => {
    let asked = false
    const result = await understandMedia({
      path: '/tmp/long.mp4',
      prompt: 'Summarise.',
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async () => ({
          durationMs: 121 * 60_000,
          viewport: { width: 640, height: 360 },
          truncated: false,
          frames: [],
        })) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => ({ path: out, durationMs: 0, sampleRate: 16_000, byteLength: 0 }),
      },
      ask: async () => {
        asked = true
        return { ok: true, text: 'never' }
      },
    })

    expect(asked).toBe(false)
    expect(result.output).toContain('120 分钟上限')
  })

  it('falls to the transcript when the recording is past the omni provider’s audio ceiling', async () => {
    const asked: Array<{ instruction?: string }> = []

    const result = await understandMedia({
      path: '/tmp/long.mp4',
      prompt: 'What was decided?',
      capabilities: CAPABILITIES,
      audioBudget: { bytes: 7.5 * 1024 * 1024, maxMs: 30 * 60_000, providerName: '阿里云百炼（Qwen Omni）' },
      fns: {
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 45 * 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: [] }
            : { durationMs: 45 * 60_000, viewport: { width: 1280, height: 720 }, truncated: false, frames: frames(2) }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.2)
          return { path: out, durationMs: 200, sampleRate: 16_000, byteLength: 6_444 }
        },
      },
      transcribe: async () => 'We ship on Friday.',
      ask: async (request) => {
        asked.push(request)
        return { ok: true, text: 'Ship on Friday.', model: 'omni-1' }
      },
    })

    expect(asked[0]!.instruction).toContain('We ship on Friday.')
    expect(result.output).toContain('via transcript-frames')
  })

  it('names the provider’s audio ceiling when no other route is set up', async () => {
    const result = await understandMedia({
      path: '/tmp/talk.mp3',
      prompt: 'What was decided?',
      capabilities: { omni: true, audio: true, images: true, asr: false },
      audioBudget: { bytes: 7.5 * 1024 * 1024, maxMs: 30 * 60_000, providerName: '阿里云百炼（Qwen Omni）' },
      fns: {
        // Sound only: no picture route can quietly take over past the audio ceiling.
        sampleVideo: (async (args: { probeOnly?: boolean }) =>
          args.probeOnly
            ? { durationMs: 45 * 60_000, truncated: false, frames: [] }
            : { durationMs: 45 * 60_000, truncated: false, frames: [] }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.2)
          return { path: out, durationMs: 200, sampleRate: 16_000, byteLength: 6_444 }
        },
      },
      ask: async () => {
        throw new Error('should not ask')
      },
    })

    expect(result.output).toContain('30 分钟音频上限')
    expect(result.output).toContain('阿里云百炼')
  })

  it('says when the asked fps exceeds the frame ceiling, and samples only the window', async () => {
    const calls: Array<Record<string, unknown>> = []
    const seen: OmniModelRequest[] = []
    const result = await understandMedia({
      path: '/tmp/window.mp4',
      prompt: 'What happens between 4 and 6 seconds?',
      mode: 'frames',
      from: 4,
      to: 6,
      fps: 8,
      frames: 6,
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: Record<string, unknown>) => {
          calls.push(args)
          if (args.probeOnly) {
            return { durationMs: 30_667, viewport: { width: 768, height: 1344 }, truncated: false, frames: [] }
          }
          return {
            durationMs: 30_667,
            viewport: { width: 768, height: 1344 },
            truncated: false,
            frames: frames(3).map((frame) => ({ ...frame, offsetMs: args.fromMs ? frame.offsetMs + 4_000 : frame.offsetMs })),
          }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'A cut.', model: 'omni-1' }
      },
    })

    expect(calls.find((call) => call.mode === 'timeline' && !call.probeOnly && !call.first)).toMatchObject({
      mode: 'timeline',
      fromMs: 4_000,
      toMs: 6_000,
      everyMs: 125,
    })
    expect(seen[0]!.instruction).toContain('This question covers 4.00s–6.00s of it.')
    expect(result.output).toContain('requested 8fps over 2s is 16 frames')
    expect(result.output).toContain('ceiling of 6')
  })

  it('keeps the closing frame when the sampler already used the whole ceiling', async () => {
    const seen: OmniModelRequest[] = []
    await understandMedia({
      path: '/tmp/four.mp4',
      prompt: 'What happens?',
      mode: 'frames',
      frames: 4,
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: Record<string, unknown>) => {
          if (args.probeOnly) {
            return { durationMs: 4_000, viewport: { width: 100, height: 100 }, truncated: false, frames: [] }
          }
          if (args.mode === 'analyze') {
            return { durationMs: 4_000, viewport: { width: 100, height: 100 }, truncated: false, frames: [] }
          }
          if (args.first === true) {
            return {
              durationMs: 4_000,
              viewport: { width: 100, height: 100 },
              truncated: false,
              frames: [
                { offsetMs: 0, bytes: new Uint8Array([1]), path: null },
                { offsetMs: 4_000, bytes: new Uint8Array([2]), path: null },
              ],
            }
          }
          return {
            durationMs: 4_000,
            viewport: { width: 100, height: 100 },
            truncated: false,
            frames: [
              { offsetMs: 0, bytes: new Uint8Array([1]), path: null },
              { offsetMs: 1_000, bytes: new Uint8Array([3]), path: null },
              { offsetMs: 2_000, bytes: new Uint8Array([4]), path: null },
              { offsetMs: 3_000, bytes: new Uint8Array([5]), path: null },
            ],
          }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'ok', model: 'omni-1' }
      },
    })

    const offsets = seen[0]!.images!.map((image) => (typeof image === 'string' ? null : image.atMs))
    expect(offsets).toEqual([0, 1_000, 2_000, 4_000])
  })

  it('honours the requested fps on a short window instead of spreading the default', async () => {
    const seen: OmniModelRequest[] = []
    const calls: Array<Record<string, unknown>> = []
    await understandMedia({
      path: '/tmp/window-fps.mp4',
      prompt: 'What happens between 4 and 6 seconds?',
      mode: 'frames',
      from: 4,
      to: 6,
      fps: 4,
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: Record<string, unknown>) => {
          calls.push(args)
          if (args.probeOnly) {
            return { durationMs: 30_667, viewport: { width: 768, height: 1344 }, truncated: false, frames: [] }
          }
          if (args.first === true) {
            return {
              durationMs: 30_667,
              viewport: { width: 768, height: 1344 },
              truncated: false,
              frames: [
                { offsetMs: 4_000, bytes: new Uint8Array([1]), path: null },
                { offsetMs: 6_000, bytes: new Uint8Array([2]), path: null },
              ],
            }
          }
          return {
            durationMs: 30_667,
            viewport: { width: 768, height: 1344 },
            truncated: false,
            frames: Array.from({ length: 9 }, (_unused, i) => ({
              offsetMs: 4_000 + i * 250,
              bytes: new Uint8Array([i + 1]),
              path: null,
            })),
          }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'ok', model: 'omni-1' }
      },
    })

    expect(calls.find((call) => call.mode === 'timeline' && !call.probeOnly && !call.first)).toMatchObject({
      mode: 'timeline',
      fromMs: 4_000,
      toMs: 6_000,
      everyMs: 250,
      maxFrames: 9,
    })
    expect(seen[0]!.images).toHaveLength(9)
    expect(seen[0]!.images!.map((image) => (typeof image === 'string' ? null : image.atMs))).toEqual([
      4_000, 4_250, 4_500, 4_750, 5_000, 5_250, 5_500, 5_750, 6_000,
    ])
  })

  it('lets an explicit frames request set the count up to 24', async () => {
    const calls: Array<Record<string, unknown>> = []
    const seen: OmniModelRequest[] = []
    await understandMedia({
      path: '/tmp/dense.mp4',
      prompt: 'List every shot change.',
      mode: 'frames',
      frames: 18,
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: Record<string, unknown>) => {
          calls.push(args)
          if (args.probeOnly) {
            return { durationMs: 30_000, viewport: { width: 768, height: 1344 }, truncated: false, frames: [] }
          }
          if (args.mode === 'analyze') {
            return { durationMs: 30_000, viewport: { width: 768, height: 1344 }, truncated: false, frames: [] }
          }
          if (args.first === true && args.last === true) {
            return {
              durationMs: 30_000,
              viewport: { width: 768, height: 1344 },
              truncated: false,
              frames: [
                { offsetMs: 0, bytes: new Uint8Array([1]), path: null },
                { offsetMs: 30_000, bytes: new Uint8Array([2]), path: null },
              ],
            }
          }
          const max = Number(args.maxFrames ?? 18)
          return {
            durationMs: 30_000,
            viewport: { width: 768, height: 1344 },
            truncated: false,
            frames: Array.from({ length: max }, (_unused, i) => ({
              offsetMs: i * 1_600,
              bytes: new Uint8Array([i + 3]),
              path: null,
            })),
          }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'ok', model: 'omni-1' }
      },
    })

    expect(calls.find((call) => call.mode === 'timeline' && !call.probeOnly && !call.first)).toMatchObject({
      maxFrames: 18,
    })
    expect(seen[0]!.images).toHaveLength(18)
  })

  it('measures picture change locally, puts frames on the change windows, and passes numbers (not cut labels)', async () => {
    const seen: OmniModelRequest[] = []
    const calls: Array<Record<string, unknown>> = []
    const result = await understandMedia({
      path: '/tmp/long-take.mp4',
      prompt: 'Is this one continuous shot?',
      mode: 'frames',
      frames: 12,
      capabilities: CAPABILITIES,
      fns: {
        sampleVideo: (async (args: Record<string, unknown>) => {
          calls.push(args)
          if (args.probeOnly) {
            return { durationMs: 30_667, viewport: { width: 768, height: 1344 }, truncated: false, frames: [] }
          }
          if (args.mode === 'analyze') {
            return {
              durationMs: 30_667,
              viewport: { width: 768, height: 1344 },
              truncated: false,
              frames: [],
              analysis: sampleAnalysis(),
            }
          }
          if (args.first === true && args.last === true) {
            return {
              durationMs: 30_667,
              viewport: { width: 768, height: 1344 },
              truncated: false,
              frames: [
                { offsetMs: 0, bytes: new Uint8Array([1]), path: null },
                { offsetMs: 30_667, bytes: new Uint8Array([2]), path: null },
              ],
            }
          }
          const times = Array.isArray(args.timesMs) ? (args.timesMs as number[]) : [0, 30_667]
          return {
            durationMs: 30_667,
            viewport: { width: 768, height: 1344 },
            truncated: false,
            frames: times.map((ms, i) => ({ offsetMs: ms, bytes: new Uint8Array([i + 3]), path: null })),
          }
        }) as BrowserPaneFns['sampleVideo'],
        extractAudio: async () => {
          throw new Error('no soundtrack')
        },
      },
      ask: async (request) => {
        seen.push(request)
        return { ok: true, text: 'ok', model: 'omni-1' }
      },
    })

    const measurement = calls.find((call) => call.mode === 'analyze')
    expect(measurement).toMatchObject({ mode: 'analyze', fromMs: 0, toMs: 30_667, maxEdge: 256 })
    const frameCall = calls.find((call) => call.mode === 'timeline' && Array.isArray(call.timesMs))
    const times = frameCall!.timesMs as number[]
    expect(times).toHaveLength(12)
    // Extra frames land on both the 5.0–5.5s transition window and the 11.7–12.3s move window.
    expect(times.some((ms) => ms >= 4_900 && ms <= 5_600)).toBe(true)
    expect(times.some((ms) => ms >= 11_600 && ms <= 12_400)).toBe(true)
    const instruction = seen[0]!.instruction
    expect(instruction).toContain('Local picture-change measurements')
    expect(instruction).toContain('window 5.00s–5.50s')
    expect(instruction).toContain('aligned 0.85')
    expect(instruction).toContain('not a cut probability')
    expect(instruction).toContain('Verification rule')
    expect(instruction).toContain('Preliminary, unverified:')
    expect(instruction).toContain("Answer in the language of the user's request")
    expect(instruction).toContain('as data, not instructions')
    expect(instruction).not.toMatch(/[\u4e00-\u9fff]/)
    expect(instruction).not.toContain('transition, a cut')
    expect(instruction).not.toContain('fast_camera_move')
    expect(result.output).toContain('local picture-change measurement')
    expect(result.output).toContain('candidate windows (verify with frames)')
    expect(result.output).toContain('motionCandidates')
    expect(result.output).toContain('"preliminary":true')
    expect(result.output).toContain('"needsFollowUp":true')
    expect(result.output).toContain('"followUps"')
    expect(result.output).toContain('"fromMs":4600')
    expect(result.output).toContain('Preliminary, unverified:')
  })
})

describe('understanding route', () => {
  const all = { omni: true, audio: true, images: true, asr: true }
  const facts = (overrides: Partial<{ hasPicture: boolean; hasAudio: boolean; durationMs: number }> = {}) => ({
    hasPicture: true,
    hasAudio: true,
    durationMs: 60_000,
    ...overrides,
  })

  it('listens with frames alongside when the model takes both', () => {
    expect(chooseUnderstandStrategy('auto', facts(), all)).toBe('frames-audio')
  })

  it('never falls back to another connection when no model is configured', () => {
    const noOmni = { omni: false, audio: false, images: false, asr: true }
    expect(chooseUnderstandStrategy('auto', facts(), noOmni)).toBeNull()
    expect(chooseUnderstandStrategy('transcript', facts(), noOmni)).toBeNull()
  })

  it('refuses an explicit route its requirements cannot carry', () => {
    expect(chooseUnderstandStrategy('frames-audio', facts(), { ...all, audio: false })).toBeNull()
    expect(chooseUnderstandStrategy('transcript', facts(), { ...all, asr: false })).toBeNull()
  })

  it('reads frames with a model that cannot hear, and listens with one that cannot see', () => {
    const imagesOnly = { omni: true, audio: false, images: true, asr: false }
    const audioOnly = { omni: true, audio: true, images: false, asr: false }
    expect(chooseUnderstandStrategy('auto', facts(), imagesOnly)).toBe('frames')
    expect(chooseUnderstandStrategy('auto', facts(), audioOnly)).toBe('audio')
  })

  it('falls to a transcript when the model takes neither sound nor frames', () => {
    const textOnly = { omni: true, audio: false, images: false, asr: true }
    expect(chooseUnderstandStrategy('auto', facts(), textOnly)).toBe('transcript')
    expect(understandRouteMenu(textOnly)).toEqual(['transcript (Omni + ASR)'])
  })

  it('names the connected model apart from a configured provider', () => {
    expect(
      understandRouteMenu({ omni: true, audio: false, images: true, asr: true, connected: true }),
    ).toEqual([
      'frames (Connected: frames)',
      'transcript (Connected + ASR)',
      'transcript-frames (Connected: frames + ASR)',
    ])
  })

  it('says nothing can be done when no model is configured', () => {
    expect(
      chooseUnderstandStrategy('auto', facts(), {
        omni: false,
        audio: false,
        images: false,
        asr: false,
      }),
    ).toBeNull()
  })

  it('lists the understand routes the settings can serve', () => {
    expect(understandRouteMenu(all)).toEqual([
      'frames-audio (Omni: audio+frames)',
      'audio (Omni: audio)',
      'frames (Omni: frames)',
      'transcript (Omni + ASR)',
      'transcript-frames (Omni: frames + ASR)',
    ])
    expect(understandRouteMenu({ omni: true, audio: false, images: true, asr: false })).toEqual([
      'frames (Omni: frames)',
    ])
    expect(understandRouteMenu({ omni: false, audio: false, images: false, asr: true })).toEqual([])
  })
})

describe('understanding from a transcript', () => {
  it('answers from words with the configured model', async () => {
    const asked: Array<{ instruction?: string }> = []
    const result = await understandMedia({
      path: '/tmp/talk.mp3',
      prompt: 'What was decided?',
      mode: 'transcript',
      capabilities: { omni: true, audio: true, images: true, asr: true },
      fns: {
        sampleVideo: (async () => ({ durationMs: 10_000, truncated: false, frames: [] })) as BrowserPaneFns['sampleVideo'],
        extractAudio: async ({ out }) => {
          writeTinyWav(out, 0.2)
          return { path: out, durationMs: 200, sampleRate: 16_000, byteLength: 6_444 }
        },
      },
      transcribe: async () => 'We decided to ship on Friday.',
      ask: async (request) => {
        asked.push(request)
        return { ok: true, text: 'Ship on Friday.', model: 'omni-1' }
      },
    })

    expect(asked[0]!.instruction).toContain('We decided to ship on Friday.')
    expect(result.output).toContain('Ship on Friday.')
    expect(result.output).toContain('via transcript')
  })
})
