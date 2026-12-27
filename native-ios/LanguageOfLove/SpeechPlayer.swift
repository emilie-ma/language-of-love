import AVFoundation
import Combine

/// Singleton wrapper around `AVSpeechSynthesizer` for text-to-speech playback.
/// Used by `SpeechButton` to let learners hear the target-language phrase
/// (Google Translate / Duolingo-style pronunciation audio).
@MainActor
final class SpeechPlayer: NSObject, ObservableObject {
    static let shared = SpeechPlayer()

    private let synthesizer = AVSpeechSynthesizer()
    @Published var isSpeaking = false

    private override init() {
        super.init()
        synthesizer.delegate = self
    }

    func speak(_ text: String, langCode: String) {
        synthesizer.stopSpeaking(at: .immediate)
        PlayerCoordinator.shared.pauseAll()
        let utterance = AVSpeechUtterance(string: text)
        let locale = bcp47(langCode)
        utterance.voice = AVSpeechSynthesisVoice(language: locale)
        // Slightly slower than default — easier to follow while learning.
        utterance.rate = 0.42
        utterance.pitchMultiplier = 1.0
        synthesizer.speak(utterance)
    }

    func stop() {
        synthesizer.stopSpeaking(at: .immediate)
    }

    // MARK: – BCP-47 locale mapping

    private func bcp47(_ lang: String) -> String {
        let map: [String: String] = [
            "ru": "ru-RU",
            "zh-TW": "zh-TW",
            "zh-CN": "zh-CN",
            "es": "es-ES",
            "fr": "fr-FR",
            "de": "de-DE",
            "it": "it-IT",
            "ja": "ja-JP",
            "ko": "ko-KR",
            "ar": "ar-SA",
            "pt": "pt-BR",
            "hi": "hi-IN",
            "tr": "tr-TR",
            "nl": "nl-NL",
            "pl": "pl-PL",
            "sv": "sv-SE",
            "no": "nb-NO",
            "da": "da-DK",
            "fi": "fi-FI",
            "uk": "uk-UA",
            "he": "he-IL",
            "th": "th-TH",
            "vi": "vi-VN",
        ]
        return map[lang] ?? lang
    }
}

// MARK: – AVSpeechSynthesizerDelegate

extension SpeechPlayer: AVSpeechSynthesizerDelegate {
    nonisolated func speechSynthesizer(
        _ synthesizer: AVSpeechSynthesizer,
        didStart utterance: AVSpeechUtterance
    ) {
        Task { @MainActor in self.isSpeaking = true }
    }

    nonisolated func speechSynthesizer(
        _ synthesizer: AVSpeechSynthesizer,
        didFinish utterance: AVSpeechUtterance
    ) {
        Task { @MainActor in self.isSpeaking = false }
    }

    nonisolated func speechSynthesizer(
        _ synthesizer: AVSpeechSynthesizer,
        didCancel utterance: AVSpeechUtterance
    ) {
        Task { @MainActor in self.isSpeaking = false }
    }
}
