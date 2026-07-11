/**
 * @vitest-environment jsdom
 */
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRecordButton } from "./use-record-button";

type HookResult = ReturnType<typeof useRecordButton>;

function mountRecordButton(initial: {
  isRecording?: boolean;
  canStart?: boolean;
} = {}) {
  const onStart = vi.fn();
  const onStop = vi.fn();
  const bag: { current: HookResult | null } = { current: null };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);

  function Probe(props: { isRecording: boolean; canStart: boolean }) {
    bag.current = useRecordButton({
      isRecording: props.isRecording,
      canStart: props.canStart,
      onStart,
      onStop,
    });
    return createElement("button", {
      type: "button",
      ...bag.current.buttonHandlers,
    });
  }

  function ProbeStateful() {
    const [isRecording, setIsRecording] = useState(initial.isRecording ?? false);
    const canStart = initial.canStart ?? !isRecording;
    onStart.mockImplementation(() => setIsRecording(true));
    onStop.mockImplementation(() => setIsRecording(false));
    return createElement(Probe, { isRecording, canStart });
  }

  act(() => {
    root.render(createElement(ProbeStateful));
  });

  const button = container.querySelector("button")!;

  return {
    get hook() {
      if (!bag.current) throw new Error("hook not mounted");
      return bag.current;
    },
    button,
    onStart,
    onStop,
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
    firePointer(type: "down" | "up" | "move", init: Partial<PointerEventInit> = {}) {
      const base: PointerEventInit = {
        pointerId: 1,
        clientX: 100,
        clientY: 100,
        bubbles: true,
        ...init,
      };
      act(() => {
        if (type === "down") {
          button.dispatchEvent(new PointerEvent("pointerdown", base));
        } else if (type === "up") {
          button.dispatchEvent(new PointerEvent("pointerup", base));
        } else {
          button.dispatchEvent(new PointerEvent("pointermove", base));
        }
      });
    },
  };
}

describe("useRecordButton", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("quick tap starts recording when idle", () => {
    const harness = mountRecordButton({ canStart: true });
    harness.firePointer("down");
    harness.firePointer("up");
    expect(harness.onStart).toHaveBeenCalledTimes(1);
    expect(harness.onStop).not.toHaveBeenCalled();
    harness.unmount();
  });

  it("quick tap stops recording when already recording", () => {
    const harness = mountRecordButton({ isRecording: true, canStart: false });
    harness.firePointer("down");
    harness.firePointer("up");
    expect(harness.onStop).toHaveBeenCalledTimes(1);
    expect(harness.onStart).not.toHaveBeenCalled();
    harness.unmount();
  });

  it("long press while recording stops on release (not only quick taps)", () => {
    const harness = mountRecordButton({ isRecording: true, canStart: false });
    harness.firePointer("down");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    harness.firePointer("up");
    expect(harness.onStop).toHaveBeenCalledTimes(1);
    expect(harness.onStart).not.toHaveBeenCalled();
    harness.unmount();
  });

  it("hold starts recording and release stops", () => {
    const harness = mountRecordButton({ canStart: true });
    harness.firePointer("down");
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(harness.onStart).toHaveBeenCalledTimes(1);
    harness.firePointer("up");
    expect(harness.onStop).toHaveBeenCalledTimes(1);
    harness.unmount();
  });

  it("stopLocked ends recording in locked hands-free mode", () => {
    const harness = mountRecordButton({ isRecording: true, canStart: false });
    harness.firePointer("down");
    act(() => {
      vi.advanceTimersByTime(260);
    });
    harness.firePointer("move", { clientX: 40 });
    harness.firePointer("up");
    act(() => {
      harness.hook.stopLocked();
    });
    expect(harness.onStop).toHaveBeenCalledTimes(1);
    harness.unmount();
  });
});
