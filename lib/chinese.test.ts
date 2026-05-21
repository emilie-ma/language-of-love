import { describe, expect, it } from "vitest";
import { convertHanzi } from "./chinese";

describe("convertHanzi", () => {
  it("converts simplified to traditional", () => {
    expect(convertHanzi("你今天好吗", "traditional")).toBe("你今天好嗎");
  });

  it("converts traditional to simplified", () => {
    expect(convertHanzi("你今天好嗎", "simplified")).toBe("你今天好吗");
  });

  it("is idempotent for target script", () => {
    const trad = convertHanzi("你今天好吗", "traditional");
    expect(convertHanzi(trad, "traditional")).toBe(trad);
  });
});
