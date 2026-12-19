import Foundation
import JavaScriptCore

/// Schutzregeln für Dienste wie Instagram oder TikTok: gleicher Code wie am Mac (mac-app/lib/dienste.js).
@MainActor
enum Dienste {
    private static let ctx: JSContext? = {
        guard let c = JSContext() else { return nil }
        // JavaScriptCore hat kein «URL» (gibt es nur in Webseiten): kleine Nachbildung für https-Adressen
        c.evaluateScript(urlPolyfill)
        c.evaluateScript("var module = { exports: {} }; var exports = module.exports;")
        c.evaluateScript(Web.text("dienste.js"))
        c.evaluateScript("var D = module.exports;")
        return c
    }()
    private static let urlPolyfill = #"""
if (typeof URL === 'undefined') {
  var URL = function (u, base) {
    var m = /^([a-z][a-z0-9+.-]*:)\/\/(?:[^@\/?#]*@)?([^:\/?#]*)(?::(\d+))?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(String(u));
    if (!m) throw new TypeError('Invalid URL');
    this.protocol = m[1].toLowerCase(); this.hostname = m[2].toLowerCase(); this.port = m[3] || '';
    this.pathname = m[4] || '/'; this.search = m[5] || ''; this.hash = m[6] || '';
    this.host = this.hostname + (this.port ? ':' + this.port : ''); this.origin = this.protocol + '//' + this.host;
    this.href = this.origin + this.pathname + this.search + this.hash;
  };
  URL.prototype.toString = function () { return this.href; };
}
"""#
    private static func settingsJS() -> [String: Any] { ["dienstRegeln": AppStore.shared.settings.dienstRegeln] }
    private static func call(_ fn: String, _ args: [Any]) -> JSValue? {
        ctx?.objectForKeyedSubscript("D")?.objectForKeyedSubscript(fn)?.call(withArguments: args)
    }
    /// offen, schutz, freigabe oder zu
    static func stufe(_ url: String) -> String { call("stufe", [url, settingsJS()])?.toString() ?? "offen" }
    static func teilZu(_ url: String) -> Bool { call("teilZu", [url, settingsJS()])?.toBool() ?? false }
    static func startZiel(_ url: String) -> String? { call("startZiel", [url, settingsJS()]).flatMap { $0.isString ? $0.toString() : nil } }
    static func name(_ url: String) -> String { call("name", [url])?.toString() ?? "" }
    static func regelText(_ url: String) -> String { call("regelText", [url, settingsJS()])?.toString() ?? "" }
    static func basis(_ host: String) -> String { call("basis", [host])?.toString() ?? host }
    static func schluessel(_ url: String) -> String? { call("schluessel", [url]).flatMap { $0.isString ? $0.toString() : nil } }
    /// Seitenstil des Dienstes (blendet z. B. Reels aus), falls Schutz gilt
    static func css(_ url: String) -> String? {
        guard stufe(url) == "schutz", let c = ctx else { return nil }
        let r = c.evaluateScript("(u => { try { const d = D.finde(new URL(u).hostname); return d && d.css || ''; } catch (e) { return ''; } })")?.call(withArguments: [url])?.toString() ?? ""
        return r.isEmpty ? nil : r
    }
    /// Zusatz-Skript des Dienstes (z. B. Spotify), falls Schutz gilt
    static func js(_ url: String) -> String? {
        guard stufe(url) == "schutz", let c = ctx else { return nil }
        let r = c.evaluateScript("(u => { try { const d = D.finde(new URL(u).hostname); return d && d.js || ''; } catch (e) { return ''; } })")?.call(withArguments: [url])?.toString() ?? ""
        return r.isEmpty ? nil : r
    }
    static func beliebt() -> [[String: Any]] {
        guard let c = ctx, let a = c.evaluateScript("JSON.stringify(D.BELIEBT.map(x => ({ k: x.k, url: x.url, name: x.name, gruppe: x.gruppe || '' })))")?.toString(),
              let d = a.data(using: .utf8), let l = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return [] }
        return l
    }
    /// Liste für die Einstellungen der Vertrauensperson
    /// Wurde eine Schutzregel gelockert? (für den Wochenbericht, wie Mac)
    static func lockerer(_ a: [String: String], _ b: [String: String]) -> Bool {
        call("lockerer", [["dienstRegeln": a], ["dienstRegeln": b]])?.toBool() ?? false
    }
    static func liste() -> [[String: Any]] {
        guard let a = ctx?.evaluateScript("JSON.stringify(D.liste())")?.toString(), let d = a.data(using: .utf8),
              let l = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return [] }
        return l
    }
    /// Freigaben auf Zeit (30 Min.) für Dienste mit Stufe «freigabe»
    static var frei: [String: Date] = [:]
    static func istFrei(_ url: String) -> Bool { schluessel(url).map { (frei[$0] ?? .distantPast) > Date() } ?? false }
}

/// Messenger wie am Mac (1.44). Am iPhone gibt es die eigenen Apps; im Lumen-Browser läuft nur Telegram gut.
@MainActor
enum Messenger {
    static let alle = ["whatsapp", "telegram", "threema", "zoom"]
    static let urls = ["telegram": "https://web.telegram.org/k/"]
    static var an: [String] { AppStore.shared.settings.messenger.filter { urls[$0] != nil } }
}

/// Eigene Web-Apps (Mac 1.73/1.74): Liste in webapps.json, geöffnet im Lumen-Browser mit Filter und Schutzregeln.
@MainActor
enum WebApps {
    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("webapps.json")
    }()
    private static let toene = ["gold", "sonne", "rot", "salbei", "blau", "lila", "terra", "navy"]
    private static var cache: [[String: Any]]?

    static func laden() -> [[String: Any]] {
        if cache == nil, let d = try? Data(contentsOf: file), let l = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] { cache = l }
        return (cache ?? []).filter { w in
            (w["id"] as? String)?.range(of: "^w_[a-z0-9_]{1,60}$", options: .regularExpression) != nil
                && (w["url"] as? String)?.hasPrefix("https://") == true && w["host"] is String
        }
    }
    private static func speichern(_ l: [[String: Any]]) {
        cache = l
        if let d = try? JSONSerialization.data(withJSONObject: l) { try? d.write(to: file, options: .atomic) }
        geaendert()
    }
    static func ist(_ k: String) -> Bool { k.hasPrefix("w_") && laden().contains { $0["id"] as? String == k } }
    static func url(_ k: String) -> String? { laden().first { $0["id"] as? String == k }?["url"] as? String }
    private static func name(_ x: Any?) -> String {
        String((x as? String ?? "").replacingOccurrences(of: "[<>&\"'`\\\\]", with: "", options: .regularExpression)
            .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces).prefix(24))
    }
    static func liste() -> [[String: Any]] {
        laden().map { ["id": $0["id"] ?? "", "name": name($0["name"]), "host": $0["host"] ?? "", "stufe": Dienste.stufe($0["url"] as? String ?? "")] }
    }
    static func beliebt() -> [[String: Any]] {
        let da = Set(laden().compactMap { $0["id"] as? String })
        return Dienste.beliebt().map { x -> [String: Any] in
            var y = x; y["da"] = da.contains("w_\(x["k"] ?? "")"); y["stufe"] = Dienste.stufe(x["url"] as? String ?? ""); return y
        }.filter { $0["stufe"] as? String != "zu" }
    }
    /// Skript für die Lumen-Seiten (lumen://app/webapps.js), wie am Mac
    static func skript() -> String {
        let l = laden().map { w -> [String: Any] in
            let icon = (w["icon"] as? String) ?? ""
            return ["id": w["id"] ?? "", "name": name(w["name"]), "host": w["host"] ?? "", "ton": toene.contains(w["ton"] as? String ?? "") ? w["ton"]! : "navy",
                    "icon": icon.hasPrefix("data:image/") ? icon : "", "voll": w["voll"] as? Bool ?? false,
                    "gruppe": w["gruppe"] as? String == "Microsoft 365" ? "Microsoft 365" : ""]
        }
        let j = (try? JSONSerialization.data(withJSONObject: l)).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        return "window.lumenWebApps && window.lumenWebApps(" + j.replacingOccurrences(of: "<", with: "\\u003c") + ");"
    }
    private static func adresse(_ roh: Any?) -> String? {
        var u = (roh as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !u.isEmpty, u.count <= 500 else { return nil }
        if u.range(of: "^[a-z]+://", options: [.regularExpression, .caseInsensitive]) == nil { u = "https://" + u }
        u = u.replacingOccurrences(of: "^http:", with: "https:", options: [.regularExpression, .caseInsensitive])
        guard var c = URLComponents(string: u), c.scheme == "https", let h = c.host, h.range(of: "\\.[a-z]{2,}$", options: [.regularExpression, .caseInsensitive]) != nil,
              c.user == nil, c.password == nil, c.port == nil else { return nil }
        c.fragment = nil
        return c.url?.absoluteString
    }
    private static func pruefenURL(_ url: String) -> [String: Any] {
        if AppStore.shared.settings.enabled, let u = URL(string: url), DomainFilter.shared.check(u, AppStore.shared.settings) == .block {
            return ["ok": false, "fehler": "Diese Seite ist in Lumen gesperrt und lässt sich nicht hinzufügen."]
        }
        let st = Dienste.stufe(url)
        if st == "zu" { return ["ok": false, "fehler": Dienste.regelText(url)] }
        return ["ok": true, "name": Dienste.name(url), "stufe": st, "text": Dienste.regelText(url)]
    }
    static func pruefen(_ arg: Any?) async -> Any? {
        guard let u = adresse(arg) else { return ["ok": false, "leer": true] }
        var r = pruefenURL(u); r["url"] = u; return r
    }
    /// Das echte Symbol der Seite holen (Apple-Touch-Symbol oder Favicon)
    private static func symbol(_ url: String) async -> (String, Bool)? {
        guard let base = URL(string: url), let origin = URL(string: "/", relativeTo: base)?.absoluteURL else { return nil }
        var kand: [(URL, Bool)] = []
        if let (d, _) = try? await URLSession.shared.data(from: base), let html = String(data: d.prefix(400_000), encoding: .utf8) {
            let re = try? NSRegularExpression(pattern: "<link\\b[^>]*>", options: .caseInsensitive)
            var gef: [(URL, Int, Bool)] = []
            for m in re?.matches(in: html, range: NSRange(html.startIndex..., in: html)) ?? [] {
                let tag = String(html[Range(m.range, in: html)!])
                func attr(_ n: String) -> String? {
                    guard let r = tag.range(of: "\\b\(n)=[\"']?([^\"'>\\s]+)", options: [.regularExpression, .caseInsensitive]) else { return nil }
                    return String(tag[r]).replacingOccurrences(of: "^\(n)=[\"']?", with: "", options: [.regularExpression, .caseInsensitive])
                }
                guard let rel = attr("rel"), rel.lowercased().contains("icon"), !rel.lowercased().contains("mask"),
                      let href = attr("href"), let abs = URL(string: href.replacingOccurrences(of: "&amp;", with: "&"), relativeTo: base)?.absoluteURL,
                      abs.scheme == "https" else { continue }
                let sz = Int(attr("sizes")?.prefix { $0.isNumber } ?? "") ?? 16, apple = rel.lowercased().contains("apple-touch")
                gef.append((abs, (apple ? 1000 : 0) + sz, apple || sz >= 96))
            }
            kand = gef.sorted { $0.1 > $1.1 }.prefix(6).map { ($0.0, $0.2) }
        }
        kand += [(origin.appendingPathComponent("apple-touch-icon.png"), true), (origin.appendingPathComponent("favicon.ico"), false)]
        for (u, voll) in kand {
            guard let (d, r) = try? await URLSession.shared.data(from: u), (r as? HTTPURLResponse)?.statusCode == 200, !d.isEmpty, d.count <= 300_000 else { continue }
            let typ = (r.mimeType ?? "").lowercased()
            guard ["image/png", "image/x-icon", "image/vnd.microsoft.icon", "image/svg+xml", "image/jpeg", "image/webp", "image/gif"].contains(typ) else { continue }
            return ("data:\(typ);base64," + d.base64EncodedString(), voll)
        }
        return nil
    }
    static func neu(_ arg: Any?, still: Bool = false) async -> Any? {
        let a = arg as? [String: Any] ?? [:]
        var bel = (a["k"] as? String).flatMap { k in Dienste.beliebt().first { $0["k"] as? String == k } }
        guard let url = (bel?["url"] as? String) ?? adresse(a["url"]) else { return ["ok": false, "fehler": "Bitte eine Adresse wie notion.so eingeben."] }
        let pr = pruefenURL(url)
        guard pr["ok"] as? Bool == true else { return pr }
        if Messenger.urls.values.contains(where: { url.hasPrefix($0) }) { return ["ok": false, "fehler": "Das gibt es in Lumen schon, unter Messenger."] }
        let host = URL(string: url)?.host?.lowercased() ?? "", b = Dienste.basis(host)
        var l = laden()
        if bel == nil, (URL(string: url)?.path.count ?? 0) <= 1 {
            let g = Dienste.beliebt().filter { Dienste.basis(URL(string: $0["url"] as? String ?? "")?.host ?? "") == b }
            if g.count == 1 { bel = g[0] }
        }
        if l.count >= 30 { return ["ok": false, "fehler": "Du hast schon 30 Web-Apps. Entferne zuerst eine."] }
        let id = bel != nil ? "w_\(bel!["k"]!)" : "w_" + String(b.replacingOccurrences(of: "[^a-z0-9]", with: "_", options: .regularExpression).prefix(50))
        if l.contains(where: { $0["id"] as? String == id || (bel == nil && $0["url"] as? String == url) }) { return ["ok": false, "fehler": "Diese Web-App ist schon da."] }
        let wurl = (bel?["url"] as? String) ?? url
        let sym = await symbol(wurl)
        let nm = !name(a["name"]).isEmpty && bel == nil ? name(a["name"]) : ((bel?["name"] as? String) ?? (pr["name"] as? String ?? ""))
        l.append(["id": id, "url": wurl, "host": URL(string: wurl)?.host ?? host, "name": nm, "ton": toene.contains(a["ton"] as? String ?? "") ? a["ton"]! : "navy",
                  "icon": sym?.0 ?? "", "voll": sym?.1 ?? false, "gruppe": bel?["gruppe"] ?? "", "at": Date().timeIntervalSince1970 * 1000])
        if still { cache = l; if let d = try? JSONSerialization.data(withJSONObject: l) { try? d.write(to: file, options: .atomic) } } else { speichern(l) }
        return ["ok": true, "id": id, "icon": sym != nil]
    }
    static func paket(_ gruppe: String) async -> Any? {
        var ok = false
        for x in Dienste.beliebt() where x["gruppe"] as? String == gruppe {
            if let r = await neu(["k": x["k"] ?? ""], still: true) as? [String: Any], r["ok"] as? Bool == true { ok = true }
        }
        geaendert()
        return ["ok": ok]
    }
    static func weg(_ id: String) -> Bool {
        guard ist(id) else { return false }
        speichern(laden().filter { $0["id"] as? String != id })
        return true
    }
    private static func geaendert() {
        for p in PageModel.all.allObjects where ["start.html", "mehr.html", "werkzeuge.html"].contains(p.webView.url?.lastPathComponent ?? "") { p.webView.reload() }
    }
}

/// Lumen Begleiter (Mac 1.52): Ermutigungen der Vertrauensperson kommen per Link (#e=…) an.
@MainActor
enum Begleiter {
    static let base = "https://lumenapp-ch.github.io/Lumen/"
    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("ermutigungen.json")
    }()
    private static func liste() -> [[String: Any]] {
        guard let d = try? Data(contentsOf: file), let l = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return [] }
        return l
    }
    private static func speichern(_ l: [[String: Any]]) {
        if let d = try? JSONSerialization.data(withJSONObject: Array(l.suffix(50))) { try? d.write(to: file, options: .atomic) }
    }
    static func ermutigung() -> Any {
        guard let x = liste().last, x["weg"] as? Bool != true, let at = (x["at"] as? NSNumber)?.doubleValue,
              Date().timeIntervalSince1970 * 1000 - at < 14 * 86_400_000 else { return NSNull() }
        return ["t": x["t"] ?? "", "v": x["v"] ?? "", "at": at]
    }
    static func ermutigungWeg() {
        var l = liste(); guard !l.isEmpty else { return }
        l[l.count - 1]["weg"] = true; speichern(l)
    }
    /// Ermutigung aus einem geöffneten Link lesen (nur Text, kurz). true = erkannt.
    @discardableResult
    static func aufnehmen(_ url: String) -> Bool {
        guard url.hasPrefix(base), let r = url.range(of: "#e=([A-Za-z0-9_-]{4,3000})", options: .regularExpression) else { return false }
        var s = String(url[r].dropFirst(3)).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while s.count % 4 != 0 { s += "=" }
        guard let d = Data(base64Encoded: s), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let t = (o["t"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return false }
        let er: [String: Any] = ["t": String(t.prefix(600)), "v": String((o["v"] as? String ?? "").prefix(40)), "d": (o["d"] as? NSNumber) ?? Date().timeIntervalSince1970 * 1000]
        var l = liste()
        if l.contains(where: { $0["t"] as? String == er["t"] as? String && "\($0["d"] ?? "")" == "\(er["d"] ?? "")" }) { return true }
        var e = er; e["at"] = Date().timeIntervalSince1970 * 1000
        l.append(e); speichern(l)
        Navigation.shared.startPage.run("typeof refresh === 'function' && refresh()")
        return true
    }
}
