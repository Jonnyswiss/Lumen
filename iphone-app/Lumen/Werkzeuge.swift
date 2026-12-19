import Foundation

/// Werkzeuge wie in der Mac-Seitenleiste (Mac 1.29–1.74): Liste, Startsymbole, Messenger und eigene Web-Apps.
@MainActor
enum Werkzeuge {
    static let alle = ["tagebuch", "programm", "heute", "patron", "bibel", "statistik", "kalender", "mail", "whatsapp", "telegram", "threema", "zoom",
                       "aufgaben", "notizen", "haushalt", "rechner", "qr", "karte", "wetter", "nachrichten", "dokumente", "uebersetzer", "nachschlagen", "timer", "fokuszeiten",
                       "passwoerter", "profil", "sicherung", "zuhause", "darstellung", "sprachassistent"]
    static let standard = ["tagebuch", "heute", "bibel", "programm", "kalender", "karte"]
    /// Seiten, die es am iPhone nicht gibt: Mail (Person: vorerst nur am Mac), Passwörter (iOS-Schlüsselbund),
    /// Umzug (Mac), Sprachassistent (iOS hört nicht im Hintergrund; dafür Siri-Kurzbefehle)
    static var nichtAmIPhone: Set<String> = ["mail", "passwoerter", "sicherung", "sprachassistent", "rechner", "qr", "zuhause"]

    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("werkzeuge.json")
    }()
    private static var startCache: [String]?

    static func start() -> [String] {
        if startCache == nil, let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            startCache = o["start"] as? [String]
        }
        let l = startCache ?? standard
        return Array(l.filter { (alle.contains($0) || WebApps.ist($0)) && !nichtAmIPhone.contains($0) && (!Messenger.alle.contains($0) || Messenger.an.contains($0)) }.prefix(10))
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard ["werkzeuge.html", "mehr.html"].contains(page) else { return nil }
        switch cmd {
        case "start": return start()
        case "messenger": return Messenger.an
        case "amIPhone": return Array(nichtAmIPhone)
        case "webapps": return WebApps.liste()
        case "beliebt": return WebApps.beliebt()
        case "webappPruefen": return await WebApps.pruefen(arg)
        case "webappNeu": return await WebApps.neu(arg)
        case "webappWeg": return WebApps.weg(arg as? String ?? "")
        case "paket": return await WebApps.paket(arg as? String ?? "")
        case "setzen":
            guard let a = arg as? [String] else { return nil }
            var seen = Set<String>()
            startCache = Array(a.filter { (alle.contains($0) || WebApps.ist($0)) && seen.insert($0).inserted }.prefix(10))
            if let d = try? JSONSerialization.data(withJSONObject: ["start": startCache!]) { try? d.write(to: file, options: .atomic) }
            Navigation.shared.startPage.run("typeof refresh === 'function' && refresh()")
            return startCache
        default: return nil
        }
    }

    /// Befehle der Startseite, die es seit Mac 1.29 gibt
    static func startCmd(_ cmd: String, _ arg: Any?) -> Any?? {
        switch cmd {
        case "symbole": return .some(start())
        case "ermutigung": return .some(Begleiter.ermutigung())
        case "ermutigungWeg": Begleiter.ermutigungWeg(); return .some(true)
        case "meinWort": return .some(NSNull())
        case "nachrichten": return .some([String: Any]())
        case "seite":
            Navigation.shared.openSeite(arg as? String ?? ""); return .some(true)
        case "mail": return .some(false)
        default: return nil
        }
    }
}
