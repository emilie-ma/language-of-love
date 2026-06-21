import Foundation

enum PinyinHelper {
    static func isCjk(_ char: Character) -> Bool {
        guard let scalar = char.unicodeScalars.first else { return false }
        let value = scalar.value
        return (0x3400...0x9FFF).contains(value) || (0xF900...0xFAFF).contains(value)
    }

    static func containsCjk(_ text: String) -> Bool {
        text.contains { isCjk($0) }
    }

    static func pinyin(for char: Character) -> String {
        let mutable = NSMutableString(string: String(char))
        let ok = CFStringTransform(
            mutable,
            nil,
            "Mandarin-Latin" as CFString,
            false
        )
        guard ok else { return "" }
        return (mutable as String).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func rubyPairs(for text: String, variant: ChineseVariant) -> [(char: String, py: String)] {
        let display = ChineseConverter.convertHanzi(text, variant: variant)
        return rubyPairs(forDisplay: display)
    }

    static func rubyPairs(
        forDisplay text: String,
        wordPinyin: String? = nil,
        variant: ChineseVariant? = nil
    ) -> [(char: String, py: String)] {
        let display: String
        if let variant {
            display = ChineseConverter.convertHanzi(text, variant: variant)
        } else {
            display = text
        }

        let cjkChars = display.filter(isCjk)
        if let wordPinyin, !wordPinyin.isEmpty {
            let syllables = wordPinyin.split(whereSeparator: \.isWhitespace).map(String.init)
            if syllables.count == cjkChars.count {
                var idx = 0
                return display.map { char in
                    if isCjk(char) {
                        let py = idx < syllables.count ? syllables[idx] : ""
                        idx += 1
                        return (String(char), py)
                    }
                    return (String(char), "")
                }
            }
        }

        return display.map { char in
            if isCjk(char) {
                return (String(char), pinyin(for: char))
            }
            return (String(char), "")
        }
    }
}
