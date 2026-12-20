#!/usr/bin/env python3
"""
Full-Night Celestial-Sphere 1850 Copperplate Constellation Engraving Library
============================================================================
Builds the complete Sunset-to-Sunrise Maui celestial-sphere engraving dataset
for the 18-second (540 frames @ 30fps) Blender 5.3 3D relief animation:
  - Reuses our proven 2-layer copperplate burin extractor + cleaned Horologium
    dial + closed-form SVD-clamped Procrustes spherical gnomonic solver
    (`max_aniso <= 1.12 < 1.15`) from `scripts/celestial_constellation_art.py`.
  - Exports EVERY constellation visible over Maui (`lat = 20.7984° N`) between
    Sunset (Dec 13, 2026) and Sunrise (Dec 14, 2026) directly as J2026
    equatorial 3D unit vectors `[[ex, ey, ez], ...]` (unit length = 1.0000).
  - Subdivides every segment via spherical slerp so max angular step <= 1.2°,
    and repeats the start point at the end of `closed: true` loops so Blender
    Geometry Nodes never draws wrap-around chords when clipping behind the
    circular horizon aperture bezel.
  - Computes rock-steady celestial-sphere label pocket candidates (top 5
    low-ink, bright-star-clear interior pockets per constellation) for
    `typography-layout-director`.
  - Outputs:
      * output/celestial-heavens/data/constellation_sphere_vectors.json
      * output/celestial-heavens/qa/night_constellations_qa.png (4-epoch QA)
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import celestial_constellation_art as cca  # noqa: E402
from celestial_ephemeris import (  # noqa: E402
    clip_polyline_to_disc,
    precess_j2000_to_date,
    ra_dec_to_alt_az,
    ra_dec_to_disc,
)

DATA_DIR = REPO_ROOT / "output" / "celestial-heavens" / "data"
QA_DIR = REPO_ROOT / "output" / "celestial-heavens" / "qa"
ART_DIR = DATA_DIR / "constellation_art"
HYG_CSV_PATH = DATA_DIR / "raw" / "hygdata_v41.csv"
OUTPUT_JSON_PATH = DATA_DIR / "constellation_sphere_vectors.json"
QA_4EPOCH_PATH = QA_DIR / "night_constellations_qa.png"

# Maximum spherical angular step between consecutive vertices (degrees)
MAX_ANGULAR_STEP_DEG = 1.2
MAX_ANGULAR_STEP_RAD = math.radians(MAX_ANGULAR_STEP_DEG)


# =============================================================================
# 1. NIGHT EPHEMERIS LOADER & COMPLETE J2026 STAR / ANCHOR CATALOG
# =============================================================================

def discover_night_ephemeris(explicit_path: Optional[str] = None) -> Tuple[Optional[Path], Dict[str, Any]]:
    """
    Locate Astro Engineer's full-night Maui ephemeris JSON (Dec 13-14, 2026).
    Falls back cleanly to `maui_2026_12_13_2111.json` metadata if not passed.
    """
    candidates: List[Path] = []
    if explicit_path:
        candidates.append(Path(explicit_path))
    candidates.extend([
        DATA_DIR / "maui_night_2026_12_13_full.json",
        DATA_DIR / "maui_night_2026_12_13_14.json",
        DATA_DIR / "maui_night_2026_12_13.json",
    ])
    for p in candidates:
        if p.exists():
            return p, json.loads(p.read_text(encoding="utf-8"))
    # Fallback to existing single-epoch ephemeris if needed
    fallback = DATA_DIR / "maui_2026_12_13_2111.json"
    return fallback, json.loads(fallback.read_text(encoding="utf-8"))


def extract_night_params(eph: Dict[str, Any]) -> Dict[str, Any]:
    """
    Extract exact reference epoch (jd_utc), latitude, Sunset->Sunrise LST span,
    4 QA epoch timestamps, and optional authoritative visible constellation list
    from Astro Engineer's night ephemeris JSON.
    """
    meta = eph.get("metadata", {})
    lat_deg = float(meta.get("lat_deg", 20.7984))
    lon_deg = float(meta.get("lon_deg", -156.3319))

    # Support multiple possible night-ephemeris metadata key conventions
    jd_ref = float(
        meta.get("reference_jd_utc")
        or meta.get("jd_ref_utc")
        or meta.get("jd_mid_utc")
        or meta.get("midpoint_jd_utc")
        or meta.get("jd_utc")
        or 2461388.9166667  # 2026-12-14 10:00 UTC (00:00 HST midnight Maui)
    )

    # Night LST window (degrees): Sunset Dec 13 (~17:48 HST -> LST ~343.5°)
    # through Sunrise Dec 14 (~06:58 HST -> LST ~181.5°; +198° unwrapped)
    anim = eph.get("animation", eph.get("night_window", meta))
    lst_start = anim.get("lst_start_deg")
    lst_end = anim.get("lst_end_deg")
    if lst_start is None:
        # Check timeline/frames array if present
        frames = eph.get("frames") or eph.get("timeline") or []
        if frames and isinstance(frames, list) and "lst_deg" in frames[0]:
            lst_start = float(frames[0]["lst_deg"])
            lst_end = float(frames[-1]["lst_deg"])
        else:
            # Exact Dec 13 17:48 HST -> Dec 14 06:58 HST at Maui (156.3319 W)
            lst_start = 343.56
            lst_end = 181.58

    lst_start = float(lst_start) % 360.0
    lst_end = float(lst_end) % 360.0
    lst_span = (lst_end - lst_start) % 360.0
    if lst_span < 30.0:
        lst_span = 198.0  # safeguard ~13.2h winter night

    # Build 4 evenly meaningful QA epochs across the night
    qa_epochs = [
        ("SUNSET (~17:48 HST)", lst_start),
        ("EVENING (~21:11 HST)", (lst_start + lst_span * 0.258) % 360.0),
        ("LATE NIGHT (~01:30 HST)", (lst_start + lst_span * 0.585) % 360.0),
        ("SUNRISE (~06:55 HST)", (lst_start + lst_span) % 360.0),
    ]
    # Use explicit named keyframe epochs if Astro Engineer provided them
    meta_qa = meta.get("qa_epochs")
    if isinstance(meta_qa, dict) and len(meta_qa) >= 4:
        order_keys = [k for k in ("sunset", "evening_9pm", "late_night_1am", "sunrise") if k in meta_qa]
        if len(order_keys) == 4:
            qa_epochs = [
                (str(meta_qa[k].get("hst_label", k.upper())), float(meta_qa[k]["lst_deg"]) % 360.0)
                for k in order_keys
            ]
    elif "key_epochs" in eph and isinstance(eph["key_epochs"], list) and len(eph["key_epochs"]) >= 4:
        ke = eph["key_epochs"]
        idxs = [0, len(ke) // 3, (2 * len(ke)) // 3, len(ke) - 1]
        qa_epochs = [
            (str(ke[i].get("label", f"EPOCH {i}")), float(ke[i]["lst_deg"]) % 360.0)
            for i in idxs
        ]

    # Optional explicit constellation list from Astro Engineer
    eph_vis_codes: Optional[set[str]] = None
    for k in ("visible_constellations", "night_constellations", "constellations"):
        val = eph.get(k)
        if isinstance(val, list) and val and isinstance(val[0], dict):
            codes = set()
            for item in val:
                c = item.get("iau_code") or item.get("abbr") or item.get("id") or item.get("key")
                if c:
                    codes.add(str(c))
            if len(codes) >= 55:
                eph_vis_codes = codes
                break

    return {
        "lat_deg": lat_deg,
        "lon_deg": lon_deg,
        "jd_ref": jd_ref,
        "lst_start_deg": lst_start,
        "lst_end_deg": lst_end,
        "lst_span_deg": lst_span,
        "qa_epochs": qa_epochs,
        "eph_vis_codes": eph_vis_codes,
    }


def load_full_j2026_star_and_anchor_catalog(
    jd_ref: float,
    required_hips: set[int],
    lat_deg: float,
    lst_mid_deg: float,
) -> Tuple[Dict[int, Dict[str, float]], np.ndarray, np.ndarray, List[Dict[str, Any]]]:
    """
    Read HYG v4.1 CSV directly and precess to exact `jd_ref` (J2026.95):
      1. Full 100% lookup for all 255 Stellarium anchor HIP IDs.
      2. Bright star unit-vector array (mag <= 4.0) for label pocket avoidance.
      3. All naked-eye stars (mag <= 5.5, deduplicated) for 4-epoch visual QA.
    """
    hip_cat: Dict[int, Dict[str, float]] = {}
    bright_vecs: List[List[float]] = []
    bright_mags: List[float] = []
    qa_stars: List[Dict[str, Any]] = []

    with HYG_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            row_id_str = (row.get("id") or "").strip()
            row_id = int(float(row_id_str)) if row_id_str else 0
            hip_str = (row.get("hip") or "").strip()
            hip_id = int(float(hip_str)) if hip_str else None
            mag_str = (row.get("mag") or "").strip()
            mag = float(mag_str) if mag_str else 99.0

            need_anchor = hip_id is not None and hip_id in required_hips
            # Skip HYG v4.1 supplemental un-HIP'd companion duplicates (T3-B1)
            need_star = (mag <= 5.5) and (row_id < 118000) and (row.get("proper") != "Sol")
            if not need_anchor and not need_star:
                continue

            ra_j2000 = float(row["ra"]) * 15.0
            dec_j2000 = float(row["dec"])
            ra_d, dec_d = precess_j2000_to_date(ra_j2000, dec_j2000, jd_ref)
            v = cca._radec_to_vec(ra_d, dec_d)

            if need_anchor and hip_id is not None:
                u, vv, alt_d, az_d = ra_dec_to_disc(ra_d, dec_d, lst_mid_deg, lat_deg, jd_utc=None)
                hip_cat[hip_id] = {
                    "ra_deg": ra_d,
                    "dec_deg": dec_d,
                    "ra_j2000_deg": ra_j2000,
                    "dec_j2000_deg": dec_j2000,
                    "u": u,
                    "v": vv,
                    "alt_deg": alt_d,
                    "az_deg": az_d,
                }

            if need_star:
                if mag <= 4.0:
                    bright_vecs.append([float(v[0]), float(v[1]), float(v[2])])
                    bright_mags.append(mag)
                qa_stars.append({
                    "hip": hip_id,
                    "proper": (row.get("proper") or "").strip(),
                    "mag": mag,
                    "ra_deg": ra_d,
                    "dec_deg": dec_d,
                    "ex": float(v[0]),
                    "ey": float(v[1]),
                    "ez": float(v[2]),
                })

    print(
        f"[night-art] Resolved {len(hip_cat)}/{len(required_hips)} anchor HIPs at jd_ref={jd_ref:.6f} "
        f"(bright avoidance stars mag<=4.0: {len(bright_mags)}, QA stars mag<=5.5: {len(qa_stars)})"
    )
    return (
        hip_cat,
        np.asarray(bright_vecs, dtype=np.float64),
        np.asarray(bright_mags, dtype=np.float64),
        qa_stars,
    )


# =============================================================================
# 2. SPHERICAL SLERP SUBDIVISION (MAX STEP <= 1.2 DEG)
# =============================================================================

def subdivide_spherical_polyline(
    vecs: np.ndarray,
    closed: bool,
    max_step_rad: float = MAX_ANGULAR_STEP_RAD,
) -> np.ndarray:
    """
    Subdivide a sequence of unit vectors on the celestial sphere using exact
    great-circle spherical linear interpolation (slerp) so EVERY consecutive
    vertex pair has angular separation <= max_step_rad (1.2°).
    If `closed` is True, appends vecs[0] cleanly at the end so `out[-1] == out[0]`
    (preventing wrap-around chords in Blender GN when curves cross the horizon!).
    """
    if len(vecs) < 2:
        return vecs

    work = np.vstack([vecs, vecs[0:1]]) if closed else vecs
    out: List[np.ndarray] = [work[0]]

    for i in range(len(work) - 1):
        a = work[i]
        b = work[i + 1]
        dot = max(-1.0, min(1.0, float(np.dot(a, b))))
        theta = math.acos(dot)
        if theta > max_step_rad and theta < math.pi - 1e-4:
            n_seg = int(math.ceil(theta / max_step_rad))
            sin_t = math.sin(theta)
            for k in range(1, n_seg):
                t = k / n_seg
                w0 = math.sin((1.0 - t) * theta) / sin_t
                w1 = math.sin(t * theta) / sin_t
                p = w0 * a + w1 * b
                p /= max(float(np.linalg.norm(p)), 1e-12)
                out.append(p)
        out.append(b)

    return np.asarray(out, dtype=np.float64)


def px_to_unit_vecs(pts_px: np.ndarray, xform: Dict[str, Any]) -> np.ndarray:
    """Map pixel coordinates (N, 2) -> normalized J2026 equatorial unit vectors (N, 3)."""
    ones = np.ones((len(pts_px), 1), dtype=np.float64)
    st = np.hstack([pts_px, ones]) @ xform["M"]
    vecs = (
        xform["center"][None, :]
        + st[:, 0:1] * xform["e_u"][None, :]
        + st[:, 1:2] * xform["e_v"][None, :]
    )
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs / np.maximum(norms, 1e-12)


# =============================================================================
# 3. CELESTIAL-SPHERE LOW-INK, STAR-CLEAR LABEL POCKET SOLVER
# =============================================================================

def compute_silhouette_and_ink_maps(
    img_path: Path,
    px_strokes: List[Tuple[np.ndarray, bool, str]],
    orig_size: Tuple[int, int],
    map_size: int = 256,
) -> Tuple[np.ndarray, np.ndarray, float]:
    """
    Rasterize the filled silhouette mask and extracted stroke ink mask at
    `map_size` (256x256) so we can score candidate interior dark-charcoal
    label pockets rapidly and deterministically.
    """
    orig_w, orig_h = orig_size
    sc = map_size / max(orig_w, orig_h)
    w_m, h_m = int(round(orig_w * sc)), int(round(orig_h * sc))

    im = Image.open(img_path).convert("L").resize((w_m, h_m), Image.Resampling.LANCZOS)
    L = np.array(im, dtype=np.float32)
    fg = (L > 10).astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, k)
    # Fill interior pockets so `fg` represents the full figure body
    inv = 1 - fg
    n_l, lbls, stats, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    b_l = (
        set(np.unique(lbls[0, :]))
        | set(np.unique(lbls[-1, :]))
        | set(np.unique(lbls[:, 0]))
        | set(np.unique(lbls[:, -1]))
    )
    for l in range(1, n_l):
        if l not in b_l and stats[l, cv2.CC_STAT_AREA] < 0.05 * max(1, fg.sum()):
            fg[lbls == l] = 1

    # Rasterize actual extracted engraving strokes
    ink_im = Image.new("L", (w_m, h_m), 0)
    draw = ImageDraw.Draw(ink_im)
    for pts_px, closed, weight in px_strokes:
        if len(pts_px) < 2:
            continue
        xy = [(float(x) * sc, float(y) * sc) for x, y in pts_px]
        if closed:
            xy.append(xy[0])
        lw = 2 if weight == "primary_contour" else 1
        draw.line(xy, fill=255, width=lw)
    ink = (np.array(ink_im) > 0).astype(np.uint8)
    return fg, ink, sc


def find_spherical_label_pockets(
    img_path: Path,
    px_strokes: List[Tuple[np.ndarray, bool, str]],
    orig_size: Tuple[int, int],
    xform: Dict[str, Any],
    bright_vecs: np.ndarray,
    bright_mags: np.ndarray,
    lat_deg: float,
    lst_samples: np.ndarray,
    top_k: int = 5,
) -> List[Dict[str, Any]]:
    """
    Find top-K clean celestial-sphere label anchor pockets inside (or directly
    beside, for narrow figures) the constellation silhouette:
      - Maximizes clearance from bright Mag 1-4 stars (weighted by magnitude)
      - Minimizes local engraving ink density (nestles cleanly in open dark pockets!)
      - Prefers pockets that reach high altitude cleanly above Maui's horizon
      - Enforces >= 3.0° angular diversity between returned candidates.
    """
    fg, ink, sc = compute_silhouette_and_ink_maps(img_path, px_strokes, orig_size, map_size=256)
    h_m, w_m = fg.shape

    dist_ink = cv2.distanceTransform(1 - ink, cv2.DIST_L2, 5)
    dist_body = cv2.distanceTransform(fg, cv2.DIST_L2, 5)
    # Local ink density in ~19px Gaussian neighborhood (approx 2-3 deg on typical figure)
    ink_density_map = cv2.GaussianBlur(ink.astype(np.float32), (0, 0), 6.0)

    # Also allow a modest exterior collar (up to 16px outside silhouette) for thin figures
    k_dil = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29))
    collar = (cv2.dilate(fg, k_dil) > 0) & (fg == 0)

    # Candidate grid (step = 6 px at 256px)
    ys, xs = np.mgrid[6 : h_m - 6 : 6, 6 : w_m - 6 : 6]
    xs_f = xs.ravel()
    ys_f = ys.ravel()
    in_body = fg[ys_f, xs_f] > 0
    in_collar = collar[ys_f, xs_f]
    keep = in_body | in_collar
    xs_f = xs_f[keep]
    ys_f = ys_f[keep]
    in_body = in_body[keep]

    if len(xs_f) == 0:
        cx, cy = orig_size[0] * 0.5, orig_size[1] * 0.5
        v = px_to_unit_vecs(np.array([[cx, cy]]), xform)[0]
        ra, dec = cca._vec_to_radec(v)
        return [{
            "ra_deg": round(ra, 4),
            "dec_deg": round(dec, 4),
            "ex": round(float(v[0]), 6),
            "ey": round(float(v[1]), 6),
            "ez": round(float(v[2]), 6),
            "in_body": True,
            "min_star_deg": 5.0,
            "ink_density": 0.1,
            "max_alt_deg": 45.0,
            "score": 0.5,
        }]

    pts_px = np.column_stack([xs_f / sc, ys_f / sc])
    cand_vecs = px_to_unit_vecs(pts_px, xform)  # (M, 3)

    # Distance from centroid of silhouette (gentle preference for figure center)
    fg_ys, fg_xs = np.where(fg > 0)
    cx_m = float(np.mean(fg_xs)) if len(fg_xs) else w_m * 0.5
    cy_m = float(np.mean(fg_ys)) if len(fg_ys) else h_m * 0.5
    fig_r = max(20.0, math.sqrt(max(1, int(fg.sum())) / math.pi))

    # Vectorized bright-star angular clearance (dot product against all Mag <= 4.0 stars)
    # Shape: (M, S)
    dots = np.clip(cand_vecs @ bright_vecs.T, -1.0, 1.0)
    ang_deg = np.degrees(np.arccos(dots))

    # Minimum angular distance to any Mag <= 3.5 star, and weighted star penalty
    mag35_mask = bright_mags <= 3.5
    min_star_deg = np.min(ang_deg[:, mag35_mask], axis=1) if np.any(mag35_mask) else np.full(len(xs_f), 10.0)

    # Smooth repulsive penalty for bright stars within 3.5° (stronger for Mag 1-2)
    star_weights = np.clip(4.6 - bright_mags, 0.5, 4.5)[None, :]  # (1, S)
    star_pen = np.sum(star_weights * np.exp(-((ang_deg / 1.45) ** 2)), axis=1)

    # Peak night altitude for each candidate pocket
    ra_arr = np.degrees(np.arctan2(cand_vecs[:, 1], cand_vecs[:, 0])) % 360.0
    dec_arr = np.degrees(np.arcsin(np.clip(cand_vecs[:, 2], -1.0, 1.0)))
    lat_r = math.radians(lat_deg)
    sin_lat, cos_lat = math.sin(lat_r), math.cos(lat_r)
    dec_r = np.radians(dec_arr)[:, None]  # (M, 1)
    ha_r = np.radians((lst_samples[None, :] - ra_arr[:, None]) % 360.0)  # (M, T)
    sin_alt = np.sin(dec_r) * sin_lat + np.cos(dec_r) * cos_lat * np.cos(ha_r)
    max_alt_arr = np.degrees(np.arcsin(np.clip(np.max(sin_alt, axis=1), -1.0, 1.0)))

    # Score every candidate pocket
    ink_d = ink_density_map[ys_f, xs_f]
    d_ink = np.minimum(dist_ink[ys_f, xs_f], 28.0) / 28.0
    d_body = np.minimum(dist_body[ys_f, xs_f], 28.0) / 28.0
    d_cent = np.hypot(xs_f - cx_m, ys_f - cy_m) / (fig_r * 1.4)

    # Strong preference for inside-body open dark pocket, far from bright stars & strokes, well above horizon
    score = (
        1.65 * d_ink
        - 2.40 * ink_d
        + 0.70 * in_body.astype(np.float64)
        + 0.45 * d_body
        - 0.35 * np.minimum(d_cent, 1.8)
        - 0.75 * star_pen
        + 0.45 * np.minimum(min_star_deg, 4.0) / 4.0
        + 0.50 * np.clip((max_alt_arr - 5.0) / 25.0, -2.0, 1.0)
    )

    order = np.argsort(-score)
    selected: List[Dict[str, Any]] = []
    sel_vecs: List[np.ndarray] = []
    min_sep_cos = math.cos(math.radians(3.0))

    for idx in order:
        v = cand_vecs[idx]
        if any(float(np.dot(v, sv)) > min_sep_cos for sv in sel_vecs):
            continue
        sel_vecs.append(v)
        selected.append({
            "ra_deg": round(float(ra_arr[idx]), 4),
            "dec_deg": round(float(dec_arr[idx]), 4),
            "ex": round(float(v[0]), 6),
            "ey": round(float(v[1]), 6),
            "ez": round(float(v[2]), 6),
            "in_body": bool(in_body[idx]),
            "min_star_deg": round(float(min_star_deg[idx]), 3),
            "ink_density": round(float(ink_d[idx]), 4),
            "max_alt_deg": round(float(max_alt_arr[idx]), 2),
            "score": round(float(score[idx]), 4),
        })
        if len(selected) >= top_k:
            break

    return selected


# =============================================================================
# 4. 4-EPOCH VISUAL QA OVERLAY (SUNSET -> 9 PM -> 1 AM -> SUNRISE)
# =============================================================================

def render_4epoch_qa(
    constellations: List[Dict[str, Any]],
    qa_stars: List[Dict[str, Any]],
    lat_deg: float,
    qa_epochs: List[Tuple[str, float]],
) -> None:
    """
    Project our saved J2026 spherical vector dataset live onto 4 Maui sky epochs
    (Sunset, Evening, Late Night, Sunrise) to visually verify:
      - Zero horizon-chord artifacts or distorted warps across all ~70 figures
      - Clean rising/setting of Orion, Taurus, Leo, Virgo, Bootes, Hydra,
        Corvus, Crater, Coma Berenices, Libra, Scorpius, Centaurus, Argo Navis,
        Cygnus, Aquila, Lyra, Ursa Major, Horologium
      - Clean celestial-sphere label pocket placements!
    """
    QA_DIR.mkdir(parents=True, exist_ok=True)
    tile = 1200
    bg = (30, 31, 29)
    col_p = (231, 224, 207)
    col_s = (204, 197, 180)
    col_f = (170, 163, 148)
    sheet = Image.new("RGB", (tile * 2, tile * 2), bg)

    for idx, (label, lst_deg) in enumerate(qa_epochs[:4]):
        im = Image.new("RGB", (tile, tile), bg)
        draw = ImageDraw.Draw(im)

        def to_px(u: float, v: float) -> Tuple[float, float]:
            return (u + 1.05) / 2.10 * tile, (1.05 - v) / 2.10 * tile

        # Horizon rim r = 1.0
        x0, y0 = to_px(-1.0, 1.0)
        x1, y1 = to_px(1.0, -1.0)
        draw.ellipse([x0, y0, x1, y1], outline=(115, 110, 100), width=2)

        # Project every spherical constellation stroke live at `lst_deg`
        vis_count = 0
        for c in constellations:
            any_vis = False
            for st in c["strokes"]:
                pts_xyz = st["points"]
                disc_pts = []
                for ex, ey, ez in pts_xyz:
                    ra = math.degrees(math.atan2(ey, ex)) % 360.0
                    dec = math.degrees(math.asin(max(-1.0, min(1.0, ez))))
                    u, v, _, _ = ra_dec_to_disc(ra, dec, lst_deg, lat_deg, jd_utc=None)
                    disc_pts.append((u, v))
                segs = clip_polyline_to_disc(disc_pts, r_max=0.992, max_step=0.35)
                if segs:
                    any_vis = True
                w = st["weight"]
                col = col_p if w == "primary_contour" else (col_s if w == "secondary" else col_f)
                lw = 2 if w == "primary_contour" else 1
                for seg in segs:
                    if len(seg) < 2:
                        continue
                    xy = [to_px(u, v) for u, v in seg]
                    draw.line(xy, fill=col, width=lw, joint="curve")
            if any_vis:
                vis_count += 1

        # Project real stars (mag <= 4.8)
        for s in qa_stars:
            if s["mag"] > 4.8:
                continue
            u, v, alt, _ = ra_dec_to_disc(s["ra_deg"], s["dec_deg"], lst_deg, lat_deg, jd_utc=None)
            if alt <= 0.0 or math.hypot(u, v) > 0.996:
                continue
            px, py = to_px(u, v)
            r_st = max(1.1, (4.9 - s["mag"]) * 0.95)
            col_st = (255, 224, 130) if s["mag"] <= 2.0 else (242, 236, 220)
            draw.ellipse([px - r_st, py - r_st, px + r_st, py + r_st], fill=col_st)

        # Plot solved celestial-sphere label pockets
        for c in constellations:
            lp = c["label_pocket_sphere"]
            u, v, alt, _ = ra_dec_to_disc(lp["ra_deg"], lp["dec_deg"], lst_deg, lat_deg, jd_utc=None)
            if alt <= 3.0 or math.hypot(u, v) > 0.95:
                continue
            px, py = to_px(u, v)
            draw.ellipse([px - 2, py - 2, px + 2, py + 2], fill=(95, 210, 190))
            draw.text((px + 4, py - 5), c["name"].upper(), fill=(130, 225, 200))

        draw.rectangle([0, 0, tile - 1, tile - 1], outline=(70, 70, 65), width=2)
        draw.rectangle([8, 8, 560, 32], fill=(20, 21, 19))
        draw.text((14, 14), f"{label}  |  LST={lst_deg:6.2f}°  |  VISIBLE={vis_count}", fill=(245, 225, 165))
        draw.text((tile // 2 - 4, 8), "N", fill=(220, 215, 200))
        draw.text((tile // 2 - 4, tile - 20), "S", fill=(220, 215, 200))
        draw.text((10, tile // 2 - 6), "E", fill=(220, 215, 200))
        draw.text((tile - 20, tile // 2 - 6), "W", fill=(220, 215, 200))

        r_i, c_i = divmod(idx, 2)
        sheet.paste(im, (c_i * tile, r_i * tile))

    sheet.save(QA_4EPOCH_PATH)
    print(f"[night-art] Saved 4-epoch full-night QA sheet: {QA_4EPOCH_PATH}")


# =============================================================================
# 5. MAIN PIPELINE
# =============================================================================

def main() -> None:
    parser = argparse.ArgumentParser(description="Build full-night J2026 spherical constellation engraving library")
    parser.add_argument("--ephemeris", type=str, default=None, help="Path to Astro Engineer night ephemeris JSON")
    parser.add_argument("--min-peak-alt", type=float, default=6.0, help="Min peak centroid/pocket altitude (deg) over the night")
    parser.add_argument("--min-peak-vis", type=float, default=0.20, help="Min peak visible stroke fraction over the night")
    args = parser.parse_args()

    eph_path, eph = discover_night_ephemeris(args.ephemeris)
    params = extract_night_params(eph)
    lat_deg = params["lat_deg"]
    jd_ref = params["jd_ref"]
    lst_start = params["lst_start_deg"]
    lst_span = params["lst_span_deg"]
    lst_mid = (lst_start + 0.5 * lst_span) % 360.0
    lst_samples = np.array(
        [(lst_start + lst_span * (k / 24.0)) % 360.0 for k in range(25)],
        dtype=np.float64,
    )
    print(
        f"[night-art] Ephemeris: {eph_path.name if eph_path else 'default'} | "
        f"lat={lat_deg:.4f}°N | jd_ref={jd_ref:.6f} | "
        f"LST {lst_start:.2f}° -> {params['lst_end_deg']:.2f}° (span={lst_span:.2f}°)"
    )

    index_data = cca.ensure_stellarium_assets()
    req_hips: set[int] = {
        int(a["hip"])
        for c in index_data["constellations"]
        if c.get("image") and c["image"].get("anchors")
        for a in c["image"]["anchors"]
    }
    hip_cat, bright_vecs, bright_mags, qa_stars = load_full_j2026_star_and_anchor_catalog(
        jd_ref, req_hips, lat_deg, lst_mid
    )

    exported: List[Dict[str, Any]] = []
    skipped: List[Tuple[str, str, float, float]] = []
    total_strokes = 0
    total_vertices = 0
    global_max_step_deg = 0.0
    global_max_norm_err = 0.0

    for c in index_data["constellations"]:
        img = c.get("image")
        if not img or not img.get("file") or not img.get("anchors"):
            continue

        stellarium_code = c["id"].split()[-1]
        native_name = c.get("common_name", {}).get("native", stellarium_code)
        if img["file"].endswith("argonavis.png"):
            abbr = "Arg"
            iau_code = "Car"
            display_name = "Argo Navis"
            historical_name = "Argo Navis"
            aliases = ["Arg", "Car", "Pup", "Vel"]
        else:
            abbr = stellarium_code
            iau_code = stellarium_code
            display_name = native_name
            historical_name = native_name
            aliases = [stellarium_code]

        xform = cca.fit_spherical_anchor_transform(img["anchors"], hip_cat)
        if xform is None:
            print(f"[night-art] WARNING: anchor fit failed for {abbr}")
            continue
        assert xform["anisotropy"] <= 1.15, f"Anisotropy > 1.15 on {abbr}: {xform['anisotropy']}"

        # Extract copperplate strokes in pixel space (reusing our proven extractor + cleaned Horologium!)
        img_path = ART_DIR / img["file"]
        orig_size, px_strokes = cca.extract_copperplate_strokes(img_path)

        # Convert strokes to J2026 celestial unit sphere with slerp <= 1.2°
        sphere_strokes: List[Dict[str, Any]] = []
        all_vecs: List[np.ndarray] = []

        for pts_px, closed, weight in px_strokes:
            if len(pts_px) < 2:
                continue
            raw_vecs = px_to_unit_vecs(pts_px, xform)
            sub_vecs = subdivide_spherical_polyline(raw_vecs, closed=closed, max_step_rad=MAX_ANGULAR_STEP_RAD)
            if len(sub_vecs) < 2:
                continue

            # Measure exact max step & unit-norm integrity
            norms = np.linalg.norm(sub_vecs, axis=1)
            global_max_norm_err = max(global_max_norm_err, float(np.max(np.abs(norms - 1.0))))
            dots = np.clip(np.sum(sub_vecs[:-1] * sub_vecs[1:], axis=1), -1.0, 1.0)
            step_max = float(np.degrees(np.max(np.arccos(dots))))
            global_max_step_deg = max(global_max_step_deg, step_max)

            all_vecs.append(sub_vecs)
            sphere_strokes.append({
                "weight": weight,
                "width_mm": cca.STROKE_WIDTH_MM[weight],
                "closed": bool(closed),
                "points": [[round(float(v[0]), 6), round(float(v[1]), 6), round(float(v[2]), 6)] for v in sub_vecs],
            })

        if not all_vecs:
            continue

        # Measure full-night visibility across all 25 Sunset->Sunrise LST samples
        stacked = np.vstack(all_vecs)
        # Subsample every ~4th vertex for super-fast exact visibility profile
        samp = stacked[:: max(1, len(stacked) // 400)]
        ra_s = np.degrees(np.arctan2(samp[:, 1], samp[:, 0])) % 360.0
        dec_s = np.degrees(np.arcsin(np.clip(samp[:, 2], -1.0, 1.0)))
        lat_r = math.radians(lat_deg)
        sin_lat, cos_lat = math.sin(lat_r), math.cos(lat_r)
        dec_r = np.radians(dec_s)[:, None]
        ha_r = np.radians((lst_samples[None, :] - ra_s[:, None]) % 360.0)
        sin_alt_mat = np.sin(dec_r) * sin_lat + np.cos(dec_r) * cos_lat * np.cos(ha_r)
        vis_frac_by_t = np.mean(sin_alt_mat > 0.0, axis=0)
        max_vis_frac = float(np.max(vis_frac_by_t))
        max_vertex_alt_deg = float(math.degrees(math.asin(max(-1.0, min(1.0, float(np.max(sin_alt_mat)))))))

        # Centroid on unit sphere
        mean_v = np.mean(stacked, axis=0)
        mean_v /= max(float(np.linalg.norm(mean_v)), 1e-12)
        c_ra, c_dec = cca._vec_to_radec(mean_v)
        cent_alts = [ra_dec_to_alt_az(c_ra, c_dec, float(lt), lat_deg)[0] for lt in lst_samples]
        max_cent_alt = float(max(cent_alts))

        # Angular bounding radius from centroid
        ang_rad_deg = float(math.degrees(math.acos(max(-1.0, min(1.0, float(np.min(stacked @ mean_v)))))))

        # Include constellations that rise meaningfully during the Maui night
        # AND sync cleanly with Astro Engineer's authoritative `night_constellations`
        # (prevents un-labeled below-horizon slivers like Hyi peak_alt=-0.7° or Pav).
        eph_codes = params.get("eph_vis_codes")
        in_eph_list = (
            eph_codes is None
            or any(a in eph_codes for a in aliases)
        )
        keep_fig = in_eph_list and (
            (max_vis_frac >= args.min_peak_vis and max_vertex_alt_deg >= args.min_peak_alt)
            or (abbr == "Arg" and max_vis_frac >= 0.12)
        )
        if not keep_fig:
            skipped.append((abbr, display_name, round(max_vis_frac, 3), round(max_vertex_alt_deg, 1)))
            continue

        # Solve top-5 clean spherical label pockets inside/beside the figure!
        pockets = find_spherical_label_pockets(
            img_path,
            px_strokes,
            orig_size,
            xform,
            bright_vecs,
            bright_mags,
            lat_deg,
            lst_samples,
            top_k=5,
        )
        best_pocket = pockets[0]

        n_verts = sum(len(s["points"]) for s in sphere_strokes)
        total_strokes += len(sphere_strokes)
        total_vertices += n_verts

        exported.append({
            "abbr": abbr,
            "iau_code": iau_code,
            "stellarium_code": stellarium_code,
            "aliases": aliases,
            "name": display_name,
            "historical_name": historical_name,
            "source_file": img["file"],
            "max_vis_frac_night": round(max_vis_frac, 4),
            "max_alt_deg_night": round(max(max_cent_alt, best_pocket["max_alt_deg"]), 2),
            "max_vertex_alt_deg_night": round(max_vertex_alt_deg, 2),
            "center_ra_deg": round(c_ra, 4),
            "center_dec_deg": round(c_dec, 4),
            "centroid_sphere": {
                "ra_deg": round(c_ra, 4),
                "dec_deg": round(c_dec, 4),
                "ex": round(float(mean_v[0]), 6),
                "ey": round(float(mean_v[1]), 6),
                "ez": round(float(mean_v[2]), 6),
            },
            "angular_radius_deg": round(ang_rad_deg, 2),
            "label_anchor_ra_deg": best_pocket["ra_deg"],
            "label_anchor_dec_deg": best_pocket["dec_deg"],
            "label_pocket_sphere": best_pocket,
            "label_pocket_candidates": pockets,
            "anchor_anisotropy": round(xform["anisotropy"], 4),
            "raw_anisotropy": round(xform["raw_anisotropy"], 4),
            "anchor_rms_deg": round(xform["rms_deg"], 4),
            "anchor_stars_verified": xform["verified"],
            "strokes": sphere_strokes,
        })

    exported.sort(key=lambda x: x["abbr"])

    max_aniso = max((c["anchor_anisotropy"] for c in exported), default=1.0)
    assert max_aniso <= 1.15, f"QA GATE FAILED: max_aniso={max_aniso:.4f} > 1.15"
    assert global_max_step_deg <= MAX_ANGULAR_STEP_DEG + 0.05, (
        f"QA GATE FAILED: max spherical step {global_max_step_deg:.3f}° > {MAX_ANGULAR_STEP_DEG}°"
    )
    assert global_max_norm_err < 1e-4, f"Unit vector norm error too high: {global_max_norm_err}"

    payload = {
        "coord_space": "equatorial_j2026_unit_xyz",
        "convention": {
            "ex": "cos(dec) * cos(ra)",
            "ey": "cos(dec) * sin(ra)",
            "ez": "sin(dec)",
            "closed_loop_endpoint_repeated": True,
            "max_angular_step_deg": MAX_ANGULAR_STEP_DEG,
        },
        "metadata": {
            "source": "Stellarium Modern (Johan Meuris, Free Art License) -> 1850 Asa Smith Copperplate Spherical Vector Library",
            "ephemeris_file": str(eph_path.relative_to(REPO_ROOT)) if eph_path else "default",
            "location": "Maui, Hawaii",
            "lat_deg": lat_deg,
            "jd_ref_utc": jd_ref,
            "lst_start_deg": round(lst_start, 4),
            "lst_end_deg": round(params["lst_end_deg"], 4),
            "lst_span_deg": round(lst_span, 4),
            "stroke_width_mm": cca.STROKE_WIDTH_MM,
            "constellation_count": len(exported),
            "total_strokes": total_strokes,
            "total_vertices": total_vertices,
            "max_anisotropy": round(max_aniso, 4),
            "max_angular_step_deg_measured": round(global_max_step_deg, 4),
        },
        "constellations": exported,
    }

    OUTPUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON_PATH.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")

    print(
        f"[night-art] DONE! Exported {len(exported)} full-night constellations "
        f"({total_strokes} strokes, {total_vertices} vertices, "
        f"max_aniso={max_aniso:.4f}, max_step={global_max_step_deg:.3f} deg, max_norm_err={global_max_norm_err:.2e})"
    )
    print(f"[night-art] Skipped below-horizon/marginal southern figures ({len(skipped)}): {skipped}")
    for c in exported:
        nv = sum(len(s["points"]) for s in c["strokes"])
        lp = c["label_pocket_sphere"]
        print(
            f"  {c['abbr']:4s} {c['name']:18s} peak_vis={c['max_vis_frac_night']:4.2f} "
            f"peak_alt={c['max_alt_deg_night']:5.1f}° aniso={c['anchor_anisotropy']:4.2f} "
            f"strokes={len(c['strokes']):3d} verts={nv:4d} "
            f"pocket=({lp['ra_deg']:5.1f}°,{lp['dec_deg']:+5.1f}° star>{lp['min_star_deg']:.1f}°)"
        )

    render_4epoch_qa(exported, qa_stars, lat_deg, params["qa_epochs"])


if __name__ == "__main__":
    main()
