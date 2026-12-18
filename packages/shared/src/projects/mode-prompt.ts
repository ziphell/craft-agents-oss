import { DOC_REFS } from '../docs/index.ts'
import type { SessionMode } from '../sessions/types.ts'

/**
 * The work block — what a conversation is told when it is working in one of the
 * "thinking it through" modes.
 *
 * It is injected **only when the person says so**: a session carries a `mode` (one stage
 * at a time, or none), and a project being worked on is not the same thing as a project
 * being written specifications for. A project whose conversations are ordinary work gets
 * none of this.
 *
 * The folder is the whole of the answer to "where does this file live". It is the project
 * folder for the goal and the specifications, and the conversation's own `plans/` folder for
 * a plan — execution is session-scoped, while the intent it serves stays in the project.
 * Nothing here asks the agent to remember anything: the report it may be asked for is read
 * off the disk, every time.
 *
 * One mode is rendered at a time: `goal`, `spec` and `plan` are stages of the same work, and
 * `loop` is a conversation that keeps working toward the person's goal on its own — never
 * switches that sit on together, so only the current one is ever injected.
 *
 * The rules are stated as rules rather than as an explanation of the machinery: this text
 * is read by a model, not by the person using the app.
 */

/**
 * What the block needs: which layer, the folder this layer's file goes into, and — for a
 * plan — the project folder it reads the spec from.
 *
 * Deliberately not the whole project — the name, the assets and the memory are already in
 * `<project_context>`, and a second copy of them here would be the same facts said twice.
 */
export interface ModePromptContext {
  /** Which layer this conversation is working in. */
  mode: SessionMode
  /**
   * Absolute path to the folder this mode writes into: the project folder for `goal` and
   * `spec`, the conversation's own `plans/` folder for `plan`. A `loop` reads and writes no
   * folder of its own, so it carries none.
   */
  folderPath?: string
  /**
   * Absolute path to the project folder — where the goal and the specifications live. Required
   * by `plan`, whose spec is read from there, and redundant for the other two.
   */
  projectFolderPath?: string
}

/**
 * Escape a value written into the block's attribute.
 *
 * The path is chosen by the app rather than typed into the conversation, but it can still
 * carry a quote or a stray tag — a workspace folder may be named anything — and a path that
 * closed the element early would put the rest of the path in the prompt as instructions.
 */
function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * The parts that differ between modes: what this layer is about, what one file of it looks
 * like, the line it must not cross, and what has to be read before writing.
 *
 * `handoff` is only present where the layer ends and another system takes over.
 */
interface ModeWording {
  /** One sentence: what this layer is managing. */
  intro: string
  /** One sentence: the file convention (fixed name or suffix). Absent for `loop`, which keeps no file of its own. */
  artifact?: string
  /** The boundary — what this layer must not write. Absent for `loop`. */
  boundary?: string
  /** What must be read before writing. Absent for `loop`. */
  readBefore?: string
  /** Mode-specific rules, rendered where the rule set expects them (`loop` only). */
  rules?: string[]
  /** Where the thinking ends and the doing is handed off (plan only). */
  handoff?: string
  /**
   * What answering "what is missing" also means in this layer (plan only).
   *
   * Only a plan is written *to cover* another artifact, so only a plan can be set against one.
   * It is a reading of two files, asked for by the person — not a record, not a count, and
   * nothing is written down: the answer belongs in the conversation, where a person reads it.
   */
  whenAsked?: string
}

const MODE_WORDING: Record<SessionMode, ModeWording> = {
  goal: {
    intro: 'This conversation is settling the project\'s goal: why it exists and what it is for.',
    artifact:
      'The goal is one file, `goal.md`, at the root of this folder — a project keeps one goal, and it is a fixed name rather than a suffix.',
    boundary:
      'Write the goal and nothing past it: do not write how any of it is to be done, and do not write the detail of any single piece of it — detail belongs in a specification.',
    readBefore:
      'Before writing, read what the project already says about itself: its name, its description and its details.',
  },
  spec: {
    intro:
      'This conversation is writing a specification: what is needed, said so that a person can read it.',
    artifact:
      'A specification is one `*.spec.md` file in that folder — at its root or in a subfolder. A spec\'s path, relative to the folder, is its identity, and a link from one document to another is ordinary markdown. Files that share a stem are one piece of work, so the stem is how the files of one piece are grouped.',
    boundary:
      'Write what is needed, not how it is built: no tech stack, no APIs, no code structure — a spec is read by the people who asked for the work, not by the people who build it. Where something is not settled, say so; never guess. And record nowhere what implements a spec: that is a second description of the work, and it goes stale the moment a file changes.',
    readBefore:
      'Before writing, read the `*.spec.md` files already in the folder, and `goal.md` if there is one — a spec is written to fit the goal and the specs around it.',
  },
  plan: {
    intro:
      'This conversation is working out a plan: how one piece of the specification gets built.',
    artifact:
      'A plan is one `*.plan.md` file in this folder, named with the stem of the spec it serves — `cart.spec.md` in the project is served by `cart.plan.md` here.',
    boundary:
      'Write the steps, not the requirements: do not change what the specification asks for. If the intent itself needs to change, go back and change the `*.spec.md` it is written in.',
    readBefore:
      'Before writing, read the `*.spec.md` with the same stem from the project folder — a plan is written for one piece of the specification and must not drift from it — and `goal.md` if there is one.',
    handoff:
      'A plan is where the thinking ends: once the steps are settled, hand this `*.plan.md` file itself to the task generator, which reads it and turns the steps it states into nodes — it does not re-invent a decomposition. This family adds no `*.tasks.md` file.',
    whenAsked:
      '- "What is missing" here does not stop at this folder: set what the `*.spec.md` with the same\n  stem in the project folder asks for against the steps in this plan, and say which of it has no\n  step. Read both files then — and leave the answer in the conversation: do not write it down, do\n  not give it a number, and never record which plan implements which specification.',
  },
  loop: {
    intro:
      'This conversation is working toward the goal the person asked for, round after round, until it is achieved.',
    rules: [
      `- Work in rounds. After each reply this conversation continues on its own — do not ask the person to say "continue" or to confirm that you should keep going.`,
      `- Before you stop, confirm the goal against the real result: run the check, read the output, look at the files. Never assume it worked.`,
      `- Tool confirmations and plans are approved without asking the person while this mode is on: do not stop to ask for permission. Only a credential, a login or a choice only the person can make is worth stopping for — say clearly what you need and stop.`,
      `- Leave the person's files where they are. Do not move, rename or delete them; saying that one is in the wrong place is fine.`,
    ],
  },
}

/**
 * Escape a value written into the block's text.
 *
 * Paths are chosen by the app rather than typed into the conversation, but a workspace folder
 * may be named anything; a stray `&` or `<` must not be read as markup.
 */
function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function formatModeContextForPrompt(ctx: ModePromptContext): string {
  const wording = MODE_WORDING[ctx.mode]
  const isLoop = ctx.mode === 'loop'

  // A plan in a conversation that belongs to no project has no specification to serve. It is
  // still a plan — steps for this conversation — so the block leaves out the parts that would
  // point at a project folder that is not there.
  const hasProject = Boolean(ctx.projectFolderPath)

  // Where this layer's file goes. A plan is execution and lives in the conversation's own
  // plans folder; the goal and the specifications are intent and live in the project folder.
  // A loop keeps no layer file, so it names no folder at all.
  const location = isLoop
    ? undefined
    : ctx.mode === 'plan'
      ? `This folder is this conversation's plans folder — the plan is written here, and it is not the working directory.${
          hasProject
            ? ` The goal and the specifications stay in the project folder: ${escapeText(ctx.projectFolderPath!)}.`
            : ''
        }`
      : `This folder is where the thinking is written down — the goal and the specifications are files in it, and it is not the working directory.`

  // Without a project there is no same-stem spec to read; a plan must not invent one.
  const readBefore =
    ctx.mode === 'plan' && !hasProject
      ? 'Before writing, read any plan files already in this folder and anything the person points you at — do not invent a specification to plan against.'
      : wording.readBefore

  // The rules that hold in every layer. Kept as bullets so a layer can add one in the right
  // place — what "what is missing" means beyond the folder belongs next to the folder answer.
  // A loop reads no folder, so none of the folder rules apply to it.
  const commonRules = isLoop ? [] : [
    `- When the person asks what is missing, read that folder and answer from what is there: which
  files exist, what sits beside them, and which links point at a file that is not there. Read it
  again each time — never answer from memory, and never from what an earlier turn said.`,
    ...(wording.whenAsked && !(ctx.mode === 'plan' && !hasProject) ? [wording.whenAsked] : []),
    `- Leave the person's files where they are. Do not move, rename or delete them; saying that one is
  in the wrong place is fine.`,
    `- The longer form of these rules is in ${DOC_REFS.layers}. Read it before the first file of a
  session.`,
  ]

  const parts = [
    wording.intro,
    ...(location ? [location] : []),
    ...(wording.artifact ? [wording.artifact] : []),
    ...(wording.boundary ? [wording.boundary] : []),
    ...(readBefore ? [readBefore] : []),
    ...(wording.rules ?? []),
    ...(wording.handoff ? [wording.handoff] : []),
    ...(commonRules.length > 0 ? [commonRules.join('\n')] : []),
  ]

  const attributes = [
    `mode="${ctx.mode}"`,
    ...(ctx.folderPath ? [`folder="${escapeAttr(ctx.folderPath)}"`] : []),
    ...(ctx.mode === 'plan' && ctx.projectFolderPath
      ? [`project="${escapeAttr(ctx.projectFolderPath)}"`]
      : []),
  ]

  return `<work ${attributes.join(' ')}>
${parts.join('\n\n')}
</work>`
}
