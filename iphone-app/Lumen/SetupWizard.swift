import SwiftUI

// Einrichtungs-Assistent beim ersten Start (wie am Mac).

struct SetupWizard: View {
    @EnvironmentObject var store: AppStore
    @State private var step = 0
    @State private var pin = ""
    @State private var pin2 = ""
    @State private var pinError = ""
    @State private var busy = false
    @State private var vorname = ""

    var body: some View {
        ZStack {
            Theme.background
            VStack(spacing: 0) {
                HStack(spacing: 6) {
                    ForEach(0..<4) { i in
                        Capsule().fill(i <= step ? Theme.accent : Theme.border).frame(height: 4)
                    }
                }
                .padding(.horizontal, 28)
                .padding(.top, 16)

                ScrollView {
                    VStack(spacing: 20) {
                        switch step {
                        case 0: welcome
                        case 1: strictness
                        case 2: password
                        default: done
                        }
                    }
                    .padding(28)
                }
            }
        }
        .foregroundStyle(Theme.text)
    }

    private var welcome: some View {
        VStack(spacing: 18) {
            LumenLogo(size: 110).padding(.top, 30)
            Text("Willkommen bei Lumen").font(.largeTitle.weight(.semibold)).multilineTextAlignment(.center)
            Text("Geschützt surfen, im Licht.").foregroundStyle(Theme.muted)
            VStack(alignment: .leading, spacing: 12) {
                Label("Ein eigener Browser, der Seiten, Bilder, Videos und Texte prüft – ganz auf diesem iPhone.", systemImage: "shield")
                Label("Tagebuch, Bibel und das Wort für jeden Tag, wie am Mac.", systemImage: "book")
                Label("Die Einstellungen schützt ein Passwort, das deine Vertrauensperson festlegt.", systemImage: "lock")
            }
            .card()
            Button("Einrichten") { step = 1 }.buttonStyle(LumenButtonStyle())
        }
    }

    private var strictness: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Wie heisst du?").font(.title.weight(.semibold))
            TextField("Vorname (für die Begrüssung, freiwillig)", text: $vorname)
                .padding(12).background(Theme.card)
                .clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.border))
                .onChange(of: vorname) { _, v in _ = Look.handle("set", ["name": v], page: "wizard.html") }
            Text("Wofür ist Lumen da?").font(.title.weight(.semibold)).padding(.top, 6)
            modusWahl("glaube", "Sicher surfen und im Glauben wachsen", "Ohne Tageszähler, Notfall-Knopf, Meilensteine und Plan «Freiheit».")
            modusWahl("kampf", "Kampf gegen Pornografie und Unreinheit", "Dazu Tageszähler, Notfall-Knopf, Meilensteine, Plan «Freiheit» und Frühwarnungen.")
            Text("Wie streng?").font(.title.weight(.semibold)).padding(.top, 6)
            Text("Das lässt sich später mit dem Passwort ändern.").foregroundStyle(Theme.muted)
            choice(true, "Streng (empfohlen)", "Blendet auch leicht bekleidete Bilder und anzügliche Texte aus. Unsichere Bilder bleiben verschwommen.")
            choice(false, "Normal", "Blendet eindeutig unanständige Inhalte aus.")
            Button("Weiter") { step = 2 }.buttonStyle(LumenButtonStyle())
        }
    }

    private func modusWahl(_ value: String, _ title: String, _ text: String) -> some View {
        Button { store.updateSettings { $0.modus = value } } label: {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: store.settings.modus == value ? "largecircle.fill.circle" : "circle")
                    .foregroundStyle(Theme.accent).font(.title3)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title).font(.headline)
                    Text(text).font(.subheadline).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 0)
            }
            .card()
        }
        .buttonStyle(.plain)
    }

    private func choice(_ value: Bool, _ title: String, _ text: String) -> some View {
        Button {
            store.updateSettings { $0.strict = value }
        } label: {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: store.settings.strict == value ? "largecircle.fill.circle" : "circle")
                    .foregroundStyle(Theme.accent)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title).font(.headline).foregroundStyle(Theme.text)
                    Text(text).font(.footnote).foregroundStyle(Theme.muted).multilineTextAlignment(.leading)
                }
            }
            .card()
        }
    }

    private var password: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Passwort der Vertrauensperson").font(.title.weight(.semibold))
            Text("Gib das iPhone jetzt deiner Vertrauensperson. Sie wählt ein Passwort und behält es für sich. Ohne dieses Passwort lassen sich die Einstellungen nicht mehr ändern.")
                .foregroundStyle(Theme.muted)
            SecureField("Passwort (mind. 6 Zeichen)", text: $pin)
                .textContentType(.newPassword)
                .padding(12).background(Theme.card).clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.border))
            SecureField("Noch einmal", text: $pin2)
                .textContentType(.newPassword)
                .padding(12).background(Theme.card).clipShape(RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.border))
            if !pinError.isEmpty { Text(pinError).font(.footnote).foregroundStyle(Theme.bad) }
            Button(busy ? "Speichere …" : "Passwort festlegen") {
                guard pin.count >= 6 else { pinError = "Bitte mindestens 6 Zeichen."; return }
                guard pin == pin2 else { pinError = "Die beiden Eingaben sind verschieden."; return }
                busy = true
                Task {
                    if await store.setPin(pin) { step = 3 } else { pinError = "Das hat nicht geklappt." }
                    busy = false
                    pin = ""; pin2 = ""
                }
            }
            .buttonStyle(LumenButtonStyle())
            .disabled(busy)
        }
    }

    private var done: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Fast fertig").font(.title.weight(.semibold))
            Text("Lumen ist eingerichtet. Damit es nicht gelöscht oder mit Safari umgangen werden kann, richtet deine Vertrauensperson jetzt noch die Bildschirmzeit des iPhones ein:")
                .foregroundStyle(Theme.muted)
            VStack(alignment: .leading, spacing: 12) {
                GuideStep(n: 1, text: "**Einstellungen › Bildschirmzeit** mit eigenem Code der Vertrauensperson.")
                GuideStep(n: 2, text: "*Apps löschen* und *Apps installieren*: **Nicht erlauben**.")
                GuideStep(n: 3, text: "**Erlaubte Apps**: Safari ausschalten.")
            }
            .card()
            Text("Die ausführliche Anleitung steht in Lumen unter Einstellungen › Ganzes iPhone schützen.")
                .font(.footnote).foregroundStyle(Theme.muted)
            Button("Lumen starten") {
                store.setupDone = true
                Diary.shared.scheduleReminders()
            }
            .buttonStyle(LumenButtonStyle())
        }
    }
}
