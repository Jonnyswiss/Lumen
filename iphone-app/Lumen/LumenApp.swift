import SwiftUI
import UserNotifications

/// Mitteilungen (Timer, Wecker, Aufgaben) auch zeigen und hörbar machen, während Lumen offen ist,
/// und ein Tipp auf eine Timer-Mitteilung öffnet den Timer.
final class Mitteilungen: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Mitteilungen()
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let id = response.notification.request.identifier
        await MainActor.run {
            if id.hasPrefix("lumen.timer") || id.hasPrefix("lumen.wecker") { Navigation.shared.openSeite("timer") }
            else if id.hasPrefix("lumen.aufgabe") { Navigation.shared.openSeite("aufgaben") }
            else if id == "lumen.abend" || id == "lumen.morgen" { Navigation.shared.openJournal() }
        }
    }
}

@main
struct LumenApp: App {
    init() { UNUserNotificationCenter.current().delegate = Mitteilungen.shared }
    @StateObject private var store = AppStore.shared
    @StateObject private var nav = Navigation.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(nav)
                .tint(Theme.accent)
        }
    }
}

/// Wechselt zwischen den Bereichen der App.
@MainActor
final class Navigation: ObservableObject {
    static let shared = Navigation()
    enum Tab: Hashable { case start, browser, day, plan, more }
    enum DayPage: Hashable { case journal, bible }

    @Published var tab: Tab = .start
    /// Hell oder dunkel (Darstellung): creme, weiss, dunkel oder system
    @Published var thema: String = Look.thema { didSet { Theme.thema = thema } }
    var farbschema: ColorScheme? { thema == "dunkel" ? .dark : thema == "system" ? nil : .light }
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
    @Published var showKarte = false
    @Published var showAufgaben = false
    @Published var showTimer = false
    @Published var showSettings = false
    @Published var showProgramm = false {
        didSet { if showProgramm { showProgramm = false; tab = .plan; programmPage.load("programm.html") } }
    }
    /// Weitere Lumen-Seiten als Blatt (Patron, Dokumente, Übersetzer, Nachschlagen, Werkzeuge …)
    struct Blatt: Identifiable { let id: String }
    @Published var blatt: Blatt?
    private var blattSeiten: [String: PageModel] = [:]
    func seite(_ name: String) -> PageModel {
        if let p = blattSeiten[name] { return p }
        let p = PageModel(start: name + ".html")
        blattSeiten[name] = p
        return p
    }
    lazy var mehrPage = PageModel(start: "mehr.html")
    lazy var aufgabenPage = PageModel(start: "aufgaben.html")
    lazy var timerPage = PageModel(start: "timer.html")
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
    /// Nach einem Moduswechsel: Startseite, Tagebuch und Plan neu laden
    func neuLaden() {
        for p in [startPage, journal, programmPage, mehrPage] { p.webView.reload() }
    }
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
        showAufgaben = false
        showTimer = false
        showSettings = false
        blatt = nil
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
    /// Seiten aus der Mac-Seitenleiste (ui 'seite')
    func openSeite(_ name: String) {
        closePages()
        switch name {
        case "tagebuch": openJournal()
        case "bibel": openBible("")
        case "nachrichten": openInBrowser("https://www.srf.ch/news")
        case "settings": showSettings = true
        case "programm": showProgramm = true
        case "heute": showHeute = true
        case "kalender": showCalendar = true
        case "statistik": showStatistik = true
        case "karte": showKarte = true
        case "wetter": showWetter = true
        case "fokuszeiten": showFokus = true
        case "aufgaben": showAufgaben = true
        case "timer": showTimer = true
        case "darstellung": showLook = true
        case "hilfe": showHelp = true
        case "status": showStatus = true
        case "home": tab = .start
        default:
            if name.hasPrefix("w_"), let u = WebApps.url(name) { openInBrowser(u); break }
            if let u = Messenger.urls[name], Messenger.an.contains(name) { openInBrowser(u); break }
            if name == "touchid" {
                Task { @MainActor in try? await Task.sleep(nanoseconds: 350_000_000); self.blatt = Blatt(id: name) }
                break
            }
            let erlaubt = ["patron", "profil", "haushalt", "rechner", "qr", "notizen", "dokumente", "uebersetzer", "nachschlagen", "werkzeuge", "datenschutz", "warum"]
            guard erlaubt.contains(name) else { break }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 350_000_000)   // erst das alte Blatt schliessen lassen
                self.seite(name).load(name + ".html")
                self.blatt = Blatt(id: name)
            }
        }
    }
    /// Notfall: Browser 12 Minuten sperren und die Hilfe zeigen (wie am Mac).
    func openSOS() {
        Guard.shared.startSos()
    }
}

/// Eingebaute Seite als Blatt, immer mit sichtbarem „Fertig“ (wie der Zurück-Knopf am Mac).
struct SheetPage: View {
    let model: PageModel
    /// Privater Bereich (Face ID / eigener Code), z. B. "notizen"
    var bereich: String = ""
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        PrivatTor(bereich: bereich) { PageContainer(model: model) }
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
    @Environment(\.scenePhase) private var scenePhase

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
                    PlanView()
                        .tabItem { Label("Mein Plan", systemImage: "flag") }
                        .tag(Navigation.Tab.plan)
                    MoreView()
                        .tabItem { Label("Mehr", systemImage: "square.grid.2x2") }
                        .tag(Navigation.Tab.more)
                }
            } else {
                SetupWizard()
            }
        }
        .preferredColorScheme(nav.farbschema)
        .onAppear {
            Theme.thema = nav.thema
            Guard.shared.start()
            LumenCalendar.erinnerungenPlanen()
            #if DEBUG
            Vorschau.anwenden(store: store, nav: nav)
            #endif
            if store.setupDone { nav.introOnce() }
        }
        .onChange(of: store.setupDone) { _, done in if done { nav.introOnce() } }
        .onChange(of: scenePhase) { _, p in Privat.shared.phase(p) }
        .sheet(isPresented: $nav.showHelp) {
            SheetPage(model: nav.helpPage)
        }
        .sheet(isPresented: $nav.showCalendar) {
            SheetPage(model: nav.calendarPage, bereich: "kalender")
                .onAppear { nav.calendarPage.run("typeof load === 'function' && load()") }
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $nav.showKarte) {
            SheetPage(model: nav.kartePage)
        }
        .sheet(isPresented: $nav.showAufgaben) {
            SheetPage(model: nav.aufgabenPage, bereich: "aufgaben")
                .onAppear { nav.aufgabenPage.load("aufgaben.html") }
        }
        .sheet(isPresented: $nav.showTimer) {
            SheetPage(model: nav.timerPage)
                .onAppear { nav.timerPage.run("typeof load === 'function' && load()") }
        }
        .sheet(item: $nav.blatt) { b in
            if b.id == "touchid" { PrivatEinstellungen() } else { SheetPage(model: nav.seite(b.id), bereich: b.id) }
        }
        .sheet(isPresented: $nav.showSettings) {
            SettingsView()
                .environmentObject(AppStore.shared)
                .environmentObject(nav)
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $nav.showStatistik) {
            SheetPage(model: nav.statistikPage, bereich: "statistik")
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

/// Tab «Mein Plan» (wie die Mac-Seite programm.html)
struct PlanView: View {
    @EnvironmentObject var nav: Navigation

    var body: some View {
        PageContainer(model: nav.programmPage)
            .background(Theme.bg)
            .onChange(of: nav.tab) { _, t in if t == .plan { nav.programmPage.load("programm.html") } }
    }
}

/// Tab «Mehr»: alle Werkzeuge wie in der Mac-Seitenleiste, mit Suche (Seite mehr.html)
struct MoreView: View {
    @EnvironmentObject var nav: Navigation

    var body: some View {
        PageContainer(model: nav.mehrPage)
            .background(Theme.bg)
            .onChange(of: nav.tab) { _, t in if t == .more { nav.mehrPage.run("typeof neu === 'function' && neu()") } }
    }
}

#if DEBUG
/// Nur für die Bauprüfung auf GitHub: «-LumenVorschau mehr» öffnet direkt eine Seite für ein Bildschirmfoto.
@MainActor
enum Vorschau {
    static func anwenden(store: AppStore, nav: Navigation) {
        guard let v = UserDefaults.standard.string(forKey: "LumenVorschau"), !v.isEmpty else { return }
        if v == "einrichtung" { return }
        store.setupDone = true
        UserDefaults.standard.set(true, forKey: "einfuehrungGezeigt")
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 600_000_000)
            switch v {
            case "start": nav.tab = .start
            case "mehr": nav.tab = .more
            case "tagebuch": nav.openJournal()
            case "plan": nav.tab = .plan
            case "browser": nav.tab = .browser
            default: nav.openSeite(v)
            }
        }
    }
}
#endif
