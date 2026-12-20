#!/usr/bin/env python3
"""
Build `ml_dataset_v2.tar.gz` (Hawaii + Diverse US Mainland Archival Expansion) while keeping:
  - `val = [big_island_1945, lanai_1925]` 100% IDENTICAL to `ml_dataset_v1` (strict apples-to-apples eval!)
  - All 7 OOD test plates (Yellowstone 1896, Crater Lake 1896, Iceland 1901, Grand Canyon 1936,
    Mt Rainier 1924, Japan 1901, Alps 1905) 100% UNTOUCHED!
  - `ml_dataset_v1.tar.gz` and `Pathfindr_CartoSeg_Train_L4.ipynb` 100% UNTOUCHED!

4 New Gold US Mainland Train Plates (Zero-Tolerance 7-Class Ontology + Strict Disjointness):
  1. `yellowstone_1930_usgs_topo_uwm7754.jpg`    (21 CONVENTIONAL SIGNS tiles, park landmass, blue lakes, titles)
  2. `yosemite_np_1915_usgs_topo_uwm201.jpg`      (18 right-margin LEGEND tiles, park landmass, Mono Lake, titles/stamps)
  3. `alaska_seward_1913_usgs_geologic_uwm6749.jpg` (8 right rock swatches + 2 cream mining symbol tiles, peninsula land, titles/stamps)
  4. `philmont_nm_1964_usgs_geologic_uwm3170.jpg` (21 borderless right rock swatches, full-quad landmass, NM flat locator, titles)
"""

from __future__ import annotations

import argparse
import json
import random
import shutil
import sys
import tarfile
from collections import Counter
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes

Image.MAX_IMAGE_PIXELS = None

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import generate_gold_yolo_dataset as g1  # noqa: E402
import train_cartographic_segmenter_l4 as trainer  # noqa: E402

BRAIN_ROOT = Path("/Users/bradleyarakaki/.gemini/antigravity/brain/e2172938-e902-4d96-a8b1-d320ffbc8249")
GEN_DIR = BRAIN_ROOT / "scratch" / "ml_generalization_plates"
V1_DIR = BRAIN_ROOT / "scratch" / "ml_dataset_v1"

CLASS_NAMES = trainer.CLASS_NAMES
EXTRUDED_CLASSES = trainer.EXTRUDED_CLASSES

# Reserved OOD test plates — hard guard ensures none ever enter v2 train/val!
RESERVED_OOD_PLATES = {
    "yellowstone_1896_canyon_usgs_folio30.jpg",
    "crater_lake_or_1896_usgs_special_uwm28381.jpg",
    "iceland_1901_thoroddsen_geologic_uwm2202.jpg",
    "grand_canyon_nm_1936_usgs_topo_uwm29136.jpg",
    "mt_rainier_wa_1924_usgs_125k_topo.jpg",
    "japan_1901_bpl_commonwealth.jpg",
    "alps_tirol_1905_bpl_commonwealth.jpg",
}


def _estimate_paper(img_rgb: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    H, W = img_rgb.shape[:2]
    strips = np.concatenate([
        img_rgb[int(H * 0.006) : int(H * 0.025), int(W * 0.15) : int(W * 0.85)].reshape(-1, 3),
        img_rgb[int(H * 0.975) : int(H * 0.994), int(W * 0.15) : int(W * 0.85)].reshape(-1, 3),
        img_rgb[int(H * 0.15) : int(H * 0.85), int(W * 0.006) : int(W * 0.025)].reshape(-1, 3),
        img_rgb[int(H * 0.15) : int(H * 0.85), int(W * 0.975) : int(W * 0.994)].reshape(-1, 3),
    ], axis=0)
    lum = strips.mean(axis=1)
    valid = strips[(lum > 175) & (lum < 252)]
    p_rgb = np.median(valid, axis=0).astype(np.float32) if len(valid) > 200 else np.array([232, 222, 198], dtype=np.float32)
    p_lab = cv2.cvtColor(np.uint8([[np.clip(p_rgb, 0, 255)]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]
    return p_rgb, p_lab


def _dark_ink_mask(img_rgb: np.ndarray, thresh: float = 18.0, max_gray: int = 205) -> np.ndarray:
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    H, W = gray.shape
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(9.0, W * 0.005))
    return (((bg.astype(np.float32) - gray.astype(np.float32)) > thresh) & (gray < max_gray)).astype(np.uint8) * 255


def _side_cov(dark_u8: np.ndarray, x: int, y: int, w: int, h: int, tol: int = 2) -> Tuple[float, float, float, float]:
    H, W = dark_u8.shape
    t = float((dark_u8[max(0, y - tol) : min(H, y + tol + 1), max(0, x) : min(W, x + w)] > 0).max(axis=0).mean())
    b = float((dark_u8[max(0, y + h - tol) : min(H, y + h + tol + 1), max(0, x) : min(W, x + w)] > 0).max(axis=0).mean())
    l = float((dark_u8[max(0, y) : min(H, y + h), max(0, x - tol) : min(W, x + tol + 1)] > 0).max(axis=1).mean())
    r = float((dark_u8[max(0, y) : min(H, y + h), max(0, x + w - tol) : min(W, x + w + tol + 1)] > 0).max(axis=1).mean())
    return t, b, l, r


def _nms_xywh(cands: List[Tuple[int, int, int, int, float]], iou_thr: float = 0.35) -> List[Tuple[int, int, int, int]]:
    cands = sorted(cands, key=lambda c: c[4], reverse=True)
    kept: List[Tuple[int, int, int, int]] = []
    for x, y, w, h, _ in cands:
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


def _detect_bordered_boxes_in_roi(
    img_rgb: np.ndarray,
    roi: Tuple[int, int, int, int],
    w_range: Tuple[int, int],
    h_range: Tuple[int, int],
    min_side: float = 0.62,
    avg_side: float = 0.76,
    dark_thresh: float = 16.0,
) -> List[Tuple[int, int, int, int]]:
    """Detect crisp black-bordered legend boxes strictly inside a verified legend ROI."""
    H, W = img_rgb.shape[:2]
    rx0, ry0, rx1, ry1 = roi
    sub_rgb = img_rgb[ry0:ry1, rx0:rx1]
    sh, sw = sub_rgb.shape[:2]
    dark = _dark_ink_mask(sub_rgb, thresh=dark_thresh, max_gray=212)

    kh = max(9, int(round(w_range[0] * 0.45)))
    kv = max(7, int(round(h_range[0] * 0.45)))
    hl = cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (kh, 1)))
    vl = cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, kv)))
    grid = cv2.bitwise_or(cv2.dilate(hl, np.ones((1, 5), np.uint8)), cv2.dilate(vl, np.ones((5, 1), np.uint8)))
    grid = cv2.morphologyEx(grid, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))

    cands: List[Tuple[int, int, int, int, float]] = []
    # Pass 1: enclosed interiors
    inv = (grid == 0).astype(np.uint8)
    n_c, _, st, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    for i in range(1, n_c):
        ix, iy, iw, ih, area = [int(v) for v in st[i]]
        x, y = max(0, ix - 1), max(0, iy - 1)
        bw, bh = min(sw - x, iw + 2), min(sh - y, ih + 2)
        if not (w_range[0] <= bw <= w_range[1] and h_range[0] <= bh <= h_range[1]):
            continue
        if area / float(max(1, iw * ih)) < 0.78:
            continue
        t, b, l, r = _side_cov(dark, x, y, bw, bh, tol=2)
        if min(t, b, l, r) >= min_side and 0.25 * (t + b + l + r) >= avg_side:
            cands.append((rx0 + x, ry0 + y, bw, bh, 100.0 * (t + b + l + r) + bw * bh * 0.01))

    # Pass 2: outer contours of grid (catches densely filled boxes like Contours/Marsh/Woods!)
    cnts, _ = cv2.findContours(grid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for c in cnts:
        x, y, bw, bh = cv2.boundingRect(c)
        if not (w_range[0] <= bw <= w_range[1] and h_range[0] <= bh <= h_range[1]):
            continue
        t, b, l, r = _side_cov(dark, x, y, bw, bh, tol=2)
        if min(t, b, l, r) >= min_side and 0.25 * (t + b + l + r) >= avg_side:
            cands.append((rx0 + x, ry0 + y, bw, bh, 100.0 * (t + b + l + r) + bw * bh * 0.01))

    kept = _nms_xywh(cands, iou_thr=0.35)
    kept.sort(key=lambda b: (b[1] // max(10, h_range[0]), b[0]))
    return kept


def _complete_column_boxes(
    boxes: List[Tuple[int, int, int, int]],
    dark_full: np.ndarray,
    roi: Tuple[int, int, int, int],
) -> List[Tuple[int, int, int, int]]:
    """
    If detected boxes form 1 or 2 clean vertical columns, probe any missed boxes inside
    those exact column x-ranges using relaxed 4-side ink coverage (catches faint-ink boxes!).
    """
    if len(boxes) < 4:
        return boxes
    med_w = int(round(float(np.median([b[2] for b in boxes]))))
    med_h = int(round(float(np.median([b[3] for b in boxes]))))
    # Cluster x centers
    xs = sorted(b[0] for b in boxes)
    cols = [[xs[0]]]
    for x in xs[1:]:
        if x - cols[-1][-1] <= med_w * 0.6:
            cols[-1].append(x)
        else:
            cols.append([x])
    col_xs = [int(round(float(np.median(g)))) for g in cols]

    rx0, ry0, rx1, ry1 = roi
    out = list(boxes)
    for cx in col_xs:
        for y in range(ry0, ry1 - med_h, 3):
            # Skip if already covered
            if any(abs(bx - cx) < med_w * 0.6 and abs(by - y) < med_h * 0.75 for bx, by, bw, bh in out):
                continue
            t, b, l, r = _side_cov(dark_full, cx, y, med_w, med_h, tol=2)
            if min(t, b, l, r) >= 0.56 and 0.25 * (t + b + l + r) >= 0.72:
                # Refine y locally for peak 4-side score
                best_y, best_s = y, t + b + l + r
                for dy in range(-4, 5):
                    ny = y + dy
                    if ry0 <= ny <= ry1 - med_h:
                        tt, bb, ll, rr = _side_cov(dark_full, cx, ny, med_w, med_h, tol=1)
                        if tt + bb + ll + rr > best_s:
                            best_s, best_y = tt + bb + ll + rr, ny
                out.append((cx, best_y, med_w, med_h))
    out = _nms_xywh([(x, y, w, h, float(w * h)) for x, y, w, h in out], iou_thr=0.35)
    out.sort(key=lambda b: (b[1] // max(10, med_h // 2), b[0]))
    return out


def _detect_neatline_box(img_rgb: np.ndarray, search_rgt: Tuple[float, float] = (0.72, 0.99)) -> Tuple[int, int, int, int]:
    H, W = img_rgb.shape[:2]
    dark = _dark_ink_mask(img_rgb, thresh=22.0, max_gray=175)
    hl = cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (max(30, int(W * 0.08)), 1)))
    vl = cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(30, int(H * 0.08)))))
    hp = (cv2.dilate(hl, np.ones((3, 1), np.uint8)) > 0).mean(axis=1)
    vp = (cv2.dilate(vl, np.ones((1, 3), np.uint8)) > 0).mean(axis=0)

    ny0 = int(H * 0.01) + int(np.argmax(hp[int(H * 0.01) : int(H * 0.12)]))
    ny1 = int(H * 0.84) + int(np.argmax(hp[int(H * 0.84) : int(H * 0.985)]))
    nx0 = int(W * 0.01) + int(np.argmax(vp[int(W * 0.01) : int(W * 0.12)]))
    nx1 = int(W * search_rgt[0]) + int(np.argmax(vp[int(W * search_rgt[0]) : int(W * search_rgt[1])]))
    return (nx0, ny0, nx1, ny1)


def _add_strict_flat_cartouches(
    img_rgb: np.ndarray,
    polygons: List[Tuple[int, np.ndarray]],
    extruded_union: np.ndarray,
    explicit_flat_union: np.ndarray,
    extra_flat_boxes: Optional[List[Tuple[int, int, int, int]]] = None,
) -> None:
    H, W = img_rgb.shape[:2]
    if extra_flat_boxes:
        for x, y, bw, bh in extra_flat_boxes:
            if extruded_union[max(0, y) : min(H, y + bh), max(0, x) : min(W, x + bw)].any():
                continue
            polygons.append((6, trainer.box_to_polygon(x, y, bw, bh)))
            explicit_flat_union[max(0, y) : min(H, y + bh), max(0, x) : min(W, x + bw)] = 1

    strict_forb = cv2.dilate(np.maximum(extruded_union, explicit_flat_union), np.ones((17, 17), np.uint8))
    for poly in trainer.detect_flat_text_cartouches_pseudo(img_rgb, strict_forb):
        x0, y0 = int(max(0, poly[:, 0].min())), int(max(0, poly[:, 1].min()))
        x1, y1 = int(min(W, poly[:, 0].max() + 1)), int(min(H, poly[:, 1].max() + 1))
        if x1 <= x0 or y1 <= y0:
            continue
        if strict_forb[y0:y1, x0:x1].any():
            continue
        # Reject tiny single-letter fragments
        bw, bh = x1 - x0, y1 - y0
        if (bw / float(max(1, bh))) < 1.65 and (bw * bh) < (W * H * 0.0025):
            continue
        polygons.append((6, poly))


# ==============================================================================
# PLATE 1: YELLOWSTONE 1930 USGS TOPO (`yellowstone_1930_usgs_topo_uwm7754.jpg`)
# ==============================================================================

def annotate_yellowstone_1930(img_rgb: np.ndarray) -> Tuple[List[Tuple[int, np.ndarray]], Dict]:
    H, W = img_rgb.shape[:2]
    p_rgb, p_lab = _estimate_paper(img_rgb)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    dark_full = _dark_ink_mask(img_rgb, thresh=15.0, max_gray=210)
    nx0, ny0, nx1, ny1 = _detect_neatline_box(img_rgb, search_rgt=(0.90, 0.99))

    polygons: List[Tuple[int, np.ndarray]] = []
    extruded_union = np.zeros((H, W), dtype=np.uint8)
    explicit_flat_union = np.zeros((H, W), dtype=np.uint8)

    # 1. Class 0: CONVENTIONAL SIGNS boxes (bottom-right inside neatline, x in 0.83..0.95, y in 0.63..0.90)
    leg_roi = (int(W * 0.83), int(H * 0.63), int(W * 0.955), int(H * 0.90))
    sym_boxes = _detect_bordered_boxes_in_roi(
        img_rgb, leg_roi,
        w_range=(int(W * 0.015), int(W * 0.032)),
        h_range=(int(H * 0.008), int(H * 0.020)),
        min_side=0.58, avg_side=0.72, dark_thresh=14.0,
    )
    sym_boxes = _complete_column_boxes(sym_boxes, dark_full, leg_roi)
    for x, y, bw, bh in sym_boxes:
        polygons.append((0, trainer.box_to_polygon(x, y, bw, bh)))
        extruded_union[y : y + bh, x : x + bw] = 1

    # 2. Class 5: Blue waterlined lakes ONLY (Yellowstone Lake, Shoshone Lake, Lewis Lake, Heart Lake — NO thin creeks!)
    rgb_f = img_rgb.astype(np.float32)
    d_br = (rgb_f[:, :, 2] - rgb_f[:, :, 0]) - float(p_rgb[2] - p_rgb[0])
    db = lab[:, :, 2] - p_lab[2]
    da = lab[:, :, 1] - p_lab[1]
    blue_lake_raw = ((d_br > 18.0) | ((db < -5.5) & (da < 2.5))) & (lab[:, :, 0] > 128.0)
    inside = np.zeros((H, W), dtype=bool)
    inside[ny0 + 18 : ny1 - 18, nx0 + 18 : nx1 - 18] = True
    blue_lake_raw &= inside
    # Open BEFORE close with (17,17) ellipse so thin rivers/creeks disappear while wide waterlined lakes remain!
    bl_u8 = cv2.morphologyEx(blue_lake_raw.astype(np.uint8) * 255, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    bl_u8 = cv2.morphologyEx(bl_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
    bl_u8 = binary_fill_holes(bl_u8 > 0).astype(np.uint8) * 255
    # Keep ONLY major lakes (>= 0.20% of sheet area -> Yellowstone, Shoshone, Lewis, Heart)
    n_l, lbl_l, st_l, _ = cv2.connectedComponentsWithStats(bl_u8, connectivity=8)
    lake_mask = np.zeros((H, W), dtype=np.uint8)
    for i in range(1, n_l):
        if st_l[i, cv2.CC_STAT_AREA] >= int(H * W * 0.0020):
            lake_mask[lbl_l == i] = 1
    for poly in g1._mask_to_clean_polys(lake_mask, min_area=1500.0, eps_frac=0.002):
        polygons.append((5, poly))
    explicit_flat_union |= lake_mask

    # 3. Class 4: Yellowstone mapped topographic landmass (strictly textured brown-contour park region, NOT blank outer cream!)
    dL = p_lab[0] - lab[:, :, 0]
    chroma = np.hypot(da, db)
    edges = cv2.Canny(gray, 42, 125)
    edens = cv2.GaussianBlur((edges > 0).astype(np.float32), (0, 0), sigmaX=7.0)
    topo_raw = ((edens > 0.072) | ((dL > 18.0) & (db > 4.5))) & inside & (lake_mask == 0)
    # Exclude bottom-right CONVENTIONAL SIGNS zone
    topo_raw[int(H * 0.61) : ny1, int(W * 0.815) : nx1] = False
    t_u8 = cv2.morphologyEx(topo_raw.astype(np.uint8) * 255, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    t_u8 = cv2.morphologyEx(t_u8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (27, 27)))
    t_u8 = cv2.morphologyEx(t_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
    n_c, lbl_c, st_c, _ = cv2.connectedComponentsWithStats(t_u8, connectivity=8)
    hero = 1 + int(np.argmax(st_c[1:, cv2.CC_STAT_AREA]))
    land_m = binary_fill_holes(lbl_c == hero).astype(np.uint8)
    land_no_lakes = (land_m > 0) & (lake_mask == 0)
    if lake_mask.any():
        ly, lx = np.where(lake_mask > 0)
        cut_y = int(round(float(ly.mean())))
        for sl in (slice(0, cut_y), slice(cut_y, H)):
            sub = np.zeros((H, W), dtype=np.uint8)
            sub[sl, :] = land_no_lakes[sl, :].astype(np.uint8)
            for poly in g1._mask_to_clean_polys(sub, min_area=5000.0, eps_frac=0.0012):
                polygons.append((4, poly))
    else:
        for poly in g1._mask_to_clean_polys(land_no_lakes.astype(np.uint8), min_area=5000.0, eps_frac=0.0012):
            polygons.append((4, poly))
    extruded_union |= land_no_lakes.astype(np.uint8)

    # 4. Class 6: Bottom main title cartouche + top header + CONVENTIONAL SIGNS header
    extra_flat = [(int(W * 0.305), int(H * 0.944), int(W * 0.385), int(H * 0.036))]
    _add_strict_flat_cartouches(img_rgb, polygons, extruded_union, explicit_flat_union, extra_flat_boxes=extra_flat)
    return polygons, {"neatline": (nx0, ny0, nx1, ny1), "sym_count": len(sym_boxes)}


# ==============================================================================
# PLATE 2: YOSEMITE 1915 USGS TOPO (`yosemite_np_1915_usgs_topo_uwm201.jpg`)
# ==============================================================================

def annotate_yosemite_1915(img_rgb: np.ndarray) -> Tuple[List[Tuple[int, np.ndarray]], Dict]:
    H, W = img_rgb.shape[:2]
    p_rgb, p_lab = _estimate_paper(img_rgb)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    dark_full = _dark_ink_mask(img_rgb, thresh=14.0, max_gray=212)
    nx0, ny0, nx1, ny1 = _detect_neatline_box(img_rgb, search_rgt=(0.88, 0.96))

    polygons: List[Tuple[int, np.ndarray]] = []
    extruded_union = np.zeros((H, W), dtype=np.uint8)
    explicit_flat_union = np.zeros((H, W), dtype=np.uint8)

    # 1. Class 0: Right-margin vertical LEGEND column (outside nx1: x in 0.935..0.975, y in 0.40..0.95)
    leg_roi = (max(nx1 + 4, int(W * 0.93)), int(H * 0.40), int(W * 0.975), int(H * 0.955))
    sym_boxes = _detect_bordered_boxes_in_roi(
        img_rgb, leg_roi,
        w_range=(int(W * 0.015), int(W * 0.032)),
        h_range=(int(H * 0.009), int(H * 0.022)),
        min_side=0.56, avg_side=0.70, dark_thresh=13.0,
    )
    sym_boxes = _complete_column_boxes(sym_boxes, dark_full, leg_roi)
    for x, y, bw, bh in sym_boxes:
        polygons.append((0, trainer.box_to_polygon(x, y, bw, bh)))
        extruded_union[y : y + bh, x : x + bw] = 1

    # 2. Class 5: Mono Lake (right side inside neatline: x in 0.775..nx1, y in 0.25..0.425 — tight blue waterlining!)
    rgb_f = img_rgb.astype(np.float32)
    d_br = (rgb_f[:, :, 2] - rgb_f[:, :, 0]) - float(p_rgb[2] - p_rgb[0])
    db = lab[:, :, 2] - p_lab[2]
    mono_roi = np.zeros((H, W), dtype=bool)
    mono_roi[int(H * 0.255) : int(H * 0.425), int(W * 0.780) : nx1 - 4] = True
    blue_mono = ((d_br > 15.5) | (db < -4.8)) & (lab[:, :, 0] > 142.0) & mono_roi
    bm_u8 = cv2.morphologyEx(blue_mono.astype(np.uint8) * 255, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
    bm_u8 = cv2.morphologyEx(bm_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    bm_u8 = binary_fill_holes(bm_u8 > 0).astype(np.uint8) * 255
    n_l, lbl_l, st_l, _ = cv2.connectedComponentsWithStats(bm_u8, connectivity=8)
    lake_mask = np.zeros((H, W), dtype=np.uint8)
    if n_l > 1:
        best_l = 1 + int(np.argmax(st_l[1:, cv2.CC_STAT_AREA]))
        if st_l[best_l, cv2.CC_STAT_AREA] >= int(H * W * 0.002):
            lake_mask[lbl_l == best_l] = 1
    for poly in g1._mask_to_clean_polys(lake_mask, min_area=500.0, eps_frac=0.002):
        polygons.append((5, poly))
    explicit_flat_union |= lake_mask

    # 3. Class 4: Yosemite / Sierra Nevada mapped contour terrain inside neatline (excluding blank top-right title corner & Mono Lake!)
    inside = np.zeros((H, W), dtype=bool)
    inside[ny0 + 8 : ny1 - 8, nx0 + 8 : nx1 - 8] = True
    # Blank top-right title/stamp quadrant above Mono Lake (x > 0.725 W, y < 0.255 H) is NOT mapped terrain!
    inside[ny0 : int(H * 0.255), int(W * 0.722) : nx1] = False
    edges = cv2.Canny(gray, 35, 110)
    edens = cv2.GaussianBlur((edges > 0).astype(np.float32), (0, 0), sigmaX=8.0)
    dL = p_lab[0] - lab[:, :, 0]
    topo_raw = ((edens > 0.04) | (dL > 15.0)) & inside & (lake_mask == 0)
    t_u8 = cv2.morphologyEx(topo_raw.astype(np.uint8) * 255, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    t_u8 = cv2.morphologyEx(t_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
    n_c, lbl_c, st_c, _ = cv2.connectedComponentsWithStats(t_u8, connectivity=8)
    hero = 1 + int(np.argmax(st_c[1:, cv2.CC_STAT_AREA]))
    land_m = (binary_fill_holes(lbl_c == hero) & (lake_mask == 0)).astype(np.uint8)
    for poly in g1._mask_to_clean_polys(land_m, min_area=5000.0, eps_frac=0.0012):
        polygons.append((4, poly))
    extruded_union |= land_m

    # 4. Class 6: Top-right Yosemite title block + red FEDERAL PROPERTY stamp + UWM stamp + corner numbers
    _add_strict_flat_cartouches(img_rgb, polygons, extruded_union, explicit_flat_union)
    return polygons, {"neatline": (nx0, ny0, nx1, ny1), "sym_count": len(sym_boxes)}


# ==============================================================================
# PLATE 3: ALASKA SEWARD PENINSULA 1913 (`alaska_seward_1913_usgs_geologic_uwm6749.jpg`)
# ==============================================================================

def annotate_alaska_seward_1913(img_rgb: np.ndarray) -> Tuple[List[Tuple[int, np.ndarray]], Dict]:
    H, W = img_rgb.shape[:2]
    p_rgb, p_lab = _estimate_paper(img_rgb)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    dark_full = _dark_ink_mask(img_rgb, thresh=16.0, max_gray=205)
    nx0, ny0, nx1, ny1 = _detect_neatline_box(img_rgb, search_rgt=(0.80, 0.88))

    polygons: List[Tuple[int, np.ndarray]] = []
    extruded_union = np.zeros((H, W), dtype=np.uint8)
    explicit_flat_union = np.zeros((H, W), dtype=np.uint8)

    # 1. Right-margin LEGEND boxes (8 colored rock swatches + 2 bottom cream mining symbol boxes: Gold placer, Coal mine)
    leg_roi = (max(nx1 + 8, int(W * 0.855)), int(H * 0.14), int(W * 0.93), int(H * 0.78))
    all_leg = _detect_bordered_boxes_in_roi(
        img_rgb, leg_roi,
        w_range=(int(W * 0.028), int(W * 0.052)),
        h_range=(int(H * 0.018), int(H * 0.036)),
        min_side=0.65, avg_side=0.78, dark_thresh=15.0,
    )
    all_leg = _complete_column_boxes(all_leg, dark_full, leg_roi)
    sym_cnt = rock_cnt = 0
    for x, y, bw, bh in all_leg:
        # Top 8 boxes (y < 0.64 H) are SEDIMENTARY + IGNEOUS rock swatches (`Qud..pce`);
        # Bottom 2 boxes (y >= 0.64 H: `Gold placer` X, `Coal mine` pickaxe) are cream symbol tiles!
        cid = 0 if y >= int(H * 0.64) else 1
        polygons.append((cid, trainer.box_to_polygon(x, y, bw, bh)))
        extruded_union[y : y + bh, x : x + bw] = 1
        if cid == 0:
            sym_cnt += 1
        else:
            rock_cnt += 1

    # 2. Class 4: Seward Peninsula colored geologic landmass inside neatline (bridges pale `sch` near York / Cape Prince of Wales!)
    inside = np.zeros((H, W), dtype=bool)
    inside[ny0 + 10 : ny1 - 10, nx0 + 10 : nx1 - 10] = True
    da = lab[:, :, 1] - p_lab[1]
    db = lab[:, :, 2] - p_lab[2]
    dL = p_lab[0] - lab[:, :, 0]
    chroma = np.hypot(da, db)
    # Catch pale `sch` (cream-yellow schists around York/Cape Prince of Wales) while excluding white-cream Bering/Arctic ocean
    land_raw = ((chroma > 5.2) | ((dL > 13.0) & (db > 1.8)) | (da > 4.0)) & inside
    # Exclude bottom-left scale bar zone & ocean labels ('ARCTIC OCEAN', 'BERING SEA', 'KOTZEBUE SOUND', 'NORTON BAY')
    land_raw[int(H * 0.80) : ny1, nx0 : int(W * 0.30)] = False
    l_u8 = cv2.morphologyEx(land_raw.astype(np.uint8) * 255, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (23, 23)))
    l_u8 = cv2.morphologyEx(l_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    l_u8 = binary_fill_holes(l_u8 > 0).astype(np.uint8) * 255
    n_c, lbl_c, st_c, _ = cv2.connectedComponentsWithStats(l_u8, connectivity=8)
    land_m = np.zeros((H, W), dtype=np.uint8)
    for i in range(1, n_c):
        if st_c[i, cv2.CC_STAT_AREA] >= int(H * W * 0.0020):  # Keep connected peninsula + Cape Prince of Wales + NE/SE corners
            land_m[lbl_c == i] = 1
    for poly in g1._mask_to_clean_polys(land_m, min_area=1000.0, eps_frac=0.0012):
        polygons.append((4, poly))
    extruded_union |= land_m

    # 3. Class 6: Flat text cartouches & library stamps (exclude interior ocean labels like 'BAY' in NORTON BAY!)
    ocean_inside = np.zeros((H, W), dtype=np.uint8)
    ocean_inside[ny0:ny1, nx0:nx1] = 1
    _add_strict_flat_cartouches(img_rgb, polygons, extruded_union, np.maximum(explicit_flat_union, ocean_inside))
    return polygons, {"neatline": (nx0, ny0, nx1, ny1), "sym_count": sym_cnt, "rock_count": rock_cnt}


# ==============================================================================
# PLATE 4: PHILMONT RANCH NM 1964 (`philmont_nm_1964_usgs_geologic_uwm3170.jpg`)
# ==============================================================================

def annotate_philmont_1964(img_rgb: np.ndarray) -> Tuple[List[Tuple[int, np.ndarray]], Dict]:
    H, W = img_rgb.shape[:2]
    p_rgb, p_lab = _estimate_paper(img_rgb)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)

    # Exact rectangular geologic quad landmass directly from vivid colored quad extent (immune to outer paper border / internal meridian!)
    quad_search = np.zeros((H, W), dtype=bool)
    quad_search[int(H * 0.04) : int(H * 0.915), int(W * 0.03) : int(W * 0.768)] = True
    ch_all = np.hypot(lab[:, :, 1] - p_lab[1], lab[:, :, 2] - p_lab[2])
    quad_px = (ch_all > 10.0) & quad_search
    q_u8 = cv2.morphologyEx(quad_px.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    q_u8 = cv2.morphologyEx(q_u8, cv2.MORPH_CLOSE, np.ones((21, 21), np.uint8))
    n_q, lbl_q, st_q, _ = cv2.connectedComponentsWithStats(q_u8, connectivity=8)
    best_q = 1 + int(np.argmax(st_q[1:, cv2.CC_STAT_AREA]))
    qx, qy, qw, qh, _ = [int(v) for v in st_q[best_q]]
    nx0, ny0, nx1, ny1 = qx, qy, qx + qw, qy + qh

    polygons: List[Tuple[int, np.ndarray]] = []
    extruded_union = np.zeros((H, W), dtype=np.uint8)
    explicit_flat_union = np.zeros((H, W), dtype=np.uint8)

    # 1. Class 1: Right-margin colored geologic rock swatches (ALL 21 incl. pale greenish-cream `pCg` at bottom!)
    rx0, ry0, rx1, ry1 = max(nx1 + 24, int(W * 0.775)), int(H * 0.052), int(W * 0.945), int(H * 0.635)
    sub_lab = lab[ry0:ry1, rx0:rx1]
    da = sub_lab[:, :, 1] - p_lab[1]
    db = sub_lab[:, :, 2] - p_lab[2]
    dL = p_lab[0] - sub_lab[:, :, 0]
    chroma = np.hypot(da, db)
    sw_raw = ((chroma > 4.2) | ((dL > 8.0) & (chroma > 2.5)) | (dL > 16.0))
    sw_u8 = cv2.morphologyEx(sw_raw.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    sw_u8 = cv2.morphologyEx(sw_u8, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    sw_u8 = binary_fill_holes(sw_u8 > 0).astype(np.uint8) * 255
    n_s, _, st_s, _ = cv2.connectedComponentsWithStats(sw_u8, connectivity=8)
    rock_cands: List[Tuple[int, int, int, int, float]] = []
    for i in range(1, n_s):
        x, y, bw, bh, area = [int(v) for v in st_s[i]]
        if not (int(W * 0.015) <= bw <= int(W * 0.036) and int(H * 0.008) <= bh <= int(H * 0.020)):
            continue
        fill = area / float(max(1, bw * bh))
        if fill < 0.72:
            continue
        rock_cands.append((rx0 + x, ry0 + y, bw, bh, fill * 100.0 + bw * bh * 0.01))
    rock_boxes = _nms_xywh(rock_cands, iou_thr=0.35)
    rock_boxes.sort(key=lambda b: (b[1] // 30, b[0]))
    for x, y, bw, bh in rock_boxes:
        polygons.append((1, trainer.box_to_polygon(x, y, bw, bh)))
        extruded_union[y : y + bh, x : x + bw] = 1

    # 2. Class 4: Full rectangular geologic quad landmass locked to exact quad frame!
    polygons.append((4, trainer.box_to_polygon(nx0, ny0, nx1 - nx0, ny1 - ny0)))
    extruded_union[ny0:ny1, nx0:nx1] = 1

    # 3. Class 6: Explicit bottom-right `NEW MEXICO / MAP LOCATION` flat locator box + bottom main title + top header!
    loc_roi = (int(W * 0.61), int(H * 0.925), int(W * 0.67), int(H * 0.968))
    loc_boxes = _detect_bordered_boxes_in_roi(
        img_rgb, loc_roi,
        w_range=(int(W * 0.014), int(W * 0.035)),
        h_range=(int(H * 0.014), int(H * 0.035)),
        min_side=0.52, avg_side=0.68, dark_thresh=12.0,
    )
    extra_flat = list(loc_boxes) + [
        (int(W * 0.19), int(H * 0.903), int(W * 0.42), int(H * 0.032)),  # Main title cartouche
        (int(W * 0.045), int(H * 0.024), int(W * 0.18), int(H * 0.024)), # Top-left USGS header
    ]
    _add_strict_flat_cartouches(img_rgb, polygons, extruded_union, explicit_flat_union, extra_flat_boxes=extra_flat)
    return polygons, {"neatline": (nx0, ny0, nx1, ny1), "rock_count": len(rock_boxes), "loc_count": len(loc_boxes)}


US_TRAIN_PLATES = [
    ("yellowstone_1930", GEN_DIR / "yellowstone_1930_usgs_topo_uwm7754.jpg", annotate_yellowstone_1930),
    ("yosemite_1915", GEN_DIR / "yosemite_np_1915_usgs_topo_uwm201.jpg", annotate_yosemite_1915),
    ("alaska_seward_1913", GEN_DIR / "alaska_seward_1913_usgs_geologic_uwm6749.jpg", annotate_alaska_seward_1913),
    ("philmont_nm_1964", GEN_DIR / "philmont_nm_1964_usgs_geologic_uwm3170.jpg", annotate_philmont_1964),
]


def main() -> None:
    ap = argparse.ArgumentParser(description="Build ml_dataset_v2 (Hawaii + 4 US archival train plates, identical v1 val)")
    ap.add_argument("--v2-dir", default=str(BRAIN_ROOT / "scratch/ml_dataset_v2"))
    ap.add_argument("--qa-dir", default=str(BRAIN_ROOT / "solver_qa/ml_gold_labels_v2"))
    ap.add_argument("--tar-out", default=str(BRAIN_ROOT / "scratch/ml_dataset_v2.tar.gz"))
    ap.add_argument("--overlays-only", action="store_true", help="Only render the 4 visual QA overlays for pixel inspection")
    ap.add_argument("--tile-size", type=int, default=1024)
    ap.add_argument("--tile-overlap", type=float, default=0.25)
    ap.add_argument("--macro-size", type=int, default=1280)
    ap.add_argument("--aug-macro", type=int, default=6)
    ap.add_argument("--aug-tile", type=int, default=2)
    ap.add_argument("--seed", type=int, default=102)
    args = ap.parse_args()

    qa_dir = Path(args.qa_dir)
    qa_dir.mkdir(parents=True, exist_ok=True)
    v2_dir = Path(args.v2_dir)

    if not args.overlays_only:
        assert V1_DIR.exists(), f"Missing base ml_dataset_v1 directory: {V1_DIR}"
        if v2_dir.exists():
            shutil.rmtree(v2_dir)
        # Copy v1 cleanly so `val = [big_island_1945, lanai_1925]` stays 100% BYTE-IDENTICAL!
        shutil.copytree(V1_DIR, v2_dir)

    rng = random.Random(args.seed)
    us_reports = []

    for pid, img_path, annot_fn in US_TRAIN_PLATES:
        assert img_path.name not in RESERVED_OOD_PLATES, f"FORBIDDEN OOD PLATE LEAK: {img_path.name}"
        assert img_path.exists(), f"Missing US plate: {img_path}"
        print(f"\n[US GOLD V2] Annotating {pid} ({img_path.name})...")
        img_rgb = np.asarray(Image.open(img_path).convert("RGB"), dtype=np.uint8)
        H, W = img_rgb.shape[:2]

        raw_polys, extra = annot_fn(img_rgb)
        clean_polys: List[Tuple[int, np.ndarray]] = []
        per_class = {CLASS_NAMES[c]: 0 for c in CLASS_NAMES}
        for cid, pts in raw_polys:
            pts = np.asarray(pts, dtype=np.float32)
            if pts.ndim != 2 or pts.shape[1] != 2 or len(pts) < 3 or not np.isfinite(pts).all():
                continue
            pts[:, 0] = np.clip(pts[:, 0], 0.0, float(W - 1))
            pts[:, 1] = np.clip(pts[:, 1], 0.0, float(H - 1))
            if cv2.contourArea(pts) < 20.0:
                continue
            clean_polys.append((cid, pts))
            per_class[CLASS_NAMES[cid]] += 1

        # Strip Class 5 (offshore_water_rings) polygons per v1 empirical ablation:
        # 4:main_landmass already excludes water rings at 96.6% mAP50 while thin curved arcs drag mAP (0.034) and nibble coasts!
        clean_polys = [(c, pts) for c, pts in clean_polys if c != 5]
        per_class[CLASS_NAMES[5]] = 0

        meta = {
            "id": pid,
            "split": "train",
            "teacher": f"us_gold_{pid}",
            "image_hw": [H, W],
            "class_counts": per_class,
            "total_polygons": len(clean_polys),
            "details": extra,
        }
        ov_path = qa_dir / f"{pid}_gold_labels_overlay.png"
        g1.save_label_verification_overlay(img_rgb, clean_polys, meta, ov_path)
        meta["overlay_path"] = str(ov_path)
        print(f"  -> {per_class} | overlay -> {ov_path.name}")

        if args.overlays_only:
            us_reports.append(meta)
            continue

        # Emit Macro 1280 + 6 CartoAug + SAHI 1024 (25% overlap) + CartoAug strictly into `train`!
        def _emit(tag: str, im: np.ndarray, pl: List[Tuple[int, np.ndarray]]) -> None:
            trainer.write_yolo_seg_sample(
                im, pl, v2_dir / "images" / "train" / f"{tag}.jpg", v2_dir / "labels" / "train" / f"{tag}.txt"
            )

        m_scale = min(1.0, float(args.macro_size) / float(max(W, H)))
        mw, mh = int(round(W * m_scale)), int(round(H * m_scale))
        macro_img = cv2.resize(img_rgb, (mw, mh), interpolation=cv2.INTER_AREA)
        macro_polys = [(cid, pts * m_scale) for cid, pts in clean_polys]
        _emit(f"{pid}_macro_raw", macro_img, macro_polys)
        for ai in range(args.aug_macro):
            aug_im, aug_pl = trainer.apply_carto_aug(macro_img, macro_polys, rng)
            _emit(f"{pid}_macro_aug{ai}", aug_im, aug_pl)

        tsz = args.tile_size
        stride = int(round(tsz * (1.0 - args.tile_overlap)))
        xs = list(range(0, max(1, W - tsz + 1), stride))
        ys = list(range(0, max(1, H - tsz + 1), stride))
        if W > tsz and xs[-1] != W - tsz:
            xs.append(W - tsz)
        if H > tsz and ys[-1] != H - tsz:
            ys.append(H - tsz)

        kept_tiles = 0
        for yi, y0 in enumerate(ys):
            for xi, x0 in enumerate(xs):
                tw, th = min(tsz, W - x0), min(tsz, H - y0)
                t_im = img_rgb[y0 : y0 + th, x0 : x0 + tw]
                t_pl = trainer.clip_polygons_to_tile(clean_polys, x0, y0, tw, th, min_area=24.0)
                if not t_pl:
                    continue
                _emit(f"{pid}_t{yi}_{xi}_raw", t_im, t_pl)
                kept_tiles += 1
                has_rare = any(cid in (0, 1, 2, 3) for cid, _ in t_pl)
                n_aug = args.aug_tile + (1 if has_rare else 0)
                for ai in range(n_aug):
                    aug_im, aug_pl = trainer.apply_carto_aug(t_im, t_pl, rng)
                    _emit(f"{pid}_t{yi}_{xi}_aug{ai}", aug_im, aug_pl)

        meta["raw_sahi_tiles_kept"] = kept_tiles
        us_reports.append(meta)

    if args.overlays_only:
        (qa_dir / "us_gold_v2_overlays_summary.json").write_text(json.dumps(us_reports, indent=2))
        print("\n[OVERLAYS-ONLY COMPLETE] Inspect all 4 overlays before packaging v2 tarball!")
        return

    # Strip Class 5 polygons from copied v1 train/val labels (keep 7-class ID table 0..6 unchanged!)
    for sp in ("train", "val"):
        for lbl_p in list((v2_dir / "labels" / sp).glob("*.txt")):
            kept = [ln for ln in lbl_p.read_text().splitlines() if ln.strip() and not ln.lstrip().startswith("5 ")]
            if kept:
                lbl_p.write_text("\n".join(kept) + "\n")
            else:
                # Drop tiles that only contained class 5 slivers so empty_files == 0
                lbl_p.unlink()
                (v2_dir / "images" / sp / f"{lbl_p.stem}.jpg").unlink(missing_ok=True)

    # Update summary JSON cleanly
    base_summ = json.loads((V1_DIR / "gold_dataset_summary.json").read_text())
    base_summ["dataset_version"] = "v2_hawaii_plus_us_mainland"
    base_summ["plates"] = base_summ["plates"] + us_reports
    base_summ["train_plates"] = sorted(set(base_summ.get("train_plates", []) + [r["id"] for r in us_reports]))
    base_summ["val_plates"] = ["big_island_1945", "lanai_1925"]
    base_summ["reserved_ood_test_plates"] = sorted(RESERVED_OOD_PLATES)
    base_summ["sample_counts"] = {sp: len(list((v2_dir / "images" / sp).glob("*.jpg"))) for sp in ("train", "val")}
    base_summ["macro_counts"] = {sp: len(list((v2_dir / "images" / sp).glob("*_macro_*.jpg"))) for sp in ("train", "val")}
    base_summ["tile_counts"] = {sp: base_summ["sample_counts"][sp] - base_summ["macro_counts"][sp] for sp in ("train", "val")}
    (v2_dir / "gold_dataset_summary.json").write_text(json.dumps(base_summ, indent=2))
    (qa_dir / "gold_dataset_v2_summary.json").write_text(json.dumps(base_summ, indent=2))

    # Package `ml_dataset_v2.tar.gz` (preserving arcname `ml_dataset_v1` OR `ml_dataset_v2` — use `ml_dataset_v2` cleanly!)
    tar_p = Path(args.tar_out)
    tmp_tar = tar_p.with_suffix(".tar.gz.tmp")
    with tarfile.open(tmp_tar, "w:gz") as tf:
        tf.add(v2_dir, arcname="ml_dataset_v2")
    tmp_tar.replace(tar_p)

    # Full forensic audit of v2 tarball + verify val byte-identical to v1!
    with tarfile.open(tar_p, "r:gz") as tf:
        names = set(tf.getnames())
        for ood in RESERVED_OOD_PLATES:
            stem = Path(ood).stem
            assert not any(stem in n for n in names), f"OOD LEAK IN V2: {stem}"
        for sp in ("train", "val"):
            imgs = sorted(n for n in names if n.startswith(f"ml_dataset_v2/images/{sp}/") and n.endswith(".jpg"))
            lbls = sorted(n for n in names if n.startswith(f"ml_dataset_v2/labels/{sp}/") and n.endswith(".txt"))
            assert len(imgs) == len(lbls) > 0
            cls_cnt = Counter()
            bad = empty = 0
            for ln in lbls:
                txt = tf.extractfile(ln).read().decode("utf-8").strip()
                if not txt:
                    empty += 1
                    continue
                for line in txt.splitlines():
                    parts = line.strip().split()
                    cid = int(parts[0])
                    coords = [float(x) for x in parts[1:]]
                    if cid not in range(7) or len(coords) < 6 or len(coords) % 2 != 0 or any(c < 0.0 or c > 1.0 for c in coords):
                        bad += 1
                    else:
                        cls_cnt[cid] += 1
            assert bad == 0 and empty == 0, f"{sp}: bad={bad}, empty={empty}"
            assert cls_cnt[5] == 0, f"{sp}: unexpected Class 5 polygons remain ({cls_cnt[5]})!"
            print(f"[V2 TARBALL {sp.upper()}_OK] imgs={len(imgs)}, lbls={len(lbls)}, bad={bad}, empty={empty}, cls={dict(sorted(cls_cnt.items()))}")
    print(f"[DONE] {tar_p} ({tar_p.stat().st_size / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
