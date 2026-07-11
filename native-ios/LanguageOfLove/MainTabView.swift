import SwiftUI

struct MainTabView: View {
    @EnvironmentObject private var appModel: AppViewModel
    @EnvironmentObject private var session: SessionStore
    @State private var tab: Tab = .record
    @State private var showProfile = false

    enum Tab {
        case record, lessons
    }

    var body: some View {
        TabView(selection: $tab) {
            RecordView(isActive: tab == .record, showProfile: $showProfile)
                .tabItem {
                    Label("Record", systemImage: "video.fill")
                }
                .tag(Tab.record)

            LessonsView(showProfile: $showProfile)
                .tabItem {
                    Label("Lessons", systemImage: "book.fill")
                }
                .tag(Tab.lessons)
        }
        .tint(LOLTheme.accent)
        .sheet(isPresented: $showProfile) {
            ProfileSettingsSheet {
                Task { await appModel.refreshCoupleSession() }
            }
            .environmentObject(session)
        }
    }
}
