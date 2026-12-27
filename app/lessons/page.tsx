"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import CoupleGuard from "../components/CoupleGuard";
import { AppIcon, Trash2 } from "../components/AppIcons";
import { JournalCard, JournalRow } from "../components/JournalCard";
import {
  getCachedLessons,
  getDefaultSpokenLang,
  getMember,
  getPartner,
  mergeLessons,
  reconcileSentLessonCount,
  removeLesson,
} from "@/lib/couple-client";
import { inboxLessons } from "@/lib/lesson-utils";
import { useCouple } from "@/lib/hooks";
import type { Lesson } from "@/lib/types";

interface Group {
  label: string;
  sortKey: number;
  items: Lesson[];
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function groupByDay(lessons: Lesson[]): Group[] {
  const today = startOfDay(new Date());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const map = new Map<string, Group>();
  for (const l of lessons) {
    const d = startOfDay(new Date(l.createdAt));
    let label: string;
    if (d.getTime() === today.getTime()) label = "Today";
    else if (d.getTime() === yesterday.getTime()) label = "Yesterday";
    else
      label = d.toLocaleDateString(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric",
      });
    const existing = map.get(label);
    if (existing) existing.items.push(l);
    else map.set(label, { label, sortKey: d.getTime(), items: [l] });
  }
  return [...map.values()].sort((a, b) => b.sortKey - a.sortKey);
}

function LessonsContent() {
  const { state } = useCouple();
  const searchParams = useSearchParams();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [sentToast, setSentToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const me = state ? getMember(state) : null;
  const partner = state ? getPartner(state) : null;

  useEffect(() => {
    if (searchParams.get("sent") === "1") {
      const name =
        searchParams.get("partner") ??
        partner?.name ??
        "your partner";
      setSentToast(`Sent to ${name} — they'll practice it in their lessons`);
      const t = window.setTimeout(() => setSentToast(null), 4000);
      return () => window.clearTimeout(t);
    }
  }, [searchParams, partner?.name]);

  const refreshLessons = useCallback(async () => {
    if (!state) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/lessons?coupleId=${state.session.coupleId}&memberId=${encodeURIComponent(state.memberId)}`,
      );
      const data = await res.json();
      const merged = mergeLessons(state.session.coupleId, data.lessons ?? []);
      setLessons(inboxLessons(merged, state));
      setErrorMessage(null);
      if (me) {
        reconcileSentLessonCount(
          state.session.coupleId,
          state.memberId,
          getDefaultSpokenLang(state),
          merged,
        );
      }
    } catch (e) {
      const cached = getCachedLessons(state.session.coupleId);
      const inbox = inboxLessons(cached, state);
      if (inbox.length) setLessons(inbox);
      setErrorMessage(
        e instanceof Error ? e.message : "Couldn't load lessons",
      );
    } finally {
      setLoading(false);
    }
  }, [state, me]);

  const deleteLesson = useCallback(
    async (lessonId: string) => {
      if (!state) return;
      setLessons((prev) => prev.filter((l) => l.id !== lessonId));
      setErrorMessage(null);
      removeLesson(state.session.coupleId, lessonId);
      try {
        await fetch(
          `/api/lessons/${encodeURIComponent(lessonId)}?coupleId=${encodeURIComponent(state.session.coupleId)}`,
          { method: "DELETE" },
        );
      } catch {
        // best-effort — already removed from local cache
      }
    },
    [state],
  );

  useEffect(() => {
    void refreshLessons();
    const onFocus = () => void refreshLessons();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshLessons]);

  const groups = useMemo(() => groupByDay(lessons), [lessons]);
  const pageTitle =
    lessons.length === 0 ? "Lessons" : (groups[0]?.label ?? "Lessons");

  if (!state || !me) return null;

  return (
    <AppShell>
      <div className="page page-pad journal-page-bg">
        {sentToast && (
          <div className="journal-sent-toast" role="status">
            {sentToast}
          </div>
        )}
        <div className="journal-header">
          <div className="journal-eyebrow">Lessons</div>
          <h1 className="journal-title">{pageTitle}</h1>
        </div>

        {lessons.length === 0 && !loading ? (
          errorMessage ? (
            <div className="journal-empty journal-error">
              <p className="journal-error-title">Couldn&apos;t load lessons</p>
              <p>{errorMessage}</p>
              <button
                type="button"
                className="journal-retry-btn"
                onClick={() => void refreshLessons()}
              >
                Try again
              </button>
            </div>
          ) : (
            <p className="journal-empty">
              Lessons from {partner?.name ?? "your partner"} will show up here
              when they send one for you to practice.
            </p>
          )
        ) : (
          groups.map((group, gi) => (
            <section key={group.label}>
              {gi > 0 && (
                <h2 className="journal-date-group">{group.label}</h2>
              )}
              <div className="journal-timeline">
                {group.items.map((l) => (
                  <JournalRow key={l.id} lesson={l}>
                    <div className="journal-row-actions">
                      <JournalCard
                        lesson={l}
                        role="recipient"
                        displayName={`From ${l.createdBy}`}
                        avatarDataUrl={partner?.avatarDataUrl}
                        href={`/practice/${l.id}`}
                      />
                      <button
                        type="button"
                        className="journal-delete-btn"
                        aria-label="Delete lesson"
                        onClick={() => void deleteLesson(l.id)}
                      >
                        <AppIcon icon={Trash2} size={18} className="app-icon-muted" />
                      </button>
                    </div>
                  </JournalRow>
                ))}
              </div>
            </section>
          ))
        )}

        <div className="journal-compose">
          <Link href="/record">
            <span className="compose-plus" aria-hidden>
              +
            </span>
            <span>Send a lesson</span>
          </Link>
        </div>
      </div>
    </AppShell>
  );
}

export default function LessonsPage() {
  return (
    <CoupleGuard>
      <Suspense
        fallback={
          <AppShell>
            <div className="page page-pad">
              <p>Loading lessons…</p>
            </div>
          </AppShell>
        }
      >
        <LessonsContent />
      </Suspense>
    </CoupleGuard>
  );
}
