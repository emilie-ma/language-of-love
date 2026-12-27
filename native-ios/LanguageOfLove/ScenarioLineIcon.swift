import SwiftUI

/// Minimalist line icons (24×24 vector coordinate space, no emojis) for scenarios and UI badges.
enum ScenarioLineIconKind {
    case greeting
    case speechBubble
    case handshake
    case hearts
    case sunClock
    case compass
    case utensils
    case plane
    case bag
    case car
    case key
    case basket
    case book
    case camera
    case video
    case check
}

struct ScenarioLineIconView: View {
    let kind: ScenarioLineIconKind
    var size: CGFloat = 26
    var strokeWidth: CGFloat = 2.35
    var color: Color = LOLTheme.deepSlate.opacity(0.86)

    var body: some View {
        ScenarioLineIconShape(kind: kind)
            .stroke(
                color,
                style: StrokeStyle(
                    lineWidth: max(1.9, strokeWidth * size / 24),
                    lineCap: .round,
                    lineJoin: .round
                )
            )
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

struct ScenarioLineIconShape: Shape {
    let kind: ScenarioLineIconKind

    func path(in rect: CGRect) -> Path {
        let scale = min(rect.width, rect.height) / 24
        let ox = rect.midX - 12 * scale
        let oy = rect.midY - 12 * scale
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: ox + x * scale, y: oy + y * scale)
        }
        func r(_ v: CGFloat) -> CGFloat { v * scale }

        var path = Path()

        switch kind {
        case .greeting:
            // Person + speech bubble
            path.addEllipse(in: CGRect(x: p(4, 7).x, y: p(4, 7).y, width: r(6), height: r(6)))
            path.move(to: p(2.5, 20.5))
            path.addQuadCurve(to: p(11.5, 20.5), control: p(7, 14.5))
            path.addRoundedRect(
                in: CGRect(x: p(12.5, 3.5).x, y: p(12.5, 3.5).y, width: r(9), height: r(7)),
                cornerSize: CGSize(width: r(2.5), height: r(2.5))
            )
            path.move(to: p(15, 6.8))
            path.addLine(to: p(19, 6.8))
            path.move(to: p(15, 8.8))
            path.addLine(to: p(17.5, 8.8))

        case .speechBubble:
            path.addRoundedRect(
                in: CGRect(x: p(3, 4.5).x, y: p(3, 4.5).y, width: r(18), height: r(13)),
                cornerSize: CGSize(width: r(6.5), height: r(6.5))
            )
            path.move(to: p(7.5, 17.5))
            path.addLine(to: p(5.5, 20.5))
            path.addLine(to: p(10.5, 17.5))
            for x in [8.5, 12.0, 15.5] as [CGFloat] {
                path.addEllipse(in: CGRect(x: p(x - 0.5, 10.5).x, y: p(x - 0.5, 10.5).y, width: r(1), height: r(1)))
            }

        case .handshake:
            path.move(to: p(3, 12.5))
            path.addLine(to: p(7, 8.5))
            path.addLine(to: p(11, 10.5))
            path.addLine(to: p(15, 8))
            path.addLine(to: p(21, 12.5))
            path.move(to: p(6, 15))
            path.addLine(to: p(11.5, 18.5))
            path.addLine(to: p(18, 14.5))
            path.move(to: p(10, 13.5))
            path.addLine(to: p(13.5, 16))
            path.move(to: p(12.5, 11.5))
            path.addLine(to: p(16, 14))

        case .hearts:
            // Main outline heart
            path.move(to: p(10.5, 19.5))
            path.addCurve(to: p(4, 12), control1: p(6, 16.5), control2: p(4, 14.5))
            path.addCurve(to: p(10.5, 10.5), control1: p(4, 8.8), control2: p(8.5, 8.2))
            path.addCurve(to: p(17, 12), control1: p(12.5, 8.2), control2: p(17, 8.8))
            path.addCurve(to: p(10.5, 19.5), control1: p(17, 14.5), control2: p(15, 16.5))
            // Smaller secondary heart top-right
            path.move(to: p(18.5, 9.2))
            path.addCurve(to: p(16, 6.5), control1: p(16.8, 8.2), control2: p(16, 7.4))
            path.addCurve(to: p(18.5, 5.8), control1: p(16, 5.2), control2: p(17.7, 5.0))
            path.addCurve(to: p(21, 6.5), control1: p(19.3, 5.0), control2: p(21, 5.2))
            path.addCurve(to: p(18.5, 9.2), control1: p(21, 7.4), control2: p(20.2, 8.2))

        case .sunClock:
            path.addEllipse(in: CGRect(x: p(7, 7).x, y: p(7, 7).y, width: r(10), height: r(10)))
            path.move(to: p(12, 9.5))
            path.addLine(to: p(12, 12))
            path.addLine(to: p(14, 13.5))
            let rays: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
                (12, 2.5, 12, 4.5), (12, 19.5, 12, 21.5),
                (2.5, 12, 4.5, 12), (19.5, 12, 21.5, 12),
                (5.3, 5.3, 6.7, 6.7), (17.3, 17.3, 18.7, 18.7),
                (18.7, 5.3, 17.3, 6.7), (6.7, 17.3, 5.3, 18.7),
            ]
            for (x1, y1, x2, y2) in rays {
                path.move(to: p(x1, y1))
                path.addLine(to: p(x2, y2))
            }

        case .compass:
            path.addEllipse(in: CGRect(x: p(3, 3).x, y: p(3, 3).y, width: r(18), height: r(18)))
            path.move(to: p(15.5, 8.5))
            path.addLine(to: p(13.5, 13.5))
            path.addLine(to: p(8.5, 15.5))
            path.addLine(to: p(10.5, 10.5))
            path.closeSubpath()

        case .utensils:
            // Fork left
            path.move(to: p(5.5, 4))
            path.addLine(to: p(5.5, 10))
            path.move(to: p(3.8, 4))
            path.addLine(to: p(3.8, 8.2))
            path.addQuadCurve(to: p(7.2, 8.2), control: p(5.5, 10.2))
            path.addLine(to: p(7.2, 4))
            path.move(to: p(5.5, 10))
            path.addLine(to: p(5.5, 20))
            // Plate center
            path.addEllipse(in: CGRect(x: p(9, 8).x, y: p(9, 8).y, width: r(7.5), height: r(7.5)))
            // Knife right
            path.move(to: p(19.5, 4))
            path.addLine(to: p(19.5, 20))
            path.move(to: p(19.5, 4))
            path.addQuadCurve(to: p(19.5, 12.5), control: p(17.5, 8))

        case .plane:
            path.move(to: p(21, 3))
            path.addLine(to: p(10, 14))
            path.move(to: p(21, 3))
            path.addLine(to: p(14.5, 21))
            path.addLine(to: p(10, 14))
            path.addLine(to: p(3, 9.5))
            path.closeSubpath()

        case .bag:
            path.addRoundedRect(
                in: CGRect(x: p(4.5, 8).x, y: p(4.5, 8).y, width: r(15), height: r(12.5)),
                cornerSize: CGSize(width: r(2.5), height: r(2.5))
            )
            path.move(to: p(8.5, 8))
            path.addQuadCurve(to: p(15.5, 8), control: p(12, 2.5))

        case .car:
            path.move(to: p(4, 14))
            path.addLine(to: p(6.2, 8.5))
            path.addLine(to: p(17.8, 8.5))
            path.addLine(to: p(20, 14))
            path.addRoundedRect(
                in: CGRect(x: p(3, 13.5).x, y: p(3, 13.5).y, width: r(18), height: r(5)),
                cornerSize: CGSize(width: r(1.5), height: r(1.5))
            )
            path.addEllipse(in: CGRect(x: p(5.5, 17).x, y: p(5.5, 17).y, width: r(3), height: r(3)))
            path.addEllipse(in: CGRect(x: p(15.5, 17).x, y: p(15.5, 17).y, width: r(3), height: r(3)))

        case .key:
            path.addEllipse(in: CGRect(x: p(3.5, 8).x, y: p(3.5, 8).y, width: r(7.5), height: r(7.5)))
            path.move(to: p(11, 11.75))
            path.addLine(to: p(20.5, 11.75))
            path.move(to: p(17, 11.75))
            path.addLine(to: p(17, 15))
            path.move(to: p(20, 11.75))
            path.addLine(to: p(20, 14.5))

        case .basket:
            path.move(to: p(3.5, 10))
            path.addLine(to: p(20.5, 10))
            path.addLine(to: p(18.5, 19.5))
            path.addLine(to: p(5.5, 19.5))
            path.closeSubpath()
            path.move(to: p(7.5, 10))
            path.addLine(to: p(10.5, 4.5))
            path.move(to: p(16.5, 10))
            path.addLine(to: p(13.5, 4.5))
            path.move(to: p(9.5, 13))
            path.addLine(to: p(9.5, 16.5))
            path.move(to: p(14.5, 13))
            path.addLine(to: p(14.5, 16.5))

        case .book:
            path.move(to: p(12, 6.5))
            path.addQuadCurve(to: p(3.5, 5.5), control: p(7.5, 4.5))
            path.addLine(to: p(3.5, 18.5))
            path.addQuadCurve(to: p(12, 19.5), control: p(7.5, 17.5))
            path.move(to: p(12, 6.5))
            path.addQuadCurve(to: p(20.5, 5.5), control: p(16.5, 4.5))
            path.addLine(to: p(20.5, 18.5))
            path.addQuadCurve(to: p(12, 19.5), control: p(16.5, 17.5))
            path.move(to: p(12, 6.5))
            path.addLine(to: p(12, 19.5))

        case .camera:
            path.addRoundedRect(
                in: CGRect(x: p(3, 7).x, y: p(3, 7).y, width: r(18), height: r(13)),
                cornerSize: CGSize(width: r(2.5), height: r(2.5))
            )
            path.move(to: p(8, 7))
            path.addLine(to: p(9.5, 4.5))
            path.addLine(to: p(14.5, 4.5))
            path.addLine(to: p(16, 7))
            path.addEllipse(in: CGRect(x: p(8.75, 10.25).x, y: p(8.75, 10.25).y, width: r(6.5), height: r(6.5)))

        case .video:
            path.addRoundedRect(
                in: CGRect(x: p(3, 6.5).x, y: p(3, 6.5).y, width: r(13), height: r(11)),
                cornerSize: CGSize(width: r(2.5), height: r(2.5))
            )
            path.move(to: p(16, 10.5))
            path.addLine(to: p(21, 7.5))
            path.addLine(to: p(21, 16.5))
            path.addLine(to: p(16, 13.5))

        case .check:
            path.move(to: p(5, 12.5))
            path.addLine(to: p(10, 17.5))
            path.addLine(to: p(19, 7.5))
        }

        return path
    }
}
