import { describe, expect, it } from "vitest";
import { stripLessonForCache } from "./lesson-utils";
import type { Lesson } from "./types";

describe("stripLessonForCache", () => {
  it("removes video payloads but keeps lesson metadata", () => {
    const lesson: Lesson = {
      id: "l1",
      coupleId: "c1",
      topic: "freeform",
      topicLabel: "Freeform",
      script: ["你好"],
      phrases: ["你好"],
      createdBy: "Alex",
      createdByRole: "teacher",
      createdAt: "2026-01-01T00:00:00.000Z",
      videoDataUrl: "data:video/mp4;base64,AAAA",
      segments: [
        {
          id: "s1",
          videoBase64: "data:video/mp4;base64,BBBB",
          durationMs: 3000,
          thumbnailBase64: "data:image/jpeg;base64,CCCC",
        },
      ],
    };

    const slim = stripLessonForCache(lesson);
    expect(slim.videoDataUrl).toBeUndefined();
    expect(slim.segments?.[0]?.videoBase64).toBe("");
    expect(slim.segments?.[0]?.thumbnailBase64).toBeUndefined();
    expect(slim.segments?.[0]?.durationMs).toBe(3000);
    expect(slim.phrases).toEqual(["你好"]);
  });
});
