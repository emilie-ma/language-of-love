import { describe, expect, it } from "vitest";
import {
  glossLangForPractice,
  isLikelyEnglishGloss,
  lessonGlossesAreEnglish,
  SHARED_GLOSS_LANG,
  storedPhraseTranslations,
} from "./lesson-translations";
import type { Lesson } from "./types";

describe("storedPhraseTranslations", () => {
  const base: Lesson = {
    id: "l1",
    coupleId: "c1",
    topic: "test",
    topicLabel: "Test",
    script: [],
    phrases: ["你好", "谢谢"],
    phraseEntries: [
      { text: "你好", translation: "Hello" },
      { text: "谢谢", translation: "Thank you" },
    ],
    createdBy: "Alex",
    createdAt: new Date().toISOString(),
    kind: "video",
    glossLang: "en",
  };

  it("reads from phrase entry translations", () => {
    expect(storedPhraseTranslations(base)).toEqual(["Hello", "Thank you"]);
  });

  it("prefers lesson.translations when complete", () => {
    const lesson = { ...base, translations: ["Hi", "Thanks"] };
    expect(storedPhraseTranslations(lesson)).toEqual(["Hi", "Thanks"]);
  });

  it("ignores translations saved in a non-English gloss language", () => {
    const lesson: Lesson = {
      ...base,
      glossLang: "ru",
      translations: [
        "Обожаю итальянскую кухню",
        "Спасибо",
      ],
    };
    expect(lessonGlossesAreEnglish(lesson)).toBe(false);
    expect(storedPhraseTranslations(lesson)).toBeNull();
  });

  it("ignores Russian translations even when glossLang is en (legacy hint storage)", () => {
    const lesson: Lesson = {
      ...base,
      glossLang: "en",
      translations: [
        "Обожаю итальянскую кухню — особенно свежую пасту.",
        "Спасибо",
      ],
    };
    expect(lessonGlossesAreEnglish(lesson)).toBe(true);
    expect(storedPhraseTranslations(lesson)).toBeNull();
  });

  it("isLikelyEnglishGloss rejects Cyrillic", () => {
    expect(isLikelyEnglishGloss("I love pasta")).toBe(true);
    expect(isLikelyEnglishGloss("Обожаю итальянскую кухню")).toBe(false);
  });

  it("always uses English as the shared gloss language for practice", () => {
    expect(SHARED_GLOSS_LANG).toBe("en");
    expect(glossLangForPractice(base, "ru")).toBe("en");
    expect(glossLangForPractice({ ...base, glossLang: "ru" }, "ru")).toBe("en");
  });
});
