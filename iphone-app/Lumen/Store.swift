import Foundation
import CryptoKit
import SwiftUI

// Alle Einstellungen und Daten der App. Alles bleibt auf dem iPhone.

struct FilterSettings: Codable, Equatable {
    var enabled = true
    var blockDomains = true
    var blockExtended = false
    var blockKeywords = true
    var safeSearch = true
    var imageFilter = true
    var videoFilter = true
    var textFilter = true
    var strict = true
    var blockMediaDownloads = true
    var allowlist: [String] = []
    var blocklist: [String] = []
    var focusGuard = true
    var focusMinutes = 15          // Minuten auf ablenkenden Seiten bis zur Unterbrechung
    var focusLongMinutes = 60      // Minuten Surfen am Stück bis zur Pausen-Frage (0 = aus)
    var focusSites: [String] = []  // zusätzliche ablenkende Seiten
    var eveningFrom = ""           // Abendruhe ab (z. B. "21:30"), leer = aus
    var eveningTo = "06:00"
    var youtubeRuhig = true        // YouTube in Ruhe (wie Mac 1.22)
    var shopMode = true            // Einkaufen in Kleidergeschäften (wie Mac 1.14)
    var riskLearning = true        // schwierige Zeiten lernen und dann strenger sein
    var reportEmail = ""           // Wochenbericht an die Vertrauensperson
    var reportDay = 1              // 0 = Sonntag, 1 = Montag …
    var dienstRegeln: [String: String] = [:]   // Schutzregeln je Dienst (offen, schutz, freigabe, zu), nur Abweichungen
    var messenger: [String] = []               // gewählte Messenger (am iPhone: nur Telegram im Browser)
    var modus = "kampf"            // «kampf» oder «glaube» (Sicher surfen und im Glauben wachsen, wie Mac 1.51)

    init() {}

    // Fehlende Werte (z. B. nach einem Update) bekommen den Standardwert.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = FilterSettings()
        enabled = try c.decodeIfPresent(Bool.self, forKey: .enabled) ?? d.enabled
        blockDomains = try c.decodeIfPresent(Bool.self, forKey: .blockDomains) ?? d.blockDomains
        blockExtended = try c.decodeIfPresent(Bool.self, forKey: .blockExtended) ?? d.blockExtended
        blockKeywords = try c.decodeIfPresent(Bool.self, forKey: .blockKeywords) ?? d.blockKeywords
        safeSearch = try c.decodeIfPresent(Bool.self, forKey: .safeSearch) ?? d.safeSearch
        imageFilter = try c.decodeIfPresent(Bool.self, forKey: .imageFilter) ?? d.imageFilter
        videoFilter = try c.decodeIfPresent(Bool.self, forKey: .videoFilter) ?? d.videoFilter
        textFilter = try c.decodeIfPresent(Bool.self, forKey: .textFilter) ?? d.textFilter
        strict = try c.decodeIfPresent(Bool.self, forKey: .strict) ?? d.strict
        blockMediaDownloads = try c.decodeIfPresent(Bool.self, forKey: .blockMediaDownloads) ?? d.blockMediaDownloads
        allowlist = try c.decodeIfPresent([String].self, forKey: .allowlist) ?? d.allowlist
        blocklist = try c.decodeIfPresent([String].self, forKey: .blocklist) ?? d.blocklist
        focusGuard = try c.decodeIfPresent(Bool.self, forKey: .focusGuard) ?? d.focusGuard
        focusMinutes = try c.decodeIfPresent(Int.self, forKey: .focusMinutes) ?? d.focusMinutes
        focusLongMinutes = try c.decodeIfPresent(Int.self, forKey: .focusLongMinutes) ?? d.focusLongMinutes
        focusSites = try c.decodeIfPresent([String].self, forKey: .focusSites) ?? d.focusSites
        eveningFrom = try c.decodeIfPresent(String.self, forKey: .eveningFrom) ?? d.eveningFrom
        eveningTo = try c.decodeIfPresent(String.self, forKey: .eveningTo) ?? d.eveningTo
        riskLearning = try c.decodeIfPresent(Bool.self, forKey: .riskLearning) ?? d.riskLearning
        shopMode = try c.decodeIfPresent(Bool.self, forKey: .shopMode) ?? d.shopMode
        youtubeRuhig = try c.decodeIfPresent(Bool.self, forKey: .youtubeRuhig) ?? d.youtubeRuhig
        reportEmail = try c.decodeIfPresent(String.self, forKey: .reportEmail) ?? d.reportEmail
        reportDay = try c.decodeIfPresent(Int.self, forKey: .reportDay) ?? d.reportDay
        modus = try c.decodeIfPresent(String.self, forKey: .modus) ?? d.modus
        dienstRegeln = try c.decodeIfPresent([String: String].self, forKey: .dienstRegeln) ?? d.dienstRegeln
        messenger = try c.decodeIfPresent([String].self, forKey: .messenger) ?? d.messenger
    }
}

struct Bookmark: Codable, Identifiable, Hashable {
    var id = UUID()
    var title: String
    var url: String
}

struct Stats: Codable, Equatable {
    var pages = 0
    var images = 0
}

struct LockData: Codable, Equatable {
    var pinHash: String?
    var pinSalt: String?
}

enum Day {
    static let formatter: DateFormatter = {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()
    static func key(_ date: Date = Date()) -> String { formatter.string(from: date) }
    static func date(_ key: String) -> Date? { formatter.date(from: key) }
}

@MainActor
final class AppStore: ObservableObject {
    static let shared = AppStore()

    @Published var settings: FilterSettings { didSet { save(settings, "settings") ; DomainFilter.shared.prepare(settings) } }
    @Published var bookmarks: [Bookmark] { didSet { save(bookmarks, "bookmarks") } }
    @Published var stats: Stats { didSet { save(stats, "stats") } }
    @Published private(set) var lock: LockData { didSet { save(lock, "lock") } }
    @Published var setupDone: Bool { didSet { UserDefaults.standard.set(setupDone, forKey: "setupDone") } }
    @Published private(set) var unlockedUntil = Date.distantPast

    static let unlockMinutes = 5.0

    private init() {
        settings = Self.load("settings") ?? FilterSettings()
        bookmarks = Self.load("bookmarks") ?? [
            Bookmark(title: "catholon.com", url: "https://catholon.com/"),
            Bookmark(title: "Tagesevangelium", url: "https://www.vaticannews.va/de/tagesevangelium.html"),
            Bookmark(title: "Nachrichten", url: "https://www.srf.ch/news")
        ]
        stats = Self.load("stats") ?? Stats()
        lock = Self.load("lock") ?? LockData()
        setupDone = UserDefaults.standard.bool(forKey: "setupDone")
        DomainFilter.shared.prepare(settings)
    }

    // MARK: Speichern

    private static var dir: URL {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }
    private static func load<T: Decodable>(_ name: String) -> T? {
        guard let data = try? Data(contentsOf: dir.appendingPathComponent(name + ".json")) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }
    private func save<T: Encodable>(_ value: T, _ name: String) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        try? data.write(to: Self.dir.appendingPathComponent(name + ".json"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    // MARK: Passwort der Vertrauensperson

    var hasPin: Bool { lock.pinHash != nil }
    var isUnlocked: Bool { !hasPin || Date() < unlockedUntil }

    nonisolated private static func hash(_ pin: String, salt: String) -> String {
        var digest = Data(SHA256.hash(data: Data((salt + ":" + pin).utf8)))
        for _ in 0..<20000 { digest = Data(SHA256.hash(data: digest)) }
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    /// Prüft das Passwort. Bei Erfolg bleiben die Einstellungen 5 Minuten offen.
    func unlock(_ pin: String) async -> Bool {
        guard let h = lock.pinHash, let salt = lock.pinSalt else { return true }
        let ok = await Task.detached { Self.hash(pin, salt: salt) == h }.value
        if ok {
            finishChanges()
            unlockedUntil = Date().addingTimeInterval(Self.unlockMinutes * 60)
        } else {
            try? await Task.sleep(nanoseconds: 1_500_000_000) // bremst Ausprobieren
        }
        return ok
    }

    func lockNow() {
        unlockedUntil = .distantPast
        finishChanges()
    }

    // Für den Wochenbericht: wurden Einstellungen geändert oder der Schutz gelockert? (nur Zahlen)
    private var changeBase: FilterSettings?
    /// Eine Freigabe zählt im Bericht separat, nicht als Änderung.
    func forgetChanges() { changeBase = nil }
    func finishChanges() {
        guard let a = changeBase else { return }
        changeBase = nil
        let b = settings
        guard a != b else { return }
        let off: [KeyPath<FilterSettings, Bool>] = [\.enabled, \.imageFilter, \.textFilter, \.videoFilter, \.safeSearch, \.blockDomains, \.focusGuard, \.riskLearning, \.youtubeRuhig]
        let looser = off.contains { a[keyPath: $0] && !b[keyPath: $0] }
            || Set(b.allowlist).subtracting(a.allowlist).count > 0
            || (a.strict && !b.strict)
            || (!a.shopMode && b.shopMode)
            || (a.modus != "glaube" && b.modus == "glaube")
            || Dienste.lockerer(a.dienstRegeln, b.dienstRegeln)
        Report.count("aenderungen")
        if looser { Report.count("gelockert") }
    }

    @discardableResult
    func setPin(_ pin: String) async -> Bool {
        guard isUnlocked || !setupDone, pin.count >= 6 else { return false }
        let salt = UUID().uuidString
        let h = await Task.detached { Self.hash(pin, salt: salt) }.value
        lock = LockData(pinHash: h, pinSalt: salt)
        return true
    }

    /// Nur während der Einrichtung oder wenn entsperrt.
    func updateSettings(force: Bool = false, _ change: (inout FilterSettings) -> Void) {
        guard force || isUnlocked || !setupDone else { return }
        if setupDone && changeBase == nil && !force { changeBase = settings }
        var s = settings
        change(&s)
        s.allowlist = Self.cleanDomains(s.allowlist)
        s.blocklist = Self.cleanDomains(s.blocklist)
        s.focusSites = Self.cleanDomains(s.focusSites)
        s.reportEmail = s.reportEmail.trimmingCharacters(in: .whitespaces)
        if s.reportEmail.range(of: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", options: .regularExpression) == nil { s.reportEmail = "" }
        s.reportDay = max(0, min(6, s.reportDay))
        settings = s
    }

    nonisolated static func normalizeDomain(_ input: String) -> String {
        var d = input.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if d.isEmpty { return "" }
        if d.contains("://"), let h = URL(string: d)?.host { d = h }
        if d.hasPrefix("*.") { d.removeFirst(2) }
        if d.hasPrefix("www.") { d.removeFirst(4) }
        if let slash = d.firstIndex(of: "/") { d = String(d[..<slash]) }
        if let colon = d.firstIndex(of: ":") { d = String(d[..<colon]) }
        let ok = d.range(of: "^[a-z0-9.-]+\\.[a-z0-9-]+$", options: .regularExpression) != nil
        return ok ? d : ""
    }
    nonisolated static func cleanDomains(_ list: [String]) -> [String] {
        var seen = Set<String>()
        return list.map(normalizeDomain).filter { !$0.isEmpty && seen.insert($0).inserted }
    }

    // MARK: Lesezeichen

    func isBookmarked(_ url: URL?) -> Bool {
        guard let s = url?.absoluteString else { return false }
        return bookmarks.contains { $0.url == s }
    }
    func toggleBookmark(url: URL?, title: String) {
        guard let url else { return }
        let s = url.absoluteString
        if let i = bookmarks.firstIndex(where: { $0.url == s }) { bookmarks.remove(at: i) }
        else { bookmarks.append(Bookmark(title: title.isEmpty ? (url.host ?? s) : title, url: s)) }
    }

}
