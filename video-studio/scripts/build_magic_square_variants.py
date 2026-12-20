#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Magic Square Multi-Colorway & Multi-Sign Tarot Variant Factory
==================================================================================================
Generates 6 authentic, astronomically genuine V5 Esoteric Copperplate Magic Square variants
(square 1460x1460 art + 5x7" 1000x1400 tarot back with EPHEMERIS NATALIS footer + 1000x1400
pure white-on-black FOIL_MASK PNG for Blender Cycles metallic foil & letterpress deboss).

Single-source canonical provenance (obeys heavens/AGENTS.md Laws 1-4):
  - Ephemeris & Houses:  heavens/src/ephemeris/astrology.js (computeBirthChart)
  - Engraved Sigils:     heavens/src/ui/esoteric-glyphs.js (svgBodyGlyph, svgZodiacGlyph)
  - Constellation Art:   output/celestial-heavens/data/constellation_sphere_vectors.json
  - Star Catalog:        heavens/data/stars.bin + heavens/data/sky_meta.json
  - Typography:          heavens/assets/fonts/EBGaramond.ttf

Usage:
  /Users/bradleyarakaki/Desktop/Pathfindr/output/vintage-relief-blends/_venv/bin/python \
      /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/scripts/build_magic_square_variants.py
"""

from __future__ import annotations

import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
OUT_DIR = REPO_ROOT / "video-studio" / "library" / "magic-squares"
FONT_TTF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"

# ---------------------------------------------------------------------------
# 6 Distinct Canonical Variants (Real Birth Dates + Locked Cardstock Palettes)
# ---------------------------------------------------------------------------
VARIANTS = [
    {
        "id": "ms_01_virgo_archival_rose",
        "title": "Virgo · Archival Rose",
        "theme_role": "Astraea / Female-Facing",
        "preset_ref": "ROSE_AMETHYST (Archival Rose Cardstock)",
        "colorway_name": "Archival Rose Pink",
        "sign": "Virgo",
        "iau_code": "Vir",
        "is_dark": False,
        "foil_finish": "matte_letterpress_copperplate",
        "profile": {
            "label": "Paris, France",
            "locationName": "PARIS, FRANCE",
            "titleLocation": "PARIS",
            "latDeg": 48.8566,
            "lonDeg": 2.3522,
            "dateStr": "1994-09-12",
            "timeStr": "07:20:00",
            "tzOffsetStr": "+02:00",
            "tzLabel": "CEST",
            "timeKnown": True,
        },
        "palette": {
            "bg": "#E5C1C6",
            "hi": "#2F1D22",
            "main": "#3F262D",
            "art": "#331E24",
            "artSec": "#794D46",
            "rule": "#8C5C4A",
            "ruleDim": "#9D6F5D",
            "rx": "#7A343A",
            "grain_std": 2.6,
        },
    },
    {
        "id": "ms_02_leo_obsidian_gold",
        "title": "Leo · Gilded Obsidian 22k Gold",
        "theme_role": "Vedic / Solar",
        "preset_ref": "GILDED_OBSIDIAN",
        "colorway_name": "Gilded Obsidian 22k Gold Foil",
        "sign": "Leo",
        "iau_code": "Leo",
        "is_dark": True,
        "foil_finish": "22k_gold_foil",
        "profile": {
            "label": "Jaipur, India",
            "locationName": "JAIPUR, INDIA",
            "titleLocation": "JAIPUR",
            "latDeg": 26.9124,
            "lonDeg": 75.7873,
            "dateStr": "1992-08-04",
            "timeStr": "06:15:00",
            "tzOffsetStr": "+05:30",
            "tzLabel": "IST",
            "timeKnown": True,
        },
        "palette": {
            "bg": "#0E0E10",
            "hi": "#FADD86",
            "main": "#EEC668",
            "art": "#DFB55B",
            "artSec": "#C29848",
            "rule": "#C7A24F",
            "ruleDim": "#9F7F3C",
            "rx": "#F2C166",
            "grain_std": 2.3,
        },
    },
    {
        "id": "ms_03_taurus_sage_emerald",
        "title": "Taurus · Archival Sage",
        "theme_role": "Pleiades / Yoga / Nature",
        "preset_ref": "CELESTIAL_EMERALD (Archival Sage Cardstock)",
        "colorway_name": "Archival Sage Green",
        "sign": "Taurus",
        "iau_code": "Tau",
        "is_dark": False,
        "foil_finish": "matte_letterpress_copperplate",
        "profile": {
            "label": "Kyoto, Japan",
            "locationName": "KYOTO, JAPAN",
            "titleLocation": "KYOTO",
            "latDeg": 35.0116,
            "lonDeg": 135.7681,
            "dateStr": "1996-05-06",
            "timeStr": "05:40:00",
            "tzOffsetStr": "+09:00",
            "tzLabel": "JST",
            "timeKnown": True,
        },
        "palette": {
            "bg": "#CBD8CD",
            "hi": "#1E3028",
            "main": "#294036",
            "art": "#1E3129",
            "artSec": "#645331",
            "rule": "#7D6538",
            "ruleDim": "#8B764B",
            "rx": "#6C3E2A",
            "grain_std": 2.6,
        },
    },
    {
        "id": "ms_04_pisces_archival_sky",
        "title": "Pisces · Archival Sky",
        "theme_role": "Magi / Ocean / Lunar",
        "preset_ref": "CELESTIAL_SKY (Archival Sky Cardstock)",
        "colorway_name": "Archival Sky Slate Blue",
        "sign": "Pisces",
        "iau_code": "Psc",
        "is_dark": False,
        "foil_finish": "matte_letterpress_copperplate",
        "profile": {
            "label": "Honolulu, Hawaii",
            "locationName": "HONOLULU, HAWAII",
            "titleLocation": "HONOLULU",
            "latDeg": 21.3069,
            "lonDeg": -157.8583,
            "dateStr": "1995-03-03",
            "timeStr": "21:15:00",
            "tzOffsetStr": "-10:00",
            "tzLabel": "HST",
            "timeKnown": True,
        },
        "palette": {
            "bg": "#C6D5E0",
            "hi": "#192738",
            "main": "#24374E",
            "art": "#1B2A3D",
            "artSec": "#665432",
            "rule": "#7C6536",
            "ruleDim": "#8B774B",
            "rx": "#683634",
            "grain_std": 2.6,
        },
    },
    {
        "id": "ms_05_scorpio_dune_tarot",
        "title": "Scorpio · Dune Tarot Parchment",
        "theme_role": "Esoteric / Tarot / Göbekli",
        "preset_ref": "DUNE_TAROT (Warm Parchment Cardstock)",
        "colorway_name": "Dune Tarot Warm Parchment",
        "sign": "Scorpio",
        "iau_code": "Sco",
        "is_dark": False,
        "foil_finish": "matte_letterpress_copperplate",
        "profile": {
            "label": "Alexandria, Egypt",
            "locationName": "ALEXANDRIA, EGYPT",
            "titleLocation": "ALEXANDRIA",
            "latDeg": 31.2001,
            "lonDeg": 29.9187,
            "dateStr": "1993-11-08",
            "timeStr": "22:30:00",
            "tzOffsetStr": "+02:00",
            "tzLabel": "EET",
            "timeKnown": True,
        },
        "palette": {
            "bg": "#E8DBC5",
            "hi": "#2C2119",
            "main": "#3E2F23",
            "art": "#31241B",
            "artSec": "#83632C",
            "rule": "#9E7835",
            "ruleDim": "#AD8A4A",
            "rx": "#7D3624",
            "grain_std": 2.8,
        },
    },
    {
        "id": "ms_06_aquarius_archival_sun",
        "title": "Aquarius · Archival Sun",
        "theme_role": "Precession / Cosmic Rhythm",
        "preset_ref": "ARCHIVAL_SUN (Warm Sepia Cardstock)",
        "colorway_name": "Archival Sun Warm Sepia",
        "sign": "Aquarius",
        "iau_code": "Aqr",
        "is_dark": False,
        "foil_finish": "matte_letterpress_copperplate",
        "profile": {
            "label": "Florence, Italy",
            "locationName": "FLORENCE, ITALY",
            "titleLocation": "FLORENCE",
            "latDeg": 43.7696,
            "lonDeg": 11.2558,
            "dateStr": "1998-02-04",
            "timeStr": "10:45:00",
            "tzOffsetStr": "+01:00",
            "tzLabel": "CET",
            "timeKnown": True,
        },
        "palette": {
            "bg": "#F0E4BE",
            "hi": "#2C2014",
            "main": "#3E2D1C",
            "art": "#302215",
            "artSec": "#785823",
            "rule": "#8D6828",
            "ruleDim": "#9F7C3D",
            "rx": "#783520",
            "grain_std": 2.8,
        },
    },
]

# Foil mask grayscale palette (pure white-on-black for Cycles deboss + metallic foil)
FOIL_MASK_PALETTE = {
    "bg": "#000000",
    "hi": "#FFFFFF",
    "main": "#F2F2F2",
    "art": "#EBEBEB",
    "artSec": "#BDBDBD",
    "rule": "#D8D8D8",
    "ruleDim": "#A8A8A8",
    "rx": "#FFFFFF",
    "grain_std": 0.0,
}

# ---------------------------------------------------------------------------
# Step 1: Extract Canonical Astronomy + Constellation Vectors + SVG Sigils via Node
# ---------------------------------------------------------------------------
NODE_COMPUTE_SCRIPT = r"""
import fs from "node:fs";
import path from "node:path";
import { computeBirthChart } from "./heavens/src/ephemeris/astrology.js";
import { svgBodyGlyph, svgZodiacGlyph } from "./heavens/src/ui/esoteric-glyphs.js";
import {
  buildTeeBirthModel,
  solveConstellationUprightBasis,
} from "./scripts/templates/tee/shared.mjs";

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const VECTORS_JSON = path.resolve("./output/celestial-heavens/data/constellation_sphere_vectors.json");
const STARS_BIN = path.resolve("./heavens/data/stars.bin");
const SKY_META = path.resolve("./heavens/data/sky_meta.json");

const vecDoc = JSON.parse(fs.readFileSync(VECTORS_JSON, "utf8"));
const meta = JSON.parse(fs.readFileSync(SKY_META, "utf8"));
const rawStars = fs.readFileSync(STARS_BIN);
const view = new DataView(rawStars.buffer, rawStars.byteOffset, rawStars.byteLength);
const starCount = view.getUint32(6, true);
const starsByCon = new Map();
let off = 16;
for (let i = 0; i < starCount; i++) {
  const ex = view.getFloat32(off, true);
  const ey = view.getFloat32(off + 4, true);
  const ez = view.getFloat32(off + 8, true);
  const mag = view.getInt16(off + 12, true) * 0.001;
  const conIdx = view.getUint16(off + 16, true);
  const flg = view.getUint16(off + 18, true);
  off += 20;
  let tier = flg & 0x07;
  if (tier < 1 || tier > 6) tier = mag < 1.5 ? 1 : mag < 2.5 ? 2 : mag < 3.5 ? 3 : mag < 4.5 ? 4 : 5;
  if (!starsByCon.has(conIdx)) starsByCon.set(conIdx, []);
  starsByCon.get(conIdx).push({ vec: [ex, ey, ez], mag, tier });
}
for (const l of starsByCon.values()) l.sort((a, b) => a.mag - b.mag);

const vecByIau = new Map(vecDoc.constellations.map((c) => [c.iau_code, c]));
const metaByIau = new Map(meta.constellations.map((c) => [c.iauCode, c]));

// Extract clean V5 copperplate inner SVG sigil (matches magic_square_esoteric_v5.html stroke delicacy)
function extractV5InnerSvg(svgStr, strokeScale = 0.80, minStroke = 0.82) {
  let inner = svgStr
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "")
    .replace(/<defs>[\s\S]*?<\/defs>/gi, "")
    .replace(/filter="[^"]*"/gi, "");
  inner = inner.replace(/stroke-width="([0-9.]+)"/g, (_, num) => {
    const v = Math.max(minStroke, Number(num) * strokeScale);
    return `stroke-width="${v.toFixed(2)}"`;
  });
  return inner;
}

function v5Sigil24(kind, name, mode = "cell") {
  const isFooter = mode === "footer";
  const scale = isFooter ? 1.08 : 0.80;
  const minW = isFooter ? 1.15 : 0.84;

  if (kind === "body" && name === "Sun") {
    const sw = isFooter ? "1.35" : "1.04";
    const rw = isFooter ? "1.18" : "0.90";
    const dw = isFooter ? "1.08" : "0.82";
    return `
      <circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="${sw}"/>
      <circle cx="12" cy="12" r="1.55" fill="currentColor"/>
      <line x1="12" y1="2.2" x2="12" y2="4.4" stroke="currentColor" stroke-width="${rw}" stroke-linecap="round"/>
      <line x1="12" y1="19.6" x2="12" y2="21.8" stroke="currentColor" stroke-width="${rw}" stroke-linecap="round"/>
      <line x1="2.2" y1="12" x2="4.4" y2="12" stroke="currentColor" stroke-width="${rw}" stroke-linecap="round"/>
      <line x1="19.6" y1="12" x2="21.8" y2="12" stroke="currentColor" stroke-width="${rw}" stroke-linecap="round"/>
      <line x1="5.1" y1="5.1" x2="6.6" y2="6.6" stroke="currentColor" stroke-width="${dw}" stroke-linecap="round"/>
      <line x1="17.4" y1="17.4" x2="18.9" y2="18.9" stroke="currentColor" stroke-width="${dw}" stroke-linecap="round"/>
      <line x1="18.9" y1="5.1" x2="17.4" y2="6.6" stroke="currentColor" stroke-width="${dw}" stroke-linecap="round"/>
      <line x1="6.6" y1="17.4" x2="5.1" y2="18.9" stroke="currentColor" stroke-width="${dw}" stroke-linecap="round"/>
    `;
  }
  if (kind === "body" && name === "Moon") {
    const sw = isFooter ? "1.32" : "1.01";
    return `
      <path d="M16.2 4.6 A8.2 8.2 0 1 0 16.2 19.4 A6.7 6.7 0 1 1 16.2 4.6 Z" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linejoin="round"/>
      <polygon points="17.0,9.0 17.7,11.1 19.8,11.8 17.7,12.5 17.0,14.6 16.3,12.5 14.2,11.8 16.3,11.1" fill="currentColor"/>
    `;
  }
  const raw = kind === "body"
    ? svgBodyGlyph(name, { size: 24, glowing: false })
    : svgZodiacGlyph(name, { size: 24, glowing: false });
  return extractV5InnerSvg(raw, scale, minW);
}

// Precompute all needed sigils (cell + footer weights)
const ALL_BODIES = [
  "Sun", "Moon", "Ascendant", "Midheaven",
  "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
  "Retrograde",
];
const ALL_SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];

const sigils = { cell: { body: {}, sign: {} }, footer: { body: {}, sign: {} } };
for (const b of ALL_BODIES) {
  sigils.cell.body[b] = v5Sigil24("body", b, "cell");
  sigils.footer.body[b] = v5Sigil24("body", b, "footer");
}
for (const s of ALL_SIGNS) {
  sigils.cell.sign[s] = v5Sigil24("sign", s, "cell");
  sigils.footer.sign[s] = v5Sigil24("sign", s, "footer");
}

const outVariants = [];
for (const v of input.variants) {
  const chart = computeBirthChart(v.profile);
  const model = buildTeeBirthModel(v.profile, chart);

  // Verify Sun sign matches target sign strictly!
  if (model.sunSign !== v.sign) {
    throw new Error(`Variant ${v.id} expected Sun in ${v.sign}, computed ${model.sunSign}`);
  }

  const conVec = vecByIau.get(v.iau_code);
  const conMeta = metaByIau.get(v.iau_code);
  if (!conVec || !conMeta) {
    throw new Error(`Missing constellation vector/meta for ${v.iau_code}`);
  }
  const { proj, phiDeg } = solveConstellationUprightBasis(conVec);
  const strokes = conVec.strokes.map((st) => ({
    weight: st.weight,
    pts: st.points.map((pt) => proj(pt)),
  }));

  // Compute stroke envelope to filter nearby defining stars
  let uMin = Infinity, uMax = -Infinity, wMin = Infinity, wMax = -Infinity;
  for (const st of strokes) {
    for (const [u, w] of st.pts) {
      if (u < uMin) uMin = u;
      if (u > uMax) uMax = u;
      if (w < wMin) wMin = w;
      if (w > wMax) wMax = w;
    }
  }
  const spanU = Math.max(0.05, uMax - uMin);
  const spanW = Math.max(0.05, wMax - wMin);
  const padU = spanU * 0.14;
  const padW = spanW * 0.14;

  const allStars = starsByCon.get(conMeta.entityIndex) || [];
  let stars = allStars.filter((s) => s.mag <= 4.15);
  if (stars.length < 7) stars = allStars.filter((s) => s.mag <= 4.65);
  if (stars.length < 5) stars = allStars.filter((s) => s.mag <= 5.20);

  const keptStars = [];
  for (const s of stars) {
    const [u, w] = proj(s.vec);
    if (u >= uMin - padU && u <= uMax + padU && w >= wMin - padW && w <= wMax + padW) {
      keptStars.push({ u, w, mag: s.mag, tier: s.tier });
      if (keptStars.length >= 18) break;
    }
  }

  outVariants.push({
    id: v.id,
    sunSign: model.sunSign,
    sunIauCode: model.sunIauCode,
    moonSign: model.moonSign,
    risingSign: model.risingSign,
    mcSign: model.mcSign,
    romanEpoch: model.romanEpoch,
    lstHeader: model.lstHeader,
    lstDeg: Number(chart.timeState.lstDeg.toFixed(4)),
    magicSquareCells: model.magicSquareCells,
    ephemerisRows: model.ephemerisRows,
    elementTally: model.elementTally,
    constellation: {
      iauCode: v.iau_code,
      name: conMeta.name,
      entityIndex: conMeta.entityIndex,
      phiDeg: Number(phiDeg.toFixed(2)),
      strokes,
      stars: keptStars,
    },
  });
}

process.stdout.write(JSON.stringify({ sigils, variants: outVariants }));
"""


def compute_canonical_astro_data() -> dict:
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", NODE_COMPUTE_SCRIPT],
        cwd=str(REPO_ROOT),
        input=json.dumps({"variants": VARIANTS}),
        text=True,
        capture_output=True,
        check=True,
    )
    return json.loads(proc.stdout)


# ---------------------------------------------------------------------------
# Step 2: Star Polygon & Radially-Fitted Constellation Sanctum SVG Builders
# ---------------------------------------------------------------------------
def star_polygon_svg_points(tier: int, cx: float, cy: float, r_outer: float) -> str:
    pts: list[tuple[float, float]] = []
    if tier == 1:
        for i in range(16):
            ang = math.pi * 0.5 + (i * math.pi) / 8.0
            r = (r_outer if ((i >> 1) % 2 == 0) else r_outer * 0.73) if (i % 2 == 0) else r_outer * 0.31
            pts.append((cx + r * math.cos(ang), cy - r * math.sin(ang)))
    elif tier == 2:
        for i in range(12):
            ang = math.pi * 0.5 + (i * math.pi) / 6.0
            r = r_outer if (i % 2 == 0) else r_outer * 0.29
            pts.append((cx + r * math.cos(ang), cy - r * math.sin(ang)))
    elif tier == 3:
        for ray in range(4):
            a0 = math.pi * 0.5 + ray * (math.pi * 0.5)
            a_next = a0 + math.pi * 0.5
            a_mid = 0.5 * (a0 + a_next)
            a_q1 = a0 + 0.18 * (math.pi * 0.5)
            a_q3 = a_next - 0.18 * (math.pi * 0.5)
            pts.append((cx + r_outer * math.cos(a0), cy - r_outer * math.sin(a0)))
            pts.append((cx + r_outer * 0.38 * math.cos(a_q1), cy - r_outer * 0.38 * math.sin(a_q1)))
            pts.append((cx + r_outer * 0.26 * math.cos(a_mid), cy - r_outer * 0.26 * math.sin(a_mid)))
            pts.append((cx + r_outer * 0.38 * math.cos(a_q3), cy - r_outer * 0.38 * math.sin(a_q3)))
    elif tier == 4:
        for i in range(8):
            ang = math.pi * 0.5 + (i * math.pi) / 4.0
            r = r_outer if (i % 2 == 0) else r_outer * 0.34
            pts.append((cx + r * math.cos(ang), cy - r * math.sin(ang)))
    else:
        for i in range(8):
            ang = (2.0 * math.pi * i) / 8.0
            pts.append((cx + r_outer * math.cos(ang), cy - r_outer * math.sin(ang)))
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)


def compute_min_enclosing_center(points: list[tuple[float, float]]) -> tuple[float, float, float]:
    """Compute a tight circular center (uc, wc) and radius via iterative farthest-point descent."""
    if not points:
        return 0.0, 0.0, 1.0
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    step = max(max(xs) - min(xs), max(ys) - min(ys), 1e-4) * 0.25
    for _ in range(180):
        # Find farthest point from (cx, cy)
        best_d2 = -1.0
        fx, fy = cx, cy
        for px, py in points:
            d2 = (px - cx) ** 2 + (py - cy) ** 2
            if d2 > best_d2:
                best_d2 = d2
                fx, fy = px, py
        d = math.sqrt(max(best_d2, 1e-12))
        cx += (fx - cx) / d * step
        cy += (fy - cy) / d * step
        step *= 0.96
    max_r = max(math.hypot(px - cx, py - cy) for px, py in points)
    return cx, cy, max(max_r, 1e-4)


def build_constellation_sanctum_svg(con_data: dict, palette: dict, uid_suffix: str, is_light: bool) -> str:
    """
    Build the exact V5 copperplate constellation engraving + 5-tier stars + knockout mask,
    radially fitted STRICTLY inside the 72-tick vernier sanctum inner circle (r=284) at (800, 940)
    with >= 20px breathing room so ZERO strokes or star rays ever touch or clip the ring!
    """
    cx_px, cy_px = 800.0, 940.0
    safe_radius_px = 262.0  # Inner vernier ring is r=284 -> guaranteed >= 22px radial margin!

    strokes = con_data["strokes"]
    raw_stars = [dict(s) for s in con_data["stars"]]

    # If a constellation has no Tier 1-3 stars (e.g. Pisces whose brightest is mag 3.62),
    # visually promote its 3 brightest defining stars to Tier 3 so it carries clear focal starbursts
    # while keeping exact real Hipparcos positions & magnitudes.
    has_bright = any(s["tier"] <= 3 for s in raw_stars)
    if not has_bright and raw_stars:
        raw_stars.sort(key=lambda s: s["mag"])
        for s in raw_stars[:3]:
            s["visual_tier"] = 3
        for s in raw_stars[3:]:
            s["visual_tier"] = s["tier"]
    else:
        for s in raw_stars:
            s["visual_tier"] = s["tier"]

    all_pts: list[tuple[float, float]] = []
    for st in strokes:
        for u, w in st["pts"]:
            all_pts.append((u, w))
    for s in raw_stars:
        all_pts.append((s["u"], s["w"]))

    uc, wc, max_r = compute_min_enclosing_center(all_pts)

    # First pass scale, then verify star outer radii also stay strictly inside r <= 270
    tier_r = {1: 31.0, 2: 24.5, 3: 17.0, 4: 11.0, 5: 6.5}
    scale = safe_radius_px / max_r

    # Refine scale so even the outermost star ray tip stays inside r <= 270 (14px inside r=284 ring)
    max_star_reach = 0.0
    for s in raw_stars:
        r_dist = math.hypot(s["u"] - uc, s["w"] - wc) * scale
        sr = tier_r.get(s["visual_tier"], 9.0)
        if s["visual_tier"] == 2:
            sr *= 1.05 if s["mag"] < 1.75 else 0.94
        if r_dist + sr > max_star_reach:
            max_star_reach = r_dist + sr
    if max_star_reach > 270.0:
        scale *= 270.0 / max_star_reach

    def to_px(u: float, w: float) -> tuple[float, float]:
        return (cx_px + (u - uc) * scale, cy_px - (w - wc) * scale)

    mask_id = f"con-ko-{con_data['iauCode'].lower()}-{uid_suffix}"

    ko_circles = []
    for s in raw_stars:
        vt = s["visual_tier"]
        if vt <= 3:
            sx, sy = to_px(s["u"], s["w"])
            sr = tier_r.get(vt, 17.0)
            if vt == 2:
                sr *= 1.05 if s["mag"] < 1.75 else 0.94
            ko_circles.append(
                f'<circle cx="{sx:.1f}" cy="{sy:.1f}" r="{sr * 0.78:.1f}" fill="black"/>'
            )

    # Slightly crisper copperplate weights on light paper so fine engravings hold at 1000x1400
    w_prim = 2.35 if is_light else 2.15
    w_sec = 0.96 if is_light else 0.82

    stroke_paths = []
    for st in strokes:
        is_prim = st["weight"] == "primary_contour"
        d_parts = []
        for idx, (u, w) in enumerate(st["pts"]):
            px, py = to_px(u, w)
            d_parts.append(f"{'M' if idx == 0 else 'L'}{px:.1f} {py:.1f}")
        d_str = " ".join(d_parts)
        color = palette["art"] if is_prim else palette["artSec"]
        sw = w_prim if is_prim else w_sec
        stroke_paths.append(
            f'<path d="{d_str}" fill="none" stroke="{color}" stroke-width="{sw:.2f}" '
            f'stroke-linecap="round" stroke-linejoin="round"/>'
        )

    # Draw fainter stars underneath brighter starbursts
    star_polys = []
    for s in sorted(raw_stars, key=lambda x: -x["mag"]):
        vt = s["visual_tier"]
        sx, sy = to_px(s["u"], s["w"])
        sr = tier_r.get(vt, 9.0)
        if vt == 2:
            sr *= 1.05 if s["mag"] < 1.75 else 0.94
        fill = palette["hi"] if vt <= 2 else palette["main"]
        star_polys.append(
            f'<polygon points="{star_polygon_svg_points(vt, sx, sy, sr)}" fill="{fill}"/>'
        )

    return f"""
    <defs>
      <mask id="{mask_id}">
        <rect x="478" y="618" width="644" height="644" fill="white"/>
        {"".join(ko_circles)}
      </mask>
    </defs>
    <g mask="url(#{mask_id})">
      {"".join(stroke_paths)}
    </g>
    <g>
      {"".join(star_polys)}
    </g>
    """


# ---------------------------------------------------------------------------
# Step 3: Build Exact V5 Esoteric Copperplate Magic Square Inner SVG
# ---------------------------------------------------------------------------
def build_magic_square_inner_svg(
    astro: dict,
    sigils: dict,
    palette: dict,
    uid_suffix: str,
    is_light: bool,
    is_mask: bool = False,
) -> str:
    """
    Returns the exact inner SVG elements in V5 canonical coordinate space:
    viewBox="70 210 1460 1460", outer frame x=100..1500, y=240..1640,
    4x4 grid x=128..1472, y=268..1612 (cell=336), central 2x2 sanctum (800, 940).
    """
    sw_outer = 2.65 if is_light else 2.30
    sw_grid = 1.08 if is_light else 0.82
    sw_inner = 1.00 if is_light else 0.82
    vernier_op = 0.82 if (is_light or is_mask) else 0.72

    # Corner 4-point stars
    corner_stars = "".join(
        f'<polygon points="{star_polygon_svg_points(4, x, y, 20.0)}" fill="{palette["hi"]}"/>'
        for x, y in [(100.0, 240.0), (1500.0, 240.0), (100.0, 1640.0), (1500.0, 1640.0)]
    )

    # 72-tick vernier sanctum ticks (exact 5° increments around (800, 940))
    vernier_ticks = []
    for i in range(72):
        ang = math.radians(i * 5.0)
        ca, sa = math.cos(ang), math.sin(ang)
        if i % 6 == 0:
            r1, r2, tw, op = 286.0, 310.0, (1.45 if is_light else 1.30), 0.88
        elif i % 3 == 0:
            r1, r2, tw, op = 291.0, 304.0, (0.95 if is_light else 0.75), (0.62 if is_light else 0.45)
        else:
            r1, r2, tw, op = 295.0, 304.0, (0.90 if is_light else 0.75), (0.58 if is_light else 0.45)
        x1, y1 = 800.0 + r1 * ca, 940.0 + r1 * sa
        x2, y2 = 800.0 + r2 * ca, 940.0 + r2 * sa
        vernier_ticks.append(
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
            f'stroke="{palette["rule"]}" stroke-width="{tw:.2f}" opacity="{op:.2f}"/>'
        )

    # 8 esoteric grid-intersection diamonds
    grid_diamonds = "".join(
        f'<polygon points="{x},{y-7} {x+7},{y} {x},{y+7} {x-7},{y}" fill="{palette["hi"]}"/>'
        for x, y in [
            (464, 604), (800, 604), (1136, 604),
            (464, 940), (1136, 940),
            (464, 1276), (800, 1276), (1136, 1276),
        ]
    )

    # Central radially-fitted constellation engraving + defining stars
    sanctum_svg = build_constellation_sanctum_svg(
        astro["constellation"], palette, uid_suffix, is_light
    )

    # 12 perimeter cells
    gx0, gy0, cell = 128, 268, 336
    cells_svg = []
    for item in astro["magicSquareCells"]:
        x = gx0 + item["col"] * cell
        y = gy0 + item["row"] * cell
        cx = x + cell // 2  # +168

        lum_ring = (
            f'<rect x="{x + 12}" y="{y + 12}" width="{cell - 24}" height="{cell - 24}" '
            f'fill="none" stroke="{palette["ruleDim"]}" stroke-width="{sw_inner:.2f}" stroke-dasharray="6 8"/>'
            if item.get("isLuminary")
            else ""
        )
        house_svg = (
            f'<text x="{x + 26}" y="{y + 52}" fill="{palette["rule"]}" '
            f'font-family="EB Garamond, Georgia, serif" font-size="28" font-weight="400" '
            f'letter-spacing="3">{item["house"]}</text>'
            if item.get("house")
            else ""
        )
        rx_svg = (
            f'<g transform="translate({x + cell - 60}, {y + 26}) scale(1.65)" color="{palette["rx"]}">'
            f'{sigils["cell"]["body"]["Retrograde"]}</g>'
            if item.get("rx")
            else ""
        )
        body_svg = sigils["cell"]["body"][item["body"]]
        sign_svg = sigils["cell"]["sign"][item["sign"]]

        cells_svg.append(f"""
        <g>
          {lum_ring}
          {house_svg}
          {rx_svg}
          <g transform="translate({cx - 106}, {y + 94}) scale(3.75)" color="{palette["hi"]}">
            {body_svg}
          </g>
          <polygon points="{cx},{y + 130} {cx + 7},{y + 137} {cx},{y + 144} {cx - 7},{y + 137}" fill="{palette["rule"]}"/>
          <g transform="translate({cx + 20}, {y + 97}) scale(3.65)" color="{palette["main"]}">
            {sign_svg}
          </g>
          <text x="{cx}" y="{y + 292}" text-anchor="middle" fill="{palette["hi"]}"
                font-family="EB Garamond, Georgia, serif" font-size="47" font-weight="400"
                letter-spacing="5">{item["deg"]}</text>
        </g>
        """)

    return f"""
    <!-- Outer Double-Hairline Magic Square Frame -->
    <rect x="100" y="240" width="1400" height="1400" fill="none" stroke="{palette["main"]}" stroke-width="{sw_outer:.2f}"/>
    <rect x="128" y="268" width="1344" height="1344" fill="none" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    {corner_stars}

    <!-- 4x4 Grid Dividers -->
    <line x1="128" y1="604" x2="1472" y2="604" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    <line x1="128" y1="1276" x2="1472" y2="1276" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    <line x1="128" y1="940" x2="464" y2="940" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    <line x1="1136" y1="940" x2="1472" y2="940" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    <line x1="464" y1="268" x2="464" y2="1612" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    <line x1="1136" y1="268" x2="1136" y2="1612" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    <line x1="800" y1="268" x2="800" y2="604" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>
    <line x1="800" y1="1276" x2="800" y2="1612" stroke="{palette["rule"]}" stroke-width="{sw_grid:.2f}"/>

    <!-- 72-Tick Vernier Sanctum & Hermetic Rays -->
    <g opacity="{vernier_op:.2f}">
      <circle cx="800" cy="940" r="306" fill="none" stroke="{palette["rule"]}" stroke-width="{1.35 if is_light else 1.15:.2f}"/>
      <circle cx="800" cy="940" r="284" fill="none" stroke="{palette["ruleDim"]}" stroke-width="{1.05 if is_light else 0.85:.2f}"/>
      {"".join(vernier_ticks)}
      <line x1="478" y1="618" x2="584" y2="724" stroke="{palette["ruleDim"]}" stroke-width="{1.05 if is_light else 0.90:.2f}" opacity="0.70"/>
      <line x1="1122" y1="618" x2="1016" y2="724" stroke="{palette["ruleDim"]}" stroke-width="{1.05 if is_light else 0.90:.2f}" opacity="0.70"/>
      <line x1="478" y1="1262" x2="584" y2="1156" stroke="{palette["ruleDim"]}" stroke-width="{1.05 if is_light else 0.90:.2f}" opacity="0.70"/>
      <line x1="1122" y1="1262" x2="1016" y2="1156" stroke="{palette["ruleDim"]}" stroke-width="{1.05 if is_light else 0.90:.2f}" opacity="0.70"/>
      <polygon points="800,624 805,634 800,644 795,634" fill="{palette["main"]}"/>
      <polygon points="800,1236 805,1246 800,1256 795,1246" fill="{palette["main"]}"/>
      <polygon points="484,940 494,935 504,940 494,945" fill="{palette["main"]}"/>
      <polygon points="1096,940 1106,935 1116,940 1106,945" fill="{palette["main"]}"/>
      {grid_diamonds}
    </g>

    <!-- Inner Sanctum Double Hairline + Dashed Celestial Ring -->
    <rect x="478" y="618" width="644" height="644" fill="none" stroke="{palette["ruleDim"]}" stroke-width="{sw_inner:.2f}"/>
    <circle cx="800" cy="940" r="295.68" fill="none" stroke="{palette["ruleDim"]}" stroke-width="{sw_inner:.2f}" stroke-dasharray="5 7"/>

    <!-- Constellation Engraving & Defining Stars -->
    {sanctum_svg}

    <!-- 12 Natal Placement Cells -->
    {"".join(cells_svg)}
    """


def wrap_html(svg_body: str, width: int, height: int, bg_hex: str, font_url: str) -> str:
    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<style>
  @font-face {{
    font-family: "EB Garamond";
    src: url("{font_url}") format("truetype");
    font-weight: 400 600;
    font-style: normal;
  }}
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  html, body {{ width: {width}px; height: {height}px; background: {bg_hex}; overflow: hidden; }}
  svg {{ display: block; width: {width}px; height: {height}px; }}
</style>
</head>
<body>{svg_body}</body>
</html>"""


def build_square_html(variant: dict, astro: dict, sigils: dict, font_url: str) -> str:
    pal = variant["palette"]
    inner = build_magic_square_inner_svg(
        astro, sigils, pal, uid_suffix=f"sq-{variant['id']}", is_light=not variant["is_dark"]
    )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="70 210 1460 1460" width="1460" height="1460">'
        f'<rect x="70" y="210" width="1460" height="1460" fill="{pal["bg"]}"/>'
        f"{inner}"
        f"</svg>"
    )
    return wrap_html(svg, 1460, 1460, pal["bg"], font_url)


def build_tarot_back_html(
    variant: dict,
    astro: dict,
    sigils: dict,
    font_url: str,
    is_mask: bool = False,
) -> str:
    """
    Exact 1000x1400 5x7" Tarot Back matching `tarot_5x7_v5_back_goldfoil.png`:
      - Outer rounded double-hairline frame (x=24.5..975.5, y=24.5..1375.5, rx=28 / 20) + 4 corner diamonds
      - Top centered hairline-diamond-hairline ornament (y=89)
      - Embedded V5 Magic Square (outer square frame y=138.5..949.5, x=94.5..905.5)
      - Bottom EPHEMERIS NATALIS · LST XXH XXM 3x4 table (y=1096..1290, x=165..835)
    """
    pal = FOIL_MASK_PALETTE if is_mask else variant["palette"]
    is_light = False if is_mask else (not variant["is_dark"])
    uid_suf = f"{'msk' if is_mask else 'tb'}-{variant['id']}"

    ms_inner = build_magic_square_inner_svg(
        astro, sigils, pal, uid_suffix=uid_suf, is_light=is_light, is_mask=is_mask
    )

    # Exact scale mapping viewBox="70 210 1460 1460" onto 1000x1400 tarot back
    # Outer square (100..1500, 240..1640) maps to (94.5..905.5, 138.5..949.5)
    ms_scale = 811.0 / 1400.0  # 0.579285714
    ms_tx = 94.5 - 100.0 * ms_scale
    ms_ty = 138.5 - 240.0 * ms_scale

    # Outer border stroke weights
    sw_b1 = 1.85 if is_light else 1.65
    sw_b2 = 0.95 if is_light else 0.85
    sw_ep = 1.00 if is_light else 0.85

    # Corner diamonds inside inner rounded frame
    corner_diamonds = "".join(
        f'<polygon points="{x},{y-6} {x+6},{y} {x},{y+6} {x-6},{y}" fill="{pal["hi"]}"/>'
        for x, y in [(50, 50), (950, 50), (50, 1350), (950, 1350)]
    )

    # Bottom EPHEMERIS NATALIS 3x4 grid (exact 4 columns x 3 rows matching V5 tarot back)
    col_xs = [212, 366, 520, 674]
    row_ys = [1166, 1212, 1258]

    ep_items_svg = []
    for r_idx, row in enumerate(astro["ephemerisRows"]):
        ry = row_ys[r_idx]
        for c_idx, it in enumerate(row):
            rx_x = col_xs[c_idx]
            body_g = sigils["footer"]["body"][it["body"]]
            sign_g = sigils["footer"]["sign"][it["sign"]]

            # Right tag: Rx glyph if retrograde, else Roman house numeral
            if it.get("rx"):
                right_tag = (
                    f'<g transform="translate({rx_x + 109}, {ry - 15}) scale(0.76)" color="{pal["rx"]}">'
                    f'{sigils["footer"]["body"]["Retrograde"]}</g>'
                )
            elif it.get("house"):
                right_tag = (
                    f'<text x="{rx_x + 111}" y="{ry - 1}" fill="{pal["rule"]}" '
                    f'font-family="EB Garamond, Georgia, serif" font-size="11.5" font-weight="400" '
                    f'letter-spacing="1.2">{it["house"]}</text>'
                )
            else:
                right_tag = ""

            ep_items_svg.append(f"""
            <g>
              <g transform="translate({rx_x}, {ry - 17}) scale(0.90)" color="{pal["hi"]}">{body_g}</g>
              <g transform="translate({rx_x + 25}, {ry - 16.5}) scale(0.86)" color="{pal["main"]}">{sign_g}</g>
              <text x="{rx_x + 51}" y="{ry + 1}" fill="{pal["hi"]}"
                    font-family="EB Garamond, Georgia, serif" font-size="16.5" font-weight="400"
                    letter-spacing="1.0">{it["deg"]}</text>
              {right_tag}
            </g>
            """)

    ep_header = f"EPHEMERIS NATALIS  \u00b7  {astro['lstHeader']}"

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1400" width="1000" height="1400">
      <rect x="0" y="0" width="1000" height="1400" fill="{pal["bg"]}"/>

      <!-- Outer Rounded Tarot Double Frame -->
      <rect x="24.5" y="24.5" width="951" height="1351" rx="28" ry="28"
            fill="none" stroke="{pal["main"]}" stroke-width="{sw_b1:.2f}"/>
      <rect x="35" y="35" width="930" height="1330" rx="20" ry="20"
            fill="none" stroke="{pal["rule"]}" stroke-width="{sw_b2:.2f}"/>
      {corner_diamonds}

      <!-- Top Header Ornament -->
      <line x1="260" y1="89" x2="478" y2="89" stroke="{pal["rule"]}" stroke-width="{sw_b2:.2f}"/>
      <polygon points="500,81.5 507.5,89 500,96.5 492.5,89" fill="{pal["hi"]}"/>
      <line x1="522" y1="89" x2="740" y2="89" stroke="{pal["rule"]}" stroke-width="{sw_b2:.2f}"/>

      <!-- Embedded V5 Esoteric Magic Square -->
      <g transform="translate({ms_tx:.4f}, {ms_ty:.4f}) scale({ms_scale:.6f})">
        {ms_inner}
      </g>

      <!-- Bottom EPHEMERIS NATALIS Table -->
      <g>
        <polygon points="500,1090 505,1095 500,1100 495,1095" fill="{pal["hi"]}"/>
        <line x1="165" y1="1096" x2="486" y2="1096" stroke="{pal["rule"]}" stroke-width="{sw_ep:.2f}"/>
        <line x1="514" y1="1096" x2="835" y2="1096" stroke="{pal["rule"]}" stroke-width="{sw_ep:.2f}"/>

        <text x="500" y="1121" text-anchor="middle" fill="{pal["main"]}"
              font-family="EB Garamond, Georgia, serif" font-size="16" font-weight="400"
              letter-spacing="4.6">{ep_header}</text>

        <line x1="165" y1="1133" x2="835" y2="1133" stroke="{pal["rule"]}" stroke-width="{sw_ep:.2f}"/>

        <!-- Row Dividers -->
        <line x1="205" y1="1186.5" x2="795" y2="1186.5" stroke="{pal["ruleDim"]}" stroke-width="0.80" opacity="0.82"/>
        <line x1="205" y1="1233" x2="795" y2="1233" stroke="{pal["ruleDim"]}" stroke-width="0.80" stroke-dasharray="2.5 5.5" opacity="0.72"/>

        {"".join(ep_items_svg)}

        <line x1="165" y1="1290" x2="835" y2="1290" stroke="{pal["rule"]}" stroke-width="{sw_ep:.2f}"/>
      </g>
    </svg>"""

    return wrap_html(svg, 1000, 1400, pal["bg"], font_url)


# ---------------------------------------------------------------------------
# Step 4: Batch Rasterization via Headless Chromium (Playwright)
# ---------------------------------------------------------------------------
NODE_RASTER_SCRIPT = r"""
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const jobs = JSON.parse(fs.readFileSync(0, "utf8"));

function loadChromium() {
  for (const cand of [
    "playwright",
    "/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright",
  ]) {
    try {
      const pw = require(cand);
      if (pw?.chromium) return pw.chromium;
    } catch {}
  }
  throw new Error("Playwright chromium not found.");
}

function resolveExe(chromium) {
  const cands = [
    process.env.CHROME_EXECUTABLE_PATH,
    (() => { try { return chromium.executablePath(); } catch { return null; } })(),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  for (const exe of cands) {
    if (fs.existsSync(exe)) return { executablePath: exe };
  }
  return { channel: "chrome" };
}

const fontBytes = fs.readFileSync(jobs.fontPath);
const server = http.createServer((req, res) => {
  if (req.url === "/EBGaramond.ttf") {
    res.writeHead(200, { "Content-Type": "font/ttf", "Access-Control-Allow-Origin": "*" });
    res.end(fontBytes);
    return;
  }
  res.writeHead(404);
  res.end("Not Found");
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const fontUrl = `http://127.0.0.1:${port}/EBGaramond.ttf`;

const chromium = loadChromium();
const browser = await chromium.launch({
  ...resolveExe(chromium),
  headless: true,
});

try {
  for (const item of jobs.items) {
    const html = fs.readFileSync(item.htmlPath, "utf8").replaceAll("__FONT_URL__", fontUrl);
    const page = await browser.newPage({
      viewport: { width: item.width, height: item.height },
      deviceScaleFactor: 1,
    });
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      const loaded = [...document.fonts].some((f) => f.family.includes("EB Garamond") && f.status === "loaded");
      if (!loaded) throw new Error("EB Garamond failed to load in headless Chromium!");
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await page.screenshot({ path: item.pngPath, type: "png" });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify({ rendered: jobs.items.length }));
"""


def apply_tactile_cotton_grain(
    png_path: Path,
    seed: int,
    grain_std: float,
    is_dark: bool,
    keep_rgba: bool = False,
) -> None:
    """
    Bake subtle museum-grade archival cotton-rag paper texture (matching V5 tarot cardstock
    std ~2.3-2.8) so cardstock albedos feel tactile and organic rather than flat CSS color.
    """
    im = Image.open(png_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    rng = np.random.default_rng(seed)

    # Fine cotton fiber micro-grain + very gentle low-frequency paper cloud
    fine = rng.normal(0.0, grain_std * 0.78, size=(h, w, 1)).astype(np.float32)
    coarse_small = rng.normal(0.0, grain_std * 0.55, size=(max(8, h // 12), max(8, w // 12), 1)).astype(np.float32)
    coarse_im = Image.fromarray(
        np.clip(coarse_small[:, :, 0] * 10.0 + 128.0, 0, 255).astype(np.uint8), mode="L"
    ).resize((w, h), Image.Resampling.BICUBIC)
    coarse = (np.asarray(coarse_im, dtype=np.float32)[:, :, None] - 128.0) / 10.0

    # Subtle warm/cool paper fiber anisotropy
    chroma_jitter = rng.normal(0.0, grain_std * 0.16, size=(h, w, 3)).astype(np.float32)

    out = arr + fine + coarse + chroma_jitter

    # Subtle diagonal gold sheen on Gilded Obsidian foil strokes (matches V5 goldfoil proof)
    if is_dark:
        lum = arr.mean(axis=2, keepdims=True)
        foil_w = np.clip((lum - 30.0) / 140.0, 0.0, 1.0)
        yy, xx = np.mgrid[0:h, 0:w]
        diag = (xx / float(w)) * 0.65 + (yy / float(h)) * 0.35
        sheen = (np.sin(diag * math.pi * 2.2 - 0.6) * 10.0 + 4.0)[:, :, None]
        out = out + foil_w * sheen

    out_u8 = np.clip(np.rint(out), 0, 255).astype(np.uint8)
    final_im = Image.fromarray(out_u8, mode="RGB")
    if keep_rgba:
        final_im = final_im.convert("RGBA")
    final_im.save(png_path, format="PNG", optimize=True)


def finalize_foil_mask(png_path: Path) -> None:
    """Ensure FOIL_MASK is pure 8-bit grayscale (`L`) with crisp black (0) background."""
    im = Image.open(png_path).convert("L")
    arr = np.asarray(im, dtype=np.uint8)
    # Clamp tiny anti-alias dust < 6 to pure 0 so background is strictly 0.0 in Cycles
    arr = np.where(arr < 6, 0, arr).astype(np.uint8)
    Image.fromarray(arr, mode="L").save(png_path, format="PNG", optimize=True)


# ---------------------------------------------------------------------------
# Step 5: Build 6-Panel Visual QA Contact Sheet
# ---------------------------------------------------------------------------
def build_qa_contact_sheet(variants: list[dict], astro_by_id: dict, out_path: Path) -> None:
    card_w, card_h = 600, 840
    cols, rows = 3, 2
    pad = 44
    header_h = 88
    footer_h = 58
    top_banner = 88

    total_w = pad + cols * (card_w + pad)
    total_h = top_banner + pad + rows * (card_h + header_h + footer_h + pad)

    sheet = Image.new("RGB", (total_w, total_h), (24, 24, 27))
    draw = ImageDraw.Draw(sheet)

    try:
        f_banner = ImageFont.truetype(str(FONT_TTF), 32)
        f_title = ImageFont.truetype(str(FONT_TTF), 23)
        f_sub = ImageFont.truetype(str(FONT_TTF), 17)
        f_meta = ImageFont.truetype(str(FONT_TTF), 15)
    except Exception:
        f_banner = f_title = f_sub = f_meta = ImageFont.load_default()

    draw.text(
        (pad, 28),
        "PATHFINDR · MAGIC SQUARE MULTI-COLORWAY & MULTI-SIGN TAROT FACTORY (6 VARIANTS · V5 COPPERPLATE)",
        fill=(242, 224, 182),
        font=f_banner,
    )
    draw.line([(pad, top_banner - 8), (total_w - pad, top_banner - 8)], fill=(120, 104, 72), width=2)

    for idx, v in enumerate(variants):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * (card_w + pad)
        y0 = top_banner + pad + r * (card_h + header_h + footer_h + pad)
        a = astro_by_id[v["id"]]

        # Header strip above card (cleanly constrained to card_w=600px)
        draw.text((x0, y0), f"{idx + 1}. {v['title']}", fill=(246, 232, 198), font=f_title)
        draw.text(
            (x0, y0 + 32),
            f"{v['id']}  ·  {v['palette']['bg']}",
            fill=(164, 152, 128),
            font=f_sub,
        )
        draw.text(
            (x0, y0 + 54),
            f"{v['profile']['dateStr']} · {v['profile']['label']} · {v['colorway_name']}",
            fill=(196, 190, 178),
            font=f_sub,
        )

        # Card image
        card_im = Image.open(OUT_DIR / f"{v['id']}_tarot_back.png").convert("RGB")
        card_im = card_im.resize((card_w, card_h), Image.Resampling.LANCZOS)
        sheet.paste(card_im, (x0, y0 + header_h))

        # Thin border around card for dark Obsidian visibility
        draw.rectangle(
            [x0 - 1, y0 + header_h - 1, x0 + card_w, y0 + header_h + card_h],
            outline=(92, 86, 74),
            width=1,
        )

        # Footer astronomical summary
        sun_cell = a["magicSquareCells"][0]
        moon_cell = a["magicSquareCells"][1]
        asc_cell = a["magicSquareCells"][2]
        rx_bodies = [x["body"] for x in a["magicSquareCells"] if x.get("rx")]
        rx_str = ", ".join(rx_bodies) if rx_bodies else "None"
        draw.text(
            (x0, y0 + header_h + card_h + 10),
            f"Sun {sun_cell['sign']} {sun_cell['deg']} · Moon {moon_cell['sign']} {moon_cell['deg']} · ASC {asc_cell['sign']}",
            fill=(212, 204, 184),
            font=f_meta,
        )
        draw.text(
            (x0, y0 + header_h + card_h + 29),
            f"LST: {a['lstHeader']} · Retrograde: {rx_str}",
            fill=(164, 156, 138),
            font=f_meta,
        )

    sheet.save(out_path, format="PNG", optimize=True)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print("[1/4] Computing 6 canonical birth charts, upright constellation vectors & V5 glyphs via Node...")
    astro_payload = compute_canonical_astro_data()
    sigils = astro_payload["sigils"]
    astro_by_id = {v["id"]: v for v in astro_payload["variants"]}

    raster_jobs = []
    with tempfile.TemporaryDirectory(prefix="ms_v5_") as tmpdir:
        tmp = Path(tmpdir)
        print("[2/4] Generating 18 V5 Esoteric Copperplate HTML/SVG masters (6 square + 6 tarot_back + 6 FOIL_MASK)...")
        for v in VARIANTS:
            vid = v["id"]
            a = astro_by_id[vid]

            sq_html = tmp / f"{vid}_square.html"
            sq_png = OUT_DIR / f"{vid}_square.png"
            sq_html.write_text(build_square_html(v, a, sigils, "__FONT_URL__"), encoding="utf-8")
            raster_jobs.append({"htmlPath": str(sq_html), "pngPath": str(sq_png), "width": 1460, "height": 1460})

            tb_html = tmp / f"{vid}_tarot_back.html"
            tb_png = OUT_DIR / f"{vid}_tarot_back.png"
            tb_html.write_text(build_tarot_back_html(v, a, sigils, "__FONT_URL__", is_mask=False), encoding="utf-8")
            raster_jobs.append({"htmlPath": str(tb_html), "pngPath": str(tb_png), "width": 1000, "height": 1400})

            mk_html = tmp / f"{vid}_FOIL_MASK.html"
            mk_png = OUT_DIR / f"{vid}_FOIL_MASK.png"
            mk_html.write_text(build_tarot_back_html(v, a, sigils, "__FONT_URL__", is_mask=True), encoding="utf-8")
            raster_jobs.append({"htmlPath": str(mk_html), "pngPath": str(mk_png), "width": 1000, "height": 1400})

        print(f"[3/4] Rasterizing {len(raster_jobs)} PNGs via headless Chromium (Playwright + EB Garamond)...")
        proc = subprocess.run(
            ["node", "--input-type=module", "-e", NODE_RASTER_SCRIPT],
            cwd=str(REPO_ROOT),
            input=json.dumps({"fontPath": str(FONT_TTF), "items": raster_jobs}),
            text=True,
            capture_output=True,
            check=True,
        )
        print("      Chromium rasterizer:", proc.stdout.strip())

    print("[4/4] Applying archival cotton-rag grain, finalizing 8-bit grayscale FOIL_MASKs, QA sheet & manifest...")
    manifest_entries = []
    for idx, v in enumerate(VARIANTS):
        vid = v["id"]
        a = astro_by_id[vid]
        pal = v["palette"]
        sq_png = OUT_DIR / f"{vid}_square.png"
        tb_png = OUT_DIR / f"{vid}_tarot_back.png"
        mk_png = OUT_DIR / f"{vid}_FOIL_MASK.png"

        apply_tactile_cotton_grain(sq_png, seed=1001 + idx * 17, grain_std=pal["grain_std"], is_dark=v["is_dark"], keep_rgba=False)
        apply_tactile_cotton_grain(tb_png, seed=2002 + idx * 17, grain_std=pal["grain_std"], is_dark=v["is_dark"], keep_rgba=True)
        finalize_foil_mask(mk_png)

        # Verify output image dimensions & modes
        im_sq = Image.open(sq_png)
        im_tb = Image.open(tb_png)
        im_mk = Image.open(mk_png)
        assert im_sq.size == (1460, 1460), f"Bad square size: {im_sq.size}"
        assert im_tb.size == (1000, 1400), f"Bad tarot back size: {im_tb.size}"
        assert im_mk.size == (1000, 1400) and im_mk.mode == "L", f"Bad foil mask: {im_mk.size} {im_mk.mode}"

        manifest_entries.append({
            "id": vid,
            "title": v["title"],
            "theme_role": v["theme_role"],
            "preset_ref": v["preset_ref"],
            "colorway_name": v["colorway_name"],
            "sign": v["sign"],
            "iau_code": v["iau_code"],
            "is_dark": v["is_dark"],
            "foil_finish": v["foil_finish"],
            "palette": pal,
            "birth_profile": v["profile"],
            "ephemeris": {
                "sun_sign": a["sunSign"],
                "moon_sign": a["moonSign"],
                "rising_sign": a["risingSign"],
                "mc_sign": a["mcSign"],
                "roman_epoch": a["romanEpoch"],
                "lst_header": a["lstHeader"],
                "lst_deg": a["lstDeg"],
                "element_tally": a["elementTally"],
                "placements": a["magicSquareCells"],
            },
            "constellation": {
                "iau_code": a["constellation"]["iauCode"],
                "name": a["constellation"]["name"],
                "entity_index": a["constellation"]["entityIndex"],
                "upright_phi_deg": a["constellation"]["phiDeg"],
                "stroke_count": len(a["constellation"]["strokes"]),
                "star_count": len(a["constellation"]["stars"]),
            },
            "files": {
                "square_png": str(sq_png),
                "tarot_back_png": str(tb_png),
                "foil_mask_png": str(mk_png),
            },
            "dimensions": {
                "square": [1460, 1460],
                "tarot_back": [1000, 1400],
                "foil_mask": [1000, 1400],
            },
        })

    qa_sheet_path = OUT_DIR / "qa_magic_squares_6.png"
    build_qa_contact_sheet(VARIANTS, astro_by_id, qa_sheet_path)

    manifest = {
        "schema_version": "1.0.0",
        "generator": "video-studio/scripts/build_magic_square_variants.py",
        "design_template": "output/merch-mockups/tarot-5x7-v1/magic_square_esoteric_v5.html",
        "ephemeris_source": "heavens/src/ephemeris/astrology.js",
        "constellation_source": "output/celestial-heavens/data/constellation_sphere_vectors.json",
        "star_catalog_source": "heavens/data/stars.bin",
        "qa_contact_sheet": str(qa_sheet_path),
        "count": len(manifest_entries),
        "variants": manifest_entries,
    }
    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"Done! Generated {len(manifest_entries)} variants + QA contact sheet + manifest in:\n  {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
