---
name: pathfindr-vintage-relief
description: >-
  Repeatable Google Colab G4 (RTX PRO 6000 Blackwell, L4 fallback) GPU studio,
  exclusive single-GPU render queue, Blender .blend owner handoff workflow, and
  Adversarial Visual QA for Pathfindr 3D raytraced vintage USGS geologic &
  topographic relief prints (Hawaii islands + Mainland ski lodges / National
  Parks / USGS Folios). Trigger whenever building, registering, or QA-gating
  any vintage 3D relief map or Colab GPU Cycles render.
---

# Pathfindr Vintage Relief Studio (`v2.1` — `.blend` Handoff + Colab G4 Queue)

> **Mandatory Spec:** Always read `prints/VINTAGE_RELIEF_QA_SPEC.md`, `prints/ARTWORK_PRESENTATION_GATE.md`, and `prints/CARTOGRAPHIC_LABELING.md` before building or presenting any edition.

## 1. Default Owner Handoff Workflow (`.blend` → Google Drive `Blender_Studio/`)
Going forward, Kyle finishes final relief height/exaggeration, lighting, color correction, and optional clouds directly in **Blender** on his dedicated laptop using the `Pathfindr Relief Studio` add-on (`blender-addon/pathfindr_relief_studio.zip`).
- **Agent Role:** Acquire/clean the vintage USGS scan, verify geospatial DEM registration (`detJ > 0`, `folded = 0`, clean coastline/neatline fit), lock 1px 3D legend swatches/insets, and export a self-contained **`.blend` file** (packed texture + live Geometry Nodes relief rig + `Carto_3D_Cards` + lighting rig):
  ```bash
  output/vintage-relief-blends/_venv/bin/python scripts/build_vintage_relief_blend.py --editions <edition_id>
  ```
- **Deliver to Drive:** Upload the verified `.blend` to `MyDrive/Pathfindr_Relief_Studio/Blender_Studio/` (Drive folder ID `167DFhubVrzoN6_EmT2XCH9fVeBvtG9Dr`, `https://drive.google.com/drive/folders/167DFhubVrzoN6_EmT2XCH9fVeBvtG9Dr`) and send Kyle the clickable Google Drive link.
- **Do NOT loop endlessly on Colab Cycles passes** tweaking subjective sun warmth, exposure, clouds, or color grading when a clean `.blend` handoff is ready.

## 2. Colab G4 GPU, Blender 4.5 LTS & Exclusive Single-GPU Queue (Mandatory)
Whenever running any Colab GPU Cycles render on `pathfindr.game@gmail.com`:
- **Strict Single-GPU Lease (`MAX_CONCURRENT_COLAB_GPUS = 1`):** Never connect a Colab GPU runtime or click `Run all` without first acquiring the lock:
  ```bash
  python scripts/colab_queue.py acquire --edition <edition_id> --cid "$ANTIGRAVITY_CONVERSATION_ID" --notebook-url <url> --gpu G4
  ```
  - Exit code `0` = `GRANTED`.
  - Exit code `2` = `DENIED` → Do NOT touch Chrome/Colab or terminate another agent's runtime. Enqueue with `python scripts/colab_queue.py enqueue --edition <edition_id> --cid "$ANTIGRAVITY_CONVERSATION_ID" --notebook-url <url> --title "<title>"` and wait.
- **Mandatory Disconnect-Before-Release:** Immediately after finishing (or on pause/failure), click **`Runtime -> Disconnect and delete runtime`** in Colab so zero zombie sessions linger, then run:
  ```bash
  python scripts/colab_queue.py release --edition <edition_id> --outcome <draft_qa_passed|master_done|paused_oauth|failed> --runtime-disconnected true
  ```
- **Hardware Standard:** Target **G4 GPU** (`NVIDIA RTX PRO 6000 Blackwell`, 96 GB VRAM, `gpuType: "G4"`) with **Blender 4.5.17 LTS** (`https://download.blender.org/release/Blender4.5/blender-4.5.17-linux-x64.tar.xz`) for native Blackwell `sm_120` OptiX RT-core rendering. Fall back to **L4** only if G4 capacity is unavailable. Never run Cycles on **T4**, **A100**, or **H100**.
- **Google Drive / OAuth "Allow" Escalation:** If Colab prompts for Google Drive OAuth "Allow" that the agent cannot click, immediately ping Kyle via `hermes-telegram`, keep the Chrome 9229 tab focused, and wait cleanly for approval.
- **Clickable Preview Links Only:** Always share clickable Google Drive links (`https://drive.google.com/file/d/<file_id>/view`) and/or Tailscale gallery links (`https://kylepc.tail276c7c.ts.net:8788/`) — never unclickable raw local paths alone.

## 3. Core Cartographic Design DNA (Never Compromise)
1. **Preserve Authentic Analog Warmth:** Genuine public-domain USGS lithograph scans (`pubs.usgs.gov`, NGMDB, UH eVols, Library of Congress, David Rumsey, `>= 5,500 px` native). Gentle flat-field scanner leveling (`0.40–0.45`) and cosine outer-edge feathering to remove slivers/punch holes while keeping warm rag-paper grain.
2. **Warp the DEM onto the Scan (Never Warp the Scan):** Warp modern **USGS 3DEP 1/3-arcsecond (~10 m) DEM** onto unresampled scan pixels via sub-pixel coastline registration (**Mode A: Islands**) or 4-corner polyconic/graticule neatline registration (**Mode B: Inland USGS Folios / Quads**, `detJ = 1.00`, `0` folded cells).
3. **1px-Locked 3D Pop-Offs:** Extract every `EXPLANATION` / `LEGEND` swatch tile via `scripts/lib/universal_vintage_extractor.py` (`_snap_box_to_4side_ink_border`, `<= 1 px` alignment on all 4 black-ink borders, `N/N` detected, zero phantom cards) + raised museum plinth insets (`card_height_m ~ 280 m`) and Mode A volcanic cross-sections.
4. **Signature Lighting & Optional CC0 Clouds:** Default NW Golden-Hour sun (`312°` az, `24°` el, `5.0°` soft disc, warm `(1.0, 0.90, 0.73)`, energy `2.70`; spine-perpendicular override `240°`/`225°` when range runs NW–SE), slate-indigo sky fill `(0.66, 0.74, 0.88)` `0.50`, matte rag paper BSDF (`Roughness 0.93`, `Specular 0.08`). Clouds (when requested) must be **CC0 OpenVDB** only (never CC BY-SA like Disney `wdas_cloud.vdb`) and never occlude summits, titles, or legends.

## 4. Key Repo Files & QA Gate
- Catalogs: `scripts/vintage-relief-catalog.json`, `scripts/modern-geologic-catalog.json`
- Builders: `scripts/build_vintage_relief_blend.py`, `scripts/build-vintage-relief-colab.py`, `scripts/lib/universal_vintage_extractor.py`
- QA Critic & Gallery: `scripts/qa_vintage_relief_critic.py`, `scripts/serve_render_gallery.py`, `vintage-map-scout/index.html`
- Before presenting any DRAFT/MASTER render or running `RUN_MODE = "MASTER"`, pass `adversarial-qa-gate` (`ruthless-1to1-visual-qa` + Tier 1–3) on `1:1` and `2x` macro crops and save `<edition_id>_presentation_gate_review.md`.
