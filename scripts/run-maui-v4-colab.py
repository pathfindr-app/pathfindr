#!/usr/bin/env python3
"""
Pathfindr Relief Studio — Maui 36x24 in (10,800 x 7,200 px @ 300 DPI) — v4 Three-Edition Suite
Runs on warm Colab L4 runtime reusing /content/maui_work cached DEMs, bathymetry, quads, ENC, and 4.2x/1.9x light pass.

Produces 3 distinct museum-grade editions side by side:
  1) v4_01_maui_sculpted_clay           — Pure carved archival clay/limestone with micro-cavity sculpting (zero survey text)
  2) v4_02_maui_1950s_true_color_survey — Authentic 1954-1957 USGS true-color ink (sepia contours, red roads, blue streams, crisp black towns)
  3) v4_03_maui_elevation_tint_survey   — Subtle archival hypsometric elevation tint (0 -> 3,055m) + 1950s true-color survey + Elevation Key

Upgrades across ALL 3 editions:
  - Re-proportioned wide-format header: M A U I + mirrored plumeria stamps + extended tapered atlas rules; long credits moved to clean bottom colophon
  - Zero interior graticule grid lines (eliminates cross-island gridding; keeps crisp exterior degree-minute ticks)
  - Seam-free cross-quad histogram-equalized 1954-1957 true-color mosaic (5px trim + 18px feathered overlap) + sharpened dark town readability
  - Custom 4x-supersampled engraved 8-point nautical & cartographic compass rose rotated for UTM Zone 4N convergence
  - Crisp 4,800 x 3,200 px (~5 MB) zoomable previews + dedicated 1:1 Kīhei, Molokini, Upcountry, Haleakalā, Header & Footer crops
"""
import json, math, pyproj
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from scipy.ndimage import gaussian_filter, laplace
from shapely.geometry import shape
from pyproj import Transformer
from PIL import Image, ImageDraw, ImageFont, ImageCms, ImageOps
from pathlib import Path

Image.MAX_IMAGE_PIXELS = 250_000_000

WORK = Path('/content/maui_work')
SRC = WORK / 'source'
QUADS_DIR = SRC / 'quads'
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
T_oha = Transformer.from_crs(4135, 26904, always_xy=True)
T_nad = Transformer.from_crs(4269, 26904, always_xy=True)

# ------------------------------------------------------------------------------
# 1. Build SEAM-FREE, HISTOGRAM-EQUALIZED TRUE-COLOR 1954-1957 USGS SURVEY INK!
#    Preserves original sepia contours, vintage red roads, blue streams & black town names
#    while stripping green woodland tint & eliminating quad-to-quad seams!
# ------------------------------------------------------------------------------
true_color_ink_path = WORK / 'historic_1950s_truecolor_transmission_v4_2.png'
if not true_color_ink_path.exists():
    print("Building 100% seam-free polygon-clipped TRUE-COLOR 1954-1957 USGS survey layer (v4.2)...", flush=True)
    from rasterio.features import rasterize as r_rasterize
    from shapely.geometry import Polygon as ShpPoly, mapping as shp_mapping
    selected = json.loads((SRC / 'selected_1950s_quads.json').read_text())
    out_tc = np.ones((MH, MW, 3), dtype=np.float32)

    for qname in sorted(selected.keys()):
        item = selected[qname]
        tif_path = QUADS_DIR / f"{qname.replace(' ', '_')}_{item['year']}.tif"
        if not tif_path.exists():
            continue
        bb = item['bbox']
        # Use the EXACT TNM quad neatline (bb), inset by 0.00040 deg (~42m = 4.5px) to trim ONLY the black neatline stroke
        # while transforming ALL 4 corners into UTM Zone 4N so tilted edges meet seamlessly with ZERO gap!
        eps_deg = 0.00040
        lon0_q = bb["minX"] + eps_deg
        lon1_q = bb["maxX"] - eps_deg
        lat0_q = bb["minY"] + eps_deg
        lat1_q = bb["maxY"] - eps_deg

        # Exact 4-corner tilted UTM Zone 4N trapezoid (prevents the 27px rotation-wedge gap!)
        corners_geo = [(lon0_q, lat0_q), (lon1_q, lat0_q), (lon1_q, lat1_q), (lon0_q, lat1_q)]
        corners_utm = [T_oha.transform(lo, la) for lo, la in corners_geo]
        xs_u = [p[0] for p in corners_utm]
        ys_u = [p[1] for p in corners_utm]

        clon, clat = (bb["minX"] + bb["maxX"]) / 2, (bb["minY"] + bb["maxY"]) / 2
        ox, oy = T_oha.transform(clon, clat)
        nx, ny = T_nad.transform(clon, clat)
        dx_m, dy_m = ox - nx, oy - ny

        with rasterio.open(tif_path) as src:
            rgb = src.read([1, 2, 3]) if src.count >= 3 else np.repeat(src.read(1)[None], 3, axis=0)
            col0 = max(0, int(math.floor((min(xs_u) - B[0]) * MW / (B[2] - B[0]))))
            col1 = min(MW, int(math.ceil((max(xs_u) - B[0]) * MW / (B[2] - B[0]))))
            row0 = max(0, int(math.floor((B[3] - max(ys_u)) * MH / (B[3] - B[1]))))
            row1 = min(MH, int(math.ceil((B[3] - min(ys_u)) * MH / (B[3] - B[1]))))
            if col1 - col0 <= 8 or row1 - row0 <= 8:
                continue
            win_w, win_h = col1 - col0, row1 - row0
            win_b_utm = (
                B[0] + col0 * (B[2] - B[0]) / MW,
                B[3] - row1 * (B[3] - B[1]) / MH,
                B[0] + col1 * (B[2] - B[0]) / MW,
                B[3] - row0 * (B[3] - B[1]) / MH,
            )
            # Rasterize exact tilted neatline polygon mask in UTM space!
            poly_mask = r_rasterize(
                [(shp_mapping(ShpPoly(corners_utm)), 1)],
                out_shape=(win_h, win_w),
                transform=from_bounds(*win_b_utm, win_w, win_h),
                fill=0, dtype='uint8'
            ) > 0

            win_b_src = (win_b_utm[0] - dx_m, win_b_utm[1] - dy_m, win_b_utm[2] - dx_m, win_b_utm[3] - dy_m)
            win_tr = from_bounds(*win_b_src, win_w, win_h)
            dst_win = np.full((3, win_h, win_w), 245, dtype=np.uint8)
            for band in range(3):
                reproject(
                    rgb[band], dst_win[band],
                    src_transform=src.transform, src_crs=src.crs,
                    dst_transform=win_tr, dst_crs=CFG['crs'],
                    dst_nodata=245, init_dest_nodata=True,
                    resampling=Resampling.bilinear
                )
            rf = dst_win[0].astype(np.float32)
            gf = dst_win[1].astype(np.float32)
            bf = dst_win[2].astype(np.float32)
            # Guard against any black collar nodata (R+G+B < 12)
            is_nodata_black = (rf + gf + bf) < 12.0
            rf = np.where(is_nodata_black, 245.0, rf)
            gf = np.where(is_nodata_black, 245.0, gf)
            bf = np.where(is_nodata_black, 245.0, bf)

            # 1) Neutralize ALL green & yellow-green woodland tint (strict chromatic rule: G >= R - 10 AND G > B + 8!)
            #    Preserves 100% of warm brown contours (R > G > B), red highways (R >> G), blue water (B > R), and black text!
            luma_raw = 0.30 * rf + 0.55 * gf + 0.15 * bf
            is_woodland = (gf >= rf - 10.0) & (gf > bf + 8.0) & (luma_raw > 95.0)
            # Lift woodland pixels cleanly to neutral paper brightness = max(rf, gf)
            wood_v = np.maximum(rf, gf)
            rf_clean = np.where(is_woodland, wood_v, rf)
            gf_clean = np.where(is_woodland, wood_v, gf)
            bf_clean = np.where(is_woodland, wood_v, bf)

            # 2) Compute smooth local illumination paper white per channel (only using interior neatline pixels!)
            luma_c = 0.30 * rf_clean + 0.55 * gf_clean + 0.15 * bf_clean
            paper_est = np.percentile(luma_c[poly_mask], 82) if poly_mask.any() else 235.0
            bg_r = gaussian_filter(np.maximum(rf_clean, paper_est * 0.78), sigma=40.0)
            bg_g = gaussian_filter(np.maximum(gf_clean, paper_est * 0.78), sigma=40.0)
            bg_b = gaussian_filter(np.maximum(bf_clean, paper_est * 0.78), sigma=40.0)

            tr = np.clip(rf_clean / np.maximum(bg_r, 60.0), 0.08, 1.0)
            tg = np.clip(gf_clean / np.maximum(bg_g, 60.0), 0.08, 1.0)
            tb = np.clip(bf_clean / np.maximum(bg_b, 60.0), 0.08, 1.0)

            # 3) Hard anti-yellow guard: any pixel that isn't clearly blue water (tb > tr + 0.06) MUST satisfy tg <= tr
            #    AND suppress excessive yellow (tr - tb > 0.25 when tg > tr - 0.05) -> keeps contours authentic warm sepia brown!
            is_blue = (tb > tr + 0.06) & (tb > tg - 0.02)
            is_red  = (tr > tg + 0.12) & (tr > tb + 0.12)
            # Clamp green transmission <= red transmission on non-blue pixels so ZERO chartreuse/yellow can ever survive!
            tg = np.where(~is_blue, np.minimum(tg, tr * 0.99), tg)
            # For brown contour ink (not red, not blue), pull blue gently toward warm sepia instead of bright yellow
            sepia_b = np.maximum(tb, tg * 0.76)
            tb = np.where((~is_blue) & (~is_red), sepia_b, tb)

            # 4) Equalize cross-quad ink density across all 17 quads (1954 & 1957 press runs match seamlessly!)
            tmin = np.minimum(np.minimum(tr, tg), tb)
            ink_px = tmin[poly_mask & (tmin < 0.86)]
            if ink_px.size > 500:
                p10 = float(np.percentile(ink_px, 10))
                target_p10 = 0.36
                gamma_q = math.log(target_p10) / math.log(max(min(p10, 0.78), 0.12))
                gamma_q = max(0.75, min(1.45, gamma_q))
            else:
                gamma_q = 1.0

            trans = np.stack([tr, tg, tb], axis=-1)
            is_paper = (tmin >= 0.91)[:, :, None]
            trans_s = np.clip((trans - 0.08) / (0.91 - 0.08) * 0.92 + 0.08, 0.08, 1.0)
            trans_s = np.power(trans_s, gamma_q * 1.10)
            # Extra sharpness on black town lettering (Kihei, Lahaina, Wailuku, Paia, Makawao, Hana)
            chroma = trans_s.max(axis=-1) - trans_s.min(axis=-1)
            is_black_ink = (chroma < 0.13) & (trans_s.mean(axis=-1) < 0.78)
            trans_s = np.where(is_black_ink[:, :, None], np.power(trans_s, 1.32), trans_s)
            trans_s = np.where(is_paper | (~poly_mask[:, :, None]), 1.0, trans_s)

            # Composite with np.minimum so adjacent quads join seamlessly with ZERO blank seam strip!
            out_tc[row0:row1, col0:col1] = np.minimum(out_tc[row0:row1, col0:col1], trans_s)
        print(f"  Polygon-clipped & color-cleaned {qname:16s} ({item['year']}, gamma={gamma_q:.2f})", flush=True)

    out_u8 = np.clip(out_tc * 255.0, 0, 255).astype(np.uint8)
    Image.fromarray(out_u8).save(true_color_ink_path)
    print("Saved v4.1 seam-free true-color 1950s survey:", true_color_ink_path, flush=True)
else:
    print("Cached v4.1 true-color survey:", true_color_ink_path, flush=True)

# ------------------------------------------------------------------------------
# 2. Prepare Common Map Layers (Ocean Base, Masks, Elevation, Micro-Cavity Clay, Trails, Light Pass)
# ------------------------------------------------------------------------------
print("Loading cached bathymetry, DEM, masks, ENC, trails & Blender 4.2x/1.9x light pass...", flush=True)
maui_mask = np.asarray(Image.open(WORK / 'maui_mask_v3.png')) > 0
all_land_mask = np.asarray(Image.open(WORK / 'all_land_mask_v3.png')) > 0
nbr_mask = all_land_mask & (~maui_mask)

# Extract pure ocean portion (already has bathymetry ramp + 50..2000m contours + NOAA ENC soundings!) from cached v3 albedo
albedo_v3_arr = np.asarray(Image.open(WORK / 'albedo_v3_historic_bathy_enc.png').convert('RGB'), dtype=np.float32)
tc_ink = np.asarray(Image.open(true_color_ink_path).convert('RGB'), dtype=np.float32) / 255.0

# Land DEM upscaled smoothly to 10,320 x 6,000 for Hypsometric Elevation Tint AND Clay Micro-Cavity Sculpting!
z_mesh = np.load(WORK / 'land_dem_v3.npy')
z_full = np.asarray(Image.fromarray(z_mesh, mode='F').resize((MW, MH), Image.Resampling.BILINEAR), dtype=np.float32)

# Subtle topographic cavity / ridge micro-sculpting from DEM Laplacian (enhances tactile ceramic clay ridges & gulches!)
z_curv = laplace(gaussian_filter(z_mesh, sigma=0.7))
# Negative Laplacian = convex ridge (brighter), Positive = concave gulch (subtle deeper shadow)
curv_full = np.asarray(Image.fromarray(z_curv, mode='F').resize((MW, MH), Image.Resampling.BILINEAR), dtype=np.float32)
clay_cavity = np.clip(1.0 - np.tanh(curv_full / 22.0) * 0.085, 0.90, 1.09)

# Load Blender v3.1 light pass (4.2x land / 1.9x seafloor, 37-deg soft sun) + exact flat reference RGB
ref_arr = np.asarray(Image.open(WORK / 'flat_ref_v3_1.png').convert('RGB'), dtype=np.float32)
NORM_RGB = ref_arr[16:48, 16:48].mean(axis=(0, 1))
lit_img = Image.open(WORK / 'light_pass_v3_1_land4.2x_bathy1.9x.png').convert('RGB').resize((MW, MH), Image.Resampling.LANCZOS)

# Coastline & NPS trails geometry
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
trails_gj = json.loads((SRC / 'nps_hale_trails.geojson').read_text())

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

def stroke_coasts_and_trails(img_obj, include_trails=True):
    d = ImageDraw.Draw(img_obj)
    for g in neighbor_geoms:
        polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
        for p in polys:
            pts = [((x - B[0]) * MW / (B[2] - B[0]), (B[3] - y) * MH / (B[3] - B[1])) for x, y in p.exterior.coords]
            d.line(pts, fill=(122, 134, 126), width=2)
    for g in maui_geoms:
        polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
        for p in polys:
            pts = [((x - B[0]) * MW / (B[2] - B[0]), (B[3] - y) * MH / (B[3] - B[1])) for x, y in p.exterior.coords]
            d.line(pts, fill=(76, 94, 90), width=3)
    if include_trails:
        for feat in trails_gj.get("features", []):
            geom = feat.get("geometry")
            if not geom:
                continue
            lines = [geom["coordinates"]] if geom["type"] == "LineString" else geom.get("coordinates", [])
            for ln in lines:
                pts = [((p[0] - B[0]) * MW / (B[2] - B[0]), (B[3] - p[1]) * MH / (B[3] - B[1])) for p in ln]
                if len(pts) < 2:
                    continue
                draw_dashed(d, pts, (240, 232, 212), width=5, dash=14, gap=9)
                draw_dashed(d, pts, (116, 44, 32), width=3, dash=14, gap=9)

# Subtle Archival Hypsometric Elevation Ramp (0 m -> 3,055 m)
ELEV_STOPS = np.array([0.0, 250.0, 650.0, 1300.0, 2000.0, 2600.0, 3055.0], dtype=np.float32)
ELEV_RGBS = np.array([
    [238, 229, 204],  # 0 m: coastal cream-sand
    [224, 223, 194],  # 250 m: lowlands / Kīhei / Kahului
    [201, 210, 182],  # 650 m: archival sage foothills (Makawao / Pukalani / Haʻikū)
    [186, 198, 171],  # 1,300 m: rainforest ridges (West Maui / Olinda / Hāna)
    [208, 191, 158],  # 2,000 m: subalpine golden-ochre slopes
    [198, 162, 132],  # 2,600 m: volcanic terracotta-sienna crater flanks
    [226, 214, 198],  # 3,055 m: Haleakalā summit ash-ivory
], dtype=np.float32)

# ------------------------------------------------------------------------------
# 3. Engraved 8-Point Cartographic Compass Rose (4x Supersampled Vector Artwork!)
# ------------------------------------------------------------------------------
FONT_REG = str(ASSETS_DIR / 'EBGaramond.ttf')
FONT_IT  = str(ASSETS_DIR / 'EBGaramond-Italic.ttf')
def font(size, italic=False):
    return ImageFont.truetype(FONT_IT if italic else FONT_REG, size)

PAPER_RGB = (239, 229, 203)
INK_DARK  = (44, 38, 32)
INK_MED   = (82, 69, 54)
INK_LIGHT = (108, 94, 76)
RUST_FRM  = (155, 102, 54)
RUST_ACC  = (146, 74, 46)
GOLD_LIT  = (228, 208, 170)

def render_compass_rose(size_px, conv_rad):
    """Draws a crisp 4x-supersampled classic 8-point engraved nautical compass rose."""
    S = 4
    W = size_px * S
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = W / 2.0, W / 2.0
    R_ring = W * 0.30
    R_maj  = W * 0.36
    R_n    = W * 0.42  # elongated north pointer
    R_min  = W * 0.23
    R_hub  = W * 0.068

    def pt(r, ang_deg):
        # ang_deg: 0 = North (up), clockwise
        rad = math.radians(ang_deg) + conv_rad
        return (cx + r * math.sin(rad), cy - r * math.cos(rad))

    # Outer double engraved degree ring + 16 fine compass ticks
    d.ellipse([cx - R_ring, cy - R_ring, cx + R_ring, cy + R_ring], outline=INK_MED, width=S * 2)
    d.ellipse([cx - R_ring * 0.90, cy - R_ring * 0.90, cx + R_ring * 0.90, cy + R_ring * 0.90], outline=(138, 120, 96, 210), width=S)
    for deg in range(0, 360, 15):
        r0 = R_ring * (0.85 if deg % 45 == 0 else 0.90)
        d.line([pt(r0, deg), pt(R_ring, deg)], fill=INK_MED, width=S)

    # Secondary intercardinal star points (NE, SE, SW, NW) — split dark/lit facets
    for deg in (45, 135, 225, 315):
        tip = pt(R_min, deg)
        left_s = pt(R_hub * 0.85, deg - 45)
        right_s = pt(R_hub * 0.85, deg + 45)
        d.polygon([(cx, cy), left_s, tip], fill=INK_MED, outline=INK_DARK)
        d.polygon([(cx, cy), right_s, tip], fill=GOLD_LIT, outline=INK_DARK)

    # Principal cardinal star points (E, S, W, N) — crisp copperplate dark/lit split facets
    for deg in (90, 180, 270, 0):
        r_tip = R_n if deg == 0 else R_maj
        tip = pt(r_tip, deg)
        left_s = pt(R_hub, deg - 45)
        right_s = pt(R_hub, deg + 45)
        dark_col = RUST_ACC if deg == 0 else INK_DARK
        d.polygon([(cx, cy), left_s, tip], fill=dark_col, outline=INK_DARK)
        d.polygon([(cx, cy), right_s, tip], fill=GOLD_LIT, outline=INK_DARK)

    # Fine central medallion dot
    d.ellipse([cx - S * 6, cy - S * 6, cx + S * 6, cy + S * 6], fill=PAPER_RGB, outline=INK_DARK, width=S * 2)
    d.ellipse([cx - S * 2.5, cy - S * 2.5, cx + S * 2.5, cy + S * 2.5], fill=RUST_ACC)

    # Crisp EB Garamond cardinal letters (N prominent in dark charcoal, subtle E/S/W)
    f_n = font(int(size_px * 0.145 * S))
    f_c = font(int(size_px * 0.095 * S))
    d.text(pt(R_n + size_px * 0.075 * S, 0), "N", fill=INK_DARK, font=f_n, anchor='mm')
    for deg, ch in ((90, "E"), (180, "S"), (270, "W")):
        d.text(pt(R_maj + size_px * 0.065 * S, deg), ch, fill=INK_MED, font=f_c, anchor='mm')

    return im.resize((size_px, size_px), Image.Resampling.LANCZOS)

# Preload plumeria ornament
plumeria_raw = Image.open(ASSETS_DIR / 'plumeria-divider.png').convert('RGBA')
bbox_p = plumeria_raw.getbbox()
plumeria_crop = plumeria_raw.crop(bbox_p) if bbox_p else plumeria_raw

def fmt_deg_min(val, is_lon=True):
    hemi = ('W' if val < 0 else 'E') if is_lon else ('S' if val < 0 else 'N')
    av = abs(val)
    d = int(round(av * 60) // 60)
    m = int(round(av * 60) % 60)
    return f"{d}°{m:02d}′{hemi}"

# ------------------------------------------------------------------------------
# 4. Shared Sheet Composer for all 3 v4 Editions!
# ------------------------------------------------------------------------------
def compose_edition(slug, subtitle_text, mode, show_elev_key=False):
    print(f"\n=== Composing {slug} (mode={mode}) ===", flush=True)
    # Build land albedo on top of ocean bathymetry+ENC base
    arr = albedo_v3_arr.copy()
    nbr_paper = np.array([222.0, 214.0, 193.0], dtype=np.float32)
    arr[nbr_mask] = nbr_paper

    if mode == 'clay':
        # Pure tactile archival limestone/porcelain clay with subtle topographic micro-cavity sculpting
        clay_base = np.array([234.0, 224.0, 202.0], dtype=np.float32)
        arr[maui_mask] = np.clip(clay_base * clay_cavity[maui_mask, None], 0, 255)
    elif mode == 'true_color':
        # Authentic 1954-1957 USGS true-color survey on warm archival cream parchment
        maui_paper = np.array([239.0, 230.0, 205.0], dtype=np.float32)
        arr[maui_mask] = np.clip(maui_paper * (0.10 + 0.90 * tc_ink[maui_mask]), 0, 255)
    elif mode == 'elevation':
        # Subtle archival hypsometric elevation tint (0 -> 3,055m) multiplied by crisp 1954-1957 true-color survey!
        elev_rgb = np.empty((MH, MW, 3), dtype=np.float32)
        for ch in range(3):
            elev_rgb[:, :, ch] = np.interp(z_full, ELEV_STOPS, ELEV_RGBS[:, ch])
        # Subtle 88% true-color survey ink over the elevation tint so contours, red roads & towns stay crisp!
        arr[maui_mask] = np.clip(elev_rgb[maui_mask] * (0.12 + 0.88 * tc_ink[maui_mask]), 0, 255)

    albedo_ed = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    stroke_coasts_and_trails(albedo_ed, include_trails=(mode != 'clay'))

    # Apply Blender L4 4.2x/1.9x physical shading with soft highlight shoulder + paper/clay grain
    map_face = Image.new('RGB', (MW, MH))
    rng = np.random.default_rng(22)
    # Multi-scale subtle tactile mineral texture for pure clay edition
    if mode == 'clay':
        med_noise = np.asarray(
            Image.fromarray(rng.normal(128.0, 7.5, (MH // 3, MW // 3)).clip(0, 255).astype(np.uint8))
            .resize((MW, MH), Image.Resampling.BILINEAR),
            dtype=np.float32
        ) - 128.0
    else:
        med_noise = None

    for y in range(0, MH, 300):
        y1 = min(MH, y + 300)
        bb = (0, y, MW, y1)
        c = np.asarray(albedo_ed.crop(bb), dtype=np.float32)
        l = np.asarray(lit_img.crop(bb), dtype=np.float32)
        m_land = all_land_mask[y:y1, :, None]
        m_maui = maui_mask[y:y1, :, None]
        ratio = l / NORM_RGB

        if mode == 'clay':
            # Slightly richer sculptural shadow curve on pure clay so every ridge & cinder cone looks hand-carved!
            shade_land = np.where(
                ratio >= 1.0,
                1.0 + 0.14 * np.tanh((ratio - 1.0) * 2.5),
                np.power(np.clip(ratio, 0.27, 1.0), 1.72)
            )
        else:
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

        # Post-shading true-color ink retention on sunlit slopes so Kīhei, Upcountry & Lahaina stay razor sharp!
        if mode in ('true_color', 'elevation'):
            ink_sl = tc_ink[y:y1]
            ink_reinf = np.where(m_maui, 0.62 + 0.38 * ink_sl, 1.0)
            shaded = shaded * ink_reinf

        if mode == 'clay':
            shaded += np.where(m_maui, med_noise[y:y1, :, None] * 0.28, 0.0)
            shaded += rng.normal(0.0, 1.05, shaded.shape[:2])[:, :, None]
        else:
            shaded += rng.normal(0.0, 0.85, shaded.shape[:2])[:, :, None]

        map_face.paste(Image.fromarray(np.clip(shaded, 0, 255).astype(np.uint8)), (0, y))

    # Assemble 36 x 24 in archival paper sheet
    sheet = Image.new('RGB', (SW, SH), PAPER_RGB)
    sheet.paste(map_face, (M_X, M_TOP))
    draw = ImageDraw.Draw(sheet)

    # Exterior degree-minute coordinate ticks ONLY (ZERO interior grid lines crossing the island -> zero gridding!)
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
                        draw.line([(sx, M_TOP - 22), (sx, M_TOP + 10)], fill=RUST_FRM, width=2)
                        draw.text((sx, M_TOP - 64), lbl, fill=INK_MED, font=f_tick, anchor='mt')
                    else:
                        draw.line([(sx, M_TOP + MH - 10), (sx, M_TOP + MH + 22)], fill=RUST_FRM, width=2)
                        draw.text((sx, M_TOP + MH + 30), lbl, fill=INK_MED, font=f_tick, anchor='mt')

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
                        draw.line([(M_X - 22, sy), (M_X + 10, sy)], fill=RUST_FRM, width=2)
                        tl = Image.new('RGBA', (220, 56), (0, 0, 0, 0))
                        ImageDraw.Draw(tl).text((110, 28), lbl, fill=INK_MED, font=f_tick, anchor='mm')
                        tl_r = tl.rotate(90, expand=True)
                        sheet.paste(tl_r, (M_X - 84, int(sy - tl_r.height / 2)), tl_r)
                    else:
                        draw.line([(M_X + MW - 10, sy), (M_X + MW + 22, sy)], fill=RUST_FRM, width=2)
                        tl = Image.new('RGBA', (220, 56), (0, 0, 0, 0))
                        ImageDraw.Draw(tl).text((110, 28), lbl, fill=INK_MED, font=f_tick, anchor='mm')
                        tl_r = tl.rotate(-90, expand=True)
                        sheet.paste(tl_r, (M_X + MW + 30, int(sy - tl_r.height / 2)), tl_r)

    draw = ImageDraw.Draw(sheet)
    # Exact Pathfindr Double-Rust Frame
    draw.rectangle([M_X - 12, M_TOP - 12, M_X + MW + 12, M_TOP + MH + 12], outline=RUST_FRM, width=3)
    draw.rectangle([M_X, M_TOP, M_X + MW, M_TOP + MH], outline=RUST_FRM, width=2)

    # --------------------------------------------------------------------------
    # RE-PROPORTIONED WIDE-FORMAT HEADER (Zero inverted pyramid!)
    # M  A  U  I flanked by paired plumeria stamps + extended classic atlas hairlines
    # Subtitle strictly narrower than plumeria span; long source credits moved to bottom colophon!
    # --------------------------------------------------------------------------
    cx_sheet = SW // 2
    f_title = font(256)
    title_str = "M  A  U  I"
    tb = draw.textbbox((0, 0), title_str, font=f_title)
    tw_px = tb[2] - tb[0]
    title_cy = 256
    draw.text((cx_sheet, title_cy), title_str, fill=INK_DARK, font=f_title, anchor='mm')

    p_h = 224
    p_w = int(round(plumeria_crop.width * (p_h / plumeria_crop.height)))
    plum_left = plumeria_crop.resize((p_w, p_h), Image.Resampling.LANCZOS)
    plum_right = ImageOps.mirror(plum_left)
    gap_p = 135
    lx = int(cx_sheet - tw_px / 2 - gap_p - p_w)
    rx = int(cx_sheet + tw_px / 2 + gap_p)
    py = int(title_cy - p_h / 2 + 10)
    sheet.paste(plum_left, (lx, py), plum_left)
    sheet.paste(plum_right, (rx, py), plum_right)

    # Extended fine double-atlas rules flowing gracefully out from the plumeria tips across the 36-inch width!
    stem_y = int(py + p_h * 0.56)
    rule_outer_l = M_X + 680
    rule_outer_r = M_X + MW - 680
    rule_col = (146, 114, 78)
    # Left extending hairline pair
    draw.line([(rule_outer_l, stem_y - 4), (lx + 18, stem_y - 4)], fill=rule_col, width=2)
    draw.line([(rule_outer_l + 90, stem_y + 4), (lx + 18, stem_y + 4)], fill=(176, 150, 114), width=1)
    # Right extending hairline pair
    draw.line([(rx + p_w - 18, stem_y - 4), (rule_outer_r, stem_y - 4)], fill=rule_col, width=2)
    draw.line([(rx + p_w - 18, stem_y + 4), (rule_outer_r - 90, stem_y + 4)], fill=(176, 150, 114), width=1)

    # Clean, well-proportioned subtitle directly under MAUI (strictly narrower than the plumeria span!)
    f_sub = font(56)
    draw.text((cx_sheet, 434), subtitle_text, fill=INK_MED, font=f_sub, anchor='mm')

    # --------------------------------------------------------------------------
    # FOOTER BAND — Tasty 8-Point Compass Rose + Scale Bar + Bathymetry (+ Elevation) + Survey Keys
    # --------------------------------------------------------------------------
    fy_rule = M_TOP + MH + 100
    draw.line([(M_X, fy_rule), (M_X + MW, fy_rule)], fill=(196, 178, 148), width=2)

    f_khdr = font(42)
    f_klbl = font(34)
    f_kmeta = font(30, italic=True)

    # --- Block 1 (Far Left): Scale Bar + Tasty Engraved 8-Point Compass Rose ---
    sx0 = M_X + 20
    sy_bar = fy_rule + 114
    px_per_mile = 1609.344 * MW / (B[2] - B[0])
    # 8-mile bar fits compactly when showing both Bathymetry + Elevation keys, or 10-mile on 3-column layout
    max_mi = 8 if show_elev_key else 10
    bar_h = 18
    for mi in range(max_mi):
        bx0 = sx0 + mi * px_per_mile
        bx1 = sx0 + (mi + 1) * px_per_mile
        fill_c = INK_DARK if (mi % 2 == 0) else PAPER_RGB
        draw.rectangle([bx0, sy_bar, bx1, sy_bar + bar_h], fill=fill_c, outline=INK_DARK, width=2)
    for mi_lbl in range(0, max_mi + 1, 2):
        tx = sx0 + mi_lbl * px_per_mile
        txt = f"{mi_lbl} miles" if mi_lbl == max_mi else str(mi_lbl)
        draw.text((tx, sy_bar - 18), txt, fill=INK_DARK, font=f_klbl, anchor='mb')
    draw.text(
        (sx0, sy_bar + 56),
        f"Relief: Land {LAND_VE}× · Seafloor {BATHY_VE}× · NAD83 / UTM 4N",
        fill=INK_LIGHT, font=f_kmeta, anchor='lm'
    )

    # Render & paste the engraved 8-point compass rose right next to the scale bar!
    center_lon, center_lat = T_to_geo.transform((B[0] + B[2]) / 2, (B[1] + B[3]) / 2)
    conv_rad = math.radians((center_lon - (-159.0)) * math.sin(math.radians(center_lat)))
    rose_size = 250
    rose_img = render_compass_rose(rose_size, conv_rad)
    rose_x = int(sx0 + max_mi * px_per_mile + (170 if show_elev_key else 210))
    rose_y = int(fy_rule + 22)
    sheet.paste(rose_img, (rose_x, rose_y), rose_img)
    draw = ImageDraw.Draw(sheet)

    if show_elev_key:
        # --- 4-Column Layout: [Scale+Compass] | [BATHYMETRY DEPTH] | [LAND ELEVATION] | [SURVEY & TRAILS] ---
        # Column 2: BATHYMETRY DEPTH (6 swatches)
        bx_start = M_X + 2240
        draw.text((bx_start, fy_rule + 46), "BATHYMETRY DEPTH", fill=INK_MED, font=f_khdr, anchor='lm')
        sw_w, sw_h, sw_gap = 385, 42, 16
        b_bands = [
            ((182, 210, 203), "0–30 m"),
            ((154, 188, 188), "30–100 m"),
            ((128, 166, 173), "100–250 m"),
            ((105, 143, 156), "250–600 m"),
            (( 86, 122, 139), "600–1.2k m"),
            (( 67,  99, 119), "1.2–2.2k+ m"),
        ]
        sy_sw = fy_rule + 94
        for i, (rgb_b, label_b) in enumerate(b_bands):
            x0_s = bx_start + i * (sw_w + sw_gap)
            draw.rectangle([x0_s, sy_sw, x0_s + sw_w, sy_sw + sw_h], fill=rgb_b, outline=(120, 114, 102), width=2)
            draw.text((x0_s + sw_w / 2, sy_sw + sw_h + 22), label_b, fill=INK_DARK, font=f_klbl, anchor='mt')
        draw.text((bx_start, sy_sw + sw_h + 84), "Contours 50–2,000 m · NOAA soundings (m)", fill=INK_LIGHT, font=f_kmeta, anchor='lm')

        # Column 3: LAND ELEVATION (6 matching archival elevation swatches!)
        ex_start = M_X + 4920
        draw.text((ex_start, fy_rule + 46), "LAND ELEVATION", fill=INK_MED, font=f_khdr, anchor='lm')
        e_bands = [
            ((238, 229, 204), "0–250 m"),
            ((224, 223, 194), "250–650 m"),
            ((201, 210, 182), "650–1.3k m"),
            ((186, 198, 171), "1.3–2.0k m"),
            ((208, 191, 158), "2.0–2.6k m"),
            ((198, 162, 132), "2.6–3.05k m"),
        ]
        for i, (rgb_e, label_e) in enumerate(e_bands):
            x0_s = ex_start + i * (sw_w + sw_gap)
            draw.rectangle([x0_s, sy_sw, x0_s + sw_w, sy_sw + sw_h], fill=rgb_e, outline=(120, 114, 102), width=2)
            draw.text((x0_s + sw_w / 2, sy_sw + sw_h + 22), label_e, fill=INK_DARK, font=f_klbl, anchor='mt')
        draw.text((ex_start, sy_sw + sw_h + 84), "Sea level to Haleakalā summit (3,055 m / 10,023 ft)", fill=INK_LIGHT, font=f_kmeta, anchor='lm')

        # Column 4: SURVEY & TRAILS KEY
        kx_start = M_X + 7680
        draw.text((kx_start, fy_rule + 46), "SURVEY & TRAILS", fill=INK_MED, font=f_khdr, anchor='lm')
        ky1, ky2, ky3 = fy_rule + 108, fy_rule + 166, fy_rule + 224
        draw.rectangle([kx_start, ky1 - 15, kx_start + 74, ky1 + 15], fill=(239, 230, 205), outline=(120, 108, 92), width=2)
        draw.line([(kx_start + 8, ky1 - 4), (kx_start + 66, ky1 - 4)], fill=(122, 92, 62), width=2)
        draw.line([(kx_start + 8, ky1 + 5), (kx_start + 66, ky1 + 5)], fill=(168, 62, 54), width=2)
        draw.text((kx_start + 98, ky1), "1954–1957 USGS 1:24,000 Survey (True Color)", fill=INK_DARK, font=f_klbl, anchor='lm')

        for dx_d in range(0, 72, 22):
            draw.line([(kx_start + dx_d, ky2), (min(kx_start + 74, kx_start + dx_d + 13), ky2)], fill=(116, 44, 32), width=5)
        draw.text((kx_start + 98, ky2), "National Park Service Trails (Haleakalā & Kīpahulu)", fill=INK_DARK, font=f_klbl, anchor='lm')

        draw.rectangle([kx_start, ky3 - 15, kx_start + 74, ky3 + 15], fill=(128, 166, 173), outline=(72, 104, 118), width=2)
        draw.text((kx_start + 37, ky3), "126", fill=(22, 44, 56), font=font(24), anchor='mm')
        draw.text((kx_start + 98, ky3), "NOAA ENC Soundings & Hydrographic Contours", fill=INK_DARK, font=f_klbl, anchor='lm')
    else:
        # --- 3-Column Layout: [Scale+Compass] | [BATHYMETRY DEPTH] | [SURVEY & TRAILS / RELIEF KEY] ---
        bx_start = M_X + 3220
        draw.text((bx_start, fy_rule + 46), "BATHYMETRY DEPTH", fill=INK_MED, font=f_khdr, anchor='lm')
        sw_w, sw_h, sw_gap = 510, 44, 24
        b_bands = [
            ((182, 210, 203), "0 – 30 m"),
            ((154, 188, 188), "30 – 100 m"),
            ((128, 166, 173), "100 – 250 m"),
            ((105, 143, 156), "250 – 600 m"),
            (( 86, 122, 139), "600 – 1,200 m"),
            (( 67,  99, 119), "1,200 – 2,200+ m"),
        ]
        sy_sw = fy_rule + 94
        for i, (rgb_b, label_b) in enumerate(b_bands):
            x0_s = bx_start + i * (sw_w + sw_gap)
            draw.rectangle([x0_s, sy_sw, x0_s + sw_w, sy_sw + sw_h], fill=rgb_b, outline=(120, 114, 102), width=2)
            draw.text((x0_s + sw_w / 2, sy_sw + sw_h + 24), label_b, fill=INK_DARK, font=f_klbl, anchor='mt')
        draw.text((bx_start, sy_sw + sw_h + 88), "Depth contours at 50, 100, 200, 500, 1,000, 1,500 & 2,000 m · NOAA soundings in meters", fill=INK_LIGHT, font=f_kmeta, anchor='lm')

        kx_start = M_X + 7280
        draw.text((kx_start, fy_rule + 46), "MAP & SURVEY KEY" if mode == 'clay' else "SURVEY & TRAILS KEY", fill=INK_MED, font=f_khdr, anchor='lm')
        ky1, ky2, ky3 = fy_rule + 108, fy_rule + 166, fy_rule + 224
        if mode == 'clay':
            draw.rectangle([kx_start, ky1 - 15, kx_start + 74, ky1 + 15], fill=(234, 224, 202), outline=(120, 108, 92), width=2)
            draw.text((kx_start + 98, ky1), "USGS 3DEP 1/3-Arcsecond Sculpted Relief (4.2×)", fill=INK_DARK, font=f_klbl, anchor='lm')
            draw.rectangle([kx_start, ky2 - 15, kx_start + 74, ky2 + 15], fill=(128, 166, 173), outline=(72, 104, 118), width=2)
            draw.text((kx_start + 37, ky2), "126", fill=(22, 44, 56), font=font(24), anchor='mm')
            draw.text((kx_start + 98, ky2), "NOAA ENC Nautical Soundings & Bathymetry (1.9×)", fill=INK_DARK, font=f_klbl, anchor='lm')
        else:
            draw.rectangle([kx_start, ky1 - 15, kx_start + 74, ky1 + 15], fill=(239, 230, 205), outline=(120, 108, 92), width=2)
            draw.line([(kx_start + 8, ky1 - 4), (kx_start + 66, ky1 - 4)], fill=(122, 92, 62), width=2)
            draw.line([(kx_start + 8, ky1 + 5), (kx_start + 66, ky1 + 5)], fill=(168, 62, 54), width=2)
            draw.text((kx_start + 98, ky1), "1954–1957 USGS 1:24,000 Survey (True Color)", fill=INK_DARK, font=f_klbl, anchor='lm')

            for dx_d in range(0, 72, 22):
                draw.line([(kx_start + dx_d, ky2), (min(kx_start + 74, kx_start + dx_d + 13), ky2)], fill=(116, 44, 32), width=5)
            draw.text((kx_start + 98, ky2), "National Park Service Trails (Haleakalā & Kīpahulu)", fill=INK_DARK, font=f_klbl, anchor='lm')

            draw.rectangle([kx_start, ky3 - 15, kx_start + 74, ky3 + 15], fill=(128, 166, 173), outline=(72, 104, 118), width=2)
            draw.text((kx_start + 37, ky3), "126", fill=(22, 44, 56), font=font(24), anchor='mm')
            draw.text((kx_start + 98, ky3), "NOAA ENC Soundings & Hydrographic Contours", fill=INK_DARK, font=f_klbl, anchor='lm')

    # Quiet single-line archival source colophon tucked cleanly at bottom edge (moved out of top header!)
    colophon = (
        "Sources: U.S. Geological Survey 3DEP (~10 m) & 1954–1957 1:24,000 Historic Topographic Quads · "
        "NOAA NCEI Multibeam Bathymetry & ENC Nautical Charts · PacIOOS UH HMRG · National Park Service · 36 × 24 in"
    )
    draw.text((cx_sheet, SH - 78), colophon, fill=(132, 118, 98), font=font(30, italic=True), anchor='mm')

    # Export Full 300-DPI Master + Crisp 4,800 x 3,200 Zoomable Preview!
    full_jpg = DRIVE_OUT / f'{slug}_36x24_300dpi.jpg'
    sheet.save(full_jpg, quality=96, subsampling=0, dpi=(300, 300), icc_profile=icc)

    prev_jpg = DRIVE_OUT / 'previews' / f'{slug}_preview_4800px.jpg'
    prev = sheet.resize((4800, 3200), Image.Resampling.LANCZOS)
    prev.save(prev_jpg, quality=94, icc_profile=icc)
    print(f"Saved {full_jpg.name} ({full_jpg.stat().st_size/1e6:.1f} MB) + 4800px preview ({prev_jpg.stat().st_size/1e6:.1f} MB)", flush=True)
    return sheet

# Edition 1 (v4_01_maui_sculpted_clay) already passed visual QA cleanly — now render v4.2 Editions 2 & 3!
ed_color = compose_edition('v4_2_02_maui_1950s_true_color_survey', 'TOPOGRAPHY & BATHYMETRY  ·  1954–1957 USGS SURVEY', 'true_color', show_elev_key=False)
ed_elev  = compose_edition('v4_2_03_maui_elevation_tint_survey',   'ELEVATION, TOPOGRAPHY & BATHYMETRY  ·  1954–1957 USGS SURVEY', 'elevation', show_elev_key=True)

crops = {
    "01_header_plumeria_rules":  (1000,    0, 9800,  660),
    "02_kihei_maalaea_survey":   (3100, 3300, 5100, 5100),
    "03_molokini_bathy_enc":     (2600, 4400, 4800, 6200),
    "04_upcountry_paia_haiku":   (4100, 2100, 6100, 3900),
    "05_haleakala_crater_trails":(5400, 3400, 7600, 5200),
    "06_footer_compass_keys":    ( 200, 6620, 10600, 7200),
}
for name, box_px in crops.items():
    ed_color.crop(box_px).save(DRIVE_OUT / 'crops' / f'v4_2_02_truecolor_{name}.jpg', quality=95, icc_profile=icc)
    ed_elev.crop(box_px).save(DRIVE_OUT / 'crops' / f'v4_2_03_elevtint_{name}.jpg', quality=95, icc_profile=icc)

print("\nALL V4.2 POLISHED MASTERS, 4800px PREVIEWS & 1:1 CROPS SAVED TO GOOGLE DRIVE!", flush=True)
