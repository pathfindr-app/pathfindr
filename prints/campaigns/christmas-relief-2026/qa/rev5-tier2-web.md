# QA Tier 2 Adversarial Meta-Audit — Website Storefront & Studio Gallery Update (Rev 5)

**Auditor:** QA Tier 2 — Adversarial Website Meta-Auditor
**Target Audited:** QA Tier 1 report (`prints/campaigns/christmas-relief-2026/qa/rev5-tier1-web.md`), all 4 remediations (`B1`, `B2`, `D4`, `D3`), unit test suite, Unicode dash compliance, 34 gallery assets, and `--prepared-only` live-baseline overlay readiness against `dpl_4UgaqkQsUPTDafrjmj2dBAqwupGE`.
**Verdict:** **PASS (for local code & visual fixes; deploy overlay MUST include the 3 missed overlay requirements in Section 3 below)**

---

## 1. Independent Verification of Tier 1 Fixes (`B1`, `B2`, `D4`, `D3`)

### B1 — Mobile Horizontal Overflow (`prints/studio.css`) — **PASS (with 1 screenshot scope caveat)**
- **Raw CSS verified:**
  - `prints/studio.css:825-831`: `.geo-hero-media` enforces `min-width: 0; max-width: 100%;`.
  - `prints/studio.css:844-853`: `.geo-hero-caption` enforces `flex-wrap: wrap; gap: 4px 12px;`.
  - `prints/studio.css:1445-1468`: `@media (max-width: 900px)` uses `grid-template-columns: minmax(0, 1fr);` across `.geo-hero-inner`, `.palette-slide`, `.holiday-grid`, `.standalone-section`, and `.game-promo-card`, plus `.geo-hero-inner > * { min-width: 0; }` and `.geo-hero-lead, .geo-holiday-line { max-width: 100%; }`.
- **Direct pixel + programmatic measurement (`27-web-prints-mobile.png`, `780x1688`, 390×844 @ 2x DPR, Dec 11 23:05):**
  - Page background RGB `(244, 242, 234)`. At `y=400`, hero image starts at `x=32px` (`16.0 CSS px` left margin) and ends at `x=747px` (`32px` = `16.0 CSS px` right margin). Exact symmetry; zero horizontal overflow.
  - Caption wraps cleanly to 2 lines (`Maui 1942 Geologic Survey · Stearns & Macdonald Bulletin 7` / `36×24 · From $139 ↗`), carousel nav `Swipe islands · 1 / 4  ←  →` right-aligns to the 16px margin, header `pathfindr` / `Shop prints ↗` aligns cleanly.
- **Adversarial caveat (do not overclaim):** `27-web-prints-mobile.png` is an 844px above-the-fold capture that clips halfway through the 4th pill (`Kauaʻi 1912`). **`.geo-holiday-line` and `#maps` sit below the 844px fold and are NOT rendered in this screenshot.** Their alignment is verified by CSS inspection (`max-width: 100%` inside `minmax(0, 1fr)`), not by rendered pixels in `27-web-prints-mobile.png`.

### B2 — Zero Em/En Dashes Across Modified `prints/` Files — **PASS**
- **Independent Python Unicode scan (`\u2014`, `\u2013`):** **0 hits** across all 8 required files AND all 5 additional git-modified `prints/` files (13 files total):
  - `prints/studio-editions.js` (0), `prints/studio.html` (0), `prints/studio.js` (0), `prints/studio.css` (0), `prints/index.html` (0), `prints/home-root.html` (0), `prints/policies.html` (0), `prints/server/commerce.cjs` (0), `prints/availability.js` (0), `prints/island-collection.js` (0), `prints/product-preview.js` (0), `prints/server/funding.cjs` (0), `prints/server/supplier-catalog.cjs` (0).
- **Spot-checked all 4 Tier 1 hits directly in raw source:**
  - `prints/policies.html:24`: `(with a 1 to 2 day framing lead time)`
  - `prints/studio.css:573`: `/* Storefront studio cards strip on /prints/index.html: borderless, true proportions, zero fake mats */`
  - `prints/studio.css:860`: `/* Unified Gallery: "Maps we make" */`
  - `prints/server/commerce.cjs:352`: `` `TEST ORDER: no physical print will be produced. ${message}` ``

### D4 — Framed Stage Background Seam (`#eeeae2`) — **PASS**
- **Raw CSS verified:** `prints/studio.css:55` (`.studio-stage-frame`) and `prints/studio.css:67` (`.studio-media-wrap`) both set `background: #eeeae2` (`0` occurrences of `#eee9de` remain in `prints/studio.css`), matching `prints/product-preview.js:19`.
- **Direct visual + pixel RGB verification (`27-web-studio-framed-black-desktop.png`, Dec 11 23:06):**
  - Stage margin RGB `(237, 234, 227)` vs JPEG-encoded `PrintProductPreview` backdrop `(237, 234, 226)` (1-LSB JPEG quantization delta, completely seamless with zero vertical sidebars).
  - Settled framed quote confirmed: `Print $265.00` + `Framed print delivery $37.05` = **`Total before tax $302.05`**, top bar `$302.05 · 36 × 24 in (Wide Format) · Classic black frame · + $37.05 shipping`, hidden empty Discount row, `"3D insets"` 3rd thumb label.

### D3 — Freshly Captured Screenshots — **PASS (core 5 proofs), 1 stale leftover flagged**
All 5 freshly captured screenshots (Dec 11 23:05–23:07) were directly inspected via `read_file`:
1. `27-web-prints-mobile.png`: Symmetric 16px margins, zero horizontal overflow, clean wrapped caption & nav.
2. `27-web-studio-maui1942-desktop.png`: `"3D insets"` 3rd thumb label confirmed, empty `Discount` row hidden, settled `$139.00` (`Included (US)`).
3. `27-web-studio-framed-black-desktop.png`: Seamless `#eeeae2` stage, `"3D insets"` label, hidden Discount row, settled `$265.00 + $37.05 = $302.05`.
4. `27-web-studio-haleakala-desktop.png`: Unframed-only (`Finish` shows solely `Unframed art print`, Paper section hidden), settled `$109.00`, active CTA `Continue to checkout · $109.00`.
5. `27-web-studio-bigisland-desktop.png`: Sharp 3rd shot (`3D swatches`, `3 / 4`), hidden Discount row, settled `$139.00` (`Included (US)`).
- **Adversarial catch (non-blocking for prod deploy, clean up QA folder):** `prints/campaigns/christmas-relief-2026/screenshots/27-web-studio-maui1942-detail1-desktop.png` (timestamp `Dec 11 22:47`) was explicitly flagged by Tier 1 in D3 and was **never re-captured or removed**. Direct inspection via `read_file` confirms it still shows the stale `"Insets & swatches"` label and empty `Discount` row. Delete or re-capture it so no stale artifact remains in `screenshots/`.

---

## 2. Automated Tests, Gallery Integrity & Asset Resolution

- **Unit Test Suite — PASS (`18/18`, exit code `0`):**
  Ran `node --test tests/print-studio-editions.test.cjs tests/print-product-preview.test.cjs tests/print-funding.test.cjs tests/print-quote-transitions.test.cjs tests/print-supplier-contract.test.cjs tests/studio-launch.test.cjs` -> `tests 18, pass 18, fail 0`.
- **34/34 Gallery Images & Zero 300-DPI Studio Masters — PASS:**
  - Exact **34/34** JPEGs present under `prints/assets/studio/gallery/<edition-id>/` (4 shots each for `maui-1942-geology`, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`; 3 shots each for the other 6 editions).
  - Verified every single image dimension via `sips`: `01-room.jpg` `1280x960` (190–292 KB), `02-detail-1.jpg` `1200x900` (339–704 KB), `03-detail-2.jpg` `1200x873` / `1200x900` (338–522 KB), `03/04-overview.jpg` `1200x1020` (312–339 KB).
  - Checked all 18 files in `prints/assets/studio/*.jpg`: max dimension `1800x1200` (189–670 KB). **Zero 300-DPI studio masters (`10800x7200` / `7200x10800`) exist anywhere under `prints/assets/`.**
- **Asset Path Resolution — PASS (134 unique refs checked, 0 broken):**
  - Every `/prints/...` reference across `prints/home-root.html`, `prints/index.html`, `prints/studio.html`, `prints/studio.js`, `prints/studio.css`, `prints/studio-editions.js`, and `prints/policies.html` resolves on disk (`0` missing).
  - Verified all live-baseline dependencies referenced by `home-root.html` / `index.html` / `studio.html` / `shop.css` / `product-preview.js` exist in `prints/launch/production-baseline.json` (`dpl_4UgaqkQsUPTDafrjmj2dBAqwupGE`): `public/legacy-game-links.js`, `public/prints/assets/fonts/EBGaramond.ttf`, `public/prints/assets/fonts/EBGaramond-Italic.ttf`, `public/prints/assets/game-n64-cartridge.jpg`, `public/prints/assets/game-screenshot.jpg`, `public/prints/assets/product-templates/frame-{black,brown,natural,white}.png`, and `public/prints/assets/mockups/living-room-wall-v2.png`.
  - Confirmed `prints/home-root.html` vs `prints/index.html` differs only in canonical URL (`/`), `/legacy-game-links.js`, brand `href="/"`, and footer social links (Instagram, X, TikTok).

---

## 3. Adversarial Findings Tier 1 & Coordinator Missed (CRITICAL for B5 `--prepared-only` Overlay)

Programmatic SHA-1 diffing against `prints/launch/production-baseline.json` (`dpl_4UgaqkQsUPTDafrjmj2dBAqwupGE`) caught **3 mandatory overlay requirements** missing from the Coordinator's listed file set. Ignoring these during staging would cause silent production skew:

1. **MUST overlay 4 updated studio preview JPEGs in `prints/assets/studio/` (not just `gallery/`):**
   - `prints/assets/studio/maui-1942-geology.jpg` (`local=f47d24c417` vs `base=e37352c78e`)
   - `prints/assets/studio/hawaii-1945-geology.jpg` (`local=073a8c8a4b` vs `base=b28f4b3df9`)
   - `prints/assets/studio/oahu-1938-geology.jpg` (`local=762f6298bc` vs `base=77488558ef`)
   - `prints/assets/studio/kauai-1912-topo.jpg` (`local=f5a784e782` vs `base=67ae1fbbd1`)
   - **Why:** `prints/studio.js:148` feeds `ed.preview` (`/prints/assets/studio/<id>.jpg`) into `PrintProductPreview.render()` for **`Live room scale`** and **`Print & frame`** modes. Omitting these 4 files would leave old plates in framed/room-scale views on prod.
2. **MUST mirror updated `prints/` files to BOTH `public/prints/...` AND `prints/...` in the staged overlay:**
   - In `dpl_4UgaqkQsUPTDafrjmj2dBAqwupGE`, `index.html`, `studio.html`, `studio.js`, `studio.css`, `studio-editions.js`, and `policies.html` exist in **both** `public/prints/` and `prints/`.
   - **Critical runtime risk:** `api/prints.js:4` (`require('../prints/studio-editions.js')`) and `prints/server/commerce.cjs:5` (`require('../studio-editions.js')`) load **`prints/studio-editions.js`** (not `public/prints/studio-editions.js`). Overlaying only `public/prints/studio-editions.js` would cause client/server catalog skew in production.
3. **Include `prints/server/funding.cjs` in the server overlay:**
   - `prints/server/funding.cjs` also differs from baseline (`PRINTS_FUNDING_BASELINE_CENTS` offset + `$2,500` cap, verified by `tests/print-funding.test.cjs`). Include it alongside `prints/server/commerce.cjs`.
4. **Do NOT copy the 8 orphaned untracked `prints/assets/studio/*-detail-*.jpg` files** into the overlay (`0` references anywhere in `prints/`; replaced by `prints/assets/studio/gallery/`).

### Minor Non-Blocking Notes
- `prints/studio.css` retains duplicate legacy selector blocks (`.studio-collection`, `.studio-collection-head`, `.studio-card-body`, `.studio-card-body h3` at lines 574–693 overridden by lines 861–1070); cascade order is safe (mobile query at line 1469 overrides cleanly).
- `prints/studio.html:119` hardcodes `data-ordering-city="maui"` on the availability status line; verified against `api/prints.js:13` + `prints/availability.js:19` that this is safe/intentional because `action=availability` returns standalone `PRINTS_LIVE_CITIES` (`['maui']`), keeping the studio status message showing `"Ordering open..."` on all 4 studio islands while `commerce.cjs:151-155` enforces `PRINTS_LIVE_STUDIO_CITIES` server-side.

---

## 4. Final Verdict

**PASS** — All 4 Tier 1 code/visual defects (`B1`, `B2`, `D4`, `D3` core captures) are independently verified fixed with 18/18 unit tests passing, 0 em/en dashes, 34/34 gallery images verified, and 0 broken asset paths. Proceed with the `--prepared-only` live-baseline overlay staging **including the 4 updated `prints/assets/studio/*.jpg` preview plates, dual-path mirroring (`public/prints/` + `prints/`), and `prints/server/funding.cjs`**, followed by `check-prints-release.cjs --prepared-only=... --live-review-checkout`.
