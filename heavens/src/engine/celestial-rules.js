/**
 * Map of the Heavens — Canonical Celestial Rules, Cusp Detector & Mention Ledger
 * ==============================================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Single source of truth for:
 *   1. Canonical planet symbols, hex colors (dark archival & light cotton-rag paper),
 *      zodiac symbols, zodiac IAU constellations, and Four-Element mappings.
 *   2. Exact astronomical Cusp Detection (`detectChartCusps`) — strictly Law 1 & Law 2
 *      compliant (`toFiniteNumberOrNull` everywhere; never invents Noon-Chart angles).
 *   3. Mechanical Mention Extraction & Reconciliation (`extractBeatMentions`) —
 *      separates LIVE transiting bodies from NATAL birth placements so the Natal
 *      Magic Square, 3D Sky, Exterior Collar, and Esoteric Tarot Plate stay 100%
 *      synchronized with ZERO false lighting of unmentioned planets.
 */

import { toFiniteNumberOrNull, mod360 } from "../ephemeris/compass-engine.js";
import { ZODIAC_SIGNS } from "../ephemeris/astrology.js";
import {
  PLANET_COLORS_DARK,
  PLANET_COLORS_LIGHT,
  PLANET_GLYPHS,
  ZODIAC_GLYPHS,
  ELEMENT_TOKENS,
  ASPECT_TOKENS,
  ENGRAVING_TOKENS,
  getCanonicalPlanetColor,
  getCanonicalPlanetGlyph,
  getCanonicalPlanetRgb,
  resolvePlanetToken,
  renderPlanetMedallionSvg,
  getThemeVisualPalette,
} from "../data/celestial-tokens.js";

export {
  PLANET_COLORS_DARK,
  PLANET_COLORS_LIGHT,
  PLANET_GLYPHS,
  ZODIAC_GLYPHS,
  ELEMENT_TOKENS,
  ASPECT_TOKENS,
  ENGRAVING_TOKENS,
  getCanonicalPlanetRgb,
  resolvePlanetToken,
  renderPlanetMedallionSvg,
  getThemeVisualPalette,
};

export const PLANET_NAMES = Object.freeze([
  "Sun", "Moon", "Mercury", "Venus", "Mars",
  "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);

export const ANGLE_NAMES = Object.freeze([
  "Rising", "Ascendant", "Midheaven", "MC", "IC", "Descendant",
]);

export const SIGN_NAMES = Object.freeze([
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]);

export const SIGN_TO_IAU_CONSTELLATION = Object.freeze({
  Aries: "Aries",
  Taurus: "Taurus",
  Gemini: "Gemini",
  Cancer: "Cancer",
  Leo: "Leo",
  Virgo: "Virgo",
  Libra: "Libra",
  Scorpio: "Scorpius",
  Sagittarius: "Sagittarius",
  Capricorn: "Capricornus",
  Aquarius: "Aquarius",
  Pisces: "Pisces",
});

export const SIGN_TO_ELEMENT = Object.freeze({
  Aries: "Fire",
  Leo: "Fire",
  Sagittarius: "Fire",
  Taurus: "Earth",
  Virgo: "Earth",
  Capricorn: "Earth",
  Gemini: "Air",
  Libra: "Air",
  Aquarius: "Air",
  Cancer: "Water",
  Scorpio: "Water",
  Pisces: "Water",
});

export const ELEMENT_SIGNS = Object.freeze({
  Fire: Object.freeze(["Aries", "Leo", "Sagittarius"]),
  Earth: Object.freeze(["Taurus", "Virgo", "Capricorn"]),
  Air: Object.freeze(["Gemini", "Libra", "Aquarius"]),
  Water: Object.freeze(["Cancer", "Scorpio", "Pisces"]),
});

export const ELEMENT_SIGN_INDICES = Object.freeze({
  Fire: Object.freeze([0, 4, 8]),
  Earth: Object.freeze([1, 5, 9]),
  Air: Object.freeze([2, 6, 10]),
  Water: Object.freeze([3, 7, 11]),
});

export const ELEMENT_ALCHEMICAL_GLYPHS = Object.freeze({
  Fire: "\uD83D\uDF02",
  Earth: "\uD83D\uDF03",
  Air: "\uD83D\uDF01",
  Water: "\uD83D\uDF04",
});

export const MAX_GUIDED_APERTURE_ZOOM = 2.1;

export const FULL_DISC_LOCKED_MODES = Object.freeze(new Set([
  "precession",
  "elements",
  "rim_beacon",
  "retrograde",
]));

export function getPlanetColor(bodyName, isLightPaper = false) {
  return getCanonicalPlanetColor(bodyName, isLightPaper);
}

export function getPlanetGlyph(bodyName) {
  return getCanonicalPlanetGlyph(bodyName);
}

export function signToIauConstellation(signName) {
  return SIGN_TO_IAU_CONSTELLATION[signName] || null;
}

/**
 * Format exact whole degrees + arcminutes within a 30° sign (e.g. `0°42'`).
 */
export function formatDegArcmin(degInSign) {
  const d = toFiniteNumberOrNull(degInSign);
  if (d === null) return "—";
  const clamped = Math.max(0, Math.min(29.9999, d));
  const whole = Math.floor(clamped);
  const mins = Math.round((clamped - whole) * 60);
  if (mins >= 60) {
    if (whole >= 29) return `29\u00b059'`;
    return `${whole + 1}\u00b000'`;
  }
  return `${whole}\u00b0${String(mins).padStart(2, "0")}'`;
}

export function formatCuspDistanceSpoken(distanceArcmin) {
  const m = toFiniteNumberOrNull(distanceArcmin);
  if (m === null || m < 1) return "less than 1 arcminute";
  if (m === 1) return "1 arcminute";
  return `${Math.round(m)} arcminutes`;
}

export function detectChartCusps(natalChart, { thresholdDeg = 1.5, timeUnknown = false } = {}) {
  if (!natalChart || typeof natalChart !== "object") return [];
  const isNoon = Boolean(timeUnknown || natalChart.timeUnknown || !natalChart.risingSign);
  // Allow threshold up to 15.0° (max distance to any 30° sign boundary) so closest-boundary fallback is always truthful!
  const safeThresh = Math.max(0.1, Math.min(15.0, toFiniteNumberOrNull(thresholdDeg) ?? 1.5));

  const candidates = [];
  const seen = new Set();

  const pushCandidate = (name, src, isAngle = false) => {
    if (!src || typeof src !== "object" || seen.has(name)) return;
    const lon = mod360(src.eclLonDeg);
    const signName = src.sign || src.name || null;
    if (lon === null || !signName) return;
    const signIdx = SIGN_NAMES.indexOf(signName);
    if (signIdx < 0) return;
    const degInSign = toFiniteNumberOrNull(src.degInSign) ?? (lon % 30);
    seen.add(name);
    candidates.push({ name, signName, signIdx, lon, degInSign, isAngle });
  };

  if (natalChart.sunSign) pushCandidate("Sun", natalChart.sunSign, false);
  if (natalChart.moonSign) pushCandidate("Moon", natalChart.moonSign, false);
  if (!isNoon && natalChart.risingSign) pushCandidate("Rising", natalChart.risingSign, true);
  if (!isNoon && natalChart.mcSign) pushCandidate("MC", natalChart.mcSign, true);

  for (const p of Array.isArray(natalChart.placements) ? natalChart.placements : []) {
    if (p?.name) pushCandidate(p.name, p, false);
  }

  const cusps = [];
  for (const c of candidates) {
    const distFromStart = c.degInSign;
    const distToEnd = 30.0 - c.degInSign;
    if (distFromStart <= safeThresh) {
      const prevIdx = (c.signIdx + 11) % 12;
      const neighborSign = SIGN_NAMES[prevIdx];
      const boundaryLonDeg = c.signIdx * 30;
      cusps.push({
        body: c.name,
        isAngle: c.isAngle,
        sign: c.signName,
        neighborSign,
        side: "entering",
        degInSign: Number(c.degInSign.toFixed(3)),
        degFormatted: formatDegArcmin(c.degInSign),
        eclLonDeg: Number(c.lon.toFixed(3)),
        boundaryLonDeg,
        distanceToBoundaryDeg: Number(distFromStart.toFixed(3)),
        distanceArcmin: Math.round(distFromStart * 60),
        cuspPairLabel: `${neighborSign}–${c.signName} Cusp`,
        truthStatement: `${c.name} sits mathematically inside ${c.signName} at ${formatDegArcmin(c.degInSign)} (${Math.round(distFromStart * 60)}' past the 0° ${c.signName} gate from ${neighborSign}).`,
      });
    } else if (distToEnd <= safeThresh) {
      const nextIdx = (c.signIdx + 1) % 12;
      const neighborSign = SIGN_NAMES[nextIdx];
      const boundaryLonDeg = (nextIdx * 30) % 360;
      cusps.push({
        body: c.name,
        isAngle: c.isAngle,
        sign: c.signName,
        neighborSign,
        side: "exiting",
        degInSign: Number(c.degInSign.toFixed(3)),
        degFormatted: formatDegArcmin(c.degInSign),
        eclLonDeg: Number(c.lon.toFixed(3)),
        boundaryLonDeg,
        distanceToBoundaryDeg: Number(distToEnd.toFixed(3)),
        distanceArcmin: Math.round(distToEnd * 60),
        cuspPairLabel: `${c.signName}–${neighborSign} Cusp`,
        truthStatement: `${c.name} sits mathematically inside ${c.signName} at ${formatDegArcmin(c.degInSign)} (${Math.round(distToEnd * 60)}' before the 0° ${neighborSign} gate).`,
      });
    }
  }

  cusps.sort((a, b) => a.distanceToBoundaryDeg - b.distanceToBoundaryDeg);
  return cusps;
}

/**
 * Collect ALL real natal placements (planets + Rising/MC when birth time is known)
 * belonging to a given Element (`Fire`, `Earth`, `Air`, `Water`).
 * Ensures the count shown in the Magic Square header matches the actual highlighted cells!
 */
export function collectElementPlacements(natalChart, elementName, { timeUnknown = false } = {}) {
  if (!natalChart || !elementName) return [];
  const isNoon = Boolean(timeUnknown || natalChart.timeUnknown || !natalChart.risingSign);
  const elNorm = String(elementName).trim().toLowerCase();
  const out = [];
  const seen = new Set();

  const addIfMatch = (name, src, isAngle = false) => {
    if (!src || seen.has(name)) return;
    const sign = src.sign || src.name || null;
    const el = src.element || (sign ? SIGN_TO_ELEMENT[sign] : null);
    const lon = mod360(src.eclLonDeg);
    if (!el || el.toLowerCase() !== elNorm || lon === null) return;
    seen.add(name);
    out.push({
      name,
      sign,
      element: SIGN_TO_ELEMENT[sign] || elementName,
      lonDeg: lon,
      degInSign: toFiniteNumberOrNull(src.degInSign) ?? (lon % 30),
      // Strictly obey Law 3: NEVER stamp a tropical sign's namesake IAU constellation here;
      // true astronomical host IAU constellations are resolved strictly from J2000 vectors!
      tropicalSign: sign,
      isAngle,
      glyph: getPlanetGlyph(name),
    });
  };

  for (const p of Array.isArray(natalChart.placements) ? natalChart.placements : []) {
    if (p?.name) addIfMatch(p.name, p, false);
  }
  if (!isNoon && natalChart.risingSign) addIfMatch("Rising", natalChart.risingSign, true);
  if (!isNoon && natalChart.mcSign) addIfMatch("MC", natalChart.mcSign, true);

  return out;
}

/**
 * Canonical Mention Ledger Extractor & Reconciler.
 *
 * Inspects a beat's structured directive, stage, aspectBeam, realDate, AND
 * spoken/chalk text to produce ONE unambiguous `mentions` contract that strictly
 * separates `natalBodies` from `liveBodies` so every surface (3D Sky, Collar,
 * Natal Magic Square, Clock, Esoteric Tarot Plate) renders the exact same truth.
 */
export function buildBeatMentionLedger(beat = {}, step = {}, natalChart = null, { timeUnknown = false } = {}) {
  const dir = beat?.sceneDirective || {};
  const st = beat?.stage || {};
  const beam = dir.aspectBeam || null;
  const rd = beat?.realDate || null;
  const collar = beat?.collar || {};

  const natalSet = new Set();
  const liveSet = new Set();
  const signSet = new Set();
  const zodiacConSet = new Set();
  const elementSet = new Set();
  const houseSet = new Set();

  const addNatal = (b) => {
    if (!b) return;
    const norm = b === "Ascendant" ? "Rising" : (b === "Midheaven" ? "MC" : String(b).trim());
    if (PLANET_GLYPHS[norm]) natalSet.add(norm);
  };
  const addLive = (b) => {
    if (!b) return;
    const norm = String(b).trim();
    if (PLANET_NAMES.includes(norm)) liveSet.add(norm);
  };
  const addSign = (s) => {
    if (!s) return;
    const match = SIGN_NAMES.find((sn) => sn.toLowerCase() === String(s).trim().toLowerCase());
    if (match) {
      signSet.add(match);
    }
  };
  const addIauConstellation = (c) => {
    if (!c) return;
    const trimmed = String(c).trim();
    if (trimmed) zodiacConSet.add(trimmed);
  };

  // 1. Aspect beam / real-date sky jump: strictly separate live fromBody vs natal toNatalBody!
  if (beam) {
    if (beam.fromBody) addLive(beam.fromBody);
    if (beam.toNatalBody) addNatal(beam.toNatalBody);
    if (beam.fromSign) addSign(beam.fromSign);
    if (beam.toSign) addSign(beam.toSign);
  }
  if (rd) {
    if (rd.liveBody) addLive(rd.liveBody);
    if (rd.natalShort) {
      for (const p of PLANET_NAMES) {
        if (new RegExp(`\\b${p}\\b`, "i").test(rd.natalShort)) addNatal(p);
      }
      for (const s of SIGN_NAMES) {
        if (new RegExp(`\\b${s}\\b`, "i").test(rd.natalShort)) addSign(s);
      }
    }
  }

  // 2. Spotlight & stage explicit declarations
  if (dir.spotlight?.focusedTransitName) addLive(dir.spotlight.focusedTransitName);
  for (const t of dir.spotlight?.focusedTransitNames || []) addLive(t);
  for (const nb of dir.spotlight?.focusedNatalBodies || []) addNatal(nb);
  for (const hb of dir.spotlight?.houseHighlightBodies || []) addNatal(hb);
  for (const nb of st.natalBodies || []) addNatal(nb);
  if (st.focusPlanet) addLive(st.focusPlanet);

  // 3. Elements mode: bind ALL real natal placements for the spoken element!
  let activeElement = null;
  if (st.mode === "elements" || dir.layerMode === "elements") {
    activeElement = st.element || collar.element || null;
    if (activeElement) {
      elementSet.add(activeElement);
      for (const s of ELEMENT_SIGNS[activeElement] || []) addSign(s);
      const eps = Array.isArray(st.elementPlacements) && st.elementPlacements.length
        ? st.elementPlacements
        : collectElementPlacements(natalChart, activeElement, { timeUnknown });
      for (const ep of eps) {
        if (ep?.name) addNatal(ep.name);
        if (ep?.sign) addSign(ep.sign);
      }
    }
  }

  // 4. Precession & Sign Compare & Cusp Gate
  if (st.signName) addSign(st.signName);
  if (collar.activeSign) addSign(collar.activeSign);
  for (const w of dir.tropicalWedges || []) {
    if (w?.signName) addSign(w.signName);
  }
  for (const c of dir.iauConstellations || []) {
    addIauConstellation(c);
  }
  if (st.mode === "precession" || dir.layerMode === "precession") {
    addSign("Aries");
    addSign("Pisces");
    addIauConstellation("Aries");
    addIauConstellation("Pisces");
  }
  if (st.mode === "cusp_gate" || dir.layerMode === "cusp_gate") {
    if (st.cusp?.body) addNatal(st.cusp.body);
    if (st.cusp?.sign) addSign(st.cusp.sign);
    if (st.cusp?.neighborSign) addSign(st.cusp.neighborSign);
  }

  // 5. Houses
  const rawHouse = toFiniteNumberOrNull(dir.spotlight?.activeHouse ?? st.activeHouse);
  if (rawHouse !== null && !timeUnknown) {
    houseSet.add(Math.round(rawHouse));
  }

  // 6. Retrograde (supports both `st.planetName`/`st.signName` AND `st.retrogradePlanet`/`st.retrogradeSign`!)
  if (st.mode === "retrograde" || dir.layerMode === "retrograde" || beat?.portal?.kind === "retrograde") {
    const rxPlanet = st.planetName || st.retrogradePlanet || beat?.portal?.planetName || dir.spotlight?.focusedTransitName;
    const rxSign = st.signName || st.retrogradeSign || beat?.portal?.signName;
    if (rxPlanet) addLive(rxPlanet);
    if (rxSign) addSign(rxSign);
  }

  // 7. Layer mode "birth" or Ch I Step 1 intro fallback (Big Three)
  if ((dir.layerMode === "birth" || st.revealStage === 1) && natalSet.size === 0 && natalChart) {
    addNatal("Sun");
    addNatal("Moon");
    if (!timeUnknown && natalChart.risingSign) addNatal("Rising");
    if (natalChart.sunSign?.name) addSign(natalChart.sunSign.name);
  }

  // 8. Scan beat portal labels (`goldLabel` -> natal, `blueLabel` -> live) so Ch III Beat 0 portals always bind mentions!
  if (beat?.portal && typeof beat.portal === "object") {
    const gLbl = String(beat.portal.goldLabel || "");
    const bLbl = String(beat.portal.blueLabel || "");
    for (const p of PLANET_NAMES) {
      if (gLbl && new RegExp(`\\b${p}\\b`, "i").test(gLbl)) addNatal(p);
      if (bLbl && new RegExp(`\\b${p}\\b`, "i").test(bLbl)) addLive(p);
    }
    for (const s of SIGN_NAMES) {
      if (gLbl && new RegExp(`\\b${s}\\b`, "i").test(gLbl)) addSign(s);
      if (bLbl && new RegExp(`\\b${s}\\b`, "i").test(bLbl)) addSign(s);
    }
    if (!timeUnknown && gLbl && /\b(?:rising|ascendant)\b/i.test(gLbl)) addNatal("Rising");
  }

  // 9. Scan beat chalk / spoken snippet for explicitly named planets & signs so ZERO mentioned target is left unbound!
  const beatText = [beat.chalk, beat.spokenText, beat.formula].filter(Boolean).join(" ");
  if (beatText) {
    const isTransitContext = Boolean(beam || rd || dir.layerMode === "live" || dir.layerMode === "dual_transit" || st.mode === "retrograde");
    const rawFirstName = String(natalChart?.profile?.firstName || "").trim();
    const escapedFirstName = rawFirstName
      ? rawFirstName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      : "___";
    for (const p of PLANET_NAMES) {
      if (new RegExp(`\\b(?:birth|natal|your|${escapedFirstName}[’']s)\\s+${p}\\b`, "i").test(beatText)) {
        addNatal(p);
      } else if (new RegExp(`\\blive\\s+${p}\\b`, "i").test(beatText)) {
        addLive(p);
      } else if (!isTransitContext && new RegExp(`\\b${p}\\b`, "i").test(beatText)) {
        addNatal(p);
      } else if (isTransitContext && dir.layerMode === "live" && new RegExp(`\\b${p}\\b`, "i").test(beatText)) {
        addLive(p);
      }
    }
    if (!timeUnknown && /\b(?:rising|ascendant)\b/i.test(beatText)) addNatal("Rising");
    for (const s of SIGN_NAMES) {
      if (new RegExp(`\\b${s}\\b`, "i").test(beatText)) addSign(s);
    }
  }

  // Strictly obey Magic Square Precision Law (FLAG-B02 / FLAG-S04):
  // NEVER use blanket `activeSigns` to light unrelated natal planets in that sign!
  // Only `magicSquareBodies` (verified mentioned natal placements) + `activeElement`
  // (all verified placements in that element during Ch VI Elements) illuminate cells.
  const magicSquareBodies = [...natalSet];
  const magicSquareSigns = [];

  return {
    natalBodies: [...natalSet],
    liveBodies: [...liveSet],
    allBodies: [...new Set([...liveSet, ...natalSet])],
    signs: [...signSet],
    zodiacConstellations: [...zodiacConSet],
    elements: [...elementSet],
    activeElement,
    houses: [...houseSet],
    activeHouse: houseSet.size ? [...houseSet][0] : null,
    aspect: beam
      ? {
          name: beam.aspectName,
          angleDeg: toFiniteNumberOrNull(beam.angleDeg),
          orbDeg: toFiniteNumberOrNull(beam.orbDeg),
          fromBody: beam.fromBody,
          toNatalBody: beam.toNatalBody,
        }
      : (toFiniteNumberOrNull(beat?.portal?.angleDeg ?? beat?.aspectAngle) !== null
          ? {
              name: beat?.aspectName || step?.aspectName || "Aspect",
              angleDeg: toFiniteNumberOrNull(beat?.portal?.angleDeg ?? beat?.aspectAngle),
              orbDeg: null,
              fromBody: null,
              toNatalBody: null,
            }
          : null),
    cusp: st.cusp || null,
    magicSquareBodies,
    magicSquareSigns,
  };
}
