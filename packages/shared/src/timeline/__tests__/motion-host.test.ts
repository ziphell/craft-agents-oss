import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { MotionHost, type MotionFailureInfo, type MotionWorkerHandle } from '../motion-host.ts'
import type { MotionComponentSource } from '../motion-component.ts'

type Mode = 'ok' | 'hang' | 'error-init' | 'error-render' | 'context-lost' | 'worker-crash' | 'no-ready'

interface FakeBitmap {
  width: number
  height: number
  closed: boolean
  close: () => void
}

const bitmapOf = (): FakeBitmap => {
  const bitmap: FakeBitmap = {
    width: 640,
    height: 360,
    closed: false,
    close: () => {
      bitmap.closed = true
    },
  }
  return bitmap
}

class FakeWorker {
  static instances: FakeWorker[] = []
  static bitmaps: FakeBitmap[] = []
  static mode: Mode = 'ok'
  static frameDelay = 0
  static urlSeq = 0

  url: string
  terminated = false
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message?: string }) => void) | null = null
  messages: Array<Record<string, unknown>> = []

  constructor(url: string) {
    this.url = url
    FakeWorker.instances.push(this)
  }

  postMessage(message: Record<string, unknown>): void {
    this.messages.push(message)
    if (this.terminated) return
    if (message.type === 'init') {
      if (FakeWorker.mode === 'no-ready') return
      if (FakeWorker.mode === 'error-init') {
        queueMicrotask(() =>
          this.onmessage?.({
            data: { type: 'error', stage: 'mount', message: 'mount boom', stack: 'Error: mount boom\n  at mount' },
          }),
        )
        return
      }
      if (FakeWorker.mode === 'worker-crash') {
        queueMicrotask(() => this.onerror?.({ message: 'worker crashed' }))
        return
      }
      queueMicrotask(() => this.onmessage?.({ data: { type: 'ready' } }))
      return
    }
    if (message.type !== 'render') return
    if (FakeWorker.mode === 'hang') return
    if (FakeWorker.mode === 'context-lost') {
      queueMicrotask(() => this.onmessage?.({ data: { type: 'context-lost' } }))
      return
    }
    if (FakeWorker.mode === 'error-render') {
      queueMicrotask(() =>
        this.onmessage?.({
          data: { type: 'error', id: message.id, stage: 'renderFrame', message: 'render boom' },
        }),
      )
      return
    }
    const respond = () => {
      if (this.terminated) return
      const bitmap = bitmapOf()
      FakeWorker.bitmaps.push(bitmap)
      this.onmessage?.({ data: { type: 'frame', id: message.id, bitmap } })
    }
    if (FakeWorker.frameDelay > 0) setTimeout(respond, FakeWorker.frameDelay)
    else queueMicrotask(respond)
  }

  terminate(): void {
    this.terminated = true
  }
}

const source: MotionComponentSource = {
  manifest: {
    version: 1,
    contentParams: [{ key: 'x', type: 'number', default: 1 }],
  },
  code: 'window.CraftMotion.define({ renderFrame() {} })',
}

const waitFor = async (predicate: () => boolean, timeoutMs = 500): Promise<void> => {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error('waitFor timed out')
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}

const fakeContext = () => {
  const texts: string[] = []
  return {
    texts,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    textAlign: 'left',
    textBaseline: 'top',
    font: '',
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    measureText(text: string) {
      return { width: String(text).length * 8 }
    },
    fillText(text: string) {
      texts.push(String(text))
    },
  } as unknown as CanvasRenderingContext2D & { texts: string[] }
}

const originalWorker = (globalThis as { Worker?: unknown }).Worker
const originalCreate = URL.createObjectURL
const originalRevoke = URL.revokeObjectURL

beforeEach(() => {
  FakeWorker.instances = []
  FakeWorker.bitmaps = []
  FakeWorker.mode = 'ok'
  FakeWorker.frameDelay = 0
  ;(globalThis as { Worker?: unknown }).Worker = FakeWorker
  URL.createObjectURL = () => `blob:fake-${(FakeWorker.urlSeq += 1)}`
  URL.revokeObjectURL = () => undefined
})

afterEach(() => {
  ;(globalThis as { Worker?: unknown }).Worker = originalWorker
  URL.createObjectURL = originalCreate
  URL.revokeObjectURL = originalRevoke
})

describe('MotionHost worker lifecycle', () => {
  test('passes a component assetBase through to its worker', async () => {
    const assetBase = `craft-local://media/?path=${encodeURIComponent('C:\\workspace\\timelines\\demo\\')}`
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { 'builtin/photo-card-3d': { ...source, assetBase } },
    })
    await host.frame({ id: 'a', componentId: 'builtin/photo-card-3d' }, 0)
    const init = FakeWorker.instances[0]!.messages.find((message) => message.type === 'init')
    expect(init?.assetBase).toBe(assetBase)
    host.dispose()
  })

  test('honours a fontFamily param over the manifest default', async () => {
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: {
        card: {
          ...source,
          manifest: { ...source.manifest, fontFamily: 'noto-sans-sc' },
        },
      },
      fontReader: {
        fontDirectory: '',
        readFile: async () => {
          throw new Error('no project font file')
        },
      },
      allowFontFallback: true,
    })
    await host.frame({ id: 'a', componentId: 'card', params: { fontFamily: 'smiley-sans' } }, 0)
    const init = FakeWorker.instances[0]!.messages.find((message) => message.type === 'init')
    expect(init?.fontFamily).toBe('"Smiley Sans"')
    host.dispose()
  })

  test('renders frames, reuses one worker per overlay and releases each ImageBitmap', async () => {
    const host = new MotionHost({ width: 640, height: 360, components: { film: source } })
    const first = await host.frame({ id: 'a', componentId: 'film' }, 1)
    expect(first).not.toBeNull()
    expect(FakeWorker.instances).toHaveLength(1)
    const renders = FakeWorker.instances[0]!.messages.filter((message) => message.type === 'render')
    expect(renders).toHaveLength(1)
    expect(renders[0]!.time).toBe(1)

    const second = await host.frame({ id: 'a', componentId: 'film' }, 2)
    expect(second).not.toBeNull()
    expect(FakeWorker.instances).toHaveLength(1)

    expect(FakeWorker.bitmaps).toHaveLength(2)
    first!.release?.()
    expect(FakeWorker.bitmaps[0]!.closed).toBe(true)
    expect(FakeWorker.bitmaps[1]!.closed).toBe(false)
    second!.release?.()
    expect(FakeWorker.bitmaps[1]!.closed).toBe(true)

    host.dispose()
    expect(FakeWorker.instances[0]!.terminated).toBe(true)
  })

  test('rebuilds a worker when params change and prunes overlays that left the timeline', async () => {
    const host = new MotionHost({ width: 640, height: 360, components: { film: source } })
    await host.frame({ id: 'a', componentId: 'film', params: { x: 1 } }, 0)
    await host.frame({ id: 'b', componentId: 'film' }, 0)
    expect(FakeWorker.instances).toHaveLength(2)

    await host.frame({ id: 'a', componentId: 'film', params: { x: 2 } }, 0)
    expect(FakeWorker.instances).toHaveLength(3)
    expect(FakeWorker.instances[0]!.terminated).toBe(true)

    const dropped = host.prune(['a'])
    expect(dropped).toBe(1)
    expect(FakeWorker.instances[1]!.terminated).toBe(true)
    expect(FakeWorker.instances[2]!.terminated).toBe(false)
    host.dispose()
    expect(FakeWorker.instances[2]!.terminated).toBe(true)
  })

  test('draws a diagnostic placeholder on component error, reports the failure and recovers next frame', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      onFailure: (info) => failures.push(info),
    })
    FakeWorker.mode = 'error-render'
    const failed = await host.frame({ id: 'a', componentId: 'film' }, 0)
    expect(failed).not.toBeNull()
    expect(failures).toEqual([
      expect.objectContaining({
        overlayId: 'a',
        componentId: 'film',
        kind: 'component-error',
        stage: 'renderFrame',
        message: 'render boom',
      }),
    ])
    expect(FakeWorker.instances[0]!.terminated).toBe(true)
    const ctx = fakeContext()
    failed!.draw(ctx, 10, 20, 320, 180)
    expect(ctx.texts.join(' ')).toContain('Motion 组件渲染失败')
    expect(ctx.texts.join(' ')).toContain('film')
    expect(ctx.texts.join(' ')).toContain('render boom')

    FakeWorker.mode = 'ok'
    const recovered = await host.frame({ id: 'a', componentId: 'film' }, 1)
    expect(FakeWorker.instances).toHaveLength(2)
    expect(typeof recovered!.release).toBe('function')
    recovered!.release?.()
    host.dispose()
  })

  test('kills a worker whose renderFrame hangs, returns a placeholder and rebuilds on the next frame', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      frameTimeoutMs: 25,
      onFailure: (info) => failures.push(info),
    })
    FakeWorker.mode = 'hang'
    const timedOut = await host.frame({ id: 'a', componentId: 'film' }, 0)
    expect(timedOut).not.toBeNull()
    expect(failures).toEqual([
      expect.objectContaining({ kind: 'render-timeout', stage: 'renderFrame' }),
    ])
    expect(FakeWorker.instances[0]!.terminated).toBe(true)

    FakeWorker.mode = 'ok'
    const recovered = await host.frame({ id: 'a', componentId: 'film' }, 1)
    expect(FakeWorker.instances).toHaveLength(2)
    expect(typeof recovered!.release).toBe('function')
    recovered!.release?.()
    host.dispose()
  })

  test('kills a worker whose mount hangs', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      initTimeoutMs: 25,
      onFailure: (info) => failures.push(info),
    })
    FakeWorker.mode = 'no-ready'
    const result = await host.frame({ id: 'a', componentId: 'film' }, 0)
    expect(result).not.toBeNull()
    expect(failures).toEqual([
      expect.objectContaining({ kind: 'mount-timeout', stage: 'mount' }),
    ])
    expect(FakeWorker.instances[0]!.terminated).toBe(true)
    host.dispose()
  })

  test('recovers from webgl context loss by dropping the worker and reporting the failure', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      onFailure: (info) => failures.push(info),
    })
    FakeWorker.mode = 'context-lost'
    const lost = await host.frame({ id: 'a', componentId: 'film' }, 0)
    expect(lost).not.toBeNull()
    expect(failures).toEqual([
      expect.objectContaining({ kind: 'context-lost', stage: 'renderFrame' }),
    ])
    expect(FakeWorker.instances[0]!.terminated).toBe(true)

    FakeWorker.mode = 'ok'
    const recovered = await host.frame({ id: 'a', componentId: 'film' }, 1)
    expect(FakeWorker.instances).toHaveLength(2)
    expect(typeof recovered!.release).toBe('function')
    recovered!.release?.()
    host.dispose()
  })

  test('reports worker crashes and can turn placeholders off for clean exports', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      failurePlaceholder: false,
      onFailure: (info) => failures.push(info),
    })
    FakeWorker.mode = 'worker-crash'
    const result = await host.frame({ id: 'a', componentId: 'film' }, 0)
    expect(result).toBeNull()
    expect(failures).toEqual([
      expect.objectContaining({ kind: 'worker-error', stage: 'worker' }),
    ])
    expect(FakeWorker.instances[0]!.terminated).toBe(true)
    host.dispose()
  })

  test('dispose while a frame is in flight resolves null without a failure toast', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      onFailure: (info) => failures.push(info),
    })
    FakeWorker.frameDelay = 50
    const pending = host.frame({ id: 'a', componentId: 'film' }, 0)
    await waitFor(() => FakeWorker.instances[0]?.messages.some((message) => message.type === 'render') === true)
    host.dispose()
    expect(await pending).toBeNull()
    expect(failures).toEqual([])
    expect(FakeWorker.instances[0]!.terminated).toBe(true)
  })

  test('sustains a long 4K-sized export loop without leaking workers or bitmaps', async () => {
    const host = new MotionHost({ width: 3840, height: 2160, components: { film: source } })
    const overlays = ['a', 'b', 'c', 'd']
    const frames = 240
    const started = performance.now()
    for (let index = 0; index < frames; index += 1) {
      for (const id of overlays) {
        const picture = await host.frame({ id, componentId: 'film' }, index / 30)
        expect(picture).not.toBeNull()
        picture!.release?.()
      }
    }
    const elapsed = performance.now() - started
    expect(FakeWorker.instances).toHaveLength(overlays.length)
    expect(FakeWorker.bitmaps).toHaveLength(frames * overlays.length)
    expect(FakeWorker.bitmaps.every((bitmap) => bitmap.closed)).toBe(true)
    // Generous CI bound: this asserts reuse/cleanup keeps overhead linear, not a GPU benchmark.
    expect(elapsed).toBeLessThan(3000)
    host.dispose()
    expect(FakeWorker.instances.every((worker) => worker.terminated)).toBe(true)
  })

  test('reports a missing component once and draws a placeholder', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: {},
      onFailure: (info) => failures.push(info),
    })
    const first = await host.frame({ id: 'a', componentId: 'missing/film' }, 0)
    const second = await host.frame({ id: 'a', componentId: 'missing/film' }, 1)
    expect(first).not.toBeNull()
    expect(second).not.toBeNull()
    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatchObject({ kind: 'missing-component', componentId: 'missing/film' })
    const ctx = fakeContext()
    first!.draw(ctx, 0, 0, 320, 180)
    expect(ctx.texts.join(' ')).toContain('missing/film')
    host.dispose()
  })

  test('reports a mount error and returns a placeholder', async () => {
    const failures: MotionFailureInfo[] = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      onFailure: (info) => failures.push(info),
    })
    FakeWorker.mode = 'error-init'
    const result = await host.frame({ id: 'a', componentId: 'film' }, 0)
    expect(result).not.toBeNull()
    expect(failures).toEqual([
      expect.objectContaining({
        kind: 'component-error',
        stage: 'mount',
        message: 'mount boom',
        detail: expect.stringContaining('at mount'),
      }),
    ])
    host.dispose()
  })

  test('drives the worker through a supplied factory instead of a Blob Worker', async () => {
    const scripts: string[] = []
    const handles: Array<MotionWorkerHandle & { terminated: boolean }> = []
    const host = new MotionHost({
      width: 640,
      height: 360,
      components: { film: source },
      createWorker: (script) => {
        scripts.push(script)
        const handle: MotionWorkerHandle & { terminated: boolean } = {
          onMessage: null,
          onError: null,
          terminated: false,
          postMessage(message) {
            const payload = message as { type?: string; id?: number }
            if (payload.type === 'init') {
              queueMicrotask(() => handle.onMessage?.({ type: 'ready' }))
            } else if (payload.type === 'render') {
              const bitmap = bitmapOf()
              FakeWorker.bitmaps.push(bitmap)
              queueMicrotask(() => handle.onMessage?.({ type: 'frame', id: payload.id, bitmap }))
            }
          },
          terminate() {
            handle.terminated = true
          },
        }
        handles.push(handle)
        return handle
      },
    })

    const frame = await host.frame({ id: 'a', componentId: 'film' }, 1.5)
    expect(frame).not.toBeNull()
    expect(FakeWorker.instances).toHaveLength(0)
    expect(scripts).toHaveLength(1)
    expect(scripts[0]).toContain('CraftMotion.define')

    host.dispose()
    expect(handles).toHaveLength(1)
    expect(handles[0]!.terminated).toBe(true)
    frame!.release?.()
  })
})
