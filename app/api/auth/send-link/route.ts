import { NextResponse } from "next/server";
import { Resend } from "resend";
import { appOriginFromRequest } from "@/lib/app-origin";
import {
  resolveCoupleAccountByEmail,
  resolvePendingPartnerInvite,
} from "@/lib/couple-account";
import { signLoginToken } from "@/lib/login-token";
import { persistenceConfigured } from "@/lib/server-store";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  return new Resend(key);
}

const GENERIC_OK =
  "If we found an account for that email, a sign-in link is on its way.";

export async function POST(request: Request) {
  if (!persistenceConfigured()) {
    return NextResponse.json(
      { error: "Account recovery needs server storage to be configured." },
      { status: 503 },
    );
  }

  let body: { email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = body.email?.trim() ?? "";
  if (!email || !isValidEmail(email)) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }

  const account = await resolveCoupleAccountByEmail(email);
  const pending = account ? null : await resolvePendingPartnerInvite(email);

  const resend = getResend();
  if (!resend) {
    return NextResponse.json(
      {
        error: "Email sign-in is not configured yet.",
        configured: false,
        hint: "Ask your partner for a fresh invite code, or set up RESEND_API_KEY.",
      },
      { status: 503 },
    );
  }

  const origin = appOriginFromRequest(request);
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ??
    "Language of Love <hello@languageoflove.app>";

  if (account) {
    const token = signLoginToken({
      coupleId: account.session.coupleId,
      memberId: account.member.id,
      email: account.email,
    });
    if (!token) {
      return NextResponse.json(
        { error: "Could not create sign-in link. Try again." },
        { status: 500 },
      );
    }

    const link = `${origin}/auth?token=${encodeURIComponent(token)}`;
    const appLink = `languageoflove://auth?token=${encodeURIComponent(token)}`;
    const subject = "Sign back in to Language of Love";
    const text = [
      "Tap the link below to open your couple space — no password needed.",
      "",
      link,
      "",
      "On the iPhone app, use the link in the Language of Love app email or open:",
      appLink,
      "",
      "This link expires in 24 hours. If you didn't request this, you can ignore this email.",
    ].join("\n");

    const html = `
      <div style="font-family: Helvetica, Arial, sans-serif; font-weight: 400; max-width: 480px; margin: 0 auto; color: #15110D; line-height: 1.6;">
        <p style="font-size: 16px;">Tap below to open your couple space — no password needed.</p>
        <p style="margin: 28px 0;">
          <a href="${link}" style="display: inline-block; padding: 14px 24px; background: #15110D; color: #fff; text-decoration: none; border-radius: 999px; font-size: 15px;">Open Language of Love</a>
        </p>
        <p style="font-size: 13px; color: #8B8378;">On iPhone, this link opens the app if installed. Link expires in 24 hours.</p>
      </div>
    `.trim();

    const { error } = await resend.emails.send({
      from,
      to: [email],
      subject,
      text,
      html,
    });
    if (error) {
      console.error("Resend login link error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const body: Record<string, unknown> = {
      ok: true,
      configured: true,
      message: GENERIC_OK,
    };
    if (process.env.NODE_ENV !== "production") {
      body.previewLink = link;
      body.previewAppLink = appLink;
    }
    return NextResponse.json(body);
  }

  if (pending) {
    const joinLink = `${origin}/join?code=${encodeURIComponent(pending.inviteCode)}`;
    const subject = "Finish joining Language of Love";
    const text = [
      "You haven't joined your partner's space yet.",
      "",
      `Your invite code: ${pending.inviteCode}`,
      "",
      `Or tap to join: ${joinLink}`,
    ].join("\n");

    const html = `
      <div style="font-family: Helvetica, Arial, sans-serif; font-weight: 400; max-width: 480px; margin: 0 auto; color: #15110D; line-height: 1.6;">
        <p style="font-size: 16px;">You haven't joined your partner's space yet.</p>
        <div style="margin: 28px 0; padding: 24px; background: #FFFFFF; border-radius: 20px; border: 1px solid #E8E4DC; text-align: center;">
          <p style="margin: 0 0 8px; font-size: 12px; color: #8B8378;">invite code</p>
          <p style="margin: 0; font-size: 32px; letter-spacing: 0.35em;">${pending.inviteCode}</p>
        </div>
        <p style="margin: 28px 0;">
          <a href="${joinLink}" style="display: inline-block; padding: 14px 24px; background: #15110D; color: #fff; text-decoration: none; border-radius: 999px; font-size: 15px;">Join now</a>
        </p>
      </div>
    `.trim();

    const { error } = await resend.emails.send({
      from,
      to: [email],
      subject,
      text,
      html,
    });
    if (error) {
      console.error("Resend pending invite error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, configured: true, message: GENERIC_OK });
  }

  // Unknown email — same response to avoid account enumeration.
  return NextResponse.json({ ok: true, configured: true, message: GENERIC_OK });
}
