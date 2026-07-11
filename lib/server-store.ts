import type { CoupleSession, Lesson } from "./types";

const COUPLE_PREFIX = "lol:couple:";
const INVITE_PREFIX = "lol:invite:";
const INVITE_USED_PREFIX = "lol:invite-used:";
const EMAIL_PREFIX = "lol:email:";
const COUPLE_IDS_KEY = "lol:couple-ids";
const LESSON_PREFIX = "lol:lesson:";
const LESSONS_LIST_PREFIX = "lol:lessons:";

export interface EmailAccountIndex {
  coupleId: string;
  memberId: string | null;
  role: "starter" | "partner";
}

interface MemoryStore {
  couples: Map<string, CoupleSession>;
  inviteIndex: Map<string, string>;
  inviteUsed: Set<string>;
  emailIndex: Map<string, EmailAccountIndex>;
  coupleIds: Set<string>;
  lessons: Map<string, Lesson>;
  lessonsByCouple: Map<string, string[]>;
}

declare global {
  // eslint-disable-next-line no-var
  var __lolStore: MemoryStore | undefined;
}

function memoryStore(): MemoryStore {
  if (!globalThis.__lolStore) {
    globalThis.__lolStore = {
      couples: new Map(),
      inviteIndex: new Map(),
      inviteUsed: new Set(),
      emailIndex: new Map(),
      coupleIds: new Set(),
      lessons: new Map(),
      lessonsByCouple: new Map(),
    };
  }
  return globalThis.__lolStore;
}

export function kvConfigured(): boolean {
  return Boolean(
    (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) ||
      (process.env.UPSTASH_REDIS_REST_URL &&
        process.env.UPSTASH_REDIS_REST_TOKEN),
  );
}

export function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

type KvClient = {
  get: <T>(key: string) => Promise<T | null>;
  set: (key: string, value: unknown) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
};

let kvClient: KvClient | null = null;

async function getKv(): Promise<KvClient> {
  if (kvClient) return kvClient;

  if (
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    const { Redis } = await import("@upstash/redis");
    kvClient = Redis.fromEnv();
    return kvClient;
  }

  const { kv } = await import("@vercel/kv");
  kvClient = kv;
  return kvClient;
}

function blobCodePath(code: string): string {
  return `couples/code/${code}.json`;
}

function blobIdPath(coupleId: string): string {
  return `couples/id/${coupleId}.json`;
}

function blobLessonPath(coupleId: string, lessonId: string): string {
  return `lessons/${coupleId}/${lessonId}.json`;
}

function blobLessonByIdPath(lessonId: string): string {
  return `lessons/id/${lessonId}.json`;
}

function blobLessonIndexPath(coupleId: string): string {
  return `lessons/${coupleId}/index.json`;
}

async function saveLessonBlob(lesson: Lesson): Promise<void> {
  if (!blobConfigured()) return;
  try {
    const { put } = await import("@vercel/blob");
    const body = JSON.stringify(lesson);
    const opts = {
      access: "public" as const,
      addRandomSuffix: false,
      contentType: "application/json",
    };
    await put(blobLessonPath(lesson.coupleId, lesson.id), body, opts);
    await put(blobLessonByIdPath(lesson.id), body, opts);
    const ids = await listLessonIdsFromBlob(lesson.coupleId);
    if (!ids.includes(lesson.id)) {
      await put(
        blobLessonIndexPath(lesson.coupleId),
        JSON.stringify([lesson.id, ...ids]),
        opts,
      );
    }
  } catch (err) {
    console.error("saveLessonBlob failed:", err);
  }
}

async function listLessonIdsFromBlob(coupleId: string): Promise<string[]> {
  if (!blobConfigured()) return [];
  const { head } = await import("@vercel/blob");
  try {
    const meta = await head(blobLessonIndexPath(coupleId));
    const res = await fetch(meta.url, { cache: "no-store" });
    if (!res.ok) return [];
    const parsed = (await res.json()) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

async function getLessonBlob(
  coupleId: string,
  lessonId: string,
): Promise<Lesson | undefined> {
  if (!blobConfigured()) return undefined;
  const { head } = await import("@vercel/blob");
  try {
    const meta = await head(blobLessonPath(coupleId, lessonId));
    const res = await fetch(meta.url, { cache: "no-store" });
    if (!res.ok) return undefined;
    return (await res.json()) as Lesson;
  } catch {
    return undefined;
  }
}

async function listLessonsFromBlob(coupleId: string): Promise<Lesson[]> {
  const ids = await listLessonIdsFromBlob(coupleId);
  const lessons = await Promise.all(
    ids.map((id) => getLessonBlob(coupleId, id)),
  );
  return lessons.filter((l): l is Lesson => Boolean(l));
}

async function saveCoupleBlob(session: CoupleSession): Promise<void> {
  if (!blobConfigured()) return;
  try {
    const { put } = await import("@vercel/blob");
    const body = JSON.stringify(session);
    await Promise.all([
      put(blobCodePath(session.inviteCode), body, {
        access: "public",
        addRandomSuffix: false,
        contentType: "application/json",
      }),
      put(blobIdPath(session.coupleId), body, {
        access: "public",
        addRandomSuffix: false,
        contentType: "application/json",
      }),
    ]);
  } catch (err) {
    console.error("saveCoupleBlob failed:", err);
  }
}

async function getCoupleBlobByCode(
  code: string,
): Promise<CoupleSession | undefined> {
  if (!blobConfigured()) return undefined;
  const { head } = await import("@vercel/blob");
  try {
    const meta = await head(blobCodePath(code));
    const res = await fetch(meta.url, { cache: "no-store" });
    if (!res.ok) return undefined;
    return (await res.json()) as CoupleSession;
  } catch {
    return undefined;
  }
}

async function getCoupleBlobById(
  coupleId: string,
): Promise<CoupleSession | undefined> {
  if (!blobConfigured()) return undefined;
  const { head } = await import("@vercel/blob");
  try {
    const meta = await head(blobIdPath(coupleId));
    const res = await fetch(meta.url, { cache: "no-store" });
    if (!res.ok) return undefined;
    return (await res.json()) as CoupleSession;
  } catch {
    return undefined;
  }
}

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase();
}

/** Retire a code from fast lookup (and optionally blob) after rotation. */
export async function removeInviteCodeFromIndex(
  code: string,
  options?: { keepBlob?: boolean },
): Promise<void> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) return;

  if (kvConfigured()) {
    try {
      const kv = await getKv();
      await kv.del(`${INVITE_PREFIX}${normalized}`);
    } catch (err) {
      console.error("KV removeInviteCodeFromIndex failed:", err);
    }
  }

  memoryStore().inviteIndex.delete(normalized);

  if (options?.keepBlob) return;

  if (blobConfigured()) {
    try {
      const { del } = await import("@vercel/blob");
      await del(blobCodePath(normalized));
    } catch (err) {
      console.error("removeInviteCode blob delete failed:", err);
    }
  }
}

/** Issue a fresh invite code and retire the previous one. */
export async function rotateInviteCode(
  session: CoupleSession,
): Promise<CoupleSession> {
  if (session.members.length >= 2) return session;

  const previousInviteCode = session.inviteCode;
  let inviteCode = generateInviteCode();
  while (await getCoupleByInvite(inviteCode)) {
    inviteCode = generateInviteCode();
  }

  const updated: CoupleSession = { ...session, inviteCode };
  await saveCouple(updated, { previousInviteCode });
  return updated;
}

export async function saveCouple(
  session: CoupleSession,
  options?: { previousInviteCode?: string },
): Promise<void> {
  const inviteCode = normalizeInviteCode(session.inviteCode);
  const normalized: CoupleSession = { ...session, inviteCode };
  const previousInviteCode = options?.previousInviteCode
    ? normalizeInviteCode(options.previousInviteCode)
    : undefined;

  if (previousInviteCode && previousInviteCode !== inviteCode) {
    await removeInviteCodeFromIndex(previousInviteCode);
  }

  let kvSaved = false;
  if (kvConfigured()) {
    try {
      const kv = await getKv();
      await kv.set(`${COUPLE_PREFIX}${normalized.coupleId}`, normalized);
      await kv.set(`${INVITE_PREFIX}${inviteCode}`, normalized.coupleId);
      kvSaved = true;
    } catch (err) {
      console.error("KV saveCouple failed:", err);
    }
  }

  if (!kvSaved) {
    const store = memoryStore();
    store.couples.set(normalized.coupleId, normalized);
    store.inviteIndex.set(inviteCode, normalized.coupleId);
  }

  await saveCoupleBlob(normalized);
  await indexCoupleEmails(normalized);
  await trackCoupleId(normalized.coupleId);
}

function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase();
}

async function trackCoupleId(coupleId: string): Promise<void> {
  memoryStore().coupleIds.add(coupleId);
  if (!kvConfigured()) return;
  try {
    const kv = await getKv();
    const existing = (await kv.get<string[]>(COUPLE_IDS_KEY)) ?? [];
    if (!existing.includes(coupleId)) {
      await kv.set(COUPLE_IDS_KEY, [coupleId, ...existing]);
    }
  } catch (err) {
    console.error("trackCoupleId failed:", err);
  }
}

export async function listAllCoupleIds(): Promise<string[]> {
  const ids = new Set<string>(memoryStore().coupleIds);
  if (kvConfigured()) {
    try {
      const kv = await getKv();
      const fromKv = (await kv.get<string[]>(COUPLE_IDS_KEY)) ?? [];
      for (const id of fromKv) ids.add(id);
    } catch (err) {
      console.error("listAllCoupleIds KV failed:", err);
    }
  }
  for (const id of memoryStore().couples.keys()) ids.add(id);
  return [...ids];
}

export async function indexCoupleEmails(session: CoupleSession): Promise<void> {
  const starter = session.members.find((m) => m.role === "starter");
  const partner = session.members.find((m) => m.role === "partner");

  if (session.starterEmail?.trim() && starter) {
    await setEmailAccountIndex(normalizeEmailKey(session.starterEmail), {
      coupleId: session.coupleId,
      memberId: starter.id,
      role: "starter",
    });
  }

  if (session.partnerEmail?.trim()) {
    await setEmailAccountIndex(normalizeEmailKey(session.partnerEmail), {
      coupleId: session.coupleId,
      memberId: partner?.id ?? null,
      role: "partner",
    });
  }
}

async function setEmailAccountIndex(
  email: string,
  index: EmailAccountIndex,
): Promise<void> {
  memoryStore().emailIndex.set(email, index);
  if (!kvConfigured()) return;
  try {
    const kv = await getKv();
    await kv.set(`${EMAIL_PREFIX}${email}`, index);
  } catch (err) {
    console.error("setEmailAccountIndex failed:", err);
  }
}

export async function getEmailAccountIndex(
  email: string,
): Promise<EmailAccountIndex | undefined> {
  const key = normalizeEmailKey(email);
  const fromMem = memoryStore().emailIndex.get(key);
  if (fromMem) return fromMem;

  if (!kvConfigured()) return undefined;
  try {
    const kv = await getKv();
    const index = await kv.get<EmailAccountIndex>(`${EMAIL_PREFIX}${key}`);
    return index ?? undefined;
  } catch (err) {
    console.error("getEmailAccountIndex failed:", err);
    return undefined;
  }
}

/** Mark invite code as used after a successful partner join. */
export async function markInviteCodeUsed(code: string): Promise<void> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) return;

  memoryStore().inviteUsed.add(normalized);

  if (kvConfigured()) {
    try {
      const kv = await getKv();
      await kv.set(`${INVITE_USED_PREFIX}${normalized}`, true);
    } catch (err) {
      console.error("markInviteCodeUsed KV failed:", err);
    }
  }
}

export async function isInviteCodeUsed(code: string): Promise<boolean> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) return false;
  if (memoryStore().inviteUsed.has(normalized)) return true;

  if (!kvConfigured()) return false;
  try {
    const kv = await getKv();
    return Boolean(await kv.get(`${INVITE_USED_PREFIX}${normalized}`));
  } catch {
    return false;
  }
}

export async function getCouple(
  coupleId: string,
): Promise<CoupleSession | undefined> {
  if (kvConfigured()) {
    try {
      const kv = await getKv();
      const session = await kv.get<CoupleSession>(`${COUPLE_PREFIX}${coupleId}`);
      if (session) return session;
    } catch (err) {
      console.error("KV getCouple failed:", err);
    }
  } else {
    const fromMem = memoryStore().couples.get(coupleId);
    if (fromMem) return fromMem;
  }
  return getCoupleBlobById(coupleId);
}

export async function getCoupleByInvite(
  code: string,
): Promise<CoupleSession | undefined> {
  const normalized = normalizeInviteCode(code);
  if (!normalized) return undefined;

  if (kvConfigured()) {
    try {
      const kv = await getKv();
      const coupleId = await kv.get<string>(`${INVITE_PREFIX}${normalized}`);
      if (coupleId) return getCouple(coupleId);
    } catch (err) {
      console.error("KV getCoupleByInvite failed:", err);
    }
  } else {
    const store = memoryStore();
    const id = store.inviteIndex.get(normalized);
    if (id) {
      const fromMem = store.couples.get(id);
      if (fromMem) return fromMem;
    }
  }

  return getCoupleBlobByCode(normalized);
}

export async function saveLesson(lesson: Lesson): Promise<void> {
  let kvSaved = false;
  if (kvConfigured()) {
    try {
      const kv = await getKv();
      await kv.set(`${LESSON_PREFIX}${lesson.id}`, lesson);
      const listKey = `${LESSONS_LIST_PREFIX}${lesson.coupleId}`;
      const existing = (await kv.get<string[]>(listKey)) ?? [];
      if (!existing.includes(lesson.id)) {
        await kv.set(listKey, [lesson.id, ...existing]);
      }
      kvSaved = true;
    } catch (err) {
      console.error("KV saveLesson failed:", err);
    }
  }

  if (!kvSaved) {
    const store = memoryStore();
    store.lessons.set(lesson.id, lesson);
    const list = store.lessonsByCouple.get(lesson.coupleId) ?? [];
    if (!list.includes(lesson.id)) {
      list.unshift(lesson.id);
      store.lessonsByCouple.set(lesson.coupleId, list);
    }
  }

  await saveLessonBlob(lesson);
}

export async function deleteLesson(
  id: string,
  coupleId: string,
): Promise<void> {
  if (kvConfigured()) {
    try {
      const kv = await getKv();
      await kv.del(`${LESSON_PREFIX}${id}`);
      const listKey = `${LESSONS_LIST_PREFIX}${coupleId}`;
      const existing = (await kv.get<string[]>(listKey)) ?? [];
      await kv.set(
        listKey,
        existing.filter((lid) => lid !== id),
      );
    } catch (err) {
      console.error("KV deleteLesson failed:", err);
    }
  }
  const store = memoryStore();
  store.lessons.delete(id);
  const list = store.lessonsByCouple.get(coupleId) ?? [];
  store.lessonsByCouple.set(
    coupleId,
    list.filter((lid) => lid !== id),
  );
}

export async function getLesson(id: string): Promise<Lesson | undefined> {
  if (kvConfigured()) {
    try {
      const kv = await getKv();
      const lesson = await kv.get<Lesson>(`${LESSON_PREFIX}${id}`);
      if (lesson) return lesson;
    } catch (err) {
      console.error("KV getLesson failed:", err);
    }
  }

  const fromMemory = memoryStore().lessons.get(id);
  if (fromMemory) return fromMemory;

  if (blobConfigured()) {
    const { head } = await import("@vercel/blob");
    try {
      const meta = await head(blobLessonByIdPath(id));
      const res = await fetch(meta.url, { cache: "no-store" });
      if (res.ok) return (await res.json()) as Lesson;
    } catch {
      // fall through
    }
  }

  return undefined;
}

export async function listLessons(coupleId: string): Promise<Lesson[]> {
  const merged = new Map<string, Lesson>();

  if (kvConfigured()) {
    try {
      const kv = await getKv();
      const ids = (await kv.get<string[]>(`${LESSONS_LIST_PREFIX}${coupleId}`)) ?? [];
      const lessons = await Promise.all(
        ids.map((id) => kv.get<Lesson>(`${LESSON_PREFIX}${id}`)),
      );
      for (const lesson of lessons) {
        if (lesson) merged.set(lesson.id, lesson);
      }
    } catch (err) {
      console.error("KV listLessons failed:", err);
    }
  }

  const store = memoryStore();
  const memoryIds = store.lessonsByCouple.get(coupleId) ?? [];
  for (const id of memoryIds) {
    const lesson = store.lessons.get(id);
    if (lesson) merged.set(lesson.id, lesson);
  }

  for (const lesson of await listLessonsFromBlob(coupleId)) {
    merged.set(lesson.id, lesson);
  }

  return [...merged.values()];
}

export async function listLessonsByKind(
  coupleId: string,
  kind: NonNullable<Lesson["kind"]>,
): Promise<Lesson[]> {
  const lessons = await listLessons(coupleId);
  return lessons.filter((l) => l.kind === kind);
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 6-char code from an unambiguous charset (no 0/O/1/I). */
export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function persistenceConfigured(): boolean {
  return kvConfigured() || blobConfigured();
}

/** Test-only — clears in-memory couple/lesson maps between vitest cases. */
export function resetMemoryStoreForTests(): void {
  const store = globalThis.__lolStore;
  if (!store) return;
  store.couples.clear();
  store.inviteIndex.clear();
  store.inviteUsed.clear();
  store.emailIndex.clear();
  store.coupleIds.clear();
  store.lessons.clear();
  store.lessonsByCouple.clear();
}

// Uniqueness: callers must loop `while (await getCoupleByInvite(code))` before saveCouple.
// See POST /api/couple action "create".
