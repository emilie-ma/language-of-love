import { NextResponse } from "next/server";
import { Resend } from "resend";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export async function POST(request: Request) {
  let body: {
    to?: string;
    starterName?: string;
    code?: string;
    link?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const to = body.to?.trim() ?? "";
  const starterName = body.starterName?.trim() || "Your partner";
  const code = body.code?.trim().toUpperCase() ?? "";
  const link = body.link?.trim() ?? "";

  if (!to || !isValidEmail(to)) {
    return NextResponse.json({ error: "Valid partner email is required" }, { status: 400 });
  }
  if (code.length !== 6 || !link) {
    return NextResponse.json({ error: "Invite code and link are required" }, { status: 400 });
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Email not configured", configured: false },
      { status: 503 },
    );
  }

  const from =
    process.env.RESEND_FROM_EMAIL?.trim() || "Language of Love <hello@languageoflove.app>";
  const resend = new Resend(apiKey);
  const subject = `${starterName} invited you to Language of Love`;

  const text = [
    `${starterName} set up a shared Language of Love space for you two.`,
    "",
    `Your invite code: ${code}`,
    "",
    `Open your invite link to join:`,
    link,
    "",
    "See you there 💌",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; color: #15110D; line-height: 1.6;">
      <p style="font-size: 16px;">${starterName} set up a shared <strong>Language of Love</strong> space for you two.</p>
      <div style="margin: 28px 0; padding: 24px; background: #FFFFFF; border-radius: 20px; border: 1px solid #E8E4DC; text-align: center;">
        <p style="margin: 0 0 8px; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #8B8378;">Your invite code</p>
        <p style="margin: 0; font-family: ui-monospace, 'SF Mono', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.35em; color: #15110D;">${code}</p>
      </div>
      <p style="font-size: 15px;">Tap below to join — your welcome lesson will be waiting.</p>
      <p style="margin: 24px 0;">
        <a href="${link}" style="display: inline-block; padding: 14px 24px; background: #E8927C; color: #FFFFFF; text-decoration: none; border-radius: 20px; font-weight: 600;">Join ${starterName}</a>
      </p>
      <p style="font-size: 13px; color: #8B8378;">Or paste this link: ${link}</p>
    </div>
  `.trim();

  try {
    const { error } = await resend.emails.send({
      from,
      to,
      subject,
      text,
      html,
    });

    if (error) {
      console.error("Resend error:", error);
      return NextResponse.json(
        { error: error.message || "Failed to send email" },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, configured: true });
  } catch (err) {
    console.error("Send invite failed:", err);
    return NextResponse.json({ error: "Failed to send email" }, { status: 500 });
  }
}
