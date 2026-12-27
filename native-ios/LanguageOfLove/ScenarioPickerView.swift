import SwiftUI

enum LessonDifficultyLevel: Int, CaseIterable, Codable, Identifiable {
    case basicWords = 1
    case everydayLife = 2
    case outAndAbout = 3
    case realConversations = 4

    var id: Int { rawValue }

    var label: String {
        switch self {
        case .basicWords: return "Basic words"
        case .everydayLife: return "Everyday life"
        case .outAndAbout: return "Out & about"
        case .realConversations: return "Real conversations"
        }
    }

    var shortBadge: String {
        "Level \(rawValue) · \(label)"
    }
}

struct ScenarioItem: Identifiable, Hashable {
    let id: String
    let title: String
    let level: LessonDifficultyLevel
    let icon: ScenarioLineIconKind
    let tone: LOLTheme.PastelTone

    static let catalog: [ScenarioItem] = [
        // Level 1 — Basic words (12 scenarios)
        .init(id: "basics-date",      title: "First words",             level: .basicWords, icon: .greeting,     tone: .periwinkle),
        .init(id: "basics-hello",     title: "Hello & goodbye",         level: .basicWords, icon: .speechBubble, tone: .lavender),
        .init(id: "basics-feelings",  title: "How are you?",            level: .basicWords, icon: .hearts,       tone: .blushRose),
        .init(id: "basics-polite",    title: "Please & thank you",      level: .basicWords, icon: .handshake,    tone: .seafoam),
        .init(id: "basics-intro",     title: "Saying your name",        level: .basicWords, icon: .greeting,     tone: .periwinkle),
        .init(id: "basics-yesno",     title: "Yes, no & maybe",         level: .basicWords, icon: .speechBubble, tone: .seafoam),
        .init(id: "basics-numbers",   title: "Numbers 1 to 10",         level: .basicWords, icon: .book,         tone: .lavender),
        .init(id: "basics-time",      title: "Morning & night",         level: .basicWords, icon: .sunClock,     tone: .blushRose),
        .init(id: "basics-likes",     title: "Things I like",           level: .basicWords, icon: .hearts,       tone: .blushRose),
        .init(id: "basics-want",      title: "I want & I need",         level: .basicWords, icon: .speechBubble, tone: .periwinkle),
        .init(id: "basics-family",    title: "My family",               level: .basicWords, icon: .hearts,       tone: .lavender),
        .init(id: "basics-weather",   title: "Today's weather",         level: .basicWords, icon: .sunClock,     tone: .seafoam),

        // Level 2 — Everyday life (12 scenarios)
        .init(id: "basics-daily",     title: "Daily routine",           level: .everydayLife, icon: .sunClock,   tone: .periwinkle),
        .init(id: "food-coffee",      title: "Ordering a drink",        level: .everydayLife, icon: .utensils,   tone: .lavender),
        .init(id: "restaurant",       title: "At a restaurant",         level: .everydayLife, icon: .utensils,   tone: .blushRose),
        .init(id: "grocery",          title: "At the grocery store",    level: .everydayLife, icon: .basket,     tone: .seafoam),
        .init(id: "shopping",         title: "Shopping together",       level: .everydayLife, icon: .bag,        tone: .blushRose),
        .init(id: "weekend-plans",    title: "Weekend plans",           level: .everydayLife, icon: .compass,    tone: .periwinkle),
        .init(id: "cooking-home",     title: "Cooking at home",         level: .everydayLife, icon: .utensils,   tone: .seafoam),
        .init(id: "feeling-hungry",   title: "Hungry & craving",        level: .everydayLife, icon: .basket,     tone: .lavender),
        .init(id: "getting-ready",    title: "Getting ready",           level: .everydayLife, icon: .sunClock,   tone: .periwinkle),
        .init(id: "weather-outfit",   title: "What to wear",            level: .everydayLife, icon: .bag,        tone: .blushRose),
        .init(id: "chores-home",      title: "Around the house",        level: .everydayLife, icon: .key,        tone: .seafoam),
        .init(id: "bedtime-chat",     title: "Before bed chat",         level: .everydayLife, icon: .hearts,     tone: .lavender),

        // Level 3 — Out & about (12 scenarios)
        .init(id: "taxi",             title: "Taxi & directions",       level: .outAndAbout, icon: .car,         tone: .periwinkle),
        .init(id: "airport",          title: "At the airport",          level: .outAndAbout, icon: .plane,       tone: .lavender),
        .init(id: "hotel",            title: "Checking into a hotel",   level: .outAndAbout, icon: .key,         tone: .seafoam),
        .init(id: "vacation",         title: "Planning a trip",         level: .outAndAbout, icon: .compass,     tone: .periwinkle),
        .init(id: "date-night",       title: "Date night out",          level: .outAndAbout, icon: .hearts,      tone: .blushRose),
        .init(id: "library",          title: "At the library",          level: .outAndAbout, icon: .book,        tone: .lavender),
        .init(id: "movie-night",      title: "Picking a movie",         level: .outAndAbout, icon: .video,       tone: .blushRose),
        .init(id: "doctor-visit",     title: "Not feeling well",        level: .outAndAbout, icon: .handshake,   tone: .seafoam),
        .init(id: "coffee-catchup",   title: "Catching up",             level: .outAndAbout, icon: .speechBubble,tone: .periwinkle),
        .init(id: "birthday-gift",    title: "Picking a gift",          level: .outAndAbout, icon: .bag,         tone: .blushRose),
        .init(id: "park-walk",        title: "Walk in the park",        level: .outAndAbout, icon: .compass,     tone: .seafoam),
        .init(id: "trying-food",      title: "Trying new food",         level: .outAndAbout, icon: .utensils,    tone: .lavender),

        // Level 4 — Real conversations (12 scenarios)
        .init(id: "conversation",     title: "Getting to know each other", level: .realConversations, icon: .hearts,       tone: .blushRose),
        .init(id: "meeting-family",   title: "Meeting the family",         level: .realConversations, icon: .handshake,    tone: .seafoam),
        .init(id: "dream-trip",       title: "Dream vacation",             level: .realConversations, icon: .plane,        tone: .periwinkle),
        .init(id: "childhood-stories",title: "Childhood memories",         level: .realConversations, icon: .book,         tone: .lavender),
        .init(id: "work-day",         title: "How work went",              level: .realConversations, icon: .speechBubble, tone: .periwinkle),
        .init(id: "favorites-talk",   title: "Music & shows",              level: .realConversations, icon: .video,        tone: .blushRose),
        .init(id: "future-plans",     title: "Future plans",               level: .realConversations, icon: .compass,      tone: .seafoam),
        .init(id: "comforting",       title: "Cheering each other up",     level: .realConversations, icon: .hearts,       tone: .blushRose),
        .init(id: "celebrating",      title: "Celebrating good news",      level: .realConversations, icon: .greeting,     tone: .lavender),
        .init(id: "funny-moment",     title: "Something funny today",      level: .realConversations, icon: .speechBubble, tone: .periwinkle),
        .init(id: "cooking-culture",  title: "Favorite childhood dish",    level: .realConversations, icon: .utensils,     tone: .seafoam),
        .init(id: "missing-you",      title: "Missing each other",         level: .realConversations, icon: .hearts,       tone: .lavender),
    ]

    static func byId(_ id: String) -> ScenarioItem? {
        catalog.first { $0.id == id }
    }

    static func items(for level: LessonDifficultyLevel) -> [ScenarioItem] {
        catalog.filter { $0.level == level }
    }
}

/// Manages the daily 8-lesson adaptive deck:
/// - Shows 8 options per day at the learner's current level.
/// - Recording one replaces that slot with another scenario at the same level.
/// - After 6 completions at the current level, gradually moves up to the next level.
@MainActor
final class DailyLessonDeckStore: ObservableObject {
    static let shared = DailyLessonDeckStore()

    static let dailyCount = 8
    static let completionsPerLevel = 6

    private struct PersistedDeck: Codable {
        var dayKey: String
        var currentLevelRaw: Int
        var completedAtLevel: Int
        var visibleIds: [String]
        var recentlyCompletedIds: [String]
    }

    private let storageKey = "lol_daily_lesson_deck_v1"

    @Published private(set) var currentLevel: LessonDifficultyLevel = .basicWords
    @Published private(set) var completedAtLevel: Int = 0
    @Published private(set) var visibleScenarios: [ScenarioItem] = []

    private var recentlyCompletedIds: [String] = []
    private var dayKey: String = ""

    private init() {
        loadOrBuildToday()
    }

    func ensureFreshDay() {
        let today = Self.todayKey()
        if dayKey != today || visibleScenarios.count < Self.dailyCount {
            loadOrBuildToday()
        }
    }

    /// Called whenever the user sends a recorded lesson. Replaces that scenario's slot
    /// at the same level, and advances to the next level once 6 lessons at the current
    /// level are completed.
    func markCompleted(scenarioId: String) {
        ensureFreshDay()
        if !recentlyCompletedIds.contains(scenarioId) {
            recentlyCompletedIds.append(scenarioId)
            if recentlyCompletedIds.count > 24 {
                recentlyCompletedIds.removeFirst(recentlyCompletedIds.count - 24)
            }
        }

        completedAtLevel += 1
        var replacementLevel = currentLevel

        if completedAtLevel >= Self.completionsPerLevel {
            if let next = LessonDifficultyLevel(rawValue: currentLevel.rawValue + 1) {
                currentLevel = next
                completedAtLevel = 0
                replacementLevel = next
            } else {
                completedAtLevel = Self.completionsPerLevel
            }
        } else if completedAtLevel == Self.completionsPerLevel - 1,
                  let next = LessonDifficultyLevel(rawValue: currentLevel.rawValue + 1) {
            // Gently introduce one next-level option as the learner nears level-up
            replacementLevel = next
        }

        if let idx = visibleScenarios.firstIndex(where: { $0.id == scenarioId }) {
            let existingIds = Set(visibleScenarios.map(\.id))
            if let replacement = pickReplacement(level: replacementLevel, excluding: existingIds) {
                visibleScenarios[idx] = replacement
            }
        }

        persist()
    }

    private func pickReplacement(level: LessonDifficultyLevel, excluding: Set<String>) -> ScenarioItem? {
        let pool = ScenarioItem.items(for: level)
        let fresh = pool.filter { !excluding.contains($0.id) && !recentlyCompletedIds.contains($0.id) }
        if let pick = fresh.first { return pick }
        let notVisible = pool.filter { !excluding.contains($0.id) }
        if let pick = notVisible.first { return pick }
        return ScenarioItem.catalog.first { !excluding.contains($0.id) }
    }

    private func loadOrBuildToday() {
        let today = Self.todayKey()
        if let data = UserDefaults.standard.data(forKey: storageKey),
           let saved = try? JSONDecoder().decode(PersistedDeck.self, from: data) {
            currentLevel = LessonDifficultyLevel(rawValue: saved.currentLevelRaw) ?? .basicWords
            completedAtLevel = saved.completedAtLevel
            recentlyCompletedIds = saved.recentlyCompletedIds

            if saved.dayKey == today {
                let resolved = saved.visibleIds.compactMap { ScenarioItem.byId($0) }
                if resolved.count == Self.dailyCount {
                    dayKey = today
                    visibleScenarios = resolved
                    return
                }
            }
        }

        // Build a fresh 8-card deck for today at currentLevel
        dayKey = today
        var picked: [ScenarioItem] = []
        let primary = ScenarioItem.items(for: currentLevel)
        let unseenPrimary = primary.filter { !recentlyCompletedIds.contains($0.id) }
        let seenPrimary = primary.filter { recentlyCompletedIds.contains($0.id) }

        for item in (unseenPrimary + seenPrimary) {
            if picked.count >= Self.dailyCount { break }
            if !picked.contains(item) { picked.append(item) }
        }
        // Top up from catalog if ever needed
        for item in ScenarioItem.catalog where picked.count < Self.dailyCount {
            if !picked.contains(item) { picked.append(item) }
        }
        visibleScenarios = picked
        persist()
    }

    private func persist() {
        let state = PersistedDeck(
            dayKey: dayKey,
            currentLevelRaw: currentLevel.rawValue,
            completedAtLevel: completedAtLevel,
            visibleIds: visibleScenarios.map(\.id),
            recentlyCompletedIds: recentlyCompletedIds
        )
        if let data = try? JSONEncoder().encode(state) {
            UserDefaults.standard.set(data, forKey: storageKey)
        }
    }

    private static func todayKey() -> String {
        let cal = Calendar.current
        let comps = cal.dateComponents([.year, .month, .day], from: Date())
        return "\(comps.year ?? 0)-\(comps.month ?? 0)-\(comps.day ?? 0)"
    }
}

/// Pastel Glass scenario picker showing 8 daily adaptive lessons + Custom Lesson.
struct ScenarioPickerView: View {
    let partnerName: String?
    let partnerAvatarDataUrl: String?
    let activeScenarioId: String
    var onSelectScenario: (ScenarioItem) -> Void
    var onSelectCustomTopic: (String) -> Void

    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var deck = DailyLessonDeckStore.shared
    @State private var showCustomPrompt = false
    @State private var customTopicText = ""

    private let columns = [
        GridItem(.flexible(), spacing: 12),
        GridItem(.flexible(), spacing: 12),
    ]

    var body: some View {
        NavigationStack {
            ZStack {
                LOLTheme.canvasGradient.ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        if let partnerName, !partnerName.isEmpty {
                            partnerPill(name: partnerName)
                                .frame(maxWidth: .infinity)
                        }

                        customLessonBanner

                        // Daily 8 header + gentle difficulty level badge
                        HStack(alignment: .center) {
                            Text("Today's 8 Lessons")
                                .font(.system(size: 17, weight: .bold))
                                .foregroundStyle(LOLTheme.deepSlate)

                            Spacer()

                            Text(levelProgressLabel)
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(LOLTheme.accent)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 5)
                                .background(LOLTheme.card, in: Capsule())
                                .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
                        }
                        .padding(.top, 2)

                        LazyVGrid(columns: columns, spacing: 12) {
                            ForEach(deck.visibleScenarios) { item in
                                scenarioCard(for: item)
                            }
                        }
                        .padding(.bottom, 24)
                    }
                    .padding(.horizontal, 18)
                    .padding(.top, 8)
                }
            }
            .navigationTitle("Choose Lesson")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                deck.ensureFreshDay()
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "chevron.left")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(LOLTheme.deepSlate)
                    }
                }
            }
            .alert("Custom Lesson", isPresented: $showCustomPrompt) {
                TextField("e.g. Ordering a drink, Weekend plans", text: $customTopicText)
                Button("Cancel", role: .cancel) {}
                Button("Start") {
                    let trimmed = customTopicText.trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !trimmed.isEmpty else { return }
                    onSelectCustomTopic(trimmed)
                    dismiss()
                }
            } message: {
                Text("Enter any topic to generate a conversation.")
            }
        }
    }

    private var levelProgressLabel: String {
        if deck.currentLevel == .realConversations {
            return deck.currentLevel.label
        }
        return "\(deck.currentLevel.label) · \(deck.completedAtLevel)/\(DailyLessonDeckStore.completionsPerLevel)"
    }

    private func partnerPill(name: String) -> some View {
        HStack(spacing: 8) {
            MemberAvatarView(
                name: name,
                avatarDataUrl: partnerAvatarDataUrl,
                size: 22,
                isPartner: true,
                ringColor: .white
            )
            Text("Connected with \(name)")
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(LOLTheme.deepSlate)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 7)
        .background(LOLTheme.card, in: Capsule())
        .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
        .shadow(color: LOLTheme.deepSlate.opacity(0.06), radius: 10, y: 4)
    }

    private var customLessonBanner: some View {
        Button {
            customTopicText = ""
            showCustomPrompt = true
        } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Custom Lesson")
                        .font(.system(size: 18, weight: .bold))
                        .foregroundStyle(.white)
                    Text("Generate a conversation\(partnerName.map { " with \($0)" } ?? "")")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(.white.opacity(0.92))
                        .multilineTextAlignment(.leading)
                }

                Spacer(minLength: 8)

                HStack(spacing: 4) {
                    Text("Start")
                        .font(.system(size: 14, weight: .bold))
                    Image(systemName: "arrow.right")
                        .font(.system(size: 12, weight: .bold))
                }
                .foregroundStyle(LOLTheme.deepSlate)
                .padding(.horizontal, 15)
                .padding(.vertical, 9)
                .background(Color.white.opacity(0.92), in: Capsule())
                .shadow(color: LOLTheme.deepSlate.opacity(0.08), radius: 6, y: 2)
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 18)
            .background(LOLTheme.heroGradient, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .stroke(Color.white.opacity(0.65), lineWidth: 1)
            )
            .shadow(color: LOLTheme.lavender.opacity(0.35), radius: 14, y: 6)
        }
        .buttonStyle(.plain)
    }

    private func scenarioCard(for item: ScenarioItem) -> some View {
        let isActive = item.id == activeScenarioId
        return Button {
            onSelectScenario(item)
            dismiss()
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                Text(item.title)
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(LOLTheme.deepSlate)
                    .multilineTextAlignment(.leading)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)

                Text(item.level.label)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(LOLTheme.textSecondary)

                Spacer(minLength: 10)

                HStack(alignment: .bottom) {
                    Capsule()
                        .fill(item.tone.progressFill)
                        .frame(width: isActive ? 48 : 34, height: 4)

                    Spacer()

                    ZStack {
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .fill(Color.white.opacity(0.72))
                            .frame(width: 40, height: 40)
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .stroke(Color.white.opacity(0.9), lineWidth: 1)
                            )
                        ScenarioLineIconView(
                            kind: item.icon,
                            size: 23,
                            strokeWidth: 2.35,
                            color: LOLTheme.deepSlate.opacity(0.86)
                        )
                    }
                }
            }
            .padding(15)
            .frame(maxWidth: .infinity, minHeight: 126, alignment: .topLeading)
            .background(
                ZStack {
                    Color.white.opacity(0.72)
                    item.tone.tintFill
                }
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .stroke(
                        isActive ? LOLTheme.accent.opacity(0.55) : item.tone.borderStroke,
                        lineWidth: isActive ? 1.5 : 1
                    )
            )
            .shadow(
                color: LOLTheme.deepSlate.opacity(isActive ? 0.10 : 0.05),
                radius: isActive ? 12 : 8,
                y: isActive ? 6 : 3
            )
        }
        .buttonStyle(.plain)
    }
}
