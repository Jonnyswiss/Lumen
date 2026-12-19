import Foundation
import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// PDF-Bearbeiter in «Dokumente» (wie Mac 1.91): Sichern, Dateien holen, Bilder prüfen, Entwürfe und Unterschriften.
/// Das Bearbeiten selbst (pdf-lib, Markieren, Text, Unterschrift, Umwandeln) läuft in der Seite (pdfwerk.js).
/// Binärdaten kommen von ios-bruecke.js als { __b64 } und gehen als { datenB64 } zurück.
@MainActor
enum PDFWerk {
    private static func bytes(_ x: Any?) -> Data? {
        (x as? [String: Any])?["__b64"].flatMap { $0 as? String }.flatMap { Data(base64Encoded: $0) }
    }
    private static func name(_ n: Any?) -> String {
        let s = String((n as? String ?? "Dokument").unicodeScalars.filter { !"/\\:*?\"<>|".unicodeScalars.contains($0) && $0.value >= 32 }).trimmingCharacters(in: .whitespaces)
        return s.isEmpty ? "Dokument" : String(s.prefix(120))
    }
    private static func bildOK(_ d: Data) async -> Bool {
        let st = AppStore.shared.settings
        guard st.enabled && st.imageFilter else { return true }
        guard let klein = Classifier.shrink(d) else { return false }
        let r = await Classifier.shared.classify(src: "", dataUrl: "data:image/jpeg;base64," + klein.base64EncodedString())
        guard r["ok"] as? Bool == true else { return false }
        return !Verdict.isBad(r["scores"] as? [String: Any] ?? [:], strict: st.strict)
    }
    private static func frei(_ ordner: URL, _ datei: String) -> URL {
        var u = ordner.appendingPathComponent(datei), i = 2
        let basis = (datei as NSString).deletingPathExtension, ext = (datei as NSString).pathExtension
        while FileManager.default.fileExists(atPath: u.path) { u = ordner.appendingPathComponent("\(basis) \(i).\(ext)"); i += 1 }
        return u
    }

    static func handle(_ cmd: String, _ arg: Any?) async -> Any? {
        let a = arg as? [String: Any] ?? [:]
        switch cmd {
        case "speichern":
            guard let d = bytes(a["daten"]), d.count <= 400 * 1024 * 1024 else { return ["fehler": String(localized: "Die Datei ist zu gross.")] }
            let endung = ["pdf", "docx", "txt", "png", "jpg"].contains(a["endung"] as? String ?? "") ? a["endung"] as! String : "pdf"
            // Umgewandelte Dateien (Word, Text, Bilder) gehen über «Teilen» in Dateien, Fotos oder eine andere App
            if endung != "pdf" {
                return await QRTool.teilen(d, name: name(a["name"]) + "." + endung) ? ["pfad": "", "name": name(a["name"]) + "." + endung] as Any : NSNull()
            }
            var ziel: URL
            if a["alsKopie"] as? Bool != true, let p = a["pfad"] as? String, let u = Reading.url(p), u.pathExtension.lowercased() == "pdf" {
                ziel = u
                // alten Stand behalten (die letzten 20)
                let sich = Reading.base.appendingPathComponent(".dokumente-sicherung", isDirectory: true)
                try? FileManager.default.createDirectory(at: sich, withIntermediateDirectories: true)
                try? FileManager.default.copyItem(at: u, to: sich.appendingPathComponent("\(Int(Date().timeIntervalSince1970 * 1000))-\(u.lastPathComponent)"))
                if let alt = try? FileManager.default.contentsOfDirectory(atPath: sich.path).sorted(), alt.count > 20 {
                    for f in alt.prefix(alt.count - 20) { try? FileManager.default.removeItem(at: sich.appendingPathComponent(f)) }
                }
            } else {
                ziel = frei(Reading.docsFolder, name(a["name"]) + ".pdf")
            }
            guard (try? d.write(to: ziel, options: .atomic)) != nil else { return ["fehler": String(localized: "Die Datei konnte nicht gesichert werden.")] }
            if let k = a["altKey"] as? String { var e = Reading.dk["entwurf"] as? [String: Any] ?? [:]; e.removeValue(forKey: k); Reading.dk["entwurf"] = e; Reading.save() }
            let pfad = (ziel.deletingLastPathComponent().lastPathComponent == "Downloads" ? "Downloads/" : "Dokumente/") + ziel.lastPathComponent
            return ["pfad": pfad, "name": ziel.lastPathComponent, "key": ziel.lastPathComponent + "|\(Reading.size(ziel))"]
        case "ordnerSpeichern":
            guard let l = a["dateien"] as? [[String: Any]] else { return nil }
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent(name(a["name"]), isDirectory: true)
            try? FileManager.default.removeItem(at: dir)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            for f in l.prefix(2000) { if let d = bytes(f["daten"]) { try? d.write(to: dir.appendingPathComponent(name(f["name"]))) } }
            guard let top = lumenOben() else { return nil }
            let ok: Bool = await withCheckedContinuation { c in
                let vc = UIActivityViewController(activityItems: [dir], applicationActivities: nil)
                vc.completionWithItemsHandler = { _, ok, _, _ in c.resume(returning: ok) }
                vc.popoverPresentationController?.sourceView = top.view
                top.present(vc, animated: true)
            }
            try? FileManager.default.removeItem(at: dir)
            return ok ? ["pfad": ""] : NSNull()
        case "holen":
            let arten = a["arten"] as? [String] ?? ["pdf"]
            var typen: [UTType] = []
            if arten.contains("pdf") { typen.append(.pdf) }
            if arten.contains("bild") { typen += [.png, .jpeg] }
            if arten.contains("word") { typen += [.plainText, UTType(filenameExtension: "md") ?? .plainText] }
            let urls = await FilePicker.openMehrere(typen, mehrere: a["mehrere"] as? Bool != false)
            var out: [[String: Any]] = []
            for u in urls.prefix(60) {
                let ext = u.pathExtension.lowercased()
                guard let d = try? Data(contentsOf: u), d.count <= 200 * 1024 * 1024 else { out.append(["name": u.lastPathComponent, "fehler": "zu gross"]); continue }
                switch ext {
                case "pdf": out.append(["name": u.lastPathComponent, "art": "pdf", "datenB64": d.base64EncodedString()])
                case "png", "jpg", "jpeg":
                    out.append(await bildOK(d) ? ["name": u.lastPathComponent, "art": ext == "png" ? "png" : "jpg", "datenB64": d.base64EncodedString()]
                                              : ["name": u.lastPathComponent, "fehler": String(localized: "Lumen hat dieses Bild nicht übernommen.")])
                default:
                    out.append(["name": u.lastPathComponent, "fehler": String(localized: "Diese Datei kann Lumen am iPhone noch nicht in ein PDF umwandeln.")])
                }
            }
            return urls.isEmpty ? NSNull() : out
        case "bildPruefen":
            guard let s = arg as? String, s.hasPrefix("data:image/jpeg;base64,"), s.count < 4_000_000, let d = Data(base64Encoded: String(s.dropFirst(23))) else { return false }
            return !(await bildOK(d))
        case "entwurf":
            guard let k = a["key"] as? String else { return nil }
            var e = Reading.dk["entwurf"] as? [String: Any] ?? [:]
            let obj = a["objekte"] as? [Any] ?? []
            if obj.isEmpty { e.removeValue(forKey: k) } else {
                if let j = try? JSONSerialization.data(withJSONObject: obj), j.count > 12_000_000 { return ["fehler": String(localized: "Zu viele Änderungen für einen Entwurf.")] }
                e[k] = obj
            }
            Reading.dk["entwurf"] = e
            if a["altWeg"] as? Bool == true { var n = Reading.dk["notizen"] as? [String: Any] ?? [:]; n.removeValue(forKey: k); Reading.dk["notizen"] = n }
            Reading.save()
            return true
        case "unterschriften":
            if let l = arg as? [Any] {
                Reading.dk["unterschriften"] = Array(l.compactMap { $0 as? String }.filter { $0.hasPrefix("data:image/png;base64,") && $0.count < 2_000_000 }.prefix(4))
                Reading.save()
            }
            return Reading.dk["unterschriften"] as? [String] ?? []
        case "bildLaden":
            guard let d = await FotoWahl.waehlen() else { return NSNull() }
            guard d.count <= 25 * 1024 * 1024, let img = UIImage(data: d), let jpg = img.jpegData(compressionQuality: 0.9) else { return ["fehler": String(localized: "Das Bild konnte nicht gelesen werden.")] }
            guard await bildOK(jpg) else { return ["fehler": String(localized: "Lumen hat dieses Bild nicht übernommen.")] }
            return ["url": "data:image/jpeg;base64," + jpg.base64EncodedString()]
        default:
            return nil
        }
    }
}

/// Ein Foto aus der Mediathek wählen (ohne Zugriff auf alle Fotos)
final class FotoWahl: NSObject, PHPickerViewControllerDelegate {
    private var fertig: ((Data?) -> Void)?
    private static var aktuell: FotoWahl?

    @MainActor
    static func waehlen() async -> Data? {
        guard let top = lumenOben() else { return nil }
        var cfg = PHPickerConfiguration()
        cfg.filter = .images
        cfg.selectionLimit = 1
        let vc = PHPickerViewController(configuration: cfg)
        let w = FotoWahl()
        aktuell = w
        vc.delegate = w
        return await withCheckedContinuation { c in
            w.fertig = { c.resume(returning: $0); aktuell = nil }
            top.present(vc, animated: true)
        }
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let p = results.first?.itemProvider, p.hasItemConformingToTypeIdentifier(UTType.image.identifier) else { fertig?(nil); fertig = nil; return }
        p.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { d, _ in
            DispatchQueue.main.async { self.fertig?(d); self.fertig = nil }
        }
    }
}
