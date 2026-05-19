import type { TranscriptSegment } from "./types";

/** Fallback path: segment script lines into drill phrases. */
export function extractPhrases(script: string[]): string[] {
  const raw = script
    .flatMap((line) =>
      line
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 2),
    )
    .flatMap((part) => {
      if (part.length <= 90) return [part];
      return part
        .split(/,\s*/)
        .map((s) => s.trim())
        .filter((s) => s.length > 4);
    });

  const unique = [...new Set(raw.map((p) => p.replace(/^[-•]\s*/, "")))];
  if (unique.length >= 4) return unique.slice(0, 8);
  return script.filter(Boolean).slice(0, 8);
}

const FILLER_RE = /^(uh+|um+|er+|hmm+|ah+|like|you know)$/i;

function cleanSpoken(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/\s([,.!?])/g, "$1")
    .trim();
}

/**
 * Real-phrase path: pick the most usable spoken segments from the live transcript.
 * Filters out filler-only utterances and trims to a manageable drill count.
 */
export function extractPhrasesFromTranscript(
  transcript: TranscriptSegment[],
): { phrases: string[]; segments: TranscriptSegment[] } {
  const cleaned: TranscriptSegment[] = [];
  for (const seg of transcript) {
    const text = cleanSpoken(seg.text);
    if (!text) continue;
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length < 2) continue;
    const realWords = words.filter((w) => !FILLER_RE.test(w));
    if (realWords.length < 2) continue;
    cleaned.push({ ...seg, text });
  }

  // Merge very short adjacent segments so each drill has substance.
  const merged: TranscriptSegment[] = [];
  for (const seg of cleaned) {
    const last = merged[merged.length - 1];
    const isShort = seg.text.split(/\s+/).length < 4;
    if (last && isShort && seg.startMs - last.endMs < 600) {
      last.text = cleanSpoken(`${last.text} ${seg.text}`);
      last.endMs = seg.endMs;
    } else {
      merged.push({ ...seg });
    }
  }

  // Cap to 6 strongest segments to keep drills bite-sized.
  const ranked = [...merged].sort(
    (a, b) => b.text.split(/\s+/).length - a.text.split(/\s+/).length,
  );
  const pick = new Set(ranked.slice(0, 6).map((s) => s.text));
  const ordered = merged.filter((s) => pick.has(s.text));

  return {
    phrases: ordered.map((s) => s.text),
    segments: ordered,
  };
}

export function pickDistractors(
  correct: string,
  pool: string[],
  count: number,
): string[] {
  const others = pool.filter((p) => p !== correct);
  const shuffled = [...others].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export function blankWord(phrase: string): { blanked: string; answer: string } {
  const words = phrase.split(/\s+/);
  if (words.length < 3) {
    const answer = words[words.length - 1] ?? phrase;
    return { blanked: phrase.replace(answer, "_____"), answer };
  }
  // Prefer a meaty word (>=4 chars) near the middle.
  let idx = Math.floor(words.length / 2);
  for (let offset = 0; offset < words.length; offset++) {
    const i = (idx + offset) % words.length;
    if (words[i].replace(/[^a-zA-Z\u00C0-\u024F]/g, "").length >= 4) {
      idx = i;
      break;
    }
  }
  const answer = words[idx].replace(/[.,!?¿¡;:]/g, "");
  const blanked = words.map((w, i) => (i === idx ? "_____" : w)).join(" ");
  return { blanked, answer };
}

/** Case/punctuation-insensitive normalization for tolerant matching. */
export function normalizeForCompare(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Compact Levenshtein distance. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = new Array(b.length + 1).fill(0);
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

/** Returns true when the user's typed answer is close enough to the target. */
export function isCloseEnough(typed: string, target: string): boolean {
  const a = normalizeForCompare(typed);
  const b = normalizeForCompare(target);
  if (!a || !b) return false;
  if (a === b) return true;
  const distance = levenshtein(a, b);
  return distance <= Math.max(2, Math.floor(b.length * 0.2));
}
