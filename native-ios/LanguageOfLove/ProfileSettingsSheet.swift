import SwiftUI

struct ProfileSettingsSheet: View {
    @EnvironmentObject private var session: SessionStore
    @Environment(\.dismiss) private var dismiss

    @State private var speaks: String
    @State private var learning: String
    var onSaved: () -> Void

    init(onSaved: @escaping () -> Void) {
        let member = SessionStore.shared.currentMember
        _speaks = State(initialValue: member?.speaks ?? "en")
        _learning = State(initialValue: member?.learning ?? "es")
        self.onSaved = onSaved
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    if let member = session.currentMember {
                        HStack(spacing: 14) {
                            Text(initials(for: member.name))
                                .font(.headline)
                                .foregroundStyle(.white)
                                .frame(width: 48, height: 48)
                                .background(LOLTheme.accent.opacity(0.85))
                                .clipShape(Circle())

                            VStack(alignment: .leading, spacing: 2) {
                                Text(member.name)
                                    .font(.title3.weight(.semibold))
                                Text(member.role == .starter ? "Starter" : "Partner")
                                    .font(.subheadline)
                                    .foregroundStyle(LOLTheme.textSecondary)
                            }
                        }
                    }

                    Text("Update your languages if you picked the wrong ones during setup.")
                        .font(.subheadline)
                        .foregroundStyle(LOLTheme.textSecondary)

                    LanguagePickerRow(label: "I'm teaching", selection: $speaks, otherSelection: $learning)

                    LanguagePickerRow(label: "I'm learning", selection: $learning, otherSelection: $speaks)
                }
                .padding(24)
            }
            .background(LOLTheme.background)
            .navigationTitle("Profile")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Save") {
                        session.updateCurrentMemberLanguages(speaks: speaks, learning: learning)
                        session.syncChineseVariant(forLanguageCode: speaks)
                        session.syncChineseVariant(forLanguageCode: learning)
                        onSaved()
                        dismiss()
                    }
                    .fontWeight(.semibold)
                }
            }
            .safeAreaInset(edge: .bottom) {
                Button(role: .destructive) {
                    session.clear()
                    dismiss()
                } label: {
                    Text("Log out")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                .padding(.horizontal, 24)
                .padding(.bottom, 12)
            }
        }
    }

    private func initials(for name: String) -> String {
        let parts = name.split(separator: " ")
        let letters = parts.prefix(2).compactMap { $0.first.map(String.init) }
        return letters.joined().uppercased().isEmpty ? "?" : letters.joined().uppercased()
    }
}
