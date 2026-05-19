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
  getStreak,
  inviteUrl,
  mergeLessons,
  saveCoupleLocal,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import type { Lesson } from "@/lib/types";

function HomeContent() {
  const { state } = useCouple();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [copied, setCopied] = useState(false);

  const me = state ? getMember(state) : null;
  const partner = state ? getPartner(state) : null;

  useEffect(() => {
    if (!state) return;
    const load = async () => {
      try {
        const [coupleRes, lessonsRes] = await Promise.all([
          fetch(`/api/couple?coupleId=${state.session.coupleId}`),
          fetch(`/api/lessons?coupleId=${state.session.coupleId}`),
        ]);
        const coupleData = await coupleRes.json();
        if (coupleData.session) {
          saveCoupleLocal({
            memberId: state.memberId,
            session: coupleData.session,
          });
        }
        const lessonsData = await lessonsRes.json();
        const merged = mergeLessons(
          state.session.coupleId,
          lessonsData.lessons ?? [],
        );
        setLessons(merged);
      } catch {
        setLessons(mergeLessons(state.session.coupleId, []));
      }
    };
    load();
  }, [state]);

  const recent = useMemo(() => lessons.slice(0, 2), [lessons]);
  const streak = useMemo(() => (typeof window === "undefined" ? 0 : getStreak()), []);

  if (!state || !me) return null;

  const code = state.session.inviteCode;
  const link = inviteUrl(code);

  return (
    <AppShell>
      <div className="page page-pad journal-page-bg" style={{ position: "relative" }}>
        {/* Floating invite chip — only while partner hasn't joined */}
        {!partner && (
          <div className="invite-chip" aria-label="Invite code">
            <code>{code}</code>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                } catch {
                  // ignore
                }
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              title={copied ? "Copied!" : "Copy invite link"}
              aria-label="Copy invite link"
            >
              {copied ? "✓" : "⧉"}
            </button>
          </div>
        )}

        {streak > 0 && <div className="streak-chip">🔥 {streak}</div>}

        <div className="journal-header">
          <div className="journal-eyebrow">Hi, {me.name}</div>
          <h1 className="journal-title">Today</h1>
        </div>

        <Link href="/record" className="cta-line">
          Send a lesson
        </Link>

        {recent.length > 0 && (
          <div className="journal-timeline" style={{ marginTop: 18 }}>
            {recent.map((l) => {
              const fromPartner = l.createdBy !== me.name;
              const progress = getLessonProgress(l.id);
              const status = fromPartner
                ? progress > 0
                  ? { kind: "played" as const, label: "Practiced" }
                  : {
                      kind: "new" as const,
                      label:
                        l.kind === "starter"
                          ? "New welcome lesson"
                          : "New · tap to practice",
                    }
                : {
                    kind: "waiting" as const,
                    label: `Waiting for ${partner?.name ?? "your partner"}`,
                  };
              return (
                <JournalRow key={l.id} lesson={l}>
                  <JournalCard lesson={l} status={status} />
                </JournalRow>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function HomePage() {
  return (
    <CoupleGuard>
      <HomeContent />
    </CoupleGuard>
  );
}
