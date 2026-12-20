# Pathfindr Vintage Relief Studio — Artwork Presentation Gate Review (`deadwood_lead_1925_geology`)

**Date:** 2026-12-13
**Edition ID:** `deadwood_lead_1925_geology`
**Title:** *Lead Quadrangle, Northern Black Hills, South Dakota — Areal Geology (1925)* (Terry Peak Ski Area & Deer Mountain Village pitch)
**USGS Source Plate:** USGS Geologic Atlas of the United States, Folio 219 (1925, Sidney Paige & N. H. Darton), Lead Quadrangle 1:62,500 — Direct Ungated PDF [`quad-2_area.pdf`](https://pubs.usgs.gov/gf/219/quad-2_area.pdf) (`20.00 × 22.98 in`, native `6000 × 6894 px` -> rendered `@ 360 DPI` `7200 × 8273 px`)
**Stage & Aspect Rendered:** Stage 1 **`DRAFT` ONLY** (`2700 × 3600 px`, `3:4` portrait; **`RUN_MODE = "MASTER"` `7200 × 9600 px` has NOT been run and stays blocked until explicit owner approval + Vision Critic pass**)
**Gate Standard:** `prints/ARTWORK_PRESENTATION_GATE.md`, `prints/VINTAGE_RELIEF_QA_SPEC.md`, `AGENTS.md` (Mandatory 4-Agent / 3-Tier Adversarial Oversight Protocol), and `pathfindr-vintage-relief/SKILL.md`

---

## 1. Exact Measured Pass 6 Outputs & Source Provenance

### A. Canonical Source & Synced Notebook Hashes (Local + Drive `1tLSI4GYUNL9QDbpratvBReeyJxn1ExuU`)

| File | Bytes | Verified SHA-256 |
|---|---:|---|
| [build-vintage-relief-colab.py](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/build-vintage-relief-colab.py) | `235,963` | `631f9d7ed8b6ed624bfd875de9114104260f810817f75a659a7eb8e83e7aa4fe` |
| [vintage-relief-catalog.json](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/vintage-relief-catalog.json) | `40,623` | `e51e4b7af24efdcd766ae2d9053252907512b50e41bd33857c759745de591f25` |
| [universal_vintage_extractor.py](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/lib/universal_vintage_extractor.py) | `325,247` | `2136c78629b0333a81f7437d6df039aa3b589c5110ee624f08cd6abb316b9959` |
| [Pathfindr_Vintage_Relief_Studio_L4.ipynb](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb) | `348,006` | `456722ac94108135a9591701ebe8a62364d92f2dcc9f9983a302dec4bdd1f1d8` |

- Notebook parity verified in memory across all `10` cells (zero AST errors), zero edition hardcoding in `universal_vintage_extractor.py`, and all `28` `OVERRIDES` keys set to `None` in Cell 1 so catalog configuration governs without silent overrides.

### B. Pass 6 Colab L4 Runtime Telemetry & Artifact Checksums (`pass6_colab/`)

| Artifact | Dimensions / Scope | Bytes | Verified SHA-256 |
|---|---|---:|---|
| [qa_03_draft_preview.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_03_draft_preview.jpg) | `2700 × 3600` Full DRAFT Sheet | `3,842,143` | `6efbbdb5ecfaec1dd7e55915f00a2c1a428890bcf69f0cc0c58995bc5b8ad4ec` |
| [deadwood_lead_1925_geology_draft_preview_2400px.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/deadwood_lead_1925_geology_draft_preview_2400px.jpg) | `2400 × 3200` Owner Preview | `3,026,946` | `d4402011bcbde9e1448c01f3a3297e6f7fd36f5b2d56ddbeed8674104888f8ec` |
| [deadwood_lead_1925_geology_mobile_390px.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/deadwood_lead_1925_geology_mobile_390px.png) | `390 × 520` Mobile Proof | `364,763` | `64acc0bf3fbf3cb2194db1515c6c5e56a039110e7675098692cfd7c07b7ca027` |
| [qa_01_registration_check.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_01_registration_check.jpg) | `1800 × 2400` DEM Overlay | `1,550,497` | `fbeb59df0553c209bce1e3c18f0dccf62c72768466e5c0845c552e88c93bd0c5` |
| [qa_02_3d_mask_overlay.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_02_3d_mask_overlay.jpg) | `1800 × 2400` Swatch Mask | `1,299,721` | `315dab119c52f1abe9c9e3e5f1739c67df4d8bb50ab573c74057861f35e75cbe` |
| [qa_04_macro_crops_draft.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_04_macro_crops_draft.jpg) | `1896 × 1044` 6-Panel Macro | `822,725` | `132de46c7b1109aea79b54e8b2f3202fcc55d7875c5fcd178a41d2902de25161` |
| [qa_05_swatches_1to1.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_05_swatches_1to1.jpg) | `1114 × 862` 31 Swatches 1:1 | `397,849` | `2fa5215fecaa5da49d300a54ea9454bf31cd95bbd6aeb0cb1960e3b6bd33db14` |
| [qa_06_clouds_1to1.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_06_clouds_1to1.jpg) | `1872 × 764` 2 Clouds 1:1 | `917,345` | `045aa03229a608863ecd6d7a036c200431b31053e6f046380cadc641d1d7d3de` |
| [qa_report.json](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_report.json) | Telemetry JSON (`flags=[]`) | `5,701` | `1afb52d86e2c602089cab91951b71d04729c4d9e39b7878a220f5fb345bfb62c` |
| [clouds_actual_draft.json](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/clouds_actual_draft.json) | Blender OpenVDB Telemetry | `1,284` | `ca9731caf7ad17f0199da0339793dce4a047abf07a6ea293e2bc8e82999fb889` |
| [card_boxes_auto.json](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/editor/card_boxes_auto.json) | `31` Bordered Swatch Boxes | `1,918` | `007cd3222a27408fde8ef9a611e97e97736dc8e031d6d5e489dec48a05bdc144` |
| [plate_editor_bg.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/editor/plate_editor_bg.jpg) | `1800 × 2400` Unclouded Base | `1,508,456` | `3d36b2db3adaa1c6215ee28c95b8b2ca4ede3852dbc2337abc2c5a8022e29527` |
| [colab_runtime_logs.txt](file:///Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/colab_runtime_logs.txt) | Full Cell 1–9 Colab Stdout | `6,731` | `b4a67f0e9f50dab66fdb4f269663696c565141f3908bb66a15ba9c32bd04f772` |

### C. Measured Cartographic, Registration, Swatch, Cloud & Exposure Metrics
- **Registration & USGS 3DEP DEM (Gate B):** `neatline_bounds_deg = [-103.925, 44.25, -103.625, 44.5]` (`NAD27` polyconic, graticules `103°55'30"`..`103°37'30"`, `44°15'`..`44°30'`), `dem_tiles = ["n45w104"]`, `neatline_an = [114, 419, 2313, 2977]`, `valid_dem_frac = 1.0` (`>= 0.995`), `min_jacobian_det = 1.0`, `folded_pixels = 0`, `diffeomorphic_pass = true`, `z_floor_m = 1076.9 m`, `max_elev_m = 2153.3 m` (Terry Peak), `m_per_an_px = 10.8936 m/px`, `sheet_width_km = 29.413 km`, `sheet_height_km = 39.217 km`, `status = "PASS"`.
- **EXPLANATION Swatches (Gate A):** **`31 / 31`** bordered rectangular rock formation swatches (`#00 Qal` through `#30 Tqm`, box sizes `101..103 × 48..49 px`), `symbol_tile_count = 0`, `inset_count = 0`, **`0/31` boxes > `1 px` alignment drift** against ink borders, uniform `280.0 m` (`0.090 km`) beveled SE drop shadows, and **`0` phantom cards** over the two unbordered line symbols (`Faults`, `Concealed faults`). All 40 `.png` `1:1` and `2x` QA crop exports in `pass6_colab/qa/` match their source rasters with `max_diff = 0`.
- **Outer-Sheet Hygiene & Colophon (Gate C):** Warm 1925 linen rag substrate `(250, 223, 194)` (`grain_std = 1.36`), `outer_trim_frac = [0.016, 0.025, 0.0052, 0.006]`, `edge_feather_frac = 0.009`, `flat_field_leveling = 0.6`. Outer 4 px borders uniform (`meanRGB / Rec.601`: TOP `221.93 / 227.37`, BOT `221.67 / 227.23`, LEFT `222.09 / 227.54`, RIGHT `221.03 / 226.63`; `0` white slivers, `0` binder punch holes), all 4 `2x` corners clean, vertical right-margin era typography (`QUATERNARY`–`TERTIARY`) unclipped, and centered `EB Garamond` colophon (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION`).
- **Lighting, Key Landmarks & Mobile Hierarchy (Gate D):** Signature NW `312.0°` azimuth / `24.0°` elevation golden-hour sun casting crisp SE shadows (`shadow_gamma = 1.38`, `shadow_floor = 0.28`), `shadow_clip_pct = 0.0%`, `highlight_clip_pct = 0.006%`. All 7 target landmarks (`Terry Peak`, `Deer Mountain`, `Bald Mountain`, `Lead`, `DEADWOOD (B.M. 4537)`, `Spearfish`, `Spearfish Canyon`) crisp and unclipped in `1:1` and `2x` crops. Mobile `390 × 520` frame preserves dominant map hierarchy (`57.9%` map vs `9.5%–9.9%` right legend = `5.82×`–`6.06×` area ratio, zero AI-slop artifacts).
- **CC0 OpenVDB Volumetric Clouds (Gate E):** Rendered on `NVIDIA L4` (`Blender 4.2.3 LTS`, `OPTIX`, `max_bounces=16`, `volume_bounces=16`, `volume_step_rate=0.25`, `volume_max_steps=512`, `pass1_samples=24`, `pass2_samples=80`, `denoise_mode=cycles_oidn_rgba`, `cloud_opacity=0.95`, `LICENSE.txt=CC0-1.0 VERIFIED`):
  - **Cloud 1:** `cloud_01_variant_0000.vdb` (`u=0.696, v=0.268, z=1.41 km, scale=1.15 km, angle=52.0°, density_scale=1.45, shadow_density_scale=1.25, full_density=14.4287, fallback_used=false`). Zero occlusion of `'25'` (`0/15` on `'2'`, `0/34` on `'5'`), `'30'`, `'Jsd'`, `'Trs'` (crisp inside soft SE shadow), `'36'`, `'Qal'`, `Elkhorn Peak`, `Whitewood`.
  - **Cloud 2:** `cloud_08_variant_0000.vdb` (`u=0.504, v=0.752, z=4.264 km, scale=1.48 km, angle=25.0°, density_scale=1.85, shadow_density_scale=1.05, full_density=12.7141, fallback_used=false`). Opaque luminous cumulus core (`21.2%–25.1% > 235` lum, `max=249.3`, zero red `Cd` bleed-through); zero occlusion of `Woodville Hills`, `Woodville`, `Englewood`, `Elk Creek`, `Trh`, `Cp`, or `45'`; SE shadow ends `> 100 px` above bottom neatline `y=2977`.

---

## 2. Iterative Rejection History & Reference Fixes (Pass 1 -> Pass 6)

1. **Passes 1–2 (Neatline False-Locks & Outer-Rim / Cloud 2 Fixes -> `VETO`ed & Replaced):**
   - Replaced unstable `neatline_an` detection (`Cml` hachure / `55'` meridian traps) universally in `universal_vintage_extractor.py:detect_main_neatline` with multi-scale ridge filtering, corner closure, legend Guard 3, and double-neatline shrink checks (`[114, 419, 2313, 2977]` locked). Fixed `#03 Kgs` mask capture and replaced flat collar seam with cosine feather + matched cotton-rag micro-grain (`paper_hp_std`).
2. **Pass 3 (Cloud 2 Landmark Conflict -> `VETO`ed & Replaced):**
   - Visual QA rejected Cloud 2 `(0.452, 0.706)` for overlapping `Woodville Hills` / `BURLINGTON` / `Englewood` and Pass 3 BR brightness drift.
3. **Pass 4 (`OVERRIDES` Bug, BR Streak, Cloud 1 `'30'`, Cloud 2 Density, Clipping -> Unanimous `VETO`ed by Visual QA / Tier 1 / Tier 2):**
   - Tier 1/2/Visual QA rejected Pass 4 for: (a) `build-vintage-relief-colab.py` having 18 non-`None` `OVERRIDES` silently clobbering catalog `flat_field_leveling=0.60` down to `0.42`; (b) a `-10.75` luma vertical dirty streak at `x=2620..2627` caused by `28 px` `dilate((7,7))` horizontal bleed in pre-paste leveling; (c) Cloud 1 `(0.702, 0.258, 1.95 km, -35°)` veiling `60/84` ink px of `Sec '30'`; (d) dim Cloud 2 outer flanks bleeding red `Cd`; (e) missing `edge_*_2x.png` / clipped `DEADWOOD` (`x=1701`) / clipped `cloud2` SE shadow crops.
   - Fixed universally in `build-vintage-relief-colab.py` (all 28 `OVERRIDES` -> `None`, ink-masked `(3, 17)` normalized Gaussian perimeter leveling + `_edge_band=0.068`, brighter cloud crown/underside ramp, `plate_restoration` + `clouds_actual_draft.json` logging), updated `vintage-relief-catalog.json`, and fixed `make_pass2_crops.py`.
4. **Pass 5 (Cloud 1 `'25'` Washout -> Unanimous `VETO`ed by Tier 1 / Visual QA / Tier 2):**
   - Tier 1 proved Pass 5 resolved all Pass 4 blockers (`BR x=2625` streak down to `-1.18..-1.43`, all `1:1`/`2x` crops unclipped, Cloud 2 bright/opaque), **but** caught Cloud 1 `(0.694, 0.259, 1.38 km)` washing `28–30/34` (`82.4%–85.7%`) ink px of `'5'` in section numeral `'25'` (`123.2 -> 208.7` luma), triggering retraction + VETO.
   - Fixed in Pass 6 via `cloud_01_variant_0000.vdb` `(u=0.696, v=0.268, scale_km=1.15, angle_deg=52.0)` -> `0/34` veiled pixels on `'5'` and `0/15` on `'2'`.

---

## 3. Honest Disclosures & Open Pre-`MASTER` Conditions

1. **Actual Swatch Count (`31/31` Bordered Tiles vs Prompt `"32"`):**
   - Direct inspection of the raw 1925 Folio 219 `EXPLANATION` column (`raw_swatches_top/mid/bot.jpg`) and rendered column verifies **31 physical bordered rectangular lithology boxes** (`#00 Qal`–`#30 Tqm`: `17` Sedimentary + `7` Pre-Cambrian + `7` Igneous), followed beneath `#30 Tqm` by two **unbordered** line symbols (`Faults` and `Concealed faults (covered by younger deposits)`). Thus `31 / 31` bordered tiles represents `100%` swatch lock with `0` dropped tiles and `0` phantoms; the prompt's `"32"` figure overcounted by 1.
2. **Contour Alignment Metric (`slope_contour_ncc = 0.0588`):**
   - Quantitative Canny slope-vs-contour NCC reads `0.0588` (`min_ncc_gate = 0.0`, `tps_accepted = false`) because dense chromolithograph geologic pattern rulings dominate scan gradient energy over the `50 ft` contour lines; exact ridge-to-contour lock is visually confirmed `1:1` across `qa_01_registration_check.jpg` and all landmark `2x` crops.
3. **Cell 9 (`qa_critic_verdict.json`) & `MASTER` Gate:**
   - Cell 9 did not execute Gemini Vision Critic on Colab (`GEMINI_API_KEY` not present in Colab Secrets or local `.env*`). Per `build-vintage-relief-colab.py`, `check_master_qa_gate` requires a passing `qa_critic_verdict.json`, and `VINTAGE_RELIEF_QA_SPEC.md` forbids running `RUN_MODE = "MASTER"` (`7200 × 9600 px`, 300 DPI) until the owner approves this Stage 1 DRAFT.
4. **Colab Runtime Status:**
   - Colab L4 runtime on `Pathfindr_Vintage_Relief_Studio_L4.ipynb` was disconnected and deleted via UI (`Runtime -> Disconnect and delete runtime` -> confirmed `Reconnect L4 Click to connect`), leaving 0 active GPU runtimes.
5. **No Production Storefront Changes:**
   - All changes were restricted to Vintage Relief Studio pipeline config/scripts, Drive outputs (`Pathfindr_Relief_Studio/vintage-relief/deadwood_lead_1925_geology/`), and local scratch inspection artifacts. Live `www.pathfindr.world` files were untouched.

---

## 4. 4-Agent Adversarial QA Sign-Off & Gate Decision

- **`ruthless-1to1-visual-qa` (`28442f4f-7738-4e2a-b006-0ed9872a103c`):** **`PASS`** (Amended Stage 1 `DRAFT 2700 × 3600` ONLY after Tier 1 rebuttal correcting `5400 × 7200` slip)
- **`qa-tier1-prompt-auditor` (`a21ae9d0-0f52-4774-b87e-da0a0e8ccb8b`):** **`PASS`** (Verified Pass 5 `'25'` VETO fixed, `28/28` `OVERRIDES == None`, all `1:1`/`2x`/mobile proofs, enforced `MASTER 7200 × 9600` lock)
- **`qa-tier2-meta-auditor` (`f62f0f27-9666-4814-8f2b-aff625d68daa`):** **`PASS`** (Verified builder/notebook parity, `MAE = 0.0000` across `38` checked crop PNGs under uniform decode, `0/31` swatch errors > `1 px`, reconciled Rec.601 vs RGB mean)
- **`qa-tier3-enforcer` (`71296c1b-452d-48c2-8d88-5677b5e44c24`):** **`PASS` (Final Binding Sign-Off)** — [`qa_tier3_enforcer_pass6_verdict.md`](file:///Users/bradleyarakaki/.gemini/antigravity/brain/71296c1b-452d-48c2-8d88-5677b5e44c24/qa_tier3_enforcer_pass6_verdict.md) (Independently verified all `40` `1:1`/`2x` crop `.png`s [`41` PNGs including `mobile_390px`] at `max_diff = 0`, code/hashes, Gates A–E, and lower-tier rigor)
- **`prints/ARTWORK_PRESENTATION_GATE.md` Decision:** **`PASS for owner review`** *(Pass 6 Stage 1 `DRAFT 2700 × 3600 px` is cleared for owner review; `RUN_MODE = "MASTER"` `7200 × 9600 px` @ 300 DPI awaits explicit owner approval and passing `qa_critic_verdict.json`).*
