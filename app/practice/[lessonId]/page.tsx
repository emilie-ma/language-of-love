"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import AppShell from "../../components/AppShell";
import CoupleGuard from "../../components/CoupleGuard";
import {
  bumpStreak,
  getCachedLessons,
  getLessonProgress,
  mergeLessons,
  setLessonProgress,
} from "@/lib/couple-client";
import { blankWord, pickDistractors } from "@/lib/phrases";
import { useCouple } from "@/lib/hooks";
import type { Lesson } from "@/lib/types";

type DrillType = "listen" | "blank" | "repeat";

interface Drill {
  type: DrillType;
  phrase: string;
  options?: string[];
  blanked?: string;
  answer?: string;
}

function buildDrills(lesson: Lesson): Drill[] {
  const phrases = lesson.phrases.length > 0 ? lesson.phrases : lesson.script;
  const drills: Drill[] = [];

  phrases.forEach((phrase, i) => {
    if (i % 3 === 0) {
      drills.push({
        type: "listen",
        phrase,
        options: shuffle([
          phrase,
          ...pickDistractors(phrase, phrases, 3),
        ]).slice(0, 4),
      });
    } else if (i % 3 === 1) {
      const { blanked, answer } = blankWord(phrase);
      drills.push({ type: "blank", phrase, blanked, answer });
    } else {
      drills.push({ type: "repeat", phrase });
    }
  });

  return drills.slice(0, Math.min(8, drills.length));
}

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

function PracticeContent() {
  const params = useParams();
  const router = useRouter();
  const lessonId = params.lessonId as string;
  const { state } = useCouple();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [step, setStep] = useState(0);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [blankInput, setBlankInput] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!state) return;
    const cached = getCachedLessons(state.session.coupleId).find(
      (l) => l.id === lessonId,
    );
    if (cached) {
      setLesson(cached);
      setStep(getLessonProgress(lessonId));
      return;
    }
    fetch(`/api/lessons/${lessonId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.lesson) {
          mergeLessons(state.session.coupleId, [data.lesson]);
          setLesson(data.lesson);
        }
      });
  }, [state, lessonId]);

  const drills = useMemo(
    () => (lesson ? buildDrills(lesson) : []),
    [lesson],
  );

  const current = drills[step];
  const progress = drills.length ? ((step + (done ? 1 : 0)) / drills.length) * 100 : 0;

  const advance = () => {
    setFeedback(null);
    setBlankInput("");
    if (step + 1 >= drills.length) {
      setDone(true);
      bumpStreak();
      setLessonProgress(lessonId, drills.length);
    } else {
      const next = step + 1;
      setStep(next);
      setLessonProgress(lessonId, next);
    }
  };

  const checkListen = (option: string) => {
    if (!current) return;
    if (option === current.phrase) {
      setFeedback("correct");
      setTimeout(advance, 600);
    } else setFeedback("wrong");
  };

  const checkBlank = () => {
    if (!current?.answer) return;
    const ok =
      blankInput.trim().toLowerCase() === current.answer.toLowerCase();
    if (ok) {
      setFeedback("correct");
      setTimeout(advance, 600);
    } else setFeedback("wrong");
  };

  if (!lesson) {
    return (
      <AppShell hideNav>
        <div className="loading-screen">
          <p>Loading lesson…</p>
        </div>
      </AppShell>
    );
  }

  if (done) {
    return (
      <AppShell>
        <div className="page page-pad practice-header">
          <h1>
            Lesson <em>complete!</em> 🎉
          </h1>
          <p>You practiced {drills.length} phrases from {lesson.createdBy}&apos;s video.</p>
          <p className="drill-note">
            Phrases were split from the script for this MVP — not transcribed from audio yet.
          </p>
          <Link href="/lessons" className="cta-primary" style={{ display: "block", marginTop: 20 }}>
            Back to lessons
          </Link>
          <Link href="/home" className="cta-secondary" style={{ display: "block", marginTop: 10 }}>
            Home
          </Link>
        </div>
      </AppShell>
    );
  }

  if (!current) {
    return (
      <AppShell>
        <div className="empty-state">No drills for this lesson.</div>
      </AppShell>
    );
  }

  return (
    <AppShell hideNav>
      <div className="page page-pad">
        <div className="practice-header">
          <button type="button" className="back-link" onClick={() => router.back()}>
            ← Back
          </button>
          <h1 style={{ fontSize: 22 }}>
            Practice <em>{lesson.topicLabel}</em>
          </h1>
          <p>From {lesson.createdBy}&apos;s recording</p>
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>

        <div className="drill-card">
          {current.type === "listen" && (
            <>
              <p className="drill-prompt">Listen & tap the phrase you heard</p>
              <div className="drill-phrase">{current.phrase}</div>
              <div className="option-grid">
                {current.options?.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`option-btn ${
                      feedback === "wrong" && opt !== current.phrase
                        ? ""
                        : feedback === "correct" && opt === current.phrase
                          ? "correct"
                          : ""
                    }`}
                    onClick={() => checkListen(opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </>
          )}

          {current.type === "blank" && (
            <>
              <div className="drill-prompt">Fill in the blank</div>
              <div className="drill-phrase">{current.blanked}</div>
              <input
                className="blank-input"
                placeholder="Missing word"
                value={blankInput}
                onChange={(e) => setBlankInput(e.target.value)}
              />
              <button type="button" className="onboarding-btn" onClick={checkBlank}>
                Check
              </button>
            </>
          )}

          {current.type === "repeat" && (
            <>
              <div className="drill-prompt">Repeat after your partner</div>
              <div className="drill-phrase">{current.phrase}</div>
              <p className="drill-note">Say it out loud, then continue.</p>
              <button type="button" className="onboarding-btn" onClick={advance}>
                I said it →
              </button>
            </>
          )}

          {feedback === "wrong" && (
            <p className="form-error" style={{ marginTop: 12 }}>
              Not quite — try again!
            </p>
          )}
        </div>

        <p className="drill-note" style={{ padding: "12px 20px" }}>
          Step {step + 1} of {drills.length}
        </p>
      </div>
    </AppShell>
  );
}

export default function PracticePage() {
  return (
    <CoupleGuard>
      <PracticeContent />
    </CoupleGuard>
  );
}
