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
  { code: "ko", displayName: "Korean", speechRecognitionLang: "ko-KR", flag: "🇰🇷" },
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
  { code: "ru", displayName: "Russian", speechRecognitionLang: "ru-RU", flag: "🇷🇺" },
  { code: "ja", displayName: "Japanese", speechRecognitionLang: "ja-JP", flag: "🇯🇵" },
  { code: "pt", displayName: "Portuguese", speechRecognitionLang: "pt-BR", flag: "🇧🇷" },
  { code: "de", displayName: "German", speechRecognitionLang: "de-DE", flag: "🇩🇪" },
  { code: "it", displayName: "Italian", speechRecognitionLang: "it-IT", flag: "🇮🇹" },
  { code: "ar", displayName: "Arabic", speechRecognitionLang: "ar-SA", flag: "🇸🇦" },
  { code: "hi", displayName: "Hindi", speechRecognitionLang: "hi-IN", flag: "🇮🇳" },
] as const;

/** Ordered list for the record-page language picker (Google Translate style). */
export const RECORD_LANGUAGES: readonly LanguageOption[] = LANGUAGES.filter((l) =>
  ["en", "es", "fr", "ko", "zh-CN", "zh-TW", "ru", "ja", "pt", "de", "it"].includes(
    l.code,
  ),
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
