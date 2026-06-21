import { langName } from "./languages";
import { isChineseLang, convertHanzi, type ChineseVariant } from "./chinese";
import { breakdownPhrase } from "./chinese-breakdown";
import type { WordBreakdown } from "./types";

function buildGenericBreakdownPrompt(opts: {
  phrase: string;
  spokenLang: string;
  learnerNative: string;
}): string {
  const { phrase, spokenLang, learnerNative } = opts;
  return `Segment this phrase into learner-friendly words for a language-exchange app.

Phrase (${langName(spokenLang)}): ${phrase}
Gloss language for "gloss" fields: ${langName(learnerNative)} — short labels like "excuse me", "hotel", "how".

Return ONLY JSON: { "words": [ { "gloss": string, "text": string } ] }
- "text" is the word/phrase chunk in ${langName(spokenLang)}.
- 2–8 chunks typical; split naturally for learners.`;
}

async function breakdownGenericPhrase(
  phrase: string,
  spokenLang: string,
  learnerNative: string,
  apiKey?: string,
): Promise<WordBreakdown[]> {
  if (!apiKey) {
    return phrase
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => ({ gloss: "…", hanzi: word, pinyin: "" }));
  }
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 500,
        messages: [
          {
            role: "user",
            content: buildGenericBreakdownPrompt({
              phrase,
              spokenLang,
              learnerNative,
            }),
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}`);
    const data = await res.json();
    const text = data.content?.[0]?.text ?? "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Bad breakdown payload");
    const parsed = JSON.parse(match[0]) as {
      words?: { gloss?: string; text?: string }[];
    };
    if (!Array.isArray(parsed.words) || !parsed.words.length) {
      throw new Error("Empty words");
    }
    return parsed.words.map((w) => ({
      gloss: w.gloss ?? "",
      hanzi: w.text ?? "",
      pinyin: "",
    }));
  } catch {
    return phrase
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => ({ gloss: word, hanzi: word, pinyin: "" }));
  }
}

/** Word-by-word glosses for any lesson language (Chinese uses pinyin-aware path). */
export async function breakdownPhraseWords(
  phrase: string,
  spokenLang: string,
  learnerNative: string,
  chineseVariant: ChineseVariant = "simplified",
  apiKey?: string,
): Promise<WordBreakdown[]> {
  if (isChineseLang(spokenLang)) {
    const words = await breakdownPhrase(
      phrase,
      spokenLang,
      learnerNative,
      chineseVariant,
      apiKey,
    );
    return words.map((w) => ({
      ...w,
      hanzi: convertHanzi(w.hanzi, chineseVariant),
    }));
  }
  return breakdownGenericPhrase(phrase, spokenLang, learnerNative, apiKey);
}
