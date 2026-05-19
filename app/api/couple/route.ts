import { NextResponse } from "next/server";
import type { CoupleMember, CoupleSession } from "@/lib/types";
import {
  generateId,
  generateInviteCode,
  getCouple,
  getCoupleByInvite,
  saveCouple,
} from "@/lib/server-store";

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
      speaks,
      learning,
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
      speaks,
      learning,
      role: "partner",
    };

    const session: CoupleSession = {
      ...existing,
      members: [...existing.members, member],
    };
    saveCouple(session);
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
