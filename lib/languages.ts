/** Single source of truth for language codes, display names, and SR locales. */
export interface LanguageOption {
  code: string;
  displayName: string;
  speechRecognitionLang: string;
  flag: string;
}

export const LANGUAGES: readonly LanguageOption[] = [
  { code: "en", displayName: "English", speechRecognitionLang: "en-US", flag: "🇬🇧" },
  { code: "es", displayName: "Spanish", speechRecognitionLang: "es-ES", flag: "🇪🇸" },
  { code: "fr", displayName: "French", speechRecognitionLang: "fr-FR", flag: "🇫🇷" },
  { code: "ko", displayName: "Korean", speechRecognitionLang: "ko-KR", flag: "🇰🇷" },
  { code: "zh", displayName: "Mandarin", speechRecognitionLang: "zh-CN", flag: "🇨🇳" },
  { code: "ru", displayName: "Russian", speechRecognitionLang: "ru-RU", flag: "🇷🇺" },
  { code: "ja", displayName: "Japanese", speechRecognitionLang: "ja-JP", flag: "🇯🇵" },
  { code: "pt", displayName: "Portuguese", speechRecognitionLang: "pt-BR", flag: "🇧🇷" },
  { code: "de", displayName: "German", speechRecognitionLang: "de-DE", flag: "🇩🇪" },
  { code: "it", displayName: "Italian", speechRecognitionLang: "it-IT", flag: "🇮🇹" },
  { code: "ar", displayName: "Arabic", speechRecognitionLang: "ar-SA", flag: "🇸🇦" },
  { code: "hi", displayName: "Hindi", speechRecognitionLang: "hi-IN", flag: "🇮🇳" },
] as const;

/** Ordered list for the record-page language picker. */
export const RECORD_LANGUAGES: readonly LanguageOption[] = LANGUAGES.filter((l) =>
  ["en", "es", "fr", "ko", "zh", "ru", "ja", "pt", "de", "it"].includes(l.code),
);

export function normalizeLangCode(code: string | undefined): string {
  const raw = (code ?? "en").trim().toLowerCase();
  if (raw === "zh-cn" || raw.startsWith("zh")) return "zh";
  const direct = LANGUAGES.find((l) => l.code === raw);
  if (direct) return direct.code;
  const prefix = LANGUAGES.find((l) => raw.startsWith(`${l.code}-`));
  return prefix?.code ?? "en";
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
