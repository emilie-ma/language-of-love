import Foundation

enum BreakdownAlign {
    static func prepare(phrase: String, words: [WordBreakdown]) -> [WordBreakdown] {
        coalesce(align(phrase: phrase, words: words))
    }

    private static func align(phrase: String, words: [WordBreakdown]) -> [WordBreakdown] {
        let normalized = phrase.replacingOccurrences(of: " ", with: "")
        guard !words.isEmpty else { return [] }

        var out: [WordBreakdown] = []
        var pos = 0
        for w in words {
            let chunk = w.hanzi.replacingOccurrences(of: " ", with: "")
            guard !chunk.isEmpty else { continue }
            if let range = normalized.range(of: chunk, range: normalized.index(normalized.startIndex, offsetBy: min(pos, normalized.count))..<normalized.endIndex) {
                let start = normalized.distance(from: normalized.startIndex, to: range.lowerBound)
                out.append(WordBreakdown(
                    gloss: w.gloss,
                    hanzi: w.hanzi,
                    pinyin: w.pinyin,
                    startChar: start,
                    endChar: start + chunk.count
                ))
                pos = start + chunk.count
            } else {
                out.append(WordBreakdown(
                    gloss: w.gloss,
                    hanzi: w.hanzi,
                    pinyin: w.pinyin,
                    startChar: pos,
                    endChar: pos + chunk.count
                ))
                pos += chunk.count
            }
        }
        return out
    }

    /// True when gloss is a CJK-only string that appears inside hanzi
    /// (i.e. the AI returned a character as its own "definition").
    private static func isCJKPlaceholderGloss(_ gloss: String, in hanzi: String) -> Bool {
        guard !gloss.isEmpty else { return false }
        let allCJK = gloss.unicodeScalars.allSatisfy {
            (0x4E00...0x9FFF).contains($0.value)
            || (0x3400...0x4DBF).contains($0.value)
            || (0xF900...0xFAFF).contains($0.value)
        }
        return allCJK && hanzi.contains(gloss)
    }

    private static func alignedPinyin(combined: String, pinyin: String) -> String {
        guard !pinyin.isEmpty else { return "" }
        let syllables = pinyin.split(separator: " ").count
        let charCount = combined.unicodeScalars.filter {
            (0x4E00...0x9FFF).contains($0.value)
            || (0x3400...0x4DBF).contains($0.value)
            || (0xF900...0xFAFF).contains($0.value)
        }.count
        // Misaligned pinyin is worse than no pinyin — clear it.
        return (charCount == 0 || syllables == charCount) ? pinyin : ""
    }

    private static func coalesce(_ words: [WordBreakdown]) -> [WordBreakdown] {
        var merged: [WordBreakdown] = []
        for w in words {
            if isPunctuation(w.hanzi) {
                if var last = merged.popLast() {
                    let combinedHanzi = last.hanzi + w.hanzi
                    let combinedPinyin = [last.pinyin, w.pinyin].filter { !$0.isEmpty }.joined(separator: " ")
                    last = WordBreakdown(
                        gloss: last.gloss,
                        hanzi: combinedHanzi,
                        pinyin: alignedPinyin(combined: combinedHanzi, pinyin: combinedPinyin),
                        startChar: last.startChar,
                        endChar: w.endChar ?? last.endChar
                    )
                    merged.append(last)
                }
                continue
            }
            let useless = w.hanzi.count == 1 && (
                w.gloss.isEmpty ||
                w.gloss == w.hanzi ||
                w.gloss == "…" ||
                w.gloss.range(of: #"^[^\p{L}\p{N}]+$"#, options: .regularExpression) != nil
            )
            if useless, var last = merged.popLast() {
                let combinedHanzi = last.hanzi + w.hanzi
                let rawPinyin = [last.pinyin, w.pinyin].filter { !$0.isEmpty }.joined(separator: " ")
                // Use the last segment's gloss unless it's a CJK placeholder
                let gloss = isCJKPlaceholderGloss(last.gloss, in: combinedHanzi) ? "" : last.gloss
                last = WordBreakdown(
                    gloss: gloss,
                    hanzi: combinedHanzi,
                    pinyin: alignedPinyin(combined: combinedHanzi, pinyin: rawPinyin),
                    startChar: last.startChar,
                    endChar: w.endChar ?? last.endChar
                )
                merged.append(last)
                continue
            }
            merged.append(w)
        }
        // Keep every word that isn't pure punctuation — a card without a gloss
        // is acceptable (shows pronunciation + word); filtering removes it
        // entirely and produces a blank "black bar" when all words lack glosses.
        return merged.filter { !isPunctuation($0.hanzi) && !$0.hanzi.isEmpty }
    }

    private static func isPunctuation(_ text: String) -> Bool {
        text.range(of: #"^[，。！？、；：,.!?;:\s]+$"#, options: .regularExpression) != nil
    }
}
