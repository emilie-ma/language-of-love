export const LESSON_PHRASE_MAX = 4;

/** Display phrase number while recording — committed segments + 1, capped at max. */
export function currentPhraseNumber(
  committedSegmentCount: number,
  maxPhrases = LESSON_PHRASE_MAX,
): number {
  return Math.min(maxPhrases, committedSegmentCount + 1);
}

/** 0-based cue queue slot for the next clip. */
export function phraseQueueIndex(committedSegmentCount: number): number {
  return committedSegmentCount;
}
