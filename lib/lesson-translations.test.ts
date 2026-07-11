import { describe, expect, it } from "vitest";
import { storedPhraseTranslations } from "./lesson-translations";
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
  };

  it("reads from phrase entry translations", () => {
    expect(storedPhraseTranslations(base)).toEqual(["Hello", "Thank you"]);
  });

  it("prefers lesson.translations when complete", () => {
    const lesson = { ...base, translations: ["Hi", "Thanks"] };
    expect(storedPhraseTranslations(lesson)).toEqual(["Hi", "Thanks"]);
  });
});
