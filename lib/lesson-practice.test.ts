import { describe, expect, it } from "vitest";
import {
  buildPracticeDrills,
  drillStepLabel,
  entriesFor,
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
  it("builds one speak drill per sender phrase", () => {
    const drills = buildPracticeDrills(conversationalLesson, null);
    expect(drills).toHaveLength(2);
    expect(drills.every((d) => d.type === "speak")).toBe(true);
    expect(drills[0]?.phrase).toBe("请问值机柜台在哪里？");
    expect(drills[0]?.responsePhrase).toBe("请去二号航站楼。");
    expect(drillStepLabel(drills[0]!, 2)).toBe("Phrase 1 of 2");
  });

  it("uses even-index phrases for legacy lessons without role metadata", () => {
    const drills = buildPracticeDrills(legacyLesson, null);
    expect(drills).toHaveLength(2);
    expect(drills.every((d) => d.type === "speak")).toBe(true);
    expect(drills.map((d) => d.phrase)).toEqual(["Hello", "Good thanks"]);
    expect(entriesFor(legacyLesson)[1]?.promptContext).toBe("Hello");
  });
});
