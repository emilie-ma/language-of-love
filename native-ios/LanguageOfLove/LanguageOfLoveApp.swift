import SwiftUI

@main
struct LanguageOfLoveApp: App {
    @StateObject private var appModel = AppViewModel()
    @StateObject private var session = SessionStore.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(appModel)
                .environmentObject(session)
                .preferredColorScheme(.light)
                .task {
                    await AuthManager.shared.restoreSession(sessionStore: session)
                }
                .onOpenURL { url in
                    if AuthManager.shared.handleIncomingURL(url) {
                        return
                    }
                    guard let token = AuthLinkRouter.loginToken(from: url) else { return }
                    Task {
                        do {
                            try await AuthLinkRouter.completeSignIn(
                                token: token,
                                session: session,
                                appModel: appModel
                            )
                        } catch {
                            // Onboarding stays visible; user can request a fresh link.
                        }
                    }
                }
        }
    }
}
