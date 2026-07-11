import AVFoundation
import Speech

enum PronunciationRecognizerError: LocalizedError {
    case notAuthorized
    case recognizerUnavailable
    case noSpeech
    case exportFailed

    var errorDescription: String? {
        switch self {
        case .notAuthorized: return "Speech recognition permission is required to score pronunciation."
        case .recognizerUnavailable: return "Speech recognition is not available for this language."
        case .noSpeech: return "We couldn't hear speech in that clip — try again closer to the mic."
        case .exportFailed: return "Could not read audio from the recording."
        }
    }
}

/// Transcribes practice clips on-device, then the server scores the transcript.
enum PronunciationRecognizer {
    static func transcribe(videoURL: URL, langCode: String) async throws -> String {
        let status = await requestAuthorization()
        guard status == .authorized else { throw PronunciationRecognizerError.notAuthorized }

        let locale = LanguageCatalog.speechRecognitionLocale(for: langCode)
        guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.isAvailable else {
            throw PronunciationRecognizerError.recognizerUnavailable
        }

        let audioURL = try await exportAudio(from: videoURL)
        defer { try? FileManager.default.removeItem(at: audioURL) }

        return try await withCheckedThrowingContinuation { continuation in
            let request = SFSpeechURLRecognitionRequest(url: audioURL)
            request.shouldReportPartialResults = false
            request.taskHint = .dictation

            var finished = false
            recognizer.recognitionTask(with: request) { result, error in
                if finished { return }
                if let error {
                    finished = true
                    continuation.resume(throwing: error)
                    return
                }
                guard let result, result.isFinal else { return }
                finished = true
                let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
                if text.isEmpty {
                    continuation.resume(throwing: PronunciationRecognizerError.noSpeech)
                } else {
                    continuation.resume(returning: text)
                }
            }
        }
    }

    private static func requestAuthorization() async -> SFSpeechRecognizerAuthorizationStatus {
        await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { status in
                continuation.resume(returning: status)
            }
        }
    }

    private static func exportAudio(from videoURL: URL) async throws -> URL {
        let asset = AVURLAsset(url: videoURL)
        guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetAppleM4A) else {
            throw PronunciationRecognizerError.exportFailed
        }
        let outURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("pron-audio-\(UUID().uuidString).m4a")
        session.outputURL = outURL
        session.outputFileType = .m4a

        if #available(iOS 18.0, *) {
            try await session.export(to: outURL, as: .m4a)
            return outURL
        }

        return try await withCheckedThrowingContinuation { continuation in
            session.exportAsynchronously {
                switch session.status {
                case .completed:
                    continuation.resume(returning: outURL)
                default:
                    continuation.resume(throwing: PronunciationRecognizerError.exportFailed)
                }
            }
        }
    }
}
