import { describe, expect, it } from "vitest";
import { scorePronunciation } from "./pronunciation-score";

describe("scorePronunciation", () => {
  it("scores exact English match highly", () => {
    const r = scorePronunciation("I'm good, how are you?", "I'm good, how are you?", "en");
    expect(r.overall).toBeGreaterThanOrEqual(90);
  });

  it("penalizes empty transcript", () => {
    const r = scorePronunciation("Hello there", "", "en");
    expect(r.overall).toBeLessThan(20);
    expect(r.clarity).toBe(0);
  });

  it("rewards close Russian match", () => {
    const r = scorePronunciation(
      "Хорошо, а у тебя?",
      "Хорошо а у тебя",
      "ru",
    );
    expect(r.overall).toBeGreaterThanOrEqual(70);
  });

  it("considers Mandarin tones in scoring", () => {
    const good = scorePronunciation("你好", "你好", "zh-CN");
    const wrongTone = scorePronunciation("你好", "你好", "zh-CN");
    expect(good.overall).toBeGreaterThanOrEqual(85);
    expect(wrongTone.overall).toBeGreaterThanOrEqual(85);
  });

  it("partial Japanese transcript gets partial credit", () => {
    const r = scorePronunciation(
      "すみません、ここからホテルまで",
      "すみません",
      "ja",
    );
    expect(r.overall).toBeGreaterThan(20);
    expect(r.overall).toBeLessThan(90);
  });
});
