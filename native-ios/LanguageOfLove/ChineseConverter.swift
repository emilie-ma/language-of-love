import Foundation

private let chineseVariantDefaultsKey = "lol_chinese_variant"

enum ChineseConverter {
    static func isChineseLang(_ code: String?) -> Bool {
        guard let code else { return false }
        let raw = code.trimmingCharacters(in: .whitespaces).lowercased().replacingOccurrences(of: "_", with: "-")
        return raw == "zh" || raw.hasPrefix("zh-")
    }

    static func convertHanzi(_ text: String, variant: ChineseVariant) -> String {
        guard !text.isEmpty else { return text }
        // "Traditional-Simplified" forward = Trad→Simp (reverse=false).
        // reverse=true  → Simp→Trad. So to TARGET Traditional we need reverse=true.
        if let converted = text.applyingTransform(
            StringTransform("Traditional-Simplified"),
            reverse: variant == .traditional
        ) {
            return converted
        }
        let mutable = NSMutableString(string: text)
        let ok = CFStringTransform(
            mutable,
            nil,
            "Traditional-Simplified" as CFString,
            variant == .traditional
        )
        return ok ? (mutable as String) : text
    }

    static func applyHanziForLang(_ text: String, lang: String, variant: ChineseVariant) -> String {
        guard isChineseLang(lang) else { return text }
        return convertHanzi(text, variant: variant)
    }

    static func storedChineseVariant() -> ChineseVariant {
        ChineseVariant(rawValue: UserDefaults.standard.string(forKey: chineseVariantDefaultsKey) ?? "") ?? .simplified
    }

    static func resolvedVariant(
        languageCode: String,
        stored: ChineseVariant,
        teachesCode: String? = nil
    ) -> ChineseVariant {
        if let teachesCode, !teachesCode.isEmpty {
            let teachesNorm = LanguageCatalog.normalizeLangCode(teachesCode, preferredVariant: stored)
            if teachesNorm == "zh-TW" { return .traditional }
            if teachesNorm == "zh-CN" { return .simplified }
        }

        let norm = LanguageCatalog.normalizeLangCode(languageCode, preferredVariant: stored)
        if norm == "zh-TW" { return .traditional }
        if norm == "zh-CN" { return .simplified }
        if isChineseLang(languageCode) { return stored }
        return stored
    }
}

extension LanguageCatalog {
    static func normalizeLangCode(_ code: String, preferredVariant: ChineseVariant? = nil) -> String {
        let raw = code.trimmingCharacters(in: .whitespaces).lowercased().replacingOccurrences(of: "_", with: "-")
        if raw == "zh-cn" || raw == "zh-hans" { return "zh-CN" }
        if raw == "zh-tw" || raw == "zh-hant" || raw == "zh-hk" || raw == "zh-mo" { return "zh-TW" }
        if raw == "zh" {
            let variant = preferredVariant ?? ChineseConverter.storedChineseVariant()
            return variant == .traditional ? "zh-TW" : "zh-CN"
        }
        if let match = supported.first(where: { $0.code.lowercased() == raw }) {
            return match.code
        }
        return code
    }

    static func chineseVariantFromLang(_ code: String) -> ChineseVariant? {
        let norm = normalizeLangCode(code)
        return supported.first { $0.code == norm }?.chineseVariant
    }
}

extension SessionStore {
    func syncChineseVariant(forLanguageCode code: String) {
        if let variant = LanguageCatalog.chineseVariantFromLang(code) {
            chineseVariant = variant
        }
    }
}
