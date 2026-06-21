import SwiftUI
import AVKit

struct PracticeView: View {
    let lesson: Lesson
    @EnvironmentObject private var appModel: AppViewModel
    @Environment(\.dismiss) private var dismiss

    @State private var drills: [PracticeDrill] = []
    @State private var step = 0
    @State private var completed = false
    @State private var feedback: String?
    @State private var typedAnswer = ""
    @State private var player: AVPlayer?
    @State private var breakdowns: [[WordBreakdown]] = []
    @State private var breakdownLoading = false
    @State private var activeWordIdx: Int?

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
            feedback = nil
            typedAnswer = ""
            activeWordIdx = nil
            if let drill = currentDrill {
                loadVideoIfNeeded(drill)
            }
        }
    }

    private func drillView(for drill: PracticeDrill) -> some View {
        ScrollView {
            VStack(spacing: 20) {
                ProgressView(value: Double(step), total: Double(max(1, drills.count)))
                    .tint(LOLTheme.accent)
                    .padding(.horizontal)

                Text(drill.title)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(LOLTheme.textSecondary)

                if let player {
                    VideoPlayer(player: player)
                        .frame(height: 180)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .padding(.horizontal)
                }

                phraseBlock(for: drill)

                drillInput(for: drill)

                if let feedback {
                    Text(feedback)
                        .font(.subheadline)
                        .foregroundStyle(feedback.contains("Nice") || feedback.contains("Great") ? .green : .red)
                }

                Button(drill.type == .learn ? "Continue" : "Check") { check(drill) }
                    .buttonStyle(.borderedProminent)
                    .tint(LOLTheme.accent)
                    .disabled(!canCheck(drill))
            }
            .padding(.top, 16)
            .padding(.bottom, 32)
        }
    }

    @ViewBuilder
    private func phraseBlock(for drill: PracticeDrill) -> some View {
        VStack(spacing: 12) {
            if drill.type == .respond, let prompt = drill.promptContext, !prompt.isEmpty {
                Text("They said:")
                    .font(.caption)
                    .foregroundStyle(LOLTheme.textSecondary)
                Text(prompt)
                    .font(.subheadline)
                    .multilineTextAlignment(.center)
                    .foregroundStyle(LOLTheme.textPrimary)
            }

            if breakdownLoading && currentBreakdown.isEmpty {
                Text("Loading word breakdown…")
                    .font(.caption)
                    .foregroundStyle(LOLTheme.textSecondary)
            } else if !currentBreakdown.isEmpty {
                inlineBreakdownPhrase(words: currentBreakdown, phrase: drill.answer)
            } else if ChineseConverter.isChineseLang(lesson.phraseLang) {
                RubyHanziView(
                    text: drill.answer,
                    variant: lesson.chineseVariant ?? .simplified,
                    onDark: false,
                    font: .title2
                )
                .padding(.horizontal)
            } else {
                Text(drill.answer)
                    .font(.title2.bold())
                    .multilineTextAlignment(.center)
                    .padding(.horizontal)
            }
        }
    }

    private func inlineBreakdownPhrase(words: [WordBreakdown], phrase: String) -> some View {
        let segments = BreakdownAlign.prepare(phrase: phrase, words: words)
        return RubyFlowLayout(spacing: 8, lineSpacing: 14) {
            ForEach(Array(segments.enumerated()), id: \.offset) { idx, word in
                Button {
                    activeWordIdx = activeWordIdx == idx ? nil : idx
                } label: {
                    segmentRubyView(word: word, active: activeWordIdx == idx)
                        .padding(.bottom, 6)
                        .overlay(alignment: .bottom) {
                            Rectangle()
                                .frame(height: 2)
                                .foregroundStyle(
                                    activeWordIdx == idx
                                        ? Color(red: 0.49, green: 0.23, blue: 0.93)
                                        : Color.gray.opacity(0.35)
                                )
                                .offset(y: 4)
                        }
                }
                .buttonStyle(.plain)
                .overlay(alignment: .top) {
                    if activeWordIdx == idx {
                        Text(word.gloss)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(Color(red: 0.49, green: 0.23, blue: 0.93))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                            .shadow(color: .black.opacity(0.08), radius: 4, y: 2)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: 200)
                            .offset(y: segmentHeight + 14)
                            .allowsHitTesting(false)
                    }
                }
            }
        }
        .padding(.horizontal)
        .padding(.bottom, 48)
    }

    private var segmentHeight: CGFloat { 54 }

    @ViewBuilder
    private func segmentRubyView(word: WordBreakdown, active: Bool) -> some View {
        let pairs = PinyinHelper.rubyPairs(forDisplay: word.hanzi, wordPinyin: word.pinyin)
        HStack(alignment: .bottom, spacing: 2) {
            ForEach(Array(pairs.enumerated()), id: \.offset) { _, pair in
                VStack(spacing: 4) {
                    Text(pair.py.isEmpty ? " " : pair.py)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(active ? Color(red: 0.49, green: 0.23, blue: 0.93) : LOLTheme.textSecondary)
                        .frame(height: 14)
                    Text(pair.char)
                        .font(.system(size: 36, weight: .regular))
                        .foregroundStyle(active ? Color(red: 0.49, green: 0.23, blue: 0.93) : LOLTheme.textPrimary)
                }
            }
        }
    }

    @ViewBuilder
    private func drillInput(for drill: PracticeDrill) -> some View {
        switch drill.type {
        case .learn:
            Text("Tap underlined words for meanings, then continue.")
                .font(.footnote)
                .foregroundStyle(LOLTheme.textSecondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
        case .repeatPhrase:
            Text("Say it out loud like they did, then check.")
                .font(.footnote)
                .foregroundStyle(LOLTheme.textSecondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
        case .respond:
            TextField("Type your answer", text: $typedAnswer)
                .textFieldStyle(.roundedBorder)
                .padding(.horizontal)
        case .listen:
            listenOptions(for: drill)
        case .blank:
            TextField("Type what you heard", text: $typedAnswer)
                .textFieldStyle(.roundedBorder)
                .padding(.horizontal)
        }
    }

    private func listenOptions(for drill: PracticeDrill) -> some View {
        VStack(spacing: 10) {
            ForEach(drill.options ?? [], id: \.self) { option in
                Button {
                    typedAnswer = option
                } label: {
                    Text(option)
                        .frame(maxWidth: .infinity)
                        .padding()
                        .background(typedAnswer == option ? LOLTheme.accent.opacity(0.15) : LOLTheme.card)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal)
    }

    private func canCheck(_ drill: PracticeDrill) -> Bool {
        switch drill.type {
        case .learn, .repeatPhrase: return true
        case .listen, .respond, .blank:
            return !typedAnswer.trimmingCharacters(in: .whitespaces).isEmpty
        }
    }

    private func check(_ drill: PracticeDrill) {
        switch drill.type {
        case .learn:
            feedback = "Nice — now try saying it yourself."
            advance()
        case .repeatPhrase:
            feedback = "Nice — say it out loud like they did."
            advance()
        case .listen, .respond, .blank:
            if PracticeEngine.isCloseEnough(typedAnswer, drill.answer) {
                feedback = drill.type == .respond ? "Nice reply!" : "Great!"
                advance()
            } else {
                feedback = "Try again — example: \(drill.answer)"
            }
        }
    }

    private func advance() {
        store.setLessonProgress(step + 1, lessonId: lesson.id)
        if step + 1 >= drills.count {
            Task { await markComplete() }
            completed = true
        } else {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                step += 1
            }
        }
    }

    private func loadVideoIfNeeded(_ drill: PracticeDrill) {
        guard let url = PracticeEngine.segmentURL(for: lesson, phraseIndex: drill.phraseIndex) else {
            player = nil
            return
        }
        player = AVPlayer(url: url)
    }

    private func loadBreakdownsIfNeeded() async {
        let entries = PracticeEngine.entries(for: lesson)
        if entries.allSatisfy({ ($0.breakdown?.isEmpty == false) }) {
            breakdowns = entries.compactMap { $0.breakdown }
            return
        }
        breakdownLoading = true
        defer { breakdownLoading = false }
        do {
            let phrases = entries.map(\.text)
            let fetched = try await api.fetchPhraseBreakdown(
                phrases: phrases,
                spokenLang: lesson.phraseLang ?? appModel.spokenLanguageCode(),
                learnerNative: lesson.glossLang ?? appModel.nativeLanguageCode(),
                chineseVariant: lesson.chineseVariant
            )
            breakdowns = fetched
            let phraseEntries = entries.enumerated().map { i, entry in
                var e = entry
                if i < fetched.count { e.breakdown = fetched[i] }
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
        } catch {
            // Non-fatal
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
        VStack(alignment: .leading, spacing: 4) {
            Text(phrase).font(.headline)
            if let translations = lesson.translations, index < translations.count {
                Text(translations[index])
                    .font(.subheadline)
                    .foregroundStyle(LOLTheme.textSecondary)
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
    case learn, repeatPhrase, respond, listen, blank
}

struct PracticeDrill {
    let type: PracticeDrillType
    let prompt: String
    let answer: String
    let title: String
    let phraseIndex: Int
    var options: [String]?
    var promptContext: String?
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
                    promptContext: turnRole == .learner && i > 0 ? source[i - 1] : nil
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
                promptContext: entry.promptContext ?? (turnRole == .learner ? prev : nil)
            )
        }
    }

    static func practiceType(for role: ConversationRole) -> PracticeDrillType {
        role == .teacher ? .respond : .repeatPhrase
    }

    static func buildDrills(for lesson: Lesson) -> [PracticeDrill] {
        let entries = entries(for: lesson)
        var drills: [PracticeDrill] = []

        for (index, entry) in entries.enumerated() {
            let role = entry.turnRole
                ?? lesson.conversationRoles?[safe: index]
                ?? (index % 2 == 0 ? ConversationRole.teacher : .learner)

            drills.append(PracticeDrill(
                type: .learn,
                prompt: entry.text,
                answer: entry.text,
                title: "Learn phrase \(index + 1) of \(entries.count)",
                phraseIndex: index,
                promptContext: entry.promptContext
            ))
            let practiceType = practiceType(for: role)
            drills.append(PracticeDrill(
                type: practiceType,
                prompt: entry.text,
                answer: entry.text,
                title: practiceType == .respond
                    ? "Answer phrase \(index + 1) of \(entries.count)"
                    : "Repeat phrase \(index + 1) of \(entries.count)",
                phraseIndex: index,
                promptContext: entry.promptContext
            ))
        }

        return drills
    }

    static func isCloseEnough(_ input: String, _ target: String) -> Bool {
        let a = normalize(input)
        let b = normalize(target)
        if a == b { return true }
        if a.contains(b) || b.contains(a) { return true }
        return levenshtein(a, b) <= max(2, b.count / 4)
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
        return localVideoURL(from: base64, lessonId: "\(lesson.id)-\(phraseIndex)")
    }

    private static func normalize(_ s: String) -> String {
        s.lowercased()
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .joined()
    }

    private static func levenshtein(_ a: String, _ b: String) -> Int {
        let a = Array(a), b = Array(b)
        var dist = Array(repeating: Array(repeating: 0, count: b.count + 1), count: a.count + 1)
        for i in 0...a.count { dist[i][0] = i }
        for j in 0...b.count { dist[0][j] = j }
        for i in 1...a.count {
            for j in 1...b.count {
                dist[i][j] = min(
                    dist[i - 1][j] + 1,
                    dist[i][j - 1] + 1,
                    dist[i - 1][j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1)
                )
            }
        }
        return dist[a.count][b.count]
    }

    private static func localVideoURL(from base64: String?, lessonId: String) -> URL? {
        guard let base64 else { return nil }
        let raw: String
        if base64.hasPrefix("data:"), let comma = base64.firstIndex(of: ",") {
            raw = String(base64[base64.index(after: comma)...])
        } else {
            raw = base64
        }
        guard let data = Data(base64Encoded: raw) else { return nil }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("\(lessonId)-practice.mov")
        try? data.write(to: url)
        return url
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
