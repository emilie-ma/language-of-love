import AVFoundation
import Foundation

enum VideoSegmentEncoder {
    /// Raw MP4 bytes per clip — four clips + JSON must stay under Vercel's ~4.5MB body cap.
    /// Kept tight on size, but we prefer higher-resolution presets that still fit.
    static let maxRawBytesPerSegment = 780_000

    /// Compress a recorded clip for upload.
    /// Tries sharper portrait-friendly presets first; only falls back to soft
    /// 480p / LowQuality when the clip won't fit the upload budget.
    static func compressedMP4(from sourceURL: URL) async throws -> Data {
        let presets = [
            AVAssetExportPreset1280x720,
            AVAssetExportPreset960x540,
            AVAssetExportPresetMediumQuality,
            AVAssetExportPreset640x480,
            AVAssetExportPresetLowQuality,
        ]

        var bestUnderBudget: Data?
        var smallest: Data?

        for preset in presets {
            guard let data = try await exportMP4(from: sourceURL, preset: preset) else { continue }
            if smallest == nil || data.count < smallest!.count {
                smallest = data
            }
            if data.count <= maxRawBytesPerSegment {
                // First (highest quality) preset that fits wins.
                if bestUnderBudget == nil {
                    bestUnderBudget = data
                    break
                }
            }
        }

        if let bestUnderBudget, !bestUnderBudget.isEmpty {
            return bestUnderBudget
        }
        if let smallest, !smallest.isEmpty {
            return smallest
        }

        throw VideoSegmentEncoderError.exportFailed
    }

    static func estimatedUploadBytes(segmentCount: Int, averageRawBytes: Int) -> Int {
        // base64 expands ~4/3; add JSON wrapper overhead per segment.
        let perSegment = Int(Double(averageRawBytes) * 4.0 / 3.0) + 256
        return segmentCount * perSegment + 2048
    }

    private static func exportMP4(from sourceURL: URL, preset: String) async throws -> Data? {
        let asset = AVURLAsset(url: sourceURL)
        guard let export = AVAssetExportSession(asset: asset, presetName: preset) else {
            return nil
        }

        let outputURL = FileManager.default.temporaryDirectory
            .appendingPathComponent(UUID().uuidString)
            .appendingPathExtension("mp4")

        export.outputURL = outputURL
        export.outputFileType = .mp4
        export.shouldOptimizeForNetworkUse = true

        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            export.exportAsynchronously {
                continuation.resume()
            }
        }

        defer { try? FileManager.default.removeItem(at: outputURL) }

        guard export.status == .completed else { return nil }
        return try Data(contentsOf: outputURL)
    }
}

enum VideoSegmentEncoderError: LocalizedError {
    case exportFailed

    var errorDescription: String? {
        switch self {
        case .exportFailed:
            return "Could not prepare video for upload. Try re-recording this phrase."
        }
    }
}
