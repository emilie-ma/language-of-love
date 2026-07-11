import { describe, expect, it } from "vitest";
import {
  BASIC_ENTRY_LIMIT,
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

  it("entry 2 and beyond use situational scenarios (BASIC_ENTRY_LIMIT=1)", () => {
    // BASIC_ENTRY_LIMIT was reduced to 1 so lessons 2+ get distinct situational themes.
    expect(scenarioForEntry(2)).not.toMatch(/^basics-/);
    expect(scenarioForEntry(5)).not.toMatch(/^basics-/);
    expect(scenarioForEntry(15)).not.toMatch(/^basics-/);
  });

  it("later entries use situational scenarios", () => {
    expect(scenarioForEntry(20)).not.toMatch(/^basics-/);
  });
});
