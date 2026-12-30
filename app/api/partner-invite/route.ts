import { NextResponse } from "next/server";
import { Resend } from "resend";
import {
  createPartnerInvite,
  extractBearerToken,
  getAccountById,
  getPartnerInvite,
  isValidEmail,
  saveAccount,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth";
import {
  generateId,
  generateInviteCode,
  getCouple,
  indexCoupleEmails,
  saveCouple,
} from "@/lib/server-store";
import type { CoupleSession } from "@/lib/types";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token")?.trim() ?? "";
  if (!token) {
    return NextResponse.json({ error: "Invite token is required." }, { status: 400 });
  }

  const invite = await getPartnerInvite(token);
  if (!invite) {
    return NextResponse.json({ error: "Invite link not found." }, { status: 404 });
  }
  if (invite.usedAt) {
    return NextResponse.json(
      { error: "This invite link has already been used.", used: true },
      { status: 410 },
    );
  }
  if (Date.now() > invite.expiresAt) {
    return NextResponse.json(
      { error: "This invite link has expired. Ask your partner for a fresh link.", expired: true },
      { status: 410 },
    );
  }

  return NextResponse.json({
    inviterName: invite.inviterName,
    inviterSpeaks: invite.inviterSpeaks,
    inviterLearning: invite.inviterLearning,
    expiresAt: invite.expiresAt,
    used: false,
  });
}

export async function POST(request: Request) {
  const bearer = extractBearerToken(request);
  if (!bearer) {
    return NextResponse.json({ error: "Sign in first to invite your partner." }, { status: 401 });
  }
  const payload = verifySessionToken(bearer);
  if (!payload) {
    return NextResponse.json({ error: "Session expired. Please sign in again." }, { status: 401 });
  }

  let account = await getAccountById(payload.userId);
  if (!account) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  let body: {
    speaks?: string;
    learning?: string;
    partnerEmail?: string;
    partnerName?: string;
    name?: string;
  };
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const speaks = body.speaks?.trim() || "en";
  const learning = body.learning?.trim() || "zh-CN";
  const inviterName = body.name?.trim() || account.name;
  const partnerEmail = body.partnerEmail?.trim() || "";
  const partnerName = body.partnerName?.trim() || "";

  if (partnerEmail && !isValidEmail(partnerEmail)) {
    return NextResponse.json(
      { error: "Enter a valid partner email address." },
      { status: 400 },
    );
  }

  // Ensure the inviter has a couple space
  let coupleSession = account.coupleId ? await getCouple(account.coupleId) : null;
  let memberId = account.memberId ?? "";

  if (!coupleSession || !memberId) {
    const newCoupleId = generateId("couple");
    memberId = generateId("member");
    const newSession: CoupleSession = {
      coupleId: newCoupleId,
      inviteCode: generateInviteCode(),
      members: [
        {
          id: memberId,
          name: inviterName,
          role: "starter",
          speaks,
          learning,
        },
      ],
      starterEmail: account.email,
      partnerEmail: partnerEmail || undefined,
      createdAt: new Date().toISOString(),
    };
    await saveCouple(newSession);
    await indexCoupleEmails(newSession);
    coupleSession = newSession;
    account = await saveAccount({
      ...account,
      name: inviterName,
      coupleId: coupleSession.coupleId,
      memberId,
    });
  } else if (coupleSession.members.length >= 2) {
    return NextResponse.json(
      { error: "Your partner has already joined this space." },
      { status: 409 },
    );
  }

  const invite = await createPartnerInvite({
    coupleId: coupleSession.coupleId,
    inviterUserId: account.userId,
    inviterMemberId: memberId,
    inviterName,
    inviterSpeaks: speaks,
    inviterLearning: learning,
    partnerEmail: partnerEmail || undefined,
  });

  const url = new URL(request.url);
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    `${url.protocol}//${url.host}`;
  const inviteUrl = `${origin}/join?invite=${encodeURIComponent(invite.token)}`;
  const deepLinkUrl = `languageoflove://join?invite=${encodeURIComponent(invite.token)}`;

  let emailSent = false;
  let emailError: string | undefined;

  if (partnerEmail) {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (apiKey) {
      const resend = new Resend(apiKey);
      const from =
        process.env.RESEND_FROM_EMAIL?.trim() ??
        "Language of Love <onboarding@resend.dev>";
      const { error } = await resend.emails.send({
        from,
        to: [partnerEmail],
        subject: `${inviterName} invited you to Language of Love`,
        text: [
          `${inviterName} invited you to connect on Language of Love.`,
          "",
          `Accept your private single-use invite link (valid for 24 hours):`,
          inviteUrl,
          "",
          `Or paste this one-time pairing code inside the app: ${invite.shortCode}`,
        ].join("\n"),
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; color: #252438; background: #F5F6FC; border-radius: 24px;">
            <p style="margin: 0 0 8px; font-size: 13px; font-weight: 600; color: #5E73E0; letter-spacing: 0.04em; text-transform: uppercase;">Language of Love</p>
            <h2 style="margin: 0 0 12px; font-size: 22px; font-weight: 700; color: #252438;">${inviterName} invited you</h2>
            <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.5; color: #52516A;">Sign into your own account and accept this private, single-use invite to connect.</p>
            <div style="margin: 0 0 20px; text-align: center;">
              <a href="${inviteUrl}" style="display: inline-block; padding: 14px 26px; background: #5E73E0; color: #FFFFFF; text-decoration: none; border-radius: 999px; font-weight: 600; font-size: 15px;">Accept Invite</a>
            </div>
            <div style="padding: 16px; background: #FFFFFF; border-radius: 16px; border: 1px solid #E4E7F5; text-align: center;">
              <p style="margin: 0 0 6px; font-size: 12px; color: #8A89A3;">One-time pairing code (expires in 24 hours)</p>
              <p style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.2em; color: #252438;">${invite.shortCode}</p>
            </div>
          </div>
        `.trim(),
      });
      if (error) {
        emailError = error.message;
      } else {
        emailSent = true;
      }
    }
  }

  return NextResponse.json({
    token: invite.token,
    shortCode: invite.shortCode,
    inviteUrl,
    deepLinkUrl,
    expiresAt: invite.expiresAt,
    emailSent,
    emailError,
    sessionToken: signSessionToken(account),
    coupleState: {
      memberId,
      session: coupleSession,
    },
  });
}
