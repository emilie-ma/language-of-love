import SwiftUI

/// Semi-circular accuracy meter — inspired by a simple speedometer gauge.
struct AccuracyGaugeView: View {
    let score: Int
    var accent: Color = LOLTheme.accent

    private var clamped: Double { min(100, max(0, Double(score))) / 100.0 }

    var body: some View {
        VStack(spacing: 6) {
            ZStack {
                GaugeArc(progress: 1.0, lineWidth: 10)
                    .stroke(Color.white.opacity(0.18), style: StrokeStyle(lineWidth: 10, lineCap: .round))

                GaugeArc(progress: clamped, lineWidth: 10)
                    .stroke(accent, style: StrokeStyle(lineWidth: 10, lineCap: .round))
            }
            .frame(width: 200, height: 110)

            Text("\(score)/100")
                .font(.title3.weight(.bold))
                .foregroundStyle(.white)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Accuracy score \(score) out of 100")
    }
}

private struct GaugeArc: Shape {
    var progress: Double
    var lineWidth: CGFloat = 10

    var animatableData: Double {
        get { progress }
        set { progress = newValue }
    }

    func path(in rect: CGRect) -> Path {
        var path = Path()
        let inset = lineWidth / 2 + 2
        let r = min(rect.width, rect.height * 2) / 2 - inset
        let center = CGPoint(x: rect.midX, y: rect.maxY - inset)
        let sweep = 180.0 * min(1, max(0, progress))
        path.addArc(
            center: center,
            radius: r,
            startAngle: .degrees(180),
            endAngle: .degrees(180 + sweep),
            clockwise: false
        )
        return path
    }
}

#Preview {
    ZStack {
        Color.black.ignoresSafeArea()
        AccuracyGaugeView(score: 72)
    }
}
