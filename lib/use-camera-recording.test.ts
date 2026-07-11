import { describe, expect, it } from "vitest";
import {
  MAX_SEGMENT_SECONDS,
  MAX_TOTAL_SECONDS,
} from "./use-camera-recording";

/** Mirrors the recording tick auto-stop decision in useCameraRecording. */
function shouldAutoStopSegment(
  segmentSeconds: number,
  totalSeconds: number,
): boolean {
  return (
    segmentSeconds >= MAX_SEGMENT_SECONDS || totalSeconds >= MAX_TOTAL_SECONDS
  );
}

describe("recording timer limits", () => {
  it("auto-stops at per-phrase cap", () => {
    expect(shouldAutoStopSegment(MAX_SEGMENT_SECONDS, 4)).toBe(true);
    expect(shouldAutoStopSegment(MAX_SEGMENT_SECONDS - 1, 4)).toBe(false);
  });

  it("auto-stops at lesson total cap", () => {
    expect(shouldAutoStopSegment(3, MAX_TOTAL_SECONDS)).toBe(true);
    expect(shouldAutoStopSegment(3, MAX_TOTAL_SECONDS - 1)).toBe(false);
  });

  it("uses 8s per phrase and 32s total (iOS-aligned four-phrase lesson)", () => {
    expect(MAX_SEGMENT_SECONDS).toBe(8);
    expect(MAX_TOTAL_SECONDS).toBe(32);
    expect(MAX_TOTAL_SECONDS / MAX_SEGMENT_SECONDS).toBe(4);
  });
});
