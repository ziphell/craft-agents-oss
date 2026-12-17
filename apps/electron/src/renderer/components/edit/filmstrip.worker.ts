/**
 * Filmstrip frame extraction, off the UI thread.
 *
 * The worker reads the source over its media URL with Range requests (the same `craft-local://media`
 * / `/api/media` address the preview uses), decodes a handful of frames with MediaBunny/WebCodecs
 * and scales them into small JPEGs on an OffscreenCanvas. Only the encoded bytes cross back to the
 * main thread; the UI never blocks on decode, canvas readback or JPEG encoding.
 */
import {
  ALL_FORMATS,
  CustomSource,
  EncodedPacketSink,
  Input,
  VideoSampleSink,
} from 'mediabunny'

interface ExtractJob {
  type: 'extract'
  path: string
  url: string
  frameCount: number
  width: number
  height: number
  quality: number
}

interface ExtractedFrame {
  at: number
  bytes: ArrayBuffer
}

async function mediaSize(url: string): Promise<number> {
  const response = await fetch(url, { method: 'HEAD' })
  if (!response.ok) throw new Error(`media request failed: ${response.status}`)
  const size = Number(response.headers.get('content-length'))
  if (!Number.isFinite(size) || size <= 0) throw new Error('media has no size')
  return size
}

async function extract(job: ExtractJob): Promise<{ duration: number; frames: ExtractedFrame[] }> {
  const source = new CustomSource({
    getSize: () => mediaSize(job.url),
    read: async (start, end) => {
      const response = await fetch(job.url, {
        headers: { Range: `bytes=${start}-${end - 1}` },
      })
      if (!response.ok) throw new Error(`media range request failed: ${response.status}`)
      return new Uint8Array(await response.arrayBuffer())
    },
    prefetchProfile: 'fileSystem',
  })
  const input = new Input({ formats: ALL_FORMATS, source })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw new Error('the video cannot be decoded')
    const metadataDuration = await track.getDurationFromMetadata().catch(() => null)
    const duration =
      metadataDuration !== null && metadataDuration > 0
        ? metadataDuration
        : await track.computeDuration().catch(() => 0)
    if (!(duration > 0)) throw new Error('the video has no duration')

    const count = Math.max(2, Math.min(24, job.frameCount))
    const targets = Array.from({ length: count }, (_, index) =>
      Math.min(Math.max(0, duration - 1e-3), (duration * (index + 0.5)) / count),
    )

    // Keyframes are cheap: one frame to decode each. Use them when the file has enough of them,
    // otherwise fall back to exact timestamps so short clips still get a full strip.
    const packetSink = new EncodedPacketSink(track)
    const keyTimes: number[] = []
    for (const target of targets) {
      const key = await packetSink.getKeyPacket(target, { verifyKeyPackets: true }).catch(() => null)
      const at = key?.timestamp
      if (typeof at !== 'number' || at < 0 || at >= duration) continue
      if (keyTimes.some((known) => Math.abs(known - at) < 1e-4)) continue
      keyTimes.push(at)
    }
    keyTimes.sort((left, right) => left - right)
    const timestamps = keyTimes.length >= Math.min(4, count) ? keyTimes : targets

    const canvas = new OffscreenCanvas(Math.max(2, Math.round(job.width)), Math.max(2, Math.round(job.height)))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d canvas context')

    const frames: ExtractedFrame[] = []
    const seen = new Set<number>()
    for await (const sample of new VideoSampleSink(track).samplesAtTimestamps(timestamps)) {
      if (!sample) continue
      try {
        const at = sample.timestamp
        if (seen.has(at)) continue
        seen.add(at)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        sample.draw(ctx, 0, 0, canvas.width, canvas.height)
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: job.quality })
        frames.push({ at, bytes: await blob.arrayBuffer() })
      } finally {
        sample.close()
      }
    }
    if (frames.length === 0) throw new Error('no frames could be decoded')
    return { duration, frames }
  } finally {
    input.dispose()
  }
}

self.onmessage = (event: MessageEvent<ExtractJob>) => {
  const job = event.data
  if (!job || job.type !== 'extract') return
  void (async () => {
    try {
      const { duration, frames } = await extract(job)
      ;(self as unknown as { postMessage: (message: unknown, transfer: Transferable[]) => void }).postMessage(
        { type: 'ready', path: job.path, duration, frames },
        frames.map((frame) => frame.bytes),
      )
    } catch (error) {
      ;(self as unknown as { postMessage: (message: unknown) => void }).postMessage({
        type: 'error',
        path: job.path,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  })()
}
