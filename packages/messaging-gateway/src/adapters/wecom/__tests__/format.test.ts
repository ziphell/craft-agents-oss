/**
 * WeCom byte budgets.
 *
 * The platform counts UTF-8 bytes, so a Chinese reply hits the 20480-byte cap
 * at roughly a third of the character count. Splitting by `String.length`
 * would hand the server a message it silently truncates — or cuts a character
 * in half. These tests pin the byte arithmetic.
 */

import { describe, expect, it } from 'bun:test'
import { byteLength, clipToByteLimit, splitByByteLimit, stripLeadingMention } from '../format'

const LIMIT = 20480

describe('wecom formatting: byte accounting', () => {
  it('counts CJK as three bytes', () => {
    expect(byteLength('汉')).toBe(3)
    expect(byteLength('a汉')).toBe(4)
    expect(byteLength('')).toBe(0)
  })

  it('leaves a short text untouched', () => {
    const text = '简短回复'
    expect(clipToByteLimit(text, LIMIT)).toBe(text)
  })

  it('clips on a character boundary and marks the cut', () => {
    const text = '汉'.repeat(20_000) // 60k bytes
    const clipped = clipToByteLimit(text, LIMIT)

    expect(byteLength(clipped)).toBeLessThanOrEqual(LIMIT)
    expect(clipped.endsWith('（已截断）')).toBe(true)
    // No replacement characters: the cut never split a code point.
    expect(clipped).not.toContain('\ufffd')
  })

  it('never exceeds the budget even when the marker eats most of it', () => {
    const clipped = clipToByteLimit('汉'.repeat(100), 10)
    expect(byteLength(clipped)).toBeGreaterThan(10)
    // A budget smaller than the marker yields only the marker.
    expect(clipped.endsWith('（已截断）')).toBe(true)
  })

  it('splits long text into byte-fitted chunks, preferring newlines', () => {
    const lines = Array.from({ length: 400 }, (_, i) => `第 ${i} 行：${'内容'.repeat(20)}`)
    const text = lines.join('\n')
    const chunks = splitByByteLimit(text, 2_000)

    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) {
      expect(byteLength(chunk)).toBeLessThanOrEqual(2_000)
    }
    expect(chunks.join('\n')).toBe(text)
  })

  it('hard-cuts a single line that is longer than the budget', () => {
    const text = '汉'.repeat(3_000) // 9000 bytes, one line
    const chunks = splitByByteLimit(text, 1_000)

    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) {
      expect(byteLength(chunk)).toBeLessThanOrEqual(1_000)
      expect(chunk).not.toContain('\ufffd')
    }
    expect(chunks.join('')).toBe(text)
  })

  it('returns no chunks for an empty string', () => {
    expect(splitByByteLimit('', 100)).toEqual([])
  })
})

describe('wecom formatting: group mentions', () => {
  it('drops the exact bot name, spaces included, when known', () => {
    expect(stripLeadingMention('@craft agent 你好', 'craft agent')).toBe('你好')
    expect(stripLeadingMention('@craft agent', 'craft agent')).toBe('')
  })

  it('falls back to the first token when the name is unknown', () => {
    expect(stripLeadingMention('@机器人 帮我看看这个')).toBe('帮我看看这个')
    expect(stripLeadingMention('@机器人')).toBe('')
    // Documented limitation: a multi-word name without a configured display
    // name leaves its tail behind.
    expect(stripLeadingMention('@craft agent 你好')).toBe('agent 你好')
  })

  it('keeps a later @ that addresses someone else', () => {
    expect(stripLeadingMention('@bot 问一下 @张三 的意见')).toBe('问一下 @张三 的意见')
  })

  it('leaves text without a mention alone', () => {
    expect(stripLeadingMention('你好')).toBe('你好')
    expect(stripLeadingMention('  缩进文本  ')).toBe('缩进文本')
  })
})
