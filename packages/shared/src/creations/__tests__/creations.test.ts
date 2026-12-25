import { describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { extractArtifacts, outFlags, shellOutputs, splitCommand } from '../extract'
import { formatOfPath, normalizeArtifactPath, placeOfPath, titleOfPath } from '../paths'
import { createCreationsCache, refreshCreations } from '../scan'

describe('splitCommand', () => {
  it('keeps a quoted path as one argument', () => {
    expect(splitCommand('create --from a.csv --out "C:\\My Docs\\a b.xlsx"')).toEqual([
      'create',
      '--from',
      'a.csv',
      '--out',
      'C:\\My Docs\\a b.xlsx',
    ])
  })

  it('accepts an argv array and ignores a non-string', () => {
    expect(splitCommand(['convert', 'a.md', '--to', 'pdf'])).toEqual(['convert', 'a.md', '--to', 'pdf'])
    expect(splitCommand(undefined)).toEqual([])
  })
})

describe('outFlags', () => {
  it('reads both --out forms and stops at a flag', () => {
    expect(outFlags(['apply', 'a.docx', '--out', 'b.docx'])).toEqual(['b.docx'])
    expect(outFlags(['render', 'a.docx', '--out=x.png'])).toEqual(['x.png'])
    expect(outFlags(['render', 'a.docx', '--out', '--page', '2'])).toEqual([])
  })
})

describe('shellOutputs', () => {
  it('reads a destination flag in every spelling', () => {
    expect(shellOutputs(splitCommand('node gen.js --out report.html'))).toEqual([
      { raw: 'report.html', directory: false },
    ])
    expect(shellOutputs(splitCommand('tool --output=x.md'))).toEqual([{ raw: 'x.md', directory: false }])
    expect(shellOutputs(splitCommand('tool -o "C:\\My Docs\\a b.pdf"'))).toEqual([
      { raw: 'C:\\My Docs\\a b.pdf', directory: false },
    ])
  })

  it('marks a folder flag so its contents are read rather than the folder itself', () => {
    expect(shellOutputs(splitCommand('bun build ./src --outdir dist'))).toEqual([
      { raw: 'dist', directory: true },
    ])
  })

  it('reads a redirection, and not a stream', () => {
    expect(shellOutputs(splitCommand('node gen.js > out/report.md'))).toEqual([
      { raw: 'out/report.md', directory: false },
    ])
    expect(shellOutputs(splitCommand('cmd 2> err.log'))).toEqual([{ raw: 'err.log', directory: false }])
    // `2>&1` is a stream: the `&1` is not a file, and the same command's `> out.md` is.
    expect(shellOutputs(splitCommand('cmd > out.md 2>&1'))).toEqual([{ raw: 'out.md', directory: false }])
  })

  it('says nothing about a copy’s input or a command with no destination', () => {
    expect(shellOutputs(splitCommand('cp a.md b.md'))).toEqual([])
    expect(shellOutputs(splitCommand('git status --short'))).toEqual([])
  })
})

describe('extractArtifacts', () => {
  it('takes Write as a created file and Edit as a modified one', () => {
    // A `Write` creates a file but does not *name an output* — that distinction is the filter
    // that keeps a checkout's `package.json` out of the library.
    expect(extractArtifacts('Write', { file_path: 'C:\\a\\b.md', content: 'x' })).toEqual([
      { raw: 'C:\\a\\b.md', role: 'created', explicit: false, tool: 'Write' },
    ])
    expect(extractArtifacts('Edit', { file_path: 'C:\\a\\b.md' })[0]).toMatchObject({
      role: 'modified',
      explicit: false,
    })
  })

  it('reads only --out from a create, never its --from source', () => {
    const hits = extractArtifacts('docx_tool', {
      command: 'create --type xlsx --from t.csv --out workbooks/w.xlsx --header',
    })
    expect(hits.map((hit) => hit.raw)).toEqual(['workbooks/w.xlsx'])
    expect(hits[0]).toMatchObject({ role: 'created', explicit: true })
  })

  it('takes the document itself when the verb edits it in place', () => {
    const hits = extractArtifacts('docx_tool', { command: 'apply report.docx --ops ops.json' })
    expect(hits).toEqual([{ raw: 'report.docx', role: 'modified', explicit: false, tool: 'docx_tool' }])
  })

  it('does not call the input of a conversion modified', () => {
    const hits = extractArtifacts('docx_tool', { command: 'convert notes.md --to docx --out notes.docx' })
    expect(hits).toEqual([{ raw: 'notes.docx', role: 'created', explicit: true, tool: 'docx_tool' }])
  })

  it('reads --to as the output of a drawio export', () => {
    const hits = extractArtifacts('drawio_tool', { command: 'export flows/a.drawio --to out/a.png --format png' })
    expect(hits.map((hit) => hit.raw)).toEqual(['out/a.png'])
  })

  it('reads the pdf a browser print wrote', () => {
    expect(extractArtifacts('browser_tool', { command: 'pdf --out C:\\tmp\\page.pdf --landscape' })[0]).toMatchObject({
      raw: 'C:\\tmp\\page.pdf',
      explicit: true,
    })
  })

  it('reads a build’s folder as the works inside it, not as the work', () => {
    expect(extractArtifacts('Bash', { command: 'bun build ./src/index.tsx --outdir dist' })).toEqual([
      { raw: 'dist', role: 'created', explicit: true, tool: 'Bash', directory: true },
    ])
  })

  it('reads a shell redirection as the file it wrote', () => {
    expect(extractArtifacts('Bash', { command: 'node gen.js > out/report.md' })[0]).toMatchObject({
      raw: 'out/report.md',
      role: 'created',
      explicit: true,
    })
  })

  it('resolves transform_data output against the session data folder', () => {
    expect(extractArtifacts('transform_data', { outputFile: 'rows.json' })[0]?.raw).toBe('data/rows.json')
  })

  it('reads the file each media door writes, and ignores read-only verbs', () => {
    expect(
      extractArtifacts('tts_tool', { command: ['synthesize', '--text', 'hi', '--out', 'assets/voice.mp3'] }),
    ).toEqual([{ raw: 'assets/voice.mp3', role: 'created', explicit: true, tool: 'tts_tool' }])
    expect(extractArtifacts('tts_tool', { command: 'voices --search warm' })).toEqual([])
    expect(
      extractArtifacts('audio_tool', { command: ['generate', '--prompt', 'hi', '--out', 'assets/clip.mp3'] }),
    ).toEqual([{ raw: 'assets/clip.mp3', role: 'created', explicit: true, tool: 'audio_tool' }])
    expect(
      extractArtifacts('asr_tool', { command: ['transcribe', 'words.wav', '--out', 'words.srt'] }),
    ).toEqual([{ raw: 'words.srt', role: 'created', explicit: true, tool: 'asr_tool' }])

    // video_tool transforms name their output with --out; help reads only.
    expect(extractArtifacts('video_tool', { command: ['trim', 'in.mp4', '--from', '1s', '--to', '2s', '--out', 'cut.mp4'] })).toEqual([
      { raw: 'cut.mp4', role: 'created', explicit: true, tool: 'video_tool' },
    ])
    expect(extractArtifacts('video_tool', { command: 'help' })).toEqual([])
    // The retired media_tool is no longer part of the surface.
    expect(extractArtifacts('media_tool', { command: ['generate', '--out', 'assets/a.png'] })).toEqual([])
  })

  it('says nothing about a tool it does not know', () => {
    expect(extractArtifacts('read_file', { path: 'C:\\a\\b.md' })).toEqual([])
    expect(extractArtifacts('Write', { content: 'no path here' })).toEqual([])
  })
})

describe('paths', () => {
  const ctx = {
    workspaceRootPath: 'C:\\ws',
    sessionDir: 'C:\\ws\\sessions\\s1',
    cwd: 'C:\\ws\\projects\\p1',
  }

  it('substitutes the session placeholder older prompts left behind', () => {
    expect(normalizeArtifactPath('{{SESSION_PATH}}\\plans\\a.md', ctx)).toBe('C:\\ws\\sessions\\s1\\plans\\a.md')
  })

  it('expands ~ to the home directory, not to the workspace', () => {
    expect(normalizeArtifactPath('~/notes/a.md', ctx)).toBe(join(homedir(), 'notes\\a.md').replace(/\//g, '\\'))
  })

  it('resolves a relative path against the session cwd', () => {
    expect(normalizeArtifactPath('reports/a.pdf', ctx)).toBe('C:\\ws\\projects\\p1\\reports\\a.pdf')
  })

  it('drops the quotes a command line may carry', () => {
    expect(normalizeArtifactPath('"C:\\ws\\a b.md"', ctx)).toBe('C:\\ws\\a b.md')
  })

  it('classifies by extension and by place', () => {
    expect(formatOfPath('a.MD')).toBe('md')
    expect(formatOfPath('a.docx')).toBe('docx')
    expect(formatOfPath('a.png')).toBe('image')
    expect(formatOfPath('a.mp4')).toBe('video')
    expect(formatOfPath('a.mp3')).toBe('audio')
    expect(formatOfPath('a.zip')).toBeNull()
    expect(formatOfPath('noext')).toBeNull()

    expect(placeOfPath('C:\\ws\\sessions\\s1\\data\\a.md', 'C:\\ws')).toEqual({ place: 'session', projectSlug: null })
    expect(placeOfPath('C:\\ws\\projects\\p1\\a.md', 'C:\\ws')).toEqual({ place: 'project', projectSlug: 'p1' })
    expect(placeOfPath('C:\\ws\\sources\\x\\a.md', 'C:\\ws')).toEqual({ place: 'source', projectSlug: null })
    expect(placeOfPath('C:\\elsewhere\\a.md', 'C:\\ws')).toEqual({ place: 'external', projectSlug: null })
  })

  it('uses the file name as the title', () => {
    expect(titleOfPath('C:\\ws\\a\\b c.md')).toBe('b c.md')
  })
})

describe('refreshCreations', () => {
  /** A workspace with one session that wrote a document and one that edited a source file. */
  function buildWorkspace(): string {
    const root = mkdtempSync(join(tmpdir(), 'creations-'))
    const sessionDir = join(root, 'sessions', 's1')
    mkdirSync(join(sessionDir, 'data'), { recursive: true })
    mkdirSync(join(root, 'sources', 'api'), { recursive: true })
    mkdirSync(join(root, 'projects', 'p1'), { recursive: true })

    writeFileSync(join(sessionDir, 'data', 'report.md'), '# report\n', 'utf8')
    writeFileSync(join(sessionDir, 'data', 'rows.json'), '{}\n', 'utf8')
    // Media is a work too: a picture, video or recording a turn produced belongs in the library.
    writeFileSync(join(sessionDir, 'data', 'screenshot.png'), 'not really a png', 'utf8')
    writeFileSync(join(root, 'sources', 'api', 'guide.md'), '# guide\n', 'utf8')
    writeFileSync(join(root, 'projects', 'p1', 'deck.html'), '<html></html>', 'utf8')
    // The agent's own scratchpad for that project, which is not a deliverable.
    writeFileSync(join(root, 'projects', 'p1', 'MEMORY.md'), '# memory\n', 'utf8')
    // A skill definition, which is machinery however it is named.
    mkdirSync(join(root, 'projects', 'p1', '.agents', 'skills', 'x'), { recursive: true })
    writeFileSync(join(root, 'projects', 'p1', '.agents', 'skills', 'x', 'SKILL.md'), '# skill\n', 'utf8')

    const lines = [
      JSON.stringify({ id: 's1', name: '报告会话', workingDirectory: root }),
      JSON.stringify({
        id: 'm1',
        type: 'tool',
        timestamp: 1000,
        toolName: 'Write',
        toolInput: { file_path: join(sessionDir, 'data', 'report.md') },
      }),
      JSON.stringify({
        id: 'm2',
        type: 'tool',
        timestamp: 1001,
        toolName: 'Edit',
        toolInput: { file_path: join(root, 'sources', 'api', 'guide.md') },
      }),
      JSON.stringify({
        id: 'm3',
        type: 'tool',
        timestamp: 1002,
        toolName: 'Write',
        toolInput: { file_path: join(root, 'projects', 'p1', 'deck.html') },
      }),
      JSON.stringify({
        id: 'm4',
        type: 'tool',
        timestamp: 1003,
        toolName: 'Write',
        toolInput: { file_path: join(root, 'projects', 'p1', 'MEMORY.md') },
      }),
      JSON.stringify({
        id: 'm5',
        type: 'tool',
        timestamp: 1004,
        toolName: 'Write',
        toolInput: { file_path: join(root, 'projects', 'p1', '.agents', 'skills', 'x', 'SKILL.md') },
      }),
      JSON.stringify({
        id: 'm6',
        type: 'tool',
        timestamp: 1005,
        toolName: 'Write',
        toolInput: { file_path: join(sessionDir, 'data', 'rows.json') },
      }),
      JSON.stringify({
        id: 'm7',
        type: 'tool',
        timestamp: 1006,
        toolName: 'Write',
        toolInput: { file_path: join(sessionDir, 'data', 'screenshot.png') },
      }),
    ]
    writeFileSync(join(sessionDir, 'session.jsonl'), lines.join('\n') + '\n', 'utf8')
    return root
  }

  it('shows session and project documents, hides a source edit, and keeps provenance', async () => {
    const root = buildWorkspace()
    try {
      const snapshot = await refreshCreations(root, createCreationsCache())
      // `MEMORY.md` (the project's own memory), the skill file and the `.json` are absent: a work
      // is a document or media, not the agent's scratchpad or its data.
      const titles = snapshot.creations.map((creation) => creation.title).sort()
      expect(titles).toEqual(['deck.html', 'report.md', 'screenshot.png'])

      const report = snapshot.creations.find((creation) => creation.title === 'report.md')!
      expect(report.place).toBe('session')
      expect(report.exists).toBe(true)
      expect(report.last).toMatchObject({
        sessionId: 's1',
        sessionName: '报告会话',
        messageId: 'm1',
        tool: 'Write',
        role: 'created',
      })

      const deck = snapshot.creations.find((creation) => creation.title === 'deck.html')!
      expect(deck.projectSlug).toBe('p1')
      expect(snapshot.stats.hidden).toBeGreaterThan(0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('finds a work a script wrote into the session’s own output folder', async () => {
    const root = mkdtempSync(join(tmpdir(), 'creations-data-'))
    try {
      const sessionDir = join(root, 'sessions', 's1')
      mkdirSync(join(sessionDir, 'data', 'site'), { recursive: true })
      mkdirSync(join(sessionDir, 'downloads'), { recursive: true })
      // Nobody named this file: it came out of a script. `data/` is the session's output folder,
      // so the folder is the evidence and a text format counts.
      writeFileSync(join(sessionDir, 'data', 'site', 'index.html'), '<!doctype html>\n')
      // The same format in `downloads/` was brought in, not made — a capture, and not a work.
      writeFileSync(join(sessionDir, 'downloads', 'page.html'), '<!doctype html>\n')
      writeFileSync(join(sessionDir, 'session.jsonl'), `${JSON.stringify({ id: 's1', name: '站' })}\n`)

      const snapshot = await refreshCreations(root, createCreationsCache())
      expect(snapshot.creations.map((creation) => creation.title)).toEqual(['index.html'])
      expect(snapshot.creations[0]!.last).toMatchObject({ tool: 'disk', role: 'created' })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('reads the works a build named, and nothing for a destination that is not there', async () => {
    const root = mkdtempSync(join(tmpdir(), 'creations-build-'))
    try {
      const sessionDir = join(root, 'sessions', 's1')
      mkdirSync(join(sessionDir, 'data'), { recursive: true })
      mkdirSync(join(root, 'dist'), { recursive: true })
      writeFileSync(join(root, 'dist', 'index.html'), '<!doctype html>\n')
      writeFileSync(join(root, 'dist', 'app.js'), 'console.log(1)\n')
      writeFileSync(
        join(sessionDir, 'session.jsonl'),
        [
          JSON.stringify({ id: 's1', name: 'build', workingDirectory: root }),
          JSON.stringify({
            id: 'm1',
            type: 'tool',
            timestamp: 10,
            toolName: 'Bash',
            toolInput: { command: 'bun build ./src --outdir dist' },
          }),
          JSON.stringify({
            id: 'm2',
            type: 'tool',
            timestamp: 11,
            toolName: 'Bash',
            toolInput: { command: 'node gen.js > out/never-written.md' },
          }),
        ].join('\n') + '\n',
      )

      const snapshot = await refreshCreations(root, createCreationsCache())
      // The folder the build named is read once — `dist/index.html` is the work, `dist/app.js` is
      // not a format a work can have, and the redirection that wrote nothing is not a card.
      expect(snapshot.creations.map((creation) => creation.title)).toEqual(['index.html'])
      expect(snapshot.creations[0]!.last).toMatchObject({ tool: 'Bash', role: 'created' })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('takes pictures and clips a command names as outputs', async () => {
    const root = mkdtempSync(join(tmpdir(), 'creations-media-'))
    try {
      const sessionDir = join(root, 'sessions', 's1')
      mkdirSync(sessionDir, { recursive: true })
      writeFileSync(join(sessionDir, 'poster.png'), 'png', 'utf8')
      writeFileSync(join(sessionDir, 'clip.mp4'), 'mp4', 'utf8')
      writeFileSync(
        join(sessionDir, 'session.jsonl'),
        [
          JSON.stringify({ id: 's1', name: '媒体生成', workingDirectory: sessionDir }),
          JSON.stringify({
            id: 'm1',
            type: 'tool',
            timestamp: 10,
            toolName: 'Bash',
            toolInput: { command: 'gen-image --prompt cat --out poster.png' },
          }),
          JSON.stringify({
            id: 'm2',
            type: 'tool',
            timestamp: 11,
            toolName: 'video_tool',
            toolInput: { command: ['trim', 'in.mp4', '--from', '1s', '--out', 'clip.mp4'] },
          }),
        ].join('\n') + '\n',
      )

      const snapshot = await refreshCreations(root, createCreationsCache())
      const titles = snapshot.creations.map((creation) => creation.title).sort()
      expect(titles).toEqual(['clip.mp4', 'poster.png'])

      const poster = snapshot.creations.find((creation) => creation.title === 'poster.png')!
      expect(poster.format).toBe('image')
      expect(poster.last).toMatchObject({ tool: 'Bash', messageId: 'm1', role: 'created' })

      const clip = snapshot.creations.find((creation) => creation.title === 'clip.mp4')!
      expect(clip.format).toBe('video')
      expect(clip.last).toMatchObject({ tool: 'video_tool', messageId: 'm2', role: 'created' })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('re-parses only the session that changed', async () => {
    const root = buildWorkspace()
    try {
      const cache = createCreationsCache()
      const first = await refreshCreations(root, cache)
      expect(first.stats.parsed).toBe(1)

      const second = await refreshCreations(root, cache)
      expect(second.stats.parsed).toBe(0)
      expect(second.creations.length).toBe(first.creations.length)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('keeps a deleted file out by default and shows it, greyed, when asked', async () => {
    const root = buildWorkspace()
    try {
      rmSync(join(root, 'sessions', 's1', 'data', 'report.md'))
      const cache = createCreationsCache()

      const withoutMissing = await refreshCreations(root, cache)
      expect(withoutMissing.creations.map((creation) => creation.title)).not.toContain('report.md')

      const withMissing = await refreshCreations(root, cache, { includeMissing: true })
      const gone = withMissing.creations.find((creation) => creation.title === 'report.md')!
      expect(gone.exists).toBe(false)
      expect(gone.bytes).toBe(0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('shows the source-tree edits too when the caller asks for them', async () => {
    const root = buildWorkspace()
    try {
      // `includeSources` lifts the *place* filter, never the format or bookkeeping ones.
      const snapshot = await refreshCreations(root, createCreationsCache(), { includeSources: true })
      expect(snapshot.creations.map((creation) => creation.title).sort()).toEqual([
        'deck.html',
        'guide.md',
        'report.md',
        'screenshot.png',
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  // A working directory is not scanned: the tool call is the record. A document a tool created
  // there is a work even though the path is outside the workspace; an in-place edit is not.
  it('shows a document created in the working directory without scanning it', async () => {
    const root = mkdtempSync(join(tmpdir(), 'creations-wd-'))
    const working = mkdtempSync(join(tmpdir(), 'creations-wd-out-'))
    try {
      const sessionDir = join(root, 'sessions', 's1')
      mkdirSync(sessionDir, { recursive: true })
      writeFileSync(join(working, 'report.md'), '# report\n', 'utf8')
      writeFileSync(join(working, 'guide.md'), '# guide\n', 'utf8')

      const lines = [
        JSON.stringify({ id: 's1', name: 'Working directory', workingDirectory: working }),
        JSON.stringify({
          id: 'm1',
          type: 'tool',
          timestamp: 1000,
          toolName: 'Write',
          toolInput: { file_path: join(working, 'report.md') },
        }),
        JSON.stringify({
          id: 'm2',
          type: 'tool',
          timestamp: 1001,
          toolName: 'Edit',
          toolInput: { file_path: join(working, 'guide.md') },
        }),
      ]
      writeFileSync(join(sessionDir, 'session.jsonl'), lines.join('\n') + '\n', 'utf8')

      const snapshot = await refreshCreations(root, createCreationsCache())
      expect(snapshot.creations.map((creation) => creation.title)).toEqual(['report.md'])
      expect(snapshot.creations[0]?.place).toBe('external')
      expect(snapshot.creations[0]?.exists).toBe(true)

      const withSources = await refreshCreations(root, createCreationsCache(), { includeSources: true })
      expect(withSources.creations.map((creation) => creation.title).sort()).toEqual([
        'guide.md',
        'report.md',
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
      rmSync(working, { recursive: true, force: true })
    }
  })

  it('finds documents and media on disk that no tool ever named, and says which session folder they were in', async () => {
    const root = mkdtempSync(join(tmpdir(), 'creations-disk-'))
    try {
      const sessionDir = join(root, 'sessions', 's9')
      mkdirSync(join(sessionDir, 'data'), { recursive: true })
      mkdirSync(join(sessionDir, 'downloads'), { recursive: true })
      mkdirSync(join(sessionDir, 'assets'), { recursive: true })
      mkdirSync(join(root, 'projects', 'p9', 'assets'), { recursive: true })
      // Made by a command line, so no tool call names it.
      writeFileSync(join(sessionDir, 'data', 'report.docx'), 'x', 'utf8')
      writeFileSync(join(root, 'projects', 'p9', 'book.xlsx'), 'x', 'utf8')
      // `data/` is the session's own output folder, so even a text file there is something it
      // made — the folder is the evidence and the extension is not.
      writeFileSync(join(sessionDir, 'data', 'scraped.md'), 'x', 'utf8')
      // Media a CLI wrote straight into the project or session output folder is found by folder.
      writeFileSync(join(root, 'projects', 'p9', 'assets', 'poster.png'), 'png', 'utf8')
      writeFileSync(join(root, 'projects', 'p9', 'clip.mp4'), 'mp4', 'utf8')
      writeFileSync(join(sessionDir, 'assets', 'voice.mp3'), 'mp3', 'utf8')
      // `downloads/` is the opposite: this page was brought in, and a capture is not a work.
      writeFileSync(join(sessionDir, 'downloads', 'page.html'), '<!doctype html>', 'utf8')
      writeFileSync(
        join(sessionDir, 'session.jsonl'),
        JSON.stringify({ id: 's9', name: '测试会话', workingDirectory: root }) + '\n',
        'utf8',
      )

      const snapshot = await refreshCreations(root, createCreationsCache())
      const titles = snapshot.creations.map((creation) => creation.title).sort()
      expect(titles).toEqual(['book.xlsx', 'clip.mp4', 'poster.png', 'report.docx', 'scraped.md', 'voice.mp3'])

      const docx = snapshot.creations.find((creation) => creation.title === 'report.docx')!
      expect(docx.last).toMatchObject({ tool: 'disk', sessionId: 's9', sessionName: '测试会话', messageId: '' })

      const xlsx = snapshot.creations.find((creation) => creation.title === 'book.xlsx')!
      expect(xlsx.place).toBe('project')
      expect(xlsx.projectSlug).toBe('p9')
      expect(xlsx.last.sessionId).toBe('')

      const poster = snapshot.creations.find((creation) => creation.title === 'poster.png')!
      expect(poster.format).toBe('image')
      expect(poster.place).toBe('project')

      const clip = snapshot.creations.find((creation) => creation.title === 'clip.mp4')!
      expect(clip.format).toBe('video')

      const voice = snapshot.creations.find((creation) => creation.title === 'voice.mp3')!
      expect(voice.format).toBe('audio')
      expect(voice.place).toBe('session')
      // Every listed file was discovered from disk; the capture in `downloads/` is not.
      expect(snapshot.stats.discovered).toBe(6)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('leaves a document the transcript named with its real provenance', async () => {
    const root = mkdtempSync(join(tmpdir(), 'creations-provenance-'))
    try {
      const sessionDir = join(root, 'sessions', 's1')
      mkdirSync(join(sessionDir, 'data'), { recursive: true })
      const file = join(sessionDir, 'data', 'created.docx')
      writeFileSync(file, 'x', 'utf8')
      writeFileSync(
        join(sessionDir, 'session.jsonl'),
        [
          JSON.stringify({ id: 's1', name: '写入者', workingDirectory: root }),
          JSON.stringify({
            id: 'm1',
            type: 'tool',
            timestamp: 1000,
            toolName: 'Write',
            toolInput: { file_path: file },
          }),
        ].join('\n') + '\n',
        'utf8',
      )

      const snapshot = await refreshCreations(root, createCreationsCache())
      const creation = snapshot.creations.find((item) => item.title === 'created.docx')!
      // The turn that wrote it beats "it is in that folder" — that is what the index is for.
      expect(creation.last).toMatchObject({ tool: 'Write', messageId: 'm1' })
      expect(snapshot.stats.discovered).toBe(0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('survives a workspace with no sessions', async () => {
    const root = mkdtempSync(join(tmpdir(), 'creations-empty-'))
    try {
      const snapshot = await refreshCreations(root, createCreationsCache())
      expect(snapshot.creations).toEqual([])
      expect(snapshot.stats.sessions).toBe(0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
