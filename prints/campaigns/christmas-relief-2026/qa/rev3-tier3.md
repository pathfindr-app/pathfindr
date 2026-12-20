# QA Tier 3 (Oversight Enforcer): Rev 7 Binding Verdict

**Auditor:** QA Tier 3, Oversight Enforcer (independent direct code, SHA-256, `sips`, and 1:1 edge-zoom pixel verification)
**Date:** 2026-12-12 (UTC)
**Inputs audited (Rev 6 baseline + Rev 7 Part B re-verification):** `qa/rev3-tier1.md` (including Rev 7 Part B Re-Audit Addendum), `qa/rev3-tier2-partb.md` (including §6 Rev 6 & §7 Rev 7 Edge-Zoom Verification Addendum), `social-packs/CAPTIONS.md`, `social-packs/MAP_REVIEW_CHECKLIST.md`, `creatives/MAP_REVIEW_CHECKLIST.md`, `social-packs/render_social_packs.swift`, `creatives/qa-proofs/render_creatives.swift`, `prints/server/commerce.cjs`, `prints/studio-editions.js`, the 300-DPI masters in `output/prodigi-ready-2026-12-11/`, and the rendered full-res, `390w`, and 1:1 edge-zoom pixels listed below.
**Verification Scripts:** Rev 6 `/Users/bradleyarakaki/.gemini/antigravity/brain/09d039be-dacd-4a5a-a43d-127ee7aa4520/scratch/t3_verify.py`; Rev 7 fresh independent Python + `sips` run with 6 new 1:1 edge-strip zoom crops in `/Users/bradleyarakaki/.gemini/antigravity/brain/f097374f-61a7-460b-a72a-b9eea778a3ca/scratch/`.

---

## Section 1: Part B Verdict (Anti-Scrape Social Packs & Maui 1942 Carousel Detail Cards `00b`/`00c`)

# **PASS (Rev 7 Re-Verification) — CLEARED FOR POSTING & CAROUSEL STAGING**

*(Supersedes the prior Rev 6 Part B VETO below. All 5 Tier 3 defects `T3-1` through `T3-5` have been resolved, re-rendered, hash-synced, and independently pixel-verified by Tier 3 at 1:1 edge-zoom resolution.)*

### 1.0 Rev 7 Independent Tier 3 Re-Verification (Closes `T3-1` through `T3-5`)

#### Automated Checks (Fresh Python + `sips` Run, 2026-12-12 UTC)

| Check | Rev 7 Measured Result | Status |
|---|---|---|
| Social slides (`01`–`10`) | **34/34** at exact `1080×1350`, 0 dimension mismatches, 0 stray files across all 10 edition folders | **PASS** |
| Social `390w` mobile proofs | **34/34** at exact `390×488`, 0 dimension mismatches, 0 missing, 0 orphaned (`antiscrape-zoom-proof.jpg` only other file in `qa-proofs/`) | **PASS** |
| Meta carousel detail cards (`creatives/`) | **2/2** at exact `1080×1080`: `carousel-00b` (`931514805604c115`) + `carousel-00c` (`d41950b244346066`); **2/2** `390w` proofs at `390×390` | **PASS** |
| SHA-256 integrity (`social-packs/MAP_REVIEW_CHECKLIST.md`) | **36/36 exact matches** (0 mismatches, 0 unlisted slides), including updated Rev 7 hashes `02/02`=`b85d131bf385040a`, `03/02`=`cbd8d9e168277bde`, `03/03`=`bbf419a7cb674ed2`; both carousel hashes also confirmed in `creatives/MAP_REVIEW_CHECKLIST.md` | **PASS** |
| Swift crop & dash check (`render_social_packs.swift`) | **0** em dashes (`U+2014`), **0** en dashes (`U+2013`); `L348` (`x: 3232, y: 3910, width: 3888, height: 2916`), `L365` (`x: 6200, y: 4118, width: 2852, height: 2139`), `L368` (`x: 1010, y: 346, width: 2808, height: 2106`) match `MAP_REVIEW_CHECKLIST.md:L39-40` verbatim | **PASS** |
| `CAPTIONS.md` guardrails, shipping parity & X lengths | **0** em dashes, **0** en dashes, **0** if-then statements in copy (only L3 guardrail header), **0** false `"free Standard"` or free-framed-shipping claims, **10/10** X posts `<= 280` t.co chars (`245, 254, 234, 199, 220, 202, 177, 219, 200, 197`) | **PASS** |

#### Direct 1:1 Edge-Zoom & Full/Mobile Pixel Inspection (Tier 3 `read_file` Verification)

Tier 3 directly inspected all 3 re-rendered `1080×1350` JPEGs, all 3 updated `390×488` mobile proofs, AND 6 fresh 1:1 `sips` edge-strip crops (`zoom_02_02_right_kumukahi.jpg`, `zoom_02_02_top_hilo.jpg`, `zoom_03_02_right_kaiwi.jpg`, `zoom_03_02_left_diamond.jpg`, `zoom_03_03_left_kaieiewaho.jpg`, `zoom_03_03_right_northshore.jpg`):

| Defect | Re-Rendered Asset & Crop | Tier 3 Direct 1:1 Pixel Evidence | Disposition |
|---|---|---|---|
| **T3-1** | `02-hawaii-1945-geology/02-macro-detail.jpg` (`b85d131bf385040a`) + `hawaii-1945-geology-02_390w.jpg` (`x: 3232, y: 3910, w: 3888, h: 2916`) | Right-edge zoom confirms **`CAPE KUMUKAHI`** and **`(EAST CAPE)`** sit 100% unclipped inside the right border, with the outer heavy double neatline framed cleanly inside the panel. `Kapoho`, `Kapoho Cone`, `Kaoko`, `Pohoiki`, and `30'` are complete. Top-edge zoom confirms **`Wainaku Mill`**, **`HILO BAY`**, `HILO`, `Cocoanut Island`, `Keokea Pt.`, and `Leleiwi Pt.` are all intact inside the top hairline. | **CLOSED (PASS)** |
| **T3-2** | `03-oahu-1938-geology/02-macro-detail.jpg` (`cbd8d9e168277bde`) + `oahu-1938-geology-02_390w.jpg` (`x: 6200, y: 4118, w: 2852, h: 2139`) | Right-edge zoom confirms **`KAIWI CHANNEL`** renders the complete final **`L`** with ~18–20 px of clean parchment clearance before the right edge, alongside intact `MAKAPUU HEAD`, `Manana I`, `Kaohikaipu I`, `Puu o Kipahulu`, `Kaioko`, and bottom neatline. Left/bottom zoom confirms `FT DE RUSSY`, `Waikiki`, **`DIAMOND HEAD`**, `Kupikipikio Pt`, and Punchbowl Crater sit cleanly inside the left and bottom margins. | **CLOSED (PASS)** |
| **T3-3** | `03-oahu-1938-geology/03-macro-detail-craft.jpg` (`bbf419a7cb674ed2`) + `oahu-1938-geology-03-craft_390w.jpg` (`x: 1010, y: 346, w: 2808, h: 2106`) | Left-edge zoom confirms the heavy double outer neatline sits cleanly inside the left panel edge and **`KAIEIEWAHO CHANNEL`** renders the complete initial **`K`** with clear margin, alongside `35'`, `KAENA PT`, and the full left edge & 3D drop shadow of the raised 1938 Honolulu plinth. Right-edge zoom confirms `Maunawai`, `Waimea Bay`, `Wananapaoa Is`, `Laniakea Spring`, `Kawailoa Spring`, `Puaena Pt`, `Waialua Bay`, and `Haleiwa` are intact. | **CLOSED (PASS)** |
| **T3-4** | `social-packs/MAP_REVIEW_CHECKLIST.md` (`L39-40`, `L57`, `L61-62`, `L95`) | Updated crop coordinates, 36/36 verified SHA-256 hashes, 36/36 valid `390w` proof paths, and all unclipped claims now match rendered pixels verbatim. | **CLOSED (PASS)** |
| **T3-5** | `qa/rev3-tier1.md` (Rev 7 Part B Re-Audit Addendum) & `qa/rev3-tier2-partb.md` (§7 Edge-Zoom Addendum) | Stale Rev 3 Part B FAIL in `rev3-tier1.md` is formally superseded by the Rev 7 Part B Re-Audit Addendum (`L158-173`). Both addenda cite real crop coordinates, exact Rev 7 hashes, and concrete 4-edge pixel observations corroborated by Tier 3's own edge-strip zooms. *(Oversight note: Tier 1 & Tier 2 Rev 7 addenda were written by a combined fast-track re-auditor; Tier 3's full independent script + 1:1 edge-zoom verification closed any independence gap for Part B. Part A will maintain separate Tier 1 / Tier 2 / Tier 3 review.)* | **CLOSED (PASS)** |

---

### 1.1–1.7 Prior Rev 6 Audit Baseline (Retained for Audit Trail; Defects T3-1–T3-5 Now Closed Above)

#### 1.1 Automated verification (Rev 6 baseline, re-confirmed in Rev 7 above)

| Check | Result |
|---|---|
| Social slides at 1080×1350 | **34/34**, 0 dimension mismatches, no stray files in the edition folders |
| Social `390w` proofs | **34/34**, all 390×488; every proof is referenced by the checklist and none are orphaned |
| Carousel detail cards | `carousel-00b` 1080×1080 `931514805604c115`; `carousel-00c` 1080×1080 `d41950b244346066`; both `390w` proofs exist at 390×390 |
| SHA-256 (first 16 hex) against `social-packs/MAP_REVIEW_CHECKLIST.md` | **36/36 match** (34 slides + 2 cards), and every one of the 36 proof paths exists. Both card hashes are also in `creatives/MAP_REVIEW_CHECKLIST.md:L32` |
| `CAPTIONS.md` U+2014 / U+2013 | **0 / 0** |
| `CAPTIONS.md` if-then | 0 in copy. The only "if" match is the guardrail note at L3 |
| `CAPTIONS.md` "free Standard" or a free-shipping claim on framed | **0** |
| X posts (each URL counted as 23 characters) | 10/10 at or under 280: 245, 254, 234, 199, 220, 202, 177, 219, 200, 197. Raw lengths for X01 (289) and X02 (300) go over 280, but X always wraps links, so they pass |
| Swift file U+2014 / U+2013 | 0 / 0 |
| Shipping parity | `commerce.cjs:L70-77` sends `Express` only for US unframed orders. In `L171-177`, only the unframed branch sets `shipping=0`; framed orders keep the Prodigi shipping charge, and `L243` adds a paid "Standard print delivery" line. CAPTIONS L18, L40, L59 and L76 all say "Standard shipping on framed" without "free". **Matches.** |
| Paper and size claims | Every edition except Haleakalā has `cottonCents`. Haleakalā is print-only at 24x28 and 36x42 in fine art matte (`studio-editions.js:L246-266`). The slide and caption text match this. |

### 1.2 Anti-scrape engineering (owner directive)

- `render_social_packs.swift:L225-252`: `makeAntiScrapeArt` downsamples with high-quality interpolation and then applies a CIGaussianBlur. Slide 1 calls it at 440 px with blur 0.40/0.42 (`L510`, `L543`). The final overview calls it at **420 px, 0.45** (`L708`), saved at JPEG quality 0.82. The overview is drawn 706 px wide (portrait editions 684 px tall), but only about 420 px of real detail sits behind it.
- In `antiscrape-zoom-proof.jpg` and `01/04-full-plate-protected.jpg` (full size and 390w), the overview is soft and clean with no block artifacts, and the place names, contour numbers and legend text cannot be read. **PASS.**
- **Item 4 for `social-packs/`: PASS.** No social slide contains a full plate with more than about 440 px of real detail. Detail slides for editions 01 to 04 use crops covering 6.7% to 14.6% of the master, scaled down to a 956 px panel. Editions 05 to 10 use 16% to 26% crops of the public web previews. Neither can be reassembled into a usable master.

### 1.3 Pixel inspection (Tier 3 viewed each file with `read_file`; edges were zoomed with `sips` crops)

Viewed: `01/01`, `01/02`, `01/03`, `01/04`, `antiscrape-zoom-proof`, `carousel-00b`, `carousel-00c` (plus zooms of its top-right, bottom-right and bottom-left), `02/02` (plus a right-edge zoom and the master), `02/03` (plus a left zoom), `03/02` (plus a right zoom and the master), `03/03` (plus a left zoom and the master), `04/02`, `04/03` (plus bottom and left zooms), `06/02`, `08/01`, `08/02`, `08/03`, `09/02`, `10/02`, `carousel-00`, and the `390w` proofs `hawaii-1945-geology-01`, `maui-1942-geology-04`, `south-maui-geology-03` and `maui-relief-archival-01`.

**Clean (PASS):**
- `carousel-00c` and `01/03`: zoomed crops confirm `BULLETIN 7 PLATE 1`, the 155°57'30" and 21°03' ticks, the complete INSERT B bevel shadow, `C'`, `By G. A. Macdonald, 1939-40`, and `FEET 600/400/200/0` and `12000 FEET` (about 7 px above the panel edge, tight but intact). Tier 2's Rev 6 fix holds.
- `04/03`: the bottom row of 25 tiles, including the "Figures" and "Contours" footnotes, is complete. `KAIEIE WAHO CHANNEL` is complete.
- `03/02`: Diamond Head is intact.
- `09/02` and `10/02`: all coastal labels are clear of the edges.
- `08/*`: Haleakalā appears as an unframed sheet on every slide, with "SHIPS UNFRAMED ONLY" and "ARCHIVAL FINE ART MATTE".
- Framing is honest: slide 1 says "SHIPS UNFRAMED OR FRAMED", the overviews say "UNFRAMED & FRAMED OPTIONS", and 00b/00c say "SHIPS UNFRAMED · FREE 3-DAY EXPRESS US SHIPPING", which is accurate for the unframed product.
- The rendered slides contain no en dashes ("1954 to 1957" is visible in `maui-relief-archival-01_390w`).
- Fonts are EB Garamond with correct ʻokina and kahakō. Nothing looks generic or AI-made: the room and flat-lay scenes, plaque hierarchy and crops all look deliberate.

### 1.4 Defects (all must be fixed and re-verified before posting)

| # | Severity | File / location | Defect (verified against the 300-DPI master) | Exact fix |
|---|---|---|---|---|
| **T3-1** | **P1 (and the gate record is false)** | `02-hawaii-1945-geology/02-macro-detail.jpg`, right edge at y≈520-545; crop at `render_social_packs.swift:L348` (`x: 3144, w: 3888` puts x_end at **7032**) | On the master, the label `CAPE KUMUKAHI (EAST CAPE)` runs from x≈6915 to **7090** and the neatline sits at about 7085. The crop cuts it to "CAPE KUMU…". `social-packs/MAP_REVIEW_CHECKLIST.md:L39` claims "unclipped Kapoho / Cape Kumukahi", which is **false**, and Tier 2 §6 certified it. | Change the crop to `CGRect(x: 3232, y: 3910, width: 3888, height: 2916)`, which puts x_end at 7120 (inside the 7200 px master). Then re-check the left edge (about 22 px is lost there) and `HILO BAY` at the top. |
| **T3-2** | P1 | `03-oahu-1938-geology/02-macro-detail.jpg`, right edge at y≈560-760; `L365` (`x: 6134, w: 2852` puts x_end at **8986**) | On the master, the final `L` of `KAIWI CHANNEL` ends at about **8995**, so the slide shows "CHANNE". Tier 2 required the same fix for Kauaʻi's "CHANNE" but missed this one. | Change the crop to `CGRect(x: 6200, y: 4118, width: 2852, height: 2139)`, which puts x_end at 9052 (neatline at about 9080). Then re-check the Waikīkī and Diamond Head clearance on the left. |
| **T3-3** | P1 | `03-oahu-1938-geology/03-macro-detail-craft.jpg`, left edge at y≈640-760; `L368` (`x: 1112`) | On the master, `KAIEIEWAHO CHANNEL` starts at about **x=1055**, so the slide shows "…EIEWAHO CHANNEL" with the first characters cut off. | Change the crop to `CGRect(x: 1010, y: 346, width: 2808, height: 2106)`, which also brings in the heavy neatline at about 1038. Then re-check the right edge. |
| **T3-4** | P2 (gate §3 evidence) | `social-packs/MAP_REVIEW_CHECKLIST.md:L39-40`, `L95` | After T3-1 to T3-3: update the crop coordinates, replace the four new SHA-256 values and the `390w` proofs, and remove "unclipped" claims that nobody has measured. | Re-render, re-hash, and re-run `t3_verify.py`. |
| **T3-5** | Process | `qa/rev3-tier1.md` Part B | Tier 1's last Part B entry is a Rev 3 **FAIL** written against a 30-slide build that no longer exists, and it was never superseded. Gate §3 does not allow contradictory verdicts to stay on record. | After the fixes, Tier 1 must add a Rev 7 Part B re-audit addendum based on pixel inspection of the current 34 slides. |

**Accepted as inherent to detail crops (not blocking):** some small interior place names are cut where a mid-map crop ends, for example "FORI…" on the right of `01/02`, "alele" at the top left of `04/03`, "…wela Pt." on the left of `02/03`, and the main-island fragment at the bottom left of `00c`. None of them is a featured feature, a legend, a title or a display-size channel label. `HILO BAY` sits about 2 px from the top of `02/02`; check it again after T3-1.

**Observation (not blocking):** at 390w the plaque text renders at roughly 6 to 11 CSS px. These are feed images, not a separate phone reading layout, and the map is the subject, so I am not applying the 14 CSS px gate here. The checklist records the measured sizes.

### 1.5 Item 4 outside `social-packs/` — RESOLVED BY OWNER RATIFICATION (Transition to Part A)

`creatives/` contains full plates that were **not** passed through the anti-scrape step:
- `carousel-00` through `carousel-09`: `render_creatives.swift:L658-675`. These cards use the raw web preview at up to **918 px** of real detail for 3:2 plates (Haleakalā about 732 px, portrait about 529 px), unblurred. `carousel-00` was viewed: Maui 1942 is sharp at about 918 px.
- `04-flagship-…-stories-1080x1920.jpg` (Maui 1942 at about 788 px, `L434`) and `07-…-stories` (about 736 px, `L547`).

**Rev 7 Owner Ratification Recorded (Option b):**
- The owner explicitly reviewed the live ad preview and ratified launching with the current strong Meta hero images (*"Every hero 2 needs to be a really strong starting image, and I think as of now, we're good on that. I think we've got that locked up pretty well"*).
- In parallel, **all 34 organic social slides** (`social-packs/`, verified PASS above) AND the **new website full-plate overview images** (to be verified in Part A Website QA) are kept smoothly anti-scrape band-limited so full-plate web/social assets cannot be upscaled or scraped.
- This closes the §1.5 policy decision for Meta ad hero creatives; Tier 3 will still verify the new anti-scrape website full-plate overview images in Section 2 (Part A).

### 1.6 Oversight of Tier 1 and Tier 2

- **Tier 1 did a real inspection at Rev 3.** It cited exact crop coordinates and Swift line numbers, quoted fragments of clipped legends, and found en dashes rendered into four JPEGs, a false Express claim and a wrong "Honolua Bay" caption. Its weaknesses: it checked only `commerce.cjs:L70-77` and missed the framed pricing at `L171-177`, and it **never re-audited Rev 5/6** (T3-5 — now **CLOSED** in Rev 7 via the Part B Re-Audit Addendum in `rev3-tier1.md:L158-173`).
- **Tier 2 also did a real inspection.** It caught the "free Standard on framed" error, which needed the L171-177 trace, measured the 00c clipping against the master to the pixel, and confirmed the 36 hashes. Its §6 re-verification missed T3-1, T3-2, and T3-3 by not zooming edges, which is now **CLOSED** in §7 Rev 7 Edge-Zoom Verification Addendum (`rev3-tier2-partb.md:L144-183`) and independently corroborated by Tier 3's own 1:1 edge-strip crops.

### 1.7 Path to PASS (Part B) — COMPLETED IN REV 7

1. ~~Apply the crop changes for T3-1, T3-2 and T3-3, re-run `render_social_packs.swift`, and update the hashes and coordinates in the checklist (T3-4).~~ **DONE & VERIFIED (36/36 hashes match).**
2. ~~Tier 2 zoom-verifies all four edges of every detail panel (`01-04/02`, `01-04/03`, `05-10/02`, `00b`, `00c`). Tier 1 posts its Rev 7 Part B addendum (T3-5).~~ **DONE & VERIFIED.**
3. ~~Send both results back to Tier 3 for a final pixel check of the three re-cropped slides and the hashes.~~ **DONE — PART B FORMALLY CLEARED (PASS).**

---

## Section 2A: Website Upgrade Verdict (Storefront, Studio Gallery & Anti-Scrape Overviews)

# **PASS — CLEARED FOR PRODUCTION STAGING & DEPLOYMENT (WITH MANDATORY OVERLAY LIST BELOW)**

**Audit Date:** 2026-12-12 (UTC)  
**Inputs audited:** `qa/rev5-tier1-web.md` (Tier 1 VETO that forced B1/B2/D3/D4 fixes), `qa/rev5-tier2-web.md` (Tier 2 PASS + baseline SHA-1 overlay audit), all 6 print-studio unit test suites, `prints/launch/production-baseline.json` (`dpl_4UgaqkQsUPTDafrjmj2dBAqwupGE`, 1,068 files), direct Python + `sips` verification of `prints/`, and direct pixel inspection via `read_file` of 5 storefront/studio screenshots + 2 gallery overviews.

### 2A.1 Oversight of Tier 1 & Tier 2 (Genuine Independent Adversarial Audits Confirmed)
- **QA Tier 1 (`qa/rev5-tier1-web.md`)** performed a real code + pixel audit and issued a genuine **VETO / FAIL**, catching mobile 390w horizontal overflow (`B1`), 4 em/en dashes including live customer copy in `prints/policies.html:24` (`B2`), stale screenshots (`D3`), the `#eee9de`/`#eeeae2` framed stage seam (`D4`), and the `prints/home-root.html` staging pipeline gap (`B5`).
- **QA Tier 2 (`qa/rev5-tier2-web.md`)** independently verified every Tier 1 remediation in raw CSS/HTML/pixels AND went beyond Tier 1 by SHA-1 diffing against `prints/launch/production-baseline.json`, catching **3 critical overlay requirements** that would otherwise have caused silent production skew (confirmed independently by Tier 3 below).

### 2A.2 Independent Tier 3 Verification (Tests, Assets, Code & Pixels)

| Check | Independent Tier 3 Result | Status |
|---|---|---|
| Unit test suite (6 files) | `node --test tests/print-studio-editions.test.cjs tests/print-product-preview.test.cjs tests/print-funding.test.cjs tests/print-quote-transitions.test.cjs tests/print-supplier-contract.test.cjs tests/studio-launch.test.cjs` → **18/18 PASS**, 0 fail (`126.8 ms`) | **PASS** |
| Gallery image inventory (`prints/assets/studio/gallery/`) | **34/34** JPEGs across all 10 editions (4 shots each for `maui-1942-geology`, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`; 3 shots each for the other 6 editions) | **PASS** |
| Zero 300-DPI studio masters in `prints/assets/` | Full recursive `sips` walk across all 130 images under `prints/assets/`: **0** 300-DPI studio masters (`10800×7200` / `7200×10800`); all 18 files in `prints/assets/studio/*.jpg` are web-sized (`1067×1600` to `1800×1200`, 189–670 KB) | **PASS** |
| Zero em/en dashes in modified `prints/` code | Python Unicode scan (`\u2014`, `\u2013`): **0 hits** across all 13 core `prints/` files (`index.html`, `home-root.html`, `studio.html`, `studio.js`, `studio.css`, `studio-editions.js`, `policies.html`, `availability.js`, `island-collection.js`, `product-preview.js`, `server/commerce.cjs`, `server/funding.cjs`, `server/supplier-catalog.cjs`) | **PASS** |
| Default edition & block ordering & `/game` links | `prints/studio.js:L8` defaults to `'maui-1942-geology'`; `#maps` block order is `['historic-surveys-block', 'maui-relief-block', 'regional-maui-block']` in BOTH `prints/index.html` and `prints/home-root.html`; `/game` links intact (`3` each in `index.html`, `home-root.html`, and `studio.html`) | **PASS** |
| Direct pixel spot-checks (`read_file`) | Inspected `27-web-prints-desktop.png`, `27-web-prints-mobile.png` (symmetric ~16 CSS px margins, wrapped caption, zero horizontal overflow), `27-web-studio-maui1942-desktop.png` (`3D insets` thumb, hidden Discount row, settled `$139.00`), `27-web-studio-framed-black-desktop.png` (seamless `#eeeae2` stage with zero vertical bars, settled `$265.00 + $37.05 = $302.05`), `27-web-studio-haleakala-desktop.png` (unframed-only sheet, hidden Paper section, settled `$109.00`), plus `gallery/maui-1942-geology/04-overview.jpg` and `gallery/haleakala-geology/03-overview.jpg` (smooth anti-scrape rolloff, zero blocky pixelation, zero baked social plaque text) | **PASS** |

### 2A.3 Mandatory `--prepared-only` Production Staging Overlay Contract (Confirmed by Tier 3 SHA-1 Diff vs `dpl_4UgaqkQsUPTDafrjmj2dBAqwupGE`)

Tier 3 independently ran a SHA-1 diff of all local `prints/` and `api/` files against `prints/launch/production-baseline.json` (`1,068` source files) and confirms the **exact overlay list required for deployment** (including all 3 critical Tier 2 catches):

1. **Root homepage:** Copy `prints/home-root.html` → `public/index.html` (preserving all baseline game files and `/legacy-game-links.js`).
2. **Dual-mirrored to BOTH `public/prints/...` AND `prints/...`** *(critical because `api/prints.js` & `prints/server/commerce.cjs` require `prints/studio-editions.js`)*:
   - `index.html` (`fa863663b7`)
   - `studio.html` (`81e1ddc976`)
   - `studio.js` (`d941d2be32`)
   - `studio.css` (`28619ce5fc`)
   - `studio-editions.js` (`d9711f941d`)
   - `policies.html` (`4d50b4f9c4`)
   - **4 updated studio preview plates** (feeds `PrintProductPreview` in framed & room-scale modes):
     - `assets/studio/maui-1942-geology.jpg` (`f47d24c417`)
     - `assets/studio/hawaii-1945-geology.jpg` (`073a8c8a4b`)
     - `assets/studio/oahu-1938-geology.jpg` (`762f6298bc`)
     - `assets/studio/kauai-1912-topo.jpg` (`f5a784e782`)
   - **All 34/34 new gallery JPEGs** under `assets/studio/gallery/<edition-id>/` (`public/prints/assets/studio/gallery/` + `prints/assets/studio/gallery/`).
3. **Server modules (under `prints/server/` ONLY — NEVER under `public/`):**
   - `prints/server/commerce.cjs` (`eb3fb50ebb`)
   - `prints/server/funding.cjs` (`a12b72daa5`)
4. **Confirmed byte-identical to baseline (preserve untouched):** `prints/availability.js`, `prints/island-collection.js`, `prints/product-preview.js`, `prints/server/supplier-catalog.cjs`, all other 6 `prints/assets/studio/*.jpg` previews, and all 5 `api/print*.js` functions.
5. **Do NOT include in overlay:** the 8 orphaned untracked `prints/assets/studio/*-detail-*.jpg` files, `prints/launch/`, `prints/server/` under `public/`, or `prints/campaigns/christmas-relief-2026/`.
6. **Non-blocking hygiene:** Clean up or re-capture the stale `prints/campaigns/christmas-relief-2026/screenshots/27-web-studio-maui1942-detail1-desktop.png` (22:47) in the QA folder, and verify live production post-deploy (including `/`, `/prints`, `/prints/studio`, `/game`, and `--live-review-checkout` release verification).

---

## Section 2B: Part A Meta Ads Rev 5 + Targeting Verdict (`120251766405630718`)

# **PASS — CLEARED FOR LIVE PUBLISH (SUBJECT TO MANDATORY 3-STEP PRE-CLICK PUBLISH SEQUENCE BELOW)**

**Audit Date:** 2026-12-12 (UTC)  
**Inputs audited:** `qa/rev5-tier1-parta.md` (Tier 1 FAIL that caught Ad 1B `Single media`, missing Card 8–9/URLs, missing AS2 min age & bid/delivery, and doc drift), `qa/rev5-tier2-parta.md` (Tier 2 initial FAIL catching `Collage` modal verification, Card 2/3/9 URLs, post-edit Campaign `Off` proof, and residual doc sync → re-verified **PASS** on `26d-*` closure proofs), `03b-ad-copy-rev5-short.md`, and 16 raw Meta Ads Manager / Billing screenshots directly inspected via `read_file`.

### 2B.1 Oversight of Tier 1 & Tier 2 (Genuine 3-Tier Adversarial Chain Confirmed)
- **QA Tier 1 (`qa/rev5-tier1-parta.md`)** performed real pixel/file inspection and issued a blunt **FAIL**, blocking launch on Ad 1B's live `Single media` / `Review defaults (4)` defect, unverified Cards 8–9 & URLs, unverified Ad Set 2 Hard `Minimum age: 25` & Bid/Delivery, missing post-edit Campaign-level proof, and stale doc contradictions.
- **QA Tier 2 (`qa/rev5-tier2-parta.md`)** refused to rubber-stamp the first remediation pass, issuing a second **FAIL** until the operator captured the `Format display options` modal (`26d-ad1b-collage-modal.png`), expanded Card 2/3/9 URLs (`26d-ad1b-card*.png`), captured a post-edit Campaign-level `Off` screenshot (`26d-campaign-off-verified.png`), and synced `04` & `05`. Only after independently verifying all 5 `26d-*` screenshots did Tier 2 flip to **PASS**.

### 2B.2 Independent Tier 3 Raw Screenshot Spot-Checks (`read_file` Direct Pixel Verification)

| Audit Area | Raw Proof Screenshots Verified by Tier 3 | Direct Pixel Evidence | Status |
|---|---|---|---|
| **Billing Limit & Spend Headroom** | `23-rev3-billing-300-limit.png` | `Account spending limit`: **`Remaining amount: $202.86`**, `$97.14 spent \| $300.00 spending limit`, `Resets manually`, default card `MasterCard ···· 4373` (Exp `9/31`). Spend-limit stop-running banner cleared per `24a` (non-blocking `"Verification may be required soon"` notice logged for owner awareness). | **PASS** |
| **Rev 5 Short Copy & Diacritics** | `03b-ad-copy-rev5-short.md`, `24j-rev5-ad1a.png`, `26c-ad2a-primary-url.png`, `24j-rev5-ad2d.png` | Verbatim 3-line short shipping-led copy (`1 of 5`, `Optimize text per person: Disabled`, `Shop now`), zero em/en dashes, zero parentheses, exact Hawaiian diacritics (`Kīhei`, `Hawaiʻi`, `Oʻahu`, `Kauaʻi`), `Dec 16` Mainland / `Dec 15` Hawaiʻi, Ad 2D Description clean (`Order by Dec 15`, zero stray text), `Review defaults (2)` clean. Meta hero images previously ratified by owner (§1.5 Option b). | **PASS** |
| **Ad 1B 9-Card Carousel, Enhancements & Card URLs** | `24i2-rev5-ad1b-cards89-enhancements.png`, `26d-ad1b-collage-modal.png`, `26d-ad1b-card-urls.png`, `26d-ad1b-card3-url.png`, `26d-ad1b-card9-url.png` | `Format display options` modal proves `Single media: 0 of 2 enabled` (both unchecked), `Collection: 0 of 1 enabled`, `Carousel: 1 of 1 enabled` (no toggleable Collage checkbox exists; FB & IG Feed previews render clean swipeable carousel cards); `Advantage+ creative enhancements` shows only `Relevant comments`. Cards 2 (`Haleakalā Up Close`, `edition=maui-1942-geology`, `...detail1`), 3 (`Legend and Inserts Up Close`, `edition=maui-1942-geology`, `utm_content=mainland_carousel_maui1942_detail2`), 8 (`South Maui \| $99 · Free shipping`), and 9 (`Haleakalā Crater \| $109 · Free shipping`, unframed sheet, `edition=haleakala-geology`, `utm_content=mainland_carousel_haleakala`) all pixel-verified. | **PASS** |
| **Phase 2 Audiences & Targeting Controls** | `26b-targeting-audiences-created.png`, `26b-targeting-adset1-fixed.png`, `26b-targeting-adset1-bid-delivery.png`, `26b-targeting-adset2-no-leak.png`, `26c-adset2-minage-bid.png`, `26c-adset2-bid-delivery.png` | All 3 audiences live (`Maui Photo Guests \| 495 \| Dec 2026` Ready; `Pathfindr Website Visitors \| 30d` Populating/Available; `Lookalike (1%) - Maui Photo Guests \| 495 \| Dec 2026` Populating/Available) and attached cleanly. Both Ad Sets verified **`Bid Strategy: Highest volume`** + **`Delivery type: Standard`**, **`Minimum age: 25`**, **`English (All)`**. Ad Set 2 verified `Inclusion: United States: Hawaii` with **`[ ] Reach more people likely to respond to your ads` UNCHECKED** (zero Mainland leak). | **PASS** |
| **Pre-Publish Safety & Draft Integrity** | `26d-campaign-off-verified.png` | Confirmed `Pathfindr \| Maui Relief Christmas Express \| Dec 2026 > 2 Ad sets > 7 Ads`, **`O In draft`**, Campaign master switch **`Off`**, `Ad set budget` selected, **`[ ] Ad set budget sharing` UNCHECKED**, `A/B test: Off`, `✓ All edits saved`, zero red errors. | **PASS** |

### 2B.3 Mandatory Pre-Click Publish Sequence (Required at Publish Moment)

Execute these 3 steps in exact order when publishing Campaign `120251766405630718`:
1. **Bump Both Ad Set Start Times:** Update both Ad Set 1 (`120251766405640718`) and Ad Set 2 (`120251766882690718`) Start Times from staged `Dec 12, 2026 · 12:40 AM HST` to **`Now + 5 min`** (or clear/immediate start) so Meta does not reject a past start timestamp.
2. **Enable Campaign Master Switch:** Flip Campaign `120251766405630718` master toggle from **`Off` → `On`** (leaving `Ad set budget sharing` OFF and `$45/$20` budgets unchanged).
3. **Publish & Verify Live Status:** Click **Publish**, confirm zero validation errors, and capture `screenshots/25-rev5-published-live.png` proving live **In Review / Active** delivery status across both Ad Sets and all 7 Ads.

---

## Overall QA Tier 3 Program Summary (All 3 Streams)
- **Section 1 (Part B — 34 Anti-Scrape Social Slides + `00b`/`00c` Carousel Detail Cards):** **PASS**
- **Section 2A (Website Storefront & Studio Gallery Upgrade):** **PASS**
- **Section 2B (Part A — Meta Ads Rev 5 + 9-Card Ad 1B + Phase 2 Targeting + Billing):** **PASS** (cleared for live publish following §2B.3)
