import { NextResponse } from "next/server";
import { applyHanziForLang, isChineseLang, normalizeChineseVariant } from "@/lib/chinese";
import { breakdownPhraseWords } from "@/lib/word-breakdown";
import type { ChineseVariant, WordBreakdown } from "@/lib/types";

interface Body {
  phrases?: string[];
  phrase?: string;
  spokenLang?: string;
  learnerNative?: string;
  chineseVariant?: ChineseVariant;
}

export async function POST(request: Request) {
  const body = (await request.json()) as Body;
  const spokenLang = body.spokenLang ?? "zh";
  const learnerNative = body.learnerNative ?? "en";
  const variant = normalizeChineseVariant(body.chineseVariant);

  const phraseList = Array.isArray(body.phrases)
    ? body.phrases
    : body.phrase
      ? [body.phrase]
      : [];

  if (!phraseList.length) {
    return NextResponse.json({ breakdowns: [] });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const breakdowns: WordBreakdown[][] = [];
  const phraseTranslations: (string | null)[] = [];
  let anyFromAI = false;

  for (const phrase of phraseList) {
    const result = await breakdownPhraseWords(
      phrase,
      spokenLang,
      learnerNative,
      variant,
      apiKey,
    );
    if (result.fromAI) anyFromAI = true;
    phraseTranslations.push(result.translation ?? null);
    breakdowns.push(
      result.words.map((w) => ({
        ...w,
        hanzi: isChineseLang(spokenLang)
          ? applyHanziForLang(w.hanzi, spokenLang, variant)
          : w.hanzi,
      })),
    );
  }

  return NextResponse.json({
    breakdowns,
    phraseTranslations,
    source: anyFromAI ? "ai" : "static",
  });
}
