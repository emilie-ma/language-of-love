import { NextResponse } from "next/server";
import { scorePronunciation } from "@/lib/pronunciation-score";

interface Body {
  expectedPhrase?: string;
  transcript?: string;
  language?: string;
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const expectedPhrase = body.expectedPhrase?.trim() ?? "";
  const transcript = body.transcript?.trim() ?? "";
  const language = body.language?.trim() || "en";

  if (!expectedPhrase) {
    return NextResponse.json({ error: "expectedPhrase is required" }, { status: 400 });
  }

  const result = scorePronunciation(expectedPhrase, transcript, language);
  return NextResponse.json(result);
}
