import type { ConversationRole, PhraseEntry, TranscriptSegment } from "./types";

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

const MIN_PHRASE_MS = 600;
const MIN_PHRASE_CHARS = 3;
const MAX_PHRASE_WORDS = 8;
const SPLIT_RE = /\s*(?:,|;|\.|\?|!| and | but | so | because | y | pero | però | mais | et | porque | então | aber | und )\s+/i;

/** Sentence-level split for re-splitting raw transcript text when timestamps are unusable. */
const SENTENCE_SPLIT_RE = /[.!?…]+\s+|,\s+(?:and|but|so|then|y|pero|però|mais|et|porque|aber|und)\b/i;

/**
 * Convert raw SpeechRecognition segments into drill-ready phrases.
 *
 * Strategy (in order):
 *  1. Clean each segment (trim whitespace, drop pure-filler utterances).
 *  2. Merge ultra-short segments into a neighbor.
 *  3. Split very long segments (> 8 words) on natural punctuation/conjunctions.
 *  4. Deduplicate consecutive near-duplicates.
 *
 * If timestamps are coarse (all segments share the same start/end — which
 * happens when SR doesn't expose timing), we don't drop segments just for
 * being short. We keep them in index order.
 *
 * Returns an empty array only when the cleaned segments yield nothing —
 * callers should fall back to `phrasesFromCues` or `buildPhraseEntriesByResplit`.
 */
export function buildPhraseEntriesFromTranscript(
  transcript: TranscriptSegment[],
  cues?: string[],
): PhraseEntry[] {
  if (!transcript?.length) return [];

  const cleaned: TranscriptSegment[] = [];
  for (const seg of transcript) {
    const text = cleanSpoken(seg.text);
    if (!text) continue;
    const words = text.split(/\s+/).filter(Boolean);
    const realWords = words.filter((w) => !FILLER_RE.test(w));
    if (realWords.length === 0) continue;
    cleaned.push({ ...seg, text });
  }
  if (!cleaned.length) return [];

  // Detect "coarse timing" — when SR doesn't expose useful timing, all
  // segments often share identical startMs/endMs (or all zeros). In that
  // case we MUST NOT drop short segments — fall back to pure index order.
  const coarseTiming = (() => {
    if (cleaned.length < 2) return false;
    const allSame = cleaned.every(
      (s) =>
        s.startMs === cleaned[0].startMs && s.endMs === cleaned[0].endMs,
    );
    return allSame;
  })();

  const merged: TranscriptSegment[] = [];
  if (coarseTiming) {
    // Keep everything; just deduplicate consecutive identical strings.
    for (const seg of cleaned) {
      const last = merged[merged.length - 1];
      if (last && cleanSpoken(last.text) === cleanSpoken(seg.text)) continue;
      merged.push({ ...seg });
    }
  } else {
    for (const seg of cleaned) {
      const last = merged[merged.length - 1];
      const durMs = Math.max(0, seg.endMs - seg.startMs);
      const charCount = seg.text.replace(/\s+/g, "").length;
      const tooShort = durMs < MIN_PHRASE_MS || charCount < MIN_PHRASE_CHARS;
      if (last && tooShort && seg.startMs - last.endMs < 1200) {
        last.text = cleanSpoken(`${last.text} ${seg.text}`);
        last.endMs = seg.endMs;
      } else {
        merged.push({ ...seg });
      }
    }
  }

  const split: TranscriptSegment[] = [];
  for (const seg of merged) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    if (words.length <= MAX_PHRASE_WORDS) {
      split.push(seg);
      continue;
    }
    const parts = seg.text
      .split(SPLIT_RE)
      .map((p) => cleanSpoken(p))
      .filter((p) => p.split(/\s+/).filter(Boolean).length >= 2);
    if (parts.length <= 1) {
      split.push(seg);
      continue;
    }
    const totalDur = Math.max(1, seg.endMs - seg.startMs);
    const totalWords = words.length;
    let cursor = seg.startMs;
    for (const part of parts) {
      const w = part.split(/\s+/).filter(Boolean).length;
      const partDur = Math.round((w / totalWords) * totalDur);
      const startMs = Math.round(cursor);
      const endMs = Math.round(Math.min(seg.endMs, cursor + partDur));
      split.push({ text: part, startMs, endMs });
      cursor = endMs;
    }
  }

  const deduped: PhraseEntry[] = [];
  for (const seg of split) {
    const last = deduped[deduped.length - 1];
    const key = normalizeForCompare(seg.text);
    const lastKey = last ? normalizeForCompare(last.text) : "";
    const overlap = key && lastKey && (key === lastKey || levenshtein(key, lastKey) <= 2);
    if (last && overlap) {
      last.endMs = seg.endMs;
      continue;
    }
    const entry: PhraseEntry = {
      text: seg.text,
      startMs: seg.startMs,
      endMs: seg.endMs,
    };
    if (cues?.length) {
      const cueMatch = matchCueForPhrase(seg.text, cues);
      if (cueMatch) entry.sourceCue = cueMatch;
    }
    deduped.push(entry);
  }

  return deduped.slice(0, 8);
}

/**
 * Last-ditch re-splitter for when `buildPhraseEntriesFromTranscript` returns
 * 0 phrases despite the user actually having spoken. We concatenate the raw
 * transcript text and split on sentence-y punctuation (or, failing that,
 * conjunctions like "and / but / y / et / però").
 *
 * Used as a fallback in POST /api/lessons before we degrade to cue-based phrases.
 */
export function buildPhraseEntriesByResplit(
  transcript: TranscriptSegment[],
  cues?: string[],
): PhraseEntry[] {
  if (!transcript?.length) return [];
  const joined = transcript
    .map((s) => cleanSpoken(s.text))
    .filter(Boolean)
    .join(" ");
  if (!joined) return [];

  let parts = joined
    .split(SENTENCE_SPLIT_RE)
    .map((p) => cleanSpoken(p))
    .filter((p) => p.split(/\s+/).filter(Boolean).length >= 2);

  if (parts.length === 0) {
    // No clean sentence breaks — fall back to splitting on conjunctions.
    parts = joined
      .split(SPLIT_RE)
      .map((p) => cleanSpoken(p))
      .filter((p) => p.split(/\s+/).filter(Boolean).length >= 2);
  }

  if (parts.length === 0 && joined.split(/\s+/).filter(Boolean).length >= 2) {
    // Single big phrase is better than 0.
    parts = [joined];
  }

  // Compute approx per-part timing by proportionally distributing the joined duration.
  const startMs = Math.min(...transcript.map((s) => s.startMs));
  const endMs = Math.max(...transcript.map((s) => s.endMs));
  const totalMs = Math.max(1, endMs - startMs);
  const totalWords = Math.max(1, joined.split(/\s+/).filter(Boolean).length);
  const validTiming = endMs > startMs;

  let cursor = startMs;
  const out: PhraseEntry[] = [];
  for (const text of parts) {
    if (!text) continue;
    const w = text.split(/\s+/).filter(Boolean).length;
    const partDur = Math.round((w / totalWords) * totalMs);
    const entry: PhraseEntry = { text };
    if (validTiming) {
      entry.startMs = Math.round(cursor);
      entry.endMs = Math.round(Math.min(endMs, cursor + partDur));
    }
    if (cues?.length) {
      const cueMatch = matchCueForPhrase(text, cues);
      if (cueMatch) entry.sourceCue = cueMatch;
    }
    out.push(entry);
    cursor += partDur;
  }

  return out.slice(0, 8);
}

function matchCueForPhrase(text: string, cues: string[]): string | undefined {
  const t = normalizeForCompare(text);
  if (!t) return undefined;
  let best: { cue: string; score: number } | undefined;
  for (const cue of cues) {
    const c = normalizeForCompare(cue);
    if (!c) continue;
    const d = levenshtein(t, c);
    const score = 1 - d / Math.max(t.length, c.length, 1);
    if (!best || score > best.score) best = { cue, score };
  }
  return best && best.score >= 0.55 ? best.cue : undefined;
}

/**
 * Build drill phrases from the on-screen cues that were shown during recording.
 * Used when SpeechRecognition wasn't supported / didn't produce any segments.
 */
export function phrasesFromConversationTurns(
  turns: Array<{
    cue: string;
    role?: ConversationRole;
    promptContext?: string;
    partnerLine?: string;
    partnerLineHint?: string;
  }>,
): PhraseEntry[] {
  return turns.slice(0, 4).map((t) => ({
    text: t.cue,
    sourceCue: t.cue,
    turnRole: "teacher" as const,
    partnerLine: t.partnerLine,
    partnerLineHint: t.partnerLineHint,
    translation: undefined,
    promptContext: undefined,
  }));
}

export function phrasesFromCues(cues: string[]): PhraseEntry[] {
  const out: PhraseEntry[] = [];
  for (const raw of cues) {
    if (!raw) continue;
    const parts = raw
      .split(/(?<=[.!?])\s+/)
      .flatMap((part) => {
        const words = part.split(/\s+/).filter(Boolean);
        if (words.length <= MAX_PHRASE_WORDS) return [part];
        return part.split(SPLIT_RE).filter((p) => p.split(/\s+/).filter(Boolean).length >= 2);
      })
      .map((p) => cleanSpoken(p))
      .filter((p) => p && p.split(/\s+/).filter(Boolean).length >= 2);
    for (const text of parts) {
      out.push({ text, sourceCue: raw });
    }
  }
  const seen = new Set<string>();
  const deduped: PhraseEntry[] = [];
  for (const entry of out) {
    const key = normalizeForCompare(entry.text);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
  }
  return deduped.slice(0, 8);
}
