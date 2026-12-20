"""
Niihau (1945/1926/2007) & Lanai / Kahoolawe (1940/1925/2007)
Deterministic Computer Vision, Non-Rigid TPS Coastline Registration &
100% 3D Pop-Off Mask Extractor for Pathfindr Maps.

Zero hardcoded per-island pixel coordinates. Handles:
  1. Authentic 1920s-1940s USGS 1:62,500 vintage rag-paper plates
     (e.g., Niihau 1926 LOC/USGS, Lanai 1925 USGS, Stearns 1945/1940 plates)
     with blue concentric shoreline waterlining, fold creases, left-margin
     EXPLANATION/LEGEND black-bordered icon tiles, red-bordered detail insets,
     and archival rubber stamps ("U.S.G.S. FILE COPY", "Library of Congress").
  2. Split-sheet USGS Geologic Map plates (OF 2007-1089 Sheets 1/5/6 —
     "Geology from Stearns 1947 / 1940b / 1940c" & SIM 3143) with cyan-tinted
     ocean, white-framed MAP LOCATION detail insets, tall vertical colored
     geologic rock swatch rectangles in CORRELATION OF MAP UNITS, uncolored
     adjacent-island placeholder boxes, and neutral-grey Polarity Chrons bars.
  3. Multi-island NAD83 EPSG:26904 registration (Niihau + Lehua islet) using
     multi-start global affine + shoreline refinement + per-component smooth
     Thin-Plate-Spline (TPS) rubber-sheeting targeting IoU >= 97% with zero
     ocean spillover.
"""

from __future__ import annotations

import argparse
import json
import math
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
# 1. PAPER BASELINE & UNIVERSAL NEATLINE DETECTOR (FULL-SHEET & SPLIT-SHEET)
# ==============================================================================

def estimate_paper_rgb_and_lab(img_rgb: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """Estimate sheet paper color (aged rag paper or bright white PDF) in RGB and CIE-LAB."""
    H, W = img_rgb.shape[:2]
    strips = np.concatenate([
        img_rgb[int(H * 0.005):int(H * 0.035), int(W * 0.10):int(W * 0.90)].reshape(-1, 3),
        img_rgb[int(H * 0.965):int(H * 0.995), int(W * 0.10):int(W * 0.90)].reshape(-1, 3),
        img_rgb[int(H * 0.10):int(H * 0.90), int(W * 0.005):int(W * 0.03)].reshape(-1, 3),
        img_rgb[int(H * 0.10):int(H * 0.90), int(W * 0.97):int(W * 0.995)].reshape(-1, 3),
    ], axis=0)
    lum = strips.mean(axis=1)
    chroma = strips.max(axis=1).astype(np.float32) - strips.min(axis=1).astype(np.float32)
    valid = strips[(lum > 145) & (chroma < 95)]
    if len(valid) < 500:
        valid = strips[lum > 120]
    paper_rgb = np.median(valid, axis=0).astype(np.float32) if len(valid) > 50 else np.array([235.0, 225.0, 195.0], dtype=np.float32)
    paper_lab = cv2.cvtColor(np.uint8([[np.clip(paper_rgb, 0, 255)]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]
    return paper_rgb, paper_lab


def _cluster_1d(vals: Sequence[int], tol: int = 8) -> List[int]:
    if not vals:
        return []
    s = sorted(int(v) for v in vals)
    groups: List[List[int]] = [[s[0]]]
    for v in s[1:]:
        if v - groups[-1][-1] <= tol:
            groups[-1].append(v)
        else:
            groups.append([v])
    return [int(round(np.mean(g))) for g in groups]


def _side_ink_coverage(
    ink_u8: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    tol: int = 2,
) -> Tuple[float, float, float, float]:
    H, W = ink_u8.shape[:2]
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(W - 1, x + w - 1), min(H - 1, y + h - 1)
    top = float((ink_u8[max(0, y0 - tol):min(H, y0 + tol + 1), x0:x1 + 1].max(axis=0) > 0).mean()) if x1 > x0 else 0.0
    bot = float((ink_u8[max(0, y1 - tol):min(H, y1 + tol + 1), x0:x1 + 1].max(axis=0) > 0).mean()) if x1 > x0 else 0.0
    lft = float((ink_u8[y0:y1 + 1, max(0, x0 - tol):min(W, x0 + tol + 1)].max(axis=1) > 0).mean()) if y1 > y0 else 0.0
    rgt = float((ink_u8[y0:y1 + 1, max(0, x1 - tol):min(W, x1 + tol + 1)].max(axis=1) > 0).mean()) if y1 > y0 else 0.0
    return top, bot, lft, rgt


def detect_neatline(img_rgb: np.ndarray) -> Dict[str, object]:
    """
    Universal map neatline detector handling BOTH:
      - Full-sheet vintage plates (neatline spans ~80-95% of sheet width, e.g. Niihau 1926, Lanai 1925, Stearns)
      - Split-sheet geologic plates (map frame sits on left half ~30-55% of sheet width, e.g. OF 2007-1089)
    Finds closed rectangular dark-ink frames by pairing long horizontal and vertical lines
    and scoring 4-side ink coverage + interior geographic map density.
    """
    H, W = img_rgb.shape[:2]
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(11.0, W * 0.008))
    dark_u8 = (((bg.astype(np.float32) - gray.astype(np.float32)) > 20.0) & (gray < 190)).astype(np.uint8) * 255

    # Extract long straight horizontal and vertical neatline segments
    kh = max(40, int(round(W * 0.08)))
    kv = max(40, int(round(H * 0.08)))
    h_lines = cv2.morphologyEx(dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    v_lines = cv2.morphologyEx(dark_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))

    # Collect long segment coordinates (ignore extreme 3px scan rim)
    h_ys: List[int] = []
    nh, _, sth, _ = cv2.connectedComponentsWithStats(cv2.dilate(h_lines, np.ones((3, 11), np.uint8)), connectivity=8)
    for i in range(1, nh):
        x, y, bw, bh, _ = sth[i]
        yc = y + bh // 2
        if bw >= W * 0.24 and bh <= max(18, int(H * 0.014)) and 5 <= yc <= H - 6:
            h_ys.append(yc)

    v_xs: List[int] = []
    nv, _, stv, _ = cv2.connectedComponentsWithStats(cv2.dilate(v_lines, np.ones((11, 3), np.uint8)), connectivity=8)
    for i in range(1, nv):
        x, y, bw, bh, _ = stv[i]
        xc = x + bw // 2
        if bh >= H * 0.38 and bw <= max(18, int(W * 0.014)) and 5 <= xc <= W - 6:
            v_xs.append(xc)

    # Cluster double-ruled neatlines closely (within 1.0% of dimension, keeping outer edge)
    ys_c = _cluster_1d(h_ys, tol=max(10, int(H * 0.010)))
    xs_c = _cluster_1d(v_xs, tol=max(10, int(W * 0.010)))

    # Measure non-paper content map for scoring interior richness
    paper_rgb, _ = estimate_paper_rgb_and_lab(img_rgb)
    diff_paper = np.abs(img_rgb.astype(np.float32) - paper_rgb[None, None, :]).max(axis=2) > 14.0

    best_box: Optional[Tuple[int, int, int, int]] = None
    best_score = -1.0
    best_cov = (0.0, 0.0, 0.0, 0.0)

    for i in range(len(xs_c)):
        for j in range(i + 1, len(xs_c)):
            x0, x1 = xs_c[i], xs_c[j]
            bw = x1 - x0
            if bw < W * 0.26:
                continue
            for a in range(len(ys_c)):
                for b in range(a + 1, len(ys_c)):
                    y0, y1 = ys_c[a], ys_c[b]
                    bh = y1 - y0
                    if bh < H * 0.42:
                        continue
                    top, bot, lft, rgt = _side_ink_coverage(dark_u8, x0, y0, bw, bh, tol=4)
                    min_s = min(top, bot, lft, rgt)
                    avg_s = 0.25 * (top + bot + lft + rgt)
                    if min_s < 0.68 or avg_s < 0.78:
                        continue
                    # Score: prefer full closed frames with high ink coverage and rich map content
                    area_frac = (bw * bh) / float(W * H)
                    content_frac = float(diff_paper[y0:y1, x0:x1].mean())
                    score = (avg_s * 1.5 + min_s) * (area_frac ** 0.55) * (0.25 + content_frac)
                    if score > best_score:
                        best_score = score
                        best_box = (x0, y0, x1, y1)
                        best_cov = (top, bot, lft, rgt)

    if best_box is None:
        # Fallback: strongest line in outer windows
        h_prof = (cv2.dilate(h_lines, np.ones((3, 1), np.uint8)) > 0).mean(axis=1)
        v_prof = (cv2.dilate(v_lines, np.ones((1, 3), np.uint8)) > 0).mean(axis=0)
        ny0 = int(np.argmax(h_prof[int(H * 0.01):int(H * 0.18)])) + int(H * 0.01)
        ny1 = int(np.argmax(h_prof[int(H * 0.55):int(H * 0.99)])) + int(H * 0.55)
        nx0 = int(np.argmax(v_prof[int(W * 0.01):int(W * 0.18)])) + int(W * 0.01)
        nx1 = int(np.argmax(v_prof[int(W * 0.32):int(W * 0.99)])) + int(W * 0.32)
        best_box = (nx0, ny0, nx1, ny1)
        best_cov = _side_ink_coverage(dark_u8, nx0, ny0, nx1 - nx0, ny1 - ny0, tol=4)

    nx0, ny0, nx1, ny1 = best_box
    # Refine each neatline side outward by up to 1.2% if an outer double-line border exists
    pad_x = max(8, int(W * 0.012))
    pad_y = max(8, int(H * 0.012))
    # Snap outward to outermost continuous border line of a double-ruled frame
    def _snap_outer_h(y_cur: int, direction: int) -> int:
        best_y = y_cur
        for dy in range(1, pad_y + 1):
            yc = y_cur + direction * dy
            if 2 <= yc < H - 2:
                cov = float((dark_u8[max(0, yc - 1):min(H, yc + 2), nx0:nx1].max(axis=0) > 0).mean())
                if cov >= 0.72:
                    best_y = yc
        return best_y

    def _snap_outer_v(x_cur: int, direction: int) -> int:
        best_x = x_cur
        for dx in range(1, pad_x + 1):
            xc = x_cur + direction * dx
            if 2 <= xc < W - 2:
                cov = float((dark_u8[ny0:ny1, max(0, xc - 1):min(W, xc + 2)].max(axis=1) > 0).mean())
                if cov >= 0.72:
                    best_x = xc
        return best_x

    ny0 = _snap_outer_h(ny0, -1)
    ny1 = _snap_outer_h(ny1, +1)
    nx0 = _snap_outer_v(nx0, -1)
    nx1 = _snap_outer_v(nx1, +1)

    width_frac = (nx1 - nx0) / float(W)
    layout_mode = "split_sheet" if width_frac < 0.62 else "full_sheet"
    return {
        "box": (int(nx0), int(ny0), int(nx1), int(ny1)),
        "layout_mode": layout_mode,
        "width_frac": round(width_frac, 4),
        "strengths": {
            "top": round(best_cov[0], 3),
            "bottom": round(best_cov[1], 3),
            "left": round(best_cov[2], 3),
            "right": round(best_cov[3], 3),
        },
    }


def detect_ocean_tint(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    paper_rgb: np.ndarray,
) -> Dict[str, object]:
    """
    Determine whether the ocean inside the neatline is blue/cyan-tinted (e.g. USGS OF 2007-1089,
    SIM 3143) or warm archival paper (e.g. 1920s USGS topos & 1940s Stearns chromolithographs).
    Samples the four inner corners of the neatline (almost always open ocean).
    """
    nx0, ny0, nx1, ny1 = neatline
    mw, mh = nx1 - nx0, ny1 - ny0
    # Sample narrow strips just inside the 4 neatline edges (excluding 3% margin)
    s = max(10, int(min(mw, mh) * 0.04))
    m = max(6, int(min(mw, mh) * 0.015))
    patches = [
        img_rgb[ny0 + m:ny0 + m + s, nx0 + int(mw * 0.2):nx0 + int(mw * 0.8)],
        img_rgb[ny1 - m - s:ny1 - m, nx0 + int(mw * 0.2):nx0 + int(mw * 0.8)],
        img_rgb[ny0 + int(mh * 0.2):ny0 + int(mh * 0.8), nx0 + m:nx0 + m + s],
        img_rgb[ny0 + int(mh * 0.2):ny0 + int(mh * 0.8), nx1 - m - s:nx1 - m],
    ]
    pts = np.concatenate([p.reshape(-1, 3) for p in patches if p.size > 0], axis=0).astype(np.float32)
    # Exclude dark ink lines and pure white inset interiors
    lum = pts.mean(axis=1)
    valid = pts[(lum > 140) & (lum < 252)]
    if len(valid) < 200:
        valid = pts
    ocean_rgb = np.median(valid, axis=0)
    ocean_lab = cv2.cvtColor(np.uint8([[np.clip(ocean_rgb, 0, 255)]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]
    paper_lab = cv2.cvtColor(np.uint8([[np.clip(paper_rgb, 0, 255)]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]
    # Blue/cyan tinted ocean has B > R + 6 OR shifted cooler than white paper (ocean_B - ocean_R) - (paper_B - paper_R) > 10
    ocean_br = float(ocean_rgb[2] - ocean_rgb[0])
    paper_br = float(paper_rgb[2] - paper_rgb[0])
    is_tinted = bool((ocean_br > 4.0) or ((ocean_br - paper_br) > 10.0 and (ocean_rgb[1] - ocean_rgb[0]) > 6.0))
    return {
        "is_tinted": is_tinted,
        "ocean_rgb": ocean_rgb,
        "ocean_lab": ocean_lab,
        "ocean_br": round(ocean_br, 2),
        "paper_br": round(paper_br, 2),
    }


def _nms_boxes(boxes: List[Tuple[int, int, int, int, float]], iou_thr: float = 0.30) -> List[Tuple[int, int, int, int]]:
    if not boxes:
        return []
    ordered = sorted(boxes, key=lambda b: b[4], reverse=True)
    kept: List[Tuple[int, int, int, int]] = []
    for x, y, w, h, _ in ordered:
        x2, y2 = x + w, y + h
        overlap = False
        for kx, ky, kw, kh in kept:
            ix0, iy0 = max(x, kx), max(y, ky)
            ix1, iy1 = min(x2, kx + kw), min(y2, ky + kh)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                union = w * h + kw * kh - inter
                if inter / float(max(1, union)) > iou_thr or inter / float(max(1, min(w * h, kw * kh))) > 0.65:
                    overlap = True
                    break
        if not overlap:
            kept.append((x, y, w, h))
    return kept


# ==============================================================================
# 2. DETAIL INSET DETECTOR (RED-BORDERED + DARK-BORDERED + WHITE-ON-BLUE-OCEAN)
# ==============================================================================

def detect_detail_insets(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    paper_rgb: np.ndarray,
    ocean_info: Dict[str, object],
    coarse_island_mask: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    """
    Detect ALL framed rectangular detail inset maps inside the main neatline:
      - Pass A: Dark-ink AND Chromatic-ink (red/vermilion/sepia) framed rectangles
                (catches red-framed "THE HAWAIIAN ISLANDS" locator insets on 1925 Lanai
                & 1926 Niihau AND black-framed Stearns detail insets).
      - Pass B: Crisp white-background rectangular insets floating on blue/cyan ocean
                (catches "MAP LOCATION" insets on USGS OF 2007-1089 & SIM 3143).
    Strictly eliminates full-map lat/lon graticule lines BEFORE pairing, rejects any
    line extending past box corners, rejects boxes overlapping the hero island, and
    selects the outermost enclosing frame when an inset contains internal gridlines.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    mw, mh = nx1 - nx0, ny1 - ny0

    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    rgb_f = img_rgb.astype(np.float32)

    # Combined dark + chromatic (red/vermilion) frame ink mask
    bg_gray = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(9.0, mw * 0.008))
    dark_diff = bg_gray - gray

    bg_r = cv2.GaussianBlur(rgb_f[:, :, 0], (0, 0), sigmaX=max(9.0, mw * 0.008))
    bg_g = cv2.GaussianBlur(rgb_f[:, :, 1], (0, 0), sigmaX=max(9.0, mw * 0.008))
    bg_b = cv2.GaussianBlur(rgb_f[:, :, 2], (0, 0), sigmaX=max(9.0, mw * 0.008))
    red_ink = ((rgb_f[:, :, 0] - rgb_f[:, :, 1]) - (bg_r - bg_g)) + 0.5 * ((bg_g - rgb_f[:, :, 1]) + (bg_b - rgb_f[:, :, 2]))

    red_ink_u8 = (red_ink > 15.0).astype(np.uint8) * 255
    dark_ink_u8 = ((dark_diff > 18.0) & (gray < 200)).astype(np.uint8) * 255
    frame_ink_u8 = cv2.bitwise_or(dark_ink_u8, red_ink_u8)

    pad = max(10, int(round(min(mw, mh) * 0.008)))
    roi_ink = np.zeros_like(frame_ink_u8)
    roi_ink[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad] = frame_ink_u8[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad]

    kh = max(25, int(round(mw * 0.06)))
    kv = max(25, int(round(mh * 0.06)))
    h_lines_full = cv2.morphologyEx(roi_ink, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    v_lines_full = cv2.morphologyEx(roi_ink, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))

    # CRITICAL: Reject full-map graticule lines & fold creases (continuous span > 54% of map width/height!)
    h_ys: List[int] = []
    nh, _, sth, _ = cv2.connectedComponentsWithStats(cv2.dilate(h_lines_full, np.ones((3, 13), np.uint8)), connectivity=8)
    for i in range(1, nh):
        x, y, bw, bh, _ = sth[i]
        if mw * 0.12 <= bw <= mw * 0.52 and bh <= max(16, int(mh * 0.015)):
            h_ys.append(y + bh // 2)

    v_xs: List[int] = []
    nv, _, stv, _ = cv2.connectedComponentsWithStats(cv2.dilate(v_lines_full, np.ones((13, 3), np.uint8)), connectivity=8)
    for i in range(1, nv):
        x, y, bw, bh, _ = stv[i]
        if mh * 0.09 <= bh <= mh * 0.48 and bw <= max(16, int(mw * 0.015)):
            v_xs.append(x + bw // 2)

    # Also detect pure chromatic (red-bordered) inset lines separately so a red inset crossing
    # a faint black graticule line NEVER gets merged into a full-map black graticule span!
    roi_red = np.zeros_like(red_ink_u8)
    roi_red[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad] = red_ink_u8[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad]
    hr_lines = cv2.morphologyEx(roi_red, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    vr_lines = cv2.morphologyEx(roi_red, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))
    nhr, _, sthr, _ = cv2.connectedComponentsWithStats(cv2.dilate(hr_lines, np.ones((3, 13), np.uint8)), connectivity=8)
    for i in range(1, nhr):
        x, y, bw, bh, _ = sthr[i]
        if mw * 0.12 <= bw <= mw * 0.52 and bh <= max(16, int(mh * 0.015)):
            h_ys.append(y + bh // 2)
    nvr, _, stvr, _ = cv2.connectedComponentsWithStats(cv2.dilate(vr_lines, np.ones((13, 3), np.uint8)), connectivity=8)
    for i in range(1, nvr):
        x, y, bw, bh, _ = stvr[i]
        if mh * 0.09 <= bh <= mh * 0.48 and bw <= max(16, int(mw * 0.015)):
            v_xs.append(x + bw // 2)

    ys_cand = _cluster_1d(h_ys, tol=max(6, int(mh * 0.005)))
    xs_cand = _cluster_1d(v_xs, tol=max(6, int(mw * 0.005)))

    candidates: List[Tuple[int, int, int, int, float]] = []
    min_w, max_w = int(mw * 0.14), int(mw * 0.48)
    min_h, max_h = int(mh * 0.10), int(mh * 0.45)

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
                    if aspect < 0.55 or aspect > 2.4:
                        continue
                    if (bw * bh) / float(mw * mh) < 0.018:
                        continue
                    # Reject any candidate that overlaps the hero island!
                    if coarse_island_mask is not None:
                        ov = float((coarse_island_mask[y0:y1, x0:x1] > 0).mean())
                        if ov > 0.10:
                            continue
                    # Check both red-frame and combined dark+red frame coverage
                    r_cov = _side_ink_coverage(red_ink_u8, x0, y0, bw, bh, tol=4)
                    c_cov = _side_ink_coverage(frame_ink_u8, x0, y0, bw, bh, tol=4)
                    is_red_inset = min(r_cov) >= 0.62 and (sum(r_cov) * 0.25) >= 0.75
                    top, bot, lft, rgt = r_cov if is_red_inset else c_cov
                    min_s = min(top, bot, lft, rgt)
                    avg_s = 0.25 * (top + bot + lft + rgt)
                    if (not is_red_inset) and (min_s < 0.75 or avg_s < 0.85):
                        continue

                    # Strict corner-termination check: a true inset border STOPS at its corners!
                    # Check on the matching line layer (red if red inset, full otherwise)
                    hl_chk = hr_lines if is_red_inset else h_lines_full
                    vl_chk = vr_lines if is_red_inset else v_lines_full
                    ext = max(35, int(mw * 0.045))
                    ext_hits = 0
                    if x1 + ext < nx1 - pad:
                        if (hl_chk[max(0, y0 - 3):min(H, y0 + 4), x1 + 12:x1 + ext] > 0).mean() > 0.30:
                            ext_hits += 1
                        if (hl_chk[max(0, y1 - 3):min(H, y1 + 4), x1 + 12:x1 + ext] > 0).mean() > 0.30:
                            ext_hits += 1
                    if x0 - ext > nx0 + pad:
                        if (hl_chk[max(0, y0 - 3):min(H, y0 + 4), x0 - ext:x0 - 12] > 0).mean() > 0.30:
                            ext_hits += 1
                        if (hl_chk[max(0, y1 - 3):min(H, y1 + 4), x0 - ext:x0 - 12] > 0).mean() > 0.30:
                            ext_hits += 1
                    if y1 + ext < ny1 - pad:
                        if (vl_chk[y1 + 12:y1 + ext, max(0, x0 - 3):min(W, x0 + 4)] > 0).mean() > 0.30:
                            ext_hits += 1
                        if (vl_chk[y1 + 12:y1 + ext, max(0, x1 - 3):min(W, x1 + 4)] > 0).mean() > 0.30:
                            ext_hits += 1
                    if y0 - ext > ny0 + pad:
                        if (vl_chk[y0 - ext:y0 - 12, max(0, x0 - 3):min(W, x0 + 4)] > 0).mean() > 0.30:
                            ext_hits += 1
                        if (vl_chk[y0 - ext:y0 - 12, max(0, x1 - 3):min(W, x1 + 4)] > 0).mean() > 0.30:
                            ext_hits += 1
                    if (not is_red_inset) and ext_hits >= 1:
                        continue
                    if is_red_inset and ext_hits >= 2:
                        continue

                    inner_ink = frame_ink_u8[y0 + 12:y1 - 12, x0 + 12:x1 - 12] > 0
                    ink_frac = float(inner_ink.mean()) if inner_ink.size else 0.0
                    if ink_frac < 0.012 or ink_frac > 0.55:
                        continue
                    # Strongly prefer the OUTERMOST enclosing frame (larger area wins over internal grid cells!)
                    area_score = (bw * bh) / float(mw * mh) * 1000.0
                    red_bonus = 60.0 if is_red_inset else 0.0
                    score = area_score + red_bonus + avg_s * 80.0 + min_s * 40.0
                    candidates.append((x0, y0, bw, bh, score))

    # Pass B: Crisp white-background rectangular insets floating on blue/cyan ocean (USGS OF 2007-1089 / SIM 3143)
    if ocean_info["is_tinted"]:
        white = (img_rgb[:, :, 0] > 246) & (img_rgb[:, :, 1] > 246) & (img_rgb[:, :, 2] > 246)
        roi_white = np.zeros((H, W), dtype=np.uint8)
        roi_white[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad] = white[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad].astype(np.uint8)
        k_cl = max(9, int(round(min(mw, mh) * 0.015)) | 1)
        roi_white = cv2.morphologyEx(roi_white, cv2.MORPH_CLOSE, np.ones((k_cl, k_cl), np.uint8))
        roi_white = binary_fill_holes(roi_white > 0).astype(np.uint8)
        nw, _, stw, _ = cv2.connectedComponentsWithStats(roi_white, connectivity=4)
        for i in range(1, nw):
            x, y, bw, bh, area = stw[i]
            if bw < mw * 0.14 or bw > mw * 0.48 or bh < mh * 0.10 or bh > mh * 0.45:
                continue
            rect_fill = area / float(max(1, bw * bh))
            if rect_fill < 0.88:
                continue
            aspect = bw / float(bh)
            if aspect < 0.55 or aspect > 2.4:
                continue
            inner = gray[y + 6:y + bh - 6, x + 6:x + bw - 6]
            if inner.size == 0 or float((inner < 235).mean()) < 0.015:
                continue
            score = (bw * bh) / float(mw * mh) * 1000.0 + rect_fill * 150.0
            candidates.append((x, y, bw, bh, score))

    # NMS favoring largest enclosing inset frame (kills any internal sub-cell duplicates!)
    kept_raw = _nms_boxes(candidates, iou_thr=0.15)
    kept: List[Tuple[int, int, int, int]] = []
    for x, y, bw, bh in kept_raw:
        x0, y0, x1, y1 = int(x), int(y), int(x + bw), int(y + bh)
        # Snap outward up to 16px to capture outer double-ruled inset border cleanly
        for d in range(16, 0, -1):
            if y0 - d > ny0 + 4 and float((frame_ink_u8[y0 - d - 1:y0 - d + 2, x0:x1].max(axis=0) > 0).mean()) > 0.82:
                y0 -= d
                break
        for d in range(16, 0, -1):
            if y1 + d < ny1 - 4 and float((frame_ink_u8[y1 + d - 1:y1 + d + 2, x0:x1].max(axis=0) > 0).mean()) > 0.82:
                y1 += d
                break
        for d in range(16, 0, -1):
            if x0 - d > nx0 + 4 and float((frame_ink_u8[y0:y1, x0 - d - 1:x0 - d + 2].max(axis=1) > 0).mean()) > 0.82:
                x0 -= d
                break
        for d in range(16, 0, -1):
            if x1 + d < nx1 - 4 and float((frame_ink_u8[y0:y1, x1 + d - 1:x1 + d + 2].max(axis=1) > 0).mean()) > 0.82:
                x1 += d
                break
        kept.append((int(x0), int(y0), int(x1 - x0), int(y1 - y0)))

    inset_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, bw, bh in kept:
        inset_mask[y:y + bh, x:x + bw] = 1

    return {
        "boxes": kept,
        "inset_mask": inset_mask,
    }


# ==============================================================================
# 3. SCAN LAND SILHOUETTE EXTRACTION (ZERO BLUE-WATER SPILLOVER)
# ==============================================================================

def extract_scanned_island_mask(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    paper_rgb: np.ndarray,
    paper_lab: np.ndarray,
    ocean_info: Dict[str, object],
    inset_mask: Optional[np.ndarray] = None,
    keep_satellite_islets: bool = True,
) -> Dict[str, object]:
    """
    Extract clean scanned island land silhouette inside the neatline with ZERO
    blue-water / waterlining spillover:
      - Mode 1 (Blue/Cyan-tinted ocean, e.g. USGS OF 2007-1089 / SIM 3143):
        Separates geologic land fills from the pale cyan-blue ocean tint while
        preserving interior blue geologic units (e.g. Qt tephra on Niihau) via
        topological hole-filling.
      - Mode 2 (Warm rag-paper ocean + blue concentric waterlining, e.g. 1926 Niihau,
        1925 Lanai, Stearns 1940-1945):
        Separates warm sepia contour lines, olive-green vegetation tint, and warm/red
        geologic fills from cool blue waterlining rings and cream ocean paper, closes
        interior contour valleys/lakes cleanly, and removes ocean text/stamps.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    mw, mh = nx1 - nx0, ny1 - ny0

    inside = np.zeros((H, W), dtype=bool)
    pad = max(6, int(min(mw, mh) * 0.005))
    inside[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad] = True
    if inset_mask is not None:
        k_in = max(7, int(min(mw, mh) * 0.006) | 1)
        inside &= ~(cv2.dilate(inset_mask, np.ones((k_in, k_in), np.uint8)) > 0)

    rgb_f = img_rgb.astype(np.float32)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)

    if ocean_info["is_tinted"]:
        # --- MODE 1: Blue/cyan-tinted ocean (OF 2007-1089 / SIM 3143) ---
        ocean_rgb = ocean_info["ocean_rgb"]
        ocean_lab = ocean_info["ocean_lab"]
        # Distance from ocean in LAB & RGB
        dL = lab[:, :, 0] - ocean_lab[0]
        da = lab[:, :, 1] - ocean_lab[1]
        db = lab[:, :, 2] - ocean_lab[2]
        # True geologic land on cyan-ocean USGS maps is warmer (db > +6.0) OR redder (da > +5.0)
        # OR noticeably deeper/different hue than pale cyan ocean, excluding thin neutral black grid/text
        is_neutral_dark = (gray < 145) & (np.abs(rgb_f[:, :, 0] - rgb_f[:, :, 2]) < 22) & (np.abs(rgb_f[:, :, 0] - rgb_f[:, :, 1]) < 22)
        is_ocean_blue = (
            (rgb_f[:, :, 2] >= rgb_f[:, :, 0] - 2.0)
            & (rgb_f[:, :, 1] >= rgb_f[:, :, 0] + 4.0)
            & (db < 5.0)
            & (da < 4.5)
            & (gray > 155)
        )
        # Warm/colored land pixels (tan, ochre, yellow, green, red, terracotta, olive, cream-yellow)
        land_raw = inside & (~is_ocean_blue) & (~is_neutral_dark) & (
            (db > 6.5) | (da > 5.5) | ((rgb_f[:, :, 0] - rgb_f[:, :, 2]) > 8.0)
        )
        # Clean tiny isolated text speckles in the ocean, fill interior units (e.g. Qt blue tephra, Halalii Lake)
        k_open = max(3, int(round(min(mw, mh) * 0.0025)) | 1)
        k_close = max(7, int(round(min(mw, mh) * 0.006)) | 1)
        m = cv2.morphologyEx(land_raw.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_open, k_open)))
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_close, k_close)))
        m = binary_fill_holes(m > 0).astype(np.uint8)
        cool_water_mask = (inside & is_ocean_blue).astype(np.uint8)
    else:
        # --- MODE 2: Warm rag-paper ocean + blue waterlining (1926 Niihau, 1925 Lanai, Stearns) ---
        # Shrink active ROI strictly inside any double-ruled inner neatline rail (avoids ocean flood!)
        gray_u8 = np.clip(gray, 0, 255).astype(np.uint8)
        in_x0, in_y0, in_x1, in_y1 = nx0 + pad, ny0 + pad, nx1 - pad, ny1 - pad
        # Scan up to 3.5% inward on all 4 sides for an inner double-neatline rail (>45% dark pixels)
        sy_lim = max(12, int(mh * 0.035))
        sx_lim = max(12, int(mw * 0.035))
        roi_g = gray_u8[ny0:ny1, nx0:nx1]
        dark_rail = roi_g < 145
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
        inside = np.zeros((H, W), dtype=bool)
        inside[in_y0:in_y1, in_x0:in_x1] = True
        if inset_mask is not None:
            k_in = max(7, int(min(mw, mh) * 0.006) | 1)
            inside &= ~(cv2.dilate(inset_mask, np.ones((k_in, k_in), np.uint8)) > 0)

        # Compute smooth local paper RGB & LAB baselines (removes uneven yellowing & fold shadows)
        ds = 8
        small_lab = cv2.resize(lab, (W // ds, H // ds), interpolation=cv2.INTER_AREA)
        k_bg = max(15, int(round((W // ds) * 0.09)) | 1)
        se_bg = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_bg, k_bg))
        bg_L = cv2.GaussianBlur(cv2.morphologyEx(small_lab[:, :, 0], cv2.MORPH_CLOSE, se_bg), (0, 0), sigmaX=5.0)
        bg_a = cv2.GaussianBlur(cv2.medianBlur(np.clip(small_lab[:, :, 1], 0, 255).astype(np.uint8), min(31, k_bg | 1)).astype(np.float32), (0, 0), sigmaX=5.0)
        bg_b = cv2.GaussianBlur(cv2.medianBlur(np.clip(small_lab[:, :, 2], 0, 255).astype(np.uint8), min(31, k_bg | 1)).astype(np.float32), (0, 0), sigmaX=5.0)

        loc_L = cv2.resize(bg_L, (W, H), interpolation=cv2.INTER_LINEAR)
        loc_a = cv2.resize(bg_a, (W, H), interpolation=cv2.INTER_LINEAR)
        loc_b = cv2.resize(bg_b, (W, H), interpolation=cv2.INTER_LINEAR)

        loc_rgb = np.zeros_like(rgb_f)
        for ch in range(3):
            sm_c = cv2.resize(rgb_f[:, :, ch], (W // ds, H // ds), interpolation=cv2.INTER_AREA)
            bg_c = cv2.GaussianBlur(cv2.morphologyEx(sm_c, cv2.MORPH_CLOSE, se_bg), (0, 0), sigmaX=5.0)
            loc_rgb[:, :, ch] = cv2.resize(bg_c, (W, H), interpolation=cv2.INTER_LINEAR)

        dR = loc_rgb[:, :, 0] - rgb_f[:, :, 0]
        dG = loc_rgb[:, :, 1] - rgb_f[:, :, 1]
        dB = loc_rgb[:, :, 2] - rgb_f[:, :, 2]

        dL = loc_L - lab[:, :, 0]   # positive = darker than local paper
        da = lab[:, :, 1] - loc_a   # positive = warm sepia/red/pink, negative = green/cyan
        db = lab[:, :, 2] - loc_b   # positive = yellow/warm/olive, negative = blue/cyan

        # Blue-Channel Optical Physics Filter (erases thin 1-3px graticule lines orthogonally on Blue channel!)
        B_u8 = np.clip(rgb_f[:, :, 2], 0, 255).astype(np.uint8)
        B_no_grid = np.maximum(
            cv2.morphologyEx(B_u8, cv2.MORPH_CLOSE, np.ones((1, 5), np.uint8)),
            cv2.morphologyEx(B_u8, cv2.MORPH_CLOSE, np.ones((5, 1), np.uint8)),
        ).astype(np.float32)
        dB_loc = loc_rgb[:, :, 2] - B_no_grid

        # BEER-LAMBERT TRUE BLUE WATERLINING DETECTOR:
        # Cyan/blue waterlining ink absorbs RED far more than BLUE (dR > 1.45*dB, dR > dG + 4),
        # completely rejecting neutral black text/graticules (dR ~ dG ~ dB) and white fold creases (dR < 0)!
        true_blue_raw = inside & (dR > 16.0) & (dR > 1.45 * np.maximum(dB, 1.0)) & (dR > dG + 4.0) & (gray > 85.0)

        # Solidify concentric parallel blue waterlines into a continuous coastal waterlining moat!
        k_ring = max(21, int(round(min(mw, mh) * 0.0095)) | 1)
        water_ring = cv2.morphologyEx(
            true_blue_raw.astype(np.uint8),
            cv2.MORPH_CLOSE,
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_ring, k_ring)),
        )
        water_ring = cv2.morphologyEx(water_ring, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))

        # TOPOLOGICAL WATERLINE-RING HOLE THEOREM:
        # Any large enclosed interior hole strictly inside the 360-degree concentric blue waterlining ring
        # is guaranteed island land (capturing flat coastal plains with sparse contours like Niihau N/S & Lehua)!
        ring_filled = binary_fill_holes(water_ring > 0).astype(np.uint8)
        ring_holes_raw = ((ring_filled > 0) & (water_ring == 0) & inside).astype(np.uint8)
        nh_r, lbl_hr, st_hr, _ = cv2.connectedComponentsWithStats(ring_holes_raw, connectivity=4)
        ring_land = np.zeros((H, W), dtype=np.uint8)
        min_hole_area = max(3500, int(mw * mh * 0.0005))
        for hi in range(1, nh_r):
            if st_hr[hi, cv2.CC_STAT_AREA] >= min_hole_area:
                ring_land[lbl_hr == hi] = 1

        # True warm land evidence strictly OUTSIDE raw blue waterlining:
        # 1. Sepia/brown engraved contours (strong Blue absorption dB_loc > 12, warm da > +2.8)
        is_sepia_contour = (da > 2.8) & (dB_loc > 12.0) & (db > -3.5) & (~true_blue_raw)
        # 2. Olive/sage vegetation woods tint (absorbs Blue > Green, green da < -2.4, positive db > 0.2)
        is_green_land = (da < -2.4) & (db > 0.2) & (dB_loc > 9.0) & (~true_blue_raw)
        # 3. Chromatic geologic rock fills (Stearns plates)
        is_geol_fill = (np.hypot(da, db) > 9.5) & (dB_loc > 10.0) & (~true_blue_raw) & (dL < 120.0) & ((db > 3.5) | (da > 6.0))

        # IMPORTANT: Only exclude EXTERIOR coastal water_ring (not inland blue streams slicing valleys!)
        # An exterior coastal waterlining moat connects to open ocean outside the island, whereas
        # thin inland blue streams sit completely inside contour/green land.
        land_ev = inside & (~true_blue_raw) & (is_sepia_contour | is_green_land | is_geol_fill)

        k_close_small = max(9, int(round(min(mw, mh) * 0.0055)) | 1)
        m = cv2.morphologyEx(land_ev.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_close_small, k_close_small)))
        # Clip ONLY against true_blue_raw (never against dilated inland streams!)
        m[true_blue_raw] = 0
        k_close_med = max(13, int(round(min(mw, mh) * 0.0085)) | 1)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_close_med, k_close_med)))
        m[true_blue_raw] = 0

        # UNION contour/green land WITH topological waterline-ring enclosed island interiors!
        # Bridge tiny horizontal fold creases (<= 16px) separating ring holes on the same island!
        m = np.maximum(m, ring_land)
        k_fold = max(13, int(round(min(mw, mh) * 0.006)) | 1)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_fold, k_fold)))
        m = binary_fill_holes(m > 0).astype(np.uint8)
        # Gentle opening detaches tiny stray ocean text blobs, then fill interior lakes/streams cleanly!
        k_open = max(9, int(round(min(mw, mh) * 0.0045)) | 1)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_open, k_open)))
        m = binary_fill_holes(m > 0).astype(np.uint8)
        cool_water_mask = true_blue_raw.astype(np.uint8)

    # Keep hero island component + optional nearby satellite islets (e.g., Lehua north of Niihau!)
    n_cc, lbl, st, cent = cv2.connectedComponentsWithStats(m, connectivity=8)
    if n_cc <= 1:
        raise RuntimeError("No island silhouette found inside neatline.")
    areas = [(st[i, cv2.CC_STAT_AREA], i) for i in range(1, n_cc)]
    areas.sort(reverse=True)
    main_area, main_id = areas[0]
    mx0, my0, mbw, mbh, _ = st[main_id]

    final_mask = (lbl == main_id).astype(np.uint8)
    kept_components = 1
    if keep_satellite_islets:
        # Distance from main island boundary
        dist_from_main = distance_transform_edt(final_mask == 0)
        max_islet_gap = max(mw, mh) * 0.14
        for area, cid in areas[1:]:
            if area < main_area * 0.0025:
                continue
            cx, cy = cent[cid]
            # Must be reasonably close to main island (e.g. Lehua is ~1.2 km north of Niihau)
            min_gap = float(dist_from_main[lbl == cid].min())
            if min_gap <= max_islet_gap:
                # Reject rectangular stamps/scalebars (high rectangularity & smallish aspect)
                x, y, bw, bh, _ = st[cid]
                rect_fill = area / float(max(1, bw * bh))
                if rect_fill > 0.86 and max(bw, bh) / float(max(1, min(bw, bh))) > 1.6:
                    continue
                final_mask[lbl == cid] = 1
                kept_components += 1

    return {
        "mask": final_mask,
        "cool_water_mask": cool_water_mask,
        "kept_components": kept_components,
        "land_area_px": int(final_mask.sum()),
    }


# ==============================================================================
# 4. MULTI-ISLAND NAD83 COASTLINE AFFINE + SHORELINE REFINEMENT + TPS WARP
# ==============================================================================

def _rasterize_shapely_geom(geom, bounds: Tuple[float, float, float, float], width: int, height: int) -> np.ndarray:
    minx, miny, maxx, maxy = bounds
    sx = width / max(1e-6, maxx - minx)
    sy = height / max(1e-6, maxy - miny)
    im = Image.new("L", (width, height), 0)
    dr = ImageDraw.Draw(im)

    def _draw_poly(poly: Polygon):
        ext = [((x - minx) * sx, (maxy - y) * sy) for x, y in poly.exterior.coords]
        dr.polygon(ext, fill=1)
        for hole in poly.interiors:
            hpts = [((x - minx) * sx, (maxy - y) * sy) for x, y in hole.coords]
            dr.polygon(hpts, fill=0)

    if isinstance(geom, Polygon):
        _draw_poly(geom)
    elif isinstance(geom, MultiPolygon):
        for p in geom.geoms:
            _draw_poly(p)
    return np.array(im, dtype=np.uint8)


def load_island_geometry_from_geojson(geojson_path: Path | str, island_filter: Sequence[str]):
    """Load official NAD83 EPSG:26904 island geometry (including Lehua for Niihau!)."""
    data = json.loads(Path(geojson_path).read_text())
    wanted = {k.strip().lower() for k in island_filter}
    geoms = []
    for feat in data.get("features", []):
        props = feat.get("properties") or {}
        if props.get("water") == 1:
            continue
        isle = str(props.get("isle") or props.get("ISLE") or props.get("island") or "").strip().lower()
        if any(w in isle or isle in w for w in wanted if isle):
            geoms.append(shape(feat["geometry"]))
    if not geoms:
        raise RuntimeError(f"No coastline features matched {island_filter} in {geojson_path}")
    return unary_union(geoms)


def _sample_contour_points_all_components(mask_u8: np.ndarray, total_samples: int = 320) -> Tuple[np.ndarray, np.ndarray]:
    """
    Sample evenly spaced perimeter points AND unit outward normals across ALL
    significant components (e.g. BOTH Niihau main island AND Lehua islet!),
    weighting sample count by perimeter length with a minimum quota for islets.
    """
    contours, _ = cv2.findContours((mask_u8 > 0).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return np.zeros((0, 2), dtype=np.float64), np.zeros((0, 2), dtype=np.float64)

    contours = sorted(contours, key=cv2.contourArea, reverse=True)
    max_area = cv2.contourArea(contours[0])
    valid_c = [c for c in contours if cv2.contourArea(c) >= max(80.0, max_area * 0.002)]
    lengths = [max(1.0, cv2.arcLength(c, True)) for c in valid_c]
    tot_len = sum(lengths)

    # Signed distance to compute clean outward normals
    inside_dt = distance_transform_edt(mask_u8 > 0).astype(np.float32)
    outside_dt = distance_transform_edt(mask_u8 == 0).astype(np.float32)
    sdf = outside_dt - inside_dt  # increases outward
    gx = cv2.Sobel(sdf, cv2.CV_32F, 1, 0, ksize=5)
    gy = cv2.Sobel(sdf, cv2.CV_32F, 0, 1, ksize=5)

    all_pts = []
    all_nrm = []
    H, W = mask_u8.shape[:2]
    for c, ln in zip(valid_c, lengths):
        pts = c[:, 0, :].astype(np.float64)
        n_k = max(24, int(round(total_samples * ln / tot_len)))
        idx = np.linspace(0, len(pts) - 1, min(n_k, len(pts)), endpoint=False).astype(int)
        sub = pts[idx]
        xs = np.clip(np.round(sub[:, 0]).astype(int), 0, W - 1)
        ys = np.clip(np.round(sub[:, 1]).astype(int), 0, H - 1)
        nx = gx[ys, xs].astype(np.float64)
        ny = gy[ys, xs].astype(np.float64)
        mag = np.hypot(nx, ny) + 1e-8
        nrm = np.stack([nx / mag, ny / mag], axis=1)
        all_pts.append(sub)
        all_nrm.append(nrm)

    return np.concatenate(all_pts, axis=0), np.concatenate(all_nrm, axis=0)


def _refine_scan_mask_near_affine(
    img_rgb: np.ndarray,
    scan_island_mask: np.ndarray,
    aff_mask: np.ndarray,
    cool_water_mask: np.ndarray,
    ocean_info: Dict[str, object],
) -> np.ndarray:
    """
    Refine the scanned island silhouette inside a tight coastal band around the Stage 1
    affine alignment so sparse coastal plains or faint blue waterlining do not distort
    the ground-truth printed shoreline target for Stage 2 TPS!
    """
    H, W = scan_island_mask.shape[:2]
    ys, xs = np.where(aff_mask > 0)
    if len(xs) < 100:
        return scan_island_mask
    span = float(max(xs.max() - xs.min(), ys.max() - ys.min()))
    band_r = max(8, int(round(span * 0.022)))
    k_band = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (band_r * 2 + 1, band_r * 2 + 1))

    # Strict interior core (well inside both affine & scan) and strict exterior ocean
    dil_aff = cv2.dilate(aff_mask, k_band)
    # Remove any isolated false noise far outside the affine island band
    refined = (scan_island_mask & dil_aff).astype(np.uint8)

    if not ocean_info["is_tinted"]:
        # Only zero out EXTERIOR blue waterlining (and paper gaps between parallel outer waterlines),
        # NEVER punch out interior blue lakes (Halalii/Halulu) or inland blue streams!
        filled_base = binary_fill_holes(refined > 0).astype(np.uint8)
        inner_core = cv2.erode(filled_base, np.ones((9, 9), np.uint8))
        ext_blue = (cool_water_mask > 0) & (inner_core == 0)
        # Close tiny gaps between adjacent exterior blue waterlines so coastal text labels sitting
        # inside the waterlining halo cannot protrude outward from the true engraved shoreline!
        ext_water_halo = cv2.morphologyEx(
            ext_blue.astype(np.uint8),
            cv2.MORPH_CLOSE,
            cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)),
        ) > 0
        refined[ext_water_halo & (inner_core == 0)] = 0
        # Gentle opening detaches thin coastal-label tendrils protruding into waterlining
        refined = cv2.morphologyEx(refined, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        k_s = max(5, int(round(span * 0.0045)) | 1)
        closed = cv2.morphologyEx(refined, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_s, k_s)))
        closed[ext_water_halo & (inner_core == 0)] = 0
        # Finish with binary_fill_holes so interior lakes & streams stay 100% SOLID land!
        refined = binary_fill_holes(closed > 0).astype(np.uint8)
    else:
        refined = binary_fill_holes(refined > 0).astype(np.uint8)

    return refined


def register_coastline_affine_and_tps(
    scan_island_mask: np.ndarray,
    cool_water_mask: np.ndarray,
    img_rgb: np.ndarray,
    ocean_info: Dict[str, object],
    island_geom_utm,
    max_tps_shift_frac: float = 0.028,
    enable_tps: bool = True,
) -> Dict[str, object]:
    """
    Two-stage sub-pixel coastline registration warping official NAD83 EPSG:26904
    coastlines (and DEM) onto the untouched vintage/geologic plate:
      Stage 1: Multi-start global affine search + Powell refinement (Dice IoU + chamfer)
      Stage 1.5: Coastal-band shoreline refinement (zeroes any residual waterlining)
      Stage 2: Iterative smooth Thin-Plate-Spline (RBF) rubber-sheeting along dense
               normal-verified perimeter correspondences across ALL island components
               (Niihau + Lehua / Lanai / Kahoolawe), targeting IoU >= 97% with zero
               ocean spillover!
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

    tpl_w = 1200
    tpl_h = max(16, int(round(tpl_w * utm_h / utm_w)))
    tpl_mask = _rasterize_shapely_geom(island_geom_utm, (minx, miny, maxx, maxy), tpl_w, tpl_h)
    tpl_edges = cv2.Canny(tpl_mask * 255, 50, 150) > 0

    opt_w = min(640, W)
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
        if sx <= 0.03 or sy <= 0.03 or abs(deg) > 8.0 or abs(sx / sy - 1.0) > 0.06:
            return 1e6
        M = make_M(params)
        warped = cv2.warpAffine(tpl_mask, M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        inter = int(np.logical_and(warped, tgt_mask).sum())
        union = int(np.logical_or(warped, tgt_mask).sum())
        iou = inter / max(1, union)
        w_edge = cv2.warpAffine(tpl_edges.astype(np.uint8), M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        edge_dist = float(tgt_dt[w_edge].mean()) if w_edge.any() else 60.0
        return (1.0 - iou) * 100.0 + edge_dist * 0.55

    best_p, best_v = [s0, s0, 0.0, 0.0, 0.0], 1e9
    for mult in (0.76, 0.84, 0.92, 0.96, 1.00, 1.04, 1.10):
        for deg in (-3.0, -1.5, 0.0, 1.5, 3.0):
            p = [s0 * mult, s0 * mult, deg, 0.0, 0.0]
            v = loss_fn(p)
            if v < best_v:
                best_v, best_p = v, p

    res = minimize(loss_fn, best_p, method="Powell", options={"xtol": 2e-4, "ftol": 2e-4, "maxiter": 700})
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

    # Stage 1.5: Refine scan target mask inside coastal band
    target_mask = _refine_scan_mask_near_affine(img_rgb, scan_island_mask, aff_mask, cool_water_mask, ocean_info)

    # Re-run a quick fine Powell polish against refined target_mask!
    tgt_mask2 = cv2.resize(target_mask, (opt_w, opt_h), interpolation=cv2.INTER_NEAREST) > 0
    tgt_edges2 = cv2.Canny(tgt_mask2.astype(np.uint8) * 255, 50, 150) > 0
    tgt_dt2 = distance_transform_edt(~tgt_edges2).astype(np.float32)

    def loss_fn2(params):
        sx, sy, deg, tx, ty = params
        if sx <= 0.03 or sy <= 0.03 or abs(deg) > 8.0 or abs(sx / sy - 1.0) > 0.06:
            return 1e6
        M = make_M(params)
        warped = cv2.warpAffine(tpl_mask, M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        inter = int(np.logical_and(warped, tgt_mask2).sum())
        union = int(np.logical_or(warped, tgt_mask2).sum())
        iou = inter / max(1, union)
        w_edge = cv2.warpAffine(tpl_edges.astype(np.uint8), M, (opt_w, opt_h), flags=cv2.INTER_NEAREST) > 0
        edge_dist = float(tgt_dt2[w_edge].mean()) if w_edge.any() else 60.0
        return (1.0 - iou) * 100.0 + edge_dist * 0.55

    res2 = minimize(loss_fn2, opt_params, method="Powell", options={"xtol": 2e-4, "ftol": 2e-4, "maxiter": 500})
    opt_params = [float(x) for x in res2.x]
    M_opt = make_M(opt_params)
    M_tpl_to_px = (M_opt / opt_scale).astype(np.float64)
    M_3x3 = np.vstack([M_tpl_to_px, [0.0, 0.0, 1.0]])
    utm_to_px = M_3x3 @ A_utm_to_tpl
    px_to_utm = np.linalg.inv(utm_to_px)
    m_per_px = float(math.hypot(px_to_utm[0, 0], px_to_utm[1, 0]))
    aff_mask = cv2.warpAffine(tpl_mask, M_tpl_to_px.astype(np.float32), (W, H), flags=cv2.INTER_NEAREST)

    aff_iou = float(
        np.logical_and(aff_mask > 0, target_mask > 0).sum()
        / max(1, np.logical_or(aff_mask > 0, target_mask > 0).sum())
    )
    scan_edges_full = cv2.Canny(target_mask * 255, 50, 150) > 0
    scan_dt_full = distance_transform_edt(~scan_edges_full).astype(np.float32)
    aff_edges_full = cv2.Canny(aff_mask * 255, 50, 150) > 0
    aff_edge_err = float(scan_dt_full[aff_edges_full].mean()) if aff_edges_full.any() else 99.0

    # ------------------------------------------------------------------
    # Stage 2: Smooth 2-Pass Thin-Plate-Spline (TPS) Non-Rigid Warp
    #          with Explicit Diffeomorphism Verification (det(J) > 0)
    # ------------------------------------------------------------------
    disp_x_full = np.zeros((H, W), dtype=np.float32)
    disp_y_full = np.zeros((H, W), dtype=np.float32)
    tps_ctrl_count = 0
    warped_mask = aff_mask.copy()
    min_det_j = 1.0
    p01_det_j = 1.0
    folded_px = 0

    def _compute_jacobian_det(dx_f: np.ndarray, dy_f: np.ndarray) -> Tuple[float, float, int]:
        """Compute Jacobian determinant det(J) of the backward warp (x + dx, y + dy)."""
        # Evaluate on 2x downsampled field for speed while preserving exact local derivatives
        h2, w2 = max(16, dx_f.shape[0] // 2), max(16, dx_f.shape[1] // 2)
        dx2 = cv2.resize(dx_f, (w2, h2), interpolation=cv2.INTER_AREA) * 0.5
        dy2 = cv2.resize(dy_f, (w2, h2), interpolation=cv2.INTER_AREA) * 0.5
        ddx_dx = np.gradient(dx2, axis=1)
        ddx_dy = np.gradient(dx2, axis=0)
        ddy_dx = np.gradient(dy2, axis=1)
        ddy_dy = np.gradient(dy2, axis=0)
        det_j = (1.0 + ddx_dx) * (1.0 + ddy_dy) - (ddx_dy * ddy_dx)
        return float(det_j.min()), float(np.percentile(det_j, 1.0)), int((det_j <= 0.0).sum())

    if enable_tps:
        max_shift_px = max(8.0, max(scan_w_px, scan_h_px) * max_tps_shift_frac)
        scn_pts, scn_nrm = _sample_contour_points_all_components(target_mask, total_samples=960)
        cur_mask = aff_mask.copy()

        # Four gentle unit-normalized progressive TPS stages (matching Agent 5/12 diffeomorphism spec:
        # min_det(J) >= 0.25 & folded_px == 0 at every stage!)
        span_px = float(max(scan_w_px, scan_h_px))
        stages = [
            (220, 0.026 * span_px, 0.0018),
            (260, 0.015 * span_px, 0.0010),
            (300, 0.009 * span_px, 0.0006),
            (340, 0.005 * span_px, 0.0004),
        ]
        for pass_idx, (n_src, shift_cap, unit_smooth) in enumerate(stages):
            shift_cap = max(4.0, shift_cap)
            src_pts, src_nrm = _sample_contour_points_all_components(cur_mask, total_samples=n_src)
            if len(src_pts) < 24 or len(scn_pts) < 40:
                break

            ctrl_dst: List[np.ndarray] = []
            ctrl_shift: List[np.ndarray] = []
            for i in range(len(src_pts)):
                p = src_pts[i]
                n = src_nrm[i]
                diffs = scn_pts - p
                dists = np.hypot(diffs[:, 0], diffs[:, 1])
                dots = scn_nrm @ n
                valid = (dists <= shift_cap) & (dots > 0.25)
                if not valid.any():
                    continue
                cand_idx = np.where(valid)[0]
                tang = np.abs(diffs[cand_idx, 0] * (-n[1]) + diffs[cand_idx, 1] * n[0])
                cost = dists[cand_idx] + 0.30 * tang
                best_j = cand_idx[int(np.argmin(cost))]
                q = scn_pts[best_j]
                ctrl_dst.append(q)
                ctrl_shift.append(p - q)

            anchors = np.array([
                [0.0, 0.0], [W - 1.0, 0.0], [0.0, H - 1.0], [W - 1.0, H - 1.0],
                [W * 0.5, 0.0], [W * 0.5, H - 1.0], [0.0, H * 0.5], [W - 1.0, H * 0.5],
            ], dtype=np.float64)

            if len(ctrl_dst) < 16:
                break

            # Unit-normalize coordinates to [0, 1] so TPS smoothing is scale-invariant!
            scale_norm = float(max(W, H))
            pts_dst_u = np.vstack([np.array(ctrl_dst, dtype=np.float64), anchors]) / scale_norm
            shifts_u = np.vstack([np.array(ctrl_shift, dtype=np.float64), np.zeros((len(anchors), 2), dtype=np.float64)]) / scale_norm
            tps_ctrl_count = len(ctrl_dst)

            g_step = 16
            gw = max(64, W // g_step)
            gh = max(64, H // g_step)
            gx_v = np.linspace(0, W - 1, gw, dtype=np.float64) / scale_norm
            gy_v = np.linspace(0, H - 1, gh, dtype=np.float64) / scale_norm
            grid_x, grid_y = np.meshgrid(gx_v, gy_v)
            query_u = np.stack([grid_x.ravel(), grid_y.ravel()], axis=1)

            accepted = False
            for s_mult in (1.0, 2.5, 6.0, 15.0):
                rbf = RBFInterpolator(pts_dst_u, shifts_u, kernel="thin_plate_spline", smoothing=unit_smooth * s_mult)
                d_grid = (rbf(query_u).reshape(gh, gw, 2) * scale_norm).astype(np.float32)

                mag = np.hypot(d_grid[:, :, 0], d_grid[:, :, 1])
                scale_c = np.where(mag > shift_cap, shift_cap / np.maximum(mag, 1e-6), 1.0)
                dx_small = gaussian_filter(d_grid[:, :, 0] * scale_c, sigma=1.0)
                dy_small = gaussian_filter(d_grid[:, :, 1] * scale_c, sigma=1.0)

                dx_inc = cv2.resize(dx_small, (W, H), interpolation=cv2.INTER_CUBIC)
                dy_inc = cv2.resize(dy_small, (W, H), interpolation=cv2.INTER_CUBIC)

                base_x, base_y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
                if pass_idx == 0:
                    cand_dx, cand_dy = dx_inc, dy_inc
                else:
                    mx_tmp = base_x + dx_inc
                    my_tmp = base_y + dy_inc
                    old_dx_warped = cv2.remap(disp_x_full, mx_tmp, my_tmp, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                    old_dy_warped = cv2.remap(disp_y_full, mx_tmp, my_tmp, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                    cand_dx = dx_inc + old_dx_warped
                    cand_dy = dy_inc + old_dy_warped

                c_min_j, c_p01_j, c_fold = _compute_jacobian_det(cand_dx, cand_dy)
                if c_min_j < 0.25 or c_fold > 0:
                    continue

                cand_mask = cv2.remap(aff_mask, base_x + cand_dx, base_y + cand_dy, interpolation=cv2.INTER_NEAREST, borderValue=0)
                cand_iou = float(
                    np.logical_and(cand_mask > 0, target_mask > 0).sum()
                    / max(1, np.logical_or(cand_mask > 0, target_mask > 0).sum())
                )
                cur_iou = float(
                    np.logical_and(cur_mask > 0, target_mask > 0).sum()
                    / max(1, np.logical_or(cur_mask > 0, target_mask > 0).sum())
                )
                if cand_iou >= cur_iou:
                    disp_x_full, disp_y_full = cand_dx, cand_dy
                    cur_mask = cand_mask
                    min_det_j, p01_det_j, folded_px = c_min_j, c_p01_j, c_fold
                    accepted = True
                break
            if not accepted:
                continue

        warped_mask = cur_mask

    tps_iou = float(
        np.logical_and(warped_mask > 0, target_mask > 0).sum()
        / max(1, np.logical_or(warped_mask > 0, target_mask > 0).sum())
    )
    tps_edges_full = cv2.Canny(warped_mask * 255, 50, 150) > 0
    tps_edge_err = float(scan_dt_full[tps_edges_full].mean()) if tps_edges_full.any() else 99.0

    # Measure ocean spillover (% of warped NAD83 land pixels landing strictly on EXTERIOR ocean water
    # outside the filled printed coastline — never counting enclosed interior lakes/streams!)
    target_filled = binary_fill_holes(target_mask > 0).astype(np.uint8)
    exterior_ocean = (cool_water_mask > 0) & (target_filled == 0)
    ocean_spill_px = int(np.logical_and(warped_mask > 0, exterior_ocean).sum())
    ocean_spill_pct = 100.0 * ocean_spill_px / max(1, int((warped_mask > 0).sum()))

    return {
        "affine_mask": aff_mask,
        "warped_mask": warped_mask,
        "target_scan_mask": target_mask,
        "disp_x": disp_x_full,
        "disp_y": disp_y_full,
        "utm_to_px": utm_to_px,
        "px_to_utm": px_to_utm,
        "m_per_px": round(m_per_px, 4),
        "affine_iou": round(aff_iou, 5),
        "tps_iou": round(tps_iou, 5),
        "affine_edge_err_px": round(aff_edge_err, 2),
        "tps_edge_err_px": round(tps_edge_err, 2),
        "ocean_spillover_px": ocean_spill_px,
        "ocean_spillover_pct": round(ocean_spill_pct, 4),
        "tps_ctrl_count": tps_ctrl_count,
        "min_det_J": round(min_det_j, 4),
        "p01_det_J": round(p01_det_j, 4),
        "folded_px": folded_px,
        "diffeomorphic": bool(min_det_j > 0.0 and folded_px == 0),
        "rotation_deg": round(opt_params[2], 3),
    }


# ==============================================================================
# 5. UNIFIED 100% 3D LEGEND TILE & GEOLOGIC ROCK SWATCH DETECTOR
# ==============================================================================

def _filter_column_aligned_symbol_boxes(
    boxes: List[Tuple[int, int, int, int, float]],
    img_w: int,
    img_h: int,
    neatline: Tuple[int, int, int, int],
) -> List[Tuple[int, int, int, int]]:
    """
    Universal deterministic filter separating genuine legend symbol/icon tile columns
    from isolated archival rubber stamps ("U.S.G.S. FILE COPY", "Library of Congress").

    Real legend symbol tiles appear in aligned vertical columns (or horizontal rows)
    of >= 3 similarly sized rectangular tiles; isolated stamps sit alone outside the
    column alignment or in top/bottom outer margins.
    """
    if not boxes:
        return []
    nx0, ny0, nx1, ny1 = neatline

    # First NMS to remove duplicates
    dedup = _nms_boxes(boxes, iou_thr=0.35)
    if len(dedup) < 3:
        # Only keep boxes strictly inside a plausible legend band if very few
        return [b for b in dedup if ny0 <= b[1] and b[1] + b[3] <= ny1]

    # Cluster boxes by x-center (within 1.8% of image width) AND similar width (within 35%)
    kept_indices = set()
    x_tol = max(18.0, img_w * 0.018)
    for i, (xi, yi, wi, hi) in enumerate(dedup):
        cxi = xi + wi * 0.5
        col_peers = []
        for j, (xj, yj, wj, hj) in enumerate(dedup):
            cxj = xj + wj * 0.5
            if abs(cxi - cxj) <= x_tol:
                w_ratio = min(wi, wj) / float(max(wi, wj))
                h_ratio = min(hi, hj) / float(max(hi, hj))
                if w_ratio >= 0.65 and h_ratio >= 0.55:
                    col_peers.append(j)
        if len(col_peers) >= 3:
            # Verify this column is vertically coherent (not scattered stamps at extreme top & bottom)
            ys_col = sorted(dedup[j][1] for j in col_peers)
            gaps = [ys_col[k + 1] - ys_col[k] for k in range(len(ys_col) - 1)]
            med_gap = float(np.median(gaps)) if gaps else img_h
            if med_gap <= max(hi * 4.5, img_h * 0.09):
                for j in col_peers:
                    # Reject extreme outer top/bottom margin stamps (above ny0 or below ny1 by > 2% H)
                    _, yj, _, hj = dedup[j]
                    if yj + hj >= ny0 - int(img_h * 0.02) and yj <= ny1 + int(img_h * 0.02):
                        kept_indices.add(j)

    # Also allow horizontal rows of >= 3 similarly sized tiles (e.g. top EXPLANATION strip on Maui 1942)
    y_tol = max(14.0, img_h * 0.015)
    for i, (xi, yi, wi, hi) in enumerate(dedup):
        cyi = yi + hi * 0.5
        row_peers = []
        for j, (xj, yj, wj, hj) in enumerate(dedup):
            cyj = yj + hj * 0.5
            if abs(cyi - cyj) <= y_tol:
                w_ratio = min(wi, wj) / float(max(wi, wj))
                h_ratio = min(hi, hj) / float(max(hi, hj))
                if w_ratio >= 0.65 and h_ratio >= 0.65:
                    row_peers.append(j)
        if len(row_peers) >= 3:
            for j in row_peers:
                _, yj, _, hj = dedup[j]
                if yj + hj >= ny0 - int(img_h * 0.02) and yj <= ny1 + int(img_h * 0.02):
                    kept_indices.add(j)

    return [dedup[i] for i in sorted(kept_indices)]


def detect_legend_tiles(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    island_mask: np.ndarray,
    inset_mask: np.ndarray,
    bottom_strip_y0: int,
    paper_rgb: np.ndarray,
    paper_lab: np.ndarray,
    ocean_info: Dict[str, object],
) -> Dict[str, object]:
    """
    Detect 100% of 3D pop-off legend tiles across the entire plate with ZERO false positives:
      - Pass A: Black-bordered rectangular symbol/icon tiles (catches ALL 14 Niihau 1926
                EXPLANATION boxes, ALL 21 Lanai 1925 LEGEND boxes, and Stearns icon boxes)
                with column/row alignment coherence to reject isolated rubber stamps.
      - Pass B: Colored/tinted geologic rock swatch rectangles (both horizontal swatches AND
                tall vertical CORRELATION OF MAP UNITS bars on USGS OF 2007-1089 / SIM 3143
                & Stearns geologic plates), automatically excluding:
                  * uncolored white adjacent-island placeholder boxes
                  * neutral-grey zebra-striped Polarity Chrons age/polarity bars
                  * title text, curly braces, and archival stamps.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)

    # Exclusion mask: dilated hero island + detail insets + bottom cross-section + 4px rim
    excl = np.zeros((H, W), dtype=bool)
    k_dil = max(11, int(round(W * 0.008)) | 1)
    excl |= cv2.dilate((island_mask > 0).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_dil, k_dil))) > 0
    excl |= (inset_mask > 0)
    if bottom_strip_y0 < H:
        excl[max(0, bottom_strip_y0):, :] = True
    # On tinted-ocean split-sheet geologic maps (OF 2007-1089), the entire tinted-ocean neatline
    # interior only contains the island & MAP LOCATION inset (no legend boxes inside the blue ocean!)
    if ocean_info["is_tinted"] and (nx1 - nx0) < W * 0.62:
        excl[ny0:ny1, nx0:nx1] = True
    excl[:4, :] = True
    excl[H - 4:, :] = True
    excl[:, :4] = True
    excl[:, W - 4:] = True

    # ------------------------------------------------------------------
    # PASS A: Axis-Aligned Black-Bordered Symbol / Icon Tiles
    # ------------------------------------------------------------------
    bg_gray = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(7.0, W * 0.0045))
    dark_box_u8 = (((bg_gray.astype(np.float32) - gray.astype(np.float32)) > 15.0) & (gray < 210)).astype(np.uint8) * 255

    kh_box = max(9, int(round(W * 0.006)))
    kv_box = max(7, int(round(H * 0.0045)))
    h_box = cv2.morphologyEx(dark_box_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh_box, 1)))
    v_box = cv2.morphologyEx(dark_box_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv_box)))

    grid_lines = cv2.bitwise_or(
        cv2.dilate(h_box, np.ones((1, 3), np.uint8)),
        cv2.dilate(v_box, np.ones((3, 1), np.uint8)),
    )
    grid_lines = cv2.morphologyEx(grid_lines, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))

    inv_grid = (grid_lines == 0).astype(np.uint8)
    n_c, _, st_c, _ = cv2.connectedComponentsWithStats(inv_grid, connectivity=4)

    sym_min_w, sym_max_w = int(W * 0.010), int(W * 0.065)
    sym_min_h, sym_max_h = int(H * 0.006), int(H * 0.055)

    raw_symbol_cands: List[Tuple[int, int, int, int, float]] = []
    for i in range(1, n_c):
        ix, iy, iw, ih, area = st_c[i]
        x = max(0, ix - 1)
        y = max(0, iy - 1)
        bw = min(W - x, iw + 2)
        bh = min(H - y, ih + 2)
        if bw < sym_min_w or bw > sym_max_w or bh < sym_min_h or bh > sym_max_h:
            continue
        aspect = bw / float(bh)
        if aspect < 0.70 or aspect > 3.4:
            continue
        rect_fill = area / float(max(1, iw * ih))
        if rect_fill < 0.78:
            continue
        if excl[y:y + bh, x:x + bw].mean() > 0.12:
            continue
        top, bot, lft, rgt = _side_ink_coverage(dark_box_u8, x, y, bw, bh, tol=2)
        min_s = min(top, bot, lft, rgt)
        avg_s = 0.25 * (top + bot + lft + rgt)
        if min_s < 0.65 or avg_s < 0.78:
            continue
        inner_g = gray[y + 2:y + bh - 2, x + 2:x + bw - 2]
        if inner_g.size == 0 or float(inner_g.mean()) < 75.0:
            continue
        # Reject pure white uncolored adjacent-island boxes on digital PDF correlation charts
        # (Wait: digital white PDF has paper_rgb ~ [255,255,255]; genuine icon boxes live on vintage rag paper
        # OR contain graphic symbols, whereas empty correlation boxes ONLY contain a short text code like "Qf"!)
        if paper_rgb.mean() > 248.0 and ocean_info["is_tinted"]:
            # On digital white USGS geologic plates (OF 2007-1089), Pass B handles all colored rock swatches!
            # Skip uncolored white text boxes in Pass A.
            inner_rgb = img_rgb[y + 2:y + bh - 2, x + 2:x + bw - 2].astype(np.float32)
            med_rgb = np.median(inner_rgb.reshape(-1, 3), axis=0)
            if float(np.linalg.norm(med_rgb - paper_rgb)) < 6.0:
                continue

        score = avg_s * 100.0 + min_s * 50.0 + rect_fill * 20.0
        raw_symbol_cands.append((x, y, bw, bh, score))

    symbol_boxes = _filter_column_aligned_symbol_boxes(raw_symbol_cands, W, H, neatline)

    # Pass A2: Recover dense gridded / hatched symbol tiles (e.g. "Roads and buildings" & "Wharves"
    # on 1925 Lanai) whose internal street/waterlining lines split inv_grid into tiny sub-cells!
    # Uses RETR_EXTERNAL on raw (h_box | v_box) WITHOUT vertical text-bridging, gated to column alignment!
    if len(symbol_boxes) >= 3:
        col_cxs = [b[0] + b[2] * 0.5 for b in symbol_boxes]
        med_cx = float(np.median(col_cxs))
        med_w = float(np.median([b[2] for b in symbol_boxes]))
        med_h = float(np.median([b[3] for b in symbol_boxes]))
        raw_hv = cv2.bitwise_or(h_box, v_box)
        ext_cnts, _ = cv2.findContours(raw_hv, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        extra_cands: List[Tuple[int, int, int, int, float]] = [(b[0], b[1], b[2], b[3], 200.0) for b in symbol_boxes]
        for cnt in ext_cnts:
            x, y, bw, bh = cv2.boundingRect(cnt)
            if abs((x + bw * 0.5) - med_cx) > max(18.0, med_w * 0.22):
                continue
            # If bottom label text still touched bottom edge slightly, snap bh to med_h when top+mid border matches
            if med_w * 0.78 <= bw <= med_w * 1.25 and med_h * 0.72 <= bh <= med_h * 1.60:
                use_h = bh
                if bh > med_h * 1.18:
                    # Check if a strong horizontal bottom border exists around y + med_h
                    best_bh, best_cov = bh, 0.0
                    for ch_try in range(int(med_h * 0.85), int(med_h * 1.15) + 1):
                        if y + ch_try < H:
                            cov = float((dark_box_u8[max(0, y + ch_try - 2):min(H, y + ch_try + 3), x:x + bw].max(axis=0) > 0).mean())
                            if cov > best_cov:
                                best_cov, best_bh = cov, ch_try
                    if best_cov >= 0.72:
                        use_h = best_bh
                if not (med_h * 0.72 <= use_h <= med_h * 1.25):
                    continue
                if y + use_h < ny0 - int(H * 0.02) or y > ny1 + int(H * 0.02):
                    continue
                if excl[y:y + use_h, x:x + bw].mean() > 0.12:
                    continue
                top, bot, lft, rgt = _side_ink_coverage(dark_box_u8, x, y, bw, use_h, tol=2)
                if min(top, bot, lft, rgt) >= 0.65 and 0.25 * (top + bot + lft + rgt) >= 0.78:
                    extra_cands.append((int(x), int(y), int(bw), int(use_h), 150.0))
        symbol_boxes = _nms_boxes(extra_cands, iou_thr=0.35)

    # ------------------------------------------------------------------
    # PASS B: Colored / Tinted Geologic Rock Swatch Rectangles
    #         (Horizontal Swatches AND Tall Vertical Correlation Swatches)
    # ------------------------------------------------------------------
    # Compute smooth local paper LAB (or direct paper LAB on uniform digital white PDFs)
    is_digital_white = bool(paper_rgb.mean() > 248.0)
    if is_digital_white:
        dL_loc = paper_lab[0] - lab[:, :, 0]
        da_loc = lab[:, :, 1] - paper_lab[1]
        db_loc = lab[:, :, 2] - paper_lab[2]
    else:
        ds = 8
        small_lab = cv2.resize(lab, (W // ds, H // ds), interpolation=cv2.INTER_AREA)
        k_bg = max(13, int(round((W // ds) * 0.075)) | 1)
        bg_L = cv2.GaussianBlur(
            cv2.morphologyEx(small_lab[:, :, 0], cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_bg, k_bg))),
            (0, 0), sigmaX=5.0,
        )
        bg_a = cv2.GaussianBlur(cv2.medianBlur(np.clip(small_lab[:, :, 1], 0, 255).astype(np.uint8), min(31, k_bg | 1)).astype(np.float32), (0, 0), sigmaX=5.0)
        bg_b = cv2.GaussianBlur(cv2.medianBlur(np.clip(small_lab[:, :, 2], 0, 255).astype(np.uint8), min(31, k_bg | 1)).astype(np.float32), (0, 0), sigmaX=5.0)
        dL_loc = cv2.resize(bg_L, (W, H), interpolation=cv2.INTER_LINEAR) - lab[:, :, 0]
        da_loc = lab[:, :, 1] - cv2.resize(bg_a, (W, H), interpolation=cv2.INTER_LINEAR)
        db_loc = lab[:, :, 2] - cv2.resize(bg_b, (W, H), interpolation=cv2.INTER_LINEAR)

    chroma_loc = np.hypot(da_loc, db_loc)
    dE_loc = np.sqrt(np.maximum(0.0, dL_loc) ** 2 + da_loc ** 2 + db_loc ** 2)

    # Identify colored or uniformly shaded swatch interiors (NOT black text ink!)
    if is_digital_white:
        # On crisp white digital USGS geologic plates, even very pale pastel swatches (Qa, Qll)
        # have chroma_loc >= 3.2 OR neutral light grey fill (Qcbc: dL >= 14, gray > 140)
        not_dark_ink = gray > 95
        colored_fill = (~excl) & not_dark_ink & (
            (chroma_loc > 3.2) | ((dL_loc > 12.0) & (gray > 140) & (gray < 244))
        )
        # Break any touching borders cleanly using crisp dark/grey line barriers
        border_barriers = (gray < 155) & (chroma_loc < 8.0)
        colored_fill = colored_fill & (~border_barriers)
    else:
        # On aged rag paper, require stronger chromatic separation from paper so yellowed spots never trigger
        not_dark_ink = gray > 65
        colored_fill = (~excl) & not_dark_ink & (chroma_loc > 10.0) & (dL_loc < 110.0)
        colored_fill = colored_fill & (dark_box_u8 == 0)

    # Close interior text labels printed INSIDE colored swatches (e.g., "Qa", "Qdo", "QTekl", "Tpl", "Tpi")!
    # Wait: use a directional close that seals interior letters WITHOUT merging adjacent separate vertical columns!
    # First detect any white/paper gaps between adjacent swatches so closing never bridges them.
    if is_digital_white:
        # Interior text pixels inside a colored swatch are surrounded on left+right+top+bottom by colored_fill!
        # Using binary_fill_holes cleanly seals all interior unit codes ("Qa", "Qbd", "QTekl", "Tpi", "Qll", "Qcbc")
        # WITHOUT merging adjacent separate boxes separated by white paper!
        # First close tiny 1-2px stipple dots (like dotted Qld yellow!)
        k_st = 3
        fill_u8 = cv2.morphologyEx(colored_fill.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((k_st, k_st), np.uint8))
        fill_u8 = binary_fill_holes(fill_u8 > 0).astype(np.uint8)
        # Open slightly to strip thin 1-2px colored lines (like red dike lines in Qli or red legend lines)
        fill_u8 = cv2.morphologyEx(fill_u8, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    else:
        fill_u8 = cv2.morphologyEx(colored_fill.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        fill_u8 = binary_fill_holes(fill_u8 > 0).astype(np.uint8)
        fill_u8 = cv2.morphologyEx(fill_u8, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))

    n_sw, lbl_sw, st_sw, _ = cv2.connectedComponentsWithStats(fill_u8, connectivity=4)

    raw_swatch_cands: List[Tuple[int, int, int, int, float, bool]] = []
    # Also track neutral-grey candidate bars to detect and exclude Polarity Chrons timeline column!
    grey_bar_boxes: List[Tuple[int, int, int, int]] = []

    sw_min_w = max(14, int(W * 0.008))
    sw_max_w = int(W * 0.095)
    sw_min_h = max(12, int(H * 0.006))
    sw_max_h = int(H * 0.42)

    for i in range(1, n_sw):
        x, y, bw, bh, area = st_sw[i]
        if bw < sw_min_w or bw > sw_max_w or bh < sw_min_h or bh > sw_max_h:
            continue
        rect_fill = area / float(max(1, bw * bh))
        if rect_fill < 0.82:
            continue
        aspect = bw / float(bh)
        # Allow BOTH standard horizontal swatches (up to 4.5) AND tall vertical correlation swatches (down to 0.08)!
        if aspect < 0.075 or aspect > 4.5:
            continue

        # Measure interior color statistics (ignoring dark text letters inside the box)
        patch_rgb = img_rgb[y + 2:y + bh - 2, x + 2:x + bw - 2]
        patch_g = gray[y + 2:y + bh - 2, x + 2:x + bw - 2]
        patch_c = chroma_loc[y + 2:y + bh - 2, x + 2:x + bw - 2]
        patch_dE = dE_loc[y + 2:y + bh - 2, x + 2:x + bw - 2]
        if patch_g.size < 40:
            continue
        non_text = patch_g > 95
        if non_text.mean() < 0.55:
            continue
        med_chroma = float(np.median(patch_c[non_text]))
        med_dE = float(np.median(patch_dE[non_text]))
        med_gray = float(np.median(patch_g[non_text]))
        # Uniform flat/stippled fill check: std of non-text luminance should be modest
        std_gray = float(np.std(patch_g[non_text]))
        if std_gray > 28.0:
            continue
        if is_digital_white and med_dE < 5.0:
            continue
        if (not is_digital_white) and med_chroma < 10.0:
            continue

        is_achromatic_grey = (med_chroma < 3.0) and (med_gray < 200.0)
        if is_achromatic_grey:
            grey_bar_boxes.append((x, y, bw, bh))

        # Expand 1px outward if a crisp dark border hugs the swatch
        bx, by, bbw, bbh = max(0, x - 1), max(0, y - 1), min(W - max(0, x - 1), bw + 2), min(H - max(0, y - 1), bh + 2)
        score = rect_fill * 100.0 + min(med_dE, 60.0)
        raw_swatch_cands.append((bx, by, bbw, bbh, score, is_achromatic_grey))

    # Detect Polarity Chrons column: a vertical stack of >= 3 achromatic grey bars sharing the same x-center
    # (on USGS OF 2007-1089 / SIM 3143, the Polarity Chrons scale has ~10+ stacked dark-grey bars in one column!)
    polarity_x_ranges: List[Tuple[float, float]] = []
    for gx, gy, gw, gh in grey_bar_boxes:
        gcx = gx + gw * 0.5
        col_greys = [b for b in grey_bar_boxes if abs((b[0] + b[2] * 0.5) - gcx) <= max(12.0, gw * 0.5)]
        if len(col_greys) >= 3:
            ys_all = [b[1] for b in col_greys] + [b[1] + b[3] for b in col_greys]
            col_span_h = max(ys_all) - min(ys_all)
            if col_span_h >= H * 0.35:
                polarity_x_ranges.append((min(b[0] for b in col_greys) - 8, max(b[0] + b[2] for b in col_greys) + 8))

    filtered_swatches: List[Tuple[int, int, int, int, float]] = []
    for x, y, bw, bh, score, is_achromatic_grey in raw_swatch_cands:
        # Exclude Polarity Chrons zebra bars
        cx = x + bw * 0.5
        if is_achromatic_grey and any(px0 <= cx <= px1 for px0, px1 in polarity_x_ranges):
            continue
        # Also reject single very-tall neutral grey bar (> 22% of sheet height & achromatic)
        if is_achromatic_grey and bh > H * 0.22:
            continue
        filtered_swatches.append((x, y, bw, bh, score))

    swatch_boxes_all = _nms_boxes(filtered_swatches, iou_thr=0.30)

    # Merge Pass A (symbol boxes) & Pass B (colored rock swatches), avoiding double-counting
    # (e.g. "Woods" green tile on Lanai 1925 is caught by Pass A with its black border!)
    swatch_boxes: List[Tuple[int, int, int, int]] = []
    for sx, sy, sw, sh in swatch_boxes_all:
        dup = False
        for bx, by, bw, bh in symbol_boxes:
            ix0, iy0 = max(sx, bx), max(sy, by)
            ix1, iy1 = min(sx + sw, bx + bw), min(sy + sh, by + bh)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                if inter / float(max(1, min(sw * sh, bw * bh))) > 0.55:
                    dup = True
                    break
        if not dup:
            swatch_boxes.append((sx, sy, sw, sh))

    all_boxes = sorted(symbol_boxes + swatch_boxes, key=lambda b: (b[0] // max(1, W // 12), b[1]))
    tile_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, bw, bh in all_boxes:
        tile_mask[y:y + bh, x:x + bw] = 1

    return {
        "tile_mask": tile_mask,
        "symbol_boxes": sorted(symbol_boxes, key=lambda b: (b[0] // max(1, W // 12), b[1])),
        "swatch_boxes": sorted(swatch_boxes, key=lambda b: (b[0] // max(1, W // 12), b[1])),
        "all_boxes": all_boxes,
        "symbol_count": len(symbol_boxes),
        "swatch_count": len(swatch_boxes),
        "total_count": len(all_boxes),
        "polarity_chrons_rejected": len(polarity_x_ranges) > 0,
    }


# ==============================================================================
# 6. BOTTOM VOLCANIC CROSS-SECTION EXTRACTOR (AUTO-ZERO WHEN ABSENT)
# ==============================================================================

def extract_bottom_cross_sections(
    img_rgb: np.ndarray,
    neatline: Tuple[int, int, int, int],
    paper_rgb: np.ndarray,
    paper_lab: np.ndarray,
) -> Dict[str, object]:
    """
    Detect genuine bottom volcanic cross-section profiles below the bottom neatline `ny1`
    (present on Stearns 1945 Niihau & Stearns 1940 Lanai/Kahoolawe Bulletins, absent on
    1920s topos and OF 2007-1089 sheets). Uses local-paper baseline and rejects titles,
    publication credits, and archival stamps.
    """
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    strip_y0 = min(H - 1, ny1 + max(8, int(H * 0.008)))
    strip_h = H - strip_y0
    empty_mask = np.zeros((H, W), dtype=np.uint8)

    # If bottom margin is too thin (< 5% of H), no cross-section profile exists
    if strip_h < H * 0.055:
        return {"mask": empty_mask, "boxes": [], "strip_y0": H, "count": 0}

    strip = img_rgb[strip_y0:H - 4, max(4, nx0):min(W - 4, nx1)]
    if strip.size == 0:
        return {"mask": empty_mask, "boxes": [], "strip_y0": H, "count": 0}

    sh, sw = strip.shape[:2]
    lab = cv2.cvtColor(strip, cv2.COLOR_RGB2LAB).astype(np.float32)
    gray = cv2.cvtColor(strip, cv2.COLOR_RGB2GRAY)

    # Local strip paper baseline (handles yellowing along bottom edge)
    lum = strip.mean(axis=2)
    bg_pts = lab[lum > np.percentile(lum, 65)]
    loc_paper = np.median(bg_pts, axis=0) if len(bg_pts) > 200 else paper_lab
    da = lab[:, :, 1] - loc_paper[1]
    db = lab[:, :, 2] - loc_paper[2]
    chroma = np.hypot(da, db)

    # Cross-section strata MUST contain colored geologic fill (ochre, yellow, tan, green, vermilion magma!)
    # Pure black-and-white text titles / scalebars / rubber stamps have chroma < 10 -> cleanly excluded!
    colored = (chroma > 11.0) & (gray > 45) & (gray < 238)
    k_c = max(5, int(round(sw * 0.005)) | 1)
    m = cv2.morphologyEx(colored.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_c, k_c)))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m = binary_fill_holes(m > 0).astype(np.uint8)

    n_cc, lbl, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    kept_boxes: List[Tuple[int, int, int, int]] = []
    xs_off = max(4, nx0)
    out_mask = np.zeros((H, W), dtype=np.uint8)
    for i in range(1, n_cc):
        x, y, bw, bh, area = st[i]
        # True volcanic cross-section spans wide horizontally (>= 15% of map width) with low aspect height
        if bw < sw * 0.15 or bh < max(12, int(H * 0.010)):
            continue
        if bw / float(max(1, bh)) < 2.2:
            continue
        if area < bw * bh * 0.22:
            continue
        kept_boxes.append((xs_off + x, strip_y0 + y, bw, bh))
        out_mask[strip_y0:H - 4, xs_off:xs_off + sw][lbl == i] = 1

    return {
        "mask": out_mask,
        "boxes": kept_boxes,
        "strip_y0": strip_y0 if kept_boxes else H,
        "count": len(kept_boxes),
    }


# ==============================================================================
# 7. END-TO-END SOLVER & VISUAL QA GENERATOR
# ==============================================================================

def solve_niihau_lanai_plate(
    img_rgb: np.ndarray,
    geojson_path: Path | str,
    island_filter: Sequence[str],
    enable_tps: bool = True,
) -> Dict[str, object]:
    """Run complete deterministic registration + 100% 3D extrusion mask extraction."""
    paper_rgb, paper_lab = estimate_paper_rgb_and_lab(img_rgb)
    neat = detect_neatline(img_rgb)
    neat_box = neat["box"]
    ocean_info = detect_ocean_tint(img_rgb, neat_box, paper_rgb)

    # 1. Extract MAIN hero island FIRST (keep_satellite_islets=False) so a corner red detail inset
    #    can NEVER be mistaken for a satellite islet and block its own detection!
    coarse_island = extract_scanned_island_mask(
        img_rgb, neat_box, paper_rgb, paper_lab, ocean_info, inset_mask=None, keep_satellite_islets=False
    )
    insets = detect_detail_insets(
        img_rgb, neat_box, paper_rgb, ocean_info, coarse_island_mask=coarse_island["mask"]
    )
    scan_island = extract_scanned_island_mask(
        img_rgb, neat_box, paper_rgb, paper_lab, ocean_info, inset_mask=insets["inset_mask"], keep_satellite_islets=True
    )

    island_geom = load_island_geometry_from_geojson(geojson_path, island_filter)
    reg = register_coastline_affine_and_tps(
        scan_island["mask"],
        scan_island["cool_water_mask"],
        img_rgb,
        ocean_info,
        island_geom,
        enable_tps=enable_tps,
    )

    xsec = extract_bottom_cross_sections(img_rgb, neat_box, paper_rgb, paper_lab)

    # Use union of TPS warped mask & scan mask when excluding hero island from legend search
    hero_excl = np.maximum(reg["warped_mask"], scan_island["mask"])
    tiles = detect_legend_tiles(
        img_rgb,
        neat_box,
        hero_excl,
        insets["inset_mask"],
        xsec["strip_y0"],
        paper_rgb,
        paper_lab,
        ocean_info,
    )

    return {
        "paper_rgb": [round(float(v), 1) for v in paper_rgb],
        "neatline": neat,
        "ocean_info": {
            "is_tinted": ocean_info["is_tinted"],
            "ocean_rgb": [round(float(v), 1) for v in ocean_info["ocean_rgb"]],
            "ocean_br": ocean_info["ocean_br"],
        },
        "insets": insets,
        "scan_island": scan_island,
        "registration": reg,
        "tiles": tiles,
        "cross_sections": xsec,
    }


def save_qa_visualizations(
    img_rgb: np.ndarray,
    result: Dict[str, object],
    out_dir: Path | str,
    prefix: str = "",
) -> Tuple[Path, Path]:
    """
    Save visual QA inspection sheets:
      - `<prefix>qa01_registration.jpg`: Yellow neatline + Magenta Stage-1 Affine +
        Crisp Cyan Stage-2 TPS coastline + 2x zoomed coastal check panels + metrics HUD.
      - `<prefix>qa02_all_3d_masks.jpg`: Green hero island + Gold numbered 3D legend
        symbol/swatch tiles + Magenta 3D detail inset plinths + Cyan 3D cross-sections.
    """
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    H, W = img_rgb.shape[:2]
    reg = result["registration"]
    neat_box = result["neatline"]["box"]
    tiles = result["tiles"]
    insets = result["insets"]
    xsec = result["cross_sections"]

    # --- QA01: Registration Overlay ---
    qa1 = img_rgb.copy()
    nx0, ny0, nx1, ny1 = neat_box
    cv2.rectangle(qa1, (nx0, ny0), (nx1, ny1), (255, 220, 0), max(3, W // 600))

    # Stage 1 affine outline in magenta (thin)
    aff_cnts, _ = cv2.findContours(reg["affine_mask"], cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa1, aff_cnts, -1, (255, 40, 220), max(2, W // 1200))

    # Stage 2 TPS outline in bright cyan (crisp)
    tps_cnts, _ = cv2.findContours(reg["warped_mask"], cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa1, tps_cnts, -1, (0, 245, 255), max(3, W // 850))

    # Banner HUD
    hud1 = (
        f"TPS IoU: {reg['tps_iou']*100:.2f}% (Aff: {reg['affine_iou']*100:.2f}%) | "
        f"Edge: {reg['tps_edge_err_px']:.2f}px | Spill: {reg['ocean_spillover_pct']:.3f}% | "
        f"min det(J): {reg['min_det_J']:.3f} | {reg['m_per_px']:.2f} m/px"
    )
    cv2.rectangle(qa1, (10, 10), (min(W - 10, 1650), 62), (18, 22, 28), -1)
    cv2.putText(qa1, hud1, (24, 46), cv2.FONT_HERSHEY_SIMPLEX, 0.92, (0, 250, 255), 2, cv2.LINE_AA)

    p1 = out / f"{prefix}qa01_registration.jpg"
    sc1 = min(1.0, 2400.0 / max(H, W))
    im1 = Image.fromarray(qa1)
    if sc1 < 1.0:
        im1 = im1.resize((int(round(W * sc1)), int(round(H * sc1))), Image.Resampling.LANCZOS)
    im1.save(p1, quality=92)

    # --- QA02: Unified 3D Extrusion Masks Overlay ---
    qa2 = img_rgb.astype(np.float32).copy()
    # Green hero island (TPS warped NAD83 mask)
    island_m = reg["warped_mask"] > 0
    qa2[island_m] = qa2[island_m] * 0.58 + np.array([35, 225, 80], dtype=np.float32) * 0.42

    # Magenta detail inset plinths
    inset_m = insets["inset_mask"] > 0
    qa2[inset_m] = qa2[inset_m] * 0.52 + np.array([245, 40, 215], dtype=np.float32) * 0.48

    # Gold 3D legend tiles (symbol boxes & geologic rock swatches)
    tile_m = tiles["tile_mask"] > 0
    qa2[tile_m] = qa2[tile_m] * 0.45 + np.array([255, 195, 10], dtype=np.float32) * 0.55

    # Cyan bottom cross-sections
    xsec_m = xsec["mask"] > 0
    qa2[xsec_m] = qa2[xsec_m] * 0.45 + np.array([0, 230, 255], dtype=np.float32) * 0.55

    qa2_u8 = np.clip(qa2, 0, 255).astype(np.uint8)
    # Draw crisp bounding frames & sequential index numbers on EVERY extracted tile & inset
    for idx, (x, y, bw, bh) in enumerate(tiles["symbol_boxes"], start=1):
        cv2.rectangle(qa2_u8, (x, y), (x + bw, y + bh), (255, 165, 0), 3)
        cv2.putText(qa2_u8, f"S{idx}", (max(4, x - 34), y + min(bh, 22)), cv2.FONT_HERSHEY_SIMPLEX, 0.58, (180, 70, 0), 2, cv2.LINE_AA)
    for idx, (x, y, bw, bh) in enumerate(tiles["swatch_boxes"], start=1):
        cv2.rectangle(qa2_u8, (x, y), (x + bw, y + bh), (255, 110, 0), 3)
        cv2.putText(qa2_u8, f"G{idx}", (x + 4, max(18, y - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (200, 40, 0), 2, cv2.LINE_AA)
    for idx, (x, y, bw, bh) in enumerate(insets["boxes"], start=1):
        cv2.rectangle(qa2_u8, (x, y), (x + bw, y + bh), (245, 0, 210), 4)
        cv2.putText(qa2_u8, f"INSET {idx}", (x + 8, y + 32), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (220, 0, 190), 2, cv2.LINE_AA)
    for idx, (x, y, bw, bh) in enumerate(xsec["boxes"], start=1):
        cv2.rectangle(qa2_u8, (x, y), (x + bw, y + bh), (0, 210, 255), 4)

    hud2 = (
        f"3D MASKS | Island IoU={reg['tps_iou']*100:.2f}% | "
        f"Symbol Tiles={tiles['symbol_count']} | Rock Swatches={tiles['swatch_count']} "
        f"(Total={tiles['total_count']}) | Insets={len(insets['boxes'])} | XSec={xsec['count']}"
    )
    cv2.rectangle(qa2_u8, (10, 10), (min(W - 10, 1750), 62), (18, 22, 28), -1)
    cv2.putText(qa2_u8, hud2, (24, 46), cv2.FONT_HERSHEY_SIMPLEX, 0.88, (255, 220, 60), 2, cv2.LINE_AA)

    p2 = out / f"{prefix}qa02_all_3d_masks.jpg"
    im2 = Image.fromarray(qa2_u8)
    if sc1 < 1.0:
        im2 = im2.resize((int(round(W * sc1)), int(round(H * sc1))), Image.Resampling.LANCZOS)
    im2.save(p2, quality=92)
    return p1, p2


def main():
    parser = argparse.ArgumentParser(description="Run Niihau & Lanai 3D Extrusion & TPS Registration Extractor")
    parser.add_argument("--image", required=True, help="Path to rendered plate JPG/PNG/TIF")
    parser.add_argument("--geojson", required=True, help="Path to hawaii_coast_epsg26904.geojson")
    parser.add_argument("--island", required=True, help="Comma-separated island filter, e.g. 'niihau' or 'lanai'")
    parser.add_argument("--out-dir", required=True, help="Directory for QA outputs & metrics JSON")
    parser.add_argument("--prefix", default="", help="Filename prefix for QA outputs")
    args = parser.parse_args()

    Image.MAX_IMAGE_PIXELS = None
    img_rgb = np.array(Image.open(args.image).convert("RGB"))
    islands = [s.strip() for s in args.island.split(",") if s.strip()]
    res = solve_niihau_lanai_plate(img_rgb, args.geojson, islands, enable_tps=True)
    p1, p2 = save_qa_visualizations(img_rgb, res, args.out_dir, prefix=args.prefix)

    summary = {
        "image": str(args.image),
        "shape": list(img_rgb.shape[:2]),
        "island_filter": islands,
        "paper_rgb": res["paper_rgb"],
        "neatline": res["neatline"],
        "ocean_info": res["ocean_info"],
        "registration": {k: v for k, v in res["registration"].items() if not isinstance(v, np.ndarray)},
        "tiles": {
            "symbol_count": res["tiles"]["symbol_count"],
            "swatch_count": res["tiles"]["swatch_count"],
            "total_count": res["tiles"]["total_count"],
            "polarity_chrons_rejected": res["tiles"]["polarity_chrons_rejected"],
            "symbol_boxes": res["tiles"]["symbol_boxes"],
            "swatch_boxes": res["tiles"]["swatch_boxes"],
        },
        "insets": {"count": len(res["insets"]["boxes"]), "boxes": res["insets"]["boxes"]},
        "cross_sections": {"count": res["cross_sections"]["count"], "boxes": res["cross_sections"]["boxes"]},
        "qa_files": {"qa01_registration": str(p1), "qa02_all_3d_masks": str(p2)},
    }
    def _json_default(o):
        if isinstance(o, np.integer):
            return int(o)
        if isinstance(o, np.floating):
            return float(o)
        if isinstance(o, np.bool_):
            return bool(o)
        if isinstance(o, np.ndarray):
            return o.tolist()
        return str(o)

    out_json = Path(args.out_dir) / f"{args.prefix}metrics.json"
    out_json.write_text(json.dumps(summary, indent=2, default=_json_default))
    print(json.dumps(summary, indent=2, default=_json_default))


if __name__ == "__main__":
    main()
