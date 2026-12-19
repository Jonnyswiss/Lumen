import Foundation

/// Pläne (z. B. 90 Tage «Freiheit») und Wege durchs Kirchenjahr (Advent, Fastenzeit), wie Mac 1.77.
/// Mehrere Pläne gleichzeitig in tagebuch.json unter «plaene» (alter Einzelplan «programm» wird übernommen).
@MainActor
enum Program {
    private static func json(_ name: String) -> [String: Any] {
        guard let d = Web.text(name).data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return o
    }
    private static let katholisch: [String: Any] = json("programme.json")
    private static let wegeKatholisch: [String: Any] = json("kirchenweg.json")
    private static let wegeAr: [String: Any] = json("wege-ausrichtung.json")
    private static var cache: [String: [String: [String: Any]]] = [:]

    /// Ausrichtung (christlich/ohne) ersetzt katholische Tage, wie arUeberlagern am Mac
    private static func ueberlagern(_ name: String, _ def0: Any?, _ ar: String) -> [String: Any]? {
        guard let def = def0 as? [String: Any] else { return nil }
        if ar == "katholisch" { return def }
        let o = wegeAr[name] as? [String: Any] ?? [:], c = o["christlich"] as? [String: Any] ?? [:]
        var x = def
        for (k, v) in c where k != "tage" { x[k] = v }
        let ct = c["tage"] as? [String: Any] ?? [:]
        var tage = (def["tage"] as? [[String: Any]] ?? []).enumerated().map { i, t -> [String: Any] in
            var y = t; for (k, v) in ct[String(i + 1)] as? [String: Any] ?? [:] { y[k] = v }; return y
        }
        x.removeValue(forKey: "fest")
        if ar == "ohne" {
            for (k, v) in o["ohne"] as? [String: Any] ?? [:] where k != "tage" { x[k] = v }
            tage = tage.map { var y = $0; y["g"] = "Nimm dir eine Minute Stille. Atme ruhig, lies das Wort von heute noch einmal und denk an deine Frage."; y["stille"] = true; return y }
        }
        x["tage"] = tage
        return x
    }
    private static func defs() -> [String: [String: Any]] {
        let ar = Look.ausrichtung
        if let c = cache[ar] { return c }
        var d: [String: Any] = [:]
        for (id, def) in katholisch { d[id] = ueberlagern(id, def, ar) }
        let fertig = d.compactMapValues { $0 as? [String: Any] }
        cache[ar] = fertig
        return fertig
    }
    private static var glaube: Bool { AppStore.shared.settings.modus == "glaube" }

    private static func dayDiff(_ a: String, _ b: String) -> Int {
        guard let x = Diary.noon(a), let y = Diary.noon(b) else { return 0 }
        return Calendar(identifier: .gregorian).dateComponents([.day], from: x, to: y).day ?? 0
    }
    static func plaeneVon(_ x: [String: Any]) -> [String: Any] {
        if let p = x["plaene"] as? [String: Any] { return p }
        if let p = x["programm"] as? [String: Any], let id = p["id"] as? String { return [id: p] }
        return [:]
    }
    private static func plaene() -> [String: Any] {
        let d = Diary.shared.data
        if d["plaene"] == nil { Diary.shared.setTop("plaene", plaeneVon(d)); Diary.shared.setTop("programm", nil) }
        return Diary.shared.data["plaene"] as? [String: Any] ?? [:]
    }
    private static func setPlan(_ id: String, _ pr: [String: Any]) {
        var p = plaene(); var x = pr
        x["_t"] = Date().timeIntervalSince1970 * 1000
        p[id] = x
        Diary.shared.setTop("plaene", p)
        Diary.shared.changed()
    }
    private static func tage(_ def: [String: Any]) -> [[String: Any]] { def["tage"] as? [[String: Any]] ?? [] }

    private static func state(_ id: String) -> (pr: [String: Any], def: [String: Any], len: Int, n: Int)? {
        guard let pr = plaene()[id] as? [String: Any], pr["beendet"] as? Bool != true, let def = defs()[id],
              let start = pr["start"] as? String, start.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil else { return nil }
        return (pr, def, tage(def).count, dayDiff(start, Diary.todayKey()) + 1)
    }
    private static func info(_ id: String) -> [String: Any]? {
        guard let st = state(id) else { return nil }
        let titel = st.def["titel"] ?? ""
        if st.n < 1 { return ["id": id, "titel": titel, "bald": true] }
        if st.n > st.len { return st.pr["gesehen"] as? Bool == true ? nil : ["id": id, "titel": titel, "fertig": true] }
        let done = st.pr["done"] as? [String: Any] ?? [:]
        return ["id": id, "titel": titel, "tag": tage(st.def)[st.n - 1]["t"] ?? "", "erledigt": done[String(st.n)] != nil, "n": st.n, "len": st.len]
    }

    // MARK: Wege durchs Kirchenjahr

    struct Weg { let id: String, titel: Any, untertitel: Any, n: Int, len: Int, tag: [String: Any] }
    static func kirchenweg(_ d: Date = Date()) -> Weg? {
        let ar = Look.ausrichtung
        let cal = Calendar(identifier: .gregorian)
        let y = cal.component(.year, from: d), mo = cal.component(.month, from: d), day = cal.component(.day, from: d)
        let t = cal.startOfDay(for: d)
        func datum(_ yy: Int, _ m: Int, _ dd: Int) -> Date { cal.date(from: DateComponents(year: yy, month: m, day: dd))! }
        func tageZw(_ a: Date, _ b: Date) -> Int { Int(((b.timeIntervalSince(a)) / 86400).rounded()) }
        let w24 = cal.component(.weekday, from: datum(y, 12, 24)) - 1
        let adv1 = datum(y, 12, 24 - (w24 == 0 ? 7 : w24) - 21)
        if let A = ueberlagern("advent", wegeKatholisch["advent"], ar), t >= adv1, t <= datum(y, 12, 24) {
            let i = mo == 12 && day >= 17 ? 20 + day - 17 : min(19, tageZw(adv1, t))
            let tg = tage(A)
            guard tg.indices.contains(i) else { return nil }
            return Weg(id: "advent-\(y)", titel: A["titel"] ?? "", untertitel: A["untertitel"] ?? "", n: tageZw(adv1, t) + 1, len: tageZw(adv1, datum(y, 12, 24)) + 1, tag: tg[i])
        }
        if let F = ueberlagern("fasten", wegeKatholisch["fasten"], ar) {
            let a = y % 19, b = y / 100, c = y % 100, dd = b / 4, e = b % 4, f = (b + 8) / 25, g = (b - f + 1) / 3
            let h = (19 * a + b - dd - g + 15) % 30, i2 = c / 4, k = c % 4, l = (32 + 2 * e + 2 * i2 - h - k) % 7, m = (a + 11 * h + 22 * l) / 451
            let ostern = datum(y, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1)
            let asche = cal.date(byAdding: .day, value: -46, to: ostern)!
            let o = tageZw(asche, t)
            if o >= 0 && o < 46 {
                let md = "\(mo)-\(day)", fest = o < 39 ? (F["fest"] as? [String: Any])?[md] as? [String: Any] : nil
                let tg = tage(F)
                guard let tag = fest ?? (tg.indices.contains(o) ? tg[o] : nil) else { return nil }
                return Weg(id: "fasten-\(y)", titel: F["titel"] ?? "", untertitel: F["untertitel"] ?? "", n: o + 1, len: 46, tag: tag)
            }
        }
        return nil
    }
    private static func zeitwegLaeuft(_ k: Weg?) -> Bool {
        guard let k else { return false }
        return (Diary.shared.data["zeitwegAus"] as? [String: Any])?[k.id] == nil
    }
    private static func zeitweg(_ f: String, _ id: String) -> [String: Any] { ((Diary.shared.data[f] as? [String: Any])?[id] as? [String: Any]) ?? [:] }
    private static func setZeitweg(_ f: String, _ id: String, _ n: Int, _ v: Any) {
        var all = Diary.shared.data[f] as? [String: Any] ?? [:]
        var x = all[id] as? [String: Any] ?? [:]
        x[String(n)] = v; all[id] = x
        Diary.shared.setTop(f, all); Diary.shared.changed()
    }

    /// Für die Startseite: alle laufenden Pläne und der Weg der Zeit
    static func alleInfos() -> [[String: Any]] {
        var out = plaene().keys.sorted().filter { !(glaube && $0 == "reinheit") }.compactMap { info($0) }
        if let k = kirchenweg(), zeitwegLaeuft(k) {
            out.append(["id": k.id, "saison": true, "titel": k.titel, "tag": k.tag["t"] ?? "", "erledigt": zeitweg("zeitweg", k.id)[String(k.n)] != nil, "n": k.n, "len": k.len])
        }
        return out
    }

    private static func frueher(_ pr: [String: Any], abgebrochen: Bool = false) {
        var list = Diary.shared.data["programmeFrueher"] as? [Any] ?? []
        var e: [String: Any] = ["id": pr["id"] ?? "", "start": pr["start"] ?? "", "done": (pr["done"] as? [String: Any] ?? [:]).count]
        if abgebrochen { e["abgebrochen"] = Diary.todayKey() }
        list.append(e)
        Diary.shared.setTop("programmeFrueher", list)
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) -> Any? {
        guard page == "programm.html" else { return nil }
        let a = arg as? [String: Any] ?? [:]
        let id = arg is [String: Any] ? "\(a["id"] ?? "")" : (arg as? String ?? "")
        let k = kirchenweg(), istSaison = k != nil && id == k!.id
        switch cmd {
        case "tagebuch":
            Navigation.shared.closePages(); Navigation.shared.openJournal(); return true
        case "liste":
            var l: [[String: Any]] = defs().keys.sorted().filter { !(glaube && $0 == "reinheit") }.map { i in
                let d = defs()[i]!
                return ["id": i, "titel": d["titel"] ?? "", "untertitel": d["untertitel"] ?? "", "text": d["text"] ?? "", "tage": tage(d).count, "laeuft": state(i) != nil]
            }
            if let k {
                let text = Look.ausrichtung == "ohne"
                    ? "Ein Weg durch diese Zeit des Jahres: jeden Tag ein Wort aus der Bibel, ein Impuls, eine kleine Aufgabe und ein Moment der Stille. Er läuft neben deinen anderen Plänen."
                    : "Ein Weg durch diese Zeit des Kirchenjahres: jeden Tag ein Bibelwort, ein Impuls, eine kleine Aufgabe und ein Gebet. Er läuft neben deinen anderen Plänen."
                l.insert(["id": k.id, "saison": true, "titel": k.titel, "untertitel": k.untertitel, "text": text, "tage": k.len, "laeuft": zeitwegLaeuft(k)], at: 0)
            }
            return l
        case "plaene":
            var out: [[String: Any]] = plaene().keys.sorted().compactMap { i in
                info(i) ?? (state(i) != nil ? ["id": i, "titel": defs()[i]?["titel"] ?? "", "fertig": true] : nil)
            }
            if let k, zeitwegLaeuft(k) {
                out.append(["id": k.id, "saison": true, "titel": k.titel, "n": k.n, "len": k.len, "erledigt": zeitweg("zeitweg", k.id)[String(k.n)] != nil])
            }
            return out
        case "beginnen":
            if istSaison {
                var aus = Diary.shared.data["zeitwegAus"] as? [String: Any] ?? [:]
                aus.removeValue(forKey: id); Diary.shared.setTop("zeitwegAus", aus); Diary.shared.changed(); return true
            }
            guard let def = defs()[id] else { return false }
            let len = tage(def).count
            if let st = state(id) { frueher(st.pr) }
            let tag = max(1, min(len, (a["tag"] as? NSNumber)?.intValue ?? Int("\(a["tag"] ?? "")") ?? 1))
            let cal = Calendar(identifier: .gregorian)
            var t = Date()
            if a["morgen"] as? Bool == true { t = cal.date(byAdding: .day, value: 1, to: t)! }
            if tag > 1 { t = cal.date(byAdding: .day, value: -(tag - 1), to: t)! }
            var pr: [String: Any] = ["id": id, "start": Diary.todayKey(t), "done": [String: Any]()]
            if tag > 1 { pr["ab"] = tag }
            setPlan(id, pr); return true
        case "beenden":
            if istSaison {
                var aus = Diary.shared.data["zeitwegAus"] as? [String: Any] ?? [:]
                aus[id] = true; Diary.shared.setTop("zeitwegAus", aus); Diary.shared.changed(); return true
            }
            guard let st = state(id) else { return false }
            if st.n <= st.len { frueher(st.pr, abgebrochen: true) } else if st.pr["gesehen"] as? Bool != true { frueher(st.pr) }
            setPlan(id, ["id": id, "beendet": true]); return true
        case "stand":
            if istSaison, let k {
                guard zeitwegLaeuft(k) else { return ["aktiv": false] }
                let z = zeitweg("zeitweg", k.id), cal = Calendar(identifier: .gregorian)
                let t0 = cal.date(byAdding: .day, value: -(k.n - 1), to: Date())!
                let tg: [[String: Any]] = (0..<k.len).map { i in
                    let d = cal.date(byAdding: .day, value: i, to: t0)!
                    let kk = i < k.n ? kirchenweg(d) : nil
                    return ["n": i + 1, "titel": kk?.tag["t"] ?? NSNull(), "done": z[String(i + 1)] != nil, "vorbei": i + 1 < k.n]
                }
                return ["aktiv": true, "saison": true, "id": k.id, "titel": k.titel, "untertitel": k.untertitel, "start": Diary.todayKey(t0), "len": k.len, "n": k.n,
                        "abschnitt": "", "heute": k.tag, "aufgabe": zeitweg("zeitwegAufgabe", k.id)[String(k.n)] as? Bool ?? false, "tage": tg, "fertig": false, "erledigt": z.count]
            }
            guard let st = state(id) else { return ["aktiv": false, "frueher": Diary.shared.data["programmeFrueher"] ?? [Any]()] }
            let heute: Int? = st.n >= 1 && st.n <= st.len ? st.n : nil
            if st.n > st.len && st.pr["gesehen"] as? Bool != true { var pr = st.pr; pr["gesehen"] = true; setPlan(id, pr) }
            let done = st.pr["done"] as? [String: Any] ?? [:], ab = (st.pr["ab"] as? NSNumber)?.intValue ?? 1
            let tg: [[String: Any]] = tage(st.def).enumerated().map { i, x in
                ["n": i + 1, "titel": i + 1 <= min(st.n, st.len) ? (x["t"] ?? NSNull()) as Any : NSNull() as Any, "done": done[String(i + 1)] != nil, "vorbei": i + 1 < st.n, "ausgelassen": i + 1 < ab]
            }
            var abschnitt = ""
            for e in st.def["abschnitte"] as? [[Any]] ?? [] {
                if let n = (e.first as? NSNumber)?.intValue, (heute ?? st.len) >= n, e.count > 1 { abschnitt = "\(e[1])" }
            }
            let aufg = st.pr["aufgabe"] as? [String: Any] ?? [:]
            return ["aktiv": true, "id": id, "titel": st.def["titel"] ?? "", "untertitel": st.def["untertitel"] ?? "", "start": st.pr["start"] ?? "", "len": st.len, "n": st.n,
                    "abschnitt": abschnitt, "heute": heute.map { tage(st.def)[$0 - 1] as Any } ?? NSNull(), "aufgabe": heute.flatMap { aufg[String($0)] as? Bool } ?? false,
                    "tage": tg, "fertig": st.n > st.len || (st.n == st.len && done[String(st.len)] != nil), "erledigt": done.count]
        case "erledigt", "aufgabe", "tagSetzen":
            if istSaison, let k {
                guard zeitwegLaeuft(k) else { return false }
                if cmd == "erledigt" { setZeitweg("zeitweg", k.id, k.n, Date().timeIntervalSince1970 * 1000); return true }
                if cmd == "aufgabe" { setZeitweg("zeitwegAufgabe", k.id, k.n, a["wert"] as? Bool ?? false); return true }
                return false
            }
            guard let st = state(id) else { return false }
            var pr = st.pr
            if cmd == "tagSetzen" {
                let tag = max(1, min(st.len, (a["tag"] as? NSNumber)?.intValue ?? Int("\(a["tag"] ?? "")") ?? 1))
                pr["start"] = Diary.todayKey(Calendar(identifier: .gregorian).date(byAdding: .day, value: -(tag - 1), to: Date())!)
                pr["ab"] = min((pr["ab"] as? NSNumber)?.intValue ?? tag, tag)
                var done = pr["done"] as? [String: Any] ?? [:]
                for x in done.keys where (Int(x) ?? 0) > tag { done.removeValue(forKey: x) }
                pr["done"] = done
                setPlan(id, pr); return true
            }
            guard st.n >= 1, st.n <= st.len else { return false }
            let key = cmd == "erledigt" ? "done" : "aufgabe"
            var m = pr[key] as? [String: Any] ?? [:]
            m[String(st.n)] = cmd == "erledigt" ? Date().timeIntervalSince1970 * 1000 : (a["wert"] as? Bool ?? false)
            pr[key] = m
            setPlan(id, pr); return true
        default:
            return nil
        }
    }
}
