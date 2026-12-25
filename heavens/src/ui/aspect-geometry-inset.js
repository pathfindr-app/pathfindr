/**
 * Map of the Heavens — Celestial Diagram & Tarot Geometry Insets
 * ===============================================================
 * Pure, zero-dependency ES module producing museum-grade inline SVG educational
 * diagrams in warm gilded gold-foil (#e8c468 / #f6d479), starlight parchment
 * (#f2e2bc), celestial cyan focus (#7ceeff), and cinnabar retrograde (#e86b58)
 * copperplate tarot engraving aesthetic.
 *
 * Exports:
 *   1. svgAspectGeometryWheel(opts)   — 360° engraved Zodiac & Aspect Wheel
 *   2. svgRetrogradeLoopDiagram(opts) — Astronomical overtaking & apparent Rx S-loop
 *   3. svgAspectAngleBadge(name, opt) — Miniature engraved geometric aspect emblems
 *
 * Guarantees:
 *   - Globally unique SVG <defs> IDs via monotonic counter (zero DOM collisions).
 *   - Explicit gradientUnits="userSpaceOnUse" on all linear & radial gradients so
 *     horizontal, vertical, or degenerate shapes NEVER render invisible.
 *   - Zero OS fallback Unicode emojis (all zodiac, planetary, and Rx emblems are
 *     crisp vector engraving paths matching esoteric-glyphs.js).
 */

import { computeAscendantAndMc, lonToTropicalSignParts } from "../ephemeris/astrology.js";
import {
  computeBodyEclipticLonDeg,
  computeLunarNodes,
  computePlanetRetrogradeState,
  computePluto,
  trueObliquityDeg,
} from "../ephemeris/ephemeris.js";
import {
  COMPASS_ASPECTS,
  findCompassAspectForDelta,
  getAspectTone,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";

// Bounded memoization caches for 60fps SVG sync loop (avoids redundant 3x ELP/angle trig per frame)
const _memoLunarNodesCache = new Map();
const _memoAnglesCache = new Map();
const MEMO_CACHE_MAX = 32;

function getMemoizedLunarNodesWithRx(jdTt) {
  const key = Math.round(jdTt * 100000); // ~0.86s quantization
  let cached = _memoLunarNodesCache.get(key);
  if (cached) return cached;
  const ln = computeLunarNodes(jdTt);
  if (!ln) return null;
  const dt = 0.05;
  const lnPrev = computeLunarNodes(jdTt - dt);
  const lnNext = computeLunarNodes(jdTt + dt);
  const trueDelta =
    lnPrev && lnNext
      ? (((lnNext.trueNorthLonDeg - lnPrev.trueNorthLonDeg + 540.0) % 360.0) - 180.0)
      : -1;
  const meanDelta =
    lnPrev && lnNext
      ? (((lnNext.meanNorthLonDeg - lnPrev.meanNorthLonDeg + 540.0) % 360.0) - 180.0)
      : -1;
  cached = {
    trueNorthLonDeg: toFiniteNumberOrNull(ln.trueNorthLonDeg),
    trueSouthLonDeg: toFiniteNumberOrNull(ln.trueSouthLonDeg),
    meanNorthLonDeg: toFiniteNumberOrNull(ln.meanNorthLonDeg),
    trueIsRetrograde: trueDelta < 0,
    meanIsRetrograde: meanDelta < 0,
  };
  if (_memoLunarNodesCache.size >= MEMO_CACHE_MAX) _memoLunarNodesCache.clear();
  _memoLunarNodesCache.set(key, cached);
  return cached;
}

function getMemoizedAscendantAndMc(lstDeg, latDeg, oblDeg) {
  const key = `${Math.round(lstDeg * 10000)}|${Math.round(latDeg * 10000)}|${Math.round(oblDeg * 10000)}`;
  let cached = _memoAnglesCache.get(key);
  if (cached) return cached;
  const angles = computeAscendantAndMc(lstDeg, latDeg, oblDeg);
  if (!angles) return null;
  if (_memoAnglesCache.size >= MEMO_CACHE_MAX) _memoAnglesCache.clear();
  _memoAnglesCache.set(key, angles);
  return angles;
}

let _insetUidCounter = 0;
function uid(prefix) {
  _insetUidCounter += 1;
  return `agi-${prefix}-${_insetUidCounter}`;
}

const FONT_SERIF = "'EB Garamond', Georgia, serif";

const PALETTE = Object.freeze({
  gold: "var(--agi-gold, #e8c468)",
  goldBright: "var(--agi-gold-bright, #f6d479)",
  goldDim: "var(--agi-gold-dim, #b9923d)",
  parchment: "var(--agi-parchment, #f2e2bc)",
  muted: "var(--agi-muted, #b8a378)",
  cyan: "var(--agi-cyan, #7ceeff)",
  cyanSoft: "var(--agi-cyan-soft, #4fc7dc)",
  cinnabar: "var(--agi-cinnabar, #e86b58)",
  cinnabarLight: "var(--agi-cinnabar-light, #f4a18c)",
  amber: "var(--agi-amber, #f09a5e)",
  void: "var(--agi-void, #040b11)",
  dialInner: "var(--agi-dial-inner, #0b1a27)",
  dialOuter: "var(--agi-dial-outer, var(--agi-void, #040b11))",
  strokeWhite: "var(--agi-stroke-white, #ffffff)",
  sunCore: "var(--agi-sun-core, #fffbe8)",
  sunHaloInner: "var(--agi-sun-halo-inner, #fff4cc)",
});

const ZODIAC_ORDER = Object.freeze([
  Object.freeze({ key: "Aries",       abbr: "Ari", startDeg: 0 }),
  Object.freeze({ key: "Taurus",      abbr: "Tau", startDeg: 30 }),
  Object.freeze({ key: "Gemini",      abbr: "Gem", startDeg: 60 }),
  Object.freeze({ key: "Cancer",      abbr: "Cnc", startDeg: 90 }),
  Object.freeze({ key: "Leo",         abbr: "Leo", startDeg: 120 }),
  Object.freeze({ key: "Virgo",       abbr: "Vir", startDeg: 150 }),
  Object.freeze({ key: "Libra",       abbr: "Lib", startDeg: 180 }),
  Object.freeze({ key: "Scorpio",     abbr: "Sco", startDeg: 210 }),
  Object.freeze({ key: "Sagittarius", abbr: "Sgr", startDeg: 240 }),
  Object.freeze({ key: "Capricorn",   abbr: "Cap", startDeg: 270 }),
  Object.freeze({ key: "Aquarius",    abbr: "Aqr", startDeg: 300 }),
  Object.freeze({ key: "Pisces",      abbr: "Psc", startDeg: 330 }),
]);

const ZODIAC_ALIASES = Object.freeze({
  aries: "Aries", ari: "Aries",
  taurus: "Taurus", tau: "Taurus",
  gemini: "Gemini", gem: "Gemini",
  cancer: "Cancer", cnc: "Cancer",
  leo: "Leo",
  virgo: "Virgo", vir: "Virgo",
  libra: "Libra", lib: "Libra",
  scorpio: "Scorpio", scorpius: "Scorpio", sco: "Scorpio",
  sagittarius: "Sagittarius", sgr: "Sagittarius",
  capricorn: "Capricorn", capricornus: "Capricorn", cap: "Capricorn",
  aquarius: "Aquarius", aqr: "Aquarius",
  pisces: "Pisces", psc: "Pisces",
});

const BODY_ALIASES = Object.freeze({
  sun: "Sun", sol: "Sun",
  moon: "Moon", luna: "Moon",
  asc: "Ascendant", ascendant: "Ascendant", rising: "Ascendant",
  mc: "Midheaven", midheaven: "Midheaven", mediumcoeli: "Midheaven",
  dsc: "Descendant", desc: "Descendant", descendant: "Descendant",
  ic: "ImumCoeli", imumcoeli: "ImumCoeli", nadir: "ImumCoeli",
  mercury: "Mercury", merc: "Mercury",
  venus: "Venus", ven: "Venus",
  mars: "Mars",
  jupiter: "Jupiter", jup: "Jupiter",
  saturn: "Saturn", sat: "Saturn",
  uranus: "Uranus", ura: "Uranus",
  neptune: "Neptune", nep: "Neptune",
  pluto: "Pluto", plu: "Pluto",
  northnode: "NorthNode", nn: "NorthNode", truenode: "NorthNode", meannode: "NorthNode",
  southnode: "SouthNode", sn: "SouthNode",
});

// Crisp 24x24 copperplate zodiac vector strokes (matching esoteric-glyphs.js,
// tuned stroke weight for razor-sharp readability at miniature wheel scale).
const MINI_ZODIAC_PATHS_24 = Object.freeze({
  Aries: `
    <path d="M5.4 9.2 C4.6 6.2 7.2 4.6 9.4 5.8 C11.1 6.7 11.8 9.2 12 19.4" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <path d="M18.6 9.2 C19.4 6.2 16.8 4.6 14.6 5.8 C12.9 6.7 12.2 9.2 12 19.4" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
  `,
  Taurus: `
    <path d="M5.6 5.2 C5.9 9.0 8.5 10.0 12 10.0 C15.5 10.0 18.1 9.0 18.4 5.2" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <circle cx="12" cy="14.7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.85"/>
  `,
  Gemini: `
    <path d="M5.2 5.8 Q12 8.2 18.8 5.8" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <path d="M5.2 18.2 Q12 15.8 18.8 18.2" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="9.3" y1="6.9" x2="9.3" y2="17.1" stroke="currentColor" stroke-width="1.85"/>
    <line x1="14.7" y1="6.9" x2="14.7" y2="17.1" stroke="currentColor" stroke-width="1.85"/>
  `,
  Cancer: `
    <circle cx="7.4" cy="9.4" r="2.35" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="M6.8 7.1 C9.8 4.8 15.6 5.6 18.8 9.8" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <circle cx="16.6" cy="14.6" r="2.35" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="M17.2 16.9 C14.2 19.2 8.4 18.4 5.2 14.2" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
  `,
  Leo: `
    <circle cx="7.4" cy="14.6" r="2.55" fill="none" stroke="currentColor" stroke-width="1.85"/>
    <path d="M8.8 12.4 C8.2 7.2 12.6 4.4 15.6 6.8 C18.0 8.7 16.5 13.0 15.1 15.6 C14.1 17.4 15.6 19.4 17.6 19.0 C18.8 18.7 19.4 17.6 19.2 16.6" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
  `,
  Virgo: `
    <path d="M4.6 7.4 C5.4 6.2 6.8 6.4 6.8 8.4 L6.8 16.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M6.8 8.8 C7.7 6.4 10.6 6.2 10.8 8.8 L10.8 16.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M10.8 8.8 C11.7 6.4 14.6 6.2 14.8 8.8 L14.8 16.4 C14.8 18.6 16.4 19.8 18.6 19.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M14.8 9.8 C16.6 8.2 19.2 9.0 18.6 12.0 C18.0 15.0 15.0 17.6 12.2 19.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
  Libra: `
    <line x1="4.4" y1="17.8" x2="19.6" y2="17.8" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <path d="M4.4 14.0 L8.3 14.0 A3.7 3.7 0 1 1 15.7 14.0 L19.6 14.0" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Scorpio: `
    <path d="M4.4 7.4 C5.2 6.2 6.6 6.4 6.6 8.4 L6.6 16.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M6.6 8.8 C7.6 6.4 10.4 6.2 10.6 8.8 L10.6 16.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M10.6 8.8 C11.6 6.4 14.4 6.2 14.6 8.8 L14.6 16.2 C14.6 18.4 17.0 19.0 19.2 16.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <polyline points="16.8,16.6 19.5,16.4 19.0,19.1" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Sagittarius: `
    <line x1="5.4" y1="18.6" x2="18.6" y2="5.4" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <polyline points="12.6,5.4 18.6,5.4 18.6,11.4" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="7.2" y1="11.6" x2="12.4" y2="16.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
  Capricorn: `
    <path d="M4.8 7.4 L6.4 7.4 L9.2 15.6 L12.0 8.2 C13.2 5.4 16.4 6.2 15.8 9.6 C15.2 13.0 13.0 15.6 13.4 17.8 C13.8 19.6 16.4 20.0 18.2 18.2 C19.8 16.6 19.2 13.4 16.8 13.4 C14.6 13.4 13.8 15.6 14.2 17.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Aquarius: `
    <polyline points="4.0,10.0 6.8,7.2 9.4,10.0 12.0,7.2 14.6,10.0 17.2,7.2 20.0,10.0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="4.0,16.2 6.8,13.4 9.4,16.2 12.0,13.4 14.6,16.2 17.2,13.4 20.0,16.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Pisces: `
    <path d="M6.4 5.2 Q10.6 12.0 6.4 18.8" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <path d="M17.6 5.2 Q13.4 12.0 17.6 18.8" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="5.0" y1="12.0" x2="19.0" y2="12.0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
});

// Crisp 24x24 engraved planetary & angle sigils (matching esoteric-glyphs.js)
const MINI_BODY_PATHS_24 = Object.freeze({
  Sun: `
    <circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="1.85"/>
    <circle cx="12" cy="12" r="1.5" fill="currentColor"/>
  `,
  Moon: `
    <path d="M15.4 6.2 A6.4 6.4 0 1 0 15.4 17.8 A5.1 5.1 0 1 1 15.4 6.2 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
  `,
  Ascendant: `
    <line x1="4.0" y1="16.2" x2="20.0" y2="16.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M7.8 16.2 A4.2 4.2 0 0 1 16.2 16.2" fill="none" stroke="currentColor" stroke-width="1.85"/>
    <line x1="12" y1="5.6" x2="12" y2="10.0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <polyline points="9.8,7.8 12,5.4 14.2,7.8" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Midheaven: `
    <line x1="12" y1="4.6" x2="12" y2="19.4" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
    <path d="M5.4 14.4 L8.8 9.6 L12 13.4 L15.2 9.6 L18.6 14.4" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Descendant: `
    <line x1="4.0" y1="9.2" x2="20.0" y2="9.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M7.8 9.2 A4.2 4.2 0 0 0 16.2 9.2" fill="none" stroke="currentColor" stroke-width="1.85"/>
    <line x1="12" y1="15.0" x2="12" y2="19.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
  ImumCoeli: `
    <line x1="12" y1="4.6" x2="12" y2="18.8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
    <path d="M6.4 9.8 L12 15.2 L17.6 9.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Mercury: `
    <path d="M8.3 4.2 C8.5 6.8 10.1 7.6 12 7.6 C13.9 7.6 15.5 6.8 15.7 4.2" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <circle cx="12" cy="11.4" r="3.7" fill="none" stroke="currentColor" stroke-width="1.85"/>
    <line x1="12" y1="15.2" x2="12" y2="20.4" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="8.6" y1="18.0" x2="15.4" y2="18.0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
  Venus: `
    <circle cx="12" cy="9.2" r="4.3" fill="none" stroke="currentColor" stroke-width="1.85"/>
    <line x1="12" y1="13.6" x2="12" y2="20.4" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="8.3" y1="17.3" x2="15.7" y2="17.3" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
  `,
  Mars: `
    <circle cx="9.8" cy="14.2" r="4.4" fill="none" stroke="currentColor" stroke-width="1.85"/>
    <line x1="13.0" y1="11.0" x2="19.0" y2="5.0" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <polyline points="14.4,5.0 19.0,5.0 19.0,9.6" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Jupiter: `
    <path d="M6.4 7.6 C7.4 5.2 10.7 4.8 11.7 7.1 C12.5 9.0 11.0 11.6 7.0 14.3 L18.4 14.3" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="14.9" y1="5.0" x2="14.9" y2="20.0" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
  `,
  Saturn: `
    <line x1="8.4" y1="4.4" x2="8.4" y2="17.8" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="5.6" y1="7.2" x2="11.6" y2="7.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M8.4 12.2 C10.4 9.5 14.6 9.3 15.5 12.0 C16.3 14.3 13.7 16.7 14.6 18.6 C15.2 19.8 17.2 20.0 18.5 18.6" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
  `,
  Uranus: `
    <line x1="12" y1="5.2" x2="12" y2="14.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="6.4" y1="9.8" x2="17.6" y2="9.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="6.4" y1="5.4" x2="6.4" y2="14.2" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="17.6" y1="5.4" x2="17.6" y2="14.2" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <circle cx="12" cy="17.4" r="3.0" fill="none" stroke="currentColor" stroke-width="1.85"/>
  `,
  Neptune: `
    <line x1="12" y1="4.4" x2="12" y2="20.4" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <path d="M6.2 6.6 C6.2 11.6 8.4 13.8 12 13.8 C15.6 13.8 17.8 11.6 17.8 6.6" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="8.4" y1="17.4" x2="15.6" y2="17.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
  Pluto: `
    <circle cx="12" cy="6.7" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="M6.8 8.2 A5.2 5.2 0 0 0 17.2 8.2" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="12" y1="13.4" x2="12" y2="20.4" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="8.5" y1="17.2" x2="15.5" y2="17.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
  NorthNode: `
    <path d="M7.5 14.8 C5.6 10.6 7.5 5.4 12 5.4 C16.5 5.4 18.4 10.6 16.5 14.8" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <circle cx="6.6" cy="16.8" r="2.1" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="17.4" cy="16.8" r="2.1" fill="none" stroke="currentColor" stroke-width="1.8"/>
  `,
  SouthNode: `
    <path d="M7.5 9.2 C5.6 13.4 7.5 18.6 12 18.6 C16.5 18.6 18.4 13.4 16.5 9.2" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <circle cx="6.6" cy="7.2" r="2.1" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="17.4" cy="7.2" r="2.1" fill="none" stroke="currentColor" stroke-width="1.8"/>
  `,
  Retrograde: `
    <line x1="6.4" y1="5.0" x2="6.4" y2="18.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M6.4 5.2 L12.0 5.2 C14.9 5.2 16.0 6.8 16.0 8.8 C16.0 10.8 14.5 12.2 11.8 12.2 L6.4 12.2" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round"/>
    <path d="M10.4 12.2 L18.4 19.6" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/>
    <line x1="13.2" y1="18.8" x2="18.8" y2="13.6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
  `,
});

const NATAL_ASPECT_RULES = Object.freeze(
  COMPASS_ASPECTS.filter((a) => a.major).map((a) =>
    Object.freeze({
      name: a.name,
      angle: a.angle,
      orb: a.maxOrb,
      tone: a.name === "Conjunction"
        ? "fusion"
        : (a.name === "Square" || a.name === "Opposition" ? "tension" : "flow"),
    })
  )
);

// ---------------------------------------------------------------------------
// Internal Utility Helpers
// ---------------------------------------------------------------------------
function escAttr(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escText(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function joinClasses(...parts) {
  return parts.filter(Boolean).join(" ");
}

function normalizeKey(raw) {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\uFE0E\uFE0F]/g, "")
    .replace(/[\s_-]+/g, "");
}

function mod360(deg) {
  const n = toFiniteNumberOrNull(deg) ?? 0;
  const r = n % 360;
  return r < 0 ? r + 360 : r;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(u) {
  const t = clamp(toFiniteNumberOrNull(u) ?? 0, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function smoothstepAsc(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function diamondPoints(cx, cy, r) {
  return `${fmt(cx)},${fmt(cy - r)} ${fmt(cx + r)},${fmt(cy)} ${fmt(cx)},${fmt(cy + r)} ${fmt(cx - r)},${fmt(cy)}`;
}

// Shared Greater Map Retrograde Cycle Constants (exact match to sky-demo-layer.js!)
export const RETRO_PERIOD_SEC = 9.0;

const RX_ORBIT = Object.freeze({
  sunX: 130,
  sunY: 99,
  skyY: 24,
  rxE: 94,
  ryE: 14,
  spanE: 120,
  rxP: 130,
  ryP: 36,
  spanP: 40,
  uRxGeom: 0.339,
  uDirGeom: 0.661,
});

// Inferior planet (Mercury / Venus) overtaking Earth at inferior conjunction:
// Planet travels on the FASTER INNER orbit between Earth and the Sun;
// Earth travels on the SLOWER OUTER orbit; collinear sightline Earth -> Planet -> Distant Stars
// traces the exact apparent retrograde S-loop between Station Rx (0.298) and Station Direct (0.702).
const RX_ORBIT_INFERIOR = Object.freeze({
  sunX: 130,
  sunY: 64,
  skyY: 24,
  rxInner: 54,
  ryInner: 16,
  spanInner: 152,
  rxOuter: 114,
  ryOuter: 38,
  spanOuter: 54,
  uRxGeom: 0.2977,
  uDirGeom: 0.7023,
});

function isInferiorPlanetName(planetName) {
  const n = String(planetName || "").trim().toLowerCase();
  return n === "mercury" || n === "venus";
}

/**
 * Exact Keplerian oblique-ellipse overtaking geometry for `svgRetrogradeLoopDiagram`:
 *   - Superior planets (Mars..Pluto): Earth glides on the faster inner cyan orbit overtaking
 *     the slower outer gold planet near opposition.
 *   - Inferior planets (Mercury, Venus): Planet glides on the faster inner gold orbit overtaking
 *     Earth on the slower outer cyan orbit near inferior conjunction.
 *   - Exact collinear ray E(u) -> P(u) projects onto the distant star band at S(u),
 *     reversing strictly backward between exact Station Rx and Station Direct.
 */
function evalRetrogradeOrbitAt(uRaw, isInferior = false) {
  const u = clamp(toFiniteNumberOrNull(uRaw) ?? 0, 0, 1);
  if (isInferior) {
    const { sunX, sunY, skyY, rxInner, ryInner, spanInner, rxOuter, ryOuter, spanOuter } = RX_ORBIT_INFERIOR;
    const aP = ((90 - spanInner + u * 2 * spanInner) * Math.PI) / 180;
    const aE = ((90 - spanOuter + u * 2 * spanOuter) * Math.PI) / 180;
    const px = sunX + rxInner * Math.cos(aP);
    const py = sunY + ryInner * Math.sin(aP);
    const ex = sunX + rxOuter * Math.cos(aE);
    const ey = sunY + ryOuter * Math.sin(aE);
    const dy = py - ey;
    const tRay = dy < -1e-3 ? (skyY - ey) / dy : 1.0;
    const sx = clamp(ex + (px - ex) * tRay, 14, 246);
    const sy = skyY - Math.sin((u - 0.5) * Math.PI * 2) * 3.8;
    return { ex, ey, px, py, sx, sy, u };
  }
  const { sunX, sunY, skyY, rxE, ryE, spanE, rxP, ryP, spanP } = RX_ORBIT;
  const aE = ((-90 - spanE + u * 2 * spanE) * Math.PI) / 180;
  const aP = ((-90 - spanP + u * 2 * spanP) * Math.PI) / 180;
  const ex = sunX + rxE * Math.cos(aE);
  const ey = sunY + ryE * Math.sin(aE);
  const px = sunX + rxP * Math.cos(aP);
  const py = sunY + ryP * Math.sin(aP);
  const dy = py - ey;
  const tRay = dy < -1e-3 ? (skyY - ey) / dy : 1.0;
  const sx = clamp(ex + (px - ex) * tRay, 14, 246);
  const sy = skyY - Math.sin((u - 0.5) * Math.PI * 2) * 3.8;
  return { ex, ey, px, py, sx, sy, u };
}

/**
 * Piecewise-monotonically map Greater Map `rxProgress` (with arbitrary planet stations
 * `rxU` & `dirU`) onto `evalRetrogradeOrbitAt` geometric stations so
 * Station Rx and Station Direct align to the exact millisecond across both instruments.
 */
function mapProgressToOrbitU(prog, rxU = 0.30, dirU = 0.70, isInferior = false) {
  const p = clamp(toFiniteNumberOrNull(prog) ?? 0, 0, 1);
  const rU = clamp(toFiniteNumberOrNull(rxU) ?? 0.30, 0.08, 0.48);
  const dU = clamp(toFiniteNumberOrNull(dirU) ?? 0.70, rU + 0.08, 0.92);
  const { uRxGeom, uDirGeom } = isInferior ? RX_ORBIT_INFERIOR : RX_ORBIT;
  if (p <= rU) {
    return (p / rU) * uRxGeom;
  }
  if (p <= dU) {
    return uRxGeom + ((p - rU) / (dU - rU)) * (uDirGeom - uRxGeom);
  }
  return uDirGeom + ((p - dU) / (1 - dU)) * (1 - uDirGeom);
}

/**
 * Compute exact Greater Map retrograde cycle progress & phase at time `tSec`
 * (identical non-linear station slowdown warp as `sky-demo-layer.js`).
 */
export function computeRetrogradeCycleAt(tSec, rxU = 0.30, dirU = 0.70, period = RETRO_PERIOD_SEC) {
  const per = Math.max(1.0, toFiniteNumberOrNull(period) ?? RETRO_PERIOD_SEC);
  const t = Math.max(0, toFiniteNumberOrNull(tSec) ?? 0);
  const rawU = (t % per) / per;
  const w1 = Math.exp(-Math.pow((rawU - rxU) / 0.075, 2));
  const w2 = Math.exp(-Math.pow((rawU - dirU) / 0.075, 2));
  const pull1 = (rxU - rawU) * 0.34 * w1;
  const pull2 = (dirU - rawU) * 0.34 * w2;
  const prog = clamp(rawU + pull1 + pull2, 0, 1);
  let phase = "forward_out";
  if (Math.abs(prog - rxU) < 0.032) phase = "station_rx";
  else if (Math.abs(prog - dirU) < 0.032) phase = "station_dir";
  else if (prog < rxU) phase = "forward_in";
  else if (prog <= dirU) phase = "retrograde";
  return { rawU, progress: prog, phase, rxU, dirU };
}

/**
 * Evaluate the wheel's single-sign retrograde S-shuttle position (lonDeg, radius)
 * at progress `prog ∈ [0, 1]`, matching the Greater Map's forward -> Station Rx ->
 * backward retrograde -> Station Direct -> forward cycle.
 */
function evalWheelRetrogradeAt(baseLon, prog, rxU = 0.30, dirU = 0.70) {
  const p = clamp(toFiniteNumberOrNull(prog) ?? 0, 0, 1);
  const rU = clamp(toFiniteNumberOrNull(rxU) ?? 0.30, 0.08, 0.48);
  const dU = clamp(toFiniteNumberOrNull(dirU) ?? 0.70, rU + 0.08, 0.92);
  // Subtle S-ribbon spans around baseLon inside its 30° zodiac sector:
  // forward_in:  baseLon - 11° -> baseLon + 5° (outer track r = 68.5)
  // retrograde:  baseLon + 5°  -> baseLon - 11° (inner cinnabar track r = 56.5)
  // forward_out: baseLon - 11° -> baseLon + 9° (prograde resume r = 64.5)
  let deltaLon = 0;
  let rTrack = 66.5;
  if (p <= rU) {
    const f = p / rU;
    deltaLon = -11 + f * 16; // -11° -> +5°
    rTrack = 68.5 - Math.sin(f * Math.PI * 0.5) * 2.5;
  } else if (p <= dU) {
    const f = (p - rU) / (dU - rU);
    deltaLon = 5 - f * 16; // +5° -> -11° (backward clockwise!)
    rTrack = 66.0 - Math.sin(f * Math.PI) * 9.5;
  } else {
    const f = (p - dU) / (1 - dU);
    deltaLon = -11 + f * 20; // -11° -> +9° (forward resume!)
    rTrack = 64.0 + Math.sin(f * Math.PI * 0.5) * 2.5;
  }
  return { lon: mod360(baseLon + deltaLon), r: rTrack };
}

function fmt(n) {
  return Number(n).toFixed(2);
}

function shortestSignedDeltaDeg(fromLon, toLon) {
  // Returns signed delta in (-180, 180]: positive = counter-clockwise forward in zodiac
  let d = mod360(toLon) - mod360(fromLon);
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function shortestArcDeg(a, b) {
  return Math.abs(shortestSignedDeltaDeg(a, b));
}

/**
 * Convert ecliptic longitude (deg) to SVG screen angle (radians).
 * Places `anchorLon` (Ascendant or 0° Aries) at 9 o'clock (180° left horizon),
 * advancing COUNTER-CLOCKWISE around the wheel as ecliptic longitude increases.
 */
function lonToScreenRad(lonDeg, anchorLon) {
  const relDeg = mod360(lonDeg - anchorLon);
  const screenDeg = 180 - relDeg;
  return (screenDeg * Math.PI) / 180;
}

function polar(cx, cy, r, rad) {
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function lonToPoint(cx, cy, r, lonDeg, anchorLon) {
  return polar(cx, cy, r, lonToScreenRad(lonDeg, anchorLon));
}

/**
 * Build an SVG arc path between two ecliptic longitudes along radius `r`.
 * When `ccwForward` is true, travels in increasing zodiac longitude (counter-clockwise on screen, sweep-flag=0).
 */
function zodiacArcPath(cx, cy, r, startLon, endLon, anchorLon, ccwForward = true) {
  const p1 = lonToPoint(cx, cy, r, startLon, anchorLon);
  const p2 = lonToPoint(cx, cy, r, endLon, anchorLon);
  const span = ccwForward
    ? mod360(endLon - startLon)
    : mod360(startLon - endLon);
  const largeArc = span > 180 ? 1 : 0;
  const sweep = ccwForward ? 0 : 1;
  return `M${fmt(p1.x)} ${fmt(p1.y)} A${fmt(r)} ${fmt(r)} 0 ${largeArc} ${sweep} ${fmt(p2.x)} ${fmt(p2.y)}`;
}

/**
 * Build a filled wedge/annulus sector between `rInner` and `rOuter`, advancing
 * counter-clockwise from `startLon` by `spanDeg` (0 < spanDeg < 360).
 */
function zodiacAnnulusPath(cx, cy, rInner, rOuter, startLon, spanDeg, anchorLon) {
  const endLon = mod360(startLon + spanDeg);
  const o1 = lonToPoint(cx, cy, rOuter, startLon, anchorLon);
  const o2 = lonToPoint(cx, cy, rOuter, endLon, anchorLon);
  const largeArc = spanDeg > 180 ? 1 : 0;

  if (rInner <= 0.1) {
    return `M${fmt(cx)} ${fmt(cy)} L${fmt(o1.x)} ${fmt(o1.y)} A${fmt(rOuter)} ${fmt(rOuter)} 0 ${largeArc} 0 ${fmt(o2.x)} ${fmt(o2.y)} Z`;
  }

  const i2 = lonToPoint(cx, cy, rInner, endLon, anchorLon);
  const i1 = lonToPoint(cx, cy, rInner, startLon, anchorLon);
  return [
    `M${fmt(o1.x)} ${fmt(o1.y)}`,
    `A${fmt(rOuter)} ${fmt(rOuter)} 0 ${largeArc} 0 ${fmt(o2.x)} ${fmt(o2.y)}`,
    `L${fmt(i2.x)} ${fmt(i2.y)}`,
    `A${fmt(rInner)} ${fmt(rInner)} 0 ${largeArc} 1 ${fmt(i1.x)} ${fmt(i1.y)}`,
    "Z",
  ].join(" ");
}

function zodiacFromLon(lonDeg) {
  const parts = lonToTropicalSignParts(lonDeg);
  const idx = parts ? parts.signIdx : 0;
  const deg = parts ? parts.wholeDeg : 0;
  return { ...ZODIAC_ORDER[idx], index: idx, deg };
}

function resolveSignAbbr(signName, fallbackLon) {
  if (signName) {
    const key = ZODIAC_ALIASES[normalizeKey(signName)];
    const found = ZODIAC_ORDER.find((z) => z.key === key);
    if (found) return found.abbr;
    const trimmed = String(signName).trim();
    if (trimmed.length <= 4) return trimmed;
    return trimmed.slice(0, 3);
  }
  const validFallbackLon = toFiniteNumberOrNull(fallbackLon);
  if (validFallbackLon !== null) {
    return zodiacFromLon(validFallbackLon).abbr;
  }
  return "";
}

function resolveBodyKey(raw) {
  return BODY_ALIASES[normalizeKey(raw)] || null;
}

function shortBodyName(raw, fallback = "Planet") {
  const s = String(raw ?? "").trim();
  if (!s) return fallback;
  const key = normalizeKey(s);
  if (key === "ascendant" || key === "rising") return "ASC";
  if (key === "midheaven" || key === "mediumcoeli") return "MC";
  if (key === "descendant") return "DSC";
  if (key === "imumcoeli") return "IC";
  if (key === "northnode" || key === "truenode" || key === "meannode") return "N. Node";
  if (key === "southnode") return "S. Node";
  return s;
}

function classifyAspect(aspectName, fallbackAngleDeg) {
  const k = normalizeKey(aspectName);
  const validFallbackAngle = toFiniteNumberOrNull(fallbackAngleDeg);

  // Explicit neutral / astronomical non-aspect markers NEVER get invented into astrological aspects
  if (
    k === "skyangle" ||
    k === "liveskyangle" ||
    k === "celestialseparation" ||
    k === "fixedskyarc" ||
    k === "noexactaspect" ||
    k === "skygeometry"
  ) {
    return {
      key: "SkyAngle",
      label: "SKY ANGLE",
      nominalDeg: null,
      tone: "neutral",
    };
  }

  // Check minor aspects BEFORE major substrings so "semisextile" != "sextile" and "semisquare" != "square"
  if (k.includes("semisext") || k === "30") {
    return { key: "Semisextile", label: "SEMISEXTILE", nominalDeg: 30, tone: "flow" };
  }
  if (k.includes("semisqu") || k === "45") {
    return { key: "Semisquare", label: "SEMISQUARE", nominalDeg: 45, tone: "tension" };
  }
  if (k.includes("biquint") || k === "144") {
    return { key: "Biquintile", label: "BIQUINTILE", nominalDeg: 144, tone: "flow" };
  }
  if (k.includes("quint") || k === "72") {
    return { key: "Quintile", label: "QUINTILE", nominalDeg: 72, tone: "flow" };
  }
  if (k.includes("sesqu") || k === "135") {
    return { key: "Sesquiquadrate", label: "SESQUISQUARE", nominalDeg: 135, tone: "tension" };
  }
  if (k.includes("quinc") || k.includes("inconj") || k === "150") {
    return { key: "Quincunx", label: "QUINCUNX", nominalDeg: 150, tone: "tension" };
  }
  if (k.includes("conj") || k === "0") {
    return { key: "Conjunction", label: "CONJUNCTION", nominalDeg: 0, tone: "fusion" };
  }
  if (k.includes("sext") || k === "60") {
    return { key: "Sextile", label: "SEXTILE", nominalDeg: 60, tone: "flow" };
  }
  if (k.includes("squar") || k === "sq" || k === "90") {
    return { key: "Square", label: "SQUARE", nominalDeg: 90, tone: "tension" };
  }
  if (k.includes("trin") || k === "120") {
    return { key: "Trine", label: "TRINE", nominalDeg: 120, tone: "flow" };
  }
  if (k.includes("opp") || k === "180") {
    return { key: "Opposition", label: "OPPOSITION", nominalDeg: 180, tone: "tension" };
  }
  if (k.includes("retro") || k === "rx") {
    return { key: "Retrograde", label: "RETROGRADE", nominalDeg: null, tone: "tension" };
  }

  // Law 4 SSOT: delegate strictly to `findCompassAspectForDelta` from compass-engine.js.
  // Never fabricate an aspect with loose ±15° buckets; unmatched separations render as neutral "SKY ANGLE".
  if (validFallbackAngle !== null) {
    const evalRes = findCompassAspectForDelta(Math.abs(validFallbackAngle));
    const matched = evalRes?.match || null;
    if (matched) {
      const canonicalTone = getAspectTone(matched.name);
      const svgTone = canonicalTone === "focus" ? "fusion" : (canonicalTone || "flow");
      const keyNorm = matched.name.replace(/[-\s]+/g, "");
      const labelUpper = matched.name === "Sesquiquadrate"
        ? "SESQUISQUARE"
        : matched.name.replace(/[-\s]+/g, "").toUpperCase();
      return {
        key: keyNorm === "SemiSextile" ? "Semisextile" : (keyNorm === "SemiSquare" ? "Semisquare" : keyNorm),
        label: labelUpper,
        nominalDeg: matched.angle,
        tone: svgTone,
      };
    }
    return {
      key: "SkyAngle",
      label: "SKY ANGLE",
      nominalDeg: null,
      tone: "neutral",
    };
  }

  return {
    key: "SkyAngle",
    label: "SKY ANGLE",
    nominalDeg: null,
    tone: "neutral",
  };
}

function renderMiniGlyph(paths24, cx, cy, glyphSize, color, opacity = 1) {
  if (!paths24) return "";
  const scale = glyphSize / 24;
  const tx = cx - glyphSize / 2;
  const ty = cy - glyphSize / 2;
  const opAttr = opacity < 0.999 ? ` opacity="${opacity.toFixed(2)}"` : "";
  return `<g transform="translate(${fmt(tx)} ${fmt(ty)}) scale(${scale.toFixed(4)})" color="${color}"${opAttr}>${paths24}</g>`;
}

function normalizeNatalPoint(pt) {
  if (!pt || typeof pt !== "object") return null;
  const lonVal = toFiniteNumberOrNull(pt.eclLonDeg ?? pt.lonDeg ?? pt.lon ?? pt.longitude);
  if (lonVal === null) return null;
  const name = pt.name || pt.body || pt.label || pt.key || "";
  const bodyKey = resolveBodyKey(pt.bodyKey || pt.key || name);
  return {
    name: String(name || bodyKey || ""),
    bodyKey,
    lon: mod360(lonVal),
    isRetrograde: Boolean(pt.isRetrograde || pt.rx),
  };
}

/**
 * Gently spread display longitudes on a full natal wheel so closely clustered
 * planet glyphs never overlap while remaining anchored near their exact ticks.
 */
function spreadWheelAngles(points, minSepDeg = 12.5) {
  if (points.length <= 1) return points.map((p) => ({ ...p, displayLon: p.lon }));
  const sorted = points
    .map((p, idx) => ({ ...p, origIdx: idx, displayLon: p.lon }))
    .sort((a, b) => a.lon - b.lon);

  for (let pass = 0; pass < 14; pass += 1) {
    let moved = false;
    for (let i = 0; i < sorted.length; i += 1) {
      const curr = sorted[i];
      const next = sorted[(i + 1) % sorted.length];
      let gap = mod360(next.displayLon - curr.displayLon);
      if (gap > 180) gap -= 360;
      if (gap < minSepDeg) {
        const push = (minSepDeg - gap) * 0.52;
        curr.displayLon = mod360(curr.displayLon - push);
        next.displayLon = mod360(next.displayLon + push);
        moved = true;
      }
    }
    if (!moved) break;
  }

  // Clamp drift so sigils never wander too far from their true degree tick
  for (const item of sorted) {
    const delta = shortestSignedDeltaDeg(item.lon, item.displayLon);
    if (Math.abs(delta) > 15) {
      item.displayLon = mod360(item.lon + Math.sign(delta) * 15);
    }
  }
  return sorted;
}

/**
 * Compute non-overlapping top/bottom callout pill boxes for 1 or 2 highlighted
 * points, guaranteed inside [4, 256] and clear of the r=96 zodiac wheel.
 */
function layoutCalloutPills(specs, cx = 130, cy = 130) {
  const PILL_H = 18;
  const TOP_Y = 3;
  const BOT_Y = 239;
  const MARGIN = 4;
  const VIEW_W = 260;

  const boxes = specs.map((spec) => {
    const textLen = String(spec.text || "").length + (spec.showRx ? 3 : 0);
    const w = clamp(Math.round(textLen * 5.15 + 22), 74, 122);
    const band = spec.node.y <= cy ? "top" : "bottom";
    const x = clamp(spec.node.x - w / 2, MARGIN, VIEW_W - MARGIN - w);
    const y = band === "top" ? TOP_Y : BOT_Y;
    return { ...spec, x, y, w, h: PILL_H, band };
  });

  if (boxes.length === 2 && boxes[0].band === boxes[1].band) {
    // Order left-to-right by node x (tie-break: first spec left, second right)
    const order = boxes[0].node.x <= boxes[1].node.x ? [0, 1] : [1, 0];
    const left = boxes[order[0]];
    const right = boxes[order[1]];
    const gap = 6;
    const overlap = left.x + left.w + gap - right.x;
    if (overlap > 0) {
      if (left.w + right.w + gap <= VIEW_W - MARGIN * 2) {
        let lx = left.x - overlap / 2;
        let rx = right.x + overlap / 2;
        if (lx < MARGIN) {
          lx = MARGIN;
          rx = lx + left.w + gap;
        }
        if (rx + right.w > VIEW_W - MARGIN) {
          rx = VIEW_W - MARGIN - right.w;
          lx = rx - left.w - gap;
        }
        left.x = Math.max(MARGIN, lx);
        right.x = Math.min(VIEW_W - MARGIN - right.w, rx);
      } else {
        // Fallback: move second pill to opposite strip
        right.band = right.band === "top" ? "bottom" : "top";
        right.y = right.band === "top" ? TOP_Y : BOT_Y;
      }
    }
  }

  return boxes;
}

function renderCalloutPill(box, cx, cy, anchorLon) {
  const rimPt = lonToPoint(cx, cy, 99.2, box.lon, anchorLon);
  const pillEdgeY = box.band === "top" ? box.y + box.h : box.y;
  const kneeY = box.band === "top" ? box.y + box.h + 5.5 : box.y - 5.5;
  const anchorX = clamp(rimPt.x, box.x + 12, box.x + box.w - 12);
  const textY = box.y + 12.1;
  const dotX = box.x + 8.5;
  const dotY = box.y + box.h / 2;
  const textX = box.x + 15;

  // Knee routing: straight vertical outside wheel rim -> angled entry to pill edge
  const sameHemi =
    (box.band === "top" && rimPt.y <= cy) ||
    (box.band === "bottom" && rimPt.y > cy);

  const leaderPath = sameHemi
    ? `M${fmt(rimPt.x)} ${fmt(rimPt.y)} L${fmt(rimPt.x)} ${fmt(kneeY)} L${fmt(anchorX)} ${fmt(pillEdgeY)}`
    : `M${fmt(rimPt.x)} ${fmt(rimPt.y)} L${fmt(anchorX)} ${fmt(pillEdgeY)}`;

  const rxChip = `<tspan class="agi-callout-rx" fill="${PALETTE.cinnabar}" font-style="italic" font-weight="600"${box.showRx ? "" : ' display="none"'}>${box.showRx ? " Rx" : ""}</tspan>`;

  return `
    <g class="agi-callout agi-callout--${escAttr(box.role)}" data-agi-band="${escAttr(box.band)}" data-agi-box-x="${fmt(box.x)}" data-agi-box-y="${fmt(box.y)}" data-agi-box-w="${fmt(box.w)}" data-agi-box-h="${fmt(box.h)}">
      <path class="agi-callout-leader" d="${leaderPath}" fill="none" stroke="${box.accent}" stroke-width="0.65" stroke-opacity="0.72" stroke-linecap="round" stroke-linejoin="round"/>
      <circle class="agi-callout-rim-dot" cx="${fmt(rimPt.x)}" cy="${fmt(rimPt.y)}" r="1.45" fill="${box.accent}"/>
      <rect class="agi-callout-pill-bg" x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.w)}" height="${fmt(box.h)}" rx="9"
            fill="${PALETTE.void}" fill-opacity="0.94" stroke="${box.accent}" stroke-width="0.78" stroke-opacity="0.82"/>
      <circle cx="${fmt(dotX)}" cy="${fmt(dotY)}" r="2.3" fill="${box.accent}"/>
      <text x="${fmt(textX)}" y="${fmt(textY)}" font-family="${FONT_SERIF}" font-size="9.3" font-weight="600"
            fill="${PALETTE.parchment}" letter-spacing="0.15"><tspan class="agi-callout-label">${escText(box.text)}</tspan>${rxChip}</text>
    </g>
  `;
}

function buildSingleRxWedgeGeom(lon, cx, cy, anchorLon) {
  const fwdInPts = [];
  const rxBackPts = [];
  const fwdOutPts = [];
  for (let i = 0; i <= 48; i += 1) {
    const u = i / 48;
    const ev = evalWheelRetrogradeAt(lon, u, 0.30, 0.70);
    const pt = lonToPoint(cx, cy, ev.r, ev.lon, anchorLon);
    const cmd = `${fmt(pt.x)} ${fmt(pt.y)}`;
    if (u <= 0.305) fwdInPts.push(cmd);
    if (u >= 0.295 && u <= 0.705) rxBackPts.push(cmd);
    if (u >= 0.695) fwdOutPts.push(cmd);
  }
  const stRxEv = evalWheelRetrogradeAt(lon, 0.30, 0.30, 0.70);
  const stDirEv = evalWheelRetrogradeAt(lon, 0.70, 0.30, 0.70);
  const stRxPt = lonToPoint(cx, cy, stRxEv.r, stRxEv.lon, anchorLon);
  const stDirPt = lonToPoint(cx, cy, stDirEv.r, stDirEv.lon, anchorLon);

  const midEv = evalWheelRetrogradeAt(lon, 0.50, 0.30, 0.70);
  const prevEv = evalWheelRetrogradeAt(lon, 0.45, 0.30, 0.70);
  const midPt = lonToPoint(cx, cy, midEv.r, midEv.lon, anchorLon);
  const prevPt = lonToPoint(cx, cy, prevEv.r, prevEv.lon, anchorLon);
  const ang = Math.atan2(midPt.y - prevPt.y, midPt.x - prevPt.x);
  const w1 = { x: midPt.x - 4.4 * Math.cos(ang - 0.55), y: midPt.y - 4.4 * Math.sin(ang - 0.55) };
  const w2 = { x: midPt.x - 4.4 * Math.cos(ang + 0.55), y: midPt.y - 4.4 * Math.sin(ang + 0.55) };

  return {
    fwdInD: fwdInPts.length ? `M${fwdInPts.join(" L")}` : "",
    rxBackD: rxBackPts.length ? `M${rxBackPts.join(" L")}` : "",
    fwdOutD: fwdOutPts.length ? `M${fwdOutPts.join(" L")}` : "",
    chevronPts: `${fmt(w1.x)},${fmt(w1.y)} ${fmt(midPt.x)},${fmt(midPt.y)} ${fmt(w2.x)},${fmt(w2.y)}`,
    stRxPts: diamondPoints(stRxPt.x, stRxPt.y, 3.0),
    stDirPts: diamondPoints(stDirPt.x, stDirPt.y, 3.0),
  };
}

// ---------------------------------------------------------------------------
// 1. Engraved 360° Zodiac & Aspect Geometry Wheel (`svgAspectGeometryWheel`)
// ---------------------------------------------------------------------------
export function svgAspectGeometryWheel({
  transitBody = "",
  transitLonDeg = null,
  transitSign = "",
  natalLabel = "",
  natalBodyKey = "",
  natalLonDeg = null,
  natalSign = "",
  natalIsLive = false,
  isNatal = false,
  isLive = null,
  kind = "",
  liveTransitSync = null,
  aspectName = "",
  angleDeg = null,
  orbDeg = null,
  isRetrograde = false,
  natalIsRetrograde = false,
  peakTransitLonDeg = null,
  allNatalPoints = [],
  ascLonDeg = null,
  timeUnknown = false,
  anchorLocked = null,
  size = 250,
  className = "",
} = {}) {
  const CX = 130;
  const CY = 130;
  const R_RIM_OUT = 96;
  const R_RIM_IN = 93.8;
  const R_ZOD_MID = 85.6;
  const R_ZOD_IN = 77.5;
  const R_TICK_IN = 74.2;
  const R_TRANSIT = 68.5;
  const R_NATAL = 59.5;
  const R_CHORD = 59.5;

  const validAscLon = toFiniteNumberOrNull(ascLonDeg);
  const isNoonOrUnknownAsc = Boolean(timeUnknown) || validAscLon === null;
  const anchorLon = isNoonOrUnknownAsc ? 0 : mod360(validAscLon);
  const validTransitLon = toFiniteNumberOrNull(transitLonDeg);
  const validNatalLon = toFiniteNumberOrNull(natalLonDeg);
  const hasTransit = validTransitLon !== null;
  const hasNatal = validNatalLon !== null;
  const isSingleNatalFromNatalSlot = Boolean(!hasTransit && hasNatal && (natalBodyKey || natalLabel));
  const mode = hasTransit && hasNatal
    ? "aspect"
    : (hasTransit || isSingleNatalFromNatalSlot)
      ? "single"
      : "natal";

  const isSingleNatalExplicit = Boolean(
    isNatal === true ||
    String(kind || "").trim().toLowerCase() === "natal" ||
    liveTransitSync === false ||
    /^(?:natal|birth)\s+/i.test(String(transitBody || "").trim())
  );
  const isSingleNatal = mode === "single"
    ? (isLive === true ? false : (isSingleNatalExplicit || isSingleNatalFromNatalSlot))
    : false;

  const singleBodyName = isSingleNatalFromNatalSlot
    ? (natalBodyKey || natalLabel || "")
    : (transitBody || natalBodyKey || natalLabel || "");
  const singleSignName = isSingleNatalFromNatalSlot ? natalSign : transitSign;
  const singleRxFlag = isSingleNatalFromNatalSlot ? Boolean(natalIsRetrograde) : Boolean(isRetrograde);

  const tLon = hasTransit
    ? mod360(validTransitLon)
    : (isSingleNatalFromNatalSlot ? mod360(validNatalLon) : null);
  const nLon = hasNatal && !isSingleNatalFromNatalSlot ? mod360(validNatalLon) : null;
  const tZod = tLon !== null ? zodiacFromLon(tLon) : null;
  const nZod = nLon !== null ? zodiacFromLon(nLon) : null;

  const dialGradId = uid("wheel-dial");
  const rimGradId = uid("wheel-rim");
  const cyanHaloId = uid("wheel-cyan-halo");
  const goldHaloId = uid("wheel-gold-halo");
  const rxHaloId = uid("wheel-rx-halo");
  const sectorGradId = uid("wheel-sector");
  const chordGradId = uid("wheel-chord");
  const glowFilterId = uid("wheel-glow");

  const natalPts = Array.isArray(allNatalPoints)
    ? allNatalPoints.map(normalizeNatalPoint).filter(Boolean)
    : [];

  // Aspect metadata (only needed in aspect mode)
  const validAngleDeg = toFiniteNumberOrNull(angleDeg);
  const actualSepDeg = mode === "aspect"
    ? (validAngleDeg !== null ? Math.abs(validAngleDeg) : shortestArcDeg(tLon, nLon))
    : 0;
  const aspectMeta = mode === "aspect" ? classifyAspect(aspectName, actualSepDeg) : null;
  const isTension = aspectMeta?.tone === "tension";
  const aspectStrokeColor = isTension ? PALETTE.cinnabar : PALETTE.goldBright;
  const aspectSoftColor = isTension ? PALETTE.amber : PALETTE.gold;

  // Coordinates for active points
  const tPt = tLon !== null ? lonToPoint(CX, CY, mode === "single" ? 66.5 : R_TRANSIT, tLon, anchorLon) : null;
  const nPt = nLon !== null ? lonToPoint(CX, CY, R_NATAL, nLon, anchorLon) : null;

  // Non-degenerate chord gradient endpoints in viewBox coordinates
  let chordX1 = CX - 40;
  let chordY1 = CY;
  let chordX2 = CX + 40;
  let chordY2 = CY;
  if (tPt && nPt) {
    chordX1 = nPt.x;
    chordY1 = nPt.y;
    chordX2 = tPt.x;
    chordY2 = tPt.y;
    if (Math.hypot(chordX2 - chordX1, chordY2 - chordY1) < 1.0) {
      chordX2 = chordX1 + 12;
    }
  }

  // Build 12 zodiac sectors, decan ticks, and mini vector zodiac glyphs
  const sectorLines = [];
  const decanTicks = [];
  const zodiacGlyphs = [];

  for (let i = 0; i < 12; i += 1) {
    const sign = ZODIAC_ORDER[i];
    const startLon = sign.startDeg;
    const pOut = lonToPoint(CX, CY, R_RIM_OUT, startLon, anchorLon);
    const pIn = lonToPoint(CX, CY, R_ZOD_IN, startLon, anchorLon);
    const pHair = lonToPoint(CX, CY, R_NATAL + 5, startLon, anchorLon);

    sectorLines.push(
      `<line x1="${fmt(pIn.x)}" y1="${fmt(pIn.y)}" x2="${fmt(pOut.x)}" y2="${fmt(pOut.y)}" stroke="${PALETTE.gold}" stroke-width="0.72" stroke-opacity="0.62"/>`,
      `<line x1="${fmt(pHair.x)}" y1="${fmt(pHair.y)}" x2="${fmt(pIn.x)}" y2="${fmt(pIn.y)}" stroke="${PALETTE.gold}" stroke-width="0.4" stroke-opacity="0.24"/>`
    );

    // 10° decan ticks + 5° micro-ticks
    for (let step = 5; step < 30; step += 5) {
      const tickLon = startLon + step;
      const isDecan = step % 10 === 0;
      const tOuter = lonToPoint(CX, CY, R_ZOD_IN, tickLon, anchorLon);
      const tInner = lonToPoint(CX, CY, isDecan ? R_TICK_IN : R_ZOD_IN - 1.7, tickLon, anchorLon);
      decanTicks.push(
        `<line x1="${fmt(tInner.x)}" y1="${fmt(tInner.y)}" x2="${fmt(tOuter.x)}" y2="${fmt(tOuter.y)}" stroke="${PALETTE.gold}" stroke-width="${isDecan ? "0.62" : "0.42"}" stroke-opacity="${isDecan ? "0.52" : "0.30"}"/>`
      );
    }

    // Upright mini engraved zodiac glyph centered in sector
    const midPt = lonToPoint(CX, CY, R_ZOD_MID, startLon + 15, anchorLon);
    const isTransitSign = tZod && tZod.index === i;
    const isNatalSign = nZod && nZod.index === i;
    let glyphColor = PALETTE.gold;
    let glyphOpacity = 0.72;
    if (isTransitSign && isNatalSign) {
      glyphColor = PALETTE.goldBright;
      glyphOpacity = 1;
    } else if (isTransitSign) {
      glyphColor = mode === "single" && singleRxFlag
        ? PALETTE.cinnabarLight
        : (isSingleNatal ? PALETTE.goldBright : PALETTE.cyan);
      glyphOpacity = 0.98;
    } else if (isNatalSign) {
      glyphColor = PALETTE.goldBright;
      glyphOpacity = 0.98;
    }

    const gx = midPt.x;
    const gy = midPt.y;
    zodiacGlyphs.push(
      `<g class="agi-glyph-upright" data-cx="${gx.toFixed(2)}" data-cy="${gy.toFixed(2)}">${renderMiniGlyph(MINI_ZODIAC_PATHS_24[sign.key], gx, gy, 12.8, glyphColor, glyphOpacity)}</g>`
    );
  }

  // Horizon axis markers (ASC at 9 o'clock East, DSC at 3 o'clock West) — omitted honestly on Noon / time-unknown charts!
  const horizonMarkup = isNoonOrUnknownAsc
    ? `
    <g class="agi-horizon-axis agi-horizon-axis--noon">
      <line x1="${fmt(CX - R_RIM_OUT - 3.5)}" y1="${CY}" x2="${fmt(CX - R_RIM_OUT)}" y2="${CY}" stroke="${PALETTE.gold}" stroke-width="0.75" opacity="0.65"/>
      <text x="${fmt(CX - R_RIM_OUT - 6.5)}" y="${fmt(CY + 2.6)}" text-anchor="end" font-family="${FONT_SERIF}" font-size="6.8" fill="${PALETTE.muted}" letter-spacing="0.4" opacity="0.82">0° ♈</text>
    </g>
  `
    : `
    <g class="agi-horizon-axis">
      <line x1="${fmt(CX - R_RIM_OUT - 3.5)}" y1="${CY}" x2="${fmt(CX - R_RIM_OUT)}" y2="${CY}" stroke="${PALETTE.goldBright}" stroke-width="0.9"/>
      <polygon points="${fmt(CX - R_RIM_OUT - 1)},${CY} ${fmt(CX - R_RIM_OUT - 5.2)},${fmt(CY - 2.3)} ${fmt(CX - R_RIM_OUT - 5.2)},${fmt(CY + 2.3)}" fill="${PALETTE.gold}" opacity="0.88"/>
      <text x="${fmt(CX - R_RIM_OUT - 7.5)}" y="${fmt(CY + 2.7)}" text-anchor="end" font-family="${FONT_SERIF}" font-size="7.4" font-weight="600" fill="${PALETTE.gold}" letter-spacing="0.6" opacity="0.86">ASC</text>
      <line x1="${fmt(CX + R_RIM_OUT)}" y1="${CY}" x2="${fmt(CX + R_RIM_OUT + 4.5)}" y2="${CY}" stroke="${PALETTE.gold}" stroke-width="0.7" opacity="0.58"/>
      <text x="${fmt(CX + R_RIM_OUT + 7)}" y="${fmt(CY + 2.6)}" text-anchor="start" font-family="${FONT_SERIF}" font-size="6.8" fill="${PALETTE.muted}" letter-spacing="0.5" opacity="0.68">DSC</text>
    </g>
  `;

  // Subtle golden dots for allNatalPoints on inner dashed ring (aspect & single modes)
  let backgroundNatalDots = "";
  if (mode !== "natal" && natalPts.length > 0) {
    backgroundNatalDots = natalPts
      .map((pt) => {
        const p = lonToPoint(CX, CY, R_NATAL, pt.lon, anchorLon);
        const isHighlightedNatal = nLon != null && shortestArcDeg(pt.lon, nLon) < 0.8;
        if (isHighlightedNatal) return "";
        return `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="1.75" fill="${PALETTE.gold}" fill-opacity="0.62" stroke="${PALETTE.void}" stroke-width="0.45"/>`;
      })
      .join("");
  }

  // Mode-specific central geometry, nodes, center badge & callout pills
  const isLiveSecondary = Boolean(natalIsLive || /^live\s+/i.test(String(natalLabel || "").trim()));
  const isLuminary = (rawName) => {
    const nk = normalizeKey(rawName);
    return nk === "sun" || nk === "moon";
  };
  let modeContent = "";
  let calloutMarkup = "";

  if (mode === "aspect") {
    // Signed shortest delta from natal to transit
    const signedDelta = shortestSignedDeltaDeg(nLon, tLon);
    const absDelta = Math.abs(signedDelta);
    const sectorStart = signedDelta >= 0 ? nLon : tLon;
    const sectorSpan = absDelta;
    const isConjInitial = aspectMeta.key === "Conjunction" || sectorSpan < 7;
    const midLon = mod360(nLon + signedDelta * 0.5);
    const midPt = lonToPoint(CX, CY, (R_NATAL + R_TRANSIT) * 0.5, midLon, anchorLon);

    // Always emit ecliptic arc + arc gauge + conjunction rings so live scrubbing across the 7° threshold
    // transitions cleanly in BOTH directions without freezing or dropping geometry!
    const arcGaugePath = sectorSpan >= 0.4
      ? zodiacArcPath(CX, CY, 34, sectorStart, mod360(sectorStart + sectorSpan), anchorLon, true)
      : "";
    const eclArcPath = sectorSpan >= 0.4
      ? zodiacArcPath(CX, CY, R_TRANSIT, sectorStart, mod360(sectorStart + sectorSpan), anchorLon, true)
      : "";
    const showArcInitial = !isConjInitial;

    let sectorMarkup = "";
    if (isConjInitial) {
      // Conjunction: luminous narrow golden alignment wedge ±7° + united radial compass spokes
      const wStart = mod360(midLon - 7.5);
      sectorMarkup = `
        <path class="agi-anim-sector" d="${zodiacAnnulusPath(CX, CY, 0, R_TRANSIT, wStart, 15, anchorLon)}" fill="url(#${sectorGradId})" opacity="0.88"/>
        <path class="agi-anim-ecliptic-arc" d="${eclArcPath}" fill="none" stroke="${aspectStrokeColor}" stroke-width="1.45" stroke-opacity="0.76" stroke-linecap="round" display="none"/>
        <line class="agi-anim-leg-natal" x1="${CX}" y1="${CY}" x2="${fmt(nPt.x)}" y2="${fmt(nPt.y)}" stroke="${PALETTE.gold}" stroke-width="0.72" stroke-dasharray="2.1 2.0" stroke-opacity="0.72"/>
        <line class="agi-anim-leg-transit" x1="${CX}" y1="${CY}" x2="${fmt(tPt.x)}" y2="${fmt(tPt.y)}" stroke="${PALETTE.cyan}" stroke-width="0.8" stroke-opacity="0.78"/>
        <path class="agi-anim-arc-gauge" d="${arcGaugePath}" fill="none" stroke="${aspectStrokeColor}" stroke-width="1.05" stroke-opacity="0.80" display="none"/>
      `;
    } else {
      const nChordPt = lonToPoint(CX, CY, R_CHORD, nLon, anchorLon);
      const tChordPt = lonToPoint(CX, CY, R_CHORD, tLon, anchorLon);
      sectorMarkup = `
        <path class="agi-anim-sector" d="${zodiacAnnulusPath(CX, CY, 0, R_CHORD, sectorStart, sectorSpan, anchorLon)}" fill="url(#${sectorGradId})" opacity="0.82"/>
        <path class="agi-anim-ecliptic-arc" d="${eclArcPath}" fill="none" stroke="${aspectStrokeColor}" stroke-width="1.45" stroke-opacity="0.76" stroke-linecap="round"/>
        <line class="agi-anim-leg-natal" x1="${CX}" y1="${CY}" x2="${fmt(nChordPt.x)}" y2="${fmt(nChordPt.y)}" stroke="${PALETTE.gold}" stroke-width="0.72" stroke-dasharray="2.1 2.1" stroke-opacity="0.74"/>
        <line class="agi-anim-leg-transit" x1="${CX}" y1="${CY}" x2="${fmt(tChordPt.x)}" y2="${fmt(tChordPt.y)}" stroke="${PALETTE.cyan}" stroke-width="0.82" stroke-opacity="0.82"/>
        <path class="agi-anim-arc-gauge" d="${arcGaugePath}" fill="none" stroke="${aspectStrokeColor}" stroke-width="1.05" stroke-opacity="0.80"/>
      `;
    }

    // Engraved geometric chord (centered conjunction ring at midLon so frame-1 never jumps on wide conjunctions!)
    let chordMarkup = "";
    if (isConjInitial) {
      chordMarkup = `
        <line class="agi-anim-chord-glow" x1="${fmt(nPt.x)}" y1="${fmt(nPt.y)}" x2="${fmt(tPt.x)}" y2="${fmt(tPt.y)}" stroke="${PALETTE.goldBright}" stroke-width="2.2" stroke-opacity="0.45" filter="url(#${glowFilterId})"/>
        <line class="agi-anim-chord" x1="${fmt(nPt.x)}" y1="${fmt(nPt.y)}" x2="${fmt(tPt.x)}" y2="${fmt(tPt.y)}" stroke="${PALETTE.parchment}" stroke-width="1.15"/>
        <circle class="agi-anim-conj-wave" cx="${fmt(midPt.x)}" cy="${fmt(midPt.y)}" r="9.5" fill="none" stroke="${PALETTE.goldBright}" stroke-width="0.75" stroke-opacity="0"/>
        <circle class="agi-anim-conj-ring" cx="${fmt(midPt.x)}" cy="${fmt(midPt.y)}" r="9.5" fill="none" stroke="${PALETTE.goldBright}" stroke-width="0.75" stroke-dasharray="2.2 1.8" stroke-opacity="0.78"/>
      `;
    } else {
      chordMarkup = `
        <line class="agi-anim-chord-glow" x1="${fmt(nPt.x)}" y1="${fmt(nPt.y)}" x2="${fmt(tPt.x)}" y2="${fmt(tPt.y)}" stroke="url(#${chordGradId})" stroke-width="2.8" stroke-opacity="0.34" filter="url(#${glowFilterId})" stroke-linecap="round"/>
        <line class="agi-anim-chord" x1="${fmt(nPt.x)}" y1="${fmt(nPt.y)}" x2="${fmt(tPt.x)}" y2="${fmt(tPt.y)}" stroke="url(#${chordGradId})" stroke-width="1.3" stroke-linecap="round"/>
        <circle class="agi-anim-conj-wave" cx="${fmt(midPt.x)}" cy="${fmt(midPt.y)}" r="9.5" fill="none" stroke="${PALETTE.goldBright}" stroke-width="0.75" stroke-opacity="0" display="none"/>
        <circle class="agi-anim-conj-ring" cx="${fmt(midPt.x)}" cy="${fmt(midPt.y)}" r="9.5" fill="none" stroke="${PALETTE.goldBright}" stroke-width="0.75" stroke-dasharray="2.2 1.8" stroke-opacity="0" display="none"/>
      `;
    }
    void showArcInitial;

    // Rim radial ticks for exact natal & transit degrees
    const nRimIn = lonToPoint(CX, CY, R_TICK_IN, nLon, anchorLon);
    const nRimOut = lonToPoint(CX, CY, R_ZOD_IN, nLon, anchorLon);
    const tRimIn = lonToPoint(CX, CY, R_TICK_IN, tLon, anchorLon);
    const tRimOut = lonToPoint(CX, CY, R_ZOD_IN, tLon, anchorLon);

    // Engraved ghost pip on outer ecliptic ring showing exact peak longitude:
    // ALWAYS emitted whenever peakTransitLonDeg is supplied (hidden via display/visibility when <= 0.3° away)
    // so opening at exact peak and scrubbing away reveals it cleanly, and scrubbing back hides it!
    let peakGhostMarkup = "";
    const validPeakLon = toFiniteNumberOrNull(peakTransitLonDeg);
    if (validPeakLon !== null) {
      const pLon = mod360(validPeakLon);
      const showPeakGhost = shortestArcDeg(pLon, tLon) > 0.3;
      const pPt = lonToPoint(CX, CY, R_TRANSIT, pLon, anchorLon);
      const pRimIn = lonToPoint(CX, CY, R_TICK_IN + 0.6, pLon, anchorLon);
      const pRimOut = lonToPoint(CX, CY, R_ZOD_IN, pLon, anchorLon);
      const peakDelta = shortestSignedDeltaDeg(tLon, pLon);
      const peakArc = showPeakGhost
        ? zodiacArcPath(CX, CY, R_TRANSIT, tLon, pLon, anchorLon, peakDelta >= 0)
        : "";
      peakGhostMarkup = `
        <g class="agi-peak-ghost" data-peak-lon="${pLon.toFixed(4)}" visibility="${showPeakGhost ? "visible" : "hidden"}" opacity="${showPeakGhost ? "1" : "0"}"${showPeakGhost ? "" : ' display="none"'}>
          <path d="${peakArc}" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.85" stroke-dasharray="1.8 2.0" stroke-opacity="0.52"/>
          <line x1="${fmt(pRimIn.x)}" y1="${fmt(pRimIn.y)}" x2="${fmt(pRimOut.x)}" y2="${fmt(pRimOut.y)}" stroke="${PALETTE.cyan}" stroke-width="0.95" stroke-dasharray="1.4 1.2" stroke-opacity="0.65"/>
          <polygon points="${fmt(pPt.x)},${fmt(pPt.y - 3.2)} ${fmt(pPt.x + 3.2)},${fmt(pPt.y)} ${fmt(pPt.x)},${fmt(pPt.y + 3.2)} ${fmt(pPt.x - 3.2)},${fmt(pPt.y)}" fill="${PALETTE.void}" stroke="${PALETTE.cyan}" stroke-width="0.9" stroke-opacity="0.78"/>
        </g>
      `;
    }

    // Cinnabar retrograde curved back-arrow — ALWAYS emitted for non-luminaries (toggled via display/visibility)
    // so scrubbing Direct -> Rx materializes it cleanly and Rx -> Direct hides it cleanly!
    const effTransitRx = Boolean(isRetrograde) && !isLuminary(transitBody);
    const effNatalRx = Boolean(natalIsRetrograde) && !isLuminary(natalBodyKey || natalLabel);

    const buildRxArcMarkup = (lon, radius, extraClass = "", visible = true) => {
      const rxEndLon = mod360(lon - 16);
      const rxArc = zodiacArcPath(CX, CY, radius, mod360(lon - 4), rxEndLon, anchorLon, false);
      const tip = lonToPoint(CX, CY, radius, rxEndLon, anchorLon);
      const prev = lonToPoint(CX, CY, radius, mod360(rxEndLon + 3.2), anchorLon);
      const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
      const w1 = { x: tip.x - 4.4 * Math.cos(ang - 0.52), y: tip.y - 4.4 * Math.sin(ang - 0.52) };
      const w2 = { x: tip.x - 4.4 * Math.cos(ang + 0.52), y: tip.y - 4.4 * Math.sin(ang + 0.52) };
      const rxMidPt = lonToPoint(CX, CY, radius, mod360(lon - 10), anchorLon);
      return `
        <g class="agi-retro-arc${extraClass ? ` ${extraClass}` : ""}" visibility="${visible ? "visible" : "hidden"}" opacity="${visible ? "1" : "0"}"${visible ? "" : ' display="none"'}>
          <path class="agi-anim-rx-arc" d="${rxArc}" fill="none" stroke="${PALETTE.cinnabar}" stroke-width="1.35" stroke-linecap="round"/>
          <polyline class="agi-anim-rx-tip" points="${fmt(w1.x)},${fmt(w1.y)} ${fmt(tip.x)},${fmt(tip.y)} ${fmt(w2.x)},${fmt(w2.y)}" fill="none" stroke="${PALETTE.cinnabar}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
          <circle class="agi-anim-rx-bead-halo" cx="${fmt(rxMidPt.x)}" cy="${fmt(rxMidPt.y)}" r="4.5" fill="${PALETTE.cinnabar}" fill-opacity="0.24"/>
          <circle class="agi-anim-rx-bead" cx="${fmt(rxMidPt.x)}" cy="${fmt(rxMidPt.y)}" r="2.0" fill="${PALETTE.cinnabarLight}"/>
        </g>
      `;
    };
    let rxArcMarkup = "";
    if (!isLuminary(transitBody)) {
      rxArcMarkup += buildRxArcMarkup(tLon, R_TRANSIT, "agi-retro-arc--transit", effTransitRx);
    }
    if (effNatalRx || (isLiveSecondary && !isLuminary(natalBodyKey || natalLabel))) {
      rxArcMarkup += buildRxArcMarkup(nLon, R_NATAL, "agi-retro-arc--natal", effNatalRx);
    }

    // Center aspect badge — format exact live separation consistently across frame 0 and synced frames!
    const displayDeg = absDelta.toFixed(1);
    const badgeFontSize = aspectMeta.label.length >= 10 ? "6.0" : "6.8";
    const validOrbDeg = toFiniteNumberOrNull(orbDeg);
    const computedOrbDeg = validOrbDeg !== null
      ? Math.abs(validOrbDeg)
      : (aspectMeta.nominalDeg != null ? Math.abs(absDelta - aspectMeta.nominalDeg) : null);
    const orbLine = computedOrbDeg !== null
      ? `<text class="agi-anim-orb-text" x="${CX}" y="${fmt(CY + 14.2)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="6.8" fill="${PALETTE.muted}">${computedOrbDeg.toFixed(1)}° orb</text>`
      : "";

    const centerBadge = `
      <g class="agi-center-badge">
        <circle cx="${CX}" cy="${CY}" r="25.5" fill="${PALETTE.void}" fill-opacity="0.94" stroke="${aspectStrokeColor}" stroke-width="0.95" stroke-opacity="0.88"/>
        <circle class="agi-anim-badge-ring" cx="${CX}" cy="${CY}" r="22.8" fill="none" stroke="${aspectSoftColor}" stroke-width="0.45" stroke-dasharray="1.6 1.8" stroke-opacity="0.55"/>
        <text class="agi-anim-angle-text" x="${CX}" y="${fmt(CY - 3.6)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="11.6" font-weight="700" fill="${aspectStrokeColor}">${displayDeg}°</text>
        <text x="${CX}" y="${fmt(CY + 5.6)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="${badgeFontSize}" font-weight="600" fill="${PALETTE.parchment}" letter-spacing="0.65">${escText(aspectMeta.label)}</text>
        ${orbLine}
      </g>
    `;

    modeContent = `
      ${sectorMarkup}
      ${chordMarkup}
      <line class="agi-anim-natal-tick" x1="${fmt(nRimIn.x)}" y1="${fmt(nRimIn.y)}" x2="${fmt(nRimOut.x)}" y2="${fmt(nRimOut.y)}" stroke="${PALETTE.goldBright}" stroke-width="1.4"/>
      <line class="agi-anim-transit-tick" x1="${fmt(tRimIn.x)}" y1="${fmt(tRimIn.y)}" x2="${fmt(tRimOut.x)}" y2="${fmt(tRimOut.y)}" stroke="${PALETTE.cyan}" stroke-width="1.4"/>
      ${peakGhostMarkup}
      ${rxArcMarkup}
      <!-- Highlighted Natal Node -->
      <g class="agi-node agi-node--natal">
        <circle class="agi-anim-natal-wave" cx="${fmt(nPt.x)}" cy="${fmt(nPt.y)}" r="6.8" fill="none" stroke="${PALETTE.goldBright}" stroke-width="0.9" stroke-opacity="0"/>
        <circle class="agi-anim-natal-ring" cx="${fmt(nPt.x)}" cy="${fmt(nPt.y)}" r="8.2" fill="none" stroke="${PALETTE.gold}" stroke-width="0.7" stroke-opacity="0.56"/>
        <circle class="agi-anim-natal-halo" cx="${fmt(nPt.x)}" cy="${fmt(nPt.y)}" r="10.5" fill="url(#${goldHaloId})"/>
        <circle class="agi-anim-natal-shell" cx="${fmt(nPt.x)}" cy="${fmt(nPt.y)}" r="6.0" fill="${PALETTE.void}" stroke="${PALETTE.goldBright}" stroke-width="1.25"/>
        <circle class="agi-anim-natal-core" cx="${fmt(nPt.x)}" cy="${fmt(nPt.y)}" r="3.2" fill="${PALETTE.goldBright}"/>
      </g>
      <!-- Highlighted Transiting Planet Node -->
      <g class="agi-node agi-node--transit">
        <circle class="agi-anim-transit-wave" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="7.0" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.95" stroke-opacity="0"/>
        <circle class="agi-anim-transit-ring" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="8.6" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.7" stroke-opacity="0.58"/>
        <circle class="agi-anim-transit-halo" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="11.5" fill="url(#${cyanHaloId})"/>
        <circle class="agi-anim-transit-shell" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="6.2" fill="${PALETTE.void}" stroke="${PALETTE.cyan}" stroke-width="1.25"/>
        <circle class="agi-anim-transit-core" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="3.3" fill="${PALETTE.cyan}"/>
      </g>
      ${centerBadge}
    `;

    // Concise formatted callout pills
    const tName = shortBodyName(transitBody, "Transit");
    const tAbbr = resolveSignAbbr(transitSign, tLon);
    const tText = `${tName} · ${tZod.deg}° ${tAbbr}`.trim();

    const nRawName = natalLabel
      ? String(natalLabel).trim()
      : `Natal ${shortBodyName(natalBodyKey, "Point")}`;
    const nAbbr = resolveSignAbbr(natalSign, nLon);
    const nHasDeg = /\d+°/.test(nRawName);
    const nText = nHasDeg ? nRawName : `${nRawName} · ${nZod.deg}° ${nAbbr}`.trim();

    const pills = layoutCalloutPills(
      [
        { role: "transit", text: tText, accent: PALETTE.cyan, node: tPt, lon: tLon, showRx: effTransitRx },
        { role: "natal", text: nText, accent: PALETTE.goldBright, node: nPt, lon: nLon, showRx: effNatalRx },
      ],
      CX,
      CY
    );
    calloutMarkup = pills.map((b) => renderCalloutPill(b, CX, CY, anchorLon)).join("");
  } else if (mode === "single") {
    // Single placement or retrograde-in-sign mode
    // Strictly distinguish Natal (Natal Gold) vs Live (Live Cyan) placements!
    const signStart = tZod.index * 30;
    const effSingleRx = Boolean(singleRxFlag) && !isLuminary(singleBodyName);
    const singleBaseColor = isSingleNatal ? PALETTE.goldBright : PALETTE.cyan;
    const wedgeAccent = effSingleRx ? PALETTE.cinnabar : PALETTE.goldBright;
    const nodeAccent = effSingleRx ? PALETTE.cinnabar : singleBaseColor;
    const nodeHalo = effSingleRx ? rxHaloId : (isSingleNatal ? goldHaloId : cyanHaloId);

    const zodiacBandHighlight = zodiacAnnulusPath(CX, CY, R_ZOD_IN, R_RIM_IN, signStart, 30, anchorLon);
    const innerWedgeHighlight = zodiacAnnulusPath(CX, CY, 25, R_ZOD_IN, signStart, 30, anchorLon);

    const pRim = lonToPoint(CX, CY, R_ZOD_IN, tLon, anchorLon);
    const pTick = lonToPoint(CX, CY, R_TICK_IN, tLon, anchorLon);

    // Curved S-loop retrograde shuttle track & station diamonds inside the highlighted 30° wedge
    // Always emitted for non-luminaries (hidden via display/visibility when Direct) so scrubbing across
    // a retrograde station transitions cleanly in BOTH directions!
    let rxWedgeArrow = "";
    if (!isLuminary(singleBodyName)) {
      const rxG = buildSingleRxWedgeGeom(tLon, CX, CY, anchorLon);
      rxWedgeArrow = `
        <g class="agi-retro-wedge-arc" visibility="${effSingleRx ? "visible" : "hidden"}" opacity="${effSingleRx ? "1" : "0"}"${effSingleRx ? "" : ' display="none"'}>
          <path class="agi-rx-wedge-fwd-in" d="${rxG.fwdInD}" fill="none" stroke="${PALETTE.gold}" stroke-width="1.05" stroke-opacity="0.72" stroke-linecap="round"/>
          <path class="agi-rx-wedge-fwd-out" d="${rxG.fwdOutD}" fill="none" stroke="${PALETTE.goldBright}" stroke-width="1.05" stroke-opacity="0.78" stroke-linecap="round"/>
          <path class="agi-rx-wedge-back-glow" d="${rxG.rxBackD}" fill="none" stroke="${PALETTE.cinnabar}" stroke-width="2.9" stroke-opacity="0.34" filter="url(#${glowFilterId})" stroke-linecap="round"/>
          <path class="agi-rx-wedge-back" d="${rxG.rxBackD}" fill="none" stroke="${PALETTE.cinnabar}" stroke-width="1.55" stroke-linecap="round"/>
          <polyline class="agi-rx-wedge-chevron" points="${rxG.chevronPts}" fill="none" stroke="${PALETTE.cinnabarLight}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
          <polygon class="agi-anim-station-rx" points="${rxG.stRxPts}" fill="${PALETTE.cinnabar}" stroke="${PALETTE.parchment}" stroke-width="0.65"/>
          <polygon class="agi-anim-station-dir" points="${rxG.stDirPts}" fill="${singleBaseColor}" stroke="${PALETTE.parchment}" stroke-width="0.65"/>
        </g>
      `;
    }

    const bodyKey = resolveBodyKey(singleBodyName);
    const centerEmblem = effSingleRx
      ? renderMiniGlyph(MINI_BODY_PATHS_24.Retrograde, CX, CY - 7.4, 16.5, PALETTE.cinnabar, 0.96)
      : renderMiniGlyph(MINI_BODY_PATHS_24[bodyKey] || MINI_BODY_PATHS_24.Sun, CX, CY - 7.8, 16.5, singleBaseColor, 0.96);
    const tAbbr = resolveSignAbbr(singleSignName, tLon);

    const centerBadge = `
      <g class="agi-center-badge">
        <circle class="agi-anim-badge-outer" cx="${CX}" cy="${CY}" r="26.5" fill="${PALETTE.void}" fill-opacity="0.95" stroke="${wedgeAccent}" stroke-width="0.9" stroke-opacity="0.86"/>
        <circle class="agi-anim-badge-ring" cx="${CX}" cy="${CY}" r="23.8" fill="none" stroke="${wedgeAccent}" stroke-width="0.45" stroke-dasharray="1.6 1.8" stroke-opacity="0.5"/>
        ${centerEmblem}
        <text class="agi-anim-single-deg" x="${CX}" y="${fmt(CY + 6.0)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.0" font-weight="600" fill="${PALETTE.parchment}">${tZod.deg}° ${escText(tAbbr)}</text>
        <text class="agi-anim-badge-sub" x="${CX}" y="${fmt(CY + 13.0)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="4.6" font-weight="600" fill="${wedgeAccent}" letter-spacing="0.28">${effSingleRx ? "RETROGRADE" : escText(tZod.key.toUpperCase())}</text>
      </g>
    `;

    // Vernier degree sweep arc (0° -> degInSign) for non-retrograde placements (always emitted so Rx -> Direct reveals it)
    const singleSweepD = !effSingleRx && tZod.deg > 0.2
      ? zodiacArcPath(CX, CY, 66.5, signStart, tLon, anchorLon, true)
      : "";

    modeContent = `
      <g class="agi-single-rotatable" data-agi-base-anchor="${anchorLon.toFixed(4)}">
        <path class="agi-anim-sign-band" d="${zodiacBandHighlight}" fill="${wedgeAccent}" fill-opacity="0.18" stroke="${wedgeAccent}" stroke-width="0.85" stroke-opacity="0.62"/>
        <path class="agi-anim-sector" d="${innerWedgeHighlight}" fill="url(#${sectorGradId})" opacity="0.78"/>
        ${rxWedgeArrow}
      </g>
      <path class="agi-anim-single-sweep" d="${singleSweepD}" fill="none" stroke="${singleBaseColor}" stroke-width="1.8" stroke-opacity="0.84" stroke-linecap="round"${effSingleRx ? ' display="none"' : ""}/>
      <line class="agi-anim-leg-transit" x1="${CX}" y1="${CY}" x2="${fmt(pRim.x)}" y2="${fmt(pRim.y)}" stroke="${nodeAccent}" stroke-width="0.8" stroke-dasharray="2.2 2.0" stroke-opacity="0.72"/>
      <line class="agi-anim-transit-tick" x1="${fmt(pTick.x)}" y1="${fmt(pTick.y)}" x2="${fmt(pRim.x)}" y2="${fmt(pRim.y)}" stroke="${nodeAccent}" stroke-width="1.6"/>
      <g class="agi-node agi-node--single${isSingleNatal ? " agi-node--natal" : ""}">
        <circle class="agi-anim-transit-wave" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="7.2" fill="none" stroke="${nodeAccent}" stroke-width="0.95" stroke-opacity="0"/>
        <circle class="agi-anim-transit-ring" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="8.8" fill="none" stroke="${nodeAccent}" stroke-width="0.72" stroke-opacity="0.58"/>
        <circle class="agi-anim-transit-halo" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="11.6" fill="url(#${nodeHalo})"/>
        <circle class="agi-anim-transit-shell" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="6.2" fill="${PALETTE.void}" stroke="${nodeAccent}" stroke-width="1.3"/>
        <circle class="agi-anim-transit-core" cx="${fmt(tPt.x)}" cy="${fmt(tPt.y)}" r="3.3" fill="${nodeAccent}"/>
      </g>
      ${centerBadge}
    `;

    const tName = shortBodyName(singleBodyName, "Planet");
    const pillText = `${tName} · ${tZod.deg}° ${tAbbr}`;
    const pills = layoutCalloutPills(
      [{ role: isSingleNatal ? "natal" : "transit", text: pillText, accent: nodeAccent, node: tPt, lon: tLon, showRx: effSingleRx }],
      CX,
      CY
    );
    calloutMarkup = pills.map((b) => renderCalloutPill(b, CX, CY, anchorLon)).join("");
  } else {
    // Full Natal Chart Overview mode
    const spreadPts = spreadWheelAngles(natalPts, 14.2);
    const R_OVERVIEW_CHORD = 50;
    const R_OVERVIEW_GLYPH = 63.0;

    // Detect major natal aspects between planets
    const aspectCandidates = [];
    for (let i = 0; i < natalPts.length; i += 1) {
      for (let j = i + 1; j < natalPts.length; j += 1) {
        const a = natalPts[i];
        const b = natalPts[j];
        // Skip trivial axis oppositions (ASC-DSC, MC-IC, NN-SN)
        const pairKey = [a.bodyKey, b.bodyKey].sort().join("-");
        if (pairKey === "Ascendant-Descendant" || pairKey === "ImumCoeli-Midheaven" || pairKey === "NorthNode-SouthNode") {
          continue;
        }
        const sep = shortestArcDeg(a.lon, b.lon);
        for (const rule of NATAL_ASPECT_RULES) {
          const orb = Math.abs(sep - rule.angle);
          if (orb <= rule.orb) {
            aspectCandidates.push({ a, b, rule, orb });
            break;
          }
        }
      }
    }
    aspectCandidates.sort((x, y) => x.orb - y.orb);
    const drawnAspects = aspectCandidates.slice(0, 16);

    const aspectChordsMarkup = drawnAspects
      .map(({ a, b, rule, orb }) => {
        const p1 = lonToPoint(CX, CY, R_OVERVIEW_CHORD, a.lon, anchorLon);
        const p2 = lonToPoint(CX, CY, R_OVERVIEW_CHORD, b.lon, anchorLon);
        const tightness = 1 - orb / (rule.orb + 0.5);
        const strokeOp = (0.28 + tightness * 0.36).toFixed(2);
        const strokeColor =
          rule.tone === "tension"
            ? PALETTE.cinnabar
            : rule.tone === "fusion"
              ? PALETTE.cyan
              : PALETTE.gold;
        return `<line x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="${strokeColor}" stroke-width="${rule.tone === "fusion" ? "1.1" : "0.8"}" stroke-opacity="${strokeOp}"/>`;
      })
      .join("");

    // Render spread natal planet sigils + exact degree ticks
    const planetMarkersMarkup = spreadPts
      .map((pt) => {
        const tickIn = lonToPoint(CX, CY, R_TICK_IN, pt.lon, anchorLon);
        const tickOut = lonToPoint(CX, CY, R_ZOD_IN, pt.lon, anchorLon);
        const chordAnchor = lonToPoint(CX, CY, R_OVERVIEW_CHORD, pt.lon, anchorLon);
        const glyphPos = lonToPoint(CX, CY, R_OVERVIEW_GLYPH, pt.displayLon, anchorLon);
        const isLuminary = pt.bodyKey === "Sun" || pt.bodyKey === "Moon";
        const isAngle = pt.bodyKey === "Ascendant" || pt.bodyKey === "Midheaven";
        const color = isLuminary ? PALETTE.goldBright : isAngle ? PALETTE.cyan : PALETTE.parchment;
        const paths = MINI_BODY_PATHS_24[pt.bodyKey];

        const badge = paths
          ? renderMiniGlyph(paths, glyphPos.x, glyphPos.y, isLuminary ? 12.6 : 11.4, color, 0.96)
          : `<circle cx="${fmt(glyphPos.x)}" cy="${fmt(glyphPos.y)}" r="2.6" fill="${color}"/>`;

        const rxMicroDot = pt.isRetrograde
          ? `<circle cx="${fmt(glyphPos.x + 5.2)}" cy="${fmt(glyphPos.y + 4.4)}" r="1.45" fill="${PALETTE.cinnabar}"/>`
          : "";

        return `
          <line x1="${fmt(tickIn.x)}" y1="${fmt(tickIn.y)}" x2="${fmt(tickOut.x)}" y2="${fmt(tickOut.y)}" stroke="${color}" stroke-width="0.95" stroke-opacity="0.82"/>
          <circle cx="${fmt(chordAnchor.x)}" cy="${fmt(chordAnchor.y)}" r="1.55" fill="${color}" opacity="0.82"/>
          <circle cx="${fmt(glyphPos.x)}" cy="${fmt(glyphPos.y)}" r="6.6" fill="${PALETTE.void}" fill-opacity="0.84" stroke="${color}" stroke-width="0.48" stroke-opacity="0.38"/>
          ${badge}
          ${rxMicroDot}
        `;
      })
      .join("");

    // Delicate center celestial rose so aspect chords remain readable across center
    const centerRose = `
      <g class="agi-natal-center-rose">
        <circle cx="${CX}" cy="${CY}" r="${R_OVERVIEW_CHORD}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.5" stroke-dasharray="1.8 2.4" stroke-opacity="0.34"/>
        <circle cx="${CX}" cy="${CY}" r="8.5" fill="${PALETTE.void}" fill-opacity="0.86" stroke="${PALETTE.gold}" stroke-width="0.55" stroke-opacity="0.58"/>
        <path d="M${CX} ${CY - 5.2} Q${CX + 0.5} ${CY - 0.5} ${CX + 5.2} ${CY} Q${CX + 0.5} ${CY + 0.5} ${CX} ${CY + 5.2} Q${CX - 0.5} ${CY + 0.5} ${CX - 5.2} ${CY} Q${CX - 0.5} ${CY - 0.5} ${CX} ${CY - 5.2} Z" fill="${PALETTE.goldBright}" opacity="0.88"/>
      </g>
    `;

    const ascSign = zodiacFromLon(anchorLon);
    modeContent = `
      ${aspectChordsMarkup}
      ${centerRose}
      ${planetMarkersMarkup}
    `;
    const natalFooterLabel = isNoonOrUnknownAsc
      ? `0° ♈ Ecliptic Anchor · Noon Chart · ${natalPts.length} Placements`
      : `${escText(ascSign.deg)}° ${escText(ascSign.key)} Rising · ${natalPts.length} Placements`;
    calloutMarkup = `
      <text x="${CX}" y="16" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.6" font-weight="600" fill="${PALETTE.parchment}" letter-spacing="1.15" opacity="0.86">NATAL RADIX WHEEL</text>
      <text x="${CX}" y="250" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.0" fill="${PALETTE.muted}" letter-spacing="0.45">${natalFooterLabel}</text>
    `;
  }

  // Sector fill gradient color (aspect or single mode)
  const sectorInnerColor =
    mode === "aspect"
      ? (isTension ? PALETTE.cinnabar : PALETTE.goldBright)
      : (isRetrograde ? PALETTE.cinnabar : PALETTE.goldBright);

  const effectiveAnchorLocked = anchorLocked != null
    ? String(anchorLocked)
    : ((mode === "natal" || isSingleNatal || (mode === "aspect" && !isLiveSecondary)) && !isNoonOrUnknownAsc ? "natal" : "");
  const cls = joinClasses("agi-svg", "agi-aspect-wheel", `agi-aspect-wheel--${mode}`, isSingleNatal ? "agi-aspect-wheel--single-natal" : "", className);
  const attrTransitLon = isSingleNatal ? "" : (tLon != null ? tLon.toFixed(4) : "");
  const attrTransitBody = isSingleNatal ? "" : (transitBody || "");
  const attrNatalLon = isSingleNatal ? (tLon != null ? tLon.toFixed(4) : "") : (nLon != null ? nLon.toFixed(4) : "");
  const attrNatalBody = isSingleNatal ? (natalBodyKey || singleBodyName || "") : (natalBodyKey || "");
  const attrSingleRole = mode === "single" ? (isSingleNatal ? "natal" : "live") : "";
  const goldHaloPt = nPt || (isSingleNatal ? tPt : null);

  return `<svg class="${escAttr(cls)}" viewBox="0 0 260 260" width="${size}" height="${size}" role="img" aria-label="Celestial zodiac aspect geometry wheel" focusable="false" data-agi-mode="${escAttr(mode)}" data-agi-single-role="${escAttr(attrSingleRole)}" data-agi-anchor-lon="${anchorLon.toFixed(4)}" data-agi-anchor-locked="${escAttr(effectiveAnchorLocked)}" data-agi-time-unknown="${isNoonOrUnknownAsc ? "1" : "0"}" data-agi-transit-lon="${attrTransitLon}" data-agi-natal-lon="${attrNatalLon}" data-agi-natal-body="${escAttr(attrNatalBody)}" data-agi-natal-is-live="${isLiveSecondary ? "1" : "0"}" data-agi-natal-is-rx="${(isSingleNatal ? singleRxFlag : natalIsRetrograde) ? "1" : "0"}" data-agi-aspect-key="${aspectMeta ? escAttr(aspectMeta.key) : ""}" data-agi-aspect-tone="${aspectMeta ? escAttr(aspectMeta.tone) : ""}" data-agi-is-rx="${singleRxFlag ? "1" : "0"}" data-agi-transit-body="${escAttr(attrTransitBody)}" data-agi-sign-start="${tZod ? String(tZod.index * 30) : ""}" data-agi-sign-name="${tZod ? escAttr(tZod.key.toUpperCase()) : ""}">
  <defs>
    <radialGradient id="${dialGradId}" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R_RIM_OUT}">
      <stop offset="0%" stop-color="${PALETTE.dialInner}" stop-opacity="0.98"/>
      <stop offset="68%" stop-color="var(--agi-rx-mid, #06111a)" stop-opacity="0.98"/>
      <stop offset="100%" stop-color="${PALETTE.dialOuter}" stop-opacity="1"/>
    </radialGradient>
    <linearGradient id="${rimGradId}" gradientUnits="userSpaceOnUse" x1="${CX - R_RIM_OUT}" y1="${CY - R_RIM_OUT}" x2="${CX + R_RIM_OUT}" y2="${CY + R_RIM_OUT}">
      <stop offset="0%" stop-color="${PALETTE.goldBright}" stop-opacity="0.92"/>
      <stop offset="50%" stop-color="${PALETTE.gold}" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="${PALETTE.goldDim}" stop-opacity="0.88"/>
    </linearGradient>
    <radialGradient id="${sectorGradId}" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R_ZOD_IN}">
      <stop offset="0%" stop-color="${sectorInnerColor}" stop-opacity="0.28"/>
      <stop offset="72%" stop-color="${sectorInnerColor}" stop-opacity="0.11"/>
      <stop offset="100%" stop-color="${sectorInnerColor}" stop-opacity="0.03"/>
    </radialGradient>
    <linearGradient class="agi-anim-chord-grad" id="${chordGradId}" gradientUnits="userSpaceOnUse" x1="${fmt(chordX1)}" y1="${fmt(chordY1)}" x2="${fmt(chordX2)}" y2="${fmt(chordY2)}">
      <stop offset="0%" stop-color="${PALETTE.goldBright}"/>
      <stop offset="50%" stop-color="${isTension ? PALETTE.cinnabar : PALETTE.parchment}"/>
      <stop offset="100%" stop-color="${PALETTE.cyan}"/>
    </linearGradient>
    <radialGradient class="agi-anim-cyan-halo-grad" id="${cyanHaloId}" gradientUnits="userSpaceOnUse" cx="${fmt(tPt ? tPt.x : CX)}" cy="${fmt(tPt ? tPt.y : CY)}" r="11">
      <stop offset="0%" stop-color="${PALETTE.cyan}" stop-opacity="0.65"/>
      <stop offset="55%" stop-color="${PALETTE.cyanSoft}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${PALETTE.cyan}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient class="agi-anim-gold-halo-grad" id="${goldHaloId}" gradientUnits="userSpaceOnUse" cx="${fmt(goldHaloPt ? goldHaloPt.x : CX)}" cy="${fmt(goldHaloPt ? goldHaloPt.y : CY)}" r="10">
      <stop offset="0%" stop-color="${PALETTE.goldBright}" stop-opacity="0.65"/>
      <stop offset="55%" stop-color="${PALETTE.gold}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${PALETTE.gold}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient class="agi-anim-rx-halo-grad" id="${rxHaloId}" gradientUnits="userSpaceOnUse" cx="${fmt(tPt ? tPt.x : CX)}" cy="${fmt(tPt ? tPt.y : CY)}" r="11">
      <stop offset="0%" stop-color="${PALETTE.cinnabar}" stop-opacity="0.68"/>
      <stop offset="55%" stop-color="${PALETTE.amber}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${PALETTE.cinnabar}" stop-opacity="0"/>
    </radialGradient>
    <filter id="${glowFilterId}" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="1.6" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <!-- Midnight obsidian celestial dial -->
  <circle class="agi-dial-bg" cx="${CX}" cy="${CY}" r="${R_RIM_OUT}" fill="url(#${dialGradId})"/>

  <!-- Subtle engraved cardinal crosshairs -->
  <g stroke="${PALETTE.gold}" stroke-width="0.4" stroke-opacity="0.16">
    <line x1="${CX - R_ZOD_IN}" y1="${CY}" x2="${CX + R_ZOD_IN}" y2="${CY}"/>
    <line x1="${CX}" y1="${CY - R_ZOD_IN}" x2="${CX}" y2="${CY + R_ZOD_IN}"/>
  </g>

  <!-- Double gilded outer zodiac rim & inner degree ruler ring -->
  <circle cx="${CX}" cy="${CY}" r="${R_RIM_OUT}" fill="none" stroke="url(#${rimGradId})" stroke-width="1.15"/>
  <circle cx="${CX}" cy="${CY}" r="${R_RIM_IN}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.45" stroke-opacity="0.58"/>
  <circle cx="${CX}" cy="${CY}" r="${R_ZOD_IN}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.78" stroke-opacity="0.74"/>
  <circle cx="${CX}" cy="${CY}" r="${R_TICK_IN}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.4" stroke-opacity="0.32"/>

  <!-- Inner dashed natal track -->
  <circle cx="${CX}" cy="${CY}" r="${R_NATAL}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.6" stroke-dasharray="2.4 2.4" stroke-opacity="0.44"/>

  <!-- Rotatable Celestial Ring: 12 zodiac sectors, decan ticks, zodiac glyphs & background natal dots -->
  <g class="agi-wheel-rotatable" data-agi-base-anchor="${anchorLon.toFixed(4)}">
    <g class="agi-zodiac-sectors">${sectorLines.join("")}</g>
    <g class="agi-decan-ticks">${decanTicks.join("")}</g>
    <g class="agi-zodiac-glyphs">${zodiacGlyphs.join("")}</g>
    ${backgroundNatalDots ? `<g class="agi-natal-field">${backgroundNatalDots}</g>` : ""}
  </g>

  ${horizonMarkup}
  ${modeContent}
  ${calloutMarkup}
</svg>`;
}

// ---------------------------------------------------------------------------
// 2. Apparent Retrograde Loop Astronomical Diagram (`svgRetrogradeLoopDiagram`)
//    Exact collinear sightline projection from Earth overtaking a slower planet
//    against the distant starfield, tracing the glowing cinnabar-gold S-loop.
//    Every moving body & ray syncs 1:1 with the Greater Map's live retrograde cycle.
// ---------------------------------------------------------------------------
export function svgRetrogradeLoopDiagram({
  planetName = "Mercury",
  signName = "",
  degFormatted = "",
  width = 250,
  height = 114,
  className = "",
} = {}) {
  const bgGradId = uid("rx-bg");
  const skyGradId = uid("rx-sky");
  const loopGradId = uid("rx-loop");
  const sunHaloId = uid("rx-sun-halo");
  const glowFilterId = uid("rx-glow");

  const cleanPlanet = String(planetName || "Mercury").trim();
  const isInferior = isInferiorPlanetName(cleanPlanet);
  const orbitCfg = isInferior ? RX_ORBIT_INFERIOR : RX_ORBIT;
  const signPart = signName ? ` in ${String(signName).trim()}` : "";
  const degPart = degFormatted ? ` · ${String(degFormatted).trim()}` : "";
  const headerRight = `${cleanPlanet}${signPart}${degPart}`;

  // Build mathematically exact elliptical orbit curves & projected S-loop against distant stars
  const earthArcPts = [];
  const planetArcPts = [];
  const fwdInPts = [];
  const rxBackPts = [];
  const fwdOutPts = [];
  const steps = 64;
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const st = evalRetrogradeOrbitAt(u, isInferior);
    earthArcPts.push(`${fmt(st.ex)} ${fmt(st.ey)}`);
    planetArcPts.push(`${fmt(st.px)} ${fmt(st.py)}`);
    const skyCmd = `${fmt(st.sx)} ${fmt(st.sy)}`;
    if (u <= orbitCfg.uRxGeom + 0.008) fwdInPts.push(skyCmd);
    if (u >= orbitCfg.uRxGeom - 0.008 && u <= orbitCfg.uDirGeom + 0.008) rxBackPts.push(skyCmd);
    if (u >= orbitCfg.uDirGeom - 0.008) fwdOutPts.push(skyCmd);
  }
  const earthOrbitD = `M${earthArcPts.join(" L")}`;
  const planetOrbitD = `M${planetArcPts.join(" L")}`;
  const fwdInD = `M${fwdInPts.join(" L")}`;
  const rxBackD = `M${rxBackPts.join(" L")}`;
  const fwdOutD = `M${fwdOutPts.join(" L")}`;

  const stRx = evalRetrogradeOrbitAt(orbitCfg.uRxGeom, isInferior);
  const stMid = evalRetrogradeOrbitAt(0.5, isInferior);
  const stDir = evalRetrogradeOrbitAt(orbitCfg.uDirGeom, isInferior);

  // Directional micro-chevrons along orbit curves & S-loop (tangent-aligned for both superior & inferior orbits!)
  const pFwdArr = evalRetrogradeOrbitAt(isInferior ? 0.14 : 0.18, isInferior);
  const pRxArr = evalRetrogradeOrbitAt(0.50, isInferior);
  const pOutArr = evalRetrogradeOrbitAt(isInferior ? 0.88 : 0.92, isInferior);
  const buildArrowPts = (x0, y0, x1, y1, len = 3.6, wing = 2.0) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const nx = -uy;
    const ny = ux;
    const tipX = x1;
    const tipY = y1;
    const w1x = tipX - ux * len + nx * wing;
    const w1y = tipY - uy * len + ny * wing;
    const w2x = tipX - ux * len - nx * wing;
    const w2y = tipY - uy * len - ny * wing;
    return `${fmt(w1x)},${fmt(w1y)} ${fmt(tipX)},${fmt(tipY)} ${fmt(w2x)},${fmt(w2y)}`;
  };
  const pPlanA = evalRetrogradeOrbitAt(0.74, isInferior);
  const pPlanB = evalRetrogradeOrbitAt(0.77, isInferior);
  const pEarthA = evalRetrogradeOrbitAt(0.76, isInferior);
  const pEarthB = evalRetrogradeOrbitAt(0.79, isInferior);
  const planetArrowPts = buildArrowPts(pPlanA.px, pPlanA.py, pPlanB.px, pPlanB.py, 3.8, 1.9);
  const earthArrowPts = buildArrowPts(pEarthA.ex, pEarthA.ey, pEarthB.ex, pEarthB.ey, 4.0, 2.0);
  const sunX = orbitCfg.sunX;
  const sunY = orbitCfg.sunY;

  // Starfield pinpoints along the distant sky band
  const starDots = [
    [18, 22, 0.75], [44, 15, 0.9], [66, 29, 0.7], [88, 14, 0.85],
    [114, 31, 0.7], [148, 13, 0.9], [178, 30, 0.75], [202, 16, 0.85],
    [224, 28, 0.7], [244, 18, 0.8], [52, 34, 0.6], [194, 34, 0.65],
  ]
    .map(
      ([sx, sy, sr]) =>
        `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${PALETTE.parchment}" opacity="0.58"/>`
    )
    .join("");

  // Distant zodiac ruler micro-ticks along top rim
  const rulerTicks = [];
  for (let x = 16; x <= 244; x += 12) {
    const major = (x - 16) % 36 === 0;
    rulerTicks.push(
      `<line x1="${x}" y1="6" x2="${x}" y2="${major ? "9.5" : "8.0"}" stroke="${PALETTE.gold}" stroke-width="${major ? "0.6" : "0.4"}" stroke-opacity="${major ? "0.48" : "0.26"}"/>`
    );
  }

  const cls = joinClasses("agi-svg", "agi-retrograde-diagram", className);

  const leftTopLabel = isInferior ? `${escText(cleanPlanet)} overtakes Earth` : escText(cleanPlanet);
  const leftTopColor = isInferior ? PALETTE.gold : PALETTE.gold;
  const leftBotLabel = isInferior ? "Earth · Outer orbit" : "Earth overtakes";
  const rightTopLabel = isInferior ? "Faster inner orbit" : "Slower orbit";
  const rightBotLabel = isInferior ? "Slower outer orbit" : "Faster orbit";

  return `<svg class="${escAttr(cls)}" viewBox="0 0 260 118" width="${width}" height="${height}" role="img" aria-label="Apparent retrograde loop astronomical diagram" focusable="false" data-agi-rx-planet="${escAttr(cleanPlanet)}" data-agi-rx-inferior="${isInferior ? "1" : "0"}">
  <defs>
    <linearGradient id="${bgGradId}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="118">
      <stop offset="0%" stop-color="var(--agi-rx-top, #07131e)"/>
      <stop offset="55%" stop-color="var(--agi-rx-mid, #040c14)"/>
      <stop offset="100%" stop-color="${PALETTE.void}"/>
    </linearGradient>
    <linearGradient id="${skyGradId}" gradientUnits="userSpaceOnUse" x1="6" y1="6" x2="254" y2="42">
      <stop offset="0%" stop-color="var(--agi-rx-sky0, #0c1d2c)" stop-opacity="0.9"/>
      <stop offset="50%" stop-color="var(--agi-rx-sky1, #112536)" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="var(--agi-rx-sky0, #0c1d2c)" stop-opacity="0.9"/>
    </linearGradient>
    <linearGradient id="${loopGradId}" gradientUnits="userSpaceOnUse" x1="${fmt(stDir.sx)}" y1="22" x2="${fmt(stRx.sx)}" y2="22">
      <stop offset="0%" stop-color="${PALETTE.amber}"/>
      <stop offset="50%" stop-color="${PALETTE.cinnabar}"/>
      <stop offset="100%" stop-color="${PALETTE.cinnabarLight}"/>
    </linearGradient>
    <radialGradient id="${sunHaloId}" gradientUnits="userSpaceOnUse" cx="${sunX}" cy="${sunY}" r="16">
      <stop offset="0%" stop-color="${PALETTE.sunHaloInner}" stop-opacity="0.72"/>
      <stop offset="40%" stop-color="${PALETTE.goldBright}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${PALETTE.gold}" stop-opacity="0"/>
    </radialGradient>
    <filter id="${glowFilterId}" x="-20%" y="-40%" width="140%" height="180%">
      <feGaussianBlur stdDeviation="1.35" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <!-- Engraved copperplate frame -->
  <rect class="agi-rx-frame-bg" x="1" y="1" width="258" height="116" rx="4" fill="url(#${bgGradId})" stroke="${PALETTE.gold}" stroke-width="0.75" stroke-opacity="0.62"/>
  <rect class="agi-rx-frame-inner" x="3.5" y="3.5" width="253" height="111" rx="2.5" fill="none" stroke="${PALETTE.gold}" stroke-width="0.35" stroke-opacity="0.30"/>

  <!-- Top band: Distant Starfield & Zodiac Strip -->
  <rect class="agi-rx-sky-bg" x="6" y="6" width="248" height="36" rx="2" fill="url(#${skyGradId})" stroke="${PALETTE.gold}" stroke-width="0.45" stroke-opacity="0.36"/>
  <g>${rulerTicks.join("")}</g>
  <g>${starDots}</g>

  <!-- Top strip captions (with crisp void halo so star dots never touch text) -->
  <text x="11" y="15.2" font-family="${FONT_SERIF}" font-size="6.8" font-weight="600" fill="${PALETTE.muted}" letter-spacing="0.85" paint-order="stroke" stroke="${PALETTE.void}" stroke-width="2.6" stroke-linejoin="round">DISTANT STARS</text>
  <text x="249" y="15.2" text-anchor="end" font-family="${FONT_SERIF}" font-size="7.2" fill="${PALETTE.parchment}" opacity="0.92" paint-order="stroke" stroke="${PALETTE.void}" stroke-width="2.6" stroke-linejoin="round">${escText(headerRight)}</text>

  <!-- Subtle Engraved Reference Sightlines at Station Rx, Conjunction/Opposition, & Station Direct -->
  <g stroke="${PALETTE.parchment}" stroke-width="0.55" stroke-dasharray="1.6 2.4" stroke-opacity="0.22">
    <line x1="${fmt(stRx.ex)}" y1="${fmt(stRx.ey)}" x2="${fmt(stRx.sx)}" y2="${fmt(stRx.sy)}"/>
    <line x1="${fmt(stMid.ex)}" y1="${fmt(stMid.ey)}" x2="${fmt(stMid.sx)}" y2="${fmt(stMid.sy)}"/>
    <line x1="${fmt(stDir.ex)}" y1="${fmt(stDir.ey)}" x2="${fmt(stDir.sx)}" y2="${fmt(stDir.sy)}"/>
  </g>

  <!-- Live Collinear Sightline Ray (Earth -> Planet -> Distant Stars) -->
  <line class="agi-rx-ray-glow" x1="${fmt(stMid.ex)}" y1="${fmt(stMid.ey)}" x2="${fmt(stMid.sx)}" y2="${fmt(stMid.sy)}" stroke="${PALETTE.cinnabar}" stroke-width="2.4" stroke-opacity="0.28" filter="url(#${glowFilterId})"/>
  <line class="agi-rx-ray" x1="${fmt(stMid.ex)}" y1="${fmt(stMid.ey)}" x2="${fmt(stMid.sx)}" y2="${fmt(stMid.sy)}" stroke="${PALETTE.cinnabarLight}" stroke-width="0.95" stroke-dasharray="2.4 2.0" stroke-opacity="0.92"/>

  <!-- Apparent S-Shaped Retrograde Path against Distant Stars -->
  <!-- 1. Forward entry (prograde left -> right into Station Rx) -->
  <path d="${fwdInD}" fill="none" stroke="${PALETTE.gold}" stroke-width="1.05" stroke-opacity="0.78" stroke-linecap="round"/>
  <polyline points="${fmt(pFwdArr.sx - 3.6)},${fmt(pFwdArr.sy - 2.1)} ${fmt(pFwdArr.sx + 0.8)},${fmt(pFwdArr.sy)} ${fmt(pFwdArr.sx - 3.4)},${fmt(pFwdArr.sy + 2.2)}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>

  <!-- 2. Glowing Cinnabar Apparent Backward Drift (Station Rx -> apex -> Station Direct) -->
  <path d="${rxBackD}" fill="none" stroke="url(#${loopGradId})" stroke-width="3.0" stroke-opacity="0.34" filter="url(#${glowFilterId})" stroke-linecap="round"/>
  <path d="${rxBackD}" fill="none" stroke="url(#${loopGradId})" stroke-width="1.55" stroke-linecap="round"/>
  <!-- Backward-pointing arrowhead at apex -->
  <polyline points="${fmt(pRxArr.sx + 3.2)},${fmt(pRxArr.sy - 2.2)} ${fmt(pRxArr.sx - 1.4)},${fmt(pRxArr.sy)} ${fmt(pRxArr.sx + 3.4)},${fmt(pRxArr.sy + 2.2)}" fill="none" stroke="${PALETTE.cinnabarLight}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>

  <!-- 3. Resume Forward (Station Direct -> prograde right) -->
  <path d="${fwdOutD}" fill="none" stroke="${PALETTE.goldBright}" stroke-width="1.1" stroke-opacity="0.86" stroke-linecap="round"/>
  <polyline points="${fmt(pOutArr.sx - 3.6)},${fmt(pOutArr.sy - 2.0)} ${fmt(pOutArr.sx + 0.8)},${fmt(pOutArr.sy)} ${fmt(pOutArr.sx - 3.4)},${fmt(pOutArr.sy + 2.2)}" fill="none" stroke="${PALETTE.goldBright}" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round"/>

  <!-- Station Retrograde (S1) & Station Direct (S3) Engraved Diamond Markers -->
  <polygon class="agi-rx-station-rx" points="${diamondPoints(stRx.sx, stRx.sy, 2.7)}" fill="${PALETTE.cinnabar}" stroke="${PALETTE.parchment}" stroke-width="0.6"/>
  <polygon class="agi-rx-station-dir" points="${diamondPoints(stDir.sx, stDir.sy, 2.7)}" fill="${PALETTE.cyan}" stroke="${PALETTE.parchment}" stroke-width="0.6"/>

  <!-- Live Projected Sky Beacon Gliding along the S-Loop (1:1 with Greater Map!) -->
  <g class="agi-rx-sky-beacon">
    <circle class="agi-rx-sky-wave" cx="${fmt(stMid.sx)}" cy="${fmt(stMid.sy)}" r="4.8" fill="none" stroke="${PALETTE.cinnabar}" stroke-width="0.85" stroke-opacity="0"/>
    <circle class="agi-rx-sky-halo" cx="${fmt(stMid.sx)}" cy="${fmt(stMid.sy)}" r="5.6" fill="${PALETTE.cinnabar}" fill-opacity="0.28"/>
    <circle class="agi-rx-sky-dot" cx="${fmt(stMid.sx)}" cy="${fmt(stMid.sy)}" r="2.7" fill="${PALETTE.cinnabarLight}" stroke="${PALETTE.strokeWhite}" stroke-width="0.65"/>
  </g>

  <!-- Live Phase Pill Caption -->
  <rect class="agi-rx-pill-bg" x="92" y="34.2" width="76" height="11.2" rx="5.5" fill="${PALETTE.void}" fill-opacity="0.92" stroke="${PALETTE.cinnabar}" stroke-width="0.5" stroke-opacity="0.62"/>
  <text class="agi-rx-pill-text" x="130" y="42.1" text-anchor="middle" font-family="${FONT_SERIF}" font-size="7.5" font-style="italic" font-weight="600" fill="${PALETTE.cinnabarLight}">Apparent Rx loop</text>

  <!-- Planet Orbit Arc (faster inner for Mercury/Venus, slower outer for Mars..Pluto) -->
  <path d="${planetOrbitD}" fill="none" stroke="${PALETTE.gold}" stroke-width="${isInferior ? "0.95" : "0.82"}" stroke-opacity="${isInferior ? "0.74" : "0.56"}"/>
  <polyline points="${planetArrowPts}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.82" stroke-opacity="0.72" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Live Planet Node -->
  <g class="agi-rx-planet-node">
    <circle class="agi-rx-planet-halo" cx="${fmt(stMid.px)}" cy="${fmt(stMid.py)}" r="5.8" fill="${PALETTE.goldBright}" fill-opacity="0.22"/>
    <circle class="agi-rx-planet" cx="${fmt(stMid.px)}" cy="${fmt(stMid.py)}" r="2.9" fill="${PALETTE.goldBright}" stroke="${PALETTE.parchment}" stroke-width="0.65"/>
  </g>

  <!-- Earth Orbit Arc (slower outer for Mercury/Venus, faster inner for Mars..Pluto) -->
  <path d="${earthOrbitD}" fill="none" stroke="${PALETTE.cyan}" stroke-width="${isInferior ? "0.85" : "0.95"}" stroke-opacity="${isInferior ? "0.62" : "0.72"}"/>
  <polyline points="${earthArrowPts}" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.85" stroke-opacity="0.72" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Live Earth Node -->
  <g class="agi-rx-earth-node">
    <circle class="agi-rx-earth-wave" cx="${fmt(stMid.ex)}" cy="${fmt(stMid.ey)}" r="4.6" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.75" stroke-opacity="0"/>
    <circle class="agi-rx-earth-halo" cx="${fmt(stMid.ex)}" cy="${fmt(stMid.ey)}" r="5.8" fill="${PALETTE.cyan}" fill-opacity="0.22"/>
    <circle class="agi-rx-earth" cx="${fmt(stMid.ex)}" cy="${fmt(stMid.ey)}" r="2.95" fill="${PALETTE.cyan}" stroke="${PALETTE.strokeWhite}" stroke-width="0.65"/>
  </g>

  <!-- Mini Radiant Sun -->
  <g class="agi-mini-sun">
    <circle class="agi-rx-sun-halo" cx="${sunX}" cy="${sunY}" r="14.5" fill="url(#${sunHaloId})"/>
    <g stroke="${PALETTE.goldBright}" stroke-width="0.65" stroke-linecap="round" opacity="0.84">
      <line x1="${sunX}" y1="${fmt(sunY - 7.6)}" x2="${sunX}" y2="${fmt(sunY - 5.2)}"/>
      <line x1="${sunX}" y1="${fmt(sunY + 5.2)}" x2="${sunX}" y2="${fmt(sunY + 7.6)}"/>
      <line x1="${fmt(sunX - 7.6)}" y1="${sunY}" x2="${fmt(sunX - 5.2)}" y2="${sunY}"/>
      <line x1="${fmt(sunX + 5.2)}" y1="${sunY}" x2="${fmt(sunX + 7.6)}" y2="${sunY}"/>
      <line x1="${fmt(sunX - 5.2)}" y1="${fmt(sunY - 5.2)}" x2="${fmt(sunX - 3.6)}" y2="${fmt(sunY - 3.6)}"/>
      <line x1="${fmt(sunX + 3.6)}" y1="${fmt(sunY + 3.6)}" x2="${fmt(sunX + 5.2)}" y2="${fmt(sunY + 5.2)}"/>
      <line x1="${fmt(sunX + 5.2)}" y1="${fmt(sunY - 5.2)}" x2="${fmt(sunX + 3.6)}" y2="${fmt(sunY - 3.6)}"/>
      <line x1="${fmt(sunX - 3.6)}" y1="${fmt(sunY + 3.6)}" x2="${fmt(sunX - 5.2)}" y2="${fmt(sunY + 5.2)}"/>
    </g>
    <circle cx="${sunX}" cy="${sunY}" r="3.7" fill="${PALETTE.goldBright}" stroke="${PALETTE.sunHaloInner}" stroke-width="0.55"/>
    <circle cx="${sunX}" cy="${sunY}" r="1.0" fill="${PALETTE.sunCore}"/>
    <text x="${fmt(sunX + 12.5)}" y="${fmt(sunY + 2.5)}" font-family="${FONT_SERIF}" font-size="6.4" font-weight="600" fill="${PALETTE.gold}" letter-spacing="0.65">SUN</text>
  </g>

  <!-- Concise beginner-friendly orbit captions (placed cleanly clear of orbit curves with dark halo) -->
  <text x="11" y="64.5" font-family="${FONT_SERIF}" font-size="7.4" font-weight="600" fill="${leftTopColor}" paint-order="stroke" stroke="${PALETTE.void}" stroke-width="2.6" stroke-linejoin="round">${leftTopLabel}</text>
  <text x="11" y="111.5" font-family="${FONT_SERIF}" font-size="7.2" font-weight="600" fill="${PALETTE.cyan}" paint-order="stroke" stroke="${PALETTE.void}" stroke-width="2.6" stroke-linejoin="round">${leftBotLabel}</text>
  <text x="249" y="64.5" text-anchor="end" font-family="${FONT_SERIF}" font-size="6.8" fill="${PALETTE.muted}" paint-order="stroke" stroke="${PALETTE.void}" stroke-width="2.4" stroke-linejoin="round">${rightTopLabel}</text>
  <text x="249" y="111.5" text-anchor="end" font-family="${FONT_SERIF}" font-size="6.8" fill="${PALETTE.muted}" paint-order="stroke" stroke="${PALETTE.void}" stroke-width="2.4" stroke-linejoin="round">${rightBotLabel}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 3. Miniature Engraved Aspect Geometry Badges (`svgAspectAngleBadge`)
//    Crisp 36x36 circular medallions for Conjunction (0°), Sextile (60°),
//    Square (90°), Trine (120°), Opposition (180°), and Retrograde (S-loop).
// ---------------------------------------------------------------------------
export function svgAspectAngleBadge(aspectName = "Conjunction", { size = 32, className = "", transparent = false } = {}) {
  const meta = classifyAspect(aspectName);
  const bgId = uid("badge-bg");
  const gradId = uid("badge-grad");

  const CX = 18;
  const CY = 18;
  const R = 11.4;

  let inner = "";
  let rimColor = PALETTE.gold;
  let gradCoords = { x1: 6, y1: 18, x2: 30, y2: 18 };
  let gradStart = PALETTE.goldBright;
  let gradEnd = PALETTE.cyan;

  if (meta.key === "Conjunction") {
    // 0° merged glowing halo at top with radial alignment spoke
    const topY = CY - R;
    inner = `
      <line x1="${CX}" y1="${CY}" x2="${CX}" y2="${fmt(topY)}" stroke="${PALETTE.gold}" stroke-width="0.85" stroke-dasharray="1.6 1.5" stroke-opacity="0.72"/>
      <circle cx="${CX}" cy="${CY}" r="1.2" fill="${PALETTE.gold}" opacity="0.65"/>
      <circle class="agi-badge-wave" cx="${CX}" cy="${fmt(topY + 1.2)}" r="4.8" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.7" stroke-opacity="0"/>
      <circle class="agi-badge-pulse" cx="${CX}" cy="${fmt(topY + 1.8)}" r="5.2" fill="${PALETTE.goldBright}" fill-opacity="0.16" stroke="${PALETTE.goldBright}" stroke-width="0.9"/>
      <circle cx="${CX}" cy="${fmt(topY + 0.6)}" r="3.3" fill="${PALETTE.void}" stroke="${PALETTE.cyan}" stroke-width="1.05"/>
      <circle cx="${CX}" cy="${fmt(topY + 0.6)}" r="1.6" fill="${PALETTE.parchment}"/>
    `;
  } else if (meta.key === "Sextile") {
    // 60° shaded golden wedge + connecting chord + dual nodes
    const a1 = (-120 * Math.PI) / 180;
    const a2 = (-60 * Math.PI) / 180;
    const p1 = polar(CX, CY, R, a1);
    const p2 = polar(CX, CY, R, a2);
    const arc1 = polar(CX, CY, 5.4, a1);
    const arc2 = polar(CX, CY, 5.4, a2);
    gradCoords = { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    inner = `
      <path class="agi-badge-pulse" d="M${CX} ${CY} L${fmt(p1.x)} ${fmt(p1.y)} A${R} ${R} 0 0 1 ${fmt(p2.x)} ${fmt(p2.y)} Z" fill="${PALETTE.goldBright}" fill-opacity="0.17"/>
      <line x1="${CX}" y1="${CY}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${PALETTE.gold}" stroke-width="0.8" stroke-opacity="0.76"/>
      <line x1="${CX}" y1="${CY}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="${PALETTE.cyan}" stroke-width="0.8" stroke-opacity="0.76"/>
      <path d="M${fmt(arc1.x)} ${fmt(arc1.y)} A5.4 5.4 0 0 1 ${fmt(arc2.x)} ${fmt(arc2.y)}" fill="none" stroke="${PALETTE.goldBright}" stroke-width="0.85"/>
      <line x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="url(#${gradId})" stroke-width="1.35" stroke-linecap="round"/>
      <circle cx="${fmt(p1.x)}" cy="${fmt(p1.y)}" r="2.25" fill="${PALETTE.goldBright}"/>
      <circle class="agi-badge-wave" cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="2.8" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.7" stroke-opacity="0"/>
      <circle cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="2.25" fill="${PALETTE.cyan}"/>
    `;
  } else if (meta.key === "Square") {
    // 90° right-angle quadrant with engraved right-angle corner bracket inside circle
    rimColor = PALETTE.cinnabar;
    gradEnd = PALETTE.cinnabar;
    const p1 = { x: CX, y: CY - R };
    const p2 = { x: CX + R, y: CY };
    gradCoords = { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    inner = `
      <path class="agi-badge-pulse" d="M${CX} ${CY} L${fmt(p1.x)} ${fmt(p1.y)} A${R} ${R} 0 0 1 ${fmt(p2.x)} ${fmt(p2.y)} Z" fill="${PALETTE.cinnabar}" fill-opacity="0.18"/>
      <line x1="${CX}" y1="${CY}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${PALETTE.gold}" stroke-width="0.85"/>
      <line x1="${CX}" y1="${CY}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="${PALETTE.cinnabar}" stroke-width="0.85"/>
      <!-- Right-angle corner square marker -->
      <polyline points="${CX},${CY - 4.4} ${CX + 4.4},${CY - 4.4} ${CX + 4.4},${CY}" fill="none" stroke="${PALETTE.cinnabarLight}" stroke-width="0.9"/>
      <line x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="url(#${gradId})" stroke-width="1.35" stroke-linecap="round"/>
      <circle cx="${fmt(p1.x)}" cy="${fmt(p1.y)}" r="2.2" fill="${PALETTE.goldBright}"/>
      <circle class="agi-badge-wave" cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="2.8" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.7" stroke-opacity="0"/>
      <circle cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="2.2" fill="${PALETTE.cyan}"/>
    `;
  } else if (meta.key === "Trine") {
    // 120° inscribed equilateral triangle inside circle + active golden 120° pair
    const v1 = polar(CX, CY, R, (-90 * Math.PI) / 180);
    const v2 = polar(CX, CY, R, (30 * Math.PI) / 180);
    const v3 = polar(CX, CY, R, (150 * Math.PI) / 180);
    gradCoords = { x1: v1.x, y1: v1.y, x2: v2.x, y2: v2.y };
    inner = `
      <polygon class="agi-badge-pulse" points="${fmt(v1.x)},${fmt(v1.y)} ${fmt(v2.x)},${fmt(v2.y)} ${fmt(v3.x)},${fmt(v3.y)}"
               fill="${PALETTE.goldBright}" fill-opacity="0.13" stroke="${PALETTE.gold}" stroke-width="1.05" stroke-linejoin="round"/>
      <line x1="${fmt(v1.x)}" y1="${fmt(v1.y)}" x2="${fmt(v2.x)}" y2="${fmt(v2.y)}" stroke="url(#${gradId})" stroke-width="1.45" stroke-linecap="round"/>
      <circle cx="${fmt(v1.x)}" cy="${fmt(v1.y)}" r="2.2" fill="${PALETTE.goldBright}"/>
      <circle class="agi-badge-wave" cx="${fmt(v2.x)}" cy="${fmt(v2.y)}" r="2.8" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.7" stroke-opacity="0"/>
      <circle cx="${fmt(v2.x)}" cy="${fmt(v2.y)}" r="2.2" fill="${PALETTE.cyan}"/>
      <circle cx="${fmt(v3.x)}" cy="${fmt(v3.y)}" r="1.45" fill="${PALETTE.gold}" opacity="0.72"/>
    `;
  } else if (meta.key === "Opposition") {
    // 180° diameter chord with opposing dual nodes
    rimColor = PALETTE.cinnabar;
    gradStart = PALETTE.goldBright;
    gradEnd = PALETTE.cyan;
    const p1 = { x: CX - R, y: CY };
    const p2 = { x: CX + R, y: CY };
    gradCoords = { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    inner = `
      <line class="agi-badge-pulse" x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="${PALETTE.cinnabar}" stroke-width="2.4" stroke-opacity="0.34"/>
      <line x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="url(#${gradId})" stroke-width="1.4"/>
      <circle cx="${CX}" cy="${CY}" r="1.4" fill="${PALETTE.cinnabar}"/>
      <circle cx="${fmt(p1.x)}" cy="${fmt(p1.y)}" r="2.45" fill="${PALETTE.goldBright}" stroke="${PALETTE.void}" stroke-width="0.6"/>
      <circle class="agi-badge-wave" cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="3.0" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.7" stroke-opacity="0"/>
      <circle cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="2.45" fill="${PALETTE.cyan}" stroke="${PALETTE.void}" stroke-width="0.6"/>
    `;
  } else if (meta.key === "Retrograde") {
    // Retrograde S-loop icon (exclusively for Retrograde — NEVER a fallback for minor aspects!)
    rimColor = PALETTE.cinnabar;
    gradStart = PALETTE.amber;
    gradEnd = PALETTE.cinnabar;
    gradCoords = { x1: 8, y1: 18, x2: 28, y2: 18 };
    inner = `
      <path class="agi-badge-rx-path" d="M7.8 22.8 C12.5 22.8 19.6 22.0 23.6 18.2 C25.2 16.6 23.4 13.8 18.8 14.2 C14.6 14.6 11.4 16.4 12.6 19.0 C13.8 21.2 19.8 19.4 27.6 14.2"
            fill="none" stroke="url(#${gradId})" stroke-width="1.5" stroke-linecap="round"/>
      <!-- Backward loop arrow -->
      <polyline points="19.6,12.2 16.8,14.5 20.1,16.2" fill="none" stroke="${PALETTE.cinnabarLight}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Forward resume arrow -->
      <polyline points="24.6,13.6 28.0,13.9 26.5,17.0" fill="none" stroke="${PALETTE.goldBright}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="23.6" cy="18.2" r="1.35" fill="${PALETTE.cinnabarLight}"/>
      <circle cx="12.6" cy="19.0" r="1.35" fill="${PALETTE.goldBright}"/>
      <circle class="agi-badge-rx-dot" cx="18.8" cy="14.2" r="2.0" fill="${PALETTE.cinnabarLight}" stroke="${PALETTE.strokeWhite}" stroke-width="0.45" opacity="0"/>
    `;
  } else {
    // Clean engraved geometric angle-arc icon for minor & custom aspects (30°, 45°, 72°, 135°, 150°, etc.)
    const deg = clamp(toFiniteNumberOrNull(meta.nominalDeg) ?? 45, 10, 175);
    const isMinorTension = meta.tone === "tension";
    rimColor = isMinorTension ? PALETTE.cinnabar : PALETTE.gold;
    gradStart = PALETTE.goldBright;
    gradEnd = isMinorTension ? PALETTE.cinnabar : PALETTE.cyan;
    const a1 = (-90 * Math.PI) / 180;
    const a2 = ((-90 + deg) * Math.PI) / 180;
    const p1 = polar(CX, CY, R, a1);
    const p2 = polar(CX, CY, R, a2);
    const arcR = 5.4;
    const arc1 = polar(CX, CY, arcR, a1);
    const arc2 = polar(CX, CY, arcR, a2);
    const largeArc = deg > 180 ? 1 : 0;
    const fillCol = isMinorTension ? PALETTE.cinnabar : PALETTE.goldBright;
    gradCoords = { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    inner = `
      <path class="agi-badge-pulse agi-badge-minor-sector" d="M${CX} ${CY} L${fmt(p1.x)} ${fmt(p1.y)} A${R} ${R} 0 ${largeArc} 1 ${fmt(p2.x)} ${fmt(p2.y)} Z" fill="${fillCol}" fill-opacity="0.16"/>
      <line x1="${CX}" y1="${CY}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${PALETTE.gold}" stroke-width="0.82" stroke-opacity="0.82"/>
      <line x1="${CX}" y1="${CY}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="${isMinorTension ? PALETTE.cinnabar : PALETTE.cyan}" stroke-width="0.85" stroke-opacity="0.86"/>
      <path class="agi-badge-minor-arc" d="M${fmt(arc1.x)} ${fmt(arc1.y)} A${arcR} ${arcR} 0 ${largeArc} 1 ${fmt(arc2.x)} ${fmt(arc2.y)}" fill="none" stroke="${fillCol}" stroke-width="0.95"/>
      <line x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="url(#${gradId})" stroke-width="1.15" stroke-dasharray="1.8 1.4" stroke-linecap="round"/>
      <circle cx="${fmt(p1.x)}" cy="${fmt(p1.y)}" r="2.1" fill="${PALETTE.goldBright}"/>
      <circle class="agi-badge-wave" cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="2.7" fill="none" stroke="${PALETTE.cyan}" stroke-width="0.7" stroke-opacity="0"/>
      <circle cx="${fmt(p2.x)}" cy="${fmt(p2.y)}" r="2.1" fill="${PALETTE.cyan}"/>
    `;
  }

  const cls = joinClasses("agi-svg", "agi-aspect-badge", `agi-aspect-badge--${meta.key.toLowerCase()}`, className);

  return `<svg class="${escAttr(cls)}" viewBox="0 0 36 36" width="${size}" height="${size}" role="img" aria-label="${escAttr(meta.key)} geometry emblem" focusable="false" data-agi-badge-key="${escAttr(meta.key)}">
  <defs>
    <radialGradient id="${bgId}" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="16">
      <stop offset="0%" stop-color="${PALETTE.dialInner}"/>
      <stop offset="100%" stop-color="${PALETTE.void}"/>
    </radialGradient>
    <linearGradient id="${gradId}" gradientUnits="userSpaceOnUse" x1="${fmt(gradCoords.x1)}" y1="${fmt(gradCoords.y1)}" x2="${fmt(gradCoords.x2)}" y2="${fmt(gradCoords.y2)}">
      <stop offset="0%" stop-color="${gradStart}"/>
      <stop offset="100%" stop-color="${gradEnd}"/>
    </linearGradient>
  </defs>
  <circle class="agi-badge-rim" cx="${CX}" cy="${CY}" r="16.2" fill="${transparent ? "none" : `url(#${bgId})`}" stroke="${rimColor}" stroke-width="${transparent ? "1.25" : "0.95"}" stroke-opacity="0.88"/>
  <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${PALETTE.gold}" stroke-width="0.55" stroke-opacity="0.38"/>
  ${inner}
</svg>`;
}

// ---------------------------------------------------------------------------
// 4. Zero-Allocation 60fps Greater-Map Sync Updaters
//    Drives `.agi-aspect-wheel`, `.agi-retrograde-diagram`, and active
//    `.agi-aspect-badge` SVGs in exact lockstep with `sky-demo-layer.js`.
// ---------------------------------------------------------------------------
const _svgNodeCache = new WeakMap();

function getCachedNodes(svgEl, selectors) {
  let cached = _svgNodeCache.get(svgEl);
  if (cached) return cached;
  cached = {};
  for (const [key, sel] of Object.entries(selectors)) {
    cached[key] = svgEl.querySelector(sel);
  }
  _svgNodeCache.set(svgEl, cached);
  return cached;
}

function setAttrs(el, attrs) {
  if (!el) return;
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
}

function resolveRetrogradeSyncParams(syncCtx = {}) {
  const demo = syncCtx.demoState || null;
  const isLiveRxDemo = Boolean(demo?.active && demo.mode === "retrograde");
  if (isLiveRxDemo) {
    const tSec = toFiniteNumberOrNull(demo.elapsedSec) ?? 0;
    const rxU = toFiniteNumberOrNull(demo.rxU) ?? 0.30;
    const dirU = toFiniteNumberOrNull(demo.dirU) ?? 0.70;
    const period = toFiniteNumberOrNull(demo.retroPeriod) ?? RETRO_PERIOD_SEC;
    const progress = toFiniteNumberOrNull(demo.progress)
      ?? computeRetrogradeCycleAt(tSec, rxU, dirU, period).progress;
    const rawU = toFiniteNumberOrNull(demo.rawU) ?? ((tSec % period) / period);
    const phase = demo.phase || computeRetrogradeCycleAt(tSec, rxU, dirU, period).phase;
    return { tSec, progress, rawU, rxU, dirU, phase, paused: Boolean(demo.paused), lockedToDemo: true };
  }
  // Fallback when Greater Map isn't currently running a retrograde demo:
  // still run at the exact same Greater Map RETRO_PERIOD_SEC = 9.0s rate!
  const demoElapsed = demo?.active ? toFiniteNumberOrNull(demo?.elapsedSec) : null;
  const fallbackT = demoElapsed !== null ? demoElapsed : (toFiniteNumberOrNull(syncCtx.nowSec) ?? 0);
  const cyc = computeRetrogradeCycleAt(fallbackT, 0.30, 0.70, RETRO_PERIOD_SEC);
  return {
    tSec: fallbackT,
    progress: cyc.progress,
    rawU: cyc.rawU,
    rxU: cyc.rxU,
    dirU: cyc.dirU,
    phase: cyc.phase,
    paused: Boolean(demo?.active && demo?.paused),
    lockedToDemo: false,
  };
}

function updateCalloutLeader(groupEl, leaderEl, rimDotEl, lonDeg, effAnchorLon, cx = 130, cy = 130) {
  if (!groupEl || (!leaderEl && !rimDotEl)) return;
  const rimPt = lonToPoint(cx, cy, 99.2, lonDeg, effAnchorLon);
  if (rimDotEl) {
    setAttrs(rimDotEl, { cx: fmt(rimPt.x), cy: fmt(rimPt.y) });
  }
  if (!leaderEl || typeof groupEl.getAttribute !== "function") return;
  const band = groupEl.getAttribute("data-agi-band") || "top";
  const bx = toFiniteNumberOrNull(groupEl.getAttribute("data-agi-box-x"));
  const by = toFiniteNumberOrNull(groupEl.getAttribute("data-agi-box-y"));
  const bw = toFiniteNumberOrNull(groupEl.getAttribute("data-agi-box-w"));
  const bh = toFiniteNumberOrNull(groupEl.getAttribute("data-agi-box-h"));
  if (bx === null || by === null || bw === null || bh === null) return;
  const pillEdgeY = band === "top" ? by + bh : by;
  const kneeY = band === "top" ? by + bh + 5.5 : by - 5.5;
  const anchorX = clamp(rimPt.x, bx + 12, bx + bw - 12);
  const sameHemi = (band === "top" && rimPt.y <= cy) || (band === "bottom" && rimPt.y > cy);
  const d = sameHemi
    ? `M${fmt(rimPt.x)} ${fmt(rimPt.y)} L${fmt(rimPt.x)} ${fmt(kneeY)} L${fmt(anchorX)} ${fmt(pillEdgeY)}`
    : `M${fmt(rimPt.x)} ${fmt(rimPt.y)} L${fmt(anchorX)} ${fmt(pillEdgeY)}`;
  leaderEl.setAttribute("d", d);
}

/**
 * Sync a live `.agi-aspect-wheel` SVG to the Greater Map's exact demo clock,
 * real-time observer Ascendant rotation speed, live Planet A & Planet B longitudes,
 * sweep progress, and retrograde cycle.
 */
export function syncAspectGeometryWheel(containerEl, syncCtx = {}) {
  if (!containerEl) return;
  let svgEl = containerEl;
  if (typeof svgEl.getAttribute !== "function" || !svgEl.getAttribute("data-agi-mode")) {
    const nested = typeof svgEl.querySelector === "function" ? svgEl.querySelector("svg.agi-aspect-wheel") : null;
    if (!nested) return;
    svgEl = nested;
  }
  const mode = svgEl.getAttribute("data-agi-mode") || "";
  if (mode !== "aspect" && mode !== "single") return;

  const nodes = getCachedNodes(svgEl, {
    wheelRotatable: ".agi-wheel-rotatable",
    singleRotatable: ".agi-single-rotatable",
    sector: ".agi-anim-sector",
    eclArc: ".agi-anim-ecliptic-arc",
    arcGauge: ".agi-anim-arc-gauge",
    legNatal: ".agi-anim-leg-natal",
    legTransit: ".agi-anim-leg-transit",
    chordGlow: ".agi-anim-chord-glow",
    chord: ".agi-anim-chord",
    conjRing: ".agi-anim-conj-ring",
    conjWave: ".agi-anim-conj-wave",
    natalTick: ".agi-anim-natal-tick",
    transitTick: ".agi-anim-transit-tick",
    natalWave: ".agi-anim-natal-wave",
    natalRing: ".agi-anim-natal-ring",
    natalHalo: ".agi-anim-natal-halo",
    natalShell: ".agi-anim-natal-shell",
    natalCore: ".agi-anim-natal-core",
    transitWave: ".agi-anim-transit-wave",
    transitRing: ".agi-anim-transit-ring",
    transitHalo: ".agi-anim-transit-halo",
    transitShell: ".agi-anim-transit-shell",
    transitCore: ".agi-anim-transit-core",
    singleSweep: ".agi-anim-single-sweep",
    singleSignBand: ".agi-anim-sign-band",
    singleDeg: ".agi-anim-single-deg",
    rxWedgeGroup: ".agi-retro-wedge-arc",
    rxWedgeFwdIn: ".agi-rx-wedge-fwd-in",
    rxWedgeFwdOut: ".agi-rx-wedge-fwd-out",
    rxWedgeBackGlow: ".agi-rx-wedge-back-glow",
    rxWedgeBack: ".agi-rx-wedge-back",
    rxWedgeChevron: ".agi-rx-wedge-chevron",
    rxArc: ".agi-anim-rx-arc",
    rxTip: ".agi-anim-rx-tip",
    rxBeadHalo: ".agi-anim-rx-bead-halo",
    rxBead: ".agi-anim-rx-bead",
    rxGroupTransit: ".agi-retro-arc--transit",
    rxTransitArc: ".agi-retro-arc--transit .agi-anim-rx-arc",
    rxTransitTip: ".agi-retro-arc--transit .agi-anim-rx-tip",
    rxTransitBeadHalo: ".agi-retro-arc--transit .agi-anim-rx-bead-halo",
    rxTransitBead: ".agi-retro-arc--transit .agi-anim-rx-bead",
    rxGroupNatal: ".agi-retro-arc--natal",
    rxNatalArc: ".agi-retro-arc--natal .agi-anim-rx-arc",
    rxNatalTip: ".agi-retro-arc--natal .agi-anim-rx-tip",
    rxNatalBeadHalo: ".agi-retro-arc--natal .agi-anim-rx-bead-halo",
    rxNatalBead: ".agi-retro-arc--natal .agi-anim-rx-bead",
    peakGhost: ".agi-peak-ghost",
    peakGhostArc: ".agi-peak-ghost path",
    peakGhostTick: ".agi-peak-ghost line",
    peakGhostDiamond: ".agi-peak-ghost polygon",
    stationRx: ".agi-anim-station-rx",
    stationDir: ".agi-anim-station-dir",
    badgeRing: ".agi-anim-badge-ring",
    badgeOuter: ".agi-anim-badge-outer",
    badgeSub: ".agi-anim-badge-sub",
    angleText: ".agi-anim-angle-text",
    orbText: ".agi-anim-orb-text",
    chordGrad: ".agi-anim-chord-grad",
    cyanHaloGrad: ".agi-anim-cyan-halo-grad",
    goldHaloGrad: ".agi-anim-gold-halo-grad",
    rxHaloGrad: ".agi-anim-rx-halo-grad",
    calloutTransit: ".agi-callout--transit",
    calloutTransitLeader: ".agi-callout--transit .agi-callout-leader",
    calloutTransitRimDot: ".agi-callout--transit .agi-callout-rim-dot",
    calloutTransitLabel: ".agi-callout--transit .agi-callout-label",
    calloutTransitRx: ".agi-callout--transit .agi-callout-rx",
    calloutTransitPillBg: ".agi-callout--transit .agi-callout-pill-bg",
    calloutNatal: ".agi-callout--natal",
    calloutNatalLeader: ".agi-callout--natal .agi-callout-leader",
    calloutNatalRimDot: ".agi-callout--natal .agi-callout-rim-dot",
    calloutNatalLabel: ".agi-callout--natal .agi-callout-label",
    calloutNatalRx: ".agi-callout--natal .agi-callout-rx",
    calloutNatalPillBg: ".agi-callout--natal .agi-callout-pill-bg",
  });

  const CX = 130;
  const CY = 130;
  const R_RIM_IN = 91.5;
  const R_ZOD_IN = 77.5;
  const R_TICK_IN = 74.2;
  const R_TRANSIT = 68.5;
  const R_NATAL = 59.5;
  const R_CHORD = 59.5;

  const anchorLonRaw = toFiniteNumberOrNull(svgEl.getAttribute("data-agi-anchor-lon"));
  const baseTransitLon = toFiniteNumberOrNull(svgEl.getAttribute("data-agi-transit-lon"));
  const baseNatalLon = toFiniteNumberOrNull(svgEl.getAttribute("data-agi-natal-lon"));
  const aspectKey = svgEl.getAttribute("data-agi-aspect-key") || "";
  const isRx = svgEl.getAttribute("data-agi-is-rx") === "1";
  const transitBody = svgEl.getAttribute("data-agi-transit-body") || "";
  const natalBody = svgEl.getAttribute("data-agi-natal-body") || "";
  const natalIsLive = svgEl.getAttribute("data-agi-natal-is-live") === "1";
  const singleRole = svgEl.getAttribute("data-agi-single-role") || "";
  const isSingleNatal = mode === "single" && (singleRole === "natal" || (!transitBody && Boolean(natalBody)));
  const signStartRaw = toFiniteNumberOrNull(svgEl.getAttribute("data-agi-sign-start"));
  const baseAnchorLon = anchorLonRaw ?? (baseNatalLon ?? 0);
  const signStart = signStartRaw;

  const demo = syncCtx.demoState || null;
  const nowSec = toFiniteNumberOrNull(syncCtx.nowSec) ?? 0;
  const anchorLockedAttr = svgEl.dataset?.anchorLocked || svgEl.dataset?.agiAnchorLocked || svgEl.getAttribute("data-agi-anchor-locked") || "";
  const isAnchorLockedNatal = anchorLockedAttr === "natal" || syncCtx.mode === "natal-transit" || mode === "natal" || isSingleNatal;
  const isNoonChart = svgEl.getAttribute("data-agi-time-unknown") === "1" || svgEl.dataset?.agiTimeUnknown === "1";
  const isLiveMode = syncCtx.liveTransitSync !== false && syncCtx.mode !== "birth";
  const shouldRotateAnchor = isLiveMode && !isAnchorLockedNatal && !isNoonChart;
  const shouldSyncLivePlanets = isLiveMode;

  // Real-time map-speed rotation: compute live observer Ascendant from LST + observer latitude
  // so live sky zodiac wheels turn at the exact same angular velocity as the main sky disc,
  // while Noon Charts stay anchored at 0° ♈ and locked natal-transit wheels stay anchored on Natal Ascendant!
  let effAnchorLon = baseAnchorLon;
  if (shouldRotateAnchor && syncCtx.skyState?.timeState) {
    const lstDeg = toFiniteNumberOrNull(syncCtx.skyState.timeState.lstDeg);
    const latDeg = toFiniteNumberOrNull(
      syncCtx.skyState.timeState.latDeg ?? syncCtx.skyState.latDeg ?? syncCtx.latDeg
    );
    if (lstDeg !== null && latDeg !== null) {
      const oblDeg = toFiniteNumberOrNull(syncCtx.skyState.timeState.obliquityDeg) ?? 23.4393;
      const ascResult = computeAscendantAndMc(lstDeg, latDeg, oblDeg);
      const liveAsc = toFiniteNumberOrNull(ascResult?.ascendantLonDeg ?? ascResult?.ascLonDeg);
      if (liveAsc !== null) {
        effAnchorLon = mod360(liveAsc);
      }
    }
  }

  // Rotate zodiac sectors, ticks, glyphs, and background natal dots cleanly around (CX, CY)
  // Sign check: screenDeg = 180 - (lon - anchorLon) => increasing anchorLon adds +deltaDeg (CW in SVG +Y down),
  // placing lon = effAnchorLon cleanly at 9 o'clock (180° ASC).
  if (nodes.wheelRotatable) {
    const rotBase = toFiniteNumberOrNull(nodes.wheelRotatable.getAttribute?.("data-agi-base-anchor")) ?? baseAnchorLon;
    const deltaDeg = shortestSignedDeltaDeg(rotBase, effAnchorLon);
    nodes.wheelRotatable.setAttribute("transform", `rotate(${deltaDeg.toFixed(3)} ${CX} ${CY})`);
    if (!nodes._uprightGlyphs) {
      nodes._uprightGlyphs = typeof nodes.wheelRotatable.querySelectorAll === "function"
        ? Array.from(nodes.wheelRotatable.querySelectorAll(".agi-glyph-upright"))
        : [];
    }
    const counterDeg = Math.abs(deltaDeg) < 1e-6 ? 0 : -deltaDeg;
    const counterStr = counterDeg.toFixed(3);
    for (let i = 0; i < nodes._uprightGlyphs.length; i += 1) {
      const gEl = nodes._uprightGlyphs[i];
      const gx = gEl.getAttribute?.("data-cx");
      const gy = gEl.getAttribute?.("data-cy");
      if (gx != null && gy != null) {
        gEl.setAttribute("transform", `rotate(${counterStr} ${gx} ${gy})`);
      }
    }
  }
  if (nodes.singleRotatable) {
    const rotBase = toFiniteNumberOrNull(nodes.singleRotatable.getAttribute?.("data-agi-base-anchor")) ?? baseAnchorLon;
    const deltaDeg = shortestSignedDeltaDeg(rotBase, effAnchorLon);
    nodes.singleRotatable.setAttribute("transform", `rotate(${deltaDeg.toFixed(3)} ${CX} ${CY})`);
  }

  // Live planet, Pluto/Lunar-Node fallback, and chart-angle longitude sync for Planet A & live Planet B!
  let tLon = baseTransitLon;
  let nLon = baseNatalLon;
  let hasLiveTransitPlanet = false;
  let hasLiveNatalPlanet = false;
  const isLuminaryKey = (rawName) => {
    const nk = normalizeKey(rawName);
    return nk === "sun" || nk === "moon";
  };
  let liveTransitIsRx = isRx && !isLuminaryKey(transitBody);
  const natalIsRxAttr = svgEl.getAttribute("data-agi-natal-is-rx");
  const baseNatalIsRx = natalIsRxAttr !== null
    ? natalIsRxAttr === "1"
    : Boolean(
        nodes.rxGroupNatal &&
        nodes.rxGroupNatal.getAttribute?.("visibility") !== "hidden" &&
        nodes.rxGroupNatal.getAttribute?.("display") !== "none"
      );
  let liveNatalIsRx = baseNatalIsRx && !isLuminaryKey(natalBody);

  const syncCalloutRx = (rxEl, pillBgEl, labelEl, active) => {
    if (!rxEl) return;
    const nextTxt = active ? " Rx" : "";
    if (rxEl.textContent !== nextTxt) rxEl.textContent = nextTxt;
    rxEl.setAttribute("display", active ? "" : "none");
    if (pillBgEl && labelEl) {
      const baseLen = String(labelEl.textContent || "").length + (active ? 3 : 0);
      const rawW = clamp(Math.round(baseLen * 5.15 + 22), 74, 122);
      const boxX = toFiniteNumberOrNull(pillBgEl.getAttribute?.("x"));
      const nextW = boxX !== null ? Math.min(rawW, Math.max(60, 256 - boxX)) : rawW;
      pillBgEl.setAttribute("width", fmt(nextW));
    }
  };

  const resolveLiveAngleLon = (bodyName, skyState) => {
    const nk = normalizeKey(bodyName);
    if (!nk) return null;
    const isAsc = nk === "ascendant" || nk === "rising" || nk === "asc";
    const isDsc = nk === "descendant" || nk === "dsc";
    const isMc = nk === "midheaven" || nk === "mediumcoeli" || nk === "mc";
    const isIc = nk === "imumcoeli" || nk === "ic";
    if (!isAsc && !isDsc && !isMc && !isIc) return null;
    const lstDeg = toFiniteNumberOrNull(skyState?.timeState?.lstDeg);
    const latDeg = toFiniteNumberOrNull(skyState?.latDeg ?? skyState?.timeState?.latDeg);
    const jdTt = toFiniteNumberOrNull(skyState?.timeState?.jdTt);
    const oblDeg =
      toFiniteNumberOrNull(skyState?.timeState?.obliquityDeg) ??
      trueObliquityDeg(jdTt ?? 2451545.0);
    if (lstDeg === null || latDeg === null) return null;
    const angles = getMemoizedAscendantAndMc(lstDeg, latDeg, oblDeg);
    if (!angles) return null;
    if (isAsc) return toFiniteNumberOrNull(angles.ascendantLonDeg);
    if (isDsc) return toFiniteNumberOrNull(angles.descendantLonDeg);
    if (isMc) return toFiniteNumberOrNull(angles.mcLonDeg);
    if (isIc) return toFiniteNumberOrNull(angles.icLonDeg);
    return null;
  };

  const resolveLiveBodyFromSky = (bodyName, skyState) => {
    if (!bodyName || !skyState) return null;
    const nk = normalizeKey(bodyName);
    if (!nk) return null;
    const skyPlanets = Array.isArray(skyState.planets) ? skyState.planets : [];
    const found = skyPlanets.find(
      (b) => normalizeKey(b?.name) === nk && toFiniteNumberOrNull(b?.eclLonDeg) !== null
    );
    if (found) {
      return {
        eclLonDeg: toFiniteNumberOrNull(found.eclLonDeg),
        isRetrograde: typeof found.isRetrograde === "boolean" ? found.isRetrograde : null,
      };
    }
    // Defense-in-depth Pluto fallback if caller passed subset skyState without Pluto (strict Law 2: never coerce latDeg to 0)
    if (nk === "pluto") {
      const ts = skyState.timeState;
      const jdTt = toFiniteNumberOrNull(ts?.jdTt);
      const latDeg = toFiniteNumberOrNull(skyState.latDeg ?? ts?.latDeg);
      if (ts && jdTt !== null) {
        if (latDeg !== null && toFiniteNumberOrNull(ts.lstDeg) !== null) {
          const pl = computePluto(ts, latDeg);
          const pLon = toFiniteNumberOrNull(pl?.eclLonDeg);
          if (pLon !== null) {
            return {
              eclLonDeg: pLon,
              isRetrograde: typeof pl.isRetrograde === "boolean" ? pl.isRetrograde : null,
            };
          }
        } else {
          const pLon = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Pluto", jdTt));
          if (pLon !== null) {
            const rx = computePlanetRetrogradeState("Pluto", jdTt);
            return {
              eclLonDeg: pLon,
              isRetrograde: typeof rx?.isRetrograde === "boolean" ? rx.isRetrograde : null,
            };
          }
        }
      }
    }
    // Defense-in-depth Lunar Nodes fallback (memoized by quantized jdTt; True Node default, Mean Node if explicitly named)
    if (nk === "northnode" || nk === "truenode" || nk === "meannode" || nk === "meannorthnode" || nk === "southnode") {
      const jdTt = toFiniteNumberOrNull(skyState.timeState?.jdTt);
      if (jdTt !== null) {
        const ln = getMemoizedLunarNodesWithRx(jdTt);
        if (ln) {
          const isMean = nk === "meannode" || nk === "meannorthnode";
          const nodeLon = nk === "southnode"
            ? ln.trueSouthLonDeg
            : (isMean ? ln.meanNorthLonDeg : ln.trueNorthLonDeg);
          if (nodeLon !== null) {
            return {
              eclLonDeg: nodeLon,
              isRetrograde: isMean ? ln.meanIsRetrograde : ln.trueIsRetrograde,
            };
          }
        }
      }
    }
    const angleLon = resolveLiveAngleLon(bodyName, skyState);
    if (angleLon !== null) {
      return { eclLonDeg: angleLon, isRetrograde: false };
    }
    return null;
  };

  if (shouldSyncLivePlanets && syncCtx.skyState) {
    if (transitBody) {
      const liveRes = resolveLiveBodyFromSky(transitBody, syncCtx.skyState);
      if (liveRes && liveRes.eclLonDeg !== null) {
        tLon = mod360(liveRes.eclLonDeg);
        hasLiveTransitPlanet = true;
      }
      if (liveRes && typeof liveRes.isRetrograde === "boolean") {
        liveTransitIsRx = Boolean(liveRes.isRetrograde) && !isLuminaryKey(transitBody);
      }
    }
    if (natalIsLive && natalBody) {
      const liveResB = resolveLiveBodyFromSky(natalBody, syncCtx.skyState);
      if (liveResB && liveResB.eclLonDeg !== null) {
        nLon = mod360(liveResB.eclLonDeg);
        hasLiveNatalPlanet = true;
      }
      if (liveResB && typeof liveResB.isRetrograde === "boolean") {
        liveNatalIsRx = Boolean(liveResB.isRetrograde) && !isLuminaryKey(natalBody);
      }
    }
  }

  if (mode === "aspect" && tLon !== null && nLon !== null) {
    const isLiveAspectDemo = Boolean(demo?.active && demo.mode === "aspect");
    const tSec = isLiveAspectDemo
      ? (toFiniteNumberOrNull(demo.elapsedSec) ?? nowSec)
      : (demo?.active ? (toFiniteNumberOrNull(demo.elapsedSec) ?? nowSec) : nowSec);
    const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.6);
    const breathR = Math.sin(tSec * 2.5);
    const wave = (tSec * 0.56) % 1.0;

    const isConjunction = aspectKey === "Conjunction" || shortestArcDeg(tLon, nLon) < 7;
    const isOpposition = aspectKey === "Opposition";
    const sweepDur = isConjunction ? 1.2 : 2.4;
    const sweepFrac = isLiveAspectDemo
      ? (toFiniteNumberOrNull(demo.sweepFrac) ?? easeOutCubic(tSec / sweepDur))
      : 1.0;

    const signedDelta = shortestSignedDeltaDeg(nLon, tLon);
    const absDelta = Math.abs(signedDelta);
    const curDelta = signedDelta * Math.max(0.02, sweepFrac);
    const curLon = mod360(nLon + curDelta);

    const nPt = lonToPoint(CX, CY, R_NATAL, nLon, effAnchorLon);
    const tPt = lonToPoint(CX, CY, R_TRANSIT, tLon, effAnchorLon);
    const curPt = lonToPoint(CX, CY, R_CHORD, curLon, effAnchorLon);
    const nRimIn = lonToPoint(CX, CY, R_TICK_IN, nLon, effAnchorLon);
    const nRimOut = lonToPoint(CX, CY, R_ZOD_IN, nLon, effAnchorLon);
    const nLegEnd = isConjunction ? nPt : lonToPoint(CX, CY, R_CHORD, nLon, effAnchorLon);

    // Subtle continuous rotation on inner center badge dashed ring
    if (nodes.badgeRing) {
      const degRot = (tSec * 9.0) % 360;
      nodes.badgeRing.setAttribute("transform", `rotate(${degRot.toFixed(2)} ${CX} ${CY})`);
      nodes.badgeRing.setAttribute("stroke-opacity", (0.42 + 0.28 * pulse).toFixed(3));
    }

    // Synchronized Natal / Planet-B Gold Spotlight Reticle + Rim Tick + Spoke + Halo
    setAttrs(nodes.natalTick, { x1: fmt(nRimIn.x), y1: fmt(nRimIn.y), x2: fmt(nRimOut.x), y2: fmt(nRimOut.y) });
    setAttrs(nodes.legNatal, { x1: CX, y1: CY, x2: fmt(nLegEnd.x), y2: fmt(nLegEnd.y) });
    setAttrs(nodes.natalWave, {
      cx: fmt(nPt.x),
      cy: fmt(nPt.y),
      r: fmt(5.4 + wave * 11.2),
      "stroke-opacity": ((1.0 - wave) * 0.64).toFixed(3),
    });
    setAttrs(nodes.natalRing, {
      cx: fmt(nPt.x),
      cy: fmt(nPt.y),
      r: fmt(7.4 + 1.05 * breathR),
      "stroke-opacity": (0.46 + 0.28 * pulse).toFixed(3),
    });
    setAttrs(nodes.natalHalo, { cx: fmt(nPt.x), cy: fmt(nPt.y) });
    setAttrs(nodes.goldHaloGrad, { cx: fmt(nPt.x), cy: fmt(nPt.y) });
    setAttrs(nodes.natalShell, { cx: fmt(nPt.x), cy: fmt(nPt.y) });
    setAttrs(nodes.natalCore, { cx: fmt(nPt.x), cy: fmt(nPt.y) });

    if (isConjunction) {
      const midLon = mod360(nLon + signedDelta * 0.5);
      const midPt = lonToPoint(CX, CY, (R_NATAL + R_TRANSIT) * 0.5, midLon, effAnchorLon);
      const legTip = lonToPoint(CX, CY, R_TRANSIT * Math.max(0.15, sweepFrac), tLon, effAnchorLon);
      const tRimIn = lonToPoint(CX, CY, R_TICK_IN, tLon, effAnchorLon);
      const tRimOut = lonToPoint(CX, CY, R_ZOD_IN, tLon, effAnchorLon);

      setAttrs(nodes.sector, {
        d: zodiacAnnulusPath(CX, CY, 0, R_TRANSIT, mod360(midLon - 7.5), 15, effAnchorLon),
        opacity: (0.68 + 0.24 * pulse).toFixed(3),
      });
      // Keep ecliptic arc & gauge live-updated (never frozen on a stale >7° Sextile/Square arc!)
      const conjCurSpan = Math.abs(curDelta);
      const conjCurStart = curDelta >= 0 ? nLon : curLon;
      if (conjCurSpan >= 0.4) {
        const showTightArc = aspectKey !== "Conjunction";
        setAttrs(nodes.eclArc, {
          d: zodiacArcPath(CX, CY, R_TRANSIT, conjCurStart, mod360(conjCurStart + conjCurSpan), effAnchorLon, true),
          display: showTightArc ? "" : "none",
          "stroke-opacity": (0.62 + 0.26 * pulse).toFixed(3),
        });
        setAttrs(nodes.arcGauge, {
          d: zodiacArcPath(CX, CY, 34, conjCurStart, mod360(conjCurStart + conjCurSpan), effAnchorLon, true),
          display: showTightArc ? "" : "none",
          "stroke-opacity": (0.66 + 0.24 * pulse).toFixed(3),
        });
      } else {
        setAttrs(nodes.eclArc, { d: "", display: "none" });
        setAttrs(nodes.arcGauge, { d: "", display: "none" });
      }
      setAttrs(nodes.legTransit, {
        x2: fmt(legTip.x),
        y2: fmt(legTip.y),
        "stroke-opacity": (0.62 + 0.28 * pulse).toFixed(3),
      });
      setAttrs(nodes.transitTick, { x1: fmt(tRimIn.x), y1: fmt(tRimIn.y), x2: fmt(tRimOut.x), y2: fmt(tRimOut.y) });
      setAttrs(nodes.chordGlow, { x1: fmt(nPt.x), y1: fmt(nPt.y), x2: fmt(tPt.x), y2: fmt(tPt.y), "stroke-opacity": (0.34 + 0.30 * pulse).toFixed(3) });
      setAttrs(nodes.chord, { x1: fmt(nPt.x), y1: fmt(nPt.y), x2: fmt(tPt.x), y2: fmt(tPt.y) });
      setAttrs(nodes.conjRing, {
        cx: fmt(midPt.x),
        cy: fmt(midPt.y),
        r: fmt(9.2 + 1.35 * breathR),
        display: "",
        "stroke-opacity": (0.62 + 0.30 * pulse).toFixed(3),
      });
      setAttrs(nodes.conjWave, {
        cx: fmt(midPt.x),
        cy: fmt(midPt.y),
        r: fmt(8.4 + wave * 12.6),
        display: "",
        "stroke-opacity": ((1.0 - wave) * 0.56).toFixed(3),
      });
      // Transit Cyan Spotlight Reticle
      const waveT = ((tSec + 0.45) * 0.56) % 1.0;
      setAttrs(nodes.transitWave, {
        cx: fmt(tPt.x),
        cy: fmt(tPt.y),
        r: fmt(5.6 + waveT * 11.4),
        "stroke-opacity": ((1.0 - waveT) * 0.66).toFixed(3),
      });
      setAttrs(nodes.transitRing, {
        cx: fmt(tPt.x),
        cy: fmt(tPt.y),
        r: fmt(7.8 + 1.1 * breathR),
        "stroke-opacity": (0.48 + 0.28 * pulse).toFixed(3),
      });
      setAttrs(nodes.transitHalo, { cx: fmt(tPt.x), cy: fmt(tPt.y) });
      setAttrs(nodes.cyanHaloGrad, { cx: fmt(tPt.x), cy: fmt(tPt.y) });
      setAttrs(nodes.transitShell, { cx: fmt(tPt.x), cy: fmt(tPt.y) });
      setAttrs(nodes.transitCore, { cx: fmt(tPt.x), cy: fmt(tPt.y) });
    } else {
      // Sweeping brass compass leg, sector wedge, arc gauge, ecliptic arc, and chord locked to Greater Map sweepFrac!
      const curSpan = Math.max(1.2, Math.abs(curDelta));
      const curStart = curDelta >= 0 ? nLon : curLon;
      setAttrs(nodes.sector, {
        d: zodiacAnnulusPath(CX, CY, 0, R_CHORD, curStart, curSpan, effAnchorLon),
        opacity: (0.64 + 0.22 * pulse).toFixed(3),
      });
      setAttrs(nodes.eclArc, {
        d: zodiacArcPath(CX, CY, R_TRANSIT, curStart, mod360(curStart + curSpan), effAnchorLon, true),
        display: "",
        "stroke-opacity": (0.62 + 0.26 * pulse).toFixed(3),
      });
      setAttrs(nodes.arcGauge, {
        d: zodiacArcPath(CX, CY, 34, curStart, mod360(curStart + curSpan), effAnchorLon, true),
        display: "",
        "stroke-opacity": (0.66 + 0.24 * pulse).toFixed(3),
      });
      setAttrs(nodes.conjRing, { display: "none", "stroke-opacity": "0" });
      setAttrs(nodes.conjWave, { display: "none", "stroke-opacity": "0" });
      setAttrs(nodes.legTransit, {
        x2: fmt(curPt.x),
        y2: fmt(curPt.y),
        "stroke-opacity": (0.68 + 0.24 * pulse).toFixed(3),
      });

      const chordGate = isOpposition ? 0.0 : 0.78;
      const chordFrac = isOpposition
        ? sweepFrac
        : clamp((sweepFrac - chordGate) / Math.max(0.05, 1.0 - chordGate), 0, 1);
      const cx2 = nPt.x + (tPt.x - nPt.x) * chordFrac;
      const cy2 = nPt.y + (tPt.y - nPt.y) * chordFrac;
      const chordOp = chordFrac > 0.01 ? (0.76 + 0.22 * pulse) * Math.min(1, chordFrac * 1.4) : 0;
      const gX2 = Math.hypot(cx2 - nPt.x, cy2 - nPt.y) < 1.0 ? nPt.x + 12 : cx2;
      setAttrs(nodes.chordGrad, { x1: fmt(nPt.x), y1: fmt(nPt.y), x2: fmt(gX2), y2: fmt(cy2) });
      setAttrs(nodes.chordGlow, { x1: fmt(nPt.x), y1: fmt(nPt.y), x2: fmt(cx2), y2: fmt(cy2), "stroke-opacity": (chordOp * 0.42).toFixed(3) });
      setAttrs(nodes.chord, { x1: fmt(nPt.x), y1: fmt(nPt.y), x2: fmt(cx2), y2: fmt(cy2), "stroke-opacity": chordOp.toFixed(3) });

      const tRimIn = lonToPoint(CX, CY, R_TICK_IN, tLon, effAnchorLon);
      const tRimOut = lonToPoint(CX, CY, R_ZOD_IN, tLon, effAnchorLon);
      setAttrs(nodes.transitTick, { x1: fmt(tRimIn.x), y1: fmt(tRimIn.y), x2: fmt(tRimOut.x), y2: fmt(tRimOut.y) });

      // Transit Cyan reticle ignites cleanly as sweeping compass reaches Planet B (0.84 / Opposition 0.92)
      const arriveGate = isOpposition ? 0.90 : 0.82;
      const arriveAlpha = clamp((sweepFrac - arriveGate) / Math.max(0.04, 1.0 - arriveGate), 0, 1);
      const nodeVis = Math.max(0.28, arriveAlpha);
      setAttrs(nodes.transitWave, {
        cx: fmt(tPt.x),
        cy: fmt(tPt.y),
        r: fmt(5.6 + wave * 11.4),
        "stroke-opacity": ((1.0 - wave) * 0.66 * arriveAlpha).toFixed(3),
      });
      setAttrs(nodes.transitRing, {
        cx: fmt(tPt.x),
        cy: fmt(tPt.y),
        r: fmt(7.8 + 1.1 * breathR),
        "stroke-opacity": ((0.48 + 0.28 * pulse) * arriveAlpha).toFixed(3),
      });
      setAttrs(nodes.transitHalo, { cx: fmt(tPt.x), cy: fmt(tPt.y), opacity: nodeVis.toFixed(3) });
      setAttrs(nodes.cyanHaloGrad, { cx: fmt(tPt.x), cy: fmt(tPt.y) });
      setAttrs(nodes.transitShell, { cx: fmt(tPt.x), cy: fmt(tPt.y), opacity: nodeVis.toFixed(3) });
      setAttrs(nodes.transitCore, { cx: fmt(tPt.x), cy: fmt(tPt.y), opacity: nodeVis.toFixed(3) });
    }

    // Update live exact separation angle text (e.g. 179.4°) & orb text whenever live bodies sync/move
    const transitMoved = baseTransitLon !== null && shortestArcDeg(tLon, baseTransitLon) > 0.05;
    const natalMoved = baseNatalLon !== null && shortestArcDeg(nLon, baseNatalLon) > 0.05;
    if (nodes.angleText && (hasLiveTransitPlanet || hasLiveNatalPlanet || transitMoved || natalMoved)) {
      const nextAngleStr = `${absDelta.toFixed(1)}\u00b0`;
      if (nodes.angleText.textContent !== nextAngleStr) {
        nodes.angleText.textContent = nextAngleStr;
      }
    }
    if (nodes.orbText && (hasLiveTransitPlanet || hasLiveNatalPlanet || transitMoved || natalMoved)) {
      const meta = classifyAspect(aspectKey, absDelta);
      if (meta.nominalDeg != null) {
        const liveOrb = Math.abs(absDelta - meta.nominalDeg);
        const nextOrbStr = `${liveOrb.toFixed(1)}\u00b0 orb`;
        if (nodes.orbText.textContent !== nextOrbStr) {
          nodes.orbText.textContent = nextOrbStr;
        }
      }
    }

    // Keep outer callout leaders connected to rotating rim dots & update zodiac degree/sign text live!
    updateCalloutLeader(nodes.calloutTransit, nodes.calloutTransitLeader, nodes.calloutTransitRimDot, tLon, effAnchorLon, CX, CY);
    updateCalloutLeader(nodes.calloutNatal, nodes.calloutNatalLeader, nodes.calloutNatalRimDot, nLon, effAnchorLon, CX, CY);
    if (nodes.calloutTransitLabel && hasLiveTransitPlanet && transitBody) {
      const tZodLive = zodiacFromLon(tLon);
      const nextTransitTxt = `${shortBodyName(transitBody, "Transit")} \u00b7 ${tZodLive.deg}\u00b0 ${tZodLive.abbr}`;
      if (nodes.calloutTransitLabel.textContent !== nextTransitTxt) {
        nodes.calloutTransitLabel.textContent = nextTransitTxt;
      }
    }
    syncCalloutRx(nodes.calloutTransitRx, nodes.calloutTransitPillBg, nodes.calloutTransitLabel, liveTransitIsRx);
    if (nodes.calloutNatalLabel && hasLiveNatalPlanet && natalBody) {
      const nZodLive = zodiacFromLon(nLon);
      const nextNatalTxt = `Live ${shortBodyName(natalBody, "Body")} \u00b7 ${nZodLive.deg}\u00b0 ${nZodLive.abbr}`;
      if (nodes.calloutNatalLabel.textContent !== nextNatalTxt) {
        nodes.calloutNatalLabel.textContent = nextNatalTxt;
      }
    }
    if (natalIsLive) {
      syncCalloutRx(nodes.calloutNatalRx, nodes.calloutNatalPillBg, nodes.calloutNatalLabel, liveNatalIsRx);
    }

    // Live-sync upcoming exact peak longitude ghost marker (.agi-peak-ghost) on every scrub/rotation tick
    if (nodes.peakGhost) {
      const peakLon = toFiniteNumberOrNull(nodes.peakGhost.getAttribute?.("data-peak-lon"));
      if (peakLon !== null && shortestArcDeg(tLon, peakLon) > 0.3) {
        const pLon = mod360(peakLon);
        const pPt = lonToPoint(CX, CY, R_TRANSIT, pLon, effAnchorLon);
        const pRimIn = lonToPoint(CX, CY, R_TICK_IN + 0.6, pLon, effAnchorLon);
        const pRimOut = lonToPoint(CX, CY, R_ZOD_IN, pLon, effAnchorLon);
        const peakDelta = shortestSignedDeltaDeg(tLon, pLon);
        const peakArc = zodiacArcPath(CX, CY, R_TRANSIT, tLon, pLon, effAnchorLon, peakDelta >= 0);
        nodes.peakGhost.setAttribute("visibility", "visible");
        nodes.peakGhost.setAttribute("opacity", "1");
        nodes.peakGhost.setAttribute("display", "");
        if (nodes.peakGhostArc) nodes.peakGhostArc.setAttribute("d", peakArc);
        if (nodes.peakGhostTick) {
          setAttrs(nodes.peakGhostTick, {
            x1: fmt(pRimIn.x),
            y1: fmt(pRimIn.y),
            x2: fmt(pRimOut.x),
            y2: fmt(pRimOut.y),
          });
        }
        if (nodes.peakGhostDiamond) {
          nodes.peakGhostDiamond.setAttribute(
            "points",
            `${fmt(pPt.x)},${fmt(pPt.y - 3.2)} ${fmt(pPt.x + 3.2)},${fmt(pPt.y)} ${fmt(pPt.x)},${fmt(pPt.y + 3.2)} ${fmt(pPt.x - 3.2)},${fmt(pPt.y)}`
          );
        }
      } else {
        nodes.peakGhost.setAttribute("visibility", "hidden");
        nodes.peakGhost.setAttribute("opacity", "0");
        nodes.peakGhost.setAttribute("display", "none");
      }
    }

    // Optional cinnabar retrograde curved back-arrows & gliding beads for BOTH transit & natal/planet-B arcs
    const syncRxArcGroup = (groupEl, arcEl, tipEl, beadEl, beadHaloEl, lon, radius, active) => {
      if (!groupEl && !arcEl && !tipEl && !beadEl) return;
      if (groupEl) {
        groupEl.setAttribute("visibility", active ? "visible" : "hidden");
        groupEl.setAttribute("opacity", active ? "1" : "0");
        groupEl.setAttribute("display", active ? "" : "none");
      }
      if (!active) return;
      if (arcEl || tipEl) {
        const rxEndLon = mod360(lon - 16);
        if (arcEl) {
          arcEl.setAttribute("d", zodiacArcPath(CX, CY, radius, mod360(lon - 4), rxEndLon, effAnchorLon, false));
        }
        if (tipEl) {
          const tip = lonToPoint(CX, CY, radius, rxEndLon, effAnchorLon);
          const prev = lonToPoint(CX, CY, radius, mod360(rxEndLon + 3.2), effAnchorLon);
          const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
          const w1 = { x: tip.x - 4.4 * Math.cos(ang - 0.52), y: tip.y - 4.4 * Math.sin(ang - 0.52) };
          const w2 = { x: tip.x - 4.4 * Math.cos(ang + 0.52), y: tip.y - 4.4 * Math.sin(ang + 0.52) };
          tipEl.setAttribute("points", `${fmt(w1.x)},${fmt(w1.y)} ${fmt(tip.x)},${fmt(tip.y)} ${fmt(w2.x)},${fmt(w2.y)}`);
        }
      }
      if (beadEl) {
        const rxSync = resolveRetrogradeSyncParams(syncCtx);
        const beadU = rxSync.progress;
        // Shuttle cleanly from lon-4° back to lon-16° during retrograde phase
        const arcFrac = beadU < rxSync.rxU
          ? 0.08
          : (beadU <= rxSync.dirU ? (beadU - rxSync.rxU) / Math.max(0.05, rxSync.dirU - rxSync.rxU) : 1.0 - (beadU - rxSync.dirU) / Math.max(0.05, 1.0 - rxSync.dirU) * 0.35);
        const bLon = mod360(lon - 4 - arcFrac * 12);
        const bPt = lonToPoint(CX, CY, radius, bLon, effAnchorLon);
        setAttrs(beadEl, { cx: fmt(bPt.x), cy: fmt(bPt.y) });
        setAttrs(beadHaloEl, { cx: fmt(bPt.x), cy: fmt(bPt.y), r: fmt(4.0 + 1.4 * Math.abs(breathR)) });
      }
    };

    const hasExplicitRxGroups = Boolean(nodes.rxGroupTransit || nodes.rxGroupNatal);
    if (hasExplicitRxGroups) {
      syncRxArcGroup(
        nodes.rxGroupTransit,
        nodes.rxTransitArc,
        nodes.rxTransitTip,
        nodes.rxTransitBead,
        nodes.rxTransitBeadHalo,
        tLon,
        R_TRANSIT,
        liveTransitIsRx
      );
      syncRxArcGroup(
        nodes.rxGroupNatal,
        nodes.rxNatalArc,
        nodes.rxNatalTip,
        nodes.rxNatalBead,
        nodes.rxNatalBeadHalo,
        nLon,
        R_NATAL,
        liveNatalIsRx
      );
    } else if (liveTransitIsRx) {
      syncRxArcGroup(null, nodes.rxArc, nodes.rxTip, nodes.rxBead, nodes.rxBeadHalo, tLon, R_TRANSIT, true);
    }
    return;
  }

  // Single-body mode (Retrograde-in-Sign OR Natal/Live Placement degree sweep!)
  const singleLon = isSingleNatal ? (baseNatalLon ?? baseTransitLon) : tLon;
  if (mode === "single" && singleLon !== null) {
    const singleIsRx = isSingleNatal ? baseNatalIsRx : liveTransitIsRx;
    const singleBaseColor = isSingleNatal ? PALETTE.goldBright : PALETTE.cyan;
    const tZodLive = zodiacFromLon(singleLon);
    const effSignStart = (!isSingleNatal && hasLiveTransitPlanet)
      ? tZodLive.index * 30
      : (signStart !== null ? signStart : tZodLive.index * 30);
    // Paths inside `.agi-single-rotatable` live in the `rotBase` frame so they rotate cleanly with the wheel
    const singleFrameAnchor = nodes.singleRotatable
      ? (toFiniteNumberOrNull(nodes.singleRotatable.getAttribute?.("data-agi-base-anchor")) ?? baseAnchorLon)
      : effAnchorLon;

    // Live-update 30° sign band, inner 30° wedge sector, center degree text, and callout pill across sign ingresses & stations!
    const wedgeAccentLive = singleIsRx ? PALETTE.cinnabar : PALETTE.goldBright;
    if (nodes.singleSignBand) {
      setAttrs(nodes.singleSignBand, {
        d: zodiacAnnulusPath(CX, CY, R_ZOD_IN, R_RIM_IN, effSignStart, 30, singleFrameAnchor),
        fill: wedgeAccentLive,
        stroke: wedgeAccentLive,
      });
    }
    if (nodes.sector) {
      nodes.sector.setAttribute("d", zodiacAnnulusPath(CX, CY, 25, R_ZOD_IN, effSignStart, 30, singleFrameAnchor));
    }
    if (nodes.singleDeg && !isSingleNatal && hasLiveTransitPlanet) {
      const nextDegStr = `${tZodLive.deg}\u00b0 ${tZodLive.abbr}`;
      if (nodes.singleDeg.textContent !== nextDegStr) {
        nodes.singleDeg.textContent = nextDegStr;
      }
    }
    if (isSingleNatal) {
      updateCalloutLeader(nodes.calloutNatal, nodes.calloutNatalLeader, nodes.calloutNatalRimDot, singleLon, effAnchorLon, CX, CY);
      syncCalloutRx(nodes.calloutNatalRx, nodes.calloutNatalPillBg, nodes.calloutNatalLabel, singleIsRx);
    } else {
      updateCalloutLeader(nodes.calloutTransit, nodes.calloutTransitLeader, nodes.calloutTransitRimDot, singleLon, effAnchorLon, CX, CY);
      if (nodes.calloutTransitLabel && hasLiveTransitPlanet && transitBody) {
        const nextTransitTxt = `${shortBodyName(transitBody, "Body")} \u00b7 ${tZodLive.deg}\u00b0 ${tZodLive.abbr}`;
        if (nodes.calloutTransitLabel.textContent !== nextTransitTxt) {
          nodes.calloutTransitLabel.textContent = nextTransitTxt;
        }
      }
      syncCalloutRx(nodes.calloutTransitRx, nodes.calloutTransitPillBg, nodes.calloutTransitLabel, singleIsRx);
    }

    if (singleIsRx) {
      const rx = resolveRetrogradeSyncParams(syncCtx);
      const tSec = rx.tSec;
      const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.6);
      const breathR = Math.sin(tSec * 2.5);
      const wave = (tSec * 0.56) % 1.0;
      const wrapFade = Math.min(smoothstepAsc(0.0, 0.06, rx.rawU), 1.0 - smoothstepAsc(0.94, 1.0, rx.rawU));
      const nodeOp = 0.55 + 0.45 * wrapFade;

      if (nodes.singleSweep) {
        setAttrs(nodes.singleSweep, { d: "", display: "none" });
      }
      if (nodes.rxWedgeGroup) {
        setAttrs(nodes.rxWedgeGroup, { visibility: "visible", opacity: "1", display: "" });
        const rxG = buildSingleRxWedgeGeom(singleLon, CX, CY, singleFrameAnchor);
        setAttrs(nodes.rxWedgeFwdIn, { d: rxG.fwdInD });
        setAttrs(nodes.rxWedgeFwdOut, { d: rxG.fwdOutD });
        setAttrs(nodes.rxWedgeBackGlow, { d: rxG.rxBackD });
        setAttrs(nodes.rxWedgeBack, { d: rxG.rxBackD });
        setAttrs(nodes.rxWedgeChevron, { points: rxG.chevronPts });
        setAttrs(nodes.stationRx, { points: rxG.stRxPts });
        setAttrs(nodes.stationDir, { points: rxG.stDirPts });
      }

      const ev = evalWheelRetrogradeAt(singleLon, rx.progress, rx.rxU, rx.dirU);
      const curPt = lonToPoint(CX, CY, ev.r, ev.lon, effAnchorLon);
      const pRim = lonToPoint(CX, CY, R_ZOD_IN, ev.lon, effAnchorLon);
      const pTick = lonToPoint(CX, CY, R_TICK_IN, ev.lon, effAnchorLon);

      const isBackward = rx.phase === "retrograde" || rx.phase === "station_rx";
      const liveAccent = isBackward ? PALETTE.cinnabar : singleBaseColor;

      setAttrs(nodes.legTransit, { x2: fmt(pRim.x), y2: fmt(pRim.y), stroke: liveAccent, "stroke-opacity": (0.58 + 0.24 * pulse).toFixed(3) });
      setAttrs(nodes.transitTick, { x1: fmt(pTick.x), y1: fmt(pTick.y), x2: fmt(pRim.x), y2: fmt(pRim.y), stroke: liveAccent });

      setAttrs(nodes.transitWave, {
        cx: fmt(curPt.x),
        cy: fmt(curPt.y),
        r: fmt(5.6 + wave * 11.4),
        stroke: liveAccent,
        "stroke-opacity": ((1.0 - wave) * 0.70 * wrapFade).toFixed(3),
      });
      setAttrs(nodes.transitRing, {
        cx: fmt(curPt.x),
        cy: fmt(curPt.y),
        r: fmt(7.8 + 1.15 * breathR),
        stroke: liveAccent,
        "stroke-opacity": ((0.52 + 0.30 * pulse) * nodeOp).toFixed(3),
      });
      const baseHaloGradEl = isSingleNatal ? nodes.goldHaloGrad : nodes.cyanHaloGrad;
      const haloGradEl = isBackward ? nodes.rxHaloGrad : baseHaloGradEl;
      const haloFill = haloGradEl?.id ? `url(#${haloGradEl.id})` : liveAccent;
      setAttrs(nodes.rxHaloGrad, { cx: fmt(curPt.x), cy: fmt(curPt.y) });
      setAttrs(baseHaloGradEl, { cx: fmt(curPt.x), cy: fmt(curPt.y) });
      setAttrs(nodes.transitHalo, { cx: fmt(curPt.x), cy: fmt(curPt.y), fill: haloFill, opacity: nodeOp.toFixed(3) });
      setAttrs(nodes.transitShell, { cx: fmt(curPt.x), cy: fmt(curPt.y), stroke: liveAccent, opacity: nodeOp.toFixed(3) });
      setAttrs(nodes.transitCore, { cx: fmt(curPt.x), cy: fmt(curPt.y), fill: liveAccent, opacity: nodeOp.toFixed(3) });

      if (nodes.sector) {
        nodes.sector.setAttribute("opacity", (0.64 + 0.22 * pulse).toFixed(3));
      }
      if (nodes.stationRx) {
        nodes.stationRx.setAttribute("opacity", rx.phase === "station_rx" ? "1" : "0.78");
      }
      if (nodes.stationDir) {
        nodes.stationDir.setAttribute("opacity", rx.phase === "station_dir" ? "1" : "0.78");
      }
      if (nodes.badgeRing) {
        const dirSign = isBackward ? -1 : 1;
        const degRot = ((tSec * 12.0 * dirSign) % 360 + 360) % 360;
        nodes.badgeRing.setAttribute("transform", `rotate(${degRot.toFixed(2)} ${CX} ${CY})`);
        nodes.badgeRing.setAttribute("stroke", liveAccent);
      }
      if (nodes.badgeOuter) {
        nodes.badgeOuter.setAttribute("stroke", isBackward ? PALETTE.cinnabar : PALETTE.goldBright);
      }
      if (nodes.badgeSub) {
        const subLabel = rx.phase === "station_rx"
          ? "STATION RX"
          : rx.phase === "retrograde"
            ? "RETROGRADE"
            : rx.phase === "station_dir"
              ? "STATION DIR"
              : "FORWARD";
        if (nodes.badgeSub.textContent !== subLabel) nodes.badgeSub.textContent = subLabel;
        nodes.badgeSub.setAttribute("fill", liveAccent);
      }
    } else {
      // Natal / Live Direct Placement degree sweep (1:1 with sky-demo-layer renderNatalPlacementMode)
      const isLivePlacement = Boolean(demo?.active && demo.mode === "natal_placement");
      const tSec = isLivePlacement ? (toFiniteNumberOrNull(demo.elapsedSec) ?? nowSec) : nowSec;
      const sweepFrac = isLivePlacement
        ? (toFiniteNumberOrNull(demo.sweepFrac) ?? easeOutCubic((tSec - 0.12) / 1.55))
        : 1.0;
      const lockT = isLivePlacement
        ? (toFiniteNumberOrNull(demo.lockT) ?? easeOutCubic((tSec - 1.546) / 0.36))
        : 1.0;

      if (nodes.rxWedgeGroup) {
        setAttrs(nodes.rxWedgeGroup, { visibility: "hidden", opacity: "0", display: "none" });
      }

      const degInSign = mod360(singleLon - effSignStart);
      const curDeg = Math.max(0.2, degInSign * sweepFrac);
      const curLon = mod360(effSignStart + curDeg);
      const curPt = lonToPoint(CX, CY, 66.5, curLon, effAnchorLon);
      const pRim = lonToPoint(CX, CY, R_ZOD_IN, curLon, effAnchorLon);
      const pTick = lonToPoint(CX, CY, R_TICK_IN, curLon, effAnchorLon);

      const breath = 0.88 + 0.12 * Math.sin(tSec * 2.0);
      const wave = (tSec * 0.56) % 1.0;

      if (nodes.singleSweep) {
        nodes.singleSweep.setAttribute("display", "");
        if (curDeg > 0.35 && effSignStart !== null) {
          nodes.singleSweep.setAttribute("d", zodiacArcPath(CX, CY, 66.5, effSignStart, curLon, effAnchorLon, true));
          nodes.singleSweep.setAttribute("stroke", singleBaseColor);
          nodes.singleSweep.setAttribute("stroke-opacity", (0.72 + 0.22 * breath).toFixed(3));
        } else {
          nodes.singleSweep.setAttribute("d", "");
        }
      }
      setAttrs(nodes.legTransit, { x2: fmt(pRim.x), y2: fmt(pRim.y), stroke: singleBaseColor, "stroke-opacity": (0.64 + 0.24 * breath).toFixed(3) });
      setAttrs(nodes.transitTick, { x1: fmt(pTick.x), y1: fmt(pTick.y), x2: fmt(pRim.x), y2: fmt(pRim.y), stroke: singleBaseColor });
      setAttrs(nodes.transitWave, {
        cx: fmt(curPt.x),
        cy: fmt(curPt.y),
        r: fmt(5.6 + wave * 11.2),
        stroke: singleBaseColor,
        "stroke-opacity": ((1.0 - wave) * 0.62 * lockT).toFixed(3),
      });
      setAttrs(nodes.transitRing, {
        cx: fmt(curPt.x),
        cy: fmt(curPt.y),
        r: fmt(7.8 + 1.05 * Math.sin(tSec * 2.0)),
        stroke: singleBaseColor,
        "stroke-opacity": (0.48 + 0.28 * breath).toFixed(3),
      });
      const directHaloGradEl = isSingleNatal ? nodes.goldHaloGrad : nodes.cyanHaloGrad;
      const directHaloFill = directHaloGradEl?.id ? `url(#${directHaloGradEl.id})` : singleBaseColor;
      setAttrs(directHaloGradEl, { cx: fmt(curPt.x), cy: fmt(curPt.y) });
      setAttrs(nodes.transitHalo, { cx: fmt(curPt.x), cy: fmt(curPt.y), fill: directHaloFill, opacity: "1" });
      setAttrs(nodes.transitShell, { cx: fmt(curPt.x), cy: fmt(curPt.y), stroke: singleBaseColor, opacity: "1" });
      setAttrs(nodes.transitCore, { cx: fmt(curPt.x), cy: fmt(curPt.y), fill: singleBaseColor, opacity: "1" });

      if (nodes.badgeOuter) {
        nodes.badgeOuter.setAttribute("stroke", PALETTE.goldBright);
      }
      if (nodes.badgeRing) {
        const degRot = (tSec * 8.0) % 360;
        nodes.badgeRing.setAttribute("transform", `rotate(${degRot.toFixed(2)} ${CX} ${CY})`);
        nodes.badgeRing.setAttribute("stroke", PALETTE.goldBright);
      }
      if (nodes.badgeSub) {
        const liveSignUpper = tZodLive.key.toUpperCase();
        if (nodes.badgeSub.textContent !== liveSignUpper) {
          nodes.badgeSub.textContent = liveSignUpper;
        }
        nodes.badgeSub.setAttribute("fill", PALETTE.goldBright);
      }
    }
  }
}

/**
 * Sync a live `.agi-retrograde-diagram` SVG (Earth overtaking outer planet + collinear sightline
 * + distant star S-loop beacon) 1:1 with the Greater Map's exact retrograde phase & speed.
 */
export function syncRetrogradeLoopDiagram(svgEl, syncCtx = {}) {
  if (!svgEl || typeof svgEl.querySelector !== "function") return;

  const nodes = getCachedNodes(svgEl, {
    rayGlow: ".agi-rx-ray-glow",
    ray: ".agi-rx-ray",
    skyWave: ".agi-rx-sky-wave",
    skyHalo: ".agi-rx-sky-halo",
    skyDot: ".agi-rx-sky-dot",
    planetHalo: ".agi-rx-planet-halo",
    planet: ".agi-rx-planet",
    earthWave: ".agi-rx-earth-wave",
    earthHalo: ".agi-rx-earth-halo",
    earth: ".agi-rx-earth",
    sunHalo: ".agi-rx-sun-halo",
    pillBg: ".agi-rx-pill-bg",
    pillText: ".agi-rx-pill-text",
    stationRx: ".agi-rx-station-rx",
    stationDir: ".agi-rx-station-dir",
  });

  const rx = resolveRetrogradeSyncParams(syncCtx);
  const tSec = rx.tSec;
  const isInferior = svgEl.getAttribute("data-agi-rx-inferior") === "1"
    || isInferiorPlanetName(svgEl.getAttribute("data-agi-rx-planet"));
  const uGeom = mapProgressToOrbitU(rx.progress, rx.rxU, rx.dirU, isInferior);
  const pt = evalRetrogradeOrbitAt(uGeom, isInferior);

  const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.6);
  const wave = (tSec * 0.56) % 1.0;
  const wrapFade = Math.min(smoothstepAsc(0.0, 0.06, rx.rawU), 1.0 - smoothstepAsc(0.94, 1.0, rx.rawU));
  const bodyOp = 0.50 + 0.50 * wrapFade;

  const isBackward = rx.phase === "retrograde" || rx.phase === "station_rx";
  const beaconColor = isBackward ? PALETTE.cinnabar : PALETTE.cyan;
  const beaconCore = isBackward ? PALETTE.cinnabarLight : PALETTE.cyan;

  // 1. Live Collinear Sightline Ray (Earth -> Planet -> Distant Stars)
  setAttrs(nodes.rayGlow, {
    x1: fmt(pt.ex),
    y1: fmt(pt.ey),
    x2: fmt(pt.sx),
    y2: fmt(pt.sy),
    stroke: beaconColor,
    "stroke-opacity": (0.28 * pulse * wrapFade).toFixed(3),
  });
  setAttrs(nodes.ray, {
    x1: fmt(pt.ex),
    y1: fmt(pt.ey),
    x2: fmt(pt.sx),
    y2: fmt(pt.sy),
    stroke: beaconCore,
    "stroke-opacity": (0.86 * wrapFade).toFixed(3),
  });

  // 2. Live Projected Sky Beacon on Distant Stars S-Loop (matching Greater Map addPulsingBeacon!)
  setAttrs(nodes.skyWave, {
    cx: fmt(pt.sx),
    cy: fmt(pt.sy),
    r: fmt(3.2 + wave * 7.8),
    stroke: beaconColor,
    "stroke-opacity": ((1.0 - wave) * 0.72 * wrapFade).toFixed(3),
  });
  setAttrs(nodes.skyHalo, {
    cx: fmt(pt.sx),
    cy: fmt(pt.sy),
    r: fmt(5.0 + 1.1 * Math.sin(tSec * 2.5)),
    fill: beaconColor,
    "fill-opacity": (0.30 * pulse * wrapFade).toFixed(3),
  });
  setAttrs(nodes.skyDot, {
    cx: fmt(pt.sx),
    cy: fmt(pt.sy),
    fill: beaconCore,
    opacity: bodyOp.toFixed(3),
  });

  // 3. Live Outer Planet (slower gold orbit)
  setAttrs(nodes.planetHalo, {
    cx: fmt(pt.px),
    cy: fmt(pt.py),
    r: fmt(5.4 + 0.9 * Math.sin(tSec * 2.5)),
    "fill-opacity": (0.22 * pulse * bodyOp).toFixed(3),
  });
  setAttrs(nodes.planet, {
    cx: fmt(pt.px),
    cy: fmt(pt.py),
    opacity: bodyOp.toFixed(3),
  });

  // 4. Live Earth (faster cyan inner orbit overtaking planet)
  const waveE = ((tSec + 0.35) * 0.56) % 1.0;
  setAttrs(nodes.earthWave, {
    cx: fmt(pt.ex),
    cy: fmt(pt.ey),
    r: fmt(3.4 + waveE * 6.4),
    "stroke-opacity": ((1.0 - waveE) * 0.52 * wrapFade).toFixed(3),
  });
  setAttrs(nodes.earthHalo, {
    cx: fmt(pt.ex),
    cy: fmt(pt.ey),
    r: fmt(5.4 + 0.9 * Math.sin(tSec * 2.5)),
    "fill-opacity": (0.24 * pulse * bodyOp).toFixed(3),
  });
  setAttrs(nodes.earth, {
    cx: fmt(pt.ex),
    cy: fmt(pt.ey),
    opacity: bodyOp.toFixed(3),
  });

  // 5. Radiant Sun subtle shimmer
  if (nodes.sunHalo) {
    nodes.sunHalo.setAttribute("r", fmt(13.8 + 1.4 * Math.sin(tSec * 1.9)));
  }

  // 6. Station Diamonds highlight on arrival + Live Phase Pill synced 1:1 with Greater Map!
  if (nodes.stationRx) {
    nodes.stationRx.setAttribute("opacity", rx.phase === "station_rx" ? "1" : "0.78");
  }
  if (nodes.stationDir) {
    nodes.stationDir.setAttribute("opacity", rx.phase === "station_dir" ? "1" : "0.78");
  }
  if (nodes.pillBg && nodes.pillText) {
    const label = rx.phase === "station_rx"
      ? "Station Rx · Pause"
      : rx.phase === "retrograde"
        ? "Apparent Rx loop"
        : rx.phase === "station_dir"
          ? "Station Direct"
          : "Forward glide";
    if (nodes.pillText.textContent !== label) {
      nodes.pillText.textContent = label;
    }
    nodes.pillBg.setAttribute("stroke", isBackward ? PALETTE.cinnabar : PALETTE.cyan);
    nodes.pillBg.setAttribute("stroke-opacity", (0.52 + 0.30 * pulse).toFixed(3));
    nodes.pillText.setAttribute("fill", isBackward ? PALETTE.cinnabarLight : PALETTE.cyan);
  }
}

/**
 * Sync an active `.agi-aspect-badge` medallion (e.g. inside `.reading-formula-strip`)
 * in lockstep with the Greater Map's live pulse / retrograde bead.
 */
export function syncAspectAngleBadge(svgEl, syncCtx = {}) {
  if (!svgEl || typeof svgEl.getAttribute !== "function") return;
  const key = svgEl.getAttribute("data-agi-badge-key") || "";
  const nodes = getCachedNodes(svgEl, {
    rim: ".agi-badge-rim",
    pulse: ".agi-badge-pulse",
    wave: ".agi-badge-wave",
    rxPath: ".agi-badge-rx-path",
    rxDot: ".agi-badge-rx-dot",
  });

  const demo = syncCtx.demoState || null;
  const nowSec = toFiniteNumberOrNull(syncCtx.nowSec) ?? 0;

  if (key === "Retrograde") {
    const rx = resolveRetrogradeSyncParams(syncCtx);
    const tSec = rx.tSec;
    const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.6);
    const isBackward = rx.phase === "retrograde" || rx.phase === "station_rx";
    if (nodes.rim) {
      nodes.rim.setAttribute("stroke-opacity", (0.68 + 0.28 * pulse).toFixed(3));
    }
    if (nodes.rxDot && nodes.rxPath && typeof nodes.rxPath.getTotalLength === "function") {
      try {
        const len = nodes.rxPath.getTotalLength();
        const pt = nodes.rxPath.getPointAtLength(clamp(rx.progress, 0, 1) * len);
        const wrapFade = Math.min(smoothstepAsc(0.0, 0.06, rx.rawU), 1.0 - smoothstepAsc(0.94, 1.0, rx.rawU));
        setAttrs(nodes.rxDot, {
          cx: fmt(pt.x),
          cy: fmt(pt.y),
          fill: isBackward ? PALETTE.cinnabarLight : PALETTE.cyan,
          opacity: (0.45 + 0.55 * wrapFade).toFixed(3),
        });
      } catch {
        // Ignore in headless/non-SVGGeometry environments
      }
    }
    return;
  }

  const tSec = demo?.active ? (toFiniteNumberOrNull(demo.elapsedSec) ?? 0) : nowSec;
  const pulse = 0.78 + 0.22 * Math.sin(tSec * 2.6);
  const wave = (tSec * 0.56) % 1.0;

  if (nodes.rim) {
    nodes.rim.setAttribute("stroke-opacity", (0.70 + 0.26 * pulse).toFixed(3));
  }
  if (nodes.pulse) {
    nodes.pulse.setAttribute("fill-opacity", (0.12 + 0.14 * pulse).toFixed(3));
  }
  if (nodes.wave) {
    setAttrs(nodes.wave, {
      r: fmt(2.6 + wave * 5.2),
      "stroke-opacity": ((1.0 - wave) * 0.65).toFixed(3),
    });
  }
}

/**
 * Convenience 60fps driver: syncs every visible reading SVG instrument inside `rootEl`
 * (skips collapsed `<details>` and hidden elements so off-screen diagrams cost ~0 CPU).
 */
export function syncReadingSvgInstruments(rootEl, syncCtx = {}) {
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;
  const isVisible = (el) => {
    if (!el || el.hidden) return false;
    const closedDetails = el.closest?.("details:not([open])");
    if (closedDetails) return false;
    if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) return false;
    return true;
  };

  const wheels = rootEl.querySelectorAll("svg.agi-aspect-wheel");
  for (let i = 0; i < wheels.length; i += 1) {
    if (isVisible(wheels[i])) syncAspectGeometryWheel(wheels[i], syncCtx);
  }

  const rxDiagrams = rootEl.querySelectorAll("svg.agi-retrograde-diagram");
  for (let i = 0; i < rxDiagrams.length; i += 1) {
    if (isVisible(rxDiagrams[i])) syncRetrogradeLoopDiagram(rxDiagrams[i], syncCtx);
  }

  // Only animate the featured formula-strip aspect badge (keep compact list rows calm)
  const activeBadges = rootEl.querySelectorAll(".reading-formula-strip svg.agi-aspect-badge");
  for (let i = 0; i < activeBadges.length; i += 1) {
    if (isVisible(activeBadges[i])) syncAspectAngleBadge(activeBadges[i], syncCtx);
  }
}
