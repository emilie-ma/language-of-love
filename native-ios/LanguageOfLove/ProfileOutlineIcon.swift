import SwiftUI

/// Line-art profile bust — head circle + shoulder arc (matches provided symbol).
struct ProfileOutlineIcon: Shape {
    func path(in rect: CGRect) -> Path {
        let w = rect.width
        let cx = rect.midX
        let headR = w * 0.19
        let headCenterY = rect.height * 0.33

        var path = Path()
        path.addEllipse(in: CGRect(
            x: cx - headR,
            y: headCenterY - headR,
            width: headR * 2,
            height: headR * 2
        ))

        let shoulderR = w * 0.36
        let arcCenterY = headCenterY + headR * 1.72
        path.addArc(
            center: CGPoint(x: cx, y: arcCenterY),
            radius: shoulderR,
            startAngle: .degrees(200),
            endAngle: .degrees(-20),
            clockwise: true
        )

        return path
    }
}

struct ProfileOutlineIconView: View {
    var size: CGFloat = 26
    var color: Color = .white.opacity(0.9)
    var lineWidth: CGFloat = 2.4

    var body: some View {
        ProfileOutlineIcon()
            .stroke(color, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round))
            .frame(width: size, height: size)
    }
}
