import Foundation
import Combine
import SwiftUI
import WebKit

// Der geschützte Browser. Gleicher Filter wie am Mac:
// Adressen werden vor dem Laden geprüft, Bilder und Videos bleiben verschwommen,
// bis die KI sie freigibt, und Texte werden nach Thema bewertet.

enum BlockReason: Equatable {
    case address(String)
    case own
    case text
    case media
    case evening
    case fokus
    case schlaf
    case dienst(String)   // Schutzregeln für Dienste (Mac 1.73): dienst, dienstzu, dienstteil

    /// Art der Sperrseite aus der Mac-App (blocked.html#…)
    var kind: String {
        switch self {
        case .address, .media: return "explizit"
        case .own: return "eigene"
        case .text: return "text"
        case .evening: return "abend"
        case .fokus: return "fokus"
        case .schlaf: return "schlaf"
        case .dienst(let art): return art
        }
    }
}

private final class WeakReplyHandler: NSObject, WKScriptMessageHandlerWithReply {
    weak var target: BrowserModel?
    init(_ target: BrowserModel) { self.target = target }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let target else { return (nil, nil) }
        return (await target.handle(message), nil)
    }
}

@MainActor
final class BrowserModel: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    static let shared = BrowserModel()

    @Published var url: URL?
    @Published var title = ""
    @Published var canGoBack = false
    @Published var canGoForward = false
    @Published var isLoading = false
    @Published var progress = 0.0
    @Published var blocked: BlockReason?
    @Published var toast: String?
    @Published var hasPage = false

    let world = WKContentWorld.world(name: "lumen")
    private(set) lazy var webView: WKWebView = makeWebView()
    private var observers: [NSKeyValueObservation] = []
    private var downloads: [ObjectIdentifier: (temp: URL, name: String, isImage: Bool)] = [:]
    private var store: AppStore { AppStore.shared }

    // MARK: Aufbau

    private func makeWebView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = false
        config.allowsAirPlayForMediaPlayback = false
        config.mediaTypesRequiringUserActionForPlayback = .all
        config.defaultWebpagePreferences.preferredContentMode = .mobile

        let ucc = config.userContentController
        ucc.addUserScript(WKUserScript(source: Self.contentScript(), injectionTime: .atDocumentStart,
                                       forMainFrameOnly: false, in: world))
        ucc.addScriptMessageHandler(WeakReplyHandler(self), contentWorld: world, name: "lumen")
        // «YouTube in Ruhe»: gleiches Skript wie am Mac
        ucc.addUserScript(WKUserScript(source: Web.text("youtube.js"), injectionTime: .atDocumentEnd, forMainFrameOnly: true, in: world))

        let wv = LumenWebView(frame: .zero, configuration: config)
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.allowsLinkPreview = false               // keine ungefilterte Vorschau beim langen Drücken
        wv.allowsBackForwardNavigationGestures = true
        wv.backgroundColor = UIColor(Theme.bg)
        wv.isOpaque = false

        observers = [
            wv.observe(\.url, options: [.new]) { [weak self] wv, _ in Task { @MainActor in
                self?.url = wv.url
                History.record(wv.url, title: wv.title ?? "")
                self?.dienstPruefen(wv.url)
            } },
            wv.observe(\.title, options: [.new]) { [weak self] wv, _ in Task { @MainActor in
                self?.title = wv.title ?? ""
                History.updateTitle(wv.url, wv.title ?? "")
            } },
            wv.observe(\.canGoBack, options: [.new]) { [weak self] wv, _ in Task { @MainActor in self?.canGoBack = wv.canGoBack } },
            wv.observe(\.canGoForward, options: [.new]) { [weak self] wv, _ in Task { @MainActor in self?.canGoForward = wv.canGoForward } },
            wv.observe(\.isLoading, options: [.new]) { [weak self] wv, _ in Task { @MainActor in self?.isLoading = wv.isLoading } },
            wv.observe(\.estimatedProgress, options: [.new]) { [weak self] wv, _ in Task { @MainActor in self?.progress = wv.estimatedProgress } }
        ]

        Self.setYouTubeRestricted(config.websiteDataStore.httpCookieStore)
        rulesTarget = ucc
        updateRules()
        allowWatch = store.$settings.map(\.allowlist).removeDuplicates().dropFirst()
            .sink { [weak self] _ in Task { @MainActor in self?.updateRules() } }
        return wv
    }

    /// Das Inhaltsskript der Chrome-Erweiterung, mit einer kleinen Brücke zur App.
    private static func contentScript() -> String {
        func res(_ name: String, _ ext: String) -> String { Web.text(name + "." + ext) }
        let cssJSON = (try? String(data: JSONEncoder().encode(res("content", "css")), encoding: .utf8)) ?? "\"\""
        return """
        (() => {
          const post = m => window.webkit.messageHandlers.lumen.postMessage(m);
          globalThis.chrome = { runtime: {
            lastError: undefined,
            getURL: p => 'about:blank#' + p,
            sendMessage(m, cb) { post(m).then(r => cb && cb(r), () => cb && cb(null)); }
          } };
          window.__kfBlockPage = () => post({ type: 'blockPage' });
          const css = \(cssJSON);
          const addCSS = () => {
            try { const sh = new CSSStyleSheet(); sh.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh]; } catch (e) {}
            const st = document.createElement('style'); st.textContent = css;
            (document.head || document.documentElement).appendChild(st);
          };
          const start = () => {
            addCSS();
        \(res("content", "js"))
          };
          if (document.documentElement) start();
          else new MutationObserver((m, o) => { if (document.documentElement) { o.disconnect(); start(); } })
            .observe(document, { childList: true });
        })();
        """
    }

    /// YouTube im eingeschränkten Modus.
    private static func setYouTubeRestricted(_ store: WKHTTPCookieStore) {
        for domain in [".youtube.com", ".youtube-nocookie.com"] {
            if let c = HTTPCookie(properties: [.domain: domain, .path: "/", .name: "PREF", .value: "f2=8000000",
                                               .secure: "TRUE", .expires: Date().addingTimeInterval(3600 * 24 * 365 * 5)]) {
                store.setCookie(c)
            }
        }
    }

    // MARK: Freigaben (immer erlaubte Seiten und Freigaben der Vertrauensperson)

    private weak var rulesTarget: WKUserContentController?
    private var allowWatch: AnyCancellable?
    private var rulesId = ""
    /// Zuletzt gesperrte Adresse (nur im Speicher), für die Freigabe durch die Vertrauensperson.
    private var lastBlocked: URL?
    /// Für eine Stunde freigegebene Seiten
    private var tempAllow: [String: Date] = [:]

    /// Einstellungen mit den befristeten Freigaben (effS am Mac).
    func effectiveSettings() -> FilterSettings {
        var s = store.settings
        let now = Date()
        let before = tempAllow.count
        tempAllow = tempAllow.filter { $0.value > now }
        if tempAllow.count != before { updateRules() }
        if !tempAllow.isEmpty { s.allowlist += Array(tempAllow.keys) }
        return s
    }

    /// Sperrliste auch für eingebettete Inhalte (Bilder, Videos, Werbung) von gesperrten Seiten.
    /// Freigegebene Seiten stehen am Ende der Liste und heben die Sperre auf.
    func updateRules() {
        guard let ucc = rulesTarget else { return }
        let now = Date()
        let allow = Array(Set(store.settings.allowlist + tempAllow.filter { $0.value > now }.map(\.key))).sorted()
        // fester Prüfwert (hashValue ändert sich bei jedem Start)
        let sum = allow.joined(separator: ",").utf8.reduce(UInt32(5381)) { ($0 &<< 5) &+ $0 &+ UInt32($1) }
        let id = allow.isEmpty ? "lumen-sperrliste-2" : "lumen-sperrliste-2-" + String(sum, radix: 16)
        guard id != rulesId else { return }
        rulesId = id
        let rs = WKContentRuleListStore.default()
        let apply: (WKContentRuleList) -> Void = { [weak self] list in
            guard let self, self.rulesId == id else { return }
            ucc.removeAllContentRuleLists()
            ucc.add(list)
            // alte, nicht mehr gebrauchte Listen aufräumen
            rs?.getAvailableContentRuleListIdentifiers { ids in
                for o in ids ?? [] where o != id && o.hasPrefix("lumen-sperrliste") {
                    rs?.removeContentRuleList(forIdentifier: o) { _ in }
                }
            }
        }
        rs?.lookUpContentRuleList(forIdentifier: id) { list, _ in
            if let list { apply(list); return }
            var json = Web.text("sperrliste.json").trimmingCharacters(in: .whitespacesAndNewlines)
            guard json.hasSuffix("]") else { return }
            if !allow.isEmpty {
                let rules = allow.map { host -> String in
                    let esc = NSRegularExpression.escapedPattern(for: host).replacingOccurrences(of: "\\", with: "\\\\")
                    return "{\"trigger\":{\"url-filter\":\"^https?://([a-z0-9.-]+\\\\.)?\(esc)[:/]\"},\"action\":{\"type\":\"ignore-previous-rules\"}}"
                }
                json.removeLast()
                json += "," + rules.joined(separator: ",") + "]"
            }
            rs?.compileContentRuleList(forIdentifier: id, encodedContentRuleList: json) { list, _ in
                if let list { apply(list) }
            }
        }
    }

    /// Freigabe einer gesperrten Seite mit dem Passwort der Vertrauensperson (wie am Mac).
    func release(pin: String, always: Bool) async -> [String: Any] {
        guard let url = lastBlocked, let host = url.host?.lowercased() else { return ["ok": false, "error": "Keine gesperrte Seite gefunden."] }
        guard store.hasPin else { return ["ok": false, "error": "Es ist noch kein Passwort der Vertrauensperson festgelegt."] }
        let wasUnlocked = store.isUnlocked && store.hasPin
        let byCode = RemoteCode.verify(pin)
        if byCode {
            store.forgetChanges()
        } else {
            guard await store.unlock(pin) else { return ["ok": false, "error": "Passwort oder Code stimmt nicht."] }
        }
        let clean = host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
        if Dienste.stufe(url.absoluteString) == "freigabe", let k = Dienste.schluessel(url.absoluteString) {
            // TikTok & Co.: Freigabe gilt 30 Minuten, der Filter bleibt dabei an
            Dienste.frei[k] = Date().addingTimeInterval(30 * 60)
            if !wasUnlocked { store.forgetChanges(); store.lockNow() }
            Report.count("freigaben")
            lastBlocked = nil
            open(url: url)
            return ["ok": true, "minuten": 30]
        }
        if always {
            store.updateSettings(force: byCode) { s in if !s.allowlist.contains(clean) { s.allowlist.append(clean) } }
        } else {
            tempAllow[clean] = Date().addingTimeInterval(3600)
            updateRules()
        }
        if !wasUnlocked {
            store.forgetChanges()
            store.lockNow()
        }
        Report.count("freigaben")
        lastBlocked = nil
        // Kurz warten, bis die neue Sperrliste aktiv ist
        try? await Task.sleep(nanoseconds: 600_000_000)
        open(url: url)
        return ["ok": true]
    }

    /// Lesemodus: nur der Text der Seite, ohne Bilder und Ablenkung (wie am Mac).
    func toggleReader() {
        guard blocked == nil, Guard.shared.mode == nil, let s = webView.url?.scheme, s == "http" || s == "https" else { return }
        webView.evaluateJavaScript(Web.text("reader.js"), in: nil, in: world) { _ in }
    }

    var lastBlockedURL: URL? { lastBlocked }

    // MARK: Schutzregeln für Dienste (Instagram, TikTok …), gleiche Regeln wie am Mac (lib/dienste.js)

    enum DienstZiel { case block(String), redirect(URL) }
    func dienstZiel(_ url: URL) -> DienstZiel? {
        guard store.settings.enabled, url.scheme == "https" || url.scheme == "http" else { return nil }
        let u = url.absoluteString, st = Dienste.stufe(u)
        if st == "offen" { return nil }
        if st == "zu" { return .block("dienstzu") }
        if st == "freigabe" { return Dienste.istFrei(u) ? nil : .block("dienst") }
        if Dienste.teilZu(u) { return .block("dienstteil") }
        if let z = Dienste.startZiel(u), let zu = URL(string: z), zu != url { return .redirect(zu) }
        return nil
    }
    private var dienstUmgeleitet = Date.distantPast
    /// Seitenwechsel ohne neues Laden (Instagram & Co.) und abgelaufene Freigaben
    func dienstPruefen(_ url: URL?) {
        guard let url, blocked == nil, let r = dienstZiel(url) else { return }
        switch r {
        case .block(let art): showBlocked(.dienst(art), host: url.host ?? "", url: url)
        case .redirect(let z):
            if Date().timeIntervalSince(dienstUmgeleitet) > 15 { dienstUmgeleitet = Date(); webView.load(URLRequest(url: z)) }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard store.settings.enabled, let u = webView.url?.absoluteString, let css = Dienste.css(u) else { return }
        let js = "(() => { const st = document.createElement('style'); st.textContent = \(Self.jsString(css)); (document.head || document.documentElement).appendChild(st); })()"
        webView.evaluateJavaScript(js, in: nil, in: world) { _ in }
        if let extra = Dienste.js(u) { webView.evaluateJavaScript(extra, in: nil, in: .page) { _ in } }
    }
    static func jsString(_ s: String) -> String {
        (try? JSONSerialization.data(withJSONObject: [s])).flatMap { String(data: $0, encoding: .utf8) }.map { String($0.dropFirst().dropLast()) } ?? "''"
    }

    var lastBlockedHost: String {
        let h = lastBlocked?.host?.lowercased() ?? ""
        return h.hasPrefix("www.") ? String(h.dropFirst(4)) : h
    }

    // MARK: Bedienung

    func open(_ input: String) {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        let target: URL?
        if text.contains("://") {
            target = URL(string: text)
        } else if !text.contains(" "), text.contains("."), let u = URL(string: "https://" + text), u.host != nil {
            target = u
        } else {
            var c = URLComponents(string: "https://www.google.com/search")!
            c.queryItems = [URLQueryItem(name: "q", value: text), URLQueryItem(name: "safe", value: "active")]
            target = c.url
        }
        if let target { open(url: target) }
    }

    func open(url: URL) {
        blocked = nil
        hasPage = true
        webView.load(URLRequest(url: url))
    }

    func goBack() {
        if blocked != nil {
            blocked = nil
            if webView.canGoBack { webView.goBack() } else { goHome() }
            return
        }
        webView.goBack()
    }
    func goForward() { webView.goForward() }
    func reload() { if blocked == nil { webView.reload() } else { goBack() } }
    func stop() { webView.stopLoading() }
    func goHome() {
        blocked = nil
        hasPage = false
        webView.stopLoading()
        webView.loadHTMLString("", baseURL: nil)
    }

    private func showBlocked(_ reason: BlockReason, host: String = "", url: URL? = nil) {
        blocked = reason
        if let url { lastBlocked = url }
        // Explizite Sperren und Textfilter ohne Adresse im Tagebuch vermerken (wie am Mac)
        if case .address = reason { Diary.shared.noteBlocked("explizit", host: host) }
        if reason == .text {
            Diary.shared.noteBlocked("text", host: host)
            History.forget(webView.url)
        }
        let page = Navigation.shared.blockedPage
        if let u = URL(string: "lumen://app/blocked.html?n=\(Int(Date().timeIntervalSince1970 * 1000))#" + reason.kind) {
            page.webView.load(URLRequest(url: u))
        }
        if reason != .evening {
            store.stats.pages += 1
            Report.count("pages")
        }
        webView.stopLoading()
        webView.loadHTMLString("", baseURL: nil)
    }

    private func showToast(_ text: String) {
        toast = text
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 3_500_000_000)
            if self.toast == text { self.toast = nil }
        }
    }

    // MARK: Nachrichten aus der Seite

    func handle(_ message: WKScriptMessage) async -> Any? {
        guard let m = message.body as? [String: Any], let type = m["type"] as? String else { return nil }
        let s = store.settings
        switch type {
        case "getPageConfig":
            let host = (m["host"] as? String ?? "").lowercased().replacingOccurrences(of: "^www\\.", with: "", options: .regularExpression)
            let allowed = DomainFilter.hostMatches(host, effectiveSettings().allowlist)
            return ["active": s.enabled && s.imageFilter && !allowed,
                    "video": s.enabled && s.videoFilter && !allowed,
                    "text": s.enabled && s.textFilter && !allowed,
                    "strictness": (s.strict || Risk.now(leadMinutes: 0) != nil) ? "strict" : "normal",
                    "yt": s.enabled && s.youtubeRuhig,
                    "shop": s.shopMode && Risk.now(leadMinutes: 0) == nil && !Evening.active(s)] as [String: Any]
        case "classify":
            return await Classifier.shared.classify(src: m["src"] as? String ?? "", dataUrl: m["dataUrl"] as? String)
        case "imageHidden":
            store.stats.images += 1
            Report.count("images")
            return true
        case "blockPage":
            if message.frameInfo.isMainFrame { showBlocked(.text, host: webView.url?.host ?? "", url: webView.url) }
            return true
        default:
            return nil
        }
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        let scheme = url.scheme?.lowercased() ?? ""
        if scheme == "about" || scheme == "blob" || scheme == "data" { return .allow }
        // Keine anderen Apps öffnen (App Store, Telefon, andere Browser …)
        guard scheme == "http" || scheme == "https" else { return .cancel }
        if navigationAction.shouldPerformDownload { return .download }

        let isMain = navigationAction.targetFrame?.isMainFrame ?? true
        // Abendruhe: nur noch kirchliche und immer erlaubte Seiten
        if isMain, store.settings.enabled, Evening.active(store.settings), !Evening.allowed(url, store.settings) {
            showBlocked(.evening)
            return .cancel
        }
        // YouTube in Ruhe: Shorts als normales Video öffnen
        if isMain, store.settings.enabled, store.settings.youtubeRuhig,
           let host = url.host?.lowercased(), ["youtube.com", "www.youtube.com", "m.youtube.com"].contains(host),
           url.path.hasPrefix("/shorts/") {
            let id = url.path.dropFirst("/shorts/".count).prefix { $0.isLetter || $0.isNumber || $0 == "_" || $0 == "-" }
            if id.count >= 6, let w = URL(string: "https://\(host)/watch?v=\(id)") {
                webView.load(URLRequest(url: w))
                return .cancel
            }
        }
        // Schlafenszeit: nur Tagebuch, Bibel und kirchliche Seiten
        if isMain, FocusTimes.inSchlaf(), !Evening.allowed(url, store.settings) {
            showBlocked(.schlaf, url: url)
            return .cancel
        }
        let decision = DomainFilter.shared.check(url, effectiveSettings())
        // Feste Fokuszeit: nur gewählte Seiten (oder keine Ablenkungen)
        if isMain, case .block = decision {} else if isMain, let z = FocusTimes.active(), !FocusTimes.allowed(z, url) {
            showBlocked(.fokus, url: url)
            return .cancel
        }
        switch decision {
        case .block:
            let own = DomainFilter.hostMatches(DomainFilter.cleanHost(url), store.settings.blocklist)
            if isMain { showBlocked(own ? .own : .address(url.host ?? url.absoluteString), host: url.host ?? "", url: url) }
            return .cancel
        case .redirect(let safe):
            if isMain {
                webView.load(URLRequest(url: safe))
                return .cancel
            }
            return .allow
        case .allow:
            if isMain, let r = dienstZiel(url) {
                if case .redirect(let z) = r { webView.load(URLRequest(url: z)) } else if case .block(let art) = r { showBlocked(.dienst(art), host: url.host ?? "", url: url) }
                return .cancel
            }
            if isMain { blocked = nil }
            // „+2“ verhindert, dass Links in fremden Apps (z. B. YouTube-App) aufgehen.
            return WKNavigationActionPolicy(rawValue: WKNavigationActionPolicy.allow.rawValue + 2) ?? .allow
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let mime = navigationResponse.response.mimeType?.lowercased() ?? ""
        let s = store.settings
        // Eine Video- oder Bilddatei direkt geöffnet: würde am Filter vorbei abgespielt.
        if navigationResponse.isForMainFrame, s.enabled, s.videoFilter,
           mime.hasPrefix("video/") || mime == "application/vnd.apple.mpegurl" || mime == "application/x-mpegurl" {
            showBlocked(.media)
            return .cancel
        }
        if !navigationResponse.canShowMIMEType { return .download }
        return .allow
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        // Neue Fenster im gleichen Tab öffnen (der Filter gilt so immer).
        if navigationAction.targetFrame == nil { webView.load(navigationAction.request) }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if hasPage, blocked == nil { webView.reload() }
    }

    // MARK: Downloads – nur Dokumente; Bilder werden zuerst geprüft; Videos, Musik und Archive nicht.

    private static let documentTypes: Set<String> = ["pdf", "txt", "rtf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
                                                     "odt", "ods", "odp", "pages", "numbers", "key", "epub", "csv", "ics", "vcf"]
    private static let imageTypes: Set<String> = ["jpg", "jpeg", "png", "gif", "webp", "heic", "bmp", "tif", "tiff"]

    static var downloadsFolder: URL {
        let u = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Downloads", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let ext = (suggestedFilename as NSString).pathExtension.lowercased()
        let mime = response.mimeType?.lowercased() ?? ""
        let isImage = Self.imageTypes.contains(ext) || mime.hasPrefix("image/")
        let isDoc = Self.documentTypes.contains(ext)
        let s = store.settings
        if !s.enabled || isDoc {
            return uniqueDestination(Self.downloadsFolder, suggestedFilename)
        }
        if isImage {
            guard s.imageFilter else { return uniqueDestination(Self.downloadsFolder, suggestedFilename) }
            let temp = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + "." + (ext.isEmpty ? "img" : ext))
            downloads[ObjectIdentifier(download)] = (temp, suggestedFilename, true)
            return temp
        }
        if !s.blockMediaDownloads {
            return uniqueDestination(Self.downloadsFolder, suggestedFilename)
        }
        showToast("Dieser Download ist gesperrt. Erlaubt sind Dokumente und geprüfte Bilder.")
        return nil
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let info = downloads.removeValue(forKey: ObjectIdentifier(download)) else {
            showToast("Download gespeichert (Dateien-App › Lumen › Downloads).")
            return
        }
        Task { @MainActor in
            let ok = await Classifier.shared.isImageFileOK(info.temp, strict: store.settings.strict)
            if ok, let dest = uniqueDestination(Self.downloadsFolder, info.name) {
                try? FileManager.default.moveItem(at: info.temp, to: dest)
                showToast("Bild geprüft und gespeichert.")
            } else {
                try? FileManager.default.removeItem(at: info.temp)
                store.stats.images += 1
                Report.count("images")
                showToast("Dieses Bild wurde nicht gespeichert.")
            }
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let info = downloads.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: info.temp)
        }
    }

    private func uniqueDestination(_ folder: URL, _ name: String) -> URL? {
        let safe = name.replacingOccurrences(of: "/", with: "-")
        var url = folder.appendingPathComponent(safe.isEmpty ? "Download" : safe)
        let base = url.deletingPathExtension().lastPathComponent, ext = url.pathExtension
        var n = 2
        while FileManager.default.fileExists(atPath: url.path) {
            url = folder.appendingPathComponent(ext.isEmpty ? "\(base) \(n)" : "\(base) \(n).\(ext)")
            n += 1
        }
        return url
    }
}

/// Zeigt den Browser in SwiftUI an.
struct WebViewContainer: UIViewRepresentable {
    @ObservedObject var model: BrowserModel
    func makeUIView(context: Context) -> WKWebView { model.webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
