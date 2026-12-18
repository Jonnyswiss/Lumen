import SwiftUI

// Einstellungen: geschützt mit dem Passwort der Vertrauensperson (wie am Mac).

struct SettingsView: View {
    @EnvironmentObject var store: AppStore
    @State private var now = Date()
    private let timer = Timer.publish(every: 5, on: .main, in: .common).autoconnect()

    var body: some View {
        NavigationStack {
            Group {
                if store.isUnlocked { SettingsForm() } else { PinGate() }
            }
            .navigationTitle("Einstellungen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { Navigation.shared.showStatus = true } label: { Label("Status", systemImage: "checkmark.shield") }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { Navigation.shared.showHelp = true } label: { Label("Hilfe", systemImage: "questionmark.circle") }
                }
            }
        }
        .onReceive(timer) { now = $0 }   // sperrt nach 5 Minuten von selbst wieder
        .id(store.isUnlocked)
    }
}

struct PinGate: View {
    @EnvironmentObject var store: AppStore
    @State private var pin = ""
    @State private var wrong = false
    @State private var busy = false

    var body: some View {
        ZStack {
            Theme.background
            VStack(spacing: 18) {
                LumenLogo(size: 72)
                Text("Die Einstellungen sind geschützt")
                    .font(.title3.weight(.semibold)).foregroundStyle(Theme.text)
                Text("Bitte deine Vertrauensperson, das Lumen-Passwort einzugeben.")
                    .multilineTextAlignment(.center).foregroundStyle(Theme.muted)
                SecureField("Passwort", text: $pin)
                    .textContentType(.oneTimeCode)
                    .padding(12)
                    .background(Theme.card)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(wrong ? Theme.bad : Theme.border))
                    .onSubmit(check)
                if wrong { Text("Das Passwort stimmt nicht.").font(.footnote).foregroundStyle(Theme.bad) }
                Button(busy ? "Prüfe …" : "Entsperren", action: check)
                    .buttonStyle(LumenButtonStyle())
                    .disabled(pin.isEmpty || busy)
                Spacer()
                StatsLine()
            }
            .padding(28)
        }
    }

    private func check() {
        guard !pin.isEmpty, !busy else { return }
        busy = true
        Task {
            wrong = !(await store.unlock(pin))
            pin = ""
            busy = false
        }
    }
}

struct StatsLine: View {
    @EnvironmentObject var store: AppStore
    var body: some View {
        Text("Bisher ausgeblendet: \(store.stats.pages) Seiten, \(store.stats.images) Bilder")
            .font(.footnote).foregroundStyle(Theme.muted)
    }
}

struct SettingsForm: View {
    @EnvironmentObject var store: AppStore
    @State private var allow = ""
    @State private var block = ""
    @State private var focusSites = ""
    @State private var email = ""

    private static let hm: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "HH:mm"
        return f
    }()
    private func timeBinding(_ key: WritableKeyPath<FilterSettings, String>) -> Binding<Date> {
        Binding(get: { Self.hm.date(from: store.settings[keyPath: key]) ?? Self.hm.date(from: "21:30")! },
                set: { d in store.updateSettings { $0[keyPath: key] = Self.hm.string(from: d) } })
    }
    @State private var newPin = ""
    @State private var newPin2 = ""
    @State private var pinMsg = ""

    private func binding(_ key: WritableKeyPath<FilterSettings, Bool>) -> Binding<Bool> {
        Binding(get: { store.settings[keyPath: key] },
                set: { v in store.updateSettings { $0[keyPath: key] = v } })
    }

    @ViewBuilder private var section0: some View {
    Section {
        Toggle("Schutz eingeschaltet", isOn: binding(\.enabled))
        Picker("Strenge", selection: binding(\.strict)) {
            Text("Streng (empfohlen)").tag(true)
            Text("Normal").tag(false)
        }
    } footer: { Text("Streng blendet auch leicht bekleidete Bilder und anzügliche Texte aus.") }

    }

    @ViewBuilder private var section1: some View {
    Section("Seiten") {
        Toggle("Sperrliste (rund 45 000 Seiten)", isOn: binding(\.blockDomains))
        Toggle("Erweiterte Sperrliste (rund 900 000)", isOn: binding(\.blockExtended))
        Toggle("Stichwörter in Adressen", isOn: binding(\.blockKeywords))
        Toggle("Sichere Suche (Google, Bing, DuckDuckGo)", isOn: binding(\.safeSearch))
    }

    }

    @ViewBuilder private var section2: some View {
    Section {
        Toggle("Bilder prüfen", isOn: binding(\.imageFilter))
        Toggle("Videos prüfen", isOn: binding(\.videoFilter))
        Toggle(isOn: binding(\.youtubeRuhig)) {
            VStack(alignment: .leading, spacing: 2) {
                Text("YouTube in Ruhe")
                Text("Keine Empfehlungen auf der Startseite und neben dem Video, keine Shorts, kein automatisches nächstes Video, keine Kommentare. Suche, Abos und das Video selbst bleiben.")
                    .font(.caption).foregroundStyle(Theme.muted)
            }
        }
        Toggle(isOn: binding(\.shopMode)) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Einkaufen in Kleidergeschäften")
                Text("Erkennt Online-Shops und lässt dort Produktfotos und Begriffe wie «Unterwäsche» zu, damit du normal einkaufen kannst. Fotos mit Models in Unterwäsche bleiben verwischt, Eindeutiges bleibt gesperrt. In schwierigen Zeiten und in der Abendruhe gilt wieder die volle Strenge.")
                    .font(.caption).foregroundStyle(Theme.muted)
            }
        }
        Toggle("Texte prüfen", isOn: binding(\.textFilter))
        Toggle("Video-, Musik- und Archiv-Downloads sperren", isOn: binding(\.blockMediaDownloads))
    } header: { Text("Inhalte") } footer: {
        Text("Die Prüfung läuft ganz auf diesem iPhone. Sachliche Seiten zu Glauben, Aufklärung, Gesundheit oder Hilfe bleiben offen.")
    }

    }

    @ViewBuilder private var section3: some View {
    Section {
        TextEditor(text: $allow).frame(minHeight: 70).font(.footnote.monospaced())
        Button("Immer erlaubte Seiten speichern") {
            store.updateSettings { $0.allowlist = allow.split(whereSeparator: \.isNewline).map(String.init) }
            allow = store.settings.allowlist.joined(separator: "\n")
        }
    } header: { Text("Immer erlaubt (eine Adresse pro Zeile)") } footer: {
        Text("Auf diesen Seiten ist der Filter ganz aus. Nur für Seiten, denen du völlig vertraust.")
    }

    }

    @ViewBuilder private var section4: some View {
    Section {
        Toggle("Fokus-Wächter", isOn: binding(\.focusGuard))
        Stepper("Ablenkende Seiten: \(store.settings.focusMinutes) Min.",
                value: Binding(get: { store.settings.focusMinutes },
                               set: { v in store.updateSettings { $0.focusMinutes = v } }), in: 5...60, step: 5)
        Stepper(store.settings.focusLongMinutes == 0 ? "Pausen-Frage: aus" : "Pausen-Frage nach \(store.settings.focusLongMinutes) Min.",
                value: Binding(get: { store.settings.focusLongMinutes },
                               set: { v in store.updateSettings { $0.focusLongMinutes = v } }), in: 0...180, step: 15)
        TextEditor(text: $focusSites).frame(minHeight: 60).font(.footnote.monospaced())
        Button("Zusätzliche ablenkende Seiten speichern") {
            store.updateSettings { $0.focusSites = focusSites.split(whereSeparator: \.isNewline).map(String.init) }
            focusSites = store.settings.focusSites.joined(separator: "\n")
        }
    } header: { Text("Fokus") } footer: {
        Text("Nach dieser Zeit auf Nachrichten, YouTube, sozialen Medien oder Shopping stellt Lumen drei Fragen. Kirchliche Seiten zählen nie als Ablenkung.")
    }

    }

    @ViewBuilder private var section5: some View {
    Section {
        Toggle("Abendruhe", isOn: Binding(get: { !store.settings.eveningFrom.isEmpty },
                                          set: { on in store.updateSettings { $0.eveningFrom = on ? "21:30" : "" } }))
        if !store.settings.eveningFrom.isEmpty {
            DatePicker("Ab", selection: timeBinding(\.eveningFrom), displayedComponents: .hourAndMinute)
            DatePicker("Bis", selection: timeBinding(\.eveningTo), displayedComponents: .hourAndMinute)
        }
    } header: { Text("Abendruhe") } footer: {
        Text("In dieser Zeit sind nur noch Tagebuch, Bibel und kirchliche Seiten offen.")
    }

    }

    @ViewBuilder private var section6: some View {
    Section {
        Toggle("Schwierige Zeiten lernen", isOn: binding(\.riskLearning))
        let slots = Risk.describe(Risk.profile())
        if store.settings.riskLearning {
            if slots.isEmpty { Text("Noch keine wiederkehrenden Zeiten erkannt.").font(.footnote).foregroundStyle(Theme.muted) }
            ForEach(slots, id: \.self) { Text($0).font(.footnote) }
        }
    } header: { Text("Frühwarnung") } footer: {
        Text("Lumen merkt sich, wann Notfälle und Rückfälle oft vorkommen, warnt 20 Minuten vorher und ist in dieser Zeit strenger.")
    }

    }

    @ViewBuilder private var section7: some View {
    Section {
        TextField("E-Mail der Vertrauensperson", text: $email)
            .keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            .onSubmit { store.updateSettings { $0.reportEmail = email }; email = store.settings.reportEmail }
        Picker("Wochentag", selection: Binding(get: { store.settings.reportDay },
                                               set: { v in store.updateSettings { $0.reportDay = v } })) {
            ForEach(0..<7, id: \.self) { i in Text(["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"][i]).tag(i) }
        }
        Text(Report.text(Report.week())).font(.footnote).foregroundStyle(Theme.muted)
        Button("E-Mail jetzt vorbereiten") {
            store.updateSettings { $0.reportEmail = email }
            email = store.settings.reportEmail
            Report.send()
        }
        .disabled(email.isEmpty)
    } header: { Text("Wochenbericht") } footer: {
        Text("Nur Zahlen, das Tagebuch bleibt privat. Am gewählten Tag ab 9 Uhr bereitet Lumen die E-Mail vor; du musst sie nur noch abschicken.")
    }

    }

    @ViewBuilder private var section8: some View {
    Section("Immer gesperrt (eine Adresse pro Zeile)") {
        TextEditor(text: $block).frame(minHeight: 70).font(.footnote.monospaced())
        Button("Gesperrte Seiten speichern") {
            store.updateSettings { $0.blocklist = block.split(whereSeparator: \.isNewline).map(String.init) }
            block = store.settings.blocklist.joined(separator: "\n")
        }
    }

    }

    @ViewBuilder private var section9: some View {
    Section {
        SecureField("Neues Passwort (mind. 6 Zeichen)", text: $newPin)
        SecureField("Noch einmal", text: $newPin2)
        Button("Passwort ändern") {
            guard newPin.count >= 6 else { pinMsg = "Mindestens 6 Zeichen."; return }
            guard newPin == newPin2 else { pinMsg = "Die beiden Eingaben sind verschieden."; return }
            Task {
                pinMsg = await store.setPin(newPin) ? "Passwort geändert." : "Nicht möglich."
                newPin = ""; newPin2 = ""
            }
        }
        if !pinMsg.isEmpty { Text(pinMsg).font(.footnote).foregroundStyle(Theme.accent) }
    } header: { Text("Passwort der Vertrauensperson") }

    }

    @ViewBuilder private var section10: some View {
    Section {
        NavigationLink("Apps sperren und Inhalte ab 18") { AppsView() }
        NavigationLink("Ganzes iPhone schützen") { PhoneProtectionGuide() }
        NavigationLink("Sperrliste für Safari") { SafariGuide() }
    } header: { Text("Mehr Schutz") }

    }

    @ViewBuilder private var section11: some View {
    Section {
        Button("Einstellungen wieder sperren") { store.lockNow() }
            .foregroundStyle(Theme.bad)
    } footer: { StatsLine() }
    }

    var body: some View {
        Form {
            section0
            ModusSection()
            section1
            SchutzregelnSection()
            MessengerSection()
            section2
            section3
            section4
            section5
            section6
            section7
            section8
            section9
            section10
            if store.hasPin { RemoteCodeSection() }
            section11
        }
        .scrollContentBackground(.hidden)
        .background(Theme.bg)
        .onAppear {
            allow = store.settings.allowlist.joined(separator: "\n")
            block = store.settings.blocklist.joined(separator: "\n")
            focusSites = store.settings.focusSites.joined(separator: "\n")
            email = store.settings.reportEmail
        }
    }
}

struct GuideStep: View {
    let n: Int
    let text: String
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Text("\(n)")
                .font(.footnote.weight(.bold))
                .frame(width: 26, height: 26)
                .background(Theme.accent.opacity(0.15))
                .foregroundStyle(Theme.accent)
                .clipShape(Circle())
            Text(LocalizedStringKey(text)).foregroundStyle(Theme.text)
        }
    }
}

/// Apple erlaubt es keiner App, sich selbst gegen Löschen zu schützen. Das geht nur mit der
/// Bildschirmzeit des iPhones – einmal eingerichtet von der Vertrauensperson.
struct PhoneProtectionGuide: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Damit Lumen nicht gelöscht oder umgangen werden kann, richtet deine Vertrauensperson einmal die Bildschirmzeit ein. Den Code dafür kennt nur sie.")
                    .foregroundStyle(Theme.muted)
                GuideStep(n: 1, text: "**Einstellungen › Bildschirmzeit** öffnen und einschalten.")
                GuideStep(n: 2, text: "**Bildschirmzeit-Code verwenden** – die Vertrauensperson wählt den Code.")
                GuideStep(n: 3, text: "**Beschränkungen › Käufe im iTunes & App Store**: *Apps löschen* und *Apps installieren* auf **Nicht erlauben**.")
                GuideStep(n: 4, text: "**Beschränkungen › Erlaubte Apps**: **Safari** ausschalten. So ist Lumen der einzige Browser.")
                GuideStep(n: 5, text: "**Beschränkungen › Inhaltsbeschränkungen › Webinhalt**: *Websites für Erwachsene beschränken*.")
                GuideStep(n: 6, text: "**Beschränkungen › Inhaltsbeschränkungen**: Filme, TV-Sendungen und Apps nach Wunsch beschränken; *Explizite Sprache* bei Musik ausschalten.")
                GuideStep(n: 7, text: "Unter **App-Limits** kannst du Zeitlimits für einzelne Apps setzen.")
                Text("Hinweis: Diese Schritte macht man in den iPhone-Einstellungen, nicht in Lumen. Apple lässt App-Sperren und den Löschschutz nur so zu.")
                    .font(.footnote).foregroundStyle(Theme.muted)
            }
            .padding(20)
        }
        .background(Theme.bg)
        .navigationTitle("Ganzes iPhone schützen")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct SafariGuide: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Lumen bringt die Sperrliste auch für Safari mit, falls Safari nicht ganz ausgeschaltet ist.")
                    .foregroundStyle(Theme.muted)
                GuideStep(n: 1, text: "**Einstellungen › Apps › Safari › Erweiterungen** öffnen (bei älteren iPhones: *Einstellungen › Safari › Inhaltsblocker*).")
                GuideStep(n: 2, text: "**Lumen-Sperrliste** einschalten.")
                Text("Safari prüft damit die Adressen, aber nicht Bilder, Videos und Texte. Das kann nur der Lumen-Browser.")
                    .font(.footnote).foregroundStyle(Theme.muted)
            }
            .padding(20)
        }
        .background(Theme.bg)
        .navigationTitle("Sperrliste für Safari")
        .navigationBarTitleDisplayMode(.inline)
    }
}


// Wie am Mac: Ausrichtung (Glaube oder Kampf), Schutzregeln je Dienst, Messenger im Browser.
struct ModusSection: View {
    @EnvironmentObject var store: AppStore
    var body: some View {
        Section {
            Picker("Wofür Lumen da ist", selection: Binding(get: { store.settings.modus },
                                                         set: { v in store.updateSettings { $0.modus = v }; Navigation.shared.neuLaden() })) {
                Text("Sicher surfen und im Glauben wachsen").tag("glaube")
                Text("Kampf gegen Pornografie und Unreinheit").tag("kampf")
            }
            .pickerStyle(.inline)
            .labelsHidden()
        } header: { Text("Wofür Lumen da ist") } footer: {
            Text(store.settings.modus == "glaube"
                 ? "Ohne Tageszähler, Notfall-Knopf, Meilensteine, Plan «Freiheit» und Frühwarnungen."
                 : "Mit Tageszähler, Notfall-Knopf, Meilensteinen, Plan «Freiheit», Frühwarnungen und Rückfall-Zahlen im Wochenbericht.")
        }
    }
}

struct SchutzregelnSection: View {
    @EnvironmentObject var store: AppStore
    private let dienste: [[String: Any]] = Dienste.liste()
    private static let stufen: [(String, String)] = [("offen", "Offen"), ("schutz", "Mit Schutzregeln"), ("freigabe", "Nur mit Freigabe"), ("zu", "Gesperrt")]
    private func binding(_ d: [String: Any]) -> Binding<String> {
        let id = d["id"] as? String ?? "", std = d["stufe"] as? String ?? "offen"
        return Binding(get: { store.settings.dienstRegeln[id] ?? std },
                       set: { v in store.updateSettings { $0.dienstRegeln[id] = (v == std ? nil : v) } })
    }
    var body: some View {
        Section {
            ForEach(dienste.indices, id: \.self) { i in
                let d = dienste[i]
                Picker(selection: binding(d)) {
                    ForEach(Self.stufen.filter { $0.0 != "schutz" || (d["schutz"] as? Bool ?? false) }, id: \.0) { Text($0.1).tag($0.0) }
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(d["name"] as? String ?? "")
                        Text(d["host"] as? String ?? "").font(.caption).foregroundStyle(Theme.muted)
                    }
                }
            }
        } header: { Text("Schutzregeln") } footer: {
            Text("Gilt überall im Lumen-Browser. «Nur mit Freigabe» öffnet den Dienst jeweils für 30 Minuten mit Passwort oder Code der Vertrauensperson.")
        }
    }
}

struct MessengerSection: View {
    @EnvironmentObject var store: AppStore
    var body: some View {
        Section {
            Toggle(isOn: Binding(get: { store.settings.messenger.contains("telegram") },
                                 set: { v in store.updateSettings { s in
                                     s.messenger.removeAll { $0 == "telegram" }
                                     if v { s.messenger.append("telegram") } } })) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Telegram in Lumen")
                    Text("web.telegram.org, Fotos und Videos laufen durch den Filter").font(.caption).foregroundStyle(Theme.muted)
                }
            }
        } header: { Text("Messenger") } footer: {
            Text("WhatsApp, Threema und Zoom haben am iPhone keine brauchbare Webversion. Ihre Apps lassen sich unter «Apps sperren» sperren.")
        }
    }
}
