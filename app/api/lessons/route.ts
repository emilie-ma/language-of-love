import { NextResponse } from "next/server";
import type {
  CoupleRole,
  Lesson,
  LessonSegment,
  PhraseEntry,
  PhraseSource,
  TranscriptSegment,
} from "@/lib/types";
import {
  buildPhraseEntriesByResplit,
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

interface IncomingSegment {
  id?: string;
  videoBase64?: string;
  durationMs?: number;
  thumbnailBase64?: string;
  transcript?: TranscriptSegment[];
}

export async function POST(request: Request) {
  const body = await request.json();
  const {
    coupleId,
    topic,
    script,
    cues,
    videoDataUrl,
    segments,
    transcript,
    durationMs,
    notes,
    phraseLang,
    glossLang,
    cueSuggestion,
    createdBy,
    authorMemberId,
    createdByRole,
    chineseVariant,
  } = body as {
    coupleId: string;
    topic: string;
    script: string[];
    cues?: string[];
    videoDataUrl?: string;
    segments?: IncomingSegment[];
    transcript?: TranscriptSegment[];
    durationMs?: number;
    notes?: string;
    phraseLang?: string;
    glossLang?: string;
    cueSuggestion?: string;
    createdBy: string;
    authorMemberId?: string;
    createdByRole: CoupleRole;
    chineseVariant?: "simplified" | "traditional";
  };

  const couple = getCouple(coupleId);
  if (!couple) {
    return NextResponse.json({ error: "Couple not found" }, { status: 404 });
  }

  // Concatenate per-segment transcripts (if any) into a single global timeline.
  // This is the same shape buildPhraseEntriesFromTranscript expects — each
  // segment already has its transcript re-based to global time on the client.
  let combinedTranscript: TranscriptSegment[] | undefined = transcript;
  let normalizedSegments: LessonSegment[] | undefined;
  if (Array.isArray(segments) && segments.length > 0) {
    normalizedSegments = segments
      .filter(
        (s): s is IncomingSegment & { videoBase64: string } =>
          typeof s.videoBase64 === "string" && s.videoBase64.length > 0,
      )
      .map((s, i) => ({
        id: s.id ?? `seg_${i}_${Math.random().toString(36).slice(2, 6)}`,
        videoBase64: s.videoBase64,
        durationMs: typeof s.durationMs === "number" ? s.durationMs : 0,
        thumbnailBase64: s.thumbnailBase64,
        transcript: Array.isArray(s.transcript) ? s.transcript : undefined,
      }));
    if (!combinedTranscript || combinedTranscript.length === 0) {
      combinedTranscript = normalizedSegments.flatMap(
        (s) => s.transcript ?? [],
      );
    }
  }

  // Recording → practice pipeline:
  //   1. transcript (cleaned + merged + split + deduped) when available
  //   2. transcript-resplit (re-split joined transcript text on punctuation) when (1) yields 0
  //   3. cues that were on screen
  //   4. script fallback
  let phraseEntries: PhraseEntry[] = [];
  let phraseSource: PhraseSource = "script";
  let cleanedTranscript: TranscriptSegment[] | undefined;

  if (combinedTranscript && combinedTranscript.length > 0) {
    phraseEntries = buildPhraseEntriesFromTranscript(combinedTranscript, cues);
    if (phraseEntries.length) {
      phraseSource = "transcript";
      cleanedTranscript = phraseEntries
        .filter((p) => p.startMs != null && p.endMs != null)
        .map((p) => ({
          text: p.text,
          startMs: p.startMs!,
          endMs: p.endMs!,
        }));
    } else {
      // Real audio but cleaning over-filtered it — re-split the raw transcript.
      const resplit = buildPhraseEntriesByResplit(combinedTranscript, cues);
      if (resplit.length) {
        phraseEntries = resplit;
        phraseSource = "transcript-resplit";
        cleanedTranscript = phraseEntries
          .filter((p) => p.startMs != null && p.endMs != null)
          .map((p) => ({
            text: p.text,
            startMs: p.startMs!,
            endMs: p.endMs!,
          }));
      }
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

  // Compute lesson duration. Prefer summed segment durations when present.
  const computedDurationMs =
    normalizedSegments && normalizedSegments.length
      ? normalizedSegments.reduce((acc, s) => acc + (s.durationMs || 0), 0)
      : durationMs;

  // For backward-compat: if the client passed a single videoDataUrl but no
  // segments, synthesize a one-element segments array so the practice page
  // can render the new story player uniformly.
  let finalSegments = normalizedSegments;
  if (!finalSegments && videoDataUrl) {
    finalSegments = [
      {
        id: `seg_legacy_${Math.random().toString(36).slice(2, 6)}`,
        videoBase64: videoDataUrl,
        durationMs: durationMs ?? 0,
        transcript: combinedTranscript ?? undefined,
      },
    ];
  }

  const lesson: Lesson = {
    id: generateId("lesson"),
    coupleId,
    topic,
    topicLabel:
      topic === "freeform"
        ? `${phrases.length} phrase${phrases.length === 1 ? "" : "s"}`
        : topicLabel(topic),
    script: script ?? [],
    cues: cues?.length ? cues : undefined,
    phrases,
    phraseEntries,
    phraseSource,
    videoDataUrl: videoDataUrl ?? finalSegments?.[0]?.videoBase64,
    segments: finalSegments,
    transcript:
      cleanedTranscript ??
      (combinedTranscript?.length ? combinedTranscript : undefined),
    durationMs: computedDurationMs,
    notes: notes?.trim() || undefined,
    phraseLang,
    glossLang,
    cueSuggestion: cueSuggestion?.trim() || undefined,
    createdBy,
    authorMemberId: authorMemberId?.trim() || undefined,
    createdByRole,
    createdAt: new Date().toISOString(),
    kind: "video",
    chineseVariant:
      chineseVariant === "traditional" ? "traditional" : "simplified",
  };

  saveLesson(lesson);
  return NextResponse.json({ lesson });
}
