"use client";

import { useEffect, useState } from "react";
import AccuracyGauge from "./AccuracyGauge";
import ChineseText from "./ChineseText";
import PhraseBreakdownList from "./PhraseBreakdownList";
import SegmentVideo from "./SegmentVideo";
import SpeechButton from "./SpeechButton";
import { staticTranslationForPhrase } from "@/lib/conversation-scripts";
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
    responseTranslation?.trim() ||
    drill.entry.partnerLineHint?.trim() ||
    staticTranslationForPhrase(drill.responsePhrase, lesson.glossLang ?? "en") ||
    null;

  const langCode = lesson.phraseLang ?? "en";

  return (
    <div className="partner-practice">
      <div className="partner-practice-progress">
        <div
          className="partner-practice-progress-fill"
          style={{ width: `${progress}%` }}
        />
      </div>

      <p className="partner-practice-step">{stepLabel}</p>

      {segment ? (
        <SegmentVideo
          lessonId={lesson.id}
          segment={segment}
          segmentIndex={clipIndex ?? drill.phraseIndex}
          className="partner-practice-video"
        />
      ) : null}

      <div className="partner-practice-phrase">
        <div className="partner-practice-label-row">
          <p className="partner-practice-context-label">Your partner said:</p>
          <SpeechButton phrase={drill.phrase} langCode={langCode} />
        </div>

        {breakdownLoading && !hasBreakdown ? (
          <p className="partner-practice-loading">Loading vocabulary…</p>
        ) : hasBreakdown ? (
          <PhraseBreakdownList
            phrase={drill.phrase}
            words={breakdown!}
            isChinese={isChineseLesson}
            variant={viewVariant}
            overallTranslation={phraseTranslation}
            colorScheme="onLight"
          />
        ) : (
          <div className="partner-practice-phrase-card">
            <div className="partner-practice-main-text">
              <ChineseText
                text={drill.phrase}
                isChinese={isChineseLesson}
                variant={viewVariant}
                className="partner-phrase-size"
              />
            </div>
            {phraseTranslation ? (
              <p className="partner-practice-meaning">{phraseTranslation}</p>
            ) : translating ? (
              <p className="partner-practice-loading">Loading meaning…</p>
            ) : null}
          </div>
        )}
      </div>

      {responseDiffers ? (
        <div className="partner-practice-response-target">
          <div className="partner-practice-label-row">
            <p className="partner-practice-context-label">Your response:</p>
            <SpeechButton phrase={drill.responsePhrase} langCode={langCode} />
          </div>
          {responseBreakdown?.length ? (
            <PhraseBreakdownList
              phrase={drill.responsePhrase}
              words={responseBreakdown}
              isChinese={isChineseLesson}
              variant={viewVariant}
              overallTranslation={responseHint}
              colorScheme="onLight"
            />
          ) : (
            <div className="partner-practice-phrase-card">
              <div className="partner-practice-main-text">
                <ChineseText
                  text={drill.responsePhrase}
                  isChinese={isChineseLesson}
                  variant={viewVariant}
                  className="partner-phrase-size"
                />
              </div>
              {responseHint ? (
                <p className="partner-practice-meaning">{responseHint}</p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      <div className="partner-practice-record-block">
        <p className="partner-practice-hint">
          Watch your partner, then record yourself saying your response in their
          language.
        </p>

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
  );
}
