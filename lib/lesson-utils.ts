import type { Lesson, LessonSegment, UserCoupleState } from "./types";
import { getMember } from "./couple-client";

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
