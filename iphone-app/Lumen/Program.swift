import Foundation

/// Geführte Programme (z. B. 90 Tage «Reinheit»), wie Mac 1.25. Stand liegt im Tagebuch unter „programm“.
@MainActor
enum Program {
    private static let defs: [String: [String: Any]] = {
        guard let d = Web.text("programme.json").data(using: .utf8),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: [String: Any]] else { return [:] }
        return o
    }()

    private static func dayDiff(_ a: String, _ b: String) -> Int {
        guard let x = Diary.noon(a), let y = Diary.noon(b) else { return 0 }
        return Calendar(identifier: .gregorian).dateComponents([.day], from: x, to: y).day ?? 0
    }

    private static func state() -> (pr: [String: Any], def: [String: Any], len: Int, n: Int)? {
        guard let pr = Diary.shared.data["programm"] as? [String: Any], let id = pr["id"] as? String, let def = defs[id],
              let start = pr["start"] as? String, start.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil else { return nil }
        let len = (def["tage"] as? [Any] ?? []).count
        return (pr, def, len, dayDiff(start, Diary.todayKey()) + 1)
    }

    private static func save(_ pr: [String: Any]) {
        var p = pr
        p["_t"] = Date().timeIntervalSince1970 * 1000
        Diary.shared.setTop("programm", p)
        Diary.shared.changed()
    }

    private static func tag(_ def: [String: Any], _ i: Int) -> [String: Any] {
        let t = def["tage"] as? [[String: Any]] ?? []
        return t.indices.contains(i) ? t[i] : [:]
    }

    /// Für die Startseite
    static func info() -> Any {
        guard let st = state() else { return NSNull() }
        let titel = st.def["titel"] ?? ""
        if st.n < 1 { return ["titel": titel, "bald": true] }
        if st.n > st.len { return st.pr["gesehen"] as? Bool == true ? NSNull() : ["titel": titel, "fertig": true] }
        let done = st.pr["done"] as? [String: Any] ?? [:]
        return ["titel": titel, "tag": tag(st.def, st.n - 1)["t"] ?? "", "erledigt": done[String(st.n)] != nil, "n": st.n, "len": st.len]
    }

    private static func frueher(_ pr: [String: Any], abgebrochen: Bool) {
        var list = Diary.shared.data["programmeFrueher"] as? [Any] ?? []
        var e: [String: Any] = ["id": pr["id"] ?? "", "start": pr["start"] ?? "", "done": (pr["done"] as? [String: Any] ?? [:]).count]
        if abgebrochen { e["abgebrochen"] = Diary.todayKey() }
        list.append(e)
        Diary.shared.setTop("programmeFrueher", list)
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) -> Any? {
        guard page == "programm.html" else { return nil }
        let a = arg as? [String: Any] ?? [:]
        switch cmd {
        case "beginnen":
            guard let id = a["id"] as? String, defs[id] != nil else { return nil }
            var t = Date()
            if a["morgen"] as? Bool == true { t = Calendar(identifier: .gregorian).date(byAdding: .day, value: 1, to: t)! }
            if let pr = Diary.shared.data["programm"] as? [String: Any], pr["start"] != nil { frueher(pr, abgebrochen: false) }
            save(["id": id, "start": Diary.todayKey(t), "done": [String: Any]()])
            return true
        case "beenden":
            if let pr = Diary.shared.data["programm"] as? [String: Any] {
                frueher(pr, abgebrochen: true)
                Diary.shared.setTop("programm", nil)
                Diary.shared.changed()
            }
            return true
        case "tagebuch":
            Navigation.shared.closePages()
            Navigation.shared.openJournal()
            return true
        case "liste":
            return defs.map { id, d in ["id": id, "titel": d["titel"] ?? "", "untertitel": d["untertitel"] ?? "", "text": d["text"] ?? "",
                                        "tage": (d["tage"] as? [Any] ?? []).count] as [String: Any] }
        case "stand":
            guard let st = state() else { return ["aktiv": false, "frueher": Diary.shared.data["programmeFrueher"] ?? [Any]()] as [String: Any] }
            var pr = st.pr
            let heute: Int? = st.n >= 1 && st.n <= st.len ? st.n : nil
            if st.n > st.len && pr["gesehen"] as? Bool != true { pr["gesehen"] = true; save(pr) }
            let done = pr["done"] as? [String: Any] ?? [:]
            let tage = (0..<st.len).map { i -> [String: Any] in
                ["n": i + 1, "titel": i + 1 <= min(st.n, st.len) ? (tag(st.def, i)["t"] ?? NSNull()) : NSNull(),
                 "done": done[String(i + 1)] != nil, "vorbei": i + 1 < st.n]
            }
            var abschnitt = ""
            for x in st.def["abschnitte"] as? [[Any]] ?? [] {
                if let ab = (x.first as? NSNumber)?.intValue, (heute ?? st.len) >= ab, x.count > 1 { abschnitt = x[1] as? String ?? "" }
            }
            let aufgabe = heute.map { ((pr["aufgabe"] as? [String: Any])?[String($0)] as? Bool) ?? false } ?? false
            return ["aktiv": true, "id": pr["id"] ?? "", "titel": st.def["titel"] ?? "", "untertitel": st.def["untertitel"] ?? "",
                    "start": pr["start"] ?? "", "len": st.len, "n": st.n, "abschnitt": abschnitt,
                    "heute": heute.map { tag(st.def, $0 - 1) as Any } ?? NSNull(), "aufgabe": aufgabe, "tage": tage,
                    "fertig": st.n > st.len || (st.n == st.len && done[String(st.len)] != nil), "erledigt": done.count] as [String: Any]
        case "erledigt", "aufgabe":
            guard let st = state(), st.n >= 1, st.n <= st.len else { return false }
            var pr = st.pr
            if cmd == "erledigt" {
                var d = pr["done"] as? [String: Any] ?? [:]
                d[String(st.n)] = Date().timeIntervalSince1970 * 1000
                pr["done"] = d
            } else {
                var d = pr["aufgabe"] as? [String: Any] ?? [:]
                d[String(st.n)] = (arg as? Bool) ?? false
                pr["aufgabe"] = d
            }
            save(pr)
            return true
        default:
            return nil
        }
    }
}
