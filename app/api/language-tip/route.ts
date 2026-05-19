import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        text: "Try responding with a question about their language or culture! It keeps the conversation flowing 💬",
      },
      { status: 200 },
    );
  }

  try {
    const body = await request.json();
    const { profileName, speaks, learning, lastMessage } = body as {
      profileName: string;
      speaks: string[];
      learning: string[];
      lastMessage?: string;
    };

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        messages: [
          {
            role: "user",
            content: `You are a warm language learning assistant in a conversation app like a language exchange chat. The user is chatting with ${profileName} who speaks ${speaks.join(" and ")} and is learning ${learning.join(" and ")}. The last message from ${profileName} was: "${lastMessage || "Hello!"}". Give a helpful, warm suggestion: 1) What did they say/mean? 2) A natural way to reply in English that continues conversation AND practices the target language. Keep it short, friendly, 2-3 sentences max. Use emojis sparingly.`,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Anthropic API error: ${res.status}`);
    }

    const data = await res.json();
    const text =
      data.content?.[0]?.text ||
      "Try asking them about their day in their language! 🌟";

    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({
      text: "Try responding with a question about their language or culture! It keeps the conversation flowing 💬",
    });
  }
}
