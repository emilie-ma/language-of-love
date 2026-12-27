import SwiftUI
import AVFoundation

struct LessonsView: View {
    enum Tab: String, CaseIterable, Identifiable {
        case received = "Received"
        case sent = "Sent"
        var id: String { rawValue }
    }

    @Binding var showProfile: Bool
    @EnvironmentObject private var appModel: AppViewModel
    @EnvironmentObject private var session: SessionStore
    @State private var activeTab: Tab = .received
    @State private var selectedReceivedId: String?
    @State private var selectedSentId: String?

    private static let isoFormatter = ISO8601DateFormatter()

    private var activeLessons: [Lesson] {
        activeTab == .received ? appModel.lessons : appModel.sentLessons
    }

    var body: some View {
        NavigationStack {
            ZStack {
                LOLTheme.canvasGradient.ignoresSafeArea()

                VStack(spacing: 12) {
                    // Compact header right below status bar — no excessive top gap
                    HStack(alignment: .center) {
                        Text("Lessons")
                            .font(.system(size: 28, weight: .bold))
                            .foregroundStyle(LOLTheme.deepSlate)

                        Spacer()

                        ProfileToolbarButton(showProfile: $showProfile)
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 6)

                    // Received vs Sent Pastel Glass segmented pill switcher
                    tabSwitcher
                        .padding(.horizontal, 18)

                    if activeLessons.isEmpty && !appModel.isLoadingLessons {
                        emptyState
                    } else {
                        lessonList
                    }
                }
            }
            .toolbar(.hidden, for: .navigationBar)
            .refreshable { await appModel.refreshLessons() }
            .task { await appModel.refreshLessons() }
            .navigationDestination(item: $selectedReceivedId) { lessonId in
                if let lesson = appModel.lessons.first(where: { $0.id == lessonId }) {
                    PracticeView(lesson: lesson)
                }
            }
            .navigationDestination(item: $selectedSentId) { lessonId in
                if let lesson = appModel.sentLessons.first(where: { $0.id == lessonId }) {
                    SentLessonPlayerView(
                        lesson: lesson,
                        partnerName: session.partner?.name ?? "your partner",
                        partnerAvatarDataUrl: session.partner?.avatarDataUrl,
                        latestPartnerReply: appModel.lessons.first,
                        onOpenPartnerReply: { replyId in
                            selectedSentId = nil
                            activeTab = .received
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                                selectedReceivedId = replyId
                            }
                        }
                    )
                }
            }
        }
    }

    private var tabSwitcher: some View {
        HStack(spacing: 6) {
            ForEach(Tab.allCases) { tab in
                let isSelected = activeTab == tab
                let count = tab == .received ? appModel.lessons.count : appModel.sentLessons.count
                Button {
                    withAnimation(.easeInOut(duration: 0.2)) {
                        activeTab = tab
                    }
                } label: {
                    HStack(spacing: 6) {
                        Text(tab.rawValue)
                            .font(.system(size: 14, weight: .semibold))
                        if count > 0 {
                            Text("\(count)")
                                .font(.system(size: 11, weight: .bold))
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(
                                    isSelected
                                        ? Color.white.opacity(0.28)
                                        : LOLTheme.periwinkle.opacity(0.28),
                                    in: Capsule()
                                )
                        }
                    }
                    .foregroundStyle(isSelected ? .white : LOLTheme.deepSlate.opacity(0.75))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                    .background {
                        if isSelected {
                            Capsule().fill(LOLTheme.heroGradient)
                        } else {
                            Capsule().fill(Color.clear)
                        }
                    }
                }
                .buttonStyle(.plain)
            }
        }
        .padding(4)
        .background(LOLTheme.card, in: Capsule())
        .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
        .shadow(color: LOLTheme.deepSlate.opacity(0.05), radius: 8, y: 3)
    }

    private var emptyState: some View {
        VStack(spacing: 14) {
            if let msg = appModel.errorMessage, activeTab == .received {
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
                        .fill(
                            (activeTab == .received ? LOLTheme.periwinkle : LOLTheme.lavender)
                                .opacity(0.28)
                        )
                        .frame(width: 68, height: 68)
                    ScenarioLineIconView(
                        kind: activeTab == .received ? .book : .video,
                        size: 30,
                        strokeWidth: 2.3,
                        color: LOLTheme.deepSlate.opacity(0.8)
                    )
                }
                Text(activeTab == .received ? "No received lessons yet" : "No sent lessons yet")
                    .font(.headline)
                    .foregroundStyle(LOLTheme.deepSlate)
                Text(
                    activeTab == .received
                        ? "When \(session.partner?.name ?? "your partner") sends you a lesson, it'll show up here to practice."
                        : "Lessons you record and send to \(session.partner?.name ?? "your partner") will show up here so you can rewatch them anytime."
                )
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
                .listRowInsets(EdgeInsets(top: 2, leading: 16, bottom: 2, trailing: 16))
            }

            ForEach(groupedLessons, id: \.label) { group in
                Section {
                    ForEach(Array(group.items.enumerated()), id: \.element.id) { idx, lesson in
                        let isSentTab = activeTab == .sent
                        Button {
                            if isSentTab {
                                selectedSentId = lesson.id
                            } else {
                                selectedReceivedId = lesson.id
                            }
                        } label: {
                            LessonRowView(
                                lesson: lesson,
                                isAuthor: isSentTab,
                                partnerName: isSentTab
                                    ? (session.currentMember?.name ?? lesson.createdBy)
                                    : (session.partner?.name ?? lesson.createdBy),
                                recipientName: session.partner?.name ?? "partner",
                                partnerAvatarDataUrl: isSentTab
                                    ? session.currentMember?.avatarDataUrl
                                    : session.partner?.avatarDataUrl,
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
        for lesson in activeLessons {
            let day = cal.startOfDay(for: Self.isoFormatter.date(from: lesson.createdAt) ?? Date())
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
    var recipientName: String = "partner"
    var partnerAvatarDataUrl: String? = nil
    var tone: LOLTheme.PastelTone = .periwinkle

    var body: some View {
        HStack(spacing: 14) {
            ZStack(alignment: .bottomTrailing) {
                MemberAvatarView(
                    name: partnerName.isEmpty ? lesson.createdBy : partnerName,
                    avatarDataUrl: partnerAvatarDataUrl,
                    size: 48,
                    isPartner: !isAuthor,
                    ringColor: .white
                )

                Circle()
                    .fill(Color.white)
                    .frame(width: 20, height: 20)
                    .overlay(
                        ScenarioLineIconView(
                            kind: lesson.practicedAt != nil ? .check : .video,
                            size: 11,
                            strokeWidth: 2.3,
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
        .padding(.vertical, 12)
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
        if let first = lesson.phrases.first, !first.isEmpty {
            return first
        }
        if let first = lesson.script.first, !first.isEmpty {
            return first
        }
        return "\(lesson.phrases.count) phrases"
    }

    private var statusLabel: String {
        if isAuthor {
            if lesson.practicedAt != nil {
                return "Practiced by \(recipientName)"
            }
            return "Sent · Tap to rewatch"
        }
        if lesson.practicedAt != nil {
            return "Practiced"
        }
        if let prog = lesson.practiceProgress, prog > 0 {
            return "\(prog)/\(max(lesson.phrases.count, 1)) practiced"
        }
        return "New · Tap to practice"
    }
}

/// Rewatch screen for a lesson the user sent — plays all 4 recorded clips with phrase captions
/// and shows whether the partner practiced/replied.
struct SentLessonPlayerView: View {
    let lesson: Lesson
    let partnerName: String
    let partnerAvatarDataUrl: String?
    let latestPartnerReply: Lesson?
    var onOpenPartnerReply: (String) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var fullLesson: Lesson?
    @State private var isLoadingVideo = true
    @State private var loadError: String?
    @State private var clipURLs: [Int: URL] = [:]
    @State private var activeIndex = 0

    private let api = APIClient()

    private var resolvedLesson: Lesson {
        fullLesson ?? lesson
    }

    private var clipCount: Int {
        max(resolvedLesson.segments?.count ?? 0, resolvedLesson.phrases.count)
    }

    private var activePhrase: String {
        let phrases = resolvedLesson.phrases
        if activeIndex < phrases.count { return phrases[activeIndex] }
        let script = resolvedLesson.script
        if activeIndex < script.count { return script[activeIndex] }
        return resolvedLesson.topicLabel
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if let url = clipURLs[activeIndex] {
                PendingClipPlayer(url: url)
                    .id("\(activeIndex)-\(url.lastPathComponent)")
                    .ignoresSafeArea()
            } else if isLoadingVideo {
                VStack(spacing: 12) {
                    ProgressView().tint(.white)
                    Text("Loading your sent video…")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.white.opacity(0.8))
                }
            } else {
                VStack(spacing: 12) {
                    ScenarioLineIconView(kind: .video, size: 36, strokeWidth: 2.3, color: .white.opacity(0.75))
                    Text(loadError ?? "Video unavailable for this clip")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.8))
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 32)
                }
            }

            LinearGradient(
                colors: [.black.opacity(0.6), .clear, .black.opacity(0.75)],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()
            .allowsHitTesting(false)

            VStack(spacing: 14) {
                // Top bar
                HStack(spacing: 12) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "chevron.left")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(width: 38, height: 38)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                    .buttonStyle(.plain)

                    VStack(alignment: .leading, spacing: 2) {
                        Text(resolvedLesson.topicLabel)
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                        Text(
                            resolvedLesson.practicedAt != nil
                                ? "Practiced by \(partnerName)"
                                : "Sent to \(partnerName)"
                        )
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(
                            resolvedLesson.practicedAt != nil ? LOLTheme.seafoam : LOLTheme.periwinkle
                        )
                    }

                    Spacer()
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)

                // Clip progress bars
                if clipCount > 1 {
                    HStack(spacing: 6) {
                        ForEach(0..<clipCount, id: \.self) { idx in
                            Capsule()
                                .fill(idx == activeIndex ? LOLTheme.periwinkle : Color.white.opacity(0.32))
                                .frame(height: 4)
                                .onTapGesture { activeIndex = idx }
                        }
                    }
                    .padding(.horizontal, 16)
                }

                Spacer()

                // Bottom phrase + clip pills + optional partner reply jump
                VStack(spacing: 14) {
                    Text(activePhrase)
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(.white)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 20)

                    if clipCount > 1 {
                        HStack(spacing: 8) {
                            ForEach(0..<clipCount, id: \.self) { idx in
                                Button {
                                    activeIndex = idx
                                } label: {
                                    Text("Clip \(idx + 1)")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(idx == activeIndex ? LOLTheme.deepSlate : .white)
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 7)
                                        .background(
                                            idx == activeIndex ? LOLTheme.periwinkle : Color.white.opacity(0.18),
                                            in: Capsule()
                                        )
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }

                    if let reply = latestPartnerReply {
                        Button {
                            onOpenPartnerReply(reply.id)
                        } label: {
                            HStack(spacing: 10) {
                                MemberAvatarView(
                                    name: partnerName,
                                    avatarDataUrl: partnerAvatarDataUrl,
                                    size: 26,
                                    isPartner: true,
                                    ringColor: .white
                                )
                                Text("Watch \(partnerName)'s latest lesson")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.white)
                                Image(systemName: "arrow.right")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.white.opacity(0.85))
                            }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 10)
                            .background(.ultraThinMaterial, in: Capsule())
                            .overlay(Capsule().stroke(Color.white.opacity(0.35), lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.bottom, 28)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .task {
            await loadClips()
        }
        .onDisappear {
            for url in clipURLs.values {
                try? FileManager.default.removeItem(at: url)
            }
        }
    }

    private func loadClips() async {
        isLoadingVideo = true
        defer { isLoadingVideo = false }

        var sourceLesson = lesson
        let hasInlineVideo = (lesson.segments?.contains(where: { !$0.videoBase64.isEmpty }) ?? false)
            || (lesson.videoDataUrl?.isEmpty == false)

        if !hasInlineVideo {
            do {
                let fetched = try await api.fetchLesson(id: lesson.id)
                fullLesson = fetched
                sourceLesson = fetched
            } catch {
                loadError = "Couldn't load sent video right now."
                return
            }
        }

        RecordCameraRecorder.prepareClipPlayback()
        var urls: [Int: URL] = [:]
        if let segs = sourceLesson.segments, !segs.isEmpty {
            for (idx, seg) in segs.enumerated() {
                if let url = writeTempVideo(from: seg.videoBase64, id: "\(sourceLesson.id)-\(idx)") {
                    urls[idx] = url
                }
            }
        } else if let raw = sourceLesson.videoDataUrl,
                  let url = writeTempVideo(from: raw, id: "\(sourceLesson.id)-0") {
            urls[0] = url
        }
        clipURLs = urls
        if urls.isEmpty {
            loadError = "No playable clips were found for this lesson."
        }
    }

    private func writeTempVideo(from dataUrl: String, id: String) -> URL? {
        let trimmed = dataUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        let base64: String
        if let comma = trimmed.firstIndex(of: ",") {
            base64 = String(trimmed[trimmed.index(after: comma)...])
        } else {
            base64 = trimmed
        }
        guard let data = Data(base64Encoded: base64), !data.isEmpty else { return nil }
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent("sent-\(id)-\(UUID().uuidString).mp4")
        do {
            try data.write(to: url)
            return url
        } catch {
            return nil
        }
    }
}
