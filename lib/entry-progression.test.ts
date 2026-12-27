import { describe, expect, it } from "vitest";
import {
  BASIC_ENTRY_LIMIT,
  entryPromptModifier,
  entryTier,
  isBasicEntry,
  nextEntryNumber,
  scenarioForEntry,
} from "./entry-progression";

describe("entry-progression", () => {
  it("first entry is basics tier", () => {
    expect(nextEntryNumber(0)).toBe(1);
    expect(entryTier(1)).toBe("basics");
    expect(isBasicEntry(1)).toBe(true);
    expect(isBasicEntry(BASIC_ENTRY_LIMIT)).toBe(true);
    expect(isBasicEntry(BASIC_ENTRY_LIMIT + 1)).toBe(false);
  });

  it("entry 1 default is date basics scenario", () => {
    expect(scenarioForEntry(1)).toBe("basics-date");
  });

  it("entry 1 dice shuffles between beginner scenarios", () => {
    const rolled = scenarioForEntry(1, true, "basics-date");
    expect(rolled).not.toBe("basics-date");
    expect(rolled.startsWith("basics-")).toBe(true);
  });

  it("entry 2 stays on short everyday conversation before situational themes", () => {
    expect(scenarioForEntry(2)).toBe("basics-conversation");
    expect(entryTier(2)).toBe("basics");
    expect(isBasicEntry(2)).toBe(true);
    expect(entryPromptModifier(2)).toMatch(/LESSON 2/);
    expect(entryPromptModifier(2)).toMatch(/3–6 words max/);
  });

  it("entries 3-5 use basic scenarios (clothes, weather, family)", () => {
    expect(scenarioForEntry(3)).toBe("basics-clothes");
    expect(scenarioForEntry(4)).toBe("basics-weather");
    expect(scenarioForEntry(5)).toBe("basics-family");
    expect(entryTier(3)).toBe("basics");
    expect(entryTier(4)).toBe("basics");
    expect(entryTier(5)).toBe("basics");
  });

  it("entry 6 and beyond use situational scenarios", () => {
    expect(scenarioForEntry(6)).not.toMatch(/^basics-/);
    expect(scenarioForEntry(15)).not.toMatch(/^basics-/);
  });

  it("later entries use situational scenarios", () => {
    expect(scenarioForEntry(20)).not.toMatch(/^basics-/);
  });

  it("tiers climb from short commons to richer situational phrases", () => {
    expect(entryTier(1)).toBe("basics");
    expect(entryTier(2)).toBe("basics");
    expect(entryTier(3)).toBe("basics");
    expect(entryTier(4)).toBe("basics");
    expect(entryTier(5)).toBe("basics");
    expect(entryTier(6)).toBe("everyday");
    expect(entryTier(8)).toBe("everyday");
    expect(entryTier(9)).toBe("situational");
    expect(entryPromptModifier(1)).toMatch(/LESSON 1/);
    expect(entryPromptModifier(2)).toMatch(/LESSON 2/);
    expect(entryPromptModifier(3)).toMatch(/LESSON 3/);
    expect(entryPromptModifier(6)).toMatch(/4–10 words/);
    expect(entryPromptModifier(6)).toMatch(/CURRICULUM SCAFFOLDING/);
    expect(entryPromptModifier(6)).toMatch(/BUILD\s+ON/i);
    expect(entryPromptModifier(15)).toMatch(/6–14 words/);
    expect(entryPromptModifier(15)).toMatch(/CURRICULUM SCAFFOLDING/);
  });
});
