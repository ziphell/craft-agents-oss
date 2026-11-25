/**
 * `xmind_tool`'s command line: create, read, edit, export, render — and the save guard that makes
 * an edit safe when the same workbook is open somewhere else.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { executeXmindToolCommand, getXmindToolHelp } from '../xmind-commands'
import { setXmindRender } from '../../xmind/index'

let workspace = ''

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'craft-xmind-'))
})

afterEach(() => {
  setXmindRender(null)
  rmSync(workspace, { recursive: true, force: true })
})

function run(command: string | string[]) {
  return executeXmindToolCommand({ command, workspaceRootPath: workspace })
}

function file(name: string): string {
  return join(workspace, name)
}

describe('xmind_tool command line', () => {
  it('answers --help with the commands and their flags', async () => {
    const help = getXmindToolHelp()
    expect(help).toContain('xmind_tool command help')
    expect(help).toContain('info <file.xmind>')
    expect(help).toContain('apply <file.xmind> --ops')
    expect(help).toContain('render <file.xmind>')
    expect(help).toContain('docs/xmind-tools.md')
    expect((await run('--help')).output).toBe(help)
  })

  it('creates a workbook from a Markdown outline, then reads it back', async () => {
    const outline = file('plan.md')
    writeFileSync(outline, '# Launch\n## Design\n### Wireframes\n## Build\n', 'utf8')
    const created = await run(['create', '--from', outline, '--out', 'plan.xmind', '--sheet', 'Plan'])
    expect(created.output).toContain('Created')
    expect(created.output).toContain('1 sheet(s)')

    const info = await run(['info', 'plan.xmind'])
    expect(info.output).toContain('Plan')
    expect(info.output).toContain('Launch')

    const outlineText = await run(['outline', 'plan.xmind'])
    expect(outlineText.output).toContain('- Launch')
    expect(outlineText.output).toContain('  - Design')

    const json = await run(['read', 'plan.xmind', '--json'])
    expect(json.output).toContain('"title": "Launch"')
  })

  it('refuses to replace an existing workbook without --force', async () => {
    const outline = file('plan.md')
    writeFileSync(outline, '# Launch', 'utf8')
    await run(['create', '--from', outline, '--out', 'plan.xmind'])
    await expect(run(['create', '--from', outline, '--out', 'plan.xmind'])).rejects.toThrow(
      'already exists',
    )
    await run(['create', '--from', outline, '--out', 'plan.xmind', '--force'])
  })

  it('applies ops by id and exports Markdown', async () => {
    const outline = file('plan.md')
    writeFileSync(outline, '# Launch\n- Design\n- Build\n', 'utf8')
    await run(['create', '--from', outline, '--out', 'plan.xmind'])
    const read = await run(['read', 'plan.xmind'])
    const design = /"id": "([^"]+)",\s*\n\s*"title": "Design"/.exec(read.output)?.[1]
    expect(design).toBeTruthy()

    const ops = file('ops.json')
    writeFileSync(
      ops,
      JSON.stringify([
        { op: 'set-text', id: design, text: 'Discovery' },
        { op: 'add', parent: design, titles: ['Interviews'] },
        { op: 'add-marker', id: design, marker: 'star-yellow' },
      ]),
      'utf8',
    )
    const applied = await run(['apply', 'plan.xmind', '--ops', 'ops.json'])
    expect(applied.output).toContain('Applied 3 operation(s)')

    const exported = await run(['export', 'plan.xmind', '--to', 'plan-out.md', '--format', 'md'])
    expect(exported.output).toContain('(markdown)')
    const markdown = readFileSync(file('plan-out.md'), 'utf8')
    expect(markdown).toContain('Discovery')
    expect(markdown).toContain('Interviews')
  })

  it('refuses an apply when the file is gone, and says so', async () => {
    const ops = file('ops.json')
    writeFileSync(ops, '[]', 'utf8')
    await expect(run(['apply', 'missing.xmind', '--ops', 'ops.json'])).rejects.toThrow(
      'no longer exists',
    )
  })

  it('refuses an unknown command by name', async () => {
    await expect(run(['frobnicate', 'plan.xmind'])).rejects.toThrow(
      'Unknown xmind_tool command "frobnicate"',
    )
  })

  it('renders through the host that installed a renderer, and writes nothing', async () => {
    const outline = file('plan.md')
    writeFileSync(outline, '# Launch\n## Design\n', 'utf8')
    await run(['create', '--from', outline, '--out', 'plan.xmind'])

    const asked: Array<{ path: string; sheet?: string }> = []
    setXmindRender(async (request) => {
      asked.push({ path: request.path, ...(request.sheet ? { sheet: request.sheet } : {}) })
      return new Uint8Array([137, 80, 78, 71])
    })

    const rendered = await run(['render', 'plan.xmind'])
    expect(rendered.image?.mimeType).toBe('image/png')
    expect(rendered.image?.sizeBytes).toBe(4)
    expect(rendered.output).toContain('nothing was written')
    expect(asked).toEqual([{ path: file('plan.xmind'), sheet: 'Launch' }])
    // A render is a look, not an output: nothing new appeared beside the workbook.
    expect(existsSync(file('plan.png'))).toBe(false)
  })

  it('names the sheets when a render asks for one that does not exist', async () => {
    const outline = file('plan.md')
    writeFileSync(outline, '# Launch\n', 'utf8')
    await run(['create', '--from', outline, '--out', 'plan.xmind', '--sheet', 'Plan'])
    setXmindRender(async () => new Uint8Array([1]))

    await expect(run(['render', 'plan.xmind', '--sheet', 'Nope'])).rejects.toThrow(
      'No sheet named "Nope". Sheets: Plan.',
    )
  })

  it('refuses a render where no host has an editor', async () => {
    const outline = file('plan.md')
    writeFileSync(outline, '# Launch\n', 'utf8')
    await run(['create', '--from', outline, '--out', 'plan.xmind'])

    await expect(run(['render', 'plan.xmind'])).rejects.toThrow('no window to draw it in')
  })
})
