import SwiftUI

struct RubyFlowLayout: Layout {
    var spacing: CGFloat = 2
    var lineSpacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        arrange(proposal: proposal, subviews: subviews).size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let result = arrange(proposal: proposal, subviews: subviews)
        for (index, frame) in result.frames.enumerated() {
            subviews[index].place(
                at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                proposal: .unspecified
            )
        }
    }

    private func arrange(
        proposal: ProposedViewSize,
        subviews: Subviews
    ) -> (size: CGSize, frames: [CGRect]) {
        let maxWidth = proposal.width ?? .infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        var frames: [CGRect] = []
        var contentWidth: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x + size.width > maxWidth, x > 0 {
                contentWidth = max(contentWidth, x - spacing)
                x = 0
                y += rowHeight + lineSpacing
                rowHeight = 0
            }
            frames.append(CGRect(x: x, y: y, width: size.width, height: size.height))
            rowHeight = max(rowHeight, size.height)
            x += size.width + spacing
            contentWidth = max(contentWidth, x - spacing)
        }

        let height = y + rowHeight
        let width = proposal.width ?? contentWidth
        return (CGSize(width: width, height: height), frames)
    }
}

struct RubyHanziView: View {
    let text: String
    var variant: ChineseVariant = .simplified
    var onDark: Bool = false
    var font: Font = .body
    var wordPinyin: String?
    var apiPairs: [(char: String, py: String)]?

    private var pairs: [(char: String, py: String)] {
        if let apiPairs, !apiPairs.isEmpty { return apiPairs }
        if let wordPinyin {
            return PinyinHelper.rubyPairs(forDisplay: text, wordPinyin: wordPinyin, variant: variant)
        }
        return PinyinHelper.rubyPairs(for: text, variant: variant)
    }

    /// Merge consecutive non-ruby characters so Latin digits/letters don't float alone between hanzi.
    private var displaySegments: [(py: String?, text: String)] {
        var segments: [(py: String?, text: String)] = []
        for pair in pairs {
            if pair.py.isEmpty {
                if var last = segments.last, last.py == nil {
                    last.text += pair.char
                    segments[segments.count - 1] = last
                } else {
                    segments.append((py: nil, text: pair.char))
                }
            } else {
                segments.append((py: pair.py, text: pair.char))
            }
        }
        return segments
    }

    private var pinyinSize: CGFloat {
        switch font {
        case .system(size: 30, weight: .regular):
            return 14
        case .subheadline:
            return 12
        default:
            return 13
        }
    }

    var body: some View {
        RubyFlowLayout(spacing: 2, lineSpacing: 10) {
            ForEach(Array(displaySegments.enumerated()), id: \.offset) { _, segment in
                if let py = segment.py, !py.isEmpty {
                    VStack(spacing: 2) {
                        Text(py)
                            .font(.system(size: pinyinSize, weight: .semibold))
                            .foregroundStyle(onDark ? .white.opacity(0.92) : .secondary)
                            .minimumScaleFactor(0.7)
                            .lineLimit(1)
                        Text(segment.text)
                            .font(font)
                            .foregroundStyle(onDark ? .white : .primary)
                    }
                } else {
                    Text(segment.text)
                        .font(font)
                        .foregroundStyle(onDark ? .white : .primary)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
