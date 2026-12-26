import SwiftUI
import PhotosUI
import UIKit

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
    @State private var selectedPhotoItem: PhotosPickerItem?
    @State private var uploadingAvatar = false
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
            ZStack {
                LOLTheme.canvasGradient.ignoresSafeArea()

                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        if let member = session.currentMember {
                            profileHeader(member: member)
                        }

                        // Couple code — frosted glass card
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Couple code")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(LOLTheme.textSecondary)
                                .textCase(.uppercase)
                                .tracking(0.6)

                            if codeLoading && displayInviteCode == "······" {
                                ProgressView()
                                    .padding(.vertical, 8)
                            } else {
                                Text(displayInviteCode)
                                    .font(.system(size: 32, weight: .bold, design: .monospaced))
                                    .tracking(5)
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
                                .foregroundStyle(LOLTheme.deepSlate)
                                .padding(.horizontal, 14)
                                .padding(.vertical, 8)
                                .background(LOLTheme.periwinkle.opacity(0.32), in: Capsule())
                            }
                            .buttonStyle(.plain)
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
                        .padding(18)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(LOLTheme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 20, style: .continuous)
                                .stroke(LOLTheme.cardBorder, lineWidth: 1)
                        )
                        .shadow(color: LOLTheme.deepSlate.opacity(0.05), radius: 10, y: 4)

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
                            .background(LOLTheme.card)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: 16, style: .continuous)
                                    .stroke(LOLTheme.cardBorder, lineWidth: 1)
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
                    .padding(20)
                }
            }
            .navigationTitle("Profile")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cancel") { dismiss() }
                        .foregroundStyle(LOLTheme.deepSlate)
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
                    .foregroundStyle(LOLTheme.accent)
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
                "Couldn't update profile",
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
                        .font(.subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(LOLTheme.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .stroke(Color.red.opacity(0.22), lineWidth: 1)
                        )
                }
                .padding(.horizontal, 20)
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
            .onChange(of: selectedPhotoItem) { _, item in
                guard let item else { return }
                Task { await handlePickedPhoto(item) }
            }
        }
    }

    private func profileHeader(member: CoupleMember) -> some View {
        HStack(spacing: 14) {
            PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                ZStack(alignment: .bottomTrailing) {
                    MemberAvatarView(
                        name: member.name,
                        avatarDataUrl: member.avatarDataUrl,
                        size: 64,
                        isPartner: false,
                        ringColor: .white
                    )
                    .opacity(uploadingAvatar ? 0.55 : 1)

                    if uploadingAvatar {
                        ProgressView()
                            .frame(width: 64, height: 64)
                    }

                    Circle()
                        .fill(LOLTheme.deepSlate)
                        .frame(width: 24, height: 24)
                        .overlay(
                            ScenarioLineIconView(
                                kind: .camera,
                                size: 13,
                                strokeWidth: 1.8,
                                color: .white
                            )
                        )
                        .overlay(Circle().stroke(Color.white, lineWidth: 2))
                }
            }
            .buttonStyle(.plain)
            .disabled(uploadingAvatar)
            .accessibilityLabel("Change profile photo")

            VStack(alignment: .leading, spacing: 6) {
                if linked, let partner = session.partner {
                    HStack(spacing: 6) {
                        Text(member.name)
                            .font(.title3.weight(.semibold))
                            .foregroundStyle(LOLTheme.deepSlate)
                        Image(systemName: "heart.fill")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(LOLTheme.partnerHighlight)
                        Text(partner.name)
                            .font(.title3.weight(.semibold))
                            .foregroundStyle(LOLTheme.deepSlate)
                        if let partnerAvatar = partner.avatarDataUrl, !partnerAvatar.isEmpty {
                            MemberAvatarView(
                                name: partner.name,
                                avatarDataUrl: partnerAvatar,
                                size: 24,
                                isPartner: true,
                                ringColor: .white
                            )
                        }
                    }
                } else {
                    Text(member.name)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(LOLTheme.deepSlate)
                }

                HStack(spacing: 12) {
                    PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                        Text(member.avatarDataUrl?.isEmpty == false ? "Change photo" : "Add profile photo")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(LOLTheme.accent)
                    }
                    .disabled(uploadingAvatar)

                    if member.avatarDataUrl?.isEmpty == false {
                        Button("Remove") {
                            Task { await persistAvatar(nil) }
                        }
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(LOLTheme.textSecondary)
                        .disabled(uploadingAvatar)
                    }
                }
            }
        }
    }

    private func handlePickedPhoto(_ item: PhotosPickerItem) async {
        uploadingAvatar = true
        defer {
            uploadingAvatar = false
            selectedPhotoItem = nil
        }
        do {
            guard let data = try await item.loadTransferable(type: Data.self),
                  let image = UIImage(data: data),
                  let encoded = AvatarImageCodec.encodeJPEGDataURL(from: image) else {
                saveError = "Could not read that photo. Try another image."
                return
            }
            await persistAvatar(encoded)
        } catch {
            saveError = "Could not load that photo."
        }
    }

    private func persistAvatar(_ dataUrl: String?) async {
        guard let state = session.coupleState else { return }
        uploadingAvatar = true
        defer { uploadingAvatar = false }
        do {
            let updated = try await api.updateAvatar(
                coupleId: state.session.coupleId,
                memberId: state.memberId,
                avatarDataUrl: dataUrl
            )
            session.updateSession(updated)
            onSaved()
        } catch {
            session.updateAvatarLocally(avatarDataUrl: dataUrl)
            onSaved()
        }
    }

    /// Persist the new teaching language on the server (which also mirrors it
    /// onto the partner's learning language), then update the local session.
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
}

#if DEBUG
enum ProfileSettingsSheetPreviewSupport {
    static func displayInviteCode(from raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        return trimmed.isEmpty ? "······" : trimmed
    }
}
#endif
