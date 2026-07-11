import { segmentIndexForPhrase } from "./lesson-utils";
import type {
  Lesson,
  LessonSegment,
  PhraseEntry,
  TranscriptSegment,
} from "./types";

export type DrillType = "speak";

export interface PracticeDrill {
  type: DrillType;
  /** What the partner said (sender prompt) — matches the video clip. */
  phrase: string;
  /** What the practicing partner should say back. */
  responsePhrase: string;
  entry: PhraseEntry;
  phraseIndex: number;
  segment?: TranscriptSegment;
  segmentIndex?: number;
}

export function entriesFor(lesson: Lesson): PhraseEntry[] {
  const segByText = new Map<string, TranscriptSegment>();
  for (const s of lesson.transcript ?? []) segByText.set(s.text, s);

  const raw =
    lesson.phraseEntries?.length
      ? lesson.phraseEntries
      : (lesson.phrases.length > 0 ? lesson.phrases : lesson.script).map(
          (text, i) => {
            const seg = segByText.get(text);
            const turnRole =
              lesson.conversationRoles?.[i] ??
              (i % 2 === 0 ? ("teacher" as const) : ("learner" as const));
            const source =
              lesson.phrases.length > 0 ? lesson.phrases : lesson.script;
            return {
              text,
              startMs: seg?.startMs,
              endMs: seg?.endMs,
              turnRole,
              promptContext:
                turnRole === "learner" && i > 0 ? source[i - 1] : undefined,
            } satisfies PhraseEntry;
          },
        );

  return raw.map((entry, i) => ({
    ...entry,
    turnRole: entry.turnRole ?? lesson.conversationRoles?.[i] ?? "teacher",
  }));
}

/** Sender prompts only — skip legacy learner lines from old lessons. */
export function senderEntriesFor(lesson: Lesson): PhraseEntry[] {
  const all = entriesFor(lesson);
  const senderOnly = all.filter((e) => e.turnRole !== "learner");
  const pick =
    senderOnly.length >= Math.min(4, all.length)
      ? senderOnly.slice(0, 4)
      : all.filter((_, i) => i % 2 === 0).slice(0, 4);

  return pick.map((entry, i) => {
    if (entry.partnerLine?.trim()) return entry;
    const idx = all.indexOf(entry);
    const next = idx >= 0 ? all[idx + 1] : undefined;
    const partnerLine =
      next?.turnRole === "learner" ? next.text : entry.partnerLine;
    return partnerLine ? { ...entry, partnerLine } : entry;
  });
}

/** One step per phrase: watch partner clip, study vocab, record your response. */
export function buildPracticeDrills(
  lesson: Lesson,
  segments: LessonSegment[] | null,
): PracticeDrill[] {
  const entries = senderEntriesFor(lesson);

  return entries.map((entry, i) => {
    const phrase = entry.text;
    const responsePhrase = entry.partnerLine?.trim() || phrase;
    const segmentIndex = segmentIndexForPhrase(i, segments, entries.length);
    const hasTimestamps = entry.startMs != null && entry.endMs != null;
    const segment: TranscriptSegment | undefined = hasTimestamps
      ? { text: phrase, startMs: entry.startMs!, endMs: entry.endMs! }
      : undefined;

    return {
      type: "speak",
      phrase,
      responsePhrase,
      entry,
      phraseIndex: i,
      segment,
      segmentIndex: segmentIndex ?? undefined,
    };
  });
}

export function drillStepLabel(
  drill: PracticeDrill,
  phraseCount: number,
): string {
  return `Phrase ${drill.phraseIndex + 1} of ${phraseCount}`;
}
