#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 6 (Episodes 32, 33, 34, 36) Intentional GIS Route Map Factory
======================================================================================================
Museum-grade Natural Earth 50m + Pillow + EB Garamond animated watercolor route maps.
Follows the strict "Intentional Maps Only" rule — in Batch 6 (Ep 32–38), ONLY 4 episodes
narrate real geographic journeys / cultural spreads (Ep 35, 37, 38 intentionally have ZERO GIS maps):
  - Ep 32: Mount Parnassus -> Delphi -> Delos (Sacred Sanctuary Axis of Apollo)
  - Ep 33: Milan -> Ferrara -> Bologna -> Marseille (Renaissance Spread of Tarocchi)
  - Ep 34: Mount Olympus -> Athens -> Crete (Astraea's Golden Age Journey)
  - Ep 36: Aethiopia (Upper Nile) -> Jaffa Coast -> Aegean Sea (Cassiopeia & Andromeda Mythic Arc)

Matches 1:1 the locked Studio visual grammar (from render_route_maps_ep30.py): sunlit cold-press
cotton-paper grain, dusty-periwinkle sea with 3-ring shoreline hatching, warm-espresso coasts,
bronze curved graticule, whisper-thin portolan rhumb lines, brushed-brass 16-point compass rose,
terracotta-coral/gold dashed routes, tracked EB Garamond typography, and symmetric double-hairline
archival neatline.

Format: 9:16 vertical (1080x1920), 24fps, 5.50s (132 frames), H.264 yuv420p -crf 16.
Fast Reveal: 1.90x acceleration so 100% of routes, medallions & city labels are crisply drawn by t=2.1s.
Safe zone: ALL focal geography, routes, nodes, compass roses, and labels kept strictly inside
y = 320..1260 so top/bottom mobile UI & captions NEVER collide.
"""

import argparse
import hashlib
import json
import math
import multiprocessing as mp
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pyproj import Geod, Transformer
from scipy.ndimage import distance_transform_edt, gaussian_filter
from shapely.geometry import LineString, MultiPolygon, Polygon, box, shape

# ---------------------------------------------------------------------------
# Shared Paths & Visual Constants (Locked 1:1 to Batch 1–5 Studio DNA)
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

SAFE_X_MIN = 56.0
SAFE_X_MAX = W - 56.0
SAFE_Y_MIN = 320.0
SAFE_Y_MAX = 1260.0

# Palette — Sunlit Archival Watercolor (Exact Locked Pathfindr DNA)
COL_LAND_PAPER    = np.array([250, 243, 230], dtype=np.float32)  # #FAF3E6 Sunlit Warm Parchment
COL_LAND_BLUSH    = np.array([241, 224, 206], dtype=np.float32)  # Warm sand/blush coastal tint
COL_LAND_OCHRE    = np.array([232, 209, 186], dtype=np.float32)  # Delicate watercolor coast rim
COL_SEA_BASE      = np.array([220, 230, 236], dtype=np.float32)  # #DCE6EC Dusty periwinkle/celadon sea
COL_SEA_WASH      = np.array([196, 214, 224], dtype=np.float32)  # Soft watercolor coastal wash
COL_SEA_RIPPLE    = np.array([112, 140, 154], dtype=np.float32)  # Delicate water-hatching ripple
COL_COAST_INK     = np.array([62, 48, 41], dtype=np.float32)     # Warm espresso ink #3E3029
COL_RIVER_INK     = (126, 155, 169, 175)                         # Soft watercolor slate-blue rivers
COL_KEY_RIVER_INK = (98, 134, 152, 210)                          # Highlighted iconic rivers
COL_GRATICULE_SEA = (162, 138, 98, 72)                           # Warm bronze graticule
COL_CORAL         = (212, 99, 80)                                # #D46350 Terracotta-coral routes
COL_CORAL_DARK    = (166, 68, 52)                                # Crisp coral edge
COL_GOLD_CORAL    = (216, 124, 72)                               # Golden-coral scholarly blend
COL_BRASS         = (214, 174, 90)                               # #D6AE5A Champagne brushed brass
COL_BRASS_DARK    = (138, 104, 52)                               # Engraved antique brass shadow
COL_ESPRESSO      = (46, 36, 33)                                 # #2E2421 Crisp warm espresso text
COL_WATER_TEXT    = (58, 88, 106)                                # Crisp slate-teal water label
COL_REGION_TEXT   = (96, 80, 64)                                 # Crisp legible archival regional ink
COL_HALO_PAPER    = (250, 243, 230)                              # #FAF3E6 Clean parchment text halo
COL_HALO_SEA      = (218, 230, 236)                              # Clean water halo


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
# Map Specification Dataclass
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
    rhumb_centers: list[tuple[float, float, int]]
    cam_keys: list[tuple[float, float, float, float]]
    nodes: dict
    routes: list[dict]
    water_labels: list[dict]
    qa_times: list[tuple[float, str]]
    region_labels: list[dict] = field(default_factory=list)
    route_annotations: list[dict] = field(default_factory=list)
    reticles: list[dict] = field(default_factory=list)
    clip_bboxes: list[tuple[float, float, float, float]] | None = None
    wrap_grat_lon: bool = False
    buf_scale: float = 1.85
    buf_pad: float = 1.24
    seed: int = 6032
    south_calm_start: float = 0.72
    key_rivers: list[str] = field(default_factory=list)
    draw_rivers: bool = True
    ocean_swell: bool = False


# ---------------------------------------------------------------------------
# Projection & Buffer Geometry Context
# ---------------------------------------------------------------------------
class MapContext:
    def __init__(self, spec: MapSpec):
        self.spec = spec
        self.tf_fwd = Transformer.from_crs("EPSG:4326", spec.proj_str, always_xy=True)
        self.geod = Geod(ellps="WGS84")
        self.mid_x_km, self.mid_y_km = self.tf_fwd.transform(*spec.center_lonlat)
        self.buf_w = int(round(W * spec.buf_scale * spec.buf_pad)) // 2 * 2
        self.buf_h = int(round(H * spec.buf_scale * spec.buf_pad)) // 2 * 2
        self.buf_km_per_px = spec.base_km_per_px / spec.buf_scale
        self.buf_origin_px = (
            self.buf_w * 0.5,
            self.buf_h * (spec.base_center_screen[1] / H),
        )
        self.cam_keys_km = []
        for t_s, lon, lat, zm in spec.cam_keys:
            xk, yk = self.tf_fwd.transform(lon, lat)
            self.cam_keys_km.append((t_s, xk, yk, zm))

        self.nodes_km = {}
        for k, n in spec.nodes.items():
            xk, yk = self.tf_fwd.transform(n["lon"], n["lat"])
            self.nodes_km[k] = (xk, yk)

        self.routes_km = []
        for r in spec.routes:
            if r.get("geodesic", False) and len(r["lonlats"]) == 2:
                (lon1, lat1), (lon2, lat2) = r["lonlats"]
                mid_pts = self.geod.npts(lon1, lat1, lon2, lat2, r.get("geod_pts", 120))
                geo_lonlats = [(lon1, lat1)] + list(mid_pts) + [(lon2, lat2)]
                raw = np.array([self.tf_fwd.transform(lon, lat) for lon, lat in geo_lonlats], dtype=np.float64)
            else:
                proj_pts = [self.tf_fwd.transform(lon, lat) for lon, lat in r["lonlats"]]
                raw = catmull_rom_spline(proj_pts, samples_per_seg=r.get("samples", 36))
            step = r.get("step_km", max(1.0, spec.base_km_per_px * 1.6))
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
    if arr.shape[0] < 2:
        return []
    if np.max(np.abs(np.diff(arr[:, 0]))) > 170.0:
        return []
    xs, ys = ctx.tf_fwd.transform(arr[:, 0], arr[:, 1])
    bx = ctx.buf_origin_px[0] + (xs - ctx.mid_x_km) / ctx.buf_km_per_px
    by = ctx.buf_origin_px[1] - (ys - ctx.mid_y_km) / ctx.buf_km_per_px
    if not (np.all(np.isfinite(bx)) and np.all(np.isfinite(by))):
        return []
    return list(zip(bx.tolist(), by.tolist()))


def draw_compass_rose_on_base(img_rgba: Image.Image, ctx: MapContext, lon: float, lat: float, radius_px: float):
    """Draw the exact locked museum-grade 16-point brushed-brass archival compass rose."""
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


def build_base_map(ctx: MapContext, land_gj: dict, lakes_gj: dict, riv_gj: dict) -> tuple[Image.Image, np.ndarray]:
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
        "clips": spec.clip_bboxes,
        "wgl": spec.wrap_grat_lon,
        "glat": spec.grat_lat_range,
        "glon": spec.grat_lon_range,
        "comp": [spec.compass_lonlat, spec.compass_radius_px],
        "rhumb": spec.rhumb_centers,
        "buf": [spec.buf_scale, spec.buf_pad],
        "seed": spec.seed,
        "sc": spec.south_calm_start,
        "riv": [spec.draw_rivers, spec.key_rivers],
        "swell": spec.ocean_swell,
        "v": 8,
    }, sort_keys=True)
    hsh = hashlib.md5(cache_key_payload.encode("utf-8")).hexdigest()[:10]
    cache_path = cache_dir / f"base_{spec.map_id}_{hsh}.png"
    mask_cache_path = cache_dir / f"mask_{spec.map_id}_{hsh}.png"
    if cache_path.exists() and mask_cache_path.exists():
        print(f"[{spec.map_id}] Loaded cached base map -> {cache_path.name}")
        land_mask = np.asarray(Image.open(mask_cache_path).convert("L"), dtype=np.uint8) > 127
        return Image.open(cache_path).convert("RGB"), land_mask

    t0 = time.time()
    buf_w, buf_h = ctx.buf_w, ctx.buf_h
    print(f"[{spec.map_id}] Building {buf_w}x{buf_h} archival watercolor base map (NE 50m)...")

    clip_geos = [box(*bb) for bb in spec.clip_bboxes] if spec.clip_bboxes else [box(*spec.clip_bbox)]
    land_img = Image.new("L", (buf_w, buf_h), 0)
    land_draw = ImageDraw.Draw(land_img)

    land_polys_drawn = 0
    for feat in land_gj["features"]:
        geom = shape(feat["geometry"])
        for clip_geo in clip_geos:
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

    # Subtract real Natural Earth 50m Lakes
    lakes_drawn = 0
    for feat in lakes_gj["features"]:
        sr = feat["properties"].get("scalerank", 9)
        if sr is not None and sr > 5:
            continue
        geom = shape(feat["geometry"])
        for clip_geo in clip_geos:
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
    sea_coast_wash = np.exp(-dist_sea / (30.0 * (1.0 + 0.18 * wash)))
    sea_rgb = (
        COL_SEA_BASE[None, None, :] * (1.0 - 0.72 * sea_coast_wash[..., None])
        + COL_SEA_WASH[None, None, :] * (0.72 * sea_coast_wash[..., None])
    )
    sea_rgb += (wash[..., None] * np.array([2.8, 3.8, 3.4], dtype=np.float32))
    sea_rgb += (paper_tooth[..., None] * 3.2)

    # 3-ring shoreline hatching offshore
    ripple_alpha = np.zeros_like(dist_sea)
    for d0, width, peak in [(7.5, 1.35, 0.34), (16.5, 1.45, 0.21), (27.0, 1.60, 0.11)]:
        band = np.exp(-0.5 * ((dist_sea - d0) / width) ** 2)
        ripple_alpha = np.maximum(ripple_alpha, band * peak)
    ripple_alpha *= np.clip(0.82 + 0.18 * paper_tooth, 0.55, 1.0)
    sea_rgb = sea_rgb * (1.0 - ripple_alpha[..., None]) + COL_SEA_RIPPLE[None, None, :] * ripple_alpha[..., None]

    # Combine Land + Sea cleanly
    soft_land = gaussian_filter(land_mask.astype(np.float32), sigma=0.72)
    rgb = sea_rgb * (1.0 - soft_land[..., None]) + land_rgb * soft_land[..., None]

    # Crisp warm-espresso hand-inked coastline contour
    coast_dist = dist_land + dist_sea
    coast_ink = np.exp(-0.5 * ((coast_dist - 0.5) / 1.20) ** 2) * 0.72
    rgb = rgb * (1.0 - coast_ink[..., None]) + COL_COAST_INK[None, None, :] * coast_ink[..., None]

    # Subtle sunlit warmth glow across middle focal band + serene southern calm wash
    yy = np.linspace(0.0, 1.0, buf_h, dtype=np.float32)[:, None]
    sun_glow = np.exp(-0.5 * ((yy - 0.42) / 0.22) ** 2) * 5.0
    rgb += sun_glow[..., None] * np.array([1.0, 0.86, 0.58], dtype=np.float32)

    south_calm = np.clip((yy - spec.south_calm_start) / 0.18, 0.0, 1.0) ** 1.4 * 0.42
    rgb = rgb * (1.0 - south_calm[..., None]) + COL_LAND_PAPER[None, None, :] * south_calm[..., None]

    base_rgba = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")

    # --- Draw Verified Rivers ---
    rivers_drawn = 0
    if spec.draw_rivers:
        river_layer = Image.new("RGBA", (buf_w, buf_h), (0, 0, 0, 0))
        rdraw = ImageDraw.Draw(river_layer, "RGBA")
        for feat in riv_gj["features"]:
            sr = feat["properties"].get("scalerank", 9)
            nm = feat["properties"].get("name") or ""
            is_key = any(k.lower() in nm.lower() for k in spec.key_rivers)
            if not is_key and (sr is None or sr > 4):
                continue
            geom = shape(feat["geometry"])
            for clip_geo in clip_geos:
                if not geom.intersects(clip_geo):
                    continue
                clipped = geom.intersection(clip_geo)
                lines = [clipped] if isinstance(clipped, LineString) else (
                    [g for g in clipped.geoms if isinstance(g, LineString)] if hasattr(clipped, "geoms") else []
                )
                for ln in lines:
                    pts = project_ring_to_buf(ctx, ln.coords)
                    if len(pts) >= 2:
                        w_px = 4 if is_key else 2
                        col_r = COL_KEY_RIVER_INK if is_key else COL_RIVER_INK
                        rdraw.line(pts, fill=col_r, width=w_px, joint="curve")
                        rivers_drawn += 1
        base_rgba = Image.alpha_composite(base_rgba, river_layer)

    # --- Draw True Curved Graticule + Whisper-Thin Portolan Rhumb Lines ---
    grat_layer = Image.new("RGBA", (buf_w, buf_h), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grat_layer, "RGBA")

    lat0, lat1, lat_step = spec.grat_lat_range
    lon0, lon1, lon_step = spec.grat_lon_range

    for lat in range(lat0, lat1 + 1, lat_step):
        lons_raw = np.linspace(float(lon0), float(lon1), 260)
        lons = ((lons_raw + 180.0) % 360.0) - 180.0 if spec.wrap_grat_lon else lons_raw
        xs, ys = ctx.tf_fwd.transform(lons, np.full_like(lons, float(lat)))
        bx = ctx.buf_origin_px[0] + (xs - ctx.mid_x_km) / ctx.buf_km_per_px
        by = ctx.buf_origin_px[1] - (ys - ctx.mid_y_km) / ctx.buf_km_per_px
        seg = []
        for x_p, y_p in zip(bx.tolist(), by.tolist()):
            if not (math.isfinite(x_p) and math.isfinite(y_p)):
                if len(seg) >= 2:
                    gdraw.line(seg, fill=COL_GRATICULE_SEA, width=2)
                seg = []
                continue
            if seg and abs(x_p - seg[-1][0]) > buf_w * 0.25:
                if len(seg) >= 2:
                    gdraw.line(seg, fill=COL_GRATICULE_SEA, width=2)
                seg = []
            seg.append((x_p, y_p))
        if len(seg) >= 2:
            gdraw.line(seg, fill=COL_GRATICULE_SEA, width=2)

    for lon_raw in range(lon0, lon1 + 1, lon_step):
        lon_w = ((float(lon_raw) + 180.0) % 360.0) - 180.0 if spec.wrap_grat_lon else float(lon_raw)
        lats = np.linspace(float(lat0), float(lat1), 220)
        xs, ys = ctx.tf_fwd.transform(np.full_like(lats, lon_w), lats)
        bx = ctx.buf_origin_px[0] + (xs - ctx.mid_x_km) / ctx.buf_km_per_px
        by = ctx.buf_origin_px[1] - (ys - ctx.mid_y_km) / ctx.buf_km_per_px
        gdraw.line(list(zip(bx.tolist(), by.tolist())), fill=COL_GRATICULE_SEA, width=2)

    for rlon, rlat, ralpha in spec.rhumb_centers:
        rcx, rcy = ctx.lonlat_to_buf_px(rlon, rlat)
        for k in range(16):
            ang = math.radians(k * 22.5)
            x2 = rcx + math.cos(ang) * 4600.0
            y2 = rcy + math.sin(ang) * 4600.0
            gdraw.line([(rcx, rcy), (x2, y2)], fill=(176, 148, 98, ralpha), width=2)

    base_rgba = Image.alpha_composite(base_rgba, grat_layer)

    # --- Brushed-Brass 16-Point Archival Compass Rose ---
    draw_compass_rose_on_base(base_rgba, ctx, spec.compass_lonlat[0], spec.compass_lonlat[1], radius_px=spec.compass_radius_px)

    print(f"      Base map built cleanly in {time.time()-t0:.2f}s (land={land_polys_drawn}, lakes={lakes_drawn}, rivers={rivers_drawn})")
    out_rgb = base_rgba.convert("RGB")
    out_rgb.save(cache_path, "PNG")
    land_img.save(mask_cache_path, "PNG")
    return out_rgb, land_mask


# ---------------------------------------------------------------------------
# Stage 2: Supersampled Vector, Typography & Archival Motif Helpers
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


def draw_eight_point_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, r_maj: float, fill: tuple, outline: tuple):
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
        if s1 - s0 > max(0.5, dash_km * 0.08):
            n_sub = max(3, int(math.ceil((s1 - s0) / max(0.8, dash_km * 0.22))) + 1)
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
    node_scale: float = 1.0,
):
    if reveal <= 0.005:
        return
    sc = ease_out_back(reveal, s=1.15) * node_scale
    alpha = clamp01(reveal * 1.4)
    cx, cy = sx * SS, sy * SS

    if 0.0 < t_since_reveal < 1.35:
        rp = clamp01(t_since_reveal / 1.35)
        r_rip = (12.0 + 36.0 * ease_out_cubic(rp)) * SS * node_scale
        a_rip = int(round((1.0 - rp) ** 1.55 * 185))
        c_rip = (214, 174, 90) if style in ("gold", "beacon", "observatory") else COL_CORAL
        draw.ellipse([cx - r_rip, cy - r_rip, cx + r_rip, cy + r_rip], outline=(*c_rip, a_rip), width=int(2.2 * SS))

    if style == "beacon":
        for rad_b, a_b in [(40.0 + 9.0 * pulse, 42), (26.0 + 5.0 * pulse, 78), (17.5 + 3.0 * pulse, 128)]:
            rb = rad_b * SS * sc
            draw.ellipse([cx - rb, cy - rb, cx + rb, cy + rb], fill=(246, 214, 122, int(a_b * alpha)))
        draw_eight_point_star(
            draw, cx, cy, (21.5 + 3.0 * pulse) * SS * sc,
            fill=(244, 210, 118, int(215 * alpha)),
            outline=(164, 120, 48, int(195 * alpha)),
        )
        r_outer = 10.8 * SS * sc
        draw.ellipse([cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], fill=(252, 240, 204, int(248 * alpha)), outline=(136, 98, 42, int(240 * alpha)), width=int(2.0 * SS))
        r_core = 6.2 * SS * sc
        draw.ellipse([cx - r_core, cy - r_core, cx + r_core, cy + r_core], fill=(232, 178, 66, int(255 * alpha)), outline=(146, 102, 36, int(235 * alpha)), width=int(1.4 * SS))
        r_sp = 2.2 * SS * sc
        draw.ellipse([cx - r_sp, cy - r_sp, cx + r_sp, cy + r_sp], fill=(255, 252, 238, int(245 * alpha)))
        return

    if style == "observatory":
        for rad_b, a_b in [(34.0 + 7.0 * pulse, 46), (20.0 + 4.0 * pulse, 90)]:
            rb = rad_b * SS * sc
            draw.ellipse([cx - rb, cy - rb, cx + rb, cy + rb], fill=(246, 216, 130, int(a_b * alpha)))
        r_ring = 15.2 * SS * sc
        draw.ellipse([cx - r_ring, cy - r_ring, cx + r_ring, cy + r_ring], outline=(*COL_BRASS_DARK, int(215 * alpha)), width=int(1.8 * SS))
        draw_eight_point_star(
            draw, cx, cy, (18.2 + 2.0 * pulse) * SS * sc,
            fill=(242, 206, 112, int(245 * alpha)),
            outline=(122, 88, 40, int(230 * alpha)),
        )
        r_core = 5.0 * SS * sc
        draw.ellipse([cx - r_core, cy - r_core, cx + r_core, cy + r_core], fill=(*COL_CORAL, int(245 * alpha)), outline=(*COL_CORAL_DARK, int(225 * alpha)), width=int(1.2 * SS))
        return

    if style == "gold":
        r_halo = (19.0 + 5.5 * pulse) * SS * sc
        draw.ellipse([cx - r_halo, cy - r_halo, cx + r_halo, cy + r_halo], fill=(245, 214, 130, int((78 + 38 * pulse) * alpha)))
        r_halo2 = (12.5 + 3.0 * pulse) * SS * sc
        draw.ellipse([cx - r_halo2, cy - r_halo2, cx + r_halo2, cy + r_halo2], fill=(248, 224, 148, int((115 + 35 * pulse) * alpha)))
    else:
        r_halo = (14.0 + 2.5 * pulse) * SS * sc
        draw.ellipse([cx - r_halo, cy - r_halo, cx + r_halo, cy + r_halo], fill=(250, 243, 230, int(185 * alpha)))

    r_outer = 10.6 * SS * sc
    r_inner = 6.0 * SS * sc
    t_len = 14.2 * SS * sc
    for ang_deg in (0, 90, 180, 270):
        ang = math.radians(ang_deg)
        draw.line(
            [(cx + math.cos(ang) * r_outer, cy + math.sin(ang) * r_outer),
             (cx + math.cos(ang) * t_len, cy + math.sin(ang) * t_len)],
            fill=(*COL_BRASS_DARK, int(195 * alpha)),
            width=int(1.6 * SS),
        )
    draw.ellipse([cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], fill=(248, 236, 206, int(238 * alpha)), outline=(*COL_BRASS_DARK, int(230 * alpha)), width=int(2.0 * SS))
    r_brass = 8.6 * SS * sc
    draw.ellipse([cx - r_brass, cy - r_brass, cx + r_brass, cy + r_brass], outline=(*COL_BRASS, int(240 * alpha)), width=int(2.2 * SS))

    core_col = (232, 180, 74) if style == "gold" else COL_CORAL
    core_rim = (140, 102, 42) if style == "gold" else COL_CORAL_DARK
    draw.ellipse([cx - r_inner, cy - r_inner, cx + r_inner, cy + r_inner], fill=(*core_col, int(250 * alpha)), outline=(*core_rim, int(230 * alpha)), width=int(1.4 * SS))
    r_sp = 2.0 * SS * sc
    draw.ellipse([cx - r_inner * 0.35 - r_sp, cy - r_inner * 0.35 - r_sp,
                  cx - r_inner * 0.35 + r_sp, cy - r_inner * 0.35 + r_sp], fill=(255, 248, 232, int(225 * alpha)))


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
        "city_bold":    ImageFont.truetype(str(FONT_REGULAR), int(round(23.5 * SS))),
        "city_gold":    ImageFont.truetype(str(FONT_REGULAR), int(round(25.0 * SS))),
        "sea_italic":   ImageFont.truetype(str(FONT_ITALIC),  int(round(13.6 * SS))),
        "sea_narrow":   ImageFont.truetype(str(FONT_ITALIC),  int(round(11.8 * SS))),
        "sea_tiny":     ImageFont.truetype(str(FONT_ITALIC),  int(round(10.0 * SS))),
        "region_caps":  ImageFont.truetype(str(FONT_REGULAR), int(round(16.5 * SS))),
        "route_note":   ImageFont.truetype(str(FONT_REGULAR), int(round(18.5 * SS))),
    }


def _leader_stop_point(sx: float, sy: float, lx: float, ly: float, half_w: float, half_h: float) -> tuple[float, float] | None:
    """Compute a crisp engraved callout leader endpoint stopping cleanly outside the label box."""
    dx = lx - sx
    dy = ly - sy
    dist = math.hypot(dx, dy)
    if dist < 24.0:
        return None
    bx = half_w + 10.0
    by = half_h + 8.0
    tx = (bx / abs(dx)) if abs(dx) > 1e-4 else 1e9
    ty = (by / abs(dy)) if abs(dy) > 1e-4 else 1e9
    t_box = min(tx, ty)
    frac_end = 1.0 - t_box
    frac_start = 15.0 / dist
    if frac_end <= frac_start + 0.04:
        return None
    p1x = sx + dx * frac_end
    p1y = sy + dy * frac_end
    return p1x, p1y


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

    ov = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov, "RGBA")

    # 1. Subtle Regional Labels
    for rl in spec.region_labels:
        rx, ry = ctx.lonlat_to_screen(rl["lon"], rl["lat"], cam_cx, cam_cy, zoom)
        vis = (
            clamp01((rx - 95.0) / 70.0) * clamp01((W - 95.0 - rx) / 70.0)
            * clamp01((ry - 260.0) / 50.0) * clamp01((1310.0 - ry) / 50.0)
        )
        ra = int(round(rl.get("alpha", 145) * vis))
        if ra > 4:
            draw_tracked_text_centered(
                draw, rx * SS, ry * SS, rl["text"], fonts["region_caps"],
                tracking_px=5.2 * SS,
                fill=(*COL_REGION_TEXT, ra),
                halo_fill=(*COL_HALO_PAPER, int(ra * 0.72)),
                halo_radius=int(2.2 * SS),
            )

    # 2. Italic Water Body Labels (Strictly pure water, 0 land pixels!)
    for wl in spec.water_labels:
        wx, wy = ctx.lonlat_to_screen(wl["lon"], wl["lat"], cam_cx, cam_cy, zoom)
        vis = (
            clamp01((wx - 70.0) / 55.0) * clamp01((W - 70.0 - wx) / 55.0)
            * clamp01((wy - 260.0) / 50.0) * clamp01((1310.0 - wy) / 50.0)
        )
        wa = int(round(wl.get("alpha", 224) * vis * clamp01(0.55 + 0.45 * smootherstep((t - 0.35) / 1.1))))
        if wa > 4:
            fnt_w = fonts[wl.get("font_key", "sea_italic")]
            lines = wl["lines"]
            line_gap = wl.get("line_gap", 18.0)
            line_dx = wl.get("line_dx", [0.0] * len(lines))
            y_start = wy - 0.5 * line_gap * (len(lines) - 1)
            for idx_l, line_txt in enumerate(lines):
                lx_line = wx + (line_dx[idx_l] if idx_l < len(line_dx) else 0.0)
                draw_tracked_text_centered(
                    draw, lx_line * SS, (y_start + idx_l * line_gap) * SS, line_txt, fnt_w,
                    tracking_px=wl.get("tracking", 2.6) * SS,
                    fill=(*COL_WATER_TEXT, wa),
                    halo_fill=(*COL_HALO_SEA, int(wa * 0.75)),
                    halo_radius=int(wl.get("halo_radius", 2.0) * SS),
                )

    # Locked 1.90x fast destination reveal so 100% of routes & city labels are crisply drawn by t=2.1s!
    t_anim = t * 1.90

    # 3. Delicate Rotating Brass Astrolabe Reticles
    for ret in spec.reticles:
        ret_a = smootherstep((t_anim - ret["t0"]) / ret.get("fade", 0.85))
        draw_astrolabe_reticle(
            draw, ctx, ret["lon"], ret["lat"],
            radius_px_1x=ret.get("radius", 54.0),
            alpha=ret_a * ret.get("alpha", 0.72),
            rot_deg=t * ret.get("speed", 3.8),
            cam_cx=cam_cx, cam_cy=cam_cy, zoom=zoom,
        )

    # 4. Animated Terracotta-Coral / Gold Dashed Routes
    for r_cfg, pts_km, cum_dist in ctx.routes_km:
        prog = smootherstep((t_anim - r_cfg["t0"]) / max(0.05, r_cfg["t1"] - r_cfg["t0"]))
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

    # 5. City / Waypoint Medallion Nodes (Draw beacons first if a tiny companion sits on its shoulder, or normal order)
    node_screen = {}
    for key, n in spec.nodes.items():
        sx, sy = ctx.km_to_screen(*ctx.nodes_km[key], cam_cx, cam_cy, zoom)
        node_screen[key] = (sx, sy)

    ordered_keys = sorted(spec.nodes.keys(), key=lambda k: spec.nodes[k].get("z_order", 1 if spec.nodes[k]["style"] == "beacon" else 0))
    for key in ordered_keys:
        n = spec.nodes[key]
        sx, sy = node_screen[key]
        t_rev = n["t_rev"]
        if t_rev <= 0.01:
            rev = clamp01(0.65 + 0.35 * smootherstep(t_anim / 0.55))
            tsr = t_anim + 0.12
        else:
            rev = smootherstep((t_anim - t_rev) / 0.38)
            tsr = t_anim - t_rev
        pulse = (0.5 + 0.5 * math.sin(max(0.0, t_anim - t_rev) * 3.6)) if n["style"] in ("gold", "beacon", "observatory") else 0.0
        draw_city_node(draw, sx, sy, rev, tsr, style=n["style"], pulse=pulse, node_scale=n.get("node_scale", 1.0))

    # 6. Crisp Tracked Uppercase EB Garamond City Labels (Strictly Inside Safe Zone y=320..1260)
    for key, n in spec.nodes.items():
        t_lbl = n.get("label_t", n["t_rev"] + 0.05)
        rev = 1.0 if t_lbl <= 0.01 and t_anim >= 0.35 else smootherstep((t_anim - t_lbl) / 0.40)
        if t_lbl <= 0.01:
            rev = clamp01(0.65 + 0.35 * smootherstep(t_anim / 0.50))
        if rev <= 0.005:
            continue
        sx, sy = node_screen[key]
        vis_edge = (
            clamp01((sx - 54.0) / 48.0) * clamp01((W - 54.0 - sx) / 48.0)
            * clamp01((sy - 240.0) / 48.0) * clamp01((1310.0 - sy) / 48.0)
        )
        eff_rev = rev * vis_edge
        if eff_rev <= 0.01:
            continue

        slide_y = (1.0 - ease_out_cubic(rev)) * 7.0
        lx = sx + n["label_dx"]
        ly = sy + n["label_dy"] + slide_y

        margin_x = n.get("margin_x", 118.0)
        lx = max(margin_x, min(W - margin_x, lx))
        ly = max(SAFE_Y_MIN + 18.0, min(SAFE_Y_MAX - 18.0, ly))

        is_gold = n.get("is_gold", False)
        fnt = fonts["city_gold"] if is_gold else fonts["city_bold"]
        trk_1x = n.get("tracking", 2.4)
        lbl_lines = n["label"].split("\n")
        line_gap = n.get("line_gap", 25.0)
        line_widths = [
            (sum(draw.textlength(ch, font=fnt) for ch in ln) + (trk_1x * SS) * max(0, len(ln) - 1)) / SS
            for ln in lbl_lines
        ]
        tw_1x = max(line_widths)
        th_half = 12.5 + 0.5 * line_gap * (len(lbl_lines) - 1)

        if n.get("leader", False):
            dx_l = lx - sx
            dy_l = ly - sy
            dist_l = math.hypot(dx_l, dy_l)
            end_pt = _leader_stop_point(sx, sy, lx, ly, half_w=tw_1x * 0.5, half_h=th_half)
            if end_pt is not None and dist_l > 24.0:
                ux, uy = dx_l / dist_l, dy_l / dist_l
                start_off = 15.0 * n.get("node_scale", 1.0)
                p0 = ((sx + ux * start_off) * SS, (sy + uy * start_off) * SS)
                p1 = (end_pt[0] * SS, end_pt[1] * SS)
                draw.line([p0, p1], fill=(*COL_BRASS_DARK, int(168 * eff_rev)), width=int(1.25 * SS))

        a_txt = int(round(248 * eff_rev))
        a_halo = int(round(232 * eff_rev))
        txt_col = (126, 80, 22, a_txt) if is_gold else (*COL_ESPRESSO, a_txt)
        halo_rgb = COL_HALO_SEA if n.get("halo_type", "paper") == "sea" else COL_HALO_PAPER

        y_start_lbl = ly - 0.5 * line_gap * (len(lbl_lines) - 1)
        for idx_ln, ln_txt in enumerate(lbl_lines):
            draw_tracked_text_centered(
                draw, lx * SS, (y_start_lbl + idx_ln * line_gap) * SS, ln_txt, fnt,
                tracking_px=trk_1x * SS,
                fill=txt_col,
                halo_fill=(*halo_rgb, a_halo),
                halo_radius=int(3.6 * SS),
            )

    ov_1x = ov.resize((W, H), Image.Resampling.LANCZOS)
    final = Image.alpha_composite(frame_rgba, ov_1x)
    final = Image.alpha_composite(final, neatline_1x).convert("RGB")
    return final


def _point_to_box_dist(px: float, py: float, b: tuple[float, float, float, float]) -> float:
    dx = max(b[0] - px, 0.0, px - b[2])
    dy = max(b[1] - py, 0.0, py - b[3])
    return math.hypot(dx, dy)


def check_layout_diagnostics(ctx: MapContext, fonts: dict, land_mask: np.ndarray, t_check: float) -> bool:
    """Print exact screen coordinates, opacity @ t_check, water-mask clearance, route clearance & Safe Zone checks."""
    spec = ctx.spec
    cam_cx, cam_cy, zoom = ctx.get_camera_state(t_check)
    t_anim = t_check * 1.90
    tmp_img = Image.new("RGBA", (10, 10))
    tmp_draw = ImageDraw.Draw(tmp_img)

    scale_step = (spec.base_km_per_px / zoom) / ctx.buf_km_per_px
    c_off = ctx.buf_origin_px[0] + (cam_cx - ctx.mid_x_km) / ctx.buf_km_per_px - spec.base_center_screen[0] * scale_step
    f_off = ctx.buf_origin_px[1] - (cam_cy - ctx.mid_y_km) / ctx.buf_km_per_px - spec.base_center_screen[1] * scale_step

    all_ok = True
    boxes = []
    node_dots = []
    print(f"   [{spec.map_id}] Layout check @ t={t_check:.2f}s (t_anim={t_anim:.2f}, zoom={zoom:.2f}, SafeY={SAFE_Y_MIN:.0f}..{SAFE_Y_MAX:.0f}):")
    for key, n in spec.nodes.items():
        sx, sy = ctx.km_to_screen(*ctx.nodes_km[key], cam_cx, cam_cy, zoom)
        node_dots.append((key, sx, sy))
        margin_x = n.get("margin_x", 118.0)
        lx = max(margin_x, min(W - margin_x, sx + n["label_dx"]))
        ly = max(SAFE_Y_MIN + 18.0, min(SAFE_Y_MAX - 18.0, sy + n["label_dy"]))
        fnt = fonts["city_gold"] if n.get("is_gold", False) else fonts["city_bold"]
        trk = n.get("tracking", 2.4) * SS
        lbl_lines = n["label"].split("\n")
        line_gap = n.get("line_gap", 25.0)
        tw_1x = max(
            (sum(tmp_draw.textlength(ch, font=fnt) for ch in ln) + trk * max(0, len(ln) - 1)) / SS
            for ln in lbl_lines
        )
        th_1x = 26.0 + line_gap * (len(lbl_lines) - 1)
        b = (lx - tw_1x * 0.5, ly - th_1x * 0.5, lx + tw_1x * 0.5, ly + th_1x * 0.5)
        boxes.append((key, n["label"].replace("\n", " "), b))
        t_lbl = n.get("label_t", n["t_rev"] + 0.05)
        rev = 1.0 if t_lbl <= 0.01 and t_anim >= 0.35 else smootherstep((t_anim - t_lbl) / 0.40)
        safe_ok = (SAFE_X_MIN <= b[0] and b[2] <= SAFE_X_MAX and SAFE_Y_MIN <= b[1] and b[3] <= SAFE_Y_MAX and SAFE_Y_MIN <= sy <= SAFE_Y_MAX)
        if not safe_ok or (t_check >= 2.10 and rev < 0.99):
            all_ok = False
        print(f"      node {key:16s}: dot=({sx:6.1f},{sy:6.1f})  lbl=({lx:6.1f},{ly:6.1f})  bbox=[{b[0]:.0f},{b[1]:.0f},{b[2]:.0f},{b[3]:.0f}] rev={rev:.2f} {'OK' if safe_ok else 'SAFE_FAIL!'}")

    # Check water labels against land_mask (0% land overlap = pure open water!)
    dist_sea_buf = distance_transform_edt(~land_mask)
    for wl in spec.water_labels:
        wx, wy = ctx.lonlat_to_screen(wl["lon"], wl["lat"], cam_cx, cam_cy, zoom)
        fnt_w = fonts[wl.get("font_key", "sea_italic")]
        trk = wl.get("tracking", 2.6) * SS
        lines = wl["lines"]
        line_gap = wl.get("line_gap", 18.0)
        line_dx = wl.get("line_dx", [0.0] * len(lines))
        y_start = wy - 0.5 * line_gap * (len(lines) - 1)
        min_coast_px = 999.0
        land_hits = 0
        total_pts = 0
        w_b0, w_b1, w_b2, w_b3 = 1e9, 1e9, -1e9, -1e9
        for idx_l, line_txt in enumerate(lines):
            lx_l = wx + (line_dx[idx_l] if idx_l < len(line_dx) else 0.0)
            ly_l = y_start + idx_l * line_gap
            tw_1x = (sum(tmp_draw.textlength(ch, font=fnt_w) for ch in line_txt) + trk * max(0, len(line_txt) - 1)) / SS
            th_1x = 12.5
            w_b0 = min(w_b0, lx_l - tw_1x * 0.5)
            w_b1 = min(w_b1, ly_l - th_1x * 0.5)
            w_b2 = max(w_b2, lx_l + tw_1x * 0.5)
            w_b3 = max(w_b3, ly_l + th_1x * 0.5)
            for fx in np.linspace(lx_l - tw_1x * 0.52, lx_l + tw_1x * 0.52, 15):
                for fy in np.linspace(ly_l - th_1x * 0.52, ly_l + th_1x * 0.52, 7):
                    bx = int(round(c_off + fx * scale_step))
                    by = int(round(f_off + fy * scale_step))
                    if 0 <= by < land_mask.shape[0] and 0 <= bx < land_mask.shape[1]:
                        total_pts += 1
                        if land_mask[by, bx]:
                            land_hits += 1
                        d_1x = dist_sea_buf[by, bx] / scale_step
                        min_coast_px = min(min_coast_px, d_1x)
        tag = " ".join(lines)
        w_box = (w_b0, w_b1, w_b2, w_b3)
        boxes.append((f"water:{tag}", tag, w_box))
        w_safe = (SAFE_X_MIN <= w_b0 and w_b2 <= SAFE_X_MAX and SAFE_Y_MIN <= w_b1 and w_b3 <= SAFE_Y_MAX)
        status = "PURE WATER OK" if (land_hits == 0 and w_safe) else f"FAIL (land={land_hits}/{total_pts}, safe={w_safe})!"
        if land_hits > 0 or not w_safe:
            all_ok = False
        print(f"      water {tag:18s}: ctr=({wx:6.1f},{wy:6.1f}) bbox=[{w_b0:.0f},{w_b1:.0f},{w_b2:.0f},{w_b3:.0f}] min_coast={min_coast_px:4.1f}px -> {status}")

    # Check compass rose bounds
    cx_c, cy_c = ctx.lonlat_to_screen(spec.compass_lonlat[0], spec.compass_lonlat[1], cam_cx, cam_cy, zoom)
    r_c_1x = (spec.compass_radius_px / spec.buf_scale) * zoom * 1.45
    c_box = (cx_c - r_c_1x, cy_c - r_c_1x, cx_c + r_c_1x, cy_c + r_c_1x)
    boxes.append(("compass", "COMPASS ROSE", c_box))
    c_ok = (SAFE_X_MIN <= c_box[0] and c_box[2] <= SAFE_X_MAX and SAFE_Y_MIN <= c_box[1] and c_box[3] <= SAFE_Y_MAX)
    if not c_ok:
        all_ok = False
    print(f"      compass rose      : ctr=({cx_c:6.1f},{cy_c:6.1f}) r_tot={r_c_1x:.1f}px y=[{c_box[1]:.0f},{c_box[3]:.0f}] {'OK' if c_ok else 'SAFE_FAIL!'}")

    # Label-vs-label & compass overlap checks
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            k1, l1, b1 = boxes[i]
            k2, l2, b2 = boxes[j]
            ox = min(b1[2], b2[2]) - max(b1[0], b2[0])
            oy = min(b1[3], b2[3]) - max(b1[1], b2[1])
            if ox > -12 and oy > -12:
                all_ok = False
                print(f"      WARNING: {l1} and {l2} close/overlapping! (ox={ox:.1f}, oy={oy:.1f})")

    # Route progress, Safe Zone, and Route-vs-Label clearance checks
    for r_cfg, pts_km, cum_dist in ctx.routes_km:
        prog = smootherstep((t_anim - r_cfg["t0"]) / max(0.05, r_cfg["t1"] - r_cfg["t0"]))
        scr_pts = [ctx.km_to_screen(p[0], p[1], cam_cx, cam_cy, zoom) for p in pts_km]
        xs_s = [p[0] for p in scr_pts]
        ys_s = [p[1] for p in scr_pts]
        r_safe = (SAFE_X_MIN <= min(xs_s) and max(xs_s) <= SAFE_X_MAX and SAFE_Y_MIN <= min(ys_s) and max(ys_s) <= SAFE_Y_MAX)
        if not r_safe or (t_check >= 2.10 and prog < 0.999):
            all_ok = False
        print(f"      route {r_cfg['name']:24s}: prog={prog:.3f} x=[{min(xs_s):.0f},{max(xs_s):.0f}] y=[{min(ys_s):.0f},{max(ys_s):.0f}] {'OK' if r_safe else 'SAFE_FAIL!'}")
        for bk, bl, bb in boxes:
            min_d = min(_point_to_box_dist(px, py, bb) for px, py in scr_pts)
            if min_d < 10.0:
                all_ok = False
                print(f"      WARNING: route {r_cfg['name']} touches/crosses {bl}! (min_dist={min_d:.1f}px)")

    return all_ok


def build_2frame_contact_sheet(frames_rgb: list[tuple[str, Image.Image]], out_path: Path):
    """Build a crisp side-by-side 2-frame QA contact sheet (t=2.2s + t=5.0s)."""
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
# Batch 6 Intentional Journey Map Specifications (Ep 32, 33, 34, 36 ONLY)
# All routes & labels 100% drawn by t_anim <= 3.85 (t <= 2.03s < 2.1s!)
# All focal geography, routes, nodes, compass & labels strictly in y = 320..1260!
# ---------------------------------------------------------------------------
def get_all_specs() -> dict[str, MapSpec]:
    specs = {}

    # -----------------------------------------------------------------------
    # Episode 32: Mount Parnassus -> Delphi (Golden Star Beacon) -> Delos
    # -----------------------------------------------------------------------
    specs["ep32"] = MapSpec(
        map_id="ep32",
        title="Ep 32 — Sacred Sanctuary Axis of Apollo (Mount Parnassus -> Delphi -> Delos)",
        out_mp4=EPISODES_DIR / "32-temple-of-delphi-oracle-stars" / "assets" / "ep32_route_map.mp4",
        out_qa=EPISODES_DIR / "32-temple-of-delphi-oracle-stars" / "qa" / "route_map_qa.png",
        duration=5.5,
        proj_str="+proj=lcc +lat_1=36 +lat_2=40 +lat_0=38.0 +lon_0=23.5 +datum=WGS84 +units=km",
        center_lonlat=(23.35, 37.85),
        base_km_per_px=0.72,
        base_center_screen=(540.0, 790.0),
        clip_bbox=(6.0, 18.0, 42.0, 54.0),
        grat_lat_range=(20, 52, 2),
        grat_lon_range=(8, 40, 2),
        compass_lonlat=(20.65, 35.85),
        compass_radius_px=106.0,
        rhumb_centers=[(20.65, 35.85, 32), (22.50, 38.48, 22)],
        cam_keys=[
            (0.00, 22.95, 38.20, 1.07),
            (2.15, 23.35, 37.90, 1.01),
            (5.50, 23.35, 37.85, 1.00),
        ],
        nodes={
            "mount_parnassus": {
                "label": "MOUNT\nPARNASSUS", "lon": 22.62, "lat": 38.53,
                "t_rev": 0.00, "style": "coral", "node_scale": 0.68, "z_order": 2,
                "label_dx": 4.0, "label_dy": -148.0, "label_t": 0.04,
                "is_gold": False, "halo_type": "paper", "leader": True,
                "margin_x": 135.0, "line_gap": 24.0,
            },
            "delphi": {
                "label": "DELPHI", "lon": 22.50, "lat": 38.48,
                "t_rev": 0.88, "style": "beacon", "node_scale": 0.94, "z_order": 1,
                "label_dx": -92.0, "label_dy": -72.0, "label_t": 0.94,
                "is_gold": True, "halo_type": "paper", "leader": True,
                "margin_x": 115.0,
            },
            "delos": {
                "label": "DELOS", "lon": 25.27, "lat": 37.40,
                "t_rev": 2.95, "style": "gold", "node_scale": 1.0, "z_order": 1,
                "label_dx": 96.0, "label_dy": -66.0, "label_t": 3.02,
                "is_gold": False, "halo_type": "sea", "leader": True,
                "margin_x": 110.0,
            },
        },
        routes=[
            {
                "name": "parnassus_to_delphi",
                "lonlats": [
                    (22.62, 38.53), (22.56, 38.505), (22.50, 38.48),
                ],
                "t0": 0.20, "t1": 0.92, "dash_km": 4.5, "gap_km": 2.5, "width_px": 4.6,
                "color": COL_CORAL, "alpha": 0.96, "step_km": 0.6,
            },
            {
                "name": "delphi_to_delos",
                "lonlats": [
                    (22.50, 38.48), (23.12, 38.18), (23.88, 37.82), (24.62, 37.56), (25.27, 37.40),
                ],
                "t0": 1.02, "t1": 3.05, "dash_km": 16.0, "gap_km": 10.0, "width_px": 4.9,
                "color": COL_GOLD_CORAL, "alpha": 0.96, "step_km": 1.8,
            },
        ],
        water_labels=[
            {
                "lines": ["AEGEAN", "SEA"],
                "lon": 25.35, "lat": 39.20,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 2.2, "halo_radius": 1.8,
            },
            {
                "lines": ["IONIAN", "SEA"],
                "lon": 20.10, "lat": 37.45,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 2.2, "halo_radius": 1.8,
            },
            # GULF OF CORINTH intentionally omitted: verified too narrow in NE 50m (16/210 land hits)
        ],
        reticles=[
            {"lon": 22.50, "lat": 38.48, "radius": 52.0, "t0": 0.78, "fade": 0.70, "alpha": 0.72, "speed": 3.8},
        ],
        key_rivers=["Aliakmon", "Pineios", "Acheloos", "Maritsa"],
        qa_times=[
            (2.20, "t = 2.2s (100% Drawn Check)"),
            (5.00, "t = 5.0s (Parnassus -> Delphi -> Delos)"),
        ],
        seed=6032,
    )

    # -----------------------------------------------------------------------
    # Episode 33: Milan -> Ferrara -> Bologna -> Marseille (Tarocchi Spread)
    # -----------------------------------------------------------------------
    specs["ep33"] = MapSpec(
        map_id="ep33",
        title="Ep 33 — Renaissance Spread of Tarocchi (Milan -> Ferrara -> Bologna -> Marseille)",
        out_mp4=EPISODES_DIR / "33-history-of-tarot-astrology-stars" / "assets" / "ep33_route_map.mp4",
        out_qa=EPISODES_DIR / "33-history-of-tarot-astrology-stars" / "qa" / "route_map_qa.png",
        duration=5.5,
        proj_str="+proj=lcc +lat_1=41 +lat_2=47 +lat_0=44.0 +lon_0=9.0 +datum=WGS84 +units=km",
        center_lonlat=(9.15, 43.35),
        base_km_per_px=0.94,
        base_center_screen=(540.0, 790.0),
        clip_bbox=(-10.0, 24.0, 28.0, 58.0),
        grat_lat_range=(26, 56, 2),
        grat_lon_range=(-8, 26, 2),
        compass_lonlat=(11.35, 40.95),
        compass_radius_px=106.0,
        rhumb_centers=[(11.35, 40.95, 32), (9.19, 45.46, 22)],
        cam_keys=[
            (0.00, 9.75, 43.75, 1.07),
            (2.15, 9.20, 43.40, 1.01),
            (5.50, 9.15, 43.35, 1.00),
        ],
        nodes={
            "milan": {
                "label": "MILAN", "lon": 9.19, "lat": 45.46,
                "t_rev": 0.00, "style": "beacon",
                "label_dx": -88.0, "label_dy": -78.0, "label_t": 0.05,
                "is_gold": True, "halo_type": "paper", "leader": True,
                "margin_x": 115.0,
            },
            "ferrara": {
                "label": "FERRARA", "lon": 11.62, "lat": 44.84,
                "t_rev": 1.02, "style": "coral",
                "label_dx": 22.0, "label_dy": -114.0, "label_t": 1.08,
                "is_gold": False, "halo_type": "paper", "leader": True,
                "margin_x": 122.0,
            },
            "bologna": {
                "label": "BOLOGNA", "lon": 11.34, "lat": 44.49,
                "t_rev": 1.62, "style": "coral",
                "label_dx": 32.0, "label_dy": 86.0, "label_t": 1.68,
                "is_gold": False, "halo_type": "paper", "leader": True,
                "margin_x": 122.0,
            },
            "marseille": {
                "label": "MARSEILLE", "lon": 5.37, "lat": 43.30,
                "t_rev": 3.22, "style": "gold",
                "label_dx": -18.0, "label_dy": -78.0, "label_t": 3.28,
                "is_gold": False, "halo_type": "paper", "leader": True,
                "margin_x": 135.0,
            },
        },
        routes=[
            {
                "name": "milan_to_ferrara",
                "lonlats": [
                    (9.19, 45.46), (10.35, 45.18), (11.62, 44.84),
                ],
                "t0": 0.22, "t1": 1.10, "dash_km": 18.0, "gap_km": 11.0, "width_px": 4.8,
                "color": COL_CORAL, "alpha": 0.96, "step_km": 2.0,
            },
            {
                "name": "ferrara_to_bologna",
                "lonlats": [
                    (11.62, 44.84), (11.49, 44.66), (11.34, 44.49),
                ],
                "t0": 1.18, "t1": 1.68, "dash_km": 12.0, "gap_km": 8.0, "width_px": 4.8,
                "color": COL_CORAL, "alpha": 0.96, "step_km": 1.5,
            },
            {
                "name": "bologna_to_marseille",
                "lonlats": [
                    (11.34, 44.49), (10.12, 44.40), (8.93, 44.38), (7.68, 43.86), (6.52, 43.46), (5.37, 43.30),
                ],
                "t0": 1.78, "t1": 3.30, "dash_km": 22.0, "gap_km": 14.0, "width_px": 4.9,
                "color": COL_GOLD_CORAL, "alpha": 0.96, "step_km": 2.5,
            },
        ],
        water_labels=[
            {
                "lines": ["LIGURIAN", "SEA"],
                "lon": 8.65, "lat": 43.45,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 1.8, "halo_radius": 1.8,
            },
            {
                "lines": ["ADRIATIC", "SEA"],
                "lon": 14.18, "lat": 43.65,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 1.8, "halo_radius": 1.8,
            },
            {
                "lines": ["MEDITERRANEAN", "SEA"],
                "lon": 5.85, "lat": 41.35,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 1.6, "halo_radius": 1.8,
            },
        ],
        reticles=[
            {"lon": 9.19, "lat": 45.46, "radius": 52.0, "t0": 0.05, "fade": 0.70, "alpha": 0.70, "speed": 3.8},
        ],
        key_rivers=["Po", "Rhone", "Rhône", "Arno", "Tiber", "Tevere", "Adige", "Loire", "Danube"],
        qa_times=[
            (2.20, "t = 2.2s (100% Drawn Check)"),
            (5.00, "t = 5.0s (Milan -> Ferrara -> Bologna -> Marseille)"),
        ],
        seed=6033,
    )

    # -----------------------------------------------------------------------
    # Episode 34: Mount Olympus -> Athens -> Crete (Astraea's Golden Age)
    # -----------------------------------------------------------------------
    specs["ep34"] = MapSpec(
        map_id="ep34",
        title="Ep 34 — Astraea's Golden Age Journey (Mount Olympus -> Athens -> Crete)",
        out_mp4=EPISODES_DIR / "34-astraea-virgo-goddess-journey" / "assets" / "ep34_route_map.mp4",
        out_qa=EPISODES_DIR / "34-astraea-virgo-goddess-journey" / "qa" / "route_map_qa.png",
        duration=5.5,
        proj_str="+proj=lcc +lat_1=35 +lat_2=41 +lat_0=37.8 +lon_0=23.8 +datum=WGS84 +units=km",
        center_lonlat=(23.55, 37.65),
        base_km_per_px=0.88,
        base_center_screen=(540.0, 790.0),
        clip_bbox=(6.0, 18.0, 42.0, 54.0),
        grat_lat_range=(20, 52, 2),
        grat_lon_range=(8, 40, 2),
        compass_lonlat=(20.45, 35.40),
        compass_radius_px=106.0,
        rhumb_centers=[(20.45, 35.40, 32), (22.36, 40.09, 22)],
        cam_keys=[
            (0.00, 23.15, 38.20, 1.07),
            (2.15, 23.50, 37.70, 1.01),
            (5.50, 23.55, 37.65, 1.00),
        ],
        nodes={
            "mount_olympus": {
                "label": "MOUNT\nOLYMPUS", "lon": 22.36, "lat": 40.09,
                "t_rev": 0.00, "style": "beacon",
                "label_dx": -132.0, "label_dy": -46.0, "label_t": 0.05,
                "is_gold": True, "halo_type": "paper", "leader": True,
                "margin_x": 125.0, "line_gap": 24.0,
            },
            "athens": {
                "label": "ATHENS", "lon": 23.73, "lat": 37.98,
                "t_rev": 1.48, "style": "gold",
                "label_dx": -154.0, "label_dy": 66.0, "label_t": 1.54,
                "is_gold": False, "halo_type": "paper", "leader": True,
                "margin_x": 115.0,
            },
            "crete": {
                "label": "CRETE", "lon": 25.14, "lat": 35.34,
                "t_rev": 3.16, "style": "coral",
                "label_dx": 22.0, "label_dy": 74.0, "label_t": 3.22,
                "is_gold": False, "halo_type": "sea", "leader": True,
                "margin_x": 110.0,
            },
        },
        routes=[
            {
                "name": "olympus_to_athens",
                "lonlats": [
                    (22.36, 40.09), (22.48, 39.32), (22.98, 38.62), (23.73, 37.98),
                ],
                "t0": 0.22, "t1": 1.55, "dash_km": 19.0, "gap_km": 12.0, "width_px": 4.9,
                "color": COL_CORAL, "alpha": 0.96, "step_km": 2.2,
            },
            {
                "name": "athens_to_crete",
                "lonlats": [
                    (23.73, 37.98), (24.35, 37.12), (24.85, 36.24), (25.14, 35.34),
                ],
                "t0": 1.65, "t1": 3.25, "dash_km": 20.0, "gap_km": 13.0, "width_px": 4.9,
                "color": COL_GOLD_CORAL, "alpha": 0.96, "step_km": 2.2,
            },
        ],
        water_labels=[
            {
                "lines": ["AEGEAN", "SEA"],
                "lon": 25.35, "lat": 39.25,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 2.2, "halo_radius": 1.8,
            },
            {
                "lines": ["SEA OF", "CRETE"],
                "lon": 23.85, "lat": 35.95,
                "font_key": "sea_narrow", "line_gap": 14.0, "tracking": 1.4, "halo_radius": 1.6,
            },
            {
                "lines": ["IONIAN", "SEA"],
                "lon": 20.15, "lat": 37.45,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 2.2, "halo_radius": 1.8,
            },
        ],
        reticles=[
            {"lon": 22.36, "lat": 40.09, "radius": 52.0, "t0": 0.05, "fade": 0.70, "alpha": 0.72, "speed": 3.8},
        ],
        key_rivers=["Aliakmon", "Pineios", "Acheloos", "Maritsa", "Vardar"],
        qa_times=[
            (2.20, "t = 2.2s (100% Drawn Check)"),
            (5.00, "t = 5.0s (Olympus -> Athens -> Crete)"),
        ],
        seed=6034,
    )

    # -----------------------------------------------------------------------
    # Episode 36: Aethiopia (Upper Nile) -> Jaffa Coast -> Aegean Sea
    # -----------------------------------------------------------------------
    specs["ep36"] = MapSpec(
        map_id="ep36",
        title="Ep 36 — Cassiopeia & Andromeda Mythic Arc (Aethiopia -> Jaffa Coast -> Aegean Sea)",
        out_mp4=EPISODES_DIR / "36-cassiopeia-andromeda-women-sky-journey" / "assets" / "ep36_route_map.mp4",
        out_qa=EPISODES_DIR / "36-cassiopeia-andromeda-women-sky-journey" / "qa" / "route_map_qa.png",
        duration=5.5,
        proj_str="+proj=lcc +lat_1=24 +lat_2=38 +lat_0=30.5 +lon_0=30.5 +datum=WGS84 +units=km",
        center_lonlat=(30.50, 30.25),
        base_km_per_px=2.68,
        base_center_screen=(540.0, 790.0),
        clip_bbox=(-15.0, -20.0, 75.0, 62.0),
        grat_lat_range=(-20, 60, 5),
        grat_lon_range=(-10, 70, 5),
        compass_lonlat=(23.30, 26.20),
        compass_radius_px=108.0,
        rhumb_centers=[(23.30, 26.20, 32), (34.75, 32.05, 22)],
        cam_keys=[
            (0.00, 31.60, 28.90, 1.07),
            (2.15, 30.55, 30.20, 1.01),
            (5.50, 30.50, 30.25, 1.00),
        ],
        nodes={
            "aethiopia": {
                "label": "AETHIOPIA", "lon": 32.55, "lat": 22.00,
                "t_rev": 0.00, "style": "coral",
                "label_dx": -168.0, "label_dy": 48.0, "label_t": 0.05,
                "is_gold": False, "halo_type": "paper", "leader": True,
                "margin_x": 125.0,
            },
            "jaffa_coast": {
                "label": "JAFFA\nCOAST", "lon": 34.75, "lat": 32.05,
                "t_rev": 1.48, "style": "beacon",
                "label_dx": 122.0, "label_dy": 22.0, "label_t": 1.54,
                "is_gold": True, "halo_type": "paper", "leader": True,
                "margin_x": 115.0, "line_gap": 24.0,
            },
            "aegean_sea": {
                "label": "AEGEAN SEA", "lon": 25.50, "lat": 37.50,
                "t_rev": 3.16, "style": "gold",
                "label_dx": -66.0, "label_dy": -132.0, "label_t": 3.22,
                "is_gold": False, "halo_type": "paper", "leader": True,
                "margin_x": 135.0,
            },
        },
        routes=[
            {
                "name": "aethiopia_to_jaffa",
                "lonlats": [
                    (32.55, 22.00), (32.70, 25.40), (31.85, 28.60), (32.95, 30.85), (34.75, 32.05),
                ],
                "t0": 0.22, "t1": 1.55, "dash_km": 52.0, "gap_km": 32.0, "width_px": 4.9,
                "color": COL_CORAL, "alpha": 0.96, "step_km": 6.0,
            },
            {
                "name": "jaffa_to_aegean",
                "lonlats": [
                    (34.75, 32.05), (33.10, 33.90), (30.60, 35.40), (28.00, 36.45), (25.50, 37.50),
                ],
                "t0": 1.65, "t1": 3.25, "dash_km": 54.0, "gap_km": 34.0, "width_px": 4.9,
                "color": COL_GOLD_CORAL, "alpha": 0.96, "step_km": 6.0,
            },
        ],
        water_labels=[
            {
                "lines": ["MEDITERRANEAN", "SEA"],
                "lon": 25.40, "lat": 33.40,
                "font_key": "sea_italic", "line_gap": 16.0, "tracking": 1.5, "halo_radius": 1.8,
            },
            {
                "lines": ["RED", "SEA"],
                "lon": 37.50, "lat": 23.20,
                "line_dx": [-2.0, 3.0],
                "font_key": "sea_narrow", "line_gap": 13.5, "tracking": 1.1, "halo_radius": 1.4,
            },
        ],
        reticles=[
            {"lon": 34.75, "lat": 32.05, "radius": 54.0, "t0": 1.38, "fade": 0.70, "alpha": 0.72, "speed": 3.8},
        ],
        key_rivers=["Nile", "Euphrates", "Tigris", "Jordan"],
        qa_times=[
            (2.20, "t = 2.2s (100% Drawn Check)"),
            (5.00, "t = 5.0s (Aethiopia -> Jaffa Coast -> Aegean Sea)"),
        ],
        seed=6036,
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
    base_rgb, land_mask = build_base_map(ctx, land_gj, lakes_gj, riv_gj)
    fonts = load_fonts()
    ok_21 = check_layout_diagnostics(ctx, fonts, land_mask, 2.10)
    ok_q0 = check_layout_diagnostics(ctx, fonts, land_mask, spec.qa_times[0][0])
    ok_q1 = check_layout_diagnostics(ctx, fonts, land_mask, spec.qa_times[-1][0])
    print(f"   [{spec.map_id}] Diagnostics summary: t2.10={ok_21}, t2.20={ok_q0}, t5.00={ok_q1}")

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

    print(f"[{spec.map_id}] Encoding {num_frames} frames ({spec.duration:.2f}s @ {FPS}fps) -> {spec.out_mp4}")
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
            if (fidx + 1) % 44 == 0 or fidx == num_frames - 1:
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
    parser.add_argument("--map", default="all", help="ep32, ep33, ep34, ep36, comma-separated, or all")
    parser.add_argument("--preview-only", action="store_true", help="Render only 2-frame QA contact sheet")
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

    for k in targets:
        if k not in specs:
            print(f"Unknown map id: {k}", file=sys.stderr)
            sys.exit(1)
        run_map(specs[k], land_gj, lakes_gj, riv_gj, neatline_1x, args.preview_only, args.workers)


if __name__ == "__main__":
    main()
