import { describe, expect, it } from "vitest";
import {
  pickStaticConversationForScenario,
  staticTranslationForPhrase,
} from "./conversation-scripts";

describe("pickStaticConversationForScenario", () => {
  it("returns 4 sender prompts with partner response lines for vacation", () => {
    const turns = pickStaticConversationForScenario("vacation", "zh-CN", "en");
    expect(turns).toHaveLength(4);
    expect(turns.every((t) => t.role === "teacher")).toBe(true);
    expect(turns[0]?.cue).toMatch(/[\u4e00-\u9fff]/);
    expect(turns[0]?.partnerLine).toMatch(/[\u4e00-\u9fff]/);
    expect(turns[1]?.cue).not.toBe(turns[0]?.partnerLine);
  });

  it("returns a linear food-preference conversation", () => {
    const turns = pickStaticConversationForScenario("conversation", "en", "zh-CN");
    expect(turns).toHaveLength(4);
    expect(turns[0]?.cue).toMatch(/favorite/i);
    expect(turns[1]?.cue).toMatch(/spicy/i);
  });

  it("returns grocery scenario lines", () => {
    const turns = pickStaticConversationForScenario("grocery", "en", "en");
    expect(turns).toHaveLength(4);
    expect(turns[0]?.cue).toMatch(/bread/i);
    expect(turns[1]?.cue).toMatch(/vegetable/i);
  });

  it("carries the response translation as partnerLineHint", () => {
    const turns = pickStaticConversationForScenario("taxi", "zh-CN", "en");
    expect(turns[0]?.partnerLine).toContain("上车");
    expect(turns[0]?.partnerLineHint).toBe(
      "Sure — get in. It should take about twenty minutes.",
    );
    expect(turns.every((t) => t.partnerLineHint?.trim())).toBe(true);
  });

  it("omits partnerLineHint for same-language couples", () => {
    const turns = pickStaticConversationForScenario("taxi", "en", "en");
    expect(turns[0]?.partnerLineHint).toBeUndefined();
  });
});

describe("staticTranslationForPhrase", () => {
  it("translates scripted simplified phrases", () => {
    expect(staticTranslationForPhrase("请送我们去火车站，好吗？")).toBe(
      "Could you take us to the train station, please?",
    );
    expect(staticTranslationForPhrase("好的，请上车。大概二十分钟。")).toBe(
      "Sure — get in. It should take about twenty minutes.",
    );
  });

  it("translates scripted traditional phrases", () => {
    expect(staticTranslationForPhrase("請送我們去火車站，好嗎？")).toBe(
      "Could you take us to the train station, please?",
    );
  });

  it("supports non-English target languages", () => {
    expect(staticTranslationForPhrase("请送我们去火车站，好吗？", "es")).toBe(
      "¿Podría llevarnos a la estación de tren, por favor?",
    );
  });

  it("returns undefined for unknown phrases", () => {
    expect(staticTranslationForPhrase("我想吃冰淇淋")).toBeUndefined();
  });

  it("never returns the phrase itself", () => {
    expect(
      staticTranslationForPhrase("请送我们去火车站，好吗？", "zh-CN"),
    ).toBeUndefined();
  });
});
