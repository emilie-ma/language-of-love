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
  inviteUrl,
  mergeLessons,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import { TOPICS, type TopicId } from "@/lib/topics";
import { langName } from "@/lib/languages";
import {
  INSPO_SEEDS,
  LESSON_PHRASE_COUNT,
  type CueTone,
  nextTone,
} from "@/lib/prompts";

const SUPPORTED_LANG_CODES: readonly string[] = [
  "en",
  "es",
  "fr",
  "ko",
  "zh",
  "ja",
  "pt",
  "de",
  "it",
];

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
    pendingSegment,
    recognitionSupported,
    liveTranscript,
    toast,
    targetSegments,
    maxTotalSeconds,
    requestCamera,
    startSegment,
    endSegment,
    confirmPendingSegment,
    discardPendingSegment,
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
  const [inspoTab, setInspoTab] = useState<"seeds" | "custom">("seeds");
  const [customText, setCustomText] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cuesError, setCuesError] = useState<string | null>(null);
  const [phraseQueue, setPhraseQueue] = useState<CueSuggestion[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [rerollTone, setRerollTone] = useState<CueTone>("conversational");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(0);

  // Language pill state.
  // `spokenLang` is what the recorder will speak on camera — the SR locale and
  // the cue language (== partner's learning language).
  // `nativeLang` is the recorder's own native language — the hint language.
  // Both default to the couple-session values but the user can override per
  // recording from the EN → KO pill.
  const [spokenLang, setSpokenLang] = useState<string | null>(null);
  const [nativeLang, setNativeLang] = useState<string | null>(null);
  const [langSheetOpen, setLangSheetOpen] = useState(false);
  // When set, this is a tap-a-seed override that displays as the cue. We keep
  // it separate from `cues` so the user can clear it without re-fetching.
  const [seedCue, setSeedCue] = useState<string | null>(null);
  // Fade-swap animation token — bumped on AI cue re-roll.
  const [cueFadeKey, setCueFadeKey] = useState(0);

  useEffect(() => {
    requestCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isFreeform = topic === "freeform";

  // The language the recorder will speak on camera. Defaults to their `speaks`
  // (the language the partner is learning from them).
  const effectiveSpoken = spokenLang ?? partner?.learning ?? me?.speaks ?? "en";
  // The language used for the smaller italic hint line.
  const effectiveNative = nativeLang ?? me?.speaks ?? "en";

  const phraseIndex = segments.length;

  const prefetchPhraseQueue = useCallback(async () => {
    if (!me) return;
    setQueueLoading(true);
    try {
      const res = await fetch("/api/cue-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerLearning: effectiveSpoken,
          speakerNative: effectiveNative,
          count: LESSON_PHRASE_COUNT,
        }),
      });
      const data = (await res.json()) as { cues?: CueSuggestion[] };
      const list = Array.isArray(data.cues) ? data.cues : [];
      if (list.length > 0) {
        setPhraseQueue(list.slice(0, LESSON_PHRASE_COUNT));
        setCueFadeKey((k) => k + 1);
      }
    } catch {
      setCuesError("Couldn't load phrases — tap ↻ to retry.");
    } finally {
      setQueueLoading(false);
    }
  }, [me, effectiveSpoken, effectiveNative]);

  const fetchSingleCue = useCallback(
    async (index: number, tone: CueTone) => {
      if (!me) return;
      setQueueLoading(true);
      try {
        const res = await fetch("/api/cue-suggestion", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            partnerLearning: effectiveSpoken,
            speakerNative: effectiveNative,
            tone,
          }),
        });
        const data = (await res.json()) as Partial<CueSuggestion> & {
          tone?: CueTone;
        };
        if (data?.cue) {
          setPhraseQueue((prev) => {
            const next = [...prev];
            while (next.length <= index) next.push({ cue: "", hint: "" });
            next[index] = { cue: data.cue!, hint: data.hint ?? "" };
            return next.slice(0, LESSON_PHRASE_COUNT);
          });
          if (data.tone) setRerollTone(data.tone);
          setCueFadeKey((k) => k + 1);
        }
      } catch {
        // keep prior queue
      } finally {
        setQueueLoading(false);
      }
    },
    [me, effectiveSpoken, effectiveNative],
  );

  const rerollCurrentPhrase = useCallback(async () => {
    const tone = nextTone(rerollTone);
    setRerollTone(tone);
    await fetchSingleCue(phraseIndex, tone);
  }, [fetchSingleCue, phraseIndex, rerollTone]);

  useEffect(() => {
    if (!me) return;
    setPhraseQueue([]);
    setSeedCue(null);
    setRerollTone("conversational");
    prefetchPhraseQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, effectiveSpoken, effectiveNative]);

  useEffect(() => {
    if (!me || seedCue) return;
    if (phraseIndex >= LESSON_PHRASE_COUNT) return;
    if (!phraseQueue[phraseIndex]?.cue && !queueLoading) {
      fetchSingleCue(phraseIndex, rerollTone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phraseIndex, phraseQueue, me, seedCue]);

  useEffect(() => {
    if (pendingSegment) return;
    if (segments.length > 0 && segments.length < LESSON_PHRASE_COUNT) {
      setSeedCue(null);
      setCueFadeKey((k) => k + 1);
    }
  }, [segments.length, pendingSegment]);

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
            targetLanguage: effectiveSpoken,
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
  }, [topic, isFreeform, me, partner?.name, effectiveSpoken]);

  useEffect(() => {
    if (!cues.length || !me) {
      setCueTranslations([]);
      return;
    }
    if (effectiveSpoken === effectiveNative) {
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
            fromLang: effectiveSpoken,
            toLang: effectiveNative,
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
  }, [cues, me, effectiveSpoken, effectiveNative]);

  const handleSurpriseMe = async () => {
    setSeedCue(null);
    setTopic("freeform");
    setCues([]);
    const tone = nextTone(rerollTone);
    setRerollTone(tone);
    await fetchSingleCue(phraseIndex, tone);
    setInspoOpen(false);
  };

  const handleConfirmKeep = () => {
    confirmPendingSegment();
    setSeedCue(null);
  };

  const pickSeed = (seed: string) => {
    setSeedCue(seed);
    setTopic("freeform");
    setCues([]);
    setCueIndex(0);
    setCueFadeKey((k) => k + 1);
    setInspoOpen(false);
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
    setSeedCue(null);
    setCues(lines);
    setCueIndex(0);
    setCueFadeKey((k) => k + 1);
    setInspoOpen(false);
  };

  const recording = status === "recording";

  const recordBtn = useRecordButton({
    isRecording: recording,
    canStart:
      status === "ready" &&
      Boolean(me) &&
      !pendingSegment &&
      segments.length < targetSegments &&
      totalSeconds < maxTotalSeconds,
    onStart: () => me && startSegment(effectiveSpoken),
    onStop: () => endSegment(),
  });

  // When we hit the target segment count, auto-open the story-review modal.
  useEffect(() => {
    if (segments.length >= targetSegments && !reviewOpen) {
      setReviewIdx(0);
      setReviewOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segments.length, targetSegments]);

  const segmentProgressBars = useMemo(() => {
    // One slot per `targetSegments`. Committed slots are fully filled; the
    // current recording fills the next free slot up to its own seg cap; a
    // pending (uncommitted) clip shows as a muted/dim full slot.
    const bars: { fill: number; isLive?: boolean; isPending?: boolean }[] = [];
    for (let i = 0; i < segments.length; i++) bars.push({ fill: 1 });
    if (pendingSegment) {
      bars.push({ fill: 1, isPending: true });
    } else if (recording) {
      // Estimate by per-segment time budget so the bar feels alive without
      // being tied to the 45s global cap.
      const perSegMs = (maxTotalSeconds * 1000) / Math.max(1, targetSegments);
      const fill = Math.min(1, (seconds * 1000) / perSegMs);
      bars.push({ fill, isLive: true });
    }
    while (bars.length < targetSegments) bars.push({ fill: 0 });
    return bars;
  }, [
    segments,
    pendingSegment,
    recording,
    seconds,
    targetSegments,
    maxTotalSeconds,
  ]);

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
          script:
            cues.length > 0
              ? cues
              : phraseQueue.map((p) => p.cue).filter(Boolean),
          cues:
            cues.length > 0
              ? cues
              : phraseQueue.map((p) => p.cue).filter(Boolean),
          segments: payload.segments,
          videoDataUrl: payload.segments[0]?.videoBase64,
          transcript: payload.transcript,
          durationMs: payload.durationMs,
          notes,
          // Persist what was actually spoken / which language the recorder
          // reads natively so /practice picks the right translation pair.
          phraseLang: effectiveSpoken,
          glossLang: partner?.speaks ?? effectiveNative,
          cueSuggestion: phraseQueue[0]?.cue,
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

  const inviteCode = state.session.inviteCode;
  const inviteLink = inviteUrl(inviteCode);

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

  // Cue source priority: tapped seed (override) > topic cues > AI suggestion.
  // The reroll affordance is ONLY shown on the AI source — seeds & custom
  // user lines aren't re-rollable.
  const cueSource: "seed" | "topic" | "ai" = seedCue
    ? "seed"
    : !isFreeform || cues.length > 0
      ? "topic"
      : "ai";
  const queueCue = phraseQueue[phraseIndex];
  const displayCue =
    cueSource === "seed"
      ? clampTwoLines(seedCue ?? "")
      : cueSource === "topic"
        ? topicCue
        : queueCue?.cue ?? "";
  const displayHint =
    cueSource === "seed"
      ? ""
      : cueSource === "topic"
        ? topicHint
        : queueCue?.hint ?? "";
  const cueLoading = cuesLoading || queueLoading;
  const isPlaceholder = !displayCue && !cueLoading;
  const showReroll = cueSource === "ai" && !cueLoading && phraseIndex < LESSON_PHRASE_COUNT;

  const isLocked = recordBtn.mode === "locked";
  const segmentCap = segments.length >= targetSegments;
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

      {!partner && !denied && (
        <div className="invite-chip cam-invite-chip" aria-label="Invite code">
          <code>{inviteCode}</code>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(inviteLink);
              } catch {
                // ignore
              }
              setInviteCopied(true);
              setTimeout(() => setInviteCopied(false), 1500);
            }}
            title={inviteCopied ? "Copied!" : "Copy invite link"}
            aria-label="Copy invite link"
          >
            {inviteCopied ? "✓" : "⧉"}
          </button>
        </div>
      )}

      {/* Story-progress bar — exactly four phrase slots */}
      {!denied && (
        <div className="cam-story-progress">
          {segmentProgressBars.map((bar, i) => (
            <div
              key={i}
              className={`story-bar ${bar.isLive ? "live" : ""} ${
                bar.isPending ? "pending" : ""
              }`}
            >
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
              onClick={() => router.push("/lessons")}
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
          {cueLoading ? (
            <div className="cam-cue-bare-loading cam-cue-shimmer">
              Finding something to say…
            </div>
          ) : isPlaceholder ? (
            <div className="cam-cue-bare-main">
              Phrase {phraseIndex + 1} of {LESSON_PHRASE_COUNT} — tap ↻ if stuck
            </div>
          ) : displayCue ? (
            <div className="cam-cue-bare-stack" key={cueFadeKey}>
              <div className="cam-cue-main-row">
                <div className="cam-cue-bare-main">{displayCue}</div>
                {showReroll && (
                  <button
                    type="button"
                    className="cam-cue-reroll-inline"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      void rerollCurrentPhrase();
                    }}
                    aria-label="New phrase"
                    title="New phrase"
                  >
                    ↻
                  </button>
                )}
              </div>
              {displayHint && displayHint !== displayCue && (
                <div className="cam-cue-bare-hint">{displayHint}</div>
              )}
            </div>
          ) : null}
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

      {/* Top-right cluster: lang pill + dice (ideas) button */}
      {!denied && !reviewOpen && !recording && (
        <div className="cam-top-actions">
          <button
            type="button"
            className="cam-lang-pill"
            onClick={() => setLangSheetOpen(true)}
            aria-label="Change language"
            title={`${langName(effectiveNative)} → ${langName(effectiveSpoken)}`}
          >
            <span className="cam-lang-code">
              {effectiveNative.slice(0, 2).toUpperCase()}
            </span>
            <span aria-hidden className="cam-lang-arrow">
              →
            </span>
            <span className="cam-lang-code">
              {effectiveSpoken.slice(0, 2).toUpperCase()}
            </span>
          </button>
          <button
            type="button"
            className="cam-dice-btn"
            onClick={() => {
              setInspoTab("seeds");
              setInspoOpen(true);
            }}
            aria-label="Ideas"
            title="Ideas"
          >
            <span aria-hidden>🎲</span>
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
              {timeLeft}s · seg {segments.length + 1}/{targetSegments}
            </div>
          )}

          {/* Post-segment confirm row: ✕ Redo / ✓ Keep */}
          {!recording && pendingSegment && (
            <div className="cam-confirm-row" role="group" aria-label="Confirm clip">
              <button
                type="button"
                className="cam-confirm-btn cam-confirm-discard"
                onClick={discardPendingSegment}
                aria-label="Redo this clip"
                title="Redo"
              >
                <span aria-hidden>✕</span>
              </button>
              <div className="cam-confirm-label">Keep this one?</div>
              <button
                type="button"
                className="cam-confirm-btn cam-confirm-keep"
                onClick={handleConfirmKeep}
                aria-label="Keep this clip"
                title="Keep"
              >
                <span aria-hidden>✓</span>
              </button>
            </div>
          )}

          {!recording && !pendingSegment && segments.length > 0 && (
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
                Review · {segments.length}/{targetSegments}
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
          ) : pendingSegment ? null : (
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

          {segmentCap && !recording && !pendingSegment && (
            <div className="cam-sr-warn">
              All {targetSegments} phrases done — tap Review to send.
            </div>
          )}
        </div>
      )}

      {/* Ideas (dice) sheet — exploration prompts + custom write-your-own */}
      {inspoOpen && (
        <div
          className="cam-sheet"
          role="dialog"
          aria-label="Ideas"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspoOpen(false);
          }}
        >
          <div className="cam-sheet-card cam-sheet-ideas">
            <div className="cam-sheet-header">
              <h3 className="cam-sheet-title">Ideas</h3>
              <button
                type="button"
                className="cam-sheet-close"
                onClick={() => setInspoOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="cam-sheet-tabs">
              <button
                type="button"
                className={`sheet-tab ${inspoTab === "seeds" ? "active" : ""}`}
                onClick={() => setInspoTab("seeds")}
              >
                Prompts
              </button>
              <button
                type="button"
                className={`sheet-tab ${inspoTab === "custom" ? "active" : ""}`}
                onClick={() => setInspoTab("custom")}
              >
                Write your own
              </button>
            </div>

            {inspoTab === "seeds" && (
              <div className="sheet-seeds">
                <button
                  type="button"
                  className="seed-surprise"
                  onClick={handleSurpriseMe}
                >
                  Surprise me
                  <span aria-hidden className="seed-surprise-arrow">↻</span>
                </button>
                <ul className="seed-list">
                  {INSPO_SEEDS.map((seed, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className="seed-item"
                        onClick={() => pickSeed(seed)}
                      >
                        {seed}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {inspoTab === "custom" && (
              <div className="sheet-custom">
                <textarea
                  className="freeform-textarea"
                  rows={6}
                  placeholder={`One line per cue\n\nI miss your face right now\nThe coffee was awful today\nTell me something good`}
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

      {/* Language sheet — speaker native + spoken-on-camera */}
      {langSheetOpen && (
        <div
          className="cam-sheet"
          role="dialog"
          aria-label="Language"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLangSheetOpen(false);
          }}
        >
          <div className="cam-sheet-card cam-sheet-langs">
            <div className="cam-sheet-header">
              <h3 className="cam-sheet-title">Language</h3>
              <button
                type="button"
                className="cam-sheet-close"
                onClick={() => setLangSheetOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="lang-section">
              <div className="lang-section-label">You speak</div>
              <div className="lang-chips">
                {SUPPORTED_LANG_CODES.map((code) => (
                  <button
                    key={`n-${code}`}
                    type="button"
                    className={`lang-chip ${effectiveNative === code ? "active" : ""}`}
                    onClick={() => setNativeLang(code)}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="lang-section">
              <div className="lang-section-label">Recording in</div>
              <div className="lang-chips">
                {SUPPORTED_LANG_CODES.map((code) => (
                  <button
                    key={`s-${code}`}
                    type="button"
                    className={`lang-chip ${effectiveSpoken === code ? "active" : ""}`}
                    onClick={() => setSpokenLang(code)}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <p className="lang-help">
              The cue appears in <em>{langName(effectiveSpoken)}</em>; the small
              italic hint underneath is in <em>{langName(effectiveNative)}</em>
              {effectiveSpoken === effectiveNative
                ? " (same language — hint is hidden)"
                : ""}
              .
            </p>
            <div className="cam-sheet-actions">
              <button
                type="button"
                className="cam-secondary"
                onClick={() => setLangSheetOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="onboarding-btn"
                onClick={() => setLangSheetOpen(false)}
              >
                Done
              </button>
            </div>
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
          languageName={langName(effectiveSpoken)}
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
