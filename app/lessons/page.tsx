"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import CoupleGuard from "../components/CoupleGuard";
import { JournalCard, JournalRow } from "../components/JournalCard";
import {
  getMember,
  getPartner,
  mergeLessons,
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
    try {
      const res = await fetch(
        `/api/lessons?coupleId=${state.session.coupleId}&memberId=${encodeURIComponent(state.memberId)}`,
      );
      const data = await res.json();
      const merged = mergeLessons(state.session.coupleId, data.lessons ?? []);
      setLessons(inboxLessons(merged, state));
    } catch {
      const merged = mergeLessons(state.session.coupleId, []);
      setLessons(inboxLessons(merged, state));
    }
  }, [state]);

  useEffect(() => {
    refreshLessons();
  }, [refreshLessons]);

  const groups = useMemo(() => groupByDay(lessons), [lessons]);
  const firstGroupLabel = groups[0]?.label ?? "Today";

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
          <h1 className="journal-title">{firstGroupLabel}</h1>
        </div>

        {lessons.length === 0 ? (
          <p className="journal-empty">
            When {partner?.name ?? "your partner"} sends you a lesson, it&apos;ll
            show up here for you to practice.
          </p>
        ) : (
          groups.map((group, gi) => (
            <section key={group.label}>
              {gi > 0 && (
                <h2 className="journal-date-group">{group.label}</h2>
              )}
              <div className="journal-timeline">
                {group.items.map((l) => (
                  <JournalRow key={l.id} lesson={l}>
                    <JournalCard
                      lesson={l}
                      role="recipient"
                      displayName={`From ${l.createdBy}`}
                      href={`/practice/${l.id}`}
                    />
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
