import SwiftUI

struct PracticeView: View {
    let lesson: Lesson
    @EnvironmentObject private var appModel: AppViewModel
    @Environment(\.dismiss) private var dismiss

    @State private var drills: [PracticeDrill] = []
    @State private var step = 0
    @State private var completed = false
    @State private var videoUnavailable = false
    @State private var videoURL: URL?
    @State private var videoIsPlaying = true
    @State private var breakdowns: [[WordBreakdown]] = []
    @State private var responseBreakdowns: [[WordBreakdown]] = []
    /// AI-generated full English translations for each partner phrase.
    @State private var partnerTranslations: [String?] = []
    /// AI-generated full English translations for each response phrase.
    @State private var responseTranslations: [String?] = []
    @State private var breakdownLoading = false
    @State private var recordedPhrases: Set<Int> = []
    @State private var responsePreviewURL: URL?
    @State private var showResponsePicker = false

    private let api = APIClient()
    private let store = SessionStore.shared

    private var currentDrill: PracticeDrill? {
        guard !drills.isEmpty else { return nil }
        return drills[min(step, drills.count - 1)]
    }

    private var currentBreakdown: [WordBreakdown] {
        guard let drill = currentDrill else { return [] }
        if drill.phraseIndex < breakdowns.count {
            return breakdowns[drill.phraseIndex]
        }
        return lesson.phraseEntries?[safe: drill.phraseIndex]?.breakdown ?? []
    }

    private var currentResponseBreakdown: [WordBreakdown] {
        guard let drill = currentDrill else { return [] }
        if drill.phraseIndex < responseBreakdowns.count {
            return responseBreakdowns[drill.phraseIndex]
        }
        return []
    }

    private var currentResponseHint: String? {
        guard let drill = currentDrill else { return nil }
        let idx = drill.phraseIndex
        // Prefer AI-generated full translation; fall back to partnerLineHint from cue data.
        if idx < responseTranslations.count, let t = responseTranslations[idx], !t.isEmpty {
            return t
        }
        return lesson.phraseEntries?[safe: idx]?.partnerLineHint
    }

    var body: some View {
        ZStack {
            LOLTheme.background.ignoresSafeArea()

            if completed {
                completionView
            } else if drills.isEmpty {
                ProgressView("Loading drills…")
            } else if let drill = currentDrill {
                drillView(for: drill)
            }
        }
        .navigationTitle(lesson.topicLabel)
        .navigationBarTitleDisplayMode(.inline)
        .task {
            drills = PracticeEngine.buildDrills(for: lesson)
            step = store.lessonProgress(lesson.id)
            await loadBreakdownsIfNeeded()
            if let drill = currentDrill {
                loadVideoIfNeeded(drill)
            }
        }
        .onChange(of: step) { _, _ in
            videoUnavailable = false
            videoURL = nil
            responsePreviewURL = nil
            if let drill = currentDrill {
                loadVideoIfNeeded(drill)
            }
        }
        .sheet(isPresented: $showResponsePicker, onDismiss: {
            // Only resume the partner video if there's no response preview playing
            // alongside it — otherwise both videos would overlap audio.
            if responsePreviewURL == nil {
                videoIsPlaying = true
            }
        }) {
            if let drill = currentDrill {
                PracticeRecordResponseView(
                    responsePhrase: drill.responsePhrase,
                    phraseHint: currentResponseHint,
                    breakdown: currentResponseBreakdown,
                    isChinese: ChineseConverter.isChineseLang(lesson.phraseLang),
                    chineseVariant: lesson.chineseVariant ?? .simplified,
                    langCode: lesson.phraseLang ?? ""
                ) { url in
                    responsePreviewURL = url
                    recordedPhrases.insert(drill.phraseIndex)
                }
            }
        }
        .onChange(of: responsePreviewURL) { _, newURL in
            guard newURL != nil, let drill = currentDrill else { return }
            // Auto-advance to the next phrase ~0.6 s after the sheet dismisses
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                if canContinue(drill) { advance() }
            }
        }
    }

    private func drillView(for drill: PracticeDrill) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                // Progress bar
                ProgressView(value: Double(step + 1), total: Double(max(1, drills.count)))
                    .tint(LOLTheme.accent)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 16)

                // Partner video
                if let url = videoURL, !videoUnavailable {
                    ZStack {
                        ClipFillPlayerRepresentable(url: url, isPlaying: videoIsPlaying)
                            .aspectRatio(9.0 / 16.0, contentMode: .fit)
                            .frame(maxWidth: .infinity)
                        if !videoIsPlaying {
                            Image(systemName: "play.fill")
                                .font(.system(size: 48, weight: .semibold))
                                .foregroundStyle(.white)
                                .shadow(color: .black.opacity(0.5), radius: 12, x: 0, y: 4)
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .contentShape(RoundedRectangle(cornerRadius: 12))
                    .onTapGesture { videoIsPlaying.toggle() }
                    .padding(.bottom, 20)
                } else if videoUnavailable {
                    Text("Video unavailable (recorded on desktop)")
                        .font(.footnote)
                        .foregroundStyle(LOLTheme.textSecondary)
                        .padding(.horizontal, 16)
                        .padding(.bottom, 20)
                }

                // ── Partner phrase ─────────────────────────────────────────
                partnerPhraseBlock(for: drill)
                    .padding(.horizontal, 16)

                Divider()
                    .padding(.vertical, 20)
                    .padding(.horizontal, 16)

                // ── Your response ──────────────────────────────────────────
                responseSectionBlock(for: drill)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 32)
            }
            .padding(.top, 16)
        }
    }

    @ViewBuilder
    private func partnerPhraseBlock(for drill: PracticeDrill) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            if breakdownLoading && currentBreakdown.isEmpty {
                Text("Loading…")
                    .font(.caption)
                    .foregroundStyle(LOLTheme.textSecondary)
            } else if !currentBreakdown.isEmpty {
                PhraseBreakdownListView(
                    phrase: drill.prompt,
                    words: currentBreakdown,
                    isChinese: ChineseConverter.isChineseLang(lesson.phraseLang),
                    variant: lesson.chineseVariant ?? .simplified,
                    overallTranslation: phraseTranslation(for: drill),
                    colorScheme: .onLight
                )
            } else if ChineseConverter.isChineseLang(lesson.phraseLang) {
                RubyHanziView(
                    text: drill.prompt,
                    variant: lesson.chineseVariant ?? .simplified,
                    onDark: false,
                    font: .title2
                )
                if let translation = phraseTranslation(for: drill) {
                    Text(translation)
                        .font(.subheadline)
                        .foregroundStyle(LOLTheme.textSecondary)
                }
            } else {
                Text(drill.prompt)
                    .font(.title2.bold())
                    .foregroundStyle(LOLTheme.textPrimary)
                if let translation = phraseTranslation(for: drill) {
                    Text(translation)
                        .font(.subheadline)
                        .foregroundStyle(LOLTheme.textSecondary)
                }
            }

            // Hear the partner's phrase spoken in their language.
            SpeechButton(
                phrase: drill.prompt,
                langCode: lesson.phraseLang ?? "",
                size: 36,
                colorScheme: .onLight
            )
        }
    }

    @ViewBuilder
    private func responseSectionBlock(for drill: PracticeDrill) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Your response")
                .font(.caption.weight(.semibold))
                .foregroundStyle(LOLTheme.textSecondary)
                .textCase(.uppercase)
                .kerning(0.5)

            if drill.responsePhrase != drill.prompt {
                if !currentResponseBreakdown.isEmpty {
                    // Full phrase + translation on a backdrop, word list below.
                    PhraseBreakdownListView(
                        phrase: drill.responsePhrase,
                        words: currentResponseBreakdown,
                        isChinese: ChineseConverter.isChineseLang(lesson.phraseLang),
                        variant: lesson.chineseVariant ?? .simplified,
                        overallTranslation: currentResponseHint,
                        colorScheme: .onLight
                    )
                } else {
                    // Fallback: plain phrase + hint while breakdown loads.
                    Text(drill.responsePhrase)
                        .font(.title3.weight(.bold))
                        .foregroundStyle(LOLTheme.textPrimary)
                        .fixedSize(horizontal: false, vertical: true)
                    if let hint = currentResponseHint, !hint.isEmpty {
                        Text(hint)
                            .font(.subheadline)
                            .foregroundStyle(LOLTheme.textSecondary)
                    }
                    if breakdownLoading {
                        Text("Loading breakdown…")
                            .font(.caption)
                            .foregroundStyle(LOLTheme.textSecondary)
                    }
                }

                // Hear how the response phrase sounds before recording.
                SpeechButton(
                    phrase: drill.responsePhrase,
                    langCode: lesson.phraseLang ?? "",
                    size: 36,
                    colorScheme: .onLight
                )
            }

            // Saved response preview
            if let url = responsePreviewURL {
                ClipFillPlayerRepresentable(url: url)
                    .aspectRatio(9.0 / 16.0, contentMode: .fit)
                    .frame(maxWidth: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .padding(.top, 4)
                Text("Response saved ✓")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.green)
            }

            Button(recordedPhrases.contains(drill.phraseIndex) ? "Re-record response" : "Record your response") {
                videoIsPlaying = false
                if currentResponseBreakdown.isEmpty {
                    Task { await loadBreakdownsIfNeeded() }
                }
                showResponsePicker = true
            }
            .buttonStyle(.borderedProminent)
            .tint(LOLTheme.accent)

            Button(step + 1 >= drills.count ? "Finish lesson" : "Next phrase →") {
                advance()
            }
            .buttonStyle(.bordered)
            .tint(LOLTheme.accent)
            .disabled(!canContinue(drill))
        }
    }

    private func phraseTranslation(for drill: PracticeDrill) -> String? {
        let idx = drill.phraseIndex
        // Prefer AI-generated full translation fetched alongside breakdown.
        if idx < partnerTranslations.count, let t = partnerTranslations[idx], !t.isEmpty {
            return t
        }
        if let translations = lesson.translations, idx < translations.count {
            return translations[idx]
        }
        if let entries = lesson.phraseEntries, idx < entries.count {
            return entries[idx].translation
        }
        return nil
    }

    private func canContinue(_ drill: PracticeDrill) -> Bool {
        recordedPhrases.contains(drill.phraseIndex) || responsePreviewURL != nil
    }

    private func advance() {
        store.setLessonProgress(step + 1, lessonId: lesson.id)
        if step + 1 >= drills.count {
            Task { await markComplete() }
            completed = true
        } else {
            step += 1
            videoIsPlaying = true
        }
    }

    private func loadVideoIfNeeded(_ drill: PracticeDrill) {
        let segments = lesson.segments ?? []
        let phraseIndex = drill.phraseIndex
        let index: Int
        if segments.count == lesson.phrases.count {
            index = min(phraseIndex, segments.count - 1)
        } else if !segments.isEmpty {
            index = min(phraseIndex, segments.count - 1)
        } else {
            index = 0
        }

        let segment = segments[safe: index]
        let rawBase64 = segment?.videoBase64 ?? lesson.videoDataUrl ?? ""
        let mime = segment?.videoMime ?? ""

        if rawBase64.isEmpty {
            videoURL = nil
            videoUnavailable = true
            return
        }

        // WebM is not supported on iOS
        if mime.contains("webm") || rawBase64.contains("video/webm") {
            videoURL = nil
            videoUnavailable = true
            return
        }

        // Strip the data URL prefix (data:video/mp4;base64,...)
        let pureBase64: String
        if let commaIdx = rawBase64.firstIndex(of: ",") {
            pureBase64 = String(rawBase64[rawBase64.index(after: commaIdx)...])
        } else {
            pureBase64 = rawBase64
        }

        guard let data = Data(base64Encoded: pureBase64, options: .ignoreUnknownCharacters),
              !data.isEmpty else {
            videoURL = nil
            videoUnavailable = true
            return
        }

        let ext = (mime.contains("mp4") || rawBase64.contains("video/mp4")) ? "mp4" : "mov"
        let tmpURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("lesson_\(lesson.id)_seg\(index)")
            .appendingPathExtension(ext)

        do {
            try data.write(to: tmpURL, options: Data.WritingOptions.atomic)
            videoUnavailable = false
            videoURL = tmpURL
        } catch {
            videoURL = nil
            videoUnavailable = true
        }
    }

    /// True when every word in the breakdown has a real English gloss.
    /// A gloss that just repeats the hanzi (static-fallback artifact) counts as
    /// missing — those cached breakdowns produce merged segments with wrong
    /// definitions, so we must re-fetch them.
    private func breakdownIsComplete(_ words: [WordBreakdown]) -> Bool {
        guard !words.isEmpty else { return false }
        return words.allSatisfy { w in
            let gloss = w.gloss.trimmingCharacters(in: .whitespaces)
            guard !gloss.isEmpty else { return false }
            let allCJK = gloss.unicodeScalars.allSatisfy {
                (0x4E00...0x9FFF).contains($0.value)
                || (0x3400...0x4DBF).contains($0.value)
                || (0xF900...0xFAFF).contains($0.value)
            }
            if allCJK && w.hanzi.contains(gloss) { return false }
            return true
        }
    }

    private func loadBreakdownsIfNeeded() async {
        let entries = PracticeEngine.senderEntries(for: lesson)
        let builtDrills = PracticeEngine.buildDrills(for: lesson)

        // Only use the cache if EVERY word in EVERY breakdown has an English gloss.
        // If any gloss is empty the cached data came from the static-fallback path
        // (AI call failed) and we must re-fetch with the AI.
        let cachedBreakdowns = entries.compactMap(\.breakdown)
        let cacheComplete = cachedBreakdowns.count == entries.count
            && cachedBreakdowns.allSatisfy { breakdownIsComplete($0) }

        if cacheComplete {
            breakdowns = cachedBreakdowns
            // Populate translations from lesson data since we skip the API call.
            if partnerTranslations.allSatisfy({ $0 == nil || ($0?.isEmpty == true) }) {
                if let ts = lesson.translations, !ts.isEmpty {
                    partnerTranslations = ts.map { Optional($0) }
                } else if let pe = lesson.phraseEntries, !pe.isEmpty {
                    partnerTranslations = pe.map { $0.translation }
                }
            }
        } else {
            breakdownLoading = true
            defer { breakdownLoading = false }
            do {
                let phrases = entries.map(\.text)
                let result = try await api.fetchPhraseBreakdown(
                    phrases: phrases,
                    spokenLang: lesson.phraseLang ?? appModel.spokenLanguageCode(),
                    learnerNative: lesson.glossLang ?? appModel.nativeLanguageCode(),
                    chineseVariant: lesson.chineseVariant
                )
                breakdowns = result.breakdowns
                if !result.phraseTranslations.isEmpty {
                    partnerTranslations = result.phraseTranslations
                }
                // Only persist AI-quality breakdowns so we don't cache static
                // fallback glosses that are decontextualized (e.g. "у" → "at/by").
                if result.fromAI {
                    // Persist breakdowns.
                    let phraseEntries = entries.enumerated().map { i, entry in
                        var e = entry
                        if i < result.breakdowns.count { e.breakdown = result.breakdowns[i] }
                        return e
                    }
                    _ = try? await api.patchLesson(id: lesson.id, fields: [
                        "phraseEntries": phraseEntries.map { entry in
                            var dict: [String: Any] = ["text": entry.text]
                            if let breakdown = entry.breakdown {
                                dict["breakdown"] = breakdown.map { ["gloss": $0.gloss, "hanzi": $0.hanzi, "pinyin": $0.pinyin] }
                            }
                            return dict
                        }
                    ])
                    // Persist translations so the next visit (cached breakdown) also shows them.
                    let validTranslations = result.phraseTranslations.compactMap { $0 }.filter { !$0.isEmpty }
                    if validTranslations.count == phrases.count {
                        _ = try? await api.patchLesson(id: lesson.id, fields: ["translations": validTranslations])
                    }
                }
            } catch {
                // Non-fatal — fall back to lesson.translations if available.
                if let ts = lesson.translations, !ts.isEmpty {
                    partnerTranslations = ts.map { Optional($0) }
                } else if let pe = lesson.phraseEntries, !pe.isEmpty {
                    partnerTranslations = pe.map { $0.translation }
                }
            }
        }

        // Fetch response breakdowns. Re-fetch if: empty, any word missing gloss,
        // OR the previous result came from the static fallback (not AI).
        let responsePhrases = builtDrills.map(\.responsePhrase)
        let promptPhrases = builtDrills.map(\.prompt)
        let hasDistinctResponse = zip(responsePhrases, promptPhrases).contains { $0 != $1 }
        let responseCacheStale = responseBreakdowns.isEmpty
            || responseBreakdowns.contains { !breakdownIsComplete($0) }
        if hasDistinctResponse && responseCacheStale {
            do {
                let result = try await api.fetchPhraseBreakdown(
                    phrases: responsePhrases,
                    spokenLang: lesson.phraseLang ?? appModel.spokenLanguageCode(),
                    learnerNative: lesson.glossLang ?? appModel.nativeLanguageCode(),
                    chineseVariant: lesson.chineseVariant
                )
                if !result.breakdowns.isEmpty { responseBreakdowns = result.breakdowns }
                if !result.phraseTranslations.isEmpty {
                    responseTranslations = result.phraseTranslations
                } else {
                    // Fall back to partnerLineHint from the phrase entries when AI has no translation.
                    responseTranslations = builtDrills.map { drill in
                        lesson.phraseEntries?[safe: drill.phraseIndex]?.partnerLineHint
                    }
                }
            } catch {
                // Non-fatal — populate from stored hints if available.
                responseTranslations = builtDrills.map { drill in
                    lesson.phraseEntries?[safe: drill.phraseIndex]?.partnerLineHint
                }
            }
        }
    }

    private var completionView: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Great work!")
                    .font(.title.bold())

                ForEach(Array(lesson.phrases.enumerated()), id: \.offset) { index, phrase in
                    phraseSummaryCard(phrase: phrase, index: index)
                }

                Button("Done") { dismiss() }
                    .buttonStyle(.borderedProminent)
                    .tint(LOLTheme.accent)
                    .frame(maxWidth: .infinity)
            }
            .padding()
        }
    }

    private func phraseSummaryCard(phrase: String, index: Int) -> some View {
        // Build romanized pronunciation by joining the pinyin of each word segment.
        let pronunciation: String = {
            guard index < breakdowns.count else { return "" }
            return breakdowns[index]
                .map(\.pinyin)
                .filter { !$0.isEmpty }
                .joined(separator: " ")
        }()
        // Full English translation — prefer the AI-fetched one, then lesson store.
        let translation: String? = {
            if index < partnerTranslations.count,
               let t = partnerTranslations[index], !t.isEmpty { return t }
            if let ts = lesson.translations, index < ts.count { return ts[index] }
            if let entries = lesson.phraseEntries, index < entries.count {
                return entries[index].translation
            }
            return nil
        }()
        return VStack(alignment: .leading, spacing: 5) {
            Text(phrase)
                .font(.headline)
                .foregroundStyle(LOLTheme.textPrimary)
            if !pronunciation.isEmpty {
                Text(pronunciation)
                    .font(.subheadline.italic())
                    .foregroundStyle(LOLTheme.textSecondary)
            }
            if let translation {
                Text(translation)
                    .font(.subheadline)
                    .foregroundStyle(Color(red: 0.36, green: 0.30, blue: 0.54))
            }
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LOLTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }

    private func markComplete() async {
        guard !appModel.isAuthor(of: lesson) else { return }
        do {
            _ = try await api.patchLesson(id: lesson.id, fields: [
                "practicedAt": ISO8601DateFormatter().string(from: Date()),
                "practiceProgress": 100,
            ])
            await appModel.refreshLessons()

            if lesson.translations == nil || lesson.translations?.isEmpty == true {
                let translations = try await api.translatePhrases(
                    phrases: lesson.phrases,
                    from: lesson.phraseLang ?? "en",
                    to: lesson.glossLang ?? store.currentMember?.speaks ?? "en"
                )
                _ = try await api.patchLesson(id: lesson.id, fields: ["translations": translations])
            }
        } catch {
            // Non-fatal
        }
    }
}

enum PracticeDrillType {
    case speak
}

struct PracticeDrill {
    let type: PracticeDrillType
    /// What the partner said on camera (sender prompt).
    let prompt: String
    /// What the practicing partner should say back.
    let responsePhrase: String
    let title: String
    let phraseIndex: Int
    var promptContext: String?

    var answer: String { prompt }
}

enum PracticeEngine {
    static func entries(for lesson: Lesson) -> [PhraseEntry] {
        let source = lesson.phrases.isEmpty ? lesson.script : lesson.phrases
        let raw: [PhraseEntry]
        if let phraseEntries = lesson.phraseEntries, !phraseEntries.isEmpty {
            raw = phraseEntries
        } else {
            raw = source.enumerated().map { i, text in
                let turnRole = lesson.conversationRoles?[safe: i]
                    ?? (i % 2 == 0 ? ConversationRole.teacher : .learner)
                return PhraseEntry(
                    text: text,
                    startMs: nil,
                    endMs: nil,
                    sourceCue: nil,
                    translation: nil,
                    breakdown: nil,
                    chineseVariant: nil,
                    turnRole: turnRole,
                    promptContext: turnRole == .learner && i > 0 ? source[i - 1] : nil,
                    partnerLine: nil
                )
            }
        }
        return raw.enumerated().map { i, entry in
            let turnRole = entry.turnRole
                ?? lesson.conversationRoles?[safe: i]
                ?? (i % 2 == 0 ? ConversationRole.teacher : .learner)
            let prev = i > 0 ? raw[i - 1].text : nil
            return PhraseEntry(
                text: entry.text,
                startMs: entry.startMs,
                endMs: entry.endMs,
                sourceCue: entry.sourceCue,
                translation: entry.translation,
                breakdown: entry.breakdown,
                chineseVariant: entry.chineseVariant,
                turnRole: turnRole,
                promptContext: entry.promptContext ?? (turnRole == .learner ? prev : nil),
                partnerLine: entry.partnerLine
            )
        }
    }

    static func senderEntries(for lesson: Lesson) -> [PhraseEntry] {
        let all = entries(for: lesson)
        let senderOnly = all.filter { $0.turnRole != .learner }
        let pick: [PhraseEntry]
        if senderOnly.count >= min(4, all.count) {
            pick = Array(senderOnly.prefix(4))
        } else {
            pick = stride(from: 0, to: all.count, by: 2).prefix(4).map { all[$0] }
        }

        return pick.map { entry in
            if let line = entry.partnerLine?.trimmingCharacters(in: .whitespacesAndNewlines),
               !line.isEmpty {
                return entry
            }
            guard let idx = all.firstIndex(of: entry) else { return entry }
            let next = all[safe: idx + 1]
            if next?.turnRole == .learner, let text = next?.text {
                var copy = entry
                copy.partnerLine = text
                return copy
            }
            return entry
        }
    }

    static func buildDrills(for lesson: Lesson) -> [PracticeDrill] {
        let entries = senderEntries(for: lesson)
        return entries.enumerated().map { index, entry in
            let response = entry.partnerLine?.trimmingCharacters(in: .whitespacesAndNewlines)
            let responsePhrase = (response?.isEmpty == false) ? response! : entry.text
            return PracticeDrill(
                type: .speak,
                prompt: entry.text,
                responsePhrase: responsePhrase,
                title: "Phrase \(index + 1) of \(entries.count)",
                phraseIndex: index,
                promptContext: entry.promptContext
            )
        }
    }

    static func segmentURL(for lesson: Lesson, phraseIndex: Int) -> URL? {
        let segments = lesson.segments ?? []
        let index: Int
        if segments.count == lesson.phrases.count {
            index = min(phraseIndex, segments.count - 1)
        } else if !segments.isEmpty {
            index = min(phraseIndex, segments.count - 1)
        } else {
            index = 0
        }

        let base64 = segments[safe: index]?.videoBase64 ?? lesson.videoDataUrl
        let mime = segments[safe: index]?.videoMime ?? ""
        if mime.contains("webm") || (base64?.contains("video/webm") == true) {
            return nil
        }

        return URL(
            string: "/api/lessons/\(lesson.id)/video?segment=\(index)",
            relativeTo: AppConfig.resolvedAPIBase
        )
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
