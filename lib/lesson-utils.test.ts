import { describe, expect, it } from "vitest";
import { canPracticeLesson, inboxLessons, isLessonAuthor } from "./lesson-utils";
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

  it("inbox excludes starter welcome lessons", () => {
    const partnerState = stateFor("partner", "m_partner");
    const welcome: Lesson = {
      ...baseLesson,
      id: "welcome",
      kind: "starter",
      topic: "starter",
      topicLabel: "Welcome",
    };
    expect(inboxLessons([welcome], partnerState)).toEqual([]);
  });

  it("inbox excludes lessons you authored", () => {
    const starterState = stateFor("starter", "m_starter");
    const partnerState = stateFor("partner", "m_partner");
    const partnerLesson: Lesson = {
      ...baseLesson,
      id: "lesson2",
      authorMemberId: "m_partner",
      createdBy: "Sam",
      createdByRole: "partner",
    };
    const all = [baseLesson, partnerLesson];
    expect(inboxLessons(all, starterState).map((l) => l.id)).toEqual(["lesson2"]);
    expect(inboxLessons(all, partnerState).map((l) => l.id)).toEqual(["lesson1"]);
  });
});
