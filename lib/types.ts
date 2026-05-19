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

export type LessonKind = "video" | "starter";

export interface Lesson {
  id: string;
  coupleId: string;
  topic: string;
  topicLabel: string;
  script: string[];
  /** Phrases used for drills — derived from transcript when available, else script. */
  phrases: string[];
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
