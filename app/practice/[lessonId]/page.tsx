"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import AppShell from "../../components/AppShell";
import ChineseText from "../../components/ChineseText";
import CoupleGuard from "../../components/CoupleGuard";
import PartnerPracticeDrill, {
  checkPartnerDrill,
} from "../../components/PartnerPracticeDrill";
import RubyHanzi from "../../components/RubyHanzi";
import { AppIcon, ChevronLeft } from "../../components/AppIcons";
import "./practice.css";
import "./practice-mobile.css";
import {
  getChineseVariant,
  isChineseLang,
  type ChineseVariant,
} from "@/lib/chinese";
import {
  bumpStreak,
  getCachedLessons,
  getLessonProgress,
  getMember,
  getPartner,
  mergeLessons,
  setLessonProgress,
} from "@/lib/couple-client";
import {
  isLessonAuthor,
} from "@/lib/lesson-utils";
import {
  buildPracticeDrills,
  entriesFor,
  type PracticeDrill,
} from "@/lib/lesson-practice";
import { useCouple } from "@/lib/hooks";
import { rubyPairsFromWord } from "@/lib/pinyin-ruby";
import { breakdownTooGranular } from "@/lib/breakdown-align";
import type {
  Lesson,
  LessonSegment,
  WordBreakdown,
} from "@/lib/types";

type Drill = PracticeDrill;

function lessonSegments(lesson: Lesson): LessonSegment[] | null {
  if (lesson.segments?.length) return lesson.segments;
  if (lesson.videoDataUrl) {
    return [
      {
        id: "legacy",
        videoBase64: lesson.videoDataUrl,
        durationMs: lesson.durationMs ?? 0,
        transcript: lesson.transcript,
      },
    ];
  }
  return null;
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
  const [answerInput, setAnswerInput] = useState("");
  const [done, setDone] = useState(false);

  const [translations, setTranslations] = useState<string[] | null>(null);
  const [translating, setTranslating] = useState(false);
  const [viewVariant, setViewVariant] = useState<ChineseVariant>("simplified");
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [activeWordIdx, setActiveWordIdx] = useState<number | null>(null);

  const patchLesson = useCallback(
    async (body: Record<string, unknown>) => {
      if (!lesson || !state) return;
      try {
        const r = await fetch(`/api/lessons/${lesson.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await r.json();
        if (data?.lesson) {
          mergeLessons(state.session.coupleId, [data.lesson]);
          setLesson(data.lesson);
        }
      } catch {
        // ignore
      }
    },
    [lesson, state],
  );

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
          if (!cached) {
            setStep(getLessonProgress(lessonId));
          }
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

  const segments = useMemo(
    () => (lesson ? lessonSegments(lesson) : null),
    [lesson],
  );

  const drills = useMemo(
    () => (lesson ? buildPracticeDrills(lesson, segments) : []),
    [lesson, segments],
  );

  const partner = state ? getPartner(state) : null;
  const isAuthor =
    lesson && state ? isLessonAuthor(lesson, state) : false;
  const current = drills[step];
  const isChineseLesson = lesson ? isChineseLang(lesson.phraseLang) : false;

  useEffect(() => {
    if (!lesson) return;
    setViewVariant(lesson.chineseVariant ?? getChineseVariant());
  }, [lesson?.id, lesson?.chineseVariant]);

  useEffect(() => {
    if (!lesson || isAuthor) return;
    const entries = entriesFor(lesson);
    const hasUsableBreakdown =
      entries.every((e) => e.breakdown?.length) &&
      !entries.some((e) => breakdownTooGranular(e.text, e.breakdown));
    if (hasUsableBreakdown) return;

    let cancelled = false;
    const phrases = entries.map((e) => e.text);
    const run = async () => {
      setBreakdownLoading(true);
      try {
        const me = getMember(state!);
        const r = await fetch("/api/phrase-breakdown", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phrases,
            spokenLang: lesson.phraseLang ?? "en",
            learnerNative: lesson.glossLang ?? me?.speaks ?? "en",
            chineseVariant: lesson.chineseVariant ?? getChineseVariant(),
          }),
        });
        const data = await r.json();
        if (cancelled) return;
        const breakdowns: WordBreakdown[][] = Array.isArray(data.breakdowns)
          ? data.breakdowns
          : [];
        if (!breakdowns.length) return;

        const phraseEntries = entries.map((e, i) => ({
          breakdown: breakdowns[i] ?? e.breakdown,
          chineseVariant: lesson.chineseVariant ?? getChineseVariant(),
        }));

        await patchLesson({ phraseEntries });
      } catch {
        // still works without breakdown
      } finally {
        if (!cancelled) setBreakdownLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [lesson, isAuthor, state, patchLesson]);

  useEffect(() => {
    if (!lesson || isAuthor || translations || translating) return;
    const phrases = lesson.phrases.length ? lesson.phrases : lesson.script;
    if (!phrases.length) return;
    if (lesson.translations?.length === phrases.length) {
      setTranslations(lesson.translations);
      return;
    }
    let cancelled = false;
    const run = async () => {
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
          patchLesson({ translations: arr });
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
  }, [lesson, isAuthor, translations, translating, patchLesson]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setFeedback(null);
    setFeedbackMsg("");
    setAnswerInput("");
  }, [step]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const advance = useCallback(() => {
    if (step + 1 >= drills.length) {
      setDone(true);
      bumpStreak();
      setLessonProgress(lessonId, drills.length);
      patchLesson({
        practicedAt: new Date().toISOString(),
        practiceProgress: 100,
      });
    } else {
      const next = step + 1;
      setStep(next);
      setLessonProgress(lessonId, next);
      const progress = Math.round(((next + 1) / drills.length) * 100);
      if (progress > 0 && progress < 100) {
        patchLesson({ practiceProgress: progress });
      }
    }
  }, [drills.length, step, lessonId, patchLesson]);

  const handleCheck = useCallback(() => {
    const drill = drills[step];
    if (!drill) return;
    const result = checkPartnerDrill(drill, answerInput);
    setFeedback(result.ok ? "correct" : "wrong");
    setFeedbackMsg(result.message);
  }, [drills, step, answerInput]);

  useEffect(() => {
    setActiveWordIdx(null);
  }, [step]);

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

  const phrasesForDone = lesson.phrases.length ? lesson.phrases : lesson.script;
  const hasContent = drills.length > 0 || phrasesForDone.length > 0;

  if (isAuthor) {
    return (
      <SentPreview
        lesson={lesson}
        segments={segments}
        partnerName={partner?.name ?? "your partner"}
        onBack={() => router.push("/lessons")}
      />
    );
  }

  if (!hasContent) {
    return (
      <AppShell>
        <div className="page page-pad practice-header">
          <h1>
            Nothing to practice yet
          </h1>
          <p>
            This lesson doesn&apos;t have any phrases or audio yet. Try
            recording a new one to get the drills going.
          </p>
          <Link
            href="/record"
            className="cta-primary"
            style={{ display: "block", marginTop: 20 }}
          >
            Send a reply lesson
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

  if (done) {
    return (
      <AppShell>
        <div className="page page-pad practice-header">
          <h1>
            Lesson complete!
          </h1>
          <p>
            You practiced {drills.length} phrase{drills.length === 1 ? "" : "s"}{" "}
            from {lesson.createdBy}&apos;s lesson.
          </p>

          <div className="gloss-list">
            <div className="section-label">All phrases</div>
            {phrasesForDone.map((p, i) => {
              const entry = lesson.phraseEntries?.[i];
              const breakdown = entry?.breakdown;
              return (
                <div key={i} className="gloss-row">
                  <div className="gloss-phrase">
                    <ChineseText
                      text={p}
                      isChinese={isChineseLesson}
                      variant={viewVariant}
                      className="phrase-size"
                    />
                  </div>
                  {isChineseLesson && breakdown?.length ? (
                    <PhraseBreakdown
                      words={breakdown}
                      viewVariant={viewVariant}
                      compact
                    />
                  ) : null}
                  <div className="gloss-translation">
                    {translating
                      ? "Translating…"
                      : translations?.[i] ?? "—"}
                  </div>
                </div>
              );
            })}
          </div>

          <Link
            href={`/record?topic=${lesson.kind === "starter" ? "feelings" : lesson.topic}`}
            className="cta-primary"
            style={{ display: "block", marginTop: 20 }}
          >
            Send a reply lesson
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
      <AppShell hideNav>
        <div className="practice-mobile-shell">
          <p className="partner-practice-loading">Loading drills…</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell hideNav>
      <div className="practice-mobile-shell">
        <header className="practice-mobile-header">
          <button
            type="button"
            className="practice-mobile-back"
            onClick={() => router.push("/lessons")}
            aria-label="Back"
          >
            <AppIcon icon={ChevronLeft} size={22} className="app-icon" />
          </button>
          <h1 className="practice-mobile-title">{lesson.topicLabel}</h1>
          <span className="practice-mobile-spacer" aria-hidden />
        </header>

        <PartnerPracticeDrill
          lesson={lesson}
          segments={segments}
          drill={current}
          drills={drills}
          step={step}
          isChineseLesson={isChineseLesson}
          viewVariant={viewVariant}
          breakdownLoading={breakdownLoading}
          activeWordIdx={activeWordIdx}
          setActiveWordIdx={setActiveWordIdx}
          phraseTranslation={
            translations?.[current.phraseIndex ?? 0] ?? null
          }
          translating={translating}
          answerInput={answerInput}
          setAnswerInput={setAnswerInput}
          feedback={feedback}
          feedbackMsg={feedbackMsg}
          onCheck={handleCheck}
          onContinue={advance}
        />
      </div>
    </AppShell>
  );
}

// ============================================================
//   SENT PREVIEW — recorder watches what they sent (no drills)
// ============================================================
function SentPreview({
  lesson,
  segments,
  partnerName,
  onBack,
}: {
  lesson: Lesson;
  segments: LessonSegment[] | null;
  partnerName: string;
  onBack: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !segments?.length) return;
    v.currentTime = 0;
    v.play().catch(() => undefined);
  }, [idx, segments]);

  const current = segments?.[idx];

  return (
    <AppShell>
      <div className="page page-pad practice-header sent-preview">
        <button type="button" className="prac-icon-btn" onClick={onBack}>
          <span className="icon-btn">
            <AppIcon icon={ChevronLeft} size={18} className="app-icon" />
            Back
          </span>
        </button>
        <h1>
          Your lesson
        </h1>
        <p>
          {partnerName} can practice when they&apos;re ready — you&apos;ll see
          when they&apos;ve listened.
        </p>
        {current ? (
          <div className="sent-preview-video-wrap">
            {segments && segments.length > 1 && (
              <div className="sent-preview-dots">
                {segments.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`sent-dot ${i === idx ? "active" : ""}`}
                    onClick={() => setIdx(i)}
                    aria-label={`Phrase ${i + 1}`}
                  />
                ))}
              </div>
            )}
            <video
              ref={videoRef}
              src={current.videoBase64}
              className="sent-preview-video"
              playsInline
              controls
            />
            <p className="sent-preview-phrase-label">
              Phrase {idx + 1} of {segments?.length ?? 1}
            </p>
          </div>
        ) : (
          <p className="journal-empty">Video will appear once processing finishes.</p>
        )}
        <Link href="/lessons" className="cta-secondary" style={{ display: "block", marginTop: 16 }}>
          Back to lessons
        </Link>
      </div>
    </AppShell>
  );
}

function PhraseBreakdown({
  words,
  viewVariant,
  activeIndex = null,
  onWordTap,
  highlightRepeat = false,
  compact = false,
}: {
  words: WordBreakdown[];
  viewVariant: ChineseVariant;
  activeIndex?: number | null;
  onWordTap?: (idx: number) => void;
  highlightRepeat?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`phrase-breakdown ${compact ? "compact" : ""} ${highlightRepeat ? "tappable" : ""}`}
      role="list"
    >
      {words.map((w, i) => {
        const active = activeIndex === i;
        const Tag = onWordTap ? "button" : "div";
        return (
          <Tag
            key={`${w.gloss}-${i}`}
            type={onWordTap ? "button" : undefined}
            className={`breakdown-chip ${active ? "active" : ""}`}
            onClick={onWordTap ? () => onWordTap(i) : undefined}
            role="listitem"
          >
            <span className="breakdown-gloss">{w.gloss}</span>
            <span className="breakdown-zh">
              <RubyHanzi
                pairs={rubyPairsFromWord(w.hanzi, w.pinyin, viewVariant)}
                className="breakdown-hanzi-ruby compact"
              />
            </span>
          </Tag>
        );
      })}
    </div>
  );
}

export default function PracticePage() {
  return (
    <CoupleGuard>
      <Suspense
        fallback={
          <AppShell hideNav>
            <div className="loading-screen">
              <p>Loading lesson…</p>
            </div>
          </AppShell>
        }
      >
        <PracticeContent />
      </Suspense>
    </CoupleGuard>
  );
}
