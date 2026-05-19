"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import CoupleGuard from "../components/CoupleGuard";
import RoleBanner from "../components/RoleBanner";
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

  const starterLesson = useMemo(
    () => lessons.find((l) => l.kind === "starter"),
    [lessons],
  );
  const showStarterCta =
    me &&
    starterLesson &&
    starterLesson.createdBy !== me.name &&
    getLessonProgress(starterLesson.id) === 0;

  if (!state || !me) return null;

  const pendingForMe = lessons.filter(
    (l) => l.createdBy !== me.name && getLessonProgress(l.id) === 0,
  ).length;
  const code = state.session.inviteCode;
  const link = inviteUrl(code);

  return (
    <AppShell>
      <div className="page page-pad">
        <div className="discover-header">
          <h1>
            Hi, <em>{me.name}</em> 💞
          </h1>
          <p>Your shared language journey</p>
        </div>

        <div className="streak-pill">🔥 {getStreak()} day streak</div>

        <RoleBanner state={state} />

        {showStarterCta && starterLesson && (
          <div className="starter-cta">
            <div className="starter-cta-emoji">💌</div>
            <div className="starter-cta-body">
              <strong>Your partner left you a first lesson</strong>
              <p>
                {starterLesson.createdBy} put together a tiny welcome while you
                join — try it out.
              </p>
              <Link
                href={`/practice/${starterLesson.id}`}
                className="cta-primary"
              >
                Open welcome lesson →
              </Link>
            </div>
          </div>
        )}

        {!partner && (
          <div className="invite-box">
            <div className="section-label">Waiting for partner</div>
            <div className="invite-code">{code}</div>
            <div className="invite-link">{link}</div>
            <button
              type="button"
              className="copy-btn"
              onClick={() => {
                navigator.clipboard.writeText(link);
                setCopied(true);
              }}
            >
              {copied ? "Copied!" : "Copy invite link"}
            </button>
          </div>
        )}

        <div className="hero-card">
          <h2>
            {partner
              ? `Send love in ${partner.learning === me.speaks ? "your" : "their"} language`
              : "Record your partner's first lesson"}
          </h2>
          <p>
            {partner
              ? `Open the camera and send a lesson — pick a topic, read the on-screen cues, and ${partner.name} gets drag-and-drop drills built from what you actually said.`
              : "While they join, open the camera and record a tiny lesson so they have something waiting beyond the auto welcome."}
          </p>
          <div className="cta-row">
            <Link href="/record" className="cta-primary">
              Open the camera 🎥
            </Link>
            <Link href="/lessons" className="cta-secondary">
              {pendingForMe > 0
                ? `${pendingForMe} new lesson${pendingForMe > 1 ? "s" : ""} for you`
                : "View all lessons"}
            </Link>
          </div>
        </div>

        {lessons.length > 0 && (
          <>
            <div className="section-header" style={{ paddingTop: 8 }}>
              <h1 style={{ fontSize: 20 }}>Recent</h1>
            </div>
            {lessons.slice(0, 3).map((l) => (
              <div key={l.id} className="lesson-card">
                <h3>
                  {l.kind === "starter" ? "💌 " : ""}
                  {l.topicLabel}
                </h3>
                <div className="lesson-meta">
                  From {l.createdBy} · {l.phrases.length} phrases
                </div>
                <div className="lesson-actions">
                  {l.createdBy !== me.name ? (
                    <Link href={`/practice/${l.id}`} className="btn-practice">
                      Practice
                    </Link>
                  ) : (
                    <span className="btn-watch">Sent ✓</span>
                  )}
                </div>
              </div>
            ))}
          </>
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
