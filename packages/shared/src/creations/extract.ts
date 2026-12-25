/**
 * Which tool calls name a document — and where in their arguments it is.
 *
 * **A whitelist, not a heuristic.** A generic "any string that looks like a path" rule reads the
 * `--to pdf` of a conversion as a file called `pdf`, and an `old_string` in an edit as a document.
 * Every entry below is here because a real tool names a real output. A **shell** command is read
 * the same way — `--out`, `--outdir`, a redirection — because those arguments only ever hold a
 * destination; what stays unread is the body of a heredoc or of a script it runs, which can write
 * anything and would be a guess.
 *
 * Two roles, and the difference matters downstream:
 *
 * - **created** — the argument *is* an output: `Write`'s `file_path`, `--out`, `export --to`.
 * - **modified** — the argument is the document a command operated on (`office_tool apply x.docx`).
 *
 * `explicit` marks the first group. It is what lets a source tree's edits be filtered out while a
 * `--out` into that same tree stays visible: naming an output is a statement about intent, and
 * editing a file in place is not.
 */

/** One path a tool call names, before normalization. */
export interface ArtifactHit {
  /** As written in the argument — `scan.ts` turns it into an absolute path. */
  raw: string
  role: 'created' | 'modified'
  /** The argument named an output rather than a document that was operated on. */
  explicit: boolean
  tool: string
  /**
   * The path is a folder the command filled (`bun build --outdir dist`), not a file.
   *
   * What it holds is the work, and reading it is one `readdir` of a folder a tool just named — not
   * a scan of the tree.
   */
  directory?: boolean
}

/** Tools whose `file_path` is the file they wrote. */
const FILE_PATH_TOOLS: Record<string, 'created' | 'modified'> = {
  Write: 'created',
  write: 'created',
  Edit: 'modified',
  edit: 'modified',
  MultiEdit: 'modified',
  NotebookEdit: 'modified',
}

/**
 * `explicit` means "a tool named this as an output", not "a tool wrote it".
 *
 * The difference is the whole filter. `Write` creates a file, but it also creates `package.json` in
 * a checkout the agent was editing and `tsconfig.json` beside it — files that are *written* without
 * being *delivered*. `--out`, `export --to` and `transform_data`'s `outputFile` are the arguments
 * that only ever hold a destination, so they are the ones allowed to pull a file out of a source
 * tree and into the library.
 */

/**
 * Split a command the way a shell would, without a shell.
 *
 * Quoting is the only feature that matters here: `--out "C:\My Docs\a.pdf"` is one argument, and
 * a naive `split(' ')` would produce two paths that do not exist.
 */
export function splitCommand(command: unknown): string[] {
  const text = Array.isArray(command) ? command.join(' ') : typeof command === 'string' ? command : ''
  if (!text.trim()) return []
  const tokens: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = null
      else current += char
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (/\s/.test(char)) {
      if (current) tokens.push(current)
      current = ''
      continue
    }
    current += char
  }
  if (current) tokens.push(current)
  return tokens
}

/** Every value of `--out` / `-o`, in both `--out x` and `--out=x` forms. */
export function outFlags(tokens: string[]): string[] {
  const values: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!
    const equals = /^(?:--out|-o)=(.*)$/.exec(token)
    if (equals) {
      if (equals[1]) values.push(equals[1])
      continue
    }
    if (token === '--out' || token === '-o') {
      const next = tokens[i + 1]
      if (next && !next.startsWith('-')) values.push(next)
    }
  }
  return values
}

/** The first positional after the verb — the document a command operates on. */
export function firstPositional(tokens: string[]): string | null {
  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i]!
    if (token.startsWith('-')) continue
    return token
  }
  return null
}

/** The long spellings of `--out`: every one of them only ever holds a file. */
const OUTPUT_FLAGS = new Set(['--out', '-o', '--output', '--out-file', '--outfile', '-O'])

/** Flags whose value is a **folder** a command fills — `bun build --outdir dist`. */
const OUTPUT_DIR_FLAGS = new Set(['--outdir', '--out-dir', '--out-directory'])

/** `>` / `>>` on their own (with or without a stream number): the target is the next token. */
const REDIRECT_ALONE = /^[12]?>>?$/
/** `>file` / `>>file` / `2>file`: the target is the rest of the token. */
const REDIRECT_ATTACHED = /^[12]?>>?(.+)$/

/**
 * Where a shell command says it writes.
 *
 * Three forms, and only these: a destination flag, a destination flagged as a folder, and a
 * redirection. Deliberately not read: a positional argument (the *input* of `cp a.md b.md` is a
 * coin toss), and anything after `&&`/`|` (a different command's problem).
 */
export function shellOutputs(tokens: string[]): Array<{ raw: string; directory: boolean }> {
  const out: Array<{ raw: string; directory: boolean }> = []
  const add = (raw: string, directory: boolean) => {
    const value = raw.trim()
    // `&1` is a stream, `-` a stdin/stdout placeholder: neither is a file on disk.
    if (!value || value.startsWith('&') || value.startsWith('-')) return
    out.push({ raw: value, directory })
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!

    // `--out=x`, `-o=x`, `--outdir=dist`
    const equals = /^(--?[A-Za-z-]+)=(.*)$/.exec(token)
    if (equals) {
      const [, flag, value] = equals
      if (OUTPUT_DIR_FLAGS.has(flag!)) add(value!, true)
      else if (OUTPUT_FLAGS.has(flag!)) add(value!, false)
      continue
    }

    if (OUTPUT_FLAGS.has(token) || OUTPUT_DIR_FLAGS.has(token)) {
      add(tokens[i + 1] ?? '', OUTPUT_DIR_FLAGS.has(token))
      continue
    }

    if (REDIRECT_ALONE.test(token)) {
      add(tokens[i + 1] ?? '', false)
      continue
    }
    const attached = REDIRECT_ATTACHED.exec(token)
    if (attached) add(attached[1]!, false)
  }

  return out
}

/**
 * `office_tool`'s verbs that change their argument in place.
 *
 * Everything else in that command line (`read`, `convert`, `render`, `check`, `compare`, `deck_*`)
 * only *reads* the positional: `convert contract.docx --to pdf` writes a PDF and leaves the Word
 * file alone, so calling the docx modified would put a file in the library that no turn changed.
 */
const OFFICE_IN_PLACE = new Set(['apply', 'pdf'])

export function extractArtifacts(toolName: string, input: unknown): ArtifactHit[] {
  if (!input || typeof input !== 'object') return []
  const args = input as Record<string, unknown>
  const hits: ArtifactHit[] = []

  const filePathRole = FILE_PATH_TOOLS[toolName]
  if (filePathRole) {
    const path = args.file_path ?? args.path ?? args.filename
    if (typeof path === 'string' && path.trim()) {
      hits.push({ raw: path, role: filePathRole, explicit: false, tool: toolName })
    }
    return hits
  }

  // A shell command names its destinations the way the app's own tools do. This is the half of a
  // command that is knowable — a build's `--outdir`, a script's `> report.md` — and it is what makes
  // an engine's output visible when nothing else named it.
  if (toolName === 'Bash' || toolName === 'bash') {
    const tokens = splitCommand(args.command ?? args.args)
    if (!tokens.length) return hits
    for (const output of shellOutputs(tokens)) {
      hits.push({
        raw: output.raw,
        role: 'created',
        explicit: true,
        tool: toolName,
        ...(output.directory ? { directory: true } : {}),
      })
    }
    return hits
  }

  // Media doors name their output the same way the document tools do. `--out` is the output for
  // transforms, generation, speech synthesis and transcription; help, voices and other read verbs
  // name no output, so they are not hits.
  const mediaVerbs = MEDIA_OUT_VERBS[toolName]
  if (mediaVerbs) {
    const tokens = splitCommand(args.command ?? args.args)
    const verb = tokens[0]?.toLowerCase()
    if (!verb || !mediaVerbs.has(verb)) return hits
    for (const raw of outFlags(tokens)) {
      hits.push({ raw, role: 'created', explicit: true, tool: toolName })
    }
    return hits
  }

  // The mind-map door writes `--out` (create/read), `--to` (export), and edits its positional
  // with `apply` — the same three facts the document doors have, in one command line.
  if (toolName === 'xmind_tool') {
    const tokens = splitCommand(args.command ?? args.args)
    if (!tokens.length) return hits
    const verb = tokens[0]!.toLowerCase()
    for (const raw of outFlags(tokens)) {
      hits.push({ raw, role: 'created', explicit: true, tool: toolName })
    }
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!
      const target = token === '--to' ? tokens[i + 1] : /^--to=(.*)$/.exec(token)?.[1]
      if (target && !target.startsWith('-')) {
        hits.push({ raw: target, role: 'created', explicit: true, tool: toolName })
      }
    }
    if (verb === 'apply') {
      const positional = firstPositional(tokens)
      if (positional) hits.push({ raw: positional, role: 'modified', explicit: false, tool: toolName })
    }
    return hits
  }

  // The app's own tools take a command line rather than named arguments.
  if (OFFICE_DOC_TOOLS.has(toolName) || toolName === 'drawio_tool' || toolName === 'browser_tool') {
    const tokens = splitCommand(args.command ?? args.args)
    if (!tokens.length) return hits
    const verb = tokens[0]!.toLowerCase()

    for (const raw of outFlags(tokens)) {
      hits.push({ raw, role: 'created', explicit: true, tool: toolName })
    }

    if (toolName === 'drawio_tool') {
      // `export <file> --to <out>`: the output is `--to`, not `--out`.
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i]!
        const target = token === '--to' ? tokens[i + 1] : /^--to=(.*)$/.exec(token)?.[1]
        if (target && !target.startsWith('-')) {
          hits.push({ raw: target, role: 'created', explicit: true, tool: toolName })
        }
      }
      return hits
    }

    if (OFFICE_DOC_TOOLS.has(toolName) && OFFICE_IN_PLACE.has(verb)) {
      const positional = firstPositional(tokens)
      if (positional) hits.push({ raw: positional, role: 'modified', explicit: false, tool: toolName })
    }
    return hits
  }

  // `transform_data` writes relative to the session's `data/` folder, so the path is assembled by
  // the scanner (it knows the session directory) — the raw value here is the relative name.
  if (toolName === 'transform_data') {
    const output = args.outputFile
    if (typeof output === 'string' && output.trim()) {
      hits.push({ raw: `data/${output}`, role: 'created', explicit: true, tool: toolName })
    }
  }

  return hits
}

/** Tools this module understands. Exported for the coverage test, not for routing. */
/** The document doors — one per format, plus conversions (`office-domains.ts`). */
const OFFICE_DOC_TOOLS = new Set(['docx_tool', 'xlsx_tool', 'pptx_tool', 'pdf_tool', 'convert_tool'])

/** Media command doors: only these verbs write the `--out` file they name. */
const MEDIA_OUT_VERBS: Record<string, Set<string>> = {
  video_tool: new Set(['trim', 'split', 'compress', 'crop', 'mute', 'extract-audio']),
  tts_tool: new Set(['synthesize']),
  audio_tool: new Set(['generate']),
  asr_tool: new Set(['transcribe']),
}

export const ARTIFACT_TOOLS: readonly string[] = [
  ...Object.keys(FILE_PATH_TOOLS),
  ...OFFICE_DOC_TOOLS,
  'drawio_tool',
  'xmind_tool',
  ...Object.keys(MEDIA_OUT_VERBS),
  'browser_tool',
  'transform_data',
]
