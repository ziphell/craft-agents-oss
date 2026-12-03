/**
 * Stage the on-device PII model for packaging.
 *
 * Unlike the OCR models this one is **not downloaded**: it is produced by the work in
 * `research/pii-masking`, and it is committed there with its own `MODEL.json`. So this
 * script copies rather than fetches — but it still verifies, because "copy" is exactly
 * where a truncated file becomes a model that answers nothing.
 *
 *   bun run scripts/stage-pii-model.ts            # stage if the stamp matches nothing
 *   bun run scripts/stage-pii-model.ts --force    # restage regardless
 *
 * Two rules, matching `fetch-ocr-models.ts`:
 *
 * - **Every byte is pinned.** `MODEL.json` carries `bytes` and `sha256` for the ONNX file;
 *   a copy that disagrees is refused here rather than surfacing as a detector that finds
 *   nothing at run time.
 * - **The output is a build artifact, not source.** It lands in `resources/pii-models/`,
 *   is gitignored, and carries a `manifest.json` so a second run can tell "already staged"
 *   from "staged by an older version of the model".
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = join(import.meta.dir, '..', 'research', 'pii-masking', 'models', 'electra-kd')
const OUT = join(import.meta.dir, '..', 'apps', 'electron', 'resources', 'pii-models', 'electra-kd')
const STAMP = join(OUT, 'manifest.json')

interface ModelCard {
  files: {
    model: { path: string; bytes: number; sha256: string }
    tokenizer: string[]
  }
}

const sha256 = (path: string): string =>
  createHash('sha256').update(readFileSync(path)).digest('hex')

function main(): void {
  const force = process.argv.includes('--force')
  const cardPath = join(SRC, 'MODEL.json')
  if (!existsSync(cardPath)) {
    throw new Error(`model card missing: ${cardPath}`)
  }
  const card = JSON.parse(readFileSync(cardPath, 'utf8')) as ModelCard
  const modelPath = join(SRC, card.files.model.path)
  if (!existsSync(modelPath)) {
    throw new Error(`model missing: ${modelPath}`)
  }

  const bytes = statSync(modelPath).size
  if (bytes !== card.files.model.bytes) {
    throw new Error(`model size mismatch: expected ${card.files.model.bytes}, got ${bytes}`)
  }
  const digest = sha256(modelPath)
  if (digest !== card.files.model.sha256) {
    throw new Error(`model hash mismatch: expected ${card.files.model.sha256}, got ${digest}`)
  }
  for (const name of card.files.tokenizer) {
    if (!existsSync(join(SRC, name))) throw new Error(`tokenizer file missing: ${name}`)
  }

  const manifest = {
    model: { file: card.files.model.path, bytes, sha256: digest },
    tokenizer: card.files.tokenizer,
    stagedAt: new Date().toISOString(),
  }

  if (!force && existsSync(STAMP)) {
    const previous = JSON.parse(readFileSync(STAMP, 'utf8')) as typeof manifest
    if (previous.model?.sha256 === digest) {
      const intact = [manifest.model.file, ...manifest.tokenizer].every((f) =>
        existsSync(join(OUT, f)),
      )
      if (intact) {
        console.log('✓ resources/pii-models/electra-kd is already staged (pass --force to redo)')
        return
      }
    }
  }

  mkdirSync(OUT, { recursive: true })
  for (const name of [card.files.model.path, ...card.files.tokenizer]) {
    copyFileSync(join(SRC, name), join(OUT, name))
  }
  writeFileSync(STAMP, `${JSON.stringify(manifest, null, 2)}\n`)

  const mb = (bytes / 1048576).toFixed(1)
  console.log(`Staged electra-kd (${mb} MB) → resources/pii-models/electra-kd`)
  console.log(`  sha256 ${digest.slice(0, 16)}…  tokenizer ${card.files.tokenizer.join(', ')}`)
}

main()
