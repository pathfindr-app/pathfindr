/**
 * Map of the Heavens — Archival Natal Magic Square & Pathfindr Chronometer Clock
 * ===============================================================================
 * Renders two theme-cohesive, gallery-grade archival instrument modules for the
 * Guided Mode right wing (and Explorer):
 *   1. `renderNatalMagicSquareHtml(natalChart, opts)`:
 *      Shirt-style esoteric 4×3 Natal Chart Matrix displaying all real placements
 *      (Sun, Moon, Rising, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune,
 *      Pluto, MC) with canonical planet glyphs, zodiac signs, whole degrees,
 *      and element indicators — illuminating synchronously when narration mentions
 *      any planet, sign, constellation, or element!
 *   2. `renderInstrumentClockHtml(clockState)`:
 *      Dynamic Pathfindr Chronometer / Epoch Clock that tracks LIVE SKY, BIRTH SKY,
 *      REAL-DATE JUMPS (e.g. DEC 7, 2027), RETROGRADE LOOP DATES, and 26,000-YEAR
 *      PRECESSION EPOCHS (150 BCE -> 2026 CE) with an animated SVG dial hand.
 *
 * Strictly obeys `heavens/AGENTS.md` Laws 1–4:
 *   - Law 2: `toFiniteNumberOrNull` everywhere (zero null-to-zero coercion).
 *   - Noon-Chart Honesty: `timeUnknown: true` NEVER fabricates Rising or Houses.
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import {
  PLANET_GLYPHS,
  ZODIAC_GLYPHS,
  PLANET_COLORS_DARK,
  PLANET_COLORS_LIGHT,
  getCanonicalPlanetColor,
  renderPlanetMedallionSvg,
} from "../data/celestial-tokens.js";
import { SIGN_TO_ELEMENT } from "../engine/celestial-rules.js";

export const PLANET_CANONICAL_GLYPHS = PLANET_GLYPHS;
export const ZODIAC_GLYPHS_BY_SIGN = ZODIAC_GLYPHS;
export const PLANET_HEX_DARK = PLANET_COLORS_DARK;
export const PLANET_HEX_LIGHT = PLANET_COLORS_LIGHT;
export { SIGN_TO_ELEMENT };

export function resolvePlanetHex(bodyName, isLightPaper = false) {
  return getCanonicalPlanetColor(bodyName, isLightPaper);
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const MATRIX_ORDER = [
  "Sun", "Moon", "Rising",
  "Mercury", "Venus", "Mars",
  "Jupiter", "Saturn", "Uranus",
  "Neptune", "Pluto", "MC",
];

/**
 * Extract normalized cell entries from a verified `natalChart` object without
 * ever inventing missing degrees or Noon-Chart Rising signs.
 */
export function buildMagicSquareCells(natalChart, { timeUnknown = false } = {}) {
  const byName = new Map();
  const isNoon = Boolean(timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);

  const register = (name, src) => {
    if (!src || typeof src !== "object") return;
    const signName = src.sign || src.name || null;
    if (!signName || !SIGN_TO_ELEMENT[signName]) return;
    const degVal = toFiniteNumberOrNull(src.degInSign);
    const lonVal = toFiniteNumberOrNull(src.eclLonDeg);
    const houseVal = isNoon ? null : toFiniteNumberOrNull(src.house);
    byName.set(name, {
      body: name,
      glyph: PLANET_CANONICAL_GLYPHS[name] || name.slice(0, 2).toUpperCase(),
      sign: signName,
      signGlyph: ZODIAC_GLYPHS_BY_SIGN[signName] || "",
      element: SIGN_TO_ELEMENT[signName] || null,
      degInSign: degVal,
      eclLonDeg: lonVal,
      house: houseVal !== null ? Math.round(houseVal) : null,
      isRetrograde: Boolean(src.isRetrograde),
    });
  };

  if (natalChart?.sunSign) register("Sun", natalChart.sunSign);
  if (natalChart?.moonSign) register("Moon", natalChart.moonSign);
  if (!isNoon && natalChart?.risingSign) register("Rising", natalChart.risingSign);
  if (!isNoon && natalChart?.mcSign) register("MC", natalChart.mcSign);

  const planets = [
    ...(Array.isArray(natalChart?.placements) ? natalChart.placements : []),
    ...(Array.isArray(natalChart?.planets) ? natalChart.planets : []),
  ];
  for (const p of planets) {
    if (!p?.name) continue;
    const key = p.name === "North Node" ? "NorthNode" : p.name;
    if (!byName.has(key)) register(key, p);
  }
  return MATRIX_ORDER.map((body) => {
    const found = byName.get(body);
    if (found) return found;
    return {
      body,
      glyph: PLANET_CANONICAL_GLYPHS[body] || body.slice(0, 2).toUpperCase(),
      sign: (body === "Rising" || body === "MC") && isNoon ? "Noon" : null,
      signGlyph: "",
      element: null,
      degInSign: null,
      eclLonDeg: null,
      house: null,
      isRetrograde: false,
      unavailable: true,
    };
  });
}

/**
 * Render the Archival Natal Magic Square (shirt-style 4×3 esoteric tablet) with
 * real-time synchronization to active spoken bodies, signs, and elements.
 */
export function renderNatalMagicSquareHtml(natalChart, opts = {}) {
  const {
    activeBodies = [],
    activeSigns = [],
    activeElement = null,
    readingFor = "other",
    ownerName = "",
    timeUnknown = false,
    isLightPaper = false,
  } = opts || {};

  const bodySet = new Set((activeBodies || []).map((b) => String(b || "").toLowerCase()));
  const signSet = new Set((activeSigns || []).map((s) => String(s || "").toLowerCase()));
  const elemNorm = activeElement ? String(activeElement).toLowerCase() : "";

  const cells = buildMagicSquareCells(natalChart, { timeUnknown });
  const heading = readingFor === "self"
    ? "YOUR NATAL SQUARE"
    : (ownerName ? `${String(ownerName).toUpperCase()} · NATAL SQUARE` : "NATAL MAGIC SQUARE");

  const isNoon = Boolean(timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);
  const elemCounts = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  if (!isNoon && natalChart?.elementTally && typeof natalChart.elementTally === "object") {
    for (const el of ["Fire", "Earth", "Air", "Water"]) {
      const v = toFiniteNumberOrNull(natalChart.elementTally[el]);
      elemCounts[el] = v !== null ? Math.round(v) : 0;
    }
  } else {
    for (const c of cells) {
      // Match astrology.js SSOT: 10 planets + Rising + MC (12 exact / 10 Noon)
      if (
        c.element &&
        c.body !== "NorthNode" &&
        (!isNoon || (c.body !== "Rising" && c.body !== "MC")) &&
        Object.hasOwn(elemCounts, c.element)
      ) {
        elemCounts[c.element] += 1;
      }
    }
  }

  const elemStrip = ["Fire", "Earth", "Air", "Water"].map((el) => {
    const isAct = elemNorm === el.toLowerCase();
    return `<span class="msq-elem-pill${isAct ? " is-lit" : ""}" data-msq-element="${el}">${el.slice(0, 3).toUpperCase()} <strong>${elemCounts[el]}</strong></span>`;
  }).join("");

  const cellMarkup = cells.map((c) => {
    const bodyMatch = bodySet.has(c.body.toLowerCase()) || (c.body === "MC" && bodySet.has("midheaven"));
    const signMatch = c.sign ? signSet.has(c.sign.toLowerCase()) : false;
    const elemMatch = Boolean(elemNorm && c.element && c.element.toLowerCase() === elemNorm);
    const isLit = bodyMatch || signMatch || elemMatch;
    const isPrimary = bodyMatch || elemMatch || (signMatch && !elemNorm);
    const accent = resolvePlanetHex(c.body, isLightPaper);
    const degTxt = c.degInSign !== null ? `${Math.floor(c.degInSign)}°` : "";
    const signShort = c.sign ? (c.sign === "Noon" ? "NOON" : c.sign.slice(0, 3).toUpperCase()) : "—";
    const labelTitle = c.unavailable
      ? `${c.body}: unavailable (Noon Chart)`
      : `${c.body} in ${c.sign}${degTxt ? ` ${degTxt}` : ""}${c.house ? ` · House ${c.house}` : ""}`;

    const medallionHtml = renderPlanetMedallionSvg(c.body, {
      role: "natal",
      size: 18,
      isLightPaper,
      isRetrograde: c.isRetrograde,
      focused: isLit,
      className: "msq-body-medallion",
    });
    return `<button type="button" class="msq-cell${isLit ? " is-lit" : ""}${isPrimary ? " is-primary" : ""}${c.unavailable ? " is-muted" : ""}" data-msq-body="${esc(c.body)}" data-msq-sign="${esc(c.sign || "")}" data-msq-element="${esc(c.element || "")}" style="--msq-accent:${accent}" title="${esc(labelTitle)}">
      <span class="msq-body-glyph" aria-hidden="true">${medallionHtml}</span>
      <span class="msq-sign-row"><span class="msq-sign-glyph">${esc(c.signGlyph)}</span><span class="msq-sign-abbr">${esc(signShort)}</span></span>
      <span class="msq-deg">${esc(degTxt)}${c.isRetrograde ? "℞" : ""}</span>
    </button>`;
  }).join("");

  return `<div class="msq-tablet" data-active-element="${esc(activeElement || "")}">
    <div class="msq-header">
      <span class="msq-title">${esc(heading)}</span>
      <div class="msq-elem-strip" aria-label="Four Elements balance">${elemStrip}</div>
    </div>
    <div class="msq-grid" role="list" aria-label="Natal placements matrix">
      ${cellMarkup}
    </div>
  </div>`;
}

/**
 * Render the Dynamic Pathfindr Chronometer / Epoch Clock SVG & Readout.
 * Smoothly rotates its brass dial hand with `progressFrac` (0..1) during
 * real-date jumps, retrograde loops, and 150 BCE -> 2026 CE precession drifts.
 */
export function renderInstrumentClockHtml(clockState = {}) {
  const mode = String(clockState.mode || "live").toLowerCase();
  const kicker = clockState.kicker || (
    mode === "precession" ? "EPOCH CHRONOMETER"
      : mode === "retrograde" ? "RETROGRADE TRACKER"
        : mode === "birth" ? "BIRTH SKY EPOCH"
          : mode === "real_date" ? "TRANSIT DATE"
            : "LIVE SKY CLOCK"
  );
  const dateLabel = clockState.dateLabel || "LIVE SKY";
  const subLabel = clockState.subLabel || "";
  const rawFrac = toFiniteNumberOrNull(clockState.progressFrac);
  const frac = rawFrac !== null ? Math.max(0, Math.min(1, rawFrac)) : 0;
  const handDeg = mode === "precession"
    ? (-60 + frac * 120)
    : ((frac * 360) % 360);
  const rad = ((handDeg - 90) * Math.PI) / 180;
  const hx = (24 + Math.cos(rad) * 14.5).toFixed(2);
  const hy = (24 + Math.sin(rad) * 14.5).toFixed(2);

  return `<div class="inst-clock" data-clock-mode="${esc(mode)}">
    <svg class="inst-clock-dial" viewBox="0 0 48 48" width="42" height="42" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="0.9" opacity="0.55"/>
      <circle cx="24" cy="24" r="17.5" fill="none" stroke="currentColor" stroke-width="0.55" stroke-dasharray="1.5 3.5" opacity="0.45"/>
      <line x1="24" y1="3" x2="24" y2="7" stroke="currentColor" stroke-width="1.1" opacity="0.85"/>
      <line x1="45" y1="24" x2="41" y2="24" stroke="currentColor" stroke-width="1.0" opacity="0.65"/>
      <line x1="24" y1="45" x2="24" y2="41" stroke="currentColor" stroke-width="1.0" opacity="0.65"/>
      <line x1="3" y1="24" x2="7" y2="24" stroke="currentColor" stroke-width="1.0" opacity="0.65"/>
      <line x1="24" y1="24" x2="${hx}" y2="${hy}" stroke="var(--inst-clock-accent, #e5c578)" stroke-width="1.45" stroke-linecap="round"/>
      <circle cx="24" cy="24" r="2.2" fill="var(--inst-clock-accent, #e5c578)"/>
    </svg>
    <div class="inst-clock-copy">
      <span class="inst-clock-kicker">${esc(kicker)}</span>
      <span class="inst-clock-date">${esc(dateLabel)}</span>
      ${subLabel ? `<span class="inst-clock-sub">${esc(subLabel)}</span>` : ""}
    </div>
  </div>`;
}
