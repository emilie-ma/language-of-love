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
                // Top bar: close + flash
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

                // Phrase overlay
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

                // Seconds counter (visible only while recording)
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
        VStack(alignment: .leading, spacing: 8) {
            if !breakdown.isEmpty {
                PhraseBreakdownListView(
                    phrase: responsePhrase,
                    words: breakdown,
                    isChinese: isChinese,
                    variant: chineseVariant,
                    overallTranslation: phraseHint,
                    colorScheme: .onDark
                )
            } else {
                // No breakdown yet — show phrase + hint as plain text.
                Text(responsePhrase)
                    .font(.title2.bold())
                    .foregroundStyle(.white)
                    .fixedSize(horizontal: false, vertical: true)
                if let hint = phraseHint, !hint.isEmpty {
                    Text(hint)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.white.opacity(0.65))
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            // Speaker button — hear how the phrase sounds in the target language.
            if !responsePhrase.isEmpty && !langCode.isEmpty {
                SpeechButton(
                    phrase: responsePhrase,
                    langCode: langCode,
                    size: 38,
                    colorScheme: .onDark
                )
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .background(.black.opacity(0.50))
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .padding(.horizontal, 16)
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
        ZStack {
            Color.black.ignoresSafeArea()

            VStack(spacing: 0) {
                ClipFillPlayerRepresentable(url: url)
                    .aspectRatio(9.0 / 16.0, contentMode: .fit)
                    .frame(maxWidth: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 12))

                Spacer(minLength: 0)

                VStack(spacing: 12) {
                    scorePanel
                    phraseOverlay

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
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 20)
            }
        }
    }
}
