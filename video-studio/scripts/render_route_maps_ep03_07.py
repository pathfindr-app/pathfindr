#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episodes 03–07 Archival Cartographic Route Map Factory
=========================================================================================
Museum-grade Natural Earth 50m + Pillow + EB Garamond animated watercolor route maps.
Reuses the exact sunlit cotton-paper grain, dusty-periwinkle sea with 3-ring shoreline
hatching, warm-espresso coasts, bronze graticule, brushed-brass 16-point compass rose,
terracotta-coral #D46350 dashed routes, and symmetric double-hairline neatline from Ep 02 v2.

Format: 9:16 vertical (1080x1920), 24fps, H.264 yuv420p -crf 16.
Safe zone: ALL focal geography, routes, nodes, compass roses, and labels kept cleanly
inside y = 220..1360 so bottom captions at y ~= 1545 NEVER collide.
"""

import argparse
import hashlib
import json
import math
import multiprocessing as mp
import os
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer
from scipy.ndimage import distance_transform_edt, gaussian_filter
from shapely.geometry import LineString, MultiPolygon, Polygon, box, shape

# ---------------------------------------------------------------------------
# Shared Paths & Visual Constants (Locked 1:1 to Episode 02 v2)
# ---------------------------------------------------------------------------
STUDIO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
EPISODES_DIR = STUDIO_ROOT / "episodes"
EP02_EDIT = EPISODES_DIR / "02-mariam-al-astrulabi" / "edit"

LAND_GEOJSON = EP02_EDIT / "ne_50m_land.geojson"
LAKES_GEOJSON = EP02_EDIT / "ne_50m_lakes.geojson"
RIVERS_GEOJSON = EP02_EDIT / "ne_50m_rivers_lake_centerlines.geojson"

FONT_REGULAR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/output/heavens-variants/design-a/assets/fonts/EBGaramond.ttf")
FONT_ITALIC = Path("/Users/bradleyarakaki/Desktop/Pathfindr/output/heavens-variants/design-a/assets/fonts/EBGaramond-Italic.ttf")

W, H = 1080, 1920
FPS = 24
SS = 2  # 2x supersampled overlay for crisp sub-pixel typography & curves

# Palette — Sunlit Archival Watercolor (Exact Ep 02 v2 DNA)
COL_LAND_PAPER    = np.array([250, 243, 230], dtype=np.float32)  # #FAF3E6 Sunlit Warm Parchment
COL_LAND_BLUSH    = np.array([241, 224, 206], dtype=np.float32)  # Warm sand/blush coastal tint
COL_LAND_OCHRE    = np.array([232, 209, 186], dtype=np.float32)  # Delicate watercolor coast rim
COL_SEA_BASE      = np.array([220, 230, 236], dtype=np.float32)  # #DCE6EC Dusty periwinkle/celadon sea
COL_SEA_WASH      = np.array([196, 214, 224], dtype=np.float32)  # Soft watercolor coastal wash
COL_SEA_RIPPLE    = np.array([112, 140, 154], dtype=np.float32)  # Delicate water-hatching ripple
COL_COAST_INK     = np.array([62, 48, 41], dtype=np.float32)     # Warm espresso ink #3E3029
COL_RIVER_INK     = (126, 155, 169, 165)                         # Soft watercolor slate-blue rivers
COL_GRATICULE_SEA = (162, 138, 98, 72)                           # Warm bronze graticule
COL_RHUMB         = (176, 148, 98, 44)                           # Whisper-thin vintage rhumb lines
COL_CORAL         = (212, 99, 80)                                # #D46350 Terracotta-coral routes
COL_CORAL_DARK    = (166, 68, 52)                                # Crisp coral edge
COL_GOLD_CORAL    = (216, 124, 72)                               # Golden-coral scholarly blend (Ep 04)
COL_BRASS         = (214, 174, 90)                               # #D6AE5A Champagne brushed brass
COL_BRASS_LIGHT   = (242, 214, 136)                              # Sunlit gold highlight
COL_BRASS_DARK    = (138, 104, 52)                               # Engraved antique brass shadow
COL_ESPRESSO      = (46, 36, 33)                                 # #2E2421 Crisp warm espresso text
COL_WATER_TEXT    = (84, 114, 128)                               # #547280 Muted slate-teal water label
COL_REGION_TEXT   = (136, 118, 98)                               # Whisper-soft archival regional ink
COL_HALO_PAPER    = (250, 243, 230)                              # #FAF3E6 Clean parchment text halo
COL_HALO_SEA      = (218, 230, 236)                              # Clean water halo

# Verified real WGS84 micro-island outlines (smaller than NE 50m threshold)
MICRO_ISLANDS = {
    # Antikythera (35.867N, 23.307E, ~10.5 km NW-SE between Kythira and Crete)
    "antikythera": Polygon([
        (23.275, 35.898), (23.298, 35.902), (23.318, 35.882),
        (23.336, 35.852), (23.332, 35.834), (23.312, 35.836),
        (23.294, 35.860), (23.274, 35.880), (23.275, 35.898),
    ]),
    # Hven / Ven (55.908N, 12.695E, ~4.5 km x 2.4 km trapezoid in Oresund Strait)
    "hven": Polygon([
        (12.668, 55.915), (12.696, 55.922), (12.724, 55.908),
        (12.718, 55.894), (12.688, 55.896), (12.668, 55.915),
    ]),
}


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


def ease_out_back(x: float, s: float = 1.15) -> float:
    x = clamp01(x)
    t = x - 1.0
    return 1.0 + (s + 1.0) * (t ** 3) + s * (t ** 2)


def catmull_rom_spline(pts: list[tuple[float, float]], samples_per_seg: int = 36) -> np.ndarray:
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


def resample_polyline_arclength(pts_km: np.ndarray, step_km: float = 8.0) -> tuple[np.ndarray, np.ndarray]:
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
# Map Specification Dataclasses
# ---------------------------------------------------------------------------
@dataclass
class MapSpec:
    map_id: str
    title: str
    out_mp4: Path
    out_qa: Path
    duration: float
    proj_str: str
    center_lonlat: tuple[float, float]
    base_km_per_px: float
    base_center_screen: tuple[float, float]
    clip_bbox: tuple[float, float, float, float]
    grat_lat_range: tuple[int, int, int]
    grat_lon_range: tuple[int, int, int]
    compass_lonlat: tuple[float, float]
    compass_radius_px: float
    rhumb_centers: list[tuple[float, float, int]]  # (lon, lat, alpha)
    cam_keys: list[tuple[float, float, float, float]]  # (t_sec, lon, lat, zoom)
    nodes: dict  # key -> {label, lon, lat, t_rev, style, label_dx, label_dy, label_t, is_gold, halo_type}
    routes: list[dict]  # list of route definitions
    water_labels: list[dict]
    qa_times: list[tuple[float, str]]
    region_labels: list[dict] = field(default_factory=list)
    micro_islands: list[str] = field(default_factory=list)
    buf_scale: float = 1.85
    buf_pad: float = 1.22
    seed: int = 2026
    pacific_mode: bool = False
    south_calm_start: float = 0.72
    key_rivers: list[str] = field(default_factory=list)
    draw_rivers: bool = True
    special_fx: str = ""  # "ep03_shipwreck", "ep04_beacon", "ep05a_uraniborg", "ep05b_kepler_ellipse", "ep06_atlas", "ep07_hokupaa"


# ---------------------------------------------------------------------------
# Projection & Buffer Geometry Context
# ---------------------------------------------------------------------------
class MapContext:
    def __init__(self, spec: MapSpec):
        self.spec = spec
        self.tf_fwd = Transformer.from_crs("EPSG:4326", spec.proj_str, always_xy=True)
        self.mid_x_km, self.mid_y_km = self.tf_fwd.transform(*spec.center_lonlat)
        self.buf_w = int(round(W * spec.buf_scale * spec.buf_pad)) // 2 * 2
        self.buf_h = int(round(H * spec.buf_scale * spec.buf_pad)) // 2 * 2
        self.buf_km_per_px = spec.base_km_per_px / spec.buf_scale
        self.buf_origin_px = (
            self.buf_w * 0.5,
            self.buf_h * (spec.base_center_screen[1] / H),
        )
        # Precompute projected camera keyframes in km
        self.cam_keys_km = []
        for t_s, lon, lat, zm in spec.cam_keys:
            xk, yk = self.tf_fwd.transform(lon, lat)
            self.cam_keys_km.append((t_s, xk, yk, zm))

        # Precompute node km coords
        self.nodes_km = {}
        for k, n in spec.nodes.items():
            xk, yk = self.tf_fwd.transform(n["lon"], n["lat"])
            self.nodes_km[k] = (xk, yk)

        # Precompute routes in km
        self.routes_km = []
        for r in spec.routes:
            proj_pts = [self.tf_fwd.transform(lon, lat) for lon, lat in r["lonlats"]]
            raw = catmull_rom_spline(proj_pts, samples_per_seg=r.get("samples", 36))
            step = r.get("step_km", max(1.5, spec.base_km_per_px * 1.8))
            pts, dist = resample_polyline_arclength(raw, step_km=step)
            self.routes_km.append((r, pts, dist))

    def km_to_buf_px(self, x_km: float, y_km: float) -> tuple[float, float]:
        bx = self.buf_origin_px[0] + (x_km - self.mid_x_km) / self.buf_km_per_px
        by = self.buf_origin_px[1] - (y_km - self.mid_y_km) / self.buf_km_per_px
        return bx, by

    def lonlat_to_buf_px(self, lon: float, lat: float) -> tuple[float, float]:
        xk, yk = self.tf_fwd.transform(lon, lat)
        return self.km_to_buf_px(xk, yk)

    def get_camera_state(self, t: float) -> tuple[float, float, float]:
        keys = self.cam_keys_km
        if t <= keys[0][0]:
            return keys[0][1], keys[0][2], keys[0][3]
        if t >= keys[-1][0]:
            return keys[-1][1], keys[-1][2], keys[-1][3]
        for i in range(len(keys) - 1):
            t1, t2 = keys[i][0], keys[i + 1][0]
            if t1 <= t <= t2:
                u = smootherstep((t - t1) / (t2 - t1))
                cx = keys[i][1] + (keys[i + 1][1] - keys[i][1]) * u
                cy = keys[i][2] + (keys[i + 1][2] - keys[i][2]) * u
                zm = keys[i][3] + (keys[i + 1][3] - keys[i][3]) * u
                return cx, cy, zm
        return keys[-1][1], keys[-1][2], keys[-1][3]

    def km_to_screen(self, x_km: float, y_km: float, cam_cx: float, cam_cy: float, zoom: float) -> tuple[float, float]:
        km_per_px = self.spec.base_km_per_px / zoom
        sx = self.spec.base_center_screen[0] + (x_km - cam_cx) / km_per_px
        sy = self.spec.base_center_screen[1] - (y_km - cam_cy) / km_per_px
        return sx, sy

    def lonlat_to_screen(self, lon: float, lat: float, cam_cx: float, cam_cy: float, zoom: float) -> tuple[float, float]:
        xk, yk = self.tf_fwd.transform(lon, lat)
        return self.km_to_screen(xk, yk, cam_cx, cam_cy, zoom)


# ---------------------------------------------------------------------------
# Stage 1: Procedural Cold-Press Paper + Natural Earth 50m Watercolor Base
# ---------------------------------------------------------------------------
def make_cold_press_paper(h: int, w: int, seed: int = 42) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)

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


def project_ring_to_buf(ctx: MapContext, coords) -> list[tuple[float, float]]:
    arr = np.asarray(coords, dtype=np.float64)
    if arr.shape[0] < 3:
        return []
    # Exact geographic antimeridian wrap guard (NEVER rejects legitimate wide clipped continents!)
    if np.max(np.abs(np.diff(arr[:, 0]))) > 170.0:
        return []
    xs, ys = ctx.tf_fwd.transform(arr[:, 0], arr[:, 1])
    bx = ctx.buf_origin_px[0] + (xs - ctx.mid_x_km) / ctx.buf_km_per_px
    by = ctx.buf_origin_px[1] - (ys - ctx.mid_y_km) / ctx.buf_km_per_px
    if not (np.all(np.isfinite(bx)) and np.all(np.isfinite(by))):
        return []
    return list(zip(bx.tolist(), by.tolist()))


def draw_compass_rose_on_base(img_rgba: Image.Image, ctx: MapContext, lon: float, lat: float, radius_px: float):
    """Draw the exact Ep 02 museum-grade 16-point brushed-brass archival compass rose."""
    cx, cy = ctx.lonlat_to_buf_px(lon, lat)
    draw = ImageDraw.Draw(img_rgba, "RGBA")

    r_out = radius_px * 1.18
    r_mid = radius_px * 1.06
    draw.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], outline=(168, 136, 82, 135), width=3)
    draw.ellipse([cx - r_mid, cy - r_mid, cx + r_mid, cy + r_mid], outline=(186, 152, 92, 98), width=2)

    for deg in range(0, 360, 10):
        ang = math.radians(deg - 90.0)
        r0 = r_mid if deg % 30 != 0 else r_mid * 0.96
        r1 = r_out
        draw.line(
            [(cx + math.cos(ang) * r0, cy + math.sin(ang) * r0),
             (cx + math.cos(ang) * r1, cy + math.sin(ang) * r1)],
            fill=(152, 120, 72, 125 if deg % 30 == 0 else 78),
            width=2 if deg % 30 == 0 else 1,
        )

    for k in range(8):
        ang = math.radians(k * 45.0 + 22.5 - 90.0)
        tip = (cx + math.cos(ang) * radius_px * 0.62, cy + math.sin(ang) * radius_px * 0.62)
        side_l = (cx + math.cos(ang - 0.19) * radius_px * 0.16, cy + math.sin(ang - 0.19) * radius_px * 0.16)
        side_r = (cx + math.cos(ang + 0.19) * radius_px * 0.16, cy + math.sin(ang + 0.19) * radius_px * 0.16)
        draw.polygon([(cx, cy), side_l, tip], fill=(224, 192, 120, 175), outline=(128, 98, 56, 160))
        draw.polygon([(cx, cy), tip, side_r], fill=(176, 140, 82, 175), outline=(128, 98, 56, 160))

    for k in range(4):
        ang = math.radians(k * 90.0 + 45.0 - 90.0)
        tip = (cx + math.cos(ang) * radius_px * 0.80, cy + math.sin(ang) * radius_px * 0.80)
        side_l = (cx + math.cos(ang - 0.23) * radius_px * 0.21, cy + math.sin(ang - 0.23) * radius_px * 0.21)
        side_r = (cx + math.cos(ang + 0.23) * radius_px * 0.21, cy + math.sin(ang + 0.23) * radius_px * 0.21)
        draw.polygon([(cx, cy), side_l, tip], fill=(236, 206, 134, 218), outline=(104, 78, 46, 198))
        draw.polygon([(cx, cy), tip, side_r], fill=(166, 128, 70, 218), outline=(104, 78, 46, 198))

    for k in range(4):
        ang = math.radians(k * 90.0 - 90.0)
        scale_r = 1.06 if k == 0 else 0.96
        tip = (cx + math.cos(ang) * radius_px * scale_r, cy + math.sin(ang) * radius_px * scale_r)
        side_l = (cx + math.cos(ang - 0.26) * radius_px * 0.24, cy + math.sin(ang - 0.26) * radius_px * 0.24)
        side_r = (cx + math.cos(ang + 0.26) * radius_px * 0.24, cy + math.sin(ang + 0.26) * radius_px * 0.24)
        draw.polygon([(cx, cy), side_l, tip], fill=(240, 212, 138, 242), outline=(88, 66, 42, 222))
        draw.polygon([(cx, cy), tip, side_r], fill=(154, 114, 62, 238), outline=(88, 66, 42, 222))

    r_c = radius_px * 0.14
    draw.ellipse([cx - r_c, cy - r_c, cx + r_c, cy + r_c], fill=(246, 224, 158, 250), outline=(88, 66, 42, 230), width=3)
    r_c2 = radius_px * 0.06
    draw.ellipse([cx - r_c2, cy - r_c2, cx + r_c2, cy + r_c2], fill=(212, 99, 80, 225))

    f_card = ImageFont.truetype(str(FONT_REGULAR), int(round(radius_px * 0.27)))
    for lbl, deg, dist_mult in [("N", -90, 1.38), ("E", 0, 1.36), ("S", 90, 1.36), ("W", 180, 1.39)]:
        ang = math.radians(deg)
        tx = cx + math.cos(ang) * radius_px * dist_mult
        ty = cy + math.sin(ang) * radius_px * dist_mult
        bb = draw.textbbox((0, 0), lbl, font=f_card)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        draw.text((tx - tw * 0.5 - bb[0], ty - th * 0.5 - bb[1]), lbl, font=f_card, fill=(108, 82, 52, 215))


def draw_pacific_swell_hatching(base_rgba: Image.Image, land_mask: np.ndarray, ctx: MapContext):
    """Draw delicate archival ocean wave-swell hatching lines across the open Central Pacific."""
    w, h = base_rgba.size
    swell_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(swell_layer, "RGBA")
    rng = np.random.default_rng(707)

    # Gentle trade-wind swell clusters across open Pacific water (curving slightly NE-SW)
    n_clusters = 145
    for _ in range(n_clusters):
        cx = rng.uniform(w * 0.06, w * 0.94)
        cy = rng.uniform(h * 0.08, h * 0.78)
        ix, iy = int(cx), int(cy)
        if 0 <= iy < h and 0 <= ix < w and land_mask[iy, ix]:
            continue
        n_lines = int(rng.integers(3, 6))
        seg_len = rng.uniform(68.0, 150.0)
        spacing = rng.uniform(11.0, 15.0)
        tilt = rng.uniform(-0.14, 0.08)  # subtle organic trade-wind angle
        alpha = int(rng.integers(36, 68))

        for j in range(n_lines):
            ox = (j - n_lines * 0.5) * 8.0
            oy = (j - n_lines * 0.5) * spacing
            taper = 1.0 - 0.22 * abs(j - (n_lines - 1) * 0.5)
            L = seg_len * taper
            pts = []
            for k in range(9):
                u = (k / 8.0) - 0.5
                lx = u * L
                # Delicate double-crest ocean swell wave profile
                ly = math.sin(u * math.pi * 2.0) * 4.2 + math.cos(u * math.pi) * 2.4
                rx = cx + ox + lx * math.cos(tilt) - ly * math.sin(tilt)
                ry = cy + oy + lx * math.sin(tilt) + ly * math.cos(tilt)
                pts.append((rx, ry))
            sdraw.line(pts, fill=(102, 134, 148, alpha), width=2, joint="curve")

    return Image.alpha_composite(base_rgba, swell_layer)


def build_base_map(ctx: MapContext, land_gj: dict, lakes_gj: dict, riv_gj: dict) -> Image.Image:
    spec = ctx.spec
    cache_dir = STUDIO_ROOT / "scripts" / "_route_map_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_key_payload = json.dumps({
        "map_id": spec.map_id,
        "proj": spec.proj_str,
        "center": spec.center_lonlat,
        "km_px": spec.base_km_per_px,
        "scr": spec.base_center_screen,
        "clip": spec.clip_bbox,
        "glat": spec.grat_lat_range,
        "glon": spec.grat_lon_range,
        "comp": [spec.compass_lonlat, spec.compass_radius_px],
        "rhumb": spec.rhumb_centers,
        "micro": spec.micro_islands,
        "buf": [spec.buf_scale, spec.buf_pad],
        "seed": spec.seed,
        "pac": spec.pacific_mode,
        "sc": spec.south_calm_start,
        "riv": [spec.draw_rivers, spec.key_rivers],
        "v": 2,
    }, sort_keys=True)
    hsh = hashlib.md5(cache_key_payload.encode("utf-8")).hexdigest()[:10]
    cache_path = cache_dir / f"base_{spec.map_id}_{hsh}.png"
    if cache_path.exists():
        print(f"[{spec.map_id}] Loaded cached base map -> {cache_path.name}")
        return Image.open(cache_path).convert("RGB")

    t0 = time.time()
    buf_w, buf_h = ctx.buf_w, ctx.buf_h
    print(f"[{spec.map_id}] Building {buf_w}x{buf_h} archival watercolor base map (NE 50m)...")

    clip_geo = box(*spec.clip_bbox)
    land_img = Image.new("L", (buf_w, buf_h), 0)
    land_draw = ImageDraw.Draw(land_img)

    # For Pacific mode, also check eastern-hemisphere edge >170E if needed (never wraps because clipped strictly!)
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
            ext = project_ring_to_buf(ctx, poly.exterior.coords)
            if len(ext) >= 3:
                land_draw.polygon(ext, fill=255)
                land_polys_drawn += 1
            for interior in poly.interiors:
                hole = project_ring_to_buf(ctx, interior.coords)
                if len(hole) >= 3:
                    land_draw.polygon(hole, fill=0)

    # Inject verified micro-islands (Antikythera / Hven) when requested
    for mi_key in spec.micro_islands:
        poly = MICRO_ISLANDS[mi_key]
        ext = project_ring_to_buf(ctx, poly.exterior.coords)
        if len(ext) >= 3:
            land_draw.polygon(ext, fill=255)
            land_polys_drawn += 1

    # Subtract real Natural Earth 50m Lakes
    lakes_drawn = 0
    if not spec.pacific_mode:
        for feat in lakes_gj["features"]:
            sr = feat["properties"].get("scalerank", 9)
            if sr is not None and sr > 5:
                continue
            geom = shape(feat["geometry"])
            if not geom.intersects(clip_geo):
                continue
            clipped = geom.intersection(clip_geo)
            polys = [clipped] if isinstance(clipped, Polygon) else (list(clipped.geoms) if isinstance(clipped, MultiPolygon) else [])
            for poly in polys:
                ext = project_ring_to_buf(ctx, poly.exterior.coords)
                if len(ext) >= 3:
                    land_draw.polygon(ext, fill=0)
                    lakes_drawn += 1

    land_mask = np.asarray(land_img, dtype=np.uint8) > 127
    dist_sea = distance_transform_edt(~land_mask).astype(np.float32)
    dist_land = distance_transform_edt(land_mask).astype(np.float32)

    paper_tooth, wash = make_cold_press_paper(buf_h, buf_w, seed=spec.seed)

    # --- Compose Land Watercolor ---
    coast_band = np.exp(-dist_land / (22.0 * (1.0 + 0.20 * wash)))
    rim_band = np.exp(-dist_land / 5.5)
    land_rgb = (
        COL_LAND_PAPER[None, None, :] * (1.0 - 0.58 * coast_band[..., None])
        + COL_LAND_BLUSH[None, None, :] * (0.58 * coast_band[..., None])
    )
    land_rgb = land_rgb * (1.0 - 0.38 * rim_band[..., None]) + COL_LAND_OCHRE[None, None, :] * (0.38 * rim_band[..., None])
    land_rgb += (wash[..., None] * np.array([3.6, 2.4, 1.4], dtype=np.float32))
    land_rgb += (paper_tooth[..., None] * 3.8)

    # --- Compose Sea Watercolor ---
    sea_wash_radius = 44.0 if spec.pacific_mode else 30.0
    sea_coast_wash = np.exp(-dist_sea / (sea_wash_radius * (1.0 + 0.18 * wash)))
    sea_base = np.array([224, 234, 239], dtype=np.float32) if spec.pacific_mode else COL_SEA_BASE
    sea_wash = np.array([194, 214, 224], dtype=np.float32) if spec.pacific_mode else COL_SEA_WASH
    sea_rgb = (
        sea_base[None, None, :] * (1.0 - 0.72 * sea_coast_wash[..., None])
        + sea_wash[None, None, :] * (0.72 * sea_coast_wash[..., None])
    )
    sea_rgb += (wash[..., None] * np.array([2.8, 3.8, 3.4], dtype=np.float32))
    sea_rgb += (paper_tooth[..., None] * 3.2)

    # 3-ring shoreline hatching offshore (extra crisp around Pacific islands!)
    ripple_alpha = np.zeros_like(dist_sea)
    ripples = [(7.5, 1.4, 0.38), (16.5, 1.5, 0.25), (27.5, 1.65, 0.14)] if spec.pacific_mode else [
        (7.5, 1.35, 0.34), (16.5, 1.45, 0.21), (27.0, 1.60, 0.11)
    ]
    for d0, width, peak in ripples:
        band = np.exp(-0.5 * ((dist_sea - d0) / width) ** 2)
        ripple_alpha = np.maximum(ripple_alpha, band * peak)
    ripple_alpha *= np.clip(0.82 + 0.18 * paper_tooth, 0.55, 1.0)
    sea_rgb = sea_rgb * (1.0 - ripple_alpha[..., None]) + COL_SEA_RIPPLE[None, None, :] * ripple_alpha[..., None]

    # Combine Land + Sea cleanly
    soft_land = gaussian_filter(land_mask.astype(np.float32), sigma=0.72)
    rgb = sea_rgb * (1.0 - soft_land[..., None]) + land_rgb * soft_land[..., None]

    # Crisp warm-espresso hand-inked coastline contour
    coast_dist = dist_land + dist_sea
    coast_strength = 0.82 if spec.pacific_mode else 0.72
    coast_ink = np.exp(-0.5 * ((coast_dist - 0.5) / 1.20) ** 2) * coast_strength
    rgb = rgb * (1.0 - coast_ink[..., None]) + COL_COAST_INK[None, None, :] * coast_ink[..., None]

    # Subtle sunlit warmth glow across middle focal band + serene southern calm wash
    yy = np.linspace(0.0, 1.0, buf_h, dtype=np.float32)[:, None]
    sun_glow = np.exp(-0.5 * ((yy - 0.42) / 0.22) ** 2) * (6.2 if spec.pacific_mode else 5.0)
    rgb += sun_glow[..., None] * np.array([1.0, 0.86, 0.58], dtype=np.float32)

    south_calm = np.clip((yy - spec.south_calm_start) / 0.18, 0.0, 1.0) ** 1.4 * (0.36 if spec.pacific_mode else 0.44)
    calm_target = np.array([234, 240, 241], dtype=np.float32) if spec.pacific_mode else COL_LAND_PAPER
    rgb = rgb * (1.0 - south_calm[..., None]) + calm_target[None, None, :] * south_calm[..., None]

    base_rgba = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")

    # Delicate Pacific ocean wave-swell hatching
    if spec.pacific_mode:
        base_rgba = draw_pacific_swell_hatching(base_rgba, land_mask, ctx)

    # --- Draw Verified Rivers ---
    rivers_drawn = 0
    if spec.draw_rivers and not spec.pacific_mode:
        river_layer = Image.new("RGBA", (buf_w, buf_h), (0, 0, 0, 0))
        rdraw = ImageDraw.Draw(river_layer, "RGBA")
        for feat in riv_gj["features"]:
            sr = feat["properties"].get("scalerank", 9)
            nm = feat["properties"].get("name") or ""
            is_key = any(k in nm for k in spec.key_rivers)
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
                pts = project_ring_to_buf(ctx, ln.coords)
                if len(pts) >= 2:
                    w_px = 3 if is_key else 2
                    rdraw.line(pts, fill=COL_RIVER_INK, width=w_px, joint="curve")
                    rivers_drawn += 1
        base_rgba = Image.alpha_composite(base_rgba, river_layer)

    # --- Draw True Curved Graticule + Whisper-Thin Portolan Rhumb Lines ---
    grat_layer = Image.new("RGBA", (buf_w, buf_h), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grat_layer, "RGBA")

    lat0, lat1, lat_step = spec.grat_lat_range
    lon0, lon1, lon_step = spec.grat_lon_range

    for lat in range(lat0, lat1 + 1, lat_step):
        lons = np.linspace(float(lon0), float(lon1), 220)
        xs, ys = ctx.tf_fwd.transform(lons, np.full_like(lons, float(lat)))
        bx = ctx.buf_origin_px[0] + (xs - ctx.mid_x_km) / ctx.buf_km_per_px
        by = ctx.buf_origin_px[1] - (ys - ctx.mid_y_km) / ctx.buf_km_per_px
        col_g = (162, 138, 98, 95) if (spec.pacific_mode and lat == 0) else COL_GRATICULE_SEA
        w_g = 3 if (spec.pacific_mode and lat == 0) else 2
        gdraw.line(list(zip(bx.tolist(), by.tolist())), fill=col_g, width=w_g)

    for lon in range(lon0, lon1 + 1, lon_step):
        lats = np.linspace(float(lat0), float(lat1), 200)
        xs, ys = ctx.tf_fwd.transform(np.full_like(lats, float(lon)), lats)
        bx = ctx.buf_origin_px[0] + (xs - ctx.mid_x_km) / ctx.buf_km_per_px
        by = ctx.buf_origin_px[1] - (ys - ctx.mid_y_km) / ctx.buf_km_per_px
        gdraw.line(list(zip(bx.tolist(), by.tolist())), fill=COL_GRATICULE_SEA, width=2)

    for rlon, rlat, ralpha in spec.rhumb_centers:
        rcx, rcy = ctx.lonlat_to_buf_px(rlon, rlat)
        for k in range(16):
            ang = math.radians(k * 22.5)
            x2 = rcx + math.cos(ang) * 4400.0
            y2 = rcy + math.sin(ang) * 4400.0
            gdraw.line([(rcx, rcy), (x2, y2)], fill=(176, 148, 98, ralpha), width=2)

    base_rgba = Image.alpha_composite(base_rgba, grat_layer)

    # --- Brushed-Brass 16-Point Archival Compass Rose ---
    draw_compass_rose_on_base(base_rgba, ctx, spec.compass_lonlat[0], spec.compass_lonlat[1], radius_px=spec.compass_radius_px)

    print(f"      Base map built cleanly in {time.time()-t0:.2f}s (land={land_polys_drawn}, lakes={lakes_drawn}, rivers={rivers_drawn})")
    out_rgb = base_rgba.convert("RGB")
    out_rgb.save(cache_path, "PNG")
    return out_rgb


# ---------------------------------------------------------------------------
# Stage 2: Supersampled Vector, Typography & Special Archival Motif Helpers
# ---------------------------------------------------------------------------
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
    widths = [draw.textlength(ch, font=font) for ch in text]
    total_w = sum(widths) + tracking_px * max(0, len(text) - 1)
    bb = font.getbbox(text)
    text_h = bb[3] - bb[1]
    x0 = cx - total_w * 0.5
    y0 = cy - text_h * 0.5 - bb[1]

    if halo_fill is not None and halo_radius > 0:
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


def draw_four_point_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, fill: tuple, outline: tuple):
    ri = r * 0.27
    pts = [
        (cx, cy - r), (cx + ri, cy - ri),
        (cx + r, cy), (cx + ri, cy + ri),
        (cx, cy + r), (cx - ri, cy + ri),
        (cx - r, cy), (cx - ri, cy - ri),
    ]
    draw.polygon(pts, fill=fill, outline=outline)


def draw_eight_point_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, r_maj: float, fill: tuple, outline: tuple):
    """Delicate 8-point observatory / Polaris star emblem."""
    r_min = r_maj * 0.62
    ri = r_maj * 0.24
    pts = []
    for k in range(16):
        ang = math.radians(k * 22.5 - 90.0)
        if k % 4 == 0:
            rad = r_maj
        elif k % 2 == 0:
            rad = r_min
        else:
            rad = ri
        pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
    draw.polygon(pts, fill=fill, outline=outline)


def draw_dashed_route(
    draw: ImageDraw.ImageDraw,
    ctx: MapContext,
    pts_km: np.ndarray,
    cum_dist: np.ndarray,
    progress: float,
    cam_cx: float,
    cam_cy: float,
    zoom: float,
    dash_km: float = 40.0,
    gap_km: float = 24.0,
    width_px: float = 4.8,
    color: tuple = COL_CORAL,
    alpha: float = 1.0,
    halo: bool = True,
    head_glow: bool = True,
):
    progress = clamp01(progress)
    if progress <= 0.002 or alpha <= 0.005:
        return
    total_km = cum_dist[-1]
    max_km = total_km * progress
    period = dash_km + gap_km
    w_ss = max(2, int(round(width_px * SS)))
    w_halo = max(4, int(round((width_px + 3.6) * SS)))
    a_main = int(round(238 * alpha))
    a_halo = int(round(178 * alpha))
    km_per_px = ctx.spec.base_km_per_px / zoom
    cx_scr, cy_scr = ctx.spec.base_center_screen

    s = 0.0
    while s < max_km:
        s0 = s
        s1 = min(s + dash_km, max_km)
        if s1 - s0 > max(1.0, dash_km * 0.08):
            n_sub = max(3, int(math.ceil((s1 - s0) / max(1.5, dash_km * 0.22))) + 1)
            ss_vals = np.linspace(s0, s1, n_sub)
            xk = np.interp(ss_vals, cum_dist, pts_km[:, 0])
            yk = np.interp(ss_vals, cum_dist, pts_km[:, 1])
            scr = [
                ((cx_scr + (x - cam_cx) / km_per_px) * SS,
                 (cy_scr - (y - cam_cy) / km_per_px) * SS)
                for x, y in zip(xk, yk)
            ]
            if halo:
                draw.line(scr, fill=(*COL_HALO_PAPER, a_halo), width=w_halo, joint="curve")
            draw.line(scr, fill=(*color, a_main), width=w_ss, joint="curve")
            r_cap = w_ss * 0.48
            for px, py in (scr[0], scr[-1]):
                draw.ellipse([px - r_cap, py - r_cap, px + r_cap, py + r_cap], fill=(*color, a_main))
        s += period

    if head_glow and 0.02 < progress < 0.995:
        hx = float(np.interp(max_km, cum_dist, pts_km[:, 0]))
        hy = float(np.interp(max_km, cum_dist, pts_km[:, 1]))
        sx, sy = ctx.km_to_screen(hx, hy, cam_cx, cam_cy, zoom)
        sx *= SS
        sy *= SS
        r1 = 11.5 * SS
        r2 = 5.5 * SS
        draw.ellipse([sx - r1, sy - r1, sx + r1, sy + r1], fill=(244, 206, 128, int(125 * alpha)))
        draw.ellipse([sx - r2, sy - r2, sx + r2, sy + r2], fill=(*color, int(245 * alpha)))


def draw_astrolabe_reticle(
    draw: ImageDraw.ImageDraw,
    ctx: MapContext,
    lon: float,
    lat: float,
    radius_px_1x: float,
    alpha: float,
    rot_deg: float,
    cam_cx: float,
    cam_cy: float,
    zoom: float,
):
    if alpha <= 0.005:
        return
    sx, sy = ctx.lonlat_to_screen(lon, lat, cam_cx, cam_cy, zoom)
    sx *= SS
    sy *= SS
    r_px = radius_px_1x * SS
    a1 = int(round(165 * alpha))
    a2 = int(round(108 * alpha))
    draw.ellipse([sx - r_px, sy - r_px, sx + r_px, sy + r_px], outline=(196, 154, 72, a1), width=int(1.8 * SS))
    r_in = r_px * 0.90
    draw.ellipse([sx - r_in, sy - r_in, sx + r_in, sy + r_in], outline=(196, 154, 72, a2), width=int(1.2 * SS))
    for deg in range(0, 360, 15):
        ang = math.radians(deg + rot_deg)
        r0 = r_in if deg % 45 != 0 else r_px * 0.83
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
    if reveal <= 0.005:
        return
    sc = ease_out_back(reveal, s=1.15)
    alpha = clamp01(reveal * 1.4)
    cx, cy = sx * SS, sy * SS

    # Eased expanding arrival ripple
    if 0.0 < t_since_reveal < 1.45:
        rp = clamp01(t_since_reveal / 1.45)
        r_rip = (12.0 + 38.0 * ease_out_cubic(rp)) * SS
        a_rip = int(round((1.0 - rp) ** 1.55 * 185))
        c_rip = (214, 174, 90) if style in ("gold", "beacon", "observatory") else COL_CORAL
        draw.ellipse([cx - r_rip, cy - r_rip, cx + r_rip, cy + r_rip], outline=(*c_rip, a_rip), width=int(2.2 * SS))

    # Special Style 1: Subtle Coral Shipwreck X / Brass Compass Ring (Antikythera)
    if style == "shipwreck":
        # Subtle secondary water-ripple pulse
        r_glow = (21.0 + 4.5 * pulse) * SS * sc
        draw.ellipse([cx - r_glow, cy - r_glow, cx + r_glow, cy + r_glow], fill=(212, 99, 80, int((48 + 22 * pulse) * alpha)))
        r_outer = 14.5 * SS * sc
        r_mid = 11.2 * SS * sc
        # 8 cardinal/ordinal nautical compass ticks
        for deg in range(0, 360, 45):
            ang = math.radians(deg)
            t_out = (18.5 if deg % 90 == 0 else 16.5) * SS * sc
            draw.line(
                [(cx + math.cos(ang) * r_outer, cy + math.sin(ang) * r_outer),
                 (cx + math.cos(ang) * t_out, cy + math.sin(ang) * t_out)],
                fill=(*COL_BRASS_DARK, int(205 * alpha)),
                width=int(1.6 * SS),
            )
        draw.ellipse([cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], fill=(250, 242, 224, int(235 * alpha)), outline=(*COL_BRASS_DARK, int(235 * alpha)), width=int(2.0 * SS))
        draw.ellipse([cx - r_mid, cy - r_mid, cx + r_mid, cy + r_mid], outline=(*COL_BRASS, int(235 * alpha)), width=int(1.8 * SS))
        # Crisp terracotta-coral shipwreck X inside compass ring
        rx = 6.2 * SS * sc
        w_x = max(2, int(round(3.0 * SS * sc)))
        draw.line([(cx - rx, cy - rx), (cx + rx, cy + rx)], fill=(*COL_CORAL, int(250 * alpha)), width=w_x)
        draw.line([(cx - rx, cy + rx), (cx + rx, cy - rx)], fill=(*COL_CORAL, int(250 * alpha)), width=w_x)
        # Tiny coral dots at X tips for engraved elegance
        rt = 1.6 * SS * sc
        for dx_t, dy_t in [(-rx, -rx), (rx, rx), (-rx, rx), (rx, -rx)]:
            draw.ellipse([cx + dx_t - rt, cy + dy_t - rt, cx + dx_t + rt, cy + dy_t + rt], fill=(*COL_CORAL_DARK, int(245 * alpha)))
        return

    # Special Style 2: Luminous Golden Scholarly Beacon (Ep 04 Alexandria)
    if style == "beacon":
        for rad_b, a_b in [(42.0 + 10.0 * pulse, 42), (28.0 + 6.0 * pulse, 78), (18.5 + 3.0 * pulse, 128)]:
            rb = rad_b * SS * sc
            draw.ellipse([cx - rb, cy - rb, cx + rb, cy + rb], fill=(246, 214, 122, int(a_b * alpha)))
        # Delicate 8-point golden radiance star behind medallion
        draw_eight_point_star(draw, cx, cy, (23.0 + 3.5 * pulse) * SS * sc,
                              fill=(244, 210, 118, int(215 * alpha)),
                              outline=(164, 120, 48, int(195 * alpha)))
        r_outer = 11.2 * SS * sc
        draw.ellipse([cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], fill=(252, 240, 204, int(248 * alpha)), outline=(136, 98, 42, int(240 * alpha)), width=int(2.0 * SS))
        r_core = 6.6 * SS * sc
        draw.ellipse([cx - r_core, cy - r_core, cx + r_core, cy + r_core], fill=(232, 178, 66, int(255 * alpha)), outline=(146, 102, 36, int(235 * alpha)), width=int(1.4 * SS))
        r_sp = 2.4 * SS * sc
        draw.ellipse([cx - r_sp, cy - r_sp, cx + r_sp, cy + r_sp], fill=(255, 252, 238, int(245 * alpha)))
        return

    # Special Style 3: Observatory Star Beacon (Ep 05a Hven · Uraniborg)
    if style == "observatory":
        for rad_b, a_b in [(36.0 + 8.0 * pulse, 48), (22.0 + 4.0 * pulse, 92)]:
            rb = rad_b * SS * sc
            draw.ellipse([cx - rb, cy - rb, cx + rb, cy + rb], fill=(246, 216, 130, int(a_b * alpha)))
        # Engraved observatory compass ring + crisp 8-point brass star
        r_ring = 16.0 * SS * sc
        draw.ellipse([cx - r_ring, cy - r_ring, cx + r_ring, cy + r_ring], outline=(*COL_BRASS_DARK, int(215 * alpha)), width=int(1.8 * SS))
        draw_eight_point_star(draw, cx, cy, (19.0 + 2.2 * pulse) * SS * sc,
                              fill=(242, 206, 112, int(245 * alpha)),
                              outline=(122, 88, 40, int(230 * alpha)))
        r_core = 5.2 * SS * sc
        draw.ellipse([cx - r_core, cy - r_core, cx + r_core, cy + r_core], fill=(*COL_CORAL, int(245 * alpha)), outline=(*COL_CORAL_DARK, int(225 * alpha)), width=int(1.2 * SS))
        return

    # Standard Jewel-Like Brushed-Brass Medallion Node (gold or coral)
    if style == "gold":
        r_halo = (20.0 + 6.0 * pulse) * SS * sc
        draw.ellipse([cx - r_halo, cy - r_halo, cx + r_halo, cy + r_halo], fill=(245, 214, 130, int((78 + 38 * pulse) * alpha)))
        r_halo2 = (13.0 + 3.0 * pulse) * SS * sc
        draw.ellipse([cx - r_halo2, cy - r_halo2, cx + r_halo2, cy + r_halo2], fill=(248, 224, 148, int((115 + 35 * pulse) * alpha)))
    else:
        r_halo = (14.5 + 2.5 * pulse) * SS * sc
        draw.ellipse([cx - r_halo, cy - r_halo, cx + r_halo, cy + r_halo], fill=(250, 243, 230, int(185 * alpha)))

    r_outer = 10.8 * SS * sc
    r_inner = 6.2 * SS * sc
    t_len = 14.5 * SS * sc
    for ang_deg in (0, 90, 180, 270):
        ang = math.radians(ang_deg)
        draw.line(
            [(cx + math.cos(ang) * r_outer, cy + math.sin(ang) * r_outer),
             (cx + math.cos(ang) * t_len, cy + math.sin(ang) * t_len)],
            fill=(*COL_BRASS_DARK, int(195 * alpha)),
            width=int(1.6 * SS),
        )
    draw.ellipse([cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], fill=(248, 236, 206, int(238 * alpha)), outline=(*COL_BRASS_DARK, int(230 * alpha)), width=int(2.0 * SS))
    r_brass = 8.8 * SS * sc
    draw.ellipse([cx - r_brass, cy - r_brass, cx + r_brass, cy + r_brass], outline=(*COL_BRASS, int(240 * alpha)), width=int(2.2 * SS))

    core_col = (232, 180, 74) if style == "gold" else COL_CORAL
    core_rim = (140, 102, 42) if style == "gold" else COL_CORAL_DARK
    draw.ellipse([cx - r_inner, cy - r_inner, cx + r_inner, cy + r_inner], fill=(*core_col, int(250 * alpha)), outline=(*core_rim, int(230 * alpha)), width=int(1.4 * SS))
    r_sp = 2.0 * SS * sc
    draw.ellipse([cx - r_inner * 0.35 - r_sp, cy - r_inner * 0.35 - r_sp,
                  cx - r_inner * 0.35 + r_sp, cy - r_inner * 0.35 + r_sp], fill=(255, 248, 232, int(225 * alpha)))


def draw_kepler_ellipse_around_prague(
    draw: ImageDraw.ImageDraw,
    ctx: MapContext,
    t: float,
    cam_cx: float,
    cam_cy: float,
    zoom: float,
):
    """Draw a delicate golden Keplerian elliptical planetary orbit halo glowing gently around Prague."""
    p_in = smootherstep((t - 3.95) / 1.15)
    if p_in <= 0.005:
        return
    px, py = ctx.km_to_screen(*ctx.nodes_km["prague"], cam_cx, cam_cy, zoom)
    px *= SS
    py *= SS

    # True Kepler ellipse with unmistakable eccentricity e=0.66, Prague near one focus!
    a_r = 148.0 * SS * zoom * 0.90
    ecc = 0.66
    b_r = a_r * math.sqrt(1.0 - ecc * ecc)
    c_f = a_r * ecc
    tilt = math.radians(-22.0)
    cos_t, sin_t = math.cos(tilt), math.sin(tilt)

    # Ellipse center shifted along semi-major axis so Prague sits cleanly near the focus
    # (offset gently so the ellipse gracefully frames Prague without crowding the label)
    ecx = px + c_f * 0.55 * cos_t
    ecy = py + c_f * 0.55 * sin_t

    # Trace orbit progressively
    n_pts = 140
    max_idx = max(2, int(round(n_pts * p_in)))
    pts = []
    for i in range(max_idx + 1):
        th = (2.0 * math.pi * i) / n_pts - math.pi * 0.72
        lx = a_r * math.cos(th)
        ly = b_r * math.sin(th)
        rx = ecx + lx * cos_t - ly * sin_t
        ry = ecy + lx * sin_t + ly * cos_t
        pts.append((rx, ry))

    shimmer = 0.5 + 0.5 * math.sin(t * 3.0)
    # Soft warm golden outer glow + crisp inner champagne-brass engraved orbit hairline
    draw.line(pts, fill=(246, 214, 122, int((78 + 34 * shimmer) * p_in)), width=int(8.5 * SS), joint="curve")
    draw.line(pts, fill=(214, 168, 72, int((205 + 32 * shimmer) * p_in)), width=int(2.4 * SS), joint="curve")

    # Subtle second whisper-thin nested harmonic ellipse
    pts_in = []
    for i in range(max_idx + 1):
        th = (2.0 * math.pi * i) / n_pts - math.pi * 0.72
        lx = a_r * 0.76 * math.cos(th)
        ly = b_r * 0.76 * math.sin(th)
        rx = ecx + lx * cos_t - ly * sin_t
        ry = ecy + lx * sin_t + ly * cos_t
        pts_in.append((rx, ry))
    draw.line(pts_in, fill=(208, 166, 78, int(92 * p_in)), width=int(1.3 * SS), joint="curve")

    # Delicate luminous planet orb gliding smoothly along the ellipse (Kepler's 2nd law!)
    M = (t - 4.1) * 1.45 - 0.5
    # Solve Kepler's equation E - e*sin(E) = M (3 Newton iterations)
    E = M
    for _ in range(3):
        E = E - (E - ecc * math.sin(E) - M) / (1.0 - ecc * math.cos(E))
    lx = a_r * math.cos(E)
    ly = b_r * math.sin(E)
    orb_x = ecx + lx * cos_t - ly * sin_t
    orb_y = ecy + lx * sin_t + ly * cos_t

    orb_a = clamp01((t - 4.4) / 0.55)
    if orb_a > 0.01:
        r_g = (13.0 + 3.0 * shimmer) * SS
        draw.ellipse([orb_x - r_g, orb_y - r_g, orb_x + r_g, orb_y + r_g], fill=(248, 220, 134, int(125 * orb_a)))
        draw_four_point_star(draw, orb_x, orb_y, (9.5 + 1.5 * shimmer) * SS,
                             fill=(252, 232, 158, int(245 * orb_a)),
                             outline=(146, 102, 36, int(225 * orb_a)))


def draw_hokupaa_bearing(
    draw: ImageDraw.ImageDraw,
    ctx: MapContext,
    fonts: dict,
    t: float,
    cam_cx: float,
    cam_cy: float,
    zoom: float,
):
    """Draw warm golden star-bearing line pointing true north from Hawaiʻi / Maui toward HŌKŪPAʻA."""
    prog = smootherstep((t - 6.15) / 1.45)
    if prog <= 0.005:
        return
    sx, sy = ctx.km_to_screen(*ctx.nodes_km["hawaii"], cam_cx, cam_cy, zoom)
    # True north straight up in Mercator lon_0=-150!
    # Keep HŌKŪPAʻA star cleanly inside top safe zone (y >= 265, label around y = 232..242!)
    target_y = max(288.0, sy - 215.0)
    cur_y = sy + (target_y - sy) * prog
    x_ss = sx * SS
    y0_ss = (sy - 14.0) * SS
    y1_ss = cur_y * SS

    shimmer = 0.5 + 0.5 * math.sin(t * 3.4)

    # Warm golden sight-bearing glow + crisp dashed/solid astronomical meridian ray
    draw.line([(x_ss, y0_ss), (x_ss, y1_ss)], fill=(248, 218, 126, int((92 + 30 * shimmer) * prog)), width=int(8.0 * SS))
    # Delicate gold-and-brass dashed bearing ticks along the ray
    y_cur = y0_ss
    dash_px = 14.0 * SS
    gap_px = 8.0 * SS
    while y_cur > y1_ss + 14.0 * SS:
        y_end = max(y1_ss + 12.0 * SS, y_cur - dash_px)
        draw.line([(x_ss, y_cur), (x_ss, y_end)], fill=(198, 150, 56, int(235 * prog)), width=int(2.4 * SS))
        y_cur -= (dash_px + gap_px)

    # Delicate upward directional chevron near top of ray
    if prog > 0.35:
        arr_a = clamp01((prog - 0.35) / 0.35)
        ay = y1_ss + 22.0 * SS
        draw.line([(x_ss - 7 * SS, ay + 9 * SS), (x_ss, ay), (x_ss + 7 * SS, ay + 9 * SS)],
                  fill=(182, 134, 44, int(225 * arr_a)), width=int(2.2 * SS))

    # Luminous 8-point Polaris / HŌKŪPAʻA star at the north apex
    star_rev = smootherstep((t - 6.85) / 0.65)
    if star_rev > 0.01:
        sc = ease_out_back(star_rev, s=1.15)
        for rad_b, a_b in [(30.0 + 5.0 * shimmer, 60), (18.0 + 3.0 * shimmer, 115)]:
            rb = rad_b * SS * sc
            draw.ellipse([x_ss - rb, y1_ss - rb, x_ss + rb, y1_ss + rb], fill=(248, 220, 128, int(a_b * star_rev)))
        draw_eight_point_star(
            draw, x_ss, y1_ss, (16.5 + 2.0 * shimmer) * SS * sc,
            fill=(250, 224, 134, int(250 * star_rev)),
            outline=(132, 92, 34, int(235 * star_rev)),
        )
        # Crisp tracked uppercase HŌKŪPAʻA label cleanly beside/above the star (inside y >= 225!)
        lbl_rev = smootherstep((t - 7.10) / 0.55)
        if lbl_rev > 0.01:
            lbl_x = (sx + 108.0) * SS
            lbl_y = (target_y - 2.0) * SS
            draw_tracked_text_centered(
                draw, lbl_x, lbl_y, "HŌKŪPAʻA", fonts["city_gold"],
                tracking_px=2.8 * SS,
                fill=(128, 84, 24, int(248 * lbl_rev)),
                halo_fill=(*COL_HALO_SEA, int(225 * lbl_rev)),
                halo_radius=int(3.6 * SS),
            )


def draw_archival_neatline_frame(draw: ImageDraw.ImageDraw):
    """Symmetric double hairline archival border with equal inset on ALL four sides."""
    m_out = 36 * SS
    m_in = 46 * SS
    w_ss, h_ss = W * SS, H * SS

    mat_col = (248, 240, 226, 215)
    draw.rectangle([0, 0, w_ss, m_out], fill=mat_col)
    draw.rectangle([0, h_ss - m_out, w_ss, h_ss], fill=mat_col)
    draw.rectangle([0, m_out, m_out, h_ss - m_out], fill=mat_col)
    draw.rectangle([w_ss - m_out, m_out, w_ss, h_ss - m_out], fill=mat_col)

    band_col = (238, 226, 204, 105)
    draw.rectangle([m_out, m_out, w_ss - m_out, m_in], fill=band_col)
    draw.rectangle([m_out, h_ss - m_in, w_ss - m_out, h_ss - m_out], fill=band_col)
    draw.rectangle([m_out, m_in, m_in, h_ss - m_in], fill=band_col)
    draw.rectangle([w_ss - m_in, m_in, w_ss - m_out, h_ss - m_in], fill=band_col)

    draw.rectangle([m_out, m_out, w_ss - m_out, h_ss - m_out], outline=(112, 88, 60, 215), width=int(2.2 * SS))
    draw.rectangle([m_in, m_in, w_ss - m_in, h_ss - m_in], outline=(156, 126, 82, 185), width=int(1.4 * SS))

    for cx0, cy0 in [
        (m_out, m_out), (w_ss - m_in, m_out),
        (m_out, h_ss - m_in), (w_ss - m_in, h_ss - m_in),
    ]:
        draw.rectangle([cx0, cy0, cx0 + (m_in - m_out), cy0 + (m_in - m_out)],
                       fill=(214, 174, 90, 150), outline=(112, 88, 60, 215), width=int(1.4 * SS))


def build_neatline_frame_1x() -> Image.Image:
    ov = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov, "RGBA")
    draw_archival_neatline_frame(draw)
    return ov.resize((W, H), Image.Resampling.LANCZOS)


def load_fonts() -> dict:
    return {
        "city_bold":   ImageFont.truetype(str(FONT_REGULAR), int(round(24 * SS))),
        "city_gold":   ImageFont.truetype(str(FONT_REGULAR), int(round(25.5 * SS))),
        "sea_italic":  ImageFont.truetype(str(FONT_ITALIC),  int(round(18.5 * SS))),
        "region_caps": ImageFont.truetype(str(FONT_REGULAR), int(round(16.5 * SS))),
    }


# ---------------------------------------------------------------------------
# Stage 3: Per-Frame Compositor
# ---------------------------------------------------------------------------
def render_frame(
    frame_idx: int,
    ctx: MapContext,
    base_rgb: Image.Image,
    fonts: dict,
    neatline_1x: Image.Image,
) -> Image.Image:
    spec = ctx.spec
    t = frame_idx / float(FPS)
    cam_cx, cam_cy, zoom = ctx.get_camera_state(t)

    # 1. Exact sub-pixel affine sample from oversampled watercolor base map
    scale_step = (spec.base_km_per_px / zoom) / ctx.buf_km_per_px
    a = scale_step
    c = ctx.buf_origin_px[0] + (cam_cx - ctx.mid_x_km) / ctx.buf_km_per_px - spec.base_center_screen[0] * scale_step
    e = scale_step
    f = ctx.buf_origin_px[1] - (cam_cy - ctx.mid_y_km) / ctx.buf_km_per_px - spec.base_center_screen[1] * scale_step

    frame_rgba = base_rgb.transform(
        (W, H),
        Image.Transform.AFFINE,
        (a, 0.0, c, 0.0, e, f),
        resample=Image.Resampling.BICUBIC,
    ).convert("RGBA")

    # 2. Supersampled 2x dynamic vector & typography overlay
    ov = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov, "RGBA")

    # 2a. Subtle Regional Land Labels (optional, e.g., DENMARK / SWEDEN)
    for rl in spec.region_labels:
        rx, ry = ctx.lonlat_to_screen(rl["lon"], rl["lat"], cam_cx, cam_cy, zoom)
        vis = (
            clamp01((rx - 95.0) / 70.0) * clamp01((W - 95.0 - rx) / 70.0)
            * clamp01((ry - 210.0) / 60.0) * clamp01((1375.0 - ry) / 60.0)
        )
        ra = int(round(rl.get("alpha", 150) * vis))
        if ra > 4:
            draw_tracked_text_centered(
                draw, rx * SS, ry * SS, rl["text"], fonts["region_caps"],
                tracking_px=5.0 * SS,
                fill=(*COL_REGION_TEXT, ra),
                halo_fill=(*COL_HALO_PAPER, int(ra * 0.72)),
                halo_radius=int(2.2 * SS),
            )

    # 2b. Italic Water Body Labels (level, unrotated baseline, strictly over open water)
    for wl in spec.water_labels:
        wx, wy = ctx.lonlat_to_screen(wl["lon"], wl["lat"], cam_cx, cam_cy, zoom)
        vis = (
            clamp01((wx - 85.0) / 75.0) * clamp01((W - 85.0 - wx) / 75.0)
            * clamp01((wy - 210.0) / 60.0) * clamp01((1380.0 - wy) / 60.0)
        )
        wa = int(round(224 * vis * clamp01(0.55 + 0.45 * smootherstep((t - 0.5) / 1.4))))
        if wa > 4:
            lines = wl["lines"]
            line_gap = wl.get("line_gap", 20.0)
            y_start = wy - 0.5 * line_gap * (len(lines) - 1)
            for idx_l, line_txt in enumerate(lines):
                draw_tracked_text_centered(
                    draw, wx * SS, (y_start + idx_l * line_gap) * SS, line_txt, fonts["sea_italic"],
                    tracking_px=wl.get("tracking", 3.2) * SS,
                    fill=(*COL_WATER_TEXT, wa),
                    halo_fill=(*COL_HALO_SEA, int(wa * 0.75)),
                    halo_radius=int(2.2 * SS),
                )

    # 2c. Episode-Specific Subtle Celestial / Reticle FX behind routes & nodes
    if spec.special_fx == "ep04_beacon":
        ret_a = smootherstep((t - 1.6) / 1.4)
        draw_astrolabe_reticle(draw, ctx, 29.92, 31.20, 74.0 * zoom, ret_a * 0.78, rot_deg=t * 4.5, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom)
    elif spec.special_fx == "ep05a_uraniborg":
        ret_a = smootherstep((t - 3.6) / 1.1)
        draw_astrolabe_reticle(draw, ctx, 12.70, 55.91, 56.0, ret_a * 0.75, rot_deg=t * 3.8, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom)
    elif spec.special_fx == "ep05b_kepler_ellipse":
        draw_kepler_ellipse_around_prague(draw, ctx, t, cam_cx, cam_cy, zoom)
    elif spec.special_fx == "ep06_atlas":
        ret_a = smootherstep((t - 6.2) / 1.4)
        draw_astrolabe_reticle(draw, ctx, 4.90, 52.37, 86.0, ret_a * 0.72, rot_deg=-t * 3.4, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom)
        ret_p = smootherstep((t - 0.6) / 1.2) * (1.0 - 0.25 * smootherstep((t - 6.0) / 2.0))
        draw_astrolabe_reticle(draw, ctx, 29.92, 31.20, 68.0, ret_p * 0.56, rot_deg=t * 2.8, cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom)

    # 2d. Animated Terracotta-Coral (or Golden-Coral) Dashed Routes
    for r_cfg, pts_km, cum_dist in ctx.routes_km:
        prog = smootherstep((t - r_cfg["t0"]) / max(0.05, r_cfg["t1"] - r_cfg["t0"]))
        draw_dashed_route(
            draw, ctx, pts_km, cum_dist, progress=prog,
            cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom,
            dash_km=r_cfg["dash_km"],
            gap_km=r_cfg["gap_km"],
            width_px=r_cfg.get("width_px", 4.8),
            color=r_cfg.get("color", COL_CORAL),
            alpha=r_cfg.get("alpha", 0.96),
            halo=r_cfg.get("halo", True),
            head_glow=r_cfg.get("head_glow", True),
        )

    # 2e. Ep 07 Warm Golden Star-Bearing Ray Pointing North Toward HŌKŪPAʻA
    if spec.special_fx == "ep07_hokupaa":
        draw_hokupaa_bearing(draw, ctx, fonts, t, cam_cx, cam_cy, zoom)

    # 2f. City / Waypoint Medallion Nodes
    node_screen = {}
    for key, n in spec.nodes.items():
        sx, sy = ctx.km_to_screen(*ctx.nodes_km[key], cam_cx, cam_cy, zoom)
        node_screen[key] = (sx, sy)
        t_rev = n["t_rev"]
        if t_rev <= 0.01:
            rev = clamp01(0.55 + 0.45 * smootherstep(t / 0.60))
            tsr = t + 0.12
        else:
            rev = smootherstep((t - t_rev) / 0.42)
            tsr = t - t_rev
        pulse = (0.5 + 0.5 * math.sin(max(0.0, t - t_rev) * 3.6)) if n["style"] in ("gold", "beacon", "observatory", "shipwreck") else 0.0
        draw_city_node(draw, sx, sy, rev, tsr, style=n["style"], pulse=pulse)

    # 2g. Crisp Tracked Uppercase EB Garamond City Labels (Zero Collision & Strictly Inside y=220..1360)
    for key, n in spec.nodes.items():
        t_lbl = n.get("label_t", n["t_rev"] + 0.06)
        rev = 1.0 if t_lbl <= 0.01 and t >= 0.35 else smootherstep((t - t_lbl) / 0.45)
        if t_lbl <= 0.01:
            rev = clamp01(0.55 + 0.45 * smootherstep(t / 0.55))
        if rev <= 0.005:
            continue
        sx, sy = node_screen[key]
        vis_edge = (
            clamp01((sx - 54.0) / 48.0) * clamp01((W - 54.0 - sx) / 48.0)
            * clamp01((sy - 160.0) / 48.0) * clamp01((1385.0 - sy) / 48.0)
        )
        eff_rev = rev * vis_edge
        if eff_rev <= 0.01:
            continue

        slide_y = (1.0 - ease_out_cubic(rev)) * 7.0
        lx = sx + n["label_dx"]
        ly = sy + n["label_dy"] + slide_y

        # Soft safety clamp inside inner neatline & strictly inside y = 225..1355
        margin_x = n.get("margin_x", 118.0)
        lx = max(margin_x, min(W - margin_x, lx))
        ly = max(225.0, min(1355.0, ly))

        a_txt = int(round(248 * eff_rev))
        a_halo = int(round(230 * eff_rev))
        is_gold = n.get("is_gold", False)
        txt_col = (126, 80, 22, a_txt) if is_gold else (*COL_ESPRESSO, a_txt)
        halo_rgb = COL_HALO_SEA if n.get("halo_type", "paper") == "sea" else COL_HALO_PAPER
        fnt = fonts["city_gold"] if is_gold else fonts["city_bold"]

        draw_tracked_text_centered(
            draw, lx * SS, ly * SS, n["label"], fnt,
            tracking_px=n.get("tracking", 2.7) * SS,
            fill=txt_col,
            halo_fill=(*halo_rgb, a_halo),
            halo_radius=int(3.6 * SS),
        )

    ov_1x = ov.resize((W, H), Image.Resampling.LANCZOS)
    final = Image.alpha_composite(frame_rgba, ov_1x)
    final = Image.alpha_composite(final, neatline_1x).convert("RGB")
    return final


def build_2frame_contact_sheet(frames_rgb: list[tuple[str, Image.Image]], out_path: Path):
    """Build a crisp side-by-side 2-frame QA contact sheet (with safe-zone reference tick)."""
    tw, th = 540, 960
    pad = 24
    n = len(frames_rgb)
    cols = 2
    rows = (n + 1) // 2
    sheet = Image.new("RGB", (tw * cols + pad * (cols + 1), th * rows + pad * (rows + 1)), (244, 236, 222))
    draw = ImageDraw.Draw(sheet)
    f_lbl = ImageFont.truetype(str(FONT_REGULAR), 24)

    for idx, (tag, img) in enumerate(frames_rgb):
        r, c = divmod(idx, cols)
        x0 = pad + c * (tw + pad)
        y0 = pad + r * (th + pad)
        thumb = img.resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (x0, y0))
        tw_tag = draw.textlength(tag, font=f_lbl)
        draw.rounded_rectangle([x0 + 14, y0 + 14, x0 + 14 + tw_tag + 24, y0 + 50], radius=9, fill=(46, 36, 33))
        draw.text((x0 + 26, y0 + 19), tag, font=f_lbl, fill=(250, 243, 230))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "PNG", optimize=True)
    print(f"      Saved QA contact sheet -> {out_path}")


# ---------------------------------------------------------------------------
# All 6 Episode Map Specifications (100% Verified WGS84 Coordinates!)
# ---------------------------------------------------------------------------
def get_all_specs() -> dict[str, MapSpec]:
    specs = {}

    # 1. Ep 03 — Aegean Sea (8.5s / 204f)
    specs["ep03"] = MapSpec(
        map_id="ep03",
        title="Ep 03 — Aegean Sea (Antikythera)",
        out_mp4=EPISODES_DIR / "03-antikythera-mechanism" / "video-clips" / "beat03_aegean_route_map.mp4",
        out_qa=EPISODES_DIR / "03-antikythera-mechanism" / "qa" / "route_map_qa.png",
        duration=8.5,
        proj_str="+proj=lcc +lat_1=32 +lat_2=39 +lat_0=35.5 +lon_0=26.4 +datum=WGS84 +units=km",
        center_lonlat=(26.4, 34.8),
        base_km_per_px=1.52,
        base_center_screen=(540.0, 810.0),
        clip_bbox=(-2.0, 8.0, 54.0, 56.0),
        grat_lat_range=(10, 54, 4),
        grat_lon_range=(4, 50, 4),
        compass_lonlat=(20.8, 32.1),
        compass_radius_px=116.0,
        rhumb_centers=[(20.8, 32.1, 40), (25.6, 36.8, 26)],
        cam_keys=[
            (0.00, 28.0, 33.8, 1.16),  # Open gently on Alexandria & Rhodes
            (2.80, 26.6, 34.9, 1.02),  # Widen across Eastern Med & Aegean
            (5.40, 25.9, 35.1, 1.00),  # Full 4-city maritime arc as Antikythera marks
            (8.50, 25.4, 35.6, 1.08),  # Delicate push toward Antikythera & Athens
        ],
        nodes={
            "alexandria": {
                "label": "ALEXANDRIA", "lon": 29.92, "lat": 31.20,
                "t_rev": 0.00, "style": "gold", "label_dx": -66.0, "label_dy": 38.0, "label_t": 0.10, "is_gold": False,
            },
            "rhodes": {
                "label": "RHODES", "lon": 28.22, "lat": 36.43,
                "t_rev": 2.25, "style": "coral", "label_dx": 78.0, "label_dy": -28.0, "label_t": 2.30, "is_gold": False,
            },
            "antikythera": {
                "label": "ANTIKYTHERA", "lon": 23.31, "lat": 35.87,
                "t_rev": 4.95, "style": "shipwreck", "label_dx": -108.0, "label_dy": 42.0, "label_t": 5.05, "is_gold": False, "halo_type": "sea", "margin_x": 136.0,
            },
            "athens": {
                "label": "ATHENS", "lon": 23.73, "lat": 37.98,
                "t_rev": 7.10, "style": "coral", "label_dx": -52.0, "label_dy": -34.0, "label_t": 7.15, "is_gold": False,
            },
        },
        routes=[
            {
                "name": "alex_rhodes",
                "lonlats": [(29.92, 31.20), (29.45, 33.40), (28.95, 35.15), (28.22, 36.43)],
                "t0": 0.55, "t1": 2.35, "dash_km": 32.0, "gap_km": 20.0, "width_px": 4.8, "color": COL_CORAL, "alpha": 0.96,
            },
            {
                "name": "rhodes_antikythera",
                "lonlats": [(28.22, 36.43), (26.55, 35.95), (24.75, 35.88), (23.31, 35.87)],
                "t0": 2.55, "t1": 5.05, "dash_km": 30.0, "gap_km": 19.0, "width_px": 4.8, "color": COL_CORAL, "alpha": 0.96,
            },
            {
                "name": "antikythera_athens",
                "lonlats": [(23.31, 35.87), (23.58, 36.68), (23.72, 37.38), (23.73, 37.98)],
                "t0": 5.45, "t1": 7.20, "dash_km": 24.0, "gap_km": 17.0, "width_px": 4.2, "color": COL_CORAL, "alpha": 0.85,
            },
        ],
        water_labels=[
            {"lines": ["AEGEAN", "SEA"], "lon": 25.05, "lat": 39.05, "line_gap": 20.0, "tracking": 3.4},
        ],
        micro_islands=["antikythera"],
        key_rivers=["Nile", "Maritsa", "Danube"],
        special_fx="ep03_shipwreck",
        qa_times=[(3.5, "t = 3.5s (Rhodes -> Antikythera)"), (7.8, "t = 7.8s (Full Aegean Route)")],
        seed=3003,
    )

    # 2. Ep 04 — Alexandria & Eastern Med (5.5s / 132f)
    specs["ep04"] = MapSpec(
        map_id="ep04",
        title="Ep 04 — Alexandria & Eastern Med (Hypatia)",
        out_mp4=EPISODES_DIR / "04-hypatia-armillary-sphere" / "video-clips" / "beat03a_alexandria_med_map.mp4",
        out_qa=EPISODES_DIR / "04-hypatia-armillary-sphere" / "qa" / "route_map_qa.png",
        duration=5.5,
        proj_str="+proj=lcc +lat_1=31 +lat_2=42 +lat_0=36.5 +lon_0=24.8 +datum=WGS84 +units=km",
        center_lonlat=(24.8, 35.8),
        base_km_per_px=2.92,
        base_center_screen=(540.0, 795.0),
        clip_bbox=(-14.0, -4.0, 64.0, 62.0),
        grat_lat_range=(0, 60, 6),
        grat_lon_range=(-12, 60, 6),
        compass_lonlat=(19.6, 27.6),
        compass_radius_px=112.0,
        rhumb_centers=[(19.6, 27.6, 42), (29.92, 31.20, 28)],
        cam_keys=[
            (0.00, 24.4, 36.0, 0.98),  # Wide sunlit Mediterranean basin (Rome, Athens, Antioch)
            (2.80, 25.0, 35.4, 1.03),  # Gentle glide inward as routes converge
            (5.50, 25.6, 34.6, 1.12),  # Warm push toward Alexandria while keeping all 4 cities & compass clean!
        ],
        nodes={
            "rome": {
                "label": "ROME", "lon": 12.50, "lat": 41.90,
                "t_rev": 0.10, "style": "coral", "label_dx": 22.0, "label_dy": -36.0, "label_t": 0.15, "is_gold": False,
            },
            "athens": {
                "label": "ATHENS", "lon": 23.73, "lat": 37.98,
                "t_rev": 0.25, "style": "coral", "label_dx": -18.0, "label_dy": -36.0, "label_t": 0.30, "is_gold": False,
            },
            "antioch": {
                "label": "ANTIOCH", "lon": 36.16, "lat": 36.20,
                "t_rev": 0.40, "style": "coral", "label_dx": -16.0, "label_dy": -36.0, "label_t": 0.45, "is_gold": False, "margin_x": 110.0,
            },
            "alexandria": {
                "label": "ALEXANDRIA", "lon": 29.92, "lat": 31.20,
                "t_rev": 0.00, "style": "beacon", "label_dx": -62.0, "label_dy": 46.0, "label_t": 0.10, "is_gold": True,
            },
        },
        routes=[
            {
                "name": "rome_alex",
                "lonlats": [(12.50, 41.90), (14.4, 38.4), (18.8, 35.9), (24.5, 33.4), (29.92, 31.20)],
                "t0": 0.55, "t1": 3.45, "dash_km": 62.0, "gap_km": 38.0, "width_px": 4.8, "color": COL_GOLD_CORAL, "alpha": 0.96,
            },
            {
                "name": "athens_alex",
                "lonlats": [(23.73, 37.98), (25.6, 35.8), (27.8, 33.5), (29.92, 31.20)],
                "t0": 0.85, "t1": 3.25, "dash_km": 54.0, "gap_km": 34.0, "width_px": 4.8, "color": COL_GOLD_CORAL, "alpha": 0.96,
            },
            {
                "name": "antioch_alex",
                "lonlats": [(36.16, 36.20), (34.6, 34.3), (32.4, 32.5), (29.92, 31.20)],
                "t0": 0.95, "t1": 3.30, "dash_km": 54.0, "gap_km": 34.0, "width_px": 4.8, "color": COL_GOLD_CORAL, "alpha": 0.96,
            },
        ],
        water_labels=[
            {"lines": ["MEDITERRANEAN", "SEA"], "lon": 18.8, "lat": 33.6, "line_gap": 20.0, "tracking": 3.0},
        ],
        key_rivers=["Nile", "Danube", "Euphrates", "Po"],
        special_fx="ep04_beacon",
        qa_times=[(2.1, "t = 2.1s (Converging Scholarly Routes)"), (4.9, "t = 4.9s (Alexandria Golden Beacon)")],
        seed=4004,
    )

    # 3. Ep 05a — Denmark & Hven (7.5s / 180f)
    specs["ep05a"] = MapSpec(
        map_id="ep05a",
        title="Ep 05a — Denmark & Hven (Uraniborg)",
        out_mp4=EPISODES_DIR / "05-tycho-brahe-uraniborg" / "video-clips" / "beat02_hven_route_map.mp4",
        out_qa=EPISODES_DIR / "05-tycho-brahe-uraniborg" / "qa" / "route_map_qa_hven.png",
        duration=7.5,
        proj_str="+proj=lcc +lat_1=54.5 +lat_2=57.5 +lat_0=56.0 +lon_0=12.0 +datum=WGS84 +units=km",
        center_lonlat=(12.2, 55.85),
        base_km_per_px=0.52,
        base_center_screen=(540.0, 790.0),
        clip_bbox=(4.0, 51.0, 21.0, 62.0),
        grat_lat_range=(52, 61, 1),
        grat_lon_range=(6, 20, 2),
        compass_lonlat=(13.78, 54.92),
        compass_radius_px=108.0,
        rhumb_centers=[(13.78, 54.92, 38), (12.70, 55.91, 24)],
        cam_keys=[
            (0.00, 11.70, 55.78, 0.96),  # Clean overview of Denmark & southern Sweden
            (2.80, 12.35, 55.82, 1.38),  # Smooth zoom into Zealand & Oresund Strait
            (5.40, 12.66, 55.84, 1.78),  # Crisp intimate view of Copenhagen -> Hven crossing
            (7.50, 12.68, 55.86, 1.86),  # Gentle luminous hold on Hven · Uraniborg
        ],
        nodes={
            "copenhagen": {
                "label": "COPENHAGEN", "lon": 12.57, "lat": 55.68,
                "t_rev": 0.45, "style": "coral", "label_dx": -128.0, "label_dy": 32.0, "label_t": 0.55, "is_gold": False, "margin_x": 140.0,
            },
            "hven": {
                "label": "HVEN · URANIBORG", "lon": 12.70, "lat": 55.91,
                "t_rev": 3.45, "style": "observatory", "label_dx": 152.0, "label_dy": -36.0, "label_t": 3.55, "is_gold": True, "margin_x": 168.0,
            },
        },
        routes=[
            {
                "name": "cph_hven",
                "lonlats": [(12.57, 55.68), (12.66, 55.76), (12.71, 55.84), (12.70, 55.91)],
                "t0": 1.65, "t1": 3.55, "dash_km": 4.2, "gap_km": 2.8, "width_px": 5.0, "color": COL_CORAL, "alpha": 0.98, "step_km": 0.6,
            },
        ],
        water_labels=[
            {"lines": ["ÖRESUND", "STRAIT"], "lon": 12.08, "lat": 56.28, "line_gap": 20.0, "tracking": 3.0},
        ],
        region_labels=[
            {"text": "DENMARK", "lon": 10.25, "lat": 55.88, "alpha": 155},
            {"text": "SWEDEN", "lon": 14.10, "lat": 56.55, "alpha": 155},
        ],
        micro_islands=["hven"],
        buf_scale=2.25,
        buf_pad=1.20,
        key_rivers=["Elbe"],
        special_fx="ep05a_uraniborg",
        qa_times=[(2.6, "t = 2.6s (Zooming to Öresund)"), (6.5, "t = 6.5s (Hven · Uraniborg Beacon)")],
        seed=5005,
    )

    # 4. Ep 05b — Hven to Prague (7.5s / 180f)
    specs["ep05b"] = MapSpec(
        map_id="ep05b",
        title="Ep 05b — Hven to Prague (Kepler Ellipse)",
        out_mp4=EPISODES_DIR / "05-tycho-brahe-uraniborg" / "video-clips" / "beat05_prague_route_map.mp4",
        out_qa=EPISODES_DIR / "05-tycho-brahe-uraniborg" / "qa" / "route_map_qa_prague.png",
        duration=7.5,
        proj_str="+proj=lcc +lat_1=48 +lat_2=56 +lat_0=52.5 +lon_0=13.5 +datum=WGS84 +units=km",
        center_lonlat=(13.5, 52.9),
        base_km_per_px=1.42,
        base_center_screen=(540.0, 800.0),
        clip_bbox=(-2.0, 40.0, 30.0, 66.0),
        grat_lat_range=(42, 64, 4),
        grat_lon_range=(0, 28, 4),
        compass_lonlat=(7.1, 50.8),
        compass_radius_px=116.0,
        rhumb_centers=[(7.1, 50.8, 38), (14.44, 50.08, 22)],
        cam_keys=[
            (0.00, 12.9, 54.4, 1.14),  # Open softly near Hven & Baltic coast
            (3.40, 13.5, 52.8, 1.00),  # Full Central Europe southward journey
            (7.50, 14.0, 51.9, 1.12),  # Gentle focus toward Prague & golden Kepler ellipse
        ],
        nodes={
            "hven": {
                "label": "HVEN", "lon": 12.70, "lat": 55.91,
                "t_rev": 0.00, "style": "gold", "label_dx": -66.0, "label_dy": -34.0, "label_t": 0.10, "is_gold": False,
            },
            "prague": {
                "label": "PRAGUE", "lon": 14.44, "lat": 50.08,
                "t_rev": 3.55, "style": "coral", "label_dx": -88.0, "label_dy": 46.0, "label_t": 3.65, "is_gold": True,
            },
        },
        routes=[
            {
                "name": "hven_prague",
                "lonlats": [(12.70, 55.91), (12.35, 54.25), (12.75, 52.45), (13.65, 51.15), (14.44, 50.08)],
                "t0": 0.70, "t1": 3.65, "dash_km": 30.0, "gap_km": 19.0, "width_px": 4.9, "color": COL_CORAL, "alpha": 0.96,
            },
        ],
        water_labels=[
            {"lines": ["BALTIC SEA"], "lon": 17.6, "lat": 55.45, "line_gap": 20.0, "tracking": 3.4},
        ],
        micro_islands=["hven"],
        key_rivers=["Elbe", "Danube", "Rhine", "Oder", "Vistula"],
        special_fx="ep05b_kepler_ellipse",
        qa_times=[(2.5, "t = 2.5s (Southward to Prague)"), (6.6, "t = 6.6s (Prague Kepler Ellipse)")],
        seed=5105,
    )

    # 5. Ep 06 — Alexandria to Amsterdam (10.5s / 252f)
    specs["ep06"] = MapSpec(
        map_id="ep06",
        title="Ep 06 — Alexandria to Amsterdam (Ptolemy -> Cellarius)",
        out_mp4=EPISODES_DIR / "06-celestial-globes-zodiac-atlases" / "video-clips" / "beat03_ptolemy_cellarius_map.mp4",
        out_qa=EPISODES_DIR / "06-celestial-globes-zodiac-atlases" / "qa" / "route_map_qa.png",
        duration=10.5,
        proj_str="+proj=lcc +lat_1=34 +lat_2=52 +lat_0=43.0 +lon_0=16.5 +datum=WGS84 +units=km",
        center_lonlat=(16.5, 42.4),
        base_km_per_px=4.42,
        base_center_screen=(540.0, 815.0),
        clip_bbox=(-38.0, -25.0, 82.0, 82.0),
        grat_lat_range=(-20, 80, 10),
        grat_lon_range=(-35, 80, 10),
        compass_lonlat=(2.5, 31.0),
        compass_radius_px=126.0,
        rhumb_centers=[(2.5, 31.0, 42), (17.5, 35.0, 26)],
        cam_keys=[
            (0.00, 24.5, 35.8, 1.24),  # Warm open on Alexandria & Eastern Mediterranean
            (3.20, 18.8, 40.8, 1.04),  # Glide NW across Mediterranean & Italy
            (6.80, 16.2, 42.5, 1.00),  # Sweeping full Alexandria -> Amsterdam frame (clean upper-L/R margins!)
            (10.50, 15.8, 42.8, 1.03), # Serene archival breathe
        ],
        nodes={
            "alexandria": {
                "label": "ALEXANDRIA", "lon": 29.92, "lat": 31.20,
                "t_rev": 0.00, "style": "gold", "label_dx": -64.0, "label_dy": 40.0, "label_t": 0.12, "is_gold": True,
            },
            "amsterdam": {
                "label": "AMSTERDAM", "lon": 4.90, "lat": 52.37,
                "t_rev": 6.55, "style": "coral", "label_dx": 44.0, "label_dy": -40.0, "label_t": 6.65, "is_gold": False,
            },
        },
        routes=[
            {
                "name": "alex_amsterdam",
                "lonlats": [
                    (29.92, 31.20), (24.4, 35.8), (17.6, 40.4),
                    (12.2, 44.6), (8.2, 48.8), (4.90, 52.37),
                ],
                "t0": 1.65, "t1": 6.70, "dash_km": 88.0, "gap_km": 52.0, "width_px": 5.0, "color": COL_CORAL, "alpha": 0.96,
            },
        ],
        water_labels=[
            {"lines": ["MEDITERRANEAN", "SEA"], "lon": 17.2, "lat": 34.4, "line_gap": 20.0, "tracking": 3.0},
        ],
        key_rivers=["Nile", "Danube", "Rhine", "Rhone", "Po", "Elbe"],
        special_fx="ep06_atlas",
        qa_times=[(4.2, "t = 4.2s (Sweeping NW Across Europe)"), (9.2, "t = 9.2s (Alexandria -> Amsterdam)")],
        seed=6006,
    )

    # 6. Ep 07 — Central Pacific Voyaging Arc (9.5s / 228f, Pacific-centered lon_0=-150!)
    specs["ep07"] = MapSpec(
        map_id="ep07",
        title="Ep 07 — Central Pacific Voyaging Arc (Polynesia -> Hawaiʻi)",
        out_mp4=EPISODES_DIR / "07-polynesian-star-compass" / "video-clips" / "beat02_pacific_voyage_map.mp4",
        out_qa=EPISODES_DIR / "07-polynesian-star-compass" / "qa" / "route_map_qa.png",
        duration=9.5,
        proj_str="+proj=merc +lon_0=-150.0 +datum=WGS84 +units=km",
        center_lonlat=(-149.5, 3.0),
        base_km_per_px=5.55,
        base_center_screen=(540.0, 825.0),
        clip_bbox=(-179.8, -36.0, -112.0, 42.0),  # Strictly west of antimeridian -> ZERO dateline wrap!
        grat_lat_range=(-30, 40, 10),
        grat_lon_range=(-175, -115, 10),
        compass_lonlat=(-134.8, -14.8),
        compass_radius_px=122.0,
        rhumb_centers=[(-134.8, -14.8, 40), (-156.33, 20.80, 26)],
        cam_keys=[
            (0.00, -147.2, -9.8, 1.24),  # Open warmly framing Tahiti & Marquesas
            (3.20, -146.0, -2.5, 1.08),  # Follow trade-wind arc northward across equator
            (6.40, -149.5,  2.8, 1.00),  # Full 2,500-mile voyaging arc to Hawaiʻi / Maui
            (9.50, -150.0,  3.6, 1.01),  # Majestic frame with HŌKŪPAʻA north star bearing!
        ],
        nodes={
            "tahiti": {
                "label": "TAHITI", "lon": -149.43, "lat": -17.65,
                "t_rev": 0.00, "style": "gold", "label_dx": -62.0, "label_dy": 38.0, "label_t": 0.12, "is_gold": False, "halo_type": "sea",
            },
            "marquesas": {
                "label": "MARQUESAS", "lon": -140.00, "lat": -9.00,
                "t_rev": 2.45, "style": "coral", "label_dx": 106.0, "label_dy": -24.0, "label_t": 2.52, "is_gold": False, "halo_type": "sea", "margin_x": 135.0,
            },
            "hawaii": {
                "label": "HAWAIʻI / MAUI", "lon": -156.33, "lat": 20.80,
                "t_rev": 6.10, "style": "beacon", "label_dx": -152.0, "label_dy": -22.0, "label_t": 6.18, "is_gold": True, "halo_type": "sea", "margin_x": 175.0,
            },
        },
        routes=[
            {
                "name": "tahiti_marquesas_hawaii",
                "lonlats": [
                    (-149.43, -17.65),
                    (-144.20, -14.20),
                    (-140.00,  -9.00),
                    (-142.40,   0.60),
                    (-148.20,  11.40),
                    (-156.33,  20.80),
                ],
                "t0": 0.65, "t1": 6.25, "dash_km": 112.0, "gap_km": 66.0, "width_px": 5.0, "color": COL_CORAL, "alpha": 0.96, "step_km": 12.0,
            },
        ],
        water_labels=[
            {"lines": ["PACIFIC", "OCEAN"], "lon": -162.8, "lat": 1.8, "line_gap": 22.0, "tracking": 4.2},
        ],
        pacific_mode=True,
        draw_rivers=False,
        south_calm_start=0.76,
        special_fx="ep07_hokupaa",
        qa_times=[(3.2, "t = 3.2s (Past Marquesas)"), (8.8, "t = 8.8s (Hawaiʻi / Maui + Hōkūpaʻa)")],
        seed=7007,
    )

    return specs


# ---------------------------------------------------------------------------
# Parallel Frame Worker Globals
# ---------------------------------------------------------------------------
_G_CTX = None
_G_BASE_RGB = None
_G_NEATLINE = None
_G_FONTS = None


def _worker_init():
    global _G_FONTS
    _G_FONTS = load_fonts()


def _render_frame_bytes(fidx: int) -> tuple[int, bytes]:
    img = render_frame(fidx, _G_CTX, _G_BASE_RGB, _G_FONTS, _G_NEATLINE)
    return fidx, img.tobytes()


def run_map(spec: MapSpec, land_gj: dict, lakes_gj: dict, riv_gj: dict, neatline_1x: Image.Image, preview_only: bool, workers: int) -> list[tuple[str, Image.Image]]:
    global _G_CTX, _G_BASE_RGB, _G_NEATLINE

    ctx = MapContext(spec)
    base_rgb = build_base_map(ctx, land_gj, lakes_gj, riv_gj)
    fonts = load_fonts()

    num_frames = int(round(spec.duration * FPS))
    qa_targets = {int(round(ts * FPS)): tag for ts, tag in spec.qa_times}

    if preview_only:
        qa_captured = []
        for fidx in sorted(qa_targets.keys()):
            img = render_frame(fidx, ctx, base_rgb, fonts, neatline_1x)
            qa_captured.append((qa_targets[fidx], img))
        build_2frame_contact_sheet(qa_captured, spec.out_qa)
        return qa_captured

    spec.out_mp4.parent.mkdir(parents=True, exist_ok=True)
    spec.out_qa.parent.mkdir(parents=True, exist_ok=True)

    print(f"[{spec.map_id}] Encoding {num_frames} frames ({spec.duration:.1f}s @ {FPS}fps) -> {spec.out_mp4}")
    t0 = time.time()

    ffmpeg_cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16",
        "-preset", "slow", "-movflags", "+faststart",
        str(spec.out_mp4),
    ]
    proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    _G_CTX = ctx
    _G_BASE_RGB = base_rgb
    _G_NEATLINE = neatline_1x

    qa_captured = []
    ctx_mp = mp.get_context("fork")
    with ctx_mp.Pool(processes=workers, initializer=_worker_init) as pool:
        for fidx, raw in pool.imap(_render_frame_bytes, range(num_frames), chunksize=4):
            proc.stdin.write(raw)
            if fidx in qa_targets:
                qa_captured.append((qa_targets[fidx], Image.frombytes("RGB", (W, H), raw)))
            if (fidx + 1) % 60 == 0 or fidx == num_frames - 1:
                print(f"      [{spec.map_id}] Frame {fidx+1:3d}/{num_frames} ({100.0*(fidx+1)/num_frames:5.1f}%) — {time.time()-t0:.1f}s")

    proc.stdin.close()
    stderr_out = proc.stderr.read().decode("utf-8", errors="ignore")
    rc = proc.wait()
    if rc != 0:
        print(f"FFmpeg failed on {spec.map_id}:\n{stderr_out}", file=sys.stderr)
        sys.exit(rc)

    print(f"[{spec.map_id}] Done in {time.time()-t0:.1f}s -> {spec.out_mp4}")
    build_2frame_contact_sheet(qa_captured, spec.out_qa)
    return qa_captured


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--map", default="all", help="ep03, ep04, ep05a, ep05b, ep06, ep07, or all")
    parser.add_argument("--preview-only", action="store_true", help="Render only 2-frame QA contact sheets")
    parser.add_argument("--workers", type=int, default=6, help="Parallel worker processes")
    args = parser.parse_args()

    print("Loading cached Natural Earth 50m GeoJSON datasets...")
    with open(LAND_GEOJSON, "r", encoding="utf-8") as f:
        land_gj = json.load(f)
    with open(LAKES_GEOJSON, "r", encoding="utf-8") as f:
        lakes_gj = json.load(f)
    with open(RIVERS_GEOJSON, "r", encoding="utf-8") as f:
        riv_gj = json.load(f)

    neatline_1x = build_neatline_frame_1x()
    specs = get_all_specs()
    targets = list(specs.keys()) if args.map == "all" else [m.strip() for m in args.map.split(",")]

    ep05_combined = []
    for k in targets:
        if k not in specs:
            print(f"Unknown map id: {k}", file=sys.stderr)
            sys.exit(1)
        captured = run_map(specs[k], land_gj, lakes_gj, riv_gj, neatline_1x, args.preview_only, args.workers)
        if k in ("ep05a", "ep05b"):
            ep05_combined.extend(captured)

    # Also build combined 4-frame QA sheet at episodes/05-tycho-brahe-uraniborg/qa/route_map_qa.png
    if len(ep05_combined) == 4:
        ep05_qa = EPISODES_DIR / "05-tycho-brahe-uraniborg" / "qa" / "route_map_qa.png"
        build_2frame_contact_sheet(ep05_combined, ep05_qa)


if __name__ == "__main__":
    main()
