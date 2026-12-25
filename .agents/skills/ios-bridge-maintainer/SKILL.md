---
name: ios-bridge-maintainer
description: >-
  Dedicated Pathfindr Web-to-iOS Capacitor bridge maintainer and App Store
  compliance specialist. Trigger whenever editing heavens/, ios/, auth.js,
  payments.js, config.js, consent.js, api/heavens-*, api/prints.js,
  scripts/build.js, mobile touch/layout UX, or preparing a TestFlight / App
  Store release.
---

# Pathfindr iOS Bridge Maintainer

Mobile Web (`www.pathfindr.world`) and the iOS app (**Pathfindr**, bundle `world.pathfindr.app`) share **one single codebase (`heavens/`)**. Never fork platform UI trees. Isolate Apple-mandated differences strictly behind `isNativeIOS()`, `isNativeCapacitor()`, and `body.is-ios-native`.

Always consult `ios/AGENTS.md` for canonical law details when modifying native bridges or compliance flows.

## 1. Identity & Zero-Ad Posture
- Official app name is **`Pathfindr`** (`CFBundleDisplayName`, `capacitor.config.json`, `config.js`), described as **Pathfindr** or the **Astro Tool** (astrology and astronomy tool). **`"Map of the Heavens"` is permanently retired** — never use it in bundle config, UI copy, or App Store metadata.
- Zero AdMob, zero ATT tracking (`NSPrivacyTracking = false`), zero third-party web analytics (PostHog, Clarity, Vercel Insights, Meta/TikTok pixels) inside native Capacitor WebViews.
- v1.0 target device family is `TARGETED_DEVICE_FAMILY = 1` (iPhone-only; responsive `<=1039px` / `>=1040px` handles iPad compatibility automatically).

## 2. Zero Bare `/api/*` & Mandatory Capacitor CORS
Inside iOS WKWebView, `window.location.origin` is `capacitor://localhost`.
- **Banned in `heavens/`:** Bare `fetch("/api/...")` or `fetch('/api/...')`.
- **Required:** Route all backend calls through `resolveHeavensApiUrl("/api/...")` (`heavens/src/ui/personal-guide-client.js`) or `resolvePrintsApiUrl(action)` (`heavens/src/ui/entitlements.js`).
- **API CORS:** Every `api/heavens-*.js` and `api/prints.js` endpoint must allow `https://www.pathfindr.world`, `https://pathfindr.world`, `capacitor://localhost`, `https://localhost`, `http://localhost`, local dev ports, and `*.vercel.app` preview origins, and handle `OPTIONS` preflight.
- **External links:** Open `/prints/...` or legal URLs from native iOS using `window.Capacitor.Plugins.Browser.open({ url, presentationStyle: "popover" })`. Never navigate WKWebView to a relative path absent from `dist/`.

## 3. Apple 3.1.1 (Digital IAP) vs. 3.1.3(e) (Physical Merch)
- **Digital unlocks** (`heavens_full_folio`, `heavens_daily_oracle_*`): Strictly RevenueCat / StoreKit IAP (`PathfindrPayments.purchaseDigitalProduct`) + visible **Restore Purchases** button + localized StoreKit price via `getDigitalDisplayPrice(...)`. On `isNativeIOS()`, never mention Stripe, Google Play, or hardcoded web prices (`$3`), and hide external invite-code redemption boxes (`.veil-invite-block`).
- **Physical prints, gold-foil tarot & heavyweight tees:** Stay prominently visible and synced with `prints/catalog-ssot.mjs` and `prints/merch-engine.js`, using `Easy Checkout · Apple Pay & Card` via `Browser.open()`. On `isNativeIOS()`, never claim physical orders unlock digital features inside the app.
- **Auth & Deletion (4.8 & 5.1.1(v)):** Prefer native Sign in with Apple (`@capacitor-community/apple-sign-in`), keep equal visual prominence alongside Google/Facebook/X, preserve guest browsing, and keep the 2-step **Delete Account** flow (`delete_own_account` RPC + RevenueCat logout + local purge) intact.

## 4. Real-Timing, Thermal & Dynamic Island QA Gate (Fail Closed)
Desktop Chrome DevTools screenshots (`env(safe-area-inset-top) === 0px`, desktop CPU, synthetic `.click()`) are **never** valid iOS PASS evidence. Read-only agents cannot grant interactive Red Team PASS.

Before any iOS UI/perf sign-off, run timed pointer/touch stress tests under `4x–6x` CPU throttling and verify real measured budgets:
- **Bottom dock tab switch** (`Reading`, `Aspects`, `Chart`, `Sky Key`, `Journal`): `<= 250ms` tap-to-paint, `0` dropped taps across rapid pointer sequences.
- **Card expand/collapse & `×` close:** `1` tap (`100%` first-tap success, `<= 150ms`).
- **Occluded WebGL budget:** `0` background WebGL renders/sec and `0` DOM teardown re-renders while a full-height mobile sheet is open.
- **Top bar / timeline hit target:** Full container box `>= 44px` height interactive on tap/drag.
- **Dynamic Island clearance:** Verify `#mobile-crown`, `#mobile-chalk-top-readout`, `#mobile-edge-timeline`, `#mobile-sheet`, and `.ob-tour-card` stay strictly below `59px–62px` (`safeAreaTop`), including when `env(safe-area-inset-top)` initially reports `0px` on `contentInset: "never"`.

## 5. Build & Cloud Release Gate (No Local Xcode Required)
1. Always run and pass locally before pushing:
   ```bash
   npm run build
   node --test heavens/tests/*.test.mjs
   ```
2. Push to `dev` first for HTTPS preview verification.
3. Run `.github/workflows/ios-sim-smoke.yml` (`macos-15`) on the **exact combined commit** and inspect real iPhone Pro Dynamic Island screenshots + WebContent CPU/crash logs before triggering `.github/workflows/ios-build.yml` for TestFlight.
