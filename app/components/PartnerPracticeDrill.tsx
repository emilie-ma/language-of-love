"use client";

import ChineseText from "./ChineseText";
import PhraseBreakdownPhrase from "./PhraseBreakdownPhrase";
import { isCloseEnough } from "@/lib/phrases";
import {
  drillStepLabel,
  type PracticeDrill,
} from "@/lib/lesson-practice";
import { segmentIndexForPhrase } from "@/lib/lesson-utils";
import type { ChineseVariant, Lesson, LessonSegment } from "@/lib/types";

interface PartnerPracticeDrillProps {
  lesson: Lesson;
  segments: LessonSegment[] | null;
  drill: PracticeDrill;
  drills: PracticeDrill[];
  step: number;
  isChineseLesson: boolean;
  viewVariant: ChineseVariant;
  breakdownLoading: boolean;
  activeWordIdx: number | null;
  setActiveWordIdx: (n: number | null) => void;
  phraseTranslation: string | null;
  translating: boolean;
  answerInput: string;
  setAnswerInput: (s: string) => void;
  feedback: "correct" | "wrong" | null;
  feedbackMsg: string;
  onCheck: () => void;
  onContinue: () => void;
}

export default function PartnerPracticeDrill({
  lesson,
  segments,
  drill,
  drills,
  step,
  isChineseLesson,
  viewVariant,
  breakdownLoading,
  activeWordIdx,
  setActiveWordIdx,
  phraseTranslation,
  translating,
  answerInput,
  setAnswerInput,
  feedback,
  feedbackMsg,
  onCheck,
  onContinue,
}: PartnerPracticeDrillProps) {
  const phraseCount =
    new Set(drills.map((d) => d.phraseIndex)).size || drills.length;
  const stepLabel = drillStepLabel(drill, phraseCount);
  const breakdown = drill.entry.breakdown;
  const hasBreakdown = Boolean(breakdown?.length);
  const progress = ((step + (feedback === "correct" ? 1 : 0)) / drills.length) * 100;

  const clipIndex =
    drill.segmentIndex ??
    segmentIndexForPhrase(drill.phraseIndex, segments, phraseCount);
  const clip =
    clipIndex != null && segments ? segments[clipIndex] : segments?.[0];

  const canCheck =
    feedback !== "correct" &&
    (drill.type === "learn" ||
      drill.type === "repeat" ||
      answerInput.trim().length > 0);

  const handlePrimary = () => {
    if (feedback === "correct") {
      onContinue();
      return;
    }
    onCheck();
  };

  return (
    <div className="partner-practice">
      <div className="partner-practice-progress">
        <div className="partner-practice-progress-fill" style={{ width: `${progress}%` }} />
      </div>

      <p className="partner-practice-step">{stepLabel}</p>

      {clip?.videoBase64 ? (
        <video
          key={`${step}-${drill.type}-${drill.phraseIndex}`}
          className="partner-practice-video"
          src={clip.videoBase64}
          controls
          playsInline
        />
      ) : null}

      <div className="partner-practice-phrase">
        {drill.type === "respond" && drill.promptContext ? (
          <>
            <p className="partner-practice-context-label">They said:</p>
            <p className="partner-practice-context">{drill.promptContext}</p>
          </>
        ) : null}

        {breakdownLoading && !hasBreakdown ? (
          <p className="partner-practice-loading">Loading word breakdown…</p>
        ) : hasBreakdown && isChineseLesson ? (
          <PhraseBreakdownPhrase
            phrase={drill.phrase}
            words={breakdown!}
            variant={viewVariant}
            activeIndex={activeWordIdx}
            onWordTap={(idx) =>
              setActiveWordIdx(activeWordIdx === idx ? null : idx)
            }
          />
        ) : (
          <div className="partner-practice-main-text">
            <ChineseText
              text={drill.phrase}
              isChinese={isChineseLesson}
              variant={viewVariant}
              className="partner-phrase-size"
            />
          </div>
        )}

        {drill.type === "learn" && phraseTranslation ? (
          <p className="partner-practice-meaning">{phraseTranslation}</p>
        ) : null}
        {drill.type === "learn" && translating && !phraseTranslation ? (
          <p className="partner-practice-loading">Loading meaning…</p>
        ) : null}
      </div>

      <div className="partner-practice-input">
        {drill.type === "learn" ? (
          <p className="partner-practice-hint">
            Tap underlined words for meanings, then continue.
          </p>
        ) : null}
        {drill.type === "repeat" ? (
          <p className="partner-practice-hint">
            Say it out loud like they did, then check.
          </p>
        ) : null}
        {drill.type === "respond" ? (
          <input
            className="partner-practice-field"
            placeholder="Type your answer"
            value={answerInput}
            onChange={(e) => setAnswerInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canCheck) handlePrimary();
            }}
          />
        ) : null}
      </div>

      {feedback ? (
        <p
          className={`partner-practice-feedback ${
            feedback === "correct" ? "ok" : "bad"
          }`}
        >
          {feedbackMsg}
        </p>
      ) : null}

      <button
        type="button"
        className="partner-practice-btn"
        disabled={!canCheck && feedback !== "correct"}
        onClick={handlePrimary}
      >
        {feedback === "correct"
          ? "Continue"
          : drill.type === "learn"
            ? "Continue"
            : "Check"}
      </button>
    </div>
  );
}

export function checkPartnerDrill(
  drill: PracticeDrill,
  answerInput: string,
): { ok: boolean; message: string } {
  if (drill.type === "learn") {
    return { ok: true, message: "Nice — now try saying it yourself." };
  }
  if (drill.type === "repeat") {
    return { ok: true, message: "Nice — say it out loud like they did." };
  }
  if (isCloseEnough(answerInput, drill.phrase)) {
    return { ok: true, message: "Nice reply!" };
  }
  return { ok: false, message: `Example answer: ${drill.phrase}` };
}
