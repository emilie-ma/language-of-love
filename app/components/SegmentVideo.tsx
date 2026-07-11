"use client";

import { useEffect, useMemo, useState } from "react";
import {
  blobUrlFromSegment,
  segmentLikelyPlayable,
  segmentMime,
  segmentVideoApiUrl,
} from "@/lib/segment-video";
import type { LessonSegment } from "@/lib/types";

interface SegmentVideoProps {
  lessonId: string;
  segment: LessonSegment;
  segmentIndex?: number;
  className?: string;
  autoPlay?: boolean;
  controls?: boolean;
  muted?: boolean;
}

export default function SegmentVideo({
  lessonId,
  segment,
  segmentIndex = 0,
  className,
  autoPlay = false,
  controls = true,
  muted = false,
}: SegmentVideoProps) {
  const [blobSrc, setBlobSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const apiSrc = useMemo(
    () => segmentVideoApiUrl(lessonId, segmentIndex),
    [lessonId, segmentIndex],
  );

  const playable = segmentLikelyPlayable(segment);
  const isWebm = segmentMime(segment).includes("webm");

  useEffect(() => {
    const blob = blobUrlFromSegment(segment);
    if (!blob) return;
    setBlobSrc(blob.url);
    return () => blob.revoke();
  }, [segment]);

  if (!playable || failed) {
    return (
      <div className={`segment-video-fallback ${className ?? ""}`.trim()}>
        <p className="segment-video-fallback-title">Video preview unavailable</p>
        <p className="segment-video-fallback-hint">
          {isWebm
            ? "This clip was recorded on desktop Chrome (WebM). Phrase breakdown and your response recording still work below."
            : "Could not load this clip — use the phrase breakdown and record your response."}
        </p>
      </div>
    );
  }

  return (
    <video
      key={apiSrc}
      className={className}
      src={blobSrc ?? apiSrc}
      controls={controls}
      playsInline
      muted={muted}
      autoPlay={autoPlay}
      preload="metadata"
      onError={() => setFailed(true)}
    />
  );
}
