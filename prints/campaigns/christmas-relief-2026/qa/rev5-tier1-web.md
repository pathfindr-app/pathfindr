# QA Tier 1 Audit — Website Storefront & Studio Gallery Update (Rev 5)

**Auditor:** QA Tier 1 — Website Prompt & Visual Auditor
**Scope:** Local build (`prints/index.html`, `prints/home-root.html`, `prints/studio.html`, `prints/studio.js`, `prints/studio.css`, `prints/studio-editions.js`, `prints/policies.html`, `scripts/build-studio-gallery.swift`, `prints/assets/studio/gallery/**`, `prints/campaigns/christmas-relief-2026/screenshots/27-web-*.png`)
**Verdict:** **VETO / FAIL** (2 local blockers + 1 stale screenshot set + 1 pre-deploy staging blocker; fix before deployment)

---

## 1. Blockers & Concrete Defects

### B1 [BLOCKER — Visual / Mobile Layout]: Horizontal overflow on 390w mobile storefront (`prints/index.html` & `prints/home-root.html`)
- **Evidence:** Direct pixel inspection of `prints/campaigns/christmas-relief-2026/screenshots/27-web-prints-mobile.png` (`780x1688`, 390×844 @ 2x DPR) and `prints/studio.css:780-855, 1442-1456`.
- **Observed pixels in `27-web-prints-mobile.png`:**
  - The `.geo-hero-media` room photo starts ~16 CSS px from the left edge and runs flush to/past the right viewport edge (0px right margin).
  - The caption `Maui 1942 Geologic Survey · Stearns & Macdonald Bulletin 7   36×24 · From $139 ↗` renders on a single unwrapping line whose `↗` collides with the rightmost pixel edge; the `→` carousel button also hugs the right edge.
  - Below the hero, the `border-top` rules on `.geo-holiday-line` and `<section class="studio-collection">` (`Maps we make`) terminate ~85 CSS px short of the right edge, confirming the page overflows horizontally beyond 390px.
- **Root cause:**
  - `prints/studio.css:1443-1449` overrides `.geo-hero-inner` to `grid-template-columns: 1fr` (which defaults to `minmax(auto, 1fr)`, unlike desktop's `minmax(0, ...)`).
  - `.geo-hero-media` (`prints/studio.css:825`) lacks `min-width: 0; max-width: 100%`.
  - `.geo-hero-caption` (`prints/studio.css:842-850`) is `display: flex; justify-content: space-between; gap: 12px;` with no `flex-wrap: wrap`, forcing the grid column wider than 358px on 390w viewports.
- **Required fix:** Use `grid-template-columns: minmax(0, 1fr)` inside `@media (max-width: 900px)` (`prints/studio.css:1443-1450`), add `min-width: 0; max-width: 100%;` to `.geo-hero-inner > *` / `.geo-hero-media`, add `flex-wrap: wrap` to `.geo-hero-caption`, and re-verify `document.documentElement.scrollWidth <= window.innerWidth` on 390w mobile with a fresh screenshot.

### B2 [BLOCKER — Prompt Requirement]: Em/En dashes present in modified `prints/` files
- **Requirement:** *"zero em/en dashes across modified `prints/` files."*
- **Concrete hits (verified by Python Unicode scan):**
  1. `prints/policies.html:24` — **live customer-facing copy** contains an **en dash (`U+2013`)**:
     `(with a 1–2 day framing lead time)` -> must be `(with a 1 to 2 day framing lead time)` (matching `prints/index.html:240` and `prints/studio.html:134`).
  2. `prints/studio.css:573` — **em dash (`U+2014`)** in comment: `/* Storefront studio cards strip on /prints/index.html — borderless... */`.
  3. `prints/studio.css:857` — **em dash (`U+2014`)** in comment: `/* Unified Gallery — "Maps we make" */`.
  4. `prints/server/commerce.cjs:352` — **em dash (`U+2014`)** in sandbox status message: `` `TEST ORDER — no physical print will be produced. ${message}` ``.
- *(Note: `prints/index.html`, `prints/home-root.html`, `prints/studio.html`, `prints/studio.js`, `prints/studio-editions.js`, `prints/availability.js`, `prints/island-collection.js`, and `prints/product-preview.js` all have **0** em/en dashes.)*

### D3 [DEFECT — Visual Evidence / Stale & Unsettled Screenshots]: Several `27-web-*.png` proofs do not match current code or settled quote state
- `27-web-studio-maui1942-desktop.png` and `27-web-studio-maui1942-detail1-desktop.png` (captured 22:47) show two pre-fix artifacts:
  1. An empty visible `Discount` row in the quote summary box (fixed later via `.studio-quote-line[hidden] { display: none; }` at `prints/studio.css:424`, as confirmed absent in the 22:50 `bigisland`/`haleakala` captures).
  2. Old 3rd thumbnail label `"Insets & swatches"` instead of current `"3D insets"` (`prints/studio-editions.js:33`, visible in the 22:52 mobile capture).
- `27-web-studio-framed-black-desktop.png` (captured 22:50) also shows the stale `"Insets & swatches"` label AND `Total before tax: Unavailable`.
- `27-web-studio-bigisland-desktop.png` and `27-web-studio-haleakala-desktop.png` were captured mid-fetch (`Total before tax: Calculating...`, button disabled `Checking live print quote...`).
- **Required fix:** Re-capture fresh desktop & 390w mobile screenshots after fixing B1/B2/D4, confirming settled UI state and current labels.

### D4 [MINOR VISUAL POLISH]: Background color seam in `Print & frame` mode (`prints/studio.css:55,67` vs `prints/product-preview.js:19`)
- **Evidence:** Visible on left and right margins of the main stage in `27-web-studio-framed-black-desktop.png`.
- `.studio-stage-frame` and `.studio-media-wrap` fill `#eee9de`, whereas `PrintProductPreview.render()` fills its `1100x1100` canvas with `#eeeae2`. Inside the `4 / 3` container (`object-fit: contain`), this creates two visible vertical color-seam bars.
- **Suggested fix:** Change `.studio-stage-frame` and `.studio-media-wrap` background to `#eeeae2` to match `PrintProductPreview`.

### B5 [PRE-DEPLOY BLOCKER — Release Pipeline Mismatch]: `prints/home-root.html` is not wired into staging or release verification
- **Evidence:** `scripts/stage-prints-release.cjs:45-46` and `scripts/check-prints-release.cjs:32-37`.
- `prints/home-root.html` is an untracked file not referenced by `scripts/stage-prints-release.cjs` (which still copies baseline `public/index.html` and rewrites `/prints/assets/home/*.jpg` via `scripts/lib/home-gallery.cjs`).
- Furthermore, `scripts/check-prints-release.cjs:34-36` requires `/` to contain `/prints/assets/home/...jpg?v=...` and throws `Homepage gallery was not verified` otherwise.
- **Action before deploy:** Update staging + release-check scripts (or confirm exact `--homepage-only` / `stage-prints-release.cjs` deploy flow) before running production deployment so `/` actually receives `prints/home-root.html` and passes `check-prints-release.cjs`.

---

## 2. Direct Verification Summary (Passed Items)

### A. Automated Test Suite — PASS (18/18, exit 0)
Ran:
```bash
node --test tests/print-studio-editions.test.cjs tests/print-product-preview.test.cjs tests/print-funding.test.cjs tests/print-quote-transitions.test.cjs tests/print-supplier-contract.test.cjs tests/studio-launch.test.cjs
```
Result: `tests 18, pass 18, fail 0` (exit code 0).

### B. Requirement 1 — 34 Website Gallery Images — PASS
- **Count & Existence:** Exact **34/34** JPEG files verified on disk under `prints/assets/studio/gallery/<edition-id>/` (4 shots each for `maui-1942-geology`, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`; 3 shots each for the other 6 editions). All 79 `/prints/assets/...` references across `prints/index.html`, `prints/home-root.html`, `prints/studio.html`, and `prints/studio-editions.js` resolve on disk (0 missing).
- **Dimensions & Anti-Scrape Protection (zero 300-DPI full-plate masters exposed):**
  - `01-room.jpg`: `1280x960`, 190.3–292.3 KB (band-limited via `makeAntiScrapeArt(..., maxLongEdge: 460, blurRadius: 0.40–0.42)`).
  - `02-detail-1.jpg`: `1200x900`, 339.0–704.3 KB (300-DPI macro terrain crop).
  - `03-detail-2.jpg`: `1200x873` (`maui-1942-geology`) / `1200x900` (other 3 surveys), 338.0–521.8 KB (300-DPI insets/swatches/legend crop).
  - `03-overview.jpg` / `04-overview.jpg`: `1200x1020`, 312.1–339.0 KB (band-limited via `makeAntiScrapeArt(..., maxLongEdge: 440, blurRadius: 0.45)` on flat-lay with glass/studio sheen).
  - Checked `prints/assets/studio/*.jpg` as well: web-sized `1067x1600` to `1800x1200` (189–670 KB), no 300-DPI (`10800x7200`) masters in `prints/assets/`.
- **Rev 7 Crop Parity:** Programmatically compared all 10 `detail1Crop` and `detail2Crop` rects in `scripts/build-studio-gallery.swift` against `prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift`: **10/10 exact match**.
- **Direct Pixel Inspection (`read_file`):** Inspected all 19 gallery images across `maui-1942-geology` (4), `hawaii-1945-geology` (4), `oahu-1938-geology` (4), `kauai-1912-topo` (4), `haleakala-geology` (3), plus all 5 remaining editions' `02-detail-1.jpg` crops (24 gallery images visually inspected total).
  - Zero baked social plaque text on any gallery image.
  - Zero clipped labels (note: `kauai-1912-topo/03-detail-2.jpg` has a tight ~2–3px bottom margin below `mentally determined)` / `and steepness of slope)`, intact and matching Rev 7).
  - Overviews and room views are optically smooth with zero blocky pixelation.
- **Haleakalā 100% Unframed:** Confirmed in `prints/studio-editions.js:280-324` (`formats: { print: ... }` only), `scripts/build-studio-gallery.swift:336` (`unframedOnly: true`), `haleakala-geology/01-room.jpg` (plaster gallery sheet), `haleakala-geology/03-overview.jpg` (flat-lay unframed sheet), and `27-web-studio-haleakala-desktop.png` (Finish shows only `Unframed art print`).

### C. Requirement 2 — Stearns & Macdonald Featured First — PASS
- `prints/studio-editions.js:19-171`: Stearns & Macdonald historic plates (`maui-1942-geology`, `hawaii-1945-geology`, `oahu-1938-geology`) plus `kauai-1912-topo` are ordered #1–#4.
- `prints/studio.js:8` and `prints/studio.html:43,64-65`: `/prints/studio` defaults to `maui-1942-geology`.
- `prints/index.html` and `prints/home-root.html`:
  - Hero carousel leads with `Maui 1942` (`01-room.jpg`), followed by `Big Island 1945`, `Oʻahu 1938`, and `Kauaʻi 1912`.
  - `#historic-surveys-block` is the very first block inside `#maps` (before `#maui-relief-block` and `#regional-maui-block`), preserving `#historic-surveys-block` for Meta Ads deep links.
  - All `/game` links intact in header, promo card, and footer (`prints/home-root.html` also retains `/legacy-game-links.js` and social links).
- **Shipping Cutoffs (2026 Calendar Verification):** Verified programmatically via Python `datetime.date(2026, 12, d)`: `Sun Dec 13`, `Mon Dec 14`, `Tue Dec 15`, `Wed Dec 16`, `Thu Dec 17`, `Fri Dec 18`, `Mon Dec 21` are all exact 2026 weekday matches across `prints/index.html`, `prints/home-root.html`, `prints/studio.html`, `prints/policies.html`, and `prints/availability.js`.
- **JS & Checkout Edge Cases (`prints/studio.js`, `prints/server/commerce.cjs`):**
  - `?edition=` deep links validate against `Studio.get()` and fall back cleanly to `maui-1942-geology`.
  - Switching editions resets `galleryIndex = 0`, `view = 'gallery'`, and normalizes size/format/paperType (no out-of-bounds index when switching from 4-shot survey to 3-shot edition, and no orphaned cotton-rag selection on Haleakalā).
  - Framed toggle (`Classic framed` / frame color clicks) switches `gallery` -> `product` (`studio.js:257, 279`) without breaking return to `Product gallery` or `Live room scale`.
  - Lightbox handles keyboard (`Escape`, `ArrowLeft`, `ArrowRight`), backdrop click, and `lightboxIndex === null` guard cleanly (`studio.js:163-189, 515-565`).
  - `prints/server/commerce.cjs:151-155` enables all 4 studio islands (`maui,hawaii,oahu,kauai`) via `PRINTS_LIVE_STUDIO_CITIES` independently of standalone `PRINTS_LIVE_CITIES='maui'`.
  - `"Design review"` nav item visible in local screenshots is strictly gated to `['localhost','127.0.0.1']` in `prints/island-collection.js:42-44` and will not appear in production.

---

## 3. Required Fixes Before Tier 2 / Deploy Sign-Off
1. **Fix mobile horizontal overflow (B1)** in `prints/studio.css` (`minmax(0, 1fr)` on `@media (max-width: 900px)`, `min-width: 0` on `.geo-hero-media`, `flex-wrap: wrap` on `.geo-hero-caption`).
2. **Remove remaining em/en dashes (B2)** in `prints/policies.html:24`, `prints/studio.css:573,857`, and `prints/server/commerce.cjs:352`.
3. **Fix stage seam (D4)** by matching `.studio-stage-frame` / `.studio-media-wrap` background to `#eeeae2`.
4. **Re-capture `27-web-*.png` screenshots (D3)** after fixes so desktop & 390w mobile proofs reflect current labels, settled quotes, and zero mobile horizontal overflow.
5. **Wire `prints/home-root.html` into staging & release checks (B5)** before production deploy.
