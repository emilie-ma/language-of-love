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
        body: [String: Any]? = nil
    ) async throws -> T {
        guard let url = URL(string: path, relativeTo: baseURL) else { throw APIError.invalidURL }

        var req = URLRequest(url: url)
        req.httpMethod = method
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
    }

    struct SendInviteResponse: Decodable {
        let ok: Bool?
        let configured: Bool?
    }

    func createCouple(
        name: String,
        email: String,
        speaks: String,
        learning: String,
        partnerEmail: String
    ) async throws -> CreateCoupleResponse {
        try await request("/api/couple", method: "POST", body: [
            "action": "create",
            "name": name,
            "starterEmail": email,
            "speaks": speaks,
            "learning": learning,
            "partnerEmail": partnerEmail,
        ])
    }

    func joinCouple(code: String, name: String, inviteToken: String?) async throws -> JoinCoupleResponse {
        var body: [String: Any] = [
            "action": "join",
            "inviteCode": code.uppercased(),
            "name": name,
        ]
        if let inviteToken, !inviteToken.isEmpty {
            body["inviteToken"] = inviteToken
        }
        return try await request("/api/couple", method: "POST", body: body)
    }

    func fetchCouple(coupleId: String) async throws -> CoupleSession {
        let res: CoupleFetchResponse = try await request("/api/couple?coupleId=\(coupleId)")
        return res.session
    }

    enum SendInviteOutcome {
        case sent
        case notConfigured
    }

    func sendInvite(to: String, starterName: String, code: String) async throws -> SendInviteOutcome {
        guard let url = URL(string: "/api/send-invite", relativeTo: baseURL) else {
            throw APIError.invalidURL
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "to": to,
            "starterName": starterName,
            "code": code,
        ])

        let (data, response) = try await URLSession.shared.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw APIError.decoding }

        if http.statusCode == 503,
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           obj["configured"] as? Bool == false {
            return .notConfigured
        }

        if http.statusCode >= 400 {
            throw APIError.server(serverErrorMessage(data: data, status: http.statusCode))
        }

        return .sent
    }

    func fetchLessons(coupleId: String) async throws -> [Lesson] {
        let res: LessonsResponse = try await request("/api/lessons?coupleId=\(coupleId)")
        return res.lessons
    }

    func fetchLesson(id: String) async throws -> Lesson {
        let res: LessonResponse = try await request("/api/lessons/\(id)")
        return res.lesson
    }

    func createLesson(_ payload: [String: Any]) async throws -> Lesson {
        struct Created: Decodable { let lesson: Lesson }
        let res: Created = try await request("/api/lessons", method: "POST", body: payload)
        return res.lesson
    }

    func patchLesson(id: String, fields: [String: Any]) async throws -> Lesson {
        struct Patched: Decodable { let lesson: Lesson }
        let res: Patched = try await request("/api/lessons/\(id)", method: "PATCH", body: fields)
        return res.lesson
    }

    func fetchCueBatch(
        partnerLearning: String,
        speakerNative: String,
        count: Int = 4,
        chineseVariant: ChineseVariant? = nil
    ) async throws -> [CueSuggestion] {
        var body: [String: Any] = [
            "partnerLearning": partnerLearning,
            "speakerNative": speakerNative,
            "count": count,
        ]
        if let chineseVariant {
            body["chineseVariant"] = chineseVariant.rawValue
        }
        let res: CueBatchResponse = try await request("/api/cue-batch", method: "POST", body: body)
        return res.cues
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
}
