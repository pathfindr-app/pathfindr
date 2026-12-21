"""
Generate high-resolution (4096x2048) Pathfindr Archival Globe Earth textures
directly from C:\\Workhorse\\Projects\\Pathfindr\\data\\globe-countries-110m.json.

Outputs:
  - textures/earth_archival_albedo.png   : Archival teal ocean, sage-parchment land,
                                           sepia coastlines, gold latitude parallels
                                           (Equator, Tropics, Arctic/Antarctic Circles),
                                           radiant warm gold-ivory Hawaiian archipelago,
                                           and golden compass reticle at Haleakala, Maui.
  - textures/earth_archival_mask.png     : Soft-beveled land elevation & roughness mask.
  - textures/earth_archival_emissive.png : Dedicated emissive map (black everywhere except
                                           luminous golden-amber Hawaiian Islands + delicate
                                           golden compass aura & double reticle centered on
                                           Maui / Haleakala 20.7097 N, -156.2533 W).
"""

import json
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REPO_ROOT = Path(r"C:\Workhorse\Projects\Pathfindr")
TOPO_PATH = REPO_ROOT / "data" / "globe-countries-110m.json"
OUT_DIR = Path(__file__).resolve().parent / "textures"

W, H = 4096, 2048


def decode_topojson_arcs(topo):
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    decoded = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            lon = x * sx + tx
            lat = y * sy + ty
            pts.append((lon, lat))
        decoded.append(pts)
    return decoded


def ring_to_coords(arc_indices, decoded_arcs):
    coords = []
    for idx in arc_indices:
        if idx < 0:
            pts = list(reversed(decoded_arcs[~idx]))
        else:
            pts = decoded_arcs[idx]
        if coords and pts:
            coords.extend(pts[1:])
        else:
            coords.extend(pts)
    return coords


def lonlat_to_xy(lon, lat):
    u = (lon + 180.0) / 360.0
    v = (90.0 - lat) / 180.0
    return (u * W, v * H)


def split_antimeridian_ring(coords):
    """Unwrap longitudes continuously so antimeridian-crossing rings render cleanly across [-360, +360]."""
    if not coords:
        return []
    unwrapped = [coords[0]]
    for lon, lat in coords[1:]:
        prev_lon = unwrapped[-1][0]
        while lon - prev_lon > 180.0:
            lon -= 360.0
        while lon - prev_lon < -180.0:
            lon += 360.0
        unwrapped.append((lon, lat))

    lons = [p[0] for p in unwrapped]
    min_lon, max_lon = min(lons), max(lons)

    # Antarctica spans full 360 degrees: keep original vertex order (preserving Antarctic Peninsula!)
    # and close cleanly along South Pole (y = H) where the ring jumps across the antimeridian.
    if (max_lon - min_lon) > 300.0 and unwrapped[0][1] < -55.0:
        # Find the antimeridian jump in original coords
        jump_idx = None
        for i in range(1, len(coords)):
            if abs(coords[i][0] - coords[i - 1][0]) > 180.0:
                jump_idx = i
                break
        ordered = coords[jump_idx:] + coords[:jump_idx] if jump_idx is not None else list(coords)
        # Ensure left-to-right progression from -180 to +180
        if ordered[0][0] > ordered[-1][0]:
            ordered = list(reversed(ordered))
        poly = [(0.0, H), (0.0, lonlat_to_xy(*ordered[0])[1])]
        poly += [lonlat_to_xy(lon, lat) for lon, lat in ordered]
        poly += [(W, lonlat_to_xy(*ordered[-1])[1]), (W, H)]
        return [poly]

    # Normal or antimeridian-straddling polygon: draw shifted copies at -360, 0, +360 if needed
    polys = []
    shifts = [0.0]
    if min_lon < -180.0:
        shifts.append(360.0)
    if max_lon > 180.0:
        shifts.append(-360.0)
    for sh in shifts:
        polys.append([lonlat_to_xy(lon + sh, lat) for lon, lat in unwrapped])
    return polys


def build_textures():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with open(TOPO_PATH, "r", encoding="utf-8") as f:
        topo = json.load(f)

    decoded = decode_topojson_arcs(topo)
    geoms = topo["objects"]["countries"]["geometries"]

    # High-contrast land mask (white = land, black = ocean)
    land_mask_img = Image.new("L", (W, H), 0)
    draw_mask = ImageDraw.Draw(land_mask_img)

    # Also build Antarctica / high-latitude ice mask for subtle archival frost tint
    ice_mask_img = Image.new("L", (W, H), 0)
    draw_ice = ImageDraw.Draw(ice_mask_img)

    # Coastline ink layer
    coast_img = Image.new("L", (W, H), 0)
    draw_coast = ImageDraw.Draw(coast_img)

    for g in geoms:
        gtype = g["type"]
        name = g.get("properties", {}).get("name", "")
        is_ice = name in ("Antarctica", "Greenland")
        polygons = []
        if gtype == "Polygon":
            polygons = [g["arcs"]]
        elif gtype == "MultiPolygon":
            polygons = g["arcs"]

        for poly_arcs in polygons:
            # Exterior ring
            ext_coords = ring_to_coords(poly_arcs[0], decoded)
            for px_ring in split_antimeridian_ring(ext_coords):
                if len(px_ring) >= 3:
                    draw_mask.polygon(px_ring, fill=255)
                    if is_ice:
                        draw_ice.polygon(px_ring, fill=255)
                    draw_coast.line(px_ring + [px_ring[0]], fill=255, width=3)
            # Interior holes (lakes / enclaves)
            for hole_arc in poly_arcs[1:]:
                h_coords = ring_to_coords(hole_arc, decoded)
                for px_ring in split_antimeridian_ring(h_coords):
                    if len(px_ring) >= 3:
                        draw_mask.polygon(px_ring, fill=0)
                        draw_coast.line(px_ring + [px_ring[0]], fill=255, width=2)

    # =========================================================================
    # Crisp, distinctly shaped, slightly enlarged Hawaiian Islands archipelago
    # (110m Natural Earth drops smaller islands; crafted as crisp polygons
    # scaled ~2.1x around each island's true centroid for high-altitude mobile
    # legibility while keeping Maui / Haleakala centered on 20.7097 N, -156.2533 W!)
    # =========================================================================
    HALEAKALA_LON = -156.2533
    HALEAKALA_LAT = 20.7097

    def scale_archipelago_poly(pts_lonlat, clon, clat, island_scale=2.2, chain_spread=1.65):
        # Gently expand inter-island spacing around Maui/Haleakala anchor so every
        # island (Big Island, Maui, Molokai, Oahu, Kauai) has crisp ocean channel
        # separation and high-altitude mobile legibility while Haleakala stays 100% locked!
        new_clon = HALEAKALA_LON + (clon - HALEAKALA_LON) * chain_spread
        new_clat = HALEAKALA_LAT + (clat - HALEAKALA_LAT) * chain_spread
        return [
            lonlat_to_xy(new_clon + (lon - clon) * island_scale, new_clat + (lat - clat) * island_scale)
            for lon, lat in pts_lonlat
        ]

    # Authentic simplified island outlines in (lon, lat), scaled slightly around centroids
    hawaii_archipelago = [
        # 1. Hawai'i (Big Island) — distinctive volcanic diamond/triangle (Kohala -> Hilo -> Puna -> Ka Lae -> Kona)
        (
            "Hawaii_Big_Island",
            -155.52,
            19.58,
            1.95,
            [
                (-155.86, 20.26),  # Kohala N tip
                (-155.44, 20.06),  # Hamakua coast
                (-155.04, 19.76),  # Hilo Bay
                (-154.81, 19.52),  # Cape Kumukahi (Puna E)
                (-155.12, 19.26),  # Ka'u SE coast
                (-155.68, 18.91),  # Ka Lae (South Point)
                (-155.92, 19.24),  # South Kona
                (-156.06, 19.68),  # Kailua-Kona W bulge
                (-155.86, 19.98),  # Kohala W bay
            ],
        ),
        # 2. Maui — iconic figure-8 twin-volcano silhouette (West Maui + Haleakala East Maui!)
        (
            "Maui",
            -156.33,
            20.78,
            2.15,
            [
                (-156.69, 20.99),  # West Maui NW (Kapalua)
                (-156.48, 20.92),  # Kahului isthmus N
                (-156.26, 20.94),  # Paia / Haiku
                (-155.98, 20.76),  # Hana E tip
                (-156.14, 20.62),  # Kipahulu / Kaupo S
                (-156.42, 20.58),  # Makena / La Perouse
                (-156.49, 20.77),  # Maalaea Bay pinch
                (-156.66, 20.82),  # Lahaina SW
            ],
        ),
        # 3. Lana'i — crisp teardrop SW of Maui
        (
            "Lanai",
            -156.92,
            20.83,
            2.15,
            [
                (-157.03, 20.90),
                (-156.86, 20.92),
                (-156.81, 20.80),
                (-156.93, 20.73),
                (-157.04, 20.81),
            ],
        ),
        # 4. Moloka'i — elongated E-W bar NW of Maui
        (
            "Molokai",
            -157.02,
            21.14,
            2.15,
            [
                (-157.31, 21.16),
                (-157.10, 21.22),
                (-156.74, 21.17),
                (-156.73, 21.08),
                (-157.04, 21.08),
                (-157.30, 21.08),
            ],
        ),
        # 5. O'ahu — classic diamond-rhomboid (Ka'ena -> Kahuku -> Makapu'u -> Diamond Head -> Barber's Point)
        (
            "Oahu",
            -157.98,
            21.46,
            2.15,
            [
                (-158.28, 21.57),  # Ka'ena Pt W
                (-157.95, 21.71),  # Kahuku N
                (-157.65, 21.31),  # Makapu'u E
                (-157.81, 21.26),  # Diamond Head S
                (-158.12, 21.30),  # Kalaeloa SW
            ],
        ),
        # 6. Kaua'i — rounded volcanic garden isle
        (
            "Kauai",
            -159.52,
            22.06,
            2.15,
            [
                (-159.78, 22.08),
                (-159.58, 22.23),
                (-159.31, 22.14),
                (-159.35, 21.91),
                (-159.62, 21.88),
                (-159.78, 21.98),
            ],
        ),
        # 7. Ni'ihau — slender crescent WSW of Kaua'i
        (
            "Niihau",
            -160.16,
            21.90,
            2.10,
            [
                (-160.08, 22.01),
                (-160.04, 21.95),
                (-160.20, 21.79),
                (-160.25, 21.84),
            ],
        ),
    ]

    hawaii_mask_img = Image.new("L", (W, H), 0)
    draw_hi_mask = ImageDraw.Draw(hawaii_mask_img)
    hawaii_px_polys = []
    for _iname, clon, clat, sc, pts in hawaii_archipelago:
        px_poly = scale_archipelago_poly(pts, clon, clat, island_scale=sc * 1.08, chain_spread=1.72)
        hawaii_px_polys.append(px_poly)
        draw_mask.polygon(px_poly, fill=255)
        draw_hi_mask.polygon(px_poly, fill=255)
        draw_coast.line(px_poly + [px_poly[0]], fill=255, width=2)

    # Soft coastal bathymetry halo & beveled land relief mask
    land_np = np.asarray(land_mask_img, dtype=np.float32) / 255.0
    coast_blur_wide = np.asarray(land_mask_img.filter(ImageFilter.GaussianBlur(radius=22)), dtype=np.float32) / 255.0
    coast_blur_tight = np.asarray(land_mask_img.filter(ImageFilter.GaussianBlur(radius=5)), dtype=np.float32) / 255.0
    ice_np = np.asarray(ice_mask_img.filter(ImageFilter.GaussianBlur(radius=2)), dtype=np.float32) / 255.0
    coast_ink = np.asarray(coast_img.filter(ImageFilter.GaussianBlur(radius=1.2)), dtype=np.float32) / 255.0

    # Latitude gradient (warm parchment-sage at mid/low lat, cool slate-teal polar waters)
    yy = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    lat_deg = 90.0 - 180.0 * yy
    polar_factor = np.clip((np.abs(lat_deg) - 58.0) / 28.0, 0.0, 1.0)

    # Subtle antique organic grain (deterministic)
    rng = np.random.default_rng(42)
    coarse_noise = np.asarray(
        Image.fromarray((rng.random((H // 16, W // 16)) * 255).astype(np.uint8)).resize((W, H), Image.Resampling.BICUBIC),
        dtype=np.float32,
    ) / 255.0
    mid_noise = np.asarray(
        Image.fromarray((rng.random((H // 4, W // 4)) * 255).astype(np.uint8)).resize((W, H), Image.Resampling.BICUBIC),
        dtype=np.float32,
    ) / 255.0

    # Ocean colors: rich archival jewel-teal with luminous coastal shallows
    ocean_deep = np.array([22, 74, 92], dtype=np.float32)      # #164A5C
    ocean_shallow = np.array([42, 114, 128], dtype=np.float32) # #2A7280
    ocean_polar = np.array([17, 56, 73], dtype=np.float32)     # #113849

    shallow_mix = np.clip(coast_blur_wide * 1.45, 0.0, 1.0)[..., None]
    ocean_rgb = ocean_deep * (1.0 - shallow_mix) + ocean_shallow * shallow_mix
    ocean_rgb = ocean_rgb * (1.0 - 0.35 * polar_factor[..., None]) + ocean_polar * (0.35 * polar_factor[..., None])
    ocean_rgb += (coarse_noise[..., None] - 0.5) * 14.0

    # Continent colors: antique celadon-sage & warm ochre-parchment highlands
    land_sage = np.array([164, 184, 146], dtype=np.float32)    # #A4B892
    land_ochre = np.array([208, 184, 134], dtype=np.float32)   # #D0B886
    land_frost = np.array([218, 224, 214], dtype=np.float32)   # #DAE0D6

    ochre_w = np.clip((coarse_noise * 0.75 + mid_noise * 0.25 - 0.32) * 1.6, 0.0, 1.0)[..., None]
    land_rgb = land_sage * (1.0 - ochre_w) + land_ochre * ochre_w
    # Slight warm interior darkening near coasts for antique cartographic shading
    interior_shade = np.clip(coast_blur_wide, 0.0, 1.0)[..., None]
    land_rgb = land_rgb * (0.90 + 0.14 * interior_shade)
    # Apply subtle frost on Greenland/Antarctica
    land_rgb = land_rgb * (1.0 - 0.78 * ice_np[..., None]) + land_frost * (0.78 * ice_np[..., None])
    land_rgb += (mid_noise[..., None] - 0.5) * 10.0

    # Composite land over ocean
    albedo = ocean_rgb * (1.0 - land_np[..., None]) + land_rgb * land_np[..., None]

    # Fine antique sepia-ink coastlines
    ink_col = np.array([58, 52, 42], dtype=np.float32)
    ink_a = np.clip(coast_ink * 0.65, 0.0, 0.65)[..., None]
    albedo = albedo * (1.0 - ink_a) + ink_col * ink_a

    # =========================================================================
    # Radiant Warm Gold-Ivory Hawaiian Islands Highlight on Albedo
    # =========================================================================
    hi_np = np.asarray(hawaii_mask_img, dtype=np.float32) / 255.0
    hi_blur_soft = np.asarray(hawaii_mask_img.filter(ImageFilter.GaussianBlur(radius=14)), dtype=np.float32) / 255.0
    hi_blur_inner = np.asarray(hawaii_mask_img.filter(ImageFilter.GaussianBlur(radius=3)), dtype=np.float32) / 255.0

    # Warm golden coastal aura over turquoise Pacific around the archipelago
    hi_halo_col = np.array([248, 198, 96], dtype=np.float32)
    hi_halo_a = np.clip(hi_blur_soft * (1.0 - hi_np) * 0.62, 0.0, 0.62)[..., None]
    albedo = albedo * (1.0 - hi_halo_a) + hi_halo_col * hi_halo_a

    # Radiant warm gold-ivory islands on albedo so they pop in daylight
    hi_gold_core = np.array([255, 240, 186], dtype=np.float32)  # #FFF0BA luminous ivory-gold
    hi_gold_edge = np.array([246, 196, 86], dtype=np.float32)   # #F6C456 warm hammered gold rim
    hi_col = hi_gold_edge * (1.0 - hi_blur_inner[..., None]) + hi_gold_core * hi_blur_inner[..., None]
    albedo = albedo * (1.0 - hi_np[..., None]) + hi_col * hi_np[..., None]

    albedo_img = Image.fromarray(np.clip(albedo, 0, 255).astype(np.uint8), mode="RGB")
    draw_alb = ImageDraw.Draw(albedo_img, "RGBA")

    # Crisp antique bronze-gold coastline outline around each Hawaiian island (1px so small islands glow bright!)
    for px_poly in hawaii_px_polys:
        draw_alb.line(px_poly + [px_poly[0]], fill=(146, 98, 30, 175), width=1)

    # Antique engraved gold cartographic graticule (every 30 degrees)
    for lon in range(-180, 180, 30):
        x, _ = lonlat_to_xy(lon, 0)
        draw_alb.line([(x, 0), (x, H)], fill=(214, 186, 120, 48), width=2)
    for lat in (-60, -30, 30, 60):
        _, y = lonlat_to_xy(0, lat)
        draw_alb.line([(0, y), (W, y)], fill=(214, 186, 120, 48), width=2)

    # Special Astronomical Parallels!
    # 1. Equator (0 deg) — crisp antique gold solid hairline
    _, y_eq = lonlat_to_xy(0, 0.0)
    draw_alb.line([(0, y_eq), (W, y_eq)], fill=(238, 206, 126, 155), width=4)

    # 2. Tropic of Capricorn (-23.439 deg) — warm luminous gold dashed (subsolar latitude at Dec Solstice!)
    # 3. Tropic of Cancer (+23.439 deg) — soft brass dashed
    # 4. Arctic Circle (+66.561 deg) — cool silver-gold dashed (polar night boundary!)
    # 5. Antarctic Circle (-66.561 deg) — soft gold dashed
    special_parallels = [
        (-23.439, (250, 214, 118, 210), 5, 28, 16),  # Tropic of Capricorn
        (23.439, (218, 192, 128, 115), 3, 24, 18),   # Tropic of Cancer
        (66.561, (226, 232, 238, 195), 4, 22, 16),   # Arctic Circle
        (-66.561, (242, 212, 138, 145), 3, 22, 16),  # Antarctic Circle
    ]
    for lat, col, width, dash, gap in special_parallels:
        _, y = lonlat_to_xy(0, lat)
        x = 0
        while x < W:
            draw_alb.line([(x, y), (min(x + dash, W), y)], fill=col, width=width)
            x += dash + gap

    # Delicate golden double reticle & compass aura centered on Haleakala, Maui (20.7097 N, -156.2533 W)
    hx, hy = lonlat_to_xy(HALEAKALA_LON, HALEAKALA_LAT)
    # Outer & inner delicate compass rings (clear of Maui's silhouette so all islands read crisply!)
    draw_alb.ellipse((hx - 54, hy - 54, hx + 54, hy + 54), outline=(255, 222, 126, 185), width=2)
    draw_alb.ellipse((hx - 28, hy - 28, hx + 28, hy + 28), outline=(255, 236, 160, 235), width=3)
    # 4 crisp compass crosshair ticks (N/S/E/W)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        draw_alb.line([(hx + dx * 34, hy + dy * 34), (hx + dx * 68, hy + dy * 68)], fill=(255, 232, 148, 215), width=2)
    draw_alb.ellipse((hx - 5, hy - 5, hx + 5, hy + 5), fill=(255, 248, 210, 255))

    albedo_path = OUT_DIR / "earth_archival_albedo.png"
    albedo_img.save(albedo_path, optimize=True)

    # =========================================================================
    # 3rd Map: Dedicated Emissive Map (textures/earth_archival_emissive.png)
    # Pure black everywhere EXCEPT warm luminous golden-amber Hawaiian Islands
    # + soft golden halo + delicate golden compass aura & double reticle on Maui!
    # =========================================================================
    emissive = np.zeros((H, W, 3), dtype=np.float32)

    # Soft wide golden ocean aura surrounding the Hawaiian chain (drives subtle Bloom!)
    hi_blur_wide = np.asarray(hawaii_mask_img.filter(ImageFilter.GaussianBlur(radius=24)), dtype=np.float32) / 255.0
    hi_blur_med = np.asarray(hawaii_mask_img.filter(ImageFilter.GaussianBlur(radius=9)), dtype=np.float32) / 255.0
    hi_blur_core = np.asarray(hawaii_mask_img.filter(ImageFilter.GaussianBlur(radius=2)), dtype=np.float32) / 255.0

    # Deep amber outer bloom halo + rich warm gold mid-glow + bright golden-ivory island cores
    col_amber_outer = np.array([235, 136, 38], dtype=np.float32)   # #EB8826
    col_gold_mid = np.array([255, 196, 76], dtype=np.float32)      # #FFC44C
    col_ivory_core = np.array([255, 236, 162], dtype=np.float32)   # #FFECA2

    emissive += col_amber_outer * np.clip(hi_blur_wide * 0.72, 0.0, 0.72)[..., None]
    emissive += col_gold_mid * np.clip(hi_blur_med * 0.65, 0.0, 0.65)[..., None]
    # Crisp luminous island silhouettes on top
    island_glow = col_gold_mid * 0.35 + col_ivory_core * 0.65
    emissive = emissive * (1.0 - hi_np[..., None] * 0.45) + island_glow * (hi_np[..., None] * 0.98 + hi_blur_core[..., None] * 0.12)

    # Soft radial golden compass aura centered on Haleakala, Maui (hx, hy)
    yy_px, xx_px = np.ogrid[:H, :W]
    dist_maui = np.sqrt((xx_px - hx) ** 2 + (yy_px - hy) ** 2).astype(np.float32)
    maui_aura = np.exp(-((dist_maui / 48.0) ** 2)) * 0.58 + np.exp(-((dist_maui / 18.0) ** 2)) * 0.55
    emissive += np.array([255, 206, 98], dtype=np.float32) * maui_aura[..., None]

    emissive_img = Image.fromarray(np.clip(emissive, 0, 255).astype(np.uint8), mode="RGB")
    draw_em = ImageDraw.Draw(emissive_img, "RGBA")

    # Delicate luminous golden double reticle & compass ticks centered on Maui / Haleakala
    draw_em.ellipse((hx - 54, hy - 54, hx + 54, hy + 54), outline=(255, 208, 96, 210), width=3)
    draw_em.ellipse((hx - 28, hy - 28, hx + 28, hy + 28), outline=(255, 234, 144, 248), width=3)
    # 4 cardinal compass crosshair rays + 4 minor diagonal ticks
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        draw_em.line([(hx + dx * 34, hy + dy * 34), (hx + dx * 70, hy + dy * 70)], fill=(255, 224, 128, 235), width=3)
    for ang_deg in (45, 135, 225, 315):
        ar = math.radians(ang_deg)
        ca, sa = math.cos(ar), math.sin(ar)
        draw_em.line([(hx + ca * 48, hy + sa * 48), (hx + ca * 62, hy + sa * 62)], fill=(255, 200, 92, 180), width=2)
    # Bright Haleakala beacon core right at exact (hx, hy)
    draw_em.ellipse((hx - 6, hy - 6, hx + 6, hy + 6), fill=(255, 250, 218, 255))

    emissive_path = OUT_DIR / "earth_archival_emissive.png"
    emissive_img.save(emissive_path, optimize=True)

    # Save soft-beveled land elevation & roughness mask (0 = ocean, 255 = raised continent)
    mask_bevel = np.clip(land_np * 0.72 + coast_blur_tight * 0.28, 0.0, 1.0)
    mask_img = Image.fromarray((mask_bevel * 255).astype(np.uint8), mode="L")
    mask_path = OUT_DIR / "earth_archival_mask.png"
    mask_img.save(mask_path, optimize=True)

    # Diagnostic crop of Hawaii (albedo left, emissive right) for fast visual QA
    cx_i, cy_i = int(round(hx)), int(round(hy))
    box = (max(0, cx_i - 140), max(0, cy_i - 100), min(W, cx_i + 140), min(H, cy_i + 100))
    crop_alb = albedo_img.crop(box)
    crop_em = emissive_img.crop(box)
    qa_img = Image.new("RGB", (crop_alb.width * 2 + 8, crop_alb.height), (20, 20, 24))
    qa_img.paste(crop_alb, (0, 0))
    qa_img.paste(crop_em, (crop_alb.width + 8, 0))
    qa_path = OUT_DIR / "hawaii_texture_qa.png"
    qa_img.save(qa_path)

    print(
        f"Generated:\n"
        f"  {albedo_path}\n"
        f"  {mask_path}\n"
        f"  {emissive_path}\n"
        f"  {qa_path}\n"
        f"Haleakala Maui pixel center: ({hx:.2f}, {hy:.2f}) | UV: ({hx/W:.5f}, {1.0 - hy/H:.5f})"
    )


if __name__ == "__main__":
    build_textures()
