# Pathfindr Vintage Relief Studio — Codified Build & Hard QA Specification (v2.0)

> **Binding Standard:** Every Pathfindr Vintage Relief edition (Mode A Islands & Mode B Inland / Ski Lodges / National Parks) MUST satisfy this specification plus `prints/ARTWORK_PRESENTATION_GATE.md` and the 3-Tier Adversarial QA Protocol in `AGENTS.md` before ANY render is shown to the owner.
>
> **Core Rule:** Fail closed. Never rely on summary metrics, green status strings, or downscaled thumbnails. Every single extrusion rectangle, outer edge, mountain ridge, and cloud bank must be verified at **1:1 pixel zoom**.

---

## 1. Canonical Pipeline Architecture (Never Fork Ad-Hoc Scripts)

All editions run through the shared, synced studio pipeline:
- **Catalog:** `scripts/vintage-relief-catalog.json`
- **Universal Extractor (neatline, terrain mask, 4-sided ink border swatch snapping):** `scripts/lib/universal_vintage_extractor.py`
- **Notebook Generator & Blender Cycles OptiX Script:** `scripts/build-vintage-relief-colab.py`
- **Colab G4/L4 Studio Notebook:** `scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb` (default runtime: **G4 GPU / RTX PRO 6000 Blackwell 96 GB** with **Blender 4.5.17 LTS** for native Blackwell `sm_120` OptiX RT cores; L4 fallback; synced to Google Drive `MyDrive/Pathfindr_Relief_Studio/`). If Colab hits a Google Drive "Allow" / OAuth prompt that an agent cannot click due to restrictions, alert the user via Hermes (`/Users/bradleyarakaki/.local/bin/hermes send --to telegram "..."`) and wait with `wait_for`.
- **Vision QA Critic CLI:** `scripts/qa_vintage_relief_critic.py`
- **Hard Presentation Gate:** `prints/ARTWORK_PRESENTATION_GATE.md`

**No Per-Map Hardcoding:** When QA catches an extraction bug (shifted swatch, scanner sliver, contour cutoff, phantom card), fix it universally in `scripts/lib/universal_vintage_extractor.py` or `scripts/build-vintage-relief-colab.py` (with clean catalog config parameters), never with throwaway one-off pixel patches that rot on the next map.

---

## 2. Hard Technical & Visual QA Gates (Every Single One Is a VETO)

### Gate A — 3D Swatch, Legend & Inset Rectangle Lock (The #1 Recurring Failure Mode)
Every raised 3D card (`rock_swatches`, `explanation` boxes, `detail_insets`, `cross_sections`) MUST be locked tight to the original printed black-ink border:
1. **4-Sided Ink Border Alignment (`≤ 1 px`):** All 4 edges (top, bottom, left, right) of every 3D extruded rectangle must lock within `≤ 1 px` of the printed black-ink rectangle via `_snap_box_to_4side_ink_border(...)` (never raw color-blob bounding boxes that miss stippled, hachured, cross-hatched, or split-fill swatches).
2. **Exact Swatch Count Audit (`N / N`):** Count every printed legend swatch box on the raw USGS scan by hand/crop and verify `detected == printed` (`100%`). Zero dropped swatches (especially light-colored `Qal` / `Qls` / white / patterned boxes), zero merged double-boxes, and zero split partial-fill boxes.
3. **Zero Phantom Extrusions:** Zero raised cards over map text, titles, creek labels, scale bars, red stamps, or inside the main terrain neatline.
4. **Clean Margin Card Shadows (Mode B Inland):** Margin swatch columns must be lit via the clean card-only shadow pass (`out_cards_light`) so swatch cards cast crisp physical SE/azimuth-matched drop shadows onto warm flat paper without adjacent mountain rim shadows muddying the legend.
5. **Mandatory 1:1 Visual Proof:** Generate and inspect `1:1` and `2×` zoomed crops of **every** legend column, inset, and cross-section (both overlay `qa_02_3d_mask_overlay.jpg` AND rendered draft `qa_03_draft_preview.jpg`). If even ONE swatch rectangle is visibly offset, clipped, tilted, half-extruded, or missing → **AUTOMATIC HARD VETO**.

### Gate B — DEM-to-Scan Registration & Terrain Continuity
1. **Warp DEM onto Scan (Never Warp the Scan):** Vintage lithograph pixels remain unresampled so engraved typography and neatline hairlines stay razor-sharp.
2. **Sub-Pixel Registration:**
   - **Mode A (Islands):** Coastline `IoU ≥ 0.90`, `0` shifted coastal plinth shadows.
   - **Mode B (Inland USGS Folios / Quads):** Exact 4-corner graticule/polyconic neatline lock, Jacobian `detJ = 1.00`, `0` folded cells, DEM coverage `≥ 99.5%`.
3. **Zero Cutoff Seams:** Contoured breakout lobes extending slightly outside the neatline (common on USGS topos/folios) must remain smoothly continuous in 3D (`extract_inland_terrain_mask` breakout-lobe handling) with zero abrupt vertical 3D-to-2D slicing lines.

### Gate C — Outer-Sheet Hygiene & Archival Paper Preservation
1. **Zero Scanner Artifacts:** `0 px` bright-white scanner slivers along any outer edge, `0` dark scan-border boxes, and `0` binder punch holes (cleanly removed via `outer_trim_frac` + cosine-eased `edge_feather_frac`).
2. **Authentic Analog Warmth:** Preserve original chromolithograph ink, stipple, and warm rag paper (`flat_field_leveling ~ 0.40–0.45`). Never wash out to sterile white or grey mud.
3. **Safe Framing & Colophon:** All neatlines, scale bars, and discreet `EB Garamond` colophon (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION`) stay comfortably inside Prodigi's frame-safe rebate margin. No Matplotlib default fonts or DejaVu Sans anywhere.

### Gate D — Lighting, Relief Exaggeration & Typography Legibility
1. **Azimuth Perpendicular to Dominant Ridge Spine:** Default is Pathfindr Signature NW Golden-Hour **`312°` azimuth**, `24°` elevation, `5.0°` soft angular disc, warm golden sun `(1.0, 0.90, 0.73)`, cool slate-indigo sky fill `(0.66, 0.74, 0.88)`. If the map's primary mountain spine runs NW–SE (parallel to `312°`, causing flat ridges), run an azimuth sweep (e.g., `240°` WSW or `225°` SW) and pick the strongest cross-valley separation with zero relief inversion.
2. **Shadow-Safe Typography:** Exposure clipping `< 1.0%` shadows / `< 1.0%` highlights (`shadow_floor ~ 0.28`, `shadow_gamma ~ 1.38`). Dark engraved town names, peaks, and ski-area landmarks inside deep valleys must remain crisp and readable at 1:1.

### Gate E — Volumetric Clouds (Default OFF Going Forward)
- **Owner Directive (2026-12-13):** **`volumetric_clouds: false` (`cloud_specs: []`, 0% clouds/haze) is the mandatory default for ALL new maps going forward** to maximize cartographic clarity and keep render & QA cycles fast. Do NOT add clouds unless the owner explicitly requests them for a specific edition.
- **Only when explicitly requested (`volumetric_clouds: true`):**
1. **Asset Requirement (Commercial-Safe CC0 Only):**
   - **REQUIRED:** Real fluid-simulated **CC0 Public Domain OpenVDB (`.vdb`)** cloud volumes (specifically **JangaFX Free VDB Cloud Pack** cached in Google Drive `MyDrive/Pathfindr_Relief_Studio/assets/clouds_vdb/`), imported natively in Blender 4.5.17 LTS via `bpy.ops.object.volume_import(filepath=...)`.
   - **FORBIDDEN:** Never use Disney `wdas_cloud.vdb` (CC BY-SA 3.0 ShareAlike — incompatible with proprietary commercial print sales) and never ship blobby procedural metaballs or Gaussian fog puffs.
2. **Cycles Volumetric Physics:** `max_bounces = 16`, `volume_bounces = 16`, `volume_step_rate = 0.25`, `volume_max_steps = 512`, `Principled Volume` albedo `(0.98, 0.98, 0.99)`, `Anisotropy = 0.35–0.55`, 2-pass rendering (Pass 1 casts crisp soft-penumbra ground shadows onto the 3D terrain; Pass 2 renders transparent RGBA clouds with terrain/cards holdout).
3. **Cartographic Placement & Restraint:**
   - Clouds are **accent atmosphere**, never clutter: 1–3 wispy alpine cloud banks positioned over secondary valleys/flanks or open sky margins.
   - **HARD ZERO-OCCLUSION RULE:** Clouds may NEVER obscure the target ski lodge/resort summit, primary town names (e.g., Deadwood, Lead, Terry Peak, Silverton, Wolf Creek Pass), map titles, scale bars, or legend swatch boxes.
   - Clouds must look genuinely photographic and wispy at **1:1 pixel zoom**—soft luminous sunlit tops, subtle cool-blue undersides, real soft ground shadows matching the exact sun azimuth. If a cloud looks like a cotton ball, grey smudge, opaque white sticker, or hard-edged blob → **AUTOMATIC HARD VETO**.

---

## 3. Mandatory 4-Agent Adversarial QA Chain (Single-Map Oversight)

Every map conversation MUST run an independent, adversarial multi-agent review where agents **inspect raw files/pixels directly**, **message each other directly**, and hold **binding VETO authority**. The Coordinator may NEVER self-approve or present an unvetted render to the owner.

| Agent Role | Conversation / Subagent Responsibility | Mandatory Inputs Inspected Directly | Reports To |
| :--- | :--- | :--- | :--- |
| **1. Builder / Coordinator** | Adds edition to `vintage-relief-catalog.json`, syncs notebook to Drive, runs Colab L4 `RUN_MODE = "DRAFT"` (`2700×3600` or `3600×2700`), exports QA bundle + `1:1` crops of ALL swatch columns, edges, peaks, and clouds. | Raw USGS PDF, Colab logs, `qa_report.json`, all QA images. | Triggers Visual QA + Tier 1 |
| **2. Ruthless 1:1 Visual QA (`ruthless-1to1-visual-qa`)** | Zooms into every swatch rectangle at `1:1` & `2×`, checks all 4 outer sheet edges, checks DEM seam continuity, checks typography legibility, and inspects every cloud bank for realism & zero label occlusion. Applies the *"Does this look generic, awkward, or like AI slop?"* test. | `qa_01`, `qa_02`, `qa_03`, `qa_04`, plus dedicated `1:1` swatch/edge/cloud crops via `read_file`. | Messages **QA Tier 1** + **Coordinator** |
| **3. QA Tier 1 — Prompt & Delivery Auditor (`qa-tier1-prompt-auditor`)** | Line-by-line audit of every owner requirement + Gates A–E against raw files, hashes, logs, and rendered pixels. Never trusts Coordinator claims. Flags every missed swatch, offset rectangle, shortcut, unverified metric, or bad cloud in blunt terms. | Prompt, `VINTAGE_RELIEF_QA_SPEC.md`, code diff, `qa_report.json`, Visual QA crops. | Messages **QA Tier 2** + **Coordinator** |
| **4. QA Tier 2 — Adversarial Meta-Auditor (`qa-tier2-meta-auditor`)** | Independently audits **Tier 1's report AND re-inspects the raw rendered crops and code directly**. Specifically hunts for defects Tier 1 softened, missed, or rubber-stamped. | Tier 1 report + raw QA images + `universal_vintage_extractor.py` / `build-vintage-relief-colab.py`. | Messages **QA Tier 3** + **Coordinator** |
| **5. QA Tier 3 — Oversight Enforcer (`qa-tier3-enforcer`)** | Verifies Tier 1 & Tier 2 actually performed concrete pixel/code inspection (rejects boilerplate/LARP audits and forces re-inspection). Issues final binding **`PASS`** or **`VETO`** before the Coordinator may show the DRAFT to the owner. | Tier 1 + Tier 2 reports + direct spot-check of critical `1:1` crops & SHA-256 hashes. | Issues binding **PASS / VETO** to **Coordinator** |

### Hard Stop Rules
- **Any single VETO from Visual QA, Tier 1, Tier 2, or Tier 3 BLOCKS presentation to the owner.** The Builder must fix the root cause universally, re-render on Colab L4, and run **Pass 2** through the full chain until Tier 3 issues an explicit **PASS**.
- **DRAFT before MASTER:** Only present `RUN_MODE = "DRAFT"` proofs + a saved `<edition_id>_presentation_gate_review.md` (with exact SHA-256 hashes, swatch count `N/N`, DEM metrics, and honest disclosed minor notes). Do NOT run `RUN_MODE = "MASTER"` (`300 DPI`) until the owner approves the DRAFT.
