/**
 * The one object an agent talks to when masking is on.
 *
 * It owns the three things that must not be re-decided at each call site:
 *
 * - **The map.** Loaded once per session directory, adopted after every call, saved
 *   immediately — an id that exists only in memory is an id the next launch cannot restore.
 * - **The settings.** Terms and the model layer come from here, so a workspace change
 *   applies to the next call without the agent reading config again.
 * - **The refusals.** `mask()` returns the fail-closed result from `payload.ts`; the caller
 *   must handle `ok: false`. There is no method here that hands back unmasked text.
 *
 * A runtime only exists when masking is enabled: `open()` refuses otherwise, so "we have a
 * runtime" *is* "the switch is on", and call sites do not have to remember both facts.
 */
import type { Detector } from './detect.ts';
import { neutralizeMessages, type NeutralizeResult } from './neutralize.ts';
import type { NeutralizeReport } from './replace.ts';
import { maskPayload, unwrapMasked, type MaskedRequest, type MaskPayloadResult } from './payload.ts';
import { maskForRequest, type MaskPipelineResult } from './pipeline.ts';
import { MaskStore, type MaskCodec } from './store.ts';
import { restoreValues, type RestoreResult } from './restore.ts';
import type { MaskingSettings } from './settings.ts';
import type { MaskMap } from './types.ts';
import { throwIfAborted } from './abort.ts';

/** Options for one runtime call; `signal` cancels long masking between chunks. */
export interface MaskingCallOptions {
  signal?: AbortSignal;
}

export interface MaskingRuntimeOptions {
  /** The session directory that holds `masking.map` — `sessions/<id>`. */
  dir: string;
  settings: MaskingSettings;
  codec: MaskCodec;
  /** Name/org/address model. Optional: without it, masking is regex + terms only. */
  ner?: Detector;
}

export class MaskingRuntime {
  private constructor(
    private readonly store: MaskStore,
    readonly settings: MaskingSettings,
    private readonly ner: Detector | undefined,
    /** `sessions/<id>`: derived artefacts (mask layers) live beside the map. */
    readonly sessionDir: string,
  ) {}

  /**
   * Open the runtime for a session.
   *
   * Throws when masking is off — that is the intended way to ask "should I mask": a caller
   * with no runtime sends with `{ required: false }` and nothing is masked.
   */
  static async open(options: MaskingRuntimeOptions): Promise<MaskingRuntime> {
    if (!options.settings.enabled) {
      throw new Error('masking is disabled for this session; do not open a runtime');
    }
    const store = await MaskStore.open(options.dir, options.codec);
    return new MaskingRuntime(store, options.settings, options.ner, options.dir);
  }

  get map(): MaskMap {
    return this.store.map;
  }

  /** Terms, type switches and the model layer — everything except the map, which is live. */
  private layers(): { terms?: string[]; types: MaskingSettings['types']; ner?: Detector } {
    return {
      ...(this.settings.terms.length > 0 ? { terms: [...this.settings.terms] } : {}),
      types: this.settings.types,
      ...(this.ner ? { ner: this.ner } : {}),
    };
  }

  /** Adopt whatever the pipeline learned and write it down before anything is sent. */
  private async commit(map: MaskMap): Promise<void> {
    this.store.set(map);
    await this.store.save();
  }

  /** One string (a system prompt, a tool result) with the full stack. */
  async maskText(text: string, options?: MaskingCallOptions): Promise<MaskPipelineResult> {
    throwIfAborted(options?.signal);
    const result = await maskForRequest(text, {
      ...this.layers(),
      map: this.store.map,
      ...(options?.signal ? { signal: options.signal } : {}),
    });
    throwIfAborted(options?.signal);
    await this.commit(result.map);
    return result;
  }

  /**
   * Mask several strings and commit the map once.
   *
   * A picture arrives as many OCR lines; saving after each one would be one disk write per
   * line for a single image. The results keep their order so the caller can zip them back
   * to the boxes they came from.
   */
  async maskLines(texts: readonly string[], options?: MaskingCallOptions): Promise<MaskPipelineResult[]> {
    const results: MaskPipelineResult[] = [];
    let map = this.store.map;
    for (const text of texts) {
      throwIfAborted(options?.signal);
      const result = await maskForRequest(text, {
        ...this.layers(),
        map,
        ...(options?.signal ? { signal: options.signal } : {}),
      });
      map = result.map;
      results.push(result);
    }
    throwIfAborted(options?.signal);
    if (results.length > 0) await this.commit(map);
    return results;
  }

  /**
   * A whole request body, field by field, in two tiers.
   *
   * `onFailure: 'redact'` is for background work (a summary, a title): the field becomes
   * `⟦MASK-REFUSED⟧` and the turn continues instead of being refused. Egress that a person
   * is waiting for keeps the default `refuse`.
   */
  async mask<T>(
    payload: T,
    options: { onFailure?: 'refuse' | 'redact'; unknownKeys?: 'known' | 'full'; signal?: AbortSignal } = {},
  ): Promise<MaskPayloadResult<T>> {
    throwIfAborted(options.signal);
    const result = await maskPayload(payload, {
      ...this.layers(),
      map: this.store.map,
      // Tool descriptions are static text — ours, or a provider's documentation — and carry no
      // user content. They are skipped outright: detection would rewrite example paths, and
      // known-value replacement could mangle a description over a coincidental word. `name`
      // and schema are never touched either, which keeps the tool callable.
      descriptions: 'skip',
      ...(options.unknownKeys ? { unknownKeys: options.unknownKeys } : {}),
      ...(options.onFailure ? { onFailure: options.onFailure } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    throwIfAborted(options.signal);
    if (result.ok) await this.commit(result.masked.map);
    return result;
  }

  /** Put a tool call's placeholders back, for execution only. */
  restore<T>(value: T): RestoreResult<T> {
    return restoreValues(value, this.store.map);
  }

  /**
   * Bring an older transcript under masking with **known values only** — no detection, so a
   * command or a path is not rewritten into something that no longer runs.
   */
  upgradeHistory<T>(messages: T): NeutralizeResult<T> {
    return neutralizeMessages(messages, this.store.map);
  }

  /**
   * Bring a stored transcript under masking: detect in what a person or a file wrote,
   * known values everywhere else.
   *
   * Detection is what makes the first enable work: the map is empty at that moment, so a
   * known-value pass alone would rewrite nothing. It runs only on user messages and tool
   * results — the content a person typed or a file supplied. Assistant prose and
   * `tool_use.input` are never detected: a command or a path would be rewritten into
   * something that no longer runs, so they only get the values already in the map.
   */
  async upgradeHistoryForMasking<T extends { role?: string; content?: string; toolResult?: string }>(
    messages: readonly T[],
    options?: MaskingCallOptions,
  ): Promise<{ messages: T[]; detected: number; residual: number; report: NeutralizeReport }> {
    throwIfAborted(options?.signal);
    const next = messages.map((message) => ({ ...message })) as T[]
    const targets: Array<{ index: number; field: 'content' | 'toolResult' }> = []
    next.forEach((message, index) => {
      if (message.role === 'user' && typeof message.content === 'string' && message.content) {
        targets.push({ index, field: 'content' })
      } else if (message.role === 'tool' && typeof message.toolResult === 'string' && message.toolResult) {
        targets.push({ index, field: 'toolResult' })
      }
    })

    let residual = 0
    if (targets.length > 0) {
      const outcomes = await this.maskLines(
        targets.map((target) => next[target.index]![target.field] as string),
        options,
      )
      targets.forEach((target, index) => {
        const outcome = outcomes[index]
        if (!outcome) return
        residual += outcome.residual.length
        ;(next[target.index] as Record<string, unknown>)[target.field] = String(outcome.masked)
      })
    }

    const { messages: rewritten, report } = this.upgradeHistory(next)
    return { messages: rewritten, detected: targets.length, residual, report }
  }

  /** The egress gate. `required` is this switch; passing the runtime implies `true`. */
  unwrap<T>(request: MaskedRequest<T> | unknown): T {
    return unwrapMasked<T>(request as MaskedRequest<T>, { required: true });
  }
}
