import SwiftUI

/// Snapchat-style thin white bezel — clear center, blurred white edges.
struct RingLightOverlay: View {
    let intensity: Double

    var body: some View {
        GeometryReader { geo in
            let minSide = min(geo.size.width, geo.size.height)
            let lineWidth = min(34, max(26, minSide * (0.056 + intensity * 0.012)))
            let white = Color.white.opacity(0.88 + intensity * 0.12)
            let tint = Color.white.opacity(0.35 + intensity * 0.25)

            ZStack {
                RoundedRectangle(cornerRadius: 0)
                    .strokeBorder(tint, lineWidth: lineWidth)
                    .blur(radius: lineWidth * 0.28)

                RoundedRectangle(cornerRadius: 0)
                    .strokeBorder(
                        LinearGradient(
                            colors: [white, tint, white],
                            startPoint: .top,
                            endPoint: .bottom
                        ),
                        lineWidth: lineWidth * 0.85
                    )
                    .blur(radius: lineWidth * 0.08)
            }
        }
    }
}

struct RingLightSettingsPanel: View {
    @Binding var intensity: Double
    var onIntensityChange: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Ring light")
                .font(.subheadline.bold())
                .foregroundStyle(.white)

            Slider(value: $intensity, in: 0.45...1.0)
                .tint(.white)
                .onChange(of: intensity) { _, _ in
                    onIntensityChange()
                }
        }
        .padding(16)
        .frame(width: 220)
        .background(Color(white: 0.15).opacity(0.92))
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }
}
