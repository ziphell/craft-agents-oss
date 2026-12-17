/**
 * Original assets for the "蓝蝶" sample ad: procedural soundtrack, foley and a glow texture.
 *
 * Everything here is synthesized deterministically from a fixed seed, with no third-party audio
 * or imagery, so the sample bundle is self-contained and reproducible:
 *
 *   bun examples/motion/blue-butterfly-ad/tools/generate-assets.mjs
 *
 * Outputs (relative to the bundle):
 *   assets/soundtrack.wav  12s stereo bed, 120 BPM, warm pad + arpeggio, fades out
 *   assets/whoosh.wav      0.9s transition whoosh
 *   assets/tap.wav         0.22s UI tap
 *   assets/chime.wav       1.4s logo chime
 *   templates/blue-butterfly-film/assets/glow.png  512x512 neutral radial glow
 *
 * The ad is 12s with scene cuts at 2.4s / 5.4s / 8.4s; the music follows the same ladder.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const HERE = dirname(fileURLToPath(import.meta.url))
const BUNDLE = join(HERE, '..')
const ASSETS = join(BUNDLE, 'assets')
const FILM_ASSETS = join(BUNDLE, 'templates', 'blue-butterfly-film', 'assets')
mkdirSync(ASSETS, { recursive: true })
mkdirSync(FILM_ASSETS, { recursive: true })

const SR = 44100
const TAU = Math.PI * 2

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const smooth = (v) => {
  const x = clamp(v, 0, 1)
  return x * x * (3 - 2 * x)
}

/** 16-bit PCM WAV. Channels are arrays of samples in -1..1. */
function writeWav(path, channels) {
  const frames = channels[0].length
  const channelCount = channels.length
  const dataBytes = frames * channelCount * 2
  const buffer = Buffer.alloc(44 + dataBytes)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataBytes, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(channelCount, 22)
  buffer.writeUInt32LE(SR, 24)
  buffer.writeUInt32LE(SR * channelCount * 2, 28)
  buffer.writeUInt16LE(channelCount * 2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataBytes, 40)
  let offset = 44
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < channelCount; c += 1) {
      const sample = clamp(channels[c][i], -1, 1)
      buffer.writeInt16LE(Math.round(sample * 32767), offset)
      offset += 2
    }
  }
  writeFileSync(path, buffer)
  console.log(`wrote ${path} (${(buffer.length / 1024).toFixed(1)} KB)`)
}

function writePng(path, width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length, 0)
    const typed = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(typed) >>> 0, 0)
    return Buffer.concat([length, typed, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
  writeFileSync(path, png)
  console.log(`wrote ${path} (${(png.length / 1024).toFixed(1)} KB)`)
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let c = 0xffffffff
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/* ------------------------------------------------------------------ soundtrack */

const DURATION = 12
const FRAMES = DURATION * SR
const left = new Float64Array(FRAMES)
const right = new Float64Array(FRAMES)

const midi = (note) => 440 * Math.pow(2, (note - 69) / 12)

// Warm chord ladder following the cut points: Am9 -> Fmaj7 -> Cadd9 -> Am9 (resolve).
const CHORDS = [
  { at: 0.0, end: 2.4, notes: [45, 52, 57, 59, 60, 64] },
  { at: 2.4, end: 5.4, notes: [41, 48, 53, 57, 60, 64] },
  { at: 5.4, end: 8.4, notes: [36, 43, 48, 50, 55, 64] },
  { at: 8.4, end: 12.0, notes: [45, 52, 57, 60, 64, 69] },
]

function addSample(index, l, r) {
  if (index < 0 || index >= FRAMES) return
  left[index] += l
  right[index] += r
}

for (const [chordIndex, chord] of CHORDS.entries()) {
  const start = Math.floor(chord.at * SR)
  const end = Math.min(FRAMES, Math.floor(chord.end * SR) + Math.floor(0.45 * SR))
  const attack = Math.floor(0.28 * SR)
  const release = Math.floor(0.7 * SR)
  for (let n = start; n < end; n += 1) {
    const t = n / SR
    const local = n - start
    const remaining = Math.floor(chord.end * SR) - n
    const envIn = Math.min(1, local / attack)
    const envOut = remaining > 0 ? 1 : Math.max(0, 1 - -remaining / release)
    const env = smooth(envIn) * smooth(envOut)
    let l = 0
    let r = 0
    for (const [noteIndex, note] of chord.notes.entries()) {
      const freq = midi(note)
      const detune = 1 + (noteIndex % 2 === 0 ? -0.0025 : 0.0025)
      const phase = TAU * freq * t + noteIndex * 1.7
      const phaseDetuned = TAU * freq * detune * t + noteIndex * 0.9
      // Warm additive tone: fundamental plus a little body, no harsh highs.
      const toneA = Math.sin(phase) + 0.28 * Math.sin(2 * phase + 0.3) + 0.1 * Math.sin(3 * phase + 0.7)
      const toneB = Math.sin(phaseDetuned) + 0.2 * Math.sin(2 * phaseDetuned + 0.5)
      const slow = 0.78 + 0.22 * Math.sin(TAU * 0.11 * t + noteIndex * 0.8)
      const gain = 0.052 * slow * env
      const pan = (noteIndex / (chord.notes.length - 1) - 0.5) * 0.7
      l += toneA * gain * (1 - pan * 0.5)
      r += toneB * gain * (1 + pan * 0.5)
    }
    // Bass root, soft.
    const bassNote = chord.notes[0] - 12
    const bassFreq = midi(bassNote)
    const bass = Math.sin(TAU * bassFreq * t) * 0.14 * env * (0.75 + 0.25 * Math.sin(TAU * 0.5 * t))
    // A gentle pulse on the beat (120 BPM).
    const beatPhase = (t % 0.5) / 0.5
    const pulse = Math.exp(-beatPhase * 7) * 0.035 * Math.sin(TAU * midi(chord.notes[0] + 12) * t) * env
    addSample(n, (l + bass + pulse) * 0.9, (r + bass + pulse * 0.8) * 0.9)
    void chordIndex
  }
}

// Arpeggio: chord tones climbing/falling on eighth notes, ping-pong stereo, soft pluck envelope.
const ARP_PATTERN = [0, 2, 3, 4, 3, 2, 4, 5]
for (let step = 0; step < Math.floor(10.6 / 0.25); step += 1) {
  const at = 0.25 + step * 0.25
  const chord = CHORDS.find((entry) => at >= entry.at && at < entry.end)
  if (!chord) continue
  const note = chord.notes[ARP_PATTERN[step % ARP_PATTERN.length] % chord.notes.length] + 12
  const freq = midi(note)
  const start = Math.floor(at * SR)
  const length = Math.floor(0.55 * SR)
  const pan = step % 2 === 0 ? 0.28 : -0.28
  const accent = step % 4 === 0 ? 1 : 0.68
  for (let i = 0; i < length; i += 1) {
    const n = start + i
    if (n >= FRAMES) break
    const t = i / SR
    const env = Math.exp(-t * 7.5) * Math.min(1, t / 0.008)
    const tone =
      Math.sin(TAU * freq * t) +
      0.32 * Math.sin(TAU * freq * 2 * t) * Math.exp(-t * 12) +
      0.12 * Math.sin(TAU * freq * 3 * t) * Math.exp(-t * 18)
    const sample = tone * env * 0.075 * accent
    addSample(n, sample * (1 - pan), sample * (1 + pan))
  }
}

// Noise risers into the scene changes at 5.4s and 8.4s (short, airy).
const noise = mulberry32(0x51ee7)
for (const cut of [5.4, 8.4]) {
  const start = Math.floor((cut - 0.7) * SR)
  const length = Math.floor(0.75 * SR)
  let lowpass = 0
  for (let i = 0; i < length; i += 1) {
    const n = start + i
    if (n < 0 || n >= FRAMES) continue
    const p = i / length
    const env = Math.sin(Math.PI * Math.min(1, p * 1.15)) ** 2
    const cutoff = 0.02 + 0.22 * p
    lowpass += (noise() * 2 - 1 - lowpass) * cutoff
    const sample = lowpass * env * 0.1
    addSample(n, sample, sample * 0.92)
  }
}

// Soft shimmer sparkle at the logo moments (0.3s and 8.4s).
for (const [idx, at] of [0.3, 8.4].entries()) {
  const start = Math.floor(at * SR)
  const length = Math.floor(1.1 * SR)
  for (let i = 0; i < length; i += 1) {
    const n = start + i
    if (n >= FRAMES) break
    const t = i / SR
    const env = Math.exp(-t * 3.6) * Math.min(1, t / 0.01)
    const base = idx === 0 ? 880 : 1320
    const tone =
      Math.sin(TAU * base * t) * 0.6 +
      Math.sin(TAU * base * 1.5 * t) * 0.3 +
      Math.sin(TAU * base * 2.01 * t) * 0.12 * Math.exp(-t * 6)
    const sample = tone * env * 0.032
    addSample(n, sample, sample)
  }
}

// Master: fade in, fade out, soft limiter.
const fadeIn = Math.floor(0.25 * SR)
const fadeOutStart = Math.floor(10.7 * SR)
for (let n = 0; n < FRAMES; n += 1) {
  let gain = 1
  if (n < fadeIn) gain *= smooth(n / fadeIn)
  if (n > fadeOutStart) gain *= smooth((FRAMES - n) / (FRAMES - fadeOutStart))
  const drive = 1.35
  left[n] = Math.tanh(left[n] * drive * gain) * 0.82
  right[n] = Math.tanh(right[n] * drive * gain) * 0.82
}
writeWav(join(ASSETS, 'soundtrack.wav'), [left, right])

/* ------------------------------------------------------------------------ foley */

function monoWav(name, duration, fill) {
  const frames = Math.floor(duration * SR)
  const data = new Float64Array(frames)
  fill(data)
  writeWav(join(ASSETS, name), [data])
}

monoWav('whoosh.wav', 0.9, (data) => {
  const random = mulberry32(0xabc123)
  let low = 0
  let band = 0
  for (let i = 0; i < data.length; i += 1) {
    const p = i / data.length
    const sweep = Math.sin(Math.PI * p)
    const cutoff = 0.018 + 0.16 * sweep ** 1.6
    const input = random() * 2 - 1
    low += (input - low) * cutoff
    band += (low - band) * (0.03 + 0.12 * sweep)
    const env = Math.sin(Math.PI * Math.min(1, p * 1.08)) ** 2.2
    data[i] = (low - band) * env * 0.95
  }
})

monoWav('tap.wav', 0.22, (data) => {
  const random = mulberry32(0x7a9)
  for (let i = 0; i < data.length; i += 1) {
    const t = i / SR
    const pitch = 1450 * Math.exp(-t * 16) + 520
    const body = Math.sin(TAU * pitch * t) * Math.exp(-t * 34)
    const click = (random() * 2 - 1) * Math.exp(-t * 260) * 0.35
    data[i] = (body + click) * 0.8
  }
})

monoWav('chime.wav', 1.4, (data) => {
  for (let i = 0; i < data.length; i += 1) {
    const t = i / SR
    const partials = [
      [1046.5, 1.0, 2.6],
      [1568.0, 0.5, 3.4],
      [2093.0, 0.28, 4.4],
      [3136.0, 0.12, 6.2],
    ]
    let sample = 0
    for (const [freq, amp, decay] of partials) {
      sample += Math.sin(TAU * freq * t) * amp * Math.exp(-t * decay)
    }
    data[i] = sample * Math.min(1, t / 0.004) * 0.34
  }
})

/* ------------------------------------------------------------------------ glow */

const GLOW_SIZE = 512
const glow = Buffer.alloc(GLOW_SIZE * GLOW_SIZE * 4)
const center = (GLOW_SIZE - 1) / 2
for (let y = 0; y < GLOW_SIZE; y += 1) {
  for (let x = 0; x < GLOW_SIZE; x += 1) {
    const dx = (x - center) / center
    const dy = (y - center) / center
    const radius = Math.sqrt(dx * dx + dy * dy)
    const alpha = Math.pow(Math.max(0, 1 - radius), 2.6) * (0.62 + 0.38 * Math.pow(Math.max(0, 1 - radius), 8))
    const offset = (y * GLOW_SIZE + x) * 4
    glow[offset] = 255
    glow[offset + 1] = 255
    glow[offset + 2] = 255
    glow[offset + 3] = Math.round(clamp(alpha, 0, 1) * 255)
  }
}
writePng(join(FILM_ASSETS, 'glow.png'), GLOW_SIZE, GLOW_SIZE, glow)
