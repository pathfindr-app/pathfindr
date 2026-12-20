#!/usr/bin/env python3
"""Pathfindr Vintage Relief — Enforced Gemini Vision QA Critic Gate.

Inspects Colab L4 GPU QA proof sheets:
  - qa_01_registration_check.jpg
  - qa_02_3d_mask_overlay.jpg
  - qa_04_macro_crops_draft.jpg (or qa_04_macro_crops_master.jpg / qa_04_macro_crops.jpg)
  - qa_03_draft_preview.jpg (optional full-sheet composition & colophon check)
  - qa_report.json (quantitative IoU, mask stats, exposure clipping)

Evaluates against Pathfindr's strict archival relief rubric (NW 312 deg golden-hour
raking sun casting SE shadows, all 3D legend tiles, 3D inset plinths + local 3DEP DEM,
full-width & mini volcanic cross-sections, warm rag paper, sharp typography, and
discreet EB Garamond colophon) and writes a hard PASS/FAIL `qa_critic_verdict.json`
with exact `recommended_overrides` BEFORE `RUN_MODE = "MASTER"` is permitted.

Uses the current `google-genai` Python SDK (`client.interactions.create`,
default model `gemini-4-hydrogen`).

Usage:
  export GEMINI_API_KEY=...
  python3 scripts/qa_vintage_relief_critic.py --qa-dir /path/to/oahu_1938/qa
  python3 scripts/qa_vintage_relief_critic.py --qa-dir /path/to/maui_1942/qa --edition-id maui_1942 --model gemini-4-neon
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_MODEL = "gemini-4-hydrogen"

CRITERION_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "status": {"type": "string", "enum": ["PASS", "WARN", "FAIL"]},
        "evidence": {"type": "string"},
        "fix": {"type": "string"},
    },
    "required": ["status", "evidence", "fix"],
}

QA_VERDICT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["PASS", "FAIL"]},
        "master_render_permitted": {"type": "boolean"},
        "ai_slop_check": {
            "type": "object",
            "properties": {
                "status": {"type": "string", "enum": ["PASS", "FAIL"]},
                "assessment": {"type": "string"},
            },
            "required": ["status", "assessment"],
        },
        "summary": {"type": "string"},
        "criteria": {
            "type": "object",
            "properties": {
                "coastline_registration": CRITERION_SCHEMA,
                "legend_swatch_tiles": CRITERION_SCHEMA,
                "detail_insets_and_dem": CRITERION_SCHEMA,
                "volcanic_cross_sections": CRITERION_SCHEMA,
                "shadow_consistency_nw_312": CRITERION_SCHEMA,
                "paper_warmth_and_ocean": CRITERION_SCHEMA,
                "typography_and_shadow_legibility": CRITERION_SCHEMA,
                "framing_and_colophon": CRITERION_SCHEMA,
                "volumetric_clouds": CRITERION_SCHEMA,
            },
            "required": [
                "coastline_registration",
                "legend_swatch_tiles",
                "detail_insets_and_dem",
                "volcanic_cross_sections",
                "shadow_consistency_nw_312",
                "paper_warmth_and_ocean",
                "typography_and_shadow_legibility",
                "framing_and_colophon",
                "volumetric_clouds",
            ],
        },
        "recommended_overrides": {
            "type": "object",
            "properties": {
                "land_exaggeration": {"type": ["number", "null"]},
                "coastal_plinth_m": {"type": ["number", "null"]},
                "tile_height_m": {"type": ["number", "null"]},
                "inset_plinth_m": {"type": ["number", "null"]},
                "inset_dem_exaggeration": {"type": ["number", "null"]},
                "cross_section_height_m": {"type": ["number", "null"]},
                "mini_cross_section_height_m": {"type": ["number", "null"]},
                "sun_azimuth_deg": {"type": ["number", "null"]},
                "sun_elevation_deg": {"type": ["number", "null"]},
                "sun_angle_deg": {"type": ["number", "null"]},
                "flat_field_leveling": {"type": ["number", "null"]},
                "shadow_gamma": {"type": ["number", "null"]},
                "shadow_floor": {"type": ["number", "null"]},
                "cloud_opacity": {"type": ["number", "null"]},
                "cloud_base_tau": {"type": ["number", "null"]},
            },
            "required": [
                "land_exaggeration",
                "coastal_plinth_m",
                "tile_height_m",
                "inset_plinth_m",
                "inset_dem_exaggeration",
                "cross_section_height_m",
                "mini_cross_section_height_m",
                "sun_azimuth_deg",
                "sun_elevation_deg",
                "sun_angle_deg",
                "flat_field_leveling",
                "shadow_gamma",
                "shadow_floor",
                "cloud_opacity",
                "cloud_base_tau",
            ],
        },
        "blocking_issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "verdict",
        "master_render_permitted",
        "ai_slop_check",
        "summary",
        "criteria",
        "recommended_overrides",
        "blocking_issues",
    ],
}


def _encode_image_jpeg(path: Path, max_long_px: int = 2048, quality: int = 90) -> str:
    """Load image, downscale conservatively if > max_long_px, return base64 JPEG."""
    try:
        from PIL import Image
    except ImportError:
        return base64.b64encode(path.read_bytes()).decode("ascii")

    Image.MAX_IMAGE_PIXELS = None
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        long_edge = max(w, h)
        if long_edge > max_long_px:
            scale = max_long_px / float(long_edge)
            rgb = rgb.resize((int(round(w * scale)), int(round(h * scale))), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=quality, subsampling=0)
        return base64.b64encode(buf.getvalue()).decode("ascii")


def discover_qa_artifacts(qa_dir: Path) -> dict[str, Path | None]:
    """Locate standard Pathfindr Vintage Relief QA proofs in a QA directory."""
    macro_candidates = [
        qa_dir / "qa_04_macro_crops_draft.jpg",
        qa_dir / "qa_04_macro_crops_master.jpg",
        qa_dir / "qa_04_macro_crops.jpg",
    ]
    macro = next((p for p in macro_candidates if p.exists()), None)

    preview_candidates = [
        qa_dir / "qa_03_draft_preview.jpg",
        qa_dir.parent / f"{qa_dir.parent.name}_draft_preview_2400px.jpg",
        qa_dir.parent / f"{qa_dir.parent.name}_master_preview_2400px.jpg",
    ]
    preview = next((p for p in preview_candidates if p.exists()), None)

    return {
        "registration": qa_dir / "qa_01_registration_check.jpg" if (qa_dir / "qa_01_registration_check.jpg").exists() else None,
        "mask_overlay": qa_dir / "qa_02_3d_mask_overlay.jpg" if (qa_dir / "qa_02_3d_mask_overlay.jpg").exists() else None,
        "macro_crops": macro,
        "preview": preview,
        "clouds_1to1": qa_dir / "qa_06_clouds_1to1.jpg" if (qa_dir / "qa_06_clouds_1to1.jpg").exists() else None,
        "qa_report": qa_dir / "qa_report.json" if (qa_dir / "qa_report.json").exists() else None,
    }


def build_critic_prompt(edition_id: str, qa_report: dict[str, Any] | None) -> str:
    report_str = json.dumps(qa_report, indent=2) if qa_report else "{}"
    is_inland = bool(
        qa_report
        and (
            qa_report.get("registration_mode") == "inland"
            or (qa_report.get("registration") or {}).get("registration_mode") == "inland"
        )
    )
    lighting = (qa_report or {}).get("lighting") or {}
    sun_az = float(lighting.get("sun_azimuth_deg", 312.0)) % 360.0
    sh_az = (sun_az + 180.0) % 360.0
    dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
    sun_card = dirs[int(round(sun_az / 22.5)) % 16]
    sh_card = dirs[int(round(sh_az / 22.5)) % 16]
    sh_vec = (
        "down-right" if 90.0 <= sh_az < 180.0
        else ("up-right" if 0.0 <= sh_az < 90.0 else ("down-left" if 180.0 <= sh_az < 270.0 else "up-left"))
    )
    extrude_xs = bool(lighting.get("extrude_bottom_cross_sections", False))

    reg_img_desc = (
        "Cyan 3DEP ridges/valleys & magenta neatline quad overlaid on the untouched vintage scan."
        if is_inland else
        "Cyan NAD83 shoreline contour & magenta neatline box overlaid on the untouched vintage scan."
    )
    reg_crit = (
        "Mode B inland USGS GeoTIFF/polyconic neatline DEM lock (`valid_dem_frac >= 0.95`, `min_det_j >= 0.25`, `folded_pixels == 0`, cyan 3DEP ridges/rivers/lakes align tightly with map contours, zero shifted relief)"
        if is_inland else
        "Does the cyan shoreline lock tightly to the historic coast (`IoU >= 0.97`, `min_det_j >= 0.25`, `folded_pixels == 0`, `ocean_spillover <= 1.0%`, no shifted coastal plinth shadow, no clipped capes/peninsulas)?"
    )
    paper_crit = (
        "Are archival warm rag paper margins & mat clean with zero white scanner slivers, binder punch holes, or grey mud, and are clouds either OFF or crisp billowing cumulus only?"
        if is_inland else
        "Does the ocean remain flat (`z = 0`), clean, warm archival cream rag paper (`~#D8D4CB`) with zero grey mud, harsh scanner fold seams, or synthetic blue water?"
    )
    xs_crit = (
        "Are ALL bottom volcanic cross-sections AND any mini cross-sections beneath insets captured cleanly (including jagged mountain profiles & red/vermilion magma domes) without absorbing floating black text labels above the horizon?"
        if extrude_xs else
        "Cross-section extrusion is disabled (`extrude_bottom_cross_sections = false`): verify bottom cross-sections/margins stay cleanly flat and mark `\"PASS\"` (N/A)."
    )

    return f"""You are the Pathfindr Maps Master Printmaker & Cartographic QA Critic.
You MUST fail closed on visual quality before allowing a 300 DPI Prodigi print master render (`RUN_MODE = "MASTER"`).

Edition under review: `{edition_id}`
Registration Mode: `{"Mode B Inland National Park" if is_inland else "Mode A Island"}`
Configured Sun Rig: `{sun_card} {sun_az:.0f} deg` -> shadows MUST cast **`{sh_card}` ({sh_vec})**
Quantitative QA telemetry (`qa_report.json`):
```json
{report_str}
```

You are inspecting the following proof images attached in order:
1. `qa_01_registration_check.jpg` — {reg_img_desc}
2. `qa_02_3d_mask_overlay.jpg` — Color-coded 3D extrusion mask overlay:
   - Green = Main Terrain 3DEP DEM
   - Gold / Orange boxes = 3D Legend Swatch Tiles
   - Magenta boxes (+ "DEM" badge if local 3DEP terrain locked) = 3D Detail Inset Maps
   - Cyan = Full-width Bottom Volcanic Cross-Section(s)
   - Teal-Blue = Mini Cross-Sections (e.g. beneath detail insets)
3. `qa_04_macro_crops.jpg` — 6-panel 100% detail crops across key peaks/valleys, legend tiles, insets, cross-sections, and cartouche/margin.
4. Optional `qa_03_draft_preview.jpg` — Full-sheet rendered draft showing lighting direction, paper warmth, framing, and bottom colophon.
5. Optional `qa_06_clouds_1to1.jpg` — 1:1 native-pixel volumetric cloud and SE ground-shadow proof crops when `volumetric_clouds = true`.

Evaluate STRICTLY against ALL 10 quality checks below (9 `criteria` + `ai_slop_check`). Mark `"FAIL"` if any visible defect would hurt a $180 museum-grade print:
1. `coastline_registration`: {reg_crit}
2. `legend_swatch_tiles`: If rock swatches/tiles exist, are ALL boxes snapped cleanly (`<= 1 px`) to all 4 outer black ink borders in `qa_02` and `qa_04` with zero false-positive text blocks and crisp physical 3D shadows? (If 0 swatches on a pure topo quad, mark `"PASS"` with note `"No legend swatch boxes on this sheet."`)
3. `detail_insets_and_dem`: If this edition has framed detail inset maps (`has_3d_insets = true`, e.g. Maui Insert A/B), is every inset captured on a raised 3D plinth AND showing real local 3DEP relief on top? (If `has_3d_insets = false`, mark `"PASS"` with note `"Edition has no framed detail insets."`)
4. `volcanic_cross_sections`: {xs_crit}
5. `shadow_consistency_nw_312`: (Evaluate against THIS edition's configured sun rig!) Do ALL 3D shadows (main terrain, plinth/border, legend tiles, insets, cross-sections) cast consistently toward **`{sh_card}` ({sh_vec})** from the configured `{sun_card} {sun_az:.0f} deg` golden-hour raking sun (warm sunlit faces, cool slate-indigo shadow fill, zero relief inversion)?
6. `paper_warmth_and_ocean`: {paper_crit}
7. `typography_and_shadow_legibility`: Are vintage engraved place names, contours, and small labels crisp and legible even inside deep valleys (no crushed black shadows, no blown-out highlights)?
8. `framing_and_colophon`: Are all neatlines safely inside Prodigi frame rebate margins? If the discreet `EB Garamond` colophon (`PATHFINDR MAPS · ARCHIVAL RELIEF EDITION`) is enabled, is it cleanly tucked outside the bottom neatline in muted sepia-charcoal ink without colliding with any map ink?
9. `volumetric_clouds`: If `volumetric_clouds = false`, mark `"PASS"` (N/A). If `volumetric_clouds = true`, verify Gate E CC0 OpenVDB clouds: crisp wispy sunlit tops harmonized to warm rag paper white, soft cool undersides, matching SE soft-penumbra ground shadows, ZERO cotton balls/grey smudge halos/voxel ripples, ZERO label/peak/border occlusion!
10. `ai_slop_check`: Ask bluntly — "Does this look generic, awkward, or like AI slop?" Mark `"FAIL"` if anything looks synthetic, smudged, misaligned, or unpolished.

Populate `recommended_overrides` with ONLY concrete numeric values for parameters that need adjustment (leave unchanged parameters as `null`).
Return ONLY valid JSON matching the required schema."""


def evaluate_qa_dir(
    qa_dir: Path,
    edition_id: str | None = None,
    model: str = DEFAULT_MODEL,
    api_key: str | None = None,
    out_path: Path | None = None,
) -> dict[str, Any]:
    """Run Gemini Vision QA Critic against a QA directory and write `qa_critic_verdict.json`."""
    try:
        from google import genai
    except ImportError as exc:
        raise RuntimeError(
            "google-genai SDK (>=3.8.0) is required. Install via: pip install -U google-genai"
        ) from exc

    key = api_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not key:
        raise RuntimeError("Missing GEMINI_API_KEY (or GOOGLE_API_KEY) environment variable.")

    artifacts = discover_qa_artifacts(qa_dir)
    required = ("registration", "mask_overlay", "macro_crops")
    missing = [k for k in required if artifacts[k] is None]
    if missing:
        raise FileNotFoundError(
            f"Missing required QA proof image(s) in {qa_dir}: {', '.join(missing)}"
        )

    qa_report: dict[str, Any] | None = None
    if artifacts["qa_report"] is not None:
        qa_report = json.loads(artifacts["qa_report"].read_text(encoding="utf-8"))

    resolved_edition = edition_id or (qa_report or {}).get("edition_id") or qa_dir.parent.name
    prompt = build_critic_prompt(resolved_edition, qa_report)

    input_blocks: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
    inspected_files: list[str] = []
    clouds_enabled = True
    if qa_report is not None and isinstance(qa_report.get("clouds"), dict):
        clouds_enabled = bool(qa_report["clouds"].get("volumetric_clouds", True))

    for label, key_name in (
        ("qa_01_registration_check.jpg", "registration"),
        ("qa_02_3d_mask_overlay.jpg", "mask_overlay"),
        ("qa_04_macro_crops.jpg", "macro_crops"),
        ("qa_03_draft_preview.jpg", "preview"),
        ("qa_06_clouds_1to1.jpg", "clouds_1to1"),
    ):
        if key_name == "clouds_1to1" and not clouds_enabled:
            continue
        img_path = artifacts[key_name]
        if img_path is None:
            continue
        input_blocks.append({"type": "text", "text": f"Image: {label} ({img_path.name})"})
        input_blocks.append({
            "type": "image",
            "mime_type": "image/jpeg",
            "data": _encode_image_jpeg(img_path),
        })
        inspected_files.append(str(img_path))

    client = genai.Client(api_key=key)
    interaction = client.interactions.create(
        model=model,
        input=input_blocks,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": QA_VERDICT_SCHEMA,
        },
    )

    raw_text = interaction.output_text or ""
    verdict_obj: dict[str, Any] = json.loads(raw_text)

    # Hard fail-closed enforcement in Python regardless of model optimism
    failing_criteria = [
        name
        for name, item in verdict_obj.get("criteria", {}).items()
        if item.get("status") == "FAIL"
    ]
    slop_failed = verdict_obj.get("ai_slop_check", {}).get("status") != "PASS"
    if failing_criteria or slop_failed:
        verdict_obj["verdict"] = "FAIL"
        verdict_obj["master_render_permitted"] = False
        existing_blockers = list(verdict_obj.get("blocking_issues") or [])
        for fc in failing_criteria:
            tag = f"Criterion FAIL: {fc}"
            if not any(fc in b for b in existing_blockers):
                existing_blockers.append(tag)
        if slop_failed and not any("slop" in b.lower() for b in existing_blockers):
            existing_blockers.append("AI slop visual inspection gate failed.")
        verdict_obj["blocking_issues"] = existing_blockers
    else:
        verdict_obj["verdict"] = "PASS"
        verdict_obj["master_render_permitted"] = True

    # Keep only non-null overrides in a convenient copy-pasteable dict
    clean_overrides = {
        k: v
        for k, v in (verdict_obj.get("recommended_overrides") or {}).items()
        if v is not None
    }
    verdict_obj["active_override_patch"] = clean_overrides
    verdict_obj["metadata"] = {
        "edition_id": resolved_edition,
        "model": model,
        "inspected_files": inspected_files,
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
    }

    target_out = out_path or (qa_dir / "qa_critic_verdict.json")
    target_out.write_text(json.dumps(verdict_obj, indent=2), encoding="utf-8")
    return verdict_obj


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run Pathfindr Vintage Relief Gemini Vision QA Critic Gate."
    )
    parser.add_argument(
        "--qa-dir",
        required=True,
        type=Path,
        help="Path to edition QA folder containing qa_01, qa_02, qa_04, and qa_report.json",
    )
    parser.add_argument("--edition-id", default=None, help="Edition ID override (e.g. oahu_1938)")
    parser.add_argument("--model", default=DEFAULT_MODEL, help=f"Gemini model (default: {DEFAULT_MODEL})")
    parser.add_argument("--out", default=None, type=Path, help="Output JSON verdict path")
    args = parser.parse_args()

    try:
        verdict = evaluate_qa_dir(
            qa_dir=args.qa_dir,
            edition_id=args.edition_id,
            model=args.model,
            out_path=args.out,
        )
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    edition_id = verdict["metadata"]["edition_id"]
    print("=" * 76)
    print(f"PATHFINDR VISION QA CRITIC — {edition_id} — VERDICT: {verdict['verdict']}")
    print("=" * 76)
    print(f"Summary      : {verdict['summary']}")
    print(f"AI Slop Check: {verdict['ai_slop_check']['status']} — {verdict['ai_slop_check']['assessment']}")
    print(f"Master Gate  : {'UNLOCKED (MASTER permitted)' if verdict['master_render_permitted'] else 'LOCKED (Revise & re-run DRAFT)'}")
    print("\nCriteria:")
    for name, c in verdict["criteria"].items():
        print(f"  [{c['status']:4s}] {name:34s} | {c['evidence']}")
        if c["status"] != "PASS" and c.get("fix"):
            print(f"         -> Fix: {c['fix']}")

    if verdict.get("blocking_issues"):
        print("\nBlocking Issues:")
        for b in verdict["blocking_issues"]:
            print(f"  - {b}")

    patch = verdict.get("active_override_patch") or {}
    if patch:
        print(f"\nSuggested Cell 1 EDITION_OVERRIDES['{edition_id}']:")
        print(json.dumps(patch, indent=2))

    out_file = args.out or (args.qa_dir / "qa_critic_verdict.json")
    print(f"\nSaved verdict JSON -> {out_file}")
    return 0 if verdict["verdict"] == "PASS" else 2


if __name__ == "__main__":
    raise SystemExit(main())
