import { NextResponse } from "next/server";
import type { CoupleRole, Lesson } from "@/lib/types";
import { extractPhrases } from "@/lib/phrases";
import { topicLabel } from "@/lib/topics";
import {
  generateId,
  getCouple,
  listLessons,
  saveLesson,
} from "@/lib/server-store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const coupleId = searchParams.get("coupleId");
  if (!coupleId) {
    return NextResponse.json({ error: "coupleId required" }, { status: 400 });
  }
  const lessons = listLessons(coupleId);
  return NextResponse.json({ lessons });
}

export async function POST(request: Request) {
  const body = await request.json();
  const {
    coupleId,
    topic,
    script,
    videoDataUrl,
    createdBy,
    createdByRole,
  } = body as {
    coupleId: string;
    topic: string;
    script: string[];
    videoDataUrl: string;
    createdBy: string;
    createdByRole: CoupleRole;
  };

  const couple = getCouple(coupleId);
  if (!couple) {
    return NextResponse.json({ error: "Couple not found" }, { status: 404 });
  }

  const lesson: Lesson = {
    id: generateId("lesson"),
    coupleId,
    topic,
    topicLabel: topicLabel(topic),
    script,
    phrases: extractPhrases(script),
    videoDataUrl,
    createdBy,
    createdByRole,
    createdAt: new Date().toISOString(),
  };

  saveLesson(lesson);
  return NextResponse.json({ lesson });
}
