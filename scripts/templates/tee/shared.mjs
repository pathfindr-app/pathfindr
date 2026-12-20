/**
 * Shared Canonical Astronomy, Glyph, and Constellation Sanctum Utilities
 * ========================================================================
 * Pure canonical Pathfindr assets — zero invented art, zero fallback fonts, zero emoji:
 *   - Ephemeris: heavens/src/ephemeris/astrology.js (computeBirthChart, ZODIAC_SIGNS)
 *   - Glyphs:    heavens/src/ui/esoteric-glyphs.js (svgBodyGlyph, svgZodiacGlyph)
 *   - Artwork:   output/celestial-heavens/data/constellation_sphere_vectors.json
 *   - Stars:     heavens/data/stars.bin + heavens/data/sky_meta.json
 *   - Fonts:     heavens/assets/fonts/EBGaramond.ttf + EBGaramond-Italic.ttf
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ZODIAC_SIGNS } from "../../../heavens/src/ephemeris/astrology.js";
import { svgBodyGlyph, svgZodiacGlyph } from "../../../heavens/src/ui/esoteric-glyphs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..", "..", "..");

const VECTORS_JSON = path.join(ROOT, "output/celestial-heavens/data/constellation_sphere_vectors.json");
const STARS_BIN = path.join(ROOT, "heavens/data/stars.bin");
const SKY_META = path.join(ROOT, "heavens/data/sky_meta.json");

export const ROMAN_NUMERALS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

const MONTH_UPPER = [
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];

let _cachedAssets = null;
function loadAstroAssets() {
  if (_cachedAssets) return _cachedAssets;
  const vecDoc = JSON.parse(fs.readFileSync(VECTORS_JSON, "utf8"));
  const meta = JSON.parse(fs.readFileSync(SKY_META, "utf8"));
  const raw = fs.readFileSync(STARS_BIN);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const count = view.getUint32(6, true);
  const starsByCon = new Map();
  let off = 16;
  for (let i = 0; i < count; i++) {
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
  for (const list of starsByCon.values()) {
    list.sort((a, b) => a.mag - b.mag);
  }
  const vecByIau = new Map(vecDoc.constellations.map((c) => [c.iau_code, c]));
  const metaByIau = new Map(meta.constellations.map((c) => [c.iauCode, c]));
  _cachedAssets = { vecByIau, metaByIau, starsByCon };
  return _cachedAssets;
}

export function formatRomanNumber(num) {
  let n = Math.trunc(Number(num) || 0);
  if (n <= 0) return "";
  const table = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let out = "";
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function formatRomanDate(dateStr) {
  const [y, m, d] = String(dateStr || "1991-06-20").split("-").map(Number);
  return `${formatRomanNumber(y)} \u00b7 ${formatRomanNumber(m)} \u00b7 ${formatRomanNumber(d)}`;
}

export function formatArchCoords(latDeg, lonDeg) {
  const latAbs = Math.abs(Number(latDeg) || 0);
  let latD = Math.floor(latAbs);
  let latM = Math.round((latAbs - latD) * 60);
  if (latM === 60) { latD += 1; latM = 0; }
  const lonAbs = Math.abs(Number(lonDeg) || 0);
  let lonD = Math.floor(lonAbs);
  let lonM = Math.round((lonAbs - lonD) * 60);
  if (lonM === 60) { lonD += 1; lonM = 0; }
  const ns = latDeg >= 0 ? "N" : "S";
  const ew = lonDeg >= 0 ? "E" : "W";
  return `${latD}\u00b0 ${String(latM).padStart(2, "0")}\u2032 ${ns}  \u00b7  ${lonD}\u00b0 ${String(lonM).padStart(2, "0")}\u2032 ${ew}`;
}

export function formatCompactCoords(latDeg, lonDeg) {
  const latAbs = Math.abs(Number(latDeg) || 0);
  let latD = Math.floor(latAbs);
  let latM = Math.round((latAbs - latD) * 60);
  if (latM === 60) { latD += 1; latM = 0; }
  const lonAbs = Math.abs(Number(lonDeg) || 0);
  let lonD = Math.floor(lonAbs);
  let lonM = Math.round((lonAbs - lonD) * 60);
  if (lonM === 60) { lonD += 1; lonM = 0; }
  const ns = latDeg >= 0 ? "N" : "S";
  const ew = lonDeg >= 0 ? "E" : "W";
  return `${latD}\u00b0${String(latM).padStart(2, "0")}\u2032${ns} \u00b7 ${lonD}\u00b0${String(lonM).padStart(2, "0")}\u2032${ew}`;
}

export function formatArchEpoch(dateStr, timeStr, tzLabel, timeKnown = true) {
  const [y, m, d] = String(dateStr || "1991-06-20").split("-").map(Number);
  const mon = MONTH_UPPER[Math.max(0, Math.min(11, (m || 1) - 1))];
  const dateHuman = `${mon} ${d}, ${y}`;
  if (!timeKnown) {
    return `${dateHuman}  \u00b7  SOLAR NOON`;
  }
  const hhmm = String(timeStr || "12:00:00").slice(0, 5);
  const tz = String(tzLabel || "UTC").toUpperCase();
  return `${dateHuman}  \u00b7  ${hhmm} ${tz}`;
}

export function formatLstHeader(lstDeg, timeKnown = true) {
  if (!timeKnown) return "SOLAR NOON";
  const norm = ((Number(lstDeg) % 360) + 360) % 360;
  let totalMin = Math.round((norm / 15.0) * 60.0) % (24 * 60);
  if (totalMin < 0) totalMin += 24 * 60;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `LST ${String(h).padStart(2, "0")}H ${String(m).padStart(2, "0")}M`;
}

export function extractInnerSvg(svgStr, strokeScale = 1.72) {
  let inner = svgStr
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "")
    .replace(/<defs>[\s\S]*?<\/defs>/gi, "")
    .replace(/filter="[^"]*"/gi, "");
  inner = inner.replace(/stroke-width="([0-9.]+)"/g, (_, num) => {
    const v = Math.max(1.85, Number(num) * strokeScale);
    return `stroke-width="${v.toFixed(2)}"`;
  });
  return inner;
}

export function sigil24(kind, name, strokeScale = 1.72) {
  if (kind === "body" && name === "Sun") {
    return `
      <circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="2.1"/>
      <circle cx="12" cy="12" r="1.8" fill="currentColor"/>
      <line x1="12" y1="2.0" x2="12" y2="4.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
      <line x1="12" y1="19.6" x2="12" y2="22.0" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
      <line x1="2.0" y1="12" x2="4.4" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
      <line x1="19.6" y1="12" x2="22.0" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
      <line x1="5.0" y1="5.0" x2="6.6" y2="6.6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
      <line x1="17.4" y1="17.4" x2="19.0" y2="19.0" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
      <line x1="19.0" y1="5.0" x2="17.4" y2="6.6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
      <line x1="6.6" y1="17.4" x2="5.0" y2="19.0" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
    `;
  }
  if (kind === "body" && name === "Moon") {
    return `
      <path d="M16.2 4.6 A8.2 8.2 0 1 0 16.2 19.4 A6.7 6.7 0 1 1 16.2 4.6 Z" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linejoin="round"/>
      <polygon points="17.0,9.0 17.7,11.1 19.8,11.8 17.7,12.5 17.0,14.6 16.3,12.5 14.2,11.8 16.3,11.1" fill="currentColor"/>
    `;
  }
  const raw = kind === "body"
    ? svgBodyGlyph(name, { size: 24, glowing: false })
    : svgZodiacGlyph(name, { size: 24, glowing: false });
  return extractInnerSvg(raw, strokeScale);
}

export const ALCHEMY_ELEMENTS = Object.freeze({
  Fire: `<polygon points="12,4 20,19 4,19" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linejoin="round"/>`,
  Air: `<polygon points="12,4 20,19 4,19" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linejoin="round"/><line x1="6.2" y1="10.2" x2="17.8" y2="10.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`,
  Earth: `<polygon points="4,5 20,5 12,20" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linejoin="round"/><line x1="6.2" y1="13.8" x2="17.8" y2="13.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`,
  Water: `<polygon points="4,5 20,5 12,20" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linejoin="round"/>`,
});

export function starPolygonSvgPoints(tier, cx, cy, rOuter) {
  const pts = [];
  if (tier === 1) {
    for (let i = 0; i < 16; i++) {
      const ang = Math.PI * 0.5 + (i * Math.PI) / 8;
      const r = i % 2 === 0 ? (((i >> 1) % 2 === 0) ? rOuter : rOuter * 0.73) : rOuter * 0.31;
      pts.push([cx + r * Math.cos(ang), cy - r * Math.sin(ang)]);
    }
  } else if (tier === 2) {
    for (let i = 0; i < 12; i++) {
      const ang = Math.PI * 0.5 + (i * Math.PI) / 6;
      const r = i % 2 === 0 ? rOuter : rOuter * 0.29;
      pts.push([cx + r * Math.cos(ang), cy - r * Math.sin(ang)]);
    }
  } else if (tier === 3) {
    for (let ray = 0; ray < 4; ray++) {
      const a0 = Math.PI * 0.5 + ray * (Math.PI * 0.5);
      const aNext = a0 + Math.PI * 0.5;
      const aMid = 0.5 * (a0 + aNext);
      const aQ1 = a0 + 0.18 * (Math.PI * 0.5);
      const aQ3 = aNext - 0.18 * (Math.PI * 0.5);
      pts.push([cx + rOuter * Math.cos(a0), cy - rOuter * Math.sin(a0)]);
      pts.push([cx + rOuter * 0.38 * Math.cos(aQ1), cy - rOuter * 0.38 * Math.sin(aQ1)]);
      pts.push([cx + rOuter * 0.26 * Math.cos(aMid), cy - rOuter * 0.26 * Math.sin(aMid)]);
      pts.push([cx + rOuter * 0.38 * Math.cos(aQ3), cy - rOuter * 0.38 * Math.sin(aQ3)]);
    }
  } else if (tier === 4) {
    for (let i = 0; i < 8; i++) {
      const ang = Math.PI * 0.5 + (i * Math.PI) / 4;
      const r = i % 2 === 0 ? rOuter : rOuter * 0.34;
      pts.push([cx + r * Math.cos(ang), cy - r * Math.sin(ang)]);
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const ang = (2 * Math.PI * i) / 8;
      pts.push([cx + rOuter * Math.cos(ang), cy - rOuter * Math.sin(ang)]);
    }
  }
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

function normalize3(v) {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}
function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * Solve the exact upright tangent-plane rotation angle (radians) for any constellation
 * using its verified Stellarium illustration anchor stars in astronomical sky view
 * (`xSky = -east`, `ySky = cross(center, east)` = North).
 */
export function solveConstellationUprightBasis(conVec) {
  const ra = (conVec.center_ra_deg * Math.PI) / 180;
  const dec = (conVec.center_dec_deg * Math.PI) / 180;
  const center = normalize3([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]);
  const east = normalize3(cross3([0, 0, 1], center));
  const xSky = [-east[0], -east[1], -east[2]]; // Sky view: East = left, West = right
  const ySky = normalize3(cross3(center, east)); // North = up

  const proj0 = (v) => {
    const d = Math.max(0.2, dot3(v, center));
    return [dot3(v, xSky) / d, dot3(v, ySky) / d];
  };

  let phi = 0;
  const anchors = conVec.anchor_stars_verified || [];
  if (anchors.length >= 2) {
    const pVecs = [];
    const pImg = [];
    for (const a of anchors) {
      if (!Array.isArray(a.px)) continue;
      const ar = (a.ra_deg * Math.PI) / 180;
      const ad = (a.dec_deg * Math.PI) / 180;
      const vec = [Math.cos(ad) * Math.cos(ar), Math.cos(ad) * Math.sin(ar), Math.sin(ad)];
      pVecs.push(proj0(vec));
      pImg.push([a.px[0], -a.px[1]]);
    }
    if (pVecs.length >= 2) {
      const mu = pVecs.reduce((s, p) => s + p[0], 0) / pVecs.length;
      const mw = pVecs.reduce((s, p) => s + p[1], 0) / pVecs.length;
      const mx = pImg.reduce((s, p) => s + p[0], 0) / pImg.length;
      const my = pImg.reduce((s, p) => s + p[1], 0) / pImg.length;
      let num = 0;
      let den = 0;
      for (let i = 0; i < pVecs.length; i++) {
        const du = pVecs[i][0] - mu;
        const dw = pVecs[i][1] - mw;
        const dx = pImg[i][0] - mx;
        const dy = pImg[i][1] - my;
        num += du * dy - dw * dx;
        den += du * dx + dw * dy;
      }
      phi = Math.atan2(num, den);
    }
  }

  const ca = Math.cos(phi);
  const sa = Math.sin(phi);
  // Rotate tangent coordinates by +phi around center:
  // u' = u*cos(phi) - w*sin(phi), w' = u*sin(phi) + w*cos(phi)
  const xAxis = [xSky[0] * ca - ySky[0] * sa, xSky[1] * ca - ySky[1] * sa, xSky[2] * ca - ySky[2] * sa];
  const yUp = [xSky[0] * sa + ySky[0] * ca, xSky[1] * sa + ySky[1] * ca, xSky[2] * sa + ySky[2] * ca];

  return {
    center,
    xAxis,
    yUp,
    phiDeg: (phi * 180) / Math.PI,
    proj: (v) => {
      const d = Math.max(0.2, dot3(v, center));
      return [dot3(v, xAxis) / d, dot3(v, yUp) / d];
    },
  };
}

/**
 * Resolve any zodiac sign name ("Scorpio", "Leo", "Gemini", etc.) or IAU code ("Sco", "Leo", "Gem")
 * into the canonical IAU code in `constellation_sphere_vectors.json` & `sky_meta.json`.
 */
export function resolveZodiacIauCode(signOrIau) {
  const raw = String(signOrIau || "Gemini").trim();
  const byName = ZODIAC_SIGNS.find(
    (z) => z.name.toLowerCase() === raw.toLowerCase() || z.iauCode.toLowerCase() === raw.toLowerCase()
  );
  return byName ? byName.iauCode : "Gem";
}

/**
 * Build the upright canonical engraving + defining 5-tier stars + Tier 1-3 star knockout
 * SVG markup for ANY of the 12 zodiac constellations inside the 2x2 Front Sanctum!
 */
export function buildConstellationSanctumSvg(signOrIau, boxX, boxY, boxW, boxH, palette, uidSuffix = "0") {
  const { vecByIau, metaByIau, starsByCon } = loadAstroAssets();
  const iauCode = resolveZodiacIauCode(signOrIau);
  const conVec = vecByIau.get(iauCode);
  const conMeta = metaByIau.get(iauCode);
  if (!conVec || !conMeta) {
    throw new Error(`Constellation assets missing for zodiac code "${iauCode}".`);
  }

  const allConStars = starsByCon.get(conMeta.entityIndex) || [];
  // Adaptive magnitude threshold so sparse constellations (Ari, Cnc, Psc) show defining stars cleanly
  let stars = allConStars.filter((s) => s.mag <= 4.15);
  if (stars.length < 7) stars = allConStars.filter((s) => s.mag <= 4.65);
  if (stars.length < 5) stars = allConStars.filter((s) => s.mag <= 5.20);
  stars = stars.slice(0, 20);

  const { proj } = solveConstellationUprightBasis(conVec);

  let uMin = Infinity, uMax = -Infinity, wMin = Infinity, wMax = -Infinity;
  const strokes = conVec.strokes.map((st) => {
    const pts = st.points.map(proj);
    for (const [u, w] of pts) {
      if (u < uMin) uMin = u;
      if (u > uMax) uMax = u;
      if (w < wMin) wMin = w;
      if (w > wMax) wMax = w;
    }
    return { weight: st.weight, pts };
  });

  // Pad stroke envelope slightly so nearby bright stars within the figure margin are included without shrinking strokes
  const strokeSpanU = Math.max(0.05, uMax - uMin);
  const strokeSpanW = Math.max(0.05, wMax - wMin);
  const starKeepUMin = uMin - strokeSpanU * 0.16;
  const starKeepUMax = uMax + strokeSpanU * 0.16;
  const starKeepWMin = wMin - strokeSpanW * 0.16;
  const starKeepWMax = wMax + strokeSpanW * 0.16;

  const projStars = [];
  for (const s of stars) {
    const [u, w] = proj(s.vec);
    if (u >= starKeepUMin && u <= starKeepUMax && w >= starKeepWMin && w <= starKeepWMax) {
      if (u < uMin) uMin = u;
      if (u > uMax) uMax = u;
      if (w < wMin) wMin = w;
      if (w > wMax) wMax = w;
      projStars.push({ ...s, u, w });
    }
  }

  const uc = 0.5 * (uMin + uMax);
  const wc = 0.5 * (wMin + wMax);
  const scale = Math.min(
    (boxW * 0.85) / Math.max(1e-4, uMax - uMin),
    (boxH * 0.86) / Math.max(1e-4, wMax - wMin)
  );
  const cx = boxX + boxW * 0.5;
  const cy = boxY + boxH * 0.5;
  const toPx = (u, w) => [cx + (u - uc) * scale, cy - (w - wc) * scale];
  const tierR = { 1: 33, 2: 26, 3: 18.5, 4: 12, 5: 6.5 };

  const maskId = `sanctum-ko-${iauCode.toLowerCase()}-${palette.id}-${uidSuffix}`;
  const clipId = `sanctum-clip-${iauCode.toLowerCase()}-${palette.id}-${uidSuffix}`;

  const koCircles = projStars
    .filter((s) => s.tier <= 3)
    .map((s) => {
      const [sx, sy] = toPx(s.u, s.w);
      return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${((tierR[s.tier] || 18) * 0.78).toFixed(1)}" fill="black"/>`;
    })
    .join("\n");

  const strokePaths = strokes
    .map((st) => {
      const isPrimary = st.weight === "primary_contour";
      const d = st.pts
        .map(([u, w], i) => {
          const [px, py] = toPx(u, w);
          return `${i === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`;
        })
        .join(" ");
      return `<path d="${d}" fill="none" stroke="${isPrimary ? palette.art : palette.artSec}" stroke-width="${isPrimary ? 6.2 : 4.3}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join("\n");

  const starPolys = projStars
    .slice()
    .sort((a, b) => b.mag - a.mag)
    .map((s) => {
      const [sx, sy] = toPx(s.u, s.w);
      let r = tierR[s.tier] || 9;
      if (s.tier === 2) r *= s.mag < 1.75 ? 1.06 : 0.94;
      return `<polygon points="${starPolygonSvgPoints(s.tier, sx, sy, r)}" fill="${s.tier <= 2 ? palette.hi : palette.main}"/>`;
    })
    .join("\n");

  return `
    <defs>
      <clipPath id="${clipId}">
        <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}"/>
      </clipPath>
      <mask id="${maskId}">
        <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" fill="white"/>
        ${koCircles}
      </mask>
    </defs>
    <g clip-path="url(#${clipId})">
      <g mask="url(#${maskId})">${strokePaths}</g>
      <g>${starPolys}</g>
    </g>
  `;
}

/**
 * Transform parsed profile + `computeBirthChart` result into a complete, deterministic
 * display model supporting both exact-time (`timeKnown: true`) and solar-noon (`timeKnown: false`) variants.
 */
function formatPadDeg(rawDeg) {
  const s = String(rawDeg || "").replace(/'/g, "\u2032");
  return s.replace(/^(\d)\u00b0/, "0$1\u00b0");
}

export function buildTeeBirthModel(parsedProfile, chart) {
  const timeKnown = parsedProfile.timeKnown !== false;
  const byName = new Map((chart.placements || []).map((p) => [p.name, p]));

  const mkPlanet = (name) => {
    const p = byName.get(name);
    return {
      body: name,
      sign: p.sign,
      deg: formatPadDeg(p.degFormatted),
      house: timeKnown ? ROMAN_NUMERALS[p.house] || "" : "",
      rx: Boolean(p.isRetrograde),
    };
  };

  const sunEntry = {
    body: "Sun",
    sign: chart.sunSign.name,
    deg: formatPadDeg(chart.sunSign.degFormatted),
    house: timeKnown ? ROMAN_NUMERALS[chart.sunSign.house] || "" : "",
    rx: false,
    isLuminary: true,
  };
  const moonEntry = {
    body: "Moon",
    sign: chart.moonSign.name,
    deg: formatPadDeg(chart.moonSign.degFormatted),
    house: timeKnown ? ROMAN_NUMERALS[chart.moonSign.house] || "" : "",
    rx: false,
    isLuminary: true,
  };

  const slot3 = timeKnown
    ? {
        body: "Ascendant",
        sign: chart.risingSign.name,
        deg: formatPadDeg(chart.risingSign.degFormatted),
        house: ROMAN_NUMERALS[1],
        rx: false,
        isLuminary: true,
      }
    : {
        body: "NorthNode",
        sign: chart.northNodeSign.name,
        deg: formatPadDeg(chart.northNodeSign.degFormatted),
        house: "",
        rx: false,
        isLuminary: false,
      };

  const slot4 = timeKnown
    ? {
        body: "Midheaven",
        sign: chart.mcSign.name,
        deg: formatPadDeg(chart.mcSign.degFormatted),
        house: ROMAN_NUMERALS[chart.mcSign.house] || "",
        rx: false,
        isLuminary: false,
      }
    : {
        body: "SouthNode",
        sign: chart.southNodeSign.name,
        deg: formatPadDeg(chart.southNodeSign.degFormatted),
        house: "",
        rx: false,
        isLuminary: false,
      };

  const mercury = mkPlanet("Mercury");
  const venus = mkPlanet("Venus");
  const mars = mkPlanet("Mars");
  const jupiter = mkPlanet("Jupiter");
  const saturn = mkPlanet("Saturn");
  const uranus = mkPlanet("Uranus");
  const neptune = mkPlanet("Neptune");
  const pluto = mkPlanet("Pluto");

  // 4x4 outer perimeter ring coordinates (clockwise from top-left)
  const magicSquareCells = [
    { row: 0, col: 0, ...sunEntry },
    { row: 0, col: 1, ...moonEntry },
    { row: 0, col: 2, ...slot3 },
    { row: 0, col: 3, ...slot4 },
    { row: 1, col: 3, ...mercury },
    { row: 2, col: 3, ...venus },
    { row: 3, col: 3, ...mars },
    { row: 3, col: 2, ...jupiter },
    { row: 3, col: 1, ...saturn },
    { row: 3, col: 0, ...uranus },
    { row: 2, col: 0, ...neptune },
    { row: 1, col: 0, ...pluto },
  ];

  // 3x4 Back Ephemeris Natalis rows
  const ephemerisRows = [
    [
      { ...sunEntry, big: true },
      { ...moonEntry, big: true },
      { ...slot3, big: true },
      { ...slot4, big: true },
    ],
    [mercury, venus, mars, jupiter],
    [saturn, uranus, neptune, pluto],
  ];

  // Element tally: 12 points (10 planets + ASC + MC) when timeKnown, 10 planetary points when !timeKnown
  const elementTally = { Fire: 0, Air: 0, Earth: 0, Water: 0 };
  if (timeKnown) {
    elementTally.Fire = chart.elementTally.Fire || 0;
    elementTally.Air = chart.elementTally.Air || 0;
    elementTally.Earth = chart.elementTally.Earth || 0;
    elementTally.Water = chart.elementTally.Water || 0;
  } else {
    for (const p of chart.placements || []) {
      if (p.element in elementTally) elementTally[p.element] += 1;
    }
  }

  const compactCoords = formatCompactCoords(parsedProfile.latDeg, parsedProfile.lonDeg);
  const archCoords = formatArchCoords(parsedProfile.latDeg, parsedProfile.lonDeg);
  const romanDate = formatRomanDate(parsedProfile.dateStr);
  const hhmm = String(parsedProfile.timeStr || "12:00:00").slice(0, 5);
  const tz = String(parsedProfile.tzLabel || "UTC").toUpperCase();

  return {
    timeKnown,
    sunSign: chart.sunSign.name,
    sunIauCode: resolveZodiacIauCode(chart.sunSign.name),
    moonSign: chart.moonSign.name,
    risingSign: timeKnown ? chart.risingSign.name : null,
    mcSign: timeKnown ? chart.mcSign.name : null,
    dateStr: parsedProfile.dateStr,
    timeStr: parsedProfile.timeStr,
    tzLabel: tz,
    locationLabel: parsedProfile.label || parsedProfile.locationName,
    romanEpoch: romanDate,
    romanHeaderEpoch: timeKnown ? `${romanDate} \u00b7 ${hhmm} ${tz}` : `${romanDate} \u00b7 SOLAR NOON`,
    lstHeader: formatLstHeader(chart.timeState?.lstDeg ?? 0, timeKnown),
    archCoords,
    archEpoch: formatArchEpoch(parsedProfile.dateStr, parsedProfile.timeStr, tz, timeKnown),
    frontFooterCipher: timeKnown ? `${compactCoords} \u00b7 ${hhmm}` : `${compactCoords} \u00b7 NOON`,
    colophonText: `${compactCoords} \u00b7 PATHFINDR`,
    magicSquareCells,
    ephemerisRows,
    elementTally,
  };
}

export function wrapStandaloneFontHtml(svgMarkup, w, h, fontBaseUrl = "../../../heavens/assets/fonts") {
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"/><style>
  @font-face { font-family: "EB Garamond"; src: url("${fontBaseUrl}/EBGaramond.ttf") format("truetype"); font-weight: 400 600; font-style: normal; }
  @font-face { font-family: "EB Garamond"; src: url("${fontBaseUrl}/EBGaramond-Italic.ttf") format("truetype"); font-weight: 400 600; font-style: italic; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${w}px; height: ${h}px; background: transparent; overflow: hidden; }
  svg { display: block; width: ${w}px; height: ${h}px; }
</style></head><body>${svgMarkup}</body></html>`;
}
