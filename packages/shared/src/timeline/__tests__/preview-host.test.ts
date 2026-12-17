import { describe, expect, test } from 'bun:test'
import {
  isTimelinePreviewApiUrl,
  previewHttpBaseFromUrl,
  setTimelinePreviewOriginResolver,
  timelinePreviewOrigin,
} from '../preview-host.ts'

describe('timeline preview host', () => {
  test('converts a WebSocket address to the browser-facing HTTP base', () => {
    expect(previewHttpBaseFromUrl('wss://hub.example.com/craft/ws')).toBe('https://hub.example.com/craft')
    expect(previewHttpBaseFromUrl('ws://127.0.0.1:9100')).toBe('http://127.0.0.1:9100')
    expect(previewHttpBaseFromUrl('http://0.0.0.0:9100/')).toBe('http://127.0.0.1:9100')
    expect(previewHttpBaseFromUrl('')).toBeNull()
  })

  test('the registered origin is read at call time and can be cleared', () => {
    setTimelinePreviewOriginResolver(() => 'http://127.0.0.1:4321/')
    expect(timelinePreviewOrigin()).toBe('http://127.0.0.1:4321')
    setTimelinePreviewOriginResolver(() => null)
    expect(timelinePreviewOrigin()).toBeNull()
  })

  test('only preview routes on the registered origin receive the bearer', () => {
    const origin = 'http://127.0.0.1:9100'
    expect(isTimelinePreviewApiUrl('http://127.0.0.1:9100/api/html/abc/index.tlml.html', origin)).toBe(true)
    expect(isTimelinePreviewApiUrl('http://127.0.0.1:9100/api/media?path=/x/a.mp4', origin)).toBe(true)
    expect(isTimelinePreviewApiUrl('http://127.0.0.1:9100/api/config', origin)).toBe(false)
    expect(isTimelinePreviewApiUrl('https://evil.example/api/html/x', origin)).toBe(false)
    expect(isTimelinePreviewApiUrl('http://127.0.0.1:9101/api/media?path=x', origin)).toBe(false)
    expect(isTimelinePreviewApiUrl('https://hub.example/craft/api/html/x/index.tlml.html', 'https://hub.example/craft')).toBe(true)
  })
})
