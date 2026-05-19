"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import CoupleGuard from "../components/CoupleGuard";
import VideoRecorder, { type RecordedPayload } from "../components/VideoRecorder";
import {
  getMember,
  getPartner,
  mergeLessons,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import { TOPICS, type TopicId, topicById } from "@/lib/topics";
import { langName } from "@/lib/languages";

type Step = "topic" | "script" | "record";
type FreeformMode = "script" | "raw";

function RecordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTopic = searchParams.get("topic");
  const initialTopic: TopicId =
    requestedTopic && TOPICS.some((t) => t.id === requestedTopic)
      ? (requestedTopic as TopicId)
      : "daily";
  const { state } = useCouple();
  const [step, setStep] = useState<Step>("topic");
  const [topic, setTopic] = useState<TopicId>(initialTopic);
  const [script, setScript] = useState<string[]>([]);
  const [customFreeform, setCustomFreeform] = useState("");
  const [freeformMode, setFreeformMode] = useState<FreeformMode>("script");
  const [notes, setNotes] = useState("");
  const [loadingScript, setLoadingScript] = useState(false);
  const [recorded, setRecorded] = useState<RecordedPayload | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const me = state ? getMember(state) : null;
  const partner = state ? getPartner(state) : null;

  const isFreeform = topic === "freeform";
  const isRawMode = isFreeform && freeformMode === "raw";

  const currentTopic = useMemo(() => topicById(topic), [topic]);

  if (!state || !me) return null;

  const generateScript = async () => {
    setLoadingScript(true);
    setError(null);
    try {
      const res = await fetch("/api/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          targetLanguage: me.speaks,
          partnerName: partner?.name ?? "my love",
          recorderName: me.name,
          customPrompt: isFreeform ? customFreeform : undefined,
        }),
      });
      const data = await res.json();
      setScript(data.lines ?? []);
      setStep("script");
    } catch {
      setError("Could not generate script. Try again.");
    } finally {
      setLoadingScript(false);
    }
  };

  const skipScriptForRaw = () => {
    setScript([]);
    setStep("record");
  };

  const submitLesson = async () => {
    if (!recorded) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coupleId: state.session.coupleId,
          topic,
          script,
          videoDataUrl: recorded.dataUrl,
          transcript: recorded.transcript,
          durationMs: recorded.durationMs,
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
      setError(e instanceof Error ? e.message : "Could not send lesson");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="page page-pad">
        <div className="discover-header">
          <h1>
            Record for <em>{partner?.name ?? "partner"}</em>
          </h1>
          <p>
            Teaching {langName(me.speaks)} — they&apos;ll practice your phrases
          </p>
        </div>

        {step === "topic" && (
          <>
            <div className="section-label" style={{ padding: "0 20px" }}>
              Pick a topic
            </div>
            <div className="topic-grid">
              {TOPICS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`topic-chip ${topic === t.id ? "selected" : ""}`}
                  onClick={() => setTopic(t.id as TopicId)}
                >
                  <span className="emoji">{t.emoji}</span>
                  <span className="label">{t.label}</span>
                  <span className="topic-hint">{t.hint}</span>
                </button>
              ))}
            </div>

            {isFreeform && (
              <div className="freeform-box">
                <div className="freeform-toggle">
                  <button
                    type="button"
                    className={`pill ${freeformMode === "script" ? "active" : ""}`}
                    onClick={() => setFreeformMode("script")}
                  >
                    Write a script
                  </button>
                  <button
                    type="button"
                    className={`pill ${freeformMode === "raw" ? "active" : ""}`}
                    onClick={() => setFreeformMode("raw")}
                  >
                    Just record
                  </button>
                </div>
                {freeformMode === "script" ? (
                  <textarea
                    className="freeform-textarea"
                    placeholder="Just talk to them — say anything you want them to learn"
                    value={customFreeform}
                    onChange={(e) => setCustomFreeform(e.target.value)}
                    rows={4}
                  />
                ) : (
                  <p className="freeform-note">
                    Skip the script entirely — your live transcript becomes the
                    drills.
                  </p>
                )}
              </div>
            )}

            {error && <p className="form-error">{error}</p>}

            <div style={{ padding: "16px 20px" }}>
              {isRawMode ? (
                <button
                  type="button"
                  className="onboarding-btn"
                  onClick={skipScriptForRaw}
                >
                  Skip script · Go to record →
                </button>
              ) : (
                <button
                  type="button"
                  className="onboarding-btn"
                  disabled={loadingScript}
                  onClick={generateScript}
                >
                  {loadingScript
                    ? "Writing your script…"
                    : isFreeform && customFreeform.trim()
                      ? "Polish my words →"
                      : "Generate script →"}
                </button>
              )}
            </div>
          </>
        )}

        {step === "script" && (
          <>
            <div className="script-box">
              <div className="section-label">Say this on camera</div>
              {script.length === 0 ? (
                <p className="drill-note">
                  No script — you&apos;re recording raw. We&apos;ll use your
                  live transcript for drills.
                </p>
              ) : (
                script.map((line, i) => (
                  <div key={i} className="script-line">
                    {line}
                  </div>
                ))
              )}
            </div>
            <div style={{ padding: "0 20px 12px" }}>
              <button
                type="button"
                className="btn-secondary cta-secondary"
                style={{ width: "100%", marginBottom: 8 }}
                onClick={() => setStep("topic")}
              >
                ← Change topic
              </button>
              <button
                type="button"
                className="onboarding-btn"
                onClick={() => setStep("record")}
              >
                Ready to record →
              </button>
            </div>
          </>
        )}

        {step === "record" && (
          <>
            {currentTopic && (
              <p className="topic-recap">
                <span>
                  {currentTopic.emoji} {currentTopic.label}
                </span>
                {recorded?.recognitionSupported === false && (
                  <span className="topic-recap-warn">
                    Live transcript not supported in this browser — drills will
                    come from your script.
                  </span>
                )}
              </p>
            )}
            <VideoRecorder
              onRecorded={setRecorded}
              language={me.speaks}
            />
            <div className="notes-box">
              <div className="section-label">
                Note for your partner (optional)
              </div>
              <textarea
                className="freeform-textarea"
                placeholder="A little context — what you were thinking, an inside joke, anything 💌"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            {error && <p className="form-error">{error}</p>}
            <div style={{ padding: "0 20px 24px" }}>
              <button
                type="button"
                className="onboarding-btn"
                disabled={!recorded || submitting}
                onClick={submitLesson}
              >
                {submitting ? "Sending…" : "Send lesson to partner 💌"}
              </button>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function RecordPage() {
  return (
    <CoupleGuard>
      <Suspense
        fallback={
          <div className="app loading-screen">
            <p>Loading…</p>
          </div>
        }
      >
        <RecordContent />
      </Suspense>
    </CoupleGuard>
  );
}
