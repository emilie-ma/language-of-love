"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import AppShell from "./components/AppShell";
import {
  AppIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Sprout,
} from "./components/AppIcons";
import LangGrid from "./components/LangGrid";
import { apiErrorMessage, parseApiJson } from "@/lib/api-response";
import { inviteUrl, saveCoupleLocal } from "@/lib/couple-client";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

type Mode = "choose" | "form" | "invite";
type FormKind = "start" | "join";
type StarterStep = "profile" | "languages" | "partner";
type JoinStep = "details";
type FormStep = StarterStep | JoinStep;

function parseInviteLinkInput(input: string): {
  code?: string;
  token?: string;
} {
  const trimmed = input.trim();
  if (!trimmed) return {};
  try {
    const url = trimmed.startsWith("/")
      ? new URL(trimmed, "https://invite.local")
      : new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    const code = (
      url.searchParams.get("code") ??
      url.searchParams.get("join") ??
      ""
    )
      .trim()
      .toUpperCase();
    const token = url.searchParams.get("token")?.trim();
    return {
      code: code.length === 6 ? code : undefined,
      token: token || undefined,
    };
  } catch {
    return {};
  }
}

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

  const [mode, setMode] = useState<Mode>(presetJoin ? "form" : "choose");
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
  const [inviteToken, setInviteToken] = useState(presetToken);
  const [inviteLinkPaste, setInviteLinkPaste] = useState("");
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

  const startKind = (k: FormKind) => {
    setKind(k);
    setMode("form");
    setFormStep(k === "join" ? "details" : "profile");
    setError(null);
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
      const { ok, data } = await parseApiJson<{
        error?: string;
        configured?: boolean;
      }>(res);
      if (!ok) {
        if (res.status === 503 && data.configured === false) {
          setEmailStatus("manual");
          return;
        }
        throw new Error(apiErrorMessage(data, "Could not send invite email"));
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
        }),
      });
      const { ok, data } = await parseApiJson<{
        error?: string;
        memberId: string;
        session: Parameters<typeof saveCoupleLocal>[0]["session"];
        inviteToken?: string | null;
      }>(res);
      if (!ok) throw new Error(apiErrorMessage(data, "Could not join"));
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
              <h3>Starting</h3>
            </button>
            <button
              type="button"
              className="choice-card-onboarding"
              onClick={() => startKind("join")}
            >
              <span className="choice-icon-wrap" aria-hidden>
                <AppIcon icon={Link2} size={22} className="app-icon-accent" />
              </span>
              <h3>Joining</h3>
            </button>
          </div>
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
    ? "Join"
    : formStep === "profile"
      ? "Your details"
      : formStep === "languages"
        ? "Languages"
        : "Invite your partner";

  const normalizedInvite = inviteCode.trim().toUpperCase();
  const myEmailValid = isValidEmail(starterEmail);
  const partnerEmailValid = isValidEmail(partnerEmail);
  const canJoin =
    name.trim().length > 0 &&
    (normalizedInvite.length === 6 || Boolean(inviteToken.trim()));
  const canAdvanceProfile = name.trim().length > 0 && myEmailValid;
  const canAdvanceLanguages = Boolean(speaks) && Boolean(learning);
  const canCreate =
    !loading &&
    name.trim().length > 0 &&
    myEmailValid &&
    Boolean(learning) &&
    Boolean(speaks) &&
    partnerEmailValid;

  const applyInviteLinkPaste = () => {
    const parsed = parseInviteLinkInput(inviteLinkPaste);
    if (parsed.code) setInviteCode(parsed.code);
    if (parsed.token) setInviteToken(parsed.token);
  };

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
                placeholder="Invite code"
                value={inviteCode}
                maxLength={6}
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) =>
                  setInviteCode(e.target.value.trim().toUpperCase())
                }
              />
              <input
                className="text-input-field"
                placeholder="Invite link (optional)"
                value={inviteLinkPaste}
                onChange={(e) => setInviteLinkPaste(e.target.value)}
                onBlur={applyInviteLinkPaste}
              />
            </div>
            <p className="onboarding-hint">
              Languages are set from your partner&apos;s profile.
            </p>
            {error && <p className="form-error">{error}</p>}
            <button
              type="button"
              className="onboarding-btn"
              disabled={!canJoin || loading}
              onClick={() => {
                applyInviteLinkPaste();
                void joinCouple();
              }}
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
              <div className="section-label">I teach my partner</div>
              <LangGrid value={speaks} onChange={setSpeaks} />
            </div>
            <div className="onboarding-lang-block">
              <div className="section-label">I want to learn</div>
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
