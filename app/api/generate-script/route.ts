import { NextResponse } from "next/server";
import type { TopicId } from "@/lib/topics";
import { topicById } from "@/lib/topics";
import { langName } from "@/lib/languages";
import { staticScript } from "@/lib/static-scripts";

export async function POST(request: Request) {
  const body = await request.json();
  const {
    topic,
    targetLanguage,
    partnerName,
    recorderName,
    customPrompt,
  } = body as {
    topic: TopicId;
    targetLanguage: string;
    partnerName: string;
    recorderName?: string;
    customPrompt?: string;
  };

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const lang = langName(targetLanguage);
  const t = topicById(topic);
  const topicLabel = t?.label ?? topic;
  const hint = t?.promptHint;

  if (!apiKey) {
    return NextResponse.json({
      lines: staticScript(topic, targetLanguage, partnerName),
      source: "template",
    });
  }

  const extraPrompt = customPrompt?.trim()
    ? `The recorder added this note about what they want to say: "${customPrompt.trim()}". Incorporate it.`
    : "";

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
        messages: [
          {
            role: "user",
            content: `You write short, warm scripts for a couple's language-exchange video lesson.
Recorder: ${recorderName ?? "Partner"}
Speaking to: ${partnerName}
Target language for the lines: ${lang}
Topic: ${topicLabel}${hint ? ` — ${hint}` : ""}
${extraPrompt}

Return ONLY a JSON array of 4-5 short sentences (strings) the recorder should say on camera.
Each sentence should be natural, romantic-but-wholesome, 8-18 words, in ${lang} if possible with an English gloss in parentheses when not fully in ${lang}.
No markdown, no explanation.`,
          },
        ],
      }),
    });

    if (!res.ok) throw new Error(`Anthropic ${res.status}`);
    const data = await res.json();
    const text = data.content?.[0]?.text ?? "";
    const match = text.match(/\[[\s\S]*\]/);
    if (match) {
      const lines = JSON.parse(match[0]) as string[];
      if (Array.isArray(lines) && lines.length > 0) {
        return NextResponse.json({ lines: lines.slice(0, 6), source: "ai" });
      }
    }
    throw new Error("Could not parse AI response");
  } catch {
    return NextResponse.json({
      lines: staticScript(topic, targetLanguage, partnerName),
      source: "template",
    });
  }
}
