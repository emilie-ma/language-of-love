import { langName } from "./languages";
import { isChineseLang, convertHanzi, type ChineseVariant } from "./chinese";
import { breakdownPhrase } from "./chinese-breakdown";
import { staticTranslationForPhrase } from "./conversation-scripts";
import {
  isPlaceholderGloss,
  staticGlossForWord,
  transliterateWord,
} from "./pronunciation";
import type { WordBreakdown } from "./types";

function buildGenericBreakdownPrompt(opts: {
  phrase: string;
  spokenLang: string;
  learnerNative: string;
}): string {
  const { phrase, spokenLang, learnerNative } = opts;
  const isRussian = langName(spokenLang).toLowerCase().includes("russian") || opts.spokenLang.startsWith("ru");
  const russianNote = isRussian
    ? `
RUSSIAN-SPECIFIC: Russian has idiomatic constructions that must be grouped as ONE chunk — do NOT split them:
  • "у [X] есть ..."  →  "[X] has / do [X] have" (Russian possession — "у вас есть" = "do you have", "у меня есть" = "I have")
  • "у [X] нет ..."   →  "[X] doesn't have / do [X] not have"
  • "не надо"         →  "no need to / don't"
  • "можно ли"        →  "is it possible / may I"
  • "как дела"        →  "how are things / how are you"
  • "до свидания"     →  "goodbye"
  • Any similar fixed expression where a literal word-by-word gloss would confuse a learner
When in doubt, group preposition + pronoun combinations that express a grammatical role together.
`
    : "";
  return `You are a ${langName(spokenLang)} language teacher making a phrase understandable for beginners.

Phrase: ${phrase}

GOAL: When a learner reads the ${langName(learnerNative)} glosses LEFT TO RIGHT, they should immediately understand the full sentence without needing any grammar knowledge.
${russianNote}
Return ONLY valid JSON — no markdown, no explanation:
{ "overallTranslation": string, "words": [ { "text": string, "gloss": string, "pronunciation": string } ] }

RULES:
0. "overallTranslation": a natural, idiomatic ${langName(learnerNative)} translation of the ENTIRE phrase. This must be correct and complete — e.g. "Do you have organic vegetables today?" not just individual word meanings.
1. "text": copy the word/chunk EXACTLY as it appears in the phrase (include attached punctuation).
2. "gloss": SHORT ${langName(learnerNative)} meaning of that chunk IN CONTEXT — not a dictionary definition.
   - Every chunk MUST have a non-empty gloss — no exceptions.
   - NEVER copy the ${langName(spokenLang)} text itself as the gloss.
   - NEVER use "…", "—", or empty string.
   - Prefer a gloss that makes the sentence obvious: e.g. for "у вас есть" write "do you have", not "at / by".
3. "pronunciation": stressed Latin phonetics learners can read aloud.
   - Japanese: Hepburn romaji with spaces between words (e.g. "watashi mo genki", "ima nani shiteru").
   - Korean: Revised Romanization. Arabic / Hindi / Thai / etc.: clear Latin phonetics.
   - Never leave pronunciation empty for non-Latin script.
4. Use 3–7 chunks. Merge grammatical constructions that act as one unit in ${langName(learnerNative)}.
   - Japanese: split into natural bunsetsu / words (particles can attach: 私も, 元気, 今, 何してる) — NEVER return the whole sentence as one chunk.
5. Every word in the phrase must appear in exactly one chunk.
6. SELF-CHECK before responding: every chunk has gloss + pronunciation; glosses left-to-right convey the sentence. If not, revise.`;
}

function tokenizeFallback(phrase: string, spokenLang: string): string[] {
  const trimmed = phrase.trim();
  if (!trimmed) return [];
  if (/\s/.test(trimmed)) return trimmed.split(/\s+/).filter(Boolean);
  return [trimmed];
}

function enrichFallbackWord(
  word: string,
  spokenLang: string,
  learnerNative: string,
): WordBreakdown {
  const gloss =
    staticGlossForWord(word, spokenLang) ||
    staticGlossForWord(word, learnerNative) ||
    "";
  if (!gloss && process.env.NODE_ENV !== "production") {
    console.warn(`[breakdown] No static gloss for "${word}" (${spokenLang})`);
  }
  const pronunciation = transliterateWord(word, spokenLang);
  return {
    gloss,
    hanzi: word,
    pinyin: pronunciation,
  };
}

interface BreakdownResult {
  words: WordBreakdown[];
  /** Full English translation of the original phrase (AI-provided). */
  translation?: string;
  fromAI: boolean;
}

/** Attempt a standalone translation of the whole phrase via Anthropic (no breakdown). */
async function translatePhrase(
  phrase: string,
  spokenLang: string,
  learnerNative: string,
  apiKey: string,
): Promise<string | undefined> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-20250514",
        max_tokens: 120,
        messages: [
          {
            role: "user",
            content: `Translate this ${langName(spokenLang)} phrase into natural ${langName(learnerNative)}. Return ONLY the translation, nothing else.\n\n${phrase}`,
          },
        ],
      }),
    });
    if (!res.ok) return undefined;
    const data = await res.json();
    return (data.content?.[0]?.text ?? "").trim() || undefined;
  } catch {
    return undefined;
  }
}

async function breakdownGenericPhrase(
  phrase: string,
  spokenLang: string,
  learnerNative: string,
  apiKey?: string,
): Promise<BreakdownResult> {
  const fallbackWords = () =>
    tokenizeFallback(phrase, spokenLang).map((word) =>
      enrichFallbackWord(word, spokenLang, learnerNative),
    );

  if (!apiKey) {
    return { words: fallbackWords(), fromAI: false };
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
      overallTranslation?: string;
      words?: { gloss?: string; text?: string; pronunciation?: string }[];
    };
    if (!Array.isArray(parsed.words) || !parsed.words.length) {
      throw new Error("Empty words");
    }
    const translation = parsed.overallTranslation?.trim() || undefined;
    const words = parsed.words.map((w) => {
      const wtext = w.text?.trim() ?? "";
      let gloss = w.gloss?.trim() ?? "";
      // Treat as bad if the AI returned the source-language word as the gloss
      const glossSameAsWord =
        gloss.toLowerCase().replace(/\W/gu, "") ===
        wtext.toLowerCase().replace(/\W/gu, "");
      if (isPlaceholderGloss(gloss) || glossSameAsWord) {
        gloss = staticGlossForWord(wtext, spokenLang) || "";
      }
      const pronunciation =
        w.pronunciation?.trim() || transliterateWord(wtext, spokenLang);
      return {
        gloss,
        hanzi: wtext,
        pinyin: pronunciation,
      };
    });
    return { words, translation, fromAI: true };
  } catch {
    // Full breakdown failed; try a standalone translation so the overall meaning still shows.
    const translation = await translatePhrase(phrase, spokenLang, learnerNative, apiKey);
    return { words: fallbackWords(), translation, fromAI: false };
  }
}

/** Word-by-word glosses for any lesson language (Chinese uses pinyin-aware path). */
export async function breakdownPhraseWords(
  phrase: string,
  spokenLang: string,
  learnerNative: string,
  chineseVariant: ChineseVariant = "simplified",
  apiKey?: string,
): Promise<BreakdownResult> {
  if (isChineseLang(spokenLang)) {
    const result = await breakdownPhrase(
      phrase,
      spokenLang,
      learnerNative,
      chineseVariant,
      apiKey,
    );
    return {
      words: result.words.map((w) => ({
        ...w,
        hanzi: convertHanzi(w.hanzi, chineseVariant),
      })),
      // Scripted phrases have exact human translations — prefer them as fallback.
      translation:
        result.translation ??
        staticTranslationForPhrase(phrase, learnerNative),
      fromAI: result.fromAI,
    };
  }
  return breakdownGenericPhrase(phrase, spokenLang, learnerNative, apiKey);
}
