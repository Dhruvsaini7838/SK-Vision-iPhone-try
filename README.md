# SK Vision for iPhone

**Dhruv Saini · XR 7.0 · iPhone running iOS 17 or later**

This is an Xcode source project. It contains a SwiftUI home screen, a WebKit browser, a native movie player and the XR 6.4 workspace. It needs an Apple build and device signing. Once installed, the app runs on the phone. No computer needs to stream the screen. Internet access is required for online content and some XR functions.

## Install on your iPhone

1. Extract the ZIP. Keep the folders together. This project is separate from the GitHub Pages website.
2. On a Mac, use Xcode 16 or later with support for the iOS version on your phone. Open **SKVision.xcodeproj**. No external Swift packages are required.
3. Add your Apple Account under **Xcode > Settings > Accounts**. Select the blue project icon, the **SKVision** target and **Signing & Capabilities**. Keep automatic signing on, select your team and choose a unique bundle identifier if Xcode requests one.
4. Connect and trust your iPhone. Select it as the run destination. Enable Developer Mode on the iPhone if prompted. Press **Run**. Confirm permission prompts on the phone before putting it into the viewer.
5. You can disconnect after installation. Personal Team signing is temporary and may need renewing through Xcode. Use the Apple Developer Program for TestFlight distribution. No signing keys or provisioning profiles are included.

[Apple account and personal testing](https://developer.apple.com/help/account/basics/about-your-developer-account) · [Run an app on a device](https://developer.apple.com/documentation/xcode/running-your-app-in-simulator-or-on-a-device)

### If you use Windows

For a build check, put the **contents** of the extracted folder in a separate GitHub repository. Include the hidden .github folder at the repository root. Keep your existing Pages project intact. Under **Actions > Check iPhone app**, choose **Run workflow**. The manual workflow uses a hosted macOS runner and checks an unsigned Simulator build. Check your account's available Actions minutes first. This does not install an app. A signed device build through a Mac or an Apple build and signing service is still required.

## First session

| Goal | What to do |
| --- | --- |
| Visit a site | Choose **Web**, type a domain or HTTPS URL and press Go. Other text goes to Brave Search. Plain HTTP input is upgraded to HTTPS. |
| Find a video | Choose **YouTube**, type a title and press Go. Select a result on the mobile site. The YouTube tile opens its home page. No search API key is needed for these routes. |
| Keep a page | Tap the bookmark in Single. Open **Saved** on Home. Swipe a saved item to delete it. Home > Browser resumes the last page in this session. |
| Enter the headset browser | Enable **Start Hand in Dual** on Home if desired. Open a page, rotate to landscape and tap **Dual**. In Dual use **Search**, type on the keyboard, select **Web** or **YouTube**, then **Go**. Use the arrows to scroll. **Single** restores the full touch view. |
| Play a local movie | Choose **Cinema** and select a downloaded video from Files. To use a direct video address, enter its HTTPS link under Web. Recognised extensions are MP4, MOV, M4V and M3U8. The codec and server must support iOS playback. |
| Align the picture | Rotate, then choose **Dual** for a normal video or **3D SBS** for a full side-by-side stereo file. Tap the sliders icon for size and gap. Adjust the physical lenses separately. The first setting repeats a flat picture. The second separates the two supplied views. |
| Play games | Choose **Enter XR**, start the headset session and allow motion and camera access if using tracking. Look straight ahead and select **Centre** if the scene is low. Open Games. In racing, hold both hands visible and level until steering locks, then tilt them together like a steering wheel. |
| Leave XR for a site | In the XR browser or YouTube keyboard choose **Open**. A landscape handoff requests native Dual. This closes that XR session. Return using Home > Enter XR. The optional web preview setting is separate. |

## Headset controls

Sit down, turn off portrait orientation lock, keep the rear lens exposed and test outside the viewer first. In Dual, tap **Hand** if it is off. Extend one index finger in good light. Hold still for roughly one second on a command or a page link. Keys use a shorter hold. Move away before selecting again. **Stop** turns off the pointer. After backgrounding, use Hand to restart it. The native browser and cinema use Apple Vision for one-hand pointing. XR has its own tracking and calibration.

In the browser, the play/pause button requests playback on the largest visible video in the main page. Hand pointing follows ordinary HTTPS links. Sites can require touch for video, cookies, forms or sign-in. Use the left view for direct page touch or switch to Single. The compass button opens the current address externally. In Cinema the controls provide close, skip back, pause, skip ahead, adjustment, view switching, Hand and Single. Size and gap sliders require touch.

## Limits and privacy

- Browser Dual mirrors a single WebKit surface with one audio session. This is experimental. Video, sign-in flows, protected content or an entire page may fail to mirror. Try Single or the external browser. YouTube stays in its own site player. Its video streams are never extracted.
- Cinema uses one AVPlayer and draws supported decoded frames to both eyes with Metal. If no frames arrive within four seconds it requests Single. Audio-only streams, protected media, unusual orientation metadata and half-width stereo files may give unexpected results. The app does not convert flat video to true 3D or 360°.
- The XR workspace uses a private, read-only loopback address on the phone. Its origin can change on reopening, so XR settings may reset. Some legacy XR features rely on remote scripts, WebKit capabilities or optional external services. Voice recognition and camera access in that workspace still require device testing. No companion server is bundled.
- Native hand frames are processed on the device. The native browser uses WebKit's persistent site storage. Searches go to the selected service. Websites apply their own data policies. Native bookmarks store complete URLs locally, so avoid saving sensitive links. The included privacy manifest needs review before store distribution.
- Stop using the headset if the images do not line up comfortably. Use it seated and away from obstacles.

## Source and checks

The six Swift files live in SKVision. The XR folder must stay intact as a folder resource. See VERIFICATION.md for the checks and device test list. Retain SKVision/XR/LICENSE, the vendor licence files and SKVision/XR/scenes/CREDITS.md when distributing the project.
