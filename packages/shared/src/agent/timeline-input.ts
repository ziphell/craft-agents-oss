/**
 * A timeline project as a subject for `understand_tool` — no export to video first.
 *
 * The timeline's frames come from the same renderer `snapshot` uses, sampled on the recording
 * sampler's grid and measured with the same motion metrics; its sound comes from an audio-only
 * render (mp3) that the ordinary Chromium extractor then turns into the WAV recognition reads.
 * Callers only see the same `sampleVideo` / `extractAudio` pair a recording file answers.
 */

import { existsSync, statSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import type { BrowserPaneFns } from './browser-pane.ts'
import { resolveContentFolders, resolveFilePath } from './content-paths.ts'
import { resolveRecordingPath, type RecordingPathContext } from './recording-commands.ts'
import { getWorkspaceTimelinesPath } from '../workspaces/storage.ts'
import {
  canonicalTimelineSourcePath,
  isTimelineBundleSourcePath,
  readBundleMotionSources,
  readTimelineBundleDoc,
} from '../timeline/bundle.ts'
import { analyzeTimelineMotion, decodeMotionFrame } from '../timeline/analyze.ts'
import { clipsOf, durationOf, itemsOf, trackAudible, type EditDocument } from '../timeline/document.ts'
import { timelineExportHost } from '../timeline/export-host.ts'
import { isStill } from '../timeline/render-clips.ts'
import { timelineSnapshot, type TimelineSnapshot } from '../timeline/snapshot.ts'

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function timelineSourceAt(path: string): string | null {
  if (!existsSync(path)) return null
  const source = canonicalTimelineSourcePath(path)
  if (!isTimelineBundleSourcePath(source)) return null
  return existsSync(source) && !isDirectory(source) ? source : null
}

/**
 * The timeline source a raw reference names, or null when it is an ordinary file.
 *
 * A directory holding `index.tlml.html` or the source file itself is a timeline; a bare timeline id
 * (the folder name `timeline_tool list` prints) resolves under the workspace's `timelines/`, and a
 * workspace-relative path like `timelines/demo` works too. Anything else is left to the recording
 * decoder, which owns media files.
 */
export function timelineInputPathOf(raw: string, context: RecordingPathContext): string | null {
  const value = raw.trim()
  if (!value) return null
  const resolved = resolveRecordingPath(value, context)
  const direct = timelineSourceAt(resolved)
  if (direct) return direct
  const workspaceRoot = context.workspaceRootPath ? resolve(context.workspaceRootPath) : null
  if (!workspaceRoot) return null
  if (!/[\\/]/.test(value)) {
    const byId = timelineSourceAt(join(getWorkspaceTimelinesPath(workspaceRoot), value))
    if (byId) return byId
  }
  if (!isAbsolute(value)) {
    const fromWorkspace = timelineSourceAt(resolve(workspaceRoot, value))
    if (fromWorkspace) return fromWorkspace
  }
  return null
}

/** Whether the document can make any sound — the same test the browser player makes. */
function timelineHasSound(doc: EditDocument): boolean {
  return doc.tracks.some((track) => {
    if (!trackAudible(doc, track)) return false
    for (const clip of track.clips ?? []) {
      if (clip.muted || (clip.volume ?? 1) <= 0 || isStill(clip.src)) continue
      if (track.kind === 'audio' || track.kind === 'video') return true
    }
    for (const item of track.items ?? []) {
      if (
        item.kind === 'media' &&
        item.src &&
        item.muted === false &&
        (item.volume ?? 1) > 0 &&
        !isStill(item.src)
      ) {
        return true
      }
    }
    return false
  })
}

export interface TimelineInputOptions {
  context: RecordingPathContext
  /** The recording decoder: `extractAudio` turns the temporary mp3 render into a WAV. */
  baseFns: Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>
  sessionId?: string
}

export interface TimelineInputAdapter {
  sourcePath: string
  document: EditDocument
  durationMs: number
  viewport: { width: number; height: number }
  fns: Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>
  /** Sound as a WAV for recognition when the subject is not a media file. */
  prepareTranscriptAudio: () => Promise<{ path: string; cleanup: () => Promise<void> }>
}

/** Build the frame/audio decoder for one timeline source. Throws with a clear reason when it cannot. */
export function createTimelineInputAdapter(
  sourcePath: string,
  options: TimelineInputOptions,
): TimelineInputAdapter {
  const document = readTimelineBundleDoc(sourcePath)
  if (clipsOf(document).length === 0 && itemsOf(document).length === 0) {
    throw new Error('this timeline is empty — add a clip before asking about it')
  }
  const durationMs = Math.max(0, Math.round(durationOf(document) * 1000))
  const viewport = { width: document.settings.width, height: document.settings.height }
  const frameMs = Math.max(1, Math.round(1000 / Math.max(1, document.settings.frameRate)))
  const lastMomentMs = Math.max(0, durationMs - frameMs)
  const bundleDir = dirname(sourcePath)
  const motionComponents = readBundleMotionSources(bundleDir)
  const fontDirectory = join(dirname(bundleDir), 'fonts')
  const roots = resolveContentFolders({
    sessionId: options.context.sessionId,
    workspaceRootPath: options.context.workspaceRootPath,
    projectId: options.context.projectId,
    workingDirectory: options.context.sessionWorkingDirectory,
    hostFolder: options.context.sessionWorkingDirectory ?? options.context.workspaceRootPath,
  })
  const pathOf = (src: string): string => {
    if (roots.ok) {
      const resolved = resolveFilePath(src, roots.roots)
      if (resolved.ok) return resolved.path
    }
    return isAbsolute(src) ? src : resolve(bundleDir, src)
  }
  const requireRender = (): TimelineSnapshot => {
    const render = timelineSnapshot()
    if (!render) {
      throw new Error(
        'timeline frames need a renderer: the desktop app window or a host renderer (this host has neither)',
      )
    }
    return render
  }
  const frameAt = (ms: number, fromMs: number, toMs: number): number =>
    Math.round(clamp(clamp(ms, fromMs, toMs), 0, lastMomentMs))

  const renderFrames = async (
    timesMs: number[],
    maxEdge: number | undefined,
  ): Promise<Awaited<ReturnType<BrowserPaneFns['sampleVideo']>>['frames']> => {
    const render = requireRender()
    const dir = await mkdtemp(join(tmpdir(), 'craft-timeline-frames-'))
    const frames: Awaited<ReturnType<BrowserPaneFns['sampleVideo']>>['frames'] = []
    try {
      for (const [index, atMs] of timesMs.entries()) {
        const outPath = join(dir, `frame-${String(index + 1).padStart(4, '0')}.jpg`)
        const result = await render({
          document,
          at: atMs / 1000,
          outPath,
          ...(maxEdge !== undefined ? { maxEdge } : {}),
          motionComponents,
          fontDirectory,
          pathOf,
        })
        if (!result.ok) continue
        const bytes = new Uint8Array(await readFile(result.path ?? outPath))
        frames.push({ offsetMs: Math.round(atMs), bytes, path: null })
      }
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined)
    }
    return frames
  }

  /** Changed moments for `changes` mode: small renders measured like the recording sampler. */
  const changedMoments = async (
    fromMs: number,
    toMs: number,
    everyMs: number,
    ceiling: number,
    threshold: number,
    maxEdge: number | undefined,
  ): Promise<number[]> => {
    const render = requireRender()
    const step = Math.max(1, Math.round(everyMs))
    const budget = Math.max(1, ceiling) * 4
    const span = Math.max(0, toMs - fromMs)
    const stride = Math.max(step, Math.ceil(span / budget) || step)
    const dir = await mkdtemp(join(tmpdir(), 'craft-timeline-changes-'))
    const changed: number[] = []
    let baseline: Uint8Array | null = null
    const diff = (a: Uint8Array, b: Uint8Array): number => {
      if (a.length !== b.length) return 1
      let sampled = 0
      let moved = 0
      for (let i = 0; i < b.length; i += 64) {
        sampled += 1
        if (a[i] !== b[i]) moved += 1
      }
      return sampled === 0 ? 0 : moved / sampled
    }
    try {
      for (let t = fromMs; t <= toMs; t += stride) {
        const atMs = frameAt(t, fromMs, toMs)
        const outPath = join(dir, `probe-${changed.length}.jpg`)
        const result = await render({
          document,
          at: atMs / 1000,
          outPath,
          maxEdge: Math.min(maxEdge ?? 256, 256),
          motionComponents,
          fontDirectory,
          pathOf,
        })
        if (!result.ok) continue
        let pixels: Uint8Array
        try {
          pixels = (await decodeMotionFrame(result.path ?? outPath)).pixels
        } catch {
          continue
        }
        if (baseline && diff(baseline, pixels) < threshold) continue
        baseline = pixels
        changed.push(atMs)
      }
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined)
    }
    if (changed.length <= ceiling) return changed
    const selected: number[] = []
    for (let i = 0; i < ceiling; i += 1) {
      const idx = ceiling === 1 ? 0 : Math.round((i * (changed.length - 1)) / (ceiling - 1))
      const at = changed[idx]!
      if (!selected.includes(at)) selected.push(at)
    }
    return selected
  }

  /** Render the cut's sound as an audio-only mp3 via the export host, then decode it to WAV. */
  const extractTimelineAudio = async (out: string): Promise<{
    path: string
    durationMs: number
    sampleRate: number
    byteLength: number
    cleanup: () => Promise<void>
  }> => {
    if (!timelineHasSound(document)) {
      throw new Error('this timeline has no sound')
    }
    const host = timelineExportHost()
    if (!host) {
      throw new Error(
        'timeline sound needs a renderer: the desktop app or a host renderer (this host has neither)',
      )
    }
    const dir = await mkdtemp(join(tmpdir(), 'craft-timeline-audio-'))
    const cleanup = async (): Promise<void> => {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined)
    }
    try {
      const mp3 = join(dir, 'sound.mp3')
      let job = host.start({
        sessionId: options.sessionId ?? '',
        document,
        name: document.name,
        outPath: mp3,
        container: 'mp3',
        audioOnly: true,
        options: {},
        motionComponents,
        fontDirectory,
        pathOf,
      })
      const deadline = Date.now() + Math.max(60_000, durationMs * 2 + 30_000)
      while (job.status === 'queued' || job.status === 'running') {
        if (Date.now() > deadline) {
          host.cancel(job.id)
          throw new Error('rendering the timeline sound took too long')
        }
        await new Promise((resolveSleep) => setTimeout(resolveSleep, 200))
        job = host.status(job.id) ?? job
      }
      if (job.status !== 'completed') {
        throw new Error(job.message ?? 'the timeline sound could not be rendered')
      }
      const result = await options.baseFns.extractAudio({ path: job.outPath ?? mp3, out })
      return { ...result, cleanup }
    } catch (error) {
      await cleanup()
      throw error
    }
  }

  const fns: TimelineInputAdapter['fns'] = {
    async sampleVideo(args) {
      if (args.probeOnly) {
        return { durationMs, viewport, truncated: false, frames: [] }
      }
      const fromMs = Math.max(0, Math.min(args.fromMs ?? 0, durationMs))
      const toMs = Math.max(fromMs, Math.min(args.toMs ?? durationMs, durationMs))
      const ceiling = Math.max(1, Math.round(args.maxFrames ?? 1))

      if (args.mode === 'analyze') {
        const result = await analyzeTimelineMotion({
          render: requireRender(),
          document,
          fromMs,
          toMs,
          fps: 1000 / Math.max(1, Math.round(args.everyMs ?? 1000)),
          maxSamples: ceiling,
          ...(args.maxEdge !== undefined ? { maxEdge: args.maxEdge } : {}),
          ...(args.changeThreshold !== undefined ? { threshold: args.changeThreshold } : {}),
          motionComponents,
          fontDirectory,
          pathOf,
        })
        if (result.frames === 0) {
          throw new Error(
            `No timeline frames could be drawn.${result.warnings.length ? ` ${result.warnings.join(' | ')}` : ''}`,
          )
        }
        return {
          durationMs,
          viewport,
          truncated: Boolean(result.analysis.note?.includes('sample ceiling')),
          frames: [],
          analysis: result.analysis,
        }
      }

      let times: number[] = []
      let truncated = false
      if (Array.isArray(args.timesMs) && args.timesMs.length) {
        times = args.timesMs.map((ms) => frameAt(Number(ms) || 0, fromMs, toMs))
      } else if (args.first || args.last) {
        const marks: number[] = []
        if (args.first) marks.push(frameAt(fromMs, fromMs, toMs))
        if (args.last) marks.push(frameAt(toMs, fromMs, toMs))
        times = [...new Set(marks)]
      } else if (args.mode === 'changes') {
        const selected = await changedMoments(
          fromMs,
          toMs,
          args.everyMs ?? 1_000,
          ceiling,
          clamp(args.changeThreshold ?? 0.01, 0.0005, 1),
          args.maxEdge,
        )
        truncated = selected.length >= ceiling
        times = selected
      } else {
        const step = Math.max(1, Math.round(args.everyMs ?? 1_000))
        const span = Math.max(0, toMs - fromMs)
        const stride = Math.max(step, Math.ceil(span / ceiling) || step)
        for (let t = fromMs; t <= toMs; t += stride) {
          if (times.length >= ceiling) {
            truncated = t + stride <= toMs
            break
          }
          times.push(frameAt(t, fromMs, toMs))
        }
      }
      const frames = await renderFrames(times, args.maxEdge)
      return { durationMs, viewport, truncated, frames }
    },

    async extractAudio({ out }) {
      const result = await extractTimelineAudio(out)
      await result.cleanup()
      return {
        path: result.path,
        durationMs: result.durationMs,
        sampleRate: result.sampleRate,
        byteLength: result.byteLength,
      }
    },
  }

  return {
    sourcePath,
    document,
    durationMs,
    viewport,
    fns,
    async prepareTranscriptAudio() {
      const dir = await mkdtemp(join(tmpdir(), 'craft-timeline-transcribe-'))
      const wav = join(dir, 'sound.wav')
      try {
        const result = await extractTimelineAudio(wav)
        return {
          path: result.path,
          cleanup: async () => {
            await result.cleanup()
            await rm(dir, { recursive: true, force: true }).catch(() => undefined)
          },
        }
      } catch (error) {
        await rm(dir, { recursive: true, force: true }).catch(() => undefined)
        throw error
      }
    },
  }
}
