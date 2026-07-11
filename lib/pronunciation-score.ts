import { isChineseLang } from "./chinese";
import { normalizeLangCode } from "./languages";
import { pinyin } from "pinyin-pro";

export interface PronunciationScoreBreakdown {
  overall: number;
  words: number;
  pronunciation: number;
  clarity: number;
  transcript: string;
  feedback: string;
}

const CJK = /[\u3400-\u9fff\uF900-\uFAFF\u3040-\u30ff\uac00-\ud7af]/;

function stripForCompare(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost,
      );
    }
  }
  return dp[m]![n]!;
}

function sequenceSimilarity(a: string, b: string): number {
  if (!a && !b) return 100;
  if (!a || !b) return 0;
  const dist = levenshtein(a, b);
  const maxLen = Math.max(a.length, b.length);
  return Math.round((1 - dist / maxLen) * 100);
}

function tokenOverlapScore(expected: string, transcript: string): number {
  const expTokens = expected.split(/\s+/).filter(Boolean);
  const gotTokens = transcript.split(/\s+/).filter(Boolean);
  if (!expTokens.length) return 0;
  if (!gotTokens.length) return 0;
  let hits = 0;
  const used = new Set<number>();
  for (const token of expTokens) {
    const idx = gotTokens.findIndex((t, i) => !used.has(i) && (t === token || levenshtein(t, token) <= 1));
    if (idx >= 0) {
      hits += 1;
      used.add(idx);
    }
  }
  return Math.round((hits / expTokens.length) * 100);
}

function cjkCharSimilarity(expected: string, transcript: string): number {
  const expChars = [...expected.replace(/\s/g, "")].filter((c) => CJK.test(c));
  const gotChars = [...transcript.replace(/\s/g, "")].filter((c) => CJK.test(c));
  if (!expChars.length) return sequenceSimilarity(expected, transcript);
  if (!gotChars.length) return 0;

  let hits = 0;
  const used = new Set<number>();
  for (const ch of expChars) {
    const idx = gotChars.findIndex((g, i) => !used.has(i) && g === ch);
    if (idx >= 0) {
      hits += 1;
      used.add(idx);
    }
  }
  const orderScore = sequenceSimilarity(expChars.join(""), gotChars.join(""));
  const coverage = Math.round((hits / expChars.length) * 100);
  return Math.round(coverage * 0.65 + orderScore * 0.35);
}

function extractToneNumbers(syllables: string[]): number[] {
  return syllables.map((s) => {
    const m = s.match(/([1-5])$/);
    return m ? Number(m[1]) : 0;
  });
}

function pinyinToneScore(expected: string, transcript: string): number {
  const expPy = pinyin(expected, { toneType: "num", type: "array" }) as string[];
  const gotPy = pinyin(transcript, { toneType: "num", type: "array" }) as string[];
  if (!expPy.length) return 0;
  if (!gotPy.length) return 0;

  const expTones = extractToneNumbers(expPy);
  const gotTones = extractToneNumbers(gotPy);
  const len = Math.min(expTones.length, gotTones.length);
  if (len === 0) return 0;

  let toneHits = 0;
  for (let i = 0; i < len; i++) {
    if (expTones[i] === gotTones[i]) toneHits += 1;
  }
  const toneScore = Math.round((toneHits / expTones.length) * 100);

  const expBare = expPy.map((s) => s.replace(/[1-5]/g, ""));
  const gotBare = gotPy.map((s) => s.replace(/[1-5]/g, ""));
  let syllableHits = 0;
  for (let i = 0; i < Math.min(expBare.length, gotBare.length); i++) {
    if (expBare[i] === gotBare[i]) syllableHits += 1;
  }
  const syllableScore = Math.round((syllableHits / expBare.length) * 100);

  return Math.round(toneScore * 0.55 + syllableScore * 0.45);
}

function clarityScore(transcript: string, expected: string): number {
  const got = transcript.trim();
  if (!got) return 0;
  const ratio = got.length / Math.max(expected.length, 1);
  if (ratio < 0.15) return 20;
  if (ratio < 0.35) return 45;
  if (ratio > 2.5) return 70;
  if (ratio >= 0.5 && ratio <= 1.8) return 100;
  return 85;
}

function feedbackForScore(overall: number, lang: string): string {
  const norm = normalizeLangCode(lang);
  if (overall >= 90) {
    if (isChineseLang(norm)) return "Excellent tones and clarity!";
    if (norm === "ru") return "Great pronunciation — clear and natural.";
    return "Excellent — very close to the target phrase.";
  }
  if (overall >= 75) {
    if (isChineseLang(norm)) return "Good job — watch a few tones next time.";
    if (norm === "ru") return "Solid — try stressing the key syllables.";
    return "Nice work — a little polish and you're there.";
  }
  if (overall >= 55) return "Getting there — listen once more, then retry.";
  if (overall >= 30) return "Keep practicing — match the phrase word by word.";
  return "Hard to hear — try again closer to the mic.";
}

/** Score how closely `transcript` matches `expectedPhrase` for the given language. */
export function scorePronunciation(
  expectedPhrase: string,
  transcript: string,
  language: string,
): PronunciationScoreBreakdown {
  const expected = expectedPhrase.trim();
  const rawTranscript = transcript.trim();
  const exp = stripForCompare(expected);
  const got = stripForCompare(rawTranscript);
  const normLang = normalizeLangCode(language);

  let words: number;
  let pronunciation: number;

  if (CJK.test(exp) || isChineseLang(normLang) || normLang === "ja" || normLang === "ko") {
    words = cjkCharSimilarity(exp, got);
    pronunciation = isChineseLang(normLang)
      ? pinyinToneScore(expected, rawTranscript)
      : words;
  } else {
    words = Math.round(sequenceSimilarity(exp, got) * 0.6 + tokenOverlapScore(exp, got) * 0.4);
    pronunciation = tokenOverlapScore(exp, got);
  }

  const clarity = clarityScore(rawTranscript, expected);
  const overall = Math.min(
    100,
    Math.max(0, Math.round(words * 0.5 + pronunciation * 0.3 + clarity * 0.2)),
  );

  return {
    overall,
    words,
    pronunciation,
    clarity,
    transcript: rawTranscript,
    feedback: feedbackForScore(overall, normLang),
  };
}
