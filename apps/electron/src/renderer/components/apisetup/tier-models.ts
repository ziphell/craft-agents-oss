export interface PiModelInfo {
  id: string
  name: string
  costInput: number
  costOutput: number
  contextWindow: number
  reasoning: boolean
}

/** Pick smart defaults for 3 tiers from a cost-sorted model list (expensive-first). */
export function pickTierDefaults(models: PiModelInfo[]): { best: string; default_: string; cheap: string } {
  if (models.length === 0) return { best: '', default_: '', cheap: '' }
  if (models.length === 1) return { best: models[0].id, default_: models[0].id, cheap: models[0].id }
  const best = models[0].id
  const cheap = models[models.length - 1].id
  // ~40% from the top gives a mid-expensive model (list is top-10 + bottom-10)
  const defaultIdx = Math.min(Math.floor(models.length * 0.4), models.length - 2)
  const default_ = models[defaultIdx].id
  return { best, default_, cheap }
}

/**
 * How many tier dropdowns a catalog can fill.
 *
 * Best/Balanced/Fast only make sense with three or more models. Two models get
 * primary + fast; one model gets a single slot. Forcing the middle "Balanced"
 * slot onto a two-model catalog (DeepSeek) repeats ids for no benefit.
 */
export function tierSlotCount(modelCount: number): 1 | 2 | 3 {
  if (modelCount >= 3) return 3
  if (modelCount === 2) return 2
  return 1
}

/**
 * Resolve the three tier selections shown when editing a connection.
 *
 * The saved list is positional — `[best, balanced, fast]` — but duplicate picks
 * collapse on save (storage keeps one entry per model id). A provider with only
 * two models (e.g. DeepSeek: V4 Pro + V4.1 Flash) therefore always saves a
 * shorter list, and refilling a missing slot from {@link pickTierDefaults} would
 * surface a model the user never picked (DeepSeek's balanced default is V4 Pro).
 * Fill the gaps from what the user did save instead, plus `explicitFastModel`
 * which is stored on its own and survives the collapse.
 */
export function resolveTierModels(
  models: PiModelInfo[],
  savedModels?: string[],
  explicitFastModel?: string,
): { best: string; default_: string; cheap: string } {
  const defaults = pickTierDefaults(models)
  const saved = (savedModels ?? []).filter(Boolean)
  if (saved.length === 0 && !explicitFastModel) return defaults

  const valid = new Set(models.map(m => m.id))
  const pick = (id?: string): string | undefined => (id && valid.has(id) ? id : undefined)

  const best = pick(saved[0]) ?? defaults.best
  // A single saved entry means every tier was that model (the rest collapsed).
  const default_ = pick(saved[1]) ?? (saved.length === 1 ? best : undefined) ?? defaults.default_
  const cheap = pick(explicitFastModel)
    ?? pick(saved[2])
    ?? pick(saved[saved.length - 1])
    ?? defaults.cheap

  return { best, default_, cheap }
}
