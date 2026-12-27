import Foundation

/// Couples share English for definitions / whole-phrase meanings on practice.
enum SharedGloss {
    static let langCode = "en"

    /// True when text looks like English (not Russian/CJK stored as a "translation").
    static func isLikelyEnglish(_ text: String?) -> Bool {
        guard let raw = text?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else {
            return false
        }
        let letters = raw.unicodeScalars.filter { CharacterSet.letters.contains($0) }
        guard !letters.isEmpty else { return false }

        let cyrillic = letters.filter { (0x0400...0x04FF).contains($0.value) }.count
        if Double(cyrillic) / Double(letters.count) > 0.15 { return false }

        let cjk = letters.filter { (0x4E00...0x9FFF).contains($0.value) }.count
        if Double(cjk) / Double(letters.count) > 0.15 { return false }

        return true
    }
}
