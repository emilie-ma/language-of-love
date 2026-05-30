import Foundation

enum AppConfig {
    /// Production API — same backend as the web app.
    static let apiBaseURL = URL(string: "https://language-of-love.vercel.app")!

    /// Override for local dev: set UserDefaults key `lol_api_base` to `http://localhost:3000`
    static var resolvedAPIBase: URL {
        if let override = UserDefaults.standard.string(forKey: "lol_api_base"),
           let url = URL(string: override) {
            return url
        }
        return apiBaseURL
    }

    static let lessonPhraseCount = 4
    static let maxSegmentSeconds: TimeInterval = 8
    static let maxTotalSeconds: TimeInterval = 32
}
