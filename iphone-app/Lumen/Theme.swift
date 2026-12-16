import SwiftUI

// Gestaltung "Warmes Creme" – die gleichen Farben wie in der Mac-App.
extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xff) / 255,
                  green: Double((hex >> 8) & 0xff) / 255,
                  blue: Double(hex & 0xff) / 255)
    }
}

enum Theme {
    static let bg = Color(hex: 0xfbf4e8)
    static let bgLight = Color(hex: 0xfffaf0)
    static let bgDeep = Color(hex: 0xf4ead9)
    static let card = Color(hex: 0xfffdf9)
    static let border = Color(hex: 0xeadfcd)
    static let accent = Color(hex: 0xa8781f)
    static let text = Color(hex: 0x26304f)
    static let muted = Color(hex: 0x857a6a)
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
