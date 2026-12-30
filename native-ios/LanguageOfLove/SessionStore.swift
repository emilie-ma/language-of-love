import Foundation

@MainActor
final class SessionStore: ObservableObject {
    static let shared = SessionStore()

    @Published private(set) var coupleState: UserCoupleState?
    @Published private(set) var inviteToken: String?

    private let sessionKey = "lol_couple_session"
    private let memberKey = "lol_member_id"
    private let inviteTokenKey = "lol_invite_token"
    private let lessonsPrefix = "lol_lessons_"
    private let progressPrefix = "lol_progress_"
    private let chineseVariantKey = "lol_chinese_variant"

    private init() {
        load()
    }

    func load() {
        guard
            let sessionData = UserDefaults.standard.data(forKey: sessionKey),
            let memberId = UserDefaults.standard.string(forKey: memberKey),
            let session = try? JSONDecoder().decode(CoupleSession.self, from: sessionData)
        else {
            coupleState = nil
            inviteToken = nil
            return
        }
        coupleState = UserCoupleState(memberId: memberId, session: session)
        inviteToken = UserDefaults.standard.string(forKey: inviteTokenKey)
    }

    func save(_ state: UserCoupleState, inviteToken: String? = nil) {
        coupleState = state
        if let data = try? JSONEncoder().encode(state.session) {
            UserDefaults.standard.set(data, forKey: sessionKey)
        }
        UserDefaults.standard.set(state.memberId, forKey: memberKey)
        if let inviteToken, !inviteToken.isEmpty {
            self.inviteToken = inviteToken
            UserDefaults.standard.set(inviteToken, forKey: inviteTokenKey)
        }
    }

    func updateSession(_ session: CoupleSession) {
        guard var state = coupleState else { return }
        let merged = mergePreservingPendingTeachingLanguage(session, memberId: state.memberId)
        guard merged != state.session else { return }
        state.session = merged
        save(state)
    }

    /// Updates teaching language locally and mirrors it onto the partner's
    /// `learning` — used when the server endpoint isn't available yet.
    func updateTeachingLanguageLocally(speaks: String) {
        guard var state = coupleState else { return }
        guard let index = state.session.members.firstIndex(where: { $0.id == state.memberId }) else { return }

        let teaching = LanguageCatalog.normalizeLangCode(speaks)
        let me = state.session.members[index]
        var members = state.session.members
        members[index] = CoupleMember(
            id: me.id,
            name: me.name,
            speaks: teaching,
            learning: me.learning,
            role: me.role,
            avatarDataUrl: me.avatarDataUrl
        )
        for i in members.indices where members[i].id != state.memberId {
            let p = members[i]
            members[i] = CoupleMember(
                id: p.id,
                name: p.name,
                speaks: p.speaks,
                learning: teaching,
                role: p.role,
                avatarDataUrl: p.avatarDataUrl
            )
        }
        state.session.members = members
        save(state)
        markPendingTeachingLanguageSync(
            coupleId: state.session.coupleId,
            memberId: state.memberId,
            language: teaching
        )
    }

    func updateAvatarLocally(avatarDataUrl: String?) {
        guard var state = coupleState else { return }
        guard let index = state.session.members.firstIndex(where: { $0.id == state.memberId }) else { return }
        let me = state.session.members[index]
        let cleaned = avatarDataUrl?.trimmingCharacters(in: .whitespacesAndNewlines)
        state.session.members[index] = CoupleMember(
            id: me.id,
            name: me.name,
            speaks: me.speaks,
            learning: me.learning,
            role: me.role,
            avatarDataUrl: (cleaned?.isEmpty == false) ? cleaned : nil
        )
        save(state)
    }

    func pendingTeachingLanguageForSync() -> String? {
        guard let state = coupleState else { return nil }
        return pendingTeachingLanguageSync(coupleId: state.session.coupleId, memberId: state.memberId)
    }

    func clearPendingTeachingLanguageSync() {
        guard let state = coupleState else { return }
        clearPendingTeachingLanguageSync(coupleId: state.session.coupleId, memberId: state.memberId)
    }

    func clearPendingTeachingLanguageSyncIfMatched(_ session: CoupleSession, memberId: String) {
        guard let pending = pendingTeachingLanguageSync(coupleId: session.coupleId, memberId: memberId) else { return }
        guard let me = session.members.first(where: { $0.id == memberId }) else { return }
        if LanguageCatalog.normalizeLangCode(me.speaks) == pending {
            clearPendingTeachingLanguageSync(coupleId: session.coupleId, memberId: memberId)
        }
    }

    private let pendingTeachingPrefix = "lol_pending_teaching_"

    private func pendingTeachingKey(coupleId: String, memberId: String) -> String {
        "\(pendingTeachingPrefix)\(coupleId)_\(memberId)"
    }

    private func markPendingTeachingLanguageSync(coupleId: String, memberId: String, language: String) {
        UserDefaults.standard.set(
            LanguageCatalog.normalizeLangCode(language),
            forKey: pendingTeachingKey(coupleId: coupleId, memberId: memberId)
        )
    }

    private func pendingTeachingLanguageSync(coupleId: String, memberId: String) -> String? {
        UserDefaults.standard.string(forKey: pendingTeachingKey(coupleId: coupleId, memberId: memberId))
    }

    private func clearPendingTeachingLanguageSync(coupleId: String, memberId: String) {
        UserDefaults.standard.removeObject(forKey: pendingTeachingKey(coupleId: coupleId, memberId: memberId))
    }

    /// When a local teaching-language change hasn't reached the server yet, keep
    /// the device copy so the 5-second couple poll doesn't revert it.
    private func mergePreservingPendingTeachingLanguage(_ session: CoupleSession, memberId: String) -> CoupleSession {
        guard let pending = pendingTeachingLanguageSync(coupleId: session.coupleId, memberId: memberId) else {
            return session
        }
        guard let serverMe = session.members.first(where: { $0.id == memberId }) else { return session }
        if LanguageCatalog.normalizeLangCode(serverMe.speaks) == pending { return session }

        var merged = session
        merged.members = session.members.map { m in
            if m.id == memberId {
                return CoupleMember(
                    id: m.id,
                    name: m.name,
                    speaks: pending,
                    learning: m.learning,
                    role: m.role,
                    avatarDataUrl: m.avatarDataUrl
                )
            }
            return CoupleMember(
                id: m.id,
                name: m.name,
                speaks: m.speaks,
                learning: pending,
                role: m.role,
                avatarDataUrl: m.avatarDataUrl
            )
        }
        return merged
    }

    func clear() {
        // Wipe the lesson cache for the current couple so stale per-account
        // inbox data doesn't bleed into the next session on the same device.
        // NOTE: sentCountKey is intentionally kept across logout — it is scoped
        // to coupleId+memberId+language so it never bleeds between partners or accounts.
        // On re-login the count is reconciled with the server in refreshLessons(),
        // so it is always correct even before the first network round-trip.
        if let coupleId = coupleState?.session.coupleId {
            UserDefaults.standard.removeObject(forKey: lessonsPrefix + coupleId)
        }
        coupleState = nil
        inviteToken = nil
        AuthManager.shared.signOut()
        UserDefaults.standard.removeObject(forKey: sessionKey)
        UserDefaults.standard.removeObject(forKey: memberKey)
        UserDefaults.standard.removeObject(forKey: inviteTokenKey)
    }

    var currentMember: CoupleMember? {
        guard let state = coupleState else { return nil }
        return state.session.members.first { $0.id == state.memberId }
    }

    var partner: CoupleMember? {
        guard let state = coupleState else { return nil }
        return state.session.members.first { $0.id != state.memberId }
    }

    // MARK: – Sent lesson counter (per-member AND per teaching language)

    /// Key is scoped to couple + member + language: two partners on the same
    /// device never share a count, and switching the language you teach starts
    /// a fresh count at 0 (lesson 1) without losing the old language's progress.
    private func sentCountKey(coupleId: String, memberId: String, language: String) -> String {
        "lol_sent_count_\(coupleId)_\(memberId)_\(LanguageCatalog.normalizeLangCode(language))"
    }

    /// Pre-language-scoping key — migrated on first read (see sentLessonCount).
    private func legacySentCountKey(coupleId: String, memberId: String) -> String {
        "lol_sent_count_\(coupleId)_\(memberId)"
    }

    func sentLessonCount(coupleId: String, memberId: String, language: String) -> Int {
        let key = sentCountKey(coupleId: coupleId, memberId: memberId, language: language)
        if let value = UserDefaults.standard.object(forKey: key) as? Int {
            return value
        }
        // Migrate the old un-scoped counter: it belonged to whatever language
        // was being taught when it was written, which is the current one for
        // anyone who never changed languages. If the user changed language
        // right after updating, refreshLessons() reconciles from the server.
        let legacyKey = legacySentCountKey(coupleId: coupleId, memberId: memberId)
        if let legacy = UserDefaults.standard.object(forKey: legacyKey) as? Int {
            UserDefaults.standard.set(legacy, forKey: key)
            UserDefaults.standard.removeObject(forKey: legacyKey)
            return legacy
        }
        return 0
    }

    func incrementSentLessonCount(coupleId: String, memberId: String, language: String) {
        let current = sentLessonCount(coupleId: coupleId, memberId: memberId, language: language)
        UserDefaults.standard.set(current + 1, forKey: sentCountKey(coupleId: coupleId, memberId: memberId, language: language))
    }

    func setSentLessonCount(_ count: Int, coupleId: String, memberId: String, language: String) {
        UserDefaults.standard.set(count, forKey: sentCountKey(coupleId: coupleId, memberId: memberId, language: language))
    }

    // MARK: – Cross-lesson phrase deduplication

    /// Mirrors the server-side `phraseKey()` function: first 3 words, lowercased,
    /// stripped of non-letter/non-digit characters.
    func phraseKey(_ text: String) -> String {
        let allowedSet = CharacterSet.letters.union(.decimalDigits).union(.whitespaces)
        let stripped = String(text.lowercased().unicodeScalars.filter { allowedSet.contains($0) })
        let words = stripped.split(separator: " ").filter { !$0.isEmpty }
        return words.prefix(3).joined(separator: " ")
    }

    /// Returns deduplicated phrase keys for cues in lessons authored by the
    /// given member IN the given language — phrases from a previously taught
    /// language must not block suggestions after a teaching-language switch.
    /// Scans every available source so that a missed field on one lesson doesn't slip through.
    func usedCueKeys(coupleId: String, memberId: String, language: String) -> [String] {
        let norm = LanguageCatalog.normalizeLangCode(language)
        let lessons = cachedLessons(coupleId: coupleId)
        var keys: Set<String> = []
        for lesson in lessons {
            guard lesson.kind != .starter, lesson.topic != "starter" else { continue }
            guard let authorId = lesson.authorMemberId, authorId == memberId else { continue }
            if let lessonLang = lesson.phraseLang, !lessonLang.isEmpty,
               LanguageCatalog.normalizeLangCode(lessonLang) != norm {
                continue
            }

            // Pull from every phrase source — Set handles deduplication.
            var texts: [String] = []
            texts += lesson.cues ?? []          // teleprompter text (iOS-authored)
            texts += lesson.script              // always present; == cues for iOS lessons
            texts += lesson.phrases             // server-derived canonical list
            texts += lesson.phraseEntries?.map(\.text) ?? []  // most authoritative DB store

            for phrase in texts {
                let key = phraseKey(phrase)
                if !key.isEmpty { keys.insert(key) }
            }
        }
        return Array(keys)
    }

    func cacheLessons(_ lessons: [Lesson], coupleId: String) {
        let slim = lessons.map { $0.strippedForCache() }
        let key = lessonsPrefix + coupleId
        if let data = try? JSONEncoder().encode(slim) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }

    func cachedLessons(coupleId: String) -> [Lesson] {
        guard
            let data = UserDefaults.standard.data(forKey: lessonsPrefix + coupleId),
            let lessons = try? JSONDecoder().decode([Lesson].self, from: data)
        else { return [] }
        return lessons
    }

    func mergeLessons(_ incoming: [Lesson], coupleId: String) -> [Lesson] {
        var map = Dictionary(uniqueKeysWithValues: cachedLessons(coupleId: coupleId).map { ($0.id, $0) })
        for lesson in incoming { map[lesson.id] = lesson }
        let merged = map.values.sorted { $0.createdAt > $1.createdAt }
        cacheLessons(merged, coupleId: coupleId)
        return merged
    }

    func removeLesson(id: String, coupleId: String) {
        let updated = cachedLessons(coupleId: coupleId).filter { $0.id != id }
        cacheLessons(updated, coupleId: coupleId)
    }

    func lessonProgress(_ lessonId: String) -> Int {
        UserDefaults.standard.integer(forKey: progressPrefix + lessonId)
    }

    func setLessonProgress(_ step: Int, lessonId: String) {
        UserDefaults.standard.set(step, forKey: progressPrefix + lessonId)
    }

    var chineseVariant: ChineseVariant {
        get {
            ChineseVariant(rawValue: UserDefaults.standard.string(forKey: chineseVariantKey) ?? "") ?? .simplified
        }
        set {
            UserDefaults.standard.set(newValue.rawValue, forKey: chineseVariantKey)
        }
    }
}
