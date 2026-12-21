/**
 * Map of the Heavens — Transit, Lunation, Station, Ingress & Sky Event Editorial Database
 * =======================================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Strictly obeys `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`:
 *   - Law 1: Prose attaches exclusively to computed ephemeris geometry and real sky events.
 *   - Law 2: All nullable numeric inputs route through `toFiniteNumberOrNull` from
 *            `../ephemeris/compass-engine.js` (zero null-to-zero coercion).
 *   - Law 3: Pure astronomy events (meteor showers, seasonal markers) stay strictly free
 *            of zodiac aspects, houses, and astrological forecasts.
 *   - Law 4: Aspect eligibility stays outside this module inside `compass-engine.js`.
 *
 * Editorial voice: direct, dignified, concrete, original, traceable to geometry.
 * Valid citation IDs are restricted to canonical IDs in `astro-citations.js`.
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

// =============================================================================
// 1. CANONICAL CITATION ALLOWLIST & CONSTANTS
// =============================================================================

const CANONICAL_CITATIONS = Object.freeze(new Set([
  "meeus_aa",
  "jpl_standish",
  "iau_1976_2000",
  "elp_2000_82",
  "imo_meteor_showers",
  "ptolemy_tetrabiblos",
  "dorotheus_carmen",
  "valens_anthologies",
  "lilly_christian_astrology",
  "hand_planets_in_transit",
  "brennan_hellenistic",
  "george_ancient_astrology",
  "greene_psychological",
  "tarnas_cosmos_psyche",
  "rudhyar_lunation",
]));

function keepCanonicalCitations(list) {
  const seen = new Set();
  const out = [];
  for (const id of list) {
    if (CANONICAL_CITATIONS.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

const ORDINALS = Object.freeze({
  1: "1st",
  2: "2nd",
  3: "3rd",
  4: "4th",
  5: "5th",
  6: "6th",
  7: "7th",
  8: "8th",
  9: "9th",
  10: "10th",
  11: "11th",
  12: "12th",
});

// =============================================================================
// 2. LIFE ARENAS & ANTI-CLICHE GUARDRAILS
// =============================================================================

export const LIFE_ARENAS = Object.freeze({
  career: Object.freeze({
    id: "career",
    label: "Work & Resources",
    shortLabel: "Career",
    description: "Livelihood, daily craft, systems, contracts, and public standing (Whole-Sign houses 2, 6, and 10).",
  }),
  relationships: Object.freeze({
    id: "relationships",
    label: "Bonds & Community",
    shortLabel: "Relations",
    description: "Direct dialogue, courtship, one-to-one commitments, and peer networks (Whole-Sign houses 3, 5, 7, and 11).",
  }),
  inner: Object.freeze({
    id: "inner",
    label: "Self & Private Ground",
    shortLabel: "Inner",
    description: "Physical vitality, private roots, shared obligations, conviction, and solitude (Whole-Sign houses 1, 4, 8, 9, and 12).",
  }),
  general: Object.freeze({
    id: "general",
    label: "General Sky & Chart",
    shortLabel: "General",
    description: "Applies by sign and aspect geometry when a birth time or Whole-Sign house placement is unavailable.",
  }),
});

export const CLICHE_BLOCKLIST = Object.freeze([
  /meet\s+(?:someone|somebody)\s+special/i,
  /\bsomebody\s+special\b/i,
  /unexpected\s+money/i,
  /money\s+is\s+(?:coming|flowing)/i,
  /windfall\s+is\s+coming/i,
  /give\s+you\s+a\s+raise/i,
  /good\s+luck\s+awaits/i,
  /luck\s+is\s+on\s+your\s+side/i,
  /tall,?\s+dark\s+stranger/i,
  /\bstarbucks\b/i,
  /\blottery\b|\bjackpot\b/i,
  /\bsoul\s*mates?\b/i,
  /\btwin\s+flames?\b/i,
  /everything\s+happens\s+for\s+a\s+reason/i,
  /the\s+universe\s+wants\s+you\s+to/i,
  /the\s+universe\s+is\s+(?:sending|telling|aligning|guiding)/i,
  /manifest\s+(?:your\s+dreams|abundance|anything)/i,
  /law\s+of\s+attraction/i,
  /\bbuckle\s+up\b/i,
  /(?:cosmic|emotional|wild)\s+roller\s*coaster/i,
  /(?:major\s+)?plot\s+twist/i,
  /stars\s+align\s+for\s+romance/i,
  /(?:the\s+)?stars\s+(?:align|are\s+align(?:ed|ing))/i,
  /destined\s+to\s+meet|\bmeant\s+to\s+be\b/i,
  /blame\s+mercury|mercury\s+retrograde\s+is\s+ruining|wreaking\s+havoc/i,
  /blessings\s+are\s+pouring|miracles\s+are\s+coming|magical\s+energy/i,
  /step\s+into\s+your\s+power|unlock\s+your\s+full\s+potential|level\s+up\s+your\s+life/i,
  /embrace\s+your\s+journey|new\s+chapter\s+awaits/i,
  /big\s+changes\s+are\s+coming|something\s+big\s+is\s+coming/i,
  /this\s+is\s+your\s+sign|don't\s+ignore\s+this\s+sign/i,
]);

export function validateAntiClicheText(text) {
  if (typeof text !== "string" || text.trim() === "") {
    return { passed: true, violations: [] };
  }
  const violations = [];
  for (const pattern of CLICHE_BLOCKLIST) {
    const match = text.match(pattern);
    if (match) {
      violations.push(match[0]);
    }
  }
  return {
    passed: violations.length === 0,
    violations,
  };
}

// =============================================================================
// 3. WHOLE-SIGN HOUSES & LIFE ARENAS
// =============================================================================

const HOUSE_ARENA_DETAILS = Object.freeze({
  1: Object.freeze({
    house: 1,
    arena: "inner",
    domainLabel: "Body, Stance & Vitality",
    focusPhrase: "personal constitution, physical pacing, and how you meet pressure directly",
    citations: Object.freeze(["ptolemy_tetrabiblos", "valens_anthologies", "brennan_hellenistic"]),
  }),
  2: Object.freeze({
    house: 2,
    arena: "career",
    domainLabel: "Income, Assets & Stewardship",
    focusPhrase: "cash flow, tangible reserves, pricing, and what you are willing to fund",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "george_ancient_astrology"]),
  }),
  3: Object.freeze({
    house: 3,
    arena: "relationships",
    domainLabel: "Dialogue, Peers & Daily Exchange",
    focusPhrase: "messages, sibling or neighbor ties, short travel, and routine mental traffic",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "george_ancient_astrology"]),
  }),
  4: Object.freeze({
    house: 4,
    arena: "inner",
    domainLabel: "Home, Lineage & Private Footing",
    focusPhrase: "living quarters, family obligations, property, and the private base beneath public life",
    citations: Object.freeze(["ptolemy_tetrabiblos", "valens_anthologies", "brennan_hellenistic"]),
  }),
  5: Object.freeze({
    house: 5,
    arena: "relationships",
    domainLabel: "Courtship, Creative Risk & Joy",
    focusPhrase: "creative output, romantic appetite, children, and choices made for pleasure rather than duty",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "hand_planets_in_transit"]),
  }),
  6: Object.freeze({
    house: 6,
    arena: "career",
    domainLabel: "Daily Labor, Systems & Maintenance",
    focusPhrase: "workload design, repetitive obligations, physical upkeep, and friction inside daily routines",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "george_ancient_astrology"]),
  }),
  7: Object.freeze({
    house: 7,
    arena: "relationships",
    domainLabel: "Partnership, Contracts & Counterparts",
    focusPhrase: "one-to-one agreements, marriage, business partners, and direct negotiation with equals",
    citations: Object.freeze(["ptolemy_tetrabiblos", "valens_anthologies", "brennan_hellenistic"]),
  }),
  8: Object.freeze({
    house: 8,
    arena: "inner",
    domainLabel: "Shared Debt, Vulnerability & Inheritance",
    focusPhrase: "entangled finances, unspoken obligations, loss, taxes, and candid emotional reckoning",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "greene_psychological"]),
  }),
  9: Object.freeze({
    house: 9,
    arena: "inner",
    domainLabel: "Study, Conviction & Distance",
    focusPhrase: "long-range travel, publishing, formal study, legal frameworks, and testing held beliefs",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "george_ancient_astrology"]),
  }),
  10: Object.freeze({
    house: 10,
    arena: "career",
    domainLabel: "Vocation, Standing & Visible Output",
    focusPhrase: "public accountability, career direction, leadership decisions, and the record of completed work",
    citations: Object.freeze(["ptolemy_tetrabiblos", "valens_anthologies", "brennan_hellenistic"]),
  }),
  11: Object.freeze({
    house: 11,
    arena: "relationships",
    domainLabel: "Alliances, Networks & Civic Goals",
    focusPhrase: "collaborators, patronage, friendships, group commitments, and longer-range collective aims",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "george_ancient_astrology"]),
  }),
  12: Object.freeze({
    house: 12,
    arena: "inner",
    domainLabel: "Solitude, Fatigue & Unseen Work",
    focusPhrase: "quiet recovery, backstage preparation, self-undoing habits, and patterns best handled away from noise",
    citations: Object.freeze(["valens_anthologies", "brennan_hellenistic", "george_ancient_astrology"]),
  }),
});

function normalizeWholeSignHouse(houseNum) {
  const n = toFiniteNumberOrNull(houseNum);
  if (n === null || !Number.isInteger(n) || n < 1 || n > 12) return null;
  return n;
}

export function arenaForHouse(houseNum) {
  const h = normalizeWholeSignHouse(houseNum);
  if (h === null) return null;
  return HOUSE_ARENA_DETAILS[h].arena;
}

export function getHouseArenaDetail(houseNum) {
  const h = normalizeWholeSignHouse(houseNum);
  if (h === null) return null;
  const row = HOUSE_ARENA_DETAILS[h];
  const arenaObj = LIFE_ARENAS[row.arena];
  return {
    house: row.house,
    arena: row.arena,
    arenaLabel: arenaObj.label,
    domainLabel: row.domainLabel,
    focusPhrase: row.focusPhrase,
    citations: keepCanonicalCitations(row.citations),
  };
}

// =============================================================================
// 4. SIGN TONES, BODY PROFILES, ASPECT MECHANICS, DIGNITIES & SECT
// =============================================================================

const SIGN_TONES = Object.freeze({
  Aries: "blunt, front-footed, and quick to initiate",
  Taurus: "deliberate, tactile, and anchored in material fact",
  Gemini: "restless, comparative, and alert to verbal detail",
  Cancer: "protective, memory-driven, and attuned to mood",
  Leo: "visible, proud, and committed to full-hearted effort",
  Virgo: "exacting, diagnostic, and impatient with sloppy work",
  Libra: "measured, symmetrical, and focused on fair terms",
  Scorpio: "unsentimental, concentrated, and alert to leverage",
  Sagittarius: "candid, wide-ranging, and impatient with narrow rules",
  Capricorn: "austere, structural, and tied to measurable outcomes",
  Aquarius: "cool-headed, contrarian, and oriented toward systems",
  Pisces: "permeable, associative, and wary of rigid lines",
});

const SIGN_TONE_ALT = Object.freeze({
  Aries: "direct, unhedged, and short on patience",
  Taurus: "patient, practical, and reluctant to rush",
  Gemini: "curious, agile, and conversational",
  Cancer: "tenacious, sheltering, and quick to notice shifts",
  Leo: "bold, expressive, and intent on standing out",
  Virgo: "methodical, observant, and geared toward editing",
  Libra: "diplomatic, balanced, and weighing trade-offs",
  Scorpio: "private, probing, and unwilling to skim the surface",
  Sagittarius: "outspoken, exploratory, and skeptical of small pens",
  Capricorn: "disciplined, pragmatic, and built for endurance",
  Aquarius: "detached, inventive, and principled",
  Pisces: "fluid, reflective, and porous to atmosphere",
});

function deterministicHash(seedKey = "") {
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function pickSignTone(signName, seedKey = "") {
  if (!signName || !SIGN_TONES[signName]) return null;
  return (deterministicHash(seedKey) & 1) === 0 ? SIGN_TONES[signName] : SIGN_TONE_ALT[signName];
}

function normalizeSignName(signName) {
  if (typeof signName !== "string") return null;
  const trimmed = signName.trim();
  if (SIGN_TONES[trimmed]) return trimmed;
  const lower = trimmed.toLowerCase();
  for (const key of Object.keys(SIGN_TONES)) {
    if (key.toLowerCase() === lower) return key;
  }
  return null;
}

const SIGN_ELEMENTS = Object.freeze({
  Aries: "Fire",
  Taurus: "Earth",
  Gemini: "Air",
  Cancer: "Water",
  Leo: "Fire",
  Virgo: "Earth",
  Libra: "Air",
  Scorpio: "Water",
  Sagittarius: "Fire",
  Capricorn: "Earth",
  Aquarius: "Air",
  Pisces: "Water",
});

const BODY_PROFILES = Object.freeze({
  Sun: Object.freeze({
    faculty: "conscious aim and stamina",
    archetype: "conscious purpose",
    dailyPace: "roughly 1° per day across a 365.2422-day tropical year",
    mundaneDomain: "public leadership, central policy, and collective focus",
    retrogradeCapable: false,
    traditional: true,
    sectTeam: "diurnal",
  }),
  Moon: Object.freeze({
    faculty: "bodily habit, appetite, and immediate mood",
    archetype: "emotional instinct",
    dailyPace: "roughly 13.2° per day across a 27.3-day sidereal orbit",
    mundaneDomain: "public sentiment, supply rhythms, and domestic security",
    retrogradeCapable: false,
    traditional: true,
    sectTeam: "nocturnal",
  }),
  Mercury: Object.freeze({
    faculty: "language, logistics, and pattern recognition",
    archetype: "analytic mind",
    dailyPace: "variable speed around an 88-day orbit, with three retrograde loops per year",
    mundaneDomain: "trade, transit, journalism, contracts, and data exchange",
    retrogradeCapable: true,
    traditional: true,
    sectTeam: "variable",
  }),
  Venus: Object.freeze({
    faculty: "taste, reciprocity, and negotiated value",
    archetype: "relational taste",
    dailyPace: "up to 1.2° per day on a 225-day orbit, retrograding roughly every 19 months",
    mundaneDomain: "diplomacy, commerce, pricing, arts, and social cohesion",
    retrogradeCapable: true,
    traditional: true,
    sectTeam: "nocturnal",
  }),
  Mars: Object.freeze({
    faculty: "friction tolerance, assertion, and cut-through force",
    archetype: "assertive drive",
    dailyPace: "roughly 0.5° per day on a 687-day orbit, retrograding roughly every 26 months",
    mundaneDomain: "dispute, defense, engineering effort, heat, and industrial push",
    retrogradeCapable: true,
    traditional: true,
    sectTeam: "nocturnal",
  }),
  Jupiter: Object.freeze({
    faculty: "scale, doctrine, generosity, and risk tolerance",
    archetype: "expansive outlook",
    dailyPace: "about one sign per year on an 11.86-year orbit",
    mundaneDomain: "law, finance, education, trade expansion, and public confidence",
    retrogradeCapable: true,
    traditional: true,
    sectTeam: "diurnal",
  }),
  Saturn: Object.freeze({
    faculty: "limits, maintenance, endurance, and hard accounting",
    archetype: "disciplined structure",
    dailyPace: "roughly 2.5 years per sign on a 29.46-year orbit",
    mundaneDomain: "institutions, scarcity, regulatory pressure, infrastructure, and aging systems",
    retrogradeCapable: true,
    traditional: true,
    sectTeam: "diurnal",
  }),
  Uranus: Object.freeze({
    faculty: "disruption of stale defaults and sudden autonomy",
    archetype: "independent insight",
    dailyPace: "roughly 7 years per sign on an 84-year orbit",
    mundaneDomain: "technical shock, labor shifts, deregulation, and sudden realignment",
    retrogradeCapable: true,
    traditional: false,
    sectTeam: "none",
  }),
  Neptune: Object.freeze({
    faculty: "idealization, porous borders, and symbolic drift",
    archetype: "imaginative sensitivity",
    dailyPace: "roughly 14 years per sign on a 164.8-year orbit",
    mundaneDomain: "shared myth, media saturation, ambiguity, medicine, and idealism",
    retrogradeCapable: true,
    traditional: false,
    sectTeam: "none",
  }),
  Pluto: Object.freeze({
    faculty: "compulsive depth, power audits, and irreversible shedding",
    archetype: "deep renewal",
    dailyPace: "12 to 30 years per sign along its eccentric 248-year orbit",
    mundaneDomain: "concentrated power, systemic overhaul, debt restructuring, and taboo truths",
    retrogradeCapable: true,
    traditional: false,
    sectTeam: "none",
  }),
  Ascendant: Object.freeze({
    faculty: "physical presence, first reflex, and bodily boundary",
    archetype: "rising horizon",
    dailyPace: "diurnal point rotating 360° per 24 hours",
    mundaneDomain: "visible posture and opening conditions",
    retrogradeCapable: false,
    traditional: true,
    sectTeam: "none",
  }),
  Midheaven: Object.freeze({
    faculty: "public reputation, vocation, and visible accountability",
    archetype: "career meridian",
    dailyPace: "diurnal meridian rotating 360° per 24 hours",
    mundaneDomain: "executive standing and public mandate",
    retrogradeCapable: false,
    traditional: true,
    sectTeam: "none",
  }),
  Descendant: Object.freeze({
    faculty: "one-to-one reciprocity, partner selection, and open friction",
    archetype: "partnership horizon",
    dailyPace: "diurnal point opposite the Ascendant",
    mundaneDomain: "treaties, partnerships, and direct counterparts",
    retrogradeCapable: false,
    traditional: true,
    sectTeam: "none",
  }),
  IC: Object.freeze({
    faculty: "domestic roots, private history, and emotional bedrock",
    archetype: "private foundation",
    dailyPace: "diurnal meridian opposite the Midheaven",
    mundaneDomain: "housing, land, ancestry, and foundational security",
    retrogradeCapable: false,
    traditional: true,
    sectTeam: "none",
  }),
  "North Node": Object.freeze({
    faculty: "unpracticed appetite and outward pull into new territory",
    archetype: "growth direction",
    dailyPace: "retrogrades along the ecliptic on an 18.6-year cycle",
    mundaneDomain: "amplification, influx, and collective appetite",
    retrogradeCapable: true,
    traditional: true,
    sectTeam: "none",
  }),
  "South Node": Object.freeze({
    faculty: "overused reflexes, inherited skill, and deliberate subtraction",
    archetype: "inherited habit",
    dailyPace: "retrogrades along the ecliptic on an 18.6-year cycle",
    mundaneDomain: "release, contraction, and shedding surplus",
    retrogradeCapable: true,
    traditional: true,
    sectTeam: "none",
  }),
});

const MAJOR_ASPECTS = Object.freeze({
  Conjunction: Object.freeze({
    angle: 0,
    family: "conj",
    nature: "merges two cycles at the same degree, concentrating them without buffer or distance",
    natureVariants: Object.freeze([
      "merges two cycles at the same degree, concentrating them without buffer or distance",
      "fuses both placements into a single focal degree with zero buffer between them",
      "stacks both planetary agendas onto one shared point, intensifying whatever they govern",
    ]),
    waxingNote: "As a new synodic alignment, it seeds a single joint pattern whose consequences clarify later.",
    waningNote: "As a concluding union, it collapses an older cycle into one concentrated reset.",
    traditionalRule: "In Hellenistic and Ptolemaic practice, co-presence in the same sign and tight degree joins both planetary testimonies into one combined condition.",
  }),
  Sextile: Object.freeze({
    angle: 60,
    family: "flow",
    nature: "links compatible elements in cooperative proportion, creating a workable opening that still requires active engagement",
    natureVariants: Object.freeze([
      "links compatible elements in cooperative proportion, creating a workable opening that still requires active engagement",
      "bridges complementary signs with light friction, rewarding deliberate follow-through over passivity",
      "opens a practical side channel between compatible elements when you act on the opening",
    ]),
    waxingNote: "On the waxing side of the cycle, fresh contacts and early drafts gather traction quickly.",
    waningNote: "On the waning side of the cycle, established relationships and prior lessons yield practical cooperation.",
    traditionalRule: "Classical doctrine counts the sextile among the witnessing aspects of Venus's nature: cooperative in sign polarity, moderate in force, and responsive to deliberate follow-through.",
  }),
  Square: Object.freeze({
    angle: 90,
    family: "tense",
    nature: "locks two signs of the same modality into quadrature, forcing a concrete decision between competing aims",
    natureVariants: Object.freeze([
      "locks two signs of the same modality into quadrature, forcing a concrete decision between competing aims",
      "creates crisp right-angle friction between equal-modality signs, demanding a tangible choice",
      "tests competing priorities at 90° quadrature until one concrete adjustment resolves the bottleneck",
    ]),
    waxingNote: "The waxing square mirrors a first-quarter crisis of action: initial momentum meets structural resistance and demands commitment.",
    waningNote: "The waning square mirrors a last-quarter crisis of revision: outdated assumptions must be dismantled before a new cycle begins.",
    traditionalRule: "Classical astrology classifies the square with Mars's brisk tension: high friction, unmistakable timing, and productive once converted into a bounded task.",
  }),
  Trine: Object.freeze({
    angle: 120,
    family: "flow",
    nature: "connects identical elements across the triad, lowering friction and letting existing habits compound cleanly",
    natureVariants: Object.freeze([
      "connects identical elements across the triad, lowering friction and letting existing habits compound cleanly",
      "links two placements of the same element so effort travels smoothly with minimal resistance",
      "reinforces shared elemental instincts across 120°, making steady momentum easier to sustain",
    ]),
    waxingNote: "In the waxing trine, building momentum consolidates easily into skill or visible coherence.",
    waningNote: "In the waning trine, accumulated experience circulates with minimal resistance before the next turn of the cycle.",
    traditionalRule: "Ptolemy pairs the trine with Jupiter's ease: bodies in the same elemental triplicity share assumptions and reinforce one another smoothly, sometimes tempting complacency.",
  }),
  Opposition: Object.freeze({
    angle: 180,
    family: "tense",
    nature: "places two principles across polar signs, exposing imbalance through external feedback or contrast",
    natureVariants: Object.freeze([
      "places two principles across polar signs, exposing imbalance through external feedback or contrast",
      "pulls both ends of a zodiacal axis into direct view so trade-offs cannot stay hidden",
      "sets opposing signs face-to-face across 180°, sharpening contrast through counterparts or circumstances",
    ]),
    waxingNote: "Approaching peak polarity, hidden assumptions surface where another person or circumstance holds the mirror.",
    waningNote: "Crossing past full polarity, clarity arrives around what must be balanced rather than pushed to one extreme.",
    traditionalRule: "The opposition carries Saturn's sober polarity in traditional geometry: maximum separation creates visibility across the whole axis, rewarding poise over absolutism.",
  }),
});

const MINOR_ASPECTS = Object.freeze({
  "Semi-Sextile": Object.freeze({
    angle: 30,
    family: "flow",
    nature: "joins adjacent signs with nothing in common by element or modality, creating quiet side-by-side awkwardness that responds to small tactical adjustments",
    traditionalRule: "Classical authors called 30° separation aversion because the signs cannot witness each other by Ptolemy's geometry; modern practice reads it as subtle friction at tight orb.",
  }),
  "Semi-Square": Object.freeze({
    angle: 45,
    family: "tense",
    nature: "adds a sharp eighth-harmonic irritation, nudging small corrections before minor drift hardens into a full square",
    traditionalRule: "Derived from Kepler's division of the circle into eighths rather than Ptolemaic sightlines, the 45° aspect registers most reliably inside a tight 2° to 2.5° orb.",
  }),
  Quintile: Object.freeze({
    angle: 72,
    family: "flow",
    nature: "forms a fifth-harmonic link suited to craft, lateral problem-solving, and deliberate stylistic invention",
    traditionalRule: "Kepler introduced the 72° quintile as a geometric resonance associated with structured creativity and disciplined technique rather than passive luck.",
  }),
  Sesquiquadrate: Object.freeze({
    angle: 135,
    family: "tense",
    nature: "creates a nagging eighth-harmonic strain that keeps a simmering issue visible until procedures are revised",
    traditionalRule: "Part of the hard eighth-harmonic family alongside the semi-square and square, read tightly under 2.5° as an insistent prompt to recalibrate.",
  }),
  Quincunx: Object.freeze({
    angle: 150,
    family: "tense",
    nature: "pairs signs sharing neither element nor modality, forcing sustained recalibration between two agendas that refuse to merge cleanly",
    traditionalRule: "In Hellenistic whole-sign theory, 150° is aversion: the planets share no classical aspect line, which explains why modern practitioners treat it as ongoing adjustment.",
  }),
});

const DIGNITY_MODIFIERS = Object.freeze({
  Domicile: Object.freeze({
    note: "In domicile, the planet governs its own sign and supplies its own tools, acting with direct authority rather than relying on borrowed terms.",
    citations: Object.freeze(["ptolemy_tetrabiblos", "lilly_christian_astrology", "george_ancient_astrology"]),
  }),
  Exaltation: Object.freeze({
    note: "In exaltation, the planet acts like an honored guest with heightened reach and crisp visibility, though staying proportionate prevents overextension.",
    citations: Object.freeze(["ptolemy_tetrabiblos", "lilly_christian_astrology", "george_ancient_astrology"]),
  }),
  Detriment: Object.freeze({
    note: "In detriment, the planet works opposite its native sign and must translate unfamiliar norms deliberately rather than running on reflex.",
    citations: Object.freeze(["ptolemy_tetrabiblos", "lilly_christian_astrology", "george_ancient_astrology"]),
  }),
  Fall: Object.freeze({
    note: "In fall, the planet operates with reduced default leverage against the grain of the sign, where patience and modest expectations outperform blunt force.",
    citations: Object.freeze(["ptolemy_tetrabiblos", "lilly_christian_astrology", "george_ancient_astrology"]),
  }),
  Peregrine: Object.freeze({
    note: "As a peregrine visitor without domicile or exaltation here, the planet takes its cues from the sign's ruler and surrounding aspect context.",
    citations: Object.freeze(["lilly_christian_astrology", "george_ancient_astrology", "brennan_hellenistic"]),
  }),
});

const SECT_MODIFIERS = Object.freeze({
  in_sect: Object.freeze({
    note: "It sits in sect with the natal lighting, keeping its temperament more coherent and easier to regulate under pressure.",
    citations: Object.freeze(["dorotheus_carmen", "valens_anthologies", "brennan_hellenistic"]),
  }),
  out_of_sect: Object.freeze({
    note: "It sits contrary to the natal sect, which sharpens its edges and asks for steadier pacing when its themes flare.",
    citations: Object.freeze(["dorotheus_carmen", "valens_anthologies", "brennan_hellenistic"]),
  }),
  neutral: Object.freeze({
    note: "Classical sect assignment does not classify this body firmly here, so judge its tone by sign condition, motion, and orb.",
    citations: Object.freeze(["brennan_hellenistic"]),
  }),
});

function motionClause(motionState, orbVal) {
  const m = typeof motionState === "string" ? motionState.trim().toLowerCase() : "";
  const orbText = orbVal !== null ? ` (${orbVal.toFixed(1)}° orb)` : "";
  if (m.includes("upcoming")) {
    return "This contact builds toward an exact peak within the selected horizon, gathering focus as the geometry closes.";
  }
  if (m.includes("exact")) {
    return `The geometry is at its exact peak${orbText}, concentrating signal clarity right now rather than deferring it.`;
  }
  if (m.includes("stationary")) {
    return `Because apparent motion has nearly stalled near a station${orbText}, this contact lingers longer than an ordinary pass and bears repeated scrutiny.`;
  }
  if (m.includes("applying")) {
    if (orbVal !== null && orbVal < 0.05) {
      return "The aspect is applying toward exactness, so relevant pressure or opportunity is still gathering weight.";
    }
    return `The aspect is applying${orbText}, tightening toward exactness so relevant pressure or opportunity is still gathering weight.`;
  }
  if (m.includes("separating")) {
    return `The aspect is separating${orbText}, easing off its exact degree so the emphasis shifts from onset to aftermath and integration.`;
  }
  if (m.includes("natal")) {
    return `This represents a fixed natal geometry${orbText} rather than a fleeting pass.`;
  }
  return orbVal !== null
    ? `Measured within a ${orbVal.toFixed(1)}° ecliptic orb, this contact remains clearly active.`
    : "This contact sits within active ecliptic orb.";
}

function horizonTag(horizon) {
  const h = typeof horizon === "string" ? horizon.trim().toLowerCase() : "";
  if (h === "now" || h === "current" || h === "live") return "Right now";
  if (h === "tonight") return "Tonight";
  if (h === "24h" || h === "day" || h === "1d") return "Over the next 24 hours";
  if (h === "today") return "Over today's window";
  if (h === "week" || h === "7d") return "During this week's window";
  if (h === "month" || h === "30d") return "Across this month's span";
  if (h === "year" || h === "season" || h === "90d") return "Over this multi-month stretch";
  return "";
}

// =============================================================================
// 5. BESPOKE PAIR DYNAMICS DICTIONARY (122 HIGH-VALUE PAIRS)
//    Covers ALL (Sun..Saturn) x (Sun..Saturn, Ascendant, Midheaven) = 63 pairs
//    + ALL (Uranus..Pluto) x (Sun..Mars, Asc, MC, Dsc, IC, Saturn) = 30 pairs
//    + 29 additional high-impact angle, node & outer-social pairs = 122 total.
// =============================================================================

function pairEntry(label, dynamic, conjEdge, flowEdge, tenseEdge, focus, prompt) {
  return Object.freeze({ label, dynamic, conjEdge, flowEdge, tenseEdge, focus, prompt });
}

export const PAIR_DYNAMICS = Object.freeze({
  // --- Transiting SUN (x 11) ---
  "Sun->Sun": pairEntry(
    "Solar Audit",
    "Current daylight focus engages natal vitality and conscious identity",
    "marks an annual reset where pride, health, and the coming year's primary commitment deserve unhurried ranking",
    "reinforces existing aims with steadier confidence and clean public follow-through",
    "exposes the gap between stated ambition and what actually sustains your stamina",
    "Prune one secondary commitment so your core agenda gets honest daylight.",
    "Which obligation currently reflects who you were last year rather than who you are building now?",
  ),
  "Sun->Moon": pairEntry(
    "Will & Habit",
    "Conscious intent engages natal emotional rhythm and daily bodily needs",
    "draws feeling and intent onto the same track, heightening sensitivity to domestic and rest cues",
    "aligns mood with daytime output so routine chores feel less draining",
    "pits what you want to prove against what your body and nervous system need to stay steady",
    "Adjust sleep, meals, and social pacing before escalating external demands.",
    "Where is a practical schedule ignoring a quiet emotional signal?",
  ),
  "Sun->Mercury": pairEntry(
    "Lit Argument",
    "Solar attention illuminates natal speech, reasoning, and correspondence",
    "puts ideas under bright scrutiny, favoring crisp drafts, concise pitches, and honest review",
    "sharpens articulation so stalled notes or pending conversations move cleanly",
    "raises the stakes around impatience, overstating a case, or speaking before checking facts",
    "Verify numbers and write down the core premise in three plain sentences before presenting it.",
    "Are you explaining to clarify the issue or to defend an early assumption?",
  ),
  "Sun->Venus": pairEntry(
    "Clarified Value",
    "Conscious priority meets natal affection, taste, and standards of fairness",
    "spotlights what feels genuinely worth keeping across spending, aesthetics, and close ties",
    "supports unforced warmth, cleaner negotiations, and small acts of repair",
    "surfaces quiet discrepancies between outward politeness and real reciprocity",
    "Review one financial or relational agreement for balanced effort.",
    "What are you treating as harmony that is actually avoidance?",
  ),
  "Sun->Mars": pairEntry(
    "Tested Heat",
    "Solar willpower engages natal assertion, boundaries, and physical drive",
    "ignites brisk initiative and sharpens competitive nerve, useful on tangible work",
    "channels decisive energy smoothly into tasks requiring courage and follow-through",
    "turns impatience into territorial friction if effort lacks a clear outlet",
    "Direct excess heat toward a bounded physical or logistical bottleneck.",
    "Is the push in front of you protecting a real standard or answering a bruise to pride?",
  ),
  "Sun->Jupiter": pairEntry(
    "Measured Reach",
    "Daylight clarity meets natal scope, optimism, and belief systems",
    "enlarges appetite for opportunity, publishing, travel, or mentoring commitments",
    "widens perspective without inflating risk, aiding generous plans with durable backing",
    "tempts overpromising, generous assumptions, or skipping unglamorous maintenance",
    "Pair any bold commitment with a concrete deadline and a sober downside check.",
    "Where does confidence stop being grounded judgment and turn into wishful math?",
  ),
  "Sun->Saturn": pairEntry(
    "Weight Check",
    "Conscious vitality answers natal limits, duty, and endurance",
    "tests stamina and rewards stripping vanity out of a serious obligation",
    "stabilizes routine effort so methodical progress earns durable credit",
    "highlights bottlenecks, fatigue, or criticism that expose weak structural joins",
    "Meet one overdue administrative or structural duty directly without dramatizing it.",
    "Which limit is actually preserving your credibility right now?",
  ),
  "Sun->Ascendant": pairEntry(
    "Visible Stance",
    "Solar focus engages the natal eastern horizon and physical presence",
    "draws direct attention to posture, appearance, health, and the terms you set on arrival",
    "supports composed self-presentation and clear first impressions",
    "exposes tension between how others read you and what you intend to project",
    "Simplify your opening message so actions match how you present yourself.",
    "What part of your outward demeanor feels rehearsed rather than natural?",
  ),
  "Sun->Midheaven": pairEntry(
    "Public Bearing",
    "Daylight scrutiny illuminates natal vocation, reputation, and visible legacy",
    "brings completed work and leadership stance into plain public view",
    "helps senior peers or clients recognize competence without theatrical effort",
    "pits professional accountability against private bandwidth or domestic pull",
    "Document a measurable milestone rather than relying on verbal goodwill.",
    "Would you stand behind today's public position five years from now?",
  ),
  "Sun->Descendant": pairEntry(
    "Direct Counterpart",
    "Conscious intent engages the natal western horizon of equals and agreements",
    "puts a partner, client, or rival directly at center stage for candid reckoning",
    "favors balanced negotiation where both sides keep clear agency",
    "magnifies ego contests when neither side concedes space to listen",
    "State your terms plainly and invite an explicit counter-proposal.",
    "Where are you reacting to a mirror rather than responding to the actual person?",
  ),
  "Sun->IC": pairEntry(
    "Private Ledger",
    "Solar focus turns downward toward natal home, lineage, and inner bedrock",
    "spotlights household logistics, family expectations, and restorative quiet",
    "steadies domestic repairs and candid conversations with relatives",
    "sets public ambition directly against the upkeep of your private foundation",
    "Tend to one practical home or family item you have been deferring.",
    "Does your external pace still leave enough quiet to think clearly?",
  ),

  // --- Transiting MOON (x 11) ---
  "Moon->Sun": pairEntry(
    "Passing Mood & Aim",
    "Daily emotional tide touches natal vitality and core intention",
    "synchronizes instinct and resolve for roughly a day, raising emotional candor",
    "smooths everyday cooperation between what you feel and what needs doing",
    "stirs brief restlessness when minor moods derail steady plans",
    "Handle one meaningful personal priority while feelings and clarity agree.",
    "Is today's reaction about the task itself or simple fatigue?",
  ),
  "Moon->Moon": pairEntry(
    "Emotional Baseline",
    "Transiting lunar mood activates your natal Moon's emotional baseline and comfort habits",
    "restarts a 27-day emotional baseline around rest, food, belonging, and familiar shelter",
    "supports easy domestic maintenance and intuitive reading of close company",
    "brings passing edginess around habits that no longer soothe as reliably",
    "Notice which evening routine actually restores focus rather than numbing it.",
    "What familiar comfort quietly drains you the morning after?",
  ),
  "Moon->Mercury": pairEntry(
    "Felt Speech",
    "Quick lunar mood engages natal reasoning and conversational tone",
    "sharpens recall and pulls unspoken thoughts quickly into dialogue",
    "helps translate subtle feelings into plain, manageable notes",
    "clouds objectivity when rushing texts, decisions, or defensive replies",
    "Draft sensitive replies privately and wait an hour before sending.",
    "Are you arguing facts when the real friction is tone?",
  ),
  "Moon->Venus": pairEntry(
    "Appetite & Ease",
    "Passing lunar sensitivity meets natal affection, aesthetics, and ease",
    "heightens warmth, tactile comfort, and desire for agreeable company",
    "favors hospitality, creative sketching, and gentle reconciliation",
    "encourages small impulse comforts or glossing over minor resentments",
    "Spend modestly on genuine quality rather than quick distraction.",
    "Are you offering kindness to connect or to dodge an awkward ask?",
  ),
  "Moon->Mars": pairEntry(
    "Brisk Pulse",
    "Emotional immediacy meets natal assertion and physical temper",
    "quickens reflex, impatience, and frank speech over a short few-hour band",
    "turns gut momentum cleanly into vigorous chores, exercise, or blunt editing",
    "triggers snappy reactions over petty delays or perceived slights",
    "Burn off agitation physically before reopening an unresolved disagreement.",
    "What small irritation is carrying leftover heat from earlier this week?",
  ),
  "Moon->Jupiter": pairEntry(
    "Buoyant Appetite",
    "Daily emotional tide engages natal generosity and wider expectations",
    "lifts morale and widens appetite for comfort, candor, and good company",
    "supports big-picture planning without excessive worry",
    "nudges overindulgence, overspending, or promising more bandwidth than tomorrow holds",
    "Keep enthusiastic yeses provisional until you check the calendar tomorrow.",
    "What feels abundant today simply because you want relief from routine?",
  ),
  "Moon->Saturn": pairEntry(
    "Sober Tide",
    "Brief lunar warmth encounters natal restraint, duty, and dry realism",
    "lowers emotional buoyancy and brings household or caretaking duties into crisp view",
    "helps clear quiet maintenance work with minimal fuss",
    "feels temporarily austere or lonely if you mistake caution for rejection",
    "Keep demands realistic, prioritize early rest, and avoid harsh self-verdicts.",
    "Which concern looks grim tonight only because stamina is low?",
  ),
  "Moon->Ascendant": pairEntry(
    "Open Weather",
    "Passing mood engages the natal eastern horizon and immediate demeanor",
    "makes feelings plainly legible on your face and changes energy around first contact",
    "helps read social tone accurately without overthinking",
    "heightens self-consciousness when private mood clashes with public duties",
    "Keep transitions unhurried before walking into crowded rooms.",
    "How quickly does someone else's tension become your own posture?",
  ),
  "Moon->Midheaven": pairEntry(
    "Exposed Feeling",
    "Lunar sensitivity engages natal public standing and career visibility",
    "briefly turns public or managerial eyes toward how you carry responsibility",
    "adds human warmth and approachable judgment to visible leadership",
    "highlights friction between caring for home life and meeting external scrutiny",
    "Protect a clear boundary between work output and emotional validation.",
    "Whose approval are you quietly auditing through today's workload?",
  ),
  "Moon->Descendant": pairEntry(
    "Shared Weather",
    "Daily emotional tide engages the natal western horizon of close ties",
    "amplifies receptivity to a partner's or colleague's mood and needs",
    "supports candid check-ins and practical domestic teamwork",
    "blurs responsibility if you try to fix another person's passing frustration",
    "Listen accurately without absorbing ownership of someone else's weather.",
    "Did you ask what they need, or assume you already knew?",
  ),
  "Moon->IC": pairEntry(
    "Roots & Shelter",
    "Passing mood engages the natal lower meridian of sanctuary and memory",
    "turns attention inward toward household rhythm, family echoes, and quiet repair",
    "favors cooking, tidying, archival work, or restorative solitude",
    "surfaces old domestic sensitivities under ordinary noise",
    "Restore one physical corner of your living space to calm order.",
    "What part of your environment currently unsettles you without asking?",
  ),

  // --- Transiting MERCURY (x 9) ---
  "Mercury->Sun": pairEntry(
    "Articulate Core",
    "Active analysis engages natal identity and conscious direction",
    "puts planning, writing, and crisp self-definition squarely in focus",
    "makes complex choices easier to explain without unnecessary padding",
    "scatters focus if debate eclipses practical decision-making",
    "Put your primary goal on paper in plain declarative terms.",
    "Does your current talk track match where your calendar actually goes?",
  ),
  "Mercury->Moon": pairEntry(
    "Named Feeling",
    "Analytic pace engages natal emotional instinct and habit",
    "encourages naming private reactions clearly rather than letting mood linger unspoken",
    "helps align logistics, household planning, and sensitive check-ins",
    "creates chatter between over-rationalizing and reacting defensively",
    "Separate verifiable facts from assumptions before responding to family or close friends.",
    "What feeling are you trying to argue away instead of simply registering?",
  ),
  "Mercury->Mercury": pairEntry(
    "Mental Checksum",
    "Current thought cadence activates natal wiring and communication style",
    "resets information flow, favoring backups, audits, schedules, and clean prose",
    "speeds comprehension, editing, and learning with minimal mental drag",
    "amplifies mental static, pedantry, or talking past people on familiar loops",
    "Trim redundant meetings and check fine print across pending agreements.",
    "Which recurring argument survives only because both sides use different definitions?",
  ),
  "Mercury->Venus": pairEntry(
    "Negotiated Tone",
    "Crisp speech meets natal grace, aesthetic taste, and relational pricing",
    "favors tasteful phrasing, candid pricing discussions, and thoughtful messages",
    "supports diplomacy, design critique, and warm collaborative edits",
    "tempts diplomatic vagueness when firm terms are actually needed",
    "State expectations politely and specifically rather than hinting.",
    "Where has pleasant phrasing obscured the real deal on the table?",
  ),
  "Mercury->Mars": pairEntry(
    "Sharp Edge",
    "Verbal speed encounters natal assertion and combativeness",
    "accelerates candor, debate, and rapid troubleshooting under pressure",
    "helps cut through hedged language and execute decisive edits",
    "turns quick remarks brittle or needlessly adversarial if sent hot",
    "Edit out rhetorical barbs and keep technical critiques aimed at the work.",
    "Will winning this exchange solve the problem or just harden the stalemate?",
  ),
  "Mercury->Jupiter": pairEntry(
    "Broad Synthesis",
    "Detailed thought meets natal scope, strategy, and big-picture optimism",
    "widens planning horizons across publishing, teaching, travel, or strategic proposals",
    "connects disparate facts into usable frameworks without losing rigor",
    "encourages sweeping generalizations, inflated projections, or missed footnotes",
    "Fact-check every headline assumption with one mundane piece of source data.",
    "Which exciting theory lacks a concrete test case?",
  ),
  "Mercury->Saturn": pairEntry(
    "Edited Reality",
    "Quick cognition answers natal scrutiny, rigor, and structural limits",
    "favors serious study, contract review, budgeting, and pruning weak claims",
    "locks loose ideas into repeatable checklists and durable systems",
    "feels terse, doubtful, or mentally heavy when self-critique runs unchecked",
    "Finish one concrete specification instead of spinning through contingency worry.",
    "Is that hesitation genuine risk assessment or habit pessimism?",
  ),
  "Mercury->Ascendant": pairEntry(
    "Frontline Voice",
    "Analytical movement engages the natal eastern horizon and first impression",
    "sharpens quick wit, errands, and the clarity with which you introduce ideas",
    "supports interviews, crisp introductions, and responsive dialogue",
    "reveals nervous over-explanation when silence would carry more authority",
    "Lead with your conclusion in the first sentence and stop talking early.",
    "What happens if you let an idea breathe without defending it immediately?",
  ),
  "Mercury->Midheaven": pairEntry(
    "Public Memo",
    "Current reporting engages natal vocation, reputation, and leadership path",
    "brings proposals, credentials, and public communications onto the record",
    "aids career negotiations, teaching, and methodical coordination",
    "exposes sloppy documentation or conflicting statements under scrutiny",
    "Tighten written records and clarify ownership on active deliverables.",
    "What single sentence best summarizes the work you want to be known for?",
  ),

  // --- Transiting VENUS (x 10) ---
  "Venus->Sun": pairEntry(
    "Warmth & Standing",
    "Relational grace engages natal vitality and conscious self-regard",
    "draws focus toward mutual appreciation, visual craft, and pleasant poise",
    "supports easy hospitality, creative polish, and fair recognition",
    "tempts vanity spending or smoothing over real disagreements to stay liked",
    "Invest time in genuine craft rather than decorative validation.",
    "Where are you trading direct honesty for short-term approval?",
  ),
  "Venus->Moon": pairEntry(
    "Softened Climate",
    "Affectionate poise meets natal emotional appetite and belonging",
    "heightens warmth around home, food, art, and close caretaking",
    "supports domestic comfort and unforced kindness between intimates",
    "leans toward overindulgence or dodging a necessary household boundary",
    "Upgrade everyday comfort modestly and keep agreements clear.",
    "Which indulgence actually calms you, and which postpones a plain conversation?",
  ),
  "Venus->Mercury": pairEntry(
    "Measured Phrasing",
    "Relational tact engages natal thought, language, and daily correspondence",
    "favors graceful letters, design judgment, and collaborative brainstorming",
    "helps deliver nuanced feedback without bruising morale",
    "softens hard facts until clarity suffers",
    "Pair tact with one unmistakable next step in any negotiation.",
    "Could someone read your last polite message and miss what you actually need?",
  ),
  "Venus->Venus": pairEntry(
    "Value Recalibration",
    "Current relational taste engages your natal desire and reciprocity baseline",
    "opens a yearly check on beauty, spending, affection, and what still feels mutual",
    "reinforces faithful alliances and refined aesthetic confidence",
    "highlights tastes or financial habits that have quietly grown stale",
    "Audit one recurring expense and one recurring social commitment side by side.",
    "Are your current loyalties chosen consciously or kept by inertia?",
  ),
  "Venus->Mars": pairEntry(
    "Attraction & Friction",
    "Cooperative desire meets natal pursuit, heat, and blunt assertion",
    "sharpens chemistry, creative urgency, and directness around what you want",
    "balances charm with candor so collaboration feels energized and fair",
    "sparks push-pull dynamics when warmth masks impatience or control",
    "State desires directly without testing the other person through indirection.",
    "Is the heat in this dynamic building mutual respect or feeding drama?",
  ),
  "Venus->Jupiter": pairEntry(
    "Generous Margin",
    "Relational warmth touches natal expansion, abundance, and optimism",
    "enlarges hospitality, creative ambition, and appetite for comfort",
    "supports goodwill, sponsorship, travel planning, and gracious settlements",
    "stretches budgets or promises past sustainable limits",
    "Enjoy generosity inside a written cap rather than vague enthusiasm.",
    "What would still look appealing if the celebratory mood cooled tomorrow?",
  ),
  "Venus->Saturn": pairEntry(
    "Committed Worth",
    "Affection and money encounter natal endurance, restraint, and hard accounting",
    "clarifies what endures under duty, budgeting, and honest time investment",
    "steadies loyal bonds and practical long-horizon purchases",
    "exposes coolness, scarcity fear, or unequal labor inside a relationship or deal",
    "Price your labor and reliability fairly; honor steady commitments without martyrdom.",
    "Does restraint here protect durability or starve necessary warmth?",
  ),
  "Venus->Ascendant": pairEntry(
    "Disarming Arrival",
    "Social poise engages the natal eastern horizon and outward presence",
    "refines presentation, approachability, and personal style in direct encounters",
    "helps open doors through tact and quiet aesthetic coherence",
    "tempts curating an agreeable exterior that hides real preference",
    "Choose durable craftsmanship and plain speech over crowd-pleasing polish.",
    "What shifts when you stop trying to make every room immediately comfortable?",
  ),
  "Venus->Midheaven": pairEntry(
    "Public Taste",
    "Diplomatic value touches natal career standing and visible craft",
    "supports design launches, patronage, coalition-building, and polished public work",
    "draws constructive allies toward visible projects without aggressive pushing",
    "exposes tension between keeping peers pleased and asserting tough standards",
    "Let quality and fair contracts speak louder than charm.",
    "Is diplomacy serving the mission or protecting you from visible disagreement?",
  ),
  "Venus->Descendant": pairEntry(
    "Reciprocal Mirror",
    "Affection and fairness cross the natal western horizon of close ties",
    "spotlights one-to-one warmth, mutual agreements, and aesthetic partnership",
    "aids contract harmony and unhurried time with trusted equals",
    "amplifies sensitivity around unequal effort or unspoken expectations",
    "Check whether both sides feel equally heard on practical chores and money.",
    "What fairness rule do you expect silently without having negotiated it?",
  ),

  // --- Transiting MARS (x 10) ---
  "Mars->Sun": pairEntry(
    "Direct Ignition",
    "Active drive engages natal vitality and conscious identity",
    "concentrates courage, physical stamina, and appetite to settle stalled business",
    "executes demanding work cleanly with brisk follow-through",
    "provokes pride clashes or overexertion when resistance looks like disrespect",
    "Pick one difficult task and finish it completely before starting a second.",
    "Are you pushing hard because it matters or because you dislike losing ground?",
  ),
  "Mars->Moon": pairEntry(
    "Hot Instinct",
    "Assertive force touches natal emotional comfort and household rhythm",
    "stirs immediate protective heat around home, sleep, family, or fairness",
    "moves domestic repairs and overdue boundaries forward quickly",
    "triggers sharp defensiveness or sleepless restlessness under routine stress",
    "Fix tangible friction at home and pace intense talks outside late-night fatigue.",
    "Which unvoiced irritation is leaking out as brusqueness?",
  ),
  "Mars->Mercury": pairEntry(
    "Incisive Argument",
    "Cutting drive engages natal thought, speech, and paperwork",
    "speeds troubleshooting, forceful editing, and candid negotiation",
    "turns abstract debate into crisp execution steps",
    "produces rash messages, sharp sarcasm, or avoidable verbal mistakes",
    "Proofread contentious messages once for tone and once for verifiable fact.",
    "Does urgency justify sharper words, or would precision work harder?",
  ),
  "Mars->Venus": pairEntry(
    "Pursuit & Terms",
    "Direct appetite meets natal affection, aesthetics, and fairness",
    "energizes creative execution, active courtship, and frank talk about desire",
    "helps align passion with tact so action respects consent and style",
    "highlights clashing tempos between pushing ahead and waiting for reciprocity",
    "Match decisive initiative with genuine space for the other person's answer.",
    "Where is pursuit edging past listening?",
  ),
  "Mars->Mars": pairEntry(
    "Drive Calibration",
    "Active drive activates your natal assertion and risk tolerance across the two-year Mars cycle",
    "restarts how you fight, train, build, and allocate finite anger and stamina",
    "supports steady athletic, technical, or entrepreneurial output",
    "replays old frustration patterns if strategy stays stuck on blunt force",
    "Replace one stale fight with a cleaner system or explicit boundary.",
    "Which battle keeps recurring because your opening tactic never changed?",
  ),
  "Mars->Jupiter": pairEntry(
    "High Leverage",
    "Forceful motion engages natal scale, optimism, and belief",
    "propels ambitious launches, physical endurance, and bold commitments",
    "backs risk-taking with grounded timing and confident execution",
    "inflates bravado, speed errors, or righteous certainty past safe margins",
    "Test ambitious moves on a small real-world run before scaling hard.",
    "Are you acting from clear evidence or riding adrenaline?",
  ),
  "Mars->Saturn": pairEntry(
    "Gas & Brake",
    "Active propulsion tests natal resistance, rules, and durability",
    "demands controlled power: slow, methodical effort outperforms reckless speed",
    "builds tough craftsmanship and sustains discipline through tedious stretches",
    "breeds frustration, joint strain, or stalemate when urgency runs into hard limits",
    "Apply steady torque on what yields and step around immovable walls deliberately.",
    "What would calm persistence accomplish that anger cannot?",
  ),
  "Mars->Ascendant": pairEntry(
    "Frontline Heat",
    "Assertive force engages the natal eastern horizon and physical frame",
    "sharpens stamina, directness, and immediate visibility alongside accident-proneness if rushed",
    "powers independent initiative without waiting for external permission",
    "projects edginess or combativeness even when you feel merely hurried",
    "Slow physical transitions by five seconds and channel force into clean training.",
    "How does your body signal when urgency turns brittle?",
  ),
  "Mars->Midheaven": pairEntry(
    "Career Push",
    "Active assertion tests natal vocation, authority, and public standing",
    "puts ambition, conflict handling, and executive initiative directly on display",
    "advances competitive projects with crisp momentum and grit",
    "sparks friction with bosses, regulators, or household duties competing for time",
    "Fight for deliverables and standards, not turf.",
    "Does this visible push advance long-term mastery or only prove a point?",
  ),
  "Mars->Descendant": pairEntry(
    "Boundary Test",
    "Direct heat engages the natal western horizon of equals and rivals",
    "surfaces candid friction, spirited teamwork, or overdue boundary resets with partners",
    "supports direct problem-solving alongside an assertive ally",
    "invites projection, blaming, or brisk standoffs when grievances stay buried",
    "Address friction directly with the person involved, not through third parties.",
    "What boundary did you postpone until anger finally enforced it?",
  ),

  // --- Transiting JUPITER (x 12) ---
  "Jupiter->Sun": pairEntry(
    "Expanded Mandate",
    "Cyclical growth meets natal identity, vitality, and central purpose",
    "widens appetite for visibility, learning, and principled risk over several months",
    "multiplies traction across projects already grounded in steady craft",
    "tempts overextension, lax follow-through, or mistaking goodwill for permanent safety",
    "Back your largest opportunity with firm operational reserves.",
    "Which expansion strengthens your core, and which merely spreads attention thin?",
  ),
  "Jupiter->Moon": pairEntry(
    "Larger Shelter",
    "Expansive judgment engages natal comfort, memory, and domestic life",
    "enlarges housing needs, family warmth, generosity, and emotional confidence",
    "supports relocation, caretaking upgrades, or steady restorative habits",
    "encourages overcommitting emotionally or masking restlessness with spending",
    "Grow domestic margin deliberately so comfort remains sustainable next year.",
    "Does this sense of plenty rest on reality or on avoiding smaller repairs?",
  ),
  "Jupiter->Mercury": pairEntry(
    "Broader Thesis",
    "Strategic reach illuminates natal thinking, writing, and logistics",
    "opens fertile ground for study, publishing, teaching, and regional networking",
    "turns complex observations into legible frameworks with wide reach",
    "inflates word count, sloppy promises, or optimism detached from budgets",
    "Edit ambitious proposals down to verifiable milestones and unit economics.",
    "Which claim sounds inspiring only until someone asks for the supporting numbers?",
  ),
  "Jupiter->Venus": pairEntry(
    "Rich Margin",
    "Benevolent scale meets natal affection, aesthetics, and resource taste",
    "raises standards for beauty, hospitality, creative patronage, and relational generosity",
    "smooths alliances and lets tasteful investments compound gracefully",
    "drifts toward extravagance, indulgent pacing, or overlooking subtle red flags",
    "Match generous gestures with clear budgets and mutual accountability.",
    "What deserves enduring investment rather than festive display?",
  ),
  "Jupiter->Mars": pairEntry(
    "Scaled Momentum",
    "Broad confidence amplifies natal assertion, courage, and physical drive",
    "launches bold initiatives, heavy travel, and sustained high-output effort",
    "converts ambition smoothly into tangible output and athletic grit",
    "pushes pace past structural safety, risking burnout or needless brinkmanship",
    "Pair ambitious targets with explicit recovery days and exit criteria.",
    "Where is enthusiasm asking you to skip basic safety checks?",
  ),
  "Jupiter->Jupiter": pairEntry(
    "Twelve-Year Horizon",
    "Expansive judgment engages your natal worldview and risk frame along the 11.86-year Jupiter cycle",
    "closes one twelve-year thesis on growth, ethics, and belief while seeding the next",
    "consolidates reputation, teaching, or institutional trust earned over the last cycle",
    "tests whether prior optimism scaled into real durability or brittle sprawl",
    "Review the last twelve years objectively and retire one thesis that plateaued.",
    "Which principle survived real-world friction over the past cycle?",
  ),
  "Jupiter->Saturn": pairEntry(
    "Frame & Reach",
    "Expansion negotiates directly with natal limits, law, and endurance",
    "balances optimism with realism, ideal for building durable organizations or credentials",
    "supports measured scaling where structure carries growth cleanly",
    "alternates between impatience with constraints and over-cautious hesitation",
    "Expand strictly inside the systems that already function cleanly.",
    "Is the bottleneck real prudence or outdated caution?",
  ),
  "Jupiter->Ascendant": pairEntry(
    "Widened Presence",
    "Expansive transit engages the natal eastern horizon and bodily stance",
    "raises visibility, self-assurance, and appetite for wider horizons in person",
    "invites trust, mentorship, and open-minded exploration",
    "brings physical excess or promising more presence than your calendar holds",
    "Keep commitments crisp so wider visibility builds trust rather than sprawl.",
    "What responsibility naturally grows along with a larger footprint?",
  ),
  "Jupiter->Midheaven": pairEntry(
    "Elevated Reach",
    "Cyclical expansion illuminates natal vocation, authority, and public standing",
    "broadens professional scope, leadership visibility, and public mandate",
    "favors senior alliances, publishing, credentials, and deserved promotion",
    "magnifies expectations if craft or staffing lags behind public promise",
    "Scale delivery capacity before celebrating broader visibility.",
    "Will your reputation thank you for taking this scope right now?",
  ),
  "Jupiter->Descendant": pairEntry(
    "Generous Pact",
    "Broad outlook engages the natal western horizon of close equals",
    "attracts expansive collaborators, mentors, or candid mirrors with strong opinions",
    "supports fair legal settlements, international ties, and generous teamwork",
    "creates blind spots when shared enthusiasm skips due diligence",
    "Put shared assumptions in writing while goodwill is high.",
    "What expectation are you leaving vague because things feel promising?",
  ),
  "Jupiter->IC": pairEntry(
    "Expanded Base",
    "Cyclical growth engages natal roots, property, and private sanctuary",
    "favors larger living space, land, family renewal, or deep historical study",
    "supports hospitality and steady emotional generosity at home",
    "encourages overbuilding domestic overhead before cash flow stabilizes",
    "Strengthen foundations and reserves before adding overhead.",
    "What makes home genuinely spacious beyond square footage?",
  ),
  "Jupiter->North Node": pairEntry(
    "Forward Leverage",
    "Expansive judgment meets the natal ascending node of unfamiliar territory",
    "amplifies mentors, study paths, and public opportunities outside familiar habits",
    "makes deliberate skill leaps feel supported by timely doors",
    "draws overly broad ambitions before baseline competence catches up",
    "Commit to one rigorous learning track instead of collecting scattered prospects.",
    "Which unfamiliar role genuinely builds lasting capability?",
  ),

  // --- Transiting SATURN (x 13) ---
  "Saturn->Sun": pairEntry(
    "Load-Bearing Self",
    "Structural testing engages natal vitality, pride, and conscious aim",
    "asks for sober accounting, leaner commitments, and proof of stamina over several months",
    "builds lasting competence, clear authority, and quiet self-respect",
    "exposes fatigue, over-responsibility, or brittle pride where scaffolding thinned",
    "Cut decorative obligations and reinforce sleep, finances, and core craft.",
    "What endures cleanly once applause and shortcuts are stripped away?",
  ),
  "Saturn->Moon": pairEntry(
    "Lean Sanctuary",
    "Durability and constraint meet natal emotional needs and home life",
    "asks for sturdier domestic routines, elder/family stewardship, and honest boundaries",
    "steers feelings toward dependable habits and unhurried maturity",
    "registers as austerity, emotional reserve, or weariness under long caretaking duties",
    "Build reliable rest and practical support instead of bracing alone.",
    "Which duty truly belongs to you, and which have you kept carrying out of habit?",
  ),
  "Saturn->Mercury": pairEntry(
    "Disciplined Mind",
    "Slow scrutiny tests natal speech, reasoning, and information habits",
    "favors serious research, archival cleanup, strict editing, and binding contracts",
    "crystallizes scattered knowledge into plain, teachable structure",
    "narrows flexibility into harsh skepticism, pessimism, or verbal bottlenecks",
    "Commit to deep single-topic work and document decisions concisely.",
    "Where is rigor protecting truth, and where is it hardening into cynicism?",
  ),
  "Saturn->Venus": pairEntry(
    "Audited Value",
    "Hard accounting touches natal love, aesthetics, and money habits",
    "separates durable loyalty and sound assets from polite inertia",
    "rewards craftsmanship, steady saving, and mature mutual commitment",
    "chills casual warmth or exposes unpaid emotional and financial labor",
    "Renegotiate budgets and relational labor explicitly with sober kindness.",
    "What stays genuinely worthwhile when novelty fades completely?",
  ),
  "Saturn->Mars": pairEntry(
    "Braked Torque",
    "Long constraint meets natal assertion, tempo, and physical force",
    "forces strategic patience, joint/bone care, and disciplined force allocation",
    "converts raw energy into reliable, high-endurance execution",
    "creates grinding frustration when urgency collides with immovable limits",
    "Drop theatrical speed; optimize method, pacing, and leverage.",
    "Which wall yields to steady engineering rather than hotter anger?",
  ),
  "Saturn->Jupiter": pairEntry(
    "Pruned Vision",
    "Realism audits natal expansion, faith, and long-horizon risk",
    "trims inflated plans down to what funding, skill, and time can actually sustain",
    "gives big ambitions workable scaffolding and credible execution timelines",
    "generates tug-of-war between hopeful expansion and sober restraint",
    "Consolidate existing wins before opening a fresh frontier.",
    "Which promise needs tighter terms so you can actually keep it?",
  ),
  "Saturn->Saturn": pairEntry(
    "Structural Audit Cycle",
    "Structural accountability engages your natal blueprint of limits and mastery along the 29.5-year Saturn cycle",
    "tests the durability of work, commitments, and self-definition built across the prior cycle",
    "confirms craft and governance structures ready to carry heavier authority",
    "forces honest demolition of habits, roles, or alliances kept past their useful life",
    "Take unambiguous ownership of your schedule, craft standards, and core debts.",
    "If you had to sign your name beneath every habit from the past seven years, which would you revise first?",
  ),
  "Saturn->Ascendant": pairEntry(
    "Tempered Frame",
    "Long weight engages the natal eastern horizon and physical presence",
    "calls for leaner posture, physical conditioning, and measured boundaries on arrival",
    "confers calm credibility, composure, and serious presence",
    "feels heavy or self-conscious while shedding outdated personas",
    "Protect sleep, posture, and realistic scheduling; let competence replace charm.",
    "Which expectation from others no longer fits the adult standard you hold?",
  ),
  "Saturn->Midheaven": pairEntry(
    "Earned Mandate",
    "Structural scrutiny evaluates natal vocation, standing, and public record",
    "brings peak professional accountability alongside durable title or hard course correction",
    "rewards years of methodical execution with sober recognition",
    "exposes leadership gaps or unsustainable roles under unsparing daylight",
    "Tighten reporting, honor hard deadlines, and document real outcomes.",
    "Does this visible path merit the next decade of maintenance?",
  ),
  "Saturn->Descendant": pairEntry(
    "Contracted Bonds",
    "Saturnine rigor tests the natal western horizon of marriage and partners",
    "tests agreements for durability, fairness, and explicit shared load",
    "anchors loyal partnerships in concrete shared duties",
    "puts strain on vague pacts, unequal effort, or neglected conflicts",
    "Define shared obligations plainly rather than trusting unspoken endurance.",
    "Which partnership survives on honest structure, and which survives on silence?",
  ),
  "Saturn->IC": pairEntry(
    "Foundation Repair",
    "Slow structural demand examines natal home, family duty, and private ground",
    "calls for literal or figurative foundation work across property, lineage, and emotional roots",
    "builds calm privacy and durable long-term household stability",
    "presses private burdens harder when public support feels thin",
    "Repair what leaks now before expanding upward.",
    "What part of your private foundation carries decades of unexamined weight?",
  ),
  "Saturn->North Node": pairEntry(
    "Serious Threshold",
    "Accountability engages the natal ascending node of deliberate growth",
    "requires paying full tuition in time and craft to step into unfamiliar duties",
    "locks emerging direction into tangible skills and respected alliances",
    "highlights hesitation where unfamiliar responsibility feels daunting",
    "Choose disciplined apprenticeship over impatient shortcuts.",
    "Which necessary mastery have you postponed because it asks for sustained humility?",
  ),
  "Saturn->South Node": pairEntry(
    "Concluded Habit",
    "Structural closure meets the natal descending node of practiced instinct",
    "cuts away outdated routines, inherited obligations, and exhausted autopilot roles",
    "distills genuine wisdom while leaving dead weight behind cleanly",
    "triggers reluctance to release familiar territory that no longer pays its keep",
    "Retire one legacy obligation with clean handoff documentation.",
    "What keeps you tethered to a skill or role whose season has closed?",
  ),

  // --- Transiting URANUS (x 12) ---
  "Uranus->Sun": pairEntry(
    "Awakened Autonomy",
    "Electric disruption meets natal identity, pride, and conscious direction",
    "breaks brittle routines around work and self-definition in favor of frank originality",
    "opens inventive routes to express competence with far less pretense",
    "sparks abrupt rebellion if autonomy was cramped for too long without honest updates",
    "Introduce deliberate experiments early so pressure never builds to a sudden rupture.",
    "Which constraint genuinely protects your work, and which only protects habit?",
  ),
  "Uranus->Moon": pairEntry(
    "Unsettled Shelter",
    "Sudden change disrupts natal emotional habit, home, and bodily rhythm",
    "disrupts stale domestic scripts and demands more honest breathing room",
    "refreshes stale family patterns with lively candor and adaptability",
    "creates nervous tension, erratic sleep, or abrupt shifts around living conditions",
    "Preserve a few simple physical anchors while letting outdated habits evolve.",
    "Where have you traded authentic comfort for predictable stagnation?",
  ),
  "Uranus->Mercury": pairEntry(
    "High-Voltage Thought",
    "Breakthrough clarity engages natal reasoning, speech, and tooling",
    "accelerates unconventional synthesis, technical upgrades, and candid frankness",
    "sharpens inventive problem-solving and crisp pattern recognition",
    "stirs mental restlessness, blunt interruptions, or erratic follow-through",
    "Capture flashes quickly, then test them calmly before discarding working systems.",
    "Which assumption in your thinking collapses the moment you test it from scratch?",
  ),
  "Uranus->Venus": pairEntry(
    "Unscripted Value",
    "Autonomy disrupts natal affection, taste, and financial comfort",
    "reprices love, art, and money around honesty and freedom over stale convention",
    "invigorates creativity, unconventional alliances, and refreshed style",
    "brings sudden detachment, impulsive purchases, or volatile turns in rigid bonds",
    "Give relationships honest space and buffer speculative money tightly.",
    "Can your closest agreements survive genuine candor about changing needs?",
  ),
  "Uranus->Mars": pairEntry(
    "Sudden Arc",
    "Restless independence activates natal drive, anger, and physical tempo",
    "spikes impatience, bold inventiveness, and appetite for breaking rigid ceilings",
    "powers swift engineering pivots and decisive liberation from sluggish traps",
    "risks erratic outbursts, brittle impatience, or hasty physical risks",
    "Build safety margins into fast moves and vent restlessness deliberately.",
    "Are you acting toward genuine freedom or merely fleeing boredom?",
  ),
  "Uranus->Saturn": pairEntry(
    "Grid Versus Wire",
    "Radical innovation challenges natal structure, authority, and tradition",
    "forces slow systems to modernize before obsolescence snaps them",
    "blends durable engineering with original redesign",
    "creates sharp friction between stubborn continuity and impatient overhaul",
    "Retire the weakest legacy rule first while keeping essential load-bearing pillars intact.",
    "What part of your foundation needs redesign rather than mere patching?",
  ),
  "Uranus->Ascendant": pairEntry(
    "Shifted Profile",
    "Electric autonomy engages the natal eastern horizon and physical stance",
    "visibly alters presentation, independence, and willingness to deviate from script",
    "aligns outward life more closely with original temperament",
    "keeps people guessing when restlessness drives abrupt shifts in posture or plan",
    "Own real changes cleanly without alienating allies out of sheer defiance.",
    "What outdated label are you quietly ready to outgrow?",
  ),
  "Uranus->Midheaven": pairEntry(
    "Vocational Pivot",
    "Sudden clarity activates natal career path, reputation, and leadership arc",
    "upends stagnant titles in favor of autonomous, technical, or unconventional work",
    "opens inventive career lanes and modernizes public positioning",
    "exposes brittle institutions or abrupt role reversals requiring agile footing",
    "Keep savings fluid and skills portable while redesigning public direction.",
    "If convention disappeared tomorrow, which piece of your work would stay?",
  ),
  "Uranus->Descendant": pairEntry(
    "Restless Pact",
    "Autonomy electrifies the natal western horizon of close partnerships",
    "breaks rigid scripts around companionship, demanding fresh space inside mutual respect",
    "draws inventive, candid equals who tolerate honest difference",
    "triggers sudden distance or volatility when unspoken control turns stifling",
    "Negotiate real autonomy directly instead of forcing separation through silence.",
    "Do your partnerships leave enough room for both people to evolve?",
  ),
  "Uranus->IC": pairEntry(
    "Moved Ground",
    "Disruptive change engages natal home, lineage, and private roots",
    "reconfigures living arrangements, family myths, or attachment to old locations",
    "liberates private space to fit how you genuinely live today",
    "destabilizes sleep and domestic calm during rapid transitions",
    "Prioritize mobility, clear backups, and calm private rituals during household upheaval.",
    "Which family rule still echoes inside your home even though you never agreed to it?",
  ),
  "Uranus->Jupiter": pairEntry(
    "Opened Horizon",
    "Original insight pairs with natal worldview, growth, and public reach",
    "catalyzes daring breakthroughs across publishing, tech, travel, or doctrine",
    "expands influence smoothly through inventive thinking and timely networks",
    "amplifies reckless leaps or contrarian gambles lacking downside discipline",
    "Back bold experiments with measurable feedback loops and firm cash limits.",
    "Where is originality genuinely useful versus merely novel?",
  ),
  "Uranus->North Node": pairEntry(
    "Accelerated Turn",
    "Awakening meets the natal ascending node of emerging trajectory",
    "pulls attention sharply toward unfamiliar technologies, communities, and roles",
    "speeds learning curves through unconventional mentors",
    "feels jarring when old plans refuse to fit the emerging vector",
    "Stay nimble and test small prototypes in the direction that energizes real craft.",
    "Which unfamiliar skill keeps surfacing despite your preference for control?",
  ),

  // --- Transiting NEPTUNE (x 12) ---
  "Neptune->Sun": pairEntry(
    "Dissolved Edge",
    "Porous vision touches natal ego, pride, and conscious direction",
    "softens rigid self-definitions toward imagination, compassion, and quiet humility",
    "supports artistic coherence, empathy, and subtler creative instinct",
    "erodes focus, boundaries, and stamina when idealization masks plain facts",
    "Anchor big creative ideals in written specs, budgets, and regular rest.",
    "Where is longing currently editing out an inconvenient fact?",
  ),
  "Neptune->Moon": pairEntry(
    "Permeable Tide",
    "Subtle atmosphere engages natal feeling, memory, and domestic calm",
    "heightens sensory empathy, dream vividness, and vulnerability to ambient noise",
    "nurtures music, contemplative quiet, and gentle caretaking",
    "creates diffuse fatigue, misplaced sympathy, or muddled household boundaries",
    "Protect solitude and keep practical schedules simple during foggy stretches.",
    "Which emotion in the room genuinely belongs to you right now?",
  ),
  "Neptune->Mercury": pairEntry(
    "Poetic Drift",
    "Symbolic imagery dissolves strict lines around natal thought and speech",
    "enriches metaphor, visual fluency, and intuitive synthesis",
    "aids storytelling, counseling, and creative direction",
    "muddies contracts, schedules, and assumptions through wishful omission",
    "Double-check dates, numbers, and agreements with a literal-minded reader.",
    "Where did intuition finish a sentence that facts never verified?",
  ),
  "Neptune->Venus": pairEntry(
    "Idealized Worth",
    "Atmospheric yearning shapes natal love, beauty, and financial appetite",
    "deepens artistic devotion and tenderness while blurring ordinary human flaws",
    "supports film, music, hospitality, and generous forgiveness",
    "invites rose-tinted projection, vague deals, or leaky spending",
    "Enjoy beauty candidly while verifying character and terms in plain daylight.",
    "Are you valuing the person or project in front of you, or a flattering projection?",
  ),
  "Neptune->Mars": pairEntry(
    "Diffused Force",
    "Porous fog alters natal assertion, anger, and physical propulsion",
    "redirects blunt drive toward inspired craft, healing service, or subtler stamina",
    "lets effort flow organically inside artistic or compassionate goals",
    "drains direct drive or breeds passive drift when frustration lacks clear footing",
    "Schedule modest, verifiable daily tasks and guard sleep and immune health.",
    "What simple concrete step can you finish today without waiting to feel inspired?",
  ),
  "Neptune->Saturn": pairEntry(
    "Melting Frame",
    "Fluid erosion touches natal discipline, institutions, and hard borders",
    "softens dogmatic structures that lost purpose while testing practical integrity",
    "brings humane flexibility into otherwise rigid craftsmanship",
    "breeds disillusionment, leaky procedures, or vague anxiety around real limits",
    "Audit recurring commitments calmly and replace eroded rules with humane, plain ones.",
    "Which structure needs compassionate retirement, and which needs honest reinforcement?",
  ),
  "Neptune->Ascendant": pairEntry(
    "Veiled Arrival",
    "Atmospheric drift engages the natal eastern horizon and physical frame",
    "softens outer edges, heightens sensitivity to substances and fatigue, and invites reinvention",
    "supports nuanced artistic expression and attentive listening",
    "makes others project fantasies onto you when your stance stays overly vague",
    "State boundaries plainly and track physical sensitivity to sleep and stimulation.",
    "What happens when you decline to play the role someone else projects onto you?",
  ),
  "Neptune->Midheaven": pairEntry(
    "Uncertain Beacon",
    "Porous imagination touches natal vocation, public image, and legacy",
    "dissolves narrow career metrics toward service, media, craft, or design work",
    "carries quiet symbolic resonance across public work",
    "clouds vocational certainty or brings ambiguous expectations from leadership",
    "Pair idealistic projects with crisp deliverables and verified contracts.",
    "Which part of your career actually feels meaningful once status noise quiets down?",
  ),
  "Neptune->Descendant": pairEntry(
    "Mirror in Mist",
    "Subtle empathy engages the natal western horizon of close ties",
    "deepens forgiveness and imagination alongside heightened risk of rescuing or projection",
    "supports gentle companionship and shared artistic devotion",
    "obscures accountability, promises, or mutual limits inside key bonds",
    "Clarify money, roles, and expectations explicitly while keeping warmth intact.",
    "Is compassion helping this relationship grow clearer or helping both avoid truth?",
  ),
  "Neptune->IC": pairEntry(
    "Porous Roots",
    "Fluid memory engages natal home, family history, and inner sanctuary",
    "pulls attention toward quiet water, retreat, ancestry, and unspoken family stories",
    "creates peaceful creative space inside private rooms",
    "exposes literal leaks, household ambiguity, or diffuse nostalgia",
    "Inspect practical home upkeep and preserve clear emotional boundaries with kin.",
    "Which inherited story softens the moment you view it with adult compassion?",
  ),
  "Neptune->Jupiter": pairEntry(
    "Boundless Thesis",
    "Imaginative scale amplifies natal faith, optimism, and belief",
    "enlarges compassionate ambition, philosophical inquiry, and artistic scope",
    "feeds inspired teaching, charitable vision, and broad empathy",
    "risks credulity, inflated speculation, or promises divorced from logistics",
    "Subject big dreams to mundane peer review and modest phased tests.",
    "What practical check keeps your ideals honest?",
  ),
  "Neptune->North Node": pairEntry(
    "Subtle Current",
    "Dissolving vision touches the natal ascending node of unfamiliar growth",
    "shifts long-range aims away from brittle control toward craft, empathy, or art",
    "rewards patient listening and intuitive timing",
    "feels directionless if you demand rigid maps before moving",
    "Follow small, truthful commitments rather than grand declarations.",
    "Which quiet calling keeps returning whenever external noise dies down?",
  ),

  // --- Transiting PLUTO (x 12) ---
  "Pluto->Sun": pairEntry(
    "Unsparing Renewal",
    "Deep excavation meets natal identity, pride, and core will",
    "strips away performative roles so central purpose rests on honest bedrock",
    "concentrates focus, strategic resilience, and quiet executive power",
    "surfaces power struggles, stubborn control, or stark reckoning with ego limits",
    "Trade manipulative control for candor, deep preparation, and clean exits.",
    "What part of your self-image survives when every decorative prop is removed?",
  ),
  "Pluto->Moon": pairEntry(
    "Bedrock Feeling",
    "Deep pressure excavates natal emotional habit, home, and survival reflex",
    "exposes buried grief, loyalty debts, or unspoken tension beneath familiar comfort",
    "builds fierce emotional endurance and unsentimental honesty at home",
    "intensifies jealousy, defensive secrecy, or heavy domestic overhaul",
    "Speak plainly about core needs rather than testing loyalty through silence.",
    "Which old survival reflex keeps guarding a threat that already passed?",
  ),
  "Pluto->Mercury": pairEntry(
    "Surgical Inquiry",
    "Obsessive depth engages natal reasoning, speech, and hidden assumptions",
    "sharpens investigative rigor, research stamina, and allergy to shallow talk",
    "turns candid writing and analysis into persuasive authority",
    "hardens curiosity into fixation, suspicion, or verbal brinkmanship",
    "Verify claims independently and allow nuance instead of assuming hidden malice.",
    "Are you investigating truth or rehearsing a case for self-defense?",
  ),
  "Pluto->Venus": pairEntry(
    "Exposed Ledger",
    "Stark depth tests natal desire, love, money, and power balance",
    "brings hidden price tags, loyalty tests, and shared resources straight to the surface",
    "deepens faithful trust and sharpens financial acumen",
    "triggers possessive grip, envy, or zero-sum bargaining inside close ties",
    "Examine money and emotional debt cleanly; release connections built on leverage.",
    "Where does devotion turn into keeping score?",
  ),
  "Pluto->Mars": pairEntry(
    "Concentrated Force",
    "High pressure compounds natal assertion, stamina, and anger",
    "unlocks formidable grit alongside sharp risks if wrath goes unchecked",
    "channels relentless focus into complex, demanding long-range craft",
    "escalates stalemates, vindictiveness, or physical strain past safe recovery",
    "Choose high-integrity battles sparingly and respect physical recovery margins.",
    "How can disciplined restraint outlast brute intimidation here?",
  ),
  "Pluto->Saturn": pairEntry(
    "Deep Rebuild",
    "Systemic pressure reorganizes natal structure, duty, and authority",
    "dismantles exhausted institutions and demands rebuilt foundations built for decades",
    "hardens resilience, governance, and sober long-horizon mastery",
    "feels austere and unforgiving when resisting unavoidable structural change",
    "Modernize core obligations voluntarily before crisis dictates terms.",
    "Which foundation is ready for honest teardown rather than cosmetic patching?",
  ),
  "Pluto->Ascendant": pairEntry(
    "Stripped Presence",
    "Deep overhaul engages the natal eastern horizon and physical frame",
    "transforms posture, stamina, and public intensity as outdated personas shed",
    "projects unhurried gravitas without needing volume or theater",
    "creates guarded defensiveness or polarizing reactions around power",
    "Hold calm composure, invest in deep physical health, and drop unnecessary armor.",
    "Who are you when you stop trying to control how rooms judge you?",
  ),
  "Pluto->Midheaven": pairEntry(
    "Rebuilt Mandate",
    "Systemic power tests natal vocation, standing, and public legacy",
    "redefines career authority, pruning dead paths to rebuild from durable substance",
    "consolidates influence across high-stakes, complex environments",
    "forces candid reckoning with ambition, politics, or toxic hierarchy",
    "Build real leverage through integrity and competence rather than office maneuvering.",
    "Does your current pursuit command respect for what it creates or whom it intimidates?",
  ),
  "Pluto->Descendant": pairEntry(
    "High-Stakes Pact",
    "Transformative gravity engages the natal western horizon of close equals",
    "exposes real power geometry, trust, and mutual shadow inside key partnerships",
    "forges resilient alliances rooted in unvarnished candor",
    "provokes polarizing battles over control, secrecy, or betrayal",
    "Replace indirect power plays with unambiguous agreements and firm exits if breached.",
    "Can this partnership hold difficult truth without punishment?",
  ),
  "Pluto->IC": pairEntry(
    "Excavated Roots",
    "Concentrated depth examines natal home, lineage, and private foundation",
    "uncovers buried family history, property restructuring, or profound emotional grounding",
    "establishes durable inner autonomy detached from inherited drama",
    "intensifies domestic tension around inheritance, secrecy, or control",
    "Address literal household repairs and family records soberly, one piece at a time.",
    "Which inherited burden ends with your generation?",
  ),
  "Pluto->Jupiter": pairEntry(
    "Concentrated Scale",
    "Deep reckoning reshapes natal growth, doctrine, and public confidence",
    "drives ambitious restructuring, high-stakes learning, and ideological audit",
    "links strategic depth with durable institutional scale",
    "tempts ruthless overreach, dogma, or betting the house on certainty",
    "Keep power proportional to accountability and welcome dissenting audits.",
    "Where does strong conviction quietly turn into intolerance?",
  ),
  "Pluto->North Node": pairEntry(
    "Deep Pivot",
    "Systemic renewal meets the natal ascending node of collective trajectory",
    "pulls long-range purpose toward intense, structural, or regenerative domains",
    "concentrates courage around unfamiliar work that leaves durable impact",
    "forces shedding comfortable distractions tied to stale alliances",
    "Commit steadily to deep mastery rather than surface visibility.",
    "Which major chapter demands closing old doors cleanly before it can start?",
  ),

  // --- Bonus High-Frequency Angle / Node / Outer Pairs (+10 -> 122 total) ---
  "Mars->IC": pairEntry(
    "Restless Hearth",
    "Brisk drive activates natal home, property, and private footing",
    "energizes renovations, decluttering, and direct handling of domestic tension",
    "turns private momentum into completed physical projects at home",
    "ignites friction with household members or impatience over slow repairs",
    "Tackle concrete repairs safely and keep domestic disputes grounded in logistics.",
    "Is the urgency coming from home itself or spilling over from work?",
  ),
  "Mars->North Node": pairEntry(
    "Bold Entry",
    "Assertive force activates the natal ascending node of new territory",
    "accelerates decisive first steps into unfamiliar roles or alliances",
    "supplies practical courage where hesitation usually lingered",
    "pushes ahead impulsively before learning local rules",
    "Take a visible first step while leaving room to listen and adjust.",
    "What concrete action proves willingness to learn on unfamiliar ground?",
  ),
  "Venus->IC": pairEntry(
    "Composed Shelter",
    "Relational grace engages natal home, ancestry, and private ease",
    "favors decorating, thoughtful hospitality, and easing family tension",
    "supports quiet enjoyment and aesthetic upgrades that last",
    "tempts overspending on appearances rather than real domestic comfort",
    "Invest in durable warmth and honest ease inside your own walls.",
    "What simple change makes daily return home feel genuinely restful?",
  ),
  "Jupiter->Uranus": pairEntry(
    "Scalable Breakthrough",
    "Optimistic expansion triggers natal innovation and autonomy",
    "widens appetite for inventive tools, bold pivots, and intellectual freedom",
    "helps original work find practical patronage and wider reach",
    "stretches speculative risk further than fundamentals warrant",
    "Pilot inventive ideas rapidly while capping financial downside.",
    "Which breakthrough genuinely improves utility rather than novelty alone?",
  ),
  "Jupiter->Neptune": pairEntry(
    "Amplified Vision",
    "Expansive belief engages natal imagination and idealism",
    "broadens empathy, artistic reach, and philosophical inquiry",
    "supports generous craft and calm perspective",
    "inflates wishful thinking or blurs financial boundaries",
    "Require tangible milestones alongside inspiring intent.",
    "What simple number keeps vision tied to earth?",
  ),
  "Jupiter->Pluto": pairEntry(
    "Concentrated Leverage",
    "Strategic expansion meets natal depth and structural power",
    "scales high-stakes ventures, deep research, and institutional overhaul",
    "marshals decisive resources behind durable transformation",
    "magnifies fixation, excess certainty, or risky overreach",
    "Pair broad ambition with strict transparency and downside governance.",
    "Who has permission to challenge your biggest bet?",
  ),
  "Mercury->Descendant": pairEntry(
    "Table Talk",
    "Analytical movement engages the natal western horizon of equals",
    "puts contracts, negotiations, and frank dialogue directly in focus",
    "supports balanced exchanges where terms clarify quickly",
    "turns listening impatient when you mentally draft your rebuttal early",
    "Paraphrase the other person's point accurately before offering your reply.",
    "What detail becomes obvious the moment you listen all the way to the period?",
  ),
  "Mercury->IC": pairEntry(
    "House Notes",
    "Mental traffic turns toward natal home, history, and private planning",
    "favors household logistics, family records, and quiet reflection",
    "supports clear conversations with kin and calm organizing",
    "brings cluttered distraction or rehashing old family arguments",
    "Write down practical household plans cleanly and keep archive notes ordered.",
    "Which private conversation has been put off behind small talk?",
  ),
  "Saturn->Uranus": pairEntry(
    "Anchor & Wire",
    "Structural discipline tests natal originality and need for autonomy",
    "demands sustainable frameworks around eccentric ideas and independent work",
    "builds durable engineering around fresh methods",
    "feels confining or brittle when change collides with hard obligations",
    "Keep freedom funded by keeping essential infrastructure boring and reliable.",
    "Which routine frees your mind precisely because you stopped improvising it?",
  ),
  "Saturn->Neptune": pairEntry(
    "Measured Fog",
    "Concrete limits audit natal imagination, longing, and porous borders",
    "tests ideals against plain schedules, budgets, and physical follow-through",
    "turns creative intuition into finished, tangible craft",
    "brings sobering disenchantment when romanticized plans fall short",
    "Trade vague longing for modest, verifiable daily execution.",
    "Which dream becomes real the moment you give it a calendar slot?",
  ),
  // --- Fast Personal Planets -> Natal Outer Planets (x 12) ---
  "Sun->Uranus": pairEntry(
    "Fresh Angle",
    "Daylight intent meets natal originality and appetite for independence",
    "sparks a clear break from autopilot routines and favors one deliberate experiment",
    "opens inventive shortcuts that refresh stale schedules without unnecessary upheaval",
    "stirs restlessness and knee-jerk contrarianism when pacing feels boxed in",
    "Change one small workflow intentionally instead of blowing up a working arrangement.",
    "Where are you craving freedom that only needs a cleaner boundary?",
  ),
  "Sun->Neptune": pairEntry(
    "Softened Focus",
    "Conscious clarity meets natal imagination, sensitivity, and porous boundaries",
    "heightens aesthetic receptivity and quiet empathy while blurring hard timelines",
    "supports creative synthesis, music, reflection, and unforced compassion",
    "tempts fog, fatigue, or flattering assumptions where plain facts are missing",
    "Keep commitments light, verify practical details in writing, and leave room to recharge.",
    "What feels inspiring right now, and what part still needs a concrete fact-check?",
  ),
  "Sun->Pluto": pairEntry(
    "Core Audit",
    "Conscious willpower meets natal depth, endurance, and hidden leverage",
    "concentrates focus on one high-stakes priority where half-measures no longer work",
    "backs steady structural repair and quiet strategic resolve",
    "surfaces power struggles or all-or-nothing control habits under pressure",
    "Put energy into the root bottleneck you control rather than testing someone else's will.",
    "What would get stronger the moment you stopped managing it from fear?",
  ),
  "Mercury->Uranus": pairEntry(
    "Quick Wire",
    "Analytic thought meets natal inventiveness and sudden pattern breaks",
    "accelerates lateral problem-solving and crisp, unconventional framing",
    "connects loose dots cleanly so stalled technical or writing problems click",
    "turns quick thinking into scattered jumping or blunt interruptions",
    "Capture bright ideas in one scratchpad and test them before firing off final edits.",
    "Which assumption are you ready to drop now that a simpler method is in front of you?",
  ),
  "Mercury->Neptune": pairEntry(
    "Imaginative Line",
    "Everyday speech meets natal imagery, intuition, and subtle undercurrents",
    "favors metaphor, storytelling, and reading between the lines over rigid spreadsheets",
    "smooths empathetic conversations and gives creative drafts natural resonance",
    "introduces missed details, mixed signals, or rose-colored scheduling",
    "Confirm times, figures, and expectations aloud before assuming everyone heard the same thing.",
    "Are you listening to what was actually said or to the story you filled in around it?",
  ),
  "Mercury->Pluto": pairEntry(
    "Sharp Inquiry",
    "Active reasoning meets natal investigative depth and unblinking candor",
    "cuts past small talk to diagnose the exact fault line in a problem or plan",
    "aids thorough research, focused editing, and frank, constructive conversations",
    "sharpens suspicion, obsessive looping, or turning a routine debate into a verdict",
    "Use probing questions to clarify facts rather than to corner an opponent.",
    "What single unspoken fact would simplify this entire conversation?",
  ),
  "Venus->Uranus": pairEntry(
    "Unscripted Taste",
    "Relational warmth meets natal independence and appetite for surprise",
    "refreshes affection, style, and social rhythm when old scripts feel predictable",
    "invites playful spontaneity and candid, low-pressure connection with unusual peers",
    "creates sudden hot-and-cold shifts when closeness starts feeling like obligation",
    "Give valued relationships fresh air and novelty without making impulsive financial swings.",
    "How can closeness leave more room for both people to stay unmistakably themselves?",
  ),
  "Venus->Neptune": pairEntry(
    "Softened Grace",
    "Affection and taste meet natal idealism, artistry, and tender longing",
    "deepens romantic warmth, aesthetic sensitivity, and generous goodwill",
    "lends ease to creative craft, reconciliation, and unhurried pleasure",
    "clouds practical judgment around spending, unspoken expectations, or rescuing behavior",
    "Enjoy beauty and generosity while keeping real numbers and agreements clear.",
    "Are you responding to the person in front of you or an idealized version of them?",
  ),
  "Venus->Pluto": pairEntry(
    "Deepened Value",
    "Relational reciprocity meets natal intensity, loyalty, and quiet power dynamics",
    "strips polite surface off desire, finances, and trust so real priorities show",
    "strengthens committed bonds and clarifies what is genuinely worth investing in",
    "pulls jealousy, possessiveness, or lopsided bargains into plain daylight",
    "Name what you truly value and decline deals that depend on unspoken leverage.",
    "Where is loyalty thriving on honesty, and where has it quietly turned into control?",
  ),
  "Mars->Uranus": pairEntry(
    "Sudden Torque",
    "Physical drive meets natal autonomy and low tolerance for deadlocks",
    "delivers a burst of decisive initiative suited to breaking logjams cleanly",
    "channels restless momentum into swift prototyping and bold mechanical fixes",
    "spikes impatience, abrupt detours, and avoidable haste around tools or traffic",
    "Burn off excess charge on a bounded project and pause ten seconds before reacting.",
    "Is this sudden push solving a real constraint or just escaping ordinary friction?",
  ),
  "Mars->Neptune": pairEntry(
    "Diffused Drive",
    "Active effort meets natal imagination, subtle fatigue, and indirect motives",
    "favors fluid, creative, or compassionate action over brute-force pushing",
    "aligns physical pacing with intuition, craft, and quiet behind-the-scenes help",
    "saps straight-line stamina or scatters effort when the target stays fuzzy",
    "Define one modest, visible finish line and respect energy dips instead of forcing speed.",
    "Are you pushing harder because the goal is clear or because it still feels blurry?",
  ),
  "Mars->Pluto": pairEntry(
    "Concentrated Force",
    "Direct assertion meets natal grit, endurance, and strategic intensity",
    "focuses formidable stamina onto heavy lifting, overhaul work, or decisive boundaries",
    "sustains disciplined execution on complex tasks others abandon early",
    "escalates stubbornness or territorial standoffs if pride replaces proportion",
    "Aim full intensity at one demanding task rather than spending it on avoidable battles.",
    "Where does quiet persistence outperform a louder show of strength right now?",
  ),
});

// =============================================================================
// 6. INTERNAL SYNTHESIS HELPERS
// =============================================================================

function normalizeAspectName(aspectName) {
  if (typeof aspectName !== "string") return "";
  const cleaned = aspectName.trim();
  if (MAJOR_ASPECTS[cleaned] || MINOR_ASPECTS[cleaned]) return cleaned;
  const lower = cleaned.toLowerCase();
  for (const key of Object.keys(MAJOR_ASPECTS)) {
    if (key.toLowerCase() === lower) return key;
  }
  for (const key of Object.keys(MINOR_ASPECTS)) {
    if (key.toLowerCase() === lower) return key;
  }
  return cleaned;
}

function getAspectRecord(aspectName) {
  const norm = normalizeAspectName(aspectName);
  if (MAJOR_ASPECTS[norm]) return { name: norm, major: true, ...MAJOR_ASPECTS[norm] };
  if (MINOR_ASPECTS[norm]) return { name: norm, major: false, ...MINOR_ASPECTS[norm] };
  return null;
}

function buildTailoredPairDynamic(transitBody, natalBody) {
  const pT = BODY_PROFILES[transitBody] || {
    faculty: `${transitBody || "active body"}'s thematic pull`,
    archetype: "active cycle",
    mundaneDomain: "current public developments",
  };
  const pN = BODY_PROFILES[natalBody] || {
    faculty: `${natalBody || "natal point"}'s baseline pattern`,
    archetype: "natal point",
    mundaneDomain: "baseline structure",
  };
  return pairEntry(
    `${transitBody} to ${natalBody}`,
    `${transitBody} (${pT.faculty}) engages your natal ${natalBody} (${pN.faculty})`,
    `compresses the ${pT.archetype} directly onto the ${pN.archetype}, making both agendas impossible to treat separately`,
    `gives the ${pT.archetype} a constructive line into the ${pN.archetype}, letting small adjustments pay steady dividends`,
    `puts the ${pT.archetype} at sharp cross-purposes with the ${pN.archetype}, asking for explicit pacing and clear priorities`,
    `Track concrete evidence connecting ${pT.faculty} with ${pN.faculty} before committing firmly.`,
    `How do you balance ${pT.faculty} against ${pN.faculty} right now?`,
  );
}

function normalizeSectRelation(sectRelation) {
  if (sectRelation === "in_sect" || sectRelation === "out_of_sect" || sectRelation === "neutral") {
    return sectRelation;
  }
  return null;
}

function normalizeDignityKind(dignityKind) {
  if (typeof dignityKind !== "string") return null;
  const trimmed = dignityKind.trim();
  if (DIGNITY_MODIFIERS[trimmed]) return trimmed;
  const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  return DIGNITY_MODIFIERS[cap] ? cap : null;
}

// =============================================================================
// 7. TRANSIT-TO-NATAL INTERPRETATION LOOKUP
// =============================================================================

export function lookupTransitInterpretation({
  transitBody,
  natalBody,
  aspectName,
  transitSign = null,
  natalSign = null,
  transitHouse = null,
  natalHouse = null,
  timeUnknown = false,
  motionState = null,
  cyclePhase = null,
  isRetrograde = false,
  dignityKind = null,
  sectRelation = null,
  isPersonal = true,
  horizon = null,
  orbDeg = null,
  currentOrbDeg = null,
} = {}) {
  const tBody = typeof transitBody === "string" && BODY_PROFILES[transitBody.trim()] ? transitBody.trim() : null;
  const nBody = typeof natalBody === "string" && BODY_PROFILES[natalBody.trim()] ? natalBody.trim() : null;
  if (!tBody || !nBody) return null;

  const personal = isPersonal !== false;
  const allowHouses = personal && timeUnknown !== true;
  const orb = toFiniteNumberOrNull(orbDeg);
  const curOrb = toFiniteNumberOrNull(currentOrbDeg);
  const motionOrb = curOrb !== null ? curOrb : orb;

  const tHouse = allowHouses ? normalizeWholeSignHouse(transitHouse) : null;
  const nHouse = allowHouses ? normalizeWholeSignHouse(natalHouse) : null;
  const tHouseDetail = tHouse !== null ? getHouseArenaDetail(tHouse) : null;
  const nHouseDetail = nHouse !== null ? getHouseArenaDetail(nHouse) : null;
  const houseDetail = nHouseDetail || tHouseDetail;

  const arena = houseDetail ? houseDetail.arena : "general";
  const arenaLabel = LIFE_ARENAS[arena].label;
  const pairKey = `${tBody}->${nBody}`;
  const pair = PAIR_DYNAMICS[pairKey] || buildTailoredPairDynamic(tBody, nBody);
  const asp = getAspectRecord(aspectName);

  const rxTag = isRetrograde ? " Rx" : "";
  const aspLabel = asp ? asp.name : (typeof aspectName === "string" && aspectName.trim() ? aspectName.trim() : "Contact");
  const headline = personal
    ? `${pair.label}: ${tBody}${rxTag} ${aspLabel} Natal ${nBody}`
    : `${pair.label}: ${tBody}${rxTag} ${aspLabel} ${nBody}`;

  const tSignNorm = normalizeSignName(transitSign);
  const nSignNorm = normalizeSignName(natalSign);
  const tSignTone = tSignNorm ? pickSignTone(tSignNorm, `${tBody}:${nBody}:${aspLabel}:t`) : null;
  const nSignTone = nSignNorm ? pickSignTone(nSignNorm, `${nBody}:${tBody}:${aspLabel}:n`) : null;

  const horizonPrefix = horizonTag(horizon);
  const openerBase = horizonPrefix ? `${horizonPrefix}, ` : "";
  const rxSentence = isRetrograde
    ? ` Moving retrograde, ${tBody} revisits unfinished ground rather than forcing brand-new terms.`
    : "";
  const sameSign = Boolean(tSignNorm && nSignNorm && tSignNorm === nSignNorm);
  const signPhrase = tSignNorm
    ? ` from ${tSignNorm}${tSignTone && !sameSign ? ` (${tSignTone})` : ""}`
    : "";
  const natalSignPhrase = nSignNorm
    ? sameSign
      ? ` in the same sign${nSignTone ? ` (${nSignTone})` : ""}`
      : ` in ${nSignNorm}${nSignTone ? ` (${nSignTone})` : ""}`
    : "";

  const styleSeed = deterministicHash(`${tBody}|${nBody}|${aspLabel}|${tSignNorm || ""}|${horizon || ""}`);
  let aspectPhrase = " This pairing engages both principles concurrently without specifying a classical Ptolemaic aspect.";
  if (asp) {
    let edgePhrase = pair.conjEdge;
    if (asp.family === "flow") edgePhrase = pair.flowEdge;
    else if (asp.family === "tense") edgePhrase = pair.tenseEdge;
    const natureText = Array.isArray(asp.natureVariants) && asp.natureVariants.length > 0
      ? asp.natureVariants[styleSeed % asp.natureVariants.length]
      : asp.nature;
    aspectPhrase = ` The ${asp.angle}° ${asp.name.toLowerCase()} ${natureText}; here, it ${edgePhrase}.`;
  }

  let houseSentence = "";
  if (tHouseDetail && nHouseDetail) {
    if (tHouseDetail.house === nHouseDetail.house) {
      houseSentence = ` Inside your ${ORDINALS[tHouseDetail.house]}-house arena (${tHouseDetail.domainLabel.toLowerCase()}), where both placements share the sign, focus centers on ${tHouseDetail.focusPhrase}.`;
    } else {
      houseSentence = ` Transiting through your ${ORDINALS[tHouseDetail.house]}-house arena (${tHouseDetail.domainLabel.toLowerCase()}), ${tBody} contacts your natal ${nBody} in the ${ORDINALS[nHouseDetail.house]} house (${nHouseDetail.domainLabel.toLowerCase()}).`;
    }
  } else if (tHouseDetail) {
    houseSentence = ` Transiting through your ${ORDINALS[tHouseDetail.house]}-house arena (${tHouseDetail.domainLabel.toLowerCase()}), focus centers on ${tHouseDetail.focusPhrase}.`;
  } else if (nHouseDetail) {
    houseSentence = ` Contacting your natal ${nBody} in the ${ORDINALS[nHouseDetail.house]}-house arena (${nHouseDetail.domainLabel.toLowerCase()}), focus centers on ${nHouseDetail.focusPhrase}.`;
  }

  const targetPhrase = personal ? `your natal ${nBody}` : `natal ${nBody}`;
  const dynamicText = personal
    ? pair.dynamic
    : pair.dynamic
        .replace(/\byour natal (Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Ascendant|Midheaven|Descendant|IC|North Node|South Node)\b/g, "natal $1")
        .replace(/\byour natal\b/gi, "the natal");

  const isNowHorizon = typeof horizon === "string" && ["now", "current", "live"].includes(horizon.trim().toLowerCase());
  let leadSentence;
  if (isNowHorizon || !tSignNorm || sameSign) {
    leadSentence = `${openerBase}${tBody}${rxTag}${signPhrase} meets ${targetPhrase}${natalSignPhrase}. ${dynamicText}.`;
  } else {
    const patternIdx = styleSeed % 4;
    if (patternIdx === 0) {
      leadSentence = `${openerBase}${tBody}${rxTag}${signPhrase} meets ${targetPhrase}${natalSignPhrase}. ${dynamicText}.`;
    } else if (patternIdx === 1) {
      leadSentence = `${openerBase}${tBody}${rxTag} in ${tSignNorm}${tSignTone ? ` (${tSignTone})` : ""} activates ${targetPhrase}${natalSignPhrase}. ${dynamicText}.`;
    } else if (patternIdx === 2) {
      leadSentence = `${dynamicText} as ${tBody}${rxTag}${signPhrase} engages ${targetPhrase}${natalSignPhrase}.`;
    } else {
      leadSentence = `With ${tBody}${rxTag} moving through ${tSignNorm}${tSignTone ? ` (${tSignTone})` : ""}, ${targetPhrase}${natalSignPhrase} comes into focus. ${dynamicText}.`;
    }
  }

  const summary = `${leadSentence}${aspectPhrase}${rxSentence}${houseSentence}`.trim();

  // Nuance note: motion + cycle phase + dignity + sect (omitting sect when null!)
  const motionPhaseParts = [motionClause(motionState, motionOrb)];
  if (asp && asp.major && asp.name !== "Conjunction" && asp.name !== "Opposition") {
    const cp = typeof cyclePhase === "string" ? cyclePhase.trim().toLowerCase() : "";
    if (cp === "waxing") motionPhaseParts.push(asp.waxingNote);
    else if (cp === "waning") motionPhaseParts.push(asp.waningNote);
  }
  const motionPhaseNote = motionPhaseParts.join(" ");
  const nuanceParts = [...motionPhaseParts];
  const digKey = normalizeDignityKind(dignityKind);
  const digObj = digKey ? DIGNITY_MODIFIERS[digKey] : null;
  if (digObj) nuanceParts.push(digObj.note);

  const sectKey = normalizeSectRelation(sectRelation);
  const sectObj = sectKey ? SECT_MODIFIERS[sectKey] : null;
  if (sectObj) nuanceParts.push(sectObj.note);

  const nuanceNote = nuanceParts.join(" ");

  const traditionalPrinciple = asp
    ? asp.traditionalRule
    : "Evaluated by tropical ecliptic longitude separation without a standard Ptolemaic or Keplerian aspect match.";

  const citations = [
    "meeus_aa",
    "hand_planets_in_transit",
    "greene_psychological",
    "ptolemy_tetrabiblos",
  ];
  if (tHouseDetail) citations.push(...tHouseDetail.citations);
  if (nHouseDetail) citations.push(...nHouseDetail.citations);
  if (digObj) citations.push(...digObj.citations);
  if (sectObj) citations.push(...sectObj.citations);

  return {
    headline,
    summary,
    arena,
    arenaLabel,
    practicalFocus: pair.focus,
    nuanceNote,
    motionPhaseNote,
    traditionalPrinciple,
    reflectionPrompt: pair.prompt,
    tradition: "Hellenistic Whole-Sign & Modern Psychological Synthesis",
    citations: keepCanonicalCitations(citations),
  };
}

// =============================================================================
// 8. GLOBAL / MUNDANE SKY ASPECT INTERPRETATION (NON-NATAL)
// =============================================================================

export function lookupGlobalAspectInterpretation({
  bodyA,
  bodyB,
  aspectName,
  signA = null,
  signB = null,
  motionState = null,
  cyclePhase = null,
  isRetrogradeA = false,
  isRetrogradeB = false,
  orbDeg = null,
  horizon = null,
} = {}) {
  const a = typeof bodyA === "string" && bodyA.trim() ? bodyA.trim() : "Body A";
  const b = typeof bodyB === "string" && bodyB.trim() ? bodyB.trim() : "Body B";
  const pA = BODY_PROFILES[a] || {
    faculty: `${a}'s principle`,
    mundaneDomain: "public cycles",
    dailyPace: "ecliptic longitude rate varies by orbit",
  };
  const pB = BODY_PROFILES[b] || {
    faculty: `${b}'s principle`,
    mundaneDomain: "shared infrastructure",
    dailyPace: "ecliptic longitude rate varies by orbit",
  };
  const asp = getAspectRecord(aspectName);
  const orb = toFiniteNumberOrNull(orbDeg);
  const rxA = isRetrogradeA ? " Rx" : "";
  const rxB = isRetrogradeB ? " Rx" : "";
  const aspLabel = asp ? asp.name : (aspectName || "Aspect");
  const horizonPrefix = horizonTag(horizon);

  const pairKey = `${a}->${b}`;
  const reverseKey = `${b}->${a}`;
  const pair = PAIR_DYNAMICS[pairKey] || PAIR_DYNAMICS[reverseKey] || null;
  const headline = pair
    ? `Sky ${aspLabel}: ${a}${rxA} & ${b}${rxB} — ${pair.label}`
    : `Sky ${aspLabel}: ${a}${rxA} & ${b}${rxB}`;

  const sANorm = normalizeSignName(signA);
  const sBNorm = normalizeSignName(signB);
  const sATone = sANorm ? pickSignTone(sANorm, `global:${a}:${b}:${aspLabel}:a`) : null;
  const sBTone = sBNorm ? pickSignTone(sBNorm, `global:${b}:${a}:${aspLabel}:b`) : null;
  const sameSign = Boolean(sANorm && sBNorm && sANorm === sBNorm);
  const sAText = sANorm ? ` in ${sANorm}${sATone && !sameSign ? ` (${sATone})` : ""}` : "";
  const sBText = sBNorm
    ? sameSign
      ? ` (both in ${sBNorm}: ${sBTone || "shared tropical temperament"})`
      : ` in ${sBNorm}${sBTone ? ` (${sBTone})` : ""}`
    : "";
  const opener = horizonPrefix ? `${horizonPrefix}, ` : "";
  const cycleText = (() => {
    if (!asp || !asp.major || asp.name === "Conjunction" || asp.name === "Opposition") return "";
    const cp = typeof cyclePhase === "string" ? cyclePhase.trim().toLowerCase() : "";
    if (cp === "waxing") return ` ${asp.waxingNote}`;
    if (cp === "waning") return ` ${asp.waningNote}`;
    return "";
  })();

  const rxText = isRetrogradeA || isRetrogradeB
    ? ` Apparent retrograde motion on ${[isRetrogradeA ? a : null, isRetrogradeB ? b : null].filter(Boolean).join(" and ")} slows the relative pace and extends revision over the same zodiac degrees.`
    : "";

  const aspSentence = asp
    ? `At ${asp.angle}° separation, the ${asp.name.toLowerCase()} ${asp.nature}.`
    : "This sky geometry sits inside active tropical ecliptic orb.";

  const summary = `${opener}${a}${rxA}${sAText} forms a sky-wide ${aspLabel.toLowerCase()} with ${b}${rxB}${sBText}, pairing ${pA.mundaneDomain} with ${pB.mundaneDomain}. ${aspSentence} ${motionClause(motionState, orb)}${cycleText}${rxText}`.trim();

  const mundaneTheme = pair
    ? `Shared public climate emphasizes ${pair.label.toLowerCase()}: balancing ${pA.mundaneDomain} against ${pB.mundaneDomain}.`
    : `Collective attention converges where ${pA.mundaneDomain} intersects with ${pB.mundaneDomain}.`;

  const astronomyNote = `Geocentric tropical ecliptic separation${orb !== null ? ` (${orb.toFixed(2)}° from exact ${asp ? `${asp.angle}°` : "target"})` : ""}, distinct from constellation boundaries on the J2000 sphere. ${a}: ${pA.dailyPace}.`;

  return {
    headline,
    summary,
    astronomyNote,
    mundaneTheme,
    tradition: "Mundane Tropical Aspect Cycles (Non-Natal)",
    citations: keepCanonicalCitations(["tarnas_cosmos_psyche", "ptolemy_tetrabiblos", "meeus_aa"]),
  };
}

// =============================================================================
// 9. LUNATION INTERPRETATIONS (8 SYNODIC PHASES)
// =============================================================================

const LUNATION_PHASES = Object.freeze({
  "New Moon": Object.freeze({
    title: "New Moon",
    elongRange: "0°",
    tone: "Conjunction of Sun and Moon initiates a fresh 29.53-day synodic cycle. Lighting falls to near zero along the lunar disk facing Earth, turning attention toward deliberate intention and uncluttered groundwork rather than loud display.",
    focus: "Define one concrete priority and prune stale commitments before visible momentum returns.",
  }),
  "Waxing Crescent": Object.freeze({
    title: "Waxing Crescent",
    elongRange: "0°–90°",
    tone: "The slim illuminated sliver clears evening twilight as the Moon pulls ahead of the Sun. Early drafts, modest habits, and cautious tests clarify whether the new cycle's aim deserves sustained fuel.",
    focus: "Run one small practical experiment and verify resources while stakes remain modest.",
  }),
  "First Quarter": Object.freeze({
    title: "First Quarter",
    elongRange: "90°",
    tone: "The Moon stands at a waxing 90° square ahead of the Sun, half-lit overhead near sunset. Early intention hits its first practical friction, asking for decisive adjustment rather than drift.",
    focus: "Resolve one clear bottleneck and commit firmly to the next tangible step.",
  }),
  "Waxing Gibbous": Object.freeze({
    title: "Waxing Gibbous",
    elongRange: "90°–180°",
    tone: "Illumination climbs past three-quarters as the Moon converges toward opposition. Craft, pacing, and coordination tighten before full visibility tests every assumption.",
    focus: "Audit details, tighten execution, and trim distracting side projects ahead of peak visibility.",
  }),
  "Full Moon": Object.freeze({
    title: "Full Moon",
    elongRange: "180°",
    tone: "Sun and Moon oppose directly across polar tropical signs, lighting the entire near hemisphere of the Moon. Results, tensions, and deferred trade-offs stand plainly in view across the axis.",
    focus: "Weigh feedback objectively across both ends of the axis before forcing irreversible decisions.",
  }),
  "Waning Gibbous": Object.freeze({
    title: "Waning Gibbous",
    elongRange: "180°–270°",
    tone: "Past full illumination, the Moon recedes into late-night skies and shifts emphasis from peak output toward analysis, sharing lessons, and distributing completed work.",
    focus: "Capture what worked cleanly, pass forward useful notes, and ease unnecessary urgency.",
  }),
  "Last Quarter": Object.freeze({
    title: "Last Quarter",
    elongRange: "270°",
    tone: "At the waning 90° square, the lit half rises near midnight. Structures built since the New Moon are tested for what endures, prompting honest editing and clean closure.",
    focus: "Close one aging loop cleanly and release procedures that no longer justify maintenance.",
  }),
  "Waning Crescent": Object.freeze({
    title: "Waning Crescent",
    elongRange: "270°–360°",
    tone: "The thin dawn crescent slips toward the Sun's glare to conclude the synodic month. Energy favors clearing debt, quiet review, archiving, and physiological rest ahead of renewal.",
    focus: "Simplify schedules, complete quiet housekeeping, and preserve margin before the next New Moon.",
  }),
});

export function lookupLunationInterpretation({
  phaseName,
  sign = null,
  house = null,
  timeUnknown = false,
  elongDeg = null,
  illumPct = null,
  horizon = null,
} = {}) {
  if (typeof phaseName !== "string" || !phaseName.trim()) return null;
  const trimmedPhase = phaseName.trim();
  const key = LUNATION_PHASES[trimmedPhase]
    ? trimmedPhase
    : Object.keys(LUNATION_PHASES).find(
        (k) => k.toLowerCase() === trimmedPhase.toLowerCase(),
      ) || null;
  if (!key) return null;

  const phase = LUNATION_PHASES[key];
  const elong = toFiniteNumberOrNull(elongDeg);
  const illum = toFiniteNumberOrNull(illumPct);
  const safeHouse = timeUnknown === true ? null : normalizeWholeSignHouse(house);
  const houseDetail = safeHouse !== null ? getHouseArenaDetail(safeHouse) : null;
  const signNorm = normalizeSignName(sign);
  const signTone = signNorm ? pickSignTone(signNorm, `lunation:${key}:${signNorm}`) : null;

  const signPart = signNorm ? ` in ${signNorm}` : "";
  const headline = `${phase.title}${signPart}`;

  const opener = horizonTag(horizon);
  const signClause = signNorm
    ? ` Falling in tropical ${signNorm}${signTone ? `, the tone reads as ${signTone}.` : "."}`
    : "";
  const houseClause = houseDetail
    ? ` For this chart, it activates the ${ORDINALS[houseDetail.house]} house (${houseDetail.domainLabel.toLowerCase()}), pointing at ${houseDetail.focusPhrase}.`
    : "";

  const summary = `${opener ? `${opener}, the ` : "The "}${phase.title.toLowerCase()} marks a clear synodic benchmark. ${phase.tone}${signClause}${houseClause}`.trim();

  const astroParts = [
    `Synodic month averages 29.5306 days (Sun–Moon ecliptic elongation cycle).`,
  ];
  if (elong !== null) astroParts.push(`Computed elongation: ${elong.toFixed(1)}°.`);
  if (illum !== null) astroParts.push(`Illuminated lunar disk: ${illum.toFixed(0)}%.`);
  if (signNorm) astroParts.push(`Tropical sign reference marks ecliptic longitude, separate from background IAU constellations.`);

  const citations = ["rudhyar_lunation", "elp_2000_82", "meeus_aa"];
  if (houseDetail) citations.push(...houseDetail.citations);

  return {
    headline,
    summary,
    focusNote: phase.focus,
    astronomyNote: astroParts.join(" "),
    tradition: "Synodic Lunation Cycle & Tropical Whole-Sign Context",
    citations: keepCanonicalCitations(citations),
  };
}

// =============================================================================
// 10. STATION RETROGRADE / STATION DIRECT INTERPRETATIONS
// =============================================================================

const STATION_COPY = Object.freeze({
  Mercury: Object.freeze({
    rx: "Apparent motion stalls before sweeping westward across recent degrees, spotlighting editing, scheduling friction, software assumptions, and pending messages that benefit from a second look.",
    activeRx: "Ongoing westward motion keeps focus on editing, scheduling checks, software assumptions, and pending messages that benefit from a second look.",
    direct: "Westward motion stops and resumes eastward prograde travel, helping pending logistics, revised drafts, and postponed conversations lock into settled terms.",
    focusRx: "Back up critical records, verify travel or contract specifics, and revisit older drafts before finalizing.",
    focusDirect: "Move clarified agreements and revised messages forward while keeping margins realistic.",
    mech: "As an inferior planet inside Earth's orbit, Mercury reverses apparent motion when lapping Earth through inferior conjunction.",
  }),
  Venus: Object.freeze({
    rx: "Venus pauses before backtracking westward, shifting focus from new acquisitions to auditing money habits, aesthetic standards, and reciprocity inside existing bonds.",
    activeRx: "Ongoing retrograde motion keeps emphasis on auditing money habits, aesthetic standards, and reciprocity inside existing bonds rather than chasing fresh acquisitions.",
    direct: "Apparent prograde speed resumes, letting clarified desires, pricing decisions, and relational revisions settle into steadier practice.",
    focusRx: "Delay impulsive major styling or luxury commitments; examine what already earns genuine affection and value.",
    focusDirect: "Act cleanly on conclusions reached during the review stretch around budgets and close agreements.",
    mech: "Venus's retrograde loop reflects orbital parallax every ~584-day synodic cycle as it passes between Earth and the Sun.",
  }),
  Mars: Object.freeze({
    rx: "Mars brakes to zero apparent speed before reversing across its opposition arc, drawing heat inward so strategy, pacing, and unresolved frustration can be restructured.",
    activeRx: "Ongoing retrograde motion draws assertive energy inward so tactics, pacing, and recurring frustration can be restructured methodically.",
    direct: "Forward motion restarts, releasing accumulated pressure into deliberate action where revised tactics outperform blunt urgency.",
    focusRx: "Maintain equipment, refine tactics, and inspect recurring bottlenecks rather than escalating open fights.",
    focusDirect: "Resume stalled physical or operational campaigns in disciplined, measured increments.",
    mech: "Mars retrogrades roughly every 26 months as Earth overtakes the slower outer orbit around opposition.",
  }),
  Jupiter: Object.freeze({
    rx: "Jupiter slows near opposition before turning retrograde, trading outward expansion for an honest review of commitments, legal/ethical premises, and sustainable bandwidth.",
    activeRx: "Ongoing retrograde motion favors reviewing existing commitments, legal or ethical premises, and sustainable bandwidth over adding new scope.",
    direct: "Eastward travel resumes, allowing well-vetted growth plans, publishing schedules, and mentoring roles to scale back outward.",
    focusRx: "Audit ongoing obligations and strengthen unit economics before adding fresh scope.",
    focusDirect: "Greenlight vetted proposals that passed scrutiny over the prior four months.",
    mech: "Jupiter's annual ~4-month retrograde occurs because Earth passes inside Jupiter's 11.86-year orbit.",
  }),
  Saturn: Object.freeze({
    rx: "Saturn pauses and turns inward, shifting scrutiny toward existing infrastructure, maintenance debt, authority arrangements, and unspoken structural cracks.",
    activeRx: "Ongoing retrograde motion keeps scrutiny on existing infrastructure, maintenance debt, authority arrangements, and unspoken structural cracks.",
    direct: "Eastward motion returns, converting months of internal revision into binding decisions, firmer schedules, and settled accountability.",
    focusRx: "Inspect load-bearing routines, compliance items, and long commitments before raising new scaffolding.",
    focusDirect: "Finalize overdue structural decisions and lock disciplined cadences back into place.",
    mech: "Saturn traces an apparent retrograde loop roughly 4.5 months each year as Earth overtakes it around opposition.",
  }),
  Uranus: Object.freeze({
    rx: "Uranus halts near station before backtracking, redirecting appetite for disruption inward toward unspoken restlessness, technical debt, and stale private defaults.",
    activeRx: "Ongoing retrograde motion redirects appetite for disruption inward toward unspoken restlessness, technical debt, and stale private defaults.",
    direct: "Prograde travel resumes, surfacing external pivots and tangible system upgrades rehearsed quietly during the retrograde span.",
    focusRx: "Test prototypes internally and examine where autonomy feels quietly cramped.",
    focusDirect: "Execute overdue technological, procedural, or independence shifts cleanly.",
    mech: "Earth passes inside Uranus's 84-year orbit annually, creating an apparent ~5-month retrograde arc.",
  }),
  Neptune: Object.freeze({
    rx: "Neptune pauses before moving westward, stripping thin illusions from ambiguous agreements and bringing diffuse fatigue or unexamined assumptions to plain view.",
    activeRx: "Ongoing retrograde motion keeps pressure on ambiguous agreements, exposing wishful assumptions and diffuse fatigue in plain daylight.",
    direct: "Prograde motion returns, letting creative sensitivity and grounded compassion move outward again with clearer reality checks.",
    focusRx: "Verify facts behind rosy projections and guard restorative sleep and creative quiet.",
    focusDirect: "Channel refined creative intuition into tangible finished work.",
    mech: "Neptune retrogrades roughly 5 months each year purely through Earth–Neptune orbital parallax.",
  }),
  Pluto: Object.freeze({
    rx: "Pluto stops near station and reverses slowly, turning systemic power questions inward toward hidden debts, personal integrity, and patterns quietly ready for retirement.",
    activeRx: "Ongoing retrograde motion turns systemic power questions inward toward hidden debts, personal integrity, and patterns ready for retirement.",
    direct: "Forward motion restarts, making long-brewing structural overhauls and decisive boundary resets unmistakable on the surface.",
    focusRx: "Examine quiet control habits and audit tangled financial or emotional obligations candidly.",
    focusDirect: "Carry through irreversible structural choices honestly and without theatrics.",
    mech: "Pluto's slow ~5.5-month annual retrograde traces orbital parallax against the background starfield.",
  }),
});

export function lookupStationInterpretation({
  planet,
  direction,
  sign = null,
  degFormatted = null,
  house = null,
  timeUnknown = false,
  horizon = null,
  dLonDegPerDay = null,
} = {}) {
  if (typeof planet !== "string" || !STATION_COPY[planet.trim()]) return null;
  if (typeof direction !== "string" || !direction.trim()) return null;

  const p = planet.trim();
  const dirRaw = direction.trim().toLowerCase();
  let mode = null;
  if (dirRaw === "retrograde_active" || dirRaw === "active_retrograde" || dirRaw === "active_rx") {
    mode = "active_rx";
  } else if (dirRaw === "station_retrograde" || dirRaw === "retrograde" || dirRaw === "rx") {
    mode = "station_rx";
  } else if (dirRaw === "station_direct" || dirRaw === "direct") {
    mode = "station_direct";
  } else {
    return null;
  }

  const copy = STATION_COPY[p];
  const safeHouse = timeUnknown === true ? null : normalizeWholeSignHouse(house);
  const houseDetail = safeHouse !== null ? getHouseArenaDetail(safeHouse) : null;
  const signNorm = normalizeSignName(sign);
  const signTone = signNorm ? pickSignTone(signNorm, `station:${p}:${mode}:${signNorm}`) : null;
  const rate = toFiniteNumberOrNull(dLonDegPerDay);

  const locPart = degFormatted && signNorm
    ? ` at ${degFormatted} ${signNorm}`
    : signNorm
      ? ` in ${signNorm}`
      : "";

  const opener = horizonTag(horizon);
  const signClause = signNorm && signTone
    ? ` In tropical ${signNorm}, this registers as ${signTone}.`
    : "";
  const houseClause = houseDetail
    ? ` Inside this chart's ${ORDINALS[houseDetail.house]} house (${houseDetail.domainLabel.toLowerCase()}), focus centers on ${houseDetail.focusPhrase}.`
    : "";

  let headline = "";
  let summary = "";
  let astronomyNote = "";
  let focusNote = "";
  let tradition = "Orbital Station Mechanics & Tropical Astrology";

  if (mode === "active_rx") {
    headline = `${p} Retrograde (Active)${locPart}`;
    summary = `${opener ? `${opener}, ` : ""}${p} is currently retrograde${locPart}, moving westward along its apparent loop. ${copy.activeRx}${signClause}${houseClause}`.trim();
    const rateClause = rate !== null ? ` (${rate.toFixed(3)}°/day)` : "";
    astronomyNote = `Apparent ecliptic speed is currently negative${rateClause}, meaning ${p} is mid-retrograde — not stationing today. ${copy.mech} No planet physically reverses its heliocentric orbit.`;
    focusNote = copy.focusRx;
    tradition = "Apparent Retrograde Motion & Tropical Astrology";
  } else if (mode === "station_rx") {
    headline = `${p} Station Retrograde (Rx)${locPart}`;
    summary = `${opener ? `${opener}, ` : ""}${p} reaches station retrograde${locPart}. ${copy.rx}${signClause}${houseClause}`.trim();
    astronomyNote = `Apparent ecliptic speed (dλ/dt) passes through 0°/day. ${copy.mech} No planet physically reverses its heliocentric orbit.`;
    focusNote = copy.focusRx;
  } else {
    headline = `${p} Station Direct${locPart}`;
    summary = `${opener ? `${opener}, ` : ""}${p} reaches station direct${locPart}. ${copy.direct}${signClause}${houseClause}`.trim();
    astronomyNote = `Apparent ecliptic speed (dλ/dt) passes through 0°/day. ${copy.mech} No planet physically reverses its heliocentric orbit.`;
    focusNote = copy.focusDirect;
  }

  const citations = ["meeus_aa", "jpl_standish", "hand_planets_in_transit", "brennan_hellenistic"];
  if (houseDetail) citations.push(...houseDetail.citations);

  return {
    headline,
    summary,
    astronomyNote,
    focusNote,
    tradition,
    citations: keepCanonicalCitations(citations),
  };
}

// =============================================================================
// 11. SIGN INGRESS INTERPRETATIONS
// =============================================================================

const INGRESS_STYLE = Object.freeze({
  Sun: "shifts the baseline seasonal mood and conscious priority across roughly thirty days",
  Moon: "changes the everyday emotional register and physical tempo for about two and a half days",
  Mercury: "reframes how information is gathered, phrased, debated, and scheduled over several weeks",
  Venus: "reprices taste, social tact, money choices, and standards of mutual care",
  Mars: "alters where friction rises, how conflict plays out, and what pace effort demands",
  Jupiter: "moves the broad year-long window of growth, doctrine, legal posture, and investment appetite",
  Saturn: "redirects multi-year structural pressure, maintenance obligations, and public standards",
  Uranus: "shifts a roughly seven-year field of technical disruption, labor change, and autonomy",
  Neptune: "moves a fourteen-year current of collective myth, aesthetics, ambiguity, and empathy",
  Pluto: "relocates a generational overhaul of power, systemic debt, and institutional redesign",
});

export function lookupSignIngressInterpretation({
  planet,
  fromSign = null,
  toSign,
  house = null,
  timeUnknown = false,
  isPersonal = true,
  horizon = null,
} = {}) {
  if (typeof planet !== "string" || !INGRESS_STYLE[planet.trim()]) return null;
  const target = normalizeSignName(toSign);
  if (!target) return null;

  const p = planet.trim();
  const origin = normalizeSignName(fromSign);
  const profile = BODY_PROFILES[p];
  const styleDesc = INGRESS_STYLE[p];
  const safeHouse = !isPersonal || timeUnknown === true ? null : normalizeWholeSignHouse(house);
  const houseDetail = safeHouse !== null ? getHouseArenaDetail(safeHouse) : null;
  const targetTone = pickSignTone(target, `ingress:${p}:${target}`);

  const headline = `${p} Enters ${target}`;

  const opener = horizonTag(horizon);
  const elementShift = origin && SIGN_ELEMENTS[origin] !== SIGN_ELEMENTS[target]
    ? ` Crossing from ${SIGN_ELEMENTS[origin]} into ${SIGN_ELEMENTS[target]} marks a sharp change in working temperament.`
    : "";
  const houseClause = houseDetail
    ? ` In this chart, the ingress opens your ${ORDINALS[houseDetail.house]} house (${houseDetail.domainLabel.toLowerCase()}), shifting emphasis onto ${houseDetail.focusPhrase}.`
    : "";

  const moveClause = origin ? `moves from ${origin} into ${target}` : `enters ${target}`;
  const summary = `${opener ? `${opener}, ` : ""}${p} ${moveClause} (${targetTone}). This tropical sign boundary ${styleDesc}.${elementShift}${houseClause}`.trim();

  const focusNote = `Adapt ${p}'s ${profile.faculty} to a tempo that is ${targetTone}.`;
  const astronomyNote = `A tropical sign ingress occurs strictly at a 30° multiple of ecliptic longitude (λ) referenced to the March equinox (${p}: ${profile.dailyPace}), independent of IAU constellation boundaries.`;

  const citations = ["meeus_aa", "iau_1976_2000", "ptolemy_tetrabiblos"];
  if (houseDetail) citations.push(...houseDetail.citations);
  else citations.push("tarnas_cosmos_psyche");

  return {
    headline,
    summary,
    astronomyNote,
    focusNote,
    tradition: isPersonal && houseDetail
      ? "Tropical Ecliptic Ingress & Whole-Sign House Activation"
      : "Tropical Ecliptic Ingress (Seasonal Reference Frame)",
    citations: keepCanonicalCitations(citations),
  };
}

// =============================================================================
// 12. METEOR SHOWER NOTES (STRICT LAW 3 — PURE ASTRONOMY ONLY)
// =============================================================================

export function lookupMeteorShowerNote({
  shower,
  isPeak = false,
  daysFromPeak = null,
  moonIllumPct = null,
} = {}) {
  if (!shower || typeof shower !== "object" || typeof shower.name !== "string" || !shower.name.trim()) {
    return null;
  }
  const name = shower.name.trim();
  const radiant = [
    shower.radiantConstellationName,
    shower.radiantConstellation,
    shower.radiantName,
  ].find((v) => typeof v === "string" && v.trim())?.trim() || null;
  const parent = typeof shower.parentBody === "string" && shower.parentBody.trim()
    ? shower.parentBody.trim()
    : null;
  const zhr = toFiniteNumberOrNull(shower.zhr);
  const speedKmS = toFiniteNumberOrNull(shower.speedKmS);
  const dPeak = toFiniteNumberOrNull(daysFromPeak);
  const moonIllum = toFiniteNumberOrNull(moonIllumPct);

  let timingTag = "Active Window";
  if (dPeak === null) {
    timingTag = isPeak ? "Peak Night" : "Active Window";
  } else {
    const absD = Math.abs(dPeak);
    if (absD <= 0.5) timingTag = "Peak Night";
    else if (absD <= 1.5) timingTag = "Near Peak";
    else if (dPeak > 0) timingTag = `Peaks in ${Math.round(absD)}d`;
    else timingTag = `${Math.round(absD)}d Past Peak`;
  }
  const headline = `${name} — ${timingTag}`;

  const originClause = parent
    ? `generated as Earth passes through debris shed by ${parent}`
    : "generated as Earth intersects a recurring interplanetary meteoroid stream";
  const radiantClause = radiant
    ? ` Meteors trace backward along perspective lines toward a radiant in the constellation ${radiant}.`
    : "";
  const speedClause = speedKmS !== null
    ? ` Typical atmospheric entry speed is ${speedKmS.toFixed(0)} km/s.`
    : "";
  const zhrClause = zhr !== null
    ? ` Under ideal Bortle 1–2 dark skies with the radiant at zenith, peak Zenithal Hourly Rate (ZHR) approaches ${Math.round(zhr)} meteors/hour; suburban skies and low radiant altitude yield substantially fewer visible trails.`
    : " Real observed counts depend heavily on local light pollution, horizon obstruction, and radiant altitude.";

  const summary = `The ${name} shower is a pure celestial-mechanics event ${originClause}.${radiantClause}${speedClause}${zhrClause}`.trim();

  let moonGuidance = "Check local moonrise and moonset times to maximize dark-sky contrast.";
  if (moonIllum !== null) {
    if (moonIllum <= 20) {
      moonGuidance = `With the Moon only ${Math.round(moonIllum)}% illuminated, dark-sky contrast favors faint trails as well as bright fireballs.`;
    } else if (moonIllum <= 55) {
      moonGuidance = `A ${Math.round(moonIllum)}% illuminated Moon washes out the faintest streaks when above the horizon; plan viewing for moon-free hours.`;
    } else {
      moonGuidance = `At ${Math.round(moonIllum)}% lunar illumination, bright skyglow suppresses faint meteors; look away from the Moon for brighter streaks and wait for moonset where possible.`;
    }
  }
  const observingNote = `${moonGuidance} Allow 20–30 minutes for dark adaptation and scan roughly 40°–60° away from the radiant with unaided eyes rather than binoculars.`;

  return {
    headline,
    summary,
    observingNote,
    citations: keepCanonicalCitations(["imo_meteor_showers", "meeus_aa"]),
  };
}

// =============================================================================
// 13. SEASONAL MARKER NOTES (EQUINOXES & SOLSTICES — ASTRONOMY FIRST)
// =============================================================================

const SEASONAL_MARKERS = Object.freeze({
  march_equinox: Object.freeze({
    title: "March Equinox",
    solarDeclination: "0°",
    tropicalAnchor: "0° Aries",
    northSeason: "start of astronomical spring",
    southSeason: "start of astronomical autumn",
    geometry: "The Sun crosses the celestial equator northward as solar declination passes 0°. Every latitude receives close to 12 hours of daylight and rises due east, sets due west (apart from minor atmospheric refraction).",
  }),
  june_solstice: Object.freeze({
    title: "June Solstice",
    solarDeclination: "+23.44°",
    tropicalAnchor: "0° Cancer",
    northSeason: "start of astronomical summer (longest day of the year)",
    southSeason: "start of astronomical winter (shortest day of the year)",
    geometry: "Earth's northern axis tilts maximally toward the Sun, placing the subsolar point over the Tropic of Cancer near +23.44° latitude. Daylight reaches its northern maximum and southern minimum.",
  }),
  september_equinox: Object.freeze({
    title: "September Equinox",
    solarDeclination: "0°",
    tropicalAnchor: "0° Libra",
    northSeason: "start of astronomical autumn",
    southSeason: "start of astronomical spring",
    geometry: "The Sun crosses the celestial equator southward as solar declination returns to 0°. Sunrise and sunset shift back toward due east and due west globally as day and night approach equal length.",
  }),
  december_solstice: Object.freeze({
    title: "December Solstice",
    solarDeclination: "-23.44°",
    tropicalAnchor: "0° Capricorn",
    northSeason: "start of astronomical winter (shortest day of the year)",
    southSeason: "start of astronomical summer (longest day of the year)",
    geometry: "Earth's southern axis tilts maximally toward the Sun, placing the subsolar point over the Tropic of Capricorn near -23.44° latitude. Daylight hits its northern minimum and southern maximum.",
  }),
});

function resolveSeasonalMarkerKey(marker) {
  if (marker === null || marker === undefined) return null;
  if (typeof marker === "object") {
    const lon = toFiniteNumberOrNull(marker.solarLonDeg);
    if (lon !== null) {
      const m = ((lon % 360) + 360) % 360;
      if (Math.abs(m - 90) < 5) return "june_solstice";
      if (Math.abs(m - 180) < 5) return "september_equinox";
      if (Math.abs(m - 270) < 5) return "december_solstice";
      if (m < 5 || m > 355) return "march_equinox";
    }
    const raw = [marker.id, marker.name, marker.northernName, marker.southernName, marker.tropicalIngressSign]
      .filter((x) => typeof x === "string" && x.trim())
      .join(" ")
      .toLowerCase();
    return raw ? resolveSeasonalMarkerKey(raw) : null;
  }
  if (typeof marker !== "string" || !marker.trim()) return null;
  const s = marker.trim().toLowerCase();
  if (s.includes("march") || s.includes("vernal") || s.includes("spring") || s.includes("aries")) return "march_equinox";
  if (s.includes("june") || s.includes("summer") || s.includes("cancer")) return "june_solstice";
  if (s.includes("sept") || s.includes("autumn") || s.includes("fall") || s.includes("libra")) return "september_equinox";
  if (s.includes("dec") || s.includes("winter") || s.includes("capricorn")) return "december_solstice";
  return null;
}

export function lookupSeasonalMarkerNote({
  marker,
  hemisphere = null,
} = {}) {
  const key = resolveSeasonalMarkerKey(marker);
  if (!key) return null;
  const info = SEASONAL_MARKERS[key];
  const h = typeof hemisphere === "string" ? hemisphere.trim().toLowerCase() : "";

  let seasonClause = `In the Northern Hemisphere this marks the ${info.northSeason}; in the Southern Hemisphere it marks the ${info.southSeason}.`;
  let headline = info.title;
  if (h.startsWith("n")) {
    seasonClause = `In the Northern Hemisphere, this marks the ${info.northSeason}.`;
    headline = `${info.title} (Northern Hemisphere)`;
  } else if (h.startsWith("s")) {
    seasonClause = `In the Southern Hemisphere, this marks the ${info.southSeason}.`;
    headline = `${info.title} (Southern Hemisphere)`;
  }

  const summary = `${info.geometry} ${seasonClause}`;
  const astronomyNote = `Solar declination: ${info.solarDeclination}. Earth's ~23.44° axial obliquity drives the equinox–solstice cycle, which also defines the cardinal tropical ecliptic anchor (${info.tropicalAnchor}) independently of precessing IAU constellations.`;

  return {
    headline,
    summary,
    astronomyNote,
    citations: keepCanonicalCitations(["meeus_aa", "iau_1976_2000"]),
  };
}
