import Foundation

enum CoupleRole: String, Codable {
    case starter, partner
}

enum ConversationRole: String, Codable {
    case teacher, learner
}

struct CoupleMember: Codable, Identifiable, Equatable {
    let id: String
    let name: String
    let speaks: String
    let learning: String
    let role: CoupleRole
    var avatarDataUrl: String?
}

struct CoupleSession: Codable, Equatable {
    let coupleId: String
    let inviteCode: String
    var members: [CoupleMember]
    var starterEmail: String?
    var partnerEmail: String?
    var partnerName: String?
    let createdAt: String
}

struct UserCoupleState: Codable, Equatable {
    let memberId: String
    var session: CoupleSession
}

enum ChineseVariant: String, Codable {
    case simplified, traditional
}

struct TranscriptSegment: Codable, Equatable {
    let text: String
    let startMs: Int
    let endMs: Int
}

struct WordBreakdown: Codable, Equatable {
    let gloss: String
    let hanzi: String
    let pinyin: String
    var startChar: Int?
    var endChar: Int?
}

struct PhraseEntry: Codable, Equatable, Identifiable {
    var id: String { text + (translation ?? "") }
    let text: String
    var startMs: Int?
    var endMs: Int?
    var sourceCue: String?
    var translation: String?
    var breakdown: [WordBreakdown]?
    var chineseVariant: ChineseVariant?
    var turnRole: ConversationRole?
    var promptContext: String?
    var partnerLine: String?
    var partnerLineHint: String?
}

enum PhraseSource: String, Codable {
    case transcript, transcriptResplit = "transcript-resplit", cues, script
}

enum LessonKind: String, Codable {
    case video, starter
}

struct LessonSegment: Codable, Identifiable, Equatable {
    let id: String
    let videoBase64: String
    let durationMs: Int
    var thumbnailBase64: String?
    var transcript: [TranscriptSegment]?
    var videoMime: String?
}

struct Lesson: Codable, Identifiable, Equatable {
    let id: String
    let coupleId: String
    let topic: String
    let topicLabel: String
    let script: [String]
    var cues: [String]?
    let phrases: [String]
    var phraseEntries: [PhraseEntry]?
    var phraseSource: PhraseSource?
    var videoDataUrl: String?
    var segments: [LessonSegment]?
    var transcript: [TranscriptSegment]?
    var durationMs: Int?
    var notes: String?
    var translations: [String]?
    var phraseLang: String?
    var glossLang: String?
    let createdBy: String
    var authorMemberId: String?
    let createdByRole: CoupleRole
    let createdAt: String
    var kind: LessonKind?
    var chineseVariant: ChineseVariant?
    var scenarioId: String?
    var scenarioLabel: String?
    var conversationRoles: [ConversationRole]?
    var practicedAt: String?
    var practiceProgress: Int?
}

extension Lesson {
    /// Drop bulky video payloads before persisting in UserDefaults.
    func strippedForCache() -> Lesson {
        var copy = self
        copy.videoDataUrl = nil
        if let segs = copy.segments {
            copy.segments = segs.map { seg in
                LessonSegment(
                    id: seg.id,
                    videoBase64: "",
                    durationMs: seg.durationMs,
                    thumbnailBase64: nil,
                    transcript: seg.transcript,
                    videoMime: seg.videoMime
                )
            }
        }
        return copy
    }
}

struct RubyCharPair: Codable, Equatable {
    let char: String
    let py: String
}

struct CueSuggestion: Codable, Equatable {
    let cue: String
    let hint: String
    let tone: String?
    var source: String?
    let role: String?
    let promptContext: String?
    let ruby: [RubyCharPair]?
    var partnerLine: String?
    var partnerLineHint: String?
}

struct LanguageOption: Identifiable, Hashable {
    let code: String
    let displayName: String
    var chineseVariant: ChineseVariant?

    var id: String { code }
}

enum LanguageCatalog {
    static let supported: [LanguageOption] = [
        .init(code: "en", displayName: "English"),
        .init(code: "es", displayName: "Spanish"),
        .init(code: "fr", displayName: "French"),
        .init(code: "de", displayName: "German"),
        .init(code: "it", displayName: "Italian"),
        .init(code: "pt", displayName: "Portuguese"),
        .init(code: "zh-CN", displayName: "Mandarin (Simplified)", chineseVariant: .simplified),
        .init(code: "zh-TW", displayName: "Mandarin (Traditional)", chineseVariant: .traditional),
        .init(code: "ko", displayName: "Korean"),
        .init(code: "ja", displayName: "Japanese"),
        .init(code: "hi", displayName: "Hindi"),
        .init(code: "ar", displayName: "Arabic"),
        .init(code: "ru", displayName: "Russian"),
        .init(code: "tr", displayName: "Turkish"),
        .init(code: "vi", displayName: "Vietnamese"),
    ]

    static func displayName(for code: String) -> String {
        supported.first { $0.code == code }?.displayName ?? code.uppercased()
    }

    static func langAbbrev(for code: String) -> String {
        let norm = LanguageCatalog.normalizeLangCode(code)
        switch norm {
        case "en": return "EN"
        case "es": return "ES"
        case "fr": return "FR"
        case "de": return "DE"
        case "it": return "IT"
        case "pt": return "PT"
        case "zh-CN", "zh-TW": return "ZH"
        case "ko": return "KO"
        case "ja": return "JA"
        case "hi": return "HI"
        case "ar": return "AR"
        case "ru": return "RU"
        case "tr": return "TR"
        case "vi": return "VI"
        default: return String(norm.prefix(2)).uppercased()
        }
    }

    static func speechRecognitionLocale(for code: String) -> Locale {
        let norm = normalizeLangCode(code)
        switch norm {
        case "en": return Locale(identifier: "en-US")
        case "es": return Locale(identifier: "es-ES")
        case "fr": return Locale(identifier: "fr-FR")
        case "de": return Locale(identifier: "de-DE")
        case "it": return Locale(identifier: "it-IT")
        case "pt": return Locale(identifier: "pt-BR")
        case "zh-CN": return Locale(identifier: "zh-CN")
        case "zh-TW": return Locale(identifier: "zh-TW")
        case "ko": return Locale(identifier: "ko-KR")
        case "ja": return Locale(identifier: "ja-JP")
        case "hi": return Locale(identifier: "hi-IN")
        case "ar": return Locale(identifier: "ar-SA")
        case "ru": return Locale(identifier: "ru-RU")
        case "tr": return Locale(identifier: "tr-TR")
        case "vi": return Locale(identifier: "vi-VN")
        default: return Locale(identifier: "en-US")
        }
    }
}

struct RecordedSegment: Identifiable, Equatable {
    let id: String
    let fileURL: URL
    let durationMs: Int
    let cue: String
}
