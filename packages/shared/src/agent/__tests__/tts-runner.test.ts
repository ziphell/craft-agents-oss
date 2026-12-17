import { describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_TTS_CONFIG } from '../../media/tts-config.ts'
import { runTtsSynthesis } from '../tts-runner.ts'

function streamResponse(lines: string[]): Response {
  const payload = `${lines.join('\n')}\n`
  let sent = false
  const reader = {
    read: async () => {
      if (sent) return { done: true, value: undefined }
      sent = true
      return { done: false, value: new TextEncoder().encode(payload) }
    },
  }
  return {
    ok: true,
    status: 200,
    body: { getReader: () => reader },
    text: async () => '',
  } as unknown as Response
}

const encoder = (value: unknown): string => JSON.stringify(value)

describe('shared TTS runner', () => {
  test('masks, synthesizes, writes the mp3 and SRT, and offsets cues', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-tts-runner-'))
    try {
      const audio = Buffer.from([1, 2, 3, 4]).toString('base64')
      let sentBody: Record<string, unknown> = {}
      const ready: string[] = []
      const response = streamResponse([
        encoder({ event: 'ready' }),
        encoder({ event: 'audio', audio }),
        encoder({
          event: 'alignment',
          text: '你好。再见',
          words: [
            { word: '你好', startTime: 0, endTime: 0.5 },
            { word: '。', startTime: 0.5, endTime: 0.6 },
            { word: '再见', startTime: 0.8, endTime: 1.4 },
          ],
        }),
        encoder({ event: 'final', reason: 'TTS_STREAM_FINAL_REASON_CLOSED' }),
      ])
      const outPath = join(dir, 'voice.mp3')
      const srtPath = join(dir, 'voice.srt')
      const result = await runTtsSynthesis({
        text: '你好。再见',
        outPath,
        srtPath,
        start: 5,
        wantTimestamps: true,
        allowEstimatedCues: true,
        config: DEFAULT_TTS_CONFIG,
        apiKey: 'test-key',
        maskingEnabled: true,
        maskText: async (text) => text.replace('你好', '**'),
        onReady: (masked) => ready.push(masked),
        fetchImpl: (async (_url: string, init?: RequestInit) => {
          sentBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
          return response
        }) as unknown as typeof fetch,
      })

      expect(result.ok).toBe(true)
      expect(sentBody.text).toBe('**。再见')
      expect(ready).toEqual(['**。再见'])
      expect(result.audioPath).toBe(outPath)
      expect(Array.from(readFileSync(outPath))).toEqual([1, 2, 3, 4])
      expect(result.duration).toBe(1.4)
      expect(result.voice).toBe(DEFAULT_TTS_CONFIG.voiceId)
      expect(result.cues).toEqual([
        { start: 5, end: 5.6, text: '你好。' },
        { start: 5.8, end: 6.4, text: '再见' },
      ])
      expect(result.srtWritten).toBe(true)
      expect(result.srtPath).toBe(srtPath)
      const srt = readFileSync(srtPath, 'utf8')
      expect(srt).toContain('00:00:05,000 --> 00:00:05,600')
      expect(srt).toContain('你好。')
      expect(srt).toContain('00:00:05,800 --> 00:00:06,400')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('fails closed when masking is on without a masker, or the masker throws', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-tts-runner-mask-'))
    try {
      const outPath = join(dir, 'voice.mp3')
      const noMasker = await runTtsSynthesis({
        text: '你好',
        outPath,
        maskingEnabled: true,
        config: DEFAULT_TTS_CONFIG,
        apiKey: 'test-key',
      })
      expect(noMasker.ok).toBe(false)
      expect(noMasker.message).toContain('没有提供掩码能力')

      const broken = await runTtsSynthesis({
        text: '你好',
        outPath,
        maskingEnabled: true,
        maskText: async () => {
          throw new Error('masker down')
        },
        config: DEFAULT_TTS_CONFIG,
        apiKey: 'test-key',
      })
      expect(broken.ok).toBe(false)
      expect(broken.message).toContain('PII 掩码失败')
      expect(broken.message).toContain('masker down')

      const empty = await runTtsSynthesis({
        text: '你好',
        outPath,
        maskingEnabled: true,
        maskText: async () => '   ',
        config: DEFAULT_TTS_CONFIG,
        apiKey: 'test-key',
      })
      expect(empty.ok).toBe(false)
      expect(empty.message).toContain('no text')
      expect(existsSync(outPath)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
