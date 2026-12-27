import SwiftUI

enum ScenarioCategory: String, CaseIterable, Identifiable {
    case all = "ALL"
    case beginner = "Basic words"
    case food = "Food & Dates"
    case travel = "Travel"
    case daily = "Daily Life"

    var id: String { rawValue }
}

struct ScenarioItem: Identifiable, Hashable {
    let id: String
    let title: String
    let category: ScenarioCategory
    let icon: ScenarioLineIconKind
    let tone: LOLTheme.PastelTone

    static let catalog: [ScenarioItem] = [
        .init(id: "basics-date",  title: "First words",               category: .beginner, icon: .greeting,     tone: .periwinkle),
        .init(id: "basics-hello", title: "Hello & goodbye",           category: .beginner, icon: .speechBubble, tone: .periwinkle),
        .init(id: "basics-feelings", title: "How are you?",           category: .beginner, icon: .hearts,       tone: .blushRose),
        .init(id: "basics-polite", title: "Please & thank you",       category: .beginner, icon: .handshake,    tone: .seafoam),
        .init(id: "conversation", title: "Getting to know each other",category: .beginner, icon: .hearts,       tone: .blushRose),
        .init(id: "restaurant",   title: "Restaurant",                category: .food,     icon: .utensils,     tone: .lavender),
        .init(id: "grocery",      title: "At the grocery store",      category: .food,     icon: .basket,       tone: .seafoam),
        .init(id: "vacation",     title: "Vacation & travel",         category: .travel,   icon: .compass,      tone: .periwinkle),
        .init(id: "airport",      title: "Airport",                   category: .travel,   icon: .plane,        tone: .lavender),
        .init(id: "hotel",        title: "Hotel",                     category: .travel,   icon: .key,          tone: .seafoam),
        .init(id: "taxi",         title: "Taxi & transport",          category: .travel,   icon: .car,          tone: .periwinkle),
        .init(id: "basics-daily", title: "Daily basics",              category: .daily,    icon: .sunClock,     tone: .periwinkle),
        .init(id: "shopping",     title: "Shopping",                  category: .daily,    icon: .bag,          tone: .blushRose),
        .init(id: "library",      title: "At the library",            category: .daily,    icon: .book,         tone: .lavender),
    ]
}

/// Pastel Glass scenario picker inspired by minimalist roleplay cards.
struct ScenarioPickerView: View {
    let partnerName: String?
    let partnerAvatarDataUrl: String?
    let activeScenarioId: String
    var onSelectScenario: (ScenarioItem) -> Void
    var onSelectCustomTopic: (String) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var selectedCategory: ScenarioCategory = .all
    @State private var showCustomPrompt = false
    @State private var customTopicText = ""

    private var filteredScenarios: [ScenarioItem] {
        guard selectedCategory != .all else { return ScenarioItem.catalog }
        return ScenarioItem.catalog.filter { $0.category == selectedCategory }
    }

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

                        categoryPills

                        LazyVGrid(columns: columns, spacing: 12) {
                            ForEach(filteredScenarios) { item in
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
                TextField("e.g. Ordering boba, Weekend trip", text: $customTopicText)
                Button("Cancel", role: .cancel) {}
                Button("Start") {
                    let trimmed = customTopicText.trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !trimmed.isEmpty else { return }
                    onSelectCustomTopic(trimmed)
                    dismiss()
                }
            } message: {
                Text("Enter any topic to generate a 4-turn conversation.")
            }
        }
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
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.white)
                    Text("Create your own 4-turn prompt\(partnerName.map { " with \($0)" } ?? "")")
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(.white.opacity(0.92))
                        .multilineTextAlignment(.leading)
                }

                Spacer(minLength: 8)

                HStack(spacing: 4) {
                    Text("Start")
                        .font(.system(size: 13, weight: .bold))
                    Image(systemName: "arrow.right")
                        .font(.system(size: 11, weight: .bold))
                }
                .foregroundStyle(LOLTheme.deepSlate)
                .padding(.horizontal, 14)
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

    private var categoryPills: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(ScenarioCategory.allCases) { category in
                    let isSelected = selectedCategory == category
                    Button {
                        withAnimation(.easeInOut(duration: 0.18)) {
                            selectedCategory = category
                        }
                    } label: {
                        Text(category.rawValue)
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(isSelected ? .white : LOLTheme.deepSlate.opacity(0.75))
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                            .background {
                                if isSelected {
                                    Capsule().fill(LOLTheme.heroGradient)
                                } else {
                                    Capsule().fill(LOLTheme.card)
                                }
                            }
                            .overlay(
                                Capsule().stroke(
                                    isSelected ? Color.white.opacity(0.55) : LOLTheme.cardBorder,
                                    lineWidth: 1
                                )
                            )
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.vertical, 2)
        }
    }

    private func scenarioCard(for item: ScenarioItem) -> some View {
        let isActive = item.id == activeScenarioId
        return Button {
            onSelectScenario(item)
            dismiss()
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                Text(item.title)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(LOLTheme.deepSlate)
                    .multilineTextAlignment(.leading)
                    .lineLimit(2)

                Text(item.category.rawValue)
                    .font(.system(size: 12, weight: .medium))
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
                            .frame(width: 38, height: 38)
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .stroke(Color.white.opacity(0.9), lineWidth: 1)
                            )
                        ScenarioLineIconView(
                            kind: item.icon,
                            size: 22,
                            strokeWidth: 2.35,
                            color: LOLTheme.deepSlate.opacity(0.86)
                        )
                    }
                }
            }
            .padding(14)
            .frame(maxWidth: .infinity, minHeight: 112, alignment: .topLeading)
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
