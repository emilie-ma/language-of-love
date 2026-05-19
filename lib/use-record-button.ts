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
  /** Whether this gesture began with isRecording=true (drives tap-toggle). */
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

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current != null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  // Reset visual mode when the parent flips out of recording (e.g. 45s cap).
  // This sync-with-external-state is the intended use of useEffect even though
  // the rule prefers derived state — `mode` is independent of isRecording.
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
      // If we're already in locked hands-free mode, taps on the chip do nothing
      // — the dedicated locked-stop UI handles ending recording.
      if (mode === "locked") return;

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Some browsers throw if the pointer is already captured — fine.
      }

      gestureRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startedAt: performance.now(),
        hold: false,
        lockedThisGesture: false,
        consumed: false,
        startedRecording: isRecording,
      };
      setDragOffset({ x: 0, y: 0 });
      setMode("pending");

      // After holdMs, become a "held" gesture and start recording.
      clearHoldTimer();
      holdTimerRef.current = window.setTimeout(() => {
        const g = gestureRef.current;
        if (!g) return;
        // Don't auto-start if we were already recording (tap-to-stop intent).
        if (g.startedRecording) {
          // Stay in pending; release will toggle (stop).
          return;
        }
        g.hold = true;
        setMode("held");
        if (canStart) onStart();
      }, holdMs);
    },
    [mode, isRecording, canStart, onStart, clearHoldTimer, holdMs],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== e.pointerId) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      setDragOffset({ x: dx, y: dy });

      // Once held and dragged past threshold, lock into hands-free mode.
      if (g.hold && !g.lockedThisGesture) {
        const dist = Math.hypot(dx, dy);
        if (dist >= lockThresholdPx) {
          g.lockedThisGesture = true;
          setMode("locked");
        }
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
      const moved = Math.hypot(
        e.clientX - g.startX,
        e.clientY - g.startY,
      );

      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      // Reset visual offset
      setDragOffset({ x: 0, y: 0 });

      // Locked mode: pointerup does NOT stop recording — user has to tap the
      // floating stop indicator. Just clear the local mode state animation.
      if (g.lockedThisGesture) {
        gestureRef.current = null;
        // mode stays "locked" until stopLocked() called
        return;
      }

      // Held mode (released while still holding): stop recording.
      if (g.hold) {
        if (isRecording) onStop();
        gestureRef.current = null;
        setMode("idle");
        return;
      }

      // Otherwise this was a quick tap (or aborted hold). Treat as toggle —
      // unless the user dragged off the chip without holding long enough,
      // which we ignore as a cancel.
      const isQuickTap = elapsed < holdMs && moved < lockThresholdPx;
      if (isQuickTap && !g.consumed) {
        if (g.startedRecording) {
          // Tap to stop.
          if (isRecording) onStop();
        } else if (canStart) {
          // Tap to start.
          onStart();
        }
      }
      gestureRef.current = null;
      setMode("idle");
    },
    [clearHoldTimer, isRecording, onStart, onStop, canStart, holdMs, lockThresholdPx],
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
      // Cancel during a held but not locked gesture stops recording (safer).
      if (g.hold && !g.lockedThisGesture && isRecording) onStop();
      gestureRef.current = null;
      if (!g.lockedThisGesture) setMode("idle");
    },
    [clearHoldTimer, isRecording, onStop],
  );

  /** Swallow synthetic click so tap-toggle isn't double-fired by pointerup + click. */
  const onClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  }, []);

  const stopLocked = useCallback(() => {
    if (isRecording) onStop();
    setMode("idle");
    setDragOffset({ x: 0, y: 0 });
  }, [isRecording, onStop]);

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
