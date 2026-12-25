# Pathfindr iOS & App Store Parity Ruleset (`ios/AGENTS.md`)

Mandatory ruleset for **every agent and developer** editing `heavens/`, `auth.js`, `payments.js`, `config.js`, `consent.js`, `api/heavens-*`, `api/prints.js`, `scripts/build.js`, or anything under `ios/`.

**Core Architecture Principle:** Mobile Web (`www.pathfindr.world`) and the iOS App Store app (**Pathfindr**, bundle ID `world.pathfindr.app`) share **one single UI/engine codebase (`heavens/`)**. Every feature, visual tweak, and bug fix made for mobile web MUST automatically ship to iOS via `npm run build` (`dist/` -> Capacitor iOS). Only Apple-mandated platform differences are allowed, and they MUST stay strictly isolated behind `isNativeIOS()` / `isNativeCapacitor()` / `body.is-ios-native`.

---

## Law 1 — App Identity & Clean Zero-Ad Posture

- **Official App Name:** `Pathfindr` (`CFBundleDisplayName = Pathfindr`, `capacitor.config.json appName = Pathfindr`, `config.js app.name = Pathfindr`). When describing the interactive sky/chart experience, refer to it as **Pathfindr** or the **Pathfindr Astro Tool** (astrology and astronomy tool). The old name **`Map of the Heavens` is permanently retired** — never use it in the iOS bundle, UI copy, or App Store metadata.
- **Zero AdMob & Zero ATT Tracking on iOS:** Pathfindr iOS intentionally ships **ad-free** with zero third-party ad SDKs and zero cross-app tracking.
  - Never re-add `@capacitor-community/admob`, `GADApplicationIdentifier`, `NSUserTrackingUsageDescription`, or `SKAdNetworkItems` to iOS.
  - Keep `NSPrivacyTracking = false` in `PrivacyInfo.xcprivacy`.
  - Keep third-party web analytics (PostHog, Microsoft Clarity, Vercel Insights, Meta/TikTok pixels) strictly firewalled off in native Capacitor WebViews.
- **Target Device Family (v1.0):** `TARGETED_DEVICE_FAMILY = 1` (iPhone-only for v1.0 launch; still runs natively on iPad Pro via Apple's TestFlight iPhone compatibility mode). Do not fork separate iPad UI trees — when Universal iPad is enabled later, the existing responsive breakpoint (`<=1039px` mobile / `>=1040px` desktop) handles portrait and landscape automatically.

---

## Law 2 — Zero Bare `/api/*` Calls & Mandatory iOS CORS

Inside the iOS Capacitor WebView, `window.location.origin` is `capacitor://localhost` (never `https://www.pathfindr.world`).

- **BANNED in `heavens/`:** Any bare relative `fetch("/api/...")` or `fetch('/api/...')` call.
- **MANDATORY:** Route every backend call through:
  - `resolveHeavensApiUrl("/api/...")` from `heavens/src/ui/personal-guide-client.js` (for geocode, geo, Leda narration, personal guide, checkout verification, etc.), OR
  - `resolvePrintsApiUrl(action)` from `heavens/src/ui/entitlements.js` (for physical print/tarot/tee quotes, checkout, and waitlist).
- **MANDATORY on every `api/heavens-*.js` and `api/prints.js` endpoint:** Emit `Access-Control-Allow-Origin` and handle `OPTIONS` preflight for:
  - `https://www.pathfindr.world`, `https://pathfindr.world`
  - `capacitor://localhost`, `https://localhost`, `http://localhost`
  - Local dev (`localhost:*` / `127.0.0.1:*`) and `*.vercel.app` staging preview origins.
- **External Storefront / Legal Links:** Never navigate the native WebView away to a relative `/prints/` path that doesn't exist inside `dist/`. Open web storefront routes (`https://www.pathfindr.world/prints/...`) via `window.Capacitor.Plugins.Browser.open({ url, presentationStyle: "popover" })`.

---

## Law 3 — Apple Guideline 3.1.1 (Digital IAP) vs. 3.1.3(e) (Physical Prints & Tees)

Keep Web and iOS pricing & billing copy cleanly separated without hiding our physical store:

1. **Digital Unlocks (`heavens_full_folio`, `heavens_daily_oracle_*`) — Apple 3.1.1:**
   - Native iOS MUST purchase strictly via **RevenueCat / Apple StoreKit IAP** (`PathfindrPayments.purchaseDigitalProduct`) and MUST always include a visible, working **Restore Purchases** button.
   - **Never hardcode web prices (`$3`) on iOS.** Always read `getDigitalDisplayPrice(...)` from `heavens/src/ui/entitlements.js`, which renders Apple StoreKit's localized `priceString` from RevenueCat (falling back to `config.js`'s `iosFallbackPriceDisplay` before StoreKit loads).
   - **Zero competitor / web billing copy on iOS digital paywalls:** On `isNativeIOS()`, never mention `Stripe`, `Google Play`, or web pricing on digital upgrade screens. Hide external invite-code redemption boxes (`.veil-invite-block`) inside the iOS shell (web `/invite` redemptions still sync automatically via the user's Supabase account).

2. **Physical Prints, Gold-Foil Tarot & Heavyweight Tees — Apple 3.1.3(e):**
   - Physical shipped merchandise MUST stay **visible, advertised, and synced** with `prints/catalog-ssot.mjs` and `prints/merch-engine.js` across both Web and iOS.
   - Physical checkout MUST route through Stripe Checkout / Apple Pay via `Browser.open()` on all platforms (0% Apple IAP fee; IAP is prohibited for physical goods).
   - Use clean customer-facing wording (`Easy Checkout · Apple Pay & Card`) rather than internal payment processor jargon.
   - **Anti-Steering Guard:** On `isNativeIOS()`, advertise free US shipping on `$49+` archival orders, but **never** advertise inside the iOS app that buying a physical item via external checkout unlocks digital app features for free (keep that bonus promotional copy web-only).

---

## Law 4 — Apple Guidelines 4.8 (Sign in with Apple) & 5.1.1(v) (Account Deletion)

- **Native Sign in with Apple First:** On iOS, `PathfindrAuth.signInWithApple()` MUST prefer the native Face ID / Touch ID sheet (`@capacitor-community/apple-sign-in` -> `supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce })`) with automatic web OAuth fallback.
- **Equal Prominence:** Every sign-in surface that offers Google, Facebook, or X MUST display Sign in with Apple with equal visual prominence.
- **Guest Access Preserved:** Never force account creation to browse the live interactive sky.
- **Permanent In-App Account Deletion:** Preserve the 2-step **Delete Account** action (`PathfindrAuth.showDeleteAccountModal()` -> `delete_own_account` RPC + `PathfindrPayments.logOutRevenueCat()` + local storage purge) reachable inside the Account drawer.

---

## Law 5 — iOS Safe Areas, Sensors, WebGL & Build Gate

- **Safe Areas:** Every mobile fixed bar, sheet, modal, or floating button in `heavens/` MUST respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` (Dynamic Island, notch, home indicator).
- **Sensors & Permissions:** Sky Sight Camera AR, GPS, and Compass/Motion MUST degrade gracefully when denied and keep clear on-device `Info.plist` usage descriptions.
- **Cloud-First Builds (No Local Xcode on MacBook Air):** iOS archives and TestFlight uploads run in GitHub Actions ([.github/workflows/ios-build.yml](../.github/workflows/ios-build.yml)) on `macos-15`. Never require Xcode on the MacBook Air.
  - **Mandatory Verification Gate:** Every change touching `heavens/`, `auth.js`, `payments.js`, `config.js`, `consent.js`, or `api/heavens-*` MUST pass:
  ```bash
  npm run build
  node --test heavens/tests/*.test.mjs
  ```
  `scripts/build.js` enforces fail-closed static checks for bare `/api/*` fetches, unmapped bare module specifiers, forbidden secrets, and `Pathfindr` iOS config integrity.

---

## Law 6 — Mandatory Real Timing, Dynamic Island & Apple iOS Simulator QA (Zero Screenshot-Only Fake QA)

1. **Desktop Chrome DevTools screenshots are NEVER iOS QA approval.** Chrome DevTools sets `env(safe-area-inset-top) = 0px` (hiding Dynamic Island collisions), runs on desktop CPU/GPU (hiding WKWebView stalls), and uses synthetic `.click()` calls (hiding swallowed/dropped finger taps).
2. **Read-only agents CANNOT grant interactive Red Team PASS.** Any Red Team / QA verification of mobile/iOS UX MUST execute real timed touch/pointer stress tests under CPU throttling (`4x–6x`) and report measured numbers:
   - Tab switch (`Reading`, `Aspects`, `Chart`, `Sky Key`, `Journal`): `<= 250ms` tap-to-paint, `0` dropped taps.
   - Expand / collapse / `×` close: `1` tap (`100%` first-tap response, `<= 150ms`).
   - Full-sheet open WebGL / playback state: `0` background WebGL renders/sec and `0` DOM teardown under an active touch.
   - Dynamic Island safe zone: verify EVERY top bar (`#mobile-crown`, `#mobile-chalk-top-readout`, `#mobile-edge-timeline`, `#mobile-sheet`, `.ob-tour-card`) stays strictly below the `59px–62px` Dynamic Island band (`safeAreaTop`), including when `env(safe-area-inset-top)` initially reports `0px` on `contentInset: "never"`.
3. **Mandatory Real Apple iOS Simulator Gate Before TestFlight:** `.github/workflows/ios-sim-smoke.yml` (`macos-15`) MUST pass on the exact commit — producing real iPhone Pro Dynamic Island screenshots, settled-app verification, and `WebContent` CPU/crash logs — BEFORE triggering a TestFlight upload via `.github/workflows/ios-build.yml`.

