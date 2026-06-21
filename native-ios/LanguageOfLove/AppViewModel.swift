import Foundation
import SwiftUI

@MainActor
final class AppViewModel: ObservableObject {
    @Published var lessons: [Lesson] = []
    @Published var isLoadingLessons = false
    @Published var errorMessage: String?

    private let api = APIClient()
    private let store = SessionStore.shared
    private var pollTask: Task<Void, Never>?

    var isPaired: Bool { store.coupleState != nil }

    func startPartnerPolling() {
        pollTask?.cancel()
        pollTask = Task {
            while !Task.isCancelled {
                await refreshCoupleSession()
                try? await Task.sleep(for: .seconds(5))
            }
        }
    }

    func stopPartnerPolling() {
        pollTask?.cancel()
        pollTask = nil
    }

    func refreshCoupleSession() async {
        guard let state = store.coupleState else { return }
        do {
            let session = try await api.fetchCouple(coupleId: state.session.coupleId)
            let oldIds = Set(state.session.members.map(\.id))
            let newIds = Set(session.members.map(\.id))
            if oldIds != newIds {
                store.updateSession(session)
            }
        } catch {
            // Silent — offline or transient
        }
    }

    func refreshLessons() async {
        guard let state = store.coupleState else { return }
        let coupleId = state.session.coupleId
        isLoadingLessons = true
        defer { isLoadingLessons = false }

        let cached = inboxLessons(from: store.cachedLessons(coupleId: coupleId))
        if !cached.isEmpty { lessons = cached }

        do {
            let fetched = try await api.fetchLessons(
                coupleId: coupleId,
                memberId: state.memberId
            )
            let merged = store.mergeLessons(fetched, coupleId: coupleId)
            lessons = inboxLessons(from: merged)
        } catch {
            if lessons.isEmpty {
                errorMessage = error.localizedDescription
            }
        }
    }

    private func inboxLessons(from all: [Lesson]) -> [Lesson] {
        guard let state = store.coupleState else { return all }
        return all.filter { lesson in
            if lesson.kind == .starter || lesson.topic == "starter" { return false }
            return !isAuthor(of: lesson)
        }
    }

    func isAuthor(of lesson: Lesson) -> Bool {
        guard let state = store.coupleState else { return false }
        if let authorId = lesson.authorMemberId {
            return authorId == state.memberId
        }
        return lesson.createdByRole == store.currentMember?.role
    }

    func spokenLanguageCode() -> String {
        let raw: String
        if let partner = store.partner, !partner.learning.isEmpty {
            raw = partner.learning
        } else {
            raw = store.currentMember?.speaks ?? "en"
        }
        return LanguageCatalog.normalizeLangCode(raw)
    }

    func nativeLanguageCode() -> String {
        LanguageCatalog.normalizeLangCode(store.currentMember?.speaks ?? "en")
    }

    static func inviteLink(code: String, token: String?) -> String {
        var link = "https://language-of-love.vercel.app/join?code=\(code.uppercased())"
        if let token, !token.isEmpty {
            link += "&token=\(token.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? token)"
        }
        return link
    }
}
