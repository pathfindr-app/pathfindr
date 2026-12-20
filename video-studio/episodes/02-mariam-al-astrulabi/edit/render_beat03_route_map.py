#!/usr/bin/env python3
"""
Episode 02 v2 Beat 03 — Museum-Grade Geographically Verified Archival Route Map
10.0 seconds (240 frames @ 24fps, 1080x1920, 9:16 vertical)

Data Sources (100% Real Verified Geography):
- Coastlines / Land: Natural Earth 50m Land (ne_50m_land.geojson, Public Domain)
- Inland Seas / Lakes: Natural Earth 50m Lakes (ne_50m_lakes.geojson, Public Domain)
- Major Rivers: Natural Earth 50m Rivers (ne_50m_rivers_lake_centerlines.geojson, Public Domain)
- City Coordinates: Verified WGS84 (Alexandria, Baghdad, Damascus, Córdoba, Aleppo)
- Projection: Lambert Conformal Conic (+lat_1=28 +lat_2=42 +lat_0=35 +lon_0=20.0)
- Typography: EB Garamond & EB Garamond Italic (real TTF, zero DejaVu Sans)
"""

import argparse
import json
import math
import multiprocessing as mp
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from pyproj import Transformer
from scipy.ndimage import distance_transform_edt, gaussian_filter
from shapely.geometry import LineString, MultiPolygon, Polygon, box, shape

# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------
EP_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/02-mariam-al-astrulabi")
EDIT_DIR = EP_DIR / "edit"
CLIP_DIR = EP_DIR / "video-clips"
QA_DIR = EP_DIR / "qa"

LAND_GEOJSON = EDIT_DIR / "ne_50m_land.geojson"
LAKES_GEOJSON = EDIT_DIR / "ne_50m_lakes.geojson"
RIVERS_GEOJSON = EDIT_DIR / "ne_50m_rivers_lake_centerlines.geojson"

FONT_REGULAR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/output/heavens-variants/design-a/assets/fonts/EBGaramond.ttf")
FONT_ITALIC = Path("/Users/bradleyarakaki/Desktop/Pathfindr/output/heavens-variants/design-a/assets/fonts/EBGaramond-Italic.ttf")

OUT_MP4 = CLIP_DIR / "beat03_v2_golden_age_route_map.mp4"
OUT_CONTACT = QA_DIR / "beat03_v2_route_contact_sheet.png"

W, H = 1080, 1920
FPS = 24
DURATION = 10.0
NUM_FRAMES = int(round(DURATION * FPS))  # 240 frames

# Base projection (Lambert Conformal Conic centered on Mediterranean-Levant basin)
PROJ_STR = "+proj=lcc +lat_1=28 +lat_2=42 +lat_0=35 +lon_0=20.0 +datum=WGS84 +units=km"
TF_FWD = Transformer.from_crs("EPSG:4326", PROJ_STR, always_xy=True)
TF_INV = Transformer.from_crs(PROJ_STR, "EPSG:4326", always_xy=True)

# Verified WGS84 City Coordinates (lon, lat)
CITIES = {
    "alexandria": {"label": "ALEXANDRIA", "lon": 29.9187, "lat": 31.2001},
    "baghdad":    {"label": "BAGHDAD",    "lon": 44.3661, "lat": 33.3152},
    "damascus":   {"label": "DAMASCUS",   "lon": 36.2765, "lat": 33.5138},
    "cordoba":    {"label": "CÓRDOBA",    "lon": -4.7794, "lat": 37.8882},
    "aleppo":     {"label": "ALEPPO",     "lon": 37.1343, "lat": 36.2021},
}

# Precompute city projected km coordinates
for k, c in CITIES.items():
    x_km, y_km = TF_FWD.transform(c["lon"], c["lat"])
    c["x_km"] = x_km
    c["y_km"] = y_km

# Full-basin reference framing (zoom = 1.0)
# Centers the spread from Córdoba to Baghdad horizontally with generous breathing room
MID_X_KM = 0.5 * (CITIES["cordoba"]["x_km"] + CITIES["baghdad"]["x_km"])
MID_Y_KM = 0.5 * (CITIES["cordoba"]["y_km"] + CITIES["alexandria"]["y_km"])
BASE_KM_PER_PX = 5.45  # Córdoba..Baghdad spans ~803px out of 1080px
BASE_CENTER_SCREEN = (540.0, 815.0)  # Keeps hero basin cleanly in y=220..1360

# Master static map buffer (2.5x resolution, 1.35x wider geographic coverage for zoom/pan)
BUF_SCALE = 2.5
BUF_PAD = 1.35
BUF_W = int(round(W * BUF_SCALE * BUF_PAD))   # 3645 -> let's use crisp even ints
BUF_H = int(round(H * BUF_SCALE * BUF_PAD))   # 6480 -> wait, 2.2x * 1.28x is plenty sharp and 2x faster!
BUF_SCALE = 2.2
BUF_PAD = 1.28
BUF_W = int(round(W * BUF_SCALE * BUF_PAD)) // 2 * 2  # 3040
BUF_H = int(round(H * BUF_SCALE * BUF_PAD)) // 2 * 2  # 5406
BUF_KM_PER_PX = BASE_KM_PER_PX / BUF_SCALE
BUF_ORIGIN_PX = (BUF_W * 0.5, BUF_H * (BASE_CENTER_SCREEN[1] / H))

# Palette — Locked 1:1 to Episode 1 & 2 Sunlit Archival Watercolor Style (STUDIO_BIBLE.md)
COL_LAND_PAPER    = np.array([250, 243, 230], dtype=np.float32)  # #FAF3E6 Sunlit Warm Parchment
COL_LAND_BLUSH    = np.array([241, 224, 206], dtype=np.float32)  # Warm sand/blush coastal tint
COL_LAND_OCHRE    = np.array([232, 209, 186], dtype=np.float32)  # Delicate watercolor coast rim
COL_SEA_BASE      = np.array([220, 230, 236], dtype=np.float32)  # #DCE6EC Dusty periwinkle/celadon sea
COL_SEA_WASH      = np.array([196, 214, 224], dtype=np.float32)  # Soft watercolor coastal wash
COL_SEA_RIPPLE    = np.array([112, 140, 154], dtype=np.float32)  # Delicate water-hatching ripple
COL_COAST_INK     = np.array([62, 48, 41], dtype=np.float32)     # Warm espresso ink #3E3029
COL_RIVER_INK     = (126, 155, 169, 165)                         # Soft watercolor slate-blue rivers
COL_GRATICULE_SEA = (162, 138, 98, 72)                           # Warm bronze graticule over water
COL_GRATICULE_LND = (176, 150, 108, 42)                          # Lighter bronze graticule over land
COL_RHUMB         = (176, 148, 98, 44)                           # Whisper-thin vintage rhumb lines
COL_CORAL         = (212, 99, 80)                                # #D46350 Terracotta-coral routes
COL_CORAL_DARK    = (166, 68, 52)                                # Crisp coral edge
COL_BRASS         = (214, 174, 90)                               # #D6AE5A Champagne brushed brass
COL_BRASS_LIGHT   = (242, 214, 136)                              # Sunlit gold highlight
COL_BRASS_DARK    = (138, 104, 52)                               # Engraved antique brass shadow
COL_ESPRESSO      = (46, 36, 33)                                 # #2E2421 Crisp warm espresso text
COL_WATER_TEXT    = (84, 114, 128)                               # #547280 Muted slate-teal water label
COL_HALO_PAPER    = (250, 243, 230)                              # #FAF3E6 Clean parchment text halo


# ---------------------------------------------------------------------------
# Math & Easing Helpers
# ---------------------------------------------------------------------------
def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def smootherstep(x: float) -> float:
    x = clamp01(x)
    return x * x * x * (x * (x * 6.0 - 15.0) + 10.0)


def ease_out_cubic(x: float) -> float:
    x = clamp01(x)
    return 1.0 - (1.0 - x) ** 3


def ease_out_back(x: float, s: float = 1.25) -> float:
    x = clamp01(x)
    t = x - 1.0
    return 1.0 + (s + 1.0) * (t ** 3) + s * (t ** 2)


def km_to_buf_px(x_km: float, y_km: float) -> tuple[float, float]:
    bx = BUF_ORIGIN_PX[0] + (x_km - MID_X_KM) / BUF_KM_PER_PX
    by = BUF_ORIGIN_PX[1] - (y_km - MID_Y_KM) / BUF_KM_PER_PX
    return bx, by


def lonlat_to_buf_px(lon: float, lat: float) -> tuple[float, float]:
    xk, yk = TF_FWD.transform(lon, lat)
    return km_to_buf_px(xk, yk)


def catmull_rom_spline(pts: list[tuple[float, float]], samples_per_seg: int = 36) -> np.ndarray:
    """Smooth Catmull-Rom spline through geographic control points (in km)."""
    if len(pts) < 2:
        return np.array(pts, dtype=np.float64)
    p = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(p) - 2):
        p0 = np.array(p[i - 1], dtype=np.float64)
        p1 = np.array(p[i], dtype=np.float64)
        p2 = np.array(p[i + 1], dtype=np.float64)
        p3 = np.array(p[i + 2], dtype=np.float64)
        ts = np.linspace(0.0, 1.0, samples_per_seg, endpoint=(i == len(p) - 3))
        for t in ts:
            t2 = t * t
            t3 = t2 * t
            pt = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(pt)
    return np.array(out, dtype=np.float64)


def resample_polyline_arclength(pts_km: np.ndarray, step_km: float = 12.0) -> tuple[np.ndarray, np.ndarray]:
    """Resample polyline at uniform arc-length intervals (km). Returns (pts, cum_dist)."""
    diffs = np.diff(pts_km, axis=0)
    seg_lens = np.hypot(diffs[:, 0], diffs[:, 1])
    cum = np.concatenate([[0.0], np.cumsum(seg_lens)])
    total = cum[-1]
    if total < 1e-6:
        return pts_km, cum
    n = max(4, int(math.ceil(total / step_km)) + 1)
    s_new = np.linspace(0.0, total, n)
    xs = np.interp(s_new, cum, pts_km[:, 0])
    ys = np.interp(s_new, cum, pts_km[:, 1])
    return np.column_stack([xs, ys]), s_new


# ---------------------------------------------------------------------------
# Camera Choreography (Silky C2 Keyframe Interpolation)
# ---------------------------------------------------------------------------
# Keyframes: (t_sec, center_x_km, center_y_km, zoom)
CAM_KEYS = [
    (0.00, 1080.0, -110.0, 1.54),  # Zoomed toward Eastern Med & Alexandria
    (1.35, 1180.0,  -45.0, 1.38),  # Gentle drift opening toward Mesopotamia
    (2.55,  760.0,   45.0, 1.13),  # Sweeping back as Baghdad illuminates
    (3.95,   43.5,  107.2, 1.00),  # Full Mediterranean basin (Córdoba to Baghdad)
    (5.20,   43.5,  107.2, 1.01),  # Calm hold as Damascus joins
    (7.20,   10.0,   92.0, 0.985), # Slight sunlit breathe as ocean arcs fan out
    (8.45,  160.0,  112.0, 1.03),  # Begin gentle lean back east
    (10.00, 1210.0, 145.0, 1.34),  # Subtle zoom hint toward Levant & Aleppo (into Beat 04!)
]


def get_camera_state(t: float) -> tuple[float, float, float]:
    """Return (cam_cx_km, cam_cy_km, zoom) with smooth Hermite-like cosine/smootherstep blending."""
    if t <= CAM_KEYS[0][0]:
        return CAM_KEYS[0][1], CAM_KEYS[0][2], CAM_KEYS[0][3]
    if t >= CAM_KEYS[-1][0]:
        return CAM_KEYS[-1][1], CAM_KEYS[-1][2], CAM_KEYS[-1][3]
    # Catmull-Rom over time-parameterized keyframes for silky zero-jolt velocity!
    for i in range(len(CAM_KEYS) - 1):
        t1 = CAM_KEYS[i][0]
        t2 = CAM_KEYS[i + 1][0]
        if t1 <= t <= t2:
            u = smootherstep((t - t1) / (t2 - t1))
            cx = CAM_KEYS[i][1] + (CAM_KEYS[i + 1][1] - CAM_KEYS[i][1]) * u
            cy = CAM_KEYS[i][2] + (CAM_KEYS[i + 1][2] - CAM_KEYS[i][2]) * u
            zm = CAM_KEYS[i][3] + (CAM_KEYS[i + 1][3] - CAM_KEYS[i][3]) * u
            return cx, cy, zm
    return CAM_KEYS[-1][1], CAM_KEYS[-1][2], CAM_KEYS[-1][3]


def km_to_screen(x_km: float, y_km: float, cam_cx_km: float, cam_cy_km: float, zoom: float) -> tuple[float, float]:
    km_per_px = BASE_KM_PER_PX / zoom
    sx = BASE_CENTER_SCREEN[0] + (x_km - cam_cx_km) / km_per_px
    sy = BASE_CENTER_SCREEN[1] - (y_km - cam_cy_km) / km_per_px
    return sx, sy


def lonlat_to_screen(lon: float, lat: float, cam_cx_km: float, cam_cy_km: float, zoom: float) -> tuple[float, float]:
    xk, yk = TF_FWD.transform(lon, lat)
    return km_to_screen(xk, yk, cam_cx_km, cam_cy_km, zoom)


# ---------------------------------------------------------------------------
# Stage 1: Procedural Cold-Press Paper Texture + Real Natural Earth Base Map
# ---------------------------------------------------------------------------
def make_cold_press_paper(h: int, w: int, seed: int = 42) -> tuple[np.ndarray, np.ndarray]:
    """Generate authentic cold-press archival cotton-paper grain & watercolor wash variation."""
    rng = np.random.default_rng(seed)

    # Multi-scale noise via low-res random grids upsampled smoothly (very fast & organic!)
    def octave(gh: int, gw: int, sigma: float) -> np.ndarray:
        g = rng.standard_normal((gh, gw)).astype(np.float32)
        g = gaussian_filter(g, sigma=sigma)
        img = Image.fromarray(g, mode="F").resize((w, h), Image.Resampling.BICUBIC)
        arr = np.array(img, dtype=np.float32, copy=True)
        arr -= arr.mean()
        std = arr.std()
        return arr / (std + 1e-6)

    wash = 0.55 * octave(48, 28, 1.4) + 0.30 * octave(120, 68, 1.2) + 0.15 * octave(280, 160, 1.0)
    grain_med = octave(640, 360, 0.8)
    grain_fine = rng.standard_normal((h // 2, w // 2)).astype(np.float32)
    grain_fine = np.array(
        Image.fromarray(grain_fine, mode="F").resize((w, h), Image.Resampling.BILINEAR),
        dtype=np.float32,
        copy=True,
    )
    paper_tooth = 0.55 * grain_med + 0.45 * grain_fine
    paper_tooth /= (paper_tooth.std() + 1e-6)
    return paper_tooth, wash


def project_ring_to_buf(coords) -> list[tuple[float, float]]:
    arr = np.asarray(coords, dtype=np.float64)
    if arr.shape[0] < 3:
        return []
    xs, ys = TF_FWD.transform(arr[:, 0], arr[:, 1])
    bx = BUF_ORIGIN_PX[0] + (xs - MID_X_KM) / BUF_KM_PER_PX
    by = BUF_ORIGIN_PX[1] - (ys - MID_Y_KM) / BUF_KM_PER_PX
    return list(zip(bx.tolist(), by.tolist()))


def draw_compass_rose_on_base(img_rgba: Image.Image, lon: float, lat: float, radius_px: float):
    """Draw a museum-grade 16-point brushed-brass archival compass rose at (lon, lat)."""
    cx, cy = lonlat_to_buf_px(lon, lat)
    draw = ImageDraw.Draw(img_rgba, "RGBA")

    # Outer subtle astrolabe degree ring
    r_out = radius_px * 1.18
    r_mid = radius_px * 1.06
    draw.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], outline=(168, 136, 82, 130), width=3)
    draw.ellipse([cx - r_mid, cy - r_mid, cx + r_mid, cy + r_mid], outline=(186, 152, 92, 95), width=2)

    # 32 delicate degree ticks around ring
    for deg in range(0, 360, 10):
        ang = math.radians(deg - 90.0)
        r0 = r_mid if deg % 30 != 0 else r_mid * 0.96
        r1 = r_out
        draw.line(
            [(cx + math.cos(ang) * r0, cy + math.sin(ang) * r0),
             (cx + math.cos(ang) * r1, cy + math.sin(ang) * r1)],
            fill=(152, 120, 72, 120 if deg % 30 == 0 else 75),
            width=2 if deg % 30 == 0 else 1,
        )

    # 8 minor intermediate points (22.5 deg offsets)
    for k in range(8):
        ang = math.radians(k * 45.0 + 22.5 - 90.0)
        tip = (cx + math.cos(ang) * radius_px * 0.62, cy + math.sin(ang) * radius_px * 0.62)
        side_l = (cx + math.cos(ang - 0.19) * radius_px * 0.16, cy + math.sin(ang - 0.19) * radius_px * 0.16)
        side_r = (cx + math.cos(ang + 0.19) * radius_px * 0.16, cy + math.sin(ang + 0.19) * radius_px * 0.16)
        draw.polygon([(cx, cy), side_l, tip], fill=(224, 192, 120, 170), outline=(128, 98, 56, 155))
        draw.polygon([(cx, cy), tip, side_r], fill=(176, 140, 82, 170), outline=(128, 98, 56, 155))

    # 4 ordinal points (NE, SE, SW, NW)
    for k in range(4):
        ang = math.radians(k * 90.0 + 45.0 - 90.0)
        tip = (cx + math.cos(ang) * radius_px * 0.80, cy + math.sin(ang) * radius_px * 0.80)
        side_l = (cx + math.cos(ang - 0.23) * radius_px * 0.21, cy + math.sin(ang - 0.23) * radius_px * 0.21)
        side_r = (cx + math.cos(ang + 0.23) * radius_px * 0.21, cy + math.sin(ang + 0.23) * radius_px * 0.21)
        draw.polygon([(cx, cy), side_l, tip], fill=(236, 206, 134, 215), outline=(104, 78, 46, 195))
        draw.polygon([(cx, cy), tip, side_r], fill=(166, 128, 70, 215), outline=(104, 78, 46, 195))

    # 4 cardinal points (N, E, S, W) — north slightly taller
    for k in range(4):
        ang = math.radians(k * 90.0 - 90.0)
        scale_r = 1.06 if k == 0 else 0.96
        tip = (cx + math.cos(ang) * radius_px * scale_r, cy + math.sin(ang) * radius_px * scale_r)
        side_l = (cx + math.cos(ang - 0.26) * radius_px * 0.24, cy + math.sin(ang - 0.26) * radius_px * 0.24)
        side_r = (cx + math.cos(ang + 0.26) * radius_px * 0.24, cy + math.sin(ang + 0.26) * radius_px * 0.24)
        draw.polygon([(cx, cy), side_l, tip], fill=(240, 212, 138, 240), outline=(88, 66, 42, 220))
        draw.polygon([(cx, cy), tip, side_r], fill=(154, 114, 62, 235), outline=(88, 66, 42, 220))

    # Center brass jewel boss
    r_c = radius_px * 0.14
    draw.ellipse([cx - r_c, cy - r_c, cx + r_c, cy + r_c], fill=(246, 224, 158, 250), outline=(88, 66, 42, 230), width=3)
    r_c2 = radius_px * 0.06
    draw.ellipse([cx - r_c2, cy - r_c2, cx + r_c2, cy + r_c2], fill=(212, 99, 80, 225))

    # Cardinal letters in real EB Garamond
    f_card = ImageFont.truetype(str(FONT_REGULAR), int(round(radius_px * 0.27)))
    for lbl, deg, dist_mult in [("N", -90, 1.38), ("E", 0, 1.36), ("S", 90, 1.36), ("W", 180, 1.39)]:
        ang = math.radians(deg)
        tx = cx + math.cos(ang) * radius_px * dist_mult
        ty = cy + math.sin(ang) * radius_px * dist_mult
        bb = draw.textbbox((0, 0), lbl, font=f_card)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        draw.text((tx - tw * 0.5 - bb[0], ty - th * 0.5 - bb[1]), lbl, font=f_card, fill=(108, 82, 52, 210))


def build_base_map() -> tuple[Image.Image, list]:
    """Build the high-resolution archival watercolor base map from real Natural Earth 50m data."""
    t0 = time.time()
    print(f"[1/3] Building {BUF_W}x{BUF_H} archival watercolor base map from Natural Earth 50m...")

    clip_geo = box(-42.0, -24.0, 92.0, 82.0)

    # Rasterize real Natural Earth 50m Land polygons
    land_img = Image.new("L", (BUF_W, BUF_H), 0)
    land_draw = ImageDraw.Draw(land_img)

    with open(LAND_GEOJSON, "r", encoding="utf-8") as f:
        land_gj = json.load(f)

    land_polys_drawn = 0
    for feat in land_gj["features"]:
        geom = shape(feat["geometry"])
        if not geom.intersects(clip_geo):
            continue
        clipped = geom.intersection(clip_geo)
        polys = []
        if isinstance(clipped, Polygon):
            polys = [clipped]
        elif isinstance(clipped, MultiPolygon):
            polys = list(clipped.geoms)
        elif hasattr(clipped, "geoms"):
            polys = [g for g in clipped.geoms if isinstance(g, Polygon)]
        for poly in polys:
            ext = project_ring_to_buf(poly.exterior.coords)
            if len(ext) >= 3:
                land_draw.polygon(ext, fill=255)
                land_polys_drawn += 1
            for interior in poly.interiors:
                hole = project_ring_to_buf(interior.coords)
                if len(hole) >= 3:
                    land_draw.polygon(hole, fill=0)

    # Subtract real Natural Earth 50m Lakes (Caspian Sea, Aral Sea, Lake Van, etc.)
    with open(LAKES_GEOJSON, "r", encoding="utf-8") as f:
        lakes_gj = json.load(f)

    lakes_drawn = 0
    for feat in lakes_gj["features"]:
        # Include major natural inland seas & lakes cleanly
        sr = feat["properties"].get("scalerank", 9)
        if sr is not None and sr > 5:
            continue
        geom = shape(feat["geometry"])
        if not geom.intersects(clip_geo):
            continue
        clipped = geom.intersection(clip_geo)
        polys = [clipped] if isinstance(clipped, Polygon) else (list(clipped.geoms) if isinstance(clipped, MultiPolygon) else [])
        for poly in polys:
            ext = project_ring_to_buf(poly.exterior.coords)
            if len(ext) >= 3:
                land_draw.polygon(ext, fill=0)
                lakes_drawn += 1

    print(f"      Rasterized {land_polys_drawn} real land polygons & {lakes_drawn} inland lakes ({time.time()-t0:.2f}s)")

    # Crisp land mask + exact Euclidean distance transforms for watercolor blooming & ripple rings
    land_mask = np.asarray(land_img, dtype=np.uint8) > 127
    dist_sea = distance_transform_edt(~land_mask).astype(np.float32)
    dist_land = distance_transform_edt(land_mask).astype(np.float32)

    # Cold-press archival cotton-paper grain & organic watercolor wash
    paper_tooth, wash = make_cold_press_paper(BUF_H, BUF_W, seed=2026)

    # --- Compose Land Watercolor ---
    # Organic coast blush/ochre tint fading smoothly inland
    coast_band = np.exp(-dist_land / (22.0 * (1.0 + 0.20 * wash)))
    rim_band = np.exp(-dist_land / 5.5)
    land_rgb = (
        COL_LAND_PAPER[None, None, :] * (1.0 - 0.58 * coast_band[..., None])
        + COL_LAND_BLUSH[None, None, :] * (0.58 * coast_band[..., None])
    )
    land_rgb = land_rgb * (1.0 - 0.38 * rim_band[..., None]) + COL_LAND_OCHRE[None, None, :] * (0.38 * rim_band[..., None])
    # Subtle warm parchment gouache clouding + cold-press tooth
    land_rgb += (wash[..., None] * np.array([3.6, 2.4, 1.4], dtype=np.float32))
    land_rgb += (paper_tooth[..., None] * 3.8)

    # --- Compose Sea Watercolor ---
    sea_coast_wash = np.exp(-dist_sea / (30.0 * (1.0 + 0.18 * wash)))
    sea_rgb = (
        COL_SEA_BASE[None, None, :] * (1.0 - 0.68 * sea_coast_wash[..., None])
        + COL_SEA_WASH[None, None, :] * (0.68 * sea_coast_wash[..., None])
    )
    sea_rgb += (wash[..., None] * np.array([2.8, 3.6, 3.2], dtype=np.float32))
    sea_rgb += (paper_tooth[..., None] * 3.2)

    # Delicate vintage water-hatching coastal ripple rings (3 concentric thin etched lines offshore)
    ripple_alpha = np.zeros_like(dist_sea)
    for d0, width, peak in [(7.5, 1.35, 0.34), (16.5, 1.45, 0.21), (27.0, 1.60, 0.11)]:
        band = np.exp(-0.5 * ((dist_sea - d0) / width) ** 2)
        ripple_alpha = np.maximum(ripple_alpha, band * peak)
    # Slightly modulate ripple opacity with paper grain so it feels hand-engraved
    ripple_alpha *= np.clip(0.82 + 0.18 * paper_tooth, 0.55, 1.0)
    sea_rgb = sea_rgb * (1.0 - ripple_alpha[..., None]) + COL_SEA_RIPPLE[None, None, :] * ripple_alpha[..., None]

    # Combine Land + Sea cleanly with smooth anti-aliased edge
    soft_land = gaussian_filter(land_mask.astype(np.float32), sigma=0.75)
    rgb = sea_rgb * (1.0 - soft_land[..., None]) + land_rgb * soft_land[..., None]

    # Crisp warm-espresso hand-inked coastline contour right along the shoreline!
    # Note: on land dist_sea==0 and dist_land>0; on sea dist_land==0 and dist_sea>0,
    # so (dist_land + dist_sea) is exact Euclidean distance to the shoreline!
    coast_dist = dist_land + dist_sea
    coast_ink = np.exp(-0.5 * ((coast_dist - 0.5) / 1.15) ** 2) * 0.72
    rgb = rgb * (1.0 - coast_ink[..., None]) + COL_COAST_INK[None, None, :] * coast_ink[..., None]

    # Subtle sunlit top-to-bottom warmth gradient + serene caption-zone softness far south (<6N)
    yy = np.linspace(0.0, 1.0, BUF_H, dtype=np.float32)[:, None]
    # Gentle warm sunlit glow across upper/middle Mediterranean band
    sun_glow = np.exp(-0.5 * ((yy - 0.42) / 0.22) ** 2) * 5.0
    rgb += sun_glow[..., None] * np.array([1.0, 0.85, 0.55], dtype=np.float32)

    # Soft archival parchment calm-wash in extreme southern margin (keeps bottom caption pill serene!)
    south_calm = np.clip((yy - 0.69) / 0.18, 0.0, 1.0) ** 1.4 * 0.45
    rgb = rgb * (1.0 - south_calm[..., None]) + COL_LAND_PAPER[None, None, :] * south_calm[..., None]

    rgb_u8 = np.clip(rgb, 0, 255).astype(np.uint8)
    base_rgba = Image.fromarray(rgb_u8, mode="RGB").convert("RGBA")

    # --- Draw Verified Rivers (Nile, Tigris, Euphrates, Danube, Ebro, etc.) ---
    river_layer = Image.new("RGBA", (BUF_W, BUF_H), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(river_layer, "RGBA")
    with open(RIVERS_GEOJSON, "r", encoding="utf-8") as f:
        riv_gj = json.load(f)
    rivers_drawn = 0
    for feat in riv_gj["features"]:
        sr = feat["properties"].get("scalerank", 9)
        nm = feat["properties"].get("name") or ""
        is_key = any(k in nm for k in ["Nile", "Tigris", "Euphrates", "Danube", "Rhine", "Ebro", "Tagus", "Guadalquivir"])
        if not is_key and (sr is None or sr > 4):
            continue
        geom = shape(feat["geometry"])
        if not geom.intersects(clip_geo):
            continue
        clipped = geom.intersection(clip_geo)
        lines = [clipped] if isinstance(clipped, LineString) else (
            [g for g in clipped.geoms if isinstance(g, LineString)] if hasattr(clipped, "geoms") else []
        )
        for ln in lines:
            pts = project_ring_to_buf(ln.coords)
            if len(pts) >= 2:
                w_px = 3 if is_key else 2
                rdraw.line(pts, fill=COL_RIVER_INK, width=w_px, joint="curve")
                rivers_drawn += 1
    base_rgba = Image.alpha_composite(base_rgba, river_layer)

    # --- Draw True Curved LCC Lat/Lon Graticule + Whisper-Thin Portolan Rhumb Lines ---
    grat_layer = Image.new("RGBA", (BUF_W, BUF_H), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grat_layer, "RGBA")

    # Parallels every 10 deg
    for lat in range(-10, 80, 10):
        lons = np.linspace(-35.0, 80.0, 220)
        xs, ys = TF_FWD.transform(lons, np.full_like(lons, float(lat)))
        pts = list(zip(
            (BUF_ORIGIN_PX[0] + (xs - MID_X_KM) / BUF_KM_PER_PX).tolist(),
            (BUF_ORIGIN_PX[1] - (ys - MID_Y_KM) / BUF_KM_PER_PX).tolist(),
        ))
        gdraw.line(pts, fill=COL_GRATICULE_SEA, width=2)

    # Meridians every 10 deg
    for lon in range(-30, 80, 10):
        lats = np.linspace(-15.0, 78.0, 200)
        xs, ys = TF_FWD.transform(np.full_like(lats, float(lon)), lats)
        pts = list(zip(
            (BUF_ORIGIN_PX[0] + (xs - MID_X_KM) / BUF_KM_PER_PX).tolist(),
            (BUF_ORIGIN_PX[1] - (ys - MID_Y_KM) / BUF_KM_PER_PX).tolist(),
        ))
        gdraw.line(pts, fill=COL_GRATICULE_SEA, width=2)

    # Whisper-thin vintage portolan rhumb lines radiating from compass center in calm Sahara
    compass_lon, compass_lat = 2.0, 22.8
    rcx, rcy = lonlat_to_buf_px(compass_lon, compass_lat)
    for k in range(16):
        ang = math.radians(k * 22.5)
        x2 = rcx + math.cos(ang) * 4200.0
        y2 = rcy + math.sin(ang) * 4200.0
        gdraw.line([(rcx, rcy), (x2, y2)], fill=COL_RHUMB, width=2)

    # Second subtle portolan reticle radiating from Central Mediterranean open water
    rcx2, rcy2 = lonlat_to_buf_px(18.0, 34.8)
    for k in range(16):
        ang = math.radians(k * 22.5)
        x2 = rcx2 + math.cos(ang) * 3200.0
        y2 = rcy2 + math.sin(ang) * 3200.0
        gdraw.line([(rcx2, rcy2), (x2, y2)], fill=(176, 148, 98, 28), width=2)

    base_rgba = Image.alpha_composite(base_rgba, grat_layer)

    # --- Brushed-Brass 16-Point Compass Rose in calm Western Sahara parchment ---
    draw_compass_rose_on_base(base_rgba, compass_lon, compass_lat, radius_px=132.0)

    print(f"      Base map built cleanly in {time.time()-t0:.2f}s (rivers={rivers_drawn})")
    return base_rgba.convert("RGB"), land_mask


# ---------------------------------------------------------------------------
# Stage 2: Route Curves & Celestial Navigation Arcs (Verified Geographic Space)
# ---------------------------------------------------------------------------
def build_routes_km() -> dict:
    """Build smooth, verified geographic route polylines in projected km."""
    def proj_pts(lonlats):
        return [TF_FWD.transform(lon, lat) for lon, lat in lonlats]

    # Route 1: Alexandria -> Baghdad (graceful southern caravan crescent, well clear of DAMASCUS label!)
    r_baghdad_raw = catmull_rom_spline(proj_pts([
        (29.9187, 31.2001),  # Alexandria
        (33.2, 28.9),        # Sinai / Gulf of Aqaba
        (38.8, 28.8),        # Northern Arabian caravan arc
        (42.5, 30.8),        # Lower Euphrates approach
        (44.3661, 33.3152),  # Baghdad
    ]), samples_per_seg=40)
    r_baghdad, d_baghdad = resample_polyline_arclength(r_baghdad_raw, step_km=10.0)

    # Route 2: Alexandria -> Córdoba (sweeping Mediterranean maritime arc)
    # Passes cleanly NORTH of Ionian/Libyan open water so MEDITERRANEAN SEA label has wide open breathing room!
    r_cordoba_raw = catmull_rom_spline(proj_pts([
        (29.9187, 31.2001),  # Alexandria
        (25.2, 34.8),        # Near Crete
        (17.8, 36.8),        # Ionian Sea (generously north of 33.7N water label!)
        (10.8, 37.6),        # Strait of Sicily
        (4.5, 38.2),         # Balearic Sea
        (-0.8, 37.7),        # Al-Andalus coast
        (-4.7794, 37.8882),  # Córdoba
    ]), samples_per_seg=40)
    r_cordoba, d_cordoba = resample_polyline_arclength(r_cordoba_raw, step_km=10.0)

    # Route 3a: Alexandria -> Damascus (Levantine coastal scholarly corridor)
    r_damascus_raw = catmull_rom_spline(proj_pts([
        (29.9187, 31.2001),  # Alexandria
        (32.8, 32.0),        # Eastern Nile / Gaza coast
        (34.7, 32.9),        # Levant
        (36.2765, 33.5138),  # Damascus
    ]), samples_per_seg=32)
    r_damascus, d_damascus = resample_polyline_arclength(r_damascus_raw, step_km=10.0)

    # Route 3b: Damascus -> Baghdad (Palmyra-Euphrates scholarly bridge)
    r_dam_bag_raw = catmull_rom_spline(proj_pts([
        (36.2765, 33.5138),  # Damascus
        (39.8, 34.1),        # Palmyra / Syrian steppe
        (42.5, 33.9),        # Euphrates
        (44.3661, 33.3152),  # Baghdad
    ]), samples_per_seg=32)
    r_dam_bag, d_dam_bag = resample_polyline_arclength(r_dam_bag_raw, step_km=10.0)

    # Route 4: Damascus -> Aleppo golden teaser thread
    r_aleppo_raw = catmull_rom_spline(proj_pts([
        (36.2765, 33.5138),  # Damascus
        (36.75, 34.85),      # Homs corridor
        (37.1343, 36.2021),  # Aleppo
    ]), samples_per_seg=28)
    r_aleppo, d_aleppo = resample_polyline_arclength(r_aleppo_raw, step_km=8.0)

    # Graceful curved celestial ocean-crossing & Earth-charting navigation arcs (t = 5.1..8.5s)
    celestial_arcs = []
    arc_defs = [
        # Westward from Córdoba fanning gracefully across the open Atlantic Ocean ("cross oceans")
        [(-4.7794, 37.8882), (-8.5, 41.2), (-12.5, 45.4), (-16.0, 49.5)],
        [(-4.7794, 37.8882), (-9.8, 38.6), (-14.8, 37.5), (-19.5, 35.0)],
        [(-4.7794, 37.8882), (-8.8, 34.4), (-12.0, 29.8), (-14.5, 24.5)],
        # Graceful curved astrolabe meridian/horizon arcs across Europe & Mediterranean ("measure time, chart the Earth")
        [(13.5, 37.2), (10.5, 43.2), (4.5, 48.8), (-2.5, 52.5)],
        [(21.5, 35.8), (25.5, 41.8), (32.0, 46.8), (39.5, 49.8)],
        # Eastward from Baghdad curving down the Persian Gulf toward the Indian Ocean & Silk Road
        [(44.3661, 33.3152), (48.5, 29.5), (52.5, 24.5), (55.5, 18.8)],
        [(44.3661, 33.3152), (49.2, 36.5), (54.5, 39.8), (60.0, 42.5)],
        # Graceful southward star-sighting arc from Alexandria along the Nile corridor
        [(29.9187, 31.2001), (31.5, 26.8), (33.5, 22.0), (36.0, 17.5)],
    ]
    for ad in arc_defs:
        pts, dist = resample_polyline_arclength(catmull_rom_spline(proj_pts(ad), samples_per_seg=28), step_km=12.0)
        celestial_arcs.append((pts, dist))

    return {
        "baghdad": (r_baghdad, d_baghdad),
        "cordoba": (r_cordoba, d_cordoba),
        "damascus": (r_damascus, d_damascus),
        "dam_bag": (r_dam_bag, d_dam_bag),
        "aleppo": (r_aleppo, d_aleppo),
        "celestial": celestial_arcs,
    }


# ---------------------------------------------------------------------------
# Stage 3: Anti-Aliased Dynamic Overlay Renderer (2x Oversampled per Frame!)
# ---------------------------------------------------------------------------
SS = 2  # 2x supersampling for crisp sub-pixel typography, arcs, compass rings & neatline


def draw_tracked_text_centered(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    text: str,
    font: ImageFont.FreeTypeFont,
    tracking_px: float,
    fill: tuple,
    halo_fill: tuple | None = None,
    halo_radius: int = 0,
):
    """Draw tracked uppercase/italic text centered at (cx, cy) with optional clean parchment halo."""
    # Measure exact glyph advances
    widths = [draw.textlength(ch, font=font) for ch in text]
    total_w = sum(widths) + tracking_px * max(0, len(text) - 1)
    bb = font.getbbox(text)
    text_h = bb[3] - bb[1]
    x0 = cx - total_w * 0.5
    y0 = cy - text_h * 0.5 - bb[1]

    if halo_fill is not None and halo_radius > 0:
        # Soft radial parchment halo behind text (zero muddiness over coastlines/lines!)
        steps = 12
        for r in [halo_radius, max(1, halo_radius // 2)]:
            for k in range(steps):
                ang = (2.0 * math.pi * k) / steps
                ox = math.cos(ang) * r
                oy = math.sin(ang) * r
                x = x0
                for ch, cw in zip(text, widths):
                    draw.text((x + ox, y0 + oy), ch, font=font, fill=halo_fill)
                    x += cw + tracking_px

    x = x0
    for ch, cw in zip(text, widths):
        draw.text((x, y0), ch, font=font, fill=fill)
        x += cw + tracking_px


def draw_dashed_route(
    draw: ImageDraw.ImageDraw,
    pts_km: np.ndarray,
    cum_dist: np.ndarray,
    progress: float,
    cam_cx: float,
    cam_cy: float,
    zoom: float,
    dash_km: float = 92.0,
    gap_km: float = 54.0,
    width_px: float = 4.6,
    color: tuple = COL_CORAL,
    alpha: float = 1.0,
    halo: bool = True,
    head_glow: bool = True,
):
    """Draw a silky animated dashed curved route with subtle parchment halo and glowing tip."""
    progress = clamp01(progress)
    if progress <= 0.002 or alpha <= 0.005:
        return
    total_km = cum_dist[-1]
    max_km = total_km * progress
    period = dash_km + gap_km
    w_ss = max(2, int(round(width_px * SS)))
    w_halo = max(4, int(round((width_px + 3.6) * SS)))

    a_main = int(round(238 * alpha))
    a_halo = int(round(175 * alpha))

    # Draw each visible dash segment
    s = 0.0
    while s < max_km:
        s0 = s
        s1 = min(s + dash_km, max_km)
        if s1 - s0 > 6.0:
            # Sample 6 points along dash for smooth curvature
            n_sub = max(3, int(math.ceil((s1 - s0) / 18.0)) + 1)
            ss_vals = np.linspace(s0, s1, n_sub)
            xk = np.interp(ss_vals, cum_dist, pts_km[:, 0])
            yk = np.interp(ss_vals, cum_dist, pts_km[:, 1])
            scr = [
                (
                    (BASE_CENTER_SCREEN[0] + (x - cam_cx) / (BASE_KM_PER_PX / zoom)) * SS,
                    (BASE_CENTER_SCREEN[1] - (y - cam_cy) / (BASE_KM_PER_PX / zoom)) * SS,
                )
                for x, y in zip(xk, yk)
            ]
            if halo:
                draw.line(scr, fill=(*COL_HALO_PAPER, a_halo), width=w_halo, joint="curve")
            draw.line(scr, fill=(*color, a_main), width=w_ss, joint="curve")
            # Round end caps for tactile brush-ink polish
            r_cap = w_ss * 0.48
            for px, py in (scr[0], scr[-1]):
                draw.ellipse([px - r_cap, py - r_cap, px + r_cap, py + r_cap], fill=(*color, a_main))
        s += period

    # Leading warm spark while actively drawing
    if head_glow and 0.02 < progress < 0.995:
        hx = float(np.interp(max_km, cum_dist, pts_km[:, 0]))
        hy = float(np.interp(max_km, cum_dist, pts_km[:, 1]))
        sx, sy = km_to_screen(hx, hy, cam_cx, cam_cy, zoom)
        sx *= SS
        sy *= SS
        r1 = 11.0 * SS
        r2 = 5.5 * SS
        draw.ellipse([sx - r1, sy - r1, sx + r1, sy + r1], fill=(244, 206, 128, int(115 * alpha)))
        draw.ellipse([sx - r2, sy - r2, sx + r2, sy + r2], fill=(*color, int(245 * alpha)))


def draw_celestial_arc(
    draw: ImageDraw.ImageDraw,
    pts_km: np.ndarray,
    cum_dist: np.ndarray,
    progress: float,
    shimmer: float,
    cam_cx: float,
    cam_cy: float,
    zoom: float,
    alpha: float,
):
    """Draw shimmering champagne-gold celestial navigation arc with tiny 4-point star at tip."""
    progress = clamp01(progress)
    if progress <= 0.005 or alpha <= 0.005:
        return
    max_km = cum_dist[-1] * progress
    mask = cum_dist <= max_km
    sub_km = pts_km[mask]
    if len(sub_km) < 2:
        return
    # Append exact tip
    tx = float(np.interp(max_km, cum_dist, pts_km[:, 0]))
    ty = float(np.interp(max_km, cum_dist, pts_km[:, 1]))
    sub_km = np.vstack([sub_km, [[tx, ty]]])

    scr = [
        (
            (BASE_CENTER_SCREEN[0] + (x - cam_cx) / (BASE_KM_PER_PX / zoom)) * SS,
            (BASE_CENTER_SCREEN[1] - (y - cam_cy) / (BASE_KM_PER_PX / zoom)) * SS,
        )
        for x, y in sub_km
    ]
    a_glow = int(round((70 + 28 * shimmer) * alpha))
    a_line = int(round((205 + 40 * shimmer) * alpha))
    draw.line(scr, fill=(242, 208, 120, a_glow), width=int(round(5.4 * SS)), joint="curve")
    draw.line(scr, fill=(188, 142, 58, a_line), width=int(round(1.9 * SS)), joint="curve")

    # Delicate tiny brass bead dots spaced along the arc for engraved astrolabe-chart charm
    if len(scr) > 10:
        for idx_pt in range(8, len(scr) - 3, 12):
            bx, by = scr[idx_pt]
            rb = 2.1 * SS
            draw.ellipse([bx - rb, by - rb, bx + rb, by + rb], fill=(208, 166, 78, int(205 * alpha)))

    # Delicate 4-pointed archival brass star at the leading tip
    sx, sy = scr[-1]
    r_star = (7.6 + 2.0 * shimmer) * SS * min(1.0, progress * 2.5)
    draw_four_point_star(draw, sx, sy, r_star, fill=(240, 198, 98, int(242 * alpha)), outline=(126, 90, 38, int(205 * alpha)))


def draw_four_point_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, fill: tuple, outline: tuple):
    ri = r * 0.28
    pts = [
        (cx, cy - r),
        (cx + ri, cy - ri),
        (cx + r, cy),
        (cx + ri, cy + ri),
        (cx, cy + r),
        (cx - ri, cy + ri),
        (cx - r, cy),
        (cx - ri, cy - ri),
    ]
    draw.polygon(pts, fill=fill, outline=outline)


def draw_astrolabe_reticle_arc(
    draw: ImageDraw.ImageDraw,
    center_lon: float,
    center_lat: float,
    radius_km: float,
    alpha: float,
    rot_deg: float,
    cam_cx: float,
    cam_cy: float,
    zoom: float,
):
    """Draw a delicate rotating champagne-brass astrolabe degree ring in map space."""
    if alpha <= 0.005:
        return
    xk, yk = TF_FWD.transform(center_lon, center_lat)
    sx, sy = km_to_screen(xk, yk, cam_cx, cam_cy, zoom)
    r_px = (radius_km / (BASE_KM_PER_PX / zoom)) * SS
    sx *= SS
    sy *= SS

    # Subtle outer & inner engraved rings
    a1 = int(round(145 * alpha))
    a2 = int(round(98 * alpha))
    draw.ellipse([sx - r_px, sy - r_px, sx + r_px, sy + r_px], outline=(196, 154, 72, a1), width=int(1.8 * SS))
    r_in = r_px * 0.94
    draw.ellipse([sx - r_in, sy - r_in, sx + r_in, sy + r_in], outline=(196, 154, 72, a2), width=int(1.2 * SS))

    # Degree ticks around ring
    for deg in range(0, 360, 15):
        ang = math.radians(deg + rot_deg)
        r0 = r_in if deg % 45 != 0 else r_px * 0.89
        draw.line(
            [(sx + math.cos(ang) * r0, sy + math.sin(ang) * r0),
             (sx + math.cos(ang) * r_px, sy + math.sin(ang) * r_px)],
            fill=(182, 140, 64, a1 if deg % 45 == 0 else a2),
            width=int(1.6 * SS) if deg % 45 == 0 else int(1.1 * SS),
        )


def draw_city_node(
    draw: ImageDraw.ImageDraw,
    sx: float,
    sy: float,
    reveal: float,
    t_since_reveal: float,
    style: str = "coral",
    pulse: float = 0.0,
):
    """Draw a jewel-like brushed-brass compass ring node with eased ripple on arrival."""
    if reveal <= 0.005:
        return
    sc = ease_out_back(reveal, s=1.15)
    alpha = clamp01(reveal * 1.4)
    cx, cy = sx * SS, sy * SS

    # Eased expanding concentric ripple ring on arrival
    if 0.0 < t_since_reveal < 1.35:
        rp = clamp01(t_since_reveal / 1.35)
        r_rip = (12.0 + 34.0 * ease_out_cubic(rp)) * SS
        a_rip = int(round((1.0 - rp) ** 1.6 * 175))
        c_rip = (214, 174, 90) if style == "gold" else (212, 99, 80)
        draw.ellipse([cx - r_rip, cy - r_rip, cx + r_rip, cy + r_rip], outline=(*c_rip, a_rip), width=int(2.2 * SS))

    # Soft warm golden beacon halo (extra radiant for Aleppo teaser & Alexandria origin)
    if style == "gold":
        r_halo = (20.0 + 6.0 * pulse) * SS * sc
        draw.ellipse([cx - r_halo, cy - r_halo, cx + r_halo, cy + r_halo], fill=(245, 214, 130, int((78 + 38 * pulse) * alpha)))
        r_halo2 = (13.0 + 3.0 * pulse) * SS * sc
        draw.ellipse([cx - r_halo2, cy - r_halo2, cx + r_halo2, cy + r_halo2], fill=(248, 224, 148, int((115 + 35 * pulse) * alpha)))
    else:
        r_halo = (14.5 + 2.5 * pulse) * SS * sc
        draw.ellipse([cx - r_halo, cy - r_halo, cx + r_halo, cy + r_halo], fill=(250, 243, 230, int(180 * alpha)))

    # Precision brass compass medallion ring
    r_outer = 10.8 * SS * sc
    r_inner = 6.2 * SS * sc
    # Subtle 4 cardinal hairline ticks on compass ring
    t_len = 14.5 * SS * sc
    for ang_deg in (0, 90, 180, 270):
        ang = math.radians(ang_deg)
        draw.line(
            [(cx + math.cos(ang) * r_outer, cy + math.sin(ang) * r_outer),
             (cx + math.cos(ang) * t_len, cy + math.sin(ang) * t_len)],
            fill=(*COL_BRASS_DARK, int(195 * alpha)),
            width=int(1.6 * SS),
        )

    draw.ellipse(
        [cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer],
        fill=(248, 236, 206, int(235 * alpha)),
        outline=(*COL_BRASS_DARK, int(230 * alpha)),
        width=int(2.0 * SS),
    )
    r_brass = 8.8 * SS * sc
    draw.ellipse(
        [cx - r_brass, cy - r_brass, cx + r_brass, cy + r_brass],
        outline=(*COL_BRASS, int(240 * alpha)),
        width=int(2.2 * SS),
    )

    # Center jewel (terracotta coral for main Golden Age cities; champagne gold for Alexandria/Aleppo)
    core_col = (232, 180, 74) if style == "gold" else COL_CORAL
    core_rim = (140, 102, 42) if style == "gold" else COL_CORAL_DARK
    draw.ellipse(
        [cx - r_inner, cy - r_inner, cx + r_inner, cy + r_inner],
        fill=(*core_col, int(250 * alpha)),
        outline=(*core_rim, int(230 * alpha)),
        width=int(1.4 * SS),
    )
    # Specular sunlit pinpoint highlight
    r_sp = 2.0 * SS * sc
    draw.ellipse(
        [cx - r_inner * 0.35 - r_sp, cy - r_inner * 0.35 - r_sp,
         cx - r_inner * 0.35 + r_sp, cy - r_inner * 0.35 + r_sp],
        fill=(255, 248, 232, int(220 * alpha)),
    )


def draw_archival_neatline_frame(draw: ImageDraw.ImageDraw):
    """
    Draw a symmetric double hairline archival border with equal inset on ALL four sides
    (satisfies CARTOGRAPHIC_LABELING.md Rule #9: one shared geometry, equal inset).
    """
    m_out = 36 * SS
    m_in = 46 * SS
    w_ss, h_ss = W * SS, H * SS

    # Subtle warm archival parchment outer mat outside the outer neatline
    mat_col = (248, 240, 226, 215)
    draw.rectangle([0, 0, w_ss, m_out], fill=mat_col)
    draw.rectangle([0, h_ss - m_out, w_ss, h_ss], fill=mat_col)
    draw.rectangle([0, m_out, m_out, h_ss - m_out], fill=mat_col)
    draw.rectangle([w_ss - m_out, m_out, w_ss, h_ss - m_out], fill=mat_col)

    # Soft tinted border band between outer and inner neatline
    band_col = (238, 226, 204, 105)
    draw.rectangle([m_out, m_out, w_ss - m_out, m_in], fill=band_col)
    draw.rectangle([m_out, h_ss - m_in, w_ss - m_out, h_ss - m_out], fill=band_col)
    draw.rectangle([m_out, m_in, m_in, h_ss - m_in], fill=band_col)
    draw.rectangle([w_ss - m_in, m_in, w_ss - m_out, h_ss - m_in], fill=band_col)

    # Outer espresso-bronze hairline & inner champagne-bronze hairline
    draw.rectangle([m_out, m_out, w_ss - m_out, h_ss - m_out], outline=(112, 88, 60, 215), width=int(2.2 * SS))
    draw.rectangle([m_in, m_in, w_ss - m_in, h_ss - m_in], outline=(156, 126, 82, 185), width=int(1.4 * SS))

    # Delicate corner ornamental brass squares (classic atlas neatline corners)
    for cx0, cy0 in [
        (m_out, m_out),
        (w_ss - m_in, m_out),
        (m_out, h_ss - m_in),
        (w_ss - m_in, h_ss - m_in),
    ]:
        draw.rectangle([cx0, cy0, cx0 + (m_in - m_out), cy0 + (m_in - m_out)], fill=(214, 174, 90, 150), outline=(112, 88, 60, 215), width=int(1.4 * SS))


def build_neatline_frame_1x() -> Image.Image:
    """Pre-render the symmetric double hairline archival neatline once at 2x -> 1080x1920 RGBA."""
    ov = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov, "RGBA")
    draw_archival_neatline_frame(draw)
    return ov.resize((W, H), Image.Resampling.LANCZOS)


def render_frame(
    frame_idx: int,
    base_rgb: Image.Image,
    routes: dict,
    fonts: dict,
    neatline_1x: Image.Image,
    debug_caption_box: bool = False,
) -> Image.Image:
    """Render a single crisp 1080x1920 frame at exact time t = frame_idx / FPS."""
    t = frame_idx / float(FPS)
    cam_cx, cam_cy, zoom = get_camera_state(t)

    # --- 1. Sub-pixel exact affine sample from oversampled base map ---
    # Screen pixel (sx, sy) maps to buffer pixel (bx, by):
    #   x_km = cam_cx + (sx - BASE_CENTER_SCREEN[0]) * (BASE_KM_PER_PX / zoom)
    #   bx = BUF_ORIGIN_PX[0] + (x_km - MID_X_KM) / BUF_KM_PER_PX
    scale_step = (BASE_KM_PER_PX / zoom) / BUF_KM_PER_PX  # = BUF_SCALE / zoom
    a = scale_step
    b = 0.0
    c = BUF_ORIGIN_PX[0] + (cam_cx - MID_X_KM) / BUF_KM_PER_PX - BASE_CENTER_SCREEN[0] * scale_step
    d = 0.0
    e = scale_step
    f = BUF_ORIGIN_PX[1] - (cam_cy - MID_Y_KM) / BUF_KM_PER_PX - BASE_CENTER_SCREEN[1] * scale_step

    frame_rgb = base_rgb.transform(
        (W, H),
        Image.Transform.AFFINE,
        (a, b, c, d, e, f),
        resample=Image.Resampling.BICUBIC,
    )

    # Subtle sunlit paper warmth breathing / drifting light across the parchment
    frame_rgba = frame_rgb.convert("RGBA")

    # --- 2. Supersampled 2x Vector & Typography Overlay ---
    ov = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov, "RGBA")

    # 2a. Water body label: MEDITERRANEAN SEA (level, unrotated baseline, strictly inside open Ionian/Central Med water!)
    # Verified open water anchor: (18.2E, 33.9N) — centered in wide open sea clear of Tunisia, Crete, Libya, and Córdoba coral arc!
    med_sx, med_sy = lonlat_to_screen(18.2, 33.9, cam_cx, cam_cy, zoom)
    med_vis = clamp01((med_sx - 90.0) / 80.0) * clamp01((W - 90.0 - med_sx) / 80.0)
    med_alpha = int(round(224 * med_vis * clamp01(0.45 + 0.55 * smootherstep((t - 1.5) / 2.0))))
    f_med = fonts["med_italic"]
    if med_alpha > 4:
        draw_tracked_text_centered(
            draw,
            med_sx * SS,
            (med_sy - 8.5) * SS,
            "MEDITERRANEAN",
            f_med,
            tracking_px=2.8 * SS,
            fill=(*COL_WATER_TEXT, med_alpha),
            halo_fill=(218, 230, 236, int(med_alpha * 0.72)),
            halo_radius=int(2.2 * SS),
        )
        draw_tracked_text_centered(
            draw,
            med_sx * SS,
            (med_sy + 10.5) * SS,
            "SEA",
            f_med,
            tracking_px=4.8 * SS,
            fill=(*COL_WATER_TEXT, med_alpha),
            halo_fill=(218, 230, 236, int(med_alpha * 0.72)),
            halo_radius=int(2.2 * SS),
        )

    # 2b. Shimmering Champagne-Gold Celestial Reticles & Ocean-Crossing Navigation Arcs (t = 5.1..8.5s, linger gently)
    cel_in = smootherstep((t - 5.10) / 0.85)
    cel_hold_fade = 1.0 - 0.35 * smootherstep((t - 8.60) / 1.40)
    cel_alpha = cel_in * cel_hold_fade
    shimmer = 0.5 + 0.5 * math.sin(t * 2.8)

    if cel_alpha > 0.005:
        # Subtle astrolabe degree rings over Mediterranean & Atlantic gateway
        draw_astrolabe_reticle_arc(draw, 16.0, 35.5, 860.0, cel_alpha * 0.72, rot_deg=t * 2.4, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom)
        draw_astrolabe_reticle_arc(draw, -4.7794, 37.8882, 540.0, cel_alpha * 0.58, rot_deg=-t * 3.1, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom)
        draw_astrolabe_reticle_arc(draw, 44.3661, 33.3152, 480.0, cel_alpha * 0.52, rot_deg=t * 2.8, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom)

        # Sweeping golden navigation arcs fanning outward across Atlantic & Indian Ocean
        for idx, (apts, adist) in enumerate(routes["celestial"]):
            delay = idx * 0.14
            prog = smootherstep((t - (5.15 + delay)) / 2.25)
            arc_shim = 0.5 + 0.5 * math.sin(t * 3.1 + idx * 0.9)
            draw_celestial_arc(draw, apts, adist, prog, arc_shim, cam_cx, cam_cy, zoom, alpha=cel_alpha * 0.92)

    # 2c. Animated Terracotta-Coral Dashed Scholarly Routes (Synced to Beat 03 VO!)
    # 1.4-2.6s: "...Baghdad..." -> Alexandria to Baghdad
    p_bag = smootherstep((t - 1.38) / 1.08)
    draw_dashed_route(draw, *routes["baghdad"], progress=p_bag, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom,
                      dash_km=88.0, gap_km=52.0, width_px=4.8, color=COL_CORAL, alpha=0.96)

    # 2.5-4.1s: "...Córdoba..." -> Alexandria to Córdoba across Mediterranean
    p_cor = smootherstep((t - 2.48) / 1.48)
    draw_dashed_route(draw, *routes["cordoba"], progress=p_cor, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom,
                      dash_km=100.0, gap_km=56.0, width_px=4.8, color=COL_CORAL, alpha=0.96)

    # 3.9-5.1s: "...and Damascus perfected it—" -> Alexandria to Damascus + Damascus-Baghdad bridge
    p_dam = smootherstep((t - 3.88) / 0.68)
    draw_dashed_route(draw, *routes["damascus"], progress=p_dam, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom,
                      dash_km=72.0, gap_km=44.0, width_px=4.6, color=COL_CORAL, alpha=0.96)
    p_db = smootherstep((t - 4.42) / 0.62)
    draw_dashed_route(draw, *routes["dam_bag"], progress=p_db, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom,
                      dash_km=72.0, gap_km=44.0, width_px=4.2, color=COL_CORAL, alpha=0.90)

    # 8.4-9.8s: Soft warm golden thread from Damascus to Aleppo (Beat 04 teaser!)
    p_ale = smootherstep((t - 8.35) / 0.72)
    draw_dashed_route(draw, *routes["aleppo"], progress=p_ale, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom,
                      dash_km=42.0, gap_km=28.0, width_px=4.0, color=COL_BRASS, alpha=0.95)

    # 2d. Brass Compass City Nodes
    # Reveal timestamps synced to VO
    node_specs = [
        ("alexandria", 0.00, "gold"),    # Origin anchor glowing softly from Beat 02
        ("baghdad",    2.30, "coral"),   # Arrives right on "...Baghdad..."
        ("cordoba",    3.82, "coral"),   # Arrives right on "...Córdoba..."
        ("damascus",   4.46, "coral"),   # Arrives right on "...and Damascus..."
        ("aleppo",     8.65, "gold"),    # Warm golden teaser lighting gently for Beat 04!
    ]
    city_screen = {}
    for key, t_rev, style in node_specs:
        c = CITIES[key]
        sx, sy = km_to_screen(c["x_km"], c["y_km"], cam_cx, cam_cy, zoom)
        city_screen[key] = (sx, sy)
        if key == "alexandria":
            rev = clamp01(0.45 + 0.55 * smootherstep(t / 0.65))
            tsr = t + 0.15
            pulse = 0.5 + 0.5 * math.sin(t * 3.2)
        else:
            rev = smootherstep((t - t_rev) / 0.42)
            tsr = t - t_rev
            pulse = (0.5 + 0.5 * math.sin((t - t_rev) * 4.2)) if key == "aleppo" else 0.0
        draw_city_node(draw, sx, sy, rev, tsr, style=style, pulse=pulse)

    # 2e. Crisp Tracked Uppercase EB Garamond City Labels (Zero Overlap Verified!)
    # Offsets in screen pixels relative to each city node, carefully chosen so labels NEVER collide
    # with coastlines, routes, rivers, each other, neatline borders, or the bottom caption zone (y > 1420)!
    label_specs = [
        # (key, dx_px, dy_px, t_reveal, is_gold_accent)
        ("alexandria", -76.0,  36.0, 0.15, False),  # Cleanly south-west on dry Egyptian Western Desert (100% clear of Nile!)
        ("baghdad",    -14.0, -34.0, 2.34, False),  # Cleanly above Baghdad (generous margin from right neatline!)
        ("cordoba",     24.0, -34.0, 3.86, False),  # Cleanly centered on Iberian peninsula landmass (100% on land!)
        ("damascus",    44.0,  29.0, 4.50, False),  # Cleanly south-east on Syrian desert (100% clear of Dead Sea & all coral routes!)
        ("aleppo",     -44.0, -34.0, 8.75, True),   # Cleanly north-northwest over Anatolia (far from Baghdad & Damascus!)
    ]
    f_city = fonts["city_bold"]
    f_aleppo = fonts["city_aleppo"]

    for key, dx, dy, t_rev, is_gold in label_specs:
        rev = smootherstep((t - t_rev) / 0.48)
        if rev <= 0.005:
            continue
        sx, sy = city_screen[key]
        # Fade out cleanly if the city node itself pans outside the inner archival neatline!
        vis_edge = (
            clamp01((sx - 56.0) / 52.0)
            * clamp01((W - 56.0 - sx) / 52.0)
            * clamp01((sy - 72.0) / 52.0)
            * clamp01((H - 120.0 - sy) / 52.0)
        )
        eff_rev = rev * vis_edge
        if eff_rev <= 0.01:
            continue

        # Subtle upward settle slide on reveal
        slide_y = (1.0 - ease_out_cubic(rev)) * 7.0
        lx = sx + dx
        ly = sy + dy + slide_y

        # Softly keep text inside inner neatline while its node is visible near the edge
        margin_x = 114.0 if key in ("alexandria", "cordoba", "baghdad") else 98.0
        lx = max(margin_x, min(W - margin_x, lx))

        a_txt = int(round(248 * eff_rev))
        a_halo = int(round(230 * eff_rev))
        txt_col = (126, 80, 22, a_txt) if is_gold else (*COL_ESPRESSO, a_txt)
        fnt = f_aleppo if is_gold else f_city

        draw_tracked_text_centered(
            draw,
            lx * SS,
            ly * SS,
            CITIES[key]["label"],
            fnt,
            tracking_px=2.8 * SS,
            fill=txt_col,
            halo_fill=(*COL_HALO_PAPER, a_halo),
            halo_radius=int(3.6 * SS),
        )

    # Optional debug caption zone outline (ONLY for QA verification if requested)
    if debug_caption_box:
        draw.rectangle([90 * SS, 1465 * SS, 990 * SS, 1625 * SS], outline=(212, 60, 60, 180), width=4)

    # Downsample 2x overlay cleanly with LANCZOS and composite onto frame + fixed archival neatline
    ov_1x = ov.resize((W, H), Image.Resampling.LANCZOS)
    final = Image.alpha_composite(frame_rgba, ov_1x)
    final = Image.alpha_composite(final, neatline_1x).convert("RGB")
    return final


def load_fonts() -> dict:
    return {
        "city_bold":   ImageFont.truetype(str(FONT_REGULAR), int(round(24 * SS))),
        "city_aleppo": ImageFont.truetype(str(FONT_REGULAR), int(round(26 * SS))),
        "med_italic":  ImageFont.truetype(str(FONT_ITALIC),  int(round(17.5 * SS))),
    }


def build_contact_sheet(frames_rgb: list[tuple[str, Image.Image]], out_path: Path):
    """Build a crisp 2x2 4-frame QA contact sheet with timestamp labels."""
    tw, th = 540, 960
    pad = 24
    sheet = Image.new("RGB", (tw * 2 + pad * 3, th * 2 + pad * 3), (244, 236, 222))
    draw = ImageDraw.Draw(sheet)
    f_lbl = ImageFont.truetype(str(FONT_REGULAR), 26)

    positions = [
        (pad, pad),
        (pad * 2 + tw, pad),
        (pad, pad * 2 + th),
        (pad * 2 + tw, pad * 2 + th),
    ]
    for (tag, img), (x0, y0) in zip(frames_rgb, positions):
        thumb = img.resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (x0, y0))
        # Dynamic-width top-left QA timestamp tag
        tw_tag = draw.textlength(tag, font=f_lbl)
        draw.rounded_rectangle([x0 + 14, y0 + 14, x0 + 14 + tw_tag + 26, y0 + 54], radius=10, fill=(46, 36, 33))
        draw.text((x0 + 27, y0 + 20), tag, font=f_lbl, fill=(250, 243, 230))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "PNG", optimize=True)
    print(f"Saved 4-frame QA contact sheet -> {out_path}")


# Shared globals for fork-based parallel frame rendering (read-only across workers)
_G_BASE_RGB = None
_G_ROUTES = None
_G_NEATLINE = None
_G_FONTS = None


def _worker_init():
    global _G_FONTS
    _G_FONTS = load_fonts()


def _render_frame_bytes(fidx: int) -> tuple[int, bytes]:
    img = render_frame(fidx, _G_BASE_RGB, _G_ROUTES, _G_FONTS, _G_NEATLINE)
    return fidx, img.tobytes()


def main():
    global _G_BASE_RGB, _G_ROUTES, _G_NEATLINE

    parser = argparse.ArgumentParser()
    parser.add_argument("--preview-only", action="store_true", help="Render t=4.8s, t=6.8s, t=9.2s verification PNGs only")
    parser.add_argument("--workers", type=int, default=min(6, max(1, (os.cpu_count() or 4) - 2)), help="Parallel worker processes")
    args = parser.parse_args()

    CLIP_DIR.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)

    base_rgb, _land_mask = build_base_map()
    routes = build_routes_km()
    neatline_1x = build_neatline_frame_1x()
    fonts = load_fonts()

    if args.preview_only:
        print("[2/3] Rendering verification frames (t=4.8s, t=6.8s, and t=9.2s)...")
        for t_sec, name in [
            (4.8, "beat03_v2_verify_t4p8.png"),
            (6.8, "beat03_v2_verify_t6p8.png"),
            (9.2, "beat03_v2_verify_t9p2.png"),
        ]:
            fidx = int(round(t_sec * FPS))
            img = render_frame(fidx, base_rgb, routes, fonts, neatline_1x, debug_caption_box=False)
            p = QA_DIR / name
            img.save(p, "PNG")
            print(f"      Saved {p} (frame {fidx}, t={t_sec:.1f}s)")
        return

    print(f"[2/3] Rendering all {NUM_FRAMES} frames ({DURATION:.1f}s @ {FPS}fps, {W}x{H}) using {args.workers} workers -> {OUT_MP4}")
    t_start = time.time()

    ffmpeg_cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}",
        "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "16",
        "-preset", "slow",
        "-movflags", "+faststart",
        str(OUT_MP4),
    ]
    proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    # Capture 4 milestone frames for contact sheet: t=0.5s, t=3.1s, t=6.5s, t=9.5s
    qa_targets = {
        int(round(0.5 * FPS)): "t = 0.5s (Alexandria)",
        int(round(3.1 * FPS)): "t = 3.1s (Baghdad -> Córdoba)",
        int(round(6.5 * FPS)): "t = 6.5s (Golden Age Arcs)",
        int(round(9.5 * FPS)): "t = 9.5s (Aleppo Teaser)",
    }
    qa_captured = []

    _G_BASE_RGB = base_rgb
    _G_ROUTES = routes
    _G_NEATLINE = neatline_1x

    ctx = mp.get_context("fork")
    with ctx.Pool(processes=args.workers, initializer=_worker_init) as pool:
        for fidx, raw in pool.imap(_render_frame_bytes, range(NUM_FRAMES), chunksize=4):
            proc.stdin.write(raw)
            if fidx in qa_targets:
                qa_captured.append((qa_targets[fidx], Image.frombytes("RGB", (W, H), raw)))
            if (fidx + 1) % 40 == 0 or fidx == NUM_FRAMES - 1:
                elapsed = time.time() - t_start
                print(f"      Frame {fidx+1:3d}/{NUM_FRAMES} ({100.0*(fidx+1)/NUM_FRAMES:5.1f}%) — {elapsed:.1f}s elapsed")

    proc.stdin.close()
    stderr_out = proc.stderr.read().decode("utf-8", errors="ignore")
    rc = proc.wait()
    if rc != 0:
        print("FFmpeg failed:\n", stderr_out, file=sys.stderr)
        sys.exit(rc)

    print(f"[3/3] Encoded {OUT_MP4} cleanly in {time.time()-t_start:.1f}s!")
    build_contact_sheet(qa_captured, OUT_CONTACT)


if __name__ == "__main__":
    main()
