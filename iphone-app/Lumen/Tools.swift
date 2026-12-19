import Foundation
import UserNotifications

private func lumenFile(_ name: String) -> URL {
    let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
    try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
    return u.appendingPathComponent(name)
}
private func loadJSON(_ url: URL) -> [String: Any] {
    guard let d = try? Data(contentsOf: url), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
    return o
}
private func saveJSON(_ o: [String: Any], _ url: URL) {
    if let d = try? JSONSerialization.data(withJSONObject: o) { try? d.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) }
}
private func hmOK(_ v: Any?) -> String? {
    guard let s = v as? String, s.range(of: "^\\d\\d:\\d\\d$", options: .regularExpression) != nil else { return nil }
    return s
}
private func notify(_ id: String, _ title: String, _ body: String, at date: Date? = nil, repeating dc: DateComponents? = nil) {
    let c = UNMutableNotificationContent()
    c.title = title
    c.body = body
    c.sound = .default
    let trigger: UNNotificationTrigger?
    if let dc { trigger = UNCalendarNotificationTrigger(dateMatching: dc, repeats: true) }
    else if let date {
        let s = date.timeIntervalSinceNow
        trigger = s > 1 ? UNTimeIntervalNotificationTrigger(timeInterval: s, repeats: false) : nil
    } else { trigger = nil }
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: c, trigger: trigger))
}
private func removeNotes(prefix: String, then: @escaping @Sendable () -> Void) {
    let center = UNUserNotificationCenter.current()
    center.getPendingNotificationRequests { reqs in
        center.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix(prefix) })
        then()
    }
}

/// Aufgaben und Erinnerungen (wie Mac 1.27), aufgaben.json {liste:[…]}
@MainActor
enum Tasks {
    private static let file = lumenFile("aufgaben.json")
    private static var liste: [[String: Any]] = loadJSON(file)["liste"] as? [[String: Any]] ?? []

    private static func save() {
        saveJSON(["liste": liste], file)
        scheduleReminders()
    }

    private static func clean(_ raw: Any?) -> [String: Any]? {
        guard let x = raw as? [String: Any], let t = (x["t"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return nil }
        let datum = (x["datum"] as? String).flatMap { $0.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil ? $0 : nil } ?? ""
        let wdh = ["taeglich", "woechentlich", "monatlich"].contains(x["wdh"] as? String ?? "") ? x["wdh"] as! String : ""
        return ["id": (x["id"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? UUID().uuidString.lowercased().prefix(10).description,
                "t": String(t.prefix(200)), "notiz": String((x["notiz"] as? String ?? "").prefix(1000)), "datum": datum, "zeit": hmOK(x["zeit"]) ?? "",
                "wdh": wdh, "erledigt": x["erledigt"] as? Bool ?? false, "erledigtAm": x["erledigtAm"] ?? 0, "erinnert": x["erinnert"] as? String ?? ""]
    }

    private static func next(_ x: [String: Any]) -> String {
        guard let d = Diary.noon(x["datum"] as? String ?? "") else { return x["datum"] as? String ?? "" }
        let cal = Calendar(identifier: .gregorian)
        let comp: (Calendar.Component, Int) = x["wdh"] as? String == "taeglich" ? (.day, 1) : x["wdh"] as? String == "woechentlich" ? (.day, 7) : (.month, 1)
        return Diary.todayKey(cal.date(byAdding: comp.0, value: comp.1, to: d)!)
    }

    private static func doneToday(_ x: [String: Any]) -> Bool {
        let am = (x["erledigtAm"] as? NSNumber)?.doubleValue ?? 0
        return am > 0 && Diary.todayKey(Date(timeIntervalSince1970: am / 1000)) == Diary.todayKey()
    }

    /// Heute fällige Aufgaben für die Startseite
    static func heute() -> [[String: Any]] {
        let h = Diary.todayKey()
        return liste.filter { x in
            let d = x["datum"] as? String ?? ""
            return !d.isEmpty && d <= h && (x["erledigt"] as? Bool != true || doneToday(x))
        }.map { a -> [String: Any] in
            let z = a["zeit"] as? String ?? ""
            return ["t": (a["t"] as? String ?? "") + (z.isEmpty ? "" : " (\(z))"),
                    "d": a["erledigt"] as? Bool == true || (!(a["wdh"] as? String ?? "").isEmpty && doneToday(a))]
        }
    }

    /// Aufgaben eines Monats für den Kalender
    /// Aufgaben mit Datum im Zeitraum [von, bis) für den Kalender (wie Mac 1.92)
    static func bereich(_ von: String, _ bis: String) -> [String: Any] {
        var out: [String: [[String: Any]]] = [:]
        for x in liste {
            guard let d = x["datum"] as? String, d >= von, d < bis else { continue }
            out[d, default: []].append(["t": x["t"] ?? "", "zeit": x["zeit"] ?? "", "erledigt": x["erledigt"] ?? false])
        }
        return out
    }

    static func monat(_ pre: String) -> [String: Any] {
        var out: [String: [[String: Any]]] = [:]
        for x in liste {
            guard let d = x["datum"] as? String, d.hasPrefix(pre) else { continue }
            out[d, default: []].append(["t": x["t"] ?? "", "zeit": x["zeit"] ?? "", "erledigt": x["erledigt"] ?? false])
        }
        return out
    }

    /// Erinnerungen als Mitteilungen (auch wenn Lumen geschlossen ist)
    static func scheduleReminders() {
        let items = liste
        removeNotes(prefix: "lumen.aufgabe.") {
            Task { @MainActor in
                for x in items where x["erledigt"] as? Bool != true {
                    guard let d = Diary.noon(x["datum"] as? String ?? ""), let z = hmOK(x["zeit"]) else { continue }
                    let p = z.split(separator: ":").compactMap { Int($0) }
                    let at = Calendar(identifier: .gregorian).date(bySettingHour: p[0], minute: p[1], second: 0, of: d)!
                    if at > Date() { notify("lumen.aufgabe.\(x["id"] ?? "")", "Erinnerung", x["t"] as? String ?? "", at: at) }
                }
            }
        }
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) -> Any? {
        guard page == "aufgaben.html" else { return nil }
        switch cmd {
        case "liste":
            let x = Diary.shared.day(Diary.todayKey())
            let tb = (x["tasks"] as? [[Any]] ?? []).flatMap { $0 }.compactMap { $0 as? [String: Any] }
                .filter { !($0["t"] as? String ?? "").isEmpty }.map { e -> [String: Any] in ["t": e["t"] ?? "", "d": e["d"] as? Bool ?? false] }
            return ["liste": liste, "tagebuch": tb]
        case "speichern":
            guard var x = clean(arg) else { return false }
            if let i = liste.firstIndex(where: { $0["id"] as? String == x["id"] as? String }) {
                if "\(liste[i]["datum"] ?? "")\(liste[i]["zeit"] ?? "")" != "\(x["datum"] ?? "")\(x["zeit"] ?? "")" { x["erinnert"] = "" }
                liste[i] = x
            } else { liste.append(x) }
            save()
            return liste
        case "erledigt":
            guard let a = arg as? [String: Any], let i = liste.firstIndex(where: { $0["id"] as? String == a["id"] as? String }) else { return false }
            let an = a["an"] as? Bool ?? false
            var x = liste[i]
            if an, !(x["wdh"] as? String ?? "").isEmpty, !(x["datum"] as? String ?? "").isEmpty {
                x["datum"] = next(x); x["erinnert"] = ""; x["erledigtAm"] = Date().timeIntervalSince1970 * 1000
            } else {
                x["erledigt"] = an; x["erledigtAm"] = an ? Date().timeIntervalSince1970 * 1000 : 0
            }
            liste[i] = x
            save()
            return liste
        case "loeschen":
            liste.removeAll { $0["id"] as? String == arg as? String }
            save()
            return liste
        case "aufraeumen":
            liste.removeAll { $0["erledigt"] as? Bool == true }
            save()
            return liste
        case "tagebuch":
            Navigation.shared.closePages()
            Navigation.shared.openJournal()
            return true
        default:
            return nil
        }
    }
}

/// Timer und Wecker (wie Mac 1.27). Lernzeit mit Sperre wirkt wie eine Fokuszeit gegen Ablenkungen.
@MainActor
enum TimerTool {
    private static let file = lumenFile("timer.json")
    private static var t: [String: Any] = {
        var o = loadJSON(file)
        if o["wecker"] == nil { o["wecker"] = [Any]() }
        return o
    }()
    private static var check: Task<Void, Never>?
    private static var now: Double { Date().timeIntervalSince1970 * 1000 }

    private static func save() { saveJSON(t, file) }
    private static func stand() -> [String: Any] { ["laeuft": t["laeuft"] ?? NSNull(), "wecker": t["wecker"] ?? [Any](), "jetzt": now] }
    private static func send() { Navigation.shared.timerPage.emit("timer", stand()); Navigation.shared.mehrPage.emit("timer", stand()) }
    private static func num(_ v: Any?) -> Double { (v as? NSNumber)?.doubleValue ?? 0 }
    private static func hm(_ ms: Double) -> String {
        let f = DateFormatter(); f.dateFormat = "HH:mm"
        return f.string(from: Date(timeIntervalSince1970: ms / 1000))
    }

    /// Für FocusTimes: laufende Lernzeit mit Sperre
    static var focus: [String: Any]? {
        guard let l = t["laeuft"] as? [String: Any], l["sperre"] as? Bool == true, l["phase"] as? String == "arbeit", now < num(l["ende"]) else { return nil }
        return ["id": "timer-\(Int(num(l["start"])))", "titel": l["titel"] ?? "Lernzeit", "art": "ablenkung", "erlaubt": [String](), "suche": true,
                "von": hm(num(l["start"])), "bis": hm(num(l["ende"])), "an": true, "tage": [Int]()]
    }

    private static func phase(_ l: inout [String: Any]) {
        let min = l["phase"] as? String == "pause" ? num(l["pause"]) : num(l["arbeit"])
        l["start"] = now
        l["ende"] = now + min * 60000
    }

    /// Nächste Prüfung planen und die Mitteilung fürs Phasenende vorbereiten (auch im Hintergrund)
    private static func arm() {
        check?.cancel()
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["lumen.timer"])
        guard let l = t["laeuft"] as? [String: Any] else { return }
        let ende = num(l["ende"]), titel = l["titel"] as? String ?? "Timer"
        let runde = Int(num(l["runde"])), runden = Int(num(l["runden"])), pause = num(l["pause"])
        let msg: (String, String)
        if pause > 0 && l["phase"] as? String == "arbeit" && runde < runden {
            msg = ("Pause", "\(titel): \(Int(pause)) Minuten Pause. Steh auf, trink etwas, schau aus dem Fenster.")
        } else if pause > 0 && l["phase"] as? String == "pause" {
            msg = (titel, "Runde \(runde + 1) von \(runden) beginnt.")
        } else {
            msg = (titel + ": Zeit ist um", runden > 1 ? "Alle \(runden) Runden geschafft. Gut gemacht!" : "Gut gemacht!")
        }
        notify("lumen.timer", msg.0, msg.1, at: Date(timeIntervalSince1970: ende / 1000))
        check = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(max(0.5, (ende - now) / 1000 + 0.2) * 1_000_000_000))
            if !Task.isCancelled { tick() }
        }
    }

    /// Phasenende prüfen (auch beim Start der App und im Wächter-Takt)
    static func tick() {
        guard var l = t["laeuft"] as? [String: Any], now >= num(l["ende"]) else { return }
        let runde = Int(num(l["runde"])), runden = Int(num(l["runden"]))
        if num(l["pause"]) > 0 && l["phase"] as? String == "arbeit" && runde < runden {
            l["phase"] = "pause"; phase(&l); t["laeuft"] = l
        } else if num(l["pause"]) > 0 && l["phase"] as? String == "pause" {
            l["phase"] = "arbeit"; l["runde"] = runde + 1; phase(&l); t["laeuft"] = l
        } else {
            t["laeuft"] = nil
            if l["sperre"] as? Bool == true { logLernzeit(min: Int(num(l["arbeit"])) * runden, titel: l["titel"] as? String ?? "", frueher: false) }
        }
        save(); send(); arm()
    }

    private static func logLernzeit(min: Int, titel: String, frueher: Bool) {
        Diary.shared.log { d in
            var list = d["lernzeit"] as? [[String: Any]] ?? []
            var e: [String: Any] = ["zeit": Diary.timeNow(), "min": min, "titel": titel]
            if frueher { e["frueher"] = true }
            list.append(e)
            d["lernzeit"] = list
        }
    }

    /// Wecker als wiederkehrende Mitteilungen
    private static func scheduleWecker() {
        let list = t["wecker"] as? [[String: Any]] ?? []
        removeNotes(prefix: "lumen.wecker.") {
            Task { @MainActor in
                for w in list where w["an"] as? Bool == true {
                    guard let z = hmOK(w["zeit"]) else { continue }
                    let p = z.split(separator: ":").compactMap { Int($0) }
                    let titel = "⏰ " + ((w["titel"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "Wecker")
                    let tage = w["tage"] as? [Int] ?? []
                    if tage.isEmpty {
                        var dc = DateComponents(); dc.hour = p[0]; dc.minute = p[1]
                        let cal = Calendar(identifier: .gregorian)
                        if let at = cal.nextDate(after: Date(), matching: dc, matchingPolicy: .nextTime) {
                            notify("lumen.wecker.\(w["id"] ?? "")", titel, "Es ist \(z) Uhr.", at: at)
                        }
                    } else {
                        for d in tage {
                            var dc = DateComponents(); dc.weekday = d + 1; dc.hour = p[0]; dc.minute = p[1]
                            notify("lumen.wecker.\(w["id"] ?? "")-\(d)", titel, "Es ist \(z) Uhr.", repeating: dc)
                        }
                    }
                }
            }
        }
    }

    static func start() {
        tick()
        arm()
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) -> Any? {
        guard page == "timer.html" || (page == "mehr.html" && cmd == "stand") else { return nil }
        switch cmd {
        case "stand":
            return stand()
        case "start":
            guard let a = arg as? [String: Any], num(a["arbeit"]) > 0 else { return nil }
            var l: [String: Any] = ["titel": String((a["titel"] as? String ?? "Timer").prefix(60)), "arbeit": min(600, num(a["arbeit"])),
                                    "pause": min(120, max(0, num(a["pause"]))), "runden": min(12, max(1, num(a["runden"]).rounded())),
                                    "runde": 1, "phase": "arbeit", "sperre": a["sperre"] as? Bool ?? false]
            phase(&l)
            t["laeuft"] = l
            save(); send(); arm()
            return stand()
        case "stopp":
            if let l = t["laeuft"] as? [String: Any], l["sperre"] as? Bool == true, l["phase"] as? String == "arbeit" {
                logLernzeit(min: Int(((now - num(l["start"])) / 60000).rounded()), titel: l["titel"] as? String ?? "", frueher: true)
            }
            t["laeuft"] = nil
            save(); send(); arm()
            return stand()
        case "plus":
            guard var l = t["laeuft"] as? [String: Any] else { return nil }
            l["ende"] = num(l["ende"]) + 5 * 60000
            t["laeuft"] = l
            save(); send(); arm()
            return stand()
        case "wecker":
            guard let list = arg as? [Any] else { return nil }
            t["wecker"] = list.prefix(20).compactMap { $0 as? [String: Any] }.map { w -> [String: Any] in
                ["id": (w["id"] as? String) ?? (w["id"] as? NSNumber)?.stringValue ?? UUID().uuidString, "zeit": hmOK(w["zeit"]) ?? "07:00",
                 "titel": String((w["titel"] as? String ?? "").prefix(60)),
                 "tage": (w["tage"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue }.filter { (0...6).contains($0) },
                 "an": w["an"] as? Bool ?? false]
            }
            save()
            scheduleWecker()
            return stand()
        default:
            return nil
        }
    }
}
