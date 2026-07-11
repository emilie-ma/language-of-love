import { describe, expect, it } from "vitest";
import {
  buildAnswerMatches,
  buildWordBank,
  targetWordsForPhrase,
} from "./build-drill";

describe("build-drill", () => {
  it("splits spaced phrases into words", () => {
    expect(targetWordsForPhrase("Привет мир")).toEqual(["Привет", "мир"]);
  });

  it("uses breakdown chunks when present", () => {
    expect(
      targetWordsForPhrase("Привет", [
        { hanzi: "При", gloss: "hi", pinyin: "pree" },
        { hanzi: "вет", gloss: "hello", pinyin: "vyet" },
      ]),
    ).toEqual(["При", "вет"]);
  });

  it("checks placed words in order", () => {
    expect(buildAnswerMatches(["Hello", "world"], ["Hello", "world"])).toBe(
      true,
    );
    expect(buildAnswerMatches(["world", "Hello"], ["Hello", "world"])).toBe(
      false,
    );
  });

  it("shuffles word bank with extras", () => {
    const bank = buildWordBank(["a", "b"], ["c", "d"]);
    expect(bank.map((c) => c.word).sort()).toEqual(["a", "b", "c", "d"]);
  });
});
