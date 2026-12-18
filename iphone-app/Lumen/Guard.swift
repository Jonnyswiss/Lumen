import Foundation
import SwiftUI
import UIKit

// Notfall-Knopf und Fokus-Wächter – gleiche Regeln wie am Mac (main.js, Lumen 0.9).
// Notfall: Browser 12 Minuten gesperrt, Gedanken und Auslöser gehen ins Tagebuch.
// Fokus: nach 15 Minuten auf Nachrichten, YouTube, sozialen Medien oder Shopping drei Fragen.

@MainActor
final class Guard: ObservableObject {
    static let shared = Guard()

    @Published private(set) var mode: String?        // nil | "sos" | "focus"
    private var focusKind: String?
    private var extra: [String: Any] = [:]
    private var distract = 0, browse = 0, away = 0
    private var graceUntil = Date.distantPast
    private var lastHost = ""
    private var timer: Timer?

    lazy var page = PageModel(start: "ueberlagerung.html")

    static let distractSites = ["srf.ch", "20min.ch", "blick.ch", "watson.ch", "nzz.ch", "tagesanzeiger.ch", "bazonline.ch", "luzernerzeitung.ch", "aargauerzeitung.ch", "nau.ch", "cash.ch",
        "spiegel.de", "bild.de", "welt.de", "n-tv.de", "tagesschau.de", "zdf.de", "faz.net", "sueddeutsche.de", "focus.de", "t-online.de", "stern.de", "zeit.de", "orf.at", "krone.at",
        "cnn.com", "bbc.com", "bbc.co.uk", "nytimes.com", "theguardian.com", "foxnews.com", "reuters.com", "apnews.com", "aljazeera.com", "news.google.com", "msn.com", "yahoo.com", "gmx.ch", "web.de",
        "youtube.com", "reddit.com", "instagram.com", "facebook.com", "tiktok.com", "x.com", "twitter.com", "threads.net", "9gag.com", "twitch.tv", "pinterest.com", "tumblr.com", "vimeo.com", "dailymotion.com",
        "amazon.de", "amazon.com", "galaxus.ch", "digitec.ch", "zalando.ch", "aliexpress.com", "temu.com", "wish.com", "ricardo.ch", "tutti.ch", "ebay.de", "ebay.ch", "anibis.ch",
        "transfermarkt.de", "transfermarkt.ch", "kicker.de", "sport1.de", "ran.de", "chess.com", "wikipedia.org"]
    // Kirchliches zählt nie als Ablenkung
    static let churchSites = ["vaticannews.va", "vatican.va", "catholon.com", "kath.ch", "katholisch.de", "domradio.de", "kath.net", "catholicnewsagency.com", "ewtn.de", "ewtn.com",
        "die-tagespost.de", "kirche-in-not.ch", "kirche-in-not.de", "petrusbruderschaft.de", "fssp.org", "pius.info", "bistum-chur.ch", "bistum-basel.ch", "bistum-stgallen.ch",
        "kathpedia.com", "erzabtei-beuron.de", "stundenbuch.katholisch.de", "bibleserver.com", "radiovaticana.va", "opusdei.org", "kirchenzeitung.ch", "livenet.ch", "adoremus.ch"]
    static let churchWords = try! NSRegularExpression(pattern:
        "\\b(messe|heilige messe|hl\\. messe|rosenkranz|predigt|katechese|katechismus|heilige[rn]?|gebet|beten|papst|kirche|kirchlich|evangelium|bibel|jesus|christus|maria|gottesdienst|anbetung|beichte|eucharistie|liturgie|vatikan|bischof|priester|kloster|novene|vesper|laudes|lobpreis|glaube|catholic|katholisch|rosary|sermon|homily|mass)\\b",
        options: [.caseInsensitive])

    private init() {
        // Ein laufender Notfall bleibt auch nach einem Neustart bestehen.
        if Diary.shared.sosActive { mode = "sos" }
        timer = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { _ in
            Task { @MainActor in Guard.shared.tick() }
        }
    }

    /// Erzeugt den Wächter beim App-Start.
    func start() {
        Risk.scheduleWarnings()
        Sync.soon(after: 8)
        FocusTimes.scheduleNotifications()
        TimerTool.start()
        Tasks.scheduleReminders()
    }

    // MARK: Anzeige

    private func payload() -> [String: Any]? {
        guard let mode else { return nil }
        var p = Diary.shared.focusInfo()
        p["mode"] = mode
        p["kind"] = focusKind.map { $0 as Any } ?? NSNull()
        p["until"] = Diary.shared.sosUntil
        for (k, v) in Diary.shared.sosState() where k != "until" { p[k] = v }
        for (k, v) in extra { p[k] = v }
        return p
    }

    private func open(_ newMode: String, extra: [String: Any] = [:]) {
        if mode == "focus" && newMode == "sos" { return }   // Fokus-Fragen zuerst beantworten
        mode = newMode
        self.extra = extra
        BrowserModel.shared.webView.pauseAllMediaPlayback(completionHandler: nil)
        page.emit("overlay", payload())
    }

    private func close() {
        mode = nil
        focusKind = nil
        extra = [:]
        page.emit("overlay", ["mode": NSNull()])
    }

    // MARK: Notfall

    func startSos(showBrowser: Bool = true) {
        if AppStore.shared.settings.modus == "glaube" { return }   // wie Mac: im Glaubens-Modus kein Notfall
        Diary.shared.startSos()
        Diary.shared.changed()
        Risk.scheduleWarnings()
        if mode == "focus" { focusKind = nil; mode = nil }
        open("sos")
        if showBrowser { Navigation.shared.tab = .browser }
    }

    // MARK: Nachrichten aus der Notfall- und Fokus-Seite

    func handleUI(_ cmd: String, _ arg: Any?) -> Any? {
        switch cmd {
        case "state":
            let ov: Any = payload().map { $0 as Any } ?? NSNull()
            return ["overlay": ov, "bookmarks": [Any]()] as [String: Any]
        case "sos":
            startSos()
        case "sosWon":
            if mode == "sos", Diary.shared.sosWon() { close() }
        case "sosNote":
            return Diary.shared.sosNote(arg)
        case "closeOverlay":
            if mode == "sos" && !Diary.shared.sosActive { close() }
        case "openDiary":
            Navigation.shared.closePages()
            Navigation.shared.openJournal()
        case "openStatus":
            Navigation.shared.showHelp = false
            Navigation.shared.showStatus = true
        case "move":
            return Diary.shared.noteMove(arg)
        case "openKarte":
            Navigation.shared.closePages()
            Navigation.shared.showKarte = true
        case "openWarum":
            Navigation.shared.showWarum = true
        case "home":
            Navigation.shared.closePages()
            Navigation.shared.tab = .start
        case "seite":
            Navigation.shared.openSeite(arg as? String ?? "")
        case "openLink":
            if let u = arg as? String, u.hasPrefix("https://") || u.hasPrefix("http://") { Navigation.shared.closePages(); Navigation.shared.openInBrowser(u) }
        case "openDatenschutz":
            Navigation.shared.openSeite("datenschutz")
        case "openHelp":
            Navigation.shared.openSeite("hilfe")
        case "openLook":
            Navigation.shared.openSeite("darstellung")
        case "einfuehrungOeffne":
            // Schritte der Einführung (Mac 1.72)
            switch arg as? String ?? "" {
            case "suche": Navigation.shared.closePages(); Navigation.shared.tab = .more
            case "hintergrund": Navigation.shared.openSeite("darstellung")
            case "begleiter": Navigation.shared.openSeite("settings")
            case "status": Navigation.shared.openSeite("status")
            case "webapp-neu", "werkzeuge": Navigation.shared.openSeite("werkzeuge")
            case let k where ["patron", "tagebuch"].contains(k): Navigation.shared.openSeite(k)
            default: break
            }
        case "closePage", "closeToBrowser":
            Navigation.shared.closePages()
        case "focusDone":
            guard mode == "focus", let a = arg as? [String: Any] else { break }
            let hilft = a["hilft"] as? Bool ?? false
            let kind = focusKind
            Diary.shared.log { d in
                var list = d["fokus"] as? [[String: Any]] ?? []
                list.append(["zeit": Diary.timeNow(), "art": kind.map { $0 as Any } ?? NSNull(),
                             "ziel": String((a["ziel"] as? String ?? "").prefix(300)), "hilft": hilft,
                             "naechster": String((a["next"] as? String ?? "").prefix(300))])
                d["fokus"] = list
            }
            Diary.shared.changed()
            distract = 0
            browse = 0
            if a["action"] as? String == "continue" && hilft { graceUntil = Date().addingTimeInterval(10 * 60) }
            else if kind == "distract" { BrowserModel.shared.goHome() }
            close()
        default:
            break
        }
        return true
    }

    // MARK: Fokus-Wächter (alle 15 Sekunden)

    private static func hostIn(_ host: String, _ list: [String]) -> Bool {
        let h = host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
        return list.contains { h == $0 || h.hasSuffix("." + $0) }
    }

    /// Zeit im Browser und auf Ablenkungsseiten pro Tag (ohne Adressen), wie am Mac.
    private func countUsage(_ s: FilterSettings, _ b: BrowserModel) {
        let url = b.url
        guard mode == nil, UIApplication.shared.applicationState == .active, Navigation.shared.tab == .browser,
              b.hasPage, b.blocked == nil, url?.scheme == "http" || url?.scheme == "https" else {
            Diary.shared.flushUsage()
            return
        }
        let host = (url?.host ?? "").lowercased()
        let text = b.title
        let church = Self.hostIn(host, Self.churchSites)
            || Self.churchWords.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil
        Diary.shared.addUsage(surf: 15, distract: !church && Self.hostIn(host, Self.distractSites + s.focusSites) ? 15 : 0)
    }

    private func tick() {
        Risk.tick()
        Report.tick()
        let s = AppStore.shared.settings
        let b = BrowserModel.shared
        countUsage(s, b)
        if !AppStore.shared.isUnlocked { AppStore.shared.finishChanges() }
        Sync.tick()
        TimerTool.tick()
        b.dienstPruefen(b.url)   // abgelaufene Freigaben (TikTok & Co.) schliessen
        guard s.enabled, s.focusGuard, mode == nil, AppStore.shared.setupDone else { return }
        let url = b.url
        let isWeb = url?.scheme == "http" || url?.scheme == "https"
        let watching = UIApplication.shared.applicationState == .active && Navigation.shared.tab == .browser
            && b.hasPage && b.blocked == nil && isWeb
        if !watching {
            away += 15
            if away >= 10 * 60 { distract = 0; browse = 0 }
            return
        }
        away = 0
        browse += 15
        Report.count("seconds", 15)
        let host = (url?.host ?? "").lowercased()
        let text = b.title + " " + (url?.absoluteString.removingPercentEncoding ?? "")
        let church = Self.hostIn(host, Self.churchSites)
            || Self.churchWords.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil
        if !church && Self.hostIn(host, Self.distractSites + s.focusSites) {
            distract += 15
            lastHost = host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
        }
        if Date() < graceUntil { return }
        // In schwierigen Zeiten ist Lumen strenger (wie am Mac).
        let risky = Risk.now(leadMinutes: 0) != nil
        let mins = max(1, risky ? min(5, s.focusMinutes) : s.focusMinutes)
        let longMins = risky ? min(20, s.focusLongMinutes) : s.focusLongMinutes
        if distract >= mins * 60 {
            focusKind = "distract"
            open("focus", extra: ["kind": "distract", "minutes": distract / 60, "host": lastHost])
        } else if longMins > 0 && browse >= longMins * 60 {
            focusKind = "long"
            open("focus", extra: ["kind": "long", "minutes": browse / 60])
        }
    }
}
