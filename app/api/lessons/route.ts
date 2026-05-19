import { NextResponse } from "next/server";
import type {
  CoupleRole,
  Lesson,
  PhraseEntry,
  PhraseSource,
  TranscriptSegment,
} from "@/lib/types";
import {
  buildPhraseEntriesFromTranscript,
  extractPhrases,
  phrasesFromCues,
} from "@/lib/phrases";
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
    cues,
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
    cues?: string[];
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

  // Recording → practice pipeline:
  //   1. transcript (cleaned + merged + split + deduped) when available
  //   2. else cues that were on screen
  //   3. else fall back to whatever script lines we have
  let phraseEntries: PhraseEntry[] = [];
  let phraseSource: PhraseSource = "script";
  let cleanedTranscript: TranscriptSegment[] | undefined;

  if (transcript && transcript.length > 0) {
    phraseEntries = buildPhraseEntriesFromTranscript(transcript, cues);
    if (phraseEntries.length) {
      phraseSource = "transcript";
      cleanedTranscript = phraseEntries
        .filter((p) => p.startMs != null && p.endMs != null)
        .map((p) => ({
          text: p.text,
          startMs: p.startMs!,
          endMs: p.endMs!,
        }));
    }
  }

  if (!phraseEntries.length && cues && cues.length) {
    phraseEntries = phrasesFromCues(cues);
    if (phraseEntries.length) phraseSource = "cues";
  }

  if (!phraseEntries.length) {
    const fromScript = extractPhrases(script ?? []);
    phraseEntries = fromScript.map((text) => ({ text }));
    phraseSource = "script";
  }

  const phrases = phraseEntries.map((p) => p.text);

  const lesson: Lesson = {
    id: generateId("lesson"),
    coupleId,
    topic,
    topicLabel: topic === "freeform" ? "Freeform" : topicLabel(topic),
    script: script ?? [],
    cues: cues?.length ? cues : undefined,
    phrases,
    phraseEntries,
    phraseSource,
    videoDataUrl,
    transcript: cleanedTranscript ?? (transcript?.length ? transcript : undefined),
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
