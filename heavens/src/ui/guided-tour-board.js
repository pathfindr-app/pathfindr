/**
 * Map of the Heavens — Engraved Field Notebook Dock & Animated SVG Diagrams
 * =========================================================================
 * Renders the Guided Walkthrough's seamless illuminated copperplate lower dock:
 *   - Zero clunky boxes or opaque cards; pure fine linework & EB Garamond serif.
 *   - Progressive "after-school" chalk/ink reveal lines synced to Leda's voice.
 *   - Interactive Symbol Legend & Key strip with pulsing active-beat emphasis
 *     using bespoke copperplate SVGs (zero OS fallback emojis).
 *   - Contextual compact SVG mini-diagrams (true-center Aspect Protractor with
 *     real 360° ÷ n math, live animated top-down Retrograde Orbital Overtake,
 *     Axial Precession Wobble + live 150 BCE -> 2026 CE epoch ticker, Personal
 *     Natal Blueprint & Live Transit ribbon, 12-House Horizon wheel, and
 *     Elemental Triad geometry).
 */

import {
  svgBodyGlyph,
  svgZodiacGlyph,
  svgTarotDivider,
} from "./esoteric-glyphs.js";
import { svgAspectAngleBadge } from "./aspect-geometry-inset.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const FONT_SERIF = "'EB Garamond', Georgia, serif";

let _boardUid = 0;
function uid(prefix) {
  _boardUid += 1;
  return `gtb-${prefix}-${_boardUid}`;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function fmt(n) {
  return Number(n).toFixed(1);
}

// ---------------------------------------------------------------------------
// 1. Bespoke Copperplate Legend Icons (Zero OS Emojis)
// ---------------------------------------------------------------------------
export function renderLegendIcon(iconKey, size = 16) {
  if (!iconKey) return "";
  if (iconKey.startsWith("aspect_")) {
    return svgAspectAngleBadge(iconKey.slice(7), { size: Math.min(18, size + 2), className: "guided-legend-svg", transparent: true });
  }
  const zodiacNames = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
  ];
  if (zodiacNames.includes(iconKey)) {
    return svgZodiacGlyph(iconKey, { size, className: "guided-legend-svg" });
  }
  const bodyNames = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto", "Ascendant", "Midheaven", "Descendant", "ImumCoeli",
  ];
  if (bodyNames.includes(iconKey)) {
    return svgBodyGlyph(iconKey, { size, glowing: false, className: "guided-legend-svg" });
  }

  // Custom 18x18 copperplate symbolic strokes matching the live 3D WebGL overlays
  switch (iconKey) {
    case "diamond_gold":
      return `<svg class="guided-legend-svg" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true">
        <polygon points="9,2.2 15.8,9 9,15.8 2.2,9" fill="none" stroke="currentColor" stroke-width="1.35"/>
        <polygon points="9,6.2 11.8,9 9,11.8 6.2,9" fill="currentColor" opacity="0.9"/>
      </svg>`;
    case "orb_cyan":
    case "cyan_beacon":
      return `<svg class="guided-legend-svg" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="9" cy="9" r="6.4" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.72"/>
        <circle cx="9" cy="9" r="3.6" fill="none" stroke="currentColor" stroke-width="1.25"/>
        <circle cx="9" cy="9" r="1.5" fill="currentColor"/>
      </svg>`;
    case "beam_glow":
    case "transit_beam":
      return `<svg class="guided-legend-svg" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true">
        <line x1="2.8" y1="13.5" x2="15.2" y2="4.5" stroke="currentColor" stroke-width="1.35" stroke-dasharray="3 2" stroke-linecap="round"/>
        <circle cx="3.2" cy="13.2" r="2.0" fill="currentColor"/>
        <polygon points="15.2,2.4 17.2,4.4 15.2,6.4 13.2,4.4" fill="none" stroke="currentColor" stroke-width="1.1"/>
      </svg>`;
    case "bracket_cyan":
    case "bracket_gold":
    case "bracket_30":
      return `<svg class="guided-legend-svg" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true">
        <path d="M3.2 5.2 L3.2 12.8 M3.2 5.2 L5.6 5.2 M3.2 12.8 L5.6 12.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
        <path d="M14.8 5.2 L14.8 12.8 M14.8 5.2 L12.4 5.2 M14.8 12.8 L12.4 12.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
        <line x1="4.8" y1="9" x2="13.2" y2="9" stroke="currentColor" stroke-width="1.25"/>
      </svg>`;
    case "prograde_arc":
      return `<svg class="guided-legend-svg" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true">
        <path d="M2.5 12.2 Q9 4.2 14.8 8.4" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>
        <polyline points="11.8,5.6 15.2,8.5 11.6,10.1" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case "rx_loop":
      return `<svg class="guided-legend-svg" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true">
        <path d="M2.2 11.4 C6.2 11.4, 12.6 11.4, 12.6 8.2 C12.6 5.8, 5.4 5.8, 5.4 8.2 C5.4 10.6, 11.8 6.4, 15.8 6.4" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>
        <circle cx="12.6" cy="8.2" r="1.4" fill="currentColor"/>
      </svg>`;
    case "reticle":
    default:
      return `<svg class="guided-legend-svg" viewBox="0 0 18 18" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="9" cy="9" r="5.6" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <line x1="9" y1="1.6" x2="9" y2="4.4" stroke="currentColor" stroke-width="1.15"/>
        <line x1="9" y1="13.6" x2="9" y2="16.4" stroke="currentColor" stroke-width="1.15"/>
        <line x1="1.6" y1="9" x2="4.4" y2="9" stroke="currentColor" stroke-width="1.15"/>
        <line x1="13.6" y1="9" x2="16.4" y2="9" stroke="currentColor" stroke-width="1.15"/>
      </svg>`;
  }
}

// ---------------------------------------------------------------------------
// 2. Compact Copperplate SVG Mini-Diagrams (220x96 transparent ground)
// ---------------------------------------------------------------------------

function svgTrueCenterProtractor({
  angleDeg = 60,
  aspectName = "Sextile",
  natalChart = null,
  dailyBrief = null,
  activeTransitHit = null,
  timeUnknown = false,
  synthesis = null,
} = {}) {
  if (String(aspectName || "").toLowerCase() === "synthesis") {
    const cx = 46, cy = 48, r = 32;
    const hit = activeTransitHit || (dailyBrief?.highlights || []).find((h) => h.kind === "aspect") || null;
    const headerLine = synthesis?.dateLabel
      || hit?.dateLabel
      || "REAL SKY · LIVE ALIGNMENT";
    const tBody = synthesis?.transitBodyName || hit?.transitBodyName || hit?.transitPlanet || null;
    const hitAngle = toFiniteNumberOrNull(synthesis?.angleDeg ?? hit?.angleDeg);
    const hitAspect = synthesis?.aspectName || hit?.aspectName || null;
    const secondLine = tBody && hitAspect
      ? `LIVE ${String(tBody).toUpperCase()}${hitAngle !== null ? ` + ${Math.round(hitAngle)}°` : ""} ${String(hitAspect).toUpperCase()}`
      : "PLANET · SIGN · HOUSE · ASPECT";
    const ownerTag = synthesis?.chartOwnerLabel ? String(synthesis.chartOwnerLabel).toUpperCase() : "YOUR";
    const sunSignName = natalChart?.sunSign?.name ? `${String(natalChart.sunSign.name).toUpperCase()} SUN` : "BIRTH SKY";
    const natalTarget = synthesis?.natalLabel
      || (hit?.natalLabel || hit?.natalBodyName ? formatCompactNatalLabel(hit.natalLabel || hit.natalBodyName).toUpperCase() : sunSignName);
    const rawHouse = toFiniteNumberOrNull(synthesis?.house ?? hit?.house);
    const houseSuffix = !timeUnknown && rawHouse !== null && rawHouse >= 1 && rawHouse <= 12
      ? ` · H${Math.round(rawHouse)}`
      : "";
    const thirdLine = `→ ${ownerTag} ${natalTarget}${houseSuffix}`;
    const fourthLine = synthesis?.theme || hit?.theme || "Live sky meets your birth map";

    return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="Your 4 keys to reading Pathfindr: Planet, Sign, House, Aspect">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e8c468" stroke-width="0.9" opacity="0.72"/>
      <circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="#7ceeff" stroke-width="0.85" stroke-dasharray="2.4 2.2" opacity="0.82"/>
      <polygon points="${cx},${cy - 28} ${cx + 5},${cy - 23} ${cx},${cy - 18} ${cx - 5},${cy - 23}" fill="#f6d479"/>
      <circle cx="${cx + 21}" cy="${cy + 12}" r="4.8" fill="none" stroke="#7ceeff" stroke-width="1.35"/>
      <circle cx="${cx + 21}" cy="${cy + 12}" r="2.0" fill="#ffffff"/>
      <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 23}" stroke="#f6d479" stroke-width="1.05"/>
      <line x1="${cx}" y1="${cy}" x2="${cx + 21}" y2="${cy + 12}" stroke="#7ceeff" stroke-width="1.05"/>
      <circle cx="${cx}" cy="${cy}" r="2.2" fill="#f6d479"/>
      <line x1="90" y1="16" x2="90" y2="80" stroke="#e8c468" stroke-width="0.55" opacity="0.34"/>
      <text x="98" y="29" font-family="${FONT_SERIF}" font-size="10.0" font-weight="600" fill="#f6d479" letter-spacing="0.3">${esc(headerLine)}</text>
      <text x="98" y="46" font-family="${FONT_SERIF}" font-size="8.2" font-weight="600" fill="#7ceeff" letter-spacing="0.28">${esc(secondLine)}</text>
      <text x="98" y="61" font-family="${FONT_SERIF}" font-size="8.2" font-weight="600" fill="#f6d479" letter-spacing="0.28">${esc(thirdLine)}</text>
      <text x="98" y="79" font-family="${FONT_SERIF}" font-size="8.2" font-style="italic" fill="#f2e2bc" opacity="0.88">${esc(fourthLine)}</text>
    </svg>`;
  }
  const cx = 48, cy = 48, r = 36;
  const ang = clamp(toFiniteNumberOrNull(angleDeg) ?? 0, 0, 180);
  const isTension = ang === 90 || ang === 180;
  const accent = isTension ? "#e86b58" : "#7ceeff";
  const gold = "#f6d479";
  const muted = "rgba(232,196,104,0.52)";

  // 12 zodiac 30° rim ticks
  let ticks = "";
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 - 90) * (Math.PI / 180);
    const x1 = cx + Math.cos(a) * (r - 3.6);
    const y1 = cy + Math.sin(a) * (r - 3.6);
    const x2 = cx + Math.cos(a) * r;
    const y2 = cy + Math.sin(a) * r;
    ticks += `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${gold}" stroke-width="${i % 3 === 0 ? "0.95" : "0.55"}" opacity="${i % 3 === 0 ? "0.75" : "0.42"}"/>`;
  }

  // True center angle geometry starting from top (-90° = 12 o'clock) clockwise by `ang`
  const a0 = -Math.PI * 0.5;
  const a1 = a0 + (ang * Math.PI) / 180;
  const p0 = { x: cx + Math.cos(a0) * r, y: cy + Math.sin(a0) * r };
  const p1 = { x: cx + Math.cos(a1) * r, y: cy + Math.sin(a1) * r };

  let geom = "";
  let eqTop = "0° / 360°";
  let eqSub = "UNISON · SAME DEGREE";
  let spanNote = "Two drives merge as one";

  if (ang === 0) {
    geom = `
      <line x1="${cx}" y1="${cy}" x2="${fmt(p0.x)}" y2="${fmt(p0.y)}" stroke="${gold}" stroke-width="1.0" stroke-dasharray="2.2 2.0" opacity="0.8"/>
      <circle cx="${fmt(p0.x)}" cy="${fmt(p0.y)}" r="7.5" fill="${accent}" fill-opacity="0.16" stroke="${gold}" stroke-width="1.0"/>
      <circle cx="${fmt(p0.x)}" cy="${fmt(p0.y)}" r="3.4" fill="${accent}"/>
      <circle cx="${cx}" cy="${cy}" r="1.8" fill="${gold}"/>
    `;
  } else if (ang === 180) {
    eqTop = "360° ÷ 2 = 180°";
    eqSub = "OPPOSITION · 1/2 WHEEL";
    spanNote = "6 signs · Full diameter";
    geom = `
      <path d="M${fmt(p0.x)} ${fmt(p0.y)} A${r} ${r} 0 0 1 ${fmt(p1.x)} ${fmt(p1.y)}" fill="none" stroke="${accent}" stroke-width="1.6" opacity="0.9"/>
      <line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${accent}" stroke-width="1.35" stroke-dasharray="3.2 2.2"/>
      <circle cx="${cx}" cy="${cy}" r="4.2" fill="none" stroke="${gold}" stroke-width="0.95"/>
      <circle cx="${cx}" cy="${cy}" r="1.5" fill="${gold}"/>
      <circle cx="${fmt(p0.x)}" cy="${fmt(p0.y)}" r="3.1" fill="${gold}"/>
      <circle cx="${fmt(p1.x)}" cy="${fmt(p1.y)}" r="3.1" fill="${accent}"/>
    `;
  } else {
    const isCleanDivisor = ang > 0 && 360 % ang === 0;
    const div = isCleanDivisor ? Math.round(360 / ang) : null;
    const signs = ang / 30;
    const signLabel = Number.isInteger(signs) ? `${signs} signs` : `${signs.toFixed(1)} signs`;
    if (isCleanDivisor) {
      eqTop = `360° ÷ ${div} = ${ang}°`;
      eqSub = `${String(aspectName || "ASPECT").toUpperCase()} · 1/${div} WHEEL`;
    } else {
      const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
      const g = gcd(Math.max(1, ang), 360);
      const numFrac = Math.round(ang / g);
      const denFrac = Math.round(360 / g);
      eqTop = denFrac <= 12 ? `${numFrac}/${denFrac} × 360° = ${ang}°` : `∠ ${ang}°`;
      eqSub = `${String(aspectName || "ASPECT").toUpperCase()} · ${ang}° ARC`;
    }
    spanNote = `${signLabel} · True central angle`;
    const rArc = 16;
    const q0 = { x: cx + Math.cos(a0) * rArc, y: cy + Math.sin(a0) * rArc };
    const q1 = { x: cx + Math.cos(a1) * rArc, y: cy + Math.sin(a1) * rArc };
    const rightCorner = ang === 90
      ? `<polyline points="${cx},${cy - 8.5} ${cx + 8.5},${cy - 8.5} ${cx + 8.5},${cy}" fill="none" stroke="${gold}" stroke-width="1.15"/>`
      : `<path d="M${fmt(q0.x)} ${fmt(q0.y)} A${rArc} ${rArc} 0 0 1 ${fmt(q1.x)} ${fmt(q1.y)}" fill="none" stroke="${gold}" stroke-width="1.15"/>`;
    const chordLine = ang === 60
      ? ""
      : `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${accent}" stroke-width="1.05" stroke-dasharray="2.8 2.2" opacity="0.82"/>`;
    geom = `
      <path d="M${cx} ${cy} L${fmt(p0.x)} ${fmt(p0.y)} A${r} ${r} 0 0 1 ${fmt(p1.x)} ${fmt(p1.y)} Z" fill="${accent}" fill-opacity="0.14"/>
      <path d="M${fmt(p0.x)} ${fmt(p0.y)} A${r} ${r} 0 0 1 ${fmt(p1.x)} ${fmt(p1.y)}" fill="none" stroke="${accent}" stroke-width="1.75"/>
      <line x1="${cx}" y1="${cy}" x2="${fmt(p0.x)}" y2="${fmt(p0.y)}" stroke="${gold}" stroke-width="1.05"/>
      <line x1="${cx}" y1="${cy}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${accent}" stroke-width="1.15"/>
      ${rightCorner}
      ${chordLine}
      <circle cx="${cx}" cy="${cy}" r="1.9" fill="${gold}"/>
      <circle cx="${fmt(p0.x)}" cy="${fmt(p0.y)}" r="3.0" fill="${gold}"/>
      <circle cx="${fmt(p1.x)}" cy="${fmt(p1.y)}" r="3.0" fill="${accent}"/>
    `;
  }

  return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="${esc(aspectName)} ${ang} degree central angle protractor">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${gold}" stroke-width="0.85" opacity="0.68"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 4.2}" fill="none" stroke="${muted}" stroke-width="0.45" stroke-dasharray="1.6 2.0"/>
    ${ticks}
    ${geom}
    <line x1="94" y1="16" x2="94" y2="80" stroke="${gold}" stroke-width="0.55" opacity="0.34"/>
    <text x="104" y="34" font-family="${FONT_SERIF}" font-size="14.5" font-weight="600" fill="${gold}" letter-spacing="0.3">${esc(eqTop)}</text>
    <text x="104" y="51" font-family="${FONT_SERIF}" font-size="9.5" font-weight="600" fill="${accent}" letter-spacing="0.9">${esc(eqSub)}</text>
    <text x="104" y="68" font-family="${FONT_SERIF}" font-size="10.2" font-style="italic" fill="#f2e2bc" opacity="0.88">${esc(spanNote)}</text>
    <text x="104" y="82" font-family="${FONT_SERIF}" font-size="8.6" fill="#b8a378" letter-spacing="0.4">Measured from circle center</text>
  </svg>`;
}

function svgAnimatedRetrogradeOrbit({
  phaseFrac = 0.5,
  phaseId = "retrograde",
  isInferiorPlanet = false,
  planetName = "",
} = {}) {
  // Smooth continuous parameter u in [0, 1] synced to audio/scrubber!
  const u = clamp(toFiniteNumberOrNull(phaseFrac) ?? 0.5, 0, 1);
  const pUpper = String(planetName || "").trim().toUpperCase();
  const isInferior = Boolean(isInferiorPlanet || pUpper === "MERCURY" || pUpper === "VENUS");
  const skyY = 18;
  const sunX = 110;
  const sunY = isInferior ? 46 : 90;
  const rInner = isInferior ? 16 : 42;
  const rOuter = isInferior ? 40 : 52;

  const sampleMini = (f) => {
    if (isInferior) {
      // Earth on outer track at bottom looking UP through faster inner planet toward top star band.
      const aE = (-42 + f * 84) * (Math.PI / 180);
      const aP = (-155 + f * 310) * (Math.PI / 180);
      const ox = sunX - Math.sin(aE) * rOuter;
      const oy = sunY + Math.cos(aE) * rOuter;
      const tx = sunX - Math.sin(aP) * rInner;
      const ty = sunY + Math.cos(aP) * rInner;
      const dy = ty - oy;
      const tRay = dy < -1e-3 ? (skyY - oy) / dy : 1.0;
      const sx = clamp(ox + (tx - ox) * tRay, 14, 206);
      const sy = skyY - Math.sin((f - 0.5) * Math.PI * 2) * 3.4;
      return { ex: ox, ey: oy, px: tx, py: ty, ox, oy, sx, sy };
    }
    // Superior planet: Earth faster on inner track overtaking slower outer planet at opposition (u = 0.5),
    // driving the projected star-band sightline genuinely BACKWARD (sx(0.55) < sx(0.45))!
    const radE = (-73 + f * 146 - 90) * (Math.PI / 180);
    const radP = (-24 + f * 48 - 90) * (Math.PI / 180);
    const ex = sunX + Math.cos(radE) * rInner;
    const ey = sunY + Math.sin(radE) * rInner;
    const px = sunX + Math.cos(radP) * rOuter;
    const py = sunY + Math.sin(radP) * rOuter;
    const dy = py - ey;
    const tRay = dy < -1e-3 ? (skyY - ey) / dy : 1.0;
    const sx = clamp(ex + (px - ex) * tRay, 14, 206);
    const sy = skyY - Math.sin((f - 0.5) * Math.PI * 2) * 3.6;
    return { ex, ey, px, py, ox: ex, oy: ey, sx, sy };
  };

  // Numerically locate exact stationary turning points uRx & uDir where d(sx)/df flips sign.
  let uRx = 0.27;
  let uDir = 0.73;
  const grid = [];
  for (let i = 0; i <= 48; i++) {
    const f = i / 48;
    grid.push({ f, ...sampleMini(f) });
  }
  let maxSx = -Infinity;
  let minSx = Infinity;
  for (let i = 1; i < grid.length - 1; i++) {
    if (grid[i].f < 0.5 && grid[i].sx > maxSx) {
      maxSx = grid[i].sx;
      uRx = grid[i].f;
    }
    if (grid[i].f > 0.5 && grid[i].sx < minSx) {
      minSx = grid[i].sx;
      uDir = grid[i].f;
    }
  }

  const cur = sampleMini(u);
  const isRx = u >= uRx && u <= uDir;

  // Precompute the exact S-loop trace along top star band for honest optical geometry
  let forwardInPath = "";
  let rxPath = "";
  let forwardOutPath = "";
  for (const pt of grid) {
    const cmd = `${fmt(pt.sx)} ${fmt(pt.sy)}`;
    if (pt.f <= uRx + 1e-4) forwardInPath += (forwardInPath ? " L" : "M") + cmd;
    if (pt.f >= uRx - 1e-4 && pt.f <= uDir + 1e-4) rxPath += (rxPath ? " L" : "M") + cmd;
    if (pt.f >= uDir - 1e-4) forwardOutPath += (forwardOutPath ? " L" : "M") + cmd;
  }
  const phaseLabel = phaseId === "station_rx"
    ? "STATION RX · PAUSE"
    : phaseId === "retrograde"
      ? "BACKWARD S-LOOP"
      : phaseId === "station_dir"
        ? "STATION DIRECT"
        : "EASTWARD GLIDE";

  const orbitArcs = isInferior
    ? `<circle cx="${sunX}" cy="${sunY}" r="${rInner}" fill="none" stroke="#7ceeff" stroke-width="0.85" opacity="0.72"/>
       <path d="M74 72 A${rOuter} ${rOuter} 0 0 0 146 72" fill="none" stroke="#e8c468" stroke-width="0.85" opacity="0.62"/>`
    : `<path d="M59.8 76.5 A52 52 0 0 1 160.2 76.5" fill="none" stroke="#e8c468" stroke-width="0.75" opacity="0.55"/>
       <path d="M69.4 79.1 A42 42 0 0 1 150.6 79.1" fill="none" stroke="#7ceeff" stroke-width="0.95" opacity="0.75"/>`;
  const innerCaption = isInferior ? `${planetName ? planetName : "Inner Planet"} (faster)` : "Earth (faster)";
  const outerCaption = isInferior ? "Earth (outer)" : (planetName || "Outer Planet");

  return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="Top-down orbital overtaking retrograde diagram">
    <!-- Distant starfield band -->
    <line x1="10" y1="6" x2="210" y2="6" stroke="#e8c468" stroke-width="0.45" opacity="0.38"/>
    <line x1="10" y1="28" x2="210" y2="28" stroke="#e8c468" stroke-width="0.45" opacity="0.38"/>
    <circle cx="24" cy="13" r="0.8" fill="#f2e2bc" opacity="0.65"/>
    <circle cx="56" cy="23" r="0.7" fill="#f2e2bc" opacity="0.55"/>
    <circle cx="92" cy="11" r="0.85" fill="#f2e2bc" opacity="0.7"/>
    <circle cx="144" cy="24" r="0.7" fill="#f2e2bc" opacity="0.55"/>
    <circle cx="184" cy="12" r="0.85" fill="#f2e2bc" opacity="0.68"/>
    <text x="12" y="13" font-family="${FONT_SERIF}" font-size="6.8" fill="#b8a378" letter-spacing="0.8">STARS</text>
    <text x="208" y="13" text-anchor="end" font-family="${FONT_SERIF}" font-size="6.8" font-weight="600" fill="${isRx ? "#e86b58" : "#7ceeff"}" letter-spacing="0.7">${phaseLabel}</text>

    <!-- Apparent S-loop on star band -->
    <path d="${forwardInPath}" fill="none" stroke="#e8c468" stroke-width="1.05" opacity="0.78" stroke-linecap="round"/>
    <path d="${forwardOutPath}" fill="none" stroke="#f6d479" stroke-width="1.05" opacity="0.82" stroke-linecap="round"/>
    <path d="${rxPath}" fill="none" stroke="#e86b58" stroke-width="1.7" opacity="0.96" stroke-linecap="round"/>

    <!-- Concentric orbital arcs around Sun -->
    ${orbitArcs}

    <!-- Live collinear sightline Earth -> Planet -> Distant Stars -->
    <line x1="${fmt(cur.ox)}" y1="${fmt(cur.oy)}" x2="${fmt(cur.sx)}" y2="${fmt(cur.sy)}" stroke="${isRx ? "#e86b58" : "#7ceeff"}" stroke-width="0.95" stroke-dasharray="2.4 2.0" opacity="0.88"/>

    <!-- Apparent star position beacon -->
    <circle cx="${fmt(cur.sx)}" cy="${fmt(cur.sy)}" r="3.2" fill="${isRx ? "#e86b58" : "#7ceeff"}" opacity="0.28"/>
    <circle cx="${fmt(cur.sx)}" cy="${fmt(cur.sy)}" r="1.8" fill="${isRx ? "#e86b58" : "#f6d479"}"/>

    <!-- Moving Planet & Earth markers -->
    <circle cx="${fmt(cur.px)}" cy="${fmt(cur.py)}" r="2.7" fill="${isInferior ? "#7ceeff" : "#f6d479"}" stroke="#040b11" stroke-width="0.6"/>
    <circle cx="${fmt(cur.ex)}" cy="${fmt(cur.ey)}" r="2.9" fill="${isInferior ? "#f6d479" : "#7ceeff"}" stroke="#ffffff" stroke-width="0.6"/>

    <!-- Radiant mini Sun & orbit captions -->
    <circle cx="${sunX}" cy="${sunY}" r="3.6" fill="#f6d479"/>
    <text x="12" y="72" font-family="${FONT_SERIF}" font-size="7.6" fill="#e8c468">${esc(outerCaption)}</text>
    <text x="12" y="88" font-family="${FONT_SERIF}" font-size="7.6" fill="#7ceeff">${esc(innerCaption)}</text>
    <text x="208" y="88" text-anchor="end" font-family="${FONT_SERIF}" font-size="7.2" fill="#b8a378">SUN</text>
  </svg>`;
}

function svgPrecessionWobble({ year = null, driftDeg = null, phase = "time_travel" } = {}) {
  const defaultEndYear = Math.max(2026, new Date().getUTCFullYear());
  const yNum = Math.round(toFiniteNumberOrNull(year) ?? defaultEndYear);
  const endYr = Math.max(defaultEndYear, yNum);
  const yearLabel = yNum === 0
    ? "1 BCE"
    : yNum < 0
      ? `${Math.abs(yNum)} BCE`
      : `${yNum} CE`;
  const spanYears = Math.max(1, endYr - -150);
  const frac = clamp((yNum - -150) / spanYears, 0, 1);
  const needleX = 104 + frac * 102;
  const coneAng = (frac * Math.PI * 1.15) - 0.6;
  const tipX = 44 + Math.cos(coneAng) * 16;
  const tipY = 21 + Math.sin(coneAng) * 4.8;
  // Honor explicit `driftDeg` directly without double-multiplying by `frac`.
  const explicitDrift = toFiniteNumberOrNull(driftDeg);
  const curDrift = explicitDrift !== null
    ? Math.max(0, Math.round(explicitDrift))
    : Math.max(0, Math.round((spanYears / 71.6) * frac));
  const driftTxt = curDrift > 0 ? `−${curDrift}°` : "0°";

  // Step 1 ("equinox") shows the clean 30° Tropical March Equinox anchor without contradicting Step 2's modern drift!
  if (phase === "equinox") {
    return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="March Equinox 0 to 30 degree Aries anchor">
      <circle cx="44" cy="48" r="32" fill="none" stroke="#e8c468" stroke-width="0.95" opacity="0.72"/>
      <path d="M44 48 L44 16 A32 32 0 0 1 60 20.3 Z" fill="#7ceeff" fill-opacity="0.22" stroke="#7ceeff" stroke-width="1.25"/>
      <circle cx="44" cy="16" r="2.6" fill="#f6d479"/>
      <line x1="88" y1="14" x2="88" y2="82" stroke="#e8c468" stroke-width="0.55" opacity="0.34"/>
      <text x="98" y="31" font-family="${FONT_SERIF}" font-size="14.5" font-weight="600" fill="#f6d479">0°–30° ARIES</text>
      <text x="98" y="48" font-family="${FONT_SERIF}" font-size="9.2" font-weight="600" fill="#7ceeff" letter-spacing="0.6">MARCH EQUINOX ANCHOR</text>
      <text x="98" y="65" font-family="${FONT_SERIF}" font-size="9.8" font-style="italic" fill="#f2e2bc">12 equal 30° seasonal slices</text>
      <text x="98" y="80" font-family="${FONT_SERIF}" font-size="8.6" fill="#b8a378">360° calibrated outer rim</text>
    </svg>`;
  }

  // Equinox crossed from Aries into Pisces near 68 BCE (astronomical year -68).
  const subTxt = phase === "both_layers"
    ? "TROPICAL 30° + IAU STARS"
    : (yNum < -68 ? "EQUINOX IN ARIES STARS" : "EQUINOX NOW IN PISCES");

  return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="Earth axial precession wobble and 2200 year epoch timeline">
    <!-- Left: Tilted spinning Earth & 25,772-yr precession cone -->
    <ellipse cx="44" cy="21" rx="16" ry="4.8" fill="none" stroke="#7ceeff" stroke-width="0.9" stroke-dasharray="2.4 1.8" opacity="0.82"/>
    <line x1="44" y1="62" x2="${fmt(tipX)}" y2="${fmt(tipY)}" stroke="#f6d479" stroke-width="1.25"/>
    <circle cx="${fmt(tipX)}" cy="${fmt(tipY)}" r="2.2" fill="#7ceeff"/>
    <circle cx="44" cy="62" r="15.5" fill="none" stroke="#e8c468" stroke-width="0.95" opacity="0.85"/>
    <ellipse cx="44" cy="62" rx="15.5" ry="4.6" fill="none" stroke="#7ceeff" stroke-width="0.65" opacity="0.58" transform="rotate(-18 44 62)"/>
    <text x="44" y="89" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.2" fill="#b8a378" letter-spacing="0.5">23.4° WOBBLE</text>

    <!-- Right: Live 150 BCE -> ${endYr} CE Epoch Timeline -->
    <line x1="92" y1="14" x2="92" y2="82" stroke="#e8c468" stroke-width="0.55" opacity="0.34"/>
    <text x="102" y="29" font-family="${FONT_SERIF}" font-size="14.5" font-weight="600" fill="#f6d479" letter-spacing="0.3">${esc(yearLabel)}</text>
    <text x="206" y="29" text-anchor="end" font-family="${FONT_SERIF}" font-size="11.5" font-weight="600" fill="#7ceeff">${driftTxt}</text>
    <text x="102" y="45" font-family="${FONT_SERIF}" font-size="8.4" font-weight="600" fill="#7ceeff" letter-spacing="0.45">${esc(subTxt)}</text>

    <!-- Calibrated Epoch Rail -->
    <line x1="104" y1="62" x2="206" y2="62" stroke="#e8c468" stroke-width="0.85" opacity="0.5"/>
    <line x1="104" y1="62" x2="${fmt(needleX)}" y2="62" stroke="#7ceeff" stroke-width="1.5"/>
    <polygon points="${fmt(needleX)},56 ${fmt(needleX + 3.5)},62 ${fmt(needleX)},68 ${fmt(needleX - 3.5)},62" fill="#f6d479"/>
    <text x="104" y="80" font-family="${FONT_SERIF}" font-size="8.2" fill="#b8a378">150 BCE</text>
    <text x="206" y="80" text-anchor="end" font-family="${FONT_SERIF}" font-size="8.2" fill="#b8a378">${endYr} CE</text>
  </svg>`;
}

function formatCompactNatalLabel(raw) {
  const s = String(raw || "Natal Point").trim();
  return s
    .replace(/\bAscendant\b/i, "ASC")
    .replace(/\bMidheaven\b/i, "MC")
    .replace(/\bDescendant\b/i, "DSC")
    .replace(/\bImum\s*Coeli\b/i, "IC")
    .replace(/\bNorth\s*Node\b/i, "N. Node")
    .replace(/\bSouth\s*Node\b/i, "S. Node");
}

function svgPersonalNatalRibbon({
  natalChart,
  dailyBrief,
  activeTransitHit = null,
  mode = "natal_card",
  activeLegendKey = null,
  timeUnknown = false,
} = {}) {
  const isNoonChart = Boolean(timeUnknown || !natalChart?.risingSign);
  const sunDeg = toFiniteNumberOrNull(natalChart?.sunSign?.degInSign);
  const moonDeg = toFiniteNumberOrNull(natalChart?.moonSign?.degInSign);
  const ascDeg = toFiniteNumberOrNull(natalChart?.risingSign?.degInSign);
  const sun = natalChart?.sunSign?.name
    ? (sunDeg !== null ? `${Math.floor(sunDeg)}° ${natalChart.sunSign.name}` : natalChart.sunSign.name)
    : "Birth Sky";
  const moon = natalChart?.moonSign?.name
    ? (moonDeg !== null ? `${Math.floor(moonDeg)}° ${natalChart.moonSign.name}` : natalChart.moonSign.name)
    : "—";
  const asc = isNoonChart
    ? "Add Time"
    : (natalChart?.risingSign?.name
        ? (ascDeg !== null ? `${Math.floor(ascDeg)}° ${natalChart.risingSign.name}` : natalChart.risingSign.name)
        : "—");
  const ascHeader = isNoonChart ? "NOON CHART" : "RISING";
  const topHit = activeTransitHit || (dailyBrief?.highlights || []).find((h) => h.kind === "aspect") || null;

  if (mode === "active_transit" && topHit) {
    const tName = topHit.transitBodyName || topHit.transitPlanet || "Planet";
    const nName = formatCompactNatalLabel(topHit.natalLabel || topHit.natalBodyName || "Natal Point");
    const hitAngle = toFiniteNumberOrNull(topHit.angleDeg);
    const hitOrb = toFiniteNumberOrNull(topHit.orbDeg);
    const ang = hitAngle !== null ? `${Math.round(hitAngle)}°` : "";
    const asp = topHit.aspectName || "Aspect";
    const orb = hitOrb !== null ? `${Math.abs(hitOrb).toFixed(1)}° orb` : "Active";
    const isActor = activeLegendKey === "actor" || activeLegendKey === "cyan_marker";
    const isBeam = activeLegendKey === "angle" || activeLegendKey === "beam";
    const isTarget = activeLegendKey === "target" || activeLegendKey === "gold_diamond";
    const headerFill = isBeam ? "#7ceeff" : "#e8c468";
    const actorOp = !activeLegendKey || isActor || isBeam ? "1" : "0.62";
    const beamOp = !activeLegendKey || isBeam ? "1" : "0.68";
    const targetOp = !activeLegendKey || isTarget || isBeam ? "1" : "0.62";

    const headerTxt = topHit.customHeader || (isBeam ? "TIGHTEST ACTIVE BEAM TONIGHT" : "LIVE IN YOUR CHART TONIGHT");

    return `<svg class="guided-mini-svg" viewBox="0 0 220 82" role="img" aria-label="Your closest active transit beam">
      <text x="110" y="14" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.4" font-weight="600" fill="${headerFill}" letter-spacing="1.0">${esc(headerTxt)}</text>
      <line x1="16" y1="21" x2="204" y2="21" stroke="${headerFill}" stroke-width="0.55" opacity="0.42"/>
      <g opacity="${actorOp}">
        ${isActor || isBeam ? `<circle cx="24" cy="45" r="7.2" fill="#7ceeff" fill-opacity="0.22" stroke="#7ceeff" stroke-width="0.85" opacity="0.9"/>` : ""}
        <circle cx="24" cy="45" r="4.0" fill="#7ceeff"/>
        <text x="34" y="48.5" font-family="${FONT_SERIF}" font-size="11.2" font-weight="600" fill="#7ceeff">${esc(tName)}</text>
      </g>
      <g opacity="${beamOp}">
        ${isBeam ? `<line x1="82" y1="44.5" x2="128" y2="44.5" stroke="#7ceeff" stroke-width="4.2" opacity="0.24" stroke-linecap="round"/>` : ""}
        <line x1="82" y1="44.5" x2="128" y2="44.5" stroke="${isBeam ? "#7ceeff" : "#f6d479"}" stroke-width="${isBeam ? "1.75" : "1.2"}" stroke-dasharray="3 2"/>
        <text x="105" y="37" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.4" font-weight="600" fill="${isBeam ? "#7ceeff" : "#f6d479"}">${esc(ang)} ${esc(asp)}</text>
      </g>
      <g opacity="${targetOp}">
        ${isTarget || isBeam ? `<polygon points="136,36.8 144.2,45 136,53.2 127.8,45" fill="#f6d479" fill-opacity="0.20" stroke="#f6d479" stroke-width="0.8"/>` : ""}
        <polygon points="136,40 141,45 136,50 131,45" fill="${isTarget || isBeam ? "#f6d479" : "none"}" fill-opacity="0.35" stroke="#f6d479" stroke-width="1.35"/>
        <text x="147" y="48.5" font-family="${FONT_SERIF}" font-size="10.8" font-weight="600" fill="#f2e2bc">${esc(nName)}</text>
      </g>
      <text x="110" y="71" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.0" font-style="italic" fill="#b8a378">${esc(orb)} · Live Blue Ring to Birth Gold Diamond</text>
    </svg>`;
  }

  const isBirth = activeLegendKey === "gold_diamond" || activeLegendKey === "natal_diamond";
  const isTonight = activeLegendKey === "cyan_marker" || activeLegendKey === "live_planet";
  const isBeam = activeLegendKey === "beam";
  const headerTxt = isBirth
    ? "LAYER 1 · FROZEN BIRTH SKY"
    : isTonight
      ? "LAYER 2 · TONIGHT'S LIVE SKY"
      : isBeam
        ? "ACTIVE BEAM · LIVE TO BIRTH"
        : "BIRTH SKY VS. TONIGHT'S SKY";
  const headerCol = isTonight || isBeam ? "#7ceeff" : "#f6d479";
  const birthOp = isTonight ? "0.52" : "1";
  const tonightOp = isBirth ? "0.46" : "1";
  const beamLit = isBeam;

  return `<svg class="guided-mini-svg" viewBox="0 0 220 88" role="img" aria-label="Your personal birth sky blueprint versus tonight's live sky">
    <text x="110" y="13" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.2" font-weight="600" fill="${headerCol}" letter-spacing="1.0">${esc(headerTxt)}</text>
    <line x1="16" y1="19" x2="204" y2="19" stroke="${headerCol}" stroke-width="0.55" opacity="0.42"/>
    <g opacity="${birthOp}">
      <text x="38" y="34" text-anchor="middle" font-family="${FONT_SERIF}" font-size="7.8" fill="#b8a378" letter-spacing="0.7">SUN</text>
      <text x="38" y="49" text-anchor="middle" font-family="${FONT_SERIF}" font-size="10.6" font-weight="600" fill="#f6d479">${esc(sun)}</text>
      <line x1="76" y1="26" x2="76" y2="54" stroke="#e8c468" stroke-width="0.45" opacity="0.32"/>
      <text x="110" y="34" text-anchor="middle" font-family="${FONT_SERIF}" font-size="7.8" fill="#b8a378" letter-spacing="0.7">MOON</text>
      <text x="110" y="49" text-anchor="middle" font-family="${FONT_SERIF}" font-size="10.6" font-weight="600" fill="#f2e2bc">${esc(moon)}</text>
      <line x1="144" y1="26" x2="144" y2="54" stroke="#e8c468" stroke-width="0.45" opacity="0.32"/>
      <text x="182" y="34" text-anchor="middle" font-family="${FONT_SERIF}" font-size="7.8" fill="#b8a378" letter-spacing="0.7">${esc(ascHeader)}</text>
      <text x="182" y="49" text-anchor="middle" font-family="${FONT_SERIF}" font-size="10.6" font-weight="600" fill="${isNoonChart ? "#b8a378" : "#f6d479"}">${esc(asc)}</text>
    </g>
    <line x1="16" y1="59" x2="204" y2="59" stroke="#e8c468" stroke-width="0.45" opacity="0.30"/>
    <!-- Dual-Layer Key Strip: Gold Diamond (Birth) -- Beam -- Cyan Ring (Tonight) -->
    <g opacity="${birthOp}">
      ${isBirth || beamLit ? `<polygon points="24,67.5 30.5,74 24,80.5 17.5,74" fill="#f6d479" fill-opacity="0.22" stroke="#f6d479" stroke-width="0.7"/>` : ""}
      <polygon points="24,69.8 28.2,74 24,78.2 19.8,74" fill="${isBirth ? "#f6d479" : "none"}" fill-opacity="0.45" stroke="#f6d479" stroke-width="1.25"/>
      <text x="33" y="77.2" font-family="${FONT_SERIF}" font-size="8.6" font-weight="${isBirth ? "600" : "500"}" fill="#f6d479">Birth Sky</text>
    </g>
    <g opacity="${beamLit ? "1" : "0.46"}">
      ${beamLit ? `<line x1="82" y1="74" x2="132" y2="74" stroke="#7ceeff" stroke-width="4.2" opacity="0.24" stroke-linecap="round"/>` : ""}
      <line x1="82" y1="74" x2="132" y2="74" stroke="${beamLit ? "#7ceeff" : "#e8c468"}" stroke-width="${beamLit ? "1.6" : "0.9"}" stroke-dasharray="3 2"/>
      ${beamLit ? `<text x="107" y="69.5" text-anchor="middle" font-family="${FONT_SERIF}" font-size="7.2" font-weight="600" fill="#7ceeff" letter-spacing="0.6">BEAM</text>` : ""}
    </g>
    <g opacity="${tonightOp}">
      ${isTonight || beamLit ? `<circle cx="144" cy="74" r="6.2" fill="#7ceeff" fill-opacity="0.22" stroke="#7ceeff" stroke-width="0.75"/>` : ""}
      <circle cx="144" cy="74" r="3.4" fill="none" stroke="#7ceeff" stroke-width="1.25"/>
      <circle cx="144" cy="74" r="1.4" fill="#7ceeff"/>
      <text x="152" y="77.2" font-family="${FONT_SERIF}" font-size="8.6" font-weight="${isTonight ? "600" : "500"}" fill="#7ceeff">Tonight</text>
    </g>
  </svg>`;
}

function svgPlanetDriveKey({ activeLegendKey = null } = {}) {
  const isM = activeLegendKey === "Mercury";
  const isV = activeLegendKey === "Venus";
  const isJ = activeLegendKey === "Jupiter";
  return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="Planetary drives: Mercury, Venus, and Jupiter">
    <!-- Left: Concentric orbital speeds around Sun -->
    <circle cx="44" cy="48" r="4.0" fill="#f6d479"/>
    <circle cx="44" cy="48" r="13" fill="none" stroke="#7ceeff" stroke-width="${isM ? "1.4" : "0.7"}" opacity="${isM ? "1" : "0.52"}"/>
    <circle cx="44" cy="48" r="22" fill="none" stroke="#f6d479" stroke-width="${isV ? "1.4" : "0.7"}" opacity="${isV ? "1" : "0.52"}"/>
    <circle cx="44" cy="48" r="32" fill="none" stroke="#7ceeff" stroke-width="${isJ ? "1.4" : "0.7"}" opacity="${isJ ? "1" : "0.52"}"/>
    <circle cx="57" cy="48" r="${isM ? "3.2" : "2.2"}" fill="#7ceeff"/>
    <circle cx="44" cy="26" r="${isV ? "3.2" : "2.2"}" fill="#f6d479"/>
    <circle cx="12" cy="48" r="${isJ ? "3.4" : "2.4"}" fill="#7ceeff"/>
    <line x1="88" y1="14" x2="88" y2="82" stroke="#e8c468" stroke-width="0.55" opacity="0.34"/>
    <text x="98" y="27" font-family="${FONT_SERIF}" font-size="10.2" font-weight="600" fill="${isM ? "#7ceeff" : "#f2e2bc"}">Mercury · Thought (88d)</text>
    <text x="98" y="51" font-family="${FONT_SERIF}" font-size="10.2" font-weight="600" fill="${isV ? "#f6d479" : "#f2e2bc"}">Venus · Value (225d)</text>
    <text x="98" y="75" font-family="${FONT_SERIF}" font-size="10.2" font-weight="600" fill="${isJ ? "#7ceeff" : "#f2e2bc"}">Jupiter · Growth (12yr)</text>
  </svg>`;
}

function svgHousesWheel({ natalChart, activeHouse = null, activeLegendKey = null, timeUnknown = false } = {}) {
  const cx = 44, cy = 48, r = 34;
  const isNoon = Boolean(timeUnknown || !natalChart?.risingSign?.name);
  const ascSign = isNoon ? null : natalChart.risingSign.name;
  const legendToHouse = { asc: 1, ic: 4, dsc: 7, mc: 10 };
  const parsedHouse = toFiniteNumberOrNull(activeHouse);
  const litHouse = isNoon ? null : (parsedHouse !== null ? Math.round(parsedHouse) : (legendToHouse[activeLegendKey] || null));

  let spokes = "";
  let activeTip = "";
  for (let i = 0; i < 12; i++) {
    const houseNum = i + 1;
    const a = Math.PI - (i * Math.PI) / 6;
    const tx = cx + Math.cos(a) * r;
    const ty = cy + Math.sin(a) * r;
    const isCard = i % 3 === 0;
    const isLit = litHouse === houseNum;
    const strokeCol = isLit ? "#7ceeff" : isCard ? "#f6d479" : "#7ceeff";
    const strokeW = isLit ? "2.1" : isCard ? "1.05" : "0.55";
    const opacity = isLit ? "1" : isCard ? "0.78" : "0.42";
    spokes += `<line x1="${cx}" y1="${cy}" x2="${fmt(tx)}" y2="${fmt(ty)}" stroke="${strokeCol}" stroke-width="${strokeW}" ${isCard || isLit ? "" : 'stroke-dasharray="2 2"'} opacity="${opacity}"/>`;
    if (isLit) {
      activeTip = `
        <circle cx="${fmt(tx)}" cy="${fmt(ty)}" r="6.2" fill="#7ceeff" fill-opacity="0.22" stroke="#7ceeff" stroke-width="0.9"/>
        <circle cx="${fmt(tx)}" cy="${fmt(ty)}" r="3.0" fill="#7ceeff"/>
      `;
    }
  }
  if (!activeTip) {
    activeTip = `<circle cx="${cx - r}" cy="${cy}" r="2.8" fill="#7ceeff"/>`;
  }

  const cardCell = (houseNum, x, y, text) => {
    const isLit = litHouse === houseNum;
    const fill = isLit ? "#7ceeff" : "#f2e2bc";
    const op = !litHouse || isLit ? "1" : "0.56";
    const weight = isLit ? "600" : "500";
    const ul = isLit
      ? `<line x1="${x}" y1="${y + 3}" x2="${x + text.length * 4.5}" y2="${y + 3}" stroke="#7ceeff" stroke-width="0.85" opacity="0.9"/>`
      : "";
    return `<text x="${x}" y="${y}" font-family="${FONT_SERIF}" font-size="8.8" font-weight="${weight}" fill="${fill}" opacity="${op}">${esc(text)}</text>${ul}`;
  };

  return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="12 Whole-Sign Houses horizon wheel">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#f6d479" stroke-width="0.95" opacity="0.82"/>
    <circle cx="${cx}" cy="${cy}" r="2.0" fill="#f6d479"/>
    ${spokes}
    ${activeTip}
    <line x1="86" y1="14" x2="86" y2="82" stroke="#e8c468" stroke-width="0.55" opacity="0.34"/>
    <text x="94" y="22" font-family="${FONT_SERIF}" font-size="10.2" font-weight="600" fill="#f6d479">${isNoon ? "NOON CHART · SKY MAP" : "12 PERSONAL HOUSES"}</text>
    <text x="94" y="36" font-family="${FONT_SERIF}" font-size="8.8" fill="#7ceeff">${isNoon ? "Add Birth Time to Unlock" : `East Horizon · ${esc(ascSign)} Rising`}</text>
    ${cardCell(1, 94, 53, "1st Self")}
    ${cardCell(4, 152, 53, "4th Home")}
    ${cardCell(7, 94, 68, "7th Love")}
    ${cardCell(10, 152, 68, "10th Career")}
    <text x="94" y="84" font-family="${FONT_SERIF}" font-size="7.8" font-style="italic" fill="#b8a378">${isNoon ? "Sun, Moon &amp; planets stay exact" : "Locked by birth minute &amp; place"}</text>
  </svg>`;
}

function svgElementsTriad({ element = "Fire", signIndices = [0, 4, 8], activeLegendKey = null } = {}) {
  const cx = 48, cy = 48, r = 35;
  const col = element === "Fire" ? "#f09a5e" : element === "Earth" ? "#e8c468" : "#7ceeff";
  const signFull = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
  ];
  const pts = signIndices.map((idx) => {
    const a = ((idx * 30 - 90) * Math.PI) / 180;
    const name = signFull[idx % 12];
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, name, isLit: activeLegendKey === name };
  });
  const poly = pts.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(" ");
  const desc = {
    Fire: ["WARMTH · INITIATIVE", "Aries · Leo · Sagittarius"],
    Earth: ["CRAFT · STABILITY", "Taurus · Virgo · Capricorn"],
    Air: ["MIND · PERSPECTIVE", "Gemini · Libra · Aquarius"],
    Water: ["INSTINCT · DEPTH", "Cancer · Scorpio · Pisces"],
  }[element] || ["ELEMENTAL TRIAD", ""];

  return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="${esc(element)} 120 degree elemental triad">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e8c468" stroke-width="0.75" opacity="0.6"/>
    <polygon points="${poly}" fill="${col}" fill-opacity="0.14" stroke="${col}" stroke-width="1.35"/>
    ${pts.map((p) => (p.isLit
      ? `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="6.4" fill="${col}" fill-opacity="0.26" stroke="${col}" stroke-width="0.9"/><circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="3.4" fill="${col}"/>`
      : `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="2.8" fill="${col}" opacity="${activeLegendKey ? "0.62" : "1"}"/>`)).join("")}
    <line x1="94" y1="16" x2="94" y2="80" stroke="#e8c468" stroke-width="0.55" opacity="0.34"/>
    <text x="104" y="32" font-family="${FONT_SERIF}" font-size="13.5" font-weight="600" fill="${col}">${esc(element.toUpperCase())} TRIAD</text>
    <text x="104" y="49" font-family="${FONT_SERIF}" font-size="9.5" fill="#f6d479" letter-spacing="0.7">${esc(desc[0])}</text>
    <text x="104" y="65" font-family="${FONT_SERIF}" font-size="10.0" font-style="italic" fill="#f2e2bc">${esc(desc[1])}</text>
    <text x="104" y="80" font-family="${FONT_SERIF}" font-size="7.8" fill="#b8a378">120° · Cardinal · Fixed · Mutable</text>
  </svg>`;
}

function svgRhythmCompare({ activeLegendKey = null } = {}) {
  const isMoon = activeLegendKey === "Moon";
  const isJup = activeLegendKey === "Jupiter";
  const isSat = activeLegendKey === "Saturn";
  const moonOp = !activeLegendKey || isMoon ? "1" : "0.48";
  const jupOp = !activeLegendKey || isJup || isSat ? (isSat ? "0.78" : "1") : "0.48";
  const satOp = !activeLegendKey || isSat || isJup ? (isJup ? "0.92" : "1") : "0.48";

  return `<svg class="guided-mini-svg" viewBox="0 0 220 94" role="img" aria-label="Fast Moon vs Slow Jupiter and Saturn rhythm comparison">
    <!-- Track 1: Moon (~13.2°/day · 6-24 Hours) -->
    <g opacity="${moonOp}">
      <text x="14" y="15" font-family="${FONT_SERIF}" font-size="8.4" font-weight="600" fill="#7ceeff" letter-spacing="0.7">MOON · ~13.2° / DAY</text>
      <text x="206" y="15" text-anchor="end" font-family="${FONT_SERIF}" font-size="8.2" fill="#f2e2bc">6–24 Hours</text>
      <line x1="14" y1="24" x2="206" y2="24" stroke="#e8c468" stroke-width="0.6" opacity="0.38"/>
      ${isMoon ? `<line x1="14" y1="24" x2="186" y2="24" stroke="#7ceeff" stroke-width="4.4" opacity="0.22" stroke-linecap="round"/>` : ""}
      <line x1="14" y1="24" x2="186" y2="24" stroke="#7ceeff" stroke-width="${isMoon ? "2.2" : "1.7"}" stroke-linecap="round"/>
      ${isMoon ? `<circle cx="186" cy="24" r="5.6" fill="#7ceeff" fill-opacity="0.22"/>` : ""}
      <circle cx="186" cy="24" r="${isMoon ? "3.2" : "2.8"}" fill="#7ceeff"/>
    </g>

    <!-- Track 2: Jupiter (12y · Weeks to Months) -->
    <g opacity="${jupOp}">
      <text x="14" y="45" font-family="${FONT_SERIF}" font-size="8.4" font-weight="600" fill="#f6d479" letter-spacing="0.7">JUPITER · 12 YR ORBIT</text>
      <text x="206" y="45" text-anchor="end" font-family="${FONT_SERIF}" font-size="8.2" fill="#f2e2bc">Weeks – Months</text>
      <line x1="14" y1="54" x2="206" y2="54" stroke="#e8c468" stroke-width="0.6" opacity="0.38"/>
      ${isJup ? `<line x1="14" y1="54" x2="82" y2="54" stroke="#f6d479" stroke-width="4.4" opacity="0.24" stroke-linecap="round"/>` : ""}
      <line x1="14" y1="54" x2="82" y2="54" stroke="#f6d479" stroke-width="${isJup ? "2.2" : "1.7"}" stroke-linecap="round"/>
      ${isJup ? `<circle cx="82" cy="54" r="5.6" fill="#f6d479" fill-opacity="0.24"/>` : ""}
      <circle cx="82" cy="54" r="${isJup ? "3.2" : "2.8"}" fill="#f6d479"/>
    </g>

    <!-- Track 3: Saturn (29y · Months to Years) -->
    <g opacity="${satOp}">
      <text x="14" y="75" font-family="${FONT_SERIF}" font-size="8.4" font-weight="600" fill="${isSat ? "#f6d479" : "#e8c468"}" letter-spacing="0.7">SATURN · 29 YR ORBIT</text>
      <text x="206" y="75" text-anchor="end" font-family="${FONT_SERIF}" font-size="8.2" fill="#f2e2bc">Months – Years</text>
      <line x1="14" y1="84" x2="206" y2="84" stroke="#e8c468" stroke-width="0.6" opacity="0.38"/>
      ${isSat || isJup ? `<line x1="14" y1="84" x2="50" y2="84" stroke="#f6d479" stroke-width="4.0" opacity="${isSat ? "0.26" : "0.14"}" stroke-linecap="round"/>` : ""}
      <line x1="14" y1="84" x2="50" y2="84" stroke="${isSat ? "#f6d479" : "#e8c468"}" stroke-width="${isSat ? "2.2" : "1.7"}" stroke-linecap="round"/>
      ${isSat ? `<circle cx="50" cy="84" r="5.6" fill="#f6d479" fill-opacity="0.24"/>` : ""}
      <circle cx="50" cy="84" r="${isSat ? "3.2" : "2.7"}" fill="${isSat ? "#f6d479" : "#e8c468"}"/>
    </g>
  </svg>`;
}

function svgSignSliceMini({
  activeLegendKey = null,
  primarySign = "Sun Sign",
  primaryStyle = "STYLE",
  contrastSign = "Next Sign",
  contrastStyle = "CONTRAST",
} = {}) {
  const cx = 36, cy = 48, r = 28;
  const pSign = String(primarySign || "Sun Sign");
  const cSign = String(contrastSign || "Next Sign");
  const activeNorm = String(activeLegendKey || "").trim().toLowerCase();
  const isGem = Boolean(activeNorm && activeNorm === pSign.toLowerCase());
  const isTau = Boolean(activeNorm && activeNorm === cSign.toLowerCase());

  // Adjacent 30° zodiac slices: Contrast (30°..60° from top) and Primary (60°..90° from top)
  const rad = (deg) => ((deg - 90) * Math.PI) / 180;
  const pt = (deg, radR = r) => ({ x: cx + Math.cos(rad(deg)) * radR, y: cy + Math.sin(rad(deg)) * radR });
  const t0 = pt(30), t1 = pt(60), g1 = pt(90);
  const mPos = isTau ? pt(45, r * 0.62) : pt(75, r * 0.62);

  let ticks = "";
  for (let i = 0; i < 12; i++) {
    const pIn = pt(i * 30, r - 3.2);
    const pOut = pt(i * 30, r);
    ticks += `<line x1="${fmt(pIn.x)}" y1="${fmt(pIn.y)}" x2="${fmt(pOut.x)}" y2="${fmt(pOut.y)}" stroke="#e8c468" stroke-width="0.55" opacity="0.48"/>`;
  }

  const gemFillOp = isGem ? "0.30" : isTau ? "0.08" : "0.20";
  const gemStrokeW = isGem ? "1.65" : "0.85";
  const tauFillOp = isTau ? "0.30" : isGem ? "0.08" : "0.18";
  const tauStrokeW = isTau ? "1.65" : "0.85";

  const gemTextOp = isTau ? "0.46" : "1";
  const tauTextOp = isGem ? "0.46" : "1";

  return `<svg class="guided-mini-svg" viewBox="0 0 220 96" role="img" aria-label="30 degree zodiac slice showing Sun style in ${esc(pSign)} versus ${esc(cSign)}">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e8c468" stroke-width="0.85" opacity="0.68"/>
    ${ticks}
    <!-- Contrast 30° Slice (Gold) -->
    <path d="M${cx} ${cy} L${fmt(t0.x)} ${fmt(t0.y)} A${r} ${r} 0 0 1 ${fmt(t1.x)} ${fmt(t1.y)} Z" fill="#f6d479" fill-opacity="${tauFillOp}" stroke="#f6d479" stroke-width="${tauStrokeW}"/>
    <!-- Primary 30° Slice (Cyan) -->
    <path d="M${cx} ${cy} L${fmt(t1.x)} ${fmt(t1.y)} A${r} ${r} 0 0 1 ${fmt(g1.x)} ${fmt(g1.y)} Z" fill="#7ceeff" fill-opacity="${gemFillOp}" stroke="#7ceeff" stroke-width="${gemStrokeW}"/>
    <!-- Planet Marker inside Active Slice -->
    <circle cx="${fmt(mPos.x)}" cy="${fmt(mPos.y)}" r="5.0" fill="${isTau ? "#f6d479" : "#7ceeff"}" fill-opacity="0.24"/>
    <circle cx="${fmt(mPos.x)}" cy="${fmt(mPos.y)}" r="2.4" fill="${isTau ? "#f6d479" : "#7ceeff"}"/>
    <circle cx="${cx}" cy="${cy}" r="1.6" fill="#f6d479"/>
    <line x1="72" y1="14" x2="72" y2="82" stroke="#e8c468" stroke-width="0.55" opacity="0.34"/>
    <text x="79" y="25" font-family="${FONT_SERIF}" font-size="11.4" font-weight="600" fill="#f6d479">360° ÷ 12 = 30° SIGN</text>
    <g opacity="${gemTextOp}">
      ${isGem ? `<line x1="79" y1="47.5" x2="212" y2="47.5" stroke="#7ceeff" stroke-width="0.8" opacity="0.75"/>` : ""}
      <text x="79" y="44" font-family="${FONT_SERIF}" font-size="7.6" font-weight="${isGem ? "600" : "500"}" fill="#7ceeff" letter-spacing="0.12">SUN [CORE SELF] × ${esc(pSign.toUpperCase())} [${esc(String(primaryStyle || "STYLE").toUpperCase())}]</text>
    </g>
    <g opacity="${tauTextOp}">
      ${isTau ? `<line x1="79" y1="65.5" x2="214" y2="65.5" stroke="#f6d479" stroke-width="0.8" opacity="0.75"/>` : ""}
      <text x="79" y="62" font-family="${FONT_SERIF}" font-size="7.6" font-weight="${isTau ? "600" : "500"}" fill="#f6d479" letter-spacing="0.12">SUN [CORE SELF] × ${esc(cSign.toUpperCase())} [${esc(String(contrastStyle || "CONTRAST").toUpperCase())}]</text>
    </g>
    <text x="79" y="81" font-family="${FONT_SERIF}" font-size="8.2" font-style="italic" fill="#b8a378">Same Core Self · Sign colors style</text>
  </svg>`;
}

export function renderGuidedMiniDiagram(kind, ctx = {}) {
  switch (kind) {
    case "aspect_protractor":
      return svgTrueCenterProtractor({
        angleDeg: ctx.aspectAngle ?? 60,
        aspectName: ctx.aspectName || "Sextile",
        natalChart: ctx.natalChart || null,
        dailyBrief: ctx.dailyBrief || null,
        activeTransitHit: ctx.activeTransitHit || null,
        timeUnknown: Boolean(ctx.timeUnknown),
        synthesis: ctx.synthesis || null,
      });
    case "retrograde_orbit":
      return svgAnimatedRetrogradeOrbit({
        phaseFrac: ctx.rxFrac ?? 0.5,
        phaseId: ctx.rxPhase || "retrograde",
        isInferiorPlanet: Boolean(ctx.isInferiorPlanet),
        planetName: ctx.planetName || "",
      });
    case "precession_wobble":
      return svgPrecessionWobble({
        year: ctx.precessionYear ?? null,
        driftDeg: ctx.precessionDriftDeg ?? null,
        phase: ctx.precessionPhase || "time_travel",
      });
    case "natal_card":
      return svgPersonalNatalRibbon({
        natalChart: ctx.natalChart,
        dailyBrief: ctx.dailyBrief,
        mode: "natal_card",
        activeLegendKey: ctx.activeLegendKey || null,
        timeUnknown: Boolean(ctx.timeUnknown),
      });
    case "active_transit":
      return svgPersonalNatalRibbon({
        natalChart: ctx.natalChart,
        dailyBrief: ctx.dailyBrief,
        activeTransitHit: ctx.activeTransitHit || null,
        mode: "active_transit",
        activeLegendKey: ctx.activeLegendKey || null,
        timeUnknown: Boolean(ctx.timeUnknown),
      });
    case "houses_wheel":
      return svgHousesWheel({
        natalChart: ctx.natalChart,
        activeHouse: ctx.activeHouse ?? null,
        activeLegendKey: ctx.activeLegendKey || null,
        timeUnknown: Boolean(ctx.timeUnknown),
      });
    case "elements_triad":
      return svgElementsTriad({
        element: ctx.element || "Fire",
        signIndices: ctx.signIndices || [0, 4, 8],
        activeLegendKey: ctx.activeLegendKey || null,
      });
    case "rhythm_compare":
      return svgRhythmCompare({ activeLegendKey: ctx.activeLegendKey || null });
    case "sign_slice":
      return svgSignSliceMini({
        activeLegendKey: ctx.activeLegendKey || null,
        primarySign: ctx.primarySign || ctx.natalChart?.sunSign?.name || "Sun Sign",
        primaryStyle: ctx.primaryStyle || "STYLE",
        contrastSign: ctx.contrastSign || "Next Sign",
        contrastStyle: ctx.contrastStyle || "CONTRAST",
      });
    case "planet_key":
      return svgPlanetDriveKey({ activeLegendKey: ctx.activeLegendKey || null });
    default:
      return "";
  }
}

export function renderGuidedDivider() {
  return svgTarotDivider({ motif: "diamond", width: 220, className: "guided-dock-divider" });
}

/**
 * Museum-Grade Full-Size In-Circle Copperplate Heliocentric Retrograde Orrery (`viewBox="0 0 400 400"`).
 * Locks 1:1 onto the circular sky disc during Lesson IV Steps 2–3 via golden iris/ripple transition!
 *
 * Uses Astronomy Researcher's verified finite-ring reversal theorem (`r_E=56, r_P=104, r_S=172, κ=0.12`):
 *   - Exact ray-circle intersection from Earth E(u) through Jupiter P(u) onto Star Ring r_S=172.
 *   - Exact stationary points at u_rx = 0.357, Opposition u_opp = 0.500, u_dir = 0.643.
 *   - Dynamically paints a bold ~43px glowing cinnabar backward S-loop across Cancer/Gemini/Leo!
 *   - ALL text >= 12.5px with #11100e stroke knockouts for crisp legibility on 390px mobile!
 */
export function renderInCircleRetrogradeOrrery(
  uRaw = 0.5,
  { stepMode = "overtake", presetId = "ASA_SMITH_1850", planetName = "Jupiter", signName = "Cancer", isInferiorPlanet = false } = {}
) {
  const ZODIAC_RING_UPPER = [
    "ARIES", "TAURUS", "GEMINI", "CANCER", "LEO", "VIRGO",
    "LIBRA", "SCORPIO", "SAGITTARIUS", "CAPRICORN", "AQUARIUS", "PISCES",
  ];
  const centerIdxRaw = ZODIAC_RING_UPPER.indexOf(String(signName || "CANCER").trim().toUpperCase());
  const centerIdx = centerIdxRaw >= 0 ? centerIdxRaw : 3;
  const leftSignLabel = ZODIAC_RING_UPPER[(centerIdx + 11) % 12];
  const centerSignLabel = ZODIAC_RING_UPPER[centerIdx];
  const rightSignLabel = ZODIAC_RING_UPPER[(centerIdx + 1) % 12];
  const targetPlanetUpper = String(planetName || "Jupiter").trim().toUpperCase();
  const isInferior = Boolean(isInferiorPlanet || targetPlanetUpper === "MERCURY" || targetPlanetUpper === "VENUS");
  const innerLabel = isInferior ? `${targetPlanetUpper} · FASTER` : "EARTH · FASTER";
  const outerLabel = isInferior ? "EARTH" : targetPlanetUpper;
  const parsedU = toFiniteNumberOrNull(uRaw);
  const u = clamp(parsedU !== null ? parsedU : 0.5, 0.04, 0.96);
  const pKey = String(presetId || "ASA_SMITH_1850").toUpperCase();
  const isIndigo = pKey === "AHSOKA_HOLO";
  const isObsidian = pKey === "GILDED_OBSIDIAN";
  const isRose = pKey === "ROSE_AMETHYST";
  const isDune = pKey === "DUNE_TAROT";
  const isEmerald = pKey === "CELESTIAL_EMERALD";
  const isSky = pKey === "CELESTIAL_SKY";
  const isSun = pKey === "ARCHIVAL_SUN";
  const plateInner = isIndigo ? "#0d1a2c" : isObsidian ? "#15120f" : isRose ? "#3b2038" : isDune ? "#2d1c0f" : isEmerald ? "#123026" : isSky ? "#3c698a" : isSun ? "#efe2ab" : "#1b1814";
  const plateMid = isIndigo ? "#07101d" : isObsidian ? "#0b0908" : isRose ? "#261425" : isDune ? "#1c1109" : isEmerald ? "#0a1e18" : isSky ? "#294b66" : isSun ? "#e3d392" : "#11100e";
  const plateOuter = isIndigo ? "#040811" : isObsidian ? "#050404" : isRose ? "#190e19" : isDune ? "#120b06" : isEmerald ? "#050e0b" : isSky ? "#1a3042" : isSun ? "#d2be76" : "#0b0a09";
  const CX = 200;
  const CY = 200;
  const RE = 56;
  const RP = 104;
  const RS = 172;
  const KAPPA = isInferior ? 0.24 : 0.12;
  const bgId = uid("orr-bg");
  const sunGlowId = uid("orr-sun");

  // For superior planets: Earth (inner) & Planet (outer) meet at TOP (-PI/2), looking UP to the top zodiac arc.
  // For inferior planets (Mercury/Venus): Earth (outer) sits at BOTTOM (+PI/2) looking UP through inner Mercury/Venus
  // and past the Sun onto the TOP zodiac arc (y=58..88), so the retrograde S-loop draws cleanly across the labeled zodiac backdrop!
  const baseAngle = isInferior ? Math.PI * 0.5 : -Math.PI * 0.5;
  const sweepMaxDeg = isInferior ? 145 : 150;

  const sampleOrrery = (t) => {
    const sRad = ((2 * t - 1) * sweepMaxDeg * Math.PI) / 180;
    const thInner = baseAngle + sRad;
    const thOuter = baseAngle + KAPPA * sRad;
    const ix = RE * Math.cos(thInner);
    const iy = RE * Math.sin(thInner);
    const px = RP * Math.cos(thOuter);
    const py = RP * Math.sin(thOuter);
    const ox = isInferior ? px : ix;
    const oy = isInferior ? py : iy;
    const tx = isInferior ? ix : px;
    const ty = isInferior ? iy : py;
    const dx = tx - ox;
    const dy = ty - oy;
    const dLen = Math.hypot(dx, dy) || 1;
    const ux = dx / dLen;
    const uy = dy / dLen;
    const rOrigin = isInferior ? RP : RE;
    const b = ox * ux + oy * uy;
    const disc = Math.max(0, b * b + RS * RS - rOrigin * rOrigin);
    const tau = -b + Math.sqrt(disc);
    const qx = ox + tau * ux;
    const qy = oy + tau * uy;
    const qAng = Math.atan2(qy, qx);
    const rLoop = RS + 6.0 * Math.sin((t - 0.5) * 2.2 * Math.PI);
    return {
      ex: CX + ix,
      ey: CY + iy,
      px: CX + px,
      py: CY + py,
      ox: CX + ox,
      oy: CY + oy,
      qx: CX + qx,
      qy: CY + qy,
      lx: CX + Math.cos(qAng) * rLoop,
      ly: CY + Math.sin(qAng) * rLoop,
      qAng,
    };
  };

  // Precompute grid and locate exact stationary points (U_RX, U_DIR) where apparent sky longitude reverses
  const N = 84;
  const sampledGrid = [];
  for (let i = 0; i <= N; i++) {
    const t = 0.04 + (i / N) * 0.92;
    sampledGrid.push({ t, ...sampleOrrery(t) });
  }
  // Unwrap qAng smoothly around -PI/2 (top of circle) so prograde = increasing qAng, retrograde = decreasing qAng
  let U_RX = isInferior ? 0.28 : 0.357;
  let U_DIR = isInferior ? 0.72 : 0.643;
  if (isInferior) {
    let maxAng = -Infinity;
    let minAng = Infinity;
    for (const pt of sampledGrid) {
      let a = pt.qAng;
      if (a > Math.PI * 0.5) a -= Math.PI * 2;
      if (pt.t < 0.5 && a > maxAng) {
        maxAng = a;
        U_RX = pt.t;
      }
      if (pt.t > 0.5 && a < minAng) {
        minAng = a;
        U_DIR = pt.t;
      }
    }
  }

  // Pre-build 3 colored trail paths up to current `u`: prograde entry (gold), retrograde S-loop (cinnabar), prograde exit (gold)
  const fwdIn = [];
  const rxPts = [];
  const fwdOut = [];
  const fullGhost = [];
  for (const pt of sampledGrid) {
    const t = pt.t;
    fullGhost.push(`${fmt(pt.lx)},${fmt(pt.ly)}`);
    if (t <= u + 0.002) {
      if (t <= U_RX + 0.008) fwdIn.push(`${fmt(pt.lx)},${fmt(pt.ly)}`);
      if (t >= U_RX - 0.008 && t <= U_DIR + 0.008) rxPts.push(`${fmt(pt.lx)},${fmt(pt.ly)}`);
      if (t >= U_DIR - 0.008) fwdOut.push(`${fmt(pt.lx)},${fmt(pt.ly)}`);
    }
  }

  const cur = sampleOrrery(u);
  const stRx = sampleOrrery(U_RX);
  const stDir = sampleOrrery(U_DIR);
  const isRxActive = u >= U_RX - 0.02 && u <= U_DIR + 0.02;
  const isStationRxLit = Math.abs(u - U_RX) < 0.09 || (stepMode === "station_rx" && u > 0.25);
  const isLoopLit = u > U_RX + 0.04 && u < U_DIR + 0.04;
  const isDirLit = u >= U_DIR - 0.04;

  // Calibrated 5° / 30° engraved brass ticks on the outer Zodiac Star Ring
  let ticks = "";
  for (let deg = 0; deg < 360; deg += 5) {
    const a = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const r0 = isMajor ? 182 : 187;
    const r1 = 192;
    ticks += `<line x1="${fmt(CX + Math.cos(a) * r0)}" y1="${fmt(CY + Math.sin(a) * r0)}" x2="${fmt(CX + Math.cos(a) * r1)}" y2="${fmt(CY + Math.sin(a) * r1)}" stroke="#e8c468" stroke-width="${isMajor ? "1.1" : "0.6"}" opacity="${isMajor ? "0.65" : "0.32"}"/>`;
  }

  // Subtle decorative background stars along upper zodiac arc (Gemini / Cancer / Leo)
  const starPts = [
    [98, 72, 1.5], [116, 61, 1.2], [134, 56, 1.7],
    [186, 44, 1.4], [202, 41, 1.8], [218, 46, 1.3],
    [268, 58, 1.6], [286, 67, 1.3], [301, 79, 1.7],
  ];
  const starsSvg = starPts
    .map(([sx, sy, sr]) => `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#f2e2bc" opacity="0.72"/>`)
    .join("");

  const labelStroke = `paint-order="stroke" stroke="${plateMid}" stroke-width="4.2" stroke-linejoin="round"`;
  const earthLabelX = clamp(cur.ex + (cur.ex < CX ? -18 : 18), 76, 324);
  const earthLabelY = clamp(cur.ey + (cur.ey < CY ? -14 : 19), 116, 326);
  const jupLabelX = clamp(cur.px + (cur.px < CX ? -36 : 36), 74, 326);
  const jupLabelY = cur.py > 290
    ? clamp(cur.py - 16, 98, 320)
    : clamp(cur.py + 16, 98, 320);

  return `<svg class="guided-orrery-svg" viewBox="0 0 400 400" role="img" aria-label="Heliocentric Retrograde Orbital Orrery showing faster cyan ${esc(innerLabel)} overtaking slower gold ${esc(outerLabel)}">
    <defs>
      <radialGradient id="${bgId}" cx="50%" cy="50%" r="52%">
        <stop offset="0%" stop-color="${plateInner}"/>
        <stop offset="72%" stop-color="${plateMid}"/>
        <stop offset="100%" stop-color="${plateOuter}"/>
      </radialGradient>
      <radialGradient id="${sunGlowId}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff3cc" stop-opacity="0.95"/>
        <stop offset="42%" stop-color="#f6d479" stop-opacity="0.52"/>
        <stop offset="100%" stop-color="#e8c468" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <!-- Archival Charcoal Plate Substrate + Double Engraved Brass Rim -->
    <circle cx="${CX}" cy="${CY}" r="199" fill="url(#${bgId})"/>
    <circle cx="${CX}" cy="${CY}" r="196.5" fill="none" stroke="#e8c468" stroke-width="1.35" opacity="0.86"/>
    <circle cx="${CX}" cy="${CY}" r="191.5" fill="none" stroke="#e8c468" stroke-width="0.65" opacity="0.46"/>
    ${ticks}

    <!-- Distant Zodiac Star Ring (r=172) & Constellation Markers -->
    <circle cx="${CX}" cy="${CY}" r="${RS}" fill="none" stroke="#e8c468" stroke-width="0.75" stroke-dasharray="2.5 3.5" opacity="0.34"/>
    ${starsSvg}
    <text x="106" y="88" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.5" letter-spacing="1.6" fill="#d8c8a2" opacity="0.76" ${labelStroke}>${esc(leftSignLabel)}</text>
    <text x="200" y="58" text-anchor="middle" font-family="${FONT_SERIF}" font-size="13.0" letter-spacing="1.8" fill="#f2e2bc" opacity="0.90" ${labelStroke}>${esc(centerSignLabel)}</text>
    <text x="294" y="88" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.5" letter-spacing="1.6" fill="#d8c8a2" opacity="0.76" ${labelStroke}>${esc(rightSignLabel)}</text>

    <!-- Subtle Ghost of Full S-Loop Path on Star Ring -->
    <polyline points="${fullGhost.join(" ")}" fill="none" stroke="#e8c468" stroke-width="1.2" opacity="0.18"/>

    <!-- Active Painted S-Loop Segments on Outer Star Ring -->
    ${fwdIn.length > 1 ? `<polyline points="${fwdIn.join(" ")}" fill="none" stroke="#f6d479" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>` : ""}
    ${rxPts.length > 1 ? `<polyline points="${rxPts.join(" ")}" fill="none" stroke="#e86b58" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.28"/>` : ""}
    ${rxPts.length > 1 ? `<polyline points="${rxPts.join(" ")}" fill="none" stroke="#ff7c66" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
    ${fwdOut.length > 1 ? `<polyline points="${fwdOut.join(" ")}" fill="none" stroke="#f6d479" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>` : ""}

    <!-- Station Diamonds on Star Ring -->
    <circle cx="${fmt(stRx.lx)}" cy="${fmt(stRx.ly)}" r="${isStationRxLit ? "4.6" : "3.2"}" fill="#11100e" stroke="#ff7c66" stroke-width="1.6" opacity="${isStationRxLit ? "1" : "0.52"}"/>
    <circle cx="${fmt(stDir.lx)}" cy="${fmt(stDir.ly)}" r="${isDirLit ? "4.6" : "3.2"}" fill="#11100e" stroke="#f6d479" stroke-width="1.6" opacity="${isDirLit ? "1" : "0.45"}"/>

    <!-- Concentric Orbital Tracks: Outer Jupiter (Gold) & Inner Earth (Cyan) -->
    <circle cx="${CX}" cy="${CY}" r="${RP}" fill="none" stroke="#e8c468" stroke-width="1.25" stroke-dasharray="5 3.5" opacity="0.62"/>
    <circle cx="${CX}" cy="${CY}" r="${RE}" fill="none" stroke="#7ceeff" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.86"/>

    <!-- Radiant Heliocentric Sun at Exact Center -->
    <circle cx="${CX}" cy="${CY}" r="22" fill="url(#${sunGlowId})"/>
    <circle cx="${CX}" cy="${CY}" r="9.5" fill="#f6d479" stroke="#fff6db" stroke-width="1.1"/>
    <text x="${CX}" y="${CY + 26}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.5" font-weight="600" letter-spacing="1.4" fill="#f6d479" ${labelStroke}>SUN</text>

    <!-- Live Collinear Sightline Ray: Earth -> Planet -> Outer Zodiac Star Ring -->
    <line x1="${fmt(cur.ox)}" y1="${fmt(cur.oy)}" x2="${fmt(cur.lx)}" y2="${fmt(cur.ly)}" stroke="${isRxActive ? "#ff7c66" : "#f6d479"}" stroke-width="2.0" stroke-dasharray="4.5 3.5" opacity="0.92"/>

    <!-- Projected Apparent Sky Position Dot on Star Ring -->
    <circle cx="${fmt(cur.lx)}" cy="${fmt(cur.ly)}" r="9.5" fill="${isRxActive ? "#e86b58" : "#f6d479"}" fill-opacity="0.24"/>
    <circle cx="${fmt(cur.lx)}" cy="${fmt(cur.ly)}" r="4.8" fill="${isRxActive ? "#ff7c66" : "#f6d479"}" stroke="#fff6db" stroke-width="1.2"/>

    <!-- Moving Outer Planet (${esc(outerLabel)} · Gold) -->
    <circle cx="${fmt(cur.px)}" cy="${fmt(cur.py)}" r="10.5" fill="#f6d479" fill-opacity="0.18"/>
    <circle cx="${fmt(cur.px)}" cy="${fmt(cur.py)}" r="6.0" fill="#f6d479" stroke="#fff6db" stroke-width="1.2"/>
    <text x="${fmt(jupLabelX)}" y="${fmt(jupLabelY)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.8" font-weight="600" fill="#f6d479" ${labelStroke}>${esc(outerLabel)}</text>

    <!-- Moving Faster Inner Planet (${esc(innerLabel)} · Cyan) -->
    <circle cx="${fmt(cur.ex)}" cy="${fmt(cur.ey)}" r="11" fill="#7ceeff" fill-opacity="0.22"/>
    <circle cx="${fmt(cur.ex)}" cy="${fmt(cur.ey)}" r="5.6" fill="#7ceeff" stroke="#ffffff" stroke-width="1.2"/>
    <text x="${fmt(earthLabelX)}" y="${fmt(earthLabelY)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.8" font-weight="600" fill="#7ceeff" ${labelStroke}>${esc(innerLabel)}</text>

    <!-- Clear Phase Callout Badges (Legible >= 11.5px with clean rim clearance) -->
    <text x="200" y="344" text-anchor="middle" font-family="${FONT_SERIF}" font-size="13.0" font-weight="600" letter-spacing="1.2" fill="${isLoopLit ? "#ff7c66" : isStationRxLit ? "#f6d479" : "#7ceeff"}" ${labelStroke}>${isLoopLit ? "APPARENT BACKWARD S-LOOP" : isStationRxLit ? "STATION RETROGRADE · PAUSE" : (isInferior ? `${esc(targetPlanetUpper)} PASSES ON INNER LANE` : "EARTH CATCHES UP INSIDE")}</text>
    <text x="200" y="361" text-anchor="middle" font-family="${FONT_SERIF}" font-size="11.4" font-style="italic" fill="#d8c8a2" opacity="0.92" ${labelStroke}>Solar System View · Line of Sight to Stars</text>
  </svg>`;
}
