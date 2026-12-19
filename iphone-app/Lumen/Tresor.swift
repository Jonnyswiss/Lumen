import CryptoKit
import Foundation
import Security

/// Verschlüsselung für persönliche Daten (Profil, Haushaltsbuch) wie lib/tresor.js am Mac:
/// AES-GCM mit einem zufälligen Schlüssel, der nur im Schlüsselbund dieses iPhones liegt.
enum Tresor {
    private static let dienst = "ch.lumen.tresor"
    private static let schluessel: SymmetricKey? = {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: dienst,
                                kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: CFTypeRef?
        if SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data, d.count == 32 { return SymmetricKey(data: d) }
        let neu = SymmetricKey(size: .bits256)
        let d = neu.withUnsafeBytes { Data($0) }
        SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: dienst] as CFDictionary)
        let add: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: dienst, kSecValueData as String: d,
                                  kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        return SecItemAdd(add as CFDictionary, nil) == errSecSuccess ? neu : nil
    }()

    static var bereit: Bool { schluessel != nil }

    static func verschluesseln(_ d: Data) -> Data? {
        guard let k = schluessel else { return nil }
        return try? AES.GCM.seal(d, using: k).combined
    }
    static func entschluesseln(_ d: Data) -> Data? {
        guard let k = schluessel, let box = try? AES.GCM.SealedBox(combined: d) else { return nil }
        return try? AES.GCM.open(box, using: k)
    }
}
