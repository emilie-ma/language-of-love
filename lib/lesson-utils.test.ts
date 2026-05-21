import { describe, expect, it } from "vitest";
import { canPracticeLesson, isLessonAuthor } from "./lesson-utils";
import type { Lesson, UserCoupleState } from "./types";

function stateFor(role: "starter" | "partner", memberId: string): UserCoupleState {
  return {
    memberId,
    session: {
      coupleId: "c1",
      inviteCode: "ABC123",
      members: [
        {
          id: "m_starter",
          name: "Alex",
          speaks: "en",
          learning: "zh-CN",
          role: "starter",
        },
        {
          id: "m_partner",
          name: "Sam",
          speaks: "zh-CN",
          learning: "en",
          role: "partner",
        },
      ],
      createdAt: new Date().toISOString(),
    },
  };
}

const baseLesson: Lesson = {
  id: "lesson1",
  coupleId: "c1",
  topic: "freeform",
  topicLabel: "4 phrases",
  script: ["Hello"],
  phrases: ["Hello"],
  createdBy: "Alex",
  authorMemberId: "m_starter",
  createdByRole: "starter",
  createdAt: new Date().toISOString(),
  kind: "video",
};

describe("practice author gating", () => {
  it("marks sender as author", () => {
    const state = stateFor("starter", "m_starter");
    expect(isLessonAuthor(baseLesson, state)).toBe(true);
    expect(canPracticeLesson(baseLesson, state)).toBe(false);
  });

  it("allows partner to practice", () => {
    const state = stateFor("partner", "m_partner");
    expect(isLessonAuthor(baseLesson, state)).toBe(false);
    expect(canPracticeLesson(baseLesson, state)).toBe(true);
  });
});
