import SwiftUI

/// Pastel Glass design tokens for Language of Love.
enum LOLTheme {
    // Core Pastel Glass palette
    static let periwinkle = Color(red: 0.682, green: 0.765, blue: 1.000)   // #AEC3FF Primary Accent
    static let lavender = Color(red: 0.784, green: 0.729, blue: 0.969)     // #C8BAF7 Secondary Accent
    static let blushRose = Color(red: 0.973, green: 0.765, blue: 0.824)    // #F8C3D2 Highlight / Partner
    static let seafoam = Color(red: 0.816, green: 0.902, blue: 0.882)      // #D0E6E1 Progress & Subtle Accent
    static let deepSlate = Color(red: 0.145, green: 0.141, blue: 0.220)    // #252438 Typography & Contrast

    // Surfaces & semantic aliases
    static let background = Color(red: 0.957, green: 0.965, blue: 0.988)   // Soft frosted cool-white canvas
    static let card = Color.white.opacity(0.84)                            // Frosted Glass card base
    static let cardBorder = Color.white.opacity(0.92)
    static let accent = Color(red: 0.369, green: 0.451, blue: 0.878)       // Readable periwinkle-indigo for icons/links
    static let partnerHighlight = Color(red: 0.835, green: 0.420, blue: 0.545)
    static let textPrimary = deepSlate
    static let textSecondary = deepSlate.opacity(0.60)

    static var heroGradient: LinearGradient {
        LinearGradient(
            colors: [periwinkle, lavender],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    static var canvasGradient: LinearGradient {
        LinearGradient(
            colors: [
                Color(red: 0.957, green: 0.965, blue: 0.992),
                Color(red: 0.969, green: 0.961, blue: 0.992),
                Color(red: 0.961, green: 0.973, blue: 0.988),
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    /// Soft translucent pastel card tint cycling through the 4 Pastel Glass hues.
    enum PastelTone: CaseIterable {
        case periwinkle, lavender, blushRose, seafoam

        var tintFill: Color {
            switch self {
            case .periwinkle: return LOLTheme.periwinkle.opacity(0.26)
            case .lavender:   return LOLTheme.lavender.opacity(0.28)
            case .blushRose:  return LOLTheme.blushRose.opacity(0.32)
            case .seafoam:    return LOLTheme.seafoam.opacity(0.45)
            }
        }

        var progressFill: Color {
            switch self {
            case .periwinkle: return LOLTheme.periwinkle.opacity(0.85)
            case .lavender:   return LOLTheme.lavender.opacity(0.88)
            case .blushRose:  return LOLTheme.blushRose.opacity(0.92)
            case .seafoam:    return LOLTheme.seafoam.opacity(0.95)
            }
        }

        var borderStroke: Color {
            Color.white.opacity(0.85)
        }
    }
}
