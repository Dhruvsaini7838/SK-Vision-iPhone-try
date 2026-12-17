import SwiftUI
import WebKit

struct Bookmark: Identifiable, Codable {
  let title: String
  let address: String
  var id: String { address }
}

@MainActor final class Browser: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
  let view: WKWebView
  @Published var current: URL?
  @Published var title = "Browser"
  @Published var loading = false
  @Published var error: String?
  @Published var saved: [Bookmark] = []
  @Published var newMovie: URL?
  override init() {
    let config = WKWebViewConfiguration()
    config.allowsInlineMediaPlayback = true
    config.allowsPictureInPictureMediaPlayback = true
    view = WKWebView(frame: .zero, configuration: config)
    super.init()
    view.navigationDelegate = self
    view.uiDelegate = self
    view.allowsBackForwardNavigationGestures = true
    view.scrollView.contentInsetAdjustmentBehavior = .never
    if let data = UserDefaults.standard.data(forKey: "readingList"),
      let items = try? JSONDecoder().decode([Bookmark].self, from: data)
    {
      saved = items
    }
  }
  func go(_ url: URL) {
    guard let url = Route.https(url.absoluteString) else {
      error = "Enter a secure website address."
      return
    }
    if Route.movie(url) {
      newMovie = url
      return
    }
    error = nil
    loading = true
    current = url
    view.load(URLRequest(url: url))
  }
  func bookmark() {
    guard let u = view.url, let valid = Route.https(u.absoluteString) else { return }
    let key = valid.absoluteString
    if saved.contains(where: { $0.address == key }) {
      saved.removeAll { $0.address == key }
    } else {
      saved.insert(Bookmark(title: view.title ?? u.host ?? "Saved", address: key), at: 0)
    }
    persist()
  }
  func persist() {
    UserDefaults.standard.set(try? JSONEncoder().encode(saved), forKey: "readingList")
  }
  func syncTitle() {
    current = view.url
    title = view.title ?? view.url?.host ?? "Browser"
  }
  func pause() {
    view.pauseAllMediaPlayback(completionHandler: nil)
    view.setCameraCaptureState(.none, completionHandler: nil)
    view.setMicrophoneCaptureState(.none, completionHandler: nil)
  }
  func toggleVideo() {
    // Explicit command, only the largest visible inline player in the main document.
    let source = """
      let best, area=0;
      for(const v of document.querySelectorAll('video')){
        const r=v.getBoundingClientRect();
        const size=Math.max(0,Math.min(r.right,innerWidth)-Math.max(0,r.left))
                  *Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(0,r.top));
        if(size>area && getComputedStyle(v).visibility==='visible'){area=size;best=v;}
      }
      if(!best) return false;
      if(best.paused) await best.play(); else best.pause();
      return true;
      """
    view.callAsyncJavaScript(source, arguments: [:], in: nil, in: .defaultClient) {
      [weak self] result in
      if case .success(let value) = result, (value as? Bool) == true {
        self?.error = nil
        return
      }
      self?.error = "Use Single and tap Play on the site."
    }
  }
  func step(_ amount: CGFloat) {
    let s = view.scrollView
    let low = -s.adjustedContentInset.top
    let high = max(low, s.contentSize.height - s.bounds.height + s.adjustedContentInset.bottom)
    s.setContentOffset(
      CGPoint(
        x: s.contentOffset.x, y: min(high, max(low, s.contentOffset.y + amount * s.bounds.height))),
      animated: true)
  }
  // Only follow a visible HTTPS link. No synthetic submission, purchase,
  // popup, permission request or click on protected player controls.
  func follow(_ p: CGPoint) {
    let source = """
      const el=document.elementFromPoint(x*innerWidth,y*innerHeight);
      const a=el && el.closest('a[href]');
      return a && !a.hasAttribute('download') ? a.href : null;
      """
    view.callAsyncJavaScript(
      source, arguments: ["x": Double(p.x), "y": Double(p.y)], in: nil, in: .defaultClient
    ) { [weak self] response in
      guard let self else { return }
      if case .success(let value) = response, let str = value as? String,
        let dest = Route.https(str)
      {
        self.go(dest)
      }
    }
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url else {
      decisionHandler(.cancel)
      return
    }
    if action.targetFrame?.isMainFrame == false {
      decisionHandler(
        ["about", "blob", "https", "data"].contains(url.scheme ?? "") ? .allow : .cancel)
      return
    }
    guard let dest = Route.https(url.absoluteString) else {
      decisionHandler(.cancel)
      if action.navigationType == .linkActivated {
        error = "That link needs another app. Try Safari."
      }
      return
    }
    if action.targetFrame == nil {
      decisionHandler(.cancel)
      if action.navigationType == .linkActivated { go(dest) }
      return
    }
    if Route.movie(dest) && action.navigationType == .linkActivated {
      decisionHandler(.cancel)
      newMovie = dest
      return
    }
    decisionHandler(.allow)
  }
  func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
    loading = true
    error = nil
  }
  func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { syncTitle() }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    loading = false
    syncTitle()
  }
  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError err: Error) {
    fail(err)
  }
  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError err: Error
  ) { fail(err) }
  func fail(_ err: Error) {
    if (err as NSError).code == NSURLErrorCancelled { return }
    loading = false
    error = err.localizedDescription
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    loading = false
    error = "Page stopped. Reload or use Safari."
  }
}

// The same WebKit instance drives both views, with one session and audio track.
// Hardware video and protected surfaces may be absent from the second eye.
final class WebSurface: UIView {
  override class var layerClass: AnyClass { CAReplicatorLayer.self }
  var twin = false { didSet { if twin != oldValue { setNeedsLayout() } } }
  override func layoutSubviews() {
    super.layoutSubviews()
    guard let web = subviews.first, let replicator = layer as? CAReplicatorLayer else { return }
    let w = bounds.width / (twin ? 2 : 1)
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    web.frame = CGRect(x: 0, y: 0, width: w, height: bounds.height)
    replicator.instanceCount = twin ? 2 : 1
    replicator.instanceTransform = CATransform3DMakeTranslation(w, 0, 0)
    CATransaction.commit()
  }
}
struct SiteView: UIViewRepresentable {
  let web: WKWebView
  let twin: Bool
  func makeUIView(context: Context) -> WebSurface {
    let s = WebSurface()
    s.clipsToBounds = true
    s.addSubview(web)
    s.twin = twin
    return s
  }
  func updateUIView(_ s: WebSurface, context: Context) { s.twin = twin }
}

struct HeadBrowser: View {
  @ObservedObject var browser: Browser
  @StateObject private var pointer = HandPointer()
  @State private var keyboard = false
  @State private var symbols = false
  @State private var text = ""
  @State private var engine = Route.Engine.web
  @State private var hold = Hold()
  @State private var progress = 0.0
  @State private var mustMove: CGPoint?
  @Environment(\.scenePhase) var phase
  let autoHand: Bool
  let single: () -> Void
  let home: () -> Void
  private let bar: CGFloat = 48
  private var rows: [[String]] {
    let chars =
      symbols
      ? ["1234567890", ".:/-_?&=%+", "@,#!~()[]"] : ["qwertyuiop", "asdfghjkl", "zxcvbnm./"]
    return chars.map { $0.map(String.init) } + [
      ["123", "Space", "⌫", "Clear"], ["Web", "YouTube", "Go", "Cancel"],
    ]
  }
  private var commands: [String] {
    ["Back", "↑", "↓", "Search", "▶Ⅱ", pointer.enabled ? "Stop" : "Hand", "Single", "Home"]
  }
  private func perform(_ key: String, _ p: CGPoint = .zero) {
    switch key {
    case "Back": browser.view.goBack()
    case "↑": browser.step(-0.72)
    case "↓": browser.step(0.72)
    case "▶Ⅱ": browser.toggleVideo()
    case "Search":
      keyboard = true
      text = ""
      symbols = false
    case "Hand", "Stop": pointer.toggle()
    case "Home":
      pointer.stop()
      home()
    case "Single":
      pointer.stop()
      single()
    case "123": symbols.toggle()
    case "Space": text += " "
    case "⌫": if !text.isEmpty { text.removeLast() }
    case "Clear": text = ""
    case "Web": engine = .web
    case "YouTube": engine = .youtube
    case "Cancel": keyboard = false
    case "Go":
      if let url = Route.address(text, engine: engine) {
        keyboard = false
        browser.go(url)
      }
    case "page": browser.follow(p)
    default: if text.count < 300 { text += key }
    }
  }
  private func choose(_ p: CGPoint?, size: CGSize) {
    guard let p, size.height > bar * 2 else {
      hold = Hold()
      progress = 0
      return
    }
    if let m = mustMove, hypot(p.x - m.x, p.y - m.y) < 0.065 { return }
    mustMove = nil
    let top = keyboard ? bar / size.height : 0
    let edge = 1 - bar / size.height
    let key: String
    if p.y >= edge {
      key = commands[min(commands.count - 1, Int(p.x * CGFloat(commands.count)))]
    } else if keyboard {
      if p.y < top {
        key = ""
      } else {
        let row = rows[min(rows.count - 1, Int((p.y - top) / (edge - top) * CGFloat(rows.count)))]
        key = row[min(row.count - 1, Int(p.x * CGFloat(row.count)))]
      }
    } else {
      key = "page"
    }
    let t = CACurrentMediaTime()
    let duration = keyboard ? 0.58 : 0.93
    let trigger = hold.update(key, x: Double(p.x), y: Double(p.y), time: t, duration: duration)
    progress = key.isEmpty ? 0 : min(1, (t - hold.started) / duration)
    if trigger {
      mustMove = p
      progress = 0
      hold = Hold()
      perform(key, CGPoint(x: p.x, y: p.y / edge))
    }
  }
  private func row(_ keys: [String]) -> some View {
    HStack(spacing: 0) {
      ForEach(keys, id: \.self) { k in
        Button {
          perform(k)
        } label: {
          Text(k == "123" && symbols ? "abc" : k).font(.system(size: 14, weight: .semibold))
            .minimumScaleFactor(0.6).lineLimit(1).frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(
              (k == "Go" || k == "YouTube" && engine == .youtube || k == "Web" && engine == .web)
                ? Color.teal : Color.white.opacity(0.11), in: RoundedRectangle(cornerRadius: 9)
            ).padding(2)
        }.buttonStyle(.plain)
      }
    }
  }
  var body: some View {
    GeometryReader { g in
      ZStack(alignment: .topLeading) {
        SiteView(web: browser.view, twin: true).frame(height: max(1, g.size.height - bar))
          .allowsHitTesting(!keyboard)
        HStack(spacing: 0) {
          ForEach(0..<2, id: \.self) { _ in
            VStack(spacing: 0) {
              if keyboard {
                Text(text.isEmpty ? "Type, then choose Web or YouTube" : text).lineLimit(1)
                  .truncationMode(.head).frame(height: bar)
                ForEach(rows.indices, id: \.self) { i in row(rows[i]) }
              } else {
                Spacer(minLength: 0)
              }
              row(commands).frame(height: bar)
            }.frame(width: g.size.width / 2, height: g.size.height)
              .background(keyboard ? Color.night : Color.clear)
              .overlay(alignment: .topLeading) {
                if let p = pointer.point {
                  ZStack {
                    Circle().fill(.black.opacity(0.6))
                    Circle().trim(from: 0, to: progress).stroke(Color.mint, lineWidth: 4)
                    Circle().fill(Color.white).frame(width: 5, height: 5)
                  }.frame(width: 24, height: 24).position(
                    x: p.x * g.size.width / 2, y: p.y * g.size.height
                  )
                  .allowsHitTesting(false)
                }
              }
          }
        }
        if let warning = pointer.warning ?? browser.error {
          Button(warning + "  ×") {
            pointer.warning = nil
            browser.error = nil
          }.padding(8).background(.black)
        }
      }.onReceive(pointer.$point) { p in choose(p, size: g.size) }
    }
    .onAppear { if autoHand && !pointer.enabled { pointer.toggle() } }
    .onDisappear { pointer.stop() }
    .onChange(of: phase) { _, value in if value == .background { pointer.stop() } }
    .onReceive(NotificationCenter.default.publisher(for: UIDevice.orientationDidChangeNotification))
    { _ in pointer.orient() }
  }
}
