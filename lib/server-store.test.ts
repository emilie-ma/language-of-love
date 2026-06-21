import { afterEach, describe, expect, it, vi } from "vitest";
import {
  generateInviteCode,
  getCoupleByInvite,
  normalizeInviteCode,
  removeInviteCodeFromIndex,
  resetMemoryStoreForTests,
  rotateInviteCode,
  saveCouple,
} from "./server-store";
import type { CoupleSession } from "./types";

afterEach(() => {
  resetMemoryStoreForTests();
});

describe("normalizeInviteCode", () => {
  it("trims and uppercases", () => {
    expect(normalizeInviteCode(" abc123 ")).toBe("ABC123");
  });
});

describe("generateInviteCode", () => {
  it("returns 6-character codes from unambiguous charset", () => {
    const code = generateInviteCode();
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it("generates unique codes in a batch", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateInviteCode()));
    expect(codes.size).toBe(200);
  });
});

describe("invite index persistence", () => {
  it("finds couple by invite code after saveCouple", async () => {
    const session: CoupleSession = {
      coupleId: "c_persist1",
      inviteCode: generateInviteCode(),
      members: [
        {
          id: "m1",
          name: "Starter",
          speaks: "en",
          learning: "zh-CN",
          role: "starter",
        },
      ],
      createdAt: new Date().toISOString(),
    };
    await saveCouple(session);
    const found = await getCoupleByInvite(session.inviteCode);
    expect(found?.coupleId).toBe(session.coupleId);
  });

  it("loops until unique when index already has code", async () => {
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.5);

    const first: CoupleSession = {
      coupleId: "c_dup1",
      inviteCode: "AAAAAA",
      members: [],
      createdAt: new Date().toISOString(),
    };
    await saveCouple(first);

    let code = generateInviteCode();
    while (await getCoupleByInvite(code)) {
      code = generateInviteCode();
    }
    expect(code).not.toBe("AAAAAA");

    vi.restoreAllMocks();
  });

  it("rotateInviteCode replaces code and retires the old one", async () => {
    const session: CoupleSession = {
      coupleId: "c_rotate1",
      inviteCode: "AAAAAA",
      members: [
        {
          id: "m1",
          name: "Starter",
          speaks: "en",
          learning: "zh-CN",
          role: "starter",
        },
      ],
      createdAt: new Date().toISOString(),
    };
    await saveCouple(session);

    const rotated = await rotateInviteCode(session);
    expect(rotated.inviteCode).not.toBe("AAAAAA");
    expect(rotated.inviteCode).toHaveLength(6);

    expect(await getCoupleByInvite("AAAAAA")).toBeUndefined();
    expect((await getCoupleByInvite(rotated.inviteCode))?.coupleId).toBe(
      session.coupleId,
    );
  });

  it("removeInviteCodeFromIndex clears lookup", async () => {
    const session: CoupleSession = {
      coupleId: "c_remove1",
      inviteCode: "BBBBBB",
      members: [],
      createdAt: new Date().toISOString(),
    };
    await saveCouple(session);
    expect(await getCoupleByInvite("BBBBBB")).toBeDefined();

    await removeInviteCodeFromIndex("BBBBBB");
    expect(await getCoupleByInvite("BBBBBB")).toBeUndefined();
  });
});
