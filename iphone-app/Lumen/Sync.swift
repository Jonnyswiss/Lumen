import Foundation
import CryptoKit

/// Tagebuch-Abgleich Mac <-> iPhone über iCloud Drive: Datei „Lumen/Tagebuch.lumensicherung“,
/// gleiches Format wie die Sicherung, gleiche Regeln wie am Mac (main.js, Abschnitt Abgleich).
/// Ohne iCloud-Berechtigung wählt die Person einmal den Ordner iCloud Drive; Lumen merkt sich den Zugriff.
@MainActor
enum Sync {
    struct State {
        var on = false, salt = "", key = "", last = 0.0, error = "", folder = ""
    }

    private static let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("abgleich.json")
    }()

    static var state: State {
        get {
            guard let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return State() }
            return State(on: o["on"] as? Bool ?? false, salt: o["salt"] as? String ?? "", key: o["key"] as? String ?? "",
                         last: (o["last"] as? NSNumber)?.doubleValue ?? 0, error: o["error"] as? String ?? "", folder: o["folder"] as? String ?? "")
        }
        set {
            let o: [String: Any] = ["on": newValue.on, "salt": newValue.salt, "key": newValue.key, "last": newValue.last,
                                    "error": newValue.error, "folder": newValue.folder]
            if let d = try? JSONSerialization.data(withJSONObject: o) {
                try? d.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            }
        }
    }

    private static var syncing = false
    private static var pending: Task<Void, Never>?
    private static var ticks = 0

    // MARK: Befehle aus dem Tagebuch

    static func handle(_ cmd: String, _ arg: Any?) async -> [String: Any] {
        switch cmd {
        case "syncSetup":
            return await setup(arg as? String ?? "")
        case "syncSetupAgain":
            syncNow()
            let st = state
            return st.error.isEmpty ? ["ok": true] : ["ok": false, "error": st.error]
        case "syncOff":
            var st = state
            st.on = false
            state = st
            return ["ok": true]
        default:
            let st = state
            return ["on": st.on, "last": st.last, "error": st.error, "icloud": true]
        }
    }

    // MARK: Einrichten

    private static func setup(_ pw: String) async -> [String: Any] {
        guard pw.count >= 6 else { return ["ok": false, "error": "Das Passwort braucht mindestens 6 Zeichen."] }
        var st = state
        // Ordner wählen: iCloud Drive (oder dort den Ordner „Lumen“)
        if st.folder.isEmpty || folderURL(st) == nil {
            guard let dir = await FilePicker.folder() else {
                return ["ok": false, "error": "Bitte in der Dateien-Auswahl den Ordner „iCloud Drive“ wählen und auf „Öffnen“ tippen."]
            }
            let access = dir.startAccessingSecurityScopedResource()
            defer { if access { dir.stopAccessingSecurityScopedResource() } }
            guard let bm = try? dir.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) else {
                return ["ok": false, "error": "Auf diesen Ordner kann Lumen nicht zugreifen."]
            }
            st.folder = bm.base64EncodedString()
            state = st
        }
        var salt = Data.random(16)
        if let f = withFolder(st, { readFile($0) }) ?? nil {
            guard let s = Data(base64Encoded: f["salt"] as? String ?? "") else { return ["ok": false, "error": "Die Datei in iCloud ist beschädigt."] }
            salt = s
            let key = await Backup.deriveKey(pw, salt: salt)
            if decrypt(f, key) == nil {
                return ["ok": false, "error": "In iCloud liegt schon ein Tagebuch mit einem anderen Passwort. Bitte dasselbe Passwort wie auf dem anderen Gerät verwenden."]
            }
        }
        let key = await Backup.deriveKey(pw, salt: salt)
        st = state
        st.on = true
        st.salt = salt.base64EncodedString()
        st.key = key.base64EncodedString()
        st.error = ""
        state = st
        syncNow()
        let now = state
        return now.error.isEmpty ? ["ok": true, "last": now.last] : ["ok": false, "error": now.error]
    }

    // MARK: Abgleichen

    /// Nach einer Änderung im Tagebuch: in 15 Sekunden abgleichen.
    static func soon(after seconds: Double = 15) {
        guard state.on, !syncing else { return }
        pending?.cancel()
        pending = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            if !Task.isCancelled { syncNow() }
        }
    }

    /// Alle 5 Minuten (der Wächter tickt alle 15 Sekunden).
    static func tick() {
        ticks += 1
        if ticks % 20 == 0 { syncNow() }
    }

    static func syncNow() {
        var st = state
        guard st.on, !syncing, let key = Data(base64Encoded: st.key), let salt = Data(base64Encoded: st.salt) else { return }
        syncing = true
        defer { syncing = false }
        let result: String? = withFolder(st) { target in
            if let f = readFile(target) {
                if f["salt"] as? String != st.salt {
                    return "Die Datei in iCloud wurde mit einem anderen Passwort erstellt. Bitte den Abgleich neu einschalten."
                }
                guard let remote = decrypt(f, key) else { return "Entschlüsseln fehlgeschlagen. Stimmt das Passwort?" }
                Diary.shared.applySync(merge(Diary.shared.data, remote))
            } else if FileManager.default.fileExists(atPath: target.deletingLastPathComponent()
                        .appendingPathComponent("." + target.lastPathComponent + ".icloud").path) {
                try? FileManager.default.startDownloadingUbiquitousItem(at: target)
                return "Die Datei wird noch aus iCloud geladen. Bitte gleich nochmals versuchen."
            }
            var shareable = Diary.shared.data
            shareable.removeValue(forKey: "sosUntil")
            shareable.removeValue(forKey: "sosEntry")
            guard let out = encrypt(shareable, salt: salt, key: key) else { return "Verschlüsseln fehlgeschlagen." }
            var err: NSError?, writeErr: Error?
            NSFileCoordinator().coordinate(writingItemAt: target, options: .forReplacing, error: &err) { u in
                do {
                    try FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try out.write(to: u, options: .atomic)
                } catch { writeErr = error }
            }
            if let e = err ?? writeErr { return "Konnte nicht in iCloud speichern: " + e.localizedDescription }
            return nil
        } ?? "Kein Zugriff auf den iCloud-Ordner. Bitte den Abgleich aus- und wieder einschalten."
        st = state
        if let result { st.error = result } else { st.last = Date().timeIntervalSince1970 * 1000; st.error = "" }
        state = st
        if result == nil { Diary.shared.changed() }
    }

    // MARK: Dateien

    private static func folderURL(_ st: State) -> URL? {
        guard let bm = Data(base64Encoded: st.folder) else { return nil }
        var stale = false
        return try? URL(resolvingBookmarkData: bm, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
    }

    /// Zugriff auf den gewählten Ordner; Ziel ist „Lumen/Tagebuch.lumensicherung“ (oder direkt im Ordner „Lumen“).
    private static func withFolder<T>(_ st: State, _ body: (URL) -> T) -> T? {
        guard let dir = folderURL(st) else { return nil }
        let access = dir.startAccessingSecurityScopedResource()
        defer { if access { dir.stopAccessingSecurityScopedResource() } }
        let base = dir.lastPathComponent == "Lumen" ? dir : dir.appendingPathComponent("Lumen", isDirectory: true)
        return body(base.appendingPathComponent("Tagebuch.lumensicherung"))
    }

    private static func readFile(_ url: URL) -> [String: Any]? {
        var raw: Data?
        var err: NSError?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &err) { u in raw = try? Data(contentsOf: u) }
        guard let raw, let f = try? JSONSerialization.jsonObject(with: raw) as? [String: Any], f["lumen"] as? String == "tagebuch" else { return nil }
        return f
    }

    static func encrypt(_ obj: [String: Any], salt: Data, key: Data) -> Data? {
        guard let plain = try? JSONSerialization.data(withJSONObject: obj),
              let box = try? AES.GCM.seal(plain, using: SymmetricKey(data: key), nonce: AES.GCM.Nonce(data: Data.random(12))) else { return nil }
        let out: [String: Any] = ["lumen": "tagebuch", "v": 1, "salt": salt.base64EncodedString(),
                                  "iv": Data(box.nonce).base64EncodedString(), "tag": box.tag.base64EncodedString(),
                                  "data": box.ciphertext.base64EncodedString()]
        return try? JSONSerialization.data(withJSONObject: out)
    }

    static func decrypt(_ f: [String: Any], _ key: Data) -> [String: Any]? {
        guard let iv = Data(base64Encoded: f["iv"] as? String ?? ""), let tag = Data(base64Encoded: f["tag"] as? String ?? ""),
              let ct = Data(base64Encoded: f["data"] as? String ?? ""), let nonce = try? AES.GCM.Nonce(data: iv),
              let box = try? AES.GCM.SealedBox(nonce: nonce, ciphertext: ct, tag: tag),
              let plain = try? AES.GCM.open(box, using: SymmetricKey(data: key)),
              let o = try? JSONSerialization.jsonObject(with: plain) as? [String: Any], o["days"] is [String: Any] else { return nil }
        return o
    }

    // MARK: Zusammenführen (wie mergeDiary am Mac)

    private static func num(_ v: Any?) -> Double { (v as? NSNumber)?.doubleValue ?? 0 }

    static func merge(_ a: [String: Any], _ b: [String: Any]) -> [String: Any] {
        var out = a
        var days = a["days"] as? [String: Any] ?? [:]
        for (k, rv) in b["days"] as? [String: Any] ?? [:] {
            guard let rd = rv as? [String: Any] else { continue }
            guard let ld = days[k] as? [String: Any] else { days[k] = rd; continue }
            let rNewer = num(rd["_t"]) > num(ld["_t"])
            let newer = rNewer ? rd : ld, older = rNewer ? ld : rd
            var m = newer
            for key in ["notfall", "fokus", "sperren", "lernzeit"] {
                var seen = Set<String>(), list: [[String: Any]] = []
                for e in (newer[key] as? [[String: Any]] ?? []) + (older[key] as? [[String: Any]] ?? []) {
                    let id = "\(e["zeit"] ?? "undefined")|\(e["art"] as? String ?? "")"
                    if seen.insert(id).inserted { list.append(e) }
                }
                if !list.isEmpty { m[key] = list.sorted { "\($0["zeit"] ?? "")" < "\($1["zeit"] ?? "")" } }
            }
            if ld["siege"] != nil || rd["siege"] != nil { m["siege"] = Int(max(num(ld["siege"]), num(rd["siege"]))) }
            let lz = ld["zeit"] as? [String: Any], rz = rd["zeit"] as? [String: Any]
            if lz != nil || rz != nil {
                m["zeit"] = ["surf": Int(max(num(lz?["surf"]), num(rz?["surf"]))),
                             "ablenkung": Int(max(num(lz?["ablenkung"]), num(rz?["ablenkung"])))]
            }
            days[k] = m
        }
        out["days"] = days
        // Mehrere Pläne (Mac 1.40): je Plan gewinnt der neuere Stand
        let pa = Program.plaeneVon(a), pb = Program.plaeneVon(b)
        var pl = pa
        for (i, p) in pb { if pa[i] == nil || num((p as? [String: Any])?["_t"]) > num((pa[i] as? [String: Any])?["_t"]) { pl[i] = p } }
        out["plaene"] = pl
        out.removeValue(forKey: "programm")
        for f in ["zeitweg", "zeitwegAufgabe"] where a[f] != nil || b[f] != nil {
            var o = a[f] as? [String: Any] ?? [:]
            for (i, m) in b[f] as? [String: Any] ?? [:] {
                var x = o[i] as? [String: Any] ?? [:]
                for (k, v) in m as? [String: Any] ?? [:] { x[k] = v }
                o[i] = x
            }
            out[f] = o
        }
        if a["zeitwegAus"] != nil || b["zeitwegAus"] != nil {
            var o = a["zeitwegAus"] as? [String: Any] ?? [:]
            for (k, v) in b["zeitwegAus"] as? [String: Any] ?? [:] { o[k] = v }
            out["zeitwegAus"] = o
        }
        if let bc = b["config"] as? [String: Any], num(bc["_t"]) > num((a["config"] as? [String: Any])?["_t"]) { out["config"] = bc }
        var seen = Set<String>()
        out["milestones"] = ((a["milestones"] as? [Any] ?? []) + (b["milestones"] as? [Any] ?? [])).filter { seen.insert("\($0)").inserted }
        return out
    }
}

extension Data {
    static func random(_ n: Int) -> Data {
        var b = [UInt8](repeating: 0, count: n)
        _ = SecRandomCopyBytes(kSecRandomDefault, n, &b)
        return Data(b)
    }
}
