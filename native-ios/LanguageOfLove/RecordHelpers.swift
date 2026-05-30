import Foundation

enum RecordHelpers {
    static func phraseSlotIndex(segmentsCount: Int) -> Int {
        min(segmentsCount, AppConfig.lessonPhraseCount - 1)
    }

    static func nextTone(after current: String?) -> String {
        switch current {
        case "tender": return "conversational"
        case "conversational": return "playful"
        default: return "tender"
        }
    }

    static func parseCustomCueLines(_ text: String) -> [String] {
        text
            .split(separator: "\n", omittingEmptySubsequences: true)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
    }

    static func effectiveDurationMs(reported: Int, startedAt: Date?) -> Int {
        if reported > 0 { return reported }
        if let startedAt {
            return max(100, Int(Date().timeIntervalSince(startedAt) * 1000))
        }
        return 100
    }

    static func canStartRecording(
        segmentsCount: Int,
        hasPending: Bool,
        isRecording: Bool,
        isReady: Bool,
        hasCue: Bool
    ) -> Bool {
        !hasPending
            && !isRecording
            && isReady
            && hasCue
            && segmentsCount < AppConfig.lessonPhraseCount
    }
}
