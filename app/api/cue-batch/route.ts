import { NextResponse } from "next/server";
import { applyHanziForLang, isChineseLang, normalizeChineseVariant } from "@/lib/chinese";
import { langName } from "@/lib/languages";
import {
  LESSON_PHRASE_COUNT,
  type CueTone,
  buildCueAnthropicPrompt,
  nextTone,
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
}

async function fetchOneCue(
  apiKey: string,
  partnerLearning: string,
  speakerNative: string,
  tone: CueTone,
  exclude: string[],
  chineseVariant?: "simplified" | "traditional",
): Promise<Suggestion> {
  const cueLang = langName(partnerLearning);
  const hintLang = langName(speakerNative);
  const sameLang =
    partnerLearning.slice(0, 2).toLowerCase() ===
    speakerNative.slice(0, 2).toLowerCase();
  const topicHint =
    exclude.length > 0
      ? `Do not repeat or closely paraphrase these cues: ${exclude.slice(-6).join(" | ")}.`
      : "";

  const prompt = buildCueAnthropicPrompt({
    cueLang,
    hintLang,
    sameLang,
    tone,
    topicHint,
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
      max_tokens: 220,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}`);
  const data = await res.json();
  const text = data.content?.[0]?.text ?? "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Bad cue payload");
  const parsed = JSON.parse(match[0]) as Suggestion;
  if (!parsed.cue) throw new Error("Missing cue");
  const variant = chineseVariant ?? "simplified";
  return {
    cue: applyHanziForLang(parsed.cue, partnerLearning, variant),
    hint: sameLang
      ? ""
      : applyHanziForLang(parsed.hint ?? "", speakerNative, variant),
  };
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
  const cues: Suggestion[] = [];
  const seen: string[] = [];
  let tone: CueTone = body.tones?.[0] ?? "conversational";

  for (let i = 0; i < count; i++) {
    const requestedTone = body.tones?.[i] ?? tone;
    tone = requestedTone;
    try {
      if (apiKey) {
        const one = await fetchOneCue(
          apiKey,
          partnerLearning,
          speakerNative,
          requestedTone,
          seen,
          chineseVariant,
        );
        cues.push(one);
        seen.push(one.cue);
        tone = nextTone(requestedTone);
        continue;
      }
      throw new Error("no key");
    } catch {
      const fallback = pickStaticPhrase(
        partnerLearning,
        speakerNative,
        requestedTone,
        chineseVariant,
      );
      cues.push(fallback);
      seen.push(fallback.cue);
      tone = nextTone(requestedTone);
    }
  }

  return NextResponse.json({
    cues,
    source: apiKey ? "ai" : "static",
  });
}
