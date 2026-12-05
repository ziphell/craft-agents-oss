/**
 * Reading a picture through the tools the app already ships.
 *
 * OCR and layout run in `img-tool`, not in this process: both load ONNX models and are CPU-bound,
 * and a conversation must keep running while one picture is being read. The agent-facing answer is
 * plain data (`lines` / `boxes`), so the policy above and the masking-media orchestration can be
 * tested without a model or a child process.
 */
import { runCliTool } from '../utils/cli-tool.ts';
import type { LayoutBox, OcrLine } from '../masking/image-policy.ts';

export interface OcrAnswer {
  width: number;
  height: number;
  lines: OcrLine[];
  /**
   * The turn the reader applied to the page before reading it.
   *
   * Absent means the page was already upright. Everything in this answer — dimensions and every
   * box — describes the turned picture, so a caller that draws on the original bytes has to turn
   * them the same way first.
   */
  pageOrientation?: { applied: '0' | '90' | '180' | '270'; score: number };
}

export interface LayoutAnswer {
  width: number;
  height: number;
  boxes: LayoutBox[];
}

export interface MediaAnalysis {
  ocr(file: string): Promise<OcrAnswer>;
  layout(file: string): Promise<LayoutAnswer>;
}

const OCR_TIMEOUT_MS = 60_000;
const LAYOUT_TIMEOUT_MS = 120_000;

/** The CLI answers JSON; anything else is a broken build, not an empty picture. */
function parseJson(stdout: string, tool: string): Record<string, unknown> {
  try {
    const value = JSON.parse(stdout) as unknown;
    if (!value || typeof value !== 'object') throw new Error('not an object');
    return value as Record<string, unknown>;
  } catch {
    throw new Error(`${tool} answered something that is not JSON: ${stdout.slice(0, 200)}`);
  }
}

function isBox(value: unknown): value is { x: number; y: number; width: number; height: number } {
  if (!value || typeof value !== 'object') return false;
  const box = value as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every((key) => typeof box[key] === 'number');
}

function num(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function fail(tool: string, run: { message?: string; stderr: string; stdout: string }): never {
  const detail = run.message ?? (run.stderr.trim() || run.stdout.trim());
  throw new Error(`${tool} failed: ${detail.slice(0, 300)}`);
}

/** The production adapter: `img-tool text` and `img-tool layout` over a stored picture. */
export function cliMediaAnalysis(): MediaAnalysis {
  return {
    async ocr(file) {
      // `--precise`: this answer decides where the ink gets covered, so a line that disagrees with
      // its neighbours about which way up it is has to be read correctly, not plausibly.
      const run = await runCliTool('img-tool', ['text', file, '--max-side', '1600', '--precise'], {
        timeoutMs: OCR_TIMEOUT_MS,
      });
      if (!run.ok) fail('img-tool text', run);
      const answer = parseJson(run.stdout, 'img-tool text');
      const width = num(answer.width);
      const height = num(answer.height);
      if (width === undefined || height === undefined) fail('img-tool text', run);
      const lines: OcrLine[] = [];
      for (const raw of Array.isArray(answer.lines) ? answer.lines : []) {
        if (!raw || typeof raw !== 'object') continue;
        const line = raw as Record<string, unknown>;
        if (typeof line.text !== 'string' || !isBox(line.box)) continue;
        const confidence = num(line.confidence);
        lines.push({ text: line.text, confidence: confidence ?? 0, box: line.box });
      }
      const turn = answer.pageOrientation as Record<string, unknown> | undefined;
      const applied = turn && typeof turn === 'object' ? turn.applied : undefined;
      const score = turn && typeof turn === 'object' ? num(turn.score) : undefined;
      const pageOrientation: OcrAnswer['pageOrientation'] =
        applied === '90' || applied === '180' || applied === '270'
          ? { applied, score: score ?? 0 }
          : undefined;
      return { width, height, lines, ...(pageOrientation ? { pageOrientation } : {}) };
    },

    async layout(file) {
      const run = await runCliTool('img-tool', ['layout', file], {
        timeoutMs: LAYOUT_TIMEOUT_MS,
      });
      if (!run.ok) fail('img-tool layout', run);
      const answer = parseJson(run.stdout, 'img-tool layout');
      const width = num(answer.width);
      const height = num(answer.height);
      if (width === undefined || height === undefined) fail('img-tool layout', run);
      const boxes: LayoutBox[] = [];
      for (const raw of Array.isArray(answer.boxes) ? answer.boxes : []) {
        if (!raw || typeof raw !== 'object') continue;
        const box = raw as Record<string, unknown>;
        if (typeof box.label !== 'string' || !isBox(box.box)) continue;
        const score = num(box.score);
        boxes.push({ label: box.label, ...(score !== undefined ? { score } : {}), box: box.box });
      }
      return { width, height, boxes };
    },
  };
}
