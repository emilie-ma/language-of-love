import { segmentIndexForPhrase } from "./lesson-utils";
import type {
  ConversationRole,
  Lesson,
  LessonSegment,
  PhraseEntry,
  TranscriptSegment,
} from "./types";

export type DrillType = "learn" | "repeat" | "respond";

export interface PracticeDrill {
  type: DrillType;
  phrase: string;
  entry: PhraseEntry;
  phraseIndex: number;
  segment?: TranscriptSegment;
  segmentIndex?: number;
  promptContext?: string;
}

export function resolveTurnRole(
  entry: PhraseEntry,
  index: number,
  lesson: Lesson,
): ConversationRole {
  if (entry.turnRole) return entry.turnRole;
  if (lesson.conversationRoles?.[index]) return lesson.conversationRoles[index]!;
  return index % 2 === 0 ? "teacher" : "learner";
}

export function practiceTypeForRole(
  role: ConversationRole,
): "repeat" | "respond" {
  // Partner hears a question → answer back; hears a reply line → repeat it.
  return role === "teacher" ? "respond" : "repeat";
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

  return raw.map((entry, i, all) => {
    const turnRole = resolveTurnRole(entry, i, lesson);
    const prevText = i > 0 ? all[i - 1]?.text : undefined;
    return {
      ...entry,
      turnRole,
      promptContext:
        entry.promptContext ??
        (turnRole === "learner" && prevText ? prevText : undefined),
    };
  });
}

/** Every lesson: learn + repeat/respond for each phrase (partner watches recording). */
export function buildPracticeDrills(
  lesson: Lesson,
  segments: LessonSegment[] | null,
): PracticeDrill[] {
  const entries = entriesFor(lesson);
  const drills: PracticeDrill[] = [];

  entries.forEach((entry, i) => {
    const phrase = entry.text;
    const segmentIndex = segmentIndexForPhrase(i, segments, entries.length);
    const hasTimestamps = entry.startMs != null && entry.endMs != null;
    const segment: TranscriptSegment | undefined = hasTimestamps
      ? { text: phrase, startMs: entry.startMs!, endMs: entry.endMs! }
      : undefined;
    const role = resolveTurnRole(entry, i, lesson);
    const base = {
      phrase,
      entry,
      phraseIndex: i,
      segment,
      segmentIndex: segmentIndex ?? undefined,
      promptContext: entry.promptContext,
    };

    drills.push({ type: "learn", ...base });
    drills.push({
      type: practiceTypeForRole(role),
      ...base,
    });
  });

  return drills;
}

export function drillStepLabel(
  drill: PracticeDrill,
  phraseCount: number,
): string {
  if (drill.type === "learn") {
    return `Learn phrase ${drill.phraseIndex + 1} of ${phraseCount}`;
  }
  if (drill.type === "respond") {
    return `Answer phrase ${drill.phraseIndex + 1} of ${phraseCount}`;
  }
  return `Repeat phrase ${drill.phraseIndex + 1} of ${phraseCount}`;
}
