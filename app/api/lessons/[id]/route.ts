import { NextResponse } from "next/server";
import { getLesson, saveLesson } from "@/lib/server-store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const lesson = getLesson(id);
  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }
  return NextResponse.json({ lesson });
}

/**
 * Patch a lesson — currently used to cache translations once the practice page
 * has fetched them, so subsequent opens are instant.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const lesson = getLesson(id);
  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }
  const body = (await request.json()) as { translations?: string[] };
  const next = { ...lesson };
  if (Array.isArray(body.translations)) {
    next.translations = body.translations;
    if (next.phraseEntries) {
      next.phraseEntries = next.phraseEntries.map((p, i) => ({
        ...p,
        translation: body.translations?.[i] ?? p.translation,
      }));
    }
  }
  saveLesson(next);
  return NextResponse.json({ lesson: next });
}
