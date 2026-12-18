import Foundation
import UIKit
import CryptoKit

// Notizen wie Mac 1.79: Ordner, Anheften, Checklisten, geprüfte Bilder; alles lokal in notizen.json.
@MainActor
enum Notes {
    private static let farben = ["#c9973a", "#6f8fb8", "#8aa67a", "#b8796f", "#9a86b8", "#6fa3a0", "#c27a9a", "#8a8a8a"]
    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("notizen.json")
    }()
    private static var nz: [String: Any]?
    private static var bilder = Set<String>()
    private static var saveTask: Task<Void, Never>?

    private static var jetzt: Double { (Date().timeIntervalSince1970 * 1000).rounded() }
    private static func neueId() -> String {
        String(Int(jetzt), radix: 36) + String(UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "").prefix(5))
    }

    private static func laden() -> [String: Any] {
        if let nz { return nz }
        var a: [String: Any] = [:]
        if let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { a = o }
        if !(a["ordner"] is [[String: Any]]) {
            a["ordner"] = [["id": "persoenlich", "name": "Persönlich", "farbe": farben[0]], ["id": "ideen", "name": "Ideen", "farbe": farben[3]]]
        }
        let grenze = jetzt - 30 * 864e5   // Papierkorb leert sich nach 30 Tagen
        a["notizen"] = ((a["notizen"] as? [[String: Any]]) ?? []).filter { n in
            let g = (n["geloescht"] as? NSNumber)?.doubleValue ?? 0
            return g == 0 || g > grenze
        }
        nz = a
        return a
    }
    private static func speichern(sofort: Bool = false) {
        saveTask?.cancel()
        let schreiben = {
            guard let nz, let d = try? JSONSerialization.data(withJSONObject: nz) else { return }
            try? d.write(to: file, options: [.atomic, .completeFileProtection])
        }
        if sofort { schreiben(); return }
        saveTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: 400_000_000)
            if !Task.isCancelled { schreiben() }
        }
    }
    private static var ordner: [[String: Any]] { (laden()["ordner"] as? [[String: Any]]) ?? [] }
    private static var notizen: [[String: Any]] { (laden()["notizen"] as? [[String: Any]]) ?? [] }
    private static func setze(ordner o: [[String: Any]]? = nil, notizen n: [[String: Any]]? = nil) {
        var a = laden()
        if let o { a["ordner"] = o }
        if let n { a["notizen"] = n }
        nz = a
    }

    private static func hash(_ s: String) -> String {
        SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
    }
    private static func re(_ p: String) -> NSRegularExpression { try! NSRegularExpression(pattern: p, options: [.caseInsensitive]) }
    private static func ersetze(_ s: String, _ p: String, _ t: String) -> String {
        re(p).stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: t)
    }

    /// Nur harmlose Formatierung bleibt erhalten (kein Skript, keine fremden Bilder), wie am Mac
    private static func saeubern(_ eingabe: String) -> String {
        var h = String(eingabe.prefix(8_000_000))
        h = ersetze(h, "<(script|style|iframe|object|embed|link|meta|svg|math|form|input|button|textarea|select|video|audio|source)\\b[\\s\\S]*?(</\\1\\s*>|$)", "")
        h = ersetze(h, "</?(?!/?(?:p|div|br|b|strong|i|em|u|s|mark|h2|h3|ul|ol|li|blockquote|a|img|span)\\b)[a-z][^>]*>", "")
        let tagRe = re("<([a-z0-9]+)\\b([^>]*)>")
        var out = ""
        var pos = h.startIndex
        for m in tagRe.matches(in: h, range: NSRange(h.startIndex..., in: h)) {
            guard let r = Range(m.range, in: h), let tr = Range(m.range(at: 1), in: h), let ar = Range(m.range(at: 2), in: h) else { continue }
            out += h[pos..<r.lowerBound]
            pos = r.upperBound
            let tag = h[tr].lowercased(), attrs = String(h[ar])
            func at(_ n: String) -> String? {
                let rx = re("\\s" + n + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)')")
                guard let mm = rx.firstMatch(in: attrs, range: NSRange(attrs.startIndex..., in: attrs)) else { return nil }
                for g in [2, 3] { if let rr = Range(mm.range(at: g), in: attrs) { return String(attrs[rr]) } }
                return nil
            }
            var a = ""
            if tag == "a", let u = at("href")?.trimmingCharacters(in: .whitespaces), u.range(of: "^(https?:|mailto:)", options: [.regularExpression, .caseInsensitive]) != nil {
                a = " href=\"\(u.replacingOccurrences(of: "\"", with: "%22"))\""
            }
            if tag == "img" {
                guard let u = at("src"), u.range(of: "^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$", options: .regularExpression) != nil,
                      bilder.contains(hash(u)) else { continue }
                a = " src=\"\(u)\""
            }
            if tag == "ul", (at("class") ?? "").range(of: "\\bck\\b", options: .regularExpression) != nil { a = " class=\"ck\"" }
            if tag == "li", let c = at("data-c"), c == "1" || c == "0" { a = " data-c=\"\(c)\"" }
            out += "<\(tag)\(a)>"
        }
        out += h[pos...]
        return out
    }

    private static func text(_ html: String) -> String {
        var t = ersetze(html, "<(br|/p|/div|/li|/h2|/h3|/blockquote)[^>]*>", "\n")
        t = ersetze(t, "<[^>]+>", "")
        for (a, b) in [("&nbsp;", " "), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""), ("&#39;", "'"), ("&amp;", "&")] { t = t.replacingOccurrences(of: a, with: b) }
        return ersetze(t, "\n{3,}", "\n\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func liste() -> [String: Any] {
        for n in notizen {
            let h = n["html"] as? String ?? ""
            for m in re("src=\"(data:image[^\"]+)\"").matches(in: h, range: NSRange(h.startIndex..., in: h)) {
                if let r = Range(m.range(at: 1), in: h) { bilder.insert(hash(String(h[r]))) }
            }
        }
        return ["ordner": ordner, "notizen": notizen, "farben": farben]
    }

    private static func exportHtml(_ n: [String: Any]) -> String {
        let titel = (n["titel"] as? String ?? "").isEmpty ? "Notiz" : (n["titel"] as? String ?? "")
        let t = titel.replacingOccurrences(of: "<", with: "&lt;")
        return "<!doctype html><html lang=\"de\"><head><meta charset=\"utf-8\"><title>\(t)</title><style>body{font:15px/1.6 -apple-system,Helvetica,sans-serif;color:#26304f}h1{font:600 30px Georgia,serif;margin:0 0 18px}h2{font:600 22px Georgia,serif}h3{font:600 18px Georgia,serif}blockquote{border-left:3px solid #a8781f;margin:12px 0;padding:4px 14px;background:#fff3d6;font-style:italic}mark{background:#f6dd8f}img{max-width:100%}ul.ck{list-style:none;padding-left:4px}ul.ck li[data-c=\"1\"]::before{content:'☑ '}ul.ck li[data-c=\"0\"]::before{content:'☐ '}</style></head><body><h1>\(t)</h1>\(n["html"] as? String ?? "")</body></html>"
    }

    private static func pdf(_ html: String) -> Data {
        let r = UIPrintPageRenderer()
        r.addPrintFormatter(UIMarkupTextPrintFormatter(markupText: html), startingAtPageAt: 0)
        let seite = CGRect(x: 0, y: 0, width: 595.2, height: 841.8)   // A4
        r.setValue(seite, forKey: "paperRect")
        r.setValue(seite.insetBy(dx: 50, dy: 56), forKey: "printableRect")
        let d = NSMutableData()
        UIGraphicsBeginPDFContextToData(d, seite, nil)
        for i in 0..<r.numberOfPages { UIGraphicsBeginPDFPage(); r.drawPage(at: i, in: UIGraphicsGetPDFContextBounds()) }
        UIGraphicsEndPDFContext()
        return d as Data
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page.hasPrefix("notizen") else { return nil }
        switch cmd {
        case "liste":
            return liste()
        case "speichern":
            guard let a = arg as? [String: Any] else { return nil }
            var l = notizen
            var i = l.firstIndex { $0["id"] as? String == a["id"] as? String }
            if i == nil { l.append(["id": neueId(), "erstellt": jetzt]); i = l.count - 1 }
            var n = l[i!]
            if a.keys.contains("titel") { n["titel"] = String((a["titel"] as? String ?? "").replacingOccurrences(of: "[\\r\\n]+", with: " ", options: .regularExpression).prefix(200)) }
            if a.keys.contains("html") { n["html"] = saeubern(a["html"] as? String ?? "") }
            if a.keys.contains("ordner") { let o = a["ordner"] as? String ?? ""; n["ordner"] = ordner.contains { $0["id"] as? String == o } ? o : "" }
            if a.keys.contains("pin") { n["pin"] = (a["pin"] as? Bool) ?? ((a["pin"] as? NSNumber)?.boolValue ?? false) }
            if a.keys.contains("geloescht") { n["geloescht"] = ((a["geloescht"] as? Bool) ?? ((a["geloescht"] as? NSNumber)?.boolValue ?? false)) ? jetzt : 0 }
            if a.keys.contains("titel") || a.keys.contains("html") { n["geaendert"] = jetzt } else if n["geaendert"] == nil { n["geaendert"] = jetzt }
            l[i!] = n
            setze(notizen: l); speichern()
            return n
        case "endgueltig":
            setze(notizen: notizen.filter { $0["id"] as? String != arg as? String }); speichern(sofort: true)
            return true
        case "papierkorbLeeren":
            setze(notizen: notizen.filter { (($0["geloescht"] as? NSNumber)?.doubleValue ?? 0) == 0 }); speichern(sofort: true)
            return true
        case "ordner":
            guard let a = arg as? [String: Any] else { return nil }
            let name = String((a["name"] as? String ?? "").trimmingCharacters(in: .whitespaces).prefix(40))
            let farbe = a["farbe"] as? String ?? ""
            var o = ordner
            if let i = o.firstIndex(where: { $0["id"] as? String == a["id"] as? String }) {
                if (a["weg"] as? Bool) ?? ((a["weg"] as? NSNumber)?.boolValue ?? false) {
                    let id = o[i]["id"] as? String
                    o.remove(at: i)
                    setze(notizen: notizen.map { var n = $0; if n["ordner"] as? String == id { n["ordner"] = "" }; return n })
                } else {
                    if !name.isEmpty { o[i]["name"] = name }
                    if farben.contains(farbe) { o[i]["farbe"] = farbe }
                }
            } else if !name.isEmpty && o.count < 40 {
                o.append(["id": neueId(), "name": name, "farbe": farben.contains(farbe) ? farbe : farben[o.count % farben.count]])
            }
            setze(ordner: o); speichern()
            return liste()
        case "bild":
            guard let s = arg as? String, s.count <= 6_000_000,
                  s.range(of: "^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$", options: .regularExpression) != nil else {
                return ["ok": false, "error": "Dieses Bild ist zu gross."]
            }
            let st = AppStore.shared.settings
            if st.enabled && st.imageFilter {
                let r = await Classifier.shared.classify(src: "", dataUrl: s)
                guard r["ok"] as? Bool == true else { return ["ok": false, "error": "Das Bild liess sich nicht prüfen."] }
                if let sc = r["scores"] as? [String: Any], Classifier.isBad(sc, strict: st.strict) {
                    return ["ok": false, "error": "Lumen hat dieses Bild nicht eingefügt."]
                }
            }
            bilder.insert(hash(s))
            return ["ok": true]
        case "link":
            guard let u = arg as? String, u.range(of: "^https?://", options: [.regularExpression, .caseInsensitive]) != nil else { return false }
            Navigation.shared.blatt = nil
            Navigation.shared.openInBrowser(u)
            return true
        case "export":
            guard let a = arg as? [String: Any], let n = notizen.first(where: { $0["id"] as? String == a["id"] as? String }) else { return false }
            let istPdf = a["art"] as? String == "pdf"
            var name = (n["titel"] as? String ?? "").replacingOccurrences(of: "[/\\\\:*?\"<>|]+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
            name = String(name.prefix(80)); if name.isEmpty { name = "Notiz" }
            let ziel = FileManager.default.temporaryDirectory.appendingPathComponent(name + (istPdf ? ".pdf" : ".txt"))
            do {
                if istPdf {
                    try pdf(exportHtml(n)).write(to: ziel)
                } else {
                    var h = n["html"] as? String ?? ""
                    h = h.replacingOccurrences(of: "<li data-c=\"1\">", with: "<li>☑ ").replacingOccurrences(of: "<li data-c=\"0\">", with: "<li>☐ ").replacingOccurrences(of: "<li>", with: "<li>• ")
                    let titel = n["titel"] as? String ?? ""
                    try ((titel.isEmpty ? "" : titel + "\n\n") + text(h)).write(to: ziel, atomically: true, encoding: .utf8)
                }
            } catch { return false }
            // Am iPhone: Teilen-Fenster (Dateien, Mail, Drucken) statt Speichern-Dialog
            Reading.present(UIActivityViewController(activityItems: [ziel], applicationActivities: nil))
            return true
        default:
            return nil
        }
    }
}
