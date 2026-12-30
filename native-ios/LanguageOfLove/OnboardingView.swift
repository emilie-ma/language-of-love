import SwiftUI
import PhotosUI
import UIKit

struct OnboardingView: View {
    enum Mode { case auth, verifyEmail, photo, pair, inviteReady }
    enum PairTab: String, CaseIterable {
        case invite = "Invite partner"
        case accept = "Accept invite"
    }

    enum Field: Hashable {
        case name, email, otpCode, partnerEmail, partnerName, inviteToken
    }

    @EnvironmentObject private var session: SessionStore
    @ObservedObject private var auth = AuthManager.shared

    @State private var mode: Mode = .auth
    @State private var pairTab: PairTab = .invite

    // Account / Auth state
    @State private var name = ""
    @State private var email = ""
    @State private var otpCode = ""
    @State private var loading = false
    @State private var error: String?
    @State private var infoMessage: String?

    // Profile photo onboarding step state
    @State private var onboardingAvatarUrl: String?
    @State private var selectedPhotoItem: PhotosPickerItem?
    @State private var pendingCropImage: IdentifiableUIImage?
    @State private var pendingCoupleAfterPhoto: UserCoupleState?

    // Secure partner pairing state
    @State private var speaks = "en"
    @State private var learning = "zh-CN"
    @State private var partnerName = ""
    @State private var partnerEmail = ""
    @State private var createdInvite: CreatedPartnerInvite?
    @State private var copiedLink = false

    // Accept invite state
    @State private var inviteInput = ""
    @State private var invitePreview: PartnerInvitePreview?

    @FocusState private var focusedField: Field?

    private let api = APIClient()

    var body: some View {
        ZStack {
            LOLTheme.canvasGradient.ignoresSafeArea()

            switch mode {
            case .auth:
                authScreen
            case .verifyEmail:
                verifyEmailScreen
            case .photo:
                photoSetupScreen
            case .pair:
                pairScreen
            case .inviteReady:
                inviteReadyScreen
            }
        }
        .onAppear {
            if let incoming = auth.pendingIncomingInviteToken, !incoming.isEmpty {
                inviteInput = incoming
                pairTab = .accept
            }
            if auth.isAuthenticated && session.coupleState == nil {
                name = auth.account?.name ?? name
                email = auth.account?.email ?? email
                mode = .pair
            }
        }
        .onChange(of: auth.pendingIncomingInviteToken) { _, incoming in
            guard let incoming, !incoming.isEmpty else { return }
            inviteInput = incoming
            pairTab = .accept
            if auth.isAuthenticated {
                mode = .pair
                Task { await loadInvitePreview() }
            }
        }
        .onChange(of: selectedPhotoItem) { _, item in
            guard let item else { return }
            Task { await handlePickedPhoto(item) }
        }
        .fullScreenCover(item: $pendingCropImage) { wrapped in
            ProfilePhotoCropSheet(
                image: wrapped.image,
                onCancel: { pendingCropImage = nil },
                onSave: { encoded in
                    pendingCropImage = nil
                    onboardingAvatarUrl = encoded
                }
            )
        }
    }

    // MARK: - Step 1: Sign In / Create Account (Apple + Google + Email 6-Digit Code)

    private var authScreen: some View {
        ScrollView {
            VStack(spacing: 22) {
                topBranding
                    .padding(.top, 26)

                VStack(spacing: 14) {
                    // Continue with Apple
                    Button {
                        Task { await handleAppleSignIn() }
                    } label: {
                        HStack(spacing: 10) {
                            Image(systemName: "apple.logo")
                                .font(.system(size: 18, weight: .semibold))
                            Text("Continue with Apple")
                                .font(.system(size: 16, weight: .semibold))
                        }
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 15)
                        .background(LOLTheme.deepSlate, in: Capsule())
                        .shadow(color: LOLTheme.deepSlate.opacity(0.18), radius: 10, y: 4)
                    }
                    .buttonStyle(.plain)
                    .disabled(loading)

                    // Continue with Google
                    Button {
                        Task { await handleGoogleSignIn() }
                    } label: {
                        HStack(spacing: 10) {
                            GoogleGlyph()
                                .frame(width: 19, height: 19)
                            Text("Continue with Google")
                                .font(.system(size: 16, weight: .semibold))
                                .foregroundStyle(LOLTheme.deepSlate)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 15)
                        .background(Color.white.opacity(0.92), in: Capsule())
                        .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
                        .shadow(color: LOLTheme.deepSlate.opacity(0.06), radius: 8, y: 3)
                    }
                    .buttonStyle(.plain)
                    .disabled(loading)

                    // Divider
                    HStack(spacing: 12) {
                        Rectangle().fill(LOLTheme.deepSlate.opacity(0.12)).frame(height: 1)
                        Text("or continue with email")
                            .font(.caption.weight(.medium))
                            .foregroundStyle(LOLTheme.textSecondary)
                        Rectangle().fill(LOLTheme.deepSlate.opacity(0.12)).frame(height: 1)
                    }
                    .padding(.vertical, 6)

                    // Name + Email fields
                    VStack(spacing: 14) {
                        glassTextField(
                            title: "Your name",
                            placeholder: "Emilie",
                            text: $name,
                            field: .name,
                            keyboard: .default,
                            autocap: .words
                        )

                        glassTextField(
                            title: "Email address",
                            placeholder: "you@example.com",
                            text: $email,
                            field: .email,
                            keyboard: .emailAddress,
                            autocap: .never
                        )
                    }

                    if let error {
                        Text(error)
                            .font(.footnote.weight(.medium))
                            .foregroundStyle(Color(red: 0.78, green: 0.22, blue: 0.30))
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    Button {
                        Task { await handleRequestEmailCode() }
                    } label: {
                        HStack(spacing: 8) {
                            if loading { ProgressView().tint(.white) }
                            Text("Send 6-digit sign-in code")
                                .font(.system(size: 16, weight: .semibold))
                        }
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 15)
                        .background(LOLTheme.heroGradient, in: Capsule())
                        .shadow(color: LOLTheme.lavender.opacity(0.35), radius: 12, y: 5)
                    }
                    .buttonStyle(.plain)
                    .disabled(loading || !isValidEmail(email))
                    .opacity(isValidEmail(email) ? 1 : 0.55)
                    .padding(.top, 4)
                }
                .padding(22)
                .background(LOLTheme.card, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 28, style: .continuous)
                        .stroke(LOLTheme.cardBorder, lineWidth: 1)
                )
                .shadow(color: LOLTheme.deepSlate.opacity(0.06), radius: 18, y: 8)
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
            }
        }
        .scrollDismissesKeyboard(.interactively)
    }

    // MARK: - Step 1B: 6-Digit Email Verification

    private var verifyEmailScreen: some View {
        VStack(spacing: 22) {
            HStack {
                Button {
                    withAnimation { mode = .auth; error = nil }
                } label: {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(LOLTheme.deepSlate)
                        .frame(width: 40, height: 40)
                        .background(LOLTheme.card, in: Circle())
                        .overlay(Circle().stroke(LOLTheme.cardBorder, lineWidth: 1))
                }
                .buttonStyle(.plain)
                Spacer()
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)

            Spacer()

            VStack(spacing: 16) {
                Text("Check your email")
                    .font(.system(size: 26, weight: .bold))
                    .foregroundStyle(LOLTheme.deepSlate)

                Text("We sent a 6-digit code to **\(email.trimmingCharacters(in: .whitespaces))**")
                    .font(.subheadline)
                    .foregroundStyle(LOLTheme.textSecondary)
                    .multilineTextAlignment(.center)

                TextField("000000", text: $otpCode)
                    .keyboardType(.numberPad)
                    .textContentType(.oneTimeCode)
                    .multilineTextAlignment(.center)
                    .font(.system(size: 32, weight: .bold, design: .monospaced))
                    .foregroundStyle(LOLTheme.deepSlate)
                    .padding(.vertical, 16)
                    .background(Color.white.opacity(0.85), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 18, style: .continuous)
                            .stroke(LOLTheme.cardBorder, lineWidth: 1)
                    )
                    .focused($focusedField, equals: .otpCode)
                    .onChange(of: otpCode) { _, val in
                        let digits = val.filter(\.isNumber)
                        if digits.count > 6 { otpCode = String(digits.prefix(6)) }
                        else if digits != val { otpCode = digits }
                    }

                if let error {
                    Text(error)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(Color(red: 0.78, green: 0.22, blue: 0.30))
                }
                if let infoMessage {
                    Text(infoMessage)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(LOLTheme.accent)
                }

                Button {
                    Task { await handleVerifyEmailCode() }
                } label: {
                    HStack(spacing: 8) {
                        if loading { ProgressView().tint(.white) }
                        Text("Verify & continue")
                            .font(.system(size: 16, weight: .semibold))
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 15)
                    .background(LOLTheme.heroGradient, in: Capsule())
                }
                .buttonStyle(.plain)
                .disabled(loading || otpCode.count != 6)
                .opacity(otpCode.count == 6 ? 1 : 0.55)

                Button("Resend code") {
                    Task { await handleRequestEmailCode(isResend: true) }
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(LOLTheme.accent)
                .disabled(loading)
                .padding(.top, 4)
            }
            .padding(24)
            .background(LOLTheme.card, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).stroke(LOLTheme.cardBorder, lineWidth: 1))
            .padding(.horizontal, 20)

            Spacer()
        }
        .onAppear { focusedField = .otpCode }
    }

    // MARK: - Step 2: Profile Photo Setup (with Circular Cropper)

    private var photoSetupScreen: some View {
        VStack(spacing: 24) {
            Spacer()

            VStack(spacing: 12) {
                Text("Add a profile photo")
                    .font(.system(size: 28, weight: .bold))
                    .foregroundStyle(LOLTheme.deepSlate)

                Text("Your partner will see this on your lessons and messages.")
                    .font(.subheadline)
                    .foregroundStyle(LOLTheme.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 32)
            }

            MemberAvatarView(
                name: resolvedDisplayName,
                avatarDataUrl: onboardingAvatarUrl,
                size: 132,
                isPartner: false,
                ringColor: .white
            )
            .shadow(color: LOLTheme.deepSlate.opacity(0.14), radius: 18, y: 8)

            PhotosPicker(selection: $selectedPhotoItem, matching: .images, photoLibrary: .shared()) {
                HStack(spacing: 8) {
                    Image(systemName: "photo.on.rectangle.angled")
                    Text(onboardingAvatarUrl == nil ? "Choose photo" : "Change photo")
                        .font(.system(size: 16, weight: .semibold))
                }
                .foregroundStyle(LOLTheme.deepSlate)
                .padding(.horizontal, 24)
                .padding(.vertical, 13)
                .background(LOLTheme.card, in: Capsule())
                .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
            }

            Spacer()

            VStack(spacing: 12) {
                Button {
                    Task { await finishPhotoStep(skip: false) }
                } label: {
                    HStack(spacing: 8) {
                        if loading { ProgressView().tint(.white) }
                        Text(onboardingAvatarUrl == nil ? "Continue" : "Save & continue")
                            .font(.system(size: 16, weight: .semibold))
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 15)
                    .background(LOLTheme.heroGradient, in: Capsule())
                }
                .buttonStyle(.plain)
                .disabled(loading)

                Button("Skip for now") {
                    Task { await finishPhotoStep(skip: true) }
                }
                .font(.subheadline.weight(.medium))
                .foregroundStyle(LOLTheme.textSecondary)
                .disabled(loading)
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 32)
        }
    }

    // MARK: - Step 3: Secure Partner Pairing (Single-Use 24h Invite Links)

    private var pairScreen: some View {
        ScrollView {
            VStack(spacing: 18) {
                VStack(spacing: 6) {
                    Text("Connect with your partner")
                        .font(.system(size: 26, weight: .bold))
                        .foregroundStyle(LOLTheme.deepSlate)
                    Text("Signed in as \(auth.account?.email ?? email)")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(LOLTheme.textSecondary)
                }
                .padding(.top, 24)

                // Invite vs Accept segmented pill
                HStack(spacing: 6) {
                    ForEach(PairTab.allCases, id: \.self) { tab in
                        let selected = pairTab == tab
                        Button {
                            withAnimation(.easeInOut(duration: 0.18)) {
                                pairTab = tab
                                error = nil
                            }
                        } label: {
                            Text(tab.rawValue)
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(selected ? .white : LOLTheme.deepSlate.opacity(0.75))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background {
                                    if selected { Capsule().fill(LOLTheme.heroGradient) }
                                }
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(4)
                .background(LOLTheme.card, in: Capsule())
                .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
                .padding(.horizontal, 20)

                VStack(spacing: 16) {
                    if pairTab == .invite {
                        invitePartnerForm
                    } else {
                        acceptInviteForm
                    }

                    if let error {
                        Text(error)
                            .font(.footnote.weight(.medium))
                            .foregroundStyle(Color(red: 0.78, green: 0.22, blue: 0.30))
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .padding(22)
                .background(LOLTheme.card, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).stroke(LOLTheme.cardBorder, lineWidth: 1))
                .padding(.horizontal, 20)

                Button("Sign out") {
                    auth.signOut()
                    mode = .auth
                }
                .font(.footnote.weight(.medium))
                .foregroundStyle(LOLTheme.textSecondary)
                .padding(.top, 4)
                .padding(.bottom, 28)
            }
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private var invitePartnerForm: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Languages")
                .font(.headline)
                .foregroundStyle(LOLTheme.deepSlate)

            HStack {
                Text("I'll teach")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(LOLTheme.textSecondary)
                Spacer()
                Picker("I teach", selection: $speaks) {
                    ForEach(LanguageCatalog.all) { lang in
                        Text(lang.name).tag(lang.code)
                    }
                }
                .tint(LOLTheme.accent)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(Color.white.opacity(0.75), in: RoundedRectangle(cornerRadius: 14, style: .continuous))

            HStack {
                Text("I'm learning")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(LOLTheme.textSecondary)
                Spacer()
                Picker("I learn", selection: $learning) {
                    ForEach(LanguageCatalog.all) { lang in
                        Text(lang.name).tag(lang.code)
                    }
                }
                .tint(LOLTheme.accent)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(Color.white.opacity(0.75), in: RoundedRectangle(cornerRadius: 14, style: .continuous))

            glassTextField(
                title: "Partner's name (optional)",
                placeholder: "Alex",
                text: $partnerName,
                field: .partnerName,
                keyboard: .default,
                autocap: .words
            )

            glassTextField(
                title: "Partner's email (optional — emails them the link)",
                placeholder: "partner@example.com",
                text: $partnerEmail,
                field: .partnerEmail,
                keyboard: .emailAddress,
                autocap: .never
            )

            Button {
                Task { await handleCreatePartnerInvite() }
            } label: {
                HStack(spacing: 8) {
                    if loading { ProgressView().tint(.white) }
                    Text("Create private invite link")
                        .font(.system(size: 16, weight: .semibold))
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 15)
                .background(LOLTheme.heroGradient, in: Capsule())
            }
            .buttonStyle(.plain)
            .disabled(loading)
            .padding(.top, 4)
        }
    }

    private var acceptInviteForm: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Paste your partner's invite link or 8-character one-time code")
                .font(.subheadline)
                .foregroundStyle(LOLTheme.textSecondary)

            glassTextField(
                title: "Invite link or code",
                placeholder: "https://language-of-love.vercel.app/join?invite=…",
                text: $inviteInput,
                field: .inviteToken,
                keyboard: .URL,
                autocap: .never
            )

            if let preview = invitePreview {
                HStack(spacing: 12) {
                    MemberAvatarView(name: preview.inviterName, avatarDataUrl: nil, size: 42, isPartner: true, ringColor: .white)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(preview.inviterName) invited you")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(LOLTheme.deepSlate)
                        Text("Single-use private invite · Active")
                            .font(.caption)
                            .foregroundStyle(Color(red: 0.14, green: 0.56, blue: 0.44))
                    }
                    Spacer()
                }
                .padding(12)
                .background(LOLTheme.seafoam.opacity(0.28), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }

            Button {
                Task { await handleAcceptPartnerInvite() }
            } label: {
                HStack(spacing: 8) {
                    if loading { ProgressView().tint(.white) }
                    Text("Accept & Connect")
                        .font(.system(size: 16, weight: .semibold))
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 15)
                .background(LOLTheme.heroGradient, in: Capsule())
            }
            .buttonStyle(.plain)
            .disabled(loading || inviteInput.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
    }

    // MARK: - Step 3B: Invite Ready (Share Link + One-Time Code)

    private var inviteReadyScreen: some View {
        VStack(spacing: 22) {
            Spacer()

            VStack(spacing: 14) {
                ZStack {
                    Circle()
                        .fill(LOLTheme.seafoam.opacity(0.35))
                        .frame(width: 72, height: 72)
                    ScenarioLineIconView(kind: .check, size: 32, strokeWidth: 2.6, color: LOLTheme.deepSlate)
                }

                Text("Private invite ready")
                    .font(.system(size: 26, weight: .bold))
                    .foregroundStyle(LOLTheme.deepSlate)

                Text(
                    createdInvite?.emailSent == true
                        ? "We emailed the single-use invite link to \(partnerEmail). You can also share it directly below."
                        : "Share this single-use link with your partner (valid for 24 hours)."
                )
                .font(.subheadline)
                .foregroundStyle(LOLTheme.textSecondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 16)

                if let inv = createdInvite {
                    VStack(spacing: 8) {
                        Text("ONE-TIME PAIRING CODE")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(LOLTheme.textSecondary)
                            .tracking(1)
                        Text(inv.shortCode)
                            .font(.system(size: 28, weight: .bold, design: .monospaced))
                            .tracking(4)
                            .foregroundStyle(LOLTheme.deepSlate)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 16)
                    .background(Color.white.opacity(0.85), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(LOLTheme.cardBorder, lineWidth: 1))

                    HStack(spacing: 10) {
                        if let shareURL = URL(string: inv.inviteUrl) {
                            ShareLink(
                                item: shareURL,
                                message: Text("Join me on Language of Love! One-time code: \(inv.shortCode)")
                            ) {
                                Label("Share link", systemImage: "square.and.arrow.up")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.white)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 13)
                                    .background(LOLTheme.heroGradient, in: Capsule())
                            }
                        }

                        Button {
                            UIPasteboard.general.string = inv.inviteUrl
                            copiedLink = true
                        } label: {
                            Label(copiedLink ? "Copied" : "Copy link", systemImage: copiedLink ? "checkmark" : "doc.on.doc")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(LOLTheme.deepSlate)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 13)
                                .background(Color.white.opacity(0.9), in: Capsule())
                                .overlay(Capsule().stroke(LOLTheme.cardBorder, lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(24)
            .background(LOLTheme.card, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).stroke(LOLTheme.cardBorder, lineWidth: 1))
            .padding(.horizontal, 20)

            Spacer()

            Button {
                if let cs = createdInvite?.coupleState {
                    session.save(UserCoupleState(memberId: cs.memberId, session: cs.session))
                }
            } label: {
                Text("Continue to Language of Love")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 15)
                    .background(LOLTheme.deepSlate, in: Capsule())
            }
            .buttonStyle(.plain)
            .padding(.horizontal, 24)
            .padding(.bottom, 32)
        }
    }

    // MARK: - Helpers & Actions

    private var topBranding: some View {
        VStack(spacing: 8) {
            Text("language of love")
                .font(.system(size: 32, weight: .bold))
                .foregroundStyle(LOLTheme.deepSlate)
            Text("Learn your partner's language, one clip at a time.")
                .font(.subheadline)
                .foregroundStyle(LOLTheme.textSecondary)
        }
    }

    private var resolvedDisplayName: String {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { return trimmed }
        return auth.account?.name ?? "You"
    }

    private func glassTextField(
        title: String,
        placeholder: String,
        text: Binding<String>,
        field: Field,
        keyboard: UIKeyboardType,
        autocap: TextInputAutocapitalization
    ) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.caption.weight(.semibold))
                .foregroundStyle(LOLTheme.textSecondary)
            TextField(placeholder, text: text)
                .keyboardType(keyboard)
                .textInputAutocapitalization(autocap)
                .autocorrectionDisabled(keyboard == .emailAddress || keyboard == .URL)
                .font(.system(size: 16))
                .foregroundStyle(LOLTheme.deepSlate)
                .padding(.horizontal, 14)
                .padding(.vertical, 12)
                .background(Color.white.opacity(0.84), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(LOLTheme.cardBorder, lineWidth: 1))
                .focused($focusedField, equals: field)
        }
    }

    private func isValidEmail(_ value: String) -> Bool {
        let t = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return t.contains("@") && t.contains(".") && !t.contains(" ")
    }

    private func handleAppleSignIn() async {
        loading = true; error = nil
        defer { loading = false }
        do {
            let res = try await auth.signInWithApple()
            advanceAfterAuth(res)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func handleGoogleSignIn() async {
        loading = true; error = nil
        defer { loading = false }
        do {
            let res = try await auth.signInWithGoogle()
            advanceAfterAuth(res)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func handleRequestEmailCode(isResend: Bool = false) async {
        loading = true; error = nil; infoMessage = nil
        defer { loading = false }
        do {
            try await auth.requestEmailCode(email: email, name: name)
            if isResend {
                infoMessage = "Fresh 6-digit code sent!"
            } else {
                otpCode = ""
                withAnimation { mode = .verifyEmail }
            }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func handleVerifyEmailCode() async {
        loading = true; error = nil
        defer { loading = false }
        do {
            let res = try await auth.verifyEmailCode(email: email, code: otpCode, name: name)
            advanceAfterAuth(res)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func advanceAfterAuth(_ res: AuthSessionResponse) {
        name = res.account.name
        email = res.account.email
        if let cs = res.coupleState {
            let userState = UserCoupleState(memberId: cs.memberId, session: cs.session)
            let hasAvatar = cs.session.members.first(where: { $0.id == cs.memberId })?.avatarDataUrl?.isEmpty == false
            if hasAvatar {
                session.save(userState)
            } else {
                pendingCoupleAfterPhoto = userState
                withAnimation { mode = .photo }
            }
        } else {
            withAnimation { mode = .photo }
        }
    }

    private func handlePickedPhoto(_ item: PhotosPickerItem) async {
        defer { selectedPhotoItem = nil }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let image = UIImage(data: data) else { return }
        pendingCropImage = IdentifiableUIImage(image: image)
    }

    private func finishPhotoStep(skip: Bool) async {
        loading = true
        defer { loading = false }
        if !skip, let encoded = onboardingAvatarUrl, let cs = pendingCoupleAfterPhoto {
            if let updated = try? await api.updateAvatar(
                coupleId: cs.session.coupleId,
                memberId: cs.memberId,
                avatarDataUrl: encoded
            ) {
                pendingCoupleAfterPhoto = UserCoupleState(memberId: cs.memberId, session: updated)
            }
        }

        if let cs = pendingCoupleAfterPhoto {
            session.save(cs)
            if !skip, let encoded = onboardingAvatarUrl {
                session.updateAvatarLocally(encoded)
            }
        } else {
            withAnimation { mode = .pair }
        }
    }

    private func handleCreatePartnerInvite() async {
        loading = true; error = nil
        defer { loading = false }
        do {
            let inv = try await auth.createPartnerInvite(
                speaks: speaks,
                learning: learning,
                name: resolvedDisplayName,
                partnerEmail: partnerEmail.isEmpty ? nil : partnerEmail,
                partnerName: partnerName.isEmpty ? nil : partnerName
            )
            createdInvite = inv
            if let encoded = onboardingAvatarUrl, let cs = inv.coupleState {
                _ = try? await api.updateAvatar(
                    coupleId: cs.session.coupleId,
                    memberId: cs.memberId,
                    avatarDataUrl: encoded
                )
            }
            withAnimation { mode = .inviteReady }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func loadInvitePreview() async {
        let trimmed = inviteInput.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        invitePreview = try? await auth.previewPartnerInvite(tokenOrCode: trimmed)
    }

    private func handleAcceptPartnerInvite() async {
        loading = true; error = nil
        defer { loading = false }
        do {
            let res = try await auth.acceptPartnerInvite(tokenOrCode: inviteInput, name: resolvedDisplayName)
            auth.pendingIncomingInviteToken = nil
            if let cs = res.coupleState {
                if let encoded = onboardingAvatarUrl {
                    _ = try? await api.updateAvatar(
                        coupleId: cs.session.coupleId,
                        memberId: cs.memberId,
                        avatarDataUrl: encoded
                    )
                }
                session.save(UserCoupleState(memberId: cs.memberId, session: cs.session))
                if let encoded = onboardingAvatarUrl {
                    session.updateAvatarLocally(encoded)
                }
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// Minimal crisp vector "G" badge for Continue with Google.
private struct GoogleGlyph: View {
    var body: some View {
        ZStack {
            Circle()
                .trim(from: 0.05, to: 0.92)
                .stroke(
                    AngularGradient(
                        colors: [
                            Color(red: 0.26, green: 0.52, blue: 0.96),
                            Color(red: 0.20, green: 0.66, blue: 0.33),
                            Color(red: 0.98, green: 0.74, blue: 0.02),
                            Color(red: 0.92, green: 0.26, blue: 0.21),
                        ],
                        center: .center
                    ),
                    style: StrokeStyle(lineWidth: 3.1, lineCap: .round)
                )
            Rectangle()
                .fill(Color(red: 0.26, green: 0.52, blue: 0.96))
                .frame(width: 8, height: 2.8)
                .offset(x: 4, y: 0.5)
        }
    }
}
