import { describe, expect, it } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { codecLabel, remuxRecording } from '../remux'

/** A valid 16 kHz mono WAV, so the container parser has real packets to copy. */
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

describe('remuxRecording', () => {
  it('copies an audio stream into a new container without re-encoding', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-remux-'))
    try {
      const src = join(dir, 'source.wav')
      const out = join(dir, 'copy.wav')
      writeTinyWav(src, 0.25)

      const result = await remuxRecording({ path: src, out, keep: 'audio' })

      expect(result.path).toBe(out)
      expect(result.codec.startsWith('pcm')).toBe(true)
      expect(codecLabel(result.codec)).toBe('PCM')
      expect(result.tracks).toBe(1)
      expect(result.droppedTracks).toBe(0)
      expect(result.channels).toBe(1)
      expect(result.sampleRate).toBe(16_000)
      expect(result.durationMs).toBeGreaterThan(200)
      expect(result.bytes).toBeGreaterThan(44)
      expect(readFileSync(out).subarray(0, 4).toString('ascii')).toBe('RIFF')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('trims a recording losslessly keeping all tracks', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-remux-'))
    try {
      const src = join(dir, 'source.wav')
      const out = join(dir, 'trimmed.wav')
      writeTinyWav(src, 1)

      const result = await remuxRecording({ path: src, out, keep: 'all', trimStartMs: 0, trimEndMs: 400 })

      expect(result.path).toBe(out)
      expect(result.tracks).toBe(1)
      expect(result.droppedTracks).toBe(0)
      expect(result.durationMs).toBeGreaterThan(300)
      expect(result.durationMs).toBeLessThan(500)
      expect(statSync(out).size).toBeLessThan(statSync(src).size)
      expect(readFileSync(out).subarray(0, 4).toString('ascii')).toBe('RIFF')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses to overwrite the source and names the containers it cannot write', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-remux-'))
    try {
      const src = join(dir, 'source.wav')
      writeTinyWav(src, 0.1)

      await expect(remuxRecording({ path: src, out: src, keep: 'audio' }))
        .rejects.toThrow('--out must be a different file')
      await expect(remuxRecording({ path: src, out: join(dir, 'copy.xyz'), keep: 'audio' }))
        .rejects.toThrow('Cannot tell the container')
      await expect(remuxRecording({ path: join(dir, 'missing.wav'), out: join(dir, 'a.wav'), keep: 'audio' }))
        .rejects.toThrow('No recording at')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses a clip with no picture, and a container that cannot hold the codec', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-remux-'))
    try {
      const src = join(dir, 'source.wav')
      writeTinyWav(src, 0.1)

      await expect(remuxRecording({ path: src, out: join(dir, 'silent.mp4'), keep: 'video' }))
        .rejects.toThrow('No video track')
      await expect(remuxRecording({ path: src, out: join(dir, 'sound.mp3'), keep: 'audio' }))
        .rejects.toThrow('cannot hold PCM audio')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
