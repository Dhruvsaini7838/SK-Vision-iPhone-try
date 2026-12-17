import AVKit
import CoreImage
import MetalKit
import SwiftUI

enum LayoutMode: String, CaseIterable {
  case normal = "Single"
  case twin = "Dual"
  case stereo = "3D SBS"
}

@MainActor final class Movie: ObservableObject {
  let player = AVPlayer()
  let output = AVPlayerItemVideoOutput(pixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
  ])
  @Published var error: String?
  @Published var playing = false
  @Published var elapsed: Double = 0
  @Published var duration: Double = 0
  @Published var mode: LayoutMode = .normal
  @Published var scale: CGFloat = 0.94
  @Published var spacing: CGFloat = 0
  private var timer: Any?
  private var access: URL?
  private var ended = false
  func start(_ url: URL) {
    guard player.currentItem == nil else { return }
    if url.isFileURL && url.startAccessingSecurityScopedResource() { access = url }
    let item = AVPlayerItem(url: url)
    item.add(output)
    player.replaceCurrentItem(with: item)
    timer = player.addPeriodicTimeObserver(
      forInterval: CMTime(seconds: 0.25, preferredTimescale: 600), queue: .main
    ) { [weak self] t in
      Task { @MainActor [weak self] in
        guard let self, let item = self.player.currentItem else { return }
        let d = item.duration.seconds
        self.duration = d.isFinite ? max(0, d) : 0
        self.elapsed = t.seconds.isFinite ? max(0, t.seconds) : 0
        self.playing = self.player.timeControlStatus != .paused
        self.ended = self.duration > 0 && self.elapsed >= self.duration - 0.15
      }
    }
    player.play()
  }
  func check() {
    if let item = player.currentItem, item.status == .failed {
      error = item.error?.localizedDescription ?? "The video could not be opened."
    }
  }
  func toggle() {
    if player.timeControlStatus != .paused {
      player.pause()
    } else {
      if ended { seek(0) }
      player.play()
    }
  }
  func seek(_ seconds: Double) {
    guard seconds.isFinite else { return }
    let t = max(0, duration > 0 ? min(seconds, duration) : seconds)
    player.seek(to: CMTime(seconds: t, preferredTimescale: 600))
    ended = false
  }
  func stop() {
    player.pause()
    if let t = timer {
      player.removeTimeObserver(t)
      timer = nil
    }
    player.currentItem?.remove(output)
    player.replaceCurrentItem(with: nil)
    access?.stopAccessingSecurityScopedResource()
    access = nil
  }
}

struct StandardPlayer: UIViewControllerRepresentable {
  let player: AVPlayer
  func makeUIViewController(context: Context) -> AVPlayerViewController {
    let controller = AVPlayerViewController()
    controller.player = player
    controller.allowsPictureInPicturePlayback = true
    return controller
  }
  func updateUIViewController(_ vc: AVPlayerViewController, context: Context) {}
  static func dismantleUIViewController(_ vc: AVPlayerViewController, coordinator: ()) {
    vc.player = nil
  }
}

// One AVPlayer output and one Metal render pass. No screenshots or network extraction.
final class EyeDisplay: MTKView {
  var output: AVPlayerItemVideoOutput?
  var stereo = false
  var zoom: CGFloat = 1
  var separation: CGFloat = 0
  private var last: CIImage?
  private var renderer: CIContext?
  private var commands: MTLCommandQueue?
  var onUnavailable: (() -> Void)?
  private var waiting: CFTimeInterval = 0
  private var firstFrame = true
  init() {
    let gpu = MTLCreateSystemDefaultDevice()
    super.init(frame: .zero, device: gpu)
    framebufferOnly = false
    isOpaque = true
    preferredFramesPerSecond = 60
    colorPixelFormat = .bgra8Unorm
    if let gpu {
      renderer = CIContext(mtlDevice: gpu, options: [.cacheIntermediates: false])
      commands = gpu.makeCommandQueue()
    }
    isPaused = false
  }
  required init(coder: NSCoder) { fatalError("No storyboard") }
  override func draw(_ rect: CGRect) {
    guard let output, let renderer, let cmd = commands?.makeCommandBuffer(),
      let drawable = currentDrawable
    else { return }
    let now = CACurrentMediaTime()
    let t = output.itemTime(forHostTime: now)
    if firstFrame {
      firstFrame = false
      waiting = now
    }
    if t.isValid && output.hasNewPixelBuffer(forItemTime: t),
      let pixels = output.copyPixelBuffer(forItemTime: t, itemTimeForDisplay: nil)
    {
      last = CIImage(cvPixelBuffer: pixels)
    }
    guard let last else {
      if now - waiting > 4 {
        onUnavailable?()
        onUnavailable = nil
      }
      return
    }
    let screen = CGRect(origin: .zero, size: drawableSize)
    let eye = screen.width / 2
    var image = CIImage(color: CIColor(red: 0, green: 0, blue: 0)).cropped(to: screen)
    for i in 0..<2 {
      var crop = last.extent
      if stereo {
        crop.size.width /= 2
        crop.origin.x += CGFloat(i) * crop.width
      }
      let scale = min(eye / crop.width, screen.height / crop.height) * zoom
      let x = (CGFloat(i) + 0.5) * eye + (i == 0 ? -1 : 1) * eye * separation
      let tx = x - scale * crop.midX
      let ty = screen.midY - scale * crop.midY
      let slice = last.cropped(to: crop).transformed(
        by: CGAffineTransform(a: scale, b: 0, c: 0, d: scale, tx: tx, ty: ty)
      )
      .cropped(to: CGRect(x: CGFloat(i) * eye, y: 0, width: eye, height: screen.height))
      image = slice.composited(over: image)
    }
    renderer.render(
      image, to: drawable.texture, commandBuffer: cmd, bounds: screen,
      colorSpace: CGColorSpaceCreateDeviceRGB())
    cmd.present(drawable)
    cmd.commit()
  }
}

struct TwinPlayer: UIViewRepresentable {
  @ObservedObject var movie: Movie
  func makeUIView(context: Context) -> EyeDisplay {
    let v = EyeDisplay()
    v.output = movie.output
    v.onUnavailable = { [weak model = movie] in
      DispatchQueue.main.async {
        guard let model, model.mode != .normal else { return }
        model.mode = .normal
        model.error = "No dual frames available yet. Play in Single and try Dual again."
      }
    }
    return v
  }
  func updateUIView(_ v: EyeDisplay, context: Context) {
    v.stereo = movie.mode == .stereo
    v.zoom = movie.scale
    v.separation = movie.spacing
  }
  static func dismantleUIView(_ v: EyeDisplay, coordinator: ()) {
    v.isPaused = true
    v.output = nil
  }
}

struct Cinema: View {
  let url: URL
  let autoHand: Bool
  let startDual: Bool
  @StateObject private var pointer = HandPointer()
  @State private var hold = Hold()
  @State private var progress = 0.0
  @State private var mustMove: CGPoint?
  let close: () -> Void
  @StateObject private var movie = Movie()
  @State private var adjusting = false
  @Environment(\.scenePhase) private var phase
  private var actions: [String] {
    [
      "xmark", "gobackward.10", movie.playing ? "pause.fill" : "play.fill", "goforward.10",
      "slider.horizontal.3", movie.mode == .twin ? "SBS" : "Dual",
      pointer.enabled ? "Stop" : "Hand", "Single",
    ]
  }
  private func perform(_ index: Int) {
    switch index {
    case 0: close()
    case 1: movie.seek(movie.elapsed - 10)
    case 2: movie.toggle()
    case 3: movie.seek(movie.elapsed + 10)
    case 4: adjusting.toggle()
    case 5: movie.mode = movie.mode == .twin ? .stereo : .twin
    case 6: pointer.toggle()
    default: movie.mode = .normal
    }
  }
  private func choose(_ p: CGPoint?, height: CGFloat) {
    guard let p, p.y * height >= height - 48 else {
      progress = 0
      hold = Hold()
      if let p, p.y * height < height - 70 { mustMove = nil }
      return
    }
    if let m = mustMove, hypot(p.x - m.x, p.y - m.y) < 0.07 { return }
    mustMove = nil
    let index = min(actions.count - 1, Int(p.x * CGFloat(actions.count)))
    let now = CACurrentMediaTime()
    let trigger = hold.update(
      String(index), x: Double(p.x), y: Double(p.y), time: now, duration: 0.95)
    progress = min(1, (now - hold.started) / 0.95)
    if trigger {
      mustMove = p
      hold = Hold()
      progress = 0
      perform(index)
    }
  }
  var body: some View {
    GeometryReader { g in
      let twin = movie.mode != .normal && g.size.width > g.size.height
      VStack(spacing: 4) {
        if twin { TwinPlayer(movie: movie) } else { StandardPlayer(player: movie.player) }
        if let error = movie.error {
          Button(error + "  ×") { movie.error = nil }.font(.footnote).foregroundStyle(.orange)
        }
        if !twin && g.size.height > g.size.width {
          Text("Rotate for Dual or 3D SBS").font(.footnote).foregroundStyle(.secondary)
        }
        if twin && adjusting {
          HStack {
            ForEach(0..<2, id: \.self) { _ in
              HStack {
                Text("Size")
                Slider(value: $movie.scale, in: 0.52...1)
                Text("Gap")
                Slider(value: $movie.spacing, in: -0.12...0.12)
              }.font(.caption).padding(.horizontal)
            }
          }
        }
        if twin {
          HStack(spacing: 0) {
            ForEach(0..<2, id: \.self) { _ in
              HStack(spacing: 0) {
                ForEach(actions.indices, id: \.self) { i in
                  Button {
                    perform(i)
                  } label: {
                    Group {
                      if i < 5 {
                        Image(systemName: actions[i])
                      } else {
                        Text(actions[i]).lineLimit(1).minimumScaleFactor(0.6)
                      }
                    }.frame(maxWidth: .infinity, minHeight: 44)
                      .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
                      .padding(2)
                  }.buttonStyle(.plain)
                }
              }.font(.system(size: 14, weight: .semibold)).frame(
                width: g.size.width / 2, height: 48)
            }
          }
        } else {
          HStack {
            Button("Close") { close() }
            Button("Dual") { movie.mode = .twin }.disabled(g.size.width <= g.size.height)
            Button("3D SBS") { movie.mode = .stereo }.disabled(g.size.width <= g.size.height)
          }.buttonStyle(.bordered).frame(minHeight: 48)
        }
      }.frame(width: g.size.width, height: g.size.height, alignment: .bottom)
        .overlay(alignment: .topLeading) {
          if twin, let p = pointer.point {
            ForEach(0..<2, id: \.self) { eye in
              ZStack {
                Circle().fill(.black.opacity(0.6))
                Circle().trim(from: 0, to: progress).stroke(Color.mint, lineWidth: 4)
                Circle().fill(Color.white).frame(width: 5, height: 5)
              }.frame(width: 24, height: 24)
                .position(x: (CGFloat(eye) + p.x) * g.size.width / 2, y: p.y * g.size.height)
                .allowsHitTesting(false)
            }
          }
        }
        .onReceive(pointer.$point) { p in if twin { choose(p, height: g.size.height) } }
        .onChange(of: twin, initial: true) { _, enabled in
          if !enabled { pointer.stop() } else if autoHand && !pointer.enabled { pointer.toggle() }
        }
        .onReceive(
          NotificationCenter.default.publisher(for: UIDevice.orientationDidChangeNotification)
        ) { _ in pointer.orient() }
        .onChange(of: pointer.warning) { _, warning in if let warning { movie.error = warning } }
    }.background(.black)
      .onAppear {
        if startDual { movie.mode = .twin }
        movie.start(url)
      }
      .onDisappear {
        pointer.stop()
        movie.stop()
      }
      .onReceive(Timer.publish(every: 1, on: .main, in: .common).autoconnect()) { _ in movie.check()
      }
      .onChange(of: phase) { _, state in
        if state == .background {
          pointer.stop()
          movie.player.pause()
        }
      }
  }
}
