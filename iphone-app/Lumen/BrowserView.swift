import SwiftUI

struct BrowserView: View {
    @EnvironmentObject var store: AppStore
    @EnvironmentObject var nav: Navigation
    @ObservedObject var model = BrowserModel.shared
    @ObservedObject var guardian = Guard.shared
    @ObservedObject var risk = RiskBadge.shared
    @State private var address = ""
    @State private var editing = false
    @State private var showBookmarks = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 0) {
            addressBar
            ZStack {
                Theme.bg.ignoresSafeArea()
                WebViewContainer(model: model)
                    .opacity(model.hasPage && model.blocked == nil ? 1 : 0)
                // Sperrseite aus der Mac-App (blocked.html)
                PageContainer(model: nav.blockedPage)
                    .opacity(model.blocked == nil ? 0 : 1)
                    .allowsHitTesting(model.blocked != nil)
                if model.blocked == nil && !model.hasPage {
                    emptyPage
                }
                if let t = model.toast {
                    VStack {
                        Spacer()
                        Text(t)
                            .font(.footnote)
                            .padding(.horizontal, 16).padding(.vertical, 10)
                            .background(Theme.text.opacity(0.92))
                            .foregroundStyle(.white)
                            .clipShape(Capsule())
                            .padding(.bottom, 14)
                    }
                    .transition(.opacity)
                }
            }
            toolbar
        }
        .background(Theme.bg)
        .overlay {
            // Notfall- und Fokus-Fenster aus der Mac-App; sperrt den Browser.
            PageContainer(model: guardian.page)
                .opacity(guardian.mode == nil ? 0 : 1)
                .allowsHitTesting(guardian.mode != nil)
                .ignoresSafeArea(.keyboard)
        }
        .sheet(isPresented: $showBookmarks) { BookmarksSheet() }
        .sheet(isPresented: $nav.showHistory) {
            PageContainer(model: nav.historyPage)
                .onAppear { nav.historyPage.run("typeof load === 'function' && load()") }
                .presentationDragIndicator(.visible)
        }
        .animation(.easeInOut(duration: 0.2), value: model.toast)
    }

    private var displayAddress: String {
        guard model.hasPage, let u = model.url, u.scheme?.hasPrefix("http") == true else { return "" }
        return u.host?.replacingOccurrences(of: "www.", with: "") ?? u.absoluteString
    }

    private var addressBar: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                HStack {
                    Image(systemName: model.blocked == nil ? "lock.fill" : "hand.raised.fill")
                        .font(.caption)
                        .foregroundStyle(Theme.accent)
                    TextField("Suchen oder Adresse eingeben", text: $address)
                        .focused($focused)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.webSearch)
                        .submitLabel(.go)
                        .onSubmit {
                            model.open(address)
                            focused = false
                        }
                    if model.isLoading {
                        Button { model.stop() } label: { Image(systemName: "xmark") }
                    } else if model.hasPage {
                        Button { model.reload() } label: { Image(systemName: "arrow.clockwise") }
                    }
                }
                .foregroundStyle(Theme.text)
                .padding(.horizontal, 14)
                .frame(height: 42)
                .background(Theme.card)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.border))
                Button { nav.openJournal() } label: {
                    Text("✎ Tagebuch").font(.footnote.weight(.semibold))
                        .padding(.horizontal, 10)
                        .frame(height: 34)
                        .foregroundStyle(.white)
                        .background(LinearGradient(colors: [Color(hex: 0xc99a3c), Theme.accent], startPoint: .topLeading, endPoint: .bottomTrailing))
                        .clipShape(Capsule())
                }
                Button { nav.openSOS() } label: {
                    HStack(spacing: 6) {
                        Circle().fill(Color(hex: 0xe9b44c)).frame(width: 8, height: 8)
                        Text("Notfall").font(.footnote.weight(.semibold))
                    }
                    .padding(.horizontal, 12)
                    .frame(height: 34)
                    .foregroundStyle(.white)
                    .background(risk.state == 2 ? Theme.accent : Theme.text)
                    .scaleEffect(risk.state == 2 ? 1.06 : 1)
                    .animation(risk.state == 2 ? .easeInOut(duration: 0.9).repeatForever(autoreverses: true) : .default, value: risk.state)
                    .clipShape(Capsule())
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            ProgressView(value: model.isLoading ? max(0.05, model.progress) : 0)
                .tint(Theme.accent)
                .opacity(model.isLoading ? 1 : 0)
                .frame(height: 2)
        }
        .background(Theme.bg)
        .onChange(of: focused) { _, isFocused in
            if isFocused { address = model.hasPage ? (model.url?.absoluteString ?? "") : "" }
            else { address = displayAddress }
        }
        .onChange(of: model.url) { _, _ in if !focused { address = displayAddress } }
        .onChange(of: model.hasPage) { _, _ in if !focused { address = displayAddress } }
    }

    private var toolbar: some View {
        HStack {
            Button { model.goBack() } label: { Image(systemName: "chevron.backward") }
                .disabled(!model.canGoBack && model.blocked == nil)
            Spacer()
            Button { model.goForward() } label: { Image(systemName: "chevron.forward") }
                .disabled(!model.canGoForward)
            Spacer()
            Button { store.toggleBookmark(url: model.url, title: model.title) } label: {
                Image(systemName: store.isBookmarked(model.url) ? "star.fill" : "star")
            }
            .disabled(!model.hasPage || model.blocked != nil)
            Spacer()
            Button { showBookmarks = true } label: { Image(systemName: "book") }
            Spacer()
            Button { nav.showHistory = true } label: { Image(systemName: "clock.arrow.circlepath") }
            Spacer()
            Button { model.goHome(); nav.tab = .start } label: { Image(systemName: "house") }
        }
        .font(.system(size: 19))
        .foregroundStyle(Theme.accent)
        .padding(.horizontal, 22)
        .padding(.vertical, 10)
        .background(Theme.card.shadow(.drop(color: Theme.shadow.opacity(0.08), radius: 6)))
    }

    private var emptyPage: some View {
        ScrollView {
            VStack(spacing: 22) {
                LumenLogo(size: 64).padding(.top, 40)
                Text("Wohin möchtest du?").foregroundStyle(Theme.muted)
                BookmarkTiles()
                SOSButton().padding(.top, 10)
            }
            .padding(20)
        }
    }
}

struct BlockedView: View {
    let reason: BlockReason
    @ObservedObject var model = BrowserModel.shared

    private var title: String { reason == .evening ? "Abendruhe" : "Diese Seite ist ausgeblendet" }

    private var text: String {
        switch reason {
        case .evening: return "Am Abend sind nur noch Tagebuch, Bibel und kirchliche Seiten offen. Zeit, den Tag in Ruhe abzuschliessen."
        case .address(let host): return "Die Seite \(host) ist in Lumen gesperrt."
        case .text: return "Der Inhalt dieser Seite passt nicht zu deinen Einstellungen."
        case .media: return "Video-Dateien werden nicht direkt geöffnet, weil sie nicht geprüft werden können."
        }
    }

    var body: some View {
        VStack(spacing: 18) {
            LumenLogo(size: 72)
            Text(title)
                .font(.title3.weight(.semibold))
                .foregroundStyle(Theme.text)
            Text(text)
                .multilineTextAlignment(.center)
                .foregroundStyle(Theme.muted)
            Text("„Selig, die ein reines Herz haben; denn sie werden Gott schauen.“ Mt 5,8")
                .font(.footnote).italic()
                .multilineTextAlignment(.center)
                .foregroundStyle(Theme.muted)
                .padding(.top, 6)
            if reason == .evening {
                HStack(spacing: 10) {
                    Button("✎ Tagebuch") { Navigation.shared.openJournal() }
                    Button("📖 Bibel") { Navigation.shared.openBible("") }
                }
                .buttonStyle(LumenButtonStyle(secondary: true))
                Button("Tagesevangelium") {
                    if let u = URL(string: "https://www.vaticannews.va/de/tagesevangelium.html") { model.open(url: u) }
                }
                .buttonStyle(LumenButtonStyle(secondary: true))
                .frame(maxWidth: 240)
            }
            Button(reason == .evening ? "Zur Startseite" : "Zurück") {
                if reason == .evening { model.goHome(); Navigation.shared.tab = .start } else { model.goBack() }
            }
                .buttonStyle(LumenButtonStyle())
                .frame(maxWidth: 240)
        }
        .padding(30)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.background)
    }
}

struct BookmarksSheet: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                ForEach(store.bookmarks) { b in
                    Button {
                        if let u = URL(string: b.url) { BrowserModel.shared.open(url: u) }
                        dismiss()
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(b.title).foregroundStyle(Theme.text)
                            Text(b.url).font(.caption).foregroundStyle(Theme.muted).lineLimit(1)
                        }
                    }
                }
                .onDelete { store.bookmarks.remove(atOffsets: $0) }
                .onMove { store.bookmarks.move(fromOffsets: $0, toOffset: $1) }
                .listRowBackground(Theme.card)
            }
            .scrollContentBackground(.hidden)
            .background(Theme.bg)
            .navigationTitle("Lesezeichen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { EditButton() }
                ToolbarItem(placement: .topBarTrailing) { Button("Fertig") { dismiss() } }
            }
        }
        .tint(Theme.accent)
    }
}
