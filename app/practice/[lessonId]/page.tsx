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
import CoupleGuard from "../../components/CoupleGuard";
import {
  AppIcon,
  Check,
  ChevronLeft,
  RefreshCw,
  X,
} from "../../components/AppIcons";
import "./practice.css";
import {
  convertHanzi,
  getChineseVariant,
  isChineseLang,
  setChineseVariant,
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
  segmentIndexForPhrase,
} from "@/lib/lesson-utils";
import {
  blankWord,
  isCloseEnough,
  pickDistractors,
} from "@/lib/phrases";
import { useCouple } from "@/lib/hooks";
import type {
  Lesson,
  LessonSegment,
  PhraseEntry,
  TranscriptSegment,
  WordBreakdown,
} from "@/lib/types";

type DrillType = "listen" | "blank" | "repeat" | "build" | "transcribe";

interface Drill {
  type: DrillType;
  phrase: string;
  entry: PhraseEntry;
  phraseIndex: number;
  segment?: TranscriptSegment;
  segmentIndex?: number;
  options?: string[];
  blanked?: string;
  answer?: string;
  chips?: string[];
}

function displayHanzi(
  text: string,
  isChinese: boolean,
  variant: ChineseVariant,
): string {
  if (!isChinese || !text) return text;
  return convertHanzi(text, variant);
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

function buildDrills(
  lesson: Lesson,
  segments: LessonSegment[] | null,
  hasAudio: boolean,
): Drill[] {
  const entries = entriesFor(lesson);
  const pool = entries.map((e) => e.text);
  const drills: Drill[] = [];

  entries.forEach((entry, i) => {
    const phrase = entry.text;
    const wordCount = phrase.split(/\s+/).filter(Boolean).length;
    const segmentIndex = segmentIndexForPhrase(i, segments, entries.length);
    const hasTimestamps =
      entry.startMs != null && entry.endMs != null;
    const hasPlayable =
      Boolean(segmentIndex != null && segments?.[segmentIndex]) ||
      (hasTimestamps && Boolean(segments?.length));
    const type = pickDrillType(i, hasAudio && hasPlayable, wordCount);
    const segment: TranscriptSegment | undefined = hasTimestamps
      ? { text: phrase, startMs: entry.startMs!, endMs: entry.endMs! }
      : undefined;
    const base = {
      phrase,
      entry,
      phraseIndex: i,
      segment,
      segmentIndex: segmentIndex ?? undefined,
    };

    if (type === "listen") {
      drills.push({
        type,
        ...base,
        options: shuffle([
          phrase,
          ...pickDistractors(phrase, pool, 3),
        ]).slice(0, 4),
      });
    } else if (type === "blank") {
      const { blanked, answer } = blankWord(phrase);
      drills.push({ type, ...base, blanked, answer });
    } else if (type === "build") {
      const words = phrase.split(/\s+/).filter(Boolean);
      drills.push({ type, ...base, chips: shuffle(words) });
    } else if (type === "transcribe") {
      drills.push({ type, ...base });
    } else {
      drills.push({ type, ...base });
    }
  });

  return drills.slice(0, Math.min(8, drills.length));
}

/**
 * Synthesize a segments array for legacy lessons that only have `videoDataUrl`.
 * Returns `null` when the lesson genuinely has no video material at all.
 */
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

/**
 * Compute cumulative segment offsets (in ms) so we can map a global time
 * (from phrase.startMs) into a specific segment + local offset.
 */
function segmentOffsets(segments: LessonSegment[]): number[] {
  const out: number[] = [0];
  for (let i = 0; i < segments.length - 1; i++) {
    out.push((out[i] ?? 0) + (segments[i].durationMs ?? 0));
  }
  return out;
}

/** Find which segment a global ms time falls into, returning local offset within it. */
function findSegmentForGlobalMs(
  segments: LessonSegment[],
  offsets: number[],
  globalMs: number,
): { idx: number; localMs: number } {
  for (let i = segments.length - 1; i >= 0; i--) {
    if (globalMs >= offsets[i]) {
      return { idx: i, localMs: Math.max(0, globalMs - offsets[i]) };
    }
  }
  return { idx: 0, localMs: 0 };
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
  const [showSourceInfo, setShowSourceInfo] = useState(false);

  const answerRef = useRef<HTMLDivElement | null>(null);
  const bankRef = useRef<HTMLDivElement | null>(null);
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

  const segments = useMemo(
    () => (lesson ? lessonSegments(lesson) : null),
    [lesson],
  );
  const offsets = useMemo(
    () => (segments ? segmentOffsets(segments) : []),
    [segments],
  );

  const hasAudio = Boolean(segments && segments.length > 0);

  const drills = useMemo(
    () => (lesson ? buildDrills(lesson, segments, hasAudio) : []),
    [lesson, segments, hasAudio],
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
    if (!lesson || isAuthor || !isChineseLesson || !state) return;
    const entries = entriesFor(lesson);
    if (entries.every((e) => e.breakdown?.length)) return;

    let cancelled = false;
    const phrases = entries.map((e) => e.text);
    const run = async () => {
      setBreakdownLoading(true);
      try {
        const me = getMember(state);
        const r = await fetch("/api/phrase-breakdown", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phrases,
            spokenLang: lesson.phraseLang ?? "zh",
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
        // static-lesson still works without breakdown
      } finally {
        if (!cancelled) setBreakdownLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [lesson, isAuthor, isChineseLesson, state, patchLesson]);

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
  const hasContent = drills.length > 0 || phrasesForDone.length > 0 || hasAudio;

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
            Nothing to <em>practice</em> yet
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
            Lesson <em>complete!</em>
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
                    {displayHanzi(p, isChineseLesson, viewVariant)}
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

  return (
    <div className="practice-shell">
      <div className="prac-topbar prac-topbar-simple">
        <button
          type="button"
          className="prac-icon-btn"
          onClick={() => router.back()}
          aria-label="Back"
        >
          <AppIcon icon={ChevronLeft} size={22} className="app-icon" />
        </button>
        <div className="prac-topbar-title">Practice</div>
        <span aria-hidden className="prac-icon-btn ghost" />
      </div>

      <div className="prac-lesson-head">
        <div className="prac-lesson-avatar" aria-hidden>
          {lesson.createdBy?.[0]?.toUpperCase() ?? "·"}
        </div>
        <div className="prac-lesson-meta">
          <div className="prac-lesson-name">{lesson.createdBy}</div>
          <div className="prac-lesson-topic">
            {lesson.phrases.length} phrase
            {lesson.phrases.length === 1 ? "" : "s"}
          </div>
        </div>
      </div>

      {showSourceInfo && (
        <div className="prac-info-chip" onClick={() => setShowSourceInfo(false)}>
          Phrases came from your cues — your browser didn&apos;t transcribe
          audio. Tap to dismiss.
        </div>
      )}

      {isChineseLesson && (
        <div
          className="prac-variant-list"
          role="radiogroup"
          aria-label="Chinese characters"
        >
          <p className="prac-variant-heading">Chinese characters</p>
          <button
            type="button"
            role="radio"
            aria-checked={viewVariant === "simplified"}
            className={`prac-variant-row ${
              viewVariant === "simplified" ? "active" : ""
            }`}
            onClick={() => {
              setViewVariant("simplified");
              setChineseVariant("simplified");
            }}
          >
            <span className="prac-variant-row-label">
              <span className="prac-variant-row-title">Simplified</span>
              <span className="prac-variant-row-sub">简体</span>
            </span>
            {viewVariant === "simplified" && (
              <span className="prac-variant-check" aria-hidden>
                <AppIcon icon={Check} size={16} className="app-icon-accent" />
              </span>
            )}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={viewVariant === "traditional"}
            className={`prac-variant-row ${
              viewVariant === "traditional" ? "active" : ""
            }`}
            onClick={() => {
              setViewVariant("traditional");
              setChineseVariant("traditional");
            }}
          >
            <span className="prac-variant-row-label">
              <span className="prac-variant-row-title">Traditional</span>
              <span className="prac-variant-row-sub">繁體</span>
            </span>
            {viewVariant === "traditional" && (
              <span className="prac-variant-check" aria-hidden>
                <AppIcon icon={Check} size={16} className="app-icon-accent" />
              </span>
            )}
          </button>
        </div>
      )}

      <PracticeView
        lesson={lesson}
        segments={segments}
        offsets={offsets}
        drill={current}
        drills={drills}
        step={step}
        feedback={feedback}
        feedbackMsg={feedbackMsg}
        blankInput={blankInput}
        setBlankInput={setBlankInput}
        transcribeInput={transcribeInput}
        setTranscribeInput={setTranscribeInput}
        listenChoice={listenChoice}
        setListenChoice={setListenChoice}
        buildOrder={buildOrder}
        setBuildOrder={setBuildOrder}
        drag={drag}
        setDrag={setDrag}
        answerRef={answerRef}
        bankRef={bankRef}
        setFeedback={setFeedback}
        setFeedbackMsg={setFeedbackMsg}
        advance={advance}
        isChineseLesson={isChineseLesson}
        viewVariant={viewVariant}
        breakdownLoading={breakdownLoading}
        activeWordIdx={activeWordIdx}
        setActiveWordIdx={setActiveWordIdx}
      />
    </div>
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
          Your <em>lesson</em>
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

// ============================================================
//   PRACTICE VIEW — mini player + drill area
// ============================================================
interface PracticeViewProps {
  lesson: Lesson;
  segments: LessonSegment[] | null;
  offsets: number[];
  drill?: Drill;
  drills: Drill[];
  step: number;
  feedback: "correct" | "wrong" | null;
  feedbackMsg: string;
  blankInput: string;
  setBlankInput: (s: string) => void;
  transcribeInput: string;
  setTranscribeInput: (s: string) => void;
  listenChoice: string | null;
  setListenChoice: (s: string | null) => void;
  buildOrder: number[];
  setBuildOrder: React.Dispatch<React.SetStateAction<number[]>>;
  drag: DragState | null;
  setDrag: (d: DragState | null) => void;
  answerRef: React.RefObject<HTMLDivElement | null>;
  bankRef: React.RefObject<HTMLDivElement | null>;
  setFeedback: (s: "correct" | "wrong" | null) => void;
  setFeedbackMsg: (s: string) => void;
  advance: () => void;
  isChineseLesson: boolean;
  viewVariant: ChineseVariant;
  breakdownLoading: boolean;
  activeWordIdx: number | null;
  setActiveWordIdx: (n: number | null) => void;
}

function PracticeView(props: PracticeViewProps) {
  const {
    lesson,
    segments,
    offsets,
    drill,
    drills,
    step,
    feedback,
    feedbackMsg,
    blankInput,
    setBlankInput,
    transcribeInput,
    setTranscribeInput,
    listenChoice,
    setListenChoice,
    buildOrder,
    setBuildOrder,
    drag,
    setDrag,
    answerRef,
    bankRef,
    setFeedback,
    setFeedbackMsg,
    advance,
    isChineseLesson,
    viewVariant,
    breakdownLoading,
    activeWordIdx,
    setActiveWordIdx,
  } = props;

  const breakdown = drill?.entry.breakdown;
  const showBreakdown =
    isChineseLesson && (breakdown?.length || breakdownLoading);
  const displayPhrase = displayHanzi(
    drill?.phrase ?? "",
    isChineseLesson,
    viewVariant,
  );

  if (!drill) {
    return (
      <div className="prac-content">
        <div className="empty-state">No drills for this lesson.</div>
      </div>
    );
  }

  const segment = drill.segment;
  const clipIndex =
    drill.segmentIndex ??
    segmentIndexForPhrase(
      drill.phraseIndex,
      segments,
      drills.length,
    );
  const clip =
    clipIndex != null && segments ? segments[clipIndex] : null;
  const audioAvailable = Boolean(
    clip?.videoBase64 ||
      (segment && segments && segments.length > 0),
  );
  const progress = drills.length
    ? ((step + (feedback === "correct" ? 1 : 0)) / drills.length) * 100
    : 0;

  // Build / drag handlers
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

  const canCheck = (() => {
    if (feedback === "correct") return false;
    switch (drill.type) {
      case "listen":
        return Boolean(listenChoice);
      case "blank":
        return blankInput.trim().length > 0;
      case "transcribe":
        return transcribeInput.trim().length > 0;
      case "build":
        return buildOrder.length === (drill.chips?.length ?? 0);
      case "repeat":
        return true;
      default:
        return false;
    }
  })();

  const handleCheck = () => {
    if (!drill || !canCheck) return;
    if (drill.type === "listen") {
      if (listenChoice === drill.phrase) {
        setFeedback("correct");
        setFeedbackMsg("Great!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`Correct answer: ${drill.phrase}`);
      }
    } else if (drill.type === "blank") {
      if (drill.answer && isCloseEnough(blankInput, drill.answer)) {
        setFeedback("correct");
        setFeedbackMsg("Nice ear!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`Correct word: ${drill.answer ?? "—"}`);
      }
    } else if (drill.type === "transcribe") {
      if (isCloseEnough(transcribeInput, drill.phrase)) {
        setFeedback("correct");
        setFeedbackMsg("That's it!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`They said: ${drill.phrase}`);
      }
    } else if (drill.type === "build" && drill.chips) {
      const assembled = buildOrder.map((i) => drill.chips![i]).join(" ");
      if (isCloseEnough(assembled, drill.phrase)) {
        setFeedback("correct");
        setFeedbackMsg("Perfect order!");
      } else {
        setFeedback("wrong");
        setFeedbackMsg(`Correct: ${drill.phrase}`);
      }
    } else if (drill.type === "repeat") {
      setFeedback("correct");
      setFeedbackMsg("Nice — you've got this");
    }
  };

  return (
    <>
      <div className="prac-progress-wrap">
        <div className="progress-track prac-progress">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="prac-content">
        {/* Hello Chinese-style mini player on the left of the drill */}
        <MiniPlayer
          videoSrc={clip?.videoBase64}
          durationMs={clip?.durationMs}
          segment={segment}
          offsets={offsets}
          segments={segments}
          drillKey={`${step}-${drill.type}`}
          audioAvailable={audioAvailable}
        />

        {showBreakdown ? (
          <div className="prac-phrase-block">
            <div className="prac-phrase-main">{displayPhrase}</div>
            {breakdownLoading && !breakdown?.length ? (
              <p className="prac-breakdown-loading">Loading word breakdown…</p>
            ) : breakdown?.length ? (
              <PhraseBreakdown
                words={breakdown}
                viewVariant={viewVariant}
                activeIndex={
                  drill.type === "repeat" ? activeWordIdx : null
                }
                onWordTap={(idx) =>
                  setActiveWordIdx(activeWordIdx === idx ? null : idx)
                }
                highlightRepeat={drill.type === "repeat"}
              />
            ) : null}
          </div>
        ) : null}

        <div className="prac-drill-area">
          {drill.type === "build" && drill.chips && (
            <div className="drill-build">
              <div className="prac-prompt">Build what they said</div>
              <div
                ref={answerRef}
                className={`build-answer-zone ${feedback === "correct" ? "correct" : feedback === "wrong" ? "wrong" : ""}`}
              >
                {buildOrder.length === 0 ? (
                  <span className="build-placeholder">
                    Drag or tap words below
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
                      {drill.chips![idx]}
                    </button>
                  ))
                )}
              </div>
              <div className="build-bank-zone" ref={bankRef}>
                {drill.chips.map((word, idx) => {
                  const used = buildOrder.includes(idx);
                  if (used) {
                    return (
                      <span
                        key={`b-${idx}`}
                        className="drag-chip ghost"
                        aria-hidden
                      >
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

          {drill.type === "listen" && (
            <div className="drill-listen">
              <div className="prac-prompt">Tap the phrase you heard</div>
              <div className="prac-options">
                {drill.options?.map((opt) => {
                  const label = displayHanzi(opt, isChineseLesson, viewVariant);
                  return (
                  <button
                    key={opt}
                    type="button"
                    className={`prac-option ${listenChoice === opt ? "chosen" : ""} ${
                      feedback === "correct" && opt === drill.phrase ? "correct" : ""
                    } ${
                      feedback === "wrong" && listenChoice === opt ? "wrong" : ""
                    }`}
                    onClick={() => {
                      if (feedback === "correct") return;
                      setListenChoice(opt);
                    }}
                  >
                    {label}
                  </button>
                  );
                })}
              </div>
            </div>
          )}

          {drill.type === "blank" && (
            <div className="drill-blank">
              <div className="prac-prompt">Fill in the blank</div>
              <div className="prac-phrase-bubble">
                {displayHanzi(drill.blanked ?? "", isChineseLesson, viewVariant)}
              </div>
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

          {drill.type === "transcribe" && (
            <div className="drill-transcribe">
              <div className="prac-prompt">Type what you heard</div>
              <p className="drill-note">
                {audioAvailable
                  ? "Tap Replay on the video to hear it again."
                  : "No audio slice — type it as you remember."}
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

          {drill.type === "repeat" && (
            <div className="drill-repeat">
              <div className="prac-prompt">Say it out loud</div>
              {!showBreakdown ? (
                <div className="prac-phrase-bubble">{displayPhrase}</div>
              ) : (
                <p className="drill-note">
                  Tap each word below, then say the phrase aloud.
                </p>
              )}
              {!showBreakdown ? (
                <p className="drill-note">When you&apos;re ready, hit continue.</p>
              ) : null}
            </div>
          )}
        </div>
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
              <span className="icon-btn">
                {feedback === "correct" ? (
                  <AppIcon icon={Check} size={16} className="app-icon-accent" />
                ) : (
                  <AppIcon icon={X} size={16} className="app-icon" />
                )}{" "}
                {feedbackMsg}
              </span>
            </div>
            <button
              type="button"
              className="prac-check-btn continue"
              onClick={advance}
            >
              {feedback === "wrong" ? "GOT IT" : "CONTINUE"}
            </button>
          </>
        )}
      </div>
    </>
  );
}

// ============================================================
//   MINI PLAYER — partner video + repeat only
// ============================================================
function MiniPlayer({
  videoSrc,
  durationMs,
  segment,
  segments,
  offsets,
  drillKey,
  audioAvailable,
}: {
  videoSrc?: string;
  durationMs?: number;
  segment?: TranscriptSegment;
  segments: LessonSegment[] | null;
  offsets: number[];
  drillKey: string;
  audioAvailable: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stopTimerRef = useRef<number | null>(null);

  const legacyTarget = useMemo(() => {
    if (videoSrc || !segments || !segment) return null;
    const start = findSegmentForGlobalMs(segments, offsets, segment.startMs);
    const end = findSegmentForGlobalMs(segments, offsets, segment.endMs);
    return {
      idx: start.idx,
      startMs: start.localMs,
      endMs:
        end.idx === start.idx
          ? end.localMs
          : segments[start.idx]?.durationMs ?? end.localMs,
      src: segments[start.idx]?.videoBase64,
    };
  }, [videoSrc, segments, offsets, segment]);

  const resolvedSrc = videoSrc ?? legacyTarget?.src;
  const startMs = legacyTarget?.startMs ?? 0;
  const endMs =
    legacyTarget?.endMs ??
    (durationMs != null && durationMs > 0 ? durationMs : undefined);

  const play = useCallback(() => {
    if (!audioAvailable || !resolvedSrc) return;
    const v = videoRef.current;
    if (!v) return;

    const startSec = (startMs ?? 0) / 1000;
    const endSec =
      endMs != null && endMs > 0
        ? endMs / 1000
        : v.duration && Number.isFinite(v.duration)
          ? v.duration
          : (durationMs ?? 3000) / 1000;

    const run = () => {
      try {
        v.currentTime = Math.max(0, startSec);
      } catch {
        // ignore seek before metadata
      }
      v.muted = false;
      v.play().catch(() => undefined);
      if (stopTimerRef.current != null) {
        window.clearTimeout(stopTimerRef.current);
      }
      const remaining = Math.max(300, (endSec - startSec) * 1000 + 200);
      stopTimerRef.current = window.setTimeout(() => {
        v.pause();
        try {
          v.currentTime = startSec;
        } catch {
          // ignore
        }
      }, remaining);
    };

    if (v.readyState >= 1) run();
    else v.addEventListener("loadedmetadata", run, { once: true });
  }, [audioAvailable, resolvedSrc, startMs, endMs, durationMs]);

  useEffect(() => {
    if (!audioAvailable || !resolvedSrc) return;
    const id = window.setTimeout(() => play(), 280);
    return () => window.clearTimeout(id);
  }, [drillKey, play, audioAvailable, resolvedSrc]);

  useEffect(() => {
    return () => {
      if (stopTimerRef.current != null) {
        window.clearTimeout(stopTimerRef.current);
      }
    };
  }, []);

  if (!resolvedSrc) {
    return (
      <div className="mini-player mini-player-empty">
        <span className="mini-placeholder-label">No video for this phrase</span>
      </div>
    );
  }

  return (
    <div className="mini-player">
      <div className="mini-video-wrap">
        <video
          ref={videoRef}
          src={resolvedSrc}
          className="mini-video"
          playsInline
          preload="auto"
          controls={false}
        />
      </div>
      <button
        type="button"
        className="mini-replay-btn"
        onClick={play}
        aria-label="Replay phrase"
      >
        <span className="icon-btn">
          <AppIcon icon={RefreshCw} size={14} className="app-icon-muted" />
          Replay
        </span>
      </button>
    </div>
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
        const hanzi = convertHanzi(w.hanzi, viewVariant);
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
              <span className="breakdown-hanzi">{hanzi}</span>
              {w.pinyin ? (
                <span className="breakdown-pinyin"> ({w.pinyin})</span>
              ) : null}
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
