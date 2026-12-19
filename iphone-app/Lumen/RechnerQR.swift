import AVFoundation
import Foundation
import UIKit
import WebKit

/// Oberste Ansicht, um Fenster (Scanner, Teilen) darüber zu zeigen
@MainActor
func lumenOben() -> UIViewController? {
    guard var top = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else { return nil }
    while let next = top.presentedViewController { top = next }
    return top
}

/// Rechner wie am Mac (1.91): Rechnen und Einheiten laufen in der Seite, die Wechselkurse holt die App
/// von der Europäischen Zentralbank (nur die Tageskurse, ohne Angaben über dich).
@MainActor
enum Rechner {
    private static let datei: URL = {
        let u = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        return u.appendingPathComponent("wechselkurse.json")
    }()
    private static var cache: [String: Any]?

    static func handle(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page == "rechner.html" else { return nil }
        switch cmd {
        case "start": return ["q": ""]
        case "kurse", "kurseNeu": return await kurse(neu: cmd == "kurseNeu")
        default: return nil
        }
    }

    private static func kurse(neu: Bool) async -> [String: Any] {
        if cache == nil, let d = try? Data(contentsOf: datei), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { cache = o }
        let jetzt = Date().timeIntervalSince1970 * 1000
        if let c = cache, !neu, jetzt - ((c["geholt"] as? NSNumber)?.doubleValue ?? 0) < 6 * 3600e3 { return c }
        do {
            var req = URLRequest(url: URL(string: "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml")!)
            req.cachePolicy = .reloadIgnoringLocalCacheData
            let (d, r) = try await URLSession.shared.data(for: req)
            guard (r as? HTTPURLResponse)?.statusCode == 200, let xml = String(data: d, encoding: .utf8) else { throw URLError(.badServerResponse) }
            let datum = xml.firstMatch(of: #/time=['"](\d{4}-\d{2}-\d{2})['"]/#).map { String($0.1) }
            var k: [String: Double] = [:]
            for m in xml.matches(of: #/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/#) { k[String(m.1)] = Double(m.2) }
            guard let datum, k["CHF"] != nil, k["USD"] != nil else { throw URLError(.cannotParseResponse) }
            let c: [String: Any] = ["datum": datum, "kurse": k, "geholt": jetzt]
            cache = c
            if let j = try? JSONSerialization.data(withJSONObject: c) { try? j.write(to: datei, options: .atomic) }
            return c
        } catch {
            if var c = cache { c["alt"] = true; return c }
            return ["fehler": String(localized: "Die Wechselkurse konnten nicht geholt werden. Prüfe die Internetverbindung. Rechnen, Prozent und Einheiten gehen auch ohne Internet.")]
        }
    }
}

/// QR-Codes lesen und erstellen (wie Mac 1.91). Lesen mit der Kamera des iPhones, alles lokal; der Inhalt
/// geht durch den Text- und Adressfilter, bevor er erscheint.
@MainActor
enum QRTool {
    static func handle(_ cmd: String, _ arg: Any?, page: String) async -> Any? {
        guard page == "qr.html" else { return nil }
        let a = arg as? [String: Any] ?? [:]
        switch cmd {
        case "start": return ["q": ""]
        case "kamera": return await kameraErlaubt()
        case "scannen":
            guard await kameraErlaubt() else {
                return ["fehler": String(localized: "Lumen hat keinen Zugriff auf die Kamera. Du kannst ihn in den iPhone-Einstellungen unter Lumen › Kamera erlauben.")]
            }
            guard let t = await QRScanner.scannen() else { return NSNull() }
            return ["text": t]
        case "pruefen":
            let text = String((a["text"] as? String ?? "").prefix(4000)), url = a["url"] as? String ?? ""
            var gesperrt = TextFilter.bad(text)
            let st = AppStore.shared.settings
            if !gesperrt, st.enabled, url.hasPrefix("http"), let u = URL(string: url) {
                gesperrt = DomainFilter.shared.check(u, st) == .block
            }
            return ["gesperrt": gesperrt]
        case "seite":
            // Bildschirmfoto der offenen Seite im Lumen-Browser
            let wv = BrowserModel.shared.webView
            guard let u = wv.url, u.scheme?.hasPrefix("http") == true else {
                return ["fehler": String(localized: "Öffne zuerst die Webseite mit dem QR-Code im Browser und komm dann hierher zurück.")]
            }
            let bild: UIImage? = await withCheckedContinuation { c in wv.takeSnapshot(with: nil) { img, _ in c.resume(returning: img) } }
            guard let png = bild?.pngData() else { return ["fehler": String(localized: "Die Webseite konnte nicht gelesen werden.")] }
            return ["bild": "data:image/png;base64," + png.base64EncodedString(), "titel": wv.title ?? ""]
        case "sichern":
            guard let b = a["bild"] as? String, b.hasPrefix("data:image/png;base64,"),
                  let d = Data(base64Encoded: String(b.dropFirst(22))) else { return false }
            var name = String((a["name"] as? String ?? "QR-Code.png").filter { !"\\/:*?\"<>|".contains($0) }.prefix(80))
            if name.isEmpty { name = "QR-Code.png" }
            return await teilen(d, name: name)
        case "bildKopieren":
            guard let b = arg as? String, b.hasPrefix("data:image/png;base64,"), let d = Data(base64Encoded: String(b.dropFirst(22))), let img = UIImage(data: d) else { return false }
            UIPasteboard.general.image = img
            return true
        case "vcf":
            guard let v = arg as? String, v.uppercased().hasPrefix("BEGIN:VCARD"), v.count < 20000 else { return false }
            return await teilen(Data(v.utf8), name: "Kontakt aus QR-Code.vcf")
        default: return nil
        }
    }

    private static func kameraErlaubt() async -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return true
        case .notDetermined: return await AVCaptureDevice.requestAccess(for: .video)
        default: return false
        }
    }

    /// Datei über das Teilen-Menü sichern (Fotos, Dateien, Kontakte …)
    static func teilen(_ d: Data, name: String) async -> Bool {
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        guard (try? d.write(to: tmp, options: .atomic)) != nil, let top = lumenOben() else { return false }
        return await withCheckedContinuation { c in
            let vc = UIActivityViewController(activityItems: [tmp], applicationActivities: nil)
            vc.completionWithItemsHandler = { _, ok, _, _ in try? FileManager.default.removeItem(at: tmp); c.resume(returning: ok) }
            vc.popoverPresentationController?.sourceView = top.view
            top.present(vc, animated: true)
        }
    }
}

/// Kamera-Fenster, das den ersten QR-Code liest
final class QRScanner: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    private let sitzung = AVCaptureSession()
    private var fertig: ((String?) -> Void)?
    private var vorschau: AVCaptureVideoPreviewLayer?

    @MainActor
    static func scannen() async -> String? {
        guard let top = lumenOben() else { return nil }
        return await withCheckedContinuation { c in
            let s = QRScanner()
            s.fertig = { c.resume(returning: $0) }
            s.modalPresentationStyle = .fullScreen
            top.present(s, animated: true)
        }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        guard let cam = AVCaptureDevice.default(for: .video), let input = try? AVCaptureDeviceInput(device: cam), sitzung.canAddInput(input) else {
            schliessen(nil); return
        }
        sitzung.addInput(input)
        let out = AVCaptureMetadataOutput()
        guard sitzung.canAddOutput(out) else { schliessen(nil); return }
        sitzung.addOutput(out)
        out.setMetadataObjectsDelegate(self, queue: .main)
        out.metadataObjectTypes = [.qr]
        let p = AVCaptureVideoPreviewLayer(session: sitzung)
        p.videoGravity = .resizeAspectFill
        view.layer.addSublayer(p)
        vorschau = p

        let rahmen = UIView()
        rahmen.layer.borderColor = UIColor(red: 0.91, green: 0.79, blue: 0.56, alpha: 1).cgColor
        rahmen.layer.borderWidth = 4
        rahmen.layer.cornerRadius = 24
        rahmen.translatesAutoresizingMaskIntoConstraints = false
        rahmen.isAccessibilityElement = false
        view.addSubview(rahmen)
        let text = UILabel()
        text.text = String(localized: "Halte den QR-Code in den Rahmen")
        text.textColor = .white
        text.font = .preferredFont(forTextStyle: .body)
        text.adjustsFontForContentSizeCategory = true
        text.textAlignment = .center
        text.numberOfLines = 0
        text.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(text)
        var cfg = UIButton.Configuration.filled()
        cfg.title = String(localized: "Abbrechen")
        cfg.baseBackgroundColor = UIColor(white: 1, alpha: 0.18)
        cfg.cornerStyle = .capsule
        let knopf = UIButton(configuration: cfg, primaryAction: UIAction { [weak self] _ in self?.schliessen(nil) })
        knopf.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(knopf)
        NSLayoutConstraint.activate([
            rahmen.centerXAnchor.constraint(equalTo: view.centerXAnchor), rahmen.centerYAnchor.constraint(equalTo: view.centerYAnchor, constant: -40),
            rahmen.widthAnchor.constraint(equalToConstant: 250), rahmen.heightAnchor.constraint(equalToConstant: 250),
            text.topAnchor.constraint(equalTo: rahmen.bottomAnchor, constant: 24),
            text.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 30), text.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -30),
            knopf.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -24), knopf.centerXAnchor.constraint(equalTo: view.centerXAnchor)
        ])
        DispatchQueue.global(qos: .userInitiated).async { [sitzung] in sitzung.startRunning() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        vorschau?.frame = view.bounds
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objs: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard let t = (objs.first as? AVMetadataMachineReadableCodeObject)?.stringValue, !t.isEmpty else { return }
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        schliessen(t)
    }

    private func schliessen(_ t: String?) {
        guard let f = fertig else { return }
        fertig = nil
        sitzung.stopRunning()
        DispatchQueue.main.async { self.dismiss(animated: true) { f(t) } }
    }
}
