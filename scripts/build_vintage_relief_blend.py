#!/usr/bin/env python3
"""
Pathfindr Vintage Relief — Local `.blend` Studio Generator
==========================================================
Builds interactive, non-destructive `.blend` files for Pathfindr Vintage Relief
catalog editions using the exact verified geospatial registration, USGS 3DEP DEM
warping, universal 1px-locked card extraction, and archival flat-field leveling
from `scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb`.

Each generated `.blend` file lives in:
    /Users/bradleyarakaki/Desktop/Pathfindr/output/vintage-relief-blends/<edition_id>.blend

Usage:
    output/vintage-relief-blends/_venv/bin/python scripts/build_vintage_relief_blend.py --editions mt_rainier_1924_topo glacier_1959_geology
    output/vintage-relief-blends/_venv/bin/python scripts/build_vintage_relief_blend.py --all
"""

import argparse
import json
import math
import subprocess
import sys
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

Image.MAX_IMAGE_PIXELS = None

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
CATALOG_PATH = REPO_ROOT / "scripts" / "vintage-relief-catalog.json"
NOTEBOOK_PATH = REPO_ROOT / "scripts" / "colab" / "Pathfindr_Vintage_Relief_Studio_L4.ipynb"
BLENDER_SCENE_SCRIPT = REPO_ROOT / "scripts" / "lib" / "blender_relief_scene_builder.py"
DEFAULT_OUT_DIR = REPO_ROOT / "output" / "vintage-relief-blends"
BLENDER_BIN = "/opt/homebrew/bin/blender"


def load_catalog() -> dict:
    return json.loads(CATALOG_PATH.read_text())


def build_edition_cfg(catalog: dict, edition_id: str) -> dict:
    ed = catalog["editions"][edition_id]
    cfg = {
        **catalog["default_lighting"],
        **catalog["default_relief"],
        **catalog.get("default_clouds", {}),
        **ed,
        "edition_id": edition_id,
        "run_mode": "DRAFT",
        "use_sam2": False,
    }
    return cfg


def load_notebook_pipeline_namespace(out_dir: Path, configs: dict) -> dict:
    """Load exact Cell 3-6 functions from Pathfindr_Vintage_Relief_Studio_L4.ipynb into a local namespace."""
    nb = json.loads(NOTEBOOK_PATH.read_text())

    cache_root = out_dir / "_cache"
    scan_cache = cache_root / "vintage-scans-cache"
    fonts_cache = cache_root / "fonts"
    clouds_vdb_dir = cache_root / "assets" / "clouds_vdb"
    work_root = out_dir / "_work"
    shared_work = work_root / "_shared"

    for d in (cache_root, scan_cache, fonts_cache, clouds_vdb_dir, cache_root / "vintage-relief", work_root, shared_work):
        d.mkdir(parents=True, exist_ok=True)

    # Make scripts/lib importable for universal_vintage_extractor
    lib_dir = str(REPO_ROOT / "scripts" / "lib")
    if lib_dir not in sys.path:
        sys.path.insert(0, lib_dir)

    ns = {
        "__name__": "pathfindr_local_pipeline",
        "DRIVE_ROOT": cache_root,
        "SCAN_CACHE": scan_cache,
        "FONTS_CACHE": fonts_cache,
        "CLOUDS_VDB_DIR": clouds_vdb_dir,
        "WORK_ROOT": work_root,
        "SHARED_WORK": shared_work,
        "GLOBAL_SAM_MODEL": None,
        "USE_SAM2": False,
        "RUN_MODE": "DRAFT",
        "CONFIGS": configs,
        "EDITIONS_TO_RUN": [],  # Prevent top-level loops in notebook cells from auto-firing
        "BATCH_STATE": {eid: {"status": "PENDING", "note": ""} for eid in configs},
    }

    for cell_idx in (3, 4, 5, 6):
        src = "".join(nb["cells"][cell_idx]["source"])
        exec(compile(src, f"Pathfindr_Vintage_Relief_Studio_L4.ipynb#cell{cell_idx}", "exec"), ns)

    return ns


def prepare_blender_attributes(cfg: dict, work: Path, reg: dict, meta: dict, mesh_long: int):
    """
    Compute exact un-exaggerated 1x float32 vertex attribute arrays matching Stage 7:
      - blend_dem_rel_km.npy   (1x relative elevation in km, bleed-extended + card-cutout)
      - blend_dem_norm.npy     (0..1 normalized elevation, bleed-extended + card-cutout)
      - blend_plinth_mask.npy  (0..1 smooth architectural plinth mask)
    So Blender's Geometry Nodes evaluates the EXACT Pathfindr relief equation live!
    """
    AW, AH = int(meta["analysis_w"]), int(meta["analysis_h"])

    boxes_src = (work / "card_boxes.json") if (work / "card_boxes.json").exists() else (work / "universal_extraction.json")
    raw_boxes = json.loads(boxes_src.read_text()) if boxes_src.exists() else {}
    sym_px = raw_boxes.get("symbol_tiles", [])
    rock_px = raw_boxes.get("rock_swatches", [])
    inset_px = raw_boxes.get("insets_boxes", [])

    z_dem = np.load(work / "island_dem_analysis.npy").astype(np.float32)
    nad83_mask = (np.load(work / "island_mask_analysis.npy") > 0).copy()
    is_inland = cfg.get("registration_mode", "island") == "inland"

    card_keep_an = np.ones((AH, AW), dtype=np.float32)
    if is_inland:
        for _bx, _by, _bw, _bh in (sym_px + rock_px + inset_px):
            _p = 3
            card_keep_an[
                max(0, int(_by) - _p) : min(AH, int(_by + _bh) + _p),
                max(0, int(_bx) - _p) : min(AW, int(_bx + _bw) + _p),
            ] = 0.0

    mesh_s = float(mesh_long) / float(max(AW, AH))
    MW, MH = int(round(AW * mesh_s)), int(round(AH * mesh_s))

    z_dem_m = cv2.resize(z_dem, (MW, MH), interpolation=cv2.INTER_LINEAR)
    land_m_outer = cv2.resize(nad83_mask.astype(np.float32), (MW, MH), interpolation=cv2.INTER_LINEAR)
    land_bevel_outer = gaussian_filter(land_m_outer, sigma=1.8 * mesh_s).astype(np.float32)

    is_sea_level_zero = bool(cfg.get("sea_level_zero", False))
    stepped_tint_resolved = (
        json.loads((work / "stepped_tint_bars_resolved.json").read_text())
        if (work / "stepped_tint_bars_resolved.json").exists()
        else []
    )
    exag_cfg = max(0.1, float(cfg["land_exaggeration"]))
    nl_cfg = float(cfg["nonlinear_lift"])

    if is_sea_level_zero:
        # Mode C (Sea-Level-Zero Topo-Bathymetric + Framed Bathymetric Insets + Recessed Bathy Tints):
        # Bake the exact Stage 7 signed sea-level-zero heightfield normalized by `land_exaggeration` into
        # `dem_rel_km` (with dem_norm=0, plinth_mask=0) so Blender's live `Exaggeration` Geometry Nodes slider
        # reproduces the exact verified Cycles topo-bathy + inset + recessed bathy tints at default Exaggeration
        # and scales the entire 3D archipelago & seafloor depth smoothly in real time!
        main_b = land_m_outer > 0.5
        main_soft = np.clip(gaussian_filter(main_b.astype(np.float32), sigma=max(0.8, 1.3 * mesh_s)), 0.0, 1.0)
        z_land_raw = np.where(main_b & (z_dem_m > 0.0), z_dem_m, 0.0).astype(np.float32)
        z_max_l = max(1.0, float(z_land_raw.max()))
        z_land_boost = np.where(
            z_land_raw > 0.0,
            z_land_raw + nl_cfg * z_max_l * np.power(np.clip(z_land_raw / z_max_l, 0.0, 1.0), 0.62),
            0.0,
        )
        coastal_step_m = float(cfg.get("coastal_plinth_m", 180.0))
        land_edge_s = np.clip(gaussian_filter((main_b & (z_dem_m > 0.0)).astype(np.float32), sigma=max(0.8, 1.1 * mesh_s)), 0.0, 1.0)
        z_land_km = (z_land_boost * exag_cfg + land_edge_s * coastal_step_m) / 1000.0

        d_ocean = np.where(main_b & (z_dem_m < 0.0), np.maximum(0.0, -z_dem_m), 0.0).astype(np.float32)
        bathy_exag = float(cfg.get("bathy_exaggeration", 2.0))
        bathy_gamma = float(cfg.get("bathy_depth_gamma", 0.85))
        bathy_ref_m = float(cfg.get("bathy_ref_depth_m", 5500.0))
        z_ocean_raw_km = -np.power(np.clip(d_ocean / bathy_ref_m, 0.0, 1.5), bathy_gamma) * (bathy_ref_m / 1000.0) * bathy_exag
        bathy_local_boost = float(cfg.get("bathy_local_boost", 0.45))
        if bathy_local_boost > 1e-4:
            _ocean_only = np.where(main_b & (z_dem_m < 0.0), z_ocean_raw_km, 0.0)
            _oc_sm_f = gaussian_filter(_ocean_only, sigma=max(2.5, 4.5 * mesh_s))
            _oc_sm_c = gaussian_filter(_ocean_only, sigma=max(9.0, 18.0 * mesh_s))
            _oc_hp = (_ocean_only - _oc_sm_f) * (bathy_local_boost * 0.55) + (_ocean_only - _oc_sm_c) * (bathy_local_boost * 0.65)
        else:
            _oc_hp = 0.0
        _max_rec = cfg.get("bathy_max_recess_km")
        if _max_rec is not None and float(_max_rec) > 1.0:
            _mr_km = float(_max_rec)
            _z_base_capped = -_mr_km * np.tanh(np.maximum(0.0, -z_ocean_raw_km) / _mr_km)
            z_ocean_km = np.where(main_b & (z_dem_m < 0.0), np.minimum(-0.02, _z_base_capped + _oc_hp), 0.0)
        else:
            z_ocean_km = np.where(main_b & (z_dem_m < 0.0), np.minimum(-0.02, z_ocean_raw_km + _oc_hp), 0.0)

        z_island_km = (np.where(z_dem_m > 0.0, z_land_km, z_ocean_km) * main_soft).astype(np.float32)

        if (work / "inset_bathy_mask_an.npy").exists() and (work / "inset_bathy_z_an.npy").exists():
            _ib_z_an = np.load(work / "inset_bathy_z_an.npy").astype(np.float32)
            _ib_m_an = (np.load(work / "inset_bathy_mask_an.npy") > 0).astype(np.float32)
            _ib_t_an = (
                (np.load(work / "inset_title_flat_an.npy") > 0).astype(np.float32)
                if (work / "inset_title_flat_an.npy").exists()
                else np.zeros((AH, AW), dtype=np.float32)
            )
            _ib_z_m = cv2.resize(_ib_z_an, (MW, MH), interpolation=cv2.INTER_LINEAR)
            _ib_m_m = cv2.resize(_ib_m_an, (MW, MH), interpolation=cv2.INTER_LINEAR) > 0.5
            _ib_soft = np.clip(gaussian_filter(_ib_m_m.astype(np.float32), sigma=max(0.7, 1.1 * mesh_s)), 0.0, 1.0)
            _ib_t_m = cv2.resize(_ib_t_an, (MW, MH), interpolation=cv2.INTER_LINEAR)
            _ib_t_soft = np.clip(gaussian_filter(_ib_t_m, sigma=max(3.0, 6.0 * mesh_s)), 0.0, 1.0)

            _in_b_exag = float(cfg.get("inset_bathy_exaggeration", 1.45))
            _in_l_exag = float(cfg.get("inset_land_exaggeration", 3.5))
            _in_loc_boost = float(cfg.get("inset_local_boost", 0.65))
            _id_oc = np.where(_ib_m_m & (_ib_z_m < 0.0), np.maximum(0.0, -_ib_z_m), 0.0)
            _iz_oc_raw = -np.power(np.clip(_id_oc / bathy_ref_m, 0.0, 1.5), bathy_gamma) * (bathy_ref_m / 1000.0) * _in_b_exag
            if _in_loc_boost > 1e-4:
                _iz_sm_f = gaussian_filter(np.where(_ib_m_m, _iz_oc_raw, 0.0), sigma=max(2.0, 3.5 * mesh_s))
                _iz_sm_c = gaussian_filter(np.where(_ib_m_m, _iz_oc_raw, 0.0), sigma=max(6.0, 12.0 * mesh_s))
                _iz_hp = (_iz_oc_raw - _iz_sm_f) * (_in_loc_boost * 0.55) + (_iz_oc_raw - _iz_sm_c) * (_in_loc_boost * 0.55)
            else:
                _iz_hp = 0.0
            _in_max_rec = cfg.get("inset_max_recess_km")
            if _in_max_rec is not None and float(_in_max_rec) > 1.0:
                _imr_km = float(_in_max_rec)
                _iz_base = -_imr_km * np.tanh(np.maximum(0.0, -_iz_oc_raw) / _imr_km)
                _iz_oc = np.where(_ib_m_m & (_ib_z_m < 0.0), np.minimum(-0.02, _iz_base + _iz_hp), 0.0)
            else:
                _iz_oc = np.where(_ib_m_m & (_ib_z_m < 0.0), np.minimum(-0.02, _iz_oc_raw + _iz_hp), 0.0)
            _iz_la = np.where(_ib_m_m & (_ib_z_m > 0.0), (_ib_z_m / 1000.0) * _in_l_exag + 0.25, 0.0)
            _iz_raw_comb = np.where(_ib_z_m > 0.0, _iz_la, _iz_oc)
            _t_ref_m = (_ib_t_m > 0.5) & _ib_m_m
            _z_title_flat = float(np.median(_iz_oc[_t_ref_m])) if _t_ref_m.any() else 0.0
            _iz_comb = (_iz_raw_comb * (1.0 - _ib_t_soft) + _z_title_flat * _ib_t_soft) * _ib_soft
            z_island_km = np.where(_ib_soft > 0.01, _iz_comb, z_island_km).astype(np.float32)

        for _sb_res in stepped_tint_resolved:
            if _sb_res.get("direction") == "descending":
                for _bd in _sb_res.get("bands", []):
                    _bx, _by, _bw, _bh = _bd["box_an"]
                    _mx0 = max(0, int(round(_bx * mesh_s)))
                    _my0 = max(0, int(round(_by * mesh_s)))
                    _mx1 = min(MW, int(round((_bx + _bw) * mesh_s)))
                    _my1 = min(MH, int(round((_by + _bh) * mesh_s)))
                    z_island_km[_my0:_my1, _mx0:_mx1] = float(_bd["z_km"])

        dem_rel_km = (z_island_km / exag_cfg).astype(np.float32)
        dem_norm = np.zeros((MH, MW), dtype=np.float32)
        plinth_mask = np.zeros((MH, MW), dtype=np.float32)
        plinth_m = 0.0
        z_max_km = max(0.001, float(np.max(np.abs(dem_rel_km))))
    elif is_inland:
        dmeta = json.loads((work / "dem_meta.json").read_text()) if (work / "dem_meta.json").exists() else {}
        dm_mode = str(dmeta.get("dem_mask_mode") or reg.get("dem_mask_mode") or "neatline_plinth")
        zf = dmeta.get("z_floor_m")
        if zf is None:
            tv = z_dem_m[land_m_outer > 0.5]
            zf = float(np.percentile(tv, 0.2)) if tv.size > 100 else 0.0
        z_floor_m = float(zf)
        outer_b = land_m_outer > 0.5
        z_rel_m = np.where(outer_b, np.maximum(0.0, z_dem_m - z_floor_m), 0.0).astype(np.float32)
        z_max_rel_m = max(1.0, float(z_rel_m.max()))
        z_norm = np.where(outer_b, np.clip(z_rel_m / z_max_rel_m, 0.0, 1.0), 0.0).astype(np.float32)

        taper_frac = float(cfg.get("inland_edge_taper_frac", 0.0))
        if taper_frac > 1e-5:
            taper_w = max(8.0, taper_frac * float(min(MW, MH)))
            dist_in = np.maximum(0.0, distance_transform_edt(outer_b).astype(np.float32) - 1.0)
            taper = (0.5 * (1.0 - np.cos(math.pi * np.clip(dist_in / taper_w, 0.0, 1.0)))).astype(np.float32)
        else:
            taper = np.ones((MH, MW), dtype=np.float32)

        z_rel_km_in = (z_rel_m * taper) / 1000.0
        z_norm_in = z_norm * taper

        # Keep Mode B terrain strictly framed inside the printed neatline (ZERO wavy bleed stripes
        # invading the title, scale bar, or collar margins!) with a crisp 1.5px anti-aliased edge.
        edge_aa = gaussian_filter(outer_b.astype(np.float32), sigma=max(0.8, 1.1 * mesh_s)).astype(np.float32)
        edge_aa = np.where(outer_b, np.clip(edge_aa * 1.15, 0.0, 1.0), edge_aa * 0.35).astype(np.float32)
        dem_rel_km = (z_rel_km_in * edge_aa).astype(np.float32)
        dem_norm = (z_norm_in * edge_aa).astype(np.float32)

        # Micro-ramp cutout strictly under interior Carto_3D_Cards (zero z-fighting!)
        card_keep_m = cv2.resize(card_keep_an, (MW, MH), interpolation=cv2.INTER_NEAREST)
        dist_c = np.maximum(0.0, distance_transform_edt(card_keep_m > 0.5).astype(np.float32) - 1.0)
        card_cutout = np.where(card_keep_m < 0.5, 0.0, np.clip(dist_c / max(2.0, 3.5 * mesh_s), 0.0, 1.0)).astype(np.float32)

        dem_rel_km = (dem_rel_km * card_cutout).astype(np.float32)
        dem_norm = (dem_norm * card_cutout).astype(np.float32)
        plinth_mask = (land_bevel_outer * card_cutout).astype(np.float32)

        plinth_m = float(cfg.get("contour_plinth_m", 0.0) if dm_mode == "contour_envelope" else cfg.get("neatline_plinth_m", 0.0))
        z_max_km = z_max_rel_m / 1000.0
    else:
        land_b = land_m_outer > 0.05
        z_max_m = max(1.0, float(z_dem_m.max()))
        dem_rel_km = np.where(land_b, np.maximum(0.0, z_dem_m) / 1000.0, 0.0).astype(np.float32)
        dem_norm = np.where(land_b, np.clip(z_dem_m / z_max_m, 0.0, 1.0), 0.0).astype(np.float32)
        plinth_mask = land_bevel_outer.astype(np.float32)
        plinth_m = float(cfg.get("coastal_plinth_m", 60.0))
        z_max_km = z_max_m / 1000.0

    np.save(work / "blend_dem_rel_km.npy", dem_rel_km)
    np.save(work / "blend_dem_norm.npy", dem_norm)
    np.save(work / "blend_plinth_mask.npy", plinth_mask)

    # Convert card boxes to deduplicated UV coords
    def _to_uv_boxes(px_list):
        out_uv = []
        for b in (px_list or []):
            x, y, bw, bh = [float(v) for v in b]
            if bw <= 1.0 or bh <= 1.0:
                continue
            u0 = max(0.0, min(1.0, x / float(AW)))
            v0 = max(0.0, min(1.0, y / float(AH)))
            u1 = max(0.0, min(1.0, (x + bw) / float(AW)))
            v1 = max(0.0, min(1.0, (y + bh) / float(AH)))
            if (u1 - u0) > 1e-4 and (v1 - v0) > 1e-4:
                out_uv.append([round(u0, 6), round(v0, 6), round(u1, 6), round(v1, 6)])
        return out_uv

    all_cards_uv = []
    for cand in (_to_uv_boxes(inset_px) + _to_uv_boxes(sym_px) + _to_uv_boxes(rock_px)):
        cu0, cv0, cu1, cv1 = cand
        c_area = (cu1 - cu0) * (cv1 - cv0)
        dup = False
        for ku0, kv0, ku1, kv1 in all_cards_uv:
            ix0, iy0 = max(cu0, ku0), max(cv0, kv0)
            ix1, iy1 = min(cu1, ku1), min(cv1, kv1)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                k_area = (ku1 - ku0) * (kv1 - kv0)
                if inter / max(1e-9, min(c_area, k_area)) > 0.70:
                    dup = True
                    break
        if not dup:
            all_cards_uv.append(cand)

    # Append ascending Hypsometric stepped tint bars as crisp 5-tuple [u0, v0, u1, v1, z_top_km] Blender cards!
    for _sb_res in stepped_tint_resolved:
        if _sb_res.get("direction") == "ascending":
            for _bd in _sb_res.get("bands", []):
                _bx, _by, _bw, _bh = [float(v) for v in _bd["box_an"]]
                _u0 = max(0.0, min(1.0, _bx / float(AW)))
                _v0 = max(0.0, min(1.0, _by / float(AH)))
                _u1 = max(0.0, min(1.0, (_bx + _bw) / float(AW)))
                _v1 = max(0.0, min(1.0, (_by + _bh) / float(AH)))
                if (_u1 - _u0) > 1e-4 and (_v1 - _v0) > 1e-4:
                    all_cards_uv.append([round(_u0, 6), round(_v0, 6), round(_u1, 6), round(_v1, 6), round(float(_bd["z_km"]), 4)])

    # Compute resolved clouds (with local terrain reference for Auto-Lift in add-on!)
    scale_norm = float(reg["sheet_width_km"]) / 92.0
    nl = float(cfg["nonlinear_lift"])
    exag = float(cfg["land_exaggeration"])
    z_eval_km = (dem_rel_km + nl * z_max_km * np.power(np.clip(dem_norm, 0.0, 1.0), 0.62)) * exag + plinth_mask * (plinth_m / 1000.0)
    z_peak_km = float(z_eval_km.max())
    ortho_km = max(float(reg["sheet_width_km"]), float(reg["sheet_height_km"]))

    cloud_specs = []
    if cfg.get("volumetric_clouds", False) and cfg.get("cloud_specs"):
        default_vdb = list(cfg.get("cloud_vdb_files") or ["cloud_01_variant_0000.vdb", "cloud_08_variant_0000.vdb"])
        for ci, cs in enumerate(cfg["cloud_specs"]):
            cu, cv = float(cs["u"]), float(cs["v"])
            cs_km = float(cs.get("scale_km", ortho_km * 0.11))
            px_x = max(0, min(MW - 1, int(round(cu * MW))))
            px_y = max(0, min(MH - 1, int(round(cv * MH))))
            pad_px = max(16, int(round((0.55 * cs_km / max(1.0, float(reg["sheet_width_km"]))) * MW)))
            patch = z_eval_km[max(0, px_y - pad_px) : min(MH, px_y + pad_px + 1), max(0, px_x - pad_px) : min(MW, px_x + pad_px + 1)]
            z_local = float(np.percentile(patch, 75)) if patch.size else z_peak_km
            est_thick = 0.36 * cs_km
            clearance = max(0.42, min(0.75, 0.55 * scale_norm))
            cz_km = float(cs["z_km"]) if cs.get("z_km") is not None else (z_local + 0.5 * est_thick + clearance + 0.015)
            cloud_specs.append({
                "vdb_file": str(cs.get("vdb_file") or default_vdb[ci % len(default_vdb)]),
                "u": round(cu, 4),
                "v": round(cv, 4),
                "z_km": round(cz_km, 3),
                "local_terrain_km": round(z_local, 3),
                "scale_km": round(cs_km, 3),
                "angle_deg": round(float(cs.get("angle_deg", 28.0)), 1),
                "density_scale": float(cs.get("density_scale", cfg.get("cloud_density_scale", 0.95))),
                "anisotropy": float(cs.get("anisotropy", cfg.get("cloud_anisotropy", 0.45))),
            })

    return {
        "MW": MW,
        "MH": MH,
        "z_max_km": z_max_km,
        "plinth_m": plinth_m,
        "scale_norm": scale_norm,
        "card_boxes": all_cards_uv,
        "cloud_specs": cloud_specs,
    }


def export_packed_albedo_jpg(work: Path, max_long: int = 4800) -> Path:
    src = work / "albedo_restored_draft.png"
    if not src.exists():
        src = work / "sheet_analysis.png"
    out_jpg = work / "blend_plate_albedo.jpg"
    im = Image.open(src).convert("RGB")
    w, h = im.size
    if max(w, h) > max_long:
        s = float(max_long) / float(max(w, h))
        im = im.resize((int(round(w * s)), int(round(h * s))), Image.Resampling.LANCZOS)
    im.save(out_jpg, quality=94, subsampling=0)
    return out_jpg


def build_edition_blend(
    eid: str,
    cfg: dict,
    ns: dict,
    out_dir: Path,
    mesh_long: int = 1400,
    albedo_long: int = 4800,
    render_preview: bool = False,
    force: bool = False,
) -> dict:
    t0 = time.time()
    work = ns["WORK_ROOT"] / eid
    work.mkdir(parents=True, exist_ok=True)
    ed_out = ns["DRIVE_ROOT"] / "vintage-relief" / eid
    (ed_out / "qa").mkdir(parents=True, exist_ok=True)
    out_blend = out_dir / f"{eid}.blend"

    if out_blend.exists() and not force:
        print(f"[SKIP] {out_blend.name} already exists ({out_blend.stat().st_size / 1e6:.1f} MB). Use --force to rebuild.")
        return {"edition_id": eid, "status": "EXISTS", "blend": str(out_blend)}

    print("\n" + "=" * 78)
    print(f"[BUILD BLEND] {eid} — {cfg['title']}")
    print("=" * 78)

    # Stage 3: Scan acquisition & sheet prep
    if force or not (work / "sheet_meta.json").exists():
        ok3 = ns["run_stage3_prepare"](cfg)
        if not ok3:
            return {"edition_id": eid, "status": ns["BATCH_STATE"][eid]["status"], "note": ns["BATCH_STATE"][eid]["note"]}
    else:
        ns["BATCH_STATE"][eid] = {"status": "PREPARED", "note": "cached"}
        print(f"  [CACHE] Reusing prepared sheet in {work}")

    # Stage 4: Registration + USGS 3DEP 10m DEM
    if force or not (work / "reg_info.json").exists() or not (work / "island_dem_analysis.npy").exists():
        ok4 = ns["run_stage4_register_dem"](cfg)
        if not ok4:
            return {"edition_id": eid, "status": "STAGE4_FAILED", "note": ns["BATCH_STATE"][eid].get("note", "")}
    else:
        ns["BATCH_STATE"][eid] = {"status": "REGISTERED", "note": "cached"}
        print(f"  [CACHE] Reusing registered 3DEP DEM in {work}")

    # Stage 5: 3D Legend Swatches & Detail Insets Extraction
    if force or not (work / "card_boxes.json").exists():
        ok5 = ns["run_stage5_extract_3d"](cfg)
        if not ok5:
            return {"edition_id": eid, "status": "STAGE5_FAILED", "note": ns["BATCH_STATE"][eid].get("note", "")}
    else:
        ns["BATCH_STATE"][eid] = {"status": "MASKS_READY", "note": "cached"}
        print(f"  [CACHE] Reusing extracted 3D card boxes in {work}")

    # Stage 6: Archival Albedo (flat-field leveled, analog warmth preserved)
    if force or not (work / "albedo_restored_draft.png").exists():
        ok6 = ns["run_stage6_albedo"](cfg)
        if not ok6:
            return {"edition_id": eid, "status": "STAGE6_FAILED"}
    else:
        print(f"  [CACHE] Reusing archival albedo in {work}")

    meta = json.loads((work / "sheet_meta.json").read_text())
    reg = json.loads((work / "reg_info.json").read_text())

    # Prepare non-destructive vertex attributes & packed albedo texture
    attr_info = prepare_blender_attributes(cfg, work, reg, meta, mesh_long=mesh_long)
    albedo_jpg = export_packed_albedo_jpg(work, max_long=albedo_long)

    # Render resolution matching Prodigi print aspect ratio (2400px long edge default, bump percentage for 300 DPI)
    sw, sh = int(cfg["sheet_width"]), int(cfg["sheet_height"])
    res_s = 2400.0 / float(max(sw, sh))
    res_x, res_y = int(round(sw * res_s)), int(round(sh * res_s))

    scale_norm = float(attr_info["scale_norm"])
    card_h_m = float(cfg.get("card_height_m", 280.0))
    card_h_km = (card_h_m * scale_norm) / 1000.0

    defaults = {
        "land_exaggeration": float(cfg["land_exaggeration"]),
        "nonlinear_lift": float(cfg["nonlinear_lift"]),
        "lift_gamma": 0.62,
        "plinth_m": float(attr_info["plinth_m"]),
        "card_height_m": card_h_m,
        "sun_azimuth_deg": float(cfg["sun_azimuth_deg"]),
        "sun_elevation_deg": float(cfg["sun_elevation_deg"]),
        "sun_angle_deg": float(cfg["sun_angle_deg"]),
        "sun_energy": float(cfg["sun_energy"]),
        "sun_color": list(cfg["sun_color"]),
        "sky_color": list(cfg["sky_color"]),
        "sky_strength": float(cfg["sky_strength"]),
        "paper_roughness": float(cfg["paper_roughness"]),
        "paper_specular": float(cfg["paper_specular"]),
    }

    preview_png = str(out_dir / "_previews" / f"{eid}_preview.png") if render_preview else None
    prev_s = 1200.0 / float(max(sw, sh))
    scene_cfg = {
        "edition_id": eid,
        "title": cfg["title"],
        "work": str(work),
        "out_blend": str(out_blend),
        "albedo_path": str(albedo_jpg),
        "width_km": float(reg["sheet_width_km"]),
        "height_km": float(reg["sheet_height_km"]),
        "z_max_km": float(attr_info["z_max_km"]),
        "scale_norm": scale_norm,
        "res_x": res_x,
        "res_y": res_y,
        "samples": 32,
        "card_height_km": card_h_km,
        "card_boxes": attr_info["card_boxes"],
        "clouds_vdb_dir": str(ns["CLOUDS_VDB_DIR"]),
        "cloud_base_tau": float(cfg.get("cloud_base_tau", 3.8)),
        "cloud_anisotropy": float(cfg.get("cloud_anisotropy", 0.45)),
        "cloud_specs": attr_info["cloud_specs"],
        "defaults": defaults,
        "render_preview_png": preview_png,
        "preview_res_x": int(round(sw * prev_s)),
        "preview_res_y": int(round(sh * prev_s)),
        "preview_samples": 16,
    }
    scene_cfg_path = work / "blend_scene_cfg.json"
    scene_cfg_path.write_text(json.dumps(scene_cfg, indent=2))

    cmd = [
        BLENDER_BIN,
        "--background",
        "--python-exit-code",
        "1",
        "--python",
        str(BLENDER_SCENE_SCRIPT),
        "--",
        str(scene_cfg_path),
    ]
    res = subprocess.run(cmd, text=True, capture_output=True)
    if res.returncode != 0:
        print(res.stdout[-2000:])
        print(res.stderr[-2000:])
        return {"edition_id": eid, "status": "BLENDER_FAILED", "returncode": res.returncode}

    for line in res.stdout.splitlines():
        if line.startswith("[BLEND SAVED]") or line.startswith("  [VDB"):
            print(" ", line)

    dt = time.time() - t0
    return {
        "edition_id": eid,
        "status": "OK",
        "blend": str(out_blend),
        "size_mb": round(out_blend.stat().st_size / 1e6, 2),
        "mesh": f"{attr_info['MW']}x{attr_info['MH']}",
        "cards": len(attr_info["card_boxes"]),
        "clouds": len(attr_info["cloud_specs"]),
        "seconds": round(dt, 1),
        "preview_png": preview_png,
    }


def main():
    catalog = load_catalog()
    all_ids = list(catalog["editions"].keys())

    parser = argparse.ArgumentParser(description="Build interactive Pathfindr Vintage Relief .blend files locally.")
    parser.add_argument("--editions", nargs="+", choices=all_ids, help="Specific catalog edition IDs to build")
    parser.add_argument("--all", action="store_true", help="Build all catalog editions with available scans")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR, help="Output folder for .blend files")
    parser.add_argument("--mesh-long", type=int, default=1400, help="Terrain mesh long-edge vertices (default: 1400 for fast real-time slider dragging)")
    parser.add_argument("--albedo-long", type=int, default=4800, help="Packed vintage lithograph texture long-edge px (default: 4800)")
    parser.add_argument("--render-preview", action="store_true", help="Also render a fast Cycles preview PNG into _previews/")
    parser.add_argument("--force", action="store_true", help="Rebuild even if .blend or cached stages exist")
    args = parser.parse_args()

    targets = all_ids if args.all else (args.editions or [])
    if not targets:
        print("Available editions:", ", ".join(all_ids))
        sys.exit(1)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    configs = {eid: build_edition_cfg(catalog, eid) for eid in all_ids}
    ns = load_notebook_pipeline_namespace(args.out_dir, configs)

    results = []
    for eid in targets:
        try:
            r = build_edition_blend(
                eid,
                configs[eid],
                ns,
                out_dir=args.out_dir,
                mesh_long=args.mesh_long,
                albedo_long=args.albedo_long,
                render_preview=args.render_preview,
                force=args.force,
            )
        except Exception as exc:
            import traceback
            traceback.print_exc()
            r = {"edition_id": eid, "status": "ERROR", "error": str(exc)}
        results.append(r)

    manifest_path = args.out_dir / "blend_manifest.json"
    existing = {}
    if manifest_path.exists():
        try:
            existing = {x["edition_id"]: x for x in json.loads(manifest_path.read_text())}
        except Exception:
            pass
    for r in results:
        existing[r["edition_id"]] = r
    manifest_path.write_text(json.dumps(list(existing.values()), indent=2))

    print("\n" + "=" * 78)
    print("BUILD SUMMARY")
    print("=" * 78)
    for r in results:
        print(" ", r)


if __name__ == "__main__":
    main()
