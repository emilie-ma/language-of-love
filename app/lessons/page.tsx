"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import CoupleGuard from "../components/CoupleGuard";
import {
  getMember,
  mergeLessons,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import type { Lesson } from "@/lib/types";

function LessonsContent() {
  const { state } = useCouple();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);

  const me = state ? getMember(state) : null;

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

  if (!state || !me) return null;

  const fromPartner = lessons.filter((l) => l.createdBy !== me.name);
  const fromMe = lessons.filter((l) => l.createdBy === me.name);

  return (
    <AppShell>
      <div className="page page-pad">
        <div className="discover-header">
          <h1>
            Your <em>lessons</em>
          </h1>
          <p>Bite-sized videos from your partner</p>
        </div>

        {fromPartner.length === 0 && fromMe.length === 0 && (
          <p className="empty-state">
            No lessons yet. Ask your partner to record one, or send the first
            yourself!
          </p>
        )}

        {fromPartner.length > 0 && (
          <>
            <div className="section-label" style={{ padding: "8px 20px" }}>
              From partner
            </div>
            {fromPartner.map((l) => (
              <div key={l.id} className="lesson-card">
                <h3>
                  {l.topicLabel} {l.topic === "freeform" ? "✨" : ""}
                </h3>
                <div className="lesson-meta">
                  {new Date(l.createdAt).toLocaleDateString()} ·{" "}
                  {l.phrases.length} practice phrases
                </div>
                {playing === l.id && (
                  <video
                    src={l.videoDataUrl}
                    controls
                    className="video-preview"
                    style={{ marginTop: 12, borderRadius: 12 }}
                  />
                )}
                <div className="lesson-actions">
                  <button
                    type="button"
                    className="btn-watch"
                    onClick={() =>
                      setPlaying(playing === l.id ? null : l.id)
                    }
                  >
                    {playing === l.id ? "Hide" : "Play video"}
                  </button>
                  <Link href={`/practice/${l.id}`} className="btn-practice">
                    Practice drills
                  </Link>
                </div>
              </div>
            ))}
          </>
        )}

        {fromMe.length > 0 && (
          <>
            <div className="section-label" style={{ padding: "8px 20px" }}>
              You sent
            </div>
            {fromMe.map((l) => (
              <div key={l.id} className="lesson-card">
                <h3>{l.topicLabel}</h3>
                <div className="lesson-meta">
                  Sent {new Date(l.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </>
        )}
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
