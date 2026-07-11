import { NextResponse } from "next/server";
import type { ChineseVariant, PhraseEntry, WordBreakdown } from "@/lib/types";
import { deleteLesson, getLesson, saveLesson } from "@/lib/server-store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const lesson = await getLesson(id);
  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }
  return NextResponse.json({ lesson });
}

/**
 * Patch a lesson — translations, word breakdowns, practice status.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const lesson = await getLesson(id);
  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }
  const body = (await request.json()) as {
    translations?: string[];
    phraseEntries?: Array<{
      breakdown?: WordBreakdown[];
      chineseVariant?: ChineseVariant;
    }>;
    practicedAt?: string;
    practiceProgress?: number;
    chineseVariant?: ChineseVariant;
  };
  const next = { ...lesson };

  if (Array.isArray(body.translations)) {
    next.translations = body.translations;
    if (next.phraseEntries) {
      next.phraseEntries = next.phraseEntries.map((p: PhraseEntry, i: number) => ({
        ...p,
        translation: body.translations?.[i] ?? p.translation,
      }));
    }
  }

  if (body.chineseVariant) {
    next.chineseVariant = body.chineseVariant;
  }

  if (Array.isArray(body.phraseEntries) && next.phraseEntries) {
    next.phraseEntries = next.phraseEntries.map((p: PhraseEntry, i: number) => {
      const patch = body.phraseEntries?.[i];
      if (!patch) return p;
      return {
        ...p,
        breakdown: patch.breakdown ?? p.breakdown,
        chineseVariant: patch.chineseVariant ?? p.chineseVariant,
      };
    });
  }

  if (typeof body.practiceProgress === "number") {
    next.practiceProgress = Math.min(
      100,
      Math.max(0, Math.round(body.practiceProgress)),
    );
  }

  if (body.practicedAt) {
    next.practicedAt = body.practicedAt;
    next.practiceProgress = 100;
  }

  await saveLesson(next);
  return NextResponse.json({ lesson: next });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const coupleId = searchParams.get("coupleId");
  if (!coupleId) {
    return NextResponse.json({ error: "coupleId required" }, { status: 400 });
  }
  const lesson = await getLesson(id);
  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }
  await deleteLesson(id, coupleId);
  return NextResponse.json({ ok: true });
}
