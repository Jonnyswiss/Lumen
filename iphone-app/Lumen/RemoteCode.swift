import Foundation
import CryptoKit
import Security
import SwiftUI
import CoreImage.CIFilterBuiltins

/// Freigabe-Codes aus der Ferne (TOTP nach RFC 6238: SHA-1, 6 Stellen, 30 s), wie am Mac.
/// Die Vertrauensperson richtet den Schlüssel in ihrer Code-App ein (Apple Passwörter, Google Authenticator …).
/// Am iPhone liegt der Schlüssel im Schlüsselbund, nur auf diesem Gerät und ohne Zugriff für die Person.
@MainActor
enum RemoteCode {
    private static let account = "ch.jonnyswiss.lumen.freigabe"
    private static var used = Set<String>()

    static var isSetUp: Bool { loadKey() != nil }

    /// Neuen Schlüssel anlegen. Nur mit entsperrten Einstellungen. Gibt otpauth-Adresse und lesbaren Schlüssel zurück.
    static func setup() -> (uri: String, key: String)? {
        guard AppStore.shared.isUnlocked, AppStore.shared.hasPin else { return nil }
        let key = Data.random(20)
        guard saveKey(key) else { return nil }
        let b32 = base32(key)
        let uri = "otpauth://totp/Lumen:Freigabe?secret=\(b32)&issuer=Lumen&algorithm=SHA1&digits=6&period=30"
        let pretty = stride(from: 0, to: b32.count, by: 4).map { i -> String in
            let s = b32.index(b32.startIndex, offsetBy: i), e = b32.index(s, offsetBy: min(4, b32.count - i))
            return String(b32[s..<e])
        }.joined(separator: " ")
        return (uri, pretty)
    }

    static func remove() {
        guard AppStore.shared.isUnlocked else { return }
        SecItemDelete(query() as CFDictionary)
    }

    /// Prüft einen 6-stelligen Code (±30 s, jeder Code nur einmal).
    static func verify(_ input: String) -> Bool {
        let c = input.filter { !$0.isWhitespace }
        guard c.count == 6, c.allSatisfy(\.isNumber), let key = loadKey() else { return false }
        let now = Int64(Date().timeIntervalSince1970 / 30)
        for w in (now - 1)...(now + 1) where !used.contains("\(w):\(c)") {
            if code(key, w) == c {
                used.insert("\(w):\(c)")
                return true
            }
        }
        return false
    }

    // MARK: Hilfen

    static func code(_ key: Data, _ w: Int64) -> String {
        var be = w.bigEndian
        let msg = Data(bytes: &be, count: 8)
        let h = Array(HMAC<Insecure.SHA1>.authenticationCode(for: msg, using: SymmetricKey(data: key)))
        let o = Int(h[h.count - 1] & 15)
        let v = (UInt32(h[o]) & 0x7f) << 24 | UInt32(h[o + 1]) << 16 | UInt32(h[o + 2]) << 8 | UInt32(h[o + 3])
        let s = String(v % 1_000_000)
        return String(repeating: "0", count: 6 - s.count) + s
    }

    static func base32(_ data: Data) -> String {
        let alphabet = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567")
        var out = "", bits = 0, val: UInt32 = 0
        for b in data {
            val = (val << 8) | UInt32(b); bits += 8
            while bits >= 5 { out.append(alphabet[Int((val >> UInt32(bits - 5)) & 31)]); bits -= 5 }
        }
        if bits > 0 { out.append(alphabet[Int((val << UInt32(5 - bits)) & 31)]) }
        return out
    }

    private static func query() -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "Lumen", kSecAttrAccount as String: account]
    }

    private static func saveKey(_ key: Data) -> Bool {
        SecItemDelete(query() as CFDictionary)
        var q = query()
        q[kSecValueData as String] = key
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    private static func loadKey() -> Data? {
        var q = query()
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess else { return nil }
        return out as? Data
    }
}

/// Einstellungen: Freigabe-Code der Vertrauensperson einrichten.
struct RemoteCodeSection: View {
    @State private var setUp = RemoteCode.isSetUp
    @State private var shown: (uri: String, key: String)?

    var body: some View {
        Section {
            if let shown {
                Text("Die Vertrauensperson scannt diesen Code mit ihrer Code-App (z. B. Apple Passwörter oder Google Authenticator). Er wird nur jetzt angezeigt.")
                    .font(.footnote)
                if let img = qr(shown.uri) {
                    Image(uiImage: img).interpolation(.none).resizable().scaledToFit().frame(maxWidth: 220)
                        .frame(maxWidth: .infinity)
                }
                Text("Schlüssel zum Abtippen: \(shown.key)").font(.footnote.monospaced()).textSelection(.enabled)
                Button("Fertig, ist eingerichtet") { self.shown = nil }
            } else if setUp {
                Text("Eingerichtet. Auf einer gesperrten Seite gilt das Passwort oder ein 6-stelliger Code aus der Code-App der Vertrauensperson.")
                    .font(.footnote)
                Button("Neu einrichten") { create() }
                Button("Entfernen", role: .destructive) { RemoteCode.remove(); setUp = RemoteCode.isSetUp }
            } else {
                Text("Die Vertrauensperson kann eine Seite auch aus der Ferne freigeben: Sie nennt dir am Telefon einen 6-stelligen Code aus ihrer Code-App.")
                    .font(.footnote)
                Button("Code-App einrichten") { create() }
            }
        } header: { Text("Freigabe aus der Ferne") }
    }

    private func create() {
        shown = RemoteCode.setup()
        setUp = RemoteCode.isSetUp
    }

    private func qr(_ text: String) -> UIImage? {
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8)
        guard let out = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 8, y: 8)),
              let cg = CIContext().createCGImage(out, from: out.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}
