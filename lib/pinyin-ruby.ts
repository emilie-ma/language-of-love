import { pinyin } from "pinyin-pro";
import { convertHanzi } from "./chinese";
import type { ChineseVariant } from "./types";

const CJK = /[\u3400-\u9fff\uF900-\uFAFF]/;

export interface RubyChar {
  char: string;
  py: string;
}

export function isCjkChar(char: string): boolean {
  return CJK.test(char);
}

/** Per-character toned pinyin for ruby above hanzi. */
export function hanziRubyPairs(text: string): RubyChar[] {
  const out: RubyChar[] = [];
  for (const char of text) {
    if (isCjkChar(char)) {
      out.push({
        char,
        py: pinyin(char, { toneType: "symbol", type: "string" }),
      });
    } else {
      out.push({ char, py: "" });
    }
  }
  return out;
}

/** Map word-level breakdown pinyin to per-char when syllable count matches. */
export function rubyPairsFromWord(
  hanzi: string,
  wordPinyin?: string,
  variant?: ChineseVariant,
): RubyChar[] {
  const display = variant ? convertHanzi(hanzi, variant) : hanzi;
  const cjkChars = [...display].filter(isCjkChar);
  if (wordPinyin?.trim()) {
    const syllables = wordPinyin.trim().split(/\s+/);
    if (syllables.length === cjkChars.length) {
      let cjkIdx = 0;
      return [...display].map((char) => {
        if (!isCjkChar(char)) return { char, py: "" };
        const py = syllables[cjkIdx++] ?? "";
        return { char, py };
      });
    }
  }
  return hanziRubyPairs(display);
}

export function rubyPairsForText(
  text: string,
  variant: ChineseVariant,
): RubyChar[] {
  if (!text) return [];
  return hanziRubyPairs(convertHanzi(text, variant));
}
