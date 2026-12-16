import SwiftUI

@main
struct LumenApp: App {
    @StateObject private var store = AppStore.shared
    @StateObject private var nav = Navigation.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(nav)
                .tint(Theme.accent)
                .preferredColorScheme(.light)
        }
    }
}

/// Wechselt zwischen den Bereichen der App.
@MainActor
final class Navigation: ObservableObject {
    static let shared = Navigation()
    enum Tab: Hashable { case start, browser, day, settings }
    enum DayPage: Hashable { case journal, bible }

    @Published var tab: Tab = .start
    @Published var dayPage: DayPage = .journal
    lazy var journal = PageModel(start: "tagebuch.html")
    lazy var startPage = PageModel(start: "start.html")
    lazy var blockedPage = PageModel(start: "blocked.html")
    lazy var historyPage = PageModel(start: "verlauf.html")
    @Published var showHistory = false
    lazy var bible = PageModel(start: "bibel.html")

    func openInBrowser(_ input: String) {
        tab = .browser
        BrowserModel.shared.open(input)
    }
    func openInBrowser(url: URL) {
        tab = .browser
        BrowserModel.shared.open(url: url)
    }
    func openJournal() {
        tab = .day
        dayPage = .journal
    }
    /// ref z. B. "#Mt/5/8" (wie am Mac) oder leer.
    func openBible(_ ref: String) {
        tab = .day
        dayPage = .bible
        if !ref.isEmpty { bible.load("bibel.html" + ref) }
    }
    /// Notfall: Browser 12 Minuten sperren und die Hilfe zeigen (wie am Mac).
    func openSOS() {
        Guard.shared.startSos()
    }
}

struct RootView: View {
    @EnvironmentObject var store: AppStore
    @EnvironmentObject var nav: Navigation

    var body: some View {
        ZStack {
            ClassifierHost().frame(width: 4, height: 4).allowsHitTesting(false)
            if store.setupDone {
                TabView(selection: $nav.tab) {
                    StartView()
                        .tabItem { Label("Start", systemImage: "house") }
                        .tag(Navigation.Tab.start)
                    BrowserView()
                        .tabItem { Label("Browser", systemImage: "globe") }
                        .tag(Navigation.Tab.browser)
                    DayView()
                        .tabItem { Label("Mein Tag", systemImage: "sun.max") }
                        .tag(Navigation.Tab.day)
                    SettingsView()
                        .tabItem { Label("Einstellungen", systemImage: "gearshape") }
                        .tag(Navigation.Tab.settings)
                }
            } else {
                SetupWizard()
            }
        }
        .onAppear { Guard.shared.start() }
    }
}
