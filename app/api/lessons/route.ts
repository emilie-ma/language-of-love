import { NextResponse } from "next/server";
import type { CoupleRole, Lesson, TranscriptSegment } from "@/lib/types";
import { extractPhrases, extractPhrasesFromTranscript } from "@/lib/phrases";
import { topicLabel } from "@/lib/topics";
import {
  generateId,
  getCouple,
  listLessons,
  saveLesson,
} from "@/lib/server-store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const coupleId = searchParams.get("coupleId");
  if (!coupleId) {
    return NextResponse.json({ error: "coupleId required" }, { status: 400 });
  }
  const lessons = listLessons(coupleId);
  return NextResponse.json({ lessons });
}

export async function POST(request: Request) {
  const body = await request.json();
  const {
    coupleId,
    topic,
    script,
    videoDataUrl,
    transcript,
    durationMs,
    notes,
    phraseLang,
    glossLang,
    createdBy,
    createdByRole,
  } = body as {
    coupleId: string;
    topic: string;
    script: string[];
    videoDataUrl?: string;
    transcript?: TranscriptSegment[];
    durationMs?: number;
    notes?: string;
    phraseLang?: string;
    glossLang?: string;
    createdBy: string;
    createdByRole: CoupleRole;
  };

  const couple = getCouple(coupleId);
  if (!couple) {
    return NextResponse.json({ error: "Couple not found" }, { status: 404 });
  }

  // Prefer phrases derived from the *actual recording* when we have a transcript.
  let phrases: string[];
  let cleanedTranscript: TranscriptSegment[] | undefined;
  if (transcript && transcript.length > 0) {
    const extracted = extractPhrasesFromTranscript(transcript);
    phrases = extracted.phrases.length
      ? extracted.phrases
      : extractPhrases(script ?? []);
    cleanedTranscript = extracted.segments.length
      ? extracted.segments
      : transcript;
  } else {
    phrases = extractPhrases(script ?? []);
  }

  const lesson: Lesson = {
    id: generateId("lesson"),
    coupleId,
    topic,
    topicLabel: topic === "freeform" ? "Freeform" : topicLabel(topic),
    script: script ?? [],
    phrases,
    videoDataUrl,
    transcript: cleanedTranscript,
    durationMs,
    notes: notes?.trim() || undefined,
    phraseLang,
    glossLang,
    createdBy,
    createdByRole,
    createdAt: new Date().toISOString(),
    kind: "video",
  };

  saveLesson(lesson);
  return NextResponse.json({ lesson });
}
