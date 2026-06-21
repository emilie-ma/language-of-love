import { createHmac, timingSafeEqual } from "crypto";

const TOKEN_VERSION = "login-v1";
const APP_SALT = "language-of-love-login-v1";
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

export interface LoginTokenPayload {
  coupleId: string;
  memberId: string;
  email: string;
  exp: number;
}

function tokenSecret(): string | null {
  const explicit =
    process.env.LOGIN_TOKEN_SECRET?.trim() ||
    process.env.COUPLE_INVITE_SECRET?.trim() ||
    process.env.INVITE_TOKEN_SECRET?.trim();
  if (explicit) return explicit;

  const projectId = process.env.VERCEL_PROJECT_ID?.trim();
  if (projectId) {
    return createHmac("sha256", APP_SALT).update(projectId).digest("hex");
  }

  if (process.env.NODE_ENV !== "production") return "lol-dev-login-secret";
  return null;
}

export function loginTokensAvailable(): boolean {
  return tokenSecret() !== null;
}

function signPayload(payloadB64: string): string {
  const secret = tokenSecret();
  if (!secret) throw new Error("Login token secret not configured");
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function signLoginToken(
  payload: Omit<LoginTokenPayload, "exp">,
  ttlMs = DEFAULT_TTL_MS,
): string | null {
  if (!loginTokensAvailable()) return null;
  const full: LoginTokenPayload = {
    ...payload,
    email: payload.email.trim().toLowerCase(),
    exp: Date.now() + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(full), "utf8").toString(
    "base64url",
  );
  return `${TOKEN_VERSION}.${payloadB64}.${signPayload(payloadB64)}`;
}

export function verifyLoginToken(token: string): LoginTokenPayload | null {
  if (!loginTokensAvailable()) return null;

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null;

  const [, payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const expected = signPayload(payloadB64);
  try {
    const a = Buffer.from(sig, "base64url");
    const b = Buffer.from(expected, "base64url");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const data = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as LoginTokenPayload;
    if (!data?.coupleId || !data.memberId || !data.email || !data.exp) {
      return null;
    }
    if (Date.now() > data.exp) return null;
    return { ...data, email: data.email.trim().toLowerCase() };
  } catch {
    return null;
  }
}
