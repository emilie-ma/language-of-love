import { describe, expect, it } from "vitest";
import {
  buildPracticeDrills,
  entriesFor,
  practiceTypeForRole,
  resolveTurnRole,
} from "./lesson-practice";
import type { Lesson } from "./types";

const conversationalLesson: Lesson = {
  id: "l1",
  coupleId: "c1",
  topic: "airport",
  topicLabel: "Airport",
  script: [],
  phrases: ["请问值机柜台在哪里？", "请去二号航站楼。", "我的航班几点登机？", "谢谢你的帮助。"],
  phraseEntries: [
    { text: "请问值机柜台在哪里？", turnRole: "teacher" },
    { text: "请去二号航站楼。", turnRole: "learner", promptContext: "请问值机柜台在哪里？" },
    { text: "我的航班几点登机？", turnRole: "teacher" },
    { text: "谢谢你的帮助。", turnRole: "learner", promptContext: "我的航班几点登机？" },
  ],
  conversationRoles: ["teacher", "learner", "teacher", "learner"],
  scenarioId: "airport",
  createdBy: "Alex",
  authorMemberId: "m_starter",
  createdByRole: "starter",
  createdAt: new Date().toISOString(),
  kind: "video",
  phraseLang: "zh-CN",
  glossLang: "en",
};

const legacyLesson: Lesson = {
  id: "l2",
  coupleId: "c1",
  topic: "freeform",
  topicLabel: "4 phrases",
  script: ["Hello", "How are you", "Good thanks", "See you"],
  phrases: ["Hello", "How are you", "Good thanks", "See you"],
  createdBy: "Alex",
  authorMemberId: "m_starter",
  createdByRole: "starter",
  createdAt: new Date().toISOString(),
  kind: "video",
  phraseLang: "en",
  glossLang: "es",
};

describe("lesson-practice", () => {
  it("maps teacher turns to respond and learner turns to repeat", () => {
    expect(practiceTypeForRole("teacher")).toBe("respond");
    expect(practiceTypeForRole("learner")).toBe("repeat");
    const entries = entriesFor(conversationalLesson);
    expect(resolveTurnRole(entries[0]!, 0, conversationalLesson)).toBe("teacher");
    expect(resolveTurnRole(entries[1]!, 1, conversationalLesson)).toBe("learner");
  });

  it("builds learn + repeat/respond for each of four phrases", () => {
    const drills = buildPracticeDrills(conversationalLesson, null);
    expect(drills).toHaveLength(8);
    expect(drills.filter((d) => d.type === "learn")).toHaveLength(4);
    expect(drills.filter((d) => d.type === "respond")).toHaveLength(2);
    expect(drills.filter((d) => d.type === "repeat")).toHaveLength(2);
    expect(new Set(drills.map((d) => d.phraseIndex)).size).toBe(4);
  });

  it("uses partner practice for legacy lessons without scenario metadata", () => {
    const drills = buildPracticeDrills(legacyLesson, null);
    expect(drills).toHaveLength(8);
    expect(drills.every((d) => d.type === "learn" || d.type === "repeat" || d.type === "respond")).toBe(true);
    expect(drills.some((d) => d.type === "listen" as never)).toBe(false);
    expect(entriesFor(legacyLesson)[1]?.promptContext).toBe("Hello");
  });
});
