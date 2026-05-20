import { NextResponse } from "next/server";
import type { TopicId } from "@/lib/topics";
import { topicById } from "@/lib/topics";
import { applyHanziForLang, isChineseLang, normalizeChineseVariant } from "@/lib/chinese";
import { langName } from "@/lib/languages";
import { staticScript } from "@/lib/static-scripts";
import type { ChineseVariant } from "@/lib/types";

type Mode = "script" | "cues";

function applyVariantToLines(
  lines: string[],
  targetLanguage: string,
  variant: ChineseVariant | undefined,
): string[] {
  if (!isChineseLang(targetLanguage) || !variant) return lines;
  return lines.map((line) =>
    applyHanziForLang(line, targetLanguage, variant),
  );
}

export async function POST(request: Request) {
  const body = await request.json();
  const {
    topic,
    targetLanguage,
    partnerName,
    recorderName,
    customPrompt,
    mode = "script",
    chineseVariant: rawVariant,
  } = body as {
    topic: TopicId;
    targetLanguage: string;
    partnerName: string;
    recorderName?: string;
    customPrompt?: string;
    mode?: Mode;
    chineseVariant?: ChineseVariant;
  };

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const lang = langName(targetLanguage);
  const t = topicById(topic);
  const topicLabel = t?.label ?? topic;
  const hint = t?.promptHint;
  const chineseVariant = isChineseLang(targetLanguage)
    ? normalizeChineseVariant(rawVariant)
    : undefined;

  const fallback = () => {
    const base = staticScript(topic, targetLanguage, partnerName);
    const lines = mode === "cues" ? base.slice(0, 5) : base;
    return applyVariantToLines(lines, targetLanguage, chineseVariant);
  };

  if (!apiKey) {
    return NextResponse.json({
      lines: fallback(),
      source: "template",
    });
  }

  const extraPrompt = customPrompt?.trim()
    ? `The recorder added this note about what they want to say: "${customPrompt.trim()}". Incorporate it.`
    : "";

  const chineseRule =
    chineseVariant === "traditional"
      ? "\n- Output ONLY Traditional Chinese characters (繁體) in every cue line."
      : chineseVariant === "simplified"
        ? "\n- Output ONLY Simplified Chinese characters (简体) in every cue line."
        : "";

  const promptForMode =
    mode === "cues"
      ? `You are writing short on-screen teleprompter cues for a couple's language-exchange video recording.
Recorder: ${recorderName ?? "Partner"}
Speaking to: ${partnerName}
Target language for the cues: ${lang}
Topic: ${topicLabel}${hint ? ` — ${hint}` : ""}
${extraPrompt}

Return ONLY a JSON array of exactly 4 cue lines (each 8-18 words, in ${lang}).
Mix ~40% tender romantic, ~40% everyday conversational check-ins ("How was your day?", "Did you eat lunch?"), ~20% playful planning.
Each cue is a complete natural sentence the recorder says on camera — not 3-4 word fragments.
No markdown, no explanation, no numbering.${chineseRule}`
      : `You write short, warm scripts for a couple's language-exchange video lesson.
Recorder: ${recorderName ?? "Partner"}
Speaking to: ${partnerName}
Target language for the lines: ${lang}
Topic: ${topicLabel}${hint ? ` — ${hint}` : ""}
${extraPrompt}

Return ONLY a JSON array of 4-5 short sentences (strings) the recorder should say on camera.
Each sentence should be natural, romantic-but-wholesome, 8-18 words, in ${lang} if possible with an English gloss in parentheses when not fully in ${lang}.
No markdown, no explanation.${chineseRule}`;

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
        max_tokens: 600,
        messages: [{ role: "user", content: promptForMode }],
      }),
    });

    if (!res.ok) throw new Error(`Anthropic ${res.status}`);
    const data = await res.json();
    const text = data.content?.[0]?.text ?? "";
    const match = text.match(/\[[\s\S]*\]/);
    if (match) {
      const lines = JSON.parse(match[0]) as string[];
      if (Array.isArray(lines) && lines.length > 0) {
        const sliced = lines.slice(0, mode === "cues" ? 5 : 6);
        return NextResponse.json({
          lines: applyVariantToLines(sliced, targetLanguage, chineseVariant),
          source: "ai",
        });
      }
    }
    throw new Error("Could not parse AI response");
  } catch {
    return NextResponse.json({
      lines: fallback(),
      source: "template",
    });
  }
}
