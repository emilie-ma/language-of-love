import { NextResponse } from "next/server";
import { applyHanziForLang, normalizeChineseVariant, isChineseLang } from "@/lib/chinese";
import { langName } from "@/lib/languages";
import {
  type CueTone,
  buildCueAnthropicPrompt,
  pickStaticPhrase,
} from "@/lib/prompts";

interface Body {
  /** Language the recorder will speak on camera (on-screen cue). */
  partnerLearning: string;
  /** Recorder's native language (italic hint). */
  speakerNative: string;
  recentTopics?: string[];
  /** tender | conversational | playful — rotates on Surprise me */
  tone?: CueTone;
  style?: CueTone;
  chineseVariant?: "simplified" | "traditional";
}

interface Suggestion {
  cue: string;
  hint: string;
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    body = { partnerLearning: "en", speakerNative: "en" };
  }
  const { partnerLearning, speakerNative, recentTopics } = body;
  const partnerLearningCode = partnerLearning ?? "en";
  const speakerNativeCode = speakerNative ?? "en";
  const tone: CueTone =
    body.tone ?? body.style ?? "conversational";

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const chineseVariant = isChineseLang(partnerLearningCode)
    ? normalizeChineseVariant(body.chineseVariant)
    : undefined;

  if (!apiKey) {
    return NextResponse.json({
      ...pickStaticPhrase(
        partnerLearningCode,
        speakerNativeCode,
        tone,
        chineseVariant,
      ),
      source: "static",
      tone,
    });
  }

  const cueLang = langName(partnerLearningCode);
  const hintLang = langName(speakerNativeCode);
  const sameLang =
    partnerLearningCode.slice(0, 2).toLowerCase() ===
    speakerNativeCode.slice(0, 2).toLowerCase();

  const topicHint =
    recentTopics && recentTopics.length
      ? `Avoid repeating these recent themes: ${recentTopics.slice(0, 3).join(", ")}.`
      : "";

  const prompt = buildCueAnthropicPrompt({
    cueLang,
    hintLang,
    sameLang,
    tone,
    topicHint,
    chineseVariant,
  });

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
        max_tokens: 220,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}`);
    const data = await res.json();
    const text = data.content?.[0]?.text ?? "";
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]) as Suggestion;
      if (parsed.cue) {
        const variant = chineseVariant ?? "simplified";
        const hint = sameLang
          ? ""
          : applyHanziForLang(parsed.hint ?? "", speakerNativeCode, variant);
        return NextResponse.json({
          cue: applyHanziForLang(parsed.cue, partnerLearningCode, variant),
          hint,
          source: "ai",
          tone,
        });
      }
    }
    throw new Error("Bad cue payload");
  } catch {
    return NextResponse.json({
      ...pickStaticPhrase(
        partnerLearningCode,
        speakerNativeCode,
        tone,
        chineseVariant,
      ),
      source: "static",
      tone,
    });
  }
}
