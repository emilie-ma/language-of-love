import { describe, expect, it } from "vitest";
import {
  coalesceBreakdownSegments,
  prepareBreakdownForPhrase,
} from "./breakdown-align";
import { staticPhraseBreakdown } from "./chinese-breakdown";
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

  // ─── Self-referential gloss guards ────────────────────────────────────────
  // These tests ensure no word card ever shows a CJK character as its own
  // definition — the most common cause of "purple font repeats the phrase".

  it("never produces a CJK-only gloss that is a substring of its own hanzi", () => {
    const words: WordBreakdown[] = [
      { gloss: "不", hanzi: "不", pinyin: "" },    // single char, self-ref
      { gloss: "客", hanzi: "客", pinyin: "" },
      { gloss: "氣", hanzi: "氣", pinyin: "" },
      { gloss: "。", hanzi: "。", pinyin: "" },
    ];
    const out = coalesceBreakdownSegments(words);
    // After merging, the gloss must NOT be a bare CJK substring of the hanzi.
    for (const w of out) {
      const isCJKOnly = /^[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]+$/.test(w.gloss);
      if (isCJKOnly) {
        expect(w.hanzi).not.toContain(w.gloss);
      }
    }
  });

  it("staticPhraseBreakdown for 不客氣 returns you're welcome with pinyin", () => {
    const out = staticPhraseBreakdown("不客氣。", "traditional");
    const coalesced = coalesceBreakdownSegments(out);
    // Must have at least one card with a real English gloss
    const hasRealGloss = coalesced.some(
      (w) => w.gloss.trim().length > 0 && !/^[\u4e00-\u9fff]+$/.test(w.gloss),
    );
    expect(hasRealGloss).toBe(true);
    // Pinyin must be present
    const hasPinyin = coalesced.some((w) => w.pinyin.trim().length > 0);
    expect(hasPinyin).toBe(true);
  });

  // ─── Non-CJK (Russian / Latin-script) words without glosses ─────────────────
  // When the AI or static lookup has no English translation for a Russian word,
  // the word card must still appear (showing pronunciation on top, word in the
  // middle) rather than silently disappearing and leaving a black bar.

  it("keeps Russian words that have pronunciation but no gloss", () => {
    const words: WordBreakdown[] = [
      { gloss: "", hanzi: "Третий", pinyin: "TRYE-tiy" },
      { gloss: "row", hanzi: "ряд", pinyin: "ryad" },
      { gloss: "", hanzi: "слева", pinyin: "SLYE-va" },
      { gloss: "next to", hanzi: "рядом", pinyin: "RYA-dom" },
      { gloss: "", hanzi: "с", pinyin: "s" },
      { gloss: "", hanzi: "выпечкой", pinyin: "VY-pech-koy" },
    ];
    const out = coalesceBreakdownSegments(words);
    // All non-empty, non-punctuation words must survive even if gloss is empty.
    expect(out.length).toBeGreaterThanOrEqual(4);
    expect(out.every((w) => w.hanzi.trim().length > 0)).toBe(true);
  });

  it("still drops CJK-only words with no gloss (noise characters)", () => {
    const words: WordBreakdown[] = [
      { gloss: "hello", hanzi: "你好", pinyin: "nǐ hǎo" },
      { gloss: "", hanzi: "的", pinyin: "de" },   // structural particle — no gloss
      { gloss: "good", hanzi: "好", pinyin: "hǎo" },
    ];
    const out = coalesceBreakdownSegments(words);
    // "的" without gloss should be merged or dropped, not kept as a bare card.
    expect(out.some((w) => w.hanzi === "的" && w.gloss === "")).toBe(false);
  });

  it("staticPhraseBreakdown never has gloss equal to its own hanzi", () => {
    const phrases = ["謝謝你的幫助", "不客氣", "在家休息", "你好嗎", "我很好"];
    for (const phrase of phrases) {
      const out = staticPhraseBreakdown(phrase, "traditional");
      const coalesced = coalesceBreakdownSegments(out);
      for (const w of coalesced) {
        const glossNorm = w.gloss.trim().toLowerCase();
        const hanziNorm = w.hanzi.trim().toLowerCase().replace(/[，。！？]/g, "");
        expect(glossNorm).not.toBe(hanziNorm);
      }
    }
  });
});
