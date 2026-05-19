"use client";

/* eslint-disable react-hooks/set-state-in-effect --
 * The effects in this page synchronize topic/cue state with the selected
 * topic + fetched API responses. They legitimately reset state on dep
 * changes — the rule's preferred derived-state pattern doesn't fit async
 * fetches. */

import "../language-exchange.css";
import "../couple.css";
import "./record.css";

import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import CoupleGuard from "../components/CoupleGuard";
import {
  type RecordedPayload,
  type RecordingSegment,
  useCameraRecording,
} from "@/lib/use-camera-recording";
import { useRecordButton } from "@/lib/use-record-button";
import {
  getMember,
  getPartner,
  mergeLessons,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import { TOPICS, type TopicId } from "@/lib/topics";
import { langName } from "@/lib/languages";

function clampTwoLines(text: string, perLine = 42): string {
  if (!text) return text;
  const max = perLine * 2;
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

interface CueSuggestion {
  cue: string;
  hint: string;
}

function RecordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTopic = searchParams.get("topic");
  const initialTopic: TopicId =
    requestedTopic && TOPICS.some((t) => t.id === requestedTopic)
      ? (requestedTopic as TopicId)
      : "freeform";
  const { state } = useCouple();
  const me = state ? getMember(state) : null;
  const partner = state ? getPartner(state) : null;

  const {
    attachVideo,
    status,
    seconds,
    totalSeconds,
    segments,
    recognitionSupported,
    liveTranscript,
    toast,
    maxSegments,
    maxTotalSeconds,
    requestCamera,
    startSegment,
    endSegment,
    removeSegment,
    resetSegments,
    finalize,
  } = useCameraRecording();

  const [topic, setTopic] = useState<TopicId>(initialTopic);
  const [cues, setCues] = useState<string[]>([]);
  const [cueTranslations, setCueTranslations] = useState<string[]>([]);
  const [cueIndex, setCueIndex] = useState(0);
  const [cuesLoading, setCuesLoading] = useState(false);
  const [inspoOpen, setInspoOpen] = useState(false);
  const [inspoTab, setInspoTab] = useState<"topics" | "custom">("topics");
  const [customText, setCustomText] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cuesError, setCuesError] = useState<string | null>(null);
  const [aiCue, setAiCue] = useState<CueSuggestion | null>(null);
  const [aiCueLoading, setAiCueLoading] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [srLang, setSrLang] = useState<string | null>(null);

  useEffect(() => {
    requestCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isFreeform = topic === "freeform";

  // Fetch an AI starter cue once we know the languages — session-only.
  const fetchAiCue = useCallback(async () => {
    if (!me) return;
    setAiCueLoading(true);
    try {
      const res = await fetch("/api/cue-suggestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerLearning: me.speaks,
          speakerNative: me.speaks,
        }),
      });
      const data = (await res.json()) as Partial<CueSuggestion>;
      if (data?.cue && data?.hint) setAiCue({ cue: data.cue, hint: data.hint });
    } catch {
      // ignore — placeholder stays
    } finally {
      setAiCueLoading(false);
    }
  }, [me]);

  useEffect(() => {
    if (!me) return;
    if (aiCue || aiCueLoading) return;
    fetchAiCue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  useEffect(() => {
    setCueIndex(0);
    setCueTranslations([]);
    if (isFreeform) {
      setCues([]);
      return;
    }
    if (!me) return;
    let cancelled = false;
    setCuesLoading(true);
    setCuesError(null);
    (async () => {
      try {
        const res = await fetch("/api/generate-script", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic,
            targetLanguage: me.speaks,
            partnerName: partner?.name ?? "my love",
            recorderName: me.name,
            mode: "cues",
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        const lines: string[] = Array.isArray(data.lines) ? data.lines : [];
        setCues(lines);
      } catch {
        if (!cancelled) setCuesError("Couldn't load cue ideas.");
      } finally {
        if (!cancelled) setCuesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [topic, isFreeform, me, partner?.name]);

  useEffect(() => {
    if (!cues.length || !me) {
      setCueTranslations([]);
      return;
    }
    if (me.speaks === me.learning) {
      setCueTranslations(cues);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/translate-phrases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phrases: cues,
            fromLang: me.speaks,
            toLang: me.learning,
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        const arr: string[] = Array.isArray(data.translations)
          ? data.translations
          : [];
        if (arr.length === cues.length) setCueTranslations(arr);
        else setCueTranslations([]);
      } catch {
        if (!cancelled) setCueTranslations([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cues, me]);

  const fetchFreeformInspiration = async () => {
    if (!me) return;
    setCuesLoading(true);
    setCuesError(null);
    try {
      const res = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: "freeform",
          targetLanguage: me.speaks,
          partnerName: partner?.name ?? "my love",
          recorderName: me.name,
          mode: "cues",
        }),
      });
      const data = await res.json();
      const lines: string[] = Array.isArray(data.lines) ? data.lines : [];
      setCues(lines.slice(0, 3));
      setCueIndex(0);
      setInspoOpen(false);
    } catch {
      setCuesError("Couldn't load ideas.");
    } finally {
      setCuesLoading(false);
    }
  };

  const applyCustomCues = () => {
    const lines = customText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setInspoOpen(false);
      return;
    }
    setCues(lines);
    setCueIndex(0);
    setInspoOpen(false);
  };

  const pickTopicFromSheet = (id: TopicId) => {
    setTopic(id);
    setInspoOpen(false);
  };

  const recording = status === "recording";

  const effectiveLang = srLang ?? me?.speaks ?? "en";

  const recordBtn = useRecordButton({
    isRecording: recording,
    canStart:
      status === "ready" &&
      Boolean(me) &&
      segments.length < maxSegments &&
      totalSeconds < maxTotalSeconds,
    onStart: () => me && startSegment(effectiveLang),
    onStop: () => endSegment(),
  });

  const segmentProgressBars = useMemo(() => {
    // Each segment gets a "weight" equal to its duration over the total cap.
    // Recording in-progress shows as a partial fill on the next slot.
    const totalCapMs = maxTotalSeconds * 1000;
    const bars: { fill: number; isLive?: boolean; id?: string }[] = [];
    for (const s of segments) {
      const fill = Math.min(1, s.durationMs / Math.max(1, totalCapMs / Math.max(1, segments.length + 1)));
      // We render the segment-recorded "fill" as 100% — the bar widths come
      // from CSS flex; visually they're equal-width pills, fully filled.
      bars.push({ fill: 1, id: s.id });
      void fill;
    }
    // Live in-progress bar.
    if (recording) {
      const remainingCap = Math.max(0, totalCapMs - segments.reduce((acc, s) => acc + s.durationMs, 0));
      const segMs = seconds * 1000;
      const fill = Math.min(1, segMs / Math.max(1, remainingCap));
      bars.push({ fill, isLive: true });
    }
    // Pad to maxSegments empty placeholders so the user sees the cap.
    while (bars.length < maxSegments) bars.push({ fill: 0 });
    return bars;
  }, [segments, recording, seconds, maxSegments, maxTotalSeconds]);

  const onSend = async () => {
    if (!state || !me) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = await finalize();
      if (!payload) throw new Error("Nothing recorded");
      await submitLesson(payload);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Could not send lesson");
      setSubmitting(false);
    }
  };

  const submitLesson = async (payload: RecordedPayload) => {
    if (!state || !me) return;
    try {
      const res = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coupleId: state.session.coupleId,
          topic,
          script: cues,
          cues,
          segments: payload.segments,
          videoDataUrl: payload.segments[0]?.videoBase64,
          transcript: payload.transcript,
          durationMs: payload.durationMs,
          notes,
          phraseLang: me.speaks,
          glossLang: partner?.speaks ?? me.learning,
          cueSuggestion: aiCue?.cue,
          createdBy: me.name,
          createdByRole: me.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      mergeLessons(state.session.coupleId, [data.lesson]);
      router.push("/lessons");
    } catch (e) {
      setSubmitError(
        e instanceof Error ? e.message : "Could not send lesson",
      );
      setSubmitting(false);
    }
  };

  if (!state || !me) return null;

  const denied = status === "denied";
  const isRequesting = status === "requesting" || status === "idle";

  const ringCircumference = 2 * Math.PI * 36;
  const segmentProgress = recording
    ? Math.min(
        1,
        (seconds * 1000) /
          Math.max(
            1,
            (maxTotalSeconds * 1000) -
              segments.reduce((acc, s) => acc + s.durationMs, 0),
          ),
      )
    : 0;
  const ringOffset = ringCircumference * (1 - segmentProgress);

  const rawTopicCue = cues[cueIndex];
  const topicCue = rawTopicCue ? clampTwoLines(rawTopicCue) : "";
  const rawTopicHint = cueTranslations[cueIndex];
  const topicHint = rawTopicHint ? clampTwoLines(rawTopicHint) : "";

  // Choose the cue that's actually shown. Topic-driven cues (when set) win;
  // otherwise we use the AI starter suggestion.
  const showingTopicCue = !isFreeform || cues.length > 0;
  const displayCue = showingTopicCue ? topicCue : aiCue?.cue ?? "";
  const displayHint = showingTopicCue ? topicHint : aiCue?.hint ?? "";
  const isPlaceholder = !displayCue && !aiCueLoading;

  const isLocked = recordBtn.mode === "locked";
  const segmentCap = segments.length >= maxSegments;
  const timeLeft = Math.max(0, maxTotalSeconds - totalSeconds);

  return (
    <div className="cam-page">
      <video
        ref={attachVideo}
        className="cam-video"
        playsInline
        muted
        autoPlay
      />

      <div className="cam-top">
        <button
          type="button"
          className="cam-back"
          aria-label="Back"
          onClick={() => router.back()}
        >
          ‹
        </button>
        <div className="cam-title">
          <span className="cam-title-main">
            for <em>{partner?.name ?? "your partner"}</em>
          </span>
        </div>
        <span aria-hidden className="cam-top-spacer" />
      </div>

      {/* Story-progress bar across the top — one slim pill per segment slot */}
      {!denied && (
        <div className="cam-story-progress">
          {segmentProgressBars.map((bar, i) => (
            <div key={i} className={`story-bar ${bar.isLive ? "live" : ""}`}>
              <div
                className="story-bar-fill"
                style={{ width: `${Math.round(bar.fill * 100)}%` }}
              />
            </div>
          ))}
        </div>
      )}

      {denied && (
        <div className="cam-denied">
          <div className="cam-denied-card">
            <h2>Camera access needed</h2>
            <p>
              We need access to your camera and microphone to record a lesson
              for {partner?.name ?? "your partner"}.
            </p>
            <ul>
              <li>
                Look for the camera icon in your browser address bar and allow
                access.
              </li>
              <li>
                On iOS Safari you may need to refresh after granting permission.
              </li>
            </ul>
            <button
              type="button"
              className="onboarding-btn"
              onClick={() => requestCamera()}
            >
              Try again
            </button>
            <button
              type="button"
              className="cam-secondary"
              onClick={() => router.push("/home")}
            >
              Back to home
            </button>
          </div>
        </div>
      )}

      {isRequesting && (
        <div className="cam-loading">
          <div className="cam-loading-pulse" />
          <p>Turning on the camera…</p>
        </div>
      )}

      {/* AI starter cue / topic cue overlay */}
      {!denied && !reviewOpen && (
        <div className="cam-cue-bare">
          {cuesLoading || aiCueLoading ? (
            <div className="cam-cue-bare-loading">Finding a sweet thing to say…</div>
          ) : isPlaceholder ? (
            <div className="cam-cue-bare-main">
              Say something sweet to {partner?.name ?? "your partner"}
            </div>
          ) : displayCue ? (
            <>
              <div className="cam-cue-bare-main">{displayCue}</div>
              {displayHint && displayHint !== displayCue && (
                <div className="cam-cue-bare-hint">{displayHint}</div>
              )}
            </>
          ) : null}
          {!showingTopicCue && !aiCueLoading && (
            <button
              type="button"
              className="cam-cue-reroll"
              onClick={() => fetchAiCue()}
              aria-label="New phrase"
              title="New phrase"
            >
              ↻
            </button>
          )}
          {cuesError && <div className="cam-cue-error">{cuesError}</div>}
        </div>
      )}

      {!denied && !reviewOpen && cues.length > 1 && (
        <div className="cam-cue-nav">
          <button
            type="button"
            className="cam-cue-chev"
            disabled={cueIndex === 0}
            onClick={() => setCueIndex(Math.max(0, cueIndex - 1))}
            aria-label="Previous cue"
          >
            ‹
          </button>
          <span className="cam-cue-counter">
            {cueIndex + 1} / {cues.length}
          </span>
          <button
            type="button"
            className="cam-cue-chev"
            disabled={cueIndex >= cues.length - 1}
            onClick={() =>
              setCueIndex(Math.min(cues.length - 1, cueIndex + 1))
            }
            aria-label="Next cue"
          >
            ›
          </button>
        </div>
      )}

      {/* Top-right Inspo button + SR language selector */}
      {!denied && !reviewOpen && !recording && (
        <div className="cam-top-actions">
          <select
            className="cam-lang-select"
            value={effectiveLang}
            onChange={(e) => setSrLang(e.target.value)}
            aria-label="Speech recognition language"
          >
            <option value="en">EN</option>
            <option value="es">ES</option>
            <option value="fr">FR</option>
            <option value="ja">JA</option>
            <option value="ko">KO</option>
            <option value="zh">ZH</option>
            <option value="pt">PT</option>
            <option value="de">DE</option>
            <option value="it">IT</option>
            <option value="ru">RU</option>
            <option value="hi">HI</option>
            <option value="ar">AR</option>
          </select>
          <button
            type="button"
            className="cam-inspo-btn"
            onClick={() => {
              setInspoTab("topics");
              setInspoOpen(true);
            }}
            aria-label="Inspiration"
          >
            ✨ Inspo
          </button>
        </div>
      )}

      {/* Toast — segment-added / SR errors */}
      {toast && !reviewOpen && (
        <div className="cam-toast">{toast}</div>
      )}

      {/* Bottom dock */}
      {!denied && !reviewOpen && (
        <div className="cam-bottom-min">
          {recording && (
            <div className="cam-time-pill">
              {timeLeft}s · seg {segments.length + 1}/{maxSegments}
            </div>
          )}
          {!recording && segments.length > 0 && (
            <div className="cam-segment-actions">
              <button
                type="button"
                className="cam-pill-secondary"
                onClick={() => {
                  if (segments.length > 0) {
                    removeSegment(segments[segments.length - 1].id);
                  }
                }}
              >
                ↺ Redo last
              </button>
              <button
                type="button"
                className="cam-pill-primary"
                onClick={() => {
                  setReviewIdx(0);
                  setReviewOpen(true);
                }}
              >
                Review · {segments.length}
              </button>
            </div>
          )}

          {isLocked ? (
            <button
              type="button"
              className="cam-locked-stop"
              onClick={recordBtn.stopLocked}
              aria-label="Stop recording"
            >
              <svg viewBox="0 0 80 80" className="cam-record-ring">
                <circle cx="40" cy="40" r="36" className="ring-bg" />
                <circle
                  cx="40"
                  cy="40"
                  r="36"
                  className="ring-fg"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="cam-locked-square" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              className={`cam-record-btn ${recording ? "recording" : ""} ${
                recordBtn.mode === "held" ? "held" : ""
              }`}
              {...recordBtn.buttonHandlers}
              style={{
                transform: `translate(${recordBtn.dragOffset.x}px, ${recordBtn.dragOffset.y}px)${
                  recordBtn.mode === "held" ? " scale(1.08)" : ""
                }`,
              }}
              disabled={
                (status !== "ready" && status !== "recording") || segmentCap
              }
              aria-label={recording ? "Stop recording" : "Start new segment"}
            >
              <svg viewBox="0 0 80 80" className="cam-record-ring">
                <circle cx="40" cy="40" r="36" className="ring-bg" />
                <circle
                  cx="40"
                  cy="40"
                  r="36"
                  className="ring-fg"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span
                className={`cam-record-dot ${recording ? "stop" : ""}`}
                aria-hidden
              />
            </button>
          )}

          {recording && recordBtn.mode === "held" && (
            <div className="cam-lock-hint">Drag to lock →</div>
          )}

          {recording &&
            liveTranscript.length === 0 &&
            !recognitionSupported && (
              <div className="cam-sr-warn">
                Your browser doesn&apos;t transcribe audio — drills will come
                from your cues.
              </div>
            )}

          {segmentCap && !recording && (
            <div className="cam-sr-warn">
              Max {maxSegments} segments — tap Review to send.
            </div>
          )}
        </div>
      )}

      {/* Inspo bottom sheet */}
      {inspoOpen && (
        <div
          className="cam-sheet"
          role="dialog"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspoOpen(false);
          }}
        >
          <div className="cam-sheet-card">
            <div className="cam-sheet-tabs">
              <button
                type="button"
                className={`sheet-tab ${inspoTab === "topics" ? "active" : ""}`}
                onClick={() => setInspoTab("topics")}
              >
                Topics
              </button>
              <button
                type="button"
                className={`sheet-tab ${inspoTab === "custom" ? "active" : ""}`}
                onClick={() => setInspoTab("custom")}
              >
                Write your own
              </button>
            </div>

            {inspoTab === "topics" && (
              <div className="sheet-topics">
                {TOPICS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`sheet-topic ${topic === t.id ? "active" : ""}`}
                    onClick={() => pickTopicFromSheet(t.id as TopicId)}
                  >
                    <span className="emoji" aria-hidden>
                      {t.emoji}
                    </span>
                    <span className="label">{t.label}</span>
                  </button>
                ))}
                {isFreeform && (
                  <button
                    type="button"
                    className="sheet-inspire"
                    onClick={fetchFreeformInspiration}
                  >
                    ✨ Pull a few starter ideas
                  </button>
                )}
              </div>
            )}

            {inspoTab === "custom" && (
              <div className="sheet-custom">
                <p>
                  One line per cue — they&apos;ll show up on screen while you
                  record.
                </p>
                <textarea
                  className="freeform-textarea"
                  rows={6}
                  placeholder={`I miss your face right now\nThe coffee was awful today\nTell me something good`}
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                />
                <div className="cam-sheet-actions">
                  <button
                    type="button"
                    className="cam-secondary"
                    onClick={() => setInspoOpen(false)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="onboarding-btn"
                    onClick={applyCustomCues}
                  >
                    Use cues
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Story-format review modal */}
      {reviewOpen && segments.length > 0 && (
        <SegmentReview
          segments={segments}
          startIdx={reviewIdx}
          onClose={() => setReviewOpen(false)}
          onRedoSegment={(id) => {
            removeSegment(id);
            setReviewOpen(false);
          }}
          onRedoAll={() => {
            resetSegments();
            setReviewOpen(false);
          }}
          onSend={onSend}
          submitting={submitting}
          submitError={submitError}
          partnerName={partner?.name ?? "your partner"}
          notes={notes}
          setNotes={setNotes}
          languageName={langName(me.speaks)}
        />
      )}
    </div>
  );
}

interface SegmentReviewProps {
  segments: RecordingSegment[];
  startIdx: number;
  onClose: () => void;
  onRedoSegment: (id: string) => void;
  onRedoAll: () => void;
  onSend: () => void;
  submitting: boolean;
  submitError: string | null;
  partnerName: string;
  notes: string;
  setNotes: (s: string) => void;
  languageName: string;
}

function SegmentReview({
  segments,
  startIdx,
  onClose,
  onRedoSegment,
  onRedoAll,
  onSend,
  submitting,
  submitError,
  partnerName,
  notes,
  setNotes,
  languageName,
}: SegmentReviewProps) {
  const [idx, setIdx] = useState(Math.min(startIdx, segments.length - 1));
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0..1 of current segment

  const current = segments[idx];
  const totalSec = useMemo(
    () => Math.round(segments.reduce((a, s) => a + s.durationMs, 0) / 1000),
    [segments],
  );
  const phraseCount = useMemo(
    () => segments.reduce((a, s) => a + (s.transcript?.length ?? 0), 0),
    [segments],
  );

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    if (playing) v.play().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const tick = () => {
      if (!v.duration) return;
      setProgress(Math.min(1, v.currentTime / v.duration));
    };
    const onEnded = () => {
      if (idx + 1 < segments.length) {
        setIdx(idx + 1);
      } else {
        setPlaying(false);
      }
    };
    v.addEventListener("timeupdate", tick);
    v.addEventListener("ended", onEnded);
    return () => {
      v.removeEventListener("timeupdate", tick);
      v.removeEventListener("ended", onEnded);
    };
  }, [idx, segments.length]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => undefined);
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const onTap = (side: "left" | "right") => {
    if (side === "right") {
      if (idx + 1 < segments.length) setIdx(idx + 1);
    } else {
      if (idx > 0) setIdx(idx - 1);
      else if (videoRef.current) videoRef.current.currentTime = 0;
    }
  };

  return (
    <div className="story-review" role="dialog">
      <div className="story-review-bars">
        {segments.map((s, i) => (
          <div key={s.id} className="story-bar">
            <div
              className="story-bar-fill"
              style={{
                width:
                  i < idx
                    ? "100%"
                    : i === idx
                      ? `${Math.round(progress * 100)}%`
                      : "0%",
              }}
            />
          </div>
        ))}
      </div>

      <div className="story-review-top">
        <button
          type="button"
          className="cam-back"
          aria-label="Close"
          onClick={onClose}
        >
          ✕
        </button>
        <div className="story-review-title">
          Review · seg {idx + 1}/{segments.length}
        </div>
        <button
          type="button"
          className="story-review-redo"
          onClick={() => onRedoSegment(current.id)}
          aria-label="Redo this one"
        >
          ↻ Redo this
        </button>
      </div>

      <div className="story-review-video-wrap" onClick={togglePlay}>
        <video
          ref={videoRef}
          src={current.url}
          className="story-review-video"
          playsInline
          autoPlay
          muted={false}
        />
        <div className="story-tap-zone left" onClick={(e) => { e.stopPropagation(); onTap("left"); }} aria-hidden />
        <div className="story-tap-zone right" onClick={(e) => { e.stopPropagation(); onTap("right"); }} aria-hidden />
        {!playing && <div className="story-paused-overlay" aria-hidden>▶</div>}
      </div>

      <div className="story-review-bottom">
        <div className="story-review-meta">
          {totalSec}s · {segments.length} segment{segments.length === 1 ? "" : "s"} · {phraseCount} phrase{phraseCount === 1 ? "" : "s"} captured · in {languageName}
        </div>
        <textarea
          className="freeform-textarea story-review-notes"
          rows={2}
          placeholder={`Optional note for ${partnerName}`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {submitError && <p className="form-error">{submitError}</p>}
        <div className="story-review-actions">
          <button
            type="button"
            className="cam-secondary"
            onClick={onRedoAll}
            disabled={submitting}
          >
            Re-record all
          </button>
          <button
            type="button"
            className="onboarding-btn"
            onClick={onSend}
            disabled={submitting || segments.length === 0}
          >
            {submitting ? "Sending…" : `Send to ${partnerName}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function RecordPage() {
  return (
    <CoupleGuard>
      <Suspense
        fallback={
          <div className="cam-page cam-loading">
            <p>Loading…</p>
          </div>
        }
      >
        <RecordContent />
      </Suspense>
    </CoupleGuard>
  );
}
