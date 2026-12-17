# XR 7.0 verification

## Checks completed before packaging

| Check | Result |
| --- | --- |
| Swift 6.1 on Linux | All six sources parsed with the iOS 17 target. Syntax only. |
| Foundation Swift executable | Passed URL routing, YouTube query escaping, media classification, local asset path checks and hold timing. |
| XR 6.4 regression scripts | 16 groups passed in Node and 16 in Chromium. Coverage includes both eye buffers, game launch, simulated steering, alignment, window controls and mocked voice commands. |
| Native browser JavaScript | Extracted the JavaScript from Browser.swift and tested links, ignored buttons, missing media and the largest visible video with mocked play/pause in Chromium. Passed. |
| Project structure | Checked Xcode project references, shared scheme, build phases, property lists, resource paths and opaque 1024 pixel app icon. Passed. |

No Xcode or iOS SDK was available in the Linux workspace. The iOS framework calls have not been type-checked or linked. No Simulator build, on-device test, live YouTube playback, TestFlight upload or signing was performed. This is development source. A successful web test does not establish native headset compatibility.

## Repeat the checks

From the project directory, run the portable Swift checks using a Swift toolchain.

```sh
swiftc SKVision/Routing.swift Checks/main.swift -o /tmp/skv-routes
/tmp/skv-routes
```

Use Node 22 or later with a Chromium executable. These development checks are outside the iOS app. The last command also needs Playwright and its Chromium browser installed.

```sh
CHROME_PATH="/path/to/chromium" bash Checks/verify-xr.sh
node Checks/inline-video.cjs
```

On a Mac with Xcode, build the project in Xcode or use the Simulator check below.

```sh
xcodebuild -project SKVision.xcodeproj -scheme SKVision -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
```

## Device acceptance list

- [ ] Install and launch on a signed iPhone. Verify Home with camera permission denied.
- [ ] Enter a domain, a two-word search and a YouTube title with a plus sign. Verify actual destinations, bookmark, delete, back and forward.
- [ ] Tap Play on a public YouTube video in Single. Check sound. Switch to Dual in landscape and check both eyes and one audio track. If mirroring fails, return to Single and record the iOS version.
- [ ] Enable Hand, allow camera access and try the split keyboard, scrolling, ordinary links and play/pause. Hold still after activation to check that a command fires once. Test both landscape orientations.
- [ ] Open a local unprotected H.264 video, a full side-by-side file and a compatible HTTPS stream. Verify playback, size, gap, seeking and close. Confirm the camera indicator disappears after leaving.
- [ ] Enter XR, allow motion and verify panoramic scenes, recentering and two-hand steering. Submit a site from the XR keyboard and check the switch into the browser.
- [ ] Background and reopen. Check for unwanted audio, remaining camera use, heat and battery impact in an extended session.
