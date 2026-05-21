/** Single source of truth for language codes, display names, and SR locales. */
import type { ChineseVariant } from "./types";

export interface LanguageOption {
  code: string;
  displayName: string;
  speechRecognitionLang: string;
  /** When set, picking this language also selects simplified vs traditional. */
  chineseVariant?: ChineseVariant;
}

export const LANGUAGES: readonly LanguageOption[] = [
  { code: "en", displayName: "English", speechRecognitionLang: "en-US" },
  { code: "es", displayName: "Spanish", speechRecognitionLang: "es-ES" },
  { code: "fr", displayName: "French", speechRecognitionLang: "fr-FR" },
  { code: "de", displayName: "German", speechRecognitionLang: "de-DE" },
  { code: "it", displayName: "Italian", speechRecognitionLang: "it-IT" },
  { code: "pt", displayName: "Portuguese", speechRecognitionLang: "pt-BR" },
  {
    code: "zh-CN",
    displayName: "Mandarin (Simplified)",
    speechRecognitionLang: "zh-CN",
    chineseVariant: "simplified",
  },
  {
    code: "zh-TW",
    displayName: "Mandarin (Traditional)",
    speechRecognitionLang: "zh-TW",
    chineseVariant: "traditional",
  },
  /** Legacy code — maps to simplified; prefer zh-CN / zh-TW in pickers. */
  {
    code: "zh",
    displayName: "Mandarin",
    speechRecognitionLang: "zh-CN",
    chineseVariant: "simplified",
  },
  { code: "ko", displayName: "Korean", speechRecognitionLang: "ko-KR" },
  { code: "ja", displayName: "Japanese", speechRecognitionLang: "ja-JP" },
  { code: "hi", displayName: "Hindi", speechRecognitionLang: "hi-IN" },
  { code: "ar", displayName: "Arabic", speechRecognitionLang: "ar-SA" },
  { code: "ru", displayName: "Russian", speechRecognitionLang: "ru-RU" },
  { code: "tr", displayName: "Turkish", speechRecognitionLang: "tr-TR" },
  { code: "vi", displayName: "Vietnamese", speechRecognitionLang: "vi-VN" },
  { code: "id", displayName: "Indonesian", speechRecognitionLang: "id-ID" },
  { code: "nl", displayName: "Dutch", speechRecognitionLang: "nl-NL" },
  { code: "pl", displayName: "Polish", speechRecognitionLang: "pl-PL" },
  { code: "sv", displayName: "Swedish", speechRecognitionLang: "sv-SE" },
  { code: "el", displayName: "Greek", speechRecognitionLang: "el-GR" },
  { code: "he", displayName: "Hebrew", speechRecognitionLang: "he-IL" },
  { code: "th", displayName: "Thai", speechRecognitionLang: "th-TH" },
  { code: "uk", displayName: "Ukrainian", speechRecognitionLang: "uk-UA" },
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

const ABBREV: Record<string, string> = {
  en: "EN",
  es: "ES",
  fr: "FR",
  de: "DE",
  it: "IT",
  pt: "PT",
  "zh-CN": "ZH",
  "zh-TW": "ZH",
  zh: "ZH",
  ko: "KO",
  ja: "JA",
  hi: "HI",
  ar: "AR",
  ru: "RU",
  tr: "TR",
  vi: "VI",
  id: "ID",
  nl: "NL",
  pl: "PL",
  sv: "SV",
  el: "EL",
  he: "HE",
  th: "TH",
  uk: "UK",
};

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

/** Two-letter (or short) badge label for a language — no flag emojis. */
export function langAbbrev(code: string): string {
  const norm = normalizeLangCode(code);
  return ABBREV[norm] ?? norm.slice(0, 2).toUpperCase();
}

/** @deprecated Use langAbbrev — returns abbrev, not an emoji flag. */
export function langFlag(code: string): string {
  return langAbbrev(code);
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
