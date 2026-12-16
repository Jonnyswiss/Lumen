import Foundation

/// scrypt-Kern (RFC 7914, r = 8, p = 1), damit Sicherungen zwischen Mac und iPhone passen.
/// Node.js crypto.scryptSync nutzt dieselben Standardwerte.
enum ScryptCore {
    /// ROMix über einen Block von 128·r Bytes.
    static func roMix(_ block: [UInt8], n: Int, r: Int) -> [UInt8] {
        let words = 32 * r
        var x = [UInt32](repeating: 0, count: words)
        for i in 0..<words {
            x[i] = UInt32(block[4 * i]) | UInt32(block[4 * i + 1]) << 8 | UInt32(block[4 * i + 2]) << 16 | UInt32(block[4 * i + 3]) << 24
        }
        var v = [UInt32](repeating: 0, count: words * n)
        var y = [UInt32](repeating: 0, count: words)
        x.withUnsafeMutableBufferPointer { xp in
            y.withUnsafeMutableBufferPointer { yp in
                v.withUnsafeMutableBufferPointer { vp in
                    for i in 0..<n {
                        for k in 0..<words { vp[i * words + k] = xp[k] }
                        blockMix(xp, yp, r: r)
                    }
                    for _ in 0..<n {
                        let j = Int(xp[(2 * r - 1) * 16] & UInt32(n - 1))
                        for k in 0..<words { xp[k] ^= vp[j * words + k] }
                        blockMix(xp, yp, r: r)
                    }
                }
            }
        }
        var out = [UInt8](repeating: 0, count: words * 4)
        for i in 0..<words {
            out[4 * i] = UInt8(x[i] & 0xff)
            out[4 * i + 1] = UInt8((x[i] >> 8) & 0xff)
            out[4 * i + 2] = UInt8((x[i] >> 16) & 0xff)
            out[4 * i + 3] = UInt8(x[i] >> 24)
        }
        return out
    }

    /// BlockMix mit Salsa20/8; Ergebnis landet wieder in b, y ist Zwischenspeicher.
    private static func blockMix(_ b: UnsafeMutableBufferPointer<UInt32>, _ y: UnsafeMutableBufferPointer<UInt32>, r: Int) {
        var t = [UInt32](repeating: 0, count: 16)
        for k in 0..<16 { t[k] = b[(2 * r - 1) * 16 + k] }
        for i in 0..<(2 * r) {
            for k in 0..<16 { t[k] ^= b[i * 16 + k] }
            salsa8(&t)
            // gerade Blöcke nach vorne, ungerade nach hinten
            let dst = (i % 2 == 0 ? i / 2 : r + i / 2) * 16
            for k in 0..<16 { y[dst + k] = t[k] }
        }
        for k in 0..<(32 * r) { b[k] = y[k] }
    }

    @inline(__always) private static func rotl(_ a: UInt32, _ b: UInt32) -> UInt32 { (a << b) | (a >> (32 - b)) }

    private static func salsa8(_ b: inout [UInt32]) {
        var x = b
        for _ in 0..<4 {
            x[4] ^= rotl(x[0] &+ x[12], 7);  x[8] ^= rotl(x[4] &+ x[0], 9)
            x[12] ^= rotl(x[8] &+ x[4], 13); x[0] ^= rotl(x[12] &+ x[8], 18)
            x[9] ^= rotl(x[5] &+ x[1], 7);   x[13] ^= rotl(x[9] &+ x[5], 9)
            x[1] ^= rotl(x[13] &+ x[9], 13); x[5] ^= rotl(x[1] &+ x[13], 18)
            x[14] ^= rotl(x[10] &+ x[6], 7); x[2] ^= rotl(x[14] &+ x[10], 9)
            x[6] ^= rotl(x[2] &+ x[14], 13); x[10] ^= rotl(x[6] &+ x[2], 18)
            x[3] ^= rotl(x[15] &+ x[11], 7); x[7] ^= rotl(x[3] &+ x[15], 9)
            x[11] ^= rotl(x[7] &+ x[3], 13); x[15] ^= rotl(x[11] &+ x[7], 18)
            x[1] ^= rotl(x[0] &+ x[3], 7);   x[2] ^= rotl(x[1] &+ x[0], 9)
            x[3] ^= rotl(x[2] &+ x[1], 13);  x[0] ^= rotl(x[3] &+ x[2], 18)
            x[6] ^= rotl(x[5] &+ x[4], 7);   x[7] ^= rotl(x[6] &+ x[5], 9)
            x[4] ^= rotl(x[7] &+ x[6], 13);  x[5] ^= rotl(x[4] &+ x[7], 18)
            x[11] ^= rotl(x[10] &+ x[9], 7); x[8] ^= rotl(x[11] &+ x[10], 9)
            x[9] ^= rotl(x[8] &+ x[11], 13); x[10] ^= rotl(x[9] &+ x[8], 18)
            x[12] ^= rotl(x[15] &+ x[14], 7); x[13] ^= rotl(x[12] &+ x[15], 9)
            x[14] ^= rotl(x[13] &+ x[12], 13); x[15] ^= rotl(x[14] &+ x[13], 18)
        }
        for i in 0..<16 { b[i] = b[i] &+ x[i] }
    }
}
