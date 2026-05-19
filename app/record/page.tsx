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
  useState,
} from "react";
import CoupleGuard from "../components/CoupleGuard";
import {
  MAX_RECORDING_SECONDS,
  type RecordedPayload,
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

/** Truncate a cue to at most two visual lines by char count.
 *  Falls back to ellipsis when the text would overflow. */
function clampTwoLines(text: string, perLine = 42): string {
  if (!text) return text;
  // Quick char-based estimate; CSS line-clamp does the actual rendering, but
  // we still cap raw length to keep AI-generated cues sane.
  const max = perLine * 2;
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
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
  const [inspoOpen, setInspoOpen] = useState(false);
  const [inspoTab, setInspoTab] = useState<"topics" | "custom">("topics");
  const [customText, setCustomText] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cuesError, setCuesError] = useState<string | null>(null);

  useEffect(() => {
    requestCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isFreeform = topic === "freeform";

  // Fetch cues when topic changes (skip Freeform — it stays empty until user
  // opens the Inspo sheet to pull ideas or write their own).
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

  const recordBtn = useRecordButton({
    isRecording: recording,
    canStart: status === "ready" && Boolean(me),
    onStart: () => me && startRecording(me.speaks),
    onStop: () => stopRecording(),
  });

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

  const reviewing = status === "review";
  const denied = status === "denied";
  const isRequesting = status === "requesting" || status === "idle";

  const progress = recording
    ? Math.min(1, seconds / MAX_RECORDING_SECONDS)
    : 0;
  const ringCircumference = 2 * Math.PI * 36;
  const ringOffset = ringCircumference * (1 - progress);

  const rawCue = cues[cueIndex];
  const cue = rawCue ? clampTwoLines(rawCue) : "";
  const rawHint = cueTranslations[cueIndex];
  const cueHint = rawHint ? clampTwoLines(rawHint) : "";

  const showPlaceholderCue = isFreeform && cues.length === 0;
  const isLocked = recordBtn.mode === "locked";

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

      {/* Top bar — back chevron + partner name only */}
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

      {/* Minimal cue overlay — text only, left-aligned, max 2 lines */}
      {!reviewing && !denied && (
        <div className="cam-cue-bare">
          {cuesLoading ? (
            <div className="cam-cue-bare-loading">Finding cue ideas…</div>
          ) : showPlaceholderCue ? (
            <div className="cam-cue-bare-main">
              Say anything you want them to learn
            </div>
          ) : cue ? (
            <>
              <div className="cam-cue-bare-main">{cue}</div>
              {cueHint && cueHint !== cue && (
                <div className="cam-cue-bare-hint">{cueHint}</div>
              )}
            </>
          ) : null}
          {cuesError && <div className="cam-cue-error">{cuesError}</div>}
        </div>
      )}

      {/* Cue paginator chevrons (only visible when we have cues) */}
      {!reviewing && !denied && cues.length > 1 && (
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

      {/* Top-right Inspo button (small, unobtrusive) */}
      {!reviewing && !denied && !recording && (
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
      )}

      {/* Bottom dock: just the record button + (locked) stop indicator */}
      {!reviewing && !denied && (
        <div className="cam-bottom-min">
          {recording && (
            <div className="cam-time-pill">
              {Math.max(0, MAX_RECORDING_SECONDS - seconds)}s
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
        </div>
      )}

      {/* Inspo bottom sheet — topics + custom cue editor */}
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

      {/* Review sheet */}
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
              placeholder="Optional note for your partner"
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
                {submitting ? "Sending…" : "Send"}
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
