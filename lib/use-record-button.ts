"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Snapchat-style record button interaction.
 *
 * Three flows from a single pointer gesture:
 *  • Tap (release < 250ms with no drag): toggles recording on/off.
 *  • Press-and-hold (>= 250ms): starts recording on the hold threshold,
 *    keeps recording while held; release stops.
 *  • Drag while held (past `lockThresholdPx`): locks into hands-free mode;
 *    recording continues after release. Tapping the locked stop indicator
 *    ends recording (see `stopLocked` returned).
 *
 * Pointer events use `setPointerCapture` so tracking persists even when
 * the pointer leaves the button.
 */

export type RecordButtonMode = "idle" | "pending" | "held" | "locked";

export interface UseRecordButtonOptions {
  /** True when MediaRecorder is currently capturing. */
  isRecording: boolean;
  /** True when we can start recording (camera ready, etc). */
  canStart: boolean;
  /** Called when we want to begin a new recording. */
  onStart: () => void;
  /** Called when we want to stop the current recording. */
  onStop: () => void;
  /** ms threshold before a press becomes a "hold". Default 250. */
  holdMs?: number;
  /** Pixel drag threshold to lock into hands-free. Default 40. */
  lockThresholdPx?: number;
}

export interface UseRecordButton {
  mode: RecordButtonMode;
  /** Spread these onto the record <button>. */
  buttonHandlers: {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => void;
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => void;
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  };
  /** Call from the floating stop indicator while locked. */
  stopLocked: () => void;
  /** Pixel offset of the current drag, so the UI can animate the chip. */
  dragOffset: { x: number; y: number };
}

interface GestureState {
  pointerId: number;
  startX: number;
  startY: number;
  startedAt: number;
  /** Set when the holdMs timer has fired. */
  hold: boolean;
  /** True once we've passed the lock threshold. */
  lockedThisGesture: boolean;
  /** True if a tap-toggle was already handled (so pointerup doesn't double-fire). */
  consumed: boolean;
  /** Whether this gesture began with isRecording=true (drives tap-to-stop). */
  startedRecording: boolean;
}

export function useRecordButton(opts: UseRecordButtonOptions): UseRecordButton {
  const {
    isRecording,
    canStart,
    onStart,
    onStop,
    holdMs = 250,
    lockThresholdPx = 40,
  } = opts;

  const [mode, setMode] = useState<RecordButtonMode>("idle");
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const gestureRef = useRef<GestureState | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const isRecordingRef = useRef(isRecording);
  const canStartRef = useRef(canStart);
  const onStartRef = useRef(onStart);
  const onStopRef = useRef(onStop);
  const modeRef = useRef(mode);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);
  useEffect(() => {
    canStartRef.current = canStart;
  }, [canStart]);
  useEffect(() => {
    onStartRef.current = onStart;
  }, [onStart]);
  useEffect(() => {
    onStopRef.current = onStop;
  }, [onStop]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current != null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  // Reset visual mode when the parent flips out of recording (e.g. segment cap).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!isRecording) {
      setMode("idle");
      setDragOffset({ x: 0, y: 0 });
    }
  }, [isRecording]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => () => clearHoldTimer(), [clearHoldTimer]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (modeRef.current === "locked") return;

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Some browsers throw if the pointer is already captured — fine.
      }

      const alreadyRecording = isRecordingRef.current;
      gestureRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startedAt: performance.now(),
        hold: false,
        lockedThisGesture: false,
        consumed: false,
        startedRecording: alreadyRecording,
      };
      setDragOffset({ x: 0, y: 0 });
      setMode("pending");

      // While recording, any press is a stop intent — skip the hold-to-start timer.
      if (alreadyRecording) return;

      clearHoldTimer();
      holdTimerRef.current = window.setTimeout(() => {
        const g = gestureRef.current;
        if (!g || g.startedRecording) return;
        g.hold = true;
        setMode("held");
        if (canStartRef.current) onStartRef.current();
      }, holdMs);
    },
    [clearHoldTimer, holdMs],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId) return;
      const dx = e.clientX - g.startX;
      setDragOffset({ x: Math.min(0, dx), y: 0 });

      if (g.hold && !g.lockedThisGesture && dx <= -lockThresholdPx) {
        g.lockedThisGesture = true;
        setMode("locked");
        setDragOffset({ x: 0, y: 0 });
      }
    },
    [lockThresholdPx],
  );

  const endGesture = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId) return;
      clearHoldTimer();
      const elapsed = performance.now() - g.startedAt;
      const moved = Math.abs(e.clientX - g.startX);

      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      setDragOffset({ x: 0, y: 0 });

      if (g.lockedThisGesture) {
        gestureRef.current = null;
        return;
      }

      // Held mode (press-and-hold to record): release stops.
      if (g.hold) {
        if (isRecordingRef.current) onStopRef.current();
        gestureRef.current = null;
        setMode("idle");
        return;
      }

      // Already recording — any release stops (tap or long press).
      if (g.startedRecording && isRecordingRef.current) {
        onStopRef.current();
        gestureRef.current = null;
        setMode("idle");
        return;
      }

      const isQuickTap = elapsed < holdMs && moved < lockThresholdPx;
      if (isQuickTap && !g.consumed) {
        if (canStartRef.current) onStartRef.current();
      }
      gestureRef.current = null;
      setMode("idle");
    },
    [clearHoldTimer, holdMs, lockThresholdPx],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => endGesture(e),
    [endGesture],
  );

  const onPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId) return;
      clearHoldTimer();
      setDragOffset({ x: 0, y: 0 });
      if (g.hold && !g.lockedThisGesture && isRecordingRef.current) {
        onStopRef.current();
      } else if (
        g.startedRecording &&
        !g.lockedThisGesture &&
        isRecordingRef.current
      ) {
        onStopRef.current();
      }
      gestureRef.current = null;
      if (!g.lockedThisGesture) setMode("idle");
    },
    [clearHoldTimer],
  );

  /** Swallow synthetic click; stop is handled on pointerup. */
  const onClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  }, []);

  const stopLocked = useCallback(() => {
    if (isRecordingRef.current) onStopRef.current();
    setMode("idle");
    setDragOffset({ x: 0, y: 0 });
  }, []);

  return {
    mode,
    buttonHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClick,
    },
    stopLocked,
    dragOffset,
  };
}
