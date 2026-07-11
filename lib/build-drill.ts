import type { WordBreakdown } from "./types";

export interface WordBankChip {
  id: string;
  word: string;
}

/** Ordered word tokens for the build drill — prefers breakdown chunks. */
export function targetWordsForPhrase(
  phrase: string,
  breakdown?: WordBreakdown[],
): string[] {
  if (breakdown?.length) {
    return breakdown.map((w) => w.hanzi.trim()).filter(Boolean);
  }
  const trimmed = phrase.trim();
  if (!trimmed) return [];
  if (/\s/.test(trimmed)) {
    return trimmed.split(/\s+/).filter(Boolean);
  }
  return [trimmed];
}

export function buildWordBank(
  targetWords: string[],
  distractorWords: string[],
  maxExtra = 4,
): WordBankChip[] {
  const targetSet = new Set(targetWords);
  const extras = distractorWords
    .map((w) => w.trim())
    .filter((w) => w && !targetSet.has(w))
    .slice(0, maxExtra);
  const all = [...targetWords, ...extras];
  const shuffled = [...all].sort(() => Math.random() - 0.5);
  return shuffled.map((word, i) => ({ id: `${word}-${i}`, word }));
}

export function buildAnswerMatches(
  placed: string[],
  targetWords: string[],
): boolean {
  if (placed.length !== targetWords.length) return false;
  return placed.every(
    (word, i) =>
      word.trim().toLowerCase() === targetWords[i]!.trim().toLowerCase(),
  );
}

export function collectDistractorWords(
  phrases: string[],
  excludePhrase: string,
): string[] {
  const out: string[] = [];
  for (const phrase of phrases) {
    if (phrase === excludePhrase) continue;
    out.push(...targetWordsForPhrase(phrase));
  }
  return out;
}
