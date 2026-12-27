import SwiftUI
import UIKit

struct IdentifiableUIImage: Identifiable {
    let id = UUID()
    let image: UIImage
}

/// Circular profile photo with graceful Pastel Glass initials fallback.
struct MemberAvatarView: View {
    let name: String
    let avatarDataUrl: String?
    var size: CGFloat = 48
    var isPartner: Bool = false
    var ringColor: Color = .white

    private var uiImage: UIImage? {
        AvatarImageCodec.decode(dataUrl: avatarDataUrl)
    }

    private var fallbackGradient: LinearGradient {
        LinearGradient(
            colors: isPartner
                ? [LOLTheme.blushRose, LOLTheme.lavender]
                : [LOLTheme.periwinkle, LOLTheme.lavender],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    var body: some View {
        Group {
            if let image = uiImage {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
            } else {
                ZStack {
                    fallbackGradient
                    Text(initials(for: name))
                        .font(.system(size: max(11, size * 0.36), weight: .bold))
                        .foregroundStyle(LOLTheme.deepSlate)
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(
            Circle()
                .stroke(ringColor.opacity(0.9), lineWidth: size >= 44 ? 2 : 1.5)
        )
    }

    private func initials(for name: String) -> String {
        let parts = name.split(separator: " ")
        let letters = parts.prefix(2).compactMap { $0.first.map(String.init) }
        let joined = letters.joined().uppercased()
        return joined.isEmpty ? "?" : joined
    }
}

enum AvatarImageCodec {
    private static let cache = NSCache<NSString, UIImage>()

    static func decode(dataUrl: String?) -> UIImage? {
        guard let raw = dataUrl?.trimmingCharacters(in: .whitespacesAndNewlines),
              !raw.isEmpty else { return nil }
        let key = raw as NSString
        if let cached = cache.object(forKey: key) {
            return cached
        }
        guard let comma = raw.firstIndex(of: ",") else { return nil }
        let base64 = String(raw[raw.index(after: comma)...])
        guard let data = Data(base64Encoded: base64),
              let img = UIImage(data: data) else { return nil }
        cache.setObject(img, forKey: key)
        return img
    }

    /// Center-crop to square, scale to <= 256px, and encode as compact JPEG data URL (< ~60 KB).
    static func encodeJPEGDataURL(from image: UIImage, maxDimension: CGFloat = 256) -> String? {
        encodeCroppedJPEGDataURL(
            from: image,
            scale: 1.0,
            offset: .zero,
            cropDiameter: maxDimension,
            maxDimension: maxDimension
        )
    }

    /// Crop `image` using the interactive circular cropper's `scale` (>= 1) and `offset`
    /// (in points relative to a `cropDiameter` circle), then encode as a 256x256 JPEG data URL.
    static func encodeCroppedJPEGDataURL(
        from image: UIImage,
        scale: CGFloat,
        offset: CGSize,
        cropDiameter: CGFloat,
        maxDimension: CGFloat = 256
    ) -> String? {
        let imgW = image.size.width
        let imgH = image.size.height
        let minSide = min(imgW, imgH)
        guard minSide > 0, cropDiameter > 0 else { return nil }

        let baseScale = cropDiameter / minSide
        let baseW = imgW * baseScale
        let baseH = imgH * baseScale

        let clampedScale = max(1.0, scale)
        let targetSide = maxDimension
        let ratio = targetSide / cropDiameter

        let drawW = baseW * clampedScale * ratio
        let drawH = baseH * clampedScale * ratio
        let origin = CGPoint(
            x: (targetSide - drawW) / 2 + offset.width * ratio,
            y: (targetSide - drawH) / 2 + offset.height * ratio
        )

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let renderer = UIGraphicsImageRenderer(
            size: CGSize(width: targetSide, height: targetSide),
            format: format
        )
        let rendered = renderer.image { _ in
            image.draw(in: CGRect(origin: origin, size: CGSize(width: drawW, height: drawH)))
        }
        guard let jpeg = rendered.jpegData(compressionQuality: 0.78) else { return nil }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}

/// Interactive circular profile-photo cropper with drag (pan), pinch-to-zoom, and zoom slider.
struct ProfilePhotoCropSheet: View {
    let image: UIImage
    var onCancel: () -> Void
    var onSave: (String) -> Void

    @State private var scale: CGFloat = 1.0
    @State private var lastScale: CGFloat = 1.0
    @State private var offset: CGSize = .zero
    @State private var lastOffset: CGSize = .zero
    @State private var isEncoding = false

    private let minScale: CGFloat = 1.0
    private let maxScale: CGFloat = 4.0

    var body: some View {
        GeometryReader { geo in
            let cropDiameter = min(geo.size.width - 48, 300)
            let baseSize = fittedBaseSize(for: cropDiameter)

            ZStack {
                Color(red: 0.09, green: 0.09, blue: 0.14).ignoresSafeArea()

                VStack(spacing: 0) {
                    // Top bar
                    HStack {
                        Button("Cancel") {
                            onCancel()
                        }
                        .font(.system(size: 16, weight: .medium))
                        .foregroundStyle(.white.opacity(0.85))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)

                        Spacer()

                        Text("Move & Scale")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(.white)

                        Spacer()

                        Button {
                            commitCrop(cropDiameter: cropDiameter)
                        } label: {
                            if isEncoding {
                                ProgressView().tint(.white)
                                    .frame(width: 56)
                            } else {
                                Text("Save")
                                    .font(.system(size: 15, weight: .bold))
                                    .foregroundStyle(LOLTheme.deepSlate)
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 8)
                                    .background(LOLTheme.periwinkle, in: Capsule())
                            }
                        }
                        .buttonStyle(.plain)
                        .disabled(isEncoding)
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 16)
                    .padding(.bottom, 12)

                    Spacer()

                    // Interactive circular crop stage
                    ZStack {
                        Image(uiImage: image)
                            .resizable()
                            .frame(width: baseSize.width, height: baseSize.height)
                            .scaleEffect(scale)
                            .offset(offset)

                        // Dimmed mask outside circle
                        CircularCutoutMask(diameter: cropDiameter)
                            .fill(Color.black.opacity(0.62), style: FillStyle(eoFill: true))
                            .allowsHitTesting(false)

                        Circle()
                            .stroke(Color.white.opacity(0.92), lineWidth: 2.5)
                            .frame(width: cropDiameter, height: cropDiameter)
                            .allowsHitTesting(false)
                    }
                    .frame(width: geo.size.width, height: cropDiameter + 64)
                    .clipped()
                    .contentShape(Rectangle())
                    .gesture(
                        SimultaneousGesture(
                            DragGesture()
                                .onChanged { value in
                                    let proposed = CGSize(
                                        width: lastOffset.width + value.translation.width,
                                        height: lastOffset.height + value.translation.height
                                    )
                                    offset = clampedOffset(proposed, scale: scale, baseSize: baseSize, cropDiameter: cropDiameter)
                                }
                                .onEnded { _ in
                                    lastOffset = offset
                                },
                            MagnificationGesture()
                                .onChanged { value in
                                    let next = min(max(lastScale * value, minScale), maxScale)
                                    scale = next
                                    offset = clampedOffset(offset, scale: next, baseSize: baseSize, cropDiameter: cropDiameter)
                                }
                                .onEnded { _ in
                                    lastScale = scale
                                    lastOffset = offset
                                }
                        )
                    )

                    Spacer()

                    // Zoom slider + bottom Save button
                    VStack(spacing: 18) {
                        HStack(spacing: 12) {
                            Image(systemName: "minus.magnifyingglass")
                                .foregroundStyle(.white.opacity(0.75))
                            Slider(value: Binding(
                                get: { scale },
                                set: { next in
                                    scale = next
                                    lastScale = next
                                    offset = clampedOffset(offset, scale: next, baseSize: baseSize, cropDiameter: cropDiameter)
                                    lastOffset = offset
                                }
                            ), in: minScale...maxScale)
                            .tint(LOLTheme.periwinkle)
                            Image(systemName: "plus.magnifyingglass")
                                .foregroundStyle(.white.opacity(0.75))
                        }
                        .padding(.horizontal, 28)

                        Button {
                            commitCrop(cropDiameter: cropDiameter)
                        } label: {
                            Text(isEncoding ? "Saving…" : "Save photo")
                                .font(.system(size: 16, weight: .bold))
                                .foregroundStyle(LOLTheme.deepSlate)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 15)
                                .background(LOLTheme.heroGradient, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                        .buttonStyle(.plain)
                        .disabled(isEncoding)
                        .padding(.horizontal, 24)
                    }
                    .padding(.bottom, 28)
                }
            }
        }
    }

    private func fittedBaseSize(for cropDiameter: CGFloat) -> CGSize {
        let w = max(image.size.width, 1)
        let h = max(image.size.height, 1)
        let factor = cropDiameter / min(w, h)
        return CGSize(width: w * factor, height: h * factor)
    }

    private func clampedOffset(
        _ proposed: CGSize,
        scale: CGFloat,
        baseSize: CGSize,
        cropDiameter: CGFloat
    ) -> CGSize {
        let maxX = max(0, (baseSize.width * scale - cropDiameter) / 2)
        let maxY = max(0, (baseSize.height * scale - cropDiameter) / 2)
        return CGSize(
            width: min(max(proposed.width, -maxX), maxX),
            height: min(max(proposed.height, -maxY), maxY)
        )
    }

    private func commitCrop(cropDiameter: CGFloat) {
        guard !isEncoding else { return }
        isEncoding = true
        let encoded = AvatarImageCodec.encodeCroppedJPEGDataURL(
            from: image,
            scale: scale,
            offset: offset,
            cropDiameter: cropDiameter
        )
        isEncoding = false
        if let encoded {
            onSave(encoded)
        } else {
            onCancel()
        }
    }
}

private struct CircularCutoutMask: Shape {
    let diameter: CGFloat

    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.addRect(rect)
        let circleRect = CGRect(
            x: rect.midX - diameter / 2,
            y: rect.midY - diameter / 2,
            width: diameter,
            height: diameter
        )
        path.addEllipse(in: circleRect)
        return path
    }
}
