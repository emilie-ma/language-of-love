import {
  getCouple,
  getEmailAccountIndex,
  listAllCoupleIds,
} from "./server-store";
import type { CoupleMember, CoupleRole, CoupleSession } from "./types";

export interface ResolvedCoupleAccount {
  session: CoupleSession;
  member: CoupleMember;
  email: string;
  role: CoupleRole;
}

export function normalizeAccountEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Find a joined member by starter or partner email on the couple session. */
export async function resolveCoupleAccountByEmail(
  email: string,
): Promise<ResolvedCoupleAccount | null> {
  const normalized = normalizeAccountEmail(email);
  if (!normalized) return null;

  const indexed = await getEmailAccountIndex(normalized);
  if (indexed?.memberId) {
    const session = await getCouple(indexed.coupleId);
    if (!session) return null;
    const member = session.members.find((m) => m.id === indexed.memberId);
    if (!member) return null;
    return { session, member, email: normalized, role: member.role };
  }

  return resolveCoupleAccountByEmailScan(normalized);
}

async function resolveCoupleAccountByEmailScan(
  normalized: string,
): Promise<ResolvedCoupleAccount | null> {
  const ids = await listAllCoupleIds();
  for (const coupleId of ids) {
    const session = await getCouple(coupleId);
    if (!session) continue;
    if (session.starterEmail?.trim().toLowerCase() === normalized) {
      const member = session.members.find((m) => m.role === "starter");
      if (member) {
        return { session, member, email: normalized, role: "starter" };
      }
    }
    if (session.partnerEmail?.trim().toLowerCase() === normalized) {
      const member = session.members.find((m) => m.role === "partner");
      if (member) {
        return { session, member, email: normalized, role: "partner" };
      }
    }
  }
  return null;
}

function namesMatch(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Match a couple member by the email on file (starter or partner slot). */
export function resolveMemberOnCoupleByEmail(
  session: CoupleSession,
  email: string,
): { member: CoupleMember; role: CoupleRole } | null {
  const normalized = normalizeAccountEmail(email);
  if (!normalized) return null;

  if (session.starterEmail?.trim().toLowerCase() === normalized) {
    const member = session.members.find((m) => m.role === "starter");
    if (member) return { member, role: "starter" };
  }

  if (session.partnerEmail?.trim().toLowerCase() === normalized) {
    const member = session.members.find((m) => m.role === "partner");
    if (member) return { member, role: "partner" };
  }

  return null;
}

/** True when email matches the invited partner who has not joined yet. */
export function isPendingPartnerEmail(
  session: CoupleSession,
  email: string,
): boolean {
  const normalized = normalizeAccountEmail(email);
  if (!normalized) return false;
  if (session.members.some((m) => m.role === "partner")) return false;
  return session.partnerEmail?.trim().toLowerCase() === normalized;
}

/** Verify name matches the member resolved from email on this couple. */
export function memberIdentityMatches(
  session: CoupleSession,
  email: string,
  name: string,
): { member: CoupleMember; role: CoupleRole } | null {
  const resolved = resolveMemberOnCoupleByEmail(session, email);
  if (!resolved || !namesMatch(resolved.member.name, name)) return null;
  return resolved;
}

/** Partner was invited by email but has not joined yet. */
export async function resolvePendingPartnerInvite(
  email: string,
): Promise<{ session: CoupleSession; inviteCode: string } | null> {
  const normalized = normalizeAccountEmail(email);
  if (!normalized) return null;

  const indexed = await getEmailAccountIndex(normalized);
  if (indexed?.memberId) return null;

  if (indexed && indexed.role === "partner") {
    const session = await getCouple(indexed.coupleId);
    if (
      session &&
      session.members.length < 2 &&
      session.partnerEmail?.trim().toLowerCase() === normalized
    ) {
      return { session, inviteCode: session.inviteCode };
    }
  }

  const ids = await listAllCoupleIds();
  for (const coupleId of ids) {
    const session = await getCouple(coupleId);
    if (!session) continue;
    if (
      session.partnerEmail?.trim().toLowerCase() === normalized &&
      session.members.length < 2 &&
      !session.members.some((m) => m.role === "partner")
    ) {
      return { session, inviteCode: session.inviteCode };
    }
  }
  return null;
}
