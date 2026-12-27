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
import ChineseText from "../components/ChineseText";
import {
  AppIcon,
  Check,
  ChevronLeft,
  Copy,
  Dices,
  Lock,
  Play,
  RefreshCw,
  UserRound,
  X,
} from "../components/AppIcons";
import AppShell from "../components/AppShell";
import ProfileSheet from "../components/ProfileSheet";
import {
  type RecordedPayload,
  type RecordingSegment,
  useCameraRecording,
} from "@/lib/use-camera-recording";
import { useRecordButton } from "@/lib/use-record-button";
import { apiErrorMessage, parseApiJson } from "@/lib/api-response";
import {
  getCachedLessons,
  getMember,
  getPartner,
  getDefaultSpokenLang,
  getRecordSpokenLang,
  getStoredCouple,
  incrementSentLessonCount,
  mergeLessons,
  reconcileSentLessonCount,
  sentLessonCount,
  usedCueKeys,
} from "@/lib/couple-client";
import { nextEntryNumber } from "@/lib/entry-progression";
import { useCouple } from "@/lib/hooks";
import { TOPICS, type TopicId } from "@/lib/topics";
import {
  applyHanziForLang,
  getChineseVariant,
  isChineseLang,
  setChineseVariant,
} from "@/lib/chinese";
import {
  chineseVariantFromLang,
  langName,
  normalizeLangCode,
} from "@/lib/languages";
import { isCjkChar } from "@/lib/pinyin-ruby";
import {
  LESSON_PHRASE_COUNT,
  type CueSuggestion,
} from "@/lib/prompts";
import { SCENARIOS } from "@/lib/scenarios";
import {
  currentPhraseNumber,
  phraseQueueIndex,
} from "@/lib/record-phrase-index";
import { isLikelyEnglishGloss } from "@/lib/lesson-translations";
import { staticTranslationForPhrase } from "@/lib/conversation-scripts";


function clampTwoLines(text: string, perLine = 42): string {
  if (!text) return text;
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
  const { state, refresh } = useCouple();
  const me = state ? getMember(state) : null;
  const partner = state ? getPartner(state) : null;

  // Language the recorder speaks on camera — partner's learning language.
  const coupleKey = state
    ? `${state.session.coupleId}:${state.memberId}`
    : null;
  const [spokenLang, setSpokenLang] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setSpokenLang(getRecordSpokenLang(state));
  }, [state, coupleKey]);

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
    maxSegmentSeconds,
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
  const [scenarioId, setScenarioId] = useState<string>("");
  const [scenarioLabel, setScenarioLabel] = useState<string>("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(0);

  const playbackRef = useRef<HTMLVideoElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    const el = playbackRef.current;
    if (!pendingSegment || !el) return;
    el.src = pendingSegment.url;
    el.load();
    void el.play().catch(() => {
      // Safari may block autoplay with sound until user taps Keep/Redo — still show first frame.
    });
  }, [pendingSegment]);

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

  const entryNumber = useMemo(() => {
    if (!state || !me) return 1;
    const spoken = normalizeLangCode(effectiveSpoken);
    const prior = sentLessonCount(
      state.session.coupleId,
      state.memberId,
      spoken,
    );
    return nextEntryNumber(prior);
  }, [state, me, effectiveSpoken]);

  const lessonNumber = entryNumber;

  const handleProfileSaved = useCallback(async () => {
    refresh();
    const next = getStoredCouple();
    if (next) setSpokenLang(getRecordSpokenLang(next));
    await resetSegments();
    setPhraseQueue([]);
    setSeedCue(null);
    setScenarioId("");
    setScenarioLabel("");
    setCuesError(null);
  }, [refresh, resetSegments]);

  useEffect(() => {
    if (!state || !me) return;
    reconcileSentLessonCount(
      state.session.coupleId,
      state.memberId,
      effectiveSpoken,
      getCachedLessons(state.session.coupleId),
    );
  }, [state, me, effectiveSpoken]);

  const loadConversation = useCallback(
    async (opts?: { scenarioId?: string; shuffleScenario?: boolean }) => {
      if (!me) return;
      setQueueLoading(true);
      setCuesError(null);
      try {
        const res = await fetch("/api/cue-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            partnerLearning: effectiveSpoken,
            speakerNative: hintLanguage,
            count: LESSON_PHRASE_COUNT,
            entryNumber,
            usedPhraseKeys: state
              ? usedCueKeys(
                  state.session.coupleId,
                  state.memberId,
                  effectiveSpoken,
                )
              : [],
            scenarioId: opts?.scenarioId ?? scenarioId,
            shuffleScenario: opts?.shuffleScenario ?? false,
            ...(isChineseLang(effectiveSpoken) ? { chineseVariant } : {}),
          }),
        });
        const data = (await res.json()) as {
          cues?: CueSuggestion[];
          scenarioId?: string;
          scenarioLabel?: string;
        };
        const list = Array.isArray(data.cues) ? data.cues : [];
        if (list.length > 0) {
          setPhraseQueue(list.slice(0, LESSON_PHRASE_COUNT));
          if (data.scenarioId) setScenarioId(data.scenarioId);
          if (data.scenarioLabel) setScenarioLabel(data.scenarioLabel);
          setCueFadeKey((k) => k + 1);
        }
      } catch {
        setCuesError("Couldn't load conversation — try again.");
      } finally {
        setQueueLoading(false);
      }
    },
    [me, effectiveSpoken, hintLanguage, chineseVariant, scenarioId, entryNumber, state],
  );

  const shuffleScenario = useCallback(async () => {
    if (segments.length > 0) return;
    setSeedCue(null);
    setTopic("freeform");
    setCues([]);
    await loadConversation({ shuffleScenario: true });
    setInspoOpen(false);
  }, [loadConversation, segments.length]);

  const pickScenario = useCallback(
    async (id: string) => {
      if (segments.length > 0) return;
      setSeedCue(null);
      setTopic("freeform");
      setCues([]);
      await loadConversation({ scenarioId: id });
      setInspoOpen(false);
    },
    [loadConversation, segments.length],
  );

  useEffect(() => {
    if (!me) return;
    setPhraseQueue([]);
    setSeedCue(null);
    setScenarioId("");
    setScenarioLabel("");
    setCuesError(null);
    void loadConversation({ shuffleScenario: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, effectiveSpoken, hintLanguage, chineseVariant]);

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

  const handleConfirmKeep = () => {
    confirmPendingSegment();
    setSeedCue(null);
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
  const showDice =
    !recording && !reviewOpen && segments.length === 0 && !pendingSegment;
  const hasScenario = phraseQueue.length > 0;

  const recordBtn = useRecordButton({
    isRecording: recording,
    canStart:
      status === "ready" &&
      Boolean(me) &&
      hasScenario &&
      Boolean(phraseQueue[phraseIndex]?.cue) &&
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
    // Four slots — fill only on Keep confirm. Pending/recording animates the next slot.
    const bars: { fill: number; isLive?: boolean; isPending?: boolean }[] = [];
    for (let i = 0; i < segments.length; i++) bars.push({ fill: 1 });
    if (pendingSegment) {
      bars.push({ fill: 0.9, isPending: true });
    } else if (recording) {
      const fill = Math.min(1, seconds / Math.max(1, maxSegmentSeconds));
      bars.push({ fill, isLive: true });
    }
    while (bars.length < LESSON_PHRASE_COUNT) bars.push({ fill: 0 });
    return bars.slice(0, LESSON_PHRASE_COUNT);
  }, [segments, pendingSegment, recording, seconds, maxSegmentSeconds]);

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
          glossLang: "en",
          cueSuggestion: phraseQueue[0]?.cue,
          scenarioId,
          scenarioLabel,
          conversationTurns: phraseQueue.map((p) => ({
            role: "teacher" as const,
            cue: p.cue,
            hint: p.hint ?? "",
            partnerLine: p.partnerLine ?? "",
            partnerLineHint: p.partnerLineHint,
          })),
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
      incrementSentLessonCount(
        state.session.coupleId,
        state.memberId,
        effectiveSpoken,
      );
      reconcileSentLessonCount(
        state.session.coupleId,
        state.memberId,
        effectiveSpoken,
        getCachedLessons(state.session.coupleId),
      );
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

  const denied = status === "denied";
  const isRequesting = status === "requesting" || status === "idle";

  const ringCircumference = 2 * Math.PI * 36;
  const segmentProgress = recording
    ? Math.min(1, seconds / Math.max(1, maxSegmentSeconds))
    : 0;
  const ringOffset = ringCircumference * (1 - segmentProgress);

  const rawTopicCue = cues[phraseIndex] ?? cues[0];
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
  const rawDisplayCue = seedCue
    ? seedCue
    : phraseQueue.length > 0
      ? (phraseQueue[phraseIndex]?.cue ?? "")
      : cues.length > 0
        ? (cues[phraseIndex] ?? cues[0] ?? "")
        : "";
  const displayHint =
    seedCue
      ? ""
      : phraseQueue.length > 0
        ? (phraseQueue[phraseIndex]?.hint ?? "")
        : cueSource === "topic"
          ? topicHint
          : "";
  const englishDefinition =
    (isLikelyEnglishGloss(displayHint) ? displayHint.trim() : null) ||
    staticTranslationForPhrase(rawDisplayCue, hintLanguage) ||
    null;
  const cueLoading = cuesLoading || queueLoading;
  const showChineseRuby =
    isChineseLang(effectiveSpoken) ||
    [...rawDisplayCue].some(isCjkChar);

  const isLocked = recordBtn.mode === "locked";
  const segmentCap = segments.length >= targetSegments;
  const phraseTimeLeft = Math.max(0, maxSegmentSeconds - seconds);

  return (
    <div className="cam-page">
      <div className="cam-phone-frame">
      <video
        ref={attachVideo}
        className={`cam-video ${pendingSegment ? "cam-video-hidden" : ""}`}
        playsInline
        muted
        autoPlay
      />

      {pendingSegment ? (
        <video
          ref={playbackRef}
          key={pendingSegment.id}
          className="cam-video cam-video-playback"
          playsInline
          autoPlay
          loop
        />
      ) : null}

      <div className="cam-top">
        {segments.length === 0 ? (
          <button
            type="button"
            className="cam-back"
            aria-label="Back"
            onClick={() => router.back()}
          >
            <AppIcon icon={ChevronLeft} size={22} className="app-icon" />
          </button>
        ) : (
          <span aria-hidden className="cam-top-spacer" />
        )}
        <div className="cam-title">
          <span className="cam-title-main">
            for {partner?.name ?? "your partner"}
          </span>
        </div>
        <button
          type="button"
          className="cam-profile-btn"
          aria-label="Profile"
          onClick={() => setProfileOpen(true)}
        >
          <AppIcon icon={UserRound} size={20} className="app-icon" />
        </button>
      </div>

      {inviteCode && !partner && !denied && (
        <div className="invite-chip cam-invite-chip" aria-label="Invite code">
          <code>{inviteCode}</code>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(inviteCode);
              } catch {
                // ignore
              }
              setInviteCopied(true);
              setTimeout(() => setInviteCopied(false), 1500);
            }}
            title={inviteCopied ? "Copied!" : "Copy invite code"}
            aria-label="Copy invite code"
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

      {/* Toast — segment-added / SR errors */}
      {toast && !reviewOpen && (
        <div className="cam-toast">{toast}</div>
      )}

      {/* Bottom dock */}
      {!denied && !reviewOpen && (
        <div className="cam-bottom-min">
          {!pendingSegment && (
            <div className="cam-cue-bare">
              {cueLoading ? (
                <div className="cam-cue-bare-loading cam-cue-shimmer">
                  Loading conversation…
                </div>
              ) : rawDisplayCue ? (
                <div
                  className={`cam-cue-bare-stack ${recording ? "cam-cue-bare-stack-recording" : ""}`}
                  key={cueFadeKey}
                >
                  <div className="cam-cue-meta-row">
                    <span className="cam-lesson-chip">Lesson {lessonNumber}</span>
                    {scenarioLabel && (
                      <span className="cam-scenario-chip">{scenarioLabel}</span>
                    )}
                    <span className="cam-phrase-counter">
                      {recording
                        ? `${phraseTimeLeft}s · Phrase ${phraseNumber} of ${LESSON_PHRASE_COUNT}`
                        : `Phrase ${phraseNumber} of ${LESSON_PHRASE_COUNT}`}
                    </span>
                  </div>
                  <div className="cam-cue-main-row">
                    <div className="cam-cue-bare-main">
                      {englishDefinition ? (
                        <div className="cam-cue-english-def">{englishDefinition}</div>
                      ) : null}
                      <ChineseText
                        text={rawDisplayCue}
                        isChinese={showChineseRuby}
                        variant={chineseVariant}
                        className="phrase-size"
                        onDark
                        withRuby={showChineseRuby}
                        pairs={queueCue?.ruby}
                      />
                    </div>
                    {!recording && showDice && (
                      <button
                        type="button"
                        className="cam-cue-dice-btn"
                        onClick={() => void shuffleScenario()}
                        aria-label="Roll a new situation"
                        title="Roll a new situation"
                      >
                        <AppIcon icon={Dices} size={22} className="app-icon" />
                      </button>
                    )}
                  </div>
                </div>
              ) : null}
              {cuesError && <div className="cam-cue-error">{cuesError}</div>}
            </div>
          )}

          {/* Post-segment confirm row: Redo / Keep */}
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
                undo last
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
                  className="ring-fg recording-ring"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="cam-locked-square recording-square" aria-hidden />
            </button>
          ) : pendingSegment ? null : (
            <div className="cam-record-wrap">
              {recording && recordBtn.mode === "held" ? (
                <div
                  className="cam-lock-target"
                  style={{
                    opacity: Math.min(
                      1,
                      0.45 +
                        Math.max(0, -recordBtn.dragOffset.x / 40) * 0.55,
                    ),
                    transform: `scale(${0.92 + Math.min(1, Math.max(0, -recordBtn.dragOffset.x / 40)) * 0.12})`,
                  }}
                  aria-hidden
                >
                  <AppIcon icon={Lock} size={22} className="app-icon-on-dark" />
                </div>
              ) : null}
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
                    className={`ring-fg ${recording ? "recording-ring" : ""}`}
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <span
                  className={`cam-record-dot ${recording ? "stop recording-dot" : ""}`}
                  aria-hidden
                />
              </button>
            </div>
          )}

          {recording && recordBtn.mode === "held" ? (
            <div className="cam-lock-hint">Drag left to lock</div>
          ) : null}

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

      {/* Situations sheet — pick a scenario or write custom cues */}
      {inspoOpen && (
        <div
          className="cam-sheet"
          role="dialog"
          aria-label="Situations"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspoOpen(false);
          }}
        >
          <div className="cam-sheet-card cam-sheet-ideas">
            <div className="cam-sheet-header">
              <h3 className="cam-sheet-title">Situations</h3>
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
                Situations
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
                  onClick={() => void shuffleScenario()}
                  disabled={segments.length > 0}
                >
                  Random situation
                  <AppIcon
                    icon={Dices}
                    size={14}
                    className="seed-surprise-arrow app-icon-muted"
                  />
                </button>
                <ul className="seed-list">
                  {SCENARIOS.map((scenario) => (
                    <li key={scenario.id}>
                      <button
                        type="button"
                        className={`seed-item ${scenario.id === scenarioId ? "active" : ""}`}
                        onClick={() => void pickScenario(scenario.id)}
                        disabled={segments.length > 0}
                      >
                        {scenario.label}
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

      {/* Story-format review modal */}
      {reviewOpen && segments.length > 0 && (
        <SegmentReview
          segments={segments}
          phrases={
            phraseQueue.length > 0
              ? phraseQueue.map((p) => p.cue)
              : segments.map((_, i) => cues[i] ?? `phrase ${i + 1}`)
          }
          isChinese={
            isChineseLang(effectiveSpoken) ||
            phraseQueue.some((p) => [...p.cue].some(isCjkChar))
          }
          chineseVariant={chineseVariant}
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

      {profileOpen && state && (
        <ProfileSheet
          state={state}
          onClose={() => setProfileOpen(false)}
          onSaved={() => void handleProfileSaved()}
          onAvatarSaved={refresh}
        />
      )}
      </div>
    </div>
  );
}

interface SegmentReviewProps {
  segments: RecordingSegment[];
  phrases: string[];
  isChinese: boolean;
  chineseVariant: import("@/lib/chinese").ChineseVariant;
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
  phrases,
  isChinese,
  chineseVariant,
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
  const [progress, setProgress] = useState(0);

  const current = segments[idx];
  const currentPhrase = phrases[idx] ?? "";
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
        setPlaying(true);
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
      if (idx + 1 < segments.length) selectPhrase(idx + 1);
    } else {
      if (idx > 0) selectPhrase(idx - 1);
      else if (videoRef.current) videoRef.current.currentTime = 0;
    }
  };

  const selectPhrase = (i: number) => {
    setIdx(i);
    setPlaying(true);
    setProgress(0);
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

        <div className="story-review-phrases" role="list">
          {segments.map((seg, i) => (
            <button
              key={seg.id}
              type="button"
              role="listitem"
              className={`story-review-phrase ${i === idx ? "active" : ""}`}
              onClick={() => selectPhrase(i)}
            >
              <span className="story-review-phrase-num">{i + 1}</span>
              <span className="story-review-phrase-text">
                <ChineseText
                  text={phrases[i] ?? ""}
                  isChinese={isChinese}
                  variant={chineseVariant}
                  onDark
                />
              </span>
              <span className="story-review-phrase-play">
                {i === idx && playing ? "playing" : "play"}
              </span>
            </button>
          ))}
        </div>

        {currentPhrase ? (
          <div className="story-review-current-phrase">
            <ChineseText
              text={currentPhrase}
              isChinese={isChinese}
              variant={chineseVariant}
              onDark
              className="phrase-size"
            />
          </div>
        ) : null}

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
      <AppShell>
        <Suspense
          fallback={
            <div className="cam-page cam-loading">
              <p>Loading…</p>
            </div>
          }
        >
          <RecordContent />
        </Suspense>
      </AppShell>
    </CoupleGuard>
  );
}
