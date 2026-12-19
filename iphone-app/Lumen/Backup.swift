import Foundation
import CryptoKit
import CommonCrypto
import UIKit
import UniformTypeIdentifiers

/// Verschlüsselte Tagebuch-Sicherung im selben Format wie am Mac (.lumensicherung):
/// {lumen:'tagebuch', v:1, salt, iv, tag, data}, AES-256-GCM, Schlüssel per scrypt (N=2^15, r=8, p=1).
@MainActor
enum Backup {
    static func run(_ cmd: String, password pw: String) async -> [String: Any] {
        cmd == "backup" ? await backup(pw) : await restore(pw)
    }

    // MARK: Sichern

    private static func backup(_ pw: String) async -> [String: Any] {
        guard pw.count >= 6 else { return ["ok": false, "error": "Das Passwort braucht mindestens 6 Zeichen."] }
        Diary.shared.flushUsage()
        guard let plain = try? JSONSerialization.data(withJSONObject: Diary.shared.data) else { return ["ok": false] }
        let salt = random(16), iv = random(12)
        let out: [String: Any]
        do {
            let key = await deriveKey(pw, salt: salt)
            let box = try AES.GCM.seal(plain, using: SymmetricKey(data: key), nonce: AES.GCM.Nonce(data: iv))
            out = ["lumen": "tagebuch", "v": 1, "salt": salt.base64EncodedString(), "iv": iv.base64EncodedString(),
                   "tag": box.tag.base64EncodedString(), "data": box.ciphertext.base64EncodedString()]
        } catch { return ["ok": false, "error": "Die Sicherung liess sich nicht verschlüsseln."] }
        let name = "Lumen-Tagebuch-" + Diary.todayKey() + ".lumensicherung"
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do { try JSONSerialization.data(withJSONObject: out).write(to: tmp, options: .atomic) }
        catch { return ["ok": false, "error": "Konnte nicht speichern: " + error.localizedDescription] }
        defer { try? FileManager.default.removeItem(at: tmp) }
        // Ort in der Dateien-App wählen lassen (iCloud Drive, Auf meinem iPhone, ...)
        guard await FilePicker.export(tmp) else { return ["ok": false] }
        Diary.shared.markBackup()
        return ["ok": true, "file": name]
    }

    // MARK: Zurückspielen

    private static func restore(_ pw: String) async -> [String: Any] {
        guard !pw.isEmpty else { return ["ok": false, "error": "Bitte das Passwort der Sicherung eingeben."] }
        guard let url = await FilePicker.open() else { return ["ok": false] }
        let fail: [String: Any] = ["ok": false, "error": "Die Sicherung liess sich nicht öffnen. Stimmt das Passwort?"]
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        guard let raw = try? Data(contentsOf: url),
              let f = try? JSONSerialization.jsonObject(with: raw) as? [String: Any], f["lumen"] as? String == "tagebuch",
              let salt = Data(base64Encoded: f["salt"] as? String ?? ""), let iv = Data(base64Encoded: f["iv"] as? String ?? ""),
              let tag = Data(base64Encoded: f["tag"] as? String ?? ""), let ct = Data(base64Encoded: f["data"] as? String ?? "")
        else { return fail }
        let key = await deriveKey(pw, salt: salt)
        guard let nonce = try? AES.GCM.Nonce(data: iv),
              let box = try? AES.GCM.SealedBox(nonce: nonce, ciphertext: ct, tag: tag),
              let plain = try? AES.GCM.open(box, using: SymmetricKey(data: key)),
              let restored = try? JSONSerialization.jsonObject(with: plain) as? [String: Any],
              restored["days"] is [String: Any]
        else { return fail }
        return ["ok": true, "added": Diary.shared.merge(restored)]
    }

    // MARK: Hilfen

    private static func random(_ n: Int) -> Data {
        var b = [UInt8](repeating: 0, count: n)
        _ = SecRandomCopyBytes(kSecRandomDefault, n, &b)
        return Data(b)
    }

    /// scrypt(pw, salt, N=2^15, r=8, p=1, 32 Bytes) – läuft im Hintergrund.
    static func deriveKey(_ pw: String, salt: Data) async -> Data {
        await Task.detached(priority: .userInitiated) {
            let p = Data(pw.utf8)
            let b = pbkdf2(p, salt, 128 * 8)
            let mixed = ScryptCore.roMix([UInt8](b), n: 1 << 15, r: 8)
            return pbkdf2(p, Data(mixed), 32)
        }.value
    }

    nonisolated static func pbkdf2(_ pw: Data, _ salt: Data, _ len: Int) -> Data {
        var out = [UInt8](repeating: 0, count: len)
        pw.withUnsafeBytes { pp in
            salt.withUnsafeBytes { sp in
                _ = CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2),
                                         pp.baseAddress?.assumingMemoryBound(to: CChar.self), pw.count,
                                         sp.baseAddress?.assumingMemoryBound(to: UInt8.self), salt.count,
                                         CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), 1, &out, len)
            }
        }
        return Data(out)
    }
}

/// Dateien-Auswahl für Sichern und Laden.
@MainActor
final class FilePicker: NSObject, UIDocumentPickerDelegate {
    private var done: (([URL]?) -> Void)?
    private static var current: FilePicker?

    static func export(_ file: URL) async -> Bool {
        await present(UIDocumentPickerViewController(forExporting: [file], asCopy: true)) != nil
    }

    static func open() async -> URL? {
        let type = UTType(filenameExtension: "lumensicherung") ?? .data
        return await present(UIDocumentPickerViewController(forOpeningContentTypes: [type, .json, .data], asCopy: true))?.first
    }

    /// PDF oder Text zum Lesen wählen (Dokumente-Werkzeug)
    static func openDocument() async -> URL? {
        var types: [UTType] = [.pdf, .plainText]
        if let md = UTType(filenameExtension: "md") { types.append(md) }
        return await present(UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true))?.first
    }

    /// Ordner wählen (z. B. iCloud Drive) und als Lesezeichen merken.
    /// Mehrere Dateien wählen (PDF-Bearbeiter: Seiten einfügen, zusammenfügen)
    static func openMehrere(_ typen: [UTType], mehrere: Bool) async -> [URL] {
        let vc = UIDocumentPickerViewController(forOpeningContentTypes: typen.isEmpty ? [.pdf] : typen, asCopy: true)
        vc.allowsMultipleSelection = mehrere
        return await present(vc) ?? []
    }

    /// Tabelle (CSV) wählen, z. B. Kontoauszug fürs Haushaltsbuch
    static func openCSV() async -> URL? {
        let typen: [UTType] = [.commaSeparatedText, .plainText, UTType(filenameExtension: "csv") ?? .data]
        return await present(UIDocumentPickerViewController(forOpeningContentTypes: typen, asCopy: true))?.first
    }

    static func folder() async -> URL? {
        await present(UIDocumentPickerViewController(forOpeningContentTypes: [.folder]))?.first
    }

    private static func present(_ vc: UIDocumentPickerViewController) async -> [URL]? {
        guard var top = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController
        else { return nil }
        while let next = top.presentedViewController { top = next }
        let p = FilePicker()
        current = p
        vc.delegate = p
        return await withCheckedContinuation { c in
            p.done = { urls in
                c.resume(returning: urls)
                current = nil
            }
            top.present(vc, animated: true)
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        done?(urls); done = nil
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        done?(nil); done = nil
    }
}
