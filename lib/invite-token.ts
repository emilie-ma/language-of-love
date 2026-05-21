import { createHmac, timingSafeEqual } from "crypto";
import type { CoupleSession } from "./types";
import { normalizeInviteCode } from "./server-store";

const TOKEN_VERSION = "v1";
const APP_SALT = "language-of-love-invite-v1";

function tokenSecret(): string | null {
  const explicit =
    process.env.COUPLE_INVITE_SECRET?.trim() ||
    process.env.INVITE_TOKEN_SECRET?.trim();
  if (explicit) return explicit;

  // Stable per-Vercel-project secret so signed invite links work without manual env setup.
  const projectId = process.env.VERCEL_PROJECT_ID?.trim();
  if (projectId) {
    return createHmac("sha256", APP_SALT).update(projectId).digest("hex");
  }

  if (process.env.NODE_ENV !== "production") return "lol-dev-invite-secret";
  return null;
}

export function inviteTokensAvailable(): boolean {
  return tokenSecret() !== null;
}

function signPayload(payloadB64: string): string {
  const secret = tokenSecret();
  if (!secret) throw new Error("Invite token secret not configured");
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function signInviteToken(session: CoupleSession): string | null {
  if (!inviteTokensAvailable()) return null;
  const payload = Buffer.from(JSON.stringify(session), "utf8").toString(
    "base64url",
  );
  const sig = signPayload(payload);
  return `${TOKEN_VERSION}.${payload}.${sig}`;
}

export function verifyInviteToken(token: string): CoupleSession | null {
  if (!inviteTokensAvailable()) return null;

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null;

  const [, payload, sig] = parts;
  if (!payload || !sig) return null;

  const expected = signPayload(payload);
  try {
    const a = Buffer.from(sig, "base64url");
    const b = Buffer.from(expected, "base64url");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const session = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as CoupleSession;
    if (
      !session?.coupleId ||
      !session.inviteCode ||
      !Array.isArray(session.members)
    ) {
      return null;
    }
    session.inviteCode = normalizeInviteCode(session.inviteCode);
    return session;
  } catch {
    return null;
  }
}
