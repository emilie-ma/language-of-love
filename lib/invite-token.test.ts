import { describe, expect, it } from "vitest";
import { signInviteToken, verifyInviteToken } from "./invite-token";
import type { CoupleSession } from "./types";

const sampleSession: CoupleSession = {
  coupleId: "c_test123",
  inviteCode: "ABC234",
  members: [
    {
      id: "m_starter",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      role: "starter",
    },
  ],
  createdAt: new Date().toISOString(),
};

describe("invite-token", () => {
  it("signs and verifies a round-trip token", () => {
    const token = signInviteToken(sampleSession);
    expect(token).toBeTruthy();
    const verified = verifyInviteToken(token!);
    expect(verified?.coupleId).toBe(sampleSession.coupleId);
    expect(verified?.inviteCode).toBe("ABC234");
    expect(verified?.members).toHaveLength(1);
  });

  it("rejects tampered tokens", () => {
    const token = signInviteToken(sampleSession)!;
    const parts = token.split(".");
    parts[1] = `${parts[1]}x`;
    expect(verifyInviteToken(parts.join("."))).toBeNull();
  });

  it("rejects garbage input", () => {
    expect(verifyInviteToken("not-a-token")).toBeNull();
    expect(verifyInviteToken("")).toBeNull();
  });
});
