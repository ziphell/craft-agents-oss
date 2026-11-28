/**
 * `silk-tool decode` — a Tencent SILK voice bubble, as a WAV any engine can read.
 *
 * WeChat's own voice payload is SILK: a codec from the QQ family that no model reads, no local
 * speech engine decodes, and ffmpeg does not carry. iLink usually ships the platform's transcript
 * beside the audio, but when it does not, the recording is the only copy of what the person said —
 * so the app has to be able to open it.
 *
 * The decoding is `silk-wasm` (Tencent's codec compiled to wasm), kept **outside** the bundle
 * (`external`) because it loads `silk.wasm` from its own directory: `scripts/build-cli-tools.ts`
 * copies the package beside the bundles, the same way `sharp` and `sherpa-onnx-node` travel.
 *
 * What comes out is what speech-to-text wants: 16 kHz mono 16-bit PCM in a plain RIFF/WAVE
 * container. Resampling happens inside the decoder, so a 24 kHz bubble comes out at the rate the
 * engines expect without a second tool.
 *
 *   silk-tool decode voice.silk -o voice.wav [--rate 16000]
 *
 * One JSON object on stdout, like every other tool here.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { decode, isSilk } from 'silk-wasm'
import { fail, integer, parseArgs, text } from './args'

const USAGE = `Usage:
  silk-tool decode <file.silk> -o <out.wav> [--rate 16000]

Turns a Tencent SILK voice payload into a WAV file: mono, 16-bit, at --rate
(16000 by default — what speech engines here expect). The decoder resamples
inside wasm, so the source rate does not matter.

Answers one JSON object on stdout:
  {"ok":true,"path":"…","sampleRate":16000,"durationMs":2400,"bytes":76844}`

interface WavHeaderOptions {
  sampleRate: number
  channels: number
  bitsPerSample: number
  dataBytes: number
}

/** The 44-byte canonical RIFF/WAVE header — no metadata, nothing a reader has to interpret. */
function wavHeader({ sampleRate, channels, bitsPerSample, dataBytes }: WavHeaderOptions): Buffer {
  const blockAlign = channels * (bitsPerSample / 8)
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + dataBytes, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16) // PCM format chunk size
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * blockAlign, 28) // byte rate
  header.writeUInt16LE(blockAlign, 32)
  header.writeUInt16LE(bitsPerSample, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(dataBytes, 40)
  return header
}

async function decodeCommand(argv: readonly string[]): Promise<void> {
  const parsed = parseArgs(argv)
  const input = parsed.positional[0]
  if (!input) fail('decode needs a SILK file: silk-tool decode <file.silk> -o <out.wav>')

  const output = text(parsed, 'output')
  if (!output) fail('decode writes a file: name it with -o <out.wav>')

  const rate = integer(parsed, 'rate') ?? 16_000
  if (rate < 8_000 || rate > 48_000) fail(`--rate must be between 8000 and 48000, not ${rate}`)

  const source = readFileSync(input)
  // A payload that is not SILK at all is a caller mistake, not a decoding failure: say which.
  if (!isSilk(source)) fail(`${input} is not a SILK voice payload (no #!SILK header)`)

  const decoded = await decode(source, rate).catch((error: unknown) =>
    fail(`silk decode failed: ${error instanceof Error ? error.message : String(error)}`),
  )

  const pcm = Buffer.from(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength)
  writeFileSync(output, Buffer.concat([wavHeader({ sampleRate: rate, channels: 1, bitsPerSample: 16, dataBytes: pcm.byteLength }), pcm]))

  process.stdout.write(
    `${JSON.stringify({
      ok: true,
      path: output,
      sampleRate: rate,
      durationMs: Math.round(decoded.duration),
      bytes: pcm.byteLength,
    })}\n`,
  )
}

async function main(argv: readonly string[]): Promise<void> {
  const [command, ...rest] = argv
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    process.stdout.write(`${USAGE}\n`)
    return
  }
  if (command === 'decode') return decodeCommand(rest)
  fail(`unknown command "${command}" — try --help`)
}

await main(process.argv.slice(2))
