#!/usr/bin/env python3
"""
Classical 1850 Copperplate Constellation Engraving Pipeline
===========================================================
Sources Stellarium `modern` star-anchored classical illustrations (Johan Meuris,
Free Art License) with exact 3-star Hipparcos anchors, extracts spare, luminous
1850 Asa Smith / Muir Way single-line copperplate vector strokes (primary outer
silhouette contours + skeletonized interior drapery/anatomical/facial ink lines),
projects every stroke via exact spherical gnomonic anchor fitting -> tonight's
Maui stereographic sky disc (importing `scripts/celestial_ephemeris.py`), and
exports:
  - output/celestial-heavens/data/constellation_vectors.json
  - output/celestial-heavens/data/constellation_ink_mask_1024.png
  - output/celestial-heavens/qa/constellation_art_qa.png
  - output/celestial-heavens/qa/constellation_art_hero_zooms.png
"""

from __future__ import annotations

import csv
import json
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np
import requests
from PIL import Image, ImageDraw
from skimage.measure import find_contours
from skimage.morphology import skeletonize

# Import authoritative shared projection module from Astro Engineer
REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))
from celestial_ephemeris import (  # noqa: E402
    clip_polyline_to_disc,
    precess_j2000_to_date,
    ra_dec_to_disc,
)

# Paths
DATA_DIR = REPO_ROOT / "output" / "celestial-heavens" / "data"
QA_DIR = REPO_ROOT / "output" / "celestial-heavens" / "qa"
ART_DIR = DATA_DIR / "constellation_art"
EPHEMERIS_PATH = DATA_DIR / "maui_2026_12_13_2111.json"
HYG_CSV_PATH = DATA_DIR / "raw" / "hygdata_v41.csv"
OUTPUT_JSON_PATH = DATA_DIR / "constellation_vectors.json"
OUTPUT_MASK_PATH = DATA_DIR / "constellation_ink_mask_1024.png"
QA_FULL_PATH = QA_DIR / "constellation_art_qa.png"
QA_ZOOMS_PATH = QA_DIR / "constellation_art_hero_zooms.png"

STELLARIUM_RAW_BASE = (
    "https://raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/modern"
)

# Stroke visual weights (mm on 16x20" sheet, R_disc = 158.5 mm)
STROKE_WIDTH_MM = {
    "primary_contour": 0.24,
    "secondary": 0.18,
    "fine_detail": 0.12,
}

# Horizon clip radius (just inside inner horizon rim r = 1.0)
CLIP_RADIUS = 0.992

# Maximum allowed anchor affine anisotropy (T2-M3: hard gate <= 1.15)
MAX_ANCHOR_ANISOTROPY = 1.12


# =============================================================================
# 1. ASSET DOWNLOAD & CACHING
# =============================================================================

def ensure_stellarium_assets() -> Dict[str, Any]:
    """Download and cache Stellarium modern index.json + all 85 illustrations."""
    ill_dir = ART_DIR / "illustrations"
    ill_dir.mkdir(parents=True, exist_ok=True)
    index_path = ART_DIR / "index.json"

    if not index_path.exists() or index_path.stat().st_size < 1000:
        r = requests.get(f"{STELLARIUM_RAW_BASE}/index.json", timeout=30)
        r.raise_for_status()
        index_path.write_bytes(r.content)

    index_data = json.loads(index_path.read_text(encoding="utf-8"))
    files = [
        c["image"]["file"]
        for c in index_data["constellations"]
        if c.get("image") and c["image"].get("file")
    ]

    def _download(rel: str) -> str:
        dest = ART_DIR / rel
        if dest.exists() and dest.stat().st_size > 100:
            return "cached"
        dest.parent.mkdir(parents=True, exist_ok=True)
        resp = requests.get(f"{STELLARIUM_RAW_BASE}/{rel}", timeout=30)
        resp.raise_for_status()
        dest.write_bytes(resp.content)
        return "downloaded"

    with ThreadPoolExecutor(max_workers=12) as pool:
        statuses = list(pool.map(_download, files))
    n_dl = sum(1 for s in statuses if s == "downloaded")
    print(f"[art] Stellarium modern assets ready: {len(files)} illustrations ({n_dl} newly downloaded)")
    return index_data


# =============================================================================
# 2. COMPLETE HIPPARCOS ANCHOR CATALOG (EPHEMERIS + HYG v4.1 FALLBACK)
# =============================================================================

def build_anchor_hip_catalog(
    ephemeris: Dict[str, Any],
    required_hips: set[int],
) -> Dict[int, Dict[str, float]]:
    """
    Resolve of-date (ra_deg, dec_deg) and disc (u, v) for every required
    Hipparcos anchor star, using ephemeris['hip_lookup'] first and falling back
    to HYG v4.1 CSV + exact IAU precession for any below-horizon anchor star.
    """
    meta = ephemeris["metadata"]
    lst_deg = float(meta["lst_deg"])
    lat_deg = float(meta["lat_deg"])
    jd_utc = float(meta["jd_utc"])
    hl = ephemeris.get("hip_lookup", {})

    catalog: Dict[int, Dict[str, float]] = {}
    missing: set[int] = set()

    for hip in required_hips:
        entry = hl.get(str(hip))
        if entry is not None:
            catalog[hip] = {
                "ra_deg": float(entry["ra_deg"]),
                "dec_deg": float(entry["dec_deg"]),
                "ra_j2000_deg": float(entry["ra_j2000_deg"]),
                "dec_j2000_deg": float(entry["dec_j2000_deg"]),
                "u": float(entry["u"]),
                "v": float(entry["v"]),
                "alt_deg": float(entry["alt_deg"]),
                "az_deg": float(entry["az_deg"]),
            }
        else:
            missing.add(hip)

    if missing and HYG_CSV_PATH.exists():
        with HYG_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                hip_str = (row.get("hip") or "").strip()
                if not hip_str:
                    continue
                try:
                    hip_id = int(float(hip_str))
                except ValueError:
                    continue
                if hip_id not in missing:
                    continue
                ra_j2000_deg = float(row["ra"]) * 15.0  # HYG ra is in hours
                dec_j2000_deg = float(row["dec"])
                ra_date, dec_date = precess_j2000_to_date(ra_j2000_deg, dec_j2000_deg, jd_utc)
                u, v, alt_deg, az_deg = ra_dec_to_disc(
                    ra_date, dec_date, lst_deg, lat_deg, jd_utc=None
                )
                catalog[hip_id] = {
                    "ra_deg": ra_date,
                    "dec_deg": dec_date,
                    "ra_j2000_deg": ra_j2000_deg,
                    "dec_j2000_deg": dec_j2000_deg,
                    "u": u,
                    "v": v,
                    "alt_deg": alt_deg,
                    "az_deg": az_deg,
                }
                missing.discard(hip_id)
                if not missing:
                    break

    if missing:
        print(f"[art] WARNING: {len(missing)} anchor HIPs still unresolved: {sorted(missing)[:10]}")
    else:
        print(f"[art] Resolved 100% ({len(catalog)}/{len(required_hips)}) anchor HIP stars (ephemeris + HYG fallback)")
    return catalog


# =============================================================================
# 3. 1850 COPPERPLATE SINGLE-LINE ENGRAVING EXTRACTION
# =============================================================================

def chaikin_smooth(pts: np.ndarray, iterations: int = 1, closed: bool = False) -> np.ndarray:
    """Apply Chaikin corner-cutting subdivision for silky copperplate burin curves."""
    pts = np.asarray(pts, dtype=np.float64)
    if len(pts) < 3 or iterations <= 0:
        return pts
    for _ in range(iterations):
        if closed:
            p0 = pts
            p1 = np.roll(pts, -1, axis=0)
            q = 0.75 * p0 + 0.25 * p1
            r = 0.25 * p0 + 0.75 * p1
            out = np.empty((len(pts) * 2, 2), dtype=np.float64)
            out[0::2] = q
            out[1::2] = r
            pts = out
        else:
            p0 = pts[:-1]
            p1 = pts[1:]
            q = 0.75 * p0 + 0.25 * p1
            r = 0.25 * p0 + 0.75 * p1
            out = np.empty((len(pts) * 2, 2), dtype=np.float64)
            out[0] = pts[0]
            out[1:-1:2] = q
            out[2:-1:2] = r
            out[-1] = pts[-1]
            pts = out
    return pts


def rdp_simplify(pts: np.ndarray, eps: float, closed: bool = False) -> np.ndarray:
    """Ramer-Douglas-Peucker simplification via OpenCV approxPolyDP."""
    pts = np.asarray(pts, dtype=np.float64)
    if len(pts) <= 2:
        return pts
    c = pts.astype(np.float32).reshape(-1, 1, 2)
    approx = cv2.approxPolyDP(c, eps, closed)
    return approx.reshape(-1, 2).astype(np.float64)


def trace_skeleton_graph(
    skel: np.ndarray,
    min_spur_len: int = 12,
    min_stroke_len: int = 14,
) -> List[Tuple[np.ndarray, bool]]:
    """
    Trace a 1px boolean skeleton into long, continuous, tangent-aligned polylines:
      1. Decompose 8-connected graph at branch/end nodes (degree != 2).
      2. Prune short noisy branch spurs & tiny junction micro-cycles.
      3. Merge branches across junctions by minimum turning angle (continuation).
      4. Bridge tiny collinear gaps (<= 6.5 px) where thin ink briefly faded.
    """
    ys, xs = np.where(skel)
    if len(ys) == 0:
        return []
    pts_set = set(zip(ys.tolist(), xs.tolist()))
    adj: Dict[Tuple[int, int], List[Tuple[int, int]]] = {}
    nbrs8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
    for p in pts_set:
        y, x = p
        adj[p] = [(y + dy, x + dx) for dy, dx in nbrs8 if (y + dy, x + dx) in pts_set]

    nodes = {p for p, ns in adj.items() if len(ns) != 2}
    visited_edges: set[Tuple[Tuple[int, int], Tuple[int, int]]] = set()
    segments: List[List[Tuple[int, int]]] = []

    def ek(a: Tuple[int, int], b: Tuple[int, int]):
        return (a, b) if a < b else (b, a)

    for start in nodes:
        for nxt in adj[start]:
            k = ek(start, nxt)
            if k in visited_edges:
                continue
            path = [start, nxt]
            visited_edges.add(k)
            cur, prev = nxt, start
            while cur not in nodes:
                cands = [q for q in adj[cur] if q != prev]
                if not cands:
                    break
                q = cands[0]
                k2 = ek(cur, q)
                if k2 in visited_edges:
                    break
                visited_edges.add(k2)
                path.append(q)
                prev, cur = cur, q
            segments.append(path)

    for p in pts_set:
        if p in nodes:
            continue
        for nxt in adj[p]:
            k = ek(p, nxt)
            if k in visited_edges:
                continue
            path = [p, nxt]
            visited_edges.add(k)
            cur, prev = nxt, p
            while True:
                cands = [q for q in adj[cur] if q != prev]
                if not cands:
                    break
                q = cands[0]
                k2 = ek(cur, q)
                if k2 in visited_edges:
                    if q == path[0]:
                        path.append(q)
                    break
                visited_edges.add(k2)
                path.append(q)
                prev, cur = cur, q
            segments.append(path)

    deg = {p: len(ns) for p, ns in adj.items()}
    kept: List[List[Tuple[int, int]]] = []
    for seg in segments:
        s0, s1 = seg[0], seg[-1]
        is_spur = (
            (deg.get(s0, 0) >= 3 and deg.get(s1, 0) == 1)
            or (deg.get(s1, 0) >= 3 and deg.get(s0, 0) == 1)
        )
        if is_spur and len(seg) < min_spur_len:
            continue
        if s0 == s1 and len(seg) < 18:
            continue
        kept.append(seg)

    def tangent(seg: List[Tuple[int, int]], at_end: int) -> np.ndarray:
        k = min(7, len(seg) - 1)
        if k < 1:
            return np.array([1.0, 0.0])
        if at_end == 0:
            v = np.array([seg[k][1] - seg[0][1], seg[k][0] - seg[0][0]], dtype=float)
        else:
            v = np.array([seg[-1 - k][1] - seg[-1][1], seg[-1 - k][0] - seg[-1][0]], dtype=float)
        n = float(np.linalg.norm(v))
        return v / n if n > 1e-6 else np.array([1.0, 0.0])

    # Merge branches across shared nodes by smoothest tangent continuation
    merged = [list(s) for s in kept]
    active = [True] * len(merged)
    changed = True
    while changed:
        changed = False
        node_inc: Dict[Tuple[int, int], List[Tuple[int, int]]] = {}
        for i, seg in enumerate(merged):
            if not active[i] or len(seg) < 2 or seg[0] == seg[-1]:
                continue
            node_inc.setdefault(seg[0], []).append((i, 0))
            node_inc.setdefault(seg[-1], []).append((i, 1))
        for _, inc in node_inc.items():
            if len(inc) < 2:
                continue
            best_pair = None
            best_dot = -0.30
            for a_i in range(len(inc)):
                for b_i in range(a_i + 1, len(inc)):
                    i1, e1 = inc[a_i]
                    i2, e2 = inc[b_i]
                    if i1 == i2 or not active[i1] or not active[i2]:
                        continue
                    dot = float(np.dot(tangent(merged[i1], e1), tangent(merged[i2], e2)))
                    if dot < best_dot:
                        best_dot = dot
                        best_pair = (i1, e1, i2, e2)
            if best_pair is not None:
                i1, e1, i2, e2 = best_pair
                s1, s2 = merged[i1], merged[i2]
                if e1 == 0:
                    s1 = s1[::-1]
                if e2 == 1:
                    s2 = s2[::-1]
                merged[i1] = s1 + s2[1:]
                active[i2] = False
                changed = True
                break

    # Bridge tiny collinear gaps (<= 6.5px)
    changed = True
    while changed:
        changed = False
        ends = []
        for i, seg in enumerate(merged):
            if not active[i] or len(seg) < 6 or seg[0] == seg[-1]:
                continue
            ends.append((i, 0, np.array([seg[0][1], seg[0][0]], float), -tangent(seg, 0)))
            ends.append((i, 1, np.array([seg[-1][1], seg[-1][0]], float), -tangent(seg, 1)))
        best = None
        best_dist = 1e9
        for a in range(len(ends)):
            i1, e1, p1, out1 = ends[a]
            for b in range(a + 1, len(ends)):
                i2, e2, p2, out2 = ends[b]
                if i1 == i2:
                    continue
                dv = p2 - p1
                dist = float(np.linalg.norm(dv))
                if dist < 1e-6 or dist > 6.5:
                    continue
                u = dv / dist
                if float(np.dot(out1, u)) > 0.65 and float(np.dot(out2, -u)) > 0.65:
                    if dist < best_dist:
                        best_dist = dist
                        best = (i1, e1, i2, e2)
        if best is not None:
            i1, e1, i2, e2 = best
            s1, s2 = merged[i1], merged[i2]
            if e1 == 0:
                s1 = s1[::-1]
            if e2 == 1:
                s2 = s2[::-1]
            merged[i1] = s1 + s2
            active[i2] = False
            changed = True

    polylines: List[Tuple[np.ndarray, bool]] = []
    for i, seg in enumerate(merged):
        if not active[i] or len(seg) < min_stroke_len:
            continue
        pts = np.array([[p[1], p[0]] for p in seg], dtype=np.float64)
        closed = len(seg) > 8 and math.hypot(pts[0, 0] - pts[-1, 0], pts[0, 1] - pts[-1, 1]) <= 2.5
        if closed:
            pts = pts[:-1]
        polylines.append((pts, closed))
    return polylines


def _clean_horologium_dial(
    ink_mask: np.ndarray,
    scale: float,
) -> List[Tuple[np.ndarray, bool, str]]:
    """
    M4 Fix: Clean cramped, inverted micro-numerals inside Horologium's small
    clock dial annulus (which appear garbled/backwards when inverted in the
    southern sky) while preserving the outer baroque case, circular dial bezel,
    hands, pendulum rod, and star bob, and adding 12 crisp classical engraved
    radial hour ticks.
    Coordinates below are in Horologium's native 256x256 pixel space, scaled
    automatically by `scale` to working resolution.
    """
    h2, w2 = ink_mask.shape
    cx, cy = 182.5 * scale, 71.5 * scale
    r_in = 28.0 * scale
    r_out = 46.5 * scale

    yy, xx = np.ogrid[:h2, :w2]
    rr = np.hypot(xx - cx, yy - cy)
    annulus = (rr >= r_in) & (rr <= r_out)

    # Protect the two clock hands from being erased inside the annulus
    hand_mask = np.zeros_like(ink_mask)
    p_hub = (int(round(179.0 * scale)), int(round(72.5 * scale)))
    p_hr = (int(round(174.0 * scale)), int(round(36.0 * scale)))
    p_min = (int(round(226.0 * scale)), int(round(77.5 * scale)))
    pad = max(3, int(round(6.0 * scale)))
    cv2.line(hand_mask, p_hub, p_hr, 1, thickness=pad * 2)
    cv2.line(hand_mask, p_hub, p_min, 1, thickness=pad * 2)

    ink_mask[annulus & (hand_mask == 0)] = 0

    # Generate 12 crisp classical radial copperplate hour tick marks (original pixel space)
    ticks: List[Tuple[np.ndarray, bool, str]] = []
    cx0, cy0 = 182.5, 71.5
    base_angle = math.radians(-56.0)  # XII position on horlogium.png
    for k in range(12):
        ang = base_angle + k * (math.pi / 6.0)
        ca, sa = math.cos(ang), math.sin(ang)
        is_cardinal = (k % 3 == 0)
        r0 = 37.5 if is_cardinal else 39.5
        r1 = 44.5
        # Keep clear of the minute hand tip near 3 o'clock (ang ~ +6 deg)
        tx_mid = cx0 + 41.0 * ca
        ty_mid = cy0 + 41.0 * sa
        if math.hypot(tx_mid - 222.0, ty_mid - 77.0) < 7.0:
            continue
        pts = np.array(
            [[cx0 + r0 * ca, cy0 + r0 * sa], [cx0 + r1 * ca, cy0 + r1 * sa]],
            dtype=np.float64,
        )
        ticks.append((pts, False, "fine_detail"))
    return ticks


def extract_copperplate_strokes(
    img_path: Path,
) -> Tuple[Tuple[int, int], List[Tuple[np.ndarray, bool, str]]]:
    """
    Extract museum-grade 1850 copperplate single-line vector strokes from a
    Stellarium `modern` PNG illustration:
      - Layer 1 (`primary_contour`): Clean outer silhouette & genuine cutout contours.
      - Layer 2 (`secondary` & `fine_detail`): Normalized morphological black-hat
        interior ink strokes, skeletonized to exact 1px centerlines, smoothed.
    Returns ((orig_w, orig_h), [(pts_px, closed, weight), ...]) in original pixel coords.
    """
    im = Image.open(img_path).convert("L")
    orig_w, orig_h = im.size
    scale = 1024.0 / max(orig_w, orig_h)
    w2, h2 = int(round(orig_w * scale)), int(round(orig_h * scale))
    L = np.array(im.resize((w2, h2), Image.Resampling.LANCZOS), dtype=np.float32)

    # --- Layer 1: Hysteresis silhouette mask ---
    fg_strong = (L > 13).astype(np.uint8)
    fg_weak = (L > 6).astype(np.uint8)
    _, w_lbl = cv2.connectedComponents(fg_weak, connectivity=8)
    keep_w = set(np.unique(w_lbl[fg_strong > 0])) - {0}
    raw_fg = np.isin(w_lbl, list(keep_w)).astype(np.uint8)

    k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    closed_fg = cv2.morphologyEx(raw_fg, cv2.MORPH_CLOSE, k_close)

    # Fill ONLY small enclosed dark-ink pockets; keep genuine background cutouts
    inv = 1 - closed_fg
    num_lbl, labels, stats, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    fg_area = max(1, int(closed_fg.sum()))
    filled_fg = closed_fg.copy()
    border_labels = (
        set(np.unique(labels[0, :]))
        | set(np.unique(labels[-1, :]))
        | set(np.unique(labels[:, 0]))
        | set(np.unique(labels[:, -1]))
    )
    for lbl in range(1, num_lbl):
        if lbl in border_labels:
            continue
        if stats[lbl, cv2.CC_STAT_AREA] < 0.004 * fg_area:
            filled_fg[labels == lbl] = 1

    # Remove tiny detached floating specs
    num_fg, fg_lbls, fg_stats, _ = cv2.connectedComponentsWithStats(filled_fg, connectivity=8)
    clean_fg = np.zeros_like(filled_fg)
    max_comp = max([fg_stats[l, cv2.CC_STAT_AREA] for l in range(1, num_fg)], default=0)
    min_comp = min(130, max(30, int(0.006 * max_comp)))
    for lbl in range(1, num_fg):
        if fg_stats[lbl, cv2.CC_STAT_AREA] >= min_comp:
            clean_fg[fg_lbls == lbl] = 1

    fg_smooth = cv2.GaussianBlur(clean_fg.astype(np.float32), (0, 0), 1.25)
    contours = find_contours(fg_smooth, 0.5)

    primary_strokes: List[Tuple[np.ndarray, bool, str]] = []
    for c in contours:
        if len(c) < 28:
            continue
        pts = np.column_stack([c[:, 1], c[:, 0]])
        closed = math.hypot(pts[0, 0] - pts[-1, 0], pts[0, 1] - pts[-1, 1]) < 3.5
        if closed:
            pts = pts[:-1]
        pts = rdp_simplify(pts, 1.6, closed=closed)
        if len(pts) < 4:
            continue
        pts = chaikin_smooth(pts, iterations=1, closed=closed)
        primary_strokes.append((pts / scale, closed, "primary_contour"))

    # --- Layer 2: Interior ink strokes via normalized morphological black-hat ---
    k_erode = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    interior_mask = cv2.erode(clean_fg, k_erode)

    k_bh1 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
    k_bh2 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29))
    local_bg = np.maximum(
        cv2.morphologyEx(L, cv2.MORPH_CLOSE, k_bh1),
        cv2.morphologyEx(L, cv2.MORPH_CLOSE, k_bh2),
    )
    valley_abs = local_bg - L
    valley_rel = valley_abs / np.maximum(local_bg, 36.0)

    strong = (valley_rel > 0.40) & (valley_abs > 15.0) & (interior_mask > 0)
    weak = (valley_rel > 0.24) & (valley_abs > 9.0) & (interior_mask > 0)

    _, iw_lbl = cv2.connectedComponents(weak.astype(np.uint8), connectivity=8)
    s_lbls = set(np.unique(iw_lbl[strong])) - {0}
    ink_mask = np.isin(iw_lbl, list(s_lbls)).astype(np.uint8)

    k_tiny = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    ink_mask = cv2.morphologyEx(ink_mask, cv2.MORPH_CLOSE, k_tiny)
    ink_mask = cv2.morphologyEx(ink_mask, cv2.MORPH_OPEN, k_tiny)

    extra_strokes: List[Tuple[np.ndarray, bool, str]] = []
    if img_path.name == "horlogium.png":
        extra_strokes = _clean_horologium_dial(ink_mask, scale)

    # Fill tiny pinholes inside thick dark strokes so skeleton stays clean single-line
    inv_ink = 1 - ink_mask
    n_h, h_lbl, h_stats, _ = cv2.connectedComponentsWithStats(inv_ink, connectivity=4)
    b_h = (
        set(np.unique(h_lbl[0, :]))
        | set(np.unique(h_lbl[-1, :]))
        | set(np.unique(h_lbl[:, 0]))
        | set(np.unique(h_lbl[:, -1]))
    )
    for lbl in range(1, n_h):
        if lbl not in b_h and h_stats[lbl, cv2.CC_STAT_AREA] < 55:
            ink_mask[h_lbl == lbl] = 1

    dist_map = cv2.distanceTransform(ink_mask, cv2.DIST_L2, 5)
    skel = skeletonize(ink_mask > 0)
    raw_lines = trace_skeleton_graph(skel, min_spur_len=12, min_stroke_len=15)

    interior_strokes: List[Tuple[np.ndarray, bool, str]] = []
    for pts, closed in raw_lines:
        xs_i = np.clip(np.round(pts[:, 0]).astype(int), 0, w2 - 1)
        ys_i = np.clip(np.round(pts[:, 1]).astype(int), 0, h2 - 1)
        mean_r = float(np.mean(dist_map[ys_i, xs_i]))
        diffs = np.diff(pts, axis=0)
        arc_len = float(np.sum(np.hypot(diffs[:, 0], diffs[:, 1])))
        if arc_len < 15.0:
            continue
        pts_s = rdp_simplify(pts, 1.6, closed=closed)
        if len(pts_s) < 2:
            continue
        if len(pts_s) >= 3:
            pts_s = chaikin_smooth(pts_s, iterations=1, closed=closed)
        weight = "secondary" if (arc_len > 55.0 and mean_r > 2.0) else "fine_detail"
        interior_strokes.append((pts_s / scale, closed, weight))

    return (orig_w, orig_h), primary_strokes + interior_strokes + extra_strokes


# =============================================================================
# 4. EXACT SPHERICAL GNOMONIC 3-STAR ANCHOR PROJECTION -> MAUI DISC
# =============================================================================

def _radec_to_vec(ra_deg: float, dec_deg: float) -> np.ndarray:
    ra = math.radians(ra_deg)
    dec = math.radians(dec_deg)
    cd = math.cos(dec)
    return np.array([cd * math.cos(ra), cd * math.sin(ra), math.sin(dec)], dtype=np.float64)


def _vec_to_radec(v: np.ndarray) -> Tuple[float, float]:
    n = float(np.linalg.norm(v))
    if n < 1e-12:
        return 0.0, 0.0
    x, y, z = v / n
    ra = math.degrees(math.atan2(y, x)) % 360.0
    dec = math.degrees(math.asin(max(-1.0, min(1.0, z))))
    return ra, dec


def fit_spherical_anchor_transform(
    anchors: List[Dict[str, Any]],
    hip_catalog: Dict[int, Dict[str, float]],
) -> Optional[Dict[str, Any]]:
    """
    Fit the exact spherical gnomonic tangent-plane affine transform mapping
    Stellarium illustration pixels (px, py) -> celestial sphere unit vectors -> (RA, Dec).
    """
    px_pts = []
    vecs = []
    anchor_meta = []

    for a in anchors:
        hip = int(a["hip"])
        if hip not in hip_catalog:
            return None
        star = hip_catalog[hip]
        px_pts.append([float(a["pos"][0]), float(a["pos"][1])])
        v = _radec_to_vec(star["ra_deg"], star["dec_deg"])
        vecs.append(v)
        anchor_meta.append((hip, [float(a["pos"][0]), float(a["pos"][1])], star, v))

    vecs_arr = np.array(vecs, dtype=np.float64)
    center = np.sum(vecs_arr, axis=0)
    cn = float(np.linalg.norm(center))
    if cn < 1e-8:
        return None
    center /= cn

    # Construct orthonormal tangent basis (e_u, e_v) at `center`
    ref = np.array([0.0, 0.0, 1.0]) if abs(center[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    e_u = np.cross(ref, center)
    e_u /= float(np.linalg.norm(e_u))
    e_v = np.cross(center, e_u)
    e_v /= float(np.linalg.norm(e_v))

    # Project 3 anchor stars onto gnomonic tangent plane
    tan_pts = []
    for v in vecs_arr:
        denom = float(np.dot(v, center))
        if denom <= 0.05:
            return None
        p_tan = v / denom - center
        tan_pts.append([float(np.dot(p_tan, e_u)), float(np.dot(p_tan, e_v))])

    # Solve initial 3-point 2D affine: [px, py, 1] @ M = [s, t]
    px_arr = np.array(px_pts, dtype=np.float64)
    P = np.column_stack([px_arr, np.ones(3)])
    T = np.array(tan_pts, dtype=np.float64)
    if abs(float(np.linalg.det(P))) < 1e-6:
        return None
    M_raw = np.linalg.solve(P, T)  # shape (3, 2)

    # T2-M3 Regularization: SVD-clamped bounded-anisotropy Procrustes fit
    # Keeps exact 0.0 deg anchor error when raw_aniso <= MAX_ANCHOR_ANISOTROPY,
    # and smoothly pulls high-shear thin-triangle solves toward area/shape-preserving
    # similarity so anisotropy NEVER exceeds MAX_ANCHOR_ANISOTROPY (<= 1.12 < 1.15).
    U_svd, S_svd, Vt_svd = np.linalg.svd(M_raw[:2, :])
    raw_anisotropy = float(S_svd[0] / max(S_svd[1], 1e-12))
    if raw_anisotropy > MAX_ANCHOR_ANISOTROPY:
        r_clamped = MAX_ANCHOR_ANISOTROPY
        B_shape = U_svd @ np.diag([math.sqrt(r_clamped), 1.0 / math.sqrt(r_clamped)]) @ Vt_svd
        px_mean = np.mean(px_arr, axis=0)
        t_mean = np.mean(T, axis=0)
        P_c = px_arr - px_mean
        T_c = T - t_mean
        PB = P_c @ B_shape
        denom_s = float(np.sum(PB * PB))
        s_opt = float(np.sum(PB * T_c) / max(denom_s, 1e-12))
        A_reg = s_opt * B_shape
        t_reg = t_mean - px_mean @ A_reg
        M = np.vstack([A_reg, t_reg])
    else:
        M = M_raw

    sv_final = np.linalg.svd(M[:2, :], compute_uv=False)
    anisotropy = float(sv_final[0] / max(sv_final[1], 1e-12))
    assert anisotropy <= 1.15, f"Regularized anisotropy exceeded 1.15: {anisotropy:.4f}"

    # Verify anchor round-trip errors in degrees
    verified = []
    for hip, pxy, star, v_true in anchor_meta:
        st = np.array([pxy[0], pxy[1], 1.0]) @ M
        v_fit = center + st[0] * e_u + st[1] * e_v
        v_fit /= float(np.linalg.norm(v_fit))
        dot = max(-1.0, min(1.0, float(np.dot(v_true, v_fit))))
        err_deg = math.degrees(math.acos(dot))
        verified.append({
            "hip": hip,
            "px": pxy,
            "ra_deg": round(star["ra_deg"], 5),
            "dec_deg": round(star["dec_deg"], 5),
            "disc": [round(star["u"], 5), round(star["v"], 5)],
            "alt_deg": round(star["alt_deg"], 3),
            "err_deg": round(err_deg, 6),
        })
    rms_deg = math.sqrt(sum(v["err_deg"] ** 2 for v in verified) / max(1, len(verified)))

    return {
        "center": center,
        "e_u": e_u,
        "e_v": e_v,
        "M": M,
        "raw_anisotropy": raw_anisotropy,
        "anisotropy": anisotropy,
        "rms_deg": rms_deg,
        "verified": verified,
    }


def project_px_polyline_to_disc(
    pts_px: np.ndarray,
    xform: Dict[str, Any],
    lst_deg: float,
    lat_deg: float,
    closed: bool,
) -> List[Tuple[List[List[float]], bool]]:
    """
    Map a pixel-space polyline through spherical gnomonic transform -> (RA, Dec)
    -> Maui stereographic disc (u, v), clipping cleanly at r <= CLIP_RADIUS.
    Returns list of (clipped_points, is_closed).
    """
    if len(pts_px) < 2:
        return []

    # If closed, append first vertex for seamless clipping & detect if loop stays intact
    work = np.vstack([pts_px, pts_px[0:1]]) if closed else pts_px

    # Vectorized gnomonic -> 3D unit vector -> (RA, Dec)
    ones = np.ones((len(work), 1), dtype=np.float64)
    st = np.hstack([work, ones]) @ xform["M"]  # (N, 2)
    vecs = (
        xform["center"][None, :]
        + st[:, 0:1] * xform["e_u"][None, :]
        + st[:, 1:2] * xform["e_v"][None, :]
    )
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    vecs = vecs / np.maximum(norms, 1e-12)

    disc_pts: List[Tuple[float, float]] = []
    all_inside = True
    for i in range(len(vecs)):
        ra_d, dec_d = _vec_to_radec(vecs[i])
        u, v, _, _ = ra_dec_to_disc(ra_d, dec_d, lst_deg, lat_deg, jd_utc=None)
        if math.hypot(u, v) > CLIP_RADIUS:
            all_inside = False
        disc_pts.append((u, v))

    # Fast path if entire loop stays inside CLIP_RADIUS
    if closed and all_inside:
        ring = [[round(u, 5), round(v, 5)] for (u, v) in disc_pts[:-1]]
        return [(ring, True)] if len(ring) >= 3 else []

    clipped_segs = clip_polyline_to_disc(disc_pts, r_max=CLIP_RADIUS, max_step=0.35)
    out: List[Tuple[List[List[float]], bool]] = []
    for seg in clipped_segs:
        if len(seg) < 2:
            continue
        # Check if an originally closed loop somehow ended up closed
        is_c = (
            closed
            and len(clipped_segs) == 1
            and len(seg) >= 4
            and math.hypot(seg[0][0] - seg[-1][0], seg[0][1] - seg[-1][1]) < 1e-3
        )
        if is_c:
            out.append((seg[:-1], True))
        else:
            out.append((seg, False))
    return out


# =============================================================================
# 5. MAIN PIPELINE + INK MASK + HIGH-RES VISUAL QA RENDERERS
# =============================================================================

def render_ink_mask(constellations: List[Dict[str, Any]], size: int = 1024) -> None:
    """
    Export crisp 1024x1024 grayscale ink-occupancy mask for Typography Director.
    Coordinate convention:
      col x = (u + 1) / 2 * (size - 1)   (u = -1 East left, u = +1 West right)
      row y = (1 - v) / 2 * (size - 1)   (v = +1 North top, v = -1 South bottom)
    """
    img = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(img)
    s = (size - 1) * 0.5
    for c in constellations:
        for st in c["strokes"]:
            pts = st["points"]
            if len(pts) < 2:
                continue
            xy = [((u + 1.0) * s, (1.0 - v) * s) for u, v in pts]
            if st["closed"]:
                xy.append(xy[0])
            lw = 2 if st["weight"] == "primary_contour" else 1
            draw.line(xy, fill=255, width=lw, joint="curve")
    img.save(OUTPUT_MASK_PATH)
    print(f"[art] Saved typography ink-occupancy mask: {OUTPUT_MASK_PATH}")


def render_qa_overlays(
    constellations: List[Dict[str, Any]],
    ephemeris: Dict[str, Any],
) -> None:
    """
    Render:
      1) Full-disc 2400x2400 visual QA overlay (`constellation_art_qa.png`)
         with warm charcoal ground, cream copperplate engravings, real stars,
         and red verified anchor markers.
      2) 4-panel close-up hero verification sheet (`constellation_art_hero_zooms.png`)
         inspecting exact anatomical star alignments (Orion, Taurus, Perseus,
         Auriga, Gemini, Cassiopeia, Andromeda, Pegasus, Canis Major).
    """
    QA_DIR.mkdir(parents=True, exist_ok=True)
    bg = (30, 31, 29)  # #1e1f1d warm charcoal
    col_p = (231, 224, 207)  # #e7e0cf antique cream
    col_s = (206, 199, 182)
    col_f = (176, 169, 154)

    def _draw_sky_region(
        size: int,
        u_center: float,
        v_center: float,
        half_span: float,
        show_anchors: bool = True,
        show_star_names: bool = False,
        stroke_scale: float = 1.0,
    ) -> Image.Image:
        im = Image.new("RGB", (size, size), bg)
        draw = ImageDraw.Draw(im)

        def to_px(u: float, v: float) -> Tuple[float, float]:
            px = (u - (u_center - half_span)) / (2.0 * half_span) * size
            py = ((v_center + half_span) - v) / (2.0 * half_span) * size
            return px, py

        # Draw horizon circle (r = 1.0) and clip circle (r = 0.992)
        if half_span >= 0.95:
            x0, y0 = to_px(-1.0, 1.0)
            x1, y1 = to_px(1.0, -1.0)
            draw.ellipse([x0, y0, x1, y1], outline=(110, 105, 95), width=2)
            x0c, y0c = to_px(-CLIP_RADIUS, CLIP_RADIUS)
            x1c, y1c = to_px(CLIP_RADIUS, -CLIP_RADIUS)
            draw.ellipse([x0c, y0c, x1c, y1c], outline=(65, 63, 58), width=1)

        # Draw subtle constellation engraving strokes
        for c in constellations:
            for st in c["strokes"]:
                pts = st["points"]
                if len(pts) < 2:
                    continue
                xy = [to_px(u, v) for u, v in pts]
                if st["closed"]:
                    xy.append(xy[0])
                w = st["weight"]
                if w == "primary_contour":
                    col = col_p
                    lw = max(1, int(round(2.0 * stroke_scale)))
                elif w == "secondary":
                    col = col_s
                    lw = max(1, int(round(1.5 * stroke_scale)))
                else:
                    col = col_f
                    lw = max(1, int(round(1.0 * stroke_scale)))
                draw.line(xy, fill=col, width=lw, joint="curve")

        # Draw real stars from ephemeris (mag <= 5.5) with dark knockout halos!
        for s in ephemeris["stars"]:
            mag = float(s["mag"])
            if mag > 5.5:
                continue
            u, v = float(s["u"]), float(s["v"])
            if abs(u - u_center) > half_span * 1.05 or abs(v - v_center) > half_span * 1.05:
                continue
            px, py = to_px(u, v)
            r_star = max(1.2, (5.6 - mag) * 1.35 * stroke_scale)
            # Dark knockout halo like Asa Smith / Blender Architect spec
            if mag <= 3.5:
                rh = r_star + 2.5 * stroke_scale
                draw.ellipse([px - rh, py - rh, px + rh, py + rh], fill=bg)
            star_col = (255, 224, 130) if mag <= 2.2 else (245, 240, 225)
            draw.ellipse([px - r_star, py - r_star, px + r_star, py + r_star], fill=star_col)
            if show_star_names and s.get("proper") and mag <= 2.35:
                draw.text((px + r_star + 3, py - 6), s["proper"], fill=(255, 215, 110))

        # Draw verified anchor stars as tiny red target rings
        if show_anchors:
            for c in constellations:
                for a in c["anchor_stars_verified"]:
                    au, av = a["disc"]
                    if math.hypot(au, av) > 1.0:
                        continue
                    if abs(au - u_center) > half_span or abs(av - v_center) > half_span:
                        continue
                    px, py = to_px(au, av)
                    rr = 5.0 * stroke_scale
                    draw.ellipse([px - rr, py - rr, px + rr, py + rr], outline=(235, 70, 65), width=2)

        # Constellation names at centroid
        for c in constellations:
            cu, cv = c["centroid_disc"]
            if abs(cu - u_center) > half_span * 0.95 or abs(cv - v_center) > half_span * 0.95:
                continue
            px, py = to_px(cu, cv)
            draw.text((px - 18, py - 6), c["name"].upper(), fill=(140, 200, 175))

        return im

    # 1. Full sky disc QA (2400x2400)
    full_im = _draw_sky_region(2400, 0.0, 0.0, 1.04, show_anchors=True, show_star_names=False, stroke_scale=1.0)
    d = ImageDraw.Draw(full_im)
    d.text((30, 24), "MAUI SKY 2026-12-13 21:11 HST — 1850 COPPERPLATE CONSTELLATION ART QA (RED = VERIFIED HIP ANCHORS, GOLD = REAL STARS)", fill=(231, 224, 207))
    d.text((1190, 16), "N", fill=(231, 224, 207))
    d.text((1190, 2368), "S", fill=(231, 224, 207))
    d.text((18, 1192), "E", fill=(231, 224, 207))
    d.text((2368, 1192), "W", fill=(231, 224, 207))
    full_im.save(QA_FULL_PATH)
    print(f"[art] Saved full-disc QA overlay: {QA_FULL_PATH}")

    # 2. 4-panel close-up hero verification zooms (2200x2200)
    # Find centroids of key hero regions dynamically from our projected constellations!
    by_abbr = {c["abbr"]: c for c in constellations}

    def region_center(abbrs: List[str], default: Tuple[float, float]) -> Tuple[float, float]:
        pts = [by_abbr[a]["centroid_disc"] for a in abbrs if a in by_abbr]
        if not pts:
            return default
        return float(np.mean([p[0] for p in pts])), float(np.mean([p[1] for p in pts]))

    panels = [
        ("ORION + TAURUS + LEPUS (E-SE)", *region_center(["Ori", "Tau"], (-0.42, -0.10)), 0.34),
        ("PERSEUS + AURIGA + GEMINI (ZENITH-NE)", *region_center(["Per", "Aur"], (-0.30, 0.25)), 0.34),
        ("CASSIOPEIA + ANDROMEDA + PEGASUS (NW)", *region_center(["Cas", "And", "Peg"], (0.30, 0.32)), 0.38),
        ("CANIS MAJOR + MONOCEROS + ERIDANUS (SE-S)", *region_center(["CMa", "Lep", "Col"], (-0.52, -0.45)), 0.36),
    ]
    tile = 1100
    sheet = Image.new("RGB", (tile * 2, tile * 2), bg)
    for idx, (title, uc, vc, span) in enumerate(panels):
        sub = _draw_sky_region(tile, uc, vc, span, show_anchors=True, show_star_names=True, stroke_scale=1.2)
        sd = ImageDraw.Draw(sub)
        sd.rectangle([0, 0, tile - 1, tile - 1], outline=(70, 70, 65), width=2)
        sd.rectangle([8, 8, 460, 32], fill=(22, 23, 21))
        sd.text((16, 14), title, fill=(245, 225, 165))
        r_i, c_i = divmod(idx, 2)
        sheet.paste(sub, (c_i * tile, r_i * tile))
    sheet.save(QA_ZOOMS_PATH)
    print(f"[art] Saved hero zoom QA sheet: {QA_ZOOMS_PATH}")


def main() -> None:
    if not EPHEMERIS_PATH.exists():
        raise FileNotFoundError(f"Missing ephemeris JSON: {EPHEMERIS_PATH}")

    ephemeris = json.loads(EPHEMERIS_PATH.read_text(encoding="utf-8"))
    meta = ephemeris["metadata"]
    lst_deg = float(meta["lst_deg"])
    lat_deg = float(meta["lat_deg"])

    index_data = ensure_stellarium_assets()

    # Gather all required anchor HIPs
    req_hips: set[int] = set()
    for c in index_data["constellations"]:
        img = c.get("image")
        if img and img.get("anchors"):
            for a in img["anchors"]:
                req_hips.add(int(a["hip"]))

    hip_catalog = build_anchor_hip_catalog(ephemeris, req_hips)

    projected_constellations: List[Dict[str, Any]] = []
    skipped_below = 0
    skipped_sliver = []
    total_strokes = 0
    total_vertices = 0

    for c in index_data["constellations"]:
        img = c.get("image")
        if not img or not img.get("file") or not img.get("anchors"):
            continue

        stellarium_code = c["id"].split()[-1]
        # T2-B1 Fix: Stellarium attaches `argonavis.png` to `Car`, whose visible
        # stern above Maui's SE horizon IS IAU `Pup` (Puppis, "The Stern" of Argo Navis).
        # Mapping it cleanly to `Pup` aligns 1-to-1 with `maui_2026_12_13_2111.json`
        # and locks the `PUPPIS` label squarely onto the ship (disjoint from Canis Major).
        native_name = c.get("common_name", {}).get("native", stellarium_code)
        if img["file"].endswith("argonavis.png"):
            abbr = "Pup"
            display_name = "Puppis"
            historical_name = "Argo Navis"
        else:
            abbr = stellarium_code
            display_name = native_name
            historical_name = native_name

        xform = fit_spherical_anchor_transform(img["anchors"], hip_catalog)
        if xform is None:
            print(f"[art] WARNING: Could not fit anchors for {abbr} ({display_name})")
            continue

        # Quick visibility check: project 5x5 grid across image to see if any part reaches r <= CLIP_RADIUS
        img_w, img_h = img["size"]
        gx, gy = np.meshgrid(np.linspace(0, img_w, 9), np.linspace(0, img_h, 9))
        grid_px = np.column_stack([gx.ravel(), gy.ravel(), np.ones(gx.size)])
        st_g = grid_px @ xform["M"]
        vecs_g = (
            xform["center"][None, :]
            + st_g[:, 0:1] * xform["e_u"][None, :]
            + st_g[:, 1:2] * xform["e_v"][None, :]
        )
        vecs_g /= np.maximum(np.linalg.norm(vecs_g, axis=1, keepdims=True), 1e-12)
        min_r = 999.0
        for i in range(len(vecs_g)):
            ra_d, dec_d = _vec_to_radec(vecs_g[i])
            u, v, _, _ = ra_dec_to_disc(ra_d, dec_d, lst_deg, lat_deg, jd_utc=None)
            r = math.hypot(u, v)
            if r < min_r:
                min_r = r
        if min_r > CLIP_RADIUS:
            skipped_below += 1
            continue

        # Extract copperplate strokes in pixel space
        img_path = ART_DIR / img["file"]
        _, px_strokes = extract_copperplate_strokes(img_path)

        # Measure total arc length in pixels vs visible arc length in disc space
        total_px_pts = 0
        vis_px_pts = 0
        # Also sample pixel strokes to compute true visible_fraction of ink
        for pts_px, _, _ in px_strokes:
            total_px_pts += len(pts_px)
            ones = np.ones((len(pts_px), 1), dtype=np.float64)
            st = np.hstack([pts_px, ones]) @ xform["M"]
            vs = (
                xform["center"][None, :]
                + st[:, 0:1] * xform["e_u"][None, :]
                + st[:, 1:2] * xform["e_v"][None, :]
            )
            vs /= np.maximum(np.linalg.norm(vs, axis=1, keepdims=True), 1e-12)
            for i in range(len(vs)):
                ra_d, dec_d = _vec_to_radec(vs[i])
                u, v, _, _ = ra_dec_to_disc(ra_d, dec_d, lst_deg, lat_deg, jd_utc=None)
                if math.hypot(u, v) <= CLIP_RADIUS:
                    vis_px_pts += 1

        vis_frac = vis_px_pts / max(1, total_px_pts)
        # Skip tiny unrecognizable horizon slivers (< 6% of figure ink above horizon)
        if vis_frac < 0.06:
            skipped_sliver.append((abbr, display_name, round(vis_frac, 3)))
            continue

        disc_strokes: List[Dict[str, Any]] = []
        all_u: List[float] = []
        all_v: List[float] = []
        for pts_px, closed, weight in px_strokes:
            clipped_list = project_px_polyline_to_disc(
                pts_px, xform, lst_deg, lat_deg, closed=closed
            )
            for seg_pts, is_closed in clipped_list:
                # Filter micro-segments clipped to < 0.002 disc radius (~0.3 mm)
                arr = np.asarray(seg_pts, dtype=np.float64)
                diffs = np.diff(arr, axis=0)
                seg_len = float(np.sum(np.hypot(diffs[:, 0], diffs[:, 1])))
                if seg_len < 0.0022:
                    continue
                disc_strokes.append({
                    "weight": weight,
                    "width_mm": STROKE_WIDTH_MM[weight],
                    "closed": bool(is_closed),
                    "points": seg_pts,
                })
                all_u.extend(p[0] for p in seg_pts)
                all_v.extend(p[1] for p in seg_pts)

        if not disc_strokes:
            continue

        bbox = [
            round(min(all_u), 5),
            round(min(all_v), 5),
            round(max(all_u), 5),
            round(max(all_v), 5),
        ]
        centroid = [
            round(float(np.mean(all_u)), 5),
            round(float(np.mean(all_v)), 5),
        ]
        bbox_w = bbox[2] - bbox[0]
        bbox_h = bbox[3] - bbox[1]
        bbox_diag = math.hypot(bbox_w, bbox_h)
        centroid_r = math.hypot(centroid[0], centroid[1])

        # T2-B1 Fix: Suppress tiny unlabeled edge-clipped slivers hugging the
        # horizon rim (e.g., Hyi tail spike on South Meridian, Mic corner, Sge twig),
        # while preserving substantial iconic figures like Puppis / Argo Navis stern.
        is_rim_sliver = (
            (centroid_r > 0.85 and vis_frac < 0.25 and bbox_diag < 0.22)
            or (centroid_r > 0.88 and bbox_diag < 0.12)
            or (centroid_r > 0.93 and vis_frac < 0.25 and min(bbox_w, bbox_h) < 0.10)
        )
        if is_rim_sliver:
            skipped_sliver.append((abbr, display_name, round(vis_frac, 3), round(bbox_diag, 3)))
            continue

        n_verts = sum(len(s["points"]) for s in disc_strokes)
        total_strokes += len(disc_strokes)
        total_vertices += n_verts

        projected_constellations.append({
            "abbr": abbr,
            "iau_code": abbr,
            "stellarium_code": stellarium_code,
            "name": display_name,
            "historical_name": historical_name,
            "source_file": img["file"],
            "visible_fraction": round(vis_frac, 4),
            "anchor_anisotropy": round(xform["anisotropy"], 4),
            "raw_anisotropy": round(xform["raw_anisotropy"], 4),
            "anchor_rms_deg": round(xform["rms_deg"], 4),
            "bounding_box_disc": bbox,
            "centroid_disc": centroid,
            "anchor_stars_verified": xform["verified"],
            "strokes": disc_strokes,
        })

    # Sort deterministically by IAU code
    projected_constellations.sort(key=lambda x: x["abbr"])

    payload = {
        "coord_space": "normalized_disc_uv",
        "metadata": {
            "source": "Stellarium Modern (Johan Meuris, Free Art License) -> 1850 Asa Smith Copperplate Vector Extraction",
            "ephemeris_file": str(EPHEMERIS_PATH.relative_to(REPO_ROOT)),
            "datetime_local": meta["datetime_local"],
            "location": meta["location"],
            "clip_radius": CLIP_RADIUS,
            "ink_mask_file": str(OUTPUT_MASK_PATH.relative_to(REPO_ROOT)),
            "ink_mask_convention": "1024x1024 grayscale PNG, col=(u+1)/2*1023, row=(1-v)/2*1023 (North +v at top)",
            "stroke_width_mm": STROKE_WIDTH_MM,
            "constellation_count": len(projected_constellations),
            "total_strokes": total_strokes,
            "total_vertices": total_vertices,
        },
        "constellations": projected_constellations,
    }

    OUTPUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON_PATH.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")

    max_anchor_err = max(
        (a["err_deg"] for c in projected_constellations for a in c["anchor_stars_verified"]),
        default=0.0,
    )
    max_aniso = max((c["anchor_anisotropy"] for c in projected_constellations), default=1.0)
    assert max_aniso <= 1.15, f"QA GATE FAILED: max_aniso={max_aniso:.4f} > 1.15"

    # Assert Puppis (Argo Navis) and Canis Major bounding boxes are strictly disjoint (T2-B1)
    by_abbr = {c["abbr"]: c for c in projected_constellations}
    if "Pup" in by_abbr and "CMa" in by_abbr:
        pb = by_abbr["Pup"]["bounding_box_disc"]
        cb = by_abbr["CMa"]["bounding_box_disc"]
        overlap_u = max(0.0, min(pb[2], cb[2]) - max(pb[0], cb[0]))
        overlap_v = max(0.0, min(pb[3], cb[3]) - max(pb[1], cb[1]))
        assert overlap_u * overlap_v == 0.0, f"Pup and CMa bboxes overlap: {pb} vs {cb}"
        print(f"[art] Verified Puppis vs Canis Major bboxes are strictly disjoint: Pup={pb}, CMa={cb}")

    print(
        f"[art] DONE! Exported {len(projected_constellations)} visible constellations "
        f"({total_strokes} strokes, {total_vertices} vertices, max_aniso={max_aniso:.4f}, max_anchor_err={max_anchor_err:.4f} deg)"
    )
    print(f"[art] Skipped below horizon: {skipped_below}, skipped tiny horizon slivers: {skipped_sliver}")
    for c in projected_constellations:
        nv = sum(len(s["points"]) for s in c["strokes"])
        print(
            f"  {c['abbr']:4s} {c['name']:16s} vis={c['visible_fraction']:5.2f} "
            f"aniso={c['anchor_anisotropy']:4.2f} (raw={c['raw_anisotropy']:4.2f}) "
            f"rms={c['anchor_rms_deg']:5.2f}deg strokes={len(c['strokes']):3d} verts={nv:4d}"
        )

    render_ink_mask(projected_constellations, size=1024)
    render_qa_overlays(projected_constellations, ephemeris)


if __name__ == "__main__":
    main()
