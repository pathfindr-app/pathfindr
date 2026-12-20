# Pathfindr Christmas 2026 Hawaiian Relief Map Flash Campaign: Asset Curation, Visual QA & Ad Copy Package (Owner-Approved Rev 5 Short Copy)

**Date:** December 11, 2026 (HST)  
**Author:** Creative Director & Relief Map Asset Curator  
**Synced With:** `01-research-shipping-prodigi.md`, `02-campaign-analysis-budget.md`, `03b-ad-copy-rev5-short.md`, live production `prints/studio-editions.js`, Supabase Storage `print-artwork/studio-editions/`, and 3-Tier Adversarial QA  
**Staged Creatives Folder:** [`prints/campaigns/christmas-relief-2026/creatives/`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/)  
**Permanent QA Proofs & Source:** [`creatives/qa-proofs/`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/qa-proofs/) (`render_creatives.swift`, 19× `390w` mobile proofs, `reference-comparison.jpg`)  
**Completed Checklist:** [`creatives/MAP_REVIEW_CHECKLIST.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/MAP_REVIEW_CHECKLIST.md)  
**Mandates Honored:** `AGENTS.md`, `prints/ARTWORK_PRESENTATION_GATE.md`, `prints/CARTOGRAPHIC_LABELING.md`, `prints/CARTOGRAPHIC_STYLE.md`, `prints/MAP_REVIEW_CHECKLIST.md`.

---

## 1. Verified Inventory of All 10 Live Hawaiian Relief Studio Editions (`PASS`)

All **10** Studio Editions in [`prints/studio-editions.js`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio-editions.js) (4 brand-new historic 1912-1945 3D Hawaiian Island survey reliefs + 6 Maui relief & geology editions) were verified directly on live production (`https://www.pathfindr.world/api/prints?action=quote`), Supabase private storage (`print-artwork/studio-editions/`), and pixel-level visual inspection via `read_file`:

| # | Studio Edition ID | Title | Source File (Canonical Unmodified) | Supabase 300-DPI Master Verified | Unframed Retail (Free 3-Day Express) | Framed SKU Available? | Live Quote API (`CA` & `HI`) | QA Status |
|---|---|---|---|---|---|---|---|---|
| 1 | `maui-1942-geology` | **Maui 1942 Geologic Survey · 3D Relief** | [`maui-1942-geology.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/maui-1942-geology.jpg) | `maui-1942-geology-v2-36x24.jpg` | 36×24 in: **$139** Matte / **$169** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$139`, `$0` Express, `MAHALO20` blocked (400) | **PASS (NEW FLAGSHIP HERO)** |
| 2 | `hawaii-1945-geology` | **Big Island 1945 Geologic Survey · 3D Relief** | [`hawaii-1945-geology.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/hawaii-1945-geology.jpg) | `hawaii-1945-geology-24x36.jpg` | 24×36 in: **$139** Matte / **$169** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$139`, `$0` Express, `MAHALO20` blocked (400) | **PASS (ALL-ISLANDS SERIES)** |
| 3 | `oahu-1938-geology` | **Oʻahu 1938 Geologic Survey · 3D Relief** | [`oahu-1938-geology.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/oahu-1938-geology.jpg) | `oahu-1938-geology-36x24.jpg` | 36×24 in: **$139** Matte / **$169** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$139`, `$0` Express, `MAHALO20` blocked (400) | **PASS (ALL-ISLANDS SERIES)** |
| 4 | `kauai-1912-topo` | **Kauaʻi 1912 Topographic Survey · 3D Relief** | [`kauai-1912-topo.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/kauai-1912-topo.jpg) | `kauai-1912-topo-36x24.jpg` | 36×24 in: **$139** Matte / **$169** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$139`, `$0` Express, `MAHALO20` blocked (400) | **PASS (ALL-ISLANDS SERIES)** |
| 5 | `maui-relief-archival` | Maui Island Relief · Archival | [`maui-relief-archival.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/maui-relief-archival.jpg) | `maui-relief-archival-36x24.jpg` | 36×24 in: **$139** Matte / **$169** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$139`, `$0` Express, `MAHALO20` blocked (400) | **PASS** |
| 6 | `maui-relief-orange-sunshine` | Maui Island Relief · Orange Sunshine | [`maui-relief-orange-sunshine.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/maui-relief-orange-sunshine.jpg) | `maui-relief-orange-sunshine-36x24.jpg` | 36×24 in: **$139** Matte / **$169** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$139`, `$0` Express, `MAHALO20` blocked (400) | **PASS** |
| 7 | `maui-relief-rosewood` | Maui Island Relief · Rosewood | [`maui-relief-rosewood.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/maui-relief-rosewood.jpg) | `maui-relief-rosewood-36x24.jpg` | 36×24 in: **$139** Matte / **$169** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$139`, `$0` Express, `MAHALO20` blocked (400) | **PASS** |
| 8 | `haleakala-geology` | Haleakalā Crater Geology (1978 USGS) | [`haleakala-geology.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/haleakala-geology.jpg) | `haleakala-geology-24x28.jpg` & `36x42.jpg` | 24×28 in: **$109** / 36×42 in: **$149** Matte | **NO (Unframed paper only)** | HTTP 200 `$109/$149`, `$0` Express | **PASS (Depicted 100% Unframed)** |
| 9 | `south-maui-geology` | South Maui · Kīhei, Wailea & Mākena | [`south-maui-geology.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/south-maui-geology.jpg) | `south-maui-geology-20x28.jpg` | 20×28 in: **$99** Matte / **$129** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$99`, `$0` Express | **PASS** |
| 10 | `west-maui-geology` | West Maui · Kapalua, Kāʻanapali & Lāhainā | [`west-maui-geology.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/studio/west-maui-geology.jpg) | `west-maui-geology-20x28.jpg` | 20×28 in: **$99** Matte / **$129** Cotton Rag | Yes (not promoted for Christmas) | HTTP 200 `$99`, `$0` Express | **PASS** |

*(Note: Unframed price range across all 10 live Studio Editions is **$99 to $169** — Fine Art Matte $99 to $149, 308 gsm Hahnemühle Cotton Rag $129 to $169, sizes **20×28 to 36×42 in**. Per Prodigi's Dec 11, 2026 support notice, US framed cutoffs pulled forward to Mon Dec 14 across all tiers, so this Christmas flash campaign promotes ONLY **Unframed Fine Art & Cotton Rag Studio Prints with Free 3-Day Express Shipping via UPS 3 Day Select**. Molokaʻi, Lānaʻi, Niʻihau, and Kahoʻolawe 3D reliefs are not yet released and remain excluded.)*

---

## 2. Staged Meta-Ready Creative Assets (Rev 3 + Rev 5 300-DPI Details — All 19 Creatives) & `ARTWORK_PRESENTATION_GATE` Evidence

- **Renderer & Official Fonts:** [`creatives/qa-proofs/render_creatives.swift`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/qa-proofs/render_creatives.swift) using bundled `EBGaramond.ttf` & `EBGaramond-Italic.ttf` and exact Prodigi 20mm solid oak 9-slice frame coordinates.
- **Reference Comparison Proof:** [`creatives/qa-proofs/reference-comparison.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/qa-proofs/reference-comparison.jpg) comparing reference `maui-atlas-room-18x24.jpg` side by side with Staged `03` (Maui 1942 Room Hero), Staged `01` (Maui 7-Edition Flagship Wall), and Staged `05` (All Hawaiian Islands 4-Plate 3D Relief Wall).
- **Honest SKU & Display Compliance:** Every framed display render prints unmistakable `SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)` / `SHIPS UNFRAMED · FRAME SHOWN FOR DISPLAY` disclosures; `haleakala-geology` is rendered **100% unframed archival paper sheet** across EVERY single creative (`01`, `02`, `03`, `04`, and `carousel-04`).

### Complete Rev 3 + Rev 5 Staged Creatives Manifest (19 Assets + 19 Mobile Proofs)

| # | Staged Filename (`creatives/`) | Dims / Ratio | Featured Editions & Layout | Mobile Proof (`qa-proofs/`) | SHA-256 (first 16) | Gate Decision |
|---|---|---|---|---|---|---|
| 1 | `01-flagship-maui-relief-collection-1080x1350.jpg` | 1080×1350 (4:5) | **Maui 1942 Hero Front & Center** + all 6 companion Maui editions (Haleakalā unframed) | `01-flagship-4x5_390w.jpg` | `859d34a02fe075de` | **PASS** |
| 2 | `02-flagship-maui-relief-collection-1080x1080.jpg` | 1080×1080 (1:1) | **Maui 1942 Hero Top-Left** + unframed Haleakalā + 5 Maui editions | `02-flagship-1x1_390w.jpg` | `ca7a4e4f0ef1c671` | **PASS** |
| 3 | `03-flagship-maui-relief-room-1080x1350.jpg` | 1080×1350 (4:5) | **Maui 1942 36×24 Hero Above Sofa** + 6-edition Maui shelf (Haleakalā unframed) | `03-flagship-room-4x5_390w.jpg` | `52b43f9309ff07e5` | **PASS** |
| 4 | `04-flagship-maui-relief-stories-1080x1920.jpg` | 1080×1920 (9:16) | Stories safe-zone **Maui 1942 Hero** + all 6 Maui editions (Haleakalā unframed) | `04-stories-9x16_390w.jpg` | `23f64e8c7eb37c4c` | **PASS** |
| 5 | `05-hawaiian-islands-relief-collection-1080x1350.jpg` | 1080×1350 (4:5) | **ALL-ISLANDS 4:5:** Maui 1942 Hero + Oʻahu 1938 + Kauaʻi 1912 + Big Island 1945 (2:3 portrait) | `05-all-islands-4x5_390w.jpg` | `80f1f0f2b70f621c` | **PASS** |
| 6 | `06-hawaiian-islands-relief-collection-1080x1080.jpg` | 1080×1080 (1:1) | **ALL-ISLANDS 1:1:** Maui 1942 Hero + Big Island 1945 + Oʻahu 1938 + Kauaʻi 1912 | `06-all-islands-1x1_390w.jpg` | `f01b3223d1efd2c8` | **PASS** |
| 7 | `07-hawaiian-islands-relief-stories-1080x1920.jpg` | 1080×1920 (9:16) | **ALL-ISLANDS 9:16:** Stories safe-zone Maui 1942 + Big Island 1945 + Oʻahu 1938 + Kauaʻi 1912 | `07-all-islands-9x16_390w.jpg` | `604cfb73087e37f2` | **PASS** |
| 8 | `carousel-00-maui-1942-geology-1080x1080.jpg` | 1080×1080 (1:1) | **Card 1:** Maui 1942 Geologic Survey · 3D Relief (`36×24`) | `carousel-00_390w.jpg` | `51d88ad08319bca8` | **PASS** |
| 9 | `carousel-00b-maui-1942-detail-haleakala-1080x1080.jpg` | 1080×1080 (1:1) | **NEW Card 2 (300 DPI Detail):** Maui 1942 Haleakalā Up Close | `carousel-00b_390w.jpg` | `931514805604c115` | **PASS** |
| 10 | `carousel-00c-maui-1942-detail-insets-1080x1080.jpg` | 1080×1080 (1:1) | **NEW Card 3 (300 DPI Detail):** Maui 1942 3D Legend & East Maui Inserts Up Close | `carousel-00c_390w.jpg` | `d41950b244346066` | **PASS** |
| 11 | `carousel-01-maui-relief-archival-1080x1080.jpg` | 1080×1080 (1:1) | Maui Island Relief · Archival (`36×24`) | `carousel-01_390w.jpg` | `f0d022667cd91f3e` | **PASS** |
| 12 | `carousel-02-maui-relief-orange-sunshine-1080x1080.jpg` | 1080×1080 (1:1) | Maui Island Relief · Orange Sunshine (`36×24`) | `carousel-02_390w.jpg` | `3021d32d9928773a` | **PASS** |
| 13 | `carousel-03-maui-relief-rosewood-1080x1080.jpg` | 1080×1080 (1:1) | Maui Island Relief · Rosewood (`36×24`) | `carousel-03_390w.jpg` | `0d3c239d6323d12b` | **PASS** |
| 14 | `carousel-04-haleakala-geology-1080x1080.jpg` | 1080×1080 (1:1) | Haleakalā Crater Geology (**UNFRAMED PAPER PRINT ONLY**) | `carousel-04_390w.jpg` | `68930e4228b094c6` | **PASS** |
| 15 | `carousel-05-south-maui-geology-1080x1080.jpg` | 1080×1080 (1:1) | South Maui · Kīhei, Wailea & Mākena (`20×28`) | `carousel-05_390w.jpg` | `3feee9b64d8c119d` | **PASS** |
| 16 | `carousel-06-west-maui-geology-1080x1080.jpg` | 1080×1080 (1:1) | West Maui · Kapalua, Kāʻanapali & Lāhainā (`20×28`) | `carousel-06_390w.jpg` | `4ecea180b1be7605` | **PASS** |
| 17 | `carousel-07-hawaii-1945-geology-1080x1080.jpg` | 1080×1080 (1:1) | Big Island 1945 Geologic Survey · 3D Relief (`24×36`) | `carousel-07_390w.jpg` | `5bc492aba5e16838` | **PASS** |
| 18 | `carousel-08-oahu-1938-geology-1080x1080.jpg` | 1080×1080 (1:1) | Oʻahu 1938 Geologic Survey · 3D Relief (`36×24`) | `carousel-08_390w.jpg` | `4e42bf154a998aae` | **PASS** |
| 19 | `carousel-09-kauai-1912-topo-1080x1080.jpg` | 1080×1080 (1:1) | Kauaʻi 1912 Topographic Survey · 3D Relief (`36×24`) | `carousel-09_390w.jpg` | `968f20d6029edfea` | **PASS** |

---

## 3. Complete Holiday Flash Ad Copy Package (Owner-Approved Rev 5 Short Copy — Synced with `03b-ad-copy-rev5-short.md`)

**Strict Writing & Compliance Guardrails Verified Across Every Ad Block:**
- Zero em dashes, zero en dashes, zero "if-then" statements, zero parentheses, zero italicized qualitative emphasis, zero fake scarcity, zero "Guaranteed by Christmas" claims.
- Short, shipping-led copy so the map photography and 300 DPI close-ups sell directly above the fold on mobile.
- Verified Prodigi cutoffs: **US Mainland `Dec 16`** (`Wed Dec 16 6:00 PM HST`); **Hawaiʻi `Dec 15`** (`Tue Dec 15 11:59 PM HST`).

---

### AD SET 1: US Mainland Gift Buyers & Past Hawaiʻi Visitors (`$45.00/day` Daily Budget | Cutoff `Wed Dec 16 6:00 PM HST`)

#### Ad 1A (Primary Flagship Maui Collection — Maui 1942 Front & Center)
- **Creative:** Feed 4:5 `01-flagship-maui-relief-collection-1080x1350.jpg` | Square 1:1 `02-flagship-maui-relief-collection-1080x1080.jpg` | Stories 9:16 `04-flagship-maui-relief-stories-1080x1920.jpg`
- **Primary Text:**
  > Historic Maui maps, rebuilt in 3D relief.
  > Free 3-day shipping on unframed prints.
  > Order by Dec 16 for Christmas.
- **Headline:** `Maui 3D Relief Maps`
- **Description:** `Free 3-day shipping`
- **CTA:** `SHOP_NOW`
- **Destination URL:**
  `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_hero_maui1942`

#### Ad 1B (9-Card Maui Relief + 300 DPI Details Carousel — Led by Maui 1942)
- **Primary Text:**
  > Swipe through every Maui print.
  > Free 3-day shipping on unframed prints.
  > Order by Dec 16 for Christmas.
- **Carousel Cards (9 Cards, all CTA `SHOP_NOW`):**
  1. **Card 1 — Maui 1942 Geologic Survey:** `carousel-00-maui-1942-geology-1080x1080.jpg` | Headline `Maui 1942 Geologic Survey` | Desc `$139 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_maui1942`
  2. **Card 2 — Haleakalā Up Close (300 DPI Detail):** `carousel-00b-maui-1942-detail-haleakala-1080x1080.jpg` | Headline `Haleakalā Up Close` | Desc `$139 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_maui1942_detail1`
  3. **Card 3 — Legend and Inserts Up Close (300 DPI Detail):** `carousel-00c-maui-1942-detail-insets-1080x1080.jpg` | Headline `Legend and Inserts Up Close` | Desc `$139 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_maui1942_detail2`
  4. **Card 4 — Maui Archival:** `carousel-01-maui-relief-archival-1080x1080.jpg` | Headline `Maui Archival` | Desc `$139 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=maui-relief-archival&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_archival`
  5. **Card 5 — Maui Orange Sunshine:** `carousel-02-maui-relief-orange-sunshine-1080x1080.jpg` | Headline `Maui Orange Sunshine` | Desc `$139 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=maui-relief-orange-sunshine&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_orange`
  6. **Card 6 — Maui Rosewood:** `carousel-03-maui-relief-rosewood-1080x1080.jpg` | Headline `Maui Rosewood` | Desc `$139 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=maui-relief-rosewood&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_rosewood`
  7. **Card 7 — West Maui:** `carousel-06-west-maui-geology-1080x1080.jpg` | Headline `West Maui` | Desc `$99 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=west-maui-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_west_maui`
  8. **Card 8 — South Maui:** `carousel-05-south-maui-geology-1080x1080.jpg` | Headline `South Maui` | Desc `$99 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=south-maui-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_south_maui`
  9. **Card 9 — Haleakalā Crater (Unframed Paper Only):** `carousel-04-haleakala-geology-1080x1080.jpg` | Headline `Haleakalā Crater` | Desc `$109 · Free shipping` | URL `https://www.pathfindr.world/prints/studio?edition=haleakala-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_carousel_haleakala`

#### Ad 1C (4:5 Living Room Wall Scale — Maui 1942 Above Sofa + 6 Companion Maui Prints)
- **Creative:** Feed 4:5 `03-flagship-maui-relief-room-1080x1350.jpg` | Stories 9:16 `04-flagship-maui-relief-stories-1080x1920.jpg`
- **Primary Text:**
  > The gift that goes straight on the wall.
  > Free 3-day shipping on unframed prints.
  > Order by Dec 16 for Christmas.
- **Headline:** `Maui 1942 in 3D Relief`
- **Description:** `Order by Dec 16`
- **CTA:** `SHOP_NOW`
- **Destination URL:**
  `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_room_maui1942`

#### Ad 1D (All Hawaiian Islands Historic 3D Relief Series — Maui 1942, Big Island 1945, Oʻahu 1938, Kauaʻi 1912)
- **Creative:** Feed 4:5 `05-hawaiian-islands-relief-collection-1080x1350.jpg` | Square 1:1 `06-hawaiian-islands-relief-collection-1080x1080.jpg` | Stories 9:16 `07-hawaiian-islands-relief-stories-1080x1920.jpg`
- **Primary Text:**
  > Maui, Big Island, Oʻahu, and Kauaʻi. Rebuilt in 3D relief.
  > Free 3-day shipping on unframed prints.
  > Order by Dec 16 for Christmas.
- **Headline:** `Hawaiian Islands in 3D Relief`
- **Description:** `Free 3-day shipping`
- **CTA:** `SHOP_NOW`
- **Destination URL:**
  `https://www.pathfindr.world/prints/?utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_all_islands_relief#historic-surveys-block`

---

### AD SET 2: Hawaiʻi Locals — Maui, Oʻahu, Kauaʻi & Big Island (`$20.00/day` Daily Budget | Cutoff `Tue Dec 15 11:59 PM HST`)

#### Ad 2A (Flagship Maui Collection — Maui 1942 Front & Center — Hawaiʻi Locals)
- **Creative:** Feed 4:5 `01-flagship-maui-relief-collection-1080x1350.jpg` | Square 1:1 `02-flagship-maui-relief-collection-1080x1080.jpg` | Stories 9:16 `04-flagship-maui-relief-stories-1080x1920.jpg`
- **Primary Text:**
  > Designed in Kīhei.
  > Free 3-day air to Hawaiʻi on unframed prints.
  > Order by Dec 15 for Christmas.
- **Headline:** `Maui 3D Relief Maps`
- **Description:** `No Hawaiʻi shipping fees`
- **CTA:** `SHOP_NOW`
- **Destination URL:**
  `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_hero_maui1942`

#### Ad 2C (Living Room Scale Hero — Maui 1942 Above Sofa — Hawaiʻi Locals)
- **Creative:** Feed 4:5 `03-flagship-maui-relief-room-1080x1350.jpg` | Stories 9:16 `04-flagship-maui-relief-stories-1080x1920.jpg`
- **Primary Text:**
  > Shipping to Hawaiʻi is free on unframed prints.
  > 3-day air. Order by Dec 15 for Christmas.
- **Headline:** `Free 3-Day Air to Hawaiʻi`
- **Description:** `Designed in Kīhei`
- **CTA:** `SHOP_NOW`
- **Destination URL:**
  `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_room_maui1942`

#### Ad 2D (All Hawaiian Islands Historic 3D Relief Series — Hawaiʻi Locals)
- **Creative:** Feed 4:5 `05-hawaiian-islands-relief-collection-1080x1350.jpg` | Square 1:1 `06-hawaiian-islands-relief-collection-1080x1080.jpg` | Stories 9:16 `07-hawaiian-islands-relief-stories-1080x1920.jpg`
- **Primary Text:**
  > Your island in 3D relief.
  > Free 3-day air to Hawaiʻi on unframed prints.
  > Order by Dec 15 for Christmas.
- **Headline:** `Maui, Big Island, Oʻahu, Kauaʻi`
- **Description:** `Order by Dec 15`
- **CTA:** `SHOP_NOW`
- **Destination URL:**
  `https://www.pathfindr.world/prints/?utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_all_islands_relief#historic-surveys-block`
