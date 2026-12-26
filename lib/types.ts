export type CoupleRole = "starter" | "partner";

/** Who speaks this line in a 4-turn situational conversation. */
export type ConversationRole = "teacher" | "learner";

/** One turn in a conversation script — used when generating cues and saving lessons. */
export interface ConversationTurnInput {
  role: ConversationRole;
  cue: string;
  hint: string;
  /** What the partner should say back — practiced separately, not recorded by sender. */
  partnerLine?: string;
  /** English gloss of partnerLine so the learner knows what they're saying. */
  partnerLineHint?: string;
  /** @deprecated Legacy learner turns — use partnerLine on teacher prompts instead. */
  promptContext?: string;
}

export interface CoupleMember {
  id: string;
  name: string;
  speaks: string;
  learning: string;
  role: CoupleRole;
  /** Compressed base64 data URL (image/jpeg|png|webp) for the member's profile photo. */
  avatarDataUrl?: string;
}

export interface CoupleSession {
  coupleId: string;
  inviteCode: string;
  members: CoupleMember[];
  /** Starter's email — collected at onboarding. */
  starterEmail?: string;
  partnerEmail?: string;
  /** Name the starter entered for their partner during onboarding. */
  partnerName?: string;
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
/** Word-level gloss for Mandarin practice drills. */
export interface WordBreakdown {
  gloss: string;
  hanzi: string;
  pinyin: string;
  startChar?: number;
  endChar?: number;
}

export type ChineseVariant = "simplified" | "traditional";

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
  /** Per-word glosses for Chinese lessons — cached after first fetch. */
  breakdown?: WordBreakdown[];
  /** Character set used when breakdown was generated. */
  chineseVariant?: ChineseVariant;
  /** teacher = sender prompt; learner = legacy — filtered out of new lessons. */
  turnRole?: ConversationRole;
  /** Expected partner response in the target language. */
  partnerLine?: string;
  /** English gloss of partnerLine so the learner knows what they're saying. */
  partnerLineHint?: string;
  /** @deprecated */
  promptContext?: string;
}

export type PhraseSource =
  | "transcript"
  | "transcript-resplit"
  | "cues"
  | "script";

export type LessonKind = "video" | "starter";

/**
 * One Snapchat-style recorded segment. Lessons can have one (legacy / single-clip)
 * or several (story-format). Segments are concatenated in `segments` order for
 * playback; transcript timestamps within a segment are relative to that
 * segment's own start.
 */
export interface LessonSegment {
  id: string;
  /** Base64 data URL for the segment video (used in transport + playback). */
  videoBase64: string;
  /** Recorded duration in ms for this segment. */
  durationMs: number;
  /** Optional thumbnail captured from the first frame. */
  thumbnailBase64?: string;
  /** Raw transcript chunks captured during this segment. */
  transcript?: TranscriptSegment[];
  /** MIME type when stored as a data URL (helps iOS pick file extension). */
  videoMime?: string;
}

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
  /** Optional — legacy single-clip lessons stored the full clip here. */
  videoDataUrl?: string;
  /** Story-format multi-segment recording. Prefer this over `videoDataUrl` when present. */
  segments?: LessonSegment[];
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
  /** Debug — the AI starter cue suggestion that was shown at recording time. */
  cueSuggestion?: string;
  createdBy: string;
  /** Member id of whoever recorded/sent the lesson — drives practice gating. */
  authorMemberId?: string;
  createdByRole: CoupleRole;
  createdAt: string;
  /** `starter` marks the auto-generated welcome lesson. */
  kind?: LessonKind;
  /** Simplified vs traditional hanzi for cues and breakdowns. */
  chineseVariant?: ChineseVariant;
  /** Practical scenario id (vacation, restaurant, …). */
  scenarioId?: string;
  scenarioLabel?: string;
  /** Role per phrase — teacher ask / learner answer. */
  conversationRoles?: ConversationRole[];
  /** ISO timestamp when the recipient finished practice. */
  practicedAt?: string;
  /** 0–100 practice completion for partial progress. */
  practiceProgress?: number;
}

export interface UserCoupleState {
  memberId: string;
  session: CoupleSession;
}
