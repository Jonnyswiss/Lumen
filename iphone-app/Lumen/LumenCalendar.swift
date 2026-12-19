import EventKit
import Foundation
import JavaScriptCore
import UIKit
import UserNotifications

/// Kalender wie am Mac (1.92): eigene Lumen-Termine (Logik aus mac-app/lib/termine.js in JavaScriptCore),
/// Tagebuch- und Aufgaben-Markierungen, Kirchenjahr (in der Seite) und auf Wunsch der Apple-Kalender (EventKit).
@MainActor
enum LumenCalendar {
    private static let store = EKEventStore()
    private static var cache: [String: (t: Date, r: [String: Any])] = [:]
    private static let ordner: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }()

    // MARK: Lumen-Termine (termine.js)

    private static let ctx: JSContext? = {
        guard let c = JSContext() else { return nil }
        c.exceptionHandler = { _, e in print("Kalender:", e?.toString() ?? "") }
        let pfad: (String) -> URL? = { p in
            let u = URL(fileURLWithPath: p).standardizedFileURL
            return u.path.hasPrefix(ordner.standardizedFileURL.path) ? u : nil
        }
        let lesen: @convention(block) (String) -> String? = { p in pfad(p).flatMap { try? String(contentsOf: $0, encoding: .utf8) } }
        let schreiben: @convention(block) (String, String) -> Void = { p, t in
            if let u = pfad(p) { try? Data(t.utf8).write(to: u, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) }
        }
        c.setObject(lesen, forKeyedSubscript: "__lesen" as NSString)
        c.setObject(schreiben, forKeyedSubscript: "__schreiben" as NSString)
        c.evaluateScript("""
        var module = { exports: {} };
        var __fs = { readFileSync: p => { const t = __lesen(p); if (t == null) throw new Error('fehlt'); return t; },
                     writeFileSync: (p, t) => __schreiben(p, String(t)), renameSync: (a, b) => { const t = __lesen(a); if (t != null) __schreiben(b, t); } };
        var __path = { join: (...a) => a.join('/') };
        var require = n => n === 'fs' ? __fs : n === 'path' ? __path : {};
        """)
        c.evaluateScript(Web.text("termine.js"))
        c.evaluateScript("var T = new module.exports.Termine(\(String(reflecting: ordner.path)));")
        return c
    }()

    private static func t(_ js: String, _ args: [Any] = []) -> Any? {
        guard let c = ctx, let f = c.evaluateScript(js), let r = f.call(withArguments: args), !r.isUndefined, !r.isNull else { return nil }
        return r.toObject()
    }
    private static func laden() -> [String: Any] { t("(() => T.laden())") as? [String: Any] ?? [:] }
    private static let datumOK = { (s: Any?) -> String? in
        (s as? String).flatMap { $0.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil ? $0 : nil }
    }

    static func handle(_ cmd: String, _ arg: Any?) async -> Any? {
        let d = Diary.shared
        let a = arg as? [String: Any] ?? [:]
        let apple = d.config["appleCal"] as? Bool ?? false
        switch cmd {
        case "start":
            return ["ansicht": laden()["ansicht"] ?? "monat"]
        case "range":
            guard let von = datumOK(a["von"]), let bis = datumOK(a["bis"]), bis > von else { return nil }
            var days: [String: Any] = [:]
            for (k, v) in d.days where k >= von && k < bis {
                guard let x = v as? [String: Any] else { continue }
                let has = { (key: String) -> Bool in
                    if let s = x[key] as? String { return !s.isEmpty }
                    return x[key] != nil && !(x[key] is NSNull)
                }
                let dank = (x["dank"] as? [Any] ?? []).contains { ($0 as? String).map { !$0.isEmpty } ?? false }
                let routine = (x["routine"] as? [String: Any] ?? [:]).values.contains { ($0 as? Bool) == true }
                let filled = has("leitsatz") || has("minus") || has("plus") || has("gefuehle") || has("notizen") || has("impuls")
                    || dank || routine || x["woche"] != nil
                let rein: Any = (x["rein"] as? Bool).map { $0 ? 1 : 0 } ?? NSNull()
                days[k] = ["eintrag": filled, "notfall": (x["notfall"] as? [Any] ?? []).count, "rein": rein, "woche": x["woche"] != nil] as [String: Any]
            }
            let such = String((a["such"] as? String ?? "").prefix(100))
            let x = laden()
            return ["days": days, "aufgaben": Tasks.bereich(von, bis),
                    "termine": t("((a, b, q) => T.vorkommen(a, b, q))", [von, bis, such]) ?? [Any](),
                    "apple": apple, "ebenen": x["ebenen"] ?? [String: Any](), "appleAus": x["appleAus"] ?? [Any]()] as [String: Any]
        case "speichern":
            let r = t("(x => T.setzen(x))", [a])
            erinnerungenPlanen()
            return r
        case "loeschen":
            let r = t("(id => T.loeschen(id))", [String(describing: a["id"] ?? "")])
            erinnerungenPlanen()
            return r
        case "ebenen":
            var v: [String: Bool] = [:]
            for k in ["termine", "apple", "kirchenjahr", "tagebuch", "aufgaben"] { v[k] = (a[k] as? Bool) != false }
            _ = t("(v => T.einstellung('ebenen', v))", [v])
            return true
        case "appleAus":
            guard let l = arg as? [Any] else { return nil }
            _ = t("(v => T.einstellung('appleAus', v))", [Array(l.compactMap { ($0 as? String).map { String($0.prefix(200)) } }.prefix(50))])
            cache.removeAll()
            return true
        case "ansicht":
            guard let v = arg as? String, ["tag", "woche", "monat", "liste"].contains(v) else { return nil }
            _ = t("(v => T.einstellung('ansicht', v))", [v])
            return true
        case "apple":
            guard apple, let von = datumOK(a["von"]), let bis = datumOK(a["bis"]) else { return ["ok": false, "off": true] }
            return await appleLesen(von, bis)
        case "appleSpeichern":
            guard apple else { return nil }
            return await appleSpeichern(a)
        case "appleLoeschen":
            guard apple, await zugriff(), let id = a["id"] as? String, let ev = store.event(withIdentifier: id) else { return ["ok": false, "error": "Termin nicht gefunden."] }
            do { try store.remove(ev, span: .thisEvent); cache.removeAll(); return ["ok": true] } catch { return ["ok": false, "error": "Der Termin liess sich nicht löschen."] }
        case "appleZeigen":
            // Kalender-App öffnen (ein einzelner Termin lässt sich von aussen nicht direkt zeigen)
            if let s = a["s"] as? String, let dt = ISO8601DateFormatter.lumen.date(from: s), let u = URL(string: "calshow:\(dt.timeIntervalSinceReferenceDate)") {
                await UIApplication.shared.open(u)
            }
            return true
        case "appleOn":
            d.setConfigValue("appleCal", arg as? Bool ?? false)
            cache.removeAll()
            return true
        case "openDay":
            guard let k = datumOK(arg) else { return nil }
            Navigation.shared.closePages()
            Navigation.shared.openJournal()
            try? await Task.sleep(nanoseconds: 700_000_000)
            Navigation.shared.journal.emit("do", "goto:" + k)
            return true
        default:
            return nil
        }
    }

    // MARK: Erinnerungen für Lumen-Termine (nächste 30 Tage) als Mitteilungen

    static func erinnerungenPlanen() {
        let heute = Day.key(Date())
        let bis = Day.key(Date().addingTimeInterval(30 * 86400))
        let liste = t("((a, b) => T.vorkommen(a, b, ''))", [heute, bis]) as? [[String: Any]] ?? []
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd'T'HH:mm"
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { reqs in
            let alt = reqs.map(\.identifier).filter { $0.hasPrefix("lumen.termin.") }
            center.removePendingNotificationRequests(withIdentifiers: alt)
            Task { @MainActor in
                var n = 0
                for x in liste where n < 60 {
                    guard let erin = (x["erin"] as? NSNumber)?.intValue, let s = x["s"] as? String, let start = f.date(from: s) else { continue }
                    let wann = start.addingTimeInterval(-Double(erin) * 60)
                    guard wann > Date() else { continue }
                    let c = UNMutableNotificationContent()
                    c.title = x["t"] as? String ?? String(localized: "Termin")
                    let zeit = (x["a"] as? Bool == true) ? String(localized: "Ganztägig") : String(localized: "\(String(s.suffix(5))) Uhr")
                    let ort = (x["ort"] as? String).flatMap { $0.isEmpty ? nil : " · " + $0 } ?? ""
                    c.body = zeit + ort
                    c.sound = .default
                    let trig = UNTimeIntervalNotificationTrigger(timeInterval: max(1, wann.timeIntervalSinceNow), repeats: false)
                    center.add(UNNotificationRequest(identifier: "lumen.termin.\(x["id"] ?? "")-\(s)", content: c, trigger: trig))
                    n += 1
                }
            }
        }
    }

    // MARK: Apple-Kalender (EventKit)

    private static func zugriff() async -> Bool {
        (try? await store.requestFullAccessToEvents()) ?? false
    }

    private static func appleLesen(_ von: String, _ bis: String) async -> [String: Any] {
        let key = von + "|" + bis
        if let c = cache[key], Date().timeIntervalSince(c.t) < 300 { return c.r }
        guard await zugriff() else {
            return ["ok": false, "error": String(localized: "Lumen darf den Kalender noch nicht lesen: Einstellungen → Apps → Lumen → Kalender → Vollzugriff.")]
        }
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        guard let d1 = f.date(from: von), let d2 = f.date(from: bis) else { return ["ok": false] }
        let aus = Set(laden()["appleAus"] as? [String] ?? [])
        let kal = store.calendars(for: .event)
        let iso = ISO8601DateFormatter.lumen
        let nutzen = kal.filter { !aus.contains($0.title) }
        let events = nutzen.isEmpty ? [] : store.events(matching: store.predicateForEvents(withStart: d1, end: d2, calendars: nutzen)).map { e -> [String: Any] in
            ["id": e.eventIdentifier ?? "", "t": e.title ?? "", "s": iso.string(from: e.startDate), "e": iso.string(from: e.endDate),
             "a": e.isAllDay, "c": e.calendar?.title ?? "", "ort": e.location ?? "", "wdh": e.hasRecurrenceRules]
        }
        let liste = kal.map { k -> [String: Any] in
            ["name": k.title, "farbe": hex(k.cgColor), "schreibbar": k.allowsContentModifications]
        }
        let r: [String: Any] = ["ok": true, "events": events, "kalender": liste]
        cache[key] = (Date(), r)
        return r
    }

    private static func appleSpeichern(_ a: [String: Any]) async -> [String: Any] {
        guard await zugriff() else { return ["ok": false, "error": String(localized: "Lumen darf den Kalender noch nicht ändern.")] }
        guard let titel = (a["t"] as? String)?.trimmingCharacters(in: .whitespaces), !titel.isEmpty, let datum = datumOK(a["datum"]) else {
            return ["ok": false, "error": String(localized: "Titel oder Datum fehlt.")]
        }
        let ev: EKEvent
        if let id = a["id"] as? String, !id.isEmpty {
            guard let e = store.event(withIdentifier: id) else { return ["ok": false, "error": String(localized: "Termin nicht gefunden.")] }
            ev = e
        } else {
            ev = EKEvent(eventStore: store)
            let name = a["c"] as? String ?? ""
            guard let k = store.calendars(for: .event).first(where: { $0.title == name && $0.allowsContentModifications }) ?? store.defaultCalendarForNewEvents else {
                return ["ok": false, "error": String(localized: "Kalender nicht gefunden.")]
            }
            ev.calendar = k
        }
        let ganz = a["ganz"] as? Bool ?? false
        let bisDatum = datumOK(a["bisDatum"]).flatMap { $0 >= datum ? $0 : nil } ?? datum
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd HH:mm"
        let zeit = { (v: Any?, std: String) -> String in (v as? String).flatMap { $0.range(of: "^([01]\\d|2[0-3]):[0-5]\\d$", options: .regularExpression) != nil ? $0 : nil } ?? std }
        ev.title = String(titel.prefix(200))
        ev.isAllDay = ganz
        if ganz {
            ev.startDate = f.date(from: datum + " 00:00")
            ev.endDate = f.date(from: bisDatum + " 23:59")
        } else {
            ev.startDate = f.date(from: datum + " " + zeit(a["von"], "09:00"))
            var ende = f.date(from: bisDatum + " " + zeit(a["bis"], "10:00"))
            if let s = ev.startDate, let e = ende, e <= s { ende = s.addingTimeInterval(3600) }
            ev.endDate = ende
        }
        ev.location = String((a["ort"] as? String ?? "").prefix(200))
        ev.notes = String((a["notiz"] as? String ?? "").prefix(2000))
        do {
            try store.save(ev, span: .thisEvent)
            cache.removeAll()
            return ["ok": true, "id": ev.eventIdentifier ?? ""]
        } catch {
            return ["ok": false, "error": String(localized: "Der Termin liess sich nicht speichern.")]
        }
    }

    private static func hex(_ c: CGColor?) -> Any {
        guard let c, let k = c.converted(to: CGColorSpace(name: CGColorSpace.sRGB)!, intent: .defaultIntent, options: nil)?.components, k.count >= 3 else { return NSNull() }
        return String(format: "#%02x%02x%02x", Int(k[0] * 255), Int(k[1] * 255), Int(k[2] * 255))
    }
}

extension ISO8601DateFormatter {
    static let lumen: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
}
