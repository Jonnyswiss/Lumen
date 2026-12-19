import CryptoKit
import Foundation
import JavaScriptCore

/// Haushaltsbuch wie am Mac (1.91): gleiche Logik aus mac-app/lib/haushalt.js und den Befehlen aus main.js,
/// hier in JavaScriptCore (Web/haushalt-werk.js). Gespeichert verschlüsselt in haushalt.lumen, nichts verlässt das iPhone.
@MainActor
enum Haushalt {
    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("haushalt.lumen")
    }()
    private static var fehler = false

    private static let ctx: JSContext? = {
        guard let c = JSContext() else { return nil }
        c.exceptionHandler = { _, e in print("Haushaltsbuch:", e?.toString() ?? "") }
        let zufall: @convention(block) (Int) -> String = { n in
            var b = [UInt8](repeating: 0, count: max(1, min(64, n)))
            _ = SecRandomCopyBytes(kSecRandomDefault, b.count, &b)
            return b.map { String(format: "%02x", $0) }.joined()
        }
        let sha: @convention(block) (String) -> String = { s in SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined() }
        let lesen: @convention(block) () -> [String: Any] = { MainActor.assumeIsolated { Haushalt.lesen() } }
        let schreiben: @convention(block) (String) -> Void = { j in MainActor.assumeIsolated { Haushalt.schreiben(j) } }
        c.setObject(zufall, forKeyedSubscript: "__zufall" as NSString)
        c.setObject(sha, forKeyedSubscript: "__sha256" as NSString)
        c.setObject(lesen, forKeyedSubscript: "__lesen" as NSString)
        c.setObject(schreiben, forKeyedSubscript: "__schreiben" as NSString)
        c.evaluateScript(Web.text("haushalt-werk.js"))
        return c
    }()

    private static func lesen() -> [String: Any] {
        guard let d = try? Data(contentsOf: file) else { return ["daten": NSNull()] }
        guard let p = Tresor.entschluesseln(d), let o = try? JSONSerialization.jsonObject(with: p) else {
            fehler = true   // verschlüsselt, aber nicht lesbar: nie überschreiben
            return ["daten": NSNull(), "fehler": true]
        }
        return ["daten": o]
    }
    private static func schreiben(_ json: String) {
        guard !fehler, let e = Tresor.verschluesseln(Data(json.utf8)) else { return }
        try? e.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    /// Ruft HB.handle(cmd, arg) im Haushalts-Werk auf
    private static func werk(_ cmd: String, _ arg: Any?) -> Any? {
        guard let c = ctx, let h = c.objectForKeyedSubscript("HB")?.objectForKeyedSubscript("handle") else { return nil }
        let r = h.call(withArguments: [cmd, arg ?? NSNull()])
        guard let r, !r.isUndefined, !r.isNull else { return nil }
        return r.toObject()
    }

    static func handle(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page == "haushalt.html", !Privat.shared.gesperrt("haushalt") else { return nil }
        switch cmd {
        case "importWaehlen":
            guard let u = await FilePicker.openCSV() else { return nil }
            guard let d = try? Data(contentsOf: u), d.count <= 5_000_000 else { return ["fehler": "Die Datei ist zu gross."] }
            let text = String(data: d, encoding: .utf8) ?? String(data: d, encoding: .isoLatin1) ?? ""
            return werk("importText", ["text": text, "name": u.lastPathComponent])
        case "export":
            guard let r = werk("exportText", arg) as? [String: Any], let name = r["name"] as? String, let text = r["text"] as? String else { return false }
            let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(name.replacingOccurrences(of: "/", with: " "))
            guard (try? Data(text.utf8).write(to: tmp, options: .completeFileProtection)) != nil else { return false }
            defer { try? FileManager.default.removeItem(at: tmp) }
            return await FilePicker.export(tmp)
        case "importText", "exportText":
            return nil
        default:
            return werk(cmd, arg)
        }
    }
}
