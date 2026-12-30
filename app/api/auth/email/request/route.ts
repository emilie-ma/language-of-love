import { NextResponse } from "next/server";
import { Resend } from "resend";
import { isValidEmail, issueEmailOtp, normalizeEmail } from "@/lib/auth";

export async function POST(request: Request) {
  let body: { email?: string; name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = normalizeEmail(body.email ?? "");
  const name = body.name?.trim() || undefined;
  if (!email || !isValidEmail(email)) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }

  const { code, expiresAt } = await issueEmailOtp(email, name);

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Email delivery is not configured on the server." },
      { status: 503 },
    );
  }

  const resend = new Resend(apiKey);
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ??
    "Language of Love <onboarding@resend.dev>";

  const subject = `${code} is your Language of Love sign-in code`;
  const text = [
    `Your Language of Love verification code is: ${code}`,
    "",
    "Enter this 6-digit code in the app to sign in. It expires in 10 minutes.",
    "",
    "If you didn't request this code, you can safely ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; color: #252438; background: #F5F6FC; border-radius: 24px;">
      <p style="margin: 0 0 8px; font-size: 13px; font-weight: 600; color: #5E73E0; letter-spacing: 0.04em; text-transform: uppercase;">Language of Love</p>
      <h2 style="margin: 0 0 12px; font-size: 22px; font-weight: 700; color: #252438;">Your sign-in code</h2>
      <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.5; color: #52516A;">Enter this 6-digit code in the app to continue. It expires in 10 minutes.</p>
      <div style="margin: 0 0 20px; padding: 22px; background: #FFFFFF; border-radius: 18px; border: 1px solid #E4E7F5; text-align: center;">
        <span style="font-size: 34px; font-weight: 700; letter-spacing: 0.28em; color: #252438;">${code}</span>
      </div>
      <p style="margin: 0; font-size: 12px; color: #8A89A3;">If you didn't request this code, you can safely ignore this email.</p>
    </div>
  `.trim();

  const { data, error } = await resend.emails.send({
    from,
    to: [email],
    subject,
    text,
    html,
  });

  if (error) {
    console.error("Resend OTP error:", error);
    return NextResponse.json(
      { error: `Could not send verification email: ${error.message}` },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, id: data?.id, expiresAt });
}
