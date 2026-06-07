import SwiftUI

/// Two-letter badge — matches web `LanguageBadge` / Mobbin-style labels (no flag emojis).
struct LanguageBadge: View {
    let code: String

    var body: some View {
        Text(LanguageCatalog.langAbbrev(for: code))
            .font(.system(size: 10, weight: .semibold))
            .tracking(0.4)
            .foregroundStyle(LOLTheme.textSecondary)
            .frame(minWidth: 28)
            .padding(.horizontal, 6)
            .padding(.vertical, 4)
            .background(LOLTheme.textSecondary.opacity(0.12))
            .clipShape(RoundedRectangle(cornerRadius: 4, style: .continuous))
    }
}

/// Compact row on the form — tap to open the full language picker sheet.
struct LanguagePickerRow: View {
    let label: String
    @Binding var selection: String
    /// The other language field — used to avoid duplicate picks, not to hide options.
    var otherSelection: Binding<String>?

    @State private var showSheet = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(label)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(LOLTheme.textPrimary)

            Button {
                showSheet = true
            } label: {
                HStack(spacing: 12) {
                    LanguageBadge(code: selection)

                    Text(LanguageCatalog.displayName(for: selection))
                        .font(.system(size: 17, weight: .medium))
                        .foregroundStyle(LOLTheme.textPrimary)

                    Spacer()

                    Text("Change")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(LOLTheme.accent)

                    Image(systemName: "chevron.right")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(LOLTheme.textSecondary)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .background(LOLTheme.background)
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .stroke(LOLTheme.textSecondary.opacity(0.15), lineWidth: 1)
            )
        }
        .sheet(isPresented: $showSheet) {
            LanguageSelectSheet(
                title: label,
                selection: $selection,
                otherSelection: otherSelection
            )
            .environmentObject(SessionStore.shared)
        }
    }
}

/// Full-screen sheet: search pinned at top, list scrolls below.
struct LanguageSelectSheet: View {
    let title: String
    @Binding var selection: String
    var otherSelection: Binding<String>?

    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var session: SessionStore
    @State private var search = ""
    @FocusState private var searchFocused: Bool

    private var filtered: [LanguageOption] {
        LanguageCatalog.supported.filter { lang in
            let query = search.trimmingCharacters(in: .whitespaces)
            if query.isEmpty { return true }
            return lang.displayName.localizedCaseInsensitiveContains(query)
        }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                searchBar
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
                    .padding(.bottom, 12)

                if filtered.isEmpty {
                    Spacer()
                    Text("No languages match “\(search)”")
                        .font(.subheadline)
                        .foregroundStyle(LOLTheme.textSecondary)
                    Spacer()
                } else {
                    List(filtered) { lang in
                        languageRow(lang)
                            .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: 0, trailing: 0))
                            .listRowSeparator(.hidden)
                            .listRowBackground(rowBackground(for: lang))
                    }
                    .listStyle(.plain)
                    .scrollContentBackground(.hidden)
                    .scrollDismissesKeyboard(.interactively)
                }
            }
            .background(LOLTheme.background)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cancel") { dismiss() }
                        .foregroundStyle(LOLTheme.textSecondary)
                }
            }
        }
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
    }

    private var searchBar: some View {
        HStack(spacing: 10) {
            TextField("Find a language", text: $search)
                .font(.system(size: 16))
                .foregroundStyle(LOLTheme.textPrimary)
                .focused($searchFocused)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
                .submitLabel(.search)

            Button {
                searchFocused = false
            } label: {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(LOLTheme.textSecondary)
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .background(LOLTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private func rowBackground(for lang: LanguageOption) -> some View {
        let isSelected = selection == lang.code
        return Group {
            if isSelected {
                LOLTheme.accent.opacity(0.12)
            } else {
                LOLTheme.background
            }
        }
    }

    private func languageRow(_ lang: LanguageOption) -> some View {
        let isSelected = selection == lang.code

        return Button {
            searchFocused = false
            selection = lang.code
            if let variant = lang.chineseVariant {
                session.chineseVariant = variant
            }
            if let otherSelection, otherSelection.wrappedValue == lang.code,
               let alternate = LanguageCatalog.supported.first(where: { $0.code != lang.code }) {
                otherSelection.wrappedValue = alternate.code
            }
            dismiss()
        } label: {
            HStack(spacing: 14) {
                LanguageBadge(code: lang.code)

                Text(lang.displayName)
                    .font(.system(size: 17, weight: isSelected ? .semibold : .regular))
                    .foregroundStyle(LOLTheme.textPrimary)

                Spacer()

                if isSelected {
                    Image(systemName: "checkmark")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(LOLTheme.accent)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.borderless)
    }
}
