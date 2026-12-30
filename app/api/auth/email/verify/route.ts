import { NextResponse } from "next/server";
import {
  findOrCreateAccount,
  isValidEmail,
  normalizeEmail,
  saveAccount,
  signSessionToken,
  verifyEmailOtp,
} from "@/lib/auth";
import { getCouple, getEmailAccountIndex } from "@/lib/server-store";

export async function POST(request: Request) {
  let body: { email?: string; code?: string; name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = normalizeEmail(body.email ?? "");
  const code = body.code?.trim() ?? "";
  if (!email || !isValidEmail(email)) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }

  const check = await verifyEmailOtp(email, code);
  if (!check.ok) {
    return NextResponse.json({ error: check.reason }, { status: 401 });
  }

  let account = await findOrCreateAccount({
    email,
    name: body.name?.trim() || check.name,
    provider: "email",
  });

  // Auto-attach existing couple if this email already owns one.
  let coupleState: { memberId: string; session: Awaited<ReturnType<typeof getCouple>> } | null = null;
  if (account.coupleId && account.memberId) {
    const existingSession = await getCouple(account.coupleId);
    if (existingSession) {
      coupleState = { memberId: account.memberId, session: existingSession };
    }
  } else {
    const emailEntry = await getEmailAccountIndex(email);
    if (emailEntry?.coupleId && emailEntry.memberId) {
      const existingSession = await getCouple(emailEntry.coupleId);
      if (existingSession) {
        account = await saveAccount({
          ...account,
          coupleId: emailEntry.coupleId,
          memberId: emailEntry.memberId,
        });
        coupleState = { memberId: emailEntry.memberId, session: existingSession };
      }
    }
  }

  const sessionToken = signSessionToken(account);
  return NextResponse.json({
    sessionToken,
    account,
    coupleState: coupleState?.session ? coupleState : null,
  });
}
