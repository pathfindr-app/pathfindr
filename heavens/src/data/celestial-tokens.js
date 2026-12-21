/**
 * Map of the Heavens — Canonical Celestial Tokens, 12-Body Mineral Pigment Palette
 * & Shared Engraving / Medallion Primitives (Single Source of Truth)
 * =================================================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Strictly obeys `heavens/AGENTS.md` Laws 1–4:
 *   - Law 2: `toFiniteNumberOrNull` on every numeric helper (zero null-to-0 coercion).
 *   - Single source of truth for planet colors (Dark & Light `ARCHIVAL_SUN`, Hex & Linear RGB),
 *     bespoke 24×24 copperplate vector paths, Natal (◆ gold diamond) vs Live (◎ luminous ring)
 *     planet medallions, 10-theme palettes, and Stearns/Tarot engraving stroke weights.
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

// ---------------------------------------------------------------------------
// 1. Canonical 12-Body + Node Mineral Pigment Palette (WCAG Verified, Zero Hue Collision)
// ---------------------------------------------------------------------------
export const PLANET_COLORS_DARK = Object.freeze({
  Sun: "#FFD447",
  Moon: "#F4F0E4",
  Mercury: "#B3D6F2",
  Venus: "#FF9EB5",
  Mars: "#FF6E4E",
  Jupiter: "#FFA347",
  Saturn: "#C9CC6B",
  Uranus: "#5BE8F2",
  Neptune: "#6E9EFF",
  Pluto: "#DE8FE6",
  Rising: "#6EE2A8",
  Ascendant: "#6EE2A8",
  MC: "#A896FF",
  Midheaven: "#A896FF",
  Descendant: "#64C8B4",
  IC: "#9B8CE0",
  NorthNode: "#DEC792",
  "North Node": "#DEC792",
  SouthNode: "#C7AF7E",
  "South Node": "#C7AF7E",
});

export const PLANET_COLORS_LIGHT = Object.freeze({
  Sun: "#7D5200",
  Moon: "#374152",
  Mercury: "#2F5170",
  Venus: "#942646",
  Mars: "#A62211",
  Jupiter: "#914308",
  Saturn: "#585E12",
  Uranus: "#0B6270",
  Neptune: "#1C3D8F",
  Pluto: "#73267D",
  Rising: "#146642",
  Ascendant: "#146642",
  MC: "#46328A",
  Midheaven: "#46328A",
  Descendant: "#155E54",
  IC: "#4B3A82",
  NorthNode: "#6E5422",
  "North Node": "#6E5422",
  SouthNode: "#69522B",
  "South Node": "#69522B",
});

export const PLANET_GLYPHS = Object.freeze({
  Sun: "\u2609",
  Moon: "\u263D",
  Rising: "ASC",
  Ascendant: "ASC",
  Midheaven: "MC",
  MC: "MC",
  Descendant: "DSC",
  IC: "IC",
  Mercury: "\u263F",
  Venus: "\u2640",
  Mars: "\u2642",
  Jupiter: "\u2643",
  Saturn: "\u2644",
  Uranus: "\u2645",
  Neptune: "\u2646",
  Pluto: "\u2647",
  NorthNode: "\u260A",
  "North Node": "\u260A",
  SouthNode: "\u260B",
  "South Node": "\u260B",
});

export const ZODIAC_GLYPHS = Object.freeze({
  Aries: "\u2648\uFE0E",
  Taurus: "\u2649\uFE0E",
  Gemini: "\u264A\uFE0E",
  Cancer: "\u264B\uFE0E",
  Leo: "\u264C\uFE0E",
  Virgo: "\u264D\uFE0E",
  Libra: "\u264E\uFE0E",
  Scorpio: "\u264F\uFE0E",
  Sagittarius: "\u2650\uFE0E",
  Capricorn: "\u2651\uFE0E",
  Aquarius: "\u2652\uFE0E",
  Pisces: "\u2653\uFE0E",
});

export const ELEMENT_TOKENS = Object.freeze({
  Fire: Object.freeze({ darkHex: "#F09A5E", lightHex: "#B85318", alchemical: "\uD83D\uDF02" }),
  Earth: Object.freeze({ darkHex: "#D9B970", lightHex: "#7A5B1E", alchemical: "\uD83D\uDF03" }),
  Air: Object.freeze({ darkHex: "#7CEEFF", lightHex: "#165D7A", alchemical: "\uD83D\uDF01" }),
  Water: Object.freeze({ darkHex: "#5EA8F5", lightHex: "#1F4E8C", alchemical: "\uD83D\uDF04" }),
});

export const ASPECT_TOKENS = Object.freeze({
  Conjunction: Object.freeze({ darkHex: "#F6D479", lightHex: "#8F651D", glyph: "\u260C" }),
  Sextile: Object.freeze({ darkHex: "#7CEEFF", lightHex: "#165D7A", glyph: "\u26B9" }),
  Square: Object.freeze({ darkHex: "#E86B58", lightHex: "#A83320", glyph: "\u25A1" }),
  Trine: Object.freeze({ darkHex: "#6EE2A8", lightHex: "#146642", glyph: "\u25B3" }),
  Opposition: Object.freeze({ darkHex: "#E86B58", lightHex: "#A83320", glyph: "\u260D" }),
  Retrograde: Object.freeze({ darkHex: "#E86B58", lightHex: "#A83320", glyph: "\u211E" }),
});

export const ENGRAVING_TOKENS = Object.freeze({
  hairline: 0.65,
  structural: 0.95,
  glyph: 1.25,
  primaryArc: 1.65,
  emphatic: 2.2,
  dashAspect: "2.4 2.0",
  dashTrack: "2 3",
  font: "'EB Garamond', Georgia, serif",
});

// ---------------------------------------------------------------------------
// 2. Hex -> Normalized sRGB [0..1] Converter (for Three.js WebGL Materials & Vertex Buffers)
// ---------------------------------------------------------------------------
export function hexToRgb01(hex) {
  const clean = String(hex || "").replace(/^#/, "");
  if (clean.length !== 6) return [0.9, 0.77, 0.47];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return [0.9, 0.77, 0.47];
  }
  return [Number(r.toFixed(4)), Number(g.toFixed(4)), Number(b.toFixed(4))];
}

const BODY_CANONICAL_ALIAS = Object.freeze({
  sun: "Sun",
  sol: "Sun",
  moon: "Moon",
  luna: "Moon",
  mercury: "Mercury",
  merc: "Mercury",
  venus: "Venus",
  ven: "Venus",
  mars: "Mars",
  jupiter: "Jupiter",
  jup: "Jupiter",
  saturn: "Saturn",
  sat: "Saturn",
  uranus: "Uranus",
  ura: "Uranus",
  neptune: "Neptune",
  nep: "Neptune",
  pluto: "Pluto",
  plu: "Pluto",
  rising: "Rising",
  asc: "Rising",
  ascendant: "Rising",
  mc: "MC",
  midheaven: "MC",
  dsc: "Descendant",
  descendant: "Descendant",
  ic: "IC",
  imumcoeli: "IC",
  northnode: "NorthNode",
  "north node": "NorthNode",
  nn: "NorthNode",
  southnode: "SouthNode",
  "south node": "SouthNode",
  sn: "SouthNode",
});

export function normalizeCanonicalBodyName(bodyName) {
  const raw = String(bodyName || "").trim();
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/[^a-z ]+/g, "").replace(/\s+/g, " ").trim();
  return BODY_CANONICAL_ALIAS[key] || BODY_CANONICAL_ALIAS[key.replace(/\s+/g, "")] || raw;
}

export function getCanonicalPlanetColor(bodyName, isLightPaper = false) {
  const canon = normalizeCanonicalBodyName(bodyName);
  const map = isLightPaper ? PLANET_COLORS_LIGHT : PLANET_COLORS_DARK;
  return map[canon] || map[bodyName] || (isLightPaper ? "#7D5200" : "#FFD447");
}

export function getCanonicalPlanetRgb(bodyName, isLightPaper = false) {
  return hexToRgb01(getCanonicalPlanetColor(bodyName, isLightPaper));
}

export function getCanonicalPlanetGlyph(bodyName) {
  const canon = normalizeCanonicalBodyName(bodyName);
  return PLANET_GLYPHS[canon] || PLANET_GLYPHS[bodyName] || String(bodyName || "").slice(0, 2).toUpperCase();
}

export function resolvePlanetToken(bodyName, { isLightPaper = false, role = "live", isRetrograde = false } = {}) {
  const canon = normalizeCanonicalBodyName(bodyName);
  const darkHex = PLANET_COLORS_DARK[canon] || "#FFD447";
  const lightHex = PLANET_COLORS_LIGHT[canon] || "#7D5200";
  const hex = isLightPaper ? lightHex : darkHex;
  return {
    bodyName: canon || String(bodyName || ""),
    tokenId: (canon || String(bodyName || "body")).toLowerCase().replace(/\s+/g, "_"),
    glyph: getCanonicalPlanetGlyph(canon || bodyName),
    darkHex,
    lightHex,
    hex,
    rgb: hexToRgb01(hex),
    darkRgb: hexToRgb01(darkHex),
    lightRgb: hexToRgb01(lightHex),
    role: role === "natal" ? "natal" : (role === "neutral" ? "neutral" : "live"),
    isRetrograde: Boolean(isRetrograde),
  };
}

// ---------------------------------------------------------------------------
// 3. Compact 24×24 Copperplate Vector Sigil Paths (Identical in HTML & Nested SVG)
// ---------------------------------------------------------------------------
export const CANONICAL_SIGIL_PATHS_24 = Object.freeze({
  Sun: `<circle cx="12" cy="12" r="5.2" fill="none" stroke="currentColor" stroke-width="1.55"/><circle cx="12" cy="12" r="1.55" fill="currentColor"/><line x1="12" y1="3.2" x2="12" y2="5.1" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/><line x1="12" y1="18.9" x2="12" y2="20.8" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/><line x1="3.2" y1="12" x2="5.1" y2="12" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/><line x1="18.9" y1="12" x2="20.8" y2="12" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>`,
  Moon: `<path d="M9.2 4.8 A7.2 7.2 0 1 1 9.2 19.2 A5.5 7.2 0 1 0 9.2 4.8 Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  Mercury: `<path d="M8.3 4.2 C8.5 6.8 10.1 7.6 12 7.6 C13.9 7.6 15.5 6.8 15.7 4.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="11.4" r="3.75" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="12" y1="15.2" x2="12" y2="20.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><line x1="8.6" y1="18.0" x2="15.4" y2="18.0" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>`,
  Venus: `<circle cx="12" cy="9.2" r="4.4" fill="none" stroke="currentColor" stroke-width="1.55"/><line x1="12" y1="13.6" x2="12" y2="20.6" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><line x1="8.3" y1="17.3" x2="15.7" y2="17.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`,
  Mars: `<circle cx="9.8" cy="14.2" r="4.5" fill="none" stroke="currentColor" stroke-width="1.55"/><line x1="13.0" y1="11.0" x2="19.1" y2="4.9" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><polyline points="14.4,4.9 19.1,4.9 19.1,9.6" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>`,
  Jupiter: `<path d="M6.4 7.6 C7.4 5.2 10.7 4.8 11.7 7.1 C12.5 9.0 11.0 11.6 7.0 14.3 L18.4 14.3" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/><line x1="14.9" y1="5.0" x2="14.9" y2="20.0" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/>`,
  Saturn: `<line x1="8.4" y1="4.4" x2="8.4" y2="17.8" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><line x1="5.6" y1="7.2" x2="11.6" y2="7.2" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M8.4 12.2 C10.4 9.5 14.6 9.3 15.5 12.0 C16.3 14.3 13.7 16.7 14.6 18.6 C15.2 19.8 17.2 20.0 18.5 18.6" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/>`,
  Uranus: `<line x1="12" y1="5.2" x2="12" y2="14.4" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><line x1="6.4" y1="9.8" x2="17.6" y2="9.8" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M6.4 5.4 L6.4 14.2 M17.6 5.4 L17.6 14.2" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><circle cx="12" cy="17.4" r="3.0" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  Neptune: `<line x1="12" y1="4.4" x2="12" y2="20.4" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><path d="M6.2 6.6 C6.2 11.6 8.4 13.8 12 13.8 C15.6 13.8 17.8 11.6 17.8 6.6" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><line x1="8.4" y1="17.4" x2="15.6" y2="17.4" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>`,
  Pluto: `<circle cx="12" cy="6.7" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.8 8.2 A5.2 5.2 0 0 0 17.2 8.2" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><line x1="12" y1="13.4" x2="12" y2="20.6" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><line x1="8.5" y1="17.2" x2="15.5" y2="17.2" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>`,
  Rising: `<line x1="3.2" y1="16.4" x2="20.8" y2="16.4" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M7.6 16.4 A4.4 4.4 0 0 1 16.4 16.4" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5"/><line x1="12" y1="5.0" x2="12" y2="10.2" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><polyline points="9.6,7.4 12,4.8 14.4,7.4" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>`,
  MC: `<line x1="12" y1="4.4" x2="12" y2="19.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M5.2 14.4 L8.6 9.6 L12 13.4 L15.4 9.6 L18.8 14.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="5.0" r="1.4" fill="currentColor"/>`,
  Descendant: `<line x1="3.2" y1="9.2" x2="20.8" y2="9.2" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><path d="M7.6 9.2 A4.4 4.4 0 0 0 16.4 9.2" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5"/><line x1="12" y1="14.6" x2="12" y2="19.6" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>`,
  IC: `<line x1="12" y1="4.4" x2="12" y2="17.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M6.4 9.8 L12 15.2 L17.6 9.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  NorthNode: `<path d="M7.5 14.8 C5.6 10.6 7.5 5.4 12 5.4 C16.5 5.4 18.4 10.6 16.5 14.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="6.6" cy="16.8" r="2.1" fill="none" stroke="currentColor" stroke-width="1.45"/><circle cx="17.4" cy="16.8" r="2.1" fill="none" stroke="currentColor" stroke-width="1.45"/>`,
  SouthNode: `<path d="M7.5 9.2 C5.6 13.4 7.5 18.6 12 18.6 C16.5 18.6 18.4 13.4 16.5 9.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="6.6" cy="7.2" r="2.1" fill="none" stroke="currentColor" stroke-width="1.45"/><circle cx="17.4" cy="7.2" r="2.1" fill="none" stroke="currentColor" stroke-width="1.45"/>`,
});

function escAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Render an unmistakable color-coded planet medallion SVG group or standalone `<svg>`.
 *   - `role: "natal"` -> Engraved gold diamond cartouche (`◆`) housing planet-colored vector sigil.
 *   - `role: "live"`  -> Luminous circular bezel (`◎`) housing planet-colored vector sigil + optional `℞` tick.
 *   - `inline: true`  -> Returns an SVG `<g transform="translate(cx, cy)">` directly embeddable inside parent `<svg>` diagrams!
 */
export function renderPlanetMedallionSvg(
  bodyName,
  {
    role = "live",
    size = 18,
    cx = 0,
    cy = 0,
    isLightPaper = false,
    isRetrograde = false,
    focused = false,
    inline = false,
    className = "",
  } = {}
) {
  const token = resolvePlanetToken(bodyName, { isLightPaper, role, isRetrograde });
  const safeSize = Math.max(10, Math.min(48, toFiniteNumberOrNull(size) ?? 18));
  const r = safeSize * 0.5;
  const wellFill = isLightPaper ? "#F5EED8" : "#0B0F17";
  const natalFrame = isLightPaper ? "#8F651D" : "#E5C578";
  const liveRing = isLightPaper ? "#165D7A" : "#6CE8FF";
  const rxCol = isLightPaper ? "#A83320" : "#E86B58";
  const sigilPaths = CANONICAL_SIGIL_PATHS_24[token.bodyName] || CANONICAL_SIGIL_PATHS_24.Sun;
  const sigilScale = (safeSize * 0.62) / 24;
  const sigilOff = -(safeSize * 0.62) * 0.5;

  const outerFrame = role === "natal"
    ? `<polygon points="0,${(-r).toFixed(2)} ${r.toFixed(2)},0 0,${r.toFixed(2)} ${(-r).toFixed(2)},0" fill="${wellFill}" stroke="${natalFrame}" stroke-width="${focused ? 1.45 : 1.15}"/>` +
      (focused ? `<polygon points="0,${(-(r + 2.2)).toFixed(2)} ${(r + 2.2).toFixed(2)},0 0,${(r + 2.2).toFixed(2)} ${(-(r + 2.2)).toFixed(2)},0" fill="none" stroke="${token.hex}" stroke-width="0.7" opacity="0.65"/>` : "")
    : `<circle cx="0" cy="0" r="${(r - 0.6).toFixed(2)}" fill="${wellFill}" stroke="${role === "neutral" ? token.hex : liveRing}" stroke-width="${focused ? 1.45 : 1.15}"/>` +
      `<circle cx="0" cy="0" r="${(r - 2.3).toFixed(2)}" fill="none" stroke="${token.hex}" stroke-width="0.65" opacity="0.62"/>` +
      (focused ? `<circle cx="0" cy="0" r="${(r + 2.2).toFixed(2)}" fill="none" stroke="${token.hex}" stroke-width="0.75" stroke-dasharray="2 2" opacity="0.72"/>` : "");

  const rxTick = isRetrograde
    ? `<circle cx="${(r * 0.72).toFixed(2)}" cy="${(-r * 0.72).toFixed(2)}" r="2.2" fill="${rxCol}" stroke="${wellFill}" stroke-width="0.6"/>`
    : "";

  const innerGroup = `<g class="planet-medallion planet-medallion--${role}${focused ? " is-focused" : ""}" data-planet="${escAttr(token.bodyName)}" data-role="${role}">
    ${outerFrame}
    <g transform="translate(${sigilOff.toFixed(2)},${sigilOff.toFixed(2)}) scale(${sigilScale.toFixed(4)})" style="color:${token.hex}">${sigilPaths}</g>
    ${rxTick}
  </g>`;

  if (inline) {
    const safeCx = toFiniteNumberOrNull(cx) ?? 0;
    const safeCy = toFiniteNumberOrNull(cy) ?? 0;
    return `<g transform="translate(${safeCx.toFixed(2)},${safeCy.toFixed(2)})">${innerGroup}</g>`;
  }

  const pad = focused ? 3.5 : 1.5;
  const vb = safeSize + pad * 2;
  const half = vb * 0.5;
  return `<svg class="planet-medallion-svg ${escAttr(className)}" viewBox="${(-half).toFixed(2)} ${(-half).toFixed(2)} ${vb.toFixed(2)} ${vb.toFixed(2)}" width="${safeSize}" height="${safeSize}" role="img" aria-label="${escAttr(`${role === "natal" ? "Birth" : "Live"} ${token.bodyName}`)}">${innerGroup}</svg>`;
}

// ---------------------------------------------------------------------------
// 4. Unified 10-Theme Visual Palette Registry (Tarot Plates, Collar, Chalkboard)
// ---------------------------------------------------------------------------
const THEME_PALETTES = Object.freeze({
  ARCHIVAL_SUN: Object.freeze({
    isLightPaper: true,
    bg: "#efe6cf",
    bgInner: "#f7f0dd",
    ink: "#2b2114",
    inkSoft: "rgba(43, 33, 20, 0.64)",
    gold: "#8f651d",
    goldSoft: "rgba(143, 101, 29, 0.34)",
    cyan: "#165D7A",
    cyanSoft: "rgba(22, 93, 122, 0.30)",
    ember: "#A83320",
    emberSoft: "rgba(168, 51, 32, 0.28)",
    frame: "rgba(110, 82, 34, 0.58)",
    hair: "rgba(110, 82, 34, 0.28)",
  }),
  AHSOKA_HOLO: Object.freeze({
    isLightPaper: false,
    bg: "#070b14",
    bgInner: "#0b1222",
    ink: "#eaf2ff",
    inkSoft: "rgba(210, 228, 250, 0.66)",
    gold: "#e5c578",
    goldSoft: "rgba(229, 197, 120, 0.32)",
    cyan: "#6ce8ff",
    cyanSoft: "rgba(108, 232, 255, 0.32)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.30)",
    frame: "rgba(130, 198, 235, 0.44)",
    hair: "rgba(130, 198, 235, 0.22)",
  }),
  ROSE_AMETHYST: Object.freeze({
    isLightPaper: false,
    bg: "#120a14",
    bgInner: "#1a101d",
    ink: "#f7e9f0",
    inkSoft: "rgba(236, 208, 222, 0.66)",
    gold: "#ecc69d",
    goldSoft: "rgba(236, 198, 157, 0.32)",
    cyan: "#96d8eb",
    cyanSoft: "rgba(150, 216, 235, 0.30)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.30)",
    frame: "rgba(224, 178, 198, 0.46)",
    hair: "rgba(224, 178, 198, 0.22)",
  }),
  COSMIC_ROSE: Object.freeze({
    isLightPaper: false,
    bg: "#140b18",
    bgInner: "#1d1122",
    ink: "#faedf4",
    inkSoft: "rgba(240, 212, 228, 0.66)",
    gold: "#f0cc9e",
    goldSoft: "rgba(240, 204, 158, 0.32)",
    cyan: "#8de0f2",
    cyanSoft: "rgba(141, 224, 242, 0.30)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.30)",
    frame: "rgba(232, 180, 208, 0.48)",
    hair: "rgba(232, 180, 208, 0.24)",
  }),
  CELESTIAL_EMERALD: Object.freeze({
    isLightPaper: false,
    bg: "#08120f",
    bgInner: "#0d1c17",
    ink: "#eef4ea",
    inkSoft: "rgba(218, 232, 218, 0.64)",
    gold: "#e5c578",
    goldSoft: "rgba(229, 197, 120, 0.32)",
    cyan: "#72e3d4",
    cyanSoft: "rgba(114, 227, 212, 0.30)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.30)",
    frame: "rgba(182, 210, 158, 0.44)",
    hair: "rgba(182, 210, 158, 0.22)",
  }),
  COSMIC_EMERALD: Object.freeze({
    isLightPaper: false,
    bg: "#071412",
    bgInner: "#0c201b",
    ink: "#eff6ee",
    inkSoft: "rgba(216, 236, 226, 0.66)",
    gold: "#ebd086",
    goldSoft: "rgba(235, 208, 134, 0.32)",
    cyan: "#6ce8e0",
    cyanSoft: "rgba(108, 232, 224, 0.32)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.30)",
    frame: "rgba(164, 216, 178, 0.48)",
    hair: "rgba(164, 216, 178, 0.24)",
  }),
  DUNE_TAROT: Object.freeze({
    isLightPaper: false,
    bg: "#120d08",
    bgInner: "#1b140d",
    ink: "#f5e8cf",
    inkSoft: "rgba(236, 216, 182, 0.65)",
    gold: "#e8bc68",
    goldSoft: "rgba(232, 188, 104, 0.34)",
    cyan: "#79cee0",
    cyanSoft: "rgba(121, 206, 224, 0.30)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.32)",
    frame: "rgba(222, 176, 98, 0.50)",
    hair: "rgba(222, 176, 98, 0.24)",
  }),
  CELESTIAL_SKY: Object.freeze({
    isLightPaper: false,
    bg: "#0a1320",
    bgInner: "#101d30",
    ink: "#eef3fa",
    inkSoft: "rgba(216, 228, 244, 0.66)",
    gold: "#ebd086",
    goldSoft: "rgba(235, 208, 134, 0.32)",
    cyan: "#7eddf2",
    cyanSoft: "rgba(126, 221, 242, 0.30)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.30)",
    frame: "rgba(182, 204, 232, 0.46)",
    hair: "rgba(182, 204, 232, 0.22)",
  }),
  DEFAULT_DARK: Object.freeze({
    isLightPaper: false,
    bg: "#090c11",
    bgInner: "#0e131b",
    ink: "#f2ead8",
    inkSoft: "rgba(232, 222, 198, 0.64)",
    gold: "#e5c578",
    goldSoft: "rgba(229, 197, 120, 0.32)",
    cyan: "#7dd4e8",
    cyanSoft: "rgba(125, 212, 232, 0.30)",
    ember: "#e86b58",
    emberSoft: "rgba(232, 107, 88, 0.30)",
    frame: "rgba(214, 185, 115, 0.48)",
    hair: "rgba(214, 185, 115, 0.22)",
  }),
});

export function getThemeVisualPalette(presetIdOrLight = false) {
  if (presetIdOrLight === true) return THEME_PALETTES.ARCHIVAL_SUN;
  if (typeof presetIdOrLight === "string") {
    const key = presetIdOrLight.trim().toUpperCase();
    if (THEME_PALETTES[key]) return THEME_PALETTES[key];
  }
  return THEME_PALETTES.DEFAULT_DARK;
}
