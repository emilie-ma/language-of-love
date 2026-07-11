import { NextResponse } from "next/server";
import { getLesson } from "@/lib/server-store";
import { parseDataUrl, segmentMime } from "@/lib/segment-video";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const segmentIndex = Math.max(
    0,
    Number.parseInt(searchParams.get("segment") ?? "0", 10) || 0,
  );

  const lesson = await getLesson(id);
  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  const segments = lesson.segments?.length
    ? lesson.segments
    : lesson.videoDataUrl
      ? [
          {
            id: "legacy",
            videoBase64: lesson.videoDataUrl,
            durationMs: lesson.durationMs ?? 0,
            videoMime: lesson.videoDataUrl.startsWith("data:video/webm")
              ? "video/webm"
              : "video/mp4",
          },
        ]
      : [];

  const segment = segments[segmentIndex] ?? segments[0];
  if (!segment?.videoBase64) {
    return NextResponse.json({ error: "No video for segment" }, { status: 404 });
  }

  const parsed = parseDataUrl(segment.videoBase64);
  if (!parsed) {
    return NextResponse.json({ error: "Invalid video data" }, { status: 400 });
  }

  const bytes = Buffer.from(parsed.base64, "base64");
  const mime = segmentMime(segment);

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, max-age=3600",
      "Accept-Ranges": "bytes",
    },
  });
}
