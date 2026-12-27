"use client";

import { useEffect, useRef, useState } from "react";
import AccuracyGauge from "./AccuracyGauge";
import ChineseText from "./ChineseText";
import PhraseBreakdownInline from "./PhraseBreakdownInline";
import SegmentVideo from "./SegmentVideo";
import SpeechButton from "./SpeechButton";
import { staticTranslationForPhrase } from "@/lib/conversation-scripts";
import { getPartner, getStoredCouple } from "@/lib/couple-client";
import { isLikelyEnglishGloss } from "@/lib/lesson-translations";
import { drillStepLabel, type PracticeDrill } from "@/lib/lesson-practice";
import { usePracticeRecording } from "@/lib/use-practice-recording";
import { segmentIndexForPhrase } from "@/lib/lesson-utils";
import { pickSegmentForPhrase } from "@/lib/segment-video";
import type {
  ChineseVariant,
  Lesson,
  LessonSegment,
  WordBreakdown,
} from "@/lib/types";

function partnerSaidLabel(_lesson: Lesson): string {
  const state = getStoredCouple();
  const partner = state ? getPartner(state) : null;
  const first = partner?.name?.trim().split(/\s+/)[0];
  return first ? `${first} said:` : "Your partner said:";
}

interface PartnerPracticeDrillProps {
  lesson: Lesson;
  segments: LessonSegment[] | null;
  drill: PracticeDrill;
  drills: PracticeDrill[];
  step: number;
  isChineseLesson: boolean;
  viewVariant: ChineseVariant;
  breakdownLoading: boolean;
  phraseTranslation: string | null;
  responseBreakdown?: WordBreakdown[] | null;
  responseTranslation?: string | null;
  translating: boolean;
  hasRecording: boolean;
  onRecordingSaved: (phraseIndex: number) => void;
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
  phraseTranslation,
  responseBreakdown,
  responseTranslation,
  translating,
  hasRecording,
  onRecordingSaved,
  onContinue,
}: PartnerPracticeDrillProps) {
  const phraseCount =
    new Set(drills.map((d) => d.phraseIndex)).size || drills.length;
  const stepLabel = drillStepLabel(drill, phraseCount);
  const breakdown = drill.entry.breakdown;
  const hasBreakdown = Boolean(breakdown?.length);
  const progress = ((step + 1) / drills.length) * 100;

  const clipIndex =
    drill.segmentIndex ??
    segmentIndexForPhrase(drill.phraseIndex, segments, phraseCount);
  const segment = pickSegmentForPhrase(
    lesson,
    segments,
    drill.phraseIndex,
    phraseCount,
  );

  const recorder = usePracticeRecording({
    expectedPhrase: drill.responsePhrase,
    language: lesson.phraseLang ?? "en",
  });
  const [savedPreview, setSavedPreview] = useState<string | null>(null);

  useEffect(() => {
    setSavedPreview(null);
    recorder.discard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drill.phraseIndex]);

  useEffect(() => {
    return () => {
      if (savedPreview) URL.revokeObjectURL(savedPreview);
    };
  }, [savedPreview]);

  const handleKeep = () => {
    const blob = recorder.keep();
    if (blob) {
      if (savedPreview) URL.revokeObjectURL(savedPreview);
      setSavedPreview(URL.createObjectURL(blob));
      onRecordingSaved(drill.phraseIndex);
      // Auto-advance after a short beat — mirrors iOS PracticeView (~0.6s).
      window.setTimeout(() => onContinue(), 600);
    }
  };

  const canContinue = hasRecording || Boolean(savedPreview);

  const responseDiffers =
    drill.responsePhrase.trim().toLowerCase() !== drill.phrase.trim().toLowerCase();

  // Whole-phrase translation of the response line — saved with the lesson
  // cues, or recovered from the static scripts for older lessons.
  const responseHint =
    (isLikelyEnglishGloss(responseTranslation) ? responseTranslation!.trim() : null) ||
    (isLikelyEnglishGloss(drill.entry.partnerLineHint)
      ? drill.entry.partnerLineHint!.trim()
      : null) ||
    staticTranslationForPhrase(drill.responsePhrase, "en") ||
    null;

  const partnerTranslation = isLikelyEnglishGloss(phraseTranslation)
    ? phraseTranslation
    : null;

  const langCode = lesson.phraseLang ?? "en";

  const shellRef = useRef<HTMLDivElement>(null);
  const [sheetHeight, setSheetHeight] = useState(320);
  const dragStartRef = useRef<{ height: number; y: number } | null>(null);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const maxSheet = shell.clientHeight * 0.8;
    const minSheet = Math.max(shell.clientHeight * 0.22, 200);
    setSheetHeight((h) => {
      if (h < minSheet || h > maxSheet) {
        return Math.min(maxSheet * 0.55, maxSheet);
      }
      return h;
    });
  }, [step]);

  const onSheetPointerDown = (e: React.PointerEvent) => {
    dragStartRef.current = { height: sheetHeight, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onSheetPointerMove = (e: React.PointerEvent) => {
    const start = dragStartRef.current;
    const shell = shellRef.current;
    if (!start || !shell) return;
    const maxSheet = shell.clientHeight * 0.8;
    const minSheet = Math.max(shell.clientHeight * 0.22, 200);
    const next = start.height + (start.y - e.clientY);
    setSheetHeight(Math.min(maxSheet, Math.max(minSheet, next)));
  };

  const onSheetPointerUp = (e: React.PointerEvent) => {
    const shell = shellRef.current;
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!shell || !start) return;
    const maxSheet = shell.clientHeight * 0.8;
    const minSheet = Math.max(shell.clientHeight * 0.22, 200);
    const mid = (minSheet + maxSheet) / 2;
    const delta = start.y - e.clientY;
    setSheetHeight(
      delta > 40 ? maxSheet : delta < -40 ? minSheet : sheetHeight >= mid ? maxSheet : minSheet,
    );
  };

  return (
    <div className="partner-practice-fullscreen" ref={shellRef}>
      {segment ? (
        <div className="partner-practice-video-bg">
          <SegmentVideo
            lessonId={lesson.id}
            segment={segment}
            segmentIndex={clipIndex ?? drill.phraseIndex}
            className="partner-practice-video-fill"
            autoPlay
            muted
            controls={false}
          />
        </div>
      ) : (
        <div className="partner-practice-video-bg partner-practice-video-empty" />
      )}

      <div
        className="partner-practice-sheet"
        style={{ height: sheetHeight }}
      >
        <div
          className="partner-practice-sheet-handle-row"
          onPointerDown={onSheetPointerDown}
          onPointerMove={onSheetPointerMove}
          onPointerUp={onSheetPointerUp}
          onPointerCancel={onSheetPointerUp}
        >
          <div className="partner-practice-sheet-handle" aria-hidden />
          <div className="partner-practice-progress">
            <div
              className="partner-practice-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="partner-practice-step">{stepLabel}</p>
        </div>

        <div className="partner-practice-sheet-scroll">
          <div className="partner-practice-phrase">
            <div className="partner-practice-label-row">
              <p className="partner-practice-context-label">
                {partnerSaidLabel(lesson)}
              </p>
              <SpeechButton phrase={drill.phrase} langCode={langCode} colorScheme="onDark" />
            </div>

            {breakdownLoading && !hasBreakdown ? (
              <p className="partner-practice-loading">Loading vocabulary…</p>
            ) : hasBreakdown ? (
              <PhraseBreakdownInline
                phrase={drill.phrase}
                words={breakdown!}
                isChinese={isChineseLesson}
                variant={viewVariant}
                overallTranslation={partnerTranslation}
                colorScheme="onDark"
                hidePhraseHeader
                englishOnTop
              />
            ) : (
              <>
                {partnerTranslation ? (
                  <p className="partner-practice-meaning partner-practice-meaning-dark partner-practice-meaning-top">
                    {partnerTranslation}
                  </p>
                ) : translating ? (
                  <p className="partner-practice-loading">Loading meaning…</p>
                ) : null}
                <div className="partner-practice-main-text">
                  <ChineseText
                    text={drill.phrase}
                    isChinese={isChineseLesson}
                    variant={viewVariant}
                    className="partner-phrase-size partner-phrase-size-dark"
                  />
                </div>
              </>
            )}
          </div>

          {responseDiffers ? (
            <>
              <hr className="partner-practice-divider" />
              <div className="partner-practice-response-target">
                <div className="partner-practice-label-row">
                  <p className="partner-practice-context-label">
                    now you respond with:
                  </p>
                  <SpeechButton phrase={drill.responsePhrase} langCode={langCode} colorScheme="onDark" />
                </div>
                {responseBreakdown?.length ? (
                  <PhraseBreakdownInline
                    phrase={drill.responsePhrase}
                    words={responseBreakdown}
                    isChinese={isChineseLesson}
                    variant={viewVariant}
                    overallTranslation={responseHint}
                    colorScheme="onDark"
                    hidePhraseHeader
                    englishOnTop
                  />
                ) : (
                  <>
                    {responseHint ? (
                      <p className="partner-practice-meaning partner-practice-meaning-dark partner-practice-meaning-top">
                        {responseHint}
                      </p>
                    ) : null}
                    <div className="partner-practice-main-text">
                      <ChineseText
                        text={drill.responsePhrase}
                        isChinese={isChineseLesson}
                        variant={viewVariant}
                        className="partner-phrase-size partner-phrase-size-dark"
                      />
                    </div>
                  </>
                )}
              </div>
            </>
          ) : null}

          <div className="partner-practice-record-block">

        {recorder.status === "recording" || recorder.status === "requesting" ? (
          <div className="practice-rec-live">
            <video
              ref={(el) => recorder.attachVideo(el)}
              className="practice-rec-preview"
              muted
              playsInline
              autoPlay
            />
            {recorder.status === "recording" && (
              <p className="practice-rec-timer">{recorder.seconds}s</p>
            )}
          </div>
        ) : null}

        {recorder.status === "review" && recorder.previewUrl ? (
          <div className="practice-rec-review">
            <video
              src={recorder.previewUrl}
              className="practice-rec-preview"
              controls
              playsInline
            />
            {recorder.scoring ? (
              <p className="practice-rec-scoring">Checking pronunciation…</p>
            ) : recorder.score ? (
              <div className="practice-rec-score">
                <AccuracyGauge score={recorder.score.overall} />
                <p className="practice-rec-score-feedback">{recorder.score.feedback}</p>
              </div>
            ) : recorder.scoreError ? (
              <p className="practice-rec-score-feedback">{recorder.scoreError}</p>
            ) : null}
            <div className="practice-rec-confirm">
              <button
                type="button"
                className="practice-rec-btn secondary"
                onClick={recorder.discard}
              >
                Redo
              </button>
              <button
                type="button"
                className="practice-rec-btn primary"
                onClick={handleKeep}
                disabled={recorder.scoring}
              >
                Keep
              </button>
            </div>
          </div>
        ) : null}

        {savedPreview && recorder.status !== "review" ? (
          <div className="practice-rec-review">
            <video
              src={savedPreview}
              className="practice-rec-preview"
              controls
              playsInline
            />
            <p className="practice-rec-saved">Your response saved</p>
          </div>
        ) : null}

        {recorder.error && (
          <p className="partner-practice-feedback bad">{recorder.error}</p>
        )}

        {recorder.status !== "recording" &&
          recorder.status !== "review" &&
          !savedPreview && (
            <button
              type="button"
              className="partner-practice-btn"
              onClick={() => void recorder.start()}
            >
              Record your response
            </button>
          )}

        {recorder.status === "recording" && (
          <button
            type="button"
            className="partner-practice-btn"
            onClick={recorder.stop}
          >
            Stop
          </button>
        )}
      </div>

      <button
        type="button"
        className="partner-practice-btn partner-practice-btn-secondary"
        disabled={!canContinue}
        onClick={onContinue}
      >
        {step + 1 >= drills.length ? "Finish lesson" : "Next phrase"}
      </button>
        </div>
      </div>
    </div>
  );
}
