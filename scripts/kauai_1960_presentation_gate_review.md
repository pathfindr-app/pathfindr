# Pathfindr Vintage Relief Presentation Gate Review — `kauai_1960`

- **Edition:** `kauai_1960` — *Geologic and Topographic Map of the Island of Kauai, Hawaii (1960)*
- **Authors / Source:** Gordon A. Macdonald, Harold T. Stearns, Doak C. Cox & Dan A. Davis — Hawaii Division of Hydrography, Bulletin 13, Plate 1 (in cooperation with USGS), scale `1:62,500`, UH eVols master scan (`kauai_1960_s62_geol_5bf275ec.jpg`, `14,975 × 11,302 px`, `139.1 MB`)
- **Review Date:** `2026-12-13`
- **Workflow Mode:** Self-contained Blender Studio handoff (`.blend` in Google Drive `Blender_Studio/` for owner manual lighting, relief height, color grading, and final polish in Blender) + Colab Stage 1 DRAFT Cycles reference (`3600 × 2400 px`, `OPTIX`, Blender 4.5.17 LTS)
- **Overall Presentation Gate Decision:** **PASS for Blender Studio Handoff** (Pass 1 Colab Cycles DRAFT was **VETOED** by the 4-Agent Adversarial QA Chain; all structural geometry, coastline registration, and `31/31` legend swatch defects were fixed universally in `scripts/lib/universal_vintage_extractor.py`, verified at 1:1 / 2× pixel zoom inside `kauai_1960.blend`, and handed off to `Blender_Studio/` per the updated owner workflow)

---

## 1. Exact Deliverable Measurements & SHA-256 Integrity

| Artifact | Dimensions / Spec | Byte Size | SHA-256 |
| :--- | :--- | ---: | :--- |
| `output/vintage-relief-blends/kauai_1960.blend` (Drive ID `1iM94zd8ejsB-A1XXQPmbFWT1oqUdvplU`, [View on Google Drive](https://drive.google.com/file/d/1iM94zd8ejsB-A1XXQPmbFWT1oqUdvplU/view)) | Self-contained Blender scene (packed archival albedo + live Geometry Nodes 10m 3DEP relief rig + 31/31 `Carto_3D_Cards` + NW `312°` lighting rig, `land_exaggeration = 4.6`, `volumetric_clouds = false`) | `44,264,030` | `169e519d917150794c2266073b218f5bb072ca6a371aa2c0c8cb490f8e4e9dd5` |
| `scripts/lib/universal_vintage_extractor.py` | Universal deterministic CV + Diffeomorphic TPS extractor (synced to Drive ID `1EgrPaOxqyzB5WrU4cdVM5SKxizX9h7h5`) | `404,974` | `1b5a227b973955c1bf3873ebd61b93fc6c9146204c12a64e132df766ad46cdf8` |
| Pass 1 Colab Cycles DRAFT (`qa_03_draft_preview.jpg`, Drive ID `1BJ9BplkmIFX07_UF3fcQmNuJv8Qmicq7`) | `3600 × 2400 px` (Prodigi 3:2 landscape, `Clouds=OFF`, `EB Garamond` colophon) — **Superseded reference preview** (pre-Pass-2 geometry/swatch fixes) | `2,569,520` | `865a21e038abbee6600521028e08508e0e2acbf75d74370731f581bde4e56525` |
| Pass 1 QA Report (`qa_report.json`, Drive ID `18_vUNrAS4v6kg3mQUr5AWtu39XLKOanF`) | `DRAFT` telemetry (`OPTIX`, `volumetric_clouds: false`, `31` tiles) | `4,060` | `7492bce57fe4a14667f9b59e556a8dc77f9f748cb328137aa364ae39fba9ba4b` |

---

## 2. Adversarial QA History: Pass 1 VETO -> Universal Root-Cause Fixes -> `.blend` Verification

### Pass 1 Colab Cycles DRAFT — Binding 4-Agent QA Verdict: **VETO**
All four adversarial QA tiers (`ruthless-1to1-visual-qa` -> `qa-tier1-prompt-auditor` -> `qa-tier2-meta-auditor` -> `qa-tier3-enforcer`) directly inspected `qa_01`–`qa_07` plus 11 dedicated 1:1 / 2× crops and issued a **HARD VETO** for:
1. **Gate A (2/25 Symbol Tiles Overshooting Captions):** Row 5 Col 1 (`Fresh marsh`, `#26`, `44×29 px`) and Row 5 Col 2 (`Figures`, `#22`, `43×28 px`) drifted `+3–4 px` downward past their bottom black hairlines onto caption lettering (`01_symbol_grid_2x.jpg`).
2. **Gate B (East Coast Vertical Meridian Shelf + Bay Bloat):** Along East Kauaʻi (`Wailua` → `Kawailoa` / `A'` → `Hanamaulu Bay` → `Nawiliwili Bay`), the offshore `159°20'` vertical meridian bridged into `scan_island_mask`, pulling TPS seaward into a ~120 px vertical shelf (`min_jacobian_det = 0.2818`, `mean_edge_error_an_px = 4.85`, automated flags `HIGH_EDGE_ERROR`, `LOW_JACOBIAN_DET`).
3. **Gate D (Highlight Clipping & Sculptural Punch):** `land_highlight_clip_pct = 2.347%` (`> 1.0%` Gate D.2 limit on NW-facing Alakaʻi/Waiʻaleʻale yellow ridges) and `land_exaggeration = 4.0` (flatter than Oahu `4.4` / Hawaii `4.8` and the owner's Muir Way reference).
4. **Catalog Metadata:** `scripts/vintage-relief-catalog.json` omitted Harold T. Stearns from `kauai_1960.authors`, pointed `qa_crops` #6 (`Title Cartouche`) at the top-left Hawaiian Islands locator inset `[0.15, 0.15]`, and left `volumetric_clouds: false` implicit.

### Universal Fixes Applied & Verified Directly Inside `kauai_1960.blend`
1. **Universal 2D Symbol-Grid Row-Y & Canonical-Height Consensus (Step `5D` in `universal_vintage_extractor.py`):**
   - Verified directly in `output/vintage-relief-blends/_work/kauai_1960/card_boxes.json` and 2× overlay `scratch/kauai_blend_qa/blend_syms_2x.jpg` & `blend_rocks_top4_2x.jpg`:
   - **Rock swatches:** **`6 / 6`** exact (`Qb|Qd`, `Qa`, `Qdo`, `Qao|Ql`, `KOLOA VOLCANIC SERIES`, `WAIMEA CANYON VOLCANIC SERIES`), `≤ 1 px` hairline lock, `0` phantoms.
   - **Symbol tiles (`5 × 5` matrix):** **`25 / 25`** exact, **every single tile locked at `43–45 × 24–25 px`**:
     - `Fresh marsh` (Row 5, Col 1): fixed from `44×29` → **`44×25`** (`[2405, 1908, 44, 25]`) — zero caption overlap!
     - `Figures` (Row 5, Col 2): fixed from `43×28` → **`43×24`** (`[2477, 1909, 43, 24]`) — zero caption overlap!
     - `Aqueduct tunnels and syphons`: locked at `44×25` — zero right-edge shrinkage!
   - **Total 3D Cards:** **`31 / 31`**, zero phantom extrusions on title cartouche, graphic scale bar, or locator inset.
2. **Universal Regime 2A Orthogonal Graticule Erasure + `min_jacobian_target = 0.38` + Resolution-Scaled Nearshore Moat Guard (`universal_vintage_extractor.py`):**
   - Verified directly in `output/vintage-relief-blends/_work/kauai_1960/reg_info.json` and 1:1 coastline overlays (`scratch/kauai_blend_qa/blend_east_coast_1to1.jpg`, `blend_north_coast_1to1.jpg`, `blend_south_coast_1to1.jpg`):
     - **`iou`:** **`0.9813`** (`98.13%`)
     - **`min_jacobian_det`:** **`0.4849`** (up from `0.2818`, clearing `>= 0.35` with wide margin!)
     - **`folded_pixels`:** **`0`** (`diffeomorphic_pass: true`)
     - **`ocean_water_overlap_pct`:** **`0.0%`**
     - **`max_elev_m`:** **`1589.2 m`** (10m USGS 3DEP `n23w160` + `n22w160`)
     - **East Coast (`Wailua` → `Kawailoa` / `A'` → `Hanamaulu` → `Nawiliwili`):** Straight vertical meridian shelf and blocky bay stair-step are **100% eliminated**; cyan contour tracks every curved beach and headland cleanly.
     - **North & South Coasts (`Hanalei`, `Haena`, `Kilauea`, `Hanapepe`, `Makahuena`):** Cleanly locked to the printed shoreline with zero offshore water-lining extrusion.
3. **Catalog & Blender Rig Upgrades (`scripts/vintage-relief-catalog.json`):**
   - Restored Harold T. Stearns (`"Gordon A. Macdonald, Harold T. Stearns, Doak C. Cox & Dan A. Davis"`).
   - Set `"land_exaggeration": 4.6`, `"volumetric_clouds": false`, and fixed `qa_crops` #6 (`Title Cartouche`) to `[0.17, 0.72]`.
   - Final relief height, highlight knee (`land_highlight_clip_pct`), sun warmth, and color correction are live-editable directly in `kauai_1960.blend` via the `Pathfindr Relief Studio` Blender add-on.

---

## 3. Reference Comparison & Owner Aesthetic Note
- **Uploaded Reference (`media_1797189695567_bcd3565c.jpg` — Muir Way Kauai 1960):** Synthetically adds dark slate-blue ocean bathymetry and pushes heavy shadow contrast that crushes deep-valley typography.
- **Pathfindr Archival Edition (`kauai_1960.blend` + `oahu_1938` / `maui_1942` parity):** Preserves the authentic 1960 USGS warm cream rag paper (`RGB 243, 238, 212`) + engraved concentric blue coastal water-lining, crisp legible valley text (`0.0%` shadow clip), flat archival `SECTION ALONG LINE A-A'`, `0%` volumetric clouds, and `31 / 31` 1px-locked 3D legend cards. All relief height, highlight rolloff, sun azimuth/elevation, and optional ocean/cloud styling are live-tunable directly in `kauai_1960.blend`.
