"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import CoupleGuard from "../components/CoupleGuard";
import { JournalCard, JournalRow } from "../components/JournalCard";
import {
  getLessonProgress,
  getMember,
  getPartner,
  mergeLessons,
} from "@/lib/couple-client";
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
  // Items inside each group are already sorted desc by mergeLessons.
  return [...map.values()].sort((a, b) => b.sortKey - a.sortKey);
}

function statusForLesson(
  lesson: Lesson,
  fromPartner: boolean,
  partnerName: string | undefined,
) {
  if (fromPartner) {
    const progress = getLessonProgress(lesson.id);
    if (progress > 0) {
      return { kind: "played" as const, label: "Practiced" };
    }
    return {
      kind: "new" as const,
      label: lesson.kind === "starter" ? "New welcome lesson" : "New · tap to practice",
    };
  }
  return {
    kind: "waiting" as const,
    label: `Waiting for ${partnerName ?? "your partner"}`,
  };
}

function LessonsContent() {
  const { state } = useCouple();
  const [lessons, setLessons] = useState<Lesson[]>([]);

  const me = state ? getMember(state) : null;
  const partner = state ? getPartner(state) : null;

  useEffect(() => {
    if (!state) return;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/lessons?coupleId=${state.session.coupleId}`,
        );
        const data = await res.json();
        setLessons(mergeLessons(state.session.coupleId, data.lessons ?? []));
      } catch {
        setLessons(mergeLessons(state.session.coupleId, []));
      }
    };
    load();
  }, [state]);

  const groups = useMemo(() => groupByDay(lessons), [lessons]);
  const firstGroupLabel = groups[0]?.label ?? "Today";

  if (!state || !me) return null;

  return (
    <AppShell>
      <div className="page page-pad journal-page-bg">
        <div className="journal-header">
          <div className="journal-eyebrow">Lessons</div>
          <h1 className="journal-title">{firstGroupLabel}</h1>
        </div>

        {lessons.length === 0 ? (
          <p className="journal-empty">
            Nothing here yet — record a tiny clip and it&apos;ll land here for
            {partner ? ` ${partner.name}` : " your partner"}.
          </p>
        ) : (
          groups.map((group, gi) => (
            <section key={group.label}>
              {gi > 0 && (
                <h2 className="journal-date-group">{group.label}</h2>
              )}
              <div className="journal-timeline">
                {group.items.map((l) => {
                  const fromPartner = l.createdBy !== me.name;
                  const status = statusForLesson(
                    l,
                    fromPartner,
                    partner?.name,
                  );
                  return (
                    <JournalRow key={l.id} lesson={l}>
                      <JournalCard lesson={l} status={status} />
                    </JournalRow>
                  );
                })}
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
      <LessonsContent />
    </CoupleGuard>
  );
}
