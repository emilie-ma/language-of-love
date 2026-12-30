import Foundation
import AuthenticationServices
import UIKit

struct AuthAccount: Codable, Equatable {
    let userId: String
    let email: String
    let name: String
    let provider: String
    let coupleId: String?
    let memberId: String?
    let avatarDataUrl: String?
}

struct AuthCoupleStatePayload: Codable {
    let memberId: String
    let session: CoupleSession
}

struct AuthSessionResponse: Codable {
    let sessionToken: String
    let account: AuthAccount
    let coupleState: AuthCoupleStatePayload?
}

struct AuthMeResponse: Codable {
    let account: AuthAccount
    let coupleState: AuthCoupleStatePayload?
}

struct PartnerInvitePreview: Codable {
    let inviterName: String
    let inviterSpeaks: String
    let inviterLearning: String
    let expiresAt: Double
    let used: Bool
}

struct CreatedPartnerInvite: Codable {
    let token: String
    let shortCode: String
    let inviteUrl: String
    let deepLinkUrl: String
    let expiresAt: Double
    let emailSent: Bool
    let emailError: String?
    let sessionToken: String?
    let coupleState: AuthCoupleStatePayload?
}

/// Manages Sign in with Apple, Sign in with Google (`ASWebAuthenticationSession`),
/// 6-digit Email OTP verification, Keychain session tokens, and single-use 24h partner invites.
@MainActor
final class AuthManager: NSObject, ObservableObject {
    static let shared = AuthManager()

    @Published var account: AuthAccount?
    @Published var pendingIncomingInviteToken: String?
    @Published var isBusy = false

    private var appleContinuation: CheckedContinuation<ASAuthorizationAppleIDCredential, Error>?
    private var webAuthSession: ASWebAuthenticationSession?

    private var baseURL: URL { AppConfig.resolvedAPIBase }

    var sessionToken: String? {
        KeychainStore.loadSessionToken()
    }

    var isAuthenticated: Bool {
        sessionToken != nil && account != nil
    }

    func signOut() {
        KeychainStore.deleteSessionToken()
        account = nil
    }

    // MARK: - Deep Link Parsing (`languageoflove://join?invite=...` or `https://.../join?invite=...`)

    func handleIncomingURL(_ url: URL) -> Bool {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            return false
        }
        if let invite = components.queryItems?.first(where: { $0.name == "invite" })?.value,
           !invite.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            pendingIncomingInviteToken = invite.trimmingCharacters(in: .whitespacesAndNewlines)
            return true
        }
        return false
    }

    // MARK: - Restore Keychain Session on Launch

    func restoreSession(sessionStore: SessionStore) async {
        guard let token = KeychainStore.loadSessionToken() else { return }
        do {
            let me: AuthMeResponse = try await authedRequest("/api/auth/me", method: "GET", token: token)
            account = me.account
            if let cs = me.coupleState {
                sessionStore.save(UserCoupleState(memberId: cs.memberId, session: cs.session))
            }
        } catch {
            // Keep local session if offline; clear token only if explicitly unauthorized
            if case APIError.server(let status, _) = error, status == 401 {
                KeychainStore.deleteSessionToken()
                account = nil
            }
        }
    }

    // MARK: - Email 6-Digit Code

    func requestEmailCode(email: String, name: String?) async throws {
        struct Ok: Decodable { let ok: Bool }
        var body: [String: Any] = ["email": email.trimmingCharacters(in: .whitespacesAndNewlines)]
        if let name, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            body["name"] = name.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        let _: Ok = try await rawRequest("/api/auth/email/request", method: "POST", body: body)
    }

    func verifyEmailCode(email: String, code: String, name: String?) async throws -> AuthSessionResponse {
        var body: [String: Any] = [
            "email": email.trimmingCharacters(in: .whitespacesAndNewlines),
            "code": code.trimmingCharacters(in: .whitespacesAndNewlines),
        ]
        if let name, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            body["name"] = name.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        let res: AuthSessionResponse = try await rawRequest("/api/auth/email/verify", method: "POST", body: body)
        KeychainStore.saveSessionToken(res.sessionToken)
        account = res.account
        return res
    }

    // MARK: - Sign in with Apple

    func signInWithApple() async throws -> AuthSessionResponse {
        let credential = try await performAppleAuthorization()
        guard let tokenData = credential.identityToken,
              let identityToken = String(data: tokenData, encoding: .utf8) else {
            throw APIError.server(status: 400, message: "Apple did not return an identity token.")
        }

        var fullNameParts: [String] = []
        if let given = credential.fullName?.givenName, !given.isEmpty { fullNameParts.append(given) }
        if let family = credential.fullName?.familyName, !family.isEmpty { fullNameParts.append(family) }
        let fullName = fullNameParts.joined(separator: " ")

        var body: [String: Any] = ["identityToken": identityToken]
        if !fullName.isEmpty { body["fullName"] = fullName }
        if let email = credential.email, !email.isEmpty { body["email"] = email }

        let res: AuthSessionResponse = try await rawRequest("/api/auth/apple", method: "POST", body: body)
        KeychainStore.saveSessionToken(res.sessionToken)
        account = res.account
        return res
    }

    private func performAppleAuthorization() async throws -> ASAuthorizationAppleIDCredential {
        try await withCheckedThrowingContinuation { continuation in
            self.appleContinuation = continuation
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.fullName, .email]
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    // MARK: - Sign in with Google (`ASWebAuthenticationSession`)

    func signInWithGoogle() async throws -> AuthSessionResponse {
        guard let startURL = URL(string: "/api/auth/google/start?platform=ios", relativeTo: baseURL)?.absoluteURL else {
            throw APIError.invalidURL
        }

        let callbackURL: URL = try await withCheckedThrowingContinuation { continuation in
            let session = ASWebAuthenticationSession(
                url: startURL,
                callbackURLScheme: "languageoflove"
            ) { url, error in
                if let error {
                    continuation.resume(throwing: error)
                    return
                }
                guard let url else {
                    continuation.resume(throwing: APIError.server(status: 400, message: "Google sign-in did not complete."))
                    return
                }
                continuation.resume(returning: url)
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.webAuthSession = session
            session.start()
        }

        let components = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)
        if let errCode = components?.queryItems?.first(where: { $0.name == "error" })?.value {
            if errCode == "google_not_configured" {
                throw APIError.server(
                    status: 503,
                    message: "Google sign-in needs GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET added in Vercel. You can sign in with Email 6-digit code right now!"
                )
            }
            throw APIError.server(status: 401, message: "Google sign-in couldn't complete (\(errCode)).")
        }

        guard let token = components?.queryItems?.first(where: { $0.name == "token" })?.value,
              !token.isEmpty else {
            throw APIError.server(status: 401, message: "No session token returned from Google sign-in.")
        }

        KeychainStore.saveSessionToken(token)
        let me: AuthMeResponse = try await authedRequest("/api/auth/me", method: "GET", token: token)
        account = me.account
        return AuthSessionResponse(sessionToken: token, account: me.account, coupleState: me.coupleState)
    }

    // MARK: - Single-Use 24h Partner Invites

    func createPartnerInvite(
        speaks: String,
        learning: String,
        name: String?,
        partnerEmail: String?,
        partnerName: String?
    ) async throws -> CreatedPartnerInvite {
        guard let token = KeychainStore.loadSessionToken() else {
            throw APIError.server(status: 401, message: "Sign in first to invite your partner.")
        }
        var body: [String: Any] = [
            "speaks": speaks,
            "learning": learning,
        ]
        if let name, !name.trimmingCharacters(in: .whitespaces).isEmpty {
            body["name"] = name.trimmingCharacters(in: .whitespaces)
        }
        if let partnerEmail, !partnerEmail.trimmingCharacters(in: .whitespaces).isEmpty {
            body["partnerEmail"] = partnerEmail.trimmingCharacters(in: .whitespaces)
        }
        if let partnerName, !partnerName.trimmingCharacters(in: .whitespaces).isEmpty {
            body["partnerName"] = partnerName.trimmingCharacters(in: .whitespaces)
        }
        let created: CreatedPartnerInvite = try await authedRequest(
            "/api/partner-invite",
            method: "POST",
            body: body,
            token: token
        )
        if let refreshedToken = created.sessionToken {
            KeychainStore.saveSessionToken(refreshedToken)
        }
        return created
    }

    func previewPartnerInvite(tokenOrCode: String) async throws -> PartnerInvitePreview {
        let encoded = tokenOrCode.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? tokenOrCode
        return try await rawRequest("/api/partner-invite?token=\(encoded)", method: "GET")
    }

    func acceptPartnerInvite(tokenOrCode: String, name: String?) async throws -> AuthSessionResponse {
        guard let token = KeychainStore.loadSessionToken() else {
            throw APIError.server(status: 401, message: "Sign in first to accept an invite.")
        }
        var body: [String: Any] = ["token": tokenOrCode.trimmingCharacters(in: .whitespacesAndNewlines)]
        if let name, !name.trimmingCharacters(in: .whitespaces).isEmpty {
            body["name"] = name.trimmingCharacters(in: .whitespaces)
        }
        let res: AuthSessionResponse = try await authedRequest(
            "/api/partner-invite/accept",
            method: "POST",
            body: body,
            token: token
        )
        KeychainStore.saveSessionToken(res.sessionToken)
        account = res.account
        return res
    }

    // MARK: - Networking

    private func rawRequest<T: Decodable>(
        _ path: String,
        method: String,
        body: [String: Any]? = nil
    ) async throws -> T {
        try await authedRequest(path, method: method, body: body, token: nil)
    }

    private func authedRequest<T: Decodable>(
        _ path: String,
        method: String,
        body: [String: Any]? = nil,
        token: String?
    ) async throws -> T {
        guard let url = URL(string: path, relativeTo: baseURL) else {
            throw APIError.invalidURL
        }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.timeoutInterval = 15
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token, !token.isEmpty {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if !(200...299).contains(status) {
            let msg = (try? JSONDecoder().decode(ErrorPayload.self, from: data))?.error
                ?? HTTPURLResponse.localizedString(forStatusCode: status)
            throw APIError.server(status: status, message: msg)
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}

extension AuthManager: ASAuthorizationControllerDelegate {
    nonisolated func authorizationController(
        controller: ASAuthorizationController,
        didCompleteWithAuthorization authorization: ASAuthorization
    ) {
        Task { @MainActor in
            if let cred = authorization.credential as? ASAuthorizationAppleIDCredential {
                appleContinuation?.resume(returning: cred)
            } else {
                appleContinuation?.resume(throwing: APIError.server(status: 400, message: "Unexpected Apple credential."))
            }
            appleContinuation = nil
        }
    }

    nonisolated func authorizationController(
        controller: ASAuthorizationController,
        didCompleteWithError error: Error
    ) {
        Task { @MainActor in
            appleContinuation?.resume(throwing: error)
            appleContinuation = nil
        }
    }
}

extension AuthManager: ASAuthorizationControllerPresentationContextProviding, ASWebAuthenticationPresentationContextProviding {
    nonisolated func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            Self.activeKeyWindow()
        }
    }

    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            Self.activeKeyWindow()
        }
    }

    private static func activeKeyWindow() -> UIWindow {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let key = scenes.flatMap(\.windows).first(where: \.isKeyWindow) {
            return key
        }
        return scenes.first?.windows.first ?? UIWindow()
    }
}
