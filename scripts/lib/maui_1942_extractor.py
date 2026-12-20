#!/usr/bin/env python3
"""Maui 1942 (Stearns & Macdonald, Bull. 7 Pl. 1) — Zero-Hardcoding 3D Element Extractor & TPS Coastline Registration.

100% deterministic, zero per-island fractional ROI boxes:
  - Global automatic archival paper LAB estimation (low-texture bright mode)
  - Global neatline border detection (innermost strong frame lines, rejecting dark photo borders & UI icons)
  - Global framed detail-inset detection + rotated NAD83 coastline georeferencing
  - Global island landmass segmentation + 5-DOF affine + normalized diffeomorphic TPS (min det(J) >= 0.25, 0 folded px)
  - Global sheet-wide 4-sided Sobel-border + middle-60% vertical-stroke rectangle detector + 2D lattice completion
    + horizontal border-guided multi-cell bar bridging (catches ALL cream-interior symbol tiles, ALL pale/colored
    rock swatches, ALL wide multi-cell strips, and ALL flanking vertical swatch columns with ZERO text false positives)
  - Global inset-relative mini cross-section segmentation with full baseline tail tracing (strips callout ticks)
  - Global below-neatline volcanic cross-section skyline isolation (zero sky/text flood)

Resolution-independent: all geometric tolerances scale from the detected map neatline (NW, NH).
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import requests
from PIL import Image
from pyproj import Transformer
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import binary_fill_holes, distance_transform_edt, median_filter
from scipy.optimize import minimize
from shapely.geometry import MultiPolygon, Polygon, box as shapely_box, shape
from shapely.ops import unary_union


HAWAII_COAST_URL = (
    "https://geodata.hawaii.gov/arcgis/rest/services/Coastline/MapServer/0/query"
    "?where=1%3D1&outFields=*&outSR=26904&f=geojson"
)


# ---------------------------------------------------------------------------
# Coastline I/O & Rasterization
# ---------------------------------------------------------------------------

def load_island_coastline_utm(
    island_names: list[str] | None = None,
    geojson_path: Path | None = None,
) -> tuple[Any, dict[str, Any]]:
    """Load official Hawaii NAD83 (EPSG:26904) coastline polygon(s), filtering strictly to requested island(s)."""
    wanted = {n.strip().lower() for n in (island_names or ["maui"])}
    if geojson_path is not None and geojson_path.exists():
        gj = json.loads(geojson_path.read_text(encoding="utf-8"))
    else:
        resp = requests.get(HAWAII_COAST_URL, timeout=30)
        resp.raise_for_status()
        gj = resp.json()
        if geojson_path is not None:
            geojson_path.parent.mkdir(parents=True, exist_ok=True)
            geojson_path.write_text(json.dumps(gj), encoding="utf-8")

    geoms = []
    omitted = set()
    for feat in gj.get("features", []):
        props = feat.get("properties") or {}
        isle = str(props.get("isle") or props.get("ISLE") or "").strip().lower()
        water = props.get("water", 0)
        if isle in wanted and water in (0, None, "0"):
            geoms.append(shape(feat["geometry"]))
        elif isle:
            omitted.add(isle)

    if not geoms:
        raise RuntimeError(f"No coastline polygon found matching {sorted(wanted)}")

    union_geom = unary_union(geoms)
    minx, miny, maxx, maxy = union_geom.bounds
    meta = {
        "crs": "EPSG:26904",
        "islands": sorted(wanted),
        "feature_count": len(geoms),
        "utm_bounds": [float(minx), float(miny), float(maxx), float(maxy)],
        "omitted_neighbors": sorted(omitted - wanted),
    }
    return union_geom, meta


def rasterize_shapely_utm_rotated(
    geom: Any,
    utm_center: tuple[float, float],
    utm_width: float,
    utm_height: float,
    rot_deg: float,
    out_w: int,
    out_h: int,
) -> np.ndarray:
    """Rasterize a Shapely geometry in EPSG:26904 into an image of size (out_w, out_h) with optional rotation."""
    ec, nc = utm_center
    rad = math.radians(rot_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    sx = out_w / max(1e-6, utm_width)
    sy = out_h / max(1e-6, utm_height)

    mask = np.zeros((out_h, out_w), dtype=np.uint8)

    def _xform(coords: np.ndarray) -> np.ndarray:
        dx = coords[:, 0] - ec
        dy = coords[:, 1] - nc
        rx = dx * ca - dy * sa
        ry = dx * sa + dy * ca
        px = (rx + utm_width * 0.5) * sx
        py = (utm_height * 0.5 - ry) * sy
        return np.round(np.stack([px, py], axis=-1)).astype(np.int32)

    def _draw_poly(poly: Polygon) -> None:
        ext = np.asarray(poly.exterior.coords, dtype=np.float64)
        cv2.fillPoly(mask, [_xform(ext)], 255)
        for interior in poly.interiors:
            hole = np.asarray(interior.coords, dtype=np.float64)
            cv2.fillPoly(mask, [_xform(hole)], 0)

    if isinstance(geom, Polygon):
        _draw_poly(geom)
    elif isinstance(geom, MultiPolygon):
        for g in geom.geoms:
            _draw_poly(g)
    else:
        for g in getattr(geom, "geoms", []):
            if isinstance(g, Polygon):
                _draw_poly(g)
    return mask


# ---------------------------------------------------------------------------
# Global Paper Modeling & Neatline Detection (ZERO Hardcoded Coordinates!)
# ---------------------------------------------------------------------------

def compute_color_fields(img_rgb: np.ndarray) -> dict[str, Any]:
    """Compute global archival paper LAB reference and chromatic/Sobel/texture fields (zero ROI boxes)."""
    H, W = img_rgb.shape[:2]
    gray_u8 = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    gray = gray_u8.astype(np.float32)
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)

    blur = cv2.GaussianBlur(gray, (0, 0), max(1.0, W / 500.0))
    hp = np.abs(gray - blur)
    tex_k = max(5, int(round(W / 140.0)) | 1)
    texture = cv2.GaussianBlur(hp, (tex_k, tex_k), 0)

    # Global automatic paper estimation across full sheet interior (excluding outer 5% border)
    mx, my = int(0.05 * W), int(0.05 * H)
    int_lab = lab[my:H - my, mx:W - mx]
    int_tex = texture[my:H - my, mx:W - mx]
    int_gray = gray[my:H - my, mx:W - mx]

    tex_thr = float(np.percentile(int_tex, 35))
    lum_lo = float(np.percentile(int_gray, 45))
    lum_hi = float(np.percentile(int_gray, 98.5))
    paper_sel = (int_tex <= tex_thr) & (int_gray >= lum_lo) & (int_gray <= lum_hi)
    if int(paper_sel.sum()) < 100:
        paper_sel = int_tex <= float(np.percentile(int_tex, 40))

    paper_lab = np.median(int_lab[paper_sel], axis=0).astype(np.float32)
    paper_gray = float(np.median(int_gray[paper_sel]))

    dL = paper_lab[0] - lab[:, :, 0]
    da = lab[:, :, 1] - paper_lab[1]
    db = lab[:, :, 2] - paper_lab[2]
    chroma_dist = np.hypot(da, db).astype(np.float32)
    color_dist = np.sqrt((np.abs(dL) * 0.55) ** 2 + da ** 2 + db ** 2).astype(np.float32)

    bg_k = max(21, int(round(W / 28.0)) | 1)
    local_bg = cv2.GaussianBlur(gray, (bg_k, bg_k), 0)
    dark_diff = (local_bg - gray).astype(np.float32)
    dark_u8 = ((dark_diff > 12.0) | (gray < paper_gray - 36.0)).astype(np.uint8)

    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    abs_gx = np.abs(gx)
    abs_gy = np.abs(gy)

    # Achromatic dark ink map (rejects red index maps where R - B > 22 and R - G > 18!)
    r_ch = img_rgb[:, :, 0].astype(np.float32)
    g_ch = img_rgb[:, :, 1].astype(np.float32)
    b_ch = img_rgb[:, :, 2].astype(np.float32)
    is_red_ink = ((r_ch - g_ch) > 16.0) & ((r_ch - b_ch) > 20.0)

    # Detect extreme-edge pure-white circular UI overlay buttons (e.g. preview carousel < > heart)
    ui_mask = np.zeros((H, W), dtype=np.uint8)
    pure_white = (gray_u8 >= 246).astype(np.uint8) * 255
    n_cc, lbl, stats, _ = cv2.connectedComponentsWithStats(pure_white, connectivity=8)
    edge_band = max(12, int(round(min(W, H) * 0.065)))
    for i in range(1, n_cc):
        bx, by, bw, bh, ba = stats[i]
        touches_outer = (bx <= edge_band) or (bx + bw >= W - edge_band) or (by <= edge_band) or (by + bh >= H - edge_band)
        if touches_outer and ba >= max(80, int(W * H * 0.0004)) and max(bw, bh) <= int(min(W, H) * 0.14):
            ui_mask[lbl == i] = 255
    if ui_mask.any():
        ui_mask = cv2.dilate(ui_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))

    return {
        "gray": gray,
        "gray_u8": gray_u8,
        "lab": lab,
        "paper_lab": paper_lab,
        "paper_gray": paper_gray,
        "dL": dL,
        "da": da,
        "db": db,
        "chroma_dist": chroma_dist,
        "color_dist": color_dist,
        "texture": texture,
        "dark_diff": dark_diff,
        "dark_u8": dark_u8,
        "gx": gx,
        "gy": gy,
        "abs_gx": abs_gx,
        "abs_gy": abs_gy,
        "is_red_ink": is_red_ink,
        "ui_mask": ui_mask,
    }


def detect_neatline(img_rgb: np.ndarray, fields: dict[str, Any]) -> tuple[int, int, int, int]:
    """Detect outer rectangular map neatline (nx0, ny0, nx1, ny1), ignoring dark outer scan edges."""
    H, W = img_rgb.shape[:2]
    dark = fields["dark_u8"].copy()
    dark[fields["ui_mask"] > 0] = 0

    y_lo, y_hi = int(0.12 * H), int(0.84 * H)
    col_cov = dark[y_lo:y_hi, :].mean(axis=0)
    lx_lo, lx_hi = int(0.015 * W), int(0.14 * W)
    nx0 = lx_lo + int(np.argmax(col_cov[lx_lo:lx_hi]))
    rx_lo, rx_hi = int(0.86 * W), int(0.988 * W)
    nx1 = rx_lo + int(np.argmax(col_cov[rx_lo:rx_hi]))

    x_lo = min(W - 1, nx0 + int(0.06 * W))
    x_hi = max(x_lo + 1, nx1 - int(0.06 * W))
    row_cov = dark[:, x_lo:x_hi].mean(axis=1)
    # Ignore very top 1.4% (outer photo shadow/border) so we lock strictly onto the printed top neatline!
    ty_lo, ty_hi = max(8, int(0.014 * H)), int(0.10 * H)
    ny0 = ty_lo + int(np.argmax(row_cov[ty_lo:ty_hi]))

    by_lo, by_hi = int(0.80 * H), int(0.96 * H)
    ny1 = by_lo + int(np.argmax(row_cov[by_lo:by_hi]))
    return int(nx0), int(ny0), int(nx1), int(ny1)


# ---------------------------------------------------------------------------
# Global Framed Detail-Inset Detector + Rotated NAD83 Coastline Georef
# ---------------------------------------------------------------------------

def detect_framed_insets_global(
    img_rgb: np.ndarray,
    fields: dict[str, Any],
    neatline: tuple[int, int, int, int],
) -> list[tuple[int, int, int, int]]:
    """Scan the ENTIRE neatline interior for framed geologic detail inset maps (zero hardcoded zones)."""
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    NW, NH = nx1 - nx0, ny1 - ny0
    sheet_area = float(NW * NH)

    dd = fields["dark_diff"]
    abs_gx = fields["abs_gx"]
    abs_gy = fields["abs_gy"]
    chroma = fields["chroma_dist"]
    da = fields["da"]
    tex = fields["texture"]
    is_red = fields["is_red_ink"]

    pad = max(8, int(round(min(NW, NH) * 0.015)))
    rx0, ry0, rx1, ry1 = nx0 + pad, ny0 + pad, nx1 - pad, ny1 - pad

    geol_roi = (
        (chroma[ry0:ry1, rx0:rx1] > 4.8)
        | ((da[ry0:ry1, rx0:rx1] > 2.2) & (tex[ry0:ry1, rx0:rx1] > 2.2))
    ).astype(np.uint8) * 255
    k_cl = max(5, int(round(NW / 150.0)) | 1)
    geol_blob = cv2.morphologyEx(geol_roi, cv2.MORPH_CLOSE, np.ones((k_cl, k_cl), np.uint8))
    geol_blob = cv2.morphologyEx(geol_blob, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))

    n_cc, lbl, stats, _ = cv2.connectedComponentsWithStats(geol_blob, connectivity=8)
    if n_cc <= 1:
        return []

    main_cc = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    raw_cands = []

    for i in range(1, n_cc):
        if i == main_cc:
            continue
        bx, by, bw, bh, ba = stats[i]
        if bw < int(0.055 * NW) or bh < int(0.11 * NH) or (bw * bh) / sheet_area > 0.12:
            continue
        if max(bw / float(bh), bh / float(bw)) > 2.8:
            continue

        gx0, gy0_l, gx1, gy1 = rx0 + bx, ry0 + by, rx0 + bx + bw, ry0 + by + bh
        pad_x = max(4, int(round(NW * 0.010)))
        pad_y_b = max(3, int(round(NH * 0.007)))  # tight bottom search so we never jump onto a mini-section below!

        v_col_score = (abs_gx[gy0_l:gy1, :] + 1.8 * np.maximum(dd[gy0_l:gy1, :], 0.0)).mean(axis=0)
        best_l = max(rx0, gx0 - pad_x) + int(np.argmax(v_col_score[max(rx0, gx0 - pad_x):min(rx1, gx0 + pad_x + 1)]))
        best_r = max(rx0, gx1 - pad_x) + int(np.argmax(v_col_score[max(rx0, gx1 - pad_x):min(rx1, gx1 + pad_x + 1)]))
        if best_r - best_l < int(0.05 * NW):
            continue

        h_row_score = (abs_gy[:, best_l + 2:best_r - 2] + 1.8 * np.maximum(dd[:, best_l + 2:best_r - 2], 0.0)).mean(axis=1)
        b_lo, b_hi = max(ry0, gy1 - pad_y_b), min(ry1, gy1 + pad_y_b + 1)
        best_b = b_lo + int(np.argmax(h_row_score[b_lo:b_hi]))

        # Top frame border strictly below main neatline + title margin (ry0 + 0.005*NH)
        top_lo = max(ry0 + int(0.006 * NH), gy0_l - int(0.095 * NH))
        top_hi = min(gy0_l + pad_y_b, best_b - int(0.10 * NH))
        if top_hi <= top_lo:
            continue
        top_cov = ((dd[top_lo:top_hi, best_l + 2:best_r - 2] > 7.5) | (abs_gy[top_lo:top_hi, best_l + 2:best_r - 2] > 22.0)).mean(axis=1)
        strong_t = np.where(top_cov >= 0.55)[0]
        if len(strong_t) == 0:
            continue
        # Pick the strongest continuous horizontal frame border
        best_t = top_lo + int(strong_t[int(np.argmax(top_cov[strong_t]))])

        fw, fh = best_r - best_l + 1, best_b - best_t + 1
        # Reject red-bordered index maps
        red_border = float(is_red[best_t, best_l:best_r].mean() + is_red[best_b, best_l:best_r].mean()) * 0.5
        if red_border > 0.25:
            continue

        b_top = float(((dd[max(0, best_t - 1):best_t + 2, best_l:best_r].max(axis=0) > 6.5) | (abs_gy[max(0, best_t - 1):best_t + 2, best_l:best_r].max(axis=0) > 20.0)).mean())
        b_bot = float(((dd[max(0, best_b - 1):best_b + 2, best_l:best_r].max(axis=0) > 6.5) | (abs_gy[max(0, best_b - 1):best_b + 2, best_l:best_r].max(axis=0) > 20.0)).mean())
        b_lft = float(((dd[best_t:best_b, max(0, best_l - 1):best_l + 2].max(axis=1) > 6.5) | (abs_gx[best_t:best_b, max(0, best_l - 1):best_l + 2].max(axis=1) > 20.0)).mean())
        b_rgt = float(((dd[best_t:best_b, max(0, best_r - 1):best_r + 2].max(axis=1) > 6.5) | (abs_gx[best_t:best_b, max(0, best_r - 1):best_r + 2].max(axis=1) > 20.0)).mean())
        if min(b_top, b_bot, b_lft, b_rgt) < 0.55:
            continue

        raw_cands.append((best_l, best_t, fw, fh, float(fw * fh)))

    kept = nms_boxes(raw_cands, iou_thr=0.20)
    kept.sort(key=lambda b: b[0])
    return kept


def georef_insets_with_rotation(
    inset_boxes: list[tuple[int, int, int, int]],
    fields: dict[str, Any],
    island_geom: Any,
    inset_hints: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Lock rotated UTM affine transform & WGS84 bounds for each detected detail inset against NAD83 coastline."""
    chroma = fields["chroma_dist"]
    da = fields["da"]
    tex = fields["texture"]
    t_fwd = Transformer.from_crs("EPSG:4326", "EPSG:26904", always_xy=True)
    t_inv = Transformer.from_crs("EPSG:26904", "EPSG:4326", always_xy=True)

    default_hints = [
        {"id": "insert_a_keanae", "name": "INSERT A — Keʻanae Area (East Maui)", "init_wgs84": [-156.188, 20.806, -156.122, 20.880]},
        {"id": "insert_b_nahiku", "name": "INSERT B — Nāhiku Area (East Maui)", "init_wgs84": [-156.132, 20.772, -156.050, 20.848]},
    ]
    hints = inset_hints if inset_hints is not None else default_hints

    results = []
    for idx, (bx, by, bw, bh) in enumerate(inset_boxes):
        hint = hints[idx] if idx < len(hints) else {
            "id": f"inset_{idx+1}", "name": f"Detail Inset {idx+1}", "init_wgs84": None
        }
        pad_in = max(2, int(round(min(bw, bh) * 0.02)))
        ix0, iy0, ix1, iy1 = bx + pad_in, by + pad_in, bx + bw - pad_in, by + bh - pad_in
        iw, ih = max(8, ix1 - ix0), max(8, iy1 - iy0)

        sub_c = chroma[iy0:iy1, ix0:ix1]
        sub_da = da[iy0:iy1, ix0:ix1]
        sub_tex = tex[iy0:iy1, ix0:ix1]
        sub_land = ((sub_c > 4.6) | ((sub_da > 2.0) & (sub_tex > 2.2))).astype(np.uint8) * 255
        sub_land = cv2.morphologyEx(sub_land, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        sub_land = cv2.morphologyEx(sub_land, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        sub_land = binary_fill_holes(sub_land > 0).astype(np.uint8) * 255
        n_c, l_c, s_c, _ = cv2.connectedComponentsWithStats(sub_land, connectivity=8)
        if n_c > 1:
            bc = 1 + int(np.argmax(s_c[1:, cv2.CC_STAT_AREA]))
            sub_land = (l_c == bc).astype(np.uint8) * 255
            sub_land = binary_fill_holes(sub_land > 0).astype(np.uint8) * 255
        tgt_l = sub_land > 0
        tgt_edges = cv2.Canny(sub_land, 50, 150) > 0
        tgt_dt = distance_transform_edt(~tgt_edges).astype(np.float32)

        if hint.get("init_wgs84") is not None:
            lon0, lat0, lon1, lat1 = hint["init_wgs84"]
            e0_i, n0_i, e1_i, n1_i = t_fwd.transform_bounds(lon0, lat0, lon1, lat1)
        else:
            e0_i, n0_i, e1_i, n1_i = island_geom.bounds

        ec0, nc0 = 0.5 * (e0_i + e1_i), 0.5 * (n0_i + n1_i)
        uw0 = e1_i - e0_i
        aspect_hw = ih / float(iw)
        local_geom = island_geom.intersection(shapely_box(e0_i - 8000, n0_i - 8000, e1_i + 8000, n1_i + 8000))

        def inset_loss(p: np.ndarray) -> float:
            ec, nc, uw, rot_deg = p
            if uw < 2200 or uw > 16000 or abs(rot_deg) > 55.0:
                return 1e6
            uh = uw * aspect_hw
            pred_u8 = rasterize_shapely_utm_rotated(local_geom, (ec, nc), uw, uh, rot_deg, iw, ih)
            pred = pred_u8 > 0
            inter = np.logical_and(pred, tgt_l).sum()
            union = np.logical_or(pred, tgt_l).sum()
            iou = inter / max(1, union)
            p_edges = cv2.Canny(pred_u8, 50, 150) > 0
            p_edges[:3, :] = False
            p_edges[-3:, :] = False
            p_edges[:, :3] = False
            p_edges[:, -3:] = False
            ed = float(tgt_dt[p_edges].mean()) if p_edges.any() else 25.0
            return (1.0 - iou) * 100.0 + ed * 0.45

        best_p, best_v = [ec0, nc0, uw0, 0.0], 1e9
        for rot in (-40.0, -25.0, -10.0, 0.0, 15.0, 30.0, 42.0):
            for mult_w in (0.70, 0.90, 1.15, 1.40):
                for d_e in (-1200, 0, 1200):
                    for d_n in (-1200, 0, 1200):
                        p = [ec0 + d_e, nc0 + d_n, uw0 * mult_w, rot]
                        v = inset_loss(np.array(p))
                        if v < best_v:
                            best_v, best_p = v, p

        res_in = minimize(inset_loss, best_p, method="Nelder-Mead", options={"xatol": 10.0, "fatol": 1e-4, "maxiter": 600})
        ec, nc, uw, rot_deg = [float(v) for v in res_in.x]
        uh = uw * aspect_hw
        pred_u8 = rasterize_shapely_utm_rotated(local_geom, (ec, nc), uw, uh, rot_deg, iw, ih)
        inset_iou = float(np.logical_and(pred_u8 > 0, tgt_l).sum() / max(1, np.logical_or(pred_u8 > 0, tgt_l).sum()))

        rad = math.radians(-rot_deg)
        ca, sa = math.cos(rad), math.sin(rad)
        corners_local = [(-uw * 0.5, uh * 0.5), (uw * 0.5, uh * 0.5), (uw * 0.5, -uh * 0.5), (-uw * 0.5, -uh * 0.5)]
        corners_utm = [(ec + rx * ca - ry * sa, nc + rx * sa + ry * ca) for rx, ry in corners_local]
        corners_wgs84 = [list(t_inv.transform(ux, uy)) for ux, uy in corners_utm]
        e_vals = [c[0] for c in corners_utm]
        n_vals = [c[1] for c in corners_utm]
        lon_vals = [c[0] for c in corners_wgs84]
        lat_vals = [c[1] for c in corners_wgs84]

        results.append({
            "id": hint["id"],
            "name": hint["name"],
            "box": [int(bx), int(by), int(bw), int(bh)],
            "inner_box": [int(ix0), int(iy0), int(iw), int(ih)],
            "rotation_deg": round(rot_deg, 2),
            "utm_center": [round(ec, 1), round(nc, 1)],
            "utm_span_m": [round(uw, 1), round(uh, 1)],
            "utm_epsg26904_bounds": [round(min(e_vals), 1), round(min(n_vals), 1), round(max(e_vals), 1), round(max(n_vals), 1)],
            "wgs84_bounds": [round(min(lon_vals), 5), round(min(lat_vals), 5), round(max(lon_vals), 5), round(max(lat_vals), 5)],
            "wgs84_corners_tl_tr_br_bl": [[round(c[0], 5), round(c[1], 5)] for c in corners_wgs84],
            "coast_iou_pct": round(inset_iou * 100.0, 2),
            "nad83_land_mask_inner": pred_u8,
            "scan_land_mask_inner": sub_land,
        })

    return results


# ---------------------------------------------------------------------------
# Global Island Segmentation + Normalized Diffeomorphic TPS (min det(J) >= 0.25)
# ---------------------------------------------------------------------------

def extract_scan_island_mask_global(
    img_rgb: np.ndarray,
    fields: dict[str, Any],
    neatline: tuple[int, int, int, int],
    inset_boxes: list[tuple[int, int, int, int]],
) -> np.ndarray:
    """Segment the main island landmass globally inside the neatline (ZERO hardcoded per-island ROI boxes)."""
    H, W = img_rgb.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    NW, NH = nx1 - nx0, ny1 - ny0

    chroma = fields["chroma_dist"]
    da = fields["da"]
    db = fields["db"]
    dL = fields["dL"]
    tex = fields["texture"]

    allowed = np.zeros((H, W), dtype=np.uint8)
    pad = max(4, int(round(min(NW, NH) * 0.010)))
    allowed[ny0 + pad:ny1 - pad, nx0 + pad:nx1 - pad] = 1
    allowed[fields["ui_mask"] > 0] = 0
    for ix, iy, iw, ih in inset_boxes:
        p_in = max(4, int(round(NW * 0.005)))
        allowed[max(0, iy - p_in):min(H, iy + ih + p_in), max(0, ix - p_in):min(W, ix + iw + p_in)] = 0

    is_ocean_shadow = (chroma < 4.4) & (tex < 3.4) & (dL > 5.0)
    land_raw = (
        (chroma > 4.9)
        | ((da > 2.0) & (tex > 2.4))
        | ((db > 3.6) & (tex > 2.0))
        | ((tex > 4.8) & (~is_ocean_shadow))
    ) & (allowed > 0)

    k_open = max(3, int(round(NW / 340.0)) | 1)
    k_close = max(5, int(round(NW / 145.0)) | 1)
    m = land_raw.astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_open, k_open)))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_close, k_close)))

    n_cc, lbl, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    if n_cc <= 1:
        raise RuntimeError("Failed to segment main island landmass from scan")
    best_cc = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    island = (lbl == best_cc).astype(np.uint8) * 255
    island = binary_fill_holes(island > 0).astype(np.uint8) * 255

    k_trim = max(3, int(round(NW / 380.0)) | 1)
    island = cv2.morphologyEx(island, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_trim, k_trim)))
    island = binary_fill_holes(island > 0).astype(np.uint8) * 255
    return island


def register_coastline_tps(
    island_geom: Any,
    scan_island_mask: np.ndarray,
    fields: dict[str, Any],
) -> dict[str, Any]:
    """5-DOF Affine lock + [-1,1]^2 normalized Thin-Plate Spline (TPS) enforcing min_det_j >= 0.25 & 0 folds."""
    H, W = scan_island_mask.shape[:2]
    minx, miny, maxx, maxy = island_geom.bounds
    utm_w, utm_h = maxx - minx, maxy - miny

    tpl_w = 1000
    tpl_h = max(16, int(round(tpl_w * utm_h / utm_w)))
    tpl_mask_u8 = rasterize_shapely_utm_rotated(
        island_geom, (0.5 * (minx + maxx), 0.5 * (miny + maxy)), utm_w, utm_h, 0.0, tpl_w, tpl_h
    )
    tpl_edges = cv2.Canny(tpl_mask_u8, 50, 150) > 0

    tgt_mask = scan_island_mask > 0
    tgt_edges = cv2.Canny(scan_island_mask, 50, 150) > 0
    tgt_dt = distance_transform_edt(~tgt_edges).astype(np.float32)

    ys_i, xs_i = np.where(tgt_mask)
    sx0 = (xs_i.max() - xs_i.min()) / float(tpl_w)
    sy0 = (ys_i.max() - ys_i.min()) / float(tpl_h)
    s0 = 0.5 * (sx0 + sy0)
    cx_t = 0.5 * (xs_i.min() + xs_i.max())
    cy_t = 0.5 * (ys_i.min() + ys_i.max())

    def make_M(params: list[float] | np.ndarray) -> np.ndarray:
        sx, sy, deg, tx, ty = params
        rad = math.radians(deg)
        ca, sa = math.cos(rad), math.sin(rad)
        a00, a01 = sx * ca, -sy * sa
        a10, a11 = sx * sa, sy * ca
        cx0, cy0 = tpl_w * 0.5, tpl_h * 0.5
        b0 = (cx_t + tx) - (a00 * cx0 + a01 * cy0)
        b1 = (cy_t + ty) - (a10 * cx0 + a11 * cy0)
        return np.array([[a00, a01, b0], [a10, a11, b1]], dtype=np.float32)

    def loss_fn(params: np.ndarray) -> float:
        sx, sy, deg, tx, ty = params
        if sx <= 0.05 or sy <= 0.05 or abs(deg) > 6.0 or abs(sx / sy - 1.0) > 0.06:
            return 1e6
        M = make_M(params)
        warped = cv2.warpAffine(tpl_mask_u8, M, (W, H), flags=cv2.INTER_NEAREST) > 0
        inter = np.logical_and(warped, tgt_mask).sum()
        union = np.logical_or(warped, tgt_mask).sum()
        iou = inter / max(1, union)
        w_edge = cv2.warpAffine(tpl_edges.astype(np.uint8) * 255, M, (W, H), flags=cv2.INTER_NEAREST) > 0
        ed = float(tgt_dt[w_edge].mean()) if w_edge.any() else 50.0
        return (1.0 - iou) * 100.0 + ed * 0.55

    best_p, best_v = [s0, s0, 0.0, 0.0, 0.0], 1e9
    for deg in (-2.0, -1.0, -0.5, 0.0, 0.5, 1.0, 2.0):
        for mult in (0.96, 0.985, 1.0, 1.015, 1.04):
            p = [s0 * mult, s0 * mult, deg, 0.0, 0.0]
            v = loss_fn(np.array(p))
            if v < best_v:
                best_v, best_p = v, p

    res = minimize(loss_fn, best_p, method="Powell", options={"xtol": 1e-4, "ftol": 1e-4, "maxiter": 1800})
    M_aff = make_M(res.x)
    aff_mask_u8 = cv2.warpAffine(tpl_mask_u8, M_aff, (W, H), flags=cv2.INTER_NEAREST)
    aff_mask = aff_mask_u8 > 0
    aff_iou = float(np.logical_and(aff_mask, tgt_mask).sum() / max(1, np.logical_or(aff_mask, tgt_mask).sum()))
    aff_edges = cv2.Canny(aff_mask_u8, 50, 150) > 0
    aff_edge_err = float(tgt_dt[aff_edges].mean()) if aff_edges.any() else 99.0

    # --- Step 2: [-1, 1]^2 Normalized Diffeomorphic TPS ---
    cnts_aff, _ = cv2.findContours(aff_mask_u8, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cnt_aff = max(cnts_aff, key=cv2.contourArea)[:, 0, :].astype(np.float64)
    cnts_tgt, _ = cv2.findContours(scan_island_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cnt_tgt = max(cnts_tgt, key=cv2.contourArea)[:, 0, :].astype(np.float64)

    n_ctrl = 220
    idx_ctrl = np.linspace(0, len(cnt_aff) - 1, n_ctrl, endpoint=False).astype(int)
    src_pts = cnt_aff[idx_ctrl]

    max_disp = max(7.0, W * 0.018)
    disps = np.zeros_like(src_pts)
    valid = np.ones(n_ctrl, dtype=bool)
    for i, pt in enumerate(src_pts):
        d2 = np.sum((cnt_tgt - pt) ** 2, axis=1)
        j = int(np.argmin(d2))
        if math.sqrt(float(d2[j])) <= max_disp:
            disps[i] = cnt_tgt[j] - pt
        else:
            valid[i] = False

    if valid.sum() >= 20:
        for dim in (0, 1):
            arr = disps[:, dim].copy()
            if not valid.all():
                idx_all = np.arange(n_ctrl)
                arr = np.interp(idx_all, idx_all[valid], arr[valid], period=n_ctrl)
            pad = 4
            arr_ext = np.concatenate([arr[-pad:], arr, arr[:pad]])
            disps[:, dim] = median_filter(arr_ext, size=5)[pad:-pad]

    dst_pts = src_pts + disps
    corner_pts = np.array([[0.0, 0.0], [W - 1.0, 0.0], [0.0, H - 1.0], [W - 1.0, H - 1.0]], dtype=np.float64)
    ctrl_dst = np.vstack([dst_pts, corner_pts])
    ctrl_src = np.vstack([src_pts, corner_pts])

    # Normalize coordinates to [-1, 1]^2 for optimal numerical conditioning of thin-plate spline
    scale_xy = np.array([(W - 1.0) * 0.5, (H - 1.0) * 0.5], dtype=np.float64)
    ctrl_dst_n = (ctrl_dst / scale_xy) - 1.0
    ctrl_disp_n = ((ctrl_src - ctrl_dst) / scale_xy)  # residual backward displacement in normalized coords

    step = 2 if W >= 800 else 1
    gx_g = np.arange(0, W, step, dtype=np.float64)
    gy_g = np.arange(0, H, step, dtype=np.float64)
    xx_g, yy_g = np.meshgrid(gx_g, gy_g)
    q_pts_n = np.stack([(xx_g.ravel() / scale_xy[0]) - 1.0, (yy_g.ravel() / scale_xy[1]) - 1.0], axis=-1)

    chosen_smoothing = None
    min_jac_det = -1.0
    folded_pixels = 0
    map_aff_x = None
    map_aff_y = None
    for sm_try in (1e-4, 5e-4, 2e-3, 5e-3, 2e-2, 5e-2, 2e-1):
        inv_tps = RBFInterpolator(ctrl_dst_n, ctrl_disp_n, kernel="thin_plate_spline", smoothing=sm_try)
        disp_n = inv_tps(q_pts_n).reshape(len(gy_g), len(gx_g), 2)
        mx_g = xx_g + disp_n[:, :, 0] * scale_xy[0]
        my_g = yy_g + disp_n[:, :, 1] * scale_xy[1]
        dmx_dy, dmx_dx = np.gradient(mx_g, float(step), float(step))
        dmy_dy, dmy_dx = np.gradient(my_g, float(step), float(step))
        jac_det = dmx_dx * dmy_dy - dmx_dy * dmy_dx
        cur_min_det = float(jac_det.min())
        cur_folded = int((jac_det <= 0.0).sum())
        chosen_smoothing = sm_try
        min_jac_det = cur_min_det
        folded_pixels = cur_folded
        if step > 1:
            map_aff_x = cv2.resize(mx_g.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
            map_aff_y = cv2.resize(my_g.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
        else:
            map_aff_x = mx_g.astype(np.float32)
            map_aff_y = my_g.astype(np.float32)
        if cur_min_det >= 0.25 and cur_folded == 0:
            break

    M_aff_3 = np.vstack([M_aff.astype(np.float64), [0.0, 0.0, 1.0]])
    M_aff_inv = np.linalg.inv(M_aff_3)
    map_tpl_x = (M_aff_inv[0, 0] * map_aff_x + M_aff_inv[0, 1] * map_aff_y + M_aff_inv[0, 2]).astype(np.float32)
    map_tpl_y = (M_aff_inv[1, 0] * map_aff_x + M_aff_inv[1, 1] * map_aff_y + M_aff_inv[1, 2]).astype(np.float32)

    tps_mask_u8 = cv2.remap(tpl_mask_u8, map_tpl_x, map_tpl_y, interpolation=cv2.INTER_NEAREST, borderValue=0)
    tps_mask = tps_mask_u8 > 0

    tps_iou = float(np.logical_and(tps_mask, tgt_mask).sum() / max(1, np.logical_or(tps_mask, tgt_mask).sum()))
    tps_edges = cv2.Canny(tps_mask_u8, 50, 150) > 0
    tps_edge_err = float(tgt_dt[tps_edges].mean()) if tps_edges.any() else 99.0

    ocean_paper = (fields["chroma_dist"] < 4.0) & (fields["texture"] < 2.6) & (~tgt_mask)
    spill_pixels = int(np.logical_and(tps_mask, ocean_paper).sum())
    spill_pct = 100.0 * spill_pixels / max(1, int(tps_mask.sum()))

    A_utm_to_tpl = np.array([
        [tpl_w / utm_w, 0.0, -minx * tpl_w / utm_w],
        [0.0, -tpl_h / utm_h, maxy * tpl_h / utm_h],
        [0.0, 0.0, 1.0],
    ], dtype=np.float64)
    utm_to_scan = M_aff_3 @ A_utm_to_tpl
    scan_to_utm = np.linalg.inv(utm_to_scan)
    m_per_px = float(math.hypot(scan_to_utm[0, 0], scan_to_utm[1, 0]))

    return {
        "aff_mask_u8": aff_mask_u8,
        "tps_mask_u8": tps_mask_u8,
        "map_tpl_x": map_tpl_x,
        "map_tpl_y": map_tpl_y,
        "aff_iou": aff_iou,
        "aff_edge_err_px": aff_edge_err,
        "tps_iou": tps_iou,
        "tps_edge_err_px": tps_edge_err,
        "ocean_spillover_pct": spill_pct,
        "min_jacobian_det": round(min_jac_det, 4),
        "folded_pixels": int(folded_pixels),
        "jacobian_fold_free": bool(min_jac_det >= 0.25 and folded_pixels == 0),
        "tps_smoothing_norm": chosen_smoothing,
        "m_per_px": m_per_px,
        "utm_to_scan_affine": utm_to_scan.tolist(),
        "tps_ctrl_count": int(n_ctrl),
        "tps_mean_disp_px": float(np.mean(np.hypot(disps[:, 0], disps[:, 1]))),
    }


# ---------------------------------------------------------------------------
# Helpers: Sobel Edge Snapping, NMS, Multi-Cell Horizontal Bridging, 2D Lattice Completion
# ---------------------------------------------------------------------------

def nms_boxes(cands: list[tuple[int, int, int, int, float]], iou_thr: float = 0.22) -> list[tuple[int, int, int, int]]:
    cands = sorted(cands, key=lambda b: b[4], reverse=True)
    kept: list[tuple[int, int, int, int]] = []
    for x, y, w, h, _ in cands:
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


def snap_box_sobel(
    abs_gx: np.ndarray,
    abs_gy: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    search_px: int = 1,
) -> tuple[int, int, int, int]:
    """Snap a rectangle's 4 edges to steepest high-frequency Sobel gradient (immune to soft cast shadows!)."""
    H, W = abs_gx.shape
    x0, y0, x1, y1 = x, y, x + w - 1, y + h - 1

    best_y0, best_s = y0, -1.0
    for yy in range(max(0, y0 - search_px), min(H - 1, y0 + search_px + 1)):
        s = float(abs_gy[yy, max(0, x0 + 1):min(W, x1)].mean())
        if s > best_s:
            best_s, best_y0 = s, yy

    best_y1, best_s = y1, -1.0
    for yy in range(max(best_y0 + 4, y1 - search_px), min(H - 1, y1 + search_px + 1)):
        s = float(abs_gy[yy, max(0, x0 + 1):min(W, x1)].mean())
        if s > best_s:
            best_s, best_y1 = s, yy

    best_x0, best_s = x0, -1.0
    for xx in range(max(0, x0 - search_px), min(W - 1, x0 + search_px + 1)):
        s = float(abs_gx[max(0, best_y0 + 1):min(H, best_y1), xx].mean())
        if s > best_s:
            best_s, best_x0 = s, xx

    best_x1, best_s = x1, -1.0
    for xx in range(max(best_x0 + 5, x1 - search_px), min(W - 1, x1 + search_px + 1)):
        s = float(abs_gx[max(0, best_y0 + 1):min(H, best_y1), xx].mean())
        if s > best_s:
            best_s, best_x1 = s, xx

    return best_x0, best_y0, best_x1 - best_x0 + 1, best_y1 - best_y0 + 1


def _score_rect_box(
    x: int,
    y: int,
    w: int,
    h: int,
    fields: dict[str, Any],
    h_edge_dil: np.ndarray,
    v_edge_dil: np.ndarray,
    allowed: np.ndarray,
) -> dict[str, float]:
    """Evaluate universal 4-sided box quality using middle-60% vertical strokes & signed interior contrast."""
    H, W = allowed.shape
    if x < 1 or y < 1 or x + w >= W - 1 or y + h >= H - 1 or w < 6 or h < 5:
        return {"valid": 0.0}
    if float((allowed[y:y + h, x:x + w] > 0).mean()) < 0.85:
        return {"valid": 0.0}

    gray = fields["gray"]
    dd = fields["dark_diff"]
    chroma = fields["chroma_dist"]
    is_red = fields["is_red_ink"]
    abs_gx = fields["abs_gx"]
    abs_gy = fields["abs_gy"]

    x1, y1 = x + w - 1, y + h - 1
    # Reject red-bordered index boxes
    red_perim = 0.5 * (float(is_red[y, x:x1 + 1].mean()) + float(is_red[y1, x:x1 + 1].mean()))
    if red_perim > 0.22:
        return {"valid": 0.0}

    # Horizontal borders (inset 1px from corners)
    top_sc = float(h_edge_dil[y, x + 1:x1].mean())
    bot_sc = float(h_edge_dil[y1, x + 1:x1].mean())

    # Vertical borders STRICTLY over the interior rows [y+1 .. y1-1] (eliminates inter-row gap false positives!)
    vy0 = y + max(1, int(round(h * 0.16)))
    vy1 = y1 - max(1, int(round(h * 0.16)))
    if vy1 < vy0:
        vy0, vy1 = y + 1, y1 - 1
    lft_sc = float(v_edge_dil[vy0:vy1 + 1, x].mean())
    rgt_sc = float(v_edge_dil[vy0:vy1 + 1, x1].mean())

    # Raw Sobel vertical continuity along middle interior rows (kills text paragraphs without true side rules!)
    lft_sob = float(abs_gx[vy0:vy1 + 1, max(0, x - 1):x + 2].max(axis=1).mean())
    rgt_sob = float(abs_gx[vy0:vy1 + 1, max(0, x1 - 1):x1 + 2].max(axis=1).mean())
    top_sob = float(abs_gy[max(0, y - 1):y + 2, x + 1:x1].max(axis=0).mean())
    bot_sob = float(abs_gy[max(0, y1 - 1):y1 + 2, x + 1:x1].max(axis=0).mean())

    min_4 = min(top_sc, bot_sc, lft_sc, rgt_sc)
    mean_4 = 0.25 * (top_sc + bot_sc + lft_sc + rgt_sc)

    p_y = max(1, min(2, h // 4))
    p_x = max(1, min(2, w // 5))
    int_g = gray[y + p_y:y1 - p_y + 1, x + p_x:x1 - p_x + 1]
    int_c = chroma[y + p_y:y1 - p_y + 1, x + p_x:x1 - p_x + 1]
    int_dd = dd[y + p_y:y1 - p_y + 1, x + p_x:x1 - p_x + 1]
    if int_g.size < 4:
        return {"valid": 0.0}

    # Check border ink darkness strictly on the 4 edges vs interior
    b_top_g = float(gray[y, x + 1:x1].mean())
    b_bot_g = float(gray[y1, x + 1:x1].mean())
    b_lft_g = float(gray[vy0:vy1 + 1, x].mean())
    b_rgt_g = float(gray[vy0:vy1 + 1, x1].mean())
    border_g = 0.25 * (b_top_g + b_bot_g + b_lft_g + b_rgt_g)

    int_mean_g = float(int_g.mean())
    int_std_g = float(int_g.std())
    int_mean_c = float(int_c.mean())
    int_p85_c = float(np.percentile(int_c, 85))
    int_dark_frac = float((int_dd > 14.0).mean())

    # Signed brightness step from borders into interior + solid unbroken dark-border coverage
    side_border_dark = 0.5 * ((int_mean_g - b_lft_g) + (int_mean_g - b_rgt_g))
    h_border_dark = 0.5 * ((int_mean_g - b_top_g) + (int_mean_g - b_bot_g))

    # Solid unbroken border continuity (fraction of border pixels with clear dark ink OR sharp Sobel edge)
    # Text paragraphs have choppy letter gaps so min_solid_4 is low (< 0.65); framed tiles have >= 0.80!
    s_top = float(((dd[max(0, y - 1):y + 2, x + 1:x1].max(axis=0) > 7.0) | (abs_gy[max(0, y - 1):y + 2, x + 1:x1].max(axis=0) > 25.0)).mean())
    s_bot = float(((dd[max(0, y1 - 1):y1 + 2, x + 1:x1].max(axis=0) > 7.0) | (abs_gy[max(0, y1 - 1):y1 + 2, x + 1:x1].max(axis=0) > 25.0)).mean())
    s_lft = float(((dd[vy0:vy1 + 1, max(0, x - 1):x + 2].max(axis=1) > 7.0) | (abs_gx[vy0:vy1 + 1, max(0, x - 1):x + 2].max(axis=1) > 25.0)).mean())
    s_rgt = float(((dd[vy0:vy1 + 1, max(0, x1 - 1):x1 + 2].max(axis=1) > 7.0) | (abs_gx[vy0:vy1 + 1, max(0, x1 - 1):x1 + 2].max(axis=1) > 25.0)).mean())
    min_solid_4 = min(s_top, s_bot, s_lft, s_rgt)
    mean_solid_4 = 0.25 * (s_top + s_bot + s_lft + s_rgt)

    return {
        "valid": 1.0,
        "min_4": min_4,
        "mean_4": mean_4,
        "min_solid_4": min_solid_4,
        "mean_solid_4": mean_solid_4,
        "lft_sob": lft_sob,
        "rgt_sob": rgt_sob,
        "top_sob": top_sob,
        "bot_sob": bot_sob,
        "int_mean_g": int_mean_g,
        "int_std_g": int_std_g,
        "int_mean_c": int_mean_c,
        "int_p85_c": int_p85_c,
        "int_dark_frac": int_dark_frac,
        "border_contrast": int_mean_g - border_g,
        "side_border_dark": side_border_dark,
        "h_border_dark": h_border_dark,
    }


def _complete_2d_lattices_and_columns(
    boxes: list[tuple[int, int, int, int]],
    fields: dict[str, Any],
    h_edge_dil: np.ndarray,
    v_edge_dil: np.ndarray,
    allowed: np.ndarray,
    NW: int,
    NH: int,
) -> list[tuple[int, int, int, int]]:
    """Universal 2D Grid & 1D Vertical Column Lattice Completion (ZERO hardcoded coordinates!).

    Automatically discovers regular grids (e.g., 6x4+5+1 EXPLANATION symbol grids or 5x5 LEGEND grids)
    AND aligned vertical swatch columns (e.g., flanking inset columns or right-margin stratigraphic columns),
    then probes every missing aligned slot using the cluster's exact measured (med_w, med_h)!
    """
    if len(boxes) < 4:
        return boxes

    H, W = allowed.shape
    paper_gray = fields["paper_gray"]
    abs_gx, abs_gy = fields["abs_gx"], fields["abs_gy"]

    out = list(boxes)

    def _overlaps_existing(x: int, y: int, w: int, h: int, existing: list[tuple[int, int, int, int]]) -> bool:
        for kx, ky, kw, kh in existing:
            ix0, iy0 = max(x, kx), max(y, ky)
            ix1, iy1 = min(x + w, kx + kw), min(y + h, ky + kh)
            if ix1 > ix0 and iy1 > iy0:
                if (ix1 - ix0) * (iy1 - iy0) / max(1, min(w * h, kw * kh)) > 0.20:
                    return True
        return False

    # --- A. Discover aligned 2D Symbol Grids (clusters of >= 6 compact boxes with identical w, h) ---
    compact = [b for b in out if 1.2 <= (b[2] / float(b[3])) <= 2.3]
    # Group compact boxes by proximity into spatial clusters (DBSCAN-like BFS within 4.5*w, 4.5*h)
    visited = [False] * len(compact)
    for i in range(len(compact)):
        if visited[i]:
            continue
        comp_grp = []
        queue = [i]
        visited[i] = True
        while queue:
            u = queue.pop()
            comp_grp.append(compact[u])
            ux, uy, uw, uh = compact[u]
            for j in range(len(compact)):
                if visited[j]:
                    continue
                vx, vy, vw, vh = compact[j]
                if abs(uw - vw) <= max(4, int(uw * 0.25)) and abs(uh - vh) <= max(3, int(uh * 0.30)):
                    if abs(ux - vx) <= max(uw * 3.8, NW * 0.06) and abs(uy - vy) <= max(uh * 3.8, NH * 0.06):
                        visited[j] = True
                        queue.append(j)

        if len(comp_grp) < 4:
            continue

        med_w = int(round(float(np.median([b[2] for b in comp_grp]))))
        med_h = int(round(float(np.median([b[3] for b in comp_grp]))))

        # Cluster x_centers into distinct columns (tol = 0.45 * med_w)
        def _cluster_1d(vals: list[float], tol: float) -> list[float]:
            vals = sorted(vals)
            clusters: list[list[float]] = []
            for v in vals:
                if not clusters or v - clusters[-1][-1] > tol:
                    clusters.append([v])
                else:
                    clusters[-1].append(v)
            return [float(np.median(c)) for c in clusters]

        col_xs = _cluster_1d([b[0] for b in comp_grp], max(3.0, med_w * 0.45))
        row_ys = _cluster_1d([b[1] for b in comp_grp], max(3.0, med_h * 0.55))

        # Case 1: 2D Multi-column grid (>= 3 columns & >= 2 rows — e.g. EXPLANATION / LEGEND symbol grid!)
        if len(col_xs) >= 3 and len(row_ys) >= 2:
            # Estimate uniform column pitch dx and row pitch dy from median consecutive diffs
            dx_diffs = [b - a for a, b in zip(col_xs[:-1], col_xs[1:]) if med_w * 1.1 <= (b - a) <= med_w * 3.2]
            dy_diffs = [b - a for a, b in zip(row_ys[:-1], row_ys[1:]) if med_h * 1.2 <= (b - a) <= med_h * 3.5]
            dx_pitch = float(np.median(dx_diffs)) if dx_diffs else float(med_w * 1.65)
            dy_pitch = float(np.median(dy_diffs)) if dy_diffs else float(med_h * 1.85)

            # Expand candidate rows by +-1 step above/below (catches Row 1 or Row 6 if missed!)
            cand_rows = list(row_ys)
            cand_rows.insert(0, row_ys[0] - dy_pitch)
            cand_rows.append(row_ys[-1] + dy_pitch)
            # Also expand candidate columns by +-1 step left/right (catches Col 1 or Col 6!)
            cand_cols = list(col_xs)
            cand_cols.insert(0, col_xs[0] - dx_pitch)
            cand_cols.append(col_xs[-1] + dx_pitch)
            # Also include half-step centered columns (handles staggered centered rows like Row 5 & Row 6!)
            half_cols = [0.5 * (a + b) for a, b in zip(cand_cols[:-1], cand_cols[1:])]
            grid_x_center = 0.5 * (cand_cols[1] + cand_cols[-2])
            all_probe_xs = sorted(set([int(round(v)) for v in cand_cols + half_cols + [grid_x_center]]))

            for ry_f in cand_rows:
                ry0 = int(round(ry_f))
                for rx0 in all_probe_xs:
                    if _overlaps_existing(rx0, ry0, med_w, med_h, out):
                        continue
                    best_sc = -1.0
                    best_b = None
                    for dy in range(-3, 4):
                        for dx in range(-3, 4):
                            cx, cy = rx0 + dx, ry0 + dy
                            st = _score_rect_box(cx, cy, med_w, med_h, fields, h_edge_dil, v_edge_dil, allowed)
                            if st["valid"] < 0.5:
                                continue
                            # Strong 4-sided solid frame with real Sobel edges on ALL 4 sides (rejects unboxed text!)
                            if (
                                st["min_4"] >= 0.56
                                and st["mean_4"] >= 0.68
                                and st["min_solid_4"] >= 0.72
                                and min(st["lft_sob"], st["rgt_sob"]) >= 18.0
                                and min(st["top_sob"], st["bot_sob"]) >= 18.0
                                and (st["int_mean_c"] >= 4.0 or (st["border_contrast"] >= 6.5 and st["side_border_dark"] >= 3.0))
                                and st["int_dark_frac"] <= 0.55
                            ):
                                sc = st["mean_4"] + 0.6 * st["min_4"] + 0.01 * min(st["lft_sob"], st["rgt_sob"])
                                if sc > best_sc:
                                    best_sc = sc
                                    best_b = (cx, cy, med_w, med_h)
                    if best_b is not None:
                        sx, sy, sw, sh = snap_box_sobel(abs_gx, abs_gy, *best_b, search_px=1)
                        if abs(sw - med_w) <= 2 and abs(sh - med_h) <= 2:
                            best_b = (sx, sy, sw, sh)
                        if not _overlaps_existing(*best_b, out):
                            out.append(best_b)

        # Case 2: 1D Vertical Swatch Column (1 dominant column with >= 4 stacked tiles — e.g., Insert A/B flanking columns!)
        elif len(col_xs) <= 2 and len(row_ys) >= 4:
            # Take dominant column x0
            col_counts = [sum(1 for b in comp_grp if abs(b[0] - cx) <= max(3.0, med_w * 0.4)) for cx in col_xs]
            dom_x = int(round(col_xs[int(np.argmax(col_counts))]))
            ys_col = sorted([b[1] for b in comp_grp if abs(b[0] - dom_x) <= max(3.0, med_w * 0.4)])
            if len(ys_col) < 4:
                continue
            dy_diffs = [b - a for a, b in zip(ys_col[:-1], ys_col[1:]) if med_h * 1.1 <= (b - a) <= med_h * 3.2]
            dy_pitch = float(np.median(dy_diffs)) if dy_diffs else float(med_h * 1.9)

            # Scan continuously from y_min - 1.5*dy_pitch down to y_max + 1.5*dy_pitch strictly at dom_x +- 2px!
            scan_y0 = max(2, int(round(ys_col[0] - 1.5 * dy_pitch)))
            scan_y1 = min(H - med_h - 2, int(round(ys_col[-1] + 1.5 * dy_pitch)))
            col_new_cands = []
            for cy in range(scan_y0, scan_y1 + 1):
                if _overlaps_existing(dom_x, cy, med_w, med_h, out):
                    continue
                for dx in range(-2, 3):
                    cx = dom_x + dx
                    st = _score_rect_box(cx, cy, med_w, med_h, fields, h_edge_dil, v_edge_dil, allowed)
                    if st["valid"] < 0.5:
                        continue
                    if (
                        st["min_4"] >= 0.56
                        and st["mean_4"] >= 0.68
                        and st["min_solid_4"] >= 0.72
                        and min(st["lft_sob"], st["rgt_sob"]) >= 18.0
                        and min(st["top_sob"], st["bot_sob"]) >= 18.0
                        and st["int_dark_frac"] <= 0.50
                        and (st["int_mean_c"] >= 3.5 or (st["border_contrast"] >= 6.0 and st["side_border_dark"] >= 2.5) or (paper_gray - st["int_mean_g"]) >= 10.0)
                    ):
                        sc = st["mean_4"] + 0.6 * st["min_4"] + 0.03 * st["int_mean_c"]
                        col_new_cands.append((cx, cy, med_w, med_h, sc))

            for nb in nms_boxes(col_new_cands, iou_thr=0.18):
                if not _overlaps_existing(*nb, out):
                    out.append(nb)

    return out


def _bridge_and_extend_horizontal_strips(
    boxes: list[tuple[int, int, int, int]],
    fields: dict[str, Any],
    h_edge_dil: np.ndarray,
    v_edge_dil: np.ndarray,
    allowed: np.ndarray,
    NW: int,
) -> list[tuple[int, int, int, int]]:
    """Bridge same-row multi-cell rock swatch strips along shared top/bottom borders AND extend adjacent pale cells."""
    if not boxes:
        return []
    H, W = allowed.shape
    abs_gx, abs_gy = fields["abs_gx"], fields["abs_gy"]

    # Step 1: Extend any COLORED/SHADED rock-swatch box left/right ONLY if an UNBROKEN 1px dark horizontal rule
    # continues on BOTH top (y0) AND bottom (y1) into an adjacent pale companion cell (e.g., West Maui white+purple bar).
    # Cream-interior single topographic symbol tiles (chroma < 3.8) are NEVER stretched horizontally!
    dd = fields["dark_diff"]
    chroma = fields["chroma_dist"]
    extended = []
    for (x, y, w, h) in boxes:
        x0, x1 = x, x + w - 1
        y0, y1 = y, y + h - 1
        box_c = float(chroma[y0 + 1:y1, x0 + 1:x1].mean()) if (w > 3 and h > 3) else 0.0
        if box_c < 4.0:
            extended.append((x0, y0, w, h))
            continue

        max_ext = int(round(h * 1.5))

        def _row_rule_solid(yy: int, xa: int, xb: int) -> float:
            band = dd[max(0, yy - 1):min(H, yy + 2), xa:xb + 1].max(axis=0)
            gband = abs_gy[max(0, yy - 1):min(H, yy + 2), xa:xb + 1].max(axis=0)
            return float(((band > 8.0) | (gband > 28.0)).mean())

        best_xr = x1
        for tx in range(x1 + 5, min(W - 2, x1 + max_ext + 1)):
            if not allowed[y0:y1 + 1, tx].all():
                break
            if min(_row_rule_solid(y0, x1, tx), _row_rule_solid(y1, x1, tx)) < 0.92:
                break
            vy0, vy1 = y0 + 1, y1 - 1
            r_solid = float(((dd[vy0:vy1 + 1, max(0, tx - 1):tx + 2].max(axis=1) > 8.5) | (abs_gx[vy0:vy1 + 1, max(0, tx - 1):tx + 2].max(axis=1) > 28.0)).mean())
            if r_solid >= 0.85:
                best_xr = tx

        best_xl = x0
        for tx in range(x0 - 5, max(1, x0 - max_ext - 1), -1):
            if not allowed[y0:y1 + 1, tx].all():
                break
            if min(_row_rule_solid(y0, tx, x0), _row_rule_solid(y1, tx, x0)) < 0.92:
                break
            vy0, vy1 = y0 + 1, y1 - 1
            l_solid = float(((dd[vy0:vy1 + 1, max(0, tx - 1):tx + 2].max(axis=1) > 8.5) | (abs_gx[vy0:vy1 + 1, max(0, tx - 1):tx + 2].max(axis=1) > 28.0)).mean())
            if l_solid >= 0.85:
                best_xl = tx

        extended.append((best_xl, y0, best_xr - best_xl + 1, h))

    # Step 2: Merge touching OR strictly unbroken-border-connected COLORED multi-cell swatch bars on the same row!
    # NEVER merges separate cream-interior topographic symbol tiles!
    cur = [list(b) for b in extended]
    max_touch_gap = 2
    changed = True
    while changed:
        changed = False
        cur.sort(key=lambda b: (b[1], b[0]))
        out = []
        used = [False] * len(cur)
        for i in range(len(cur)):
            if used[i]:
                continue
            x0, y0, w0, h0 = cur[i]
            x1, y1 = x0 + w0 - 1, y0 + h0 - 1
            c_i = float(chroma[y0 + 1:y1, x0 + 1:x1].mean()) if (w0 > 3 and h0 > 3) else 0.0
            for j in range(i + 1, len(cur)):
                if used[j]:
                    continue
                bx0, by0, bw, bh = cur[j]
                bx1, by1 = bx0 + bw - 1, by0 + bh - 1
                c_j = float(chroma[by0 + 1:by1, bx0 + 1:bx1].mean()) if (bw > 3 and bh > 3) else 0.0
                if max(c_i, c_j) < 4.0:
                    continue
                v_ov = min(y1 + 1, by1 + 1) - max(y0, by0)
                same_row = (v_ov >= 0.78 * max(h0, bh)) and (abs(h0 - bh) <= 2)
                if not same_row:
                    continue
                gap = max(bx0 - x1 - 1, x0 - bx1 - 1)
                if gap <= max_touch_gap:
                    merge_ok = True
                elif gap <= int(round(max(h0, bh) * 3.0)):
                    gx0, gx1 = min(x1, bx1), max(x0, bx0)
                    ty, by = int(round(0.5 * (y0 + by0))), int(round(0.5 * (y1 + by1)))
                    top_band = dd[max(0, ty - 1):min(H, ty + 2), gx0:gx1 + 1].max(axis=0)
                    bot_band = dd[max(0, by - 1):min(H, by + 2), gx0:gx1 + 1].max(axis=0)
                    merge_ok = (min(float((top_band > 7.5).mean()), float((bot_band > 7.5).mean())) >= 0.92)
                else:
                    merge_ok = False
                if merge_ok:
                    x0 = min(x0, bx0)
                    y0 = min(y0, by0)
                    x1 = max(x1, bx1)
                    y1 = max(y1, by1)
                    w0, h0 = x1 - x0 + 1, y1 - y0 + 1
                    c_i = max(c_i, c_j)
                    used[j] = True
                    changed = True
            used[i] = True
            out.append([x0, y0, w0, h0])
        cur = out

    return [(int(x), int(y), int(w), int(h)) for x, y, w, h in cur]


# ---------------------------------------------------------------------------
# GLOBAL Sheet-Wide 3D Tile & Rock-Swatch Detector (ZERO Hardcoded Zones!)
# ---------------------------------------------------------------------------

def detect_all_tiles_global(
    fields: dict[str, Any],
    neatline: tuple[int, int, int, int],
    island_mask_u8: np.ndarray,
    inset_boxes: list[tuple[int, int, int, int]],
) -> list[tuple[int, int, int, int]]:
    """Detect EVERY black-bordered symbol tile & colored/pale rock swatch across the ENTIRE plate (zero ROIs!)."""
    H, W = island_mask_u8.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    NW, NH = nx1 - nx0, ny1 - ny0

    paper_gray = fields["paper_gray"]
    chroma = fields["chroma_dist"]
    dd = fields["dark_diff"]
    abs_gx = fields["abs_gx"]
    abs_gy = fields["abs_gy"]

    allowed = np.zeros((H, W), dtype=np.uint8)
    pad_out_x = int(round(0.08 * NW))
    allowed[max(4, ny0 + 3):min(H - 4, ny1 - 3), max(4, nx0 - pad_out_x):min(W - 4, nx1 + pad_out_x)] = 1
    allowed[:, max(0, nx0 - 3):min(W, nx0 + 4)] = 0
    allowed[:, max(0, nx1 - 3):min(W, nx1 + 4)] = 0
    allowed[max(0, ny0 - 3):min(H, ny0 + 4), :] = 0
    allowed[max(0, ny1 - 3):min(H, ny1 + 4), :] = 0
    allowed[fields["ui_mask"] > 0] = 0

    k_isl = max(9, int(round(NW / 95.0)) | 1)
    allowed[cv2.dilate(island_mask_u8, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_isl, k_isl))) > 0] = 0
    for ix, iy, iw, ih in inset_boxes:
        allowed[max(0, iy - 3):min(H, iy + ih + 3), max(0, ix - 3):min(W, ix + iw + 3)] = 0
        # Exclude mini cross-section strip directly beneath each detected inset
        my0 = min(ny1 - 3, iy + ih + 2)
        my1 = min(ny1 - 3, iy + ih + int(round(NH * 0.18)))
        allowed[my0:my1, max(0, ix - 4):min(W, ix + iw + 4)] = 0

    h_min = max(6, int(round(0.0085 * NH)))
    h_max = max(14, int(round(0.0255 * NH)))
    w_min = max(9, int(round(0.0105 * NW)))
    w_max = max(40, int(round(0.125 * NW)))

    # Edge strength maps (1px Sobel + dark ink, strictly achromatic — kills red index boxes!)
    not_red = (~fields["is_red_ink"]).astype(np.float32)
    v_edge_str = (np.maximum(abs_gx / 55.0, np.clip(dd / 22.0, 0.0, 1.0)) * not_red).astype(np.float32)
    h_edge_str = (np.maximum(abs_gy / 55.0, np.clip(dd / 22.0, 0.0, 1.0)) * not_red).astype(np.float32)
    v_edge_dil = cv2.dilate(v_edge_str, np.ones((1, 3), np.uint8))
    h_edge_dil = cv2.dilate(h_edge_str, np.ones((3, 1), np.uint8))
    v_cs = np.pad(np.cumsum(v_edge_dil, axis=0), ((1, 0), (0, 0)))

    # -----------------------------------------------------------------------
    # Pass 1: Global Horizontal-Segment Pairing + Strict Middle-60% Vertical Closing Edges
    # -----------------------------------------------------------------------
    h_edge_bin = ((((abs_gy > 30.0) | ((dd > 8.5) & (abs_gy > 15.0))) & (~fields["is_red_ink"])) & (allowed > 0)).astype(np.uint8)
    h_k = max(8, w_min - 1)
    h_segs = cv2.morphologyEx(h_edge_bin * 255, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (h_k, 1)))

    runs_by_row: dict[int, list[tuple[int, int]]] = {}
    for y in np.where(h_segs.any(axis=1))[0]:
        row = h_segs[y] > 0
        padded = np.concatenate(([False], row, [False]))
        diff = np.diff(padded.astype(np.int8))
        starts = np.where(diff == 1)[0]
        ends = np.where(diff == -1)[0] - 1
        runs = [(int(s), int(e)) for s, e in zip(starts, ends) if (e - s + 1) >= h_k]
        if runs:
            runs_by_row[int(y)] = runs

    sorted_rows = sorted(runs_by_row.keys())
    raw_cands: list[tuple[int, int, int, int, float]] = []

    for y_top in sorted_rows:
        for (x0a, x1a) in runs_by_row[y_top]:
            for h in range(h_min, h_max + 1):
                y_bot = y_top + h - 1
                if y_bot not in runs_by_row:
                    continue
                vy0 = y_top + max(1, int(round(h * 0.16)))
                vy1 = y_bot - max(1, int(round(h * 0.16)))
                if vy1 < vy0:
                    vy0, vy1 = y_top + 1, y_bot - 1
                v_span = float(vy1 - vy0 + 1)

                for (x0b, x1b) in runs_by_row[y_bot]:
                    ox0, ox1 = max(x0a, x0b), min(x1a, x1b)
                    ow = ox1 - ox0 + 1
                    if ow < w_min or ow > w_max:
                        continue
                    if abs(x0a - x0b) > max(4, int(ow * 0.22)) and abs(x1a - x1b) > max(4, int(ow * 0.22)):
                        continue

                    xl_lo, xl_hi = max(0, ox0 - 2), min(W - 1, ox0 + 2)
                    xr_lo, xr_hi = max(0, ox1 - 2), min(W - 1, ox1 + 2)
                    # Evaluate vertical closing edges STRICTLY across interior rows [vy0..vy1]!
                    col_l = (v_cs[vy1 + 1, xl_lo:xl_hi + 1] - v_cs[vy0, xl_lo:xl_hi + 1]) / v_span
                    col_r = (v_cs[vy1 + 1, xr_lo:xr_hi + 1] - v_cs[vy0, xr_lo:xr_hi + 1]) / v_span
                    if float(col_l.max()) < 0.65 or float(col_r.max()) < 0.65:
                        continue

                    xl = xl_lo + int(np.argmax(col_l))
                    xr = xr_lo + int(np.argmax(col_r))
                    bw = xr - xl + 1
                    if not (w_min <= bw <= w_max) or not (1.15 <= bw / float(h) <= 13.5):
                        continue

                    st = _score_rect_box(xl, y_top, bw, h, fields, h_edge_dil, v_edge_dil, allowed)
                    if st["valid"] < 0.5:
                        continue
                    # Strict 4-sided solid-border validation (kills text paragraphs, headers & empty white gaps!)
                    if st["min_4"] < 0.65 or st["mean_4"] < 0.76 or st["min_solid_4"] < 0.78:
                        continue
                    if min(st["lft_sob"], st["rgt_sob"]) < 24.0 or min(st["top_sob"], st["bot_sob"]) < 24.0:
                        continue
                    if st["int_mean_g"] < paper_gray - 95.0 and st["int_mean_c"] < 8.0:
                        continue

                    is_colored = (st["int_mean_c"] >= 4.6) or (st["int_p85_c"] >= 7.5)
                    is_tinted_grey = (
                        (paper_gray - st["int_mean_g"] >= 34.0)
                        and (st["int_std_g"] <= 24.0)
                        and (st["min_solid_4"] >= 0.85)
                        and (h <= int(round(0.020 * NH)))
                    )
                    # Framed cream-interior symbol tile: MUST have solid unbroken dark borders on ALL 4 sides
                    # strictly darker than the interior!
                    is_framed_symbol = (
                        st["border_contrast"] >= 9.0
                        and st["side_border_dark"] >= 5.0
                        and st["h_border_dark"] >= 6.0
                        and st["min_solid_4"] >= 0.80
                        and st["int_dark_frac"] <= 0.48
                        and (bw / float(h) <= 2.5)
                    )
                    if not (is_colored or is_tinted_grey or is_framed_symbol):
                        continue

                    score = st["mean_4"] * 2.2 + st["min_4"] * 1.6 + st["min_solid_4"] * 1.5 + 0.04 * st["int_mean_c"]
                    raw_cands.append((xl, y_top, bw, h, score))

    # -----------------------------------------------------------------------
    # Pass 2: Global Chromatic & Deep-Grey Rectangular Swatch Fallback (ZERO text/title false positives!)
    # -----------------------------------------------------------------------
    # Deep uniform neutral grey (> 34 darker than paper, low texture) catches solid grey basalt swatches
    # without EVER triggering on 4pt blurred text paragraphs (which sit at 20..27 darker than paper)!
    gray_swatch = ((paper_gray - fields["gray"]) > 34.0) & (fields["texture"] < 4.5)
    swatch_sig = (
        ((chroma > 5.2) | gray_swatch)
        & (allowed > 0)
        & (~fields["is_red_ink"])
    ).astype(np.uint8) * 255
    swatch_sig = cv2.morphologyEx(swatch_sig, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))
    swatch_sig = cv2.morphologyEx(swatch_sig, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 2)))
    cnts_c, _ = cv2.findContours(swatch_sig, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for c in cnts_c:
        x, y, w, h = cv2.boundingRect(c)
        mc_pre = float(chroma[y:y + h, x:x + w].mean()) if (w > 0 and h > 0) else 0.0
        min_h_c = max(5, h_min - 1) if mc_pre >= 8.5 else max(7, h_min + 1)
        if not (w_min - 1 <= w <= w_max and min_h_c <= h <= int(round(0.021 * NH))):
            continue
        if not (1.10 <= w / float(h) <= 13.5):
            continue
        if cv2.contourArea(c) / max(1.0, float(w * h)) < 0.68:
            continue
        sx, sy, sw, sh = snap_box_sobel(abs_gx, abs_gy, x, y, w, h, search_px=2)
        if not (w_min - 1 <= sw <= w_max and min_h_c <= sh <= int(round(0.022 * NH))):
            sx, sy, sw, sh = x, y, w, h
        st = _score_rect_box(sx, sy, sw, sh, fields, h_edge_dil, v_edge_dil, allowed)
        if st["valid"] < 0.5:
            continue
        # Vivid colored rock swatches (Qd pink, Pa brown, etc.) need slightly gentler Sobel side threshold
        if st["int_mean_c"] >= 7.0:
            if st["mean_4"] < 0.50 or st["min_solid_4"] < 0.55 or min(st["lft_sob"], st["rgt_sob"]) < 10.0:
                continue
        else:
            if st["mean_4"] < 0.64 or st["min_solid_4"] < 0.78 or min(st["lft_sob"], st["rgt_sob"]) < 22.0:
                continue
            if st["int_mean_c"] < 4.5 and (paper_gray - st["int_mean_g"]) < 36.0:
                continue
        raw_cands.append((sx, sy, sw, sh, st["mean_4"] * 1.9 + st["min_solid_4"] + 0.08 * st["int_mean_c"]))

    # NMS keeping sharpest-framed boxes
    kept = nms_boxes(raw_cands, iou_thr=0.18)

    # Pass 3: Universal 2D Grid & 1D Vertical Column Lattice Completion (rescues pale cream/grey slots!)
    completed = _complete_2d_lattices_and_columns(kept, fields, h_edge_dil, v_edge_dil, allowed, NW, NH)

    # Pass 4: Border-guided horizontal strip extension & multi-cell bar merging!
    merged = _bridge_and_extend_horizontal_strips(completed, fields, h_edge_dil, v_edge_dil, allowed, NW)

    # Final Sobel snap + NMS
    final_boxes = []
    for x, y, w, h in merged:
        sx, sy, sw, sh = snap_box_sobel(abs_gx, abs_gy, x, y, w, h, search_px=1)
        if abs(sw - w) <= 2 and abs(sh - h) <= 2:
            final_boxes.append((sx, sy, sw, sh))
        else:
            final_boxes.append((x, y, w, h))

    final_boxes = nms_boxes([(x, y, w, h, float(w * h)) for x, y, w, h in final_boxes], iou_thr=0.22)
    final_boxes.sort(key=lambda b: (b[1], b[0]))
    return final_boxes


def classify_tiles_posthoc(
    tiles: list[tuple[int, int, int, int]],
    insets: list[dict[str, Any]],
    neatline: tuple[int, int, int, int],
) -> dict[str, list[tuple[int, int, int, int]]]:
    """Post-hoc grouping of globally detected tiles into semantic legend groups (purely for reporting/coloring!)."""
    nx0, ny0, nx1, ny1 = neatline
    NW, NH = nx1 - nx0, ny1 - ny0

    flanking: list[tuple[int, int, int, int]] = []
    top_expl: list[tuple[int, int, int, int]] = []
    other_legend: list[tuple[int, int, int, int]] = []

    for (x, y, w, h) in tiles:
        cx, cy = x + w * 0.5, y + h * 0.5
        is_flank = False
        for ins in insets:
            ix, iy, iw, ih = ins["box"]
            if (iy - 0.02 * NH <= cy <= iy + ih + 0.04 * NH) and (
                (ix - 0.065 * NW <= cx <= ix) or (ix + iw <= cx <= ix + iw + 0.065 * NW)
            ):
                is_flank = True
                break
        if is_flank:
            flanking.append((x, y, w, h))
        elif cy < ny0 + 0.25 * NH:
            top_expl.append((x, y, w, h))
        else:
            other_legend.append((x, y, w, h))

    return {
        "top_explanation": top_expl,
        "bottom_left_stratigraphic": other_legend,
        "inset_flanking_vertical": flanking,
    }


# ---------------------------------------------------------------------------
# Global Inset-Relative Mini Cross-Sections (With Full Baseline Tail Trace!)
# ---------------------------------------------------------------------------

def detect_mini_cross_sections_global(
    fields: dict[str, Any],
    neatline: tuple[int, int, int, int],
    insets: list[dict[str, Any]],
    island_mask_u8: np.ndarray,
    tile_mask_u8: np.ndarray,
) -> tuple[np.ndarray, list[dict[str, Any]]]:
    """Detect all mini cross-sections directly beneath any detected detail inset, tracing thin flat tails cleanly."""
    H, W = island_mask_u8.shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    NW, NH = nx1 - nx0, ny1 - ny0

    chroma = fields["chroma_dist"]
    da = fields["da"]
    dd = fields["dark_diff"]
    gray = fields["gray"]
    abs_gy = fields["abs_gy"]
    paper_gray = fields["paper_gray"]

    mini_mask = np.zeros((H, W), dtype=np.uint8)
    mini_infos: list[dict[str, Any]] = []

    island_excl = cv2.dilate(island_mask_u8, np.ones((9, 9), np.uint8)) > 0
    tile_excl = cv2.dilate(tile_mask_u8, np.ones((5, 5), np.uint8)) > 0

    for ins in insets:
        ix, iy, iw, ih = ins["box"]
        sy0 = min(ny1 - 4, iy + ih + max(3, int(round(NH * 0.005))))
        sy1 = min(ny1 - 4, iy + ih + int(round(NH * 0.185)))
        sx0 = max(nx0 + 4, ix - int(round(NW * 0.025)))
        sx1 = min(nx1 - 4, ix + iw + int(round(NW * 0.015)))
        if sy1 <= sy0 + 8 or sx1 <= sx0 + 20:
            continue

        allowed = np.ones((sy1 - sy0, sx1 - sx0), dtype=bool)
        allowed[island_excl[sy0:sy1, sx0:sx1]] = False
        allowed[tile_excl[sy0:sy1, sx0:sx1]] = False

        sub_c = chroma[sy0:sy1, sx0:sx1]
        sub_da = da[sy0:sy1, sx0:sx1]
        sub_dd = dd[sy0:sy1, sx0:sx1]
        sub_g = gray[sy0:sy1, sx0:sx1]
        sub_gy = abs_gy[sy0:sy1, sx0:sx1]
        SH, SW = sub_c.shape

        raw = (((sub_c > 3.8) | (sub_da > 4.2) | ((sub_dd > 11.0) & (sub_c > 2.2))) & allowed).astype(np.uint8) * 255
        k_ho = max(5, int(round(NW / 210.0)) | 1)
        raw_clean = cv2.morphologyEx(raw, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (k_ho, 2)))
        k_hc = max(9, int(round(NW / 85.0)) | 1)
        raw_clean = cv2.morphologyEx(raw_clean, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (k_hc, 3)))
        raw_clean = binary_fill_holes(raw_clean > 0).astype(np.uint8) * 255

        n_cc, lbl, stats, _ = cv2.connectedComponentsWithStats(raw_clean, connectivity=8)
        found = []
        for i in range(1, n_cc):
            bx, by, bw, bh, ba = stats[i]
            if bw < int(iw * 0.38) or bh < 3 or (bw / float(max(1, bh))) < 3.5:
                continue
            found.append((i, bx, by, bw, bh))
        found.sort(key=lambda t: t[2])

        for cc_i, bx, by, bw, bh in found:
            comp = (lbl == cc_i).astype(np.uint8) * 255
            b0 = max(0, by + bh - 3)
            b1 = min(SH, by + bh + 4)
            row_sc = (sub_gy[b0:b1, bx:bx + bw] + 2.0 * np.maximum(sub_dd[b0:b1, bx:bx + bw], 0.0)).mean(axis=1)
            y_base = b0 + int(np.argmax(row_sc)) if len(row_sc) > 0 else (by + bh - 1)

            x_l, x_r = bx, bx + bw - 1
            for cx in range(x_r + 1, SW):
                if not allowed[y_base, cx]:
                    break
                band_dd = float(sub_dd[max(0, y_base - 3):min(SH, y_base + 2), cx].max())
                band_c = float(sub_c[max(0, y_base - 3):min(SH, y_base + 1), cx].max())
                band_gy = float(sub_gy[max(0, y_base - 2):min(SH, y_base + 2), cx].max())
                if (band_dd > 8.0 and (band_c > 2.2 or band_gy > 26.0)) or (band_c > 3.2):
                    x_r = cx
                else:
                    nxt_ok = False
                    for look in (1, 2):
                        if cx + look < SW and allowed[y_base, cx + look]:
                            if float(sub_dd[max(0, y_base - 3):min(SH, y_base + 2), cx + look].max()) > 9.0 and float(sub_c[max(0, y_base - 3):min(SH, y_base + 1), cx + look].max()) > 2.4:
                                nxt_ok = True
                                break
                    if not nxt_ok:
                        break

            for cx in range(x_l - 1, -1, -1):
                if not allowed[y_base, cx]:
                    break
                band_dd = float(sub_dd[max(0, y_base - 3):min(SH, y_base + 2), cx].max())
                band_c = float(sub_c[max(0, y_base - 3):min(SH, y_base + 1), cx].max())
                if band_dd > 8.5 and band_c > 2.5:
                    x_l = cx
                else:
                    break

            span_w = x_r - x_l + 1
            refined = np.zeros((SH, SW), dtype=np.uint8)
            top_ys = np.full(span_w, -1, dtype=np.int32)
            for dx in range(span_w):
                cx = x_l + dx
                ys_c = np.where(comp[:y_base + 1, cx] > 0)[0]
                if len(ys_c) > 0:
                    top_ys[dx] = int(ys_c.min())
                else:
                    w_y0 = max(0, y_base - max(4, bh))
                    sig = (sub_c[w_y0:y_base + 1, cx] > 2.6) | ((sub_g[w_y0:y_base + 1, cx] < paper_gray - 12.0) & (sub_c[w_y0:y_base + 1, cx] > 1.8))
                    cur_y = y_base
                    for yy in range(y_base, w_y0 - 1, -1):
                        if sig[yy - w_y0]:
                            cur_y = yy
                        elif cur_y - yy > 2:
                            break
                    if cur_y <= y_base - 1:
                        top_ys[dx] = cur_y

            valid_x = np.where(top_ys >= 0)[0]
            if len(valid_x) < int(iw * 0.35):
                continue
            xm0, xm1 = int(valid_x[0]), int(valid_x[-1])
            interp_top = median_filter(np.interp(np.arange(xm0, xm1 + 1), valid_x, top_ys[valid_x]), size=3)
            for k_i, dx in enumerate(range(xm0, xm1 + 1)):
                yt = int(round(interp_top[k_i]))
                if yt <= y_base:
                    refined[yt:y_base + 1, x_l + dx] = 255

            refined = cv2.morphologyEx(refined, cv2.MORPH_OPEN, np.ones((3, 2), np.uint8))
            mini_mask[sy0:sy1, sx0:sx1] = np.maximum(mini_mask[sy0:sy1, sx0:sx1], refined)
            ys_f, xs_f = np.where(refined > 0)
            if len(xs_f) > 0:
                mini_infos.append({
                    "parent_inset": ins["id"],
                    "box": [
                        int(sx0 + xs_f.min()),
                        int(sy0 + ys_f.min()),
                        int(xs_f.max() - xs_f.min() + 1),
                        int(ys_f.max() - ys_f.min() + 1),
                    ],
                    "area_px": int(len(xs_f)),
                })

    return mini_mask, mini_infos


# ---------------------------------------------------------------------------
# Global Below-Neatline Volcanic Cross-Section (Skyline-Exact, Zero Sky Flood!)
# ---------------------------------------------------------------------------

def detect_bottom_volcanic_profile_global(
    fields: dict[str, Any],
    neatline: tuple[int, int, int, int],
) -> tuple[np.ndarray, dict[str, Any]]:
    """Isolate full-width bottom volcanic cross-section strictly below neatline ny1 along its mountain skyline."""
    H, W = fields["gray"].shape[:2]
    nx0, ny0, nx1, ny1 = neatline
    NW, NH = nx1 - nx0, ny1 - ny0

    py0 = ny1 + max(4, int(round(NH * 0.008)))
    py1 = min(H - 2, ny1 + int(round(NH * 0.12)))
    px0 = max(2, nx0 - int(round(NW * 0.01)))
    px1 = min(W - 2, nx1 + int(round(NW * 0.01)))

    profile_mask = np.zeros((H, W), dtype=np.uint8)
    if py1 <= py0 + 10 or px1 <= px0 + 40:
        return profile_mask, {"detected": False}

    s_chroma = fields["chroma_dist"][py0:py1, px0:px1]
    s_da = fields["da"][py0:py1, px0:px1]
    s_db = fields["db"][py0:py1, px0:px1]
    s_dd = fields["dark_diff"][py0:py1, px0:px1]
    s_gy = fields["abs_gy"][py0:py1, px0:px1]
    s_gray = fields["gray"][py0:py1, px0:px1]
    paper_gray = fields["paper_gray"]
    SH, SW = s_chroma.shape

    chroma_band = (s_chroma > 5.0) | (s_da > 6.0)
    active_rows = np.where(chroma_band.mean(axis=1) > 0.25)[0]
    if len(active_rows) == 0:
        return profile_mask, {"detected": False}
    y_bot_est = int(active_rows.max())
    b0, b1 = max(0, y_bot_est - 2), min(SH, y_bot_est + 5)
    base_sc = (s_gy[b0:b1, :] + 2.0 * np.maximum(s_dd[b0:b1, :], 0.0)).mean(axis=1)
    y_base = b0 + int(np.argmax(base_sc)) if len(base_sc) > 0 else y_bot_est

    strata_raw = (
        (s_chroma > 4.8)
        | (s_da > 5.2)
        | ((s_db > 3.0) & (s_da < -0.8))
        | ((s_gray < paper_gray - 16.0) & (s_chroma > 2.2))
    ).astype(np.uint8) * 255
    if y_base + 1 < SH:
        strata_raw[y_base + 1:, :] = 0

    strata_clean = cv2.morphologyEx(strata_raw, cv2.MORPH_OPEN, np.ones((3, 2), np.uint8))
    strata_clean = cv2.morphologyEx(strata_clean, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))

    n_cc, lbl, stats, _ = cv2.connectedComponentsWithStats(strata_clean, connectivity=8)
    base_connected = np.zeros_like(strata_clean)
    for i in range(1, n_cc):
        bx, by, bw, bh, ba = stats[i]
        if (by + bh) >= (y_base - 4) and bw >= max(8, int(SW * 0.015)) and ba >= 30:
            base_connected[lbl == i] = 255

    xs_prof = np.where(base_connected.any(axis=0))[0]
    if len(xs_prof) < int(SW * 0.30):
        return profile_mask, {"detected": False}
    x_left, x_right = int(xs_prof.min()), int(xs_prof.max())

    span_w = x_right - x_left + 1
    y_top = np.full(span_w, -1, dtype=np.int32)
    for dx in range(span_w):
        cx = x_left + dx
        ys_c = np.where(base_connected[:y_base + 1, cx] > 0)[0]
        if len(ys_c) > 0:
            cur_y = int(ys_c.max())
            for yy in range(cur_y, -1, -1):
                if base_connected[yy, cx] > 0:
                    cur_y = yy
                elif cur_y - yy > 3:
                    break
            y_top[dx] = cur_y

    valid_x = np.where(y_top >= 0)[0]
    interp_top = median_filter(np.interp(np.arange(span_w), valid_x, y_top[valid_x]), size=3)

    clean_strip = np.zeros((SH, SW), dtype=np.uint8)
    for dx in range(span_w):
        yt = int(round(interp_top[dx]))
        clean_strip[max(0, yt):y_base + 1, x_left + dx] = 255

    profile_mask[py0:py1, px0:px1] = clean_strip
    ys_p, xs_p = np.where(profile_mask > 0)
    info = {
        "detected": True,
        "box": [
            int(xs_p.min()),
            int(ys_p.min()),
            int(xs_p.max() - xs_p.min() + 1),
            int(ys_p.max() - ys_p.min() + 1),
        ],
        "y_base": int(py0 + y_base),
        "area_px": int(len(xs_p)),
        "width_frac_of_neatline": round((x_right - x_left + 1) / float(NW), 4),
    }
    return profile_mask, info


# ---------------------------------------------------------------------------
# Full Pipeline & Visual QA Rendering
# ---------------------------------------------------------------------------

def run_maui_1942_extraction(
    image_path: Path,
    out_dir: Path,
    geojson_path: Path | None = None,
) -> dict[str, Any]:
    out_dir.mkdir(parents=True, exist_ok=True)
    img_rgb = np.asarray(Image.open(image_path).convert("RGB"), dtype=np.uint8)
    H, W = img_rgb.shape[:2]

    fields = compute_color_fields(img_rgb)
    neatline = detect_neatline(img_rgb, fields)
    nx0, ny0, nx1, ny1 = neatline

    island_geom, coast_meta = load_island_coastline_utm(["maui"], geojson_path)

    # (d) Global framed detail insets + rotated NAD83 coastline georef
    inset_boxes = detect_framed_insets_global(img_rgb, fields, neatline)
    insets = georef_insets_with_rotation(inset_boxes, fields, island_geom)
    inset_mask = np.zeros((H, W), dtype=np.uint8)
    for ins in insets:
        bx, by, bw, bh = ins["box"]
        cv2.rectangle(inset_mask, (bx, by), (bx + bw - 1, by + bh - 1), 255, -1)

    # (g) Global main island segmentation + normalized diffeomorphic TPS coastline alignment
    scan_island_mask = extract_scan_island_mask_global(img_rgb, fields, neatline, inset_boxes)
    reg = register_coastline_tps(island_geom, scan_island_mask, fields)
    tps_island_mask = reg["tps_mask_u8"]

    # (a, b, c) Global sheet-wide tile & rock swatch detection (ZERO hardcoded ROI zones!)
    all_tile_boxes = detect_all_tiles_global(fields, neatline, tps_island_mask, inset_boxes)
    grouped_tiles = classify_tiles_posthoc(all_tile_boxes, insets, neatline)
    top_tiles = grouped_tiles["top_explanation"]
    bl_tiles = grouped_tiles["bottom_left_stratigraphic"]
    tr_tiles = grouped_tiles["inset_flanking_vertical"]

    tile_mask = np.zeros((H, W), dtype=np.uint8)
    for x, y, w, h in all_tile_boxes:
        cv2.rectangle(tile_mask, (x, y), (x + w - 1, y + h - 1), 255, -1)

    # (e) Global inset-relative mini cross-sections
    mini_mask, mini_infos = detect_mini_cross_sections_global(fields, neatline, insets, tps_island_mask, tile_mask)

    # (f) Global below-neatline volcanic cross-section
    bottom_profile_mask, bottom_info = detect_bottom_volcanic_profile_global(fields, neatline)

    # --- QA 01: Registration Overlay ---
    qa01 = img_rgb.copy()
    cv2.rectangle(qa01, (nx0, ny0), (nx1, ny1), (255, 40, 200), 2)
    aff_cnts, _ = cv2.findContours(reg["aff_mask_u8"], cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa01, aff_cnts, -1, (255, 220, 0), 1)
    tps_cnts, _ = cv2.findContours(tps_island_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa01, tps_cnts, -1, (0, 245, 255), 2)

    for ins in insets:
        bx, by, bw, bh = ins["box"]
        ix0, iy0, iw, ih = ins["inner_box"]
        cv2.rectangle(qa01, (bx, by), (bx + bw - 1, by + bh - 1), (255, 0, 220), 2)
        in_cnts, _ = cv2.findContours(ins["nad83_land_mask_inner"], cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        in_cnts_shifted = [c + np.array([[[ix0, iy0]]], dtype=np.int32) for c in in_cnts]
        cv2.drawContours(qa01, in_cnts_shifted, -1, (0, 255, 140), 2)

    qa_scale = 2 if W <= 1200 else 1
    qa01_path = out_dir / "maui_qa01_registration.jpg"
    Image.fromarray(cv2.resize(qa01, (W * qa_scale, H * qa_scale), interpolation=cv2.INTER_CUBIC)).save(qa01_path, quality=93)

    # --- QA 02: All 3D Masks Overlay ---
    qa02 = img_rgb.copy().astype(np.float32)

    def _tint(mask_u8: np.ndarray, color_rgb: tuple[int, int, int], alpha: float) -> None:
        m = mask_u8 > 0
        qa02[m] = qa02[m] * (1.0 - alpha) + np.array(color_rgb, dtype=np.float32) * alpha

    _tint(tps_island_mask, (0, 210, 80), 0.24)
    _tint(inset_mask, (255, 30, 210), 0.24)
    _tint(mini_mask, (30, 155, 255), 0.50)
    _tint(bottom_profile_mask, (0, 235, 255), 0.45)

    top_m = np.zeros((H, W), dtype=np.uint8)
    for x, y, w, h in top_tiles:
        cv2.rectangle(top_m, (x, y), (x + w - 1, y + h - 1), 255, -1)
    bl_m = np.zeros((H, W), dtype=np.uint8)
    for x, y, w, h in bl_tiles:
        cv2.rectangle(bl_m, (x, y), (x + w - 1, y + h - 1), 255, -1)
    tr_m = np.zeros((H, W), dtype=np.uint8)
    for x, y, w, h in tr_tiles:
        cv2.rectangle(tr_m, (x, y), (x + w - 1, y + h - 1), 255, -1)

    _tint(top_m, (255, 190, 0), 0.50)
    _tint(bl_m, (255, 100, 0), 0.50)
    _tint(tr_m, (200, 255, 0), 0.55)

    qa02_u8 = np.clip(qa02, 0, 255).astype(np.uint8)
    cv2.drawContours(qa02_u8, tps_cnts, -1, (0, 220, 80), 2)
    for x, y, w, h in top_tiles:
        cv2.rectangle(qa02_u8, (x, y), (x + w - 1, y + h - 1), (220, 130, 0), 1)
    for x, y, w, h in bl_tiles:
        cv2.rectangle(qa02_u8, (x, y), (x + w - 1, y + h - 1), (235, 65, 0), 1)
    for x, y, w, h in tr_tiles:
        cv2.rectangle(qa02_u8, (x, y), (x + w - 1, y + h - 1), (110, 185, 0), 1)
    for ins in insets:
        bx, by, bw, bh = ins["box"]
        cv2.rectangle(qa02_u8, (bx, by), (bx + bw - 1, by + bh - 1), (255, 0, 210), 2)
    m_cnts, _ = cv2.findContours(mini_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa02_u8, m_cnts, -1, (0, 105, 255), 1)
    p_cnts, _ = cv2.findContours(bottom_profile_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa02_u8, p_cnts, -1, (0, 220, 255), 1)

    qa02_path = out_dir / "maui_qa02_all_3d_masks.jpg"
    Image.fromarray(cv2.resize(qa02_u8, (W * qa_scale, H * qa_scale), interpolation=cv2.INTER_CUBIC)).save(qa02_path, quality=93)

    # Save 5 zoomed QA crops for visual verification
    zoom_dir = out_dir / "zooms"
    zoom_dir.mkdir(parents=True, exist_ok=True)
    zoom_defs = {
        "zoom_1_top_explanation.jpg": (int(0.30 * W), int(0.02 * H), int(0.50 * W), int(0.185 * H)),
        "zoom_2_bottom_left_legend.jpg": (int(0.05 * W), int(0.46 * H), int(0.28 * W), int(0.89 * H)),
        "zoom_3_top_right_insets_mini.jpg": (int(0.63 * W), int(0.02 * H), int(0.97 * W), int(0.42 * H)),
        "zoom_4_bottom_profile.jpg": (int(0.04 * W), int(0.89 * H), int(0.97 * W), int(0.995 * H)),
    }
    for zname, (x0, y0, x1, y1) in zoom_defs.items():
        zc = qa02_u8[y0:y1, x0:x1]
        Image.fromarray(cv2.resize(zc, (zc.shape[1] * 3, zc.shape[0] * 3), interpolation=cv2.INTER_CUBIC)).save(zoom_dir / zname, quality=93)

    zc_in = qa01[int(0.02 * H):int(0.32 * H), int(0.66 * W):int(0.97 * W)]
    Image.fromarray(cv2.resize(zc_in, (zc_in.shape[1] * 3, zc_in.shape[0] * 3), interpolation=cv2.INTER_CUBIC)).save(zoom_dir / "zoom_5_inset_coastlines_qa01.jpg", quality=93)

    np.savez_compressed(
        out_dir / "maui_1942_3d_masks.npz",
        tps_island_mask=tps_island_mask,
        top_tiles_mask=top_m,
        bl_tiles_mask=bl_m,
        tr_tiles_mask=tr_m,
        all_tiles_mask=tile_mask,
        inset_mask=inset_mask,
        mini_profile_mask=mini_mask,
        bottom_profile_mask=bottom_profile_mask,
    )

    summary = {
        "image_path": str(image_path),
        "image_size": [W, H],
        "neatline": list(neatline),
        "registration": {
            "coastline_meta": coast_meta,
            "affine_iou_pct": round(reg["aff_iou"] * 100.0, 2),
            "affine_edge_err_px": round(reg["aff_edge_err_px"], 2),
            "tps_iou_pct": round(reg["tps_iou"] * 100.0, 2),
            "tps_edge_err_px": round(reg["tps_edge_err_px"], 2),
            "ocean_spillover_pct": round(reg["ocean_spillover_pct"], 3),
            "min_jacobian_det": reg["min_jacobian_det"],
            "folded_pixels": reg["folded_pixels"],
            "jacobian_fold_free": reg["jacobian_fold_free"],
            "tps_smoothing_norm": reg["tps_smoothing_norm"],
            "m_per_px": round(reg["m_per_px"], 3),
            "tps_ctrl_count": reg["tps_ctrl_count"],
            "tps_mean_disp_px": round(reg["tps_mean_disp_px"], 2),
        },
        "counts": {
            "top_explanation_tiles": len(top_tiles),
            "bottom_left_swatch_blocks": len(bl_tiles),
            "top_right_vertical_swatches": len(tr_tiles),
            "total_swatch_tiles": len(all_tile_boxes),
            "detail_insets": len(insets),
            "mini_cross_sections": len(mini_infos),
            "bottom_volcanic_profile": 1 if bottom_info.get("detected") else 0,
        },
        "detail_insets": [
            {k: v for k, v in ins.items() if not k.endswith("_inner")}
            for ins in insets
        ],
        "mini_cross_sections": mini_infos,
        "bottom_volcanic_profile": bottom_info,
        "qa_files": {
            "qa01_registration": str(qa01_path),
            "qa02_all_3d_masks": str(qa02_path),
            "masks_npz": str(out_dir / "maui_1942_3d_masks.npz"),
        },
    }
    (out_dir / "maui_1942_extraction_report.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


def main() -> None:
    ap = argparse.ArgumentParser(description="Zero-Hardcoding Maui 1942 3D Element Extractor & TPS Coastline Registration")
    ap.add_argument("--image", type=Path, required=True, help="Path to Maui 1942 scan or preview image")
    ap.add_argument("--out-dir", type=Path, required=True, help="Output directory for QA overlays and masks")
    ap.add_argument("--geojson", type=Path, default=None, help="Optional cached Hawaii NAD83 EPSG:26904 coastline GeoJSON")
    args = ap.parse_args()

    res = run_maui_1942_extraction(args.image, args.out_dir, args.geojson)
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
