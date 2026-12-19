import Foundation
import SwiftUI
import UserNotifications
import WebKit

// Tagebuch und Bibel: die gleichen Seiten wie in der Mac-App, über lumen://app/ geladen.

enum Web {
    static var folder: URL { Bundle.main.resourceURL!.appendingPathComponent("Web", isDirectory: true) }
    static func url(_ name: String) -> URL { folder.appendingPathComponent(name) }
    static func text(_ name: String) -> String { (try? String(contentsOf: url(name), encoding: .utf8)) ?? "" }
}

/// Liefert die eingebauten Seiten unter lumen://app/… aus (wie am Mac).
final class LumenSchemeHandler: NSObject, WKURLSchemeHandler {
    static let types: [String: String] = [
        "html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json",
        "png": "image/png", "svg": "image/svg+xml", "txt": "text/plain", "woff2": "font/woff2", "jpg": "image/jpeg", "jpeg": "image/jpeg", "mjs": "text/javascript"
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "app" else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let rel = url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if rel == "webapps.js" {
            let data = Data(MainActor.assumeIsolated { WebApps.skript() }.utf8)
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                            headerFields: ["Content-Type": "text/javascript; charset=utf-8", "Content-Length": String(data.count), "Cache-Control": "no-store"])!)
            task.didReceive(data)
            task.didFinish()
            return
        }
        if rel == "sprache.js" {
            let data = Data(MainActor.assumeIsolated { I18n.skript() }.utf8)
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                            headerFields: ["Content-Type": "text/javascript; charset=utf-8", "Content-Length": String(data.count), "Cache-Control": "no-store"])!)
            task.didReceive(data)
            task.didFinish()
            return
        }
        if rel.hasPrefix("__dok/"), let doc = MainActor.assumeIsolated({ Reading.served[String(rel.dropFirst(6))] }),
           let data = try? Data(contentsOf: doc) {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                            headerFields: ["Content-Type": "application/octet-stream", "Content-Length": String(data.count)])!)
            task.didReceive(data)
            task.didFinish()
            return
        }
        let file = MainActor.assumeIsolated { I18n.lokaleDatei(Web.folder.appendingPathComponent(rel.isEmpty ? "tagebuch.html" : rel).standardizedFileURL) }
        guard file.path.hasPrefix(Web.folder.standardizedFileURL.path),
              let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let mime = Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
        let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                   headerFields: ["Content-Type": mime.hasPrefix("font/") || (mime.hasPrefix("image/") && !mime.hasSuffix("svg+xml")) ? mime : mime + "; charset=utf-8",
                                                  "Content-Length": String(data.count),
                                                  "Cache-Control": "no-cache"])!
        task.didReceive(resp)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Tagebuch-Daten: gleiches Format und gleiche Regeln wie am Mac (main.js), nur auf diesem iPhone.
@MainActor
final class Diary {
    static let shared = Diary()
    private(set) var data: [String: Any]
    private let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("tagebuch.json")
    }()
    /// Notfall- und Fokus-Einträge schreibt nur Lumen selbst.
    private static let ownKeys = ["notfall", "fokus", "siege", "fallZeit", "sperren", "zeit", "bewegung", "lernzeit"]

    private init() {
        if let d = try? Data(contentsOf: file),
           let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { data = obj }
        else { data = [:] }
        if data["days"] as? [String: Any] == nil { data["days"] = [String: Any]() }
        // Wer Lumen schon vor 1.9 nutzte, behält die bisherigen Vorgaben als eigene Einträge (wie am Mac)
        var c = data["config"] as? [String: Any] ?? [:]
        if c["v19"] as? Bool != true {
            if !days.isEmpty {
                if (c["routine"] as? [String] ?? []).isEmpty {
                    c["routine"] = ["Zähne putzen, Wasser trinken, Bett machen", "Sport: 30 Liegestützen", "Morgengebet",
                                    "Bibelstudium 15 Minuten", "Motivation"]
                }
                if (c["areas"] as? [String])?.count != 3 { c["areas"] = ["Ich", "Erwachsener", "Katholik"] }
            }
            c["v19"] = true
            data["config"] = c
            if !days.isEmpty { save(sync: false) }
        }
    }

    var config: [String: Any] { data["config"] as? [String: Any] ?? [:] }
    var days: [String: Any] {
        get { data["days"] as? [String: Any] ?? [:] }
        set { data["days"] = newValue }
    }
    func day(_ key: String) -> [String: Any] { days[key] as? [String: Any] ?? [:] }
    func setDay(_ key: String, _ value: [String: Any]?) {
        var d = days
        d[key] = value
        days = d
    }

    static func todayKey(_ date: Date = Date()) -> String { Day.key(date) }
    static func sameRein(_ a: Any?, _ b: Any?) -> Bool {
        let x = a as? Bool, y = b as? Bool
        return x == y
    }

    static func noon(_ key: String) -> Date? {
        let p = key.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        return Calendar(identifier: .gregorian).date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12))
    }
    static func timeNow() -> String {
        let f = DateFormatter()
        f.dateFormat = "HH:mm"
        return f.string(from: Date())
    }

    // MARK: Notfall (12 Minuten Sperre, übersteht auch einen Neustart)

    static let sosMinutes = 12.0
    static let defaultAlternatives = ["Laufen oder spazieren gehen", "20 Liegestützen", "Jemanden anrufen", "Kalt duschen",
                                      "Rosenkranz beten", "Aufräumen", "Ein Buch lesen", "Zu den anderen gehen"]

    /// Alles, was die Notfall-Seite über den laufenden Moment wissen muss.
    func sosState() -> [String: Any] {
        let e = sosEntry ?? [:]
        return ["until": sosUntil, "gedanken": e["gedanken"] ?? "", "ausloeser": e["ausloeser"] ?? [String](),
                "gefuehle": e["gefuehle"] ?? [String](), "drang": e["drang"] ?? 0, "alternative": e["alternative"] ?? ""]
    }
    var sosUntil: Double { (data["sosUntil"] as? NSNumber)?.doubleValue ?? 0 }
    var sosActive: Bool { sosUntil > Date().timeIntervalSince1970 * 1000 }

    private var sosRef: (day: String, i: Int)? {
        guard let e = data["sosEntry"] as? [String: Any], let d = e["day"] as? String,
              let i = (e["i"] as? NSNumber)?.intValue else { return nil }
        return (d, i)
    }
    var sosEntry: [String: Any]? {
        guard let r = sosRef, let list = day(r.day)["notfall"] as? [[String: Any]], r.i < list.count else { return nil }
        return list[r.i]
    }
    private func updateSosEntry(_ change: (inout [String: Any]) -> Void) {
        guard let r = sosRef else { return }
        var d = day(r.day)
        var list = d["notfall"] as? [[String: Any]] ?? []
        guard r.i < list.count else { return }
        change(&list[r.i])
        d["notfall"] = list
        setDay(r.day, d)
    }

    func startSos() {
        if !sosActive {
            data["sosUntil"] = (Date().timeIntervalSince1970 + Self.sosMinutes * 60) * 1000
            let k = Self.todayKey()
            var d = day(k)
            var list = d["notfall"] as? [[String: Any]] ?? []
            list.append(["zeit": Self.timeNow(), "gedanken": "", "ausloeser": [String](), "widerstanden": false])
            d["notfall"] = list
            setDay(k, d)
            data["sosEntry"] = ["day": k, "i": list.count - 1] as [String: Any]
            save()
        }
    }

    func sosNote(_ arg: Any?) -> Bool {
        guard sosEntry != nil, let a = arg as? [String: Any] else { return false }
        updateSosEntry { e in
            if let g = a["gedanken"] as? String { e["gedanken"] = String(g.prefix(4000)) }
            if let t = a["ausloeser"] as? [Any] { e["ausloeser"] = t.prefix(12).map { "\($0)" } }
            if let t = a["gefuehle"] as? [Any] { e["gefuehle"] = t.prefix(12).map { "\($0)" } }
            if let t = a["alternative"] as? String { e["alternative"] = String(t.prefix(200)) }
            if let n = a["drang"] as? NSNumber { e["drang"] = max(0, min(10, Int(n.doubleValue.rounded()))) }
            if let n = a["drangNachher"] as? NSNumber { e["drangNachher"] = max(0, min(10, Int(n.doubleValue.rounded()))) }
        }
        save()
        changed()
        return true
    }

    /// „Ich habe widerstanden“ – erst wenn die Zeit um ist.
    func sosWon() -> Bool {
        guard !sosActive else { return false }
        updateSosEntry { $0["widerstanden"] = true }
        log { d in d["siege"] = ((d["siege"] as? NSNumber)?.intValue ?? 0) + 1 }
        changed()
        return true
    }

    func log(_ change: (inout [String: Any]) -> Void) {
        let k = Self.todayKey()
        var d = day(k)
        change(&d)
        d["_t"] = Date().timeIntervalSince1970 * 1000
        setDay(k, d)
        save()
    }

    /// Neue Tagebücher starten leer: die Routine legt jede Person selbst fest (wie Mac 1.9).
    static let defaultRoutine: [String] = []

    static let ziele = ["ave": "Alle drei Ave Maria", "bewegung": "Bewegung", "routine": "Ganze Morgenroutine",
                        "dank": "Dankbarkeit notiert", "tagebuch": "Abend im Tagebuch", "browser": "Browserzeit unter 1 Std."]

    /// Wochenziel vom letzten Sonntag und der Stand dieser Woche (wie Mac 1.24)
    func wochenziel() -> Any {
        let cal = Calendar(identifier: .gregorian), now = Date()
        let wd = cal.component(.weekday, from: now) - 1
        let sun = cal.date(byAdding: .day, value: -(wd == 0 ? 7 : wd), to: now)!
        if wd == 0, let z0 = (day(Self.todayKey(now))["woche"] as? [String: Any])?["ziel"] as? [String: Any],
           let art = z0["art"] as? String, let titel = Self.ziele[art] {
            return ["art": art, "titel": titel, "n": z0["n"] ?? 0, "ist": 0, "neu": true]
        }
        guard let z = (day(Self.todayKey(sun))["woche"] as? [String: Any])?["ziel"] as? [String: Any],
              let art = z["art"] as? String, let titel = Self.ziele[art] else { return NSNull() }
        let routine = config["routine"] as? [String] ?? Self.defaultRoutine
        var ist = 0
        for i in 1...7 {
            let d = cal.date(byAdding: .day, value: i, to: sun)!
            if cal.startOfDay(for: d) > cal.startOfDay(for: now) { break }
            let k = Self.todayKey(d), x = day(k)
            let ave = x["ave"] as? [String: Any] ?? [:], rt = x["routine"] as? [String: Any] ?? [:]
            switch art {
            case "ave": if ["m", "t", "a"].allSatisfy({ ((ave[$0] as? NSNumber)?.intValue ?? 0) >= 3 }) { ist += 1 }
            case "bewegung": ist += (x["bewegung"] as? [Any] ?? []).count
            case "routine": if !routine.isEmpty && routine.allSatisfy({ rt[$0] as? Bool == true }) { ist += 1 }
            case "dank": if (x["dank"] as? [Any] ?? []).contains(where: { ($0 as? String).map { !$0.isEmpty } ?? false }) { ist += 1 }
            case "tagebuch":
                let has = { (key: String) in (x[key] as? String).map { !$0.isEmpty } ?? (x[key] != nil && !(x[key] is NSNull)) }
                if has("gefuehle") || has("minus") || has("plus") || x["rein"] is Bool { ist += 1 }
            case "browser":
                if let s = ((x["zeit"] as? [String: Any])?["surf"] as? NSNumber)?.intValue, s < 3600, k != Self.todayKey(now) { ist += 1 }
            default: break
            }
        }
        return ["art": art, "titel": titel, "n": z["n"] ?? 0, "ist": ist]
    }

    /// Zahlen für die Startseite (startInfo am Mac).
    func startInfo() -> [String: Any] {
        let c = config, x = day(Self.todayKey())
        let routine = c["routine"] as? [String] ?? Self.defaultRoutine
        let done = x["routine"] as? [String: Any] ?? [:]
        let extra = (x["routineExtra"] as? [[String: Any]] ?? []).filter { !($0["t"] as? String ?? "").isEmpty }
        let rDone = routine.filter { done[$0] as? Bool == true }.count + extra.filter { $0["d"] as? Bool == true }.count
        let rTotal = routine.count + extra.count
        let tasks = (x["tasks"] as? [[Any]] ?? []).flatMap { $0 }.compactMap { $0 as? [String: Any] }
            .filter { !($0["t"] as? String ?? "").isEmpty } + Tasks.heute()
        let p = Risk.pattern()
        let goal = (c["goal"] as? NSNumber)?.intValue ?? Int(c["goal"] as? String ?? "") ?? 30
        let abend = ["gefuehle", "minus", "plus"].contains { !((x[$0] as? String) ?? "").isEmpty }
        let progs = Program.alleInfos()
        return ["programme": progs, "programm": progs.first ?? NSNull(), "wochenziel": wochenziel(), "fokus": FocusTimes.today(), "streak": p["streak"] ?? 0, "day": p["day"] ?? 1, "critical": p["critical"] ?? false, "median": p["median"] ?? NSNull(),
                "goal": goal > 0 ? goal : 30, "routine": [rDone, rTotal], "ave": x["ave"] ?? [String: Any](),
                "tasks": [tasks.filter { $0["d"] as? Bool == true }.count, tasks.count],
                "open": Array(tasks.filter { $0["d"] as? Bool != true }.compactMap { $0["t"] as? String }.prefix(5)),
                "leitsatz": x["leitsatz"] as? String ?? "", "rein": x["rein"] ?? NSNull(), "abend": abend]
    }

    /// Offene Aufgaben, Leitsatz, Warum und Vertrauensperson – für Notfall und Fokus-Fragen.
    func focusInfo() -> [String: Any] {
        let today = day(Self.todayKey())
        let tasks = (today["tasks"] as? [[Any]] ?? []).flatMap { $0 }
            .compactMap { $0 as? [String: Any] }
            .filter { ($0["t"] as? String ?? "").isEmpty == false && ($0["d"] as? Bool ?? false) == false }
            .compactMap { $0["t"] as? String }
        let c = config
        let alts = c["alternativen"] as? [String] ?? []
        return ["tasks": Array(tasks.prefix(9)), "leitsatz": today["leitsatz"] as? String ?? "",
                "why": c["why"] as? String ?? "", "contact": c["contact"] as? String ?? "",
                "alternativen": alts.isEmpty ? Self.defaultAlternatives : alts,
                "alternative": sosEntry?["alternative"] as? String ?? "",
                "plaene": c["plaene"] as? [Any] ?? []]
    }

    /// Bewegung statt Bildschirm: kurze Übung als erledigt vermerken (aus Notfall, Fokus-Pause oder Tagebuch)
    func noteMove(_ arg: Any?) -> Bool {
        guard let a = arg as? [String: Any], let t = a["t"] as? String else { return false }
        let anlass = a["anlass"] as? String ?? ""
        log { d in
            var list = d["bewegung"] as? [Any] ?? []
            list.append(["t": String(t.prefix(80)), "zeit": Self.timeNow(),
                         "anlass": ["notfall", "fokus", "risiko", "tagebuch"].contains(anlass) ? anlass : "tagebuch"])
            d["bewegung"] = list
        }
        changed()
        return true
    }

    /// Eine gesperrte Seite ohne Adresse im Tagebuch vermerken (gleiche Seite höchstens alle 3 Minuten).
    private var lastNote: [String: Date] = [:]
    func noteBlocked(_ art: String, host: String) {
        let key = art + ":" + host
        if let t = lastNote[key], Date().timeIntervalSince(t) < 180 { return }
        lastNote[key] = Date()
        log { d in
            var list = d["sperren"] as? [[String: Any]] ?? []
            list.append(["zeit": Self.timeNow(), "art": art])
            d["sperren"] = list
        }
        changed()
    }

    // Browserzeit sammeln und alle 5 Minuten ins Tagebuch schreiben (day.zeit, Sekunden)
    private var usage = (surf: 0, abl: 0, day: "")
    private var lastFlush = Date()
    func addUsage(surf: Int, distract: Int) {
        let today = Self.todayKey()
        if !usage.day.isEmpty && usage.day != today { flushUsage() }
        usage.day = today
        usage.surf += surf
        usage.abl += distract
        if Date().timeIntervalSince(lastFlush) > 300 { flushUsage() }
    }
    func flushUsage() {
        lastFlush = Date()
        guard !usage.day.isEmpty, usage.surf > 0 || usage.abl > 0 else { return }
        var d = day(usage.day)
        var z = d["zeit"] as? [String: Any] ?? [:]
        z["surf"] = ((z["surf"] as? NSNumber)?.intValue ?? 0) + usage.surf
        z["ablenkung"] = ((z["ablenkung"] as? NSNumber)?.intValue ?? 0) + usage.abl
        d["zeit"] = z
        setDay(usage.day, d)
        usage.surf = 0
        usage.abl = 0
        save()
    }

    /// Verschlüsselte Sicherung zurückspielen: nur fehlende Tage ergänzen (wie am Mac).
    func merge(_ restored: [String: Any]) -> Int {
        guard let rd = restored["days"] as? [String: Any] else { return 0 }
        var added = 0
        for (k, v) in rd where days[k] == nil {
            setDay(k, v as? [String: Any])
            added += 1
        }
        if config.isEmpty, let c = restored["config"] as? [String: Any] { data["config"] = c }
        let ms = (data["milestones"] as? [Any] ?? []) + (restored["milestones"] as? [Any] ?? [])
        var seen = Set<String>()
        data["milestones"] = ms.filter { seen.insert("\($0)").inserted }
        save()
        changed()
        return added
    }

    func markBackup() {
        var c = config
        c["lastBackup"] = Self.todayKey()
        data["config"] = c
        save()
    }

    /// Das Tagebuch neu laden lassen, wenn Lumen selbst etwas eingetragen hat.
    func changed() {
        Navigation.shared.journal.emit("diary-changed", nil)
    }

    func handle(_ cmd: String, _ arg: Any?) -> Any? {
        switch cmd {
        case "get":
            flushUsage()
            return data
        case "saveDay":
            guard let a = arg as? [String: Any], let date = a["date"] as? String,
                  date.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil else { return nil }
            // Nur heute (und kurz nach Mitternacht der Vortag) darf geändert werden; «rein» erst ab der Abschlusszeit (wie Mac 1.16)
            let now = Date(), cal = Calendar(identifier: .gregorian)
            let yesterday = Self.todayKey(cal.date(byAdding: .day, value: -1, to: now)!)
            let isToday = date == Self.todayKey(now)
            guard isToday || (date == yesterday && cal.component(.hour, from: now) < 4) else { return false }
            let prev = day(date)
            var next = a["day"] as? [String: Any] ?? [:]
            if isToday, !Self.sameRein(next["rein"], prev["rein"]) {
                let per = (next["ende"] as? String).flatMap { $0.range(of: "^\\d{1,2}:\\d{2}$", options: .regularExpression) != nil ? $0 : nil }
                let ab = (per ?? config["abschlussAb"] as? String ?? "21:00").split(separator: ":").compactMap { Int($0) }
                let abMin = min(23 * 60 + 30, max(per != nil ? 17 * 60 : 18 * 60, (ab.first ?? 21) * 60 + (ab.count > 1 ? ab[1] : 0)))
                if cal.component(.hour, from: now) * 60 + cal.component(.minute, from: now) < abMin {
                    next["rein"] = prev["rein"] ?? NSNull()
                }
            }
            for k in Self.ownKeys {
                if let v = prev[k], !(v is NSNull) { next[k] = v } else { next.removeValue(forKey: k) }
            }
            next["_t"] = Date().timeIntervalSince1970 * 1000
            setDay(date, next)
            save()
            return true
        case "noteMoment":
            guard let a = arg as? [String: Any], let date = a["date"] as? String,
                  let i = (a["i"] as? NSNumber)?.intValue else { return nil }
            var d = day(date)
            var list = d["notfall"] as? [[String: Any]] ?? []
            guard i >= 0, i < list.count else { return nil }
            list[i]["gedanken"] = String((a["gedanken"] as? String ?? "").prefix(4000))
            d["notfall"] = list
            setDay(date, d)
            save()
            return true
        case "setPrior":
            // Bisherige reine Tage vor Lumen nachtragen (einmalig, nur solange kein Fall eingetragen ist)
            guard let from = (arg as? [String: Any])?["from"] as? String,
                  from.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil,
                  let fromDate = Self.noon(from) else { return nil }
            if config["vorher"] != nil || days.values.contains(where: { ($0 as? [String: Any])?["rein"] as? Bool == false }) {
                return ["ok": false, "error": "Das geht nur einmal am Anfang."]
            }
            let cal = Calendar(identifier: .gregorian)
            let yesterday = cal.date(byAdding: .day, value: -1, to: Self.noon(Self.todayKey()) ?? Date())!
            let n = (cal.dateComponents([.day], from: fromDate, to: yesterday).day ?? -1) + 1
            guard n >= 1 && n <= 3650 else { return ["ok": false, "error": "Bitte ein Datum in der Vergangenheit wählen."] }
            let now = Date().timeIntervalSince1970 * 1000
            for i in 0..<n {
                let k = Self.todayKey(cal.date(byAdding: .day, value: -i, to: yesterday)!)
                var x = day(k)
                if x["rein"] == nil || x["rein"] is NSNull {
                    x["rein"] = true; x["vorher"] = true; x["_t"] = now
                    setDay(k, x)
                }
            }
            var c = config
            c["vorher"] = ["from": from, "n": n, "am": Self.todayKey()] as [String: Any]
            c["_t"] = now
            data["config"] = c
            save()
            changed()
            return ["ok": true, "n": n]
        case "skipPrior":
            var c = config
            c["vorher"] = ["n": 0, "am": Self.todayKey()] as [String: Any]
            c["_t"] = Date().timeIntervalSince1970 * 1000
            data["config"] = c
            save()
            return ["ok": true]
        case "saveConfig":
            guard var c = arg as? [String: Any] else { return nil }
            c["_t"] = Date().timeIntervalSince1970 * 1000
            data["config"] = c
            save()
            scheduleReminders()
            return true
        case "sos":
            Guard.shared.startSos(showBrowser: false)
            return sosState()
        case "sosNote":
            return sosNote(arg)
        case "risk":
            let p = Risk.profile()
            return ["events": p.events, "slots": Risk.describe(p), "learning": AppStore.shared.settings.riskLearning] as [String: Any]
        case "pattern":
            return Risk.pattern()
        case "move":
            return noteMove(arg)
        case "unmove":
            guard let i = (arg as? NSNumber)?.intValue else { return nil }
            log { d in
                var list = d["bewegung"] as? [Any] ?? []
                if list.indices.contains(i) { list.remove(at: i) }
                d["bewegung"] = list
            }
            changed()
            return true
        case "milestone":
            guard let n = (arg as? NSNumber)?.intValue else { return nil }
            var list = (data["milestones"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue }
            if !list.contains(n) { list.append(n) }
            data["milestones"] = list
            save()
            return true
        case "fall":
            let k = Self.todayKey()
            var d = day(k)
            if (arg as? Bool) == true { d["fallZeit"] = Self.timeNow() } else { d.removeValue(forKey: "fallZeit") }
            setDay(k, d)
            save()
            Risk.scheduleWarnings()
            return true
        case "openBible":
            if sosActive { return false }
            Navigation.shared.openBible(arg as? String ?? "")
            return true
        default:
            return nil
        }
    }

    /// Einen Wert in der Tagebuch-Konfiguration setzen (mit Zeitstempel für den Abgleich).
    func setConfigValue(_ key: String, _ value: Any) {
        var c = config
        c[key] = value
        c["_t"] = Date().timeIntervalSince1970 * 1000
        data["config"] = c
        save()
    }

    /// Einen Eintrag oben im Tagebuch setzen (z. B. „programm“); nil entfernt ihn.
    func setTop(_ key: String, _ value: Any?) {
        data[key] = value
        save()
    }

    /// Ergebnis des iCloud-Abgleichs übernehmen.
    func applySync(_ merged: [String: Any]) {
        data["days"] = merged["days"]
        data["config"] = merged["config"]
        data["milestones"] = merged["milestones"]
        if let p = merged["plaene"] { data["plaene"] = p; data.removeValue(forKey: "programm") }
        for f in ["zeitweg", "zeitwegAufgabe", "zeitwegAus"] { if let v = merged[f] { data[f] = v } }
        if data["days"] as? [String: Any] == nil { data["days"] = [String: Any]() }
        save(sync: false)
    }

    func save(sync: Bool = true) {
        if sync { Sync.soon() }
        guard let d = try? JSONSerialization.data(withJSONObject: data) else { return }
        try? d.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Erinnerungen am Morgen und am Abend, wie am Mac (Standard 07:00 und 21:30).
    func scheduleReminders() {
        let cfg = config
        let items: [(String, String, String, String, Int?)] = [
            ("lumen.morgen", cfg["morning"] as? String ?? "07:00", "Guten Morgen", "Zeit für deine Morgenroutine und die Ziele für heute.", nil),
            ("lumen.abend", cfg["evening"] as? String ?? "21:30", "Abendreflexion", "Wie war dein Tag? Nimm dir ein paar Minuten für dein Tagebuch.", nil),
            // Sonntag (weekday 1): Wochenrückblick
            ("lumen.ende", "15:00", "Wann endet dein Tag heute?",
             "Kurz festlegen, ab wann du den Tag im Tagebuch abschliesst. Standard: \(cfg["abschlussAb"] as? String ?? "21:00") Uhr.", nil),
            ("lumen.woche", cfg["weekReview"] as? String ?? "18:00", "Wochenrückblick",
             "Nimm dir fünf Minuten: Was war gut, wofür bist du dankbar, was nimmst du dir vor?", 1)
        ]
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: items.map { $0.0 })
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { return }
            for (id, time, title, body, weekday) in items {
                let parts = time.split(separator: ":").compactMap { Int($0) }
                guard parts.count == 2 else { continue }
                let content = UNMutableNotificationContent()
                content.title = title
                content.body = body
                content.sound = .default
                var dc = DateComponents()
                dc.hour = parts[0]
                dc.minute = parts[1]
                dc.weekday = weekday
                center.add(UNNotificationRequest(identifier: id, content: content,
                                                 trigger: UNCalendarNotificationTrigger(dateMatching: dc, repeats: true)))
            }
        }
    }
}

private final class WeakUIHandler: NSObject, WKScriptMessageHandlerWithReply {
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let m = message.body as? [String: Any], let kind = m["kind"] as? String, let cmd = m["cmd"] as? String else {
            return (nil, nil)
        }
        let arg = m["arg"]
        if kind == "diary" && cmd.hasPrefix("sync") { return (await Sync.handle(cmd, arg), nil) }
        if kind == "diary" && (cmd == "backup" || cmd == "restore") {
            return (await Backup.run(cmd, password: arg as? String ?? ""), nil)
        }
        if kind == "diary" { return (Diary.shared.handle(cmd, arg), nil) }
        if kind == "ui" { return (Guard.shared.handleUI(cmd, arg), nil) }
        if kind == "rechner" { return (await Rechner.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "qr" { return (await QRTool.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "haushalt" { return (await Haushalt.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "profil" { return (await Profil.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "notizen" { return (await Notes.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "aufgaben" { return (Tasks.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "dokumente" { return (await Reading.dokumente(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "nachschlagen" { return (await Reading.nachschlagen(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "uebersetzer" { return (await Reading.uebersetzer(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "timer" { return (TimerTool.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "karte" { return (await MapTool.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "programm" { return (Program.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "wetter" { return (await Weather.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "fokus" { return (FocusTimes.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "look" { return (Look.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "calendar" { return (await LumenCalendar.handle(cmd, arg), nil) }
        if kind == "status" { return (await StatusInfo.get(), nil) }
        if kind == "history" { return (History.handle(cmd, arg), nil) }
        if kind == "blocked" {
            switch cmd {
            case "sos": Guard.shared.startSos(); return (true, nil)
            case "diary": Navigation.shared.openJournal(); return (true, nil)
            case "schlafPlus":
                return (FocusTimes.extendSleep(), nil)
            case "fokusEnde":
                return (FocusTimes.end(), nil)
            case "release":
                let a = arg as? [String: Any] ?? [:]
                return (await BrowserModel.shared.release(pin: a["pin"] as? String ?? "", always: a["mode"] as? String == "always"), nil)
            default:
                let c = Diary.shared.config
                let bu = BrowserModel.shared.lastBlockedURL?.absoluteString ?? ""
                let zurueck = BrowserModel.shared.lastBlockedURL.flatMap { u in u.host.map { "\(u.scheme ?? "https")://\($0)/" } } ?? ""
                return (["dienst": bu.isEmpty ? "" : Dienste.name(bu), "dienstText": bu.isEmpty ? "" : Dienste.regelText(bu), "zurueck": zurueck, "minuten": 30,
                         "why": c["why"] as? String ?? "", "plaene": c["plaene"] as? [Any] ?? [], "contact": c["contact"] as? String ?? "",
                         "host": BrowserModel.shared.lastBlockedHost, "canRelease": AppStore.shared.hasPin,
                         "fokus": FocusTimes.active().map { ["titel": $0["titel"] ?? "", "bis": $0["bis"] ?? "", "art": $0["art"] ?? ""] as Any } ?? NSNull()] as [String: Any], nil)
            }
        }
        if kind == "werkzeuge" { return (await Werkzeuge.handle(cmd, arg, page: message.webView?.url?.lastPathComponent ?? ""), nil) }
        if kind == "start", let r = Werkzeuge.startCmd(cmd, arg) { return (r, nil) }
        if kind == "start" {
            switch cmd {
            case "openDiary": Navigation.shared.openJournal(); return (true, nil)
            case "sos": Guard.shared.startSos(); return (true, nil)
            case "calendar": Navigation.shared.showCalendar = true; return (true, nil)
            case "look": Navigation.shared.showLook = true; return (true, nil)
            case "heute": Navigation.shared.showHeute = true; return (true, nil)
            case "fokus": Navigation.shared.showFokus = true; return (true, nil)
            case "statistik": Navigation.shared.showStatistik = true; return (true, nil)
            case "programm": Navigation.shared.showProgramm = true; return (true, nil)
            case "karte": Navigation.shared.showKarte = true; return (true, nil)
            case "werkzeug":
                switch arg as? String ?? "" {
                case "karte": Navigation.shared.showKarte = true
                case "wetter": Navigation.shared.showWetter = true
                case "fokuszeiten": Navigation.shared.showFokus = true
                case "aufgaben": Navigation.shared.showAufgaben = true
                case "timer": Navigation.shared.showTimer = true
                default: break
                }
                return (true, nil)
            default: return (Diary.shared.startInfo(), nil)
            }
        }
        return (nil, nil)
    }
}

/// Eine eingebaute Seite (Tagebuch oder Bibel).
@MainActor
final class PageModel: NSObject, ObservableObject, WKNavigationDelegate {
    let webView: WKWebView
    let start: String

    /// Alle eingebauten Seiten (für „look-changed“)
    static let all = NSHashTable<PageModel>.weakObjects()

    init(start: String) {
        self.start = start
        defer { Self.all.add(self) }
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LumenSchemeHandler(), forURLScheme: "lumen")
        config.userContentController.addScriptMessageHandler(WeakUIHandler(), contentWorld: .page, name: "lumenui")
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.navigationDelegate = self
        webView.allowsLinkPreview = false
        webView.isOpaque = false
        webView.backgroundColor = UIColor(Theme.bg)
        load(start)
    }

    func load(_ page: String) {
        if let u = URL(string: "lumen://app/" + page) { webView.load(URLRequest(url: u)) }
    }

    func run(_ js: String) {
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    /// Meldet der Seite ein Ereignis (wie ipcRenderer.on am Mac).
    func emit(_ channel: String, _ payload: Any?) {
        webView.callAsyncJavaScript("if (window.__lumenEmit) window.__lumenEmit(ch, d)",
                                    arguments: ["ch": channel, "d": payload ?? NSNull()],
                                    in: nil, in: .page, completionHandler: nil)
    }

    // Links nach aussen gehen in den geschützten Browser, Tagebuch und Bibel in „Mein Tag“.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        if url.scheme == "lumen" {
            let page = url.lastPathComponent
            if page == start || webView.url == nil { return .allow }
            // Ein Link aus einem Blatt (Heute, Kalender …) schliesst das Blatt
            if ["tagebuch.html", "start.html", "bibel.html"].contains(page) { Navigation.shared.closePages() }
            if page == "tagebuch.html" { Navigation.shared.openJournal(); return .cancel }
            if page == "start.html" {
                BrowserModel.shared.goHome()
                Navigation.shared.tab = .start
                return .cancel
            }
            if page == "bibel.html" {
                if !Diary.shared.sosActive { Navigation.shared.openBible(url.fragment.map { "#" + $0 } ?? "") }
                return .cancel
            }
            return .allow
        }
        if url.scheme == "about" { return .allow }
        if url.scheme == "http" || url.scheme == "https" {
            Navigation.shared.closePages()
            Navigation.shared.openInBrowser(url: url)
        }
        return .cancel
    }
}

struct PageContainer: UIViewRepresentable {
    let model: PageModel
    func makeUIView(context: Context) -> WKWebView { model.webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct DayView: View {
    @EnvironmentObject var nav: Navigation

    var body: some View {
        VStack(spacing: 0) {
            Picker("", selection: $nav.dayPage) {
                Text("Tagebuch").tag(Navigation.DayPage.journal)
                Text("Bibel").tag(Navigation.DayPage.bible)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            ZStack {
                if nav.dayPage == .journal { PrivatTor(bereich: "tagebuch") { PageContainer(model: nav.journal) } }
                PageContainer(model: nav.bible).opacity(nav.dayPage == .bible ? 1 : 0)
            }
        }
        .background(Theme.bg)
    }
}
