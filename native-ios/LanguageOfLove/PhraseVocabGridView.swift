import SwiftUI

/// Vocabulary row: pronunciation on top, word in the middle, gloss underneath.
struct PhraseVocabGridView: View {
    let phrase: String
    let words: [WordBreakdown]
    let isChinese: Bool
    var variant: ChineseVariant = .simplified

    var body: some View {
        let segments = BreakdownAlign.prepare(phrase: phrase, words: words)
        RubyFlowLayout(spacing: 12, lineSpacing: 14) {
            ForEach(Array(segments.enumerated()), id: \.offset) { _, word in
                VStack(spacing: 6) {
                    if isChinese {
                        let pairs = PinyinHelper.rubyPairs(forDisplay: word.hanzi, wordPinyin: word.pinyin)
                        HStack(alignment: .bottom, spacing: 3) {
                            ForEach(Array(pairs.enumerated()), id: \.offset) { _, pair in
                                VStack(spacing: 4) {
                                    Text(pair.py.isEmpty ? " " : pair.py)
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(LOLTheme.textSecondary)
                                        .frame(height: 14)
                                    Text(pair.char)
                                        .font(.system(size: 28, weight: .semibold))
                                        .foregroundStyle(LOLTheme.textPrimary)
                                }
                            }
                        }
                    } else {
                        Text(word.pinyin.trimmingCharacters(in: .whitespaces).isEmpty ? " " : word.pinyin)
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(LOLTheme.textSecondary)
                            .frame(height: 14)
                        Text(word.hanzi)
                            .font(.system(size: 28, weight: .semibold))
                            .foregroundStyle(LOLTheme.textPrimary)
                    }
                    // Only show gloss when it's a real translation, not a repeated CJK fragment.
                    let glossText = word.gloss.trimmingCharacters(in: .whitespaces)
                    let hanziNorm = word.hanzi.lowercased().trimmingCharacters(in: .punctuationCharacters.union(.whitespaces))
                    let glossExact = glossText.lowercased() == hanziNorm
                    // Also filter when gloss is pure CJK characters that appear inside the hanzi
                    // (e.g. gloss "不" shown for hanzi "不客氣" — a broken fallback, not a definition).
                    let glossIsCJKSubstring = !glossText.isEmpty
                        && glossText.unicodeScalars.allSatisfy({ s in
                            (0x4E00...0x9FFF).contains(s.value)
                            || (0x3400...0x4DBF).contains(s.value)
                            || (0xF900...0xFAFF).contains(s.value)
                        })
                        && word.hanzi.contains(glossText)
                    let glossSameAsWord = glossExact || glossIsCJKSubstring
                    if !glossText.isEmpty && !glossSameAsWord {
                        Text(glossText)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(Color(red: 0.36, green: 0.30, blue: 0.54))
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 10)
                .background(Color.white.opacity(0.72))
                .clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .stroke(Color.black.opacity(0.06), lineWidth: 1)
                )
            }
        }
        .padding(.horizontal, 4)
    }
}
