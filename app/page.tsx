"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import AppShell from "./components/AppShell";
import {
  AppIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Sprout,
  Users,
} from "./components/AppIcons";
import LangGrid from "./components/LangGrid";
import { apiErrorMessage, parseApiJson } from "@/lib/api-response";
import { getStoredCouple, saveCoupleLocal } from "@/lib/couple-client";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

type Mode = "choose" | "form" | "invite" | "signin";
type FormKind = "start" | "join";
type StarterStep = "profile" | "languages" | "partner";
type JoinStep = "details";
type FormStep = StarterStep | JoinStep;

function OnboardingProgress({
  total,
  current,
}: {
  total: number;
  current: number;
}) {
  return (
    <div
      className="onboarding-progress"
      role="progressbar"
      aria-valuenow={current + 1}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-label={`Step ${current + 1} of ${total}`}
    >
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={`onboarding-progress-segment ${i <= current ? "filled" : ""}`}
        />
      ))}
    </div>
  );
}

function OnboardingStepHeader({
  step,
  total,
  title,
}: {
  step: number;
  total: number;
  title: string;
}) {
  return (
    <header className="onboarding-header">
      <div className="onboarding-step-num" aria-hidden>
        {step}
      </div>
      <OnboardingProgress total={total} current={step - 1} />
      <h1
        className="onboarding-step-heading"
        style={{ fontWeight: 400, fontStyle: "normal" }}
      >
        {title}
      </h1>
    </header>
  );
}

function OnboardingInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetJoin = searchParams.get("join")?.trim().toUpperCase() ?? "";
  const presetToken = searchParams.get("token")?.trim() ?? "";
  const presetSignIn = searchParams.get("signin") === "1";

  const [mode, setMode] = useState<Mode>(
    presetJoin ? "form" : presetSignIn ? "signin" : "choose",
  );
  const [kind, setKind] = useState<FormKind>(presetJoin ? "join" : "start");
  const [formStep, setFormStep] = useState<FormStep>(
    presetJoin ? "details" : "profile",
  );
  const [name, setName] = useState("");
  const [starterEmail, setStarterEmail] = useState("");
  const [speaks, setSpeaks] = useState("en");
  const [learning, setLearning] = useState("");
  const [partnerEmail, setPartnerEmail] = useState("");
  const [inviteCode, setInviteCode] = useState(presetJoin ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<{
    code: string;
    coupleId: string;
    token?: string | null;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [emailStatus, setEmailStatus] = useState<
    "idle" | "sending" | "sent" | "manual" | "error"
  >("idle");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [signInEmail, setSignInEmail] = useState("");
  const [signInStatus, setSignInStatus] = useState<
    "idle" | "sending" | "sent" | "error"
  >("idle");
  const [signInMessage, setSignInMessage] = useState<string | null>(null);
  const [joinRecoverable, setJoinRecoverable] = useState(false);

  const startSignIn = () => {
    setMode("signin");
    setError(null);
    setSignInStatus("idle");
    setSignInMessage(null);
  };

  const startKind = (k: FormKind) => {
    setJoinRecoverable(false);
    setKind(k);
    setMode("form");
    setFormStep(k === "join" ? "details" : "profile");
    setError(null);
  };

  const sendInviteEmail = async (params: {
    to: string;
    starterName: string;
    coupleId: string;
  }) => {
    setEmailStatus("sending");
    setEmailError(null);
    try {
      const res = await fetch("/api/send-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const { ok, data } = await parseApiJson<{
        error?: string;
        configured?: boolean;
        code?: string;
      }>(res);
      if (!ok) {
        if (res.status === 503 && data.configured === false) {
          setEmailStatus("manual");
          return;
        }
        throw new Error(apiErrorMessage(data, "Could not send invite email"));
      }
      if (data.code) {
        setCreatedInvite((prev) =>
          prev ? { ...prev, code: data.code! } : prev,
        );
        const stored = getStoredCouple();
        if (stored && stored.session.coupleId === params.coupleId) {
          saveCoupleLocal({
            memberId: stored.memberId,
            session: { ...stored.session, inviteCode: data.code! },
          });
        }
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
          starterEmail: starterEmail.trim(),
          speaks,
          learning,
          partnerEmail: partnerEmail.trim(),
        }),
      });
      const { ok, data } = await parseApiJson<{
        error?: string;
        memberId: string;
        session: Parameters<typeof saveCoupleLocal>[0]["session"];
        inviteToken?: string | null;
      }>(res);
      if (!ok) throw new Error(apiErrorMessage(data, "Could not create couple"));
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
      void sendInviteEmail({
        to: partnerEmail.trim(),
        starterName: name.trim(),
        coupleId: invite.coupleId,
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
    setJoinRecoverable(false);
    try {
      const normalizedCode = inviteCode.trim().toUpperCase();
      const inviteToken =
        presetToken ||
        (typeof window !== "undefined"
          ? (() => {
              try {
                return localStorage.getItem("lol_invite_token")?.trim() ?? "";
              } catch {
                return "";
              }
            })()
          : "");

      const res = await fetch("/api/couple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "join",
          inviteCode: normalizedCode,
          ...(inviteToken ? { inviteToken } : {}),
          name,
        }),
      });
      const { ok, data } = await parseApiJson<{
        error?: string;
        linked?: boolean;
        expired?: boolean;
        recoverable?: boolean;
        memberId: string;
        session: Parameters<typeof saveCoupleLocal>[0]["session"];
        inviteToken?: string | null;
      }>(res);
      if (!ok) {
        let message = apiErrorMessage(data, "Could not join");
        if (data.recoverable) {
          setJoinRecoverable(true);
        }
        if (
          res.status === 404 &&
          typeof window !== "undefined" &&
          window.location.hostname === "localhost"
        ) {
          message +=
            " Local dev doesn't share invite codes with the live app — use https://language-of-love.vercel.app to join.";
        }
        throw new Error(message);
      }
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

  const sendSignInLink = async () => {
    setSignInStatus("sending");
    setSignInMessage(null);
    try {
      const res = await fetch("/api/auth/send-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: signInEmail.trim() }),
      });
      const { ok, data } = await parseApiJson<{
        error?: string;
        message?: string;
        configured?: boolean;
        hint?: string;
        previewLink?: string;
      }>(res);
      if (!ok) {
        if (res.status === 503 && data.configured === false) {
          throw new Error(
            data.hint ??
              "Email sign-in is not set up yet — use your invite code or ask your partner.",
          );
        }
        throw new Error(apiErrorMessage(data, "Could not send sign-in link"));
      }
      setSignInStatus("sent");
      let msg =
        data.message ??
        "If we found an account for that email, a sign-in link is on its way.";
      if (data.previewLink) {
        msg += `\n\nDev link (tap or copy):\n${data.previewLink}`;
      }
      setSignInMessage(msg);
    } catch (e) {
      setSignInStatus("error");
      setSignInMessage(
        e instanceof Error ? e.message : "Could not send sign-in link",
      );
    }
  };

  if (mode === "choose") {
    return (
      <AppShell hideNav>
        <div className="onboarding onboarding-choose page-pad">
          <p className="onboarding-eyebrow">Language of Love</p>
          <div className="choice-grid-onboarding">
            <button
              type="button"
              className="choice-card-onboarding"
              onClick={() => startKind("start")}
            >
              <span className="choice-icon-wrap" aria-hidden>
                <AppIcon icon={Sprout} size={22} className="app-icon-accent" />
              </span>
              <h3>Start</h3>
            </button>
            <button
              type="button"
              className="choice-card-onboarding"
              onClick={() => startKind("join")}
            >
              <span className="choice-icon-wrap" aria-hidden>
                <AppIcon icon={Users} size={22} className="app-icon-accent" />
              </span>
              <h3>Join partner</h3>
            </button>
          </div>
          <button
            type="button"
            className="onboarding-text-link"
            onClick={startSignIn}
          >
            Welcome back — sign in with email
          </button>
        </div>
      </AppShell>
    );
  }

  if (mode === "signin") {
    return (
      <AppShell hideNav>
        <div className="onboarding page-pad">
          <button
            type="button"
            className="back-link"
            onClick={() => setMode("choose")}
          >
            <span className="icon-btn">
              <AppIcon icon={ChevronLeft} size={16} />
              Back
            </span>
          </button>
          <OnboardingStepHeader step={1} total={1} title="Welcome back" />
          <div className="onboarding-field-group">
            <input
              className="text-input-field"
              type="email"
              placeholder="Your email"
              value={signInEmail}
              onChange={(e) => setSignInEmail(e.target.value)}
              autoFocus
              autoComplete="email"
            />
          </div>
          <p className="onboarding-hint">
            We&apos;ll email you a link — no password. Use the same email you
            entered when you started or were invited. You don&apos;t need a new
            account each time — log out, then sign back in here.
          </p>
          <p className="onboarding-hint">
            Testing fresh onboarding? Use Gmail +tags (e.g. you+starter@gmail.com
            and you+partner@gmail.com) — only two addresses needed.
          </p>
          {signInMessage && (
            <p
              className={
                signInStatus === "error" ? "form-error" : "onboarding-hint"
              }
            >
              {signInMessage}
            </p>
          )}
          <button
            type="button"
            className="onboarding-btn"
            disabled={!isValidEmail(signInEmail) || signInStatus === "sending"}
            onClick={() => void sendSignInLink()}
          >
            {signInStatus === "sending" ? "Sending…" : "Email me a link"}
          </button>
        </div>
      </AppShell>
    );
  }

  if (mode === "invite" && createdInvite) {
    const handleCopyCode = async () => {
      try {
        await navigator.clipboard.writeText(createdInvite.code);
      } catch {
        // ignore
      }
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    };
    return (
      <AppShell hideNav>
        <div className="onboarding page-pad invite-minimal">
          <div className="onboarding-done">
            <AppIcon icon={Check} size={32} className="app-icon-accent" />
            <h1
              className="onboarding-step-heading"
              style={{ fontWeight: 400, fontStyle: "normal" }}
            >
              Done
            </h1>
          </div>

          {emailStatus === "sent" && (
            <p className="invite-email-status success subtle">
              Invite sent to {partnerEmail.trim()}
            </p>
          )}
          {emailStatus === "sending" && (
            <p className="invite-email-subtle">Sending invite email…</p>
          )}
          {emailStatus === "error" && (
            <p className="invite-email-subtle invite-email-error">
              {emailError ?? "Could not send email"}
            </p>
          )}

          <div className="invite-code-card">
            <div className="invite-code-hero">{createdInvite.code}</div>
          </div>

          <button
            type="button"
            className="onboarding-btn invite-copy-btn"
            onClick={handleCopyCode}
          >
            {copiedCode ? "Copied" : "Copy code"}
          </button>

          <button
            type="button"
            className="invite-secondary-link"
            onClick={() => router.push("/record")}
          >
            <span className="icon-btn">
              Record their first lesson
              <AppIcon icon={ChevronRight} size={14} />
            </span>
          </button>

          <button
            type="button"
            className="invite-text-link"
            onClick={() => router.push("/lessons")}
          >
            Go to lessons
          </button>
        </div>
      </AppShell>
    );
  }

  const isJoin = kind === "join";
  const totalSteps = isJoin ? 1 : 3;
  const stepNumber = isJoin
    ? 1
    : formStep === "profile"
      ? 1
      : formStep === "languages"
        ? 2
        : 3;
  const stepTitle = isJoin
    ? "Join partner"
    : formStep === "profile"
      ? "Your details"
      : formStep === "languages"
        ? "Languages"
        : "Invite your partner";

  const normalizedInvite = inviteCode.trim().toUpperCase();
  const myEmailValid = isValidEmail(starterEmail);
  const partnerEmailValid = isValidEmail(partnerEmail);
  const canJoin = name.trim().length > 0 && normalizedInvite.length === 6;
  const canAdvanceProfile = name.trim().length > 0 && myEmailValid;
  const canAdvanceLanguages = Boolean(speaks) && Boolean(learning);
  const canCreate =
    !loading &&
    name.trim().length > 0 &&
    myEmailValid &&
    Boolean(learning) &&
    Boolean(speaks) &&
    partnerEmailValid;

  const goBack = () => {
    if (isJoin) {
      setMode("choose");
      return;
    }
    if (formStep === "partner") setFormStep("languages");
    else if (formStep === "languages") setFormStep("profile");
    else setMode("choose");
  };

  return (
    <AppShell hideNav>
      <div className="onboarding page-pad">
        <button type="button" className="back-link" onClick={goBack}>
          <span className="icon-btn">
            <AppIcon icon={ChevronLeft} size={16} />
            Back
          </span>
        </button>

        <OnboardingStepHeader
          step={stepNumber}
          total={totalSteps}
          title={stepTitle}
        />

        {isJoin && formStep === "details" && (
          <>
            <div className="onboarding-field-group">
              <input
                className="text-input-field"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
              <input
                className="text-input-field"
                placeholder="6-character invite code"
                value={inviteCode}
                maxLength={6}
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) =>
                  setInviteCode(e.target.value.trim().toUpperCase())
                }
              />
            </div>
            <p className="onboarding-hint">
              Ask your partner for their 6-character code. Languages are set
              from their profile.
            </p>
            {error && <p className="form-error">{error}</p>}
            {joinRecoverable && (
              <button
                type="button"
                className="onboarding-text-link"
                onClick={startSignIn}
              >
                Sign in with your email instead
              </button>
            )}
            <button
              type="button"
              className="onboarding-btn"
              disabled={!canJoin || loading}
              onClick={() => void joinCouple()}
            >
              <span className="icon-btn">
                {loading ? "Joining…" : "Join"}
                {!loading && <AppIcon icon={ChevronRight} size={14} />}
              </span>
            </button>
          </>
        )}

        {!isJoin && formStep === "profile" && (
          <>
            <div className="onboarding-field-group">
              <input
                className="text-input-field"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
              <input
                className="text-input-field"
                placeholder="Your email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={starterEmail}
                onChange={(e) => setStarterEmail(e.target.value)}
              />
            </div>
            {error && <p className="form-error">{error}</p>}
            <button
              type="button"
              className="onboarding-btn"
              disabled={!canAdvanceProfile}
              onClick={() => setFormStep("languages")}
            >
              <span className="icon-btn">
                Continue
                <AppIcon icon={ChevronRight} size={14} />
              </span>
            </button>
          </>
        )}

        {!isJoin && formStep === "languages" && (
          <>
            <div className="onboarding-lang-block">
              <div className="section-label">I&apos;m teaching</div>
              <LangGrid value={speaks} onChange={setSpeaks} />
            </div>
            <div className="onboarding-lang-block">
              <div className="section-label">I&apos;m learning</div>
              <LangGrid
                value={learning}
                onChange={setLearning}
                exclude={[speaks]}
              />
            </div>
            {error && <p className="form-error">{error}</p>}
            <button
              type="button"
              className="onboarding-btn"
              disabled={!canAdvanceLanguages}
              onClick={() => setFormStep("partner")}
            >
              <span className="icon-btn">
                Continue
                <AppIcon icon={ChevronRight} size={14} />
              </span>
            </button>
          </>
        )}

        {!isJoin && formStep === "partner" && (
          <>
            <div className="onboarding-field-group">
              <input
                className="text-input-field"
                placeholder="Partner's email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={partnerEmail}
                onChange={(e) => setPartnerEmail(e.target.value)}
                autoFocus
              />
            </div>
            {error && <p className="form-error">{error}</p>}
            <button
              type="button"
              className="onboarding-btn"
              disabled={!canCreate}
              onClick={createCouple}
            >
              {loading ? "Creating…" : "Create couple"}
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
