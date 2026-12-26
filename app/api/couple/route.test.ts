import { afterEach, describe, expect, it } from "vitest";
import { POST } from "./route";
import {
  getCoupleByInvite,
  markInviteCodeUsed,
  resetMemoryStoreForTests,
} from "@/lib/server-store";
import { verifyInviteToken } from "@/lib/invite-token";

afterEach(() => {
  resetMemoryStoreForTests();
});

function coupleRequest(body: unknown) {
  return POST(
    new Request("http://localhost/api/couple", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

const PARTNER_EMAIL = "sam@example.com";
const STARTER_EMAIL = "alex@example.com";

describe("POST /api/couple", () => {
  it("create requires partnerEmail", async () => {
    const res = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
    });
    expect(res.status).toBe(400);
    const data = await json<{ error: string }>(res);
    expect(data.error).toMatch(/partner email/i);
  });

  it("create returns inviteCode and inviteToken", async () => {
    const res = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    expect(res.status).toBe(200);
    const data = await json<{
      session: { inviteCode: string };
      inviteToken: string | null;
    }>(res);
    expect(data.session.inviteCode).toHaveLength(6);
    expect(data.inviteToken).toBeTruthy();
  });

  it("join with code+token adds second member", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const createdData = await json<{
      session: { inviteCode: string };
      inviteToken: string;
    }>(created);

    resetMemoryStoreForTests();

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: createdData.session.inviteCode,
      inviteToken: createdData.inviteToken,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(joinRes.status).toBe(200);
    const joined = await json<{
      session: { members: { role: string; speaks: string; learning: string }[] };
    }>(joinRes);
    expect(joined.session.members).toHaveLength(2);
    const partner = joined.session.members.find((m) => m.role === "partner");
    expect(partner?.speaks).toBe("zh-CN");
    expect(partner?.learning).toBe("en");
  });

  it("join with code only works when persisted in same process", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const createdData = await json<{
      session: { inviteCode: string; coupleId: string };
    }>(created);

    const stored = await getCoupleByInvite(createdData.session.inviteCode);
    expect(stored?.coupleId).toBe(createdData.session.coupleId);

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: createdData.session.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(joinRes.status).toBe(200);
    const joined = await json<{ session: { members: unknown[] } }>(joinRes);
    expect(joined.session.members).toHaveLength(2);
  });

  it("join infers partner languages when speaks/learning omitted", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "zh-CN",
      learning: "en",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { session, inviteToken } = await json<{
      session: { inviteCode: string };
      inviteToken: string;
    }>(created);

    resetMemoryStoreForTests();

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      inviteToken,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    const joined = await json<{
      session: { members: { role: string; speaks: string; learning: string }[] };
    }>(joinRes);
    const partner = joined.session.members.find((m) => m.role === "partner");
    expect(partner).toEqual(
      expect.objectContaining({ speaks: "en", learning: "zh-CN" }),
    );
  });

  it("signed token verifies session payload", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { inviteToken } = await json<{ inviteToken: string }>(created);
    const verified = verifyInviteToken(inviteToken);
    expect(verified?.members[0]?.name).toBe("Alex");
  });

  it("join accepts lowercase invite code", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode.toLowerCase(),
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(joinRes.status).toBe(200);
  });

  it("join rejects invalid code length", async () => {
    const res = await coupleRequest({
      action: "join",
      inviteCode: "ABC",
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(res.status).toBe(400);
    const data = await json<{ error: string }>(res);
    expect(data.error).toMatch(/6 characters/i);
  });

  it("join rejects unknown code", async () => {
    const res = await coupleRequest({
      action: "join",
      inviteCode: "ZZZZZZ",
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(res.status).toBe(404);
  });

  it("join rejects wrong partner email before partner joins", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Sam",
      email: "wrong@example.com",
    });
    expect(joinRes.status).toBe(403);
  });

  it("signs in existing partner with same code after couple is linked", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    const firstJoin = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(firstJoin.status).toBe(200);
    const firstData = await json<{ memberId: string }>(firstJoin);

    const signIn = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(signIn.status).toBe(200);
    const signInData = await json<{
      memberId: string;
      signedIn?: boolean;
    }>(signIn);
    expect(signInData.signedIn).toBe(true);
    expect(signInData.memberId).toBe(firstData.memberId);
  });

  it("signs in starter with same code after couple is linked", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const createdData = await json<{
      session: { inviteCode: string };
      memberId: string;
    }>(created);

    await coupleRequest({
      action: "join",
      inviteCode: createdData.session.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });

    const signIn = await coupleRequest({
      action: "join",
      inviteCode: createdData.session.inviteCode,
      name: "Alex",
      email: STARTER_EMAIL,
    });
    expect(signIn.status).toBe(200);
    const signInData = await json<{ memberId: string; signedIn?: boolean }>(
      signIn,
    );
    expect(signInData.signedIn).toBe(true);
    expect(signInData.memberId).toBe(createdData.memberId);
  });

  it("rejects sign-in when name does not match email", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });

    const signIn = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Wrong Name",
      email: PARTNER_EMAIL,
    });
    expect(signIn.status).toBe(403);
    const data = await json<{ error: string }>(signIn);
    expect(data.error).toMatch(/name/i);
  });

  it("partner shares coupleId with starter after code-only join", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Emilie",
      speaks: "en",
      learning: "zh-TW",
      starterEmail: "emilie@example.com",
      partnerEmail: "partner@example.com",
    });
    const createdData = await json<{
      session: { inviteCode: string; coupleId: string };
    }>(created);

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: createdData.session.inviteCode,
      name: "Partner",
      email: "partner@example.com",
    });
    const joined = await json<{
      session: {
        coupleId: string;
        members: { role: string; name: string }[];
      };
    }>(joinRes);

    expect(joined.session.coupleId).toBe(createdData.session.coupleId);
    expect(joined.session.members.map((m) => m.name).sort()).toEqual([
      "Emilie",
      "Partner",
    ]);
  });

  it("refreshInviteCode issues a new code and retires the old one", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const createdData = await json<{
      session: { inviteCode: string; coupleId: string };
    }>(created);
    const oldCode = createdData.session.inviteCode;

    const refreshRes = await coupleRequest({
      action: "refreshInviteCode",
      coupleId: createdData.session.coupleId,
    });
    expect(refreshRes.status).toBe(200);
    const refreshed = await json<{ inviteCode: string }>(refreshRes);
    expect(refreshed.inviteCode).not.toBe(oldCode);
    expect(refreshed.inviteCode).toHaveLength(6);

    const joinOld = await coupleRequest({
      action: "join",
      inviteCode: oldCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(joinOld.status).toBe(404);

    const joinNew = await coupleRequest({
      action: "join",
      inviteCode: refreshed.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(joinNew.status).toBe(200);
  });

  it("updateLanguages changes teaching language and mirrors partner's learning", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const createdData = await json<{
      session: { inviteCode: string; coupleId: string };
      memberId: string;
    }>(created);

    await coupleRequest({
      action: "join",
      inviteCode: createdData.session.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });

    const res = await coupleRequest({
      action: "updateLanguages",
      coupleId: createdData.session.coupleId,
      memberId: createdData.memberId,
      speaks: "ru",
    });
    expect(res.status).toBe(200);
    const { session } = await json<{
      session: { members: { role: string; speaks: string; learning: string }[] };
    }>(res);

    const starter = session.members.find((m) => m.role === "starter");
    const partner = session.members.find((m) => m.role === "partner");
    expect(starter?.speaks).toBe("ru");
    expect(starter?.learning).toBe("zh-CN");
    expect(partner?.learning).toBe("ru");
    expect(partner?.speaks).toBe("zh-CN");

    // Persisted — a fresh GET-by-invite sees the new languages too.
    const stored = await getCoupleByInvite(createdData.session.inviteCode);
    expect(stored?.members.find((m) => m.role === "partner")?.learning).toBe("ru");
  });

  it("updateLanguages rejects teaching the language you're learning", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const createdData = await json<{
      session: { coupleId: string };
      memberId: string;
    }>(created);

    const res = await coupleRequest({
      action: "updateLanguages",
      coupleId: createdData.session.coupleId,
      memberId: createdData.memberId,
      speaks: "zh-CN",
    });
    expect(res.status).toBe(400);
    const data = await json<{ error: string }>(res);
    expect(data.error).toMatch(/learning/i);
  });

  it("returns expired when invite code tombstone exists", async () => {
    await markInviteCodeUsed("USED99");
    const res = await coupleRequest({
      action: "join",
      inviteCode: "USED99",
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(res.status).toBe(410);
    const data = await json<{ error: string; expired?: boolean }>(res);
    expect(data.error).toMatch(/expired/i);
    expect(data.expired).toBe(true);
  });

  it("invite code still works after partner joins", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Sam",
      email: PARTNER_EMAIL,
    });
    expect(joinRes.status).toBe(200);

    const stored = await getCoupleByInvite(session.inviteCode);
    expect(stored?.members).toHaveLength(2);

    const reuse = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Alex",
      email: STARTER_EMAIL,
    });
    expect(reuse.status).toBe(200);
    const reuseData = await json<{ signedIn?: boolean }>(reuse);
    expect(reuseData.signedIn).toBe(true);
  });

  it("updateAvatar persists and clears a member profile photo", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: STARTER_EMAIL,
      partnerEmail: PARTNER_EMAIL,
    });
    const { session, memberId } = await json<{
      session: { coupleId: string };
      memberId: string;
    }>(created);

    const sampleAvatar = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";
    const setRes = await coupleRequest({
      action: "updateAvatar",
      coupleId: session.coupleId,
      memberId,
      avatarDataUrl: sampleAvatar,
    });
    expect(setRes.status).toBe(200);
    const updated = await json<{
      session: { members: { id: string; avatarDataUrl?: string }[] };
    }>(setRes);
    expect(updated.session.members[0].avatarDataUrl).toBe(sampleAvatar);

    const badRes = await coupleRequest({
      action: "updateAvatar",
      coupleId: session.coupleId,
      memberId,
      avatarDataUrl: "https://evil.example/a.png",
    });
    expect(badRes.status).toBe(400);

    const clearRes = await coupleRequest({
      action: "updateAvatar",
      coupleId: session.coupleId,
      memberId,
      avatarDataUrl: "",
    });
    expect(clearRes.status).toBe(200);
    const cleared = await json<{
      session: { members: { id: string; avatarDataUrl?: string }[] };
    }>(clearRes);
    expect(cleared.session.members[0].avatarDataUrl).toBeUndefined();
  });
});
