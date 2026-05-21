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
  AppIcon,
  Check,
  ChevronLeft,
  Copy,
  Dices,
  LanguageBadge,
  Play,
  RefreshCw,
  RotateCcw,
  X,
} from "../components/AppIcons";
import {
  type RecordedPayload,
  type RecordingSegment,
  useCameraRecording,
} from "@/lib/use-camera-recording";
import { useRecordButton } from "@/lib/use-record-button";
import { apiErrorMessage, parseApiJson } from "@/lib/api-response";
import {
  getMember,
  getPartner,
  getDefaultSpokenLang,
  getRecordSpokenLang,
  getStoredInviteToken,
  inviteUrl,
  mergeLessons,
  setRecordSpokenLangOverride,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import { TOPICS, type TopicId } from "@/lib/topics";
import {
  applyHanziForLang,
  getChineseVariant,
  isChineseLang,
  setChineseVariant,
} from "@/lib/chinese";
import {
  SUPPORTED_LANGUAGES,
  chineseVariantFromLang,
  isRecordLangSelected,
  langName,
} from "@/lib/languages";
import {
  INSPO_SEEDS,
  LESSON_PHRASE_COUNT,
  type CueTone,
  nextTone,
} from "@/lib/prompts";
import {
  currentPhraseNumber,
  phraseQueueIndex,
} from "@/lib/record-phrase-index";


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

  // Language the recorder speaks on camera — defaults to partner's learning language.
  const [spokenLang, setSpokenLang] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    if (spokenLang !== null) return;
    setSpokenLang(getRecordSpokenLang(state));
  }, [state, spokenLang]);

  const effectiveSpoken =
    spokenLang ?? (state ? getDefaultSpokenLang(state) : "en");
  // Hint line: recorder's native language from couple profile.
  const hintLanguage = me?.speaks ?? "en";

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
  } = useCameraRecording({ spokenLanguage: effectiveSpoken });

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

  const [langSheetOpen, setLangSheetOpen] = useState(false);

  const chineseVariant =
    chineseVariantFromLang(effectiveSpoken) ?? getChineseVariant();

  const hanziForDisplay = useCallback(
    (text: string) =>
      applyHanziForLang(text, effectiveSpoken, chineseVariant),
    [effectiveSpoken, chineseVariant],
  );

  useEffect(() => {
    const v = chineseVariantFromLang(effectiveSpoken);
    if (v) setChineseVariant(v);
  }, [effectiveSpoken]);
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

  /**
   * Single source of truth for phrase progress: committed `segments.length`.
   * - Display: Phrase (segments.length + 1) of 4 while still recording.
   * - Cue queue index: phraseIndex === segments.length (0-based slot for next clip).
   * Do NOT use cueIndex, pendingSegment, or phraseQueue length for the counter.
   */
  const phraseNumber = currentPhraseNumber(
    segments.length,
    LESSON_PHRASE_COUNT,
  );
  const phraseIndex = phraseQueueIndex(segments.length);

  const prefetchPhraseQueue = useCallback(async () => {
    if (!me) return;
    setQueueLoading(true);
    try {
      const res = await fetch("/api/cue-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerLearning: effectiveSpoken,
          speakerNative: hintLanguage,
          count: LESSON_PHRASE_COUNT,
          ...(isChineseLang(effectiveSpoken)
            ? { chineseVariant }
            : {}),
        }),
      });
      const data = (await res.json()) as { cues?: CueSuggestion[] };
      const list = Array.isArray(data.cues) ? data.cues : [];
      if (list.length > 0) {
        setPhraseQueue(list.slice(0, LESSON_PHRASE_COUNT));
        setCueFadeKey((k) => k + 1);
      }
    } catch {
      setCuesError("Couldn't load phrases — tap refresh to retry.");
    } finally {
      setQueueLoading(false);
    }
  }, [me, effectiveSpoken, hintLanguage, chineseVariant]);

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
            speakerNative: hintLanguage,
            tone,
            ...(isChineseLang(effectiveSpoken)
              ? { chineseVariant }
              : {}),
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
    [me, effectiveSpoken, hintLanguage, chineseVariant],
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
  }, [me, effectiveSpoken, hintLanguage, chineseVariant]);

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
            ...(isChineseLang(effectiveSpoken)
              ? { chineseVariant }
              : {}),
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
  }, [topic, isFreeform, me, partner?.name, effectiveSpoken, chineseVariant]);

  useEffect(() => {
    if (!cues.length || !me) {
      setCueTranslations([]);
      return;
    }
    if (effectiveSpoken === hintLanguage) {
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
            toLang: hintLanguage,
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
  }, [cues, me, effectiveSpoken, hintLanguage]);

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
    // Four slots — fill only on ✓ confirm. Pending/recording animates the next slot.
    const bars: { fill: number; isLive?: boolean; isPending?: boolean }[] = [];
    for (let i = 0; i < segments.length; i++) bars.push({ fill: 1 });
    if (pendingSegment) {
      bars.push({ fill: 0.9, isPending: true });
    } else if (recording) {
      const perSegMs =
        (maxTotalSeconds * 1000) / Math.max(1, LESSON_PHRASE_COUNT);
      const fill = Math.min(1, (seconds * 1000) / perSegMs);
      bars.push({ fill, isLive: true });
    }
    while (bars.length < LESSON_PHRASE_COUNT) bars.push({ fill: 0 });
    return bars.slice(0, LESSON_PHRASE_COUNT);
  }, [segments, pendingSegment, recording, seconds, maxTotalSeconds]);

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
          segments: payload.segments.map(({ thumbnailBase64, ...seg }) => seg),
          transcript: payload.transcript,
          durationMs: payload.durationMs,
          notes,
          // Persist what was actually spoken / which language the recorder
          // reads natively so /practice picks the right translation pair.
          phraseLang: effectiveSpoken,
          glossLang: partner?.speaks ?? hintLanguage,
          cueSuggestion: phraseQueue[0]?.cue,
          createdBy: me.name,
          authorMemberId: me.id,
          createdByRole: me.role,
          ...(isChineseLang(effectiveSpoken)
            ? { chineseVariant }
            : {}),
        }),
      });
      const { ok, data } = await parseApiJson<{
        error?: string;
        lesson: Parameters<typeof mergeLessons>[1][0];
      }>(res);
      if (!ok) throw new Error(apiErrorMessage(data, "Failed to save lesson"));
      mergeLessons(state.session.coupleId, [data.lesson]);
      router.push(
        `/lessons?sent=1&partner=${encodeURIComponent(partner?.name ?? "your partner")}`,
      );
    } catch (e) {
      setSubmitError(
        e instanceof Error ? e.message : "Could not send lesson",
      );
      setSubmitting(false);
    }
  };

  if (!state || !me) return null;

  const inviteCode = state.session.inviteCode;
  const inviteLink = inviteUrl(inviteCode, getStoredInviteToken());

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

  const rawTopicCue = cues[phraseIndex] ?? cues[0];
  const topicCue = rawTopicCue
    ? clampTwoLines(hanziForDisplay(rawTopicCue))
    : "";
  const rawTopicHint = cueTranslations[phraseIndex] ?? cueTranslations[0];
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
      ? clampTwoLines(hanziForDisplay(seedCue ?? ""))
      : cueSource === "topic"
        ? topicCue
        : queueCue?.cue
          ? clampTwoLines(hanziForDisplay(queueCue.cue))
          : "";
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
          <AppIcon icon={ChevronLeft} size={22} className="app-icon" />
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
            {inviteCopied ? (
              <AppIcon icon={Check} size={14} className="app-icon-accent" />
            ) : (
              <AppIcon icon={Copy} size={14} className="app-icon-muted" />
            )}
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
              Phrase {phraseNumber} of {LESSON_PHRASE_COUNT} — tap refresh if
              stuck
            </div>
          ) : displayCue ? (
            <div className="cam-cue-bare-stack" key={cueFadeKey}>
              <div className="cam-phrase-counter">
                Phrase {phraseNumber} of {LESSON_PHRASE_COUNT}
              </div>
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
                    <AppIcon icon={RefreshCw} size={16} className="app-icon-muted" />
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

      {/* Top-right cluster: lang pill + dice (ideas) button */}
      {!denied && !reviewOpen && !recording && (
        <div className="cam-top-actions">
          <button
            type="button"
            className="cam-lang-pill"
            onClick={() => setLangSheetOpen(true)}
            aria-label={`Speaking language: ${langName(effectiveSpoken)}`}
            title={`Speaking: ${langName(effectiveSpoken)}`}
          >
            <span className="cam-lang-name">
              {langName(effectiveSpoken)}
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
            <AppIcon icon={Dices} size={18} className="app-icon-muted" />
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
              {timeLeft}s · Phrase {phraseNumber} of {LESSON_PHRASE_COUNT}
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
                <AppIcon icon={X} size={20} className="app-icon" />
              </button>
              <div className="cam-confirm-label">Keep this one?</div>
              <button
                type="button"
                className="cam-confirm-btn cam-confirm-keep"
                onClick={handleConfirmKeep}
                aria-label="Keep this clip"
                title="Keep"
              >
                <AppIcon icon={Check} size={20} className="app-icon-accent" />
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
                <span className="icon-btn">
                  <AppIcon icon={RotateCcw} size={14} className="app-icon-muted" />
                  Redo last
                </span>
              </button>
              <button
                type="button"
                className="cam-pill-primary"
                onClick={() => {
                  setReviewIdx(0);
                  setReviewOpen(true);
                }}
              >
                Review · {segments.length}/{LESSON_PHRASE_COUNT} phrases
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
                Speech recognition not supported in this browser — phrases
                will come from your script cues.
              </div>
            )}

          {segmentCap && !recording && !pendingSegment && (
            <div className="cam-sr-warn">
              All {LESSON_PHRASE_COUNT} phrases done — tap Review to send.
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
                <AppIcon icon={X} size={18} className="app-icon-muted" />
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
                  <AppIcon
                    icon={RefreshCw}
                    size={14}
                    className="seed-surprise-arrow app-icon-muted"
                  />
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

      {/* Language sheet — one language: what you speak on camera */}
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
                <AppIcon icon={X} size={18} className="app-icon-muted" />
              </button>
            </div>
            <p className="lang-help lang-help-top">
              Choose the language you&apos;ll speak in this recording. Cues and
              speech recognition use this language; the hint below each cue is
              in <em>{langName(hintLanguage)}</em>
              {effectiveSpoken === hintLanguage
                ? " (same language — hint is hidden)"
                : ""}
              .
            </p>
            <div className="lang-chips lang-chips-full">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  className={`lang-chip ${
                    isRecordLangSelected(lang, effectiveSpoken, chineseVariant)
                      ? "active"
                      : ""
                  }`}
                  onClick={() => {
                    setSpokenLang(lang.code);
                    setRecordSpokenLangOverride(lang.code);
                    if (lang.chineseVariant) {
                      setChineseVariant(lang.chineseVariant);
                    }
                    setLangSheetOpen(false);
                  }}
                >
                  <LanguageBadge code={lang.code} />
                  {lang.displayName}
                </button>
              ))}
            </div>
            <div className="cam-sheet-actions">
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
  const phraseCount = segments.length;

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
          <AppIcon icon={X} size={20} className="app-icon" />
        </button>
        <div className="story-review-title">
          Phrase {idx + 1} of {LESSON_PHRASE_COUNT}
        </div>
        <button
          type="button"
          className="story-review-redo"
          onClick={() => onRedoSegment(current.id)}
          aria-label="Redo this one"
        >
          <span className="icon-btn">
            <AppIcon icon={RefreshCw} size={14} className="app-icon-muted" />
            Redo this
          </span>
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
        {!playing && (
          <div className="story-paused-overlay" aria-hidden>
            <AppIcon icon={Play} size={32} className="app-icon" />
          </div>
        )}
      </div>

      <div className="story-review-bottom">
        <div className="story-review-meta">
          {totalSec}s · {phraseCount} of {LESSON_PHRASE_COUNT} phrases · in{" "}
          {languageName}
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
