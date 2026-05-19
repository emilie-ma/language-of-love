"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import AppShell from "./components/AppShell";
import LangGrid from "./components/LangGrid";
import { inviteUrl, saveCoupleLocal } from "@/lib/couple-client";

type Mode = "choose" | "start" | "join" | "invite";

function OnboardingInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetJoin = searchParams.get("join");

  const [mode, setMode] = useState<Mode>(presetJoin ? "join" : "choose");
  const [name, setName] = useState("");
  const [speaks, setSpeaks] = useState("en");
  const [learning, setLearning] = useState("");
  const [partnerEmail, setPartnerEmail] = useState("");
  const [inviteCode, setInviteCode] = useState(presetJoin ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<{
    code: string;
    coupleId: string;
  } | null>(null);

  const createCouple = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/couple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name,
          speaks,
          learning,
          partnerEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create couple");
      saveCoupleLocal({ memberId: data.memberId, session: data.session });
      setCreatedInvite({
        code: data.session.inviteCode,
        coupleId: data.session.coupleId,
      });
      setMode("invite");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const joinCouple = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/couple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "join",
          inviteCode,
          name,
          speaks,
          learning,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join");
      saveCoupleLocal({ memberId: data.memberId, session: data.session });
      router.push("/home");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  if (mode === "choose") {
    return (
      <AppShell hideNav>
        <div className="onboarding page-pad">
          <h1>
            Learn <em>together</em> 💞
          </h1>
          <p>
            One of you starts — the other joins with a code. Record bite-sized video
            lessons for each other.
          </p>
          <div className="choice-grid">
            <button
              type="button"
              className="choice-card selected"
              onClick={() => setMode("start")}
            >
              <span className="emoji">🌱</span>
              <h3>Starting</h3>
              <p>I&apos;m setting up our couple space</p>
            </button>
            <button
              type="button"
              className="choice-card"
              onClick={() => setMode("join")}
            >
              <span className="emoji">🔗</span>
              <h3>Joining</h3>
              <p>I have an invite code</p>
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (mode === "invite" && createdInvite) {
    const link = inviteUrl(createdInvite.code);
    return (
      <AppShell hideNav>
        <div className="onboarding page-pad">
          <h1>
            Invite <em>your person</em>
          </h1>
          <p>
            Share this code or link. When they join, you can send each other video
            lessons.
          </p>
          <div className="invite-box">
            <div className="section-label">Invite code</div>
            <div className="invite-code">{createdInvite.code}</div>
            <p className="invite-link">{link}</p>
            <button
              type="button"
              className="copy-btn"
              onClick={() => navigator.clipboard.writeText(link)}
            >
              Copy link
            </button>
          </div>
          <button
            type="button"
            className="onboarding-btn"
            onClick={() => router.push("/home")}
          >
            Go to dashboard →
          </button>
        </div>
      </AppShell>
    );
  }

  const isJoin = mode === "join";
  const title = isJoin ? (
    <>
      Join your <em>partner</em>
    </>
  ) : (
    <>
      Start <em>together</em>
    </>
  );

  return (
    <AppShell hideNav>
      <div className="onboarding page-pad">
        <button type="button" className="back-link" onClick={() => setMode("choose")}>
          ← Back
        </button>
        <h1>{title}</h1>
        <p>
          {isJoin
            ? "Enter the invite code from your partner."
            : "Tell us about you — your partner can join next."}
        </p>

        <input
          className="text-input-field"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        {isJoin && (
          <input
            className="text-input-field"
            style={{ marginTop: 12 }}
            placeholder="Invite code"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
          />
        )}

        <div className="section-label" style={{ marginTop: 20 }}>
          Language I teach my partner
        </div>
        <LangGrid value={speaks} onChange={setSpeaks} />

        <div className="section-label" style={{ marginTop: 20 }}>
          Language I want to learn
        </div>
        <LangGrid value={learning} onChange={setLearning} exclude={[speaks]} />

        {!isJoin && (
          <input
            className="text-input-field"
            style={{ marginTop: 16 }}
            placeholder="Partner email (optional)"
            value={partnerEmail}
            onChange={(e) => setPartnerEmail(e.target.value)}
          />
        )}

        {error && <p className="form-error">{error}</p>}

        <button
          type="button"
          className="onboarding-btn"
          disabled={
            loading ||
            !name.trim() ||
            !learning ||
            (isJoin && inviteCode.length < 4)
          }
          onClick={isJoin ? joinCouple : createCouple}
        >
          {loading ? "Saving…" : isJoin ? "Join couple →" : "Create & get invite →"}
        </button>
      </div>
    </AppShell>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="app loading-screen">
          <p>Loading…</p>
        </div>
      }
    >
      <OnboardingInner />
    </Suspense>
  );
}
