/** MVP: segment script lines into drill phrases (not audio transcription). */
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
  const idx = Math.floor(words.length / 2);
  const answer = words[idx].replace(/[.,!?]/g, "");
  const blanked = words
    .map((w, i) => (i === idx ? "_____" : w))
    .join(" ");
  return { blanked, answer };
}
