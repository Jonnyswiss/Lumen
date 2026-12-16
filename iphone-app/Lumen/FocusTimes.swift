import Foundation
import UserNotifications

/// Feste Fokuszeiten (wie Mac 1.18): in der Zeit nur gewählte Seiten (oder keine Ablenkungen).
/// Eigene Datei fokuszeiten.json, damit das Tagebuch sie nicht überschreibt.
@MainActor
enum FocusTimes {
    static let searchHosts = ["google.com", "google.ch", "google.de", "duckduckgo.com", "bing.com", "gstatic.com", "wikipedia.org",
                              "wikimedia.org", "deepl.com", "leo.org", "duden.de"]
    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("fokuszeiten.json")
    }()
    private static var cache: [[String: Any]]?
    /// id -> Tag, an dem die Fokuszeit vorzeitig beendet wurde
    private static var ended: [String: String] = [:]

    static var zeiten: [[String: Any]] {
        if let cache { return cache }
        var z: [[String: Any]] = []
        if let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            z = o["zeiten"] as? [[String: Any]] ?? []
        }
        cache = z
        return z
    }

    private static func mins(_ v: String) -> Int {
        let p = v.split(separator: ":").compactMap { Int($0) }
        return p.count == 2 ? p[0] * 60 + p[1] : 0
    }
    private static func hm(_ v: Any?) -> String? {
        guard let s = v as? String, s.range(of: "^\\d\\d:\\d\\d$", options: .regularExpression) != nil else { return nil }
        return s
    }
    private static func tage(_ z: [String: Any]) -> [Int] { (z["tage"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue } }

    private static func clean(_ raw: Any) -> [String: Any]? {
        guard let z = raw as? [String: Any], let von = hm(z["von"]), let bis = hm(z["bis"]), von != bis else { return nil }
        let t = Array(Set(tage(z).filter { (0...6).contains($0) })).sorted()
        guard !t.isEmpty else { return nil }
        let erlaubt = Array(Set((z["erlaubt"] as? [Any] ?? []).compactMap { $0 as? String }.map(AppStore.normalizeDomain).filter { !$0.isEmpty })).sorted()
        return ["id": String((z["id"] as? String ?? UUID().uuidString.lowercased()).prefix(12)),
                "titel": String((z["titel"] as? String ?? "Fokus").prefix(40)), "tage": t, "von": von, "bis": bis,
                "art": z["art"] as? String == "ablenkung" ? "ablenkung" : "nur", "suche": z["suche"] as? Bool ?? true,
                "an": z["an"] as? Bool ?? true, "erlaubt": Array(erlaubt.prefix(60))]
    }

    /// Gerade laufende Fokuszeit
    static func active(_ now: Date = Date()) -> [String: Any]? {
        guard AppStore.shared.settings.enabled else { return nil }
        let cal = Calendar(identifier: .gregorian)
        let m = cal.component(.hour, from: now) * 60 + cal.component(.minute, from: now)
        let wd = cal.component(.weekday, from: now) - 1, yd = (wd + 6) % 7, today = Diary.todayKey(now)
        for z in zeiten {
            guard z["an"] as? Bool != false, ended[z["id"] as? String ?? ""] != today,
                  let von = hm(z["von"]), let bis = hm(z["bis"]) else { continue }
            let a = mins(von), b = mins(bis), t = tage(z)
            let inside = a < b ? t.contains(wd) && m >= a && m < b : (t.contains(wd) && m >= a) || (t.contains(yd) && m < b)
            if inside { return z }
        }
        return nil
    }

    /// Aktive oder nächste Fokuszeit heute (für die Startseite)
    static func today() -> Any {
        let now = Date(), cal = Calendar(identifier: .gregorian)
        let m = cal.component(.hour, from: now) * 60 + cal.component(.minute, from: now), wd = cal.component(.weekday, from: now) - 1
        if let a = active(now) { return ["titel": a["titel"] ?? "", "von": a["von"] ?? "", "bis": a["bis"] ?? "", "aktiv": true] }
        let next = zeiten.filter { $0["an"] as? Bool != false && tage($0).contains(wd) && mins(hm($0["von"]) ?? "00:00") > m }
            .min { mins($0["von"] as? String ?? "") < mins($1["von"] as? String ?? "") }
        guard let n = next else { return NSNull() }
        return ["titel": n["titel"] ?? "", "von": n["von"] ?? "", "bis": n["bis"] ?? "", "aktiv": false]
    }

    static func allowed(_ z: [String: Any], _ url: URL) -> Bool {
        let host = DomainFilter.cleanHost(url)
        if host.isEmpty { return true }
        if DomainFilter.hostMatches(host, Guard.churchSites) || DomainFilter.hostMatches(host, z["erlaubt"] as? [String] ?? []) { return true }
        if z["art"] as? String == "ablenkung" {
            return !DomainFilter.hostMatches(host, Guard.distractSites + AppStore.shared.settings.focusSites)
        }
        return z["suche"] as? Bool != false && DomainFilter.hostMatches(host, searchHosts)
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) -> Any? {
        switch cmd {
        case "list":
            return ["zeiten": zeiten, "aktiv": active().map { $0 as Any } ?? NSNull()] as [String: Any]
        case "save" where page == "fokuszeiten.html":
            let z = Array((arg as? [Any] ?? []).compactMap(clean).prefix(30))
            cache = z
            if let d = try? JSONSerialization.data(withJSONObject: ["zeiten": z]) {
                try? d.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            }
            scheduleNotifications()
            return ["ok": true, "zeiten": z] as [String: Any]
        case "open":
            Navigation.shared.showFokus = true
            return true
        default:
            return nil
        }
    }

    /// Vorzeitig beenden (von der Sperrseite): wird im Tagebuch vermerkt
    static func end() -> [String: Any] {
        let url = BrowserModel.shared.lastBlockedURL?.absoluteString ?? ""
        guard let z = active() else { return ["url": url] }
        ended[z["id"] as? String ?? ""] = Diary.todayKey()
        Diary.shared.log { d in
            var list = d["fokus"] as? [[String: Any]] ?? []
            list.append(["zeit": Diary.timeNow(), "art": "fokuszeit-beendet", "ziel": z["titel"] ?? "", "hilft": false, "naechster": ""])
            d["fokus"] = list
        }
        return ["url": url]
    }

    /// Hinweis zu Beginn jeder Fokuszeit (wöchentlich wiederkehrend)
    static func scheduleNotifications() {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { reqs in
            let old = reqs.map(\.identifier).filter { $0.hasPrefix("lumen.fokuszeit.") }
            center.removePendingNotificationRequests(withIdentifiers: old)
        }
        for z in zeiten where z["an"] as? Bool != false {
            guard let von = hm(z["von"]), let bis = hm(z["bis"]) else { continue }
            let titel = z["titel"] as? String ?? "Fokus"
            let content = UNMutableNotificationContent()
            content.title = "Fokuszeit: " + titel
            content.body = "Bis \(bis) Uhr ist Lumen auf \(titel) ausgerichtet. "
                + (z["art"] as? String == "ablenkung" ? "Ablenkungen sind gesperrt." : "Nur deine gewählten Seiten sind offen.")
            for t in tage(z) {
                var dc = DateComponents()
                dc.weekday = t + 1
                dc.hour = mins(von) / 60
                dc.minute = mins(von) % 60
                center.add(UNNotificationRequest(identifier: "lumen.fokuszeit.\(z["id"] ?? "")-\(t)", content: content,
                                                 trigger: UNCalendarNotificationTrigger(dateMatching: dc, repeats: true)))
            }
        }
    }
}
