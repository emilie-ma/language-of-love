import type { Lesson, LessonSegment } from "./types";

export function parseDataUrl(
  dataUrl: string,
): { mime: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;,]+)?(?:;[^,]*)?,([\s\S]+)$/);
  if (!match) return null;
  return { mime: match[1] || "video/mp4", base64: match[2]! };
}

export function segmentMime(segment: LessonSegment): string {
  if (segment.videoMime?.trim()) return segment.videoMime.trim();
  const parsed = parseDataUrl(segment.videoBase64);
  return parsed?.mime ?? "video/mp4";
}

export function isWebmMime(mime: string): boolean {
  return mime.toLowerCase().includes("webm");
}

/** Browser can play this segment's codec (WebM fails on Safari/iOS). */
export function segmentLikelyPlayable(segment: LessonSegment): boolean {
  if (typeof document === "undefined") return true;
  const mime = segmentMime(segment);
  const video = document.createElement("video");
  const support = video.canPlayType(mime);
  return support === "probably" || support === "maybe";
}

export function segmentVideoApiUrl(lessonId: string, segmentIndex: number): string {
  return `/api/lessons/${encodeURIComponent(lessonId)}/video?segment=${segmentIndex}`;
}

export function blobUrlFromSegment(segment: LessonSegment): {
  url: string;
  revoke: () => void;
} | null {
  const parsed = parseDataUrl(segment.videoBase64);
  if (!parsed) return null;
  try {
    const binary = atob(parsed.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: parsed.mime });
    const url = URL.createObjectURL(blob);
    return { url, revoke: () => URL.revokeObjectURL(url) };
  } catch {
    return null;
  }
}

export function pickSegmentForPhrase(
  lesson: Lesson,
  segments: LessonSegment[] | null,
  phraseIndex: number,
  phraseCount: number,
): LessonSegment | null {
  const list = segments ?? [];
  if (!list.length) return null;
  if (list.length === phraseCount) return list[phraseIndex] ?? list[0] ?? null;
  return list[Math.min(phraseIndex, list.length - 1)] ?? null;
}
