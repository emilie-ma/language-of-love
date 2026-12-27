"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSpeechRecognitionLang } from "./languages";
import { isIOS } from "./platform";
import type { TranscriptSegment } from "./types";

export type CameraStatus =
  | "idle"
  | "requesting"
  | "ready"
  | "recording"
  | "review"
  | "denied";

/**
 * One recorded snap segment in story format. Stored client-side until the
 * user hits "Send" — `videoBase64` is filled lazily at that point.
 */
export interface RecordingSegment {
  id: string;
  blob: Blob;
  url: string;
  durationMs: number;
  transcript: TranscriptSegment[];
  thumbnailDataUrl?: string;
}

/**
 * The flat payload we ship to /api/lessons for a single concatenated
 * recording. `segments` carries per-segment data; legacy single-clip
 * lessons still get a `dataUrl` from the first/only segment.
 */
export interface RecordedPayload {
  segments: Array<{
    id: string;
    videoBase64: string;
    durationMs: number;
    thumbnailBase64?: string;
    transcript: TranscriptSegment[];
    videoMime?: string;
  }>;
  /** Flattened transcript across all segments (timestamps re-based to the global timeline). */
  transcript: TranscriptSegment[];
  /** Total duration across all segments in ms. */
  durationMs: number;
  /** Legacy: data URL for the first segment, for backward-compat clients. */
  dataUrl: string;
  recognitionSupported: boolean;
}

export const MAX_TOTAL_SECONDS = 32;
/** Per-segment cap — keeps base64 payload under Vercel's ~4.5MB body limit. */
export const MAX_SEGMENT_SECONDS = 8;
/** Hard ceiling — each lesson is exactly four phrases. */
const MAX_SEGMENTS = 4;
const TARGET_SEGMENTS = 4;
/** ~1.2 Mbps keeps short portrait clips sharp while 4 segments still fit upload caps. */
const VIDEO_BITS_PER_SECOND = 1_200_000;
const AUDIO_BITS_PER_SECOND = 96_000;
const MAX_SR_RESTARTS = 5;
const SR_TAIL_MS = 180;

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function preferredVideoMime(): string {
  if (typeof MediaRecorder === "undefined") return "video/mp4";
  const candidates = [
    "video/mp4;codecs=h264,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=h264",
    "video/webm;codecs=vp9",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/mp4";
}

export type SrErrorKind =
  | "no-speech"
  | "audio-capture"
  | "not-allowed"
  | "network"
  | "unknown";

export interface UseCameraRecording {
  attachVideo: (el: HTMLVideoElement | null) => void;
  status: CameraStatus;
  /** Seconds elapsed in the CURRENT segment. */
  seconds: number;
  /** Seconds across all segments so far. */
  totalSeconds: number;
  segments: RecordingSegment[];
  /**
   * The just-recorded segment waiting on the user's Keep / Redo confirmation.
   * Until confirmed it is NOT in `segments` and is NOT counted toward the
   * cumulative transcript offset — so a discard cleanly rewinds.
   */
  pendingSegment: RecordingSegment | null;
  /** Once finalize() is called, the bundled payload. */
  recorded: RecordedPayload | null;
  recognitionSupported: boolean;
  liveTranscript: TranscriptSegment[];
  error: string | null;
  /** Non-fatal toasts (SR errors, segment-cap, etc). */
  toast: string | null;
  /** Hard ceiling on segments — used for capping; UI should display `targetSegments`. */
  maxSegments: number;
  /** Target segment count for this session — always 4. */
  targetSegments: number;
  /** Max seconds per phrase segment. */
  maxSegmentSeconds: number;
  /** Max total seconds across all segments. */
  maxTotalSeconds: number;
  requestCamera(): Promise<void>;
  /** Start recording a NEW segment. */
  startSegment(language: string): void;
  /** End the current segment; the clip moves to `pendingSegment` (NOT pushed). */
  endSegment(): void;
  /** Commit `pendingSegment` to the segments list. */
  confirmPendingSegment(): void;
  /** Throw away `pendingSegment` and rewind totals. */
  discardPendingSegment(): void;
  /** Drop a committed segment. */
  removeSegment(id: string): void;
  /** Drop ALL segments and return to live preview. */
  resetSegments(): Promise<void>;
  /** Bundle `segments` into a single payload (sets `recorded`). */
  finalize(): Promise<RecordedPayload | null>;
  /** Clear `recorded` and stay on review. */
  clearRecorded(): void;
}

export interface UseCameraRecordingOptions {
  /** Language the recorder speaks — drives SpeechRecognition BCP-47 tag. */
  spokenLanguage?: string;
}

export function useCameraRecording(
  options?: UseCameraRecordingOptions,
): UseCameraRecording {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mimeRef = useRef(preferredVideoMime());
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  /** Cumulative duration across completed segments — for the global timeline. */
  const cumulativeMsRef = useRef<number>(0);
  const segmentTranscriptRef = useRef<TranscriptSegment[]>([]);
  const lastEndRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionLangRef = useRef<string>("");
  const recognitionRestartsRef = useRef<number>(0);
  /** Pending interim text that hasn't been finalized yet — flushed on stop. */
  const pendingInterimRef = useRef<string>("");
  const isRecordingRef = useRef(false);
  const endingSegmentRef = useRef(false);
  const secondsRef = useRef(0);
  const totalSecondsRef = useRef(0);
  const spokenLanguageRef = useRef<string>(options?.spokenLanguage ?? "en");

  const [status, setStatus] = useState<CameraStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [segments, setSegments] = useState<RecordingSegment[]>([]);
  const [pendingSegment, setPendingSegment] = useState<RecordingSegment | null>(
    null,
  );
  const [targetSegments] = useState<number>(TARGET_SEGMENTS);
  const [recorded, setRecorded] = useState<RecordedPayload | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<TranscriptSegment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const flashToast = useCallback((msg: string, ms = 2500) => {
    setToast(msg);
    if (toastTimerRef.current != null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, ms);
  }, []);

  const stopRecognition = useCallback(() => {
    try {
      if (recognitionRef.current) {
        // Avoid auto-restart firing on the deliberate stop.
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      }
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const [recognitionSupported] = useState<boolean>(
    () => getSpeechRecognitionCtor() !== null,
  );

  useEffect(() => {
    spokenLanguageRef.current = options?.spokenLanguage ?? "en";
    if (!isRecordingRef.current && recognitionRef.current) {
      stopRecognition();
    }
  }, [options?.spokenLanguage, stopRecognition]);

  const attachPreview = useCallback(async () => {
    if (!mediaRef.current || !videoRef.current) return;
    if (videoRef.current.srcObject !== mediaRef.current) {
      videoRef.current.srcObject = mediaRef.current;
    }
    try {
      videoRef.current.muted = true;
      await videoRef.current.play();
    } catch {
      // autoplay can fail until first user gesture
    }
  }, []);

  const attachVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      if (el && mediaRef.current) {
        void attachPreview();
      }
    },
    [attachPreview],
  );

  const requestCamera = useCallback(async () => {
    setError(null);
    if (mediaRef.current) {
      await attachPreview();
      setStatus("ready");
      return;
    }
    setStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640, max: 854 },
          height: { ideal: 480, max: 480 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: true,
      });
      mediaRef.current = stream;
      await attachPreview();
      setStatus("ready");
    } catch {
      setError(
        "We need access to your camera and microphone to record a lesson.",
      );
      setStatus("denied");
    }
  }, [attachPreview]);

  const stopStream = useCallback(() => {
    mediaRef.current?.getTracks().forEach((t) => t.stop());
    mediaRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
      stopRecognition();
      if (toastTimerRef.current != null) {
        window.clearTimeout(toastTimerRef.current);
      }
      // Best-effort: revoke any object URLs still held by segments.
      // (segments state is owned by hook; cleanup attempt is a no-op
      //  if it already happened during normal flow.)
    };
  }, [stopStream, stopRecognition]);

  // Forward-ref so onend can re-call the latest version without violating
  // react-hooks/immutability ("declared after use") ordering.
  const startRecognitionRef = useRef<(language: string) => void>(() => {});

  const startRecognition = useCallback(
    (language: string) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) return;
      try {
        const rec = new Ctor();
        rec.lang = getSpeechRecognitionLang(language);
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          let latestInterim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const text = result[0].transcript.trim();
            if (!text) continue;
            if (result.isFinal) {
              const endMs = performance.now() - recordStartRef.current;
              const words = Math.max(1, text.split(/\s+/).length);
              const estDur = Math.min(
                endMs - lastEndRef.current,
                words * 380 + 400,
              );
              const startMs = Math.max(lastEndRef.current, endMs - estDur);
              const seg: TranscriptSegment = {
                text,
                startMs: Math.round(startMs),
                endMs: Math.round(endMs),
              };
              segmentTranscriptRef.current.push(seg);
              setLiveTranscript([...segmentTranscriptRef.current]);
              lastEndRef.current = endMs;
              pendingInterimRef.current = "";
            } else {
              latestInterim = text;
            }
          }
          if (latestInterim) pendingInterimRef.current = latestInterim;
        };
        rec.onerror = (e) => {
          const kind = (e?.error ?? "unknown") as SrErrorKind;
          if (kind === "not-allowed" || kind === "audio-capture") {
            flashToast(
              kind === "not-allowed"
                ? "Mic permission missing — drills will come from your cues."
                : "Mic unavailable — drills will come from your cues.",
              4000,
            );
          } else if (kind === "network") {
            flashToast("Network blip on speech recognition — will keep trying.", 2200);
          }
        };
        rec.onend = () => {
          if (
            isRecordingRef.current &&
            recognitionRestartsRef.current < MAX_SR_RESTARTS
          ) {
            recognitionRestartsRef.current += 1;
            window.setTimeout(() => {
              if (isRecordingRef.current) {
                startRecognitionRef.current(recognitionLangRef.current);
              }
            }, 120);
            return;
          }
          recognitionRef.current = null;
        };
        rec.start();
        recognitionRef.current = rec;
        recognitionLangRef.current = language;
        if (process.env.NODE_ENV !== "production") {
          console.debug("[SR] started", rec.lang);
        }
      } catch {
        recognitionRef.current = null;
      }
    },
    [flashToast],
  );

  // Keep the ref pointing at the latest function (so onend pulls in fresh deps).
  useEffect(() => {
    startRecognitionRef.current = startRecognition;
  }, [startRecognition]);

  const flushPendingInterim = useCallback(() => {
    const text = pendingInterimRef.current.trim();
    if (!text) return;
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words < 2) return;
    const endMs = performance.now() - recordStartRef.current;
    const estDur = Math.min(endMs - lastEndRef.current, words * 380 + 400);
    const startMs = Math.max(lastEndRef.current, endMs - estDur);
    const seg: TranscriptSegment = {
      text,
      startMs: Math.round(startMs),
      endMs: Math.round(endMs),
    };
    segmentTranscriptRef.current.push(seg);
    setLiveTranscript([...segmentTranscriptRef.current]);
    lastEndRef.current = endMs;
    pendingInterimRef.current = "";
  }, []);

  const captureThumbnail = useCallback((): string | undefined => {
    try {
      const v = videoRef.current;
      if (!v || !v.videoWidth || !v.videoHeight) return undefined;
      const w = 180;
      const h = Math.round((v.videoHeight / v.videoWidth) * w);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return undefined;
      // Match the camera preview's mirror so thumbnails look like what the user saw.
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(v, 0, 0, w, h);
      return canvas.toDataURL("image/jpeg", 0.45);
    } catch {
      return undefined;
    }
  }, []);

  const endSegment = useCallback(() => {
    if (!isRecordingRef.current || endingSegmentRef.current) return;
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    endingSegmentRef.current = true;
    try {
      recorder.stop();
    } catch {
      endingSegmentRef.current = false;
    }
    // recognition is stopped from inside MediaRecorder.onstop so interim
    // results captured at the tail end have a chance to fire as final.
  }, []);

  // Tick current-segment and cumulative timers; auto-stop outside setState updaters.
  useEffect(() => {
    if (status !== "recording") return;
    const id = window.setInterval(() => {
      const nextSeg = secondsRef.current + 1;
      const nextTotal = totalSecondsRef.current + 1;
      secondsRef.current = nextSeg;
      totalSecondsRef.current = nextTotal;
      setSeconds(nextSeg);
      setTotalSeconds(nextTotal);
      if (
        nextSeg >= MAX_SEGMENT_SECONDS ||
        nextTotal >= MAX_TOTAL_SECONDS
      ) {
        endSegment();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [status, endSegment]);

  const startSegment = useCallback(
    (language: string) => {
      if (!mediaRef.current) return;
      if (pendingSegment) {
        flashToast("Confirm the last clip first (Keep or Redo)", 1800);
        return;
      }
      if (segments.length >= targetSegments) {
        flashToast(`Done · ${targetSegments} segments — tap Review.`, 2200);
        return;
      }
      if (totalSeconds >= MAX_TOTAL_SECONDS) {
        flashToast("You've hit the 45s cap — tap Review to send.", 2500);
        return;
      }

      chunksRef.current = [];
      segmentTranscriptRef.current = [];
      lastEndRef.current = 0;
      pendingInterimRef.current = "";
      recognitionRestartsRef.current = 0;
      setLiveTranscript([]);
      secondsRef.current = 0;
      setSeconds(0);
      endingSegmentRef.current = false;

      const mime = preferredVideoMime();
      mimeRef.current = mime;
      const recorder = new MediaRecorder(mediaRef.current, {
        mimeType: mime,
        videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
        audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
      });
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        void (async () => {
          flushPendingInterim();
          await new Promise((r) => window.setTimeout(r, SR_TAIL_MS));
          flushPendingInterim();
          stopRecognition();
          isRecordingRef.current = false;
          endingSegmentRef.current = false;

          const blob = new Blob(chunksRef.current, { type: mime });
          const segDurationMs = Math.max(
            1,
            Math.round(performance.now() - recordStartRef.current),
          );
          const globalOffset = cumulativeMsRef.current;
          const transcriptForSeg: TranscriptSegment[] =
            segmentTranscriptRef.current.map((s) => ({
              text: s.text,
              startMs: Math.round(s.startMs + globalOffset),
              endMs: Math.round(s.endMs + globalOffset),
            }));
          if (process.env.NODE_ENV !== "production") {
            console.debug(
              "[SR] segment ended —",
              transcriptForSeg.length,
              "phrase(s):",
              transcriptForSeg.map((t) => t.text),
            );
          }
          const thumbnail = captureThumbnail();
          const url = URL.createObjectURL(blob);
          const segment: RecordingSegment = {
            id: `seg_${Date.now().toString(36)}_${Math.random()
              .toString(36)
              .slice(2, 6)}`,
            blob,
            url,
            durationMs: segDurationMs,
            transcript: transcriptForSeg,
            thumbnailDataUrl: thumbnail,
          };
          setPendingSegment(segment);
          setStatus("ready");
        })();
      };
      recordStartRef.current = performance.now();
      isRecordingRef.current = true;
      setStatus("recording");
      startRecognition(language);
      recorder.start();
    },
    [
      segments.length,
      totalSeconds,
      pendingSegment,
      targetSegments,
      captureThumbnail,
      flashToast,
      flushPendingInterim,
      startRecognition,
      stopRecognition,
    ],
  );

  const confirmPendingSegment = useCallback(() => {
    // Commit pending → segments in a microtask so we never nest setState inside
    // setPendingSegment's updater (React Strict Mode double-invoke added 2 segments
    // → counter jumped 1 → 3). Dedupe by segment id if updater runs twice.
    setPendingSegment((p) => {
      if (!p) return null;
      const seg = p;
      queueMicrotask(() => {
        cumulativeMsRef.current += seg.durationMs;
        setSegments((prev) => {
          if (prev.some((s) => s.id === seg.id)) return prev;
          return [...prev, seg];
        });
        const heard = seg.transcript.length;
        flashToast(
          heard > 0
            ? `Saved · heard ${heard} phrase${heard === 1 ? "" : "s"}`
            : "Saved",
          1300,
        );
      });
      return null;
    });
  }, [flashToast]);

  const discardPendingSegment = useCallback(() => {
    setPendingSegment((p) => {
      if (!p) return null;
      try {
        URL.revokeObjectURL(p.url);
      } catch {
        // ignore
      }
      // Rewind the running total — the tick clock incremented during the
      // recording, but the clip is being thrown away.
      const secs = Math.round(p.durationMs / 1000);
      totalSecondsRef.current = Math.max(0, totalSecondsRef.current - secs);
      setTotalSeconds((t) => Math.max(0, t - secs));
      secondsRef.current = 0;
      setSeconds(0);
      return null;
    });
  }, []);

  const removeSegment = useCallback((id: string) => {
    setSegments((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) {
        try {
          URL.revokeObjectURL(target.url);
        } catch {
          // ignore
        }
        cumulativeMsRef.current = Math.max(
          0,
          cumulativeMsRef.current - target.durationMs,
        );
        const rewind = Math.round(target.durationMs / 1000);
        totalSecondsRef.current = Math.max(0, totalSecondsRef.current - rewind);
        setTotalSeconds((t) => Math.max(0, t - rewind));
      }
      return prev.filter((s) => s.id !== id);
    });
  }, []);

  const resetSegments = useCallback(async () => {
    setSegments((prev) => {
      for (const s of prev) {
        try {
          URL.revokeObjectURL(s.url);
        } catch {
          // ignore
        }
      }
      return [];
    });
    setPendingSegment((p) => {
      if (p) {
        try {
          URL.revokeObjectURL(p.url);
        } catch {
          // ignore
        }
      }
      return null;
    });
    cumulativeMsRef.current = 0;
    totalSecondsRef.current = 0;
    secondsRef.current = 0;
    setTotalSeconds(0);
    setSeconds(0);
    setLiveTranscript([]);
    setRecorded(null);
    if (!mediaRef.current) {
      await requestCamera();
    } else {
      await attachPreview();
      setStatus("ready");
    }
  }, [attachPreview, requestCamera]);

  const finalize = useCallback(async () => {
    if (segments.length === 0) return null;
    const mime = mimeRef.current;
    const segs = await Promise.all(
      segments.map(async (s) => {
        const base64 = await blobToBase64(s.blob);
        return {
          id: s.id,
          videoBase64: base64,
          durationMs: s.durationMs,
          thumbnailBase64: s.thumbnailDataUrl,
          transcript: s.transcript,
          videoMime: s.blob.type || mime,
        };
      }),
    );
    const transcript: TranscriptSegment[] = segs.flatMap((s) => s.transcript);
    const durationMs = segs.reduce((acc, s) => acc + s.durationMs, 0);
    const payload: RecordedPayload = {
      segments: segs,
      transcript,
      durationMs,
      dataUrl: segs[0]?.videoBase64 ?? "",
      recognitionSupported,
    };
    setRecorded(payload);
    return payload;
  }, [segments, recognitionSupported]);

  const clearRecorded = useCallback(() => setRecorded(null), []);

  return {
    attachVideo,
    status,
    seconds,
    totalSeconds,
    segments,
    pendingSegment,
    recorded,
    recognitionSupported,
    liveTranscript,
    error,
    toast,
    maxSegments: MAX_SEGMENTS,
    targetSegments,
    maxSegmentSeconds: MAX_SEGMENT_SECONDS,
    maxTotalSeconds: MAX_TOTAL_SECONDS,
    requestCamera,
    startSegment,
    endSegment,
    confirmPendingSegment,
    discardPendingSegment,
    removeSegment,
    resetSegments,
    finalize,
    clearRecorded,
  };
}

async function blobToBase64(blob: Blob): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export const MAX_RECORDING_SECONDS = MAX_TOTAL_SECONDS;
export const MAX_RECORDING_SEGMENTS = MAX_SEGMENTS;
