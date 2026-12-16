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
    @Published var showHelp = false
    @Published var showStatus = false
    @Published var showCalendar = false
    @Published var showLook = false
    @Published var showWarum = false
    @Published var showHeute = false
    @Published var showFokus = false
    @Published var showWetter = false
    @Published var showStatistik = false
    @Published var showProgramm = false
    @Published var showKarte = false
    lazy var kartePage = PageModel(start: "karte.html")
    lazy var programmPage = PageModel(start: "programm.html")
    lazy var statistikPage = PageModel(start: "statistik.html")
    lazy var wetterPage = PageModel(start: "wetter.html")
    lazy var fokusPage = PageModel(start: "fokuszeiten.html")
    lazy var heutePage = PageModel(start: "heute.html")
    lazy var warumPage = PageModel(start: "warum.html")
    lazy var lookPage = PageModel(start: "darstellung.html")
    lazy var calendarPage = PageModel(start: "kalender.html")
    lazy var helpPage = PageModel(start: "hilfe.html")
    lazy var statusPage = PageModel(start: "status.html")
    func closePages() {
        showCalendar = false
        showLook = false
        showWarum = false
        showHeute = false
        showFokus = false
        showWetter = false
        showStatistik = false
        showProgramm = false
        showKarte = false
        showHelp = false
        showStatus = false
    }
    /// Einführung einmal nach der Einrichtung zeigen (wie am Mac).
    func introOnce() {
        let k = "einfuehrungGezeigt"
        guard !UserDefaults.standard.bool(forKey: k) else { return }
        UserDefaults.standard.set(true, forKey: k)
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 800_000_000)
            self.showHelp = true
        }
    }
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

/// Eingebaute Seite als Blatt, immer mit sichtbarem „Fertig“ (wie der Zurück-Knopf am Mac).
struct SheetPage: View {
    let model: PageModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        PageContainer(model: model)
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack {
                    Button { dismiss() } label: { Label("Fertig", systemImage: "chevron.left") }
                        .font(.body.weight(.semibold))
                        .padding(.horizontal, 18).padding(.vertical, 10)
                    Spacer()
                }
                .background(Theme.bg)
            }
            .presentationDragIndicator(.visible)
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
        .onAppear {
            Guard.shared.start()
            if store.setupDone { nav.introOnce() }
        }
        .onChange(of: store.setupDone) { _, done in if done { nav.introOnce() } }
        .sheet(isPresented: $nav.showHelp) {
            SheetPage(model: nav.helpPage)
        }
        .sheet(isPresented: $nav.showCalendar) {
            SheetPage(model: nav.calendarPage)
                .onAppear { nav.calendarPage.run("typeof load === 'function' && load()") }
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $nav.showKarte) {
            SheetPage(model: nav.kartePage)
        }
        .sheet(isPresented: $nav.showProgramm) {
            SheetPage(model: nav.programmPage)
                .onAppear { nav.programmPage.load("programm.html") }
        }
        .sheet(isPresented: $nav.showStatistik) {
            SheetPage(model: nav.statistikPage)
                .onAppear { nav.statistikPage.load("statistik.html") }
        }
        .sheet(isPresented: $nav.showWetter) {
            SheetPage(model: nav.wetterPage)
        }
        .sheet(isPresented: $nav.showFokus) {
            SheetPage(model: nav.fokusPage)
                .onAppear { nav.fokusPage.run("typeof load === 'function' && load()") }
        }
        .sheet(isPresented: $nav.showHeute) {
            SheetPage(model: nav.heutePage)
                .onAppear { nav.heutePage.load("heute.html") }
        }
        .sheet(isPresented: $nav.showWarum) {
            SheetPage(model: nav.warumPage)
        }
        .sheet(isPresented: $nav.showLook) {
            SheetPage(model: nav.lookPage)
        }
        .sheet(isPresented: $nav.showStatus) {
            SheetPage(model: nav.statusPage)
                .onAppear { nav.statusPage.run("typeof load === 'function' && load()") }
                .presentationDragIndicator(.visible)
        }
    }
}
