import Foundation
import LocalAuthentication
import Security
import SwiftUI

/// Face ID und eigener Code für die privaten Bereiche (wie Touch ID am Mac, lib/privat.js).
/// Schützt nur die eigenen Sachen der Person vor Blicken anderer. Ersetzt NIE das Passwort
/// oder die Freigabe-Codes der Vertrauensperson: Schutz und Filter bleiben davon unberührt.
/// Der eigene Code liegt nur als scrypt-Prüfwert in privat.json, das Gesicht bleibt im iPhone.
@MainActor
final class Privat: ObservableObject {
    static let shared = Privat()

    static let bereiche: [(String, String)] = [
        ("tagebuch", "Tagebuch"), ("notizen", "Notizen"), ("haushalt", "Haushaltsbuch"), ("aufgaben", "Aufgaben"),
        ("profil", "Mein Profil"), ("kalender", "Kalender"), ("statistik", "Meine Statistik"), ("verlauf", "Verlauf")
    ]
    static func titel(_ k: String) -> String { k == "__einst" ? String(localized: "Face ID und Code") : bereiche.first { $0.0 == k }?.1 ?? "Privat" }

    @Published private(set) var an = true
    @Published private(set) var aktiv: [String: Bool] = [:]
    @Published private(set) var hatCode = false
    /// Offen bis zum nächsten Sperren (Hintergrund, «Jetzt sperren», Leerlauf)
    @Published private(set) var offen = false
    private var code: [String: String]?
    private var fehler: [Date] = []
    private var imHintergrundSeit: Date?
    private static let maxFehler = 5, pause: TimeInterval = 5 * 60
    /// So lange darf Lumen im Hintergrund sein, ohne dass die Bereiche wieder zugehen
    private static let gnadenfrist: TimeInterval = 60

    private let file: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Lumen", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u.appendingPathComponent("privat.json")
    }()

    private init() {
        var d: [String: Any] = [:]
        if let data = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any] { d = o }
        // Wie am Mac: eingeschaltet, alle Bereiche geschützt. Ohne Code und ohne Face ID hilft der iPhone-Code.
        an = d["an"] as? Bool ?? true
        let b = d["bereiche"] as? [String: Bool] ?? [:]
        for (k, _) in Self.bereiche { aktiv[k] = b[k] ?? true }
        code = d["code"] as? [String: String]
        hatCode = code != nil
    }

    private func save() {
        var d: [String: Any] = ["an": an, "bereiche": aktiv]
        if let code { d["code"] = code }
        guard let data = try? JSONSerialization.data(withJSONObject: d) else { return }
        try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    // MARK: Abfragen

    func geschuetzt(_ k: String) -> Bool { k == "__einst" ? an : an && (aktiv[k] ?? false) }
    func gesperrt(_ k: String) -> Bool { geschuetzt(k) && !offen }

    /// "faceid", "touchid" oder "" (kein biometrisches Entsperren eingerichtet)
    var biometrie: String {
        let c = LAContext()
        var e: NSError?
        guard c.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &e) else { return "" }
        switch c.biometryType {
        case .faceID: return "faceid"
        case .touchID: return "touchid"
        case .opticID: return "opticid"
        default: return ""
        }
    }
    var biometrieName: String { ["faceid": "Face ID", "touchid": "Touch ID", "opticid": "Optic ID"][biometrie] ?? "" }

    // MARK: Entsperren

    /// Face ID (oder Touch ID). Mit `mitGeraetecode` darf iOS auf den Code des iPhones ausweichen.
    func biometrisch(_ k: String, mitGeraetecode: Bool = false) async -> Bool {
        let c = LAContext()
        c.localizedCancelTitle = String(localized: "Abbrechen")
        if !mitGeraetecode { c.localizedFallbackTitle = hatCode ? String(localized: "Eigenen Code eingeben") : "" }
        let policy: LAPolicy = mitGeraetecode ? .deviceOwnerAuthentication : .deviceOwnerAuthenticationWithBiometrics
        let grund = String(localized: "\(Self.titel(k)) öffnen")
        do {
            if try await c.evaluatePolicy(policy, localizedReason: grund) { oeffnen(); return true }
        } catch {}
        return false
    }

    enum CodeErgebnis { case ok, falsch(rest: Int), pause(minuten: Int) }

    func codePruefen(_ eingabe: String) async -> CodeErgebnis {
        let t = Date()
        fehler = fehler.filter { t.timeIntervalSince($0) < Self.pause }
        if fehler.count >= Self.maxFehler, let f = fehler.first {
            return .pause(minuten: Int(ceil((Self.pause - t.timeIntervalSince(f)) / 60)))
        }
        guard let code, let salt = Data(base64Encoded: code["salt"] ?? ""), let soll = Data(base64Encoded: code["hash"] ?? ""),
              eingabe.count == 6, eingabe.allSatisfy(\.isNumber) else {
            fehler.append(t); return .falsch(rest: Self.maxFehler - fehler.count)
        }
        let ist = await Self.hash(eingabe, salt: salt)
        if Self.gleich(ist, soll) { oeffnen(); return .ok }
        fehler.append(t)
        return .falsch(rest: Self.maxFehler - fehler.count)
    }

    private func oeffnen() { offen = true; fehler = [] }

    func sperren() { offen = false }

    // MARK: Hintergrund: nach einer Minute ausserhalb von Lumen wieder zu

    func phase(_ p: ScenePhase) {
        switch p {
        case .background: if imHintergrundSeit == nil { imHintergrundSeit = Date() }
        case .active:
            if let s = imHintergrundSeit, Date().timeIntervalSince(s) > Self.gnadenfrist { sperren() }
            imHintergrundSeit = nil
        default: break
        }
    }

    // MARK: Einstellungen (Seite «Face ID und Code»)

    func setzeAn(_ wert: Bool) { an = wert; if !wert { offen = false }; save() }
    func setze(_ k: String, _ wert: Bool) { aktiv[k] = wert; save() }

    /// false, wenn der Code ungültig oder zu leicht ist
    func codeSetzen(_ c: String) async -> Bool {
        guard Self.codeGut(c) else { return false }
        var salt = [UInt8](repeating: 0, count: 16)
        _ = SecRandomCopyBytes(kSecRandomDefault, 16, &salt)
        let h = await Self.hash(c, salt: Data(salt))
        code = ["salt": Data(salt).base64EncodedString(), "hash": h.base64EncodedString()]
        hatCode = true
        save()
        return true
    }
    func codeLoeschen() { code = nil; hatCode = false; save() }

    static func codeGut(_ c: String) -> Bool {
        guard c.count == 6, c.allSatisfy({ $0.isASCII && $0.isNumber }) else { return false }
        if Set(c).count == 1 || "0123456789".contains(c) || "9876543210".contains(c) { return false }
        return true
    }

    /// scrypt(code, salt, N=16384, r=8, p=1, 32 Bytes) wie am Mac
    private static func hash(_ c: String, salt: Data) async -> Data {
        await Task.detached(priority: .userInitiated) {
            let p = Data(c.utf8)
            let b = Backup.pbkdf2(p, salt, 128 * 8)
            let mixed = ScryptCore.roMix([UInt8](b), n: 16384, r: 8)
            return Backup.pbkdf2(p, Data(mixed), 32)
        }.value
    }
    private static func gleich(_ a: Data, _ b: Data) -> Bool {
        guard a.count == b.count else { return false }
        var d: UInt8 = 0
        for (x, y) in zip(a, b) { d |= x ^ y }
        return d == 0
    }
}

// MARK: - Sperrbild vor einem privaten Bereich

/// Zeigt den Inhalt erst, wenn der Bereich offen ist.
struct PrivatTor<Inhalt: View>: View {
    let bereich: String
    @ViewBuilder let inhalt: () -> Inhalt
    @ObservedObject private var pv = Privat.shared

    var body: some View {
        if pv.gesperrt(bereich) { PrivatSperre(bereich: bereich) } else { inhalt() }
    }
}

struct PrivatSperre: View {
    let bereich: String
    @ObservedObject private var pv = Privat.shared
    @State private var eingabe = ""
    @State private var meldung = ""
    @State private var wackeln = false
    @State private var codeZeigen = false
    @State private var fragtGerade = false
    @FocusState private var fokus: Bool

    private var bio: String { pv.biometrie }

    var body: some View {
        ZStack {
            Theme.background
            ScrollView {
                VStack(spacing: 0) {
                    Spacer(minLength: 70)
                    ZStack {
                        RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Color(hex: 0xf7ead0))
                        Image(systemName: bio == "touchid" ? "touchid" : bio.isEmpty ? "lock" : "faceid")
                            .font(.system(size: 46, weight: .light)).foregroundStyle(Theme.accent)
                    }
                    .frame(width: 96, height: 96)
                    .padding(.bottom, 26)
                    .accessibilityHidden(true)
                    Text("\(Privat.titel(bereich)) ist geschützt")
                        .font(.custom("Fraunces", size: 28, relativeTo: .title).weight(.semibold))
                        .foregroundStyle(Theme.text).multilineTextAlignment(.center)
                        .padding(.bottom, 10)
                    Text("Damit nur du es lesen kannst, auch wenn jemand dein entsperrtes iPhone in der Hand hat.")
                        .foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                        .padding(.bottom, 30)
                    if !bio.isEmpty {
                        Button { Task { await biometrisch() } } label: { Text("Mit \(pv.biometrieName) öffnen") }
                            .buttonStyle(LumenButtonStyle()).padding(.bottom, 12)
                    }
                    if pv.hatCode {
                        if codeZeigen || bio.isEmpty { codeFeld } else {
                            Button { codeZeigen = true; fokus = true } label: { Text("Eigenen Code eingeben") }
                                .buttonStyle(LumenButtonStyle(secondary: true))
                        }
                    } else {
                        // Ohne eigenen Code: Code des iPhones (wie am Mac das Passwort des Mac-Kontos)
                        Button { Task { _ = await pv.biometrisch(bereich, mitGeraetecode: true) } } label: { Text("Mit dem Code des iPhones öffnen") }
                            .buttonStyle(LumenButtonStyle(secondary: !bio.isEmpty))
                    }
                    Text(meldung).font(.footnote).foregroundStyle(Theme.bad).frame(minHeight: 22).padding(.top, 10)
                    if pv.hatCode {
                        Button("Code vergessen?") { Task { _ = await pv.biometrisch(bereich, mitGeraetecode: true) } }
                            .font(.footnote).foregroundStyle(Theme.accent)
                    }
                    Spacer(minLength: 20)
                    Text("Das Passwort deiner Vertrauensperson bleibt davon unberührt. Dein Gesicht sieht Lumen nie, es bleibt im iPhone.")
                        .font(.footnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                        .padding(.top, 30)
                }
                .padding(.horizontal, 36)
                .frame(maxWidth: 480)
                .frame(maxWidth: .infinity)
            }
        }
        .task {
            // Gleich nach Face ID fragen, wie am Mac nach Touch ID
            if !bio.isEmpty { await biometrisch() }
        }
    }

    private var codeFeld: some View {
        VStack(spacing: 14) {
            HStack(spacing: 16) {
                ForEach(0..<6, id: \.self) { i in
                    Circle().strokeBorder(Theme.accent, lineWidth: 2)
                        .background(Circle().fill(i < eingabe.count ? Theme.accent : Color.clear))
                        .frame(width: 16, height: 16)
                }
            }
            .offset(x: wackeln ? -8 : 0)
            .contentShape(Rectangle())
            .onTapGesture { fokus = true }
            .accessibilityElement()
            .accessibilityLabel(Text("Dein Code, sechs Ziffern"))
            .accessibilityValue(Text("\(eingabe.count) von 6"))
            TextField("", text: $eingabe)
                .keyboardType(.numberPad).textContentType(.oneTimeCode)
                .focused($fokus).frame(width: 1, height: 1).opacity(0.01)
                .onChange(of: eingabe) { _, neu in
                    let z = String(neu.filter(\.isNumber).prefix(6))
                    if z != neu { eingabe = z; return }
                    if z.count == 6 { Task { await code(z) } }
                }
        }
        .onAppear { fokus = true }
    }

    private func biometrisch() async {
        guard !fragtGerade else { return }
        fragtGerade = true
        defer { fragtGerade = false }
        meldung = ""
        if !(await pv.biometrisch(bereich)) && pv.hatCode { codeZeigen = true; fokus = true }
    }

    private func code(_ z: String) async {
        switch await pv.codePruefen(z) {
        case .ok: meldung = ""
        case .falsch(let rest):
            eingabe = ""
            withAnimation(.default.repeatCount(3, autoreverses: true).speed(4)) { wackeln = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { wackeln = false }
            meldung = rest <= 2 ? String(localized: "Der Code stimmt nicht. Noch \(rest) Versuche.") : String(localized: "Der Code stimmt nicht.")
        case .pause(let m):
            eingabe = ""
            meldung = String(localized: "Zu viele Versuche. Bitte warte \(m) Minuten.")
        }
    }
}

// MARK: - Einstellungen «Face ID und Code»

struct PrivatEinstellungen: View {
    @ObservedObject private var pv = Privat.shared
    @Environment(\.dismiss) private var dismiss
    @State private var c1 = ""
    @State private var c2 = ""
    @State private var meldung = ""
    @State private var gut = false

    var body: some View {
        NavigationStack {
            PrivatTor(bereich: "__einst") { formular }
                .navigationTitle(pv.biometrie.isEmpty ? "Code für private Bereiche" : "\(pv.biometrieName) und Code")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        Button { dismiss() } label: { Label("Fertig", systemImage: "chevron.left") }
                    }
                }
        }
    }

    private var formular: some View {
        Form {
            Section {
                Toggle(isOn: Binding(get: { pv.an }, set: { pv.setzeAn($0) })) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Private Bereiche schützen").font(.body.weight(.semibold))
                        Text(info).font(.footnote).foregroundStyle(Theme.muted)
                    }
                }
                .tint(Theme.accent)
            } footer: {
                Text("Deine privaten Bereiche gehen erst nach \(pv.biometrie.isEmpty ? String(localized: "deinem Code") : pv.biometrieName) auf. Wenn du Lumen länger als eine Minute verlässt, sind sie wieder zu.")
            }
            if pv.an {
                Section("Geschützt") {
                    ForEach(Privat.bereiche, id: \.0) { k, t in
                        Toggle(LocalizedStringKey(t), isOn: Binding(get: { pv.aktiv[k] ?? false }, set: { pv.setze(k, $0) }))
                            .tint(Theme.accent)
                    }
                }
            }
            Section {
                SecureField("Code (6 Ziffern)", text: $c1).keyboardType(.numberPad)
                SecureField("Nochmals", text: $c2).keyboardType(.numberPad)
                Button(pv.hatCode ? "Code ändern" : "Code festlegen") { Task { await setzen() } }
                if pv.hatCode {
                    Button("Code entfernen", role: .destructive) { pv.codeLoeschen(); zeige("Code entfernt.", gut: true) }
                }
                if !meldung.isEmpty {
                    Text(meldung).font(.footnote).foregroundStyle(gut ? Color(hex: 0x4f7a4a) : Theme.bad)
                }
            } header: { Text("Dein eigener Code") } footer: {
                Text("Sechs Ziffern, die nur du kennst. Ohne eigenen Code öffnet der Code des iPhones, falls \(pv.biometrie.isEmpty ? "Face ID" : pv.biometrieName) nicht klappt.")
            }
            Section {
                Button("Jetzt alles sperren") { pv.sperren(); dismiss() }
            } footer: {
                Text("\(pv.biometrie.isEmpty ? "Face ID" : pv.biometrieName) und dein Code öffnen nur deine eigenen Sachen. Schutz und Filter, Schutz aufheben und Sperren brauchen weiterhin das Passwort oder einen Freigabe-Code deiner Vertrauensperson.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(Theme.bg)
        .onChange(of: c1) { _, v in let z = String(v.filter(\.isNumber).prefix(6)); if z != v { c1 = z } }
        .onChange(of: c2) { _, v in let z = String(v.filter(\.isNumber).prefix(6)); if z != v { c2 = z } }
    }

    private var info: String {
        let b = pv.biometrieName
        if !b.isEmpty { return pv.hatCode ? String(localized: "Mit \(b) oder deinem Code") : String(localized: "Mit \(b) oder dem Code des iPhones") }
        return pv.hatCode ? String(localized: "Mit deinem Code") : String(localized: "Mit dem Code des iPhones")
    }

    private func setzen() async {
        guard c1.count == 6 else { return zeige("Bitte genau sechs Ziffern.") }
        guard Privat.codeGut(c1) else { return zeige("Dieser Code ist zu leicht zu erraten.") }
        guard c1 == c2 else { return zeige("Die beiden Eingaben sind nicht gleich.") }
        let ok = await pv.codeSetzen(c1)
        c1 = ""; c2 = ""
        zeige(ok ? "Dein Code ist gespeichert." : "Das hat nicht geklappt.", gut: ok)
    }
    private func zeige(_ t: String, gut g: Bool = false) { meldung = String(localized: String.LocalizationValue(t)); gut = g }
}
