import SwiftUI

/// Lucide-style stroke icons (24×24 viewBox, stroke 2) matching the web app.
enum LucideIconKind {
    case userRound
    case refreshCw
    case rotateCcw
    case dices
    case x
    case check
    case zap
    case zapOff
    case slidersHorizontal
    case lock
}

struct LucideIconView: View {
    let kind: LucideIconKind
    var size: CGFloat = 16
    var strokeWidth: CGFloat = 2
    var color: Color = .white

    var body: some View {
        LucideIconShape(kind: kind)
            .stroke(
                color,
                style: StrokeStyle(
                    lineWidth: strokeWidth * size / 24,
                    lineCap: .round,
                    lineJoin: .round
                )
            )
            .frame(width: size, height: size)
    }
}

struct LucideIconShape: Shape {
    let kind: LucideIconKind

    func path(in rect: CGRect) -> Path {
        let scale = min(rect.width, rect.height) / 24
        let ox = rect.midX - 12 * scale
        let oy = rect.midY - 12 * scale
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: ox + x * scale, y: oy + y * scale)
        }
        func r(_ value: CGFloat) -> CGFloat { value * scale }

        var path = Path()

        switch kind {
        case .userRound:
            path.addEllipse(in: CGRect(x: p(8, 3).x, y: p(8, 3).y, width: r(8), height: r(8)))
            path.move(to: p(19, 21))
            path.addLine(to: p(19, 19))
            path.addArc(center: p(15, 19), radius: r(4), startAngle: .degrees(0), endAngle: .degrees(-90), clockwise: false)
            path.addLine(to: p(9, 15))
            path.addArc(center: p(9, 19), radius: r(4), startAngle: .degrees(-90), endAngle: .degrees(180), clockwise: false)
            path.addLine(to: p(5, 21))

        case .refreshCw:
            path.move(to: p(3, 12))
            path.addArc(center: p(12, 12), radius: r(9), startAngle: .degrees(180), endAngle: .degrees(30), clockwise: false)
            path.move(to: p(21, 8))
            path.addLine(to: p(21, 3))
            path.addLine(to: p(16, 3))
            path.move(to: p(21, 12))
            path.addArc(center: p(12, 12), radius: r(9), startAngle: .degrees(0), endAngle: .degrees(150), clockwise: false)
            path.move(to: p(3, 16))
            path.addLine(to: p(3, 21))
            path.addLine(to: p(8, 21))

        case .rotateCcw:
            path.move(to: p(21, 12))
            path.addArc(center: p(12, 12), radius: r(9), startAngle: .degrees(0), endAngle: .degrees(330), clockwise: true)
            path.move(to: p(3, 16))
            path.addLine(to: p(3, 21))
            path.addLine(to: p(8, 21))

        case .dices:
            // Lucide "dices" — two dice, new phrase shuffle.
            path.addRoundedRect(
                in: CGRect(x: p(3, 3).x, y: p(3, 3).y, width: r(10), height: r(10)),
                cornerSize: CGSize(width: r(2), height: r(2))
            )
            path.addRoundedRect(
                in: CGRect(x: p(11, 11).x, y: p(11, 11).y, width: r(10), height: r(10)),
                cornerSize: CGSize(width: r(2), height: r(2))
            )
            path.addEllipse(in: CGRect(x: p(6, 6).x, y: p(6, 6).y, width: r(1.5), height: r(1.5)))
            path.addEllipse(in: CGRect(x: p(14, 14).x, y: p(14, 14).y, width: r(1.5), height: r(1.5)))
            path.addEllipse(in: CGRect(x: p(17, 17).x, y: p(17, 17).y, width: r(1.5), height: r(1.5)))

        case .x:
            path.move(to: p(18, 6))
            path.addLine(to: p(6, 18))
            path.move(to: p(6, 6))
            path.addLine(to: p(18, 18))

        case .check:
            path.move(to: p(20, 6))
            path.addLine(to: p(9, 17))
            path.addLine(to: p(4, 12))

        case .zap:
            path.move(to: p(13, 2))
            path.addLine(to: p(3, 14))
            path.addLine(to: p(12, 14))
            path.addLine(to: p(11, 22))
            path.addLine(to: p(21, 10))
            path.addLine(to: p(12, 10))
            path.closeSubpath()

        case .zapOff:
            path.move(to: p(10.513, 17.657))
            path.addLine(to: p(6.396, 21.602))
            path.move(to: p(16.25, 8.25))
            path.addLine(to: p(22, 7))
            path.move(to: p(14.5, 9.5))
            path.addLine(to: p(22, 1.5))
            path.move(to: p(13, 2))
            path.addLine(to: p(3, 14))
            path.addLine(to: p(12, 14))
            path.move(to: p(12, 22))
            path.addLine(to: p(21, 22))

        case .slidersHorizontal:
            path.move(to: p(21, 4))
            path.addLine(to: p(14, 4))
            path.move(to: p(10, 4))
            path.addLine(to: p(3, 4))
            path.move(to: p(21, 12))
            path.addLine(to: p(12, 12))
            path.move(to: p(8, 12))
            path.addLine(to: p(3, 12))
            path.move(to: p(21, 20))
            path.addLine(to: p(16, 20))
            path.move(to: p(12, 20))
            path.addLine(to: p(3, 20))
            path.move(to: p(14, 2))
            path.addLine(to: p(14, 6))
            path.move(to: p(8, 10))
            path.addLine(to: p(8, 14))
            path.move(to: p(16, 18))
            path.addLine(to: p(16, 22))

        case .lock:
            path.addRoundedRect(
                in: CGRect(x: p(5, 11).x, y: p(5, 11).y, width: r(14), height: r(10)),
                cornerSize: CGSize(width: r(2), height: r(2))
            )
            path.move(to: p(9, 11))
            path.addLine(to: p(9, 8))
            path.addArc(center: p(12, 8), radius: r(3), startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            path.addLine(to: p(15, 11))
        }

        return path
    }
}
