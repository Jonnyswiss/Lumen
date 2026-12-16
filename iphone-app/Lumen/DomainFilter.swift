import Foundation

// Adressfilter: Sperrliste, Stichwörter, eigene Listen und SafeSearch – alles lokal.
// Gleiche Regeln wie in der Mac-App (lib/filter.js).

enum FilterDecision: Equatable {
    case allow
    case block
    case redirect(URL)
}

final class DomainFilter: @unchecked Sendable {
    static let shared = DomainFilter()

    private let queue = DispatchQueue(label: "lumen.filter")
    private var base: Set<String>?
    private var extended: Set<String>?

    private static let keywords = try! NSRegularExpression(
        pattern: "(porn|hentai|xxx|nsfw|xvideo|xhamster|redtube|youporn|camgirl|livejasmin|chaturbate|stripchat|bongacams|erotik|erotic|fetish|bdsm|onlyfans|fansly|seitensprung|sexkontakt|sexdate|swinger|escort)",
        options: [.caseInsensitive])

    /// Lädt die Listen im Hintergrund, damit die erste Seite nicht warten muss.
    func prepare(_ s: FilterSettings) {
        queue.async {
            if s.blockDomains && self.base == nil { self.base = Self.loadBase() }
            if s.blockDomains && s.blockExtended && self.extended == nil { self.extended = Self.loadExtended() }
        }
    }

    private static func lines(_ text: String) -> Set<String> {
        Set(text.split(separator: "\n").map { String($0) })
    }
    private static func loadBase() -> Set<String> {
        guard let text = try? String(contentsOf: Bundle.main.resourceURL!.appendingPathComponent("Web/domains.txt"),
                                     encoding: .utf8) else { return [] }
        return lines(text)
    }
    private static func loadExtended() -> Set<String> {
        guard let data = try? Data(contentsOf: Bundle.main.resourceURL!.appendingPathComponent("Web/domains_extended.deflate")),
              let raw = try? (data as NSData).decompressed(using: .zlib) as Data,
              let text = String(data: raw, encoding: .utf8) else { return [] }
        return lines(text)
    }

    private static func inSet(_ host: String, _ set: Set<String>) -> Bool {
        let parts = host.split(separator: ".")
        guard parts.count >= 2 else { return false }
        for i in 0..<(parts.count - 1) where set.contains(parts[i...].joined(separator: ".")) { return true }
        return false
    }

    static func hostMatches(_ host: String, _ list: [String]) -> Bool {
        let h = host.lowercased()
        return list.contains { h == $0 || h.hasSuffix("." + $0) }
    }

    static func cleanHost(_ url: URL) -> String {
        var h = (url.host ?? "").lowercased()
        if h.hasPrefix("www.") { h.removeFirst(4) }
        return h
    }

    func check(_ url: URL, _ s: FilterSettings) -> FilterDecision {
        guard let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https" else { return .allow }
        guard s.enabled else { return .allow }
        let host = Self.cleanHost(url)
        if Self.hostMatches(host, s.allowlist) { return .allow }
        if Self.hostMatches(host, s.blocklist) { return .block }
        if s.blockKeywords,
           Self.keywords.firstMatch(in: host, range: NSRange(host.startIndex..., in: host)) != nil { return .block }
        if s.blockDomains {
            let sets: [Set<String>] = queue.sync {
                if base == nil { base = Self.loadBase() }
                if s.blockExtended && extended == nil { extended = Self.loadExtended() }
                return s.blockExtended ? [base!, extended!] : [base!]
            }
            if sets.contains(where: { Self.inSet(host, $0) }) { return .block }
        }
        if s.safeSearch, let r = Self.safeSearch(url, host: host) { return .redirect(r) }
        return .allow
    }

    private static func setParam(_ url: URL, _ key: String, _ value: String) -> URL? {
        guard var c = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
        var items = c.queryItems ?? []
        if items.contains(where: { $0.name == key && $0.value == value }) { return nil }
        items.removeAll { $0.name == key }
        items.append(URLQueryItem(name: key, value: value))
        c.queryItems = items
        return c.url
    }

    private static func has(_ url: URL, _ key: String) -> Bool {
        URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.contains { $0.name == key } ?? false
    }

    static func safeSearch(_ url: URL, host: String) -> URL? {
        let path = url.path
        if host.range(of: "^google\\.[a-z.]+$", options: .regularExpression) != nil,
           path.hasPrefix("/search") || path.hasPrefix("/images") { return setParam(url, "safe", "active") }
        if host == "bing.com", path.contains("search") { return setParam(url, "adlt", "strict") }
        if host == "duckduckgo.com" || host == "html.duckduckgo.com", has(url, "q") { return setParam(url, "kp", "1") }
        if host == "search.yahoo.com", has(url, "p") { return setParam(url, "vm", "r") }
        if host == "ecosia.org", has(url, "q") { return setParam(url, "safesearch", "strict") }
        return nil
    }
}
