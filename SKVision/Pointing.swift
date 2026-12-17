import AVFoundation
import SwiftUI
import UIKit
import Vision

// Frames stay inside Vision. No image is recorded or sent to the web page.
final class CameraInput: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable
{
  private let capture = AVCaptureSession()
  private let queue = DispatchQueue(label: "skvision.index", qos: .userInitiated)
  private let pose = VNDetectHumanHandPoseRequest()
  private var lastFrame = 0.0
  var result: ((CGPoint?) -> Void)?
  var failure: (() -> Void)?
  func start(_ orientation: AVCaptureVideoOrientation) {
    queue.async { [self] in
      if capture.inputs.isEmpty {
        guard
          let device = AVCaptureDevice.default(
            .builtInWideAngleCamera, for: .video, position: .back),
          let input = try? AVCaptureDeviceInput(device: device), capture.canAddInput(input)
        else {
          failure?()
          return
        }
        let output = AVCaptureVideoDataOutput()
        output.alwaysDiscardsLateVideoFrames = true
        capture.beginConfiguration()
        capture.sessionPreset = .vga640x480
        capture.addInput(input)
        guard capture.canAddOutput(output) else {
          capture.removeInput(input)
          capture.commitConfiguration()
          failure?()
          return
        }
        capture.addOutput(output)
        output.setSampleBufferDelegate(self, queue: queue)
        capture.commitConfiguration()
        pose.maximumHandCount = 1
      }
      if let output = capture.outputs.first, let c = output.connection(with: .video),
        c.isVideoOrientationSupported
      {
        c.videoOrientation = orientation
      }
      if !capture.isRunning { capture.startRunning() }
      if !capture.isRunning { failure?() }
    }
  }
  func stop() { queue.async { [self] in if capture.isRunning { capture.stopRunning() } } }
  func captureOutput(
    _ output: AVCaptureOutput, didOutput sample: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    let t = CACurrentMediaTime()
    guard t - lastFrame > 0.048 else { return }
    lastFrame = t
    do {
      let handler = VNImageRequestHandler(cmSampleBuffer: sample, orientation: .up, options: [:])
      try handler.perform([pose])
      guard let hand = pose.results?.first else {
        result?(nil)
        return
      }
      let tip = try hand.recognizedPoint(.indexTip)
      let pip = try hand.recognizedPoint(.indexPIP)
      let wrist = try hand.recognizedPoint(.wrist)
      let reach = { (p: VNRecognizedPoint) in
        hypot(p.location.x - wrist.location.x, p.location.y - wrist.location.y)
      }
      guard tip.confidence > 0.45, pip.confidence > 0.3, wrist.confidence > 0.25,
        reach(tip) > reach(pip) * 1.09
      else {
        result?(nil)
        return
      }
      let clamp = { (v: CGFloat) in min(0.995, max(0.005, (v - 0.5) * 1.32 + 0.5)) }
      result?(CGPoint(x: clamp(tip.location.x), y: clamp(1 - tip.location.y)))
    } catch { result?(nil) }
  }
}

@MainActor final class HandPointer: ObservableObject {
  @Published var enabled = false
  @Published var point: CGPoint?
  @Published var warning: String?
  private let input = CameraInput()
  private var generation = 0
  init() {
    input.result = { [weak self] raw in
      DispatchQueue.main.async {
        guard let self, self.enabled else { return }
        guard let raw else {
          self.point = nil
          return
        }
        if let p = self.point {
          self.point = CGPoint(x: p.x * 0.46 + raw.x * 0.54, y: p.y * 0.46 + raw.y * 0.54)
        } else {
          self.point = raw
        }
      }
    }
    input.failure = { [weak self] in
      DispatchQueue.main.async {
        self?.stop()
        self?.warning = "Camera unavailable. Use touch or check camera access."
      }
    }
  }
  func toggle() {
    if enabled {
      stop()
      return
    }
    warning = nil
    generation += 1
    let next = generation
    AVCaptureDevice.requestAccess(for: .video) { [weak self] allowed in
      DispatchQueue.main.async {
        guard let self, self.generation == next else { return }
        guard allowed else {
          self.warning = "Enable Camera in iPhone Settings for SK Vision."
          return
        }
        self.enabled = true
        self.orient()
      }
    }
  }
  func orient() {
    guard enabled else { return }
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first {
      $0.activationState == .foregroundActive
    }
    input.start(scene?.interfaceOrientation == .landscapeLeft ? .landscapeLeft : .landscapeRight)
  }
  func stop() {
    generation += 1
    enabled = false
    point = nil
    input.stop()
  }
  deinit { input.stop() }
}
