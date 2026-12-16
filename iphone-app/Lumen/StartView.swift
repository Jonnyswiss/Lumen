import SwiftUI
import JavaScriptCore

// Startseite: wie in der Mac-App – Logo, Suche, Schnellzugriffe und der Vers des Tages.

/// Wort des Tages: genau die gleiche Liste und Auswahl wie am Mac (verses.js).
enum Verses {
    struct Word { let text: String; let ref: String; let bible: String? }
    static var today: Word {
        let ctx = JSContext()!
        ctx.evaluateScript(Web.text("verses.js"))
        let r = ctx.evaluateScript("JSON.stringify(lumenWord(new Date()))")?.toString() ?? ""
        guard let d = r.data(using: .utf8),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let text = o["text"] as? String else {
            return Word(text: "Ich bin das Licht der Welt.", ref: "Joh 8,12", bible: nil)
        }
        return Word(text: text, ref: o["ref"] as? String ?? "", bible: o["bible"] as? String)
    }
}

struct StartView: View {
    @EnvironmentObject var store: AppStore
    @EnvironmentObject var nav: Navigation
    @State private var query = ""

    var body: some View {
        ZStack {
            Theme.background
            ScrollView {
                VStack(spacing: 22) {
                    VStack(spacing: 6) {
                        LumenLogo(size: 92)
                        Text("Lumen")
                            .font(.system(size: 40, weight: .semibold))
                            .foregroundStyle(Theme.text)
                            .padding(.top, 10)
                        Text("Geschützt surfen, im Licht.")
                            .foregroundStyle(Theme.muted)
                    }
                    .padding(.top, 28)

                    SearchField(text: $query) {
                        nav.openInBrowser(query)
                        query = ""
                    }

                    BookmarkTiles()

                    let v = Verses.today
                    VStack(spacing: 6) {
                        Text("„\(v.text)“")
                            .font(.system(.body, design: .serif).italic())
                            .multilineTextAlignment(.center)
                        Button(v.ref) { if let b = v.bible { nav.openBible(b) } }
                            .font(.footnote)
                            .foregroundStyle(Theme.accent)
                            .disabled(v.bible == nil)
                    }
                    .foregroundStyle(Theme.text)
                    .padding(.horizontal, 8)

                    TodayCard()
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 30)
            }
            .scrollDismissesKeyboard(.immediately)
        }
    }
}

struct SearchField: View {
    @Binding var text: String
    var onSubmit: () -> Void
    var body: some View {
        HStack {
            Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
            TextField("Im Web suchen oder Adresse eingeben", text: $text)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .keyboardType(.webSearch)
                .submitLabel(.go)
                .onSubmit(onSubmit)
        }
        .padding(.horizontal, 20)
        .frame(height: 52)
        .background(Theme.card)
        .clipShape(Capsule())
        .overlay(Capsule().stroke(Theme.border))
        .shadow(color: Theme.shadow.opacity(0.10), radius: 12, y: 6)
    }
}

struct BookmarkTiles: View {
    @EnvironmentObject var store: AppStore
    @EnvironmentObject var nav: Navigation
    var showInternal = true
    private let columns = [GridItem(.adaptive(minimum: 76), spacing: 14)]

    static func symbol(for b: Bookmark) -> String {
        let u = b.url.lowercased()
        if u.contains("catholon") { return "✝︎" }
        if u.contains("bible") || u.contains("bibel") { return "📖" }
        if u.contains("evangelium") || u.contains("vatican") { return "🕯️" }
        if u.contains("news") || u.contains("srf") { return "📰" }
        return String(b.title.prefix(1)).uppercased()
    }

    private func tile(_ symbol: String, _ title: String) -> some View {
        VStack(spacing: 8) {
            Text(symbol)
                .font(.system(size: 22))
                .foregroundStyle(Theme.text)
                .frame(width: 56, height: 56)
                .background(Theme.card)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.border))
            Text(title)
                .font(.caption)
                .foregroundStyle(Theme.muted)
                .lineLimit(1)
        }
    }

    var body: some View {
        LazyVGrid(columns: columns, spacing: 16) {
            if showInternal {
                Button { nav.openBible("") } label: { tile("📖", "Bibel") }
                Button { nav.openJournal() } label: { tile("✎", "Tagebuch") }
            }
            ForEach(store.bookmarks) { b in
                Button {
                    if let u = URL(string: b.url) { nav.openInBrowser(url: u) }
                } label: { tile(Self.symbol(for: b), b.title) }
                .contextMenu {
                    Button(role: .destructive) {
                        store.bookmarks.removeAll { $0.id == b.id }
                    } label: { Label("Lesezeichen entfernen", systemImage: "trash") }
                }
            }
        }
    }
}

struct TodayCard: View {
    @EnvironmentObject var nav: Navigation

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Mein Tag").font(.headline)
            Text("Morgenroutine, Verantwortung für heute und die Abendreflexion – wie am Mac.")
                .font(.footnote).foregroundStyle(Theme.muted)
            HStack(spacing: 12) {
                Button { nav.openJournal() } label: { Label("Tagebuch", systemImage: "square.and.pencil") }
                    .buttonStyle(LumenButtonStyle(secondary: true))
                Button { nav.openBible("") } label: { Label("Bibel", systemImage: "book") }
                    .buttonStyle(LumenButtonStyle(secondary: true))
            }
            SOSButton()
        }
        .foregroundStyle(Theme.text)
        .card()
    }
}

/// „Hilfe im Moment der Versuchung“ – öffnet die gleiche Hilfe wie am Mac (Timer, Schritte, Gebet, Vertrauensperson).
struct SOSButton: View {
    @EnvironmentObject var nav: Navigation
    var compact = false
    var body: some View {
        Button { nav.openSOS() } label: {
            if compact { Image(systemName: "lifepreserver") }
            else {
                Label("Hilfe im Moment der Versuchung", systemImage: "lifepreserver")
                    .font(.body.weight(.semibold))
                    .padding(.vertical, 12)
                    .frame(maxWidth: .infinity)
                    .foregroundStyle(.white)
                    .background(Theme.text)
                    .clipShape(Capsule())
            }
        }
    }
}
