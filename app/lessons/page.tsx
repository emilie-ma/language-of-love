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

function LessonCard({
  lesson,
  fromPartner,
  playing,
  onTogglePlay,
}: {
  lesson: Lesson;
  fromPartner: boolean;
  playing: boolean;
  onTogglePlay: () => void;
}) {
  const isStarter = lesson.kind === "starter";
  return (
    <div className={`lesson-card ${isStarter ? "starter" : ""}`}>
      <h3>
        {isStarter ? "💌 " : ""}
        {lesson.topicLabel} {lesson.topic === "freeform" ? "✨" : ""}
      </h3>
      <div className="lesson-meta">
        {isStarter
          ? "Auto-sent when your space was created"
          : `${new Date(lesson.createdAt).toLocaleDateString()} · ${lesson.phrases.length} practice phrases`}
      </div>
      {lesson.notes && <p className="lesson-note">“{lesson.notes}”</p>}
      {playing && lesson.videoDataUrl && (
        <video
          src={lesson.videoDataUrl}
          controls
          className="video-preview"
          style={{ marginTop: 12, borderRadius: 12 }}
        />
      )}
      <div className="lesson-actions">
        {lesson.videoDataUrl && (
          <button type="button" className="btn-watch" onClick={onTogglePlay}>
            {playing ? "Hide" : "Play video"}
          </button>
        )}
        {fromPartner && (
          <Link href={`/practice/${lesson.id}`} className="btn-practice">
            {isStarter ? "Try the welcome drills" : "Practice drills"}
          </Link>
        )}
      </div>
    </div>
  );
}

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
              <LessonCard
                key={l.id}
                lesson={l}
                fromPartner
                playing={playing === l.id}
                onTogglePlay={() =>
                  setPlaying(playing === l.id ? null : l.id)
                }
              />
            ))}
          </>
        )}

        {fromMe.length > 0 && (
          <>
            <div className="section-label" style={{ padding: "8px 20px" }}>
              You sent
            </div>
            {fromMe.map((l) => (
              <LessonCard
                key={l.id}
                lesson={l}
                fromPartner={false}
                playing={playing === l.id}
                onTogglePlay={() =>
                  setPlaying(playing === l.id ? null : l.id)
                }
              />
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
