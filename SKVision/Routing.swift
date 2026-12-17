import Foundation

enum Route {
  enum Engine { case web, youtube }

  static func https(_ text: String) -> URL? {
    guard let c = URLComponents(string: text), c.scheme?.lowercased() == "https",
      let host = c.host, !host.isEmpty, !host.contains(" "), c.user == nil, c.password == nil
    else { return nil }
    return c.url
  }

  static func address(_ raw: String, engine: Engine) -> URL? {
    let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !s.isEmpty else {
      return engine == .youtube ? URL(string: "https://m.youtube.com/") : nil
    }
    let lower = s.lowercased()
    if lower.hasPrefix("https://") { return https(s) }
    if lower.hasPrefix("http://") { return https("https://" + s.dropFirst(7)) }
    if s.contains("://") || s.hasPrefix("//")
      || ["javascript:", "data:", "file:", "blob:", "mailto:", "tel:"].contains(
        where: lower.hasPrefix)
    {
      return nil
    }
    let host = lower.prefix { !"/?#:".contains($0) }
    if !s.contains(where: { $0.isWhitespace }), host.contains("."),
      engine == .web
        || ["youtu.be", "youtube.com", "m.youtube.com", "www.youtube.com"].contains(String(host))
    {
      return https("https://" + s)
    }
    if engine == .web && (lower == "youtube" || lower == "you tube") {
      return URL(string: "https://m.youtube.com/")
    }
    var parts = URLComponents(
      string: engine == .web ? "https://search.brave.com/search" : "https://m.youtube.com/results")
    parts?.queryItems = [URLQueryItem(name: engine == .web ? "q" : "search_query", value: s)]
    let encoded = parts?.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
    parts?.percentEncodedQuery = encoded
    return parts?.url
  }

  static func movie(_ u: URL) -> Bool {
    ["mov", "mp4", "m4v", "m3u8"].contains(u.pathExtension.lowercased())
  }

  // The loopback origin serves only the packaged XR directory.
  static func asset(_ target: String, token: String) -> String? {
    let path = String(target.prefix { $0 != "?" })
    let prefix = "/" + token + "/"
    guard path.hasPrefix(prefix) else { return nil }
    let suffix = String(path.dropFirst(prefix.count))
    if suffix.isEmpty { return "index.html" }
    guard suffix.utf8.count < 256,
      suffix.split(separator: "/", omittingEmptySubsequences: false).allSatisfy({
        !$0.isEmpty && !$0.hasPrefix(".")
          && $0.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || "-_.".contains($0)) }
      })
    else { return nil }
    return suffix
  }
}

struct Hold {
  var key = ""
  var started = 0.0
  var fired = false
  var last = -1.0
  var x = 0.0
  var y = 0.0

  mutating func update(
    _ id: String, x px: Double, y py: Double, time: Double, duration: Double = 0.86
  ) -> Bool {
    guard time > last else { return false }
    let gap = time - last
    last = time
    if id.isEmpty || id != key || gap > 0.38 || (id == "page" && hypot(px - x, py - y) > 0.045) {
      key = id
      started = time
      x = px
      y = py
      fired = false
      return false
    }
    guard !fired, time - started >= duration else { return false }
    fired = true
    return true
  }
}
