import SwiftUI

enum RecordButtonMode: Equatable {
    case idle
    case pending
    case held
    case locked
}

/// Snapchat-style record button: tap to toggle, hold to record, drag left to lock.
@MainActor
final class RecordButtonController: ObservableObject {
    @Published var mode: RecordButtonMode = .idle
    @Published var dragOffset: CGSize = .zero

    var holdMs: TimeInterval = 0.25
    var lockThresholdPx: CGFloat = 40

    var onStart: (() -> Void)?
    var onStop: (() -> Void)?

    private var gestureStartTime: Date?
    private var holdTimer: Timer?
    private var holdActivated = false
    private var lockedThisGesture = false
    private var startedRecordingAtGestureStart = false

    func syncRecordingState(_ recording: Bool) {
        if !recording {
            mode = .idle
            dragOffset = .zero
            cancelHoldTimer()
            gestureStartTime = nil
            holdActivated = false
            lockedThisGesture = false
        }
    }

    func stopLocked() {
        onStop?()
        mode = .idle
        dragOffset = .zero
        cancelHoldTimer()
        gestureStartTime = nil
        holdActivated = false
        lockedThisGesture = false
    }

    func handleDragChanged(_ value: DragGesture.Value, isRecording: Bool) {
        if gestureStartTime == nil {
            beginGesture(startedRecording: isRecording)
        }

        let dx = value.translation.width
        dragOffset = CGSize(width: dx, height: 0)

        if holdActivated, !lockedThisGesture, dx <= -lockThresholdPx {
            lockedThisGesture = true
            mode = .locked
            dragOffset = .zero
            UIImpactFeedbackGenerator(style: .rigid).impactOccurred()
        }
    }

    func handleDragEnded(_ value: DragGesture.Value, isRecording: Bool, canStart: Bool) {
        defer { cancelHoldTimer() }

        guard let startTime = gestureStartTime else { return }

        let elapsed = Date().timeIntervalSince(startTime)
        let moved = hypot(value.translation.width, value.translation.height)
        dragOffset = .zero

        if lockedThisGesture {
            gestureStartTime = nil
            return
        }

        if holdActivated {
            if isRecording { onStop?() }
            resetGesture()
            return
        }

        let isQuickTap = elapsed < holdMs && moved < lockThresholdPx
        if isQuickTap {
            if startedRecordingAtGestureStart {
                if isRecording { onStop?() }
            } else if canStart {
                onStart?()
            }
        }
        resetGesture()
    }

    private func beginGesture(startedRecording: Bool) {
        guard mode != .locked else { return }

        gestureStartTime = Date()
        startedRecordingAtGestureStart = startedRecording
        holdActivated = false
        lockedThisGesture = false
        dragOffset = .zero
        mode = .pending

        cancelHoldTimer()
        holdTimer = Timer.scheduledTimer(withTimeInterval: holdMs, repeats: false) { [weak self] _ in
            Task { @MainActor in self?.activateHold() }
        }
        if let holdTimer {
            RunLoop.main.add(holdTimer, forMode: .common)
        }
    }

    private func activateHold() {
        guard gestureStartTime != nil, mode != .locked else { return }
        if startedRecordingAtGestureStart { return }
        holdActivated = true
        mode = .held
        onStart?()
    }

    private func cancelHoldTimer() {
        holdTimer?.invalidate()
        holdTimer = nil
    }

    private func resetGesture() {
        gestureStartTime = nil
        holdActivated = false
        lockedThisGesture = false
        dragOffset = .zero
        if mode != .locked { mode = .idle }
    }
}

struct SnapchatRecordButton: View {
    @ObservedObject var controller: RecordButtonController
    let isRecording: Bool
    let canStart: Bool
    let onStart: () -> Void
    let onStop: () -> Void

    private let buttonSize: CGFloat = 72
    private let lockDragThreshold: CGFloat = 40

    var body: some View {
        ZStack {
            if controller.mode == .locked && isRecording {
                lockedStopButton
            } else {
                activeRecordButton
            }
        }
        .frame(width: 120, height: buttonSize + 8)
        .onChange(of: isRecording) { _, recording in
            controller.syncRecordingState(recording)
        }
        .onAppear {
            controller.onStart = onStart
            controller.onStop = onStop
        }
    }

    private var activeRecordButton: some View {
        ZStack {
            if isRecording && controller.mode == .held {
                lockTarget
                    .offset(x: -54)
            }

            recordButtonCore
                .offset(x: controller.dragOffset.width, y: 0)
        }
    }

    private var lockTarget: some View {
        let progress = min(1, max(0, -controller.dragOffset.width / lockDragThreshold))
        return LucideIconView(
            kind: .lock,
            size: 22,
            color: .white.opacity(0.45 + progress * 0.55)
        )
        .frame(width: 44, height: 44)
        .background(
            Circle()
                .strokeBorder(Color.white.opacity(0.25 + progress * 0.45), lineWidth: 1.5)
                .background(Circle().fill(Color.white.opacity(0.08 + progress * 0.12)))
        )
        .scaleEffect(0.92 + progress * 0.12)
        .allowsHitTesting(false)
    }

    private var recordButtonCore: some View {
        ZStack {
            Circle()
                .stroke(Color.white.opacity(0.45), lineWidth: 4)
                .frame(width: buttonSize, height: buttonSize)

            if isRecording {
                Circle()
                    .stroke(Color.white.opacity(0.75), lineWidth: 4)
                    .frame(width: buttonSize, height: buttonSize)

                RoundedRectangle(cornerRadius: 6, style: .continuous)
                    .fill(Color.red)
                    .frame(width: controller.mode == .held ? 30 : 28, height: controller.mode == .held ? 30 : 28)
            }
        }
        .frame(width: buttonSize, height: buttonSize)
        .contentShape(Circle())
        .gesture(recordDragGesture)
        .opacity(canStart || isRecording ? 1 : 0.45)
        .allowsHitTesting(canStart || isRecording)
    }

    private var lockedStopButton: some View {
        Button {
            controller.stopLocked()
        } label: {
            ZStack {
                Circle()
                    .stroke(Color.white.opacity(0.45), lineWidth: 4)
                    .frame(width: buttonSize, height: buttonSize)

                RoundedRectangle(cornerRadius: 6, style: .continuous)
                    .fill(Color.red)
                    .frame(width: 28, height: 28)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Stop recording")
    }

    private var recordDragGesture: some Gesture {
        DragGesture(minimumDistance: 0)
            .onChanged { value in
                controller.handleDragChanged(value, isRecording: isRecording)
            }
            .onEnded { value in
                controller.handleDragEnded(value, isRecording: isRecording, canStart: canStart)
            }
    }
}
