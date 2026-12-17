import Network
import SwiftUI
import WebKit

// WKWebView needs an origin for relative modules, textures and camera access.
// Listen only on IPv4 loopback and serve a read-only path unique to this session.
final class XRHost: @unchecked Sendable {
  private var listener: NWListener?
  private let queue = DispatchQueue(label: "skvision.xr.http")
  private let token = UUID().uuidString
  private static let types = [
    "html": "text/html; charset=utf-8", "js": "text/javascript", "jpg": "image/jpeg",
    "css": "text/css", "txt": "text/plain",
  ]

  func start(_ ready: @escaping (URL?) -> Void) {
    do {
      let options = NWParameters.tcp
      options.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
      let server = try NWListener(using: options)
      listener = server
      server.stateUpdateHandler = { [weak self] state in
        guard let self else { return }
        switch state {
        case .ready:
          if let port = self.listener?.port {
            ready(URL(string: "http://127.0.0.1:\(port)/\(self.token)/"))
          } else {
            ready(nil)
          }
        case .failed: ready(nil)
        default: break
        }
      }
      server.newConnectionHandler = { [weak self] connection in
        guard let self else {
          connection.cancel()
          return
        }
        connection.start(queue: self.queue)
        self.queue.asyncAfter(deadline: .now() + 12) { [weak connection] in connection?.cancel() }
        self.read(connection, Data())
      }
      server.start(queue: queue)
    } catch { ready(nil) }
  }
  private func read(_ connection: NWConnection, _ previous: Data) {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 16384) {
      [weak self] piece, _, done, error in
      guard let self, error == nil, let piece, previous.count + piece.count <= 32768 else {
        connection.cancel()
        return
      }
      let data = previous + piece
      guard let head = data.range(of: Data([13, 10, 13, 10])) else {
        if done { connection.cancel() } else { self.read(connection, data) }
        return
      }
      let fields = String(decoding: data[..<head.lowerBound], as: UTF8.self).components(
        separatedBy: "\r\n")
      let request = fields[0].split(separator: " ")
      guard request.count == 3, request[0] == "GET", let port = self.listener?.port,
        fields.contains(where: { $0.lowercased() == "host: 127.0.0.1:\(port)" }),
        let path = Route.asset(String(request[1]), token: self.token),
        let root = Bundle.main.resourceURL?.appendingPathComponent("XR"),
        let type = Self.types[(path as NSString).pathExtension],
        let payload = try? Data(
          contentsOf: root.appendingPathComponent(path), options: .mappedIfSafe)
      else {
        self.reply(connection, "404 Not Found", "text/plain", Data())
        return
      }
      self.reply(connection, "200 OK", type, payload)
    }
  }
  private func reply(_ c: NWConnection, _ status: String, _ mime: String, _ body: Data) {
    let headers =
      "HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n"
    c.send(content: Data(headers.utf8) + body, completion: .contentProcessed { _ in c.cancel() })
  }
  func stop() { listener?.cancel() }
  deinit { stop() }
}

struct XRWorkspace: UIViewRepresentable {
  let open: (URL, Bool) -> Void
  let failed: (String) -> Void

  @MainActor final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
    let server = XRHost()
    var base: URL?
    var parent: XRWorkspace
    var active = true
    init(_ parent: XRWorkspace) { self.parent = parent }

    func webView(
      _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
      decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
      guard let u = action.request.url else {
        decisionHandler(.cancel)
        return
      }
      if action.targetFrame?.isMainFrame == false {
        decisionHandler(["https", "about", "blob"].contains(u.scheme ?? "") ? .allow : .cancel)
        return
      }
      if let base, u.absoluteString.hasPrefix(base.absoluteString), action.targetFrame != nil {
        decisionHandler(.allow)
        return
      }
      decisionHandler(.cancel)
      if active, action.sourceFrame.isMainFrame, let target = Route.https(u.absoluteString) {
        active = false
        parent.open(target, webView.bounds.width > webView.bounds.height)
      }
    }
    func webView(
      _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
      withError error: Error
    ) {
      if active && (error as NSError).code != NSURLErrorCancelled {
        parent.failed(error.localizedDescription)
      }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
      if active { webView.reload() }
    }
  }
  func makeCoordinator() -> Coordinator { Coordinator(self) }
  func makeUIView(context: Context) -> WKWebView {
    let config = WKWebViewConfiguration()
    config.allowsInlineMediaPlayback = true
    let web = WKWebView(frame: .zero, configuration: config)
    web.isOpaque = false
    web.backgroundColor = .black
    web.scrollView.contentInsetAdjustmentBehavior = .never
    let agent = context.coordinator
    web.navigationDelegate = agent
    web.uiDelegate = agent
    agent.server.start { [weak web, weak agent] base in
      DispatchQueue.main.async {
        guard let web, let agent, agent.active else { return }
        guard let base else {
          agent.parent.failed("Could not start the local XR session. Close it and try again.")
          return
        }
        agent.base = base
        web.load(URLRequest(url: base))
      }
    }
    return web
  }
  func updateUIView(_ web: WKWebView, context: Context) {}
  static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
    coordinator.active = false
    web.stopLoading()
    web.setCameraCaptureState(.none, completionHandler: nil)
    web.setMicrophoneCaptureState(.none, completionHandler: nil)
    web.pauseAllMediaPlayback(completionHandler: nil)
    coordinator.server.stop()
  }
}
