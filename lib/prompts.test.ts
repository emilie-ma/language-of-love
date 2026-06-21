import { describe, expect, it } from "vitest";
import {
  LESSON_PHRASE_COUNT,
  pickStaticConversationBatch,
  pickStaticBatch,
  phraseKey,
} from "./prompts";

describe("pickStaticConversationBatch", () => {
  it("returns 4-turn conversation for vacation", () => {
    const batch = pickStaticConversationBatch("vacation", "zh-CN", "en");
    expect(batch).toHaveLength(4);
    expect(batch.map((b) => b.role)).toEqual([
      "teacher",
      "learner",
      "teacher",
      "learner",
    ]);
    expect(batch[1].promptContext).toBe(batch[0].cue);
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
