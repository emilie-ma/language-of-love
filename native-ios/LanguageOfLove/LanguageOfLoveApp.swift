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
        }
    }
}
