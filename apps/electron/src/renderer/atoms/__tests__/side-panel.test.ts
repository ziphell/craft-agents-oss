import { describe, expect, it } from 'bun:test'
import { normalizeSidePanelState, PROJECT_ASSETS_PATH } from '../side-panel'

describe('the side panel’s saved tabs', () => {
  it('drops a legacy cut tab, which would otherwise fall through to the JSON viewer', () => {
    const state = normalizeSidePanelState({
      paths: [PROJECT_ASSETS_PATH, '/p/reels/预告.edit.json', '/p/reels/预告.reel'],
      active: '/p/reels/预告.reel',
    })

    expect(state.paths).toEqual([PROJECT_ASSETS_PATH, '/p/reels/预告.reel'])
    expect(state.active).toBe('/p/reels/预告.reel')
  })

  it('keeps a .reel cut and an ordinary json file', () => {
    const state = normalizeSidePanelState({
      paths: [PROJECT_ASSETS_PATH, '/p/reels/预告.reel', '/p/assets/.index.json'],
      active: '/p/assets/.index.json',
    })

    expect(state.paths).toEqual([
      PROJECT_ASSETS_PATH,
      '/p/reels/预告.reel',
      '/p/assets/.index.json',
    ])
  })

  it('falls back to the library when the tab that was in front is gone', () => {
    const state = normalizeSidePanelState({
      paths: [PROJECT_ASSETS_PATH, '/p/reels/预告.edit.json'],
      active: '/p/reels/预告.edit.json',
    })

    expect(state).toEqual({ paths: [PROJECT_ASSETS_PATH], active: PROJECT_ASSETS_PATH })
  })

  it('replaces the old project-detail floor with the library', () => {
    // What a panel saved before the library took the first slot still names the detail page.
    const state = normalizeSidePanelState({
      paths: ['__project_detail__', '/p/notes.md'],
      active: '__project_detail__',
    })

    expect(state.paths).toEqual([PROJECT_ASSETS_PATH, '/p/notes.md'])
    expect(state.active).toBe('/p/notes.md')
  })

  it('does not repeat the library when a stored list already held it', () => {
    const state = normalizeSidePanelState({
      paths: [PROJECT_ASSETS_PATH, '/p/notes.md'],
      active: PROJECT_ASSETS_PATH,
    })

    expect(state.paths).toEqual([PROJECT_ASSETS_PATH, '/p/notes.md'])
    expect(state.active).toBe(PROJECT_ASSETS_PATH)
  })
})
