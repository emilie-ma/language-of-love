"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import AppShell from "../components/AppShell";
import CoupleGuard from "../components/CoupleGuard";
import VideoRecorder from "../components/VideoRecorder";
import {
  getMember,
  getPartner,
  mergeLessons,
} from "@/lib/couple-client";
import { useCouple } from "@/lib/hooks";
import { TOPICS, type TopicId } from "@/lib/topics";
import { langName } from "@/lib/languages";

function RecordContent() {
  const router = useRouter();
  const { state } = useCouple();
  const [step, setStep] = useState<"topic" | "script" | "record">("topic");
  const [topic, setTopic] = useState<TopicId>("daily");
  const [script, setScript] = useState<string[]>([]);
  const [loadingScript, setLoadingScript] = useState(false);
  const [videoDataUrl, setVideoDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!state) return null;
  const me = getMember(state);
  const partner = getPartner(state);
  if (!me) return null;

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

  const submitLesson = async () => {
    if (!videoDataUrl) return;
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
          videoDataUrl,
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
                  onClick={() => setTopic(t.id)}
                >
                  <span className="emoji">{t.emoji}</span>
                  <span className="label">{t.label}</span>
                </button>
              ))}
            </div>
            {error && <p className="form-error">{error}</p>}
            <div style={{ padding: "16px 20px" }}>
              <button
                type="button"
                className="onboarding-btn"
                disabled={loadingScript}
                onClick={generateScript}
              >
                {loadingScript ? "Writing your script…" : "Generate script →"}
              </button>
            </div>
          </>
        )}

        {step === "script" && (
          <>
            <div className="script-box">
              <div className="section-label">Say this on camera</div>
              {script.map((line, i) => (
                <div key={i} className="script-line">
                  {line}
                </div>
              ))}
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
            <VideoRecorder onRecorded={setVideoDataUrl} />
            {error && <p className="form-error">{error}</p>}
            <div style={{ padding: "0 20px 24px" }}>
              <button
                type="button"
                className="onboarding-btn"
                disabled={!videoDataUrl || submitting}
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
      <RecordContent />
    </CoupleGuard>
  );
}
