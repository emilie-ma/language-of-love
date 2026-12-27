import SwiftUI

/// Launch flourish over the live camera: heart swells, swoops in a half-circle, then bubbles away.
struct AppOpeningAnimationView: View {
    var onFinished: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @StateObject private var recorder = RecordCameraRecorder()

    @State private var heartScale: CGFloat = 0.42
    @State private var heartOpacity = 0.0
    @State private var swoopProgress: CGFloat = 0
    @State private var bubbleProgress: CGFloat = 0
    @State private var bubblesVisible = false

    private let swoopRadius: CGFloat = 108
    private let bubbles: [(x: CGFloat, y: CGFloat, size: CGFloat)] = [
        (-58, -32, 9),
        (-40, 36, 7),
        (-14, -56, 6),
        (20, -50, 8),
        (46, -20, 6),
        (54, 28, 9),
        (22, 52, 7),
        (-24, 56, 8),
    ]

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            CameraPreviewRepresentable(session: recorder.session)
                .ignoresSafeArea()
                .opacity(recorder.isReady ? 1 : 0)

            LinearGradient(
                colors: [.black.opacity(0.55), .clear, .black.opacity(0.65)],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()
            .allowsHitTesting(false)

            ZStack {
                if bubblesVisible {
                    ForEach(Array(bubbles.enumerated()), id: \.offset) { index, bubble in
                        Circle()
                            .fill(LOLTheme.accent.opacity(index.isMultiple(of: 2) ? 0.82 : 0.48))
                            .frame(width: bubble.size, height: bubble.size)
                            .scaleEffect(0.2 + bubbleProgress * 1.4)
                            .offset(
                                x: bubble.x * bubbleProgress * 1.75,
                                y: bubble.y * bubbleProgress * 1.75
                            )
                            .opacity(Double(1 - bubbleProgress))
                    }
                }

                if !bubblesVisible || bubbleProgress < 0.85 {
                    Image(systemName: "heart.fill")
                        .font(.system(size: 52, weight: .medium))
                        .foregroundStyle(LOLTheme.accent)
                        .scaleEffect(heartScale)
                        .opacity(heartOpacity * Double(1 - min(bubbleProgress * 1.4, 1)))
                        .offset(swoopOffset)
                        .shadow(color: LOLTheme.accent.opacity(0.22), radius: 14)
                }
            }
        }
        .accessibilityHidden(true)
        .task {
            await recorder.configureIfNeeded()
            await play()
        }
    }

    /// Half-circle swoop: lower-left → over the top → lower-right.
    private var swoopOffset: CGSize {
        guard swoopProgress > 0 else { return .zero }
        let start = CGFloat.pi * 1.22
        let end = CGFloat.pi * 1.78
        let angle = start + (end - start) * swoopProgress
        return CGSize(
            width: swoopRadius * cos(angle),
            height: swoopRadius * sin(angle)
        )
    }

    @MainActor
    private func play() async {
        defer {
            recorder.isReady = false
            recorder.pauseSession()
        }

        if reduceMotion {
            withAnimation(.easeOut(duration: 0.35)) {
                heartScale = 1
                heartOpacity = 1
            }
            try? await Task.sleep(for: .milliseconds(650))
            onFinished()
            return
        }

        withAnimation(.spring(response: 0.58, dampingFraction: 0.62)) {
            heartScale = 1.14
            heartOpacity = 1
        }
        try? await Task.sleep(for: .milliseconds(560))

        withAnimation(.spring(response: 0.34, dampingFraction: 0.78)) {
            heartScale = 1.0
        }
        withAnimation(.easeInOut(duration: 0.82)) {
            swoopProgress = 1
        }
        try? await Task.sleep(for: .milliseconds(880))

        bubblesVisible = true
        withAnimation(.easeOut(duration: 0.78)) {
            bubbleProgress = 1
            heartScale = 0.18
            heartOpacity = 0
        }
        try? await Task.sleep(for: .milliseconds(820))
        onFinished()
    }
}
