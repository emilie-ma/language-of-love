import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getCouple, rotateInviteCode } from "@/lib/server-store";

function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  return new Resend(key);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export async function POST(request: Request) {
  let body: {
    to?: string;
    starterName?: string;
    code?: string;
    coupleId?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const to = body.to?.trim() ?? "";
  const starterName = body.starterName?.trim() || "Your partner";
  const coupleId = body.coupleId?.trim() ?? "";
  let code = body.code?.trim().toUpperCase() ?? "";

  if (!to || !isValidEmail(to)) {
    return NextResponse.json({ error: "Valid partner email is required" }, { status: 400 });
  }

  if (coupleId) {
    const session = await getCouple(coupleId);
    if (!session) {
      return NextResponse.json({ error: "Couple not found" }, { status: 404 });
    }
    if (session.members.length >= 2) {
      return NextResponse.json(
        { error: "Your partner already joined." },
        { status: 409 },
      );
    }
    const rotated = await rotateInviteCode(session);
    code = rotated.inviteCode;
  }

  if (code.length !== 6) {
    return NextResponse.json({ error: "Invite code must be 6 characters" }, { status: 400 });
  }

  if (!process.env.RESEND_API_KEY?.trim()) {
    return NextResponse.json(
      { error: "Email not configured", configured: false },
      { status: 503 },
    );
  }

  const resend = getResend();
  if (!resend) {
    return NextResponse.json(
      { error: "Email not configured", configured: false },
      { status: 503 },
    );
  }

  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ??
    "Language of Love <hello@languageoflove.app>";
  const subject = `${starterName} invited you to language of love`;

  const text = [
    `${starterName} set up a shared language of love space for you two.`,
    "",
    "your invite code",
    "",
    code,
    "",
    "download language of love, tap join partner, and enter this code.",
  ].join("\n");

  const html = `
    <div style="font-family: Helvetica, Arial, sans-serif; font-weight: 400; max-width: 480px; margin: 0 auto; color: #15110D; line-height: 1.6;">
      <p style="font-size: 16px; font-weight: 400; text-transform: lowercase;">${starterName} set up a shared language of love space for you two.</p>
      <div style="margin: 28px 0; padding: 24px; background: #FFFFFF; border-radius: 20px; border: 1px solid #E8E4DC; text-align: center;">
        <p style="margin: 0 0 8px; font-size: 12px; letter-spacing: 0.04em; font-weight: 400; text-transform: lowercase; color: #8B8378;">your invite code</p>
        <p style="margin: 0; font-family: Helvetica, Arial, sans-serif; font-size: 32px; font-weight: 400; letter-spacing: 0.35em; color: #15110D;">${code}</p>
      </div>
      <p style="font-size: 15px; font-weight: 400; text-transform: lowercase;">download language of love, tap join partner, and enter this code.</p>
    </div>
  `.trim();

  const { data, error } = await resend.emails.send({
    from,
    to: [to],
    subject,
    text,
    html,
  });

  if (error) {
    console.error("Resend error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, configured: true, id: data?.id, code });
}
