import type { Lesson } from "./types";

/** English (or learner-native) glosses saved with the lesson or on phrase entries. */
export function storedPhraseTranslations(lesson: Lesson): string[] | null {
  const count = lesson.phrases.length || lesson.script.length;
  if (!count) return null;

  if (lesson.translations?.length === count) {
    return lesson.translations;
  }

  const entries = lesson.phraseEntries;
  if (entries?.length === count) {
    const fromEntries = entries.map((e) => e.translation?.trim() ?? "");
    if (fromEntries.every(Boolean)) return fromEntries;
  }

  return null;
}

export function glossLangForPractice(
  lesson: Lesson,
  learnerSpeaks?: string,
): string {
  return lesson.glossLang ?? learnerSpeaks ?? "en";
}
