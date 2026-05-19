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
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import CoupleGuard from "../components/CoupleGuard";
import {
  MAX_RECORDING_SECONDS,
  type RecordedPayload,
  useCameraRecording,
} from "@/lib/use-camera-recording";
import {
  getMember,
  getPartner,
  mergeLessons,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import { TOPICS, type TopicId, topicById } from "@/lib/topics";
import { langFlag, langName } from "@/lib/languages";

/** Topic order shown in the bottom strip — Freeform first, then the warmer ones. */
const TOPIC_STRIP_ORDER: string[] = [
  "freeform",
  "inside",
  "day",
  "flirty",
  "future",
  "memory",
  "daily",
  "feelings",
  "travel",
  "food",
];

const STRIP_TOPICS = TOPIC_STRIP_ORDER.map((id) => topicById(id)).filter(
  (t): t is NonNullable<ReturnType<typeof topicById>> => Boolean(t),
);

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
    recorded,
    reviewUrl,
    recognitionSupported,
    liveTranscript,
    requestCamera,
    startRecording,
    stopRecording,
    retake,
  } = useCameraRecording();
  const [topic, setTopic] = useState<TopicId>(initialTopic);
  const [cues, setCues] = useState<string[]>([]);
  const [cueTranslations, setCueTranslations] = useState<string[]>([]);
  const [cueIndex, setCueIndex] = useState(0);
  const [cuesLoading, setCuesLoading] = useState(false);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);
  const [customText, setCustomText] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cuesError, setCuesError] = useState<string | null>(null);

  // Immediately ask for camera the moment we mount.
  useEffect(() => {
    requestCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentTopic = useMemo(() => topicById(topic), [topic]);
  const isFreeform = topic === "freeform";

  // Reset cues when topic changes. Freeform stays empty until user taps
  // "Need inspiration?" or "Write your own".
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

  // Translate cues into the recorder's `learning` language for the hint line
  // under each cue. Best-effort; falls back to no hint.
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
      setCustomSheetOpen(false);
      return;
    }
    setCues(lines);
    setCueIndex(0);
    setCustomSheetOpen(false);
  };

  // Swipe-left advance on the cue card.
  const cueCardRef = useRef<HTMLDivElement | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const onCuePointerDown = (e: React.PointerEvent) => {
    swipeStart.current = { x: e.clientX, y: e.clientY };
  };
  const onCuePointerUp = (e: React.PointerEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0 && cueIndex < cues.length - 1) setCueIndex(cueIndex + 1);
      if (dx > 0 && cueIndex > 0) setCueIndex(cueIndex - 1);
    }
  };

  const handleRecordTap = () => {
    if (!me) return;
    if (status === "recording") {
      stopRecording();
    } else if (status === "ready") {
      startRecording(me.speaks);
    }
  };

  const submitLesson = async (payload: RecordedPayload) => {
    if (!state || !me) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coupleId: state.session.coupleId,
          topic,
          script: cues, // keep field name for backward compat
          cues,
          videoDataUrl: payload.dataUrl,
          transcript: payload.transcript,
          durationMs: payload.durationMs,
          notes,
          phraseLang: me.speaks,
          glossLang: partner?.speaks ?? me.learning,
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
    } finally {
      setSubmitting(false);
    }
  };

  if (!state || !me) return null;

  const recording = status === "recording";
  const reviewing = status === "review";
  const denied = status === "denied";
  const isRequesting = status === "requesting" || status === "idle";

  const progress = recording
    ? Math.min(1, seconds / MAX_RECORDING_SECONDS)
    : 0;
  const ringCircumference = 2 * Math.PI * 36;
  const ringOffset = ringCircumference * (1 - progress);

  const cue = cues[cueIndex];
  const cueHint = cueTranslations[cueIndex];

  return (
    <div className="cam-page">
      {/* Live camera preview, full bleed */}
      <video
        ref={attachVideo}
        className="cam-video"
        playsInline
        muted
        autoPlay
      />

      {/* Top bar */}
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
            Recording for <em>{partner?.name ?? "partner"}</em>
          </span>
          <span className="cam-lang-pill">
            {langFlag(me.speaks)} → {langFlag(me.learning)}
          </span>
        </div>
        <span aria-hidden className="cam-top-spacer" />
      </div>

      {/* Permission denied screen */}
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

      {/* Loading shimmer */}
      {isRequesting && (
        <div className="cam-loading">
          <div className="cam-loading-pulse" />
          <p>Turning on the camera…</p>
        </div>
      )}

      {/* Teleprompter cue overlay — only when NOT reviewing */}
      {!reviewing && !denied && (
        <div className="cam-cue-wrap">
          {cuesLoading ? (
            <div className="cam-cue cam-cue-loading">Finding cue ideas…</div>
          ) : isFreeform && cues.length === 0 ? (
            <div className="cam-cue cam-cue-freeform">
              <div className="cam-cue-main">
                Speak freely — say anything you want them to learn 💌
              </div>
              <div className="cam-cue-row">
                <button
                  type="button"
                  className="cam-cue-action"
                  onClick={fetchFreeformInspiration}
                >
                  Need inspiration?
                </button>
                <button
                  type="button"
                  className="cam-cue-action"
                  onClick={() => setCustomSheetOpen(true)}
                >
                  Write your own
                </button>
              </div>
            </div>
          ) : cue ? (
            <div
              ref={cueCardRef}
              className="cam-cue"
              onPointerDown={onCuePointerDown}
              onPointerUp={onCuePointerUp}
            >
              <div className="cam-cue-counter">
                {cueIndex + 1} / {cues.length}
              </div>
              <div className="cam-cue-main">{cue}</div>
              {cueHint && cueHint !== cue && (
                <div className="cam-cue-hint">{cueHint}</div>
              )}
              <div className="cam-cue-row">
                <button
                  type="button"
                  className="cam-cue-chev"
                  disabled={cueIndex === 0}
                  onClick={() => setCueIndex(Math.max(0, cueIndex - 1))}
                  aria-label="Previous cue"
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="cam-cue-action small"
                  onClick={() => setCustomSheetOpen(true)}
                >
                  Write your own
                </button>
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
            </div>
          ) : null}
          {cuesError && <div className="cam-cue-error">{cuesError}</div>}
        </div>
      )}

      {/* Bottom dock: topic strip + record button */}
      {!reviewing && !denied && (
        <div className="cam-bottom">
          <div className="cam-topic-strip" role="tablist">
            {STRIP_TOPICS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={topic === t.id}
                className={`cam-topic-pill ${topic === t.id ? "active" : ""}`}
                onClick={() => setTopic(t.id as TopicId)}
              >
                <span aria-hidden>{t.emoji}</span> {t.label}
              </button>
            ))}
          </div>

          <div className="cam-record-row">
            <div aria-hidden className="cam-record-side" />
            <button
              type="button"
              className={`cam-record-btn ${recording ? "recording" : ""}`}
              onClick={handleRecordTap}
              disabled={status !== "ready" && status !== "recording"}
              aria-label={recording ? "Stop recording" : "Start recording"}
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
            <div className="cam-record-side">
              {recording && (
                <span className="cam-time-pill">
                  {Math.max(0, MAX_RECORDING_SECONDS - seconds)}s
                </span>
              )}
              {!recording && currentTopic && (
                <span className="cam-topic-recap">
                  {currentTopic.emoji} {currentTopic.label}
                </span>
              )}
            </div>
          </div>

          {recording &&
            liveTranscript.length === 0 &&
            !recognitionSupported && (
              <div className="cam-sr-warn">
                Your browser doesn&apos;t transcribe audio — drills will come
                from your cues.
              </div>
            )}
        </div>
      )}

      {/* Custom cue sheet */}
      {customSheetOpen && (
        <div className="cam-sheet" role="dialog">
          <div className="cam-sheet-card">
            <h3>Write your own cues</h3>
            <p>One line per cue. They&apos;ll show up as teleprompter cards.</p>
            <textarea
              className="freeform-textarea"
              rows={6}
              placeholder={`I miss your face right now…\nThe coffee was awful today\nTell me something good`}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
            />
            <div className="cam-sheet-actions">
              <button
                type="button"
                className="cam-secondary"
                onClick={() => setCustomSheetOpen(false)}
              >
                Cancel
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
        </div>
      )}

      {/* Review sheet — over blurred camera */}
      {reviewing && recorded && (
        <div className="cam-review">
          <div className="cam-review-card">
            <h3>Send to {partner?.name ?? "your partner"}?</h3>
            <p className="cam-review-meta">
              {Math.round((recorded.durationMs ?? 0) / 1000)}s · in{" "}
              {langName(me.speaks)}
              {liveTranscript.length > 0
                ? ` · ${liveTranscript.length} live phrase${liveTranscript.length === 1 ? "" : "s"} captured`
                : recognitionSupported
                  ? ""
                  : " · drills from your cues"}
            </p>
            {reviewUrl && (
              <video
                src={reviewUrl}
                className="cam-review-video"
                controls
                playsInline
              />
            )}
            <textarea
              className="freeform-textarea"
              rows={2}
              placeholder="Optional note for your partner 💌"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            {submitError && <p className="form-error">{submitError}</p>}
            <div className="cam-review-actions">
              <button
                type="button"
                className="cam-secondary"
                onClick={() => retake()}
                disabled={submitting}
              >
                Re-record
              </button>
              <button
                type="button"
                className="onboarding-btn"
                onClick={() => recorded && submitLesson(recorded)}
                disabled={submitting || !recorded}
              >
                {submitting
                  ? "Sending…"
                  : `Send to ${partner?.name ?? "partner"} 💌`}
              </button>
            </div>
          </div>
        </div>
      )}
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
