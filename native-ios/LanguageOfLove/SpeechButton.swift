import SwiftUI

/// A round speaker button that reads `phrase` aloud via `SpeechPlayer`.
/// Tapping while speaking stops playback; tapping again restarts.
///
/// Use `.onLight` when placed on a white/gray background (practice drill view).
/// Use `.onDark` when placed on a dark overlay (recording screen phrase card).
struct SpeechButton: View {
    let phrase: String
    let langCode: String
    var size: CGFloat = 36
    var colorScheme: ButtonColorScheme = .onLight
    /// Called when the user taps to hear pronunciation (before TTS starts).
    var onWillSpeak: (() -> Void)? = nil

    enum ButtonColorScheme {
        case onLight    // dark icon on light background
        case onDark     // white icon on semi-transparent dark background
    }

    @ObservedObject private var player = SpeechPlayer.shared

    var body: some View {
        Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            if player.isSpeaking {
                player.stop()
            } else {
                onWillSpeak?()
                player.speak(phrase, langCode: langCode)
            }
        } label: {
            Image(systemName: player.isSpeaking ? "speaker.wave.2.fill" : "speaker.wave.2")
                .font(.system(size: size * 0.48, weight: .medium))
                .foregroundStyle(iconColor)
                .frame(width: size, height: size)
                .background(backgroundFill)
                .clipShape(Circle())
                .overlay(
                    Circle().stroke(
                        borderColor,
                        lineWidth: 0.5
                    )
                )
        }
        .buttonStyle(.plain)
        .accessibilityLabel(player.isSpeaking ? "Stop" : "Hear pronunciation")
    }

    private var iconColor: Color {
        switch colorScheme {
        case .onLight: return player.isSpeaking ? LOLTheme.accent : LOLTheme.textPrimary
        case .onDark:  return .white
        }
    }

    private var backgroundFill: Color {
        switch colorScheme {
        case .onLight: return player.isSpeaking
            ? LOLTheme.accent.opacity(0.12)
            : Color.black.opacity(0.06)
        case .onDark:  return Color.white.opacity(0.20)
        }
    }

    private var borderColor: Color {
        switch colorScheme {
        case .onLight: return Color.black.opacity(0.07)
        case .onDark:  return Color.white.opacity(0.10)
        }
    }
}
