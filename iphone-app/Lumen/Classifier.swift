import Foundation
import SwiftUI
import UIKit
import WebKit

// Bilderkennung: das gleiche KI-Modell wie am Mac (nsfwjs), läuft unsichtbar und ganz auf dem iPhone.
// Bilder werden von der App geladen, auf 224×224 Pixel verkleinert und dem Modell übergeben.

private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(ucc, didReceive: message)
    }
}

@MainActor
final class Classifier: NSObject, WKScriptMessageHandler {
    static let shared = Classifier()

    let webView: WKWebView
    private var pending: [String: CheckedContinuation<[String: Any], Never>] = [:]
    private var cache: [String: [String: Any]] = [:]
    private var cacheOrder: [String] = []
    private let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 15
        c.httpCookieStorage = nil
        return URLSession(configuration: c)
    }()

    private override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.setURLSchemeHandler(LumenSchemeHandler(), forURLScheme: "lumen")
        webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 4, height: 4), configuration: config)
        super.init()
        config.userContentController.add(WeakMessageHandler(self), name: "kfc")
        webView.load(URLRequest(url: URL(string: "lumen://app/classifier.html")!))
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let id = body["id"] as? String else { return }
        let r = body["r"] as? [String: Any] ?? ["ok": false]
        pending.removeValue(forKey: id)?.resume(returning: r)
    }

    static let failed: [String: Any] = ["ok": false]

    /// Antwort im gleichen Format wie die Chrome-Erweiterung: { ok, scores: { porn, hentai, sexy, neutral, drawing } }
    func classify(src: String, dataUrl: String?) async -> [String: Any] {
        let key = dataUrl == nil ? src : nil
        if let key, let hit = cache[key] { return hit }

        var data: Data?
        var type = "image/jpeg"
        if let du = dataUrl ?? (src.hasPrefix("data:") ? src : nil) {
            (data, type) = Self.decodeDataURL(du)
        } else if let url = URL(string: src), let scheme = url.scheme, scheme == "http" || scheme == "https" {
            if let res = try? await session.data(from: url) {
                data = res.0
                type = res.1.mimeType ?? type
            }
        }
        guard let data else { return Self.failed }
        if type.contains("svg") { return remember(key, ["ok": true, "scores": NSNull()]) }
        guard data.count < 25_000_000, let small = Self.shrink(data) else { return remember(key, Self.failed) }

        let id = UUID().uuidString
        let result: [String: Any] = await withCheckedContinuation { cont in
            pending[id] = cont
            webView.callAsyncJavaScript("__lumenJob(id, b64, type)",
                                        arguments: ["id": id, "b64": small.base64EncodedString(), "type": "image/jpeg"],
                                        in: nil, in: .page, completionHandler: nil)
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 25_000_000_000)
                self?.pending.removeValue(forKey: id)?.resume(returning: Self.failed)
            }
        }
        if result["ok"] as? Bool == true { return remember(key, result) }
        return result
    }

    private func remember(_ key: String?, _ r: [String: Any]) -> [String: Any] {
        guard let key else { return r }
        cache[key] = r
        cacheOrder.append(key)
        if cacheOrder.count > 3000 { cache.removeValue(forKey: cacheOrder.removeFirst()) }
        return r
    }

    private static func decodeDataURL(_ s: String) -> (Data?, String) {
        guard s.hasPrefix("data:"), let comma = s.firstIndex(of: ",") else { return (nil, "") }
        let meta = s[s.index(s.startIndex, offsetBy: 5)..<comma]
        let type = meta.split(separator: ";").first.map(String.init) ?? "image/jpeg"
        let payload = String(s[s.index(after: comma)...])
        if meta.contains("base64") { return (Data(base64Encoded: payload), type) }
        return (payload.removingPercentEncoding?.data(using: .utf8), type)
    }

    /// Verkleinert ein Bild auf 224×224 (so gross ist das Modell) und gibt JPEG zurück.
    nonisolated static func shrink(_ data: Data) -> Data? {
        guard let img = UIImage(data: data), img.size.width > 0 else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let r = UIGraphicsImageRenderer(size: CGSize(width: 224, height: 224), format: format)
        let out = r.image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 224, height: 224))
            img.draw(in: CGRect(x: 0, y: 0, width: 224, height: 224))
        }
        return out.jpegData(compressionQuality: 0.85)
    }

    /// Prüft eine heruntergeladene Bilddatei. true = unbedenklich.
    func isImageFileOK(_ url: URL, strict: Bool) async -> Bool {
        guard let data = try? Data(contentsOf: url),
              let b64 = Self.shrink(data)?.base64EncodedString() else { return false }
        let r = await classify(src: "download", dataUrl: "data:image/jpeg;base64," + b64)
        guard r["ok"] as? Bool == true else { return false }
        guard let s = r["scores"] as? [String: Any] else { return true }
        return !Verdict.isBad(s, strict: strict)
    }
}

/// Gleiche Schwellen wie im Inhaltsskript (content.js).
enum Verdict {
    static func isBad(_ s: [String: Any], strict: Bool) -> Bool {
        func v(_ k: String) -> Double { (s[k] as? NSNumber)?.doubleValue ?? 0 }
        let explicit = v("porn") + v("hentai"), sexy = v("sexy")
        if strict { return explicit >= 0.3 || sexy >= 0.45 || explicit + sexy >= 0.6 }
        return explicit >= 0.55 || sexy >= 0.85
    }
}

/// Hält die unsichtbare Bilderkennung im Fenster, damit sie mit voller Geschwindigkeit läuft.
struct ClassifierHost: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView {
        let host = UIView(frame: CGRect(x: 0, y: 0, width: 4, height: 4))
        host.isUserInteractionEnabled = false
        host.alpha = 0.02
        let wv = Classifier.shared.webView
        wv.removeFromSuperview()
        wv.frame = host.bounds
        host.addSubview(wv)
        return host
    }
    func updateUIView(_ uiView: UIView, context: Context) {}
}
