import type { CoupleSession, Lesson } from "./types";

interface Store {
  couples: Map<string, CoupleSession>;
  inviteIndex: Map<string, string>;
  lessons: Map<string, Lesson>;
  lessonsByCouple: Map<string, string[]>;
}

declare global {
  // eslint-disable-next-line no-var
  var __lolStore: Store | undefined;
}

function getStore(): Store {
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

export function saveCouple(session: CoupleSession): void {
  const store = getStore();
  store.couples.set(session.coupleId, session);
  store.inviteIndex.set(session.inviteCode.toUpperCase(), session.coupleId);
}

export function getCouple(coupleId: string): CoupleSession | undefined {
  return getStore().couples.get(coupleId);
}

export function getCoupleByInvite(code: string): CoupleSession | undefined {
  const id = getStore().inviteIndex.get(code.toUpperCase());
  if (!id) return undefined;
  return getCouple(id);
}

export function saveLesson(lesson: Lesson): void {
  const store = getStore();
  store.lessons.set(lesson.id, lesson);
  const list = store.lessonsByCouple.get(lesson.coupleId) ?? [];
  if (!list.includes(lesson.id)) {
    list.unshift(lesson.id);
    store.lessonsByCouple.set(lesson.coupleId, list);
  }
}

export function getLesson(id: string): Lesson | undefined {
  return getStore().lessons.get(id);
}

export function listLessons(coupleId: string): Lesson[] {
  const store = getStore();
  const ids = store.lessonsByCouple.get(coupleId) ?? [];
  return ids
    .map((id) => store.lessons.get(id))
    .filter((l): l is Lesson => Boolean(l));
}

export function listLessonsByKind(
  coupleId: string,
  kind: NonNullable<Lesson["kind"]>,
): Lesson[] {
  return listLessons(coupleId).filter((l) => l.kind === kind);
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
