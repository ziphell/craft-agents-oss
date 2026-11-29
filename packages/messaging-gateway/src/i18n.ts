/**
 * The language a chat bubble speaks.
 *
 * The gateway runs in the app's main process, which already initialises i18next from the persisted
 * `uiLanguage` — so the bubbles a person reads in Telegram/WeChat are in the language they set in
 * the app, not in whatever language the strings were written in. `setupI18n()` here is a no-op in
 * that process (it is idempotent) and only matters in a host that never initialised i18n itself
 * (the headless server), where it gives the bundled English strings rather than keys.
 *
 * Every call carries its English text as `defaultValue`: a host without the resources still says
 * something a person can read, and a missing key can never turn a chat bubble into `messaging.…`.
 */
import { i18n, setupI18n } from '@craft-agent/shared/i18n'

setupI18n()

export function t(key: string, fallback: string, vars?: Record<string, unknown>): string {
  const value = i18n.t(key, { defaultValue: fallback, ...vars })
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback
}
