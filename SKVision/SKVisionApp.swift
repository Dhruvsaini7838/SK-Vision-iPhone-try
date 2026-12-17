import AVFoundation
import ImageIO
import SwiftUI
import UniformTypeIdentifiers
import WebKit

extension Color {
  static let night = Color(red: 0.025, green: 0.052, blue: 0.102)
  static let lagoon = Color(red: 0.33, green: 0.93, blue: 0.82)
}

@main
struct SKVisionApp: App {
  init() {
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
  }
  var body: some Scene { WindowGroup { Root().preferredColorScheme(.dark).tint(Color.lagoon) } }
}

private enum Screen: Equatable {
  case home, web, xr
  case movie(URL)
}

struct Root: View {
  @StateObject private var browser = Browser()
  @State private var screen: Screen = .home
  @State private var returnTo: Screen = .home
  @State private var input = ""
  @State private var engine = Route.Engine.web
  @State private var dual = false
  @State private var autoHand = false
  @State private var files = false
  @State private var library = false
  @State private var message: String?
  @State private var xrStatus = "Opening XR…"
  @FocusState private var editing: Bool
  @Environment(\.scenePhase) private var phase
  @Environment(\.openURL) private var openURL
  private static let landscape: UIImage? = {
    guard
      let u = Bundle.main.url(
        forResource: "shudu_lake", withExtension: "jpg", subdirectory: "XR/scenes"),
      let src = CGImageSourceCreateWithURL(u as CFURL, nil),
      let thumb = CGImageSourceCreateThumbnailAtIndex(
        src, 0,
        [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceThumbnailMaxPixelSize: 1450,
        ] as CFDictionary)
    else { return nil }
    return UIImage(cgImage: thumb)
  }()

  private func navigate(_ u: URL, headset: Bool = false) {
    editing = false
    if Route.movie(u) {
      play(u, headset: headset)
      return
    }
    engine =
      (u.host == "youtu.be" || u.host == "youtube.com" || u.host?.hasSuffix(".youtube.com") == true)
      ? .youtube : .web
    input = ""
    dual = headset
    screen = .web
    browser.go(u)
  }
  private func submit() {
    guard let u = Route.address(input, engine: engine) else {
      message = "Enter a video title, search term or HTTPS address."
      return
    }
    navigate(u)
  }
  private func play(_ u: URL, headset: Bool = false) {
    browser.pause()
    returnTo = screen == .web ? .web : .home
    dual = headset
    screen = .movie(u)
  }
  private func goHome() {
    editing = false
    browser.pause()
    screen = .home
    dual = false
    input = ""
  }
  private var searchField: some View {
    HStack(spacing: 10) {
      Image(systemName: engine == .web ? "globe" : "play.rectangle.fill")
        .foregroundStyle(engine == .web ? Color.lagoon : Color.red)
      TextField(
        engine == .youtube ? "Search YouTube by title" : "Website, search or video URL",
        text: $input
      )
      .keyboardType(.webSearch).textInputAutocapitalization(.never).autocorrectionDisabled()
      .submitLabel(.go).focused($editing).onSubmit(submit)
      if !input.isEmpty {
        Button {
          input = ""
        } label: {
          Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
        }
      }
      Button(action: submit) { Image(systemName: "arrow.up.circle.fill").font(.title2) }
        .accessibilityLabel("Go")
    }.padding(.horizontal, 14).frame(minHeight: 52).background(
      .white.opacity(0.09), in: RoundedRectangle(cornerRadius: 16))
  }
  private func card(
    _ symbol: String, _ title: String, _ subtitle: String, _ color: Color,
    action: @escaping () -> Void
  ) -> some View {
    Button(action: action) {
      VStack(alignment: .leading, spacing: 7) {
        Image(systemName: symbol).font(.title2).foregroundStyle(color).padding(.bottom, 4)
        Text(title).font(.headline)
        Text(subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(2)
      }.frame(maxWidth: .infinity, minHeight: 102, alignment: .leading).padding(14)
        .background(
          LinearGradient(
            colors: [color.opacity(0.14), Color.white.opacity(0.035)], startPoint: .topLeading,
            endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 20)
        )
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(color.opacity(0.22)))
    }.buttonStyle(.plain)
  }
  private var home: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 17) {
        HStack {
          Image(systemName: "visionpro.fill").font(.title).foregroundStyle(Color.lagoon)
          Text("SK Vision").font(.title.bold())
          Spacer()
          Button {
            library = true
          } label: {
            Image(systemName: "bookmark").padding(10)
          }.accessibilityLabel("Saved pages")
        }
        Picker("Search in", selection: $engine) {
          Text("Web").tag(Route.Engine.web)
          Text("YouTube").tag(Route.Engine.youtube)
        }.pickerStyle(.segmented)
        searchField
        Button {
          xrStatus = "Opening XR…"
          editing = false
          screen = .xr
        } label: {
          ZStack(alignment: .bottomLeading) {
            GeometryReader { g in
              if let image = Self.landscape {
                Image(uiImage: image).resizable().scaledToFill().frame(
                  width: g.size.width, height: g.size.height
                ).clipped()
              }
            }
            LinearGradient(
              colors: [.clear, .black.opacity(0.85)], startPoint: .top, endPoint: .bottom)
            HStack {
              VStack(alignment: .leading, spacing: 5) {
                Text("HEADSET").tracking(2).font(.caption.bold()).foregroundStyle(Color.lagoon)
                Text("Enter XR").font(.title.bold())
                Text("Games, panoramas and hand controls").font(.subheadline)
              }
              Spacer()
              Image(systemName: "arrow.up.right.circle.fill").font(.largeTitle)
            }.padding(18)
          }.frame(height: 175).clipShape(RoundedRectangle(cornerRadius: 24))
        }.buttonStyle(.plain)
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 142), spacing: 12)], spacing: 12) {
          card("play.rectangle.fill", "YouTube", "Browse the mobile site", .red) {
            if let u = Route.address("", engine: .youtube) { navigate(u) }
          }
          card("film.stack", "Cinema", "Choose a video in Files", .cyan) { files = true }
          card("safari", "Browser", browser.current?.host ?? "Open a web page", .blue) {
            if browser.current != nil {
              input = ""
              screen = .web
            } else {
              engine = .web
              editing = true
            }
          }
          card("bookmark.fill", "Saved", "Pages and videos", .orange) { library = true }
        }
        Toggle(isOn: $autoHand) {
          Label("Start Hand in Dual", systemImage: "hand.point.up.left.fill")
          Text("Use the rear camera for browser and cinema controls this session.")
            .font(.caption).foregroundStyle(.secondary)
        }.padding(14).background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16))
        Text(
          "For headset use, sit down and rotate the phone. Use Single if a page or a video only appears in one eye."
        ).font(.footnote).foregroundStyle(.secondary)
        Text("SK VISION   /   DHRUV SAINI").tracking(1.4).font(.caption2).foregroundStyle(
          Color.lagoon.opacity(0.8))
      }.padding(20).frame(maxWidth: 850)
    }.scrollDismissesKeyboard(.interactively)
  }
  private var browserPage: some View {
    VStack(spacing: 4) {
      HStack {
        Button(action: goHome) { Image(systemName: "house.fill").frame(width: 36, height: 42) }
        Menu {
          Button("Web search") {
            engine = .web
            input = ""
            editing = true
          }
          Button("YouTube search") {
            engine = .youtube
            input = ""
            editing = true
          }
          Button("Edit page URL") {
            input = browser.view.url?.absoluteString ?? ""
            engine = .web
            editing = true
          }
          Button("Saved pages") { library = true }
        } label: {
          Image(systemName: "chevron.down.circle").padding(4)
        }
        searchField
      }.padding(.horizontal, 8)
      Text(browser.view.url?.host ?? browser.current?.host ?? "").font(.caption).foregroundStyle(
        .secondary
      ).lineLimit(1)
      if browser.loading { ProgressView().controlSize(.small) }
      if let error = browser.error {
        Text(error).font(.caption).foregroundStyle(.orange).lineLimit(3)
      }
      SiteView(web: browser.view, twin: false)
      HStack {
        Button {
          browser.view.goBack()
        } label: {
          Image(systemName: "chevron.backward")
        }
        Spacer()
        Button {
          browser.view.goForward()
        } label: {
          Image(systemName: "chevron.forward")
        }
        Spacer()
        Button {
          browser.view.reload()
        } label: {
          Image(systemName: "arrow.clockwise")
        }
        Spacer()
        Button {
          browser.bookmark()
        } label: {
          Image(
            systemName: browser.saved.contains(where: {
              $0.address == browser.view.url?.absoluteString
            }) ? "bookmark.fill" : "bookmark")
        }
        Spacer()
        Button {
          if let u = browser.view.url ?? browser.current { openURL(u) }
        } label: {
          Image(systemName: "safari")
        }
        Spacer()
        Button {
          editing = false
          dual = true
        } label: {
          Label("Dual", systemImage: "visionpro")
        }
      }.font(.headline).padding(.horizontal, 20).frame(minHeight: 44)
    }
  }
  var body: some View {
    GeometryReader { geo in
      ZStack {
        LinearGradient(
          colors: [Color(red: 0.05, green: 0.13, blue: 0.18), Color.night, .black],
          startPoint: .topLeading, endPoint: .bottomTrailing
        ).ignoresSafeArea()
        switch screen {
        case .home: home
        case .xr:
          ZStack(alignment: .topTrailing) {
            Text(xrStatus).frame(maxWidth: .infinity, maxHeight: .infinity)
            XRWorkspace(
              open: { u, twin in navigate(u, headset: twin) },
              failed: { e in
                message = e
                goHome()
              })
            Button(action: goHome) {
              Image(systemName: "house.fill").padding(12).background(
                .black.opacity(0.77), in: Circle())
            }
            .accessibilityLabel("Leave XR").padding(3)
          }
        case .web:
          if dual && geo.size.width > geo.size.height {
            HeadBrowser(
              browser: browser, autoHand: autoHand, single: { dual = false }, home: goHome)
          } else {
            browserPage
            if dual {
              Text("Rotate to landscape for Dual").padding(12).background(
                .thickMaterial, in: Capsule()
              ).allowsHitTesting(false)
            }
          }
        case .movie(let url):
          Cinema(url: url, autoHand: autoHand, startDual: dual, close: { screen = returnTo })
        }
      }
    }
    .onChange(of: browser.newMovie) { _, u in
      if let u {
        browser.newMovie = nil
        play(u, headset: dual)
      }
    }
    .onChange(of: phase) { _, state in
      UIApplication.shared.isIdleTimerDisabled = state == .active && screen != .home
      if state == .background { browser.pause() }
    }
    .onChange(of: screen) { _, s in UIApplication.shared.isIdleTimerDisabled = s != .home }
    .fileImporter(
      isPresented: $files, allowedContentTypes: [.movie, .video, .mpeg4Movie, .quickTimeMovie]
    ) { result in
      do { play(try result.get()) } catch { message = error.localizedDescription }
    }
    .sheet(isPresented: $library) {
      NavigationStack {
        List {
          if browser.saved.isEmpty { Text("Open a page and tap the bookmark to save it here.") }
          ForEach(browser.saved) { entry in
            Button {
              library = false
              if let u = Route.https(entry.address) { navigate(u) }
            } label: {
              VStack(alignment: .leading) {
                Text(entry.title).lineLimit(2)
                Text(entry.address).foregroundStyle(.secondary).font(.caption).lineLimit(1)
              }
            }
          }.onDelete {
            browser.saved.remove(atOffsets: $0)
            browser.persist()
          }
        }.navigationTitle("Saved").toolbar { Button("Done") { library = false } }
      }
    }
    .alert(
      "SK Vision", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })
    ) {
      Button("OK") { message = nil }
    } message: {
      Text(message ?? "")
    }
  }
}
