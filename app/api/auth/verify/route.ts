import { NextResponse } from "next/server";
import { signInviteToken } from "@/lib/invite-token";
import { verifyLoginToken } from "@/lib/login-token";
import { getCouple } from "@/lib/server-store";

export async function POST(request: Request) {
  let body: { token?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const token = body.token?.trim() ?? "";
  if (!token) {
    return NextResponse.json({ error: "Sign-in link is invalid." }, { status: 400 });
  }

  const payload = verifyLoginToken(token);
  if (!payload) {
    return NextResponse.json(
      { error: "This sign-in link expired or is invalid — request a new one." },
      { status: 401 },
    );
  }

  const session = await getCouple(payload.coupleId);
  if (!session) {
    return NextResponse.json({ error: "Couple space not found." }, { status: 404 });
  }

  const member = session.members.find((m) => m.id === payload.memberId);
  if (!member) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  const normalized = payload.email.trim().toLowerCase();
  const emailOnSession =
    session.starterEmail?.trim().toLowerCase() === normalized ||
    session.partnerEmail?.trim().toLowerCase() === normalized;
  if (!emailOnSession) {
    return NextResponse.json({ error: "Sign-in link is invalid." }, { status: 401 });
  }

  const inviteToken = signInviteToken(session);
  return NextResponse.json({
    memberId: member.id,
    session,
    inviteToken,
  });
}
