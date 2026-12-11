/**
 * Language codes and display names, kept apart from `registry.ts`.
 *
 * The registry carries every locale's message catalog and date-fns locale. Config validation
 * only needs the codes, and importing the registry from there pulls both catalogs into anything
 * that validates config — the Pi subprocess, for one. `locale-registry.test.ts` asserts these
 * two lists cannot drift.
 */
export const SUPPORTED_LANGUAGE_CODES = ['en', 'zh-Hans'] as const;

export type LanguageCode = (typeof SUPPORTED_LANGUAGE_CODES)[number];

/** Display names for the language picker. */
export const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  'zh-Hans': '简体中文',
};
