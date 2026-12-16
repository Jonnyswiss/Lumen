import Foundation

/// Darstellung (persönlich, ohne Passwort): Abendlicht, Schriftgrösse, Animationen, Startbild, Sprache – wie am Mac.
@MainActor
enum Look {
    private static let defaults: [String: Any] = ["abend": "auto", "abendAb": "20:00", "schrift": "normal", "anim": true, "bild": "", "sprache": "de"]
    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("darstellung.json")
    }()
    /// Hintergrundbilder (Web/bilder/liste.json), sobald es welche gibt
    private static let bilder: [String] = {
        guard let d = Web.text("bilder/liste.json").data(using: .utf8),
              let a = try? JSONSerialization.jsonObject(with: d) as? [String] else { return [] }
        return a
    }()
    private static var cache: [String: Any]?

    private static func load() -> [String: Any] {
        if let cache { return cache }
        var l = defaults
        if let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            for (k, v) in o { l[k] = v }
        }
        cache = l
        return l
    }

    static func handle(_ cmd: String, _ arg: Any?, fromLookPage: Bool) -> Any? {
        if cmd == "get" { return out(load()) }
        guard cmd == "set", fromLookPage, let a = arg as? [String: Any] else { return nil }
        var l = load()
        if let v = a["abend"] as? String, ["auto", "immer", "aus"].contains(v) { l["abend"] = v }
        if let v = a["abendAb"] as? String, v.range(of: "^\\d{1,2}:\\d{2}$", options: .regularExpression) != nil { l["abendAb"] = v }
        if let v = a["schrift"] as? String, ["normal", "gross", "sehrgross"].contains(v) { l["schrift"] = v }
        if let v = a["anim"] as? Bool { l["anim"] = v }
        if let v = a["bild"] as? String, v.isEmpty || bilder.contains(v) { l["bild"] = v }
        if let v = a["sprache"] as? String, ["de", "fr", "it", "en"].contains(v) { l["sprache"] = v }
        cache = l
        if let d = try? JSONSerialization.data(withJSONObject: l) { try? d.write(to: file, options: .atomic) }
        let o = out(l)
        for p in PageModel.all.allObjects { p.emit("look-changed", o) }
        return o
    }

    private static func out(_ l: [String: Any]) -> [String: Any] {
        var o = l
        o["bilder"] = bilder
        return o
    }
}
