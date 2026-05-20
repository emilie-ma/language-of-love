"use client";

import Link from "next/link";
import type { Lesson } from "@/lib/types";
import { topicColor, topicById } from "@/lib/topics";

type Status =
  | { kind: "new"; label: string }
  | { kind: "played"; label: string }
  | { kind: "waiting"; label: string }
  | { kind: "sent"; label: string };

export interface JournalCardProps {
  lesson: Lesson;
  /** What status footer to render below the body. */
  status: Status;
  /** Where the card links to. Defaults to /practice/{id}. */
  href?: string;
  /** Optional eyebrow above excerpt (e.g. "From Alex"). */
  fromLabel?: string;
  /** Cap excerpt to N characters before ellipsis. Default 110. */
  excerptMax?: number;
}

function initialFor(name: string | undefined): string {
  if (!name) return "·";
  return name.trim()[0]?.toUpperCase() ?? "·";
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) {
    return d
      .toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      })
      .replace(/^0/, "");
  }
  const diffMs = now.getTime() - d.getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
  if (days <= 1) return "1d ago";
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function excerptFor(lesson: Lesson, max: number): string {
  if (lesson.notes) return lesson.notes;
  const first = lesson.phrases?.[0] ?? lesson.script?.[0] ?? "";
  if (!first) return "";
  return first.length > max ? first.slice(0, max - 1).trimEnd() + "…" : first;
}

export function JournalCard({
  lesson,
  status,
  href,
  fromLabel,
  excerptMax = 110,
}: JournalCardProps) {
  const topic = topicById(lesson.topic);
  const color = topicColor(lesson.kind === "starter" ? "starter" : lesson.topic);
  const excerpt = excerptFor(lesson, excerptMax);
  const target = href ?? `/practice/${lesson.id}`;
  const thumbSrc =
    lesson.segments?.[0]?.videoBase64 ?? lesson.videoDataUrl ?? null;
  return (
    <Link href={target} className="journal-card">
      <div className="journal-card-head">
        <div className="journal-avatar" aria-hidden>
          {initialFor(lesson.createdBy)}
        </div>
        <span className="journal-card-head-spacer" aria-hidden />
        <span
          className="journal-pill"
          style={{ background: color.bg, color: color.fg }}
        >
          <span className="pill-emoji" aria-hidden>
            {lesson.kind === "starter" ? "💌" : topic?.emoji ?? "✨"}
          </span>
          <span>
            {lesson.kind === "starter" ? "Welcome" : topic?.label ?? "Lesson"}
          </span>
        </span>
      </div>

      {fromLabel ? (
        <p className="journal-from">{fromLabel}</p>
      ) : null}

      {excerpt ? (
        lesson.notes ? (
          <p className="journal-note">“{excerpt}”</p>
        ) : (
          <p className="journal-body">{excerpt}</p>
        )
      ) : (
        <p className="journal-body placeholder">
          {lesson.phrases.length} phrase
          {lesson.phrases.length === 1 ? "" : "s"} to practice
        </p>
      )}

      <div className="journal-thumbs">
        {thumbSrc ? (
          <div className="journal-thumb">
            <video
              src={`${thumbSrc}#t=0.1`}
              muted
              playsInline
              preload="metadata"
              aria-hidden
            />
            <span className="thumb-play" aria-hidden>
              ▶
            </span>
          </div>
        ) : (
          <div className="journal-thumb" aria-hidden>
            <span>💌</span>
          </div>
        )}
      </div>

      <div className={`journal-status ${status.kind}`}>
        <span className="dot" aria-hidden />
        <span>{status.label}</span>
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
  return (
    <div className="journal-row">
      <div className="journal-time">{formatTime(lesson.createdAt)}</div>
      {children}
    </div>
  );
}
