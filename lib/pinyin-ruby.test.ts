import { describe, expect, it } from "vitest";
import {
  hanziRubyPairs,
  rubyPairsForText,
  rubyPairsFromWord,
} from "./pinyin-ruby";

describe("pinyin-ruby", () => {
  it("returns toned pinyin per CJK character", () => {
    const pairs = hanziRubyPairs("你好");
    expect(pairs).toHaveLength(2);
    expect(pairs[0].char).toBe("你");
    expect(pairs[0].py).toMatch(/n/i);
    expect(pairs[1].char).toBe("好");
    expect(pairs[1].py).toMatch(/h/i);
  });

  it("maps word pinyin when syllable count matches hanzi", () => {
    const pairs = rubyPairsFromWord("今天", "jīn tiān");
    expect(pairs.map((p) => p.py)).toEqual(["jīn", "tiān"]);
  });

  it("converts variant before generating ruby", () => {
    const simplified = rubyPairsForText("软件", "simplified");
    const traditional = rubyPairsForText("软件", "traditional");
    expect(simplified.some((p) => p.char === "软")).toBe(true);
    expect(traditional.some((p) => p.char === "軟")).toBe(true);
  });
});
