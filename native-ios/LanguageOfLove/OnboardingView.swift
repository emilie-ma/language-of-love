import SwiftUI

struct OnboardingView: View {
    enum Mode { case form, invite, signIn }
    enum FormKind: String, CaseIterable {
        case start = "Start"
        case join = "Join partner"
    }

    enum Field: Hashable {
        case name, email, partnerEmail, inviteCode
    }

    @EnvironmentObject private var session: SessionStore
    @State private var mode: Mode = .form
    @State private var kind: FormKind = .start
    @State private var step = 0

    @State private var name = ""
    @State private var email = ""
    @State private var speaks = "en"
    @State private var learning = "es"
    @State private var partnerEmail = ""
    @State private var inviteCode = ""

    @State private var loading = false
    @State private var error: String?
    @State private var createdCode = ""
    @State private var copiedCode = false
    @State private var emailStatus: EmailStatus = .idle
    @State private var emailError: String?
    @State private var signInMessage: String?

    private enum EmailStatus {
        case idle, sending, sent, manual, error
    }

    @FocusState private var focusedField: Field?

    private let api = APIClient()
    private let horizontalPadding: CGFloat = 28

    var body: some View {
        ZStack {
            LOLTheme.background.ignoresSafeArea()

            if mode == .invite {
                inviteSuccess
            } else if mode == .signIn {
                signInScreen
            } else {
                mainFormLayout
            }
        }
    }

    // MARK: - Layout (inspired curved card)

    private var mainFormLayout: some View {
        VStack(spacing: 0) {
            topBranding
                .padding(.top, 12)
                .padding(.bottom, 28)

            ZStack(alignment: .top) {
                CurvedFormPanel()
                    .fill(LOLTheme.card)
                    .shadow(color: .black.opacity(0.07), radius: 24, y: -4)

                VStack(spacing: 0) {
                    segmentedControl
                        .padding(.horizontal, horizontalPadding)
                        .padding(.top, 32)
                        .padding(.bottom, 12)

                    Button {
                        withAnimation(.easeInOut(duration: 0.2)) {
                            mode = .signIn
                            error = nil
                            signInMessage = nil
                        }
                    } label: {
                        Text("Welcome back — sign in with email")
                            .font(.system(size: 14, weight: .medium))
                            .foregroundStyle(LOLTheme.textSecondary)
                            .underline()
                    }
                    .padding(.bottom, 16)

                    ScrollView {
                        VStack(alignment: .leading, spacing: 28) {
                            stepHeader

                            if let error {
                                Text(error)
                                    .font(.subheadline)
                                    .foregroundStyle(.red)
                            }

                            formFields

                            primaryButton
                                .padding(.top, 8)
                                .padding(.bottom, 32)
                        }
                        .padding(.horizontal, horizontalPadding)
                    }
                    .scrollDismissesKeyboard(.interactively)
                }
            }
            .frame(maxHeight: .infinity)
        }
        .ignoresSafeArea(edges: .bottom)
    }

    private var topBranding: some View {
        VStack(spacing: 10) {
            Image(systemName: "heart.text.square.fill")
                .font(.system(size: 42))
                .foregroundStyle(LOLTheme.accent)
            Text("Language of Love")
                .font(.system(size: 26, weight: .bold))
                .foregroundStyle(LOLTheme.textPrimary)
        }
    }

    private var segmentedControl: some View {
        HStack(spacing: 0) {
            ForEach(FormKind.allCases, id: \.self) { option in
                Button {
                    withAnimation(.easeInOut(duration: 0.2)) {
                        kind = option
                        step = 0
                        error = nil
                        focusedField = nil
                    }
                } label: {
                    Text(option.rawValue)
                        .font(.system(size: option == .join ? 14 : 16, weight: .semibold))
                        .foregroundStyle(kind == option ? LOLTheme.textPrimary : LOLTheme.textSecondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(
                            Capsule()
                                .fill(kind == option ? Color.white : Color.clear)
                                .shadow(color: kind == option ? .black.opacity(0.08) : .clear, radius: 8, y: 2)
                        )
                }
                .buttonStyle(.plain)
            }
        }
        .padding(4)
        .background(LOLTheme.background)
        .clipShape(Capsule())
    }

    private var stepHeader: some View {
        VStack(alignment: .leading, spacing: 6) {
            if kind == .start {
                HStack(spacing: 6) {
                    ForEach(0..<3, id: \.self) { i in
                        Capsule()
                            .fill(i <= step ? LOLTheme.accent : Color.gray.opacity(0.2))
                            .frame(width: i == step ? 28 : 18, height: 4)
                    }
                }
                .padding(.bottom, 4)
            }

            Text(stepTitle)
                .font(.system(size: 28, weight: .bold))
                .foregroundStyle(LOLTheme.textPrimary)

            if !stepSubtitle.isEmpty {
                Text(stepSubtitle)
                    .font(.system(size: 15))
                    .foregroundStyle(LOLTheme.textSecondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var stepTitle: String {
        if kind == .join { return "Join partner" }
        switch step {
        case 0: return "About you"
        case 1: return "Languages"
        default: return "Your partner"
        }
    }

    private var stepSubtitle: String {
        if kind == .join {
            return "Enter the 6-character invite code your partner shared."
        }
        switch step {
        case 0: return "We'll use this to set up your couple space."
        case 1: return ""
        default: return "We'll email your partner their invite code."
        }
    }

    @ViewBuilder
    private var formFields: some View {
        if kind == .start {
            startForm
        } else {
            joinForm
        }
    }

    @ViewBuilder
    private var startForm: some View {
        switch step {
        case 0:
            UnderlineField(title: "Name", placeholder: "Your name", text: $name, focus: $focusedField, equals: .name)
                .textContentType(.name)
                .submitLabel(.next)
                .onSubmit { focusedField = .email }

            UnderlineField(title: "Email", placeholder: "you@example.com", text: $email, focus: $focusedField, equals: .email)
                .textContentType(.emailAddress)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.done)
        case 1:
            LanguagePickerRow(label: "I'm teaching", selection: $speaks, otherSelection: $learning)

            LanguagePickerRow(label: "I'm learning", selection: $learning, otherSelection: $speaks)
        default:
            UnderlineField(title: "Your email", placeholder: "you@example.com", text: $email, focus: $focusedField, equals: .email)
                .textContentType(.emailAddress)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()

            UnderlineField(title: "Partner's email", placeholder: "partner@example.com", text: $partnerEmail, focus: $focusedField, equals: .partnerEmail)
                .textContentType(.emailAddress)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
        }
    }

    private var joinForm: some View {
        VStack(spacing: 28) {
            UnderlineField(title: "Name", placeholder: "Your name", text: $name, focus: $focusedField, equals: .name)
                .textContentType(.name)

            UnderlineField(title: "Invite code", placeholder: "6 characters", text: $inviteCode, focus: $focusedField, equals: .inviteCode)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                .onChange(of: inviteCode) { _, new in
                    inviteCode = String(new.uppercased().prefix(6))
                }
        }
    }

    private var primaryButton: some View {
        VStack(spacing: 14) {
            Button(action: advance) {
                Group {
                    if loading {
                        ProgressView().tint(.white)
                    } else {
                        Text(primaryButtonTitle)
                            .font(.system(size: 17, weight: .semibold))
                    }
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 18)
                .background(canAdvance ? LOLTheme.accent : LOLTheme.accent.opacity(0.45))
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.plain)
            .disabled(loading || !canAdvance)

            if kind == .start && step > 0 {
                Button("Back") {
                    error = nil
                    focusedField = nil
                    step -= 1
                }
                .font(.system(size: 15, weight: .medium))
                .foregroundStyle(LOLTheme.textSecondary)
            }
        }
    }

    private var signInScreen: some View {
        VStack(spacing: 0) {
            topBranding
                .padding(.top, 48)
                .padding(.bottom, 32)

            VStack(alignment: .leading, spacing: 24) {
                Button {
                    mode = .form
                    signInMessage = nil
                    error = nil
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "chevron.left")
                        Text("Back")
                    }
                    .font(.system(size: 15))
                    .foregroundStyle(LOLTheme.textSecondary)
                }
                .buttonStyle(.plain)

                Text("Welcome back")
                    .font(.system(size: 28, weight: .bold))
                    .foregroundStyle(LOLTheme.textPrimary)

                Text("Same email as onboarding — no password. Log out anytime, then sign back in here. For fresh test couples, use Gmail +tags (you+starter@gmail.com).")
                    .font(.system(size: 15))
                    .foregroundStyle(LOLTheme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)

                UnderlineField(
                    title: "Email",
                    placeholder: "you@example.com",
                    text: $email,
                    focus: $focusedField,
                    equals: .email
                )
                .textContentType(.emailAddress)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()

                if let signInMessage {
                    Text(signInMessage)
                        .font(.system(size: 15))
                        .foregroundStyle(signInMessage.contains("error") || signInMessage.contains("Could not") ? .red : LOLTheme.textSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if let error {
                    Text(error)
                        .font(.subheadline)
                        .foregroundStyle(.red)
                }

                Button {
                    Task { await submitSignIn() }
                } label: {
                    Group {
                        if loading {
                            ProgressView().tint(.white)
                        } else {
                            Text("Email me a link")
                                .font(.system(size: 17, weight: .semibold))
                        }
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 18)
                    .background(isValidEmail(email) ? LOLTheme.accent : LOLTheme.accent.opacity(0.4))
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.plain)
                .disabled(!isValidEmail(email) || loading)
            }
            .padding(.horizontal, horizontalPadding)

            Spacer()
        }
    }

    private var inviteSuccess: some View {
        VStack(spacing: 0) {
            topBranding
                .padding(.top, 48)
                .padding(.bottom, 32)

            VStack(spacing: 24) {
                Text("You're all set!")
                    .font(.system(size: 28, weight: .bold))
                    .foregroundStyle(LOLTheme.textPrimary)

                VStack(spacing: 8) {
                    Text("Invite code")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(LOLTheme.textSecondary)
                    Text(createdCode)
                        .font(.system(size: 34, weight: .bold, design: .monospaced))
                        .tracking(4)
                        .foregroundStyle(LOLTheme.textPrimary)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 24)
                .background(LOLTheme.card)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))

                Button {
                    UIPasteboard.general.string = createdCode
                    copiedCode = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                        copiedCode = false
                    }
                } label: {
                    Text(copiedCode ? "Copied" : "Copy code")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 18)
                        .background(LOLTheme.accent)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.plain)

                if emailStatus == .sent {
                    Text("Invite email sent to \(partnerEmail.trimmingCharacters(in: .whitespaces))")
                        .font(.system(size: 15))
                        .foregroundStyle(LOLTheme.accent)
                        .multilineTextAlignment(.center)
                } else if emailStatus == .sending {
                    Text("Sending invite email…")
                        .font(.system(size: 15))
                        .foregroundStyle(LOLTheme.textSecondary)
                } else if emailStatus == .manual {
                    Text("Email isn't set up on the server — copy the code and send it to your partner.")
                        .font(.system(size: 15))
                        .foregroundStyle(LOLTheme.textSecondary)
                        .multilineTextAlignment(.center)
                } else if emailStatus == .error {
                    Text(emailError ?? "Could not send invite email. Copy the code and share it manually.")
                        .font(.system(size: 15))
                        .foregroundStyle(.red)
                        .multilineTextAlignment(.center)
                } else {
                    Text("Share this code with your partner so they can tap Join partner.")
                        .font(.system(size: 15))
                        .foregroundStyle(LOLTheme.textSecondary)
                        .multilineTextAlignment(.center)
                }
            }
            .padding(.horizontal, horizontalPadding)
            .padding(.top, 32)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(
                CurvedFormPanel()
                    .fill(LOLTheme.card)
                    .shadow(color: .black.opacity(0.07), radius: 24, y: -4)
            )

            Spacer(minLength: 0)
        }
        .ignoresSafeArea(edges: .bottom)
    }

    // MARK: - Logic

    private var primaryButtonTitle: String {
        if kind == .join { return "Join" }
        return step < 2 ? "Continue" : "Create space"
    }

    private var canAdvance: Bool {
        if kind == .join {
            return !name.trimmingCharacters(in: .whitespaces).isEmpty
                && inviteCode.trimmingCharacters(in: .whitespaces).count == 6
        }
        switch step {
        case 0: return !name.trimmingCharacters(in: .whitespaces).isEmpty && isValidEmail(email)
        case 1: return !learning.isEmpty && learning != speaks
        default: return isValidEmail(email) && isValidEmail(partnerEmail)
        }
    }

    private func advance() {
        error = nil
        focusedField = nil

        if kind == .join {
            Task { await submitJoin() }
            return
        }
        if step < 2 {
            step += 1
            return
        }
        Task { await submitCreate() }
    }

    private func isValidEmail(_ raw: String) -> Bool {
        let trimmed = raw.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { return false }
        let parts = trimmed.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2,
              !parts[0].isEmpty,
              parts[1].contains(".") else { return false }
        let domainParts = parts[1].split(separator: ".", omittingEmptySubsequences: false)
        return domainParts.count >= 2 && !domainParts[0].isEmpty && !domainParts.last!.isEmpty
    }

    private func submitCreate() async {
        let myEmail = email.trimmingCharacters(in: .whitespaces)
        let partner = partnerEmail.trimmingCharacters(in: .whitespaces)

        guard isValidEmail(myEmail) else {
            error = "Enter a valid email address for yourself."
            return
        }
        guard isValidEmail(partner) else {
            error = "Enter a valid partner email address."
            return
        }

        loading = true
        emailStatus = .sending
        emailError = nil
        defer { loading = false }
        do {
            let res = try await api.createCouple(
                name: name.trimmingCharacters(in: .whitespaces),
                email: myEmail,
                speaks: speaks,
                learning: learning,
                partnerEmail: partner
            )
            session.save(UserCoupleState(memberId: res.memberId, session: res.session), inviteToken: res.inviteToken)
            session.syncChineseVariant(forLanguageCode: speaks)
            session.syncChineseVariant(forLanguageCode: learning)
            createdCode = res.session.inviteCode
            mode = .invite

            let inviteResult = try await api.sendInvite(
                to: partner,
                starterName: name,
                coupleId: res.session.coupleId
            )
            if let newCode = inviteResult.code {
                createdCode = newCode
                let updatedSession = CoupleSession(
                    coupleId: res.session.coupleId,
                    inviteCode: newCode,
                    members: res.session.members,
                    starterEmail: res.session.starterEmail,
                    partnerEmail: res.session.partnerEmail,
                    createdAt: res.session.createdAt
                )
                session.updateSession(updatedSession)
            }
            switch inviteResult.outcome {
            case .sent:
                emailStatus = .sent
            case .notConfigured:
                emailStatus = .manual
            }
        } catch {
            if mode == .invite {
                emailStatus = .error
                emailError = error.localizedDescription
            } else {
                self.error = error.localizedDescription
                emailStatus = .idle
            }
        }
    }

    private func submitSignIn() async {
        guard isValidEmail(email) else {
            error = "Enter a valid email address."
            return
        }
        loading = true
        error = nil
        signInMessage = nil
        defer { loading = false }
        do {
            let res = try await api.sendSignInLink(email: email.trimmingCharacters(in: .whitespaces))
            var msg = res.message ?? "If we found an account for that email, a sign-in link is on its way."
            if let preview = res.previewLink, !preview.isEmpty {
                msg += "\n\nDev link:\n\(preview)"
            }
            signInMessage = msg
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func submitJoin() async {
        loading = true
        defer { loading = false }
        do {
            let res = try await api.joinCouple(
                code: inviteCode.uppercased(),
                name: name.trimmingCharacters(in: .whitespaces),
                inviteToken: nil
            )
            session.save(
                UserCoupleState(memberId: res.memberId, session: res.session),
                inviteToken: res.inviteToken
            )
            if let member = session.currentMember {
                session.syncChineseVariant(forLanguageCode: member.speaks)
                session.syncChineseVariant(forLanguageCode: member.learning)
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Components

/// Curved top edge on the form panel (matches login-screen inspiration).
struct CurvedFormPanel: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        let curveDepth: CGFloat = 36

        path.move(to: CGPoint(x: 0, y: curveDepth))
        path.addQuadCurve(
            to: CGPoint(x: rect.width, y: curveDepth),
            control: CGPoint(x: rect.midX, y: -curveDepth * 0.35)
        )
        path.addLine(to: CGPoint(x: rect.width, y: rect.height))
        path.addLine(to: CGPoint(x: 0, y: rect.height))
        path.closeSubpath()
        return path
    }
}

struct UnderlineField<F: Hashable>: View {
    let title: String
    let placeholder: String
    @Binding var text: String
    var focus: FocusState<F>.Binding
    let equals: F

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(LOLTheme.textPrimary)

            TextField(placeholder, text: $text)
                .font(.system(size: 17))
                .foregroundStyle(LOLTheme.textPrimary)
                .padding(.vertical, 10)
                .focused(focus, equals: equals)

            Rectangle()
                .fill(LOLTheme.textSecondary.opacity(0.28))
                .frame(height: 1)
        }
    }
}
