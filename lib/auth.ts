import {
  createHmac,
  createPublicKey,
  createVerify,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
  type JsonWebKey as CryptoJsonWebKey,
} from "crypto";
import { kvConfigured } from "./server-store";

export type AuthProvider = "email" | "apple" | "google";

export interface UserAccount {
  userId: string;
  email: string;
  name: string;
  provider: AuthProvider;
  appleSub?: string;
  googleSub?: string;
  coupleId?: string;
  memberId?: string;
  avatarDataUrl?: string;
  createdAt: string;
}

export interface SessionTokenPayload {
  userId: string;
  email: string;
  name: string;
  provider: AuthProvider;
  coupleId?: string;
  memberId?: string;
  exp: number;
}

export interface PartnerInviteRecord {
  token: string;
  shortCode: string;
  coupleId: string;
  inviterUserId: string;
  inviterMemberId: string;
  inviterName: string;
  inviterSpeaks: string;
  inviterLearning: string;
  partnerEmail?: string;
  createdAt: string;
  expiresAt: number;
  usedAt?: string;
  usedByUserId?: string;
}

interface OtpRecord {
  email: string;
  codeHash: string;
  name?: string;
  expiresAt: number;
  attempts: number;
}

const SESSION_VERSION = "sess-v1";
const SESSION_SALT = "language-of-love-session-v1";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const PAIR_INVITE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const ACCOUNT_PREFIX = "lol:acct:";
const ACCOUNT_EMAIL_PREFIX = "lol:acct-email:";
const ACCOUNT_APPLE_PREFIX = "lol:acct-apple:";
const ACCOUNT_GOOGLE_PREFIX = "lol:acct-google:";
const OTP_PREFIX = "lol:otp:";
const PAIR_INVITE_PREFIX = "lol:pair-invite:";
const PAIR_SHORT_PREFIX = "lol:pair-short:";

interface AuthMemoryStore {
  accounts: Map<string, UserAccount>;
  emailToUserId: Map<string, string>;
  appleToUserId: Map<string, string>;
  googleToUserId: Map<string, string>;
  otps: Map<string, OtpRecord>;
  pairInvites: Map<string, PartnerInviteRecord>;
  shortToToken: Map<string, string>;
}

declare global {
  // eslint-disable-next-line no-var
  var __lolAuthStore: AuthMemoryStore | undefined;
}

function authMem(): AuthMemoryStore {
  if (!globalThis.__lolAuthStore) {
    globalThis.__lolAuthStore = {
      accounts: new Map(),
      emailToUserId: new Map(),
      appleToUserId: new Map(),
      googleToUserId: new Map(),
      otps: new Map(),
      pairInvites: new Map(),
      shortToToken: new Map(),
    };
  }
  return globalThis.__lolAuthStore;
}

type KvClient = {
  get: <T>(key: string) => Promise<T | null>;
  set: (key: string, value: unknown) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
};

let authKvClient: KvClient | null = null;

async function getKv(): Promise<KvClient | null> {
  if (!kvConfigured()) return null;
  if (authKvClient) return authKvClient;
  if (
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    const { Redis } = await import("@upstash/redis");
    authKvClient = Redis.fromEnv();
    return authKvClient;
  }
  const { kv } = await import("@vercel/kv");
  authKvClient = kv;
  return authKvClient;
}

function authSecret(): string {
  const explicit =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.LOGIN_TOKEN_SECRET?.trim() ||
    process.env.INVITE_TOKEN_SECRET?.trim();
  if (explicit) return explicit;
  const projectId = process.env.VERCEL_PROJECT_ID?.trim();
  if (projectId) {
    return createHmac("sha256", SESSION_SALT).update(projectId).digest("hex");
  }
  return "lol-dev-auth-session-secret";
}

function hmacSign(value: string): string {
  return createHmac("sha256", authSecret()).update(value).digest("base64url");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// MARK: - Signed Session Tokens

export function signSessionToken(
  account: UserAccount,
  ttlMs = SESSION_TTL_MS,
): string {
  const payload: SessionTokenPayload = {
    userId: account.userId,
    email: account.email,
    name: account.name,
    provider: account.provider,
    coupleId: account.coupleId,
    memberId: account.memberId,
    exp: Date.now() + ttlMs,
  };
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${SESSION_VERSION}.${b64}.${hmacSign(b64)}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== SESSION_VERSION) return null;
  const [, b64, sig] = parts;
  if (!b64 || !sig) return null;

  const expected = hmacSign(b64);
  try {
    const a = Buffer.from(sig, "base64url");
    const b = Buffer.from(expected, "base64url");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(b64, "base64url").toString("utf8"),
    ) as SessionTokenPayload;
    if (!payload?.userId || !payload.email || !payload.exp) return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

// MARK: - User Account Persistence

export async function saveAccount(account: UserAccount): Promise<UserAccount> {
  const normalized: UserAccount = {
    ...account,
    email: normalizeEmail(account.email),
    name: account.name.trim() || account.email.split("@")[0] || "Partner",
  };
  const kv = await getKv();
  if (kv) {
    await kv.set(ACCOUNT_PREFIX + normalized.userId, normalized);
    await kv.set(ACCOUNT_EMAIL_PREFIX + normalized.email, normalized.userId);
    if (normalized.appleSub) {
      await kv.set(
        ACCOUNT_APPLE_PREFIX + normalized.appleSub,
        normalized.userId,
      );
    }
    if (normalized.googleSub) {
      await kv.set(
        ACCOUNT_GOOGLE_PREFIX + normalized.googleSub,
        normalized.userId,
      );
    }
  } else {
    const m = authMem();
    m.accounts.set(normalized.userId, normalized);
    m.emailToUserId.set(normalized.email, normalized.userId);
    if (normalized.appleSub) {
      m.appleToUserId.set(normalized.appleSub, normalized.userId);
    }
    if (normalized.googleSub) {
      m.googleToUserId.set(normalized.googleSub, normalized.userId);
    }
  }
  return normalized;
}

export async function getAccountById(
  userId: string,
): Promise<UserAccount | null> {
  const kv = await getKv();
  if (kv) {
    return (await kv.get<UserAccount>(ACCOUNT_PREFIX + userId)) ?? null;
  }
  return authMem().accounts.get(userId) ?? null;
}

export async function getAccountByEmail(
  email: string,
): Promise<UserAccount | null> {
  const norm = normalizeEmail(email);
  const kv = await getKv();
  const userId = kv
    ? await kv.get<string>(ACCOUNT_EMAIL_PREFIX + norm)
    : authMem().emailToUserId.get(norm) ?? null;
  if (!userId) return null;
  return getAccountById(userId);
}

export async function getAccountByAppleSub(
  sub: string,
): Promise<UserAccount | null> {
  const kv = await getKv();
  const userId = kv
    ? await kv.get<string>(ACCOUNT_APPLE_PREFIX + sub)
    : authMem().appleToUserId.get(sub) ?? null;
  if (!userId) return null;
  return getAccountById(userId);
}

export async function getAccountByGoogleSub(
  sub: string,
): Promise<UserAccount | null> {
  const kv = await getKv();
  const userId = kv
    ? await kv.get<string>(ACCOUNT_GOOGLE_PREFIX + sub)
    : authMem().googleToUserId.get(sub) ?? null;
  if (!userId) return null;
  return getAccountById(userId);
}

export async function findOrCreateAccount(opts: {
  email: string;
  name?: string;
  provider: AuthProvider;
  appleSub?: string;
  googleSub?: string;
  avatarDataUrl?: string;
}): Promise<UserAccount> {
  const normEmail = normalizeEmail(opts.email);
  let existing: UserAccount | null = null;
  if (opts.appleSub) existing = await getAccountByAppleSub(opts.appleSub);
  if (!existing && opts.googleSub) {
    existing = await getAccountByGoogleSub(opts.googleSub);
  }
  if (!existing && normEmail) {
    existing = await getAccountByEmail(normEmail);
  }

  if (existing) {
    const updated: UserAccount = {
      ...existing,
      email: normEmail || existing.email,
      name: opts.name?.trim() || existing.name,
      appleSub: opts.appleSub ?? existing.appleSub,
      googleSub: opts.googleSub ?? existing.googleSub,
      avatarDataUrl: existing.avatarDataUrl ?? opts.avatarDataUrl,
    };
    return saveAccount(updated);
  }

  const created: UserAccount = {
    userId: randomUUID(),
    email: normEmail,
    name: opts.name?.trim() || normEmail.split("@")[0] || "Partner",
    provider: opts.provider,
    appleSub: opts.appleSub,
    googleSub: opts.googleSub,
    avatarDataUrl: opts.avatarDataUrl,
    createdAt: new Date().toISOString(),
  };
  return saveAccount(created);
}

// MARK: - 6-Digit Email OTP

function hashOtp(email: string, code: string): string {
  return createHmac("sha256", authSecret())
    .update(`${normalizeEmail(email)}:${code.trim()}`)
    .digest("hex");
}

export async function issueEmailOtp(
  email: string,
  name?: string,
): Promise<{ code: string; expiresAt: number }> {
  const norm = normalizeEmail(email);
  const code = String(randomInt(100000, 1000000));
  const record: OtpRecord = {
    email: norm,
    codeHash: hashOtp(norm, code),
    name: name?.trim() || undefined,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  };
  const kv = await getKv();
  if (kv) {
    await kv.set(OTP_PREFIX + norm, record);
  } else {
    authMem().otps.set(norm, record);
  }
  return { code, expiresAt: record.expiresAt };
}

export async function verifyEmailOtp(
  email: string,
  code: string,
): Promise<{ ok: true; name?: string } | { ok: false; reason: string }> {
  const norm = normalizeEmail(email);
  const cleanCode = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, reason: "Enter the 6-digit code from your email." };
  }

  const kv = await getKv();
  const record = kv
    ? await kv.get<OtpRecord>(OTP_PREFIX + norm)
    : authMem().otps.get(norm) ?? null;

  if (!record) {
    return { ok: false, reason: "No active code found. Request a new code." };
  }
  if (Date.now() > record.expiresAt) {
    if (kv) await kv.del(OTP_PREFIX + norm);
    else authMem().otps.delete(norm);
    return { ok: false, reason: "That code expired. Request a new code." };
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    if (kv) await kv.del(OTP_PREFIX + norm);
    else authMem().otps.delete(norm);
    return {
      ok: false,
      reason: "Too many incorrect attempts. Request a new code.",
    };
  }

  const expected = Buffer.from(record.codeHash, "hex");
  const actual = Buffer.from(hashOtp(norm, cleanCode), "hex");
  const match =
    expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!match) {
    record.attempts += 1;
    if (kv) await kv.set(OTP_PREFIX + norm, record);
    else authMem().otps.set(norm, record);
    return { ok: false, reason: "Incorrect code. Check your email and try again." };
  }

  // Burn OTP immediately on success (single-use)
  if (kv) await kv.del(OTP_PREFIX + norm);
  else authMem().otps.delete(norm);
  return { ok: true, name: record.name };
}

// MARK: - Single-Use 24h Partner Invite Links

const SHORT_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateShortCode(length = 8): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SHORT_ALPHABET[bytes[i]! % SHORT_ALPHABET.length];
  }
  return out;
}

export async function createPartnerInvite(opts: {
  coupleId: string;
  inviterUserId: string;
  inviterMemberId: string;
  inviterName: string;
  inviterSpeaks: string;
  inviterLearning: string;
  partnerEmail?: string;
}): Promise<PartnerInviteRecord> {
  const token = randomBytes(24).toString("base64url");
  const shortCode = generateShortCode(8);
  const record: PartnerInviteRecord = {
    token,
    shortCode,
    coupleId: opts.coupleId,
    inviterUserId: opts.inviterUserId,
    inviterMemberId: opts.inviterMemberId,
    inviterName: opts.inviterName,
    inviterSpeaks: opts.inviterSpeaks,
    inviterLearning: opts.inviterLearning,
    partnerEmail: opts.partnerEmail ? normalizeEmail(opts.partnerEmail) : undefined,
    createdAt: new Date().toISOString(),
    expiresAt: Date.now() + PAIR_INVITE_TTL_MS,
  };

  const kv = await getKv();
  if (kv) {
    await kv.set(PAIR_INVITE_PREFIX + token, record);
    await kv.set(PAIR_SHORT_PREFIX + shortCode, token);
  } else {
    authMem().pairInvites.set(token, record);
    authMem().shortToToken.set(shortCode, token);
  }
  return record;
}

export async function getPartnerInvite(
  tokenOrShortCode: string,
): Promise<PartnerInviteRecord | null> {
  const cleaned = tokenOrShortCode.trim();
  if (!cleaned) return null;
  const kv = await getKv();

  let direct = kv
    ? await kv.get<PartnerInviteRecord>(PAIR_INVITE_PREFIX + cleaned)
    : authMem().pairInvites.get(cleaned) ?? null;
  if (direct) return direct;

  const upper = cleaned.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const mappedToken = kv
    ? await kv.get<string>(PAIR_SHORT_PREFIX + upper)
    : authMem().shortToToken.get(upper) ?? null;
  if (!mappedToken) return null;

  direct = kv
    ? await kv.get<PartnerInviteRecord>(PAIR_INVITE_PREFIX + mappedToken)
    : authMem().pairInvites.get(mappedToken) ?? null;
  return direct;
}

export async function consumePartnerInvite(
  tokenOrShortCode: string,
  usedByUserId: string,
): Promise<PartnerInviteRecord | null> {
  const invite = await getPartnerInvite(tokenOrShortCode);
  if (!invite) return null;
  if (invite.usedAt || Date.now() > invite.expiresAt) return null;

  const consumed: PartnerInviteRecord = {
    ...invite,
    usedAt: new Date().toISOString(),
    usedByUserId,
  };
  const kv = await getKv();
  if (kv) {
    await kv.set(PAIR_INVITE_PREFIX + invite.token, consumed);
    await kv.del(PAIR_SHORT_PREFIX + invite.shortCode);
  } else {
    authMem().pairInvites.set(invite.token, consumed);
    authMem().shortToToken.delete(invite.shortCode);
  }
  return consumed;
}

// MARK: - Apple Identity Token Verification (JWKS RS256)

interface AppleJwk extends CryptoJsonWebKey {
  kid?: string;
}

let cachedAppleKeys: { keys: AppleJwk[]; fetchedAt: number } | null = null;

async function fetchAppleJwks(): Promise<AppleJwk[]> {
  if (cachedAppleKeys && Date.now() - cachedAppleKeys.fetchedAt < 3600_000) {
    return cachedAppleKeys.keys;
  }
  const res = await fetch("https://appleid.apple.com/auth/keys");
  if (!res.ok) throw new Error("Failed to fetch Apple public keys");
  const json = (await res.json()) as { keys?: AppleJwk[] };
  const keys = json.keys ?? [];
  cachedAppleKeys = { keys, fetchedAt: Date.now() };
  return keys;
}

export async function verifyAppleIdentityToken(identityToken: string): Promise<{
  sub: string;
  email?: string;
}> {
  const parts = identityToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed Apple identity token");
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];

  const header = JSON.parse(
    Buffer.from(headerB64, "base64url").toString("utf8"),
  ) as { kid?: string; alg?: string };
  if (!header.kid || header.alg !== "RS256") {
    throw new Error("Unsupported Apple token header");
  }

  const keys = await fetchAppleJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("Apple signing key not found");

  const pubKey = createPublicKey({ key: jwk, format: "jwk" });
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, "base64url");
  if (!verifier.verify(pubKey, sigBuf)) {
    throw new Error("Invalid Apple identity token signature");
  }

  const payload = JSON.parse(
    Buffer.from(payloadB64, "base64url").toString("utf8"),
  ) as {
    iss?: string;
    aud?: string;
    sub?: string;
    email?: string;
    exp?: number;
  };

  if (payload.iss !== "https://appleid.apple.com") {
    throw new Error("Invalid Apple token issuer");
  }
  if (!payload.exp || Date.now() / 1000 > payload.exp) {
    throw new Error("Apple identity token expired");
  }
  const allowedAudiences = [
    process.env.APPLE_CLIENT_ID?.trim(),
    "emiliema2005-gmail.com.LanguageOfLove",
  ].filter(Boolean);
  if (payload.aud && !allowedAudiences.includes(payload.aud)) {
    throw new Error("Invalid Apple token audience");
  }
  if (!payload.sub) {
    throw new Error("Missing Apple subject");
  }

  return { sub: payload.sub, email: payload.email };
}

export function resetAuthMemoryStore(): void {
  globalThis.__lolAuthStore = undefined;
}
