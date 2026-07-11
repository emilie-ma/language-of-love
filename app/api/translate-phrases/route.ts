import { NextResponse } from "next/server";
import { staticTranslationForPhrase } from "@/lib/conversation-scripts";
import { langName } from "@/lib/languages";

interface Body {
  phrases: string[];
  fromLang: string;
  toLang: string;
}

function fallback(phrases: string[], staticHits: (string | null)[]): string[] {
  // No AI — use exact scripted translations where we have them, else nudge
  // the partner to ask their S/O.
  return phrases.map(
    (_, i) => staticHits[i] ?? "(ask your partner for the translation)",
  );
}

export async function POST(request: Request) {
  const body = (await request.json()) as Body;
  const { phrases, fromLang, toLang } = body;

  if (!Array.isArray(phrases) || phrases.length === 0) {
    return NextResponse.json({ translations: [] });
  }

  // Phrases from the static conversation scripts have exact human translations.
  const staticHits = phrases.map(
    (p) => staticTranslationForPhrase(p, toLang) ?? null,
  );
  if (staticHits.every((t) => t !== null)) {
    return NextResponse.json({ translations: staticHits, source: "static" });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || fromLang === toLang) {
    return NextResponse.json({
      translations:
        fromLang === toLang
          ? phrases.map((p) => p)
          : fallback(phrases, staticHits),
      source: "fallback",
    });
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
        max_tokens: 600,
        messages: [
          {
            role: "user",
            content: `Translate each ${langName(fromLang)} phrase below into ${langName(toLang)}. Keep them natural, conversational, and the same warmth.

Return ONLY a JSON array of strings, same length and order as input. No commentary.

Phrases:
${JSON.stringify(phrases)}`,
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}`);
    const data = await res.json();
    const text = data.content?.[0]?.text ?? "";
    const match = text.match(/\[[\s\S]*\]/);
    if (match) {
      const arr = JSON.parse(match[0]) as string[];
      if (Array.isArray(arr) && arr.length === phrases.length) {
        // Exact scripted translations still win over the AI's phrasing.
        const merged = arr.map((t, i) => staticHits[i] ?? t);
        return NextResponse.json({ translations: merged, source: "ai" });
      }
    }
    throw new Error("Bad translation payload");
  } catch {
    return NextResponse.json({
      translations: fallback(phrases, staticHits),
      source: "fallback",
    });
  }
}
