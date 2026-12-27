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
    @State private var sheetHeight: CGFloat = 320
    @State private var dragStartHeight: CGFloat = 0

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
        if idx < responseTranslations.count,
           let t = responseTranslations[idx],
           SharedGloss.isLikelyEnglish(t) {
            return t
        }
        if let hint = lesson.phraseEntries?[safe: idx]?.partnerLineHint?
            .trimmingCharacters(in: .whitespacesAndNewlines),
           SharedGloss.isLikelyEnglish(hint) {
            return hint
        }
        return nil
    }

    /// Couples share English for definitions — not each person's teaching language.
    private var lessonUsesEnglishGloss: Bool {
        guard let gloss = lesson.glossLang?.trimmingCharacters(in: .whitespacesAndNewlines),
              !gloss.isEmpty else {
            return true
        }
        return LanguageCatalog.normalizeLangCode(gloss) == SharedGloss.langCode
    }

    private let sharedGlossLang = SharedGloss.langCode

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
        GeometryReader { geo in
            let maxSheet = geo.size.height * 0.80
            let minSheet = max(geo.size.height * 0.22, 200)

            ZStack(alignment: .bottom) {
                if let url = videoURL, !videoUnavailable {
                    ZStack {
                        ClipFillPlayerRepresentable(url: url, isPlaying: videoIsPlaying)
                            .ignoresSafeArea()
                        if !videoIsPlaying {
                            Image(systemName: "play.fill")
                                .font(.system(size: 48, weight: .semibold))
                                .foregroundStyle(.white)
                                .shadow(color: .black.opacity(0.5), radius: 12, x: 0, y: 4)
                        }
                    }
                    .contentShape(Rectangle())
                    .onTapGesture { videoIsPlaying.toggle() }
                } else {
                    Color.black
                        .ignoresSafeArea()
                        .overlay {
                            if videoUnavailable {
                                Text("Video unavailable (recorded on desktop)")
                                    .font(.footnote)
                                    .foregroundStyle(.white.opacity(0.72))
                                    .multilineTextAlignment(.center)
                                    .padding(.horizontal, 24)
                            }
                        }
                }

                practiceBottomSheet(
                    for: drill,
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
        .ignoresSafeArea(edges: .bottom)
    }

    @ViewBuilder
    private func practiceBottomSheet(
        for drill: PracticeDrill,
        minHeight: CGFloat,
        maxHeight: CGFloat
    ) -> some View {
        VStack(spacing: 0) {
            VStack(spacing: 12) {
                sheetDragHandle
                Text("Phrase \(step + 1) of \(max(1, drills.count))")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.65))
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 4)
            }
            .padding(.horizontal, 20)
            .contentShape(Rectangle())
            .gesture(practiceSheetDragGesture(minHeight: minHeight, maxHeight: maxHeight))

            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 0) {
                    partnerPhraseBlock(for: drill)

                    Divider()
                        .padding(.vertical, 16)

                    responseSectionBlock(for: drill)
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
            .padding(.bottom, 8)
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
    }

    private func practiceSheetDragGesture(minHeight: CGFloat, maxHeight: CGFloat) -> some Gesture {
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

    @ViewBuilder
    private func partnerPhraseBlock(for drill: PracticeDrill) -> some View {
        practicePhraseSection(
            label: partnerSaidLabel,
            phrase: drill.prompt,
            breakdown: currentBreakdown,
            translation: phraseTranslation(for: drill),
            breakdownLoading: breakdownLoading
        )
    }

    @ViewBuilder
    private func responseSectionBlock(for drill: PracticeDrill) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if drill.responsePhrase != drill.prompt {
                practicePhraseSection(
                    label: "now you respond with:",
                    phrase: drill.responsePhrase,
                    breakdown: currentResponseBreakdown,
                    translation: currentResponseHint,
                    breakdownLoading: breakdownLoading
                )
            }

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
                PlayerCoordinator.shared.pauseAll()
                if currentResponseBreakdown.isEmpty {
                    Task { await loadBreakdownsIfNeeded() }
                }
                showResponsePicker = true
            }
            .buttonStyle(.borderedProminent)
            .tint(LOLTheme.accent)

            if canContinue(drill) {
                Button(step + 1 >= drills.count ? "Finish lesson" : "Next phrase →") {
                    advance()
                }
                .buttonStyle(.borderedProminent)
                .tint(LOLTheme.accent.opacity(0.85))
            }
        }
    }

    @ViewBuilder
    private func practicePhraseSection(
        label: String,
        phrase: String,
        breakdown: [WordBreakdown],
        translation: String?,
        breakdownLoading: Bool
    ) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.white.opacity(0.72))

            if let english = englishGloss(translation) {
                Text(english)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.88))
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .fixedSize(horizontal: false, vertical: true)
            } else if breakdownLoading {
                Text("Loading meaning…")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.65))
            }

            if breakdownLoading && !breakdownCanDisplay(breakdown, phrase: phrase) {
                Text("Loading vocabulary…")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.65))
            } else if breakdownCanDisplay(breakdown, phrase: phrase) {
                PhraseBreakdownInlineView(
                    phrase: phrase,
                    words: breakdown,
                    isChinese: ChineseConverter.isChineseLang(lesson.phraseLang),
                    variant: lesson.chineseVariant ?? .simplified,
                    overallTranslation: nil,
                    colorScheme: .onDark,
                    hidePhraseHeader: true,
                    englishOnTop: false
                )
                .frame(maxWidth: .infinity, alignment: .center)
            } else if ChineseConverter.isChineseLang(lesson.phraseLang) {
                RubyHanziView(
                    text: phrase,
                    variant: lesson.chineseVariant ?? .simplified,
                    onDark: true,
                    font: .title2
                )
                .frame(maxWidth: .infinity, alignment: .center)
            } else {
                Text(phrase)
                    .font(.title2.bold())
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
            }

            SpeechButton(
                phrase: phrase,
                langCode: lesson.phraseLang ?? "",
                size: 36,
                colorScheme: .onDark,
                onWillSpeak: {
                    videoIsPlaying = false
                    PlayerCoordinator.shared.pauseAll()
                }
            )
        }
    }

    private func englishGloss(_ text: String?) -> String? {
        guard SharedGloss.isLikelyEnglish(text) else { return nil }
        return text?.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Show inline breakdown when fully useful or when we have partial glosses to tap.
    private func breakdownCanDisplay(_ words: [WordBreakdown], phrase: String) -> Bool {
        if breakdownIsUseful(words, phrase: phrase) { return true }
        guard !words.isEmpty else { return false }
        let glossed = words.filter {
            !$0.gloss.trimmingCharacters(in: .whitespaces).isEmpty
        }.count
        return glossed >= max(1, words.count / 2)
    }

    private func phraseTranslation(for drill: PracticeDrill) -> String? {
        let idx = drill.phraseIndex
        if idx < partnerTranslations.count,
           let t = partnerTranslations[idx],
           SharedGloss.isLikelyEnglish(t) {
            return t
        }
        if let translations = lesson.translations,
           idx < translations.count,
           SharedGloss.isLikelyEnglish(translations[idx]) {
            return translations[idx]
        }
        if let entries = lesson.phraseEntries,
           idx < entries.count,
           SharedGloss.isLikelyEnglish(entries[idx].translation) {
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
        breakdownIsUseful(words, phrase: nil)
    }

    /// A useful breakdown has real glosses, pronunciation for non-Latin script,
    /// and is not just the whole phrase repeated once with empty cues.
    private func breakdownIsUseful(_ words: [WordBreakdown], phrase: String?) -> Bool {
        guard !words.isEmpty else { return false }
        let needsRomaji = words.contains { Self.needsPronunciationCue($0.hanzi) }
        let usefulCount = words.filter { w in
            let gloss = w.gloss.trimmingCharacters(in: .whitespaces)
            guard !gloss.isEmpty else { return false }
            let allCJK = gloss.unicodeScalars.allSatisfy {
                (0x4E00...0x9FFF).contains($0.value)
                || (0x3400...0x4DBF).contains($0.value)
                || (0xF900...0xFAFF).contains($0.value)
            }
            if allCJK && w.hanzi.contains(gloss) { return false }
            if Self.needsPronunciationCue(w.hanzi)
                && w.pinyin.trimmingCharacters(in: .whitespaces).isEmpty {
                return false
            }
            return true
        }.count
        guard usefulCount == words.count else { return false }

        // Reject "whole phrase as one token" fallbacks — they look like the
        // phrase shown twice with no definitions.
        if words.count == 1, let phrase {
            let only = words[0].hanzi
                .trimmingCharacters(in: .whitespacesAndNewlines)
            let target = phrase.trimmingCharacters(in: .whitespacesAndNewlines)
            if only == target { return false }
        }

        if needsRomaji {
            return words.allSatisfy {
                !$0.pinyin.trimmingCharacters(in: .whitespaces).isEmpty
            }
        }
        return true
    }

    private static func needsPronunciationCue(_ text: String) -> Bool {
        text.unicodeScalars.contains { scalar in
            let v = scalar.value
            // CJK, Hiragana, Katakana, Hangul, Arabic, Devanagari, Thai, Hebrew…
            // Cyrillic is phonetic — glosses alone are enough without romanization.
            return (0x3040...0x30FF).contains(v) // kana
                || (0x4E00...0x9FFF).contains(v) // CJK
                || (0x3400...0x4DBF).contains(v)
                || (0xAC00...0xD7AF).contains(v) // Hangul
                || (0x0600...0x06FF).contains(v) // Arabic
                || (0x0900...0x097F).contains(v) // Devanagari
                || (0x0E00...0x0E7F).contains(v) // Thai
                || (0x0590...0x05FF).contains(v) // Hebrew
        }
    }

    private var partnerSaidLabel: String {
        if let name = store.partner?.name
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .split(separator: " ")
            .first {
            return "\(name) said:"
        }
        return "Your partner said:"
    }

    private func loadBreakdownsIfNeeded() async {
        let entries = PracticeEngine.senderEntries(for: lesson)
        let builtDrills = PracticeEngine.buildDrills(for: lesson)

        // Only use the cache if EVERY word in EVERY breakdown has a real gloss
        // (+ pronunciation for Japanese/Chinese/etc). Bare whole-phrase tokens
        // are treated as stale so we re-fetch instead of showing the phrase twice.
        let cachedBreakdowns = entries.compactMap(\.breakdown)
        let cacheComplete = cachedBreakdowns.count == entries.count
            && zip(cachedBreakdowns, entries).allSatisfy { words, entry in
                breakdownIsUseful(words, phrase: entry.text)
            }

        if cacheComplete {
            breakdowns = cachedBreakdowns
            await ensureEnglishPartnerTranslations(phrases: entries.map(\.text))
        } else {
            breakdownLoading = true
            defer { breakdownLoading = false }
            do {
                let phrases = entries.map(\.text)
                let result = try await api.fetchPhraseBreakdown(
                    phrases: phrases,
                    spokenLang: lesson.phraseLang ?? appModel.spokenLanguageCode(),
                    learnerNative: sharedGlossLang,
                    chineseVariant: lesson.chineseVariant
                )
                breakdowns = result.breakdowns
                if !result.phraseTranslations.isEmpty {
                    partnerTranslations = result.phraseTranslations
                } else {
                    await ensureEnglishPartnerTranslations(phrases: phrases)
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
                await ensureEnglishPartnerTranslations(phrases: entries.map(\.text))
            }
        }

        // Fetch response breakdowns. Re-fetch if: empty, any word missing gloss,
        // OR the previous result came from the static fallback (not AI).
        let responsePhrases = builtDrills.map(\.responsePhrase)
        let promptPhrases = builtDrills.map(\.prompt)
        let hasDistinctResponse = zip(responsePhrases, promptPhrases).contains { $0 != $1 }
        let responseCacheStale = responseBreakdowns.isEmpty
            || zip(responseBreakdowns, responsePhrases).contains { words, phrase in
                !breakdownIsUseful(words, phrase: phrase)
            }
        if hasDistinctResponse && responseCacheStale {
            do {
                let result = try await api.fetchPhraseBreakdown(
                    phrases: responsePhrases,
                    spokenLang: lesson.phraseLang ?? appModel.spokenLanguageCode(),
                    learnerNative: sharedGlossLang,
                    chineseVariant: lesson.chineseVariant
                )
                if !result.breakdowns.isEmpty { responseBreakdowns = result.breakdowns }
                if !result.phraseTranslations.isEmpty {
                    responseTranslations = result.phraseTranslations
                } else {
                    responseTranslations = builtDrills.map { drill in
                        let hint = lesson.phraseEntries?[safe: drill.phraseIndex]?.partnerLineHint
                        return SharedGloss.isLikelyEnglish(hint) ? hint : nil
                    }
                }
            } catch {
                responseTranslations = builtDrills.map { drill in
                    let hint = lesson.phraseEntries?[safe: drill.phraseIndex]?.partnerLineHint
                    return SharedGloss.isLikelyEnglish(hint) ? hint : nil
                }
            }
        } else if hasDistinctResponse {
            await ensureEnglishResponseTranslations(phrases: responsePhrases, drills: builtDrills)
        }
    }

    private func ensureEnglishPartnerTranslations(phrases: [String]) async {
        if partnerTranslations.count == phrases.count,
           partnerTranslations.allSatisfy({ SharedGloss.isLikelyEnglish($0) }) {
            return
        }
        if let ts = lesson.translations, ts.count == phrases.count, ts.allSatisfy(SharedGloss.isLikelyEnglish) {
            partnerTranslations = ts.map { Optional($0) }
            return
        }
        if let pe = lesson.phraseEntries, pe.count == phrases.count {
            let fromEntries = pe.map(\.translation)
            if fromEntries.allSatisfy({ SharedGloss.isLikelyEnglish($0) }) {
                partnerTranslations = fromEntries
                return
            }
        }
        do {
            let translated = try await api.translatePhrases(
                phrases: phrases,
                from: lesson.phraseLang ?? appModel.spokenLanguageCode(),
                to: sharedGlossLang
            )
            if translated.count == phrases.count {
                partnerTranslations = translated.map { Optional($0) }
            }
        } catch {
            // Non-fatal — inline word glosses still show.
        }
    }

    private func ensureEnglishResponseTranslations(phrases: [String], drills: [PracticeDrill]) async {
        if responseTranslations.count == phrases.count,
           responseTranslations.allSatisfy({ SharedGloss.isLikelyEnglish($0) }) {
            return
        }
        do {
            let translated = try await api.translatePhrases(
                phrases: phrases,
                from: lesson.phraseLang ?? appModel.spokenLanguageCode(),
                to: sharedGlossLang
            )
            if translated.count == phrases.count {
                responseTranslations = translated.map { Optional($0) }
            }
        } catch {
            responseTranslations = drills.map { drill in
                let hint = lesson.phraseEntries?[safe: drill.phraseIndex]?.partnerLineHint
                return SharedGloss.isLikelyEnglish(hint) ? hint : nil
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
                    to: sharedGlossLang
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
