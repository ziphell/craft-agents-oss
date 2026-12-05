import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  getProjectLibraryFilePath,
  listProjectLibrary,
  scanProjectAssets,
  setProjectAssetNote,
  setProjectAssetTags,
} from '../library.ts'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'craft-library-'))
  mkdirSync(join(root, 'projects', 'demo', 'assets'), { recursive: true })
  mkdirSync(join(root, 'projects', 'demo', 'canvas', 'assets'), { recursive: true })
  writeFileSync(join(root, 'projects', 'demo', 'assets', 'photo.png'), 'x')
  writeFileSync(join(root, 'projects', 'demo', 'assets', 'brief.md'), 'x')
  writeFileSync(join(root, 'projects', 'demo', 'canvas', 'assets', 'clip.mp4'), 'x')
  writeFileSync(join(root, 'projects', 'demo', 'config.json'), '{}')
  writeFileSync(join(root, 'projects', 'demo', 'assets', '.DS_Store'), 'x')
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('what the library scans', () => {
  it('lists the assets folder recursively, and nothing outside it', () => {
    writeFileSync(join(root, 'projects', 'demo', 'assets', 'photo.gen.json'), '{}')
    writeFileSync(join(root, 'projects', 'demo', 'assets', 'clip.task.json'), '{}')
    const paths = scanProjectAssets(root, 'demo').map((file) => file.path).sort()
    expect(paths).toEqual(['assets/brief.md', 'assets/photo.png'])
    // Generation history has its own view; a file under `canvas/` is not a second source here.
    expect(paths).not.toContain('canvas/assets/clip.mp4')
    expect(paths).not.toContain('config.json')
  })

  it('shows an unannotated file with no tags', () => {
    const { assets, facets } = listProjectLibrary(root, 'demo')
    expect(assets).toHaveLength(2)
    expect(assets.every((asset) => asset.tags.length === 0)).toBe(true)
    expect(facets).toEqual([])
  })
})

describe('what people and agents say about it', () => {
  it('tags one file without touching the others', () => {
    setProjectAssetTags(root, 'demo', 'assets/photo.png', ['角色:小美'], 'agent')
    const { assets, facets } = listProjectLibrary(root, 'demo')
    expect(assets.find((asset) => asset.path === 'assets/photo.png')?.tags).toEqual(['角色:小美'])
    expect(assets.find((asset) => asset.path === 'assets/brief.md')?.tags).toEqual([])
    expect(facets).toEqual([{ dimension: '角色', values: ['小美'] }])
  })

  it('keeps a note when the tags are cleared', () => {
    setProjectAssetTags(root, 'demo', 'assets/photo.png', ['角色:小美'])
    setProjectAssetNote(root, 'demo', 'assets/photo.png', '开场用')
    setProjectAssetTags(root, 'demo', 'assets/photo.png', [])
    const asset = listProjectLibrary(root, 'demo').assets.find((a) => a.path === 'assets/photo.png')
    expect(asset).toMatchObject({ tags: [], note: '开场用' })
  })

  it('writes the index inside assets as a dotfile, so it is never an asset', () => {
    setProjectAssetTags(root, 'demo', 'assets/photo.png', ['角色:小美'])
    const file = getProjectLibraryFilePath(root, 'demo')
    expect(file.endsWith(join('projects', 'demo', 'assets', '.index.json'))).toBe(true)
    expect(scanProjectAssets(root, 'demo').some((a) => a.path.includes('.index'))).toBe(false)
  })
})

describe('files change outside the app', () => {
  it('forgets the tags of a file that was deleted, without failing', () => {
    setProjectAssetTags(root, 'demo', 'assets/photo.png', ['角色:小美'])
    unlinkSync(join(root, 'projects', 'demo', 'assets', 'photo.png'))
    const { assets } = listProjectLibrary(root, 'demo')
    expect(assets.some((asset) => asset.path === 'assets/photo.png')).toBe(false)
  })

  it('shows a file dropped in by hand immediately', () => {
    writeFileSync(join(root, 'projects', 'demo', 'assets', 'new.webp'), 'x')
    expect(listProjectLibrary(root, 'demo').assets.some((a) => a.path === 'assets/new.webp')).toBe(true)
  })
})

describe('the asset registry', () => {
  it('does not list a task file as an asset', () => {
    writeFileSync(join(root, 'projects', 'demo', 'assets', 'clip.task.json'), '{}')
    expect(
      listProjectLibrary(root, 'demo').assets.some((item) => item.path.endsWith('.task.json')),
    ).toBe(false)
  })
})

describe('a damaged index', () => {
  it('is reported and read as empty rather than replaced', () => {
    writeFileSync(getProjectLibraryFilePath(root, 'demo'), 'not json')
    const snapshot = listProjectLibrary(root, 'demo')
    expect(snapshot.warning).toBeTruthy()
    expect(snapshot.assets).toHaveLength(2)
    expect(() => setProjectAssetTags(root, 'demo', 'assets/photo.png', ['角色:小美'])).toThrow()
  })
})
