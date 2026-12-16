import Foundation
import EventKit

/// Kalender-Seite (kalender.html aus der Mac-App): Tagebuch-Markierungen und auf Wunsch Termine aus dem Apple-Kalender.
@MainActor
enum LumenCalendar {
    private static let store = EKEventStore()
    private static var cache: [String: (t: Date, r: [String: Any])] = [:]

    static func handle(_ cmd: String, _ arg: Any?) async -> Any? {
        let d = Diary.shared
        let a = arg as? [String: Any] ?? [:]
        let y = (a["y"] as? NSNumber)?.intValue ?? 0, m = (a["m"] as? NSNumber)?.intValue ?? 0
        switch cmd {
        case "month":
            guard y > 0, (1...12).contains(m) else { return nil }
            let pre = String(format: "%04d-%02d-", y, m)
            var days: [String: Any] = [:]
            for (k, v) in d.days where k.hasPrefix(pre) {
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
            return ["days": days, "aufgaben": Tasks.monat(pre), "milestones": d.data["milestones"] as? [Any] ?? [], "apple": d.config["appleCal"] as? Bool ?? false] as [String: Any]
        case "apple":
            guard d.config["appleCal"] as? Bool == true else { return ["ok": false, "off": true] }
            return await events(y, m)
        case "appleOn":
            d.setConfigValue("appleCal", arg as? Bool ?? false)
            cache.removeAll()
            return true
        case "openDay":
            guard let k = arg as? String, k.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil else { return nil }
            Navigation.shared.closePages()
            Navigation.shared.openJournal()
            try? await Task.sleep(nanoseconds: 700_000_000)
            Navigation.shared.journal.emit("do", "goto:" + k)
            return true
        default:
            return nil
        }
    }

    private static func events(_ y: Int, _ m: Int) async -> [String: Any] {
        let key = "\(y)-\(m)"
        if let c = cache[key], Date().timeIntervalSince(c.t) < 300 { return c.r }
        let granted = (try? await store.requestFullAccessToEvents()) ?? false
        guard granted else {
            return ["ok": false, "error": "Lumen darf den Kalender noch nicht lesen: Einstellungen → Apps → Lumen → Kalender → Vollzugriff."]
        }
        let cal = Calendar(identifier: .gregorian)
        guard let d1 = cal.date(from: DateComponents(year: y, month: m, day: 1)),
              let d2 = cal.date(byAdding: .month, value: 1, to: d1) else { return ["ok": false] }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let list = store.events(matching: store.predicateForEvents(withStart: d1, end: d2, calendars: nil)).map { e -> [String: Any] in
            ["t": e.title ?? "", "s": iso.string(from: e.startDate), "e": iso.string(from: e.endDate),
             "a": e.isAllDay, "c": e.calendar?.title ?? ""]
        }
        let r: [String: Any] = ["ok": true, "events": list]
        cache[key] = (Date(), r)
        return r
    }
}
