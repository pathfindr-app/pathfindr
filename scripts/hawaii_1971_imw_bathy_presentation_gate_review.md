# Presentation Gate Review — `hawaii_1971_imw_bathy`

- **Edition:** `hawaii_1971_imw_bathy` — *Hawaii — International Map of the World 1:1,000,000 (USGS 1971, Sheet NE/NF-4, 5\*)*
- **Review Date:** 2026-12-13
- **Workflow Stage:** Self-Contained Blender Studio `.blend` Handoff (per owner Blender handoff workflow)
- **Decision:** **PASS — Ready for Owner Blender Fine-Tuning & Final Render**

## 1. Deliverables & Clickable Links
- **Blender Studio `.blend` (74 MB, packed vintage texture + live Geometry Nodes relief rig + `Carto_3D_Cards` + lighting rig):**
  `https://drive.google.com/file/d/1Ib2kNaBJA9HzH7O8he4qcC8nwQaB0arv/view` (in `MyDrive/Pathfindr_Relief_Studio/Blender_Studio/` — `https://drive.google.com/drive/folders/167DFhubVrzoN6_EmT2XCH9fVeBvtG9Dr`)
- **Verified Blender Metal Preview Render (`1200 × 900`, straight from `.blend`):**
  `https://drive.google.com/file/d/1hGvL9JhJ4B99NPLuc6mIGXlxa7phsOI_/view`
- **Colab Pass 2 QA Proofs (`hawaii_1971_imw_bathy/qa/`):**
  - `qa_01_registration_check.jpg`: `https://drive.google.com/file/d/1aZ5L1pjPah0ZBhaeQcfCa1mGXEI5eEqz/view`
  - `qa_03_draft_preview.jpg`: `https://drive.google.com/file/d/1YTw5dD03IafQHmqVLURCWZQfN8jqd1io/view`
  - `qa_04_macro_crops_draft.jpg`: `https://drive.google.com/file/d/1ZRUHQtJKLZik1fv4jeI1T6VhP_Llqebo/view`
  - `qa_05_swatches_1to1.jpg`: `https://drive.google.com/file/d/1cxeQrvTL5dqS_blVCpGsHDEKdlVpY95W/view`

## 2. Quantitative Measurements & Source Verification
- **Archival Scan:** Exact 1971 USGS IMW Sheet NE/NF-4, 5\* (`5000 × 4344 px`, UT Austin Perry-Castañeda Library `txu-oclc-6654394-ne-nf-4.jpg`, Drive ID `1XGvVJGU2wdM-8EPkMfRfRGwwb8Ge6cGp`).
- **Elevation & Bathymetry Fusion:**
  - **Main Map (`3600 × 2515` analysis grid):** NOAA ETOPO 2022 15-arcsec global relief (`100.0%` coverage) + UH SOEST HMRG 50m MHI Multibeam Bathymetry/Topography NetCDF (`hmrg_mhi_200m_bathytopo.nc`, native float32 `2301 × 3301`, `-6085m..+4194m`, fused across `74.6%` of grid) + 12 USGS 3DEP 1/3-arcsec (~10m) land tiles (`3.86%` land pixels upgraded, peak `4172m`).
  - **1:10M NWHI Inset (`2200 × 1058` grid):** 8 NOAA ETOPO 2022 15-arcsec tiles including Date-Line wrap (`N30E165` shifted `-360°`), `700,363 px`, `z = [-6678m, 4017m]`.
- **Geospatial Registration & Deformation Audit:**
  - Datum: Old Hawaiian Datum (`EPSG:4135`, Clarke 1866), eliminating ~2.4 px (~360m) datum shift across all 8 Main Hawaiian Islands.
  - Main Map LCC (`lat_1=19.333333, lat_2=21.666667, lat_0=20.5, lon_0=-157.5`): `cov = 100.0%`, `min_jacobian_det = 1.00`, `folded_pixels = 0`, `Status = PASS`, curved LCC neatline (`4,528,580 px`).
  - 1:10M NWHI Inset LCC (`lat_1=20, lat_2=28, lat_0=24, lon_0=-166`): 15-point graticule fit `RMS = 0.99 px` (max `1.36 px`).
- **3D Legend Elements (`stepped_tint_bars`):**
  - `HYPSOMETRIC TINTS`: `10/10` ascending positive 3D staircase prisms (`+0.30..+3.60 km`, live `Cards Height` slider compatible, locked `<= 1 px` on all 4 black ink borders).
  - `BATHYMETRIC TINTS`: `5/5` descending carved negative cavities (`-0.45..-3.80 km`, recessed into terrain mesh with progressive interior rim shadows).
- **Blend Geometry:** `1800 × 1350` mesh (`77.4 MB` / `74 MiB` packed `.blend`), `eval_peak_Z = 54.41 km` (`exag = 11.5x`), `cards = 10`, `clouds = 0` (`volumetric_clouds: false`).

## 3. Reference Comparison & Visual Inspection (`hawaii_1971_imw_bathy_preview.png` + 1:1/2x Crops)
Compared directly against the owner's uploaded reference (`media_1797189655079_c38794a7.jpg`):
- **Sea-Level-Zero Topo-Bathy Framing:** Recessed ocean basin sits cleanly beneath the `z = 0` paper plane with crisp curved LCC drop shadow along top/left neatline edges, while all 8 Main Hawaiian Islands rise out of the seafloor with accurate submarine flanks, Penguin Bank, Alenuihaha Channel, and fracture zones.
- **1:10M NWHI Inset:** `Kure I.` and `Midway Is` are bright and sunlit with crisp seamount shadows; `HAWAII SCALE 1:10,000,000` title block sits in a calm recessed clearing with zero blocky shadow.
- **Stepped Hypsometric & Bathymetric Tint Bars:** 10 ascending prisms cast a tapered SE staircase shadow; 5 descending cavities cast progressively deeper interior rim shadows; all black ink rules locked `<= 1 px`.
- **Healed Collar & Margins:** Bottom-left UT Austin PCL library sticker, `E/NF 4/5` sharpie mark, and purple `AUG 20 1985` stamp are `100.0%` removed with zero remnants and zero overlap with `REFERENCE / LÉGENDE`; clean paper margin preserved below `FOR SALE BY U.S. GEOLOGICAL SURVEY`.

## 4. Rejected Alternatives & Fixes Applied
1. **Rejected Pass 0 (ERDDAP `.geotif` bathy):** Returned 8-bit RGB (`0..254`) instead of float32 meters -> replaced with native float32 NetCDF (`.nc`) + fail-closed 8-bit/range guard.
2. **Rejected Pass 1 (auto white trim + raw swatch rail snap + unhealed collar):** Auto-trim clipped footer margin; tinted bars pulled vertical rail snap inward; UT Austin library stamps remained -> replaced with `skip_white_auto_trim: true`, `outer_trim_frac`, neutral-black-ink rail snapping, and `collar_heal_boxes`.
3. **Rejected Pass 2 (deep `-12.9 km` inset recess + `y1=0.999` collar heal):** Deep inset rim shaded `Kure I.`/`Midway Is` and cast a blocky shadow near the inset title; 4px ghost persisted at bottom-left -> fixed via `inset_max_recess_km: 6.2`, recessed calm title clearing, and `y1=1.000` collar heal, all verified clean in the final `.blend` preview render.
