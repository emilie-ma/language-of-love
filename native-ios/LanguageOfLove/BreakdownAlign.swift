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

    private static func coalesce(_ words: [WordBreakdown]) -> [WordBreakdown] {
        var merged: [WordBreakdown] = []
        for w in words {
            if isPunctuation(w.hanzi) {
                if var last = merged.popLast() {
                    last = WordBreakdown(
                        gloss: last.gloss,
                        hanzi: last.hanzi + w.hanzi,
                        pinyin: [last.pinyin, w.pinyin].filter { !$0.isEmpty }.joined(separator: " "),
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
                last = WordBreakdown(
                    gloss: last.gloss,
                    hanzi: last.hanzi + w.hanzi,
                    pinyin: [last.pinyin, w.pinyin].filter { !$0.isEmpty }.joined(separator: " "),
                    startChar: last.startChar,
                    endChar: w.endChar ?? last.endChar
                )
                merged.append(last)
                continue
            }
            merged.append(w)
        }
        return merged.filter { !$0.gloss.isEmpty && !isPunctuation($0.hanzi) }
    }

    private static func isPunctuation(_ text: String) -> Bool {
        text.range(of: #"^[，。！？、；：,.!?;:\s]+$"#, options: .regularExpression) != nil
    }
}
