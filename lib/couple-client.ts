"use client";

import { isChineseLang } from "./chinese";
import {
  chineseVariantFromLang,
  normalizeLangCode,
} from "./languages";
import { setChineseVariant } from "./chinese";
import { phraseKey as phraseKeyFromPrompts } from "./prompts";
import { stripLessonForCache } from "./lesson-utils";
import type { CoupleSession, Lesson, UserCoupleState } from "./types";

const SESSION_KEY = "lol_couple_session";
export const RECORD_SPOKEN_LANG_OVERRIDE_KEY = "record_spoken_lang_override";
const MEMBER_KEY = "lol_member_id";
const INVITE_TOKEN_KEY = "lol_invite_token";
const LESSONS_PREFIX = "lol_lessons_";
const STREAK_KEY = "lol_streak";
const PROGRESS_PREFIX = "lol_progress_";
const SENT_COUNT_PREFIX = "lol_sent_count_";
const LEGACY_SENT_COUNT_PREFIX = "lol_sent_count_"; // legacy: coupleId_memberId only

export function getStoredCouple(): UserCoupleState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const memberId = localStorage.getItem(MEMBER_KEY);
    if (!raw || !memberId) return null;
    const session = JSON.parse(raw) as CoupleSession;
    return { memberId, session };
  } catch {
    return null;
  }
}

export function saveCoupleLocal(
  state: UserCoupleState,
  inviteToken?: string | null,
): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
  localStorage.setItem(MEMBER_KEY, state.memberId);
  localStorage.removeItem(RECORD_SPOKEN_LANG_OVERRIDE_KEY);
  if (inviteToken?.trim()) {
    localStorage.setItem(INVITE_TOKEN_KEY, inviteToken.trim());
  }
}

export function getStoredInviteToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(INVITE_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearCoupleLocal(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(MEMBER_KEY);
  localStorage.removeItem(INVITE_TOKEN_KEY);
}

/** Clear session and return to onboarding — for testing / sign-out. */
export function logoutCouple(): void {
  // Wipe lesson cache for the current couple so stale inbox data doesn't bleed
  // into the next session on the same device (mirrors iOS SessionStore.clear).
  const stored = getStoredCouple();
  if (stored?.session.coupleId) {
    localStorage.removeItem(`${LESSONS_PREFIX}${stored.session.coupleId}`);
  }
  clearCoupleLocal();
  localStorage.removeItem(RECORD_SPOKEN_LANG_OVERRIDE_KEY);
}

export function getMember(state: UserCoupleState) {
  return state.session.members.find((m) => m.id === state.memberId);
}

export function getPartner(state: UserCoupleState) {
  return state.session.members.find((m) => m.id !== state.memberId);
}

/** Explicit record-page language override — set when user picks from the language sheet. */
export function getRecordSpokenLangOverride(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(RECORD_SPOKEN_LANG_OVERRIDE_KEY);
  } catch {
    return null;
  }
}

export function setRecordSpokenLangOverride(code: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(RECORD_SPOKEN_LANG_OVERRIDE_KEY, normalizeLangCode(code));
  const variant = chineseVariantFromLang(code);
  if (variant) setChineseVariant(variant);
}

/** Language the recorder speaks on camera — partner's learning language. */
export function getDefaultSpokenLang(state: UserCoupleState): string {
  const partner = getPartner(state);
  const me = getMember(state);
  if (partner?.learning) return normalizeLangCode(partner.learning);
  if (me?.speaks) return normalizeLangCode(me.speaks);
  return "en";
}

/** Resolved spoken language for /record: partner.learning, with optional zh variant override. */
export function getRecordSpokenLang(state: UserCoupleState): string {
  const expected = getDefaultSpokenLang(state);
  const override = getRecordSpokenLangOverride();
  if (!override) return expected;

  const normalizedOverride = normalizeLangCode(override);
  const normalizedExpected = normalizeLangCode(expected);
  if (normalizedOverride === normalizedExpected) return normalizedOverride;

  // Allow switching simplified ↔ traditional when teaching Mandarin.
  if (
    isChineseLang(normalizedExpected) &&
    isChineseLang(normalizedOverride)
  ) {
    return normalizedOverride;
  }

  return expected;
}

export function cacheLessons(coupleId: string, lessons: Lesson[]): void {
  if (typeof window === "undefined") return;
  const slim = lessons.map(stripLessonForCache);
  const key = `${LESSONS_PREFIX}${coupleId}`;
  try {
    localStorage.setItem(key, JSON.stringify(slim));
  } catch {
    try {
      localStorage.removeItem(key);
      localStorage.setItem(key, JSON.stringify(slim));
    } catch {
      // Quota still exceeded — skip cache; inbox loads from API.
    }
  }
}

export function getCachedLessons(coupleId: string): Lesson[] {
  try {
    const raw = localStorage.getItem(`${LESSONS_PREFIX}${coupleId}`);
    return raw ? (JSON.parse(raw) as Lesson[]) : [];
  } catch {
    return [];
  }
}

export function mergeLessons(coupleId: string, incoming: Lesson[]): Lesson[] {
  const cached = getCachedLessons(coupleId);
  const map = new Map<string, Lesson>();
  for (const l of [...cached, ...incoming]) map.set(l.id, l);
  const merged = [...map.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  cacheLessons(coupleId, merged);
  return merged;
}

export function removeLesson(coupleId: string, lessonId: string): void {
  const updated = getCachedLessons(coupleId).filter((l) => l.id !== lessonId);
  cacheLessons(coupleId, updated);
}

/** Re-export — mirrors iOS SessionStore.phraseKey / server phraseKey(). */
export function phraseKey(text: string): string {
  return phraseKeyFromPrompts(text);
}

function sentCountStorageKey(
  coupleId: string,
  memberId: string,
  language: string,
): string {
  return `${SENT_COUNT_PREFIX}${coupleId}_${memberId}_${normalizeLangCode(language)}`;
}

function legacySentCountStorageKey(coupleId: string, memberId: string): string {
  return `${LEGACY_SENT_COUNT_PREFIX}${coupleId}_${memberId}`;
}

/** Video lessons authored by this member in this teaching language. */
export function sentLessonCount(
  coupleId: string,
  memberId: string,
  language: string,
): number {
  if (typeof window === "undefined") return 0;
  const key = sentCountStorageKey(coupleId, memberId, language);
  const raw = localStorage.getItem(key);
  if (raw !== null) return parseInt(raw, 10) || 0;
  // Migrate the old un-scoped counter (pre language-scoping).
  const legacyKey = legacySentCountStorageKey(coupleId, memberId);
  const legacyRaw = localStorage.getItem(legacyKey);
  if (legacyRaw !== null) {
    const legacy = parseInt(legacyRaw, 10) || 0;
    localStorage.setItem(key, String(legacy));
    localStorage.removeItem(legacyKey);
    return legacy;
  }
  return 0;
}

export function incrementSentLessonCount(
  coupleId: string,
  memberId: string,
  language: string,
): void {
  const current = sentLessonCount(coupleId, memberId, language);
  localStorage.setItem(
    sentCountStorageKey(coupleId, memberId, language),
    String(current + 1),
  );
}

export function setSentLessonCount(
  count: number,
  coupleId: string,
  memberId: string,
  language: string,
): void {
  localStorage.setItem(
    sentCountStorageKey(coupleId, memberId, language),
    String(count),
  );
}

/** Reconcile local counter from server lessons (mirrors AppViewModel.refreshLessons). */
export function reconcileSentLessonCount(
  coupleId: string,
  memberId: string,
  language: string,
  lessons: Lesson[],
): void {
  const norm = normalizeLangCode(language);
  const authoredCount = lessons.filter((lesson) => {
    if (lesson.kind === "starter" || lesson.topic === "starter") return false;
    if (lesson.authorMemberId !== memberId) return false;
    if (lesson.phraseLang && normalizeLangCode(lesson.phraseLang) !== norm) {
      return false;
    }
    return true;
  }).length;
  const stored = sentLessonCount(coupleId, memberId, language);
  if (authoredCount > stored) {
    setSentLessonCount(authoredCount, coupleId, memberId, language);
  }
}

/**
 * phraseKey() values for cues already recorded in the given teaching language.
 * Scans every phrase source on each lesson (mirrors iOS SessionStore.usedCueKeys).
 */
export function usedCueKeys(
  coupleId: string,
  memberId: string,
  language: string,
): string[] {
  const norm = normalizeLangCode(language);
  const lessons = getCachedLessons(coupleId);
  const keys = new Set<string>();
  for (const lesson of lessons) {
    if (lesson.kind === "starter" || lesson.topic === "starter") continue;
    if (lesson.authorMemberId !== memberId) continue;
    if (
      lesson.phraseLang &&
      normalizeLangCode(lesson.phraseLang) !== norm
    ) {
      continue;
    }
    const texts: string[] = [
      ...(lesson.cues ?? []),
      ...(lesson.script ?? []),
      ...(lesson.phrases ?? []),
      ...(lesson.phraseEntries?.map((e) => e.text) ?? []),
    ];
    for (const phrase of texts) {
      const key = phraseKey(phrase);
      if (key) keys.add(key);
    }
  }
  return [...keys];
}

export function getStreak(): number {
  const n = localStorage.getItem(STREAK_KEY);
  return n ? parseInt(n, 10) : 0;
}

export function bumpStreak(): number {
  const next = getStreak() + 1;
  localStorage.setItem(STREAK_KEY, String(next));
  return next;
}

export function getLessonProgress(lessonId: string): number {
  const raw = localStorage.getItem(`${PROGRESS_PREFIX}${lessonId}`);
  return raw ? parseInt(raw, 10) : 0;
}

export function setLessonProgress(lessonId: string, step: number): void {
  localStorage.setItem(`${PROGRESS_PREFIX}${lessonId}`, String(step));
}

export function inviteUrl(code: string, token?: string | null): string {
  const normalized = code.trim().toUpperCase();
  const params = new URLSearchParams({ code: normalized });
  if (token?.trim()) params.set("token", token.trim());
  const path = `/join?${params.toString()}`;
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}
