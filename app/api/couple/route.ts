import { NextResponse } from "next/server";
import type { CoupleMember, CoupleSession } from "@/lib/types";
import {
  isPendingPartnerEmail,
  memberIdentityMatches,
  normalizeAccountEmail,
} from "@/lib/couple-account";
import {
  blobConfigured,
  generateId,
  generateInviteCode,
  getCouple,
  getCoupleByInvite,
  isInviteCodeUsed,
  kvConfigured,
  normalizeInviteCode,
  persistenceConfigured,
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
    const { name, speaks, learning, partnerEmail, partnerName, starterEmail, email } =
      body as {
        name: string;
        speaks: string;
        learning: string;
        partnerEmail?: string;
        partnerName?: string;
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
      partnerName: partnerName?.trim() || undefined,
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
    const { inviteCode, inviteToken, name, email, speaks, learning } = body as {
      inviteCode: string;
      inviteToken?: string;
      name: string;
      email?: string;
      speaks?: string;
      learning?: string;
    };

    const trimmedName = name?.trim() ?? "";
    const trimmedEmail = email?.trim() ?? "";

    const normalizedCode = normalizeInviteCode(inviteCode);
    if (normalizedCode.length !== 6) {
      return NextResponse.json(
        { error: "Invite code must be 6 characters" },
        { status: 400 },
      );
    }
    if (!trimmedName) {
      return NextResponse.json({ error: "Your name is required." }, { status: 400 });
    }
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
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
              "This invite code has expired. Sign in with your email to get back in.",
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

    // When email is omitted, infer it from the session by name match so
    // the partner can join/re-login with just their first name and the couple code.
    const effectiveEmail = trimmedEmail || inferEmailFromName(existing, trimmedName);
    if (!effectiveEmail) {
      return NextResponse.json(
        { error: "Name not found on this couple. Check your name matches what was entered during setup." },
        { status: 403 },
      );
    }

    if (existing.members.length >= 2) {
      const identity = memberIdentityMatches(existing, effectiveEmail, trimmedName);
      if (!identity) {
        return NextResponse.json(
          {
            error: "Name doesn't match this couple code. Check your name matches what was entered during setup.",
          },
          { status: 403 },
        );
      }

      const inviteTokenOut = signInviteToken(existing);
      return NextResponse.json({
        session: existing,
        memberId: identity.member.id,
        inviteToken: inviteTokenOut,
        signedIn: true,
      });
    }

    if (!isPendingPartnerEmail(existing, effectiveEmail)) {
      const starterMatch =
        normalizeAccountEmail(effectiveEmail) ===
        existing.starterEmail?.trim().toLowerCase();
      return NextResponse.json(
        {
          error: starterMatch
            ? "You're the starter — use your own device or sign in with your email."
            : "Name not recognized on this couple. Check your name matches what your partner entered.",
        },
        { status: 403 },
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
      name: trimmedName,
      speaks: inferred.speaks,
      learning: inferred.learning,
      role: "partner",
    };

    const session: CoupleSession = {
      ...existing,
      members: [...existing.members, member],
    };
    await saveCouple(session);

    const nextInviteToken = signInviteToken(session);
    return NextResponse.json({
      session,
      memberId: member.id,
      inviteToken: nextInviteToken,
    });
  }

  if (action === "updateLanguages") {
    const { coupleId, memberId, speaks } = body as {
      coupleId?: string;
      memberId?: string;
      speaks?: string;
    };
    if (!coupleId?.trim() || !memberId?.trim()) {
      return NextResponse.json(
        { error: "coupleId and memberId are required" },
        { status: 400 },
      );
    }
    if (!speaks?.trim()) {
      return NextResponse.json(
        { error: "Pick a language to teach." },
        { status: 400 },
      );
    }

    const existing = await getCouple(coupleId.trim());
    if (!existing) {
      return NextResponse.json({ error: "Couple not found" }, { status: 404 });
    }
    const member = existing.members.find((m) => m.id === memberId.trim());
    if (!member) {
      return NextResponse.json(
        { error: "Member not found on this couple" },
        { status: 404 },
      );
    }

    const teaching = normalizeLangCode(speaks);
    if (teaching === normalizeLangCode(member.learning)) {
      return NextResponse.json(
        { error: "You can't teach the language you're learning — pick a different one." },
        { status: 400 },
      );
    }

    // The language you teach IS the language your partner learns, so keep
    // the two sides mirrored: my `speaks` drives my partner's `learning`.
    const members = existing.members.map((m) =>
      m.id === member.id
        ? { ...m, speaks: teaching }
        : { ...m, learning: teaching },
    );
    const session: CoupleSession = { ...existing, members };
    await saveCouple(session);

    return NextResponse.json({ session });
  }

  if (action === "updateAvatar") {
    const { coupleId, memberId, avatarDataUrl } = body as {
      coupleId?: string;
      memberId?: string;
      avatarDataUrl?: string | null;
    };
    if (!coupleId?.trim() || !memberId?.trim()) {
      return NextResponse.json(
        { error: "coupleId and memberId are required" },
        { status: 400 },
      );
    }

    const raw = typeof avatarDataUrl === "string" ? avatarDataUrl.trim() : "";
    const MAX_AVATAR_BYTES = 220_000;
    if (raw) {
      if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
        return NextResponse.json(
          { error: "Avatar must be a JPEG, PNG, or WebP image." },
          { status: 400 },
        );
      }
      if (raw.length > MAX_AVATAR_BYTES) {
        return NextResponse.json(
          { error: "Profile photo is too large — pick a smaller image." },
          { status: 413 },
        );
      }
    }

    const existing = await getCouple(coupleId.trim());
    if (!existing) {
      return NextResponse.json({ error: "Couple not found" }, { status: 404 });
    }
    const member = existing.members.find((m) => m.id === memberId.trim());
    if (!member) {
      return NextResponse.json(
        { error: "Member not found on this couple" },
        { status: 404 },
      );
    }

    const members = existing.members.map((m) => {
      if (m.id !== member.id) return m;
      if (!raw) {
        const rest = { ...m };
        delete rest.avatarDataUrl;
        return rest;
      }
      return { ...m, avatarDataUrl: raw };
    });
    const session: CoupleSession = { ...existing, members };
    await saveCouple(session);

    return NextResponse.json({ session });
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
    return NextResponse.json({
      session,
      linked: session.members.length >= 2,
    });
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

/**
 * Infer the email on file for a given name so the partner can join with
 * just their first name + couple code (no email re-entry required).
 * Checks starter and partner slots; returns the stored email if the
 * provided name matches the stored name (case-insensitive).
 */
function inferEmailFromName(
  session: { starterEmail?: string; partnerEmail?: string; partnerName?: string; members: { name: string; role: string }[] },
  name: string,
): string {
  const normalized = name.trim().toLowerCase();
  // Check already-joined members first (both starter and partner can re-login by name).
  for (const member of session.members) {
    if (member.name.trim().toLowerCase() !== normalized) continue;
    if (member.role === "starter" && session.starterEmail) return session.starterEmail.trim().toLowerCase();
    if (member.role === "partner" && session.partnerEmail) return session.partnerEmail.trim().toLowerCase();
  }
  // Check the pending partner slot (partner hasn't joined yet).
  if (session.partnerEmail && !session.members.some((m) => m.role === "partner")) {
    const storedPartnerName = session.partnerName?.trim().toLowerCase() ?? "";
    // If the starter stored the partner's name, require it to match.
    // If no partner name was stored, accept any name (backwards-compat).
    if (!storedPartnerName || storedPartnerName === normalized) {
      return session.partnerEmail.trim().toLowerCase();
    }
  }
  return "";
}
