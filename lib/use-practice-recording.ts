"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSpeechRecognitionLang } from "@/lib/languages";

function preferredVideoMime(): string {
  if (typeof MediaRecorder === "undefined") return "video/mp4";
  for (const mime of [
    "video/mp4;codecs=h264,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm",
  ]) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/mp4";
}

export interface PronunciationScore {
  overall: number;
  words: number;
  pronunciation: number;
  clarity: number;
  transcript: string;
  feedback: string;
}

interface SpeechRecognitionAlternative {
  transcript: string;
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
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface UsePracticeRecordingOptions {
  expectedPhrase?: string;
  language?: string;
}

export interface UsePracticeRecording {
  status: "idle" | "requesting" | "ready" | "recording" | "review";
  seconds: number;
  previewUrl: string | null;
  error: string | null;
  score: PronunciationScore | null;
  scoring: boolean;
  scoreError: string | null;
  attachVideo: (el: HTMLVideoElement | null) => void;
  start: () => Promise<void>;
  stop: () => void;
  discard: () => void;
  keep: () => Blob | null;
}

const MAX_SECONDS = 12;

export function usePracticeRecording(
  opts: UsePracticeRecordingOptions = {},
): UsePracticeRecording {
  const { expectedPhrase = "", language = "en" } = opts;

  const [status, setStatus] = useState<UsePracticeRecording["status"]>("idle");
  const [seconds, setSeconds] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState<PronunciationScore | null>(null);
  const [scoring, setScoring] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const blobRef = useRef<Blob | null>(null);
  const timerRef = useRef<number | null>(null);
  const mimeRef = useRef(preferredVideoMime());
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.onresult = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
  }, []);

  const startRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    transcriptRef.current = "";
    try {
      const rec = new Ctor();
      rec.lang = getSpeechRecognitionLang(language);
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let latest = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i]?.[0]?.transcript?.trim();
          if (!text) continue;
          if (event.results[i]?.isFinal) {
            transcriptRef.current = `${transcriptRef.current} ${text}`.trim();
          } else {
            latest = text;
          }
        }
        if (latest && !transcriptRef.current) {
          transcriptRef.current = latest;
        }
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      recognitionRef.current = null;
    }
  }, [language]);

  const fetchScore = useCallback(
    async (transcript: string) => {
      if (!expectedPhrase.trim()) return;
      setScoring(true);
      setScoreError(null);
      setScore(null);
      try {
        const res = await fetch("/api/pronunciation-score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedPhrase,
            transcript,
            language,
          }),
        });
        if (!res.ok) throw new Error("Could not score pronunciation");
        const data = (await res.json()) as PronunciationScore;
        setScore(data);
      } catch (e) {
        setScoreError(
          e instanceof Error ? e.message : "Could not score pronunciation",
        );
      } finally {
        setScoring(false);
      }
    },
    [expectedPhrase, language],
  );

  const attachVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current) {
      el.srcObject = streamRef.current;
      void el.play().catch(() => undefined);
    }
  }, []);

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimer();
      stopRecognition();
      cleanupStream();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [cleanupStream, clearTimer, previewUrl, stopRecognition]);

  const start = useCallback(async () => {
    setError(null);
    setScore(null);
    setScoreError(null);
    setStatus("requesting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera not available in this browser.");
      }
      cleanupStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      chunksRef.current = [];
      blobRef.current = null;
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }

      const mime = preferredVideoMime();
      mimeRef.current = mime;
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stopRecognition();
        const blob = new Blob(chunksRef.current, {
          type: mimeRef.current || "video/mp4",
        });
        blobRef.current = blob;
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        cleanupStream();
        setStatus("review");
        clearTimer();
        setSeconds(0);
        void fetchScore(transcriptRef.current);
      };
      recorder.start();
      startRecognition();
      setStatus("recording");
      setSeconds(0);
      clearTimer();
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) {
            recorderRef.current?.stop();
          }
          return s + 1;
        });
      }, 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start camera");
      setStatus("idle");
      cleanupStream();
      stopRecognition();
    }
  }, [
    cleanupStream,
    clearTimer,
    fetchScore,
    previewUrl,
    startRecognition,
    stopRecognition,
  ]);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
  }, []);

  const discard = useCallback(() => {
    clearTimer();
    stopRecognition();
    blobRef.current = null;
    chunksRef.current = [];
    transcriptRef.current = "";
    setScore(null);
    setScoreError(null);
    setScoring(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setStatus("ready");
    setSeconds(0);
  }, [clearTimer, previewUrl, stopRecognition]);

  const keep = useCallback(() => {
    const blob = blobRef.current;
    discard();
    setStatus("ready");
    return blob;
  }, [discard]);

  useEffect(() => {
    setStatus("ready");
  }, []);

  return {
    status,
    seconds,
    previewUrl,
    error,
    score,
    scoring,
    scoreError,
    attachVideo,
    start,
    stop,
    discard,
    keep,
  };
}
