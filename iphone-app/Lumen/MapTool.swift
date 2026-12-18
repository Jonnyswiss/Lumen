import Foundation

/// Karte als eigenes Werkzeug (wie Mac 1.26): OpenStreetMap-Suche (Nominatim), Routen (FOSSGIS-OSRM),
/// ÖV-Fahrplan (transport.opendata.ch). Anstössige Orte werden aus der Suche gefiltert.
@MainActor
enum MapTool {
    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("karte.json")
    }()
    private static var k: [String: Any] = {
        guard let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return o
    }()
    private static func save() { if let d = try? JSONSerialization.data(withJSONObject: k) { try? d.write(to: file, options: .atomic) } }

    private static let modes = ["fuss": "routed-foot", "velo": "routed-bike", "auto": "routed-car"]
    private static let bad = try! NSRegularExpression(pattern: "\\b(sex|erotik|erotic|bordell|brothel|laufhaus|nachtclub|night ?club|strip|swinger|escort|cabaret|kontaktbar|sauna ?club|fkk|adult|love ?hotel|porn)", options: .caseInsensitive)
    private static let badTypes = ["brothel", "stripclub", "swingerclub", "erotic", "love_hotel", "nightclub"]

    private static func isBad(_ x: [String: Any]) -> Bool {
        let t = "\(x["display_name"] as? String ?? "") \(x["name"] as? String ?? "")"
        return bad.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)) != nil || badTypes.contains(x["type"] as? String ?? "")
    }
    private static func point(_ v: Any?) -> (lat: Double, lon: Double)? {
        guard let p = v as? [String: Any], let lat = (p["lat"] as? NSNumber)?.doubleValue, let lon = (p["lon"] as? NSNumber)?.doubleValue,
              lat.isFinite, lon.isFinite, abs(lat) <= 90, abs(lon) <= 180 else { return nil }
        return (lat, lon)
    }
    private static func name(_ r: [String: Any]) -> [String: Any] {
        let a = r["address"] as? [String: Any] ?? [:]
        let road = (a["road"] ?? a["pedestrian"]) as? String
        let disp = (r["display_name"] as? String ?? "").components(separatedBy: ",").first ?? ""
        let nm = (r["name"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? road ?? disp
        let strasse = [road, a["house_number"] as? String].compactMap { $0 }.joined(separator: " ")
        let ort = [a["postcode"] as? String, (a["city"] ?? a["town"] ?? a["village"] ?? a["municipality"]) as? String].compactMap { $0 }.joined(separator: " ")
        let adresse = [strasse != nm ? strasse : "", ort, a["country"] as? String ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
        return ["name": nm, "adresse": adresse, "art": (r["type"] ?? r["category"]) as? String ?? ""]
    }
    private static func num(_ v: Any?) -> Double { (v as? NSNumber)?.doubleValue ?? Double(v as? String ?? "") ?? 0 }

    static func handle(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page == "karte.html" else { return nil }
        let a = arg as? [String: Any] ?? [:]
        switch cmd {
        case "start":
            return ["ansicht": k["ansicht"] ?? NSNull(), "ort": Weather.place ?? NSNull(), "zuletzt": k["zuletzt"] ?? [Any](), "ebene": k["ebene"] ?? "karte"]
        case "merken":
            if let v = point(a["ansicht"]) {
                let z = min(19, max(2, num((a["ansicht"] as? [String: Any])?["z"]).nonZero ?? 12))
                k["ansicht"] = ["lat": v.lat, "lon": v.lon, "z": z]
            }
            if let e = a["ebene"] as? String, e == "luft" || e == "karte" { k["ebene"] = e }
            save()
            return true
        case "zuletzt":
            guard let p = point(arg) else { return nil }
            let nm = String((a["name"] as? String ?? "").prefix(100))
            let old = (k["zuletzt"] as? [[String: Any]] ?? []).filter { $0["name"] as? String != nm }
            k["zuletzt"] = Array(([["name": nm, "adresse": String((a["adresse"] as? String ?? "").prefix(160)), "lat": p.lat, "lon": p.lon]] + old).prefix(8))
            save()
            return true
        case "vergessen":
            k["zuletzt"] = [Any]()
            save()
            return true
        case "suche":
            guard let q = (a["q"] as? String)?.trimmingCharacters(in: .whitespaces), !q.isEmpty,
                  let enc = String(q.prefix(120)).addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return nil }
            var u = "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&accept-language=de&q=" + enc
            if let n = point(a["nahe"]) { u += "&viewbox=\(n.lon - 0.6),\(n.lat + 0.4),\(n.lon + 0.6),\(n.lat - 0.4)" }
            guard let r = try? await Weather.fetchJSON(u) as? [[String: Any]] else { return ["fehler": true] }
            return r.filter { !isBad($0) }.map { x -> [String: Any] in
                var o = name(x)
                o["lat"] = num(x["lat"]); o["lon"] = num(x["lon"]); o["bbox"] = x["boundingbox"] ?? NSNull()
                return o
            }
        case "wo":
            guard let p = point(arg) else { return nil }
            let fallback: [String: Any] = ["name": "Gewählter Ort", "adresse": "", "lat": p.lat, "lon": p.lon]
            guard let r = try? await Weather.fetchJSON(String(format: "https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=de&lat=%.5f&lon=%.5f", p.lat, p.lon)) as? [String: Any],
                  !isBad(r) else { return fallback }
            var o = name(r)
            o["lat"] = p.lat; o["lon"] = p.lon
            return o
        case "route":
            guard let mode = modes[a["art"] as? String ?? ""], let v = point(a["von"]), let n = point(a["nach"]) else { return nil }
            let u = String(format: "https://routing.openstreetmap.de/%@/route/v1/driving/%.6f,%.6f;%.6f,%.6f?overview=full&geometries=geojson&steps=true&alternatives=false",
                           mode, v.lon, v.lat, n.lon, n.lat)
            guard let r = try? await Weather.fetchJSON(u) as? [String: Any] else {
                return ["fehler": "Die Route konnte nicht berechnet werden. Bist du mit dem Internet verbunden?"]
            }
            guard let rt = (r["routes"] as? [[String: Any]])?.first else { return ["fehler": "Keine Route gefunden."] }
            let steps = ((rt["legs"] as? [[String: Any]])?.first?["steps"] as? [[String: Any]] ?? []).map { st -> [String: Any] in
                let m = st["maneuver"] as? [String: Any] ?? [:]
                return ["typ": m["type"] ?? "", "richtung": m["modifier"] ?? "", "name": st["name"] ?? "", "ref": st["ref"] ?? "",
                        "m": Int(num(st["distance"]).rounded()), "s": Int(num(st["duration"]).rounded()), "exit": m["exit"] ?? 0,
                        "ort": ((m["location"] as? [NSNumber]).map { $0.count == 2 ? [$0[1], $0[0]] : [] } ?? [])]
            }
            let coords = ((rt["geometry"] as? [String: Any])?["coordinates"] as? [[Double]] ?? []).map { [$0[1], $0[0]] }
            return ["m": Int(num(rt["distance"]).rounded()), "s": Int(num(rt["duration"]).rounded()), "linie": coords, "schritte": steps]
        case "oev":
            guard let v = point(a["von"]), let n = point(a["nach"]) else { return nil }
            func station(_ p: (lat: Double, lon: Double)) async -> (id: String, name: String)? {
                guard let r = try? await Weather.fetchJSON(String(format: "https://transport.opendata.ch/v1/locations?type=station&x=%.5f&y=%.5f", p.lat, p.lon)) as? [String: Any],
                      let st = (r["stations"] as? [[String: Any]])?.first(where: { ($0["id"] as? String).map { !$0.isEmpty } ?? false }) else { return nil }
                return (st["id"] as? String ?? "", st["name"] as? String ?? "")
            }
            guard let sa = await station(v), let sb = await station(n) else {
                return ["fehler": "Für diese Orte gibt es keine Haltestelle. Der ÖV-Fahrplan gilt für die Schweiz."]
            }
            let q = { (s: String) in s.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? s }
            var u = "https://transport.opendata.ch/v1/connections?limit=5&from=\(q(sa.id))&to=\(q(sb.id))"
            if let d = a["datum"] as? String, d.range(of: "^\\d{4}-\\d\\d-\\d\\d$", options: .regularExpression) != nil { u += "&date=" + d }
            if let t = a["zeit"] as? String, t.range(of: "^\\d\\d:\\d\\d$", options: .regularExpression) != nil {
                u += "&time=" + t + (a["ankunft"] as? Bool == true ? "&isArrivalTime=1" : "")
            }
            guard let r = try? await Weather.fetchJSON(u) as? [String: Any] else { return ["fehler": "Der Fahrplan ist gerade nicht erreichbar."] }
            let tt = { (v: Any?) -> String in
                guard let s = v as? String, s.count >= 16 else { return "" }
                return String(s.dropFirst(11).prefix(5))
            }
            let conns = (r["connections"] as? [[String: Any]] ?? []).map { c -> [String: Any] in
                let from = c["from"] as? [String: Any] ?? [:], to = c["to"] as? [String: Any] ?? [:]
                let teile = (c["sections"] as? [[String: Any]] ?? []).map { x -> [String: Any] in
                    let dep = x["departure"] as? [String: Any] ?? [:], arr = x["arrival"] as? [String: Any] ?? [:]
                    let arrName = (arr["station"] as? [String: Any])?["name"] ?? ""
                    if let j = x["journey"] as? [String: Any] {
                        let linie = [j["category"] as? String, j["number"] as? String].compactMap { $0 }.joined(separator: " ").trimmingCharacters(in: .whitespaces)
                        return ["linie": linie.isEmpty ? (j["name"] ?? "") : linie, "richtung": j["to"] ?? "",
                                "von": (dep["station"] as? [String: Any])?["name"] ?? "", "ab": tt(dep["departure"]), "gleis": dep["platform"] as? String ?? "",
                                "nach": arrName, "an": tt(arr["arrival"])]
                    }
                    let walk = (x["walk"] as? [String: Any])?["duration"] as? NSNumber
                    return ["fuss": true, "min": walk.map { Int(($0.doubleValue / 60).rounded()) as Any } ?? NSNull(), "nach": arrName]
                }
                return ["ab": tt(from["departure"]), "an": tt(to["arrival"]), "dauer": c["duration"] ?? "", "umst": c["transfers"] ?? 0,
                        "gleis": from["platform"] as? String ?? "", "teile": teile]
            }
            return ["von": sa.name, "nach": sb.name, "verbindungen": conns]
        case "pos":
            return await Locator.current()
        default:
            return nil
        }
    }
}

private extension Double {
    var nonZero: Double? { self == 0 ? nil : self }
}
