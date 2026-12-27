import { isPlaceholderGloss } from "./pronunciation";
import type { WordBreakdown } from "./types";

const PUNCT_RE = /^[，。！？、；：""''（）,\.!?;:\s]+$/;
// Matches a string made entirely of CJK unified ideographs (characters, not translations)
const CJK_RE = /^[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]+$/;

/** True when a gloss value is just a CJK character that lives inside the hanzi –
 *  meaning the AI / static fallback returned the word itself instead of translating it. */
function isCjkPlaceholderGloss(gloss: string, hanzi: string): boolean {
  const g = gloss.trim();
  return CJK_RE.test(g) && hanzi.includes(g);
}

/** Count CJK characters (not punctuation/spaces) in a string. */
function cjkCharCount(text: string): number {
  return [...text].filter((ch) => /\p{Script=Han}/u.test(ch)).length;
}

function mergeSegments(a: WordBreakdown, b: WordBreakdown): WordBreakdown {
  const combinedHanzi = a.hanzi + b.hanzi;
  // Prefer whichever gloss is a real translation (not a CJK placeholder).
  const aGloss = isCjkPlaceholderGloss(a.gloss, combinedHanzi) ? "" : a.gloss;
  const bGloss = isCjkPlaceholderGloss(b.gloss, combinedHanzi) ? "" : b.gloss;

  const rawPinyin = [a.pinyin, b.pinyin].filter(Boolean).join(" ").trim();
  // If the number of pinyin syllables no longer matches the number of Chinese
  // characters in the merged hanzi, clear the pinyin.  Misaligned pinyin
  // (e.g. "gāo xìng" shown above a 5-char "高興能幫到" card) is more confusing
  // than showing no pinyin at all.
  const syllables = rawPinyin ? rawPinyin.split(/\s+/).length : 0;
  const charCount = cjkCharCount(combinedHanzi);
  const pinyin =
    syllables === 0 || syllables === charCount ? rawPinyin : "";

  return {
    gloss: aGloss || bGloss,
    hanzi: combinedHanzi,
    pinyin,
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

  return merged.filter((w) => {
    if (w.hanzi.length === 0 || isPunctuationOnly(w.hanzi)) return false;
    if (isCjkPlaceholderGloss(w.gloss, w.hanzi)) return false;
    // For CJK characters a card without a gloss is meaningless noise — drop it.
    // For non-CJK scripts (Russian, Spanish, etc.) the pronunciation alone is
    // valuable; keep the word even if we don't yet have an English gloss.
    const isCJKScript = CJK_RE.test(w.hanzi.replace(/\s+/g, ""));
    if (isCJKScript && w.gloss.trim().length === 0) return false;
    return true;
  });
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

/** True when text includes script that learners need a pronunciation cue for. */
function needsPronunciationCue(text: string): boolean {
  // Cyrillic is phonetic enough — glosses alone are usable without romanization.
  return /[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u0590-\u05ff]/u.test(
    text,
  );
}

/** True when every word has a real gloss and pronunciation hint. */
export function breakdownIsUsable(
  words?: WordBreakdown[],
  phrase?: string,
): boolean {
  if (!words?.length) return false;
  const allOk = words.every((w) => {
    const hanzi = w.hanzi.trim();
    if (!hanzi) return false;
    if (isPlaceholderGloss(w.gloss) || !w.gloss.trim()) return false;
    // A gloss that just repeats the hanzi means the static fallback couldn't
    // translate this chunk — treat the cached breakdown as unusable so we
    // re-fetch instead of showing merged segments with misleading glosses.
    if (isCjkPlaceholderGloss(w.gloss, w.hanzi)) return false;
    // Multi-character CJK segments without pinyin are merge artifacts.
    if (cjkCharCount(hanzi) >= 2 && !w.pinyin.trim() && !isPunctuationOnly(hanzi)) {
      return false;
    }
    // Japanese / Korean / Arabic / etc. need romaji / phonetics on every chunk.
    if (needsPronunciationCue(hanzi) && !w.pinyin.trim() && !isPunctuationOnly(hanzi)) {
      return false;
    }
    return true;
  });
  if (!allOk) return false;

  // Reject static "whole phrase as one token" fallbacks — they render as the
  // phrase shown twice with no definitions.
  if (phrase && words.length === 1) {
    const only = words[0]!.hanzi.trim();
    if (only === phrase.trim()) return false;
  }
  return true;
}
