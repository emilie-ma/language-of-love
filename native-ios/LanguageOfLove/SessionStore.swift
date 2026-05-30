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
        state.session = session
        save(state)
    }

    func updateCurrentMemberLanguages(speaks: String, learning: String) {
        guard var state = coupleState else { return }
        guard let index = state.session.members.firstIndex(where: { $0.id == state.memberId }) else { return }

        let existing = state.session.members[index]
        let updated = CoupleMember(
            id: existing.id,
            name: existing.name,
            speaks: speaks,
            learning: learning,
            role: existing.role
        )
        var members = state.session.members
        members[index] = updated
        state.session.members = members
        save(state)
    }

    func clear() {
        coupleState = nil
        inviteToken = nil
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

    func cacheLessons(_ lessons: [Lesson], coupleId: String) {
        if let data = try? JSONEncoder().encode(lessons) {
            UserDefaults.standard.set(data, forKey: lessonsPrefix + coupleId)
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
