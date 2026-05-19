"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "idle" | "preview" | "recorded";

export default function VideoRecorder({
  onRecorded,
}: {
  onRecorded: (dataUrl: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [phase, setPhase] = useState<Phase>("idle");
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);

  const stopStream = useCallback(() => {
    mediaRef.current?.getTracks().forEach((t) => t.stop());
    mediaRef.current = null;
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
    return () => stopStream();
  }, [stopStream]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const startRecording = () => {
    if (!mediaRef.current) return;
    chunksRef.current = [];
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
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
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        onRecorded(dataUrl);
      };
      reader.readAsDataURL(blob);
    };
    recorder.start();
    setRecording(true);
    setSeconds(0);
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const reset = async () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl(null);
    setPhase("idle");
    setRecording(false);
    setSeconds(0);
    await startCamera();
  };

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
          <span className="rec-badge">
            REC {String(Math.floor(seconds / 60)).padStart(2, "0")}:
            {String(seconds % 60).padStart(2, "0")}
          </span>
        )}
      </div>

      <div className="video-actions">
        {phase === "idle" && (
          <button type="button" className="onboarding-btn" onClick={startCamera}>
            Enable camera
          </button>
        )}
        {phase === "preview" && !recording && (
          <button type="button" className="onboarding-btn" onClick={startRecording}>
            Start recording
          </button>
        )}
        {recording && (
          <button type="button" className="onboarding-btn danger" onClick={stopRecording}>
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
