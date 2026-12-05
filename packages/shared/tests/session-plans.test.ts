/**
 * Session plans — `*.plan.md` files live in the conversation that wrote them.
 *
 * Real temp directories: the reader is a filesystem walk, so the disk is the fixture.
 */
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { listProjectPlanFiles, listSessionPlanFiles } from '../src/sessions/plans.ts'

let root: string

function writeSession(id: string, projectId: string, name: string): string {
  const dir = join(root, 'sessions', id)
  mkdirSync(join(dir, 'plans'), { recursive: true })
  writeFileSync(
    join(dir, 'session.jsonl'),
    `${JSON.stringify({ id, projectId, name })}\n`,
    'utf-8',
  )
  return dir
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'session-plans-'))
})

afterEach(() => {
  if (root && existsSync(root)) rmSync(root, { recursive: true, force: true })
})

describe('session plans', () => {
  it('reads one conversation’s plans and leaves the safe-mode plan flow to its own reader', () => {
    const dir = writeSession('s1', 'p1', 'Cart work')
    writeFileSync(join(dir, 'plans', 'cart.plan.md'), '# How the total is computed\n', 'utf-8')
    writeFileSync(join(dir, 'plans', 'untitled.plan.md'), 'No heading here.\n', 'utf-8')
    // The same folder holds the safe-mode flow's own markdown; it is not a plan layer.
    writeFileSync(join(dir, 'plans', 'safe-mode-plan.md'), '# Approve me\n', 'utf-8')

    const plans = listSessionPlanFiles(root, 's1', 'Cart work')

    expect(plans.map((plan) => plan.name).sort()).toEqual(['cart', 'untitled'])
    expect(plans.find((plan) => plan.name === 'cart')?.title).toBe('How the total is computed')
    expect(plans.find((plan) => plan.name === 'untitled')?.title).toBe('untitled')
    expect(plans.every((plan) => plan.sessionId === 's1')).toBe(true)
    expect(plans.every((plan) => plan.sessionName === 'Cart work')).toBe(true)
    expect(plans.every((plan) => plan.path.startsWith(dir))).toBe(true)
  })

  it('reads across a project’s conversations, and no others', () => {
    const one = writeSession('s1', 'p1', 'Cart work')
    writeFileSync(join(one, 'plans', 'cart.plan.md'), '# Cart steps\n', 'utf-8')
    const two = writeSession('s2', 'p1', 'Pricing work')
    writeFileSync(join(two, 'plans', 'pricing.plan.md'), '# Pricing steps\n', 'utf-8')
    const other = writeSession('s3', 'p2', 'Another project')
    writeFileSync(join(other, 'plans', 'other.plan.md'), '# Other steps\n', 'utf-8')

    const plans = listProjectPlanFiles(root, 'p1')

    expect(plans.map((plan) => plan.name).sort()).toEqual(['cart', 'pricing'])
    expect(plans.map((plan) => plan.sessionName).sort()).toEqual(['Cart work', 'Pricing work'])
  })

  it('reports nothing for a conversation or project with no plans', () => {
    writeSession('s1', 'p1', 'Empty')
    expect(listSessionPlanFiles(root, 's1')).toEqual([])
    expect(listProjectPlanFiles(root, 'p1')).toEqual([])
    expect(listProjectPlanFiles(root, 'missing')).toEqual([])
  })
})
