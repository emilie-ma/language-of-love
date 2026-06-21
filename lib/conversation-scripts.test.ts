import { describe, expect, it } from "vitest";
import { pickStaticConversationForScenario } from "./conversation-scripts";

describe("pickStaticConversationForScenario", () => {
  it("returns 4 alternating teacher/learner turns for vacation", () => {
    const turns = pickStaticConversationForScenario("vacation", "zh-CN", "en");
    expect(turns).toHaveLength(4);
    expect(turns.map((t) => t.role)).toEqual([
      "teacher",
      "learner",
      "teacher",
      "learner",
    ]);
    expect(turns[0].cue).toMatch(/[\u4e00-\u9fff]/);
    expect(turns[1].promptContext).toBe(turns[0].cue);
    expect(turns[1].hint).toMatch(/[A-Za-z]/);
  });

  it("returns a linear food-preference conversation", () => {
    const turns = pickStaticConversationForScenario("conversation", "en", "zh-CN");
    expect(turns).toHaveLength(4);
    expect(turns[0].cue).toMatch(/favorite/i);
    expect(turns[2].cue).toMatch(/spicy/i);
  });

  it("returns grocery scenario lines", () => {
    const turns = pickStaticConversationForScenario("grocery", "en", "en");
    expect(turns[0].cue).toMatch(/bread/i);
    expect(turns[2].cue).toMatch(/vegetable/i);
  });
});
