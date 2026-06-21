import Foundation

enum AuthLinkRouter {
    /// Extract login token from web or app deep links.
    static func loginToken(from url: URL) -> String? {
        if url.scheme?.lowercased() == "languageoflove" {
            let host = url.host?.lowercased() ?? ""
            if host == "auth" || url.path.contains("auth") {
                return queryValue(named: "token", in: url)
            }
        }

        if url.path.contains("/auth") {
            return queryValue(named: "token", in: url)
        }

        return nil
    }

    private static func queryValue(named name: String, in url: URL) -> String? {
        URLComponents(url: url, resolvingAgainstBaseURL: false)?
            .queryItems?
            .first(where: { $0.name == name })?
            .value?
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    @MainActor
    static func completeSignIn(
        token: String,
        session: SessionStore,
        appModel: AppViewModel,
        api: APIClient = APIClient()
    ) async throws {
        let res = try await api.verifySignInToken(token)
        session.save(
            UserCoupleState(memberId: res.memberId, session: res.session),
            inviteToken: res.inviteToken
        )
        if let member = session.currentMember {
            session.syncChineseVariant(forLanguageCode: member.speaks)
            session.syncChineseVariant(forLanguageCode: member.learning)
        }
        appModel.startPartnerPolling()
        await appModel.refreshLessons()
    }
}
