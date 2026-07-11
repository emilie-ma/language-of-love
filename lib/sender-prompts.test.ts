import { describe, expect, it } from "vitest";
import { senderPromptsFromTurns } from "./sender-prompts";

describe("senderPromptsFromTurns", () => {
  it("pairs teacher/learner alternation into 4 sender prompts", () => {
    const prompts = senderPromptsFromTurns([
      { role: "teacher", cue: "Hi, how are you?", hint: "Hello" },
      { role: "learner", cue: "I'm good, how are you?", hint: "" },
      { role: "teacher", cue: "I'm good too. What are you doing?", hint: "" },
      { role: "learner", cue: "Just relaxing.", hint: "" },
      { role: "teacher", cue: "That sounds nice.", hint: "" },
      { role: "learner", cue: "What about you?", hint: "" },
      { role: "teacher", cue: "I'm making dinner.", hint: "" },
      { role: "learner", cue: "What are you making?", hint: "" },
    ]);

    expect(prompts).toHaveLength(4);
    expect(prompts.every((p) => p.role === "teacher")).toBe(true);
    expect(prompts[0]?.cue).toBe("Hi, how are you?");
    expect(prompts[0]?.partnerLine).toBe("I'm good, how are you?");
    expect(prompts[1]?.cue).toBe("I'm good too. What are you doing?");
    expect(prompts[1]?.partnerLine).toBe("Just relaxing.");
    expect(prompts[1]?.cue).not.toContain("I'm good, how are you");
  });

  it("passes through sender-only batches with partnerLine", () => {
    const prompts = senderPromptsFromTurns([
      { role: "teacher", cue: "A", hint: "", partnerLine: "B" },
      { role: "teacher", cue: "C", hint: "", partnerLine: "D" },
    ]);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]?.partnerLine).toBe("B");
  });

  it("carries the learner turn's hint as partnerLineHint", () => {
    const prompts = senderPromptsFromTurns([
      {
        role: "teacher",
        cue: "请送我们去火车站，好吗？",
        hint: "Could you take us to the train station, please?",
      },
      {
        role: "learner",
        cue: "好的，请上车。大概二十分钟。",
        hint: "Sure — get in. It should take about twenty minutes.",
      },
    ]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]?.partnerLine).toBe("好的，请上车。大概二十分钟。");
    expect(prompts[0]?.partnerLineHint).toBe(
      "Sure — get in. It should take about twenty minutes.",
    );
  });

  it("keeps partnerLineHint through toConversationTurnInputs", async () => {
    const { toConversationTurnInputs } = await import("./sender-prompts");
    const turns = toConversationTurnInputs([
      {
        role: "teacher",
        cue: "A",
        hint: "a",
        partnerLine: "B",
        partnerLineHint: "b",
      },
    ]);
    expect(turns[0]?.partnerLineHint).toBe("b");
  });
});
