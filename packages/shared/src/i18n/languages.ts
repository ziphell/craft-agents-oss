import {
  SUPPORTED_LANGUAGE_CODES,
  LANGUAGE_NAMES,
  type LanguageCode,
} from "./locale-codes";

export type { LanguageCode } from "./locale-codes";
export { SUPPORTED_LANGUAGE_CODES };

export interface LanguageConfig {
  nativeName: string;
}

/** Language display metadata. */
export const LANGUAGES: Record<LanguageCode, LanguageConfig> =
  Object.fromEntries(
    SUPPORTED_LANGUAGE_CODES.map((code) => [code, { nativeName: LANGUAGE_NAMES[code] }]),
  ) as Record<LanguageCode, LanguageConfig>;
