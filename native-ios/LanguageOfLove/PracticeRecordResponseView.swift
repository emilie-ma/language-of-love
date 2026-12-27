import SwiftUI

/// Full-screen recording view used when the learner records their response to a practice phrase.
/// Mirrors the look/feel of the main Record tab with: live camera, phrase overlay, and a review step.
struct PracticeRecordResponseView: View {
    let responsePhrase: String
    /// English meaning of responsePhrase so the learner knows what they're saying.
    var phraseHint: String? = nil
    let breakdown: [WordBreakdown]
    let isChinese: Bool
    var chineseVariant: ChineseVariant = .simplified
    /// BCP-47 language code for the phrase (e.g. "ru", "zh-TW") — used for TTS.
    var langCode: String = ""
    var onDone: (URL) -> Void

    @Environment(\.dismiss) private var dismiss
    @StateObject private var recorder = RecordCameraRecorder()
    @StateObject private var recordButton = RecordButtonController()
    @State private var recordedURL: URL?
    @State private var ringLightEnabled = false
    @State private var recordingSeconds: Double = 0
    @State private var recordTimer: Timer?
    @State private var scoreResult: APIClient.PronunciationScoreResult?
    @State private var scoring = false
    @State private var scoreError: String?

    /// Draggable review sheet height (set from geometry on appear).
    @State private var sheetHeight: CGFloat = 320
    @State private var dragStartHeight: CGFloat = 0

    private let api = APIClient()

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let url = recordedURL {
                reviewView(url: url)
            } else {
                recordingView
            }
        }
        .task {
            await recorder.configureIfNeeded()
        }
        .onDisappear {
            stopTimer()
            recorder.pauseSession()
            if ringLightEnabled { ScreenFlashController.shared.restore() }
        }
    }

    // MARK: – Timer

    private func startTimer() {
        recordingSeconds = 0
        recordTimer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { _ in
            DispatchQueue.main.async { recordingSeconds += 0.25 }
        }
        if let t = recordTimer { RunLoop.main.add(t, forMode: .common) }
    }

    private func stopTimer() {
        recordTimer?.invalidate()
        recordTimer = nil
    }

    // MARK: – Scoring

    private func scoreRecording(url: URL) async {
        scoring = true
        scoreError = nil
        scoreResult = nil
        defer { scoring = false }

        do {
            let transcript = try await PronunciationRecognizer.transcribe(
                videoURL: url,
                langCode: langCode
            )
            let result = try await api.scorePronunciation(
                expectedPhrase: responsePhrase,
                transcript: transcript,
                language: langCode
            )
            scoreResult = result
        } catch {
            scoreError = error.localizedDescription
        }
    }

    // MARK: – Camera + record UI

    private var recordingView: some View {
        ZStack {
            CameraPreviewRepresentable(session: recorder.session)
                .ignoresSafeArea()
                .opacity(recorder.isReady ? 1 : 0.1)

            if recorder.isReady && ringLightEnabled {
                RingLightOverlay(intensity: 0.88)
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
            }

            if !recorder.isReady && recorder.errorMessage == nil {
                ProgressView()
                    .tint(.white)
            }

            LinearGradient(
                colors: [.black.opacity(0.55), .clear, .black.opacity(0.65)],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()
            .allowsHitTesting(false)

            VStack(spacing: 0) {
                HStack {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 18, weight: .semibold))
                            .foregroundStyle(.white)
                            .padding(12)
                    }

                    Spacer()

                    flashToggleButton
                }
                .padding(.horizontal, 4)
                .padding(.top, 8)

                phraseOverlay
                    .padding(.top, 8)

                Spacer()

                if let err = recorder.errorMessage {
                    Text(err)
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.8))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 24)
                        .padding(.bottom, 8)
                }

                ZStack {
                    if recorder.isRecording {
                        Text("\(Int(recordingSeconds))s")
                            .font(.system(size: 15, weight: .semibold).monospacedDigit())
                            .foregroundStyle(.white.opacity(0.85))
                    }
                }
                .frame(height: 20)

                SnapchatRecordButton(
                    controller: recordButton,
                    isRecording: recorder.isRecording,
                    canStart: recorder.isReady,
                    onStart: {
                        startTimer()
                        recorder.startRecording { url, _ in
                            stopTimer()
                            if let url {
                                recordedURL = url
                                Task { await scoreRecording(url: url) }
                            }
                        }
                    },
                    onStop: {
                        stopTimer()
                        recorder.stopRecording()
                    }
                )
                .padding(.bottom, 56)
                .padding(.top, 8)
            }
        }
    }

    private var flashToggleButton: some View {
        Button {
            ringLightEnabled.toggle()
            if ringLightEnabled {
                ScreenFlashController.shared.applyRingLight(intensity: 0.88)
            } else {
                ScreenFlashController.shared.restore()
            }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        } label: {
            LucideIconView(
                kind: ringLightEnabled ? .zap : .zapOff,
                size: 18,
                color: ringLightEnabled ? .black : .white.opacity(0.9)
            )
            .frame(width: 36, height: 36)
            .background(ringLightEnabled ? Color.white : Color.white.opacity(0.15))
            .clipShape(Circle())
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .padding(.trailing, 8)
        .accessibilityLabel("Ring light")
    }

    @ViewBuilder
    private var phraseOverlay: some View {
        VStack(spacing: 10) {
            if let english = englishHint {
                Text(english)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.92))
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .fixedSize(horizontal: false, vertical: true)
            }

            if !breakdown.isEmpty {
                PhraseBreakdownInlineView(
                    phrase: responsePhrase,
                    words: breakdown,
                    isChinese: isChinese,
                    variant: chineseVariant,
                    overallTranslation: nil,
                    colorScheme: .onDark,
                    hidePhraseHeader: true,
                    englishOnTop: false
                )
                .frame(maxWidth: .infinity, alignment: .center)
            } else {
                Text(responsePhrase)
                    .font(.title2.bold())
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .fixedSize(horizontal: false, vertical: true)
            }

            if !responsePhrase.isEmpty && !langCode.isEmpty {
                SpeechButton(
                    phrase: responsePhrase,
                    langCode: langCode,
                    size: 38,
                    colorScheme: .onDark,
                    onWillSpeak: { PlayerCoordinator.shared.pauseAll() }
                )
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .background(.black.opacity(0.50))
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .padding(.horizontal, 16)
    }

    private var englishHint: String? {
        guard SharedGloss.isLikelyEnglish(phraseHint) else { return nil }
        return phraseHint?.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    @ViewBuilder
    private var reviewPhraseContent: some View {
        VStack(spacing: 10) {
            if let english = englishHint {
                Text(english)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.92))
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .fixedSize(horizontal: false, vertical: true)
            }

            if !breakdown.isEmpty {
                PhraseBreakdownInlineView(
                    phrase: responsePhrase,
                    words: breakdown,
                    isChinese: isChinese,
                    variant: chineseVariant,
                    overallTranslation: nil,
                    colorScheme: .onDark,
                    hidePhraseHeader: true,
                    englishOnTop: false
                )
                .frame(maxWidth: .infinity, alignment: .center)
            } else {
                Text(responsePhrase)
                    .font(.title2.bold())
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .fixedSize(horizontal: false, vertical: true)
            }

            if !responsePhrase.isEmpty && !langCode.isEmpty {
                SpeechButton(
                    phrase: responsePhrase,
                    langCode: langCode,
                    size: 38,
                    colorScheme: .onDark,
                    onWillSpeak: { PlayerCoordinator.shared.pauseAll() }
                )
            }
        }
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder
    private var scorePanel: some View {
        if scoring {
            VStack(spacing: 8) {
                ProgressView()
                    .tint(.white)
                Text("Checking pronunciation…")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.75))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 8)
        } else if let score = scoreResult {
            VStack(spacing: 8) {
                AccuracyGaugeView(score: score.overall)
                Text(score.feedback)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.8))
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
        } else if let scoreError {
            Text(scoreError)
                .font(.caption)
                .foregroundStyle(.white.opacity(0.65))
                .multilineTextAlignment(.center)
        }
    }

    // MARK: – Review UI

    @ViewBuilder
    private func reviewView(url: URL) -> some View {
        GeometryReader { geo in
            let maxSheet = geo.size.height * 0.80
            let minSheet = max(geo.size.height * 0.22, 200)

            ZStack(alignment: .bottom) {
                ClipFillPlayerRepresentable(url: url)
                    .ignoresSafeArea()

                reviewBottomSheet(
                    url: url,
                    minHeight: minSheet,
                    maxHeight: maxSheet
                )
            }
            .onAppear {
                if sheetHeight < minSheet || sheetHeight > maxSheet {
                    sheetHeight = min(maxSheet * 0.55, maxSheet)
                }
            }
        }
        .ignoresSafeArea()
    }

    @ViewBuilder
    private func reviewBottomSheet(
        url: URL,
        minHeight: CGFloat,
        maxHeight: CGFloat
    ) -> some View {
        VStack(spacing: 0) {
            VStack(spacing: 12) {
                sheetDragHandle
                scorePanel
            }
            .padding(.horizontal, 20)
            .contentShape(Rectangle())
            .gesture(reviewSheetDragGesture(minHeight: minHeight, maxHeight: maxHeight))

            ScrollView(showsIndicators: false) {
                VStack(spacing: 16) {
                    reviewPhraseContent

                    HStack(spacing: 16) {
                        Button("Re-record") {
                            recordedURL = nil
                            scoreResult = nil
                            scoreError = nil
                            Task { await recorder.resumeSession() }
                        }
                        .buttonStyle(.bordered)
                        .foregroundStyle(.white)
                        .tint(.white)

                        Button("Use this") {
                            onDone(url)
                            dismiss()
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(LOLTheme.accent)
                        .disabled(scoring)
                    }
                    .padding(.top, 4)
                }
                .padding(.horizontal, 20)
                .padding(.bottom, max(24, 12))
            }
        }
        .frame(height: sheetHeight)
        .frame(maxWidth: .infinity)
        .background {
            ZStack {
                LinearGradient(
                    colors: [
                        Color.black.opacity(0.55),
                        Color.black.opacity(0.88),
                    ],
                    startPoint: .top,
                    endPoint: .bottom
                )
                Rectangle()
                    .fill(.ultraThinMaterial)
                    .opacity(0.35)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(Color.white.opacity(0.12), lineWidth: 1)
        }
        .shadow(color: .black.opacity(0.45), radius: 24, y: -4)
    }

    private var sheetDragHandle: some View {
        Capsule()
            .fill(Color.white.opacity(0.42))
            .frame(width: 36, height: 5)
            .padding(.top, 10)
            .padding(.bottom, 12)
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
    }

    private func reviewSheetDragGesture(minHeight: CGFloat, maxHeight: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 8, coordinateSpace: .global)
            .onChanged { value in
                if dragStartHeight == 0 {
                    dragStartHeight = sheetHeight
                }
                let next = dragStartHeight - value.translation.height
                sheetHeight = min(max(next, minHeight), maxHeight)
            }
            .onEnded { value in
                dragStartHeight = 0
                let mid = (minHeight + maxHeight) / 2
                let velocity = value.predictedEndTranslation.height
                withAnimation(.spring(response: 0.38, dampingFraction: 0.86)) {
                    if velocity > 80 {
                        sheetHeight = minHeight
                    } else if velocity < -80 {
                        sheetHeight = maxHeight
                    } else {
                        sheetHeight = sheetHeight >= mid ? maxHeight : minHeight
                    }
                }
            }
    }
}
