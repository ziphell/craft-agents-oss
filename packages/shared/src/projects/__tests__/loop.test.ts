import { describe, expect, it } from 'bun:test'
import {
  LOOP_MAX_ROUNDS,
  LOOP_VERDICT_RULES,
  buildLoopContinuePrompt,
  buildLoopJudgePrompt,
  parseLoopVerdict,
} from '../loop.ts'

describe('parseLoopVerdict', () => {
  it('reads each verdict the judge can end its reply with', () => {
    expect(parseLoopVerdict('All done.\n\nLOOP: DONE')).toEqual({ verdict: 'done' })
    expect(parseLoopVerdict('Still two files to update.\nLOOP: CONTINUE — update the tests')).toEqual({
      verdict: 'continue',
      note: 'update the tests',
    })
    expect(parseLoopVerdict('LOOP: BLOCKED — need the API key')).toEqual({
      verdict: 'blocked',
      note: 'need the API key',
    })
  })

  it('keeps the last verdict line when the reply quotes an earlier one', () => {
    const text = 'Previously: LOOP: CONTINUE — old note\nNow finished.\nLOOP: DONE'
    expect(parseLoopVerdict(text)).toEqual({ verdict: 'done' })
  })

  it('tolerates markdown wrappers around the verdict line', () => {
    expect(parseLoopVerdict('**LOOP: DONE**')).toEqual({ verdict: 'done' })
    expect(parseLoopVerdict('> LOOP: CONTINUE - more to do')).toEqual({
      verdict: 'continue',
      note: 'more to do',
    })
  })

  it('returns null when there is no verdict line at all', () => {
    expect(parseLoopVerdict('Just a normal reply.')).toBeNull()
    expect(parseLoopVerdict('')).toBeNull()
    expect(parseLoopVerdict(undefined)).toBeNull()
    // A line that mentions the protocol without reaching a verdict is not one.
    expect(parseLoopVerdict('LOOP: maybe later')).toBeNull()
  })
})

describe('buildLoopJudgePrompt', () => {
  it('asks for a verdict only, with no tools and no other text', () => {
    const prompt = buildLoopJudgePrompt()

    expect(prompt).toContain('<loop-judge>')
    expect(prompt).toContain('</loop-judge>')
    expect(prompt).toContain('Do not call any tools')
    expect(prompt).toContain('Reply with exactly one verdict line')
    for (const rule of LOOP_VERDICT_RULES) {
      expect(prompt).toContain(rule)
    }
  })
})

describe('buildLoopContinuePrompt', () => {
  it('states the round and keeps the verdict protocol out of the main agent', () => {
    const prompt = buildLoopContinuePrompt(2, LOOP_MAX_ROUNDS)

    expect(prompt).toContain('<loop round="2" of="10">')
    expect(prompt).toContain('</loop>')
    expect(prompt).toContain('The goal is not done yet')
    expect(prompt).toContain('confirm the goal against the real result')
    expect(prompt).not.toContain('Still left to do:')
    expect(prompt).not.toContain('LOOP: DONE')
    expect(prompt).not.toContain('LOOP: CONTINUE')
  })

  it('carries what the judge said is still left, when it named it', () => {
    const prompt = buildLoopContinuePrompt(3, LOOP_MAX_ROUNDS, 'run the tests and fix the failures')

    expect(prompt).toContain('Still left to do: run the tests and fix the failures')
  })

  it('asks for a wrap-up on the last round', () => {
    const earlier = buildLoopContinuePrompt(2, LOOP_MAX_ROUNDS)
    const last = buildLoopContinuePrompt(LOOP_MAX_ROUNDS, LOOP_MAX_ROUNDS)

    expect(earlier).not.toContain('This is the last round')
    expect(last).toContain('This is the last round')
    expect(last).toContain('wrap up with a clear summary')
  })
})
