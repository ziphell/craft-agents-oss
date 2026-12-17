import { describe, expect, test } from 'bun:test'
import { timelineMediaUrl } from '../runtime/media-url.ts'

const PAGE = 'https://hub.example/api/html/ZGly/session/index.tlml.html'

describe('timelineMediaUrl', () => {
  test('on an http page, filesystem sources go through the hub media route', () => {
    expect(timelineMediaUrl('/home/me/ws/a.mp4', PAGE, 'https://hub.example')).toBe(
      'https://hub.example/api/media?path=%2Fhome%2Fme%2Fws%2Fa.mp4',
    )
    expect(timelineMediaUrl('C:\\media\\a b.mp4', PAGE, 'https://hub.example')).toBe(
      `https://hub.example/api/media?path=${encodeURIComponent('C:\\media\\a b.mp4')}`,
    )
    expect(timelineMediaUrl('file:///C:/media/a.mp4', PAGE, 'https://hub.example')).toBe(
      `https://hub.example/api/media?path=${encodeURIComponent('C:\\media\\a.mp4')}`,
    )
  })

  test('relative sources resolve against the bundle folder on the hub', () => {
    expect(timelineMediaUrl('assets/a.mp4', PAGE, 'https://hub.example')).toBe(
      'https://hub.example/api/html/ZGly/session/assets/a.mp4',
    )
    expect(timelineMediaUrl('https://cdn.example/a.mp4', PAGE, 'https://hub.example')).toBe(
      'https://cdn.example/a.mp4',
    )
  })

  test('a file:// page keeps file URL resolution', () => {
    expect(timelineMediaUrl('assets/a.mp4', 'file:///C:/ws/index.tlml.html', null)).toBe(
      'file:///C:/ws/assets/a.mp4',
    )
  })

  test('a craft-local timeline page maps filesystem sources to the app media host', () => {
    const page = 'craft-local://timeline-abc12345/index.tlml.html'
    const origin = 'craft-local://timeline-abc12345'
    expect(timelineMediaUrl('C:\\media\\a b.mp4', page, origin)).toBe(
      `craft-local://media/?path=${encodeURIComponent('C:\\media\\a b.mp4')}`,
    )
    expect(timelineMediaUrl('/home/me/a.mp4', page, origin)).toBe(
      `craft-local://media/?path=${encodeURIComponent('/home/me/a.mp4')}`,
    )
    expect(timelineMediaUrl('assets/a.mp4', page, origin)).toBe(
      'craft-local://timeline-abc12345/assets/a.mp4',
    )
  })
})
