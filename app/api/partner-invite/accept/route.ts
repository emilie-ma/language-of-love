import { NextResponse } from "next/server";
import {
  consumePartnerInvite,
  extractBearerToken,
  getAccountById,
  getPartnerInvite,
  saveAccount,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth";
import {
  generateId,
  getCouple,
  indexCoupleEmails,
  saveCouple,
} from "@/lib/server-store";

export async function POST(request: Request) {
  const bearer = extractBearerToken(request);
  if (!bearer) {
    return NextResponse.json(
      { error: "Sign in first to accept a partner invite." },
      { status: 401 },
    );
  }
  const payload = verifySessionToken(bearer);
  if (!payload) {
    return NextResponse.json(
      { error: "Session expired. Please sign in again." },
      { status: 401 },
    );
  }

  const account = await getAccountById(payload.userId);
  if (!account) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  let body: { token?: string; name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const rawToken = body.token?.trim() ?? "";
  if (!rawToken) {
    return NextResponse.json(
      { error: "Paste your partner's invite link or one-time pairing code." },
      { status: 400 },
    );
  }

  // Extract ?invite=... if the user pasted the full URL
  let extracted = rawToken;
  try {
    if (rawToken.includes("://")) {
      const parsed = new URL(rawToken);
      extracted = parsed.searchParams.get("invite") ?? rawToken;
    }
  } catch {
    // use rawToken as-is
  }

  const preview = await getPartnerInvite(extracted);
  if (!preview) {
    return NextResponse.json(
      { error: "Invite link or code not found." },
      { status: 404 },
    );
  }
  if (preview.usedAt) {
    return NextResponse.json(
      { error: "This invite has already been used." },
      { status: 410 },
    );
  }
  if (Date.now() > preview.expiresAt) {
    return NextResponse.json(
      { error: "This invite has expired. Ask your partner for a new link." },
      { status: 410 },
    );
  }
  if (preview.inviterUserId === account.userId) {
    return NextResponse.json(
      { error: "You can't accept your own invite — share it with your partner!" },
      { status: 400 },
    );
  }

  const couple = await getCouple(preview.coupleId);
  if (!couple) {
    return NextResponse.json(
      { error: "Partner space no longer exists." },
      { status: 404 },
    );
  }

  if (couple.members.length >= 2) {
    return NextResponse.json(
      { error: "This couple space already has two partners." },
      { status: 409 },
    );
  }

  const consumed = await consumePartnerInvite(preview.token, account.userId);
  if (!consumed) {
    return NextResponse.json(
      { error: "This invite was just used or expired." },
      { status: 410 },
    );
  }

  const starter = couple.members[0];
  const partnerName = body.name?.trim() || account.name;
  const partnerMemberId = generateId("member");
  const updatedCouple = {
    ...couple,
    partnerEmail: account.email,
    members: [
      ...couple.members,
      {
        id: partnerMemberId,
        name: partnerName,
        role: "partner" as const,
        speaks: starter?.learning ?? "zh-CN",
        learning: starter?.speaks ?? "en",
      },
    ],
  };
  await saveCouple(updatedCouple);
  await indexCoupleEmails(updatedCouple);

  const updatedAccount = await saveAccount({
    ...account,
    name: partnerName,
    coupleId: updatedCouple.coupleId,
    memberId: partnerMemberId,
  });

  return NextResponse.json({
    sessionToken: signSessionToken(updatedAccount),
    account: updatedAccount,
    coupleState: {
      memberId: partnerMemberId,
      session: updatedCouple,
    },
  });
}
