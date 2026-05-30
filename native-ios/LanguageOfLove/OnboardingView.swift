import SwiftUI

struct OnboardingView: View {
    enum Mode { case form, invite }
    enum FormKind: String, CaseIterable {
        case start = "Start"
        case join = "Join"
    }

    enum Field: Hashable {
        case name, email, partnerEmail, inviteCode, inviteLink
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
    @State private var inviteLinkPaste = ""

    @State private var loading = false
    @State private var error: String?
    @State private var createdCode = ""
    @State private var createdToken: String?

    @FocusState private var focusedField: Field?

    private let api = APIClient()
    private let horizontalPadding: CGFloat = 28

    var body: some View {
        ZStack {
            LOLTheme.background.ignoresSafeArea()

            if mode == .invite {
                inviteSuccess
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
                        .padding(.bottom, 28)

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
                        .font(.system(size: 16, weight: .semibold))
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

            Text(stepSubtitle)
                .font(.system(size: 15))
                .foregroundStyle(LOLTheme.textSecondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var stepTitle: String {
        if kind == .join { return "Join your partner" }
        switch step {
        case 0: return "About you"
        case 1: return "Languages"
        default: return "Your partner"
        }
    }

    private var stepSubtitle: String {
        if kind == .join {
            return "Enter the invite code your partner sent you."
        }
        switch step {
        case 0: return "We'll use this to set up your couple space."
        case 1: return "Tap each row to pick a language from the list."
        default: return "We'll send them an invite automatically."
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
            LanguagePickerRow(label: "I teach", selection: $speaks, otherSelection: $learning)

            LanguagePickerRow(label: "I want to learn", selection: $learning, otherSelection: $speaks)
        default:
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

            UnderlineField(title: "Invite link", placeholder: "Optional — paste full link", text: $inviteLinkPaste, focus: $focusedField, equals: .inviteLink)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .keyboardType(.URL)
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

                ShareLink(item: AppViewModel.inviteLink(code: createdCode, token: createdToken)) {
                    Text("Share invite link")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 18)
                        .background(LOLTheme.accent)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }

                Text("Your partner can join while you record your first lesson.")
                    .font(.system(size: 15))
                    .foregroundStyle(LOLTheme.textSecondary)
                    .multilineTextAlignment(.center)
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
                && parsedInviteCode.count == 6
        }
        switch step {
        case 0: return !name.trimmingCharacters(in: .whitespaces).isEmpty && email.contains("@")
        case 1: return !learning.isEmpty && learning != speaks
        default: return partnerEmail.contains("@")
        }
    }

    private var parsedInviteCode: String {
        if inviteCode.trimmingCharacters(in: .whitespaces).count == 6 {
            return inviteCode.uppercased()
        }
        return parseInviteLink(inviteLinkPaste).code ?? ""
    }

    private var parsedToken: String? {
        parseInviteLink(inviteLinkPaste).token
    }

    private func parseInviteLink(_ input: String) -> (code: String?, token: String?) {
        let trimmed = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return (nil, nil) }

        let urlString = trimmed.contains("://") ? trimmed : "https://invite.local?\(trimmed)"
        guard let url = URL(string: urlString),
              let comp = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            return (nil, nil)
        }
        let code = (comp.queryItems?.first { $0.name == "code" || $0.name == "join" }?.value ?? "")
            .trimmingCharacters(in: .whitespaces)
            .uppercased()
        let token = comp.queryItems?.first { $0.name == "token" }?.value
        return (code.count == 6 ? code : nil, token)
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

    private func submitCreate() async {
        loading = true
        defer { loading = false }
        do {
            let res = try await api.createCouple(
                name: name.trimmingCharacters(in: .whitespaces),
                email: email.trimmingCharacters(in: .whitespaces),
                speaks: speaks,
                learning: learning,
                partnerEmail: partnerEmail.trimmingCharacters(in: .whitespaces)
            )
            session.save(UserCoupleState(memberId: res.memberId, session: res.session), inviteToken: res.inviteToken)
            session.syncChineseVariant(forLanguageCode: speaks)
            session.syncChineseVariant(forLanguageCode: learning)
            createdCode = res.session.inviteCode
            createdToken = res.inviteToken

            let link = AppViewModel.inviteLink(code: res.session.inviteCode, token: res.inviteToken)
            try? await api.sendInvite(
                to: partnerEmail.trimmingCharacters(in: .whitespaces),
                starterName: name,
                code: res.session.inviteCode,
                link: link
            )

            mode = .invite
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func submitJoin() async {
        loading = true
        defer { loading = false }
        do {
            let res = try await api.joinCouple(
                code: parsedInviteCode,
                name: name.trimmingCharacters(in: .whitespaces),
                inviteToken: parsedToken ?? session.inviteToken
            )
            session.save(UserCoupleState(memberId: res.memberId, session: res.session))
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
