import { describe, expect, test } from 'bun:test'
import { bakeTargets, bakeToClip } from '../bake.ts'
import { durationOf, normalizeDocument, type EditDocument } from '../document.ts'
import { formatFidelity, timelineFidelity } from '../fidelity.ts'
import { compileTimelineSource, printTimelineSource } from '../source.ts'

const richDoc = (): EditDocument =>
  normalizeDocument(
    {
      settings: { width: 1080, height: 1920, frameRate: 30, masterFade: { fadeIn: 0.5, fadeOut: 0.75 } },
      tracks: [
        {
          id: 'video-1',
          kind: 'video',
          clips: [
            {
              id: 'c1',
              src: 'assets/a.mp4',
              start: 0,
              in: 0,
              duration: 4,
              blendMode: 'screen',
              keyframes: [
                { time: 0, transform: { scale: 1 } },
                { time: 4, transform: { scale: 1.2 } },
              ],
              effect: { preset: 'cinema', brightness: 1.05 },
            },
            {
              id: 'c2',
              src: 'assets/b.mp4',
              start: 4,
              in: 0,
              duration: 2,
            },
          ],
          items: [],
        },
        {
          id: 'audio-1',
          kind: 'audio',
          volume: 0.6,
          clips: [{ id: 'a1', src: 'assets/music.mp3', start: 0, in: 0, duration: 6 }],
          items: [],
        },
        {
          id: 'text-1',
          kind: 'text',
          clips: [],
          items: [{ id: 't1', kind: 'text', text: '标题', start: 1, duration: 2 }],
        },
      ],
      markers: [
        { id: 'm1', time: 1.5, name: '高潮' },
        { id: 'm2', time: 5, name: 'end' },
      ],
      masks: [
        {
          id: 'mask-1',
          clipId: 'c1',
          shape: 'ellipse',
          x: 0.1,
          y: 0.1,
          width: 0.5,
          height: 0.5,
          feather: 4,
          expansion: 0,
          opacity: 1,
        },
      ],
    },
    '预告',
  )

describe('bake-to-clip', () => {
  test('bake targets list clips a plain NLE cannot replay', () => {
    const doc = richDoc()
    expect(bakeTargets(doc)).toEqual([
      {
        clipId: 'c1',
        start: 0,
        duration: 4,
        features: ['keyframes', 'effect', 'mask', 'blend'],
      },
    ])
    const report = timelineFidelity(doc)
    expect(report.bake).toEqual(bakeTargets(doc))
    const text = formatFidelity(report)
    expect(text).toContain('bake-to-clip:')
    expect(text).toContain('c1 0.00s–4.00s (keyframes, effect, mask, blend)')
  })

  test('whole cut collapses to one clip and keeps markers on the clip', () => {
    const doc = richDoc()
    const baked = bakeToClip(doc, { src: 'exports/baked.mp4' })
    expect(baked.tracks).toHaveLength(1)
    expect(baked.tracks[0]).toMatchObject({ id: 'video-1', kind: 'video' })
    expect(baked.tracks[0]!.items).toEqual([])
    expect(baked.tracks[0]!.clips).toHaveLength(1)
    const clip = baked.tracks[0]!.clips[0]!
    expect(clip).toMatchObject({ id: 'clip-baked', src: 'exports/baked.mp4', start: 0, in: 0 })
    expect(clip.duration).toBeCloseTo(durationOf(doc))
    expect(clip.markers).toEqual([
      { id: 'm1', time: 1.5, name: '高潮' },
      { id: 'm2', time: 5, name: 'end' },
    ])
    expect(clip.effect).toBeUndefined()
    expect(clip.keyframes).toBeUndefined()
    expect(clip.blendMode).toBeUndefined()
    expect(baked.masks).toBeUndefined()
    expect(baked.markers).toBeUndefined()
    expect(baked.settings).toEqual({ width: 1080, height: 1920, frameRate: 30 })
    expect(baked.name).toBe('预告 (baked)')

    // The collapsed document is a real timeline source, not just an in-memory shape.
    const printed = printTimelineSource(baked)
    const compiled = compileTimelineSource(printed, { name: baked.name })
    expect(compiled.ok).toBe(true)
    expect(compiled.doc!.tracks[0]!.clips[0]!.src).toBe('exports/baked.mp4')
  })

  test('a range keeps only its span and shifts the markers inside it', () => {
    const doc = richDoc()
    const baked = bakeToClip(doc, {
      src: '/abs/baked-range.mp4',
      start: 1,
      end: 3.5,
      name: '高潮片段',
      clipId: 'clip-highlight',
    })
    expect(baked.name).toBe('高潮片段')
    const clip = baked.tracks[0]!.clips[0]!
    expect(clip.id).toBe('clip-highlight')
    expect(clip.src).toBe('/abs/baked-range.mp4')
    expect(clip.duration).toBeCloseTo(2.5)
    expect(clip.markers).toEqual([{ id: 'm1', time: 0.5, name: '高潮' }])
  })

  test('refuses an empty source or an empty range', () => {
    const doc = richDoc()
    expect(() => bakeToClip(doc, { src: '  ' })).toThrow()
    expect(() => bakeToClip(doc, { src: 'x.mp4', start: 2, end: 2 })).toThrow()
    expect(() => bakeToClip(doc, { src: 'x.mp4', start: -1, end: 2 })).toThrow()
    expect(() => bakeToClip(doc, { src: 'x.mp4', start: 20, end: 30 })).toThrow()
  })
})
