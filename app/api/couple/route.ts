import { NextResponse } from "next/server";
import type { CoupleMember, CoupleSession, Lesson } from "@/lib/types";
import {
  generateId,
  generateInviteCode,
  getCouple,
  getCoupleByInvite,
  listLessonsByKind,
  saveCouple,
  saveLesson,
} from "@/lib/server-store";
import { normalizeLangCode } from "@/lib/languages";
import { buildStarterLesson } from "@/lib/starter-script";

const STARTER_AUTHOR = "Language of Love 💌";

function ensureStarterLesson(
  session: CoupleSession,
  starter: CoupleMember,
): Lesson | null {
  if (listLessonsByKind(session.coupleId, "starter").length > 0) return null;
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
  saveLesson(lesson);
  return lesson;
}

export async function POST(request: Request) {
  const body = await request.json();
  const action = body.action as string;

  if (action === "create") {
    const { name, speaks, learning, partnerEmail } = body as {
      name: string;
      speaks: string;
      learning: string;
      partnerEmail?: string;
    };

    let inviteCode = generateInviteCode();
    while (getCoupleByInvite(inviteCode)) {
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
      partnerEmail: partnerEmail?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    saveCouple(session);
    ensureStarterLesson(session, member);
    return NextResponse.json({ session, memberId: member.id });
  }

  if (action === "join") {
    const { inviteCode, name, speaks, learning } = body as {
      inviteCode: string;
      name: string;
      speaks: string;
      learning: string;
    };

    const existing = getCoupleByInvite(inviteCode);
    if (!existing) {
      return NextResponse.json({ error: "Invalid invite code" }, { status: 404 });
    }
    if (existing.members.length >= 2) {
      return NextResponse.json({ error: "This couple is already linked" }, { status: 409 });
    }

    const member: CoupleMember = {
      id: generateId("m"),
      name: name.trim(),
      speaks: normalizeLangCode(speaks),
      learning: normalizeLangCode(learning),
      role: "partner",
    };

    const session: CoupleSession = {
      ...existing,
      members: [...existing.members, member],
    };
    saveCouple(session);

    // Safety net — if for some reason the starter lesson didn't get created
    // (e.g. couple was created before this feature shipped), make one now
    // using the starter member's languages.
    const starter = session.members.find((m) => m.role === "starter");
    if (starter) ensureStarterLesson(session, starter);

    return NextResponse.json({ session, memberId: member.id });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const coupleId = searchParams.get("coupleId");
  const code = searchParams.get("code");

  if (code) {
    const session = getCoupleByInvite(code);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ session });
  }

  if (coupleId) {
    const session = getCouple(coupleId);
    if (!session) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ session });
  }

  return NextResponse.json({ error: "coupleId or code required" }, { status: 400 });
}
