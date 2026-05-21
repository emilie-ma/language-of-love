import { describe, expect, it } from "vitest";
import { inferPartnerLanguages } from "./onboarding-inference";

describe("inferPartnerLanguages", () => {
  it("mirrors starter languages when partner omits speaks/learning", () => {
    const starter = { speaks: "zh-CN", learning: "en" };
    expect(inferPartnerLanguages(starter)).toEqual({
      speaks: "en",
      learning: "zh-CN",
    });
  });

  it("honors explicit partner language picks", () => {
    const starter = { speaks: "zh-CN", learning: "en" };
    expect(
      inferPartnerLanguages(starter, { speaks: "fr", learning: "de" }),
    ).toEqual({
      speaks: "fr",
      learning: "de",
    });
  });
});
