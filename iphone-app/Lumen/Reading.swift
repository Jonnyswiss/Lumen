import Foundation
import JavaScriptCore
import UIKit
import WebKit

/// Textfilter der Mac-App (lib/textfilter.js) – gleiche Regeln für Dokumente, Nachschlagen und Übersetzer.
@MainActor
enum TextFilter {
    private static let ctx: JSContext? = {
        guard let c = JSContext() else { return nil }
        c.evaluateScript("var module = { exports: {} }; var exports = module.exports;")
        c.evaluateScript(Web.text("textfilter.js"))
        return c
    }()
    static func bad(_ text: String) -> Bool {
        guard let c = ctx, let f = c.objectForKeyedSubscript("module")?.objectForKeyedSubscript("exports")?.objectForKeyedSubscript("bad") else { return false }
        return f.call(withArguments: [String(text.prefix(100_000)), true])?.toBool() ?? false
    }
}

/// Dokumente lesen und markieren, Nachschlagen, Übersetzer (wie Mac 1.28)
@MainActor
enum Reading {
    /// Dateien, die die Dokumente-Seite gerade laden darf (lumen://app/__dok/<token>)
    static var served: [String: URL] = [:]
    /// Text, den Nachschlagen/Übersetzer beim Öffnen gleich übernehmen (Auswahl im Browser)
    static var pageQ: [String: String] = [:]

    static let base = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    static var docsFolder: URL {
        let u = base.appendingPathComponent("Dokumente", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }
    private static let stateFile: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("dokumente.json")
    }()
    static var dk: [String: Any] = {
        guard let d = try? Data(contentsOf: stateFile), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return o
    }()
    static func save() {
        if let d = try? JSONSerialization.data(withJSONObject: dk) { try? d.write(to: stateFile, options: .atomic) }
    }
    private static let extOK: Set<String> = ["pdf", "txt", "md"]

    /// pfad = relativ zum Dokumente-Ordner der App («Dokumente/…» oder «Downloads/…»), damit er Updates übersteht
    static func url(_ pfad: String) -> URL? {
        guard !pfad.contains(".."), pfad.hasPrefix("Dokumente/") || pfad.hasPrefix("Downloads/") else { return nil }
        let u = base.appendingPathComponent(pfad)
        return extOK.contains(u.pathExtension.lowercased()) && FileManager.default.fileExists(atPath: u.path) ? u : nil
    }
    static func size(_ u: URL) -> Int { (try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0 }
    private static func mtime(_ u: URL) -> Double { ((try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date()).timeIntervalSince1970 * 1000 }

    private static func list(_ folder: URL, _ prefix: String) -> [[String: Any]] {
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey])) ?? []
        return files.filter { extOK.contains($0.pathExtension.lowercased()) }
            .map { ["pfad": prefix + $0.lastPathComponent, "name": $0.lastPathComponent, "zeit": mtime($0), "groesse": size($0)] as [String: Any] }
            .sorted { ($0["zeit"] as? Double ?? 0) > ($1["zeit"] as? Double ?? 0) }
            .prefix(40).map { $0 }
    }

    static func dokumente(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page == "dokumente.html" else { return nil }
        var zuletzt = dk["zuletzt"] as? [[String: Any]] ?? []
        var notizen = dk["notizen"] as? [String: Any] ?? [:]
        switch cmd {
        case "liste":
            let q = pageQ["dokumente"]; pageQ["dokumente"] = nil
            let downloads = list(BrowserModel.downloadsFolder, "Downloads/") + list(docsFolder, "Dokumente/")
            return ["zuletzt": zuletzt.filter { url($0["pfad"] as? String ?? "") != nil }, "downloads": downloads,
                    "oeffne": q.map { $0 as Any } ?? NSNull()] as [String: Any]
        case "waehlen":
            guard let src = await FilePicker.openDocument() else { return NSNull() }
            var dest = docsFolder.appendingPathComponent(src.lastPathComponent)
            var i = 2
            while FileManager.default.fileExists(atPath: dest.path) {
                if size(dest) == size(src) { break }
                dest = docsFolder.appendingPathComponent("\(src.deletingPathExtension().lastPathComponent) \(i).\(src.pathExtension)"); i += 1
            }
            if !FileManager.default.fileExists(atPath: dest.path) { try? FileManager.default.copyItem(at: src, to: dest) }
            return "Dokumente/" + dest.lastPathComponent
        case "lesen":
            guard let pfad = arg as? String, let u = url(pfad) else { return ["fehler": "Die Datei konnte nicht gelesen werden."] }
            let n = size(u)
            if n > 100 * 1024 * 1024 { return ["fehler": "Die Datei ist zu gross."] }
            let key = u.lastPathComponent + "|\(n)"
            let seite = zuletzt.first { $0["pfad"] as? String == pfad }?["seite"] ?? 1
            zuletzt = [["pfad": pfad, "name": u.lastPathComponent, "zeit": Date().timeIntervalSince1970 * 1000, "seite": seite]] + zuletzt.filter { $0["pfad"] as? String != pfad }
            dk["zuletzt"] = Array(zuletzt.prefix(30)); save()
            let entwuerfe = dk["entwurf"] as? [String: Any] ?? [:]
            var r: [String: Any] = ["name": u.lastPathComponent, "key": key, "notizen": notizen[key] ?? [Any](), "seite": seite, "entwurf": entwuerfe[key] ?? NSNull()]
            if u.pathExtension.lowercased() == "pdf" {
                let token = UUID().uuidString
                served = [token: u]
                r["art"] = "pdf"; r["datenUrl"] = "lumen://app/__dok/" + token
            } else {
                guard let t = try? String(contentsOf: u, encoding: .utf8) else { return ["fehler": "Die Datei konnte nicht gelesen werden."] }
                r["art"] = "text"; r["daten"] = t
            }
            return r
        case "notizen":
            guard let a = arg as? [String: Any], let key = a["key"] as? String, let l = a["liste"] as? [[String: Any]] else { return false }
            notizen[key] = l.prefix(2000).map { n -> [String: Any] in
                let farbe = ["gelb", "gruen", "blau", "rosa"].contains(n["farbe"] as? String ?? "") ? n["farbe"] as! String : "gelb"
                return ["id": "\(n["id"] ?? "")", "seite": max(1, (n["seite"] as? NSNumber)?.intValue ?? 1),
                        "rects": (n["rects"] as? [[NSNumber]] ?? []).prefix(60).map { $0.map(\.doubleValue) },
                        "text": String((n["text"] as? String ?? "").prefix(2000)), "notiz": String((n["notiz"] as? String ?? "").prefix(4000)),
                        "farbe": farbe, "zeit": n["zeit"] ?? Date().timeIntervalSince1970 * 1000]
            }
            dk["notizen"] = notizen; save()
            return true
        case "seite":
            guard let a = arg as? [String: Any], let pfad = a["pfad"] as? String, let i = zuletzt.firstIndex(where: { $0["pfad"] as? String == pfad }) else { return true }
            zuletzt[i]["seite"] = max(1, (a["seite"] as? NSNumber)?.intValue ?? 1)
            dk["zuletzt"] = zuletzt; save()
            return true
        case "pruefen":
            return TextFilter.bad(String((arg as? String ?? "").prefix(20000)))
        case "speichern", "ordnerSpeichern", "holen", "bildPruefen", "entwurf", "unterschriften", "bildLaden":
            return await PDFWerk.handle(cmd, arg)
        case "finder":
            // Am iPhone: Teilen-Fenster statt Finder
            guard let u = url(arg as? String ?? "") else { return false }
            present(UIActivityViewController(activityItems: [u], applicationActivities: nil))
            return true
        default:
            return nil
        }
    }

    static func nachschlagen(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page == "nachschlagen.html" else { return nil }
        switch cmd {
        case "start":
            let q = pageQ["nachschlagen"] ?? ""; pageQ["nachschlagen"] = nil
            return ["q": q]
        case "lexikon":
            // Apple-Wörterbuch des iPhones (ohne Internet)
            guard let w = (arg as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !w.isEmpty else { return false }
            present(UIReferenceLibraryViewController(term: String(w.prefix(80))))
            return true
        case "suche":
            guard let w0 = (arg as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !w0.isEmpty else { return nil }
            let w = String(w0.prefix(80))
            if TextFilter.bad(w) { return ["gesperrt": true] }
            var eintraege: [[String: Any]] = [], mehrdeutig = false
            let enc = { (s: String) in s.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? s }
            for lang in ["de", "en"] where eintraege.isEmpty {
                guard let r = try? await Weather.fetchJSON("https://\(lang).wikipedia.org/api/rest_v1/page/summary/\(enc(w.replacingOccurrences(of: " ", with: "_")))?redirect=true") as? [String: Any] else { continue }
                if r["type"] as? String == "disambiguation" { mehrdeutig = true; continue }
                guard let ex = r["extract"] as? String, !ex.isEmpty, !TextFilter.bad(ex) else { continue }
                let url = ((r["content_urls"] as? [String: Any])?["desktop"] as? [String: Any])?["page"] ?? NSNull()
                eintraege.append(["quelle": "Wikipedia (\(lang))", "titel": r["title"] ?? w, "text": ex, "beschreibung": r["description"] ?? "", "url": url])
            }
            if let r = try? await Weather.fetchJSON("https://de.wiktionary.org/w/api.php?action=query&format=json&prop=extracts&explaintext=1&exsectionformat=plain&redirects=1&titles=\(enc(w))") as? [String: Any],
               let pages = (r["query"] as? [String: Any])?["pages"] as? [String: Any], let pg = pages.values.first as? [String: Any],
               let ex = pg["extract"] as? String, let title = pg["title"] as? String {
                let re = try? NSRegularExpression(pattern: "Bedeutungen:\\s*\\n([\\s\\S]*?)\\n\\s*(Abkürzungen|Herkunft|Synonyme|Sinnverwandte|Gegenwörter|Beispiele):")
                if let m = re?.firstMatch(in: ex, range: NSRange(ex.startIndex..., in: ex)), let rg = Range(m.range(at: 1), in: ex) {
                    let bed = ex[rg].split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.prefix(6).joined(separator: "\n")
                    if !bed.isEmpty && !TextFilter.bad(bed) {
                        eintraege.insert(["quelle": "Wiktionary", "titel": title, "text": bed, "url": "https://de.wiktionary.org/wiki/" + enc(title)], at: 0)
                    }
                }
            }
            var res: [String: Any] = ["wort": w, "eintraege": eintraege]
            if mehrdeutig { res["mehrdeutig"] = true }
            return res
        default:
            return nil
        }
    }

    static let sprachen = ["de": "Deutsch", "en": "Englisch", "fr": "Französisch", "it": "Italienisch", "es": "Spanisch", "pt": "Portugiesisch",
                           "nl": "Niederländisch", "pl": "Polnisch", "la": "Latein", "hr": "Kroatisch", "uk": "Ukrainisch"]

    private static func stueck(_ text: String, ziel: String, quelle: String = "auto") async throws -> (text: String, von: String) {
        var c = URLComponents(string: "https://translate.googleapis.com/translate_a/single")!
        c.queryItems = [.init(name: "client", value: "gtx"), .init(name: "dt", value: "t"), .init(name: "sl", value: quelle),
                        .init(name: "tl", value: ziel), .init(name: "q", value: text)]
        var r = URLRequest(url: c.url!)
        r.setValue("Mozilla/5.0", forHTTPHeaderField: "User-Agent")
        let (data, resp) = try await URLSession.shared.data(for: r)
        guard (resp as? HTTPURLResponse)?.statusCode == 200, let j = try JSONSerialization.jsonObject(with: data) as? [Any] else { throw URLError(.badServerResponse) }
        let t = (j.first as? [Any] ?? []).compactMap { ($0 as? [Any])?.first as? String }.joined()
        return (t, j.count > 2 ? (j[2] as? String ?? quelle) : quelle)
    }

    /// Viele kurze Texte (Webseite) in Paketen übersetzen, Zeilen bleiben zugeordnet
    private static func liste(_ texte: [String], ziel: String) async throws -> [Any] {
        var out = [Any](repeating: NSNull(), count: texte.count), i = 0
        while i < texte.count {
            var pack: [Int] = [], len = 0
            while i < texte.count && len + texte[i].count < 3500 && pack.count < 80 { pack.append(i); len += texte[i].count + 1; i += 1 }
            if pack.isEmpty { pack.append(i); i += 1 }
            let r = try await stueck(pack.map { String(texte[$0].replacingOccurrences(of: "\n", with: " ").prefix(3500)) }.joined(separator: "\n"), ziel: ziel)
            let zeilen = r.text.components(separatedBy: "\n")
            for (n, k) in pack.enumerated() where zeilen.count == pack.count { out[k] = zeilen[n] }
        }
        return out
    }

    /// Ganze Seite im Browser übersetzen (Textknoten ersetzen, wie am Mac)
    static func seiteUebersetzen(_ ziel: String) async {
        let wv = BrowserModel.shared.webView
        let sammle = """
        const out = [], nodes = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => { const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE)$/.test(p.tagName) || p.isContentEditable) return 2; return n.nodeValue.trim().length > 1 ? 1 : 2; } });
        let n; while ((n = w.nextNode()) && nodes.length < 2500) { nodes.push(n); out.push(n.nodeValue.trim()); } window.__lumenTx = nodes; return out;
        """
        do {
            guard let texte = try await wv.callAsyncJavaScript(sammle, contentWorld: .defaultClient) as? [String], !texte.isEmpty else { return }
            let tr = try await liste(texte, ziel: ziel)
            _ = try await wv.callAsyncJavaScript("""
            (window.__lumenTx || []).forEach((n, i) => { if (t[i]) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), t[i]); });
            const b = document.createElement('div'); b.textContent = 'Von Lumen übersetzt · Neu laden zeigt das Original'; b.style.cssText = 'position:fixed;bottom:14px;left:14px;right:14px;text-align:center;z-index:2147483647;background:#26304f;color:#fff;font:600 13px -apple-system,sans-serif;padding:10px 12px;border-radius:12px;opacity:.92'; document.body.append(b); setTimeout(() => b.remove(), 6000);
            """, arguments: ["t": tr], contentWorld: .defaultClient)
        } catch {}
    }

    static func uebersetzer(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page == "uebersetzer.html" else { return nil }
        switch cmd {
        case "start":
            let q = pageQ["uebersetzer"] ?? ""; pageQ["uebersetzer"] = nil
            return ["q": q, "sprachen": sprachen] as [String: Any]
        case "text":
            guard let a = arg as? [String: Any], let text = a["text"] as? String, let ziel = a["ziel"] as? String, sprachen[ziel] != nil else { return nil }
            let von = a["von"] as? String ?? ""
            do {
                let r = try await stueck(String(text.prefix(5000)), ziel: ziel, quelle: sprachen[von] != nil ? von : "auto")
                return ["text": TextFilter.bad(r.text) ? "(Der übersetzte Text wurde vom Filter ausgeblendet.)" : r.text, "von": r.von]
            } catch { return ["fehler": "Der Übersetzungsdienst ist gerade nicht erreichbar."] }
        case "seite":
            guard let ziel = arg as? String, sprachen[ziel] != nil else { return nil }
            let b = BrowserModel.shared
            guard b.hasPage, let s = b.url?.scheme, s == "http" || s == "https", b.blocked == nil else {
                return ["fehler": "Öffne zuerst die Webseite, die du übersetzen willst, im Browser."]
            }
            Navigation.shared.closePages()
            Navigation.shared.tab = .browser
            Task { await seiteUebersetzen(ziel) }
            return ["ok": true]
        default:
            return nil
        }
    }

    /// Auswahl im Browser an Nachschlagen oder Übersetzer geben
    static func openWith(_ seite: String, _ text: String) {
        pageQ[seite] = String(text.prefix(4000))
        Navigation.shared.openSeite(seite)
    }

    static func present(_ vc: UIViewController) {
        guard var top = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else { return }
        while let next = top.presentedViewController { top = next }
        if let pop = vc.popoverPresentationController { pop.sourceView = top.view; pop.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1) }
        top.present(vc, animated: true)
    }
}

/// Browser-Ansicht mit eigenen Einträgen im Auswahl-Menü (wie das Kontextmenü am Mac)
final class LumenWebView: WKWebView {
    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        let item = { (title: String, image: String, seite: String) in
            UIAction(title: title, image: UIImage(systemName: image)) { [weak self] _ in
                self?.evaluateJavaScript("String(window.getSelection() || '')") { r, _ in
                    guard let t = (r as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return }
                    Task { @MainActor in Reading.openWith(seite, t) }
                }
            }
        }
        let menu = UIMenu(title: "", options: .displayInline, children: [
            item("In Lumen nachschlagen", "character.book.closed", "nachschlagen"),
            item("In Lumen übersetzen", "character.bubble", "uebersetzer"),
        ])
        builder.insertSibling(menu, afterMenu: .standardEdit)
    }
}
