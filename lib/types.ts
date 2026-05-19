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

export interface Lesson {
  id: string;
  coupleId: string;
  topic: string;
  topicLabel: string;
  script: string[];
  /** Phrases segmented from script for drills (MVP — not from audio transcription). */
  phrases: string[];
  videoDataUrl: string;
  createdBy: string;
  createdByRole: CoupleRole;
  createdAt: string;
}

export interface UserCoupleState {
  memberId: string;
  session: CoupleSession;
}
