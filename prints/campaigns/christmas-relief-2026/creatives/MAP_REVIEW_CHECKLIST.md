# Map & Creative Visual Review Checklist: Christmas 2026 Hawaiian Relief Flash Campaign (Rev 5 — 19 Creatives)

**Reviewed By:** Creative Director (`render_creatives.swift`) + 3-Tier Adversarial QA  
**Date:** December 11, 2026 (HST)  
**Target Surface:** Paid Meta Ads (Facebook & Instagram Feed 4:5, Square 1:1, Stories/Reels 9:16, 1:1 Carousel Cards)  
**Source Code:** [`qa-proofs/render_creatives.swift`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/qa-proofs/render_creatives.swift)  
**Reference Proof:** [`qa-proofs/reference-comparison.jpg`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/qa-proofs/reference-comparison.jpg)

---

## 1. Source Artwork Fidelity & Live Checkout Verification (All 10 Live Studio Editions)

| Criterion | Evidence & Inspection Result | Status |
|---|---|---|
| **Unmodified canonical artwork only** | All 10 Studio Edition images (`maui-1942-geology`, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`, `maui-relief-archival`, `maui-relief-orange-sunshine`, `maui-relief-rosewood`, `haleakala-geology`, `south-maui-geology`, `west-maui-geology`) loaded directly from `prints/assets/studio/*.jpg` with zero AI generation, zero text edits, and zero cropping/stretching. | **PASS** |
| **Pixel inspection of 4 new historic 3D plates** | Visually inspected all 4 full plates plus 300-DPI detail crops (`maui-1942-detail-maalaea.jpg`, `maui-1942-detail-insets.jpg`): zero ocean spillover, zero missing borders, crisp raised 3D legend swatches, intact bottom volcanic cross-sections, authentic 1912-1945 archival parchment warmth. | **PASS** |
| **Supabase 300-DPI fulfillment masters verified** | Confirmed live in `print-artwork/studio-editions/`: `maui-1942-geology-v2-36x24.jpg`, `hawaii-1945-geology-24x36.jpg`, `oahu-1938-geology-36x24.jpg`, `kauai-1912-topo-36x24.jpg`, plus all 6 existing Maui masters. | **PASS** |
| **Live checkout & non-stacking verified** | Live `POST /api/prints?action=quote` returned HTTP 200 `$139`, `$0` Express (`UPS 3 Day Select`), `sandbox: false` for all 4 new island editions (CA & HI) and HTTP 400 rejecting `MAHALO20`. | **PASS** |

---

## 2. Typography, Framing, Honesty & Mobile Legibility (`ARTWORK_PRESENTATION_GATE.md`)

| Criterion | Measurement & Visual Evidence | Status |
|---|---|---|
| **Official Pathfindr typography** | Bundled `EBGaramond-Regular` and `EBGaramond-Italic` via CoreText; verified ʻokina (`ʻ`) and kahakō (`ā`, `ī`, `ō`) across `Hawaiʻi`, `Oʻahu`, `Kauaʻi`, `Haleakalā`, `Kīhei`, `Mākena`, `Kāʻanapali`, `Lāhainā`, `Nā Pali`. Zero DejaVu/fallback fonts. | **PASS** |
| **Zero text over map geography** | Every map sits inside a clean Prodigi 20mm oak 9-slice frame or unframed paper sheet margin with zero overlaid badges, price stickers, holiday clipart, or CTAs. | **PASS** |
| **Haleakalā unframed-only SKU honesty** | `haleakala-geology` (unframed paper only in `studio-editions.js`) is rendered 100% **unframed archival paper sheet** with physical drop shadow in `01`, `02`, `03`, `04`, and `carousel-04`. | **PASS** |
| **Unframed display disclosures** | Every single one of the 19 creatives (17 hero/carousel assets + 2 new Maui 1942 300-DPI detail cards `carousel-00b`, `carousel-00c`) displays legible `SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)` / `SHIPS UNFRAMED · FRAME SHOWN FOR DISPLAY` / `SHIPS UNFRAMED · FREE 3-DAY EXPRESS US SHIPPING` / `SHIPS UNFRAMED · ARCHIVAL PAPER PRINT ONLY` at 16.5–20 px (6.0–7.2 px @390w mobile). | **PASS** |
| **Full-resolution & 390px mobile inspection** | Inspected all updated full-resolution hero compositions (`01`–`07`), new carousel cards (`carousel-00`, `07`, `08`, `09`), `reference-comparison.jpg`, and `390w` mobile proofs via `read_file`. Zero clipping, zero overlap, zero AI slop. | **PASS** |
| **Stories 9:16 safe zones** | Both `04` (Maui 7-Edition) and `07` (All Hawaiian Islands) keep all typography and artwork strictly within `y=250..1670` (clear of Instagram/Facebook Stories top header and bottom CTA). | **PASS** |
| **Maui 1942 300-DPI Macro Detail Carousel Cards (`1080 × 1080`)** | Added `carousel-00b-maui-1942-detail-haleakala-1080x1080.jpg` (SHA-256 `931514805604c115`, `qa-proofs/carousel-00b_390w.jpg`, `940×705` = `56.8%` area) and `carousel-00c-maui-1942-detail-insets-1080x1080.jpg` (SHA-256 `d41950b244346066`, `qa-proofs/carousel-00c_390w.jpg`, `940×684` = `55.1%` area, exact native 1:1 ratio, `BULLETIN 7 PLATE 1`, full `INSERT B` 3D shadow, `1939-40`, and `12000 FEET` 100% unclipped above Section `D-D'`). | **PASS** |

---

## 3. Gate Verdict & Unresolved Issues

- **Unresolved Issues:** None.
- **VERDICT: PASS FOR OWNER REVIEW & META AD STAGING** (subject to QA Tier 2 & QA Tier 3 Enforcer final sign-off).
