/**
 * Map of the Heavens — Engraved Esoteric Natal Wheel & Bi-Wheel Instrument
 * =========================================================================
 * Pure ES module (Node/SSR-safe — zero top-level `window` or `document` access)
 * powering BOTH:
 *   1. Standalone Wheel View (`appView === "wheel"`): museum-grade copperplate
 *      astrolabe / natal radix / bi-wheel locked 1:1 to the circular sky plate.
 *   2. Translucent On-Sky Map Overlay (`overlayMode === true`): laser-crisp
 *      engraved zodiac ring, house spokes, planetary medallions, and aspect web
 *      floating directly over the live 3D starfield.
 *
 * Strictly obeys `heavens/AGENTS.md` Laws 1–4:
 *   - Law 1: Real ephemeris & chart provenance (`astrology.js` + `ephemeris.js`).
 *   - Law 2: `toFiniteNumberOrNull` on every numeric field (zero null-to-0 coercion).
 *   - Law 3: Strict Astronomy vs. Astrology separation — aspects are computed ONLY
 *            between verified astrological bodies/angles (`isAstrologicalTarget`),
 *            never IAU constellations or fixed stars.
 *   - Law 4: Single deterministic engine (`compass-engine.js` `COMPASS_ASPECTS`,
 *            `shortestEclipticSepDeg`, `isAstrologicalTarget`) + canonical visual
 *            tokens (`celestial-tokens.js`).
 *   - Noon-Chart Honesty: `timeUnknown === true` omits Ascendant/Descendant/MC/IC
 *            and Whole-Sign houses honestly and anchors cleanly to `0° Aries`.
 */

import {
  COMPASS_ASPECTS,
  computeEclipticDeltaDeg,
  findCompassAspectForDelta,
  isAstrologicalTarget,
  mod360 as strictMod360,
  normalizeCanonicalBodyName as normalizeDomainBodyName,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import {
  ZODIAC_SIGNS,
  computeAscendantAndMc,
  lonToTropicalSignParts,
} from "../ephemeris/astrology.js";
import {
  computeLunarNodes,
  trueObliquityDeg,
} from "../ephemeris/ephemeris.js";
import {
  CANONICAL_SIGIL_PATHS_24,
  getCanonicalPlanetColor,
  normalizeCanonicalBodyName,
} from "../data/celestial-tokens.js";
import { ZODIAC_PATHS_24 } from "./esoteric-glyphs.js";

export const NATAL_WHEEL_VERSION = "heavens.natal-wheel.v1";

export const VALID_WHEEL_RING_MODES = Object.freeze(["natal", "biwheel", "live"]);
export const VALID_WHEEL_ASPECT_FILTERS = Object.freeze(["major", "all", "flow", "tension", "off"]);

const DEG2RAD = Math.PI / 180;
const CX = 500;
const CY = 500;
const FONT_SERIF = "'EB Garamond', Georgia, serif";

const ROMAN_HOUSES = Object.freeze([
  "I", "II", "III", "IV", "V", "VI",
  "VII", "VIII", "IX", "X", "XI", "XII",
]);

const HARMONIC_ASPECTS = new Set(["Trine", "Sextile", "Quintile", "Semi-Sextile"]);
const TENSION_ASPECTS = new Set(["Square", "Opposition", "Semi-Square", "Sesquiquadrate", "Quincunx"]);

const LIGHT_PRESETS = new Set(["ARCHIVAL_SUN"]);

let _uidSeq = 0;
function uid(prefix) {
  _uidSeq += 1;
  return `nw-${prefix}-${_uidSeq}`;
}

function fmt(n) {
  return Number(n).toFixed(2);
}

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normRingMode(raw) {
  const m = String(raw || "").trim().toLowerCase();
  if (m === "natal" || m === "radix" || m === "birth") return "natal";
  if (m === "live" || m === "sky" || m === "transit") return "live";
  return "biwheel";
}

function normAspectFilter(raw) {
  const f = String(raw || "").trim().toLowerCase();
  if (VALID_WHEEL_ASPECT_FILTERS.includes(f)) return f;
  return "major";
}

function normalizeBodyKeyForMatch(raw) {
  const domainCanon = normalizeDomainBodyName(raw);
  if (domainCanon) return domainCanon;
  const canon = normalizeCanonicalBodyName(raw);
  if (canon === "Rising") return "Ascendant";
  if (canon === "MC") return "Midheaven";
  if (canon === "NorthNode") return "North Node";
  if (canon === "SouthNode") return "South Node";
  return canon;
}

/**
 * Convert tropical ecliptic longitude (`lonDeg`) into wheel screen coordinates.
 * Anchor sits at 9 o'clock (180°); ecliptic longitudes advance COUNTER-CLOCKWISE
 * (House I -> II -> III -> IV(IC) -> ... -> VII(DSC) -> ... -> X(MC) -> XII).
 */
export function lonToWheelPoint(cx, cy, radius, lonDeg, anchorLonDeg = 0) {
  const lon = strictMod360(lonDeg);
  const anchor = strictMod360(anchorLonDeg) ?? 0;
  if (lon === null) return null;
  const screenDeg = 180 - (lon - anchor);
  const rad = screenDeg * DEG2RAD;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
    screenDeg,
    rad,
  };
}

/**
 * Circular angular relaxation solver so densely clustered stelliums NEVER collide,
 * while keeping each body as close as possible to its true ecliptic longitude.
 * Handles 0°/360° wraparound cleanly.
 */
export function spreadWheelAngles(points, minSepDeg = 11.2, maxShiftDeg = 18.0) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const items = points
    .map((pt, idx) => {
      const lon = strictMod360(pt?.eclLonDeg ?? pt?.lon);
      if (lon === null) return null;
      return {
        ...pt,
        eclLonDeg: lon,
        displayLon: lon,
        _origIdx: idx,
      };
    })
    .filter(Boolean);

  if (items.length <= 1) return items;

  items.sort((a, b) => a.eclLonDeg - b.eclLonDeg);

  // Adaptive min separation & dynamic shift cap so even a 12-body super-stellium spreads cleanly without pile-ups
  const effMinSep = Math.min(minSepDeg, (360 / items.length) * 0.78);
  const effMaxShift = Math.max(maxShiftDeg, Math.min(72, items.length * effMinSep * 0.55));

  const signedDelta = (from, to) => {
    let d = ((to - from + 540) % 360) - 180;
    if (d < -180) d += 360;
    return d;
  };

  for (let iter = 0; iter < 110; iter += 1) {
    let moved = false;
    // Sort by current displayLon around the circle with deterministic tie-breaker on _origIdx
    items.sort((a, b) => (a.displayLon - b.displayLon) || (a._origIdx - b._origIdx));
    // Jacobi delta accumulation prevents in-place 0°/360° wraparound inversions!
    const deltas = new Float64Array(items.length);
    for (let i = 0; i < items.length; i += 1) {
      const nextIdx = (i + 1) % items.length;
      const a = items[i];
      const b = items[nextIdx];
      let gap = b.displayLon - a.displayLon;
      if (i === items.length - 1) gap += 360;
      if (gap < effMinSep) {
        const push = (effMinSep - gap) * 0.46;
        deltas[i] -= push;
        deltas[nextIdx] += push;
        moved = true;
      }
    }
    if (!moved) break;
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const nextLon = strictMod360(it.displayLon + deltas[i]);
      const err = signedDelta(it.eclLonDeg, nextLon);
      it.displayLon = Math.abs(err) > effMaxShift
        ? strictMod360(it.eclLonDeg + Math.sign(err) * effMaxShift)
        : nextLon;
    }
  }

  return items;
}

/**
 * Compute verified astrological aspects exclusively via `compass-engine.js`
 * (`findCompassAspectForDelta`, `COMPASS_ASPECTS`, `computeEclipticDeltaDeg`,
 * `isAstrologicalTarget`) — strict Law 3 & Law 4 SSOT (zero duplicated orb caps).
 */
export function computeWheelAspects(pointsA, pointsB = null, { filter = "major", maxCount = 128 } = {}) {
  const modeFilter = normAspectFilter(filter);
  if (modeFilter === "off") return [];

  const isCrossRing = Array.isArray(pointsB);
  const listA = Array.isArray(pointsA) ? pointsA : [];
  const listB = isCrossRing ? pointsB : listA;
  const includeMinor = modeFilter === "all";

  const SKIP_TRIVIAL_AXES = new Set([
    "Ascendant|Descendant",
    "IC|Midheaven",
    "North Node|South Node",
  ]);
  const SECONDARY_ANGLES = new Set(["Descendant", "IC"]);

  const results = [];
  for (let i = 0; i < listA.length; i += 1) {
    const a = listA[i];
    if (!a || !isAstrologicalTarget(a)) continue;
    const lonA = toFiniteNumberOrNull(a.eclLonDeg);
    if (lonA === null) continue;

    const jStart = isCrossRing ? 0 : i + 1;
    for (let j = jStart; j < listB.length; j += 1) {
      const b = listB[j];
      if (!b || !isAstrologicalTarget(b)) continue;
      const lonB = toFiniteNumberOrNull(b.eclLonDeg);
      if (lonB === null) continue;

      if (!isCrossRing) {
        const pairAxisKey = [normalizeBodyKeyForMatch(a.name), normalizeBodyKeyForMatch(b.name)].sort().join("|");
        if (SKIP_TRIVIAL_AXES.has(pairAxisKey)) continue;
      }

      const sepDeg = computeEclipticDeltaDeg(lonA, lonB);
      if (sepDeg === null) continue;

      // Law 4 SSOT: delegate aspect evaluation directly to compass-engine.js
      const evalRes = findCompassAspectForDelta(sepDeg);
      const matched = evalRes?.match || null;
      if (!matched) continue;
      // Include authentic Conjunctions to secondary angles (DSC/IC) without duplicating mirror squares/trines/oppositions of ASC/MC
      const touchesSecondaryAngle = SECONDARY_ANGLES.has(normalizeBodyKeyForMatch(a.name))
        || SECONDARY_ANGLES.has(normalizeBodyKeyForMatch(b.name));
      if (touchesSecondaryAngle && matched.name !== "Conjunction") continue;
      if (!includeMinor && !matched.major) continue;
      if (modeFilter === "flow" && !(matched.name === "Trine" || matched.name === "Sextile" || matched.name === "Conjunction")) {
        continue;
      }
      if (modeFilter === "tension" && !(matched.name === "Square" || matched.name === "Opposition")) {
        continue;
      }

      const rule = COMPASS_ASPECTS.find((r) => r.name === matched.name) || matched;
      const orbDeg = toFiniteNumberOrNull(matched.orb) ?? Math.abs(sepDeg - rule.angle);
      const tone = rule.name === "Conjunction"
        ? "fusion"
        : (TENSION_ASPECTS.has(rule.name) ? "tension" : (HARMONIC_ASPECTS.has(rule.name) ? "flow" : "subtle"));

      results.push({
        id: `${a.id}__${rule.name.toLowerCase().replace(/\s+/g, "_")}__${b.id}`,
        a,
        b,
        aspectName: rule.name,
        symbol: rule.symbol,
        angleDeg: rule.angle,
        sepDeg,
        orbDeg,
        maxOrb: rule.maxOrb,
        major: Boolean(rule.major),
        tone,
        expect: rule.expect,
        isCrossRing,
      });
    }
  }

  results.sort((x, y) => {
    if (x.major !== y.major) return x.major ? -1 : 1;
    return x.orbDeg - y.orbDeg;
  });

  return results.slice(0, maxCount);
}

/**
 * Extract canonical astrological body placements from `natalChart` (from `computeBirthChart`).
 */
function extractNatalWheelBodies(natalChart) {
  if (!natalChart || typeof natalChart !== "object") return { bodies: [], angles: null };
  const timeUnknown = Boolean(natalChart.timeUnknown);
  const bodies = [];

  for (const p of Array.isArray(natalChart.placements) ? natalChart.placements : []) {
    const lon = toFiniteNumberOrNull(p?.eclLonDeg);
    if (lon === null) continue;
    const parts = lonToTropicalSignParts(lon);
    if (!parts) continue;
    const canonName = normalizeBodyKeyForMatch(p.name);
    bodies.push({
      id: `natal:${canonName}`,
      kind: "natal",
      ring: "natal",
      isNatal: true,
      name: canonName,
      displayName: p.name || canonName,
      entityIndex: Number.isInteger(p.entityIndex) ? p.entityIndex : null,
      eclLonDeg: parts.lon,
      signName: parts.sign.name,
      signAbbr: parts.sign.iauCode,
      signIndex: parts.signIdx,
      degInSign: parts.degInSign,
      wholeDeg: parts.wholeDeg,
      arcMin: parts.arcMin,
      degFormatted: p.degFormatted || parts.degFormatted,
      house: timeUnknown ? null : toFiniteNumberOrNull(p.house),
      isRetrograde: Boolean(p.isRetrograde) && canonName !== "Sun" && canonName !== "Moon",
    });
  }

  const pushNode = (nodeObj, name) => {
    const lon = toFiniteNumberOrNull(nodeObj?.eclLonDeg);
    if (lon === null) return;
    const parts = lonToTropicalSignParts(lon);
    if (!parts) return;
    bodies.push({
      id: `natal:${name}`,
      kind: "natal",
      ring: "natal",
      isNatal: true,
      name,
      displayName: name,
      entityIndex: toFiniteNumberOrNull(nodeObj.nodeEntityIndex),
      eclLonDeg: parts.lon,
      signName: parts.sign.name,
      signAbbr: parts.sign.iauCode,
      signIndex: parts.signIdx,
      degInSign: parts.degInSign,
      wholeDeg: parts.wholeDeg,
      arcMin: parts.arcMin,
      degFormatted: nodeObj.degFormatted || parts.degFormatted,
      house: timeUnknown ? null : toFiniteNumberOrNull(nodeObj.house),
      isRetrograde: Boolean(nodeObj.isRetrograde),
    });
  };
  pushNode(natalChart.northNodeSign, "North Node");
  pushNode(natalChart.southNodeSign, "South Node");

  let angles = null;
  if (!timeUnknown && natalChart.risingSign) {
    const makeAngle = (obj, name, shortLabel) => {
      const lon = toFiniteNumberOrNull(obj?.eclLonDeg);
      if (lon === null) return null;
      const parts = lonToTropicalSignParts(lon);
      if (!parts) return null;
      return {
        id: `natal:${name}`,
        kind: "natal",
        ring: "natal",
        isNatal: true,
        isAngle: true,
        name,
        shortLabel,
        displayName: name === "Ascendant" ? "Rising" : name,
        eclLonDeg: parts.lon,
        signName: parts.sign.name,
        signAbbr: parts.sign.iauCode,
        signIndex: parts.signIdx,
        degInSign: parts.degInSign,
        wholeDeg: parts.wholeDeg,
        arcMin: parts.arcMin,
        degFormatted: obj.degFormatted || parts.degFormatted,
        house: toFiniteNumberOrNull(obj.house),
        isRetrograde: false,
      };
    };
    const asc = makeAngle(natalChart.risingSign, "Ascendant", "ASC");
    const dsc = makeAngle(natalChart.descendantSign, "Descendant", "DSC");
    const mc = makeAngle(natalChart.mcSign, "Midheaven", "MC");
    const ic = makeAngle(natalChart.icSign, "IC", "IC");
    if (asc) {
      angles = { asc, dsc, mc, ic };
    }
  }

  return { bodies, angles };
}

/**
 * Extract canonical live sky planets, True Lunar Nodes, and live local horizon angles
 * directly from `currentSkyState` / `ephemeris.js` / `astrology.js` (Law 1 & Law 2).
 */
function extractLiveWheelBodies(skyState, { latDeg = null } = {}) {
  if (!skyState || typeof skyState !== "object") return { bodies: [], angles: null };
  const rawPlanets = Array.isArray(skyState.allPlanets) && skyState.allPlanets.length > 0
    ? skyState.allPlanets
    : (Array.isArray(skyState.planets) ? skyState.planets : []);

  const bodies = [];
  const seenNames = new Set();

  for (const p of rawPlanets) {
    if (!p || typeof p !== "object") continue;
    const lon = toFiniteNumberOrNull(p.eclLonDeg);
    if (lon === null) continue;
    const canonName = normalizeBodyKeyForMatch(p.name);
    if (!canonName || seenNames.has(canonName)) continue;
    if (!isAstrologicalTarget({ kind: "planet", name: canonName, eclLonDeg: lon })) continue;
    const parts = lonToTropicalSignParts(lon);
    if (!parts) continue;
    seenNames.add(canonName);
    bodies.push({
      id: `live:${canonName}`,
      kind: "planet",
      ring: "live",
      isNatal: false,
      name: canonName,
      displayName: p.name || canonName,
      entityIndex: Number.isInteger(p.entityIndex) ? p.entityIndex : null,
      eclLonDeg: parts.lon,
      signName: parts.sign.name,
      signAbbr: parts.sign.iauCode,
      signIndex: parts.signIdx,
      degInSign: parts.degInSign,
      wholeDeg: parts.wholeDeg,
      arcMin: parts.arcMin,
      degFormatted: parts.degFormatted,
      altDeg: toFiniteNumberOrNull(p.altDeg),
      visible: Boolean(p.visible),
      isRetrograde: Boolean(p.isRetrograde) && canonName !== "Sun" && canonName !== "Moon",
    });
  }

  // Live True Lunar Nodes from jdTt with REAL finite-difference velocity (Law 1 — never hardcoded Rx!)
  const jdTt = toFiniteNumberOrNull(skyState.timeState?.jdTt);
  if (jdTt !== null) {
    const ln = computeLunarNodes(jdTt);
    if (ln) {
      const nodeDt = 0.05;
      const lnPrev = computeLunarNodes(jdTt - nodeDt);
      const lnNext = computeLunarNodes(jdTt + nodeDt);
      const trueNodeIsRx = (lnPrev && lnNext)
        ? ((((lnNext.trueNorthLonDeg - lnPrev.trueNorthLonDeg + 540.0) % 360.0) - 180.0) < 0.0)
        : false;
      const addLiveNode = (lonRaw, name) => {
        const lon = toFiniteNumberOrNull(lonRaw);
        if (lon === null || seenNames.has(name)) return;
        const parts = lonToTropicalSignParts(lon);
        if (!parts) return;
        seenNames.add(name);
        bodies.push({
          id: `live:${name}`,
          kind: "node",
          ring: "live",
          isNatal: false,
          name,
          displayName: name,
          entityIndex: null,
          eclLonDeg: parts.lon,
          signName: parts.sign.name,
          signAbbr: parts.sign.iauCode,
          signIndex: parts.signIdx,
          degInSign: parts.degInSign,
          wholeDeg: parts.wholeDeg,
          arcMin: parts.arcMin,
          degFormatted: parts.degFormatted,
          altDeg: null,
          visible: true,
          isRetrograde: trueNodeIsRx,
        });
      };
      addLiveNode(ln.trueNorthLonDeg, "North Node");
      addLiveNode(ln.trueSouthLonDeg, "South Node");
    }
  }

  // Live local Ascendant & Midheaven from LST, latitude, and obliquity
  let angles = null;
  const lst = toFiniteNumberOrNull(skyState.timeState?.lstDeg);
  const lat = toFiniteNumberOrNull(latDeg ?? skyState.latDeg ?? skyState.timeState?.latDeg);
  const obl = toFiniteNumberOrNull(skyState.timeState?.obliquityDeg)
    ?? (jdTt !== null ? trueObliquityDeg(jdTt) : null);
  if (lst !== null && lat !== null && obl !== null) {
    const computed = computeAscendantAndMc(lst, lat, obl);
    if (computed) {
      const makeLiveAngle = (lonRaw, name, shortLabel) => {
        const lon = toFiniteNumberOrNull(lonRaw);
        if (lon === null) return null;
        const parts = lonToTropicalSignParts(lon);
        if (!parts) return null;
        return {
          id: `live:${name}`,
          kind: "angle",
          ring: "live",
          isNatal: false,
          isAngle: true,
          name,
          shortLabel,
          displayName: name === "Ascendant" ? "Rising" : name,
          eclLonDeg: parts.lon,
          signName: parts.sign.name,
          signAbbr: parts.sign.iauCode,
          signIndex: parts.signIdx,
          degInSign: parts.degInSign,
          wholeDeg: parts.wholeDeg,
          arcMin: parts.arcMin,
          degFormatted: parts.degFormatted,
          isRetrograde: false,
        };
      };
      const asc = makeLiveAngle(computed.ascendantLonDeg, "Ascendant", "ASC");
      const dsc = makeLiveAngle(computed.descendantLonDeg, "Descendant", "DSC");
      const mc = makeLiveAngle(computed.mcLonDeg, "Midheaven", "MC");
      const ic = makeLiveAngle(computed.icLonDeg, "IC", "IC");
      if (asc) angles = { asc, dsc, mc, ic };
    }
  }

  return { bodies, angles };
}

/**
 * Build the complete deterministic Natal Wheel data model from canonical Pathfindr state.
 * Pure & Node-testable — single source of truth for both SVG renderer and interactive inspection.
 */
export function buildNatalWheelModel({
  natalChart = null,
  skyState = null,
  ringMode = "biwheel",
  aspectFilter = "major",
  showHouses = true,
  overlayMode = false,
  presetId = "ASA_SMITH_1850",
  latDeg = null,
  isBirthSkyState = false,
  selectedBodyId = null,
  selectedAspectId = null,
  selectedSignIndex = null,
  profileLabel = "",
  observationLabel = "",
} = {}) {
  const effRingMode = normRingMode(ringMode);
  const effFilter = normAspectFilter(aspectFilter);
  const isLightPaper = LIGHT_PRESETS.has(String(presetId || "").trim().toUpperCase());

  const natal = extractNatalWheelBodies(natalChart);
  const live = extractLiveWheelBodies(skyState, { latDeg });

  const hasNatal = natal.bodies.length > 0;
  const hasLive = live.bodies.length > 0;
  const resolvedRingMode = effRingMode === "biwheel"
    ? (hasNatal && hasLive ? "biwheel" : (hasNatal ? "natal" : "live"))
    : effRingMode === "live"
      ? (!hasLive && hasNatal ? "natal" : "live")
      : (!hasNatal && hasLive ? "live" : "natal");

  const isNoonNatal = Boolean(natalChart?.timeUnknown) || !natal.angles?.asc;
  // Law 1 Noon-Chart Honesty: never fabricate angles from a birth-noon skyState when birth time is unknown
  const liveAnglesSafe = (isBirthSkyState && Boolean(natalChart?.timeUnknown)) ? null : live.angles;
  const activeAngles = resolvedRingMode === "live"
    ? liveAnglesSafe
    : (isNoonNatal ? null : natal.angles);

  const hasHouses = Boolean(showHouses && activeAngles?.asc);
  const anchorLonDeg = hasHouses ? activeAngles.asc.eclLonDeg : 0;
  const risingSignIndex = hasHouses ? activeAngles.asc.signIndex : null;

  // Build 12 Whole-Sign House sectors (strictly empty when Noon Chart / timeUnknown!)
  const houses = [];
  if (hasHouses && risingSignIndex !== null) {
    for (let h = 1; h <= 12; h += 1) {
      const signIdx = (risingSignIndex + h - 1) % 12;
      const signObj = ZODIAC_SIGNS[signIdx];
      houses.push({
        house: h,
        roman: ROMAN_HOUSES[h - 1],
        signIndex: signIdx,
        signName: signObj.name,
        cuspLonDeg: signObj.startDeg,
        midLonDeg: signObj.startDeg + 15,
        isAngular: h === 1 || h === 4 || h === 7 || h === 10,
      });
    }
  }

  // Spread planets cleanly inside their rings (zero stellium overlap!)
  const innerBodiesRaw = resolvedRingMode === "live" ? live.bodies : natal.bodies;
  const outerBodiesRaw = resolvedRingMode === "biwheel" ? live.bodies : [];

  // Attach Whole-Sign house number to live bodies when houses are active
  const tagHouse = (b) => {
    if (!hasHouses || risingSignIndex === null) return { ...b, house: null };
    return {
      ...b,
      house: ((b.signIndex - risingSignIndex + 12) % 12) + 1,
    };
  };

  const innerBodies = spreadWheelAngles(innerBodiesRaw.map(tagHouse), 13.6, 20.0);
  const outerBodies = spreadWheelAngles(outerBodiesRaw.map(tagHouse), 12.6, 18.5);

  // Compute aspects strictly via Law 3 & Law 4 (`findCompassAspectForDelta` in compass-engine.js)
  // Include verified ASC, DSC, MC & IC angles in ALL modes (omitted honestly on Noon Charts!)
  const activeAngleList = activeAngles
    ? [activeAngles.asc, activeAngles.dsc, activeAngles.mc, activeAngles.ic].filter(Boolean)
    : [];
  let aspects = [];
  if (resolvedRingMode === "biwheel") {
    const innerAspectPool = [...innerBodies, ...activeAngleList];
    aspects = computeWheelAspects(outerBodies, innerAspectPool, { filter: effFilter, maxCount: 128 });
  } else if (resolvedRingMode === "natal") {
    const aspectPool = [...innerBodies, ...activeAngleList];
    aspects = computeWheelAspects(aspectPool, null, { filter: effFilter, maxCount: 128 });
  } else {
    const liveAspectPool = [...innerBodies, ...activeAngleList];
    aspects = computeWheelAspects(liveAspectPool, null, { filter: effFilter, maxCount: 128 });
  }

  const effTimeUnknown = resolvedRingMode !== "live"
    ? Boolean(natalChart?.timeUnknown)
    : Boolean(isBirthSkyState && natalChart?.timeUnknown);

  return {
    version: NATAL_WHEEL_VERSION,
    ringMode: resolvedRingMode,
    requestedRingMode: effRingMode,
    aspectFilter: effFilter,
    overlayMode: Boolean(overlayMode),
    presetId: String(presetId || "ASA_SMITH_1850"),
    isLightPaper,
    timeUnknown: effTimeUnknown,
    hasHouses,
    anchorLonDeg,
    risingSignIndex,
    angles: activeAngles,
    houses,
    innerBodies,
    outerBodies,
    aspects,
    selectedBodyId: selectedBodyId || null,
    selectedAspectId: selectedAspectId || null,
    selectedSignIndex: toFiniteNumberOrNull(selectedSignIndex),
    profileLabel: String(profileLabel || "").trim(),
    observationLabel: String(observationLabel || "").trim(),
  };
}

/**
 * Construct an SVG arc path along circle `(cx, cy, r)` from `startLon` to `endLon`
 * advancing counter-clockwise (increasing zodiac longitude) or reversed for bottom upright text.
 */
function buildZodiacTextArcPath(cx, cy, r, startLon, endLon, anchorLon) {
  const midLon = strictMod360(startLon + 15);
  const midPt = lonToWheelPoint(cx, cy, r, midLon, anchorLon);
  const isBottomHalf = midPt && midPt.y > cy + 12;

  if (isBottomHalf) {
    // Left-to-right upright reading along lower rim (startLon -> endLon counter-clockwise goes L->R on bottom!)
    const p1 = lonToWheelPoint(cx, cy, r, startLon + 1.5, anchorLon);
    const p2 = lonToWheelPoint(cx, cy, r, endLon - 1.5, anchorLon);
    return `M ${fmt(p1.x)} ${fmt(p1.y)} A ${fmt(r)} ${fmt(r)} 0 0 0 ${fmt(p2.x)} ${fmt(p2.y)}`;
  }
  // Left-to-right upright reading along upper rim (endLon -> startLon clockwise goes L->R on top!)
  const p1 = lonToWheelPoint(cx, cy, r, endLon - 1.5, anchorLon);
  const p2 = lonToWheelPoint(cx, cy, r, startLon + 1.5, anchorLon);
  return `M ${fmt(p1.x)} ${fmt(p1.y)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(p2.x)} ${fmt(p2.y)}`;
}

function buildAnnulusSectorPath(cx, cy, rInner, rOuter, startLon, spanDeg, anchorLon) {
  const endLon = strictMod360(startLon + spanDeg);
  const pOut1 = lonToWheelPoint(cx, cy, rOuter, startLon, anchorLon);
  const pOut2 = lonToWheelPoint(cx, cy, rOuter, endLon, anchorLon);
  const pIn2 = lonToWheelPoint(cx, cy, rInner, endLon, anchorLon);
  const pIn1 = lonToWheelPoint(cx, cy, rInner, startLon, anchorLon);
  const largeArc = spanDeg > 180 ? 1 : 0;
  return [
    `M ${fmt(pOut1.x)} ${fmt(pOut1.y)}`,
    `A ${fmt(rOuter)} ${fmt(rOuter)} 0 ${largeArc} 0 ${fmt(pOut2.x)} ${fmt(pOut2.y)}`,
    `L ${fmt(pIn2.x)} ${fmt(pIn2.y)}`,
    `A ${fmt(rInner)} ${fmt(rInner)} 0 ${largeArc} 1 ${fmt(pIn1.x)} ${fmt(pIn1.y)}`,
    "Z",
  ].join(" ");
}

function computeBodyDegPos(body, { cx, cy, rMedallion, rTickInner, rChordRim, anchorLon, axisLons = [], isLiveRing = false, compactLabels = false }) {
  let degLon = body.displayLon;
  for (let ai = 0; ai < axisLons.length; ai += 1) {
    const ax = axisLons[ai];
    const diff = ((degLon - ax + 540) % 360) - 180;
    if (Math.abs(diff) < 5.0) {
      degLon = strictMod360(ax + (diff >= 0 ? 6.2 : -6.2));
      break;
    }
  }
  const degAngleRad = lonToWheelPoint(cx, cy, rMedallion, degLon, anchorLon).rad;
  const horizFactor = Math.abs(Math.cos(degAngleRad));
  const degRadius = isLiveRing
    ? Math.min(rTickInner - 7, rMedallion + (compactLabels ? 27 : 25) + horizFactor * (compactLabels ? 5 : 9))
    : Math.max(rChordRim + 11, rMedallion - (compactLabels ? 30 : 28) - horizFactor * (compactLabels ? 4 : 7));
  return lonToWheelPoint(cx, cy, degRadius, degLon, anchorLon);
}

function renderBodyMedallion(body, {
  cx,
  cy,
  rMedallion,
  rTickOuter,
  rTickInner,
  rChordRim,
  anchorLon,
  axisLons = [],
  isLightPaper,
  isSelected,
  isDimmed,
  isLiveRing,
  isBiWheel = false,
  compactLabels = false,
}) {
  const pos = lonToWheelPoint(cx, cy, rMedallion, body.displayLon, anchorLon);
  const trueTickOut = lonToWheelPoint(cx, cy, rTickOuter, body.eclLonDeg, anchorLon);
  const trueTickIn = lonToWheelPoint(cx, cy, rTickInner, body.eclLonDeg, anchorLon);
  const chordPt = lonToWheelPoint(cx, cy, rChordRim, body.eclLonDeg, anchorLon);
  if (!pos || !trueTickOut || !trueTickIn || !chordPt) return "";

  const planetHex = getCanonicalPlanetColor(body.name, isLightPaper);
  const canonKey = normalizeCanonicalBodyName(body.name);
  const sigilPaths = CANONICAL_SIGIL_PATHS_24[canonKey] || CANONICAL_SIGIL_PATHS_24.Sun;
  const medSize = compactLabels
    ? (isLiveRing ? 33 : 38)
    : (isLiveRing ? 32 : 36);
  const half = medSize * 0.5;
  const sigilScale = (medSize * 0.68) / 24;
  const sigilOff = -(medSize * 0.68) * 0.5;

  const degPos = computeBodyDegPos(body, {
    cx,
    cy,
    rMedallion,
    rTickInner,
    rChordRim,
    anchorLon,
    axisLons,
    isLiveRing,
    compactLabels,
  });
  const degText = compactLabels
    ? `${body.wholeDeg}\u00b0`
    : `${body.wholeDeg}\u00b0${String(body.arcMin).padStart(2, "0")}'`;

  const stateCls = [
    "nw-planet-node",
    isLiveRing ? "nw-planet-node--live" : "nw-planet-node--natal",
    isSelected ? "is-selected" : "",
    isDimmed ? "is-dimmed" : "",
    body.isRetrograde ? "is-rx" : "",
  ].filter(Boolean).join(" ");

  // Delicate brass leader connecting exact degree tick on protractor to spread medallion
  const leaderElbow = lonToWheelPoint(cx, cy, rTickInner - 5, body.eclLonDeg, anchorLon);
  const leaderPath = `M ${fmt(trueTickIn.x)} ${fmt(trueTickIn.y)} Q ${fmt(leaderElbow.x)} ${fmt(leaderElbow.y)} ${fmt(pos.x)} ${fmt(pos.y)}`;

  // In Bi-Wheel mode, subtly trace outer transit planet down to its sanctum chord dot so endpoints are unmistakable!
  const transitSpoke = (isBiWheel && isLiveRing)
    ? `<line class="nw-transit-spoke" x1="${fmt(pos.x)}" y1="${fmt(pos.y)}" x2="${fmt(chordPt.x)}" y2="${fmt(chordPt.y)}" stroke="${planetHex}" stroke-width="${isSelected ? "1.1" : "0.55"}" stroke-opacity="${isSelected ? "0.62" : "0.14"}"/>`
    : "";

  const frameSvg = isLiveRing
    ? `<circle cx="0" cy="0" r="${fmt(half)}" class="nw-med-well nw-med-well--live"/>` +
      `<circle cx="0" cy="0" r="${fmt(half - 2.6)}" fill="none" stroke="${planetHex}" stroke-width="0.9" stroke-opacity="0.72"/>` +
      (isSelected ? `<circle cx="0" cy="0" r="${fmt(half + 4.5)}" fill="none" stroke="${planetHex}" stroke-width="1.2" stroke-dasharray="3 2.5" opacity="0.9"/>` : "")
    : `<polygon points="0,${fmt(-half - 2.2)} ${fmt(half + 2.2)},0 0,${fmt(half + 2.2)} ${fmt(-half - 2.2)},0" class="nw-med-well nw-med-well--natal"/>` +
      `<polygon points="0,${fmt(-half + 1.5)} ${fmt(half - 1.5)},0 0,${fmt(half - 1.5)} ${fmt(-half + 1.5)},0" fill="none" stroke="${planetHex}" stroke-width="0.8" stroke-opacity="0.58"/>` +
      (isSelected ? `<polygon points="0,${fmt(-half - 6.2)} ${fmt(half + 6.2)},0 0,${fmt(half + 6.2)} ${fmt(-half - 6.2)},0" fill="none" stroke="${planetHex}" stroke-width="1.2" opacity="0.92"/>` : "");

  // Place R badge radially OPPOSITE the degree label (inward for outer ring, outward for inner ring) -> ZERO R-badge overlap!
  const rxRadialOffset = isLiveRing ? -(half + 3.2) : (half + 3.8);
  const rxAngleRad = pos.rad + 0.42;
  const rxLocalX = Math.cos(rxAngleRad) * rxRadialOffset;
  const rxLocalY = Math.sin(rxAngleRad) * rxRadialOffset;
  const rxBadge = body.isRetrograde
    ? `<g class="nw-rx-tag" transform="translate(${fmt(rxLocalX)}, ${fmt(rxLocalY)})">
         <circle cx="0" cy="0" r="6.2" class="nw-rx-well"/>
         <text x="0" y="2.6" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.2" font-weight="700" class="nw-rx-txt">R</text>
       </g>`
    : "";

  const houseStr = body.house ? ` · House ${ROMAN_HOUSES[body.house - 1] || body.house}` : "";
  const aria = `${isLiveRing ? "Live " : "Natal "}${body.displayName}: ${body.degFormatted} ${body.signName}${houseStr}${body.isRetrograde ? " (Retrograde)" : ""}`;

  return `<g class="${stateCls}" role="button" tabindex="0" aria-label="${esc(aria)}" data-nw-body-id="${esc(body.id)}" data-nw-body-name="${esc(body.name)}" data-nw-ring="${isLiveRing ? "live" : "natal"}" data-nw-lon="${body.eclLonDeg.toFixed(4)}">
    <line class="nw-degree-tick" x1="${fmt(trueTickOut.x)}" y1="${fmt(trueTickOut.y)}" x2="${fmt(trueTickIn.x)}" y2="${fmt(trueTickIn.y)}" stroke="${planetHex}" stroke-width="${isSelected ? "2.1" : "1.4"}" stroke-opacity="${isSelected ? "1" : "0.86"}"/>
    <path class="nw-leader-hair" d="${leaderPath}" fill="none" stroke="${planetHex}" stroke-width="${isSelected ? "1.05" : "0.7"}" stroke-opacity="${isSelected ? "0.78" : "0.34"}"/>
    ${transitSpoke}
    <circle class="nw-chord-anchor" cx="${fmt(chordPt.x)}" cy="${fmt(chordPt.y)}" r="${isSelected ? "3.6" : "2.3"}" fill="${planetHex}" opacity="${isSelected ? "1" : "0.78"}"/>
    <g class="nw-medallion" transform="translate(${fmt(pos.x)}, ${fmt(pos.y)})">
      ${frameSvg}
      <g transform="translate(${fmt(sigilOff)}, ${fmt(sigilOff)}) scale(${sigilScale.toFixed(4)})" style="color:${planetHex}">${sigilPaths}</g>
      ${rxBadge}
    </g>
    <text class="nw-deg-label" x="${fmt(degPos.x)}" y="${fmt(degPos.y + 3.6)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="${compactLabels ? "16.5" : (isLiveRing ? "10.6" : "11.4")}" fill="${planetHex}">${esc(degText)}</text>
  </g>`;
}

/**
 * Render the museum-grade 1000×1000 engraved Esoteric Natal Wheel SVG from a built model.
 */
export function renderNatalWheelSvg(model, { compact = false } = {}) {
  if (!model || typeof model !== "object") return "";

  const isBiWheel = model.ringMode === "biwheel";
  const isOverlay = Boolean(model.overlayMode);
  const anchorLon = model.anchorLonDeg ?? 0;

  // Ring Radii calibrated to fit cleanly inside the 1000x1000 sky circle aperture
  const R_BEZEL_OUT = 492;
  const R_BEZEL_IN = 485;
  const R_ZOD_OUT = 472;
  const R_ZOD_TEXT = 448;
  const R_ZOD_GLYPH = 423;
  const R_ZOD_IN = 406;
  const R_DEG_TICK_IN = 398;

  // Ring layout adapts cleanly between Bi-Wheel (2 planetary rings) and Single Radix/Live (1 spacious ring)
  const R_OUTER_PLANET = isBiWheel ? (compact ? 355 : 358) : 0;
  const R_HOUSE_OUT = isBiWheel ? 324 : 396;
  const R_HOUSE_MID = isBiWheel ? 309 : 380;
  const R_HOUSE_IN = isBiWheel ? 294 : 364;
  const R_INNER_PLANET = isBiWheel ? 256 : 312;
  const R_SANCTUM = isBiWheel ? 202 : 244;

  const dialGradId = uid("dial");
  const haloMaskGradId = uid("halo-mask");
  const sanctumGradId = uid("sanctum");
  const glowId = uid("glow");

  // 1. 360° Astronomical Vernier Protractor Ticks (1° / 5° / 10° / 30°)
  const vernierTicks = [];
  for (let deg = 0; deg < 360; deg += 1) {
    const isSign = deg % 30 === 0;
    const isDecan = deg % 10 === 0;
    const isFive = deg % 5 === 0;
    if (compact && !isFive) continue;
    const rOut = R_ZOD_IN;
    const rIn = isSign
      ? R_DEG_TICK_IN - 4
      : isDecan
        ? R_DEG_TICK_IN
        : isFive
          ? R_ZOD_IN - 6.2
          : R_ZOD_IN - 3.3;
    const p1 = lonToWheelPoint(CX, CY, rIn, deg, anchorLon);
    const p2 = lonToWheelPoint(CX, CY, rOut, deg, anchorLon);
    vernierTicks.push(
      `<line x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" class="nw-tick ${isSign ? "nw-tick--sign" : isDecan ? "nw-tick--decan" : isFive ? "nw-tick--five" : "nw-tick--one"}"/>`
    );
  }

  // 2. 12 Engraved Zodiac Sectors (curved arched names, bespoke vector glyphs, alchemical elements)
  const textArcDefs = [];
  const zodiacSectors = [];
  for (let i = 0; i < 12; i += 1) {
    const sign = ZODIAC_SIGNS[i];
    const startLon = sign.startDeg;
    const endLon = startLon + 30;
    const arcId = uid(`sign-arc-${i}`);
    const isSelectedSign = model.selectedSignIndex === i;

    textArcDefs.push(
      `<path id="${arcId}" d="${buildZodiacTextArcPath(CX, CY, R_ZOD_TEXT, startLon, endLon, anchorLon)}"/>`
    );

    const sectorPath = buildAnnulusSectorPath(CX, CY, R_ZOD_IN, R_ZOD_OUT, startLon, 30, anchorLon);
    const divOut = lonToWheelPoint(CX, CY, R_BEZEL_IN, startLon, anchorLon);
    const divIn = lonToWheelPoint(CX, CY, R_ZOD_IN, startLon, anchorLon);
    const glyphPt = lonToWheelPoint(CX, CY, R_ZOD_GLYPH, startLon + 15, anchorLon);
    const signGlyphScale = (compact ? 25.5 : 23.5) / 24;
    const signGlyphOff = -(compact ? 25.5 : 23.5) * 0.5;

    zodiacSectors.push(`
      <g class="nw-sign-sector nw-sign-sector--${sign.element.toLowerCase()}${isSelectedSign ? " is-selected" : ""}" role="button" tabindex="0" aria-label="${esc(sign.name)} (${esc(sign.element)} · ${esc(sign.modality)})" data-nw-sign-index="${i}" data-nw-sign-name="${esc(sign.name)}">
        <path class="nw-sign-fill" d="${sectorPath}"/>
        <line class="nw-sign-divider" x1="${fmt(divIn.x)}" y1="${fmt(divIn.y)}" x2="${fmt(divOut.x)}" y2="${fmt(divOut.y)}"/>
        <text class="nw-sign-name" font-family="${FONT_SERIF}" dy="4">
          <textPath href="#${arcId}" startOffset="50%" text-anchor="middle">${esc(sign.name.toUpperCase())}</textPath>
        </text>
        <g class="nw-sign-glyph" transform="translate(${fmt(glyphPt.x + signGlyphOff)}, ${fmt(glyphPt.y + signGlyphOff)}) scale(${signGlyphScale.toFixed(4)})">
          ${ZODIAC_PATHS_24[sign.name] || ""}
        </g>
      </g>
    `);
  }

  // 3. Whole-Sign 12 Houses (strictly omitted on Noon Charts — Law 1 / Noon-Chart Honesty!)
  const houseAxisLons = model.hasHouses && model.angles
    ? Object.values(model.angles).map((a) => toFiniteNumberOrNull(a?.eclLonDeg)).filter((v) => v !== null)
    : [];
  const houseMarkup = [];
  if (model.hasHouses && model.houses.length === 12) {
    for (const h of model.houses) {
      const pOut = lonToWheelPoint(CX, CY, R_HOUSE_OUT, h.cuspLonDeg, anchorLon);
      const pIn = lonToWheelPoint(CX, CY, R_SANCTUM, h.cuspLonDeg, anchorLon);
      // Smart axis avoidance: nudge Roman numeral cleanly off ASC/DSC/MC/IC axis so the solid line never strikes through I or VII!
      let romanLon = h.midLonDeg;
      for (const axLon of houseAxisLons) {
        let diff = ((romanLon - axLon + 540) % 360) - 180;
        if (Math.abs(diff) < 4.5) {
          romanLon = strictMod360(axLon + (diff >= 0 ? 5.8 : -5.8));
          break;
        }
      }
      const midPt = lonToWheelPoint(CX, CY, R_HOUSE_MID, romanLon, anchorLon);
      houseMarkup.push(`
        <g class="nw-house-sector${h.isAngular ? " is-angular" : ""}" data-nw-house="${h.house}" data-nw-sign-name="${esc(h.signName)}">
          <line class="nw-house-cusp${h.isAngular ? " nw-house-cusp--angular" : ""}" x1="${fmt(pIn.x)}" y1="${fmt(pIn.y)}" x2="${fmt(pOut.x)}" y2="${fmt(pOut.y)}"/>
          <text class="nw-house-roman${h.isAngular ? " is-angular" : ""}" x="${fmt(midPt.x)}" y="${fmt(midPt.y + 4.2)}" text-anchor="middle" font-family="${FONT_SERIF}">${h.roman}</text>
        </g>
      `);
    }
  }

  // 4. Cardinal Angles Axes (ASC-DSC Horizon & true geometric MC-IC Meridian) or Honest Noon Anchor
  let anglesMarkup = "";
  const angleTopTagsMarkup = [];
  const outerRingBodiesForAngles = isBiWheel ? model.outerBodies : model.innerBodies;
  if (model.hasHouses && model.angles?.asc) {
    const { asc, dsc, mc, ic } = model.angles;
    const renderAxis = (angleObj, isHorizon) => {
      if (!angleObj) return "";
      const pRim = lonToWheelPoint(CX, CY, R_BEZEL_OUT + 4, angleObj.eclLonDeg, anchorLon);
      const pZodOut = lonToWheelPoint(CX, CY, R_ZOD_OUT, angleObj.eclLonDeg, anchorLon);
      const pZodIn = lonToWheelPoint(CX, CY, R_ZOD_IN, angleObj.eclLonDeg, anchorLon);
      const pInner = lonToWheelPoint(CX, CY, R_SANCTUM, angleObj.eclLonDeg, anchorLon);
      const pSpearBase = lonToWheelPoint(CX, CY, R_ZOD_OUT + 3, angleObj.eclLonDeg, anchorLon);
      const pBadge = lonToWheelPoint(CX, CY, R_ZOD_IN - 1, angleObj.eclLonDeg, anchorLon);
      const rad = pRim.rad;
      const nx = -Math.sin(rad);
      const ny = Math.cos(rad);
      const spearTip = lonToWheelPoint(CX, CY, R_BEZEL_OUT + 14, angleObj.eclLonDeg, anchorLon);
      const spearLeft = { x: pSpearBase.x + nx * 5.2, y: pSpearBase.y + ny * 5.2 };
      const spearRight = { x: pSpearBase.x - nx * 5.2, y: pSpearBase.y - ny * 5.2 };
      const isSelected = model.selectedBodyId === angleObj.id;

      // Smart directional anchor + multi-candidate outer-planet & degree-label collision avoidance so ASC/DSC/MC/IC NEVER collide!
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);
      let lblPt;
      let lblAnchor = "middle";
      let lblDy = 3.8;
      if (isOverlay) {
        // Compute exact rendered outer medallion & axis-dodged degree-label obstacle positions so ASC/DSC/MC/IC NEVER collide!
        const obstacles = [];
        const rObsMed = isBiWheel ? R_OUTER_PLANET : R_INNER_PLANET;
        for (const ob of outerRingBodiesForAngles) {
          const mp = lonToWheelPoint(CX, CY, rObsMed, ob.displayLon, anchorLon);
          obstacles.push({ x: mp.x, y: mp.y, r: compact ? 23 : 22 });
          const dp = computeBodyDegPos(ob, {
            cx: CX,
            cy: CY,
            rMedallion: rObsMed,
            rTickInner: R_DEG_TICK_IN,
            rChordRim: R_SANCTUM,
            anchorLon,
            axisLons: houseAxisLons,
            isLiveRing: isBiWheel || model.ringMode === "live",
            compactLabels: compact,
          });
          obstacles.push({ x: dp.x, y: dp.y, r: compact ? 22 : 26 });
        }
        const candLons = [0, -7.5, 7.5, -14.5, 14.5, -21, 21];
        const candRs = [R_ZOD_IN - 12, R_ZOD_IN - 22];
        let bestPt = lonToWheelPoint(CX, CY, R_ZOD_IN - 12, angleObj.eclLonDeg, anchorLon);
        let bestClear = -Infinity;
        for (const cr of candRs) {
          for (const dLon of candLons) {
            const cand = lonToWheelPoint(CX, CY, cr, strictMod360(angleObj.eclLonDeg + dLon), anchorLon);
            const textCenterX = cosA < -0.5 ? cand.x + 18 : (cosA > 0.5 ? cand.x - 18 : cand.x);
            let minClr = Infinity;
            for (const o of obstacles) {
              minClr = Math.min(minClr, Math.hypot(textCenterX - o.x, cand.y - o.y) - o.r);
            }
            const score = (minClr >= 14 ? 100 - Math.abs(dLon) * 0.8 : minClr) - (cr === candRs[1] ? 2.5 : 0);
            if (score > bestClear) {
              bestClear = score;
              bestPt = cand;
            }
          }
        }
        lblPt = bestPt;
        if (cosA < -0.5) { lblAnchor = "start"; lblDy = 3.5; }
        else if (cosA > 0.5) { lblAnchor = "end"; lblDy = 3.5; }
        else if (sinA < -0.5) lblDy = 9.5;
        else if (sinA > 0.5) lblDy = -3.5;
      } else if (cosA < -0.5) {
        lblPt = lonToWheelPoint(CX, CY, R_BEZEL_OUT + 19, angleObj.eclLonDeg, anchorLon);
        lblAnchor = "end";
      } else if (cosA > 0.5) {
        lblPt = lonToWheelPoint(CX, CY, R_BEZEL_OUT + 19, angleObj.eclLonDeg, anchorLon);
        lblAnchor = "start";
      } else if (sinA < -0.5) {
        lblPt = lonToWheelPoint(CX, CY, R_BEZEL_OUT + 22, angleObj.eclLonDeg, anchorLon);
        lblDy = 2.0;
      } else {
        lblPt = lonToWheelPoint(CX, CY, R_BEZEL_OUT + 25, angleObj.eclLonDeg, anchorLon);
        lblDy = 5.5;
      }
      const angleTagText = (compact && isOverlay)
        ? angleObj.shortLabel
        : `${angleObj.shortLabel} ${angleObj.wholeDeg}\u00b0`;

      // Render angle tag in topmost SVG pass above medallions so NO planet glyph can ever slice or truncate ASC/DSC/MC/IC!
      angleTopTagsMarkup.push(`
        <g class="nw-angle-axis nw-angle-axis--tag ${isHorizon ? "nw-angle-axis--horizon" : "nw-angle-axis--meridian"}${isSelected ? " is-selected" : ""}" role="button" tabindex="-1" aria-hidden="true" data-nw-body-id="${esc(angleObj.id)}" data-nw-body-name="${esc(angleObj.name)}" data-nw-ring="${angleObj.ring}" data-nw-lon="${angleObj.eclLonDeg.toFixed(4)}">
          <text class="nw-angle-tag${isOverlay ? " nw-angle-tag--overlay" : ""}" x="${fmt(lblPt.x)}" y="${fmt(lblPt.y + lblDy)}" text-anchor="${lblAnchor}" font-family="${FONT_SERIF}">${angleTagText}</text>
        </g>
      `);
      return `
        <g class="nw-angle-axis ${isHorizon ? "nw-angle-axis--horizon" : "nw-angle-axis--meridian"}${isSelected ? " is-selected" : ""}" role="button" tabindex="0" aria-label="${esc(`${angleObj.displayName} ${angleObj.degFormatted} ${angleObj.signName}`)}" data-nw-body-id="${esc(angleObj.id)}" data-nw-body-name="${esc(angleObj.name)}" data-nw-ring="${angleObj.ring}" data-nw-lon="${angleObj.eclLonDeg.toFixed(4)}">
          <line class="nw-angle-line" x1="${fmt(pInner.x)}" y1="${fmt(pInner.y)}" x2="${fmt(pZodIn.x)}" y2="${fmt(pZodIn.y)}"/>
          <line class="nw-angle-line nw-angle-line--outer" x1="${fmt(pZodOut.x)}" y1="${fmt(pZodOut.y)}" x2="${fmt(pRim.x)}" y2="${fmt(pRim.y)}"/>
          <polygon class="nw-angle-spear" points="${fmt(spearTip.x)},${fmt(spearTip.y)} ${fmt(spearLeft.x)},${fmt(spearLeft.y)} ${fmt(spearRight.x)},${fmt(spearRight.y)}"/>
          <circle class="nw-angle-dot" cx="${fmt(pBadge.x)}" cy="${fmt(pBadge.y)}" r="3.1"/>
        </g>
      `;
    };
    anglesMarkup = `
      <g class="nw-angles-layer">
        ${renderAxis(asc, true)}
        ${renderAxis(dsc, true)}
        ${renderAxis(mc, false)}
        ${renderAxis(ic, false)}
      </g>
    `;
  } else if (model.timeUnknown) {
    // Tuck 0° Aries / Noon Chart anchor neatly inside the vernier collar so it never crowds the left Reading panel scrollbar on 1280px/1440px laptops!
    const pAriesOut = lonToWheelPoint(CX, CY, R_BEZEL_OUT + 8, 0, anchorLon);
    const pAriesZodOut = lonToWheelPoint(CX, CY, R_ZOD_OUT, 0, anchorLon);
    const pAriesLbl = lonToWheelPoint(CX, CY, R_ZOD_IN - 12, 0, anchorLon);
    anglesMarkup = `
      <g class="nw-angles-layer nw-angles-layer--noon">
        <line class="nw-noon-anchor-line" x1="${fmt(pAriesZodOut.x)}" y1="${fmt(pAriesZodOut.y)}" x2="${fmt(pAriesOut.x)}" y2="${fmt(pAriesOut.y)}"/>
        <text class="nw-noon-anchor-text" x="${fmt(pAriesLbl.x)}" y="${fmt(pAriesLbl.y - 4)}" text-anchor="start" font-family="${FONT_SERIF}">0\u00b0 Aries</text>
        <text class="nw-noon-anchor-text" x="${fmt(pAriesLbl.x)}" y="${fmt(pAriesLbl.y + 10)}" text-anchor="start" font-family="${FONT_SERIF}">Noon Chart</text>
      </g>
    `;
  }

  // 5. Sacred Geometry Aspect Sanctum (chords strictly from COMPASS_ASPECTS!)
  // Validate selection against currently active bodies & aspects so switching filters/modes NEVER blacks out the wheel!
  const activeBodyIdSet = new Set([
    ...model.innerBodies.map((b) => b.id),
    ...model.outerBodies.map((b) => b.id),
    ...(model.angles ? Object.values(model.angles).filter(Boolean).map((a) => a.id) : []),
  ]);
  const effSelectedBodyId = model.selectedBodyId && activeBodyIdSet.has(model.selectedBodyId)
    ? model.selectedBodyId
    : null;
  const effSelectedAspectId = model.selectedAspectId && model.aspects.some((a) => a.id === model.selectedAspectId)
    ? model.selectedAspectId
    : null;
  const hasSelection = Boolean(effSelectedBodyId || effSelectedAspectId || model.selectedSignIndex !== null);
  const connectedBodyIds = new Set();
  if (effSelectedBodyId) connectedBodyIds.add(effSelectedBodyId);
  if (model.selectedSignIndex !== null) {
    for (const b of [...model.innerBodies, ...model.outerBodies]) {
      if (b.signIndex === model.selectedSignIndex) connectedBodyIds.add(b.id);
    }
  }

  // Mirror axis counterpart lookup so clicking DSC or IC lights up opposing ASC/MC axis aspects too (never a dead click!)
  const selectedAxisCounterpartId = (() => {
    const sid = effSelectedBodyId;
    if (!sid) return null;
    if (sid.endsWith(":Descendant")) return sid.replace(":Descendant", ":Ascendant");
    if (sid.endsWith(":IC")) return sid.replace(":IC", ":Midheaven");
    return null;
  })();

  const placedBadges = [];
  const aspectBadgesMarkup = [];
  const aspectChordsMarkup = model.aspects
    .map((asp) => {
      const p1 = lonToWheelPoint(CX, CY, R_SANCTUM, asp.a.eclLonDeg, anchorLon);
      const p2 = lonToWheelPoint(CX, CY, R_SANCTUM, asp.b.eclLonDeg, anchorLon);
      if (!p1 || !p2) return "";

      const touchesSelectedBody = Boolean(
        effSelectedBodyId && (
          asp.a.id === effSelectedBodyId
          || asp.b.id === effSelectedBodyId
          || (selectedAxisCounterpartId && asp.aspectName === "Opposition" && (asp.a.id === selectedAxisCounterpartId || asp.b.id === selectedAxisCounterpartId))
        )
      );
      const touchesSelectedSign = Boolean(
        model.selectedSignIndex !== null
        && (asp.a.signIndex === model.selectedSignIndex || asp.b.signIndex === model.selectedSignIndex)
      );
      const isSelectedAspect = Boolean(effSelectedAspectId && asp.id === effSelectedAspectId);
      const isLit = isSelectedAspect || touchesSelectedBody || touchesSelectedSign;
      const isDimmed = hasSelection && !isLit;
      if (isLit) {
        connectedBodyIds.add(asp.a.id);
        connectedBodyIds.add(asp.b.id);
      }

      const tightness = Math.max(0.12, Math.min(1, 1 - asp.orbDeg / (asp.maxOrb + 0.5)));
      const baseOp = isOverlay ? (0.20 + tightness * 0.56) : (0.18 + tightness * 0.68);
      const chordOp = isLit ? 0.98 : (isDimmed ? 0.08 : baseOp);
      const strokeW = isLit ? 2.4 : (asp.major ? (0.95 + tightness * 1.0) : 0.8);

      const dashAttr = asp.aspectName === "Sextile"
        ? ' stroke-dasharray="8 4.5"'
        : asp.aspectName === "Opposition"
          ? ' stroke-dasharray="12 3.5 2.5 3.5"'
          : !asp.major
            ? ' stroke-dasharray="2.4 4.2"'
            : "";

      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const showMidBadge = !compact && dist > 95 && (isLit || (!hasSelection && asp.major && asp.orbDeg <= 2.2));

      const chordCls = `nw-aspect-chord nw-aspect-chord--${asp.tone}${asp.major ? " is-major" : " is-minor"}${isLit ? " is-selected" : ""}${isDimmed ? " is-dimmed" : ""}`;
      const label = `${asp.a.displayName} ${asp.aspectName} ${asp.b.displayName} (${asp.angleDeg}\u00b0 \u00b7 ${asp.orbDeg.toFixed(1)}\u00b0 orb)`;

      // Conjunction renders a collision-free 2D spiral-fanned engraved ☌ medallion (covers full 8° orb at both R=202 and R=244!)
      if (asp.aspectName === "Conjunction" && dist < 46) {
        const conjLon = asp.a.eclLonDeg;
        const radialTiers = [0, 1, 2, 3, 4, 5];
        const tanOffsets = [0, -7.2, 7.2, -14.4, 14.4, -21.6, 21.6];
        let badgePt = lonToWheelPoint(CX, CY, R_SANCTUM - 14, conjLon, anchorLon);
        let placed = false;
        for (const tier of radialTiers) {
          const candR = R_SANCTUM - 14 - tier * 21;
          if (candR < 42) break;
          for (const dAng of tanOffsets) {
            const cand = lonToWheelPoint(CX, CY, candR, strictMod360(conjLon + dAng), anchorLon);
            const ok = placedBadges.every((p) => Math.hypot(p.x - cand.x, p.y - cand.y) >= 22.5);
            if (ok) {
              badgePt = cand;
              placed = true;
              break;
            }
          }
          if (placed) break;
        }
        placedBadges.push({ x: badgePt.x, y: badgePt.y });
        aspectBadgesMarkup.push(`
          <g class="${chordCls}" role="button" tabindex="0" aria-label="${esc(label)}" data-nw-aspect-id="${esc(asp.id)}" data-nw-aspect-a="${esc(asp.a.id)}" data-nw-aspect-b="${esc(asp.b.id)}" data-nw-aspect-name="${esc(asp.aspectName)}" data-nw-orb="${asp.orbDeg.toFixed(2)}">
            <line class="nw-chord-core" x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(badgePt.x)}" y2="${fmt(badgePt.y)}" stroke-width="0.9" opacity="${chordOp.toFixed(2)}"/>
            <line class="nw-chord-core" x1="${fmt(p2.x)}" y1="${fmt(p2.y)}" x2="${fmt(badgePt.x)}" y2="${fmt(badgePt.y)}" stroke-width="0.9" opacity="${chordOp.toFixed(2)}"/>
            <circle cx="${fmt(badgePt.x)}" cy="${fmt(badgePt.y)}" r="12" fill="transparent" class="nw-chord-hit"/>
            <circle cx="${fmt(badgePt.x)}" cy="${fmt(badgePt.y)}" r="9.8" class="nw-conj-badge-well" opacity="${chordOp.toFixed(2)}"/>
            <text x="${fmt(badgePt.x)}" y="${fmt(badgePt.y + 4.0)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12" class="nw-conj-badge-glyph" opacity="${chordOp.toFixed(2)}">${esc(asp.symbol)}</text>
          </g>
        `);
        return "";
      }

      // Slight graceful quadratic curve toward center for non-opposition chords (gives an esoteric armillary feel!)
      const bend = asp.aspectName === "Opposition" ? 0 : 0.14;
      const ctrlX = midX + (CX - midX) * bend;
      const ctrlY = midY + (CY - midY) * bend;
      const pathD = `M ${fmt(p1.x)} ${fmt(p1.y)} Q ${fmt(ctrlX)} ${fmt(ctrlY)} ${fmt(p2.x)} ${fmt(p2.y)}`;

      if (showMidBadge) {
        // Unified collision solver: keep ALL midpoint & opposition badges strictly clear of Center Rose (r >= 36px) and >= 20px from all other badges!
        const tCands = asp.aspectName === "Opposition"
          ? [0.30, 0.70, 0.24, 0.76, 0.36, 0.64]
          : [0.50, 0.42, 0.58, 0.34, 0.66];
        let chosenPt = null;
        for (const t of tCands) {
          const omt = 1 - t;
          const bx = omt * omt * p1.x + 2 * omt * t * ctrlX + t * t * p2.x;
          const by = omt * omt * p1.y + 2 * omt * t * ctrlY + t * t * p2.y;
          const distCenter = Math.hypot(bx - CX, by - CY);
          if (distCenter < 38) continue;
          const clear = placedBadges.every((p) => Math.hypot(p.x - bx, p.y - by) >= 23);
          if (clear) {
            chosenPt = { x: bx, y: by };
            break;
          }
        }
        if (chosenPt) {
          placedBadges.push(chosenPt);
          aspectBadgesMarkup.push(`
            <g class="nw-chord-badge nw-aspect-chord--${asp.tone}${isLit ? " is-selected" : ""}${isDimmed ? " is-dimmed" : ""}" transform="translate(${fmt(chosenPt.x)}, ${fmt(chosenPt.y)})" style="pointer-events:none">
              <circle cx="0" cy="0" r="11" class="nw-chord-badge-well"/>
              <text x="0" y="4.2" text-anchor="middle" font-family="${FONT_SERIF}" font-size="13" class="nw-chord-badge-glyph">${esc(asp.symbol)}</text>
            </g>
          `);
        }
      }

      return `
        <g class="${chordCls}" role="button" tabindex="0" aria-label="${esc(label)}" data-nw-aspect-id="${esc(asp.id)}" data-nw-aspect-a="${esc(asp.a.id)}" data-nw-aspect-b="${esc(asp.b.id)}" data-nw-aspect-name="${esc(asp.aspectName)}" data-nw-orb="${asp.orbDeg.toFixed(2)}">
          <path class="nw-chord-hit" d="${pathD}" fill="none" stroke="transparent" stroke-width="${isOverlay ? "7" : "11"}"/>
          ${isLit ? `<path class="nw-chord-aura" d="${pathD}" fill="none" stroke-width="5.2" opacity="0.28" filter="url(#${glowId})"/>` : ""}
          <path class="nw-chord-core" d="${pathD}" fill="none" stroke-width="${fmt(strokeW)}" opacity="${chordOp.toFixed(2)}"${dashAttr}/>
        </g>
      `;
    })
    .join("");

  // 6. Planetary Medallions (inner ring + optional outer live transit ring)
  const axisLons = model.hasHouses && model.angles
    ? Object.values(model.angles).map((a) => toFiniteNumberOrNull(a?.eclLonDeg)).filter((v) => v !== null)
    : [];

  const innerNodesMarkup = model.innerBodies
    .map((body) =>
      renderBodyMedallion(body, {
        cx: CX,
        cy: CY,
        rMedallion: R_INNER_PLANET,
        rTickOuter: isBiWheel ? R_HOUSE_IN : R_ZOD_IN,
        rTickInner: isBiWheel ? R_HOUSE_IN - 9 : R_DEG_TICK_IN,
        rChordRim: R_SANCTUM,
        anchorLon,
        axisLons,
        isLightPaper: model.isLightPaper,
        isSelected: effSelectedBodyId === body.id,
        isDimmed: hasSelection && !connectedBodyIds.has(body.id),
        isLiveRing: model.ringMode === "live",
        isBiWheel,
        compactLabels: compact,
      })
    )
    .join("");

  const outerNodesMarkup = isBiWheel
    ? model.outerBodies
        .map((body) =>
          renderBodyMedallion(body, {
            cx: CX,
            cy: CY,
            rMedallion: R_OUTER_PLANET,
            rTickOuter: R_ZOD_IN,
            rTickInner: R_DEG_TICK_IN,
            rChordRim: R_SANCTUM,
            anchorLon,
            axisLons,
            isLightPaper: model.isLightPaper,
            isSelected: model.selectedBodyId === body.id,
            isDimmed: hasSelection && !connectedBodyIds.has(body.id),
            isLiveRing: true,
            isBiWheel,
            compactLabels: compact,
          })
        )
        .join("")
    : "";

  // 7. Subtle Sacred Geometry Reticle & Central Astrolabe Navel inside Sanctum
  const sacredSpokes = [];
  for (let k = 0; k < 12; k += 1) {
    const p = lonToWheelPoint(CX, CY, R_SANCTUM - 4, k * 30, anchorLon);
    sacredSpokes.push(
      `<line x1="${CX}" y1="${CY}" x2="${fmt(p.x)}" y2="${fmt(p.y)}" class="nw-sacred-ray"/>`
    );
  }
  const cardinalFinials = [0, 90, 180, 270]
    .map((ang) => {
      const r1 = R_BEZEL_OUT + 1;
      const rad = ang * DEG2RAD;
      const x = CX + r1 * Math.cos(rad);
      const y = CY + r1 * Math.sin(rad);
      return `<polygon class="nw-bezel-finial" points="0,-5 4.2,0 0,5 -4.2,0" transform="translate(${fmt(x)}, ${fmt(y)}) rotate(${ang})"/>`;
    })
    .join("");

  const svgClasses = [
    "nw-svg",
    `nw-svg--${model.ringMode}`,
    isOverlay ? "nw-svg--overlay" : "nw-svg--standalone",
    model.isLightPaper ? "nw-svg--light" : "nw-svg--dark",
    compact ? "nw-svg--compact" : "",
  ].filter(Boolean).join(" ");

  return `<svg class="${svgClasses}" viewBox="-52 -52 1104 1104" role="img" aria-label="${esc(`Engraved celestial ${model.ringMode} wheel chart`)}" data-nw-ring-mode="${esc(model.ringMode)}" data-nw-anchor-lon="${anchorLon.toFixed(4)}" data-nw-time-unknown="${model.timeUnknown ? "1" : "0"}">
    <defs>
      <radialGradient id="${dialGradId}" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R_BEZEL_OUT}">
        <stop offset="0%" class="nw-grad-dial-0"/>
        <stop offset="68%" class="nw-grad-dial-1"/>
        <stop offset="100%" class="nw-grad-dial-2"/>
      </radialGradient>
      <radialGradient id="${haloMaskGradId}" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="690">
        <stop offset="0%" class="nw-grad-mask-0" stop-opacity="1"/>
        <stop offset="92%" class="nw-grad-mask-0" stop-opacity="1"/>
        <stop offset="97%" class="nw-grad-mask-0" stop-opacity="0.72"/>
        <stop offset="100%" class="nw-grad-mask-0" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${sanctumGradId}" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R_SANCTUM}">
        <stop offset="0%" class="nw-grad-sanctum-0"/>
        <stop offset="100%" class="nw-grad-sanctum-1"/>
      </radialGradient>
      <filter id="${glowId}" x="-25%" y="-25%" width="150%" height="150%">
        <feGaussianBlur stdDeviation="3.2" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
      ${textArcDefs.join("")}
    </defs>

    <!-- Cotton-rag Engraved Wheel Backing (translucent in Map Overlay, museum dial directly on genuine WebGL cotton-rag paper in Wheel View!) -->
    <circle class="nw-dial-backdrop" cx="${CX}" cy="${CY}" r="${R_BEZEL_OUT}" fill="url(#${dialGradId})"/>

    <!-- Double Engraved Copperplate Outer Bezel & Cardinal Finials -->
    <circle class="nw-ring nw-ring--bezel-out" cx="${CX}" cy="${CY}" r="${R_BEZEL_OUT}" fill="none"/>
    <circle class="nw-ring nw-ring--bezel-in" cx="${CX}" cy="${CY}" r="${R_BEZEL_IN}" fill="none"/>
    <circle class="nw-ring nw-ring--zod-out" cx="${CX}" cy="${CY}" r="${R_ZOD_OUT}" fill="none"/>
    ${cardinalFinials}

    <!-- 12 Engraved Tropical Zodiac Sectors -->
    <g class="nw-zodiac-ring">${zodiacSectors.join("")}</g>

    <!-- Inner Zodiac Rim & 360° Astronomical Vernier Protractor -->
    <circle class="nw-ring nw-ring--zod-in" cx="${CX}" cy="${CY}" r="${R_ZOD_IN}" fill="none"/>
    <circle class="nw-ring nw-ring--vernier-in" cx="${CX}" cy="${CY}" r="${R_DEG_TICK_IN}" fill="none"/>
    <g class="nw-vernier-ticks">${vernierTicks.join("")}</g>

    <!-- Planetary Track Guide Rings -->
    ${isBiWheel ? `<circle class="nw-ring nw-ring--transit-track" cx="${CX}" cy="${CY}" r="${R_OUTER_PLANET}" fill="none"/>` : ""}
    ${model.hasHouses ? `
      <circle class="nw-ring nw-ring--house-out" cx="${CX}" cy="${CY}" r="${R_HOUSE_OUT}" fill="none"/>
      <circle class="nw-ring nw-ring--house-in" cx="${CX}" cy="${CY}" r="${R_HOUSE_IN}" fill="none"/>
      <g class="nw-houses-ring">${houseMarkup.join("")}</g>
    ` : ""}
    <circle class="nw-ring nw-ring--natal-track" cx="${CX}" cy="${CY}" r="${R_INNER_PLANET}" fill="none"/>

    <!-- Inner Sacred Geometry Aspect Sanctum -->
    <circle class="nw-sanctum-bg" cx="${CX}" cy="${CY}" r="${R_SANCTUM}" fill="url(#${sanctumGradId})"/>
    <g class="nw-sacred-reticle" aria-hidden="true">
      ${sacredSpokes.join("")}
      <circle cx="${CX}" cy="${CY}" r="${fmt(R_SANCTUM * 0.64)}" fill="none" class="nw-sacred-circle"/>
      <circle cx="${CX}" cy="${CY}" r="${fmt(R_SANCTUM * 0.34)}" fill="none" class="nw-sacred-circle"/>
    </g>
    <circle class="nw-ring nw-ring--sanctum" cx="${CX}" cy="${CY}" r="${R_SANCTUM}" fill="none"/>

    <!-- Active Verified Aspect Chords + Upper Badge Pass (zero chord slicing across badges!) -->
    <g class="nw-aspects-layer">${aspectChordsMarkup}</g>
    <g class="nw-aspect-badges-layer">${aspectBadgesMarkup.join("")}</g>

    <!-- Central Engraved Astrolabe Rose -->
    <g class="nw-center-rose" aria-hidden="true">
      <circle cx="${CX}" cy="${CY}" r="22" class="nw-center-well"/>
      <circle cx="${CX}" cy="${CY}" r="17" fill="none" class="nw-center-ring"/>
      <path class="nw-center-star" d="M500 486 Q501.4 498.6 514 500 Q501.4 501.4 500 514 Q498.6 501.4 486 500 Q498.6 498.6 500 486 Z"/>
      <circle cx="${CX}" cy="${CY}" r="2.2" class="nw-center-pip"/>
    </g>

    <!-- Cardinal Angles (ASC/DSC/MC/IC) or Honest Noon Chart Marker -->
    ${anglesMarkup}

    <!-- Planetary Medallions (Gold Natal Diamonds + Cyan Live Rings) -->
    <g class="nw-planets-inner">${innerNodesMarkup}</g>
    ${isBiWheel ? `<g class="nw-planets-outer">${outerNodesMarkup}</g>` : ""}
    ${angleTopTagsMarkup.length ? `<g class="nw-angle-tags-top">${angleTopTagsMarkup.join("")}</g>` : ""}
  </svg>`;
}

/**
 * Compact, nestable, engraved Symbol Key markup (Wheel Mode ONLY).
 * Pure & Node-testable — shares canonical sigils, mineral inks, and element washes with the wheel.
 */
export const WHEEL_SYMBOL_KEY_BODIES = Object.freeze([
  { name: "Sun", label: "Sun" },
  { name: "Moon", label: "Moon" },
  { name: "Mercury", label: "Mercury" },
  { name: "Venus", label: "Venus" },
  { name: "Mars", label: "Mars" },
  { name: "Jupiter", label: "Jupiter" },
  { name: "Saturn", label: "Saturn" },
  { name: "Uranus", label: "Uranus" },
  { name: "Neptune", label: "Neptune" },
  { name: "Pluto", label: "Pluto" },
  { name: "North Node", label: "N. Node" },
  { name: "South Node", label: "S. Node" },
]);

export const WHEEL_SYMBOL_KEY_ELEMENTS = Object.freeze([
  { key: "fire", label: "Fire", signs: "Ari \u00b7 Leo \u00b7 Sag" },
  { key: "earth", label: "Earth", signs: "Tau \u00b7 Vir \u00b7 Cap" },
  { key: "air", label: "Air", signs: "Gem \u00b7 Lib \u00b7 Aqu" },
  { key: "water", label: "Water", signs: "Can \u00b7 Sco \u00b7 Pis" },
]);

export function renderNatalWheelSymbolKeyHtml({
  isLightPaper = false,
  selectedBodyName = null,
  openGroups = { bodies: true, elements: false, aspects: false },
} = {}) {
  const bodiesHtml = WHEEL_SYMBOL_KEY_BODIES.map((item) => {
    const canon = normalizeCanonicalBodyName(item.name);
    const hex = getCanonicalPlanetColor(item.name, isLightPaper);
    const paths = CANONICAL_SIGIL_PATHS_24[canon] || CANONICAL_SIGIL_PATHS_24.Sun;
    const isSel = selectedBodyName && normalizeCanonicalBodyName(selectedBodyName) === canon;
    return `<button type="button" class="nw-key-body-btn${isSel ? " is-active" : ""}" data-nw-key-body="${esc(item.name)}" aria-pressed="${isSel ? "true" : "false"}" title="Highlight ${esc(item.name)} on wheel">
      <svg class="nw-key-sigil" viewBox="0 0 24 24" width="17" height="17" style="color:${hex}" aria-hidden="true">${paths}</svg>
      <span class="nw-key-body-name">${esc(item.label)}</span>
    </button>`;
  }).join("");

  const elementsHtml = WHEEL_SYMBOL_KEY_ELEMENTS.map((el) => `
    <div class="nw-key-el-row">
      <span class="nw-key-swatch nw-key-swatch--${el.key}" aria-hidden="true"></span>
      <span class="nw-key-el-name">${esc(el.label)}</span>
      <span class="nw-key-el-signs">${esc(el.signs)}</span>
    </div>
  `).join("");

  return `
    <div class="nw-key-head">
      <span class="nw-key-title">Symbol Key</span>
      <button type="button" class="nw-key-close" data-nw-key-close="1" aria-label="Collapse symbol key" title="Collapse symbol key">&times;</button>
    </div>
    <div class="nw-key-rings" aria-label="Ring shapes">
      <span class="nw-key-ring-item"><span class="nw-key-mark nw-key-mark--natal" aria-hidden="true">&#x25C6;</span>Natal</span>
      <span class="nw-key-dot" aria-hidden="true">&middot;</span>
      <span class="nw-key-ring-item"><span class="nw-key-mark nw-key-mark--live" aria-hidden="true">&#x25CE;</span>Live</span>
      <span class="nw-key-dot" aria-hidden="true">&middot;</span>
      <span class="nw-key-ring-item"><span class="nw-key-mark nw-key-mark--rx" aria-hidden="true">R</span>Rx</span>
    </div>
    <details class="nw-key-group" data-nw-key-group="bodies"${openGroups.bodies ? " open" : ""}>
      <summary class="nw-key-summary"><span>Planets &amp; Nodes</span><span class="nw-key-caret" aria-hidden="true">&#x25BE;</span></summary>
      <div class="nw-key-bodies-grid">${bodiesHtml}</div>
    </details>
    <details class="nw-key-group" data-nw-key-group="elements"${openGroups.elements ? " open" : ""}>
      <summary class="nw-key-summary"><span>Zodiac Colors</span><span class="nw-key-caret" aria-hidden="true">&#x25BE;</span></summary>
      <div class="nw-key-elements">${elementsHtml}</div>
    </details>
    <details class="nw-key-group" data-nw-key-group="aspects"${openGroups.aspects ? " open" : ""}>
      <summary class="nw-key-summary"><span>Aspects</span><span class="nw-key-caret" aria-hidden="true">&#x25BE;</span></summary>
      <div class="nw-key-aspects">
        <div class="nw-key-asp-row"><span class="nw-key-asp-sym nw-key-asp-sym--fusion" aria-hidden="true">&#x260C;</span><span class="nw-key-asp-name">Conjunction</span><span class="nw-key-asp-deg">0&deg;</span></div>
        <div class="nw-key-asp-row"><span class="nw-key-asp-sym nw-key-asp-sym--flow" aria-hidden="true">&#x25B3; &#x26B9;</span><span class="nw-key-asp-name">Flow</span><span class="nw-key-asp-deg">120&deg; / 60&deg;</span></div>
        <div class="nw-key-asp-row"><span class="nw-key-asp-sym nw-key-asp-sym--tension" aria-hidden="true">&#x25A1; &#x260D;</span><span class="nw-key-asp-name">Tension</span><span class="nw-key-asp-deg">90&deg; / 180&deg;</span></div>
      </div>
    </details>
  `;
}

/**
 * Interactive DOM Controller for `#natal-wheel-stage`.
 * Locks 1:1 to `engine.getPosterScreenBounds()`, renders the SVG wheel + boxless
 * engraved controls + live whisper + Wheel-mode-only compact nestable Symbol Key,
 * and routes every tap directly into Pathfindr's shared engines.
 */
export function createNatalWheelController({
  stageEl,
  stateBus = null,
  onSelectNatalBody = null,
  onSelectLiveBody = null,
  onSelectAspect = null,
  onSelectSign = null,
  onClearSelection = null,
  onRingModeChange = null,
  onAspectFilterChange = null,
  onToggleModeView = null,
  onClose = null,
} = {}) {
  const ui = {
    visible: false,
    overlayMode: false,
    ringMode: "biwheel",
    aspectFilter: "major",
    showHouses: true,
    symbolKeyOpen: false,
    symbolKeyUserToggled: false,
    keyGroups: { bodies: true, elements: false, aspects: false },
    selectedBodyId: null,
    selectedAspectId: null,
    selectedSignIndex: null,
    hoveredWhisper: "",
    lastRenderSig: "",
    lastRenderMs: 0,
    lastCompact: null,
    lastModel: null,
    lastData: {
      natalChart: null,
      skyState: null,
      presetId: "ASA_SMITH_1850",
      latDeg: null,
      profileLabel: "",
      observationLabel: "",
      activeMode: "local",
    },
  };

  let svgHostEl = null;
  let topBarEl = null;
  let bottomBarEl = null;
  let whisperEl = null;
  let discFrameEl = null;
  let keyPanelEl = null;
  let boundBus = null;
  let unsubscribeBus = null;
  let isSyncingFromBus = false;
  let lastSyncedProfileSig = "";

  function formatBusProfileContextLabel(prof) {
    if (!prof || typeof prof !== "object") return "";
    const first = String(prof.firstName || "").trim();
    const datePart = String(prof.dateStr || "").trim();
    const loc = String(prof.label || prof.locationName || "").trim();
    const timePart = prof.timeUnknown ? "Noon Chart" : "";
    return [first, datePart, timePart, loc].filter(Boolean).join(" \u00b7 ");
  }

  function ensureStructure() {
    if (!stageEl || discFrameEl) return;
    stageEl.innerHTML = "";

    topBarEl = document.createElement("div");
    topBarEl.className = "nw-controls-bar";
    topBarEl.setAttribute("role", "toolbar");
    topBarEl.setAttribute("aria-label", "Natal wheel instrument controls");

    discFrameEl = document.createElement("div");
    discFrameEl.className = "nw-disc-frame";

    svgHostEl = document.createElement("div");
    svgHostEl.className = "nw-svg-host";
    discFrameEl.appendChild(svgHostEl);

    bottomBarEl = document.createElement("div");
    bottomBarEl.className = "nw-mobile-filter-bar";
    bottomBarEl.setAttribute("role", "group");
    bottomBarEl.setAttribute("aria-label", "Aspect chord filter");

    whisperEl = document.createElement("div");
    whisperEl.className = "nw-whisper";
    whisperEl.setAttribute("aria-live", "polite");

    keyPanelEl = document.createElement("aside");
    keyPanelEl.className = "nw-symbol-key";
    keyPanelEl.setAttribute("aria-label", "Natal wheel symbol key");
    keyPanelEl.hidden = true;

    stageEl.appendChild(topBarEl);
    stageEl.appendChild(discFrameEl);
    stageEl.appendChild(bottomBarEl);
    stageEl.appendChild(whisperEl);
    stageEl.appendChild(keyPanelEl);

    // Delegate pointer & keyboard events cleanly on svgHostEl (survives SVG re-renders!)
    svgHostEl.addEventListener("click", handleSvgActivate);
    svgHostEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleSvgActivate(e);
      }
    });
    svgHostEl.addEventListener("pointerover", handleSvgHover);
    svgHostEl.addEventListener("pointerleave", () => {
      ui.hoveredWhisper = "";
      renderWhisper();
    });

    keyPanelEl.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target?.closest?.("[data-nw-key-close]")) {
        setSymbolKeyOpen(false, { userAction: true });
        return;
      }
      const bodyBtn = e.target?.closest?.("[data-nw-key-body]");
      if (bodyBtn && ui.lastModel) {
        const targetName = normalizeCanonicalBodyName(bodyBtn.dataset.nwKeyBody);
        const pool = ui.lastModel.ringMode === "live"
          ? [...(ui.lastModel.innerBodies || [])]
          : [...(ui.lastModel.innerBodies || []), ...(ui.lastModel.outerBodies || [])];
        const match = pool.find((b) => normalizeCanonicalBodyName(b.name) === targetName);
        if (match) {
          ui.selectedAspectId = null;
          ui.selectedSignIndex = null;
          ui.selectedBodyId = ui.selectedBodyId === match.id ? null : match.id;
          renderNow({ force: true });
          if (ui.selectedBodyId) {
            if (match.isNatal || match.ring === "natal") onSelectNatalBody?.(match, ui.lastModel);
            else onSelectLiveBody?.(match, ui.lastModel);
          } else {
            onClearSelection?.();
          }
          if (typeof window !== "undefined" && window.innerWidth <= 1039) {
            setSymbolKeyOpen(false, { userAction: true });
          }
        }
      }
    });

    keyPanelEl.addEventListener("toggle", (e) => {
      const grp = e.target?.dataset?.nwKeyGroup;
      if (grp && Object.prototype.hasOwnProperty.call(ui.keyGroups, grp)) {
        ui.keyGroups[grp] = Boolean(e.target.open);
      }
    }, true);

    if (typeof document !== "undefined") {
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && ui.visible && ui.symbolKeyOpen) {
          setSymbolKeyOpen(false, { userAction: true });
        }
      });
    }

    renderControlsBar();
  }

  function setSymbolKeyOpen(nextOpen, { userAction = false } = {}) {
    ui.symbolKeyOpen = Boolean(nextOpen) && Boolean(ui.visible);
    if (userAction) ui.symbolKeyUserToggled = true;
    syncSymbolKeyDom();
    syncControlsBarState();
  }

  function syncSymbolKeyDom() {
    if (!keyPanelEl) return;
    const show = Boolean(ui.visible && ui.symbolKeyOpen);
    keyPanelEl.hidden = !show;
    keyPanelEl.classList.toggle("is-open", show);
    keyPanelEl.setAttribute("aria-hidden", show ? "false" : "true");
    if (!show) return;
    const isLight = Boolean(ui.lastModel?.isLightPaper);
    const selName = ui.selectedBodyId ? String(ui.selectedBodyId).split(":").slice(1).join(":") : null;
    keyPanelEl.innerHTML = renderNatalWheelSymbolKeyHtml({
      isLightPaper: isLight,
      selectedBodyName: selName,
      openGroups: ui.keyGroups,
    });
  }

  function handleSvgActivate(e) {
    if (!ui.lastModel) return;
    const bodyEl = e.target?.closest?.("[data-nw-body-id]");
    if (bodyEl) {
      e.stopPropagation();
      const bodyId = bodyEl.dataset.nwBodyId;
      const ring = bodyEl.dataset.nwRing;
      const allBodies = [
        ...(ui.lastModel.innerBodies || []),
        ...(ui.lastModel.outerBodies || []),
        ...(ui.lastModel.angles ? Object.values(ui.lastModel.angles).filter(Boolean) : []),
      ];
      const body = allBodies.find((b) => b.id === bodyId);
      if (!body) return;
      ui.selectedAspectId = null;
      ui.selectedSignIndex = null;
      ui.selectedBodyId = ui.selectedBodyId === bodyId ? null : bodyId;
      renderNow({ force: true });
      if (ui.selectedBodyId) {
        if (ring === "natal" || body.isNatal) {
          onSelectNatalBody?.(body, ui.lastModel);
        } else {
          onSelectLiveBody?.(body, ui.lastModel);
        }
      } else {
        onClearSelection?.();
      }
      return;
    }

    const aspEl = e.target?.closest?.("[data-nw-aspect-id]");
    if (aspEl) {
      e.stopPropagation();
      const aspId = aspEl.dataset.nwAspectId;
      const asp = (ui.lastModel.aspects || []).find((a) => a.id === aspId);
      if (!asp) return;
      ui.selectedBodyId = null;
      ui.selectedSignIndex = null;
      ui.selectedAspectId = ui.selectedAspectId === aspId ? null : aspId;
      renderNow({ force: true });
      if (ui.selectedAspectId) {
        onSelectAspect?.(asp, ui.lastModel);
      } else {
        onClearSelection?.();
      }
      return;
    }

    const signEl = e.target?.closest?.("[data-nw-sign-index]");
    if (signEl) {
      e.stopPropagation();
      const idx = toFiniteNumberOrNull(signEl.dataset.nwSignIndex);
      if (idx === null) return;
      ui.selectedBodyId = null;
      ui.selectedAspectId = null;
      ui.selectedSignIndex = ui.selectedSignIndex === idx ? null : idx;
      renderNow({ force: true });
      if (ui.selectedSignIndex !== null) {
        onSelectSign?.(ZODIAC_SIGNS[idx], ui.lastModel);
      } else {
        onClearSelection?.();
      }
      return;
    }

    // Clicking empty dial space in Standalone Wheel View clears any active isolation smoothly
    if (!ui.overlayMode && (ui.selectedBodyId || ui.selectedAspectId || ui.selectedSignIndex !== null)) {
      e.stopPropagation();
      ui.selectedBodyId = null;
      ui.selectedAspectId = null;
      ui.selectedSignIndex = null;
      renderNow({ force: true });
      onClearSelection?.();
    }
  }

  function handleSvgHover(e) {
    if (!ui.lastModel) return;
    const bodyEl = e.target?.closest?.("[data-nw-body-id]");
    if (bodyEl) {
      const label = bodyEl.getAttribute("aria-label") || "";
      if (label !== ui.hoveredWhisper) {
        ui.hoveredWhisper = label;
        renderWhisper();
      }
      return;
    }
    const aspEl = e.target?.closest?.("[data-nw-aspect-id]");
    if (aspEl) {
      const label = aspEl.getAttribute("aria-label") || "";
      if (label !== ui.hoveredWhisper) {
        ui.hoveredWhisper = label;
        renderWhisper();
      }
      return;
    }
    const signEl = e.target?.closest?.("[data-nw-sign-index]");
    if (signEl) {
      const label = signEl.getAttribute("aria-label") || "";
      if (label !== ui.hoveredWhisper) {
        ui.hoveredWhisper = label;
        renderWhisper();
      }
    }
  }

  function syncControlsBarState() {
    if (!stageEl || !topBarEl) return;
    const rm = ui.ringMode;
    const af = ui.aspectFilter;

    stageEl.querySelectorAll("[data-nw-ring-mode]").forEach((btn) => {
      const active = btn.dataset.nwRingMode === rm;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    stageEl.querySelectorAll("[data-nw-aspect-filter]").forEach((btn) => {
      const active = btn.dataset.nwAspectFilter === af;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    const keyBtn = topBarEl.querySelector('[data-nw-action="toggle-key"]');
    if (keyBtn) {
      const kOpen = Boolean(ui.visible && ui.symbolKeyOpen);
      keyBtn.classList.toggle("is-active", kOpen);
      keyBtn.setAttribute("aria-expanded", kOpen ? "true" : "false");
    }
  }

  function renderControlsBar() {
    if (!topBarEl) return;
    // Update active states in-place once mounted so keyboard focus NEVER drops on button activation!
    if (topBarEl.dataset.nwMounted === "1") {
      syncControlsBarState();
      return;
    }
    topBarEl.dataset.nwMounted = "1";
    const rm = ui.ringMode;
    const af = ui.aspectFilter;

    const filterHtml = `
      <div class="nw-ctrl-group nw-ctrl-group--aspects" role="group" aria-label="Aspect chord filter">
        <button type="button" class="nw-ctrl-btn${af === "major" ? " is-active" : ""}" data-nw-aspect-filter="major" aria-pressed="${af === "major"}">Major</button>
        <span class="nw-ctrl-dot" aria-hidden="true">&middot;</span>
        <button type="button" class="nw-ctrl-btn${af === "all" ? " is-active" : ""}" data-nw-aspect-filter="all" aria-pressed="${af === "all"}">All</button>
        <span class="nw-ctrl-dot" aria-hidden="true">&middot;</span>
        <button type="button" class="nw-ctrl-btn${af === "flow" ? " is-active" : ""}" data-nw-aspect-filter="flow" aria-pressed="${af === "flow"}">Flow</button>
        <span class="nw-ctrl-dot" aria-hidden="true">&middot;</span>
        <button type="button" class="nw-ctrl-btn${af === "tension" ? " is-active" : ""}" data-nw-aspect-filter="tension" aria-pressed="${af === "tension"}">Tension</button>
      </div>
    `;

    topBarEl.innerHTML = `
      <div class="nw-ctrl-group" role="group" aria-label="Wheel ring mode">
        <button type="button" class="nw-ctrl-btn${rm === "natal" ? " is-active" : ""}" data-nw-ring-mode="natal" aria-pressed="${rm === "natal"}">Natal</button>
        <span class="nw-ctrl-dot" aria-hidden="true">&middot;</span>
        <button type="button" class="nw-ctrl-btn${rm === "biwheel" ? " is-active" : ""}" data-nw-ring-mode="biwheel" aria-pressed="${rm === "biwheel"}">Bi-Wheel</button>
        <span class="nw-ctrl-dot" aria-hidden="true">&middot;</span>
        <button type="button" class="nw-ctrl-btn${rm === "live" ? " is-active" : ""}" data-nw-ring-mode="live" aria-pressed="${rm === "live"}">Live</button>
      </div>
      <span class="nw-ctrl-sep nw-ctrl-sep--desktop-only" aria-hidden="true">|</span>
      <span class="nw-desktop-aspects-slot">${filterHtml}</span>
      <span class="nw-ctrl-sep" aria-hidden="true">|</span>
      <div class="nw-ctrl-group" role="group" aria-label="Wheel symbol key and close">
        <button type="button" class="nw-ctrl-btn nw-ctrl-btn--key${ui.symbolKeyOpen ? " is-active" : ""}" data-nw-action="toggle-key" aria-expanded="${ui.symbolKeyOpen ? "true" : "false"}" title="Toggle compact wheel symbol key">Key</button>
        <span class="nw-ctrl-dot" aria-hidden="true">&middot;</span>
        <button type="button" class="nw-ctrl-btn nw-ctrl-btn--close" data-nw-action="close" title="Return to Sky" aria-label="Return to Sky">&times;</button>
      </div>
    `;

    if (bottomBarEl) {
      bottomBarEl.innerHTML = filterHtml;
    }

    stageEl.querySelectorAll("[data-nw-ring-mode]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const next = normRingMode(btn.dataset.nwRingMode);
        if (next === ui.ringMode) return;
        const hadSelection = Boolean(ui.selectedBodyId || ui.selectedAspectId || ui.selectedSignIndex !== null);
        ui.ringMode = next;
        ui.selectedBodyId = null;
        ui.selectedAspectId = null;
        ui.selectedSignIndex = null;
        syncControlsBarState();
        renderNow({ force: true });
        if (hadSelection) onClearSelection?.();
        onRingModeChange?.(next);
      });
    });

    stageEl.querySelectorAll("[data-nw-aspect-filter]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const next = normAspectFilter(btn.dataset.nwAspectFilter);
        if (next === ui.aspectFilter) return;
        const hadAspectSelection = Boolean(ui.selectedAspectId);
        ui.aspectFilter = next;
        ui.selectedAspectId = null;
        syncControlsBarState();
        renderNow({ force: true });
        if (hadAspectSelection) onClearSelection?.();
        onAspectFilterChange?.(next);
      });
    });

    topBarEl.querySelector('[data-nw-action="toggle-display"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      onToggleModeView?.(!ui.overlayMode);
    });

    topBarEl.querySelector('[data-nw-action="toggle-key"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      setSymbolKeyOpen(!ui.symbolKeyOpen, { userAction: true });
    });

    topBarEl.querySelector('[data-nw-action="close"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      onClose?.();
    });
  }

  function renderWhisper() {
    if (!whisperEl) return;
    if (ui.hoveredWhisper) {
      whisperEl.textContent = ui.hoveredWhisper;
      whisperEl.classList.add("is-active");
      return;
    }
    const m = ui.lastModel;
    if (!m) {
      whisperEl.textContent = "";
      whisperEl.classList.remove("is-active");
      return;
    }

    if (ui.selectedAspectId) {
      const asp = (m.aspects || []).find((a) => a.id === ui.selectedAspectId);
      if (asp) {
        whisperEl.textContent = `${asp.a.displayName} ${asp.symbol} ${asp.aspectName} ${asp.b.displayName} · ${asp.angleDeg}\u00b0 (${asp.orbDeg.toFixed(1)}\u00b0 orb)`;
        whisperEl.classList.add("is-active");
        return;
      }
    }

    if (ui.selectedBodyId) {
      const all = [
        ...(m.innerBodies || []),
        ...(m.outerBodies || []),
        ...(m.angles ? Object.values(m.angles).filter(Boolean) : []),
      ];
      const b = all.find((x) => x.id === ui.selectedBodyId);
      if (b) {
        const houseStr = b.house ? ` · House ${ROMAN_HOUSES[b.house - 1]}` : "";
        const counterpartId = b.id.endsWith(":Descendant")
          ? b.id.replace(":Descendant", ":Ascendant")
          : (b.id.endsWith(":IC") ? b.id.replace(":IC", ":Midheaven") : null);
        const aspCount = (m.aspects || []).filter((a) =>
          a.a.id === b.id
          || a.b.id === b.id
          || (counterpartId && a.aspectName === "Opposition" && (a.a.id === counterpartId || a.b.id === counterpartId))
        ).length;
        whisperEl.textContent = `${b.isNatal ? "\u25C6 Natal " : "\u25CE Live "}${b.displayName} · ${b.degFormatted} ${b.signName}${houseStr}${aspCount ? ` · ${aspCount} aspect${aspCount === 1 ? "" : "s"}` : ""}`;
        whisperEl.classList.add("is-active");
        return;
      }
    }

    if (ui.selectedSignIndex !== null && ZODIAC_SIGNS[ui.selectedSignIndex]) {
      const s = ZODIAC_SIGNS[ui.selectedSignIndex];
      const occupants = [...(m.innerBodies || []), ...(m.outerBodies || [])]
        .filter((b) => b.signIndex === s.index)
        .map((b) => `${b.isNatal ? "\u25C6" : "\u25CE"} ${b.displayName} ${b.wholeDeg}\u00b0`);
      whisperEl.textContent = occupants.length
        ? `${s.name} (${s.element} · ${s.modality}) · ${occupants.join(" · ")}`
        : `${s.name} · ${s.element} · ${s.modality} Sign · Unoccupied`;
      whisperEl.classList.add("is-active");
      return;
    }

    // Default engraved marginalia caption (zero duplicate "Noon Chart" copy!)
    const parts = [];
    if (m.ringMode === "biwheel") {
      parts.push("\u25C6 Inner Natal");
      parts.push("\u25CE Outer Live Transits");
      if (m.aspects.length) parts.push(`${m.aspects.length} active aspect${m.aspects.length === 1 ? "" : "s"}`);
    } else if (m.ringMode === "natal") {
      if (m.profileLabel) parts.push(m.profileLabel);
      if (m.timeUnknown) {
        parts.push(/noon chart/i.test(m.profileLabel) ? "0\u00b0 Aries Anchor" : "Noon Chart · 0\u00b0 Aries Anchor");
      } else {
        parts.push(m.angles?.asc ? `${m.angles.asc.wholeDeg}\u00b0 ${m.angles.asc.signName} Rising` : "Natal Radix");
      }
      if (m.aspects.length) parts.push(`${m.aspects.length} natal aspects`);
    } else {
      parts.push("Live Sky Wheel");
      if (m.observationLabel) parts.push(m.observationLabel);
    }
    whisperEl.textContent = parts.join(" \u00b7 ");
    whisperEl.classList.remove("is-active");
  }

  function computeDataSignature(model, compact) {
    // Quantize longitudes to 0.08° so 60fps sky motion updates smoothly without redundant DOM churn
    const q = (v) => (v == null ? "" : Math.round(v * 12.5));
    const innerSig = model.innerBodies.map((b) => `${b.id}:${q(b.eclLonDeg)}:${b.isRetrograde ? 1 : 0}`).join(",");
    const outerSig = model.outerBodies.map((b) => `${b.id}:${q(b.eclLonDeg)}:${b.isRetrograde ? 1 : 0}`).join(",");
    return [
      model.ringMode,
      model.aspectFilter,
      model.overlayMode ? 1 : 0,
      model.presetId,
      model.hasHouses ? 1 : 0,
      model.timeUnknown ? 1 : 0,
      compact ? 1 : 0,
      q(model.anchorLonDeg),
      model.selectedBodyId || "",
      model.selectedAspectId || "",
      model.selectedSignIndex ?? "",
      innerSig,
      outerSig,
    ].join("|");
  }

  function renderNow({ force = false } = {}) {
    if (!stageEl || !ui.visible) return;
    ensureStructure();

    const compact = typeof window !== "undefined" && window.innerWidth <= 520;
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (!force && ui.lastCompact === compact && (nowMs - ui.lastRenderMs) < 150) {
      // Keep whisper observation timestamp fresh without tearing down SVG DOM mid-hover!
      if (ui.lastModel) {
        ui.lastModel.observationLabel = String(ui.lastData.observationLabel || "").trim();
        ui.lastModel.profileLabel = String(ui.lastData.profileLabel || "").trim();
        renderWhisper();
      }
      return;
    }

    const model = buildNatalWheelModel({
      natalChart: ui.lastData.natalChart,
      skyState: ui.lastData.skyState,
      ringMode: ui.ringMode,
      aspectFilter: ui.aspectFilter,
      showHouses: ui.showHouses,
      overlayMode: ui.overlayMode,
      presetId: ui.lastData.presetId,
      latDeg: ui.lastData.latDeg,
      isBirthSkyState: Boolean(ui.lastData.isBirthSkyState),
      selectedBodyId: ui.selectedBodyId,
      selectedAspectId: ui.selectedAspectId,
      selectedSignIndex: ui.selectedSignIndex,
      profileLabel: ui.lastData.profileLabel,
      observationLabel: ui.lastData.observationLabel,
    });

    const sig = computeDataSignature(model, compact);
    if (!force && sig === ui.lastRenderSig) {
      ui.lastModel = model;
      renderWhisper();
      return;
    }
    ui.lastRenderSig = sig;
    ui.lastRenderMs = nowMs;
    ui.lastCompact = compact;
    ui.lastModel = model;

    // Preserve keyboard focus across SVG re-renders (zero focus ejection on Enter/Space or 60fps sky ticks!)
    let focusedSelector = null;
    if (typeof document !== "undefined" && document.activeElement && svgHostEl.contains(document.activeElement)) {
      const ae = document.activeElement;
      if (ae.dataset?.nwBodyId) focusedSelector = `[data-nw-body-id="${ae.dataset.nwBodyId.replace(/"/g, '\\"')}"]`;
      else if (ae.dataset?.nwAspectId) focusedSelector = `[data-nw-aspect-id="${ae.dataset.nwAspectId.replace(/"/g, '\\"')}"]`;
      else if (ae.dataset?.nwSignIndex != null) focusedSelector = `[data-nw-sign-index="${ae.dataset.nwSignIndex}"]`;
    }

    svgHostEl.innerHTML = renderNatalWheelSvg(model, { compact });
    if (focusedSelector) {
      svgHostEl.querySelector(focusedSelector)?.focus?.({ preventScroll: true });
    }
    renderWhisper();
    syncSymbolKeyDom();

    if (!isSyncingFromBus) {
      (boundBus || stateBus)?.dispatch?.("SET_NATAL_WHEEL", {
        visible: ui.visible,
        overlayMode: ui.overlayMode,
        ringMode: model.ringMode,
        aspectFilter: model.aspectFilter,
        aspectCount: model.aspects.length,
      });
    }
  }

  let cachedBarH = null;
  let cachedFiltH = null;
  let baseDiscLayout = null; // { cx, cy, r, d, vw, vh }

  function syncBounds(bounds, { dynamicFrame = null, isActiveMotion = false } = {}) {
    if (!stageEl || !discFrameEl || !ui.visible) return;
    const valid = Boolean(bounds && Number.isFinite(bounds.discRadiusPx) && bounds.discRadiusPx >= 40);
    if (!valid) return;

    const nowCompact = typeof window !== "undefined" && window.innerWidth <= 520;
    if (!isActiveMotion && ui.lastCompact !== null && nowCompact !== ui.lastCompact) {
      renderNow({ force: true });
    }

    const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
    const vh = typeof window !== "undefined" ? window.innerHeight : 900;
    const isNarrow = vw <= 1039;

    const dynTop = toFiniteNumberOrNull(dynamicFrame?.topSafePx);
    const dynBot = toFiniteNumberOrNull(dynamicFrame?.bottomEdgePx);
    const hasDynamicMobileBand = Boolean(isNarrow && !ui.overlayMode && dynTop !== null && dynBot !== null && dynBot > dynTop + 40);

    // Measure bar heights ONLY when resting (zero forced synchronous layout thrash during 60fps sheet drag!)
    if (!isActiveMotion) {
      if (topBarEl) cachedBarH = topBarEl.offsetHeight || (isNarrow ? 44 : 24);
      if (bottomBarEl) cachedFiltH = bottomBarEl.offsetHeight || (isNarrow ? 44 : 0);
    }
    const barH = cachedBarH ?? (isNarrow ? (hasDynamicMobileBand ? 28 : 44) : 24);
    const filtH = cachedFiltH ?? (isNarrow ? 44 : 0);

    let effDiscRadius;
    let centerY;
    let barTop;

    if (hasDynamicMobileBand) {
      // Dynamically glide & scale the Natal Wheel cleanly inside [dynTop, dynBot] strictly ABOVE the rising mobile sheet!
      const compactBarH = Math.min(barH, 30);
      barTop = Math.round(dynTop + 1);
      const wheelBandTop = barTop + compactBarH + 8;
      const wheelBandBot = Math.max(wheelBandTop + 84, dynBot - 10);
      const availH = Math.max(84, wheelBandBot - wheelBandTop);
      const maxRByWidth = Math.floor((vw - 68) * 0.5);
      const maxRByHeight = Math.floor(availH * 0.48);
      effDiscRadius = Math.max(44, Math.min(bounds.discRadiusPx, maxRByWidth, maxRByHeight));
      centerY = Math.round(wheelBandTop + availH * 0.5);
    } else {
      const isBirthNarrow = Boolean(isNarrow && typeof document !== "undefined" && document.body?.classList?.contains("is-birth-mode"));
      const narrowTopFloor = isBirthNarrow ? 216 : 196;
      const narrowMinBarTop = isBirthNarrow ? 162 : 144;
      effDiscRadius = ui.overlayMode
        ? bounds.discRadiusPx
        : isNarrow
          ? Math.max(96, Math.min(bounds.discRadiusPx, Math.floor((vw - 78) * 0.5), Math.floor((vh - (isBirthNarrow ? 364 : 340)) * 0.5)))
          : Math.max(160, Math.min(bounds.discRadiusPx, Math.floor((vh - 224) * 0.5)));
      const targetMinTop = isNarrow ? narrowTopFloor : 102;
      const targetMaxBottom = isNarrow ? (vh - 134) : (vh - 114);
      centerY = ui.overlayMode
        ? bounds.discCenterY
        : Math.round(Math.max(targetMinTop + effDiscRadius, Math.min(targetMaxBottom - effDiscRadius, bounds.discCenterY)));
      const topGap = ui.overlayMode ? (isNarrow ? 18 : 28) : (isNarrow ? 20 : 28);
      const minTop = isNarrow
        ? (ui.overlayMode ? Math.min(narrowMinBarTop, Math.max(106, Math.round(centerY - effDiscRadius) - barH - 8)) : narrowMinBarTop)
        : 42;
      barTop = Math.max(minTop, Math.round(centerY - effDiscRadius) - barH - topGap);
    }

    // Expand frame by 552/492 so viewBox="-52 -52 1104 1104" maps the r=492 wheel rim 1:1 onto effDiscRadius!
    const r = effDiscRadius * (552 / 492);
    const d = r * 2;
    const visualRimBottom = Math.round(centerY + effDiscRadius);

    // Establish stable resting layout box so dynamic mobile sheet dragging uses 100% GPU-composited transform (ZERO layout reflow / SVG re-rasterization!)
    const needsBaseReset = !baseDiscLayout || baseDiscLayout.vw !== vw || baseDiscLayout.vh !== vh || (!hasDynamicMobileBand && !isActiveMotion);
    if (needsBaseReset) {
      const roundR = Math.round(r);
      const roundD = roundR * 2;
      const roundLeft = Math.round(bounds.discCenterX - roundR);
      const roundTop = Math.round(centerY - roundR);
      baseDiscLayout = {
        cx: bounds.discCenterX,
        cy: centerY,
        r: roundR,
        d: roundD,
        vw,
        vh,
      };
      discFrameEl.style.width = `${roundD}px`;
      discFrameEl.style.height = `${roundD}px`;
      discFrameEl.style.left = `${roundLeft}px`;
      discFrameEl.style.top = `${roundTop}px`;
      discFrameEl.style.transform = "translate3d(0px, 0px, 0) scale(1)";
    } else {
      const dx = bounds.discCenterX - baseDiscLayout.cx;
      const dy = centerY - baseDiscLayout.cy;
      const scale = Math.max(0.25, Math.min(2.0, d / Math.max(1, baseDiscLayout.d)));
      discFrameEl.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    }

    // Position top engraved controls & bottom whisper cleanly across all viewports
    if (topBarEl) {
      topBarEl.style.left = `${Math.round(bounds.discCenterX)}px`;
      topBarEl.style.top = `${barTop}px`;
    }
    let filtBottom = visualRimBottom;
    if (bottomBarEl && !hasDynamicMobileBand) {
      const botGap = ui.overlayMode ? 14 : 24;
      const filtTop = Math.min(vh - 104, visualRimBottom + botGap);
      bottomBarEl.style.left = `${Math.round(bounds.discCenterX)}px`;
      bottomBarEl.style.top = `${filtTop}px`;
      if (isNarrow) filtBottom = filtTop + filtH;
    }
    if (whisperEl && !hasDynamicMobileBand) {
      const naturalWhTop = isNarrow
        ? Math.max(filtBottom + 4, visualRimBottom + (ui.overlayMode ? 58 : 66))
        : visualRimBottom + (ui.overlayMode ? 22 : 24);
      const maxWhTop = isNarrow ? (vh - 68) : (vh - 86);
      // Never clamp whisper UPWARD into the bottom zodiac rim on tight viewports (e.g. 1280×720 Overlay); hide idle whisper if space < 10px!
      const clippedIntoRim = !isNarrow && maxWhTop < visualRimBottom + 8;
      whisperEl.style.display = clippedIntoRim && !ui.hoveredWhisper && !ui.selectedBodyId && !ui.selectedAspectId ? "none" : "";
      const whTop = clippedIntoRim ? Math.max(visualRimBottom + 6, maxWhTop) : Math.min(maxWhTop, naturalWhTop);
      whisperEl.style.left = `${Math.round(bounds.discCenterX)}px`;
      whisperEl.style.top = `${whTop}px`;
    }
  }

  function setVisibility({ visible, ringMode = null } = {}) {
    ui.visible = Boolean(visible);
    ui.overlayMode = false;
    if (ringMode) ui.ringMode = normRingMode(ringMode);

    if (stageEl) {
      stageEl.hidden = !ui.visible;
      stageEl.classList.toggle("is-visible", ui.visible);
      stageEl.classList.remove("is-overlay");
      stageEl.classList.toggle("is-standalone", ui.visible);
      stageEl.setAttribute("aria-hidden", ui.visible ? "false" : "true");
    }

    if (ui.visible) {
      ensureStructure();
      // Default open ONLY on wide desktop (>= 1220px) unless user explicitly toggled; ALWAYS collapsed on mobile for minimal clean wheel!
      if (!ui.symbolKeyUserToggled) {
        const vwNow = typeof window !== "undefined" ? window.innerWidth : 1440;
        ui.symbolKeyOpen = vwNow >= 1220;
      }
      renderControlsBar();
      renderNow({ force: true });
      syncSymbolKeyDom();
    } else {
      ui.hoveredWhisper = "";
      ui.symbolKeyOpen = false;
      syncSymbolKeyDom();
    }
  }

  function updateData(patch = {}, { force = false } = {}) {
    if (patch.natalChart !== undefined) ui.lastData.natalChart = patch.natalChart;
    if (patch.skyState !== undefined) ui.lastData.skyState = patch.skyState;
    if (patch.presetId !== undefined) ui.lastData.presetId = patch.presetId;
    if (patch.latDeg !== undefined) ui.lastData.latDeg = patch.latDeg;
    if (patch.isBirthSkyState !== undefined) ui.lastData.isBirthSkyState = Boolean(patch.isBirthSkyState);
    if (patch.profileLabel !== undefined) ui.lastData.profileLabel = patch.profileLabel;
    if (patch.observationLabel !== undefined) ui.lastData.observationLabel = patch.observationLabel;
    if (patch.activeMode !== undefined) ui.lastData.activeMode = patch.activeMode;
    if (patch.ringMode !== undefined && patch.ringMode !== null) {
      const next = normRingMode(patch.ringMode);
      if (next !== ui.ringMode) {
        ui.ringMode = next;
        ui.selectedBodyId = null;
        ui.selectedAspectId = null;
        ui.selectedSignIndex = null;
        renderControlsBar();
      }
    }
    if (patch.selectedBodyId !== undefined) ui.selectedBodyId = patch.selectedBodyId;
    if (patch.selectedAspectId !== undefined) ui.selectedAspectId = patch.selectedAspectId;
    if (patch.selectedSignIndex !== undefined) ui.selectedSignIndex = patch.selectedSignIndex;

    if (ui.visible) {
      renderNow({ force });
    }
  }

  function clearSelection() {
    ui.selectedBodyId = null;
    ui.selectedAspectId = null;
    ui.selectedSignIndex = null;
    ui.hoveredWhisper = "";
    if (ui.visible) renderNow({ force: true });
  }

  function syncFromStateBus(busState, actionMeta = null) {
    if (!busState || typeof busState !== "object") return;
    if (actionMeta?.type === "SET_NATAL_WHEEL") return;

    const prevSig = `${ui.selectedBodyId || ""}|${ui.selectedAspectId || ""}|${ui.selectedSignIndex ?? ""}|${ui.lastData.presetId || ""}|${ui.lastData.activeMode || ""}|${ui.lastData.profileLabel || ""}`;
    let dataChanged = false;

    const nextNatal = busState.natalChart || busState.truthSnapshot?.natalChart || null;
    if (nextNatal && nextNatal !== ui.lastData.natalChart) {
      ui.lastData.natalChart = nextNatal;
      dataChanged = true;
    }
    if (busState.skyState && busState.activeMode !== "birth" && busState.skyState !== ui.lastData.skyState) {
      ui.lastData.skyState = busState.skyState;
      dataChanged = true;
    }
    if (busState.theme && busState.theme !== ui.lastData.presetId) {
      ui.lastData.presetId = busState.theme;
      dataChanged = true;
    }
    const nextLat = toFiniteNumberOrNull(
      busState.observer?.latDeg ?? (busState.activeMode !== "birth" ? busState.skyState?.latDeg : null)
    );
    if (nextLat !== null && nextLat !== ui.lastData.latDeg) {
      ui.lastData.latDeg = nextLat;
      dataChanged = true;
    }
    if (busState.activeMode && busState.activeMode !== ui.lastData.activeMode) {
      ui.lastData.activeMode = busState.activeMode;
      dataChanged = true;
    }
    if (busState.activeProfile && typeof busState.activeProfile === "object") {
      const prof = busState.activeProfile;
      const profSig = `${prof.id || ""}|${prof.firstName || ""}|${prof.dateStr || ""}|${prof.timeStr || ""}|${prof.label || prof.locationName || ""}|${prof.timeUnknown ? 1 : 0}`;
      const profileChanged = Boolean(lastSyncedProfileSig && profSig !== lastSyncedProfileSig);
      lastSyncedProfileSig = profSig;
      const nextProfLabel = formatBusProfileContextLabel(prof);
      if (nextProfLabel && (!ui.lastData.profileLabel || profileChanged) && nextProfLabel !== ui.lastData.profileLabel) {
        ui.lastData.profileLabel = nextProfLabel;
        dataChanged = true;
      }
    }

    // Selection & clearing sync (always clears stale selectedSignIndex when body/aspect/clear occurs!)
    const tgt = busState.selectedTarget || null;
    const asp = busState.activeAspect || null;
    const prioritizeTarget = Boolean(
      tgt && (actionMeta?.type === "SELECT_TARGET" || !asp || !asp.aspectName)
    );
    if (!tgt && !asp) {
      if (
        actionMeta?.type === "CLEAR_SELECTION" ||
        actionMeta?.type === "SET_PROFILE" ||
        actionMeta?.type === "SELECT_PERSONA" ||
        !actionMeta
      ) {
        ui.selectedBodyId = null;
        ui.selectedAspectId = null;
        ui.selectedSignIndex = null;
        ui.hoveredWhisper = "";
      }
    } else if (prioritizeTarget) {
      if (tgt.kind === "natal" || tgt.kind === "planet") {
        const canon = normalizeBodyKeyForMatch(tgt.name || tgt.id);
        if (canon) {
          const prefix = tgt.kind === "natal" ? "natal" : "live";
          ui.selectedBodyId = `${prefix}:${canon}`;
          ui.selectedAspectId = null;
          ui.selectedSignIndex = null;
        }
      } else {
        // Non-astrological target (e.g. constellation/star) clears stale wheel selection
        ui.selectedBodyId = null;
        ui.selectedAspectId = null;
        ui.selectedSignIndex = null;
      }
    } else if (asp && asp.aspectName) {
      const tCanon = normalizeBodyKeyForMatch(asp.transitBody);
      const nCanon = normalizeBodyKeyForMatch(asp.natalBody);
      const aspSlug = String(asp.aspectName || "").trim().toLowerCase().replace(/\s+/g, "_");
      const matched = (ui.lastModel?.aspects || []).find((a) => {
        const aName = normalizeBodyKeyForMatch(a.a?.name);
        const bName = normalizeBodyKeyForMatch(a.b?.name);
        const aSlug = String(a.aspectName || "").trim().toLowerCase().replace(/\s+/g, "_");
        if (aSlug !== aspSlug) return false;
        return (aName === tCanon && bName === nCanon) || (aName === nCanon && bName === tCanon);
      });
      ui.selectedAspectId = matched
        ? matched.id
        : (tCanon && nCanon ? `live:${tCanon}__${aspSlug}__natal:${nCanon}` : null);
      ui.selectedBodyId = null;
      ui.selectedSignIndex = null;
    }

    const nextSig = `${ui.selectedBodyId || ""}|${ui.selectedAspectId || ""}|${ui.selectedSignIndex ?? ""}|${ui.lastData.presetId || ""}|${ui.lastData.activeMode || ""}|${ui.lastData.profileLabel || ""}`;
    if (ui.visible && (dataChanged || nextSig !== prevSig)) {
      isSyncingFromBus = true;
      try {
        renderNow({ force: nextSig !== prevSig });
      } finally {
        isSyncingFromBus = false;
      }
    }
  }

  function bindStateBus(bus) {
    if (typeof unsubscribeBus === "function") {
      try {
        unsubscribeBus();
      } catch { /* ignore */ }
      unsubscribeBus = null;
    }
    boundBus = bus && typeof bus.subscribe === "function" ? bus : null;
    if (!boundBus) return () => {};
    if (typeof boundBus.getState === "function") {
      syncFromStateBus(boundBus.getState(), null);
    }
    unsubscribeBus = boundBus.subscribe((nextState, actionMeta) => {
      syncFromStateBus(nextState, actionMeta);
    });
    return () => {
      if (typeof unsubscribeBus === "function") {
        unsubscribeBus();
        unsubscribeBus = null;
      }
      boundBus = null;
    };
  }

  function destroy() {
    if (typeof unsubscribeBus === "function") {
      unsubscribeBus();
      unsubscribeBus = null;
    }
    boundBus = null;
  }

  if (stateBus && typeof stateBus.subscribe === "function") {
    bindStateBus(stateBus);
  }

  return {
    setVisibility,
    updateData,
    syncBounds,
    clearSelection,
    bindStateBus,
    syncFromStateBus,
    destroy,
    getState: () => ({
      visible: ui.visible,
      overlayMode: ui.overlayMode,
      ringMode: ui.ringMode,
      aspectFilter: ui.aspectFilter,
      selectedBodyId: ui.selectedBodyId,
      selectedAspectId: ui.selectedAspectId,
      selectedSignIndex: ui.selectedSignIndex,
      skyState: ui.lastData.skyState,
      profileLabel: ui.lastData.profileLabel,
    }),
    getModel: () => ui.lastModel,
  };
}
