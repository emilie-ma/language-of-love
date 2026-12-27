import Foundation
import SwiftUI

@MainActor
final class AppViewModel: ObservableObject {
    @Published var lessons: [Lesson] = []
    @Published var isLoadingLessons = false
    @Published var errorMessage: String?
    /// While true, Record tab defers its camera so the launch overlay can use it.
    @Published var openingAnimationActive = true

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
        let memberId = state.memberId
        let coupleId = state.session.coupleId
        do {
            // Push a pending local teaching-language change to the server when
            // the backend supports it (or retry after a deploy).
            if let pending = store.pendingTeachingLanguageForSync(), !pending.isEmpty {
                do {
                    let synced = try await api.updateTeachingLanguage(
                        coupleId: coupleId,
                        memberId: memberId,
                        speaks: pending
                    )
                    store.updateSession(synced)
                    store.clearPendingTeachingLanguageSyncIfMatched(synced, memberId: memberId)
                    return
                } catch {
                    // Server not ready yet — SessionStore.updateSession keeps local copy.
                }
            }

            let session = try await api.fetchCouple(coupleId: coupleId)
            store.updateSession(session)
            store.clearPendingTeachingLanguageSyncIfMatched(session, memberId: memberId)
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

            // Recompute sentLessonCount from actual authored lessons so it survives
            // sign-out/sign-in and stays accurate even when the local counter drifts.
            // Only lessons in the current teaching language count — switching what
            // you teach restarts progress at lesson 1.
            let memberId = state.memberId
            let spoken = spokenLanguageCode()
            let authoredCount = merged.filter { lesson in
                guard lesson.kind != .starter, lesson.topic != "starter" else { return false }
                guard let authorId = lesson.authorMemberId, authorId == memberId else { return false }
                if let lang = lesson.phraseLang, !lang.isEmpty,
                   LanguageCatalog.normalizeLangCode(lang) != spoken {
                    return false
                }
                return true
            }.count
            let storedCount = store.sentLessonCount(coupleId: coupleId, memberId: memberId, language: spoken)
            if authoredCount > storedCount {
                store.setSentLessonCount(authoredCount, coupleId: coupleId, memberId: memberId, language: spoken)
            }
        } catch {
            // URLError.cancelled fires when a Task is dropped (e.g. view disappears
            // or the user pulls-to-refresh again). It is not a real failure.
            let isCancelled = (error as? URLError)?.code == .cancelled
                || error is CancellationError
            if lessons.isEmpty && !isCancelled {
                errorMessage = error.localizedDescription
            }
        }
    }

    func deleteLesson(id: String) async {
        guard let state = store.coupleState else { return }
        lessons.removeAll { $0.id == id }
        errorMessage = nil
        store.removeLesson(id: id, coupleId: state.session.coupleId)
        do {
            try await api.deleteLesson(id: id, coupleId: state.session.coupleId)
        } catch {
            // best-effort — already removed from local cache
        }
    }

    /// Called on logout to reset lesson state so the next session starts fresh.
    func clearLessons() {
        lessons = []
        errorMessage = nil
    }

    /// Number of video lessons the current user has authored in the language
    /// they currently teach — used as the 1-based "lesson number" for the next
    /// recording. Per-language, so changing the teaching language restarts at 1.
    var sentLessonCount: Int {
        guard let state = store.coupleState else { return 0 }
        return store.sentLessonCount(
            coupleId: state.session.coupleId,
            memberId: state.memberId,
            language: spokenLanguageCode()
        )
    }

    /// phraseKey() values for cues the current user already recorded in the
    /// language they currently teach. Passed to the server so it never
    /// suggests a phrase that was used before.
    func usedCueKeys() -> [String] {
        guard let state = store.coupleState else { return [] }
        return store.usedCueKeys(
            coupleId: state.session.coupleId,
            memberId: state.memberId,
            language: spokenLanguageCode()
        )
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
