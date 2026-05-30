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
    @State private var selectedOption: String?
    @State private var typedAnswer = ""
    @State private var player: AVPlayer?

    private let api = APIClient()
    private let store = SessionStore.shared

    private var currentDrill: PracticeDrill? {
        guard !drills.isEmpty else { return nil }
        return drills[min(step, drills.count - 1)]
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
        .onAppear {
            drills = PracticeEngine.buildDrills(for: lesson)
            step = store.lessonProgress(lesson.id)
            if let drill = currentDrill {
                loadVideoIfNeeded(drill)
            }
        }
        .onChange(of: step) { _, _ in
            feedback = nil
            selectedOption = nil
            typedAnswer = ""
            if let drill = currentDrill {
                loadVideoIfNeeded(drill)
            }
        }
    }

    private func drillView(for drill: PracticeDrill) -> some View {
        VStack(spacing: 24) {
            ProgressView(value: Double(step), total: Double(max(1, drills.count)))
                .tint(LOLTheme.accent)
                .padding(.horizontal)

            if let player {
                VideoPlayer(player: player)
                    .frame(height: 180)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .padding(.horizontal)
            }

            Text(drill.title)
                .font(.caption)
                .foregroundStyle(LOLTheme.textSecondary)

            Text(drill.prompt)
                .font(.title3.bold())
                .multilineTextAlignment(.center)
                .padding(.horizontal)

            drillInput(for: drill)

            if let feedback {
                Text(feedback)
                    .font(.subheadline)
                    .foregroundStyle(feedback.contains("Nice") ? .green : .red)
            }

            Button("Check") { check(drill) }
                .buttonStyle(.borderedProminent)
                .tint(LOLTheme.accent)
                .disabled(!canCheck(drill))

            Spacer()
        }
        .padding(.top, 16)
    }

    @ViewBuilder
    private func drillInput(for drill: PracticeDrill) -> some View {
        switch drill.type {
        case .listen:
            listenOptions(for: drill)
        case .repeatPhrase, .blank:
            TextField("Type what you heard", text: $typedAnswer)
                .textFieldStyle(.roundedBorder)
                .padding(.horizontal)
        }
    }

    private func listenOptions(for drill: PracticeDrill) -> some View {
        VStack(spacing: 10) {
            ForEach(drill.options ?? [], id: \.self) { option in
                Button {
                    selectedOption = option
                } label: {
                    Text(option)
                        .frame(maxWidth: .infinity)
                        .padding()
                        .background(optionBackground(for: option))
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal)
    }

    private func optionBackground(for option: String) -> Color {
        selectedOption == option ? LOLTheme.accent.opacity(0.15) : LOLTheme.card
    }

    private func canCheck(_ drill: PracticeDrill) -> Bool {
        switch drill.type {
        case .listen: return selectedOption != nil
        case .repeatPhrase, .blank: return !typedAnswer.trimmingCharacters(in: .whitespaces).isEmpty
        }
    }

    private func check(_ drill: PracticeDrill) {
        let user: String
        switch drill.type {
        case .listen: user = selectedOption ?? ""
        case .repeatPhrase, .blank: user = typedAnswer
        }

        if PracticeEngine.isCloseEnough(user, drill.answer) {
            feedback = "Nice!"
            store.setLessonProgress(step + 1, lessonId: lesson.id)
            if step + 1 >= drills.count {
                Task { await markComplete() }
                completed = true
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                    step += 1
                }
            }
        } else {
            feedback = "Try again — listen and replay the clip"
        }
    }

    private func loadVideoIfNeeded(_ drill: PracticeDrill) {
        guard let segment = drill.segmentURL else {
            player = nil
            return
        }
        player = AVPlayer(url: segment)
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
    case listen, repeatPhrase, blank
}

struct PracticeDrill {
    let type: PracticeDrillType
    let prompt: String
    let answer: String
    let title: String
    var options: [String]?
    var segmentURL: URL?
}

enum PracticeEngine {
    static func buildDrills(for lesson: Lesson) -> [PracticeDrill] {
        let phrases = lesson.phrases.isEmpty ? lesson.script : lesson.phrases
        let segmentURL = localVideoURL(from: lesson)

        return phrases.enumerated().map { index, phrase in
            let type: PracticeDrillType = index % 3 == 0 ? .listen : (index % 3 == 1 ? .blank : .repeatPhrase)
            switch type {
            case .listen:
                let distractors = phrases.filter { $0 != phrase }.shuffled().prefix(3)
                return PracticeDrill(
                    type: .listen,
                    prompt: phrase,
                    answer: phrase,
                    title: "Which phrase did your partner say?",
                    options: ([phrase] + distractors).shuffled(),
                    segmentURL: segmentURL
                )
            case .blank:
                let words = phrase.split(separator: " ")
                let blanked = words.enumerated().map { i, w in i == words.count / 2 ? "___" : String(w) }.joined(separator: " ")
                return PracticeDrill(
                    type: .blank,
                    prompt: blanked,
                    answer: phrase,
                    title: "Fill in the missing word",
                    segmentURL: segmentURL
                )
            case .repeatPhrase:
                return PracticeDrill(
                    type: .repeatPhrase,
                    prompt: "Repeat this phrase",
                    answer: phrase,
                    title: "Say it back",
                    segmentURL: segmentURL
                )
            }
        }.prefix(8).map { $0 }
    }

    static func isCloseEnough(_ input: String, _ target: String) -> Bool {
        let a = normalize(input)
        let b = normalize(target)
        if a == b { return true }
        if a.contains(b) || b.contains(a) { return true }
        return levenshtein(a, b) <= max(2, b.count / 4)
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

    private static func localVideoURL(from lesson: Lesson) -> URL? {
        guard let base64 = lesson.segments?.first?.videoBase64 ?? lesson.videoDataUrl else { return nil }
        let raw: String
        if base64.hasPrefix("data:"), let comma = base64.firstIndex(of: ",") {
            raw = String(base64[base64.index(after: comma)...])
        } else {
            raw = base64
        }
        guard let data = Data(base64Encoded: raw) else { return nil }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("\(lesson.id)-practice.mov")
        try? data.write(to: url)
        return url
    }
}
