import type { Lesson, LessonSegment, UserCoupleState } from "./types";
import { getMember } from "./couple-client";

/** Drop bulky video payloads before persisting lessons in localStorage. */
export function stripLessonForCache(lesson: Lesson): Lesson {
  const stripped: Lesson = { ...lesson, videoDataUrl: undefined };
  if (stripped.segments?.length) {
    stripped.segments = stripped.segments.map((seg) => ({
      id: seg.id,
      durationMs: seg.durationMs,
      transcript: seg.transcript,
      videoMime: seg.videoMime,
      videoBase64: "",
      thumbnailBase64: undefined,
    }));
  }
  return stripped;
}

/** Auto-generated welcome lesson — hidden from inbox. */
export function isStarterLesson(lesson: Lesson): boolean {
  return lesson.kind === "starter" || lesson.topic === "starter";
}

/** True when the current member recorded / sent this lesson. */
export function isLessonAuthor(
  lesson: Lesson,
  state: UserCoupleState,
): boolean {
  const me = getMember(state);
  if (!me) return false;
  if (lesson.authorMemberId) return lesson.authorMemberId === me.id;
  return lesson.createdBy === me.name;
}

/** Partner should practice lessons they did not author. */
export function canPracticeLesson(
  lesson: Lesson,
  state: UserCoupleState,
): boolean {
  return !isLessonAuthor(lesson, state);
}

/** Inbox: lessons your partner sent for you to practice. */
export function inboxLessons(
  lessons: Lesson[],
  state: UserCoupleState,
): Lesson[] {
  return lessons.filter(
    (l) => !isStarterLesson(l) && canPracticeLesson(l, state),
  );
}

/**
 * Map a drill phrase index to a video segment when lessons use one clip per phrase.
 * Falls back to null when only legacy single-video + timestamps apply.
 */
export function segmentIndexForPhrase(
  phraseIndex: number,
  segments: LessonSegment[] | null | undefined,
  phraseCount: number,
): number | null {
  if (!segments?.length) return null;
  if (segments.length === phraseCount) {
    return Math.min(phraseIndex, segments.length - 1);
  }
  if (segments.length >= 1 && phraseCount <= segments.length) {
    return Math.min(phraseIndex, segments.length - 1);
  }
  return null;
}

export function lessonVideoSrc(lesson: Lesson): string | undefined {
  return (
    lesson.segments?.[0]?.videoBase64 ??
    lesson.videoDataUrl ??
    undefined
  );
}

/** Diary-style relative time: "this morning", "yesterday", "3d ago", etc. */
export function formatDiaryTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now);
  startToday.setHours(0, 0, 0, 0);
  const startYesterday = new Date(startToday);
  startYesterday.setDate(startToday.getDate() - 1);
  const hour = d.getHours();

  if (d >= startToday) {
    if (hour < 12) return "this morning";
    if (hour < 17) return "this afternoon";
    if (hour < 21) return "this evening";
    return "tonight";
  }
  if (d >= startYesterday) return "yesterday";

  const diffMs = now.getTime() - d.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function lessonExcerpt(lesson: Lesson, max = 72): string {
  if (lesson.notes?.trim()) {
    const n = lesson.notes.trim();
    return n.length > max ? n.slice(0, max - 1).trimEnd() + "…" : n;
  }
  const first =
    lesson.phrases?.[0] ??
    lesson.phraseEntries?.[0]?.text ??
    lesson.script?.[0] ??
    "";
  if (!first) {
    const n = lesson.phrases?.length ?? lesson.script?.length ?? 0;
    return n > 0 ? `${n} phrase${n === 1 ? "" : "s"}` : "";
  }
  return first.length > max ? first.slice(0, max - 1).trimEnd() + "…" : first;
}

export function practicedToday(iso: string | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

export type PracticeStatusKind =
  | "not_practiced"
  | "in_progress"
  | "practiced"
  | "practiced_today";

export function senderPracticeStatus(lesson: Lesson): {
  kind: PracticeStatusKind;
  label: string;
} {
  if (lesson.practicedAt) {
    if (practicedToday(lesson.practicedAt)) {
      return { kind: "practiced_today", label: "Practiced today" };
    }
    return { kind: "practiced", label: "Practiced" };
  }
  const progress = lesson.practiceProgress ?? 0;
  if (progress > 0 && progress < 100) {
    return { kind: "in_progress", label: "In progress" };
  }
  return { kind: "not_practiced", label: "Not practiced yet" };
}
