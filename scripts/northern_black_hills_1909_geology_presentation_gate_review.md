# Presentation Gate Review — `northern_black_hills_1909_geology` (Stage 1 DRAFT ONLY)

**Target Resort / Pitch:** Terry Peak Ski Area, Deer Mountain Village & Deadwood / Spearfish / Devils Tower Lodges (South Dakota & Wyoming)
**Edition ID:** `northern_black_hills_1909_geology`
**USGS Source Plate:** U.S. Geological Survey Professional Paper 65, Plate IV (1909, N. H. Darton; A. Hoen & Co. Baltimore) — *Geologic Map of the Northern Half of the Black Hills Region in South Dakota and Wyoming*
**Direct Ungated PDF URL:** `https://pubs.usgs.gov/pp/0065/plate-4.pdf` (native embedded JPEG `8,123 x 5,912 px` @ `300 DPI`, page `27.08 x 19.71 in`, warm 1909 rag paper)
**Run Stage & Format:** **Stage 1 `DRAFT` ONLY** (`3,600 x 2,700 px` landscape, `9,600 x 7,200 px` 4:3 Prodigi master target; **`RUN_MODE = "MASTER"` NOT run — hard-blocked until explicit owner DRAFT approval + passing Vision Critic verdict**)
**Final Adversarial Gate Verdict:** **PASS for Stage 1 DRAFT owner review** (Cleared after Pass 3 fixes & full 4-Agent Adversarial QA Smackdown: `ruthless-1to1-visual-qa` -> `qa-tier1-prompt-auditor` -> `qa-tier2-meta-auditor` -> `qa-tier3-enforcer`)

---

## 1. Authoritative Build, Pipeline & Artifact Integrity

### Repo & Colab Sync (`AGY_ACCOUNT=pathfindr.game@gmail.com`)

| Artifact / File | Location / Drive ID | Size (Bytes) | SHA-256 |
|---|---|---:|---|
| Catalog Specification | [scripts/vintage-relief-catalog.json](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/vintage-relief-catalog.json) | 44,422 | `04e9dad7c5af947ce976f135efcf64d3f9d5328bbd0e812cb520d1781f6818a9` |
| Universal Extractor | [scripts/lib/universal_vintage_extractor.py](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/lib/universal_vintage_extractor.py) (Drive `1EgrPaOxqyzB5WrU4cdVM5SKxizX9h7h5`) | 330,999 | `3cfa80a035faddd4b7bf403b31c00dad2ed32eeafdf587ebd82001e122a44f70` |
| Colab Notebook Builder | [scripts/build-vintage-relief-colab.py](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/build-vintage-relief-colab.py) | 236,978 | `7907194b9950420812736222d254eff58f34ca6ed69ea841e26d10356375398b` |
| Generated Colab Studio `.ipynb` | [scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb) (Drive `1tLSI4GYUNL9QDbpratvBReeyJxn1ExuU`) | 354,549 | `d7dbe60f6292f809020b89053f231e2aa1f3b0b2fc20c042b31ce8016ddd430c` |
| Cached Ungated Source PDF | `vintage-scans-cache` (Drive `1saiUO3VvUNlD9ycixNpq4hXGZGKKDPsO`) | 6,477,948 | `f9cba14c3a6e1072decfad6b5c0d015fc3adda000fba85d5926b2636487a743e` |
| CC0 Cloud License | `assets/clouds_vdb/LICENSE.txt` (Drive `1KHBReYGlkklIxg-vISq-NRNwsXU8EKIg`) | 6,531 | `64473bdcf2041c5d4f2580ffdddc15d0c20e2440bed4119d032a3ec92363a21c` |

### Pass 3 Colab L4 Outputs (Drive `northern_black_hills_1909_geology`: `1NjIMP_ReQK5uv3OLFl05tF3cbia5R3HP`)

- `RUN_MODE = "DRAFT"`, `ACTIVE_EDITIONS = ["northern_black_hills_1909_geology"]`
- `28 / 28` Cell 1 `OVERRIDES` keys = `None`, `EDITION_OVERRIDES["northern_black_hills_1909_geology"] = {}`
- Runtime: **Google Colab NVIDIA L4 (`23,034 MiB`)**, **Blender `4.2.3 LTS` (`OPTIX`)** (cleanly disconnected & deleted after Pass 3 completion: `Disconnect and delete runtime` / `View runtime logs` disabled, `0` active GPU runtimes remaining)
- Stale `Az=312` bakeoff artifacts trashed from Drive `qa/`; verbatim Pass 3 logs saved locally at [colab_runtime_logs.txt](file:///Users/bradleyarakaki/.gemini/antigravity/brain/34c4faa5-78e6-4d2a-99c2-93ff44686c26/scratch/northern_black_hills/pass3_colab/colab_runtime_logs.txt) (`6,884 B`, SHA-256 `cd5283d940972c024765fa478d8513ccef9729b4ddca38390b6223b3fc4b212f`) and [pass3_colab_outputs.json](file:///Users/bradleyarakaki/.gemini/antigravity/brain/34c4faa5-78e6-4d2a-99c2-93ff44686c26/scratch/northern_black_hills/pass3_colab_outputs.json) (`7,053 B`, SHA-256 `d6b3e8276426b933ced79eef783ba380e0dadb3b7491be53b96131ec34dd103e`).
- Local verified preview paths: [qa_03_draft_preview.jpg](file:///Users/bradleyarakaki/.gemini/antigravity/brain/34c4faa5-78e6-4d2a-99c2-93ff44686c26/scratch/northern_black_hills/pass3_colab/qa/qa_03_draft_preview.jpg), [mobile_390px.png](file:///Users/bradleyarakaki/.gemini/antigravity/brain/34c4faa5-78e6-4d2a-99c2-93ff44686c26/scratch/northern_black_hills/pass3_colab/crops/mobile_390px.png), and `19` `1:1` + `18` `2x` lossless PNG crops under [crops/](file:///Users/bradleyarakaki/.gemini/antigravity/brain/34c4faa5-78e6-4d2a-99c2-93ff44686c26/scratch/northern_black_hills/pass3_colab/crops/).

| Artifact | Size (Bytes) | SHA-256 |
|---|---:|---|
| `qa_01_registration_check.jpg` | 976,650 | `c87a37b3abb3f121a99bf530b2b485a1ce2cbe664e84ac20373f0adf399baad3` |
| `qa_02_3d_mask_overlay.jpg` | 778,306 | `4110fe1f3b1e21869493dfabe0cfb4e1ea9bb31866cb1dde7b3e275c4900c7f8` |
| `qa_03_draft_preview.jpg` (`3,600 x 2,700`) | 4,309,027 | `119a80e82bde7c1c17c0d6b55414d9f5201ea5e0fca2495b86dd47d05d8791d8` |
| `qa_04_macro_crops_draft.jpg` | 805,820 | `604dc96a4ad2dcc75b1cc85bfd4e2064b0b1a912f9740c0f7347f0db28cfe5f2` |
| `qa_05_swatches_1to1.jpg` | 200,481 | `6245cc9ee12917949f38b23191ae454a4c9590a21d3376cbb81b1f9be0ca7b97` |
| `qa_06_clouds_1to1.jpg` | 845,323 | `df1330c93bd39702f8471d527d03a1906292f51639bd305b886245b8aefa986` |
| `northern_black_hills_1909_geology_draft_preview_2400px.jpg` | 1,942,952 | `f5ac9560a5307970d558832d34f8bdbecef5350a895c05ee0a4c5f15a4bd76a5` |
| `qa_report.json` | 5,763 | `c4a94eddd26894c69414d935803be3f178f2628fc0c9c3a3efc1c6d8d9aa66ff` |
| `clouds_actual_draft.json` | 1,280 | `d7de89ade309c9f32443dc9212a909735d913442c9d4b37a8eb102deca9c24b5` |
| `card_boxes_auto.json` | 1,218 | `9dc158246bc1ae25bd48c7cc4ede6dbb67ad57fe31374e3debb30fe200ae1ff7` |
| `mobile_390px.png` (`390 x 293`) | 306,181 | `6a462c63b63cbc8db33a323fb96df2d75131a96590010ef458e3fb87f8124072` |

---

## 2. Quantitative & Visual Gate Summary (Gates A–E)

### Universal Extractor Fix & Gate A (`19 / 19` Swatches `<= 1 px` + NE `LEGEND` Cutout)
- **Root architectural fix (`universal_vintage_extractor.py`):** USGS PP 65 Plate IV places its framed `LEGEND` column inside the northeast corner of the township neatline (`x ~ 0.834..0.944, y ~ 0.073..0.542`). Without corner-panel cutout detection, the interior plinth flooded `LEGEND`, dropping all 19 swatches. Added a general geometric 4-corner **Framed Interior Corner Panel Cutout Detector** inside `extract_inland_terrain_mask` (`border completeness >= 0.55`, perpendicular internal-edge rule fraction `>= 0.48`, adjacent panel boundary flatness `<= 0.50`) — zero edition hardcoding.
- **No-regression check on `deadwood_lead_1925_geology` (`reg_lead1925.pdf`):** Cell 3–5 harness confirmed unchanged `trimmed = 6473 x 7591 px`, `plate_box_an = [43, 249, 2657, 3315]`, `neatline_an = [114, 418, 2313, 2977]`, `31` rock swatches, `0` symbol tiles, `0` false cutouts.
- **Gate A verification (`3600 x 2700` analysis grid):** `neatline_an = [157, 187, 3413, 2435]`; flat NE `LEGEND` cutout `[3014, 187, 3413, 1466]` (`399 x 1,279 px`; `map_area = 6,809,167 px` vs `legend_area = 510,321 px`, `13.34x` dominance). All `19 / 19` rock swatches (`#00 Tw` through `#18 Ig`, including tri-band `#15 Ow` *Whitewood limestone* and hatched `Kf/Kp/Kgs/Js`) locked `<= 1 px` on all 4 ink edges against `plate_editor_bg.jpg`, `0` dropped, `0` phantom cards, clean card-only Cycles pass (`280 m` / `0.540 km`).
- **Typography & Pathfindr reference parity:** Preserves authentic 1909 A. Hoen & Co. copperplate lithographic map/legend lettering verbatim plus a single discreet tracked `EB Garamond` bottom-margin colophon (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION`) — zero Matplotlib/DejaVu Sans fallback or artificial promotional copy. Evaluated against Pathfindr's sibling Black Hills reference [deadwood_lead_1925_geology_presentation_gate_review.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/scripts/deadwood_lead_1925_geology_presentation_gate_review.md) (`31` swatches, `9600x7200` / `DRAFT` `3600x2700` workflow, `cloud_01` + `cloud_08` morphology).

### Gate B — Geodetic Registration & 3DEP Terrain (`neatline_polyconic`)
- Exact NAD27 graticule convergence measured on native plate (`7401 / 7529 = cos(45°)/cos(44°) = 0.98300`) and locked via `graticule_quad_plate_norm` (`[-105.0, 44.0, -103.0, 45.0]`, 6 USGS 3DEP 10m tiles: `n45w104, n45w105, n46w104, n46w105, n44w104, n44w105`).
- `valid_dem_frac = 0.99987` (`100.0%` coverage inside neatline plinth), `min_jacobian_det = 1.0`, `folded_pixels = 0`, `z_floor_m = 801.3 m`, `max_elev_m = 2,173.6 m` (`dZ = 1,372.3 m`, terrain mesh `2400 x 1800` @ `land_exaggeration = 5.0`, `max Z = 7.96 km`).
- Visually verified tight contour-to-DEM registration at `Devils Tower`, `Bear Lodge Mountains`, `Deadwood / Lead / Terry Peak / Spearfish`, `Bear Butte`, `Belle Fourche Reservoir`, and `Rapid City` Dakota Hogback (`qa_01_registration_check.jpg`).

### Gate C — Outer Edges, Corners, Margins & Archival Colophon
- Trimmed native `8,124 x 5,913 px` -> `8,056 x 5,863 px` (`outer_trim_frac = [0.004]*4`), centered onto warm `1909` rag stock `(242, 226, 192)` (`grain_std = 3.00`), flat-field leveling `0.50`, `warm_paper_tint = false`.
- All 4 outer `4 px` margins show `0.00% > 248` white slivers and `0.00% < 120` scanner/dark strips (`meanRGB ~ [240, 225, 190]`).
- Discreet `EB Garamond` archival colophon (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION`) rendered via `stamp_colophon_float32` centered in the bottom margin without touching `Contour interval 100 feet / 1908` or any corner plate mark.
- Original 1909 plate traits verified unchanged against raw scans: horizontal folio fold crease, tiny orange scale-bar fleck, BR tan speck, and `'B'` serif near legend border.

### Gate D — Sun Azimuth Bake-Off (`240° WSW` vs `312° NW`), Exposure & Landmarks
- **Empirical azimuth bake-off on Colab L4:** Compared `240.0° WSW` (`pass1_colab/qa/qa_03_draft_preview.jpg`) vs `312.0° NW` (`bakeoff_312/qa_bakeoff_312_preview.jpg`) across 4 NW–SE Black Hills structural zones (`cmp_bear_lodge_devils.png`, `cmp_deadwood_spearfish.png`, `cmp_bear_butte_sturgis.png`, `cmp_rapid_city_hogback.png`).
  - **`312.0° NW` selected:** Increased local high-pass relief contrast **`+8.5%`** in the flagship `Deadwood / Lead / Terry Peak / Spearfish` massif (`20.37` vs `18.78`), improved canyon label luma legibility (`139.93` vs `129.85`), kept `Bear Butte` (`16.23` vs `16.42`), `Devils Tower / Bear Lodge` (`19.97` vs `20.33`), and `Rapid City` hogback (`19.04` vs `19.45`) deeply sculpted without flattening, eliminated SW-lit relief inversion ambiguity, and unified NW->SE light direction across terrain, 19 card bevels, and clouds.
- Exposure telemetry: `shadow_clip_pct = 0.001%`, `highlight_clip_pct = 0.0%` (`all<=2: 0.0000%`, `all>=253: 0.0000%`), `mobile_390px.png` preserves immediate macro uplift + `LEGEND` visual hierarchy.
- **Key landmarks `100%` crisp & unoccluded (2x inspected):** `Deadwood`, `Lead`, `Terry Peak`, `Spearfish`, `Devils Tower`, `Bear Lodge Mountains`, `Bear Butte`, `Rapid City`, and all 19 `LEGEND` swatches.

### Gate E — CC0 OpenVDB Volumetric Clouds & Pass 1 -> Pass 3 Iteration Log
- **Pass 1 (`240°`, `cloud_01` + `cloud_05`, `opacity=0.90`):** Rejected compact cumulus `cloud_05` clump over upper-central plain; launched `240°` vs `312°` bake-off switching to slender `cloud_08_variant_0000.vdb`.
- **Pass 2 (`312°`, `cloud_01` @ `(0.188, 0.698)`, `cloud_08` @ `(0.505, 0.182)`, `opacity=0.78`, `density=1.00`) — VETOED by Tiers 1, 2 & 3:**
  - Cloud 2 veiled formation label `"Kc"` (`Carlile shale`, `77.9%–79.6%` of ink pixels lifted `> 25` luma, `144.7 -> 186.5`).
  - `opacity=0.78, density=1.00` allowed `Kgs` diagonal rulings to bleed visibly through Cloud 1's center (`core_lum_mean = 218.02`, `hatch_hp_mean = 22.40` in `diff > 30` core; `20.15` in Tier 2 ROI; rendered `qa_lum < 120 = 51 px`).
- **Pass 3 (`312°`, `cloud_opacity=0.93`) — CLEARED:**
  - **Cloud 1 (`cloud_01_variant_0000.vdb`):** `(u=0.188, v=0.698, z=5.834 km, scale=10.4 km, angle=-24.0°, density_scale=1.50, shadow_density_scale=1.25)`. Sunlit NW crown fraction `> 235` rose `25.3% -> 29.7%` (`> 240`: `10.6% -> 13.2%`), `max_lum = 252.0`, high-pass hatch bleed-through reduced (`20.15 -> 18.62` in Tier 2 ROI; `22.40 -> 21.34` in `diff > 30` core, honestly retaining natural wispy outer skirts over `Kgs` diagonal rulings), cool blue undersides, soft SE shadow completely clear of `Wind Creek`, `Thornton`, `Upton`, `Como`, and `Linden` (zero text occlusion).
  - **Cloud 2 (`cloud_08_variant_0000.vdb`):** Relocated off `"Kc"` to open rolling `Kp` prairie at `(u=0.742, v=0.154, z=3.489 km, scale=9.8 km, angle=24.0°, density_scale=1.65, shadow_density_scale=1.25)`. `former_kc_restored_2x.png` confirms `"Kc"` restored (`185.7 -> 149.9`), dense sunlit cumulus crown (`gt240 = 24.68%` in `diff > 30`, `core_lum_mean = 227.83`, `hatch_hp_mean = 16.47`, `bg_g < 120 = 62` 1–6 px township gridline fragments only with `0` map labels), and **ZERO text or symbol occlusion** on `E` (`118.1 -> 118.1`), `Wolf Butte` (`94.7 -> 94.7`), `Frog Cr.`, `Kp` (`122.2 -> 121.8`), `Sulphur Butte`, `Willow` (`93.1 -> 93.5`), or top-right `LEGEND`.
- Rendered with real `CC0-1.0` JangaFX OpenVDB volumes on Blender Cycles `OPTIX` (`fallback_used=false`, `max_bounces=16`, `volume_bounces=16`, `step_rate=0.25`, `max_steps=512`, `pass1=24`, `pass2=80`, `cycles_oidn_rgba`, `max_alpha=0.930`, `cov=0.28%`).

---

## 3. Honest Disclosures & Hard Gate Constraints

1. **`GEMINI_API_KEY` / Vision Critic (`Cell 9` & `qa_vintage_relief_critic.py`):** Neither Colab Secrets nor local shell environment currently defines `GEMINI_API_KEY`, so Cell 9 (`qa_critic_verdict.json`) skipped cleanly with `RENDERED_DRAFT`. No Gemini vision critique verdict exists yet; all pixel gates in Pass 1–3 were enforced directly by raw Python measurements plus the 4-agent human-style visual/adversarial QA chain.
2. **`slope_contour_ncc = 0.2006` (`min_ncc_gate = 0.0`, `tps_accepted = false`):** Expected for dense 1909 colored chromolitho geology plates where black/brown polygon fills, diagonal linework, hachured stipple, and township grids dominate broad gray-level slope gradients (`min_ncc_gate = 0.0` per catalog spec). Analytical NAD27 Polyconic projection with exact measured graticule quad corners (`graticule_quad_plate_norm`) and `detJ = 1.0` was visually verified sub-pixel locked at Devils Tower, Bear Butte, Terry Peak, Belle Fourche Reservoir, and Rapid City (`qa_01_registration_check.jpg`).
3. **`RUN_MODE = "MASTER"` Remains Blocked:** Zero `9,600 x 7,200 px` 300 DPI `MASTER` files have been generated. `check_master_qa_gate` continues to block `MASTER` until (a) the owner approves this Stage 1 `DRAFT`, and (b) `GEMINI_API_KEY` is provided to run `qa_vintage_relief_critic.py` / Cell 9 and produce a passing `qa_critic_verdict.json`.
4. **Crop Fidelity:** All `19` lossless `1:1` PNGs in `pass3_colab/crops/` verify `max_diff = 0` vs `qa_03_draft_preview.jpg`, all `18` `2x` PNGs verify `max_diff = 0` vs `2x NEAREST`, and `mobile_390px.png` verifies `MAE = 0.0` vs `PIL LANCZOS`.

---

## 4. 4-Agent Adversarial QA Chain Sign-Off (Pass 3)

| Tier / Role | Agent Conversation ID | Pass 2 Verdict | Pass 3 Verdict | Verified Scope |
|---|---|---|---|---|
| Visual QA (`ruthless-1to1-visual-qa`) | `adfc66ad-2234-4a58-b6a8-fe5915695a6c` | `PASS` *(challenged/overturned by Tier 1–3)* | **PASS** | `qa_01`–`qa_06`, `1:1` & `2x` crops (`legend_*`, `corner_*`, `edge_*`, 4 landmark zones, `cloud1/2`, `former_kc_restored`), `390px` mobile |
| Tier 1 (`qa-tier1-prompt-auditor`) | `bc13c645-0e8f-4152-b989-15c1a1cb51ca` | **VETO** *(flagged `Kc` washout `79.6%`)* | **PASS** | Owner prompt requirements, `VINTAGE_RELIEF_QA_SPEC.md`, hashes, `OVERRIDES=None`, Drive `qa/` hygiene, `Kc` restored |
| Tier 2 (`qa-tier2-meta-auditor`) | `a4741b56-eebb-421d-9b17-95b466e05437` | **VETO** *(also caught Cloud 1 hatch bleed-through & unsafe NE candidates)* | **PASS** | Builder/notebook parity, `reg_lead1925.pdf` no-regression, Cloud 1/2 pixel metrics, zero label washout (`E/Willow/Kp/Wolf Butte`), verbatim log audit |
| Tier 3 (`qa-tier3-enforcer`) | `53ec0004-dc70-4147-a845-0d11df6c71cd` | **VETO** *(consolidated Pass 3 blockers)* | **PASS (Final Binding Sign-Off)** | Independent spot-checks across all SHA-256 hashes, Gates A–E (`19/19` swatches `<=1 px`, `0` slivers, `detJ=1.0`, CC0 clouds clean), honest disclosures |
