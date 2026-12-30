import SwiftUI

struct RootView: View {
    @EnvironmentObject private var session: SessionStore
    @EnvironmentObject private var appModel: AppViewModel

    var body: some View {
        ZStack {
            Group {
                if session.coupleState != nil {
                    MainTabView()
                } else {
                    OnboardingView()
                }
            }
        }
        .onAppear {
            if session.coupleState != nil {
                appModel.startPartnerPolling()
                Task {
                    await appModel.refreshCoupleSession()
                    await appModel.refreshLessons()
                }
            }
        }
        .onChange(of: session.coupleState?.memberId) { _, newValue in
            if newValue != nil {
                appModel.startPartnerPolling()
                Task { await appModel.refreshLessons() }
            } else {
                appModel.stopPartnerPolling()
                appModel.clearLessons()
            }
        }
    }
}
