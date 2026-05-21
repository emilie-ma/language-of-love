import { describe, expect, it } from "vitest";
import {
  buildPhraseEntriesByResplit,
  buildPhraseEntriesFromTranscript,
  extractPhrases,
} from "./phrases";
import type { TranscriptSegment } from "./types";

describe("extractPhrases", () => {
  it("splits script lines on sentence boundaries", () => {
    const script = [
      "Hello there. How are you today?",
      "I had a great morning.",
    ];
    const phrases = extractPhrases(script);
    expect(phrases.length).toBeGreaterThanOrEqual(2);
    expect(phrases[0]).toMatch(/Hello there/);
  });

  it("falls back to raw script lines when too few splits", () => {
    const script = ["Hi", "Ok"];
    const phrases = extractPhrases(script);
    expect(phrases).toEqual(["Hi", "Ok"]);
  });
});

describe("buildPhraseEntriesFromTranscript", () => {
  it("extracts usable phrases from transcript segments", () => {
    const transcript: TranscriptSegment[] = [
      { text: "How was your day today", startMs: 0, endMs: 1200 },
      { text: "I missed you a lot", startMs: 1300, endMs: 2500 },
    ];
    const entries = buildPhraseEntriesFromTranscript(transcript);
    expect(entries.length).toBe(2);
    expect(entries[0].text).toContain("How was your day");
  });
});

describe("buildPhraseEntriesByResplit", () => {
  it("resplits joined transcript when timing is coarse", () => {
    const transcript: TranscriptSegment[] = [
      {
        text: "How was your day. I missed you a lot. What did you eat.",
        startMs: 0,
        endMs: 0,
      },
    ];
    const entries = buildPhraseEntriesByResplit(transcript);
    expect(entries.length).toBeGreaterThanOrEqual(2);
  });

  it("returns empty for empty transcript", () => {
    expect(buildPhraseEntriesByResplit([])).toEqual([]);
  });
});
