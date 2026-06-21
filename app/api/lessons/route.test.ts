import { afterEach, describe, expect, it } from "vitest";
import { GET, MAX_LESSON_BODY_BYTES, POST } from "./route";
import { resetMemoryStoreForTests, saveCouple, saveLesson } from "@/lib/server-store";
import type { CoupleSession, Lesson } from "@/lib/types";

afterEach(() => {
  resetMemoryStoreForTests();
});

async function seedCouple(): Promise<CoupleSession> {
  const session: CoupleSession = {
    coupleId: "c_lesson_test",
    inviteCode: "TEST01",
    members: [
      {
        id: "m1",
        name: "Alex",
        speaks: "en",
        learning: "zh-CN",
        role: "starter",
      },
    ],
    createdAt: new Date().toISOString(),
  };
  await saveCouple(session);
  return session;
}

function lessonRequest(body: unknown, contentLength?: number) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (contentLength != null) {
    headers["content-length"] = String(contentLength);
  }
  return POST(
    new Request("http://localhost/api/lessons", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/lessons", () => {
  it("accepts lesson payload under size limit", async () => {
    const session = await seedCouple();
    const tinyVideo =
      "data:video/webm;base64," + Buffer.from("tiny").toString("base64");
    const res = await lessonRequest({
      coupleId: session.coupleId,
      topic: "freeform",
      script: ["How was your day", "Did you eat lunch"],
      segments: [
        {
          id: "s1",
          videoBase64: tinyVideo,
          durationMs: 1000,
          transcript: [
            { text: "How was your day", startMs: 0, endMs: 900 },
          ],
        },
      ],
      transcript: [{ text: "How was your day", startMs: 0, endMs: 900 }],
      createdBy: "Alex",
      authorMemberId: "m1",
      createdByRole: "starter",
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { lesson: { phrases: string[] } };
    expect(data.lesson.phrases.length).toBeGreaterThan(0);
    expect(res.headers.get("content-type")).toMatch(/json/i);
  });

  it("accepts four segments without thumbnails", async () => {
    const session = await seedCouple();
    const tinyVideo =
      "data:video/webm;base64," + Buffer.from("clip").toString("base64");
    const segments = Array.from({ length: 4 }, (_, i) => ({
      id: `s${i}`,
      videoBase64: tinyVideo,
      durationMs: 800,
      transcript: [
        {
          text: `Phrase number ${i + 1} for testing`,
          startMs: 0,
          endMs: 700,
        },
      ],
    }));
    const res = await lessonRequest({
      coupleId: session.coupleId,
      topic: "freeform",
      script: segments.map((_, i) => `Phrase ${i + 1}`),
      segments,
      createdBy: "Alex",
      authorMemberId: "m1",
      createdByRole: "starter",
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      lesson: { segments?: unknown[]; phrases: string[] };
    };
    expect(data.lesson.segments).toHaveLength(4);
    expect(data.lesson.phrases.length).toBeGreaterThan(0);
  });

  it("rejects oversized payload with JSON 413", async () => {
    const session = await seedCouple();
    const res = await lessonRequest(
      {
        coupleId: session.coupleId,
        topic: "freeform",
        script: ["x"],
        createdBy: "Alex",
        createdByRole: "starter",
      },
      MAX_LESSON_BODY_BYTES + 1,
    );
    expect(res.status).toBe(413);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/too large/i);
  });

  it("rejects parsed JSON body over size limit", async () => {
    const session = await seedCouple();
    const huge = "data:video/webm;base64," + "A".repeat(MAX_LESSON_BODY_BYTES);
    const res = await lessonRequest({
      coupleId: session.coupleId,
      topic: "freeform",
      script: ["x"],
      segments: [{ id: "s1", videoBase64: huge, durationMs: 1000 }],
      createdBy: "Alex",
      createdByRole: "starter",
    });
    expect(res.status).toBe(413);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/too large/i);
  });
});

describe("GET /api/lessons", () => {
  it("returns only partner lessons when memberId is provided", async () => {
    const session = await seedCouple();
    const mine: Lesson = {
      id: "lesson_mine",
      coupleId: session.coupleId,
      topic: "airport",
      topicLabel: "Airport",
      script: ["Hello"],
      phrases: ["Hello"],
      createdBy: "Alex",
      authorMemberId: "m1",
      createdByRole: "starter",
      createdAt: new Date().toISOString(),
      kind: "video",
    };
    const theirs: Lesson = {
      ...mine,
      id: "lesson_theirs",
      createdBy: "Sam",
      authorMemberId: "m2",
      createdByRole: "partner",
    };
    await saveLesson(mine);
    await saveLesson(theirs);

    const res = await GET(
      new Request(
        `http://localhost/api/lessons?coupleId=${session.coupleId}&memberId=m1`,
      ),
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as { lessons: Lesson[] };
    expect(data.lessons.map((l) => l.id)).toEqual(["lesson_theirs"]);
  });
});
