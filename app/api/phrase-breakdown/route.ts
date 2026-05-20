import { NextResponse } from "next/server";
import { applyHanziForLang, isChineseLang, normalizeChineseVariant } from "@/lib/chinese";
import { breakdownPhrase } from "@/lib/chinese-breakdown";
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

  if (!isChineseLang(spokenLang)) {
    return NextResponse.json({
      breakdowns: phraseList.map(() => [] as WordBreakdown[]),
      source: "skipped",
    });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const breakdowns: WordBreakdown[][] = [];

  for (const phrase of phraseList) {
    const words = await breakdownPhrase(
      phrase,
      spokenLang,
      learnerNative,
      variant,
      apiKey,
    );
    breakdowns.push(
      words.map((w) => ({
        ...w,
        hanzi: applyHanziForLang(w.hanzi, spokenLang, variant),
      })),
    );
  }

  return NextResponse.json({
    breakdowns,
    source: apiKey ? "ai" : "static",
  });
}
