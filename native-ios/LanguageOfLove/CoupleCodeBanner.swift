import SwiftUI

/// Always-visible couple link code — copy for testing as partner on web.
struct CoupleCodeBanner: View {
    let code: String
    var compact: Bool = false

    @State private var copied = false

    private var displayCode: String {
        let trimmed = code.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        return trimmed.isEmpty ? "······" : trimmed
    }

    var body: some View {
        HStack(spacing: compact ? 8 : 12) {
            if !compact {
                Text("Couple code")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.8))
            }

            Text(displayCode)
                .font(.system(size: compact ? 15 : 22, weight: .bold, design: .monospaced))
                .tracking(compact ? 2 : 4)
                .foregroundStyle(.white)
                .accessibilityIdentifier("couple-code-value")

            Spacer(minLength: 0)

            Button {
                copyCode()
            } label: {
                Image(systemName: copied ? "checkmark.circle.fill" : "doc.on.doc")
                    .font(compact ? .caption : .body)
                    .foregroundStyle(copied ? .green : .white.opacity(0.9))
            }
            .buttonStyle(.plain)
            .disabled(displayCode == "······")
            .accessibilityLabel(copied ? "Copied couple code" : "Copy couple code")
        }
        .padding(.horizontal, compact ? 12 : 14)
        .padding(.vertical, compact ? 8 : 10)
        .background(.ultraThinMaterial)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityIdentifier("couple-code-banner")
    }

    private func copyCode() {
        let trimmed = code.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard !trimmed.isEmpty else { return }
        UIPasteboard.general.string = trimmed
        copied = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            copied = false
        }
    }
}
