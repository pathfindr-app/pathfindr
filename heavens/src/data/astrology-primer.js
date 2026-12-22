/**
 * Map of the Heavens: Transparent Astrology Primer & Educational Reading Engine
 * =============================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Demystifies how astrologers read a natal chart and daily transits by showing
 * the exact mechanical building blocks (Planet + Sign + House + Aspect + Motion)
 * alongside honest astronomical context (horizon visibility, naked-eye vs.
 * telescopic brightness, retrograde orbital geometry, and axial precession).
 */

import {
  findIauConstellationForJ2000Vec,
  mod360,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import { lonToTropicalSignParts } from "../ephemeris/astrology.js";
import { computePluto } from "../ephemeris/ephemeris.js";
import {
  ASPECT_MEANINGS,
  BODY_MEANINGS,
  ELEMENT_MEANINGS,
  HOUSE_MEANINGS,
  RETROGRADE_GUIDE,
  SIGN_MEANINGS,
  getAspectMeaning,
  getBodyMeaning,
  getHouseMeaning,
  getSignMeaning,
  normalizeBodyKey,
  normalizeSignKey,
} from "./esoteric-lexicon.js";

// =============================================================================
// 1. SIX EMPOWERING EDUCATIONAL LESSONS
// =============================================================================

export const CHART_PRIMER_LESSONS = Object.freeze([
  Object.freeze({
    id: "four-part-formula",
    numeral: "I",
    title: "How Astrologers Read Any Chart",
    subtitle: "The four building blocks behind every reading",
    motif: "formula",
    body:
      "Every astrological statement is assembled from four transparent parts rather than hidden intuition. First, the Planet names what human faculty or drive is active, such as Mercury for thought and speech or Saturn for patience and structure. Second, the Zodiac Sign sets the tone or style through its Element and Modality. Third, the House shows the concrete area of daily life where that theme shows up, from home to vocation. Fourth, an Aspect measures the geometric angle between two planets on the 360-degree circle to show whether those two themes merge, support one another, or create tension that prompts action.",
    formulaHint: "Planet (What drive) + Sign (What style) + House (Area of life) + Aspect (How drives interact)",
  }),
  Object.freeze({
    id: "retrograde-mechanics",
    numeral: "II",
    title: "What Retrograde Actually Is",
    subtitle: "An orbital overtake illusion, never a planet moving backward",
    motif: "retrograde",
    body:
      "Planets never reverse course in space. Retrograde motion is a line-of-sight optical effect created when Earth laps a slower outer planet on the inside track, or when a faster inner planet like Mercury or Venus laps Earth. From our moving vantage point, the other world briefly appears to trace a backward S-loop against the distant background stars, much like a slower car seeming to drift backward as you pass it on a highway. Astrologers treat retrograde windows without fear or doom: they read them as natural periods that turn a planet's theme inward for review, revision, and unhurried reconsideration.",
    formulaHint: "Astronomy: Earth laps another orbit  |  Astrology: Review, revise, and refine inward",
  }),
  Object.freeze({
    id: "aspects-and-degrees",
    numeral: "III",
    title: "What Aspects & Degrees Mean",
    subtitle: "Simple fractions of the 360-degree zodiac circle",
    motif: "aspects",
    body:
      "Astrologers divide the 360-degree ecliptic circle by small whole numbers (1, 2, 3, 4, and 6) to measure how two planets relate geometrically. A Conjunction (0 degrees, 1/1) merges two drives in the same slice of sky. A Sextile (60 degrees, 1/6) opens a gentle invitation between compatible elements. A Square (90 degrees, 1/4) creates right-angle friction that pushes ideas into visible action. A Trine (120 degrees, 1/3) links signs of the same element for smooth alignment. An Opposition (180 degrees, 1/2) places two themes face to face as a mirror asking for balance. An orb is simply the small margin of degrees around the exact angle where the geometry stays active.",
    formulaHint: "0 deg Merged  |  60 deg Opening  |  90 deg Friction to Act  |  120 deg Smooth Flow  |  180 deg Mirror",
  }),
  Object.freeze({
    id: "signs-vs-constellations",
    numeral: "IV",
    title: "Zodiac Signs vs. Star Constellations",
    subtitle: "Why a tropical sign sits roughly one constellation west in the real sky",
    motif: "precession",
    body:
      "Western astrology uses the Tropical Zodiac, which divides the Sun's annual path into twelve exact 30-degree seasonal slices anchored to the March equinox (0 degrees Aries). Earth's rotational axis slowly wobbles like a spinning top, shifting the equinoxes westward by about 28 degrees over the past two thousand years (roughly 24° since late antiquity) via axial precession. Because of that drift, the seasonal Tropical signs sit roughly one sign west of the astronomical star constellations carrying the same names. When Uranus stands in tropical Gemini, you will look toward the stars of Taurus to find its real position in the sky.",
    formulaHint: "Tropical Zodiac = 30-degree seasonal calendar  |  IAU Constellations = real star patterns (~24–28 deg shifted)",
  }),
  Object.freeze({
    id: "daily-transits",
    numeral: "V",
    title: "How Daily Transits Work",
    subtitle: "Comparing today's moving sky against your fixed birth snapshot",
    motif: "transits",
    body:
      "A natal chart freezes the exact ecliptic longitudes of the Sun, Moon, planets, and eastern horizon at the minute and place you were born. Daily transits simply compare where those same planets stand in the living sky today against the fixed degrees of your birth blueprint. When a moving planet reaches 0, 60, 90, 120, or 180 degrees from one of your natal points, astrologers read that natal theme as temporarily lit up. Fast bodies like the Moon or Mercury stir brief daily shifts in mood and focus, whereas slow outer planets like Saturn, Uranus, or Neptune mark broader seasons unfolding over months.",
    formulaHint: "Today's Planet Longitude vs. Your Birth Degree = Which natal theme is active right now",
  }),
  Object.freeze({
    id: "elements-and-modalities",
    numeral: "VI",
    title: "Elements & Modalities",
    subtitle: "How temperament patterns are generalized honestly",
    motif: "elements",
    body:
      "Each of the twelve zodiac signs pairs one of four Elements with one of three Modalities, forming a clean twelve-cell grid of temperaments. Fire expresses warmth and initiative; Earth values craft, patience, and tangible stability; Air favors clear thought and dialogue; Water moves through instinct, memory, and emotional depth. Modalities describe rhythm: Cardinal signs initiate new seasons, Fixed signs sustain and deepen what already stands, and Mutable signs adapt and connect across transitions. Astrologers read these combinations as broad temperament tendencies rather than fixed scripts or fortune-telling.",
    formulaHint: "4 Elements (Fire, Earth, Air, Water) x 3 Modalities (Cardinal, Fixed, Mutable) = 12 Sign Styles",
  }),
]);

// =============================================================================
// 2. ASPECT & RETROGRADE REFERENCE EXPLAINERS
// =============================================================================

export const ASPECT_EXPLAINERS = Object.freeze({
  Conjunction: Object.freeze({
    name: "Conjunction",
    angleDeg: 0,
    fractionOfCircle: "1/1 of the circle (same sector)",
    plainTag: "Merged Focus",
    geometryNote:
      "Two bodies occupy nearly the same ecliptic longitude (0 degrees apart), standing side by side along the zodiac band.",
    howAstrologersReadIt:
      "Astrologers read a conjunction as a concentrated blend of two themes operating as one. Neither drive works in isolation here, so both faculties reinforce and intensify each other.",
    tone: "peak",
  }),
  Sextile: Object.freeze({
    name: "Sextile",
    angleDeg: 60,
    fractionOfCircle: "1/6 of the 360-degree circle",
    plainTag: "Open Invitation",
    geometryNote:
      "Two bodies stand 60 degrees apart, typically linking compatible elements (Fire with Air, or Earth with Water).",
    howAstrologersReadIt:
      "Astrologers read a sextile as a quiet, constructive opening. Unlike a trine that unfolds passively, a sextile rewards small, deliberate steps and active curiosity.",
    tone: "open",
  }),
  Square: Object.freeze({
    name: "Square",
    angleDeg: 90,
    fractionOfCircle: "1/4 of the 360-degree circle",
    plainTag: "Productive Friction",
    geometryNote:
      "Two bodies meet at a sharp 90-degree right angle, usually linking signs of the same modality (both Cardinal, Fixed, or Mutable) whose elements pull differently.",
    howAstrologersReadIt:
      "Astrologers read a square as healthy friction that breaks inertia. Two priorities ask for attention at once, creating pressure that prompts clear decisions and tangible adjustments.",
    tone: "pivot",
  }),
  Trine: Object.freeze({
    name: "Trine",
    angleDeg: 120,
    fractionOfCircle: "1/3 of the 360-degree circle",
    plainTag: "Smooth Alignment",
    geometryNote:
      "Two bodies stand 120 degrees apart, dividing the sky into thirds and typically connecting two signs of the same element.",
    howAstrologersReadIt:
      "Astrologers read a trine as an easy, low-friction current between two planetary themes. Effort flows with less internal resistance, making it natural to build on existing strengths.",
    tone: "flow",
  }),
  Opposition: Object.freeze({
    name: "Opposition",
    angleDeg: 180,
    fractionOfCircle: "1/2 of the 360-degree circle",
    plainTag: "Mirror & Balance",
    geometryNote:
      "Two bodies sit directly across the zodiac wheel at 180 degrees, linking complementary polarities on opposite horizons.",
    howAstrologersReadIt:
      "Astrologers read an opposition as heightened contrast and perspective. Seeing two competing needs clearly at once invites steady balance rather than swinging to either extreme.",
    tone: "tension",
  }),
  "Semi-Sextile": Object.freeze({
    name: "Semi-Sextile",
    angleDeg: 30,
    fractionOfCircle: "1/12 of the 360-degree circle",
    plainTag: "Subtle Friction",
    geometryNote:
      "Two bodies stand 30 degrees apart in neighboring signs that share neither element nor modality, creating a quiet side-by-side contrast.",
    howAstrologersReadIt:
      "Astrologers read a semi-sextile as a subtle adjustment between adjacent styles. Small everyday shifts help bridge two different modes of action.",
    tone: "subtle",
  }),
  "Semi-Square": Object.freeze({
    name: "Semi-Square",
    angleDeg: 45,
    fractionOfCircle: "1/8 of the 360-degree circle",
    plainTag: "Quiet Friction",
    geometryNote:
      "Two bodies meet at a 45-degree eighth-circle angle (half of a square), producing a crisp, focused nudge toward course correction.",
    howAstrologersReadIt:
      "Astrologers read a semi-square as mild, nagging friction that surfaces small bottlenecks before they grow into larger obstacles.",
    tone: "tension",
  }),
  Quintile: Object.freeze({
    name: "Quintile",
    angleDeg: 72,
    fractionOfCircle: "1/5 of the 360-degree circle",
    plainTag: "Creative Craft",
    geometryNote:
      "Two bodies stand 72 degrees apart, dividing the zodiac into fivefold golden symmetry associated with deliberate pattern-making.",
    howAstrologersReadIt:
      "Astrologers read a quintile as inventive skill and conscious craft—an invitation to combine two planetary themes in an original way.",
    tone: "flow",
  }),
  Sesquiquadrate: Object.freeze({
    name: "Sesquiquadrate",
    angleDeg: 135,
    fractionOfCircle: "3/8 of the 360-degree circle",
    plainTag: "Persistent Edge",
    geometryNote:
      "Two bodies stand 135 degrees apart (a square plus a half-square), creating an off-axis tension that asks for practical refinement.",
    howAstrologersReadIt:
      "Astrologers read a sesquiquadrate as persistent agitation that rewards concrete adjustments and clearing out half-finished compromises.",
    tone: "tension",
  }),
  Quincunx: Object.freeze({
    name: "Quincunx",
    angleDeg: 150,
    fractionOfCircle: "5/12 of the 360-degree circle",
    plainTag: "Realignment",
    geometryNote:
      "Two bodies stand 150 degrees apart (an inconjunct) in signs sharing neither element, modality, nor polarity.",
    howAstrologersReadIt:
      "Astrologers read a quincunx as an asymmetric puzzle calling for flexible recalibration rather than forcing two unrelated priorities to match.",
    tone: "tension",
  }),
  Retrograde: Object.freeze({
    name: "Retrograde",
    angleDeg: null,
    fractionOfCircle: "Apparent backward S-loop against the stars",
    plainTag: "Inward Review",
    geometryNote:
      "As Earth overtakes an outer planet in orbit (or an inner planet overtakes Earth), the planet's apparent ecliptic longitude temporarily decreases day by day.",
    howAstrologersReadIt:
      "Astrologers read retrograde motion as an inward turn rather than misfortune. It favors revisiting unfinished work, questioning assumptions, and refining plans at a measured pace.",
    tone: "tension",
  }),
});

// =============================================================================
// INTERNAL EDUCATIONAL TABLES & ASTRONOMICAL HELPERS
// =============================================================================

const SIGN_ORDER = Object.freeze([
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
]);

const MODALITY_PLAIN = Object.freeze({
  Cardinal: Object.freeze({
    name: "Cardinal",
    role: "initiating and decisive",
    detail: "Cardinal signs mark the start of a season and lean toward taking the first step.",
  }),
  Fixed: Object.freeze({
    name: "Fixed",
    role: "sustaining and steadfast",
    detail: "Fixed signs anchor the middle of a season and lean toward endurance, loyalty, and depth.",
  }),
  Mutable: Object.freeze({
    name: "Mutable",
    role: "adapting and connecting",
    detail: "Mutable signs bridge the close of one season into the next and lean toward flexibility and synthesis.",
  }),
});

const BODY_TEACHING_PROFILE = Object.freeze({
  Sun: Object.freeze({
    kindLabel: "Luminary",
    governs: "core vitality, conscious purpose, and steady confidence",
    shortTag: "Vitality & Focus",
    retrogradeTheme: "",
    orbitKind: "star",
    visibilityNote: "The Sun is our daytime star, illuminating the daytime sky when above the horizon.",
  }),
  Moon: Object.freeze({
    kindLabel: "Luminary",
    governs: "emotional rhythm, instinct, memory, and daily comfort",
    shortTag: "Mood & Instinct",
    retrogradeTheme: "",
    orbitKind: "satellite",
    visibilityNote: "The Moon is easily visible to the unaided eye whenever clear skies and phase allow.",
  }),
  Ascendant: Object.freeze({
    kindLabel: "Chart Angle",
    governs: "outward bearing, personal presence, and how you approach new situations",
    shortTag: "Presence & Bearing",
    retrogradeTheme: "",
    orbitKind: "angle",
    visibilityNote: "The Ascendant is the exact zodiac degree rising over your eastern horizon at birth rather than a physical body.",
  }),
  Midheaven: Object.freeze({
    kindLabel: "Chart Angle",
    governs: "public craft, vocation, and visible long-term direction",
    shortTag: "Vocation & Direction",
    retrogradeTheme: "",
    orbitKind: "angle",
    visibilityNote: "The Midheaven is the highest point of the ecliptic crossing your local meridian at birth rather than a physical body.",
  }),
  Descendant: Object.freeze({
    kindLabel: "Chart Angle",
    governs: "one-to-one partnership, collaboration, and mutual reflection",
    shortTag: "Partnership & Mirror",
    retrogradeTheme: "",
    orbitKind: "angle",
    visibilityNote: "The Descendant is the ecliptic degree setting on your western horizon at birth, directly opposite the Ascendant.",
  }),
  ImumCoeli: Object.freeze({
    kindLabel: "Chart Angle",
    governs: "private shelter, family roots, and inner grounding",
    shortTag: "Roots & Sanctuary",
    retrogradeTheme: "",
    orbitKind: "angle",
    visibilityNote: "The Imum Coeli is the lowest ecliptic point beneath the horizon at birth, directly opposite the Midheaven.",
  }),
  Mercury: Object.freeze({
    kindLabel: "Personal Planet",
    governs: "thought, conversation, writing, planning, and practical agreements",
    shortTag: "Thought & Clarity",
    retrogradeTheme:
      "reviewing drafts, double-checking plans, and rethinking how ideas are expressed",
    orbitKind: "inner",
    visibilityNote: "Mercury is a naked-eye inner planet that stays close to the Sun, visible only low near dawn or dusk.",
  }),
  Venus: Object.freeze({
    kindLabel: "Personal Planet",
    governs: "affection, aesthetic taste, harmony, and what feels worthwhile",
    shortTag: "Taste & Harmony",
    retrogradeTheme:
      "reassessing personal values, creative taste, and what genuinely feels reciprocal",
    orbitKind: "inner",
    visibilityNote: "Venus is the brightest planet in our sky, shining cleanly to the unaided eye near dawn or dusk.",
  }),
  Mars: Object.freeze({
    kindLabel: "Personal Planet",
    governs: "initiative, physical stamina, assertiveness, and direct momentum",
    shortTag: "Drive & Action",
    retrogradeTheme:
      "redirecting effort, reconsidering strategy, and pacing physical energy deliberately",
    orbitKind: "outer",
    visibilityNote: "Mars shines as a distinct rust-tinted naked-eye planet whenever it stands above the night horizon.",
  }),
  Jupiter: Object.freeze({
    kindLabel: "Social Planet",
    governs: "perspective, learning, generosity, and long-range growth",
    shortTag: "Growth & Perspective",
    retrogradeTheme:
      "re-examining long-term goals, personal convictions, and where growth truly pays off",
    orbitKind: "outer",
    visibilityNote: "Jupiter shines as one of the brightest naked-eye points in the night sky.",
  }),
  Saturn: Object.freeze({
    kindLabel: "Social Planet",
    governs: "discipline, structure, patience, and durable craftsmanship",
    shortTag: "Structure & Craft",
    retrogradeTheme:
      "auditing commitments, strengthening foundations, and refining long-term responsibilities",
    orbitKind: "outer",
    visibilityNote: "Saturn is the farthest classical naked-eye planet, glowing with a steady golden light.",
  }),
  Uranus: Object.freeze({
    kindLabel: "Outer Planet",
    governs: "originality, independence, fresh perspectives, and breaking stale routines",
    shortTag: "Originality & Shift",
    retrogradeTheme:
      "working through inner restlessness, independent ideas, and quiet shifts in routine before acting outwardly",
    orbitKind: "outer",
    visibilityNote:
      "Uranus sits near the faint threshold of unaided human vision (around magnitude 5.7) and typically requires binoculars or a small telescope to pick out.",
  }),
  Neptune: Object.freeze({
    kindLabel: "Outer Planet",
    governs: "imagination, intuition, artistic sensitivity, and quiet reflection",
    shortTag: "Imagination & Intuition",
    retrogradeTheme:
      "clearing away wishful assumptions and tuning in honestly to quiet intuition and creative reflection",
    orbitKind: "outer",
    visibilityNote:
      "Neptune shines near magnitude 7.8, too faint for the naked eye, so observing it directly requires binoculars or a telescope.",
  }),
  Pluto: Object.freeze({
    kindLabel: "Outer World",
    governs: "endurance, honest inquiry, and slow, lasting renewal",
    shortTag: "Depth & Renewal",
    retrogradeTheme:
      "examining deeper habits privately and letting outworn patterns loosen on their own schedule",
    orbitKind: "outer",
    visibilityNote:
      "Pluto is a distant Kuiper Belt world near magnitude 14, visible only through a large telescope.",
  }),
  NorthNode: Object.freeze({
    kindLabel: "Lunar Node",
    governs: "unfamiliar skills, stretch territory, and deliberate growth over time",
    shortTag: "Growth Direction",
    retrogradeTheme: "",
    orbitKind: "node",
    visibilityNote: "The North Node is a geometric orbital intersection where the Moon's path crosses northward over the ecliptic.",
  }),
  SouthNode: Object.freeze({
    kindLabel: "Lunar Node",
    governs: "ingrained strengths, familiar instincts, and well-practiced habits",
    shortTag: "Familiar Strengths",
    retrogradeTheme: "",
    orbitKind: "node",
    visibilityNote: "The South Node is the geometric intersection directly opposite the North Node where the Moon crosses southward.",
  }),
});

/**
 * Current-epoch (2026 Delporte IAU polygon-verified) astronomical constellation
 * boundaries along the ecliptic in tropical ecliptic longitude (degrees 0..360),
 * accounting for axial precession. Used only as a fallback when j2000Vec+catalogs
 * are not available for exact spherical Delporte lookup.
 */
const ECLIPTIC_IAU_SPANS = Object.freeze([
  { start: 0,      end: 29.10,  name: "Pisces" },
  { start: 29.10,  end: 53.80,  name: "Aries" },
  { start: 53.80,  end: 90.55,  name: "Taurus" },
  { start: 90.55,  end: 118.40, name: "Gemini" },
  { start: 118.40, end: 138.45, name: "Cancer" },
  { start: 138.45, end: 174.25, name: "Leo" },
  { start: 174.25, end: 218.20, name: "Virgo" },
  { start: 218.20, end: 241.50, name: "Libra" },
  { start: 241.50, end: 248.05, name: "Scorpius" },
  { start: 248.05, end: 266.65, name: "Ophiuchus" },
  { start: 266.65, end: 300.05, name: "Sagittarius" },
  { start: 300.05, end: 327.90, name: "Capricornus" },
  { start: 327.90, end: 351.95, name: "Aquarius" },
  { start: 351.95, end: 360.00, name: "Pisces" },
]);

const DEFAULT_WESTWARD_CONSTELLATION = Object.freeze({
  Aries: "Pisces",
  Taurus: "Aries",
  Gemini: "Taurus",
  Cancer: "Gemini",
  Leo: "Cancer",
  Virgo: "Leo",
  Libra: "Virgo",
  Scorpio: "Libra",
  Sagittarius: "Scorpius and Ophiuchus",
  Capricorn: "Sagittarius",
  Aquarius: "Capricornus",
  Pisces: "Aquarius",
});

function isFiniteNum(val) {
  return toFiniteNumberOrNull(val) !== null;
}

function withArticle(bodyKey, fallbackTitle = "") {
  const body = getBodyMeaning(bodyKey);
  const title = body?.title || fallbackTitle || bodyKey || "this body";
  if (
    bodyKey === "Sun" ||
    bodyKey === "Moon" ||
    bodyKey === "Ascendant" ||
    bodyKey === "Midheaven" ||
    bodyKey === "Descendant" ||
    bodyKey === "ImumCoeli" ||
    bodyKey === "NorthNode" ||
    bodyKey === "SouthNode"
  ) {
    return `the ${title}`;
  }
  return title;
}

function isGeometricPointKey(bodyKey) {
  return (
    bodyKey === "Ascendant" ||
    bodyKey === "Midheaven" ||
    bodyKey === "Descendant" ||
    bodyKey === "ImumCoeli" ||
    bodyKey === "NorthNode" ||
    bodyKey === "SouthNode"
  );
}

function lonToTropicalSign(eclLonDeg) {
  const parts = lonToTropicalSignParts(eclLonDeg);
  if (!parts) return null;
  return {
    name: parts.sign.name,
    index: parts.signIdx,
    eclLonDeg: parts.lon,
    degInSign: parts.degInSign,
    wholeDeg: parts.wholeDeg,
    degFormatted: parts.degFormatted,
    degRoundLabel: `${parts.wholeDeg}\u00b0`,
  };
}

function getAstronomicalConstellationForLon(
  eclLonDeg,
  fallbackSignName = null,
  iauHostName = null,
  j2000Vec = null,
  catalogs = null
) {
  if (typeof iauHostName === "string" && iauHostName.trim()) {
    return iauHostName.trim();
  }
  if (j2000Vec && catalogs) {
    const exactHit = findIauConstellationForJ2000Vec(j2000Vec, catalogs);
    if (exactHit?.name) return exactHit.name;
  }
  const lon = mod360(eclLonDeg);
  if (lon !== null) {
    for (const span of ECLIPTIC_IAU_SPANS) {
      if (lon >= span.start && lon < span.end) {
        return span.name;
      }
    }
  }
  const cleanSign = normalizeSignKey(fallbackSignName);
  return cleanSign ? DEFAULT_WESTWARD_CONSTELLATION[cleanSign] || cleanSign : null;
}

function azimuthToCompass(azDeg) {
  const az = mod360(azDeg);
  if (az === null) return "the sky";
  const dirs = [
    "north",
    "northeast",
    "east",
    "southeast",
    "south",
    "southwest",
    "west",
    "northwest",
  ];
  const idx = Math.round(az / 45) % 8;
  return `the ${dirs[idx]}`;
}

function parseSignAndDegFromText(text) {
  if (!text) return { signName: null, degText: null, wholeDeg: null };
  // Strip parenthetical orb notes like "(0.8° orb)" so we never confuse an orb with a zodiac degree
  const cleaned = String(text).replace(/\([^)]*orb[^)]*\)/gi, "");
  let signName = null;
  for (const s of SIGN_ORDER) {
    if (new RegExp(`\\b${s}\\b`, "i").test(cleaned)) {
      signName = s;
      break;
    }
  }
  // Prefer degree+arcminute notation (e.g. 3°04'), then standalone whole-degree notation
  const degMatch =
    cleaned.match(/(?<![.\d])(\d{1,2})\u00b0\s*(\d{2})'/) ||
    cleaned.match(/(?<![.\d])(\d{1,2})\u00b0/);
  const wholeDeg = degMatch ? parseInt(degMatch[1], 10) : null;
  const degText = degMatch ? degMatch[0] : null;
  return { signName, degText, wholeDeg };
}

function formatWholeDeg(degInSign, degFormatted) {
  const val = toFiniteNumberOrNull(degInSign);
  if (val !== null) {
    return `${Math.floor(val)}\u00b0`;
  }
  if (degFormatted) {
    const m = String(degFormatted).match(/(?<![.\d])(\d{1,2})\u00b0/);
    if (m) return `${m[1]}\u00b0`;
  }
  return "";
}

function ordinalHouseName(houseNum) {
  const h = getHouseMeaning(houseNum);
  if (!h) return "";
  return h.name.split(" \u00b7 ")[0];
}

function findNatalPointMeta(bodyKey, natalChart) {
  if (!bodyKey || !natalChart) return null;
  const mapTop = {
    Sun: natalChart.sunSign,
    Moon: natalChart.moonSign,
    Ascendant: natalChart.risingSign,
    Descendant: natalChart.descendantSign,
    Midheaven: natalChart.mcSign,
    ImumCoeli: natalChart.icSign,
    NorthNode: natalChart.northNodeSign || natalChart.meanNorthNodeSign,
    SouthNode: natalChart.southNodeSign,
  };
  if (mapTop[bodyKey]) {
    const z = mapTop[bodyKey];
    const placementMatch = Array.isArray(natalChart.placements)
      ? natalChart.placements.find((p) => normalizeBodyKey(p.name) === bodyKey)
      : null;
    return {
      bodyKey,
      sign: z.name || placementMatch?.sign || null,
      houseNum: natalChart.timeUnknown ? null : (z.house ?? placementMatch?.house ?? null),
      eclLonDeg: toFiniteNumberOrNull(z.eclLonDeg) ?? toFiniteNumberOrNull(placementMatch?.eclLonDeg),
      degInSign: z.degInSign ?? null,
      degFormatted: z.degFormatted || placementMatch?.degFormatted || "",
      isRetrograde: Boolean(z.isRetrograde ?? placementMatch?.isRetrograde),
      iauHostName: z.iauHostName || placementMatch?.iauHostName || null,
      j2000Vec: z.j2000Vec || placementMatch?.j2000Vec || null,
    };
  }
  if (Array.isArray(natalChart.placements)) {
    const p = natalChart.placements.find((item) => normalizeBodyKey(item.name) === bodyKey);
    if (p) {
      const pLon = toFiniteNumberOrNull(p.eclLonDeg);
      const z = pLon !== null ? lonToTropicalSign(pLon) : null;
      return {
        bodyKey,
        sign: p.sign || z?.name || null,
        houseNum: natalChart.timeUnknown ? null : (p.house ?? null),
        eclLonDeg: pLon,
        degInSign: z?.degInSign ?? null,
        degFormatted: p.degFormatted || z?.degFormatted || "",
        isRetrograde: Boolean(p.isRetrograde),
        iauHostName: p.iauHostName || null,
        j2000Vec: p.j2000Vec || null,
      };
    }
  }
  return null;
}

function findHouseForSign(signName, natalChart) {
  const cleanSign = normalizeSignKey(signName);
  if (!cleanSign || !natalChart || natalChart.timeUnknown === true || natalChart.profile?.timeUnknown === true) {
    return null;
  }
  if (Array.isArray(natalChart.houses)) {
    const found = natalChart.houses.find((h) => normalizeSignKey(h.sign) === cleanSign);
    if (found) return found.house;
  }
  if (natalChart.risingSign?.name) {
    const riseIdx = SIGN_ORDER.indexOf(normalizeSignKey(natalChart.risingSign.name));
    const signIdx = SIGN_ORDER.indexOf(cleanSign);
    if (riseIdx >= 0 && signIdx >= 0) {
      return ((signIdx - riseIdx + 12) % 12) + 1;
    }
  }
  return null;
}

function findSkyPlanet(bodyKey, skyState) {
  if (!bodyKey || !skyState) return null;
  if (Array.isArray(skyState.planets)) {
    const found = skyState.planets.find((p) => normalizeBodyKey(p?.name) === bodyKey);
    if (found) return found;
  }
  // Defense-in-depth Pluto fallback when caller passes a subset skyState without Pluto
  if (bodyKey === "Pluto") {
    const ts = skyState.timeState;
    const latDeg = toFiniteNumberOrNull(skyState.latDeg ?? ts?.latDeg) ?? 0;
    if (ts && toFiniteNumberOrNull(ts.jdTt) !== null && toFiniteNumberOrNull(ts.lstDeg) !== null) {
      return computePluto(ts, latDeg);
    }
  }
  return null;
}

function isBirthEpochSky(skyState, natalChart) {
  const rawSky = toFiniteNumberOrNull(skyState?.timeState?.jdUtc ?? skyState?.jdUtc);
  const rawNatal = toFiniteNumberOrNull(natalChart?.timeState?.jdUtc);
  if (rawSky === null || rawNatal === null) return false;
  return Math.abs(rawSky - rawNatal) < 1.0;
}

function buildPrecessionSentence(
  bodyKey,
  bodyTitle,
  tropicalSignName,
  eclLonDeg,
  iauHostName = null,
  j2000Vec = null,
  catalogs = null
) {
  const cleanSign = normalizeSignKey(tropicalSignName);
  if (!cleanSign) return "";
  const starCon = getAstronomicalConstellationForLon(eclLonDeg, cleanSign, iauHostName, j2000Vec, catalogs);
  if (!starCon) return "";

  const subject = withArticle(bodyKey, bodyTitle);
  const verb = isGeometricPointKey(bodyKey) ? "sits against" : "appears near";

  const sameStarName =
    starCon.toLowerCase() === cleanSign.toLowerCase() ||
    (cleanSign === "Scorpio" && starCon === "Scorpius") ||
    (cleanSign === "Capricorn" && starCon === "Capricornus");

  if (sameStarName) {
    return `Because Earth's axis wobbles slowly over millennia (precession), seasonal tropical signs usually sit roughly one sign west of the star patterns, though at this degree ${subject} currently aligns near the actual stars of ${starCon}.`;
  }
  return `In the real sky, ${subject} ${verb} the stars of ${starCon} rather than ${cleanSign}, because Earth's axial precession (~28 degrees over the past two thousand years, roughly 24\u00b0 since late antiquity) has shifted seasonal tropical signs roughly one sign west of the astronomical star constellations.`;
}

function buildSkyVisibilityNote(
  bodyKey,
  tropicalSignName,
  eclLonDeg,
  skyState,
  iauHostName = null,
  catalogs = null,
  overrideJ2000Vec = null
) {
  const body = getBodyMeaning(bodyKey);
  const profile = BODY_TEACHING_PROFILE[bodyKey] || null;
  const title = body?.title || bodyKey || "This body";
  const subject = withArticle(bodyKey, title);
  const skyPlanet = findSkyPlanet(bodyKey, skyState);

  const parts = [];
  const altVal = toFiniteNumberOrNull(skyPlanet?.altDeg);
  if (skyPlanet && altVal !== null) {
    const alt = Math.round(altVal);
    const compass = azimuthToCompass(skyPlanet.azDeg);
    const isUp = altVal >= 0;
    if (isUp) {
      if (bodyKey === "Uranus" || bodyKey === "Neptune" || bodyKey === "Pluto") {
        parts.push(
          `Right now ${subject} stands above your local horizon (${alt}\u00b0 high toward ${compass}). ${profile.visibilityNote}`
        );
      } else if (bodyKey === "Sun") {
        parts.push(
          `Right now the Sun stands above your local horizon (${alt}\u00b0 high toward ${compass}), marking daytime at your selected location.`
        );
      } else {
        parts.push(
          `Right now ${subject} stands above your local horizon (${alt}\u00b0 high toward ${compass}). ${profile?.visibilityNote || ""}`.trim()
        );
      }
    } else {
      parts.push(
        `Right now ${subject} sits below your local horizon (${alt}\u00b0 altitude) on the far side of Earth, so it is out of view locally until Earth's rotation carries it above the eastern horizon.`
      );
      if (bodyKey === "Uranus" || bodyKey === "Neptune" || bodyKey === "Pluto") {
        parts.push(profile.visibilityNote);
      }
    }
  } else if (profile?.visibilityNote) {
    parts.push(profile.visibilityNote);
  }

  const resolvedCatalogs = catalogs || skyState?.catalogs || null;
  const resolvedVec = overrideJ2000Vec || skyPlanet?.j2000Vec || null;
  const resolvedIauHost =
    iauHostName ||
    skyPlanet?.iauHostName ||
    (resolvedVec && resolvedCatalogs ? findIauConstellationForJ2000Vec(resolvedVec, resolvedCatalogs)?.name || null : null);
  const precession = buildPrecessionSentence(
    bodyKey,
    title,
    tropicalSignName,
    eclLonDeg,
    resolvedIauHost,
    resolvedVec,
    resolvedCatalogs
  );
  if (precession) parts.push(precession);

  return parts.join(" ");
}

function buildRetrogradeNoteForBody(bodyKey, isNatalBirth = false) {
  const body = getBodyMeaning(bodyKey);
  const profile = BODY_TEACHING_PROFILE[bodyKey];
  const title = body?.title || bodyKey || "This planet";

  const orbitalCause =
    profile?.orbitKind === "inner"
      ? `Astronomically, ${title} is overtaking Earth on its faster inner orbit, creating a temporary backward loop against the stars.`
      : `Astronomically, Earth is overtaking ${title} on our faster inner orbit, creating a brief backward optical loop against the stars.`;

  const theme = profile?.retrogradeTheme || "slowing down to review and refine its themes inwardly";
  const astroRead = isNatalBirth
    ? `Astrologers read a natal ${title} retrograde without alarm, viewing it as an inward cadence suited to ${theme}.`
    : `Astrologers read ${title} retrograde without alarm, viewing it as a steady window for ${theme}.`;

  return `${orbitalCause} ${astroRead}`;
}

function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function areCompatibleElements(elA, elB) {
  if (!elA || !elB) return false;
  const pair = [elA, elB].sort().join("+");
  return pair === "Air+Fire" || pair === "Earth+Water";
}

function describeElementRelationship(aspectName, signA, signB) {
  const metaA = getSignMeaning(signA);
  const metaB = getSignMeaning(signB);
  if (!metaA || !metaB) return "";

  if (aspectName === "Conjunction") {
    if (metaA.name === metaB.name) {
      return `meeting side by side inside ${metaA.name}`;
    }
    return `meeting across the border of ${metaA.name} and ${metaB.name}`;
  }
  if (aspectName === "Trine") {
    if (metaA.element === metaB.element) {
      return `linking two ${metaA.element} signs in a Trine`;
    }
    return `spanning ${metaA.name} and ${metaB.name} in an out-of-sign Trine`;
  }
  if (aspectName === "Sextile") {
    if (areCompatibleElements(metaA.element, metaB.element)) {
      return `linking compatible ${metaA.element} and ${metaB.element} signs in a Sextile`;
    }
    return `connecting ${metaA.name} and ${metaB.name} in a Sextile`;
  }
  if (aspectName === "Square") {
    if (metaA.modality === metaB.modality) {
      return `linking two ${metaA.modality} signs at a right-angle Square`;
    }
    return `meeting across ${metaA.name} and ${metaB.name} at a right-angle Square`;
  }
  if (aspectName === "Opposition") {
    return `facing across the zodiac wheel between ${metaA.name} and ${metaB.name} in an Opposition`;
  }
  return "";
}

function buildAspectPlainTheme({
  actorKey,
  targetKey,
  aspectName,
  targetHouseNum,
  isRetrograde,
  isBirthEpoch,
}) {
  const actorProfile = BODY_TEACHING_PROFILE[actorKey];
  const targetProfile = BODY_TEACHING_PROFILE[targetKey];
  const actorThemes = actorProfile?.governs || "this planet's themes";
  const targetThemes = targetProfile?.governs || "this natal point's themes";
  const house = getHouseMeaning(targetHouseNum);
  const housePhrase = house
    ? ` in the domain of ${house.sphere.toLowerCase()}`
    : "";
  const timeWord = isBirthEpoch ? "in your birth blueprint" : "today";

  let sentence1 = "";
  let sentence2 = "";

  switch (aspectName) {
    case "Trine":
      sentence1 = `Themes of ${actorThemes} align smoothly with ${targetThemes} ${timeWord}.`;
      sentence2 = isRetrograde
        ? `Reflective work, revisiting ideas, and unhurried adjustments${housePhrase} tend to move with less inner friction.`
        : `Steady effort, calm presence, and building on existing strengths${housePhrase} tend to flow with less inner friction.`;
      break;
    case "Sextile":
      sentence1 = `Themes of ${actorThemes} open a practical channel toward ${targetThemes} ${timeWord}.`;
      sentence2 = isRetrograde
        ? `Taking a quiet step to revisit plans or refine an approach${housePhrase} rewards deliberate initiative.`
        : `Small, intentional steps and curious engagement${housePhrase} make the most of this gentle opening.`;
      break;
    case "Conjunction":
      sentence1 = `Themes of ${actorThemes} merge directly with ${targetThemes} ${timeWord}, placing clear focus on both at once.`;
      sentence2 = isRetrograde
        ? `Turning that concentrated attention inward toward careful review${housePhrase} helps clarify what truly matters.`
        : `Giving direct, undivided attention to priorities${housePhrase} channels this concentrated focus constructively.`;
      break;
    case "Square":
      sentence1 = `Themes of ${actorThemes} press at a right angle against ${targetThemes} ${timeWord}, highlighting a point of productive tension.`;
      sentence2 = isRetrograde
        ? `Rather than forcing speed, using that tension to rethink assumptions and adjust pace${housePhrase} turns friction into steady progress.`
        : `Naming the competing priorities clearly and making one concrete adjustment${housePhrase} turns that pressure into useful momentum.`;
      break;
    case "Opposition":
      sentence1 = `Themes of ${actorThemes} stand opposite ${targetThemes} ${timeWord}, bringing contrasting priorities into sharper view.`;
      sentence2 = isRetrograde
        ? `Pausing to weigh both sides calmly and review past commitments${housePhrase} supports balanced judgment.`
        : `Looking for a steady middle ground rather than leaning to either extreme${housePhrase} brings clarity out of the contrast.`;
      break;
    default:
      sentence1 = `Themes of ${actorThemes} engage ${targetThemes} ${timeWord}.`;
      sentence2 = `Noticing how these two areas interact${housePhrase} offers a clear lens on the moment.`;
      break;
  }

  return `${sentence1} ${sentence2}`;
}

// =============================================================================
// 3. TRANSPARENT TRANSIT & RETROGRADE READING BUILDER
// =============================================================================

/**
 * Turn any highlight from `computeDailyNatalBrief()` (both `kind === "aspect"`
 * and `kind === "natal_retrograde"`) or a natal aspect object into a complete,
 * transparent educational reading showing exact geometry, sky visibility,
 * precession context, and grounded plain-English interpretation.
 */
export function buildTransparentTransitReading(hit, natalChart, skyState = null, catalogs = null) {
  if (!hit || typeof hit !== "object") {
    return {
      headline: "Quiet Celestial Passage",
      formula: {
        actor: { bodyKey: null, name: "", governs: "" },
        connector: { kind: "none", label: "", angleDeg: null, orbDeg: null },
        target: { bodyKey: null, name: "", sign: "", houseNum: null, governs: "" },
      },
      plainTheme:
        "No exact major geometric transit is highlighted here. Your baseline natal placements set the steady rhythm.",
      howDerived:
        "Transits appear when a moving planet comes within a narrow orb of 0, 60, 90, 120, or 180 degrees from a natal chart point.",
      retrogradeNote: null,
      skyNote: "",
    };
  }

  const birthEpoch = hit.isTransit === true
    ? false
    : (
        hit.isTransit === false ||
        /^Natal\s+.*\u211E/i.test(hit.title || "") ||
        isBirthEpochSky(skyState, natalChart)
      );

  // ---------------------------------------------------------------------------
  // CASE A: Active Retrograde Pass (`kind === "natal_retrograde"`)
  // ---------------------------------------------------------------------------
  if (hit.kind === "natal_retrograde") {
    const actorKey = normalizeBodyKey(hit.transitPlanet || hit.transitBodyName || hit.bodyA) || "Planet";
    const actorBody = getBodyMeaning(actorKey);
    const actorProfile = BODY_TEACHING_PROFILE[actorKey];
    const actorName = actorBody?.title || String(hit.transitPlanet || hit.transitBodyName || hit.bodyA || "Planet");

    const skyPlanet = findSkyPlanet(actorKey, skyState);
    const natalActorMeta = findNatalPointMeta(actorKey, natalChart);
    const parsedFromTitle = parseSignAndDegFromText(hit.title);
    const parsedFromDetail = parseSignAndDegFromText(hit.detail);

    let eclLonDeg = null;
    const natalLonVal = toFiniteNumberOrNull(natalActorMeta?.eclLonDeg);
    const skyLonVal = toFiniteNumberOrNull(skyPlanet?.eclLonDeg);
    if (birthEpoch && natalLonVal !== null) {
      eclLonDeg = natalLonVal;
    } else if (skyLonVal !== null) {
      eclLonDeg = skyLonVal;
    }

    const tropFromLon = eclLonDeg !== null ? lonToTropicalSign(eclLonDeg) : null;
    const signName =
      tropFromLon?.name ||
      parsedFromDetail.signName ||
      parsedFromTitle.signName ||
      natalActorMeta?.sign ||
      "";
    const signMeta = getSignMeaning(signName);
    const degLabel =
      formatWholeDeg(tropFromLon?.degInSign, parsedFromDetail.degText || natalActorMeta?.degFormatted) ||
      "";

    const houseNum = findHouseForSign(signName, natalChart) ?? natalActorMeta?.houseNum ?? null;
    const houseMeta = getHouseMeaning(houseNum);

    // Find which Big Three natal points occupy this sign (for live transit clarity)
    const matchingBigThree = [];
    if (natalChart && signName) {
      if (normalizeSignKey(natalChart.sunSign?.name) === signName) matchingBigThree.push("Sun");
      if (normalizeSignKey(natalChart.moonSign?.name) === signName) matchingBigThree.push("Moon");
      if (!natalChart.timeUnknown && !natalChart.profile?.timeUnknown && normalizeSignKey(natalChart.risingSign?.name) === signName) {
        matchingBigThree.push("Ascendant");
      }
    }

    const primaryTargetKey = birthEpoch
      ? actorKey
      : (matchingBigThree[0] || actorKey);
    const targetBodyMeta = getBodyMeaning(primaryTargetKey);
    const targetProfile = BODY_TEACHING_PROFILE[primaryTargetKey];

    const headline = birthEpoch
      ? `Natal ${actorName} Retrograde in ${signName || "Your Chart"}`
      : `${actorName} Retrograde in Your ${signName || "Natal"} Sector`;

    const targetName = birthEpoch
      ? `${signName} Sector${houseMeta ? ` (${ordinalHouseName(houseNum)})` : ""}`
      : matchingBigThree.length > 0
        ? `Your ${signName} ${matchingBigThree.join(" & ")} Sector`
        : `Your ${signName} Sector`;

    const targetGoverns = houseMeta
      ? `${houseMeta.sphere} (${signMeta ? `${signMeta.element} · ${signMeta.modality}` : signName})`
      : (signMeta ? `${signMeta.essence} (${signMeta.element} · ${signMeta.modality})` : "personal temperament and focus");

    const formula = {
      actor: {
        bodyKey: actorKey,
        name: actorName,
        governs: actorProfile?.governs || actorBody?.shortRole || "planetary theme",
      },
      connector: {
        kind: "retrograde",
        label: "Retrograde Review",
        angleDeg: null,
        orbDeg: 0,
      },
      target: {
        bodyKey: primaryTargetKey,
        name: targetName,
        sign: signName,
        houseNum,
        governs: targetGoverns,
      },
    };

    const houseClause = houseMeta
      ? ` inside your ${ordinalHouseName(houseNum)} (${houseMeta.sphere.toLowerCase()})`
      : "";
    const stylePhrase = signMeta
      ? `${signMeta.modality} ${signMeta.element} (${signMeta.essence})`
      : "its zodiac sector";
    const plainTheme = birthEpoch
      ? `Astrologers read natal ${actorName} retrograde in ${signName} as turning themes of ${actorProfile?.governs || "this planet"} inward first${houseClause}. Rather than rushing for outer approval, this ${stylePhrase} signature matures through private reflection, self-testing, and deliberate craft.`
      : `Astrologers read ${actorName} moving retrograde through your ${signName} sector as a steady window for ${actorProfile?.retrogradeTheme || "inward review and reconsideration"}${houseClause}. Rather than pushing for rapid outer change, this ${stylePhrase} passage favors revisiting assumptions and refining plans at a measured pace.`;

    const dLonVal = toFiniteNumberOrNull(skyPlanet?.dLonDegPerDay);
    const speedNote = dLonVal !== null
      ? ` (${dLonVal.toFixed(2)}\u00b0 per day along the ecliptic)`
      : "";
    const bigThreeClause =
      !birthEpoch && matchingBigThree.length > 0
        ? ` Because your natal ${matchingBigThree.join(" and ")} sits in ${signName}${houseMeta ? ` (your ${ordinalHouseName(houseNum)} of ${houseMeta.sphere})` : ""}, astrologers watch this slow backward pass directly across that part of your chart.`
        : houseMeta
          ? ` In your Whole-Sign chart, ${signName} anchors the ${ordinalHouseName(houseNum)} (${houseMeta.sphere}).`
          : "";

    const howDerived = birthEpoch
      ? `At the moment of your birth, ${actorName} stood near ${degLabel || "its degree in"} ${signName} while moving in apparent retrograde motion against the stars.${bigThreeClause}`
      : `Today ${actorName} stands near ${degLabel || "this degree in"} ${signName} while moving in apparent retrograde motion${speedNote}.${bigThreeClause}`;

    const retrogradeNote = buildRetrogradeNoteForBody(actorKey, birthEpoch);
    const rxVec = birthEpoch ? natalActorMeta?.j2000Vec : (skyPlanet?.j2000Vec || null);
    const rxIauHost = birthEpoch ? natalActorMeta?.iauHostName : (skyPlanet?.iauHostName || null);
    const skyNote = buildSkyVisibilityNote(actorKey, signName, eclLonDeg, skyState, rxIauHost, catalogs, rxVec);

    return {
      headline,
      formula,
      plainTheme,
      howDerived,
      retrogradeNote,
      skyNote,
    };
  }

  // ---------------------------------------------------------------------------
  // CASE B: Geometric Aspect (`kind === "aspect"` or natal aspect hit)
  // ---------------------------------------------------------------------------
  const actorKey = normalizeBodyKey(hit.transitPlanet || hit.transitBodyName || hit.bodyA) || "Sun";
  const rawTarget = hit.natalLabel || hit.natalBodyName || hit.natalBody || hit.bodyB || "";
  const targetKey = normalizeBodyKey(rawTarget) || "Sun";

  const actorBody = getBodyMeaning(actorKey);
  const targetBody = getBodyMeaning(targetKey);
  const actorProfile = BODY_TEACHING_PROFILE[actorKey];
  const targetProfile = BODY_TEACHING_PROFILE[targetKey];

  const actorName = actorBody?.title || String(hit.transitPlanet || hit.transitBodyName || hit.bodyA || "Planet");
  const targetPlainName = targetBody?.title || String(rawTarget).replace(/^Natal\s+/i, "") || "Point";
  const targetDisplayName = birthEpoch ? targetPlainName : `Your ${targetPlainName}`;

  const rawAspectName = String(hit.aspectName || hit.name || "").trim();
  const aspectName = ASPECT_EXPLAINERS[rawAspectName]?.name
    || getAspectMeaning(rawAspectName)?.name
    || rawAspectName
    || "Conjunction";
  const aspectExplainer = ASPECT_EXPLAINERS[aspectName] || {
    name: aspectName,
    angleDeg: toFiniteNumberOrNull(hit.angleDeg) ?? 0,
    fractionOfCircle: "Ecliptic angular separation",
    plainTag: "Ecliptic Aspect",
    geometryNote: `Two points form a ${toFiniteNumberOrNull(hit.angleDeg) ?? 0}-degree ecliptic aspect along the zodiac band.`,
    howAstrologersReadIt: `Astrologers read this ${aspectName.toLowerCase()} as a focused dialogue between two planetary themes.`,
    tone: "subtle",
  };
  const angleDeg = toFiniteNumberOrNull(hit.angleDeg) ?? aspectExplainer.angleDeg;
  const rawOrbVal = toFiniteNumberOrNull(hit.orbDeg);
  const orbDeg = rawOrbVal !== null ? Number(rawOrbVal.toFixed(1)) : null;

  const skyPlanet = findSkyPlanet(actorKey, skyState);
  const natalActorMeta = findNatalPointMeta(actorKey, natalChart);
  const natalTargetMeta = findNatalPointMeta(targetKey, natalChart);
  const parsedDetail = parseSignAndDegFromText(hit.detail);

  const isRetrograde = Boolean(
    hit.isRetrograde ||
      /\u211E/.test(hit.title || "") ||
      (birthEpoch ? natalActorMeta?.isRetrograde : skyPlanet?.isRetrograde)
  );

  // Resolve actor sign & degree accurately (honoring explicit hit.transitLonDeg for Live Lunar Nodes & live transits in BIRTH mode!)
  let actorLonDeg = null;
  const natalActorLon = toFiniteNumberOrNull(natalActorMeta?.eclLonDeg);
  const explicitTransitLon = toFiniteNumberOrNull(hit.transitLonDeg ?? hit.lonADeg);
  const skyActorLon = toFiniteNumberOrNull(skyPlanet?.eclLonDeg);
  if (birthEpoch && natalActorLon !== null) {
    actorLonDeg = natalActorLon;
  } else if (hit.isTransit === true && explicitTransitLon !== null) {
    actorLonDeg = explicitTransitLon;
  } else if (skyActorLon !== null) {
    actorLonDeg = skyActorLon;
  } else if (explicitTransitLon !== null) {
    actorLonDeg = explicitTransitLon;
  }
  const actorTrop = actorLonDeg !== null ? lonToTropicalSign(actorLonDeg) : null;
  const actorSignName =
    actorTrop?.name ||
    hit.transitSign ||
    parsedDetail.signName ||
    hit.signA ||
    (birthEpoch ? natalActorMeta?.sign : null) ||
    "";
  const actorDegLabel = formatWholeDeg(
    actorTrop?.degInSign,
    hit.transitDegFormatted || parsedDetail.degText || (birthEpoch ? natalActorMeta?.degFormatted : null)
  );

  // Resolve target sign, degree & house accurately
  const targetSignName = natalTargetMeta?.sign || hit.signB || "";
  const targetDegLabel = formatWholeDeg(natalTargetMeta?.degInSign, natalTargetMeta?.degFormatted);
  const targetHouseNum =
    natalTargetMeta?.houseNum ?? findHouseForSign(targetSignName, natalChart) ?? null;

  const rxHeadlineWord = isRetrograde ? " Retrograde" : "";
  const headline = `${actorName}${rxHeadlineWord} ${aspectName} ${targetDisplayName} (${angleDeg}\u00b0)`;

  const formula = {
    actor: {
      bodyKey: actorKey,
      name: isRetrograde ? `${actorName} Retrograde` : actorName,
      governs: actorProfile?.governs || actorBody?.shortRole || "planetary drive",
    },
    connector: {
      kind: "aspect",
      label: aspectName,
      angleDeg,
      orbDeg,
    },
    target: {
      bodyKey: targetKey,
      name: targetDisplayName,
      sign: targetSignName,
      houseNum: targetHouseNum,
      governs: targetProfile?.governs || targetBody?.shortRole || "natal point",
    },
  };

  const plainTheme = buildAspectPlainTheme({
    actorKey,
    targetKey,
    aspectName,
    targetHouseNum,
    isRetrograde,
    isBirthEpoch: birthEpoch,
  });

  // Transparent math & geometry explanation
  const actorSubject = withArticle(actorKey, actorName);
  const actorPosPhrase = actorSignName
    ? `${actorDegLabel ? `near ${actorDegLabel} ` : "in "}${actorSignName}`
    : "at its current longitude";
  const targetPosPhrase = targetSignName
    ? `${targetDegLabel ? `at ${targetDegLabel} ` : "in "}${targetSignName}`
    : "at its natal degree";
  const orbClause = orbDeg != null ? ` (within a ${orbDeg.toFixed(1)}\u00b0 orb)` : "";
  const relClause = describeElementRelationship(aspectName, actorSignName, targetSignName);
  const relSuffix = relClause ? `, ${relClause}` : "";

  const leadSubject = birthEpoch
    ? `At the moment of your birth, ${actorSubject} stood ${actorPosPhrase} while your ${targetPlainName} stood ${targetPosPhrase}.`
    : `Today ${actorSubject} stands ${actorPosPhrase} while your birth ${targetPlainName} stands ${targetPosPhrase}.`;

  const angleSentence =
    angleDeg === 0
      ? `Those two points align near 0\u00b0 apart${orbClause}, sharing the same slice of the 360\u00b0 zodiac circle${relSuffix}.`
      : `Those two points sit ${angleDeg}\u00b0 apart${orbClause}, ${aspectExplainer.fractionOfCircle}${relSuffix}.`;

  const howDerived = `${leadSubject} ${angleSentence}`;
  const retrogradeNote = isRetrograde ? buildRetrogradeNoteForBody(actorKey, birthEpoch) : null;
  const actorVec = birthEpoch ? natalActorMeta?.j2000Vec : (skyPlanet?.j2000Vec || null);
  const actorIauHost = birthEpoch ? natalActorMeta?.iauHostName : (skyPlanet?.iauHostName || null);
  const skyNote = buildSkyVisibilityNote(actorKey, actorSignName, actorLonDeg, skyState, actorIauHost, catalogs, actorVec);

  return {
    headline,
    formula,
    plainTheme,
    howDerived,
    retrogradeNote,
    skyNote,
  };
}

// =============================================================================
// 4. TRANSPARENT NATAL PLACEMENT BREAKDOWN
// =============================================================================

/**
 * Break any natal placement (Sun, Moon, Rising, Midheaven, Mercury..Pluto, Nodes)
 * into explicit Planet + Sign + House + Retrograde building blocks so a learner
 * immediately sees how an astrologer assembles the interpretation.
 */
export function buildTransparentPlacementReading(
  { bodyName, signName, degFormatted = "", houseNum = null, isRetrograde = false } = {},
  natalChart = null,
  catalogs = null
) {
  const bodyKey = normalizeBodyKey(bodyName) || bodyName || "Sun";
  const bodyMeta = getBodyMeaning(bodyKey);
  const profile = BODY_TEACHING_PROFILE[bodyKey] || null;
  const natalMeta = findNatalPointMeta(bodyKey, natalChart);

  const resolvedSign = normalizeSignKey(signName) || normalizeSignKey(natalMeta?.sign) || "";
  const signMeta = getSignMeaning(resolvedSign);
  const resolvedDeg = degFormatted || natalMeta?.degFormatted || "";
  const isTimeUnknown = Boolean(natalChart?.timeUnknown || natalChart?.profile?.timeUnknown);
  const parsedHouse = toFiniteNumberOrNull(houseNum);
  const resolvedHouseNum = isTimeUnknown
    ? null
    : (parsedHouse !== null
        ? Math.trunc(parsedHouse)
        : (natalMeta?.houseNum ?? findHouseForSign(resolvedSign, natalChart)));
  const houseMeta = getHouseMeaning(resolvedHouseNum);
  const resolvedRx = Boolean(isRetrograde || natalMeta?.isRetrograde);

  const displayBody = bodyMeta?.title || String(bodyName || "Placement");
  const displaySign = signMeta?.name || resolvedSign || "Unknown Sign";

  const formulaSteps = [];

  // Step 1: Planet / Luminary / Angle / Node
  formulaSteps.push({
    label: profile?.kindLabel || "Body",
    value: displayBody,
    meaning: bodyMeta
      ? `${bodyMeta.shortRole}: governs ${profile?.governs || bodyMeta.plainIntro}`
      : "Represents a specific theme in the natal chart.",
  });

  // Step 2: Zodiac Sign (Element + Modality)
  if (signMeta) {
    const modInfo = MODALITY_PLAIN[signMeta.modality];
    const elInfo = ELEMENT_MEANINGS[signMeta.element];
    formulaSteps.push({
      label: "Sign",
      value: resolvedDeg ? `${displaySign} (${resolvedDeg})` : displaySign,
      meaning: `${signMeta.modality} ${signMeta.element} (${signMeta.essence}). ${modInfo.detail} ${elInfo.plainMeaning}`,
    });
  } else if (resolvedSign) {
    formulaSteps.push({
      label: "Sign",
      value: resolvedDeg ? `${resolvedSign} (${resolvedDeg})` : resolvedSign,
      meaning: "Sets the stylistic tone for this placement.",
    });
  }

  // Step 3: Whole-Sign House
  if (houseMeta) {
    const isRisingAnchor = bodyKey === "Ascendant" && houseMeta.number === 1;
    formulaSteps.push({
      label: "House",
      value: `${ordinalHouseName(houseMeta.number)} (${houseMeta.sphere})`,
      meaning: isRisingAnchor
        ? `${houseMeta.plainMeaning} Your Rising sign anchors the First House, setting the order of all twelve houses around the wheel.`
        : houseMeta.plainMeaning,
    });
  }

  // Step 4: Retrograde Motion (when active at birth)
  if (resolvedRx) {
    formulaSteps.push({
      label: "Motion",
      value: "Retrograde (Inward Arc)",
      meaning: `Apparent backward motion at birth. Astrologers read this as turning ${displayBody}'s themes inward for reflection, self-testing, and deliberate pacing.`,
    });
  }

  // Plain, honest 2-sentence summary
  let plainSummary = "";
  if (bodyMeta && signMeta) {
    const useActionManner =
      bodyMeta.group === "personal" || bodyMeta.group === "social" || bodyMeta.group === "outer";
    const manner = useActionManner ? signMeta.mannerAction : signMeta.mannerCore;
    const s1 = `${bodyMeta.readingLead} ${manner}.`;
    let s2 = "";
    if (houseMeta) {
      const hTitle = ordinalHouseName(houseMeta.number);
      s2 = resolvedRx
        ? `Placed in your ${hTitle} (${houseMeta.sphere}) while retrograde at birth, this theme ripens privately first as it ${houseMeta.focusClause}.`
        : `Placed in your ${hTitle} (${houseMeta.sphere}), this theme ${houseMeta.focusClause}.`;
    } else if (resolvedRx) {
      s2 = `Because ${displayBody} was retrograde at birth, this ${signMeta.modality} ${signMeta.element} current matures on an inward, reflective schedule.`;
    } else {
      const gNote = signMeta.groupNotes?.[bodyMeta.group] || signMeta.plainSummary;
      s2 = `${bodyMeta.domainFocus}, ${gNote.charAt(0).toLowerCase()}${gNote.slice(1)}`;
    }
    plainSummary = `${s1} ${s2}`;
  } else {
    plainSummary = bodyMeta?.plainIntro || signMeta?.plainSummary || "";
  }

  // Empowering "How to read it yourself" recipe
  const howParts = [];
  if (profile) {
    howParts.push(`Start with ${displayBody}'s core theme (${profile.governs})`);
  } else {
    howParts.push(`Start with ${displayBody}`);
  }
  if (signMeta) {
    howParts.push(`filter it through ${displaySign}'s ${signMeta.modality} ${signMeta.element} style (${signMeta.essence})`);
  }
  if (houseMeta) {
    howParts.push(`and place that expression in your ${ordinalHouseName(houseMeta.number)} (${houseMeta.sphere.toLowerCase()})`);
  }
  let howToReadIt = `${howParts.join(", ")}.`;
  if (resolvedRx) {
    howToReadIt += ` Finally, note the retrograde symbol: it asks you to expect an inward, self-directed rhythm rather than immediate outward speed.`;
  }

  // Grounded astronomical & precession fact
  const skyParts = [];
  if (bodyMeta?.astronomicalNote) {
    skyParts.push(bodyMeta.astronomicalNote);
  }
  if (bodyKey === "Uranus" || bodyKey === "Neptune" || bodyKey === "Pluto") {
    if (profile?.visibilityNote) skyParts.push(profile.visibilityNote);
  }
  if (resolvedRx) {
    skyParts.push(RETROGRADE_GUIDE.astronomy);
  }
  const precessionNote = buildPrecessionSentence(
    bodyKey,
    displayBody,
    resolvedSign,
    natalMeta?.eclLonDeg,
    natalMeta?.iauHostName || null,
    natalMeta?.j2000Vec || null,
    catalogs
  );
  if (precessionNote) {
    skyParts.push(precessionNote);
  }
  const skyFact = skyParts.join(" ");

  return {
    formulaSteps,
    plainSummary,
    howToReadIt,
    skyFact,
  };
}

// =============================================================================
// 5. HONEST DAILY SKY CLIMATE SYNTHESIS
// =============================================================================

/**
 * Produce an honest, grounded 2-sentence overview of today's celestial climate
 * (or the natal blueprint when viewing the birth epoch) directly from active
 * geometric transits and retrogrades, with zero fortune-telling clichés.
 */
export function buildDailySkySynthesis(dailyBrief, skyState = null, natalChart = null) {
  const highlights = Array.isArray(dailyBrief?.highlights) ? dailyBrief.highlights : [];
  const birthEpoch = isBirthEpochSky(skyState, natalChart);
  const placeShort = natalChart?.profile?.label
    ? natalChart.profile.label.split(",")[0].trim()
    : "";

  // Quiet day (no tight geometric transits or Big Three retrogrades)
  if (highlights.length === 0) {
    const activeThemes = [];
    if (Array.isArray(skyState?.planets)) {
      for (const name of ["Sun", "Moon"]) {
        const p = skyState.planets.find((b) => b.name === name);
        if (p && isFiniteNum(p.eclLonDeg)) {
          const z = lonToTropicalSign(p.eclLonDeg);
          const signMeta = getSignMeaning(z.name);
          activeThemes.push({
            bodyKey: name,
            tag: `${name} in ${z.name}: ${capitalize(signMeta?.element || "Steady")} Tone`,
            tone: "flow",
          });
        }
      }
    }
    if (activeThemes.length === 0 && natalChart?.sunSign) {
      activeThemes.push({
        bodyKey: "Sun",
        tag: `Natal Sun: ${natalChart.sunSign.name}`,
        tone: "flow",
      });
    }

    const isTimeUnknown = Boolean(natalChart?.timeUnknown || natalChart?.profile?.timeUnknown);
    let triadNote = "your steady baseline rhythm";
    if (natalChart?.sunSign?.name) {
      const triadParts = [`${natalChart.sunSign.name} Sun`];
      if (natalChart.moonSign?.name) triadParts.push(`${natalChart.moonSign.name} Moon`);
      if (!isTimeUnknown && natalChart.risingSign?.name) {
        triadParts.push(`${natalChart.risingSign.name} Rising`);
      }
      const triadJoined = triadParts.length === 1
        ? triadParts[0]
        : triadParts.length === 2
          ? `${triadParts[0]} and ${triadParts[1]}`
          : `${triadParts[0]}, ${triadParts[1]}, and ${triadParts[2]}`;
      triadNote = `your baseline ${triadJoined} rhythm`;
    }

    return {
      headline: birthEpoch ? "Uncluttered Birth Geometry" : "Steady Background Sky",
      summary: birthEpoch
        ? `No narrow major geometric aspects crowd your natal points at this birth minute, letting each planet express its sign and house cleanly. Astrologers read a quieter aspect pattern as steady room to follow ${triadNote}.`
        : `No exact major planetary transits press tightly on your natal points today, making this a calm background stretch in the heavens. Astrologers read quieter days as unhurried space to work from ${triadNote} without outside friction.`,
      activeThemes,
      formulaCaption: birthEpoch
        ? "Built by checking 0, 60, 90, 120, and 180-degree angles across your natal placements."
        : `Built by comparing today's planetary longitudes against your ${placeShort ? `${placeShort} ` : ""}birth chart.`,
    };
  }

  // Active transits or birth-epoch aspects
  let aspectCount = 0;
  let rxCount = 0;
  let hardAspectCount = 0;
  const toneCounts = { flow: 0, open: 0, peak: 0, pivot: 0, tension: 0 };
  const activeThemes = [];
  const seenBodies = new Set();

  for (const h of highlights) {
    if (h.kind === "natal_retrograde") {
      rxCount += 1;
    } else {
      aspectCount += 1;
      if (h.aspectName === "Square" || h.aspectName === "Opposition") {
        hardAspectCount += 1;
      }
    }

    const tone = h.tone || "flow";
    if (tone in toneCounts) toneCounts[tone] += 1;

    const bodyKey = normalizeBodyKey(h.transitPlanet || h.bodyA);
    if (bodyKey && !seenBodies.has(bodyKey) && activeThemes.length < 4) {
      seenBodies.add(bodyKey);
      const profile = BODY_TEACHING_PROFILE[bodyKey];
      const bodyTitle = getBodyMeaning(bodyKey)?.title || bodyKey;
      const isRxHit = h.kind === "natal_retrograde" || /\u211E/.test(h.title || "");
      const tagLabel = isRxHit
        ? `${bodyTitle}: Inward Review`
        : `${bodyTitle}: ${profile?.shortTag || "Active Focus"}`;
      activeThemes.push({
        bodyKey,
        tag: tagLabel,
        tone,
      });
    }
  }

  const supportiveCount = toneCounts.flow + toneCounts.open;
  const dynamicCount = hardAspectCount + rxCount;
  const peakCount = toneCounts.peak;

  // Choose an honest, grounded headline matching the actual balance of aspects
  let headline = "";
  if (birthEpoch) {
    if (rxCount > 0 && hardAspectCount === 0) {
      headline = "Reflective Depth & Steady Natal Alignment";
    } else if (supportiveCount >= hardAspectCount && supportiveCount > 0) {
      headline = "Harmonious Natal Geometry";
    } else if (hardAspectCount > supportiveCount) {
      headline = "Dynamic Natal Tension & Drive";
    } else {
      headline = "Concentrated Natal Focus";
    }
  } else if (rxCount > 0 && supportiveCount > 0) {
    headline = "Easy Openings Paired with Quiet Review";
  } else if (supportiveCount > dynamicCount && supportiveCount > 0) {
    headline = "Smooth Alignment & Practical Openings";
  } else if (dynamicCount > supportiveCount && dynamicCount > 0) {
    headline = "Active Adjustments & Reflective Pacing";
  } else if (peakCount > 0) {
    headline = "Concentrated Focus Across Key Themes";
  } else {
    headline = "Balanced Cross-Currents in the Sky";
  }

  // Build grounded 2-sentence climate synthesis from top active planets
  const leadBodies = activeThemes.slice(0, 3).map((t) => {
    const p = BODY_TEACHING_PROFILE[t.bodyKey];
    return p ? p.shortTag.toLowerCase() : t.bodyKey.toLowerCase();
  });
  const themeList =
    leadBodies.length === 1
      ? leadBodies[0]
      : leadBodies.length === 2
        ? `${leadBodies[0]} and ${leadBodies[1]}`
        : `${leadBodies[0]}, ${leadBodies[1]}, and ${leadBodies[2]}`;

  let sentence1 = "";
  let sentence2 = "";

  if (birthEpoch) {
    sentence1 = `Your birth chart highlights key planetary links around ${themeList}.`;
    if (rxCount > 0 && hardAspectCount === 0) {
      sentence2 =
        "Several outer planets stood retrograde at birth, giving these themes an inward, self-directed cadence that deepens steadily over time.";
    } else if (supportiveCount >= hardAspectCount) {
      sentence2 =
        "Several harmonious angles let these core faculties reinforce one another naturally, while any retrograde or right-angle placements add depth and self-awareness.";
    } else {
      sentence2 =
        "Right-angle and mirror alignments give your chart active forward momentum, turning competing instincts into durable skill over time.";
    }
  } else {
    sentence1 = `Today's sky highlights ${themeList} in relation to your birth chart.`;
    if (rxCount > 0 && supportiveCount > 0) {
      sentence2 =
        "Supportive angles help everyday conversations and creative work move with less friction, while active retrograde motion favors revising longer-term plans at a calm, deliberate pace.";
    } else if (supportiveCount > dynamicCount) {
      sentence2 =
        "Astrologers read this balance of trines and sextiles as a lower-friction climate where steady follow-through and small, conscious steps carry further than usual.";
    } else if (dynamicCount > supportiveCount) {
      sentence2 =
        "Astrologers read this mix of sharper angles and inward motion as a prompt to slow down, name competing priorities plainly, and make thoughtful adjustments rather than rushing.";
    } else {
      sentence2 =
        "Astrologers read this even mix of ease and contrast as a practical day for focused attention, balancing forward progress with quiet reassessment.";
    }
  }

  const parts = [];
  if (aspectCount > 0) {
    parts.push(`${aspectCount} geometric ${aspectCount === 1 ? "aspect" : "aspects"}`);
  }
  if (rxCount > 0) {
    parts.push(`${rxCount} retrograde ${rxCount === 1 ? "pass" : "passes"}`);
  }
  const formulaCaption = birthEpoch
    ? `Built from ${parts.join(" and ")} measured directly inside your ${placeShort ? `${placeShort} ` : ""}birth chart.`
    : `Built from ${parts.join(" and ")} comparing today's planetary positions against your ${placeShort ? `${placeShort} ` : ""}birth chart.`;

  return {
    headline,
    summary: `${sentence1} ${sentence2}`,
    activeThemes,
    formulaCaption,
  };
}
