#!/usr/bin/env python3
"""
Pathfindr Relief Studio — Maui 36x24 in (10,800 x 7,200 px @ 300 DPI) — v5 Three-Colorway Suite
Edition 3 Architecture (Elevation Tint + 1954-1957 True-Color USGS Survey + 3D Bathymetry + NOAA ENC)
across THREE distinct gallery colorways:
  1) v5_cw1_archival_parchment   — Warm archival cream parchment, rust frame, sage-to-terracotta elevation, slate-teal sea
  2) v5_cw2_pacific_coastal      — Crisp alabaster paper, coastal slate frame, lush eucalyptus-jade elevation, turquoise-to-navy Pacific
  3) v5_cw3_volcanic_terracotta  — Aged linen paper, burnt-sienna frame, golden-ochre to red-earth terracotta elevation, antique verdigris sea

Upgrades in v5:
  - Clean header: M  A  U  I flanked ONLY by original paired plumeria-divider.png stamps (NO extending side lines!)
  - Official Hawaiʻi State Nā Ala Hele Trails (DLNR DOFAW, 29 Maui trails) + NPS Haleakalā & Kīpahulu Trails (78 segments)
  - Official Hawaiʻi State Parks (8 polygons) + Official Maui County Parks (135 polygons) rendered with subtle archival park tint & outlines
  - Balanced 5-block edge-to-edge footer filling the right margin cleanly with SOURCES & CREDITS + "Composited by Pathfindr Maps"
"""
import json, math, requests, pyproj
import numpy as np
import contourpy
from scipy.ndimage import distance_transform_edt
from shapely.geometry import shape
from pyproj import Transformer
from PIL import Image, ImageDraw, ImageFont, ImageCms, ImageOps
from pathlib import Path

Image.MAX_IMAGE_PIXELS = 250_000_000

WORK = Path('/content/maui_work')
SRC = WORK / 'source'
DRIVE_ROOT = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio')
ASSETS_DIR = DRIVE_ROOT / 'assets'
DRIVE_OUT = DRIVE_ROOT / 'maui-island-wide-36x24'
for d in (DRIVE_OUT, DRIVE_OUT / 'previews', DRIVE_OUT / 'crops'):
    d.mkdir(parents=True, exist_ok=True)

CFG = json.loads((WORK / 'layout_v3.json').read_text())
SW, SH = CFG['sheetWidth'], CFG['sheetHeight']     # 10800 x 7200
M_X, M_TOP, M_BOT = CFG['marginX'], CFG['marginTop'], CFG['marginBottom']
MW, MH = CFG['mapWidth'], CFG['mapHeight']         # 10320 x 6000
B = CFG['bounds']
LAND_VE = 4.2
BATHY_VE = 1.9
icc = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()

pyproj.datadir.append_data_dir(str(SRC))
T_to_utm = Transformer.from_crs(4326, 26904, always_xy=True)
T_to_geo = Transformer.from_crs(26904, 4326, always_xy=True)

# ------------------------------------------------------------------------------
# 1. Fetch & Cache Official State Trails (Nā Ala Hele), State Parks, and Maui County Parks!
# ------------------------------------------------------------------------------
def fetch_geojson_cached(fname, url, params):
    p = SRC / fname
    if not p.exists():
        print(f"Fetching {fname}...", flush=True)
        r = requests.get(url, params=params, timeout=60)
        r.raise_for_status()
        p.write_text(r.text)
    gj = json.loads(p.read_text())
    print(f"  Loaded {fname}: {len(gj.get('features', []))} features", flush=True)
    return gj

bbox_str = ",".join(map(str, B))
env_params = {
    "geometry": bbox_str, "geometryType": "esriGeometryEnvelope",
    "inSR": 26904, "spatialRel": "esriSpatialRelIntersects",
    "outFields": "*", "outSR": 26904, "f": "geojson"
}

na_ala_hele_gj = fetch_geojson_cached(
    'na_ala_hele_trails_maui.geojson',
    'https://geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/34/query',
    env_params
)
state_parks_gj = fetch_geojson_cached(
    'hawaii_state_parks_maui.geojson',
    'https://geodata.hawaii.gov/arcgis/rest/services/Infrastructure/MapServer/16/query',
    env_params
)
county_parks_gj = fetch_geojson_cached(
    'maui_county_parks.geojson',
    'https://services3.arcgis.com/fsrDo0QMPlK9CkZD/arcgis/rest/services/Parks/FeatureServer/0/query',
    env_params
)
nps_trails_gj = json.loads((SRC / 'nps_hale_trails.geojson').read_text())
print(f"  Loaded nps_hale_trails.geojson: {len(nps_trails_gj.get('features', []))} features", flush=True)

# ------------------------------------------------------------------------------
# 2. Load Cached Core Arrays (DEM, Bathymetry, ENC, Seam-Free v4.2 True-Color Survey, Light Pass)
# ------------------------------------------------------------------------------
print("Loading cached core arrays...", flush=True)
maui_mask = np.asarray(Image.open(WORK / 'maui_mask_v3.png')) > 0
all_land_mask = np.asarray(Image.open(WORK / 'all_land_mask_v3.png')) > 0
nbr_mask = all_land_mask & (~maui_mask)
ocean_bool = ~all_land_mask

# True-color 1954-1957 USGS survey transmission (polygon-clipped, zero yellow, zero seams from v4.2!)
tc_ink = np.asarray(Image.open(WORK / 'historic_1950s_truecolor_transmission_v4_2.png').convert('RGB'), dtype=np.float32) / 255.0
enc_ink = np.asarray(Image.open(WORK / 'noaa_enc_soundings_ink_v3.png'), dtype=np.float32) / 255.0

z_mesh = np.load(WORK / 'land_dem_v3.npy')
z_full = np.asarray(Image.fromarray(z_mesh, mode='F').resize((MW, MH), Image.Resampling.BILINEAR), dtype=np.float32)

bathy_mesh = np.load(WORK / 'bathy_dem_v3.npy')
depth_m = np.maximum(-np.asarray(Image.fromarray(bathy_mesh, mode='F').resize((MW, MH), Image.Resampling.BILINEAR), dtype=np.float32), 0.0)

# Precompute bathymetry contour polylines once (reused across all 3 colorways!)
print("Computing bathymetric contours once...", flush=True)
bh, bw = bathy_mesh.shape
cg_b = contourpy.contour_generator(x=np.linspace(0, MW, bw), y=np.linspace(0, MH, bh), z=-bathy_mesh)
BATHY_CONTOURS = {}
for lvl in (50, 100, 200, 500, 1000, 1500, 2000):
    BATHY_CONTOURS[lvl] = [[tuple(p) for p in ln] for ln in cg_b.lines(lvl) if len(ln) >= 12]

# Precompute nearshore reef glow once
small_land = np.array(Image.fromarray((all_land_mask * 255).astype(np.uint8)).resize((MW // 4, MH // 4), Image.Resampling.NEAREST)) > 0
px_per_m = (MW / 4.0) / (B[2] - B[0])
shore_glow = np.exp(-distance_transform_edt(~small_land) / (350.0 * px_per_m))
shore_glow = np.asarray(Image.fromarray((shore_glow * 255).astype(np.uint8)).resize((MW, MH), Image.Resampling.BICUBIC), dtype=np.float32) / 255.0

# Load Blender v3.1 light pass (4.2x land / 1.9x seafloor, 37-deg soft sun) + flat sea reference
ref_arr = np.asarray(Image.open(WORK / 'flat_ref_v3_1.png').convert('RGB'), dtype=np.float32)
NORM_RGB = ref_arr[16:48, 16:48].mean(axis=(0, 1))
lit_img = Image.open(WORK / 'light_pass_v3_1_land4.2x_bathy1.9x.png').convert('RGB').resize((MW, MH), Image.Resampling.LANCZOS)

# Coastlines
coast_gj = json.loads((SRC / 'hawaii_coast_v3.json').read_text())
maui_geoms, neighbor_geoms = [], []
for f in coast_gj.get("features", []):
    if not f.get("geometry"):
        continue
    isl = str((f.get("properties") or {}).get("isle") or "").strip().lower()
    g = shape(f["geometry"])
    if isl in ("maui", "molokini") or (isl == "" and g.centroid.x > 755000):
        maui_geoms.append(g)
    else:
        neighbor_geoms.append(g)

# Pre-rasterize Official State Parks & Maui County Parks masks once!
from rasterio.features import rasterize as r_rasterize
from rasterio.transform import from_bounds
from shapely.geometry import mapping as shp_mapping
dst_tr = from_bounds(*B, MW, MH)

def extract_polys(gj):
    out = []
    for f in gj.get("features", []):
        g_raw = f.get("geometry")
        if not g_raw:
            continue
        g = shape(g_raw)
        if g.is_empty:
            continue
        if g.geom_type in ("Polygon", "MultiPolygon"):
            out.append(g)
    return out

state_park_geoms = extract_polys(state_parks_gj)
county_park_geoms = extract_polys(county_parks_gj)
state_park_mask = (r_rasterize([(shp_mapping(g), 1) for g in state_park_geoms], out_shape=(MH, MW), transform=dst_tr, fill=0, dtype='uint8') > 0) & maui_mask if state_park_geoms else np.zeros((MH, MW), dtype=bool)
county_park_mask = (r_rasterize([(shp_mapping(g), 1) for g in county_park_geoms], out_shape=(MH, MW), transform=dst_tr, fill=0, dtype='uint8') > 0) & maui_mask & (~state_park_mask) if county_park_geoms else np.zeros((MH, MW), dtype=bool)
print(f"Park polygons rasterized: {len(state_park_geoms)} State Parks ({state_park_mask.sum():,} px), {len(county_park_geoms)} County Parks ({county_park_mask.sum():,} px)", flush=True)

# ------------------------------------------------------------------------------
# 3. Fonts, Plumeria Stamp & Engraved 8-Point Compass Rose
# ------------------------------------------------------------------------------
FONT_REG = str(ASSETS_DIR / 'EBGaramond.ttf')
FONT_IT  = str(ASSETS_DIR / 'EBGaramond-Italic.ttf')
def font(size, italic=False):
    return ImageFont.truetype(FONT_IT if italic else FONT_REG, size)

plumeria_raw = Image.open(ASSETS_DIR / 'plumeria-divider.png').convert('RGBA')
bbox_p = plumeria_raw.getbbox()
plumeria_crop = plumeria_raw.crop(bbox_p) if bbox_p else plumeria_raw

def fmt_deg_min(val, is_lon=True):
    hemi = ('W' if val < 0 else 'E') if is_lon else ('S' if val < 0 else 'N')
    av = abs(val)
    d = int(round(av * 60) // 60)
    m = int(round(av * 60) % 60)
    return f"{d}°{m:02d}′{hemi}"

def draw_dashed(draw_obj, pts, color, width, dash=14, gap=9):
    phase = 0.0
    for p, q in zip(pts, pts[1:]):
        dx, dy = q[0] - p[0], q[1] - p[1]
        length = math.hypot(dx, dy)
        if length < 0.5:
            continue
        start = 0.0
        while start < length:
            rem = (dash if phase < dash else dash + gap) - phase
            end = min(length, start + rem)
            if phase < dash:
                draw_obj.line([
                    (p[0] + dx * start / length, p[1] + dy * start / length),
                    (p[0] + dx * end / length, p[1] + dy * end / length)
                ], fill=color, width=width)
            phase = (phase + end - start) % (dash + gap)
            start = end

def render_compass_rose(size_px, conv_rad, pal):
    S = 4
    W = size_px * S
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = W / 2.0, W / 2.0
    R_ring = W * 0.30
    R_maj  = W * 0.36
    R_n    = W * 0.42
    R_min  = W * 0.23
    R_hub  = W * 0.068

    ink_dark = pal['ink_dark']
    ink_med  = pal['ink_med']
    accent   = pal['north_acc']
    lit_gold = pal['rose_lit']
    paper    = pal['paper']

    def pt(r, ang_deg):
        rad = math.radians(ang_deg) + conv_rad
        return (cx + r * math.sin(rad), cy - r * math.cos(rad))

    d.ellipse([cx - R_ring, cy - R_ring, cx + R_ring, cy + R_ring], outline=ink_med, width=S * 2)
    d.ellipse([cx - R_ring * 0.90, cy - R_ring * 0.90, cx + R_ring * 0.90, cy + R_ring * 0.90], outline=(*ink_med, 190), width=S)
    for deg in range(0, 360, 15):
        r0 = R_ring * (0.85 if deg % 45 == 0 else 0.90)
        d.line([pt(r0, deg), pt(R_ring, deg)], fill=ink_med, width=S)

    for deg in (45, 135, 225, 315):
        tip = pt(R_min, deg)
        left_s = pt(R_hub * 0.85, deg - 45)
        right_s = pt(R_hub * 0.85, deg + 45)
        d.polygon([(cx, cy), left_s, tip], fill=ink_med, outline=ink_dark)
        d.polygon([(cx, cy), right_s, tip], fill=lit_gold, outline=ink_dark)

    for deg in (90, 180, 270, 0):
        r_tip = R_n if deg == 0 else R_maj
        tip = pt(r_tip, deg)
        left_s = pt(R_hub, deg - 45)
        right_s = pt(R_hub, deg + 45)
        dark_col = accent if deg == 0 else ink_dark
        d.polygon([(cx, cy), left_s, tip], fill=dark_col, outline=ink_dark)
        d.polygon([(cx, cy), right_s, tip], fill=lit_gold, outline=ink_dark)

    d.ellipse([cx - S * 6, cy - S * 6, cx + S * 6, cy + S * 6], fill=paper, outline=ink_dark, width=S * 2)
    d.ellipse([cx - S * 2.5, cy - S * 2.5, cx + S * 2.5, cy + S * 2.5], fill=accent)

    f_n = font(int(size_px * 0.145 * S))
    f_c = font(int(size_px * 0.095 * S))
    d.text(pt(R_n + size_px * 0.075 * S, 0), "N", fill=ink_dark, font=f_n, anchor='mm')
    for deg, ch in ((90, "E"), (180, "S"), (270, "W")):
        d.text(pt(R_maj + size_px * 0.065 * S, deg), ch, fill=ink_med, font=f_c, anchor='mm')

    return im.resize((size_px, size_px), Image.Resampling.LANCZOS)

# ------------------------------------------------------------------------------
# 4. THREE DISTINCT GALLERY COLORWAYS (Edition 3 Architecture)
# ------------------------------------------------------------------------------
DEPTH_STOPS = np.array([0.0, 30.0, 100.0, 250.0, 600.0, 1200.0, 2200.0], dtype=np.float32)
ELEV_STOPS  = np.array([0.0, 250.0, 650.0, 1300.0, 2000.0, 2600.0, 3055.0], dtype=np.float32)

COLORWAYS = [
    {
        "slug": "v5_cw1_archival_parchment",
        "name": "Colorway 1 — Archival Parchment & Slate",
        "paper":      (239, 229, 203),
        "nbr_paper":  (222, 214, 193),
        "ink_dark":   (44, 38, 32),
        "ink_med":    (82, 69, 54),
        "ink_light":  (108, 94, 76),
        "frame":      (155, 102, 54),
        "rule":       (196, 178, 148),
        "north_acc":  (146, 74, 46),
        "rose_lit":   (228, 208, 170),
        "shore_glow": (202, 222, 214),
        "enc_ink":    (22, 44, 56),
        "b_ctr_maj":  (52, 82, 96),
        "b_ctr_min":  (72, 104, 118),
        "coast_maui": (76, 94, 90),
        "coast_nbr":  (122, 134, 126),
        "nps_trail":  (122, 42, 30),
        "state_trail":(34, 96, 62),
        "trail_halo": (240, 232, 212),
        "sp_fill":    (102, 148, 106),
        "sp_edge":    (44, 102, 64),
        "cp_fill":    (124, 162, 128),
        "cp_edge":    (68, 114, 84),
        "depth_rgbs": np.array([
            [188, 214, 206], [164, 196, 193], [140, 176, 180], [116, 154, 165],
            [ 95, 133, 148], [ 78, 113, 132], [ 62,  93, 114]
        ], dtype=np.float32),
        "elev_rgbs": np.array([
            [238, 229, 204], [224, 223, 194], [201, 210, 182], [186, 198, 171],
            [208, 191, 158], [198, 162, 132], [226, 214, 198]
        ], dtype=np.float32),
        "b_swatches": [(182,210,203), (154,188,188), (128,166,173), (105,143,156), (86,122,139), (67,99,119)],
        "e_swatches": [(238,229,204), (224,223,194), (201,210,182), (186,198,171), (208,191,158), (198,162,132)],
    },
    {
        "slug": "v5_cw2_pacific_coastal",
        "name": "Colorway 2 — Pacific Turquoise & Coastal Mist",
        "paper":      (244, 241, 234),
        "nbr_paper":  (226, 224, 216),
        "ink_dark":   (30, 42, 50),
        "ink_med":    (62, 80, 92),
        "ink_light":  (94, 108, 118),
        "frame":      (64, 96, 112),
        "rule":       (188, 196, 200),
        "north_acc":  (42, 106, 126),
        "rose_lit":   (218, 228, 230),
        "shore_glow": (196, 234, 232),
        "enc_ink":    (16, 40, 58),
        "b_ctr_maj":  (34, 74, 98),
        "b_ctr_min":  (54, 98, 122),
        "coast_maui": (52, 86, 94),
        "coast_nbr":  (112, 132, 136),
        "nps_trail":  (148, 46, 42),
        "state_trail":(24, 102, 74),
        "trail_halo": (244, 242, 236),
        "sp_fill":    (90, 152, 116),
        "sp_edge":    (34, 102, 72),
        "cp_fill":    (114, 168, 140),
        "cp_edge":    (56, 114, 90),
        "depth_rgbs": np.array([
            [170, 220, 218], [134, 196, 204], [102, 170, 190], [ 74, 140, 170],
            [ 52, 112, 146], [ 38,  86, 122], [ 26,  64,  96]
        ], dtype=np.float32),
        "elev_rgbs": np.array([
            [242, 238, 225], [225, 231, 210], [190, 212, 189], [164, 194, 175],
            [205, 199, 179], [188, 174, 166], [234, 231, 226]
        ], dtype=np.float32),
        "b_swatches": [(164,216,216), (124,188,199), (90,158,182), (64,128,160), (45,100,136), (31,74,108)],
        "e_swatches": [(242,238,225), (225,231,210), (190,212,189), (164,194,175), (205,199,179), (188,174,166)],
    },
    {
        "slug": "v5_cw3_volcanic_terracotta",
        "name": "Colorway 3 — Hawaiian Terracotta & Copperplate",
        "paper":      (235, 224, 200),
        "nbr_paper":  (218, 206, 182),
        "ink_dark":   (48, 34, 26),
        "ink_med":    (94, 64, 44),
        "ink_light":  (122, 92, 70),
        "frame":      (134, 72, 42),
        "rule":       (194, 170, 140),
        "north_acc":  (154, 62, 34),
        "rose_lit":   (230, 202, 162),
        "shore_glow": (198, 216, 204),
        "enc_ink":    (24, 42, 48),
        "b_ctr_maj":  (46, 74, 84),
        "b_ctr_min":  (68, 96, 106),
        "coast_maui": (78, 86, 78),
        "coast_nbr":  (122, 126, 114),
        "nps_trail":  (138, 36, 24),
        "state_trail":(40, 92, 56),
        "trail_halo": (238, 226, 200),
        "sp_fill":    (106, 142, 94),
        "sp_edge":    (48, 94, 52),
        "cp_fill":    (128, 156, 116),
        "cp_edge":    (70, 108, 72),
        "depth_rgbs": np.array([
            [180, 204, 194], [148, 180, 176], [118, 154, 158], [ 90, 126, 138],
            [ 70, 102, 120], [ 54,  80, 100], [ 40,  62,  82]
        ], dtype=np.float32),
        "elev_rgbs": np.array([
            [238, 224, 192], [228, 208, 168], [204, 194, 150], [198, 172, 128],
            [194, 140, 104], [176, 114,  88], [224, 206, 184]
        ], dtype=np.float32),
        "b_swatches": [(172,198,189), (138,172,170), (108,144,150), (82,116,130), (62,92,112), (46,70,90)],
        "e_swatches": [(238,224,192), (228,208,168), (204,194,150), (198,172,128), (194,140,104), (176,114,88)],
    },
]

# ------------------------------------------------------------------------------
# 5. Compose Each Colorway
# ------------------------------------------------------------------------------
def compose_colorway(pal):
    slug = pal['slug']
    print(f"\n=== Composing {pal['name']} ({slug}) ===", flush=True)

    # 5A. Build colorway-specific ocean bathymetry ramp + shoreline glow + bathymetric contours + NOAA ENC soundings!
    ocean_rgb = np.empty((MH, MW, 3), dtype=np.float32)
    for ch in range(3):
        ocean_rgb[:, :, ch] = np.interp(depth_m, DEPTH_STOPS, pal['depth_rgbs'][:, ch])
    glow_c = np.array(pal['shore_glow'], dtype=np.float32)
    ocean_rgb = ocean_rgb * (1.0 - 0.16 * shore_glow[:, :, None]) + glow_c * (0.16 * shore_glow[:, :, None])

    ocean_im = Image.fromarray(np.clip(ocean_rgb, 0, 255).astype(np.uint8))
    od = ImageDraw.Draw(ocean_im)
    for lvl, lines in BATHY_CONTOURS.items():
        is_maj = lvl in (100, 500, 1000, 2000)
        col = pal['b_ctr_maj'] if is_maj else pal['b_ctr_min']
        wid = 2 if is_maj else 1
        for pts in lines:
            od.line(pts, fill=col, width=wid)

    arr = np.asarray(ocean_im, dtype=np.float32).copy()
    enc_w = (enc_ink * 0.60 * ocean_bool)[:, :, None]
    arr = arr * (1.0 - enc_w) + np.array(pal['enc_ink'], dtype=np.float32) * enc_w

    # 5B. Build colorway-specific hypsometric elevation tint + subtle State/County Park tint + 1954-1957 True-Color Survey!
    elev_rgb = np.empty((MH, MW, 3), dtype=np.float32)
    for ch in range(3):
        elev_rgb[:, :, ch] = np.interp(z_full, ELEV_STOPS, pal['elev_rgbs'][:, ch])

    # Subtle archival botanical tint inside official State Parks (20%) & Maui County Parks (15%) before multiplying survey ink
    sp_c = np.array(pal['sp_fill'], dtype=np.float32)
    cp_c = np.array(pal['cp_fill'], dtype=np.float32)
    elev_rgb[state_park_mask]  = elev_rgb[state_park_mask] * 0.80 + sp_c * 0.20
    elev_rgb[county_park_mask] = elev_rgb[county_park_mask] * 0.85 + cp_c * 0.15

    # Multiply crisp seam-free 1954-1957 true-color USGS survey ink over elevation tint
    arr[maui_mask] = np.clip(elev_rgb[maui_mask] * (0.12 + 0.88 * tc_ink[maui_mask]), 0, 255)
    arr[nbr_mask] = np.array(pal['nbr_paper'], dtype=np.float32)

    albedo_im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    da = ImageDraw.Draw(albedo_im)

    # Delicate park boundaries (State Parks & County Parks)
    for g in county_park_geoms:
        polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
        for p in polys:
            pts = [((x - B[0]) * MW / (B[2] - B[0]), (B[3] - y) * MH / (B[3] - B[1])) for x, y in p.exterior.coords]
            if len(pts) >= 3:
                da.line(pts, fill=pal['cp_edge'], width=2)
    for g in state_park_geoms:
        polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
        for p in polys:
            pts = [((x - B[0]) * MW / (B[2] - B[0]), (B[3] - y) * MH / (B[3] - B[1])) for x, y in p.exterior.coords]
            if len(pts) >= 3:
                da.line(pts, fill=pal['sp_edge'], width=3)

    # Crisp coastlines
    for g in neighbor_geoms:
        polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
        for p in polys:
            pts = [((x - B[0]) * MW / (B[2] - B[0]), (B[3] - y) * MH / (B[3] - B[1])) for x, y in p.exterior.coords]
            da.line(pts, fill=pal['coast_nbr'], width=2)
    for g in maui_geoms:
        polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
        for p in polys:
            pts = [((x - B[0]) * MW / (B[2] - B[0]), (B[3] - y) * MH / (B[3] - B[1])) for x, y in p.exterior.coords]
            da.line(pts, fill=pal['coast_maui'], width=3)

    # Official State of Hawaiʻi Nā Ala Hele Trails (29 trails — crisp pine-green short dashes!)
    for feat in na_ala_hele_gj.get("features", []):
        geom = feat.get("geometry")
        if not geom:
            continue
        lines = [geom["coordinates"]] if geom["type"] == "LineString" else geom.get("coordinates", [])
        for ln in lines:
            pts = [((p[0] - B[0]) * MW / (B[2] - B[0]), (B[3] - p[1]) * MH / (B[3] - B[1])) for p in ln]
            if len(pts) >= 2:
                draw_dashed(da, pts, pal['trail_halo'], width=6, dash=9, gap=7)
                draw_dashed(da, pts, pal['state_trail'], width=3, dash=9, gap=7)

    # Official National Park Service Trails (78 Haleakalā Crater & Kīpahulu segments — crisp crimson-rust dashes!)
    for feat in nps_trails_gj.get("features", []):
        geom = feat.get("geometry")
        if not geom:
            continue
        lines = [geom["coordinates"]] if geom["type"] == "LineString" else geom.get("coordinates", [])
        for ln in lines:
            pts = [((p[0] - B[0]) * MW / (B[2] - B[0]), (B[3] - p[1]) * MH / (B[3] - B[1])) for p in ln]
            if len(pts) >= 2:
                draw_dashed(da, pts, pal['trail_halo'], width=6, dash=14, gap=8)
                draw_dashed(da, pts, pal['nps_trail'], width=3, dash=14, gap=8)

    # 5C. Apply Blender L4 GPU 4.2x/1.9x physical shading + soft highlight rolloff + post-shade true-color ink retention!
    map_face = Image.new('RGB', (MW, MH))
    rng = np.random.default_rng(22)
    for y in range(0, MH, 300):
        y1 = min(MH, y + 300)
        bb = (0, y, MW, y1)
        c = np.asarray(albedo_im.crop(bb), dtype=np.float32)
        l = np.asarray(lit_img.crop(bb), dtype=np.float32)
        m_land = all_land_mask[y:y1, :, None]
        m_maui = maui_mask[y:y1, :, None]
        ratio = l / NORM_RGB
        shade_land = np.where(
            ratio >= 1.0,
            1.0 + 0.13 * np.tanh((ratio - 1.0) * 2.4),
            np.power(np.clip(ratio, 0.30, 1.0), 1.60)
        )
        shade_ocean = np.where(
            ratio >= 1.0,
            1.0 + 0.18 * np.tanh((ratio - 1.0) * 2.2),
            np.power(np.clip(ratio, 0.42, 1.0), 1.38)
        )
        shaded = c * np.where(m_land, shade_land, shade_ocean)
        ink_sl = tc_ink[y:y1]
        shaded = shaded * np.where(m_maui, 0.62 + 0.38 * ink_sl, 1.0)
        shaded += rng.normal(0.0, 0.85, shaded.shape[:2])[:, :, None]
        map_face.paste(Image.fromarray(np.clip(shaded, 0, 255).astype(np.uint8)), (0, y))

    # 5D. Assemble 36 x 24 in sheet
    sheet = Image.new('RGB', (SW, SH), pal['paper'])
    sheet.paste(map_face, (M_X, M_TOP))
    draw = ImageDraw.Draw(sheet)

    ink_dark  = pal['ink_dark']
    ink_med   = pal['ink_med']
    ink_light = pal['ink_light']
    frm_col   = pal['frame']

    # Exterior 6' degree-minute coordinate ticks ONLY (zero interior grid lines!)
    lon0, lat0, lon1, lat1 = T_to_geo.transform_bounds(*B)
    f_tick = font(36)
    lon_ticks = np.arange(math.ceil(lon0 * 10) / 10.0, math.floor(lon1 * 10) / 10.0 + 1e-6, 0.10)
    for lon in lon_ticks:
        lats = np.linspace(lat0 - 0.05, lat1 + 0.05, 80)
        es, ns = T_to_utm.transform(np.full_like(lats, lon), lats)
        xs = (es - B[0]) * MW / (B[2] - B[0])
        ys = (B[3] - ns) * MH / (B[3] - B[1])
        lbl = fmt_deg_min(lon, is_lon=True)
        for target_y, is_top in ((0.0, True), (float(MH), False)):
            idx = int(np.argmin(np.abs(ys - target_y)))
            if 0 < idx < len(ys) - 1:
                t = (target_y - ys[idx - 1]) / (ys[idx + 1] - ys[idx - 1] + 1e-9)
                tx = float(xs[idx - 1] + t * (xs[idx + 1] - xs[idx - 1]))
                if 160 < tx < MW - 160:
                    sx = M_X + tx
                    if is_top:
                        draw.line([(sx, M_TOP - 22), (sx, M_TOP + 10)], fill=frm_col, width=2)
                        draw.text((sx, M_TOP - 64), lbl, fill=ink_med, font=f_tick, anchor='mt')
                    else:
                        draw.line([(sx, M_TOP + MH - 10), (sx, M_TOP + MH + 22)], fill=frm_col, width=2)
                        draw.text((sx, M_TOP + MH + 30), lbl, fill=ink_med, font=f_tick, anchor='mt')

    lat_ticks = np.arange(math.ceil(lat0 * 10) / 10.0, math.floor(lat1 * 10) / 10.0 + 1e-6, 0.10)
    for lat in lat_ticks:
        lons = np.linspace(lon0 - 0.05, lon1 + 0.05, 80)
        es, ns = T_to_utm.transform(lons, np.full_like(lons, lat))
        xs = (es - B[0]) * MW / (B[2] - B[0])
        ys = (B[3] - ns) * MH / (B[3] - B[1])
        lbl = fmt_deg_min(lat, is_lon=False)
        for target_x, is_left in ((0.0, True), (float(MW), False)):
            idx = int(np.argmin(np.abs(xs - target_x)))
            if 0 < idx < len(xs) - 1:
                t = (target_x - xs[idx - 1]) / (xs[idx + 1] - xs[idx - 1] + 1e-9)
                ty = float(ys[idx - 1] + t * (ys[idx + 1] - ys[idx - 1]))
                if 140 < ty < MH - 140:
                    sy = M_TOP + ty
                    if is_left:
                        draw.line([(M_X - 22, sy), (M_X + 10, sy)], fill=frm_col, width=2)
                        tl = Image.new('RGBA', (220, 56), (0, 0, 0, 0))
                        ImageDraw.Draw(tl).text((110, 28), lbl, fill=ink_med, font=f_tick, anchor='mm')
                        tl_r = tl.rotate(90, expand=True)
                        sheet.paste(tl_r, (M_X - 84, int(sy - tl_r.height / 2)), tl_r)
                    else:
                        draw.line([(M_X + MW - 10, sy), (M_X + MW + 22, sy)], fill=frm_col, width=2)
                        tl = Image.new('RGBA', (220, 56), (0, 0, 0, 0))
                        ImageDraw.Draw(tl).text((110, 28), lbl, fill=ink_med, font=f_tick, anchor='mm')
                        tl_r = tl.rotate(-90, expand=True)
                        sheet.paste(tl_r, (M_X + MW + 30, int(sy - tl_r.height / 2)), tl_r)

    draw = ImageDraw.Draw(sheet)
    # Double archival frame
    draw.rectangle([M_X - 12, M_TOP - 12, M_X + MW + 12, M_TOP + MH + 12], outline=frm_col, width=3)
    draw.rectangle([M_X, M_TOP, M_X + MW, M_TOP + MH], outline=frm_col, width=2)

    # --------------------------------------------------------------------------
    # 5E. CLEAN HEADER — M  A  U  I flanked ONLY by original paired plumeria stamps
    #     ZERO extended horizontal border lines! Clean classic pyramid proportions!
    # --------------------------------------------------------------------------
    cx_sheet = SW // 2
    f_title = font(262)
    title_str = "M  A  U  I"
    tb = draw.textbbox((0, 0), title_str, font=f_title)
    tw_px = tb[2] - tb[0]
    title_cy = 250
    draw.text((cx_sheet, title_cy), title_str, fill=ink_dark, font=f_title, anchor='mm')

    p_h = 242
    p_w = int(round(plumeria_crop.width * (p_h / plumeria_crop.height)))
    plum_left = plumeria_crop.resize((p_w, p_h), Image.Resampling.LANCZOS)
    plum_right = ImageOps.mirror(plum_left)
    gap_p = 140
    lx = int(cx_sheet - tw_px / 2 - gap_p - p_w)
    rx = int(cx_sheet + tw_px / 2 + gap_p)
    py = int(title_cy - p_h / 2 + 12)
    sheet.paste(plum_left, (lx, py), plum_left)
    sheet.paste(plum_right, (rx, py), plum_right)

    f_sub = font(56)
    draw.text((cx_sheet, 434), "ELEVATION, TOPOGRAPHY & BATHYMETRY  ·  1954–1957 USGS SURVEY", fill=ink_med, font=f_sub, anchor='mm')

    # --------------------------------------------------------------------------
    # 5F. EDGE-TO-EDGE 5-BLOCK FOOTER (Zero dead right-hand space + Pathfindr Maps!)
    #     [Scale + 8-pt Compass] | [BATHYMETRY DEPTH] | [LAND ELEVATION] | [SURVEY, TRAILS & PARKS] | [SOURCES & CREDITS]
    # --------------------------------------------------------------------------
    fy_rule = M_TOP + MH + 100
    draw.line([(M_X, fy_rule), (M_X + MW, fy_rule)], fill=pal['rule'], width=2)

    f_khdr  = font(42)
    f_klbl  = font(34)
    f_kmeta = font(29, italic=True)
    f_brand = font(36)

    # Block 1: 8-Mile Scale Bar + Tasty Engraved 8-Point Compass Rose
    sx0 = M_X + 16
    sy_bar = fy_rule + 114
    px_per_mile = 1609.344 * MW / (B[2] - B[0])
    max_mi = 8
    bar_h = 18
    for mi in range(max_mi):
        bx0 = sx0 + mi * px_per_mile
        bx1 = sx0 + (mi + 1) * px_per_mile
        fill_c = ink_dark if (mi % 2 == 0) else pal['paper']
        draw.rectangle([bx0, sy_bar, bx1, sy_bar + bar_h], fill=fill_c, outline=ink_dark, width=2)
    for mi_lbl in range(0, max_mi + 1, 2):
        tx = sx0 + mi_lbl * px_per_mile
        txt = f"{mi_lbl} miles" if mi_lbl == max_mi else str(mi_lbl)
        draw.text((tx, sy_bar - 18), txt, fill=ink_dark, font=f_klbl, anchor='mb')
    draw.text(
        (sx0, sy_bar + 56),
        f"Relief: Land {LAND_VE}× · Seafloor {BATHY_VE}× · NAD83 / UTM 4N",
        fill=ink_light, font=f_kmeta, anchor='lm'
    )

    center_lon, center_lat = T_to_geo.transform((B[0] + B[2]) / 2, (B[1] + B[3]) / 2)
    conv_rad = math.radians((center_lon - (-159.0)) * math.sin(math.radians(center_lat)))
    rose_size = 256
    rose_img = render_compass_rose(rose_size, conv_rad, pal)
    rose_x = int(sx0 + max_mi * px_per_mile + 145)
    rose_y = int(fy_rule + 28)
    sheet.paste(rose_img, (rose_x, rose_y), rose_img)
    draw = ImageDraw.Draw(sheet)

    # Block 2: BATHYMETRY DEPTH (x = 2,280 .. 4,472)
    bx_start = M_X + 2040
    draw.text((bx_start, fy_rule + 48), "BATHYMETRY DEPTH", fill=ink_med, font=f_khdr, anchor='lm')
    sw_w, sw_h, sw_gap = 352, 42, 16
    b_labels = ["0–30 m", "30–100 m", "100–250 m", "250–600 m", "600–1.2k m", "1.2–2.2k+ m"]
    sy_sw = fy_rule + 98
    for i, (rgb_b, label_b) in enumerate(zip(pal['b_swatches'], b_labels)):
        x0_s = bx_start + i * (sw_w + sw_gap)
        draw.rectangle([x0_s, sy_sw, x0_s + sw_w, sy_sw + sw_h], fill=rgb_b, outline=ink_light, width=2)
        draw.text((x0_s + sw_w / 2, sy_sw + sw_h + 22), label_b, fill=ink_dark, font=f_klbl, anchor='mt')
    draw.text((bx_start, sy_sw + sw_h + 84), "Contours 50–2,000 m · NOAA soundings (m)", fill=ink_light, font=f_kmeta, anchor='lm')

    # Block 3: LAND ELEVATION (x = 4,720 .. 6,912)
    ex_start = M_X + 4480
    draw.text((ex_start, fy_rule + 48), "LAND ELEVATION", fill=ink_med, font=f_khdr, anchor='lm')
    e_labels = ["0–250 m", "250–650 m", "650–1.3k m", "1.3–2.0k m", "2.0–2.6k m", "2.6–3.05k m"]
    for i, (rgb_e, label_e) in enumerate(zip(pal['e_swatches'], e_labels)):
        x0_s = ex_start + i * (sw_w + sw_gap)
        draw.rectangle([x0_s, sy_sw, x0_s + sw_w, sy_sw + sw_h], fill=rgb_e, outline=ink_light, width=2)
        draw.text((x0_s + sw_w / 2, sy_sw + sw_h + 22), label_e, fill=ink_dark, font=f_klbl, anchor='mt')
    draw.text((ex_start, sy_sw + sw_h + 84), "Sea level to Haleakalā summit (3,055 m / 10,023 ft)", fill=ink_light, font=f_kmeta, anchor='lm')

    # Block 4: SURVEY, TRAILS & PARKS (x = 7,160 .. 8,360)
    kx_start = M_X + 6920
    draw.text((kx_start, fy_rule + 48), "SURVEY, TRAILS & PARKS", fill=ink_med, font=f_khdr, anchor='lm')
    ky_rows = [fy_rule + 104, fy_rule + 154, fy_rule + 204, fy_rule + 254]

    y1 = ky_rows[0]
    draw.rectangle([kx_start, y1 - 13, kx_start + 68, y1 + 13], fill=pal['e_swatches'][0], outline=ink_light, width=2)
    draw.line([(kx_start + 8, y1 - 4), (kx_start + 60, y1 - 4)], fill=(122, 92, 62), width=2)
    draw.line([(kx_start + 8, y1 + 4), (kx_start + 60, y1 + 4)], fill=(168, 62, 54), width=2)
    draw.text((kx_start + 88, y1), "1954–1957 USGS 1:24,000 Survey", fill=ink_dark, font=f_klbl, anchor='lm')

    y2 = ky_rows[1]
    for dx_d in range(0, 66, 22):
        draw.line([(kx_start + dx_d, y2), (min(kx_start + 68, kx_start + dx_d + 13), y2)], fill=pal['nps_trail'], width=5)
    draw.text((kx_start + 88, y2), "NPS Trails (Haleakalā & Kīpahulu)", fill=ink_dark, font=f_klbl, anchor='lm')

    y3 = ky_rows[2]
    for dx_d in range(0, 66, 16):
        draw.line([(kx_start + dx_d, y3), (min(kx_start + 68, kx_start + dx_d + 9), y3)], fill=pal['state_trail'], width=5)
    draw.text((kx_start + 88, y3), "State Nā Ala Hele Trails (DLNR)", fill=ink_dark, font=f_klbl, anchor='lm')

    y4 = ky_rows[3]
    draw.rectangle([kx_start, y4 - 13, kx_start + 31, y4 + 13], fill=pal['sp_fill'], outline=pal['sp_edge'], width=2)
    draw.rectangle([kx_start + 37, y4 - 13, kx_start + 68, y4 + 13], fill=pal['b_swatches'][2], outline=pal['b_ctr_min'], width=2)
    draw.text((kx_start + 52, y4), "126", fill=pal['enc_ink'], font=font(18), anchor='mm')
    draw.text((kx_start + 88, y4), "State & County Parks · NOAA ENC", fill=ink_dark, font=f_klbl, anchor='lm')

    # Delicate vertical divider before Block 5
    vx_div = M_X + 8340
    draw.line([(vx_div, fy_rule + 36), (vx_div, fy_rule + 282)], fill=pal['rule'], width=2)

    # Block 5: SOURCES & CREDITS + Pathfindr Maps (spans cleanly to M_X + MW = 10,560!)
    cx_start = vx_div + 76
    draw.text((cx_start, fy_rule + 48), "SOURCES & CREDITS", fill=ink_med, font=f_khdr, anchor='lm')
    draw.text((cx_start, ky_rows[0]), "U.S. Geological Survey 1:24,000 Historic Quads & 3DEP", fill=ink_light, font=f_klbl, anchor='lm')
    draw.text((cx_start, ky_rows[1]), "NOAA NCEI Multibeam Bathymetry & ENC · PacIOOS 50 m", fill=ink_light, font=f_klbl, anchor='lm')
    draw.text((cx_start, ky_rows[2]), "National Park Service · Hawaiʻi DLNR · Maui County GIS", fill=ink_light, font=f_klbl, anchor='lm')
    draw.text((cx_start, ky_rows[3] + 2), "Composited by Pathfindr Maps  ·  36 × 24 in", fill=ink_dark, font=f_brand, anchor='lm')

    # 5G. Export Full 300-DPI Master + Crisp 4,800 x 3,200 Zoomable Preview!
    full_jpg = DRIVE_OUT / f'{slug}_36x24_300dpi.jpg'
    sheet.save(full_jpg, quality=96, subsampling=0, dpi=(300, 300), icc_profile=icc)

    prev_jpg = DRIVE_OUT / 'previews' / f'{slug}_preview_4800px.jpg'
    prev = sheet.resize((4800, 3200), Image.Resampling.LANCZOS)
    prev.save(prev_jpg, quality=94, icc_profile=icc)
    print(f"Saved {full_jpg.name} ({full_jpg.stat().st_size/1e6:.1f} MB) + 4800px preview ({prev_jpg.stat().st_size/1e6:.1f} MB)", flush=True)
    return sheet

# Render ALL THREE Colorways!
sheets = {}
for pal in COLORWAYS:
    sheets[pal['slug']] = compose_colorway(pal)

# Save native 1:1 300-DPI QA crops (Header, Footer+Credits, Kīhei+Parks, West Maui+Na Ala Hele, Haleakalā+Trails, Molokini)
crops = {
    "01_header_clean_plumeria":   (2200,    0, 8600,  660),
    "02_kihei_parks_survey":      (3100, 3300, 5100, 5100),
    "03_west_maui_state_trails":  ( 800, 1400, 3200, 3600),
    "04_haleakala_nps_state":     (5000, 3400, 7400, 5400),
    "05_footer_5block_credits":   ( 200, 6620, 10600, 7200),
}
for slug, sh in sheets.items():
    for cname, box_px in crops.items():
        if slug == 'v5_cw1_archival_parchment' or cname in ("01_header_clean_plumeria", "04_haleakala_nps_state", "05_footer_5block_credits"):
            sh.crop(box_px).save(DRIVE_OUT / 'crops' / f'{slug}_{cname}.jpg', quality=95, icc_profile=icc)

print("\nALL V5 THREE-COLORWAY MASTERS, 4800px PREVIEWS & 1:1 CROPS SAVED TO GOOGLE DRIVE!", flush=True)
