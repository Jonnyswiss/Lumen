import Foundation

/// Lumen in vier Sprachen (wie mac-app/lib/i18n.js): Wörterbuch für die Seiten (sprache.js)
/// und Inhalte je Sprache (heilige.js → heilige.fr.js, bibel/12.json → bibel/fr/12.json).
@MainActor
enum I18n {
    private static var cache: (String, String)?

    static func skript() -> String {
        let l = Look.sprache
        if let c = cache, c.0 == l { return c.1 }
        var t = "{}"
        if l != "de", let s = try? String(contentsOf: Web.url("i18n/\(l).json"), encoding: .utf8) { t = s }
        let lang = (try? JSONSerialization.data(withJSONObject: [l], options: [])).flatMap { String(data: $0, encoding: .utf8) } ?? "[\"de\"]"
        let js = "window.LUMEN_LANG=\(lang)[0];window.LUMEN_T=\(t);"
        cache = (l, js)
        return js
    }

    static func neu() { cache = nil }

    static func lokaleDatei(_ file: URL) -> URL {
        let l = Look.sprache
        guard l != "de" else { return file }
        let dir = file.deletingLastPathComponent(), ext = file.pathExtension
        let base = file.deletingPathExtension().lastPathComponent
        let a = dir.appendingPathComponent(base + "." + l + (ext.isEmpty ? "" : "." + ext))
        if FileManager.default.fileExists(atPath: a.path) { return a }
        let b = dir.appendingPathComponent(l).appendingPathComponent(file.lastPathComponent)
        if dir.lastPathComponent == "bibel", FileManager.default.fileExists(atPath: b.path) { return b }
        return file
    }
}
