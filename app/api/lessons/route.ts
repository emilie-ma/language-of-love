import { NextResponse } from "next/server";
import type {
  CoupleRole,
  ConversationRole,
  ConversationTurnInput,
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
  phrasesFromConversationTurns,
  phrasesFromCues,
} from "@/lib/phrases";
import { scenarioLabel as scenarioLabelFor } from "@/lib/scenarios";
import { topicLabel } from "@/lib/topics";
import {
  generateId,
  getCouple,
  listLessons,
  saveLesson,
} from "@/lib/server-store";

/** Safety margin under Vercel's ~4.5MB request body cap. */
export const MAX_LESSON_BODY_BYTES = 4 * 1024 * 1024;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const coupleId = searchParams.get("coupleId");
  if (!coupleId) {
    return NextResponse.json({ error: "coupleId required" }, { status: 400 });
  }
  const memberId = searchParams.get("memberId")?.trim();
  let lessons = await listLessons(coupleId);
  if (memberId) {
    lessons = lessons.filter(
      (l) => l.authorMemberId !== memberId && l.kind !== "starter",
    );
  } else {
    lessons = lessons.filter((l) => l.kind !== "starter");
  }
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
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const bytes = Number.parseInt(contentLength, 10);
    if (Number.isFinite(bytes) && bytes > MAX_LESSON_BODY_BYTES) {
      return NextResponse.json(
        { error: "Recording too large — try shorter clips or re-record." },
        { status: 413 },
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  const bodyBytes = JSON.stringify(body).length;
  if (bodyBytes > MAX_LESSON_BODY_BYTES) {
    return NextResponse.json(
      { error: "Recording too large — try shorter clips or re-record." },
      { status: 413 },
    );
  }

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
    scenarioId,
    scenarioLabel,
    conversationTurns,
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
    scenarioId?: string;
    scenarioLabel?: string;
    conversationTurns?: ConversationTurnInput[];
  };

  const couple = await getCouple(coupleId);
  if (!couple) {
    return NextResponse.json({ error: "Couple not found" }, { status: 404 });
  }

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

  if (!phraseEntries.length && conversationTurns?.length) {
    phraseEntries = phrasesFromConversationTurns(conversationTurns);
    if (phraseEntries.length) phraseSource = "cues";
  }

  if (!phraseEntries.length && cues && cues.length) {
    phraseEntries = phrasesFromCues(cues);
    if (phraseEntries.length) phraseSource = "cues";
  }

  // Attach conversation turn metadata when transcript overwrote entries.
  if (conversationTurns?.length && phraseEntries.length) {
    phraseEntries = phraseEntries.map((entry, i) => {
      const turn = conversationTurns[i];
      if (!turn) return entry;
      const hint = turn.hint?.trim();
      return {
        ...entry,
        turnRole: turn.role,
        partnerLine: turn.partnerLine,
        partnerLineHint: turn.partnerLineHint?.trim() || entry.partnerLineHint,
        promptContext: turn.promptContext,
        sourceCue: turn.cue,
        translation: hint || entry.translation,
      };
    });
  }

  if (!phraseEntries.length) {
    const fromScript = extractPhrases(script ?? []);
    phraseEntries = fromScript.map((text) => ({ text }));
    phraseSource = "script";
  }

  const phrases = phraseEntries.map((p) => p.text);
  const translationsFromHints = phraseEntries
    .map((p) => p.translation?.trim() ?? "")
    .filter(Boolean);
  const savedTranslations =
    translationsFromHints.length === phrases.length
      ? translationsFromHints
      : undefined;

  const computedDurationMs =
    normalizedSegments && normalizedSegments.length
      ? normalizedSegments.reduce((acc, s) => acc + (s.durationMs || 0), 0)
      : durationMs;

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

  const resolvedScenarioLabel =
    scenarioLabel?.trim() ||
    (scenarioId ? scenarioLabelFor(scenarioId) : undefined);

  const lesson: Lesson = {
    id: generateId("lesson"),
    coupleId,
    topic: scenarioId ?? topic,
    topicLabel:
      resolvedScenarioLabel ??
      (topic === "freeform"
        ? `${phrases.length} phrase${phrases.length === 1 ? "" : "s"}`
        : topicLabel(topic)),
    script: script ?? [],
    cues: cues?.length ? cues : undefined,
    phrases,
    phraseEntries,
    phraseSource,
    scenarioId: scenarioId ?? undefined,
    scenarioLabel: resolvedScenarioLabel,
    conversationRoles: conversationTurns?.map((t) => t.role),
    videoDataUrl: videoDataUrl ?? finalSegments?.[0]?.videoBase64,
    segments: finalSegments,
    transcript:
      cleanedTranscript ??
      (combinedTranscript?.length ? combinedTranscript : undefined),
    durationMs: computedDurationMs,
    notes: notes?.trim() || undefined,
    phraseLang,
    glossLang,
    translations: savedTranslations,
    cueSuggestion: cueSuggestion?.trim() || undefined,
    createdBy,
    authorMemberId: authorMemberId?.trim() || undefined,
    createdByRole,
    createdAt: new Date().toISOString(),
    kind: "video",
    chineseVariant:
      chineseVariant === "traditional" ? "traditional" : "simplified",
  };

  await saveLesson(lesson);
  return NextResponse.json({ lesson });
}
