import SwiftUI

struct ProfileSettingsSheet: View {
    @EnvironmentObject private var session: SessionStore
    @Environment(\.dismiss) private var dismiss

    @State private var speaks: String
    @State private var inviteCode = ""
    @State private var codeCopied = false
    @State private var codeLoading = false
    @State private var showChangeConfirm = false
    @State private var savingLanguage = false
    @State private var saveError: String?
    var onSaved: () -> Void

    private let api = APIClient()
    /// Teaching language when the sheet opened — Save only confirms/persists
    /// when the pick actually differs from this.
    private let originalSpeaks: String

    init(onSaved: @escaping () -> Void) {
        let member = SessionStore.shared.currentMember
        let speaks = LanguageCatalog.normalizeLangCode(member?.speaks ?? "en")
        _speaks = State(initialValue: speaks)
        originalSpeaks = speaks
        _inviteCode = State(
            initialValue: SessionStore.shared.coupleState?.session.inviteCode
                .trimmingCharacters(in: .whitespacesAndNewlines)
                .uppercased() ?? ""
        )
        self.onSaved = onSaved
    }

    private var linked: Bool {
        (session.coupleState?.session.members.count ?? 0) >= 2
    }

    /// The learning language is read-only: it mirrors whatever the partner
    /// decides to teach, so only they can change it.
    private var learning: String {
        LanguageCatalog.normalizeLangCode(session.currentMember?.learning ?? "es")
    }

    private var teachingChanged: Bool {
        LanguageCatalog.normalizeLangCode(speaks) != originalSpeaks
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

                            VStack(alignment: .leading, spacing: 4) {
                                if linked, let partner = session.partner {
                                    // Name + heart + partner name on one line
                                    HStack(spacing: 6) {
                                        Text(member.name)
                                            .font(.title3.weight(.semibold))
                                        Image(systemName: "heart.fill")
                                            .font(.system(size: 13, weight: .semibold))
                                            .foregroundStyle(LOLTheme.accent)
                                        Text(partner.name)
                                            .font(.title3.weight(.semibold))
                                    }
                                } else {
                                    Text(member.name)
                                        .font(.title3.weight(.semibold))
                                }
                            }
                        }
                    }

                    // Couple code — always visible regardless of member state
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Couple code")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(LOLTheme.textSecondary)
                            .textCase(.uppercase)
                            .tracking(0.6)

                        if codeLoading && displayInviteCode == "······" {
                            ProgressView()
                                .padding(.vertical, 8)
                        } else {
                            Text(displayInviteCode)
                                .font(.system(size: 36, weight: .bold, design: .monospaced))
                                .tracking(6)
                                .foregroundStyle(LOLTheme.textPrimary)
                                .accessibilityIdentifier("profile-couple-code")
                        }

                        Button {
                            copyInviteCode()
                        } label: {
                            Label(
                                codeCopied ? "Copied" : "Copy couple code",
                                systemImage: codeCopied ? "checkmark.circle.fill" : "doc.on.doc"
                            )
                            .font(.subheadline.weight(.semibold))
                        }
                        .buttonStyle(.bordered)
                        .tint(LOLTheme.accent)
                        .disabled(displayInviteCode == "······")

                        Text(
                            linked
                                ? "Both of you use this code. Log out, tap Signing back in, then enter your name + code to switch sides."
                                : "Share this code with your partner so they can tap Join partner."
                        )
                        .font(.footnote)
                        .foregroundStyle(LOLTheme.textSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.top, 4)

                    Text("Change the language you teach if you picked the wrong one during setup.")
                        .font(.subheadline)
                        .foregroundStyle(LOLTheme.textSecondary)

                    LanguagePickerRow(label: "I'm teaching", selection: $speaks, otherSelection: .constant(learning))

                    // Read-only: the learning language mirrors what the partner teaches.
                    VStack(alignment: .leading, spacing: 10) {
                        Text("I'm learning")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(LOLTheme.textPrimary)

                        HStack(spacing: 12) {
                            LanguageBadge(code: learning)

                            Text(LanguageCatalog.displayName(for: learning))
                                .font(.system(size: 17, weight: .medium))
                                .foregroundStyle(LOLTheme.textPrimary)

                            Spacer()

                            Image(systemName: "lock.fill")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(LOLTheme.textSecondary)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(LOLTheme.background.opacity(0.6))
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12, style: .continuous)
                                .stroke(LOLTheme.textSecondary.opacity(0.15), lineWidth: 1)
                        )

                        Text(
                            (linked ? session.partner?.name : nil).map {
                                "\($0) decides this — it's whatever they're teaching you."
                            } ?? "Your partner decides this — it's whatever they teach you."
                        )
                        .font(.footnote)
                        .foregroundStyle(LOLTheme.textSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                    }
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
                    Button {
                        if teachingChanged {
                            showChangeConfirm = true
                        } else {
                            dismiss()
                        }
                    } label: {
                        if savingLanguage {
                            ProgressView()
                        } else {
                            Text("Save")
                        }
                    }
                    .fontWeight(.semibold)
                    .disabled(savingLanguage)
                }
            }
            .alert("Change the language you teach?", isPresented: $showChangeConfirm) {
                Button("Cancel", role: .cancel) {}
                Button("Change language", role: .destructive) {
                    Task { await saveTeachingLanguage() }
                }
            } message: {
                Text("Are you sure? Your progress will be set back to 0.")
            }
            .alert(
                "Couldn't update your language",
                isPresented: Binding(
                    get: { saveError != nil },
                    set: { if !$0 { saveError = nil } }
                )
            ) {
                Button("OK", role: .cancel) { saveError = nil }
            } message: {
                Text(saveError ?? "Check your connection and try again.")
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
            .task {
                await refreshInviteCode()
            }
            .onChange(of: session.coupleState?.session.inviteCode) { _, newCode in
                guard let newCode else { return }
                let trimmed = newCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
                if !trimmed.isEmpty {
                    inviteCode = trimmed
                }
            }
        }
    }

    /// Persist the new teaching language on the server (which also mirrors it
    /// onto the partner's learning language), then update the local session.
    /// Saving server-first is what keeps the change from being reverted by the
    /// next couple-session poll — the old local-only save caused exactly that.
    private func saveTeachingLanguage() async {
        guard let state = session.coupleState else {
            dismiss()
            return
        }
        savingLanguage = true
        defer { savingLanguage = false }
        do {
            let updated = try await api.updateTeachingLanguage(
                coupleId: state.session.coupleId,
                memberId: state.memberId,
                speaks: speaks
            )
            session.clearPendingTeachingLanguageSync()
            session.updateSession(updated)
            session.syncChineseVariant(forLanguageCode: speaks)
            onSaved()
            dismiss()
        } catch {
            if shouldUseLocalTeachingLanguageFallback(error) {
                session.updateTeachingLanguageLocally(speaks: speaks)
                session.syncChineseVariant(forLanguageCode: speaks)
                onSaved()
                dismiss()
            } else {
                saveError = userFacingErrorMessage(error)
            }
        }
    }

    /// True when the server doesn't support language updates yet or the device is offline.
    private func shouldUseLocalTeachingLanguageFallback(_ error: Error) -> Bool {
        if let apiErr = error as? APIError {
            switch apiErr {
            case .server(let msg):
                let lower = msg.lowercased()
                return lower.contains("unknown action")
                    || lower.contains("could not complete couple")
            case .invalidURL, .decoding:
                return true
            }
        }
        if error is URLError { return true }
        return false
    }

    private func userFacingErrorMessage(_ error: Error) -> String {
        if let apiErr = error as? APIError {
            return apiErr.localizedDescription
        }
        return error.localizedDescription
    }

    private var displayInviteCode: String {
        let trimmed = inviteCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        return trimmed.isEmpty ? "······" : trimmed
    }

    private func refreshInviteCode() async {
        if let local = session.coupleState?.session.inviteCode
            .trimmingCharacters(in: .whitespacesAndNewlines),
           !local.isEmpty {
            inviteCode = local.uppercased()
        }

        guard let coupleId = session.coupleState?.session.coupleId else { return }
        codeLoading = inviteCode.isEmpty
        defer { codeLoading = false }

        do {
            let fetched = try await api.fetchCouple(coupleId: coupleId)
            let code = fetched.inviteCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
            if !code.isEmpty {
                inviteCode = code
            }
            session.updateSession(fetched)
        } catch {
            // Keep local fallback
        }
    }

    private func copyInviteCode() {
        let code = inviteCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard !code.isEmpty else { return }
        UIPasteboard.general.string = code
        codeCopied = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            codeCopied = false
        }
    }

    private func initials(for name: String) -> String {
        let parts = name.split(separator: " ")
        let letters = parts.prefix(2).compactMap { $0.first.map(String.init) }
        return letters.joined().uppercased().isEmpty ? "?" : letters.joined().uppercased()
    }
}

#if DEBUG
enum ProfileSettingsSheetPreviewSupport {
    static func displayInviteCode(from raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        return trimmed.isEmpty ? "······" : trimmed
    }
}
#endif
