import SwiftUI

// Gestaltung "Warmes Creme" – die gleichen Farben wie in der Mac-App.
extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xff) / 255,
                  green: Double((hex >> 8) & 0xff) / 255,
                  blue: Double(hex & 0xff) / 255)
    }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    }
}

enum Theme {
    /// Grundfarbe wie am Mac (1.75): creme, weiss, dunkel oder system; «dunkel» kommt über den Dunkelmodus
    static var thema = "creme"
    private static func dyn(_ creme: UInt32, weiss: UInt32, dunkel: UInt32) -> Color {
        Color(UIColor { tc in
            if tc.userInterfaceStyle == .dark { return UIColor(hex: dunkel) }
            return UIColor(hex: Theme.thema == "weiss" ? weiss : creme)
        })
    }
    static let bg = dyn(0xfbf4e8, weiss: 0xffffff, dunkel: 0x1d1c1a)
    static let bgLight = dyn(0xfffaf0, weiss: 0xffffff, dunkel: 0x22211e)
    static let bgDeep = dyn(0xf4ead9, weiss: 0xf7f7f7, dunkel: 0x191816)
    static let card = dyn(0xfffdf9, weiss: 0xffffff, dunkel: 0x272522)
    static let border = dyn(0xeadfcd, weiss: 0xe3e3e3, dunkel: 0x3b3731)
    static let accent = dyn(0xa8781f, weiss: 0xa8781f, dunkel: 0xd9b46a)
    static let text = dyn(0x26304f, weiss: 0x111111, dunkel: 0xece6da)
    static let muted = dyn(0x857a6a, weiss: 0x666666, dunkel: 0xa59b8b)
    static let bad = Color(hex: 0xa33b2b)
    static let shadow = Color(red: 0.47, green: 0.35, blue: 0.16)

    static var background: some View {
        RadialGradient(colors: [bgLight, bg, bgDeep], center: UnitPoint(x: 0.5, y: 0.3),
                       startRadius: 0, endRadius: 700)
            .ignoresSafeArea()
    }
}

struct CardModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.card)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.border, lineWidth: 1))
            .shadow(color: Theme.shadow.opacity(0.07), radius: 10, y: 4)
    }
}

extension View {
    func card() -> some View { modifier(CardModifier()) }
}

struct LumenButtonStyle: ButtonStyle {
    var secondary = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .padding(.vertical, 12)
            .padding(.horizontal, 20)
            .frame(maxWidth: .infinity)
            .foregroundStyle(secondary ? Theme.accent : Color.white)
            .background(secondary ? Theme.card : Theme.accent)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.accent, lineWidth: 1))
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

struct LumenLogo: View {
    var size: CGFloat = 96
    var body: some View {
        Image("Logo")
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .shadow(color: Color(red: 0.72, green: 0.53, blue: 0.17).opacity(0.35), radius: 14, y: 8)
    }
}
