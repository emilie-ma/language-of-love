import SwiftUI

struct MainTabView: View {
    @State private var tab: Tab = .record

    enum Tab {
        case record, lessons
    }

    var body: some View {
        TabView(selection: $tab) {
            RecordView(isActive: tab == .record)
                .tabItem {
                    Label("Record", systemImage: "video.fill")
                }
                .tag(Tab.record)

            LessonsView()
                .tabItem {
                    Label("Lessons", systemImage: "book.fill")
                }
                .tag(Tab.lessons)
        }
        .tint(LOLTheme.accent)
    }
}
