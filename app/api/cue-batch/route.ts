import { NextResponse } from "next/server";
import { applyHanziForLang, isChineseLang, normalizeChineseVariant } from "@/lib/chinese";
import { langName } from "@/lib/languages";
import {
  LESSON_PHRASE_COUNT,
  type CueTone,
  buildCueBatchAnthropicPrompt,
  phraseKey,
  pickStaticBatch,
  pickStaticPhrase,
} from "@/lib/prompts";

interface Body {
  partnerLearning: string;
  speakerNative: string;
  count?: number;
  tones?: CueTone[];
  chineseVariant?: "simplified" | "traditional";
}

interface Suggestion {
  cue: string;
  hint: string;
  tone?: CueTone;
}

function normalizeBatch(
  raw: Suggestion[],
  partnerLearning: string,
  speakerNative: string,
  sameLang: boolean,
  chineseVariant: "simplified" | "traditional" | undefined,
  count: number,
): Suggestion[] {
  const variant = chineseVariant ?? "simplified";
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  let tenderCount = 0;

  for (const item of raw) {
    if (!item.cue || out.length >= count) continue;
    const key = phraseKey(item.cue);
    if (seen.has(key)) continue;
    const tone = item.tone ?? "conversational";
    if (tone === "tender") {
      if (tenderCount >= 1) continue;
      tenderCount += 1;
    }
    seen.add(key);
    out.push({
      cue: applyHanziForLang(item.cue, partnerLearning, variant),
      hint: sameLang
        ? ""
        : applyHanziForLang(item.hint ?? "", speakerNative, variant),
      tone,
    });
  }
  return out;
}

async function fetchBatchCues(
  apiKey: string,
  partnerLearning: string,
  speakerNative: string,
  count: number,
  chineseVariant?: "simplified" | "traditional",
): Promise<Suggestion[]> {
  const cueLang = langName(partnerLearning);
  const hintLang = langName(speakerNative);
  const sameLang =
    partnerLearning.slice(0, 2).toLowerCase() ===
    speakerNative.slice(0, 2).toLowerCase();

  const prompt = buildCueBatchAnthropicPrompt({
    cueLang,
    hintLang,
    sameLang,
    count,
    chineseVariant,
  });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 900,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}`);
  const data = await res.json();
  const text = data.content?.[0]?.text ?? "";
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error("Bad batch payload");
  const parsed = JSON.parse(match[0]) as Suggestion[];
  return normalizeBatch(
    parsed,
    partnerLearning,
    speakerNative,
    sameLang,
    chineseVariant,
    count,
  );
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    body = { partnerLearning: "en", speakerNative: "en" };
  }
  const partnerLearning = body.partnerLearning ?? "en";
  const speakerNative = body.speakerNative ?? "en";
  const count = Math.min(
    LESSON_PHRASE_COUNT,
    Math.max(1, body.count ?? LESSON_PHRASE_COUNT),
  );
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const chineseVariant = isChineseLang(partnerLearning)
    ? normalizeChineseVariant(body.chineseVariant)
    : undefined;

  let cues: Suggestion[] = [];
  let source: "ai" | "static" = "static";

  try {
    if (apiKey) {
      const aiCues = await fetchBatchCues(
        apiKey,
        partnerLearning,
        speakerNative,
        count,
        chineseVariant,
      );
      if (aiCues.length >= count) {
        cues = aiCues;
        source = "ai";
      } else {
        throw new Error("incomplete batch");
      }
    } else {
      throw new Error("no key");
    }
  } catch {
    cues = pickStaticBatch(
      partnerLearning,
      speakerNative,
      count,
      chineseVariant,
    );
    source = "static";
  }

  // Top up with static fallbacks if AI returned fewer than requested.
  const seen = cues.map((c) => phraseKey(c.cue));
  while (cues.length < count) {
    const extra = pickStaticPhrase(
      partnerLearning,
      speakerNative,
      undefined,
      chineseVariant,
      seen,
    );
    cues.push(extra);
    seen.push(phraseKey(extra.cue));
  }

  return NextResponse.json({
    cues: cues.slice(0, count),
    source,
  });
}
