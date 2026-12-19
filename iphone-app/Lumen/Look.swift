import Foundation

/// Darstellung (persönlich, ohne Passwort): Abendlicht, Schriftgrösse, Animationen, Startbild, Sprache – wie am Mac.
@MainActor
enum Look {
    private static let defaults: [String: Any] = ["ausrichtung": "katholisch", "thema": "creme", "stil": "warm", "startklang": true, "farbe": "gold", "dichte": "normal",
                                                   "glas": false, "illu": true, "uhr": "digital", "abend": "auto", "abendAb": "20:00", "schrift": "normal",
                                                   "anim": true, "bild": "", "sprache": "de", "wischen": true]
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
        // Neue Installationen: Sprache vom iPhone (wie am Mac nur beim ersten Start; bestehende bleiben Deutsch)
        if !FileManager.default.fileExists(atPath: file.path) {
            let sys = String((Locale.preferredLanguages.first ?? "de").prefix(2))
            l["sprache"] = ["de", "fr", "it", "en"].contains(sys) ? sys : "en"
        }
        cache = l
        return l
    }

    /// Sprache der Lumen-Seiten (de, fr, it, en)
    static var sprache: String { load()["sprache"] as? String ?? "de" }

    /// Grundfarbe für die App-Teile ausserhalb der Seiten (Leiste unten, Blätter)
    static var thema: String { load()["thema"] as? String ?? "creme" }

    /// Gewählte Glaubensausrichtung (katholisch, christlich, ohne)
    static var ausrichtung: String { load()["ausrichtung"] as? String ?? "katholisch" }

    static func handle(_ cmd: String, _ arg: Any?, page: String) -> Any? {
        if cmd == "get" { return out(load()) }
        guard cmd == "set", var a = arg as? [String: Any] else { return nil }
        // wie am Mac: Einrichtung darf nur Name und Ausrichtung setzen, Patron-Seite nur Patron, Jahresheiliger und Novene
        if page == "wizard.html" { a = a.filter { ["name", "ausrichtung"].contains($0.key) } }
        if page == "patron.html" { a = a.filter { ["patron", "jahresheiliger", "novene"].contains($0.key) } }
        guard ["darstellung.html", "wizard.html", "patron.html"].contains(page) else { return nil }
        var l = load()
        let pick = { (k: String, ok: [String]) in if let v = a[k] as? String, ok.contains(v) { l[k] = v } }
        pick("abend", ["auto", "immer", "aus"])
        if let v = a["abendAb"] as? String, v.range(of: "^\\d{1,2}:\\d{2}$", options: .regularExpression) != nil { l["abendAb"] = v }
        pick("schrift", ["normal", "gross", "sehrgross"])
        pick("uhr", ["digital", "analog", "aus"])
        if let v = a["name"] as? String { l["name"] = String(v.replacingOccurrences(of: "[<>\\n\\r]", with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces).prefix(30)) }
        for k in ["anim", "wischen", "glas", "illu", "bildKlar", "startklang", "sekunden", "kontrast"] where a[k] != nil { l[k] = (a[k] as? Bool) ?? ((a[k] as? NSNumber)?.boolValue ?? false) }
        if let v = a["bild"] as? String, v.isEmpty || bilder.contains(v) { l["bild"] = v }
        pick("sprache", ["de", "fr", "it", "en"])
        pick("farbe", ["gold", "salbei", "himmelblau", "weinrot", "kirchenjahr"])
        pick("dichte", ["normal", "kompakt", "luftig"])
        if let v = a["glasStaerke"] as? NSNumber { l["glasStaerke"] = max(0, min(100, Int(v.doubleValue.rounded()))) }
        pick("stil", ["warm", "ruhig"])
        pick("thema", ["creme", "weiss", "dunkel", "system"])
        pick("ausrichtung", ["katholisch", "christlich", "ohne"])
        let idOK = { (v: Any?) -> String? in (v as? String).flatMap { $0.range(of: "^[a-z0-9]{2,20}$", options: .regularExpression) != nil ? $0 : nil } }
        if let j = a["jahresheiliger"] as? [String: Any], let jahr = (j["jahr"] as? NSNumber)?.intValue, (1000...9999).contains(jahr), let id = idOK(j["id"]) { l["jahresheiliger"] = ["jahr": jahr, "id": id] }
        if let n = a["novene"] as? [String: Any], let id = idOK(n["id"]), let jahr = (n["jahr"] as? NSNumber)?.intValue, (1000...9999).contains(jahr), let tage = n["tage"] as? [Any] {
            l["novene"] = ["id": id, "jahr": jahr, "tage": Array(tage.compactMap { ($0 as? NSNumber)?.intValue }.filter { (1...9).contains($0) }.prefix(9))]
        }
        if let v = a["patron"] as? String, v.isEmpty || idOK(v) != nil { l["patron"] = v }
        let alteSprache = sprache
        cache = l
        if let d = try? JSONSerialization.data(withJSONObject: l) { try? d.write(to: file, options: .atomic) }
        if alteSprache != sprache {
            // Neue Sprache: alle Lumen-Seiten neu laden (wie am Mac)
            I18n.neu()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { for p in PageModel.all.allObjects { p.webView.reload() } }
        }
        Navigation.shared.thema = l["thema"] as? String ?? "creme"
        let o = out(l)
        for p in PageModel.all.allObjects { p.emit("look-changed", o) }
        return o
    }

    private static func out(_ l: [String: Any]) -> [String: Any] {
        var o = l
        o["bilder"] = bilder
        o["modus"] = AppStore.shared.settings.modus
        o["anzeigeName"] = l["name"] ?? NSNull()
        return o
    }
}
