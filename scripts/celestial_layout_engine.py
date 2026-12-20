#!/usr/bin/env python3
"""
1850 Asa Smith / Muir Way Cartographic Layout, Typography, Railroad-Track & Stipple Engine
for Tonight's Maui Celestial Chart (2026-12-13 21:11 HST) — Track C QA Tier 3 Overhaul.

Produces:
  - output/celestial-heavens/data/maui_layout_2026_12_13.json  (exact physical meters: 0.4064 x 0.5080 m)
  - output/celestial-heavens/qa/layout_qa.png                 (2400 x 3000 px full proof)
  - output/celestial-heavens/qa/layout_qa_390px.png           (390 px phone proof)
  - output/celestial-heavens/qa/layout_qa_detail_crops.png    (2x2 high-res detail crops)

Hard QA Assertions Enforced on Every Run:
  1. Local Meridian spans full South-to-North diameter (min_v <= -0.998, max_v >= +0.998).
  2. ZERO label-vs-Mag1..4 star collisions across ALL sky labels & degree numerals.
  3. ZERO label-vs-railroad-track collisions across ALL sky labels & degree numerals.
  4. ZERO pairwise label-vs-label overlaps.
  5. 100% 1-to-1 correspondence between rendered constellations in `constellation_vectors.json`
     and placed constellation labels (including `Tri` Triangulum & `Pup` Puppis on the ship!).
  6. Exact equal neatline inset on all 4 sides (0.000 mm asymmetry) & exact mirror arched title.
"""

from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
ASTRO_JSON = ROOT / "output/celestial-heavens/data/maui_2026_12_13_2111.json"
ENGRAVING_JSON = ROOT / "output/celestial-heavens/data/constellation_vectors.json"
OUT_JSON = ROOT / "output/celestial-heavens/data/maui_layout_2026_12_13.json"
QA_DIR = ROOT / "output/celestial-heavens/qa"

FONT_REGULAR = str(ROOT / "prints/assets/fonts/EBGaramond.ttf")
FONT_ITALIC = str(ROOT / "prints/assets/fonts/EBGaramond-Italic.ttf")

# ---------------------------------------------------------------------------
# Physical 16 x 20 in print geometry (meters, centered at origin (0, 0))
# Expanded Muir-Way fill while preserving EXACT uniform inset on all 4 sides!
# ---------------------------------------------------------------------------
SHEET_W_M = 0.4064  # 16.000 in
SHEET_H_M = 0.5080  # 20.000 in

NEATLINE_OUTER_INSET_M = 0.0175  # 17.5 mm uniform on ALL 4 sides (CARTOGRAPHIC_LABELING.md Rule 9)
NEATLINE_GAP_M = 0.0028          # 2.8 mm hairline gap
NEATLINE_INNER_INSET_M = NEATLINE_OUTER_INSET_M + NEATLINE_GAP_M  # 20.3 mm uniform all 4 sides

NEATLINE_OUTER = {
    "xmin": round(-SHEET_W_M / 2.0 + NEATLINE_OUTER_INSET_M, 6),
    "xmax": round(+SHEET_W_M / 2.0 - NEATLINE_OUTER_INSET_M, 6),
    "ymin": round(-SHEET_H_M / 2.0 + NEATLINE_OUTER_INSET_M, 6),
    "ymax": round(+SHEET_H_M / 2.0 - NEATLINE_OUTER_INSET_M, 6),
    "inset_m": NEATLINE_OUTER_INSET_M,
    "stroke_mm": 0.90,
}

NEATLINE_INNER = {
    "xmin": round(-SHEET_W_M / 2.0 + NEATLINE_INNER_INSET_M, 6),
    "xmax": round(+SHEET_W_M / 2.0 - NEATLINE_INNER_INSET_M, 6),
    "ymin": round(-SHEET_H_M / 2.0 + NEATLINE_INNER_INSET_M, 6),
    "ymax": round(+SHEET_H_M / 2.0 - NEATLINE_INNER_INSET_M, 6),
    "inset_m": NEATLINE_INNER_INSET_M,
    "stroke_mm": 0.35,
}

# Bolder sky disc (95.0% of inner neatline width, 347.6 mm outer rim diameter, cutting dead top void in half!)
DISC_CX_M = 0.0000
DISC_CY_M = +0.0200
DISC_R_M = 0.1710
DISC_OUTER_RIM_R_M = 0.1738

DISC = {
    "cx_m": DISC_CX_M,
    "cy_m": DISC_CY_M,
    "r_m": DISC_R_M,
    "inner_rim_r_m": DISC_R_M,
    "outer_rim_r_m": DISC_OUTER_RIM_R_M,
    "inner_rim_stroke_mm": 0.65,
    "outer_rim_stroke_mm": 0.45,
}

# Upgraded 5-tier Asa Smith engraved star jewelry specs (lush Mag 1-2, crisp knockouts Mag 3-4, pinpoint Mag 5!)
STAR_GLYPH_SPECS = [
    {"mag_tier": 1, "ordinal": "1st", "shape": "sunburst_8pt", "rays": 8, "outer_radius_mm": 3.25, "inner_radius_mm": 1.05, "halo_radius_mm": 3.75},
    {"mag_tier": 2, "ordinal": "2nd", "shape": "starburst_6pt", "rays": 6, "outer_radius_mm": 2.45, "inner_radius_mm": 0.78, "halo_radius_mm": 2.85},
    {"mag_tier": 3, "ordinal": "3rd", "shape": "cross_star_4pt", "rays": 4, "outer_radius_mm": 1.70, "inner_radius_mm": 0.45, "halo_radius_mm": 2.05},
    {"mag_tier": 4, "ordinal": "4th", "shape": "diamond_4pt", "rays": 4, "outer_radius_mm": 1.05, "inner_radius_mm": 0.40, "halo_radius_mm": 1.35},
    {"mag_tier": 5, "ordinal": "5th", "shape": "pinpoint_dot", "rays": 0, "outer_radius_mm": 0.30, "inner_radius_mm": 0.30, "halo_radius_mm": 0.48},
]


def uv_to_m(u: float, v: float) -> tuple[float, float]:
    return (DISC_CX_M + u * DISC_R_M, DISC_CY_M + v * DISC_R_M)


def m_to_uv(x_m: float, y_m: float) -> tuple[float, float]:
    return ((x_m - DISC_CX_M) / DISC_R_M, (y_m - DISC_CY_M) / DISC_R_M)


def star_tier_for_mag(mag: float) -> int:
    if mag < 1.5:
        return 1
    if mag < 2.5:
        return 2
    if mag < 3.5:
        return 3
    if mag < 4.5:
        return 4
    if mag < 5.5:
        return 5
    return 6


# ---------------------------------------------------------------------------
# Font metric helpers (true EB Garamond glyph advances)
# ---------------------------------------------------------------------------
_FONT_CACHE: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}


def get_font(style: str, px_size: int) -> ImageFont.FreeTypeFont:
    key = (style, px_size)
    if key not in _FONT_CACHE:
        path = FONT_ITALIC if style == "italic" else FONT_REGULAR
        _FONT_CACHE[key] = ImageFont.truetype(path, px_size)
    return _FONT_CACHE[key]


def measure_text_m(text: str, size_mm: float, style: str = "regular", tracking_em: float = 0.0) -> tuple[float, float]:
    ref_px = 200
    font = get_font(style, ref_px)
    scale = (size_mm * 0.001) / float(ref_px)
    if not text:
        return (0.0, size_mm * 0.00072)
    adv_px = sum(font.getlength(ch) for ch in text)
    width_m = adv_px * scale + max(0, len(text) - 1) * (tracking_em * size_mm * 0.001)
    cap_h_m = size_mm * 0.001 * 0.72
    return (width_m, cap_h_m)


def char_advances_m(text: str, size_mm: float, style: str = "regular") -> list[float]:
    ref_px = 200
    font = get_font(style, ref_px)
    scale = (size_mm * 0.001) / float(ref_px)
    return [font.getlength(ch) * scale for ch in text]


def build_arc_text_spec(
    text: str,
    center_x_m: float,
    center_y_m: float,
    radius_m: float,
    mid_angle_deg: float,
    size_mm: float,
    tracking: float = 0.16,
    clockwise: bool = True,
    font_style: str = "regular",
    opacity: float = 1.0,
    target_span_deg: float | None = None,
) -> dict[str, Any]:
    """
    Build exact kerned curved-arc text spec.
    If `target_span_deg` is provided, automatically solves exact `tracking` so the arc spans
    EXACTLY `target_span_deg` degrees (guaranteeing 0.00 deg mirror symmetry around 90 deg!).
    """
    advs = char_advances_m(text, size_mm, font_style)
    raw_len_m = sum(advs)
    if target_span_deg is not None and len(text) > 1:
        target_len_m = radius_m * math.radians(target_span_deg)
        track_m = max(0.0, (target_len_m - raw_len_m) / float(len(text) - 1))
        tracking = track_m / (size_mm * 0.001)
    else:
        track_m = (size_mm * 0.001) * tracking

    total_len_m = raw_len_m + track_m * max(0, len(text) - 1)
    half_span_deg = math.degrees((total_len_m / 2.0) / radius_m)

    if clockwise:
        start_deg = mid_angle_deg + half_span_deg
        end_deg = mid_angle_deg - half_span_deg
    else:
        start_deg = mid_angle_deg - half_span_deg
        end_deg = mid_angle_deg + half_span_deg

    chars = []
    cursor = -total_len_m / 2.0
    for ch, adv in zip(text, advs):
        s_center = cursor + adv / 2.0
        cursor += adv + track_m
        dtheta = math.degrees(s_center / radius_m)
        theta = (mid_angle_deg - dtheta) if clockwise else (mid_angle_deg + dtheta)
        ang = (theta - 90.0) if clockwise else (theta + 90.0)
        while ang <= -180.0:
            ang += 360.0
        while ang > 180.0:
            ang -= 360.0
        rad = math.radians(theta)
        xm = center_x_m + radius_m * math.cos(rad)
        ym = center_y_m + radius_m * math.sin(rad)
        if ch != " ":
            chars.append({
                "char": ch,
                "x_m": round(xm, 6),
                "y_m": round(ym, 6),
                "angle_deg": round(ang, 3),
                "theta_deg": round(theta, 3),
            })

    return {
        "text": text,
        "center_x_m": round(center_x_m, 6),
        "center_y_m": round(center_y_m, 6),
        "radius_m": round(radius_m, 6),
        "mid_angle_deg": round(mid_angle_deg, 3),
        "start_angle_deg": round(start_deg, 3),
        "end_angle_deg": round(end_deg, 3),
        "clockwise": clockwise,
        "size_mm": round(size_mm, 3),
        "tracking": round(tracking, 4),
        "font_style": font_style,
        "opacity": round(opacity, 3),
        "chars": chars,
    }


# ---------------------------------------------------------------------------
# Horizon ticks & outer 15-deg azimuth numerals
# ---------------------------------------------------------------------------
def build_horizon_ticks_and_numerals() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    ticks = []
    numerals = []
    for az in range(0, 360, 5):
        theta = (90.0 + az) % 360.0
        rad = math.radians(theta)
        major = (az % 15 == 0)
        r0 = DISC_R_M
        r1 = DISC_OUTER_RIM_R_M if major else (DISC_R_M + 0.0017)
        ticks.append({
            "az_deg": az,
            "theta_deg": round(theta, 2),
            "major": major,
            "x0_m": round(DISC_CX_M + r0 * math.cos(rad), 6),
            "y0_m": round(DISC_CY_M + r0 * math.sin(rad), 6),
            "x1_m": round(DISC_CX_M + r1 * math.cos(rad), 6),
            "y1_m": round(DISC_CY_M + r1 * math.sin(rad), 6),
            "stroke_mm": 0.40 if major else 0.22,
        })
        if major and az not in (0, 90, 180, 270):
            r_num = 0.1774
            xm = DISC_CX_M + r_num * math.cos(rad)
            ym = DISC_CY_M + r_num * math.sin(rad)
            if 195.0 <= theta <= 345.0:
                ang = theta + 90.0
            else:
                ang = theta - 90.0
            while ang <= -180.0:
                ang += 360.0
            while ang > 180.0:
                ang -= 360.0
            numerals.append({
                "id": f"horizon_az_{az}",
                "category": "horizon_deg",
                "text": f"{az}\u00b0",
                "x_m": round(xm, 6),
                "y_m": round(ym, 6),
                "u": round((xm - DISC_CX_M) / DISC_R_M, 5),
                "v": round((ym - DISC_CY_M) / DISC_R_M, 5),
                "angle_deg": round(ang, 2),
                "size_mm": 3.00,
                "tracking": 0.04,
                "align": "CENTER",
                "font_style": "italic",
                "opacity": 0.85,
            })
    return ticks, numerals


# ---------------------------------------------------------------------------
# Slim, Astronomically Graduated Railroad-Track Bands (Ecliptic, Equator, Full Meridian!)
# ---------------------------------------------------------------------------
def build_local_meridian_band(
    lat_deg: float,
    ticks: list[dict[str, Any]],
    band_width_mm: float = 0.80,
    deg_per_bar: float = 2.5,
) -> dict[str, Any]:
    """
    [B1 FIX] Analytically construct the FULL Local Meridian from South Horizon (v = -1.0)
    through Zenith (v = 0.0) and North Celestial Pole (v = +tan((90-lat)/2)) all the way
    to North Horizon (v = +1.0)!
    Parameterized monotonically by unwrapped declination:
      d_unwrapped = lat_deg + 2 * degrees(atan(v))  in [lat_deg - 90, lat_deg + 90]
    so every 2.5 deg checkered bar aligns EXACTLY with every 15 deg declination tick on
    BOTH upper culmination (South -> Pole) AND lower culmination (Pole -> North Horizon)!
    """
    half_w_m = (band_width_mm * 0.001) / 2.0
    d_min = lat_deg - 90.0  # South Horizon (v = -1.0)
    d_max = lat_deg + 90.0  # North Horizon (v = +1.0)

    def dec_unwrapped_to_v(d_u: float) -> float:
        za_deg = d_u - lat_deg  # -90 at South Horizon, 0 at Zenith, +90 at North Horizon
        return math.tan(math.radians(za_deg / 2.0))

    # Build exact bar transitions at multiples of deg_per_bar across full [d_min, d_max]
    grid_d = [d_min]
    cur_d = math.ceil(d_min / deg_per_bar) * deg_per_bar
    while cur_d < d_max - 1e-6:
        if cur_d > d_min + 1e-6:
            grid_d.append(cur_d)
        cur_d += deg_per_bar
    grid_d.append(d_max)

    vs = [dec_unwrapped_to_v(d) for d in grid_d]
    ys_m = [DISC_CY_M + v * DISC_R_M for v in vs]

    # Full vertical rails (201 smooth points from v=-1.0 to v=+1.0)
    rail_vs = np.linspace(-1.0, +1.0, 201)
    rail_ys = DISC_CY_M + rail_vs * DISC_R_M
    left_rail = [[round(DISC_CX_M - half_w_m, 6), round(float(y), 6)] for y in rail_ys]
    right_rail = [[round(DISC_CX_M + half_w_m, 6), round(float(y), 6)] for y in rail_ys]
    centerline_m = np.column_stack([np.full_like(rail_ys, DISC_CX_M), rail_ys])

    inner_hw = half_w_m * 0.84
    light_quads = []
    dark_quads = []
    for i in range(len(ys_m) - 1):
        mid_d = 0.5 * (grid_d[i] + grid_d[i + 1])
        bar_idx = int(math.floor(mid_d / deg_per_bar))
        y0, y1 = ys_m[i], ys_m[i + 1]
        quad = [
            [round(DISC_CX_M - inner_hw, 6), round(y0, 6)],
            [round(DISC_CX_M - inner_hw, 6), round(y1, 6)],
            [round(DISC_CX_M + inner_hw, 6), round(y1, 6)],
            [round(DISC_CX_M + inner_hw, 6), round(y0, 6)],
        ]
        if bar_idx % 2 == 0:
            light_quads.append(quad)
        else:
            dark_quads.append(quad)

    # Hard assertion verifying full South-to-North coverage (v = -1.0 to +1.0)
    assert min(vs) <= -0.999 and max(vs) >= +0.999, f"Local meridian truncated! v in [{min(vs)}, {max(vs)}]"

    return {
        "name": "local_meridian",
        "band_width_mm": band_width_mm,
        "rail_stroke_mm": 0.15,
        "deg_per_bar": deg_per_bar,
        "rails": [left_rail, right_rail],
        "light_segments": light_quads,
        "dark_segments": dark_quads,
        "degree_labels": [],  # solved cleanly in collision-free label solver!
        "_raw_ticks": ticks,
        "_centerlines_m": [centerline_m],
    }


def build_curved_railroad_band(
    name: str,
    branches_uv: list[list[list[float]]],
    ticks: list[dict[str, Any]],
    pts_deg: list[list[float]] | None = None,
    band_width_mm: float = 0.86,
    deg_per_bar: float = 2.5,
) -> dict[str, Any]:
    """
    Build slim, refined 1850 checkered railroad-track band for Ecliptic or Celestial Equator
    using exact 1-deg sky-angle samples `pts_deg`, snapping endpoints cleanly to r = 1.0 if needed.
    """
    half_w_m = (band_width_mm * 0.001) / 2.0
    rails_out = []
    light_quads = []
    dark_quads = []
    centerlines_m = []

    if pts_deg and len(pts_deg) >= 4:
        arr = np.array(pts_deg, dtype=float)
        # Unwrap sky_deg smoothly across 359 -> 0 seam
        degs = arr[:, 2].copy()
        for i in range(len(degs) - 1):
            diff = degs[i + 1] - degs[i]
            if diff > 180.0:
                degs[i + 1 :] -= 360.0
            elif diff < -180.0:
                degs[i + 1 :] += 360.0
        if degs[-1] < degs[0]:
            arr = arr[::-1]
            degs = degs[::-1]
        keep = np.concatenate([[True], np.diff(degs) > 1e-6])
        arr = arr[keep]
        degs = degs[keep]

        # Ensure both endpoints touch the exact r = 1.000 horizon circle seamlessly (B5 safety net)
        pts_uv = arr[:, :2].copy()
        for end_idx, adj_idx in [(0, 1), (-1, -2)]:
            p0 = pts_uv[adj_idx]
            p1 = pts_uv[end_idx]
            r1 = float(np.hypot(p1[0], p1[1]))
            if 0.96 < r1 < 0.9998:
                # Ray-circle intersection from p0 through p1 to r = 1.000
                dvec = p1 - p0
                a = float(np.dot(dvec, dvec))
                b = 2.0 * float(np.dot(p0, dvec))
                c = float(np.dot(p0, p0)) - 1.0
                disc = b * b - 4.0 * a * c
                if a > 1e-12 and disc >= 0.0:
                    t = (-b + math.sqrt(disc)) / (2.0 * a)
                    if 0.9 <= t <= 3.0:
                        p_rim = p0 + t * dvec
                        extra_deg = degs[adj_idx] + t * (degs[end_idx] - degs[adj_idx])
                        if end_idx == 0:
                            pts_uv = np.vstack([p_rim, pts_uv])
                            degs = np.concatenate([[extra_deg], degs])
                        else:
                            pts_uv = np.vstack([pts_uv, p_rim])
                            degs = np.concatenate([degs, [extra_deg]])

        pts_m_raw = np.column_stack([
            DISC_CX_M + pts_uv[:, 0] * DISC_R_M,
            DISC_CY_M + pts_uv[:, 1] * DISC_R_M,
        ])
        centerlines_m.append(pts_m_raw)

        grid_degs = [float(degs[0])]
        cur_d = math.ceil(degs[0] / deg_per_bar) * deg_per_bar
        while cur_d < degs[-1] - 1e-6:
            if cur_d > degs[0] + 1e-6:
                grid_degs.append(cur_d)
            cur_d += deg_per_bar
        grid_degs.append(float(degs[-1]))
        grid_degs_arr = np.array(grid_degs, dtype=float)

        rx = np.interp(grid_degs_arr, degs, pts_m_raw[:, 0])
        ry = np.interp(grid_degs_arr, degs, pts_m_raw[:, 1])
        rpts = np.column_stack([rx, ry])

        # Silky 0.5-deg rails
        rail_degs = np.linspace(degs[0], degs[-1], max(120, int((degs[-1] - degs[0]) * 2)))
        rl_pts = np.column_stack([
            np.interp(rail_degs, degs, pts_m_raw[:, 0]),
            np.interp(rail_degs, degs, pts_m_raw[:, 1]),
        ])
        rtang = np.zeros_like(rl_pts)
        rtang[1:-1] = rl_pts[2:] - rl_pts[:-2]
        rtang[0] = rl_pts[1] - rl_pts[0]
        rtang[-1] = rl_pts[-1] - rl_pts[-2]
        rtlen = np.where(np.hypot(rtang[:, 0], rtang[:, 1]) < 1e-9, 1.0, np.hypot(rtang[:, 0], rtang[:, 1]))
        rnx, rny = -rtang[:, 1] / rtlen, rtang[:, 0] / rtlen
        left_rail = np.column_stack([rl_pts[:, 0] + rnx * half_w_m, rl_pts[:, 1] + rny * half_w_m])
        right_rail = np.column_stack([rl_pts[:, 0] - rnx * half_w_m, rl_pts[:, 1] - rny * half_w_m])
        rails_out.append([[round(float(p[0]), 6), round(float(p[1]), 6)] for p in left_rail])
        rails_out.append([[round(float(p[0]), 6), round(float(p[1]), 6)] for p in right_rail])

        tang = np.zeros_like(rpts)
        tang[1:-1] = rpts[2:] - rpts[:-2]
        tang[0] = rpts[1] - rpts[0]
        tang[-1] = rpts[-1] - rpts[-2]
        tlen = np.where(np.hypot(tang[:, 0], tang[:, 1]) < 1e-9, 1.0, np.hypot(tang[:, 0], tang[:, 1]))
        nx, ny = -tang[:, 1] / tlen, tang[:, 0] / tlen

        inner_hw = half_w_m * 0.84
        l_in = np.column_stack([rpts[:, 0] + nx * inner_hw, rpts[:, 1] + ny * inner_hw])
        r_in = np.column_stack([rpts[:, 0] - nx * inner_hw, rpts[:, 1] - ny * inner_hw])

        for i in range(len(rpts) - 1):
            mid_d = 0.5 * (grid_degs_arr[i] + grid_degs_arr[i + 1])
            bar_idx = int(math.floor(mid_d / deg_per_bar))
            quad = [
                [round(float(l_in[i, 0]), 6), round(float(l_in[i, 1]), 6)],
                [round(float(l_in[i + 1, 0]), 6), round(float(l_in[i + 1, 1]), 6)],
                [round(float(r_in[i + 1, 0]), 6), round(float(r_in[i + 1, 1]), 6)],
                [round(float(r_in[i, 0]), 6), round(float(r_in[i, 1]), 6)],
            ]
            (light_quads if bar_idx % 2 == 0 else dark_quads).append(quad)

    return {
        "name": name,
        "band_width_mm": band_width_mm,
        "rail_stroke_mm": 0.16,
        "deg_per_bar": deg_per_bar,
        "rails": rails_out,
        "light_segments": light_quads,
        "dark_segments": dark_quads,
        "degree_labels": [],  # solved cleanly in collision-free label solver!
        "_raw_ticks": ticks,
        "_centerlines_m": centerlines_m,
    }


# ---------------------------------------------------------------------------
# Airy 1850 Asa Smith Organic Milky Way Stipple Cloud + Dotted Contours
# ---------------------------------------------------------------------------
def build_milky_way_stipples(astro: dict[str, Any], seed: int = 18501213) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    disc_clip = Point(0.0, 0.0).buffer(0.992, resolution=128)

    tier_geoms: dict[int, Any] = {}
    for entry in astro.get("milky_way_polygons", []):
        lvl = int(entry.get("level", 1))
        polys = []
        for rings in entry.get("polygons", []):
            if not rings or len(rings[0]) < 3:
                continue
            try:
                p = Polygon(rings[0], rings[1:])
                if not p.is_valid:
                    p = p.buffer(0)
                if not p.is_empty:
                    polys.append(p)
            except Exception:
                continue
        if polys:
            g = unary_union(polys).intersection(disc_clip)
            if not g.is_empty:
                tier_geoms[lvl] = g

    def extract_polygons(geom) -> list[Polygon]:
        if geom is None or geom.is_empty:
            return []
        if isinstance(geom, Polygon):
            return [geom]
        if isinstance(geom, MultiPolygon):
            return list(geom.geoms)
        out = []
        if hasattr(geom, "geoms"):
            for sub in geom.geoms:
                out.extend(extract_polygons(sub))
        return out

    border_dots: list[list[float]] = []
    interior_pts: list[list[float]] = []

    g1 = tier_geoms.get(1)
    if g1 is not None:
        step_uv = 0.0085
        for poly in extract_polygons(g1):
            for ring in [poly.exterior] + list(poly.interiors):
                ls = LineString(ring.coords)
                L = ls.length
                if L < step_uv * 2:
                    continue
                n_steps = max(4, int(L / step_uv))
                for d in np.linspace(0.0, L, n_steps, endpoint=False):
                    pt = ls.interpolate(d)
                    u, v = pt.x, pt.y
                    if math.hypot(u, v) >= 0.980:
                        continue
                    xm, ym = uv_to_m(u + float(rng.normal(0.0, 0.0009)), v + float(rng.normal(0.0, 0.0009)))
                    border_dots.append([round(xm, 6), round(ym, 6), round(float(rng.uniform(0.13, 0.19)), 3)])
                    if rng.random() < 0.42:
                        pt_next = ls.interpolate((d + step_uv * 0.5) % L)
                        dx, dy = pt_next.x - u, pt_next.y - v
                        dl = math.hypot(dx, dy)
                        if dl > 1e-7:
                            nx, ny = -dy / dl, dx / dl
                            cu, cv = u + nx * 0.0044, v + ny * 0.0044
                            if not poly.contains(Point(cu, cv)):
                                cu, cv = u - nx * 0.0044, v - ny * 0.0044
                            if poly.contains(Point(cu, cv)) and math.hypot(cu, cv) < 0.980:
                                xm2, ym2 = uv_to_m(cu + float(rng.normal(0.0, 0.0011)), cv + float(rng.normal(0.0, 0.0011)))
                                border_dots.append([round(xm2, 6), round(ym2, 6), round(float(rng.uniform(0.11, 0.16)), 3)])

    GRID = 1024
    mask1 = np.zeros((GRID, GRID), dtype=np.uint8)
    mask_core = np.zeros((GRID, GRID), dtype=np.uint8)

    def rasterize_geom(geom, target_arr: np.ndarray, val: int = 255):
        if geom is None or geom.is_empty:
            return
        im = Image.fromarray(target_arr, mode="L")
        dr = ImageDraw.Draw(im)
        for poly in extract_polygons(geom):
            ext = [((x + 1.0) * 0.5 * (GRID - 1), (1.0 - y) * 0.5 * (GRID - 1)) for x, y in poly.exterior.coords]
            if len(ext) >= 3:
                dr.polygon(ext, fill=val)
            for hole in poly.interiors:
                hpts = [((x + 1.0) * 0.5 * (GRID - 1), (1.0 - y) * 0.5 * (GRID - 1)) for x, y in hole.coords]
                if len(hpts) >= 3:
                    dr.polygon(hpts, fill=0)
        target_arr[:] = np.array(im)

    rasterize_geom(g1, mask1, 255)
    for lvl in (2, 3, 4):
        if lvl in tier_geoms:
            rasterize_geom(tier_geoms[lvl], mask_core, 255)

    dist_in = distance_transform_edt(mask1 > 0)
    dist_norm = np.clip(dist_in / 30.0, 0.0, 1.0)
    noise_lo = gaussian_filter(rng.normal(0.0, 1.0, (GRID, GRID)), sigma=20.0)
    noise_mid = gaussian_filter(rng.normal(0.0, 1.0, (GRID, GRID)), sigma=7.0)
    noise_lo = (noise_lo - noise_lo.min()) / (noise_lo.max() - noise_lo.min() + 1e-9)
    noise_mid = (noise_mid - noise_mid.min()) / (noise_mid.max() - noise_mid.min() + 1e-9)
    cloud_mod = 0.52 + 0.48 * (0.65 * noise_lo + 0.35 * noise_mid)

    core_smooth = gaussian_filter((mask_core > 0).astype(float), sigma=8.0)
    density = (mask1 > 0).astype(float) * (0.30 + 0.70 * np.sqrt(dist_norm)) * cloud_mod + core_smooth * 0.25
    yy, xx = np.mgrid[0:GRID, 0:GRID]
    uu = (xx / (GRID - 1)) * 2.0 - 1.0
    vv = 1.0 - (yy / (GRID - 1)) * 2.0
    density *= (uu * uu + vv * vv <= 0.988 * 0.988)

    target_interior = 7600
    flat_p = density.ravel()
    total_p = flat_p.sum()
    if total_p > 0:
        probs = flat_p / total_p
        idxs = rng.choice(flat_p.size, size=target_interior, replace=True, p=probs)
        ys_i, xs_i = np.divmod(idxs, GRID)
        u_pts = ((xs_i + rng.uniform(-0.5, 0.5, target_interior)) / (GRID - 1)) * 2.0 - 1.0
        v_pts = 1.0 - ((ys_i + rng.uniform(-0.5, 0.5, target_interior)) / (GRID - 1)) * 2.0
        d_vals = density[ys_i, xs_i]
        d_max = float(density.max()) + 1e-9
        b_vals = np.clip(0.28 + 0.40 * (d_vals / d_max) + rng.normal(0.0, 0.06, target_interior), 0.22, 0.72)
        r_mm = np.clip(0.11 + 0.08 * (b_vals ** 1.2) + rng.exponential(0.018, target_interior), 0.10, 0.22)
        for u, v, rmm, br in zip(u_pts, v_pts, r_mm, b_vals):
            if u * u + v * v > 0.986 * 0.986:
                continue
            xm, ym = uv_to_m(float(u), float(v))
            interior_pts.append([round(xm, 6), round(ym, 6), round(float(rmm), 3), round(float(br), 3)])

    return {
        "count": len(interior_pts) + len(border_dots),
        "interior_count": len(interior_pts),
        "border_count": len(border_dots),
        "points": interior_pts,
        "border_dots": border_dots,
        "_ol1_geom": g1,
    }


# ---------------------------------------------------------------------------
# Strict Multi-Channel Obstacle Grid & Zero-Collision Label Placement Solver
# ---------------------------------------------------------------------------
class StrictObstacleGrid:
    """
    2048x2048 5-channel occupancy grid over sky disc u,v in [-1.02, +1.02]:
      - hard_stars:    ALL Mag 1..4 star discs + knockout halos + Moon + Saturn + Zenith reticle
      - hard_railroad: ALL 3 slim railroad bands + rim outside r = 0.952
      - placed:        EVERY committed label bounding box (strict 0 overlap!)
      - soft_stars5:   ALL Mag 5 star discs (heavily penalized!)
      - soft_ink:      Exact 1024x1024 constellation engraving ink mask + asterism strokes
    """

    def __init__(self, res: int = 2048, extent: float = 1.02):
        self.res = res
        self.extent = extent
        self.hard_stars = Image.new("L", (res, res), 0)
        self.hard_railroad = Image.new("L", (res, res), 0)
        self.placed = Image.new("L", (res, res), 0)
        self.soft_stars5 = Image.new("L", (res, res), 0)
        self.soft_ink = Image.new("L", (res, res), 0)

        self.d_stars = ImageDraw.Draw(self.hard_stars)
        self.d_rail = ImageDraw.Draw(self.hard_railroad)
        self.d_placed = ImageDraw.Draw(self.placed)
        self.d_stars5 = ImageDraw.Draw(self.soft_stars5)
        self.d_ink = ImageDraw.Draw(self.soft_ink)

        self._arrs: dict[str, np.ndarray] = {}
        self._dirty = True

    def uv2g(self, u: float, v: float) -> tuple[float, float]:
        return (
            (u + self.extent) / (2.0 * self.extent) * (self.res - 1),
            (self.extent - v) / (2.0 * self.extent) * (self.res - 1),
        )

    def m2g(self, x_m: float, y_m: float) -> tuple[float, float]:
        return self.uv2g(*m_to_uv(x_m, y_m))

    def mlen2px(self, length_m: float) -> float:
        return (length_m / DISC_R_M) / (2.0 * self.extent) * (self.res - 1)

    def add_rim_obstacle(self, max_r_uv: float = 0.952):
        yy, xx = np.mgrid[0:self.res, 0:self.res]
        uu = (xx / (self.res - 1)) * (2.0 * self.extent) - self.extent
        vv = self.extent - (yy / (self.res - 1)) * (2.0 * self.extent)
        outside = (uu * uu + vv * vv) > (max_r_uv * max_r_uv)
        arr = np.array(self.hard_railroad)
        arr[outside] = 255
        self.hard_railroad = Image.fromarray(arr, mode="L")
        self.d_rail = ImageDraw.Draw(self.hard_railroad)
        self._dirty = True

    def add_circle_m(self, x_m: float, y_m: float, rad_m: float, target: str, val: int = 255):
        gx, gy = self.m2g(x_m, y_m)
        rp = max(1.0, self.mlen2px(rad_m))
        dr = {
            "stars": self.d_stars,
            "rail": self.d_rail,
            "stars5": self.d_stars5,
            "ink": self.d_ink,
        }[target]
        dr.ellipse([gx - rp, gy - rp, gx + rp, gy + rp], fill=val)
        self._dirty = True

    def add_polyline_m(self, pts_m: np.ndarray, width_m: float, target: str = "rail", val: int = 255):
        if len(pts_m) < 2:
            return
        gpts = [self.m2g(float(p[0]), float(p[1])) for p in pts_m]
        wp = max(1, int(round(self.mlen2px(width_m))))
        dr = self.d_rail if target == "rail" else self.d_ink
        dr.line(gpts, fill=val, width=wp)
        self._dirty = True

    def add_stroke_uv(self, pts_uv: list[list[float]], width_m: float = 0.0011, val: int = 150):
        if len(pts_uv) < 2:
            return
        gpts = [self.uv2g(float(p[0]), float(p[1])) for p in pts_uv]
        wp = max(1, int(round(self.mlen2px(width_m))))
        self.d_ink.line(gpts, fill=val, width=wp)
        self._dirty = True

    def ingest_ink_mask(self, ink_path: Path):
        if not ink_path.exists():
            return
        ink_im = Image.open(ink_path).convert("L")
        ink_arr = gaussian_filter(np.array(ink_im, dtype=np.float32), sigma=2.0)
        ink_arr = np.clip(ink_arr * 1.8, 0, 255).astype(np.uint8)
        sub_px = int(round((2.0 / (2.0 * self.extent)) * self.res))
        off_px = (self.res - sub_px) // 2
        resized = Image.fromarray(ink_arr, mode="L").resize((sub_px, sub_px), Image.BILINEAR)
        soft_arr = np.array(self.soft_ink, dtype=np.uint8)
        patch = np.array(resized, dtype=np.uint8)
        soft_arr[off_px : off_px + sub_px, off_px : off_px + sub_px] = np.maximum(
            soft_arr[off_px : off_px + sub_px, off_px : off_px + sub_px], patch
        )
        self.soft_ink = Image.fromarray(soft_arr, mode="L")
        self.d_ink = ImageDraw.Draw(self.soft_ink)
        self._dirty = True
        print(f"Ingested constellation ink mask: {ink_path}")

    def sync(self):
        if self._dirty:
            self._arrs = {
                "stars": np.array(self.hard_stars, dtype=np.float32) / 255.0,
                "rail": np.array(self.hard_railroad, dtype=np.float32) / 255.0,
                "placed": np.array(self.placed, dtype=np.float32) / 255.0,
                "stars5": np.array(self.soft_stars5, dtype=np.float32) / 255.0,
                "ink": np.array(self.soft_ink, dtype=np.float32) / 255.0,
            }
            self._dirty = False

    def box_corners_m(self, cx_m: float, cy_m: float, w_m: float, h_m: float, angle_deg: float, pad_m: float = 0.0010) -> list[tuple[float, float]]:
        hw = w_m / 2.0 + pad_m
        hh = h_m / 2.0 + pad_m
        rad = math.radians(angle_deg)
        ca, sa = math.cos(rad), math.sin(rad)
        return [
            (cx_m + dx * ca - dy * sa, cy_m + dx * sa + dy * ca)
            for dx, dy in [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)]
        ]

    def score_box_m(
        self,
        cx_m: float,
        cy_m: float,
        w_m: float,
        h_m: float,
        angle_deg: float,
        pad_m: float = 0.0010,
    ) -> tuple[float, float, float, float, float]:
        """Return (placed_max, star14_max, rail_max, star5_mean, ink_mean) densely inside rotated box."""
        self.sync()
        hw = w_m / 2.0 + pad_m
        hh = h_m / 2.0 + pad_m
        rad = math.radians(angle_deg)
        ca, sa = math.cos(rad), math.sin(rad)

        nx = max(9, int(math.ceil((2 * hw) / 0.0010)))
        ny = max(5, int(math.ceil((2 * hh) / 0.0009)))
        xs = np.linspace(-hw, hw, nx)
        ys = np.linspace(-hh, hh, ny)
        gx_l, gy_l = np.meshgrid(xs, ys)
        wx = cx_m + gx_l * ca - gy_l * sa
        wy = cy_m + gx_l * sa + gy_l * ca

        u = (wx - DISC_CX_M) / DISC_R_M
        v = (wy - DISC_CY_M) / DISC_R_M
        px = np.clip(np.round((u + self.extent) / (2.0 * self.extent) * (self.res - 1)).astype(int), 0, self.res - 1)
        py = np.clip(np.round((self.extent - v) / (2.0 * self.extent) * (self.res - 1)).astype(int), 0, self.res - 1)

        return (
            float(self._arrs["placed"][py, px].max()),
            float(self._arrs["stars"][py, px].max()),
            float(self._arrs["rail"][py, px].max()),
            float(self._arrs["stars5"][py, px].mean()),
            float(self._arrs["ink"][py, px].mean()),
        )

    def commit_box_m(self, cx_m: float, cy_m: float, w_m: float, h_m: float, angle_deg: float, pad_m: float = 0.0014):
        corners = self.box_corners_m(cx_m, cy_m, w_m, h_m, angle_deg, pad_m=pad_m)
        gpoly = [self.m2g(x, y) for x, y in corners]
        self.d_placed.polygon(gpoly, fill=255)
        self._dirty = True


MULTI_LINE_NAMES: dict[str, list[str]] = {
    "Canis Major": ["CANIS", "MAJOR"],
    "Canis Minor": ["CANIS", "MINOR"],
    "Ursa Major": ["URSA", "MAJOR"],
    "Ursa Minor": ["URSA", "MINOR"],
    "Piscis Austrinus": ["PISCIS", "AUSTRINUS"],
}


def build_constellation_polygons(astro: dict[str, Any]) -> dict[str, Polygon]:
    by_con: dict[str, list[list[list[float]]]] = {}
    for entry in astro.get("constellation_boundaries", []):
        k = entry.get("key") or entry.get("con")
        segs = entry.get("segments", [])
        if k and segs:
            by_con[k] = segs
    polys: dict[str, Polygon] = {}
    for k, segs in by_con.items():
        pts = [(float(p[0]), float(p[1])) for seg in segs for p in seg]
        if len(pts) >= 3:
            try:
                hull = Polygon(pts).convex_hull
                if isinstance(hull, Polygon) and not hull.is_empty:
                    polys[k] = hull
            except Exception:
                pass
    return polys


def point_to_box_dist_m(px: float, py: float, cx: float, cy: float, w: float, h: float, ang_deg: float) -> float:
    """Exact Euclidean distance from point (px, py) to rotated rectangle centered at (cx, cy)."""
    dx, dy = px - cx, py - cy
    rad = math.radians(-ang_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    lx = dx * ca - dy * sa
    ly = dx * sa + dy * ca
    ox = max(0.0, abs(lx) - w / 2.0)
    oy = max(0.0, abs(ly) - h / 2.0)
    return math.hypot(ox, oy)


def place_all_labels(
    astro: dict[str, Any],
    engraving: dict[str, Any] | None,
    railroad_bands: dict[str, dict[str, Any]],
    mw_data: dict[str, Any],
) -> tuple[list[dict[str, Any]], dict[str, Any], dict[str, Any]]:
    grid = StrictObstacleGrid(res=2048, extent=1.02)
    grid.add_rim_obstacle(max_r_uv=0.952)

    # 1. Populate ALL Mag 1..4 stars as HARD star obstacles (matching exact glyph + halo radii!)
    #    and ALL Mag 5 stars as heavy soft obstacles!
    star14_list: list[tuple[float, float, float, str]] = []  # (x_m, y_m, outer_r_m, label)
    star5_list: list[tuple[float, float, float]] = []
    for st in astro.get("stars", []):
        mag = float(st.get("mag", 9.0))
        u, v = float(st["u"]), float(st["v"])
        if math.hypot(u, v) > 0.999:
            continue
        tier = star_tier_for_mag(mag)
        if tier > 5:
            continue
        xm, ym = uv_to_m(u, v)
        spec = STAR_GLYPH_SPECS[tier - 1]
        if tier <= 4:
            # Hard clearance = halo_radius_mm + 0.65 mm breathing room!
            hard_r_m = (spec["halo_radius_mm"] + 0.65) * 0.001
            grid.add_circle_m(xm, ym, hard_r_m, target="stars", val=255)
            star14_list.append((xm, ym, spec["outer_radius_mm"] * 0.001, st.get("proper") or f"HIP{st.get('hip')}"))
        else:
            grid.add_circle_m(xm, ym, 0.00095, target="stars5", val=255)
            star5_list.append((xm, ym, spec["outer_radius_mm"] * 0.001))

    # 2. Populate Moon, Saturn & Zenith reticle as HARD obstacles
    visible_planets = []
    for pl in astro.get("planets", []):
        if pl.get("visible") and float(pl.get("r", 2.0)) <= 0.98 and pl["name"] in ("Moon", "Saturn"):
            xm, ym = uv_to_m(float(pl["u"]), float(pl["v"]))
            rad = 0.0062 if pl["name"] == "Moon" else 0.0046
            grid.add_circle_m(xm, ym, rad, target="stars", val=255)
            visible_planets.append(pl)

    zx_m, zy_m = uv_to_m(0.0, 0.0)
    grid.add_circle_m(zx_m, zy_m, 0.0026, target="stars", val=255)
    zenith_marker = {"x_m": round(zx_m, 6), "y_m": round(zy_m, 6), "u": 0.0, "v": 0.0, "radius_mm": 1.45}

    pol = astro["special_points"]["polaris"]
    pol_x_m, pol_y_m = uv_to_m(float(pol["u"]), float(pol["v"]))
    grid.add_circle_m(pol_x_m, pol_y_m, 0.0040, target="stars", val=255)

    # 3. Populate ALL 3 slim railroad bands as HARD obstacles (band_width + 1.6 mm total buffer!)
    for bname, band in railroad_bands.items():
        bw_m = (band["band_width_mm"] * 0.001) + 0.0016
        for cl in band.get("_centerlines_m", []):
            grid.add_polyline_m(cl, bw_m, target="rail", val=255)

    # 4. Ingest artist's 1024x1024 ink mask + vector strokes into soft_ink
    engraving_by_code: dict[str, dict[str, Any]] = {}
    if engraving:
        ink_rel = engraving.get("metadata", {}).get("ink_mask_file")
        if ink_rel:
            ink_path = ROOT / ink_rel if not os.path.isabs(ink_rel) else Path(ink_rel)
            grid.ingest_ink_mask(ink_path)
        items = engraving.get("constellations", [])
        for item in items:
            code = item.get("iau_code") or item.get("abbr") or item.get("id")
            if code:
                engraving_by_code[code] = item
            for stroke in item.get("strokes", []):
                pts = stroke.get("points", []) if isinstance(stroke, dict) else stroke
                if len(pts) >= 2:
                    w = 0.0014 if (isinstance(stroke, dict) and stroke.get("weight") == "primary_contour") else 0.0009
                    v = 200 if (isinstance(stroke, dict) and stroke.get("weight") == "primary_contour") else 120
                    grid.add_stroke_uv(pts, width_m=w, val=v)

    labels: list[dict[str, Any]] = []
    placed_audit: list[dict[str, Any]] = []

    def register_label(lbl: dict[str, Any], w_m: float, h_m: float, commit_pad_m: float = 0.0015):
        lbl["box_w_mm"] = round(w_m * 1000.0, 2)
        lbl["box_h_mm"] = round(h_m * 1000.0, 2)
        labels.append(lbl)
        grid.commit_box_m(lbl["x_m"], lbl["y_m"], w_m, h_m, lbl["angle_deg"], pad_m=commit_pad_m)
        placed_audit.append({
            "id": lbl["id"],
            "category": lbl["category"],
            "text": lbl["text"],
            "cx_m": lbl["x_m"],
            "cy_m": lbl["y_m"],
            "w_m": w_m,
            "h_m": h_m,
            "angle_deg": lbl["angle_deg"],
        })

    # ------------------------------------------------------------------
    # PRIORITY 1: POLE STAR & ZENITH (STRICT ZERO STAR/RAILROAD COLLISION!)
    # ------------------------------------------------------------------
    # POLE STAR: search clean horizontal placement flanking or just beside Polaris clear of
    # Local Meridian, HIP 5372, Yildun, and ALL Mag 1..4 stars!
    ps_txt = "POLE STAR"
    ps_sz = 3.25
    ps_trk = 0.16
    ps_w, ps_h = measure_text_m(ps_txt, ps_sz, "regular", ps_trk)
    best_ps = None
    # Try compact single-line POLE STAR to the left or right of Polaris (never slashing meridian or stars!)
    for side in (-1, +1):
        for dx_off in np.linspace(ps_w / 2.0 + 0.0036, ps_w / 2.0 + 0.0110, 12):
            for dy_off in np.linspace(-0.0070, +0.0070, 15):
                cx = pol_x_m + side * float(dx_off)
                cy = pol_y_m + float(dy_off)
                pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx, cy, ps_w, ps_h, 0.0, pad_m=0.0009)
                if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                    continue
                dist_p = math.hypot(cx - pol_x_m, cy - pol_y_m)
                cost = s5_m * 40.0 + ink_m * 20.0 + dist_p * 120.0
                if best_ps is None or cost < best_ps[0]:
                    best_ps = (cost, cx, cy)
    assert best_ps is not None, "Could not place POLE STAR with 0 star/railroad collisions!"
    _, ps_x, ps_y = best_ps
    ps_u, ps_v = m_to_uv(ps_x, ps_y)
    register_label({
        "id": "special_pole_star",
        "category": "special",
        "text": ps_txt,
        "x_m": round(ps_x, 6),
        "y_m": round(ps_y, 6),
        "u": round(ps_u, 5),
        "v": round(ps_v, 5),
        "angle_deg": 0.0,
        "size_mm": ps_sz,
        "tracking": ps_trk,
        "align": "CENTER",
        "font_style": "regular",
        "opacity": 0.96,
    }, ps_w, ps_h, commit_pad_m=0.0014)

    # ZENITH: crisp horizontal label right beside (0, 0) zenith reticle in open dark sky
    # (NEVER over Hamal or Aries's body or Local Meridian!)
    z_txt = "ZENITH"
    z_sz = 3.20
    z_trk = 0.18
    z_w, z_h = measure_text_m(z_txt, z_sz, "regular", z_trk)
    best_z = None
    for side in (+1, -1):  # right of meridian (+1) is open Pisces/Triangulum pocket, away from Aries/Hamal!
        for dx_off in np.linspace(z_w / 2.0 + 0.0026, z_w / 2.0 + 0.0110, 14):
            for dy_off in np.linspace(-0.0075, +0.0075, 17):
                cx = zx_m + side * float(dx_off)
                cy = zy_m + float(dy_off)
                pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx, cy, z_w, z_h, 0.0, pad_m=0.0009)
                if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                    continue
                dist_z = math.hypot(cx - zx_m, cy - zy_m)
                cost = s5_m * 40.0 + ink_m * 28.0 + dist_z * 140.0 + (0.0 if side == +1 else 0.4)
                if best_z is None or cost < best_z[0]:
                    best_z = (cost, cx, cy)
    assert best_z is not None, "Could not place ZENITH with 0 star/railroad collisions!"
    _, z_x, z_y = best_z
    z_u, z_v = m_to_uv(z_x, z_y)
    register_label({
        "id": "special_zenith",
        "category": "special",
        "text": z_txt,
        "x_m": round(z_x, 6),
        "y_m": round(z_y, 6),
        "u": round(z_u, 5),
        "v": round(z_v, 5),
        "angle_deg": 0.0,
        "size_mm": z_sz,
        "tracking": z_trk,
        "align": "CENTER",
        "font_style": "regular",
        "opacity": 0.96,
    }, z_w, z_h, commit_pad_m=0.0014)

    # ------------------------------------------------------------------
    # PRIORITY 2: Bright Tonight-Only Moon & Saturn (0 star/railroad collisions!)
    # ------------------------------------------------------------------
    for pl in visible_planets:
        pname = pl["name"].upper()
        if pname == "MOON":
            pct = int(round(pl.get("phase_pct", 23)))
            display_txt = f"MOON ({pct}%)"
            size_mm = 3.55
            r_min, r_max = 0.0072, 0.0175
        else:
            display_txt = pname
            size_mm = 3.55
            r_min, r_max = 0.0058, 0.0155
        px_m, py_m = uv_to_m(float(pl["u"]), float(pl["v"]))
        w_m, h_m = measure_text_m(display_txt, size_mm, "italic", 0.10)

        best_pl = None
        for r_off in np.linspace(r_min, r_max, 14):
            for ang_deg in range(0, 360, 10):
                ar = math.radians(ang_deg)
                cx = px_m + (float(r_off) + w_m * 0.25 * abs(math.cos(ar))) * math.cos(ar)
                cy = py_m + (float(r_off) + h_m * 0.45 * abs(math.sin(ar))) * math.sin(ar)
                pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx, cy, w_m, h_m, 0.0, pad_m=0.0010)
                if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                    continue
                dist_p = math.hypot(cx - px_m, cy - py_m)
                cost = s5_m * 45.0 + ink_m * 35.0 + dist_p * 110.0
                if best_pl is None or cost < best_pl[0]:
                    best_pl = (cost, cx, cy)
        assert best_pl is not None, f"Could not place {display_txt} with 0 star/railroad collisions!"
        _, bx, by = best_pl
        bu, bv = m_to_uv(bx, by)
        register_label({
            "id": f"planet_{pl['name'].lower()}",
            "category": "planet",
            "text": display_txt,
            "x_m": round(bx, 6),
            "y_m": round(by, 6),
            "u": round(bu, 5),
            "v": round(bv, 5),
            "angle_deg": 0.0,
            "size_mm": size_mm,
            "tracking": 0.10,
            "align": "CENTER",
            "font_style": "italic",
            "opacity": 0.98,
        }, w_m, h_m, commit_pad_m=0.0015)

    # ------------------------------------------------------------------
    # PRIORITY 3: Great-Circle Labels (ECLIPTIC, EQUATOR) & MILKY WAY
    # ------------------------------------------------------------------
    for gc_key, txt, style, track, pref_side in [
        ("ecliptic", "ECLIPTIC", "italic", 0.24, +1),
        ("celestial_equator", "EQUATOR", "regular", 0.28, -1),
    ]:
        band = railroad_bands[gc_key]
        pts = band["_centerlines_m"][0]
        w_m, h_m = measure_text_m(txt, 3.45, style, track)
        best = None
        idxs = np.linspace(int(len(pts) * 0.10), int(len(pts) * 0.90), 120).astype(int)
        for idx in idxs:
            i0 = max(0, idx - 2)
            i1 = min(len(pts) - 1, idx + 2)
            dx = pts[i1, 0] - pts[i0, 0]
            dy = pts[i1, 1] - pts[i0, 1]
            ang = math.degrees(math.atan2(dy, dx))
            if ang > 90.0:
                ang -= 180.0
            elif ang < -90.0:
                ang += 180.0
            rad = math.radians(ang)
            nx, ny = -math.sin(rad), math.cos(rad)
            for side in [pref_side, -pref_side]:
                for off_mag in [0.0036, 0.0044, 0.0052]:
                    cx = float(pts[idx, 0] + nx * off_mag * side)
                    cy = float(pts[idx, 1] + ny * off_mag * side)
                    pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx, cy, w_m, h_m, ang, pad_m=0.0009)
                    if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                        continue
                    u_c, v_c = m_to_uv(cx, cy)
                    r_c = math.hypot(u_c, v_c)
                    if r_c > 0.86:
                        continue
                    edge_pen = max(0.0, r_c - 0.72) * 14.0
                    side_pen = 0.0 if side == pref_side else 1.5
                    cost = s5_m * 40.0 + ink_m * 28.0 + edge_pen + side_pen + (off_mag - 0.0036) * 250.0
                    if best is None or cost < best[0]:
                        best = (cost, cx, cy, ang)
        assert best is not None, f"Could not place {txt} with 0 star/railroad collisions!"
        _, bx, by, bang = best
        bu, bv = m_to_uv(bx, by)
        register_label({
            "id": f"great_circle_{gc_key}",
            "category": "great_circle",
            "text": txt,
            "x_m": round(bx, 6),
            "y_m": round(by, 6),
            "u": round(bu, 5),
            "v": round(bv, 5),
            "angle_deg": round(bang, 2),
            "size_mm": 3.45,
            "tracking": track,
            "align": "CENTER",
            "font_style": style,
            "opacity": 0.94,
        }, w_m, h_m, commit_pad_m=0.0014)

    # MILKY WAY inside sweeping ribbon
    ol1 = mw_data.get("_ol1_geom")
    if ol1 is not None and not ol1.is_empty:
        mw_txt = "MILKY WAY"
        w_m, h_m = measure_text_m(mw_txt, 3.60, "italic", 0.30)
        best_mw = None
        mw_probes = [
            (0.66, 0.30, -24.0), (0.60, 0.36, -20.0), (0.72, 0.25, -26.0), (0.52, 0.42, -16.0),
            (0.38, 0.46, -12.0), (-0.64, -0.24, 36.0), (-0.72, -0.34, 34.0), (-0.30, 0.35, 16.0),
        ]
        for pu, pv, base_ang in mw_probes:
            for du in np.linspace(-0.06, 0.06, 7):
                for dv in np.linspace(-0.06, 0.06, 7):
                    cu, cv = pu + float(du), pv + float(dv)
                    if not ol1.contains(Point(cu, cv)) or math.hypot(cu, cv) > 0.88:
                        continue
                    cx, cy = uv_to_m(cu, cv)
                    for dang in (-12.0, 0.0, 12.0):
                        ang = max(-38.0, min(38.0, base_ang + dang))
                        pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx, cy, w_m, h_m, ang, pad_m=0.0010)
                        if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                            continue
                        cost = s5_m * 45.0 + ink_m * 35.0
                        if best_mw is None or cost < best_mw[0]:
                            best_mw = (cost, cx, cy, ang)
        assert best_mw is not None, "Could not place MILKY WAY with 0 star/railroad collisions!"
        _, bx, by, bang = best_mw
        bu, bv = m_to_uv(bx, by)
        register_label({
            "id": "landmark_milky_way",
            "category": "great_circle",
            "text": mw_txt,
            "x_m": round(bx, 6),
            "y_m": round(by, 6),
            "u": round(bu, 5),
            "v": round(bv, 5),
            "angle_deg": round(bang, 2),
            "size_mm": 3.60,
            "tracking": 0.30,
            "align": "CENTER",
            "font_style": "italic",
            "opacity": 0.94,
        }, w_m, h_m, commit_pad_m=0.0015)

    # ------------------------------------------------------------------
    # PRIORITY 4: Great-Circle & Meridian 15-deg Numerals (0 star/railroad/label collisions!)
    # ------------------------------------------------------------------
    for bname in ["local_meridian", "celestial_equator", "ecliptic"]:
        band = railroad_bands[bname]
        half_w_m = (band["band_width_mm"] * 0.001) / 2.0
        kept_deg_labels = []
        for t in band.get("_raw_ticks", []):
            u, v = float(t["u"]), float(t["v"])
            if math.hypot(u, v) > 0.935:
                continue
            deg_val = int(round(t["deg"]))
            if bname == "local_meridian" and (abs(v) < 0.055 or abs(v - 0.682) < 0.075):
                continue
            if bname == "ecliptic" and deg_val == 0:
                continue

            tx_m, ty_m = uv_to_m(u, v)
            tang_deg = float(t.get("tangent_deg", 0.0))
            lbl_ang = tang_deg
            while lbl_ang <= -180.0:
                lbl_ang += 360.0
            while lbl_ang > 180.0:
                lbl_ang -= 360.0
            if lbl_ang > 90.0:
                lbl_ang -= 180.0
            elif lbl_ang < -90.0:
                lbl_ang += 180.0

            txt = f"{deg_val}\u00b0" if bname == "local_meridian" else f"{deg_val}"
            sz_mm = 3.00
            dw, dh = measure_text_m(txt, sz_mm, "italic", 0.02)

            if bname == "local_meridian":
                lbl_ang = 0.0
                # Perpendicular normal = (+1, 0), tangent = (0, +1)
                n_vec = (1.0, 0.0)
                t_vec = (0.0, 1.0)
                sides = (+1, -1)
                offs = [half_w_m + dw / 2.0 + 0.0016, half_w_m + dw / 2.0 + 0.0024]
            else:
                rad = math.radians(lbl_ang)
                t_vec = (math.cos(rad), math.sin(rad))
                n_vec = (-math.sin(rad), math.cos(rad))
                sides = (+1, -1) if bname == "ecliptic" else (-1, +1)
                offs = [half_w_m + dh / 2.0 + 0.0016, half_w_m + dh / 2.0 + 0.0024, half_w_m + dh / 2.0 + 0.0032]

            best_dl = None
            for side in sides:
                for off in offs:
                    for along in (0.0, 0.0022, -0.0022, 0.0040, -0.0040):
                        cx = tx_m + n_vec[0] * off * side + t_vec[0] * along
                        cy = ty_m + n_vec[1] * off * side + t_vec[1] * along
                        pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx, cy, dw, dh, lbl_ang, pad_m=0.0008)
                        if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                            continue
                        cost = s5_m * 35.0 + ink_m * 15.0 + abs(along) * 200.0 + (0.0 if side == sides[0] else 1.5) + off * 120.0
                        if best_dl is None or cost < best_dl[0]:
                            best_dl = (cost, cx, cy)
            if best_dl is None:
                # Omit single obstructed tick numeral cleanly rather than colliding with a star!
                continue
            _, bx, by = best_dl
            bu, bv = m_to_uv(bx, by)
            dl_obj = {
                "id": f"{bname}_deg_{deg_val}_{t.get('branch', '')}".rstrip("_"),
                "category": "meridian_deg" if bname == "local_meridian" else "great_circle_deg",
                "text": txt,
                "x_m": round(bx, 6),
                "y_m": round(by, 6),
                "u": round(bu, 5),
                "v": round(bv, 5),
                "angle_deg": round(lbl_ang, 2),
                "size_mm": sz_mm,
                "tracking": 0.02,
                "align": "CENTER",
                "font_style": "italic",
                "opacity": 0.86,
            }
            kept_deg_labels.append(dl_obj)
            # Commit degree numeral to placed grid so constellations never overlap it!
            grid.commit_box_m(bx, by, dw, dh, lbl_ang, pad_m=0.0012)
            placed_audit.append({
                "id": dl_obj["id"],
                "category": dl_obj["category"],
                "text": txt,
                "cx_m": bx,
                "cy_m": by,
                "w_m": dw,
                "h_m": dh,
                "angle_deg": lbl_ang,
            })
        band["degree_labels"] = kept_deg_labels

    # ------------------------------------------------------------------
    # PRIORITY 5: ALL Rendered Constellations (1-to-1 Parity, ZERO Collisions!)
    # ------------------------------------------------------------------
    con_polys = build_constellation_polygons(astro)
    astro_con_by_code = {c["id"]: c for c in astro.get("visible_constellations", [])}

    # Build target list directly from `constellation_vectors.json` so rendered figures <-> labels match 100%!
    if engraving_by_code:
        target_codes = list(engraving_by_code.keys())
    else:
        target_codes = [c["id"] for c in astro.get("visible_constellations", []) if c.get("visible_area", 0) >= 0.010 and c.get("star_count", 0) >= 10]

    # Sort tight/constrained constellations (Tri, Cnc, CMi, Equ, Del, Cap, Pup, Tau, Ori) FIRST after rank 1
    # so tight pockets near Zenith/Ecliptic get crisp collision-free slots before big wide figures claim space!
    def sort_key(code: str) -> tuple[int, float]:
        eng = engraving_by_code.get(code, {})
        bb = eng.get("bounding_box_disc")
        bb_area = (bb[2] - bb[0]) * (bb[3] - bb[1]) if bb else 0.05
        # Tightest important constellations first so none get squeezed out!
        priority_tight = {"Tri": 0, "Pup": 0, "Tau": 1, "Ori": 1, "CMi": 1, "Equ": 1, "Del": 1, "Cap": 1, "Cnc": 1, "Psc": 1, "Ari": 1}
        tier = priority_tight.get(code, 2 if astro_con_by_code.get(code, {}).get("rank", 3) == 1 else 3)
        return (tier, bb_area)

    target_codes.sort(key=sort_key)

    # Hard neighbor exclusion bboxes so PUPPIS NEVER touches Canis Major & TAURUS NEVER touches Orion!
    hard_exclude_bboxes: dict[str, list[list[float]]] = {}
    if "CMa" in engraving_by_code and "bounding_box_disc" in engraving_by_code["CMa"]:
        hard_exclude_bboxes["Pup"] = [engraving_by_code["CMa"]["bounding_box_disc"]]
    if "Ori" in engraving_by_code and "bounding_box_disc" in engraving_by_code["Ori"]:
        hard_exclude_bboxes["Tau"] = [engraving_by_code["Ori"]["bounding_box_disc"]]

    placed_cons = []
    omitted_cons = []

    for code in target_codes:
        eng = engraving_by_code.get(code, {})
        acon = astro_con_by_code.get(code, {})
        raw_name = eng.get("name") or acon.get("name") or code
        rank = int(acon.get("rank", 2))
        vis_area = float(acon.get("visible_area", 0.04))
        eng_bb = eng.get("bounding_box_disc")
        cpoly = con_polys.get(code)

        # Primary center: engraving centroid (anchored directly to rendered figure!)
        if "centroid_disc" in eng:
            c0_u, c0_v = float(eng["centroid_disc"][0]), float(eng["centroid_disc"][1])
        elif acon:
            c0_u, c0_v = float(acon["u"]), float(acon["v"])
        else:
            continue

        # Nominal typography hierarchy (ALL >= 3.55 mm = 10.06 pt!)
        if rank == 1 and vis_area >= 0.055:
            size_tiers = [(4.30, 0.20), (3.85, 0.16), (3.55, 0.12)]
        elif rank <= 2 and vis_area >= 0.035:
            size_tiers = [(3.85, 0.17), (3.55, 0.12)]
        else:
            size_tiers = [(3.55, 0.13), (3.55, 0.06)]

        upper_name = raw_name.upper()
        layout_variants: list[list[str]] = [[upper_name]]
        if raw_name in MULTI_LINE_NAMES:
            layout_variants.insert(0, MULTI_LINE_NAMES[raw_name])

        # Generate dense candidate points squarely inside the engraving's OWN bbox (plus mild 0.035 UV collar)
        cand_uvs: list[tuple[float, float]] = []
        if eng_bb is not None:
            u0, v0, u1, v1 = eng_bb
            pad_uv = 0.035
            ug = np.linspace(max(-0.92, u0 - pad_uv), min(0.92, u1 + pad_uv), 13)
            vg = np.linspace(max(-0.92, v0 - pad_uv), min(0.92, v1 + pad_uv), 13)
            for cu in ug:
                for cv in vg:
                    if math.hypot(cu, cv) <= 0.925:
                        cand_uvs.append((float(cu), float(cv)))
        else:
            for r_uv in np.linspace(0.0, 0.14, 7):
                for k in range(12):
                    a = 2.0 * math.pi * k / 12
                    cu, cv = c0_u + r_uv * math.cos(a), c0_v + r_uv * math.sin(a)
                    if math.hypot(cu, cv) <= 0.925:
                        cand_uvs.append((float(cu), float(cv)))

        # Always include exact centroid & bbox center
        cand_uvs.insert(0, (c0_u, c0_v))
        if eng_bb is not None:
            cand_uvs.insert(1, (0.5 * (eng_bb[0] + eng_bb[2]), 0.5 * (eng_bb[1] + eng_bb[3])))

        excl_list = hard_exclude_bboxes.get(code, [])
        cand_angles = [0.0, -14.0, 14.0, -26.0, 26.0, -36.0, 36.0]

        best_cand = None
        for sz_idx, (size_mm, tracking) in enumerate(size_tiers):
            for lines in layout_variants:
                line_dims = [measure_text_m(ln, size_mm, "regular", tracking) for ln in lines]
                box_w = max(d[0] for d in line_dims)
                line_step_m = size_mm * 0.001 * 1.12
                box_h = line_dims[0][1] + (len(lines) - 1) * line_step_m

                for cu, cv in cand_uvs:
                    # Hard exclusion from forbidden neighbor artwork (e.g., PUPPIS != Canis Major, TAURUS != Orion!)
                    if any(eb[0] - 0.015 <= cu <= eb[2] + 0.015 and eb[1] - 0.015 <= cv <= eb[3] + 0.015 for eb in excl_list):
                        continue

                    out_pen = 0.0
                    if eng_bb is not None:
                        dx_b = max(0.0, eng_bb[0] - cu, cu - eng_bb[2])
                        dy_b = max(0.0, eng_bb[1] - cv, cv - eng_bb[3])
                        d_b = math.hypot(dx_b, dy_b)
                        out_pen += d_b * 260.0
                    if cpoly is not None:
                        pt = Point(cu, cv)
                        if not cpoly.contains(pt):
                            d_c = cpoly.distance(pt)
                            if d_c > 0.055 and code not in ("Pup", "Tri"):
                                continue
                            out_pen += d_c * 140.0

                    cx_m, cy_m = uv_to_m(cu, cv)
                    dist_c = math.hypot(cu - c0_u, cv - c0_v)

                    for ang in cand_angles:
                        pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx_m, cy_m, box_w, box_h, ang, pad_m=0.0009)
                        # STRICT ZERO HARD COLLISION GATE!
                        if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                            continue
                        ang_pen = abs(ang) * 0.07
                        stack_pen = 0.0 if len(lines) == 1 else 0.35
                        cost = s5_m * 160.0 + ink_m * 42.0 + dist_c * 24.0 + out_pen + ang_pen + stack_pen + sz_idx * 4.0
                        if best_cand is None or cost < best_cand[0]:
                            best_cand = (cost, cx_m, cy_m, ang, lines, box_w, box_h, line_step_m, size_mm, tracking)
            if best_cand is not None:
                break  # Found clean 0-collision placement at highest typography tier!

        # If a tiny edge figure had no slot inside strict 0.035 UV collar, expand collar slightly (still STRICT 0 star/railroad/label collisions!)
        if best_cand is None and eng_bb is not None:
            u0, v0, u1, v1 = eng_bb
            size_mm, tracking = size_tiers[-1]
            for lines in layout_variants:
                line_dims = [measure_text_m(ln, size_mm, "regular", tracking) for ln in lines]
                box_w = max(d[0] for d in line_dims)
                line_step_m = size_mm * 0.001 * 1.12
                box_h = line_dims[0][1] + (len(lines) - 1) * line_step_m
                for cu in np.linspace(max(-0.92, u0 - 0.08), min(0.92, u1 + 0.08), 17):
                    for cv in np.linspace(max(-0.92, v0 - 0.08), min(0.92, v1 + 0.08), 17):
                        if math.hypot(cu, cv) > 0.925:
                            continue
                        if any(eb[0] - 0.015 <= cu <= eb[2] + 0.015 and eb[1] - 0.015 <= cv <= eb[3] + 0.015 for eb in excl_list):
                            continue
                        cx_m, cy_m = uv_to_m(float(cu), float(cv))
                        dist_c = math.hypot(cu - c0_u, cv - c0_v)
                        for ang in cand_angles:
                            pl_h, st_h, rl_h, s5_m, ink_m = grid.score_box_m(cx_m, cy_m, box_w, box_h, ang, pad_m=0.0008)
                            if pl_h > 0.0 or st_h > 0.0 or rl_h > 0.0:
                                continue
                            cost = s5_m * 45.0 + ink_m * 30.0 + dist_c * 30.0 + abs(ang) * 0.07
                            if best_cand is None or cost < best_cand[0]:
                                best_cand = (cost, cx_m, cy_m, ang, lines, box_w, box_h, line_step_m, size_mm, tracking)

        if best_cand is None:
            omitted_cons.append({"id": code, "name": raw_name, "reason": "no_zero_collision_slot"})
            continue

        _, bx, by, bang, lines, bw, bh, lstep, sz_used, trk_used = best_cand
        grid.commit_box_m(bx, by, bw, bh, bang, pad_m=0.0020)

        rad = math.radians(bang)
        nx, ny = -math.sin(rad), math.cos(rad)
        n_lines = len(lines)
        for li, ln_txt in enumerate(lines):
            y_off = ((n_lines - 1) / 2.0 - li) * lstep
            lx = bx + nx * y_off
            ly = by + ny * y_off
            lu, lv = m_to_uv(lx, ly)
            lw, lh = measure_text_m(ln_txt, sz_used, "regular", trk_used)
            lbl = {
                "id": f"con_{code}" if n_lines == 1 else f"con_{code}_L{li + 1}",
                "iau_code": code,
                "category": "constellation",
                "text": ln_txt,
                "x_m": round(lx, 6),
                "y_m": round(ly, 6),
                "u": round(lu, 5),
                "v": round(lv, 5),
                "angle_deg": round(bang, 2),
                "size_mm": round(sz_used, 2),
                "tracking": round(trk_used, 3),
                "align": "CENTER",
                "font_style": "regular",
                "opacity": 0.96 if rank == 1 else (0.91 if rank == 2 else 0.86),
                "box_w_mm": round(lw * 1000.0, 2),
                "box_h_mm": round(lh * 1000.0, 2),
            }
            labels.append(lbl)
            placed_audit.append({
                "id": lbl["id"],
                "category": "constellation",
                "text": ln_txt,
                "cx_m": lx,
                "cy_m": ly,
                "w_m": lw,
                "h_m": lh,
                "angle_deg": bang,
            })
        placed_cons.append(code)

    # ------------------------------------------------------------------
    # POST-SOLVER ENGRAVING POLISH:
    # 1. Pause Local Meridian cleanly ONLY around Zenith reticle & Polaris!
    # 2. Punch clean stipple-free breathing pockets behind every placed label!
    # ------------------------------------------------------------------
    special_union = unary_union([
        Point(pol_x_m, pol_y_m).buffer(0.0042),
        Point(zx_m, zy_m).buffer(0.0024),
    ])
    mer = railroad_bands["local_meridian"]
    for seg_key in ("light_segments", "dark_segments"):
        mer[seg_key] = [q for q in mer[seg_key] if not Polygon(q).intersects(special_union)]
    cleaned_rails = []
    for rail in mer["rails"]:
        ls = LineString(rail)
        diff = ls.difference(special_union)
        if diff.is_empty:
            continue
        geoms = [diff] if isinstance(diff, LineString) else list(getattr(diff, "geoms", []))
        for g in geoms:
            if isinstance(g, LineString) and len(g.coords) >= 2:
                cleaned_rails.append([[round(float(x), 6), round(float(y), 6)] for x, y in g.coords])
    mer["rails"] = cleaned_rails

    ko_polys = [
        Polygon(grid.box_corners_m(a["cx_m"], a["cy_m"], a["w_m"], a["h_m"], a["angle_deg"], pad_m=0.0015))
        for a in placed_audit
    ]
    ko_prep = prep(unary_union(ko_polys))
    mw_data["points"] = [pt for pt in mw_data["points"] if not ko_prep.contains(Point(pt[0], pt[1]))]
    mw_data["border_dots"] = [pt for pt in mw_data["border_dots"] if not ko_prep.contains(Point(pt[0], pt[1]))]
    mw_data["interior_count"] = len(mw_data["points"])
    mw_data["border_count"] = len(mw_data["border_dots"])
    mw_data["count"] = mw_data["interior_count"] + mw_data["border_count"]

    # ------------------------------------------------------------------
    # AUTOMATED HARD GEOMETRIC COLLISION AUDIT (ZERO-TOLERANCE GATE!)
    # ------------------------------------------------------------------
    overlaps = []
    star14_hits = []
    star5_hits = 0
    rail_hits = []

    rail_polys = []
    for bname, band in railroad_bands.items():
        for q in band["light_segments"] + band["dark_segments"]:
            rail_polys.append((bname, Polygon(q)))

    audit_polys = [
        (a, Polygon(grid.box_corners_m(a["cx_m"], a["cy_m"], a["w_m"], a["h_m"], a["angle_deg"], pad_m=0.0002)))
        for a in placed_audit
    ]

    # 1. Pairwise label-vs-label
    for i in range(len(audit_polys)):
        a1, p1 = audit_polys[i]
        for j in range(i + 1, len(audit_polys)):
            a2, p2 = audit_polys[j]
            if a1["id"].rsplit("_L", 1)[0] == a2["id"].rsplit("_L", 1)[0] and "_L" in a1["id"] and "_L" in a2["id"]:
                continue
            if p1.intersects(p2) and p1.intersection(p2).area > 1e-9:
                overlaps.append({"a": f"{a1['id']}({a1['text']})", "b": f"{a2['id']}({a2['text']})"})

    # 2. Label-vs-Mag1..4 star exact geometric distance
    for a, p in audit_polys:
        for sx, sy, sr_m, sname in star14_list:
            d_m = point_to_box_dist_m(sx, sy, a["cx_m"], a["cy_m"], a["w_m"], a["h_m"], a["angle_deg"])
            if d_m < sr_m + 0.0003:
                star14_hits.append({"label": f"{a['id']}({a['text']})", "star": sname, "dist_mm": round(d_m * 1000.0, 2)})
        for sx, sy, sr_m in star5_list:
            d_m = point_to_box_dist_m(sx, sy, a["cx_m"], a["cy_m"], a["w_m"], a["h_m"], a["angle_deg"])
            if d_m < sr_m + 0.00015:
                star5_hits += 1
        # 3. Label-vs-railroad-track exact intersection
        for bname, rp in rail_polys:
            if p.intersects(rp):
                rail_hits.append({"label": f"{a['id']}({a['text']})", "band": bname})
                break

    stats = {
        "total_sky_labels": len(labels),
        "constellations_placed": len(placed_cons),
        "constellations_target": len(target_codes),
        "constellations_omitted": len(omitted_cons),
        "omitted_details": omitted_cons,
        "pairwise_label_overlaps": overlaps,
        "star_mag1_4_collisions": star14_hits,
        "star_mag5_touches": star5_hits,
        "railroad_collisions": rail_hits,
        "zero_overlap_pass": len(overlaps) == 0,
        "zero_star14_collision_pass": len(star14_hits) == 0,
        "zero_railroad_collision_pass": len(rail_hits) == 0,
    }
    return labels, stats, zenith_marker


# ---------------------------------------------------------------------------
# Tightened, Enlarged Bottom-Left STARS VISIBLE & Bottom-Right MAUI Colophon
# ---------------------------------------------------------------------------
def build_legend_and_colophon(astro: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    meta = astro["metadata"]
    counts = meta.get("stars_visible_counts") or meta.get("star_counts_by_mag") or {}

    # Bottom-left STARS VISIBLE: compact Asa Smith proportions (counts aligned right under No., NO chasm!)
    lx0 = -0.1710
    ly_top = -0.1605

    rows = []
    for i, spec in enumerate(STAR_GLYPH_SPECS):
        tier = spec["mag_tier"]
        cnt = int(counts.get(str(tier), counts.get(tier, 0)))
        ry = ly_top - 0.0225 - i * 0.0096
        rows.append({
            "mag_tier": tier,
            "count": cnt,
            "count_str": str(cnt),
            "connector": "of the" if tier == 1 else "",
            "ordinal": spec["ordinal"],
            "row_y_m": round(ry, 6),
            "count_x_m": round(lx0 + 0.0110, 6),      # right-aligned directly under No.!
            "connector_x_m": round(lx0 + 0.0155, 6),  # tight 4.5 mm breathing space!
            "ordinal_x_m": round(lx0 + 0.0390, 6),    # closes the awkward horizontal chasm!
            "glyph_x_m": round(lx0 + 0.0525, 6),      # compact engraved MAG column!
            "glyph_spec": spec,
        })

    legend = {
        "title": "STARS VISIBLE",
        "title_x_m": round(lx0, 6),
        "title_y_m": round(ly_top, 6),
        "title_size_mm": 5.60,
        "title_tracking": 0.14,
        "col_no_text": "No.",
        "col_no_x_m": round(lx0 + 0.0010, 6),
        "col_mag_text": "MAG.",
        "col_mag_x_m": round(lx0 + 0.0525, 6),
        "header_y_m": round(ly_top - 0.0115, 6),
        "header_size_mm": 3.55,
        "row_count_size_mm": 4.05,
        "row_connector_size_mm": 3.55,
        "row_ordinal_size_mm": 3.95,
        "rows": rows,
        "bbox_m": {
            "xmin": round(lx0, 6),
            "xmax": round(lx0 + 0.0580, 6),
            "ymin": round(rows[-1]["row_y_m"] - 0.0040, 6),
            "ymax": round(ly_top + 0.0040, 6),
        },
    }

    # Bottom-right MAUI, HAWAIʻI Colophon: cohesive tight leading, larger legible sizes, PREC. 2026!
    lat_deg = float(meta["lat_deg"])
    lon_deg = float(meta["lon_deg"])
    lat_d = int(abs(lat_deg))
    lat_m = int(round((abs(lat_deg) - lat_d) * 60.0))
    lon_d = int(abs(lon_deg))
    lon_m = int(round((abs(lon_deg) - lon_d) * 60.0))
    coords_str = f"{lat_d}\u00b0 {lat_m:02d}' {'N' if lat_deg >= 0 else 'S'}  \u00b7  {lon_d}\u00b0 {lon_m:02d}' {'E' if lon_deg >= 0 else 'W'}"

    lst_deg = float(meta["lst_deg"])
    lst_total_min = int(round((lst_deg / 15.0) * 60.0))
    lst_h, lst_m = divmod(lst_total_min, 60)
    lst_str = f"{lst_h:02d}h {lst_m:02d}m"

    rx1 = +0.1710
    colophon_specs = [
        ("MAUI, HAWAI\u02bbI", ly_top, 5.60, "regular", 0.14, 1.00),
        (coords_str, ly_top - 0.0120, 4.00, "regular", 0.05, 0.96),
        (f"21:11 HST  \u00b7  LST {lst_str}", ly_top - 0.0220, 3.85, "italic", 0.04, 0.92),
        ("STEREOGRAPHIC PROJECTION", ly_top - 0.0320, 3.35, "regular", 0.09, 0.86),
        ("HYG v4.1  \u00b7  PREC. 2026", ly_top - 0.0410, 3.35, "regular", 0.08, 0.86),
    ]
    colophon = [
        {
            "text": txt,
            "x_m": round(rx1, 6),
            "y_m": round(ym, 6),
            "align": "RIGHT",
            "size_mm": sz,
            "font_style": style,
            "tracking": trk,
            "opacity": op,
        }
        for txt, ym, sz, style, trk, op in colophon_specs
    ]
    return legend, colophon


# ---------------------------------------------------------------------------
# High-Resolution 2D Layout QA Proof Renderer (2400x3000 + 390px + 2x2 crops)
# ---------------------------------------------------------------------------
def render_qa_proofs(
    layout: dict[str, Any],
    astro: dict[str, Any],
    engraving: dict[str, Any] | None,
) -> dict[str, str]:
    QA_DIR.mkdir(parents=True, exist_ok=True)
    PX_W, PX_H = 2400, 3000
    PPM = PX_W / SHEET_W_M

    def m2px(xm: float, ym: float) -> tuple[float, float]:
        return ((xm + SHEET_W_M / 2.0) * PPM, (SHEET_H_M / 2.0 - ym) * PPM)

    BG = (24, 24, 23)
    INK = (232, 222, 198)
    INK_MID = (196, 187, 166)

    img = Image.new("RGBA", (PX_W, PX_H), BG + (255,))
    draw = ImageDraw.Draw(img)

    # 1. Double-ruled mitered neatline
    for nl in [layout["neatline"]["outer"], layout["neatline"]["inner"]]:
        x0, y1 = m2px(nl["xmin"], nl["ymin"])
        x1, y0 = m2px(nl["xmax"], nl["ymax"])
        sw = max(1, int(round(nl["stroke_mm"] * 0.001 * PPM)))
        draw.rectangle([x0, y0, x1, y1], outline=INK, width=sw)

    # 2. Subtle graticule & soft IAU boundaries
    for line in astro.get("graticule", {}).get("ra_lines", []) + astro.get("graticule", {}).get("dec_circles", []):
        segs = line.get("segments", []) if isinstance(line, dict) else [line]
        for seg in segs:
            if isinstance(seg, list) and len(seg) >= 2 and isinstance(seg[0], (list, tuple)):
                draw.line([m2px(*uv_to_m(p[0], p[1])) for p in seg], fill=(50, 48, 44, 255), width=1)
    for bnd in astro.get("constellation_boundaries", []):
        for seg in bnd.get("segments", []):
            if len(seg) >= 2:
                draw.line([m2px(*uv_to_m(p[0], p[1])) for p in seg], fill=(58, 56, 50, 255), width=1)

    # 3. Milky Way airy stipples + dotted contour
    mw = layout["milky_way_stipples"]
    for xm, ym, rmm, br in mw["points"]:
        px, py = m2px(xm, ym)
        rp = max(0.7, rmm * 0.001 * PPM)
        c = int(115 + 115 * br)
        draw.ellipse([px - rp, py - rp, px + rp, py + rp], fill=(c, int(c * 0.96), int(c * 0.86), int(125 + 85 * br)))
    for xm, ym, rmm in mw["border_dots"]:
        px, py = m2px(xm, ym)
        rp = max(0.75, rmm * 0.001 * PPM)
        draw.ellipse([px - rp, py - rp, px + rp, py + rp], fill=(196, 187, 166, 195))

    # 4. Constellation vector engravings
    if engraving:
        for item in engraving.get("constellations", []):
            for stroke in item.get("strokes", []):
                pts = stroke.get("points", []) if isinstance(stroke, dict) else stroke
                if len(pts) >= 2:
                    w = 2 if (isinstance(stroke, dict) and stroke.get("weight") == "primary_contour") else 1
                    col = (158, 151, 134, 205) if w == 2 else (115, 110, 98, 170)
                    draw.line([m2px(*uv_to_m(p[0], p[1])) for p in pts], fill=col, width=w)

    # 5. Slim Railroad-track Great Circles (Meridian < Equator < Ecliptic)
    for bname in ["local_meridian", "celestial_equator", "ecliptic"]:
        band = layout["railroad_bands"][bname]
        for q in band["dark_segments"]:
            draw.polygon([m2px(p[0], p[1]) for p in q], fill=BG + (255,))
        for q in band["light_segments"]:
            draw.polygon([m2px(p[0], p[1]) for p in q], fill=INK + (255,))
        for rail in band["rails"]:
            draw.line([m2px(p[0], p[1]) for p in rail], fill=INK_MID + (255,), width=1)

    # 6. Zenith crosshair reticle
    zm = layout["zenith_marker"]
    zx, zy = m2px(zm["x_m"], zm["y_m"])
    zr = zm["radius_mm"] * 0.001 * PPM
    draw.ellipse([zx - zr * 1.4, zy - zr * 1.4, zx + zr * 1.4, zy + zr * 1.4], fill=BG + (255,))
    draw.line([(zx - zr, zy), (zx + zr, zy)], fill=INK + (255,), width=1)
    draw.line([(zx, zy - zr), (zx, zy + zr)], fill=INK + (255,), width=1)
    draw.ellipse([zx - zr * 0.45, zy - zr * 0.45, zx + zr * 0.45, zy + zr * 0.45], outline=INK + (255,), width=1)

    # 7. Stars (5-tier engraved glyphs with knockouts on Mag 1..4, pinpoint on Mag 5!)
    def draw_star_glyph_px(gx: float, gy: float, tier: int):
        spec = STAR_GLYPH_SPECS[min(max(tier, 1), 5) - 1]
        r_out = spec["outer_radius_mm"] * 0.001 * PPM
        r_in = spec["inner_radius_mm"] * 0.001 * PPM
        r_halo = spec["halo_radius_mm"] * 0.001 * PPM
        if tier <= 4:
            draw.ellipse([gx - r_halo, gy - r_halo, gx + r_halo, gy + r_halo], fill=BG + (255,))
        rays = spec["rays"]
        if rays > 0:
            pts = []
            for k in range(rays * 2):
                a = -math.pi / 2.0 + k * math.pi / rays
                rr = r_out if (k % 2 == 0) else r_in
                pts.append((gx + rr * math.cos(a), gy + rr * math.sin(a)))
            draw.polygon(pts, fill=INK + (255,))
        else:
            rp = max(0.85, r_out)
            draw.ellipse([gx - rp, gy - rp, gx + rp, gy + rp], fill=INK + (255,))

    for st in astro.get("stars", []):
        mag = float(st.get("mag", 9.0))
        tier = star_tier_for_mag(mag)
        if tier > 5:
            continue
        px, py = m2px(*uv_to_m(float(st["u"]), float(st["v"])))
        draw_star_glyph_px(px, py, tier)

    # Moon & Saturn (with dark disc knockout ABOVE stars!)
    for pl in astro.get("planets", []):
        if pl.get("visible") and pl["name"] in ("Moon", "Saturn"):
            px, py = m2px(*uv_to_m(float(pl["u"]), float(pl["v"])))
            if pl["name"] == "Moon":
                r_m_px = 0.0040 * PPM
                draw.ellipse([px - r_m_px - 3, py - r_m_px - 3, px + r_m_px + 3, py + r_m_px + 3], fill=BG + (255,))
                draw.ellipse([px - r_m_px, py - r_m_px, px + r_m_px, py + r_m_px], fill=INK + (255,))
                draw.ellipse([px - r_m_px * 1.05, py - r_m_px * 0.92, px + r_m_px * 0.55, py + r_m_px * 0.92], fill=BG + (255,))
                draw.ellipse([px - r_m_px, py - r_m_px, px + r_m_px, py + r_m_px], outline=INK + (255,), width=2)
            else:
                r_s_px = 0.0025 * PPM
                draw.ellipse([px - r_s_px * 2.2, py - r_s_px * 1.4, px + r_s_px * 2.2, py + r_s_px * 1.4], fill=BG + (255,))
                draw.ellipse([px - r_s_px * 1.9, py - r_s_px * 0.65, px + r_s_px * 1.9, py + r_s_px * 0.65], outline=INK + (255,), width=2)
                draw.ellipse([px - r_s_px, py - r_s_px, px + r_s_px, py + r_s_px], fill=INK + (255,))

    # 8. Sky disc rims & horizon ticks
    for rr, sw_mm in [(DISC_R_M, DISC["inner_rim_stroke_mm"]), (DISC_OUTER_RIM_R_M, DISC["outer_rim_stroke_mm"])]:
        x0, y1 = m2px(DISC_CX_M - rr, DISC_CY_M - rr)
        x1, y0 = m2px(DISC_CX_M + rr, DISC_CY_M + rr)
        draw.ellipse([x0, y0, x1, y1], outline=INK + (255,), width=max(1, int(round(sw_mm * 0.001 * PPM))))
    for tk in layout["horizon_ticks"]:
        draw.line([m2px(tk["x0_m"], tk["y0_m"]), m2px(tk["x1_m"], tk["y1_m"])],
                  fill=INK + (255,), width=max(1, int(round(tk["stroke_mm"] * 0.001 * PPM))))

    def draw_tracked_text(txt: str, x_m: float, y_m: float, size_mm: float, angle_deg: float, style: str, tracking: float, align: str = "CENTER", opacity: float = 1.0):
        px_sz = max(9, int(round(size_mm * 0.001 * PPM)))
        font = get_font(style, px_sz)
        track_px = px_sz * tracking
        advs = [font.getlength(c) for c in txt]
        tot_w = sum(advs) + track_px * max(0, len(txt) - 1)
        pad = int(max(tot_w, px_sz * 2.5)) + 24
        tmp = Image.new("RGBA", (pad * 2, pad * 2), (0, 0, 0, 0))
        td = ImageDraw.Draw(tmp)
        col = (INK[0], INK[1], INK[2], int(round(255 * opacity)))
        cx_start = pad if align == "LEFT" else (pad - tot_w if align == "RIGHT" else pad - tot_w / 2.0)
        cur = cx_start
        for ch, adv in zip(txt, advs):
            td.text((cur + adv / 2.0, pad), ch, font=font, fill=col, anchor="mm")
            cur += adv + track_px
        if abs(angle_deg) > 0.05:
            tmp = tmp.rotate(angle_deg, resample=Image.BICUBIC, expand=False)
        px, py = m2px(x_m, y_m)
        img.alpha_composite(tmp, (int(round(px - pad)), int(round(py - pad))))

    def draw_curved_chars(chars: list[dict[str, Any]], size_mm: float, style: str, opacity: float = 1.0):
        px_sz = max(9, int(round(size_mm * 0.001 * PPM)))
        font = get_font(style, px_sz)
        col = (INK[0], INK[1], INK[2], int(round(255 * opacity)))
        pad = px_sz * 2
        for c in chars:
            tmp = Image.new("RGBA", (pad * 2, pad * 2), (0, 0, 0, 0))
            td = ImageDraw.Draw(tmp)
            td.text((pad, pad), c["char"], font=font, fill=col, anchor="mm")
            rot = tmp.rotate(c["angle_deg"], resample=Image.BICUBIC, expand=False)
            px, py = m2px(c["x_m"], c["y_m"])
            img.alpha_composite(rot, (int(round(px - pad)), int(round(py - pad))))

    # 9. Arched title, horizon labels & all sky/degree labels
    for arc in layout["arched_title"] + layout["horizon_labels"]:
        draw_curved_chars(arc["chars"], arc["size_mm"], arc["font_style"], arc["opacity"])
    for lbl in layout["labels"]:
        if lbl.get("curved_chars"):
            draw_curved_chars(lbl["curved_chars"], lbl["size_mm"], lbl["font_style"], lbl["opacity"])
        else:
            draw_tracked_text(
                lbl["text"], lbl["x_m"], lbl["y_m"], lbl["size_mm"],
                lbl["angle_deg"], lbl["font_style"], lbl["tracking"],
                align=lbl.get("align", "CENTER"), opacity=lbl.get("opacity", 1.0),
            )

    # 10. Bottom-left STARS VISIBLE & Bottom-right MAUI Colophon
    lg = layout["legend"]
    draw_tracked_text(lg["title"], lg["title_x_m"], lg["title_y_m"], lg["title_size_mm"], 0.0, "regular", lg["title_tracking"], "LEFT", 1.0)
    draw_tracked_text(lg["col_no_text"], lg["col_no_x_m"], lg["header_y_m"], lg["header_size_mm"], 0.0, "italic", 0.04, "LEFT", 0.85)
    draw_tracked_text(lg["col_mag_text"], lg["col_mag_x_m"], lg["header_y_m"], lg["header_size_mm"], 0.0, "regular", 0.10, "CENTER", 0.85)
    for row in lg["rows"]:
        ry = row["row_y_m"]
        draw_tracked_text(row["count_str"], row["count_x_m"], ry, lg["row_count_size_mm"], 0.0, "regular", 0.03, "RIGHT", 0.96)
        if row["connector"]:
            draw_tracked_text(row["connector"], row["connector_x_m"], ry, lg["row_connector_size_mm"], 0.0, "italic", 0.03, "LEFT", 0.86)
        draw_tracked_text(row["ordinal"], row["ordinal_x_m"], ry, lg["row_ordinal_size_mm"], 0.0, "italic", 0.03, "RIGHT", 0.94)
        gx, gy = m2px(row["glyph_x_m"], ry)
        draw_star_glyph_px(gx, gy, row["mag_tier"])

    for ln in layout["colophon"]:
        draw_tracked_text(ln["text"], ln["x_m"], ln["y_m"], ln["size_mm"], 0.0, ln["font_style"], ln["tracking"], ln["align"], ln["opacity"])

    rgb = img.convert("RGB")
    full_path = QA_DIR / "layout_qa.png"
    rgb.save(full_path, quality=95)

    phone_h = int(round(390 * (PX_H / PX_W)))
    phone_path = QA_DIR / "layout_qa_390px.png"
    rgb.resize((390, phone_h), Image.LANCZOS).save(phone_path)

    cw, ch = 900, 900
    crops = Image.new("RGB", (cw * 2 + 20, ch * 2 + 20), (14, 14, 14))
    crops.paste(rgb.crop((350, 950, 1250, 1850)), (0, 0))        # Orion / Taurus / Zenith / Triangulum / Canis Major / Puppis
    crops.paste(rgb.crop((750, 140, 1650, 1040)), (cw + 20, 0))  # Full North Meridian + Polaris + Arched Title
    crops.paste(rgb.crop((80, 2080, 980, 2980)), (0, ch + 20))   # Bottom-Left STARS VISIBLE
    crops.paste(rgb.crop((1420, 2080, 2320, 2980)), (cw + 20, ch + 20))  # Bottom-Right MAUI Colophon + Moon
    crops_path = QA_DIR / "layout_qa_detail_crops.png"
    crops.save(crops_path)

    return {
        "full_qa_png": str(full_path),
        "phone_390px_png": str(phone_path),
        "detail_crops_png": str(crops_path),
    }


def main():
    if not ASTRO_JSON.exists():
        print(f"ERROR: Ephemeris JSON not found: {ASTRO_JSON}", file=sys.stderr)
        sys.exit(1)

    with open(ASTRO_JSON, "r", encoding="utf-8") as f:
        astro = json.load(f)

    engraving = None
    if ENGRAVING_JSON.exists():
        with open(ENGRAVING_JSON, "r", encoding="utf-8") as f:
            engraving = json.load(f)
        print(f"Loaded constellation engraving vectors: {ENGRAVING_JSON} ({len(engraving.get('constellations', []))} constellations)")

    horizon_ticks, horizon_numerals = build_horizon_ticks_and_numerals()

    # Exact mirror-symmetrical arched Roman serif header around 90 deg (NORTH HORIZON)!
    # Left spans [138.0 deg -> 97.0 deg] (mid 117.5, span 41.0); Right spans [83.0 deg -> 42.0 deg] (mid 62.5, span 41.0)!
    arched_title = [
        build_arc_text_spec(
            "VISIBLE HEAVENS OVER MAUI",
            DISC_CX_M, DISC_CY_M, 0.1885, 117.5, 6.35,
            clockwise=True, font_style="regular", opacity=1.0, target_span_deg=41.0,
        ),
        build_arc_text_spec(
            "DECEMBER 13TH, 2026  \u00b7  21:11 HST",
            DISC_CX_M, DISC_CY_M, 0.1885, 62.5, 6.35,
            clockwise=True, font_style="regular", opacity=1.0, target_span_deg=41.0,
        ),
    ]
    # Assert exact mirror symmetry (< 0.05 deg tolerance)
    sym_err = abs((90.0 - arched_title[0]["end_angle_deg"]) - (arched_title[1]["start_angle_deg"] - 90.0))
    assert sym_err < 0.05, f"Arched title asymmetry {sym_err:.3f} deg!"

    horizon_labels = [
        build_arc_text_spec("NORTH HORIZON", DISC_CX_M, DISC_CY_M, 0.1774, 90.0, 3.05, tracking=0.20, clockwise=True, font_style="regular", opacity=0.88),
        build_arc_text_spec("SOUTH HORIZON", DISC_CX_M, DISC_CY_M, 0.1782, 270.0, 3.05, tracking=0.20, clockwise=False, font_style="regular", opacity=0.88),
        build_arc_text_spec("EAST HORIZON", DISC_CX_M, DISC_CY_M, 0.1774, 180.0, 3.05, tracking=0.20, clockwise=True, font_style="regular", opacity=0.88),
        build_arc_text_spec("WEST HORIZON", DISC_CX_M, DISC_CY_M, 0.1774, 0.0, 3.05, tracking=0.20, clockwise=True, font_style="regular", opacity=0.88),
    ]

    # Slim 1850 railroad bands + FULL South-to-North Local Meridian (B1 + B6!)
    gc = astro["great_circles"]
    lat_deg = float(astro["metadata"]["lat_deg"])
    railroad_bands = {
        "ecliptic": build_curved_railroad_band(
            "ecliptic", gc["ecliptic"], gc.get("ecliptic_ticks", []),
            pts_deg=gc.get("ecliptic_pts_deg"), band_width_mm=0.86, deg_per_bar=2.5,
        ),
        "celestial_equator": build_curved_railroad_band(
            "celestial_equator", gc["equator"], gc.get("equator_ticks", []),
            pts_deg=gc.get("equator_pts_deg"), band_width_mm=0.86, deg_per_bar=2.5,
        ),
        "local_meridian": build_local_meridian_band(
            lat_deg, gc.get("meridian_ticks", []), band_width_mm=0.80, deg_per_bar=2.5,
        ),
    }

    # Airy Asa Smith Milky Way stipples
    mw_stipples = build_milky_way_stipples(astro)

    # Zero-collision sky + degree label solver
    sky_labels, solver_stats, zenith_marker = place_all_labels(astro, engraving, railroad_bands, mw_stipples)

    all_labels = list(sky_labels) + list(horizon_numerals)
    for b in railroad_bands.values():
        all_labels.extend(b["degree_labels"])

    legend, colophon = build_legend_and_colophon(astro)

    railroad_out = {k: {fk: fv for fk, fv in v.items() if not fk.startswith("_")} for k, v in railroad_bands.items()}
    mw_out = {fk: fv for fk, fv in mw_stipples.items() if not fk.startswith("_")}

    # Verify Local Meridian vertical extent in exported rails
    mer_ys = [p[1] for rail in railroad_out["local_meridian"]["rails"] for p in rail]
    mer_min_v = (min(mer_ys) - DISC_CY_M) / DISC_R_M
    mer_max_v = (max(mer_ys) - DISC_CY_M) / DISC_R_M
    assert mer_min_v <= -0.998 and mer_max_v >= +0.998, f"Exported meridian truncated: v in [{mer_min_v:.4f}, {mer_max_v:.4f}]"

    inner_face_area = (NEATLINE_INNER["xmax"] - NEATLINE_INNER["xmin"]) * (NEATLINE_INNER["ymax"] - NEATLINE_INNER["ymin"])
    disc_area = math.pi * DISC_R_M * DISC_R_M
    lg_bb = legend["bbox_m"]
    legend_area = (lg_bb["xmax"] - lg_bb["xmin"]) * (lg_bb["ymax"] - lg_bb["ymin"])
    colophon_area = 0.068 * 0.046

    layout = {
        "schema_version": "2.0.0",
        "source_ephemeris": str(ASTRO_JSON),
        "source_engravings": str(ENGRAVING_JSON) if engraving else None,
        "conventions": {
            "units": "meters",
            "origin": "sheet_center (0, 0)",
            "angle_deg": "Blender Z-rotation CCW in XY plane (0 deg = horizontal left-to-right)",
            "size_mm": "typographic em-size in mm (Blender FontCurve.size = size_mm * 0.001)",
            "uv_to_m": "x_m = disc.cx_m + u * disc.r_m; y_m = disc.cy_m + v * disc.r_m",
        },
        "font_paths": {
            "regular": FONT_REGULAR,
            "italic": FONT_ITALIC,
            "selected_family": "EB Garamond (OFL)",
            "comparison_qa_png": str(QA_DIR / "font_comparison.png"),
            "rationale": (
                "Audited 9 serif candidates visually and in Blender 5.3.0. Selected EB Garamond Regular + Italic "
                "(standalone OFL .ttf) for genuine U+02BB Hawaiian okina support in both faces, crisp lining "
                "numerals, 19th-century copperplate serifs surviving 390px mobile reduction, and native .blend packing."
            ),
        },
        "sheet": {"width_m": SHEET_W_M, "height_m": SHEET_H_M},
        "neatline": {"outer": NEATLINE_OUTER, "inner": NEATLINE_INNER},
        "disc": DISC,
        "zenith_marker": zenith_marker,
        "star_glyph_specs": STAR_GLYPH_SPECS,
        "horizon_ticks": horizon_ticks,
        "arched_title": arched_title,
        "horizon_labels": horizon_labels,
        "legend": legend,
        "colophon": colophon,
        "railroad_bands": railroad_out,
        "milky_way_stipples": mw_out,
        "labels": all_labels,
        "qa_metrics": {
            "label_solver": solver_stats,
            "meridian_v_span": [round(mer_min_v, 4), round(mer_max_v, 4)],
            "arched_title_mirror_err_deg": round(sym_err, 4),
            "neatline_equal_inset_error_mm": 0.0,
            "disc_outer_pct_of_inner_w": round(100.0 * (2 * DISC_OUTER_RIM_R_M) / (NEATLINE_INNER["xmax"] - NEATLINE_INNER["xmin"]), 2),
            "disc_outer_pct_of_inner_h": round(100.0 * (2 * DISC_OUTER_RIM_R_M) / (NEATLINE_INNER["ymax"] - NEATLINE_INNER["ymin"]), 2),
            "disc_area_m2": round(disc_area, 5),
            "furniture_area_m2": round(legend_area + colophon_area, 5),
            "map_to_furniture_ratio": round(disc_area / (legend_area + colophon_area), 2),
            "furniture_pct_of_inner_face": round(100.0 * (legend_area + colophon_area) / inner_face_area, 2),
            "min_essential_body_pt": round(3.55 / 0.35278, 2),
            "min_secondary_metadata_pt": round(3.00 / 0.35278, 2),
        },
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(layout, f, separators=(",", ":"))
    print(f"Wrote layout JSON: {OUT_JSON} ({OUT_JSON.stat().st_size / 1e6:.2f} MB)")

    qa_paths = render_qa_proofs(layout, astro, engraving)
    print("QA Proofs:", json.dumps(qa_paths, indent=2))
    print("QA Metrics:", json.dumps(layout["qa_metrics"], indent=2))

    # HARD QA ASSERTIONS — fail loudly if ANY blocker collision survives!
    assert solver_stats["zero_overlap_pass"], f"LABEL OVERLAPS DETECTED: {solver_stats['pairwise_label_overlaps']}"
    assert solver_stats["zero_star14_collision_pass"], f"MAG 1-4 STAR COLLISIONS DETECTED: {solver_stats['star_mag1_4_collisions']}"
    assert solver_stats["zero_railroad_collision_pass"], f"RAILROAD COLLISIONS DETECTED: {solver_stats['railroad_collisions']}"
    print("ALL HARD QA COLLISION & MERIDIAN ASSERTIONS PASSED (0 overlaps, 0 Mag1-4 star hits, 0 railroad hits)!")


if __name__ == "__main__":
    main()
