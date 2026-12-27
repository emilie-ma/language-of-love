import { describe, expect, it } from "vitest";
import {
  breakdownIsUsable,
  coalesceBreakdownSegments,
  prepareBreakdownForPhrase,
} from "./breakdown-align";
import { convertHanzi } from "./chinese";
import { staticPhraseBreakdown } from "./chinese-breakdown";
import {
  pickStaticConversationForScenario,
  staticTranslationForPhrase,
} from "./conversation-scripts";
import type { ChineseVariant } from "./types";

const SCENARIO_IDS = [
  "basics-date",
  "basics-hello",
  "basics-polite",
  "basics-feelings",
  "basics-daily",
  "vacation",
  "restaurant",
  "airport",
  "shopping",
  "taxi",
  "hotel",
  "grocery",
  "library",
  "conversation",
];

const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/;

/** Every scripted Mandarin line (cues + partner responses) in one variant. */
function allScriptedZhLines(variant: ChineseVariant): string[] {
  const lines: string[] = [];
  for (const id of SCENARIO_IDS) {
    const turns = pickStaticConversationForScenario(id, "zh-CN", "en", variant);
    for (const t of turns) {
      if (t.cue) lines.push(t.cue);
      if (t.partnerLine) lines.push(t.partnerLine);
    }
  }
  return lines;
}

describe("staticPhraseBreakdown", () => {
  it("segments the taxi request with accurate glosses (simplified)", () => {
    const words = prepareBreakdownForPhrase(
      "请送我们去火车站，好吗？",
      staticPhraseBreakdown("请送我们去火车站，好吗？", "simplified"),
    );
    const glossFor = (hanzi: string) =>
      words.find((w) => w.hanzi.includes(hanzi))?.gloss;
    expect(glossFor("送")).toBe("take / drive (someone)");
    expect(glossFor("火车站")).toBe("train station");
    expect(glossFor("好吗")).toBe("okay?");
    // 火车站 must not be swallowed by the "go" segment.
    expect(words.find((w) => w.gloss === "go")?.hanzi).toBe("去");
  });

  it("segments the taxi response with accurate glosses (traditional)", () => {
    const phrase = convertHanzi("好的，请上车。大概二十分钟。", "traditional");
    const words = prepareBreakdownForPhrase(
      phrase,
      staticPhraseBreakdown(phrase, "traditional"),
    );
    const glosses = words.map((w) => w.gloss);
    expect(glosses).toContain("okay / alright");
    expect(glosses).toContain("get in (the car)");
    expect(glosses).toContain("about / roughly");
    expect(glosses).toContain("twenty");
    expect(glosses).toContain("minute(s)");
    // The old bug collapsed everything after 请 into one "please" segment.
    const please = words.find((w) => w.gloss === "please");
    expect(please?.hanzi.replace(/[，。！？]/g, "")).toBe("請");
  });

  it("covers every scripted phrase with real glosses in both variants", () => {
    for (const variant of ["simplified", "traditional"] as ChineseVariant[]) {
      for (const phrase of allScriptedZhLines(variant)) {
        const raw = staticPhraseBreakdown(phrase, variant);
        const cjkSelfGlosses = raw.filter(
          (w) => CJK_RE.test(w.gloss) && w.hanzi.includes(w.gloss),
        );
        expect(
          cjkSelfGlosses.map((w) => w.hanzi),
          `untranslated chunks in "${phrase}" (${variant})`,
        ).toEqual([]);

        const coalesced = coalesceBreakdownSegments(raw);
        expect(coalesced.length, `no segments for "${phrase}"`).toBeGreaterThan(0);
        for (const w of coalesced) {
          expect(w.gloss.trim().length, `empty gloss in "${phrase}"`).toBeGreaterThan(0);
          expect(CJK_RE.test(w.gloss), `CJK gloss "${w.gloss}" in "${phrase}"`).toBe(false);
        }
      }
    }
  });

  it("gives every CJK chunk pinyin plus a whole-phrase English translation", () => {
    for (const variant of ["simplified", "traditional"] as ChineseVariant[]) {
      for (const phrase of allScriptedZhLines(variant)) {
        const words = prepareBreakdownForPhrase(
          phrase,
          staticPhraseBreakdown(phrase, variant),
        );
        for (const w of words) {
          if (!CJK_RE.test(w.hanzi)) continue;
          expect(
            w.pinyin.trim().length,
            `missing pinyin for "${w.hanzi}" in "${phrase}" (${variant})`,
          ).toBeGreaterThan(0);
          expect(
            w.gloss.trim().length,
            `missing gloss for "${w.hanzi}" in "${phrase}" (${variant})`,
          ).toBeGreaterThan(0);
        }
        const overall = staticTranslationForPhrase(phrase, "en");
        expect(
          overall?.trim().length,
          `missing whole-phrase translation for "${phrase}" (${variant})`,
        ).toBeGreaterThan(0);
        expect(CJK_RE.test(overall!), `translation still Chinese for "${phrase}"`).toBe(
          false,
        );
      }
    }
  });
});

describe("breakdownIsUsable", () => {
  it("rejects static-fallback breakdowns whose glosses repeat the hanzi", () => {
    expect(
      breakdownIsUsable([
        { gloss: "please", hanzi: "请", pinyin: "qǐng" },
        { gloss: "送", hanzi: "送", pinyin: "" },
      ]),
    ).toBe(false);
  });

  it("rejects merged multi-character segments with no pinyin", () => {
    expect(
      breakdownIsUsable([
        { gloss: "please", hanzi: "请上车。大概二十分钟。", pinyin: "" },
      ]),
    ).toBe(false);
  });

  it("accepts complete breakdowns", () => {
    expect(
      breakdownIsUsable([
        { gloss: "please", hanzi: "请", pinyin: "qǐng" },
        { gloss: "get in (the car)", hanzi: "上车", pinyin: "shàng chē" },
      ]),
    ).toBe(true);
  });

  it("accepts Russian breakdowns without romanization when glosses exist", () => {
    expect(
      breakdownIsUsable([
        { gloss: "how", hanzi: "Как", pinyin: "" },
        { gloss: "you", hanzi: "дела", pinyin: "" },
      ]),
    ).toBe(true);
  });

  it("rejects a whole Japanese phrase dumped as one token with no reading", () => {
    const phrase = "私も元気。今何してる？";
    expect(
      breakdownIsUsable(
        [{ gloss: "I'm fine too. What are you doing?", hanzi: phrase, pinyin: "" }],
        phrase,
      ),
    ).toBe(false);
  });

  it("rejects Japanese chunks missing romaji even when gloss exists", () => {
    expect(
      breakdownIsUsable([
        { gloss: "I also", hanzi: "私も", pinyin: "" },
        { gloss: "fine", hanzi: "元気", pinyin: "genki" },
      ]),
    ).toBe(false);
  });
});
