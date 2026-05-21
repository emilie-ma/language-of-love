"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import AppShell from "./components/AppShell";
import LangGrid from "./components/LangGrid";
import { inviteUrl, saveCoupleLocal } from "@/lib/couple-client";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

type Mode = "choose" | "form" | "invite";
type FormKind = "start" | "join";
type FormStep = "name" | "languages";

function ProgressDots({
  total,
  current,
}: {
  total: number;
  current: number;
}) {
  return (
    <div className="progress-dots" aria-hidden>
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={`progress-dot ${i <= current ? "filled" : ""}`}
        />
      ))}
    </div>
  );
}

function OnboardingInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetJoin = searchParams.get("join")?.trim().toUpperCase() ?? "";
  const presetToken = searchParams.get("token")?.trim() ?? "";

  const [mode, setMode] = useState<Mode>(presetJoin ? "form" : "choose");
  const [kind, setKind] = useState<FormKind>(presetJoin ? "join" : "start");
  const [formStep, setFormStep] = useState<FormStep>("name");
  const [name, setName] = useState("");
  const [speaks, setSpeaks] = useState("en");
  const [learning, setLearning] = useState("");
  const [partnerEmail, setPartnerEmail] = useState("");
  const [inviteCode, setInviteCode] = useState(presetJoin ?? "");
  const [inviteToken, setInviteToken] = useState(presetToken);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<{
    code: string;
    coupleId: string;
    token?: string | null;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [emailStatus, setEmailStatus] = useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [autoRedirectIn, setAutoRedirectIn] = useState<number | null>(null);

  useEffect(() => {
    if (autoRedirectIn === null) return;
    if (autoRedirectIn <= 0) {
      router.push("/record");
      return;
    }
    const id = window.setTimeout(
      () => setAutoRedirectIn((n) => (n ?? 0) - 1),
      1000,
    );
    return () => clearTimeout(id);
  }, [autoRedirectIn, router]);

  const startKind = (k: FormKind) => {
    setKind(k);
    setMode("form");
    setFormStep("name");
  };

  const sendInviteEmail = async (params: {
    to: string;
    starterName: string;
    code: string;
    link: string;
  }) => {
    setEmailStatus("sending");
    setEmailError(null);
    try {
      const res = await fetch("/api/send-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not send invite email");
      }
      setEmailStatus("sent");
    } catch (e) {
      setEmailStatus("error");
      setEmailError(
        e instanceof Error ? e.message : "Could not send invite email",
      );
    }
  };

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
          partnerEmail: partnerEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create couple");
      saveCoupleLocal(
        { memberId: data.memberId, session: data.session },
        data.inviteToken,
      );
      const invite = {
        code: data.session.inviteCode,
        coupleId: data.session.coupleId,
        token: data.inviteToken ?? null,
      };
      setCreatedInvite(invite);
      setMode("invite");
      const link = inviteUrl(invite.code, invite.token);
      void sendInviteEmail({
        to: partnerEmail.trim(),
        starterName: name.trim(),
        code: invite.code,
        link,
      });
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
          inviteCode: inviteCode.trim().toUpperCase(),
          inviteToken: inviteToken.trim() || undefined,
          name,
          speaks,
          learning,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join");
      saveCoupleLocal(
        { memberId: data.memberId, session: data.session },
        data.inviteToken,
      );
      router.push("/record");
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
            One of you starts — the other joins with a code. Record bite-sized
            video lessons for each other.
          </p>
          <div className="choice-grid">
            <button
              type="button"
              className="choice-card selected"
              onClick={() => startKind("start")}
            >
              <span className="emoji">🌱</span>
              <h3>Starting</h3>
              <p>I&apos;m setting up our couple space</p>
            </button>
            <button
              type="button"
              className="choice-card"
              onClick={() => startKind("join")}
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
    const link = inviteUrl(createdInvite.code, createdInvite.token);
    const handleCopyCode = async () => {
      try {
        await navigator.clipboard.writeText(createdInvite.code);
      } catch {
        // ignore
      }
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    };
    const handleCopyLink = async () => {
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        // ignore
      }
      setCopiedLink(true);
      if (autoRedirectIn === null) setAutoRedirectIn(5);
      window.setTimeout(() => setCopiedLink(false), 2000);
    };
    const handleShare = async () => {
      const nav = navigator as Navigator & {
        share?: (data: ShareData) => Promise<void>;
      };
      if (nav.share) {
        try {
          await nav.share({
            title: "Language of Love",
            text: `Join me on Language of Love — code ${createdInvite.code}`,
            url: link,
          });
          if (autoRedirectIn === null) setAutoRedirectIn(5);
        } catch {
          // user cancelled — fine
        }
      } else {
        await handleCopyLink();
      }
    };
    const handleResendEmail = () => {
      void sendInviteEmail({
        to: partnerEmail.trim(),
        starterName: name.trim(),
        code: createdInvite.code,
        link,
      });
    };
    return (
      <AppShell hideNav>
        <div className="onboarding page-pad">
          <h1>
            Invite <em>your person</em>
          </h1>
          <p>
            Share your code or link — as soon as they join, your welcome lesson
            is waiting for them.
          </p>

          {emailStatus === "sent" && (
            <p className="invite-email-status success">
              Invite sent to {partnerEmail.trim()}
            </p>
          )}
          {emailStatus === "sending" && (
            <p className="invite-email-status">Sending invite email…</p>
          )}
          {emailStatus === "error" && (
            <div className="invite-email-status error">
              <p>{emailError ?? "Could not send email"}</p>
              <button
                type="button"
                className="copy-btn"
                onClick={handleResendEmail}
              >
                Resend email
              </button>
            </div>
          )}

          <div className="invite-code-card">
            <div className="section-label">Your invite code</div>
            <div className="invite-code-hero">{createdInvite.code}</div>
            <p className="invite-code-hint">
              Or send them the code: {createdInvite.code}
            </p>
          </div>

          <div className="invite-action-row">
            <button type="button" className="copy-btn" onClick={handleCopyCode}>
              {copiedCode ? "Copied!" : "Copy code"}
            </button>
            <button type="button" className="copy-btn" onClick={handleCopyLink}>
              {copiedLink ? "Copied!" : "Copy link"}
            </button>
          </div>
          <div className="invite-action-row">
            <button
              type="button"
              className="copy-btn primary"
              onClick={handleShare}
            >
              Share invite
            </button>
          </div>

          {autoRedirectIn !== null ? (
            <div className="redirect-tip">
              <p>
                Recording space in {Math.max(0, autoRedirectIn)}s
              </p>
              <div className="invite-action-row">
                <button
                  type="button"
                  className="copy-btn"
                  onClick={() => setAutoRedirectIn(null)}
                >
                  Stay here
                </button>
                <button
                  type="button"
                  className="copy-btn primary"
                  onClick={() => router.push("/record")}
                >
                  Go now →
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="onboarding-btn"
              onClick={() => router.push("/record")}
            >
              Record their first lesson →
            </button>
          )}
          <button
            type="button"
            className="btn-secondary cta-secondary"
            style={{ marginTop: 10 }}
            onClick={() => router.push("/lessons")}
          >
            Go to lessons
          </button>
        </div>
      </AppShell>
    );
  }

  const isJoin = kind === "join";
  const totalSteps = 2;
  const currentStep = formStep === "name" ? 0 : 1;
  const title = isJoin ? (
    <>
      Join your <em>partner</em>
    </>
  ) : (
    <>
      Start <em>together</em>
    </>
  );

  const normalizedInvite = inviteCode.trim().toUpperCase();
  const emailValid = isValidEmail(partnerEmail);
  const canAdvanceFromName =
    name.trim().length > 0 &&
    (isJoin ? normalizedInvite.length === 6 : emailValid);
  const canSubmit =
    !loading &&
    name.trim().length > 0 &&
    Boolean(learning) &&
    Boolean(speaks) &&
    (isJoin ? normalizedInvite.length === 6 : emailValid);

  return (
    <AppShell hideNav>
      <div className="onboarding page-pad">
        <button
          type="button"
          className="back-link"
          onClick={() =>
            formStep === "languages" ? setFormStep("name") : setMode("choose")
          }
        >
          ← Back
        </button>
        <ProgressDots total={totalSteps} current={currentStep} />
        <h1>{title}</h1>
        <p>
          {isJoin
            ? presetToken
              ? "You're joining from an invite link."
              : "Open the full invite link from your partner if you have it — or enter the 6-character code."
            : "Tell us about you — your partner can join next."}
        </p>

        {formStep === "name" && (
          <>
            <input
              className="text-input-field"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />

            {isJoin && (
              <input
                className="text-input-field"
                style={{ marginTop: 12 }}
                placeholder="Invite code (6 characters)"
                value={inviteCode}
                maxLength={6}
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) =>
                  setInviteCode(e.target.value.trim().toUpperCase())
                }
              />
            )}

            {!isJoin && (
              <input
                className="text-input-field"
                style={{ marginTop: 12 }}
                placeholder="Partner's email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={partnerEmail}
                onChange={(e) => setPartnerEmail(e.target.value)}
              />
            )}

            {error && <p className="form-error">{error}</p>}

            <button
              type="button"
              className="onboarding-btn"
              style={{ marginTop: 16 }}
              disabled={!canAdvanceFromName}
              onClick={() => setFormStep("languages")}
            >
              Next →
            </button>
          </>
        )}

        {formStep === "languages" && (
          <>
            <div className="section-label" style={{ marginTop: 12 }}>
              Language I teach my partner
            </div>
            <LangGrid value={speaks} onChange={setSpeaks} />

            <div className="section-label" style={{ marginTop: 20 }}>
              Language I want to learn
            </div>
            <LangGrid
              value={learning}
              onChange={setLearning}
              exclude={[speaks]}
            />

            {error && <p className="form-error">{error}</p>}

            <button
              type="button"
              className="onboarding-btn"
              disabled={!canSubmit}
              onClick={isJoin ? joinCouple : createCouple}
            >
              {loading
                ? "Saving…"
                : isJoin
                  ? "Join couple →"
                  : "Create & get invite →"}
            </button>
          </>
        )}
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
