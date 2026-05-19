export type CoupleRole = "starter" | "partner";

export interface CoupleMember {
  id: string;
  name: string;
  speaks: string;
  learning: string;
  role: CoupleRole;
}

export interface CoupleSession {
  coupleId: string;
  inviteCode: string;
  members: CoupleMember[];
  partnerEmail?: string;
  createdAt: string;
}

/**
 * Approximate timestamps for what the recorder actually said (vs the script).
 * Captured live from SpeechRecognition while MediaRecorder runs; timestamps are
 * relative to recording start (ms).
 */
export interface TranscriptSegment {
  text: string;
  startMs: number;
  endMs: number;
}

/**
 * Cleaned drill-ready phrase. Built from the live transcript when available,
 * else split from the on-screen cues that were shown during recording.
 */
export interface PhraseEntry {
  text: string;
  /** Approximate start time in the saved video (ms). Missing for cue-derived phrases. */
  startMs?: number;
  /** Approximate end time in the saved video (ms). */
  endMs?: number;
  /** Which teleprompter cue line (if any) this phrase came from. */
  sourceCue?: string;
  /** Translation into the partner's native language. Filled lazily by /practice. */
  translation?: string;
}

export type PhraseSource = "transcript" | "cues" | "script";

export type LessonKind = "video" | "starter";

export interface Lesson {
  id: string;
  coupleId: string;
  topic: string;
  topicLabel: string;
  script: string[];
  /** Cue lines that were on screen while recording — used as fallback for drills. */
  cues?: string[];
  /** Phrases used for drills — string-only mirror of phraseEntries (backward compat). */
  phrases: string[];
  /** Rich phrase data — drives the practice page when present. */
  phraseEntries?: PhraseEntry[];
  /** Which source we actually used to build `phrases` / `phraseEntries`. */
  phraseSource?: PhraseSource;
  /** Optional — starter lessons have no recording. */
  videoDataUrl?: string;
  /** Real spoken segments from the audio when SpeechRecognition was available. */
  transcript?: TranscriptSegment[];
  durationMs?: number;
  /** Optional note that surfaces in the partner's inbox. */
  notes?: string;
  /** Optional pre-computed translations (one per phrase, same order). */
  translations?: string[];
  /** Source language of the spoken phrases. */
  phraseLang?: string;
  /** Target gloss language for translations. */
  glossLang?: string;
  createdBy: string;
  createdByRole: CoupleRole;
  createdAt: string;
  /** `starter` marks the auto-generated welcome lesson. */
  kind?: LessonKind;
}

export interface UserCoupleState {
  memberId: string;
  session: CoupleSession;
}
