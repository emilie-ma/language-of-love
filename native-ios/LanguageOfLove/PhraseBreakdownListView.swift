import SwiftUI

/// Displays the full phrase (with its whole-phrase translation) on a subtle
/// backdrop, followed by a word-by-word two-column list:
///   LEFT  — the word (large/bold) with its pronunciation in small text below
///   RIGHT — the English definition (purple on light, accent-tinted on dark)
struct PhraseBreakdownListView: View {
    let phrase: String
    let words: [WordBreakdown]
    let isChinese: Bool
    var variant: ChineseVariant = .simplified
    /// Compiled English translation of the whole phrase.
    var overallTranslation: String? = nil
    var colorScheme: ListColorScheme = .onLight

    enum ListColorScheme {
        case onLight   // dark text, used in the practice drill scroll view
        case onDark    // white text, used on the semi-transparent recording overlay
    }

    var body: some View {
        let segments = BreakdownAlign.prepare(phrase: phrase, words: words)
        VStack(alignment: .leading, spacing: 0) {
            // ── Full phrase + whole-phrase translation on a subtle backdrop ──
            // The backdrop visually separates the complete phrase from the
            // word-by-word breakdown below it.
            VStack(alignment: .leading, spacing: 5) {
                Text(phrase)
                    .font(.title3.weight(.bold))
                    .foregroundStyle(wordColor)
                    .fixedSize(horizontal: false, vertical: true)

                if let translation = overallTranslation, !translation.isEmpty {
                    Text(translation)
                        .font(.subheadline)
                        .foregroundStyle(translationColor)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(phraseBackdropColor, in: RoundedRectangle(cornerRadius: 12))
            .padding(.bottom, 8)

            // ── Word-by-word rows ─────────────────────────────────────────────
            // Skip rows that just repeat the full phrase with no gloss/reading —
            // that looks like the phrase shown twice with no learning value.
            let usefulSegments = segments.filter { word in
                let gloss = filteredGloss(word)
                let reading = word.pinyin.trimmingCharacters(in: .whitespaces)
                if !gloss.isEmpty || !reading.isEmpty { return true }
                let normalizedWord = word.hanzi.trimmingCharacters(in: .whitespacesAndNewlines)
                let normalizedPhrase = phrase.trimmingCharacters(in: .whitespacesAndNewlines)
                return normalizedWord != normalizedPhrase
            }

            if usefulSegments.isEmpty {
                EmptyView()
            } else {
                ForEach(Array(usefulSegments.enumerated()), id: \.offset) { idx, word in
                    wordRow(word)
                    if idx < usefulSegments.count - 1 {
                        Divider()
                            .opacity(colorScheme == .onDark ? 0.15 : 0.10)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: – Row

    @ViewBuilder
    private func wordRow(_ word: WordBreakdown) -> some View {
        HStack(alignment: .top, spacing: 8) {
            // ── Left: word text + pronunciation ──────────────────────────
            VStack(alignment: .leading, spacing: 2) {
                if isChinese {
                    // For Chinese show each character with its tone-marked pinyin above.
                    rubyRow(word)
                } else {
                    Text(word.hanzi)
                        .font(.system(size: 20, weight: .bold))
                        .foregroundStyle(wordColor)
                }
                if !word.pinyin.trimmingCharacters(in: .whitespaces).isEmpty && !isChinese {
                    Text(word.pinyin)
                        .font(.caption)
                        .foregroundStyle(pronunciationColor)
                }
            }

            Spacer(minLength: 8)

            // ── Right: English gloss ──────────────────────────────────────
            let gloss = filteredGloss(word)
            if !gloss.isEmpty {
                Text(gloss)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(glossColor)
                    .multilineTextAlignment(.trailing)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.vertical, 9)
    }

    // For Chinese: inline character+pinyin pairs without cards.
    @ViewBuilder
    private func rubyRow(_ word: WordBreakdown) -> some View {
        let pairs = PinyinHelper.rubyPairs(forDisplay: word.hanzi, wordPinyin: word.pinyin)
        HStack(alignment: .bottom, spacing: 4) {
            ForEach(Array(pairs.enumerated()), id: \.offset) { _, pair in
                VStack(spacing: 2) {
                    Text(pair.py.isEmpty ? " " : pair.py)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(pronunciationColor)
                    Text(pair.char)
                        .font(.system(size: 22, weight: .semibold))
                        .foregroundStyle(wordColor)
                }
            }
        }
    }

    // MARK: – Helpers

    private func filteredGloss(_ word: WordBreakdown) -> String {
        let g = word.gloss.trimmingCharacters(in: .whitespaces)
        let h = word.hanzi.lowercased().trimmingCharacters(in: .punctuationCharacters.union(.whitespaces))
        // Never show gloss that's identical to the word or a bare CJK substring of it.
        if g.lowercased() == h { return "" }
        let allCJK = g.unicodeScalars.allSatisfy {
            (0x4E00...0x9FFF).contains($0.value)
            || (0x3400...0x4DBF).contains($0.value)
            || (0xF900...0xFAFF).contains($0.value)
        }
        if allCJK && word.hanzi.contains(g) { return "" }
        return g
    }

    // MARK: – Colors

    private var wordColor: Color {
        colorScheme == .onDark ? .white : LOLTheme.textPrimary
    }

    private var pronunciationColor: Color {
        colorScheme == .onDark ? .white.opacity(0.60) : LOLTheme.textSecondary
    }

    private var glossColor: Color {
        colorScheme == .onDark
            ? Color(red: 1.0, green: 0.70, blue: 0.85)   // soft pink on dark
            : Color(red: 0.36, green: 0.30, blue: 0.54)  // purple on light
    }

    private var translationColor: Color {
        colorScheme == .onDark ? .white.opacity(0.70) : LOLTheme.textSecondary
    }

    /// Very subtle tint behind the whole phrase, distinguishing it from the breakdown.
    private var phraseBackdropColor: Color {
        colorScheme == .onDark
            ? Color.white.opacity(0.10)
            : Color(red: 0.36, green: 0.30, blue: 0.54).opacity(0.07)
    }
}
