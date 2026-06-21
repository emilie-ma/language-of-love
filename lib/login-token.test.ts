import { describe, expect, it } from "vitest";
import { signLoginToken, verifyLoginToken } from "./login-token";

describe("login-token", () => {
  it("signs and verifies a login payload", () => {
    const token = signLoginToken({
      coupleId: "c_test",
      memberId: "m_test",
      email: "Sam@Example.com",
    });
    expect(token).toBeTruthy();
    const payload = verifyLoginToken(token!);
    expect(payload?.coupleId).toBe("c_test");
    expect(payload?.memberId).toBe("m_test");
    expect(payload?.email).toBe("sam@example.com");
  });

  it("rejects tampered tokens", () => {
    const token = signLoginToken({
      coupleId: "c_test",
      memberId: "m_test",
      email: "sam@example.com",
    });
    expect(verifyLoginToken(`${token}x`)).toBeNull();
  });
});
