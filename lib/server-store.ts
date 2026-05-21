import type { CoupleSession, Lesson } from "./types";

const COUPLE_PREFIX = "lol:couple:";
const INVITE_PREFIX = "lol:invite:";
const LESSON_PREFIX = "lol:lesson:";
const LESSONS_LIST_PREFIX = "lol:lessons:";

interface MemoryStore {
  couples: Map<string, CoupleSession>;
  inviteIndex: Map<string, string>;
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

async function saveCoupleBlob(session: CoupleSession): Promise<void> {
  if (!blobConfigured()) return;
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

export async function saveCouple(session: CoupleSession): Promise<void> {
  const inviteCode = normalizeInviteCode(session.inviteCode);
  const normalized: CoupleSession = { ...session, inviteCode };

  if (kvConfigured()) {
    const kv = await getKv();
    await kv.set(`${COUPLE_PREFIX}${normalized.coupleId}`, normalized);
    await kv.set(`${INVITE_PREFIX}${inviteCode}`, normalized.coupleId);
  } else {
    const store = memoryStore();
    store.couples.set(normalized.coupleId, normalized);
    store.inviteIndex.set(inviteCode, normalized.coupleId);
  }

  await saveCoupleBlob(normalized);
}

export async function getCouple(
  coupleId: string,
): Promise<CoupleSession | undefined> {
  if (kvConfigured()) {
    const kv = await getKv();
    const session = await kv.get<CoupleSession>(`${COUPLE_PREFIX}${coupleId}`);
    if (session) return session;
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
    const kv = await getKv();
    const coupleId = await kv.get<string>(`${INVITE_PREFIX}${normalized}`);
    if (coupleId) return getCouple(coupleId);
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
  if (kvConfigured()) {
    const kv = await getKv();
    await kv.set(`${LESSON_PREFIX}${lesson.id}`, lesson);
    const listKey = `${LESSONS_LIST_PREFIX}${lesson.coupleId}`;
    const existing = (await kv.get<string[]>(listKey)) ?? [];
    if (!existing.includes(lesson.id)) {
      await kv.set(listKey, [lesson.id, ...existing]);
    }
    return;
  }

  const store = memoryStore();
  store.lessons.set(lesson.id, lesson);
  const list = store.lessonsByCouple.get(lesson.coupleId) ?? [];
  if (!list.includes(lesson.id)) {
    list.unshift(lesson.id);
    store.lessonsByCouple.set(lesson.coupleId, list);
  }
}

export async function getLesson(id: string): Promise<Lesson | undefined> {
  if (kvConfigured()) {
    const kv = await getKv();
    const lesson = await kv.get<Lesson>(`${LESSON_PREFIX}${id}`);
    return lesson ?? undefined;
  }
  return memoryStore().lessons.get(id);
}

export async function listLessons(coupleId: string): Promise<Lesson[]> {
  if (kvConfigured()) {
    const kv = await getKv();
    const ids = (await kv.get<string[]>(`${LESSONS_LIST_PREFIX}${coupleId}`)) ?? [];
    const lessons = await Promise.all(
      ids.map((id) => kv.get<Lesson>(`${LESSON_PREFIX}${id}`)),
    );
    return lessons.filter((l): l is Lesson => Boolean(l));
  }

  const store = memoryStore();
  const ids = store.lessonsByCouple.get(coupleId) ?? [];
  return ids
    .map((id) => store.lessons.get(id))
    .filter((l): l is Lesson => Boolean(l));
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
  store.lessons.clear();
  store.lessonsByCouple.clear();
}

// Uniqueness: callers must loop `while (await getCoupleByInvite(code))` before saveCouple.
// See POST /api/couple action "create".
