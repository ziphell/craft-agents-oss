/**
 * Export a work — the file a person hands on.
 *
 * Three engines, chosen by what the source is, and none of them new:
 *
 * | source | target | how |
 * | --- | --- | --- |
 * | md / html | docx | the office engine's own `convert` (html2docx) |
 * | md | pdf | md → html by the same engine, then the app prints the page |
 * | docx | md | the Word editor's headless serializer (a window, no app instance) |
 * | docx / xlsx / pptx / pdf | pdf | the editor's own print stylesheet |
 *
 * Two decisions worth stating:
 *
 * - **PDF is printed here, not by the command line.** The CLI's `--to pdf` needs a *packaged* app to
 *   point at (`GENOFFICE_APP_BIN`); printing in this process works in a development run too, which is
 *   where most of this is tested.
 * - **md is converted through html, not through a second markdown parser.** The engine already owns
 *   that conversion, and a second one here would be a second dialect — the same rule the poster
 *   pipeline follows.
 *
 * A failure is an answer, not an exception: the caller shows the sentence.
 */

import { BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { extensionOf, type CreationExportTarget } from '@craft-agent/shared/office/creation-export'
import { executeOfficeToolCommand } from '@craft-agent/shared/agent/office-commands'
import { exportThroughEditor, writeOfficePdf, type OfficeExportApp } from './office-export'

export interface CreationExportInput {
  workspaceRootPath: string
  /** Absolute path of the work. */
  path: string
  target: CreationExportTarget
  /** Absolute destination, chosen by the person. */
  outPath: string
}

/** The office editor that opens a document, or null for a format no editor has. */
function officeAppFor(extension: string): OfficeExportApp | null {
  if (extension === 'docx' || extension === 'doc' || extension === 'odt') return 'docs'
  if (extension === 'xlsx' || extension === 'xls' || extension === 'xlsm' || extension === 'ods') return 'sheets'
  if (extension === 'pptx' || extension === 'ppt' || extension === 'odp') return 'slides'
  if (extension === 'pdf') return 'pdf'
  return null
}

/**
 * A page printed to PDF by a window nobody sees.
 *
 * `printBackground` is on because a report without its fills is a different document. The page is
 * loaded from its own file, so relative assets resolve exactly as they do when it is opened.
 */
async function printToPdf(sourcePath: string, outPath: string): Promise<void> {
  const win = new BrowserWindow({
    show: false,
    paintWhenInitiallyHidden: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  try {
    await win.loadURL(pathToFileURL(sourcePath).href)
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      preferCSSPageSize: true,
    })
    await writeFile(outPath, pdf)
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

/** A scratch path in `dir` that keeps `extension`, so the engine picks the right writer. */
function scratchIn(dir: string, extension: string): string {
  return join(dir, `.craft-export-${randomUUID()}.${extension}`)
}

/** Run the office engine's own conversion to `outPath`, failing with its own words. */
async function runConvert(
  input: CreationExportInput,
  to: 'docx' | 'html',
  outPath: string,
): Promise<void> {
  // An array command is read token by token, not as a shell line: paths go in bare. Wrapping
  // them in quotes would make the quotes part of the path and every conversion would fail.
  const outcome = await executeOfficeToolCommand({
    command: ['convert', input.path, '--to', to, '--out', outPath, '--force'],
    workspaceRootPath: input.workspaceRootPath,
  })
  if (!existsSync(outPath)) {
    throw new Error(`The document engine did not write the ${to} file.\n${outcome.output}`)
  }
}

/**
 * Convert into a fresh scratch file beside the destination, then move it into place.
 *
 * The scratch file is what makes a failed conversion honest: converting straight onto `outPath`
 * would leave an older export from a previous run sitting there, and the existence check would
 * report success for a file the engine never wrote.
 */
async function convertThroughEngine(
  input: CreationExportInput,
  to: 'docx' | 'html',
  outPath: string,
): Promise<void> {
  const scratch = scratchIn(dirname(outPath), to)
  try {
    await runConvert(input, to, scratch)
    await rename(scratch, outPath)
  } finally {
    await rm(scratch, { force: true }).catch(() => undefined)
  }
}

/** Export through the document's own editor, writing to a scratch file before replacing the target. */
async function exportWithEditor(
  input: CreationExportInput,
  app: OfficeExportApp,
  format: 'pdf' | 'md',
  outPath: string,
): Promise<void> {
  const bytes = new Uint8Array(await readFile(input.path))
  const scratch = scratchIn(dirname(outPath), format)
  try {
    if (format === 'pdf') {
      await writeOfficePdf({ app, path: input.path, bytes }, scratch)
    } else {
      await exportThroughEditor({ app, path: input.path, bytes, format, outPath: scratch })
    }
    await rename(scratch, outPath)
  } finally {
    await rm(scratch, { force: true }).catch(() => undefined)
  }
}

/**
 * Export one work, and answer the path written.
 *
 * The caller has already chosen the destination, so this never asks a question — it either writes
 * that file or says why it could not.
 */
export async function exportCreation(input: CreationExportInput): Promise<string> {
  const source = extensionOf(input.path)
  const officeApp = officeAppFor(source)

  if (input.target === 'pdf') {
    if (officeApp) {
      await exportWithEditor(input, officeApp, 'pdf', input.outPath)
      return input.outPath
    }
    if (source === 'html' || source === 'htm') {
      await printToPdf(input.path, input.outPath)
      return input.outPath
    }
    if (source === 'md' || source === 'markdown' || source === 'mdx') {
      // The engine writes the page; this process prints it. The page sits beside its source so
      // relative pictures and stylesheets resolve while printing, and is removed afterwards.
      const page = scratchIn(dirname(input.path), 'html')
      try {
        await runConvert(input, 'html', page)
        await printToPdf(page, input.outPath)
      } finally {
        await rm(page, { force: true }).catch(() => undefined)
      }
      return input.outPath
    }
    throw new Error(`This host cannot print ${source || 'that format'} to PDF.`)
  }

  if (input.target === 'docx') {
    if (source === 'md' || source === 'markdown' || source === 'mdx' || source === 'html' || source === 'htm') {
      await convertThroughEngine(input, 'docx', input.outPath)
      return input.outPath
    }
    throw new Error(`Only a markdown or HTML document becomes a Word file.`)
  }

  // Remaining target: md, which only a Word document produces.
  if (officeApp === 'docs') {
    await exportWithEditor(input, 'docs', 'md', input.outPath)
    return input.outPath
  }
  throw new Error(`Only a Word document becomes markdown.`)
}
