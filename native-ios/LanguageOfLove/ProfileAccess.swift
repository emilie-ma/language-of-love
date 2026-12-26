import SwiftUI

/// Shared profile affordance — shows the member's profile photo when set, else a line icon.
struct ProfileToolbarButton: View {
    @Binding var showProfile: Bool
    var iconColor: Color = LOLTheme.textPrimary
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        Button {
            showProfile = true
        } label: {
            Group {
                if let member = session.currentMember,
                   let avatar = member.avatarDataUrl, !avatar.isEmpty {
                    MemberAvatarView(
                        name: member.name,
                        avatarDataUrl: avatar,
                        size: 30,
                        isPartner: false,
                        ringColor: iconColor == .white || iconColor == .white.opacity(0.9)
                            ? .white
                            : LOLTheme.periwinkle
                    )
                } else {
                    LucideIconView(kind: .userRound, size: 22, color: iconColor)
                }
            }
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Profile and couple code")
    }
}
