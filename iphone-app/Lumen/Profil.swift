import Foundation
import LocalAuthentication
import Security

/// «Mein Profil» wie am Mac (lib/profil.js): Name, Adresse, Kontakt, Zahlungsangaben und eigenes Profilbild.
/// Alles verschlüsselt (AES-GCM, Schlüssel im Schlüsselbund nur auf diesem iPhone), verlässt das Gerät nie.
/// Die Kartenprüfnummer (CVC) wird absichtlich nie gespeichert.
@MainActor
enum Profil {
    static let adresseFelder = ["given-name", "family-name", "street-address", "address-line2", "postal-code", "address-level2", "country", "email", "tel"]
    static let zahlungFelder = ["kontoinhaber", "iban", "cc-name", "cc-number", "cc-exp-month", "cc-exp-year"]
    private static var zahlungOffenBis = Date.distantPast

    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("profil.json")
    }()

    private static var key: Bool { Tresor.bereit }
    private static func enc(_ o: Any) -> String? {
        guard let d = try? JSONSerialization.data(withJSONObject: o) else { return nil }
        return Tresor.verschluesseln(d)?.base64EncodedString()
    }
    private static func dec(_ s: Any?) -> [String: Any] {
        guard let s = s as? String, let d = Data(base64Encoded: s), let p = Tresor.entschluesseln(d),
              let o = try? JSONSerialization.jsonObject(with: p) as? [String: Any] else { return [:] }
        return o
    }
    private static func raw() -> [String: Any] {
        guard let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return o
    }
    private static func write(_ d: [String: Any]) -> Bool {
        guard let data = try? JSONSerialization.data(withJSONObject: d) else { return false }
        return (try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
    }

    // MARK: Lesen

    static var adresse: [String: Any] { dec(raw()["a"]) }
    static var zahlung: [String: Any] { dec(raw()["z"]) }
    static var foto: String { dec(raw()["f"])["url"] as? String ?? "" }
    static var vorname: String { String((adresse["given-name"] as? String ?? "").split(separator: " ").first ?? "") }

    private static func maskiert() -> [String: Any] {
        let z = zahlung
        let iban = (z["iban"] as? String ?? "").replacingOccurrences(of: " ", with: "")
        let karte = z["cc-number"] as? String ?? ""
        let monat = z["cc-exp-month"] as? String ?? "", jahr = z["cc-exp-year"] as? String ?? ""
        return ["kontoinhaber": z["kontoinhaber"] ?? "", "iban": iban.count > 8 ? "\(iban.prefix(4)) •••• •••• \(iban.suffix(4))" : iban,
                "cc-name": z["cc-name"] ?? "", "cc-number": karte.isEmpty ? "" : "•••• \(karte.suffix(4))",
                "ablauf": monat.isEmpty ? "" : "\(monat)/\(jahr.suffix(2))"]
    }

    // MARK: Prüfen und säubern (wie pick() am Mac)

    private static func pick(_ o: [String: Any], _ keys: [String]) -> [String: String] {
        var r: [String: String] = [:]
        for k in keys {
            var v = String((o[k] as? String ?? "").replacingOccurrences(of: "[\\u0000-\\u001f<>]", with: " ", options: .regularExpression)
                .trimmingCharacters(in: .whitespaces).prefix(120))
            switch k {
            case "iban":
                let z = v.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
                v = stride(from: 0, to: z.count, by: 4).map { i -> String in
                    let a = z.index(z.startIndex, offsetBy: i), b = z.index(a, offsetBy: min(4, z.count - i))
                    return String(z[a..<b])
                }.joined(separator: " ")
            case "cc-number": v = String(v.filter(\.isNumber).prefix(19))
            case "cc-exp-month": let z = String(v.filter(\.isNumber).prefix(2)); v = z.count == 1 ? "0" + z : z
            case "cc-exp-year": var z = v.filter(\.isNumber); if z.count == 2 { z = "20" + z }; v = String(z.prefix(4))
            default: break
            }
            if !v.isEmpty { r[k] = v }
        }
        return r
    }

    // MARK: Brücke

    static func handle(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        // Kopf für «Mehr» (Profilbild oben rechts) – ohne die geschützten Angaben
        if cmd == "kopf" && ["mehr.html", "start.html"].contains(page) {
            if Privat.shared.gesperrt("profil") { return ["bild": NSNull(), "name": ""] }
            return ["bild": foto.isEmpty ? NSNull() as Any : foto as Any, "name": vorname]
        }
        guard page == "profil.html", !Privat.shared.gesperrt("profil") else { return nil }
        switch cmd {
        case "get":
            let a = adresse, z = zahlung
            return ["ok": key, "adresse": a, "zahlung": maskiert(), "hat": ["adresse": !a.isEmpty, "zahlung": !z.isEmpty], "foto": foto]
        case "adresse":
            guard let o = arg as? [String: Any], let e = enc(pick(o, adresseFelder)) else { return false }
            var d = raw(); d["a"] = e; d["u"] = Date().timeIntervalSince1970 * 1000
            return geaendert(write(d))
        case "foto":
            if let s = arg as? String, s.isEmpty {
                var d = raw(); d.removeValue(forKey: "f")
                return geaendert(write(d))
            }
            guard let s = arg as? String, s.count <= 1_500_000,
                  s.range(of: "^data:image/jpeg;base64,[A-Za-z0-9+/=]+$", options: .regularExpression) != nil else { return false }
            // Das Profilbild geht immer durch den Bildfilter, auch wenn er gerade aus ist (wie am Mac)
            let r = await Classifier.shared.classify(src: "", dataUrl: s)
            guard r["ok"] as? Bool == true, let sc = r["scores"] as? [String: Any], !Verdict.isBad(sc, strict: true) else { return "gesperrt" }
            guard let e = enc(["url": s]) else { return false }
            var d = raw(); d["f"] = e; d["u"] = Date().timeIntervalSince1970 * 1000
            return geaendert(write(d))
        case "zahlungZeigen":
            guard await bestaetigt("deine Zahlungsangaben anzeigen") else { return nil }
            return zahlung
        case "zahlung":
            guard Date() < zahlungOffenBis || (Privat.shared.offen && Privat.shared.geschuetzt("profil")),
                  let o = arg as? [String: Any], let e = enc(pick(o, zahlungFelder)) else { return false }
            var d = raw(); d["z"] = e; d["u"] = Date().timeIntervalSince1970 * 1000
            return write(d)
        case "loeschen":
            var d = raw()
            switch arg as? String {
            case "zahlung": d.removeValue(forKey: "z")
            case "adresse": d.removeValue(forKey: "a")
            default: d.removeValue(forKey: "a"); d.removeValue(forKey: "z"); d.removeValue(forKey: "f")
            }
            return geaendert(write(d))
        default: return nil
        }
    }

    private static func geaendert(_ ok: Bool) -> Bool {
        if ok { Navigation.shared.mehrPage.run("typeof profil === 'function' && profil()") }
        return ok
    }

    /// Zahlungsangaben nur nach Face ID oder iPhone-Code (5 Minuten gültig), ausser der Bereich ist schon offen
    private static func bestaetigt(_ grund: String) async -> Bool {
        if Date() < zahlungOffenBis || (Privat.shared.offen && Privat.shared.geschuetzt("profil")) { return true }
        let c = LAContext()
        guard (try? await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: String(localized: "Lumen möchte \(grund)"))) == true else { return false }
        zahlungOffenBis = Date().addingTimeInterval(5 * 60)
        return true
    }
}
