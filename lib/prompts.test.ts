import { describe, expect, it } from "vitest";
import {
  LESSON_PHRASE_COUNT,
  pickStaticConversationBatch,
  pickStaticBatch,
  phraseKey,
  buildConversationBatchPrompt,
} from "./prompts";

describe("pickStaticConversationBatch", () => {
  it("returns 4 sender prompts with partner lines for vacation", () => {
    const batch = pickStaticConversationBatch("vacation", "zh-CN", "en");
    expect(batch).toHaveLength(4);
    expect(batch.every((b) => b.role === "teacher")).toBe(true);
    expect(batch.every((b) => b.partnerLine?.trim())).toBe(true);
    expect(batch[1]?.cue).not.toBe(batch[0]?.partnerLine);
  });

  it("keeps lesson 2 Mandarin prompts short, natural, and distinct", () => {
    const batch = pickStaticConversationBatch(
      "basics-conversation",
      "zh-TW",
      "en",
    );

    // Should have 4 distinct cues
    expect(new Set(batch.map((turn) => turn.cue)).size).toBe(4);
    // All cues should be short (lesson 2 is simple conversation)
    expect(batch.every((turn) => turn.cue.length <= 20)).toBe(true);
    // All should have partner lines
    expect(batch.every((turn) => turn.partnerLine?.trim())).toBe(true);
    // Check that it's one of the 5 conversation starters
    const validStarters = [
      "What are you up to?",
      "What did you eat today?",
      "Excuse me.",
      "I like your shirt.",
      "The weather is nice today.",
    ];
    const firstHint = batch[0]?.hint;
    expect(validStarters.some((starter) => firstHint?.includes(starter))).toBe(true);
  });
});

describe("pickStaticBatch", () => {
  it("returns 4 distinct phrases", () => {
    const batch = pickStaticBatch("en", "zh-CN", 4);
    expect(batch).toHaveLength(4);
    const keys = batch.map((b) => phraseKey(b.cue));
    expect(new Set(keys).size).toBe(4);
  });

  it("includes at most one tender phrase", () => {
    for (let i = 0; i < 20; i++) {
      const batch = pickStaticBatch("es", "en", 4);
      const tenderCount = batch.filter((b) => b.tone === "tender").length;
      expect(tenderCount).toBeLessThanOrEqual(1);
    }
  });

  it("respects requested count", () => {
    const batch = pickStaticBatch("fr", "en", LESSON_PHRASE_COUNT);
    expect(batch).toHaveLength(LESSON_PHRASE_COUNT);
  });

  it("returns Hindi cues for hi partner language", () => {
    const batch = pickStaticBatch("hi", "en", 4);
    expect(batch).toHaveLength(4);
    for (const item of batch) {
      expect(item.cue).toMatch(/[\u0900-\u097F]/);
    }
  });
});

describe("phraseKey", () => {
  it("takes first 3 words, lowercased, strips punctuation", () => {
    expect(phraseKey("Идите прямо, потом поверните")).toBe("идите прямо потом");
    expect(phraseKey("Go to the store")).toBe("go to the");
    expect(phraseKey("Hello!")).toBe("hello");
  });

  it("normalizes different surface forms to the same key", () => {
    expect(phraseKey("Excuse me, do you")).toBe(phraseKey("Excuse me do you"));
  });

  it("returns empty string for empty input", () => {
    expect(phraseKey("")).toBe("");
    expect(phraseKey("   ")).toBe("");
  });
});

describe("cross-lesson phrase deduplication", () => {
  it("pickStaticConversationBatch produces no duplicates within a batch", () => {
    for (const scenario of ["vacation", "restaurant", "grocery", "shopping"]) {
      const batch = pickStaticConversationBatch(scenario, "ru", "en");
      const keys = batch.map((c) => phraseKey(c.cue));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("buildConversationBatchPrompt includes prior openings for scaffolding", () => {
    const usedPhraseKeys = ["go straight ahead", "turn left at", "excuse me where"];
    const prompt = buildConversationBatchPrompt({
      cueLang: "Russian",
      hintLang: "English",
      sameLang: false,
      count: 4,
      scenarioHint: "navigating a city",
      scenarioLabel: "Vacation & travel",
      usedPhraseKeys,
    });
    expect(prompt).toContain("PRIOR LESSON OPENINGS");
    expect(prompt).toContain("Progressive scaffolding");
    for (const key of usedPhraseKeys) {
      expect(prompt).toContain(key);
    }
  });

  it("buildConversationBatchPrompt omits prior block when no used keys", () => {
    const prompt = buildConversationBatchPrompt({
      cueLang: "Russian",
      hintLang: "English",
      sameLang: false,
      count: 4,
      scenarioHint: "navigating a city",
      scenarioLabel: "Vacation & travel",
      usedPhraseKeys: [],
    });
    expect(prompt).not.toContain("PRIOR LESSON OPENINGS");
  });

  it("phraseKey deduplication: keys from two different lesson cues do not collide when phrases are distinct", () => {
    const lesson1Cues = ["Excuse me, where is the train station?", "How much does this cost?"];
    const lesson2Cues = ["Do you have a table for two?", "Can I see the menu please?"];
    const lesson1Keys = new Set(lesson1Cues.map(phraseKey));
    for (const cue of lesson2Cues) {
      expect(lesson1Keys.has(phraseKey(cue))).toBe(false);
    }
  });

  it("phraseKey deduplication: same phrase repeated in two lessons shares a key", () => {
    const cue = "Excuse me, where is the nearest pharmacy?";
    expect(phraseKey(cue)).toBe(phraseKey(cue));
    // Simulated second lesson using the same opening
    const similar = "Excuse me where can I find the bank?";
    expect(phraseKey(cue)).toBe(phraseKey(similar));
  });
});
