import { afterEach, describe, expect, it } from "vitest";
import { POST } from "./route";
import {
  getCoupleByInvite,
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
});
