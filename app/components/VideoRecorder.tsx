"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TranscriptSegment } from "@/lib/types";

type Phase = "idle" | "preview" | "recorded";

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

export interface RecordedPayload {
  dataUrl: string;
  transcript: TranscriptSegment[];
  durationMs: number;
  recognitionSupported: boolean;
}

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

export default function VideoRecorder({
  onRecorded,
  language,
}: {
  onRecorded: (payload: RecordedPayload) => void;
  /** Two-letter language code of the spoken content (e.g. "es"). */
  language: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const segmentsRef = useRef<TranscriptSegment[]>([]);
  const lastEndRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState<TranscriptSegment[]>([]);
  const [interimText, setInterimText] = useState("");
  const [srSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);

  const stopStream = useCallback(() => {
    mediaRef.current?.getTracks().forEach((t) => t.stop());
    mediaRef.current = null;
  }, []);

  const stopRecognition = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: true,
      });
      mediaRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPhase("preview");
    } catch {
      setError("Camera/mic access is needed to record your lesson.");
    }
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
      stopRecognition();
    };
  }, [stopStream, stopRecognition]);

  const stopRecording = useCallback(() => {
    recorderRef.current?.stop();
    stopRecognition();
    setRecording(false);
  }, [stopRecognition]);

  useEffect(() => {
    if (!recording) return;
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
  }, [recording, stopRecording]);

  const startRecognition = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = SR_LOCALES[language] ?? `${language}-${language.toUpperCase()}`;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let interim = "";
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
          } else {
            interim += (interim ? " " : "") + text;
          }
        }
        setInterimText(interim);
      };
      rec.onerror = () => {
        // Network/no-speech errors are common — silently continue. We still
        // have the recording itself even if SR drops out.
      };
      rec.onend = () => {
        recognitionRef.current = null;
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      // Some browsers throw if SR isn't permitted — fall back silently.
      recognitionRef.current = null;
    }
  };

  const startRecording = () => {
    if (!mediaRef.current) return;
    chunksRef.current = [];
    segmentsRef.current = [];
    lastEndRef.current = 0;
    setLiveTranscript([]);
    setInterimText("");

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
      setRecordedUrl(url);
      setPhase("recorded");
      stopStream();
      const durationMs = Math.round(performance.now() - recordStartRef.current);
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        onRecorded({
          dataUrl,
          transcript: [...segmentsRef.current],
          durationMs,
          recognitionSupported: srSupported,
        });
      };
      reader.readAsDataURL(blob);
    };
    recordStartRef.current = performance.now();
    recorder.start();
    setRecording(true);
    setSeconds(0);
    startRecognition();
  };

  const reset = async () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl(null);
    setPhase("idle");
    setRecording(false);
    setSeconds(0);
    setLiveTranscript([]);
    setInterimText("");
    segmentsRef.current = [];
    lastEndRef.current = 0;
    stopRecognition();
    await startCamera();
  };

  const remaining = Math.max(0, MAX_SECONDS - seconds);
  const overLimit = remaining <= 10;

  return (
    <div className="video-recorder">
      {error && <p className="form-error">{error}</p>}

      <div className="video-frame">
        <video
          ref={videoRef}
          className="video-preview"
          playsInline
          muted
          src={recordedUrl ?? undefined}
          controls={phase === "recorded"}
        />
        {recording && (
          <span className={`rec-badge ${overLimit ? "warn" : ""}`}>
            REC {String(Math.floor(seconds / 60)).padStart(2, "0")}:
            {String(seconds % 60).padStart(2, "0")} · {remaining}s left
          </span>
        )}
      </div>

      {(recording || liveTranscript.length > 0) && (
        <div className="live-transcript">
          <div className="section-label">
            {srSupported
              ? "Live transcript"
              : "Live transcript unavailable — script-derived drills will be used"}
          </div>
          {liveTranscript.map((seg, i) => (
            <div key={i} className="transcript-line final">
              {seg.text}
            </div>
          ))}
          {interimText && (
            <div className="transcript-line interim">{interimText}…</div>
          )}
          {recording && liveTranscript.length === 0 && !interimText && (
            <div className="transcript-hint">
              Start saying your phrases — they&apos;ll appear here.
            </div>
          )}
        </div>
      )}

      <div className="video-actions">
        {phase === "idle" && (
          <button
            type="button"
            className="onboarding-btn"
            onClick={startCamera}
          >
            Enable camera
          </button>
        )}
        {phase === "preview" && !recording && (
          <button
            type="button"
            className="onboarding-btn"
            onClick={startRecording}
          >
            Start recording
          </button>
        )}
        {recording && (
          <button
            type="button"
            className="onboarding-btn danger"
            onClick={stopRecording}
          >
            Stop
          </button>
        )}
        {phase === "recorded" && (
          <button type="button" className="btn-secondary" onClick={reset}>
            Re-record
          </button>
        )}
      </div>
    </div>
  );
}
