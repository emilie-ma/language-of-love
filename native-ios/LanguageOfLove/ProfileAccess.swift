import SwiftUI

/// Shared profile affordance — same couple code sheet on Record and Lessons.
struct ProfileToolbarButton: View {
    @Binding var showProfile: Bool
    var iconColor: Color = LOLTheme.textPrimary

    var body: some View {
        Button {
            showProfile = true
        } label: {
            LucideIconView(kind: .userRound, size: 22, color: iconColor)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Profile and couple code")
    }
}
