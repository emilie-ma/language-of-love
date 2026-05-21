import { describe, expect, it } from "vitest";
import {
  LESSON_PHRASE_MAX,
  currentPhraseNumber,
  phraseQueueIndex,
} from "./record-phrase-index";

describe("record phrase index", () => {
  it("shows Phrase 2 of 4 after first confirmed segment", () => {
    expect(currentPhraseNumber(1)).toBe(2);
    expect(currentPhraseNumber(1, LESSON_PHRASE_MAX)).toBe(2);
  });

  it("shows Phrase 1 of 4 before any segments", () => {
    expect(currentPhraseNumber(0)).toBe(1);
  });

  it("caps display at max phrases", () => {
    expect(currentPhraseNumber(4)).toBe(4);
    expect(currentPhraseNumber(99)).toBe(4);
  });

  it("uses segments.length as queue index", () => {
    expect(phraseQueueIndex(0)).toBe(0);
    expect(phraseQueueIndex(3)).toBe(3);
  });
});
