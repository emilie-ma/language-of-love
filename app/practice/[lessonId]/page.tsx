"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppShell from "../../components/AppShell";
import CoupleGuard from "../../components/CoupleGuard";
import {
  bumpStreak,
  getCachedLessons,
  getLessonProgress,
  mergeLessons,
  setLessonProgress,
} from "@/lib/couple-client";
import {
  blankWord,
  isCloseEnough,
  pickDistractors,
} from "@/lib/phrases";
import { useCouple } from "@/lib/hooks";
import type { Lesson, TranscriptSegment } from "@/lib/types";

type DrillType = "listen" | "blank" | "repeat" | "build" | "transcribe";

interface Drill {
  type: DrillType;
  phrase: string;
  segment?: TranscriptSegment;
  options?: string[];
  blanked?: string;
  answer?: string;
  /** Shuffled words for "build" drill. */
  chips?: string[];
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pickDrillType(
  i: number,
  hasAudio: boolean,
  wordCount: number,
): DrillType {
  // Mix drills so a short lesson still has variety. Audio-only drills
  // (transcribe) are skipped when we don't have transcript timestamps.
  const cycleWithAudio: DrillType[] = [
    "listen",
    "build",
    "blank",
    "transcribe",
    "repeat",
  ];
  const cycleNoAudio: DrillType[] = ["listen", "build", "blank", "repeat"];
  const cycle = hasAudio ? cycleWithAudio : cycleNoAudio;
  let choice = cycle[i % cycle.length];
  // "build" needs >=3 words to be interesting, "transcribe" >=2.
  if (choice === "build" && wordCount < 3) choice = "listen";
  if (choice === "transcribe" && wordCount < 2) choice = "repeat";
  return choice;
}

function buildDrills(lesson: Lesson): Drill[] {
  const hasAudio = Boolean(
    lesson.transcript?.length && lesson.videoDataUrl,
  );
  const segmentByPhrase = new Map<string, TranscriptSegment>();
  for (const s of lesson.transcript ?? []) segmentByPhrase.set(s.text, s);

  const phrases = lesson.phrases.length > 0 ? lesson.phrases : lesson.script;
  const pool = phrases;
  const drills: Drill[] = [];

  phrases.forEach((phrase, i) => {
    const wordCount = phrase.split(/\s+/).filter(Boolean).length;
    const type = pickDrillType(i, hasAudio, wordCount);
    const segment = segmentByPhrase.get(phrase);

    if (type === "listen") {
      drills.push({
        type,
        phrase,
        segment,
        options: shuffle([
          phrase,
          ...pickDistractors(phrase, pool, 3),
        ]).slice(0, 4),
      });
    } else if (type === "blank") {
      const { blanked, answer } = blankWord(phrase);
      drills.push({ type, phrase, segment, blanked, answer });
    } else if (type === "build") {
      const words = phrase.split(/\s+/).filter(Boolean);
      drills.push({ type, phrase, segment, chips: shuffle(words) });
    } else if (type === "transcribe") {
      drills.push({ type, phrase, segment });
    } else {
      drills.push({ type, phrase, segment });
    }
  });

  return drills.slice(0, Math.min(8, drills.length));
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
  const [transcribeInput, setTranscribeInput] = useState("");
  const [buildOrder, setBuildOrder] = useState<number[]>([]);
  const [done, setDone] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const [translations, setTranslations] = useState<string[] | null>(null);
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    if (!state) return;
    let cancelled = false;
    const load = async () => {
      const cached = getCachedLessons(state.session.coupleId).find(
        (l) => l.id === lessonId,
      );
      if (cached) {
        if (cancelled) return;
        setLesson(cached);
        setStep(getLessonProgress(lessonId));
        return;
      }
      try {
        const r = await fetch(`/api/lessons/${lessonId}`);
        const data = await r.json();
        if (cancelled) return;
        if (data.lesson) {
          mergeLessons(state.session.coupleId, [data.lesson]);
          setLesson(data.lesson);
          setStep(getLessonProgress(lessonId));
        }
      } catch {
        // ignore
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [state, lessonId]);

  const drills = useMemo(
    () => (lesson ? buildDrills(lesson) : []),
    [lesson],
  );

  const current = drills[step];

  const playSegment = useCallback(
    (segment?: TranscriptSegment) => {
      if (!segment || !videoRef.current) return;
      const v = videoRef.current;
      const startSec = segment.startMs / 1000;
      const endSec = segment.endMs / 1000;
      try {
        v.currentTime = Math.max(0, startSec - 0.05);
      } catch {
        // ignore
      }
      v.play().catch(() => undefined);
      if (stopTimerRef.current != null) {
        window.clearTimeout(stopTimerRef.current);
      }
      const remaining = Math.max(200, (endSec - startSec) * 1000 + 200);
      stopTimerRef.current = window.setTimeout(() => {
        v.pause();
        try {
          v.currentTime = startSec;
        } catch {
          // ignore
        }
      }, remaining);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (stopTimerRef.current != null) {
        window.clearTimeout(stopTimerRef.current);
      }
    };
  }, []);

  const advance = useCallback(() => {
    setFeedback(null);
    setBlankInput("");
    setTranscribeInput("");
    setBuildOrder([]);
    if (step + 1 >= drills.length) {
      setDone(true);
      bumpStreak();
      setLessonProgress(lessonId, drills.length);
    } else {
      const next = step + 1;
      setStep(next);
      setLessonProgress(lessonId, next);
    }
  }, [drills.length, step, lessonId]);

  // Fetch translations when we hit the done screen.
  useEffect(() => {
    if (!done || !lesson || translations || translating) return;
    let cancelled = false;
    const phrases = lesson.phrases.length ? lesson.phrases : lesson.script;
    const run = async () => {
      if (lesson.translations?.length === phrases.length) {
        if (cancelled) return;
        setTranslations(lesson.translations);
        return;
      }
      setTranslating(true);
      try {
        const r = await fetch("/api/translate-phrases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phrases,
            fromLang: lesson.phraseLang ?? "en",
            toLang: lesson.glossLang ?? "en",
          }),
        });
        const data = await r.json();
        if (cancelled) return;
        setTranslations(data.translations ?? []);
      } catch {
        if (!cancelled) setTranslations([]);
      } finally {
        if (!cancelled) setTranslating(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [done, lesson, translations, translating]);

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
    const phrases = lesson.phrases.length ? lesson.phrases : lesson.script;
    return (
      <AppShell>
        <div className="page page-pad practice-header">
          <h1>
            Lesson <em>complete!</em> 🎉
          </h1>
          <p>
            You practiced {drills.length} phrase{drills.length === 1 ? "" : "s"}{" "}
            from {lesson.createdBy}&apos;s lesson.
          </p>

          <div className="gloss-list">
            <div className="section-label">All phrases</div>
            {phrases.map((p, i) => (
              <div key={i} className="gloss-row">
                <div className="gloss-phrase">{p}</div>
                <div className="gloss-translation">
                  {translating
                    ? "Translating…"
                    : translations?.[i] ?? "—"}
                </div>
              </div>
            ))}
          </div>

          <Link
            href={`/record?topic=${lesson.kind === "starter" ? "feelings" : lesson.topic}`}
            className="cta-primary"
            style={{ display: "block", marginTop: 20 }}
          >
            Send a reply lesson 💌
          </Link>
          <Link
            href="/lessons"
            className="cta-secondary"
            style={{ display: "block", marginTop: 10 }}
          >
            Back to lessons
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

  const progress = drills.length
    ? ((step + (feedback === "correct" ? 1 : 0)) / drills.length) * 100
    : 0;

  const checkListen = (option: string) => {
    if (!current) return;
    if (option === current.phrase) {
      setFeedback("correct");
      setTimeout(advance, 600);
    } else setFeedback("wrong");
  };

  const checkBlank = () => {
    if (!current?.answer) return;
    if (isCloseEnough(blankInput, current.answer)) {
      setFeedback("correct");
      setTimeout(advance, 600);
    } else setFeedback("wrong");
  };

  const checkTranscribe = () => {
    if (!current) return;
    if (isCloseEnough(transcribeInput, current.phrase)) {
      setFeedback("correct");
      setTimeout(advance, 700);
    } else setFeedback("wrong");
  };

  const toggleChip = (index: number) => {
    setBuildOrder((prev) =>
      prev.includes(index)
        ? prev.filter((i) => i !== index)
        : [...prev, index],
    );
  };

  const checkBuild = () => {
    if (!current?.chips) return;
    const assembled = buildOrder.map((i) => current.chips![i]).join(" ");
    if (isCloseEnough(assembled, current.phrase)) {
      setFeedback("correct");
      setTimeout(advance, 700);
    } else setFeedback("wrong");
  };

  const audioAvailable = Boolean(current.segment && lesson.videoDataUrl);

  return (
    <AppShell hideNav>
      <div className="page page-pad">
        <div className="practice-header">
          <button
            type="button"
            className="back-link"
            onClick={() => router.back()}
          >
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

        {lesson.videoDataUrl && (
          <video
            ref={videoRef}
            src={lesson.videoDataUrl}
            className="practice-video"
            playsInline
            preload="auto"
            controls={false}
          />
        )}

        <div className="drill-card">
          {audioAvailable && (
            <button
              type="button"
              className="hear-btn"
              onClick={() => playSegment(current.segment)}
            >
              🔊 Hear them say it
            </button>
          )}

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
                      feedback === "correct" && opt === current.phrase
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
              <button
                type="button"
                className="onboarding-btn"
                onClick={checkBlank}
              >
                Check
              </button>
            </>
          )}

          {current.type === "repeat" && (
            <>
              <div className="drill-prompt">Repeat after your partner</div>
              <div className="drill-phrase">{current.phrase}</div>
              <p className="drill-note">Say it out loud, then continue.</p>
              <button
                type="button"
                className="onboarding-btn"
                onClick={advance}
              >
                I said it →
              </button>
            </>
          )}

          {current.type === "build" && current.chips && (
            <>
              <div className="drill-prompt">
                Tap the words in order to build the sentence
              </div>
              <div className="build-answer">
                {buildOrder.length === 0 ? (
                  <span className="placeholder">Tap chips below…</span>
                ) : (
                  buildOrder.map((idx, i) => (
                    <button
                      key={`${idx}-${i}`}
                      type="button"
                      className="chip placed"
                      onClick={() =>
                        setBuildOrder((prev) => prev.filter((_, j) => j !== i))
                      }
                    >
                      {current.chips![idx]}
                    </button>
                  ))
                )}
              </div>
              <div className="chip-bank">
                {current.chips.map((word, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`chip ${buildOrder.includes(idx) ? "used" : ""}`}
                    disabled={buildOrder.includes(idx)}
                    onClick={() => toggleChip(idx)}
                  >
                    {word}
                  </button>
                ))}
              </div>
              <div className="build-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setBuildOrder([])}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="onboarding-btn"
                  disabled={buildOrder.length !== current.chips.length}
                  onClick={checkBuild}
                >
                  Check
                </button>
              </div>
            </>
          )}

          {current.type === "transcribe" && (
            <>
              <div className="drill-prompt">Listen & type what you heard</div>
              {audioAvailable ? (
                <p className="drill-note">
                  Tap &ldquo;Hear them say it&rdquo; above as many times as you
                  need.
                </p>
              ) : (
                <p className="drill-note">
                  No audio slice for this one — type the phrase as you remember
                  it.
                </p>
              )}
              <textarea
                className="blank-input"
                placeholder="Type what you heard"
                value={transcribeInput}
                onChange={(e) => setTranscribeInput(e.target.value)}
                rows={2}
              />
              <button
                type="button"
                className="onboarding-btn"
                onClick={checkTranscribe}
              >
                Check
              </button>
            </>
          )}

          {feedback === "wrong" && (
            <p className="form-error" style={{ marginTop: 12 }}>
              Not quite — try again!
            </p>
          )}
          {feedback === "correct" && (
            <p className="drill-correct" style={{ marginTop: 12 }}>
              Nice — moving on ✨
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
