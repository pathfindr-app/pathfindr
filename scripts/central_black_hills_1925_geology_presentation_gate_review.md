# Presentation Gate Review — `central_black_hills_1925_geology` (Stage 1 DRAFT ONLY)

**Target Resort / Pitch:** Black Hills regional lodges, Deadwood/Lead ski lodges, Custer & Spearfish hospitality (South Dakota)  
**Edition ID:** `central_black_hills_1925_geology`  
**USGS Source Plate:** U.S. Geological Survey — Geologic Atlas of the United States, Folio 219 (1925, N. H. Darton & Sidney Paige) — *Central Black Hills Region, South Dakota and Wyoming — Areal Geology* (1:125,000)  
**Direct Ungated PDF URL:** `https://pubs.usgs.gov/gf/219/quad-1_area.pdf` (`31.667 x 40.000 in`, native `9,500 x 12,000 px`, `114 MP` portrait, `16,552,542 B`, SHA-256 `eb50fad33814b50a5e866da86e109c4f7d0395e5fac4eb2b98096e1771e334c7`, warm 1925 rag paper, **43** physical bordered right-hand `EXPLANATION` rock swatches `#00 Qal`–`#42 Tqm`)  
**Run Stage & Format:** **Stage 1 `DRAFT` ONLY** (`2,700 x 3,600 px` portrait, `7,200 x 9,600 px` 3:4 Prodigi master target; **`RUN_MODE = "MASTER"` NOT run — hard-blocked until explicit owner DRAFT approval + `GEMINI_API_KEY` Cell 9 Vision Critic PASS verdict**)  
**Final Adversarial Gate Verdict:** **PASS for Stage 1 DRAFT owner review** (Cleared after Pass 5 universal extractor fixes, hygiene/provenance closures, and full 4-Agent Adversarial QA Smackdown: `ruthless-1to1-visual-qa` -> `qa-tier1-prompt-auditor` -> `qa-tier2-meta-auditor` -> `qa-tier3-enforcer`)

---

## 1. Authoritative Build, Pipeline & Artifact Integrity

### Repo & Colab Sync (`AGY_ACCOUNT=pathfindr.game@gmail.com`)

| Artifact / File | Location / Drive ID | Size (Bytes) | SHA-256 |
|---|---|---:|---|
| Catalog Specification | [scripts/vintage-relief-catalog.json](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/vintage-relief-catalog.json) | 57,555 | `e5d40303e522ece3a20591255473e3c9f4d3024db43e5840491d8c7b2916b46b` |
| Universal Extractor | [scripts/lib/universal_vintage_extractor.py](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/lib/universal_vintage_extractor.py) (Drive `1EgrPaOxqyzB5WrU4cdVM5SKxizX9h7h5`) | 360,751 | `ddd5baa4825debeba9be9d25b54dcc704f0f10cfbc3ae6b7acfd38eefb0b10bf` |
| Colab Notebook Builder *(incl. Cell 8 stale-cloud unlink `L4978–L4984` + Cell 9 `volumetric_clouds` guard `L5282–L5283`)* | [scripts/build-vintage-relief-colab.py](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/build-vintage-relief-colab.py) | 308,433 | `faf0fc2ec7117871d8790925659d8fe82f93eb3a9a20d9a45c4d2dde13f41264` |
| Local Vision Critic CLI *(incl. `volumetric_clouds` attachment guard)* | [scripts/qa_vintage_relief_critic.py](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/qa_vintage_relief_critic.py) | 20,570 | `e6768727669c49a36ca63ea4ef66226a6fb4c2d76b71d1b02b1793a9e2ce57b9` |
| Dedicated Black Hills Colab Studio `.ipynb` *(archived & Drive-synced post-Cell-8/9 guard)* | [scripts/colab/Pathfindr_Central_Black_Hills_1925_G4.ipynb](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/colab/Pathfindr_Central_Black_Hills_1925_G4.ipynb) (Drive `1QLhkoNcygAB4_S4O-anz_V0VAMWTd7W3`) | 406,107 | `7daf7a710b39fa88b748ac82741d9abe8a555fc343d295b2c1a1af1bfa303a18` |
| Ungated Source PDF (`quad-1_area.pdf`) | [quad-1_area.pdf](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/quad-1_area.pdf) (Drive cache `central_black_hills_1925_gf219_quad1_area.pdf`) | 16,552,542 | `eb50fad33814b50a5e866da86e109c4f7d0395e5fac4eb2b98096e1771e334c7` |

> **Notebook Provenance Note:** Pass 5 executed from dedicated `Pathfindr_Central_Black_Hills_1925_G4.ipynb` (Drive `1QLhkoNcygAB4_S4O-anz_V0VAMWTd7W3`; pre-run SHA-256 `335b0fafe3b18dfdd7055a1b67087c0aa761aebf7068e36fd223b2127c6265ad`, `432,460 B`; `ACTIVE_EDITIONS = ["central_black_hills_1925_geology"]`, `RUN_MODE = "DRAFT"`, `28/28 OVERRIDES = None`, `16/16 EDITION_OVERRIDES = {}`) so concurrent sibling work on shared `scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb` (`ACTIVE_EDITIONS = ["hawaii_1971_imw_bathy"]`) could not collide. Following Tier 2/Tier 3 review, the Cell 8 stale-cloud unlink and Cell 9 `volumetric_clouds` guard were patched into `build-vintage-relief-colab.py`, `qa_vintage_relief_critic.py`, and `Pathfindr_Central_Black_Hills_1925_G4.ipynb` (synced to Drive `1QLhkoNcygAB4_S4O-anz_V0VAMWTd7W3` and archived in `scripts/colab/`).

### Pass 5 Colab Runtime Outputs (Drive `central_black_hills_1925_geology`: `1ssULgLXNWaBOHn93Gwatrs3uVJ_z2cYF`, `qa/`: `1_DpmIoyiMm6wUXZsPAd6gCc_hcj-00H6`, `editor/`: `1QISJGvKUlimG7uJwFeGlL_UdA3qa7Inf`)

- `RUN_MODE = "DRAFT"`, `ACTIVE_EDITIONS = ["central_black_hills_1925_geology"]`, `volumetric_clouds = false`, `cloud_count = 0`, `cloud_specs = []` (per owner's 2026-12-13 Gate E directive disabling volumetric clouds on all maps going forward).
- `28 / 28` Cell 1 `OVERRIDES` keys = `None`, `EDITION_OVERRIDES["central_black_hills_1925_geology"] = {}`.
- **Executed GPU Hardware (Sanctioned L4 Fallback — NOT G4 Blackwell):** Although `Pathfindr_Central_Black_Hills_1925_G4.ipynb` requests `"gpuType": "G4"` in notebook metadata, G4 capacity was unavailable and Pass 5 ran end-to-end on sanctioned **`NVIDIA L4, 23034 MiB`** (Ada RT cores; directly verified in `colab_runtime_logs.txt` lines 16–17) with **`Blender 4.5.17 LTS`** (`hash 2f5ec98689b8`, **`OPTIX`** backend). Cycles timings: `flat_paper_ref` `00:02.43`, `Pass 1` `00:18.10`, `Card-only pass` `00:16.43`. Runtime cleanly disconnected and deleted at `2026-12-13T20:55Z` (`Reconnect L4 High-RAM` verified).
- Stale Pass 4 `qa_06_clouds_1to1.jpg` (`120oeqXNLFar_S8Yr_WZs8fgnfPC_TliW`) trashed from Drive `qa/`; refreshed [_ls_qa.json](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/_ls_qa.json) (`1,444 B`, SHA-256 `ef9481b329ac20a6b90aa611f7d4e63147ecea268bae3fa4ce1b40786d13a653`) confirms only the 9 fresh Pass 5 files (`2026-12-13T20:53:01Z – 20:53:58Z`) remain in Drive `qa/`. Mismatched earlier screenshot `colab_pass5_cell2.png` removed.
- Verbatim Cell 1–9 telemetry + disconnect proof saved at [colab_runtime_logs.txt](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/colab_runtime_logs.txt) (`6,790 B`, SHA-256 `4bcdc593e47de47f70e66928935534cff6cf83e253a8d155b2ac54ed57617f2d`); quantitative metrics at [qa_metrics_summary.json](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_metrics_summary.json).
- Local verified preview & 23 lossless PNG crop pack: [qa_03_draft_preview.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_03_draft_preview.jpg), [mobile_390px_preview.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/mobile_390px_preview.png), and [qa_crops_pack/](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/) (`pack_sha256.json` verified `23/23`).

| Pass 5 Artifact | Size (Bytes) | SHA-256 |
|---|---:|---|
| `qa_01_registration_check.jpg` | 1,771,011 | `2cb152228df148e7af2c2f1f18adedf564f777c3f5b65fdd854a633257c0f819` |
| `qa_02_3d_mask_overlay.jpg` | 1,431,657 | `ee7bc0dbd0f3255f4157edee77c5ed162c832e736797890fcf950aab8bf4e8e4` |
| `qa_03_draft_preview.jpg` (`2,700 x 3,600`) | 4,505,841 | `99b1a7f9c26ee6c892401360af37776b53cdd8183942d5e2754914e5394e639e` |
| `qa_04_macro_crops_draft.jpg` | 858,075 | `08946dd5cacad7e858494e31c7679aaa00c8ecd91e3800148fccba11498f8447` |
| `qa_04_macro_crops.jpg` *(byte-identical to `_draft`)* | 858,075 | `08946dd5cacad7e858494e31c7679aaa00c8ecd91e3800148fccba11498f8447` |
| `qa_05_swatches_1to1.jpg` | 426,655 | `4d026584d3f1a08d99ecbcf33730e1b4548c62cbfd993a5e7657a2989c6b2d92` |
| `qa_07_edges_and_collars_1to1.jpg` | 629,572 | `e0871ff9e3dd656cb0e3de3216be46b34044e37213eca8314d986cf52afab48e` |
| `central_black_hills_1925_geology_draft_preview_2400px.jpg` | 3,489,788 | `1a93ffc4f9ebba2c63cb30abd83df8ce971884120737f4618733fba3374cc2fc` |
| `plate_editor_bg.jpg` | 1,677,939 | `70529cd70b450d170f97b151957226598871ee09e4e5fdc5628bd04a786ba4dd` |
| `qa_report.json` | 4,079 | `864a8c877801253aa940ffaa4a585fefbf8d9564dbd0364050b0940032dd2a61` |
| `clouds_actual_draft.json` | 363 | `8ae8e40c4ee313a950d36ac6f2ef9a17f3581439fdcf96ee4a792c72a4932f5b` |
| `card_boxes_auto.json` | 2,562 | `2512e8e4d108785ce6c5e485b607077ffef25126118497be7b4870d14e2c5dfb` |
| `colab_runtime_logs.txt` | 6,790 | `4bcdc593e47de47f70e66928935534cff6cf83e253a8d155b2ac54ed57617f2d` |
| `mobile_390px_preview.png` (`390 x 520`) | 414,744 | `0b32fd086ac428e61ef647187bb2e0793fa5abf5e8b8bb95d22e3901eb39674c` |

---

## 2. Quantitative & Visual Gate Summary (Gates A–E)

### Universal Extractor Fix & Gate A (`43 / 43` Swatches Locked `<= 1 px`, `0` Outliers, `0` Phantoms)
- **Root universal fixes (`universal_vintage_extractor.py`, zero edition-ID hardcoding):**
  1. `_local_ink_depth_patch`: replaces grayscale-only hairline luminance with RMS RGB drop below local 88th-percentile warm rag paper, restoring full border SNR on red/ochre/pink chromolithograph boxes (`#22 Cd`, `#04 Kn`, `#24 gr`) without stopping early on pale outer AA shoulders.
  2. `tighten_box_to_dark_hairline`: steps from outer AA shoulder onto true ink-depth peak with strict `>= 26` ink fallback (eliminating Pass 4's `p_loc - 20` cream fallback regression).
  3. `regularize_legend_column_rails`: clusters uniform vertical columns (`>= 4` boxes), fits a robust Theil-Sen linear left/right rail following slight scan skew, and trims outer AA overshoots onto the column rail with guarded pale-edge (`can_l/can_r` `< 46.0` or interior peak) and guarded height regularizer (`next_ink >= 36.0 and next_ink >= curr_ink - 5.0`), wired cleanly into `_shift_xywh` in `build-vintage-relief-colab.py`.
- **4-Plate 3,200 px `solve_inland_plate` Regression (Zero Regressions):**
  - `central_black_hills_1925_geology`: `43` rock / `0` symbol (`0.9822`) — **PASS**
  - `deadwood_lead_1925_geology`: `31` rock / `0` symbol (`0.9989`) — **PASS**
  - `northern_black_hills_1909_geology`: `19` rock / `0` symbol (`0.9819`) — **PASS**
  - `yellowstone`: `21` rock / `0` symbol (`0.9966`) — **PASS**
- **Gate A verification (`2,700 x 3,600` analysis grid):**
  - `rock_swatch_count = 43` (`#00 Qal` through `#42 Tqm`), `symbol_tile_count = 0` (5 unbordered fault/dip/mine symbols below `#42 Tqm` stay cleanly flat on paper).
  - **Strict uniform geometry:** `w_min_max = [60, 61]`, `h_min_max = [33, 34]`, `x_min_max = [2463, 2468]`, `y_first_last = [250, 3099]`, **`dim_outliers_w59_w62_h32_h35 = []` (`0`)**, **`top_lip_flags = []` (`0`)**.
  - All 8 Pass 4 VETO swatches (`#04 Kn`, `#18 Cml`, `#21 Ow`, `#22 Cd`, `#24 gr`, `#31 ag`, `#33 qs`, `#42 Tqm`) plus `#07 Kgs`, `#26 qh`, `#36 Qr`, `#40 Tmp` visually verified razor-crisp on [swatches_recheck_4x.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/swatches_recheck_4x.png), [swatches_43_1to1_rendered.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/swatches_43_1to1_rendered.png), and `swatches_band{1..4}_raw_vs_rendered_2x.png`. All 13 raw-edge metric flags in `qa_metrics_summary.json:all_4edge_flags` (`idx [3, 4, 6, 17, 18, 21, 22, 23, 24, 33, 34, 40, 42]`) were independently inspected on `plate_editor_bg.jpg` vs `qa_03_draft_preview.jpg` by Tiers 2 & 3 and confirmed benign thin litho ink/AA with zero bare-paper lips and zero clipped strokes.
  - Card-only Cycles pass (`280 m` / `0.298 km`, `max_bevel = 0.0734 km`) produces crisp uniform NW highlight / SE cast shadow on all 43 cards.
- **Typography & Pathfindr reference parity:** Preserves authentic 1925 USGS Folio 219 copperplate lithographic map/legend lettering verbatim plus a single discreet tracked `EB Garamond` bottom-margin colophon (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION`) — zero Matplotlib/DejaVu Sans fallback or promotional copy. Evaluated against Pathfindr's sibling Black Hills reference [northern_black_hills_1909_geology_presentation_gate_review.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/northern_black_hills_1909_geology_presentation_gate_review.md).

### Gate B — Geodetic Registration & 3DEP Terrain (`neatline_polyconic`)
- Exact NAD27 Polyconic neatline convergence (`[-104.0, 43.5, -103.0, 44.5]`, `0.98307` top-to-bottom convergence, 6 USGS 3DEP 10m tiles: `n44w104, n45w104, n44w105, n45w105, n44w103, n45w103`):
  - `neatline_an = [130, 233, 2358, 3292]`
  - `neatline_quad_an = [[145.76, 233.95], [2340.16, 232.22], [2360.98, 3292.69], [128.78, 3293.30]]`
  - `valid_dem_frac = 1.0` (`100.0%` coverage), `min_jacobian_det = 1.0`, `folded_pixels = 0`, `diffeomorphic_pass = true`, `z_floor_m = 768.1 m`, `max_elev_m = 2,190.8 m` (`dZ = 1,422.7 m`), terrain mesh `1,800 x 2,400` (`4.32M` verts, `land_exaggeration = 4.2`, `max Z = 6.92 km`, `bleed = 64 px`).
  - Left/right converging cream gutters remain flat (`left_gutter_ratio_min_mean_max = [0.9979, 1.0064, 1.0178]`, `right_gutter_ratio_min_mean_max = [0.9863, 0.9998, 1.0300]`) with crisp letterpress neatline edge (`SE = 3.8 px (-12%) / NW = 1.6 px (+3%)`).
  - Visually verified tight contour-to-DEM lock across `Deadwood / Lead / Terry Peak`, `Harney Peak / Custer`, `Rapid City`, and `Wind Cave National Park` ([qa_01_registration_check.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_01_registration_check.jpg)).

### Gate C — Outer Edges, Left-Margin Tab Trim, Corners & Archival Colophon
- Native `9,500 x 12,000 px` -> scanner bed trim `9,493 x 11,995 px` -> white outer trim `9,307 x 11,797 px` -> archival `outer_trim_frac = [0.033, 0.006, 0.001, 0.004]` (`edge_feather_frac = 0.009`, `flat_field_leveling = 0.60`, `warm_paper_tint = false`) -> `8,991 x 11,679 px` cleanly removing the raw Folio 219 left-margin paper step/tab without touching `(Aladdin)`, `(Sundance)`, `(Edgemont)`, or `(Oelrichs)`.
- Seamless warm 1925 rag stock `(254, 235, 202)` (`grain_std = 3.00`): all 4 outer `4 px` and `20 px` borders verify `white248_frac = 0.0` and `0.00% < 120` dark strips (`mean_rgb ~ [252.8, 233.8, 200.9]`) on [edges_4corners_2x.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/edges_4corners_2x.png), [edge_left_step_zone_1to1.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/edge_left_step_zone_1to1.png), and [edge_bottom_colophon_1to1.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/edge_bottom_colophon_1to1.png).
- Discreet `EB Garamond` archival colophon centered cleanly in the bottom margin (`x = [1129, 1570]`, `y = [3516, 3524]`) with zero collision against bottom scale bars or Folio credit lines.

### Gate D — NW `312°` Lighting, Exposure & Key Landmarks
- Pathfindr signature `NW 312.0°` golden-hour raking sun (`El = 24.0°`, `SE` shadows, `shadow_gamma = 1.38`, `shadow_floor = 0.28`): `shadow_clip_pct = 0.0%`, `highlight_clip_pct = 0.004%`, `automated_gate_flags = []`.
- All 4 key landmark regions (`Deadwood / Lead / Terry Peak`, `Harney Peak & Custer`, `Rapid City`, `Wind Cave National Park`) and all 43 right-column `EXPLANATION` swatches inspected at `1:1` and `2x` (`max_diff = 0` template lock on all 8 `*_1to1.png` crops against `qa_03_draft_preview.jpg`) — **100% crisp & unobstructed**; [mobile_390px_preview.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_crops_pack/mobile_390px_preview.png) maintains clean macro topographic pop and legible column structure.

### Gate E — Volumetric Clouds (`OFF` per Owner Directive) & Pass 1 -> Pass 5 Iteration Log
- **Pass 1 (T4):** Rejected (`#04` phantom card, `gr`/`Tgd` top overshoots, Cloud 1 placement).
- **Pass 2 (T4):** VETOED (Polyconic inner neatline converging gutter leaks + `solve_inland_plate` re-snapping top lips).
- **Pass 3 (L4):** Fixed Polyconic quad (`0.98307`, flat L/R cream gutters, bottom rail); VETOED on Blocker 1 (`#07, #18, #21, #36, #40` hairline clipping/fringe) & Blocker 2 (`edges_4corners_2x.png` overlap + shifted landmark ROIs).
- **Pass 4 (L4, `Blender 4.2.3 LTS`, 2 clouds):** Closed Blocker 2 & `#07/#36/#40`; 4-Agent QA issued VETO on `8` swatches (`#04 T`, `#18 R`, `#21 L/R`, `#22 T/L/R`, `#24 L/R`, `#31 B`, `#33 L`, `#42 L/R`) caused by grayscale hairline thresholding stopping on outer AA shoulders / `p_loc - 20` cream fallback.
- **Pass 5 (L4 `NVIDIA L4 23034 MiB`, `Blender 4.5.17 LTS`, `OPTIX`, `Clouds=OFF`):** Applied owner's 2026-12-13 Gate E directive (`volumetric_clouds = false`, `cloud_count = 0`, `clouds_loaded_count = 0`, `cloud_specs = []`) alongside universal `_local_ink_depth_patch` + `regularize_legend_column_rails`. Verified clean cloud-free West Limestone & East Plains (`cloudfree_west_limestone_1to1.png` has `1 / 307,200 = 0.00033%` harmless paper speck `> 248`; `cloudfree_east_plains_1to1.png` has `0 / 307,200 = 0.000%`), `43/43` swatches locked cleanly, and zero visual re-render defects.

---

## 3. Honest Disclosures & Hard Gate Constraints

1. **Executed GPU Hardware (`NVIDIA L4`, NOT G4 Blackwell):** Pass 5 requested `"gpuType": "G4"` in notebook metadata, but G4 capacity was unavailable; Pass 5 was therefore executed cleanly on sanctioned **`NVIDIA L4 (23,034 MiB)`** with **`Blender 4.5.17 LTS`** (`OPTIX`), directly logged in `colab_runtime_logs.txt` lines 16–19.
2. **`GEMINI_API_KEY` Absent & `RUN_MODE = "MASTER"` Hard-Blocked:** `GEMINI_API_KEY` is not set in Colab Secrets, so Cell 9 skipped cleanly without writing `qa_critic_verdict.json`. Zero `7,200 x 9,600 px` 300 DPI `MASTER` files have been generated. `RUN_MODE = "MASTER"` remains hard-blocked until (a) the owner approves this Stage 1 `DRAFT`, and (b) `GEMINI_API_KEY` is provided to run Cell 9 / `qa_vintage_relief_critic.py` and produce a passing `qa_critic_verdict.json`.
3. **`slope_contour_ncc = 0.1138` (`min_ncc_gate = 0.0`, `tps_accepted = false`):** Expected for dense 1925 chromolithographic geology plates where colored geologic formation polygons and line patterns dominate grayscale slope gradients. Analytical NAD27 Polyconic registration (`detJ = 1.0`, `cov = 100.0%`, `folded_pixels = 0`) was visually verified sub-pixel locked across all landmarks in `qa_01_registration_check.jpg`.
4. **Minor Non-Blocking Cartographic / Code Notes:**
   - Subtle ~3–4 px curved SE `43°30'` Polyconic parallel bow at `x = 2230..2350` (`y = 3294` ratio `0.8751`) + right-gutter SE letterpress shadow (`0.9250`), confirmed non-blocking by Tiers 2 & 3.
   - `cloudfree_west_limestone_1to1.png` contains `1 / 307,200` (`0.00033%`) paper pixel `min(RGB) > 248` (natural paper highlight, zero haze).
   - `regularize_legend_column_rails` in `universal_vintage_extractor.py:6475` currently runs on `rock_swatches` only, not `symbol_tiles` (benign for `central_black_hills_1925_geology` which has `0` symbol tiles; worth noting for future symbol-bearing plates).
5. **Hygiene Closures Applied Post-Tier-3 VETO Hold:**
   - Stale Pass 4 `qa_06_clouds_1to1.jpg` (`120oeqXNLFar_S8Yr_WZs8fgnfPC_TliW`) trashed from Drive `qa/`; `_ls_qa.json` refreshed (`9` fresh Pass 5 files only).
   - Cell 8 unlink + Cell 9 `volumetric_clouds` guard patched in `scripts/build-vintage-relief-colab.py`, `scripts/qa_vintage_relief_critic.py`, and `scripts/colab/Pathfindr_Central_Black_Hills_1925_G4.ipynb` (synced to Drive `1QLhkoNcygAB4_S4O-anz_V0VAMWTd7W3`).
   - Mismatched `colab_pass5_cell2.png` deleted from scratch directory.

---

## 4. 4-Agent Adversarial QA Chain Sign-Off (Pass 5)

| Tier / Role | Agent Conversation ID | Pass 4 Verdict | Pass 5 Initial Verdict | Pass 5 Post-Hygiene Status | Verified Scope |
|---|---|---|---|---|---|
| Visual QA (`ruthless-1to1-visual-qa`) | `43e3b39e-03b4-446b-be3c-9b902608fdbb` | **VETO** *(8 swatches)* | **PASS** | **PASS** | `qa_01`–`qa_05`, `qa_07`, all `23` `qa_crops_pack/*.png` (`swatches_recheck_4x`, bands 1–4, 4 edges, 4 landmarks, cloud-free patches, `390px` mobile) |
| Tier 1 (`qa-tier1-prompt-auditor`) | `04804a4d-913d-4dbc-9702-43987c273999` | **VETO** *(8 swatches)* | **PASS** | **PASS** | Owner prompt requirements, Gate E `Clouds=OFF`, `VINTAGE_RELIEF_QA_SPEC.md`, SHA-256 integrity, `OVERRIDES=None`, runtime disconnect |
| Tier 2 (`qa-tier2-meta-auditor`) | `4cedd390-479f-44e2-82f1-7f5a1606517c` | **VETO** *(8 swatches)* | **DRAFT Visuals: PASS** *(flagged 3 non-render blockers)* | **PASS** | Independent pixel & SHA-256 audit, 4-plate regression, caught stale Drive `qa_06`, Cell 9 cloud-guard bug, notebook provenance & `cell2.png` mismatch |
| Tier 3 (`qa-tier3-enforcer`) | `9c97902c-d996-4c1a-a7f4-3271003bf511` | **VETO** *(8 swatches)* | **DRAFT Visuals: PASS / VETO hold on 3 non-render fixes** | **PASS (Final Binding Sign-Off)** | Independent verification of all 13 `all_4edge_flags`, `23/23` crop SHA-256, `max_diff=0` template lock, 4-plate regression, binding hygiene closure verification |
