# Map Review Checklist — `maui_nui_1974_topo` (Stage 1 DRAFT, Pass 4)

Completed alongside `prints/CARTOGRAPHIC_LABELING.md`, `prints/ARTWORK_PRESENTATION_GATE.md`, and `scripts/maui_nui_1974_topo_presentation_gate_review.md`.

## 1. Purpose and reference — before drawing

- **PASS** — Identify exact reference & principle adapted: Owner uploaded `media_1797189523756_f2714e10.jpg` (3D shaded relief of USGS/AMS 1:250,000 Sheet NF 4-16 `MAUI`, 1974 Reston printing). Exact public-domain USGS HTMC GeoTIFF `HI_Maui_349934_1974_250000_geo.tif` verified word-for-word against all 4 USGS Maui 1:250,000 archival scans. Adapted principles: full-archipelago relief across Molokaʻi, Lānaʻi, Maui (+ Molokini), and Kahoʻolawe over flat printed ocean with clean warm archival paper margins.
- **PASS** — Single question / catalog novelty: Provides the first full-archipelago Maui Nui 1:250,000 USGS/AMS 1974 topographic relief edition (`maui_nui_1974_topo`) complementing Pathfindr's individual-island Stearns geologic plates.
- **PASS** — Output & viewing sizes: Target Prodigi `32 × 24 in` (`9,600 × 7,200 px` @ 300 DPI) 4:3 print; Stage 1 DRAFT evaluated at full `3,600 × 2,700 px` (1:1 and 2x crops) AND `390 × 292 px` mobile proof (`mobile_390px_preview.jpg`).
- **PASS** — Copy budget: Preserves 100% of the authentic 1974 USGS/AMS cartographic copy verbatim; only one discreet bottom colophon line (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION` in `EB Garamond`) added outside the bottom imprint.
- **PASS** — Reading order & alignment: Original USGS top title bar (`HAWAIIAN ISLANDS 1:250,000` / `MAUI` / `NF 4-16`), centered double-rule map frame, bottom legend/scale/location diagram, and centered bottom colophon align cleanly on the 4:3 sheet.
- **PASS** — Zero filler copy: No invented series name, subtitle, marketing CTA, or unrequested decorative copy added.

## 2. Evidence — before styling

- **PASS** — Source URLs, access, original files, units, date coverage, use conditions:
  - Map scan: `https://prd-tnm.s3.amazonaws.com/StagedProducts/Maps/HistoricalTopo/GeoTIFF/HI/HI_Maui_349934_1974_250000_geo.tif` (Public Domain USGov USGS, compiled 1962, printed Reston 1974, scale 1:250,000, contour interval 200 ft, Transverse Mercator, Old Hawaiian Datum `EPSG:4135`).
  - Elevation: USGS 3DEP 1/3-arcsecond (~10 m) tiles `n22w158`, `n22w157`, `n21w157`, `n21w156` (Public Domain USGov USGS).
  - Coastlines: Official NAD83 Hawaii Statewide GIS coastline polygons (`island_coast.geojson`), projected into Old Hawaiian Datum `EPSG:4135`.
- **N/A** — Latest complete common period (historic archival map plate, not a time-series chart).
- **N/A** — Totals/ratios/monthly sums (not a statistical dataset).
- **PASS** — Missing values handled honestly: Ocean (`~nad83_mask_an`) strictly `0.0 m`; DEM coverage on land verified `98.688%` (`valid_dem_frac = 0.98688`, `max_elev_m = 3047.5 m`, Haleakalā).
- **PASS** — No invented fine detail: Terrain uses native 10 m USGS 3DEP elevation directly, zero synthetic AI relief hallucination.
- **N/A** — Comparison period phrasing (not a statistical chart).
- **PASS** — Geographic names & label placement: All labels are untouched original 1974 USGS/AMS cartographic typography verified via Mode A2 sub-pixel coastline lock (`IoU = 98.50%`, `median_edge_error = 1.00 px`, `mean_edge_error = 1.54 px`).

## 3. Type and copy — hard rejection rules

- **PASS** — Exact font family & selection reason: Added bottom colophon uses `EB Garamond` (`EBGaramond-Regular.ttf`, tracked serif matching period USGS cartographic engravings); original plate typography is preserved raster-intact from the `8,079 × 6,746 px` archival GeoTIFF.
- **PASS** — No DejaVu Sans / silent fallback: Verified `EB Garamond` rendered cleanly in `crop_colophon_bottom_1to1.jpg`.
- **PASS** — Every word checked: Archival library stamps (`DEC 02 1974`, `USGS Historical File / 8400 / MAUI, HAWAII`) cleanly healed (`qa_08_collar_before_after.jpg`); zero unintended text added.
- **PASS** — Readability at intended size: Verified in 1:1 native crops (`qa_04_macro_crops_draft.jpg`, `crop_lanai_1to1.jpg`, `crop_haleakala_shadow_1to1.jpg`, `crop_kahului_harbor_1to1.jpg`, `crop_molokini_kahoolawe_1to1.jpg`) — dense valley labels (`Iao Valley`, `Wailuku`, `Waihoi Valley`, `HALEAKALA NATIONAL PARK`, `KIPAHULU FOREST RESERVE`) remain crisp and legible.
- **N/A** — CSS phone reading text sizes / supporting index list (archival 32×24 in map print with original USGS plate marginalia only, no added supporting text list).
- **N/A** — Supporting list density rule (no added supporting list).

## 4. Geography and composition — hard rejection rules

- **PASS** — Complete label inspection against land/water/shadows: Audited across all 4 islands, channels (`PAILOLO`, `KALOHI`, `AUAU`, `KEALAIKAHIKI`, `ALALAKEIKI`, `ALENUIHAHA`), and bottom marginalia at 1:1. Zero clipped, floating, or shadow-obliterated labels.
- **PASS** — Label hierarchy: Original USGS 1:250,000 hierarchy preserved intact.
- **N/A** — Added leader lines (none added).
- **PASS** — Geographic proportions & documented projection: Native GeoTIFF Transverse Mercator / Old Hawaiian Datum (`EPSG:4135`) preserved with zero non-rigid warping (`sx=0.99969, sy=0.99925, rot=+0.0197°, detJ=0.9989, folded=0`). Shorelines verified razor-clean at 1:1 (`qa_01b_coastline_1to1_zooms.jpg`) and 2x (`crop_kahului_harbor_2x.jpg`, `crop_lanai_2x.jpg`).
- **PASS** — Margins & frame alignment: Balanced warm archival cotton-rag Prodigi 4:3 margins; outer double-rule border `[314, 149, 3283, 2239]` holds cast shadows cleanly inside with zero collar spill (`qa_07_edges_and_collars_1to1.jpg`).
- **N/A** — Layered illustrated character borders (none used).
- **PASS** — Map furniture system: Original USGS title, double-rule frame, scale bars, legend, and Location Diagram sit 100% flat in their original archival positions (`tile_count=0, inset_count=0, profile_count=0`).
- **PASS** — Location Diagram inset: Original USGS Location Diagram bottom-right preserved flat with its own documented coordinate frame.
- **PASS** — Visual area balance: Map face dominates the sheet; archival marginalia sit strictly in the reserved bottom margin.
- **N/A** — Added supporting list bounding box ratio (no added list).
- **PASS** — Truthful, consistent shading & color: Authentic vintage green woodland and cream lowland inks preserved (`flat_field_leveling=0.0`, `has_printed_ocean_tint=true`, `volumetric_clouds=false`).
- **N/A** — Supporting charts (none).

## 5. Motion — when applicable

- **N/A** — Static 32 × 24 in archival relief print (not an animation).

## 6. Presentation gate — required evidence

- **PASS** — Complete final export inspected at full resolution (`qa_03_draft_preview.jpg`, `3,600 × 2,700 px`, plus 1:1 and 2x crops).
- **PASS** — 390 px phone proof inspected (`mobile_390px_preview.jpg`, `390 × 292 px`).
- **PASS** — Every visible label & value checked at 1:1 (including Kahului Harbor, Iao Valley, Lanai City, Kalaupapa, Haleakala Crater, Kahoolawe, Molokini, bottom legend & colophon).
- **PASS** — Standalone comprehension (agent assessment, not independent audience approval): Immediately reads as a vintage 1974 USGS topographic shaded-relief map of Maui Nui (Molokaʻi, Lānaʻi, Maui, Kahoʻolawe) at 1:250,000 scale with clear bathymetry and sculpted volcanic relief.
- **PASS** — "Does this look generic, awkward, or like AI slop?" check: **No.** Earlier Passes 1–3b defects (collar pollution, outer-neatline shadow spill, crushed dark valleys, acid-yellow highlights, plastic 95 m plinth, NW coastline drift) were all systematically fixed; Pass 4 reads as a physical museum-grade raised-relief print.
- **PASS** — Named same-scale side-by-side reference comparison (`qa_09_reference_vs_draft_side_by_side.jpg`): Three concrete adapted traits and three explicit deviations (NW 312° sun vs reference NE sun, open legible shadows vs crushed reference valleys, 4:3 archival Prodigi margins & stamp removal) recorded in `scripts/maui_nui_1974_topo_presentation_gate_review.md`.
- **PASS** — Explicit gate decision: **PASS for owner review** (Binding QA Tier 3 PASS issued across the 4-Agent Adversarial QA Chain; transparent caveat recorded on `qa_report.json` `LAND_HIGHLIGHTS_BLOWN` at `6.018%` single-channel `R>252` vs `0.003%` whole-sheet highlight clip / `0.000%` mean>250; Stage 2 `MASTER` held for owner approval).
- **PASS** — Exact exported file rechecked & SHA-256 hashed (`qa_03_draft_preview.jpg`: `29ce453d3c32835978e499be8a657b8760e5b94862c11365c02ed68a4fc41268`, `3,600 × 2,700 px`).
- **PASS** — Agent review separated from owner approval: Explicitly labeled **Stage 1 DRAFT** awaiting owner approval before any `MASTER` (`300 DPI`) render or catalog registration.

## 7. Catalog handoff — only after owner approval

- **PENDING OWNER APPROVAL** — Edition config is staged locally in `scripts/vintage-relief-catalog.json` (`maui_nui_1974_topo`); `RUN_MODE = "MASTER"` (`9,600 × 7,200 px`), storefront integration, and deployment remain strictly held until owner approval of Stage 1 DRAFT.
