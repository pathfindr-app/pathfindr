"""
General Computer Vision, Non-Rigid TPS Coastline Registration & 3D Pop-Off Mask Extractor
for Historic Vintage USGS / Territory of Hawaii Geologic & Topographic Plates.

Designed to work cleanly across Oahu 1938, Maui 1942, Big Island 1945, Kauai 1960,
Molokai 1947, Niihau 1945, and other scanned vintage geologic/topographic plates
without hardcoded per-island pixel coordinates.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import binary_fill_holes, distance_transform_edt, gaussian_filter
from scipy.optimize import minimize
from shapely.geometry import MultiPolygon, Polygon, shape
from shapely.ops import unary_union


# ==============================================================================
# 1. PAPER BASELINE & NEATLINE DETECTION
# ==============================================================================

def estimate_paper_rgb_and_lab(img_rgb: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """
    Estimate authentic archival cream/rag paper base color in RGB and OpenCV CIE-LAB
    from clean high-luminance, low-saturation border strips of the scan.
    """
    H, W = img_rgb.shape[:2]
    samples = np.concatenate([
        img_rgb[int(H * 0.01):int(H * 0.045), int(W * 0.12):int(W * 0.88)].reshape(-1, 3),
        img_rgb[int(H * 0.955):int(H * 0.99), int(W * 0.12):int(W * 0.88)].reshape(-1, 3),
        img_rgb[int(H * 0.12):int(H * 0.88), int(W * 0.008):int(W * 0.032)].reshape(-1, 3),
        img_rgb[int(H * 0.12):int(H * 0.88), int(W * 0.968):int(W * 0.992)].reshape(-1, 3),
    ], axis=0)
    lum = samples.mean(axis=1)
    chroma = samples.max(axis=1).astype(np.float32) - samples.min(axis=1).astype(np.float32)
    valid = samples[(lum > 175) & (lum < 248) & (chroma < 68)]
    if len(valid) < 500:
        valid = samples[(lum > 150) & (lum < 252)]
    paper_rgb = np.median(valid, axis=0).astype(np.float32) if len(valid) > 100 else np.array([232.0, 220.0, 192.0], dtype=np.float32)
    paper_lab = cv2.cvtColor(np.uint8([[np.clip(paper_rgb, 0, 255)]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]
    return paper_rgb, paper_lab


def _find_strongest_line_in_window(profile: np.ndarray, lo: int, hi: int, min_frac: float = 0.28) -> Tuple[int, float]:
    lo = max(0, min(len(profile) - 2, int(lo)))
    hi = max(lo + 1, min(len(profile), int(hi)))
    sub = profile[lo:hi]
    idx = int(np.argmax(sub))
    if sub[idx] >= min_frac:
        return lo + idx, float(sub[idx])
    return (lo + hi) // 2, float(sub[idx])


def detect_neatline(
    img_rgb: np.ndarray,
    plate_box: Optional[Tuple[int, int, int, int]] = None,
) -> Dict[str, object]:
    """
    Detect the main map frame neatline (nx0, ny0, nx1, ny1) using long-line dark-ink
    morphological filtering so fold creases and margin text cannot beat true borders.
    Handles plates where right-hand or bottom explanations sit outside the neatline.
    """
    H, W = img_rgb.shape[:2]
    if plate_box is None:
        pb_x0, pb_y0, pb_x1, pb_y1 = 0, 0, W, H
    else:
        pb_x0, pb_y0, pb_x1, pb_y1 = plate_box
    pb_w = max(1, pb_x1 - pb_x0)
    pb_h = max(1, pb_y1 - pb_y0)

    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    # Local adaptive contrast catches dark ink lines cleanly even under yellowed corners
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(11.0, W * 0.008))
    dark = ((bg.astype(np.float32) - gray.astype(np.float32)) > 26.0) & (gray < 170)
    dark_u8 = dark.astype(np.uint8) * 255

    # Enhance long horizontal and vertical lines (>= 4% of plate span)
    kh = max(15, int(round(pb_w * 0.045)))
    kv = max(15, int(round(pb_h * 0.045)))
    h_lines = cv2.morphologyEx(dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    v_lines = cv2.morphologyEx(dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))

    # Slight perpendicular dilation (3px) merges double-ruled neatlines & compensates tiny scan skew
    h_prof = (cv2.dilate(h_lines, np.ones((3, 1), np.uint8)) > 0)[:, pb_x0:pb_x1].mean(axis=1)
    v_prof = (cv2.dilate(v_lines, np.ones((1, 3), np.uint8)) > 0)[pb_y0:pb_y1, :].mean(axis=0)

    ny0, s_top = _find_strongest_line_in_window(h_prof, pb_y0 + int(pb_h * 0.005), pb_y0 + int(pb_h * 0.14), 0.25)
    ny1, s_bot = _find_strongest_line_in_window(h_prof, pb_y0 + int(pb_h * 0.68), pb_y0 + int(pb_h * 0.99), 0.25)
    nx0, s_lft = _find_strongest_line_in_window(v_prof, pb_x0 + int(pb_w * 0.005), pb_x0 + int(pb_w * 0.16), 0.25)
    nx1, s_rgt = _find_strongest_line_in_window(v_prof, pb_x0 + int(pb_w * 0.72), pb_x0 + int(pb_w * 0.995), 0.25)

    return {
        "box": (int(nx0), int(ny0), int(nx1), int(ny1)),
        "strengths": {
            "top": round(s_top, 3),
            "bottom": round(s_bot, 3),
            "left": round(s_lft, 3),
            "right": round(s_rgt, 3),
        },
    }


# ==============================================================================
# 2. GEOLOGIC LAND SILHOUETTE EXTRACTION (BATHYMETRIC WATER RING REJECTION)
# ==============================================================================

def extract_scanned_island_mask(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    paper_rgb: np.ndarray,
    paper_lab: np.ndarray,
    exclude_mask: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    """
    Separate TRUE geologic land from BOTH cream paper AND pale-blue/cyan offshore
    bathymetric rings / bay waters (such as Oahu's concentric cyan coastal rings,
    Pearl Harbor, and Kaneohe Bay).

    Key physical insight on warm-paper vintage chromolithographs:
    - Offshore blue/cyan water ink absorbs Red more than Blue -> shifts LAB `b`
      NEGATIVE relative to cream paper (`db < 0`), shifts `a` neutral/negative
      (`da <= +4`), and stays bright/low-saturation (`L > 150`).
    - True land geology (yellow, ochre, tan, orange, pink, red, terracotta, olive,
      green, or dark dense urban/basalt fills) either shifts `db > +4.5` (warm)
      or `da > +7.0` (pink/red/magenta/purple) or has strong dark/vivid fill.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline

    # Smooth local paper illumination map (removes uneven yellowing / fold shadow)
    # Using large median/morphological closing on a downsampled grid preserves paper color while erasing island
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)

    # Compute local ocean/paper baseline inside the neatline so slight paper gradients don't fool us
    # For global shift relative to authentic cream paper:
    dL = paper_lab[0] - lab[:, :, 0]        # positive = darker than paper
    da = lab[:, :, 1] - paper_lab[1]        # positive = red/pink/magenta, negative = green/cyan
    db = lab[:, :, 2] - paper_lab[2]        # positive = yellow/warm, negative = blue/cool
    chroma = np.hypot(da, db)

    # Also measure relative RGB blue-minus-red shift vs paper:
    # Bathymetric cyan ink printed on cream paper raises (B - R) relative to paper!
    rgb_f = img_rgb.astype(np.float32)
    p_br = float(paper_rgb[2] - paper_rgb[0])
    d_br = (rgb_f[:, :, 2] - rgb_f[:, :, 0]) - p_br   # > 0 means bluer/cooler than paper

    # Cool / pale-blue bathymetric water & bay water detector:
    # Pale cyan rings have db <= +2.5 (or d_br > +5.0), da <= +5.5, and are relatively light (L > 142)
    is_cool_water = (
        ((db < 1.5) & (da < 5.5) & (lab[:, :, 0] > 142.0))
        | ((d_br > 6.5) & (da < 6.0) & (lab[:, :, 0] > 138.0))
    )

    # True geologic land fill criteria:
    # 1. Warm geologic fills (yellow, ochre, orange, olive-green, tan): db > +7.5 and not cool water
    warm_land = (db > 7.5) & (~is_cool_water)
    # 2. Pink / coral / terracotta / magenta / red geologic fills: da > +7.5 and not pale paper
    red_pink_land = (da > 7.5) & (chroma > 9.0) & (~is_cool_water)
    # 3. Vivid green geologic fills (e.g. Waianae/Koolau green): da < -4.0 AND db > +5.5 (yellow-green, NOT cyan!)
    green_land = (da < -3.5) & (db > 5.5) & (chroma > 8.5)
    # 4. Dark/saturated purple-blue or dense urban volcanic fills (e.g. Honolulu downtown Qhb/Qht):
    #    must be genuinely dark (dL > 42) or strongly saturated (chroma > 22) AND not pale water rings
    dark_dense_land = (
        (dL > 42.0) & (chroma > 10.0) & (lab[:, :, 0] < 168.0) & (~is_cool_water)
    )

    # Exclude vertical/horizontal scanner fold tape (pale tan stripe: moderate db ~ 8..16, |da| < 3.5, low edge density!)
    # Fold tape has very low local gradient/texture AND high L (> 198), whereas geologic fills have lower L or higher chroma/texture!
    edges_fine = cv2.Canny(gray, 40, 120)
    edge_density = cv2.GaussianBlur((edges_fine > 0).astype(np.float32), (0, 0), sigmaX=max(3.5, W * 0.0025))
    is_pale_tape_or_tint = (
        (lab[:, :, 0] > 196.0)
        & (np.abs(da) < 4.5)
        & (db < 17.0)
        & (edge_density < 0.055)
    )

    inside_neat = np.zeros((H, W), dtype=bool)
    pad = max(6, int(round(W * 0.003)))
    inside_neat[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad] = True
    if exclude_mask is not None:
        inside_neat &= ~(exclude_mask > 0)

    land_raw = (warm_land | red_pink_land | green_land | dark_dense_land) & (~is_pale_tape_or_tint) & inside_neat

    # Gentle morphological cleanup: small enough NOT to close Pearl Harbor mouth or merge offshore rings,
    # large enough to bridge interior contour lines, well symbols, and road ink inside the island.
    k_close_sz = max(5, int(round(W * 0.0032)) | 1)   # ~7 px on 2200w
    k_open_sz = max(5, int(round(W * 0.0027)) | 1)    # ~7 px on 2200w
    k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_close_sz, k_close_sz))
    k_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_open_sz, k_open_sz))

    land_u8 = land_raw.astype(np.uint8) * 255
    land_clean = cv2.morphologyEx(land_u8, cv2.MORPH_CLOSE, k_close)
    land_clean = cv2.morphologyEx(land_clean, cv2.MORPH_OPEN, k_open)

    # Fill ONLY small interior holes (< 0.15% of image area) so interior dark ponds/labels fill,
    # while major embayments like Pearl Harbor remain open if closed accidentally
    inv = (land_clean == 0).astype(np.uint8)
    n_h, lbl_h, st_h, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    max_hole_area = int(H * W * 0.0018)
    filled = land_clean.copy()
    for i in range(1, n_h):
        # Skip components touching the border (open ocean)
        x, y, bw, bh, area = st_h[i]
        if x == 0 or y == 0 or (x + bw) >= W or (y + bh) >= H:
            continue
        if area <= max_hole_area:
            filled[lbl_h == i] = 255

    # Extract largest connected component = Hero Island (+ immediate nearshore islets if within small buffer)
    n_cc, lbl_cc, st_cc, _ = cv2.connectedComponentsWithStats(filled, connectivity=8)
    if n_cc <= 1:
        raise RuntimeError("No scanned land silhouette found inside neatline.")
    areas = st_cc[1:, cv2.CC_STAT_AREA]
    hero_idx = 1 + int(np.argmax(areas))
    hero_mask = (lbl_cc == hero_idx).astype(np.uint8)

    # Re-include small land fragments immediately adjacent to hero island (e.g. Ford Island in Pearl Harbor,
    # Mokuoloe, Waianae coastal slices separated by a 2px black road/stream line) if they are colored land
    hero_dil = cv2.dilate(hero_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
    for i in range(1, n_cc):
        if i == hero_idx:
            continue
        area = int(st_cc[i, cv2.CC_STAT_AREA])
        if area < 40:
            continue
        comp = (lbl_cc == i)
        if np.any(comp & (hero_dil > 0)) and area < int(areas.max() * 0.15):
            # Ensure component is genuine geologic land (not a legend box)
            if float(chroma[comp].mean()) > 14.0:
                hero_mask[comp] = 1

    return {
        "scan_island_mask": hero_mask,
        "cool_water_mask": is_cool_water.astype(np.uint8),
        "area_frac": float(hero_mask.mean()),
    }


# ==============================================================================
# 3. SUB-PIXEL GLOBAL AFFINE + SMOOTH NON-RIGID TPS COASTLINE REGISTRATION
# ==============================================================================

def _rasterize_shapely_geom(geom, bounds: Tuple[float, float, float, float], width: int, height: int) -> np.ndarray:
    """Rasterize a Shapely Polygon/MultiPolygon into a uint8 (0/1) mask using OpenCV (no rasterio required)."""
    minx, miny, maxx, maxy = bounds
    sx = width / max(1e-9, (maxx - minx))
    sy = height / max(1e-9, (maxy - miny))

    mask = np.zeros((height, width), dtype=np.uint8)
    polys = [geom] if isinstance(geom, Polygon) else list(geom.geoms) if isinstance(geom, MultiPolygon) else []

    def _ring_to_pts(coords):
        arr = np.asarray(coords, dtype=np.float64)
        px = np.round((arr[:, 0] - minx) * sx).astype(np.int32)
        py = np.round((maxy - arr[:, 1]) * sy).astype(np.int32)
        return np.stack([px, py], axis=1)

    for poly in polys:
        if poly.is_empty:
            continue
        ext = _ring_to_pts(poly.exterior.coords)
        cv2.fillPoly(mask, [ext], 1)
        for interior in poly.interiors:
            hole = _ring_to_pts(interior.coords)
            cv2.fillPoly(mask, [hole], 0)
    return mask


def load_island_geometry_from_geojson(geojson_path: Path | str, island_filter: Sequence[str]):
    """Load and union official UTM island coastline polygon(s) from Hawaii State Coastline GeoJSON."""
    gj = json.loads(Path(geojson_path).read_text())
    wanted = {s.strip().lower() for s in island_filter}
    geoms = []
    for feat in gj.get("features", []):
        if not feat.get("geometry"):
            continue
        props = feat.get("properties") or {}
        isle = str(props.get("isle") or props.get("ISLE") or props.get("island") or props.get("NAME") or "").strip().lower()
        if isle in wanted:
            geoms.append(shape(feat["geometry"]))
    if not geoms:
        raise ValueError(f"No coastline features matched {wanted} in {geojson_path}")
    return unary_union(geoms)


def _sample_contour_points(mask_u8: np.ndarray, num_samples: int = 240) -> Tuple[np.ndarray, np.ndarray]:
    """Sample evenly-spaced points and outward unit normals along the largest contour of a binary mask."""
    cnts, _ = cv2.findContours(mask_u8 * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not cnts:
        return np.zeros((0, 2), dtype=np.float64), np.zeros((0, 2), dtype=np.float64)
    cnt = max(cnts, key=cv2.contourArea).reshape(-1, 2).astype(np.float64)
    n_pts = len(cnt)
    if n_pts < 20:
        return cnt, np.zeros_like(cnt)

    # Arc-length parameterization
    diffs = np.diff(np.vstack([cnt, cnt[0:1]]), axis=0)
    seg_lens = np.hypot(diffs[:, 0], diffs[:, 1])
    cum = np.concatenate([[0.0], np.cumsum(seg_lens)])
    total = cum[-1]
    targets = np.linspace(0.0, total, num_samples, endpoint=False)

    idx = np.searchsorted(cum, targets, side="right") - 1
    idx = np.clip(idx, 0, n_pts - 1)
    pts = cnt[idx]

    # Smooth tangent & outward normal using +/- 6 points along contour
    k = max(3, min(10, n_pts // 120))
    prev_pts = cnt[(idx - k) % n_pts]
    next_pts = cnt[(idx + k) % n_pts]
    tang = next_pts - prev_pts
    t_norm = np.hypot(tang[:, 0], tang[:, 1])[:, None] + 1e-9
    tang /= t_norm
    # Candidate normal
    normals = np.stack([tang[:, 1], -tang[:, 0]], axis=1)

    # Ensure normals point OUTWARD (where mask == 0)
    H, W = mask_u8.shape
    probe_out = np.round(pts + normals * 4.0).astype(np.int32)
    px = np.clip(probe_out[:, 0], 0, W - 1)
    py = np.clip(probe_out[:, 1], 0, H - 1)
    if mask_u8[py, px].mean() > 0.5:
        normals = -normals

    return pts, normals


def register_coastline_affine_and_tps(
    scan_island_mask: np.ndarray,
    island_geom_utm,
    max_tps_shift_frac: float = 0.025,
    enable_tps: bool = True,
    clamp_historic_landfill: bool = True,
) -> Dict[str, object]:
    """
    Two-stage sub-pixel registration warping modern NAD83 UTM coastline (and DEM)
    onto the untouched vintage scanned plate:
      Stage 1: Multi-start global affine search (scale 0.65..1.15, rot -3..+3 deg)
               followed by Powell refinement maximizing Dice IoU + bidirectional chamfer.
      Stage 2: Smooth non-rigid Thin-Plate-Spline (RBF) rubber-sheeting along dense
               perimeter correspondences (clamped to <= 2.5% of island width) to remove
               Old Hawaiian Datum (Clarke 1866) + vintage folded paper stretch.
    """
    H, W = scan_island_mask.shape[:2]
    ys_s, xs_s = np.where(scan_island_mask > 0)
    if len(xs_s) < 100:
        raise RuntimeError("Scanned island mask is empty.")
    scan_w_px = float(xs_s.max() - xs_s.min())
    scan_h_px = float(ys_s.max() - ys_s.min())

    minx, miny, maxx, maxy = island_geom_utm.bounds
    utm_w = maxx - minx
    utm_h = maxy - miny

    # High-res UTM template mask
    tpl_w = 1000
    tpl_h = max(16, int(round(tpl_w * utm_h / utm_w)))
    tpl_mask = _rasterize_shapely_geom(island_geom_utm, (minx, miny, maxx, maxy), tpl_w, tpl_h)
    tpl_edges = cv2.Canny(tpl_mask * 255, 50, 150) > 0

    # Optimization grid (~900 px wide)
    opt_w = min(960, W)
    opt_scale = opt_w / float(W)
    opt_h = int(round(H * opt_scale))
    tgt_mask = cv2.resize(scan_island_mask, (opt_w, opt_h), interpolation=cv2.INTER_NEAREST) > 0
    tgt_edges = cv2.Canny(tgt_mask.astype(np.uint8) * 255, 50, 150) > 0
    tgt_dt = distance_transform_edt(~tgt_edges).astype(np.float32)

    sx0 = scan_w_px * opt_scale / tpl_w
    sy0 = scan_h_px * opt_scale / tpl_h
    s0 = 0.5 * (sx0 + sy0)
    cx_t = 0.5 * (xs_s.min() + xs_s.max()) * opt_scale
    cy_t = 0.5 * (ys_s.min() + ys_s.max()) * opt_scale

    def make_M(params):
        sx, sy, deg, tx, ty = params
        rad = math.radians(deg)
        ca, sa = math.cos(rad), math.sin(rad)
        a00, a01 = sx * ca, -sy * sa
        a10, a11 = sx * sa, sy * ca
        cx0, cy0 = tpl_w * 0.5, tpl_h * 0.5
        b0 = (cx_t + tx) - (a00 * cx0 + a01 * cy0)
        b1 = (cy_t + ty) - (a10 * cx0 + a11 * cy0)
        return np.array([[a00, a01, b0], [a10, a11, b1]], dtype=np.float32)

    def loss_fn(params):
        sx, sy, deg, tx, ty = params
        if sx <= 0.05 or sy <= 0.05 or abs(deg) > 8.0 or abs(sx / sy - 1.0) > 0.06:
            return 1e6
        M = make_M(params)
        warped = cv2.warpAffine(tpl_mask, M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        inter = int(np.logical_and(warped, tgt_mask).sum())
        union = int(np.logical_or(warped, tgt_mask).sum())
        iou = inter / max(1, union)
        w_edge = cv2.warpAffine(tpl_edges.astype(np.uint8), M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        edge_dist = float(tgt_dt[w_edge].mean()) if w_edge.any() else 60.0
        return (1.0 - iou) * 100.0 + edge_dist * 0.55

    # Wide multi-start search (scale 0.65..1.15, rotation -3..+3 deg)
    best_p, best_v = [s0, s0, 0.0, 0.0, 0.0], 1e9
    for mult in (0.68, 0.76, 0.84, 0.92, 0.97, 1.00, 1.03, 1.08, 1.14):
        for deg in (-3.0, -1.5, 0.0, 1.5, 3.0):
            p = [s0 * mult, s0 * mult, deg, 0.0, 0.0]
            v = loss_fn(p)
            if v < best_v:
                best_v, best_p = v, p

    res = minimize(loss_fn, best_p, method="Powell", options={"xtol": 1e-4, "ftol": 1e-4, "maxiter": 1800})
    opt_params = [float(x) for x in res.x]
    M_opt = make_M(opt_params)
    M_tpl_to_px = (M_opt / opt_scale).astype(np.float64)

    A_utm_to_tpl = np.array([
        [tpl_w / utm_w, 0.0, -minx * tpl_w / utm_w],
        [0.0, -tpl_h / utm_h, maxy * tpl_h / utm_h],
        [0.0, 0.0, 1.0],
    ], dtype=np.float64)
    M_3x3 = np.vstack([M_tpl_to_px, [0.0, 0.0, 1.0]])
    utm_to_px = M_3x3 @ A_utm_to_tpl
    px_to_utm = np.linalg.inv(utm_to_px)
    m_per_px = float(math.hypot(px_to_utm[0, 0], px_to_utm[1, 0]))

    # Evaluate Stage 1 Global Affine on FULL resolution
    aff_mask = cv2.warpAffine(tpl_mask, M_tpl_to_px.astype(np.float32), (W, H), flags=cv2.INTER_NEAREST)
    aff_iou = float(np.logical_and(aff_mask > 0, scan_island_mask > 0).sum() / max(1, np.logical_or(aff_mask > 0, scan_island_mask > 0).sum()))

    scan_edges_full = cv2.Canny(scan_island_mask * 255, 50, 150) > 0
    scan_dt_full = distance_transform_edt(~scan_edges_full).astype(np.float32)
    aff_edges_full = cv2.Canny(aff_mask * 255, 50, 150) > 0
    aff_edge_err = float(scan_dt_full[aff_edges_full].mean()) if aff_edges_full.any() else 99.0

    # ------------------------------------------------------------------
    # Stage 2: Smooth Non-Rigid Thin-Plate-Spline (TPS / RBF) Warp
    # ------------------------------------------------------------------
    # Computes backward displacement field (disp_x, disp_y) in scan-pixel space such that
    # for each scan pixel (x, y), we sample the affine-warped UTM template/DEM at (x + disp_x, y + disp_y).
    disp_x_full = np.zeros((H, W), dtype=np.float32)
    disp_y_full = np.zeros((H, W), dtype=np.float32)
    tps_ctrl_count = 0

    if enable_tps:
        max_shift_px = max(6.0, scan_w_px * max_tps_shift_frac)
        # Extract dense boundary points on BOTH affine NAD83 mask and scanned island mask
        aff_pts, aff_nrm = _sample_contour_points(aff_mask, num_samples=260)
        scn_pts, scn_nrm = _sample_contour_points(scan_island_mask, num_samples=720)

        if len(aff_pts) >= 20 and len(scn_pts) >= 40:
            # Bidirectional matching with normal consistency check -> find scan boundary target q_i for each aff point p_i
            # Remember for cv2.remap (backward map): dst(q_i) = src(p_i), so at destination q_i, backward shift is (p_i - q_i)!
            ctrl_dst = []
            ctrl_shift = []

            for i in range(len(aff_pts)):
                p = aff_pts[i]
                n = aff_nrm[i]
                diffs = scn_pts - p
                dists = np.hypot(diffs[:, 0], diffs[:, 1])
                # Normal alignment: candidate scan point should have similar outward normal (dot > 0.35)
                dots = scn_nrm @ n
                valid = (dists <= max_shift_px) & (dots > 0.35)
                if not np.any(valid):
                    continue
                # Penalize tangential sliding; prefer displacement close to normal direction
                cand_idx = np.where(valid)[0]
                cand_d = dists[cand_idx]
                cand_diff = diffs[cand_idx]
                proj_n = np.abs(cand_diff @ n)
                tang_pen = np.sqrt(np.maximum(0.0, cand_d**2 - proj_n**2))
                score = cand_d + 0.35 * tang_pen
                best_j = cand_idx[int(np.argmin(score))]
                q = scn_pts[best_j]
                shift = p - q  # backward displacement: sample affine src at q + shift = p
                if math.hypot(shift[0], shift[1]) <= max_shift_px:
                    ctrl_dst.append(q)
                    ctrl_shift.append(shift)

            if len(ctrl_dst) >= 16:
                ctrl_dst_arr = np.asarray(ctrl_dst, dtype=np.float64)
                ctrl_shift_arr = np.asarray(ctrl_shift, dtype=np.float64)

                # Reject local vector outliers compared to k=8 spatial neighbors (protects bays/inlets from glitches)
                keep = np.ones(len(ctrl_dst_arr), dtype=bool)
                for i in range(len(ctrl_dst_arr)):
                    d_nb = np.hypot(ctrl_dst_arr[:, 0] - ctrl_dst_arr[i, 0], ctrl_dst_arr[:, 1] - ctrl_dst_arr[i, 1])
                    nb_idx = np.argsort(d_nb)[1:9]
                    med_s = np.median(ctrl_shift_arr[nb_idx], axis=0)
                    err = math.hypot(ctrl_shift_arr[i, 0] - med_s[0], ctrl_shift_arr[i, 1] - med_s[1])
                    if err > max(5.5, max_shift_px * 0.32):
                        keep[i] = False

                ctrl_dst_arr = ctrl_dst_arr[keep]
                ctrl_shift_arr = ctrl_shift_arr[keep]
                tps_ctrl_count = int(len(ctrl_dst_arr))

                if tps_ctrl_count >= 12:
                    # Normalize coordinates to [-1, 1]^2 so TPS kernel r^2 ln(r) is perfectly conditioned at any DPI (2K..11K+)
                    cx_norm = 0.5 * (W - 1)
                    cy_norm = 0.5 * (H - 1)
                    sc_norm = 0.5 * max(W, H)

                    def _to_norm(xy: np.ndarray) -> np.ndarray:
                        return np.stack([(xy[:, 0] - cx_norm) / sc_norm, (xy[:, 1] - cy_norm) / sc_norm], axis=1)

                    # Add gentle zero-displacement anchor ring far outside island bbox to prevent wild extrapolation
                    bx0, bx1 = max(0, xs_s.min() - int(scan_w_px * 0.25)), min(W - 1, xs_s.max() + int(scan_w_px * 0.25))
                    by0, by1 = max(0, ys_s.min() - int(scan_h_px * 0.25)), min(H - 1, ys_s.max() + int(scan_h_px * 0.25))
                    ring = []
                    for t in np.linspace(0.0, 1.0, 8):
                        ring.extend([
                            [bx0 + t * (bx1 - bx0), by0],
                            [bx0 + t * (bx1 - bx0), by1],
                            [bx0, by0 + t * (by1 - by0)],
                            [bx1, by0 + t * (by1 - by0)],
                        ])
                    ring_arr = np.asarray(ring, dtype=np.float64)
                    all_pts_n = _to_norm(np.vstack([ctrl_dst_arr, ring_arr]))
                    all_val = np.vstack([ctrl_shift_arr, np.zeros((len(ring_arr), 2), dtype=np.float64)])

                    # Fit scale-invariant regularized Thin-Plate Spline in [-1, 1]^2
                    tps = RBFInterpolator(all_pts_n, all_val, kernel="thin_plate_spline", smoothing=0.0025)
                    gs = 4
                    gw = (W + gs - 1) // gs
                    gh = (H + gs - 1) // gs
                    gx = np.linspace(0, W - 1, gw)
                    gy = np.linspace(0, H - 1, gh)
                    XX, YY = np.meshgrid(gx, gy)
                    grid_xy_n = _to_norm(np.stack([XX.ravel(), YY.ravel()], axis=1))
                    pred = tps(grid_xy_n).reshape(gh, gw, 2)

                    dx_small = pred[:, :, 0].astype(np.float32)
                    dy_small = pred[:, :, 1].astype(np.float32)

                    mag = np.hypot(dx_small, dy_small)
                    scale_c = np.where(mag > max_shift_px, max_shift_px / (mag + 1e-6), 1.0)
                    dx_small *= scale_c
                    dy_small *= scale_c

                    disp_x_full = cv2.resize(dx_small, (W, H), interpolation=cv2.INTER_CUBIC)
                    disp_y_full = cv2.resize(dy_small, (W, H), interpolation=cv2.INTER_CUBIC)

                    # Pass 2 refinement composed via exact PULLBACK: u_tot(x) = u2(x) + u1(x + u2(x))
                    grid_x_full, grid_y_full = np.meshgrid(
                        np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32)
                    )
                    pass1_mask = cv2.remap(
                        aff_mask,
                        grid_x_full + disp_x_full,
                        grid_y_full + disp_y_full,
                        interpolation=cv2.INTER_NEAREST,
                        borderMode=cv2.BORDER_CONSTANT,
                        borderValue=0,
                    )
                    p1_pts, p1_nrm = _sample_contour_points(pass1_mask, num_samples=260)
                    if len(p1_pts) >= 20:
                        res_dst, res_sh = [], []
                        lim2 = max_shift_px * 0.45
                        for i in range(len(p1_pts)):
                            p = p1_pts[i]
                            n = p1_nrm[i]
                            diffs = scn_pts - p
                            dists = np.hypot(diffs[:, 0], diffs[:, 1])
                            dots = scn_nrm @ n
                            valid = (dists <= lim2) & (dots > 0.45)
                            if not np.any(valid):
                                continue
                            c_idx = np.where(valid)[0]
                            best_j = c_idx[int(np.argmin(dists[c_idx]))]
                            q = scn_pts[best_j]
                            sh = p - q
                            if math.hypot(sh[0], sh[1]) <= lim2:
                                res_dst.append(q)
                                res_sh.append(sh)
                        if len(res_dst) >= 16:
                            r_dst = np.asarray(res_dst, dtype=np.float64)
                            r_sh = np.asarray(res_sh, dtype=np.float64)
                            tps2 = RBFInterpolator(
                                _to_norm(np.vstack([r_dst, ring_arr])),
                                np.vstack([r_sh, np.zeros((len(ring_arr), 2), dtype=np.float64)]),
                                kernel="thin_plate_spline",
                                smoothing=0.0012,
                            )
                            pred2 = tps2(grid_xy_n).reshape(gh, gw, 2)
                            dx2 = cv2.resize(pred2[:, :, 0].astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
                            dy2 = cv2.resize(pred2[:, :, 1].astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
                            # Exact pullback composition: sample u1 at (x + u2(x)) then add u2(x)
                            u1_at_x2_x = cv2.remap(
                                disp_x_full, grid_x_full + dx2, grid_y_full + dy2,
                                interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE,
                            )
                            u1_at_x2_y = cv2.remap(
                                disp_y_full, grid_x_full + dx2, grid_y_full + dy2,
                                interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE,
                            )
                            disp_x_full = dx2 + u1_at_x2_x
                            disp_y_full = dy2 + u1_at_x2_y
                            tot_mag = np.hypot(disp_x_full, disp_y_full)
                            sc_tot = np.where(tot_mag > max_shift_px, max_shift_px / (tot_mag + 1e-6), 1.0)
                            disp_x_full *= sc_tot
                            disp_y_full *= sc_tot

    grid_x, grid_y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))

    # Diffeomorphism Jacobian determinant guard: ensure det(J) >= 0.25 and folded_pixels == 0 everywhere!
    def _jacobian_stats(dx: np.ndarray, dy: np.ndarray) -> Tuple[float, float, float, int]:
        dx_s = dx[::2, ::2].astype(np.float64)
        dy_s = dy[::2, ::2].astype(np.float64)
        ddx_dy, ddx_dx = np.gradient(dx_s, 2.0, 2.0)
        ddy_dy, ddy_dx = np.gradient(dy_s, 2.0, 2.0)
        det_j = (1.0 + ddx_dx) * (1.0 + ddy_dy) - ddx_dy * ddy_dx
        return (
            float(det_j.min()),
            float(np.percentile(det_j, 1)),
            float(det_j.max()),
            int((det_j <= 0.0).sum()),
        )

    min_det_j, p01_det_j, max_det_j, folded_px = _jacobian_stats(disp_x_full, disp_y_full)
    damp_iters = 0
    while (min_det_j < 0.28 or folded_px > 0) and damp_iters < 14:
        disp_x_full = gaussian_filter(disp_x_full, sigma=4.0) * 0.90
        disp_y_full = gaussian_filter(disp_y_full, sigma=4.0) * 0.90
        min_det_j, p01_det_j, max_det_j, folded_px = _jacobian_stats(disp_x_full, disp_y_full)
        damp_iters += 1

    map_x = grid_x + disp_x_full
    map_y = grid_y + disp_y_full
    tps_mask_raw = cv2.remap(aff_mask, map_x, map_y, interpolation=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

    # Historic landfill / anachronistic shoreline clamp:
    # Modern NAD83 coastlines include post-publication reclaimed land (e.g. 1977 Honolulu Reef Runway on a 1938 plate)
    # that extends into open ocean on the vintage print. Gently clamp any TPS protrusion lying > 5 px outside the
    # verified scanned island silhouette so ZERO terrain spills into historic printed ocean!
    if clamp_historic_landfill:
        clamp_rad = max(7, int(round(W * 0.0045)) | 1)  # ~9 px diameter (~4.5 px radius)
        scan_env = cv2.dilate(scan_island_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (clamp_rad, clamp_rad)))
        tps_mask = (tps_mask_raw & scan_env).astype(np.uint8)
        # Keep main connected component + valid nearshore islets (drops detached modern landfill islands)
        n_tm, lbl_tm, st_tm, _ = cv2.connectedComponentsWithStats(tps_mask, connectivity=8)
        if n_tm > 1:
            clean_tm = np.zeros_like(tps_mask)
            for i in range(1, n_tm):
                if st_tm[i, cv2.CC_STAT_AREA] >= 35:
                    clean_tm[lbl_tm == i] = 1
            tps_mask = clean_tm
    else:
        tps_mask = tps_mask_raw

    tps_iou = float(np.logical_and(tps_mask > 0, scan_island_mask > 0).sum() / max(1, np.logical_or(tps_mask > 0, scan_island_mask > 0).sum()))
    tps_edges_full = cv2.Canny(tps_mask * 255, 50, 150) > 0
    if tps_edges_full.any():
        errs = scan_dt_full[tps_edges_full]
        tps_mean_err = float(errs.mean())
        tps_median_err = float(np.median(errs))
        tps_p95_err = float(np.percentile(errs, 95))
        tps_max_err = float(errs.max())
    else:
        tps_mean_err = tps_median_err = tps_p95_err = tps_max_err = 99.0

    # Also compute reverse distance (scan edge to TPS edge) for symmetric quality verification
    tps_dt_full = distance_transform_edt(~tps_edges_full).astype(np.float32)
    sym_edge_err = float(0.5 * (tps_mean_err + float(tps_dt_full[scan_edges_full].mean()))) if scan_edges_full.any() else tps_mean_err

    return {
        "affine_island_mask": aff_mask,
        "warped_island_mask": tps_mask,
        "M_tpl_to_px": M_tpl_to_px,
        "utm_to_px": utm_to_px,
        "px_to_utm": px_to_utm,
        "utm_bounds": (minx, miny, maxx, maxy),
        "tpl_shape": (tpl_h, tpl_w),
        "disp_x": disp_x_full,
        "disp_y": disp_y_full,
        "m_per_px": m_per_px,
        "metrics": {
            "affine_iou": round(aff_iou, 4),
            "affine_mean_edge_err_px": round(aff_edge_err, 2),
            "tps_iou": round(tps_iou, 4),
            "tps_mean_edge_err_px": round(tps_mean_err, 2),
            "tps_median_edge_err_px": round(tps_median_err, 2),
            "tps_sym_edge_err_px": round(sym_edge_err, 2),
            "tps_p95_edge_err_px": round(tps_p95_err, 2),
            "tps_max_edge_err_px": round(tps_max_err, 2),
            "tps_ctrl_points": tps_ctrl_count,
            "tps_max_disp_px": round(float(np.hypot(disp_x_full, disp_y_full).max()), 2),
            "min_det_j": round(min_det_j, 4),
            "p01_det_j": round(p01_det_j, 4),
            "max_det_j": round(max_det_j, 4),
            "folded_pixels": int(folded_px),
            "diffeomorphic_pass": bool(min_det_j >= 0.25 and folded_px == 0),
        },
    }


def warp_utm_raster_to_plate(
    z_utm: np.ndarray,
    reg_result: Dict[str, object],
    out_shape: Tuple[int, int],
    mask_to_coastline: bool = True,
) -> np.ndarray:
    """Warp any UTM raster (such as USGS 3DEP 10m DEM) onto the vintage plate via Affine + TPS."""
    H, W = out_shape
    dem_h, dem_w = z_utm.shape[:2]
    tpl_h, tpl_w = reg_result["tpl_shape"]
    M_tpl_to_px = reg_result["M_tpl_to_px"]
    M_3x3 = np.vstack([M_tpl_to_px, [0.0, 0.0, 1.0]])
    S_dem_to_tpl = np.array([[tpl_w / dem_w, 0.0, 0.0], [0.0, tpl_h / dem_h, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)
    M_dem_to_px = (M_3x3 @ S_dem_to_tpl)[:2, :].astype(np.float32)

    z_aff = cv2.warpAffine(z_utm.astype(np.float32), M_dem_to_px, (W, H), flags=cv2.INTER_LINEAR, borderValue=0.0)
    grid_x, grid_y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    z_tps = cv2.remap(
        z_aff,
        grid_x + reg_result["disp_x"],
        grid_y + reg_result["disp_y"],
        interpolation=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=0.0,
    )
    if mask_to_coastline:
        z_tps = z_tps * (reg_result["warped_island_mask"] > 0).astype(np.float32)
    return z_tps


# ==============================================================================
# 4. FRAMED DETAIL INSET DETECTOR (e.g. TOP-LEFT HONOLULU INSET, MAUI INSETS)
# ==============================================================================

def _side_ink_coverage(dark_u8: np.ndarray, x: int, y: int, w: int, h: int, tol: int = 2) -> Tuple[float, float, float, float]:
    """Return individual ink coverage fractions (top, bottom, left, right) along the 4 edges of (x, y, w, h)."""
    H, W = dark_u8.shape
    if w < 4 or h < 4:
        return (0.0, 0.0, 0.0, 0.0)
    top = float((dark_u8[max(0, y - tol) : min(H, y + tol + 1), max(0, x) : min(W, x + w)] > 0).max(axis=0).mean())
    bot = float((dark_u8[max(0, y + h - tol) : min(H, y + h + tol + 1), max(0, x) : min(W, x + w)] > 0).max(axis=0).mean())
    lft = float((dark_u8[max(0, y) : min(H, y + h), max(0, x - tol) : min(W, x + tol + 1)] > 0).max(axis=1).mean())
    rgt = float((dark_u8[max(0, y) : min(H, y + h), max(0, x + w - tol) : min(W, x + w + tol + 1)] > 0).max(axis=1).mean())
    return (top, bot, lft, rgt)


def _nms_boxes(boxes: List[Tuple[int, int, int, int, float]], iou_thr: float = 0.35) -> List[Tuple[int, int, int, int]]:
    boxes = sorted(boxes, key=lambda b: b[4], reverse=True)
    kept: List[Tuple[int, int, int, int]] = []
    for x, y, w, h, _ in boxes:
        ok = True
        for kx, ky, kw, kh in kept:
            ix0, iy0 = max(x, kx), max(y, ky)
            ix1, iy1 = min(x + w, kx + kw), min(y + h, ky + kh)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                if inter / max(1, min(w * h, kw * kh)) > iou_thr:
                    ok = False
                    break
        if ok:
            kept.append((int(x), int(y), int(w), int(h)))
    return kept


def detect_detail_insets(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    island_mask: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    """
    Detect framed rectangular detail inset maps (e.g. top-left Honolulu inset on Oahu 1938,
    or INSERT A / INSERT B on Maui 1942) by extracting strong long horizontal & vertical
    frame lines inside the main neatline and pairing closed rectangular frames.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)

    # Adaptive local dark-ink mask (captures fine 1-2px inset border lines cleanly)
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(9.0, W * 0.006))
    dark_u8 = (((bg.astype(np.float32) - gray.astype(np.float32)) > 18.0) & (gray < 195)).astype(np.uint8) * 255

    # Extract long straight horizontal & vertical lines (>= 4.5% of image dimension)
    kh = max(25, int(round(W * 0.045)))
    kv = max(25, int(round(H * 0.045)))
    h_lines = cv2.morphologyEx(dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    v_lines = cv2.morphologyEx(dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))

    # Restrict strictly INSIDE the main neatline (excluding the neatline itself by 10px)
    pad = max(8, int(round(W * 0.004)))
    roi_h = np.zeros_like(h_lines)
    roi_v = np.zeros_like(v_lines)
    roi_h[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad] = h_lines[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad]
    roi_v[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad] = v_lines[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad]

    # Identify map-spanning lat/lon graticule lines: any row/col whose dark line spans >= 52% of the neatline!
    neat_w = max(1, nx1 - nx0)
    neat_h = max(1, ny1 - ny0)
    row_span = (cv2.dilate(roi_h, np.ones((3, 1), np.uint8)) > 0)[:, nx0:nx1].mean(axis=1)
    col_span = (cv2.dilate(roi_v, np.ones((1, 3), np.uint8)) > 0)[ny0:ny1, :].mean(axis=0)
    grat_rows = row_span > 0.50
    grat_cols = col_span > 0.50

    # Collect horizontal and vertical line segments via connected components (ignoring map-spanning graticule lines!)
    h_segs = []
    n_h, _, st_h, _ = cv2.connectedComponentsWithStats(cv2.dilate(roi_h, np.ones((3, 9), np.uint8)), connectivity=8)
    for i in range(1, n_h):
        x, y, bw, bh, _ = st_h[i]
        yc = y + bh // 2
        if bw >= W * 0.08 and bh <= max(12, H * 0.012) and bw < neat_w * 0.55:
            if not np.any(grat_rows[max(0, yc - 3) : min(H, yc + 4)]):
                h_segs.append((x, yc, x + bw))

    v_segs = []
    n_v, _, st_v, _ = cv2.connectedComponentsWithStats(cv2.dilate(roi_v, np.ones((9, 3), np.uint8)), connectivity=8)
    for i in range(1, n_v):
        x, y, bw, bh, _ = st_v[i]
        xc = x + bw // 2
        if bh >= H * 0.08 and bw <= max(12, W * 0.012) and bh < neat_h * 0.55:
            if not np.any(grat_cols[max(0, xc - 3) : min(W, xc + 4)]):
                v_segs.append((xc, y, y + bh))

    candidates: List[Tuple[int, int, int, int, float]] = []
    min_w, max_w = int(W * 0.09), int(W * 0.42)
    min_h, max_h = int(H * 0.09), int(H * 0.42)

    def _cluster_vals(vals, tol=8):
        if not vals:
            return []
        vals = sorted(vals)
        groups = [[vals[0]]]
        for v in vals[1:]:
            if v - groups[-1][-1] <= tol:
                groups[-1].append(v)
            else:
                groups.append([v])
        return [int(round(np.mean(g))) for g in groups]

    ys_cand = _cluster_vals([s[1] for s in h_segs], tol=8)
    xs_cand = _cluster_vals([s[0] for s in v_segs], tol=8)

    for i in range(len(xs_cand)):
        for j in range(i + 1, len(xs_cand)):
            x0, x1 = xs_cand[i], xs_cand[j]
            bw = x1 - x0
            if bw < min_w or bw > max_w:
                continue
            for a in range(len(ys_cand)):
                for b in range(a + 1, len(ys_cand)):
                    y0, y1 = ys_cand[a], ys_cand[b]
                    bh = y1 - y0
                    if bh < min_h or bh > max_h:
                        continue
                    aspect = bw / float(bh)
                    if aspect < 0.45 or aspect > 2.4:
                        continue
                    # Verify all 4 sides have strong dark ink (allows minor cartographic break on 1 side)
                    top, bot, lft, rgt = _side_ink_coverage(dark_u8, x0, y0, bw, bh, tol=3)
                    min_s = min(top, bot, lft, rgt)
                    avg_s = 0.25 * (top + bot + lft + rgt)
                    if avg_s < 0.80 or min_s < 0.65:
                        continue
                    # Reject if overlapping hero island
                    if island_mask is not None:
                        ov = float((island_mask[y0:y1, x0:x1] > 0).mean())
                        if ov > 0.08:
                            continue
                    # Reject empty rectangles: detail insets contain dense interior map ink
                    inner = dark_u8[y0 + 10 : y1 - 10, x0 + 10 : x1 - 10] > 0
                    ink_frac = float(inner.mean()) if inner.size else 0.0
                    if ink_frac < 0.015 or ink_frac > 0.55:
                        continue
                    # Verify edges terminate near corners (not continuing far outside in all directions like a grid)
                    ext_len = max(30, int(W * 0.025))
                    overhangs = 0
                    for (yy, xx_s, xx_e) in [
                        (y0, max(nx0 + pad, x0 - ext_len), max(nx0 + pad, x0 - 8)),
                        (y0, min(nx1 - pad, x1 + 8), min(nx1 - pad, x1 + ext_len)),
                        (y1, max(nx0 + pad, x0 - ext_len), max(nx0 + pad, x0 - 8)),
                        (y1, min(nx1 - pad, x1 + 8), min(nx1 - pad, x1 + ext_len)),
                    ]:
                        if xx_e > xx_s + 10 and (roi_h[max(0, yy - 2) : min(H, yy + 3), xx_s:xx_e] > 0).mean() > 0.55:
                            overhangs += 1
                    for (xx, yy_s, yy_e) in [
                        (x0, max(ny0 + pad, y0 - ext_len), max(ny0 + pad, y0 - 8)),
                        (x0, min(ny1 - pad, y1 + 8), min(ny1 - pad, y1 + ext_len)),
                        (x1, max(ny0 + pad, y0 - ext_len), max(ny0 + pad, y0 - 8)),
                        (x1, min(ny1 - pad, y1 + 8), min(ny1 - pad, y1 + ext_len)),
                    ]:
                        if yy_e > yy_s + 10 and (roi_v[yy_s:yy_e, max(0, xx - 2) : min(W, xx + 3)] > 0).mean() > 0.55:
                            overhangs += 1
                    if overhangs >= 2:
                        continue

                    score = avg_s * 100.0 + min_s * 50.0 + math.sqrt(bw * bh) * 0.05
                    candidates.append((x0, y0, bw, bh, score))

    kept = _nms_boxes(candidates, iou_thr=0.25)

    # Prefer the tightest outer frame if nested double borders exist
    inset_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, bw, bh in kept:
        inset_mask[y : y + bh, x : x + bw] = 1

    return {
        "boxes": kept,
        "inset_mask": inset_mask,
    }


# ==============================================================================
# 5. UNIFIED LEGEND TILE DETECTOR (PRINTED SYMBOL BOXES + COLORED ROCK SWATCHES)
# ==============================================================================

def detect_legend_tiles(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    island_mask: np.ndarray,
    inset_mask: np.ndarray,
    bottom_strip_y0: int,
    paper_lab: np.ndarray,
) -> Dict[str, object]:
    """
    Detect ALL legend tiles across the ENTIRE sheet (both inside the neatline AND
    in left/right margins outside the neatline, excluding hero island, detail insets,
    and bottom cross-section strip):

      Pass A — Axis-Aligned Printed-Box Detector:
               Catches ALL black-bordered symbol tiles with cream paper interiors
               (e.g., all 27 bottom-left EXPLANATION icon boxes on Oahu 1938) AND
               bordered colored swatches. Uses horizontal+vertical dark-ink morphology,
               enclosed-cell extraction, and strict 4-side border verification.

      Pass B — Local-Paper Colored Rock Swatch Detector:
               Catches ALL colored geologic swatch rectangles (both single-color
               sedimentary swatches AND multi-color compound igneous blocks such as
               Honolulu/Koolau/Kailua/Waianae volcanic series on the right margin),
               with strict rectangularity and chroma checks so zero title text or
               blank boxes ever pass.
    """
    H, W = img_rgb.shape[:2]
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)

    # Build exclusion mask: dilated island + detail insets + bottom cross-section margin + outer 4px rim
    excl = np.zeros((H, W), dtype=bool)
    k_dil = max(11, int(round(W * 0.008)) | 1)
    excl |= cv2.dilate((island_mask > 0).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_dil, k_dil))) > 0
    excl |= (inset_mask > 0)
    excl[max(0, bottom_strip_y0) :, :] = True
    excl[:4, :] = True
    excl[:, :4] = True
    excl[:, W - 4 :] = True

    # Smooth local paper LAB (downsampled morph-closing removes dark ink & colored boxes while tracking local paper tint!)
    ds = 8
    small_lab = cv2.resize(lab, (W // ds, H // ds), interpolation=cv2.INTER_AREA)
    # Local paper is brighter than ink/swatches -> morphological close on L, median on a/b
    k_bg = max(13, int(round((W // ds) * 0.075)) | 1)
    bg_L = cv2.morphologyEx(small_lab[:, :, 0], cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_bg, k_bg)))
    bg_L = cv2.GaussianBlur(bg_L, (0, 0), sigmaX=5.0)
    bg_a = cv2.medianBlur(np.clip(small_lab[:, :, 1], 0, 255).astype(np.uint8), min(31, k_bg | 1)).astype(np.float32)
    bg_b = cv2.medianBlur(np.clip(small_lab[:, :, 2], 0, 255).astype(np.uint8), min(31, k_bg | 1)).astype(np.float32)
    bg_a = cv2.GaussianBlur(bg_a, (0, 0), sigmaX=5.0)
    bg_b = cv2.GaussianBlur(bg_b, (0, 0), sigmaX=5.0)

    local_L = cv2.resize(bg_L, (W, H), interpolation=cv2.INTER_LINEAR)
    local_a = cv2.resize(bg_a, (W, H), interpolation=cv2.INTER_LINEAR)
    local_b = cv2.resize(bg_b, (W, H), interpolation=cv2.INTER_LINEAR)

    da_loc = lab[:, :, 1] - local_a
    db_loc = lab[:, :, 2] - local_b
    chroma_loc = np.hypot(da_loc, db_loc)
    dL_loc = local_L - lab[:, :, 0]

    # ------------------------------------------------------------------
    # PASS A: Direct H-Line + V-Line Printed-Box Detector (Black-Bordered Symbol & Swatch Boxes)
    # ------------------------------------------------------------------
    # Adaptive dark ink relative to local background catches crisp 1px printed box borders everywhere;
    # dark_full_u8 additionally includes solid dark interiors (gray < 118) for verifying dark-fill boxes like 'Wharves'.
    bg_gray = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(7.0, W * 0.0045))
    dark_local_u8 = (((bg_gray.astype(np.float32) - gray.astype(np.float32)) > 10.5) & (gray < 218)).astype(np.uint8) * 255
    dark_box_u8 = cv2.bitwise_or(dark_local_u8, (gray < 118).astype(np.uint8) * 255)

    # Extract straight horizontal and vertical line segments from dark_local_u8 (fast & clean, zero solid-blob blowup!)
    kh_box = max(9, int(round(W * 0.0050)))   # ~11 px on 2200w
    kv_box = max(6, int(round(H * 0.0040)))   # ~7 px on 1761h
    h_box = cv2.morphologyEx(dark_local_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh_box, 1)))
    v_box = cv2.morphologyEx(dark_local_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv_box)))

    h_line_clean = cv2.morphologyEx(h_box, cv2.MORPH_CLOSE, np.ones((1, 5), np.uint8))
    v_line_clean = cv2.morphologyEx(v_box, cv2.MORPH_CLOSE, np.ones((5, 1), np.uint8))

    sym_min_w, sym_max_w = int(W * 0.009), int(W * 0.14)
    sym_min_h, sym_max_h = int(H * 0.008), int(H * 0.042)

    def _straight_border_coverage(x: int, y: int, bw: int, bh: int, tol: int = 2) -> Tuple[float, float, float, float]:
        """Measure coverage using ONLY straight H-lines on top/bot and straight V-lines on left/right!"""
        top = float((h_line_clean[max(0, y - tol) : min(H, y + tol + 1), max(0, x + 1) : min(W, x + bw - 1)] > 0).max(axis=0).mean()) if bw > 3 else 0.0
        bot = float((h_line_clean[max(0, y + bh - tol) : min(H, y + bh + tol + 1), max(0, x + 1) : min(W, x + bw - 1)] > 0).max(axis=0).mean()) if bw > 3 else 0.0
        lft = float((v_line_clean[max(0, y + 1) : min(H, y + bh - 1), max(0, x - tol) : min(W, x + tol + 1)] > 0).max(axis=1).mean()) if bh > 3 else 0.0
        rgt = float((v_line_clean[max(0, y + 1) : min(H, y + bh - 1), max(0, x + bw - tol) : min(W, x + bw + tol + 1)] > 0).max(axis=1).mean()) if bh > 3 else 0.0
        return (top, bot, lft, rgt)

    # Extract individual horizontal segments from h_line_clean (ignoring long map-spanning lines)
    n_hs, _, st_hs, _ = cv2.connectedComponentsWithStats(h_line_clean, connectivity=8)
    h_segs_box: List[Tuple[int, int, int]] = []  # (x0, y_mid, x1)
    for i in range(1, n_hs):
        sx, sy, sbw, sbh, _ = st_hs[i]
        if sbw >= sym_min_w - 4 and sbw <= sym_max_w + 4 and sbh <= 5:
            if excl[sy : sy + sbh, sx : sx + sbw].mean() < 0.20:
                h_segs_box.append((sx, sy + sbh // 2, sx + sbw))

    # Pair matching top/bottom horizontal segments with aligned x-overlap (>= 65%) and verified straight V edges!
    # Completely independent of box interior content (works on empty boxes, dense Wharves, Contours, Lakes, Rock Swatches!)
    printed_box_cands: List[Tuple[int, int, int, int, float]] = []
    h_segs_box.sort(key=lambda s: (s[1], s[0]))
    for idx_a, (ax0, ay, ax1) in enumerate(h_segs_box):
        for idx_b in range(idx_a + 1, len(h_segs_box)):
            bx0, by, bx1 = h_segs_box[idx_b]
            bh = by - ay
            if bh < sym_min_h:
                continue
            if bh > sym_max_h:
                break
            ov_x = min(ax1, bx1) - max(ax0, bx0)
            max_w_ab = max(ax1 - ax0, bx1 - bx0)
            if ov_x < 0.62 * max(1, max_w_ab):
                continue
            # Use the outer aligned span when one side has a fold-weakened corner, refining against v_line_clean
            x0 = min(ax0, bx0) if abs(ax0 - bx0) <= 10 else int(round(0.5 * (ax0 + bx0)))
            x1 = max(ax1, bx1) if abs(ax1 - bx1) <= 10 else int(round(0.5 * (ax1 + bx1)))
            bw = x1 - x0
            if bw < sym_min_w or bw > sym_max_w:
                continue
            aspect = bw / float(bh)
            if aspect < 0.55 or aspect > 8.5:
                continue
            if excl[ay : by + 1, x0 : x1 + 1].mean() > 0.15:
                continue

            top, bot, lft, rgt = _straight_border_coverage(x0, ay, bw, bh, tol=2)
            sides_sorted = sorted([top, bot, lft, rgt])
            min_s = sides_sorted[0]
            second_min = sides_sorted[1]
            avg_s = 0.25 * (top + bot + lft + rgt)
            # Allow 1 edge slightly weakened by a fold crease (>= 0.44) PROVIDED the other 3 sides are crisp (>= 0.78)
            # AND raw dark ink (tol=2) confirms all 4 sides exist (>= 0.70)!
            if avg_s < 0.79 or second_min < 0.78 or min_s < 0.44:
                continue

            top_raw, bot_raw, lft_raw, rgt_raw = _side_ink_coverage(dark_box_u8, x0, ay, bw, bh, tol=2)
            if min(top_raw, bot_raw, lft_raw, rgt_raw) < 0.70:
                continue

            # Prefer tighter height (exact bottom border over stray underline in caption below) + stronger straight edges
            score = avg_s * 110.0 + min_s * 55.0 + min(top_raw, bot_raw, lft_raw, rgt_raw) * 25.0 - bh * 0.65
            printed_box_cands.append((x0, ay, bw, bh, score))

    # Secondary check: enclosed cells of (h_line_clean | v_line_clean)
    grid_lines = cv2.bitwise_or(
        cv2.dilate(h_line_clean, np.ones((1, 3), np.uint8)),
        cv2.dilate(v_line_clean, np.ones((3, 1), np.uint8)),
    )
    inv_grid = (grid_lines == 0).astype(np.uint8)
    n_c, _, st_c, _ = cv2.connectedComponentsWithStats(inv_grid, connectivity=4)
    for i in range(1, n_c):
        ix, iy, iw, ih, area = st_c[i]
        x, y = max(0, ix - 1), max(0, iy - 1)
        bw, bh = min(W - x, iw + 2), min(H - y, ih + 2)
        if bw < sym_min_w or bw > sym_max_w or bh < sym_min_h or bh > sym_max_h:
            continue
        aspect = bw / float(bh)
        if aspect < 0.55 or aspect > 8.5 or (area / float(max(1, iw * ih))) < 0.82:
            continue
        if excl[y : y + bh, x : x + bw].mean() > 0.15:
            continue
        top, bot, lft, rgt = _straight_border_coverage(x, y, bw, bh, tol=2)
        sides_sorted = sorted([top, bot, lft, rgt])
        if sides_sorted[0] < 0.44 or sides_sorted[1] < 0.78 or 0.25 * (top + bot + lft + rgt) < 0.79:
            continue
        top_raw, bot_raw, lft_raw, rgt_raw = _side_ink_coverage(dark_box_u8, x, y, bw, bh, tol=2)
        if min(top_raw, bot_raw, lft_raw, rgt_raw) < 0.70:
            continue
        score = 0.25 * (top + bot + lft + rgt) * 100.0 + sides_sorted[0] * 50.0 - bh * 0.65
        printed_box_cands.append((x, y, bw, bh, score))

    printed_boxes = _nms_boxes(printed_box_cands, iou_thr=0.35)

    # ------------------------------------------------------------------
    # PASS B: Colored Geologic Rock Swatch Detector (Bordered OR Borderless + Compound Blocks!)
    # ------------------------------------------------------------------
    hsv = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2HSV)
    da_glob = lab[:, :, 1] - paper_lab[1]
    db_glob = lab[:, :, 2] - paper_lab[2]
    chroma_glob = np.hypot(da_glob, db_glob)

    # Nearshore buffer (2.5% of W around main island) protects tiny offshore colored islets
    # (like Coconut Island / Mokuoloe / Sand Island / Laie islets) from falsely triggering as borderless swatches!
    k_near = max(21, int(round(W * 0.025)) | 1)
    near_island = cv2.dilate((island_mask > 0).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_near, k_near))) > 0

    swatch_px = (
        ((chroma_loc > 13.5) & (chroma_glob > 11.5))
        | ((chroma_loc > 10.5) & (hsv[:, :, 1] > 78) & (dL_loc > 12.0))
        | ((db_loc < -11.0) & (dL_loc > 18.0) & (chroma_loc > 11.0))
    ) & (~excl)

    sw_u8 = swatch_px.astype(np.uint8) * 255
    sw_u8 = cv2.morphologyEx(sw_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))
    sw_u8 = cv2.morphologyEx(sw_u8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5)))
    sw_u8 = binary_fill_holes(sw_u8 > 0).astype(np.uint8) * 255

    n_sw, lbl_sw, st_sw, _ = cv2.connectedComponentsWithStats(sw_u8, connectivity=8)
    sw_min_w, sw_max_w = int(W * 0.008), int(W * 0.16)
    sw_min_h, sw_max_h = int(H * 0.007), int(H * 0.045)

    rock_swatch_cands: List[Tuple[int, int, int, int, float]] = []
    for i in range(1, n_sw):
        x, y, bw, bh, area = st_sw[i]
        if bw < sw_min_w or bw > sw_max_w or bh < sw_min_h or bh > sw_max_h:
            continue
        aspect = bw / float(bh)
        if aspect < 0.45 or aspect > 9.0:
            continue
        fill = area / float(max(1, bw * bh))
        if fill < 0.76:
            continue
        if excl[y : y + bh, x : x + bw].mean() > 0.10:
            continue

        patch_ch = chroma_loc[y : y + bh, x : x + bw]
        if float(np.median(patch_ch)) < 14.5:
            continue

        # Snap to crisp straight printed border if present (up to +8px right/left for striped swatches like Pls!)
        rx, ry, rw, rh = x, y, bw, bh
        best_border_min = 0.0
        best_border_score = -1.0
        for dx0 in (0, -1, -2, -4):
            for dy0 in (0, -1, -2):
                for dx1 in (0, 1, 2, 4, 6, 8):
                    for dy1 in (0, 1, 2, 3):
                        tx0, ty0 = max(0, x + dx0), max(0, y + dy0)
                        tx1, ty1 = min(W - 1, x + bw + dx1), min(H - 1, y + bh + dy1)
                        tw_c, th_c = tx1 - tx0, ty1 - ty0
                        if tw_c < sw_min_w or th_c < sw_min_h:
                            continue
                        top, bot, lft, rgt = _straight_border_coverage(tx0, ty0, tw_c, th_c, tol=2)
                        mn = min(top, bot, lft, rgt)
                        av = 0.25 * (top + bot + lft + rgt)
                        b_score = av + 0.35 * mn + 0.008 * (tw_c + th_c)
                        if mn >= 0.55 and av >= 0.74 and b_score > best_border_score:
                            best_border_min = mn
                            best_border_score = b_score
                            rx, ry, rw, rh = tx0, ty0, tw_c, th_c

        has_printed_border = best_border_min >= 0.55 and best_border_score > 0.0
        if not has_printed_border:
            # Borderless colored swatches MUST NOT be tiny organic offshore islets near the coast
            # and MUST have razor-sharp rectangular geometry (fill >= 0.87!)
            if near_island[y : y + bh, x : x + bw].mean() > 0.05:
                continue
            if fill < 0.87:
                continue

        score = (150.0 if has_printed_border else 80.0) + fill * 100.0 + float(np.median(patch_ch)) * 2.0 + math.sqrt(rw * rh)
        rock_swatch_cands.append((rx, ry, rw, rh, score))

    rock_swatches_raw = _nms_boxes(rock_swatch_cands, iou_thr=0.30)

    # Split orthogonal multi-swatch grids (e.g. Oahu 2x4 Honolulu Volcanic Series grid, Kailua 1x2,
    # or Maui/Big Island vertically stacked stratigraphic rock columns) along sharp LOCAL-CONTRAST
    # full-span straight internal black divider lines (never triggered by uniform dark red/purple fills!),
    # while keeping diagonal geological contact blocks (Koolau/Waianae) intact!
    gray_f = gray.astype(np.float32)
    fine_bg = cv2.GaussianBlur(gray_f, (5, 5), 1.2)
    # Sharp local dark divider line = pixel significantly darker than its immediate 5x5 interior neighborhood!
    fine_dark_line = ((fine_bg - gray_f) > 9.0) & (gray < 185)

    def _split_orthogonal_grid(x: int, y: int, bw: int, bh: int) -> List[Tuple[int, int, int, int]]:
        min_cell = max(12, int(round(min(W, H) * 0.007)))
        if bw < 2 * min_cell + 2 and bh < 2 * min_cell + 2:
            return [(x, y, bw, bh)]
        roi_line = fine_dark_line[y : y + bh, x : x + bw]
        # Dilate 1px perpendicular so a 1px divider line with slight 0.5px subpixel jitter still scores >= 70%
        row_cov = cv2.dilate(roi_line.astype(np.uint8), np.ones((3, 1), np.uint8)).mean(axis=1)
        col_cov = cv2.dilate(roi_line.astype(np.uint8), np.ones((1, 3), np.uint8)).mean(axis=0)

        def _find_splits(cov: np.ndarray, total_len: int) -> List[int]:
            cand = [idx for idx in range(min_cell, total_len - min_cell + 1) if cov[idx] >= 0.70]
            if not cand:
                return []
            groups = [[cand[0]]]
            for c in cand[1:]:
                if c - groups[-1][-1] <= 4:
                    groups[-1].append(c)
                else:
                    groups.append([c])
            splits = []
            prev = 0
            for g in groups:
                best = max(g, key=lambda idx: cov[idx])
                if best - prev >= min_cell and total_len - best >= min_cell:
                    splits.append(best)
                    prev = best
            return splits

        h_splits = _find_splits(row_cov, bh) if bh >= 2 * min_cell + 2 else []
        v_splits = _find_splits(col_cov, bw) if bw >= 2 * min_cell + 2 else []
        if not h_splits and not v_splits:
            return [(x, y, bw, bh)]

        ys_b = [0] + h_splits + [bh]
        xs_b = [0] + v_splits + [bw]
        cells = []
        for r in range(len(ys_b) - 1):
            for c in range(len(xs_b) - 1):
                cx0, cx1 = x + xs_b[c], x + xs_b[c + 1]
                cy0, cy1 = y + ys_b[r], y + ys_b[r + 1]
                if c > 0:
                    cx0 += 1
                if r > 0:
                    cy0 += 1
                cw, ch = cx1 - cx0, cy1 - cy0
                if cw >= min_cell - 1 and ch >= min_cell - 1:
                    cells.append((cx0, cy0, cw, ch))
        return cells if cells else [(x, y, bw, bh)]

    rock_swatches: List[Tuple[int, int, int, int]] = []
    for rx, ry, rw, rh in rock_swatches_raw:
        rock_swatches.extend(_split_orthogonal_grid(rx, ry, rw, rh))

    # ------------------------------------------------------------------
    # MERGE & CLASSIFY:
    # - If a Pass A crisp printed-border box tightly covers a Pass B swatch (e.g. striped 'Pls' swatch),
    #   adopt the exact printed-border rectangle from Pass A so striped edges aren't clipped!
    # - Keep compound multi-cell swatches (e.g. Honolulu 2x4) unified from Pass B rather than splitting.
    # - Classify remaining Pass A boxes as rock swatch vs cream-interior symbol tile.
    # ------------------------------------------------------------------
    final_rock_swatches: List[Tuple[int, int, int, int]] = list(rock_swatches)
    final_symbol_tiles: List[Tuple[int, int, int, int]] = []

    for x, y, bw, bh in printed_boxes:
        covered = False
        for r_idx, (rx, ry, rw, rh) in enumerate(final_rock_swatches):
            ix0, iy0 = max(x, rx), max(y, ry)
            ix1, iy1 = min(x + bw, rx + rw), min(y + bh, ry + rh)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                if inter / float(max(1, min(bw * bh, rw * rh))) > 0.55:
                    # If Pass A's crisp printed border fully wraps a slightly clipped Pass B box (same single swatch),
                    # snap Pass B to Pass A's exact printed frame!
                    if bw >= rw and bh >= rh and (bw * bh) <= (rw * rh * 1.45):
                        final_rock_swatches[r_idx] = (x, y, bw, bh)
                    covered = True
                    break
        if covered:
            continue

        # Classify whether this bordered box is a colored rock swatch or a cream-interior symbol tile
        inner_ch = chroma_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        med_ch = float(np.median(inner_ch)) if inner_ch.size else 0.0
        if med_ch >= 14.5 and float((inner_ch > 13.0).mean()) >= 0.65:
            final_rock_swatches.append((x, y, bw, bh))
        else:
            final_symbol_tiles.append((x, y, bw, bh))

    # ------------------------------------------------------------------
    # GENERAL 2D LEGEND LATTICE COMPLETION & HEIGHT NORMALIZATION:
    # When >= 6 printed symbol tiles form a regular 2D legend grid (uniform size + aligned
    # row/column coordinates), probe missing (col, row) intersections to recover any dark-interior
    # ('Wharves') or fold-weakened ('Ahupuaa', 'Intermittent streams') printed box that has
    # verified 4-sided dark border ink, while strictly rejecting empty paper slots!
    # ------------------------------------------------------------------
    if len(final_symbol_tiles) >= 6:
        ws = np.array([b[2] for b in final_symbol_tiles], dtype=np.float32)
        hs = np.array([b[3] for b in final_symbol_tiles], dtype=np.float32)
        med_w = int(round(float(np.median(ws))))
        med_h = int(round(float(np.median(hs))))

        # Normalize any slightly tall box (e.g. caption underline absorbed 4px below bottom border) back to med_h
        for idx, (x, y, bw, bh) in enumerate(final_symbol_tiles):
            if bh > med_h + 2 and abs(bw - med_w) <= max(5, med_w * 0.25):
                t_r, b_r, l_r, r_r = _side_ink_coverage(dark_box_u8, x, y, bw, med_h, tol=2)
                if b_r >= 0.78 and min(t_r, l_r, r_r) >= 0.72:
                    final_symbol_tiles[idx] = (x, y, bw, med_h)

        # Cluster x0 and y0 of uniform-sized lattice members
        lat_members = [b for b in final_symbol_tiles if abs(b[2] - med_w) <= max(5, med_w * 0.25) and abs(b[3] - med_h) <= max(5, med_h * 0.30)]
        if len(lat_members) >= 6:
            def _cluster_1d(vals: List[int], tol: float) -> List[int]:
                vals = sorted(vals)
                groups = [[vals[0]]]
                for v in vals[1:]:
                    if v - groups[-1][-1] <= tol:
                        groups[-1].append(v)
                    else:
                        groups.append([v])
                # Only keep columns/rows supported by >= 2 tiles so centered partial rows don't pollute main cols
                return [int(round(np.median(g))) for g in groups if len(g) >= 2]

            col_xs = _cluster_1d([b[0] for b in lat_members], tol=med_w * 0.35)
            row_ys = _cluster_1d([b[1] for b in lat_members], tol=med_h * 0.40)

            for ry in row_ys:
                for cx in col_xs:
                    # Skip if already covered by an existing symbol tile or rock swatch
                    exists = False
                    for ex, ey, ew, eh in (final_symbol_tiles + final_rock_swatches):
                        if abs(ex - cx) <= med_w * 0.55 and abs(ey - ry) <= med_h * 0.55:
                            exists = True
                            break
                    if exists:
                        continue
                    if excl[max(0, ry) : min(H, ry + med_h), max(0, cx) : min(W, cx + med_w)].mean() > 0.15:
                        continue

                    # Local +/- 2px alignment search verifying ALL 4 sides have genuine printed dark border ink!
                    best_box = None
                    best_sc = -1.0
                    for dy in (-2, -1, 0, 1, 2):
                        for dx in (-2, -1, 0, 1, 2):
                            tx, ty = cx + dx, ry + dy
                            if tx < 2 or ty < 2 or tx + med_w >= W - 2 or ty + med_h >= H - 2:
                                continue
                            t_r, b_r, l_r, r_r = _side_ink_coverage(dark_box_u8, tx, ty, med_w, med_h, tol=2)
                            mn_r = min(t_r, b_r, l_r, r_r)
                            av_r = 0.25 * (t_r + b_r + l_r + r_r)
                            if mn_r >= 0.58 and av_r >= 0.80 and (av_r + 0.5 * mn_r) > best_sc:
                                best_sc = av_r + 0.5 * mn_r
                                best_box = (tx, ty, med_w, med_h)

                    if best_box is not None:
                        final_symbol_tiles.append(best_box)

    # Sort nicely in reading order (top-to-bottom bands, left-to-right)
    final_symbol_tiles.sort(key=lambda b: (b[1] // max(12, int(H * 0.015)), b[0]))
    final_rock_swatches.sort(key=lambda b: (b[1] // max(12, int(H * 0.015)), b[0]))
    all_tiles = final_symbol_tiles + final_rock_swatches

    tiles_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, bw, bh in all_tiles:
        tiles_mask[y : y + bh, x : x + bw] = 1

    return {
        "symbol_tiles": final_symbol_tiles,
        "rock_swatches": final_rock_swatches,
        "all_tiles": all_tiles,
        "tiles_mask": tiles_mask,
    }


# ==============================================================================
# 6. BOTTOM VOLCANIC CROSS-SECTION EXTRACTOR (LOCAL COLUMN-WISE PAPER BASELINE!)
# ==============================================================================

def extract_bottom_cross_sections(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
) -> Dict[str, object]:
    """
    Cleanly isolate horizontal volcanic cross-section profiles below the bottom neatline
    (e.g., Oahu's two separate profiles 'Section along line A-A'' and 'Section along line B-B'',
    or Maui's single wide cross-section) with ZERO flooded blank paper, ZERO vertical fold-tape
    bleed, and ZERO absorbed floating text labels above/below the profile.

    Key insight:
    Compute the LOCAL paper baseline LAB independently for every column `x` inside the bottom
    margin strip from the 70th–95th percentile brightest pixels of that column! Because the
    cross-sections occupy only ~25–35% of the bottom strip height, every column (including
    directly through yellowed vertical fold tape!) yields its exact local paper baseline.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    y_start = min(H - 10, ny1 + max(8, int(round(H * 0.005))))
    y_end = H - max(4, int(round(H * 0.005)))

    cs_mask = np.zeros((H, W), dtype=np.uint8)
    if y_end - y_start < int(H * 0.04):
        return {"cross_section_mask": cs_mask, "sections": [], "area_frac": 0.0, "strip_y0": y_start}

    strip_rgb = img_rgb[y_start:y_end, :]
    sh, sw = strip_rgb.shape[:2]
    strip_lab = cv2.cvtColor(strip_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    strip_gray = cv2.cvtColor(strip_rgb, cv2.COLOR_RGB2GRAY)

    # Column-wise local paper LAB from the 70th–95th percentile brightest pixels in each column
    L_col = strip_lab[:, :, 0]
    p70 = np.percentile(L_col, 70, axis=0)
    p95 = np.percentile(L_col, 95, axis=0)
    paper_sel = (L_col >= p70[None, :]) & (L_col <= p95[None, :] + 1.0)

    col_paper_L = np.zeros(sw, dtype=np.float32)
    col_paper_a = np.zeros(sw, dtype=np.float32)
    col_paper_b = np.zeros(sw, dtype=np.float32)
    for c in range(sw):
        m = paper_sel[:, c]
        if m.sum() >= 5:
            col_paper_L[c] = float(np.median(strip_lab[m, c, 0]))
            col_paper_a[c] = float(np.median(strip_lab[m, c, 1]))
            col_paper_b[c] = float(np.median(strip_lab[m, c, 2]))
        else:
            col_paper_L[c] = float(np.percentile(strip_lab[:, c, 0], 82))
            col_paper_a[c] = float(np.median(strip_lab[:, c, 1]))
            col_paper_b[c] = float(np.median(strip_lab[:, c, 2]))

    # Edge-preserving 1D median filter (size=3) removes single-column speckle WITHOUT blurring across
    # sharp vertical fold-tape step edges (which previously created a 4px halo along vertical tape seams!)
    from scipy.ndimage import median_filter
    col_paper_L = median_filter(col_paper_L, size=3)
    col_paper_a = median_filter(col_paper_a, size=3)
    col_paper_b = median_filter(col_paper_b, size=3)

    dL = col_paper_L[None, :] - strip_lab[:, :, 0]
    da = strip_lab[:, :, 1] - col_paper_a[None, :]
    db = strip_lab[:, :, 2] - col_paper_b[None, :]
    chroma_loc = np.hypot(da, db)

    # True cross-section rock strata pixels:
    # - Colored strata & magma/dike bodies: strong chroma shift OR warm/reddish shift relative to column paper
    # - Dense hatched/brick-patterned basalt bedrock (like olive/brown Koolau basalt): darkened & textured
    color_strata = (
        (chroma_loc > 8.2)
        | (da > 6.0)
        | ((db > 6.8) & (dL > 9.0))
        | ((dL > 20.0) & (chroma_loc > 4.2))
    )

    # Dense hatched/brick-patterned basalt bedrock inside strata
    dark_ink = (dL > 18.0).astype(np.float32)
    dark_dens = cv2.boxFilter(dark_ink, -1, (7, 5))
    hatched_bedrock = (dL > 14.0) & (dark_dens > 0.30) & (chroma_loc > 2.4)

    raw_rock = (color_strata | hatched_bedrock).astype(np.uint8) * 255

    # Clean isolated text flecks while preserving jagged mountain skyline AND thin tapered ocean slopes!
    clean_rock = cv2.morphologyEx(raw_rock, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    clean_rock = cv2.morphologyEx(clean_rock, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 3)))
    clean_rock = cv2.morphologyEx(clean_rock, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 5)))
    clean_rock = binary_fill_holes(clean_rock > 0).astype(np.uint8) * 255

    # Clip narrow vertical text chimneys sticking up above the mountain skyline (e.g. rotated labels
    # like 'SCHOFIELD BARRACKS') while preserving the full tapered ocean tips near the bottom baseline!
    # A vertical text label touching the top ridge is narrow horizontally (<= 11px wide) and sits above
    # the lower rock body; opening with (11, 2) finds wide rock, and we ALSO keep thin lower ocean tails
    # (height <= 12px) that pass (5, 2)!
    wide_rock = cv2.morphologyEx(clean_rock, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (11, 2)))
    thin_tail = cv2.morphologyEx(clean_rock, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (5, 2)))
    # Keep thin_tail pixels ONLY if they are within 14px vertically of wide_rock's bottom envelope (not sticking way up!)
    # We'll finalize tail attachment per horizontal band below; for initial CC grouping use wide_rock | small vertical band
    clean_rock = wide_rock

    # Segment into distinct horizontal cross-section profiles
    n_cc, lbl_cc, st_cc, _ = cv2.connectedComponentsWithStats(clean_rock, connectivity=8)

    # First find major horizontal profile trunks (wide >= 12% of W, elongated)
    # Note: a vertical fold crease might barely pinch a thin section tip, so first group components by vertical band
    major_comps = []
    for i in range(1, n_cc):
        x, y, bw, bh, area = st_cc[i]
        if bw >= W * 0.12 and bh >= max(8, int(H * 0.005)) and bh <= int(sh * 0.48) and (bw / float(max(1, bh))) >= 3.5:
            major_comps.append(i)

    # Merge any small colored wedge tips horizontally aligned with a major cross-section (within 20px horizontally, overlapping vertically)
    sections_info = []
    used = set()
    # Sort major components top-to-bottom
    major_comps.sort(key=lambda idx: st_cc[idx, cv2.CC_STAT_TOP])

    # Group major components that belong to the same horizontal row (vertical overlap > 45%)
    row_groups: List[List[int]] = []
    for idx in major_comps:
        y0 = st_cc[idx, cv2.CC_STAT_TOP]
        y1 = y0 + st_cc[idx, cv2.CC_STAT_HEIGHT]
        placed = False
        for grp in row_groups:
            gy0 = min(st_cc[g, cv2.CC_STAT_TOP] for g in grp)
            gy1 = max(st_cc[g, cv2.CC_STAT_TOP] + st_cc[g, cv2.CC_STAT_HEIGHT] for g in grp)
            ov = max(0, min(y1, gy1) - max(y0, gy0))
            if ov >= 0.45 * min(y1 - y0, gy1 - gy0):
                grp.append(idx)
                placed = True
                break
        if not placed:
            row_groups.append([idx])

    for grp in row_groups:
        grp_mask = np.zeros((sh, sw), dtype=np.uint8)
        for idx in grp:
            grp_mask[lbl_cc == idx] = 1
            used.add(idx)

        gy0 = min(st_cc[g, cv2.CC_STAT_TOP] for g in grp)
        gy1 = max(st_cc[g, cv2.CC_STAT_TOP] + st_cc[g, cv2.CC_STAT_HEIGHT] for g in grp)
        gx0 = min(st_cc[g, cv2.CC_STAT_LEFT] for g in grp)
        gx1 = max(st_cc[g, cv2.CC_STAT_LEFT] + st_cc[g, cv2.CC_STAT_WIDTH] for g in grp)

        # Attach small tapered ocean-slope tips in the exact same horizontal band within 28px of ends
        for i in range(1, n_cc):
            if i in used:
                continue
            x, y, bw, bh, area = st_cc[i]
            if area < 25 or bh > (gy1 - gy0) * 1.1:
                continue
            ov_y = max(0, min(y + bh, gy1) - max(y, gy0))
            if ov_y >= 0.55 * bh and (x <= gx1 + 28) and (x + bw >= gx0 - 28):
                # Must have colored rock strata (not text)
                comp_px = (lbl_cc == i)
                if float(chroma_loc[comp_px].mean()) > 8.0:
                    grp_mask[comp_px] = 1
                    gx0 = min(gx0, x)
                    gx1 = max(gx1, x + bw)
                    used.add(i)

        # Gentle horizontal closing (29x1) seals any fold-crease or shaded-saddle gap cleanly
        grp_mask = cv2.morphologyEx(grp_mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (29, 1)))
        grp_mask = binary_fill_holes(grp_mask > 0).astype(np.uint8)

        # Re-attach fine tapered ocean-slope tails at left/right ends from thin_tail (strictly within the bottom 12px of baseline!)
        ys_g, xs_g = np.where(grp_mask > 0)
        if len(xs_g) == 0:
            continue
        col_xs = np.unique(xs_g)
        col_ymax = np.array([ys_g[xs_g == c].max() for c in col_xs], dtype=np.int32)
        baseline_y = int(round(np.percentile(col_ymax, 75)))

        tail_band = np.zeros_like(grp_mask)
        y_t0 = max(0, baseline_y - 12)
        y_t1 = min(sh, baseline_y + 2)
        x_t0 = max(0, int(xs_g.min()) - 110)
        x_t1 = min(sw, int(xs_g.max()) + 110)
        tail_band[y_t0:y_t1, x_t0:x_t1] = (thin_tail[y_t0:y_t1, x_t0:x_t1] > 0).astype(np.uint8)
        # Keep only tail pixels connected to grp_mask (allowing tiny 6px bridge)
        merged_tail = cv2.morphologyEx(np.maximum(grp_mask, tail_band), cv2.MORPH_CLOSE, np.ones((1, 13), np.uint8))
        n_mt, lbl_mt, _, _ = cv2.connectedComponentsWithStats(merged_tail, connectivity=8)
        # Keep the connected component(s) that overlap grp_mask
        overlap_lbls = set(np.unique(lbl_mt[grp_mask > 0])) - {0}
        for ol in overlap_lbls:
            grp_mask[(lbl_mt == ol) & (tail_band > 0)] = 1

        # Per-section local paper re-normalization: eliminates any vertical fold-tape brightness gradient
        # between upper and lower cross-sections (e.g. darker brown tape edge right over SEC 2 'PACIFIC')!
        band_y0 = max(0, min(gy0, baseline_y - 45) - 24)
        band_y1 = min(sh, baseline_y + 26)
        band_lab = strip_lab[band_y0:band_y1, :]
        # Estimate paper in this exact vertical band from rows OUTSIDE the solid rock body
        band_paper_L = np.zeros(sw, dtype=np.float32)
        band_paper_a = np.zeros(sw, dtype=np.float32)
        band_paper_b = np.zeros(sw, dtype=np.float32)
        for c in range(sw):
            non_rock = (grp_mask[band_y0:band_y1, c] == 0)
            if non_rock.sum() >= 6:
                l_vals = band_lab[non_rock, c, 0]
                hi = l_vals >= np.percentile(l_vals, 55)
                sel_px = band_lab[non_rock, c, :][hi]
                band_paper_L[c] = float(np.median(sel_px[:, 0]))
                band_paper_a[c] = float(np.median(sel_px[:, 1]))
                band_paper_b[c] = float(np.median(sel_px[:, 2]))
            else:
                band_paper_L[c] = col_paper_L[c]
                band_paper_a[c] = col_paper_a[c]
                band_paper_b[c] = col_paper_b[c]
        band_paper_L = median_filter(band_paper_L, size=3)
        band_paper_a = median_filter(band_paper_a, size=3)
        band_paper_b = median_filter(band_paper_b, size=3)

        b_dL = band_paper_L[None, :] - strip_lab[:, :, 0]
        b_da = strip_lab[:, :, 1] - band_paper_a[None, :]
        b_db = strip_lab[:, :, 2] - band_paper_b[None, :]
        b_ch = np.hypot(b_da, b_db)
        # Strip any top-edge pixel whose local-band contrast drops back to blank paper/tape!
        true_band_rock = (b_ch > 7.5) | (b_da > 5.5) | ((b_db > 6.5) & (b_dL > 8.0)) | ((b_dL > 18.0) & (b_ch > 3.2))
        true_band_rock = cv2.morphologyEx(true_band_rock.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 7), np.uint8)) > 0
        # Prune upper margin down to baseline - 4 (removes fold-tape bump right over thin ocean slope!)
        grp_mask[: max(0, baseline_y - 4), :] &= true_band_rock[: max(0, baseline_y - 4), :].astype(np.uint8)

        # Fill every column cleanly from its mountain skyline down to the ruler-straight horizontal bottom datum baseline
        # AND clip strictly at baseline_y so NO vertical fold-tape tab ever hangs below the cross-section!
        grp_mask[baseline_y + 1 :, :] = 0
        ys_g, xs_g = np.where(grp_mask > 0)
        if len(xs_g) == 0:
            continue
        col_xs = np.unique(xs_g)
        y_tops = np.array([int(ys_g[xs_g == c].min()) for c in col_xs], dtype=np.float32)
        if len(col_xs) >= 45:
            sky_med = median_filter(y_tops, size=45)
            # Suppress narrow upward fold-seam / text bumps while preserving genuine broad volcanic peaks
            y_tops_clean = np.where((sky_med - y_tops) > 3.0, sky_med, y_tops).astype(np.int32)
        else:
            y_tops_clean = y_tops.astype(np.int32)

        grp_mask[:, :] = 0
        for c, yt in zip(col_xs, y_tops_clean):
            if baseline_y >= yt:
                grp_mask[yt : baseline_y + 1, c] = 1
        ys_g, xs_g = np.where(grp_mask > 0)
        bx0, by0, bx1, by1 = int(xs_g.min()), int(ys_g.min()) + y_start, int(xs_g.max()), int(ys_g.max()) + y_start
        bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
        if bw < W * 0.18:
            continue

        cs_mask[y_start:y_end, :] = np.maximum(cs_mask[y_start:y_end, :], grp_mask)
        sections_info.append({
            "bbox": (bx0, by0, bw, bh),
            "area_px": int(grp_mask.sum()),
            "area_pct_of_sheet": round(float(grp_mask.sum()) / float(H * W) * 100.0, 3),
            "fill_ratio_in_bbox": round(float(grp_mask.sum()) / float(max(1, bw * bh)), 3),
        })

    return {
        "cross_section_mask": cs_mask,
        "sections": sections_info,
        "area_frac": float(cs_mask.mean()),
        "strip_y0": int(y_start),
    }


# ==============================================================================
# 7. END-TO-END PLATE SOLVER & VISUAL QA RENDERER
# ==============================================================================

def solve_vintage_plate(
    img_rgb: np.ndarray,
    geojson_path: Path | str,
    island_filter: Sequence[str],
    plate_box: Optional[Tuple[int, int, int, int]] = None,
    enable_tps: bool = True,
) -> Dict[str, object]:
    """
    Run the complete 5-stage computer vision & non-rigid TPS registration pipeline
    on any scanned vintage USGS geologic/topographic plate.
    """
    paper_rgb, paper_lab = estimate_paper_rgb_and_lab(img_rgb)
    neat_info = detect_neatline(img_rgb, plate_box=plate_box)
    neatline = neat_info["box"]

    # Extract scanned island silhouette FIRST (excluding pale-blue bathymetric rings; largest CC = main island)
    land_info = extract_scanned_island_mask(
        img_rgb, neatline, paper_rgb, paper_lab, exclude_mask=None
    )
    scan_island_mask = land_info["scan_island_mask"]

    # Detect framed detail insets (excluding hero island & map-spanning graticule lines!)
    inset_info = detect_detail_insets(img_rgb, neatline, island_mask=scan_island_mask)

    # Register official NAD83 UTM coastline (Global Affine + Smooth Non-Rigid TPS)
    island_geom = load_island_geometry_from_geojson(geojson_path, island_filter)
    reg_info = register_coastline_affine_and_tps(
        scan_island_mask, island_geom, enable_tps=enable_tps
    )

    # Compute true open-ocean spillover metric: ONLY cool water connected to open ocean (excludes inland Honolulu blue basalt!)
    warped_island = reg_info["warped_island_mask"]
    cool_water = land_info["cool_water_mask"]
    # Open ocean = cool_water components outside the interior of the scanned island
    open_ocean_water = (cool_water > 0) & (scan_island_mask == 0)
    spillover_water_pct = float(np.logical_and(warped_island > 0, open_ocean_water).sum()) / float(max(1, (warped_island > 0).sum())) * 100.0
    reg_info["metrics"]["ocean_water_overlap_pct"] = round(spillover_water_pct, 2)

    # Extract bottom volcanic cross-sections (column-wise local paper baseline)
    cs_info = extract_bottom_cross_sections(img_rgb, neatline)

    # Detect ALL legend tiles across the entire sheet (inside neatline + right/left margins!)
    # Use union of warped island + scan island for tile exclusion so no coastal snippet becomes a false tile
    tile_excl_island = np.maximum(warped_island, scan_island_mask)
    tiles_info = detect_legend_tiles(
        img_rgb,
        neatline=neatline,
        island_mask=tile_excl_island,
        inset_mask=inset_info["inset_mask"],
        bottom_strip_y0=cs_info["strip_y0"],
        paper_lab=paper_lab,
    )

    return {
        "paper_rgb": paper_rgb.tolist(),
        "paper_lab": paper_lab.tolist(),
        "neatline": neat_info,
        "land": land_info,
        "registration": reg_info,
        "insets": inset_info,
        "tiles": tiles_info,
        "cross_sections": cs_info,
    }


def save_qa_visualizations(
    img_rgb: np.ndarray,
    result: Dict[str, object],
    out_dir: Path | str,
    prefix: str = "oahu",
) -> Dict[str, str]:
    """
    Save full-sheet QA visualizations AND high-res zoomed diagnostic crops for visual inspection:
      1. <prefix>_qa01_registration.jpg  (Cyan TPS shoreline + yellow affine shoreline + magenta neatline)
      2. <prefix>_qa02_3d_masks.jpg      (Green TPS island, Gold numbered tiles, Magenta inset, Cyan cross-sections)
      3. <prefix>_qa03_zoom_panels.jpg   (4-panel 100% zoom inspection: coastline detail, BL symbol tiles,
                                          right rock swatches, bottom cross-sections A-A' & B-B')
    """
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    H, W = img_rgb.shape[:2]

    nx0, ny0, nx1, ny1 = result["neatline"]["box"]
    tps_mask = result["registration"]["warped_island_mask"]
    aff_mask = result["registration"]["affine_island_mask"]
    inset_boxes = result["insets"]["boxes"]
    sym_tiles = result["tiles"]["symbol_tiles"]
    rock_tiles = result["tiles"]["rock_swatches"]
    cs_mask = result["cross_sections"]["cross_section_mask"]

    # ---- QA 01: Registration Overlay ----
    qa01 = img_rgb.copy()
    cv2.rectangle(qa01, (nx0, ny0), (nx1, ny1), (220, 40, 200), 3)
    # Faint yellow dashed/thin affine reference vs bold bright cyan TPS shoreline
    aff_cnts, _ = cv2.findContours(aff_mask * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa01, aff_cnts, -1, (255, 220, 0), 1)
    tps_cnts, _ = cv2.findContours(tps_mask * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa01, tps_cnts, -1, (0, 245, 255), 3)

    m = result["registration"]["metrics"]
    banner = (
        f"TPS IoU: {m['tps_iou']*100:.2f}% (Affine: {m['affine_iou']*100:.2f}%) | "
        f"Mean Edge Err: {m['tps_mean_edge_err_px']:.2f} px (P95: {m['tps_p95_edge_err_px']:.2f} px) | "
        f"Max TPS Shift: {m['tps_max_disp_px']:.1f} px"
    )
    cv2.rectangle(qa01, (16, 14), (16 + min(W - 32, 1380), 56), (18, 22, 28), -1)
    cv2.putText(qa01, banner, (28, 43), cv2.FONT_HERSHEY_SIMPLEX, 0.78, (0, 245, 255), 2, cv2.LINE_AA)

    qa01_path = out_dir / f"{prefix}_qa01_registration.jpg"
    Image.fromarray(qa01).save(qa01_path, quality=94)

    # ---- QA 02: Unified 3D Pop-Off Masks ----
    qa02 = img_rgb.copy().astype(np.float32)

    # Green = TPS-warped Island
    g_m = tps_mask > 0
    qa02[g_m] = qa02[g_m] * 0.62 + np.array([35, 220, 95], dtype=np.float32) * 0.38

    # Magenta = Detail Inset(s)
    ins_m = result["insets"]["inset_mask"] > 0
    qa02[ins_m] = qa02[ins_m] * 0.72 + np.array([235, 45, 210], dtype=np.float32) * 0.28

    # Cyan = Bottom Cross-Sections
    c_m = cs_mask > 0
    qa02[c_m] = qa02[c_m] * 0.45 + np.array([0, 235, 255], dtype=np.float32) * 0.55

    # Gold = ALL Legend Tiles (Symbol boxes + Rock swatches)
    t_m = result["tiles"]["tiles_mask"] > 0
    qa02[t_m] = qa02[t_m] * 0.45 + np.array([255, 200, 0], dtype=np.float32) * 0.55

    qa02_u8 = np.clip(qa02, 0, 255).astype(np.uint8)
    # Crisp outlines & numbered boxes
    cv2.drawContours(qa02_u8, tps_cnts, -1, (0, 200, 60), 2)
    for idx, (x, y, bw, bh) in enumerate(inset_boxes, 1):
        cv2.rectangle(qa02_u8, (x, y), (x + bw, y + bh), (235, 30, 215), 4)
        cv2.putText(qa02_u8, f"INSET {idx}", (x + 8, y + 28), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (235, 30, 215), 2, cv2.LINE_AA)

    cs_cnts, _ = cv2.findContours(cs_mask * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa02_u8, cs_cnts, -1, (0, 225, 255), 2)
    for idx, sec in enumerate(result["cross_sections"]["sections"], 1):
        bx, by, bw, bh = sec["bbox"]
        cv2.putText(qa02_u8, f"SEC {idx}", (bx, max(20, by - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 170, 220), 2, cv2.LINE_AA)

    for idx, (x, y, bw, bh) in enumerate(sym_tiles, 1):
        cv2.rectangle(qa02_u8, (x, y), (x + bw, y + bh), (235, 155, 0), 2)
        cv2.putText(qa02_u8, str(idx), (x + 2, max(12, y - 3)), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (190, 95, 0), 1, cv2.LINE_AA)

    for idx, (x, y, bw, bh) in enumerate(rock_tiles, 1):
        cv2.rectangle(qa02_u8, (x, y), (x + bw, y + bh), (255, 120, 0), 3)
        cv2.putText(qa02_u8, f"R{idx}", (max(2, x - 26), y + bh // 2 + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (220, 70, 0), 2, cv2.LINE_AA)

    summary_bar = (
        f"Island TPS IoU={m['tps_iou']*100:.2f}% | Symbol Tiles={len(sym_tiles)} | "
        f"Rock Swatches={len(rock_tiles)} | Insets={len(inset_boxes)} | "
        f"Cross-Sections={len(result['cross_sections']['sections'])} ({result['cross_sections']['area_frac']*100:.2f}% area)"
    )
    cv2.rectangle(qa02_u8, (16, 14), (16 + min(W - 32, 1420), 56), (18, 22, 28), -1)
    cv2.putText(qa02_u8, summary_bar, (28, 43), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (255, 215, 60), 2, cv2.LINE_AA)

    qa02_path = out_dir / f"{prefix}_qa02_3d_masks.jpg"
    Image.fromarray(qa02_u8).save(qa02_path, quality=94)

    # ---- QA 03: Detailed Zoom Crops for Rigorous Visual Verification ----
    # 1. Bottom-left symbol tiles crop from qa02
    # 2. Right-side rock swatches crop from qa02
    # 3. Bottom cross-sections crop from qa02
    # 4. Pearl Harbor + Mokapu + Diamond Head shoreline registration zoom from qa01
    z_bl = qa02_u8[int(H * 0.68) : int(H * 0.86), 0 : int(W * 0.20)]
    z_rt = qa02_u8[0 : int(H * 0.84), int(W * 0.90) : W]
    z_cs = qa02_u8[int(H * 0.84) : H, int(W * 0.06) : int(W * 0.88)]
    z_ph = qa01[int(H * 0.50) : int(H * 0.84), int(W * 0.35) : int(W * 0.86)]
    z_nw = qa01[int(H * 0.03) : int(H * 0.48), int(W * 0.02) : int(W * 0.62)]

    paths = {
        "qa01_registration": str(qa01_path),
        "qa02_3d_masks": str(qa02_path),
        "zoom_symbol_tiles": str(out_dir / f"{prefix}_zoom_symbol_tiles.jpg"),
        "zoom_rock_swatches": str(out_dir / f"{prefix}_zoom_rock_swatches.jpg"),
        "zoom_cross_sections": str(out_dir / f"{prefix}_zoom_cross_sections.jpg"),
        "zoom_shoreline_se": str(out_dir / f"{prefix}_zoom_shoreline_se.jpg"),
        "zoom_shoreline_nw": str(out_dir / f"{prefix}_zoom_shoreline_nw.jpg"),
    }
    Image.fromarray(z_bl).save(paths["zoom_symbol_tiles"], quality=95)
    Image.fromarray(z_rt).save(paths["zoom_rock_swatches"], quality=95)
    Image.fromarray(z_cs).save(paths["zoom_cross_sections"], quality=95)
    Image.fromarray(z_ph).save(paths["zoom_shoreline_se"], quality=95)
    Image.fromarray(z_nw).save(paths["zoom_shoreline_nw"], quality=95)
    return paths


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Run vintage USGS plate CV & TPS solver.")
    parser.add_argument("--scan", required=True, help="Path to scanned plate image")
    parser.add_argument("--geojson", required=True, help="Path to UTM coastline GeoJSON")
    parser.add_argument("--island", nargs="+", default=["Oahu"], help="Island name filter(s)")
    parser.add_argument("--out-dir", required=True, help="Output directory for QA visualizations & JSON")
    parser.add_argument("--prefix", default="oahu", help="Output filename prefix")
    args = parser.parse_args()

    img = np.asarray(Image.open(args.scan).convert("RGB"), dtype=np.uint8)
    res = solve_vintage_plate(img, args.geojson, args.island)
    paths = save_qa_visualizations(img, res, args.out_dir, prefix=args.prefix)

    report = {
        "image_shape": list(img.shape[:2]),
        "neatline": res["neatline"],
        "registration": res["registration"]["metrics"],
        "insets_count": len(res["insets"]["boxes"]),
        "insets_boxes": res["insets"]["boxes"],
        "symbol_tiles_count": len(res["tiles"]["symbol_tiles"]),
        "symbol_tiles_boxes": res["tiles"]["symbol_tiles"],
        "rock_swatches_count": len(res["tiles"]["rock_swatches"]),
        "rock_swatches_boxes": res["tiles"]["rock_swatches"],
        "cross_sections_count": len(res["cross_sections"]["sections"]),
        "cross_sections_area_pct": round(res["cross_sections"]["area_frac"] * 100.0, 3),
        "cross_sections_details": res["cross_sections"]["sections"],
        "qa_paths": paths,
    }
    report_path = Path(args.out_dir) / f"{args.prefix}_solver_report.json"
    report_path.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
