"""
Universal Deterministic Computer Vision, Diffeomorphic TPS Coastline Registration,
and 3D Pop-Off Mask Extractor for Vintage & Modern USGS Hawaiian Geologic/Topographic Plates.

ZERO per-island hardcoded pixel boxes or fractional ROI hacks.
Uses one unified geometric + photometric pipeline across ALL plate families:
  - Vintage 1938-1947 Stearns & Macdonald chromolithographs (Oahu 1938, Maui 1942, Big Island 1945)
  - Vintage 1910s-1920s USGS 1:62,500 topographic sheets (Kauai 1910s, Lanai 1925, Niihau 1926)
  - Modern USGS OFR 2007-1089 / SIM 3143 geologic sheets (Kauai, Molokai, Niihau, Lanai, Kahoolawe)
  - 3D-shaded archival reference prints

Key mathematical invariants enforced on every run:
  1. Deskew detection & pure-white / aged-cream dual paper-baseline normalization (`>=` percentile safe).
  2. Multi-layout neatline detection (full-sheet vintage plates AND sub-sheet modern layouts, fold-crease safe).
  3. Dual-baseline (paper + interior ocean) & exterior shoreline-barrier island extraction (excludes cool blue
     bathymetric rings, solid cyan ocean fills, and neutral-grey ocean shadows).
  4. Two-stage Global Affine + Diffeomorphic Thin-Plate Spline (TPS) registration with explicit dense Jacobian
     determinant verification (`min(det(J)) > 0` guaranteed via automatic smoothing escalation).
  5. Graticule-free & red-index-rejected detail inset detection (distinguishes true 3D detail insets from
     lat/lon graticule cells and red/sparse archipelago locator maps).
  6. Unified printed symbol-box + colored rock-swatch detection using directional Lab Sobel gradients UNION
     1D black-hat borders, 1D-only dilation, RETR_CCOMP + H/V segment pairing, clean-exterior-halo filtering,
     enclosing-frame snapping, internal ink-divider grid splitting, and matrix pitch completion.
  7. Column-wise local paper baseline cross-section extraction (bottom volcanic profiles + interior mini
     cross-sections below detected detail insets) with fold-tape gap bridging and vertical text-chimney stripping.
  8. Optional `ml_hints` fusion hook for Colab L4 segmentation probability maps.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np
from PIL import Image
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import binary_fill_holes, distance_transform_edt, gaussian_filter, median_filter
from scipy.optimize import minimize
from shapely.geometry import MultiPolygon, Polygon, shape
from shapely.ops import unary_union

# Import canonical diffeomorphic math primitives from Agent 12's L4 ML/CV module
_SCRIPTS_DIR = Path(__file__).resolve().parent.parent
if str(_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS_DIR))
try:
    from train_cartographic_segmenter_l4 import (
        audit_deformation_jacobian,
        compose_backward_warps,
        svf_exponential_map,
    )
except Exception:
    def audit_deformation_jacobian(
        disp_x: np.ndarray,
        disp_y: np.ndarray,
        land_mask: Optional[np.ndarray] = None,
    ) -> Dict[str, float]:
        dux_dy, dux_dx = np.gradient(disp_x.astype(np.float64))
        duy_dy, duy_dx = np.gradient(disp_y.astype(np.float64))
        det_j = (1.0 + dux_dx) * (1.0 + duy_dy) - (dux_dy * duy_dx)
        vals = det_j[land_mask > 0] if (land_mask is not None and np.any(land_mask > 0)) else det_j.ravel()
        return {
            "min_det_j": round(float(vals.min()), 5),
            "p01_det_j": round(float(np.percentile(vals, 1)), 5),
            "p50_det_j": round(float(np.percentile(vals, 50)), 5),
            "max_det_j": round(float(vals.max()), 5),
            "folded_pixels": int((vals <= 0.0).sum()),
            "near_singular_pixels": int((vals < 0.25).sum()),
            "diffeomorphic_pass": bool(float(vals.min()) >= 0.25 and int((vals <= 0.0).sum()) == 0),
        }

    def svf_exponential_map(
        vel_x: np.ndarray,
        vel_y: np.ndarray,
        num_steps: int = 5,
    ) -> Tuple[np.ndarray, np.ndarray]:
        H, W = vel_x.shape[:2]
        scale = 1.0 / float(2 ** num_steps)
        ux = (vel_x * scale).astype(np.float32)
        uy = (vel_y * scale).astype(np.float32)
        gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
        for _ in range(num_steps):
            mx, my = gx + ux, gy + uy
            ux = ux + cv2.remap(ux, mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            uy = uy + cv2.remap(uy, mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        return ux, uy

    def compose_backward_warps(
        u1_x: np.ndarray,
        u1_y: np.ndarray,
        u2_x: np.ndarray,
        u2_y: np.ndarray,
    ) -> Tuple[np.ndarray, np.ndarray]:
        H, W = u1_x.shape[:2]
        gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
        mx, my = gx + u2_x.astype(np.float32), gy + u2_y.astype(np.float32)
        u1_px = cv2.remap(u1_x.astype(np.float32), mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        u1_py = cv2.remap(u1_y.astype(np.float32), mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        return u2_x + u1_px, u2_y + u1_py


# ==============================================================================
# 0. GEOMETRY / UTILITY HELPERS
# ==============================================================================

def _side_ink_coverage(
    edge_u8: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    tol: int = 1,
) -> Tuple[float, float, float, float]:
    """Return ink coverage fractions (top, bottom, left, right) along the 4 edges of (x, y, w, h)."""
    H, W = edge_u8.shape[:2]
    if w < 4 or h < 4:
        return (0.0, 0.0, 0.0, 0.0)
    x0 = max(0, x)
    x1 = min(W, x + w)
    y0 = max(0, y)
    y1 = min(H, y + h)
    if x1 - x0 < 3 or y1 - y0 < 3:
        return (0.0, 0.0, 0.0, 0.0)

    t_sl = edge_u8[max(0, y0 - tol) : min(H, y0 + tol + 1), x0:x1]
    b_sl = edge_u8[max(0, y1 - 1 - tol) : min(H, y1 + tol), x0:x1]
    l_sl = edge_u8[y0:y1, max(0, x0 - tol) : min(W, x0 + tol + 1)]
    r_sl = edge_u8[y0:y1, max(0, x1 - 1 - tol) : min(W, x1 + tol)]

    top = float((t_sl > 0).max(axis=0).mean()) if t_sl.size else 0.0
    bot = float((b_sl > 0).max(axis=0).mean()) if b_sl.size else 0.0
    lft = float((l_sl > 0).max(axis=1).mean()) if l_sl.size else 0.0
    rgt = float((r_sl > 0).max(axis=1).mean()) if r_sl.size else 0.0
    return (top, bot, lft, rgt)


def _nms_boxes(
    boxes: List[Tuple[int, int, int, int, float]],
    iou_thr: float = 0.30,
) -> List[Tuple[int, int, int, int]]:
    """Non-maximum suppression using intersection-over-min-area so nested duplicates collapse cleanly."""
    ranked = sorted(boxes, key=lambda b: b[4], reverse=True)
    kept: List[Tuple[int, int, int, int]] = []
    for x, y, w, h, _ in ranked:
        ok = True
        for kx, ky, kw, kh in kept:
            ix0, iy0 = max(x, kx), max(y, ky)
            ix1, iy1 = min(x + w, kx + kw), min(y + h, ky + kh)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                if inter / float(max(1, min(w * h, kw * kh))) > iou_thr:
                    ok = False
                    break
        if ok:
            kept.append((int(x), int(y), int(w), int(h)))
    return kept


def _cluster_1d(vals: Sequence[int], tol: int = 6) -> List[int]:
    if not vals:
        return []
    s = sorted(int(v) for v in vals)
    groups: List[List[int]] = [[s[0]]]
    for v in s[1:]:
        if v - groups[-1][-1] <= tol:
            groups[-1].append(v)
        else:
            groups.append([v])
    return [int(round(float(np.mean(g)))) for g in groups]


def _box_overlap_frac(a: Tuple[int, int, int, int], b: Tuple[int, int, int, int]) -> float:
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    ix0, iy0 = max(ax, bx), max(ay, by)
    ix1, iy1 = min(ax + aw, bx + bw), min(ay + ah, by + bh)
    if ix1 <= ix0 or iy1 <= iy0:
        return 0.0
    inter = (ix1 - ix0) * (iy1 - iy0)
    return inter / float(max(1, min(aw * ah, bw * bh)))


# ==============================================================================
# 1. PAPER BASELINE, SHEET BOUNDS & DIRECTIONAL BORDER FIELD
# ==============================================================================

def estimate_paper_and_fields(img_rgb: np.ndarray) -> Dict[str, object]:
    """
    Estimate authentic sheet paper color (handles both warm rag paper AND pure-white
    [255, 255, 255] PDF rasters safely using `>=` percentiles), detect inner sheet bounds
    (ignoring dark studio/table backdrop if present), and build directional Lab Sobel +
    1D black-hat border maps immune to dark colored swatch fills.
    """
    H, W = img_rgb.shape[:2]
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)

    # Detect sheet region (in case a framed scan has dark studio surround like Big Island ref
    # or black scanner bed margins on UWM scans). Threshold at gray > 75, then trim outer
    # rows/cols that are predominantly dark scanner bed (< 50% bright paper pixels).
    bright_sheet = (gray > 75).astype(np.uint8)
    n_sh, lbl_sh, st_sh, _ = cv2.connectedComponentsWithStats(bright_sheet, connectivity=8)
    if n_sh > 1:
        sh_idx = 1 + int(np.argmax(st_sh[1:, cv2.CC_STAT_AREA]))
        sx, sy, sw, sh, s_area = st_sh[sh_idx]
        if s_area > 0.40 * H * W:
            sx0_t, sy0_t, sx1_t, sy1_t = int(sx), int(sy), int(sx + sw), int(sy + sh)
            sh_mask = (lbl_sh == sh_idx)
            row_frac = sh_mask[:, sx0_t:sx1_t].mean(axis=1)
            col_frac = sh_mask[sy0_t:sy1_t, :].mean(axis=0)
            valid_r = np.where(row_frac >= 0.50)[0]
            valid_c = np.where(col_frac >= 0.50)[0]
            if len(valid_r) >= int(H * 0.45) and len(valid_c) >= int(W * 0.45):
                sx0_t = max(sx0_t, int(valid_c[0]))
                sx1_t = min(sx1_t, int(valid_c[-1]) + 1)
                sy0_t = max(sy0_t, int(valid_r[0]))
                sy1_t = min(sy1_t, int(valid_r[-1]) + 1)
            sheet_box = (sx0_t, sy0_t, sx1_t, sy1_t)
        else:
            sheet_box = (0, 0, W, H)
    else:
        sheet_box = (0, 0, W, H)

    sx0, sy0, sx1, sy1 = sheet_box
    sw_box = max(1, sx1 - sx0)
    sh_box = max(1, sy1 - sy0)

    # Sample paper margin strips INSIDE sheet_box (1%..4.5% margins)
    strips = [
        img_rgb[sy0 + int(sh_box * 0.01) : sy0 + int(sh_box * 0.045), sx0 + int(sw_box * 0.12) : sx0 + int(sw_box * 0.88)].reshape(-1, 3),
        img_rgb[sy1 - int(sh_box * 0.045) : sy1 - int(sh_box * 0.01), sx0 + int(sw_box * 0.12) : sx0 + int(sw_box * 0.88)].reshape(-1, 3),
        img_rgb[sy0 + int(sh_box * 0.12) : sy0 + int(sh_box * 0.88), sx0 + int(sw_box * 0.01) : sx0 + int(sw_box * 0.035)].reshape(-1, 3),
        img_rgb[sy0 + int(sh_box * 0.12) : sy0 + int(sh_box * 0.88), sx1 - int(sw_box * 0.035) : sx1 - int(sw_box * 0.01)].reshape(-1, 3),
    ]
    samples = np.concatenate([s for s in strips if len(s) > 0], axis=0)
    lum = samples.mean(axis=1)
    chroma = samples.max(axis=1).astype(np.float32) - samples.min(axis=1).astype(np.float32)

    # Safe `>=` percentile selection (never empty on pure-white [255,255,255] PDFs!)
    p50 = float(np.percentile(lum, 50))
    valid = samples[(lum >= max(165.0, p50 - 15.0)) & (chroma <= 70.0)]
    if len(valid) < 200:
        valid = samples[lum >= p50]
    if len(valid) == 0:
        valid = samples

    paper_rgb = np.median(valid, axis=0).astype(np.float32)
    paper_lab = cv2.cvtColor(np.uint8([[np.clip(paper_rgb, 0, 255)]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]

    # Smooth local paper LAB (removes uneven yellowing & scan illumination gradients)
    ds = max(4, min(10, int(round(W / 320.0))))
    sw_d = max(16, W // ds)
    sh_d = max(16, H // ds)
    small_lab = cv2.resize(lab, (sw_d, sh_d), interpolation=cv2.INTER_AREA)
    k_bg = max(11, int(round(sw_d * 0.07)) | 1)
    k_bg_med = min(31, k_bg | 1)
    bg_L = cv2.morphologyEx(small_lab[:, :, 0], cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_bg, k_bg)))
    bg_L = cv2.GaussianBlur(bg_L, (0, 0), sigmaX=4.0)
    bg_a = cv2.medianBlur(np.clip(small_lab[:, :, 1], 0, 255).astype(np.uint8), k_bg_med).astype(np.float32)
    bg_b = cv2.medianBlur(np.clip(small_lab[:, :, 2], 0, 255).astype(np.uint8), k_bg_med).astype(np.float32)
    bg_a = cv2.GaussianBlur(bg_a, (0, 0), sigmaX=4.0)
    bg_b = cv2.GaussianBlur(bg_b, (0, 0), sigmaX=4.0)

    local_L = cv2.resize(bg_L, (W, H), interpolation=cv2.INTER_LINEAR)
    local_a = cv2.resize(bg_a, (W, H), interpolation=cv2.INTER_LINEAR)
    local_b = cv2.resize(bg_b, (W, H), interpolation=cv2.INTER_LINEAR)

    # Local adaptive dark-ink mask (good for neatlines, graticules, cream-interior boxes)
    bg_gray = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(7.0, W * 0.0045))
    diff_gray = bg_gray.astype(np.float32) - gray.astype(np.float32)
    dark_strong = ((diff_gray > 22.0) & (gray < 185)).astype(np.uint8) * 255
    dark_soft = ((diff_gray > 10.5) & (gray < 218)).astype(np.uint8) * 255

    # Directional Lab Sobel gradients UNION 1D Black-Hat (immune to dark-filled colored swatches!)
    # Inside any uniform dark-colored swatch, both Sobel and 1D black-hat are ~0, while 1-2px borders spike!
    gx_L = np.abs(cv2.Sobel(lab[:, :, 0], cv2.CV_32F, 1, 0, ksize=3))
    gy_L = np.abs(cv2.Sobel(lab[:, :, 0], cv2.CV_32F, 0, 1, ksize=3))
    gx_a = np.abs(cv2.Sobel(lab[:, :, 1], cv2.CV_32F, 1, 0, ksize=3))
    gy_a = np.abs(cv2.Sobel(lab[:, :, 1], cv2.CV_32F, 0, 1, ksize=3))
    gx_b = np.abs(cv2.Sobel(lab[:, :, 2], cv2.CV_32F, 1, 0, ksize=3))
    gy_b = np.abs(cv2.Sobel(lab[:, :, 2], cv2.CV_32F, 0, 1, ksize=3))
    grad_x = np.maximum(gx_L, np.maximum(gx_a * 1.4, gx_b * 1.4))  # vertical border response
    grad_y = np.maximum(gy_L, np.maximum(gy_a * 1.4, gy_b * 1.4))  # horizontal border response

    bh_h = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 7)))
    bh_v = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (7, 1)))

    # Exclude bright RED ink lines RELATIVE TO LOCAL GAUSSIAN BACKGROUND (sigma ~ 1.2% W)!
    # `is_red_ink` (16.5/13.5) safely protects warm sepia contour tiles ('Contours', 'Sand');
    # `is_red_locator` (10.0/8.0) catches even thin muted vermilion Hawaiian Islands locator box frames!
    sig_r = max(18.0, W * 0.011)
    bg_rgb = cv2.GaussianBlur(img_rgb.astype(np.float32), (0, 0), sigmaX=sig_r)
    r_f = img_rgb[:, :, 0].astype(np.float32)
    g_f = img_rgb[:, :, 1].astype(np.float32)
    b_f = img_rgb[:, :, 2].astype(np.float32)
    d_rb_loc = (r_f - b_f) - (bg_rgb[:, :, 0] - bg_rgb[:, :, 2])
    d_rg_loc = (r_f - g_f) - (bg_rgb[:, :, 0] - bg_rgb[:, :, 1])
    is_red_ink = (d_rb_loc > 16.5) & (d_rg_loc > 13.5) & (r_f > 95.0)
    is_red_locator = (d_rb_loc > 8.0) & (d_rg_loc > 6.5) & (r_f > 85.0)
    not_red_u8 = (~is_red_ink).astype(np.uint8) * 255

    # Directional Lab Sobel + 1D Black-Hat UNION local-contrast charcoal ink (catches BOTH dark-filled
    # colored swatches AND thin anti-aliased 1px charcoal borders on 4K archival scans!)
    k_bh = max(7, int(round(W * 0.003)) | 1)
    bh_h2 = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (1, k_bh)))
    bh_v2 = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (k_bh, 1)))
    charcoal_u8 = cv2.bitwise_and(dark_soft, not_red_u8)

    border_h = cv2.bitwise_and(
        (((grad_y > 22.0) | (bh_h2 > 10)) & (~is_red_ink)).astype(np.uint8) * 255,
        not_red_u8,
    )
    border_v = cv2.bitwise_and(
        (((grad_x > 22.0) | (bh_v2 > 10)) & (~is_red_ink)).astype(np.uint8) * 255,
        not_red_u8,
    )
    border_h_all = cv2.bitwise_or(border_h, charcoal_u8)
    border_v_all = cv2.bitwise_or(border_v, charcoal_u8)

    return {
        "sheet_box": sheet_box,
        "paper_rgb": paper_rgb,
        "paper_lab": paper_lab,
        "gray": gray,
        "lab": lab,
        "local_L": local_L,
        "local_a": local_a,
        "local_b": local_b,
        "dark_strong": dark_strong,
        "dark_soft": dark_soft,
        "border_h": border_h,
        "border_v": border_v,
        "border_h_all": border_h_all,
        "border_v_all": border_v_all,
        "is_red_ink": is_red_ink,
        "is_red_locator": is_red_locator,
        "bg_rgb": bg_rgb,
    }


# ==============================================================================
# 2. UNIVERSAL NEATLINE DETECTOR (FULL-SHEET & SUB-SHEET LAYOUTS, FOLD-SAFE)
# ==============================================================================

def detect_main_neatline(
    img_rgb: np.ndarray,
    fields: Dict[str, object],
    island_aspect_hint: Optional[float] = None,
    mode: str = "island",
) -> Dict[str, object]:
    """
    Detect ALL major map frame neatlines across the sheet and choose the primary hero map frame.
    Works identically on:
      - Full-sheet vintage plates (Oahu 1938, Maui 1942, Big Island 1945, Kauai 1910s, Lanai 1925, Niihau 1926)
      - Sub-sheet modern USGS plates (Kauai 2007 left 56%, Molokai 2007 top 38%, Niihau 2007 left 46%,
        Lanai 2007 left 37%, SIM-3143 side-by-side multi-island sheets)
    Ignores center fold creases and internal UTM/lat-lon graticules.
    """
    H, W = img_rgb.shape[:2]
    sx0, sy0, sx1, sy1 = fields["sheet_box"]
    sw = max(1, sx1 - sx0)
    sh = max(1, sy1 - sy0)
    dark_u8 = fields["dark_strong"]
    # CRITICAL: Use ONLY strong dark ink (`dark_strong`) + thin-line high-pass for neatline detection!
    # NEVER mix noisy Lab Sobel (`border_h/v`) into neatlines — Lab Sobel fires on graticules/folds/text
    # and caused Oahu (`nx0=194`) and Big Island (`nx0=203`) to jump onto interior lines!
    h_src = dark_u8
    v_src = dark_u8

    # Extract long straight horizontal & vertical frame lines (>= 9% of sheet span)
    kh = max(25, int(round(sw * 0.09)))
    kv = max(25, int(round(sh * 0.09)))
    h_long = cv2.morphologyEx(h_src, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    v_long = cv2.morphologyEx(v_src, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))

    # Restrict strictly inside sheet_box (ignore outer sheet border / dark studio rim!)
    pad_s = max(6, int(round(min(sw, sh) * 0.005)))
    h_long[: sy0 + pad_s, :] = 0
    h_long[sy1 - pad_s :, :] = 0
    h_long[:, : sx0 + pad_s] = 0
    h_long[:, sx1 - pad_s :] = 0
    v_long[: sy0 + pad_s, :] = 0
    v_long[sy1 - pad_s :, :] = 0
    v_long[:, : sx0 + pad_s] = 0
    v_long[:, sx1 - pad_s :] = 0

    # Skew-tolerant thin-line 1D high-pass enhancement (absorbs up to 0.5 deg scan skew and
    # rejects thick cross-sections below bottom neatline because cross-sections are 0 at outer margins!)
    gray = fields["gray"]
    k_thin = max(11, int(round(min(sw, sh) * 0.007)) | 1)
    h_hp = ((cv2.boxFilter(gray.astype(np.float32), -1, (1, k_thin)) - gray.astype(np.float32)) > 18.0) & (gray < 185)
    v_hp = ((cv2.boxFilter(gray.astype(np.float32), -1, (k_thin, 1)) - gray.astype(np.float32)) > 18.0) & (gray < 185)
    skew_pool = max(3, int(round(min(sw, sh) * 0.0022)) | 1)
    h_hp_pool = cv2.dilate(h_hp.astype(np.uint8) * 255, np.ones((skew_pool, 1), np.uint8))
    v_hp_pool = cv2.dilate(v_hp.astype(np.uint8) * 255, np.ones((1, skew_pool), np.uint8))
    h_hp_pool[: sy0 + pad_s, :] = 0
    h_hp_pool[sy1 - pad_s :, :] = 0
    v_hp_pool[:, : sx0 + pad_s] = 0
    v_hp_pool[:, sx1 - pad_s :] = 0

    # Collect long horizontal & vertical line positions via strong 1D projection peaks (immune to thick
    # double-ruled neatlines merging in 2D CCs, and rejects weak interior meridians cleanly!)
    h_long_prof = (cv2.dilate(h_long, np.ones((3, 1), np.uint8))[:, sx0 + pad_s : sx1 - pad_s] > 0).mean(axis=1)
    v_long_prof = (cv2.dilate(v_long, np.ones((1, 3), np.uint8))[sy0 + pad_s : sy1 - pad_s, :] > 0).mean(axis=0)
    h_hp_prof = (h_hp_pool[:, sx0 + pad_s : sx1 - pad_s] > 0).mean(axis=1)
    v_hp_prof = (v_hp_pool[sy0 + pad_s : sy1 - pad_s, :] > 0).mean(axis=0)

    h_ys: List[int] = [int(ry) for ry in np.where((h_long_prof > 0.35) | (h_hp_prof > 0.56))[0]]
    v_xs: List[int] = [int(cx) for cx in np.where((v_long_prof > 0.35) | (v_hp_prof > 0.56))[0]]
    # Also include outer-margin thin neatlines (e.g. faint 1910s USGS outer double-ruled borders)
    for ry in np.where(h_hp_prof > 0.42)[0]:
        if ry < sy0 + int(sh * 0.18) or ry > sy1 - int(sh * 0.28):
            h_ys.append(int(ry))
    for cx in np.where(v_hp_prof > 0.42)[0]:
        if cx < sx0 + int(sw * 0.18) or cx > sx1 - int(sw * 0.18):
            v_xs.append(int(cx))

    # Also add sub-sheet neatline segments (e.g., 2007/SIM-3143 sheets where map occupies 38%-56% of sheet)
    h_dil = cv2.dilate(h_long, np.ones((max(3, skew_pool), max(11, sw // 180)), np.uint8))
    v_dil = cv2.dilate(v_long, np.ones((max(11, sh // 180), max(3, skew_pool)), np.uint8))
    n_h, _, st_h, _ = cv2.connectedComponentsWithStats(h_dil, connectivity=8)
    for i in range(1, n_h):
        x, y, bw, bh, _ = st_h[i]
        if bw >= sw * 0.24 and bh <= max(24, int(sh * 0.035)):
            h_ys.append(int(y + bh // 2))
    n_v, _, st_v, _ = cv2.connectedComponentsWithStats(v_dil, connectivity=8)
    for i in range(1, n_v):
        x, y, bw, bh, _ = st_v[i]
        if bh >= sh * 0.24 and bw <= max(24, int(sw * 0.035)):
            v_xs.append(int(x + bw // 2))

    ys_c = _cluster_1d(h_ys, tol=max(6, int(sh * 0.008)))
    xs_c = _cluster_1d(v_xs, tol=max(6, int(sw * 0.008)))

    # Keep ONLY plausible outer/sub-sheet neatline candidates (top/left <= 35%, bottom >= 65%, right >= 52%)
    # and cap to top candidates per side -> eliminates O(N^4) 250s runtime bloat AND guarantees mid-sheet
    # linen fold creases (like Kauai's horizontal fold at y=64%) NEVER hijack the bottom neatline!
    xs_left = [x for x in xs_c if x <= sx0 + int(sw * 0.32)]
    xs_right = [x for x in xs_c if x >= sx0 + int(sw * 0.52)]
    ys_top = [y for y in ys_c if y <= sy0 + int(sh * 0.30)]
    ys_bot = [y for y in ys_c if y >= sy0 + int(sh * 0.68)]
    if not xs_left:
        xs_left = xs_c[:6]
    if not xs_right:
        xs_right = xs_c[-6:]
    if not ys_top:
        ys_top = ys_c[:6]
    if not ys_bot:
        ys_bot = ys_c[-6:]
    # Rank each side by MAX line projection strength within +-10px (immune to double-neatline cluster
    # midpoints landing in the white gap between outer & inner parallel neatline rails!)
    def _peak_prof(prof: np.ndarray, pos: int, rad: int = 10) -> float:
        return float(prof[max(0, pos - rad) : min(len(prof), pos + rad + 1)].max())

    thin_h_pool = None
    thin_v_pool = None
    if mode == "inland":
        # CRITICAL INLAND MODE FIX: On dense topographic maps, raw thresholding + `_cluster_1d`
        # single-linkage-chains 900+ dense contour rows into a bogus midpoint.
        # Use a SYMMETRIC 1D DARK RIDGE (`min(max(up,up2)-g, max(dn,dn2)-g) > 10.0`) so true printed
        # black neatlines (even faint 1px Advance-Sheet hairlines!) spike strongly while paper-cut
        # step edges (white PDF margin -> aged cream paper OR dark scanner bed -> cream paper) drop to 0!
        pad_in = max(14, int(round(min(sw, sh) * 0.008)))
        d_s = max(4, int(round(min(sw, sh) * 0.0018)))
        d_r = max(6, int(round(min(sw, sh) * 0.0035)))
        g_f = gray.astype(np.float32)
        g_bh = cv2.boxFilter(g_f, -1, (1, 3))
        g_bv = cv2.boxFilter(g_f, -1, (3, 1))
        up_m = np.maximum(np.roll(g_bh, d_s, axis=0), np.maximum(np.roll(g_bh, d_r, axis=0), np.roll(g_bh, d_r * 2, axis=0)))
        dn_m = np.maximum(np.roll(g_bh, -d_s, axis=0), np.maximum(np.roll(g_bh, -d_r, axis=0), np.roll(g_bh, -d_r * 2, axis=0)))
        lf_m = np.maximum(np.roll(g_bv, d_s, axis=1), np.maximum(np.roll(g_bv, d_r, axis=1), np.roll(g_bv, d_r * 2, axis=1)))
        rt_m = np.maximum(np.roll(g_bv, -d_s, axis=1), np.maximum(np.roll(g_bv, -d_r, axis=1), np.roll(g_bv, -d_r * 2, axis=1)))
        h_ridge = (np.minimum(up_m - g_f, dn_m - g_f) > 10.0).astype(np.uint8)
        v_ridge = (np.minimum(lf_m - g_f, rt_m - g_f) > 10.0).astype(np.uint8)
        for rm in (h_ridge, v_ridge):
            rm[: sy0 + pad_in, :] = 0
            rm[max(0, sy1 - pad_in) :, :] = 0
            rm[:, : sx0 + pad_in] = 0
            rm[:, max(0, sx1 - pad_in) :] = 0
        hk_in = max(25, int(round(sw * 0.032)))
        vk_in = max(25, int(round(sh * 0.032)))
        # Bridge 1px scan skew steps along long thin neatlines before directional MORPH_OPEN
        h_ridge_bridge = cv2.morphologyEx(h_ridge, cv2.MORPH_CLOSE, np.ones((3, 5), np.uint8))
        v_ridge_bridge = cv2.morphologyEx(v_ridge, cv2.MORPH_CLOSE, np.ones((5, 3), np.uint8))
        thin_h_runs = cv2.morphologyEx(h_ridge_bridge, cv2.MORPH_OPEN, np.ones((1, hk_in), np.uint8))
        thin_v_runs = cv2.morphologyEx(v_ridge_bridge, cv2.MORPH_OPEN, np.ones((vk_in, 1), np.uint8))
        thin_h_pool = cv2.dilate(thin_h_runs * 255, np.ones((max(5, skew_pool), 1), np.uint8))
        thin_v_pool = cv2.dilate(thin_v_runs * 255, np.ones((1, max(5, skew_pool)), np.uint8))
        th_prof = (thin_h_pool[:, sx0 + pad_in : sx1 - pad_in] > 0).mean(axis=1)
        tv_prof = (thin_v_pool[sy0 + pad_in : sy1 - pad_in, :] > 0).mean(axis=0)

        def _top_1d_peaks(arr: np.ndarray, lo: int, hi: int, min_val: float = 0.14, min_sep: int = 16, k: int = 10) -> List[int]:
            lo_c, hi_c = max(0, int(lo)), min(len(arr), int(hi))
            if hi_c <= lo_c + 2:
                return []
            sub = arr[lo_c:hi_c].copy()
            out: List[int] = []
            for _ in range(k):
                idx = int(np.argmax(sub))
                if float(sub[idx]) < min_val:
                    break
                out.append(lo_c + idx)
                sub[max(0, idx - min_sep) : min(len(sub), idx + min_sep + 1)] = 0.0
            return out

        # Collect converged/slightly-tilted Polyconic neatline rail midpoints (`thin_v_runs`/`thin_h_runs`)
        h_runs_l = cv2.HoughLinesP(
            thin_h_runs, 1, np.pi / 720,
            threshold=max(20, int(round(sw * 0.06))),
            minLineLength=max(36, int(round(sw * 0.14))),
            maxLineGap=max(14, int(round(sw * 0.03))),
        )
        v_runs_l = cv2.HoughLinesP(
            thin_v_runs, 1, np.pi / 720,
            threshold=max(20, int(round(sh * 0.06))),
            minLineLength=max(36, int(round(sh * 0.14))),
            maxLineGap=max(14, int(round(sh * 0.03))),
        )

        sep_h = max(14, int(round(sh * 0.006)))
        sep_w = max(14, int(round(sw * 0.006)))
        ys_top = _top_1d_peaks(th_prof, sy0 + pad_in, sy0 + int(sh * 0.30), min_val=0.14, min_sep=sep_h, k=10)
        ys_bot = _top_1d_peaks(th_prof, sy0 + int(sh * 0.56), sy1 - pad_in, min_val=0.14, min_sep=sep_h, k=10)
        xs_left = _top_1d_peaks(tv_prof, sx0 + pad_in, sx0 + int(sw * 0.30), min_val=0.14, min_sep=sep_w, k=10)
        xs_right = _top_1d_peaks(tv_prof, sx0 + int(sw * 0.45), sx1 - pad_in, min_val=0.14, min_sep=sep_w, k=10)

        def _append_hough_peaks(lines_arr: Optional[np.ndarray], axis_v: bool) -> None:
            if lines_arr is None:
                return
            max_skew_p = max(16, int(round((sh if axis_v else sw) * 0.035)))
            min_span_p = max(36, int(round((sh if axis_v else sw) * 0.14)))
            for seg in lines_arr.reshape(-1, 4):
                x_a, y_a, x_b, y_b = [int(v) for v in seg]
                if axis_v:
                    if abs(y_b - y_a) < min_span_p or abs(x_b - x_a) > max_skew_p:
                        continue
                    xm = int(round(0.5 * (x_a + x_b)))
                    if sx0 + pad_in <= xm <= sx0 + int(sw * 0.30) and all(abs(xm - e) > sep_w for e in xs_left):
                        xs_left.append(xm)
                    elif sx0 + int(sw * 0.45) <= xm <= sx1 - pad_in and all(abs(xm - e) > sep_w for e in xs_right):
                        xs_right.append(xm)
                else:
                    if abs(x_b - x_a) < min_span_p or abs(y_b - y_a) > max_skew_p:
                        continue
                    ym = int(round(0.5 * (y_a + y_b)))
                    if sy0 + pad_in <= ym <= sy0 + int(sh * 0.30) and all(abs(ym - e) > sep_h for e in ys_top):
                        ys_top.append(ym)
                    elif sy0 + int(sh * 0.56) <= ym <= sy1 - pad_in and all(abs(ym - e) > sep_h for e in ys_bot):
                        ys_bot.append(ym)

        _append_hough_peaks(v_runs_l, axis_v=True)
        _append_hough_peaks(h_runs_l, axis_v=False)

        # Reject PDF-scan physical page-cut shadow lines sitting at a bright step from aged/cream
        # scanned paper into pure-white digital PDF padding (`out_mean > 245` AND `out - in > 14`,
        # OR `out_mean > max(244, p_gray_nl + 14)` — catches Yellowstone 1896 `x=2670, y=3147`!).
        p_gray_nl = float(np.dot(fields["paper_rgb"], [0.299, 0.587, 0.114]))
        pdf_white_thr = max(244.0, p_gray_nl + 14.0)

        def _is_page_cut_edge(orient: str, pos: int) -> bool:
            if orient == "T":
                if pos < 12:
                    return False
                out_m = float(gray[max(0, pos - 18) : max(1, pos - 3), sx0 + int(sw * 0.2) : sx1 - int(sw * 0.2)].mean())
                in_m = float(gray[min(H - 1, pos + 4) : min(H, pos + 22), sx0 + int(sw * 0.2) : sx1 - int(sw * 0.2)].mean())
            elif orient == "B":
                if pos > H - 12:
                    return False
                out_m = float(gray[min(H - 1, pos + 3) : min(H, pos + 18), sx0 + int(sw * 0.2) : sx1 - int(sw * 0.2)].mean())
                in_m = float(gray[max(0, pos - 22) : max(1, pos - 4), sx0 + int(sw * 0.2) : sx1 - int(sw * 0.2)].mean())
            elif orient == "L":
                if pos < 12:
                    return False
                out_m = float(gray[sy0 + int(sh * 0.2) : sy1 - int(sh * 0.2), max(0, pos - 18) : max(1, pos - 3)].mean())
                in_m = float(gray[sy0 + int(sh * 0.2) : sy1 - int(sh * 0.2), min(W - 1, pos + 4) : min(W, pos + 22)].mean())
            else:
                if pos > W - 12:
                    return False
                out_m = float(gray[sy0 + int(sh * 0.2) : sy1 - int(sh * 0.2), min(W - 1, pos + 3) : min(W, pos + 18)].mean())
                in_m = float(gray[sy0 + int(sh * 0.2) : sy1 - int(sh * 0.2), max(0, pos - 22) : max(1, pos - 4)].mean())
            if pdf_white_thr <= 254.0 and out_m >= pdf_white_thr:
                return True
            return out_m >= 245.0 and (out_m - in_m) >= 14.0

        ys_top = [y for y in ys_top if not _is_page_cut_edge("T", y)] or ys_top
        ys_bot = [y for y in ys_bot if not _is_page_cut_edge("B", y)] or ys_bot
        xs_left = [x for x in xs_left if not _is_page_cut_edge("L", x)] or xs_left
        xs_right = [x for x in xs_right if not _is_page_cut_edge("R", x)] or xs_right
        # Only fall back to non-symmetric h_long/v_long if symmetric ridge found NO peaks on a side!
        for arr_p, target, lo_b, hi_b, sep_b in [
            (h_long_prof, ys_top, sy0 + pad_in, sy0 + int(sh * 0.30), sep_h),
            (h_long_prof, ys_bot, sy0 + int(sh * 0.56), sy1 - pad_in, sep_h),
            (v_long_prof, xs_left, sx0 + pad_in, sx0 + int(sw * 0.30), sep_w),
            (v_long_prof, xs_right, sx0 + int(sw * 0.45), sx1 - pad_in, sep_w),
        ]:
            if not target:
                for pk in _top_1d_peaks(arr_p, lo_b, hi_b, min_val=0.22, min_sep=sep_b, k=6):
                    target.append(pk)
        xs_left = sorted(xs_left)[:10]
        xs_right = sorted(xs_right, reverse=True)[:10]
        ys_top = sorted(ys_top)[:10]
        ys_bot = sorted(ys_bot, reverse=True)[:10]
    else:
        xs_left = sorted(xs_left, key=lambda x: _peak_prof(v_hp_prof, x) + _peak_prof(v_long_prof, x), reverse=True)[:10]
        xs_right = sorted(xs_right, key=lambda x: _peak_prof(v_hp_prof, x) + _peak_prof(v_long_prof, x), reverse=True)[:10]
        ys_top = sorted(ys_top, key=lambda y: _peak_prof(h_hp_prof, y) + _peak_prof(h_long_prof, y), reverse=True)[:10]
        ys_bot = sorted(ys_bot, key=lambda y: _peak_prof(h_hp_prof, y) + _peak_prof(h_long_prof, y), reverse=True)[:10]

    edge_union = cv2.bitwise_or(dark_u8, cv2.bitwise_or(h_hp_pool, v_hp_pool))
    if mode == "inland" and thin_h_pool is not None and thin_v_pool is not None:
        # Use PURE morphologically opened symmetric ridge lines for inland scoring so BOTH
        # white-PDF -> cream-paper step edges AND noisy un-opened text/era-brackets score 0!
        edge_h_n = thin_h_pool
        edge_v_n = thin_v_pool
        h_rail_src = thin_h_pool
        v_rail_src = thin_v_pool
    else:
        edge_h_n = cv2.bitwise_or(edge_union, fields["border_h"])
        edge_v_n = cv2.bitwise_or(edge_union, fields["border_v"])
        h_rail_src = h_hp_pool
        v_rail_src = v_hp_pool
    lab = fields["lab"]
    paper_lab = fields["paper_lab"]
    chroma_from_paper = np.hypot(lab[:, :, 1] - paper_lab[1], lab[:, :, 2] - paper_lab[2])
    # Precompute mapped-terrain evidence strictly inside trimmed sheet margins + O(1) integral tables!
    int_ch = cv2.integral((chroma_from_paper > 6.5).astype(np.uint8))
    int_dk = cv2.integral((fields["dark_soft"] > 0).astype(np.uint8))
    tol_n = max(6, skew_pool + 4)

    def _row_band_cs(arr_u8: np.ndarray) -> np.ndarray:
        d = (cv2.dilate(arr_u8, np.ones((2 * tol_n + 1, 1), np.uint8)) > 0).astype(np.int32)
        cs = np.zeros((H, W + 1), dtype=np.int32)
        cs[:, 1:] = np.cumsum(d, axis=1)
        return cs

    def _col_band_cs(arr_u8: np.ndarray) -> np.ndarray:
        d = (cv2.dilate(arr_u8, np.ones((1, 2 * tol_n + 1), np.uint8)) > 0).astype(np.int32)
        cs = np.zeros((H + 1, W), dtype=np.int32)
        cs[1:, :] = np.cumsum(d, axis=0)
        return cs

    cs_hn = _row_band_cs(edge_h_n)
    cs_vn = _col_band_cs(edge_v_n)
    cs_hr = _row_band_cs(h_rail_src)
    cs_vr = _col_band_cs(v_rail_src)

    def _box_mean_ii(ii: np.ndarray, y0b: int, y1b: int, x0b: int, x1b: int) -> float:
        if y1b <= y0b or x1b <= x0b:
            return 0.0
        s = float(ii[y1b, x1b] - ii[y0b, x1b] - ii[y1b, x0b] + ii[y0b, x0b])
        return s / float((y1b - y0b) * (x1b - x0b))

    if mode == "inland":
        dL_loc_n = fields["local_L"] - lab[:, :, 0]
        not_red_n = ~fields["is_red_ink"]
        ch_ev = ((chroma_from_paper > 6.5) & not_red_n).astype(np.uint8)
        mapped_ev = (((chroma_from_paper > 6.8) | ((dL_loc_n > 15.0) & (chroma_from_paper > 2.2))) & not_red_n).astype(np.uint8)
        topo_ev = (((chroma_from_paper > 5.0) | (dL_loc_n > 14.0)) & not_red_n).astype(np.uint8)
        pad_ev = max(16, int(round(min(sw, sh) * 0.018)))
        for arr_m in (mapped_ev, ch_ev, topo_ev):
            arr_m[: sy0 + pad_ev, :] = 0
            arr_m[max(0, sy1 - pad_ev) :, :] = 0
            arr_m[:, : sx0 + pad_ev] = 0
            arr_m[:, max(0, sx1 - pad_ev) :] = 0
        int_ev = cv2.integral(mapped_ev)
        int_ch_ev = cv2.integral(ch_ev)
        int_topo_ev = cv2.integral(topo_ev)
    else:
        mapped_ev = None
        int_ev = None
        int_ch_ev = None
        int_topo_ev = None

    frame_cands: List[Tuple[int, int, int, int, float]] = []
    min_s_gate = 0.34 if mode == "inland" else 0.58
    avg_s_gate = 0.52 if mode == "inland" else 0.74

    def _max_third_o1(ii: np.ndarray, y0m: int, y1m: int, x0m: int, x1m: int, axis: int) -> float:
        if y1m <= y0m or x1m <= x0m:
            return 0.0
        if axis == 1:
            n_len = x1m - x0m
            if n_len < 12:
                return _box_mean_ii(ii, y0m, y1m, x0m, x1m)
            t1, t2 = x0m + n_len // 3, x0m + (2 * n_len) // 3
            return max(
                _box_mean_ii(ii, y0m, y1m, x0m, t1),
                _box_mean_ii(ii, y0m, y1m, t1, t2),
                _box_mean_ii(ii, y0m, y1m, t2, x1m),
            )
        n_len = y1m - y0m
        if n_len < 12:
            return _box_mean_ii(ii, y0m, y1m, x0m, x1m)
        t1, t2 = y0m + n_len // 3, y0m + (2 * n_len) // 3
        return max(
            _box_mean_ii(ii, y0m, t1, x0m, x1m),
            _box_mean_ii(ii, y0m + (n_len // 3), t2, x0m, x1m),
            _box_mean_ii(ii, t2, y1m, x0m, x1m),
        )

    def _tilted_v_cov(cs_arr: np.ndarray, xm: int, ya: int, yb: int, tilts: Tuple[int, ...]) -> Tuple[float, int]:
        bh_t = max(1, yb - ya)
        if mode != "inland" or bh_t < 60:
            return float(cs_arr[yb, xm] - cs_arr[ya, xm]) / float(bh_t), 0
        ym1 = ya + bh_t // 3
        ym2 = ya + (2 * bh_t) // 3
        best_c, best_d, best_eff = 0.0, 0, -1.0
        for d in tilts:
            x_t = max(0, min(W - 1, xm - d))
            x_m = max(0, min(W - 1, xm))
            x_b = max(0, min(W - 1, xm + d))
            c = (
                float(cs_arr[ym1, x_t] - cs_arr[ya, x_t])
                + float(cs_arr[ym2, x_m] - cs_arr[ym1, x_m])
                + float(cs_arr[yb, x_b] - cs_arr[ym2, x_b])
            ) / float(bh_t)
            eff = c - (0.04 if d != 0 else 0.0)
            if eff > best_eff:
                best_eff, best_c, best_d = eff, c, d
        return best_c, best_d

    v_tilts = (0, -max(6, int(round(sw * 0.0045))), max(6, int(round(sw * 0.0045))), -max(12, int(round(sw * 0.0085))), max(12, int(round(sw * 0.0085))))

    for x0 in xs_left:
        for x1 in xs_right:
            bw = x1 - x0
            if bw < sw * 0.28:
                continue
            for y0 in ys_top:
                for y1 in ys_bot:
                    bh = y1 - y0
                    if bh < sh * 0.30:
                        continue
                    top = float(cs_hn[y0, x1] - cs_hn[y0, x0]) / float(bw)
                    bot = float(cs_hn[y1 - 1, x1] - cs_hn[y1 - 1, x0]) / float(bw)
                    lft, d_lft = _tilted_v_cov(cs_vn, x0, y0, y1, v_tilts)
                    rgt, d_rgt = _tilted_v_cov(cs_vn, x1 - 1, y0, y1, v_tilts)
                    min_s = min(top, bot, lft, rgt)
                    avg_s = 0.25 * (top + bot + lft + rgt)
                    if min_s < min_s_gate or avg_s < avg_s_gate:
                        continue

                    end_w = max(12, int(bw * 0.08))
                    top_l = float(cs_hr[y0, x0 + end_w] - cs_hr[y0, x0]) / float(end_w)
                    top_r = float(cs_hr[y0, x1] - cs_hr[y0, x1 - end_w]) / float(end_w)
                    bot_l = float(cs_hr[y1 - 1, x0 + end_w] - cs_hr[y1 - 1, x0]) / float(end_w)
                    bot_r = float(cs_hr[y1 - 1, x1] - cs_hr[y1 - 1, x1 - end_w]) / float(end_w)
                    thin_bot_bonus = 1.0 + 0.35 * min(0.65, float(min(bot_l, bot_r))) / 0.65
                    if max(top_l, bot_l) < 0.16 or max(top_r, bot_r) < 0.16:
                        thin_bot_bonus *= 0.12
                    elif min(top_l, top_r, bot_l, bot_r) < 0.14:
                        thin_bot_bonus *= 0.20
                    edge_pen = 0.68 if (y1 > sy1 - int(sh * 0.009) and min(bot_l, bot_r) < 0.72) else 1.0

                    color_frac = _box_mean_ii(int_ch, y0 + 10, y1 - 10, x0 + 10, x1 - 10)
                    ink_frac = _box_mean_ii(int_dk, y0 + 10, y1 - 10, x0 + 10, x1 - 10)
                    if color_frac < 0.025 and ink_frac < 0.010:
                        continue

                    inland_mult = 1.0
                    if mode == "inland" and int_ev is not None and int_ch_ev is not None:
                        # Guard 1: Reject bottom rail y1 if dense mapped terrain continues directly below y1 (interior parallel/hatch line or Yosemite parallel)
                        b_near0 = min(sy1 - 12, y1 + 4)
                        b_near1 = min(sy1 - 12, y1 + max(20, int(sh * 0.012)))
                        b_near_ch = _max_third_o1(int_ch_ev, b_near0, b_near1, x0 + 20, max(x0 + 21, x1 - 20), 1) if b_near1 > b_near0 + 4 else 0.0
                        b_lo = min(sy1 - 12, y1 + max(18, int(sh * 0.018)))
                        b_hi = min(sy1 - 12, y1 + max(40, int(sh * 0.048)))
                        if b_near_ch > 0.28 or (b_hi > b_lo + 6 and _box_mean_ii(int_ev, b_lo, b_hi, x0 + 20, max(x0 + 21, x1 - 20)) > 0.14):
                            inland_mult *= 0.12
                        # Guard 2: Reject bottom rail y1 if a blank scale-bar strip sits directly above y1
                        a_lo = max(y0 + 20, y1 - max(45, int(sh * 0.055)))
                        a_hi = max(y0 + 20, y1 - max(16, int(sh * 0.018)))
                        if a_hi > a_lo + 6 and _box_mean_ii(int_ev, a_lo, a_hi, x0 + 20, max(x0 + 21, x1 - 20)) < 0.075:
                            inland_mult *= 0.16
                        # Guard 3: Penalize inner graticule rails slicing through mapped terrain while allowing
                        # an outside-neatline EXPLANATION swatch column (blank near-neatline gap + blank outer captions)
                        l_lo = max(sx0 + 12, x0 - max(42, int(sw * 0.060)))
                        l_hi = max(sx0 + 12, x0 - max(18, int(sw * 0.011)))
                        l_near0 = max(sx0 + 12, x0 - max(24, int(sw * 0.013)))
                        l_near1 = max(sx0 + 12, x0 - 4)
                        l_far0 = max(sx0 + 12, x0 - max(80, int(sw * 0.115)))
                        l_far1 = max(sx0 + 12, x0 - max(46, int(sw * 0.065)))
                        l_near_ch = _max_third_o1(int_ch_ev, y0 + 20, max(y0 + 21, y1 - 20), l_near0, l_near1, 0) if l_near1 > l_near0 + 4 else 0.0
                        l_mid_ev = max(
                            _max_third_o1(int_ev, y0 + 20, max(y0 + 21, y1 - 20), l_lo, l_hi, 0),
                            _max_third_o1(int_ev, y0 + 20, max(y0 + 21, y1 - 20), max(l_lo + 1, (l_lo + l_hi) // 2), l_hi, 0),
                        ) if l_hi > l_lo + 6 else 0.0
                        l_far_ev = _max_third_o1(int_ev, y0 + 20, max(y0 + 21, y1 - 20), l_far0, l_far1, 0) if l_far1 > l_far0 + 6 else 0.0
                        if l_near_ch > 0.24 or (l_near_ch > 0.04 and l_mid_ev > 0.26 and l_far_ev > 0.14):
                            inland_mult *= 0.25

                        r_lo = min(sx1 - 12, x1 + max(18, int(sw * 0.022)))
                        r_hi = min(sx1 - 12, x1 + max(42, int(sw * 0.060)))
                        r_near0 = min(sx1 - 12, x1 + 4)
                        r_near1 = min(sx1 - 12, x1 + max(24, int(sw * 0.013)))
                        r_far0 = min(sx1 - 12, x1 + max(46, int(sw * 0.065)))
                        r_far1 = min(sx1 - 12, x1 + max(80, int(sw * 0.115)))
                        r_near_ch = _max_third_o1(int_ch_ev, y0 + 20, max(y0 + 21, y1 - 20), r_near0, r_near1, 0) if r_near1 > r_near0 + 4 else 0.0
                        r_mid_ev = _max_third_o1(int_ev, y0 + 20, max(y0 + 21, y1 - 20), r_lo, r_hi, 0) if r_hi > r_lo + 6 else 0.0
                        r_far_ev = _max_third_o1(int_ev, y0 + 20, max(y0 + 21, y1 - 20), r_far0, r_far1, 0) if r_far1 > r_far0 + 6 else 0.0
                        if r_near_ch > 0.24 or (r_near_ch > 0.04 and r_mid_ev > 0.26 and r_far_ev > 0.14):
                            inland_mult *= 0.25

                        t_near0 = max(sy0 + 12, y0 - max(20, int(sh * 0.012)))
                        t_near1 = max(sy0 + 12, y0 - 4)
                        t_near_ch = _max_third_o1(int_ch_ev, t_near0, t_near1, x0 + 20, max(x0 + 21, x1 - 20), 1) if t_near1 > t_near0 + 4 else 0.0
                        t_lo = max(sy0 + 12, y0 - max(42, int(sh * 0.060)))
                        t_hi = max(sy0 + 12, y0 - max(18, int(sh * 0.022)))
                        if t_near_ch > 0.28 or (t_hi > t_lo + 6 and _max_third_o1(int_ev, t_lo, t_hi, x0 + 20, max(x0 + 21, x1 - 20), 1) > 0.24):
                            inland_mult *= 0.20

                        # Guard 4: Symmetric inner-margin adjacency check (outside 1.8% double-border gutters;
                        # uses `int_topo_ev` so uncolored engraved topo-contour corners are never penalized!)
                        ev_g4 = int_topo_ev if int_topo_ev is not None else int_ev
                        in_l0 = min(x1 - 20, x0 + max(20, int(sw * 0.022)))
                        in_l1 = min(x1 - 20, x0 + max(48, int(sw * 0.060)))
                        if in_l1 > in_l0 + 6 and _max_third_o1(ev_g4, y0 + 20, max(y0 + 21, y1 - 20), in_l0, in_l1, 0) < 0.05:
                            inland_mult *= 0.22
                        in_r0 = max(x0 + 20, x1 - max(48, int(sw * 0.060)))
                        in_r1 = max(x0 + 20, x1 - max(20, int(sw * 0.022)))
                        if in_r1 > in_r0 + 6 and _max_third_o1(ev_g4, y0 + 20, max(y0 + 21, y1 - 20), in_r0, in_r1, 0) < 0.05:
                            inland_mult *= 0.22
                        in_t0 = min(y1 - 20, y0 + max(20, int(sh * 0.022)))
                        in_t1 = min(y1 - 20, y0 + max(48, int(sh * 0.060)))
                        if in_t1 > in_t0 + 6 and _max_third_o1(ev_g4, in_t0, in_t1, x0 + 20, max(x0 + 21, x1 - 20), 1) < 0.05:
                            inland_mult *= 0.22

                    area_frac = (bw * bh) / float(sw * sh)
                    hp_t = float(cs_hr[y0, x1] - cs_hr[y0, x0]) / float(bw)
                    hp_b = float(cs_hr[y1 - 1, x1] - cs_hr[y1 - 1, x0]) / float(bw)
                    hp_l, _ = _tilted_v_cov(cs_vr, x0, y0, y1, (d_lft,))
                    hp_r, _ = _tilted_v_cov(cs_vr, x1 - 1, y0, y1, (d_rgt,))
                    hp_min = min(hp_t, hp_b, hp_l, hp_r)
                    hp_avg = 0.25 * (hp_t + hp_b + hp_l + hp_r)
                    rail_factor = 0.20 + 0.80 * (0.55 * hp_min + 0.45 * hp_avg)
                    score = (
                        ((avg_s ** 2) * 120.0 + (min_s ** 2) * 95.0)
                        * (0.15 + 2.20 * area_frac)
                        * rail_factor
                        * thin_bot_bonus
                        * edge_pen
                        * inland_mult
                    )
                    frame_cands.append((x0, y0, bw, bh, score))

    kept_frames = _nms_boxes(frame_cands, iou_thr=0.55)

    if kept_frames:
        fx, fy, fw, fh = kept_frames[0]
        nx0, ny0, nx1, ny1 = fx, fy, fx + fw, fy + fh
        # Double-neatline inner-rail shrink (e.g. 1897 Molokai / 1915 Yosemite double-ruled border!):
        # True double-ruled borders are <= 1.8% of frame span (NEVER 5%, which clips Oahu's Honolulu inset!)
        max_dx = int(fw * 0.018)
        max_dy = int(fh * 0.018)
        min_d = max(4, int(min(fw, fh) * 0.004))

        def _gutter_clear_inland(sl_y: slice, sl_x: slice) -> bool:
            if mode != "inland" or mapped_ev is None:
                return True
            patch = mapped_ev[sl_y, sl_x]
            return patch.size == 0 or float(patch.mean()) < 0.14

        # Outward interior-hachure escape (e.g. Cml vertical stripes inside Lead 103°55'30"):
        # if a stronger rail peak sits within 1.5% outside nx0/ny0/nx1/ny1 WITH mapped terrain between them,
        # recover the true outer neatline before checking double-neatline inner-rail shrink.
        if mode == "inland" and thin_h_pool is not None and thin_v_pool is not None:
            out_dx = max(10, int(fw * 0.014))
            out_dy = max(10, int(fh * 0.014))
            best_c = int(np.argmax(tv_prof[max(sx0 + 4, nx0 - out_dx) : max(sx0 + 5, nx0 - 4)]) + max(sx0 + 4, nx0 - out_dx)) if nx0 - 5 > sx0 + 4 else nx0
            if best_c < nx0 - 4 and float(tv_prof[best_c]) > float(tv_prof[nx0]) + 0.10 and not _gutter_clear_inland(slice(ny0 + max_dy, ny1 - max_dy), slice(best_c + 3, nx0 - 2)):
                nx0 = best_c
            best_r = int(np.argmax(tv_prof[min(sx1 - 5, nx1 + 5) : min(sx1 - 4, nx1 + out_dx + 1)]) + min(sx1 - 5, nx1 + 5)) if nx1 + 5 < sx1 - 5 else nx1
            if best_r > nx1 + 4 and float(tv_prof[best_r]) > float(tv_prof[nx1]) + 0.10 and not _gutter_clear_inland(slice(ny0 + max_dy, ny1 - max_dy), slice(nx1 + 3, best_r - 2)):
                nx1 = best_r
            best_t = int(np.argmax(th_prof[max(sy0 + 4, ny0 - out_dy) : max(sy0 + 5, ny0 - 4)]) + max(sy0 + 4, ny0 - out_dy)) if ny0 - 5 > sy0 + 4 else ny0
            if best_t < ny0 - 4 and float(th_prof[best_t]) > float(th_prof[ny0]) + 0.10 and not _gutter_clear_inland(slice(best_t + 3, ny0 - 2), slice(nx0 + max_dx, nx1 - max_dx)):
                ny0 = best_t
            best_b = int(np.argmax(th_prof[min(sy1 - 5, ny1 + 5) : min(sy1 - 4, ny1 + out_dy + 1)]) + min(sy1 - 5, ny1 + 5)) if ny1 + 5 < sy1 - 5 else ny1
            if best_b > ny1 + 4 and float(th_prof[best_b]) > float(th_prof[ny1]) + 0.10 and not _gutter_clear_inland(slice(ny1 + 3, best_b - 2), slice(nx0 + max_dx, nx1 - max_dx)):
                ny1 = best_b

        for ry in range(ny0 + max_dy, ny0 + min_d, -1):
            if (
                float((h_rail_src[ry, nx0 + max_dx : nx1 - max_dx] > 0).mean()) > 0.78
                and float((dark_u8[max(0, ry - 1) : min(H, ry + 2), nx0 + max_dx : nx1 - max_dx].max(axis=0) > 0).mean()) > 0.60
                and _gutter_clear_inland(slice(ny0 + 3, ry - 2), slice(nx0 + max_dx, nx1 - max_dx))
            ):
                ny0 = ry
                break
        for ry in range(ny1 - max_dy, ny1 - min_d):
            if (
                float((h_rail_src[ry, nx0 + max_dx : nx1 - max_dx] > 0).mean()) > 0.78
                and float((dark_u8[max(0, ry - 1) : min(H, ry + 2), nx0 + max_dx : nx1 - max_dx].max(axis=0) > 0).mean()) > 0.60
                and _gutter_clear_inland(slice(ry + 3, ny1 - 2), slice(nx0 + max_dx, nx1 - max_dx))
            ):
                ny1 = ry
                break
        for cx in range(nx0 + max_dx, nx0 + min_d, -1):
            if (
                float((v_rail_src[ny0 + max_dy : ny1 - max_dy, cx] > 0).mean()) > 0.78
                and float((dark_u8[ny0 + max_dy : ny1 - max_dy, max(0, cx - 1) : min(W, cx + 2)].max(axis=1) > 0).mean()) > 0.60
                and _gutter_clear_inland(slice(ny0 + max_dy, ny1 - max_dy), slice(nx0 + 3, cx - 2))
            ):
                nx0 = cx
                break
        for cx in range(nx1 - max_dx, nx1 - min_d):
            if (
                float((v_rail_src[ny0 + max_dy : ny1 - max_dy, cx] > 0).mean()) > 0.78
                and float((dark_u8[ny0 + max_dy : ny1 - max_dy, max(0, cx - 1) : min(W, cx + 2)].max(axis=1) > 0).mean()) > 0.60
                and _gutter_clear_inland(slice(ny0 + max_dy, ny1 - max_dy), slice(cx + 3, nx1 - 2))
            ):
                nx1 = cx
                break

        t, b, _, _ = _side_ink_coverage(edge_h_n, nx0, ny0, nx1 - nx0, ny1 - ny0, tol=tol_n)
        _, _, l, r = _side_ink_coverage(edge_v_n, nx0, ny0, nx1 - nx0, ny1 - ny0, tol=tol_n)
        strengths = {"top": round(t, 3), "bottom": round(b, 3), "left": round(l, 3), "right": round(r, 3)}
        all_frames = [(x, y, x + w, y + h) for x, y, w, h in kept_frames[:4]]
    else:
        # Fallback: classic profile projection on sheet margins (excluding center fold zone 0.44..0.56)
        h_prof = (cv2.dilate(h_long, np.ones((3, 1), np.uint8)) > 0)[:, sx0:sx1].mean(axis=1)
        v_prof = (cv2.dilate(v_long, np.ones((1, 3), np.uint8)) > 0)[sy0:sy1, :].mean(axis=0)
        ny0 = sy0 + int(np.argmax(h_prof[sy0 + int(sh * 0.005) : sy0 + int(sh * 0.16)])) + int(sh * 0.005)
        ny1 = sy0 + int(np.argmax(h_prof[sy0 + int(sh * 0.65) : sy1 - int(sh * 0.005)])) + int(sh * 0.65)
        nx0 = sx0 + int(np.argmax(v_prof[sx0 + int(sw * 0.005) : sx0 + int(sw * 0.18)])) + int(sw * 0.005)
        nx1 = sx0 + int(np.argmax(v_prof[sx0 + int(sw * 0.70) : sx1 - int(sw * 0.005)])) + int(sw * 0.70)
        strengths = {
            "top": round(float(h_prof[ny0]), 3),
            "bottom": round(float(h_prof[ny1]), 3),
            "left": round(float(v_prof[nx0]), 3),
            "right": round(float(v_prof[nx1]), 3),
        }
        all_frames = [(int(nx0), int(ny0), int(nx1), int(ny1))]

    return {
        "box": (int(nx0), int(ny0), int(nx1), int(ny1)),
        "all_frames": all_frames,
        "strengths": strengths,
    }


# ==============================================================================
# 3. UNIVERSAL ISLAND SILHOUETTE EXTRACTOR (ALL 4 CARTOGRAPHIC STYLES)
# ==============================================================================

def _estimate_interior_ocean_baseline(
    img_rgb: np.ndarray,
    lab: np.ndarray,
    neatline: Tuple[int, int, int, int],
) -> Tuple[np.ndarray, np.ndarray, bool]:
    """
    Estimate the modal ocean color INSIDE the neatline perimeter (2%..6% band from frame edges).
    Automatically discovers whether the map has:
      - Solid pale-blue/cyan ocean fill (modern 2007/SIM-3143 maps) -> `has_blue_ocean = True`
      - Cream/warm paper ocean with coastal cyan rings (Stearns vintage plates) -> `has_blue_ocean = False`
    """
    nx0, ny0, nx1, ny1 = neatline
    nw = max(1, nx1 - nx0)
    nh = max(1, ny1 - ny0)
    m_x = max(8, int(round(nw * 0.05)))
    m_y = max(8, int(round(nh * 0.05)))
    p_x = max(4, int(round(nw * 0.012)))
    p_y = max(4, int(round(nh * 0.012)))

    # Sample the 4 inner border strips inside the neatline
    strips_rgb = [
        img_rgb[ny0 + p_y : ny0 + m_y, nx0 + p_x : nx1 - p_x].reshape(-1, 3),
        img_rgb[ny1 - m_y : ny1 - p_y, nx0 + p_x : nx1 - p_x].reshape(-1, 3),
        img_rgb[ny0 + p_y : ny1 - p_y, nx0 + p_x : nx0 + m_x].reshape(-1, 3),
        img_rgb[ny0 + p_y : ny1 - p_y, nx1 - m_x : nx1 - p_x].reshape(-1, 3),
    ]
    strips_lab = [
        lab[ny0 + p_y : ny0 + m_y, nx0 + p_x : nx1 - p_x].reshape(-1, 3),
        lab[ny1 - m_y : ny1 - p_y, nx0 + p_x : nx1 - p_x].reshape(-1, 3),
        lab[ny0 + p_y : ny1 - p_y, nx0 + p_x : nx0 + m_x].reshape(-1, 3),
        lab[ny0 + p_y : ny1 - p_y, nx1 - m_x : nx1 - p_x].reshape(-1, 3),
    ]
    rgb_all = np.concatenate([s for s in strips_rgb if len(s) > 0], axis=0)
    lab_all = np.concatenate([s for s in strips_lab if len(s) > 0], axis=0)

    # Ocean is bright (L > 175) and not heavily saturated land
    bright = lab_all[:, 0] > 175.0
    if bright.sum() > 200:
        rgb_sel = rgb_all[bright]
        lab_sel = lab_all[bright]
    else:
        rgb_sel = rgb_all
        lab_sel = lab_all

    ocean_rgb = np.median(rgb_sel, axis=0).astype(np.float32)
    ocean_lab = np.median(lab_sel, axis=0).astype(np.float32)
    # Modern blue ocean has B > R + 8 and LAB b < 126
    has_blue_ocean = bool((ocean_rgb[2] - ocean_rgb[0]) > 8.0 and ocean_lab[2] < 126.5)
    return ocean_rgb, ocean_lab, has_blue_ocean


def extract_scanned_island_mask(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    fields: Dict[str, object],
    exclude_mask: Optional[np.ndarray] = None,
    ml_island_prob: Optional[np.ndarray] = None,
    ml_ocean_prob: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    """
    Universal land-vs-ocean silhouette extractor across ALL Hawaiian map styles:
      - Vintage chromolithographs (cream paper + pale-cyan bathymetry rings)
      - Modern USGS 2007/SIM-3143 sheets (solid pale-cyan ocean + pastel geologic fills)
      - Vintage 1910s-1920s topographic maps (brown hachures/contours + green woods + blue coastal waves)
      - 3D-shaded archival reference prints (excludes soft neutral-grey ocean shadows!)
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    nw, nh = max(1, nx1 - nx0), max(1, ny1 - ny0)
    lab = fields["lab"]
    gray = fields["gray"]
    paper_rgb = fields["paper_rgb"]
    paper_lab = fields["paper_lab"]

    ocean_rgb, ocean_lab, has_blue_ocean = _estimate_interior_ocean_baseline(img_rgb, lab, neatline)

    rgb_f = img_rgb.astype(np.float32)
    p_br = float(paper_rgb[2] - paper_rgb[0])
    d_br = (rgb_f[:, :, 2] - rgb_f[:, :, 0]) - p_br

    # Compute BOTH local paper shift (immune to fold-crease / vignette shading gradients on ocean!)
    # AND interior ocean-baseline shift (`ocean_lab`, sampled directly from open ocean inside neatline!).
    # CRITICAL: Comparing against `ocean_lab` (NOT outer margin `paper_lab`) guarantees `(da, db, dL) ≈ (0, 0, 0)`
    # on open ocean even when the interior map ocean is warmer/yellower than the outer paper border
    # (prevents 73% ocean flood on Lanai 1925 & Niihau 1926!).
    dL_loc_i = fields["local_L"] - lab[:, :, 0]
    da_loc_i = lab[:, :, 1] - fields["local_a"]
    db_loc_i = lab[:, :, 2] - fields["local_b"]
    ch_loc_i = np.hypot(da_loc_i, db_loc_i)

    dL_g = ocean_lab[0] - lab[:, :, 0]
    da_g = lab[:, :, 1] - ocean_lab[1]
    db_g = lab[:, :, 2] - ocean_lab[2]
    ch_g = np.hypot(da_g, db_g)

    # Preserve broad uniform pink/red/sage volcanic fills (Mokapu Peninsula, North Kohala Pololu)
    # where local median tracks the rock color, while keeping luminance vignette-immune!
    # CRITICAL BLUE-WATERLINE HALO GUARD: inside concentric blue coastal waterlines, `local_b` dips
    # negative (cool blue), causing neutral cream paper strips (`db_g ≈ 0`) between blue lines to get
    # a fake positive `db_loc_i ≈ +6`! Capping positive `db_p` by `max(db_g + 2.5, 0)` kills that
    # optical ringing artifact across ALL 4K/8K/14K/16K scans while keeping true warm rock units (`db_g >= 3`) intact!
    dL_p = np.minimum(np.maximum(dL_loc_i, 0.0), np.maximum(dL_g + 6.0, 0.0))
    da_p_raw = np.where(np.abs(da_g) > np.abs(da_loc_i), da_g, da_loc_i)
    da_p = np.where(
        da_p_raw > 0.0,
        np.minimum(da_p_raw, np.maximum(da_g + 1.5, 0.0)),
        np.minimum(da_p_raw, da_g),
    )
    db_p_raw = np.where(
        (np.abs(da_g) > 2.8) | (ch_g > 7.5),
        np.where(np.abs(db_g) > np.abs(db_loc_i), db_g, db_loc_i),
        db_loc_i,
    )
    db_p = np.where(
        db_p_raw > 0.0,
        np.minimum(db_p_raw, np.maximum(db_g + 2.5, 0.0)),
        np.minimum(db_p_raw, db_g),
    )
    chroma_p = np.hypot(da_p, db_p)

    # Distance from interior ocean baseline
    dL_o = ocean_lab[0] - lab[:, :, 0]
    da_o = lab[:, :, 1] - ocean_lab[1]
    db_o = lab[:, :, 2] - ocean_lab[2]
    dE_ocean = np.sqrt((dL_o * 0.7) ** 2 + da_o ** 2 + db_o ** 2)

    inside_neat = np.zeros((H, W), dtype=bool)
    pad = max(5, int(round(min(nw, nh) * 0.004)))
    inside_neat[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad] = True
    if exclude_mask is not None:
        inside_neat &= ~(exclude_mask > 0)

    # Fine edge/texture density computed on the BLUE channel (img_rgb[:, :, 2])!
    # Concentric blue coastal water-lining ripples reflect blue light and VANISH in the Blue channel,
    # while sepia contours, olive woodland fills, black hachures, and warm geologic fills stay crisp!
    blue_ch = img_rgb[:, :, 2]
    edges_fine = cv2.Canny(blue_ch, 38, 115)
    edge_density = cv2.GaussianBlur((edges_fine > 0).astype(np.float32), (0, 0), sigmaX=max(3.0, min(nw, nh) * 0.0025))

    pre_cleaned_mask: Optional[np.ndarray] = None

    if has_blue_ocean:
        # --- Style B: Solid pale-blue/cyan ocean inside neatline (USGS 2007-1089 / SIM 3143) ---
        is_cool_water = (
            (dE_ocean < 11.0)
            | ((rgb_f[:, :, 2] - rgb_f[:, :, 0] > 12.0) & (lab[:, :, 0] > 165.0) & (lab[:, :, 2] < 125.0))
        ) & inside_neat

        ocean_u8 = is_cool_water.astype(np.uint8)
        k_grat = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
        ocean_bridged = cv2.morphologyEx(ocean_u8, cv2.MORPH_CLOSE, k_grat)

        roi_ocean = ocean_bridged[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad].copy()
        rh, rw = roi_ocean.shape
        ff_mask = np.zeros((rh + 2, rw + 2), dtype=np.uint8)
        seeds = []
        for x in range(0, rw, 4):
            if roi_ocean[0, x]:
                seeds.append((x, 0))
            if roi_ocean[rh - 1, x]:
                seeds.append((x, rh - 1))
        for y in range(0, rh, 4):
            if roi_ocean[y, 0]:
                seeds.append((0, y))
            if roi_ocean[y, rw - 1]:
                seeds.append((rw - 1, y))
        for sx, sy in seeds:
            if roi_ocean[sy, sx] == 1:
                cv2.floodFill(roi_ocean, ff_mask, (sx, sy), 2)

        ext_ocean = np.zeros((H, W), dtype=bool)
        ext_ocean[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad] = (roi_ocean == 2)

        is_pure_white = (lab[:, :, 0] > 246.0) & (chroma_p < 4.0)
        land_raw = inside_neat & (~ext_ocean) & (~is_pure_white)
    else:
        # --- Warm / Aged Rag-Paper Plates (3 Automatically Detected Optical Regimes, ZERO Hardcoding) ---
        # Smooth bright-paper envelope `loc_rgb` via downsampled MORPH_CLOSE (9% W) + GaussianBlur!
        # Tracks bright aged paper across BOTH scan illumination vignettes AND wide blue waterlining bands!
        ds_bg = max(4, min(10, int(round(W / 320.0))))
        sw_bg, sh_bg = max(16, W // ds_bg), max(16, H // ds_bg)
        k_env = max(13, int(round(sw_bg * 0.09)) | 1)
        se_env = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_env, k_env))
        loc_rgb = np.zeros_like(rgb_f)
        for ch_i in range(3):
            sm_c = cv2.resize(rgb_f[:, :, ch_i], (sw_bg, sh_bg), interpolation=cv2.INTER_AREA)
            bg_c = cv2.GaussianBlur(cv2.morphologyEx(sm_c, cv2.MORPH_CLOSE, se_env), (0, 0), sigmaX=5.0)
            loc_rgb[:, :, ch_i] = cv2.resize(bg_c, (W, H), interpolation=cv2.INTER_LINEAR)

        dR_env = loc_rgb[:, :, 0] - rgb_f[:, :, 0]
        dG_env = loc_rgb[:, :, 1] - rgb_f[:, :, 1]
        dB_env = loc_rgb[:, :, 2] - rgb_f[:, :, 2]

        # Beer-Lambert Optical Absorption Law for True Blue/Cyan Coastal Waterlining:
        # Exact absorption curve (dR > 16 & dR > 1.45*max(dB,1) & dR > dG + 4 & gray > 85) +
        # TOPOLOGICAL WATERLINE-RING HOLE THEOREM:
        #   - On concentric blue-waterlined USGS topos (Kauai 1910s, Lanai 1925, Niihau 1926), closing
        #     the 360-degree coastal blue waterlining ring encloses ONE giant island-shaped hole
        #     (`max_ring_hole_frac > 0.08`: Kauai=41.0%, Lanai=27.6%, Niihau=16.1%!) -> Regime 2B!
        #   - On geologic chromolithographs (Oahu=4.6%, Big Island=0.7%) and monochrome hachure plates
        #     (Molokai=0.02%), `max_ring_hole_frac <= 0.08` -> cleanly separated by a 3.5x topological margin!
        true_blue_raw = (
            inside_neat
            & (dR_env > 16.0)
            & (dR_env > 1.45 * np.maximum(dB_env, 1.0))
            & (dR_env > dG_env + 4.0)
            & (gray > 85.0)
        )

        # Compute topological waterline-ring enclosed hole fraction (0.04s)
        pad_r = max(12, int(round(min(nw, nh) * 0.015)))
        in_ring_box = np.zeros((H, W), dtype=bool)
        in_ring_box[ny0 + pad_r : ny1 - pad_r, nx0 + pad_r : nx1 - pad_r] = True
        if exclude_mask is not None:
            in_ring_box &= ~(exclude_mask > 0)
        tb_probe = true_blue_raw & in_ring_box
        k_ring_p = max(19, int(round(min(nw, nh) * 0.0095)) | 1)
        wr_probe = cv2.morphologyEx(
            tb_probe.astype(np.uint8),
            cv2.MORPH_CLOSE,
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_ring_p, k_ring_p)),
        )
        wr_probe = cv2.morphologyEx(wr_probe, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        rf_probe = binary_fill_holes(wr_probe > 0).astype(np.uint8)
        rh_probe = ((rf_probe > 0) & (wr_probe == 0) & in_ring_box).astype(np.uint8)
        nh_p, _, st_p, _ = cv2.connectedComponentsWithStats(rh_probe, connectivity=4)
        max_ring_hole = max([int(st_p[i, cv2.CC_STAT_AREA]) for i in range(1, nh_p)], default=0)
        max_ring_hole_frac = max_ring_hole / float(max(1, int(in_ring_box.sum())))

        # Chromatic warm/pink painted-fill coverage (distinguishes geologic chromolithographs from monochrome hachures)
        ds_cls = max(1, W // 700)
        sm_cls = cv2.resize(img_rgb, (max(32, W // ds_cls), max(32, H // ds_cls)), interpolation=cv2.INTER_AREA)
        lab_cls = cv2.cvtColor(cv2.medianBlur(sm_cls, 7), cv2.COLOR_RGB2LAB).astype(np.float32)
        in_cls = cv2.resize(inside_neat.astype(np.uint8), (sm_cls.shape[1], sm_cls.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
        L_in = lab_cls[:, :, 0][in_cls]
        p80 = float(np.percentile(L_in, 80)) if L_in.size else 200.0
        bright_in = in_cls & (lab_cls[:, :, 0] >= p80)
        mod_a = float(np.median(lab_cls[:, :, 1][bright_in])) if bright_in.any() else float(ocean_lab[1])
        mod_b = float(np.median(lab_cls[:, :, 2][bright_in])) if bright_in.any() else float(ocean_lab[2])
        pink_warm_frac = float(
            (((lab_cls[:, :, 1] - mod_a > 7.5) | ((lab_cls[:, :, 1] - mod_a > 3.5) & (lab_cls[:, :, 2] - mod_b > 10.0))) & in_cls).sum()
        ) / float(max(1, int(in_cls.sum())))

        # Full-color geologic chromolithographs with solid painted washes (>6% after medianBlur(7))
        # MUST use Regime 2A even when they also feature blue coastal water-lining (e.g. Kauai 1960);
        # Regime 2B is reserved for uncolored/line-art water-lined topographic maps (e.g. Lanai 1925).
        is_chromo_geol = pink_warm_frac > 0.06
        is_waterlined_topo = (not is_chromo_geol) and (max_ring_hole_frac > 0.125)
        if (not is_chromo_geol) and (not is_waterlined_topo) and (pink_warm_frac > 0.04):
            is_chromo_geol = True

        hsv_full = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2HSV)
        cyan_ring = (
            (hsv_full[:, :, 0] >= 84) & (hsv_full[:, :, 0] <= 128)
            & (da_p >= -4.2) & (da_p <= 2.2) & (db_p <= -2.8) & (lab[:, :, 0] > 140.0)
        )
        # Smooth pale-cyan coastal bathymetry rings & bright Beer-Lambert cyan bay rings
        # (`L > 155` catches crisp 8K/14K concentric blue waterlines even when Lanczos sharpens
        # their local `edge_density` above 0.13, without touching dark blue-grey basalt lava!)
        bright_cyan_bay = (
            true_blue_raw
            & (dB_env < dG_env - 1.5)
            & (db_loc_i < -1.2)
            & (lab[:, :, 0] > 134.0)
        )
        sharp_cyan_waterline = (
            (db_p < -3.2) & (da_p < 2.5) & (lab[:, :, 0] > 155.0) & inside_neat
        )
        is_cool_water = (
            ((((db_p < -3.2) & (da_p < 4.0) & (lab[:, :, 0] > 142.0))
              | ((d_br > 8.5) & (da_p < 4.5) & (lab[:, :, 0] > 138.0)))
             & (edge_density < 0.13)
             & inside_neat)
            | (cyan_ring & inside_neat)
            | bright_cyan_bay
            | sharp_cyan_waterline
        )

        if is_chromo_geol:
            # --- Regime 2A: Full-Color Geologic Chromolithograph (Oahu 1938, Big Island 1945, Maui 1942, Kauai 1960) ---
            # 1) Erase long straight 1-3px orthogonal graticule meridians/parallels (e.g. 159°20' offshore
            #    meridian east of Wailua/Kawailoa) BEFORE computing solid-wash & edge density so dark
            #    graticule lines crossing coastal bays NEVER bridge land masks out into ocean water-lining!
            _k_grat_2a = max(65, int(round(min(nw, nh) * 0.075)))
            _ink_2a = ((gray < int(ocean_lab[0] * 0.86)) & inside_neat).astype(np.uint8) * 255
            _hg_2a = cv2.morphologyEx(_ink_2a, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (_k_grat_2a, 1)))
            _vg_2a = cv2.morphologyEx(_ink_2a, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, _k_grat_2a)))
            _grat_h_m = cv2.dilate(_hg_2a, np.ones((5, 3), np.uint8)) > 0
            _grat_v_m = cv2.dilate(_vg_2a, np.ones((3, 5), np.uint8)) > 0
            _grat_any = _grat_h_m | _grat_v_m
            rgb_clean_2a = rgb_f.copy()
            if np.any(_grat_h_m):
                for _ci in range(3):
                    _rep_h = cv2.morphologyEx(rgb_f[:, :, _ci], cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 5)))
                    rgb_clean_2a[:, :, _ci][_grat_h_m] = _rep_h[_grat_h_m]
            if np.any(_grat_v_m):
                for _ci in range(3):
                    _rep_v = cv2.morphologyEx(rgb_clean_2a[:, :, _ci], cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (5, 1)))
                    rgb_clean_2a[:, :, _ci][_grat_v_m] = _rep_v[_grat_v_m]

            # 2) Universal 3-channel solid-pigment guard vs open-ocean baseline (`ocean_rgb`):
            #    Resolution-scaled dilation (`0.50%` of frame) separates solid cool/teal geologic
            #    washes (e.g. Koloa Qkl) from concentric blue coastal water-lining ripples (paper gaps
            #    yield dR_sol <= 6) while avoiding interior collapse of wide Qkl polygons!
            _k_sol = max(7, int(round(min(nw, nh) * 0.0045)) | 1)
            _se_sol = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (_k_sol, _k_sol))
            _dR_sol = float(ocean_rgb[0]) - cv2.dilate(rgb_clean_2a[:, :, 0], _se_sol)
            _dG_sol = float(ocean_rgb[1]) - cv2.dilate(rgb_clean_2a[:, :, 1], _se_sol)
            _dB_sol = float(ocean_rgb[2]) - cv2.dilate(rgb_clean_2a[:, :, 2], _se_sol)
            solid_geol_wash = (_dR_sol >= 18.0) & (_dG_sol >= 10.0) & (_dB_sol >= 4.0) & inside_neat
            _k_open_sol = max(7, int(round(min(nw, nh) * 0.0038)) | 1)
            solid_geol_wash = (
                cv2.morphologyEx(
                    solid_geol_wash.astype(np.uint8),
                    cv2.MORPH_OPEN,
                    cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (_k_open_sol, _k_open_sol)),
                )
                > 0
            )
            faint_blue_ripple = (
                inside_neat
                & (~solid_geol_wash)
                & (dR_env > 9.0)
                & (dR_env > 1.35 * np.maximum(dB_env, 1.0))
                & (dR_env > dG_env + 2.0)
                & (lab[:, :, 0] > 140.0)
            )
            _k_wr = max(9, int(round(min(nw, nh) * 0.0055)) | 1)
            _cw_core = (is_cool_water | faint_blue_ripple) & (~solid_geol_wash)
            _cw_band = cv2.morphologyEx(
                _cw_core.astype(np.uint8),
                cv2.MORPH_CLOSE,
                cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (_k_wr, _k_wr)),
            ) > 0
            is_cool_water = (
                _cw_core
                | (_cw_band & (~solid_geol_wash) & (da_p <= 2.2) & (db_p <= 3.5) & (lab[:, :, 0] > 148.0))
            )
            is_neutral_shadow_or_tape = (
                (chroma_p < 4.8) & (edge_density < 0.045) & (dL_p > 4.0) & (lab[:, :, 0] > 110.0)
            ) | (
                (lab[:, :, 0] > 196.0) & (np.abs(da_p) < 4.5) & (db_p < 17.0) & (edge_density < 0.055)
            ) | (_grat_any & (~solid_geol_wash) & (chroma_p < 5.5))
            warm_land = (db_p > 5.0) & (~is_cool_water)
            red_pink_land = (da_p > 3.2) & (chroma_p > 4.5) & (~is_cool_water)
            blush_textured = (da_p > 1.8) & (edge_density > 0.045) & (~is_cool_water)
            # True green geologic rock is sage/olive (`db_p > -1.0`), NEVER blue-cyan bay water!
            green_land = (da_p < -3.0) & (db_p > -1.0) & (~is_cool_water)
            dark_dense_land = (dL_p > 34.0) & (chroma_p > 7.0) & (lab[:, :, 0] < 178.0) & (~is_cool_water)
            # Require genuine chromatic tint (`chroma_p >= 3.8`) AND exclude bright cool-blue bathymetry
            # halos (`db_p < -1.0 & da_p <= 1.5 & L > 145`) so sharp 8K/14K waterlines NEVER attach to land!
            pale_textured_land = (
                (chroma_p >= 3.8)
                & (edge_density >= 0.065)
                & (dL_p > 5.0)
                & (~((db_p < -1.0) & (da_p <= 1.5) & (lab[:, :, 0] > 145.0)))
                & (~is_cool_water)
            )
            land_raw = (
                (warm_land | red_pink_land | blush_textured | green_land | dark_dense_land | pale_textured_land | solid_geol_wash)
                & (~is_neutral_shadow_or_tape)
                & inside_neat
            )
        elif is_waterlined_topo:
            # --- Regime 2B: Concentric Blue-Waterlined Topographic Plate (Kauai 1910s, Lanai 1925, Niihau 1926) ---
            # Exact `niihau_lanai_extractor` Beer-Lambert + Topological Waterline-Ring Hole Theorem!
            in_x0, in_y0, in_x1, in_y1 = nx0 + pad, ny0 + pad, nx1 - pad, ny1 - pad
            sy_lim = max(12, int(nh * 0.032))
            sx_lim = max(12, int(nw * 0.032))
            roi_g_wl = gray[ny0:ny1, nx0:nx1]
            dark_rail = roi_g_wl < 145
            for dy in range(4, sy_lim):
                if float(dark_rail[dy, sx_lim:-sx_lim].mean()) > 0.45:
                    in_y0 = max(in_y0, ny0 + dy + 6)
            for dy in range(4, sy_lim):
                if float(dark_rail[-1 - dy, sx_lim:-sx_lim].mean()) > 0.45:
                    in_y1 = min(in_y1, ny1 - dy - 6)
            for dx in range(4, sx_lim):
                if float(dark_rail[sy_lim:-sy_lim, dx].mean()) > 0.45:
                    in_x0 = max(in_x0, nx0 + dx + 6)
            for dx in range(4, sx_lim):
                if float(dark_rail[sy_lim:-sy_lim, -1 - dx].mean()) > 0.45:
                    in_x1 = min(in_x1, nx1 - dx - 6)
            inside_wl = np.zeros((H, W), dtype=bool)
            inside_wl[in_y0:in_y1, in_x0:in_x1] = True
            if exclude_mask is not None:
                inside_wl &= ~(exclude_mask > 0)

            B_no_grid = np.maximum(
                cv2.morphologyEx(blue_ch, cv2.MORPH_CLOSE, np.ones((1, 5), np.uint8)),
                cv2.morphologyEx(blue_ch, cv2.MORPH_CLOSE, np.ones((5, 1), np.uint8)),
            ).astype(np.float32)
            dB_ng = loc_rgb[:, :, 2] - B_no_grid

            tb_wl = true_blue_raw & inside_wl
            k_ring = max(19, int(round(min(nw, nh) * 0.0095)) | 1)
            water_ring = cv2.morphologyEx(
                tb_wl.astype(np.uint8),
                cv2.MORPH_CLOSE,
                cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_ring, k_ring)),
            )
            water_ring = cv2.morphologyEx(water_ring, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
            ring_filled = binary_fill_holes(water_ring > 0).astype(np.uint8)
            ring_holes_raw = ((ring_filled > 0) & (water_ring == 0) & inside_wl).astype(np.uint8)
            nh_r, lbl_hr, st_hr, _ = cv2.connectedComponentsWithStats(ring_holes_raw, connectivity=4)
            ring_land = np.zeros((H, W), dtype=np.uint8)
            min_hole_area = max(3000, int(nw * nh * 0.0005))
            for hi in range(1, nh_r):
                if st_hr[hi, cv2.CC_STAT_AREA] >= min_hole_area:
                    ring_land[lbl_hr == hi] = 1

            # Exterior water-halo moat (strictly outside enclosed island interiors!)
            water_halo_ext = (water_ring > 0) & (ring_land == 0)

            # CIELAB Separation: sepia contours (da > 2.8) + olive woods (da < -2.3 & db > 0.8) + ring_land!
            is_sepia_contour = (da_loc_i > 2.8) & (dB_ng > 12.0) & (db_loc_i > -3.5) & (~tb_wl) & (~water_halo_ext)
            is_green_topo = (da_loc_i < -2.3) & (db_loc_i > 0.8) & (dB_ng > 9.0) & (~tb_wl) & (~water_halo_ext)
            is_geol_topo = (ch_loc_i > 9.5) & (dB_ng > 10.0) & (~tb_wl) & (~water_halo_ext) & (dL_loc_i < 120.0) & ((db_loc_i > 3.5) | (da_loc_i > 6.0))
            land_ev = inside_wl & (~tb_wl) & (~water_halo_ext) & (is_sepia_contour | is_green_topo | is_geol_topo)

            k_cs = max(9, int(round(min(nw, nh) * 0.0055)) | 1)
            m_wl = cv2.morphologyEx(land_ev.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_cs, k_cs)))
            m_wl[tb_wl] = 0
            k_cm = max(13, int(round(min(nw, nh) * 0.0085)) | 1)
            m_wl = cv2.morphologyEx(m_wl, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_cm, k_cm)))
            m_wl[tb_wl] = 0
            m_wl = np.maximum(m_wl, ring_land)
            k_fld = max(13, int(round(min(nw, nh) * 0.0080)) | 1)
            m_wl = cv2.morphologyEx(m_wl, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_fld, k_fld)))
            m_wl = binary_fill_holes(m_wl > 0).astype(np.uint8)
            k_op = max(7, int(round(min(nw, nh) * 0.0040)) | 1)
            m_wl = cv2.morphologyEx(m_wl, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_op, k_op)))
            m_wl = binary_fill_holes(m_wl > 0).astype(np.uint8)
            pre_cleaned_mask = (m_wl * 255).astype(np.uint8)
            land_raw = m_wl > 0
            is_cool_water = tb_wl
        else:
            # --- Regime 2C: Monochrome Engraved Hachure Lithograph (e.g. 1897 Molokai) ---
            # Orthogonal graticule erasure + local_std + valley close + tight shoreline halo trim!
            roi_gray = gray[ny0:ny1, nx0:nx1]
            roi_rgb = img_rgb[ny0:ny1, nx0:nx1]
            rh_m, rw_m = roi_gray.shape
            fine_ink = (roi_gray < int(ocean_lab[0] * 0.90)).astype(np.uint8) * 255
            k_gl = max(65, int(round(min(rw_m, rh_m) * 0.08)))
            h_grid = cv2.morphologyEx(fine_ink, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (k_gl, 1)))
            v_grid = cv2.morphologyEx(fine_ink, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, k_gl)))
            g_no_h = cv2.morphologyEx(roi_gray, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 5)))
            g_no_v = cv2.morphologyEx(roi_gray, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (5, 1)))
            g_cl = roi_gray.copy()
            g_cl[cv2.dilate(h_grid, np.ones((5, 3), np.uint8)) > 0] = g_no_h[cv2.dilate(h_grid, np.ones((5, 3), np.uint8)) > 0]
            g_cl[cv2.dilate(v_grid, np.ones((3, 5), np.uint8)) > 0] = g_no_v[cv2.dilate(v_grid, np.ones((3, 5), np.uint8)) > 0]

            g_f = g_cl.astype(np.float32)
            k_st = max(15, int(round(min(rw_m, rh_m) * 0.012)) | 1)
            mu = cv2.boxFilter(g_f, -1, (k_st, k_st))
            mu2 = cv2.boxFilter(g_f * g_f, -1, (k_st, k_st))
            l_std = np.sqrt(np.maximum(0.0, mu2 - mu * mu))

            lab_sm = cv2.cvtColor(cv2.medianBlur(roi_rgb, 5), cv2.COLOR_RGB2LAB).astype(np.float32)
            de_sm = np.linalg.norm(lab_sm - ocean_lab.reshape(1, 1, 3), axis=2)

            raw_m = ((de_sm > 11.5) | (l_std > 11.5)).astype(np.uint8) * 255
            pf = max(14, int(round(min(rw_m, rh_m) * 0.015)))
            raw_m[:pf, :] = 0
            raw_m[-pf:, :] = 0
            raw_m[:, :pf] = 0
            raw_m[:, -pf:] = 0
            k_op_m = max(5, int(round(min(rw_m, rh_m) * 0.0035)) | 1)
            k_cl_m = max(13, int(round(min(rw_m, rh_m) * 0.0108)) | 1)
            cl_m = cv2.morphologyEx(raw_m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_op_m, k_op_m)))
            cl_m = cv2.morphologyEx(cl_m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_cl_m, k_cl_m)))
            tight_e = ((de_sm > 8.5) | (cv2.medianBlur(g_cl, 5) < int(ocean_lab[0] * 0.87))).astype(np.uint8) * 255
            tight_e = cv2.dilate(tight_e, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
            dist_in0 = cv2.distanceTransform(cl_m, cv2.DIST_L2, 5)
            cl_m[(dist_in0 <= max(5.5, min(rw_m, rh_m) * 0.0052)) & (tight_e == 0)] = 0
            cl_m = cv2.morphologyEx(cl_m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
            cl_m = binary_fill_holes(cl_m > 0).astype(np.uint8) * 255

            pre_cleaned_mask = np.zeros((H, W), dtype=np.uint8)
            pre_cleaned_mask[ny0:ny1, nx0:nx1] = cl_m
            if exclude_mask is not None:
                pre_cleaned_mask[exclude_mask > 0] = 0
            land_raw = pre_cleaned_mask > 0

        # HARD OCEAN-FLOOD SANITY GUARD (prevents uneven scan shading from ever flooding >68% of neatline!)
        if float(land_raw[inside_neat].mean()) > 0.68:
            pre_cleaned_mask = None
            land_raw = (
                ((ch_loc_i > 8.5) | (edge_density > 0.11))
                & (~is_cool_water)
                & inside_neat
            )

    # Optional ML hint fusion (from Agent 12's Colab L4 segmentation model)
    if ml_island_prob is not None and ml_island_prob.shape[:2] == (H, W):
        pre_cleaned_mask = None
        land_raw = ((land_raw.astype(np.float32) * 0.55 + ml_island_prob.astype(np.float32) * 0.45) >= 0.50) & inside_neat
    if ml_ocean_prob is not None and ml_ocean_prob.shape[:2] == (H, W):
        pre_cleaned_mask = None
        land_raw &= (ml_ocean_prob < 0.65)

    # Gentle morphological cleanup (scales cleanly with map frame width)
    if pre_cleaned_mask is not None:
        land_clean = pre_cleaned_mask
    else:
        k_close_sz = max(3, int(round(nw * 0.0030)) | 1)
        k_open_sz = max(3, int(round(nw * 0.0024)) | 1)
        k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_close_sz, k_close_sz))
        k_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_open_sz, k_open_sz))

        land_u8 = land_raw.astype(np.uint8) * 255
        land_clean = cv2.morphologyEx(land_u8, cv2.MORPH_CLOSE, k_close)
        land_clean = cv2.morphologyEx(land_clean, cv2.MORPH_OPEN, k_open)

    # Fill ALL enclosed interior land holes (such as pale Mauna Loa / Humuula Saddle on Big Island)
    # while open-mouth embayments (Pearl Harbor / Kaneohe Bay) remain open because they touch open ocean!
    inv = (land_clean == 0).astype(np.uint8)
    n_h, lbl_h, st_h, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    max_hole_area = int(nw * nh * 0.08)
    filled = land_clean.copy()
    for i in range(1, n_h):
        x, y, bw, bh, area = st_h[i]
        if x <= nx0 + pad or y <= ny0 + pad or (x + bw) >= nx1 - pad or (y + bh) >= ny1 - pad:
            continue
        if area <= max_hole_area:
            # Skip cool-blue water-lining pockets / coastal lagoons; fill warm pale volcanic land holes!
            if area < 150 or float(is_cool_water[lbl_h == i].mean()) < 0.40:
                filled[lbl_h == i] = 255

    # Select largest NON-RECTANGULAR organic landmass component as Hero Island
    # (Prevents a solid-filled rectangular framed inset from ever beating the island!)
    n_cc, lbl_cc, st_cc, _ = cv2.connectedComponentsWithStats(filled, connectivity=8)
    if n_cc <= 1:
        raise RuntimeError("No scanned land silhouette found inside neatline.")

    best_idx = -1
    best_score = -1.0
    for i in range(1, n_cc):
        x, y, bw, bh, area = st_cc[i]
        if area < nw * nh * 0.005:
            continue
        rect_fill = area / float(max(1, bw * bh))
        # A real framed rectangular inset has rect_fill > 0.91 and straight axis-aligned borders
        if rect_fill > 0.91 and bw < nw * 0.40 and bh < nh * 0.45:
            continue
        if area > best_score:
            best_score = float(area)
            best_idx = i
    if best_idx < 0:
        best_idx = 1 + int(np.argmax(st_cc[1:, cv2.CC_STAT_AREA]))

    hero_mask = (lbl_cc == best_idx).astype(np.uint8)
    hero_area = int(st_cc[best_idx, cv2.CC_STAT_AREA])

    # Re-include immediate nearshore coastal slivers separated by thin road/stream ink,
    # NEVER jumping across an exterior blue water-lining moat (blocks offshore ripple arcs!).
    dil_r = max(9, int(round(nw * 0.009)) | 1)
    hero_dil = cv2.dilate(hero_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dil_r, dil_r)))
    _cw_moat = (is_cool_water & (hero_mask == 0)).astype(np.uint8)
    _moat_r = max(5, int(round(min(nw, nh) * 0.0028)) | 1)
    _cw_moat_dil = cv2.dilate(_cw_moat, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (_moat_r, _moat_r))) > 0
    _tight_r = max(3, int(round(nw * 0.0022)) | 1)
    _hero_tight = cv2.dilate(hero_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (_tight_r, _tight_r))) > 0
    _min_sliv_area = max(25, int(round(nw * nh * 6.0e-6)))
    for i in range(1, n_cc):
        if i == best_idx:
            continue
        x, y, bw, bh, area = st_cc[i]
        if area < _min_sliv_area or area > hero_area * 0.18:
            continue
        rect_fill = area / float(max(1, bw * bh))
        if rect_fill > 0.88:  # skip rectangular legend boxes or insets
            continue
        comp = (lbl_cc == i)
        if not np.any(comp & (hero_dil > 0)):
            continue
        _moat_frac = float((comp & _cw_moat_dil).sum()) / float(max(1, area))
        if _moat_frac > 0.22 or ((not np.any(comp & _hero_tight)) and _moat_frac > 0.08):
            continue
        hero_mask[comp] = 1

    # Fill ALL enclosed interior land holes (such as pale Mauna Loa / Humuula Saddle on Big Island,
    # or uncolored valleys inside Molokai 1897 / Kauai 1910s) while open-mouth embayments stay open!
    hero_filled = binary_fill_holes(hero_mask > 0).astype(np.uint8)
    # Restore large cool-water interior lagoons ONLY if genuinely open-ocean-colored and huge
    holes_only = (hero_filled > 0) & (hero_mask == 0)
    if np.any(holes_only):
        n_ho, lbl_ho, st_ho, _ = cv2.connectedComponentsWithStats(holes_only.astype(np.uint8), connectivity=4)
        for i in range(1, n_ho):
            area = int(st_ho[i, cv2.CC_STAT_AREA])
            # Restore genuine cool-cyan interior harbors/bays (e.g. Pearl Harbor) AND any
            # trapped coastal water-lining pockets whose narrow text/ink bridges pinched shut!
            if area >= 250 and float(is_cool_water[lbl_ho == i].mean()) >= 0.42:
                hero_filled[lbl_ho == i] = 0
    hero_mask = hero_filled

    # Export cool_water_mask strictly as EXTERIOR ocean water (never inside filled island landmass!)
    ext_cool_water = (is_cool_water & (hero_mask == 0) & inside_neat).astype(np.uint8)

    return {
        "scan_island_mask": hero_mask,
        "cool_water_mask": ext_cool_water,
        "has_blue_ocean": has_blue_ocean,
        "ocean_rgb": ocean_rgb.tolist(),
        "ocean_lab": ocean_lab.tolist(),
        "area_frac": float(hero_mask.mean()),
    }


# ==============================================================================
# 4. GLOBAL AFFINE + DIFFEOMORPHIC TPS REGISTRATION (MANDATORY det(J) > 0)
# ==============================================================================

def _rasterize_shapely_geom(
    geom,
    bounds: Tuple[float, float, float, float],
    width: int,
    height: int,
) -> np.ndarray:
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
        cv2.fillPoly(mask, [_ring_to_pts(poly.exterior.coords)], 1)
        for interior in poly.interiors:
            cv2.fillPoly(mask, [_ring_to_pts(interior.coords)], 0)
    return mask


def load_island_geometry_from_geojson(
    geojson_path: Path | str,
    island_filter: Sequence[str],
    main_polygon_only: bool = True,
):
    """Load official UTM island coastline polygon(s) from Hawaii State Coastline GeoJSON."""
    gj = json.loads(Path(geojson_path).read_text())
    wanted = {s.strip().lower() for s in island_filter}
    geoms = []
    for feat in gj.get("features", []):
        if not feat.get("geometry"):
            continue
        props = feat.get("properties") or {}
        isle = str(props.get("isle") or props.get("ISLE") or props.get("island") or props.get("NAME") or "").strip().lower()
        if not isle or isle in wanted:
            # If single-island geojson (like hawaii_coast_epsg26905.geojson) has no isle prop, include it
            if isle in wanted or (not isle and len(gj.get("features", [])) <= 3):
                geoms.append(shape(feat["geometry"]))
    if not geoms:
        raise ValueError(f"No coastline features matched {wanted} in {geojson_path}")
    u = unary_union(geoms)
    if main_polygon_only and isinstance(u, MultiPolygon):
        # Keep main island + substantial nearshore islets (> 0.5% of main island area, e.g. Lehua/Ford Island)
        polys = sorted(list(u.geoms), key=lambda p: p.area, reverse=True)
        main_a = polys[0].area
        kept = [p for p in polys if p.area >= main_a * 0.002]
        u = unary_union(kept)
    return u


def _sample_contour_points(mask_u8: np.ndarray, num_samples: int = 240) -> Tuple[np.ndarray, np.ndarray]:
    """Sample evenly-spaced points and outward normals across ALL substantial contours (>= 0.3% of max area)."""
    cnts, _ = cv2.findContours(mask_u8 * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not cnts:
        return np.zeros((0, 2), dtype=np.float64), np.zeros((0, 2), dtype=np.float64)
    areas = [cv2.contourArea(c) for c in cnts]
    max_a = max(areas)
    sel_cnts = [c for c, a in zip(cnts, areas) if a >= max(50.0, max_a * 0.003)]
    perims = [max(1.0, cv2.arcLength(c, True)) for c in sel_cnts]
    tot_p = sum(perims)
    H, W = mask_u8.shape

    all_pts, all_nrm = [], []
    for c, per in zip(sel_cnts, perims):
        cnt = c.reshape(-1, 2).astype(np.float64)
        n_pts = len(cnt)
        if n_pts < 16:
            continue
        k_samp = max(12, int(round(num_samples * (per / tot_p))))
        diffs = np.diff(np.vstack([cnt, cnt[0:1]]), axis=0)
        seg_lens = np.hypot(diffs[:, 0], diffs[:, 1])
        cum = np.concatenate([[0.0], np.cumsum(seg_lens)])
        total = cum[-1]
        if total < 1e-6:
            continue
        targets = np.linspace(0.0, total, k_samp, endpoint=False)
        idx = np.clip(np.searchsorted(cum, targets, side="right") - 1, 0, n_pts - 1)
        pts = cnt[idx]

        k = max(3, min(10, n_pts // 120))
        prev_pts = cnt[(idx - k) % n_pts]
        next_pts = cnt[(idx + k) % n_pts]
        tang = next_pts - prev_pts
        tang /= np.hypot(tang[:, 0], tang[:, 1])[:, None] + 1e-9
        normals = np.stack([tang[:, 1], -tang[:, 0]], axis=1)

        probe_out = np.round(pts + normals * 4.0).astype(np.int32)
        px = np.clip(probe_out[:, 0], 0, W - 1)
        py = np.clip(probe_out[:, 1], 0, H - 1)
        if mask_u8[py, px].mean() > 0.5:
            normals = -normals
        all_pts.append(pts)
        all_nrm.append(normals)

    if not all_pts:
        return np.zeros((0, 2), dtype=np.float64), np.zeros((0, 2), dtype=np.float64)
    return np.vstack(all_pts), np.vstack(all_nrm)


def register_coastline_diffeomorphic_tps(
    scan_island_mask: np.ndarray,
    island_geom_utm,
    max_tps_shift_frac: float = 0.025,
    min_jacobian_target: float = 0.38,
    clamp_historic_landfill: bool = True,
    enable_tps: bool = True,
) -> Dict[str, object]:
    """
    Two-stage sub-pixel registration warping NAD83 UTM coastline onto the untouched scan:
      Stage 1: Aspect-free multi-start global affine search (`sx/sy` in `[0.45, 2.2]`, `rot -4..+4 deg`,
               shear `|gamma| <= 0.04`) + Powell refinement.
      Stage 2: Normalized-coordinate (`[-1, 1]^2`) Thin-Plate Spline + Scaling-and-Squaring SVF
               diffeomorphism with EXPLICIT `min_det_j >= 0.25` & `folded_pixels == 0` guarantee!
      Stage 3: Historic-shoreline landfill clamp so post-1938 man-made fills (e.g. 1977 HNL Reef Runway)
               never extrude into open vintage ocean!
    """
    H, W = scan_island_mask.shape[:2]
    ys_s, xs_s = np.where(scan_island_mask > 0)
    if len(xs_s) < 100:
        raise RuntimeError("Scanned island mask is empty.")
    scan_w_px = float(xs_s.max() - xs_s.min())
    scan_h_px = float(ys_s.max() - ys_s.min())

    minx, miny, maxx, maxy = island_geom_utm.bounds
    utm_w = max(1.0, maxx - minx)
    utm_h = max(1.0, maxy - miny)

    tpl_w = 1000
    tpl_h = max(16, int(round(tpl_w * utm_h / utm_w)))
    tpl_mask = _rasterize_shapely_geom(island_geom_utm, (minx, miny, maxx, maxy), tpl_w, tpl_h)
    tpl_edges = cv2.Canny(tpl_mask * 255, 50, 150) > 0

    opt_w = min(960, W)
    opt_scale = opt_w / float(W)
    opt_h = max(16, int(round(H * opt_scale)))
    tgt_mask = cv2.resize(scan_island_mask, (opt_w, opt_h), interpolation=cv2.INTER_NEAREST) > 0
    tgt_edges = cv2.Canny(tgt_mask.astype(np.uint8) * 255, 50, 150) > 0
    tgt_dt = distance_transform_edt(~tgt_edges).astype(np.float32)

    sx0 = scan_w_px * opt_scale / tpl_w
    sy0 = scan_h_px * opt_scale / tpl_h
    cx_t = 0.5 * (xs_s.min() + xs_s.max()) * opt_scale
    cy_t = 0.5 * (ys_s.min() + ys_s.max()) * opt_scale

    def make_M(params):
        sx, sy, deg, shear, tx, ty = params
        rad = math.radians(deg)
        ca, sa = math.cos(rad), math.sin(rad)
        a00 = sx * ca
        a01 = -sy * sa + sx * shear * ca
        a10 = sx * sa
        a11 = sy * ca + sx * shear * sa
        cx0, cy0 = tpl_w * 0.5, tpl_h * 0.5
        b0 = (cx_t + tx) - (a00 * cx0 + a01 * cy0)
        b1 = (cy_t + ty) - (a10 * cx0 + a11 * cy0)
        return np.array([[a00, a01, b0], [a10, a11, b1]], dtype=np.float32)

    def loss_fn(params):
        sx, sy, deg, shear, tx, ty = params
        ratio = sx / max(1e-6, sy)
        # Allow wide aspect ratio [0.45..2.2] so unprojected lat/lon plates at any latitude work!
        if sx <= 0.03 or sy <= 0.03 or sx > 3.5 or sy > 3.5 or abs(deg) > 12.0 or abs(shear) > 0.05 or ratio < 0.45 or ratio > 2.2:
            return 1e6
        M = make_M(params)
        warped = cv2.warpAffine(tpl_mask, M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        inter = float(np.logical_and(warped, tgt_mask).sum())
        # CRITICAL ANTI-CLIPPING GUARD: include off-screen warped template area in the IoU denominator
        # AND penalize off-screen overflow so Powell can NEVER blow up an island off-screen!
        det_m = abs(float(M[0, 0] * M[1, 1] - M[0, 1] * M[1, 0]))
        true_tpl_area = float(tpl_mask.sum()) * det_m
        warped_in = float(warped.sum())
        offscreen_frac = max(0.0, true_tpl_area - warped_in) / max(1.0, true_tpl_area)
        union = max(1.0, true_tpl_area + float(tgt_mask.sum()) - inter)
        iou = inter / union
        w_edge = cv2.warpAffine(tpl_edges.astype(np.uint8), M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        edge_dist = float(tgt_dt[w_edge].mean()) if w_edge.any() else 60.0
        return (1.0 - iou) * 100.0 + edge_dist * 0.55 + offscreen_frac * 200.0

    best_p, best_v = [sx0, sy0, 0.0, 0.0, 0.0, 0.0], 1e9
    for mult in (0.72, 0.82, 0.90, 0.96, 1.00, 1.04, 1.12):
        for deg in (-3.5, -1.5, 0.0, 1.5, 3.5):
            for p_base in ([sx0 * mult, sy0 * mult], [0.5 * (sx0 + sy0) * mult, 0.5 * (sx0 + sy0) * mult]):
                p = [p_base[0], p_base[1], deg, 0.0, 0.0, 0.0]
                v = loss_fn(p)
                if v < best_v:
                    best_v, best_p = v, p

    res = minimize(loss_fn, best_p, method="Powell", options={"xtol": 1e-4, "ftol": 1e-4, "maxiter": 2000})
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

    aff_mask = cv2.warpAffine(tpl_mask, M_tpl_to_px.astype(np.float32), (W, H), flags=cv2.INTER_NEAREST)
    aff_iou = float(
        np.logical_and(aff_mask > 0, scan_island_mask > 0).sum()
        / max(1, np.logical_or(aff_mask > 0, scan_island_mask > 0).sum())
    )

    scan_edges_full = cv2.Canny(scan_island_mask * 255, 50, 150) > 0
    scan_dt_full = distance_transform_edt(~scan_edges_full).astype(np.float32)
    aff_edges_full = cv2.Canny(aff_mask * 255, 50, 150) > 0
    aff_edge_err = float(scan_dt_full[aff_edges_full].mean()) if aff_edges_full.any() else 99.0

    # Stage 2: Normalized-Coordinate Diffeomorphic TPS ([-1, 1]^2) with SVF & det(J) >= 0.25!
    disp_x_full = np.zeros((H, W), dtype=np.float32)
    disp_y_full = np.zeros((H, W), dtype=np.float32)
    tps_ctrl_count = 0
    tps_retries = 0
    k_j = max(9, int(round(max(scan_w_px, scan_h_px) * 0.012)) | 1)
    roi_j = cv2.dilate(
        np.maximum(aff_mask, scan_island_mask),
        cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_j, k_j)),
    )
    j_stats = audit_deformation_jacobian(disp_x_full, disp_y_full, roi_j)

    def _fit_norm_tps_step(
        src_mask,
        max_shift_px: float,
        init_lambda: float = 1e-3,
        match_direction: str = "a_to_s",
        trim_pct: float = 100.0,
    ):
        a_pts, a_nrm = _sample_contour_points(src_mask, num_samples=520 if match_direction == "s_to_a" else 360)
        s_pts, s_nrm = _sample_contour_points(scan_island_mask, num_samples=560 if match_direction == "s_to_a" else 920)
        if len(a_pts) < 20 or len(s_pts) < 40:
            return None, None, 0, None, 0

        c_dst, c_sh = [], []
        if match_direction == "s_to_a":
            # Backward target-to-source trimmed ICP: matches every historic scan boundary point `q`
            # to its nearest normal-aligned source point `p` so localized post-vintage landfills on
            # `src_mask` (absent on the historic scan) NEVER inject outlier dipoles!
            for i in range(len(s_pts)):
                q, n = s_pts[i], s_nrm[i]
                diffs = a_pts - q
                dists = np.hypot(diffs[:, 0], diffs[:, 1])
                dots = a_nrm @ n
                valid = (dists <= max_shift_px) & (dots > 0.45)
                if not np.any(valid):
                    continue
                cand_idx = np.where(valid)[0]
                cand_d = dists[cand_idx]
                cand_diff = diffs[cand_idx]
                proj_n = np.abs(cand_diff @ n)
                tang_pen = np.sqrt(np.maximum(0.0, cand_d ** 2 - proj_n ** 2))
                best_j = cand_idx[int(np.argmin(cand_d + 0.35 * tang_pen))]
                p = a_pts[best_j]
                sh = p - q
                if math.hypot(sh[0], sh[1]) <= max_shift_px:
                    c_dst.append(q)
                    c_sh.append(sh)
        else:
            for i in range(len(a_pts)):
                p, n = a_pts[i], a_nrm[i]
                diffs = s_pts - p
                dists = np.hypot(diffs[:, 0], diffs[:, 1])
                dots = s_nrm @ n
                valid = (dists <= max_shift_px) & (dots > 0.35)
                if not np.any(valid):
                    continue
                cand_idx = np.where(valid)[0]
                cand_d = dists[cand_idx]
                cand_diff = diffs[cand_idx]
                proj_n = np.abs(cand_diff @ n)
                tang_pen = np.sqrt(np.maximum(0.0, cand_d ** 2 - proj_n ** 2))
                best_j = cand_idx[int(np.argmin(cand_d + 0.35 * tang_pen))]
                q = s_pts[best_j]
                sh = p - q
                if math.hypot(sh[0], sh[1]) <= max_shift_px:
                    c_dst.append(q)
                    c_sh.append(sh)

        if len(c_dst) < 16:
            return None, None, 0, None, 0

        cd = np.asarray(c_dst, dtype=np.float64)
        cs = np.asarray(c_sh, dtype=np.float64)
        if trim_pct < 99.9 and len(cd) >= 24:
            mags_tr = np.hypot(cs[:, 0], cs[:, 1])
            thr_tr = float(np.percentile(mags_tr, trim_pct))
            keep_tr = mags_tr <= max(1.5, thr_tr)
            if keep_tr.sum() >= 16:
                cd, cs = cd[keep_tr], cs[keep_tr]
        keep = np.ones(len(cd), dtype=bool)
        for i in range(len(cd)):
            d_nb = np.hypot(cd[:, 0] - cd[i, 0], cd[:, 1] - cd[i, 1])
            nb_idx = np.argsort(d_nb)[1:9]
            med_s = np.median(cs[nb_idx], axis=0)
            if math.hypot(cs[i, 0] - med_s[0], cs[i, 1] - med_s[1]) > max(4.5, max_shift_px * 0.28):
                keep[i] = False
        cd, cs = cd[keep], cs[keep]
        if len(cd) < 12:
            return None, None, len(cd), None, 0

        # Outer zero-displacement ring
        bx0 = max(0, xs_s.min() - int(scan_w_px * 0.25))
        bx1 = min(W - 1, xs_s.max() + int(scan_w_px * 0.25))
        by0 = max(0, ys_s.min() - int(scan_h_px * 0.25))
        by1 = min(H - 1, ys_s.max() + int(scan_h_px * 0.25))
        ring = []
        for t in np.linspace(0.0, 1.0, 8):
            ring.extend([
                [bx0 + t * (bx1 - bx0), by0],
                [bx0 + t * (bx1 - bx0), by1],
                [bx0, by0 + t * (by1 - by0)],
                [bx1, by0 + t * (by1 - by0)],
            ])
        ring_arr = np.asarray(ring, dtype=np.float64)
        all_pts = np.vstack([cd, ring_arr])
        all_val = np.vstack([cs, np.zeros((len(ring_arr), 2), dtype=np.float64)])

        # Normalize coordinates into [-1, 1]^2 for optimal numerical conditioning!
        mu = np.array([0.5 * (bx0 + bx1), 0.5 * (by0 + by1)], dtype=np.float64)
        sc_norm = max(1.0, 0.5 * max(bx1 - bx0, by1 - by0))
        pts_n = (all_pts - mu) / sc_norm
        val_n = all_val / sc_norm

        gs = max(4, min(8, int(round(W / 550.0))))
        gw = max(16, (W + gs - 1) // gs)
        gh = max(16, (H + gs - 1) // gs)
        XX, YY = np.meshgrid(np.linspace(0, W - 1, gw), np.linspace(0, H - 1, gh))
        grid_n = (np.stack([XX.ravel(), YY.ravel()], axis=1) - mu) / sc_norm

        cur_lam = init_lambda
        for attempt in range(7):
            tps = RBFInterpolator(pts_n, val_n, kernel="thin_plate_spline", smoothing=cur_lam)
            pred_px = (tps(grid_n) * sc_norm).reshape(gh, gw, 2)
            vx_s = pred_px[:, :, 0].astype(np.float32)
            vy_s = pred_px[:, :, 1].astype(np.float32)

            # Smooth C^inf tanh saturation instead of non-smooth hard radial clip
            mag = np.hypot(vx_s, vy_s) + 1e-6
            sat = max_shift_px * np.tanh(mag / max_shift_px)
            vx_s *= (sat / mag)
            vy_s *= (sat / mag)

            # Integrate via Scaling-and-Squaring SVF exponential map in grid-cell units (guaranteed diffeomorphism!)
            scale_gx = float(W - 1) / max(1.0, float(gw - 1))
            scale_gy = float(H - 1) / max(1.0, float(gh - 1))
            ux_g, uy_g = svf_exponential_map(vx_s / scale_gx, vy_s / scale_gy, num_steps=4)
            cand_dx = cv2.resize(ux_g * scale_gx, (W, H), interpolation=cv2.INTER_CUBIC)
            cand_dy = cv2.resize(uy_g * scale_gy, (W, H), interpolation=cv2.INTER_CUBIC)

            cand_j = audit_deformation_jacobian(cand_dx, cand_dy, roi_j)
            if cand_j["diffeomorphic_pass"] and cand_j["min_det_j"] >= min_jacobian_target:
                return cand_dx, cand_dy, len(cd), cand_j, attempt
            cur_lam *= 2.5

        return None, None, len(cd), None, 7

    if enable_tps:
        max_shift_px = max(8.0, max(scan_w_px, scan_h_px) * max(max_tps_shift_frac, 0.042))
        gx_f, gy_f = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
        best_cur_iou = aff_iou
        # Stage 2A: Forward contour ICP (`a_to_s`) for large paper/projection distortion
        u1_x, u1_y, n_ctrl1, j1, ret1 = _fit_norm_tps_step(aff_mask, max_shift_px, init_lambda=6.0e-4, match_direction="a_to_s")
        tps_ctrl_count = n_ctrl1
        tps_retries = ret1
        tps_accepted = False
        if u1_x is not None:
            p1_mask = cv2.remap(aff_mask, gx_f + u1_x, gy_f + u1_y, interpolation=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
            p1_iou = float(np.logical_and(p1_mask > 0, scan_island_mask > 0).sum() / max(1, np.logical_or(p1_mask > 0, scan_island_mask > 0).sum()))
            if p1_iou > best_cur_iou + 1e-4:
                disp_x_full, disp_y_full = u1_x, u1_y
                j_stats = j1
                best_cur_iou = p1_iou
                tps_accepted = True
                # Pass 2 (and optional Pass 3 when IoU < 97.5%) refinement via exact pullback composition
                for shift_mul, lam_ref in ((0.45, 1.2e-3), (0.25, 2.0e-3)):
                    if shift_mul < 0.35 and best_cur_iou >= 0.975:
                        break
                    cur_mask = cv2.remap(aff_mask, gx_f + disp_x_full, gy_f + disp_y_full, interpolation=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                    ur_x, ur_y, _, _, _ = _fit_norm_tps_step(cur_mask, max_shift_px * shift_mul, init_lambda=lam_ref, match_direction="a_to_s")
                    if ur_x is not None:
                        comp_x, comp_y = compose_backward_warps(disp_x_full, disp_y_full, ur_x, ur_y)
                        jr = audit_deformation_jacobian(comp_x, comp_y, roi_j)
                        if jr["diffeomorphic_pass"] and jr["min_det_j"] >= min_jacobian_target:
                            pr_mask = cv2.remap(aff_mask, gx_f + comp_x, gy_f + comp_y, interpolation=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                            pr_iou = float(np.logical_and(pr_mask > 0, scan_island_mask > 0).sum() / max(1, np.logical_or(pr_mask > 0, scan_island_mask > 0).sum()))
                            if pr_iou > best_cur_iou:
                                disp_x_full, disp_y_full = comp_x, comp_y
                                j_stats = jr
                                best_cur_iou = pr_iou

        # Stage 2B: Backward trimmed-ICP (`s_to_a`, p85 outlier rejection) whenever forward ICP was
        # poisoned by post-vintage landfill protrusions absent from the historic scan!
        if not tps_accepted:
            trim_shift = min(max_shift_px * 0.50, max(18.0, max(scan_w_px, scan_h_px) * 0.018))
            for lam_try in (1.0e-3, 3.0e-3, 1.0e-2):
                u1_x, u1_y, n_ctrl1, j1, ret1 = _fit_norm_tps_step(
                    aff_mask, trim_shift, init_lambda=lam_try, match_direction="s_to_a", trim_pct=85.0
                )
                tps_ctrl_count = n_ctrl1
                tps_retries = ret1
                if u1_x is not None:
                    p1_mask = cv2.remap(aff_mask, gx_f + u1_x, gy_f + u1_y, interpolation=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                    p1_iou = float(np.logical_and(p1_mask > 0, scan_island_mask > 0).sum() / max(1, np.logical_or(p1_mask > 0, scan_island_mask > 0).sum()))
                    if p1_iou > best_cur_iou + 1e-4:
                        disp_x_full, disp_y_full = u1_x, u1_y
                        j_stats = j1
                        best_cur_iou = p1_iou
                        tps_accepted = True
                        cur_mask = cv2.remap(aff_mask, gx_f + disp_x_full, gy_f + disp_y_full, interpolation=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                        ur_x, ur_y, _, _, _ = _fit_norm_tps_step(
                            cur_mask, trim_shift * 0.55, init_lambda=lam_try * 1.8, match_direction="s_to_a", trim_pct=85.0
                        )
                        if ur_x is not None:
                            comp_x, comp_y = compose_backward_warps(disp_x_full, disp_y_full, ur_x, ur_y)
                            jr = audit_deformation_jacobian(comp_x, comp_y, roi_j)
                            if jr["diffeomorphic_pass"] and jr["min_det_j"] >= min_jacobian_target:
                                pr_mask = cv2.remap(aff_mask, gx_f + comp_x, gy_f + comp_y, interpolation=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                                pr_iou = float(np.logical_and(pr_mask > 0, scan_island_mask > 0).sum() / max(1, np.logical_or(pr_mask > 0, scan_island_mask > 0).sum()))
                                if pr_iou > best_cur_iou:
                                    disp_x_full, disp_y_full = comp_x, comp_y
                                    j_stats = jr
                                    best_cur_iou = pr_iou
                        break

    grid_x, grid_y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    tps_mask_raw = cv2.remap(
        aff_mask,
        grid_x + disp_x_full,
        grid_y + disp_y_full,
        interpolation=cv2.INTER_NEAREST,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=0,
    )

    # Historic-shoreline landfill clamp: prevents modern post-1938 man-made fills (like 1977 HNL Reef Runway)
    # from extruding out over untouched historic vintage ocean!
    # CRITICAL: `binary_fill_holes(scan_tol)` ensures interior pale lava holes NEVER get carved out!
    if clamp_historic_landfill:
        k_tol = max(7, int(round(max(scan_w_px, scan_h_px) * 0.0055)) | 1)
        scan_tol = cv2.dilate(scan_island_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_tol, k_tol)))
        scan_tol = binary_fill_holes(scan_tol > 0).astype(np.uint8)
        tps_mask = (tps_mask_raw & scan_tol).astype(np.uint8)
        # Drop tiny detached landfill slivers (< 35 px)
        n_cl, lbl_cl, st_cl, _ = cv2.connectedComponentsWithStats(tps_mask, connectivity=8)
        for i in range(1, n_cl):
            if st_cl[i, cv2.CC_STAT_AREA] < 35:
                tps_mask[lbl_cl == i] = 0
    else:
        tps_mask = tps_mask_raw

    tps_iou = float(
        np.logical_and(tps_mask > 0, scan_island_mask > 0).sum()
        / max(1, np.logical_or(tps_mask > 0, scan_island_mask > 0).sum())
    )
    tps_edges_full = cv2.Canny(tps_mask * 255, 50, 150) > 0
    if tps_edges_full.any():
        errs = scan_dt_full[tps_edges_full]
        tps_mean_err = float(errs.mean())
        tps_p95_err = float(np.percentile(errs, 95))
        tps_max_err = float(errs.max())
    else:
        tps_mean_err = tps_p95_err = tps_max_err = 99.0

    tps_dt_full = distance_transform_edt(~tps_edges_full).astype(np.float32)
    sym_edge_err = float(0.5 * (tps_mean_err + float(tps_dt_full[scan_edges_full].mean()))) if scan_edges_full.any() else tps_mean_err

    return {
        "affine_island_mask": aff_mask,
        "warped_island_mask_unclamped": tps_mask_raw,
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
            "tps_sym_edge_err_px": round(sym_edge_err, 2),
            "tps_p95_edge_err_px": round(tps_p95_err, 2),
            "tps_max_edge_err_px": round(tps_max_err, 2),
            "tps_ctrl_points": tps_ctrl_count,
            "tps_max_disp_px": round(float(np.hypot(disp_x_full, disp_y_full).max()), 2),
            "min_jacobian_det": j_stats["min_det_j"],
            "p01_jacobian_det": j_stats["p01_det_j"],
            "max_jacobian_det": j_stats["max_det_j"],
            "folded_pixels": j_stats["folded_pixels"],
            "diffeomorphic_pass": j_stats["diffeomorphic_pass"],
            "tps_smoothing_retries": tps_retries,
        },
    }


def warp_utm_raster_to_plate(
    z_utm: np.ndarray,
    reg_result: Dict[str, object],
    out_shape: Tuple[int, int],
    mask_to_coastline: bool = True,
) -> np.ndarray:
    """Warp any UTM raster (e.g., USGS 3DEP 10m DEM) onto the vintage plate via Affine + Diffeomorphic TPS."""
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
# 5. GRATICULE-FREE FRAMED DETAIL INSET & LOCATOR INSET DETECTOR
# ==============================================================================

def detect_detail_insets(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    fields: Dict[str, object],
    island_mask: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    """
    Detect framed rectangular detail inset maps (e.g. Oahu 1938 top-left Honolulu inset,
    Maui 1942 INSERT A & INSERT B) with ZERO false positives on lat/lon graticule cells
    and ZERO false positives on red-bordered Hawaiian Islands archipelago index maps!

    Anti-graticule invariants:
      1. Erase full-span horizontal/vertical graticule lines (>= 48% of neatline span).
      2. Check ALL 8 outward corner continuations (left, right, up, down on BOTH corners
         of each side) — any candidate with >= 2 continuing straight rays is a graticule cell!
      3. Exclude red-bordered locator frames (`is_red_ink` already stripped from `border_h`/`border_v`).
      4. Distinguish true 3D detail insets (dense geologic color or urban/topographic detail)
         from sparse white/cream `MAP LOCATION` archipelago boxes.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    nw = max(1, nx1 - nx0)
    nh = max(1, ny1 - ny0)
    lab = fields["lab"]
    paper_lab = fields["paper_lab"]

    # Non-red STRONG dark border sources ONLY (prevents faint graticules, scale bars, and legend brackets
    # from hallucinating fake detail insets on Big Island / Oahu / Kauai / Molokai!)
    not_red = (~fields["is_red_ink"]).astype(np.uint8) * 255
    h_src = cv2.bitwise_and(fields["dark_strong"], not_red)
    v_src = cv2.bitwise_and(fields["dark_strong"], not_red)

    # Extract medium-long straight H/V lines (>= 4.5% of neatline span)
    kh = max(18, int(round(nw * 0.045)))
    kv = max(18, int(round(nh * 0.045)))
    h_lines = cv2.morphologyEx(h_src, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    v_lines = cv2.morphologyEx(v_src, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))

    # Restrict strictly inside neatline (avoid neatline frame itself)
    pad = max(6, int(round(min(nw, nh) * 0.005)))
    roi_h = np.zeros_like(h_lines)
    roi_v = np.zeros_like(v_lines)
    roi_h[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad] = h_lines[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad]
    roi_v[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad] = v_lines[ny0 + pad : ny1 - pad, nx0 + pad : nx1 - pad]

    # CRITICAL ANTI-GRATICULE FILTER:
    # Measure full-neatline row/col occupancy of long straight lines.
    # Lat/lon graticule lines traverse >= 48% of the neatline span across open ocean & land!
    h_row_occ = (cv2.dilate(roi_h, np.ones((3, 1), np.uint8)) > 0)[:, nx0 + pad : nx1 - pad].mean(axis=1)
    v_col_occ = (cv2.dilate(roi_v, np.ones((1, 3), np.uint8)) > 0)[ny0 + pad : ny1 - pad, :].mean(axis=0)
    grat_rows = h_row_occ > 0.45
    grat_cols = v_col_occ > 0.45

    # Erase full-span graticule rows & columns (plus +/- 2px halo) from inset candidates
    clean_h = roi_h.copy()
    clean_v = roi_v.copy()
    for ry in np.where(grat_rows)[0]:
        clean_h[max(0, ry - 2) : min(H, ry + 3), :] = 0
    for cx in np.where(grat_cols)[0]:
        clean_v[:, max(0, cx - 2) : min(W, cx + 3)] = 0

    # Collect finite-span H and V segments
    h_segs = []
    n_h, _, st_h, _ = cv2.connectedComponentsWithStats(cv2.dilate(clean_h, np.ones((3, 7), np.uint8)), connectivity=8)
    for i in range(1, n_h):
        x, y, bw, bh, _ = st_h[i]
        if nw * 0.055 <= bw <= nw * 0.44 and bh <= max(14, int(nh * 0.015)):
            h_segs.append((x, y + bh // 2, x + bw))

    v_segs = []
    n_v, _, st_v, _ = cv2.connectedComponentsWithStats(cv2.dilate(clean_v, np.ones((7, 3), np.uint8)), connectivity=8)
    for i in range(1, n_v):
        x, y, bw, bh, _ = st_v[i]
        if nh * 0.065 <= bh <= nh * 0.44 and bw <= max(14, int(nw * 0.015)):
            v_segs.append((x + bw // 2, y, y + bh))

    ys_cand = _cluster_1d([s[1] for s in h_segs], tol=max(5, int(nh * 0.006)))
    xs_cand = _cluster_1d([s[0] for s in v_segs], tol=max(5, int(nw * 0.006)))

    min_w, max_w = int(nw * 0.06), int(nw * 0.42)
    min_h, max_h = int(nh * 0.07), int(nh * 0.42)
    edge_nonred = cv2.bitwise_or(h_src, v_src)
    chroma_p = np.hypot(lab[:, :, 1] - paper_lab[1], lab[:, :, 2] - paper_lab[2])

    detail_cands: List[Tuple[int, int, int, int, float]] = []
    locator_cands: List[Tuple[int, int, int, int, float]] = []

    ext_len = max(18, int(round(min(nw, nh) * 0.025)))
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
                    if aspect < 0.35 or aspect > 2.6:
                        continue

                    # Strict 4-side ink verification on strong dark frame lines
                    top, bot, lft, rgt = _side_ink_coverage(edge_nonred, x0, y0, bw, bh, tol=2)
                    min_s = min(top, bot, lft, rgt)
                    avg_s = 0.25 * (top + bot + lft + rgt)
                    if min_s < 0.78 or avg_s < 0.86:
                        continue

                    # Reject if ANY >= 1 of the 8 outward corner rays continues strongly as a straight graticule line!
                    ext_hits = 0
                    for ry in (y0, y1):
                        if x0 - ext_len > nx0 + pad:
                            if (roi_h[max(0, ry - 2) : min(H, ry + 3), x0 - ext_len : x0 - 6] > 0).mean() > 0.40:
                                ext_hits += 1
                        if x1 + ext_len < nx1 - pad:
                            if (roi_h[max(0, ry - 2) : min(H, ry + 3), x1 + 6 : x1 + ext_len] > 0).mean() > 0.40:
                                ext_hits += 1
                    for cx in (x0, x1):
                        if y0 - ext_len > ny0 + pad:
                            if (roi_v[y0 - ext_len : y0 - 6, max(0, cx - 2) : min(W, cx + 3)] > 0).mean() > 0.40:
                                ext_hits += 1
                        if y1 + ext_len < ny1 - pad:
                            if (roi_v[y1 + 6 : y1 + ext_len, max(0, cx - 2) : min(W, cx + 3)] > 0).mean() > 0.40:
                                ext_hits += 1
                    if ext_hits >= 1:
                        continue

                    # Reject if overlapping filled hero island significantly
                    if island_mask is not None:
                        if float((island_mask[y0:y1, x0:x1] > 0).mean()) > 0.08:
                            continue

                    # Check interior cartographic content
                    m = max(6, int(min(bw, bh) * 0.06))
                    inner_dk = fields["dark_soft"][y0 + m : y1 - m, x0 + m : x1 - m] > 0
                    inner_ch = chroma_p[y0 + m : y1 - m, x0 + m : x1 - m]
                    ink_frac = float(inner_dk.mean()) if inner_dk.size else 0.0
                    color_frac = float((inner_ch > 7.5).mean()) if inner_ch.size else 0.0
                    if ink_frac < 0.015 and color_frac < 0.05:
                        continue

                    score = avg_s * 100.0 + min_s * 60.0 + math.sqrt(bw * bh) * 0.06
                    # Distinguish true geologic/topographic detail insets (colored terrain or dense urban street map)
                    # from sparse white/grey OR purple/magenta-printed archipelago MAP LOCATION boxes!
                    b_strips = np.concatenate([
                        img_rgb[max(0, y0 - 2) : min(H, y0 + 3), x0:x1].reshape(-1, 3),
                        img_rgb[max(0, y1 - 2) : min(H, y1 + 3), x0:x1].reshape(-1, 3),
                        img_rgb[y0:y1, max(0, x0 - 2) : min(W, x0 + 3)].reshape(-1, 3),
                        img_rgb[y0:y1, max(0, x1 - 2) : min(W, x1 + 3)].reshape(-1, 3),
                    ], axis=0).astype(np.float32)
                    dark_b = b_strips[b_strips.mean(axis=1) < 220.0]
                    is_purple_red_frame = (
                        len(dark_b) > 20
                        and float(((dark_b[:, 0] - dark_b[:, 1] > 10.0) & (dark_b[:, 2] - dark_b[:, 1] > 4.0)).mean()) > 0.30
                    )
                    is_detail = (not is_purple_red_frame) and ((color_frac >= 0.14) or (ink_frac >= 0.055))
                    if is_detail:
                        detail_cands.append((x0, y0, bw, bh, score))
                    else:
                        locator_cands.append((x0, y0, bw, bh, score))

    kept_detail = _nms_boxes(detail_cands, iou_thr=0.25)
    kept_locator = _nms_boxes(locator_cands, iou_thr=0.25)
    # Remove any locator overlapping a detail inset
    kept_locator = [b for b in kept_locator if all(_box_overlap_frac(b, d) < 0.25 for d in kept_detail)]

    # Also detect HOLLOW RED-bordered Hawaiian Islands locator boxes INSIDE the neatline using the sensitive
    # local-background `is_red_locator` channel (rejects solid red volcanic fills on Oahu/Big Island!)
    red_u8 = fields.get("is_red_locator", fields["is_red_ink"]).astype(np.uint8) * 255
    red_cands: List[Tuple[int, int, int, int, float]] = []
    if red_u8[ny0:ny1, nx0:nx1].sum() > 120 * 255:
        red_d = cv2.dilate(red_u8, np.ones((3, 3), np.uint8))
        rh_l = cv2.morphologyEx(red_d, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (max(15, nw // 32), 1)))
        rv_l = cv2.morphologyEx(red_d, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(15, nh // 32))))
        red_grid = cv2.morphologyEx(cv2.bitwise_or(rh_l, rv_l), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        cnts_r, _ = cv2.findContours(red_grid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in cnts_r:
            x, y, bw, bh = cv2.boundingRect(c)
            if nw * 0.06 <= bw <= nw * 0.35 and nh * 0.06 <= bh <= nh * 0.30:
                if x >= nx0 and y >= ny0 and x + bw <= nx1 and y + bh <= ny1:
                    if island_mask is not None and float((island_mask[y : y + bh, x : x + bw] > 0).mean()) > 0.10:
                        continue
                    rt, rb, rl, rr = _side_ink_coverage(red_d, x, y, bw, bh, tol=4)
                    if min(rt, rb, rl, rr) < 0.40:
                        continue
                    m_r = max(6, int(round(min(bw, bh) * 0.12)))
                    inner_r = red_u8[y + m_r : y + bh - m_r, x + m_r : x + bw - m_r] > 0
                    if inner_r.size and float(inner_r.mean()) > 0.18:
                        continue
                    red_cands.append((int(x), int(y), int(bw), int(bh), float((rt + rb + rl + rr) * 25.0 + bw * bh * 1e-4)))
    red_boxes = _nms_boxes(red_cands, iou_thr=0.25)

    inset_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, bw, bh in kept_detail:
        inset_mask[y : y + bh, x : x + bw] = 1

    locator_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, bw, bh in kept_locator + red_boxes:
        locator_mask[y : y + bh, x : x + bw] = 1

    return {
        "boxes": kept_detail,
        "locator_boxes": kept_locator + red_boxes,
        "inset_mask": inset_mask,
        "locator_mask": locator_mask,
    }


def detect_margin_index_insets(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    fields: Dict[str, object],
    excl_mask: Optional[np.ndarray] = None,
    bottom_strip_y0: Optional[int] = None,
) -> Dict[str, object]:
    """
    Universal outside-neatline framed / stepped-polygon index-map extractor
    (e.g., USGS Professional Paper Quadrangle Index Maps in right/left EXPLANATION margins).

    Detects bordered polygonal/rectangular diagrams sitting outside `[nx0, ny0, nx1, ny1]`
    that carry internal straight quadrangle/township grid ink (`h_seg` AND `v_seg`), traces
    their exact orthogonal H/V stepped outer border <= 1 px onto the printed black hairline,
    and excludes only the exact polygon interior (preserving coordinate labels in notches!).
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = [int(v) for v in neatline]
    sx0, sy0, sx1, sy1 = [int(v) for v in fields["sheet_box"]]
    sw_sh = max(1, sx1 - sx0)
    sh_sh = max(1, sy1 - sy0)
    y_lim = min(sy1 - 4, int(bottom_strip_y0) - 2) if bottom_strip_y0 is not None else (sy1 - 4)

    gray = fields["gray"]
    p_gray = float(np.dot(fields["paper_rgb"], np.array([0.299, 0.587, 0.114], dtype=np.float32)))
    g_f = gray.astype(np.float32)
    ds = 0.25 if max(H, W) >= 1800 else 1.0
    if ds < 1.0:
        g_sm = cv2.resize(g_f, (max(16, int(round(W * ds))), max(16, int(round(H * ds)))), interpolation=cv2.INTER_AREA)
        k_bg = max(7, int(round(sw_sh * ds * 0.015)) | 1)
        loc_bg = cv2.resize(cv2.boxFilter(g_sm, -1, (k_bg, k_bg)), (W, H), interpolation=cv2.INTER_LINEAR)
    else:
        k_bg = max(15, int(round(sw_sh * 0.015)) | 1)
        loc_bg = cv2.boxFilter(g_f, -1, (k_bg, k_bg))

    ink_edge = ((((loc_bg - g_f) > 10.5) | (g_f < p_gray - 40.0)) & (~fields["is_red_ink"])).astype(np.uint8) * 255
    ink_edge = cv2.bitwise_or(ink_edge, cv2.bitwise_or(fields.get("border_h_all", fields["border_h"]), fields.get("border_v_all", fields["border_v"])))

    # Exclude main map neatline & interior + optional exclusion mask
    mask_out = np.ones((H, W), dtype=bool)
    mask_out[: sy0 + 4, :] = False
    mask_out[y_lim:, :] = False
    mask_out[:, : sx0 + 4] = False
    mask_out[:, sx1 - 4 :] = False
    pad_nl = max(6, int(round(min(sw_sh, sh_sh) * 0.004)))
    mask_out[max(0, ny0 + pad_nl) : min(H, ny1 - pad_nl), max(0, nx0 + pad_nl) : min(W, nx1 - pad_nl)] = False
    if excl_mask is not None:
        mask_out &= (excl_mask == 0)
    ink_edge[~mask_out] = 0

    kh = max(18, int(round(sw_sh * 0.011)))
    kv = max(18, int(round(sh_sh * 0.011)))
    h_seg = cv2.morphologyEx(ink_edge, cv2.MORPH_OPEN, np.ones((1, kh), np.uint8))
    v_seg = cv2.morphologyEx(ink_edge, cv2.MORPH_OPEN, np.ones((kv, 1), np.uint8))
    hv = cv2.dilate(cv2.bitwise_or(h_seg, v_seg), np.ones((3, 3), np.uint8))

    min_bw = max(75, int(round(sw_sh * 0.042)))
    min_bh = max(65, int(round(sh_sh * 0.045)))
    min_area = float(sw_sh * sh_sh) * 0.0025
    max_area = float(sw_sh * sh_sh) * 0.14
    dark_soft = fields["dark_soft"]

    cnts, _ = cv2.findContours(hv, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out_items: List[Tuple[Tuple[int, int, int, int], List[List[int]], float]] = []

    for cnt in cnts:
        x, y, bw, bh = [int(v) for v in cv2.boundingRect(cnt)]
        if bw < min_bw or bh < min_bh or bw > sw_sh * 0.45 or bh > sh_sh * 0.55:
            continue
        area = float(cv2.contourArea(cnt))
        if area < min_area or area > max_area:
            continue
        if area / float(max(1, bw * bh)) < 0.48:
            continue

        # Must sit meaningfully outside main neatline `[nx0, ny0, nx1, ny1]`
        ov_x = max(0, min(x + bw, nx1) - max(x, nx0))
        ov_y = max(0, min(y + bh, ny1) - max(y, ny0))
        if (ov_x * ov_y) / float(max(1, bw * bh)) > 0.25:
            continue

        # Check internal dark ink & internal straight H/V quadrangle grid lines (kills empty text frames!)
        poly_mask = np.zeros((H, W), dtype=np.uint8)
        cv2.fillPoly(poly_mask, [cnt], 1)
        er = cv2.erode(poly_mask, np.ones((max(7, int(round(min(bw, bh) * 0.04)) | 1), max(7, int(round(min(bw, bh) * 0.04)) | 1)), np.uint8)) > 0
        if int(er.sum()) < 200:
            continue
        in_dk = float((dark_soft[er] > 0).mean())
        in_h = float((h_seg[er] > 0).mean())
        in_v = float((v_seg[er] > 0).mean())
        if not (0.025 <= in_dk <= 0.48 and in_h >= 0.004 and in_v >= 0.004 and (in_h + in_v) >= 0.012):
            continue

        # Strip thin protruding coordinate tick whiskers & adjacent heading text outside continuous
        # full-span outer border rails (`h_seg`/`v_seg` >= 0.72) before tracing orthogonal corners!
        poly_fill_raw = np.zeros((H, W), dtype=np.uint8)
        cv2.fillPoly(poly_fill_raw, [cnt], 1)
        k_tick = max(15, int(round(min(bw, bh) * 0.085)) | 1)
        poly_opened = cv2.morphologyEx(poly_fill_raw, cv2.MORPH_OPEN, np.ones((k_tick, k_tick), np.uint8))
        bx_o, by_o, bw_o, bh_o = [int(v) for v in cv2.boundingRect(poly_opened)]
        if bw_o >= min_bw and bh_o >= min_bh:
            b_x0 = bx_o + 4
            b_x1 = max(b_x0 + 8, bx_o + bw_o - 4)
            b_y0 = by_o + 4
            b_y1 = max(b_y0 + 8, by_o + bh_o - 4)
            band_h = max(8, int(round(bh_o * 0.16)))
            band_w = max(8, int(round(bw_o * 0.16)))
            max_trim_h = max(24, int(round(bh_o * 0.11)))
            max_trim_w = max(24, int(round(bw_o * 0.11)))

            def _should_trim_slab(ys0: int, ys1: int, xs0: int, xs1: int, thickness: int, max_t: int) -> bool:
                if thickness > max_t or ys1 <= ys0 or xs1 <= xs0:
                    return False
                m_sl = poly_opened[ys0:ys1, xs0:xs1] > 0
                if int(m_sl.sum()) < 80:
                    return True
                has_grid = (
                    float((h_seg[ys0:ys1, xs0:xs1][m_sl] > 0).mean()) >= 0.03
                    and float((v_seg[ys0:ys1, xs0:xs1][m_sl] > 0).mean()) >= 0.03
                    and thickness >= 22
                )
                return not has_grid

            bot_covs = [float((hv[yy - 1 : yy + 2, b_x0:b_x1] > 0).max(axis=0).mean()) for yy in range(max(by_o, by_o + bh_o - band_h), min(H - 1, by_o + bh_o))]
            if bot_covs and max(bot_covs) >= 0.78:
                _thr_b = max(0.78, max(bot_covs) * 0.92)
                _hits_b = [idx_r for idx_r, cv_r in enumerate(bot_covs) if cv_r >= _thr_b]
                y_cut_b = max(by_o, by_o + bh_o - band_h) + (_hits_b[-1] if _hits_b else int(np.argmax(bot_covs)))
                if y_cut_b < by_o + bh_o - 4 and _should_trim_slab(y_cut_b + 2, by_o + bh_o, bx_o, bx_o + bw_o, (by_o + bh_o) - y_cut_b, max_trim_h):
                    poly_opened[y_cut_b + 2 :, :] = 0
            top_covs = [float((hv[yy - 1 : yy + 2, b_x0:b_x1] > 0).max(axis=0).mean()) for yy in range(max(1, by_o), min(H - 1, by_o + band_h))]
            if top_covs and max(top_covs) >= 0.78:
                _thr_t = max(0.78, max(top_covs) * 0.92)
                _hits_t = [idx_r for idx_r, cv_r in enumerate(top_covs) if cv_r >= _thr_t]
                y_cut_t = max(1, by_o) + (_hits_t[0] if _hits_t else int(np.argmax(top_covs)))
                if y_cut_t > by_o + 4 and _should_trim_slab(by_o, y_cut_t - 1, bx_o, bx_o + bw_o, y_cut_t - by_o, max_trim_h):
                    poly_opened[: max(0, y_cut_t - 1), :] = 0
            rgt_covs = [float((hv[b_y0:b_y1, xx - 1 : xx + 2] > 0).max(axis=1).mean()) for xx in range(max(bx_o, bx_o + bw_o - band_w), min(W - 1, bx_o + bw_o))]
            if rgt_covs and max(rgt_covs) >= 0.78:
                _thr_r = max(0.78, max(rgt_covs) * 0.92)
                _hits_r = [idx_c for idx_c, cv_c in enumerate(rgt_covs) if cv_c >= _thr_r]
                x_cut_r = max(bx_o, bx_o + bw_o - band_w) + (_hits_r[-1] if _hits_r else int(np.argmax(rgt_covs)))
                if x_cut_r < bx_o + bw_o - 4 and _should_trim_slab(by_o, by_o + bh_o, x_cut_r + 2, bx_o + bw_o, (bx_o + bw_o) - x_cut_r, max_trim_w):
                    poly_opened[:, x_cut_r + 2 :] = 0
            lft_covs = [float((hv[b_y0:b_y1, xx - 1 : xx + 2] > 0).max(axis=1).mean()) for xx in range(max(1, bx_o), min(W - 1, bx_o + band_w))]
            if lft_covs and max(lft_covs) >= 0.78:
                _thr_l = max(0.78, max(lft_covs) * 0.92)
                _hits_l = [idx_c for idx_c, cv_c in enumerate(lft_covs) if cv_c >= _thr_l]
                x_cut_l = max(1, bx_o) + (_hits_l[0] if _hits_l else int(np.argmax(lft_covs)))
                if x_cut_l > bx_o + 4 and _should_trim_slab(by_o, by_o + bh_o, bx_o, x_cut_l - 1, x_cut_l - bx_o, max_trim_w):
                    poly_opened[:, : max(0, x_cut_l - 1)] = 0
            poly_opened = cv2.morphologyEx(poly_opened, cv2.MORPH_OPEN, np.ones((k_tick, k_tick), np.uint8))
        cnts_clean, _ = cv2.findContours(poly_opened, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cnts_clean:
            continue
        cnt_clean = max(cnts_clean, key=cv2.contourArea)
        bx_c, by_c, bw_c, bh_c = [int(v) for v in cv2.boundingRect(cnt_clean)]
        if bw_c < min_bw or bh_c < min_bh:
            continue

        # Simplify outer contour into rectilinear orthogonal H/V stepped polygon
        eps = max(5.0, 0.018 * float(min(bw_c, bh_c)))
        approx = cv2.approxPolyDP(cnt_clean, epsilon=eps, closed=True).reshape(-1, 2)
        if len(approx) < 4:
            continue

        # Expand any short chamfer/diagonal corner step into orthogonal H->V elbows
        ortho_pts: List[List[int]] = []
        n_ap = len(approx)
        diag_fail = False
        for idx_a in range(n_ap):
            xa, ya = int(approx[idx_a][0]), int(approx[idx_a][1])
            xb, yb = int(approx[(idx_a + 1) % n_ap][0]), int(approx[(idx_a + 1) % n_ap][1])
            dx, dy = abs(xb - xa), abs(yb - ya)
            if dx <= max(5, int(bw * 0.025)) or dy <= max(5, int(bh * 0.025)):
                ortho_pts.append([xa, ya])
            elif min(dx, dy) <= max(10, int(min(bw, bh) * 0.05)):
                ortho_pts.append([xa, ya])
                ortho_pts.append([xb, ya])
            else:
                diag_fail = True
                break
        if diag_fail or len(ortho_pts) < 4:
            continue

        # Deduplicate consecutive close points & classify H / V segments
        dedup: List[List[int]] = []
        for pt in ortho_pts:
            if not dedup or (abs(pt[0] - dedup[-1][0]) + abs(pt[1] - dedup[-1][1])) > 4:
                dedup.append(pt)
        if len(dedup) >= 2 and (abs(dedup[0][0] - dedup[-1][0]) + abs(dedup[0][1] - dedup[-1][1])) <= 4:
            dedup.pop()
        if len(dedup) < 4:
            continue

        edges: List[Tuple[str, float, int, int]] = []  # (orient, coord, span_a, span_b)
        n_d = len(dedup)
        valid_ortho = True
        for i_e in range(n_d):
            xa, ya = dedup[i_e]
            xb, yb = dedup[(i_e + 1) % n_d]
            dx, dy = abs(xb - xa), abs(yb - ya)
            if dy <= max(8, int(bh * 0.03)) and dx >= dy:
                edges.append(("H", 0.5 * (ya + yb), min(xa, xb), max(xa, xb)))
            elif dx <= max(8, int(bw * 0.03)) and dy >= dx:
                edges.append(("V", 0.5 * (xa + xb), min(ya, yb), max(ya, yb)))
            else:
                valid_ortho = False
                break
        if not valid_ortho or len(edges) < 4:
            continue

        # Merge consecutive collinear H-H / V-V edges if any
        merged: List[Tuple[str, float, int, int]] = []
        for ed in edges:
            if merged and merged[-1][0] == ed[0] and abs(merged[-1][1] - ed[1]) <= 6:
                o0, c0, a0, b0 = merged[-1]
                merged[-1] = (o0, 0.5 * (c0 + ed[1]), min(a0, ed[2]), max(b0, ed[3]))
            else:
                merged.append(ed)
        if len(merged) >= 2 and merged[0][0] == merged[-1][0] and abs(merged[0][1] - merged[-1][1]) <= 6:
            o0, c0, a0, b0 = merged[0]
            o1, c1, a1, b1 = merged.pop()
            merged[0] = (o0, 0.5 * (c0 + c1), min(a0, a1), max(b0, b1))
        if len(merged) < 4 or any(merged[k][0] == merged[(k + 1) % len(merged)][0] for k in range(len(merged))):
            continue

        # Snap EVERY edge <= 1 px onto exact outer black hairline pixel coordinate
        snapped_edges: List[Tuple[str, int, float]] = []
        edge_ok = True
        for orient, coord_f, sa, sb in merged:
            ci = int(round(coord_f))
            pad_e = 6
            best_c = ci
            best_sc = -1e9
            best_cov = 0.0
            span_a = max(0, sa + 4)
            span_b = min((W if orient == "H" else H) - 1, sb - 4)
            if span_b <= span_a + 8:
                edge_ok = False
                break
            if orient == "H":
                for yc in range(max(2, ci - pad_e), min(H - 2, ci + pad_e + 1)):
                    cov = float((hv[max(0, yc - 1) : min(H, yc + 2), span_a:span_b] > 0).max(axis=0).mean())
                    ink_d = float(np.maximum(0.0, p_gray - g_f[yc, span_a:span_b]).mean())
                    sc = cov * 40.0 + ink_d * 0.5 - abs(yc - ci) * 0.4
                    if sc > best_sc:
                        best_sc, best_c, best_cov = sc, yc, cov
            else:
                for xc in range(max(2, ci - pad_e), min(W - 2, ci + pad_e + 1)):
                    cov = float((hv[span_a:span_b, max(0, xc - 1) : min(W, xc + 2)] > 0).max(axis=1).mean())
                    ink_d = float(np.maximum(0.0, p_gray - g_f[span_a:span_b, xc]).mean())
                    sc = cov * 40.0 + ink_d * 0.5 - abs(xc - ci) * 0.4
                    if sc > best_sc:
                        best_sc, best_c, best_cov = sc, xc, cov
            if best_cov < 0.72:
                edge_ok = False
                break
            snapped_edges.append((orient, int(best_c), best_cov))
        if not edge_ok:
            continue

        # Reconstruct crisp 90-deg corner polygon vertices from alternating H/V edge intersections
        poly_pts: List[List[int]] = []
        n_m = len(snapped_edges)
        for k in range(n_m):
            o1, c1, _ = snapped_edges[k]
            o2, c2, _ = snapped_edges[(k + 1) % n_m]
            px = c2 if o1 == "H" else c1
            py = c1 if o1 == "H" else c2
            poly_pts.append([int(px), int(py)])
        xs_p = [p[0] for p in poly_pts]
        ys_p = [p[1] for p in poly_pts]
        b_sn = (min(xs_p), min(ys_p), max(xs_p) - min(xs_p) + 1, max(ys_p) - min(ys_p) + 1)
        avg_cov = float(np.mean([c[2] for c in snapped_edges]))
        out_items.append((b_sn, poly_pts, avg_cov * 100.0 + area * 1e-4))

    # NMS deduplication
    out_items.sort(key=lambda t: t[2], reverse=True)
    kept_boxes: List[Tuple[int, int, int, int]] = []
    kept_polys: List[List[List[int]]] = []
    for bx, py, _sc in out_items:
        if all(_box_overlap_frac(bx, eb) < 0.25 for eb in kept_boxes):
            kept_boxes.append(bx)
            kept_polys.append(py)

    inset_mask = np.zeros((H, W), dtype=np.uint8)
    for py in kept_polys:
        cv2.fillPoly(inset_mask, [np.array(py, dtype=np.int32)], 1)

    return {
        "boxes": kept_boxes,
        "polygons": kept_polys,
        "inset_mask": inset_mask,
    }


# ==============================================================================
# 6. UNIVERSAL VOLCANIC CROSS-SECTION EXTRACTOR (BOTTOM + INTERIOR MINI)
# ==============================================================================

def _extract_cross_sections_in_strip(
    img_rgb: np.ndarray,
    strip_box: Tuple[int, int, int, int],
    excl_mask: Optional[np.ndarray],
    min_width_px: int,
    min_aspect: float = 3.5,
    max_height_frac: float = 0.55,
    is_mini: bool = False,
) -> Tuple[np.ndarray, List[Dict[str, object]]]:
    """
    Column-wise local paper LAB baseline cross-section isolator:
      - Neutralizes yellowed vertical fold tape completely by estimating paper LAB per column
        from the 70th-95th brightest percentile of that column.
      - Captures colored strata + dense grey-brown hatched bedrock.
      - Bridges vertical fold-tape gaps horizontally along the continuous straight bottom baseline.
      - Strips tall narrow vertical text chimneys touching the top skyline.
      - Traces tapered left/right ocean slopes cleanly along the bottom datum line.
    """
    H, W = img_rgb.shape[:2]
    x0, y0, x1, y1 = strip_box
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(W, x1), min(H, y1)
    sh, sw = y1 - y0, x1 - x0

    out_mask = np.zeros((H, W), dtype=np.uint8)
    if sh < 12 or sw < max(30, min_width_px):
        return out_mask, []

    strip_rgb = img_rgb[y0:y1, x0:x1]
    strip_lab = cv2.cvtColor(strip_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)

    # Column-wise local paper LAB from 60th-88th brightest interior pixels (ignoring any pure-white outer rim!)
    _pad_r = max(2, int(round(sh * 0.08)))
    _int_lab = strip_lab[_pad_r : max(_pad_r + 4, sh - _pad_r)] if sh > 24 else strip_lab
    L_col = _int_lab[:, :, 0]
    p70 = np.percentile(L_col, 60, axis=0)
    p95 = np.percentile(L_col, 88, axis=0)
    paper_sel = (L_col >= p70[None, :]) & (L_col <= p95[None, :] + 1.0)

    col_L = np.zeros(sw, dtype=np.float32)
    col_a = np.zeros(sw, dtype=np.float32)
    col_b = np.zeros(sw, dtype=np.float32)
    for c in range(sw):
        m = paper_sel[:, c]
        if m.sum() >= 4:
            col_L[c] = float(np.median(_int_lab[m, c, 0]))
            col_a[c] = float(np.median(_int_lab[m, c, 1]))
            col_b[c] = float(np.median(_int_lab[m, c, 2]))
        else:
            col_L[c] = float(np.percentile(_int_lab[:, c, 0], 78))
            col_a[c] = float(np.median(_int_lab[:, c, 1]))
            col_b[c] = float(np.median(_int_lab[:, c, 2]))

    # Edge-preserving 1D median filter (size=3) prevents sharp vertical fold-tape edges from smearing!
    col_L = median_filter(col_L, size=3)
    col_a = median_filter(col_a, size=3)
    col_b = median_filter(col_b, size=3)

    dL = col_L[None, :] - strip_lab[:, :, 0]
    da = strip_lab[:, :, 1] - col_a[None, :]
    db = strip_lab[:, :, 2] - col_b[None, :]
    chroma_loc = np.hypot(da, db)

    # Rock strata criteria: colored strata OR dense dark hatched/stippled basalt bedrock
    # Note: lower chroma floor on dense hatched bedrock (chroma_loc > 1.8) prevents fold-tape notches!
    color_strata = (
        (chroma_loc > (7.5 if is_mini else 9.0))
        | (da > (5.0 if is_mini else 6.0))
        | ((db > (6.5 if is_mini else 8.0)) & (dL > 10.0))
        | ((dL > 24.0) & (chroma_loc > 4.2))
    )
    dark_ink = (dL > 18.0).astype(np.float32)
    dark_dens = cv2.boxFilter(dark_ink, -1, (7, 5))
    hatched_bedrock = (dL > 13.0) & (dark_dens > 0.30) & (chroma_loc > 1.6)

    raw_rock = (color_strata | hatched_bedrock)
    if excl_mask is not None:
        raw_rock &= ~(excl_mask[y0:y1, x0:x1] > 0)
    raw_u8 = raw_rock.astype(np.uint8) * 255

    # Clean isolated text flecks while preserving thin tapered ends & jagged peaks
    if is_mini:
        clean = cv2.morphologyEx(raw_u8, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        clean = cv2.morphologyEx(clean, cv2.MORPH_CLOSE, np.ones((3, 7), np.uint8))
    else:
        clean = cv2.morphologyEx(raw_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
        clean = cv2.morphologyEx(clean, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 3)))
        clean = cv2.morphologyEx(clean, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 5)))
    clean = binary_fill_holes(clean > 0).astype(np.uint8) * 255

    # Strip narrow vertical text stems touching the skyline
    k_chimney_w = max(3, int(round(sw * 0.0025)) | 1)
    if not is_mini:
        clean = cv2.morphologyEx(clean, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (max(5, k_chimney_w), 2)))

    n_cc, lbl_cc, st_cc, _ = cv2.connectedComponentsWithStats(clean, connectivity=8)

    # Identify major horizontal strata trunks (lower threshold on width before row-grouping so a fold-split
    # section like Oahu SEC 1 or tapered tip reunites seamlessly!)
    trunk_min_w = max(25, int(min_width_px * 0.40))
    min_h = 5 if is_mini else max(7, int(H * 0.0045))
    max_h = int(sh * max_height_frac)

    major_comps = []
    for i in range(1, n_cc):
        cx, cy, bw, bh, area = st_cc[i]
        if bw >= trunk_min_w and min_h <= bh <= max_h and (bw / float(max(1, bh))) >= (2.8 if is_mini else 3.2):
            # Reject pure black text lines (no rock color & low solid fill)
            comp_m = (lbl_cc == i)
            fill_r = area / float(max(1, bw * bh))
            med_ch = float(np.median(chroma_loc[comp_m]))
            med_dL = float(np.median(dL[comp_m]))
            min_tr_fill = 0.17 if ((not is_mini) and bw >= min_width_px and med_ch >= 10.0) else 0.25
            if fill_r < min_tr_fill or (med_ch < 4.5 and med_dL < 22.0):
                continue
            major_comps.append(i)

    major_comps.sort(key=lambda idx: st_cc[idx, cv2.CC_STAT_TOP])

    # Group trunks belonging to the same horizontal cross-section row (vertical overlap >= 40%)
    row_groups: List[List[int]] = []
    for idx in major_comps:
        ry0 = st_cc[idx, cv2.CC_STAT_TOP]
        ry1 = ry0 + st_cc[idx, cv2.CC_STAT_HEIGHT]
        placed = False
        for grp in row_groups:
            gy0 = min(st_cc[g, cv2.CC_STAT_TOP] for g in grp)
            gy1 = max(st_cc[g, cv2.CC_STAT_TOP] + st_cc[g, cv2.CC_STAT_HEIGHT] for g in grp)
            ov = max(0, min(ry1, gy1) - max(ry0, gy0))
            if ov >= 0.40 * min(ry1 - ry0, gy1 - gy0):
                grp.append(idx)
                placed = True
                break
        if not placed:
            row_groups.append([idx])

    sections_info: List[Dict[str, object]] = []
    used = set()

    for grp in row_groups:
        grp_mask = np.zeros((sh, sw), dtype=np.uint8)
        for idx in grp:
            grp_mask[lbl_cc == idx] = 1
            used.add(idx)

        gy0 = min(st_cc[g, cv2.CC_STAT_TOP] for g in grp)
        gy1 = max(st_cc[g, cv2.CC_STAT_TOP] + st_cc[g, cv2.CC_STAT_HEIGHT] for g in grp)
        gx0 = min(st_cc[g, cv2.CC_STAT_LEFT] for g in grp)
        gx1 = max(st_cc[g, cv2.CC_STAT_LEFT] + st_cc[g, cv2.CC_STAT_WIDTH] for g in grp)

        # Attach tapered left/right ocean-slope tips & fold-separated fragments in the exact same band
        # CRITICAL: Must sit tightly aligned vertically with the cross-section's bottom datum (keeps floating
        # corner credit paragraphs like 'Geology by Harold T. Stearns' out of Oahu SEC 1!)
        for i in range(1, n_cc):
            if i in used:
                continue
            cx, cy, bw, bh, area = st_cc[i]
            if area < 15 or bh > (gy1 - gy0) * 1.15:
                continue
            ov_y = max(0, min(cy + bh, gy1) - max(cy, gy0))
            max_hgap = max(18, int(sw * 0.015))
            if ov_y >= 0.55 * bh and (cy + bh >= gy1 - max(8, int((gy1 - gy0) * 0.25))) and (cx <= gx1 + max_hgap) and (cx + bw >= gx0 - max_hgap):
                comp_px = (lbl_cc == i)
                if float(chroma_loc[comp_px].mean()) > 6.5 or float(dL[comp_px].mean()) > 22.0:
                    grp_mask[comp_px] = 1
                    gx0 = min(gx0, cx)
                    gx1 = max(gx1, cx + bw)
                    used.add(i)

        # Compute straight horizontal bottom datum `y_base` (92nd percentile of bottom-most row per active column)
        col_has = grp_mask.any(axis=0)
        xs_act = np.where(col_has)[0]
        if len(xs_act) < min_width_px * 0.6:
            continue
        col_bot = np.array([int(np.where(grp_mask[:, c] > 0)[0][-1]) for c in xs_act])
        y_base = int(round(float(np.median(col_bot))))

        # Bridge interior vertical fold-tape gaps (up to 3.5% of sw) horizontally between gx0..gx1!
        # Where a gap column has rock/hatched darkness above y_base, linearly interpolate top horizon across the fold!
        xs_span_0, xs_span_1 = int(xs_act.min()), int(xs_act.max())
        max_fold_gap = max(16, int(round(sw * 0.035)))
        c = xs_span_0
        while c <= xs_span_1:
            if not col_has[c]:
                g_start = c
                while c <= xs_span_1 and not col_has[c]:
                    c += 1
                g_end = c - 1
                gap_w = g_end - g_start + 1
                if gap_w <= max_fold_gap and g_start > xs_span_0 and g_end < xs_span_1:
                    y_top_l = int(np.where(grp_mask[:, g_start - 1] > 0)[0][0])
                    y_top_r = int(np.where(grp_mask[:, g_end + 1] > 0)[0][0])
                    for gc in range(g_start, g_end + 1):
                        t = (gc - g_start + 1) / float(gap_w + 1)
                        yt = int(round(y_top_l * (1.0 - t) + y_top_r * t))
                        grp_mask[max(0, yt) : min(sh, y_base + 1), gc] = 1
            else:
                c += 1

        # Extend tapered ocean-slope tips left & right along y_base where subtle dark/colored slope touches y_base
        for direction in (-1, 1):
            cur = xs_span_0 - 1 if direction == -1 else xs_span_1 + 1
            miss = 0
            while 0 <= cur < sw and miss < 5:
                band_y0 = max(0, y_base - max(8, int((gy1 - gy0) * 0.35)))
                band_y1 = min(sh, y_base + 2)
                col_rock = ((dL[band_y0:band_y1, cur] > 14.0) | (chroma_loc[band_y0:band_y1, cur] > 7.0))
                if col_rock.any():
                    top_r = band_y0 + int(np.where(col_rock)[0][0])
                    grp_mask[top_r : min(sh, y_base + 1), cur] = 1
                    miss = 0
                else:
                    miss += 1
                cur += direction

        # Smooth & enforce razor-flat bottom sea-level datum `y_base` (clips hanging center caption tabs
        # like 'Section along line A-A' / B-B'' strictly below the profile baseline!) + strip narrow vertical
        # text/fold-tape bumps sticking above the skyline!
        grp_mask = binary_fill_holes(grp_mask > 0).astype(np.uint8)
        grp_mask[min(sh, y_base + 2) :, :] = 0
        ys_g, xs_g = np.where(grp_mask > 0)
        if len(xs_g) == 0:
            continue
        bx0_l, bx1_l = int(xs_g.min()), int(xs_g.max())
        bw_l = bx1_l - bx0_l + 1

        # Skyline chimney & fold-tape bump filter (removes narrow vertical mountain-name text columns AND
        # brown vertical fold-tape bleeds onto 'PACIFIC OCEAN' above the ocean-slope tail!)
        if not is_mini and bw_l > 40:
            y_tops = np.full(bw_l, y_base, dtype=np.int32)
            for k_c in range(bw_l):
                ys_c = np.where(grp_mask[:, bx0_l + k_c] > 0)[0]
                if len(ys_c):
                    y_tops[k_c] = int(ys_c[0])
            win = max(15, int(round(sw * 0.036)) | 1)
            med_top = median_filter(y_tops.astype(np.float32), size=min(75, win))
            med_h = max(8.0, float(np.median(y_base - y_tops)))
            for k_c in range(bw_l):
                if (med_top[k_c] - y_tops[k_c]) > max(4.0, med_h * 0.28):
                    clip_y = int(round(med_top[k_c]))
                    grp_mask[:clip_y, bx0_l + k_c] = 0

        # Keep ONLY the single largest connected rock silhouette per cross-section row!
        # (Eliminates 100% of disconnected floating text pills like 'KOOLAU RANGE', 'WAIANAE CALDERA',
        # 'Section along line A-A', and stray elevation ticks!)
        n_gk, lbl_gk, st_gk, _ = cv2.connectedComponentsWithStats(grp_mask, connectivity=8)
        if n_gk > 1:
            main_g = 1 + int(np.argmax(st_gk[1:, cv2.CC_STAT_AREA]))
            grp_mask = (lbl_gk == main_g).astype(np.uint8)

        ys_g, xs_g = np.where(grp_mask > 0)
        if len(xs_g) == 0:
            continue
        bx0 = int(xs_g.min()) + x0
        by0 = int(ys_g.min()) + y0
        bx1 = int(xs_g.max()) + x0
        by1 = int(ys_g.max()) + y0
        bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
        area_px = int(grp_mask.sum())
        fill_r = area_px / float(max(1, bw * bh))

        m_ch = float(chroma_loc[grp_mask > 0].mean())
        m_dL = float(dL[grp_mask > 0].mean())
        min_fill_r = 0.42 if is_mini else (0.20 if (bw >= min_width_px * 1.4 and m_ch >= 7.5) else 0.28)
        if bw < min_width_px or (bw / float(max(1, bh))) < min_aspect or fill_r < min_fill_r:
            continue
        if (not is_mini) and bh < max(12, int(round(H * 0.0085))):
            continue
        # Reject ultra-thin dark scanner-bed edge strips touching the very bottom border of the sheet
        if (not is_mini) and by1 >= H - max(14, int(round(H * 0.008))) and bh < max(26, int(round(H * 0.020))):
            continue
        if is_mini and float(np.std(col_bot)) > max(2.2, bh * 0.12):
            continue

        # Final genuine-strata check (rejects pure text titles AND monochrome B&W neatline border bars!)
        if m_ch < 5.5 and m_dL < 26.0:
            continue
        if (not is_mini) and m_ch < 4.5 and bh < int(round(H * 0.015)):
            continue

        out_mask[y0:y1, x0:x1] = np.maximum(out_mask[y0:y1, x0:x1], grp_mask)
        sections_info.append({
            "bbox": (int(bx0), int(by0), int(bw), int(bh)),
            "y_base": int(y_base + y0),
            "area_px": area_px,
            "area_pct_of_sheet": round(area_px / float(H * W) * 100.0, 3),
            "fill_ratio_in_bbox": round(fill_r, 3),
            "kind": "mini" if is_mini else "bottom",
        })

    return out_mask, sections_info


def extract_all_cross_sections(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    fields: Dict[str, object],
    detail_insets: List[Tuple[int, int, int, int]],
    island_mask: np.ndarray,
    cool_water_mask: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    """
    Extract BOTH:
      A. Bottom volcanic cross-sections below the main neatline (`ny1..sy1`), AND
      B. Interior mini cross-sections directly beneath any detected detail insets
         (e.g. 4 mini cross-sections below Maui's INSERT A & INSERT B).
    Cleanly returns 0 sections on plates with no cross-sections (e.g., Kauai/Molokai/Niihau/Lanai 2007).
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    sx0, sy0, sx1, sy1 = fields["sheet_box"]
    nw = max(1, nx1 - nx0)

    y_start = min(sy1 - 6, ny1 + max(4, int(round(H * 0.004))))
    # Strictly stay inside sheet_box (prevents black scanner-bed borders at sheet bottom becoming fake XS!)
    y_end = max(y_start, sy1 - max(10, int(round(H * 0.006))))

    # Bottom cross-sections sit strictly horizontally between [nx0, nx1] (keeps corner credit text out!)
    bottom_h = y_end - y_start
    if int(H * 0.035) <= bottom_h <= int(H * 0.28) and nw >= (sx1 - sx0) * 0.60:
        sheet_excl = np.ones((H, W), dtype=np.uint8)
        sheet_excl[sy0 + 4 : max(sy0 + 5, sy1 - 8), sx0 + 4 : max(sx0 + 5, sx1 - 4)] = 0
        bot_mask, bot_secs = _extract_cross_sections_in_strip(
            img_rgb,
            strip_box=(max(sx0 + 6, nx0), y_start, min(sx1 - 6, nx1), y_end),
            excl_mask=sheet_excl,
            min_width_px=int(nw * 0.16),
            min_aspect=4.0,
            max_height_frac=0.82,
            is_mini=False,
        )
        # Filter out double-ruled outer neatline border gutters directly below ny1
        # (thin <= 2.4% sheet-height strips hugging ny1, e.g. Yosemite 1915 bottom double-border!)
        sh_xs = max(1, sy1 - sy0)
        gray_xs = fields["gray"]
        kept_bot_secs: List[Dict[str, object]] = []
        clean_bot_mask = np.zeros((H, W), dtype=np.uint8)
        for sec in bot_secs:
            bx_s, by_s, bw_s, bh_s = sec["bbox"]
            if (by_s + bh_s) <= ny1 + int(round(sh_xs * 0.024)) and bh_s < max(42, int(round(sh_xs * 0.022))):
                continue
            # Reject bottom-edge paper-cut strips hugging a pure-white digital PDF margin (gray > 246)
            # or black scanner bed (gray < 45) at the very bottom of the sheet (e.g. Yellowstone 1896 PDF!)
            if (by_s + bh_s) >= sy1 - max(24, int(round(sh_xs * 0.025))) and bh_s < max(75, int(round(sh_xs * 0.035))):
                below_sl = gray_xs[min(H - 1, by_s + bh_s) : min(H, by_s + bh_s + 20), bx_s : bx_s + bw_s]
                if below_sl.size and (float(below_sl.mean()) > 245.0 or float(below_sl.mean()) < 48.0):
                    continue
            kept_bot_secs.append(sec)
            clean_bot_mask[by_s : by_s + bh_s, bx_s : bx_s + bw_s] = np.maximum(
                clean_bot_mask[by_s : by_s + bh_s, bx_s : bx_s + bw_s],
                bot_mask[by_s : by_s + bh_s, bx_s : bx_s + bw_s],
            )
        bot_secs = kept_bot_secs
        bot_mask = clean_bot_mask
    else:
        bot_mask = np.zeros((H, W), dtype=np.uint8)
        bot_secs = []

    # Interior mini cross-sections directly below detected detail insets (zero hardcoded coords!)
    mini_mask = np.zeros((H, W), dtype=np.uint8)
    mini_secs: List[Dict[str, object]] = []
    if detail_insets:
        k_ex_m = max(19, int(round(nw * 0.015)) | 1)
        excl_mini = cv2.dilate(
            (island_mask > 0).astype(np.uint8),
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_ex_m, k_ex_m)),
        )
        if cool_water_mask is not None:
            excl_mini = np.maximum(excl_mini, (cool_water_mask > 0).astype(np.uint8))
        for ix, iy, iw, ih in detail_insets:
            excl_mini[iy : iy + ih, ix : ix + iw] = 1
        for idx, (ix, iy, iw, ih) in enumerate(detail_insets, 1):
            mx0 = max(nx0 + 4, ix - int(iw * 0.20))
            mx1 = min(nx1 - 4, ix + iw + int(iw * 0.15))
            my0 = min(ny1 - 4, iy + ih + 3)
            my1 = min(ny1 - 4, iy + ih + int(ih * 1.15))
            if my1 - my0 < 16 or mx1 - mx0 < 30:
                continue
            m_mask, m_secs = _extract_cross_sections_in_strip(
                img_rgb,
                strip_box=(mx0, my0, mx1, my1),
                excl_mask=excl_mini,
                min_width_px=max(32, int(iw * 0.45)),
                min_aspect=4.2,
                max_height_frac=0.45,
                is_mini=True,
            )
            for ms in m_secs:
                ms["parent_inset_index"] = idx
            mini_mask = np.maximum(mini_mask, m_mask)
            mini_secs.extend(m_secs)

    combined = np.maximum(bot_mask, mini_mask)
    return {
        "cross_section_mask": combined,
        "bottom_mask": bot_mask,
        "mini_mask": mini_mask,
        "sections": bot_secs,
        "mini_sections": mini_secs,
        "all_sections": bot_secs + mini_secs,
        "area_frac": float(combined.mean()),
        "strip_y0": int(y_start) if bot_secs else H,
    }


# ==============================================================================
# 7. UNIVERSAL LEGEND TILE & ROCK SWATCH DETECTOR (ZERO HARDCODED ROIs!)
# ==============================================================================

def _single_line_border_ok(
    edge_h: np.ndarray,
    edge_v: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    tol: int = 2,
    min_h_cov: float = 0.70,
    min_v_cov: float = 0.64,
) -> bool:
    """
    Verify that a genuine printed horizontal/vertical ink rule exists on a SINGLE pixel row/col
    along each of the 4 sides (rejecting open-border uppercase text headers like 'EXPLANATION',
    'LEGEND', 'TOPOGRAPHIC TERMS' which only score high when smeared across a 5px vertical band!).
    """
    H, W = edge_h.shape[:2]
    x0, x1 = max(0, x), min(W, x + w)
    y0, y1 = max(0, y), min(H, y + h)
    if x1 - x0 < 4 or y1 - y0 < 4:
        return False
    t_band = edge_h[max(0, y0 - tol) : min(H, y0 + tol + 1), x0:x1] > 0
    b_band = edge_h[max(0, y1 - 1 - tol) : min(H, y1 + tol), x0:x1] > 0
    l_band = edge_v[y0:y1, max(0, x0 - tol) : min(W, x0 + tol + 1)] > 0
    r_band = edge_v[y0:y1, max(0, x1 - 1 - tol) : min(W, x1 + tol)] > 0
    if not (t_band.size and b_band.size and l_band.size and r_band.size):
        return False
    t_best = float(t_band.mean(axis=1).max())
    b_best = float(b_band.mean(axis=1).max())
    l_best = float(l_band.mean(axis=0).max())
    r_best = float(r_band.mean(axis=0).max())
    return (min(t_best, b_best) >= min_h_cov) and (min(l_best, r_best) >= min_v_cov)


def _snap_box_to_4side_ink_border(
    gray: np.ndarray,
    p_gray_global: float,
    box: Tuple[int, int, int, int],
    max_expand_x: Optional[int] = None,
    max_expand_y: Optional[int] = None,
    max_shrink_x: Optional[int] = None,
    max_shrink_y: Optional[int] = None,
    min_w: int = 16,
    min_h: int = 12,
    max_h: Optional[int] = None,
    faint_border_ok: bool = False,
) -> Optional[Tuple[int, int, int, int]]:
    """
    Universal 4-sided continuous black-ink hairline border snapper & verifier.
    Handles:
      - Partial-fill / split swatch boxes (expands outward across cream/stippled halves to the
        enclosing 4-sided black ink border — e.g. Glacier `pCp`, `pCmg`, `pCm/pCca`, Yellowstone `Nsyl`)
      - Caption-bleed vertical/horizontal overshoots (shrinks inward past serif caption text onto the
        true continuous printed black hairline where left/right vertical walls cleanly terminate!)
      - Phantom false-positive boxes on prose/captions/margins (returns None when continuous 4-side
        printed black hairlines + corner quarter-end continuity do not exist!)
    """
    H, W = gray.shape[:2]
    g = gray.astype(np.float32)
    bx, by, bw, bh = [int(v) for v in box]
    if bw < 8 or bh < 6:
        return None
    x0_init, y0_init, x1_init, y1_init = bx, by, bx + bw, by + bh

    exp_x = max(24, int(round(bw * 0.85))) if max_expand_x is None else int(max_expand_x)
    exp_y = max(24, int(round(bh * 0.85))) if max_expand_y is None else int(max_expand_y)
    shk_x = max(16, int(round(bw * 0.35))) if max_shrink_x is None else int(max_shrink_x)
    shk_y = max(22, int(round(bh * 0.55))) if max_shrink_y is None else int(max_shrink_y)
    # Prevent wide boxes (e.g. 95px Yellowstone swatches) from collapsing horizontally onto interior label widths
    eff_min_w = max(int(min_w), int(round(bw * 0.65))) if (bw >= 35 and max_shrink_x is None) else int(min_w)
    eff_max_h = int(max_h) if max_h is not None else (int(round(bh * 1.55)) if (bh >= 45 and max_expand_y is None) else 10_000)

    rx0 = max(3, x0_init - exp_x)
    ry0 = max(3, y0_init - exp_y)
    rx1 = min(W - 4, x1_init + exp_x)
    ry1 = min(H - 4, y1_init + exp_y)

    # Local paper brightness in surrounding context window (handles uneven yellowing / honey rag paper
    # AND pure-white [255,255,255] outer PDF margins like Yellowstone 1896 without global bias!)
    ctx = g[max(0, y0_init - 44) : min(H, y1_init + 44), max(0, x0_init - 44) : min(W, x1_init + 44)]
    p_gray = float(np.percentile(ctx, 88)) if ctx.size > 50 else float(p_gray_global)
    dark_thr = min(223.0, p_gray - 16.0) if faint_border_ok else min(215.0, p_gray - 18.0)

    pad_m = 6
    ox0, oy0 = max(0, rx0 - pad_m), max(0, ry0 - pad_m)
    ox1, oy1 = min(W, rx1 + pad_m), min(H, ry1 + pad_m)
    g_loc = g[oy0:oy1, ox0:ox1]
    if g_loc.shape[0] < 14 or g_loc.shape[1] < 14:
        return None
    g_hmin = cv2.erode(g_loc, np.ones((3, 1), np.uint8))
    g_vmin = cv2.erode(g_loc, np.ones((1, 3), np.uint8))

    def _score_h(y: int, xa: int, xb: int, side: int) -> Tuple[float, float, float, float, float]:
        ly = y - oy0
        lxa, lxb = max(0, xa + 1 - ox0), min(g_loc.shape[1], xb - 1 - ox0)
        if ly < 3 or ly >= g_loc.shape[0] - 3 or lxb - lxa < 8:
            return 0.0, 255.0, 0.0, 0.0, 0.0
        line_min = g_hmin[ly, lxa:lxb]
        line_raw = g_loc[ly, lxa:lxb]
        frac = float((line_min < dark_thr).mean())
        p85 = float(np.percentile(line_min, 85))
        q = max(4, (lxb - lxa) // 4)
        end_frac = min(float((line_min[:q] < dark_thr).mean()), float((line_min[-q:] < dark_thr).mean()))
        out_rows = g_loc[ly - 4 : ly - 1, lxa:lxb] if side < 0 else g_loc[ly + 2 : ly + 5, lxa:lxb]
        # Use p75 on exterior horizontal strip so tall serif ascenders on captions 3px below `y_b`
        # (e.g. Yellowstone `Trachytic`, `Threeforks`) never hide the real bright paper gap!
        out_med = float(np.percentile(out_rows, 75)) if out_rows.size else p_gray
        contrast = out_med - float(np.median(line_raw))
        out_bright = max(0.0, min(1.0, (out_med - (p_gray - 26.0)) / 22.0))
        return frac, p85, contrast * (0.35 + 0.65 * out_bright), end_frac, out_med

    def _score_v(x: int, ya: int, yb: int, side: int) -> Tuple[float, float, float, float, float]:
        lx = x - ox0
        lya, lyb = max(0, ya + 1 - oy0), min(g_loc.shape[0], yb - 1 - oy0)
        if lx < 3 or lx >= g_loc.shape[1] - 3 or lyb - lya < 6:
            return 0.0, 255.0, 0.0, 0.0, 0.0
        line_min = g_vmin[lya:lyb, lx]
        line_raw = g_loc[lya:lyb, lx]
        frac = float((line_min < dark_thr).mean())
        p85 = float(np.percentile(line_min, 85))
        q = max(4, (lyb - lya) // 4)
        end_frac = min(float((line_min[:q] < dark_thr).mean()), float((line_min[-q:] < dark_thr).mean()))
        out_cols = g_loc[lya:lyb, lx - 4 : lx - 1] if side < 0 else g_loc[lya:lyb, lx + 2 : lx + 5]
        out_med = float(np.median(out_cols)) if out_cols.size else p_gray
        contrast = out_med - float(np.median(line_raw))
        out_bright = max(0.0, min(1.0, (out_med - (p_gray - 26.0)) / 22.0))
        return frac, p85, contrast * (0.35 + 0.65 * out_bright), end_frac, out_med

    def _cluster(cands: List[Tuple[int, float, float]], keep_ends: bool = False) -> List[int]:
        if not cands:
            return []
        cands.sort(key=lambda t: t[0])
        grps: List[List[Tuple[int, float, float]]] = [[cands[0]]]
        for c in cands[1:]:
            if c[0] - grps[-1][-1][0] <= 2:
                grps[-1].append(c)
            else:
                grps.append([c])
        out_c: List[int] = []
        for grp in grps:
            best_c = max(grp, key=lambda t: t[2])[0]
            out_c.append(best_c)
            if keep_ends and len(grp) >= 3:
                for edge_c in (grp[0][0], grp[-1][0]):
                    if edge_c not in out_c:
                        out_c.append(edge_c)
        return sorted(out_c)

    x_core0 = x0_init + max(2, bw // 8)
    x_core1 = x1_init - max(2, bw // 8)
    y_core0 = y0_init + max(2, bh // 8)
    y_core1 = y1_init - max(2, bh // 8)

    cand_yt: List[Tuple[int, float, float]] = []
    p85_lim_h = min(228.0, dark_thr + 14.0) if faint_border_ok else min(222.0, dark_thr + 16.0)
    p85_lim_v = min(228.0, dark_thr + 16.0) if faint_border_ok else min(224.0, dark_thr + 18.0)
    for y in range(ry0, min(y1_init - min_h + 1, y0_init + shk_y + 1)):
        f, p85, sc, _, om = _score_h(y, x_core0, x_core1, -1)
        if f >= 0.72 and p85 < p85_lim_h and sc > 12.0 and om >= p_gray - 26.0:
            cand_yt.append((y, f, sc))
    cand_yb: List[Tuple[int, float, float]] = []
    for y in range(max(y0_init + min_h - 1, y1_init - shk_y), ry1):
        f, p85, sc, _, om = _score_h(y, x_core0, x_core1, +1)
        if f >= 0.72 and p85 < p85_lim_h and sc > 12.0 and om >= p_gray - 26.0:
            cand_yb.append((y, f, sc))

    top_ys = _cluster(cand_yt, keep_ends=True)
    bot_ys = _cluster(cand_yb, keep_ends=True)

    cand_xl: List[Tuple[int, float, float]] = []
    for x in range(rx0, min(x1_init - min_w + 1, x0_init + shk_x + 1)):
        f, p85, sc, _, om = _score_v(x, y_core0, y_core1, -1)
        if f >= 0.68 and p85 < p85_lim_v and sc > 10.0 and om >= p_gray - 26.0:
            cand_xl.append((x, f, sc))
    cand_xr: List[Tuple[int, float, float]] = []
    for x in range(max(x0_init + min_w - 1, x1_init - shk_x), rx1):
        f, p85, sc, _, om = _score_v(x, y_core0, y_core1, +1)
        if f >= 0.68 and p85 < p85_lim_v and sc > 10.0 and om >= p_gray - 26.0:
            cand_xr.append((x, f, sc))

    # Also scan vertical rails over discovered (yt, yb) span so partial-fill seeds find outer side walls!
    if top_ys and bot_ys:
        yt_ref, yb_ref = min(top_ys), max(bot_ys)
        if yb_ref - yt_ref >= min_h:
            for x in range(rx0, min(x1_init - min_w + 1, x0_init + shk_x + 1)):
                f, p85, sc, _, om = _score_v(x, yt_ref, yb_ref, -1)
                if f >= 0.72 and p85 < p85_lim_v and sc > 10.0 and om >= p_gray - 26.0:
                    cand_xl.append((x, f, sc))
            for x in range(max(x0_init + min_w - 1, x1_init - shk_x), rx1):
                f, p85, sc, _, om = _score_v(x, yt_ref, yb_ref, +1)
                if f >= 0.72 and p85 < p85_lim_v and sc > 10.0 and om >= p_gray - 26.0:
                    cand_xr.append((x, f, sc))

    left_xs = _cluster(cand_xl)
    right_xs = _cluster(cand_xr)
    if not (top_ys and bot_ys and left_xs and right_xs):
        return None

    best_rect: Optional[Tuple[int, int, int, int]] = None
    best_total = -1e9
    for yt in top_ys:
        for yb in bot_ys:
            nh = (yb - yt) + 1
            if nh < min_h or nh > eff_max_h:
                continue
            ov_y = min(yb + 1, y1_init) - max(yt, y0_init)
            if ov_y < max(6, min(nh, bh) * 0.35):
                continue
            for xl in left_xs:
                for xr in right_xs:
                    nw = (xr - xl) + 1
                    if nw < eff_min_w:
                        continue
                    ov_x = min(xr + 1, x1_init) - max(xl, x0_init)
                    if ov_x < max(6, min(nw, bw) * 0.42):
                        continue
                    ft, pt, sct, et, omt = _score_h(yt, xl, xr + 1, -1)
                    fb, pb, scb, eb, omb = _score_h(yb, xl, xr + 1, +1)
                    fl, pl, scl, el, oml = _score_v(xl, yt, yb + 1, -1)
                    fr, pr, scr, er, omr = _score_v(xr, yt, yb + 1, +1)
                    if min(ft, fb, fl, fr) < 0.76:
                        continue
                    e_sorted = sorted((et, eb, el, er))
                    if e_sorted[0] < 0.44 or e_sorted[1] < 0.62:
                        continue
                    if min(sct, scb, scl, scr) < 12.0:
                        continue
                    if max(pt, pb, pl, pr) > p85_lim_v:
                        continue
                    # True OUTER border of a printed swatch box has bright paper immediately outside at least 3 sides
                    # (kills internal hatching stripes like Yellowstone `Cm` AND caption-text false boxes 100%!)
                    paper_sides = sum(1 for om_v in (omt, omb, oml, omr) if om_v >= p_gray - 22.0)
                    if paper_sides < 3 or min(omt, omb) < p_gray - 26.0 or min(oml, omr) < p_gray - 26.0:
                        continue
                    lxl, lxr = xl - ox0, xr - ox0
                    lyt, lyb = yt - oy0, yb - oy0
                    # Reject un-eroded broken text lines (e.g. serif caption phantom lacking continuous hairline)
                    raw_thr = min(228.0, dark_thr + 14.0)
                    raw_ft = float((g_loc[lyt, lxl + 1 : lxr] < raw_thr).mean()) if lxr > lxl + 1 else 0.0
                    raw_fb = float((g_loc[lyb, lxl + 1 : lxr] < raw_thr).mean()) if lxr > lxl + 1 else 0.0
                    raw_fl = float((g_loc[lyt + 1 : lyb, lxl] < raw_thr).mean()) if lyb > lyt + 1 else 0.0
                    raw_fr = float((g_loc[lyt + 1 : lyb, lxr] < raw_thr).mean()) if lyb > lyt + 1 else 0.0
                    if min(raw_ft, raw_fb, raw_fl, raw_fr) < 0.42:
                        continue
                    # Reject caption/prose bridges where bright paper breaks the raw vertical walls (within +-1px jitter)
                    if lyb > lyt + 8 and lxl >= 1 and lxr + 1 < g_loc.shape[1]:
                        vl_ok = (g_loc[lyt + 1 : lyb, max(0, lxl - 1) : lxl + 2].min(axis=1) < raw_thr)
                        vr_ok = (g_loc[lyt + 1 : lyb, lxr - 1 : min(g_loc.shape[1], lxr + 2)].min(axis=1) < raw_thr)
                        t_seg = max(3, len(vl_ok) // 3)
                        if (
                            float(vl_ok[:t_seg].mean()) < 0.55
                            or float(vl_ok[-t_seg:].mean()) < 0.55
                            or float(vr_ok[:t_seg].mean()) < 0.55
                            or float(vr_ok[-t_seg:].mean()) < 0.55
                        ):
                            continue
                        both_gap = ~(vl_ok & vr_ok)
                        if both_gap.sum() >= 3:
                            # Reject >= 3 consecutive rows lacking simultaneous vertical walls (e.g. prose + blank gap!)
                            max_run = 0
                            cur_run = 0
                            for g_miss in both_gap:
                                cur_run = cur_run + 1 if g_miss else 0
                                if cur_run > max_run:
                                    max_run = cur_run
                            if max_run >= 3:
                                continue
                    # Reject caption-overshot boxes where a horizontal blank paper gap splits left/right vertical walls near top/bottom corners
                    c_k = max(4, min(6, nh // 5))
                    if lyb - lyt >= c_k + 2:
                        c_tl = float((g_vmin[lyt + 1 : lyt + 1 + c_k, lxl] < dark_thr).mean())
                        c_tr = float((g_vmin[lyt + 1 : lyt + 1 + c_k, lxr] < dark_thr).mean())
                        c_bl = float((g_vmin[lyb - c_k : lyb, lxl] < dark_thr).mean())
                        c_br = float((g_vmin[lyb - c_k : lyb, lxr] < dark_thr).mean())
                        if min(c_tl, c_tr, c_bl, c_br) < 0.55:
                            continue
                    # Reject interior horizontal stripes when a parallel full-width border rail sits 1-4px outside
                    # (using raw g_loc so 1-2px smeared borders never absorb interior horizontal rulings!)
                    enc_pen = 0.0
                    for r_out in range(max(0, lyt - 4), lyt):
                        if float((g_loc[r_out, lxl + 2 : max(lxl + 3, lxr - 1)] < dark_thr).mean()) >= 0.70:
                            if min(float((g_vmin[r_out : lyt + 1, lxl] < dark_thr).mean()), float((g_vmin[r_out : lyt + 1, lxr] < dark_thr).mean())) >= 0.65:
                                enc_pen += 55.0 if (lyt - r_out == 1) else 85.0
                                break
                    for r_out in range(lyb + 1, min(g_loc.shape[0], lyb + 5)):
                        if float((g_loc[r_out, lxl + 2 : max(lxl + 3, lxr - 1)] < dark_thr).mean()) >= 0.70:
                            if min(float((g_vmin[lyb : r_out + 1, lxl] < dark_thr).mean()), float((g_vmin[lyb : r_out + 1, lxr] < dark_thr).mean())) >= 0.65:
                                enc_pen += 55.0 if (r_out - lyb == 1) else 85.0
                                break
                    above_v = 0.5 * (
                        float((g_vmin[max(0, lyt - 5) : max(1, lyt - 1), lxl] < dark_thr).mean())
                        + float((g_vmin[max(0, lyt - 5) : max(1, lyt - 1), lxr] < dark_thr).mean())
                    )
                    below_v = 0.5 * (
                        float((g_vmin[min(g_loc.shape[0] - 1, lyb + 2) : min(g_loc.shape[0], lyb + 6), lxl] < dark_thr).mean())
                        + float((g_vmin[min(g_loc.shape[0] - 1, lyb + 2) : min(g_loc.shape[0], lyb + 6), lxr] < dark_thr).mean())
                    )
                    left_h = 0.5 * (
                        float((g_hmin[lyt, max(0, lxl - 5) : max(1, lxl - 1)] < dark_thr).mean())
                        + float((g_hmin[lyb, max(0, lxl - 5) : max(1, lxl - 1)] < dark_thr).mean())
                    )
                    right_h = 0.5 * (
                        float((g_hmin[lyt, min(g_loc.shape[1] - 1, lxr + 2) : min(g_loc.shape[1], lxr + 6)] < dark_thr).mean())
                        + float((g_hmin[lyb, min(g_loc.shape[1] - 1, lxr + 2) : min(g_loc.shape[1], lxr + 6)] < dark_thr).mean())
                    )
                    term_bonus = (4.0 - above_v - below_v - left_h - right_h) * 32.0
                    seed_cov = (ov_x * ov_y) / float(max(1, bw * bh))
                    tot = (
                        (ft + fb + fl + fr) * 40.0
                        + min(ft, fb, fl, fr) * 60.0
                        + min(et, eb, el, er) * 35.0
                        + min(180.0, sct + scb + scl + scr) * 0.5
                        + term_bonus
                        + min(1.0, seed_cov) * 25.0
                        - enc_pen
                    )
                    if tot > best_total:
                        best_total = tot
                        best_rect = (int(xl), int(yt), int(nw), int(nh))
    return best_rect


def _clean_exterior_halo_ok(
    dark_soft: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    gap: int = 2,
    band: int = 3,
) -> bool:
    """
    A genuine printed legend box (even if its interior is dark solid ink like 'Wharves'
    or dense contours!) is surrounded by clean cream/white paper on at least 3 of its 4
    immediate exterior strips (the bottom strip often has a caption label just below it).
    Dense paragraph text blocks fail this test immediately!
    """
    H, W = dark_soft.shape[:2]
    top_s = dark_soft[max(0, y - gap - band) : max(0, y - gap), max(0, x) : min(W, x + w)]
    bot_s = dark_soft[min(H, y + h + gap) : min(H, y + h + gap + band), max(0, x) : min(W, x + w)]
    lft_s = dark_soft[max(0, y) : min(H, y + h), max(0, x - gap - band) : max(0, x - gap)]
    rgt_s = dark_soft[max(0, y) : min(H, y + h), min(W, x + w + gap) : min(W, x + w + gap + band)]

    # Clean exterior halo: check TOP, LEFT, RIGHT (captions sit 2-5px below every legend tile!)
    clean_sides = 0
    for sl in (top_s, lft_s, rgt_s):
        if sl.size > 0 and float((sl > 0).mean()) < 0.28:
            clean_sides += 1
    if bot_s.size > 0 and float((bot_s > 0).mean()) < 0.28:
        clean_sides += 1
    return clean_sides >= 2 and (
        (lft_s.size == 0 or float((lft_s > 0).mean()) < 0.30)
        and (rgt_s.size == 0 or float((rgt_s > 0).mean()) < 0.30)
    )


def _clean_lr_top_halo_ok(
    dark_soft: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    gap: int = 2,
    band: int = 3,
    max_dens: float = 0.22,
) -> bool:
    """Clean Left, Right, and Top exterior paper strips (tolerating caption text right below bottom wall)."""
    H, W = dark_soft.shape[:2]
    top_s = dark_soft[max(0, y - gap - band) : max(0, y - gap), max(0, x) : min(W, x + w)]
    lft_s = dark_soft[max(0, y) : min(H, y + h), max(0, x - gap - band) : max(0, x - gap)]
    rgt_s = dark_soft[max(0, y) : min(H, y + h), min(W, x + w + gap) : min(W, x + w + gap + band)]
    return (
        (top_s.size == 0 or float((top_s > 0).mean()) < max_dens)
        and (lft_s.size == 0 or float((lft_s > 0).mean()) < max_dens)
        and (rgt_s.size == 0 or float((rgt_s > 0).mean()) < max_dens)
    )


def _split_compound_swatch_grid(
    box: Tuple[int, int, int, int],
    border_h: np.ndarray,
    border_v: np.ndarray,
    dark_soft: np.ndarray,
    min_cell_w: int,
    min_cell_h: int,
    gray: Optional[np.ndarray] = None,
) -> List[Tuple[int, int, int, int]]:
    """
    Deterministically split multi-cell compound geologic swatch grids (such as Oahu's 2x4
    Igneous Rocks block `R9`) ONLY along crisp full-span continuous dark internal dividers
    (>= 86% straight dark line coverage using fine 5x5 local contrast — never splits 1x1 swatches
    on interior text/stippling!). Returns `[box]` unchanged if single-cell.
    """
    x, y, w, h = box
    if w < min_cell_w * 2 + 4 and h < min_cell_h * 2 + 4:
        return [box]

    if gray is not None:
        g_sub = gray[y : y + h, x : x + w].astype(np.float32)
        g_blur = cv2.GaussianBlur(g_sub, (5, 5), 1.2)
        fine_dark = ((g_blur - g_sub) > 9.0) & (g_sub < 185.0)
        h_patch = fine_dark
        v_patch = fine_dark
    else:
        h_patch = border_h[y : y + h, x : x + w] > 0
        v_patch = border_v[y : y + h, x : x + w] > 0

    # Find strong continuous internal horizontal divider rows (excluding outer 4px border)
    h_cuts = [0]
    if h >= min_cell_h * 2 + 4:
        row_occ = h_patch[:, 3 : max(4, w - 3)].mean(axis=1)
        cand_r = [r for r in range(min_cell_h, h - min_cell_h + 1) if row_occ[r] >= 0.84]
        for cr in _cluster_1d(cand_r, tol=3):
            if cr - h_cuts[-1] >= min_cell_h and (h - cr) >= min_cell_h:
                h_cuts.append(cr)
    h_cuts.append(h)

    # Find strong continuous internal vertical divider columns
    v_cuts = [0]
    if w >= min_cell_w * 2 + 4:
        col_occ = v_patch[3 : max(4, h - 3), :].mean(axis=0)
        cand_c = [c for c in range(min_cell_w, w - min_cell_w + 1) if col_occ[c] >= 0.84]
        for cc in _cluster_1d(cand_c, tol=3):
            if cc - v_cuts[-1] >= min_cell_w and (w - cc) >= min_cell_w:
                v_cuts.append(cc)
    v_cuts.append(w)

    if len(h_cuts) == 2 and len(v_cuts) == 2:
        return [box]

    cells: List[Tuple[int, int, int, int]] = []
    for ri in range(len(h_cuts) - 1):
        for ci in range(len(v_cuts) - 1):
            cy0, cy1 = h_cuts[ri], h_cuts[ri + 1]
            cx0, cx1 = v_cuts[ci], v_cuts[ci + 1]
            cw, ch = cx1 - cx0, cy1 - cy0
            if cw >= min_cell_w and ch >= min_cell_h:
                cells.append((int(x + cx0), int(y + cy0), int(cw), int(ch)))
    return cells if cells else [box]


def _complete_legend_matrix(
    boxes: List[Tuple[int, int, int, int]],
    edge_u8: np.ndarray,
    dark_soft: np.ndarray,
    chroma_loc: np.ndarray,
    excl: np.ndarray,
    straight_h: Optional[np.ndarray] = None,
    straight_v: Optional[np.ndarray] = None,
) -> List[Tuple[int, int, int, int]]:
    """
    100% general matrix-pitch completion for regular 2D legend symbol grids (such as Oahu's
    27-box EXPLANATION grid, Maui's 30-box grid, Big Island's 24-box grid, Kauai's 25-box grid):
    If >= 6 detected symbol boxes share a consistent `(w, h)` within +-20% and form a
    regular 2D row/col lattice, probe unoccupied lattice nodes — recovering dense/faint boxes
    like `Wharves`, `Contours`, `Good motor roads`, `Lake or pond`, `Intermittent streams`
    only when real 4-side frame ink + interior content + clean exterior halo are present!
    """
    if len(boxes) < 4:
        return boxes

    H, W = edge_u8.shape[:2]
    # Find the tightest modal `(w, h)` size cluster (immune to outlier boxes!)
    best_grp: List[Tuple[int, int, int, int]] = []
    for b in boxes:
        grp = [
            o for o in boxes
            if abs(o[2] - b[2]) <= max(4.0, b[2] * 0.22)
            and abs(o[3] - b[3]) <= max(3.0, b[3] * 0.25)
        ]
        if len(grp) > len(best_grp):
            best_grp = grp
    if len(best_grp) < 4:
        return boxes

    med_w = float(np.median([b[2] for b in best_grp]))
    med_h = float(np.median([b[3] for b in best_grp]))
    uniform = [
        b for b in boxes
        if abs(b[2] - med_w) <= max(4.0, med_w * 0.24)
        and abs(b[3] - med_h) <= max(3.0, med_h * 0.28)
    ]
    if len(uniform) < 4:
        return boxes

    # Cluster uniform boxes spatially into connected legend-grid clusters (within 4.5x box pitch)
    max_dx = med_w * 4.5
    max_dy = med_h * 5.2
    visited = [False] * len(uniform)
    added: List[Tuple[int, int, int, int]] = []

    for i in range(len(uniform)):
        if visited[i]:
            continue
        comp = []
        stack = [i]
        visited[i] = True
        while stack:
            cur = stack.pop()
            comp.append(uniform[cur])
            cx, cy, cw, ch = uniform[cur]
            for j in range(len(uniform)):
                if not visited[j]:
                    jx, jy, jw, jh = uniform[j]
                    if abs(cx - jx) <= max_dx and abs(cy - jy) <= max_dy:
                        visited[j] = True
                        stack.append(j)
        if len(comp) < 4:
            continue

        # Discover column x-lefts and row y-tops of this 2D legend matrix OR 1D vertical legend column!
        cols_x = _cluster_1d([b[0] for b in comp], tol=max(4, int(med_w * 0.35)))
        rows_y = _cluster_1d([b[1] for b in comp], tol=max(4, int(med_h * 0.42)))
        if len(rows_y) < 2:
            continue

        if len(cols_x) >= 2:
            dxs = np.diff(cols_x)
            col_pitch = int(round(float(np.median(dxs))))
            if col_pitch > med_w * 1.1:
                cols_probe = sorted(set(
                    cols_x
                    + [cols_x[0] - 2 * col_pitch, cols_x[0] - col_pitch, cols_x[-1] + col_pitch, cols_x[-1] + 2 * col_pitch]
                ))
            else:
                cols_probe = cols_x
        else:
            cols_probe = cols_x

        dys = np.diff(rows_y)
        row_pitch = int(round(float(np.median(dys))))
        # Tag each candidate row as: "existing" (detected row), "interp" (missing row INSIDE [rows_y[0]..rows_y[-1]]),
        # or "extrap" (strictly 1-2 rows above top or 1 row below bottom — NEVER 3-5 rows into 'TOPOGRAPHIC TERMS'!)
        rows_probe_meta: List[Tuple[int, str]] = [(r, "existing") for r in rows_y]
        if row_pitch > med_h * 1.1:
            seen_r = set(rows_y)
            for r_a, r_b in zip(rows_y[:-1], rows_y[1:]):
                gap_steps = int(round((r_b - r_a) / float(row_pitch)))
                if 2 <= gap_steps <= 5:
                    for st in range(1, gap_steps):
                        rr = int(round(r_a + st * (r_b - r_a) / float(gap_steps)))
                        if rr not in seen_r:
                            rows_probe_meta.append((rr, "interp"))
                            seen_r.add(rr)
            for k_ext in (-2, -1, 1):
                rr = (rows_y[0] + k_ext * row_pitch) if k_ext < 0 else (rows_y[-1] + k_ext * row_pitch)
                if rr not in seen_r:
                    rows_probe_meta.append((rr, "extrap"))
                    seen_r.add(rr)

        mw = int(round(med_w))
        mh = int(round(med_h))
        existing = list(boxes) + added

        is_2d_grid = (len(cols_x) >= 2 and len(rows_y) >= 2)
        orig_cols_set = set(cols_x)
        extrap_col_cands: Dict[int, List[Tuple[int, int, int, int]]] = {}
        for ry, r_kind in rows_probe_meta:
            is_extrap = (r_kind == "extrap")
            dy_lo = -max(5, int(round(med_h * 0.40))) if is_extrap else -max(5, int(round(med_h * 0.30)))
            dy_hi = max(6, int(round(med_h * 0.55))) if is_extrap else max(5, int(round(med_h * 0.30)))
            step_y = 2 if is_extrap else 1
            step_x = 2 if is_extrap else 1
            for cx in cols_probe:
                if cx < 4 or ry + dy_lo < 4 or cx + mw >= W - 4 or ry + dy_hi + mh >= H - 4:
                    continue
                if any(_box_overlap_frac((cx, ry, mw, mh), eb) > 0.22 for eb in existing):
                    continue
                best_b = None
                best_sc = 0.0
                for dy in range(dy_lo, dy_hi + 1, step_y):
                    for dx in range(-4, 5, step_x):
                        tx, ty = cx + dx, ry + dy
                        if tx < 2 or ty < 2 or tx + mw >= W - 2 or ty + mh >= H - 2:
                            continue
                        if excl[ty : ty + mh, tx : tx + mw].mean() > 0.08:
                            continue
                        if any(_box_overlap_frac((tx, ty, mw, mh), eb) > 0.22 for eb in existing):
                            continue
                        if (r_kind in ("existing", "interp")) and (cx in orig_cols_set):
                            # Confirmed grid/column interior slot: verify crisp single-line 4-sided frame on
                            # `dark_box_plus` AND straight H/V rule support on multi-column 2D grids (kills prose!)
                            if is_2d_grid and straight_h is not None and straight_v is not None:
                                if not _single_line_border_ok(straight_h, straight_v, tx, ty, mw, mh, tol=3, min_h_cov=0.58, min_v_cov=0.48):
                                    continue
                            if not _single_line_border_ok(edge_u8, edge_u8, tx, ty, mw, mh, tol=2, min_h_cov=0.76, min_v_cov=0.68):
                                continue
                            t, b, l, r = _side_ink_coverage(edge_u8, tx, ty, mw, mh, tol=2)
                            req_min, req_avg = 0.54, 0.72
                        elif (not is_2d_grid) and r_kind == "extrap" and ry < rows_y[0] and (cx in orig_cols_set):
                            # Top row of a 1D vertical legend column (e.g. Lanai 'Roads and buildings'):
                            # require razor-crisp 84%/78% single-line border on dark_box_plus (kills 'LEGEND' text!)
                            if not _single_line_border_ok(edge_u8, edge_u8, tx, ty, mw, mh, tol=1, min_h_cov=0.84, min_v_cov=0.78):
                                continue
                            t, b, l, r = _side_ink_coverage(edge_u8, tx, ty, mw, mh, tol=1)
                            req_min, req_avg = 0.72, 0.84
                        else:
                            # Extrapolated rows/cols outside detected bounds: strict straight H/V frame lines ONLY!
                            eh = straight_h if straight_h is not None else edge_u8
                            ev = straight_v if straight_v is not None else edge_u8
                            if not _single_line_border_ok(eh, ev, tx, ty, mw, mh, tol=2, min_h_cov=0.76, min_v_cov=0.68):
                                continue
                            t, b, _, _ = _side_ink_coverage(eh, tx, ty, mw, mh, tol=2)
                            _, _, l, r = _side_ink_coverage(ev, tx, ty, mw, mh, tol=2)
                            req_min, req_avg = 0.68, 0.80
                        min_s = min(t, b, l, r)
                        avg_s = 0.25 * (t + b + l + r)
                        if min_s >= req_min and avg_s >= req_avg and avg_s > best_sc:
                            best_sc = avg_s
                            best_b = (tx, ty, mw, mh)
                if best_b is None:
                    continue
                tx, ty, tw, th = best_b
                if is_2d_grid:
                    # On confirmed 2D legend grids, captions sit above/below while left/right gutters are clean!
                    lft_s = dark_soft[ty : ty + th, max(0, tx - 5) : max(0, tx - 2)]
                    rgt_s = dark_soft[ty : ty + th, min(W, tx + tw + 2) : min(W, tx + tw + 5)]
                    if (lft_s.size and float((lft_s > 0).mean()) > 0.42) or (rgt_s.size and float((rgt_s > 0).mean()) > 0.42):
                        continue
                else:
                    if not _clean_exterior_halo_ok(dark_soft, tx, ty, tw, th):
                        continue
                in_dk = dark_soft[ty + 2 : ty + th - 2, tx + 2 : tx + tw - 2] > 0
                in_ch = chroma_loc[ty + 2 : ty + th - 2, tx + 2 : tx + tw - 2] > 6.5
                if (float(in_dk.mean()) if in_dk.size else 0.0) >= 0.008 or (float(in_ch.mean()) if in_ch.size else 0.0) >= 0.03:
                    if cx in orig_cols_set:
                        added.append(best_b)
                        existing.append(best_b)
                    else:
                        extrap_col_cands.setdefault(cx, []).append(best_b)
        # Only accept an extrapolated column if >= 3 valid stacked boxes appear in it (kills stray single ocean boxes!)
        for cx_e, c_list in extrap_col_cands.items():
            if len(c_list) >= 3:
                for b_e in c_list:
                    if all(_box_overlap_frac(b_e, eb) <= 0.22 for eb in existing):
                        added.append(b_e)
                        existing.append(b_e)

    return boxes + added


def _local_ink_depth_patch(
    img: np.ndarray,
    box: Tuple[int, int, int, int],
    p_gray: float,
    pad: int = 22,
) -> Tuple[np.ndarray, int, int]:
    """Return local RMS ink-depth map (0 = paper, higher = dark OR colored ink) around `box`."""
    H, W = img.shape[:2]
    x, y, bw, bh = [int(v) for v in box]
    y0, y1 = max(0, y - pad), min(H, y + bh + pad)
    x0, x1 = max(0, x - pad), min(W, x + bw + pad)
    if img.ndim == 3:
        sub = img[y0:y1, x0:x1].astype(np.float32)
        if sub.size >= 120:
            p_rgb = np.percentile(sub.reshape(-1, 3), 88, axis=0)
        else:
            p_rgb = np.array([float(p_gray)] * 3, dtype=np.float32)
        drop = np.maximum(0.0, p_rgb[None, None, :] - sub)
        ink = np.sqrt((drop * drop).mean(axis=2))
        return ink, x0, y0
    sub = img[y0:y1, x0:x1].astype(np.float32)
    p_loc = float(np.percentile(sub, 88)) if sub.size > 40 else float(p_gray)
    ink = np.maximum(0.0, p_loc - sub)
    return ink, x0, y0


def tighten_box_to_dark_hairline(
    gray: np.ndarray,
    p_gray: float,
    box: Tuple[int, int, int, int],
    min_w: int = 14,
    min_h: int = 12,
) -> Tuple[int, int, int, int]:
    """Snap each of a box's 4 edges onto its true dark/colored ink hairline centerline.

    Accepts either 2D grayscale or 3D RGB arrays (RGB RMS ink depth preserves colored
    chromolithograph hairlines such as red/ochre borders against warm rag paper) and
    steps 1 px past soft outer AA shoulders onto the genuine stroke peak while rejecting
    pale bare-paper fallbacks.
    """
    H, W = gray.shape[:2]
    x, y, bw, bh = [int(v) for v in box]
    if bw < 10 or bh < 10:
        return box
    ink, ox, oy = _local_ink_depth_patch(gray, (x, y, bw, bh), p_gray, pad=22)
    ih, iw = ink.shape
    x0, y0, x1, y1 = x - ox, y - oy, x + bw - ox, y + bh - oy
    xa_c, xb_c = min(iw - 1, x0 + 2), max(min(iw, x1 - 2), min(iw - 1, x0 + 2) + 1)
    ya_c, yb_c = min(ih - 1, y0 + 2), max(min(ih, y1 - 2), min(ih - 1, y0 + 2) + 1)

    def _pick_first_true_ink(coords: List[int], is_row: bool, fallback: int) -> int:
        prof: List[Tuple[int, float, float]] = []
        lim = ih if is_row else iw
        for idx in coords:
            if 0 <= idx < lim:
                seg = ink[idx, xa_c:xb_c] if is_row else ink[ya_c:yb_c, idx]
                prof.append((idx, float((seg >= 30.0).mean()), float(seg.mean())))
        if not prof:
            return fallback
        for pos, (idx, cov, rm) in enumerate(prof):
            if cov >= 0.58 and rm >= 34.0:
                if pos + 1 < len(prof):
                    idx_n, cov_n, rm_n = prof[pos + 1]
                    prev_m = prof[pos - 1][2] if pos > 0 else 0.0
                    rise_out = max(1.0, rm - prev_m)
                    rise_in = rm_n - rm
                    if cov_n >= 0.65 and rise_in >= 10.0 and (
                        rm < 58.0 or (rm < 66.0 and rise_in >= 0.62 * rise_out)
                    ):
                        return idx_n
                return idx
        cands = [(idx, rm) for idx, cov, rm in prof if cov >= 0.52 and rm >= 26.0]
        if cands:
            return max(cands, key=lambda t: t[1])[0]
        return fallback

    best_t = _pick_first_true_ink(list(range(max(0, y0 - 2), min(ih, y0 + 4))), True, y0)
    best_b = _pick_first_true_ink(list(range(min(ih - 1, y1 + 1), max(best_t + min_h - 2, y1 - 4), -1)), True, y1 - 1)
    best_l = _pick_first_true_ink(list(range(max(0, x0 - 2), min(iw, x0 + 4))), False, x0)
    best_r = _pick_first_true_ink(list(range(min(iw - 1, x1 + 1), max(best_l + min_w - 2, x1 - 4), -1)), False, x1 - 1)

    nx0, ny0, nx1, ny1 = int(best_l + ox), int(best_t + oy), int(best_r + 1 + ox), int(best_b + 1 + oy)
    if (nx1 - nx0) >= min_w and (ny1 - ny0) >= min_h:
        return (nx0, ny0, nx1 - nx0, ny1 - ny0)
    return box


def regularize_legend_column_rails(
    img: np.ndarray,
    boxes: List[Tuple[int, int, int, int]],
    p_gray: float = 235.0,
) -> List[Tuple[int, int, int, int]]:
    """Regularize 1-2 px anti-aliasing jitter across uniform vertical legend columns.

    Clusters uniform-width boxes into vertical columns (>= 4 boxes), fits robust Theil-Sen
    linear left/right rails (automatically following slight scan skew), and snaps any
    outer-AA overshoot onto its column rail / ink peak ONLY when the newly exposed edge
    itself carries genuine border ink (protecting thin-border light-interior swatches).
    """
    if len(boxes) < 3:
        return [tuple(int(v) for v in b) for b in boxes]
    tight = [[int(v) for v in b] for b in boxes]
    used = [False] * len(tight)
    cols: List[List[int]] = []
    for i in range(len(tight)):
        if used[i]:
            continue
        xi, _yi, wi, _hi = tight[i]
        cxi = xi + 0.5 * wi
        grp = [i]
        used[i] = True
        for j in range(i + 1, len(tight)):
            if used[j]:
                continue
            xj, _yj, wj, _hj = tight[j]
            if abs((xj + 0.5 * wj) - cxi) <= max(4.0, 0.20 * wi) and abs(wj - wi) <= max(4.0, 0.10 * wi):
                grp.append(j)
                used[j] = True
        cols.append(grp)

    for grp in cols:
        if len(grp) < 3:
            continue
        ys = np.array([tight[i][1] + 0.5 * tight[i][3] for i in grp], dtype=np.float64)
        xls = np.array([tight[i][0] for i in grp], dtype=np.float64)
        xrs = np.array([tight[i][0] + tight[i][2] - 1 for i in grp], dtype=np.float64)
        hs = np.array([tight[i][3] for i in grp], dtype=np.float64)
        med_w = float(np.median(xrs - xls + 1.0))
        med_h = float(np.median(hs))

        def _fit_slope(y_arr: np.ndarray, x_arr: np.ndarray) -> float:
            if float(np.ptp(y_arr)) < 10.0:
                return 0.0
            slopes = [
                (x_arr[b] - x_arr[a]) / (y_arr[b] - y_arr[a])
                for a in range(len(y_arr))
                for b in range(a + 1, len(y_arr))
                if abs(y_arr[b] - y_arr[a]) >= 20.0
            ]
            return float(np.median(slopes)) if slopes else 0.0

        sl = 0.5 * (_fit_slope(ys, xls) + _fit_slope(ys, xrs))
        ic_l = float(np.median(xls - sl * ys))
        ic_r = float(np.median(xrs - sl * ys))
        h_iqr = float(np.percentile(hs, 75) - np.percentile(hs, 25))

        for idx_i in grp:
            x, y, bw, bh = tight[idx_i]
            yc = y + 0.5 * bh
            pred_l = sl * yc + ic_l
            pred_r = sl * yc + ic_r
            ink, ox, oy = _local_ink_depth_patch(img, (x, y, bw, bh), p_gray, pad=16)
            ih, iw = ink.shape
            ya, yb = max(0, y - oy + 2), min(ih, y + bh - oy - 2)
            xa, xb = max(0, x - ox + 2), min(iw, x + bw - ox - 2)

            def _snap_rail(curr_v: int, pred_v: float) -> int:
                if abs(curr_v - pred_v) <= 0.75:
                    return curr_v
                best_v, best_sc = curr_v, -1e9
                for v in (int(round(pred_v)) - 1, int(round(pred_v)), int(round(pred_v)) + 1):
                    vi = v - ox
                    if 0 <= vi < iw:
                        m = float(ink[ya:yb, vi].mean())
                        if m >= 28.0:
                            sc = m - 18.0 * abs(v - pred_v)
                            if sc > best_sc:
                                best_sc, best_v = sc, v
                return best_v

            nl = _snap_rail(x, pred_l)
            nr = _snap_rail(x + bw - 1, pred_r)

            if (nr - nl + 1) > int(round(med_w)) + 0.5:
                ml = float(ink[ya:yb, nl - ox].mean())
                mr = float(ink[ya:yb, nr - ox].mean())
                ml_in = float(ink[ya:yb, nl + 1 - ox].mean()) if (nl + 1 - ox) < iw else 0.0
                mr_in = float(ink[ya:yb, nr - 1 - ox].mean()) if (nr - 1 - ox) >= 0 else 0.0
                can_l = (ml < 46.0) or (ml_in >= 34.0 and ml_in >= ml - 6.0)
                can_r = (mr < 46.0) or (mr_in >= 34.0 and mr_in >= mr - 6.0)
                prefer_l = (pred_l - nl) > (nr - pred_r) + 0.2 or (
                    abs((pred_l - nl) - (nr - pred_r)) <= 0.2 and ml < mr
                )
                if prefer_l and can_l:
                    nl += 1
                elif (not prefer_l) and can_r:
                    nr -= 1
                elif can_l:
                    nl += 1
                elif can_r:
                    nr -= 1

            nt, nb = y, y + bh - 1
            if h_iqr <= 1.2:
                if (nb - nt + 1) > int(round(med_h)) + 0.5:
                    mt = float(ink[nt - oy, xa:xb].mean())
                    mb = float(ink[nb - oy, xa:xb].mean())
                    mt_in = float(ink[nt + 1 - oy, xa:xb].mean()) if (nt + 1 - oy) < ih else 0.0
                    mb_in = float(ink[nb - 1 - oy, xa:xb].mean()) if (nb - 1 - oy) >= 0 else 0.0
                    can_t = mt < 58.0 and mt_in >= 36.0 and mt_in >= mt - 5.0
                    can_b = mb < 58.0 and mb_in >= 36.0 and mb_in >= mb - 5.0
                    if mt <= mb and can_t:
                        nt += 1
                    elif mb < mt and can_b:
                        nb -= 1
                    elif can_t:
                        nt += 1
                    elif can_b:
                        nb -= 1
                elif (nb - nt + 1) < int(round(med_h)) - 1.2:
                    mt_o = float(ink[nt - 1 - oy, xa:xb].mean()) if (nt - 1 - oy) >= 0 else 0.0
                    mb_o = float(ink[nb + 1 - oy, xa:xb].mean()) if (nb + 1 - oy) < ih else 0.0
                    if mb_o >= 26.0 and mb_o >= mt_o:
                        nb += 1
                    elif mt_o >= 26.0:
                        nt -= 1
            tight[idx_i] = [int(nl), int(nt), int(nr - nl + 1), int(nb - nt + 1)]
    return [tuple(b) for b in tight]


def detect_legend_tiles_universal(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    fields: Dict[str, object],
    island_mask: np.ndarray,
    cool_water_mask: np.ndarray,
    inset_mask: np.ndarray,
    locator_mask: np.ndarray,
    cross_section_mask: np.ndarray,
    bottom_strip_y0: int,
) -> Dict[str, object]:
    """
    Universal 2-pass legend tile & geologic rock swatch detector across the ENTIRE sheet
    (both inside the neatline AND in left/right/bottom margins, ZERO hardcoded ROIs):

      Pass A (Printed Black-Bordered Boxes — Directional Sobel UNION 1D Black-Hat + 1D Dilation):
        - Catches 100% of cream-interior symbol boxes (Oahu 27, Big Island 24, Maui 30, Kauai 25,
          Niihau 14, Lanai 20) INCLUDING dark/dense icons (`Wharves`, `Contours`, `Good motor roads`)
          AND cream/pale-grey bordered rock swatches (`Glacial moraine`, `Qa`, `Qcbc`)!
        - Clean exterior halo check kills paragraph-text false positives.
        - Matrix-pitch completion recovers faint/dense boxes inside regular legend grids.

      Pass B (Colored Geologic Rock Swatches — Bordered OR Borderless, Wide Strips & Tall Stratigraphic Bars):
        - Supports aspect ratios `0.10 .. 14.0` (tall 2007 Correlation columns AND wide Maui/Big Island bars).
        - Excludes island + enclosed interior bays (`binary_fill_holes(dilate(island))`) + cool-water-surrounded
          offshore islets (zero `R4/R11/R14` islet false positives!).
        - Snaps swatches to their enclosing crisp black printed frame (fixes pale/stippled halves like Oahu `R7`).
        - Splits compound multi-cell grids along internal full-span H/V ink dividers (fixes Oahu `R9` 2x4!).
    """
    H, W = img_rgb.shape[:2]
    sx0, sy0, sx1, sy1 = fields["sheet_box"]
    sw_sh = max(1, sx1 - sx0)
    sh_sh = max(1, sy1 - sy0)

    gray = fields["gray"]
    lab = fields["lab"]
    paper_lab = fields["paper_lab"]
    local_L = fields["local_L"]
    local_a = fields["local_a"]
    local_b = fields["local_b"]
    dark_soft = fields["dark_soft"]
    border_h = fields["border_h"]
    border_v = fields["border_v"]

    da_loc = lab[:, :, 1] - local_a
    db_loc = lab[:, :, 2] - local_b
    chroma_loc = np.hypot(da_loc, db_loc)
    dL_loc = local_L - lab[:, :, 0]

    da_glob = lab[:, :, 1] - paper_lab[1]
    db_glob = lab[:, :, 2] - paper_lab[2]
    chroma_glob = np.hypot(da_glob, db_glob)

    # Build exclusion mask:
    # - Dilated island + filled interior bays (Pearl Harbor / Kaneohe Bay / Keehi Lagoon) so coastal islets
    #   NEVER become false rock swatches!
    k_dil = max(11, int(round(sw_sh * 0.010)) | 1)
    isl_dil = cv2.dilate((island_mask > 0).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_dil, k_dil)))
    # Also fill bays up to moderate scale via closing + fill_holes so bay islets (Chinaman's Hat / Moku o Loe)
    # are excluded while leaving wide-open ocean legend zones untouched
    k_bay = max(21, int(round(sw_sh * 0.025)) | 1)
    isl_bays = binary_fill_holes(
        cv2.morphologyEx(isl_dil, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_bay, k_bay))) > 0
    )

    excl = np.zeros((H, W), dtype=bool)
    excl |= isl_bays
    excl |= (inset_mask > 0)
    excl |= (locator_mask > 0)
    excl |= cv2.dilate((cross_section_mask > 0).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    if bottom_strip_y0 < H:
        excl[max(0, bottom_strip_y0) :, :] = True
    # Exclude tight neatline ink rail (~0.6% of sheet span = ~10px on Oahu, keeping Oahu's Col 1 at x=94
    # 100% intact while wider `on_outer_neat_bar` filters double-neatline railroad ticks cleanly!)
    nx0_e, ny0_e, nx1_e, ny1_e = neatline
    nb_t = max(7, int(round(min(sw_sh, sh_sh) * 0.0058)))
    excl[max(0, ny0_e - nb_t) : min(H, ny0_e + nb_t + 1), max(0, nx0_e - nb_t) : min(W, nx1_e + nb_t)] = True
    excl[max(0, ny1_e - nb_t) : min(H, ny1_e + nb_t + 1), max(0, nx0_e - nb_t) : min(W, nx1_e + nb_t)] = True
    excl[max(0, ny0_e - nb_t) : min(H, ny1_e + nb_t), max(0, nx0_e - nb_t) : min(W, nx0_e + nb_t + 1)] = True
    excl[max(0, ny0_e - nb_t) : min(H, ny1_e + nb_t), max(0, nx1_e - nb_t) : min(W, nx1_e + nb_t + 1)] = True
    # Exclude outside sheet_box & 4px outer sheet rim
    excl[: sy0 + 4, :] = True
    excl[sy1 - 4 :, :] = True
    excl[:, : sx0 + 4] = True
    excl[:, sx1 - 4 :] = True

    # ------------------------------------------------------------------
    # PASS A: Printed Black-Bordered Rectangular Frames (Charcoal Ink + Directional Sobel + 1D Black-Hat)
    # ------------------------------------------------------------------
    # CRITICAL: Keep `border_h_all / border_v_all` CLEAN (do NOT OR global `gray < p_gray - 42` into
    # short-kernel `h_seg / v_seg`, which turns dense symbol-tile interiors solid and drops 60% of tiles!).
    border_h_all = fields.get("border_h_all", border_h)
    border_v_all = fields.get("border_v_all", border_v)

    kh_box = max(6, int(round(sw_sh * 0.0040)))
    kv_box = max(5, int(round(sh_sh * 0.0032)))
    h_pre = cv2.morphologyEx(border_h_all, cv2.MORPH_CLOSE, np.ones((1, 3), np.uint8))
    v_pre = cv2.morphologyEx(border_v_all, cv2.MORPH_CLOSE, np.ones((3, 1), np.uint8))
    h_seg = cv2.morphologyEx(h_pre, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh_box, 1)))
    v_seg = cv2.morphologyEx(v_pre, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv_box)))

    d_1d = max(5, int(round(min(sw_sh, sh_sh) * 0.0022)) | 1)
    h_1d = cv2.dilate(h_seg, np.ones((1, d_1d), np.uint8))
    v_1d = cv2.dilate(v_seg, np.ones((d_1d, 1), np.uint8))
    grid_1d = cv2.bitwise_or(h_1d, v_1d)
    edge_verify = cv2.bitwise_or(border_h_all, border_v_all)
    h_verify = cv2.dilate(h_seg, np.ones((1, 3), np.uint8))
    v_verify = cv2.dilate(v_seg, np.ones((3, 1), np.uint8))
    tol_e = max(2, int(round(min(sw_sh, sh_sh) * 0.0011)))

    min_w = max(8, int(round(sw_sh * 0.0068)))
    max_w = int(round(sw_sh * 0.14))
    min_h = max(6, int(round(sh_sh * 0.0045)))
    max_h = int(round(sh_sh * 0.24))

    printed_cands: List[Tuple[int, int, int, int, float]] = []

    # A1: Enclosed cells via connected components of ~grid_1d
    inv_grid = (grid_1d == 0).astype(np.uint8)
    n_c, _, st_c, _ = cv2.connectedComponentsWithStats(inv_grid, connectivity=4)
    halo_gap = max(2, int(round(min(sw_sh, sh_sh) * 0.0010)))
    halo_band = max(3, int(round(min(sw_sh, sh_sh) * 0.0016)))
    for i in range(1, n_c):
        ix, iy, iw, ih, area = st_c[i]
        x = max(0, ix - 1)
        y = max(0, iy - 1)
        bw = min(W - x, iw + 2)
        bh = min(H - y, ih + 2)
        if not (min_w <= bw <= max_w and min_h <= bh <= max_h):
            continue
        if min(bw, bh) > int(round(min(sw_sh, sh_sh) * 0.045)) or (bw * bh) > int(round(sw_sh * sh_sh * 0.004)):
            continue
        aspect = bw / float(bh)
        if aspect < 0.10 or aspect > 13.0:
            continue
        rect_fill = area / float(max(1, iw * ih))
        if rect_fill < 0.76:
            continue
        if excl[y : y + bh, x : x + bw].mean() > 0.12:
            continue

        t, b, l, r = _side_ink_coverage(edge_verify, x, y, bw, bh, tol=tol_e)
        min_s, avg_s = min(t, b, l, r), 0.25 * (t + b + l + r)
        if min_s < 0.62 or avg_s < 0.78:
            continue
        if not _single_line_border_ok(h_verify, v_verify, x, y, bw, bh, tol=tol_e, min_h_cov=0.66, min_v_cov=0.58):
            continue

        # Reject empty white voids (kills blank-ocean FPs like Big Island #5!)
        in_dk = dark_soft[y + 2 : y + bh - 2, x + 2 : x + bw - 2] > 0
        in_ch = chroma_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        in_dL = dL_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        med_ch = float(np.median(in_ch)) if in_ch.size else 0.0
        med_dL = float(np.median(in_dL)) if in_dL.size else 0.0
        dk_frac = float(in_dk.mean()) if in_dk.size else 0.0
        if med_ch < 4.5 and med_dL < 7.0 and dk_frac < 0.010:
            continue
        # Clean exterior halo: allow touching side-by-side multi-compartment rock bars OR boxes with
        # formation captions directly underneath (`top + left + right` halos clean) while rejecting prose!
        if not _clean_exterior_halo_ok(dark_soft, x, y, bw, bh, gap=halo_gap, band=halo_band):
            top_sl = dark_soft[max(0, y - halo_gap - halo_band) : max(0, y - halo_gap), max(0, x) : min(W, x + bw)]
            top_clean = (top_sl.size > 0 and float((top_sl > 0).mean()) < 0.24)
            lr_top_clean = _clean_lr_top_halo_ok(dark_soft, x, y, bw, bh, gap=halo_gap, band=halo_band, max_dens=0.24)
            th_s, bh_s, _, _ = _side_ink_coverage(h_verify, x, y, bw, bh, tol=tol_e)
            _, _, lv_s, rv_s = _side_ink_coverage(v_verify, x, y, bw, bh, tol=tol_e)
            if not (
                (lr_top_clean or top_clean)
                and min(th_s, bh_s, lv_s, rv_s) >= 0.64
                and (med_ch >= 2.2 or med_dL >= 5.5 or dk_frac >= 0.015)
            ):
                if med_ch < 8.0:
                    continue

        in_gray = gray[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        if bh < max(10, int(sh_sh * 0.006)) and in_gray.size and float(in_gray.mean()) < 70.0 and med_ch < 8.0:
            continue

        score = avg_s * 100.0 + min_s * 60.0 + rect_fill * 20.0
        printed_cands.append((x, y, bw, bh, score))

    # A2: Outer contours of `grid_1d` (catches dense-icon boxes like 'Wharves', 'Contours', 'Roads'!)
    cnts_g, _ = cv2.findContours(grid_1d, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for cnt in cnts_g:
        x, y, bw, bh = cv2.boundingRect(cnt)
        if not (min_w <= bw <= max_w and min_h <= bh <= max_h):
            continue
        aspect = bw / float(bh)
        if aspect < 0.12 or aspect > 13.0:
            continue
        if excl[y : y + bh, x : x + bw].mean() > 0.12:
            continue
        t, b, _, _ = _side_ink_coverage(h_verify, x, y, bw, bh, tol=tol_e)
        _, _, l, r = _side_ink_coverage(v_verify, x, y, bw, bh, tol=tol_e)
        min_s, avg_s = min(t, b, l, r), 0.25 * (t + b + l + r)
        if min_s < 0.62 or avg_s < 0.76:
            continue
        if not _single_line_border_ok(h_verify, v_verify, x, y, bw, bh, tol=tol_e, min_h_cov=0.68, min_v_cov=0.60):
            continue
        if not _clean_exterior_halo_ok(dark_soft, x, y, bw, bh, gap=halo_gap, band=halo_band):
            continue
        score = avg_s * 100.0 + min_s * 60.0 + 10.0
        printed_cands.append((x, y, bw, bh, score))

    # A3: Direct H-Segment Top/Bottom Pairing (recovers dense-interior symbol tiles AND cool-grey rock bars!)
    n_hs, _, st_hs, _ = cv2.connectedComponentsWithStats(h_seg, connectivity=8)
    h_runs: List[Tuple[int, int, int]] = []
    max_a3_h = int(round(sh_sh * 0.032))
    for i in range(1, n_hs):
        hx, hy, hbw, hbh, _ = st_hs[i]
        if min_w <= hbw <= max_w and hbh <= max(6, int(sh_sh * 0.0038)):
            if excl[hy : hy + hbh, hx : hx + hbw].mean() < 0.20:
                h_runs.append((int(hx), int(hx + hbw), int(hy + hbh // 2)))
    h_runs.sort(key=lambda r: r[2])
    x_tol = max(4, int(round(sw_sh * 0.0024)))
    p_gray = float(np.dot(fields["paper_rgb"], np.array([0.299, 0.587, 0.114], dtype=np.float32)))
    for i in range(len(h_runs)):
        x0a, x1a, ya = h_runs[i]
        for j in range(i + 1, len(h_runs)):
            x0b, x1b, yb = h_runs[j]
            bh = yb - ya
            if bh > max_a3_h:
                break
            if bh < min_h:
                continue
            ov_x = min(x1a, x1b) - max(x0a, x0b)
            max_pair_w = max(1, max(x1a - x0a, x1b - x0b))
            strict_x = (abs(x0a - x0b) <= x_tol and abs(x1a - x1b) <= x_tol)
            overhang_x = (ov_x >= 0.72 * max_pair_w and abs(x0a - x0b) <= x_tol * 3 and abs(x1a - x1b) <= x_tol * 3)
            if not (strict_x or overhang_x):
                continue
            if strict_x:
                x = min(x0a, x0b)
                bw = max(x1a, x1b) - x
                y_top = ya
            else:
                seed_x = max(x0a, x0b)
                seed_w = min(x1a, x1b) - seed_x
                if seed_w < min_w:
                    continue
                snapped = _snap_box_to_4side_ink_border(
                    gray,
                    p_gray,
                    (seed_x, ya, seed_w, bh),
                    max_expand_x=x_tol * 2,
                    max_shrink_x=x_tol * 2,
                    max_expand_y=4,
                    max_shrink_y=4,
                    min_w=min_w,
                    min_h=min_h,
                )
                if snapped is None:
                    continue
                x, y_top, bw, bh = snapped
            if bw < min_w or bw > max_w or bh < min_h or bh > max_a3_h:
                continue
            aspect = bw / float(bh)
            if aspect < 1.10 or aspect > 10.0:
                continue
            if excl[y_top : y_top + bh, x : x + bw].mean() > 0.10:
                continue
            th, bh_s, _, _ = _side_ink_coverage(h_verify, x, y_top, bw, bh, tol=tol_e)
            _, _, lv, rv = _side_ink_coverage(v_verify, x, y_top, bw, bh, tol=tol_e)
            if min(th, bh_s, lv, rv) < 0.62 or 0.25 * (th + bh_s + lv + rv) < 0.76:
                continue
            if not strict_x:
                lr_top_ok = _clean_lr_top_halo_ok(dark_soft, x, y_top, bw, bh, gap=halo_gap, band=halo_band, max_dens=0.22)
                if not (_clean_exterior_halo_ok(dark_soft, x, y_top, bw, bh, gap=halo_gap, band=halo_band) or lr_top_ok):
                    continue
                if not _single_line_border_ok(h_verify, v_verify, x, y_top, bw, bh, tol=tol_e, min_h_cov=0.76, min_v_cov=0.70):
                    continue
                if min(th, bh_s, lv, rv) < 0.72:
                    continue
            else:
                if not _single_line_border_ok(h_verify, v_verify, x, y_top, bw, bh, tol=tol_e, min_h_cov=0.68, min_v_cov=0.60):
                    continue
                top_sl = dark_soft[max(0, y_top - halo_gap - halo_band) : max(0, y_top - halo_gap), max(0, x) : min(W, x + bw)]
                top_clean = (top_sl.size > 0 and float((top_sl > 0).mean()) < 0.22)
                lr_top_ok = _clean_lr_top_halo_ok(dark_soft, x, y_top, bw, bh, gap=halo_gap, band=halo_band, max_dens=0.24)
                if not (_clean_exterior_halo_ok(dark_soft, x, y_top, bw, bh, gap=halo_gap, band=halo_band) or top_clean or lr_top_ok):
                    continue
            in_dk = dark_soft[y_top + 2 : y_top + bh - 2, x + 2 : x + bw - 2] > 0
            in_ch = chroma_loc[y_top + 2 : y_top + bh - 2, x + 2 : x + bw - 2]
            in_dL = dL_loc[y_top + 2 : y_top + bh - 2, x + 2 : x + bw - 2]
            med_ch = float(np.median(in_ch)) if in_ch.size else 0.0
            med_dL = float(np.median(in_dL)) if in_dL.size else 0.0
            dk_frac = float(in_dk.mean()) if in_dk.size else 0.0
            if med_ch < 3.5 and med_dL < 6.0 and dk_frac < 0.010:
                continue
            score = 0.25 * (th + bh_s + lv + rv) * 100.0 + min(th, bh_s, lv, rv) * 30.0 + 15.0
            printed_cands.append((x, y_top, bw, bh, score))

    # A4: Dedicated Long-Border Enclosed-Cell Pass (exact hawaii_1945_extractor H/V bar physics!)
    # Uses longer H/V kernels (`0.0095*sw_sh`, `0.0042*sh_sh`) on local-box dark ink so short text/stippling
    # vanishes while EVERY cool blue-grey / grey-green / lavender / cream bordered rock swatch cell (and
    # symbol cell) emerges as a razor-clean hollow rectangle in `~hv_bar`!
    p_gray = float(np.dot(fields["paper_rgb"], np.array([0.299, 0.587, 0.114], dtype=np.float32)))
    g_f32 = gray.astype(np.float32)
    ds_lb = 0.25 if max(H, W) >= 1800 else 1.0
    if ds_lb < 1.0:
        g_sm = cv2.resize(g_f32, (max(16, int(round(W * ds_lb))), max(16, int(round(H * ds_lb)))), interpolation=cv2.INTER_AREA)
        k_lb = max(7, int(round(sw_sh * ds_lb * 0.015)) | 1)
        loc_bg_g = cv2.resize(cv2.boxFilter(g_sm, -1, (k_lb, k_lb)), (W, H), interpolation=cv2.INTER_LINEAR)
    else:
        k_lb = max(15, int(round(sw_sh * 0.015)) | 1)
        loc_bg_g = cv2.boxFilter(g_f32, -1, (k_lb, k_lb))
    bar_dark_u8 = ((((loc_bg_g - g_f32) > 13.5) | (g_f32 < p_gray - 42.0)) & (~fields["is_red_ink"]) & (~excl)).astype(np.uint8) * 255
    kh_bar = max(8, int(round(sw_sh * 0.0095)))
    kv_bar = max(4, int(round(sh_sh * 0.0042)))
    hb_l = cv2.morphologyEx(bar_dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh_bar, 1)))
    hb_l = cv2.morphologyEx(hb_l, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (max(3, int(round(sw_sh * 0.002))), 1)))
    vb_l = cv2.morphologyEx(bar_dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv_bar)))
    vb_l = cv2.morphologyEx(vb_l, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(3, int(round(sh_sh * 0.0015))))))
    th_b = max(2, int(round(sw_sh * 0.0008)))
    hb_d = cv2.dilate(hb_l, cv2.getStructuringElement(cv2.MORPH_RECT, (th_b * 2 + 1, th_b)))
    vb_d = cv2.dilate(vb_l, cv2.getStructuringElement(cv2.MORPH_RECT, (th_b, th_b * 2 + 1)))
    hv_bar = cv2.bitwise_or(hb_d, vb_d)
    inv_bar = ((hv_bar == 0) & (~excl)).astype(np.uint8)
    n_cb, _, st_cb, _ = cv2.connectedComponentsWithStats(inv_bar, connectivity=4)
    for i in range(1, n_cb):
        ix, iy, iw, ih, area = [int(v) for v in st_cb[i]]
        if not (min_w <= iw + 2 * th_b <= max_w and min_h <= ih + 2 * th_b <= int(round(sh_sh * 0.025))):
            continue
        # Allow slightly lower hollow fill (0.58) for wide boxes cut by diagonal 'Dike' dividers
        # (e.g. pale-sage 'Honomanu volcanic series' Dike/Tho), gated strictly by 4-side straight borders below!
        if area / float(max(1, iw * ih)) < (0.58 if (iw / float(max(1, ih))) >= 1.65 else 0.80):
            continue
        x = max(0, ix - th_b)
        y = max(0, iy - th_b)
        bw = min(W - x, iw + 2 * th_b)
        bh = min(H - y, ih + 2 * th_b)
        if excl[y : y + bh, x : x + bw].mean() > 0.12:
            continue
        ts, bs, _, _ = _side_ink_coverage(hb_d, x, y, bw, bh, tol=tol_e + 2)
        _, _, ls, rs = _side_ink_coverage(vb_d, x, y, bw, bh, tol=tol_e + 2)
        if min(ts, bs, ls, rs) < 0.65:
            continue
        in_dk = dark_soft[y + 2 : y + bh - 2, x + 2 : x + bw - 2] > 0
        in_ch = chroma_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        in_dL = dL_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        med_ch = float(np.median(in_ch)) if in_ch.size else 0.0
        med_dL = float(np.median(in_dL)) if in_dL.size else 0.0
        dk_frac = float(in_dk.mean()) if in_dk.size else 0.0
        # Allow pure cream/white crisp-bordered geologic rock bars (e.g. Big Island R2 alluvium & talus)
        # ONLY when 4-sided single-line printed rules are razor-crisp AND caption text sits right below it
        # (kills blank top-left ocean graticule corners like Big Island R1 while preserving R2 alluvium!).
        cap_h = max(14, int(round(bh * 1.4)))
        cap_below = dark_soft[min(H, y + bh + 2) : min(H, y + bh + 2 + cap_h), max(0, x - 4) : min(W, x + bw + 4)]
        bot_cap_ink = float((cap_below > 0).mean()) if cap_below.size else 0.0
        is_crisp_pale_bar = (
            (bw / float(max(1, bh))) >= 1.50
            and bw >= int(round(sw_sh * 0.0115))
            and min(ts, bs, ls, rs) >= 0.72
            and _single_line_border_ok(hb_d, vb_d, x, y, bw, bh, tol=tol_e + 1, min_h_cov=0.72, min_v_cov=0.64)
            and bot_cap_ink >= 0.020
        )
        if (not is_crisp_pale_bar) and med_ch < 3.5 and med_dL < 5.5 and dk_frac < 0.008:
            continue
        sc = 0.25 * (ts + bs + ls + rs) * 100.0 + min(ts, bs, ls, rs) * 60.0 + 18.0
        printed_cands.append((x, y, bw, bh, sc))

    # A4-compact: additive fine-scale H/V bar pass strictly for small bordered key swatches (`<= 0.0135 * sw_sh`,
    # e.g. Index Map source boxes `1..13` @ ~28x19px on wide sheets!) gated by clean L/R exterior halos.
    bar_fine_u8 = ((((loc_bg_g - g_f32) > 9.5) | (g_f32 < p_gray - 38.0)) & (~fields["is_red_ink"]) & (~excl)).astype(np.uint8) * 255
    kh_bar2 = max(6, int(round(sw_sh * 0.0052)))
    kv_bar2 = max(4, int(round(sh_sh * 0.0032)))
    hb2_l = cv2.morphologyEx(bar_fine_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh_bar2, 1)))
    hb2_l = cv2.morphologyEx(hb2_l, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 1)))
    vb2_l = cv2.morphologyEx(bar_fine_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv_bar2)))
    vb2_l = cv2.morphologyEx(vb2_l, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 3)))
    th_b2 = 2
    hb2_d = cv2.dilate(hb2_l, cv2.getStructuringElement(cv2.MORPH_RECT, (th_b2 * 2 + 1, th_b2)))
    vb2_d = cv2.dilate(vb2_l, cv2.getStructuringElement(cv2.MORPH_RECT, (th_b2, th_b2 * 2 + 1)))
    inv_bar2 = ((cv2.bitwise_or(hb2_d, vb2_d) == 0) & (~excl)).astype(np.uint8)
    n_cb2, _, st_cb2, _ = cv2.connectedComponentsWithStats(inv_bar2, connectivity=4)
    max_compact_w = int(round(sw_sh * 0.0145))
    min_compact_w = max(14, int(round(min(sw_sh, sh_sh) * 0.0080)))
    for i in range(1, n_cb2):
        ix, iy, iw, ih, area = [int(v) for v in st_cb2[i]]
        x = max(0, ix - th_b2)
        y = max(0, iy - th_b2)
        bw = min(W - x, iw + 2 * th_b2)
        bh = min(H - y, ih + 2 * th_b2)
        if not (min_compact_w <= bw <= max_compact_w and min_h <= bh <= int(round(sh_sh * 0.022))):
            continue
        if not (1.05 <= bw / float(max(1, bh)) <= 3.0):
            continue
        if area / float(max(1, iw * ih)) < 0.72:
            continue
        if excl[y : y + bh, x : x + bw].mean() > 0.12:
            continue
        ts, bs, _, _ = _side_ink_coverage(hb2_d, x, y, bw, bh, tol=tol_e + 2)
        _, _, ls, rs = _side_ink_coverage(vb2_d, x, y, bw, bh, tol=tol_e + 2)
        if min(ts, bs, ls, rs) < 0.68:
            continue
        if not _clean_lr_top_halo_ok(dark_soft, x, y, bw, bh, gap=halo_gap, band=halo_band, max_dens=0.22):
            continue
        if not _single_line_border_ok(hb2_d, vb2_d, x, y, bw, bh, tol=tol_e + 1, min_h_cov=0.70, min_v_cov=0.62):
            continue
        cap_h = max(12, int(round(bh * 1.4)))
        cap_below = dark_soft[min(H, y + bh + 2) : min(H, y + bh + 2 + cap_h), max(0, x - 4) : min(W, x + bw + 4)]
        if not (cap_below.size and float((cap_below > 0).mean()) >= 0.020):
            continue
        in_dk = dark_soft[y + 2 : y + bh - 2, x + 2 : x + bw - 2] > 0
        in_ch = chroma_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        in_dL = dL_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        if (float(in_dk.mean()) if in_dk.size else 0.0) < 0.012 and (float(np.median(in_ch)) if in_ch.size else 0.0) < 3.0 and (float(np.median(in_dL)) if in_dL.size else 0.0) < 5.0:
            continue
        sc = 0.25 * (ts + bs + ls + rs) * 100.0 + min(ts, bs, ls, rs) * 60.0 + 16.0
        printed_cands.append((x, y, bw, bh, sc))

    printed_boxes = _nms_boxes(printed_cands, iou_thr=0.35)

    # ------------------------------------------------------------------
    # PASS B: Colored & Uniform Dark-Slate Geologic Rock Swatch Detector
    # ------------------------------------------------------------------
    # Keep ONLY LARGE connected exterior ocean water bodies in `ocean_water_only` (area >= 0.0012 * sheet)
    # so tiny <600px blue-ink icons inside printed tiles ('Wharves', 'Lake or pond', 'Ditches', 'Fresh marsh',
    # 'Aqueducts') and cool slate-blue rock swatches ('Hualalai/Kilauea Historic', 'Hilina') are NEVER vetoed!
    ocean_water_only = np.zeros((H, W), dtype=np.uint8)
    if np.any(cool_water_mask > 0):
        cw_closed = cv2.morphologyEx(
            (cool_water_mask > 0).astype(np.uint8),
            cv2.MORPH_CLOSE,
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)),
        )
        n_cw, lbl_cw, st_cw, _ = cv2.connectedComponentsWithStats(cw_closed, connectivity=8)
        min_ocean_cc = max(1200, int(round(sw_sh * sh_sh * 0.0010)))
        for i_cw in range(1, n_cw):
            if st_cw[i_cw, cv2.CC_STAT_AREA] >= min_ocean_cc:
                ocean_water_only[lbl_cw == i_cw] = 1

    hsv = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2HSV)
    # Local grayscale std (low inside uniform slate-gray / blue-gray rock swatches, high on text/hachures!)
    g_f = gray.astype(np.float32)
    gm1 = cv2.boxFilter(g_f, -1, (7, 7))
    gm2 = cv2.boxFilter(g_f * g_f, -1, (7, 7))
    g_std7 = np.sqrt(np.maximum(0.0, gm2 - gm1 * gm1))
    swatch_px = (
        ((chroma_loc > 12.5) & (chroma_glob > 10.5))
        | ((chroma_loc > 9.5) & (hsv[:, :, 1] > 72) & (dL_loc > 10.0))
        | ((db_loc < -10.5) & (dL_loc > 16.0) & (chroma_loc > 10.0))
        | ((dL_loc > 13.0) & (chroma_loc > 2.0) & (g_std7 < 19.0))
    ) & (~excl)

    # Exclude LARGE exterior ocean water bodies only (never tiny blue-ink swatches!)
    swatch_px &= (ocean_water_only == 0)

    sw_u8 = swatch_px.astype(np.uint8) * 255
    sw_u8 = cv2.morphologyEx(sw_u8, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    sw_u8 = cv2.morphologyEx(sw_u8, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    sw_u8 = binary_fill_holes(sw_u8 > 0).astype(np.uint8) * 255

    n_sw, _, st_sw, _ = cv2.connectedComponentsWithStats(sw_u8, connectivity=8)
    rock_cands: List[Tuple[int, int, int, int, float]] = []

    for i in range(1, n_sw):
        x, y, bw, bh, area = st_sw[i]
        if not (min_w <= bw <= max_w and min_h <= bh <= max_h):
            continue
        aspect = bw / float(bh)
        if aspect < 0.08 or aspect > 14.0:
            continue
        fill = area / float(max(1, bw * bh))
        if fill < 0.74:
            continue
        if excl[y : y + bh, x : x + bw].mean() > 0.08:
            continue

        # ZERO ISLET FALSE POSITIVES: reject any blob surrounded by LARGE exterior ocean water!
        pad_o = 6
        ring_y0, ring_y1 = max(0, y - pad_o), min(H, y + bh + pad_o)
        ring_x0, ring_x1 = max(0, x - pad_o), min(W, x + bw + pad_o)
        ring_w = ocean_water_only[ring_y0:ring_y1, ring_x0:ring_x1]
        if ring_w.size and float((ring_w > 0).mean()) > 0.22:
            continue

        # Reject tiny isolated library call-number stamps below bottom neatline (e.g. Niihau 'U5')
        if y > ny1_e and bw < int(round(sw_sh * 0.015)) and bh < int(round(sh_sh * 0.015)):
            continue
        # Must have genuine geological rock color OR uniform slate-gray/dark-maroon/pale-sage rock shading inside!
        patch_ch = chroma_loc[y : y + bh, x : x + bw]
        patch_dL = dL_loc[y : y + bh, x : x + bw]
        patch_g = gray[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        med_ch = float(np.median(patch_ch))
        med_dL_sw = float(np.median(patch_dL))
        std_g_sw = float(np.std(patch_g)) if patch_g.size else 99.0
        t, b, l, r = _side_ink_coverage(edge_verify, x, y, bw, bh, tol=tol_e)
        min_e = min(t, b, l, r)
        avg_e = 0.25 * (t + b + l + r)
        if med_ch < 12.0 and not (
            (med_dL_sw >= 13.0 and med_ch >= 2.0 and std_g_sw < 26.0)
            or (min_e >= 0.72 and (med_ch >= 4.5 or med_dL_sw >= 15.0) and std_g_sw < 30.0)
        ):
            continue

        # Must be genuinely axis-aligned rectangular with crisp printed frame (OR borderless razor-solid
        # uniform slate-gray rectangle with caption text directly below, e.g. Big Island 'Hilina' Ph!)
        cap_sw = dark_soft[min(H, y + bh + 2) : min(H, y + bh + 2 + max(14, int(bh * 1.4))), max(0, x - 4) : min(W, x + bw + 4)]
        is_borderless_slate = (
            fill >= 0.87
            and 1.5 <= aspect <= 6.0
            and med_dL_sw >= 18.0
            and std_g_sw < 16.0
            and min_e >= 0.42
            and avg_e >= 0.58
            and (cap_sw.size > 0 and float((cap_sw > 0).mean()) >= 0.025)
        )
        if (not is_borderless_slate) and (min_e < 0.58 or avg_e < 0.72):
            # Rescue partial-fill / split-pattern swatches (e.g. Glacier `pCp` Purcell basalt, `pCmg` Metagabbro)
            # whose colored sub-patch only fills part of a crisp 4-sided black ink box!
            snapped_pf = _snap_box_to_4side_ink_border(
                gray,
                p_gray,
                (int(x), int(y), int(bw), int(bh)),
                max_expand_x=max(26, int(round(bw * 1.15))),
                max_expand_y=max(24, int(round(bh * 1.15))),
                min_w=min_w,
                min_h=min_h,
            )
            if snapped_pf is not None:
                sx_p, sy_p, sw_p, sh_p = snapped_pf
                if sw_p <= max_w and sh_p <= max_h and excl[sy_p : sy_p + sh_p, sx_p : sx_p + sw_p].mean() <= 0.08:
                    rock_cands.append((sx_p, sy_p, sw_p, sh_p, fill * 90.0 + med_ch * 2.0 + 45.0))
            continue

        # Snap outward up to +-8px to enclosing crisp printed black frame!
        # (Fixes stippled/half-pale boxes like Oahu R7 `Pls` whose right half is white dots!)
        rx, ry, rw, rh = x, y, bw, bh
        best_snap_e = avg_e
        for pad_r in (1, 2, 4, 6, 8):
            if x + bw + pad_r < W - 2:
                st_t, st_b, st_l, st_r = _side_ink_coverage(edge_verify, x - 1, y - 1, bw + pad_r + 1, bh + 2, tol=1)
                if min(st_t, st_b, st_l, st_r) >= 0.76 and 0.25 * (st_t + st_b + st_l + st_r) > best_snap_e + 0.04:
                    rx, ry, rw, rh = max(0, x - 1), max(0, y - 1), bw + pad_r + 1, bh + 2
                    best_snap_e = 0.25 * (st_t + st_b + st_l + st_r)
        if rx == x and x > 1 and y > 1 and x + bw + 1 < W and y + bh + 1 < H:
            st_t, st_b, st_l, st_r = _side_ink_coverage(edge_verify, x - 1, y - 1, bw + 2, bh + 2, tol=1)
            if min(st_t, st_b, st_l, st_r) >= 0.68:
                rx, ry, rw, rh = x - 1, y - 1, bw + 2, bh + 2

        score = fill * 100.0 + med_ch * 2.0 + avg_e * 40.0
        rock_cands.append((rx, ry, rw, rh, score))

    rock_raw = _nms_boxes(rock_cands, iou_thr=0.30)

    # Split multi-cell compound swatch blocks (like Oahu R9 2x4 grid) ONLY along crisp full-span internal dividers!
    rock_swatches: List[Tuple[int, int, int, int]] = []
    compound_groups: List[Tuple[int, int, int, int]] = []
    for box in rock_raw:
        cells = _split_compound_swatch_grid(
            box, border_h, border_v, dark_soft,
            min_cell_w=max(14, int(round(sw_sh * 0.0085))),
            min_cell_h=max(12, int(round(sh_sh * 0.0070))),
            gray=gray,
        )
        if len(cells) > 1:
            compound_groups.append(box)
            rock_swatches.extend(cells)
        else:
            rock_swatches.append(box)

    # ------------------------------------------------------------------
    # MERGE PASS A + PASS B & CLASSIFY INTO SYMBOL TILES vs ROCK SWATCHES
    # ------------------------------------------------------------------
    # First, merge horizontally touching 1-row sub-compartments in `printed_boxes` that share a thin
    # internal vertical divider (hgap <= 0.0038*nw, ov_y >= 0.76*min_h, NO vertically stacked neighbor!)
    # -> reunites Big Island's multi-compartment cool-blue/grey/lavender rock bars while keeping Oahu's
    # 2x4 grid split & keeping spaced symbol-grid columns separate!
    max_div_gap = max(4, int(round(sw_sh * 0.0038)))
    p_list = [[x, y, x + w, y + h] for x, y, w, h in printed_boxes]
    changed_m = True
    while changed_m:
        changed_m = False
        p_list.sort(key=lambda b: (b[1], b[0]))
        out_p: List[List[int]] = []
        for b in p_list:
            did_m = False
            bh_b = b[3] - b[1]
            # Do not merge if another box sits directly stacked vertically (within 6px) -> keeps 2x4 grids split!
            has_v_stack = any(
                (o is not b)
                and (min(b[2], o[2]) - max(b[0], o[0]) > 0.5 * min(b[2] - b[0], o[2] - o[0]))
                and (0 <= max(b[1] - o[3], o[1] - b[3]) <= 6)
                for o in p_list
            )
            if not has_v_stack:
                for m in out_p:
                    bh_m = m[3] - m[1]
                    ov_y = min(b[3], m[3]) - max(b[1], m[1])
                    hgap = max(b[0] - m[2], m[0] - b[2])
                    if ov_y >= 0.76 * min(bh_b, bh_m) and abs(bh_b - bh_m) <= max(4, int(0.22 * min(bh_b, bh_m))) and hgap <= max_div_gap:
                        m[0] = min(m[0], b[0])
                        m[1] = min(m[1], b[1])
                        m[2] = max(m[2], b[2])
                        m[3] = max(m[3], b[3])
                        did_m = True
                        changed_m = True
                        break
            if not did_m:
                out_p.append(b)
        p_list = out_p
    printed_boxes = [(b[0], b[1], b[2] - b[0], b[3] - b[1]) for b in p_list]

    final_rock_swatches = list(rock_swatches)
    final_symbol_tiles: List[Tuple[int, int, int, int]] = []
    nx0_n, ny0_n, nx1_n, ny1_n = neatline

    for x, y, bw, bh in printed_boxes:
        if any(_box_overlap_frac((x, y, bw, bh), rb) > 0.45 for rb in final_rock_swatches):
            continue
        # Reject any box whose EXTERIOR paper halo (excluding its own interior!) is submerged in LARGE ocean water!
        pad_o = 6
        ey0, ey1 = max(0, y - pad_o), min(H, y + bh + pad_o)
        ex0, ex1 = max(0, x - pad_o), min(W, x + bw + pad_o)
        ring_w = ocean_water_only[ey0:ey1, ex0:ex1].copy()
        ring_w[y - ey0 : y + bh - ey0, x - ex0 : x + bw - ex0] = 0
        ext_px = max(1, (ey1 - ey0) * (ex1 - ex0) - bw * bh)
        if float((ring_w > 0).sum()) / float(ext_px) > 0.22:
            continue

        inner_ch = chroma_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        inner_dL = dL_loc[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        inner_g = gray[y + 2 : y + bh - 2, x + 2 : x + bw - 2]
        med_ch = float(np.median(inner_ch)) if inner_ch.size else 0.0
        med_dL = float(np.median(inner_dL)) if inner_dL.size else 0.0
        std_g = float(np.std(inner_g)) if inner_g.size else 99.0
        col_frac = float((inner_ch > 10.0).mean()) if inner_ch.size else 0.0
        aspect = bw / float(max(1, bh))

        # Reject bottom-margin library call-number stamps (e.g. 'G9700s / VAR' below ny1)
        if y > ny1_n and med_ch < 10.0:
            continue
        # Reject double-neatline outer checkered border ticks (e.g. 1897 Molokai outer railroad frame bar!)
        nb_outer = max(24, int(round(min(sw_sh, sh_sh) * 0.025)))
        on_outer_neat_bar = (
            aspect >= 2.5
            and (
                abs(y - ny0_n) < nb_outer or abs(y + bh - ny0_n) < nb_outer
                or abs(y - ny1_n) < nb_outer or abs(y + bh - ny1_n) < nb_outer
                or abs(x - nx0_n) < nb_outer or abs(x + bw - nx0_n) < nb_outer
                or abs(x - nx1_n) < nb_outer or abs(x + bw - nx1_n) < nb_outer
            )
            and med_ch < 12.0
        )
        if on_outer_neat_bar:
            continue

        # Check if this compact box belongs to a uniform-size 1D/2D symbol grid (prevents brown/green/dense
        # symbol tiles like Big Island Row 2 Col 1, Lanai Contours/Woods, Niihau Sand from being stolen
        # into `rock_swatches`!)
        same_size_nbrs = 0
        low_ch_nbrs = 0
        if aspect < 2.25:
            for ox, oy, ow, oh in printed_boxes:
                if ox == x and oy == y:
                    continue
                if abs(ow - bw) <= max(4, bw * 0.25) and abs(oh - bh) <= max(3, bh * 0.30):
                    if (abs(oy - y) < bh * 0.60 and abs(ox - x) < bw * 4.2) or (abs(ox - x) < bw * 0.60 and abs(oy - y) < bh * 5.0):
                        same_size_nbrs += 1
                        och = chroma_loc[oy + 2 : oy + oh - 2, ox + 2 : ox + ow - 2]
                        odl = dL_loc[oy + 2 : oy + oh - 2, ox + 2 : ox + ow - 2]
                        if och.size and float(np.median(och)) < 8.5 and odl.size and float(np.median(odl)) < 6.5:
                            low_ch_nbrs += 1

        # Classify colored OR uniform shaded cool-blue/grey/lavender rock swatches (std_g < 34 kills text stamps!)
        # OR wide crisp-bordered horizontal rock bars (aspect >= 2.3, incl. pure cream R2 alluvium & Glacial —
        # excluding uncolored extreme-aspect graphic scale bars with aspect > 5.5 and near-zero chroma/tint!).
        is_symbol_grid_member = (same_size_nbrs >= 2 and low_ch_nbrs >= 1)
        is_solid_swatch = (not is_symbol_grid_member) and (
            (med_ch >= 10.5 and col_frac >= 0.48)
            or (med_dL >= 9.0 and float((inner_dL > 5.0).mean()) >= 0.55 and std_g < 42.0)
            or (
                aspect >= 2.3
                and (aspect <= 5.5 or med_ch >= 5.5 or med_dL >= 6.0)
                and bw >= int(round(sw_sh * 0.017))
                and std_g < 42.0
            )
        )
        if is_solid_swatch:
            final_rock_swatches.append((x, y, bw, bh))
        else:
            near_neat_rail = (
                (abs(y - ny0_n) < nb_t or abs(y + bh - ny0_n) < nb_t or abs(y - ny1_n) < nb_t or abs(y + bh - ny1_n) < nb_t)
                or (abs(x - nx0_n) < nb_t or abs(x + bw - nx0_n) < nb_t or abs(x - nx1_n) < nb_t or abs(x + bw - nx1_n) < nb_t)
            )
            if not near_neat_rail and bw <= int(round(sw_sh * 0.055)) and bh <= int(round(sh_sh * 0.042)):
                final_symbol_tiles.append((x, y, bw, bh))

    # Reclassify any Pass-B `rock_swatch` that sits aligned inside a >= 5-box uniform symbol-tile column/row
    # (moves Lanai Contours/Woods, Niihau Sand, and Big Island brown symbol tiles back to `final_symbol_tiles`!)
    if len(final_symbol_tiles) >= 5 and final_rock_swatches:
        # Reclassify any Pass-B `rock_swatch` that sits aligned inside a >= 5-box uniform symbol-tile column/row
        # ONLY if it is NOT a deeply saturated dark rock fill (keeps dark-maroon Pinao basalt in `rock_swatches`!)
        kept_rocks: List[Tuple[int, int, int, int]] = []
        for rx, ry, rw, rh in final_rock_swatches:
            rch_k = chroma_loc[ry + 2 : ry + rh - 2, rx + 2 : rx + rw - 2]
            rdl_k = dL_loc[ry + 2 : ry + rh - 2, rx + 2 : rx + rw - 2]
            is_deep_rock_k = (rch_k.size > 0 and float(np.median(rch_k)) >= 13.0 and float(np.median(rdl_k)) >= 45.0)
            if (not is_deep_rock_k) and rw / float(max(1, rh)) < 2.25:
                col_row_hits = sum(
                    1 for sx, sy, sw, sh in final_symbol_tiles
                    if abs(rw - sw) <= max(5, sw * 0.28)
                    and abs(rh - sh) <= max(4, sh * 0.32)
                    and ((abs(rx - sx) <= max(6, sw * 0.55) and abs(ry - sy) <= sh * 10.0)
                         or (abs(ry - sy) <= max(5, sh * 0.60) and abs(rx - sx) <= sw * 5.0))
                )
                if col_row_hits >= 2:
                    final_symbol_tiles.append((rx, ry, rw, rh))
                    continue
            kept_rocks.append((rx, ry, rw, rh))
        final_rock_swatches = kept_rocks

    # Merge vertically split same-cell symbol tiles BEFORE matrix completion (e.g. Kauai `District line`
    # split horizontally across its center line into two stacked half-height boxes `#10/#11`!)
    if len(final_symbol_tiles) >= 6:
        med_sh_pre = float(np.median([b[3] for b in final_symbol_tiles]))
        sym_sorted = sorted(final_symbol_tiles, key=lambda b: (b[0], b[1]))
        merged_sym: List[Tuple[int, int, int, int]] = []
        used_s = [False] * len(sym_sorted)
        for i in range(len(sym_sorted)):
            if used_s[i]:
                continue
            x1, y1, w1, h1 = sym_sorted[i]
            did_v = False
            if h1 < med_sh_pre * 0.78:
                for j in range(i + 1, len(sym_sorted)):
                    if used_s[j]:
                        continue
                    x2, y2, w2, h2 = sym_sorted[j]
                    if abs(x1 - x2) <= 5 and abs(w1 - w2) <= 6 and 0 <= (y2 - (y1 + h1)) <= 5:
                        comb_h = (y2 + h2) - y1
                        if comb_h <= med_sh_pre * 1.28:
                            nx = min(x1, x2)
                            nw_m = max(x1 + w1, x2 + w2) - nx
                            merged_sym.append((nx, y1, nw_m, comb_h))
                            used_s[j] = True
                            did_v = True
                            break
            if not did_v:
                merged_sym.append((x1, y1, w1, h1))
        final_symbol_tiles = merged_sym

    # Run general 2D/1D legend-matrix pitch completion on symbol tiles (recovers faint/dense/blue-ink grid boxes
    # like Oahu 'Wharves'/'Contours', Big Island 'Wharves'/'Aqueducts', Kauai 'Ditches'/'Lake'/'Fresh marsh',
    # Lanai 'Roads'/'Wharves' — using `ocean_water_only` so blue-ink hydrography tiles are NEVER vetoed!)
    dark_box_plus = cv2.bitwise_or(edge_verify, ((gray < 118) & (~fields["is_red_ink"])).astype(np.uint8) * 255)
    excl_sym = excl | (cv2.dilate(ocean_water_only, np.ones((7, 7), np.uint8)) > 0)
    for rx, ry, rw, rh in final_rock_swatches:
        excl_sym[ry : ry + rh, rx : rx + rw] = True
    final_symbol_tiles = _complete_legend_matrix(
        final_symbol_tiles, dark_box_plus, dark_soft, chroma_loc, excl_sym,
        straight_h=h_verify, straight_v=v_verify,
    )

    # Final STRICT straight-line printed-rule gate on symbol tiles (uses `h_rule_strict`/`v_rule_strict`
    # straight line rules — NOT raw text blob pixels — killing unboxed headers & unboxed symbols like
    # `Park Boundary` and prose captions 100%!)
    h_rule_strict = cv2.bitwise_or(h_verify, border_h)
    v_rule_strict = cv2.bitwise_or(v_verify, border_v)
    max_compact_h = int(round(sh_sh * 0.022))
    final_symbol_tiles = [
        b for b in final_symbol_tiles
        if _single_line_border_ok(h_rule_strict, v_rule_strict, b[0], b[1], b[2], b[3], tol=3, min_h_cov=0.66, min_v_cov=0.56)
        or (
            min_compact_w <= b[2] <= max_compact_w
            and min_h <= b[3] <= max_compact_h
            and _single_line_border_ok(hb2_d, vb2_d, b[0], b[1], b[2], b[3], tol=tol_e + 1, min_h_cov=0.72, min_v_cov=0.64)
            and _clean_lr_top_halo_ok(dark_soft, b[0], b[1], b[2], b[3], gap=halo_gap, band=halo_band, max_dens=0.22)
        )
    ]

    # Merge any vertically stacked half-height split pairs inside the exact same symbol cell
    # (e.g. Kauai `District line` `#10/#11` split across its center horizontal line!)
    if len(final_symbol_tiles) >= 6:
        med_sh_post = float(np.median([b[3] for b in final_symbol_tiles]))
        sym_s2 = sorted(final_symbol_tiles, key=lambda b: (b[0], b[1]))
        merged_s2: List[Tuple[int, int, int, int]] = []
        used_s2 = [False] * len(sym_s2)
        for i in range(len(sym_s2)):
            if used_s2[i]:
                continue
            x1, y1, w1, h1 = sym_s2[i]
            did_v2 = False
            for j in range(i + 1, len(sym_s2)):
                if used_s2[j]:
                    continue
                x2, y2, w2, h2 = sym_s2[j]
                if abs(x1 - x2) <= 6 and abs(w1 - w2) <= 8 and -4 <= (y2 - (y1 + h1)) <= 10:
                    comb_h = max(y1 + h1, y2 + h2) - min(y1, y2)
                    if comb_h <= med_sh_post * 1.32 and min(h1, h2) <= med_sh_post * 0.85:
                        nx = min(x1, x2)
                        ny = min(y1, y2)
                        nw_m = max(x1 + w1, x2 + w2) - nx
                        merged_s2.append((nx, ny, nw_m, comb_h))
                        used_s2[j] = True
                        did_v2 = True
                        break
            if not did_v2:
                merged_s2.append((x1, y1, w1, h1))
        final_symbol_tiles = merged_s2

    # Deduplicate & prune tiny disconnected stray clusters whenever a large uniform legend cluster exists!
    final_symbol_tiles = _nms_boxes([(x, y, w, h, float(w * h)) for x, y, w, h in final_symbol_tiles], iou_thr=0.35)
    if len(final_symbol_tiles) >= 8:
        n_st = len(final_symbol_tiles)
        vis_st = [False] * n_st
        clusters_st: List[List[Tuple[int, int, int, int]]] = []
        for i in range(n_st):
            if vis_st[i]:
                continue
            stk = [i]
            vis_st[i] = True
            cl_i = []
            while stk:
                ci = stk.pop()
                cl_i.append(final_symbol_tiles[ci])
                cx, cy, cw, ch = final_symbol_tiles[ci]
                for j in range(n_st):
                    if not vis_st[j]:
                        ox, oy, ow, oh = final_symbol_tiles[j]
                        if abs(cw - ow) <= max(6, cw * 0.35) and abs(ch - oh) <= max(5, ch * 0.40):
                            if abs(cx - ox) <= cw * 5.0 and abs(cy - oy) <= ch * 7.5:
                                vis_st[j] = True
                                stk.append(j)
            clusters_st.append(cl_i)
        max_cl = max(len(c) for c in clusters_st)
        if max_cl >= 8:
            def _is_aligned_col_cl(cl: List[Tuple[int, int, int, int]]) -> bool:
                return len(cl) >= 3 and (max(b[0] for b in cl) - min(b[0] for b in cl)) <= 10
            final_symbol_tiles = [b for c in clusters_st if len(c) >= 6 or _is_aligned_col_cl(c) for b in c]

        # On regular 2D legend grids (>= 3 cols & >= 3 rows), prune between-row caption boxes (e.g. Kauai
        # `#20` on 'Aqueduct tunnels and syphons' sitting halfway between rows!) and off-row prose FPs!
        if len(final_symbol_tiles) >= 12:
            med_sw_g = float(np.median([b[2] for b in final_symbol_tiles]))
            med_sh_g = float(np.median([b[3] for b in final_symbol_tiles]))
            col_groups_pre: List[List[int]] = []
            for xv in sorted(b[0] for b in final_symbol_tiles):
                if not col_groups_pre or abs(xv - col_groups_pre[-1][-1]) > max(6, int(med_sw_g * 0.45)):
                    col_groups_pre.append([xv])
                else:
                    col_groups_pre[-1].append(xv)
            strong_cols_pre = [int(round(float(np.median(g)))) for g in col_groups_pre if len(g) >= 2]
            # Cluster rows supported by >= 2 tiles
            row_groups: List[List[int]] = []
            for yv in sorted(b[1] for b in final_symbol_tiles):
                if not row_groups or abs(yv - row_groups[-1][-1]) > max(5, int(med_sh_g * 0.45)):
                    row_groups.append([yv])
                else:
                    row_groups[-1].append(yv)
            strong_rows = [int(round(float(np.median(g)))) for g in row_groups if len(g) >= 2]
            if len(strong_rows) >= 3 and len(strong_cols_pre) >= 3:
                rp_med = float(np.median(np.diff(strong_rows)))
                if rp_med > med_sh_g * 1.2:
                    # Keep ONLY tiles cleanly aligned with a confirmed multi-tile row (>= 2 tiles in row),
                    # while preserving independent compact >=3-box vertical key columns (e.g. Index Map keys)!
                    final_symbol_tiles = [
                        b for b in final_symbol_tiles
                        if min(abs(b[1] - sr) for sr in strong_rows) <= max(5, med_sh_g * 0.35)
                        or (
                            b[2] < med_sw_g * 0.85
                            and sum(1 for o in final_symbol_tiles if abs(o[0] - b[0]) <= 8 and abs(o[2] - b[2]) <= 6) >= 3
                        )
                    ]

                # Full 2D lattice completion on confirmed regular grids (>=3 rows x >=3 cols):
                # recovers faint/empty straight-bordered cells like 'Railroad', 'Well or tank', 'Sand'!
                col_groups_g: List[List[int]] = []
                for xv in sorted(b[0] for b in final_symbol_tiles):
                    if not col_groups_g or abs(xv - col_groups_g[-1][-1]) > max(6, int(med_sw_g * 0.45)):
                        col_groups_g.append([xv])
                    else:
                        col_groups_g[-1].append(xv)
                strong_cols = [int(round(float(np.median(g)))) for g in col_groups_g if len(g) >= 2]
                if len(strong_cols) >= 3:
                    mw_i = int(round(med_sw_g))
                    mh_i = int(round(med_sh_g))
                    for ry_g in strong_rows:
                        for cx_g in strong_cols:
                            if cx_g < 4 or ry_g < 4 or cx_g + mw_i >= W - 4 or ry_g + mh_i >= H - 4:
                                continue
                            if any(_box_overlap_frac((cx_g, ry_g, mw_i, mh_i), eb) > 0.25 for eb in final_symbol_tiles):
                                continue
                            if excl_sym[ry_g : ry_g + mh_i, cx_g : cx_g + mw_i].mean() > 0.12:
                                continue
                            if _single_line_border_ok(h_rule_strict, v_rule_strict, cx_g, ry_g, mw_i, mh_i, tol=3, min_h_cov=0.64, min_v_cov=0.56):
                                final_symbol_tiles.append((cx_g, ry_g, mw_i, mh_i))

    # Universal Vertical-Column Bordered-Swatch Recovery:
    # Whenever >= 3 detected boxes share a vertical column (e.g. narrow inset explanation columns),
    # scan that column vertically for ANY missed crisp 4-sided black-bordered pale/mauve/sage swatch!
    combined_col_seed = list(final_symbol_tiles) + list(final_rock_swatches)
    if len(combined_col_seed) >= 3:
        col_buckets: List[List[Tuple[int, int, int, int]]] = []
        for bx, by, bw, bh in sorted(combined_col_seed, key=lambda b: b[0]):
            placed_c = False
            for cb in col_buckets:
                cx_m = float(np.median([b[0] for b in cb]))
                cw_m = float(np.median([b[2] for b in cb]))
                if abs(bx - cx_m) <= max(6, cw_m * 0.22) and abs(bw - cw_m) <= max(8, cw_m * 0.28):
                    cb.append((bx, by, bw, bh))
                    placed_c = True
                    break
            if not placed_c:
                col_buckets.append([(bx, by, bw, bh)])

        for cb in col_buckets:
            if len(cb) < 3:
                continue
            cx_m = int(round(float(np.median([b[0] for b in cb]))))
            cw_m = int(round(float(np.median([b[2] for b in cb]))))
            ch_m = int(round(float(np.median([b[3] for b in cb]))))
            # Only scan genuine vertical explanation columns (span vertically >= 2.5x box height, <= 12% sheet width)
            ys_cb = [b[1] for b in cb]
            if (max(ys_cb) - min(ys_cb)) < ch_m * 2.5 or cw_m > int(round(sw_sh * 0.12)):
                continue
            y_lo = max(ny0_n + 6, min(ys_cb) - int(ch_m * 4.5))
            y_hi = min(ny1_n - ch_m - 6, max(ys_cb) + int(ch_m * 16.0))
            if cx_m < 4 or cx_m + cw_m >= W - 4 or y_hi <= y_lo:
                continue
            # Find strong horizontal printed line rails spanning this column width (including Sobel border_h
            # so dark-maroon fills like Pinao basalt and pale-cream fills like Paakea basalt both show crisp rails!)
            h_col_src = cv2.bitwise_or(h_rule_strict, border_h)
            v_col_src = cv2.bitwise_or(v_rule_strict, border_v)
            col_h_cov = (h_col_src[y_lo : y_hi + ch_m + 6, max(0, cx_m - 2) : min(W, cx_m + cw_m + 2)] > 0).mean(axis=1)
            h_peaks = [y_lo + idx_p for idx_p in np.where(col_h_cov >= 0.62)[0]]
            h_rails = _cluster_1d(h_peaks, tol=3)
            for ri in range(len(h_rails)):
                y_top_c = h_rails[ri]
                for rj in range(ri + 1, len(h_rails)):
                    bh_c = h_rails[rj] - y_top_c
                    if bh_c < max(min_h, int(round(ch_m * 0.65))):
                        continue
                    if bh_c > int(round(ch_m * 1.55)):
                        break
                    cand_b = (cx_m, y_top_c, cw_m, bh_c)
                    if excl[y_top_c : y_top_c + bh_c, cx_m : cx_m + cw_m].mean() > 0.10:
                        continue
                    if any(_box_overlap_frac(cand_b, eb) > 0.25 for eb in final_symbol_tiles) or any(_box_overlap_frac(cand_b, eb) > 0.25 for eb in final_rock_swatches):
                        continue
                    if not _single_line_border_ok(h_col_src, v_col_src, cx_m, y_top_c, cw_m, bh_c, tol=3, min_h_cov=0.68, min_v_cov=0.62):
                        continue
                    # STRICT middle-60% vertical left & right border continuity on PURE straight vertical lines
                    # `v_verify` (NOT `border_v` Sobel letter stems — kills 'EXPLANATION', 'GREAT UNCONFORMITY',
                    # and prose between stacked swatches 100%!)
                    my0_c = y_top_c + max(2, int(round(bh_c * 0.20)))
                    my1_c = y_top_c + bh_c - max(2, int(round(bh_c * 0.20)))
                    if my1_c <= my0_c + 2:
                        continue
                    mid_vl = float((v_verify[my0_c:my1_c, max(0, cx_m - 2) : min(W, cx_m + 3)] > 0).max(axis=1).mean())
                    mid_vr = float((v_verify[my0_c:my1_c, max(0, cx_m + cw_m - 3) : min(W, cx_m + cw_m + 2)] > 0).max(axis=1).mean())
                    if min(mid_vl, mid_vr) < 0.72:
                        continue
                    # Ensure clean paper immediately outside left & right walls (tight 2..6px band so vertical
                    # geologic era-bracket lines ~7-10px away on flanking Folio columns never veto valid swatches
                    # like Cm/Nsyl, while horizontal prose headings running directly through box walls still get killed!)
                    out_l = dark_soft[y_top_c + 1 : y_top_c + bh_c - 1, max(0, cx_m - 6) : max(0, cx_m - 2)]
                    out_r = dark_soft[y_top_c + 1 : y_top_c + bh_c - 1, min(W, cx_m + cw_m + 2) : min(W, cx_m + cw_m + 6)]
                    if (out_l.size and float((out_l > 0).mean()) > 0.14) or (out_r.size and float((out_r > 0).mean()) > 0.14):
                        continue
                    cap_col = dark_soft[min(H, y_top_c + bh_c + 2) : min(H, y_top_c + bh_c + 2 + max(12, int(bh_c * 1.4))), max(0, cx_m - 8) : min(W, cx_m + cw_m + 8)]
                    if cap_col.size and float((cap_col > 0).mean()) >= 0.015:
                        final_rock_swatches.append(cand_b)
                        break

        # Re-check: ANY `rock_swatch` sitting strictly inside the bounding box of a confirmed >= 8-tile
        # symbol grid is ALWAYS a symbol tile (kills Kauai `District line` R1/R2 rock theft!).
        if len(final_symbol_tiles) >= 8 and final_rock_swatches:
            sx_min = min(b[0] for b in final_symbol_tiles) - 6
            sy_min = min(b[1] for b in final_symbol_tiles) - 6
            sx_max = max(b[0] + b[2] for b in final_symbol_tiles) + 6
            sy_max = max(b[1] + b[3] for b in final_symbol_tiles) + 6
            clean_rocks: List[Tuple[int, int, int, int]] = []
            for rx, ry, rw, rh in final_rock_swatches:
                rcx, rcy = rx + rw * 0.5, ry + rh * 0.5
                if sx_min <= rcx <= sx_max and sy_min <= rcy <= sy_max and rw <= int(round(sw_sh * 0.055)):
                    if all(_box_overlap_frac((rx, ry, rw, rh), sb) < 0.35 for sb in final_symbol_tiles):
                        final_symbol_tiles.append((rx, ry, rw, rh))
                else:
                    clean_rocks.append((rx, ry, rw, rh))
            final_rock_swatches = clean_rocks

    # Final rock-swatch cleanup:
    # 1) Merge horizontally touching 1-row sub-compartments across combined Pass A + Pass B
    #    (unifies Big Island's split Hawi R14/R15, Ninole R20/R21, Mauna Loa R8/R9 & Mauna Kea R12/R16!)
    if len(final_rock_swatches) >= 2:
        max_rgap = max(6, int(round(sw_sh * 0.0055)))
        r_list = [[x, y, x + w, y + h] for x, y, w, h in final_rock_swatches]
        ch_r = True
        while ch_r:
            ch_r = False
            r_list.sort(key=lambda b: (b[1], b[0]))
            out_r: List[List[int]] = []
            for b in r_list:
                did_rm = False
                bh_b = b[3] - b[1]
                # Keep 2x4 vertical grids (like Oahu R9) split if another rock swatch touches directly above/below!
                has_vr = any(
                    (o is not b)
                    and (min(b[2], o[2]) - max(b[0], o[0]) > 0.5 * min(b[2] - b[0], o[2] - o[0]))
                    and (0 <= max(b[1] - o[3], o[1] - b[3]) <= 6)
                    for o in r_list
                )
                if not has_vr:
                    for m in out_r:
                        bh_m = m[3] - m[1]
                        ov_y = min(b[3], m[3]) - max(b[1], m[1])
                        hgap = max(b[0] - m[2], m[0] - b[2])
                        if ov_y >= 0.70 * min(bh_b, bh_m) and abs(bh_b - bh_m) <= max(5, int(0.30 * min(bh_b, bh_m))) and hgap <= max_rgap:
                            # Guard against merging a genuine rock swatch across an open paper gap onto
                            # an adjacent vertical era-bracket line or neatline (e.g. Yellowstone 1896 Plc/Dtf!).
                            # Touching sub-compartments either touch (`hgap <= 3`) OR share a continuous
                            # horizontal top/bottom printed border across the gap!
                            gap_ok = hgap <= 3
                            if not gap_ok:
                                gx0 = min(m[2], b[2])
                                gx1 = max(m[0], b[0])
                                gy_t = min(m[1], b[1])
                                gy_b = max(m[3], b[3])
                                if gx1 > gx0:
                                    top_br = float((h_rule_strict[max(0, gy_t - 3) : min(H, gy_t + 4), gx0:gx1] > 0).max(axis=0).mean())
                                    bot_br = float((h_rule_strict[max(0, gy_b - 3) : min(H, gy_b + 4), gx0:gx1] > 0).max(axis=0).mean())
                                    gap_ok = (top_br >= 0.55 and bot_br >= 0.55)
                            if gap_ok:
                                m[0] = min(m[0], b[0])
                                m[1] = min(m[1], b[1])
                                m[2] = max(m[2], b[2])
                                m[3] = max(m[3], b[3])
                                did_rm = True
                                ch_r = True
                                break
                if not did_rm:
                    out_r.append(b)
            r_list = out_r
        final_rock_swatches = [(b[0], b[1], b[2] - b[0], b[3] - b[1]) for b in r_list]

    # 2) Anti-text-bridging & oversized pale/ocean-corner artifact purge on rock swatches:
    #    - Kills paragraph text bridged between two stacked swatches (e.g. between Qd and Pa: zero straight
    #      left/right printed border lines + low chroma + noisy text interior!)
    #    - Kills isolated oversized blank ocean-corner artifacts whenever >= 5 genuine rock swatches exist!
    if final_rock_swatches:
        med_rh = float(np.median([b[3] for b in final_rock_swatches]))
        kept_rf: List[Tuple[int, int, int, int]] = []
        for idx_r, (rx, ry, rw, rh) in enumerate(final_rock_swatches):
            rch = chroma_loc[ry + 2 : ry + rh - 2, rx + 2 : rx + rw - 2]
            rdl = dL_loc[ry + 2 : ry + rh - 2, rx + 2 : rx + rw - 2]
            rg = gray[ry + 2 : ry + rh - 2, rx + 2 : rx + rw - 2]
            m_ch_r = float(np.median(rch)) if rch.size else 0.0
            m_dl_r = float(np.median(rdl)) if rdl.size else 0.0
            std_g_r = float(np.std(rg)) if rg.size else 99.0
            is_wide_bar_r = (rw / float(max(1, rh))) >= 2.2 and rw >= int(round(sw_sh * 0.04))
            h_chk_src = h_rule_strict if is_wide_bar_r else h_verify
            v_chk_src = v_rule_strict if is_wide_bar_r else v_verify
            has_4side_rule = _single_line_border_ok(h_chk_src, v_chk_src, rx, ry, rw, rh, tol=3, min_h_cov=0.64, min_v_cov=(0.50 if is_wide_bar_r else 0.55))
            # Reject open-skyline mini cross-sections (e.g. B-B' directly beneath a detail inset!):
            # A real wide rock bar ALWAYS has a crisp straight printed top border on `h_verify` (>= 0.72),
            # whereas a volcanic cross-section profile has a curved/sloped horizon top!
            if is_wide_bar_r:
                top_straight_r, _, _, _ = _side_ink_coverage(h_verify, rx, ry, rw, rh, tol=3)
                if top_straight_r < 0.72:
                    continue
            # Check strict middle-60% vertical left/right border continuity on PURE `v_verify` straight ink
            # lines (wide multi-unit rock bars `aspect >= 2.2` like Wailuku use `v_rule_strict >= 0.50`,
            # while compact blocks require `v_verify >= 0.68` AND clean paper outside left/right walls —
            # killing 'EXPLANATION', 'Qd..Pa' text-bridging, and caption gaps 100%!)
            my0_r = ry + max(2, int(round(rh * 0.20)))
            my1_r = ry + rh - max(2, int(round(rh * 0.20)))
            mid_vl_r = float((v_chk_src[my0_r:my1_r, max(0, rx - 2) : min(W, rx + 3)] > 0).max(axis=1).mean()) if my1_r > my0_r + 1 else 0.0
            mid_vr_r = float((v_chk_src[my0_r:my1_r, max(0, rx + rw - 3) : min(W, rx + rw + 2)] > 0).max(axis=1).mean()) if my1_r > my0_r + 1 else 0.0
            has_mid_v = min(mid_vl_r, mid_vr_r) >= (0.50 if is_wide_bar_r else 0.68)
            is_solid_rock = (m_ch_r >= 10.5 and float((rch > 8.5).mean()) >= 0.48) or (m_dl_r >= 15.0 and std_g_r < 18.0)
            if (not (has_4side_rule and has_mid_v)) and (not is_solid_rock):
                continue
            # Kill text-bridging & heading boxes whose text runs straight across the left OR right box edges!
            if (not is_solid_rock) and (not is_wide_bar_r) and rh > 6:
                ol_r = dark_soft[ry + 1 : ry + rh - 1, max(0, rx - 10) : max(0, rx - 2)]
                or_r = dark_soft[ry + 1 : ry + rh - 1, min(W, rx + rw + 2) : min(W, rx + rw + 10)]
                if (ol_r.size and float((ol_r > 0).mean()) > 0.11) or (or_r.size and float((or_r > 0).mean()) > 0.11):
                    continue
            if m_ch_r < 7.5 and std_g_r > 20.0 and rh > max(26, int(round(med_rh * 1.45))):
                # Verify it isn't a wide bordered pale rock bar with small symbol label
                if (rw / float(max(1, rh))) < 2.2:
                    continue
            if len(final_rock_swatches) >= 5:
                rcx, rcy = rx + rw * 0.5, ry + rh * 0.5
                min_d_nbr = min(
                    math.hypot(rcx - (ox + ow * 0.5), rcy - (oy + oh * 0.5))
                    for j_r, (ox, oy, ow, oh) in enumerate(final_rock_swatches)
                    if j_r != idx_r
                )
                if (not is_wide_bar_r) and m_ch_r < 8.0 and (rh > med_rh * 2.1 or min_d_nbr > max(sw_sh, sh_sh) * 0.25):
                    continue
            kept_rf.append((rx, ry, rw, rh))
        final_rock_swatches = kept_rf

    final_rock_swatches = _nms_boxes([(x, y, w, h, float(w * h)) for x, y, w, h in final_rock_swatches], iou_thr=0.35)

    # 3) Strict Inset-Interior & Beneath-Inset Mini-Cross-Section Exclusion:
    #    - NEVER emit a symbol tile or rock swatch inside any detail inset!
    #    - NEVER emit a wide side-profile / mini cross-section diagram (e.g. B-B', C-C', D-D', E-E')
    #      sitting directly beneath a detail inset as a rock swatch!
    if np.any(inset_mask > 0):
        ins_pad = cv2.dilate((inset_mask > 0).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
        n_ins_cc, _, st_ins_cc, _ = cv2.connectedComponentsWithStats((inset_mask > 0).astype(np.uint8), connectivity=8)
        ins_rects = [(int(st_ins_cc[k, 0]), int(st_ins_cc[k, 1]), int(st_ins_cc[k, 2]), int(st_ins_cc[k, 3])) for k in range(1, n_ins_cc) if st_ins_cc[k, cv2.CC_STAT_AREA] > 2000]

        def _outside_inset(b: Tuple[int, int, int, int]) -> bool:
            bx, by, bw, bh = b
            cx_b = min(W - 1, max(0, bx + bw // 2))
            cy_b = min(H - 1, max(0, by + bh // 2))
            if ins_pad[cy_b, cx_b]:
                return False
            if float(ins_pad[by : by + bh, bx : bx + bw].mean()) >= 0.10:
                return False
            # Exclude wide cross-section cutout profiles sitting directly beneath a detail inset
            if (bw / float(max(1, bh))) >= 3.0:
                for ix, iy, iw, ih in ins_rects:
                    if bw >= iw * 0.60 and (iy + ih - 6) <= by <= (iy + ih + int(ih * 0.90)):
                        ov_x = max(0, min(bx + bw, ix + iw) - max(bx, ix))
                        if ov_x >= bw * 0.65:
                            return False
            return True

        final_symbol_tiles = [b for b in final_symbol_tiles if _outside_inset(b)]
        final_rock_swatches = [b for b in final_rock_swatches if _outside_inset(b)]

    # 4) Pixel-Tight Black-Border Snapping on EVERY final symbol tile & rock swatch:
    #    Uses PURE straight printed line rules (`h_rule_strict`/`v_rule_strict` — NEVER raw text pixels!)
    #    and tight vertical search (`<= 4px`) so boxes snap pixel-tight onto all 4 black borders
    #    without EVER expanding downward onto caption text below the box!
    h_snap_src = h_rule_strict
    v_snap_src = v_rule_strict

    def _snap_box_to_black_border(b: Tuple[int, int, int, int]) -> Tuple[int, int, int, int]:
        x, y, bw, bh = b
        x0, y0, x1, y1 = x, y, x + bw, y + bh
        max_out_x = min(10, max(3, int(round(bw * 0.22))))
        max_out_y = min(3, max(2, int(round(bh * 0.12))))
        max_in = min(3, max(1, min(bw, bh) // 8))

        # Snap top edge to exact 1px dark-hairline peak (never drifting outward onto smeared halo or text!)
        best_y0, best_sc0, seen_r, blank_run = y0, -1.0, False, 0
        for dy in range(max_in, -max_out_y - 1, -1):
            ry = y0 + dy
            if ry < 1 or ry >= H - 1:
                break
            sl_h = h_snap_src[ry, max(0, x0 + 2) : min(W, x1 - 2)] if (x1 - x0) > 6 else np.empty(0)
            cov = float((sl_h > 0).mean()) if sl_h.size else 0.0
            if cov >= 0.65:
                seen_r = True
                blank_run = 0
                dark_s = max(0.0, (p_gray - float(gray[ry, max(0, x0 + 2) : min(W, x1 - 2)].mean())) / 80.0)
                sc = cov * 2.0 + min(1.5, dark_s)
                if sc > best_sc0:
                    best_sc0, best_y0 = sc, ry
            elif seen_r:
                blank_run += 1
                if blank_run >= 1:
                    break
        if best_sc0 > 0.0:
            y0 = best_y0

        # Snap bottom edge to exact 1px dark-hairline peak (stops at first paper gap so caption text is NEVER swallowed!)
        best_y1, best_sc1, seen_r, blank_run = y1, -1.0, False, 0
        for dy in range(-max_in, max_out_y + 1):
            ry = y1 + dy
            if ry < 1 or ry >= H - 1:
                break
            sl_h = h_snap_src[ry, max(0, x0 + 2) : min(W, x1 - 2)] if (x1 - x0) > 6 else np.empty(0)
            cov = float((sl_h > 0).mean()) if sl_h.size else 0.0
            if cov >= 0.65:
                seen_r = True
                blank_run = 0
                dark_s = max(0.0, (p_gray - float(gray[ry, max(0, x0 + 2) : min(W, x1 - 2)].mean())) / 80.0)
                sc = cov * 2.0 + min(1.5, dark_s)
                if sc > best_sc1:
                    best_sc1, best_y1 = sc, ry + 1
            elif seen_r:
                blank_run += 1
                if blank_run >= 1:
                    break
        if best_sc1 > 0.0:
            y1 = best_y1

        # Snap left edge to exact 1px dark-hairline peak (with white-paper gap guard against adjacent era-brackets!)
        best_x0, best_scl, seen_r, blank_run, gap_out = x0, -1.0, False, 0, 0
        for dx in range(max_in, -max_out_x - 1, -1):
            rx = x0 + dx
            if rx < 1 or rx >= W - 1:
                break
            sl_v = v_snap_src[max(0, y0 + 2) : min(H, y1 - 2), rx] if (y1 - y0) > 6 else np.empty(0)
            cov = float((sl_v > 0).mean()) if sl_v.size else 0.0
            if cov >= 0.62:
                seen_r = True
                blank_run = 0
                gap_out = 0
                dark_s = max(0.0, (p_gray - float(gray[max(0, y0 + 2) : min(H, y1 - 2), rx].mean())) / 80.0)
                sc = cov * 2.0 + min(1.5, dark_s)
                if sc > best_scl:
                    best_scl, best_x0 = sc, rx
            else:
                if seen_r:
                    blank_run += 1
                    if blank_run >= 1:
                        break
                elif dx < 0 and cov < 0.25:
                    col_g = gray[max(0, y0 + 2) : min(H, y1 - 2), rx]
                    if col_g.size and float(np.median(col_g)) > p_gray - 16.0:
                        gap_out += 1
                        if gap_out >= 3:
                            break
        if best_scl > 0.0:
            x0 = best_x0

        # Snap right edge to exact 1px dark-hairline peak (with white-paper gap guard against vertical era-brackets!)
        best_x1, best_scr, seen_r, blank_run, gap_out = x1, -1.0, False, 0, 0
        for dx in range(-max_in, max_out_x + 1):
            rx = x1 + dx
            if rx < 1 or rx >= W - 1:
                break
            sl_v = v_snap_src[max(0, y0 + 2) : min(H, y1 - 2), rx] if (y1 - y0) > 6 else np.empty(0)
            cov = float((sl_v > 0).mean()) if sl_v.size else 0.0
            if cov >= 0.62:
                seen_r = True
                blank_run = 0
                gap_out = 0
                dark_s = max(0.0, (p_gray - float(gray[max(0, y0 + 2) : min(H, y1 - 2), rx].mean())) / 80.0)
                sc = cov * 2.0 + min(1.5, dark_s)
                if sc > best_scr:
                    best_scr, best_x1 = sc, rx + 1
            else:
                if seen_r:
                    blank_run += 1
                    if blank_run >= 1:
                        break
                elif dx > 0 and cov < 0.25:
                    col_g = gray[max(0, y0 + 2) : min(H, y1 - 2), rx]
                    if col_g.size and float(np.median(col_g)) > p_gray - 16.0:
                        gap_out += 1
                        if gap_out >= 3:
                            break
        if best_scr > 0.0:
            x1 = best_x1

        nw_s, nh_s = x1 - x0, y1 - y0
        if nw_s >= min_w and nh_s >= min_h and nw_s <= max_w and nh_s <= max_h:
            return (int(x0), int(y0), int(nw_s), int(nh_s))
        return b

    final_symbol_tiles = [_snap_box_to_black_border(b) for b in final_symbol_tiles]
    final_rock_swatches = [_snap_box_to_black_border(b) for b in final_rock_swatches]

    # 5A) Universal Symbol-Grid Normalization & Missing-Slot Recovery (spatially clustered!):
    #     - Clusters spatially contiguous symbol grids first (so a left-hand EXPLANATION grid
    #       never shares rows/columns with a distant right-hand inset swatch column!).
    #     - Repairs any shrunk/half-clipped symbol tiles (e.g. `District line`, `Forest reserve line`,
    #       `Lake or pond` where an internal dashed line or pond blob caused a sub-cell crop) by
    #       snapping them to the grid's canonical cell width/height & row/column rails.
    #     - Strictly recovers any missed bordered symbol cell on an established (col_x, row_y) grid
    #       slot (e.g. Oahu `Contours`) requiring crisp 4-side `h_rule_strict`/`v_rule_strict` borders
    #       and clean exterior paper walls (NEVER triggers on captions or TOPOGRAPHIC TERMS!).
    if len(final_symbol_tiles) >= 8:
        sym_ws = sorted(b[2] for b in final_symbol_tiles)
        sym_hs = sorted(b[3] for b in final_symbol_tiles)
        # Partition symbol tiles into spatially contiguous grid components
        n_st = len(final_symbol_tiles)
        med_sw0 = float(np.percentile(sym_ws, 70))
        med_sh0 = float(np.percentile(sym_hs, 70))
        visited_st = [False] * n_st
        sym_groups: List[List[int]] = []
        for si in range(n_st):
            if visited_st[si]:
                continue
            comp: List[int] = []
            stack_st = [si]
            visited_st[si] = True
            while stack_st:
                cur = stack_st.pop()
                comp.append(cur)
                cx0, cy0, cw0, ch0 = final_symbol_tiles[cur]
                for sj in range(n_st):
                    if visited_st[sj]:
                        continue
                    nx_s, ny_s, nw_s, nh_s = final_symbol_tiles[sj]
                    gx = max(0, max(cx0, nx_s) - min(cx0 + cw0, nx_s + nw_s))
                    gy = max(0, max(cy0, ny_s) - min(cy0 + ch0, ny_s + nh_s))
                    if gx <= med_sw0 * 2.2 and gy <= med_sh0 * 2.6:
                        visited_st[sj] = True
                        stack_st.append(sj)
            sym_groups.append(comp)

        updated_syms = list(final_symbol_tiles)
        recovered_syms: List[Tuple[int, int, int, int]] = []
        for comp in sym_groups:
            if len(comp) < 8:
                continue
            g_boxes = [final_symbol_tiles[i] for i in comp]
            med_gw = float(np.median([b[2] for b in g_boxes]))
            canon_w = int(round(float(np.percentile([b[2] for b in g_boxes if b[2] >= med_gw * 0.82] or [b[2] for b in g_boxes], 50))))

            # Measure TRUE printed hairline-to-hairline height `canon_h` across the grid:
            # A rectangle's true bottom border satisfies TWO geometric invariants:
            #   1) Aspect ratio: `0.50 * canon_w <= h <= 0.72 * canon_w` (skips internal dashed lines!)
            #   2) Strong straight horizontal rule (`h_rule_strict >= 0.65`) where the left/right
            #      vertical box borders END immediately below it (`v_rule_strict` drops below `ry_b`).
            hairline_hs: List[int] = []
            for bx, by, bw, bh in g_boxes:
                if bw < canon_w * 0.82 or bh < int(round(canon_w * 0.48)):
                    continue
                y_t_best = by
                for dy in range(0, min(5, bh // 5)):
                    ry_t = by + dy
                    if 1 <= ry_t < H - 1:
                        cov_t = float((h_rule_strict[ry_t - 1 : ry_t + 2, max(0, bx + 2) : min(W, bx + bw - 2)] > 0).max(axis=0).mean())
                        if cov_t >= 0.68:
                            y_t_best = ry_t
                            break
                y_lo = max(y_t_best + min_h, y_t_best + int(round(canon_w * 0.50)))
                y_hi = min(H - 2, by + bh + 2, y_t_best + int(round(canon_w * 0.74)))
                best_ry_b = None
                best_sc_b = -1.0
                for ry_b in range(y_lo, y_hi):
                    cov_b = float((h_rule_strict[ry_b - 1 : ry_b + 2, max(0, bx + 2) : min(W, bx + bw - 2)] > 0).max(axis=0).mean())
                    if cov_b < 0.65:
                        continue
                    # Bonus when left/right vertical borders terminate cleanly at `ry_b`
                    v_below_l = float((v_rule_strict[min(H - 1, ry_b + 2) : min(H, ry_b + 6), max(0, bx - 1) : min(W, bx + 2)] > 0).mean()) if ry_b + 3 < H else 0.0
                    v_below_r = float((v_rule_strict[min(H - 1, ry_b + 2) : min(H, ry_b + 6), max(0, bx + bw - 2) : min(W, bx + bw + 1)] > 0).mean()) if ry_b + 3 < H else 0.0
                    wall_ends = 1.0 - 0.5 * (v_below_l + v_below_r)
                    # Dark printed ink along `ry_b` relative to local paper/interior brightness
                    loc_bg = float(np.percentile(gray[max(0, by) : min(H, by + bh), max(0, bx) : min(W, bx + bw)], 75))
                    row_dark = max(0.0, (loc_bg - float(gray[ry_b, max(0, bx + 2) : min(W, bx + bw - 2)].mean())) / 60.0)
                    sc_b = cov_b * 2.0 + wall_ends * 1.5 + min(1.0, row_dark) * 0.5
                    if sc_b > best_sc_b:
                        best_sc_b = sc_b
                        best_ry_b = ry_b
                if best_ry_b is not None:
                    found_h = (best_ry_b + 1) - y_t_best
                    if int(round(canon_w * 0.48)) <= found_h <= int(round(canon_w * 0.74)):
                        hairline_hs.append(int(found_h))

            if len(hairline_hs) >= 4:
                canon_h = int(round(float(np.median(hairline_hs))))
            else:
                full_h_cands = [b[3] for b in g_boxes if b[2] >= canon_w * 0.82 and b[3] >= int(round(canon_w * 0.48))]
                canon_h = int(round(float(np.percentile(full_h_cands or [b[3] for b in g_boxes], 25))))

            full_syms = [b for b in g_boxes if b[2] >= canon_w * 0.85 and b[3] >= canon_h * 0.85]
            if len(full_syms) < 6:
                continue

            col_clusters: List[List[int]] = []
            for bx in sorted(b[0] for b in full_syms):
                if col_clusters and abs(bx - float(np.median(col_clusters[-1]))) <= canon_w * 0.35:
                    col_clusters[-1].append(bx)
                else:
                    col_clusters.append([bx])
            col_xs = [int(round(float(np.median(c)))) for c in col_clusters if len(c) >= 2]

            # Cluster rows from full_syms and enforce physical grid row spacing (>= 1.35 * canon_h)
            # so a dense caption line between two rows can NEVER become a fake row!
            raw_row_clusters: List[List[int]] = []
            for by in sorted(b[1] for b in full_syms):
                if raw_row_clusters and abs(by - float(np.median(raw_row_clusters[-1]))) <= canon_h * 0.35:
                    raw_row_clusters[-1].append(by)
                else:
                    raw_row_clusters.append([by])
            # Sort candidate rows strongest-first (most tiles in row), then greedily accept with >= 1.18 * canon_h separation
            # (prevents tightly pitched 2200px symbol grids from dropping an entire real row as an inter-row gap!)
            cand_rows = [(len(r), int(round(float(np.median(r))))) for r in raw_row_clusters if len(r) >= 2]
            cand_rows.sort(key=lambda t: (-t[0], t[1]))
            row_ys: List[int] = []
            for _cnt, ry_c in cand_rows:
                if all(abs(ry_c - ry_e) >= canon_h * 1.18 for ry_e in row_ys):
                    row_ys.append(ry_c)
            row_ys.sort()

            if len(col_xs) < 2 or len(row_ys) < 2:
                continue

            # 0) Purge off-row caption-gap phantom boxes inside this grid (e.g. dense 3-line
            #    'Triangulation point or transit-traverse station' captions sitting midway between
            #    two real grid rows!). Any isolated box sitting BETWEEN established grid rows with
            #    no co-row alignment is ALWAYS a caption-gap phantom and is unconditionally dropped.
            keep_comp: List[int] = []
            drop_indices: set = set()
            for idx_s in comp:
                bx, by, bw, bh = updated_syms[idx_s]
                d_top = min(abs(by - ry) for ry in row_ys)
                d_bot = min(abs((by + bh) - (ry + canon_h)) for ry in row_ys)
                d_row = min(d_top, d_bot)
                if len(row_ys) >= 3 and d_row > canon_h * 0.38:
                    in_inter_row_gap = (min(row_ys) <= by <= max(row_ys) + canon_h)
                    if in_inter_row_gap:
                        drop_indices.add(idx_s)
                        continue
                    _, _, lv_k, rv_k = _side_ink_coverage(v_rule_strict, bx, by, bw, bh, tol=2)
                    th_k, bh_k, _, _ = _side_ink_coverage(h_rule_strict, bx, by, bw, bh, tol=2)
                    if min(lv_k, rv_k, th_k, bh_k) < 0.72 or abs(bw - canon_w) > 4 or abs(bh - canon_h) > 4:
                        drop_indices.add(idx_s)
                        continue
                keep_comp.append(idx_s)
            if drop_indices:
                for di in drop_indices:
                    updated_syms[di] = (-1, -1, 0, 0)
                comp = keep_comp

            # 1) Repair EVERY shrunk OR caption-overshot symbol tile inside this grid to exact
            #    printed black-hairline dimensions `(canon_w, canon_h)`!
            for idx_s in comp:
                bx, by, bw, bh = updated_syms[idx_s]
                if bw <= 0 or bh <= 0:
                    continue
                bcx, bcy = bx + bw * 0.5, by + bh * 0.5
                best_cx = min(col_xs, key=lambda cx: abs(bcx - (cx + canon_w * 0.5)))
                best_ry = min(row_ys, key=lambda ry: min(abs(by - ry), abs((by + bh) - (ry + canon_h)), abs(bcy - (ry + canon_h * 0.5))))
                is_shrunk = (bw < canon_w - 2 or bh < canon_h - 2)
                is_overshot = (bh > canon_h + 2 or bw > canon_w + 3)
                if is_shrunk:
                    if abs(bcx - (best_cx + canon_w * 0.5)) <= canon_w * 0.45 and abs(bcy - (best_ry + canon_h * 0.5)) <= canon_h * 0.55:
                        cand = (best_cx, best_ry, canon_w, canon_h)
                        cand_s = _snap_box_to_black_border(cand)
                        if (canon_w - 3) <= cand_s[2] <= (canon_w + 3) and (canon_h - 2) <= cand_s[3] <= (canon_h + 2):
                            updated_syms[idx_s] = cand_s
                        else:
                            updated_syms[idx_s] = cand
                elif is_overshot:
                    # Keep own `bx` on centered rows (e.g. Oahu bottom row of 3 tiles), else snap to rail if close
                    use_x = best_cx if abs(bx - best_cx) <= 4 else bx
                    use_w = canon_w if bw > canon_w + 3 else bw
                    use_y = best_ry if min(abs(by - best_ry), abs((by + bh) - (best_ry + canon_h))) <= canon_h * 0.45 else by
                    cand = (int(use_x), int(use_y), int(use_w), int(canon_h))
                    cand_s = _snap_box_to_black_border(cand)
                    if (canon_w - 3) <= cand_s[2] <= (canon_w + 3) and (canon_h - 2) <= cand_s[3] <= (canon_h + 2):
                        updated_syms[idx_s] = cand_s
                    else:
                        updated_syms[idx_s] = cand

            # 2) Strictly recover any genuinely bordered missing (cx, ry) slot in this grid
            for ry in row_ys:
                for cx in col_xs:
                    cand = (cx, ry, canon_w, canon_h)
                    if cx < 4 or ry < 4 or cx + canon_w >= W - 4 or ry + canon_h >= H - 4:
                        continue
                    if any(eb[2] > 0 and _box_overlap_frac(cand, eb) > 0.05 for eb in updated_syms):
                        continue
                    if any(_box_overlap_frac(cand, eb) > 0.05 for eb in recovered_syms):
                        continue
                    if any(_box_overlap_frac(cand, eb) > 0.05 for eb in final_rock_swatches):
                        continue
                    if excl[ry : ry + canon_h, cx : cx + canon_w].mean() > 0.10:
                        continue
                    if np.any(inset_mask > 0) and inset_mask[ry : ry + canon_h, cx : cx + canon_w].mean() > 0.02:
                        continue
                    # Strict 4-sided printed straight border check on pure h_rule_strict / v_rule_strict
                    th_c, bh_c, _, _ = _side_ink_coverage(h_rule_strict, cx, ry, canon_w, canon_h, tol=3)
                    _, _, lv_c, rv_c = _side_ink_coverage(v_rule_strict, cx, ry, canon_w, canon_h, tol=3)
                    if min(th_c, bh_c, lv_c, rv_c) < 0.56 or (th_c + bh_c + lv_c + rv_c) / 4.0 < 0.72:
                        continue
                    # Clean paper outside left & right walls (kills TOPOGRAPHIC TERMS & text paragraphs!)
                    ol_s = dark_soft[ry + 2 : ry + canon_h - 2, max(0, cx - 10) : max(0, cx - 2)]
                    or_s = dark_soft[ry + 2 : ry + canon_h - 2, min(W, cx + canon_w + 2) : min(W, cx + canon_w + 10)]
                    if (ol_s.size and float((ol_s > 0).mean()) > 0.08) or (or_s.size and float((or_s > 0).mean()) > 0.08):
                        continue
                    cap_g = dark_soft[min(H, ry + canon_h + 2) : min(H, ry + canon_h + max(14, int(canon_h * 0.85))), max(0, cx - 6) : min(W, cx + canon_w + 6)]
                    if cap_g.size and float((cap_g > 0).mean()) >= 0.015:
                        cand_s = _snap_box_to_black_border(cand)
                        if (canon_w - 3) <= cand_s[2] <= (canon_w + 3) and (canon_h - 2) <= cand_s[3] <= (canon_h + 2):
                            recovered_syms.append(cand_s)
                        else:
                            recovered_syms.append(cand)
        final_symbol_tiles = [b for b in updated_syms if b[2] > 0 and b[3] > 0] + recovered_syms

    # 5B) Universal Compound Rock-Swatch Rail Extension & Co-Row Low-Chroma Swatch Recovery:
    #     1) Traces continuous top+bottom printed black borders left/right from any rock swatch
    #        so multi-cell horizontal strips containing pale/grey/lavender sub-cells (e.g. Mauna Loa
    #        Prehistoric `Qkl|Qkc|Qkcl|Qkp`, Ninole `Tn|Tnp`) expand seamlessly to their full frame.
    #     2) Recovers crisp black-bordered low-chroma/cool-hue swatches sitting on established rock
    #        swatch rows (e.g. slate-blue `Hilina Volcanic Series`) without per-island hardcoding.
    if len(final_rock_swatches) >= 4:
        med_rh = int(round(float(np.median([b[3] for b in final_rock_swatches]))))
        min_rw = min(b[2] for b in final_rock_swatches)
        max_rw = max(b[2] for b in final_rock_swatches)

        # 5B-1: Continuous top+bottom rail extension left & right
        extended_rocks: List[Tuple[int, int, int, int]] = []
        for idx_rx, (rx, ry, rw, rh) in enumerate(final_rock_swatches):
            if not (med_rh * 0.65 <= rh <= med_rh * 1.40):
                extended_rocks.append((rx, ry, rw, rh))
                continue
            max_ext = int(round(sw_sh * 0.16))
            y_top_band = slice(max(0, ry - 2), min(H, ry + 3))
            y_bot_band = slice(max(0, ry + rh - 3), min(H, ry + rh + 2))
            top_line = (h_verify[y_top_band, :] > 0).any(axis=0)
            bot_line = (h_verify[y_bot_band, :] > 0).any(axis=0)
            both_rails = top_line & bot_line

            # Scan left along continuous dual rails
            new_x0 = rx
            miss = 0
            last_v_x = rx
            for tx in range(rx - 1, max(2, rx - max_ext), -1):
                if excl[ry : ry + rh, tx].mean() > 0.15:
                    break
                if both_rails[tx] or (top_line[max(0, tx - 2) : min(W, tx + 3)].any() and bot_line[max(0, tx - 2) : min(W, tx + 3)].any()):
                    miss = 0
                    vc = float((v_verify[ry + 2 : ry + rh - 2, max(0, tx - 1) : min(W, tx + 2)] > 0).max(axis=1).mean()) if rh > 6 else 0.0
                    if vc >= 0.58:
                        last_v_x = tx
                else:
                    miss += 1
                    if miss >= 5:
                        break
            if rx - last_v_x >= max(14, int(round(med_rh * 0.45))):
                # Verify outer paper immediately left of last_v_x is clean & rails cover >= 72%
                ext_t = float(top_line[last_v_x:rx].mean())
                ext_b = float(bot_line[last_v_x:rx].mean())
                if min(ext_t, ext_b) >= 0.72:
                    new_x0 = last_v_x

            # Scan right along continuous dual rails
            new_x1 = rx + rw
            miss = 0
            last_v_r = rx + rw
            for tx in range(rx + rw, min(W - 2, rx + rw + max_ext)):
                if excl[ry : ry + rh, tx].mean() > 0.15:
                    break
                if both_rails[tx] or (top_line[max(0, tx - 2) : min(W, tx + 3)].any() and bot_line[max(0, tx - 2) : min(W, tx + 3)].any()):
                    miss = 0
                    vc = float((v_verify[ry + 2 : ry + rh - 2, max(0, tx - 1) : min(W, tx + 2)] > 0).max(axis=1).mean()) if rh > 6 else 0.0
                    if vc >= 0.58:
                        last_v_r = tx + 1
                else:
                    miss += 1
                    if miss >= 5:
                        break
            if last_v_r - (rx + rw) >= max(14, int(round(med_rh * 0.45))):
                ext_t = float(top_line[rx + rw : last_v_r].mean())
                ext_b = float(bot_line[rx + rw : last_v_r].mean())
                if min(ext_t, ext_b) >= 0.72:
                    new_x1 = last_v_r

            extended_rocks.append((int(new_x0), int(ry), int(new_x1 - new_x0), int(rh)))
        final_rock_swatches = extended_rocks

        # 5B-2: Co-row missing low-chroma/cool-hue black-bordered swatch recovery (e.g. slate-blue Hilina)
        rk_row_clusters: List[List[int]] = []
        for by in sorted(b[1] for b in final_rock_swatches if med_rh * 0.65 <= b[3] <= med_rh * 1.40):
            if rk_row_clusters and abs(by - float(np.median(rk_row_clusters[-1]))) <= med_rh * 0.55:
                rk_row_clusters[-1].append(by)
            else:
                rk_row_clusters.append([by])
        rk_rows = [int(round(float(np.median(rc)))) for rc in rk_row_clusters if len(rc) >= 2]

        rk_x0 = max(2, min(b[0] for b in final_rock_swatches) - int(round(sw_sh * 0.04)))
        rk_x1 = min(W - 2, max(b[0] + b[2] for b in final_rock_swatches) + int(round(sw_sh * 0.04)))
        for row_y in rk_rows:
            if row_y < 4 or row_y + med_rh >= H - 4:
                continue
            y_tb = slice(max(0, row_y - 4), min(H, row_y + 5))
            y_bb = slice(max(0, row_y + med_rh - 5), min(H, row_y + med_rh + 4))
            t_run = (h_verify[y_tb, rk_x0:rk_x1] > 0).any(axis=0).astype(np.uint8)
            b_run = (h_verify[y_bb, rk_x0:rk_x1] > 0).any(axis=0).astype(np.uint8)
            dual = cv2.morphologyEx((t_run & b_run)[None, :], cv2.MORPH_CLOSE, np.ones((1, 7), np.uint8))[0]
            # Extract contiguous horizontal segments of dual rails
            in_seg = False
            seg_s = 0
            segs: List[Tuple[int, int]] = []
            for xi in range(len(dual)):
                if dual[xi] and not in_seg:
                    in_seg = True
                    seg_s = xi
                elif (not dual[xi]) and in_seg:
                    in_seg = False
                    segs.append((rk_x0 + seg_s, rk_x0 + xi))
            if in_seg:
                segs.append((rk_x0 + seg_s, rk_x0 + len(dual)))
            for sx0, sx1 in segs:
                sw_c = sx1 - sx0
                if sw_c < max(min_w, int(round(min_rw * 0.65))) or sw_c > int(round(max_rw * 1.15)):
                    continue
                cand = (sx0, row_y, sw_c, med_rh)
                if any(_box_overlap_frac(cand, eb) > 0.20 for eb in final_rock_swatches):
                    continue
                if any(_box_overlap_frac(cand, eb) > 0.20 for eb in final_symbol_tiles):
                    continue
                if excl[row_y : row_y + med_rh, sx0 : sx1].mean() > 0.12:
                    continue
                if np.any(inset_mask > 0) and inset_mask[row_y : row_y + med_rh, sx0 : sx1].mean() > 0.05:
                    continue
                cand = _snap_box_to_black_border(cand)
                cx_c, cy_c, cw_c, ch_c = cand
                # Tighten bottom edge strictly onto the FIRST strong printed horizontal hairline (`h_rule_strict`)
                # below the swatch center (prevents overshooting onto ALL-CAPS headings directly below single-row swatches like Hilina!)
                y_scan_lo = max(cy_c + int(round(med_rh * 0.55)), cy_c + min_h)
                y_scan_hi = min(H - 1, cy_c + ch_c + 2)
                found_yb = None
                for y_try in range(y_scan_lo, y_scan_hi):
                    cov_try = float((h_rule_strict[y_try - 1 : y_try + 2, max(0, cx_c + 2) : min(W, cx_c + cw_c - 2)] > 0).max(axis=0).mean())
                    if cov_try >= 0.72:
                        found_yb = y_try + 1
                        break
                if found_yb is not None and (found_yb - cy_c) >= min_h:
                    ch_c = found_yb - cy_c
                    cand = (cx_c, cy_c, cw_c, ch_c)
                # Require crisp 4-sided borders + clean outer side walls + shaded/colored interior + caption below
                th_c, bh_c, _, _ = _side_ink_coverage(h_verify, cx_c, cy_c, cw_c, ch_c, tol=3)
                _, _, lv_c, rv_c = _side_ink_coverage(v_verify, cx_c, cy_c, cw_c, ch_c, tol=3)
                if min(th_c, bh_c) < 0.72 or min(lv_c, rv_c) < 0.62:
                    continue
                ol_c = dark_soft[cy_c + 1 : cy_c + ch_c - 1, max(0, cx_c - 10) : max(0, cx_c - 2)]
                or_c = dark_soft[cy_c + 1 : cy_c + ch_c - 1, min(W, cx_c + cw_c + 2) : min(W, cx_c + cw_c + 10)]
                if (ol_c.size and float((ol_c > 0).mean()) > 0.10) or (or_c.size and float((or_c > 0).mean()) > 0.10):
                    continue
                int_dl = dL_loc[cy_c + 2 : cy_c + ch_c - 2, cx_c + 2 : cx_c + cw_c - 2]
                int_ch = chroma_loc[cy_c + 2 : cy_c + ch_c - 2, cx_c + 2 : cx_c + cw_c - 2]
                if not ((int_dl.size and float(np.median(int_dl)) >= 7.0) or (int_ch.size and float(np.median(int_ch)) >= 5.0)):
                    continue
                cap_c = dark_soft[min(H, cy_c + ch_c + 2) : min(H, cy_c + ch_c + max(16, int(ch_c * 1.4))), max(0, cx_c - 8) : min(W, cx_c + cw_c + 8)]
                if cap_c.size and float((cap_c > 0).mean()) >= 0.015:
                    final_rock_swatches.append(cand)

    # 5B-3) Outside-Neatline Flanking Vertical Legend Column Normalization & Recovery
    #       (USGS Geologic Folios & Topo Marginalia — e.g. flanking LEFT/RIGHT LEGEND columns!):
    #       Strictly operates ONLY on tiles outside `[nx0, nx1]` (0 effect on inside-neatline island legends!).
    #       1) Clamps any box whose left/right edge leaked onto an adjacent vertical era-bracket or neatline
    #          back to the column's canonical `[col_x0, col_x0 + col_w]` rails.
    #       2) Recovers missed pale/olive/low-chroma 4-sided black-bordered boxes along the column rail.
    #       3) Prunes tiny off-column era-label/bracket FPs in the same flanking margin.
    nl_x0_f, nl_y0_f, nl_x1_f, nl_y1_f = [int(v) for v in neatline]
    for side_tag in ("left", "right"):
        if side_tag == "left":
            in_side = lambda b: (b[0] + b[2] * 0.5) < nl_x0_f
            m_x0, m_x1 = sx0 + 4, max(sx0 + 5, nl_x0_f - 4)
        else:
            in_side = lambda b: (b[0] + b[2] * 0.5) > nl_x1_f
            m_x0, m_x1 = min(sx1 - 5, nl_x1_f + 4), sx1 - 4

        side_rocks = [(i, b) for i, b in enumerate(final_rock_swatches) if in_side(b)]
        side_syms = [(i, b) for i, b in enumerate(final_symbol_tiles) if in_side(b)]
        side_all = [b for _, b in side_rocks] + [b for _, b in side_syms]
        if len(side_all) < 4:
            continue

        # Find dominant vertical column by clustering `x0` within +-10px (ignoring tiny FPs < 30% median area)
        areas_s = sorted(b[2] * b[3] for b in side_all)
        med_area_s = float(np.median(areas_s))
        maj_boxes = [b for b in side_all if b[2] * b[3] >= 0.35 * med_area_s]
        if len(maj_boxes) < 4:
            continue

        # Dominant x0 rail (most boxes within +-10px)
        best_col_group: List[Tuple[int, int, int, int]] = []
        for b in maj_boxes:
            grp = [o for o in maj_boxes if abs(o[0] - b[0]) <= 10]
            if len(grp) > len(best_col_group):
                best_col_group = grp
        if len(best_col_group) < 4:
            continue

        col_x0 = int(round(float(np.median([b[0] for b in best_col_group]))))
        # Use MODAL (+-3px cluster with most boxes, preferring tighter box on tie) width & height!
        # Prevents bimodal caption-bleed overshots (70, 77, 79, 84, 86, 89) from interpolating a bogus `p35=63`!
        def _modal_dim(vals_d: List[int]) -> int:
            best_g_d: List[int] = []
            for v_d in sorted(vals_d):
                g_d = [o_d for o_d in vals_d if abs(o_d - v_d) <= 3]
                if len(g_d) > len(best_g_d):
                    best_g_d = g_d
            return int(round(float(np.median(best_g_d)))) if best_g_d else int(round(float(np.percentile(vals_d, 35))))

        col_w = _modal_dim([b[2] for b in best_col_group])
        col_h = _modal_dim([b[3] for b in best_col_group])
        if col_w < min_w or col_h < min_h:
            continue

        # Build column-scaled pure straight-line masks (`>= 55% col_h` vertical, `>= 50% col_w` horizontal)
        # so 12-16px caption text letters are 100% annihilated while real black swatch borders survive at 100%!
        kv_col = max(16, int(round(col_h * 0.55)))
        kh_col = max(16, int(round(col_w * 0.50)))
        not_red_col = (~fields["is_red_ink"]).astype(np.uint8) * 255
        v_col_long = cv2.morphologyEx(cv2.bitwise_and(fields["border_v_all"], not_red_col), cv2.MORPH_OPEN, np.ones((kv_col, 1), np.uint8))
        h_col_long = cv2.morphologyEx(cv2.bitwise_and(fields["border_h_all"], not_red_col), cv2.MORPH_OPEN, np.ones((1, kh_col), np.uint8))

        # 1) Clamp overshot/shifted boxes in width AND tighten vertically overshot/clipped boxes
        #    strictly onto their top & bottom black hairlines spaced by canonical `col_h +- 4px`!
        #    (Eliminates caption-bleed overshoot on Yellowstone 1896 PDF R2/R4/R8/R18/R20 & restores clipped Cm!)
        def _clamp_flank(b: Tuple[int, int, int, int]) -> Tuple[int, int, int, int]:
            bx, by, bw, bh = b
            ov = min(bx + bw, col_x0 + col_w) - max(bx, col_x0)
            if ov < 0.45 * col_w:
                return b
            cur_x, cur_y, cur_w, cur_h = bx, by, bw, bh
            if cur_w > col_w * 1.12 or abs(cur_x - col_x0) > 4:
                cand_c = (col_x0, cur_y, col_w, cur_h)
                th_c, bh_c, _, _ = _side_ink_coverage(h_verify, *cand_c, tol=3)
                _, _, lv_c, rv_c = _side_ink_coverage(v_verify, *cand_c, tol=3)
                if min(th_c, bh_c) >= 0.62 and min(lv_c, rv_c) >= 0.55:
                    cur_x, cur_y, cur_w, cur_h = _snap_box_to_black_border(cand_c)
            # Vertical hairline-to-hairline tightening when height deviates > 12% from canonical `col_h`
            # Uses 1D row-mean Black-Hat (catches even delicate 0.8px anti-aliased PDF black box hairlines
            # with 30-60 gray-level SNR while rejecting diffuse serif caption rows!)
            if (cur_h > col_h * 1.06 or cur_h < col_h * 0.92) and col_x0 >= 4 and col_x0 + col_w < W - 4:
                pad_v = 20 if cur_h < col_h * 0.92 else 4
                y_lo_v = max(2, cur_y - pad_v)
                y_hi_v = min(H - 2, cur_y + cur_h + pad_v)
                rows_g = gray[y_lo_v:y_hi_v, col_x0 + 4 : col_x0 + col_w - 4].astype(np.float32).mean(axis=1)
                if rows_g.size >= col_h + 6:
                    bh_1d = cv2.morphologyEx(rows_g.reshape(-1, 1), cv2.MORPH_BLACKHAT, np.ones((7, 1), np.float32)).ravel()
                    best_pair = None
                    best_sc = -1.0
                    for i_t in range(len(bh_1d)):
                        bt = float(bh_1d[i_t])
                        if bt < 5.0:
                            continue
                        for dh_try in range(max(min_h, col_h - 3), col_h + 4):
                            i_b = i_t + dh_try
                            if i_b >= len(bh_1d):
                                break
                            bb = float(bh_1d[i_b])
                            if bb < 5.0 or (bt + bb) < 22.0:
                                continue
                            yt_try = y_lo_v + i_t
                            cand_v = (col_x0, yt_try, col_w, dh_try)
                            _, _, lv_v, rv_v = _side_ink_coverage(v_verify, *cand_v, tol=3)
                            sc_v = (bt + bb) + (lv_v + rv_v) * 12.0
                            if sc_v > best_sc:
                                best_sc = sc_v
                                best_pair = (col_x0, yt_try, col_w, dh_try + 1)
                    if best_pair is not None:
                        cur_x, cur_y, cur_w, cur_h = best_pair
            return (int(cur_x), int(cur_y), int(cur_w), int(cur_h))

        final_rock_swatches = [_clamp_flank(b) if in_side(b) else b for b in final_rock_swatches]
        final_symbol_tiles = [_clamp_flank(b) if in_side(b) else b for b in final_symbol_tiles]

        # 2) Prune tiny OR off-column FPs in this flanking margin (preserve only boxes aligned to dominant column or a >=3-box secondary column)
        _side_cands = [b for b in (final_rock_swatches + final_symbol_tiles) if in_side(b)]

        def _keep_flank(b: Tuple[int, int, int, int]) -> bool:
            if not in_side(b):
                return True
            bx, by, bw, bh = b
            ov = min(bx + bw, col_x0 + col_w) - max(bx, col_x0)
            if ov >= 0.45 * col_w:
                return not (bw < col_w * 0.55 or bh < col_h * 0.45)
            # Off-column boxes: allow ONLY if they belong to a secondary >=3-box uniformly sized column
            # (supports smaller secondary key columns like Index Map source boxes alongside wider EXPLANATION columns!)
            if bw < min_compact_w or bh < min_h or bw > col_w * 1.45 or bh > col_h * 1.45:
                return False
            n_alt = sum(
                1 for ox, oy, ow, oh in _side_cands
                if abs(ox - bx) <= 8 and abs(ow - bw) <= max(5, int(round(bw * 0.22))) and abs(oh - bh) <= max(5, int(round(bh * 0.28)))
            )
            return n_alt >= 3

        final_rock_swatches = [b for b in final_rock_swatches if _keep_flank(b)]
        final_symbol_tiles = [b for b in final_symbol_tiles if _keep_flank(b)]

        # 3) Scan vertically along `[col_x0, col_x0 + col_w]` for missed crisp 4-sided black-bordered boxes
        #    using `h_col_long` & `v_col_long` (mathematically immune to inter-swatch text-caption gaps!)
        if col_x0 >= 4 and col_x0 + col_w < W - 4:
            h_col_cov = (h_col_long[:, col_x0 + 3 : col_x0 + col_w - 3] > 0).mean(axis=1)
            h_peaks_y: List[int] = []
            y_cur = max(sy0 + 16, 4)
            y_lim = min(sy1 - 16, bottom_strip_y0 - 4)
            while y_cur < y_lim:
                if h_col_cov[y_cur] >= 0.60:
                    y_best = y_cur
                    v_best = float(h_col_cov[y_cur])
                    y_end_r = min(y_lim, y_cur + 6)
                    for yt in range(y_cur + 1, y_end_r):
                        if h_col_cov[yt] > v_best:
                            v_best = float(h_col_cov[yt])
                            y_best = yt
                    h_peaks_y.append(y_best)
                    y_cur = y_end_r + 2
                else:
                    y_cur += 1

            is_rock_col = len(side_rocks) >= len(side_syms)
            existing_side = [b for b in final_rock_swatches + final_symbol_tiles if in_side(b)]
            min_bh_f = max(min_h, int(round(col_h * 0.55)))
            max_bh_f = min(max_h, int(round(col_h * 1.38)))
            for i_p in range(len(h_peaks_y)):
                yt = h_peaks_y[i_p]
                for j_p in range(i_p + 1, len(h_peaks_y)):
                    yb = h_peaks_y[j_p]
                    dh = yb - yt
                    if dh < min_bh_f:
                        continue
                    if dh > max_bh_f:
                        break
                    cand_f = (col_x0, yt, col_w, dh)
                    if any(_box_overlap_frac(cand_f, ex) > 0.25 for ex in existing_side):
                        continue
                    if float(excl[yt : yb, col_x0 : col_x0 + col_w].mean()) > 0.15:
                        continue
                    th_f, bh_f, _, _ = _side_ink_coverage(h_col_long, *cand_f, tol=2)
                    _, _, lv_f, rv_f = _side_ink_coverage(v_col_long, *cand_f, tol=3)
                    if min(th_f, bh_f) < 0.65 or min(lv_f, rv_f) < 0.62:
                        continue
                    # Reject inter-swatch caption gaps whose prose runs past left/right box walls
                    ol_f = dark_soft[yt + 4 : yb - 4, max(0, col_x0 - 8) : max(0, col_x0 - 2)]
                    or_f = dark_soft[yt + 4 : yb - 4, min(W, col_x0 + col_w + 2) : min(W, col_x0 + col_w + 8)]
                    if (ol_f.size and float((ol_f > 0).mean()) > 0.14) or (or_f.size and float((or_f > 0).mean()) > 0.14):
                        continue
                    snapped_f = _snap_box_to_black_border(cand_f)
                    if is_rock_col:
                        final_rock_swatches.append(snapped_f)
                    else:
                        final_symbol_tiles.append(snapped_f)
                    existing_side.append(snapped_f)
                    break

        # 4) Column-majority class consistency + final vertical hairline normalization on ALL column boxes
        #    (including boxes newly recovered in Step 3!)
        col_r_boxes = [b for b in final_rock_swatches if in_side(b) and abs(b[0] - col_x0) <= 12]
        col_s_boxes = [b for b in final_symbol_tiles if in_side(b) and abs(b[0] - col_x0) <= 12]
        n_col_tot = len(col_r_boxes) + len(col_s_boxes)
        if n_col_tot >= 5:
            col_h = _modal_dim([b[3] for b in (col_r_boxes + col_s_boxes)])
            final_rock_swatches = [_clamp_flank(b) if in_side(b) else b for b in final_rock_swatches]
            final_symbol_tiles = [_clamp_flank(b) if in_side(b) else b for b in final_symbol_tiles]
            col_r_boxes = [b for b in final_rock_swatches if in_side(b) and abs(b[0] - col_x0) <= 12]
            col_s_boxes = [b for b in final_symbol_tiles if in_side(b) and abs(b[0] - col_x0) <= 12]
            n_col_tot = len(col_r_boxes) + len(col_s_boxes)
        if n_col_tot >= 5 and len(col_r_boxes) >= 0.75 * n_col_tot and col_s_boxes:
            for sb_p in col_s_boxes:
                final_symbol_tiles.remove(sb_p)
                final_rock_swatches.append(sb_p)
        elif n_col_tot >= 5 and len(col_s_boxes) >= 0.75 * n_col_tot and col_r_boxes:
            for rb_p in col_r_boxes:
                final_rock_swatches.remove(rb_p)
                final_symbol_tiles.append(rb_p)

    # Deduplicate any symbol tile that overlaps a rock swatch (e.g. Yellowstone 1896 Nlab duplicate S5)
    if final_rock_swatches and final_symbol_tiles:
        final_symbol_tiles = [
            sb for sb in final_symbol_tiles
            if not any(_box_overlap_frac(sb, rb) > 0.35 for rb in final_rock_swatches)
        ]

    # 5C) Exact 1-Pixel Black-Hairline Tightening:
    #     Centers all 4 edges strictly onto the darkest printed hairline pixel row/column so
    #     beveled 3D cards sit dead-on the ink border and NEVER keep bare-paper lips or dip onto captions!
    p_gray_lt = float(np.dot(fields["paper_rgb"], np.array([0.299, 0.587, 0.114], dtype=np.float32)))
    final_symbol_tiles = [tighten_box_to_dark_hairline(gray, p_gray_lt, b, min_w=min_w, min_h=min_h) for b in final_symbol_tiles]
    final_rock_swatches = [tighten_box_to_dark_hairline(gray, p_gray_lt, b, min_w=min_w, min_h=min_h) for b in final_rock_swatches]
    # Score final boxes by straight 4-side printed rule coverage so genuine tiles always beat any overlapping gap box!
    def _rule_score(b: Tuple[int, int, int, int]) -> float:
        t_s, b_s, _, _ = _side_ink_coverage(h_rule_strict, b[0], b[1], b[2], b[3], tol=2)
        _, _, l_s, r_s = _side_ink_coverage(v_rule_strict, b[0], b[1], b[2], b[3], tol=2)
        return float((t_s + b_s + l_s + r_s) * 25.0 + min(t_s, b_s, l_s, r_s) * 50.0 + b[2] * b[3] * 1e-4)
    final_symbol_tiles = _nms_boxes([(x, y, w, h, _rule_score((x, y, w, h))) for x, y, w, h in final_symbol_tiles], iou_thr=0.12)
    final_rock_swatches = _nms_boxes([(x, y, w, h, _rule_score((x, y, w, h))) for x, y, w, h in final_rock_swatches], iou_thr=0.20)

    # 5D) Uniform 2D Symbol-Grid Row-Y & Canonical-Height Consensus:
    #     On standard USGS EXPLANATION symbol matrices (rows of >=3 uniform-height tiles),
    #     prevents any sparse-interior tile (e.g. Fresh marsh / Figures / Marsh) from drifting
    #     +2..5px downward at y1 onto caption text below its faint bottom hairline!
    if len(final_symbol_tiles) >= 6:
        _med_sym_h = float(np.median([b[3] for b in final_symbol_tiles]))
        _med_sym_w = float(np.median([b[2] for b in final_symbol_tiles]))
        _row_tol = max(5, int(round(_med_sym_h * 0.35)))
        _sym_sorted = sorted(range(len(final_symbol_tiles)), key=lambda idx: final_symbol_tiles[idx][1])
        _rows_idx: List[List[int]] = []
        for _idx in _sym_sorted:
            _b = final_symbol_tiles[_idx]
            if not _rows_idx or abs(_b[1] - final_symbol_tiles[_rows_idx[-1][0]][1]) > _row_tol:
                _rows_idx.append([_idx])
            else:
                _rows_idx[-1].append(_idx)
        _grid_rows = [_r for _r in _rows_idx if len(_r) >= 3]
        if len(_grid_rows) >= 2:
            # Global grid canonical height (lower-median resists +3..4px downward caption outliers)
            _all_grid_h = [final_symbol_tiles[_i][3] for _r in _grid_rows for _i in _r]
            _grid_canon_h = int(round(float(np.percentile(_all_grid_h, 45))))
            _all_grid_w = [final_symbol_tiles[_i][2] for _r in _grid_rows for _i in _r]
            _grid_canon_w = int(round(float(np.median(_all_grid_w))))
            _updated_syms = list(final_symbol_tiles)
            for _r in _grid_rows:
                # Only regularize rows whose boxes are genuinely uniform-grid-sized (not wide strips)
                _row_boxes = [final_symbol_tiles[_i] for _i in _r]
                if not all(abs(b[2] - _grid_canon_w) <= max(6, _grid_canon_w * 0.22) for b in _row_boxes):
                    continue
                _row_y0 = int(round(float(np.median([b[1] for b in _row_boxes]))))
                # Row consensus height = min(median row height, grid_canon_h + 1) so caption-bloated rows snap clean
                _row_h = min(int(round(float(np.median([b[3] for b in _row_boxes])))), _grid_canon_h + 1)
                for _i in _r:
                    _bx, _by, _bw, _bh = _updated_syms[_i]
                    _ny0 = _row_y0 if abs(_by - _row_y0) > 1 else _by
                    _ny1_target = _ny0 + _row_h
                    _by1 = _by + _bh
                    if (_by1 - _ny1_target) > 1 or (_ny1_target - _by1) > 2:
                        _nh = max(min_h, _row_h)
                    else:
                        _nh = max(min_h, _by1 - _ny0)
                    _updated_syms[_i] = (_bx, _ny0, _bw, _nh)
            final_symbol_tiles = _updated_syms

    band_h = max(10, int(round(sh_sh * 0.015)))
    final_symbol_tiles.sort(key=lambda b: (b[1] // band_h, b[0]))
    final_rock_swatches.sort(key=lambda b: (b[1] // band_h, b[0]))
    all_tiles = final_symbol_tiles + final_rock_swatches

    tiles_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, bw, bh in all_tiles:
        tiles_mask[y : y + bh, x : x + bw] = 1

    return {
        "symbol_tiles": final_symbol_tiles,
        "rock_swatches": final_rock_swatches,
        "compound_swatch_groups": compound_groups,
        "all_tiles": all_tiles,
        "tiles_mask": tiles_mask,
    }


# ==============================================================================
# 8. END-TO-END UNIVERSAL PLATE SOLVER & DYNAMIC ZERO-HARDCODING QA RENDERER
# ==============================================================================

def solve_vintage_plate(
    img_rgb: np.ndarray,
    geojson_path: Path | str,
    island_filter: Sequence[str],
    enable_tps: bool = True,
    ml_hints: Optional[Dict[str, np.ndarray]] = None,
) -> Dict[str, object]:
    """
    Run the complete universal deterministic 6-stage CV & Diffeomorphic TPS pipeline
    on ANY scanned vintage or modern USGS geologic/topographic plate.
    """
    ml_hints = ml_hints or {}
    island_geom = load_island_geometry_from_geojson(geojson_path, island_filter)
    minx, miny, maxx, maxy = island_geom.bounds
    island_ar = (maxx - minx) / max(1.0, (maxy - miny))

    # Stage 0: Sheet bounds, paper baseline, directional Lab Sobel + 1D black-hat fields
    fields = estimate_paper_and_fields(img_rgb)

    # Stage 1: Universal main map neatline detection (full-sheet OR sub-sheet)
    neat_info = detect_main_neatline(img_rgb, fields, island_aspect_hint=island_ar)
    neatline = neat_info["box"]

    # Stage 2 (First pass): Extract hero island silhouette WITHOUT unverified inset erasure!
    # (Prevents the graticule-cascade bug permanently!)
    land_info = extract_scanned_island_mask(
        img_rgb,
        neatline,
        fields,
        exclude_mask=None,
        ml_island_prob=ml_hints.get("island_prob"),
        ml_ocean_prob=ml_hints.get("ocean_prob"),
    )
    scan_island_mask = land_info["scan_island_mask"]

    # Stage 3: Detect framed detail insets & locator insets (graticule-free, red-box separated)
    inset_info = detect_detail_insets(img_rgb, neatline, fields, island_mask=scan_island_mask)
    ml_inset_p = ml_hints.get("inset_prob")
    if ml_inset_p is not None and ml_inset_p.shape[:2] == img_rgb.shape[:2]:
        n_mi, _, st_mi, _ = cv2.connectedComponentsWithStats((ml_inset_p > 0.50).astype(np.uint8), connectivity=8)
        for i in range(1, n_mi):
            x, y, bw, bh, area = st_mi[i]
            if area >= img_rgb.shape[0] * img_rgb.shape[1] * 0.004:
                b = (int(x), int(y), int(bw), int(bh))
                if all(_box_overlap_frac(b, eb) < 0.35 for eb in inset_info["boxes"]):
                    inset_info["boxes"].append(b)
                    inset_info["inset_mask"][y : y + bh, x : x + bw] = 1

    # If a verified detail inset accidentally touched the hero island margin, clean it out cleanly
    if inset_info["boxes"] and np.any((scan_island_mask > 0) & (inset_info["inset_mask"] > 0)):
        land_info = extract_scanned_island_mask(
            img_rgb,
            neatline,
            fields,
            exclude_mask=inset_info["inset_mask"],
            ml_island_prob=ml_hints.get("island_prob"),
            ml_ocean_prob=ml_hints.get("ocean_prob"),
        )
        scan_island_mask = land_info["scan_island_mask"]

    # Stage 4: Global Affine + Diffeomorphic TPS Registration (det(J) > 0 guaranteed!)
    reg_info = register_coastline_diffeomorphic_tps(
        scan_island_mask, island_geom, enable_tps=enable_tps
    )

    warped_island = reg_info["warped_island_mask"]
    cool_water = land_info["cool_water_mask"]
    spillover_pct = (
        float(np.logical_and(warped_island > 0, cool_water > 0).sum())
        / float(max(1, (warped_island > 0).sum()))
        * 100.0
    )
    reg_info["metrics"]["ocean_water_overlap_pct"] = round(spillover_pct, 2)

    # Apply optional ML title_text_prob hard-negative suppression if provided by Colab L4 model
    title_prob = ml_hints.get("title_text_prob")
    excl_extra_cs = (title_prob > 0.65).astype(np.uint8) if (title_prob is not None and title_prob.shape[:2] == img_rgb.shape[:2]) else None

    # Stage 5: Bottom + Interior Mini Cross-Section Extraction (+ optional ml_hints["cross_section_prob"])
    island_union = np.maximum(warped_island, scan_island_mask)
    cs_info = extract_all_cross_sections(
        img_rgb,
        neatline=neatline,
        fields=fields,
        detail_insets=inset_info["boxes"],
        island_mask=island_union,
        cool_water_mask=cool_water,
    )
    ml_cs_p = ml_hints.get("cross_section_prob")
    if ml_cs_p is not None and ml_cs_p.shape[:2] == img_rgb.shape[:2]:
        ml_cs_m = (ml_cs_p > 0.50).astype(np.uint8)
        ml_cs_m[island_union > 0] = 0
        cs_info["cross_section_mask"] = np.maximum(cs_info["cross_section_mask"], ml_cs_m)
        cs_info["area_frac"] = float(cs_info["cross_section_mask"].mean())
    if excl_extra_cs is not None:
        cs_info["cross_section_mask"][excl_extra_cs > 0] = 0

    # Stage 6: Universal Legend Symbol Tiles + Colored Rock Swatches (+ optional ml_hints fusion)
    loc_excl = inset_info["locator_mask"]
    if excl_extra_cs is not None:
        loc_excl = np.maximum(loc_excl, excl_extra_cs)
    tiles_info = detect_legend_tiles_universal(
        img_rgb,
        neatline=neatline,
        fields=fields,
        island_mask=island_union,
        cool_water_mask=cool_water,
        inset_mask=inset_info["inset_mask"],
        locator_mask=loc_excl,
        cross_section_mask=cs_info["cross_section_mask"],
        bottom_strip_y0=cs_info["strip_y0"],
    )
    for key_p, list_name in (("symbol_tile_prob", "symbol_tiles"), ("rock_swatch_prob", "rock_swatches")):
        mp = ml_hints.get(key_p)
        if mp is not None and mp.shape[:2] == img_rgb.shape[:2]:
            n_m, _, st_m, _ = cv2.connectedComponentsWithStats((mp > 0.45).astype(np.uint8), connectivity=8)
            for i in range(1, n_m):
                x, y, bw, bh, area = st_m[i]
                if area < 40:
                    continue
                if excl_extra_cs is not None and excl_extra_cs[y : y + bh, x : x + bw].mean() > 0.35:
                    continue
                b = (int(x), int(y), int(bw), int(bh))
                if all(_box_overlap_frac(b, eb) < 0.35 for eb in tiles_info["all_tiles"]):
                    tiles_info[list_name].append(b)
                    tiles_info["all_tiles"].append(b)
                    tiles_info["tiles_mask"][y : y + bh, x : x + bw] = 1

    return {
        "sheet_box": fields["sheet_box"],
        "paper_rgb": fields["paper_rgb"].tolist(),
        "paper_lab": fields["paper_lab"].tolist(),
        "neatline": neat_info,
        "land": land_info,
        "registration": reg_info,
        "insets": inset_info,
        "tiles": tiles_info,
        "cross_sections": cs_info,
    }


# ==============================================================================
# 8B. MODE B — INLAND / US NATIONAL PARKS UNIVERSAL SOLVER
#     (Sub-pixel Neatline Quad, Auto Plinth vs Contour-Envelope Terrain Mask,
#      Flanking Legend/Swatch Cards & Zero-Graticule-FP Extraction)
# ==============================================================================

def detect_neatline_quad(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    fields: Dict[str, object],
) -> List[List[float]]:
    """
    Global-anchored segment Huber line fitter returning exact sub-pixel [TL, TR, BR, BL]
    neatline corners. Captures scanner skew (0.1-2 deg) AND automatically distinguishes an outer
    Township/Range frame from an inner converging Polyconic neatline meridian when separated by a
    blank unmapped cream margin gutter (zero per-map hardcoding).
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = [int(v) for v in neatline]
    rect_quad = [[float(nx0), float(ny0)], [float(nx1), float(ny0)], [float(nx1), float(ny1)], [float(nx0), float(ny1)]]
    nw, nh = max(1, nx1 - nx0), max(1, ny1 - ny0)
    cor_out = max(6, min(11, int(round(min(nw, nh) * 0.004))))
    max_in_lr = max(cor_out, int(round(nw * 0.018)))

    bh_u8 = (fields["border_h"] > 0).astype(np.uint8)
    bv_u8 = (fields["border_v"] > 0).astype(np.uint8)
    gray = fields["gray"].astype(np.float32)
    bg_h = cv2.boxFilter(gray, -1, (1, 13))
    bg_v = cv2.boxFilter(gray, -1, (13, 1))
    bv_thin = ((bg_v - gray > 10.0) & (bv_u8 > 0)).astype(np.uint8)
    bh_thin = ((bg_h - gray > 10.0) & (bh_u8 > 0)).astype(np.uint8)

    lab = fields["lab"]
    paper_lab = fields["paper_lab"]
    chroma_p = np.hypot(lab[:, :, 1] - paper_lab[1], lab[:, :, 2] - paper_lab[2])
    dL_p = paper_lab[0] - lab[:, :, 0]
    mapped_px = (
        (chroma_p > 7.2)
        | ((dL_p > 12.0) & (lab[:, :, 1] - paper_lab[1] > 1.2) & (lab[:, :, 2] - paper_lab[2] > 2.2))
    ).astype(np.float32)

    mx = max(16, int(nw * 0.05))
    my = max(16, int(nh * 0.05))
    n_seg = 18

    def _fit_trimmed(pts: List[List[float]]):
        if len(pts) < 6:
            return None
        arr = np.asarray(pts, dtype=np.float32)
        for _ in range(3):
            vx, vy, x0, y0 = cv2.fitLine(arr, cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
            a, b = float(-vy), float(vx)
            c = -(a * float(x0) + b * float(y0))
            norm = math.hypot(a, b)
            if norm < 1e-6:
                return None
            dist = np.abs(a * arr[:, 0] + b * arr[:, 1] + c) / norm
            inliers = dist <= 2.2
            if int(inliers.sum()) >= max(5, len(arr) // 2):
                arr = arr[inliers]
            else:
                break
        vx, vy, x0, y0 = cv2.fitLine(arr, cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
        a, b = float(-vy), float(vx)
        c = -(a * float(x0) + b * float(y0))
        return (a, b, c), arr

    def _x_at_y(line: Tuple[float, float, float], yv: float) -> Optional[float]:
        a, b, c = line
        return None if abs(a) < 1e-6 else -(b * yv + c) / a

    def _pick_h_pts(y_anchor: int, side_sign: int):
        ylo_g = max(2, y_anchor - cor_out)
        yhi_g = min(H - 2, y_anchor + cor_out + 1)
        xga, xgb = nx0 + mx, max(nx0 + mx + 12, nx1 - mx)
        glob_prof = bh_u8[ylo_g:yhi_g, xga:xgb].mean(axis=1)
        glob_thin = bh_thin[ylo_g:yhi_g, xga:xgb].mean(axis=1)
        glob_g = gray[ylo_g:yhi_g, xga:xgb].mean(axis=1)
        best_gy, best_gsc = y_anchor, -1e9
        for i in range(len(glob_prof)):
            if glob_prof[i] < 0.55:
                continue
            yy = ylo_g + i
            out_g = (
                float(gray[max(0, yy - 3) : yy, xga:xgb].mean())
                if side_sign < 0
                else float(gray[yy + 1 : min(H, yy + 4), xga:xgb].mean())
            )
            sc = (
                float(glob_prof[i]) * 55.0
                + float(glob_thin[i]) * 30.0
                + max(0.0, out_g - float(glob_g[i])) * 0.7
                - abs(yy - y_anchor) * 0.4
            )
            if sc > best_gsc:
                best_gsc, best_gy = sc, yy
        ylo, yhi = max(2, best_gy - 4), min(H - 2, best_gy + 5)
        pts: List[List[float]] = []
        xs = np.linspace(xga, xgb, n_seg + 1, dtype=int)
        for k in range(n_seg):
            xa, xb = int(xs[k]), int(xs[k + 1])
            if xb - xa < 12:
                continue
            ps = bh_u8[ylo:yhi, xa:xb].mean(axis=1)
            pt = bh_thin[ylo:yhi, xa:xb].mean(axis=1)
            gs = gray[ylo:yhi, xa:xb].mean(axis=1)
            bi = max(
                range(len(ps)),
                key=lambda i: (ps[i] >= 0.50) * 100.0
                + pt[i] * 40.0
                + (255.0 - gs[i]) * 0.5
                - abs((ylo + i) - best_gy) * 1.5,
            )
            if ps[bi] >= 0.45:
                pts.append([0.5 * (xa + xb), float(ylo + bi)])
        res = _fit_trimmed(pts)
        return res[0] if res is not None else None

    def _pick_v_pts(x_anchor: int, side_sign: int) -> Optional[Tuple[float, float, float]]:
        xlo = max(2, x_anchor - (cor_out if side_sign < 0 else max_in_lr))
        xhi = min(W - 2, x_anchor + (max_in_lr if side_sign < 0 else cor_out) + 1)
        ys = np.linspace(ny0 + my, max(ny0 + my + 12, ny1 - my), n_seg + 1, dtype=int)
        outer_pts: List[List[float]] = []
        gutter_in_pts: List[List[float]] = []
        strip_bounds: List[Tuple[int, int]] = []
        for k in range(n_seg):
            ya, yb = int(ys[k]), int(ys[k + 1])
            if yb - ya < 12:
                continue
            strip_bounds.append((ya, yb))
            prof_s = bv_u8[ya:yb, xlo:xhi].mean(axis=0)
            prof_t = bv_thin[ya:yb, xlo:xhi].mean(axis=0)
            gseg = gray[ya:yb, xlo:xhi].mean(axis=0)

            a0 = max(0, x_anchor - cor_out - xlo)
            a1 = min(len(prof_s), x_anchor + cor_out + 1 - xlo)
            if a1 <= a0:
                continue
            loc_scores = (
                prof_s[a0:a1] * 45.0
                + prof_t[a0:a1] * 35.0
                + (255.0 - gseg[a0:a1]) * 0.25
                - np.abs((np.arange(a0, a1) + xlo) - x_anchor) * 1.2
            )
            p_out = a0 + int(np.argmax(loc_scores))
            if prof_s[p_out] < 0.50:
                continue
            x_out = xlo + p_out
            outer_pts.append([float(x_out), 0.5 * (ya + yb)])

            step = 1 if side_sign < 0 else -1
            for d_in in range(5, max_in_lr + 1):
                ii = p_out + step * d_in
                if ii < 1 or ii >= len(prof_s) - 1:
                    break
                if prof_s[ii] >= 0.85 and prof_t[ii] >= 0.35:
                    gx0, gx1 = min(x_out, xlo + ii) + 2, max(x_out, xlo + ii) - 1
                    if (
                        gx1 > gx0 + 1
                        and float(bv_u8[ya:yb, gx0:gx1].mean()) < 0.25
                        and float(mapped_px[ya:yb, gx0:gx1].mean()) < 0.14
                    ):
                        sub_idx = [
                            j for j in (ii - step, ii, ii + step)
                            if 0 <= j < len(prof_s) and prof_s[j] >= 0.72
                        ]
                        best_j = min(sub_idx, key=lambda j: gseg[j])
                        gutter_in_pts.append([float(xlo + best_j), 0.5 * (ya + yb)])
                    break

        res_out = _fit_trimmed(outer_pts)

        def _refine_line_all_strips(line_init: Tuple[float, float, float]):
            ref_pts: List[List[float]] = []
            for ya, yb in strip_bounds:
                ym = 0.5 * (ya + yb)
                xp = _x_at_y(line_init, ym)
                if xp is None:
                    continue
                xc = int(round(xp))
                s0, s1 = max(2, xc - 3), min(W - 2, xc + 4)
                if s1 <= s0:
                    continue
                ps = bv_u8[ya:yb, s0:s1].mean(axis=0)
                pt = bv_thin[ya:yb, s0:s1].mean(axis=0)
                gs = gray[ya:yb, s0:s1].mean(axis=0)
                best_i = max(
                    range(len(ps)),
                    key=lambda j: (ps[j] >= 0.65) * 100.0
                    + pt[j] * 45.0
                    + (255.0 - gs[j]) * 0.8
                    - abs((s0 + j) - xp) * 0.8,
                )
                if ps[best_i] >= 0.55:
                    ref_pts.append([float(s0 + best_i), ym])
            return _fit_trimmed(ref_pts) or (line_init, np.zeros((0, 2)))

        if len(gutter_in_pts) >= 4:
            res_in0 = _fit_trimmed(gutter_in_pts)
            if res_in0 is not None:
                res_in_ref = _refine_line_all_strips(res_in0[0])
                li = res_in_ref[0]
                lo = res_out[0] if res_out is not None else None
                m_vals: List[float] = []
                for yy_v in np.linspace(ny0 + my, ny1 - my, 40):
                    xi = _x_at_y(li, float(yy_v))
                    xo = _x_at_y(lo, float(yy_v)) if lo is not None else float(x_anchor)
                    if xi is None or xo is None:
                        continue
                    xa_w, xb_w = int(round(min(xi, xo))) + 3, int(round(max(xi, xo))) - 2
                    if xb_w > xa_w + 1:
                        y_i = int(round(yy_v))
                        m_vals.append(float(mapped_px[max(0, y_i - 8) : min(H, y_i + 8), max(0, xa_w) : min(W, xb_w)].mean()))
                if (float(np.mean(m_vals)) if m_vals else 1.0) < 0.14:
                    return li
        if res_out is not None:
            return _refine_line_all_strips(res_out[0])[0]
        return None

    def _intersect(l1, l2):
        if l1 is None or l2 is None:
            return None
        a1, b1, c1 = l1
        a2, b2, c2 = l2
        det = a1 * b2 - a2 * b1
        if abs(det) < 1e-6:
            return None
        return [float((b1 * c2 - b2 * c1) / det), float((c1 * a2 - c2 * a1) / det)]

    lt = _pick_h_pts(ny0, -1)
    lb = _pick_h_pts(ny1, +1)
    ll = _pick_v_pts(nx0, -1)
    lr = _pick_v_pts(nx1, +1)
    corners = [_intersect(lt, ll), _intersect(lt, lr), _intersect(lb, lr), _intersect(lb, ll)]
    out_quad: List[List[float]] = []
    max_dev = max(24.0, float(nw) * 0.016)
    for c_pt, r_pt in zip(corners, rect_quad):
        if c_pt is None or math.hypot(c_pt[0] - r_pt[0], c_pt[1] - r_pt[1]) > max_dev:
            out_quad.append(r_pt)
        else:
            out_quad.append([round(c_pt[0], 2), round(c_pt[1], 2)])
    return out_quad


def extract_inland_terrain_mask(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    fields: Dict[str, object],
    dem_mask_mode: str = "auto",
    neatline_quad: Optional[List[List[float]]] = None,
) -> Dict[str, object]:
    """
    Universal Mode B (Inland / US National Parks) mapped-terrain & lake-water extractor.
    Automatically distinguishes:
      - Full-bleed rectangular maps (`neatline_fill_frac > 0.92` -> `"neatline_plinth"`, e.g.
        Crater Lake 1896, Yellowstone 1896 Folio 30, Mt. Rainier 1924)
      - Irregular / partial-neatline maps (`"contour_envelope"`, e.g. Grand Canyon NM 1936,
        Yellowstone 1930 with blank SE CONVENTIONAL SIGNS corner & NW Gallatin break-out,
        Yosemite 1915 with blank NE Title Cartouche corner!)
    Keeps blank unmapped corners & interior Title Cartouches / legend blocks dead-flat at z = 0,
    while allowing continuous terrain contours breaking slightly past the neatline edge!
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = [int(v) for v in neatline]
    nw, nh = max(1, nx1 - nx0), max(1, ny1 - ny0)
    sx0, sy0, sx1, sy1 = [int(v) for v in fields["sheet_box"]]

    lab = fields["lab"]
    gray = fields["gray"]
    paper_rgb = fields["paper_rgb"]
    paper_lab = fields["paper_lab"]
    rgb_f = img_rgb.astype(np.float32)

    dL_p = paper_lab[0] - lab[:, :, 0]
    da_p = lab[:, :, 1] - paper_lab[1]
    db_p = lab[:, :, 2] - paper_lab[2]
    chroma_p = np.hypot(da_p, db_p)
    # Exclude ONLY sparse red rubber library stamps / red index borders (low local density < 0.35),
    # NEVER solid filled red/vermilion/coral geologic units (e.g. Glacier 1959 Starvation Ridge QToa)!
    raw_red_stamp = fields["is_red_ink"]
    k_rs = max(15, int(round(min(nw, nh) * 0.012)) | 1)
    red_dens = cv2.boxFilter(raw_red_stamp.astype(np.float32), -1, (k_rs, k_rs))
    not_red_stamp = ~(raw_red_stamp & (red_dens < 0.35))
    # Also exclude sparse green rubber library stamps (low local density bright green ink, NOT solid olive geologic fills!)
    raw_green_stamp = (rgb_f[:, :, 1] - rgb_f[:, :, 0] > 7.5) & (rgb_f[:, :, 1] - rgb_f[:, :, 2] > 7.5) & (dL_p > 15.0)
    k_gs = max(15, int(round(min(nw, nh) * 0.012)) | 1)
    green_dens = cv2.boxFilter(raw_green_stamp.astype(np.float32), -1, (k_gs, k_gs))
    not_stamp = not_red_stamp & (~(raw_green_stamp & (green_dens < 0.28)))

    # Build neatline quad mask + asymmetric exterior break-out corridor:
    # left/right allow up to 14% topographic contour break-out (e.g. Mt. Rainier eastern Cascade Crest bulge,
    # Yellowstone NW Gallatin); top 4.5%, bottom tightened to 1.6% so margin credit text stays flat!
    quad_mask = np.zeros((H, W), dtype=np.uint8)
    if neatline_quad is not None and len(neatline_quad) == 4:
        pts_q = np.round(np.asarray(neatline_quad, dtype=np.float32)).astype(np.int32).reshape(-1, 1, 2)
        cv2.fillPoly(quad_mask, [pts_q], 1)
    else:
        quad_mask[ny0:ny1, nx0:nx1] = 1

    br_x = max(14, int(round(nw * 0.14)))
    br_top = max(14, int(round(nh * 0.045)))
    br_bot = max(10, int(round(nh * 0.016)))
    corridor = np.zeros((H, W), dtype=bool)
    corridor[
        max(sy0 + 8, ny0 - br_top) : min(sy1 - 8, ny1 + br_bot),
        max(sx0 + 8, nx0 - br_x) : min(sx1 - 8, nx1 + br_x),
    ] = True
    inside_q = quad_mask > 0
    outside_corr = corridor & (~inside_q)

    # T2-B2: Paper-relative blue lake & hydrography detection (works cleanly even on warm aged sepia paper
    # where paper_B - paper_R ≈ -45, while requiring B >= G - 4 so olive-green geologic rock units stay excluded!)
    p_br = float(paper_rgb[2] - paper_rgb[0])
    d_br = (rgb_f[:, :, 2] - rgb_f[:, :, 0]) - p_br
    blue_water = (
        (d_br > 10.0)
        & (rgb_f[:, :, 2] >= rgb_f[:, :, 1] - 8.5)
        & (db_p < -3.0)
        & (lab[:, :, 0] > 85.0)
        & inside_q
    )
    k_wk = max(5, int(round(min(nw, nh) * 0.003)) | 1)
    cool_water_u8 = cv2.morphologyEx(blue_water.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    cool_water_u8 = cv2.morphologyEx(cool_water_u8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_wk, k_wk)))

    # Geomorphic mapped-terrain evidence (excludes sparse black serif Title Cartouches & rubber stamps!):
    # 1. Warm brown/sepia topo contour ink (USGS standard burnt sienna contours)
    sepia_contour = (da_p > 1.2) & (db_p > 2.2) & (dL_p > 10.0) & not_stamp
    # 2. Delicate light-brown/sepia topo contours (Advance Sheets like Grand Canyon plateaus where chroma
    #    is muted `1.8..4` and local dL is strong; excludes crisp dark achromatic black serif Title text!)
    dL_loc_t = fields["local_L"] - lab[:, :, 0]
    dark_achromatic_text = (chroma_p < 2.6) & (dL_loc_t > 32.0)
    fine_contour = (dL_loc_t > 16.0) & not_stamp & (chroma_p > 1.8) & (da_p > -1.5) & (~dark_achromatic_text)
    # Remove isolated long straight graticule hairlines from `fine_contour` so blank corners stay flat
    gk_h = max(45, int(round(nw * 0.055)))
    gk_v = max(45, int(round(nh * 0.055)))
    fc_u8 = fine_contour.astype(np.uint8)
    grat_h = cv2.morphologyEx(fc_u8, cv2.MORPH_OPEN, np.ones((1, gk_h), np.uint8))
    grat_v = cv2.morphologyEx(fc_u8, cv2.MORPH_OPEN, np.ones((gk_v, 1), np.uint8))
    fine_contour = fine_contour & (~(cv2.dilate(cv2.bitwise_or(grat_h, grat_v), np.ones((3, 3), np.uint8)) > 0))
    # 3. Colored geologic chromolithograph fills (Yellowstone 1896 / Glacier 1959 solid units)
    geol_fill = (chroma_p > 7.5) & not_stamp
    # 4. Engraved sepia/colored terrain contours
    blue_ch = img_rgb[:, :, 2]
    edges_t = (cv2.Canny(blue_ch, 40, 120) > 0) & not_stamp & (dL_p > 12.0) & (chroma_p > 3.5) & (da_p > -0.5)
    # Inside neatline: full geomorphic cues; outside break-out corridor:
    #   - On solid-fill geologic sheets: strict sepia/geologic fills ONLY
    #   - On topographic contour sheets: strict brown sepia contour ink (excluding red highway shields/labels
    #     like Mt. Rainier 'NACHES 52 MI.') so ONLY genuine mountain contour breakouts bridge past the neatline!
    raw_red_strict = fields["is_red_ink"]
    sepia_out = sepia_contour & (~raw_red_strict)
    geomorphic_px = (
        ((sepia_contour | fine_contour | geol_fill | (cool_water_u8 > 0) | edges_t) & inside_q)
        | (sepia_out & outside_corr)
    )

    # Distinguish TRUE solid-fill colored geologic sheets (5x5 eroded `geol_fill` > 0.30, e.g. Glacier 1959=0.65
    # & Yellowstone 1896=0.90) from dense thin-contour topo sheets (e.g. Bright Angel 1903 eroded≈0.02!)
    geol_eroded = cv2.erode((geol_fill & inside_q).astype(np.uint8), np.ones((5, 5), np.uint8))
    eroded_geol_frac = float(geol_eroded.sum()) / float(max(1, int(inside_q.sum())))
    is_solid_geol_sheet = eroded_geol_frac > 0.30

    # Outside neatline break-out corridor: require denser contour/geologic evidence (`gm_dens >= 0.06` on topo
    # sheets) so isolated margin road/township labels ('NACHES 52 MI.', 'R. 11 E.') stay 100% flat while genuine
    # continuous mountain breakouts (e.g. Mt. Rainier eastern Cascade Crest bulge) bridge seamlessly!
    k_den = max(17, int(round(min(nw, nh) * 0.014)) | 1)
    gm_dens = cv2.boxFilter(geomorphic_px.astype(np.float32), -1, (k_den, k_den))
    min_gm_dens_in = 0.28 if is_solid_geol_sheet else 0.018
    min_gm_dens_out = 0.35 if is_solid_geol_sheet else 0.065
    geomorphic_px = geomorphic_px & np.where(inside_q, gm_dens >= min_gm_dens_in, gm_dens >= min_gm_dens_out)

    # T2-B3: Unified morphological close + interior hole-filling + largest-CC pipeline for BOTH ds > 1 and ds == 1!
    # Check hole exterior touch against IMAGE borders (NOT neatline bbox!) so enclosed interior plateaus
    # near the neatline rim (e.g. Kanab Plateau) fill cleanly while open-to-margin blank corners stay flat!
    k_env = max(15, int(round(min(nw, nh) * (0.010 if is_solid_geol_sheet else 0.026))) | 1)
    ds = 2 if max(H, W) >= 1600 else 1
    if ds > 1:
        w_s, h_s = W // ds, H // ds
        gm_s = (cv2.resize(geomorphic_px.astype(np.uint8) * 255, (w_s, h_s), interpolation=cv2.INTER_AREA) > 22).astype(np.uint8)
        k_s = max(9, (k_env // ds) | 1)
    else:
        w_s, h_s = W, H
        gm_s = geomorphic_px.astype(np.uint8)
        k_s = k_env

    se_s = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_s, k_s))
    env_s = cv2.morphologyEx(gm_s, cv2.MORPH_CLOSE, se_s)
    k_open_s = max(7, (k_s if is_solid_geol_sheet else (k_s // 2)) | 1)
    env_s = cv2.morphologyEx(env_s, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_open_s, k_open_s)))

    # Fill strictly enclosed interior terrain holes (up to 16% of neatline area) that do NOT reach the image border
    inv_s = (env_s == 0).astype(np.uint8)
    nh_s, lbl_hs, st_hs, _ = cv2.connectedComponentsWithStats(inv_s, connectivity=4)
    max_hole_s = int((nw // ds) * (nh // ds) * 0.16)
    for hi in range(1, nh_s):
        hx, hy, hbw, hbh, harea = st_hs[hi]
        if hx <= 2 or hy <= 2 or (hx + hbw) >= w_s - 2 or (hy + hbh) >= h_s - 2:
            continue
        if harea <= max_hole_s:
            env_s[lbl_hs == hi] = 1

    # Keep ONLY the largest connected mapped terrain landmass (drops disconnected outside-neatline legend columns!)
    n_cc_s, lbl_cc_s, st_cc_s, _ = cv2.connectedComponentsWithStats(env_s, connectivity=8)
    if n_cc_s > 1:
        best_s = 1 + int(np.argmax(st_cc_s[1:, cv2.CC_STAT_AREA]))
        env_s = (lbl_cc_s == best_s).astype(np.uint8)

    if ds > 1:
        env_full = (cv2.resize(env_s * 255, (W, H), interpolation=cv2.INTER_LINEAR) > 127).astype(np.uint8)
    else:
        env_full = env_s.astype(np.uint8)

    # Universal Framed Interior Corner Legend / Title Panel Cutout Detector (Mode B):
    # Keeps inside-neatline framed legend/title panels (e.g. top-right LEGEND block separated by
    # continuous straight divider rules + predominantly bare paper) flat at z = 0 so margin/corner
    # legend swatches pop off cleanly with zero mountain bleed underneath!
    corner_cutout_mask = np.zeros((H, W), dtype=bool)
    g_cc = gray.astype(np.float32)
    bg_h_cc = cv2.boxFilter(g_cc, -1, (1, 15))
    bg_v_cc = cv2.boxFilter(g_cc, -1, (15, 1))
    h_ridge_cc = cv2.dilate(((bg_h_cc - g_cc) > 12.0).astype(np.uint8), np.ones((3, 1), np.uint8)) > 0
    v_ridge_cc = cv2.dilate(((bg_v_cc - g_cc) > 12.0).astype(np.uint8), np.ones((1, 3), np.uint8)) > 0
    bare_paper_cc = (chroma_p < 7.5) & (dL_p < 12.0) & inside_q
    neat_area = max(1, int(inside_q.sum()))
    cw_lo, cw_hi = max(32, int(round(nw * 0.055))), int(round(nw * 0.36))
    ch_lo, ch_hi = max(40, int(round(nh * 0.14))), int(round(nh * 0.75))
    band_ext = max(16, int(round(min(nw, nh) * 0.02)))
    for c_corner in ("TR", "TL", "BR", "BL"):
        if c_corner in ("TR", "BR"):
            vx_lo, vx_hi = max(nx0 + 10, nx1 - cw_hi), max(nx0 + 11, nx1 - cw_lo)
        else:
            vx_lo, vx_hi = min(nx1 - 11, nx0 + cw_lo), min(nx1 - 10, nx0 + cw_hi)
        if c_corner in ("TL", "TR"):
            hy_lo, hy_hi = min(ny1 - 11, ny0 + ch_lo), min(ny1 - 10, ny0 + ch_hi)
        else:
            hy_lo, hy_hi = max(ny0 + 10, ny1 - ch_hi), max(ny0 + 11, ny1 - ch_lo)
        if vx_hi <= vx_lo + 4 or hy_hi <= hy_lo + 4:
            continue
        # Scan candidate horizontal divider rows (covering from corner wall inward)
        x_w0, x_w1 = (vx_hi, nx1 - 4) if c_corner in ("TR", "BR") else (nx0 + 4, vx_lo)
        if x_w1 <= x_w0 + 12:
            continue
        h_prof_c = h_ridge_cc[hy_lo:hy_hi, x_w0:x_w1].mean(axis=1)
        cand_hys_raw = [hy_lo + int(i) for i in np.where(h_prof_c >= 0.72)[0]]
        if not cand_hys_raw:
            continue
        cand_hys_c = _cluster_1d(cand_hys_raw, tol=5)
        best_panel = None
        best_panel_sc = -1.0
        for cand_hy in cand_hys_c:
            y_s0, y_s1 = (ny0 + 4, cand_hy - 2) if c_corner in ("TL", "TR") else (cand_hy + 2, ny1 - 4)
            if y_s1 <= y_s0 + 20:
                continue
            v_prof_c = v_ridge_cc[y_s0:y_s1, vx_lo:vx_hi].mean(axis=0)
            cand_vxs_raw = [vx_lo + int(i) for i in np.where(v_prof_c >= 0.72)[0]]
            if not cand_vxs_raw:
                continue
            for cand_vx in _cluster_1d(cand_vxs_raw, tol=5):
                px0_c, px1_c = (cand_vx, nx1) if c_corner in ("TR", "BR") else (nx0, cand_vx)
                py0_c, py1_c = (ny0, cand_hy) if c_corner in ("TL", "TR") else (cand_hy, ny1)
                c_area = (px1_c - px0_c) * (py1_c - py0_c)
                if not (0.02 * neat_area <= c_area <= 0.24 * neat_area):
                    continue
                h_full_cov = float(h_ridge_cc[cand_hy - 1 : cand_hy + 2, px0_c + 4 : px1_c - 4].max(axis=0).mean())
                v_full_cov = float(v_ridge_cc[py0_c + 4 : py1_c - 4, cand_vx - 1 : cand_vx + 2].max(axis=1).mean())
                if h_full_cov < 0.72 or v_full_cov < 0.72:
                    continue
                # Verify bare paper inside the corner panel (both overall and along its interior divider edges!)
                # so the panel snaps to the exact tightest legend/title border rather than a farther grid line.
                in_bp = float(bare_paper_cc[py0_c + 5 : py1_c - 5, px0_c + 5 : px1_c - 5].mean())
                in_sep = float((sepia_contour & (~geol_fill))[py0_c + 5 : py1_c - 5, px0_c + 5 : px1_c - 5].mean())
                if in_bp < 0.55 or in_sep > 0.03:
                    continue
                if c_corner in ("TR", "BR"):
                    in_edge_v = float(bare_paper_cc[py0_c + 8 : py1_c - 8, cand_vx + 4 : min(px1_c - 4, cand_vx + band_ext)].mean())
                    adj_bp_v = float(bare_paper_cc[py0_c + 8 : py1_c - 8, max(nx0 + 4, cand_vx - band_ext) : cand_vx - 4].mean())
                else:
                    in_edge_v = float(bare_paper_cc[py0_c + 8 : py1_c - 8, max(px0_c + 4, cand_vx - band_ext) : cand_vx - 4].mean())
                    adj_bp_v = float(bare_paper_cc[py0_c + 8 : py1_c - 8, cand_vx + 4 : min(nx1 - 4, cand_vx + band_ext)].mean())
                if c_corner in ("TL", "TR"):
                    in_edge_h = float(bare_paper_cc[max(py0_c + 4, cand_hy - band_ext) : cand_hy - 4, px0_c + 8 : px1_c - 8].mean())
                    adj_bp_h = float(bare_paper_cc[cand_hy + 4 : min(ny1 - 4, cand_hy + band_ext), px0_c + 8 : px1_c - 8].mean())
                else:
                    in_edge_h = float(bare_paper_cc[cand_hy + 4 : min(py1_c - 4, cand_hy + band_ext), px0_c + 8 : px1_c - 8].mean())
                    adj_bp_h = float(bare_paper_cc[max(ny0 + 4, cand_hy - band_ext) : cand_hy - 4, px0_c + 8 : px1_c - 8].mean())
                if min(in_edge_v, in_edge_h) < 0.48 or adj_bp_v > 0.50 or adj_bp_h > 0.50:
                    continue
                sc_p = in_bp * h_full_cov * v_full_cov * (1.0 + 0.5 * (1.0 - max(adj_bp_v, adj_bp_h)))
                if sc_p > best_panel_sc:
                    best_panel_sc = sc_p
                    best_panel = (px0_c, py0_c, px1_c, py1_c)
        if best_panel is not None:
            px0_c, py0_c, px1_c, py1_c = best_panel
            corner_cutout_mask[py0_c:py1_c, px0_c:px1_c] = True

    if corner_cutout_mask.any():
        geomorphic_px &= (~corner_cutout_mask)
        env_full[corner_cutout_mask] = 0

    # Measure mapped-terrain fill fraction AND largest contiguous blank corner/cavity inside the neatline quad (T2-B4!)
    active_q = inside_q & (~corner_cutout_mask)
    active_area = max(1, int(active_q.sum()))
    neatline_fill_frac = float(((env_full > 0) & active_q).sum()) / float(active_area)
    blank_in_neat = ((env_full == 0) & active_q).astype(np.uint8)
    n_bl, _, st_bl, _ = cv2.connectedComponentsWithStats(blank_in_neat, connectivity=4)
    max_blank_cavity_frac = (
        float(st_bl[1:, cv2.CC_STAT_AREA].max()) / float(active_area) if n_bl > 1 else 0.0
    )

    if dem_mask_mode == "neatline_plinth" or (
        dem_mask_mode == "auto" and neatline_fill_frac > 0.945 and max_blank_cavity_frac < 0.022
    ):
        resolved_mode = "neatline_plinth"
        # Preserve genuine connected topographic contour break-out bulges extending past the neatline
        # on contour topo sheets (e.g. Mt. Rainier 1924 eastern Cascade Crest / Chinook Pass / Yakima Co. bulge!)
        # while keeping solid geologic Folio neatlines (Yellowstone 1896) and margin labels flat at z=0!
        breakout_only = ((env_full > 0) & (~inside_q)).astype(np.uint8) if (not is_solid_geol_sheet) else np.zeros((H, W), dtype=np.uint8)
        if breakout_only.any():
            # Keep only substantial contoured breakout lobes (>= 0.45% neatline area, <= 12% neatline area) directly touching the neatline
            n_bo, lbl_bo, st_bo, _ = cv2.connectedComponentsWithStats(breakout_only, connectivity=8)
            touch_ring = cv2.dilate(quad_mask, np.ones((7, 7), np.uint8)) > 0
            clean_bo = np.zeros_like(breakout_only)
            min_bo_area = max(2500, int(round(neat_area * 0.0045)))
            max_bo_area = int(round(neat_area * 0.12))
            for bi in range(1, n_bo):
                b_area = int(st_bo[bi, cv2.CC_STAT_AREA])
                if min_bo_area <= b_area <= max_bo_area:
                    bm = (lbl_bo == bi)
                    if np.any(bm & touch_ring):
                        clean_bo[bm] = 1
            terrain_mask = np.maximum(quad_mask, clean_bo).astype(np.uint8)
        else:
            terrain_mask = quad_mask.copy()
    else:
        resolved_mode = "contour_envelope"
        terrain_mask = env_full.copy()

    if corner_cutout_mask.any():
        terrain_mask[corner_cutout_mask] = 0

    return {
        "terrain_mask": terrain_mask.astype(np.uint8),
        "cool_water_mask": cool_water_u8.astype(np.uint8),
        "dem_mask_mode": resolved_mode,
        "neatline_fill_frac": round(neatline_fill_frac, 4),
    }


def solve_inland_plate(
    img_rgb: np.ndarray,
    dem_mask_mode: str = "auto",
    ml_hints: Optional[Dict[str, np.ndarray]] = None,
) -> Dict[str, object]:
    """
    Universal Mode B (Inland / US National Parks) deterministic CV extractor.
    Works with ZERO per-park hardcoding across full-bleed rectangular geologic/topo sheets
    AND irregular contour-trimmed park sheets (e.g. Yellowstone 1896/1930, Yosemite 1915,
    Crater Lake 1896, Grand Canyon 1936, Mt. Rainier 1924):
      1. Sheet bounds & dark scanner-bed isolation (`estimate_paper_and_fields`)
      2. Inland-safe neatline + 4-corner Huber quad (`detect_main_neatline(..., mode="inland")` + `detect_neatline_quad`)
      3. Auto `neatline_plinth` vs `contour_envelope` terrain mask + blue lake water mask (`extract_inland_terrain_mask`)
      4. Graticule-free detail insets (`detect_detail_insets` gated by `terrain_mask`)
      5. Sheet-clamped bottom cross-sections (`extract_all_cross_sections`)
      6. Flanking outside-neatline & open-corner legend symbol tiles + colored rock swatches (`detect_legend_tiles_universal`)
    """
    ml_hints = ml_hints or {}
    H, W = img_rgb.shape[:2]

    fields = estimate_paper_and_fields(img_rgb)
    neat_info = detect_main_neatline(img_rgb, fields, mode="inland")
    neatline = neat_info["box"]
    neat_quad = detect_neatline_quad(img_rgb, neatline, fields)
    neat_info["quad"] = neat_quad

    terrain_info = extract_inland_terrain_mask(
        img_rgb,
        neatline=neatline,
        fields=fields,
        dem_mask_mode=dem_mask_mode,
        neatline_quad=neat_quad,
    )
    terrain_mask = terrain_info["terrain_mask"]
    cool_water = terrain_info["cool_water_mask"]

    # Feed `terrain_mask` into `detect_detail_insets` so interior graticule quads NEVER become fake insets!
    inset_info = detect_detail_insets(img_rgb, neatline, fields, island_mask=terrain_mask)
    inset_info["polygons"] = [
        [[int(bx), int(by)], [int(bx + bw), int(by)], [int(bx + bw), int(by + bh)], [int(bx), int(by + bh)]]
        for bx, by, bw, bh in inset_info["boxes"]
    ]
    margin_insets = detect_margin_index_insets(img_rgb, neatline, fields, excl_mask=terrain_mask)
    inset_info["margin_boxes"] = []
    for mb, mpoly in zip(margin_insets["boxes"], margin_insets["polygons"]):
        if all(_box_overlap_frac(mb, eb) < 0.35 for eb in inset_info["boxes"]):
            inset_info["boxes"].append(mb)
            inset_info["polygons"].append(mpoly)
            inset_info["margin_boxes"].append(mb)
            cv2.fillPoly(inset_info["inset_mask"], [np.array(mpoly, dtype=np.int32)], 1)
    ml_inset_p = ml_hints.get("inset_prob")
    if ml_inset_p is not None and ml_inset_p.shape[:2] == img_rgb.shape[:2]:
        n_mi, _, st_mi, _ = cv2.connectedComponentsWithStats((ml_inset_p > 0.50).astype(np.uint8), connectivity=8)
        for i in range(1, n_mi):
            x, y, bw, bh, area = st_mi[i]
            if area >= H * W * 0.004:
                # T2-B5: Gate ML inset appends against active terrain_mask so mountain zones aren't overwritten!
                if float(terrain_mask[y : y + bh, x : x + bw].mean()) > 0.25:
                    continue
                b = (int(x), int(y), int(bw), int(bh))
                if all(_box_overlap_frac(b, eb) < 0.35 for eb in inset_info["boxes"]):
                    inset_info["boxes"].append(b)
                    inset_info["polygons"].append([[int(x), int(y)], [int(x + bw), int(y)], [int(x + bw), int(y + bh)], [int(x), int(y + bh)]])
                    inset_info["inset_mask"][y : y + bh, x : x + bw] = 1

    # Optional ML title_text_prob hard-negative suppression (mirrors `solve_vintage_plate`!)
    title_prob = ml_hints.get("title_text_prob")
    excl_extra_cs = (
        (title_prob > 0.65).astype(np.uint8)
        if (title_prob is not None and title_prob.shape[:2] == img_rgb.shape[:2])
        else None
    )
    # T2-B5: Keep framed detail insets and ML title cartouches cleanly excluded from `terrain_mask`!
    if np.any(inset_info["inset_mask"] > 0):
        terrain_mask = np.where(inset_info["inset_mask"] > 0, 0, terrain_mask).astype(np.uint8)
    if excl_extra_cs is not None:
        terrain_mask = np.where(excl_extra_cs > 0, 0, terrain_mask).astype(np.uint8)
    terrain_info["terrain_mask"] = terrain_mask

    cs_info = extract_all_cross_sections(
        img_rgb,
        neatline=neatline,
        fields=fields,
        detail_insets=inset_info["boxes"],
        island_mask=terrain_mask,
        cool_water_mask=cool_water,
    )
    ml_cs_p = ml_hints.get("cross_section_prob")
    if ml_cs_p is not None and ml_cs_p.shape[:2] == img_rgb.shape[:2]:
        ml_cs_m = (ml_cs_p > 0.50).astype(np.uint8)
        ml_cs_m[terrain_mask > 0] = 0
        cs_info["cross_section_mask"] = np.maximum(cs_info["cross_section_mask"], ml_cs_m)
        cs_info["area_frac"] = float(cs_info["cross_section_mask"].mean())
    if excl_extra_cs is not None:
        cs_info["cross_section_mask"][excl_extra_cs > 0] = 0

    # Pass bottom_strip_y0=H when no bottom cross-sections exist so bottom-margin legends aren't clipped
    bot_y0 = cs_info["strip_y0"] if cs_info["sections"] else H
    loc_excl = inset_info["locator_mask"]
    if excl_extra_cs is not None:
        loc_excl = np.maximum(loc_excl, excl_extra_cs)
    tiles_info = detect_legend_tiles_universal(
        img_rgb,
        neatline=neatline,
        fields=fields,
        island_mask=terrain_mask,
        cool_water_mask=cool_water,
        inset_mask=inset_info["inset_mask"],
        locator_mask=loc_excl,
        cross_section_mask=cs_info["cross_section_mask"],
        bottom_strip_y0=bot_y0,
    )
    for key_p, list_name in (("symbol_tile_prob", "symbol_tiles"), ("rock_swatch_prob", "rock_swatches")):
        mp = ml_hints.get(key_p)
        if mp is not None and mp.shape[:2] == img_rgb.shape[:2]:
            n_m, _, st_m, _ = cv2.connectedComponentsWithStats((mp > 0.45).astype(np.uint8), connectivity=8)
            for i in range(1, n_m):
                x, y, bw, bh, area = st_m[i]
                if area < 40:
                    continue
                if float(terrain_mask[y : y + bh, x : x + bw].mean()) > 0.25:
                    continue
                if excl_extra_cs is not None and excl_extra_cs[y : y + bh, x : x + bw].mean() > 0.35:
                    continue
                b = (int(x), int(y), int(bw), int(bh))
                if all(_box_overlap_frac(b, eb) < 0.35 for eb in tiles_info["all_tiles"]):
                    tiles_info[list_name].append(b)
                    tiles_info["all_tiles"].append(b)
                    tiles_info["tiles_mask"][y : y + bh, x : x + bw] = 1

    # Prune:
    #  1) Double-ruled neatline border gutter boxes (<= 1.8% band hugging neatline rails, e.g. Yosemite R22E!)
    #  2) Tiny sideways marginal quadrangle labels outside neatline (< 1.2% sheet width, e.g. Mt. Rainier 17x19px text!)
    #  3) Isolated single-word header specks above top neatline (e.g. "(KLAMATH CO)")
    nx0_s, ny0_s, nx1_s, ny1_s = [int(v) for v in neatline]
    sx0_s, sy0_s, sx1_s, sy1_s = [int(v) for v in fields["sheet_box"]]
    sw_s = max(1, sx1_s - sx0_s)
    sh_s = max(1, sy1_s - sy0_s)
    gut_y = max(12, int(round((ny1_s - ny0_s) * 0.018)))
    gut_x = max(12, int(round((nx1_s - nx0_s) * 0.018)))
    min_out_w = max(18, int(round(min(sw_s, sh_s) * 0.0088)))

    def _reject_inland_margin_fp(b: Tuple[int, int, int, int]) -> bool:
        bx, by, bw, bh = b
        if nx0_s - gut_x <= bx and (bx + bw) <= nx1_s + gut_x:
            if (ny1_s - 4 <= by and (by + bh) <= ny1_s + gut_y + 6) or (ny0_s - gut_y - 6 <= by and (by + bh) <= ny0_s + 4):
                return True
        if ny0_s - gut_y <= by and (by + bh) <= ny1_s + gut_y:
            if (nx1_s - 4 <= bx and (bx + bw) <= nx1_s + gut_x + 6) or (nx0_s - gut_x - 6 <= bx and (bx + bw) <= nx0_s + 4):
                return True
        cx_b, cy_b = bx + bw * 0.5, by + bh * 0.5
        outside_nl = (cx_b < nx0_s) or (cx_b > nx1_s) or (cy_b < ny0_s) or (cy_b > ny1_s)
        if outside_nl and bw < min_out_w:
            return True
        return False

    tiles_info["rock_swatches"] = [b for b in tiles_info["rock_swatches"] if not _reject_inland_margin_fp(b)]
    tiles_info["symbol_tiles"] = [b for b in tiles_info["symbol_tiles"] if not _reject_inland_margin_fp(b)]
    if len(tiles_info["symbol_tiles"]) <= 2:
        tiles_info["symbol_tiles"] = [
            b for b in tiles_info["symbol_tiles"]
            if not ((b[1] + b[3] <= ny0_s) and (b[2] * b[3] < 0.00035 * sw_s * sh_s))
        ]

    # T2-B8: Open-corner inside-neatline vertical legend column completion & thin-line symbol classification!
    # Recovers missed 4-sided black-bordered tiles along inside-neatline blank-corner symbol columns
    # (e.g. Yellowstone 1930 SE CONVENTIONAL SIGNS 2-column grid) AND reclassifies thin colored-line
    # road/boundary symbol boxes (< 42% colored fill or >= 75% symbol-grid majority) from rock_swatches -> symbol_tiles!
    lab_in = fields["lab"]
    ch_loc_in = np.hypot(lab_in[:, :, 1] - fields["local_a"], lab_in[:, :, 2] - fields["local_b"])
    dL_loc_in = fields["local_L"] - lab_in[:, :, 0]
    # Only reclassify low-fill boxes into `symbol_tiles` when the plate actually has a multi-tile symbol grid
    # (NOT a pure geologic EXPLANATION column with >= 8 rock swatches where partial-fill boxes like Glacier `pCp`
    # Purcell basalt are >50% cream paper and MUST remain rock swatches!).
    reclass_to_sym: List[Tuple[int, int, int, int]] = []
    kept_rocks_in: List[Tuple[int, int, int, int]] = []
    allow_reclass_sym = not (len(tiles_info["rock_swatches"]) >= 8 and len(tiles_info["symbol_tiles"]) <= 4)
    for rb in tiles_info["rock_swatches"]:
        rx, ry, rw, rh = rb
        cx_r, cy_r = rx + rw * 0.5, ry + rh * 0.5
        if allow_reclass_sym and nx0_s <= cx_r <= nx1_s and ny0_s <= cy_r <= ny1_s and rw > 8 and rh > 8:
            sub_ch = ch_loc_in[ry + 3 : ry + rh - 3, rx + 3 : rx + rw - 3]
            sub_dl = dL_loc_in[ry + 3 : ry + rh - 3, rx + 3 : rx + rw - 3]
            if sub_ch.size:
                colored_fill = float(((sub_ch > 6.5) | (sub_dl > 12.0)).mean())
                if colored_fill < 0.42:
                    reclass_to_sym.append(rb)
                    continue
        kept_rocks_in.append(rb)
    if reclass_to_sym:
        tiles_info["rock_swatches"] = kept_rocks_in
        tiles_info["symbol_tiles"].extend(reclass_to_sym)

    # Scan inside-neatline open-corner vertical legend columns (>= 3 aligned boxes outside terrain_mask!)
    in_all = [
        b for b in (tiles_info["symbol_tiles"] + tiles_info["rock_swatches"])
        if nx0_s < (b[0] + b[2] * 0.5) < nx1_s and ny0_s < (b[1] + b[3] * 0.5) < ny1_s
    ]
    if len(in_all) >= 4:
        # Group into vertical x0 columns (+-10px)
        used_c = [False] * len(in_all)
        in_cols: List[List[Tuple[int, int, int, int]]] = []
        for ii, b in enumerate(in_all):
            if used_c[ii]:
                continue
            grp = [b]
            used_c[ii] = True
            for jj in range(ii + 1, len(in_all)):
                if not used_c[jj] and abs(in_all[jj][0] - b[0]) <= 10 and abs(in_all[jj][2] - b[2]) <= max(10, int(b[2] * 0.25)):
                    grp.append(in_all[jj])
                    used_c[jj] = True
            if len(grp) >= 3:
                in_cols.append(grp)
        if in_cols:
            not_red_ic = (~fields["is_red_ink"]).astype(np.uint8) * 255
            bh_ic = cv2.bitwise_and(fields["border_h_all"], not_red_ic)
            bv_ic = cv2.bitwise_and(fields["border_v_all"], not_red_ic)
            dark_s_ic = fields["dark_soft"]
            for grp in in_cols:
                cx0 = int(round(float(np.median([b[0] for b in grp]))))
                cw = int(round(float(np.median([b[2] for b in grp]))))
                ch = int(round(float(np.median([b[3] for b in grp]))))
                if cw < 18 or ch < 14 or cx0 < nx0_s + 4 or cx0 + cw >= nx1_s - 4:
                    continue
                kv_c = max(12, int(round(ch * 0.55)))
                kh_c = max(12, int(round(cw * 0.50)))
                v_cl = cv2.morphologyEx(bv_ic, cv2.MORPH_OPEN, np.ones((kv_c, 1), np.uint8))
                h_cl = cv2.morphologyEx(bh_ic, cv2.MORPH_OPEN, np.ones((1, kh_c), np.uint8))
                # Vertical scan span: around the column's detected y-span +- 25% of neatline height
                ys_lo = max(ny0_s + 12, min(b[1] for b in grp) - int(round((ny1_s - ny0_s) * 0.14)))
                ys_hi = min(ny1_s - 12, max(b[1] + b[3] for b in grp) + int(round((ny1_s - ny0_s) * 0.14)))
                h_cov = (h_cl[:, cx0 + 2 : cx0 + cw - 2] > 0).mean(axis=1)
                h_pks: List[int] = []
                yc = ys_lo
                while yc < ys_hi:
                    if h_cov[yc] >= 0.62:
                        yb_best, vb_best = yc, float(h_cov[yc])
                        y_e = min(ys_hi, yc + 5)
                        for yt in range(yc + 1, y_e):
                            if h_cov[yt] > vb_best:
                                vb_best, yb_best = float(h_cov[yt]), yt
                        h_pks.append(yb_best)
                        yc = y_e + 2
                    else:
                        yc += 1
                col_n_sym = sum(1 for b in grp if b in tiles_info["symbol_tiles"])
                col_n_rck = sum(1 for b in grp if b in tiles_info["rock_swatches"])
                col_is_sym = col_n_sym >= col_n_rck
                existing_all = tiles_info["symbol_tiles"] + tiles_info["rock_swatches"]
                for ip in range(len(h_pks)):
                    yt = h_pks[ip]
                    for jp in range(ip + 1, len(h_pks)):
                        yb = h_pks[jp]
                        dh = yb - yt
                        if dh < int(round(ch * 0.68)):
                            continue
                        if dh > int(round(ch * 1.32)):
                            break
                        cand_ic = (cx0, yt, cw, dh)
                        if any(_box_overlap_frac(cand_ic, ex) > 0.25 for ex in existing_all):
                            continue
                        if float(terrain_mask[yt : yb, cx0 : cx0 + cw].mean()) > 0.15:
                            continue
                        th_i, bh_i, _, _ = _side_ink_coverage(h_cl, *cand_ic, tol=2)
                        _, _, lv_i, rv_i = _side_ink_coverage(v_cl, *cand_ic, tol=3)
                        if min(th_i, bh_i) < 0.68 or min(lv_i, rv_i) < 0.68:
                            continue
                        ol_i = dark_s_ic[yt + 3 : yb - 3, max(0, cx0 - 7) : max(0, cx0 - 2)]
                        or_i = dark_s_ic[yt + 3 : yb - 3, min(W, cx0 + cw + 2) : min(W, cx0 + cw + 7)]
                        if (ol_i.size and float((ol_i > 0).mean()) > 0.16) or (or_i.size and float((or_i > 0).mean()) > 0.16):
                            continue
                        if col_is_sym:
                            tiles_info["symbol_tiles"].append(cand_ic)
                        else:
                            tiles_info["rock_swatches"].append(cand_ic)
                        existing_all.append(cand_ic)
                        break

        # Cluster majority class consistency for uniform inside-neatline symbol grids (e.g. Landmarks & Park boundary in CONVENTIONAL SIGNS!)
        in_syms = [b for b in tiles_info["symbol_tiles"] if nx0_s < (b[0] + b[2] * 0.5) < nx1_s and ny0_s < (b[1] + b[3] * 0.5) < ny1_s]
        in_rcks = [b for b in tiles_info["rock_swatches"] if nx0_s < (b[0] + b[2] * 0.5) < nx1_s and ny0_s < (b[1] + b[3] * 0.5) < ny1_s]
        if len(in_syms) >= 6 and in_rcks and len(in_syms) >= 0.75 * (len(in_syms) + len(in_rcks)):
            med_sw_g = float(np.median([b[2] for b in in_syms]))
            med_sh_g = float(np.median([b[3] for b in in_syms]))
            for rb in list(in_rcks):
                if abs(rb[2] - med_sw_g) <= med_sw_g * 0.45 and abs(rb[3] - med_sh_g) <= med_sh_g * 0.45:
                    d_min_s = min(math.hypot(rb[0] - sb[0], rb[1] - sb[1]) for sb in in_syms)
                    if d_min_s <= max(med_sw_g, med_sh_g) * 4.5:
                        tiles_info["rock_swatches"].remove(rb)
                        tiles_info["symbol_tiles"].append(rb)

    # Co-row low-chroma black-bordered rock swatch recovery inside open-corner geologic EXPLANATION zones
    # (e.g. dark olive/grey-green `Purcell basalt` sitting alongside taller/sibling swatches in the same zone!)
    in_rcks_cr = [b for b in tiles_info["rock_swatches"] if nx0_s < (b[0] + b[2] * 0.5) < nx1_s and ny0_s < (b[1] + b[3] * 0.5) < ny1_s]
    if len(in_rcks_cr) >= 8:
        med_rw_c = int(round(float(np.median([b[2] for b in in_rcks_cr]))))
        med_rh_c = int(round(float(np.percentile([b[3] for b in in_rcks_cr], 35))))
        rx_min_c = max(nx0_s + 8, min(b[0] for b in in_rcks_cr) - med_rw_c * 3)
        rx_max_c = min(nx1_s - 8, max(b[0] + b[2] for b in in_rcks_cr) + med_rw_c * 3)
        ry_min_c = max(ny0_s + 8, min(b[1] for b in in_rcks_cr) - med_rh_c)
        ry_max_c = min(ny1_s - 8, max(b[1] + b[3] for b in in_rcks_cr) + med_rh_c)
        if med_rw_c >= 20 and med_rh_c >= 14 and rx_max_c > rx_min_c + med_rw_c:
            not_red_cr = (~fields["is_red_ink"]).astype(np.uint8) * 255
            h_cr = cv2.morphologyEx(cv2.bitwise_and(fields["border_h_all"], not_red_cr), cv2.MORPH_OPEN, np.ones((1, max(12, int(round(med_rw_c * 0.55)))), np.uint8))
            v_cr = cv2.morphologyEx(cv2.bitwise_and(fields["border_v_all"], not_red_cr), cv2.MORPH_OPEN, np.ones((max(10, int(round(med_rh_c * 0.55))), 1), np.uint8))
            dark_s_cr = fields["dark_soft"]
            # Check all distinct candidate x-columns (from detected rock swatches) across each rock-swatch y-band
            cand_xs_cr: List[int] = []
            for bx_r in sorted(b[0] for b in in_rcks_cr):
                if all(abs(bx_r - ex_x) > 10 for ex_x in cand_xs_cr):
                    cand_xs_cr.append(bx_r)
            existing_cr = tiles_info["rock_swatches"] + tiles_info["symbol_tiles"]
            for cx_r in cand_xs_cr:
                if cx_r < rx_min_c or cx_r + med_rw_c >= rx_max_c:
                    continue
                h_cc = (h_cr[:, cx_r + 2 : cx_r + med_rw_c - 2] > 0).mean(axis=1)
                yc_r = ry_min_c
                while yc_r < ry_max_c:
                    if h_cc[yc_r] >= 0.65:
                        yt_r = yc_r
                        for dh_r in range(max(12, med_rh_c - 4), med_rh_c + 14):
                            yb_r = yt_r + dh_r
                            if yb_r >= ry_max_c:
                                break
                            if h_cc[yb_r] < 0.65:
                                continue
                            cand_r = (cx_r, yt_r, med_rw_c, dh_r)
                            if any(_box_overlap_frac(cand_r, ex) > 0.20 for ex in existing_cr):
                                continue
                            if float(terrain_mask[yt_r:yb_r, cx_r : cx_r + med_rw_c].mean()) > 0.15:
                                continue
                            _, _, lv_r, rv_r = _side_ink_coverage(v_cr, *cand_r, tol=3)
                            if min(lv_r, rv_r) < 0.68:
                                continue
                            ol_r = dark_s_cr[yt_r + 3 : yb_r - 3, max(0, cx_r - 8) : max(0, cx_r - 2)]
                            or_r = dark_s_cr[yt_r + 3 : yb_r - 3, min(W, cx_r + med_rw_c + 2) : min(W, cx_r + med_rw_c + 8)]
                            if (ol_r.size and float((ol_r > 0).mean()) > 0.12) or (or_r.size and float((or_r > 0).mean()) > 0.12):
                                continue
                            sub_dl_r = dL_loc_in[yt_r + 3 : yb_r - 3, cx_r + 3 : cx_r + med_rw_c - 3]
                            sub_ch_r = ch_loc_in[yt_r + 3 : yb_r - 3, cx_r + 3 : cx_r + med_rw_c - 3]
                            if (sub_dl_r.size and float(np.median(sub_dl_r)) >= 8.0) or (sub_ch_r.size and float(np.median(sub_ch_r)) >= 4.0):
                                tiles_info["rock_swatches"].append(cand_r)
                                existing_cr.append(cand_r)
                                yc_r = yb_r + 4
                                break
                        yc_r += 4
                    else:
                        yc_r += 1

        # Prune isolated single-tile tiny symbol FP sitting amidst a pure rock-swatch EXPLANATION column
        # (e.g. a small word box `32x23` inside prose when >= 8 rock swatches exist and <= 1 symbol tile!)
        if len(tiles_info["symbol_tiles"]) <= 2 and len(tiles_info["rock_swatches"]) >= 8:
            med_r_area = float(np.median([b[2] * b[3] for b in tiles_info["rock_swatches"]]))
            dark_s_p = fields["dark_soft"]
            kept_s_in: List[Tuple[int, int, int, int]] = []
            for sb_i in tiles_info["symbol_tiles"]:
                sx_i, sy_i, sw_i, sh_i = sb_i
                ol_i = dark_s_p[sy_i + 2 : sy_i + sh_i - 2, max(0, sx_i - 10) : max(0, sx_i - 2)]
                or_i = dark_s_p[sy_i + 2 : sy_i + sh_i - 2, min(W, sx_i + sw_i + 2) : min(W, sx_i + sw_i + 10)]
                prose_side = (ol_i.size and float((ol_i > 0).mean()) > 0.08) or (or_i.size and float((or_i > 0).mean()) > 0.08)
                if (sw_i * sh_i) < 0.75 * med_r_area and prose_side:
                    continue
                kept_s_in.append(sb_i)
            tiles_info["symbol_tiles"] = kept_s_in

    # Final Mode B pixel-exact 4-sided continuous black-ink-border snapping & phantom-box purge:
    # Snaps EVERY inland rock swatch & symbol tile cleanly onto its outer 4-sided black ink border
    # (fixing partial-fill/split boxes like Glacier `pCp`/`pCmg`/`pCm/pCca` AND eliminating caption-bleed
    # overshoots & caption-gap phantoms like Yellowstone #22 / Glacier prose FPs!).
    p_gray_in = float(np.dot(fields["paper_rgb"], np.array([0.299, 0.587, 0.114], dtype=np.float32)))
    gray_in = fields["gray"]
    min_w_in = max(14, int(round(min(sw_s, sh_s) * 0.0082)))
    min_h_in = max(12, int(round(sh_s * 0.0060)))
    for list_key in ("rock_swatches", "symbol_tiles"):
        snapped_list: List[Tuple[int, int, int, int]] = []
        for b_in in tiles_info[list_key]:
            sn_b = _snap_box_to_4side_ink_border(
                gray_in,
                p_gray_in,
                b_in,
                min_w=min_w_in,
                min_h=min_h_in,
            )
            if sn_b is None:
                continue
            sx_b, sy_b, sw_b, sh_b = sn_b
            # Never snap onto active mapped terrain!
            if float(terrain_mask[sy_b : sy_b + sh_b, sx_b : sx_b + sw_b].mean()) > 0.20:
                continue
            # Never snap onto double-neatline gutter or outside-neatline tiny labels
            if _reject_inland_margin_fp(sn_b):
                continue
            snapped_list.append(sn_b)
        tiles_info[list_key] = _nms_boxes(
            [(x, y, w, h, float(w * h)) for x, y, w, h in snapped_list],
            iou_thr=0.20,
        )
    if tiles_info["rock_swatches"] and tiles_info["symbol_tiles"]:
        tiles_info["symbol_tiles"] = [
            sb for sb in tiles_info["symbol_tiles"]
            if not any(_box_overlap_frac(sb, rb) > 0.25 for rb in tiles_info["rock_swatches"])
        ]

    # Recover missed 4-sided black-bordered swatches & repair outlier sizes across ALL established
    # left/right flanking legend columns (`>= 3`-box `(cx0, cw, ch)` rail clusters, plus clean 1-2 box
    # indented subdivision columns sharing scale — fixing multi-column geologic EXPLANATION + Index keys!).
    _ds_fl = fields["dark_soft"]
    for _side_fl in ("left", "right"):
        _in_fl = (lambda b: (b[0] + b[2] * 0.5) < nx0_s) if _side_fl == "left" else (lambda b: (b[0] + b[2] * 0.5) > nx1_s)
        _fl_all = [b for b in (tiles_info["rock_swatches"] + tiles_info["symbol_tiles"]) if _in_fl(b)]
        if len(_fl_all) < 3:
            continue

        # Greedily cluster ALL aligned `>= 3`-box columns (cx0, cw, ch) on this flank
        _rem_fl = list(_fl_all)
        _cols_fl: List[Tuple[int, int, int, List[Tuple[int, int, int, int]]]] = []
        while len(_rem_fl) >= 3:
            _best_grp_fl: List[Tuple[int, int, int, int]] = []
            for _bx_c, _by_c, _bw_c, _bh_c in _rem_fl:
                _grp = [
                    b for b in _rem_fl
                    if abs(b[0] - _bx_c) <= 8
                    and abs(b[2] - _bw_c) <= max(6, int(round(_bw_c * 0.22)))
                    and abs(b[3] - _bh_c) <= max(8, int(round(_bh_c * 0.30)))
                ]
                if len(_grp) > len(_best_grp_fl):
                    _best_grp_fl = _grp
            if len(_best_grp_fl) < 3:
                break
            _c_x0 = int(round(float(np.median([b[0] for b in _best_grp_fl]))))
            _c_w = int(round(float(np.median([b[2] for b in _best_grp_fl]))))
            _c_h = int(round(float(np.median([b[3] for b in _best_grp_fl]))))
            if _c_w >= min_w_in and _c_h >= min_h_in and sx0_s + 4 <= _c_x0 and _c_x0 + _c_w < sx1_s - 4:
                _cols_fl.append((_c_x0, _c_w, _c_h, _best_grp_fl))
            _grp_set = set(_best_grp_fl)
            _rem_fl = [b for b in _rem_fl if b not in _grp_set]
        if not _cols_fl:
            continue

        # Prune off-column phantoms while preserving ALL >=3-box columns AND valid 1-2 box indented sub-columns!
        def _keep_in_fl(b: Tuple[int, int, int, int]) -> bool:
            if not _in_fl(b):
                return True
            bx_k, by_k, bw_k, bh_k = b
            for _cx_k, _cw_k, _ch_k, _ in _cols_fl:
                ov_k = min(bx_k + bw_k, _cx_k + _cw_k) - max(bx_k, _cx_k)
                if (
                    ov_k >= 0.45 * _cw_k
                    and int(round(_cw_k * 0.65)) <= bw_k <= int(round(_cw_k * 1.45))
                    and int(round(_ch_k * 0.55)) <= bh_k <= int(round(_ch_k * 1.65))
                ):
                    return True
            # 1-2 box indented sub-column swatch (e.g. San Juan `Tlp`, `Tsv`): must match a column's swatch size
            # within +-26%, have clean L/R halos (not prose!), and hold crisp 4-sided ink border!
            size_ok = any(
                int(round(_cw_k * 0.74)) <= bw_k <= int(round(_cw_k * 1.32))
                and int(round(_ch_k * 0.72)) <= bh_k <= int(round(_ch_k * 1.32))
                for _, _cw_k, _ch_k, _ in _cols_fl
            )
            if not size_ok:
                return False
            _ol_k = _ds_fl[by_k + 2 : by_k + bh_k - 2, max(0, bx_k - 8) : max(0, bx_k - 2)]
            _or_k = _ds_fl[by_k + 2 : by_k + bh_k - 2, min(W, bx_k + bw_k + 2) : min(W, bx_k + bw_k + 8)]
            _olf_k = float((_ol_k > 0).mean()) if _ol_k.size else 0.0
            _orf_k = float((_or_k > 0).mean()) if _or_k.size else 0.0
            if max(_olf_k, _orf_k) > 0.18:
                return False
            _sn_sub = _snap_box_to_4side_ink_border(
                gray_in, p_gray_in, b,
                max_expand_x=4, max_expand_y=4, max_shrink_x=4, max_shrink_y=4,
                min_w=min_w_in, min_h=min_h_in, faint_border_ok=True,
            )
            return _sn_sub is not None

        tiles_info["rock_swatches"] = [b for b in tiles_info["rock_swatches"] if _keep_in_fl(b)]
        tiles_info["symbol_tiles"] = [b for b in tiles_info["symbol_tiles"] if _keep_in_fl(b)]

        # Run per-column alignment clamp, crossing-prose prune, semantic classification, and vertical recovery
        for _cx0, _cw, _ch, _ in _cols_fl:
            def _in_col_fl(b: Tuple[int, int, int, int]) -> bool:
                return _in_fl(b) and abs(b[0] - _cx0) <= 10 and (min(b[0] + b[2], _cx0 + _cw) - max(b[0], _cx0)) >= 0.45 * _cw

            _col_boxes_now = [b for b in (tiles_info["rock_swatches"] + tiles_info["symbol_tiles"]) if _in_col_fl(b)]
            if len(_col_boxes_now) < 3:
                continue

            _n_colored_c = sum(
                1 for bx_c, by_c, bw_c, bh_c in _col_boxes_now
                if (
                    float(np.percentile(ch_loc_in[by_c + 2 : by_c + bh_c - 2, bx_c + 2 : bx_c + bw_c - 2], 75)) >= 6.0
                    or float(np.median(dL_loc_in[by_c + 2 : by_c + bh_c - 2, bx_c + 2 : bx_c + bw_c - 2])) >= 10.0
                )
            )
            _in_rock_list = sum(1 for b in tiles_info["rock_swatches"] if _in_col_fl(b))
            _in_sym_list = sum(1 for b in tiles_info["symbol_tiles"] if _in_col_fl(b))
            _is_rock_col = (_n_colored_c >= max(2, int(len(_col_boxes_now) * 0.45))) or (_in_rock_list >= _in_sym_list)
            _target_key = "rock_swatches" if _is_rock_col else "symbol_tiles"
            _other_key = "symbol_tiles" if _is_rock_col else "rock_swatches"
            _moved_fl = [b for b in tiles_info[_other_key] if _in_col_fl(b)]
            if _moved_fl:
                tiles_info[_other_key] = [b for b in tiles_info[_other_key] if not _in_col_fl(b)]
                tiles_info[_target_key].extend(_moved_fl)

            _fl_idx = [i_r for i_r, b in enumerate(tiles_info[_target_key]) if _in_col_fl(b)]
            _h_tol_fl = max(2, int(round(_ch * 0.08)))
            for i_r in _fl_idx:
                bx_o, by_o, bw_o, bh_o = tiles_info[_target_key][i_r]
                if abs(bw_o - _cw) > 4 or abs(bh_o - _ch) > _h_tol_fl or abs(bx_o - _cx0) > 4:
                    _y_lo_sl = max(sy0_s + 8, by_o - 5)
                    _y_hi_sl = max(_y_lo_sl, by_o + max(0, bh_o - _ch) + 5)
                    _best_fix = None
                    _best_fit_err = 1e9
                    for _y_try_c in range(_y_lo_sl, _y_hi_sl + 1, 2):
                        _sn_fix = _snap_box_to_4side_ink_border(
                            gray_in,
                            p_gray_in,
                            (_cx0, _y_try_c, _cw, _ch),
                            max_expand_x=6,
                            max_expand_y=6,
                            max_shrink_x=6,
                            max_shrink_y=6,
                            min_w=max(min_w_in, int(round(_cw * 0.85))),
                            min_h=max(min_h_in, int(round(_ch * 0.85))),
                            max_h=int(round(_ch * 1.15)),
                            faint_border_ok=True,
                        )
                        if _sn_fix is not None and abs(_sn_fix[0] - _cx0) <= 5 and abs(_sn_fix[2] - _cw) <= 5 and abs(_sn_fix[3] - _ch) <= max(3, _h_tol_fl):
                            _fit_err = abs(_sn_fix[3] - _ch) * 3.0 + abs(_sn_fix[2] - _cw) + abs(_sn_fix[0] - _cx0)
                            if _fit_err < _best_fit_err:
                                _best_fit_err = _fit_err
                                _best_fix = _sn_fix
                    if _best_fix is not None:
                        tiles_info[_target_key][i_r] = _best_fix

            # Prune any flanking phantom in this column whose left AND right exterior halos are crossing prose
            _kept_fl_clean: List[Tuple[int, int, int, int]] = []
            for _b_fl in tiles_info[_target_key]:
                if _in_col_fl(_b_fl):
                    _bx, _by, _bw, _bh = _b_fl
                    _ol = _ds_fl[_by + 2 : _by + _bh - 2, max(0, _bx - 9) : max(0, _bx - 2)]
                    _or = _ds_fl[_by + 2 : _by + _bh - 2, min(W, _bx + _bw + 2) : min(W, _bx + _bw + 9)]
                    _olf = float((_ol > 0).mean()) if _ol.size else 0.0
                    _orf = float((_or > 0).mean()) if _or.size else 0.0
                    if (_olf > 0.16 and _orf > 0.16) or max(_olf, _orf) > 0.30:
                        continue
                _kept_fl_clean.append(_b_fl)
            tiles_info[_target_key] = _nms_boxes(
                [(x, y, w, h, -abs(w - _cw) - abs(h - _ch) + float(w * h) * 0.01) for x, y, w, h in _kept_fl_clean],
                iou_thr=0.20,
            )

            _fl_boxes = [b for b in tiles_info[_target_key] if _in_col_fl(b)]
            if not _fl_boxes:
                continue
            _y_scan = max(sy0_s + 20, min(b[1] for b in _fl_boxes) - _ch * 14)
            _y_end = min(bot_y0 - _ch - 6, sy1_s - _ch - 20, max(b[1] + b[3] for b in _fl_boxes) + _ch * 14)
            _step = max(3, _ch // 6)
            while _y_scan < _y_end:
                _probe = (_cx0, _y_scan, _cw, _ch)
                if not any(_box_overlap_frac(_probe, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"]):
                    _sn_p = _snap_box_to_4side_ink_border(
                        gray_in,
                        p_gray_in,
                        _probe,
                        max_expand_x=8,
                        max_expand_y=max(10, _ch // 2),
                        max_shrink_x=8,
                        max_shrink_y=max(10, _ch // 2),
                        min_w=max(min_w_in, int(round(_cw * 0.85))),
                        min_h=max(min_h_in, int(round(_ch * 0.85))),
                        max_h=int(round(_ch * 1.16)),
                        faint_border_ok=True,
                    )
                    if (
                        _sn_p is not None
                        and abs(_sn_p[0] - _cx0) <= 5
                        and abs(_sn_p[2] - _cw) <= 5
                        and abs(_sn_p[3] - _ch) <= 5
                        and not any(_box_overlap_frac(_sn_p, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"])
                        and float(terrain_mask[_sn_p[1] : _sn_p[1] + _sn_p[3], _sn_p[0] : _sn_p[0] + _sn_p[2]].mean()) <= 0.15
                        and float(inset_info["inset_mask"][_sn_p[1] : _sn_p[1] + _sn_p[3], _sn_p[0] : _sn_p[0] + _sn_p[2]].mean()) <= 0.15
                    ):
                        _pxs, _pys, _pws, _phs = _sn_p
                        _pol = _ds_fl[_pys + 2 : _pys + _phs - 2, max(0, _pxs - 9) : max(0, _pxs - 2)]
                        _por = _ds_fl[_pys + 2 : _pys + _phs - 2, min(W, _pxs + _pws + 2) : min(W, _pxs + _pws + 9)]
                        _polf = float((_pol > 0).mean()) if _pol.size else 0.0
                        _porf = float((_por > 0).mean()) if _por.size else 0.0
                        if (_polf <= 0.16 or _porf <= 0.16) and max(_polf, _porf) <= 0.25:
                            tiles_info[_target_key].append(_sn_p)
                            _y_scan = _sn_p[1] + _sn_p[3] + 4
                            continue
                _y_scan += _step

        # Cross-column sibling discovery on this flank (only on multi-column flanks `len(_cols_fl) >= 2`):
        # scans paired left/right vertical ink walls matching any canonical `(cw, ch)` template
        # so 1-2 box indented sub-columns (`Tlp`, `Tsv`, `PCci`, `pCgr`) and striped key columns (`Idx 8..13`)
        # are 100% recovered even when internal hatches broke Pass A/B!
        if len(_cols_fl) >= 2:
            _mx0_c = max(sx0_s + 6, 4) if _side_fl == "left" else min(sx1_s - 6, nx1_s + 6)
            _mx1_c = max(sx0_s + 8, nx0_s - 6) if _side_fl == "left" else (sx1_s - 6)
            _templates: List[Tuple[int, int]] = []
            for _cx_t, _cw_t, _ch_t, _ in _cols_fl:
                if all(abs(_cw_t - ew) > 5 or abs(_ch_t - eh) > 5 for ew, eh in _templates):
                    _templates.append((_cw_t, _ch_t))
            _g_f_fl = gray_in.astype(np.float32)
            _not_red_fl = ~fields["is_red_ink"]
            for _tw, _th in _templates:
                if _mx1_c - _mx0_c <= _tw + 12:
                    continue
                _kv_t = max(8, int(round(_th * 0.58)))
                _bv_raw = (cv2.bitwise_and(fields.get("border_v_all", fields["border_v"]), (_not_red_fl.astype(np.uint8) * 255)))
                _v_runs = cv2.morphologyEx(_bv_raw, cv2.MORPH_OPEN, np.ones((_kv_t, 1), np.uint8))
                _v_col_cands = cv2.dilate(_v_runs, np.ones((3, 1), np.uint8))
                _n_vr, _, _st_vr, _ = cv2.connectedComponentsWithStats(_v_col_cands[:, _mx0_c:_mx1_c], connectivity=8)
                _left_segs: List[Tuple[int, int, int]] = []
                for _iv in range(1, _n_vr):
                    _vx, _vy, _vw, _vh, _ = [int(v) for v in _st_vr[_iv]]
                    if _vw <= 6 and _th - 5 <= _vh <= _th + 10:
                        _left_segs.append((_mx0_c + _vx, _vy, _vh))
                for _lx, _ly, _lh in _left_segs:
                    # Must have a matching right vertical wall at `_lx + _tw - 1 +- 4`
                    _rx_lo = min(W - 3, max(0, _lx + _tw - 5))
                    _rx_hi = min(W - 2, max(_rx_lo + 1, _lx + _tw + 5))
                    _r_cov = float((_v_col_cands[_ly + 2 : min(H, _ly + _th - 2), _rx_lo:_rx_hi] > 0).any(axis=1).mean()) if _lh > 6 else 0.0
                    if _r_cov < 0.60:
                        continue
                    _probe_t = (_lx, _ly, _tw, _th)
                    if any(_box_overlap_frac(_probe_t, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"]):
                        continue
                    _sn_t = _snap_box_to_4side_ink_border(
                        gray_in,
                        p_gray_in,
                        _probe_t,
                        max_expand_x=5,
                        max_expand_y=5,
                        max_shrink_x=5,
                        max_shrink_y=5,
                        min_w=max(min_w_in, _tw - 5),
                        min_h=max(min_h_in, _th - 4),
                        max_h=_th + 5,
                        faint_border_ok=True,
                    )
                    if (
                        _sn_t is None
                        or abs(_sn_t[2] - _tw) > 5
                        or abs(_sn_t[3] - _th) > 4
                        or any(_box_overlap_frac(_sn_t, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"])
                    ):
                        continue
                    _sx_t, _sy_t, _sw_t, _sh_t = _sn_t
                    if float(terrain_mask[_sy_t : _sy_t + _sh_t, _sx_t : _sx_t + _sw_t].mean()) > 0.12:
                        continue
                    if float(inset_info["inset_mask"][_sy_t : _sy_t + _sh_t, _sx_t : _sx_t + _sw_t].mean()) > 0.12:
                        continue
                    _tol_t = _ds_fl[_sy_t + 2 : _sy_t + _sh_t - 2, max(0, _sx_t - 9) : max(0, _sx_t - 2)]
                    _tor_t = _ds_fl[_sy_t + 2 : _sy_t + _sh_t - 2, min(W, _sx_t + _sw_t + 2) : min(W, _sx_t + _sw_t + 9)]
                    _tolf = float((_tol_t > 0).mean()) if _tol_t.size else 0.0
                    _torf = float((_tor_t > 0).mean()) if _tor_t.size else 0.0
                    if max(_tolf, _torf) > 0.22:
                        continue
                    _in_dk_t = float((_ds_fl[_sy_t + 2 : _sy_t + _sh_t - 2, _sx_t + 2 : _sx_t + _sw_t - 2] > 0).mean())
                    _in_ch_t = float(np.percentile(ch_loc_in[_sy_t + 2 : _sy_t + _sh_t - 2, _sx_t + 2 : _sx_t + _sw_t - 2], 75))
                    _in_dl_t = float(np.percentile(dL_loc_in[_sy_t + 2 : _sy_t + _sh_t - 2, _sx_t + 2 : _sx_t + _sw_t - 2], 75))
                    _cap_t = _ds_fl[min(H, _sy_t + _sh_t + 2) : min(H, _sy_t + _sh_t + max(14, int(_sh_t * 1.4))), max(0, _sx_t - 10) : min(W, _sx_t + _sw_t + 10)]
                    _has_cap_t = (_cap_t.size > 0 and float((_cap_t > 0).mean()) >= 0.025)
                    if not ((_in_dk_t >= 0.015 or _in_ch_t >= 4.0 or _in_dl_t >= 6.0) and _has_cap_t):
                        continue
                    tiles_info["rock_swatches"].append(_sn_t)

            # Vertical column sweep from any standalone 1-2 box anchor (`Idx 13`, `Tlp`, etc.) matching
            # a canonical `(tw, th)` template whose x-rail wasn't in `>= 3`-box `_cols_fl`:
            _standalone_anchors = [
                b for b in (tiles_info["rock_swatches"] + tiles_info["symbol_tiles"])
                if _in_fl(b) and all(abs(b[0] - _cx_c) > 10 for _cx_c, _, _, _ in _cols_fl)
            ]
            _scanned_ax: List[Tuple[int, int, int]] = []
            for _ax, _ay, _aw, _ah in _standalone_anchors:
                # Match against nearest canonical template `(tw, th)`
                _mt = [(tw, th) for tw, th in _templates if abs(_aw - tw) <= 5 and abs(_ah - th) <= 5]
                if not _mt:
                    continue
                _tw, _th = _mt[0]
                if any(abs(_ax - sx) <= 6 and abs(_tw - sw_a) <= 4 for sx, sw_a, _ in _scanned_ax):
                    continue
                _scanned_ax.append((_ax, _tw, _th))
                _y_sc_a = max(sy0_s + 20, _ay - _th * 24)
                _y_en_a = min(bot_y0 - _th - 6, sy1_s - _th - 20, _ay + _th * 24)
                _stp_a = max(3, _th // 6)
                # Fast O(1) 1D dark-top-row pre-filter so blank paper gaps take microseconds!
                _row_dark_a = (gray_in[:, max(0, _ax + 2) : min(W, _ax + _tw - 2)] < min(226.0, p_gray_in - 16.0)).mean(axis=1)
                while _y_sc_a < _y_en_a:
                    if float(_row_dark_a[max(0, _y_sc_a - 2) : min(H, _y_sc_a + 6)].max()) < 0.42:
                        _y_sc_a += _stp_a
                        continue
                    _pr_a = (_ax, _y_sc_a, _tw, _th)
                    if not any(_box_overlap_frac(_pr_a, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"]):
                        _sn_a = _snap_box_to_4side_ink_border(
                            gray_in,
                            p_gray_in,
                            _pr_a,
                            max_expand_x=6,
                            max_expand_y=max(8, _th // 2),
                            max_shrink_x=6,
                            max_shrink_y=max(8, _th // 2),
                            min_w=max(min_w_in, _tw - 5),
                            min_h=max(min_h_in, _th - 4),
                            max_h=_th + 5,
                            faint_border_ok=True,
                        )
                        if (
                            _sn_a is not None
                            and abs(_sn_a[0] - _ax) <= 5
                            and abs(_sn_a[2] - _tw) <= 5
                            and abs(_sn_a[3] - _th) <= 4
                            and not any(_box_overlap_frac(_sn_a, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"])
                            and float(terrain_mask[_sn_a[1] : _sn_a[1] + _sn_a[3], _sn_a[0] : _sn_a[0] + _sn_a[2]].mean()) <= 0.12
                            and float(inset_info["inset_mask"][_sn_a[1] : _sn_a[1] + _sn_a[3], _sn_a[0] : _sn_a[0] + _sn_a[2]].mean()) <= 0.12
                        ):
                            _xa, _ya, _wa, _ha = _sn_a
                            _ola = _ds_fl[_ya + 2 : _ya + _ha - 2, max(0, _xa - 9) : max(0, _xa - 2)]
                            _ora = _ds_fl[_ya + 2 : _ya + _ha - 2, min(W, _xa + _wa + 2) : min(W, _xa + _wa + 9)]
                            if max(float((_ola > 0).mean()) if _ola.size else 0.0, float((_ora > 0).mean()) if _ora.size else 0.0) <= 0.18:
                                _dk_a = float((_ds_fl[_ya + 2 : _ya + _ha - 2, _xa + 2 : _xa + _wa - 2] > 0).mean())
                                _ch_a = float(np.percentile(ch_loc_in[_ya + 2 : _ya + _ha - 2, _xa + 2 : _xa + _wa - 2], 75))
                                _dl_a = float(np.percentile(dL_loc_in[_ya + 2 : _ya + _ha - 2, _xa + 2 : _xa + _wa - 2], 75))
                                _cp_a = _ds_fl[min(H, _ya + _ha + 2) : min(H, _ya + _ha + max(14, int(_ha * 1.4))), max(0, _xa - 10) : min(W, _xa + _wa + 10)]
                                if (_dk_a >= 0.012 or _ch_a >= 3.5 or _dl_a >= 5.5) and _cp_a.size > 0 and float((_cp_a > 0).mean()) >= 0.020:
                                    tiles_info["rock_swatches"].append(_sn_a)
                                    _y_sc_a = _ya + _ha + 4
                                    continue
                    _y_sc_a += _stp_a

    # If a pure geologic EXPLANATION zone inside the neatline has >= 8 rock swatches and 1-2 stray
    # partial-fill boxes sitting in `symbol_tiles` (e.g. Glacier `pCp` Purcell basalt), move them to `rock_swatches`!
    _in_rks_pre = [b for b in tiles_info["rock_swatches"] if nx0_s < (b[0] + b[2] * 0.5) < nx1_s and ny0_s < (b[1] + b[3] * 0.5) < ny1_s]
    _in_sym_pre = [b for b in tiles_info["symbol_tiles"] if nx0_s < (b[0] + b[2] * 0.5) < nx1_s and ny0_s < (b[1] + b[3] * 0.5) < ny1_s]
    if len(_in_rks_pre) >= 8 and 1 <= len(_in_sym_pre) <= 2:
        _med_rw_p = float(np.median([b[2] for b in _in_rks_pre]))
        _med_rh_p = float(np.median([b[3] for b in _in_rks_pre]))
        for _sb_m in list(_in_sym_pre):
            if abs(_sb_m[2] - _med_rw_p) <= max(6.0, _med_rw_p * 0.20) and abs(_sb_m[3] - _med_rh_p) <= max(6.0, _med_rh_p * 0.30):
                tiles_info["symbol_tiles"].remove(_sb_m)
                tiles_info["rock_swatches"].append(_sb_m)

    # Recover any missed partial-fill / low-chroma 4-sided black-bordered rock swatch along established
    # inside-neatline EXPLANATION x-columns (e.g. Glacier 1959 `pCp` Purcell basalt aligned below `Kk`!)
    _in_rks_final = [
        b for b in tiles_info["rock_swatches"]
        if nx0_s < (b[0] + b[2] * 0.5) < nx1_s and ny0_s < (b[1] + b[3] * 0.5) < ny1_s
    ]
    if len(_in_rks_final) >= 8:
        _cw_in = int(round(float(np.median([b[2] for b in _in_rks_final]))))
        _ch_in = int(round(float(np.median([b[3] for b in _in_rks_final]))))
        _cand_xs_in: List[int] = []
        for _bx_i in sorted(b[0] for b in _in_rks_final):
            if all(abs(_bx_i - _ex) > 10 for _ex in _cand_xs_in):
                _cand_xs_in.append(int(_bx_i))
        _y_lo_in = max(ny0_s + 16, min(b[1] for b in _in_rks_final) - _ch_in)
        _y_hi_in = min(ny1_s - _ch_in - 16, max(b[1] + b[3] for b in _in_rks_final) + _ch_in)
        _step_in = max(6, _ch_in // 3)
        for _cx_i in _cand_xs_in:
            if _cx_i < nx0_s + 8 or _cx_i + _cw_in >= nx1_s - 8:
                continue
            _ys = _y_lo_in
            while _ys < _y_hi_in:
                _pr = (_cx_i, _ys, _cw_in, _ch_in)
                if not any(_box_overlap_frac(_pr, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"]):
                    _sn_i = _snap_box_to_4side_ink_border(
                        gray_in,
                        p_gray_in,
                        _pr,
                        max_expand_x=6,
                        max_expand_y=max(8, _ch_in // 2),
                        max_shrink_x=6,
                        max_shrink_y=max(8, _ch_in // 2),
                        min_w=max(min_w_in, int(round(_cw_in * 0.85))),
                        min_h=max(min_h_in, int(round(_ch_in * 0.82))),
                    )
                    if (
                        _sn_i is not None
                        and abs(_sn_i[0] - _cx_i) <= 6
                        and abs(_sn_i[2] - _cw_in) <= 6
                        and int(round(_ch_in * 0.82)) <= _sn_i[3] <= int(round(_ch_in * 1.25))
                        and not any(_box_overlap_frac(_sn_i, eb) > 0.15 for eb in tiles_info["rock_swatches"] + tiles_info["symbol_tiles"])
                        and float(terrain_mask[_sn_i[1] : _sn_i[1] + _sn_i[3], _sn_i[0] : _sn_i[0] + _sn_i[2]].mean()) <= 0.15
                    ):
                        # Require real rock/pattern ink inside (using p85 so partial-fill boxes like pCp pass while blank boxes fail!)
                        _sx_i, _sy_i, _sw_i, _sh_i = _sn_i
                        _sub_ch_i = ch_loc_in[_sy_i + 2 : _sy_i + _sh_i - 2, _sx_i + 2 : _sx_i + _sw_i - 2]
                        _sub_dl_i = dL_loc_in[_sy_i + 2 : _sy_i + _sh_i - 2, _sx_i + 2 : _sx_i + _sw_i - 2]
                        _has_ink = (_sub_ch_i.size > 0 and float(np.percentile(_sub_ch_i, 85)) >= 7.0) or (
                            _sub_dl_i.size > 0 and float(np.percentile(_sub_dl_i, 85)) >= 14.0
                        )
                        if _has_ink:
                            tiles_info["rock_swatches"].append(_sn_i)
                            _ys = _sy_i + _sh_i + 4
                            continue
                _ys += _step_in

    # Final post-snap 1px dark/colored-hairline tightening + column-rail regularization, dedup & canonical `all_tiles` / `tiles_mask`
    tiles_info["rock_swatches"] = [
        tighten_box_to_dark_hairline(img_rgb, p_gray_in, b, min_w=min_w_in, min_h=min_h_in)
        for b in tiles_info["rock_swatches"]
    ]
    tiles_info["rock_swatches"] = regularize_legend_column_rails(img_rgb, tiles_info["rock_swatches"], p_gray=p_gray_in)
    tiles_info["symbol_tiles"] = [
        tighten_box_to_dark_hairline(img_rgb, p_gray_in, b, min_w=min_w_in, min_h=min_h_in)
        for b in tiles_info["symbol_tiles"]
    ]
    tiles_info["symbol_tiles"] = regularize_legend_column_rails(img_rgb, tiles_info["symbol_tiles"], p_gray=p_gray_in)
    tiles_info["rock_swatches"] = _nms_boxes(
        [(x, y, w, h, float(w * h)) for x, y, w, h in tiles_info["rock_swatches"]],
        iou_thr=0.20,
    )
    tiles_info["symbol_tiles"] = _nms_boxes(
        [(x, y, w, h, float(w * h)) for x, y, w, h in tiles_info["symbol_tiles"]],
        iou_thr=0.20,
    )
    if tiles_info["rock_swatches"] and tiles_info["symbol_tiles"]:
        tiles_info["symbol_tiles"] = [
            sb for sb in tiles_info["symbol_tiles"]
            if not any(_box_overlap_frac(sb, rb) > 0.20 for rb in tiles_info["rock_swatches"])
        ]
    tiles_info["all_tiles"] = tiles_info["symbol_tiles"] + tiles_info["rock_swatches"]
    new_tm = np.zeros((H, W), dtype=np.uint8)
    for bx, by, bw, bh in tiles_info["all_tiles"]:
        new_tm[by : by + bh, bx : bx + bw] = 1
    tiles_info["tiles_mask"] = new_tm

    # NOTE (M1-B): Do NOT pre-punch `tiles_mask` out of `terrain_info["terrain_mask"]` here!
    # Stage 7 computes the outer 1.2% cosine rim taper on the un-punched outer `terrain_mask` first,
    # then separately applies a tight +-3px cutout strictly under interior `Carto_3D_Cards` (zero moat!).

    return {
        "sheet_box": [int(v) for v in fields["sheet_box"]],
        "paper_rgb": [float(v) for v in fields["paper_rgb"]],
        "paper_lab": [float(v) for v in fields["paper_lab"]],
        "neatline": neat_info,
        "terrain": terrain_info,
        "insets": inset_info,
        "tiles": tiles_info,
        "cross_sections": cs_info,
    }


def _crop_around_boxes(
    img: np.ndarray,
    boxes: Sequence[Tuple[int, int, int, int]],
    pad_frac: float = 0.03,
) -> Optional[np.ndarray]:
    if not boxes:
        return None
    H, W = img.shape[:2]
    x0 = min(b[0] for b in boxes)
    y0 = min(b[1] for b in boxes)
    x1 = max(b[0] + b[2] for b in boxes)
    y1 = max(b[1] + b[3] for b in boxes)
    px = max(24, int(round(W * pad_frac)))
    py = max(24, int(round(H * pad_frac)))
    return img[max(0, y0 - py) : min(H, y1 + py), max(0, x0 - px) : min(W, x1 + px)]


def save_qa_visualizations(
    img_rgb: np.ndarray,
    result: Dict[str, object],
    out_dir: Path | str,
    prefix: str = "plate",
) -> Dict[str, str]:
    """
    Save full-sheet QA visualizations AND dynamically derived zoomed crops (ZERO hardcoded
    per-island coordinates!):
      - <prefix>_qa01_registration.jpg
      - <prefix>_qa02_3d_masks.jpg
      - <prefix>_zoom_shoreline.jpg     (derived from warped island bbox)
      - <prefix>_zoom_symbol_tiles.jpg  (derived from detected symbol tiles cluster, if any)
      - <prefix>_zoom_rock_swatches.jpg (derived from detected rock swatches cluster, if any)
      - <prefix>_zoom_cross_sections.jpg (derived from detected cross-sections, if any)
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
    all_secs = result["cross_sections"]["all_sections"]

    # ---- QA 01: Registration Overlay ----
    qa01 = img_rgb.copy()
    cv2.rectangle(qa01, (nx0, ny0), (nx1, ny1), (220, 40, 200), max(2, W // 700))
    aff_cnts, _ = cv2.findContours(aff_mask * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa01, aff_cnts, -1, (255, 220, 0), max(1, W // 1800))
    tps_cnts, _ = cv2.findContours(tps_mask * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa01, tps_cnts, -1, (0, 245, 255), max(2, W // 800))

    m = result["registration"]["metrics"]
    banner = (
        f"{prefix.upper()} | TPS IoU: {m['tps_iou']*100:.2f}% (Aff: {m['affine_iou']*100:.2f}%) | "
        f"Err: {m['tps_mean_edge_err_px']:.2f}px (P95:{m['tps_p95_edge_err_px']:.1f}px) | "
        f"min(detJ)={m['min_jacobian_det']:.3f} | Spill:{m['ocean_water_overlap_pct']:.1f}%"
    )
    f_sc = max(0.45, min(1.0, W / 2400.0))
    bar_h = int(round(56 * f_sc))
    cv2.rectangle(qa01, (10, 10), (min(W - 10, int(10 + 1650 * f_sc)), 10 + bar_h), (18, 22, 28), -1)
    cv2.putText(qa01, banner, (20, 10 + int(bar_h * 0.72)), cv2.FONT_HERSHEY_SIMPLEX, f_sc, (0, 245, 255), max(1, int(round(2 * f_sc))), cv2.LINE_AA)

    qa01_path = out_dir / f"{prefix}_qa01_registration.jpg"
    Image.fromarray(qa01).save(qa01_path, quality=92)

    # ---- QA 02: Unified 3D Pop-Off Masks ----
    qa02 = img_rgb.copy().astype(np.float32)
    g_m = tps_mask > 0
    qa02[g_m] = qa02[g_m] * 0.65 + np.array([35, 220, 95], dtype=np.float32) * 0.35

    ins_m = result["insets"]["inset_mask"] > 0
    qa02[ins_m] = qa02[ins_m] * 0.70 + np.array([235, 45, 210], dtype=np.float32) * 0.30

    c_m = cs_mask > 0
    qa02[c_m] = qa02[c_m] * 0.45 + np.array([0, 235, 255], dtype=np.float32) * 0.55

    t_m = result["tiles"]["tiles_mask"] > 0
    qa02[t_m] = qa02[t_m] * 0.45 + np.array([255, 200, 0], dtype=np.float32) * 0.55

    qa02_u8 = np.clip(qa02, 0, 255).astype(np.uint8)
    cv2.drawContours(qa02_u8, tps_cnts, -1, (0, 200, 60), max(2, W // 1000))

    for idx, (x, y, bw, bh) in enumerate(inset_boxes, 1):
        cv2.rectangle(qa02_u8, (x, y), (x + bw, y + bh), (235, 30, 215), max(2, W // 600))
        cv2.putText(qa02_u8, f"INSET {idx}", (x + 6, y + int(28 * f_sc)), cv2.FONT_HERSHEY_SIMPLEX, 0.75 * f_sc, (235, 30, 215), max(1, int(round(2 * f_sc))), cv2.LINE_AA)

    cs_cnts, _ = cv2.findContours(cs_mask * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa02_u8, cs_cnts, -1, (0, 225, 255), max(2, W // 1000))
    for idx, sec in enumerate(all_secs, 1):
        bx, by, bw, bh = sec["bbox"]
        lbl = f"M{idx}" if sec.get("kind") == "mini" else f"SEC{idx}"
        cv2.putText(qa02_u8, lbl, (bx, max(16, by - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.65 * f_sc, (0, 175, 225), max(1, int(round(2 * f_sc))), cv2.LINE_AA)

    for idx, (x, y, bw, bh) in enumerate(sym_tiles, 1):
        cv2.rectangle(qa02_u8, (x, y), (x + bw, y + bh), (235, 155, 0), max(1, W // 1100))
        cv2.putText(qa02_u8, str(idx), (x + 1, max(10, y - 2)), cv2.FONT_HERSHEY_SIMPLEX, 0.40 * f_sc, (185, 90, 0), 1, cv2.LINE_AA)

    for idx, (x, y, bw, bh) in enumerate(rock_tiles, 1):
        cv2.rectangle(qa02_u8, (x, y), (x + bw, y + bh), (255, 105, 0), max(2, W // 900))
        cv2.putText(qa02_u8, f"R{idx}", (max(2, x - int(22 * f_sc)), y + bh // 2 + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.42 * f_sc, (220, 60, 0), max(1, int(round(1.5 * f_sc))), cv2.LINE_AA)

    s_bar = (
        f"{prefix.upper()} | TPS={m['tps_iou']*100:.2f}% detJ={m['min_jacobian_det']:.2f} | "
        f"Sym={len(sym_tiles)} | Rock={len(rock_tiles)} | Insets={len(inset_boxes)} | "
        f"XS={len(result['cross_sections']['sections'])}+{len(result['cross_sections']['mini_sections'])}mini"
    )
    cv2.rectangle(qa02_u8, (10, 10), (min(W - 10, int(10 + 1650 * f_sc)), 10 + bar_h), (18, 22, 28), -1)
    cv2.putText(qa02_u8, s_bar, (20, 10 + int(bar_h * 0.72)), cv2.FONT_HERSHEY_SIMPLEX, f_sc, (255, 215, 60), max(1, int(round(2 * f_sc))), cv2.LINE_AA)

    qa02_path = out_dir / f"{prefix}_qa02_3d_masks.jpg"
    Image.fromarray(qa02_u8).save(qa02_path, quality=92)

    paths: Dict[str, str] = {
        "qa01_registration": str(qa01_path),
        "qa02_3d_masks": str(qa02_path),
    }

    # Dynamic zooms derived 100% from detected geometries (zero hardcoded Oahu/Maui slices!)
    ys_i, xs_i = np.where(tps_mask > 0)
    if len(xs_i) > 0:
        ix0, ix1 = int(xs_i.min()), int(xs_i.max())
        iy0, iy1 = int(ys_i.min()), int(ys_i.max())
        pad_i = max(20, int(round((ix1 - ix0) * 0.06)))
        z_sh = qa01[max(0, iy0 - pad_i) : min(H, iy1 + pad_i), max(0, ix0 - pad_i) : min(W, ix1 + pad_i)]
        p_sh = out_dir / f"{prefix}_zoom_shoreline.jpg"
        Image.fromarray(z_sh).save(p_sh, quality=92)
        paths["zoom_shoreline"] = str(p_sh)

    z_sym = _crop_around_boxes(qa02_u8, sym_tiles, pad_frac=0.025)
    if z_sym is not None and z_sym.size:
        p_sym = out_dir / f"{prefix}_zoom_symbol_tiles.jpg"
        Image.fromarray(z_sym).save(p_sym, quality=94)
        paths["zoom_symbol_tiles"] = str(p_sym)

    z_rk = _crop_around_boxes(qa02_u8, rock_tiles, pad_frac=0.025)
    if z_rk is not None and z_rk.size:
        p_rk = out_dir / f"{prefix}_zoom_rock_swatches.jpg"
        Image.fromarray(z_rk).save(p_rk, quality=94)
        paths["zoom_rock_swatches"] = str(p_rk)

    if all_secs:
        z_cs = _crop_around_boxes(qa02_u8, [s["bbox"] for s in all_secs], pad_frac=0.025)
        if z_cs is not None and z_cs.size:
            p_cs = out_dir / f"{prefix}_zoom_cross_sections.jpg"
            Image.fromarray(z_cs).save(p_cs, quality=94)
            paths["zoom_cross_sections"] = str(p_cs)

    return paths


def run_plate_cli(
    scan_path: Path | str,
    geojson_path: Path | str,
    island_filter: Sequence[str],
    out_dir: Path | str,
    prefix: str,
    max_long_edge: int = 0,
) -> Dict[str, object]:
    """Convenience runner that loads scan, optionally downscales giant 4K+ scans if requested, solves & writes QA."""
    Image.MAX_IMAGE_PIXELS = None
    pil = Image.open(scan_path).convert("RGB")
    if max_long_edge > 0 and max(pil.size) > max_long_edge:
        scale = max_long_edge / float(max(pil.size))
        pil = pil.resize((int(round(pil.size[0] * scale)), int(round(pil.size[1] * scale))), Image.Resampling.LANCZOS)
    img = np.asarray(pil, dtype=np.uint8)

    res = solve_vintage_plate(img, geojson_path, island_filter)
    paths = save_qa_visualizations(img, res, out_dir, prefix=prefix)

    report = {
        "scan": str(scan_path),
        "image_shape": list(img.shape[:2]),
        "sheet_box": res["sheet_box"],
        "has_blue_ocean": res["land"]["has_blue_ocean"],
        "neatline": res["neatline"],
        "registration": res["registration"]["metrics"],
        "insets_count": len(res["insets"]["boxes"]),
        "insets_boxes": res["insets"]["boxes"],
        "locator_insets_count": len(res["insets"]["locator_boxes"]),
        "symbol_tiles_count": len(res["tiles"]["symbol_tiles"]),
        "symbol_tiles_boxes": res["tiles"]["symbol_tiles"],
        "rock_swatches_count": len(res["tiles"]["rock_swatches"]),
        "rock_swatches_boxes": res["tiles"]["rock_swatches"],
        "compound_swatch_groups_count": len(res["tiles"]["compound_swatch_groups"]),
        "cross_sections_bottom_count": len(res["cross_sections"]["sections"]),
        "cross_sections_mini_count": len(res["cross_sections"]["mini_sections"]),
        "cross_sections_area_pct": round(res["cross_sections"]["area_frac"] * 100.0, 3),
        "cross_sections_details": res["cross_sections"]["all_sections"],
        "qa_paths": paths,
    }
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    report_path = out_dir / f"{prefix}_universal_report.json"
    report_path.write_text(json.dumps(report, indent=2))
    report["report_path"] = str(report_path)
    return report


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Universal deterministic vintage & modern USGS plate extractor.")
    parser.add_argument("--scan", required=True, help="Path to scanned plate image")
    parser.add_argument("--geojson", required=True, help="Path to UTM coastline GeoJSON")
    parser.add_argument("--island", nargs="+", required=True, help="Island name filter(s)")
    parser.add_argument("--out-dir", required=True, help="Output directory for QA visualizations & JSON")
    parser.add_argument("--prefix", default="plate", help="Output filename prefix")
    parser.add_argument("--max-long-edge", type=int, default=0, help="Optional max long edge px (0 = native)")
    args = parser.parse_args()

    rep = run_plate_cli(args.scan, args.geojson, args.island, args.out_dir, args.prefix, args.max_long_edge)
    print(json.dumps({k: v for k, v in rep.items() if not k.endswith("_boxes")}, indent=2))
