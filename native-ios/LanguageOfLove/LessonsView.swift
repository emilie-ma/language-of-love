import SwiftUI

struct LessonsView: View {
    @Binding var showProfile: Bool
    @EnvironmentObject private var appModel: AppViewModel
    @EnvironmentObject private var session: SessionStore
    @State private var selectedLessonId: String?

    var body: some View {
        NavigationStack {
            ZStack {
                LOLTheme.canvasGradient.ignoresSafeArea()

                Group {
                    if appModel.lessons.isEmpty && !appModel.isLoadingLessons {
                        emptyState
                    } else {
                        lessonList
                    }
                }
            }
            .navigationTitle("Lessons Inbox")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    ProfileToolbarButton(showProfile: $showProfile)
                }
            }
            .refreshable { await appModel.refreshLessons() }
            .task { await appModel.refreshLessons() }
            .navigationDestination(item: $selectedLessonId) { lessonId in
                if let lesson = appModel.lessons.first(where: { $0.id == lessonId }) {
                    PracticeView(lesson: lesson)
                }
            }
        }
    }

    private var emptyState: some View {
        VStack(spacing: 14) {
            if let msg = appModel.errorMessage {
                Image(systemName: "exclamationmark.triangle")
                    .font(.largeTitle)
                    .foregroundStyle(.orange)
                Text("Couldn't load lessons")
                    .font(.headline)
                    .foregroundStyle(LOLTheme.deepSlate)
                Text(msg)
                    .font(.subheadline)
                    .foregroundStyle(LOLTheme.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
                Button("Try again") {
                    Task { await appModel.refreshLessons() }
                }
                .padding(.top, 4)
            } else {
                ZStack {
                    Circle()
                        .fill(LOLTheme.periwinkle.opacity(0.28))
                        .frame(width: 68, height: 68)
                    ScenarioLineIconView(
                        kind: .book,
                        size: 30,
                        strokeWidth: 1.6,
                        color: LOLTheme.deepSlate.opacity(0.75)
                    )
                }
                Text("No lessons yet")
                    .font(.headline)
                    .foregroundStyle(LOLTheme.deepSlate)
                Text("When \(session.partner?.name ?? "your partner") sends you a lesson, it'll show up here to practice.")
                    .font(.subheadline)
                    .foregroundStyle(LOLTheme.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var lessonList: some View {
        List {
            if let partner = session.partner {
                Section {
                    HStack(spacing: 8) {
                        MemberAvatarView(
                            name: partner.name,
                            avatarDataUrl: partner.avatarDataUrl,
                            size: 24,
                            isPartner: true,
                            ringColor: .white
                        )
                        Text("Connected with \(partner.name)")
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(LOLTheme.deepSlate)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(LOLTheme.card, in: Capsule())
                    .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
                    .shadow(color: LOLTheme.deepSlate.opacity(0.05), radius: 8, y: 3)
                    .frame(maxWidth: .infinity)
                }
                .listRowBackground(Color.clear)
                .listRowSeparator(.hidden)
                .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16))
            }

            ForEach(groupedLessons, id: \.label) { group in
                Section {
                    ForEach(Array(group.items.enumerated()), id: \.element.id) { idx, lesson in
                        Button {
                            selectedLessonId = lesson.id
                        } label: {
                            LessonRowView(
                                lesson: lesson,
                                isAuthor: false,
                                partnerName: session.partner?.name ?? lesson.createdBy,
                                partnerAvatarDataUrl: session.partner?.avatarDataUrl,
                                tone: LOLTheme.PastelTone.allCases[idx % LOLTheme.PastelTone.allCases.count]
                            )
                        }
                        .buttonStyle(.plain)
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                        .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
                        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                            Button(role: .destructive) {
                                Task { await appModel.deleteLesson(id: lesson.id) }
                            } label: {
                                Label("Delete", systemImage: "trash")
                            }
                        }
                    }
                } header: {
                    Text(group.label)
                        .font(.caption.weight(.bold))
                        .foregroundStyle(LOLTheme.textSecondary)
                        .textCase(.uppercase)
                        .tracking(0.5)
                }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
    }

    private var groupedLessons: [(label: String, items: [Lesson])] {
        let cal = Calendar.current
        let today = cal.startOfDay(for: Date())
        let yesterday = cal.date(byAdding: .day, value: -1, to: today)!

        var map: [String: (sort: Date, items: [Lesson])] = [:]
        for lesson in appModel.lessons {
            let day = cal.startOfDay(for: ISO8601DateFormatter().date(from: lesson.createdAt) ?? Date())
            let label: String
            if day == today { label = "Today" }
            else if day == yesterday { label = "Yesterday" }
            else {
                label = day.formatted(.dateTime.weekday(.wide).month(.abbreviated).day())
            }
            if var existing = map[label] {
                existing.items.append(lesson)
                map[label] = existing
            } else {
                map[label] = (day, [lesson])
            }
        }
        return map.map { (label: $0.key, items: $0.value.items) }
            .sorted { lhs, rhs in
                let lSort = map[lhs.label]?.sort ?? .distantPast
                let rSort = map[rhs.label]?.sort ?? .distantPast
                return lSort > rSort
            }
    }
}

struct LessonRowView: View {
    let lesson: Lesson
    let isAuthor: Bool
    var partnerName: String = ""
    var partnerAvatarDataUrl: String? = nil
    var tone: LOLTheme.PastelTone = .periwinkle

    var body: some View {
        HStack(spacing: 14) {
            ZStack(alignment: .bottomTrailing) {
                MemberAvatarView(
                    name: partnerName.isEmpty ? lesson.createdBy : partnerName,
                    avatarDataUrl: partnerAvatarDataUrl,
                    size: 48,
                    isPartner: true,
                    ringColor: .white
                )

                Circle()
                    .fill(Color.white)
                    .frame(width: 20, height: 20)
                    .overlay(
                        ScenarioLineIconView(
                            kind: lesson.practicedAt != nil ? .check : .video,
                            size: 11,
                            strokeWidth: 2,
                            color: lesson.practicedAt != nil ? Color(red: 0.14, green: 0.56, blue: 0.44) : LOLTheme.deepSlate
                        )
                    )
                    .shadow(color: LOLTheme.deepSlate.opacity(0.12), radius: 3, y: 1)
            }

            VStack(alignment: .leading, spacing: 4) {
                Text(lesson.topicLabel)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(LOLTheme.deepSlate)
                    .lineLimit(1)
                Text(excerpt)
                    .font(.subheadline)
                    .foregroundStyle(LOLTheme.textSecondary)
                    .lineLimit(1)

                HStack(spacing: 8) {
                    Capsule()
                        .fill(lesson.practicedAt != nil ? LOLTheme.seafoam : tone.progressFill)
                        .frame(width: lesson.practicedAt != nil ? 44 : 26, height: 4)

                    Text(statusLabel)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(
                            lesson.practicedAt != nil
                                ? Color(red: 0.14, green: 0.56, blue: 0.44)
                                : LOLTheme.accent
                        )
                }
                .padding(.top, 2)
            }
            Spacer()
            Image(systemName: "chevron.right")
                .font(.caption.weight(.semibold))
                .foregroundStyle(LOLTheme.deepSlate.opacity(0.32))
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 14)
        .background(
            ZStack {
                Color.white.opacity(0.76)
                tone.tintFill
            }
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(tone.borderStroke, lineWidth: 1)
        )
        .shadow(color: LOLTheme.deepSlate.opacity(0.05), radius: 8, y: 3)
    }

    private var excerpt: String {
        lesson.phrases.first ?? lesson.script.first ?? "Tap to open"
    }

    private var statusLabel: String {
        if isAuthor {
            if let practiced = lesson.practicedAt {
                return "Practiced · \(relative(practiced))"
            }
            if let progress = lesson.practiceProgress, progress > 0 {
                return "In progress"
            }
            return "Not practiced yet"
        }
        return lesson.practicedAt != nil ? "Practiced" : "Practice"
    }

    private func relative(_ iso: String) -> String {
        guard let date = ISO8601DateFormatter().date(from: iso) else { return "" }
        return date.formatted(.relative(presentation: .named))
    }
}
