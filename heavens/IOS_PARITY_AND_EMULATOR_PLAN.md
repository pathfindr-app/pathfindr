# Map of the Heavens — iOS 1:1 Parity & M1/Simulator Testing Playbook

> **Scope:** Ground-truth audit of `/Users/bradleyarakaki/Desktop/Pathfindr` and this Mac (`Apple M1`, `macOS 26.2`, `8 GB RAM`), plus the exact architecture, emulator/device testing setup, and iOS Safari / `WKWebView` parity checklist for **Map of the Heavens**.

---

## 0. Current Machine & Repo Ground Truth (Verified Today)

Every item below was verified directly on this Mac and repository—no assumptions:

| Layer | Current Verified State | Action Needed |
|---|---|---|
| **Mac Hardware / OS** | **Apple M1 (`arm64`)**, **8 GB RAM**, **macOS 26.2 (`25C56`)**, **Safari 26.2**, LAN `192.168.1.229` (`Bradleys.local`) | Fully supports Xcode iOS Simulator (`arm64` native speed) and Playwright WebKit. |
| **Free Disk Space on `/`** | **21 GiB available** (`228 GiB` SSD, 45% used / snapshots) | **BLOCKER for Xcode:** Full Xcode + 1 iOS Simulator Runtime needs **~25–30 GiB** free (plus unzip headroom). Free disk space or install Simulator runtimes/Xcode on an external APFS SSD first. |
| **Xcode & `simctl`** | `xcode-select -p` = `/Library/Developer/CommandLineTools`. **No `Xcode.app` in `/Applications`.** `xcodebuild` and `xcrun simctl` are **not installed**. | Install Xcode from App Store (or `xcodes`) for native iOS Simulator & App Store builds. |
| **CocoaPods** | `pod` is **not installed**. | **Not needed** if we initialize Capacitor 8 iOS with **Swift Package Manager (SPM)** (`npx cap add ios --packagemanager SPM`). |
| **Playwright & WebKit** | Global **Playwright `1.58.2`** installed at `/opt/homebrew/bin/playwright`. Cache (`~/Library/Caches/ms-playwright/`) has `chromium-1234` & `ffmpeg-1011`, **WebKit (`webkit-2248`) is NOT downloaded yet** (`exists: false`). | **Ready in ~60 seconds (~150 MB):** run `playwright install webkit`—zero Xcode required. |
| **`package.json` & `node_modules/`** | `node_modules/` is **not present**. Has `@capacitor/core ^8.0.0`, `@capacitor/android ^8.0.1`, `@capacitor/app ^8.0.0`, `@capacitor/browser ^8.0.0`, `@capacitor/haptics ^8.0.0`, `@revenuecat/purchases-capacitor ^12.0.3`, `@capacitor-community/admob ^7.2.0`. | **3 gaps to fix before iOS build:** (1) `@capacitor/ios` is **missing**; (2) `@capacitor/cli` is `^7.4.4` (**major mismatch** vs `@capacitor/core ^8.0.0`); (3) `@capacitor/preferences` is missing for persistent iOS storage. |
| **`ios/` Directory** | **Incomplete stub only.** Contains `ios/App/App/capacitor.config.json` (stale `"appName": "Pathfindr"` vs root `"Map of the Heavens"`), `config.xml`, and `capacitor-cordova-ios-plugins/`. **No `App.xcodeproj`, no `Info.plist`, no `AppDelegate.swift`, no `Package.swift`/`Podfile`.** | Remove stub `ios/` (or back up) and run a clean `npx cap add ios --packagemanager SPM` once `@capacitor/ios@^8.0.0` + `@capacitor/cli@^8.0.0` are installed. |
| **Mobile Bundle (`scripts/build.js`)** | **Already built & strong.** Packages `heavens/` + `vendor/three*` + `payments.js`/`auth.js`/`config.js` into `dist/` (**17 MiB total**, of which **14 MiB** is Leda's 23 MP3 clips in `heavens/assets/audio/guide/`) with a fail-closed security & importmap gate and `dist/index.html -> /heavens/` redirect. | Keep `scripts/build.js` as the single source of truth for both Android and iOS bundles. |

---

## 1. Architecture Recommendation for 1:1 Web + iPhone Experience

### Recommended Architecture: **Capacitor 8 (SPM) + Thin Native Swift Instrument Plugins**

Wrap the exact `heavens/` Three.js WebGL2 app (`dist/heavens/`) inside Capacitor's `WKWebView`, and add **5 focused native Swift plugins/extensions** where iOS hardware or Apple policy demands native code:

1. **Zero-Drift Core Rendering & Curriculum (100% Shared WebGL2 / JS / CSS):**
   - Ships the exact same **6 theme presets** (`ASA_SMITH_1850`, `GILDED_OBSIDIAN`, `AHSOKA_HOLO`, `ROSE_AMETHYST`, `DUNE_TAROT`, `CELESTIAL_EMERALD` in `heavens/src/render/presets.js`), custom foil/paper GLSL shaders, bloom pipeline (`samples: 0` TBDR-safe), Leda's 101 Guided Instrument choreography + 23 MP3 clips, ephemeris/astrology math, and Prodigi print configurator.
   - One PR updates Web, PWA, iOS, and Android simultaneously.

2. **Watchmaker Haptics (`CoreHaptics` + `@capacitor/haptics`):**
   - `@capacitor/haptics` is already in `package.json` and `capacitor.config.json`, **but currently has 0 calls in `heavens/src/`**.
   - Wire `@capacitor/haptics` (`Haptics.selectionChanged()` / `Haptics.impact({ style: 'LIGHT' })`) to chronometer ticks, zodiac wheel detents, theme seals, and Leda beat transitions.
   - Add a ~120-line custom Swift `CHHapticEngine` plugin (`HeavensHapticsPlugin.swift`) for continuous watchmaker escapement micro-clicks when scrubbing the time ring or guided collar.

3. **60 Hz Sky-Sight Compass & Gyro (`CoreMotion`):**
   - Mobile Safari's `DeviceOrientationEvent.requestPermission()` suffers from magnetic jitter, inconsistent `webkitCompassHeading` vs `alpha` across orientations, and re-prompting.
   - Add a ~150-line Swift `HeavensMotionPlugin.swift` wrapping `CMMotionManager` (`startDeviceMotionUpdates(using: .xTrueNorthZVertical)` at 60 Hz) streaming quaternions directly to the Three.js camera for rock-steady "point phone at the sky" AR/sky-sight mode.

4. **App Store-Compliant Dual Payment Rails (Already Architected in Code):**
   - **Digital Tiers (Oracle / Astronomer subscriptions & unlocks):** Native **StoreKit 2** via `@revenuecat/purchases-capacitor` (`^12.0.3`, already wired in `heavens/src/ui/entitlements.js` and `payments.js`) + mandatory **Restore Purchases** button (`#btn-order-restore-purchases`).
   - **Physical Prints & Merch (Prodigi framed/archival prints):** **Stripe Checkout + Apple Pay** opened via `@capacitor/browser` (`SFSafariViewController`, already wired in `heavens/src/ui/commerce-studio.js:536-542`), which is explicitly permitted for physical goods under **Apple App Store Review Guideline 3.1.3(e)** and avoids Apple's 30% cut on physical fulfillment.

5. **Native iOS Retention Surfaces (`UserNotifications` + `WidgetKit`):**
   - **Local Notifications (`@capacitor/local-notifications`):** Schedule offline-capable alerts for Daily Leda reflections, Full/New Moons, retrogrades, and major natal transits computed directly from `heavens/src/ephemeris/`.
   - **Standalone SwiftUI `WidgetKit` Extension:** Lock Screen circular/rectangular moon-phase & active transit widget + Home Screen daily sky card. Reads a lightweight JSON snapshot written by the web app into an **App Group `UserDefaults`** container (`group.world.pathfindr.app`) via a ~60-line Swift `WidgetBridgePlugin.swift`—no WebView needed in the widget process.

### Honest Comparison: Capacitor + Swift Plugins vs. Pure Swift / Metal Rewrite

| Dimension | Capacitor 8 + Thin Swift Plugins (Recommended) | Pure SwiftUI + Metal Rewrite |
|---|---|---|
| **Web ↔ iOS Feature Parity** | **100% 1:1 automatically** (6 themes, GLSL foil/paper shaders, Leda beat choreography, ephemeris, print preview). | **Permanent dual-codebase drift.** Every shader tweak, label solver fix, or new Leda lesson must be ported twice (JS/GLSL → Swift/Metal). |
| **Time to App Store TestFlight** | **1–2 weeks** (fix Capacitor 8 iOS setup, audio/CSS parity checklist, RevenueCat StoreKit 2 sandbox QA, CoreHaptics). | **4–6+ months** of full-time iOS graphics + Metal engineering just to reach current feature parity. |
| **Graphics Performance (M1 / A14–A18)** | **60 fps steady** in `WKWebView` WebGL2 (`bloom.js` already caps DPR & disables MSAA for Apple Metal TBDR). | **120 fps ProMotion native**, ~30–40% lower peak RAM & battery draw, instant cold start (<300 ms vs ~900 ms). |
| **Print Artwork Consistency (`AGENTS.md`)** | Preserves exact browser/canvas renderer parity with `/prints` and `heavens/`. | High risk of typography/projection mismatch vs canonical web renderer. |
| **When Pure Swift/Metal Makes Sense** | **Not now.** Revisit only *after* iOS revenue justifies a dedicated iOS graphics engineer, or if you build a separate Apple Vision Pro / 120 Hz Metal-only AR observatory app. | Only if iOS becomes the sole platform or WebGL2 memory limits (>500 MB textures) block future 3D features. |

---

## 2. Testing on 2021 M1-Era Devices & Emulators (Exact Setup)

### Hardware & Engine Deltas: 2021 M1-Era vs. iPhone 15/16 Pro

Testing solely on a desktop browser or a single modern simulator hides real-world regressions across Bradley's target devices:

| Area | 2021 Era (`iPhone 12/13`, `iPhone SE 3`, `iPad Pro M1 2021`, `M1 Mac 8 GB`) | Current Flagships (`iPhone 15 Pro / 16 Pro`) | What to Verify in Map of the Heavens |
|---|---|---|---|
| **Safe Areas & Cutouts** | **Notch:** top `47pt`, bottom `34pt` (`iPhone 12/13`). **SE 3:** top `20pt`, bottom `0pt` (tiny `375×667` viewport). **iPad Pro M1 11":** `834×1194` portrait / `1194×834` landscape, bottom `20pt`. | **Dynamic Island:** top `59pt`, bottom `34pt` (`393×852` or `402×874`). | Top crown, tarot intro header, and bottom chronometer/dock must never clip under the `59pt` Dynamic Island OR crush the `667pt` SE 3 screen. |
| **Refresh Rate** | **60 Hz** (`iPhone 12/13`, `SE 3`); 120 Hz ProMotion on `iPad Pro M1`. | **120 Hz ProMotion** (note: `WKWebView` `requestAnimationFrame` is capped at **60 Hz** by default unless `CADisableMinimumFrameDurationOnPhone` is opted into, and iOS Low Power Mode caps all devices to **30 Hz**). | All camera easings, Leda beat timing, and music crossfades must stay strictly `dtSec`-based (never frame-count based). |
| **WebGL2 / Metal TBDR** | Apple A14/A15 & M1 ANGLE-over-Metal TBDR GPUs. **`EffectComposer` with `samples > 0` causes black tile tearing** (already guarded in `heavens/src/render/bloom.js:5-10` with `samples: 0` and `HalfFloatType` capability check). Max texture size `4096`–`8192`. | A17 Pro / A18 Pro; higher fill-rate, same ANGLE-over-Metal WebGL2 stack. | Verify all 6 themes + bloom + high-res print snapshot export (`preserveDrawingBuffer` fallback) without WebGL context loss. |
| **Memory Ceiling (Jetsam)** | **4 GB RAM** (`iPhone 12/13`, `SE 3`) -> iOS Jetsam aggressively kills `WKWebView` WebContent processes around **~350–500 MB** resident memory! **8 GB** on `M1 Mac` / `iPad Pro M1`. | **8 GB RAM** (`iPhone 15 Pro / 16 Pro`) -> higher headroom (~700–900 MB), hides leaks that crash iPhone 12/13! | Profile memory while switching all 6 themes + playing multiple Leda MP3 lessons + opening Commerce Studio. Dispose Three.js geometries/textures on theme swaps. |
| **Viewport & Form Controls** | Safari/WKWebView `100dvh` dynamically resizes when the URL bar collapses/expands (Safari) or stays fixed (Capacitor `WKWebView`). `<input type="date">` & `<input type="time">` open native iOS wheel/calendar popovers. | Same iOS WebKit engine (Safari 18/26). | Test both Mobile Safari (collapsing toolbar) and Capacitor `WKWebView` (full-bleed `viewport-fit=cover`). |

---

### Option 1 (Best Fidelity — Free on macOS): Xcode iOS Simulator + Safari 26.2 Web Inspector

> **Honest Status on This Mac Today:** Full Xcode is **NOT installed** (`/Library/Developer/CommandLineTools` only), and `/` has only **21 GiB free**. Do Step 1.1 first or Xcode installation will fail mid-extract.

#### Step 1.1 — Free Disk Space (Target: >= 35 GiB Free) or Use an External APFS SSD
```bash
# Check what is eating disk space (e.g. local Time Machine snapshots, caches, old builds)
df -h /
tmutil listlocalsnapshots /
du -sh ~/Library/Caches ~/Library/Developer ~/Desktop/Pathfindr/output 2>/dev/null
```
*(If using an external APFS SSD, you can move Xcode.app there and symlink or point `xcode-select -s /Volumes/<SSD>/Xcode.app/Contents/Developer`.)*

#### Step 1.2 — Install Full Xcode & iOS Simulator Runtime
1. Install **Xcode** from the Mac App Store (or faster/resumable via Homebrew: `brew install xcodesorg/made/xcodes && xcodes install --latest`).
2. Switch active developer directory and download the iOS Simulator runtime:
```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept
xcodebuild -downloadPlatform iOS
xcodebuild -version
xcrun simctl list runtimes
```

#### Step 1.3 — Fix Capacitor 8 Dependencies & Generate a Real `ios/` Xcode Project (SPM, Zero CocoaPods)
> Because `ios/` is currently only a stub and `package.json` has `@capacitor/cli ^7.4.4` (mismatched with `@capacitor/core ^8.0.0`) and is missing `@capacitor/ios`, run:
```bash
cd /Users/bradleyarakaki/Desktop/Pathfindr

# 1. Install dependencies & align Capacitor CLI/iOS/Preferences to v8
npm install
npm install @capacitor/ios@^8.0.0 @capacitor/preferences@^8.0.0
npm install -D @capacitor/cli@^8.0.0

# 2. Replace the incomplete ios/ stub with a clean Capacitor 8 SPM Xcode project
mv ios ios-stub-backup
npm run build
npx cap add ios --packagemanager SPM
npx cap sync ios
```
*(Verify `ios/App/App.xcodeproj` and `ios/App/CapApp-SPM/Package.swift` exist, and that `ios/App/App/capacitor.config.json` now shows `"appName": "Map of the Heavens"`.)*

#### Step 1.4 — Boot Target iOS Simulators & Launch the Exact `WKWebView` App
```bash
# List available simulator devices
xcrun simctl list devices available | grep -E "iPhone (16 Pro|15|SE)|iPad Pro"

# Boot a device matrix (pick one at a time on an 8 GB M1 Mac to avoid RAM swap!)
xcrun simctl boot "iPhone 16 Pro"          # Dynamic Island (59pt top), 393x852
# xcrun simctl boot "iPhone 15"            # Dynamic Island, 60Hz baseline
# xcrun simctl boot "iPhone SE (3rd generation)" # Smallest 375x667, 20pt status bar, 0pt home bar
# xcrun simctl boot "iPad Pro 11-inch (M4)"      # Tablet portrait/landscape (1194px breakpoint test!)
open -a Simulator

# Build, install, and run Capacitor iOS directly on the booted simulator
npx cap run ios
```
*(Tip for 8 GB M1 Mac: only run **one** booted Simulator at a time; shut down the previous one with `xcrun simctl shutdown all` before switching devices.)*

#### Step 1.5 — Attach Safari 26.2 Web Inspector to the Live `WKWebView`
1. In **Safari** on macOS: `Safari -> Settings -> Advanced -> Show features for web developers`.
2. With Map of the Heavens running in the iOS Simulator, open Safari's menu bar: **`Develop -> Simulator — iPhone 16 Pro -> Map of the Heavens (localhost)`**.
3. You now have full live DOM inspection, Console, Network (`capacitor://localhost` MP3 range checks), WebGL/Graphics timeline, and JavaScript Memory Heap snapshots of the exact iOS `WKWebView`.

---

### Option 2 (Zero-Xcode Automated CI/QA — Available Right Now in 60 Seconds): Playwright WebKit

> **Honest Status on This Mac Today:** Global **Playwright `1.58.2`** is **already installed** at `/opt/homebrew/bin/playwright` with built-in descriptors for `iPhone SE (3rd gen)`, `iPhone 13`, `iPhone 15 Pro`, and `iPad Pro 11`. Only the ~150 MB WebKit binary needs downloading!

#### Step 2.1 — Install WebKit Binary (~150 MB, Safe With 21 GiB Free)
```bash
/opt/homebrew/bin/playwright install webkit
```

#### Step 2.2 — Run a Zero-Xcode WebKit Multi-Device Smoke & Screenshot Check Right Now
```bash
# Terminal 1: serve the repo locally (keeps /heavens/ and /vendor/ paths identical to production)
cd /Users/bradleyarakaki/Desktop/Pathfindr
npx serve -l 4173 .

# Terminal 2: run Playwright WebKit across 2021-era & modern iOS device profiles
NODE_PATH=/opt/homebrew/lib/node_modules node -e '
const { webkit, devices } = require("playwright");
(async () => {
  const browser = await webkit.launch({ headless: true });
  const targets = ["iPhone SE (3rd gen)", "iPhone 13", "iPhone 15 Pro", "iPad Pro 11", "iPad Pro 11 landscape"];
  for (const name of targets) {
    const ctx = await browser.newContext({ ...devices[name] });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("http://127.0.0.1:4173/heavens/", { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    await page.screenshot({ path: `/tmp/heavens_webkit_${slug}.png` });
    const webgl = await page.evaluate(() => {
      const c = document.querySelector("canvas");
      return c ? { w: c.width, h: c.height } : null;
    });
    console.log(name, "canvas:", webgl, "errors:", errors.length);
    await ctx.close();
  }
  await browser.close();
})();
'
```

#### What Playwright WebKit Catches vs. What ONLY Real iOS Simulator / Physical Device Catches

| Caught by Playwright WebKit (Today, Zero Xcode) | ONLY Caught on iOS Simulator / Real iPhone |
|---|---|
| WebKit CSS layout, `100dvh`, `EB Garamond` font rendering, flex/grid overflow | Actual `env(safe-area-inset-*)` notch (`47pt`) & Dynamic Island (`59pt`) geometry |
| WebKit WebGL2 shaders, Three.js bloom, JS errors, touch event plumbing | **`HTMLAudioElement.volume` read-only lock**, `AVAudioSession` mute-switch behavior, real iOS MP3 scrubbing over `capacitor://` |
| Responsive breakpoints (`375px` SE, `390px` iPhone 13, `1194px` iPad landscape) | Real iOS virtual keyboard viewport resize & `<input>` auto-zoom behavior |
| Automated CI regression screenshots & DOM assertions | `CoreHaptics`, `CoreMotion`, `StoreKit 2` sandbox IAP, Apple Pay sheet, iOS Jetsam 4 GB RAM pressure |

---

### Option 3 (Physical 2021 iPhone / iPad Testing): LAN Preview + Safari Web Inspector + Capacitor Live Reload

#### 3A. Instant Safari / PWA Testing on a Physical 2021 iPhone/iPad (Zero Xcode Required Today)
```bash
# On this Mac (LAN IP verified as 192.168.1.229 / Bradleys.local):
cd /Users/bradleyarakaki/Desktop/Pathfindr
npx serve -l tcp://0.0.0.0:4173 .
```
1. On the iPhone/iPad (same Wi-Fi), open Safari to **`http://192.168.1.229:4173/heavens/`** (or `http://Bradleys.local:4173/heavens/`).
2. **Need HTTPS** (required by iOS Safari for `Geolocation`, `DeviceOrientation`, Service Worker PWA install, and `crypto.subtle`): use `caddy` or `cloudflared`/`ngrok` tunnel, or deploy a Vercel preview URL:
   ```bash
   # Quick local HTTPS tunnel via Cloudflare (if installed) or Vercel preview:
   # npx vercel --prod=false
   ```
3. **Attach Mac Safari Web Inspector over USB:**
   - On iPhone/iPad: `Settings -> Apps -> Safari -> Advanced -> Web Inspector = ON`.
   - Plug into this Mac via USB -> trust computer -> Mac Safari `Develop -> <Bradley's iPhone/iPad> -> Map of the Heavens`.

#### 3B. Physical Device Capacitor Native Live-Reload (Once Xcode Is Installed)
```bash
# Terminal 1: local static server on LAN
npx serve -l tcp://0.0.0.0:4173 dist

# Terminal 2: launch native iOS app on USB-connected iPhone with live reload pointing to this Mac
npx cap run ios --livereload --external --host=192.168.1.229 --port=4173
```
*(Requires a free Apple ID Personal Team in Xcode `Signing & Capabilities` for 7-day dev signing, or paid Apple Developer Program `$99/yr` for TestFlight / StoreKit 2 / App Store.)*

---

## 3. Mandatory iOS Safari / `WKWebView` Parity Checklist (Onboarding, Tour & Leda Audio)

Every item below was checked against the actual `heavens/` source code. Items marked **[REAL BUG FOUND]** are confirmed defects in the current repo that will bite on iOS.

### A. Leda Audio, Ambient Music & iOS Media Session

- [ ] **[REAL BUG FOUND — CRITICAL] Replace `guidedMusicAudio.volume` ducking with Web Audio `GainNode`:**
  - **Where:** `heavens/src/app.js:3817` (`guidedMusicAudio.volume = 0.0`) and `heavens/src/app.js:3847-3851` (`targetVol = isSpeaking ? 0.055 : 0.145; guidedMusicAudio.volume = ...`).
  - **Why it breaks on iOS:** Apple WebKit makes `HTMLMediaElement.volume` **read-only (`1.0`)** on iOS Safari and `WKWebView`—writes are silently ignored. On iPhone/iPad, `ambient_yoga.mp3` will play at **100% full volume** directly over Leda's voice!
  - **Fix:** Fetch + `decodeAudioData` `ambient_yoga.mp3` into a looping `AudioBufferSourceNode` connected to a `GainNode` on the shared `AudioContext`, and ramp `gainNode.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.25)`. (Prefer `decodeAudioData` over `createMediaElementSource`, which has known iOS `WKWebView` silence quirks with custom URL schemes.)
- [ ] **Synchronous User-Gesture Audio Unlock (Single Tap Unlocks Everything):**
  - Keep reusing the single `guidedAudio` element (`heavens/src/app.js:3027` / `ensureGuidedAudio`—good pattern!), AND on the user's first tap of **"Begin Tour" / "Explore" / Sound toggle**, synchronously inside the `click`/`touchend` handler:
    1. Call `soundEngine.unlock()` (resumes `AudioContext` + 1-sample silent buffer—already present in `sound-engine.js:768`).
    2. Prime `guidedAudio` (`guidedAudio.playsInline = true; guidedAudio.setAttribute("playsinline", "");`) and start or prime playback within the gesture so auto-advancing to `step 2..N` inside `onended` is never blocked by WebKit's autoplay gate.
- [ ] **Capacitor `WKWebView` Hardware Mute Switch & Inline Media Config:**
  - In `ios/App/App/AppDelegate.swift`, configure `AVAudioSession` on launch so Leda's spoken tour still plays when the iPhone ringer switch is muted (standard for audio guides/meditation apps):
    ```swift
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers])
    try? AVAudioSession.sharedInstance().setActive(true)
    ```
  - In `WKWebViewConfiguration` (Capacitor iOS), verify `allowsInlineMediaPlayback = true` and `mediaTypesRequiringUserActionForPlayback = []` so Leda lessons never hijack the screen into iOS fullscreen media player mode.
- [ ] **Verify MP3 Scrubbing (`#guided-scrubber`) Over `capacitor://localhost`:**
  - `heavens/src/app.js:5601-5604` checks `audioEl.seekable` before seeking. Test scrubbing mid-clip on the real iOS Simulator; if `WKURLSchemeHandler` returns `seekable.length === 0` (missing `206 Partial Content`), fetch the active clip as a `Blob` (`URL.createObjectURL(blob)`) on native iOS so seeking is instant and 100% deterministic.
- [ ] **Bundle Size Check:** `heavens/assets/audio/guide/` is currently **14 MiB** (23 MP3s, total `dist/` = **17 MiB**)—well under Apple's 200 MB cellular download limit and fast to bundle offline inside the `.ipa`.

### B. Viewport, Safe Areas & Input Ergonomics

- [ ] **[REAL BUG FOUND] Fix iOS Auto-Zoom on iPad Landscape & `.top-search-input`:**
  - **Where:** `heavens/styles.css:596` (`.top-search-input` is `12.5px`), `styles.css:2509` (`.st-input` is `13px`), `styles.css:2759` (`date`/`time` is `12px`).
  - **Gap:** The `font-size: 16px` iOS auto-zoom guard at `styles.css:5273-5278` only lives inside `@media (max-width: 1039px)` and omits `.top-search-input` and `<select class="order-select">`. On **iPad Pro M1 landscape (`1194×834`)**, width > `1039px`, so tapping Birth Date, Search, or Email triggers WebKit's jarring page zoom.
  - **Fix:** Apply `font-size: 16px` inside `@media (pointer: coarse)` across **all** `input, select, textarea` elements (including `.top-search-input`, `#birth-date`, `#birth-time`, `#account-email-input`, `#order-coupon`).
- [ ] **Safe-Area Insets Across All 3 iOS Geometries:**
  - `heavens/index.html:5` already has `viewport-fit=cover` and `styles.css` uses `env(safe-area-inset-*)` widely.
  - Audit specifically on **iPhone 16 Pro (`59pt` top Dynamic Island, `34pt` bottom home indicator)** and **iPhone SE 3 (`20pt` top, `0pt` bottom, `667pt` height)** for:
    - Tarot Intro top bar (`.tarot-intro-top`), Guided Tour top collar & bottom board, Birth Chart drawer, Account drawer, and Commerce Studio checkout CTA.
- [ ] **Native `<input type="date">` & `<input type="time">` Ergonomics (`#birth-date`, `#birth-time`):**
  - On iOS WebKit, `type="date"` / `type="time"` renders as a compact pill that ignores standard line-height unless explicitly styled with `min-height: 44px; min-width: 128px; display: flex; align-items: center; color-scheme: dark;` and tested in both **Archival (light parchment)** and **Obsidian/Indigo (dark)** themes so the native iOS popover label stays legible.
- [ ] **Prevent Rubber-Band Overscroll Over the 3D Canvas:**
  - Set `scrollView.bounces = false` on Capacitor's `WKWebView` (or `capacitor.config.json` -> `"ios": { "scrollEnabled": false }`) while keeping internal drawers (`overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain;`) smoothly scrollable.

### C. Storage Persistence, Lifecycle & Native Compliance

- [ ] **[IMPORTANT] Mirror Critical `localStorage` Keys to `@capacitor/preferences` (`UserDefaults`):**
  - **Where:** `heavens/src/ui/entitlements.js` (`ENTITLEMENT_STORAGE_KEY`, `WAITLIST_STORAGE_KEY`), `sound-engine.js` (mute state), `analytics.js` (`pathfindr-ads-consent-v1`, `pf_vid_v1`), plus any onboarding-completed / birth-profile / Leda-progress state.
  - **Why:** iOS can purge `WKWebView` `localStorage` under low-storage pressure or across certain WebView origin changes, whereas `@capacitor/preferences` writes to native iOS **`UserDefaults`** (survives restarts, OS cache pressure, and iCloud/device backups).
  - **Pattern:** Create a tiny `heavens/src/ui/storage.js` wrapper that reads synchronously from `localStorage` on boot and asynchronously hydrates/mirrors critical keys to `Capacitor.Plugins.Preferences` when `isNativeCapacitor()` is true.
- [ ] **Service Worker Isolation (Already Good — Preserve It):**
  - `heavens/src/ui/entitlements.js:363` already skips `navigator.serviceWorker.register("./sw.js")` when `isNativeCapacitor()` is true. Keep this guard—`WKWebView` custom schemes do not support Service Workers and local bundle assets are already offline on disk.
- [ ] **App Background / Foreground Lifecycle (`App.addListener('appStateChange')`):**
  - On iOS backgrounding (`isActive === false`), pause Three.js `requestAnimationFrame`, pause `guidedAudio` / suspend `AudioContext`, and flush state—then cleanly resume on foreground to prevent WebGL context loss or watchdog kills.
- [ ] **Info.plist Privacy Usage Strings & Apple Review Hygiene:**
  - Add only the keys actually used: `NSLocationWhenInUseUsageDescription` (for "Tonight's Sky at Your Location") and `NSMotionUsageDescription` (when CoreMotion Sky-Sight ships).
  - Ensure zero web-only install prompts ("Add to Home Screen" / PWA waitlist banner) appear inside Capacitor (`isNativeCapacitor()` hides them), and ensure **Restore Purchases** + **Account Deletion** (Apple Guideline 5.1.1(v)) are visible in the Account / Membership drawer before App Store submission.

---

## 4. Recommended Next Execution Sequence

1. **Right now (2 minutes, zero Xcode):** Run `/opt/homebrew/bin/playwright install webkit` and execute the Option 2 multi-device WebKit check across `iPhone SE (3rd gen)`, `iPhone 13`, `iPhone 15 Pro`, and `iPad Pro 11 landscape`.
2. **Immediate code fixes (works on both Web & iOS):**
   - Fix `ambient_yoga.mp3` ducking via Web Audio `GainNode` (eliminates the iOS read-only `.volume` bug).
   - Move the `font-size: 16px` input guard to `@media (pointer: coarse)` including `.top-search-input` and `<select>`.
   - Wire `@capacitor/haptics` to tactile UI detents and add a `Preferences`-backed storage mirror for onboarding/birth-chart/entitlements.
3. **Full iOS Simulator & TestFlight unlock:** Free ~30 GiB on `/` (or attach an external APFS SSD), install Xcode + iOS Simulator runtime, upgrade `@capacitor/cli` to `^8.0.0`, add `@capacitor/ios@^8.0.0` + `@capacitor/preferences@^8.0.0`, regenerate `ios/` with `--packagemanager SPM`, and inspect the live `WKWebView` in Safari 26.2 Web Inspector on `iPhone 16 Pro`, `iPhone SE (3rd gen)`, and `iPad Pro 11`.
