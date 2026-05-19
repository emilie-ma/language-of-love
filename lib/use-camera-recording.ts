"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TranscriptSegment } from "./types";

export type CameraStatus =
  | "idle"
  | "requesting"
  | "ready"
  | "recording"
  | "review"
  | "denied";

export interface RecordedPayload {
  dataUrl: string;
  transcript: TranscriptSegment[];
  durationMs: number;
  recognitionSupported: boolean;
}

const MAX_SECONDS = 45;

const SR_LOCALES: Record<string, string> = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  ja: "ja-JP",
  ko: "ko-KR",
  pt: "pt-BR",
  zh: "zh-CN",
  de: "de-DE",
  it: "it-IT",
  ar: "ar-SA",
  hi: "hi-IN",
  ru: "ru-RU",
};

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

export interface UseCameraRecording {
  /** Callback ref — pass to a <video> element to attach the live preview. */
  attachVideo: (el: HTMLVideoElement | null) => void;
  status: CameraStatus;
  seconds: number;
  /** Last completed recording, if any. */
  recorded: RecordedPayload | null;
  /** Recording URL for inline review playback. */
  reviewUrl: string | null;
  recognitionSupported: boolean;
  liveTranscript: TranscriptSegment[];
  error: string | null;
  /** Ask for camera+mic permission. Safe to call multiple times. */
  requestCamera(): Promise<void>;
  startRecording(language: string): void;
  stopRecording(): void;
  /** Drop the recorded clip and return to the live preview. */
  retake(): Promise<void>;
}

export function useCameraRecording(): UseCameraRecording {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const segmentsRef = useRef<TranscriptSegment[]>([]);
  const lastEndRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const reviewUrlRef = useRef<string | null>(null);

  const [status, setStatus] = useState<CameraStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [recorded, setRecorded] = useState<RecordedPayload | null>(null);
  const [reviewUrl, setReviewUrl] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<TranscriptSegment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [recognitionSupported] = useState<boolean>(
    () => getSpeechRecognitionCtor() !== null,
  );

  const stopRecognition = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const attachPreview = useCallback(async () => {
    if (!mediaRef.current || !videoRef.current) return;
    if (videoRef.current.srcObject !== mediaRef.current) {
      videoRef.current.srcObject = mediaRef.current;
    }
    try {
      videoRef.current.muted = true;
      await videoRef.current.play();
    } catch {
      // autoplay can fail until first user gesture — ok, the start tap will retry
    }
  }, []);

  /** Callback ref consumers attach to <video>. */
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
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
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
      if (reviewUrlRef.current) URL.revokeObjectURL(reviewUrlRef.current);
    };
  }, [stopStream, stopRecognition]);

  const startRecognition = useCallback((language: string) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = SR_LOCALES[language] ?? `${language}-${language.toUpperCase()}`;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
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
            segmentsRef.current.push(seg);
            setLiveTranscript([...segmentsRef.current]);
            lastEndRef.current = endMs;
          }
        }
      };
      rec.onerror = () => {
        // Network/no-speech errors are common — silently continue. The
        // recording itself is unaffected.
      };
      rec.onend = () => {
        recognitionRef.current = null;
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      recognitionRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    try {
      recorderRef.current?.stop();
    } catch {
      // ignore
    }
    stopRecognition();
  }, [stopRecognition]);

  // Tick / 45s cap
  useEffect(() => {
    if (status !== "recording") return;
    const id = window.setInterval(() => {
      setSeconds((s) => {
        const next = s + 1;
        if (next >= MAX_SECONDS) {
          stopRecording();
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [status, stopRecording]);

  const startRecording = useCallback(
    (language: string) => {
      if (!mediaRef.current) return;
      chunksRef.current = [];
      segmentsRef.current = [];
      lastEndRef.current = 0;
      setLiveTranscript([]);
      setSeconds(0);

      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "video/mp4";
      const recorder = new MediaRecorder(mediaRef.current, { mimeType: mime });
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        if (reviewUrlRef.current) URL.revokeObjectURL(reviewUrlRef.current);
        reviewUrlRef.current = url;
        setReviewUrl(url);
        const durationMs = Math.round(
          performance.now() - recordStartRef.current,
        );
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          const payload: RecordedPayload = {
            dataUrl,
            transcript: [...segmentsRef.current],
            durationMs,
            recognitionSupported,
          };
          setRecorded(payload);
        };
        reader.readAsDataURL(blob);
        setStatus("review");
      };
      recordStartRef.current = performance.now();
      recorder.start();
      setStatus("recording");
      startRecognition(language);
    },
    [recognitionSupported, startRecognition],
  );

  const retake = useCallback(async () => {
    if (reviewUrlRef.current) {
      URL.revokeObjectURL(reviewUrlRef.current);
      reviewUrlRef.current = null;
    }
    setReviewUrl(null);
    setRecorded(null);
    setSeconds(0);
    setLiveTranscript([]);
    segmentsRef.current = [];
    lastEndRef.current = 0;
    stopRecognition();
    if (!mediaRef.current) {
      await requestCamera();
    } else {
      await attachPreview();
      setStatus("ready");
    }
  }, [attachPreview, requestCamera, stopRecognition]);

  return {
    attachVideo,
    status,
    seconds,
    recorded,
    reviewUrl,
    recognitionSupported,
    liveTranscript,
    error,
    requestCamera,
    startRecording,
    stopRecording,
    retake,
  };
}

export const MAX_RECORDING_SECONDS = MAX_SECONDS;
