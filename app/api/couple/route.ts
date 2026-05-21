import { NextResponse } from "next/server";
import type { CoupleMember, CoupleSession, Lesson } from "@/lib/types";
import {
  blobConfigured,
  generateId,
  generateInviteCode,
  getCouple,
  getCoupleByInvite,
  kvConfigured,
  listLessonsByKind,
  normalizeInviteCode,
  persistenceConfigured,
  saveCouple,
  saveLesson,
} from "@/lib/server-store";
import {
  inviteTokensAvailable,
  signInviteToken,
  verifyInviteToken,
} from "@/lib/invite-token";
import { normalizeLangCode } from "@/lib/languages";
import { buildStarterLesson } from "@/lib/starter-script";

const STARTER_AUTHOR = "Language of Love 💌";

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

async function ensureStarterLesson(
  session: CoupleSession,
  starter: CoupleMember,
): Promise<Lesson | null> {
  if ((await listLessonsByKind(session.coupleId, "starter")).length > 0) {
    return null;
  }
  const built = buildStarterLesson({
    starterName: starter.name,
    starterSpeaks: starter.speaks,
    starterLearning: starter.learning,
  });
  const lesson: Lesson = {
    id: generateId("lesson"),
    coupleId: session.coupleId,
    topic: "starter",
    topicLabel: "Welcome from your partner",
    script: built.script,
    phrases: built.phrases,
    phraseLang: built.phraseLang,
    glossLang: built.glossLang,
    notes: `${starter.name} started your shared space and queued this little hello while you join.`,
    createdBy: STARTER_AUTHOR,
    authorMemberId: starter.id,
    createdByRole: "starter",
    createdAt: new Date().toISOString(),
    kind: "starter",
  };
  await saveLesson(lesson);
  return lesson;
}

export async function POST(request: Request) {
  if (!storageAvailable()) {
    return NextResponse.json(
      {
        error:
          "Couple storage is not configured. Add Vercel Blob, Upstash Redis, or use the full invite link from your partner.",
      },
      { status: 503 },
    );
  }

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
    if (!myEmail || !isValidEmail(myEmail)) {
      return NextResponse.json(
        { error: "Your email is required" },
        { status: 400 },
      );
    }

    const partnerAddr = partnerEmail?.trim() ?? "";
    if (!partnerAddr || !isValidEmail(partnerAddr)) {
      return NextResponse.json(
        { error: "Partner email is required" },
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
    await ensureStarterLesson(session, member);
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
      const hint =
        kvConfigured() || blobConfigured()
          ? "Code not found — double-check the code or paste the full invite link from your partner."
          : "Code not found — open the full invite link your partner sent (code-only join needs shared storage on the server).";
      return NextResponse.json({ error: hint }, { status: 404 });
    }
    if (existing.members.length >= 2) {
      return NextResponse.json(
        { error: "This couple is already linked" },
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

    const partnerSpeaks = speaks?.trim()
      ? normalizeLangCode(speaks)
      : normalizeLangCode(starter.learning);
    const partnerLearning = learning?.trim()
      ? normalizeLangCode(learning)
      : normalizeLangCode(starter.speaks);

    const member: CoupleMember = {
      id: generateId("m"),
      name: name.trim(),
      speaks: partnerSpeaks,
      learning: partnerLearning,
      role: "partner",
    };

    const session: CoupleSession = {
      ...existing,
      members: [...existing.members, member],
    };
    await saveCouple(session);

    const starterMember = session.members.find((m) => m.role === "starter");
    if (starterMember) await ensureStarterLesson(session, starterMember);

    const nextInviteToken = signInviteToken(session);
    return NextResponse.json({
      session,
      memberId: member.id,
      inviteToken: nextInviteToken,
    });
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
      return NextResponse.json(
        {
          error:
            "Code not found — ask your partner to send a new invite link or double-check the code.",
        },
        { status: 404 },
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
