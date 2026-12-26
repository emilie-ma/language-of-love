import SwiftUI
import UIKit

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
        let side = min(image.size.width, image.size.height)
        guard side > 0 else { return nil }
        let targetSide = min(side, maxDimension)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let renderer = UIGraphicsImageRenderer(
            size: CGSize(width: targetSide, height: targetSide),
            format: format
        )
        let rendered = renderer.image { _ in
            let scale = targetSide / side
            let drawW = image.size.width * scale
            let drawH = image.size.height * scale
            let origin = CGPoint(
                x: (targetSide - drawW) / 2,
                y: (targetSide - drawH) / 2
            )
            image.draw(in: CGRect(origin: origin, size: CGSize(width: drawW, height: drawH)))
        }
        guard let jpeg = rendered.jpegData(compressionQuality: 0.78) else { return nil }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}
