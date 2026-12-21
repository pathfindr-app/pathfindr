#!/usr/bin/env python3
"""
Pathfindr — 8-Theme 360° Looping Gold-Foil Tarot Turntable Renderer (v3)
========================================================================
Generates authentic June 21, 2001 · 21:00 HST · Maui, Hawaiʻi (Summer Solstice 2001)
5×7" Tarot Front (Sky Plate) & Back (4×4 Arcane Magic Square with Cancer vector
constellation sanctum — zero text/symbol in center, zero 1991/Winchester PII) and
renders 8 seamless 360° spinning metallic-foil turntable MP4 videos using
Blender 4.2.3 LTS Cycles OptiX GPU + FFmpeg H.264.

Outputs (in `prints/assets/mockups/`):
  - tarot-foil-asa_smith_1850-v3.mp4
  - tarot-foil-ahsoka_holo-v3.mp4
  - tarot-foil-gilded_obsidian-v3.mp4
  - tarot-foil-rose_amethyst-v3.mp4
  - tarot-foil-dune_tarot-v3.mp4
  - tarot-foil-celestial_emerald-v3.mp4
  - tarot-foil-celestial_sky-v3.mp4
  - tarot-foil-archival_sun-v3.mp4

Usage:
  & 'C:\\Program Files\\Blender Foundation\\Blender 4.2\\blender.exe' --background --python-exit-code 1 --python scripts/render_tarot_turntables_v3.py
  Optional args after `--`:
    --art-only                 Generate 2001 ephemeris JSON + 1500x2100 artwork/masks only
    --themes id1,id2           Render only specific theme IDs (comma-separated)
    --samples 20               Override Cycles OptiX samples (default: 22)
    --res 720                  Override square resolution (default: 720)
"""
import json
import math
import os
import shutil
import struct
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
OUT_DIR = os.path.join(ROOT, "prints", "assets", "mockups")
HEAVENS_DATA = os.path.join(ROOT, "heavens", "data")
VECTORS_JSON = os.path.join(ROOT, "prints", "data", "zodiac-sanctum-vectors.json")
GARAMOND_TTF = os.path.join(ROOT, "prints", "assets", "fonts", "EBGaramond.ttf")
GARAMOND_ITALIC_TTF = os.path.join(ROOT, "prints", "assets", "fonts", "EBGaramond-Italic.ttf")
SEGUISYM_TTF = r"C:\Windows\Fonts\seguisym.ttf"

SCRATCH_ROOT = r"C:\Users\18082\.gemini\antigravity\brain\9867cba4-675b-4193-8a1c-39240a6144cd\scratch\tarot_turntables_v3"
ART_DIR = os.path.join(SCRATCH_ROOT, "art")
FRAMES_DIR = os.path.join(SCRATCH_ROOT, "frames")
QA_DIR = os.path.join(SCRATCH_ROOT, "qa")
EPHEM_JSON = os.path.join(SCRATCH_ROOT, "maui_2001_solstice_ephemeris.json")

FFMPEG_CANDIDATES = [
    r"C:\Program Files (x86)\RemotePC\ffmpeg.exe",
    "ffmpeg",
]

# Exact QPMN 5×7" Tarot physical dimensions in meters
CARD_W = 0.1270       # 127.0 mm (5.00 in)
CARD_H = 0.1778       # 177.8 mm (7.00 in)
CARD_T = 0.00068      # 0.68 mm (beveled 400gsm rigid stock with clear gilded edge glint)
CORNER_R = 0.0030     # 3.0 mm rounded tarot corners

# Exact 8 Storefront Themes matching prompt & catalog-ssot.js
THEMES = [
    {
        "id": "asa_smith_1850",
        "paper": "#181715",
        "foil_hi": "#f4d27e",
        "foil_mid": "#d6b25e",
        "edge_gold": "#eab952",
        "backdrop": "#0c0b09",
        "table": "#151310",
        "is_light": False,
        "key_tint": (1.0, 0.90, 0.72),
    },
    {
        "id": "ahsoka_holo",
        "paper": "#0c1d30",
        "foil_hi": "#e9f4ff",
        "foil_mid": "#8fc7f8",
        "edge_gold": "#b6dcff",
        "backdrop": "#050d18",
        "table": "#091524",
        "is_light": False,
        "key_tint": (0.86, 0.94, 1.0),
    },
    {
        "id": "gilded_obsidian",
        "paper": "#101014",
        "foil_hi": "#fae08c",
        "foil_mid": "#d6ae4b",
        "edge_gold": "#f5cb5c",
        "backdrop": "#07070a",
        "table": "#101015",
        "is_light": False,
        "key_tint": (1.0, 0.90, 0.70),
    },
    {
        "id": "rose_amethyst",
        "paper": "#2a1822",
        "foil_hi": "#f8d4dc",
        "foil_mid": "#dca0b2",
        "edge_gold": "#ebbac7",
        "backdrop": "#12090e",
        "table": "#1d1017",
        "is_light": False,
        "key_tint": (1.0, 0.90, 0.92),
    },
    {
        "id": "dune_tarot",
        "paper": "#24170c",
        "foil_hi": "#f7d898",
        "foil_mid": "#d8ab5c",
        "edge_gold": "#e2ae55",
        "backdrop": "#100a05",
        "table": "#1b1108",
        "is_light": False,
        "key_tint": (1.0, 0.87, 0.66),
    },
    {
        "id": "celestial_emerald",
        "paper": "#112820",
        "foil_hi": "#f2dca0",
        "foil_mid": "#caa85c",
        "edge_gold": "#dfbe6f",
        "backdrop": "#07120e",
        "table": "#0d1f18",
        "is_light": False,
        "key_tint": (1.0, 0.93, 0.78),
    },
    {
        "id": "celestial_sky",
        "paper": "#142e44",
        "foil_hi": "#f0e4c8",
        "foil_mid": "#c8b48c",
        "edge_gold": "#e0cea2",
        "backdrop": "#07131e",
        "table": "#0d2030",
        "is_light": False,
        "key_tint": (0.96, 0.94, 0.88),
    },
    {
        "id": "archival_sun",
        "paper": "#eadcb2",
        "foil_hi": "#2a1d0c",
        "foil_mid": "#8a5b18",
        "edge_gold": "#cfa03b",
        "backdrop": "#19150f",
        "table": "#251f16",
        "is_light": True,
        "key_tint": (1.0, 0.93, 0.80),
    },
]


def hex_to_rgb255(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def srgb_to_linear(c):
    c = c / 255.0
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(h, alpha=1.0):
    r, g, b = hex_to_rgb255(h)
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def find_ffmpeg():
    for cand in FFMPEG_CANDIDATES:
        if os.path.isfile(cand):
            return cand
        found = shutil.which(cand)
        if found:
            return found
    raise RuntimeError("ffmpeg executable not found! Checked: " + ", ".join(FFMPEG_CANDIDATES))


def ensure_ephemeris_json():
    """Calls Pathfindr's exact JS ephemeris & astrology engine for June 21, 2001 21:00 HST Maui."""
    os.makedirs(SCRATCH_ROOT, exist_ok=True)
    node_code = r"""
import fs from 'fs';
import { computeSkyState } from './heavens/src/ephemeris/ephemeris.js';
import { computeBirthChart } from './heavens/src/ephemeris/astrology.js';
import { buildUnifiedMerchModel, formatLstLabel } from './prints/merch-engine.js';

const params = {
  dateStr: '2001-06-21',
  timeStr: '21:00:00',
  tzOffsetStr: '-10:00',
  latDeg: 20 + 48/60,
  lonDeg: -(156 + 20/60),
};
const sky = computeSkyState(params);
const chart = computeBirthChart({ ...params, timeUnknown: false });
const lstDeg = sky.timeState.lstDeg;
const model = buildUnifiedMerchModel({
  birthChart: chart,
  skyState: { ...sky, lstDeg, tzLabel: 'HST' },
  skyMode: 'birth',
  dateStr: '2001-06-21',
  timeStr: '21:00',
  useExactTime: true,
  timeUnknown: false,
  location: { label: 'Maui, Hawaiʻi', titleLocation: 'Maui', latDeg: params.latDeg, lonDeg: params.lonDeg, tzLabel: 'HST' },
});

const out = {
  demoTitle: 'THE CELESTIAL SKY OVER MAUI',
  dateTimeLine: 'JUNE 21, 2001  ·  21:00 HST',
  coordsLine: '20° 48′ N  ·  156° 20′ W',
  lstLine: formatLstLabel(lstDeg),
  lstDeg,
  sunSign: model.sunSign,
  moonSign: model.moonSign,
  risingSign: model.risingSign,
  romanEpoch: model.romanEpoch,
  elementTally: model.elementTally,
  cells: model.cells,
  skyMatrix: Array.from(sky.skyMatrix),
  greatCircles: {
    ecliptic: sky.greatCircles?.ecliptic || [],
    equator: sky.greatCircles?.equator || [],
    meridian: sky.greatCircles?.meridian || [],
  },
  graticule: {
    raLines: sky.graticule?.raLines || [],
    decCircles: sky.graticule?.decCircles || [],
  },
  planetsAbove: (sky.planets || [])
    .filter((p) => p.altDeg > -0.5)
    .map((p) => ({ name: p.name, u: p.u, v: p.v, altDeg: p.altDeg, mag: p.mag })),
  polaris: sky.specialPoints?.polaris || null,
};
fs.writeFileSync(process.argv[1], JSON.stringify(out, null, 2), 'utf8');
console.log('[Node] Wrote exact 2001 Maui ephemeris JSON:', process.argv[1]);
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", node_code, EPHEM_JSON],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    print(proc.stdout.strip())


# =============================================================================
# 2D COPPERPLATE ARTWORK GENERATOR (runs under system Python with PIL + numpy)
# =============================================================================

def generate_2001_card_artwork_pil():
    """
    Renders 2× supersampled (3000x4200 -> 1500x2100) authentic 2001-06-21 21:00 HST Maui
    Tarot Front & Back engraved foil masks + themed color plates for all 8 storefront themes.
    """
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont

    os.makedirs(ART_DIR, exist_ok=True)
    with open(EPHEM_JSON, "r", encoding="utf-8") as f:
        ephem = json.load(f)
    with open(VECTORS_JSON, "r", encoding="utf-8") as f:
        vectors_data = json.load(f)
    with open(os.path.join(HEAVENS_DATA, "sky_meta.json"), "r", encoding="utf-8") as f:
        sky_meta = json.load(f)

    # Column-major 3x3 sky matrix (J2000 -> ENU)
    m_flat = ephem["skyMatrix"]
    # Column-major: col0 = m[0:3], col1 = m[3:6], col2 = m[6:9]
    M = np.array(
        [
            [m_flat[0], m_flat[3], m_flat[6]],
            [m_flat[1], m_flat[4], m_flat[7]],
            [m_flat[2], m_flat[5], m_flat[8]],
        ],
        dtype=np.float64,
    )

    def project_j2000(vec_xyz):
        enu = M @ np.asarray(vec_xyz, dtype=np.float64)
        if enu[2] <= -0.02:
            return None
        denom = 1.0 + enu[2]
        u = -enu[0] / denom
        v = enu[1] / denom
        if u * u + v * v > 1.005:
            return None
        return (u, v)

    # 2x supersampled canvas (3000 x 4200 -> Lanczos down to 1500 x 2100)
    W, H = 3000, 4200

    def font_g(size, italic=False):
        path = GARAMOND_ITALIC_TTF if italic and os.path.exists(GARAMOND_ITALIC_TTF) else GARAMOND_TTF
        return ImageFont.truetype(path, int(round(size)))

    def font_sym(size):
        return ImageFont.truetype(SEGUISYM_TTF, int(round(size)))

    def draw_diamond(draw, cx, cy, r, fill):
        pts = [(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)]
        draw.polygon(pts, fill=fill)

    def draw_4star(draw, cx, cy, r_out, r_in, fill):
        pts = []
        for i in range(8):
            ang = i * math.pi / 4.0 - math.pi / 2.0
            r = r_out if i % 2 == 0 else r_in
            pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
        draw.polygon(pts, fill=fill)

    def draw_6star(draw, cx, cy, r_out, r_in, fill):
        pts = []
        for i in range(12):
            ang = i * math.pi / 6.0 - math.pi / 2.0
            r = r_out if i % 2 == 0 else r_in
            pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
        draw.polygon(pts, fill=fill)

    def draw_rounded_frame(draw, x0, y0, x1, y1, rad, width, color):
        draw.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=color, width=width)

    def draw_tracked_text(draw, cx, cy, text, fnt, fill, tracking=0.0):
        if tracking <= 0.1:
            draw.text((cx, cy), text, font=fnt, fill=fill, anchor="mm")
            return
        widths = [draw.textlength(ch, font=fnt) for ch in text]
        total_w = sum(widths) + tracking * max(0, len(text) - 1)
        x = cx - total_w / 2.0
        for ch, cw in zip(text, widths):
            draw.text((x + cw / 2.0, cy), ch, font=fnt, fill=fill, anchor="mm")
            x += cw + tracking

    def draw_ascendant_glyph(draw, cx, cy, sz, fill):
        """Engraved rising-sun-over-horizon glyph (matching tarot-blender-duo-v2.jpg!)."""
        w = int(round(sz * 0.085))
        # Horizon line
        draw.line([(cx - sz * 0.52, cy + sz * 0.22), (cx + sz * 0.52, cy + sz * 0.22)], fill=fill, width=w)
        # Rising semi-circle sun dome
        r = sz * 0.28
        draw.arc([cx - r, cy + sz * 0.22 - r, cx + r, cy + sz * 0.22 + r], start=180, end=360, fill=fill, width=w)
        # 5 radial rays above the rising sun
        for deg in (-62, -32, 0, 32, 62):
            rad = math.radians(deg - 90)
            r0 = r + sz * 0.07
            r1 = r + sz * 0.24
            draw.line(
                [
                    (cx + math.cos(rad) * r0, cy + sz * 0.22 + math.sin(rad) * r0),
                    (cx + math.cos(rad) * r1, cy + sz * 0.22 + math.sin(rad) * r1),
                ],
                fill=fill,
                width=max(2, int(round(w * 0.85))),
            )

    # =========================================================================
    # A. FRONT PLATE MASTER MASK (1500x2100 after 2x Lanczos)
    #    Two channels:
    #      front_ink  (0..255) = full artwork intensity (copperplate engraving)
    #      front_gold (0..255) = burnished gold accent channel (for archival_sun metallic rim/stars)
    # =========================================================================
    front_ink = Image.new("L", (W, H), 0)
    front_gold = Image.new("L", (W, H), 0)
    d_fi = ImageDraw.Draw(front_ink)
    d_fg = ImageDraw.Draw(front_gold)

    # Double engraved outer border matching tarot-blender-hero-v2.jpg
    draw_rounded_frame(d_fi, 84, 84, W - 84, H - 84, 58, 7, 235)
    draw_rounded_frame(d_fi, 114, 114, W - 114, H - 114, 42, 4, 155)
    draw_rounded_frame(d_fg, 84, 84, W - 84, H - 84, 58, 7, 255)
    draw_rounded_frame(d_fg, 114, 114, W - 114, H - 114, 42, 4, 190)

    # Corner diamonds inside inner border
    for dx, dy in [(152, 152), (W - 152, 152), (152, H - 152), (W - 152, H - 152)]:
        draw_diamond(d_fi, dx, dy, 17, 245)
        draw_diamond(d_fg, dx, dy, 17, 255)

    # Top Crown: THE CELESTIAL SKY OVER MAUI + hairline divider & 4-point star
    draw_tracked_text(d_fi, W // 2, 290, ephem["demoTitle"], font_g(92), 252, tracking=9.0)
    d_fi.line([(640, 384), (W // 2 - 42, 384)], fill=175, width=4)
    d_fi.line([(W // 2 + 42, 384), (W - 640, 384)], fill=175, width=4)
    draw_4star(d_fi, W // 2, 384, 24, 8, 252)
    draw_4star(d_fg, W // 2, 384, 24, 8, 255)

    # Monumental Circular Sky Globe
    disc_cx = W // 2
    disc_cy = 1895
    disc_r = 1230  # generous 82% of card width, matching tarot-blender-hero-v2.jpg!

    def uv_to_px(u, v):
        return (disc_cx + u * disc_r, disc_cy - v * disc_r)

    # Create circular clipped sky layer
    sky_layer = Image.new("L", (W, H), 0)
    sky_gold = Image.new("L", (W, H), 0)
    ds = ImageDraw.Draw(sky_layer)
    dsg = ImageDraw.Draw(sky_gold)

    # 1. Subtle Graticule (RA lines + Dec circles) from exact 2001 Maui ephemeris
    def draw_polyline_pts(draw, pts, fill, width, dashed=False):
        if not pts or len(pts) < 2:
            return
        pix = []
        for p in pts:
            if isinstance(p, dict):
                u, v = p.get("u"), p.get("v")
            else:
                u, v = p[0], p[1]
            if u is None or v is None:
                continue
            pix.append(uv_to_px(u, v))
        if len(pix) < 2:
            return
        for i in range(len(pix) - 1):
            p0, p1 = pix[i], pix[i + 1]
            if math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > disc_r * 0.25:
                continue
            if dashed and (i % 2 == 1):
                continue
            draw.line([p0, p1], fill=fill, width=width)

    for line_pts in ephem["graticule"].get("raLines", []):
        if isinstance(line_pts, dict):
            line_pts = line_pts.get("points") or line_pts.get("pts") or []
        draw_polyline_pts(ds, line_pts, 68, 2)
    for dec_pts in ephem["graticule"].get("decCircles", []):
        if isinstance(dec_pts, dict):
            dec_pts = dec_pts.get("points") or dec_pts.get("pts") or []
        draw_polyline_pts(ds, dec_pts, 68, 2)

    # 2. Great Circles (Celestial Equator, Dashed Ecliptic, Meridian)
    def unwrap_circle(obj):
        if isinstance(obj, list):
            if obj and isinstance(obj[0], list) and obj[0] and isinstance(obj[0][0], (list, dict)):
                return obj
            return [obj]
        if isinstance(obj, dict):
            pts = obj.get("points") or obj.get("segments") or []
            return unwrap_circle(pts)
        return []

    for seg in unwrap_circle(ephem["greatCircles"].get("meridian", [])):
        draw_polyline_pts(ds, seg, 95, 3, dashed=True)
    for seg in unwrap_circle(ephem["greatCircles"].get("equator", [])):
        draw_polyline_pts(ds, seg, 130, 4, dashed=False)
    for seg in unwrap_circle(ephem["greatCircles"].get("ecliptic", [])):
        draw_polyline_pts(ds, seg, 175, 5, dashed=True)
        draw_polyline_pts(dsg, seg, 180, 4, dashed=True)

    # 3. Milky Way Stardust Stippling (from real heavens/data/milkyway.bin!)
    mw_path = os.path.join(HEAVENS_DATA, "milkyway.bin")
    with open(mw_path, "rb") as f:
        mw_buf = f.read()
    mw_count = struct.unpack_from("<I", mw_buf, 6)[0]
    mw_raw = np.frombuffer(mw_buf, dtype=np.dtype([("x", "<i2"), ("y", "<i2"), ("z", "<i2"), ("s", "u1"), ("a", "u1")]), offset=16, count=mw_count)
    mw_xyz = np.stack([mw_raw["x"], mw_raw["y"], mw_raw["z"]], axis=1).astype(np.float64)
    mw_norms = np.linalg.norm(mw_xyz, axis=1, keepdims=True)
    mw_norms[mw_norms < 1e-9] = 1.0
    mw_xyz /= mw_norms
    mw_enu = mw_xyz @ M.T
    vis_mw = mw_enu[:, 2] > 0.01
    mw_enu_v = mw_enu[vis_mw]
    mw_alpha_v = mw_raw["a"][vis_mw]
    mw_size_v = mw_raw["s"][vis_mw]
    denom_mw = 1.0 + mw_enu_v[:, 2]
    mw_u = -mw_enu_v[:, 0] / denom_mw
    mw_v = mw_enu_v[:, 1] / denom_mw
    for idx in range(0, len(mw_u), 2):
        u, v = mw_u[idx], mw_v[idx]
        if u * u + v * v > 0.99:
            continue
        a = int(min(105, 22 + (mw_alpha_v[idx] / 255.0) * 78))
        px, py = uv_to_px(u, v)
        rad = 1.6 + (mw_size_v[idx] / 255.0) * 2.2
        ds.ellipse([px - rad, py - rad, px + rad, py + rad], fill=a)

    # 4. Veiled Engraved Urania Constellation Figures (from real heavens/data/constellations.bin!)
    con_path = os.path.join(HEAVENS_DATA, "constellations.bin")
    with open(con_path, "rb") as f:
        con_buf = f.read()
    stroke_count, vert_count = struct.unpack_from("<II", con_buf, 6)
    strokes_dt = np.dtype([("con", "<u2"), ("wc", "u1"), ("fl", "u1"), ("off", "<u4")])
    strokes_arr = np.frombuffer(con_buf, dtype=strokes_dt, offset=16, count=stroke_count)
    verts_off = 16 + stroke_count * 8
    verts_raw = np.frombuffer(con_buf, dtype="<i2", offset=verts_off, count=vert_count * 3).reshape(-1, 3).astype(np.float64)
    v_norms = np.linalg.norm(verts_raw, axis=1, keepdims=True)
    v_norms[v_norms < 1e-9] = 1.0
    verts_raw /= v_norms
    verts_enu = verts_raw @ M.T

    # Draw veiled Urania copperplate engraving lines cleanly
    offs = strokes_arr["off"]
    wcs = strokes_arr["wc"]
    for si in range(stroke_count):
        v0 = int(offs[si])
        v1 = int(offs[si + 1]) if si + 1 < stroke_count else vert_count
        if v1 - v0 < 2:
            continue
        seg_enu = verts_enu[v0:v1]
        if np.max(seg_enu[:, 2]) < 0.01:
            continue
        pts_px = []
        for k in range(len(seg_enu)):
            ex, ey, ez = seg_enu[k]
            if ez <= 0.0:
                if len(pts_px) >= 2:
                    ds.line(pts_px, fill=92 if wcs[si] >= 2 else 68, width=3 if wcs[si] >= 2 else 2)
                pts_px = []
                continue
            d = 1.0 + ez
            u, v = -ex / d, ey / d
            if u * u + v * v > 0.996:
                if len(pts_px) >= 2:
                    ds.line(pts_px, fill=92 if wcs[si] >= 2 else 68, width=3 if wcs[si] >= 2 else 2)
                pts_px = []
                continue
            pts_px.append(uv_to_px(u, v))
        if len(pts_px) >= 2:
            ds.line(pts_px, fill=92 if wcs[si] >= 2 else 68, width=3 if wcs[si] >= 2 else 2)

    # 5. Crisp Constellation Asterism Lines (from sky_meta.json!)
    for ast_item in sky_meta.get("asterisms", []):
        for p_a, p_b in ast_item.get("segments", []):
            pa = project_j2000(p_a)
            pb = project_j2000(p_b)
            if pa and pb:
                if pa[0] ** 2 + pa[1] ** 2 <= 0.99 and pb[0] ** 2 + pb[1] ** 2 <= 0.99:
                    ds.line([uv_to_px(*pa), uv_to_px(*pb)], fill=152, width=3)

    # 6. Real Stars Catalog (from heavens/data/stars.bin!)
    stars_path = os.path.join(HEAVENS_DATA, "stars.bin")
    with open(stars_path, "rb") as f:
        s_buf = f.read()
    s_count = struct.unpack_from("<I", s_buf, 6)[0]
    s_dt = np.dtype([("x", "<f4"), ("y", "<f4"), ("z", "<f4"), ("mag", "<i2"), ("bv", "<i2"), ("con", "<u2"), ("fl", "<u2")])
    s_arr = np.frombuffer(s_buf, dtype=s_dt, offset=16, count=s_count)
    s_xyz = np.stack([s_arr["x"], s_arr["y"], s_arr["z"]], axis=1).astype(np.float64)
    s_mags = s_arr["mag"].astype(np.float64) * 0.001
    s_enu = s_xyz @ M.T

    for idx in range(s_count):
        ex, ey, ez = s_enu[idx]
        if ez <= 0.01:
            continue
        mag = s_mags[idx]
        if mag > 5.6:
            continue
        d = 1.0 + ez
        u, v = -ex / d, ey / d
        if u * u + v * v > 0.992:
            continue
        px, py = uv_to_px(u, v)
        if mag < 1.2:
            r_out = max(16.0, 26.0 - mag * 5.0)
            draw_6star(ds, px, py, r_out, r_out * 0.28, 255)
            draw_6star(dsg, px, py, r_out, r_out * 0.28, 255)
        elif mag < 2.4:
            r_out = max(10.0, 17.5 - mag * 3.0)
            draw_4star(ds, px, py, r_out, r_out * 0.32, 245)
            draw_4star(dsg, px, py, r_out, r_out * 0.32, 240)
        elif mag < 3.6:
            rad = max(4.2, 8.2 - mag * 1.1)
            ds.ellipse([px - rad, py - rad, px + rad, py + rad], fill=232)
        elif mag < 4.7:
            rad = max(2.6, 5.2 - mag * 0.5)
            ds.ellipse([px - rad, py - rad, px + rad, py + rad], fill=190)
        else:
            rad = 2.0
            ds.ellipse([px - rad, py - rad, px + rad, py + rad], fill=138)

    # 7. Visible Planets in the June 21, 2001 Maui evening sky (Mars at mag -2.30!)
    f_planet = font_g(38)
    for pl in ephem.get("planetsAbove", []):
        u, v = pl["u"], pl["v"]
        if u * u + v * v <= 0.96:
            px, py = uv_to_px(u, v)
            draw_6star(ds, px, py, 28, 9, 255)
            draw_6star(dsg, px, py, 28, 9, 255)
            ds.ellipse([px - 17, py - 17, px + 17, py + 17], outline=240, width=3)
            draw_tracked_text(ds, px + 64, py - 24, pl["name"].upper(), f_planet, 252, tracking=3.5)

    # 8. Crisp Non-Overlapping Constellation Names (selected major constellations visible above Maui!)
    f_con = font_g(34)
    placed_boxes = []
    # Sort constellations by angular size descending so major constellations win
    sorted_cons = sorted(sky_meta.get("constellations", []), key=lambda c: c.get("angularRadiusDeg", 0), reverse=True)
    for con in sorted_cons:
        pockets = con.get("labelPocketsJ2000") or []
        best_pt = None
        if pockets:
            p0 = pockets[0]
            best_pt = project_j2000([p0["ex"], p0["ey"], p0["ez"]])
        if not best_pt and con.get("centroidJ2000"):
            best_pt = project_j2000(con["centroidJ2000"])
        if not best_pt:
            continue
        u, v = best_pt
        if u * u + v * v > 0.84:
            continue
        px, py = uv_to_px(u, v)
        label = con["name"].upper()
        tw = ds.textlength(label, font=f_con) + len(label) * 3.0 + 36
        th = 52
        box = (px - tw / 2, py - th / 2, px + tw / 2, py + th / 2)
        if any(not (box[2] < b[0] or box[0] > b[2] or box[3] < b[1] or box[1] > b[3]) for b in placed_boxes):
            continue
        placed_boxes.append(box)
        draw_tracked_text(ds, px, py, label, f_con, 215, tracking=2.6)
        if len(placed_boxes) >= 26:
            break

    # Circular clip composite sky_layer & sky_gold onto front_ink & front_gold
    circ_mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(circ_mask).ellipse([disc_cx - disc_r, disc_cy - disc_r, disc_cx + disc_r, disc_cy + disc_r], fill=255)
    front_ink.paste(sky_layer, (0, 0), circ_mask)
    front_gold.paste(sky_gold, (0, 0), circ_mask)

    # Double Concentric Horizon Rims + 72 Degree Ticks + Cardinal Horizon Labels
    d_fi.ellipse([disc_cx - disc_r, disc_cy - disc_r, disc_cx + disc_r, disc_cy + disc_r], outline=245, width=7)
    d_fi.ellipse([disc_cx - disc_r - 22, disc_cy - disc_r - 22, disc_cx + disc_r + 22, disc_cy + disc_r + 22], outline=185, width=4)
    d_fg.ellipse([disc_cx - disc_r, disc_cy - disc_r, disc_cx + disc_r, disc_cy + disc_r], outline=255, width=7)
    d_fg.ellipse([disc_cx - disc_r - 22, disc_cy - disc_r - 22, disc_cx + disc_r + 22, disc_cy + disc_r + 22], outline=210, width=4)

    for deg in range(0, 360, 5):
        rad = math.radians(deg)
        is_maj = deg % 15 == 0
        r0 = disc_r
        r1 = disc_r + (22 if is_maj else 13)
        p0 = (disc_cx + math.cos(rad) * r0, disc_cy + math.sin(rad) * r0)
        p1 = (disc_cx + math.cos(rad) * r1, disc_cy + math.sin(rad) * r1)
        d_fi.line([p0, p1], fill=230 if is_maj else 150, width=4 if is_maj else 2)
        if is_maj:
            d_fg.line([p0, p1], fill=240, width=4)

    f_card = font_g(32)
    draw_tracked_text(d_fi, disc_cx, disc_cy - disc_r - 58, "NORTH HORIZON", f_card, 210, tracking=3.0)
    draw_tracked_text(d_fi, disc_cx, disc_cy + disc_r + 58, "SOUTH HORIZON", f_card, 210, tracking=3.0)

    # Bottom Minimal 2-Line Footer (EXACTLY like tarot-blender-hero-v2.jpg — clean, NO clutter!)
    foot_rule_y = 3420
    d_fi.line([(680, foot_rule_y), (W // 2 - 44, foot_rule_y)], fill=185, width=4)
    d_fi.line([(W // 2 + 44, foot_rule_y), (W - 680, foot_rule_y)], fill=185, width=4)
    draw_diamond(d_fi, W // 2, foot_rule_y, 20, 250)
    draw_diamond(d_fg, W // 2, foot_rule_y, 20, 255)

    draw_tracked_text(d_fi, W // 2, 3605, ephem["dateTimeLine"], font_g(96), 252, tracking=10.0)
    draw_tracked_text(d_fi, W // 2, 3750, ephem["coordsLine"], font_g(68), 215, tracking=8.5)

    # =========================================================================
    # B. BACK PLATE MASTER MASK (1500x2100 after 2x Lanczos)
    #    4×4 Arcane Magic Square + Cancer Constellation Vector Sanctum (ZERO text/symbol!)
    #    + subtle borderless EPHEMERIS NATALIS ledger below
    # =========================================================================
    back_ink = Image.new("L", (W, H), 0)
    back_gold = Image.new("L", (W, H), 0)
    d_bi = ImageDraw.Draw(back_ink)
    d_bg = ImageDraw.Draw(back_gold)

    # Matching outer double hairline frame + corner diamonds
    draw_rounded_frame(d_bi, 84, 84, W - 84, H - 84, 58, 7, 235)
    draw_rounded_frame(d_bi, 114, 114, W - 114, H - 114, 42, 4, 155)
    draw_rounded_frame(d_bg, 84, 84, W - 84, H - 84, 58, 7, 255)
    draw_rounded_frame(d_bg, 114, 114, W - 114, H - 114, 42, 4, 190)
    for dx, dy in [(152, 152), (W - 152, 152), (152, H - 152), (W - 152, H - 152)]:
        draw_diamond(d_bi, dx, dy, 17, 245)
        draw_diamond(d_bg, dx, dy, 17, 255)

    # Top subtle ornamental divider + diamond (matching tarot-blender-duo-v2.jpg!)
    d_bi.line([(780, 265), (W // 2 - 42, 265)], fill=175, width=4)
    d_bi.line([(W // 2 + 42, 265), (W - 780, 265)], fill=175, width=4)
    draw_diamond(d_bi, W // 2, 265, 19, 250)
    draw_diamond(d_bg, W // 2, 265, 19, 255)

    # 4×4 Arcane Magic Square geometry
    cell = 590
    g_size = cell * 4  # 2360 px
    gx0 = (W - g_size) // 2  # 320
    gy0 = 460
    sx0 = gx0 + cell
    sy0 = gy0 + cell
    s_size = cell * 2  # 1180 px
    scx = sx0 + s_size // 2
    scy = sy0 + s_size // 2

    # Outer double square frame + 4 corner 4-point stars
    d_bi.rectangle([gx0 - 34, gy0 - 34, gx0 + g_size + 34, gy0 + g_size + 34], outline=240, width=7)
    d_bi.rectangle([gx0, gy0, gx0 + g_size, gy0 + g_size], outline=185, width=4)
    d_bg.rectangle([gx0 - 34, gy0 - 34, gx0 + g_size + 34, gy0 + g_size + 34], outline=255, width=7)

    for cx_s, cy_s in [
        (gx0 - 34, gy0 - 34), (gx0 + g_size + 34, gy0 - 34),
        (gx0 - 34, gy0 + g_size + 34), (gx0 + g_size + 34, gy0 + g_size + 34),
    ]:
        draw_4star(d_bi, cx_s, cy_s, 42, 13, 252)
        draw_4star(d_bg, cx_s, cy_s, 42, 13, 255)

    # 4×4 Grid interior dividers around central 2×2 sanctum
    d_bi.line([(gx0, gy0 + cell), (gx0 + g_size, gy0 + cell)], fill=185, width=4)
    d_bi.line([(gx0, gy0 + cell * 3), (gx0 + g_size, gy0 + cell * 3)], fill=185, width=4)
    d_bi.line([(gx0, gy0 + cell * 2), (sx0, gy0 + cell * 2)], fill=185, width=4)
    d_bi.line([(sx0 + s_size, gy0 + cell * 2), (gx0 + g_size, gy0 + cell * 2)], fill=185, width=4)
    d_bi.line([(gx0 + cell, gy0), (gx0 + cell, gy0 + g_size)], fill=185, width=4)
    d_bi.line([(gx0 + cell * 3, gy0), (gx0 + cell * 3, gy0 + g_size)], fill=185, width=4)
    d_bi.line([(gx0 + cell * 2, gy0), (gx0 + cell * 2, sy0)], fill=185, width=4)
    d_bi.line([(gx0 + cell * 2, sy0 + s_size), (gx0 + cell * 2, gy0 + g_size)], fill=185, width=4)

    # Esoteric intersection diamonds
    for ix, iy in [
        (gx0 + cell, gy0 + cell), (gx0 + cell * 2, gy0 + cell), (gx0 + cell * 3, gy0 + cell),
        (gx0 + cell, gy0 + cell * 2), (gx0 + cell * 3, gy0 + cell * 2),
        (gx0 + cell, gy0 + cell * 3), (gx0 + cell * 2, gy0 + cell * 3), (gx0 + cell * 3, gy0 + cell * 3),
    ]:
        draw_diamond(d_bi, ix, iy, 15, 248)
        draw_diamond(d_bg, ix, iy, 15, 255)

    # Central 2×2 Sanctum: Vernier Compass Ring + Hermetic Corner Rays + PURE Cancer Constellation Engraving!
    d_bi.rectangle([sx0 + 24, sy0 + 24, sx0 + s_size - 24, sy0 + s_size - 24], outline=120, width=3)
    r_out = int(s_size * 0.445)
    r_in = int(s_size * 0.408)
    d_bi.ellipse([scx - r_out, scy - r_out, scx + r_out, scy + r_out], outline=215, width=5)
    d_bi.ellipse([scx - r_in, scy - r_in, scx + r_in, scy + r_in], outline=140, width=3)
    d_bg.ellipse([scx - r_out, scy - r_out, scx + r_out, scy + r_out], outline=245, width=5)

    # 72-tick vernier ring
    for t in range(72):
        ang = math.radians(t * 5.0)
        is_maj = t % 6 == 0
        r0 = r_in - (16 if is_maj else 0)
        r1 = r_out + (16 if is_maj else 0)
        d_bi.line(
            [(scx + math.cos(ang) * r0, scy + math.sin(ang) * r0), (scx + math.cos(ang) * r1, scy + math.sin(ang) * r1)],
            fill=225 if is_maj else 130,
            width=4 if is_maj else 2,
        )

    # Diagonal Hermetic rays
    for cx0, cy0 in [
        (sx0 + 30, sy0 + 30), (sx0 + s_size - 30, sy0 + 30),
        (sx0 + 30, sy0 + s_size - 30), (sx0 + s_size - 30, sy0 + s_size - 30),
    ]:
        ang = math.atan2(cy0 - scy, cx0 - scx)
        d_bi.line([(cx0, cy0), (scx + math.cos(ang) * (r_out + 10), scy + math.sin(ang) * (r_out + 10))], fill=120, width=3)

    for dx, dy in [(0, -r_out), (0, r_out), (-r_out, 0), (r_out, 0)]:
        draw_diamond(d_bi, scx + dx, scy + dy, 16, 250)
        draw_diamond(d_bg, scx + dx, scy + dy, 16, 255)

    # Draw EXACT Cancer constellation vector engraving + stars from zodiac-sanctum-vectors.json
    # ZERO "CANCER" text and ZERO ♋ symbol in center!
    cancer_vec = vectors_data["signs"]["Cancer"]
    vec_scale = r_in * 0.77
    for st in cancer_vec["strokes"]:
        pts = st["pts"]
        is_primary = st.get("p", 0) == 1
        pix = [(scx + pt[0] * vec_scale, scy + pt[1] * vec_scale) for pt in pts]
        if len(pix) >= 2:
            d_bi.line(pix, fill=248 if is_primary else 180, width=7 if is_primary else 4, joint="curve")
            if is_primary:
                d_bg.line(pix, fill=220, width=6, joint="curve")

    for st_pt in cancer_vec["stars"]:
        sx, sy, tier, mag = st_pt
        px, py = scx + sx * vec_scale, scy + sy * vec_scale
        if mag < 4.1:
            draw_6star(d_bi, px, py, 28, 8, 255)
            draw_6star(d_bg, px, py, 28, 8, 255)
        elif mag < 4.8:
            draw_4star(d_bi, px, py, 20, 6, 252)
            draw_4star(d_bg, px, py, 20, 6, 252)
        else:
            draw_4star(d_bi, px, py, 14, 4.5, 240)
            draw_4star(d_bg, px, py, 14, 4.5, 240)

    # 12 Outer Magic Square Placements (exact June 21, 2001 · 21:00 HST Maui!)
    slots = [
        (0, 0), (1, 0), (2, 0), (3, 0),
        (3, 1), (3, 2),
        (3, 3), (2, 3), (1, 3), (0, 3),
        (0, 2), (0, 1),
    ]
    cells = ephem["cells"]
    f_house = font_g(62)
    f_rx = font_sym(58)
    f_glyph = font_sym(136)
    f_deg = font_g(96)

    def strip_vs(s):
        return str(s or "").replace("\uFE0E", "").replace("\uFE0F", "").strip()

    for idx, (col, row) in enumerate(slots):
        if idx >= len(cells):
            break
        item = cells[idx]
        x = gx0 + col * cell
        y = gy0 + row * cell
        cx = x + cell // 2

        # Subtle dashed inner box for Sun, Moon, Ascendant (top 3 luminary/angle cells)
        if idx < 3:
            bx0, by0, bx1, by1 = x + 22, y + 22, x + cell - 22, y + cell - 22
            dash = 14
            for xx in range(bx0, bx1, dash * 2):
                d_bi.line([(xx, by0), (min(xx + dash, bx1), by0)], fill=125, width=3)
                d_bi.line([(xx, by1), (min(xx + dash, bx1), by1)], fill=125, width=3)
            for yy in range(by0, by1, dash * 2):
                d_bi.line([(bx0, yy), (bx0, min(yy + dash, by1))], fill=125, width=3)
                d_bi.line([(bx1, yy), (bx1, min(yy + dash, by1))], fill=125, width=3)

        # House Roman numeral (top-left)
        if item.get("house"):
            d_bi.text((x + 42, y + 72), item["house"], font=f_house, fill=190, anchor="lm")

        # Retrograde mark (top-right)
        if item.get("isRetrograde"):
            d_bi.text((x + cell - 40, y + 72), "℞", font=f_rx, fill=245, anchor="rm")

        # Planet · Sign center row
        pg = strip_vs(item.get("glyph", ""))
        sg = strip_vs(item.get("signGlyph", ""))
        gy_mid = y + 250
        draw_diamond(d_bi, cx, gy_mid, 10, 235)
        if item.get("body") == "Ascendant" or pg == "ASC":
            draw_ascendant_glyph(d_bi, cx - 108, gy_mid - 6, 130, 252)
        else:
            d_bi.text((cx - 108, gy_mid), pg, font=f_glyph, fill=252, anchor="mm")
        d_bi.text((cx + 108, gy_mid), sg, font=f_glyph, fill=252, anchor="mm")

        # Degree / Minute label
        deg_txt = str(item.get("degLabel", "")).replace("'", "′")
        d_bi.text((cx, y + 455), deg_txt, font=f_deg, fill=232, anchor="mm")

    # Lower Borderless EPHEMERIS NATALIS Ledger (matching tarot-blender-duo-v2.jpg!)
    eph_top = 3190
    ex0, ex1 = 440, W - 440
    d_bi.line([(ex0, eph_top), (W // 2 - 42, eph_top)], fill=175, width=4)
    d_bi.line([(W // 2 + 42, eph_top), (ex1, eph_top)], fill=175, width=4)
    draw_diamond(d_bi, W // 2, eph_top, 16, 248)
    draw_diamond(d_bg, W // 2, eph_top, 16, 255)

    eph_head = f"EPHEMERIS NATALIS   ·   {ephem['lstLine']}"
    draw_tracked_text(d_bi, W // 2, eph_top + 92, eph_head, font_g(54), 225, tracking=6.5)
    d_bi.line([(ex0, eph_top + 148), (ex1, eph_top + 148)], fill=145, width=3)

    # 3×4 crisp planetary ledger rows
    f_lg = font_sym(64)
    f_ld = font_g(56)
    f_lh = font_g(42)
    col_w = (ex1 - ex0) / 4.0
    row_y0 = eph_top + 235
    row_step = 148
    for r in range(3):
        ry = row_y0 + r * row_step
        for c in range(4):
            idx = r * 4 + c
            if idx >= len(cells):
                continue
            item = cells[idx]
            cx0 = ex0 + c * col_w + 26
            cx1 = ex0 + (c + 1) * col_w - 26
            pg = strip_vs(item.get("glyph", ""))
            sg = strip_vs(item.get("signGlyph", ""))
            deg_txt = str(item.get("degLabel", "")).replace("'", "′")

            if item.get("body") == "Ascendant" or pg == "ASC":
                draw_ascendant_glyph(d_bi, cx0 + 26, ry - 4, 58, 248)
            else:
                d_bi.text((cx0 + 26, ry), pg, font=f_lg, fill=248, anchor="mm")
            d_bi.text((cx0 + 96, ry), sg, font=f_lg, fill=248, anchor="mm")
            d_bi.text((cx0 + 150, ry), deg_txt, font=f_ld, fill=225, anchor="lm")
            tag = "℞" if item.get("isRetrograde") else item.get("house", "")
            if tag:
                d_bi.text((cx1, ry), tag, font=f_rx if tag == "℞" else f_lh, fill=195, anchor="rm")
        if r < 2:
            dy_line = ry + row_step // 2
            for xx in range(ex0 + 16, ex1 - 16, 18):
                d_bi.line([(xx, dy_line), (min(xx + 8, ex1 - 16), dy_line)], fill=100, width=2)

    bot_rule_y = row_y0 + 2 * row_step + 98
    d_bi.line([(ex0, bot_rule_y), (ex1, bot_rule_y)], fill=175, width=4)

    # Downsample 2x -> 1500x2100 with Lanczos for ultra-crisp anti-aliased copperplate foil!
    OUT_W, OUT_H = 1500, 2100
    front_ink_sm = front_ink.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)
    front_gold_sm = front_gold.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)
    back_ink_sm = back_ink.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)
    back_gold_sm = back_gold.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)

    front_mask_path = os.path.join(ART_DIR, "maui2001_front_foil_mask.png")
    back_mask_path = os.path.join(ART_DIR, "maui2001_back_foil_mask.png")
    front_gold_path = os.path.join(ART_DIR, "maui2001_front_gold_accent_mask.png")
    back_gold_path = os.path.join(ART_DIR, "maui2001_back_gold_accent_mask.png")
    front_ink_sm.save(front_mask_path)
    back_ink_sm.save(back_mask_path)
    front_gold_sm.save(front_gold_path)
    back_gold_sm.save(back_gold_path)

    # Also save themed 2D proof plates for asa_smith_1850 & archival_sun into QA_DIR for quick inspection
    os.makedirs(QA_DIR, exist_ok=True)
    for t_id in ("asa_smith_1850", "archival_sun"):
        th = next(x for x in THEMES if x["id"] == t_id)
        p_rgb = np.array(hex_to_rgb255(th["paper"]), dtype=np.float32)
        hi_rgb = np.array(hex_to_rgb255(th["foil_hi"]), dtype=np.float32)
        mid_rgb = np.array(hex_to_rgb255(th["foil_mid"]), dtype=np.float32)
        for side, im_m, im_g in (("front", front_ink_sm, front_gold_sm), ("back", back_ink_sm, back_gold_sm)):
            m = np.asarray(im_m, dtype=np.float32)[..., None] / 255.0
            g = np.asarray(im_g, dtype=np.float32)[..., None] / 255.0
            ink_col = mid_rgb * (1.0 - m) + hi_rgb * m
            out_rgb = p_rgb * (1.0 - m) + ink_col * m
            if th["is_light"]:
                gold_rgb = np.array(hex_to_rgb255(th["edge_gold"]), dtype=np.float32)
                out_rgb = out_rgb * (1.0 - g * 0.72) + gold_rgb * (g * 0.72)
            out_img = Image.fromarray(np.clip(out_rgb, 0, 255).astype(np.uint8), "RGB")
            out_img.save(os.path.join(QA_DIR, f"art_{t_id}_{side}.png"))

    print(f"[Art] Generated 1500x2100 2001 Maui Front & Back masks -> {ART_DIR}")


# =============================================================================
# BLENDER 4.2 CYCLES OPTIX 360° FOIL TURNTABLE RENDERER
# =============================================================================

def parse_cli_args():
    opts = {
        "art_only": False,
        "themes": None,
        "samples": 16,
        "res": 640,
        "frames": 96,
    }
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    i = 0
    while i < len(args):
        a = args[i]
        if a == "--art-only":
            opts["art_only"] = True
        elif a == "--generate-art-worker":
            opts["worker"] = True
        elif a == "--themes" and i + 1 < len(args):
            opts["themes"] = [x.strip() for x in args[i + 1].split(",") if x.strip()]
            i += 1
        elif a == "--samples" and i + 1 < len(args):
            opts["samples"] = int(args[i + 1])
            i += 1
        elif a == "--res" and i + 1 < len(args):
            opts["res"] = int(args[i + 1])
            i += 1
        elif a == "--frames" and i + 1 < len(args):
            opts["frames"] = int(args[i + 1])
            i += 1
        i += 1
    return opts


def run_art_pipeline():
    ensure_ephemeris_json()
    # Run PIL artwork generation under system Python (which has Pillow + numpy)
    proc = subprocess.run(
        ["python", os.path.abspath(__file__), "--", "--generate-art-worker"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    print(proc.stdout.strip())


def run_blender_turntables(opts):
    import bpy
    import bmesh
    from mathutils import Vector, Euler

    ffmpeg_exe = find_ffmpeg()
    print(f"[Blender] Using FFmpeg: {ffmpeg_exe}")

    front_mask_path = os.path.join(ART_DIR, "maui2001_front_foil_mask.png")
    back_mask_path = os.path.join(ART_DIR, "maui2001_back_foil_mask.png")
    front_gold_path = os.path.join(ART_DIR, "maui2001_front_gold_accent_mask.png")
    back_gold_path = os.path.join(ART_DIR, "maui2001_back_gold_accent_mask.png")

    selected = THEMES if not opts["themes"] else [t for t in THEMES if t["id"] in opts["themes"]]
    if not selected:
        raise ValueError(f"No matching themes for {opts['themes']}")

    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(QA_DIR, exist_ok=True)

    # Build reusable Blender scene once and swap theme shader colors cleanly per theme!
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.sample_clamp_indirect = 8.0
    scene.render.use_persistent_data = True

    prefs = bpy.context.preferences.addons["cycles"].preferences
    configured = False
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpu_found = False
            for d in prefs.devices:
                if d.type == backend:
                    d.use = True
                    gpu_found = True
                else:
                    d.use = False
            if gpu_found:
                configured = True
                print(f"[Blender] Cycles GPU configured: {backend}")
                break
        except Exception as e:
            print(f"[Blender] {backend} skipped: {e}")
    if not configured:
        scene.cycles.device = "CPU"

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.55
    scene.view_settings.gamma = 1.0

    # World
    world = bpy.data.worlds.new("TarotTurntableWorld")
    scene.world = world
    world.use_nodes = True
    world_bg = world.node_tree.nodes.get("Background")
    world_bg.inputs["Color"].default_value = (0.010, 0.009, 0.008, 1.0)
    world_bg.inputs["Strength"].default_value = 0.16

    # Load master mask images once
    img_front_mask = bpy.data.images.load(front_mask_path, check_existing=True)
    img_front_mask.colorspace_settings.name = "Non-Color"
    img_back_mask = bpy.data.images.load(back_mask_path, check_existing=True)
    img_back_mask.colorspace_settings.name = "Non-Color"
    img_front_gold = bpy.data.images.load(front_gold_path, check_existing=True)
    img_front_gold.colorspace_settings.name = "Non-Color"
    img_back_gold = bpy.data.images.load(back_gold_path, check_existing=True)
    img_back_gold.colorspace_settings.name = "Non-Color"

    # Build reusable theme-parameterized shaders
    def build_studio_surface_mat(name, rough_lo=0.30, rough_hi=0.52, bump_str=0.05):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        tc = nt.nodes.new("ShaderNodeTexCoord")
        n1 = nt.nodes.new("ShaderNodeTexNoise")
        n1.inputs["Scale"].default_value = 12.0
        n1.inputs["Detail"].default_value = 8.0
        n2 = nt.nodes.new("ShaderNodeTexNoise")
        n2.inputs["Scale"].default_value = 75.0
        n2.inputs["Detail"].default_value = 6.0

        col_node = nt.nodes.new("ShaderNodeMix")
        col_node.name = "ThemeColorMix"
        col_node.data_type = "RGBA"

        ramp_r = nt.nodes.new("ShaderNodeValToRGB")
        ramp_r.color_ramp.elements[0].position = 0.2
        ramp_r.color_ramp.elements[0].color = (rough_lo, rough_lo, rough_lo, 1.0)
        ramp_r.color_ramp.elements[1].position = 0.8
        ramp_r.color_ramp.elements[1].color = (rough_hi, rough_hi, rough_hi, 1.0)

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_str
        bump.inputs["Distance"].default_value = 0.001

        nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
        nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
        nt.links.new(n1.outputs["Fac"], col_node.inputs["Factor"])
        nt.links.new(n1.outputs["Fac"], ramp_r.inputs["Fac"])
        nt.links.new(n2.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(col_node.outputs["Result"], bsdf.inputs["Base Color"])
        nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return mat, col_node

    table_mat, table_col_node = build_studio_surface_mat("StudioPlinth", 0.24, 0.44, 0.045)
    wall_mat, wall_col_node = build_studio_surface_mat("StudioWall", 0.78, 0.92, 0.04)

    # Brushed 22k Gilded Card Edge Material
    edge_mat = bpy.data.materials.new("GildedCardEdge")
    edge_mat.use_nodes = True
    edge_bsdf = edge_mat.node_tree.nodes.get("Principled BSDF")
    edge_bsdf.inputs["Metallic"].default_value = 1.0
    edge_bsdf.inputs["Roughness"].default_value = 0.14
    if "Anisotropic" in edge_bsdf.inputs:
        edge_bsdf.inputs["Anisotropic"].default_value = 0.45

    def build_tarot_foil_face_mat(name, mask_img, gold_img):
        """
        Physically based matte 400gsm cotton cardstock + stamped metallic foil shader:
          - Dark themes: matte cardstock (Roughness=0.74, Metallic=0.0) + shimmering foil (Roughness=0.14, Metallic=0.96)
          - Light theme (archival_sun): warm parchment + dark espresso copperplate ink + gleaming burnished gold foil accents
        """
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        tc = nt.nodes.new("ShaderNodeTexCoord")

        tex_m = nt.nodes.new("ShaderNodeTexImage")
        tex_m.image = mask_img
        tex_m.extension = "EXTEND"

        tex_g = nt.nodes.new("ShaderNodeTexImage")
        tex_g.image = gold_img
        tex_g.extension = "EXTEND"

        # Two-tone foil/ink gradient (mid -> hi)
        mix_ink_tone = nt.nodes.new("ShaderNodeMix")
        mix_ink_tone.name = "InkToneMix"
        mix_ink_tone.data_type = "RGBA"

        # Paper vs Ink/Foil mix (with gamma-aware mask contrast boost for light parchment themes!)
        pow_mask = nt.nodes.new("ShaderNodeMath")
        pow_mask.name = "InkMaskPower"
        pow_mask.operation = "POWER"
        pow_mask.use_clamp = True
        pow_mask.inputs[1].default_value = 1.0  # 1.0 for dark foil themes; 0.36 for light parchment so fine dark espresso lines stay razor-crisp!

        mix_paper_ink = nt.nodes.new("ShaderNodeMix")
        mix_paper_ink.name = "PaperInkMix"
        mix_paper_ink.data_type = "RGBA"

        # Optional Gold Accent overlay (used for archival_sun burnished gold borders/stars!)
        mix_gold_accent = nt.nodes.new("ShaderNodeMix")
        mix_gold_accent.name = "GoldAccentMix"
        mix_gold_accent.data_type = "RGBA"

        gold_scale = nt.nodes.new("ShaderNodeMath")
        gold_scale.name = "GoldAccentStrength"
        gold_scale.operation = "MULTIPLY"
        gold_scale.inputs[1].default_value = 0.0

        # Metallic driver: either main mask (dark themes) or gold accent mask (archival_sun)
        mix_metal_mask = nt.nodes.new("ShaderNodeMix")
        mix_metal_mask.name = "MetalMaskMode"
        mix_metal_mask.data_type = "FLOAT"
        mix_metal_mask.inputs["Factor"].default_value = 0.0  # 0 = dark theme (full mask metallic), 1 = light theme (gold accent metallic)

        map_metal = nt.nodes.new("ShaderNodeMapRange")
        map_metal.name = "MetalMap"
        map_metal.inputs["To Min"].default_value = 0.0
        map_metal.inputs["To Max"].default_value = 0.96

        map_rough = nt.nodes.new("ShaderNodeMapRange")
        map_rough.name = "RoughMap"
        map_rough.inputs["To Min"].default_value = 0.74
        map_rough.inputs["To Max"].default_value = 0.14

        # Cotton rag micro-grain + subtle stamped foil deboss bump
        cotton_noise = nt.nodes.new("ShaderNodeTexNoise")
        cotton_noise.inputs["Scale"].default_value = 340.0
        cotton_noise.inputs["Detail"].default_value = 8.0

        m_foil_b = nt.nodes.new("ShaderNodeMath")
        m_foil_b.operation = "MULTIPLY"
        m_foil_b.inputs[1].default_value = -0.35

        m_comb = nt.nodes.new("ShaderNodeMath")
        m_comb.operation = "MULTIPLY_ADD"
        m_comb.inputs[1].default_value = 0.16

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.13
        bump.inputs["Distance"].default_value = 0.00025

        nt.links.new(tc.outputs["UV"], tex_m.inputs["Vector"])
        nt.links.new(tc.outputs["UV"], tex_g.inputs["Vector"])
        nt.links.new(tc.outputs["Object"], cotton_noise.inputs["Vector"])

        nt.links.new(tex_m.outputs["Color"], mix_ink_tone.inputs["Factor"])
        nt.links.new(tex_m.outputs["Color"], pow_mask.inputs[0])
        nt.links.new(pow_mask.outputs["Value"], mix_paper_ink.inputs["Factor"])
        nt.links.new(mix_ink_tone.outputs["Result"], mix_paper_ink.inputs["B"])

        nt.links.new(tex_g.outputs["Color"], gold_scale.inputs[0])
        nt.links.new(gold_scale.outputs["Value"], mix_gold_accent.inputs["Factor"])
        nt.links.new(mix_paper_ink.outputs["Result"], mix_gold_accent.inputs["A"])
        nt.links.new(mix_gold_accent.outputs["Result"], bsdf.inputs["Base Color"])

        nt.links.new(tex_m.outputs["Color"], mix_metal_mask.inputs["A"])
        nt.links.new(tex_g.outputs["Color"], mix_metal_mask.inputs["B"])
        nt.links.new(mix_metal_mask.outputs["Result"], map_metal.inputs["Value"])
        nt.links.new(mix_metal_mask.outputs["Result"], map_rough.inputs["Value"])
        nt.links.new(map_metal.outputs["Result"], bsdf.inputs["Metallic"])
        nt.links.new(map_rough.outputs["Result"], bsdf.inputs["Roughness"])

        nt.links.new(tex_m.outputs["Color"], m_foil_b.inputs[0])
        nt.links.new(cotton_noise.outputs["Fac"], m_comb.inputs[0])
        nt.links.new(m_foil_b.outputs["Value"], m_comb.inputs[2])
        nt.links.new(m_comb.outputs["Value"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return {
            "mat": mat,
            "ink_tone": mix_ink_tone,
            "ink_pow": pow_mask,
            "paper_ink": mix_paper_ink,
            "gold_accent": mix_gold_accent,
            "gold_scale": gold_scale,
            "metal_mode": mix_metal_mask,
            "metal_map": map_metal,
            "rough_map": map_rough,
        }

    front_rig = build_tarot_foil_face_mat("TarotFrontFoil", img_front_mask, img_front_gold)
    back_rig = build_tarot_foil_face_mat("TarotBackFoil", img_back_mask, img_back_gold)

    # Create exact QPMN 5×7" rounded-corner beveled Tarot Card mesh (centered at origin X=0, Y=0, Z=0..CARD_H)
    mesh = bpy.data.meshes.new("TarotCard5x7Mesh")
    card = bpy.data.objects.new("TarotCard5x7", mesh)
    bpy.context.collection.objects.link(card)
    card.data.materials.append(front_rig["mat"])  # 0
    card.data.materials.append(back_rig["mat"])   # 1
    card.data.materials.append(edge_mat)          # 2

    bm = bmesh.new()
    hw = CARD_W / 2.0
    hh = CARD_H
    ht = CARD_T / 2.0
    r = CORNER_R
    segs = 10
    bev = 0.00018  # subtle 0.18 mm beveled gilded rim so light dances around the entire card perimeter!

    def make_rounded_ring(half_w, height, rad):
        pts = []
        corners = [
            (half_w - rad, rad, -math.pi / 2, 0.0),
            (half_w - rad, height - rad, 0.0, math.pi / 2),
            (-half_w + rad, height - rad, math.pi / 2, math.pi),
            (-half_w + rad, rad, math.pi, 1.5 * math.pi),
        ]
        for cx, cz, a0, a1 in corners:
            for i in range(segs + 1):
                a = a0 + (a1 - a0) * (i / segs)
                pts.append((cx + rad * math.cos(a), cz + rad * math.sin(a)))
        return pts

    pts_face = make_rounded_ring(hw - bev, hh - bev, max(0.001, r - bev))
    pts_outer = make_rounded_ring(hw, hh, r)

    v_f = [bm.verts.new((x, -ht, z + bev * 0.5)) for (x, z) in pts_face]
    v_ef = [bm.verts.new((x, -ht + bev, z)) for (x, z) in pts_outer]
    v_eb = [bm.verts.new((x, +ht - bev, z)) for (x, z) in pts_outer]
    v_b = [bm.verts.new((x, +ht, z + bev * 0.5)) for (x, z) in pts_face]

    f_front = bm.faces.new(v_f)
    f_front.material_index = 0
    f_back = bm.faces.new(list(reversed(v_b)))
    f_back.material_index = 1

    n = len(pts_outer)
    for i in range(n):
        j = (i + 1) % n
        s1 = bm.faces.new([v_f[i], v_ef[i], v_ef[j], v_f[j]])
        s2 = bm.faces.new([v_ef[i], v_eb[i], v_eb[j], v_ef[j]])
        s3 = bm.faces.new([v_eb[i], v_b[i], v_b[j], v_eb[j]])
        for s in (s1, s2, s3):
            s.material_index = 2

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = (co.x + hw) / CARD_W
            v = co.z / CARD_H
            if face.material_index == 1:
                u = 1.0 - u  # mirror U on back face so Back Magic Square reads left-to-right!
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [p.material_index == 2 for p in mesh.polygons])
    mesh.update()

    # Studio plinth surface (Z = 0) & backdrop wall (Y = +0.36)
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0.0, 0.10, 0.0))
    table = bpy.context.active_object
    table.name = "StudioPlinth"
    table.data.materials.append(table_mat)

    bpy.ops.mesh.primitive_plane_add(size=2.2, location=(0.0, 0.36, 0.45), rotation=(math.pi / 2, 0.0, 0.0))
    wall = bpy.context.active_object
    wall.name = "StudioWall"
    wall.data.materials.append(wall_mat)

    # Studio Lights (key light sweeps smoothly in sync with the 96-frame 360° loop so foil visibly shimmers!)
    def aim_at(obj, tgt):
        d = Vector(tgt) - obj.location
        obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="AREA", location=(-0.34, -0.44, 0.38))
    key = bpy.context.active_object
    key.name = "FoilKeySweep"
    key.data.shape = "RECTANGLE"
    key.data.size = 0.24
    key.data.size_y = 0.34
    key.data.energy = 24.5
    aim_at(key, (0.0, 0.0, 0.10))

    # Broad specular shimmer strip on front-right (catches rotating foil lines cleanly!)
    bpy.ops.object.light_add(type="AREA", location=(0.32, -0.48, 0.26))
    fill = bpy.context.active_object
    fill.name = "FoilSpecularStrip"
    fill.data.shape = "RECTANGLE"
    fill.data.size = 0.46
    fill.data.size_y = 0.42
    fill.data.energy = 7.5
    aim_at(fill, (0.0, 0.0, 0.10))

    # Grazing overhead gilded rim light
    bpy.ops.object.light_add(type="AREA", location=(0.0, 0.04, 0.44))
    rim = bpy.context.active_object
    rim.name = "GildedRim"
    rim.data.shape = "RECTANGLE"
    rim.data.size = 0.36
    rim.data.size_y = 0.12
    rim.data.energy = 14.0
    aim_at(rim, (0.0, 0.0, 0.10))

    # Square 1:1 Studio Camera framing the full 5×7 card + soft plinth reflection cleanly
    bpy.ops.object.camera_add(location=(0.0, -0.560, 0.108))
    cam = bpy.context.active_object
    cam.name = "TurntableCam"
    cam.data.lens = 78.0
    cam.data.sensor_width = 36.0
    aim_at(cam, (0.0, 0.0, 0.098))
    scene.camera = cam

    # Seamless 96-frame 360° turntable animation (frame 1 = 0° Front, frame 49 = 180° Back, frame 96 = 356.25°)
    total_frames = opts["frames"]
    scene.frame_start = 1
    scene.frame_end = total_frames
    scene.render.fps = 24

    for f in range(1, total_frames + 1):
        t = (f - 1) / float(total_frames)
        ang_z = t * 2.0 * math.pi
        tilt_x = math.radians(-5.5) + math.radians(2.5) * math.sin(t * 2.0 * math.pi)
        hover_z = 0.014 + 0.0020 * math.sin(t * 2.0 * math.pi)

        card.location = (0.0, 0.0, hover_z)
        card.rotation_euler = Euler((tilt_x, 0.0, ang_z), "XYZ")
        card.keyframe_insert(data_path="location", frame=f)
        card.keyframe_insert(data_path="rotation_euler", frame=f)

        # Gentle periodic key light arc so specular foil glint sweeps smoothly across Front & Back!
        lx = -0.32 + 0.28 * math.sin(t * 2.0 * math.pi)
        key.location = (lx, -0.44, 0.38)
        aim_at(key, (0.0, 0.0, 0.10))
        key.keyframe_insert(data_path="location", frame=f)
        key.keyframe_insert(data_path="rotation_euler", frame=f)

    # Render config
    res = opts["res"]
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.cycles.samples = opts["samples"]
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    results = []
    for th in selected:
        tid = th["id"]
        print(f"\n=== RENDERING THEME: {tid} ({res}x{res}, {total_frames} frames @ {opts['samples']} samples) ===")

        # Apply theme palette to Front, Back, Edge, Plinth, Wall, and Lights
        paper_lin = hex_to_linear_rgba(th["paper"])
        hi_lin = hex_to_linear_rgba(th["foil_hi"])
        mid_lin = hex_to_linear_rgba(th["foil_mid"])
        edge_lin = hex_to_linear_rgba(th["edge_gold"])
        table_lin = hex_to_linear_rgba(th["table"])
        table_lo = tuple(c * 0.62 if i < 3 else 1.0 for i, c in enumerate(table_lin))
        wall_lin = hex_to_linear_rgba(th["backdrop"])
        wall_hi = tuple(min(1.0, c * 1.45) if i < 3 else 1.0 for i, c in enumerate(wall_lin))

        table_col_node.inputs["A"].default_value = table_lo
        table_col_node.inputs["B"].default_value = table_lin
        wall_col_node.inputs["A"].default_value = wall_lin
        wall_col_node.inputs["B"].default_value = wall_hi
        edge_bsdf.inputs["Base Color"].default_value = edge_lin

        key.data.color = th["key_tint"]
        fill.data.color = th["key_tint"]
        rim.data.color = th["key_tint"]

        # Deep velvety obsidian paper vs gleaming 22k gold foil (and rich golden parchment for archival_sun!)
        scene.view_settings.exposure = -1.68 if th["is_light"] else -0.82

        for rig in (front_rig, back_rig):
            rig["paper_ink"].inputs["A"].default_value = paper_lin
            rig["ink_tone"].inputs["A"].default_value = mid_lin
            rig["ink_tone"].inputs["B"].default_value = hi_lin
            rig["gold_accent"].inputs["B"].default_value = edge_lin
            if th["is_light"]:
                # Archival Sun: rich warm golden parchment + razor-crisp dark espresso copperplate ink + burnished gold foil rim!
                rig["ink_pow"].inputs[1].default_value = 0.34
                rig["gold_scale"].inputs[1].default_value = 0.72
                rig["metal_mode"].inputs["Factor"].default_value = 1.0
                rig["metal_map"].inputs["To Max"].default_value = 0.96
                rig["rough_map"].inputs["To Min"].default_value = 0.84
                rig["rough_map"].inputs["To Max"].default_value = 0.16
            else:
                # Dark themes: deep matte cardstock + shimmering metallic hot-foil stamping!
                rig["ink_pow"].inputs[1].default_value = 1.0
                rig["gold_scale"].inputs[1].default_value = 0.0
                rig["metal_mode"].inputs["Factor"].default_value = 0.0
                rig["metal_map"].inputs["To Max"].default_value = 0.96
                rig["rough_map"].inputs["To Min"].default_value = 0.74
                rig["rough_map"].inputs["To Max"].default_value = 0.14

        theme_frames_dir = os.path.join(FRAMES_DIR, tid)
        if os.path.exists(theme_frames_dir):
            shutil.rmtree(theme_frames_dir)
        os.makedirs(theme_frames_dir, exist_ok=True)

        scene.render.filepath = os.path.join(theme_frames_dir, "frame_")
        bpy.ops.render.render(animation=True)

        # Save QA sample stills (Front = frame 0001, Edge Glint = frame 0016, Back = frame 0049) to scratch QA_DIR
        for tag, fnum in (("front", 1), ("glint", 16), ("back", 49)):
            src_png = os.path.join(theme_frames_dir, f"frame_{fnum:04d}.png")
            if os.path.exists(src_png):
                shutil.copy2(src_png, os.path.join(QA_DIR, f"qa_{tid}_{tag}.png"))

        # Encode crisp web-ready H.264 MP4 with faststart
        mp4_path = os.path.join(OUT_DIR, f"tarot-foil-{tid}-v3.mp4")
        ff_cmd = [
            ffmpeg_exe,
            "-y",
            "-framerate", "24",
            "-i", os.path.join(theme_frames_dir, "frame_%04d.png"),
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-crf", "21",
            "-preset", "medium",
            "-movflags", "+faststart",
            mp4_path,
        ]
        subprocess.run(ff_cmd, check=True, capture_output=True, text=True)
        sz = os.path.getsize(mp4_path)
        print(f"[Encoded] {mp4_path} ({sz} bytes = {sz/1024:.1f} KB)")
        results.append({"theme": tid, "path": mp4_path, "bytes": sz})

        # Clean up raw PNG frames after successful encoding to save disk space
        shutil.rmtree(theme_frames_dir, ignore_errors=True)

    print("\n=== ALL REQUESTED TAROT TURNTABLES COMPLETE ===")
    print(json.dumps(results, indent=2))


def main():
    opts = parse_cli_args()
    if opts.get("worker"):
        generate_2001_card_artwork_pil()
        return

    run_art_pipeline()
    if opts["art_only"]:
        print("[Done] --art-only complete.")
        return

    run_blender_turntables(opts)


if __name__ == "__main__":
    main()
