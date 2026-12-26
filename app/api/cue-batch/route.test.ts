import { describe, expect, it } from "vitest";
import { POST } from "./route";

function cueBatchRequest(body: unknown) {
  return POST(
    new Request("http://localhost/api/cue-batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

describe("POST /api/cue-batch", () => {
  it("returns four conversation cues for a language pair", async () => {
    const res = await cueBatchRequest({
      partnerLearning: "es",
      speakerNative: "en",
      count: 4,
      shuffleScenario: true,
    });
    expect(res.status).toBe(200);
    const data = await json<{
      cues: { cue: string; hint: string; role?: string }[];
      scenarioId: string;
      scenarioLabel: string;
    }>(res);
    expect(data.cues).toHaveLength(4);
    expect(data.cues[0]?.cue.length).toBeGreaterThan(0);
    expect(data.scenarioId).toBeTruthy();
    expect(data.scenarioLabel).toBeTruthy();
  });

  it("attaches ruby pairs for Chinese partner learning", async () => {
    const res = await cueBatchRequest({
      partnerLearning: "zh-CN",
      speakerNative: "en",
      count: 4,
      chineseVariant: "simplified",
      scenarioId: "restaurant",
    });
    expect(res.status).toBe(200);
    const data = await json<{
      cues: { cue: string; ruby?: { char: string; py: string }[] }[];
    }>(res);
    expect(data.cues.length).toBeGreaterThan(0);
    const withHanzi = data.cues.find((c) => /[\u4e00-\u9fff]/.test(c.cue));
    expect(withHanzi).toBeDefined();
    expect(withHanzi?.ruby?.length).toBeGreaterThan(0);
    expect(withHanzi?.ruby?.[0]).toMatchObject({
      char: expect.any(String),
      py: expect.any(String),
    });
  });

  it("omits ruby for non-Chinese languages", async () => {
    const res = await cueBatchRequest({
      partnerLearning: "es",
      speakerNative: "en",
      count: 4,
      scenarioId: "restaurant",
    });
    expect(res.status).toBe(200);
    const data = await json<{
      cues: { cue: string; ruby?: unknown }[];
    }>(res);
    expect(data.cues.every((c) => c.ruby == null)).toBe(true);
  });

  it("returns 503 instead of unrelated static prompts when customTopic has no AI key", async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      const res = await cueBatchRequest({
        partnerLearning: "es",
        speakerNative: "en",
        count: 4,
        customTopic: "Ordering boba",
      });
      expect(res.status).toBe(503);
      const data = await json<{ error?: string }>(res);
      expect(data.error).toMatch(/Custom lessons/i);
    } finally {
      if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey;
    }
  });
});
