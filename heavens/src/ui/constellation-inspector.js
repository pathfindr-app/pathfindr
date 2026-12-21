/**
 * Map of the Heavens — Interactive Celestial Dossier & Superimposed Star Map
 * ==========================================================================
 * Powers:
 *   1. Canonical astronomical/astrological target detail extraction (`extractConstellationDetail`,
 *      `extractTargetDetail`, `formatBayer`, `ROMAN_NUMERALS`) shared with the Planisphere Spandrels.
 *   2. Gently Blurred Boxless Full Editorial Dossier Overlay (`#constellation-overlay`) opened via
 *      2-step click-to-expand on Desktop spandrels or tapping the bottom cue on Mobile, with a
 *      top hairline Stack Switcher (`I..X`) across up to 10 stacked targets.
 *   3. Mobile Boxless Bottom Summary Cue sitting cleanly beneath the circular sky disc.
 */

import { ENTITY_SLOTS } from "../contracts.js";
import { getConstellationLore } from "../data/constellation-lore.js";
import {
  RETROGRADE_GUIDE,
  UI_LEXICON,
  getBodyMeaning,
  getSignMeaning,
} from "../data/esoteric-lexicon.js";
import { eclipticLonToZodiac } from "../ephemeris/astrology.js";
import {
  findIauConstellationForJ2000Vec,
  j2000VecToEquatorial,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";

export const ROMAN_NUMERALS = Object.freeze([
  "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
]);

const GREEK_BAYER = Object.freeze({
  Alp: "\u03b1", Bet: "\u03b2", Gam: "\u03b3", Del: "\u03b4", Eps: "\u03b5",
  Zet: "\u03b6", Eta: "\u03b7", The: "\u03b8", Iot: "\u03b9", Kap: "\u03ba",
  Lam: "\u03bb", Mu:  "\u03bc", Nu:  "\u03bd", Xi:  "\u03be", Omi: "\u03bf",
  Pi:  "\u03c0", Rho: "\u03c1", Sig: "\u03c3", Tau: "\u03c4", Ups: "\u03c5",
  Phi: "\u03c6", Chi: "\u03c7", Psi: "\u03c8", Ome: "\u03c9",
});

const FEATURE_LORE = Object.freeze({
  [ENTITY_SLOTS.MILKY_WAY]: {
    kicker: "Galactic Plane",
    title: "MILKY WAY",
    meaning: "Via Lactea \u00b7 Our Home Spiral Galaxy",
    note: "A luminous river of billions of unresolved stars seen edge-on along the Galactic plane, arched overhead across the winter and summer skies.",
  },
  [ENTITY_SLOTS.ECLIPTIC]: {
    kicker: "Primary Great Circle",
    title: "ECLIPTIC",
    meaning: "Apparent Annual Path of the Sun",
    note: "Inclined 23.44\u00b0 to the Celestial Equator; the Sun, Moon, and naked-eye planets travel along this great circle through the zodiac constellations.",
  },
  [ENTITY_SLOTS.EQUATOR]: {
    kicker: "Primary Great Circle",
    title: "CELESTIAL EQUATOR",
    meaning: "Projection of Earth's Equator (Dec 0\u00b0)",
    note: "Divides the celestial sphere into Northern and Southern hemispheres, intersecting the Ecliptic at the vernal and autumnal equinoxes.",
  },
  [ENTITY_SLOTS.MERIDIAN]: {
    kicker: "Observer Great Circle",
    title: "LOCAL MERIDIAN",
    meaning: "North\u2013Zenith\u2013South Transit Arc",
    note: "Passes directly overhead from the North Horizon through the Pole Star and Zenith to the South Horizon; celestial bodies culminate highest as they cross it.",
  },
  [ENTITY_SLOTS.ZENITH]: {
    kicker: "Observer Point",
    title: "ZENITH",
    meaning: "Direct Overhead Point (Alt 90\u00b0)",
    note: "The exact point on the celestial sphere directly above the observer's local horizon center.",
  },
  [ENTITY_SLOTS.POLE_STAR]: {
    kicker: "Circumpolar Anchor",
    title: "POLE STAR \u00b7 POLARIS",
    meaning: "Alpha Ursae Minoris \u00b7 North Celestial Pivot",
    note: "Lies less than one degree from the North Celestial Pole; its altitude above the northern horizon equals the observer's geographic latitude.",
  },
});

const PLANET_LORE = Object.freeze({
  Sun: "Our central G2V main-sequence star; its ecliptic longitude defines the tropical zodiac and seasonal solstices.",
  Moon: "Earth's natural satellite, completing a sidereal orbit every 27.3 days and waxing/waning through a 29.5-day synodic cycle.",
  Mercury: "Swift innermost rocky planet, never straying more than 28\u00b0 from the Sun and turning retrograde three to four times each year.",
  Venus: "Shrouded in reflective sulfuric clouds, shining as the brightest planetary beacon in the morning or evening sky.",
  Mars: "The iron-oxide red wanderer, tracing dramatic retrograde loops across the zodiac near each biennial opposition.",
  Jupiter: "Largest planet of the Solar System, advancing roughly one zodiac constellation per year accompanied by its four Galilean moons.",
  Saturn: "Ringed gas giant marking the outermost classical naked-eye boundary of the ancient cosmos, circling the zodiac every 29.5 years.",
});

export function formatBayer(bayerRaw) {
  if (!bayerRaw) return "";
  const s = String(bayerRaw).trim();
  const m = /^([A-Za-z]+)(.*)$/.exec(s);
  if (!m) return s;
  const g = GREEK_BAYER[m[1]];
  return g ? `${g}${m[2]}` : s;
}

function bvToStarColor(bv, presetId) {
  if (presetId === "AHSOKA_HOLO") {
    if (bv < 0.0) return "#9ceeff";
    if (bv < 0.45) return "#fff6dd";
    if (bv < 0.95) return "#f7cf6a";
    return "#ff9d5c";
  }
  if (presetId === "GILDED_OBSIDIAN") {
    if (bv < 0.0) return "#f7ebd0";
    if (bv < 0.6) return "#f4ca68";
    return "#e8a048";
  }
  if (presetId === "ROSE_AMETHYST") {
    if (bv < 0.0) return "#ffffff";
    if (bv < 0.55) return "#fff2f9";
    return "#f5d4e8";
  }
  if (presetId === "DUNE_TAROT") {
    if (bv < 0.0) return "#9ce4ff";
    if (bv < 0.5) return "#fff1cf";
    if (bv < 0.95) return "#f5c56b";
    return "#e38d3c";
  }
  if (presetId === "CELESTIAL_EMERALD") {
    if (bv < 0.0) return "#e2fff4";
    if (bv < 0.55) return "#f7eccb";
    return "#dfc17c";
  }
  if (presetId === "CELESTIAL_SKY") {
    if (bv < 0.0) return "#ffffff";
    if (bv < 0.55) return "#f4faff";
    return "#fff4cf";
  }
  if (presetId === "ARCHIVAL_SUN") {
    if (bv < 0.0) return "#1f3242";
    if (bv < 0.55) return "#261d10";
    return "#4a3318";
  }
  if (bv < 0.0) return "#e8edf5";
  if (bv < 0.5) return "#efe7d3";
  if (bv < 1.0) return "#e6d2a8";
  return "#dfb68c";
}

function paletteForPreset(presetId) {
  if (presetId === "AHSOKA_HOLO") {
    return {
      gridLine: "rgba(232, 196, 104, 0.22)",
      engraving: "rgba(232, 196, 104, 0.32)",
      asterism: "rgba(246, 212, 121, 0.84)",
      asterismGlow: "rgba(124, 238, 255, 0.24)",
      leader: "rgba(232, 196, 104, 0.52)",
      leaderActive: "rgba(124, 238, 255, 0.94)",
      label: "#f2e2bc",
      labelActive: "#7ceeff",
      ring: "rgba(232, 196, 104, 0.36)",
    };
  }
  if (presetId === "GILDED_OBSIDIAN") {
    return {
      gridLine: "rgba(229, 184, 86, 0.20)",
      engraving: "rgba(210, 158, 68, 0.28)",
      asterism: "rgba(248, 215, 127, 0.78)",
      asterismGlow: "rgba(240, 190, 82, 0.22)",
      leader: "rgba(240, 190, 82, 0.48)",
      leaderActive: "#84e6ff",
      label: "#f4e4bf",
      labelActive: "#fff5d8",
      ring: "rgba(240, 190, 82, 0.28)",
    };
  }
  if (presetId === "ROSE_AMETHYST") {
    return {
      gridLine: "rgba(246, 216, 236, 0.24)",
      engraving: "rgba(232, 196, 222, 0.34)",
      asterism: "rgba(255, 246, 252, 0.86)",
      asterismGlow: "rgba(244, 180, 221, 0.26)",
      leader: "rgba(244, 198, 226, 0.56)",
      leaderActive: "#ffffff",
      label: "#fff6fb",
      labelActive: "#f7c4e6",
      ring: "rgba(244, 198, 226, 0.38)",
    };
  }
  if (presetId === "DUNE_TAROT") {
    return {
      gridLine: "rgba(235, 178, 88, 0.22)",
      engraving: "rgba(214, 150, 62, 0.30)",
      asterism: "rgba(247, 205, 120, 0.84)",
      asterismGlow: "rgba(73, 198, 255, 0.22)",
      leader: "rgba(235, 178, 88, 0.54)",
      leaderActive: "#49c6ff",
      label: "#f7e2b8",
      labelActive: "#6cd4ff",
      ring: "rgba(235, 178, 88, 0.34)",
    };
  }
  if (presetId === "CELESTIAL_EMERALD") {
    return {
      gridLine: "rgba(222, 197, 138, 0.20)",
      engraving: "rgba(191, 167, 117, 0.30)",
      asterism: "rgba(243, 224, 178, 0.82)",
      asterismGlow: "rgba(126, 240, 200, 0.22)",
      leader: "rgba(222, 197, 138, 0.50)",
      leaderActive: "#7ef0c8",
      label: "#f5e8c8",
      labelActive: "#98f5d6",
      ring: "rgba(222, 197, 138, 0.32)",
    };
  }
  if (presetId === "CELESTIAL_SKY") {
    return {
      gridLine: "rgba(232, 246, 255, 0.24)",
      engraving: "rgba(213, 233, 247, 0.34)",
      asterism: "rgba(255, 255, 255, 0.88)",
      asterismGlow: "rgba(255, 242, 184, 0.28)",
      leader: "rgba(232, 246, 255, 0.58)",
      leaderActive: "#fff2b8",
      label: "#f8fcff",
      labelActive: "#fff2b8",
      ring: "rgba(232, 246, 255, 0.40)",
    };
  }
  if (presetId === "ARCHIVAL_SUN") {
    return {
      gridLine: "rgba(58, 44, 22, 0.22)",
      engraving: "rgba(92, 74, 43, 0.36)",
      asterism: "rgba(38, 29, 16, 0.84)",
      asterismGlow: "rgba(22, 93, 122, 0.22)",
      leader: "rgba(58, 44, 22, 0.56)",
      leaderActive: "#165d7a",
      label: "#261d10",
      labelActive: "#165d7a",
      ring: "rgba(58, 44, 22, 0.36)",
    };
  }
  return {
    gridLine: "rgba(217, 197, 152, 0.18)",
    engraving: "rgba(180, 170, 148, 0.26)",
    asterism: "rgba(232, 222, 198, 0.74)",
    asterismGlow: "rgba(217, 197, 152, 0.18)",
    leader: "rgba(217, 197, 152, 0.46)",
    leaderActive: "#7bdcff",
    label: "#e8dec6",
    labelActive: "#ffffff",
    ring: "rgba(217, 197, 152, 0.24)",
  };
}

function buildTangentBasis(centerVec) {
  const cl = Math.hypot(centerVec[0], centerVec[1], centerVec[2]) || 1;
  const cx = centerVec[0] / cl;
  const cy = centerVec[1] / cl;
  const cz = centerVec[2] / cl;

  let px = 0, py = 0, pz = 1;
  if (Math.abs(cz) > 0.96) { px = 0; py = 1; pz = 0; }

  let ex = py * cz - pz * cy;
  let ey = pz * cx - px * cz;
  let ez = px * cy - py * cx;
  const el = Math.hypot(ex, ey, ez) || 1;
  ex /= el; ey /= el; ez /= el;

  const nx = cy * ez - cz * ey;
  const ny = cz * ex - cx * ez;
  const nz = cx * ey - cy * ex;

  return { c: [cx, cy, cz], e: [ex, ey, ez], n: [nx, ny, nz] };
}

function projectToTangent(vec, basis) {
  const dot = vec[0] * basis.c[0] + vec[1] * basis.c[1] + vec[2] * basis.c[2];
  if (dot <= 0.05) return null;
  const inv = 1.0 / (1.0 + dot);
  const xe = vec[0] * basis.e[0] + vec[1] * basis.e[1] + vec[2] * basis.e[2];
  const yn = vec[0] * basis.n[0] + vec[1] * basis.n[1] + vec[2] * basis.n[2];
  return [-xe * inv, yn * inv];
}

function drawStarGlyph(ctx, x, y, mag, color, isHighlighted) {
  const r = mag < 1.2 ? 5.2 : (mag < 2.2 ? 4.0 : (mag < 3.2 ? 2.9 : (mag < 4.3 ? 2.0 : 1.2)));
  ctx.save();
  ctx.translate(x, y);
  if (isHighlighted) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.4 + 3, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.globalAlpha = 1.0;
  }
  ctx.fillStyle = color;
  if (mag < 2.5) {
    const rays = mag < 1.5 ? 8 : 6;
    const innerR = r * 0.34;
    ctx.beginPath();
    for (let i = 0; i < rays * 2; i++) {
      const a = (Math.PI * i) / rays - Math.PI * 0.5;
      const rad = i % 2 === 0 ? r : innerR;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Extract all stars, asterism segments, and engraving strokes for a given constellation `entityIndex`.
 */
export function extractConstellationDetail(entityIndex, catalogs, skyState = null) {
  const conMeta = catalogs?.constellationByEntity?.get(entityIndex);
  if (!conMeta) return null;

  const starsData = catalogs.stars;
  const namedMap = catalogs.namedStarByIndex;
  const M = skyState?.skyMatrix || null;

  const conStars = [];
  for (let i = 0; i < starsData.count; i++) {
    if (starsData.conEntityIdx[i] !== entityIndex) continue;
    const i3 = i * 3;
    const ex = starsData.positions[i3];
    const ey = starsData.positions[i3 + 1];
    const ez = starsData.positions[i3 + 2];
    const mag = starsData.mags[i];
    const bv = starsData.bvs[i];
    const ns = namedMap?.get(i) || null;
    const bayerFmt = ns?.bayer ? formatBayer(ns.bayer) : "";
    const properName = ns?.name ? String(ns.name).trim() : "";
    const displayName = properName || (bayerFmt ? `${bayerFmt} ${conMeta.iauCode}` : `HIP ${ns?.hip || i + 1}`);

    let visibleNow = true;
    if (M) {
      const enuZ = M[2] * ex + M[5] * ey + M[8] * ez;
      visibleNow = enuZ >= 0.0;
    }

    conStars.push({
      starIndex: i,
      vec: [ex, ey, ez],
      mag,
      bv,
      properName,
      bayer: bayerFmt,
      displayName,
      hasProperName: Boolean(properName),
      hasDesignation: Boolean(properName || bayerFmt),
      visibleNow,
    });
  }

  conStars.sort((a, b) => a.mag - b.mag);

  const astEntry = (catalogs.meta?.asterisms || []).find(
    (a) => a.conEntityIdx === entityIndex || a.iauCode === conMeta.iauCode
  );
  const asterismSegments = astEntry?.segments || [];

  const engravingPolylines = [];
  const cBin = catalogs.constellations;
  if (cBin && cBin.strokes && cBin.positions) {
    const { conEntityIdx, vertOffset, vertCount } = cBin.strokes;
    const pos = cBin.positions;
    for (let s = 0; s < cBin.strokeCount; s++) {
      if (conEntityIdx[s] !== entityIndex) continue;
      const vo = vertOffset[s];
      const vc = vertCount[s];
      if (vc < 2) continue;
      const poly = new Array(vc);
      for (let k = 0; k < vc; k++) {
        const vi = (vo + k) * 3;
        poly[k] = [pos[vi], pos[vi + 1], pos[vi + 2]];
      }
      engravingPolylines.push(poly);
    }
  }

  const rawBounds = catalogs?.meta?.boundaries || catalogs?.boundaries || [];
  const targetIauLow = String(conMeta.iauCode || "").toLowerCase();
  const boundaryPolygons = [];
  for (const poly of rawBounds) {
    if (!poly || !Array.isArray(poly.points) || poly.points.length < 3) continue;
    const polyIauLow = String(poly.iauCode || "").toLowerCase();
    const isSerpensAlias = targetIauLow === "ser" && (polyIauLow === "ser1" || polyIauLow === "ser2");
    if (poly.conEntityIdx === entityIndex || (targetIauLow && (polyIauLow === targetIauLow || isSerpensAlias))) {
      boundaryPolygons.push(poly.points);
    }
  }

  return {
    kind: "constellation",
    entityIndex,
    meta: conMeta,
    stars: conStars,
    asterismSegments,
    engravingPolylines,
    boundaryPolygons,
    visibleStarCount: conStars.filter((s) => s.visibleNow).length,
  };
}

export function extractTargetDetail(entityIndex, catalogs, skyState, natalChart) {
  const conDetail = extractConstellationDetail(entityIndex, catalogs, skyState);
  if (conDetail) {
    const lore = getConstellationLore(conDetail.meta.iauCode, conDetail.meta.name);
    // Strict Heavens Law 3: IAU constellations are fixed astronomical sky regions, NEVER
    // tropical zodiac signs or natal placements (precession shifts tropical signs ~24° off IAU stars).
    const topNamed = conDetail.stars.filter((s) => s.hasProperName).slice(0, 3).map((s) => s.properName);
    const liveHoriz = conDetail.meta.centroidJ2000 && skyState?.skyMatrix
      ? projectJ2000ToLiveAltAz(conDetail.meta.centroidJ2000, skyState.skyMatrix)
      : null;
    const eqJ2000 = conDetail.meta.centroidJ2000
      ? j2000VecToEquatorial(conDetail.meta.centroidJ2000)
      : null;
    const angRadDeg = toFiniteNumberOrNull(conDetail.meta.angularRadiusDeg);
    const facts = [];
    if (liveHoriz) {
      facts.push({ key: "Altitude", val: `${liveHoriz.altDeg.toFixed(1)}\u00b0` });
      facts.push({
        key: "Azimuth",
        val: `${liveHoriz.azDeg.toFixed(1)}\u00b0${liveHoriz.compassDir ? ` (${liveHoriz.compassDir})` : ""}`,
      });
      facts.push({
        key: "Visibility",
        val: liveHoriz.aboveHorizon
          ? "Above horizon"
          : (conDetail.visibleStarCount > 0 ? "Partially above horizon" : "Below horizon"),
      });
    } else {
      facts.push({
        key: "Visibility",
        val: conDetail.visibleStarCount > 0 ? "Above horizon" : "Below horizon",
      });
    }
    if (eqJ2000) {
      facts.push({ key: "J2000 RA / Dec", val: `${eqJ2000.raFormatted} \u00b7 ${eqJ2000.decFormatted}` });
    }
    if (angRadDeg !== null) {
      facts.push({ key: "Angular Span", val: `~${(angRadDeg * 2).toFixed(1)}\u00b0 (${angRadDeg.toFixed(1)}\u00b0 radius)` });
    }
    const summaryBits = [
      `${conDetail.visibleStarCount} stars visible`,
      topNamed.length ? topNamed.join(", ") : `${conDetail.stars.length} cataloged`,
    ];
    return {
      ...conDetail,
      signMeta: null,
      kicker: `IAU Constellation  \u00b7  ${conDetail.meta.iauCode}`,
      title: String(conDetail.meta.name || conDetail.meta.iauCode).toUpperCase(),
      shortTitle: String(conDetail.meta.name || conDetail.meta.iauCode),
      meaning: lore.meaning,
      subtitle: `${lore.meaning}  \u00b7  ${lore.era}`,
      natalLine: "",
      lore,
      summaryLine: summaryBits.join("  \u00b7  "),
      facts,
    };
  }

  // Planets / Moon / Sun (computeSolarSystem natively includes Pluto)
  for (const [pName, pIdx] of Object.entries(ENTITY_SLOTS.PLANET_IDS)) {
    if (pIdx !== entityIndex) continue;
    const body = (skyState?.planets || []).find((b) => b.name === pName) || null;
    const bodyEclLon = toFiniteNumberOrNull(body?.eclLonDeg);
    const bodyAltDeg = toFiniteNumberOrNull(body?.altDeg);
    const bodyAzDeg = toFiniteNumberOrNull(body?.azDeg);
    const bodyRaDeg = toFiniteNumberOrNull(body?.raDeg);
    const bodyDecDeg = toFiniteNumberOrNull(body?.decDeg);
    const bodyMag = toFiniteNumberOrNull(body?.mag);
    const bodyPhasePct = toFiniteNumberOrNull(body?.phasePct);
    const zod = body && bodyEclLon !== null ? eclipticLonToZodiac(bodyEclLon) : null;
    const hostCon = body && Array.isArray(body.j2000Vec)
      ? findIauConstellationForJ2000Vec(body.j2000Vec, catalogs)
      : null;
    const bodyMeaning = getBodyMeaning(pName);
    const signMeaning = zod ? getSignMeaning(zod.name) : null;
    const isLum = pName === "Moon" || pName === "Sun";
    const facts = [];
    if (body) {
      if (bodyAltDeg !== null) facts.push({ key: "Altitude", val: `${bodyAltDeg.toFixed(1)}\u00b0` });
      if (bodyAzDeg !== null) facts.push({ key: "Azimuth", val: `${bodyAzDeg.toFixed(1)}\u00b0` });
      if (zod) facts.push({ key: "Tropical Sign", val: `${zod.name} ${zod.degFormatted}` });
      if (hostCon?.name) facts.push({ key: "Sky Backdrop", val: `${hostCon.name} stars` });
      if (bodyMag !== null) facts.push({ key: "Brightness", val: `m ${bodyMag.toFixed(2)}` });
      if (pName === "Moon" && bodyPhasePct !== null) {
        facts.push({ key: "Illumination", val: `${Math.round(bodyPhasePct)}%` });
      }
      if (!isLum) {
        facts.push({ key: "Motion", val: body.isRetrograde ? "Retrograde" : "Direct" });
      }
    }
    const meaning = pName === "Moon" && bodyPhasePct !== null
      ? `${bodyMeaning?.shortRole || "Inner Tide"} \u00b7 ${Math.round(bodyPhasePct)}% Illuminated`
      : (bodyMeaning?.shortRole
          ? `${bodyMeaning.shortRole}${zod ? ` \u00b7 ${zod.name} ${zod.degFormatted}` : ""}`
          : (zod ? `${zod.name} ${zod.degFormatted}` : (isLum ? "Luminary" : "Wandering Planet")));
    const altSummary = bodyAltDeg !== null ? `${bodyAltDeg.toFixed(1)}\u00b0` : "\u2014";
    const azSummary = bodyAzDeg !== null ? `${bodyAzDeg.toFixed(0)}\u00b0` : "\u2014";
    const summaryLine = body
      ? `Altitude ${altSummary} \u00b7 Azimuth ${azSummary}${hostCon?.name ? ` \u00b7 In ${hostCon.name} stars` : ""}`
      : "Solar System Body";
    const plainEsoteric = [
      bodyMeaning?.plainIntro || PLANET_LORE[pName] || "",
      zod && signMeaning ? `Currently moving through Tropical ${zod.name} (${signMeaning.essence}): ${signMeaning.plainSummary}` : "",
      body?.isRetrograde ? RETROGRADE_GUIDE.shortNote : "",
    ].filter(Boolean).join(" ");
    return {
      kind: "body",
      entityIndex,
      body: {
        name: pName,
        isRetrograde: Boolean(body?.isRetrograde),
        visible: Boolean(body?.visible),
        altDeg: bodyAltDeg,
        azDeg: bodyAzDeg,
        raDeg: bodyRaDeg,
        decDeg: bodyDecDeg,
        eclLonDeg: bodyEclLon,
        mag: bodyMag,
        phasePct: bodyPhasePct,
        zodiac: zod,
      },
      hostConstellation: hostCon
        ? {
            name: hostCon.name,
            iauCode: hostCon.iauCode,
            entityIndex: hostCon.entityIndex,
          }
        : null,
      bodyMeaning,
      signMeaning,
      kicker: isLum ? "Solar System Luminary" : "Wandering Planet",
      title: pName.toUpperCase(),
      shortTitle: pName,
      meaning,
      subtitle: meaning,
      natalLine: "",
      lore: {
        meaning,
        era: bodyMeaning?.astronomicalNote || "Solar System",
        note: plainEsoteric || PLANET_LORE[pName] || "",
        names: [],
      },
      summaryLine,
      facts,
    };
  }

  // Great Circles / Milky Way / Zenith / Pole Star
  const feat = FEATURE_LORE[entityIndex];
  if (feat) {
    return {
      kind: "feature",
      entityIndex,
      kicker: feat.kicker,
      title: feat.title,
      shortTitle: feat.title,
      meaning: feat.meaning,
      subtitle: feat.meaning,
      natalLine: "",
      lore: { meaning: feat.meaning, era: "Celestial Coordinate", note: feat.note, names: [] },
      summaryLine: feat.meaning,
      facts: [],
    };
  }

  return null;
}

/**
 * Unified Boxless Editorial Dossier & Mobile Summary Cue controller.
 */
export function createConstellationInspector({
  overlayEl,
  editorialEl,
  stackNavEl,
  canvasEl,
  kickerEl,
  titleEl,
  subtitleEl,
  natalBadgeEl,
  loreWrapEl,
  ephemerisFactsEl,
  figureWrapEl,
  starsSectionEl,
  starsMetaEl,
  starListEl,
  // Mobile bottom summary cue
  mobileCueEl,
  cueNumeralEl,
  cueTitleEl,
  cueMeaningEl,
  cueSummaryEl,
  cuePromptEl,
  // Callbacks & reactive SSOT store
  onSelectStackEntry = null,
  onExpandOverlay = null,
  onCloseOverlay = null,
  onMobileCueTap = null,
  stateBus = null,
  getCatalogs = null,
}) {
  let currentDetail = null;
  let currentStackDetails = [];
  let currentPresetId = "AHSOKA_HOLO";
  let hoveredStarIndex = -1;
  let overlayOpen = false;
  let hideTimer = null;
  const starHitsByCanvas = new WeakMap();

  function renderChartOnCanvas(targetCanvas, detail) {
    if (!targetCanvas || !detail || detail.kind !== "constellation") return;
    const pal = paletteForPreset(currentPresetId);
    const rect = targetCanvas.getBoundingClientRect();
    const cssW = Math.max(220, Math.round(rect.width || targetCanvas.width || 440));
    const cssH = Math.max(150, Math.round(rect.height || targetCanvas.height || 200));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (targetCanvas.width !== Math.round(cssW * dpr) || targetCanvas.height !== Math.round(cssH * dpr)) {
      targetCanvas.width = Math.round(cssW * dpr);
      targetCanvas.height = Math.round(cssH * dpr);
    }

    const ctx = targetCanvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Subtle astrolabe circular reticle guide (no box!)
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 0.8;
    const ringR = Math.min(cssW, cssH) * 0.43;
    const cx0 = cssW * 0.5;
    const cy0 = cssH * 0.5;
    ctx.beginPath();
    ctx.arc(cx0, cy0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx0, cy0 - ringR - 4); ctx.lineTo(cx0, cy0 - ringR + 3);
    ctx.moveTo(cx0, cy0 + ringR - 3); ctx.lineTo(cx0, cy0 + ringR + 4);
    ctx.moveTo(cx0 - ringR - 4, cy0); ctx.lineTo(cx0 - ringR + 3, cy0);
    ctx.moveTo(cx0 + ringR - 3, cy0); ctx.lineTo(cx0 + ringR + 4, cy0);
    ctx.stroke();

    const { meta, stars, asterismSegments, engravingPolylines } = detail;
    const center = meta.centroidJ2000 || (stars[0]?.vec ?? [1, 0, 0]);
    const basis = buildTangentBasis(center);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    function includePt(pt) {
      if (!pt) return;
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }

    const projAst = [];
    for (const seg of asterismSegments) {
      const p0 = projectToTangent(seg[0], basis);
      const p1 = projectToTangent(seg[1], basis);
      if (p0 && p1) {
        includePt(p0);
        includePt(p1);
        projAst.push([p0, p1]);
      }
    }

    const projStars = [];
    for (const st of stars) {
      const p = projectToTangent(st.vec, basis);
      if (!p) continue;
      if (st.mag < 4.6 || st.hasDesignation || stars.length <= 16) {
        includePt(p);
      }
      projStars.push({ ...st, p });
    }

    if (!Number.isFinite(minX)) {
      minX = -0.1; maxX = 0.1; minY = -0.1; maxY = 0.1;
    }

    const spanX = Math.max(0.035, maxX - minX);
    const spanY = Math.max(0.035, maxY - minY);
    const midX = (minX + maxX) * 0.5;
    const midY = (minY + maxY) * 0.5;
    // Scale strictly so EVERY asterism vertex & bright star fits INSIDE the circular reticle!
    let maxRadTan = 0.025;
    for (const st of projStars) {
      if (st.mag < 4.6 || st.hasDesignation || stars.length <= 16) {
        const d = Math.hypot(st.p[0] - midX, st.p[1] - midY);
        if (d > maxRadTan) maxRadTan = d;
      }
    }
    for (const [a, b] of projAst) {
      const da = Math.hypot(a[0] - midX, a[1] - midY);
      const db = Math.hypot(b[0] - midX, b[1] - midY);
      if (da > maxRadTan) maxRadTan = da;
      if (db > maxRadTan) maxRadTan = db;
    }
    const scale = Math.min(
      (ringR * 0.84) / maxRadTan,
      (cssW * 0.72) / spanX,
      (cssH * 0.76) / spanY
    );
    const toPx = (pt) => [
      cx0 + (pt[0] - midX) * scale,
      cy0 - (pt[1] - midY) * scale,
    ];

    const boundaryPolys = Array.isArray(detail.boundaryPolygons) ? detail.boundaryPolygons : [];
    if (boundaryPolys.length > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx0, cy0, Math.max(4, ringR - 1), 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = pal.gridLine;
      ctx.lineWidth = 0.85;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (const pts of boundaryPolys) {
        if (!Array.isArray(pts) || pts.length < 3) continue;
        let started = false;
        let firstPx = null;
        for (let k = 0; k < pts.length; k++) {
          const tp = projectToTangent(pts[k], basis);
          if (!tp) { started = false; continue; }
          const [px, py] = toPx(tp);
          if (!started) {
            ctx.moveTo(px, py);
            firstPx = [px, py];
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        if (started && firstPx) {
          ctx.lineTo(firstPx[0], firstPx[1]);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    if (engravingPolylines.length > 0) {
      ctx.save();
      ctx.strokeStyle = pal.engraving;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (const poly of engravingPolylines) {
        let started = false;
        for (let k = 0; k < poly.length; k++) {
          const tp = projectToTangent(poly[k], basis);
          if (!tp) { started = false; continue; }
          const [px, py] = toPx(tp);
          if (!started) { ctx.moveTo(px, py); started = true; }
          else ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    if (projAst.length > 0) {
      ctx.save();
      ctx.strokeStyle = pal.asterismGlow;
      ctx.lineWidth = 3.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const [a, b] of projAst) {
        const [x0, y0] = toPx(a);
        const [x1, y1] = toPx(b);
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      }
      ctx.stroke();

      ctx.strokeStyle = pal.asterism;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const [a, b] of projAst) {
        const [x0, y0] = toPx(a);
        const [x1, y1] = toPx(b);
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      }
      ctx.stroke();
      ctx.restore();
    }

    const hits = [];
    const labelCandidates = [];
    for (const st of projStars) {
      const [px, py] = toPx(st.p);
      if (px < 6 || px > cssW - 6 || py < 6 || py > cssH - 6) continue;
      const isHl = st.starIndex === hoveredStarIndex;
      const col = isHl ? "#7ceeff" : bvToStarColor(st.bv, currentPresetId);
      drawStarGlyph(ctx, px, py, st.mag, col, isHl);
      hits.push({ starIndex: st.starIndex, x: px, y: py, r: 12 });
      if (st.hasProperName || (st.hasDesignation && labelCandidates.length < 8) || isHl) {
        labelCandidates.push({ ...st, px, py, isHl });
      }
    }
    starHitsByCanvas.set(targetCanvas, hits);

    const placedBoxes = [];
    const astPxSegs = projAst.map(([a, b]) => [...toPx(a), ...toPx(b)]);
    const brightStarPts = projStars
      .filter((s) => s.mag < 4.2 || s.hasProperName)
      .map((s) => {
        const [sx, sy] = toPx(s.p);
        return { x: sx, y: sy, r: s.mag < 2.0 ? 8 : 5.5 };
      });

    function segHitsBox(x0, y0, x1, y1, bx, by, bw, bh) {
      const xMin = bx - 2, xMax = bx + bw + 2, yMin = by - 1.5, yMax = by + bh + 1.5;
      if (Math.max(x0, x1) < xMin || Math.min(x0, x1) > xMax || Math.max(y0, y1) < yMin || Math.min(y0, y1) > yMax) {
        return false;
      }
      // Sample 6 points along the segment (fast, exact enough for 12px high boxes)
      for (let t = 0; t <= 6; t++) {
        const f = t / 6;
        const px = x0 + (x1 - x0) * f;
        const py = y0 + (y1 - y0) * f;
        if (px >= xMin && px <= xMax && py >= yMin && py <= yMax) return true;
      }
      return false;
    }

    function overlaps(bx, by, bw, bh, skipStarIdx = -1) {
      if (bx < 6 || by < 6 || bx + bw > cssW - 6 || by + bh > cssH - 6) return true;
      for (const b of placedBoxes) {
        if (!(bx + bw + 5 < b.x || bx > b.x + b.w + 5 || by + bh + 4 < b.y || by > b.y + b.h + 4)) {
          return true;
        }
      }
      for (let i = 0; i < brightStarPts.length; i++) {
        const sp = brightStarPts[i];
        const cx = Math.max(bx, Math.min(sp.x, bx + bw));
        const cy = Math.max(by, Math.min(sp.y, by + bh));
        if (Math.hypot(sp.x - cx, sp.y - cy) < sp.r) return true;
      }
      for (let i = 0; i < astPxSegs.length; i++) {
        const [x0, y0, x1, y1] = astPxSegs[i];
        if (segHitsBox(x0, y0, x1, y1, bx, by, bw, bh)) return true;
      }
      return false;
    }

    labelCandidates.sort((a, b) => {
      if (a.isHl !== b.isHl) return a.isHl ? -1 : 1;
      if (a.hasProperName !== b.hasProperName) return a.hasProperName ? -1 : 1;
      return a.mag - b.mag;
    });

    const maxLabels = Math.min(cssW < 340 ? 5 : 8, labelCandidates.length);
    ctx.textBaseline = "middle";
    for (let i = 0; i < maxLabels; i++) {
      const st = labelCandidates[i];
      const lblTxt = st.properName || st.displayName;
      ctx.font = st.isHl
        ? '600 12.5px "EB Garamond", Georgia, serif'
        : '400 11.5px "EB Garamond", Georgia, serif';
      const tw = ctx.measureText(lblTxt).width;
      const th = 13;

      const offsets = [
        [14, -12], [14, 12], [-14 - tw, -12], [-14 - tw, 12],
        [20, 0], [-20 - tw, 0], [-tw * 0.5, -18], [-tw * 0.5, 18],
        [24, -18], [-24 - tw, -18], [24, 18], [-24 - tw, 18],
        [28, -6], [-28 - tw, -6], [28, 8], [-28 - tw, 8],
      ];

      let chosen = null;
      for (const [ox, oy] of offsets) {
        const bx = st.px + ox;
        const by = st.py + oy - th * 0.5;
        if (!overlaps(bx, by, tw, th)) {
          chosen = { bx, by, tx: bx, ty: st.py + oy };
          break;
        }
      }
      if (!chosen) continue;

      placedBoxes.push({ x: chosen.bx, y: chosen.by, w: tw, h: th });

      const anchorX = chosen.bx > st.px ? chosen.bx - 3 : chosen.bx + tw + 3;
      const anchorY = chosen.ty;
      const dx = anchorX - st.px;
      const dy = anchorY - st.py;
      const dl = Math.hypot(dx, dy) || 1;
      const startOff = st.mag < 2.0 ? 6 : 4.5;
      if (dl > startOff + 2) {
        ctx.strokeStyle = st.isHl ? pal.leaderActive : pal.leader;
        ctx.lineWidth = st.isHl ? 1.15 : 0.7;
        ctx.beginPath();
        ctx.moveTo(st.px + (dx / dl) * startOff, st.py + (dy / dl) * startOff);
        ctx.lineTo(anchorX, anchorY);
        ctx.stroke();
      }

      ctx.lineWidth = 3.0;
      ctx.strokeStyle = "rgba(2, 9, 14, 0.78)";
      ctx.strokeText(lblTxt, chosen.tx, chosen.ty);
      ctx.fillStyle = st.isHl ? "#7ceeff" : pal.label;
      ctx.fillText(lblTxt, chosen.tx, chosen.ty);
    }

    const northY = Math.max(9.5, cy0 - ringR - 7);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = 'italic 10px "EB Garamond", Georgia, serif';
    ctx.lineWidth = 4.0;
    ctx.strokeStyle = "rgba(4, 11, 17, 0.94)";
    ctx.strokeText("N", cx0, northY);
    ctx.fillStyle = pal.label;
    ctx.fillText("N", cx0, northY);

    ctx.restore();
  }

  function renderOverlayCanvas() {
    if (!currentDetail || currentDetail.kind !== "constellation") return;
    if (overlayEl && !overlayEl.hidden) {
      renderChartOnCanvas(canvasEl, currentDetail);
    }
  }

  function findStarHitOnCanvas(targetCanvas, clientX, clientY) {
    if (!targetCanvas) return -1;
    const hits = starHitsByCanvas.get(targetCanvas) || [];
    const rect = targetCanvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let hit = -1;
    let bestD = 16;
    for (const st of hits) {
      const d = Math.hypot(x - st.x, y - st.y);
      if (d < bestD) { bestD = d; hit = st.starIndex; }
    }
    return hit;
  }

  function renderLoreInto(container, lore) {
    if (!container) return;
    container.textContent = "";
    if (!lore) return;
    if (lore.note) {
      const note = document.createElement("p");
      note.className = "con-lore-note";
      note.dataset.keepOpen = "true";
      note.textContent = lore.note;
      container.appendChild(note);
    }
    if (lore.names && lore.names.length > 0) {
      const namesLine = document.createElement("p");
      namesLine.className = "con-lore-names";
      namesLine.dataset.keepOpen = "true";
      lore.names.forEach((item, idx) => {
        if (idx > 0) {
          const sep = document.createElement("span");
          sep.className = "con-lore-sep";
          sep.textContent = "\u00b7";
          namesLine.appendChild(sep);
        }
        const em = document.createElement("em");
        em.textContent = `${item.culture} `;
        namesLine.appendChild(em);
        namesLine.appendChild(document.createTextNode(item.name));
      });
      container.appendChild(namesLine);
    }
  }

  function renderFactsInto(container, facts) {
    if (!container) return;
    container.textContent = "";
    if (!facts || facts.length === 0) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    for (const f of facts) {
      const row = document.createElement("div");
      row.className = "dossier-fact-row";
      row.dataset.keepOpen = "true";
      row.innerHTML = `<span class="dossier-fact-key">${f.key}</span><span class="dossier-fact-val">${f.val}</span>`;
      container.appendChild(row);
    }
  }

  function renderStarListInto(container, detail, maxCount = 16) {
    if (!container) return;
    container.textContent = "";
    if (!detail || detail.kind !== "constellation") return;
    const stars = detail.stars;
    const displayStars = stars.filter((s) => s.hasProperName || s.hasDesignation).slice(0, maxCount);
    const listToShow = displayStars.length > 0 ? displayStars : stars.slice(0, Math.min(10, maxCount));

    for (const st of listToShow) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "con-star-row";
      btn.dataset.keepOpen = "true";
      btn.dataset.starIndex = String(st.starIndex);
      if (st.starIndex === hoveredStarIndex) btn.classList.add("is-hovered");

      const dot = document.createElement("span");
      dot.className = "con-star-dot";
      dot.style.background = bvToStarColor(st.bv, currentPresetId);
      btn.appendChild(dot);

      const nameEl = document.createElement("span");
      nameEl.className = "con-star-name";
      nameEl.textContent = st.displayName;
      btn.appendChild(nameEl);

      if (st.properName && st.bayer) {
        const bayerEl = document.createElement("span");
        bayerEl.className = "con-star-bayer";
        bayerEl.textContent = st.bayer;
        btn.appendChild(bayerEl);
      }

      const magEl = document.createElement("span");
      magEl.className = "con-star-mag";
      magEl.textContent = `m ${st.mag.toFixed(2)}`;
      btn.appendChild(magEl);

      btn.addEventListener("mouseenter", () => {
        hoveredStarIndex = st.starIndex;
        syncHoverClasses();
        renderOverlayCanvas();
      });
      btn.addEventListener("mouseleave", () => {
        hoveredStarIndex = -1;
        syncHoverClasses();
        renderOverlayCanvas();
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        hoveredStarIndex = hoveredStarIndex === st.starIndex ? -1 : st.starIndex;
        syncHoverClasses();
        renderOverlayCanvas();
      });
      container.appendChild(btn);
    }
  }

  function syncHoverClasses() {
    if (!starListEl) return;
    for (const r of starListEl.querySelectorAll(".con-star-row")) {
      r.classList.toggle("is-hovered", Number(r.dataset.starIndex) === hoveredStarIndex);
    }
  }

  function renderStackSwitcher() {
    if (!stackNavEl) return;
    stackNavEl.textContent = "";
    if (currentStackDetails.length < 2) {
      stackNavEl.hidden = true;
      return;
    }
    stackNavEl.hidden = false;
    currentStackDetails.forEach((d, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "con-stack-tab";
      btn.dataset.keepOpen = "true";
      if (currentDetail && d.entityIndex === currentDetail.entityIndex) {
        btn.classList.add("is-active");
      }
      const num = document.createElement("span");
      num.className = "con-stack-tab-num";
      num.textContent = ROMAN_NUMERALS[idx] || String(idx + 1);
      btn.appendChild(num);

      const lbl = document.createElement("span");
      lbl.textContent = d.shortTitle || d.title;
      btn.appendChild(lbl);

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onSelectStackEntry === "function") {
          onSelectStackEntry(d.entityIndex);
        }
      });
      stackNavEl.appendChild(btn);
    });
  }

  function populateOverlay(detail, stackIndex = 0) {
    const isCon = detail.kind === "constellation";

    if (kickerEl) kickerEl.textContent = detail.kicker;
    if (titleEl) titleEl.textContent = detail.title;
    if (subtitleEl) subtitleEl.textContent = detail.subtitle;
    if (natalBadgeEl) {
      natalBadgeEl.textContent = detail.natalLine;
      natalBadgeEl.hidden = !detail.natalLine;
    }
    renderLoreInto(loreWrapEl, detail.lore);
    renderFactsInto(ephemerisFactsEl, detail.facts);
    if (figureWrapEl) figureWrapEl.hidden = !isCon;
    if (starsSectionEl) starsSectionEl.hidden = !isCon;
    if (starsMetaEl && isCon) {
      const namedCnt = detail.stars.filter((s) => s.hasProperName).length;
      starsMetaEl.textContent = `${detail.visibleStarCount} visible now  \u00b7  ${detail.stars.length} cataloged  \u00b7  ${namedCnt} named stars`;
    }
    renderStarListInto(starListEl, detail, 16);
    renderStackSwitcher();

    // Sync Mobile Bottom Summary Cue
    if (cueNumeralEl) cueNumeralEl.textContent = ROMAN_NUMERALS[stackIndex] || "I";
    if (cueTitleEl) cueTitleEl.textContent = detail.title;
    if (cueMeaningEl) cueMeaningEl.textContent = detail.meaning;
    if (cueSummaryEl) cueSummaryEl.textContent = detail.summaryLine;
    if (cuePromptEl) cuePromptEl.textContent = UI_LEXICON.mobile.cuePrompt;
  }

  function setStack(details, activeEntityIndex) {
    currentStackDetails = Array.isArray(details) ? details : [];
    const activeIdx = currentStackDetails.findIndex((d) => d.entityIndex === activeEntityIndex);
    const activeDetail = activeIdx >= 0 ? currentStackDetails[activeIdx] : (currentStackDetails[currentStackDetails.length - 1] || null);
    if (!activeDetail) {
      if (overlayOpen) closeOverlay();
      currentDetail = null;
      hoveredStarIndex = -1;
      if (mobileCueEl) mobileCueEl.hidden = true;
      return null;
    }
    currentDetail = activeDetail;
    hoveredStarIndex = -1;
    populateOverlay(activeDetail, activeIdx >= 0 ? activeIdx : currentStackDetails.length - 1);
    if (mobileCueEl) mobileCueEl.hidden = false;
    if (overlayOpen) renderOverlayCanvas();
    return activeDetail;
  }

  function setMobileAstrologyCue({ kicker, title, summary, prompt }) {
    if (!mobileCueEl) return;
    if (currentDetail) return; // Active target cue takes priority
    if (cueNumeralEl) cueNumeralEl.textContent = kicker || "I";
    if (cueTitleEl) cueTitleEl.textContent = title || "NATAL CHART";
    if (cueMeaningEl) cueMeaningEl.textContent = "";
    if (cueSummaryEl) cueSummaryEl.textContent = summary || "";
    if (cuePromptEl) cuePromptEl.textContent = prompt || UI_LEXICON.mobile.cuePrompt;
    mobileCueEl.hidden = false;
  }

  function hideMobileCue() {
    if (mobileCueEl && !currentDetail) {
      mobileCueEl.hidden = true;
    }
  }

  function showPreview(entityIndex, catalogs, skyState, natalChart = null) {
    const detail = extractTargetDetail(entityIndex, catalogs, skyState, natalChart);
    if (!detail) {
      hideAll();
      return null;
    }
    const existingIdx = currentStackDetails.findIndex((d) => d.entityIndex === entityIndex);
    if (existingIdx >= 0) {
      currentStackDetails[existingIdx] = detail;
    } else {
      currentStackDetails = [detail];
    }
    return setStack(currentStackDetails, entityIndex);
  }

  function openOverlay() {
    if (!currentDetail || !overlayEl) return;
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    overlayOpen = true;
    overlayEl.scrollTop = 0;
    overlayEl.hidden = false;
    document.body.classList.add("is-detail-open");
    if (typeof onExpandOverlay === "function") onExpandOverlay(currentDetail);
    requestAnimationFrame(() => {
      overlayEl.classList.add("is-visible");
      renderOverlayCanvas();
    });
  }

  function closeOverlay() {
    if (!overlayOpen) return;
    overlayOpen = false;
    document.body.classList.remove("is-detail-open");
    if (overlayEl) {
      overlayEl.classList.remove("is-visible");
      if (editorialEl) {
        editorialEl.classList.remove("is-swiping");
        editorialEl.style.transform = "";
        editorialEl.style.opacity = "";
      }
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        if (!overlayOpen) overlayEl.hidden = true;
        hideTimer = null;
      }, 280);
    }
    if (typeof onCloseOverlay === "function") onCloseOverlay();
  }

  function hideAll() {
    if (overlayOpen) closeOverlay();
    currentDetail = null;
    currentStackDetails = [];
    hoveredStarIndex = -1;
    if (mobileCueEl) {
      mobileCueEl.hidden = true;
    }
  }

  // Bind star hover/click on overlay canvas
  if (canvasEl) {
    canvasEl.addEventListener("pointermove", (e) => {
      if (!currentDetail || e.pointerType !== "mouse") return;
      const hit = findStarHitOnCanvas(canvasEl, e.clientX, e.clientY);
      if (hit !== hoveredStarIndex) {
        hoveredStarIndex = hit;
        syncHoverClasses();
        renderOverlayCanvas();
      }
    });
    canvasEl.addEventListener("pointerleave", () => {
      if (hoveredStarIndex !== -1) {
        hoveredStarIndex = -1;
        syncHoverClasses();
        renderOverlayCanvas();
      }
    });
  }

  if (mobileCueEl) {
    mobileCueEl.addEventListener("click", () => {
      if (currentDetail) {
        openOverlay();
      } else if (typeof onMobileCueTap === "function") {
        onMobileCueTap();
      }
    });
  }

  // Gently blurred overlay: effortless tap-outside-text OR smooth swipe-down / horizontal-swipe dismiss
  if (overlayEl) {
    let swipeId = null;
    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeStartScrollTop = 0;
    let swipeMode = null;
    let swipeDidDrag = false;
    let suppressNextClick = false;

    const resetSwipeVisual = () => {
      if (!editorialEl) return;
      editorialEl.classList.remove("is-swiping");
      editorialEl.style.transform = "";
      editorialEl.style.opacity = "";
    };

    overlayEl.addEventListener("pointerdown", (e) => {
      if (!overlayOpen) return;
      // Touch-only swipe-to-dismiss so desktop mouse text selection NEVER closes the dossier!
      if (e.pointerType === "mouse") return;
      swipeId = e.pointerId;
      swipeStartX = e.clientX;
      swipeStartY = e.clientY;
      swipeStartScrollTop = overlayEl.scrollTop;
      swipeMode = null;
      swipeDidDrag = false;
    });

    overlayEl.addEventListener("pointermove", (e) => {
      if (swipeId !== e.pointerId || !overlayOpen) return;
      const dx = e.clientX - swipeStartX;
      const dy = e.clientY - swipeStartY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (!swipeMode && Math.hypot(dx, dy) > 12) {
        if (absX > absY * 1.25) {
          swipeMode = "horiz";
          swipeDidDrag = true;
          editorialEl?.classList.add("is-swiping");
        } else if (dy > 0 && swipeStartScrollTop <= 2 && overlayEl.scrollTop <= 2) {
          swipeMode = "down";
          swipeDidDrag = true;
          editorialEl?.classList.add("is-swiping");
        }
      }

      if (!swipeMode || !editorialEl) return;
      if (swipeMode === "down") {
        const clamped = Math.max(0, dy);
        editorialEl.style.transform = `translateY(${clamped * 0.65}px)`;
        editorialEl.style.opacity = String(Math.max(0.2, 1 - clamped / 260));
      } else if (swipeMode === "horiz") {
        editorialEl.style.transform = `translateX(${dx * 0.65}px)`;
        editorialEl.style.opacity = String(Math.max(0.2, 1 - absX / 260));
      }
    });

    const endSwipe = (e, cancelled) => {
      if (swipeId !== e.pointerId) return;
      const dx = e.clientX - swipeStartX;
      const dy = e.clientY - swipeStartY;
      const mode = swipeMode;
      const dragged = swipeDidDrag;

      swipeId = null;
      swipeMode = null;
      swipeDidDrag = false;

      if (!cancelled && dragged && mode) {
        const shouldDismiss =
          (mode === "down" && dy > 64) ||
          (mode === "horiz" && Math.abs(dx) > 78);
        resetSwipeVisual();
        if (shouldDismiss) {
          suppressNextClick = true;
          closeOverlay();
          return;
        }
        suppressNextClick = true;
      } else {
        resetSwipeVisual();
      }
    };

    overlayEl.addEventListener("pointerup", (e) => endSwipe(e, false));
    overlayEl.addEventListener("pointercancel", (e) => endSwipe(e, true));

    overlayEl.addEventListener("click", (e) => {
      if (!overlayOpen) return;
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      if (e.target === canvasEl) {
        const starHit = findStarHitOnCanvas(canvasEl, e.clientX, e.clientY);
        if (starHit !== -1) {
          hoveredStarIndex = hoveredStarIndex === starHit ? -1 : starHit;
          syncHoverClasses();
          renderOverlayCanvas();
          return;
        }
        // Missing a star on the figure map clears hover instead of unexpectedly closing the dossier!
        hoveredStarIndex = -1;
        syncHoverClasses();
        renderOverlayCanvas();
        return;
      }
      if (e.target.closest?.('[data-keep-open="true"]')) {
        return;
      }
      closeOverlay();
    });
  }

  function setPreset(presetId) {
    currentPresetId = presetId || "AHSOKA_HOLO";
    if (currentDetail) {
      if (currentDetail.kind === "constellation") {
        renderStarListInto(starListEl, currentDetail, 16);
      }
      renderOverlayCanvas();
    }
  }

  function refresh() {
    renderOverlayCanvas();
  }

  let unsubBus = null;
  if (stateBus && typeof stateBus.subscribe === "function") {
    unsubBus = stateBus.subscribe((busState, action) => {
      if (!busState) return;
      if (busState.theme && busState.theme !== currentPresetId) {
        setPreset(busState.theme);
      }
      const actType = action?.type || "";
      if (actType === "CLEAR_SELECTION" || ((actType === "SET_PROFILE" || actType === "SELECT_PERSONA") && (!Array.isArray(busState.atlasStack) || busState.atlasStack.length === 0))) {
        if (currentDetail || currentStackDetails.length > 0 || overlayOpen) {
          setStack([], null);
        }
        return;
      }
      if (
        (actType === "SET_SKY_STATE" || actType === "SET_OBSERVATION") &&
        overlayOpen &&
        currentDetail &&
        busState.skyState
      ) {
        const cats = typeof getCatalogs === "function" ? getCatalogs() : null;
        if (cats && currentDetail.entityIndex != null) {
          const fresh = extractTargetDetail(currentDetail.entityIndex, cats, busState.skyState, busState.natalChart || null);
          if (fresh) {
            const nextStack = currentStackDetails.map((d) =>
              d.entityIndex === fresh.entityIndex ? fresh : d
            );
            setStack(nextStack.length ? nextStack : [fresh], fresh.entityIndex);
          }
        }
      }
    });
  }

  return {
    setStack,
    setMobileAstrologyCue,
    hideMobileCue,
    showPreview,
    openOverlay,
    closeOverlay,
    renderInlineConstellationCanvas: (targetCanvas, detail) => renderChartOnCanvas(targetCanvas, detail),
    // Backward-compatible aliases for QA hooks
    openMobileOverlay: openOverlay,
    closeMobileOverlay: closeOverlay,
    hide: hideAll,
    setPreset,
    refresh,
    destroy: () => {
      if (typeof unsubBus === "function") {
        unsubBus();
        unsubBus = null;
      }
    },
    isOpen: () => Boolean(currentDetail),
    isMobileOverlayOpen: () => overlayOpen,
    getEntityIndex: () => currentDetail?.entityIndex ?? null,
  };
}
