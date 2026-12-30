import { NextResponse } from "next/server";
import {
  extractBearerToken,
  getAccountById,
  verifySessionToken,
} from "@/lib/auth";
import { getCouple } from "@/lib/server-store";

export async function GET(request: Request) {
  const token = extractBearerToken(request);
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return NextResponse.json(
      { error: "Session expired. Please sign in again." },
      { status: 401 },
    );
  }

  const account = await getAccountById(payload.userId);
  if (!account) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  let coupleState: { memberId: string; session: Awaited<ReturnType<typeof getCouple>> } | null = null;
  if (account.coupleId && account.memberId) {
    const session = await getCouple(account.coupleId);
    if (session) {
      coupleState = { memberId: account.memberId, session };
    }
  }

  return NextResponse.json({
    account,
    coupleState: coupleState?.session ? coupleState : null,
  });
}
