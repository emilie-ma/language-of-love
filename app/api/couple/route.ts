import { NextResponse } from "next/server";
import type { CoupleMember, CoupleSession } from "@/lib/types";
import {
  blobConfigured,
  generateId,
  generateInviteCode,
  getCouple,
  getCoupleByInvite,
  isInviteCodeUsed,
  kvConfigured,
  markInviteCodeUsed,
  normalizeInviteCode,
  persistenceConfigured,
  removeInviteCodeFromIndex,
  rotateInviteCode,
  saveCouple,
} from "@/lib/server-store";
import {
  inviteTokensAvailable,
  signInviteToken,
  verifyInviteToken,
} from "@/lib/invite-token";
import { normalizeLangCode } from "@/lib/languages";
import { inferPartnerLanguages } from "@/lib/onboarding-inference";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function storageAvailable(): boolean {
  return persistenceConfigured() || inviteTokensAvailable();
}

async function resolveSessionByInvite(
  code: string,
  inviteToken?: string,
): Promise<CoupleSession | undefined> {
  const normalizedCode = normalizeInviteCode(code);
  const fromStore = await getCoupleByInvite(normalizedCode);
  if (fromStore) return fromStore;

  if (!inviteToken) return undefined;
  const fromToken = verifyInviteToken(inviteToken);
  if (!fromToken) return undefined;
  if (normalizeInviteCode(fromToken.inviteCode) !== normalizedCode) {
    return undefined;
  }
  return fromToken;
}

export async function POST(request: Request) {
  if (!storageAvailable()) {
    return NextResponse.json(
      {
        error:
          "Couple storage is not configured. Add Vercel Blob or Upstash Redis so invite codes can be looked up.",
      },
      { status: 503 },
    );
  }

  try {
    return await handleCouplePost(request);
  } catch (err) {
    console.error("POST /api/couple failed:", err);
    return NextResponse.json(
      { error: "Could not complete couple request. Try again in a moment." },
      { status: 500 },
    );
  }
}

async function handleCouplePost(request: Request) {
  const body = await request.json();
  const action = body.action as string;

  if (action === "create") {
    const { name, speaks, learning, partnerEmail, starterEmail, email } =
      body as {
        name: string;
        speaks: string;
        learning: string;
        partnerEmail?: string;
        starterEmail?: string;
        email?: string;
      };

    const myEmail = (starterEmail ?? email)?.trim() ?? "";
    if (!myEmail) {
      return NextResponse.json(
        { error: "Your email is required — add it on the About you step." },
        { status: 400 },
      );
    }
    if (!isValidEmail(myEmail)) {
      return NextResponse.json(
        { error: "Enter a valid email address for yourself." },
        { status: 400 },
      );
    }

    const partnerAddr = partnerEmail?.trim() ?? "";
    if (!partnerAddr) {
      return NextResponse.json(
        { error: "Partner email is required" },
        { status: 400 },
      );
    }
    if (!isValidEmail(partnerAddr)) {
      return NextResponse.json(
        { error: "Enter a valid partner email address." },
        { status: 400 },
      );
    }

    // Collision-safe: regenerate until the invite index has no match.
    let inviteCode = generateInviteCode();
    while (await getCoupleByInvite(inviteCode)) {
      inviteCode = generateInviteCode();
    }

    const member: CoupleMember = {
      id: generateId("m"),
      name: name.trim(),
      speaks: normalizeLangCode(speaks),
      learning: normalizeLangCode(learning),
      role: "starter",
    };

    const session: CoupleSession = {
      coupleId: generateId("c"),
      inviteCode,
      members: [member],
      starterEmail: myEmail,
      partnerEmail: partnerAddr,
      createdAt: new Date().toISOString(),
    };

    await saveCouple(session);
    const persisted = await getCoupleByInvite(inviteCode);
    if (!persisted) {
      return NextResponse.json(
        {
          error:
            "Could not save your couple space — invite codes need working storage (Vercel Blob or Upstash Redis).",
        },
        { status: 503 },
      );
    }
    const inviteToken = signInviteToken(session);
    return NextResponse.json({ session, memberId: member.id, inviteToken });
  }

  if (action === "join") {
    const { inviteCode, inviteToken, name, speaks, learning } = body as {
      inviteCode: string;
      inviteToken?: string;
      name: string;
      speaks?: string;
      learning?: string;
    };

    const normalizedCode = normalizeInviteCode(inviteCode);
    if (normalizedCode.length !== 6) {
      return NextResponse.json(
        { error: "Invite code must be 6 characters" },
        { status: 400 },
      );
    }

    const existing = await resolveSessionByInvite(
      normalizedCode,
      inviteToken?.trim(),
    );
    if (!existing) {
      if (await isInviteCodeUsed(normalizedCode)) {
        return NextResponse.json(
          {
            error:
              "This invite code has expired — it only works once. Sign in with your email to get back in.",
            expired: true,
            recoverable: true,
          },
          { status: 410 },
        );
      }
      const hint =
        kvConfigured() || blobConfigured()
          ? "Code not found — double-check the 6-character code with your partner."
          : "Code not found — invite codes need shared storage on the server (Vercel Blob or Upstash Redis).";
      return NextResponse.json({ error: hint }, { status: 404 });
    }
    if (existing.members.length >= 2) {
      return NextResponse.json(
        {
          error:
            "This couple is already linked. Sign in with your email to open your space on this device.",
          linked: true,
          recoverable: true,
        },
        { status: 409 },
      );
    }

    const starter = existing.members.find((m) => m.role === "starter");
    if (!starter) {
      return NextResponse.json(
        { error: "Invalid couple session — ask your partner to send a new invite." },
        { status: 400 },
      );
    }

    const inferred = inferPartnerLanguages(starter, { speaks, learning });

    const member: CoupleMember = {
      id: generateId("m"),
      name: name.trim(),
      speaks: inferred.speaks,
      learning: inferred.learning,
      role: "partner",
    };

    const session: CoupleSession = {
      ...existing,
      members: [...existing.members, member],
    };
    await saveCouple(session);
    await markInviteCodeUsed(existing.inviteCode);

    const nextInviteToken = signInviteToken(session);
    return NextResponse.json({
      session,
      memberId: member.id,
      inviteToken: nextInviteToken,
    });
  }

  if (action === "refreshInviteCode") {
    const { coupleId } = body as { coupleId?: string };
    if (!coupleId?.trim()) {
      return NextResponse.json({ error: "coupleId is required" }, { status: 400 });
    }

    const existing = await getCouple(coupleId.trim());
    if (!existing) {
      return NextResponse.json({ error: "Couple not found" }, { status: 404 });
    }
    if (existing.members.length >= 2) {
      return NextResponse.json(
        { error: "Your partner already joined — no invite code needed." },
        { status: 409 },
      );
    }

    const session = await rotateInviteCode(existing);
    const inviteToken = signInviteToken(session);
    return NextResponse.json({ session, inviteToken, inviteCode: session.inviteCode });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const coupleId = searchParams.get("coupleId");
  const code = searchParams.get("code");
  const inviteToken = searchParams.get("token");

  if (code) {
    const session = await resolveSessionByInvite(
      code,
      inviteToken?.trim() ?? undefined,
    );
    if (!session) {
      if (await isInviteCodeUsed(normalizeInviteCode(code))) {
        return NextResponse.json(
          {
            error:
              "This invite code has expired. Sign in with your email to get back in.",
            expired: true,
            recoverable: true,
          },
          { status: 410 },
        );
      }
      return NextResponse.json(
        {
          error:
            "Code not found — ask your partner for a new invite code or double-check the one you entered.",
        },
        { status: 404 },
      );
    }
    if (session.members.length >= 2) {
      return NextResponse.json(
        {
          error: "This couple is already linked.",
          linked: true,
        },
        { status: 409 },
      );
    }
    return NextResponse.json({ session });
  }

  if (coupleId) {
    const session = await getCouple(coupleId);
    if (!session) {
      return NextResponse.json({ error: "Couple not found" }, { status: 404 });
    }
    return NextResponse.json({ session });
  }

  return NextResponse.json({ error: "coupleId or code required" }, { status: 400 });
}
