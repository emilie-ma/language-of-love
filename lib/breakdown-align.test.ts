import { describe, expect, it } from "vitest";
import {
  coalesceBreakdownSegments,
  prepareBreakdownForPhrase,
} from "./breakdown-align";
import type { WordBreakdown } from "./types";

describe("breakdown-align", () => {
  it("merges punctuation into neighboring segments", () => {
    const words: WordBreakdown[] = [
      { gloss: "hi / hello", hanzi: "你好", pinyin: "nǐ hǎo" },
      { gloss: "，", hanzi: "，", pinyin: "" },
      { gloss: "may I ask", hanzi: "请问", pinyin: "qǐng wèn" },
    ];
    const out = coalesceBreakdownSegments(words);
    expect(out).toHaveLength(2);
    expect(out[0]?.hanzi).toBe("你好，");
    expect(out[1]?.hanzi).toBe("请问");
  });

  it("prepares intuitive segments for a restaurant phrase", () => {
    const phrase = "你好，请问有两个用的桌子吗？";
    const words: WordBreakdown[] = [
      { gloss: "hi", hanzi: "你", pinyin: "nǐ" },
      { gloss: "好", hanzi: "好", pinyin: "hǎo" },
      { gloss: "，", hanzi: "，", pinyin: "" },
      { gloss: "may I ask", hanzi: "请问", pinyin: "qǐng wèn" },
      { gloss: "have", hanzi: "有", pinyin: "yǒu" },
      { gloss: "two", hanzi: "两个", pinyin: "liǎng gè" },
      { gloss: "people", hanzi: "人", pinyin: "rén" },
      { gloss: "used for", hanzi: "用的", pinyin: "yòng de" },
      { gloss: "table", hanzi: "桌子", pinyin: "zhuō zi" },
      { gloss: "?", hanzi: "吗", pinyin: "ma" },
    ];
    const out = prepareBreakdownForPhrase(phrase, words);
    expect(out.length).toBeLessThan(words.length);
    expect(out.some((w) => w.hanzi.includes("你好"))).toBe(true);
    expect(out.find((w) => w.hanzi.includes("桌子"))?.gloss).toBe("table");
    expect(out.every((w) => !/^[,，.!?？]+$/.test(w.hanzi))).toBe(true);
  });
});
