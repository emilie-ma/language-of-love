"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import AppShell from "../../components/AppShell";
import CoupleGuard from "../../components/CoupleGuard";
import "./practice.css";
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
import type {
  Lesson,
  PhraseEntry,
  TranscriptSegment,
} from "@/lib/types";

type DrillType = "listen" | "blank" | "repeat" | "build" | "transcribe";

interface Drill {
  type: DrillType;
  phrase: string;
  entry: PhraseEntry;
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
  if (choice === "build" && wordCount < 3) choice = "listen";
  if (choice === "transcribe" && wordCount < 2) choice = "repeat";
  return choice;
}

function entriesFor(lesson: Lesson): PhraseEntry[] {
  if (lesson.phraseEntries?.length) return lesson.phraseEntries;
  const segByText = new Map<string, TranscriptSegment>();
  for (const s of lesson.transcript ?? []) segByText.set(s.text, s);
  const source = lesson.phrases.length > 0 ? lesson.phrases : lesson.script;
  return source.map((text) => {
    const seg = segByText.get(text);
    return {
      text,
      startMs: seg?.startMs,
      endMs: seg?.endMs,
    } satisfies PhraseEntry;
  });
}

function buildDrills(lesson: Lesson): Drill[] {
  const entries = entriesFor(lesson);
  const hasAudio = Boolean(lesson.videoDataUrl);
  const pool = entries.map((e) => e.text);
  const drills: Drill[] = [];

  entries.forEach((entry, i) => {
    const phrase = entry.text;
    const wordCount = phrase.split(/\s+/).filter(Boolean).length;
    const hasSegment = entry.startMs != null && entry.endMs != null;
    const type = pickDrillType(i, hasAudio && hasSegment, wordCount);
    const segment: TranscriptSegment | undefined = hasSegment
      ? { text: phrase, startMs: entry.startMs!, endMs: entry.endMs! }
      : undefined;

    if (type === "listen") {
      drills.push({
        type,
        phrase,
        entry,
        segment,
        options: shuffle([
          phrase,
          ...pickDistractors(phrase, pool, 3),
        ]).slice(0, 4),
      });
    } else if (type === "blank") {
      const { blanked, answer } = blankWord(phrase);
      drills.push({ type, phrase, entry, segment, blanked, answer });
    } else if (type === "build") {
      const words = phrase.split(/\s+/).filter(Boolean);
      drills.push({ type, phrase, entry, segment, chips: shuffle(words) });
    } else if (type === "transcribe") {
      drills.push({ type, phrase, entry, segment });
    } else {
      drills.push({ type, phrase, entry, segment });
    }
  });

  return drills.slice(0, Math.min(8, drills.length));
}

interface DragState {
  chipIdx: number;
  origin: "bank" | "answer";
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  moved: boolean;
}

function PracticeContent() {
  const params = useParams();
  const router = useRouter();
  const lessonId = params.lessonId as string;
  const { state } = useCouple();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [step, setStep] = useState(0);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string>("");
  const [blankInput, setBlankInput] = useState("");
  const [transcribeInput, setTranscribeInput] = useState("");
  const [listenChoice, setListenChoice] = useState<string | null>(null);
  const [buildOrder, setBuildOrder] = useState<number[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [done, setDone] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [showSourceInfo, setShowSourceInfo] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const answerRef = useRef<HTMLDivElement | null>(null);
  const bankRef = useRef<HTMLDivElement | null>(null);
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
      }
      try {
        const r = await fetch(`/api/lessons/${lessonId}`);
        const data = await r.json();
        if (cancelled) return;
        if (data.lesson) {
          mergeLessons(state.session.coupleId, [data.lesson]);
          setLesson(data.lesson);
          if (!cached) setStep(getLessonProgress(lessonId));
        }
      } catch {
        // ignore — cached lesson is fine
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [state, lessonId]);

  useEffect(() => {
    if (lesson?.phraseSource === "cues") {
      const key = `lol_source_info_seen_${lessonId}`;
      if (typeof window !== "undefined" && !window.localStorage.getItem(key)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setShowSourceInfo(true);
        window.localStorage.setItem(key, "1");
      }
    }
  }, [lesson?.phraseSource, lessonId]);

  const drills = useMemo(
    () => (lesson ? buildDrills(lesson) : []),
    [lesson],
  );

  const current = drills[step];

  // Reset drill-local state when step changes — sync effect, not derived.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setFeedback(null);
    setFeedbackMsg("");
    setBlankInput("");
    setTranscribeInput("");
    setListenChoice(null);
    setBuildOrder([]);
  }, [step]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const playSegment = useCallback((segment?: TranscriptSegment) => {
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
    setScrubbing(true);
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
      setScrubbing(false);
    }, remaining);
  }, []);

  useEffect(() => {
    return () => {
      if (stopTimerRef.current != null) {
        window.clearTimeout(stopTimerRef.current);
      }
    };
  }, []);

  const advance = useCallback(() => {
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

  // Lazy translation fetch — both for done-screen rendering and to cache on the lesson.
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
        const arr: string[] = Array.isArray(data.translations)
          ? data.translations
          : [];
        setTranslations(arr);
        if (arr.length === phrases.length) {
          // Persist translations on the lesson so subsequent opens are instant.
          fetch(`/api/lessons/${lesson.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ translations: arr }),
          })
            .then((r2) => r2.json())
            .then((d2) => {
              if (d2?.lesson && state) {
                mergeLessons(state.session.coupleId, [d2.lesson]);
              }
            })
            .catch(() => undefined);
        }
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
  }, [done, lesson, translations, translating, state]);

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

  const audioAvailable = Boolean(current.segment && lesson.videoDataUrl);

  // ============================
  //   DRILL: Build (drag-drop)
  // ============================
  const startDrag = (
    e: React.PointerEvent,
    chipIdx: number,
    origin: "bank" | "answer",
  ) => {
    if (feedback === "correct") return;
    (e.target as Element).setPointerCapture(e.pointerId);
    setDrag({
      chipIdx,
      origin,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      moved: false,
    });
  };

  const onDragMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const moved =
      drag.moved ||
      Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5;
    setDrag({ ...drag, curX: e.clientX, curY: e.clientY, moved });
  };

  const onDragEnd = (e: React.PointerEvent) => {
    if (!drag) return;
    const moveBankToAnswer = (idx: number) => {
      setBuildOrder((prev) =>
        prev.includes(idx) ? prev : [...prev, idx],
      );
    };
    const moveAnswerToBank = (idx: number) => {
      setBuildOrder((prev) => prev.filter((i) => i !== idx));
    };
    const inBox = (
      ref: React.RefObject<HTMLDivElement | null>,
      cx: number,
      cy: number,
    ) => {
      const rect = ref.current?.getBoundingClientRect();
      if (!rect) return false;
      return (
        cx >= rect.left &&
        cx <= rect.right &&
        cy >= rect.top &&
        cy <= rect.bottom
      );
    };
    if (!drag.moved) {
      // Tap toggle fallback
      if (drag.origin === "bank") moveBankToAnswer(drag.chipIdx);
      else moveAnswerToBank(drag.chipIdx);
    } else {
      const overAnswer = inBox(answerRef, e.clientX, e.clientY);
      const overBank = inBox(bankRef, e.clientX, e.clientY);
      if (drag.origin === "bank" && overAnswer) moveBankToAnswer(drag.chipIdx);
      else if (drag.origin === "answer" && overBank)
        moveAnswerToBank(drag.chipIdx);
    }
    setDrag(null);
  };

  const dragStyle = (chipIdx: number, origin: "bank" | "answer") => {
    if (!drag || drag.chipIdx !== chipIdx || drag.origin !== origin) return undefined;
    return {
      transform: `translate(${drag.curX - drag.startX}px, ${drag.curY - drag.startY}px) scale(1.06)`,
      transition: "none",
      zIndex: 50,
      position: "relative" as const,
      boxShadow: "0 12px 28px rgba(44, 24, 16, 0.18)",
    };
  };

  // ============================
  //   CHECK / FOOTER
  // ============================
  const canCheck = (() => {
    if (feedback === "correct") return false;
    switch (current.type) {
      case "listen":
        return Boolean(listenChoice);
      case "blank":
        return blankInput.trim().length > 0;
      case "transcribe":
        return transcribeInput.trim().length > 0;
      case "build":
        return buildOrder.length === (current.chips?.length ?? 0);
      case "repeat":
        return true;
      default:
        return false;
    }
  })();

  const handleCheck = () => {
    if (!current || !canCheck) return;
    if (current.type === "listen") {
      if (listenChoice === current.phrase) {
        setFeedback("correct");
        setFeedbackMsg("Great!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`Correct answer: ${current.phrase}`);
      }
    } else if (current.type === "blank") {
      if (current.answer && isCloseEnough(blankInput, current.answer)) {
        setFeedback("correct");
        setFeedbackMsg("Nice ear!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`Correct word: ${current.answer ?? "—"}`);
      }
    } else if (current.type === "transcribe") {
      if (isCloseEnough(transcribeInput, current.phrase)) {
        setFeedback("correct");
        setFeedbackMsg("That's it!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`They said: ${current.phrase}`);
      }
    } else if (current.type === "build" && current.chips) {
      const assembled = buildOrder.map((i) => current.chips![i]).join(" ");
      if (isCloseEnough(assembled, current.phrase)) {
        setFeedback("correct");
        setFeedbackMsg("Perfect order!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`Correct: ${current.phrase}`);
      }
    } else if (current.type === "repeat") {
      setFeedback("correct");
      setFeedbackMsg("Nice — you've got this");
    }
  };

  const handleFooterContinue = () => {
    advance();
  };

  return (
    <div className="practice-shell">
      <div className="prac-topbar">
        <button
          type="button"
          className="prac-icon-btn"
          onClick={() => router.back()}
          aria-label="Back"
        >
          ‹
        </button>
        <div className="progress-track prac-progress">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        {audioAvailable ? (
          <button
            type="button"
            className={`prac-icon-btn audio ${scrubbing ? "scrubbing" : ""}`}
            onClick={() => playSegment(current.segment)}
            aria-label="Hear them say it"
            title="Hear them say it"
          >
            🔊
          </button>
        ) : (
          <span className="prac-icon-btn" aria-hidden />
        )}
      </div>

      {showSourceInfo && (
        <div className="prac-info-chip" onClick={() => setShowSourceInfo(false)}>
          Phrases came from your cues — your browser didn&apos;t transcribe
          audio. Tap to dismiss.
        </div>
      )}

      {lesson.videoDataUrl && (
        <video
          ref={videoRef}
          src={lesson.videoDataUrl}
          className="prac-hidden-video"
          playsInline
          preload="auto"
          controls={false}
          aria-hidden
        />
      )}

      <div className="prac-content">
        {current.type === "build" && current.chips && (
          <div className="drill-build">
            <div className="prac-prompt">Drag the words to build what they said</div>
            <div
              ref={answerRef}
              className={`build-answer-zone ${feedback === "correct" ? "correct" : feedback === "wrong" ? "wrong" : ""}`}
            >
              {buildOrder.length === 0 ? (
                <span className="build-placeholder">
                  Drag words here · or tap
                </span>
              ) : (
                buildOrder.map((idx) => (
                  <button
                    key={`a-${idx}`}
                    type="button"
                    className="drag-chip placed"
                    style={dragStyle(idx, "answer")}
                    onPointerDown={(e) => startDrag(e, idx, "answer")}
                    onPointerMove={onDragMove}
                    onPointerUp={onDragEnd}
                    onPointerCancel={() => setDrag(null)}
                  >
                    {current.chips![idx]}
                  </button>
                ))
              )}
            </div>
            <div className="build-bank-zone" ref={bankRef}>
              {current.chips.map((word, idx) => {
                const used = buildOrder.includes(idx);
                if (used) {
                  // Slot stays in the bank as a ghost so layout doesn't jump.
                  return (
                    <span key={`b-${idx}`} className="drag-chip ghost" aria-hidden>
                      {word}
                    </span>
                  );
                }
                return (
                  <button
                    key={`b-${idx}`}
                    type="button"
                    className="drag-chip"
                    style={dragStyle(idx, "bank")}
                    onPointerDown={(e) => startDrag(e, idx, "bank")}
                    onPointerMove={onDragMove}
                    onPointerUp={onDragEnd}
                    onPointerCancel={() => setDrag(null)}
                  >
                    {word}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {current.type === "listen" && (
          <div className="drill-listen">
            <div className="prac-prompt">Listen & tap the phrase you heard</div>
            <div className="prac-phrase-bubble">{current.phrase}</div>
            <div className="prac-options">
              {current.options?.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`prac-option ${listenChoice === opt ? "chosen" : ""} ${
                    feedback === "correct" && opt === current.phrase ? "correct" : ""
                  } ${
                    feedback === "wrong" && listenChoice === opt ? "wrong" : ""
                  }`}
                  onClick={() => {
                    if (feedback === "correct") return;
                    setListenChoice(opt);
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {current.type === "blank" && (
          <div className="drill-blank">
            <div className="prac-prompt">Fill in the blank</div>
            <div className="prac-phrase-bubble">{current.blanked}</div>
            <input
              className="prac-text-input"
              placeholder="Missing word"
              value={blankInput}
              autoFocus
              onChange={(e) => setBlankInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canCheck) handleCheck();
              }}
            />
          </div>
        )}

        {current.type === "transcribe" && (
          <div className="drill-transcribe">
            <div className="prac-prompt">Listen & type what you heard</div>
            <p className="drill-note">
              {audioAvailable
                ? "Tap the 🔊 above as many times as you need."
                : "No audio slice for this one — type it as you remember."}
            </p>
            <textarea
              className="prac-text-input"
              placeholder="Type what you heard"
              rows={3}
              value={transcribeInput}
              autoFocus
              onChange={(e) => setTranscribeInput(e.target.value)}
            />
          </div>
        )}

        {current.type === "repeat" && (
          <div className="drill-repeat">
            <div className="prac-prompt">Say it out loud after your partner</div>
            <div className="prac-phrase-bubble">{current.phrase}</div>
            <p className="drill-note">When you&apos;re ready, hit continue.</p>
          </div>
        )}
      </div>

      <div
        className={`prac-footer ${feedback === "correct" ? "correct" : ""} ${feedback === "wrong" ? "wrong" : ""}`}
      >
        {feedback === null ? (
          <button
            type="button"
            className="prac-check-btn"
            disabled={!canCheck}
            onClick={handleCheck}
          >
            CHECK
          </button>
        ) : (
          <>
            <div className="prac-footer-msg">
              {feedback === "correct" ? "✓ " : "✗ "} {feedbackMsg}
            </div>
            <button
              type="button"
              className="prac-check-btn continue"
              onClick={handleFooterContinue}
            >
              {feedback === "wrong" ? "GOT IT" : "CONTINUE"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function PracticePage() {
  return (
    <CoupleGuard>
      <PracticeContent />
    </CoupleGuard>
  );
}
