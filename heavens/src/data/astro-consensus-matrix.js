/**
 * Map of the Heavens — 10-Team Astronomy & Astrology Consensus Synthesis Engine
 * ===========================================================================
 * Synthesized from the 10-Team Scaffolded Research Panel (Hellenistic + Modern
 * psychological consensus paired cleanly with real-sky orbital mechanics).
 *
 * Strictly obeys `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`:
 *   - Law 1: Real ephemeris positions & real `orb(t + dt)` relative motion only.
 *   - Law 2: Zero null-to-zero coercion (`toFiniteNumberOrNull` on every degree).
 *   - Law 3: Mandatory Gate-0 Domain Check — pure astronomical sky geometry
 *     (constellations/stars) NEVER emits tropical zodiac aspects or horoscope copy.
 */

import { toFiniteNumberOrNull, computeEclipticDeltaDeg } from "../ephemeris/compass-engine.js";

export const CONSENSUS_BODIES = Object.freeze({
  Sun: Object.freeze({
    drive: "Core vitality & conscious purpose",
    verb: "illuminates",
    cycle: "~1 year / ~1° per day",
    transitCue: "Spotlights a theme with clear conscious focus (~2 days).",
    shortRole: "CORE SELF",
    domainSpoken: "vitality, identity, and clear direction",
    paceSpoken: "~1° per day · 1-year cycle",
  }),
  Moon: Object.freeze({
    drive: "Emotional instinct & daily rhythm",
    verb: "attunes",
    cycle: "27.3-day orbit / ~13° per day",
    transitCue: "Shifts felt mood and immediate needs (~2.5 days per sign).",
    shortRole: "MOOD & RHYTHM",
    domainSpoken: "daily mood, intuition, and emotional rhythm",
    paceSpoken: "~13.2° per day · 27.3-day cycle",
  }),
  Mercury: Object.freeze({
    drive: "Thought, language & curious synthesis",
    verb: "articulates",
    cycle: "88-day orbit · 3 Rx loops/yr",
    transitCue: "Quickens analysis and dialogue; turns inward to revise when Rx.",
    shortRole: "MIND & SPEECH",
    domainSpoken: "ideas, conversations, and practical plans",
    paceSpoken: "~1.4° per day · 88-day orbit",
  }),
  Venus: Object.freeze({
    drive: "Affection, beauty & relational value",
    verb: "harmonizes",
    cycle: "225-day orbit · Rx every ~19 mo",
    transitCue: "Highlights taste, ease, reciprocity, and what feels worthwhile.",
    shortRole: "LOVE & VALUE",
    domainSpoken: "relationships, creative taste, and what feels worthwhile",
    paceSpoken: "~1.2° per day · 225-day orbit",
  }),
  Mars: Object.freeze({
    drive: "Assertion, boundaries & decisive drive",
    verb: "mobilizes",
    cycle: "687-day orbit · Rx every ~26 mo",
    transitCue: "Adds urgency and stamina, favoring deliberate action over reaction.",
    shortRole: "ACTION & DRIVE",
    domainSpoken: "momentum, courage, boundaries, and decisive effort",
    paceSpoken: "~0.5° per day · 2-year cycle",
  }),
  Jupiter: Object.freeze({
    drive: "Expansive growth, optimism & meaning",
    verb: "expands",
    cycle: "11.9-year orbit · ~1 sign/yr",
    transitCue: "Opens perspective, generosity, and larger opportunity windows.",
    shortRole: "GROWTH & MEANING",
    domainSpoken: "expansion, opportunity, optimism, and wider horizons",
    paceSpoken: "~12-year orbit · ~1 sign per year",
  }),
  Saturn: Object.freeze({
    drive: "Durable structure, limits & mastery",
    verb: "consolidates",
    cycle: "29.5-year orbit · ~2.5 yrs/sign",
    transitCue: "Tests foundations and rewards patience, craft, and commitment.",
    shortRole: "CRAFT & STRUCTURE",
    domainSpoken: "steady discipline, commitments, and lasting foundations",
    paceSpoken: "~29.5-year orbit · ~2.5 years per sign",
  }),
  Uranus: Object.freeze({
    drive: "Autonomous change & sudden insight",
    verb: "awakens",
    cycle: "84-year orbit · ~7 yrs/sign",
    transitCue: "Shakes loose stale routines to invite fresh originality.",
    shortRole: "CHANGE & SPARK",
    domainSpoken: "fresh breakthroughs, autonomy, and unexpected pivots",
    paceSpoken: "~84-year orbit · ~7 years per sign",
  }),
  Neptune: Object.freeze({
    drive: "Imaginative empathy & subtle vision",
    verb: "dissolves",
    cycle: "165-year orbit · ~14 yrs/sign",
    transitCue: "Softens rigid boundaries toward intuition, art, and compassion.",
    shortRole: "VISION & DREAM",
    domainSpoken: "imagination, empathy, and quiet inspiration",
    paceSpoken: "~165-year orbit · ~14 years per sign",
  }),
  Pluto: Object.freeze({
    drive: "Deep renewal & honest reckoning",
    verb: "transforms",
    cycle: "248-year orbit · 12–30 yrs/sign",
    transitCue: "Strips away what is outgrown to rebuild from enduring roots.",
    shortRole: "DEPTH & RENEWAL",
    domainSpoken: "deep transformation, honesty, and enduring renewal",
    paceSpoken: "~248-year orbit · 12 to 30 years per sign",
  }),
  Ascendant: Object.freeze({
    drive: "Outward presence & first approach",
    verb: "embodies",
    cycle: "Eastern horizon degree · rotates 360°/24h",
    transitCue: "Shapes how you meet the world and enter new chapters.",
    shortRole: "HORIZON & SELF",
    domainSpoken: "personal presence and how you step into the world",
    paceSpoken: "Eastern horizon anchor · rotates 360° in 24 hours",
  }),
  Midheaven: Object.freeze({
    drive: "Public calling, craft & visible legacy",
    verb: "culminates",
    cycle: "Local meridian peak · rotates 360°/24h",
    transitCue: "Spotlights vocation, reputation, and outward direction.",
    shortRole: "VOCATION & PATH",
    domainSpoken: "public calling, craft, and visible direction",
    paceSpoken: "Upper meridian peak · rotates 360° in 24 hours",
  }),
  Descendant: Object.freeze({
    drive: "Partnership, reflection & close bonds",
    verb: "mirrors",
    cycle: "Western horizon degree · opposite Ascendant",
    transitCue: "Highlights one-to-one agreements, allies, and relational balance.",
    shortRole: "MIRROR & BONDS",
    domainSpoken: "one-to-one partnership, allies, and relational balance",
    paceSpoken: "Western horizon anchor · opposite Ascendant",
  }),
  IC: Object.freeze({
    drive: "Private roots, home & inner foundation",
    verb: "grounds",
    cycle: "Lower meridian · opposite Midheaven",
    transitCue: "Turns focus toward sanctuary, family history, and inner footing.",
    shortRole: "ROOTS & HOME",
    domainSpoken: "private sanctuary, family roots, and inner footing",
    paceSpoken: "Lower meridian anchor · opposite Midheaven",
  }),
  "North Node": Object.freeze({
    drive: "Growth edge & unfamiliar horizon",
    verb: "stretches",
    cycle: "18.6-year lunar nodal precession",
    transitCue: "Points toward fresh territory where deliberate learning pays off.",
    shortRole: "GROWTH EDGE",
    domainSpoken: "emerging trajectory, unfamiliar territory, and deliberate growth",
    paceSpoken: "18.6-year lunar nodal precession",
  }),
  "South Node": Object.freeze({
    drive: "Familiar instinct & inherited skill",
    verb: "distills",
    cycle: "18.6-year lunar nodal precession",
    transitCue: "Draws on practiced strengths while releasing stale autopilot habits.",
    shortRole: "FAMILIAR ROOTS",
    domainSpoken: "practiced instinct, inherited skill, and releasing autopilot",
    paceSpoken: "18.6-year lunar nodal precession",
  }),
});

export const CONSENSUS_SIGNS = Object.freeze({
  Aries: Object.freeze({
    index: 0,
    startDeg: 0,
    endDeg: 30,
    glyph: "\u2648",
    iauCode: "Ari",
    element: "Fire",
    modality: "Cardinal",
    season: "March Equinox (0°–30°)",
    style: "direct heat, decisive speed, and fearless initiative",
    styleTag: "FIRE · DIRECT",
    contrastSign: "Libra",
    spokenPhrase: "bold, candid, and ready to initiate",
  }),
  Taurus: Object.freeze({
    index: 1,
    startDeg: 30,
    endDeg: 60,
    glyph: "\u2649",
    iauCode: "Tau",
    element: "Earth",
    modality: "Fixed",
    season: "Mid-Spring (30°–60°)",
    style: "patient weight, tactile care, and unhurried endurance",
    styleTag: "EARTH · STEADY",
    contrastSign: "Scorpio",
    spokenPhrase: "patient, grounded, and tactile",
  }),
  Gemini: Object.freeze({
    index: 2,
    startDeg: 60,
    endDeg: 90,
    glyph: "\u264A",
    iauCode: "Gem",
    element: "Air",
    modality: "Mutable",
    season: "Late Spring (60°–90°)",
    style: "alert curiosity, quick wit, and agile exchange",
    styleTag: "AIR · CURIOUS",
    contrastSign: "Sagittarius",
    spokenPhrase: "quick, curious, and conversational",
  }),
  Cancer: Object.freeze({
    index: 3,
    startDeg: 90,
    endDeg: 120,
    glyph: "\u264B",
    iauCode: "Cnc",
    element: "Water",
    modality: "Cardinal",
    season: "June Solstice (90°–120°)",
    style: "tender attunement, fierce loyalty, and sheltering warmth",
    styleTag: "WATER · CARING",
    contrastSign: "Capricorn",
    spokenPhrase: "warm, protective, and intuitive",
  }),
  Leo: Object.freeze({
    index: 4,
    startDeg: 120,
    endDeg: 150,
    glyph: "\u264C",
    iauCode: "Leo",
    element: "Fire",
    modality: "Fixed",
    season: "Mid-Summer (120°–150°)",
    style: "radiant confidence, creative pride, and wholehearted courage",
    styleTag: "FIRE · RADIANT",
    contrastSign: "Aquarius",
    spokenPhrase: "expressive, generous, and heartfelt",
  }),
  Virgo: Object.freeze({
    index: 5,
    startDeg: 150,
    endDeg: 180,
    glyph: "\u264D",
    iauCode: "Vir",
    element: "Earth",
    modality: "Mutable",
    season: "Late Summer (150°–180°)",
    style: "observant precision, practical grace, and steady refinement",
    styleTag: "EARTH · CLEAR",
    contrastSign: "Pisces",
    spokenPhrase: "methodical, observant, and practical",
  }),
  Libra: Object.freeze({
    index: 6,
    startDeg: 180,
    endDeg: 210,
    glyph: "\u264E",
    iauCode: "Lib",
    element: "Air",
    modality: "Cardinal",
    season: "September Equinox (180°–210°)",
    style: "measured poise, fair proportion, and thoughtful dialogue",
    styleTag: "AIR · BALANCED",
    contrastSign: "Aries",
    spokenPhrase: "diplomatic, harmonious, and social",
  }),
  Scorpio: Object.freeze({
    index: 7,
    startDeg: 210,
    endDeg: 240,
    glyph: "\u264F",
    iauCode: "Sco",
    element: "Water",
    modality: "Fixed",
    season: "Mid-Autumn (210°–240°)",
    style: "piercing focus, quiet strategy, and unblinking honesty",
    styleTag: "WATER · FOCUSED",
    contrastSign: "Taurus",
    spokenPhrase: "perceptive, determined, and deeply honest",
  }),
  Sagittarius: Object.freeze({
    index: 8,
    startDeg: 240,
    endDeg: 270,
    glyph: "\u2650",
    iauCode: "Sgr",
    element: "Fire",
    modality: "Mutable",
    season: "Late Autumn (240°–270°)",
    style: "buoyant candor, wide horizons, and restless inquiry",
    styleTag: "FIRE · EXPANSIVE",
    contrastSign: "Gemini",
    spokenPhrase: "adventurous, candid, and future-minded",
  }),
  Capricorn: Object.freeze({
    index: 9,
    startDeg: 270,
    endDeg: 300,
    glyph: "\u2651",
    iauCode: "Cap",
    element: "Earth",
    modality: "Cardinal",
    season: "December Solstice (270°–300°)",
    style: "disciplined resolve, dry composure, and durable craft",
    styleTag: "EARTH · STRATEGIC",
    contrastSign: "Cancer",
    spokenPhrase: "disciplined, resilient, and built for the long haul",
  }),
  Aquarius: Object.freeze({
    index: 10,
    startDeg: 300,
    endDeg: 330,
    glyph: "\u2652",
    iauCode: "Aqr",
    element: "Air",
    modality: "Fixed",
    season: "Mid-Winter (300°–330°)",
    style: "original vision, calm detachment, and principled clarity",
    styleTag: "AIR · INVENTIVE",
    contrastSign: "Leo",
    spokenPhrase: "independent, original, and big-picture",
  }),
  Pisces: Object.freeze({
    index: 11,
    startDeg: 330,
    endDeg: 360,
    glyph: "\u2653",
    iauCode: "Psc",
    element: "Water",
    modality: "Mutable",
    season: "Late Winter (330°–360°)",
    style: "porous empathy, fluid imagination, and gentle intuition",
    styleTag: "WATER · FLUID",
    contrastSign: "Virgo",
    spokenPhrase: "imaginative, empathetic, and reflective",
  }),
});

export const CONSENSUS_ASPECTS = Object.freeze({
  Conjunction: Object.freeze({
    angle: 0,
    fraction: "1/1",
    symbol: "\u260C",
    divisor: 1,
    storyStage: "conjunction",
    accent: "gold",
    headline: "Merged spotlight",
    shortVibe: "Merged Spotlight",
    fractionSpoken: "the same spot on the sky circle",
    direction: "blends both drives into one concentrated focus",
    meaningSpoken: "stacks directly together, blending both drives into one clear spotlight",
    actionCue: "channel this concentrated energy into one priority that truly matters",
  }),
  Sextile: Object.freeze({
    angle: 60,
    fraction: "1/6",
    symbol: "\u26B9",
    divisor: 6,
    storyStage: "sextile",
    accent: "cyan",
    headline: "Open invitation",
    shortVibe: "Open Doorway",
    fractionSpoken: "one-sixth of the sky circle",
    direction: "opens a cooperative doorway that rewards a small active step",
    meaningSpoken: "opens a clean 60-degree cooperative doorway that rewards a small active step",
    actionCue: "say yes to a conversation, sketch out a fresh idea, or take an easy first move",
  }),
  Square: Object.freeze({
    angle: 90,
    fraction: "1/4",
    symbol: "\u25A1",
    divisor: 4,
    storyStage: "square",
    accent: "cinnabar",
    headline: "Turning-point friction",
    shortVibe: "Turning-Point Spark",
    fractionSpoken: "one-quarter of the sky circle",
    direction: "creates productive right-angle tension asking for a concrete choice",
    meaningSpoken: "forms a crisp 90-degree corner creating productive tension until you clear clutter and act",
    actionCue: "pick one concrete bottleneck and resolve it cleanly instead of letting restless pressure idle",
  }),
  Trine: Object.freeze({
    angle: 120,
    fraction: "1/3",
    symbol: "\u25B3",
    divisor: 3,
    storyStage: "trine",
    accent: "gold",
    headline: "Smooth alignment",
    shortVibe: "Natural Tailwind",
    fractionSpoken: "one-third of the sky circle",
    direction: "channels natural ease and momentum between compatible elements",
    meaningSpoken: "creates a smooth 120-degree tailwind where compatible elements line up naturally",
    actionCue: "ride the easy momentum on work, relationships, or creative projects you want to move forward",
  }),
  Opposition: Object.freeze({
    angle: 180,
    fraction: "1/2",
    symbol: "\u260D",
    divisor: 2,
    storyStage: "opposition",
    accent: "cinnabar",
    headline: "Mirror & balance",
    shortVibe: "Mirror & Balance",
    fractionSpoken: "halfway across the sky circle",
    direction: "places two themes face-to-face to weigh contrast and find balance",
    meaningSpoken: "stands 180 degrees opposite like a full mirror asking you to weigh contrast and find balance",
    actionCue: "pause to hear both perspectives before committing, and aim for a steady middle ground",
  }),
});

export const CONSENSUS_HOUSES = Object.freeze({
  1: Object.freeze({
    house: 1,
    theme: "Self & Presence",
    shortLabel: "1st · Self",
    spokenArena: "personal presence, vitality, and how you meet the world",
  }),
  2: Object.freeze({
    house: 2,
    theme: "Resources & Value",
    shortLabel: "2nd · Value",
    spokenArena: "finances, tangible resources, and what you value most",
  }),
  3: Object.freeze({
    house: 3,
    theme: "Mind & Conversations",
    shortLabel: "3rd · Mind",
    spokenArena: "daily communication, local curiosity, writing, and siblings",
  }),
  4: Object.freeze({
    house: 4,
    theme: "Home & Roots",
    shortLabel: "4th · Home",
    spokenArena: "home life, family roots, ancestry, and private sanctuary",
  }),
  5: Object.freeze({
    house: 5,
    theme: "Joy & Creativity",
    shortLabel: "5th · Craft",
    spokenArena: "creative play, romance, self-expression, and joy",
  }),
  6: Object.freeze({
    house: 6,
    theme: "Craft & Daily Routine",
    shortLabel: "6th · Routine",
    spokenArena: "daily work, wellness habits, service, and steady craft",
  }),
  7: Object.freeze({
    house: 7,
    theme: "Partnership & Love",
    shortLabel: "7th · Bonds",
    spokenArena: "close partnerships, marriage, collaborators, and one-to-one mirrors",
  }),
  8: Object.freeze({
    house: 8,
    theme: "Depth & Shared Trust",
    shortLabel: "8th · Trust",
    spokenArena: "shared resources, deep trust, transformation, and honest bonds",
  }),
  9: Object.freeze({
    house: 9,
    theme: "Vision & Horizons",
    shortLabel: "9th · Vision",
    spokenArena: "travel, higher study, philosophy, and expanding horizons",
  }),
  10: Object.freeze({
    house: 10,
    theme: "Career & Calling",
    shortLabel: "10th · Calling",
    spokenArena: "vocation, public reputation, leadership, and visible legacy",
  }),
  11: Object.freeze({
    house: 11,
    theme: "Friends & Future Plans",
    shortLabel: "11th · Allies",
    spokenArena: "community, allies, networks, and long-range aspirations",
  }),
  12: Object.freeze({
    house: 12,
    theme: "Rest & Quiet Reflection",
    shortLabel: "12th · Solitude",
    spokenArena: "rest, solitude, unseen preparation, and quiet renewal",
  }),
});

export const CONSENSUS_ELEMENTS = Object.freeze({
  Fire: Object.freeze({
    signs: Object.freeze(["Aries", "Leo", "Sagittarius"]),
    indices: Object.freeze([0, 4, 8]),
    trait: "courage, warmth, and direct creative spark",
  }),
  Earth: Object.freeze({
    signs: Object.freeze(["Taurus", "Virgo", "Capricorn"]),
    indices: Object.freeze([1, 5, 9]),
    trait: "patience, practical craft, and lasting results",
  }),
  Air: Object.freeze({
    signs: Object.freeze(["Gemini", "Libra", "Aquarius"]),
    indices: Object.freeze([2, 6, 10]),
    trait: "fresh ideas, conversation, and clear perspective",
  }),
  Water: Object.freeze({
    signs: Object.freeze(["Cancer", "Scorpio", "Pisces"]),
    indices: Object.freeze([3, 7, 11]),
    trait: "gut instinct, memory, and emotional honesty",
  }),
});

export const CONSENSUS_RETROGRADE = Object.freeze({
  mechanics:
    "Retrograde motion is a real optical parallax effect caused by differing orbital speeds around the Sun — no planet ever physically reverses its orbit.",
  innerPlanets: Object.freeze({
    planets: Object.freeze(["Mercury", "Venus"]),
    mechanism:
      "Inferior planets orbit faster inside Earth's track and appear to drift westward against background stars as they lap Earth through inferior conjunction.",
    spokenMeaning:
      "short, vivid review windows for communication, schedules, craft, taste, and close agreements",
    actionCue:
      "double-check details, revisit unfinished threads, and refine existing plans before rushing a brand-new launch",
  }),
  outerPlanets: Object.freeze({
    planets: Object.freeze(["Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]),
    mechanism:
      "Superior planets orbit slower outside Earth's track and trace an apparent backward S-loop as Earth overtakes them on the inside lane around opposition.",
    spokenMeaning:
      "longer multi-month periods of internal consolidation, re-evaluating strategy, foundations, and long-range direction",
    actionCue:
      "pace your ambition, strengthen core structures, and integrate recent growth instead of forcing external speed",
  }),
  stationPhases: Object.freeze({
    preShadow: Object.freeze({
      label: "Pre-Shadow",
      mechanics: "Planet first crosses the zodiac degrees it will later retrace in reverse.",
      cue: "Notice emerging themes and rough edges that will return for editing.",
    }),
    stationRetrograde: Object.freeze({
      label: "Station Retrograde (℞)",
      mechanics: "Apparent ecliptic speed slows to 0°/day before turning westward.",
      cue: "Peak pause point — slow down, observe, and let hidden details surface.",
    }),
    activeRetrograde: Object.freeze({
      label: "Retrograde Loop",
      mechanics: "Apparent westward motion (dλ/dt < 0) tracing the middle of the sky S-loop.",
      cue: "Revise, repair, reconnect, and polish what is already in motion.",
    }),
    stationDirect: Object.freeze({
      label: "Station Direct",
      mechanics: "Apparent westward motion halts (0°/day) before resuming eastward prograde travel.",
      cue: "Clarity locks in — turn insights from the review window into forward steps.",
    }),
    postShadow: Object.freeze({
      label: "Post-Shadow",
      mechanics: "Planet sweeps forward over the retrograde arc one final time.",
      cue: "Close open loops and carry the refined plan into fresh territory.",
    }),
  }),
});

const DIGNITY_TABLE = Object.freeze({
  Sun: { domicile: ["Leo"], exaltation: ["Aries"], detriment: ["Aquarius"], fall: ["Libra"] },
  Moon: { domicile: ["Cancer"], exaltation: ["Taurus"], detriment: ["Capricorn"], fall: ["Scorpio"] },
  Mercury: { domicile: ["Gemini", "Virgo"], exaltation: ["Virgo"], detriment: ["Sagittarius", "Pisces"], fall: ["Pisces"] },
  Venus: { domicile: ["Taurus", "Libra"], exaltation: ["Pisces"], detriment: ["Scorpio", "Aries"], fall: ["Virgo"] },
  Mars: { domicile: ["Aries", "Scorpio"], exaltation: ["Capricorn"], detriment: ["Libra", "Taurus"], fall: ["Cancer"] },
  Jupiter: { domicile: ["Sagittarius", "Pisces"], exaltation: ["Cancer"], detriment: ["Gemini", "Virgo"], fall: ["Capricorn"] },
  Saturn: { domicile: ["Capricorn", "Aquarius"], exaltation: ["Libra"], detriment: ["Cancer", "Leo"], fall: ["Aries"] },
  Uranus: { domicile: ["Aquarius"], exaltation: [], detriment: ["Leo"], fall: [] },
  Neptune: { domicile: ["Pisces"], exaltation: [], detriment: ["Virgo"], fall: [] },
  Pluto: { domicile: ["Scorpio"], exaltation: [], detriment: ["Taurus"], fall: [] },
});

export function getPlanetaryFluency(bodyName, signName) {
  const row = DIGNITY_TABLE[bodyName];
  if (!row || !signName) return null;
  const isDomicile = row.domicile.includes(signName);
  const isExaltation = row.exaltation.includes(signName);
  const isDetriment = row.detriment.includes(signName);
  const isFall = row.fall.includes(signName);
  if (isDomicile && isExaltation) {
    return {
      system: "modern_psychological",
      kind: "Domicile & Exaltation",
      isDomicile: true,
      isExaltation: true,
      label: "Fluent & elevated · at home and exalted",
      note: "expresses directly with both natural ease and heightened clarity",
    };
  }
  if (isDomicile) {
    return {
      system: "modern_psychological",
      kind: "Domicile",
      isDomicile: true,
      label: "Fluent · at home",
      note: "expresses directly with natural ease",
    };
  }
  if (isExaltation) {
    return {
      system: "modern_psychological",
      kind: "Exaltation",
      isExaltation: true,
      label: "Elevated · crisp",
      note: "operates with heightened clarity and focus",
    };
  }
  if (isDetriment && isFall) {
    return {
      system: "modern_psychological",
      kind: "Detriment & Fall",
      isDetriment: true,
      isFall: true,
      label: "Contrasting & nuanced · adaptive craft",
      note: "works across contrasting terrain with deliberate, unhurried craft",
    };
  }
  if (isDetriment) {
    return {
      system: "modern_psychological",
      kind: "Detriment",
      isDetriment: true,
      label: "Contrasting · adaptive",
      note: "works across contrasting terrain through conscious adaptation",
    };
  }
  if (isFall) {
    return {
      system: "modern_psychological",
      kind: "Fall",
      isFall: true,
      label: "Against grain · nuanced",
      note: "earns nuance through deliberate, unhurried craft",
    };
  }
  return {
    system: "modern_psychological",
    kind: "Peregrine",
    label: "Unscripted · flexible",
    note: "improvises freely using surrounding chart context",
  };
}

/**
 * Team 5 Universal Astronomical Directionality Engine:
 * Evaluates Applying (closing toward exact peak) vs Exact (<0.5°) vs Separating (opening away)
 * AND Waxing (0°->180° opening hemicycle) vs Waning (180°->360° closing hemicycle).
 * Uses `toFiniteNumberOrNull` (Law 2) — never coerces missing values to 0.
 */
const SYNODIC_SPEED_RANK = Object.freeze({
  Moon: 10,
  Mercury: 9,
  Venus: 8,
  Sun: 7,
  Mars: 6,
  Jupiter: 5,
  Saturn: 4,
  Uranus: 3,
  Neptune: 2,
  Pluto: 1,
  Ascendant: 0,
  Descendant: 0,
  Midheaven: 0,
  IC: 0,
  "North Node": 0,
  "South Node": 0,
});

export function computeAspectDirectionality({
  lonA,
  lonB,
  nextLonA = null,
  nextLonB = null,
  exactAngleDeg = null,
  bodyAName = "",
  bodyBName = "",
  bothNatal = false,
  fixedB = false,
  dtDays = 1 / 24,
}) {
  const a0 = toFiniteNumberOrNull(lonA);
  const b0 = toFiniteNumberOrNull(lonB);
  const target = toFiniteNumberOrNull(exactAngleDeg);
  if (a0 === null || b0 === null || target === null) return null;

  const delta0 = computeEclipticDeltaDeg(a0, b0);
  if (delta0 === null) return null;
  const orb0 = Math.abs(delta0 - target);

  // Waxing vs Waning cycle phase:
  // - Transit-to-fixed-natal (`fixedB === true`): transiting body A always moves relative to fixed B -> A - B.
  // - Moving-to-moving / natal-to-natal: faster synodic body minus slower body (Team 5 rule).
  let signedPhi;
  if (fixedB && !bothNatal) {
    signedPhi = (((a0 - b0) % 360) + 360) % 360;
  } else {
    const rankA = SYNODIC_SPEED_RANK[bodyAName] ?? 5;
    const rankB = SYNODIC_SPEED_RANK[bodyBName] ?? 5;
    const fastLon = rankA >= rankB ? a0 : b0;
    const slowLon = rankA >= rankB ? b0 : a0;
    signedPhi = (((fastLon - slowLon) % 360) + 360) % 360;
  }
  const cyclePhase = signedPhi < 180 ? "Waxing" : "Waning";
  const cycleCue = signedPhi < 180
    ? "opening phase (building outward momentum)"
    : "closing phase (refining & integrating lessons)";

  const a1 = toFiniteNumberOrNull(nextLonA);
  const b1 = toFiniteNumberOrNull(nextLonB);
  let motionState = "Active";
  let motionArrow = "·";
  let motionCue = "active within orb";

  if (bothNatal) {
    motionState = "Natal Fixed";
    motionArrow = "◆";
    motionCue = "frozen birth geometry (permanent chart signature)";
  } else if (orb0 < 0.5) {
    motionState = "Exact Peak";
    motionArrow = "◆";
    motionCue = "culminating right now (<0.5° precision peak)";
  } else if (a1 !== null && b1 !== null) {
    const delta1 = computeEclipticDeltaDeg(a1, b1);
    if (delta1 !== null) {
      const orb1 = Math.abs(delta1 - target);
      const dOrb = orb1 - orb0;
      const parsedDt = toFiniteNumberOrNull(dtDays);
      const effDtDays = parsedDt !== null && parsedDt > 0 ? parsedDt : (1 / 24);
      const rateDegPerDay = Math.abs(dOrb) / effDtDays;
      if (rateDegPerDay < 0.002) {
        motionState = "Stationary";
        motionArrow = "◇";
        motionCue = "lingering nearly still near station";
      } else if (dOrb < 0) {
        motionState = "Applying";
        motionArrow = "↗";
        motionCue = "tightening toward exact peak (intensity building)";
      } else {
        motionState = "Separating";
        motionArrow = "↘";
        motionCue = "easing off exact peak (integrating & releasing)";
      }
    }
  }

  return {
    orbDeg: orb0,
    motionState,
    motionArrow,
    motionCue,
    cyclePhase,
    cycleCue,
    badge: `${motionArrow} ${motionState} · ${cyclePhase}`,
  };
}

/**
 * Team 10 5-Step "Piece the Puzzle Together" Interactive Decoder.
 * Enforces Gate-0 Domain Separation (Law 3): only astrological targets receive
 * tropical formula assembly; pure astronomical sky pairs get geometry-only summary.
 */
export function buildSkyFormulaBreakdown({
  domain = "astrology",
  bodyAName = "",
  signAName = "",
  isRetrogradeA = false,
  bodyBName = "",
  signBName = "",
  isNatalB = false,
  aspectName = "",
  aspectAngleDeg = null,
  orbDeg = null,
  directionality = null,
  greatCircleDeg = null,
}) {
  if (domain !== "astrology") {
    const sep = toFiniteNumberOrNull(greatCircleDeg);
    return {
      domain: "astronomy",
      steps: [
        { num: "SKY ARC", label: sep !== null ? `${sep.toFixed(1)}° Great-Circle` : "Sky Geometry", detail: "True angular separation across the 3D celestial sphere" },
        { num: "DOMAIN", label: "Pure Astronomy", detail: "Stars & IAU constellations carry zero zodiac aspect — pure sky navigation" },
      ],
      synthesis: sep !== null
        ? `${bodyAName || "Target A"} and ${bodyBName || "Target B"} sit ${sep.toFixed(1)}° apart along the true celestial sphere (pure astronomical geometry, separate from tropical zodiac aspects).`
        : "Pure astronomical sky measurement (separate from tropical astrology).",
    };
  }

  const infoA = CONSENSUS_BODIES[bodyAName] || { drive: bodyAName || "Active planet", verb: "engages" };
  const infoB = CONSENSUS_BODIES[bodyBName] || { drive: bodyBName || "Target point", verb: "anchors" };
  const signA = CONSENSUS_SIGNS[signAName] || null;
  const MINOR_ASPECT_FALLBACK = {
    Quincunx: { angle: 150, headline: "Subtle recalibration", direction: "asks for quiet adjustment between two unrelated sign temperaments" },
    "Semi-Sextile": { angle: 30, headline: "Adjacent nuance", direction: "links neighboring signs through small, incremental awareness" },
    "Semi-Square": { angle: 45, headline: "Minor friction", direction: "sparks a subtle nudge to refine a routine or habit" },
    Quintile: { angle: 72, headline: "Creative spark", direction: "connects two drives through inventive pattern and craft" },
    Sesquiquadrate: { angle: 135, headline: "Restless pivot", direction: "stirs minor pressure to clear an overlooked detail" },
  };
  const normAspectKey = String(aspectName || "").trim().toLowerCase();
  const findAspectCaseInsensitive = (table) => {
    if (!normAspectKey) return null;
    for (const [k, v] of Object.entries(table)) {
      if (k.toLowerCase() === normAspectKey) return v;
    }
    return null;
  };
  const asp = CONSENSUS_ASPECTS[aspectName]
    || MINOR_ASPECT_FALLBACK[aspectName]
    || findAspectCaseInsensitive(CONSENSUS_ASPECTS)
    || findAspectCaseInsensitive(MINOR_ASPECT_FALLBACK)
    || null;
  const fluencyA = getPlanetaryFluency(bodyAName, signAName);
  const orb = toFiniteNumberOrNull(orbDeg);

  const rxNote = isRetrogradeA ? " · Retrograde (inward review)" : "";
  const dirStepLabel = directionality
    ? `${directionality.motionArrow} ${directionality.motionState} · ${directionality.cyclePhase}`
    : (isRetrogradeA ? "℞ Retrograde" : "Direct Motion");
  const dirStepDetail = directionality
    ? `${directionality.motionCue}; ${directionality.cycleCue}${rxNote}`
    : (isRetrogradeA ? "apparent backward S-loop favoring revision and reflection" : "steady forward motion");

  const steps = [
    {
      num: "1 · DRIVE",
      label: `${bodyAName}${isRetrogradeA ? " ℞" : ""}`,
      detail: infoA.drive,
    },
    {
      num: "2 · STYLE",
      label: signA ? `${signAName} (${signA.modality} ${signA.element})` : (signAName || "Ecliptic"),
      detail: signA
        ? `${signA.style}${fluencyA ? ` · ${fluencyA.label}` : ""}`
        : "Seasonal zodiac temperament",
    },
    {
      num: "3 · ANGLE",
      label: asp ? `${asp.angle}° ${aspectName}${orb !== null ? ` (${orb.toFixed(1)}° orb)` : ""}` : "Open Angle",
      detail: asp ? `${asp.headline} — ${asp.direction}` : "Outside major Ptolemaic aspect orb (quiet background separation)",
    },
    {
      num: "4 · DIRECTION",
      label: dirStepLabel,
      detail: dirStepDetail,
    },
    {
      num: "5 · TARGET",
      label: `${isNatalB ? "Natal " : ""}${bodyBName}${signBName ? ` (${signBName})` : ""}`,
      detail: infoB.drive,
    },
  ];

  let synthesis = "";
  if (asp) {
    const dirPhrase = directionality
      ? (directionality.motionState === "Applying"
          ? "building toward exactness"
          : directionality.motionState === "Exact Peak"
            ? "at peak exactness right now"
            : directionality.motionState === "Separating"
              ? "easing off peak and integrating"
              : "holding steady")
      : "actively linking";
    synthesis = `${bodyAName}${isRetrogradeA ? " ℞" : ""} (${infoA.drive.toLowerCase()})${signA ? ` moving with ${signA.style}` : ""} ${asp.direction} with ${isNatalB ? "your natal " : ""}${bodyBName} (${infoB.drive.toLowerCase()}) — ${dirPhrase}${directionality ? ` on the ${directionality.cyclePhase.toLowerCase()} side` : ""}.`;
  } else {
    synthesis = `${bodyAName}${signA ? ` in ${signAName}` : ""} and ${isNatalB ? "Natal " : ""}${bodyBName} are currently outside major aspect orbs — read each planet's drive independently rather than as a tight aspect trigger.`;
  }

  return {
    domain: "astrology",
    steps,
    synthesis,
  };
}
