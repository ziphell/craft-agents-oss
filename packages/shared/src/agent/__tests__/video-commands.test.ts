import { afterEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  executeVideoToolCommand,
  getVideoToolHelp,
} from '../video-commands'
import type { BrowserPaneFns } from '../browser-pane'
import {
  setTimelineExportHost,
  type TimelineExportHost,
  type TimelineExportJob,
  type TimelineExportJobInput,
} from '../../timeline/export-host'
import { probeTimelineSources } from '../../timeline/probe-node'

const FIXTURE = join(import.meta.dir, 'fixtures', 'tiny.mp4')

afterEach(() => {
  setTimelineExportHost(null)
})

function emptyFns(overrides: Partial<BrowserPaneFns> = {}): BrowserPaneFns {
  return { ...overrides } as unknown as BrowserPaneFns
}

async function run(command: string | string[], fns: BrowserPaneFns = emptyFns()) {
  return executeVideoToolCommand({ command, fns, sessionId: 'video-test' })
}

function writeTinyWav(path: string, seconds = 0.4): void {
  const rate = 16_000
  const frames = Math.round(seconds * rate)
  const data = Buffer.alloc(frames * 2)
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

describe('video_tool commands', () => {
  it('answers --help with every transform', async () => {
    const help = getVideoToolHelp()
    expect(help).toContain('video_tool — change one media file')
    for (const verb of ['trim', 'split', 'compress', 'crop', 'mute', 'extract-audio']) {
      expect(help).toContain(verb)
    }
    expect(help).not.toContain('probe <path>')
    expect(help).not.toContain('strip-audio')
    const result = await run(['help'])
    expect(result.output).toContain('video_tool — change one media file')
  })

  it('rejects an unknown or missing command', async () => {
    const text = await executeVideoToolCommand({ command: 'bogus x', fns: emptyFns(), sessionId: 's' })
    expect(text.output).toContain('Unknown video_tool command')
    await expect(executeVideoToolCommand({ command: '', fns: emptyFns(), sessionId: 's' })).rejects.toThrow(
      'Missing command',
    )
  })

  it('trims losslessly keeping audio, and splits at time points', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-video-test-'))
    try {
      const trimmed = join(dir, 'cut.mp4')
      const res = await run(`trim ${FIXTURE} --from 0s --to 0.5s --out ${trimmed}`)
      expect(res.output).toContain('copied untouched')
      const [probe] = await probeTimelineSources([trimmed])
      expect(probe?.duration ?? 0).toBeGreaterThan(0.25)
      expect(probe?.duration ?? 0).toBeLessThan(0.8)
      expect(probe?.hasAudio).toBe(true)

      const dirOut = join(dir, 'segments')
      const split = await run(`split ${FIXTURE} --at 0.5s --out ${dirOut}`)
      expect(split.output).toContain('Split')
      expect(existsSync(join(dirOut, 'segment-01.mp4'))).toBe(true)
      expect(existsSync(join(dirOut, 'segment-02.mp4'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('mutes losslessly and extracts audio with --copy', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-video-test-'))
    try {
      const muted = join(dir, 'muted.mp4')
      const mute = await run(`mute ${FIXTURE} --out ${muted}`)
      expect(mute.output).toContain('audio track removed')
      const [probe] = await probeTimelineSources([muted])
      expect(probe?.hasAudio).toBe(false)
      expect(probe?.width).toBe(64)

      const audio = join(dir, 'sound.m4a')
      const extracted = await run(`extract-audio ${FIXTURE} --out ${audio} --copy`)
      expect(extracted.output).toContain('AAC audio')
      expect(existsSync(audio)).toBe(true)
      await expect(run(`extract-audio ${FIXTURE} --out ${join(dir, 'a.m4a')} --copy --format mp3`)).rejects.toThrow(
        '--copy keeps the original audio stream',
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('writes MP3 when the name or --format asks for it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-video-mp3-'))
    try {
      const out = join(dir, 'demo.mp3')
      const fns = emptyFns({
        extractAudio: async ({ out: wav }) => {
          writeTinyWav(wav, 0.5)
          return { path: wav, durationMs: 500, sampleRate: 16_000, byteLength: 16_044 }
        },
      })
      const result = await run(`extract-audio ${FIXTURE} --out ${out}`, fns)
      expect(result.output).toContain('32 kbps mono MP3')
      const bytes = readFileSync(out)
      expect(bytes.length).toBeGreaterThan(1_000)
      const head = Buffer.from(bytes.subarray(0, 4)).toString('latin1')
      expect(head === 'LAME' || bytes[0] === 0xff).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('copies PCM with --copy and refuses --copy options a stream cannot keep', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-video-copy-'))
    try {
      const src = join(dir, 'demo.wav')
      const out = join(dir, 'copy.wav')
      writeTinyWav(src, 0.5)
      const fns = emptyFns()
      await expect(run(`extract-audio ${FIXTURE}`, fns)).rejects.toThrow('extract-audio needs --out <file>')
      const result = await run(`extract-audio ${src} --out ${out} --copy`, fns)
      expect(result.output).toContain('copied untouched')
      expect(result.output).toContain('PCM audio')
      expect(readFileSync(out).subarray(0, 4).toString('ascii')).toBe('RIFF')
      await expect(run(`extract-audio ${src} --out ${join(dir, 'a.m4a')} --copy --format mp3`, fns)).rejects.toThrow(
        '--copy keeps the original audio stream',
      )
      await expect(run(`extract-audio ${src} --out ${join(dir, 'a.mp3')} --copy`, fns)).rejects.toThrow(
        'cannot hold PCM audio',
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('extracts WAV through the decoder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-video-test-'))
    try {
      const out = join(dir, 'sound.wav')
      const fns = emptyFns({
        extractAudio: async ({ out: target }) => {
          writeTinyWav(target, 0.3)
          return { path: target, durationMs: 300, sampleRate: 16_000, byteLength: 300 * 32 }
        },
      })
      const res = await run(`extract-audio ${FIXTURE} --out ${out}`, fns)
      expect(res.output).toContain('16 kHz mono')
      expect(existsSync(out)).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('compresses and crops through the timeline export host', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-video-test-'))
    const calls: TimelineExportJobInput[] = []
    const host: TimelineExportHost = {
      start(input): TimelineExportJob {
        calls.push(input)
        mkdirSync(dirname(input.outPath), { recursive: true })
        writeFileSync(input.outPath, 'fake-render')
        const job: TimelineExportJob = {
          id: `job-${calls.length}`,
          sessionId: input.sessionId,
          name: input.name,
          outPath: input.outPath,
          container: input.container,
          audioOnly: false,
          status: 'completed',
          startedAt: Date.now(),
          duration: input.document.tracks[0]?.clips[0]?.duration ?? 1,
        }
        queueMicrotask(() => input.onFinished?.(job))
        return { ...job, status: 'running' }
      },
      status: () => null,
      list: () => [],
      cancel: () => true,
    }
    setTimelineExportHost(host)
    try {
      const out = join(dir, 'small.mp4')
      const res = await run(`compress ${FIXTURE} --width 32 --quality medium --out ${out}`)
      expect(res.output).toContain('32x32')
      expect(existsSync(out)).toBe(true)
      expect(calls[0]?.options?.width).toBe(32)
      expect(calls[0]?.options?.height).toBe(32)
      expect(calls[0]?.options?.quality).toBe('medium')
      expect(calls[0]?.document.tracks[0]?.clips[0]?.src).toBe(FIXTURE)

      const cropped = join(dir, 'crop.mp4')
      const crop = await run(`crop ${FIXTURE} --x 8 --y 8 --w 32 --h 32 --out ${cropped}`)
      expect(crop.output).toContain('cropped 32x32')
      const clip = calls[1]?.document.tracks[0]?.clips[0]
      expect(clip?.crop?.x).toBeCloseTo(8 / 64)
      expect(clip?.crop?.y).toBeCloseTo(8 / 64)
      expect(clip?.crop?.w).toBeCloseTo(32 / 64)
      expect(clip?.crop?.h).toBeCloseTo(32 / 64)
      expect(calls[1]?.options?.width).toBe(32)

      const cut = join(dir, 'reenc.mp4')
      const trim = await run(`trim ${FIXTURE} --from 0s --to 0.5s --reencode --out ${cut}`)
      expect(trim.output).toContain('re-encoded')
      expect(calls[2]?.document.tracks[0]?.clips[0]?.duration).toBeCloseTo(0.5)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses compress/crop on a file with no picture', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-video-test-'))
    try {
      const wav = join(dir, 'a.wav')
      writeTinyWav(wav)
      await expect(run(`compress ${wav} --width 100 --out ${join(dir, 'x.mp4')}`)).rejects.toThrow('no video track')
      await expect(run(`crop ${wav} --w 10 --h 10 --out ${join(dir, 'x.mp4')}`)).rejects.toThrow('no picture')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
