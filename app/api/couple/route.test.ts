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

describe("POST /api/couple", () => {
  it("create requires partnerEmail", async () => {
    const res = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "zh-CN",
      starterEmail: "alex@example.com",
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
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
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
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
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
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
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
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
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
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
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
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode.toLowerCase(),
      name: "Sam",
    });
    expect(joinRes.status).toBe(200);
  });

  it("join rejects invalid code length", async () => {
    const res = await coupleRequest({
      action: "join",
      inviteCode: "ABC",
      name: "Sam",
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
    });
    expect(res.status).toBe(404);
  });

  it("join rejects third member when couple is full", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    const firstJoin = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Sam",
    });
    expect(firstJoin.status).toBe(200);

    const secondJoin = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Extra",
    });
    expect(secondJoin.status).toBe(409);
    const secondData = await json<{ error: string; linked?: boolean }>(secondJoin);
    expect(secondData.error).toMatch(/already linked/i);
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
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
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
    });
    expect(joinOld.status).toBe(404);

    const joinNew = await coupleRequest({
      action: "join",
      inviteCode: refreshed.inviteCode,
      name: "Sam",
    });
    expect(joinNew.status).toBe(200);
  });

  it("returns expired when invite code tombstone exists", async () => {
    await markInviteCodeUsed("USED99");
    const res = await coupleRequest({
      action: "join",
      inviteCode: "USED99",
      name: "Sam",
    });
    expect(res.status).toBe(410);
    const data = await json<{ error: string; expired?: boolean }>(res);
    expect(data.error).toMatch(/expired/i);
    expect(data.expired).toBe(true);
  });

  it("invite code stops working after partner joins", async () => {
    const created = await coupleRequest({
      action: "create",
      name: "Alex",
      speaks: "en",
      learning: "es",
      starterEmail: "alex@example.com",
      partnerEmail: "sam@example.com",
    });
    const { session } = await json<{ session: { inviteCode: string } }>(created);

    const joinRes = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Sam",
    });
    expect(joinRes.status).toBe(200);

    const reuse = await coupleRequest({
      action: "join",
      inviteCode: session.inviteCode,
      name: "Extra",
    });
    expect(reuse.status).toBe(409);
    const reuseData = await json<{ error: string; linked?: boolean }>(reuse);
    expect(reuseData.error).toMatch(/already linked/i);
    expect(reuseData.linked).toBe(true);
  });
});
