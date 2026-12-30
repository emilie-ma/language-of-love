import { beforeEach, describe, expect, it } from "vitest";
import {
  consumePartnerInvite,
  createPartnerInvite,
  findOrCreateAccount,
  getPartnerInvite,
  issueEmailOtp,
  resetAuthMemoryStore,
  signSessionToken,
  verifyEmailOtp,
  verifySessionToken,
} from "./auth";

describe("lib/auth", () => {
  beforeEach(() => {
    resetAuthMemoryStore();
  });

  it("issues and verifies signed session tokens and rejects tampering", async () => {
    const account = await findOrCreateAccount({
      email: "Emilie@Example.com",
      name: "Emilie",
      provider: "email",
    });
    const token = signSessionToken(account);
    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe(account.userId);
    expect(verified?.email).toBe("emilie@example.com");

    // Tampered signature must fail
    const bad = token.slice(0, -3) + "xxx";
    expect(verifySessionToken(bad)).toBeNull();
  });

  it("issues single-use 6-digit email OTPs and rejects reuse or wrong codes", async () => {
    const { code } = await issueEmailOtp("partner@example.com", "Alex");
    expect(code).toMatch(/^\d{6}$/);

    const wrong = await verifyEmailOtp("partner@example.com", "000000");
    expect(wrong.ok).toBe(false);

    const right = await verifyEmailOtp("partner@example.com", code);
    expect(right.ok).toBe(true);
    if (right.ok) expect(right.name).toBe("Alex");

    // Single-use: second verification with same code must fail
    const replay = await verifyEmailOtp("partner@example.com", code);
    expect(replay.ok).toBe(false);
  });

  it("creates single-use 24h partner invite links that burn after one accept", async () => {
    const invite = await createPartnerInvite({
      coupleId: "couple-1",
      inviterUserId: "user-1",
      inviterMemberId: "member-1",
      inviterName: "Emilie",
      inviterSpeaks: "en",
      inviterLearning: "zh-CN",
    });

    expect(invite.token.length).toBeGreaterThanOrEqual(20);
    expect(invite.shortCode).toHaveLength(8);

    // Lookup works by both full token and 8-char short code
    expect((await getPartnerInvite(invite.token))?.coupleId).toBe("couple-1");
    expect((await getPartnerInvite(invite.shortCode))?.coupleId).toBe("couple-1");

    // First accept succeeds
    const consumed = await consumePartnerInvite(invite.token, "user-2");
    expect(consumed?.usedByUserId).toBe("user-2");

    // Second accept with token or shortCode fails (single-use!)
    expect(await consumePartnerInvite(invite.token, "user-3")).toBeNull();
    expect(await consumePartnerInvite(invite.shortCode, "user-3")).toBeNull();
  });
});
