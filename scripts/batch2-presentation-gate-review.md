# Pathfindr Vintage Relief Studio — Batch 2 Artwork Presentation Gate Review

**Date:** 2026-12-12
**Scope:** Batch 2 National Parks DRAFT Renders (`2700×3600 px`, 3:4 portrait print aspect) + Embedded Cumulus Cycles Shader Proof + Glacier 1959 Azimuth Sweep
**Gate Standard:** `prints/ARTWORK_PRESENTATION_GATE.md` (fail-closed) + Ruthless 1:1 Pixel Visual QA (`Pass 1` -> VETO fixes -> `Pass 2`) + 3-Tier Adversarial QA Oversight (`AGENTS.md`)

---

## 1. Exact Measured Outputs & Source Provenance

| Edition ID | Original Source (USGS) | Render Size | File Bytes | Preview SHA-256 (prefix) | DEM Cov | `detJ` / Folded | Swatches 3D | Sun Az | Clouds | Exposure Clip (Shadow / Hi) | Cell 8 `automated_status` & Flags (Exact) | Draft Gate Status |
|---|---|---:|---:|---|---:|---|---:|---:|---|---|---|---:|
| `glacier_1959_geology` | USGS PP 296 Plate 1 (1959, Ross) | `2700×3600` | `2,808,259` | `6f643c2b0cb28884` | 99.83% | `1.00 / 0` | `17 / 17` | `240.0°` | OFF (`0%`) | `0.022% / 0.000%` | `NEEDS_TUNING` (`['LOW_LAKE_IOU']` — cyan geologic/glacier fill vs flat-lake heuristic; polyconic neatline verified 1:1) | **CONDITIONAL PASS (DRAFT)** |
| `yellowstone_1896_canyon` | USGS Folio 30 Canyon Sheet (1896, Hague et al.) | `2700×3600` | `3,286,223` | `1cedf91a85998646` | 100.00% | `1.00 / 0` | `21 / 21` | `312.0°` | OFF (`0%`) | `0.000% / 0.000%` | `READY_FOR_VISION_CRITIC` (`[]`) | **CONDITIONAL PASS (DRAFT)** |
| `mt_rainier_1924_topo` | USGS 1:125k Topo GeoTIFF (1924, McKinley & Chenoweth) | `2700×3600` | `4,509,286` | `04ac072d98758962` | 100.00% | `1.00 / 0` | `0 / 0` | `312.0°` | OFF (`0%`) | `0.505% / 0.302%` | `NEEDS_TUNING` (`['LOW_LAKE_IOU']` — blue glacier ice vs flat-lake heuristic; native USGS GeoTIFF CRS `0.0 px` grid) | **PASS (Pass 2)** |
| `grand_canyon_1903_bright_angel` | USGS Bright Angel Quadrangle GeoTIFF (1903, Matthes) | `2700×3600` | `3,018,907` | `7a5c591012a18063` | 100.00% | `1.00 / 0` | `0 / 0` | `312.0°` | OFF (`0%`) | `0.156% / 0.628%` | `READY_FOR_VISION_CRITIC` (`[]`) | **PASS** |

- **Embedded Cumulus Volumetric Shader Proof (`cumulus_embedded_1to1.png`):** `900×700 px`, `111,929 bytes`, SHA-256 `3a4d8a1d1f330173` — rendered directly from the **100% unmodified embedded `BLENDER_CYCLES_SCRIPT`** in `scripts/build-vintage-relief-colab.py` (Pass 1 terrain/shadow = `24` samples, Pass 2 clouds RGBA = `48` samples; isotropic `scale_km=5.2` preserving natural 18-turret `1:0.552:0.336` cumulus aspect ratio without double-squashing Z; `max_bounces=16`, `volume_bounces=16`, `mball_data.resolution=0.035`, `noise_scale=7.4`, `Detail=12.0`, `Roughness=0.66`, `Distortion=0.25`, `target_tau=28.0` calibrated to `0.80*s_km` cloud thickness). Standalone proof `cumulus_v3_1to1.png` (`900×700 px`, `636,129 bytes`, SHA-256 `d424b9d3c203ff91`) also verified. Clouds remain **OFF (`0%`)** on all 4 Batch 2 inland National Park plates.
- **Glacier Azimuth Bake-Off Proofs:** `batch2_final/glacier/qa/glacier_azimuth_compare_full.jpg` and `batch2_final/glacier/qa/glacier_azimuth_compare_1to1.jpg` (comparing `255°` W, `240°` WSW, and `225°` SW rendered on Colab GPU).
- **Synced Canonical Source Files (Local + Google Drive):**
  - `scripts/lib/universal_vintage_extractor.py` (`318,521 bytes`, SHA-256 `c1b152411e40598f`, Drive ID `1EgrPaOxqyzB5WrU4cdVM5SKxizX9h7h5`)
  - `scripts/build-vintage-relief-colab.py` (isotropic embedded Cumulus v3 shader, Stage 5 rebuilt `tile_mask`/`mask_stats`/fallback `image_size`, Mode B & azimuth-aware Cell 8/9, Mode A `USE_SAM2 = True` default)
  - `scripts/qa_vintage_relief_critic.py` (local CLI synced to Mode B inland + dynamic `sun_azimuth_deg` shadow-direction criteria)
  - `scripts/vintage-relief-catalog.json`
  - `scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb` (AST-verified, `311,366 bytes`, SHA-256 `bc566ee518a61ed8`, Drive ID `1tLSI4GYUNL9QDbpratvBReeyJxn1ExuU`)

---

## 2. Reference Comparison & Rejected Alternatives

1. **Glacier 1959 Rock Swatch Detection (`Qal`, `Qls`, `pCm/pCca`, `pCp`, `pCs`, `pCmg`):**
   - *Rejected Prior Pipeline:* Filled-blob bounding boxes without outer 4-sided black-ink border snapping caused split/partial-fill swatches (`pCm/pCca`, `pCp`, `pCs`, `pCmg`) to shift/break, `pCp` to reclassify out of `rock_swatches`, and `not_red_stamp` to drop Starvation Ridge's coral-red `QToa` terrain while creating a phantom card on Kishnena Creek.
   - *Implemented Universal Fix:* `_snap_box_to_4side_ink_border(...)` using local paper `p88`, 3 px perpendicular hairline min-filter, `p85` line continuity, quarter-end corner continuity, exterior paper-side gates, and width/height collapse guards, plus local red-density check (`red_dens < 0.35`) in `extract_inland_terrain_mask`.
   - *1:1 & 2× Verification:* All `17/17` Glacier swatches and `21/21` Yellowstone swatches align `≤ 1 px` to all 4 black ink borders with zero dropped, shifted, or phantom cards.

2. **Glacier 1959 Sun Azimuth Sweep (Perpendicular to NW–SE Mountain Spine):**
   - *Rejected Alternatives:* `312°` NW (parallel to NW–SE spine), `255°` W (shallower cross-valley contrast), `225°` SW (flatter N–S tributary separation).
   - *Selected Winner:* **`240.0°` (WSW–SW)** — perpendicular to the NW–SE Livingston/Lewis spine; strongest cross-valley relief with zero relief inversion and `0.022%` shadow clip. Both Cell 8/9 and `scripts/qa_vintage_relief_critic.py` now dynamically adapt to configured `sun_azimuth_deg` and Mode B inland plates.

3. **Volumetric Cloud Shader Replacement:**
   - *Rejected Prior Iterations:* (a) old 6-ellipsoid Gaussian `SPHERICAL` fog (`target_tau=2.2`); (b) first embedded draft caught by Tier 1 (`max_bounces=4`, `0.16` coarse metaball voxels, `1.85` unscaled unit noise); (c) second embedded draft caught by Tier 2 (non-uniform `(rx, ry, rz)` double-squashing Z by `3.03×` and tearing a lower-left pinhole).
   - *Implemented & Verified Embedded Replacement:* Isotropic `co.scale = (s_km, s_km, s_km)` preserving exact 18-turret cauliflower proportions (`resolution=0.035`), `max_bounces=16`, `volume_bounces=16`, `noise_scale=6.8..8.2`, `Detail=12.0`, `Roughness=0.66`, `Distortion=0.25`, `vol_density = tau / max(0.35, 0.80 * s_km)`. Verified via `cumulus_embedded_1to1.png` (`3a4d8a1d1f330173`).
   - *Batch 2 Decision:* Verified `volumetric_clouds: false` (`0%` haze/clouds) on all 4 Batch 2 inland National Park plates.

4. **Ruthless Visual QA Pass 1 Hard VETOs Caught & Resolved Before Presentation:**
   - **Yellowstone 1896 Pass 1 VETO (`Y-1`, `Y-2`) — REJECTED & RE-RENDERED:** Pass 1 caught a `10–12 px` jagged bright-white scanner sliver on the right outer edge, a harsh dark scan-edge border box, and 2 left-margin binder punch holes. Fixed universally via Stage 3 `outer_trim_frac=[0.030, 0.024, 0.024, 0.024]` + cosine-eased `edge_feather_frac=0.018` + `min_ncc_gate=0.15`, re-rendered on Colab GPU, and verified in Pass 2 (`0 px` white sliver, `0` punch holes, all `21/21` swatches `≤ 1 px`).
   - **Mt. Rainier 1924 Pass 1 VETO (`R-1`) — REJECTED & RE-RENDERED:** Pass 1 caught a harsh vertical 3D-to-2D cutoff seam at `x=2309` slicing the eastern Cascade Crest contoured bulge in half. Fixed universally in `extract_inland_terrain_mask` for non-solid-geologic topo sheets (`sepia_contour & ~is_red_ink` breakout lobes `0.45%..12%` of neatline), re-rendered on Colab GPU, and verified **HARD PASS** in Pass 2 (seamless 3D relief across `x=2309`, 100% flat margin highway/township labels).

---

## 3. Honest Open Items & DRAFT -> MASTER Refinement Notes (Disclosed Explicitly)

- **Current Status:** All 4 Batch 2 plates are **DRAFT (`2700×3600 px`)** previews only; `RUN_MODE = "MASTER"` (`7200×9600 px`, 300 DPI) has **not** yet been rendered and awaits owner approval.
- **Disclosed DRAFT Visual Edge Notes (caught by Tier 2 1:1 audit, worth owner call before MASTER 300 DPI):**
  1. **Glacier 1959 (`6f643c2b0cb28884`):** (a) `5–10 px` dark scalloped shadow along the northern US–Canada boundary ticks (`R. 22 W.`..`R. 14 W.`) from the ENE `-12%` letterpress edge shadow; (b) subtle visible two-tone outer sheet-to-matte feather step (`edge_feather_frac=0.006`). Also note the local `glacier/qa/qa_report.json` was generated before our Cell 8 signature patch (future runs emit the updated WSW `240°` signature).
  2. **Yellowstone 1896 (`1cedf91a85998646`):** All scanner slivers (`Y-1`) and punch holes (`Y-2`) are gone, though a soft `~45–60 px` warm dark-tan archival folio margin vignette halo remains naturally visible around all 4 outer edges inside the cosine feather (`ys_p2_outer_*_1to1.png`).
  3. **Grand Canyon 1903 (`7a5c591012a18063`):** Tiny `~35×15 px` SE contour overrun below `y=3046` stays cleanly flat over the datum text.
- **Colab Cell 9 Status:** Colab Cell 9 (`qa_critic_verdict.json`) has not been executed on Colab (`GEMINI_API_KEY` not set in Colab Secrets); both Cell 9 and `scripts/qa_vintage_relief_critic.py` are now synced for Mode B inland + dynamic azimuths, and visual sign-off for this DRAFT batch was enforced via Ruthless 1:1 Pixel Visual QA + 3-tier adversarial QA.
- **No Production Print-Shop Deploy Performed:** Changes are confined to Vintage Relief Studio pipeline scripts and Google Drive outputs (`Pathfindr_Relief_Studio/vintage-relief/`). Live `www.pathfindr.world` files were untouched.

---

## 4. Gate Decision & Typography Provenance

- **Typography Provenance:** Original archival USGS engraved/chromolitho lettering preserved intact inside the plate; discreet `EB Garamond` archival colophon (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION`) tucked outside the bottom neatline (no Matplotlib default font or DejaVu Sans).
- **Ruthless 1:1 Visual QA (`ruthless-1to1-visual-qa`):** **PASS (4/4, Pass 2)** — `scratch/batch2_final/visual_qa_1to1_report.md`
- **QA Tier 1 (`qa-tier1-prompt-auditor`):** **PASS (Pass 2)** — `scratch/batch2_final/qa_tier1_report.md`
- **QA Tier 2 (`qa-tier2-meta-auditor`):** **PASS (Pass 2)** — `scratch/batch2_final/qa_tier2_report.md`
- **QA Tier 3 (`qa-tier3-enforcer`):** **PASS (Final Binding Sign-Off)** — `scratch/batch2_final/qa_tier3_verdict.md`
- **`prints/ARTWORK_PRESENTATION_GATE.md` Decision:** **`PASS for owner review`** *(Batch 2 DRAFT `2700×3600 px` proofs cleared for owner presentation; `RUN_MODE = "MASTER"` 300 DPI awaits owner approval and decision on the two disclosed Glacier/Yellowstone outer-edge notes above).*
