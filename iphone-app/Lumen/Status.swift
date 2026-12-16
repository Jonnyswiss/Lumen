import Foundation

/// Daten für die Status-Seite (status.html aus der Mac-App). Am iPhone gibt es keinen Wächter-Dienst,
/// darum mac = false (die Karte „Schutz“ bleibt verborgen).
@MainActor
enum StatusInfo {
    static func get() async -> [String: Any] {
        let s = AppStore.shared.settings
        var listDate: Any = NSNull()
        if let u = Bundle.main.url(forResource: "domains", withExtension: "txt", subdirectory: "Web"),
           let d = (try? FileManager.default.attributesOfItem(atPath: u.path))?[.modificationDate] as? Date {
            listDate = d.timeIntervalSince1970 * 1000
        }
        let st = Sync.state
        return [
            "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "",
            "latest": NSNull(), "mac": false,
            "enabled": s.enabled, "imageFilter": s.imageFilter, "textFilter": s.textFilter, "videoFilter": s.videoFilter,
            "safeSearch": s.safeSearch, "blockDomains": s.blockDomains, "blockExtended": s.blockExtended,
            "listDate": listDate, "hasPin": AppStore.shared.hasPin,
            "protected": false, "daemon": false, "alive": false, "lastBeat": 0, "hosts": false, "defaultBrowser": NSNull(),
            "sync": ["on": st.on, "last": st.last, "error": st.error] as [String: Any],
            "lastBackup": Diary.shared.config["lastBackup"] as? String ?? ""
        ]
    }
}
