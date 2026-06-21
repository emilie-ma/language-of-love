import type { WordBreakdown } from "./types";

const PUNCT_RE = /^[，。！？、；：""''（）,\.!?;:\s]+$/;

function mergeSegments(a: WordBreakdown, b: WordBreakdown): WordBreakdown {
  return {
    gloss: a.gloss || b.gloss,
    hanzi: a.hanzi + b.hanzi,
    pinyin: [a.pinyin, b.pinyin].filter(Boolean).join(" ").trim(),
    startChar: a.startChar,
    endChar: b.endChar ?? a.endChar,
  };
}

function isPunctuationOnly(text: string): boolean {
  return PUNCT_RE.test(text);
}

/** Merge punctuation and useless single-char crumbs into neighbor segments. */
export function coalesceBreakdownSegments(
  words: WordBreakdown[],
): WordBreakdown[] {
  if (!words.length) return [];

  const merged: WordBreakdown[] = [];

  for (const w of words) {
    const last = merged[merged.length - 1];

    if (isPunctuationOnly(w.hanzi)) {
      if (last) merged[merged.length - 1] = mergeSegments(last, w);
      continue;
    }

    const uselessSingle =
      w.hanzi.length === 1 &&
      (!w.gloss.trim() ||
        w.gloss === w.hanzi ||
        w.gloss === "…" ||
        /^[^\p{L}\p{N}]+$/u.test(w.gloss.trim()));

    if (uselessSingle && last) {
      merged[merged.length - 1] = mergeSegments(last, w);
      continue;
    }

    merged.push({ ...w });
  }

  return merged.filter(
    (w) =>
      w.hanzi.length > 0 &&
      w.gloss.trim().length > 0 &&
      !isPunctuationOnly(w.hanzi),
  );
}

/** Ensure breakdown segments align to phrase text (uses startChar/endChar or greedy hanzi match). */
export function alignBreakdownToPhrase(
  phrase: string,
  words: WordBreakdown[],
): WordBreakdown[] {
  const normalized = phrase.replace(/\s+/g, "");
  if (!words.length) return [];

  if (
    words.every(
      (w) =>
        w.startChar != null &&
        w.endChar != null &&
        w.endChar > w.startChar,
    )
  ) {
    return words;
  }

  const out: WordBreakdown[] = [];
  let pos = 0;

  for (const w of words) {
    const chunk = w.hanzi.replace(/\s+/g, "");
    if (!chunk) continue;
    const idx = normalized.indexOf(chunk, pos);
    if (idx >= 0) {
      out.push({
        ...w,
        startChar: idx,
        endChar: idx + chunk.length,
      });
      pos = idx + chunk.length;
    } else {
      out.push({
        ...w,
        startChar: pos,
        endChar: pos + chunk.length,
      });
      pos += chunk.length;
    }
  }

  return out;
}

export function prepareBreakdownForPhrase(
  phrase: string,
  words: WordBreakdown[],
): WordBreakdown[] {
  return coalesceBreakdownSegments(alignBreakdownToPhrase(phrase, words));
}

export function breakdownTooGranular(
  text: string,
  words?: WordBreakdown[],
): boolean {
  if (!words?.length) return false;
  const charCount = text.replace(/\s+/g, "").length;
  if (charCount <= 2) return false;
  const singleCharCount = words.filter((w) => w.hanzi.length === 1).length;
  return singleCharCount >= charCount * 0.6 || words.length >= charCount;
}
