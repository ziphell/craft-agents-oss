import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { OFFICE_DOMAINS } from './office-domains.ts'
import {
  TOOL_BRIEF_CAPABILITY,
  TOOL_DESCRIPTIONS,
  composeToolDescription,
  getToolDefsAsJsonSchema,
} from './tool-defs.ts'

/**
 * A tool description is paid for by **every session**, whether or not the tool is used: it sits in
 * the model's instructions from the first turn. That is why it stays a brief for its door, and the
 * detail lives in the guide the tool blocks on until it has been read — read once, and only by the
 * sessions that do the work.
 *
 * The document tools were one door at ~1,460 tokens, most of it a second copy of that guide. They are
 * five doors now, and the ceiling below is what keeps each of them from growing back into a manual.
 */
const BUDGETS: Record<string, number> = {
  docx_tool: 100,
  xlsx_tool: 100,
  pptx_tool: 120,
  pdf_tool: 100,
  convert_tool: 90,
  drawio_tool: 750,
  // A workbook is a zip with a JSON document; the brief is the command index and the op names.
  xmind_tool: 900,
  // `asr_tool` reads a recording into words, routed by the person's setting.
  asr_tool: 500,
  // `tts_tool` writes one script as speech; the voice catalog lives in `voices`, not the brief.
  tts_tool: 350,
  // `audio_tool` generates one clip from a prompt; prompt rules and catalogues live in `help`.
  audio_tool: 350,
  // `recording_tool` is the local decoder: probe, frames and audio; no account and no model.
  recording_tool: 450,
  // `understand_tool` is the one model question about a recording, and its own door.
  understand_tool: 300,
  // `timeline_tool` is a timeline door. The op list and document shape live in `timeline_tool help`,
  // read once and only by sessions that cut; the brief stays an index.
  timeline_tool: 300,
}

/** Words-and-symbols, ×1.33 — the same estimate the repo uses when it talks about prompt cost. */
function estimateTokens(text: string): number {
  return Math.round(text.split(/\s+/).filter(Boolean).length * 1.33)
}

describe('tool description budgets', () => {
  for (const [name, budget] of Object.entries(BUDGETS)) {
    it(`${name} stays a brief (≤ ${budget} tokens)`, () => {
      const description = (TOOL_DESCRIPTIONS as Record<string, string>)[name]
      expect(description).toBeDefined()
      expect(estimateTokens(description!)).toBeLessThanOrEqual(budget)
    })
  }

  it('every document door names its own commands, so the brief is also the index', () => {
    for (const door of OFFICE_DOMAINS) {
      const brief = (TOOL_DESCRIPTIONS as Record<string, string>)[door.toolName] as string
      expect(brief).toBeDefined()
      for (const command of door.commands) {
        // A door that cannot name a command it answers is a door a model will not find the command in.
        expect(brief).toContain(`\`${command}`)
      }
    }
  })

  it('a format-specific command belongs to exactly one door', () => {
    /** Verbs every format has, answered per door for its own files — that is what the split is for. */
    const EVERY_FORMAT = new Set(['create', 'read', 'apply', 'check', 'render', 'merge'])
    const seen = new Map<string, string>()
    for (const door of OFFICE_DOMAINS) {
      for (const command of door.commands) {
        if (EVERY_FORMAT.has(command)) continue
        const owner = seen.get(command)
        // Two doors answering one format-specific command is the ambiguity the split removes.
        expect(owner).toBeUndefined()
        seen.set(command, door.toolName)
      }
    }
  })
})

describe('capability-gated brief paragraphs', () => {
  it('keeps inline-tag paragraphs out of the base tts_tool brief and adds one provider at a time', () => {
    expect(TOOL_DESCRIPTIONS.tts_tool).not.toContain('inline tags')
    expect(composeToolDescription('tts_tool', TOOL_DESCRIPTIONS.tts_tool)).toBe(
      TOOL_DESCRIPTIONS.tts_tool,
    )
    const volcano = composeToolDescription('tts_tool', TOOL_DESCRIPTIONS.tts_tool, [
      TOOL_BRIEF_CAPABILITY.ttsVolcengineInlineTags,
    ])
    expect(volcano).toContain('火山 Seed TTS 3.0')
    expect(volcano).toContain('help inline-tags')

    const bailian = composeToolDescription('tts_tool', TOOL_DESCRIPTIONS.tts_tool, [
      TOOL_BRIEF_CAPABILITY.ttsBailianInlineTags,
    ])
    expect(bailian).toContain('百炼 Qwen-Audio-TTS')
    expect(bailian).toContain('30-tag')
    expect(bailian).not.toContain('With 火山 Seed TTS 3.0')
  })

  it('the JSON schema builder appends a paragraph only when its capability is reported', () => {
    const brief = (capabilities?: string[]) =>
      getToolDefsAsJsonSchema({
        prefix: 'mcp__session__',
        ...(capabilities ? { briefCapabilities: capabilities } : {}),
      }).find(def => def.name === 'mcp__session__tts_tool')!.description
    expect(brief()).not.toContain('inline tags')
    expect(brief([TOOL_BRIEF_CAPABILITY.ttsVolcengineInlineTags])).toContain('火山 Seed TTS 3.0')
    expect(brief([TOOL_BRIEF_CAPABILITY.ttsBailianInlineTags])).toContain('百炼 Qwen-Audio-TTS')
  })
})

describe('understand guide', () => {
  const guide = () => readFileSync(join(GUIDES_DIR, 'understand-tool.md'), 'utf8')

  it('is the file the tool description points at', () => {
    expect(TOOL_DESCRIPTIONS.understand_tool).toContain('understand-tool.md')
    expect(guide()).toContain('understand_tool')
  })

  it('documents every route and sampler the schema names', () => {
    for (const name of ['frames-audio', 'audio', 'frames', 'transcript', 'transcript-frames', 'sampling', 'fps']) {
      expect(guide()).toContain(name)
    }
  })
})

/**
 * The guides are the other half of the budget: a brief may stay short only because the guide it names
 * holds the detail. The bundled folder is the source of truth — `~/.craft-agent/docs` is synced from
 * it on every launch — so a guide that lost a command, or still names the pre-split `office_tool`, is
 * a door whose brief points at an answer that is not there.
 */
const GUIDES_DIR = resolve(import.meta.dir, '../../../apps/electron/resources/docs')

describe('document guides', () => {
  for (const door of OFFICE_DOMAINS) {
    it(`${door.docFile} documents every command ${door.toolName} answers`, () => {
      const guide = readFileSync(join(GUIDES_DIR, door.docFile), 'utf8')
      expect(guide).not.toContain('office_tool')
      for (const command of door.commands) {
        expect(guide).toMatch(new RegExp(`${door.toolName}\\s+${command}\\b`))
      }
    })
  }
})
