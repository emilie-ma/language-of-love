/** Single source of truth for language codes, display names, and SR locales. */
import type { ChineseVariant } from "./types";

export interface LanguageOption {
  code: string;
  displayName: string;
  speechRecognitionLang: string;
  flag: string;
  /** When set, picking this language also selects simplified vs traditional. */
  chineseVariant?: ChineseVariant;
}

export const LANGUAGES: readonly LanguageOption[] = [
  { code: "en", displayName: "English", speechRecognitionLang: "en-US", flag: "🇬🇧" },
  { code: "es", displayName: "Spanish", speechRecognitionLang: "es-ES", flag: "🇪🇸" },
  { code: "fr", displayName: "French", speechRecognitionLang: "fr-FR", flag: "🇫🇷" },
  { code: "de", displayName: "German", speechRecognitionLang: "de-DE", flag: "🇩🇪" },
  { code: "it", displayName: "Italian", speechRecognitionLang: "it-IT", flag: "🇮🇹" },
  { code: "pt", displayName: "Portuguese", speechRecognitionLang: "pt-BR", flag: "🇧🇷" },
  {
    code: "zh-CN",
    displayName: "Mandarin (Simplified)",
    speechRecognitionLang: "zh-CN",
    flag: "🇨🇳",
    chineseVariant: "simplified",
  },
  {
    code: "zh-TW",
    displayName: "Mandarin (Traditional)",
    speechRecognitionLang: "zh-TW",
    flag: "🇹🇼",
    chineseVariant: "traditional",
  },
  /** Legacy code — maps to simplified; prefer zh-CN / zh-TW in pickers. */
  {
    code: "zh",
    displayName: "Mandarin",
    speechRecognitionLang: "zh-CN",
    flag: "🇨🇳",
    chineseVariant: "simplified",
  },
  { code: "ko", displayName: "Korean", speechRecognitionLang: "ko-KR", flag: "🇰🇷" },
  { code: "ja", displayName: "Japanese", speechRecognitionLang: "ja-JP", flag: "🇯🇵" },
  { code: "hi", displayName: "Hindi", speechRecognitionLang: "hi-IN", flag: "🇮🇳" },
  { code: "ar", displayName: "Arabic", speechRecognitionLang: "ar-SA", flag: "🇸🇦" },
  { code: "ru", displayName: "Russian", speechRecognitionLang: "ru-RU", flag: "🇷🇺" },
  { code: "tr", displayName: "Turkish", speechRecognitionLang: "tr-TR", flag: "🇹🇷" },
  { code: "vi", displayName: "Vietnamese", speechRecognitionLang: "vi-VN", flag: "🇻🇳" },
  { code: "id", displayName: "Indonesian", speechRecognitionLang: "id-ID", flag: "🇮🇩" },
  { code: "nl", displayName: "Dutch", speechRecognitionLang: "nl-NL", flag: "🇳🇱" },
  { code: "pl", displayName: "Polish", speechRecognitionLang: "pl-PL", flag: "🇵🇱" },
  { code: "sv", displayName: "Swedish", speechRecognitionLang: "sv-SE", flag: "🇸🇪" },
  { code: "el", displayName: "Greek", speechRecognitionLang: "el-GR", flag: "🇬🇷" },
  { code: "he", displayName: "Hebrew", speechRecognitionLang: "he-IL", flag: "🇮🇱" },
  { code: "th", displayName: "Thai", speechRecognitionLang: "th-TH", flag: "🇹🇭" },
  { code: "uk", displayName: "Ukrainian", speechRecognitionLang: "uk-UA", flag: "🇺🇦" },
] as const;

/** Picker list for onboarding + record — excludes legacy `zh`. */
export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = LANGUAGES.filter(
  (l) => l.code !== "zh",
);

/** @deprecated Use SUPPORTED_LANGUAGES */
export const RECORD_LANGUAGES = SUPPORTED_LANGUAGES;

export const SUPPORTED_LANGUAGE_CODES: readonly string[] = SUPPORTED_LANGUAGES.map(
  (l) => l.code,
);

export function normalizeLangCode(code: string | undefined): string {
  const raw = (code ?? "en").trim().toLowerCase().replace(/_/g, "-");
  if (raw === "zh-cn" || raw === "zh-hans") return "zh-CN";
  if (raw === "zh-tw" || raw === "zh-hant" || raw === "zh-hk" || raw === "zh-mo") {
    return "zh-TW";
  }
  if (raw === "zh") return "zh-CN";
  const direct = LANGUAGES.find((l) => l.code.toLowerCase() === raw);
  if (direct) return direct.code;
  const prefix = LANGUAGES.find((l) => raw.startsWith(`${l.code.toLowerCase()}-`));
  return prefix?.code ?? "en";
}

/** Simplified vs traditional inferred from a language code (record / lesson). */
export function chineseVariantFromLang(
  code: string | undefined,
): ChineseVariant | undefined {
  const norm = normalizeLangCode(code);
  const opt = LANGUAGES.find((l) => l.code === norm);
  return opt?.chineseVariant;
}

export function langName(code: string): string {
  const norm = normalizeLangCode(code);
  return LANGUAGES.find((l) => l.code === norm)?.displayName ?? code;
}

export function langFlag(code: string): string {
  const norm = normalizeLangCode(code);
  return LANGUAGES.find((l) => l.code === norm)?.flag ?? "🌍";
}

export function getSpeechRecognitionLang(code: string): string {
  const norm = normalizeLangCode(code);
  return (
    LANGUAGES.find((l) => l.code === norm)?.speechRecognitionLang ?? "en-US"
  );
}

/** Whether this record-picker row matches the current spoken language + variant. */
export function isRecordLangSelected(
  lang: LanguageOption,
  spoken: string,
  storedVariant: ChineseVariant,
): boolean {
  const norm = normalizeLangCode(spoken);
  if (lang.chineseVariant) {
    const variant = chineseVariantFromLang(spoken) ?? storedVariant;
    return norm === lang.code && lang.chineseVariant === variant;
  }
  return norm === lang.code;
}
