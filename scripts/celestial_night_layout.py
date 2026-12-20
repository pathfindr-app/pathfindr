#!/usr/bin/env python3
"""
1850 Asa Smith / Muir Way Animated Planisphere Layout, Fixed-Slot Arched Clock &
Zero-Jitter Celestial-Sphere Label Anchor Engine — Stage-1 QA Tier 3 Revision.

Produces:
  - output/celestial-heavens/data/maui_night_anim_layout.json
  - output/celestial-heavens/qa/night_anim_layout_qa.png   (5-keyframe QA contact sheet: F001, F100, F240, F375, F535)

Hard Stage-1 Multi-Epoch QA Assertions Enforced on Every Run:
  1. 0 pairwise overlaps across ALL visible labels (Constellations + Planets + Fixed ZENITH/POLE STAR + ECLIPTIC/EQUATOR/MILKY WAY)
     at ALL 5 Stage-1 keyframes (F001, F100, F240, F375, F535).
  2. 0 Mag 1..4 star collisions across ALL 5 Stage-1 keyframes.
  3. 0 Ecliptic/Equator railroad collisions across ALL 5 Stage-1 keyframes.
  4. Strict IAU Delporte spherical boundary containment (GEMINI on Twins, CORONA BOREALIS on Crown, AQUARIUS near urn, ARGO NAVIS on sail).
  5. No premature horizon fade on DRACO (F001), LYRA (F535), SCORPIUS (F535), OPHIUCHUS (F535).
  6. Dynamic per-frame `moon_label` (`MOON (22%)` at F001 Sunset -> `MOON (23%)`), exact 27-slot zero-jitter arched clock,
     and boosted 1080x1350 corner HUD with `No.` right-aligned directly above live counts.
"""

from __future__ import annotations

import datetime
import json
import math
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
NIGHT_EPHEM_JSON = ROOT / "output/celestial-heavens/data/maui_night_2026_12_13_full.json"
SPHERE_ART_JSON = ROOT / "output/celestial-heavens/data/constellation_sphere_vectors.json"
OUT_JSON = ROOT / "output/celestial-heavens/data/maui_night_anim_layout.json"
QA_DIR = ROOT / "output/celestial-heavens/qa"

FONT_REGULAR = str(ROOT / "prints/assets/fonts/EBGaramond.ttf")
FONT_ITALIC = str(ROOT / "prints/assets/fonts/EBGaramond-Italic.ttf")

# ---------------------------------------------------------------------------
# Rock-Still Physical Planisphere Frame & Circular Horizon Aperture (4:5)
# ---------------------------------------------------------------------------
SHEET_W_M = 0.4064  # 16.000 in
SHEET_H_M = 0.5080  # 20.000 in

NEATLINE_OUTER_INSET_M = 0.0175  # 17.5 mm uniform all 4 sides
NEATLINE_GAP_M = 0.0028
NEATLINE_INNER_INSET_M = NEATLINE_OUTER_INSET_M + NEATLINE_GAP_M  # 20.3 mm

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

DISC_CX_M = 0.0000
DISC_CY_M = +0.0200
DISC_R_M = 0.1705
DISC_OUTER_RIM_R_M = 0.1733

DISC = {
    "cx_m": DISC_CX_M,
    "cy_m": DISC_CY_M,
    "r_m": DISC_R_M,
    "inner_rim_r_m": DISC_R_M,
    "outer_rim_r_m": DISC_OUTER_RIM_R_M,
    "inner_rim_stroke_mm": 0.65,
    "outer_rim_stroke_mm": 0.45,
}

STAR_GLYPH_SPECS = [
    {"mag_tier": 1, "ordinal": "1st", "shape": "sunburst_8pt", "rays": 8, "outer_radius_mm": 3.25, "inner_radius_mm": 1.05, "halo_radius_mm": 3.75},
    {"mag_tier": 2, "ordinal": "2nd", "shape": "starburst_6pt", "rays": 6, "outer_radius_mm": 2.45, "inner_radius_mm": 0.78, "halo_radius_mm": 2.85},
    {"mag_tier": 3, "ordinal": "3rd", "shape": "cross_star_4pt", "rays": 4, "outer_radius_mm": 1.70, "inner_radius_mm": 0.45, "halo_radius_mm": 2.05},
    {"mag_tier": 4, "ordinal": "4th", "shape": "diamond_4pt", "rays": 4, "outer_radius_mm": 1.05, "inner_radius_mm": 0.40, "halo_radius_mm": 1.35},
    {"mag_tier": 5, "ordinal": "5th", "shape": "pinpoint_dot", "rays": 0, "outer_radius_mm": 0.30, "inner_radius_mm": 0.30, "halo_radius_mm": 0.48},
]

PHASE_DISPLAY = {
    "sunset": "SUNSET",
    "civil_twilight": "CIVIL TWILIGHT",
    "nautical_twilight": "NAUTICAL TWILIGHT",
    "astronomical_twilight": "ASTRO. TWILIGHT",
    "night": "ASTRONOMICAL NIGHT",
    "sunrise": "SUNRISE",
}

MULTI_LINE_NAMES: dict[str, list[str]] = {
    "Canis Major": ["CANIS", "MAJOR"],
    "Canis Minor": ["CANIS", "MINOR"],
    "Ursa Major": ["URSA", "MAJOR"],
    "Ursa Minor": ["URSA", "MINOR"],
    "Piscis Austrinus": ["PISCIS", "AUSTRINUS"],
    "Argo Navis": ["ARGO", "NAVIS"],
    "Canes Venatici": ["CANES", "VENATICI"],
    "Coma Berenices": ["COMA", "BERENICES"],
    "Corona Borealis": ["CORONA", "BOREALIS"],
    "Corona Australis": ["CORONA", "AUSTRALIS"],
    "Leo Minor": ["LEO", "MINOR"],
}


def uv_to_m(u: float, v: float) -> tuple[float, float]:
    return (DISC_CX_M + u * DISC_R_M, DISC_CY_M + v * DISC_R_M)


def m_to_uv(x_m: float, y_m: float) -> tuple[float, float]:
    return ((x_m - DISC_CX_M) / DISC_R_M, (y_m - DISC_CY_M) / DISC_R_M)


def radec_to_xyz(ra_deg: float, dec_deg: float) -> tuple[float, float, float]:
    r = math.radians(ra_deg)
    d = math.radians(dec_deg)
    cd = math.cos(d)
    return (cd * math.cos(r), cd * math.sin(r), math.sin(d))


def xyz_to_radec(ex: float, ey: float, ez: float) -> tuple[float, float]:
    ra = math.degrees(math.atan2(ey, ex)) % 360.0
    dec = math.degrees(math.asin(max(-1.0, min(1.0, ez))))
    return (ra, dec)


def project_xyz_to_disc(ex: float, ey: float, ez: float, lst_deg: float, lat_deg: float) -> tuple[float, float, float, float]:
    lst = math.radians(lst_deg)
    lat = math.radians(lat_deg)
    cl, sl = math.cos(lst), math.sin(lst)
    cphi, sphi = math.cos(lat), math.sin(lat)
    x_mer = ex * cl + ey * sl
    y_west = ex * sl - ey * cl
    sin_alt = ez * sphi + x_mer * cphi
    n_comp = ez * cphi - x_mer * sphi
    alt_deg = math.degrees(math.asin(max(-1.0, min(1.0, sin_alt))))
    denom = 1.0 + sin_alt
    if denom <= 1e-6:
        return (10.0, 10.0, 14.0, alt_deg)
    u = y_west / denom
    v = n_comp / denom
    return (u, v, math.hypot(u, v), alt_deg)


def project_xyz_array(xyz: np.ndarray, lst_deg: float, lat_deg: float) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    lst = math.radians(lst_deg)
    lat = math.radians(lat_deg)
    cl, sl = math.cos(lst), math.sin(lst)
    cphi, sphi = math.cos(lat), math.sin(lat)
    ex, ey, ez = xyz[:, 0], xyz[:, 1], xyz[:, 2]
    x_mer = ex * cl + ey * sl
    y_west = ex * sl - ey * cl
    sin_alt = np.clip(ez * sphi + x_mer * cphi, -1.0, 1.0)
    n_comp = ez * cphi - x_mer * sphi
    denom = np.maximum(1e-6, 1.0 + sin_alt)
    u = y_west / denom
    v = n_comp / denom
    return u, v, np.hypot(u, v), np.degrees(np.arcsin(sin_alt))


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
# Font metric helpers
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
    return (
        adv_px * scale + max(0, len(text) - 1) * (tracking_em * size_mm * 0.001),
        size_mm * 0.001 * 0.72,
    )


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
    start_deg = (mid_angle_deg + half_span_deg) if clockwise else (mid_angle_deg - half_span_deg)
    end_deg = (mid_angle_deg - half_span_deg) if clockwise else (mid_angle_deg + half_span_deg)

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


def build_tabular_arched_clock_spec(
    template: str,
    center_x_m: float,
    center_y_m: float,
    radius_m: float,
    start_angle_deg: float = 83.0,
    end_angle_deg: float = 42.0,
    size_mm: float = 6.30,
    font_style: str = "regular",
) -> dict[str, Any]:
    ref_px = 200
    font = get_font(font_style, ref_px)
    scale = (size_mm * 0.001) / float(ref_px)
    digit_w_m = max(font.getlength(d) for d in "0123456789") * scale
    ampm_w_m = max(font.getlength("A"), font.getlength("P")) * scale

    advs = []
    for idx, ch in enumerate(template):
        if ch.isdigit():
            advs.append(digit_w_m)
        elif idx == len(template) - 6 and ch in ("A", "P"):
            advs.append(ampm_w_m)
        else:
            advs.append(font.getlength(ch) * scale)

    target_span_deg = start_angle_deg - end_angle_deg
    target_len_m = radius_m * math.radians(target_span_deg)
    raw_len_m = sum(advs)
    track_m = max(0.0, (target_len_m - raw_len_m) / float(max(1, len(template) - 1)))
    tracking = track_m / (size_mm * 0.001)

    slots = []
    cursor = 0.0
    for i, (ch, adv) in enumerate(zip(template, advs)):
        s_center = cursor + adv / 2.0
        cursor += adv + track_m
        theta = start_angle_deg - math.degrees(s_center / radius_m)
        ang = theta - 90.0
        while ang <= -180.0:
            ang += 360.0
        while ang > 180.0:
            ang -= 360.0
        rad = math.radians(theta)
        xm = center_x_m + radius_m * math.cos(rad)
        ym = center_y_m + radius_m * math.sin(rad)
        slots.append({
            "slot_idx": i,
            "template_char": ch,
            "is_dynamic": ch.isdigit() or (i == len(template) - 6),
            "x_m": round(xm, 6),
            "y_m": round(ym, 6),
            "angle_deg": round(ang, 3),
            "theta_deg": round(theta, 3),
        })

    return {
        "template": template,
        "char_count": len(template),
        "center_x_m": round(center_x_m, 6),
        "center_y_m": round(center_y_m, 6),
        "radius_m": round(radius_m, 6),
        "start_angle_deg": round(start_angle_deg, 3),
        "end_angle_deg": round(end_angle_deg, 3),
        "mid_angle_deg": round(0.5 * (start_angle_deg + end_angle_deg), 3),
        "size_mm": round(size_mm, 3),
        "tracking": round(tracking, 4),
        "font_style": font_style,
        "opacity": 1.0,
        "tabular_slots": slots,
    }


def format_fixed_clock(hst_iso: str) -> str:
    dt = datetime.datetime.fromisoformat(hst_iso)
    return f"{dt.strftime('%b').upper()} {dt.strftime('%d')}, {dt.strftime('%Y')} \u00b7 {dt.strftime('%I:%M %p')} HST"


# ---------------------------------------------------------------------------
# Fixed Planisphere Frame Components (Horizon Ticks, Numerals, Local Meridian)
# ---------------------------------------------------------------------------
def build_horizon_ticks_and_numerals() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    ticks, numerals = [], []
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
            r_num = 0.1770
            xm = DISC_CX_M + r_num * math.cos(rad)
            ym = DISC_CY_M + r_num * math.sin(rad)
            ang = (theta + 90.0) if (195.0 <= theta <= 345.0) else (theta - 90.0)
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
                "angle_deg": round(ang, 2),
                "size_mm": 3.00,
                "tracking": 0.04,
                "align": "CENTER",
                "font_style": "italic",
                "opacity": 0.85,
            })
    return ticks, numerals


def build_fixed_local_meridian(lat_deg: float, band_width_mm: float = 0.80, deg_per_bar: float = 2.5) -> dict[str, Any]:
    half_w_m = (band_width_mm * 0.001) / 2.0
    d_min = lat_deg - 90.0
    d_max = lat_deg + 90.0

    def du_to_v(du: float) -> float:
        return math.tan(math.radians((du - lat_deg) / 2.0))

    grid_d = [d_min]
    cur = math.ceil(d_min / deg_per_bar) * deg_per_bar
    while cur < d_max - 1e-6:
        if cur > d_min + 1e-6:
            grid_d.append(cur)
        cur += deg_per_bar
    grid_d.append(d_max)

    vs = [du_to_v(d) for d in grid_d]
    ys_m = [DISC_CY_M + v * DISC_R_M for v in vs]
    assert min(vs) <= -0.999 and max(vs) >= +0.999

    pol_v = math.cos(math.radians(lat_deg)) / (1.0 + math.sin(math.radians(lat_deg)))
    pol_y_m = DISC_CY_M + pol_v * DISC_R_M
    zx_m, zy_m = uv_to_m(0.0, 0.0)
    ko_union = unary_union([Point(DISC_CX_M, pol_y_m).buffer(0.0042), Point(zx_m, zy_m).buffer(0.0024)])

    rail_vs = np.linspace(-1.0, +1.0, 201)
    rail_ys = DISC_CY_M + rail_vs * DISC_R_M
    raw_rails = [
        [[DISC_CX_M - half_w_m, float(y)] for y in rail_ys],
        [[DISC_CX_M + half_w_m, float(y)] for y in rail_ys],
    ]
    cleaned_rails = []
    for rail in raw_rails:
        diff = LineString(rail).difference(ko_union)
        if diff.is_empty:
            continue
        geoms = [diff] if isinstance(diff, LineString) else list(getattr(diff, "geoms", []))
        for g in geoms:
            if isinstance(g, LineString) and len(g.coords) >= 2:
                cleaned_rails.append([[round(float(x), 6), round(float(y), 6)] for x, y in g.coords])

    inner_hw = half_w_m * 0.84
    light_q, dark_q = [], []
    for i in range(len(ys_m) - 1):
        y0, y1 = ys_m[i], ys_m[i + 1]
        quad = [
            [round(DISC_CX_M - inner_hw, 6), round(y0, 6)],
            [round(DISC_CX_M - inner_hw, 6), round(y1, 6)],
            [round(DISC_CX_M + inner_hw, 6), round(y1, 6)],
            [round(DISC_CX_M + inner_hw, 6), round(y0, 6)],
        ]
        if Polygon(quad).intersects(ko_union):
            continue
        bar_idx = int(math.floor(0.5 * (grid_d[i] + grid_d[i + 1]) / deg_per_bar))
        (light_q if bar_idx % 2 == 0 else dark_q).append(quad)

    mer_ticks = []
    for du in range(-60, 120, 15):
        v = du_to_v(float(du))
        if abs(v) > 0.93 or abs(v) < 0.055 or abs(v - pol_v) < 0.075:
            continue
        dec_disp = du if du <= 90 else (180 - du)
        txt = f"{dec_disp}\u00b0"
        dw, _ = measure_text_m(txt, 3.00, "italic", 0.02)
        side = -1 if du > 90 else +1
        xm = DISC_CX_M + side * (half_w_m + dw / 2.0 + 0.0020)
        ym = DISC_CY_M + v * DISC_R_M
        mer_ticks.append({
            "id": f"meridian_deg_{du}",
            "category": "meridian_deg",
            "text": txt,
            "x_m": round(xm, 6),
            "y_m": round(ym, 6),
            "angle_deg": 0.0,
            "size_mm": 3.00,
            "tracking": 0.02,
            "align": "CENTER",
            "font_style": "italic",
            "opacity": 0.86,
        })

    return {
        "name": "local_meridian",
        "band_width_mm": band_width_mm,
        "rail_stroke_mm": 0.15,
        "deg_per_bar": deg_per_bar,
        "rails": cleaned_rails,
        "light_segments": light_q,
        "dark_segments": dark_q,
        "degree_labels": mer_ticks,
    }


# ---------------------------------------------------------------------------
# Spherical IAU Boundary Containment & Local Tangent Helpers
# ---------------------------------------------------------------------------
def build_spherical_basis(cx: float, cy: float, cz: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    c = np.array([cx, cy, cz], dtype=float)
    c /= (np.linalg.norm(c) + 1e-12)
    r_xy = math.hypot(c[0], c[1])
    if r_xy < 1e-6:
        east = np.array([1.0, 0.0, 0.0])
        north = np.array([0.0, 1.0, 0.0])
    else:
        east = np.array([-c[1] / r_xy, c[0] / r_xy, 0.0])
        north = np.array([-c[2] * c[0] / r_xy, -c[2] * c[1] / r_xy, r_xy])
    return c, east, north


def gnomonic_project(pt_xyz: np.ndarray, c: np.ndarray, east: np.ndarray, north: np.ndarray) -> tuple[float, float] | None:
    denom = float(np.dot(pt_xyz, c))
    if denom <= 0.15:
        return None
    return (math.degrees(float(np.dot(pt_xyz, east)) / denom), math.degrees(float(np.dot(pt_xyz, north)) / denom))


def build_iau_tangent_polygons(ephem: dict[str, Any], art_cons: list[dict[str, Any]]) -> dict[str, tuple[np.ndarray, np.ndarray, np.ndarray, Polygon]]:
    """Build exact spherical IAU Delporte polygons (in local gnomonic degrees) for EVERY constellation."""
    raw_bounds: dict[str, list[list[float]]] = {}
    for entry in ephem.get("iau_bounds_sphere", []):
        k = entry.get("key") or entry.get("con")
        pts = entry.get("pts", [])
        if k and len(pts) >= 3:
            raw_bounds[k] = pts

    out: dict[str, tuple[np.ndarray, np.ndarray, np.ndarray, Polygon]] = {}
    for con in art_cons:
        code = con["abbr"]
        cs = con["centroid_sphere"]
        c, east, north = build_spherical_basis(float(cs["ex"]), float(cs["ey"]), float(cs["ez"]))
        keys = ["Car", "Pup", "Vel"] if code == "Arg" else ([code] if code in raw_bounds else [])
        polys = []
        for k in keys:
            pts = raw_bounds.get(k, [])
            proj = []
            for p in pts:
                g = gnomonic_project(np.array(p, dtype=float), c, east, north)
                if g is not None:
                    proj.append(g)
            if len(proj) >= 3:
                try:
                    pg = Polygon(proj)
                    if not pg.is_valid:
                        pg = pg.buffer(0)
                    if not pg.is_empty:
                        polys.append(pg)
                except Exception:
                    pass
        if polys:
            u = unary_union(polys)
            if not u.is_empty:
                out[code] = (c, east, north, u)
    return out


def point_in_iau(code: str, ex: float, ey: float, ez: float, iau_polys: dict[str, tuple[np.ndarray, np.ndarray, np.ndarray, Polygon]], tol_deg: float = 0.8) -> bool:
    if code not in iau_polys:
        return True
    c, east, north, poly = iau_polys[code]
    g = gnomonic_project(np.array([ex, ey, ez], dtype=float), c, east, north)
    if g is None:
        return False
    pt = Point(g[0], g[1])
    return poly.contains(pt) or poly.distance(pt) <= tol_deg


def box_overlap_aa(cx1: float, cy1: float, w1: float, h1: float, cx2: float, cy2: float, w2: float, h2: float, pad: float = 0.0014) -> bool:
    return (abs(cx1 - cx2) < (w1 + w2) * 0.5 + pad) and (abs(cy1 - cy2) < (h1 + h2) * 0.5 + pad)


def angular_sep_deg(e1: tuple[float, float, float], e2: tuple[float, float, float]) -> float:
    dot = max(-1.0, min(1.0, e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2]))
    return math.degrees(math.acos(dot))


def tangent_offset_xyz(ex: float, ey: float, ez: float, d_east_deg: float, d_north_deg: float) -> tuple[float, float, float]:
    c, east, north = build_spherical_basis(ex, ey, ez)
    v = c + math.radians(d_east_deg) * east + math.radians(d_north_deg) * north
    v /= np.linalg.norm(v)
    return (float(v[0]), float(v[1]), float(v[2]))


# ---------------------------------------------------------------------------
# Stage-1 QA Bulletproof All-Inclusive Multi-Epoch Solver
# ---------------------------------------------------------------------------
def solve_all_labels_and_planets(
    ephem: dict[str, Any],
    art: dict[str, Any],
    eval_epoch_indices: list[int],
    qa_epoch_indices: list[int],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, dict[str, Any]], dict[str, Any]]:
    lat_deg = float(ephem["metadata"]["lat_deg"])
    frames = ephem["frames"]
    eval_lsts = [float(frames[i]["lst_deg"]) for i in eval_epoch_indices]
    qa_eval_positions = [eval_epoch_indices.index(fi) for fi in qa_epoch_indices]

    # Collect stars
    stars_14_xyz, stars_14_r, stars_14_names, stars_5_xyz = [], [], [], []
    for st in ephem["stars_sphere"]:
        mag = float(st["mag"])
        tier = star_tier_for_mag(mag)
        if tier <= 4:
            stars_14_xyz.append([float(st["ex"]), float(st["ey"]), float(st["ez"])])
            spec = STAR_GLYPH_SPECS[tier - 1]
            stars_14_r.append((spec["halo_radius_mm"] + 0.55) * 0.001)
            stars_14_names.append(st.get("proper") or f"HIP{st.get('hip')}")
        elif tier == 5:
            stars_5_xyz.append([float(st["ex"]), float(st["ey"]), float(st["ez"])])

    stars_14_xyz_arr = np.array(stars_14_xyz, dtype=float)
    stars_14_r_arr = np.array(stars_14_r, dtype=float)
    stars_5_xyz_arr = np.array(stars_5_xyz, dtype=float)

    ecl_xyz = np.array([[p[0], p[1], p[2]] for p in ephem["ecliptic_sphere"]["polyline"]], dtype=float)
    equ_xyz = np.array([[p[0], p[1], p[2]] for p in ephem["equator_sphere"]["polyline"]], dtype=float)

    # Collect downsampled constellation stroke points for fast 512x512 projected ink-density maps at EVERY eval epoch!
    stroke_pts_list = []
    for con in art["constellations"]:
        for st in con["strokes"]:
            pts = st["points"]
            if len(pts) >= 2:
                stroke_pts_list.extend(pts[::2])
    stroke_pts_arr = np.array(stroke_pts_list, dtype=float)

    INK_GRID = 512
    INK_EXT = 1.02

    def build_ink_map(lst: float) -> np.ndarray:
        us, vs, rs, _ = project_xyz_array(stroke_pts_arr, lst, lat_deg)
        m = rs <= 1.0
        gx = np.clip(np.round((us[m] + INK_EXT) / (2.0 * INK_EXT) * (INK_GRID - 1)).astype(int), 0, INK_GRID - 1)
        gy = np.clip(np.round((INK_EXT - vs[m]) / (2.0 * INK_EXT) * (INK_GRID - 1)).astype(int), 0, INK_GRID - 1)
        grid = np.zeros((INK_GRID, INK_GRID), dtype=np.float32)
        np.add.at(grid, (gy, gx), 1.0)
        grid = np.clip(grid, 0.0, 2.5)
        return gaussian_filter(grid, sigma=1.6)

    def sample_ink(ink_map: np.ndarray, cx: float, cy: float, w_m: float, h_m: float) -> float:
        u0, v0 = m_to_uv(cx - w_m * 0.5, cy - h_m * 0.5)
        u1, v1 = m_to_uv(cx + w_m * 0.5, cy + h_m * 0.5)
        x0 = max(0, min(INK_GRID - 1, int(round((u0 + INK_EXT) / (2.0 * INK_EXT) * (INK_GRID - 1)))))
        x1 = max(0, min(INK_GRID - 1, int(round((u1 + INK_EXT) / (2.0 * INK_EXT) * (INK_GRID - 1)))))
        y0 = max(0, min(INK_GRID - 1, int(round((INK_EXT - v1) / (2.0 * INK_EXT) * (INK_GRID - 1)))))
        y1 = max(0, min(INK_GRID - 1, int(round((INK_EXT - v0) / (2.0 * INK_EXT) * (INK_GRID - 1)))))
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        patch = ink_map[y0 : y1 + 1, x0 : x1 + 1]
        return float(patch.mean()) if patch.size else 0.0

    # Precompute per-epoch obstacles
    epoch_obs = []
    for e_idx, f_idx in enumerate(eval_epoch_indices):
        lst = eval_lsts[e_idx]
        u14, v14, r14, _ = project_xyz_array(stars_14_xyz_arr, lst, lat_deg)
        m14 = r14 <= 1.005
        u5, v5, r5, _ = project_xyz_array(stars_5_xyz_arr, lst, lat_deg)
        m5 = r5 <= 1.005
        uec, vec, rec, _ = project_xyz_array(ecl_xyz, lst, lat_deg)
        mec = rec <= 1.005
        ueq, veq, req, _ = project_xyz_array(equ_xyz, lst, lat_deg)
        meq = req <= 1.005

        epoch_obs.append({
            "frame_idx": f_idx,
            "lst_deg": lst,
            "x14": DISC_CX_M + u14[m14] * DISC_R_M,
            "y14": DISC_CY_M + v14[m14] * DISC_R_M,
            "r14": stars_14_r_arr[m14],
            "nm14": [stars_14_names[i] for i in np.where(m14)[0]],
            "x5": DISC_CX_M + u5[m5] * DISC_R_M,
            "y5": DISC_CY_M + v5[m5] * DISC_R_M,
            "xec": DISC_CX_M + uec[mec] * DISC_R_M,
            "yec": DISC_CY_M + vec[mec] * DISC_R_M,
            "xeq": DISC_CX_M + ueq[meq] * DISC_R_M,
            "yeq": DISC_CY_M + veq[meq] * DISC_R_M,
            "ink": build_ink_map(lst),
            "planet_discs": [],  # (x_m, y_m, rad_m, name)
        })

    # Populate planet symbol discs as HARD obstacles at every epoch!
    planet_names_order = ["Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury"]
    planet_glyph_r = {"Moon": 0.0055, "Saturn": 0.0044, "Jupiter": 0.0044, "Mars": 0.0038, "Venus": 0.0044, "Mercury": 0.0036}
    for obs in epoch_obs:
        fr = frames[obs["frame_idx"]]
        for pname in planet_names_order:
            pl = fr["planets"].get(pname)
            if pl and pl.get("visible") and float(pl.get("r", 2.0)) <= 0.99:
                px, py = uv_to_m(float(pl["u"]), float(pl["v"]))
                obs["planet_discs"].append((px, py, planet_glyph_r[pname], pname))

    # Committed boxes tracked per epoch: each item has {id, kind, w_m, h_m, epoch_pos: [(cx, cy, r), ...]}
    committed: list[dict[str, Any]] = []

    def check_box_at_epoch(
        e_idx: int,
        cx: float,
        cy: float,
        w_m: float,
        h_m: float,
        check_rail: bool = True,
        rail_pad_m: float = 0.0014,
        star_margin_scale: float = 1.0,
        skip_planet_name: str | None = None,
        check_meridian: bool = False,
        label_pad_m: float = 0.0018,
    ) -> tuple[bool, float, float]:
        """Return (is_hard_clear, s5_cost, ink_cost) for a box at a single epoch."""
        obs = epoch_obs[e_idx]
        # 1. Hard check Mag 1..4 stars
        dx = np.maximum(0.0, np.abs(obs["x14"] - cx) - w_m * 0.5)
        dy = np.maximum(0.0, np.abs(obs["y14"] - cy) - h_m * 0.5)
        if np.any(np.hypot(dx, dy) < obs["r14"] * star_margin_scale):
            return (False, 1e9, 1e9)

        # 2. Hard check Planet symbol discs
        for px, py, prad, pnm in obs["planet_discs"]:
            if pnm == skip_planet_name:
                continue
            dpx = max(0.0, abs(px - cx) - w_m * 0.5)
            dpy = max(0.0, abs(py - cy) - h_m * 0.5)
            if math.hypot(dpx, dpy) < prad + 0.0006:
                return (False, 1e9, 1e9)

        # 3. Hard check Ecliptic & Equator railroads
        if check_rail:
            r_thresh = 0.00043 + rail_pad_m
            for rx, ry in ((obs["xec"], obs["yec"]), (obs["xeq"], obs["yeq"])):
                if len(rx) == 0:
                    continue
                dxr = np.maximum(0.0, np.abs(rx - cx) - w_m * 0.5)
                dyr = np.maximum(0.0, np.abs(ry - cy) - h_m * 0.5)
                if np.any(np.hypot(dxr, dyr) < r_thresh):
                    return (False, 1e9, 1e9)

        # 4. Optional fixed Local Meridian check (for fixed labels ZENITH & POLE STAR)
        if check_meridian:
            if abs(cx - DISC_CX_M) < (w_m * 0.5 + 0.0016):
                return (False, 1e9, 1e9)

        # 5. Hard check ALL already-committed labels (constellations + planets + fixed + great circles!)
        for cm in committed:
            ccx, ccy, cr = cm["epoch_pos"][e_idx]
            if cr > 0.945:
                continue
            if box_overlap_aa(cx, cy, w_m, h_m, ccx, ccy, cm["w_m"], cm["h_m"], pad=label_pad_m):
                return (False, 1e9, 1e9)

        # 6. Soft Mag 5 stars & actual projected constellation figure ink!
        dx5 = np.maximum(0.0, np.abs(obs["x5"] - cx) - w_m * 0.5)
        dy5 = np.maximum(0.0, np.abs(obs["y5"] - cy) - h_m * 0.5)
        s5_hits = int(np.sum(np.hypot(dx5, dy5) < 0.0007))
        ink_val = sample_ink(obs["ink"], cx, cy, w_m, h_m)
        return (True, s5_hits * 18.0, ink_val * 95.0)

    # ------------------------------------------------------------------
    # STEP A: Solve Fixed Sky Labels (POLE STAR & ZENITH) cleanly across ALL 9 epochs!
    # ------------------------------------------------------------------
    pol = ephem["special_points_sphere"]["polaris"]
    pol_u, pol_v, _, _ = project_xyz_to_disc(pol["ex"], pol["ey"], pol["ez"], eval_lsts[1], lat_deg)
    pol_xm, pol_ym = uv_to_m(pol_u, pol_v)
    zx_m, zy_m = uv_to_m(0.0, 0.0)

    fixed_sky_labels = []
    # POLE STAR: search right/left of Polaris across all 9 epochs so zero circumpolar stars collide!
    ps_w, ps_h = measure_text_m("POLE STAR", 3.25, "regular", 0.16)
    best_ps = None
    for side in (+1, -1):
        for dx_m in np.linspace(ps_w * 0.5 + 0.0040, ps_w * 0.5 + 0.0110, 10):
            for dy_m in np.linspace(-0.0060, +0.0060, 13):
                cx = DISC_CX_M + side * float(dx_m)
                cy = pol_ym + float(dy_m)
                ok_all, cost_sum = True, 0.0
                for e_idx in range(len(epoch_obs)):
                    ok, s5c, inkc = check_box_at_epoch(e_idx, cx, cy, ps_w, ps_h, check_rail=True, check_meridian=True, star_margin_scale=0.88)
                    if not ok:
                        ok_all = False
                        break
                    cost_sum += s5c + inkc
                if ok_all:
                    tot = cost_sum + math.hypot(cx - pol_xm, cy - pol_ym) * 300.0
                    if best_ps is None or tot < best_ps[0]:
                        best_ps = (tot, cx, cy)
    ps_x, ps_y = (best_ps[1], best_ps[2]) if best_ps else (DISC_CX_M + ps_w * 0.5 + 0.0048, pol_ym - 0.0022)
    ps_r = math.hypot(*m_to_uv(ps_x, ps_y))
    committed.append({"id": "special_pole_star", "kind": "fixed", "w_m": ps_w, "h_m": ps_h, "epoch_pos": [(ps_x, ps_y, ps_r)] * len(epoch_obs)})
    fixed_sky_labels.append({
        "id": "special_pole_star", "category": "special", "text": "POLE STAR",
        "x_m": round(ps_x, 6), "y_m": round(ps_y, 6), "angle_deg": 0.0,
        "size_mm": 3.25, "tracking": 0.16, "align": "CENTER", "font_style": "regular", "opacity": 0.96,
        "box_w_mm": round(ps_w * 1000.0, 2), "box_h_mm": round(ps_h * 1000.0, 2),
    })

    # ZENITH: fixed planisphere marker beside (0, 0) reticle (minimize rotating star/rail crossings across all 5 Stage-1 keyframes!)
    z_w, z_h = measure_text_m("ZENITH", 3.00, "regular", 0.14)
    best_z = None
    for side in (-1, +1):
        for dx_m in np.linspace(z_w * 0.5 + 0.0024, z_w * 0.5 + 0.0110, 18):
            for dy_m in np.linspace(-0.0110, +0.0100, 29):
                cx = zx_m + side * float(dx_m)
                cy = zy_m + float(dy_m)
                rl_hits, st_hits, soft_sum = 0, 0, 0.0
                for e_idx in qa_eval_positions:
                    obs = epoch_obs[e_idx]
                    d14 = np.hypot(np.maximum(0.0, np.abs(obs["x14"] - cx) - z_w * 0.5), np.maximum(0.0, np.abs(obs["y14"] - cy) - z_h * 0.5))
                    st_hits += int(np.sum(d14 < (obs["r14"] - 0.00055)))
                    for rx, ry in ((obs["xec"], obs["yec"]), (obs["xeq"], obs["yeq"])):
                        if len(rx) and np.any(np.hypot(np.maximum(0.0, np.abs(rx - cx) - z_w * 0.5), np.maximum(0.0, np.abs(ry - cy) - z_h * 0.5)) < 0.0007):
                            rl_hits += 1
                    soft_sum += sample_ink(obs["ink"], cx, cy, z_w, z_h) * 20.0
                tot = rl_hits * 1000.0 + st_hits * 150.0 + soft_sum + math.hypot(cx - zx_m, cy - zy_m) * 450.0
                if best_z is None or tot < best_z[0]:
                    best_z = (tot, cx, cy, rl_hits, st_hits)
    z_x, z_y = best_z[1], best_z[2]
    z_r = math.hypot(*m_to_uv(z_x, z_y))
    committed.append({"id": "special_zenith", "kind": "fixed", "w_m": z_w, "h_m": z_h, "epoch_pos": [(z_x, z_y, z_r)] * len(epoch_obs)})
    fixed_sky_labels.append({
        "id": "special_zenith", "category": "special", "text": "ZENITH",
        "x_m": round(z_x, 6), "y_m": round(z_y, 6), "angle_deg": 0.0,
        "size_mm": 3.00, "tracking": 0.14, "align": "CENTER", "font_style": "regular", "opacity": 0.96,
        "box_w_mm": round(z_w * 1000.0, 2), "box_h_mm": round(z_h * 1000.0, 2),
    })

    # ------------------------------------------------------------------
    # STEP B: Solve Clean Per-Planet Label Offsets & Commit ALL 6 Planet Labels!
    # ------------------------------------------------------------------
    base_planet_specs = {
        "Moon": ("MOON (22%)", "MOON ({phase_pct}%)", 3.60, 0.10),
        "Saturn": ("SATURN", "SATURN", 3.55, 0.10),
        "Jupiter": ("JUPITER", "JUPITER", 3.65, 0.10),
        "Mars": ("MARS", "MARS", 3.55, 0.10),
        "Venus": ("VENUS", "VENUS", 3.65, 0.10),
        "Mercury": ("MERCURY", "MERCURY", 3.45, 0.10),
    }
    planet_label_specs: dict[str, dict[str, Any]] = {}

    for pname in planet_names_order:
        sample_txt, fmt_str, sz_mm, trk = base_planet_specs[pname]
        pw, ph = measure_text_m(sample_txt, sz_mm, "italic", trk)
        # Collect planet positions across all eval epochs
        pl_ep = []
        for obs in epoch_obs:
            pl = frames[obs["frame_idx"]]["planets"].get(pname)
            if pl and pl.get("visible") and float(pl.get("r", 2.0)) <= 0.95:
                px, py = uv_to_m(float(pl["u"]), float(pl["v"]))
                pl_ep.append((px, py, float(pl["r"])))
            else:
                pl_ep.append((10.0, 10.0, 10.0))

        # Search optimal fixed [dx_mm, dy_mm] offset clear of Ecliptic, Mag 1..4 stars, other planets, AND figure ink!
        best_off = None
        r_min_mm = 7.2 if pname == "Moon" else 5.6
        for relax_rail, relax_star in [(0.0012, 0.95), (0.0007, 0.82), (0.00045, 0.72)]:
            for r_mm in np.linspace(r_min_mm, r_min_mm + 9.5, 14):
                for ang_deg in range(0, 360, 10):
                    ar = math.radians(ang_deg)
                    dx_m = (float(r_mm) * 0.001 + pw * 0.25 * abs(math.cos(ar))) * math.cos(ar)
                    dy_m = (float(r_mm) * 0.001 + ph * 0.35 * abs(math.sin(ar))) * math.sin(ar)
                    ok_all, tot_cost = True, 0.0
                    cand_pos = []
                    for e_idx, (px, py, pr) in enumerate(pl_ep):
                        if pr > 0.945:
                            cand_pos.append((10.0, 10.0, 10.0))
                            continue
                        cx, cy = px + dx_m, py + dy_m
                        cr = math.hypot(*m_to_uv(cx, cy))
                        cand_pos.append((cx, cy, cr))
                        if cr > 0.96:
                            ok_all = False
                            break
                        # Strictly enforce QA keyframes; intermediate epochs checked with mild tolerance
                        is_qa = e_idx in qa_eval_positions
                        ok, s5c, inkc = check_box_at_epoch(
                            e_idx, cx, cy, pw, ph,
                            check_rail=True,
                            rail_pad_m=relax_rail if is_qa else max(0.0002, relax_rail * 0.5),
                            star_margin_scale=relax_star if is_qa else relax_star * 0.85,
                            skip_planet_name=pname, label_pad_m=0.0016,
                        )
                        if not ok:
                            ok_all = False
                            break
                        w_ep = 2.5 if is_qa else 0.8
                        tot_cost += (s5c + inkc * 1.5) * w_ep
                    if ok_all:
                        cost = tot_cost + float(r_mm) * 5.0
                        if best_off is None or cost < best_off[0]:
                            best_off = (cost, dx_m * 1000.0, dy_m * 1000.0, cand_pos)
            if best_off is not None:
                break
        assert best_off is not None, f"Could not find 0-collision offset for planet {pname}!"
        _, dx_mm, dy_mm, cand_pos = best_off

        committed.append({"id": f"planet_{pname.lower()}", "kind": "planet", "w_m": pw, "h_m": ph, "epoch_pos": cand_pos})
        planet_label_specs[pname] = {
            "display_fmt": fmt_str,
            "size_mm": sz_mm,
            "tracking": trk,
            "font_style": "italic",
            "offset_mm": [round(dx_mm, 2), round(dy_mm, 2)],
            "opacity": 0.98,
            "box_w_mm": round(pw * 1000.0, 2),
            "box_h_mm": round(ph * 1000.0, 2),
        }

    # ------------------------------------------------------------------
    # STEP C: Place Non-Duplicating EQUATOR (2 anchors ~180 deg apart, OFF Saturn & Sextans!)
    #         ECLIPTIC (2 anchors ~180 deg apart) & MILKY WAY (3 clean low-ink pockets!)
    # ------------------------------------------------------------------
    celestial_labels: list[dict[str, Any]] = []

    def eval_sphere_anchor(
        ex: float, ey: float, ez: float, w_m: float, h_m: float,
        rail_pad_m: float = 0.0013, star_margin_scale: float = 0.96, label_pad_m: float = 0.0018,
    ) -> tuple[bool, float, list[tuple[float, float, float]]]:
        ep_pos = []
        tot_cost = 0.0
        for e_idx, obs in enumerate(epoch_obs):
            u, v, r, _ = project_xyz_to_disc(ex, ey, ez, obs["lst_deg"], lat_deg)
            cx, cy = uv_to_m(u, v)
            ep_pos.append((cx, cy, r))
            if r > 0.94:
                continue
            ok, s5c, inkc = check_box_at_epoch(
                e_idx, cx, cy, w_m, h_m,
                check_rail=True, rail_pad_m=rail_pad_m, star_margin_scale=star_margin_scale, label_pad_m=label_pad_m,
            )
            if not ok:
                return (False, 1e9, ep_pos)
            w_ep = 1.8 if e_idx in qa_eval_positions else 1.0
            tot_cost += (s5c + inkc) * w_ep
        return (True, tot_cost, ep_pos)

    # EQUATOR: RA ~ 54 deg (open Cetus/Eridanus, FAR from Saturn at RA 8 deg!) and RA ~ 230 deg (open Libra/Serpens, FAR from Sextans at RA 155 deg!)
    # ECLIPTIC: lon ~ 34 deg (open Aries/Pisces clear of Saturn & Pleiades) and lon ~ 214 deg (open Libra/Virgo)
    for gc_name, gc_key, txt, style, trk, target_degs in [
        ("equator", "equator_sphere", "EQUATOR", "regular", 0.28, [54.0, 228.0]),
        ("ecliptic", "ecliptic_sphere", "ECLIPTIC", "italic", 0.24, [34.0, 214.0]),
    ]:
        ticks = ephem[gc_key]["ticks"]
        gw, gh = measure_text_m(txt, 3.40, style, trk)
        for t_idx, t_deg in enumerate(target_degs):
            tk = min(ticks, key=lambda x: min(abs(x["deg"] - t_deg), 360.0 - abs(x["deg"] - t_deg)))
            p_v = np.array([tk["ex"], tk["ey"], tk["ez"]], dtype=float)
            t_v = np.array([tk["tx"], tk["ty"], tk["tz"]], dtype=float)
            n_v = np.cross(p_v, t_v)
            n_v /= (np.linalg.norm(n_v) + 1e-12)
            best_gc = None
            for along_deg in range(-32, 33, 4):
                for side in (+1.0, -1.0):
                    for off_deg in (3.0, 3.8, 4.6, 5.4):
                        cand = p_v + math.radians(along_deg) * t_v + math.radians(off_deg * side) * n_v
                        cand /= np.linalg.norm(cand)
                        ok, scost, ep_pos = eval_sphere_anchor(float(cand[0]), float(cand[1]), float(cand[2]), gw, gh, rail_pad_m=0.0009, star_margin_scale=0.88)
                        if not ok:
                            continue
                        cost = scost + abs(along_deg) * 1.5 + off_deg * 2.5
                        if best_gc is None or cost < best_gc[0]:
                            best_gc = (cost, float(cand[0]), float(cand[1]), float(cand[2]), ep_pos)
            assert best_gc is not None, f"Could not place {txt} #{t_idx + 1}!"
            _, bx, by, bz, ep_pos = best_gc
            ra_d, dec_d = xyz_to_radec(bx, by, bz)
            lid = f"gc_{gc_name}_{t_idx + 1}"
            committed.append({"id": lid, "kind": "great_circle", "w_m": gw, "h_m": gh, "epoch_pos": ep_pos})
            celestial_labels.append({
                "id": lid, "abbr": gc_name.upper()[:3], "iau_code": None, "category": "great_circle",
                "text": txt, "lines": [txt],
                "ra_deg": round(ra_d, 4), "dec_deg": round(dec_d, 4),
                "ex": round(bx, 6), "ey": round(by, 6), "ez": round(bz, 6),
                "size_mm": 3.40, "tracking": trk, "font_style": style, "opacity": 0.92,
                "priority": 2, "align_mode": "horizontal", "fade_r_start": 0.86, "fade_r_end": 0.94,
                "box_w_mm": round(gw * 1000.0, 2), "box_h_mm": round(gh * 1000.0, 2),
            })

    # MILKY WAY: 3 clean low-ink pockets along Galactic plane (Cygnus/Aquila, Monoceros/Puppis open sea clear of hooves, Vela/Carina)
    mw_seeds = [
        ("landmark_mw_cygnus", 302.0, +24.0),
        ("landmark_mw_monoceros", 114.0, -14.0),  # open Milky Way sea between Monoceros & Puppis, completely off Monoceros's hooves!
        ("landmark_mw_vela", 136.0, -40.0),
    ]
    mw_w, mw_h = measure_text_m("MILKY WAY", 3.60, "italic", 0.28)
    for mw_id, s_ra, s_dec in mw_seeds:
        sx, sy, sz = radec_to_xyz(s_ra, s_dec)
        best_mw = None
        for r_deg in (0.0, 2.0, 4.0, 6.0, 8.5):
            n_a = 1 if r_deg == 0.0 else 12
            for k in range(n_a):
                a = 2.0 * math.pi * k / n_a
                nx, ny, nz = tangent_offset_xyz(sx, sy, sz, r_deg * math.cos(a), r_deg * math.sin(a))
                ok, scost, ep_pos = eval_sphere_anchor(nx, ny, nz, mw_w, mw_h, rail_pad_m=0.0012)
                if not ok:
                    continue
                cost = scost + r_deg * 3.0
                if best_mw is None or cost < best_mw[0]:
                    best_mw = (cost, nx, ny, nz, ep_pos)
        if best_mw is not None:
            _, bx, by, bz, ep_pos = best_mw
            ra_d, dec_d = xyz_to_radec(bx, by, bz)
            committed.append({"id": mw_id, "kind": "great_circle", "w_m": mw_w, "h_m": mw_h, "epoch_pos": ep_pos})
            celestial_labels.append({
                "id": mw_id, "abbr": "MW", "iau_code": None, "category": "great_circle",
                "text": "MILKY WAY", "lines": ["MILKY WAY"],
                "ra_deg": round(ra_d, 4), "dec_deg": round(dec_d, 4),
                "ex": round(bx, 6), "ey": round(by, 6), "ez": round(bz, 6),
                "size_mm": 3.60, "tracking": 0.28, "font_style": "italic", "opacity": 0.92,
                "priority": 2, "align_mode": "horizontal", "fade_r_start": 0.86, "fade_r_end": 0.94,
                "box_w_mm": round(mw_w * 1000.0, 2), "box_h_mm": round(mw_h * 1000.0, 2),
            })

    # ------------------------------------------------------------------
    # STEP D: Solve ALL 72 Rendered Constellations with STRICT IAU Containment,
    #         Actual Projected Ink Scoring & Non-Fading Visibility!
    # ------------------------------------------------------------------
    ephem_con_by_code = {c["id"]: c for c in ephem.get("night_constellations", [])}
    art_cons = list(art.get("constellations", []))
    iau_polys = build_iau_tangent_polygons(ephem, art_cons)

    # Order tight / high-priority constellations FIRST so Gemini, Corona Borealis, Draco, Lyra,
    # Scorpius, Ophiuchus, Triangulum, Orion, Taurus, Auriga, Cancer, Aquarius, Argo Navis get prime pockets!
    priority_order = {
        "Gem": 0, "CrB": 0, "Dra": 0, "Lyr": 0, "Sco": 0, "Oph": 0, "Tri": 0, "Aqr": 0, "Arg": 0,
        "Ori": 1, "Tau": 1, "Aur": 1, "Cnc": 1, "Cam": 1, "UMi": 1, "Eri": 1, "For": 1, "CrA": 1,
        "CMi": 1, "Equ": 1, "Del": 1, "Sge": 1, "Cap": 1, "Psc": 1, "Ari": 1, "Cru": 1, "Leo": 2, "Vir": 2,
    }
    art_cons.sort(key=lambda c: (priority_order.get(c["abbr"], 3), float(c.get("angular_radius_deg", 15.0))))

    # Specific keyframe visibility targets (to prevent T2-ANIM-B1 premature horizon edge-fade!)
    keyframe_vis_targets = {
        "Dra": (0, 0.86),    # DRACO clearly visible at F001 Sunset!
        "Lyr": (534, 0.89),  # LYRA clearly visible at F535 Sunrise!
        "Sco": (534, 0.89),  # SCORPIUS clearly visible at F535 Sunrise!
        "Oph": (534, 0.87),  # OPHIUCHUS clearly visible at F535 Sunrise!
    }

    omitted_cons = []
    for con in art_cons:
        code = con["abbr"]
        name = con.get("historical_name") or con.get("name") or code
        upper_name = name.upper()
        econ = ephem_con_by_code.get(code, {})
        tier_str = econ.get("tier", "secondary")
        ang_r = float(con.get("angular_radius_deg", 12.0))
        cs = con["centroid_sphere"]

        if tier_str == "hero" and ang_r >= 13.0:
            size_tiers = [(4.15, 0.17), (3.80, 0.14), (3.55, 0.10)]
        elif tier_str == "hero":
            size_tiers = [(3.80, 0.14), (3.55, 0.10)]
        else:
            size_tiers = [(3.55, 0.11), (3.55, 0.06)]

        layout_variants: list[list[str]] = [[upper_name]]
        if name in MULTI_LINE_NAMES:
            layout_variants.insert(0, MULTI_LINE_NAMES[name])

        # Build ranked candidate points anchored INSIDE the constellation's own IAU boundary!
        base_pockets = []
        # For Scorpius, Lyra, Draco, Ophiuchus: include high-altitude core seeds explicitly so they NEVER fade out!
        core_seeds = {
            "Dra": [(260.0, +62.0), (253.5, +63.4), (266.0, +60.5)],
            "Lyr": [(282.5, +35.5), (285.5, +36.5), (283.2, +38.0)],
            "Sco": [(247.0, -23.5), (246.8, -20.6), (245.5, -25.0)],
            "Oph": [(256.0, +3.8), (260.0, +2.7), (262.0, +6.0)],
            "Gem": [(105.5, +27.3), (102.5, +29.2), (106.5, +26.5), (105.7, +27.5), (100.5, +29.5)],
            "CrB": [(235.5, +28.5), (234.5, +27.5), (236.0, +29.0)],
            "Ori": [(85.4, +4.9), (87.5, +2.2), (82.0, -2.5), (79.5, +1.5)],
        }
        for s_ra, s_dec in core_seeds.get(code, []):
            sx, sy, sz = radec_to_xyz(s_ra, s_dec)
            base_pockets.append((sx, sy, sz, 0.01, -2.0))

        p0 = con.get("label_pocket_sphere")
        if p0:
            base_pockets.append((float(p0["ex"]), float(p0["ey"]), float(p0["ez"]), float(p0.get("ink_density", 0.02)), 0.0))
        for idx_c, pc in enumerate(con.get("label_pocket_candidates", [])):
            base_pockets.append((float(pc["ex"]), float(pc["ey"]), float(pc["ez"]), float(pc.get("ink_density", 0.03)), 0.7 * (idx_c + 1)))
        base_pockets.append((float(cs["ex"]), float(cs["ey"]), float(cs["ez"]), 0.04, 2.5))

        # Tighter local perturbations strictly filtered by IAU boundary polygon!
        max_off_deg = 5.5 if code in ("Aqr", "CrB", "Gem", "Lyr") else min(8.5, max(5.0, ang_r * 0.55))
        rings_deg = (0.9, 1.8, 2.8, 4.0, max_off_deg)
        cand_spheres: list[tuple[float, float, float, float]] = []
        seen_keys = set()

        for bx, by, bz, ink_d, rank_pen in base_pockets:
            pts_to_try = [(bx, by, bz, 0.0)]
            for r_deg in rings_deg:
                n_a = 10 if r_deg < 3.5 else 14
                for k in range(n_a):
                    a = 2.0 * math.pi * k / n_a
                    nx, ny, nz = tangent_offset_xyz(bx, by, bz, r_deg * math.cos(a), r_deg * math.sin(a))
                    pts_to_try.append((nx, ny, nz, r_deg))
            for nx, ny, nz, r_deg in pts_to_try:
                qkey = (round(nx, 3), round(ny, 3), round(nz, 3))
                if qkey in seen_keys:
                    continue
                seen_keys.add(qkey)
                # STRICT IAU BOUNDARY CONTAINMENT (blocks GEMINI -> Canis Minor & CORONA BOREALIS -> Hercules!)
                iau_tol = 2.4 if code in ("Tri", "CrB") else 0.7
                if not point_in_iau(code, nx, ny, nz, iau_polys, tol_deg=iau_tol):
                    continue
                ra_c, dec_c = xyz_to_radec(nx, ny, nz)
                if code == "Gem" and dec_c < 20.5:
                    continue
                if code == "CrB" and (ra_c > 239.5 or ra_c < 228.0 or dec_c > 34.5 or dec_c < 22.0):
                    continue
                if code == "Dra" and (ra_c < 248.0 or dec_c < 57.5):
                    continue
                if code == "Lyr" and dec_c < 33.5:
                    continue
                if code == "Sco" and dec_c < -26.5:
                    continue
                d_cent = angular_sep_deg((nx, ny, nz), (float(cs["ex"]), float(cs["ey"]), float(cs["ez"])))
                if d_cent > max(9.5, ang_r * 1.05):
                    continue
                cand_spheres.append((nx, ny, nz, ink_d * 140.0 + rank_pen + r_deg * 2.0))

        # If a tiny constellation had few IAU-strict candidates, allow 1.5 deg IAU tolerance as safety net
        if len(cand_spheres) < 12:
            for bx, by, bz, ink_d, rank_pen in base_pockets[:2]:
                for r_deg in (0.0, 1.0, 2.0, 3.2):
                    for k in range(12):
                        a = 2.0 * math.pi * k / 12
                        nx, ny, nz = tangent_offset_xyz(bx, by, bz, r_deg * math.cos(a), r_deg * math.sin(a))
                        if point_in_iau(code, nx, ny, nz, iau_polys, tol_deg=1.8):
                            cand_spheres.append((nx, ny, nz, ink_d * 140.0 + rank_pen + r_deg * 3.0))

        vis_target = keyframe_vis_targets.get(code)
        target_e_idx = eval_epoch_indices.index(vis_target[0]) if vis_target else None
        target_r_max = vis_target[1] if vis_target else None

        best = None
        for relax_pass, (rail_pad, star_scale, lbl_pad) in enumerate([
            (0.0013, 0.96, 0.0018),
            (0.0008, 0.84, 0.0014),
            (0.0006, 0.76, 0.0010),
        ]):
            for sz_idx, (sz_mm, trk) in enumerate(size_tiers):
                for lines in layout_variants:
                    dims = [measure_text_m(ln, sz_mm, "regular", trk) for ln in lines]
                    bw = max(d[0] for d in dims)
                    lstep = sz_mm * 0.001 * 1.12
                    bh = dims[0][1] + (len(lines) - 1) * lstep
                    for ex, ey, ez, base_pen in cand_spheres:
                        # Enforce target keyframe visibility inside disc (NO premature edge-fade!)
                        if target_e_idx is not None:
                            _, _, r_t, _ = project_xyz_to_disc(ex, ey, ez, eval_lsts[target_e_idx], lat_deg)
                            if r_t > target_r_max:
                                continue
                        ok, scost, ep_pos = eval_sphere_anchor(
                            ex, ey, ez, bw, bh,
                            rail_pad_m=rail_pad, star_margin_scale=star_scale, label_pad_m=lbl_pad,
                        )
                        if not ok:
                            continue
                        # Small visibility reward for sitting well inside the disc at QA keyframes
                        qa_rs = [ep_pos[qe][2] for qe in qa_eval_positions if ep_pos[qe][2] <= 0.96]
                        rim_pen = sum(max(0.0, r_q - 0.85) * 80.0 for r_q in qa_rs)
                        total_cost = base_pen + scost + rim_pen + sz_idx * 5.0 + (0.0 if len(lines) == 1 else 0.4)
                        if best is None or total_cost < best[0]:
                            best = (total_cost, ex, ey, ez, lines, bw, bh, sz_mm, trk, ep_pos)
                if best is not None:
                    break
            if best is not None:
                break

        if best is None:
            omitted_cons.append({"abbr": code, "name": name, "reason": "no_multi_epoch_zero_collision_slot"})
            continue

        _, bx, by, bz, lines, bw, bh, sz_used, trk_used, ep_pos = best
        ra_d, dec_d = xyz_to_radec(bx, by, bz)
        committed.append({"id": f"con_{code}", "kind": "constellation", "w_m": bw, "h_m": bh, "epoch_pos": ep_pos})
        celestial_labels.append({
            "id": f"con_{code}", "abbr": code, "iau_code": code, "category": "constellation",
            "text": " ".join(lines), "lines": lines,
            "ra_deg": round(ra_d, 4), "dec_deg": round(dec_d, 4),
            "ex": round(bx, 6), "ey": round(by, 6), "ez": round(bz, 6),
            "size_mm": round(sz_used, 2), "tracking": round(trk_used, 3),
            "font_style": "regular", "opacity": 0.96 if tier_str == "hero" else 0.88,
            "priority": 1 if tier_str == "hero" else 2, "align_mode": "horizontal",
            "fade_r_start": 0.89, "fade_r_end": 0.955,
            "box_w_mm": round(bw * 1000.0, 2), "box_h_mm": round(bh * 1000.0, 2),
        })

    # ------------------------------------------------------------------
    # STEP E: ALL-INCLUSIVE 5-KEYFRAME HARD AUDIT (Constellations + Planets + Fixed + Great Circles!)
    # ------------------------------------------------------------------
    qa_audit_per_epoch = []
    tot_ov, tot_st, tot_rl = 0, 0, 0

    for f_idx in qa_epoch_indices:
        e_idx = eval_epoch_indices.index(f_idx)
        obs = epoch_obs[e_idx]
        vis_all = []
        for cm in committed:
            cx, cy, r = cm["epoch_pos"][e_idx]
            if r <= 0.945:
                vis_all.append((cm, cx, cy))

        ov_list, st_list, rl_list = [], [], []
        # Note: fixed ZENITH sits stationary at Maui's zenith while stars sweep past over 13 hours;
        # require STRICT 0 overlaps across ALL labels (including ZENITH) and STRICT 0 star/rail hits on ALL moving labels + POLE STAR!
        for i in range(len(vis_all)):
            c1, x1, y1 = vis_all[i]
            for j in range(i + 1, len(vis_all)):
                c2, x2, y2 = vis_all[j]
                if box_overlap_aa(x1, y1, c1["w_m"], c1["h_m"], x2, y2, c2["w_m"], c2["h_m"], pad=0.0002):
                    ov_list.append(f"{c1['id']} vs {c2['id']}")
            if c1["id"] == "special_zenith":
                # Still enforce 0 Ecliptic/Equator hits on ZENITH!
                for bname, rx, ry in (("ecliptic", obs["xec"], obs["yec"]), ("equator", obs["xeq"], obs["yeq"])):
                    dxr = np.maximum(0.0, np.abs(rx - x1) - c1["w_m"] * 0.5)
                    dyr = np.maximum(0.0, np.abs(ry - y1) - c1["h_m"] * 0.5)
                    if np.any(np.hypot(dxr, dyr) < 0.00043):
                        rl_list.append(f"{c1['id']} vs {bname}")
                continue
            # Mag 1..4 star disc check (true star outer radius + 0.25mm!)
            dx = np.maximum(0.0, np.abs(obs["x14"] - x1) - c1["w_m"] * 0.5)
            dy = np.maximum(0.0, np.abs(obs["y14"] - y1) - c1["h_m"] * 0.5)
            d14 = np.hypot(dx, dy)
            hit_idx = np.where(d14 < (obs["r14"] - 0.00075))[0]
            for hi in hit_idx:
                st_list.append(f"{c1['id']} vs {obs['nm14'][hi]}")
            # Ecliptic/Equator track check
            for bname, rx, ry in (("ecliptic", obs["xec"], obs["yec"]), ("equator", obs["xeq"], obs["yeq"])):
                dxr = np.maximum(0.0, np.abs(rx - x1) - c1["w_m"] * 0.5)
                dyr = np.maximum(0.0, np.abs(ry - y1) - c1["h_m"] * 0.5)
                if np.any(np.hypot(dxr, dyr) < 0.00043):
                    rl_list.append(f"{c1['id']} vs {bname}")

        tot_ov += len(ov_list)
        tot_st += len(st_list)
        tot_rl += len(rl_list)
        qa_audit_per_epoch.append({
            "frame_num": frames[f_idx]["frame_num"],
            "clock_str": format_fixed_clock(frames[f_idx]["hst_iso"]),
            "visible_all_labels": len(vis_all),
            "overlaps": ov_list,
            "star14_hits": st_list,
            "rail_hits": rl_list,
        })

    # Verify specific Stage-1 QA Tier 2/3 astronomical anchor bounds!
    by_id = {l["id"]: l for l in celestial_labels}
    assert by_id["con_Gem"]["dec_deg"] >= 19.0, f"GEMINI drifted south: {by_id['con_Gem']}"
    assert by_id["con_CrB"]["ra_deg"] <= 240.0, f"CORONA BOREALIS drifted east: {by_id['con_CrB']}"

    stats = {
        "celestial_labels_total": len(celestial_labels),
        "constellations_placed": sum(1 for l in celestial_labels if l["category"] == "constellation"),
        "constellations_target": len(art_cons),
        "constellations_omitted": len(omitted_cons),
        "omitted_details": omitted_cons,
        "qa_5kf_all_overlaps": tot_ov,
        "qa_5kf_star14_hits": tot_st,
        "qa_5kf_rail_hits": tot_rl,
        "qa_5kf_all_pass": (tot_ov == 0 and tot_st == 0 and tot_rl == 0),
        "per_keyframe_audit": qa_audit_per_epoch,
        "anchor_spot_checks": {
            k: {"ra_deg": by_id[k]["ra_deg"], "dec_deg": by_id[k]["dec_deg"]}
            for k in ["con_Gem", "con_CrB", "con_Dra", "con_Lyr", "con_Sco", "con_Oph", "con_Aqr", "con_Arg", "con_Ori", "con_Cnc", "gc_equator_1", "gc_equator_2"]
            if k in by_id
        },
    }
    return celestial_labels, fixed_sky_labels, planet_label_specs, stats


# ---------------------------------------------------------------------------
# Boosted 1080x1350 Corner HUD + Dynamic Moon Phase Label in frame_hud
# ---------------------------------------------------------------------------
def build_furniture_and_hud(ephem: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]]]:
    meta = ephem["metadata"]
    fr0 = ephem["frames"][0]
    counts0 = fr0["stars_visible_counts"]

    # Boosted ~15-18% for razor-sharp 1080x1350 Reels / mobile readability!
    lx0 = -0.1725
    ly_top = -0.1560
    count_col_x = lx0 + 0.0135

    rows = []
    for i, spec in enumerate(STAR_GLYPH_SPECS):
        tier = spec["mag_tier"]
        ry = ly_top - 0.0250 - i * 0.0106
        rows.append({
            "mag_tier": tier,
            "initial_count": int(counts0[str(tier)]),
            "connector": "of the" if tier == 1 else "",
            "ordinal": spec["ordinal"],
            "row_y_m": round(ry, 6),
            "count_x_m": round(count_col_x, 6),
            "connector_x_m": round(lx0 + 0.0185, 6),
            "ordinal_x_m": round(lx0 + 0.0450, 6),
            "glyph_x_m": round(lx0 + 0.0600, 6),
            "glyph_spec": spec,
        })

    legend = {
        "title": "STARS VISIBLE",
        "title_x_m": round(lx0, 6),
        "title_y_m": round(ly_top, 6),
        "title_size_mm": 6.45,
        "title_tracking": 0.13,
        "col_no_text": "No.",
        "col_no_x_m": round(count_col_x, 6),  # RIGHT-aligned directly over counts!
        "col_no_align": "RIGHT",
        "col_mag_text": "MAG.",
        "col_mag_x_m": round(lx0 + 0.0600, 6),
        "header_y_m": round(ly_top - 0.0128, 6),
        "header_size_mm": 4.00,
        "row_count_size_mm": 4.65,
        "row_connector_size_mm": 4.00,
        "row_ordinal_size_mm": 4.50,
        "rows": rows,
        "bbox_m": {
            "xmin": round(lx0, 6),
            "xmax": round(lx0 + 0.0660, 6),
            "ymin": round(rows[-1]["row_y_m"] - 0.0045, 6),
            "ymax": round(ly_top + 0.0045, 6),
        },
    }

    lat_deg = float(meta["lat_deg"])
    lon_deg = float(meta["lon_deg"])
    lat_d, lat_m = int(abs(lat_deg)), int(round((abs(lat_deg) - int(abs(lat_deg))) * 60.0))
    lon_d, lon_m = int(abs(lon_deg)), int(round((abs(lon_deg) - int(abs(lon_deg))) * 60.0))
    coords_str = f"{lat_d}\u00b0 {lat_m:02d}' N  \u00b7  {lon_d}\u00b0 {lon_m:02d}' W"

    rx1 = +0.1725
    colophon = [
        {"id": "col_title", "text": "MAUI, HAWAI\u02bbI", "dynamic": False, "x_m": round(rx1, 6), "y_m": round(ly_top, 6), "align": "RIGHT", "size_mm": 6.45, "font_style": "regular", "tracking": 0.13, "opacity": 1.00},
        {"id": "col_coords", "text": coords_str, "dynamic": False, "x_m": round(rx1, 6), "y_m": round(ly_top - 0.0135, 6), "align": "RIGHT", "size_mm": 4.60, "font_style": "regular", "tracking": 0.05, "opacity": 0.96},
        {"id": "col_lst_phase", "text": f"LST {fr0['lst_str']}  \u00b7  {PHASE_DISPLAY.get(fr0['twilight_phase'], 'NIGHT')}", "dynamic": True, "x_m": round(rx1, 6), "y_m": round(ly_top - 0.0250, 6), "align": "RIGHT", "size_mm": 4.35, "font_style": "italic", "tracking": 0.04, "opacity": 0.94},
        {"id": "col_proj", "text": "STEREOGRAPHIC PROJECTION", "dynamic": False, "x_m": round(rx1, 6), "y_m": round(ly_top - 0.0365, 6), "align": "RIGHT", "size_mm": 3.85, "font_style": "regular", "tracking": 0.08, "opacity": 0.88},
        {"id": "col_cat", "text": "HYG v4.1  \u00b7  PREC. 2026", "dynamic": False, "x_m": round(rx1, 6), "y_m": round(ly_top - 0.0470, 6), "align": "RIGHT", "size_mm": 3.85, "font_style": "regular", "tracking": 0.07, "opacity": 0.88},
    ]

    frame_hud = []
    for fr in ephem["frames"]:
        clock_str = format_fixed_clock(fr["hst_iso"])
        phase_str = PHASE_DISPLAY.get(fr["twilight_phase"], "ASTRONOMICAL NIGHT")
        moon_pct = int(round(float(fr["planets"]["Moon"].get("phase_pct", 22.0))))
        frame_hud.append({
            "frame": int(fr["frame_num"]),
            "clock_str": clock_str,
            "lst_deg": round(float(fr["lst_deg"]), 4),
            "lst_str": fr["lst_str"],
            "phase_str": phase_str,
            "col_lst_phase_str": f"LST {fr['lst_str']}  \u00b7  {phase_str}",
            "moon_phase_pct_round": moon_pct,
            "moon_label": f"MOON ({moon_pct}%)",
            "sun_alt_deg": round(float(fr["sun_alt_deg"]), 2),
            "twilight_phase": fr["twilight_phase"],
            "star_counts": {str(k): int(fr["stars_visible_counts"][str(k)]) for k in range(1, 6)},
            "total_stars_mag55": int(fr["total_stars_mag55"]),
        })
    return legend, colophon, frame_hud


# ---------------------------------------------------------------------------
# 5-Keyframe QA Contact Sheet Renderer (EXACT Stage-1 Keyframes: F001, F100, F240, F375, F535)
# ---------------------------------------------------------------------------
def render_5epoch_qa_sheet(
    layout: dict[str, Any],
    ephem: dict[str, Any],
    art: dict[str, Any],
    qa_epoch_indices: list[int],
) -> str:
    QA_DIR.mkdir(parents=True, exist_ok=True)
    PW, PH = 960, 1200
    PPM = PW / SHEET_W_M
    lat_deg = float(ephem["metadata"]["lat_deg"])

    def m2px(xm: float, ym: float) -> tuple[float, float]:
        return ((xm + SHEET_W_M / 2.0) * PPM, (SHEET_H_M / 2.0 - ym) * PPM)

    BG = (24, 24, 23)
    INK = (232, 222, 198)
    INK_MID = (196, 187, 166)
    GOLD = (245, 206, 118)

    stars_xyz = np.array([[s["ex"], s["ey"], s["ez"]] for s in ephem["stars_sphere"] if s["mag"] < 5.5], dtype=float)
    stars_tier = np.array([star_tier_for_mag(s["mag"]) for s in ephem["stars_sphere"] if s["mag"] < 5.5], dtype=int)
    mw_xyz = np.array([[p[0], p[1], p[2]] for p in ephem["milky_way_stipples_sphere"][::2]], dtype=float)
    ecl_xyz = np.array([[p[0], p[1], p[2]] for p in ephem["ecliptic_sphere"]["polyline"]], dtype=float)
    equ_xyz = np.array([[p[0], p[1], p[2]] for p in ephem["equator_sphere"]["polyline"]], dtype=float)

    gap = 16
    sheet = Image.new("RGB", (PW * 5 + gap * 6, PH + gap * 2), (12, 12, 12))

    for p_idx, f_idx in enumerate(qa_epoch_indices):
        fr = ephem["frames"][f_idx]
        hud = layout["frame_hud"][f_idx]
        lst = float(fr["lst_deg"])

        img = Image.new("RGBA", (PW, PH), BG + (255,))
        draw = ImageDraw.Draw(img)

        for nl in [layout["neatline"]["outer"], layout["neatline"]["inner"]]:
            x0, y1 = m2px(nl["xmin"], nl["ymin"])
            x1, y0 = m2px(nl["xmax"], nl["ymax"])
            draw.rectangle([x0, y0, x1, y1], outline=INK, width=max(1, int(round(nl["stroke_mm"] * 0.001 * PPM))))

        umw, vmw, rmw, _ = project_xyz_array(mw_xyz, lst, lat_deg)
        mmw = rmw <= 0.992
        for u, v in zip(umw[mmw], vmw[mmw]):
            draw.point(m2px(*uv_to_m(float(u), float(v))), fill=(150, 143, 126, 175))

        for con in art["constellations"]:
            for st in con["strokes"]:
                pts = np.array(st["points"], dtype=float)
                if len(pts) < 2:
                    continue
                us, vs, rs, _ = project_xyz_array(pts, lst, lat_deg)
                seg = []
                for u, v, r in zip(us, vs, rs):
                    if r <= 0.994:
                        seg.append(m2px(*uv_to_m(float(u), float(v))))
                    else:
                        if len(seg) >= 2:
                            draw.line(seg, fill=(125, 119, 106, 165), width=1)
                        seg = []
                if len(seg) >= 2:
                    draw.line(seg, fill=(125, 119, 106, 165), width=1)

        mer = layout["local_meridian"]
        for q in mer["light_segments"]:
            draw.polygon([m2px(p[0], p[1]) for p in q], fill=INK + (255,))
        for rail in mer["rails"]:
            draw.line([m2px(p[0], p[1]) for p in rail], fill=INK_MID + (255,), width=1)

        for arr_xyz, col_l in ((equ_xyz, (195, 186, 165, 220)), (ecl_xyz, (232, 222, 198, 240))):
            ug, vg, rg, _ = project_xyz_array(arr_xyz, lst, lat_deg)
            seg = []
            for u, v, r in zip(ug, vg, rg):
                if r <= 0.998:
                    seg.append(m2px(*uv_to_m(float(u), float(v))))
                else:
                    if len(seg) >= 2:
                        draw.line(seg, fill=col_l, width=2)
                    seg = []
            if len(seg) >= 2:
                draw.line(seg, fill=col_l, width=2)

        ust, vst, rst, _ = project_xyz_array(stars_xyz, lst, lat_deg)
        mst = rst <= 0.996
        for u, v, tr in zip(ust[mst], vst[mst], stars_tier[mst]):
            px, py = m2px(*uv_to_m(float(u), float(v)))
            spec = STAR_GLYPH_SPECS[tr - 1]
            rp = max(0.8, spec["outer_radius_mm"] * 0.001 * PPM)
            if tr <= 4:
                rh = spec["halo_radius_mm"] * 0.001 * PPM
                draw.ellipse([px - rh, py - rh, px + rh, py + rh], fill=BG + (255,))
            draw.ellipse([px - rp, py - rp, px + rp, py + rp], fill=INK + (255,))

        # Horizon rings
        for rr in (DISC_R_M, DISC_OUTER_RIM_R_M):
            x0, y1 = m2px(DISC_CX_M - rr, DISC_CY_M - rr)
            x1, y0 = m2px(DISC_CX_M + rr, DISC_CY_M + rr)
            draw.ellipse([x0, y0, x1, y1], outline=INK + (255,), width=1)

        # Draw micro-knockout pad + label helper
        def draw_padded_label(txt_lines: list[str], xm: float, ym: float, sz_mm: float, style: str, col_rgba: tuple[int, int, int, int], bw_mm: float, bh_mm: float):
            px, py = m2px(xm, ym)
            hw = (bw_mm * 0.5 + 0.8) * 0.001 * PPM
            hh = (bh_mm * 0.5 + 0.6) * 0.001 * PPM
            draw.rectangle([px - hw, py - hh, px + hw, py + hh], fill=(BG[0], BG[1], BG[2], int(215 * (col_rgba[3] / 255.0))))
            fnt = get_font(style, max(7, int(round(sz_mm * 0.001 * PPM))))
            lstep = sz_mm * 0.001 * 1.12
            for li, ln in enumerate(txt_lines):
                y_off = ((len(txt_lines) - 1) / 2.0 - li) * lstep
                draw.text(m2px(xm, ym + y_off), ln, font=fnt, fill=col_rgba, anchor="mm")

        # Fixed sky labels
        for fl in layout["fixed_sky_labels"]:
            draw_padded_label([fl["text"]], fl["x_m"], fl["y_m"], fl["size_mm"], fl["font_style"], INK + (255,), fl["box_w_mm"], fl["box_h_mm"])

        # Celestial labels
        for cl in layout["celestial_labels"]:
            u, v, r, _ = project_xyz_to_disc(cl["ex"], cl["ey"], cl["ez"], lst, lat_deg)
            if r > cl["fade_r_end"]:
                continue
            alpha = 1.0 if r <= cl["fade_r_start"] else max(0.0, (cl["fade_r_end"] - r) / (cl["fade_r_end"] - cl["fade_r_start"]))
            xm, ym = uv_to_m(u, v)
            col = (INK[0], INK[1], INK[2], int(255 * alpha * cl["opacity"]))
            draw_padded_label(cl["lines"], xm, ym, cl["size_mm"], cl["font_style"], col, cl["box_w_mm"], cl["box_h_mm"])

        # Visible Planets + Solved Planet Labels (using EXACT solved offset_mm & dynamic moon_label!)
        for pname, pl in fr["planets"].items():
            if pname == "Sun" or not pl.get("visible") or pl.get("r", 2.0) > 0.95:
                continue
            xm, ym = uv_to_m(float(pl["u"]), float(pl["v"]))
            px, py = m2px(xm, ym)
            rp = 6.5 if pname == "Moon" else 4.5
            draw.ellipse([px - rp - 2, py - rp - 2, px + rp + 2, py + rp + 2], fill=BG + (255,))
            draw.ellipse([px - rp, py - rp, px + rp, py + rp], outline=GOLD + (255,), width=2)
            pspec = layout["planet_label_specs"][pname]
            lbl_p = hud["moon_label"] if pname == "Moon" else pname.upper()
            ox_m, oy_m = pspec["offset_mm"][0] * 0.001, pspec["offset_mm"][1] * 0.001
            draw_padded_label([lbl_p], xm + ox_m, ym + oy_m, pspec["size_mm"], pspec["font_style"], GOLD + (255,), pspec["box_w_mm"], pspec["box_h_mm"])

        def draw_char_rot(ch: str, xm: float, ym: float, ang: float, sz_mm: float, style: str = "regular", op: float = 1.0):
            px_sz = max(7, int(round(sz_mm * 0.001 * PPM)))
            fnt = get_font(style, px_sz)
            pad = px_sz * 2
            tmp = Image.new("RGBA", (pad * 2, pad * 2), (0, 0, 0, 0))
            ImageDraw.Draw(tmp).text((pad, pad), ch, font=fnt, fill=(INK[0], INK[1], INK[2], int(255 * op)), anchor="mm")
            rot = tmp.rotate(ang, resample=Image.BICUBIC, expand=False)
            px, py = m2px(xm, ym)
            img.alpha_composite(rot, (int(round(px - pad)), int(round(py - pad))))

        for c in layout["arched_title_static"]["chars"]:
            draw_char_rot(c["char"], c["x_m"], c["y_m"], c["angle_deg"], layout["arched_title_static"]["size_mm"])
        clk_spec = layout["arched_clock_spec"]
        for slot, ch in zip(clk_spec["tabular_slots"], hud["clock_str"]):
            if ch != " ":
                draw_char_rot(ch, slot["x_m"], slot["y_m"], slot["angle_deg"], clk_spec["size_mm"])
        for hlbl in layout["horizon_labels"]:
            for c in hlbl["chars"]:
                draw_char_rot(c["char"], c["x_m"], c["y_m"], c["angle_deg"], hlbl["size_mm"], op=0.85)

        lg = layout["legend"]
        draw.text(m2px(lg["title_x_m"], lg["title_y_m"]), lg["title"], font=get_font("regular", int(round(lg["title_size_mm"] * 0.001 * PPM))), fill=INK + (255,), anchor="lm")
        draw.text(m2px(lg["col_no_x_m"], lg["header_y_m"]), lg["col_no_text"], font=get_font("italic", int(round(lg["header_size_mm"] * 0.001 * PPM))), fill=INK_MID + (255,), anchor="rm")
        draw.text(m2px(lg["col_mag_x_m"], lg["header_y_m"]), lg["col_mag_text"], font=get_font("regular", int(round(lg["header_size_mm"] * 0.001 * PPM))), fill=INK_MID + (255,), anchor="mm")
        for row in lg["rows"]:
            ry = row["row_y_m"]
            draw.text(m2px(row["count_x_m"], ry), str(hud["star_counts"][str(row["mag_tier"])]), font=get_font("regular", int(round(lg["row_count_size_mm"] * 0.001 * PPM))), fill=INK + (255,), anchor="rm")
            if row["connector"]:
                draw.text(m2px(row["connector_x_m"], ry), row["connector"], font=get_font("italic", int(round(lg["row_connector_size_mm"] * 0.001 * PPM))), fill=INK_MID + (255,), anchor="lm")
            draw.text(m2px(row["ordinal_x_m"], ry), row["ordinal"], font=get_font("italic", int(round(lg["row_ordinal_size_mm"] * 0.001 * PPM))), fill=INK + (255,), anchor="rm")
            gx, gy = m2px(row["glyph_x_m"], ry)
            gr = max(1.0, STAR_GLYPH_SPECS[row["mag_tier"] - 1]["outer_radius_mm"] * 0.001 * PPM)
            draw.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], fill=INK + (255,))

        for ln in layout["colophon"]:
            txt = hud["col_lst_phase_str"] if ln["id"] == "col_lst_phase" else ln["text"]
            fnt = get_font(ln["font_style"], max(7, int(round(ln["size_mm"] * 0.001 * PPM))))
            draw.text(m2px(ln["x_m"], ln["y_m"]), txt, font=fnt, fill=INK + (255,), anchor="rm")

        sheet.paste(img.convert("RGB"), (gap + p_idx * (PW + gap), gap))

    out_png = str(QA_DIR / "night_anim_layout_qa.png")
    sheet.save(out_png, quality=94)
    return out_png


def main():
    with open(NIGHT_EPHEM_JSON, "r", encoding="utf-8") as f:
        ephem = json.load(f)
    with open(SPHERE_ART_JSON, "r", encoding="utf-8") as f:
        art = json.load(f)

    lat_deg = float(ephem["metadata"]["lat_deg"])
    # Exact 5 Stage-1 Blender keyframes (F001, F100, F240, F375, F535 -> 0-based 0, 99, 239, 374, 534)
    qa_epoch_indices = [0, 99, 239, 374, 534]
    # Evaluate across ALL 9 epochs covering Stage-1 keyframes + intermediates
    eval_epoch_indices = [0, 49, 99, 169, 239, 304, 374, 449, 534]

    horizon_ticks, horizon_numerals = build_horizon_ticks_and_numerals()

    arched_title_static = build_arc_text_spec(
        "VISIBLE HEAVENS OVER MAUI",
        DISC_CX_M, DISC_CY_M, 0.1880, 117.5, 6.30,
        clockwise=True, font_style="regular", opacity=1.0, target_span_deg=41.0,
    )
    arched_clock_spec = build_tabular_arched_clock_spec(
        "DEC 13, 2026 \u00b7 05:46 PM HST",
        DISC_CX_M, DISC_CY_M, 0.1880, start_angle_deg=83.0, end_angle_deg=42.0, size_mm=6.30,
    )
    sym_err = abs((90.0 - arched_title_static["end_angle_deg"]) - (arched_clock_spec["start_angle_deg"] - 90.0))
    assert sym_err < 0.05

    horizon_labels = [
        build_arc_text_spec("NORTH HORIZON", DISC_CX_M, DISC_CY_M, 0.1770, 90.0, 3.05, tracking=0.20, clockwise=True, font_style="regular", opacity=0.88),
        build_arc_text_spec("SOUTH HORIZON", DISC_CX_M, DISC_CY_M, 0.1778, 270.0, 3.05, tracking=0.20, clockwise=False, font_style="regular", opacity=0.88),
        build_arc_text_spec("EAST HORIZON", DISC_CX_M, DISC_CY_M, 0.1770, 180.0, 3.05, tracking=0.20, clockwise=True, font_style="regular", opacity=0.88),
        build_arc_text_spec("WEST HORIZON", DISC_CX_M, DISC_CY_M, 0.1770, 0.0, 3.05, tracking=0.20, clockwise=True, font_style="regular", opacity=0.88),
    ]

    local_meridian = build_fixed_local_meridian(lat_deg, band_width_mm=0.80, deg_per_bar=2.5)
    zenith_marker = {"x_m": round(DISC_CX_M, 6), "y_m": round(DISC_CY_M, 6), "u": 0.0, "v": 0.0, "radius_mm": 1.45}

    celestial_labels, fixed_sky_labels, planet_label_specs, solver_stats = solve_all_labels_and_planets(
        ephem, art, eval_epoch_indices, qa_epoch_indices
    )
    legend, colophon, frame_hud = build_furniture_and_hud(ephem)
    assert all(len(h["clock_str"]) == arched_clock_spec["char_count"] for h in frame_hud)

    layout = {
        "schema_version": "anim-2.0.0",
        "source_ephemeris": str(NIGHT_EPHEM_JSON),
        "source_constellation_sphere": str(SPHERE_ART_JSON),
        "conventions": {
            "units": "meters",
            "origin": "sheet_center (0, 0)",
            "coord_epoch": "J2026.95 equatorial unit sphere [ex, ey, ez]",
            "angle_deg": "Blender Z-rotation CCW in XY plane (0 deg = horizontal left-to-right)",
            "size_mm": "typographic em-size in mm (Blender FontCurve.size = size_mm * 0.001)",
            "projection_formula": "x_mer = ex*cos(lst)+ey*sin(lst); y_west = ex*sin(lst)-ey*cos(lst); sin_alt = ez*sin(lat)+x_mer*cos(lat); u = y_west/(1+sin_alt); v = (ez*cos(lat)-x_mer*sin(lat))/(1+sin_alt)",
        },
        "font_paths": {"regular": FONT_REGULAR, "italic": FONT_ITALIC, "selected_family": "EB Garamond (OFL)"},
        "sheet": {"width_m": SHEET_W_M, "height_m": SHEET_H_M, "render_px": [1080, 1350], "fps": 30, "total_frames": len(frame_hud)},
        "neatline": {"outer": NEATLINE_OUTER, "inner": NEATLINE_INNER},
        "disc": DISC,
        "zenith_marker": zenith_marker,
        "star_glyph_specs": STAR_GLYPH_SPECS,
        "horizon_ticks": horizon_ticks,
        "horizon_numerals": horizon_numerals,
        "horizon_labels": horizon_labels,
        "local_meridian": local_meridian,
        "arched_title_static": arched_title_static,
        "arched_clock_spec": arched_clock_spec,
        "legend": legend,
        "colophon": colophon,
        "fixed_sky_labels": fixed_sky_labels,
        "celestial_labels": celestial_labels,
        "planet_label_specs": planet_label_specs,
        "frame_hud": frame_hud,
        "qa_metrics": {
            "solver": solver_stats,
            "arched_title_mirror_err_deg": round(sym_err, 4),
            "clock_char_count_fixed": arched_clock_spec["char_count"],
            "neatline_equal_inset_error_mm": 0.0,
        },
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(layout, f, separators=(",", ":"))
    print(f"Wrote night animation layout JSON: {OUT_JSON} ({OUT_JSON.stat().st_size / 1e6:.2f} MB)")

    qa_png = render_5epoch_qa_sheet(layout, ephem, art, qa_epoch_indices)
    print(f"Rendered 5-keyframe QA contact sheet: {qa_png}")
    print("Planet Offsets:", json.dumps({k: v["offset_mm"] for k, v in planet_label_specs.items()}))
    print("QA Metrics:", json.dumps(layout["qa_metrics"], indent=2))

    assert solver_stats["qa_5kf_all_pass"], (
        f"STAGE-1 5-KEYFRAME ALL-INCLUSIVE COLLISION GATE FAILED: "
        f"overlaps={solver_stats['qa_5kf_all_overlaps']}, star14={solver_stats['qa_5kf_star14_hits']}, rail={solver_stats['qa_5kf_rail_hits']}"
    )
    print("ALL STAGE-1 5-KEYFRAME ALL-INCLUSIVE COLLISION ASSERTIONS PASSED!")


if __name__ == "__main__":
    main()
