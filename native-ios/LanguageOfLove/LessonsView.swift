import SwiftUI

struct LessonsView: View {
    @Binding var showProfile: Bool
    @EnvironmentObject private var appModel: AppViewModel
    @EnvironmentObject private var session: SessionStore
    @State private var selectedLessonId: String?

    var body: some View {
        NavigationStack {
            Group {
                if appModel.lessons.isEmpty && !appModel.isLoadingLessons {
                    emptyState
                } else {
                    lessonList
                }
            }
            .background(LOLTheme.background)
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
        VStack(spacing: 12) {
            if let msg = appModel.errorMessage {
                Image(systemName: "exclamationmark.triangle")
                    .font(.largeTitle)
                    .foregroundStyle(.orange)
                Text("Couldn't load lessons")
                    .font(.headline)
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
                Image(systemName: "book.closed")
                    .font(.largeTitle)
                    .foregroundStyle(LOLTheme.textSecondary)
                Text("No lessons yet")
                    .font(.headline)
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
            ForEach(groupedLessons, id: \.label) { group in
                Section(group.label) {
                    ForEach(group.items) { lesson in
                        Button {
                            selectedLessonId = lesson.id
                        } label: {
                            LessonRowView(lesson: lesson, isAuthor: false)
                        }
                        .buttonStyle(.plain)
                        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                            Button(role: .destructive) {
                                Task { await appModel.deleteLesson(id: lesson.id) }
                            } label: {
                                Label("Delete", systemImage: "trash")
                            }
                        }
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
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

    var body: some View {
        HStack(spacing: 14) {
            RoundedRectangle(cornerRadius: 10)
                .fill(LOLTheme.accent.opacity(0.15))
                .frame(width: 52, height: 52)
                .overlay {
                    Image(systemName: lesson.kind == .starter ? "sparkles" : "video.fill")
                        .foregroundStyle(LOLTheme.accent)
                }

            VStack(alignment: .leading, spacing: 4) {
                Text(lesson.topicLabel)
                    .font(.headline)
                    .foregroundStyle(LOLTheme.textPrimary)
                    .lineLimit(1)
                Text(excerpt)
                    .font(.subheadline)
                    .foregroundStyle(LOLTheme.textSecondary)
                    .lineLimit(2)
                Text(statusLabel)
                    .font(.caption)
                    .foregroundStyle(lesson.practicedAt != nil ? .green : LOLTheme.textSecondary)
            }
            Spacer()
            Image(systemName: "chevron.right")
                .font(.caption)
                .foregroundStyle(.gray)
        }
        .padding(.vertical, 4)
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
        return lesson.practicedAt != nil ? "Practiced ✓" : "Practice"
    }

    private func relative(_ iso: String) -> String {
        guard let date = ISO8601DateFormatter().date(from: iso) else { return "" }
        return date.formatted(.relative(presentation: .named))
    }
}
