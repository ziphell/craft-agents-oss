/**
 * Canonical locale registry — single source of truth for all supported locales.
 *
 * To add a new locale:
 * 1. Add the code to ./locale-codes.ts
 * 2. Create the locale JSON file in ./locales/
 * 3. Import the messages and date-fns locale below
 * 4. Add one entry to LOCALE_REGISTRY
 *
 * Everything else (i18n resources, date locale lookup) is derived automatically.
 */

import type { Locale } from "date-fns";
import type { LanguageCode } from "./locale-codes";

// ─── Translation resources ───────────────────────────────────────────────────
import enMessages from "./locales/en.json";
import zhHansMessages from "./locales/zh-Hans.json";

// ─── date-fns locales ────────────────────────────────────────────────────────
import { enUS } from "date-fns/locale/en-US";
import { zhCN } from "date-fns/locale/zh-CN";

// ─── Registry ────────────────────────────────────────────────────────────────

interface LocaleEntry {
  nativeName: string;
  messages: Record<string, string>;
  dateLocale: Locale;
}

export const LOCALE_REGISTRY = {
  en: { nativeName: "English", messages: enMessages, dateLocale: enUS },
  "zh-Hans": {
    nativeName: "简体中文",
    messages: zhHansMessages,
    dateLocale: zhCN,
  },
} satisfies Record<LanguageCode, LocaleEntry>;

export type { LanguageCode };
