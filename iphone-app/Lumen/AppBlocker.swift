import SwiftUI
import FamilyControls
import ManagedSettings

// Apps auf dem iPhone direkt in Lumen sperren oder freigeben.
// Apple erlaubt das nur über die Bildschirmzeit-Schnittstelle (Family Controls):
// Lumen sieht die Apps nicht selbst, sondern zeigt Apples eigene App-Liste.
// Dafür braucht es das bezahlte Apple-Entwicklerkonto und die Fähigkeit „Family Controls“ in Xcode.

@MainActor
final class AppBlocker: ObservableObject {
    static let shared = AppBlocker()

    @Published var selection = FamilyActivitySelection()
    @Published private(set) var authorized = false
    @Published var message = ""
    @Published var adultContent: Bool = UserDefaults.standard.object(forKey: "lumen.adult") as? Bool ?? true {
        didSet { UserDefaults.standard.set(adultContent, forKey: "lumen.adult"); apply() }
    }
    private let managed = ManagedSettingsStore()

    private let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("apps.json")
    }()

    private init() {
        if let d = try? Data(contentsOf: file), let s = try? JSONDecoder().decode(FamilyActivitySelection.self, from: d) {
            selection = s
        }
        authorized = AuthorizationCenter.shared.authorizationStatus == .approved
    }

    func authorize() async {
        do {
            try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            authorized = AuthorizationCenter.shared.authorizationStatus == .approved
            message = ""
            apply()
        } catch {
            authorized = false
            message = "Das iPhone hat den Zugriff nicht erlaubt. Meist fehlt noch das Apple-Entwicklerkonto mit der Fähigkeit „Family Controls“ (siehe Anleitung)."
        }
    }

    /// Gesperrte Apps zeigen beim Öffnen einen Lumen-Hinweis; Lumen selbst lässt sich nicht löschen.
    func apply() {
        guard authorized else { return }
        managed.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        managed.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
        managed.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        managed.application.denyAppRemoval = true
        // Inhalte ab 18 in Apple-Apps (Bücher, Apple TV, Musik, Podcasts, App Store, Safari)
        if adultContent {
            managed.media.maxAllowedTVShowRating = 400          // Apple-Skala: Filme ab 18 gesperrt (Annahme, auf dem Gerät prüfen)
            managed.media.maxAllowedMovieRating = 400
            managed.media.denyExplicitContent = true            // Musik, Podcasts, Bücher
            managed.media.denyBookstoreErotica = true
            managed.appStore.maxAllowedRating = 600             // Apple-Skala: Apps bis 17+, keine 18+-Apps
            managed.webContent.blockedByFilter = .auto()        // Safari: Websites für Erwachsene
        } else {
            managed.media.maxAllowedTVShowRating = nil
            managed.media.maxAllowedMovieRating = nil
            managed.media.denyExplicitContent = nil
            managed.media.denyBookstoreErotica = nil
            managed.appStore.maxAllowedRating = nil
            managed.webContent.blockedByFilter = nil
        }
        if let d = try? JSONEncoder().encode(selection) { try? d.write(to: file, options: .atomic) }
    }

    func unblock(_ token: ApplicationToken) {
        selection.applicationTokens.remove(token)
        apply()
    }

    func unblockCategory(_ token: ActivityCategoryToken) {
        selection.categoryTokens.remove(token)
        apply()
    }
}

struct AppsView: View {
    @ObservedObject var blocker = AppBlocker.shared
    @State private var picking = false

    var body: some View {
        List {
            if !blocker.authorized {
                Section {
                    Text("Damit Lumen Apps wie Bücher oder Apple TV sperren kann, muss das iPhone einmal den Zugriff auf die Bildschirmzeit erlauben.")
                        .foregroundStyle(Theme.text)
                    Button("Zugriff erlauben") { Task { await blocker.authorize() } }
                    if !blocker.message.isEmpty {
                        Text(blocker.message).font(.footnote).foregroundStyle(Theme.bad)
                    }
                } footer: {
                    Text("Apple lässt keine App frei alle Apps auflisten. Lumen zeigt dafür Apples eigene Liste deiner Apps. Das geht nur mit dem bezahlten Apple-Entwicklerkonto.")
                }
                .listRowBackground(Theme.card)
            } else {
                Section {
                    Button { picking = true } label: { Label("Apps zum Sperren auswählen", systemImage: "checklist") }
                } footer: {
                    Text("In der Liste alle Apps ankreuzen, die gesperrt sein sollen. Lumen selbst kann nicht gelöscht werden, solange das aktiv ist.")
                }
                .listRowBackground(Theme.card)

                Section {
                    Toggle("Inhalte ab 18 sperren", isOn: $blocker.adultContent)
                } footer: {
                    Text("Gilt in Apple-Apps: Bücher, Apple TV, Musik, Podcasts, App Store und Safari. In Apps anderer Anbieter kann man den Inhalt nicht prüfen, nur die ganze App sperren.")
                }
                .listRowBackground(Theme.card)

                Section("Gesperrt") {
                    if blocker.selection.applicationTokens.isEmpty && blocker.selection.categoryTokens.isEmpty {
                        Text("Noch keine App gesperrt.").foregroundStyle(Theme.muted)
                    }
                    ForEach(Array(blocker.selection.categoryTokens), id: \.self) { t in
                        HStack {
                            Label(t)
                            Spacer()
                            Button("Freigeben") { blocker.unblockCategory(t) }.buttonStyle(.borderless)
                        }
                    }
                    ForEach(Array(blocker.selection.applicationTokens), id: \.self) { t in
                        HStack {
                            Label(t)
                            Spacer()
                            Button("Freigeben") { blocker.unblock(t) }.buttonStyle(.borderless)
                        }
                    }
                }
                .listRowBackground(Theme.card)
            }
        }
        .scrollContentBackground(.hidden)
        .background(Theme.bg)
        .navigationTitle("Apps sperren")
        .navigationBarTitleDisplayMode(.inline)
        .familyActivityPicker(isPresented: $picking, selection: $blocker.selection)
        .onChange(of: blocker.selection) { _, _ in blocker.apply() }
    }
}
