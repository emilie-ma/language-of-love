import Foundation

enum APIError: LocalizedError {
    case invalidURL
    case server(String)
    case decoding

    var errorDescription: String? {
        switch self {
        case .invalidURL: return "Invalid URL"
        case .server(let msg): return msg
        case .decoding: return "Could not read server response"
        }
    }
}

struct APIClient {
    let baseURL: URL

    init(baseURL: URL = AppConfig.resolvedAPIBase) {
        self.baseURL = baseURL
    }

    private func serverErrorMessage(data: Data, status: Int) -> String {
        if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let err = obj["error"] as? String,
           !err.isEmpty {
            return err
        }
        let plain = String(data: data, encoding: .utf8) ?? ""
        if status == 413 || plain.localizedCaseInsensitiveContains("entity too large")
            || plain.localizedCaseInsensitiveContains("payload too large") {
            return "Recording too large — try shorter clips or re-record."
        }
        return "Request failed (\(status))"
    }

    private func request<T: Decodable>(
        _ path: String,
        method: String = "GET",
        body: [String: Any]? = nil,
        timeout: TimeInterval = 15
    ) async throws -> T {
        guard let url = URL(string: path, relativeTo: baseURL) else { throw APIError.invalidURL }

        var req = URLRequest(url: url)
        req.httpMethod = method
        req.timeoutInterval = timeout
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let body {
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }

        let (data, response) = try await URLSession.shared.data(for: req)
        if let http = response as? HTTPURLResponse, http.statusCode >= 400 {
            throw APIError.server(serverErrorMessage(data: data, status: http.statusCode))
        }

        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw APIError.decoding
        }
    }

    struct CreateCoupleResponse: Decodable {
        let session: CoupleSession
        let memberId: String
        let inviteToken: String?
    }

    struct JoinCoupleResponse: Decodable {
        let session: CoupleSession
        let memberId: String
        let inviteToken: String?
    }

    struct VerifySignInResponse: Decodable {
        let session: CoupleSession
        let memberId: String
        let inviteToken: String?
    }

    struct SendSignInLinkResponse: Decodable {
        let ok: Bool?
        let message: String?
        let configured: Bool?
        let hint: String?
        let previewLink: String?
    }

    struct CoupleFetchResponse: Decodable {
        let session: CoupleSession
    }

    struct LessonsResponse: Decodable {
        let lessons: [Lesson]
    }

    struct LessonResponse: Decodable {
        let lesson: Lesson
    }

    struct CueBatchResponse: Decodable {
        let cues: [CueSuggestion]
        let scenarioId: String?
        let scenarioLabel: String?
    }

    struct SendInviteResponse: Decodable {
        let ok: Bool?
        let configured: Bool?
        let code: String?
    }

    func createCouple(
        name: String,
        email: String,
        speaks: String,
        learning: String,
        partnerName: String,
        partnerEmail: String
    ) async throws -> CreateCoupleResponse {
        try await request("/api/couple", method: "POST", body: [
            "action": "create",
            "name": name,
            "starterEmail": email,
            "speaks": speaks,
            "learning": learning,
            "partnerName": partnerName,
            "partnerEmail": partnerEmail,
        ])
    }

    func joinCouple(code: String, name: String, email: String? = nil, inviteToken: String? = nil) async throws -> JoinCoupleResponse {
        var body: [String: Any] = [
            "action": "join",
            "inviteCode": code.uppercased(),
            "name": name,
        ]
        if let email, !email.trimmingCharacters(in: .whitespaces).isEmpty {
            body["email"] = email.trimmingCharacters(in: .whitespaces)
        }
        if let inviteToken, !inviteToken.isEmpty {
            body["inviteToken"] = inviteToken
        }
        return try await request("/api/couple", method: "POST", body: body)
    }

    func fetchCouple(coupleId: String) async throws -> CoupleSession {
        let encoded = coupleId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? coupleId
        let res: CoupleFetchResponse = try await request("/api/couple?coupleId=\(encoded)")
        return res.session
    }

    /// Persist a new teaching language for the member. The server mirrors it
    /// onto the partner's `learning` so cue generation picks it up everywhere.
    func updateTeachingLanguage(coupleId: String, memberId: String, speaks: String) async throws -> CoupleSession {
        let res: CoupleFetchResponse = try await request("/api/couple", method: "POST", body: [
            "action": "updateLanguages",
            "coupleId": coupleId,
            "memberId": memberId,
            "speaks": speaks,
        ])
        return res.session
    }

    /// Persist or clear a compressed base64 profile photo for the member.
    func updateAvatar(coupleId: String, memberId: String, avatarDataUrl: String?) async throws -> CoupleSession {
        let res: CoupleFetchResponse = try await request("/api/couple", method: "POST", body: [
            "action": "updateAvatar",
            "coupleId": coupleId,
            "memberId": memberId,
            "avatarDataUrl": avatarDataUrl ?? "",
        ])
        return res.session
    }

    enum SendInviteOutcome {
        case sent
        case notConfigured
    }

    struct SendInviteResult {
        let outcome: SendInviteOutcome
        let code: String?
    }

    func sendInvite(to: String, starterName: String, coupleId: String) async throws -> SendInviteResult {
        guard let url = URL(string: "/api/send-invite", relativeTo: baseURL) else {
            throw APIError.invalidURL
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "to": to,
            "starterName": starterName,
            "coupleId": coupleId,
        ])

        let (data, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw APIError.decoding }

        if http.statusCode == 503,
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           obj["configured"] as? Bool == false {
            return SendInviteResult(outcome: .notConfigured, code: nil)
        }

        if http.statusCode >= 400 {
            throw APIError.server(serverErrorMessage(data: data, status: http.statusCode))
        }

        let code = (try? JSONDecoder().decode(SendInviteResponse.self, from: data))?.code
        return SendInviteResult(outcome: .sent, code: code)
    }

    func sendSignInLink(email: String) async throws -> SendSignInLinkResponse {
        guard let url = URL(string: "/api/auth/send-link", relativeTo: baseURL) else {
            throw APIError.invalidURL
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "email": email.trimmingCharacters(in: .whitespaces),
        ])

        let (data, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw APIError.decoding }

        if http.statusCode >= 400 {
            throw APIError.server(serverErrorMessage(data: data, status: http.statusCode))
        }

        return try JSONDecoder().decode(SendSignInLinkResponse.self, from: data)
    }

    func verifySignInToken(_ token: String) async throws -> VerifySignInResponse {
        try await request("/api/auth/verify", method: "POST", body: [
            "token": token,
        ])
    }

    func fetchLessons(coupleId: String, memberId: String? = nil) async throws -> [Lesson] {
        var path = "/api/lessons?coupleId=\(coupleId)"
        if let memberId, !memberId.isEmpty {
            let encoded = memberId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? memberId
            path += "&memberId=\(encoded)"
        }
        let res: LessonsResponse = try await request(path)
        return res.lessons
    }

    func fetchPhraseBreakdown(
        phrases: [String],
        spokenLang: String,
        learnerNative: String,
        chineseVariant: ChineseVariant?
    ) async throws -> (breakdowns: [[WordBreakdown]], phraseTranslations: [String?], fromAI: Bool) {
        struct Response: Decodable {
            let breakdowns: [[WordBreakdown]]
            let phraseTranslations: [String?]?
            let source: String?
        }
        var body: [String: Any] = [
            "phrases": phrases,
            "spokenLang": spokenLang,
            "learnerNative": learnerNative,
        ]
        if let chineseVariant {
            body["chineseVariant"] = chineseVariant.rawValue
        }
        let res: Response = try await request("/api/phrase-breakdown", method: "POST", body: body)
        return (res.breakdowns, res.phraseTranslations ?? [], res.source == "ai")
    }

    func fetchLesson(id: String) async throws -> Lesson {
        let res: LessonResponse = try await request("/api/lessons/\(id)")
        return res.lesson
    }

    func createLesson(_ payload: [String: Any]) async throws -> Lesson {
        struct Created: Decodable { let lesson: Lesson }
        let res: Created = try await request("/api/lessons", method: "POST", body: payload, timeout: 45)
        return res.lesson
    }

    func patchLesson(id: String, fields: [String: Any]) async throws -> Lesson {
        struct Patched: Decodable { let lesson: Lesson }
        let res: Patched = try await request("/api/lessons/\(id)", method: "PATCH", body: fields)
        return res.lesson
    }

    func deleteLesson(id: String, coupleId: String) async throws {
        struct Ok: Decodable { let ok: Bool }
        let encoded = coupleId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? coupleId
        let _: Ok = try await request("/api/lessons/\(id)?coupleId=\(encoded)", method: "DELETE")
    }

    func fetchCueBatch(
        partnerLearning: String,
        speakerNative: String,
        count: Int = 4,
        chineseVariant: ChineseVariant? = nil,
        scenarioId: String? = nil,
        scenarioTitle: String? = nil,
        shuffleScenario: Bool = false,
        entryNumber: Int? = nil,
        difficultyLevel: Int? = nil,
        usedPhraseKeys: [String]? = nil,
        reinforcePhrases: [String]? = nil,
        customTopic: String? = nil
    ) async throws -> CueBatchResponse {
        var body: [String: Any] = [
            "partnerLearning": partnerLearning,
            "speakerNative": speakerNative,
            "count": count,
        ]
        if let chineseVariant {
            body["chineseVariant"] = chineseVariant.rawValue
        }
        if let scenarioId {
            body["scenarioId"] = scenarioId
        }
        if let scenarioTitle, !scenarioTitle.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            body["scenarioTitle"] = scenarioTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if shuffleScenario {
            body["shuffleScenario"] = true
        }
        if let entryNumber {
            body["entryNumber"] = entryNumber
        }
        if let difficultyLevel {
            body["difficultyLevel"] = difficultyLevel
        }
        if let usedPhraseKeys, !usedPhraseKeys.isEmpty {
            body["usedPhraseKeys"] = usedPhraseKeys
        }
        if let reinforcePhrases, !reinforcePhrases.isEmpty {
            body["reinforcePhrases"] = reinforcePhrases
        }
        if let customTopic, !customTopic.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            body["customTopic"] = customTopic.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        return try await request("/api/cue-batch", method: "POST", body: body, timeout: 25)
    }

    func fetchCueSuggestion(
        partnerLearning: String,
        speakerNative: String,
        tone: String = "conversational",
        chineseVariant: ChineseVariant? = nil
    ) async throws -> CueSuggestion {
        var body: [String: Any] = [
            "partnerLearning": partnerLearning,
            "speakerNative": speakerNative,
            "tone": tone,
        ]
        if let chineseVariant {
            body["chineseVariant"] = chineseVariant.rawValue
        }
        return try await request("/api/cue-suggestion", method: "POST", body: body)
    }

    func translatePhrases(phrases: [String], from: String, to: String) async throws -> [String] {
        struct Res: Decodable { let translations: [String] }
        let res: Res = try await request("/api/translate-phrases", method: "POST", body: [
            "phrases": phrases,
            "fromLang": from,
            "toLang": to,
        ])
        return res.translations
    }

    struct PronunciationScoreResult: Decodable {
        let overall: Int
        let words: Int
        let pronunciation: Int
        let clarity: Int
        let transcript: String
        let feedback: String
    }

    func scorePronunciation(
        expectedPhrase: String,
        transcript: String,
        language: String
    ) async throws -> PronunciationScoreResult {
        try await request("/api/pronunciation-score", method: "POST", body: [
            "expectedPhrase": expectedPhrase,
            "transcript": transcript,
            "language": language,
        ])
    }
}
