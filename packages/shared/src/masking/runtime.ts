/**
 * The one object an agent talks to when masking is on.
 *
 * It owns the three things that must not be re-decided at each call site:
 *
 * - **The map.** Loaded once per session directory, adopted after every call, saved
 *   immediately — an id that exists only in memory is an id the next launch cannot restore.
 * - **The settings.** Terms, patterns and the model layer come from here, so a workspace
 *   change applies to the next call without the agent reading config again.
 * - **The refusals.** `mask()` returns the fail-closed result from `payload.ts`; the caller
 *   must handle `ok: false`. There is no method here that hands back unmasked text.
 *
 * A runtime only exists when masking is enabled: `open()` refuses otherwise, so "we have a
 * runtime" *is* "the switch is on", and call sites do not have to remember both facts.
 */
import type { Detector } from './detect.ts';
import { neutralizeMessages, type NeutralizeResult } from './neutralize.ts';
import { maskPayload, unwrapMasked, type MaskedRequest, type MaskPayloadResult } from './payload.ts';
import { maskForRequest, type MaskPipelineResult } from './pipeline.ts';
import { MaskStore, type MaskCodec } from './store.ts';
import type { MaskingSettings } from './settings.ts';
import type { MaskMap } from './types.ts';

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
    return new MaskingRuntime(store, options.settings, options.ner);
  }

  get map(): MaskMap {
    return this.store.map;
  }

  /** Terms, patterns and the model layer — everything except the map, which is live. */
  private layers(): { terms?: string[]; patterns?: MaskingSettings['patterns']; ner?: Detector } {
    return {
      ...(this.settings.terms.length > 0 ? { terms: [...this.settings.terms] } : {}),
      ...(this.settings.patterns.length > 0 ? { patterns: this.settings.patterns } : {}),
      ...(this.ner ? { ner: this.ner } : {}),
    };
  }

  /** Adopt whatever the pipeline learned and write it down before anything is sent. */
  private async commit(map: MaskMap): Promise<void> {
    this.store.set(map);
    await this.store.save();
  }

  /** One string (a system prompt, a tool result) with the full stack. */
  async maskText(text: string): Promise<MaskPipelineResult> {
    const result = await maskForRequest(text, { ...this.layers(), map: this.store.map });
    await this.commit(result.map);
    return result;
  }

  /** A whole request body, field by field, in two tiers. */
  async mask<T>(payload: T): Promise<MaskPayloadResult<T>> {
    const result = await maskPayload(payload, {
      ...this.layers(),
      map: this.store.map,
      descriptions: this.settings.maskToolDescriptions ? 'prose' : 'known',
    });
    if (result.ok) await this.commit(result.masked.map);
    return result;
  }

  /**
   * Bring an older transcript under masking with **known values only** — no detection, so a
   * command or a path is not rewritten into something that no longer runs.
   */
  upgradeHistory<T>(messages: T): NeutralizeResult<T> {
    return neutralizeMessages(messages, this.store.map);
  }

  /** The egress gate. `required` is this switch; passing the runtime implies `true`. */
  unwrap<T>(request: MaskedRequest<T> | unknown): T {
    return unwrapMasked<T>(request as MaskedRequest<T>, { required: true });
  }
}
