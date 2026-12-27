import { normalizeLangCode } from "./languages";
import type { Lesson } from "./types";

/**
 * Couples share English as their common language for definitions / whole-phrase
 * meanings on practice — not each person's teaching language (e.g. Russian).
 */
export const SHARED_GLOSS_LANG = "en";

/** True when text looks like the shared English gloss language (not Russian/CJK/etc.). */
export function isLikelyEnglishGloss(text: string | null | undefined): boolean {
  const t = (text ?? "").trim();
  if (!t) return false;
  const letters = [...t].filter((ch) => /\p{L}/u.test(ch));
  if (!letters.length) return false;
  const cyrillic = letters.filter((ch) => /[\u0400-\u04FF]/u.test(ch)).length;
  if (cyrillic / letters.length > 0.15) return false;
  const cjk = letters.filter((ch) => /\p{Script=Han}/u.test(ch)).length;
  if (cjk / letters.length > 0.15) return false;
  return true;
}

export function glossLangForPractice(
  _lesson?: Lesson,
  _learnerSpeaks?: string,
): string {
  return SHARED_GLOSS_LANG;
}

/** True when this lesson's stored glosses were saved for the shared English UI. */
export function lessonGlossesAreEnglish(lesson: Lesson): boolean {
  const gloss = lesson.glossLang?.trim();
  if (!gloss) return true; // legacy lessons — assume English word dict / hints
  return normalizeLangCode(gloss) === SHARED_GLOSS_LANG;
}

/** English (shared) glosses saved with the lesson or on phrase entries. */
export function storedPhraseTranslations(lesson: Lesson): string[] | null {
  if (!lessonGlossesAreEnglish(lesson)) return null;

  const count = lesson.phrases.length || lesson.script.length;
  if (!count) return null;

  if (lesson.translations?.length === count) {
    const ts = lesson.translations;
    if (ts.every(isLikelyEnglishGloss)) return ts;
    return null;
  }

  const entries = lesson.phraseEntries;
  if (entries?.length === count) {
    const fromEntries = entries.map((e) => e.translation?.trim() ?? "");
    if (fromEntries.every(Boolean) && fromEntries.every(isLikelyEnglishGloss)) {
      return fromEntries;
    }
  }

  return null;
}
