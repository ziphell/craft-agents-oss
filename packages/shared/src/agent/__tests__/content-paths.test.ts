import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  resolveContentFolders,
  resolveFilePath,
  type ContentFolders,
} from '../content-paths.ts'

let workspace = ''
let project = ''
let sessionDir = ''

function projectRoots(): ContentFolders {
  const resolved = resolveContentFolders({
    sessionId: 's-1',
    workspaceRootPath: workspace,
    projectId: 'proj_demo',
    workingDirectory: project,
  })
  if (!resolved.ok) throw new Error(resolved.error)
  return resolved.roots
}

function sessionRoots(): ContentFolders {
  const resolved = resolveContentFolders({
    sessionId: 's-1',
    workspaceRootPath: workspace,
    workingDirectory: workspace,
  })
  if (!resolved.ok) throw new Error(resolved.error)
  return resolved.roots
}

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'craft-assets-'))
  writeFileSync(join(workspace, 'config.json'), '{}')
  project = join(workspace, 'projects', 'demo')
  mkdirSync(project, { recursive: true })
  writeFileSync(
    join(project, 'config.json'),
    JSON.stringify({ id: 'proj_demo', slug: 'demo', name: 'Demo' }),
  )
  sessionDir = join(workspace, 'sessions', 's-1')
})

afterEach(() => rmSync(workspace, { recursive: true, force: true }))

describe('the session folder', () => {
  // The project is never a default destination, even when the conversation is bound to one.
  // Its files are reached by an absolute path; the conversation's own files stay in its folder.
  it('is the session folder even when the conversation belongs to a project', () => {
    const roots = projectRoots()
    expect(roots.sessionDir).toBe(sessionDir)
  })

  it('is the session folder when the conversation is in no project', () => {
    const roots = sessionRoots()
    expect(roots.sessionDir).toBe(sessionDir)
  })

  it('refuses a host with no session folder rather than guessing one', () => {
    const resolved = resolveContentFolders({
      workspaceRootPath: workspace,
      workingDirectory: project,
    })
    expect(resolved.ok).toBe(false)
    if (!resolved.ok) expect(resolved.error).toContain('session folder')
  })

  it('refuses a project binding whose project is gone, rather than falling back', () => {
    const resolved = resolveContentFolders({
      sessionId: 's-1',
      workspaceRootPath: workspace,
      projectId: 'proj_missing',
    })
    expect(resolved.ok).toBe(false)
    if (!resolved.ok) expect(resolved.error).toContain('no longer in this workspace')
  })

  it('does not treat a working directory inside a project as a binding', () => {
    const resolved = resolveContentFolders({
      sessionId: 's-1',
      workspaceRootPath: workspace,
      // The agent happens to stand in the project folder, but the conversation is attached to none.
      workingDirectory: project,
    })
    if (!resolved.ok) throw new Error(resolved.error)
    const roots = resolved.roots

    expect(roots.projectDir).toBeNull()
    expect(roots.sessionDir).toBe(sessionDir)
  })
})

describe('paths', () => {
  it('anchors a relative path to the session folder, never to the project', () => {
    const resolved = resolveFilePath('assets/a.png', projectRoots())
    expect(resolved.ok && resolved.path).toBe(join(sessionDir, 'assets', 'a.png'))
  })

  it('anchors a relative path to the session folder outside a project', () => {
    const resolved = resolveFilePath('assets/a.png', sessionRoots())
    expect(resolved.ok && resolved.path).toBe(join(sessionDir, 'assets', 'a.png'))
  })

  it('accepts an absolute path inside any place the conversation may reach', () => {
    const roots = projectRoots()
    const cases = [
      join(sessionDir, 'assets', 'a.png'),
      join(project, 'docs', 'spec.md'),
      join(project, 'assets', 'b.png'),
      join(workspace, 'notes', 'a.md'),
    ]
    for (const path of cases) {
      const resolved = resolveFilePath(path, roots)
      expect(resolved.ok && resolved.path).toBe(path)
    }
  })

  it('reaches a project file by its absolute path when the conversation is bound', () => {
    const resolved = resolveFilePath(join(project, 'docs', 'spec.md'), projectRoots())
    expect(resolved.ok && resolved.path).toBe(join(project, 'docs', 'spec.md'))
  })

  it('refuses an absolute path outside every place the conversation may reach', () => {
    const outside = join(tmpdir(), 'elsewhere', 'a.png')
    const resolved = resolveFilePath(outside, projectRoots())
    expect(resolved.ok).toBe(false)
    if (!resolved.ok) expect(resolved.error).toContain('outside')
  })

  it('refuses a URL rather than treating it as a file', () => {
    for (const value of ['https://example.com/a.png', 'data:image/png;base64,AAAA', 's3://bucket/a.png']) {
      const resolved = resolveFilePath(value, projectRoots())
      expect(resolved.ok).toBe(false)
      if (!resolved.ok) expect(resolved.error).toContain('URL')
    }
  })

  it('refuses the retired handle prefixes by name', () => {
    const roots = projectRoots()
    for (const value of ['project:docs/spec.md', 'session:assets/a.png', 'cwd:assets/a.png', 'workspace:notes/a.md']) {
      const resolved = resolveFilePath(value, roots)
      expect(resolved.ok).toBe(false)
      if (!resolved.ok) {
        expect(resolved.error).toContain('prefix')
        expect(resolved.error).toContain('absolute path')
      }
    }
  })

  it('refuses a relative path that climbs out of the session folder', () => {
    const resolved = resolveFilePath('../outside.png', projectRoots())
    expect(resolved.ok).toBe(false)
    if (!resolved.ok) expect(resolved.error).toContain('outside the session folder')
  })
})

describe('moving a conversation in and out of a project', () => {
  it('keeps the session folder as the default before and after the move', () => {
    const before = resolveFilePath('assets/a.png', sessionRoots())
    const after = resolveFilePath('assets/a.png', projectRoots())
    expect(before.ok && before.path).toBe(join(sessionDir, 'assets', 'a.png'))
    expect(after.ok && after.path).toBe(join(sessionDir, 'assets', 'a.png'))

    // The project's own file is named by its absolute path, whatever the conversation is bound to.
    const projectFile = resolveFilePath(join(project, 'assets', 'a.png'), projectRoots())
    expect(projectFile.ok && projectFile.path).toBe(join(project, 'assets', 'a.png'))
  })
})
