"use client";

import Link from "next/link";
import { AppIcon, Check, Heart, Play } from "./AppIcons";
import {
  formatDiaryTime,
  lessonExcerpt,
  senderPracticeStatus,
} from "@/lib/lesson-utils";
import { getLessonProgress } from "@/lib/couple-client";
import { segmentLikelyPlayable } from "@/lib/segment-video";
import type { Lesson, LessonSegment } from "@/lib/types";

export type JournalCardRole = "author" | "recipient";

export interface JournalCardProps {
  lesson: Lesson;
  role: JournalCardRole;
  /** Partner or author display name for the diary line. */
  displayName: string;
  /** Optional profile photo data URL for the author/partner. */
  avatarDataUrl?: string;
  /** Where the card links to. Defaults to /practice/{id}. */
  href?: string;
}

function initialFor(name: string | undefined): string {
  if (!name) return "·";
  return name.trim()[0]?.toUpperCase() ?? "·";
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  return d
    .toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    .replace(/^0/, "");
}

export function JournalCard({
  lesson,
  role,
  displayName,
  avatarDataUrl,
  href,
}: JournalCardProps) {
  const excerpt = lessonExcerpt(lesson);
  const target = href ?? `/practice/${lesson.id}`;
  const thumbSegment: LessonSegment | null =
    lesson.segments?.[0] ??
    (lesson.videoDataUrl
      ? {
          id: "legacy",
          videoBase64: lesson.videoDataUrl,
          durationMs: lesson.durationMs ?? 0,
        }
      : null);
  const thumbSrc =
    thumbSegment && segmentLikelyPlayable(thumbSegment)
      ? `/api/lessons/${encodeURIComponent(lesson.id)}/video?segment=0`
      : null;
  const diaryWhen = formatDiaryTime(lesson.createdAt);
  const headline = `${displayName} · ${diaryWhen}`;

  let statusLabel = "";
  let statusKind = "muted";
  if (role === "author") {
    const st = senderPracticeStatus(lesson);
    statusLabel = st.label;
    statusKind = st.kind;
  } else {
    const progress = getLessonProgress(lesson.id);
    const done =
      Boolean(lesson.practicedAt) ||
      progress >= (lesson.phrases?.length ?? lesson.script?.length ?? 1);
    if (done) {
      statusLabel = "Practiced";
      statusKind = "practiced";
    } else if (progress > 0 || (lesson.practiceProgress ?? 0) > 0) {
      statusLabel = "Continue practice";
      statusKind = "in_progress";
    } else {
      statusLabel = "Practice";
      statusKind = "cta";
    }
  }

  const phraseTag =
    lesson.phrases?.length > 0
      ? `${lesson.phrases.length} phrase${lesson.phrases.length === 1 ? "" : "s"}`
      : null;

  return (
    <Link href={target} className="journal-card">
      <div className="journal-card-top">
        <div className="journal-avatar" aria-hidden>
          {avatarDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarDataUrl}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }}
            />
          ) : (
            initialFor(displayName)
          )}
        </div>
        <div className="journal-card-meta">
          <p className="journal-headline">{headline}</p>
          <p className="journal-clock">{formatClock(lesson.createdAt)}</p>
        </div>
        {thumbSrc ? (
          <div className="journal-thumb journal-thumb-inline">
            <video
              src={thumbSrc}
              muted
              playsInline
              preload="metadata"
              aria-hidden
            />
            <span className="thumb-play" aria-hidden>
              <AppIcon icon={Play} size={12} className="app-icon" />
            </span>
          </div>
        ) : (
          <div className="journal-thumb journal-thumb-inline placeholder" aria-hidden>
            <AppIcon icon={Heart} size={18} className="app-icon-muted" />
          </div>
        )}
      </div>

      {excerpt ? (
        lesson.notes?.trim() ? (
          <p className="journal-note">“{excerpt}”</p>
        ) : (
          <p className="journal-body">{excerpt}</p>
        )
      ) : (
        <p className="journal-body placeholder">Open to listen</p>
      )}

      <div className="journal-card-foot">
        {phraseTag ? (
          <span className="journal-soft-tag">{phraseTag}</span>
        ) : null}
        <span className={`journal-practice-dot ${statusKind}`} aria-hidden />
        <span className={`journal-status-line icon-btn ${statusKind}`}>
          {statusKind === "practiced" && (
            <AppIcon icon={Check} size={12} className="app-icon-accent" />
          )}
          {statusLabel}
        </span>
      </div>
    </Link>
  );
}

export function JournalRow({
  lesson,
  children,
}: {
  lesson: Lesson;
  children: React.ReactNode;
}) {
  const d = new Date(lesson.createdAt);
  const clock = d
    .toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    .replace(/^0/, "");
  return (
    <div className="journal-row">
      <div className="journal-time">{clock}</div>
      {children}
    </div>
  );
}
