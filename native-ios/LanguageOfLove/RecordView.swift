import SwiftUI
import AVFoundation
import UIKit


@MainActor
final class RecordViewModel: ObservableObject {
    @Published var cues: [CueSuggestion] = []
    @Published var segments: [RecordedSegment] = []
    @Published var pendingSegment: RecordedSegment?
    @Published var isLoadingCues = false
    @Published var showReview = false
    @Published var isSending = false
    @Published var error: String?
    @Published var recordingSeconds: Double = 0
    @Published var ringLightEnabled = false
    @Published var ringLightIntensity: Double = 0.88
    @Published var showFlashSettings = false

    @Published var scenarioId: String = ""
    @Published var scenarioLabel: String = ""
    @Published var lessonNumber: Int = 1
    /// Tracks which lesson number the current cues were fetched for.
    /// When `sentLessonCount + 1` differs, activate() forces a refresh.
    private var cueLessonNumber: Int = 0

    let recorder = RecordCameraRecorder()
    private let api = APIClient()
    private let store = SessionStore.shared
    private var recordTimer: Timer?
    private var toneIndex = 0

    var phraseSlot: Int { segments.count }

    var currentCue: CueSuggestion? {
        guard phraseSlot < cues.count else { return nil }
        return cues[phraseSlot]
    }

    /// Phrase the user is recording or reviewing (1-based).
    var phraseNumber: Int {
        min(segments.count + 1, AppConfig.lessonPhraseCount)
    }

    var canRecord: Bool {
        RecordHelpers.canStartRecording(
            segmentsCount: segments.count,
            hasPending: pendingSegment != nil,
            isRecording: recorder.isRecording,
            isReady: recorder.isReady,
            hasCue: currentCue != nil
        )
    }

    var timeLeft: Int {
        Int(recordingSeconds)
    }

    func effectiveChineseVariant(for code: String) -> ChineseVariant {
        let teaches = store.currentMember?.speaks ?? ""
        return ChineseConverter.resolvedVariant(
            languageCode: code,
            stored: store.chineseVariant,
            teachesCode: teaches
        )
    }

    private func localizeCue(_ cue: CueSuggestion, spoken: String, native: String) -> CueSuggestion {
        let variant = effectiveChineseVariant(for: spoken)
        let convertedRuby = cue.ruby?.map { pair in
            RubyCharPair(
                char: ChineseConverter.applyHanziForLang(
                    pair.char,
                    lang: spoken,
                    variant: variant
                ),
                py: pair.py
            )
        }
        var result = CueSuggestion(
            cue: ChineseConverter.applyHanziForLang(
                cue.cue,
                lang: spoken,
                variant: variant
            ),
            hint: ChineseConverter.applyHanziForLang(
                cue.hint,
                lang: native,
                variant: effectiveChineseVariant(for: native)
            ),
            tone: cue.tone,
            source: cue.source,
            role: cue.role,
            promptContext: cue.promptContext,
            ruby: convertedRuby
        )
        // Preserve and convert partnerLine/hint (these were silently dropped before).
        if let pl = cue.partnerLine {
            result.partnerLine = ChineseConverter.applyHanziForLang(pl, lang: spoken, variant: variant)
        }
        result.partnerLineHint = cue.partnerLineHint
        return result
    }

    func turnLabel(for role: String?) -> String? {
        switch role {
        case "teacher": return "Question"
        case "learner": return "Reply"
        default: return nil
        }
    }

    func activate(appModel: AppViewModel) async {
        store.syncChineseVariant(forLanguageCode: appModel.spokenLanguageCode())
        let nextLesson = appModel.sentLessonCount + 1
        lessonNumber = nextLesson
        if !appModel.openingAnimationActive {
            await recorder.configureIfNeeded()
        }
        // Reload cues when: no cues yet, OR the lesson number has advanced since
        // the last fetch (i.e. user just sent a lesson and came back to record).
        if cues.isEmpty || cueLessonNumber != nextLesson {
            await loadCues(appModel: appModel)
        }
    }

    func deactivate() {
        recordTimer?.invalidate()
        recordTimer = nil
        // Clear isReady synchronously on the main actor *before* dispatching the session
        // stop, so a fast tab-switch back to Record never races with a stale isReady=false.
        recorder.isReady = false
        recorder.pauseSession()
        ringLightEnabled = false
        showFlashSettings = false
        ScreenFlashController.shared.restore()
    }

    func toggleRingLight() {
        ringLightEnabled.toggle()
        if ringLightEnabled {
            showFlashSettings = true
        } else {
            showFlashSettings = false
        }
        applyRingLight()
    }

    func applyRingLight() {
        if ringLightEnabled {
            ScreenFlashController.shared.applyRingLight(intensity: ringLightIntensity)
        } else {
            ScreenFlashController.shared.restore()
        }
    }

    func retryCamera() async {
        await recorder.retryConfigure()
    }

    func reloadCuesAfterProfileChange(appModel: AppViewModel) async {
        segments = []
        pendingSegment = nil
        await loadCues(appModel: appModel)
    }

    private func phraseKeysForDedup(appModel: AppViewModel) -> [String] {
        var keys = Set(appModel.usedCueKeys())
        for cue in cues {
            let key = store.phraseKey(cue.cue)
            if !key.isEmpty { keys.insert(key) }
        }
        return Array(keys)
    }

    private func reinforcePhrases(appModel: AppViewModel) -> [String] {
        var result: [String] = []
        var seen = Set<String>()
        for lesson in (appModel.sentLessons.prefix(4) + appModel.lessons.prefix(4)) {
            for phrase in lesson.phrases {
                let trimmed = phrase.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !trimmed.isEmpty, !seen.contains(trimmed) else { continue }
                seen.insert(trimmed)
                result.append(trimmed)
                if result.count >= 8 { return result }
            }
        }
        return result
    }

    func loadCues(appModel: AppViewModel) async {
        // Always recompute from current lesson count so lesson number advances after each send.
        lessonNumber = appModel.sentLessonCount + 1
        isLoadingCues = true
        defer { isLoadingCues = false }
        do {
            let spoken = appModel.spokenLanguageCode()
            let native = appModel.nativeLanguageCode()
            store.syncChineseVariant(forLanguageCode: spoken)
            store.syncChineseVariant(forLanguageCode: native)
            let variant = effectiveChineseVariant(for: spoken)
            let deck = DailyLessonDeckStore.shared
            deck.ensureFreshDay()
            let initialScenario = deck.visibleScenarios.first
            let batch = try await api.fetchCueBatch(
                partnerLearning: spoken,
                speakerNative: native,
                count: AppConfig.lessonPhraseCount,
                chineseVariant: ChineseConverter.isChineseLang(spoken) ? variant : nil,
                scenarioId: initialScenario?.id,
                scenarioTitle: initialScenario?.title,
                shuffleScenario: false,
                entryNumber: lessonNumber,
                difficultyLevel: initialScenario?.level.rawValue ?? deck.currentLevel.rawValue,
                usedPhraseKeys: phraseKeysForDedup(appModel: appModel),
                reinforcePhrases: reinforcePhrases(appModel: appModel)
            )
            cues = batch.cues.map { localizeCue($0, spoken: spoken, native: native) }
            if let id = batch.scenarioId { scenarioId = id }
            if let label = batch.scenarioLabel { scenarioLabel = label }
            cueLessonNumber = lessonNumber   // mark that these cues are for this lesson
        } catch {
            self.error = error.localizedDescription
        }
    }

    var canChangeScenario: Bool {
        segments.isEmpty && !recorder.isRecording && pendingSegment == nil
    }

    func selectScenario(_ item: ScenarioItem, appModel: AppViewModel) async {
        guard canChangeScenario else { return }
        if item.id == scenarioId && !cues.isEmpty { return }
        cues = []
        scenarioId = item.id
        scenarioLabel = item.title
        error = nil
        isLoadingCues = true
        defer { isLoadingCues = false }
        do {
            let spoken = appModel.spokenLanguageCode()
            let native = appModel.nativeLanguageCode()
            let variant = effectiveChineseVariant(for: spoken)
            let batch = try await api.fetchCueBatch(
                partnerLearning: spoken,
                speakerNative: native,
                count: AppConfig.lessonPhraseCount,
                chineseVariant: ChineseConverter.isChineseLang(spoken) ? variant : nil,
                scenarioId: item.id,
                scenarioTitle: item.title,
                shuffleScenario: false,
                entryNumber: lessonNumber,
                difficultyLevel: item.level.rawValue,
                usedPhraseKeys: Array(appModel.usedCueKeys()),
                reinforcePhrases: reinforcePhrases(appModel: appModel)
            )
            let nextCues = batch.cues.map { localizeCue($0, spoken: spoken, native: native) }
            guard !nextCues.isEmpty else {
                self.error = "No phrases available for \(item.title) right now."
                return
            }
            guard canChangeScenario else { return }
            cues = nextCues
            scenarioId = batch.scenarioId ?? item.id
            scenarioLabel = batch.scenarioLabel ?? item.title
            cueLessonNumber = lessonNumber
        } catch {
            self.error = error.localizedDescription
        }
    }

    func selectCustomTopic(_ topic: String, appModel: AppViewModel) async {
        guard canChangeScenario else { return }
        let trimmed = topic.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        // Clear previous preset cues right away so the camera shows the new custom topic loading
        cues = []
        scenarioId = "custom"
        scenarioLabel = trimmed
        error = nil
        isLoadingCues = true
        defer { isLoadingCues = false }
        do {
            let spoken = appModel.spokenLanguageCode()
            let native = appModel.nativeLanguageCode()
            let variant = effectiveChineseVariant(for: spoken)
            let deck = DailyLessonDeckStore.shared
            let batch = try await api.fetchCueBatch(
                partnerLearning: spoken,
                speakerNative: native,
                count: AppConfig.lessonPhraseCount,
                chineseVariant: ChineseConverter.isChineseLang(spoken) ? variant : nil,
                scenarioId: nil,
                scenarioTitle: trimmed,
                shuffleScenario: false,
                entryNumber: lessonNumber,
                difficultyLevel: deck.currentLevel.rawValue,
                usedPhraseKeys: phraseKeysForDedup(appModel: appModel),
                reinforcePhrases: reinforcePhrases(appModel: appModel),
                customTopic: trimmed
            )
            let nextCues = batch.cues.map { localizeCue($0, spoken: spoken, native: native) }
            guard !nextCues.isEmpty, canChangeScenario else {
                self.error = "Could not generate a conversation for \"\(trimmed)\". Please try again."
                return
            }
            cues = nextCues
            scenarioId = "custom"
            scenarioLabel = trimmed
            cueLessonNumber = lessonNumber
        } catch {
            self.error = error.localizedDescription
        }
    }

    func shuffleScenario(appModel: AppViewModel) async {
        guard segments.isEmpty else { return }
        isLoadingCues = true
        defer { isLoadingCues = false }
        do {
            let spoken = appModel.spokenLanguageCode()
            let native = appModel.nativeLanguageCode()
            let variant = effectiveChineseVariant(for: spoken)
            let batch = try await api.fetchCueBatch(
                partnerLearning: spoken,
                speakerNative: native,
                count: AppConfig.lessonPhraseCount,
                chineseVariant: ChineseConverter.isChineseLang(spoken) ? variant : nil,
                scenarioId: scenarioId.isEmpty ? nil : scenarioId,
                shuffleScenario: true,
                entryNumber: lessonNumber,
                usedPhraseKeys: phraseKeysForDedup(appModel: appModel)
            )
            cues = batch.cues.map { localizeCue($0, spoken: spoken, native: native) }
            if let id = batch.scenarioId { scenarioId = id }
            if let label = batch.scenarioLabel { scenarioLabel = label }
        } catch {
            self.error = error.localizedDescription
        }
    }

    func topUpCuesIfNeeded(appModel: AppViewModel) async {
        guard cues.count < AppConfig.lessonPhraseCount else { return }
        await loadCues(appModel: appModel)
    }

    func rerollCue(appModel: AppViewModel) async {
        await shuffleScenario(appModel: appModel)
    }

    func startRecording() {
        guard canRecord else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        recordingSeconds = 0
        recordTimer?.invalidate()
        recordTimer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] timer in
            DispatchQueue.main.async {
                guard let self else {
                    timer.invalidate()
                    return
                }
                self.recordingSeconds += 0.25
            }
        }
        if let recordTimer {
            RunLoop.main.add(recordTimer, forMode: .common)
        }

        recorder.startRecording { [weak self] url, durationMs in
            DispatchQueue.main.async {
                self?.handleRecorded(url: url, durationMs: durationMs)
            }
        }
    }

    func stopRecording() {
        recordTimer?.invalidate()
        recordTimer = nil
        recorder.stopRecording()
    }

    private func handleRecorded(url: URL?, durationMs: Int) {
        recordTimer?.invalidate()
        recordTimer = nil

        guard let url, let cue = currentCue else {
            if url == nil, durationMs == 0 {
                // User cancelled or recording failed — no error toast needed.
            } else {
                error = "Could not save that clip. Try recording again."
            }
            return
        }

        let attrs = try? FileManager.default.attributesOfItem(atPath: url.path)
        let fileSize = (attrs?[.size] as? NSNumber)?.intValue ?? 0
        guard fileSize > 0 else {
            error = "That clip was empty. Try recording again."
            try? FileManager.default.removeItem(at: url)
            return
        }

        pendingSegment = RecordedSegment(
            id: UUID().uuidString,
            fileURL: url,
            durationMs: max(durationMs, 100),
            cue: displayCueText(cue.cue)
        )
    }

    private func spokenLanguageCode() -> String {
        if let partner = store.partner, !partner.learning.isEmpty {
            return partner.learning
        }
        return store.currentMember?.speaks ?? "en"
    }

    func displayCueText(_ text: String) -> String {
        let spoken = spokenLanguageCode()
        return ChineseConverter.applyHanziForLang(
            text,
            lang: spoken,
            variant: effectiveChineseVariant(for: spoken)
        )
    }

    func redoSegment() {
        if let pending = pendingSegment {
            try? FileManager.default.removeItem(at: pending.fileURL)
        }
        pendingSegment = nil
    }

    func keepSegment() {
        guard let pending = pendingSegment else { return }
        segments.append(pending)
        pendingSegment = nil
        if segments.count >= AppConfig.lessonPhraseCount {
            showReview = true
        }
    }

    func redoLastSegment() {
        guard let last = segments.popLast() else { return }
        try? FileManager.default.removeItem(at: last.fileURL)
        showReview = false
    }

    func resetAllSegments() {
        for seg in segments {
            try? FileManager.default.removeItem(at: seg.fileURL)
        }
        if let pending = pendingSegment {
            try? FileManager.default.removeItem(at: pending.fileURL)
        }
        segments = []
        pendingSegment = nil
        showReview = false
    }

    func sendLesson(appModel: AppViewModel) async -> Bool {
        guard let state = store.coupleState, let member = store.currentMember else { return false }
        guard segments.count >= AppConfig.lessonPhraseCount else {
            error = "Record all 4 phrases before sending."
            return false
        }

        isSending = true
        defer { isSending = false }

        do {
            var payloadSegments: [[String: Any]] = []
            var allCues: [String] = []
            var totalMs = 0
            var compressedSizes: [Int] = []

            for seg in segments {
                let compressed = try await VideoSegmentEncoder.compressedMP4(from: seg.fileURL)
                compressedSizes.append(compressed.count)
                let base64 = "data:video/mp4;base64," + compressed.base64EncodedString()
                payloadSegments.append([
                    "id": seg.id,
                    "videoBase64": base64,
                    "durationMs": seg.durationMs,
                ])
                allCues.append(seg.cue)
                totalMs += seg.durationMs
            }

            let avgRaw = compressedSizes.isEmpty ? 0 : compressedSizes.reduce(0, +) / compressedSizes.count
            let estimatedBytes = VideoSegmentEncoder.estimatedUploadBytes(
                segmentCount: payloadSegments.count,
                averageRawBytes: avgRaw
            )
            if estimatedBytes > 4_200_000 {
                error = "Recording too large — try shorter clips or re-record at least one phrase."
                return false
            }

            let spoken = appModel.spokenLanguageCode()
            store.syncChineseVariant(forLanguageCode: spoken)
            let conversationTurns: [[String: Any]] = cues.prefix(AppConfig.lessonPhraseCount).map { cue in
                var turn: [String: Any] = [
                    "role": cue.role ?? "teacher",
                    "cue": cue.cue,
                    "hint": cue.hint,
                    "promptContext": cue.promptContext as Any,
                ]
                if let pl = cue.partnerLine, !pl.isEmpty {
                    turn["partnerLine"] = pl
                }
                if let plh = cue.partnerLineHint, !plh.isEmpty {
                    turn["partnerLineHint"] = plh
                }
                return turn
            }

            let created = try await api.createLesson([
                "coupleId": state.session.coupleId,
                "topic": scenarioId,
                "script": allCues,
                "cues": allCues,
                "segments": payloadSegments,
                "durationMs": totalMs,
                "phraseLang": spoken,
                "glossLang": "en",
                "createdBy": member.name,
                "authorMemberId": member.id,
                "createdByRole": member.role.rawValue,
                "chineseVariant": effectiveChineseVariant(for: spoken).rawValue,
                "scenarioId": scenarioId,
                "scenarioLabel": scenarioLabel,
                "conversationTurns": conversationTurns,
            ])

            // Increment BEFORE refreshLessons so loadCues picks up the new count.
            store.incrementSentLessonCount(coupleId: state.session.coupleId, memberId: member.id, language: spoken)
            DailyLessonDeckStore.shared.markCompleted(scenarioId: scenarioId)
            if !appModel.sentLessons.contains(where: { $0.id == created.id }) {
                appModel.sentLessons.insert(created, at: 0)
            }

            for seg in segments {
                try? FileManager.default.removeItem(at: seg.fileURL)
            }
            segments = []
            showReview = false
            Task {
                await appModel.refreshLessons()
                await loadCues(appModel: appModel)
            }
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }

    private func ensureCueSlot(_ index: Int) {
        while cues.count <= index {
            cues.append(CueSuggestion(cue: "…", hint: "", tone: nil, source: nil, role: nil, promptContext: nil, ruby: nil))
        }
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}

struct RecordView: View {
    let isActive: Bool
    @Binding var showProfile: Bool

    @EnvironmentObject private var appModel: AppViewModel
    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = RecordViewModel()
    @StateObject private var recordButton = RecordButtonController()
    @State private var sentToast = false
    @State private var reviewPlayIndex = 0
    @State private var reviewPlayURL: URL?
    @State private var showScenarioPicker = false

    private var cameraBlocked: Bool {
        !model.recorder.isReady && model.recorder.errorMessage != nil
    }

    private var usesLargeCueText: Bool {
        let code = appModel.spokenLanguageCode()
        return ChineseConverter.isChineseLang(code) || code == "ja" || code == "ko"
    }

    private var chineseVariant: ChineseVariant {
        model.effectiveChineseVariant(for: appModel.spokenLanguageCode())
    }

    private func hanziForDisplay(_ text: String) -> String {
        ChineseConverter.applyHanziForLang(
            text,
            lang: appModel.spokenLanguageCode(),
            variant: chineseVariant
        )
    }

    private func shouldShowRuby(for text: String) -> Bool {
        ChineseConverter.isChineseLang(appModel.spokenLanguageCode()) ||
        PinyinHelper.containsCjk(text)
    }

    private func rubyPairs(from cue: CueSuggestion) -> [(char: String, py: String)]? {
        cue.ruby?.map { ($0.char, $0.py) }
    }

    private func recorderEnglishHint(for cue: CueSuggestion) -> String? {
        let hint = cue.hint.trimmingCharacters(in: .whitespacesAndNewlines)
        guard SharedGloss.isLikelyEnglish(hint) else { return nil }
        return hint
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            CameraPreviewRepresentable(session: model.recorder.session)
                .ignoresSafeArea()
                .opacity(model.pendingSegment == nil && model.recorder.isReady ? 1 : 0)

            if let pending = model.pendingSegment {
                PendingClipPlayer(url: pending.fileURL)
                    .id(pending.id)
                    .ignoresSafeArea()
            }

            if model.ringLightEnabled, model.pendingSegment == nil {
                RingLightOverlay(intensity: model.ringLightIntensity)
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
            }

            LinearGradient(
                colors: [.black.opacity(0.55), .clear, .black.opacity(0.65)],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()
            .allowsHitTesting(false)

            VStack(spacing: 0) {
                topBar
                progressBars
                Spacer(minLength: 0)
                bottomDock
            }
            .padding()
            .allowsHitTesting(!cameraBlocked && !model.showReview)

            if model.showReview {
                reviewSheet
            }

            if cameraBlocked {
                cameraErrorOverlay
                    .zIndex(50)
            } else if !model.recorder.isReady && model.recorder.errorMessage == nil {
                cameraStartingOverlay
                    .zIndex(45)
            }

            if sentToast {
                VStack(spacing: 14) {
                    ZStack {
                        Circle()
                            .fill(.ultraThinMaterial)
                            .frame(width: 96, height: 96)
                            .overlay(
                                Circle()
                                    .stroke(
                                        LinearGradient(
                                            colors: [LOLTheme.periwinkle, LOLTheme.seafoam],
                                            startPoint: .topLeading,
                                            endPoint: .bottomTrailing
                                        ),
                                        lineWidth: 3
                                    )
                            )
                            .shadow(color: LOLTheme.deepSlate.opacity(0.25), radius: 18, y: 8)

                        ScenarioLineIconView(
                            kind: .check,
                            size: 40,
                            strokeWidth: 3.0,
                            color: .white
                        )
                    }

                    Text(
                        session.partner.map { "Sent to \($0.name)" } ?? "Sent!"
                    )
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 7)
                    .background(.ultraThinMaterial, in: Capsule())
                    .overlay(Capsule().stroke(Color.white.opacity(0.35), lineWidth: 1))
                }
                .transition(.scale(scale: 0.78).combined(with: .opacity))
                .zIndex(60)
                .allowsHitTesting(false)
            }
        }
        .textCase(.lowercase)
        .onAppear {
            if isActive {
                Task { await model.activate(appModel: appModel) }
            }
        }
        .onChange(of: model.showReview) { _, open in
            if open, let first = model.segments.first {
                reviewPlayIndex = 0
                reviewPlayURL = first.fileURL
            } else if !open {
                reviewPlayURL = nil
            }
        }
        .onChange(of: isActive) { _, active in
            if active {
                Task { await model.activate(appModel: appModel) }
            } else {
                model.deactivate()
            }
        }
        .onChange(of: appModel.openingAnimationActive) { _, animating in
            guard !animating, isActive else { return }
            Task { await model.recorder.configureIfNeeded() }
        }
        .onChange(of: session.currentMember?.speaks) { old, new in
            guard old != nil, new != nil, old != new, isActive else { return }
            Task { await model.reloadCuesAfterProfileChange(appModel: appModel) }
        }
        .onChange(of: session.currentMember?.learning) { old, new in
            guard old != nil, new != nil, old != new, isActive else { return }
            Task { await model.reloadCuesAfterProfileChange(appModel: appModel) }
        }
        .overlay {
            if model.showFlashSettings && model.ringLightEnabled && !cameraBlocked && !model.showReview {
                ZStack(alignment: .topTrailing) {
                    Color.black.opacity(0.001)
                        .ignoresSafeArea()
                        .contentShape(Rectangle())
                        .onTapGesture {
                            withAnimation(.easeInOut(duration: 0.2)) {
                                model.showFlashSettings = false
                            }
                        }

                    RingLightSettingsPanel(intensity: $model.ringLightIntensity) {
                        model.applyRingLight()
                    }
                    .padding(.top, 72)
                    .padding(.trailing, 12)
                }
                .transition(.opacity)
            }
        }
        .alert("Error", isPresented: Binding(
            get: { model.error != nil },
            set: { if !$0 { model.error = nil } }
        )) {
            Button("OK") { model.error = nil }
        } message: {
            Text(model.error ?? "")
        }
        .sheet(isPresented: $showScenarioPicker) {
            ScenarioPickerView(
                partnerName: session.partner?.name,
                partnerAvatarDataUrl: session.partner?.avatarDataUrl,
                activeScenarioId: model.scenarioId,
                onSelectScenario: { item in
                    Task { await model.selectScenario(item, appModel: appModel) }
                },
                onSelectCustomTopic: { topic in
                    Task { await model.selectCustomTopic(topic, appModel: appModel) }
                }
            )
        }
    }

    private var topBar: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text("for \(session.partner?.name ?? "your partner")")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.8))
                Text("Phrase \(model.phraseNumber) of \(AppConfig.lessonPhraseCount)")
                    .font(.headline)
                    .foregroundStyle(.white)
                if model.pendingSegment != nil {
                    Text("Review your clip")
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.75))
                }
            }
            Spacer()

            HStack(spacing: 6) {
                if model.recorder.isRecording {
                    Text("\(model.timeLeft)s")
                        .font(.caption.bold())
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(Color.red.opacity(0.85))
                        .clipShape(Capsule())
                        .foregroundStyle(.white)
                } else if model.segments.count > 0, model.pendingSegment == nil {
                    Button {
                        model.showReview = true
                    } label: {
                        Text("Review · \(model.segments.count)/\(AppConfig.lessonPhraseCount)")
                            .font(.caption2.bold())
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(.white.opacity(0.2))
                            .clipShape(Capsule())
                            .foregroundStyle(.white)
                    }
                    .buttonStyle(.plain)
                }

                // Hide flash toggle when the Review pill is shown to avoid crowding.
                if !cameraBlocked && !model.showReview && model.pendingSegment == nil
                    && !(model.segments.count > 0) {
                    flashToggleButton
                }

                ProfileToolbarButton(showProfile: $showProfile, iconColor: .white.opacity(0.9))
            }
        }
        .zIndex(10)
    }

    private var progressBars: some View {
        HStack(spacing: 4) {
            ForEach(0..<AppConfig.lessonPhraseCount, id: \.self) { i in
                Capsule()
                    .fill(barColor(for: i))
                    .frame(height: 3)
                    .animation(.easeInOut(duration: 0.2), value: model.segments.count)
            }
        }
        .padding(.top, 8)
    }

    private func barColor(for index: Int) -> Color {
        if index < model.segments.count { return .white }
        if index == model.segments.count, model.pendingSegment != nil { return .white.opacity(0.9) }
        if index == model.segments.count, model.recorder.isRecording { return .white.opacity(0.7) }
        return .white.opacity(0.25)
    }

    private var flashToggleButton: some View {
        Button {
            model.toggleRingLight()
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        } label: {
            LucideIconView(
                kind: model.ringLightEnabled ? .zap : .zapOff,
                size: 18,
                color: model.ringLightEnabled ? .black : .white.opacity(0.9)
            )
            .frame(width: 36, height: 36)
            .background(model.ringLightEnabled ? Color.white : Color.white.opacity(0.15))
            .clipShape(Circle())
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Ring light")
        .simultaneousGesture(
            LongPressGesture(minimumDuration: 0.35).onEnded { _ in
                guard model.ringLightEnabled else { return }
                withAnimation(.easeInOut(duration: 0.2)) {
                    model.showFlashSettings.toggle()
                }
            }
        )
    }

    private var bottomDock: some View {
        VStack(spacing: 20) {
            if model.pendingSegment == nil {
                cueArea
            }

            ZStack {
                if model.pendingSegment != nil {
                    confirmPanel
                } else {
                    controls
                }
            }
            .frame(height: 112)
        }
    }

    private var cueArea: some View {
        VStack(alignment: .leading, spacing: 10) {
            if model.isLoadingCues {
                ProgressView().tint(.white)
            } else if let cue = model.currentCue {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .center) {
                        HStack(spacing: 6) {
                            Button {
                                guard model.canChangeScenario else { return }
                                showScenarioPicker = true
                            } label: {
                                HStack(spacing: 5) {
                                    Text(model.scenarioLabel.isEmpty ? "Lesson \(model.lessonNumber)" : model.scenarioLabel)
                                        .font(.caption.weight(.bold))
                                        .lineLimit(1)
                                    if model.canChangeScenario {
                                        Image(systemName: "chevron.down")
                                            .font(.system(size: 9, weight: .bold))
                                    }
                                }
                                .foregroundStyle(.white)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 5)
                                .background(
                                    Capsule()
                                        .fill(LOLTheme.periwinkle.opacity(0.32))
                                        .overlay(Capsule().stroke(Color.white.opacity(0.35), lineWidth: 1))
                                )
                            }
                            .buttonStyle(.plain)
                            .disabled(!model.canChangeScenario)
                            .accessibilityLabel("Choose lesson scenario")
                        }
                        Spacer()
                        Text("Phrase \(model.phraseNumber) of \(AppConfig.lessonPhraseCount)")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.white.opacity(0.7))
                    }

                    // English meaning on top; foreign phrase with ruby below (no duplicate hint).
                    ZStack(alignment: .topTrailing) {
                        VStack(alignment: .leading, spacing: 10) {
                            if let english = recorderEnglishHint(for: cue) {
                                Text(english)
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.white.opacity(0.92))
                                    .multilineTextAlignment(.leading)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 10)
                                    .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
                            }

                            Group {
                                if shouldShowRuby(for: cue.cue) {
                                    RubyHanziView(
                                        text: cue.cue,
                                        variant: chineseVariant,
                                        onDark: true,
                                        font: usesLargeCueText ? .system(size: 26, weight: .regular) : .body,
                                        apiPairs: rubyPairs(from: cue)
                                    )
                                } else {
                                    Text(hanziForDisplay(cue.cue))
                                        .font(usesLargeCueText ? .system(size: 26, weight: .regular) : .body)
                                        .foregroundStyle(.white)
                                        .multilineTextAlignment(.leading)
                                        .lineSpacing(usesLargeCueText ? 6 : 2)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        // Reserve space on the trailing edge for the dice button when visible
                        .padding(.trailing, model.segments.isEmpty ? 48 : 0)

                        if model.segments.isEmpty {
                            Button {
                                Task { await model.shuffleScenario(appModel: appModel) }
                            } label: {
                                LucideIconView(kind: .dices, size: 22, color: .white.opacity(0.75))
                                    .frame(width: 44, height: 44)
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("New situation")
                        }
                    }
                }
            } else if model.cues.isEmpty {
                Text("loading phrases…")
                    .font(.subheadline)
                    .foregroundStyle(.white.opacity(0.75))
            } else {
                VStack(spacing: 12) {
                    Text("Couldn't load phrases")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.9))
                    Button("Try again") {
                        Task { await model.shuffleScenario(appModel: appModel) }
                    }
                    .buttonStyle(.bordered)
                    .tint(.white)
                }
            }
        }
        .padding(.horizontal, 8)
        .frame(maxWidth: .infinity, minHeight: 88, alignment: .leading)
        .zIndex(2)
    }

    private var controls: some View {
        HStack {
            if model.segments.count > 0, !model.recorder.isRecording {
                Button {
                    model.redoLastSegment()
                } label: {
                    Text("undo last")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.white.opacity(0.85))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Undo last phrase")
            }

            Spacer()

            SnapchatRecordButton(
                controller: recordButton,
                isRecording: model.recorder.isRecording,
                canStart: model.canRecord,
                onStart: { model.startRecording() },
                onStop: { model.stopRecording() }
            )

            Spacer()

            if model.segments.count > 0, !model.recorder.isRecording {
                Color.clear.frame(width: 72)
            }
        }
        .padding(.bottom, 8)
    }

    private var confirmPanel: some View {
        VStack(spacing: 14) {
            Text("Keep this one?")
                .font(.subheadline.bold())
                .foregroundStyle(.white.opacity(0.92))

            HStack(spacing: 56) {
                Button {
                    model.redoSegment()
                } label: {
                    VStack(spacing: 6) {
                        LucideIconView(kind: .x, size: 20, color: .white)
                            .frame(width: 56, height: 56)
                            .background(.white.opacity(0.2))
                            .clipShape(Circle())
                        Text("Redo")
                            .font(.caption.bold())
                    }
                    .foregroundStyle(.white)
                }
                .buttonStyle(.plain)

                Button {
                    model.keepSegment()
                } label: {
                    VStack(spacing: 6) {
                        LucideIconView(kind: .check, size: 20, color: .white)
                            .frame(width: 56, height: 56)
                            .background(LOLTheme.accent)
                            .clipShape(Circle())
                        Text("Keep")
                            .font(.caption.bold())
                    }
                    .foregroundStyle(.white)
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity)
    }

    private var reviewSheet: some View {
        ZStack {
            Color.black.opacity(0.92).ignoresSafeArea()
            ScrollView {
                VStack(spacing: 20) {
                    Text("review your lesson")
                        .font(.title2.bold())
                        .foregroundStyle(.white)
                        .padding(.top, 8)

                    if let url = reviewPlayURL {
                        ClipFillPlayerRepresentable(url: url)
                            .aspectRatio(9.0 / 16.0, contentMode: .fit)
                            .frame(maxWidth: .infinity)
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }

                    ForEach(Array(model.segments.enumerated()), id: \.element.id) { index, seg in
                        Button {
                            reviewPlayIndex = index
                            reviewPlayURL = seg.fileURL
                        } label: {
                            HStack(alignment: .top, spacing: 12) {
                                Text("\(index + 1)")
                                    .font(.caption.bold())
                                    .foregroundStyle(reviewPlayIndex == index ? .black : LOLTheme.accent)
                                    .frame(width: 22, height: 22)
                                    .background(reviewPlayIndex == index ? .white : .white.opacity(0.15))
                                    .clipShape(Circle())
                                Group {
                                    if shouldShowRuby(for: seg.cue) {
                                        RubyHanziView(
                                            text: seg.cue,
                                            variant: chineseVariant,
                                            onDark: true,
                                            font: .subheadline,
                                            apiPairs: index < model.cues.count
                                                ? rubyPairs(from: model.cues[index])
                                                : nil
                                        )
                                    } else {
                                        Text(hanziForDisplay(seg.cue))
                                            .font(.subheadline)
                                            .foregroundStyle(.white)
                                    }
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                Text(reviewPlayIndex == index ? "playing" : "play")
                                    .font(.caption2)
                                    .foregroundStyle(.white.opacity(0.55))
                            }
                            .padding(12)
                            .background(reviewPlayIndex == index ? .white.opacity(0.14) : .white.opacity(0.08))
                            .clipShape(RoundedRectangle(cornerRadius: 10))
                        }
                        .buttonStyle(.plain)
                    }

                    Button {
                        Task {
                            if await model.sendLesson(appModel: appModel) {
                                withAnimation(.spring(response: 0.36, dampingFraction: 0.74)) {
                                    sentToast = true
                                }
                                try? await Task.sleep(for: .milliseconds(1650))
                                withAnimation(.easeOut(duration: 0.25)) {
                                    sentToast = false
                                }
                            }
                        }
                    } label: {
                        if model.isSending {
                            ProgressView().tint(.white)
                                .frame(maxWidth: .infinity)
                                .padding()
                        } else {
                            Text("Send to \(session.partner?.name ?? "partner")")
                                .fontWeight(.bold)
                                .frame(maxWidth: .infinity)
                                .padding()
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(LOLTheme.accent)
                    .disabled(model.isSending || model.segments.count < AppConfig.lessonPhraseCount)

                    Button("undo last") {
                        model.redoLastSegment()
                        reviewPlayURL = nil
                    }
                    .foregroundStyle(.white.opacity(0.85))

                    Button("Re-record all") {
                        model.resetAllSegments()
                    }
                    .foregroundStyle(.white.opacity(0.85))

                    Button("Keep editing") {
                        model.showReview = false
                    }
                    .foregroundStyle(.white.opacity(0.6))
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 20)
            }
        }
    }

    private var cameraStartingOverlay: some View {
        VStack(spacing: 16) {
            ProgressView()
                .tint(.white)
                .scaleEffect(1.1)
            Text(model.recorder.isConfiguring ? "Starting camera…" : "Preparing camera…")
                .font(.subheadline.weight(.medium))
                .foregroundStyle(.white.opacity(0.9))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.black.opacity(0.35))
        .allowsHitTesting(false)
    }

    private var cameraErrorOverlay: some View {
        VStack(spacing: 20) {
            Image(systemName: "video.slash")
                .font(.largeTitle)
                .foregroundStyle(.white)

            Text(model.recorder.errorMessage ?? "Camera unavailable")
                .multilineTextAlignment(.center)
                .foregroundStyle(.white.opacity(0.9))
                .padding(.horizontal, 32)

            Button {
                Task { await model.retryCamera() }
            } label: {
                Group {
                    if model.recorder.isConfiguring {
                        ProgressView().tint(.white)
                    } else {
                        Text("Try again")
                            .fontWeight(.semibold)
                    }
                }
                .frame(minWidth: 140, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(LOLTheme.accent)
            .disabled(model.recorder.isConfiguring)

            Button("Open Settings") {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url)
                }
            }
            .font(.subheadline)
            .foregroundStyle(.white.opacity(0.75))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
        .background(Color.black.opacity(0.82))
    }
}
