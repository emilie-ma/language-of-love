import SwiftUI

/// Horizontal phrase with pronunciation cues; tap a segment for its definition.
/// Whole-phrase English translation sits in a subtle card above the inline flow.
struct PhraseBreakdownInlineView: View {
    let phrase: String
    let words: [WordBreakdown]
    let isChinese: Bool
    var variant: ChineseVariant = .simplified
    var overallTranslation: String? = nil
    var colorScheme: ListColorScheme = .onLight
    /// Review recording: skip bare phrase card — show ruby flow, then English below.
    var hidePhraseHeader: Bool = false
    /// When `hidePhraseHeader`, show English above the inline flow instead of below.
    var englishOnTop: Bool = false

    @State private var activeIndex: Int? = nil

    enum ListColorScheme {
        case onLight
        case onDark
    }

    var body: some View {
        let segments = BreakdownAlign.prepare(phrase: phrase, words: words)
            .filter { word in
                let gloss = filteredGloss(word)
                let reading = word.pinyin.trimmingCharacters(in: .whitespaces)
                if !gloss.isEmpty || !reading.isEmpty { return true }
                let w = word.hanzi.trimmingCharacters(in: .whitespacesAndNewlines)
                let p = phrase.trimmingCharacters(in: .whitespacesAndNewlines)
                return w != p
            }

        VStack(alignment: .leading, spacing: 10) {
            if !hidePhraseHeader {
                VStack(alignment: .leading, spacing: 5) {
                    if englishOnTop, let translation = englishTranslation {
                        Text(translation)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(translationColor)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    Text(phrase)
                        .font(.title3.weight(.bold))
                        .foregroundStyle(wordColor)
                        .fixedSize(horizontal: false, vertical: true)

                    if !englishOnTop, let translation = englishTranslation {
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
            }

            if hidePhraseHeader, englishOnTop, let translation = englishTranslation {
                Text(translation)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(translationColor)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .background(
                        colorScheme == .onDark
                            ? Color.white.opacity(0.12)
                            : Color(red: 0.36, green: 0.30, blue: 0.54).opacity(0.07),
                        in: RoundedRectangle(cornerRadius: 10)
                    )
            }

            if !segments.isEmpty {
                FlowLayout(spacing: 12, rowSpacing: 10) {
                    ForEach(Array(segments.enumerated()), id: \.offset) { idx, word in
                        segmentButton(word: word, index: idx)
                    }
                }
                .padding(.bottom, 4)
            }

            if hidePhraseHeader, !englishOnTop, let translation = englishTranslation {
                Text(translation)
                    .font(.subheadline)
                    .foregroundStyle(translationColor)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onChange(of: phrase) { _, _ in activeIndex = nil }
    }

    @ViewBuilder
    private func segmentButton(word: WordBreakdown, index: Int) -> some View {
        let gloss = filteredGloss(word)
        let active = activeIndex == index

        VStack(spacing: 0) {
            Button {
                withAnimation(.easeOut(duration: 0.12)) {
                    activeIndex = active ? nil : index
                }
            } label: {
                VStack(spacing: 2) {
                    if isChinese {
                        rubyRow(word)
                    } else {
                        if !word.pinyin.trimmingCharacters(in: .whitespaces).isEmpty {
                            Text(word.pinyin)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(pronunciationColor)
                        }
                        Text(word.hanzi)
                            .font(.system(size: 24, weight: .medium))
                            .foregroundStyle(wordColor)
                    }
                }
                .padding(.bottom, 4)
                .overlay(alignment: .bottom) {
                    Rectangle()
                        .frame(height: 2)
                        .foregroundStyle(active ? activeUnderline : dashedUnderline)
                        .offset(y: 2)
                }
            }
            .buttonStyle(.plain)

            if active, !gloss.isEmpty {
                Text(gloss)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(glossColor)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(popoverBackground, in: RoundedRectangle(cornerRadius: 10))
                    .padding(.top, 8)
                    .transition(.opacity.combined(with: .scale(scale: 0.96)))
            }
        }
    }

    @ViewBuilder
    private func rubyRow(_ word: WordBreakdown) -> some View {
        let pairs = PinyinHelper.rubyPairs(forDisplay: word.hanzi, wordPinyin: word.pinyin)
        HStack(alignment: .bottom, spacing: 2) {
            ForEach(Array(pairs.enumerated()), id: \.offset) { _, pair in
                VStack(spacing: 2) {
                    Text(pair.py.isEmpty ? " " : pair.py)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(pronunciationColor)
                    Text(pair.char)
                        .font(.system(size: 24, weight: .medium))
                        .foregroundStyle(wordColor)
                }
            }
        }
    }

    private var englishTranslation: String? {
        guard SharedGloss.isLikelyEnglish(overallTranslation) else { return nil }
        return overallTranslation?.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func filteredGloss(_ word: WordBreakdown) -> String {
        let g = word.gloss.trimmingCharacters(in: .whitespaces)
        let h = word.hanzi.lowercased().trimmingCharacters(in: .punctuationCharacters.union(.whitespaces))
        if g.lowercased() == h { return "" }
        let allCJK = g.unicodeScalars.allSatisfy {
            (0x4E00...0x9FFF).contains($0.value)
            || (0x3400...0x4DBF).contains($0.value)
            || (0xF900...0xFAFF).contains($0.value)
        }
        if allCJK && word.hanzi.contains(g) { return "" }
        return g
    }

    private var wordColor: Color {
        colorScheme == .onDark ? .white : LOLTheme.textPrimary
    }

    private var pronunciationColor: Color {
        colorScheme == .onDark ? .white.opacity(0.62) : LOLTheme.textSecondary
    }

    private var glossColor: Color {
        colorScheme == .onDark
            ? Color(red: 1.0, green: 0.70, blue: 0.85)
            : Color(red: 0.36, green: 0.30, blue: 0.54)
    }

    private var translationColor: Color {
        colorScheme == .onDark ? .white.opacity(0.72) : LOLTheme.textSecondary
    }

    private var phraseBackdropColor: Color {
        colorScheme == .onDark
            ? Color.white.opacity(0.10)
            : Color(red: 0.36, green: 0.30, blue: 0.54).opacity(0.07)
    }

    private var popoverBackground: Color {
        colorScheme == .onDark
            ? Color.black.opacity(0.55)
            : Color.white
    }

    private var dashedUnderline: Color {
        colorScheme == .onDark
            ? Color.white.opacity(0.35)
            : Color(red: 0.78, green: 0.78, blue: 0.81)
    }

    private var activeUnderline: Color {
        colorScheme == .onDark
            ? Color(red: 1.0, green: 0.70, blue: 0.85)
            : Color(red: 0.49, green: 0.23, blue: 0.93)
    }
}

/// Simple left-to-right wrapping layout for inline phrase segments.
private struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var rowSpacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        var totalHeight: CGFloat = 0
        var totalWidth: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x + size.width > maxWidth, x > 0 {
                x = 0
                y += rowHeight + rowSpacing
                rowHeight = 0
            }
            rowHeight = max(rowHeight, size.height)
            totalWidth = max(totalWidth, x + size.width)
            x += size.width + spacing
        }
        totalHeight = y + rowHeight
        return CGSize(width: totalWidth, height: totalHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        var y = bounds.minY
        var rowHeight: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x + size.width > bounds.maxX, x > bounds.minX {
                x = bounds.minX
                y += rowHeight + rowSpacing
                rowHeight = 0
            }
            subview.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            rowHeight = max(rowHeight, size.height)
            x += size.width + spacing
        }
    }
}
