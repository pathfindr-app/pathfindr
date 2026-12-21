/**
 * Map of the Heavens — Verified Astronomical & Astrological Source Citations
 * ==========================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Canonical bibliography supporting `heavens/` calculations (Law 1 provenance)
 * and original, copyright-respecting interpretive synthesis (Law 3 domain
 * separation between positional astronomy and Western tropical astrology).
 *
 * Integrity policy:
 *   - Real, verifiable historical/scientific works only.
 *   - Zero fabricated ISBNs, zero invented page numbers, zero verbatim quotes
 *     from copyrighted modern texts.
 *   - Strictly original summaries of documented principles.
 */

function deepFreeze(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
  }
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return value;
}

/**
 * Canonical frozen dictionary of 15 verified source citations keyed by stable ID.
 * Each entry follows:
 *   { id, author, title, year, edition, domain, copyrightStatus, openAccessUrl, principlesSummary, verifiedScope }
 */
export const SOURCE_CITATIONS = deepFreeze({
  meeus_aa: {
    id: "meeus_aa",
    author: "Jean Meeus",
    title: "Astronomical Algorithms",
    year: 1998,
    edition: "2nd ed., Willmann-Bell",
    domain: "astronomy",
    copyrightStatus: "copyrighted_reference_formulas_only",
    openAccessUrl: null,
    principlesSummary:
      "Standard practical reference for computational positional astronomy: continuous Julian Day counting, Greenwich Mean Sidereal Time (GMST), IAU 1976 precession rotations, mean obliquity of the ecliptic (Eq. 22.2), apparent solar longitude (Ch. 25), topocentric lunar parallax correction, abridged 36/24-term ELP-2000/82 lunar coordinates, illuminated fraction geometry, and principal lunar phase & eclipse limits.",
    verifiedScope:
      "Ch. 7 (Julian Day), Ch. 12 (GMST / Mean Sidereal Time), Ch. 21 (Precession), Ch. 22 (Mean Obliquity Eq. 22.2), Ch. 25 (Apparent Sun), Ch. 40 (Parallax Correction), Ch. 47 (Position of the Moon, 36/24-term subset), Ch. 48 (Illuminated Fraction), Ch. 49 (Phases of the Moon), and Ch. 54 (Eclipse Limits).",
  },
  jpl_standish: {
    id: "jpl_standish",
    author: "E. M. Standish",
    title: "Keplerian Elements for Approximate Positions of the Major Planets",
    year: 1992,
    edition: "JPL Solar System Dynamics technical memorandum (revised 2006)",
    domain: "astronomy",
    copyrightStatus: "us_government_public_reference",
    openAccessUrl: "https://ssd.jpl.nasa.gov/planets/approx_pos.html",
    principlesSummary:
      "Provides compact heliocentric Keplerian orbital elements and centennial rates relative to the mean ecliptic and equinox of J2000.0 so analytical solvers can compute approximate planetary longitudes, latitudes, and heliocentric distances without downloading full numerical ephemeris kernels.",
    verifiedScope:
      "1800–2050 CE heliocentric orbital element tables (Table 1) covering Mercury–Neptune and the Earth–Moon barycenter in heavens/src/ephemeris/ephemeris.js; Pluto uses supplemental Keplerian elements (a = 39.4817 AU, etc.) rather than Table 1.",
  },
  iau_1976_2000: {
    id: "iau_1976_2000",
    author: "International Astronomical Union (IAU); Eugène Delporte (1930 boundaries)",
    title:
      "IAU 1976 Precession Model, IAU 2000A/2006 Astronomical Conventions & IAU 1930 Constellation Boundaries",
    year: 1976,
    edition:
      "Multi-standard reference: Delporte (1930) IAU constellation boundaries; IAU 1976 precession model; IAU 2000A/2006 astronomical conventions",
    domain: "astronomy",
    copyrightStatus: "public_scientific_standard",
    openAccessUrl: null,
    principlesSummary:
      "Establishes the official 88-constellation celestial partition along J2000-precessed right ascension and declination arcs (Delporte 1930, including disjoint Serpens Caput and Serpens Cauda) alongside standardized equatorial precession and reference-frame conventions linking catalog epochs to coordinates of date.",
    verifiedScope:
      "J2000.0 equatorial precession to date (Meeus Ch. 21 / IAU 1976), IAU 2000A/2006 astronomical conventions, and the 89 closed boundary polygons for the 88 IAU constellations in heavens/data/sky_meta.json.",
  },
  elp_2000_82: {
    id: "elp_2000_82",
    author: "M. Chapront-Touzé & J. Chapront",
    title: "ELP-2000/82: Semi-Analytical Solution for the Motion of the Moon",
    year: 1983,
    edition: "Astronomy & Astrophysics, 124, 50–62 (1983); abridged series in Meeus Ch. 47",
    domain: "astronomy",
    copyrightStatus: "copyrighted_academic_paper_parameters_only",
    openAccessUrl: null,
    principlesSummary:
      "Semi-analytical trigonometric series modeling periodic gravitational perturbations in the Moon's geocentric longitude, latitude, and distance from the Earth–Sun–Moon system and major planets; its truncated main terms yield arcminute-level or better lunar coordinates in compact offline code.",
    verifiedScope:
      "Abridged 36-term longitude/distance and 24-term latitude periodic series subset from Meeus Ch. 47 implemented in heavens/src/ephemeris/ephemeris.js.",
  },
  imo_meteor_showers: {
    id: "imo_meteor_showers",
    author: "International Meteor Organization (IMO)",
    title: "Meteor Shower Calendar / Working List of Visual Meteor Showers",
    year: 2026,
    edition: "Annual Working List & Observational Calendar (ongoing series)",
    domain: "astronomy",
    copyrightStatus: "published_observational_data_attribution_required",
    openAccessUrl: "https://www.imo.net/resources/calendar/",
    principlesSummary:
      "Catalogs annual meteor streams by Earth's orbital solar longitude rather than drifting calendar dates, publishing J2000 radiant coordinates, daily radiant drift parameters, zenithal hourly rates (ZHR) under standardized mag 6.5 dark-sky zenith conditions, atmospheric entry speeds, and parent comets or asteroids.",
    verifiedScope:
      "Major annual shower solar-longitude activity windows, peak solar longitudes, J2000 radiant coordinates, ZHR benchmarks, atmospheric entry velocities, and parent body identifications in sky-events-catalog.js.",
  },
  ptolemy_tetrabiblos: {
    id: "ptolemy_tetrabiblos",
    author: "Claudius Ptolemy",
    title: "Tetrabiblos (Apotelesmatika)",
    year: 150,
    edition: "2nd c. CE classical Greek treatise (public-domain original; modern translations separately copyrighted)",
    domain: "astrology_classical",
    copyrightStatus: "public_domain_ancient_source",
    openAccessUrl: "https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Ptolemy/Tetrabiblos/home.html",
    principlesSummary:
      "Foundational classical synthesis anchoring the Western zodiac to the tropical equinoctial and solstitial points rather than precessing fixed stars. Systematizes the four seasonal cardinal anchors, elemental and modal classifications, planetary domiciles and exaltations, and the five Ptolemaic whole-sign configurations (0°, 60°, 90°, 120°, 180°).",
    verifiedScope:
      "Tropical seasonal zodiac framing (0° Aries equinox ingress), cardinal solstice/equinox anchors, Ptolemaic major aspects, domiciles, exaltations, and elemental qualities.",
  },
  dorotheus_carmen: {
    id: "dorotheus_carmen",
    author: "Dorotheus of Sidon",
    title: "Carmen Astrologicum",
    year: 75,
    edition: "1st c. CE Hellenistic didactic poem (ancient source public domain; modern translations separately copyrighted)",
    domain: "astrology_classical",
    copyrightStatus: "public_domain_ancient_source",
    openAccessUrl: null,
    principlesSummary:
      "Early Hellenistic treatise detailing triplicity rulerships distributed by diurnal or nocturnal sect, elemental harmonies among signs, planetary condition rules, and structured timing traditions used in classical natal and initiative (katarchic) interpretation.",
    verifiedScope:
      "Classical triplicity rulers, diurnal/nocturnal sect distinctions, and foundational Hellenistic timing concepts.",
  },
  valens_anthologies: {
    id: "valens_anthologies",
    author: "Vettius Valens",
    title: "Anthologies",
    year: 175,
    edition: "2nd c. CE Hellenistic compilation (ancient source public domain; modern translations separately copyrighted)",
    domain: "astrology_classical",
    copyrightStatus: "public_domain_ancient_source",
    openAccessUrl: "https://github.com/janegca/latex-valens",
    principlesSummary:
      "Practitioner-focused Hellenistic handbook documenting Whole-Sign house topical meanings, diurnal and nocturnal sect alignments, planetary configurations evaluated by sign and degree, and worked historical chart illustrations of classical planetary condition.",
    verifiedScope:
      "Whole-Sign house structure, sect framework, and classical planetary condition principles.",
  },
  lilly_christian_astrology: {
    id: "lilly_christian_astrology",
    author: "William Lilly",
    title: "Christian Astrology",
    year: 1647,
    edition: "1647 London original edition (public-domain classical English treatise)",
    domain: "astrology_classical",
    copyrightStatus: "public_domain_historical_text",
    openAccessUrl: "https://archive.org/search?query=william+lilly+christian+astrology+1647",
    principlesSummary:
      "Landmark early-modern English compendium synthesizing medieval and Renaissance astrology into operational rules: distinguishing applying (forming) aspects from separating (past) aspects, weighting essential and accidental dignities via structured scoring, and codifying classical horary and electional delineation procedures.",
    verifiedScope:
      "Applying vs. separating aspect orbs, essential dignity scoring framework, and classical horary/elective clarity.",
  },
  hand_planets_in_transit: {
    id: "hand_planets_in_transit",
    author: "Robert Hand",
    title: "Planets in Transit: Life Cycles for Living",
    year: 1976,
    edition:
      "Para Research, 1976 (original edition; later printings/distribution via Whitford Press/Schiffer Publishing)",
    domain: "astrology_modern",
    copyrightStatus: "copyrighted_modern_original_synthesis_only",
    openAccessUrl: null,
    principlesSummary:
      "Modern developmental reference framing transits as dynamic interactions between moving planetary cycles and natal chart points, integrating aspect geometry with activated house domains and distinguishing brief inner-planet triggers from longer outer-planet developmental phases.",
    verifiedScope:
      "High-level conceptual synthesis of transit-to-natal aspect dynamics and house activation; zero verbatim text reproduced.",
  },
  brennan_hellenistic: {
    id: "brennan_hellenistic",
    author: "Chris Brennan",
    title: "Hellenistic Astrology: The Study of Fate and Fortune",
    year: 2017,
    edition: "Amor Fati Publications, 2017 (modern commercial text)",
    domain: "astrology_modern",
    copyrightStatus: "copyrighted_modern_original_synthesis_only",
    openAccessUrl: null,
    principlesSummary:
      "Modern historical and technical survey reconstructing Greco-Roman horoscopic doctrine: the conceptual rationale for Whole-Sign houses, diurnal and nocturnal sect polarity, sign-based versus degree-based aspects, and classical mitigation or intensification conditions.",
    verifiedScope:
      "High-level synthesis of Whole-Sign houses, sect, and Hellenistic condition doctrine; zero verbatim text reproduced.",
  },
  george_ancient_astrology: {
    id: "george_ancient_astrology",
    author: "Demetra George",
    title: "Ancient Astrology in Theory and Practice: A Manual of Traditional Techniques",
    year: 2019,
    edition:
      "Two-volume set: Vol. 1 (2019) & Vol. 2 (2022), Rubedo Press (modern commercial text)",
    domain: "astrology_modern",
    copyrightStatus: "copyrighted_modern_original_synthesis_only",
    openAccessUrl: null,
    principlesSummary:
      "Two-volume modern training manual systematically presenting traditional diagnostic steps for evaluating planetary strength and condition, including essential dignity tables, sect alignment, solar visibility phases, and Hellenistic bonification and maltreatment concepts.",
    verifiedScope:
      "High-level synthesis of essential dignity, sect, and bonification/maltreatment concepts; zero verbatim text reproduced.",
  },
  greene_psychological: {
    id: "greene_psychological",
    author: "Liz Greene",
    title: "Saturn: A New Look at an Old Devil (1976) & Relating (1977)",
    year: 1976,
    edition:
      "Two separate works: Saturn (1976) & Relating (1977), modern psychological astrology texts",
    domain: "astrology_modern",
    copyrightStatus: "copyrighted_modern_original_synthesis_only",
    openAccessUrl: null,
    principlesSummary:
      "Connects symbolic planetary archetypes and interpersonal aspects with depth-psychology concepts, treating challenging contacts such as Saturnine limits or hard relational angles as developmental patterns involving projection, boundary work, and conscious integration rather than fatalistic verdicts.",
    verifiedScope:
      "High-level synthesis of psychological and relational archetype framing; zero verbatim text reproduced.",
  },
  tarnas_cosmos_psyche: {
    id: "tarnas_cosmos_psyche",
    author: "Richard Tarnas",
    title: "Cosmos and Psyche: Intimations of a New World View",
    year: 2006,
    edition: "Viking, 2006 (modern commercial text)",
    domain: "astrology_modern",
    copyrightStatus: "copyrighted_modern_original_synthesis_only",
    openAccessUrl: null,
    principlesSummary:
      "Proposes an archetypal correlation framework examining long-duration synodic alignments among the outer planets (Jupiter through Pluto) alongside broad historical, cultural, and collective creative epochs, emphasizing multivalent thematic motifs rather than literal event prediction.",
    verifiedScope:
      "High-level synthesis of outer-planet archetypal and collective mundane cycle framing; zero verbatim text reproduced.",
  },
  rudhyar_lunation: {
    id: "rudhyar_lunation",
    author: "Dane Rudhyar",
    title: "The Lunation Cycle: A Key to the Understanding of Personality",
    year: 1967,
    edition:
      "Servire, Wassenaar/The Hague (1967 first edition); Shambhala (c. 1971); later Aurora Press paperback reprints",
    domain: "astrology_modern",
    copyrightStatus: "copyrighted_modern_original_synthesis_only",
    openAccessUrl: null,
    principlesSummary:
      "Recasts the monthly Sun–Moon elongation cycle as a continuous eight-phase developmental arc spanning 45° sectors from New Moon through Full Moon and back to Balsamic closure, emphasizing holistic phase context over isolated aspect snapshots.",
    verifiedScope:
      "High-level synthesis of the eight-phase solilunar cycle framework; zero verbatim text reproduced.",
  },
});

/**
 * Prioritized owner reference-supply wishlist (rank 1..8) for deeper offline
 * scholarly distillation while respecting publisher and translator copyrights.
 */
export const OWNER_EBOOK_WISHLIST = deepFreeze([
  {
    priority: 1,
    id: "meeus_aa",
    title: "Astronomical Algorithms (2nd ed.)",
    author: "Jean Meeus",
    category: "Astronomy & Ephemeris Verification",
    whyUseful:
      "Primary benchmark for checking lunar phase instants, eclipse geometry, equation of time, nutation, and rise/set/twilight extensions against our JS solver.",
    formatNote: "Print/ebook reference; verify algorithms numerically without reproducing prose.",
    copyrightNote: "Copyrighted commercial reference — formulas/numerical checks only.",
  },
  {
    priority: 2,
    id: "hand_planets_in_transit",
    title: "Planets in Transit: Life Cycles for Living",
    author: "Robert Hand",
    category: "Modern Transit Delineation",
    whyUseful:
      "Benchmarks consistent tone, house-transit pairing logic, and nuance across inner vs. outer planet transits for writing original Pathfindr synthesis copy.",
    formatNote: "Commercial ebook or print edition supplied locally for private study.",
    copyrightNote: "Copyrighted — original synthesis only; zero paraphrased-verbatim passages.",
  },
  {
    priority: 3,
    id: "george_ancient_astrology",
    title: "Ancient Astrology in Theory and Practice (Vol. 1 & Vol. 2)",
    author: "Demetra George",
    category: "Traditional Planetary Condition",
    whyUseful:
      "Clearest step-by-step rubric for essential dignity, sect, visibility phases, bonification, and maltreatment if Pathfindr adds deterministic condition badges.",
    formatNote: "Two-volume print/ebook reference (Rubedo Press, 2019 & 2022).",
    copyrightNote: "Copyrighted — distill rules and structured citations into original code/copy.",
  },
  {
    priority: 4,
    id: "brennan_hellenistic",
    title: "Hellenistic Astrology: The Study of Fate and Fortune",
    author: "Chris Brennan",
    category: "Hellenistic Theory & Provenance",
    whyUseful:
      "Cross-checks historical attribution accuracy for Whole-Sign houses, sect, sign-based aspects, and classical timing methods cited in UI tooltips.",
    formatNote: "Print or authorized digital copy (Amor Fati Publications, 2017).",
    copyrightNote: "Copyrighted — use for historical fact-checking and original summaries.",
  },
  {
    priority: 5,
    id: "ptolemy_tetrabiblos",
    title: "Tetrabiblos (trans. F. E. Robbins or Robert Schmidt)",
    author: "Claudius Ptolemy",
    category: "Classical Primary Source",
    whyUseful:
      "Grounds Pathfindr's tropical seasonal zodiac, cardinal ingress definitions, elemental qualities, and classical aspect rationale directly in the primary treatise.",
    formatNote: "Ancient Greek original is public domain; prefer reputable scholarly English editions (Loeb/Robbins or Project Hindsight/Schmidt).",
    copyrightNote: "Underlying 2nd c. CE treatise is public domain; modern translation text remains copyrighted.",
  },
  {
    priority: 6,
    id: "lilly_christian_astrology",
    title: "Christian Astrology (1647)",
    author: "William Lilly",
    category: "Classical Primary Source (Public Domain)",
    whyUseful:
      "Direct source for classical orb tables, applying vs. separating distinctions, reception, and essential dignity scoring weights.",
    formatNote: "1647 scanned facsimiles and clean public-domain digital transcriptions are widely accessible.",
    copyrightNote: "1647 original text is public domain; verify any modern editorial apparatus separately.",
  },
  {
    priority: 7,
    id: "rudhyar_lunation",
    title: "The Lunation Cycle",
    author: "Dane Rudhyar",
    category: "Solilunar Phase Framing",
    whyUseful:
      "Deepens Pathfindr's eight-phase Moon-cycle narrative framing across New, Crescent, Quarter, Gibbous, Full, Disseminating, Last Quarter, and Balsamic arcs.",
    formatNote:
      "Print or authorized digital edition (orig. Servire 1967; Shambhala c. 1971; later Aurora Press reprints).",
    copyrightNote: "Copyrighted — original thematic synthesis only.",
  },
  {
    priority: 8,
    id: "greene_psychological",
    title: "Saturn: A New Look at an Old Devil & Relating",
    author: "Liz Greene",
    category: "Psychological & Relational Framing",
    whyUseful:
      "Informs grounded, non-fatalistic psychological phrasing for hard Saturn aspects and interpersonal synastry/composite insights.",
    formatNote: "Print or authorized ebooks (1976 / 1977 works).",
    copyrightNote: "Copyrighted — conceptual psychology framing only; zero verbatim borrowing.",
  },
]);

/**
 * Retrieve a single frozen citation entry by canonical ID, or `null` if missing/invalid.
 * Safe against prototype-key collisions (e.g., `"toString"`, `"__proto__"`).
 */
export function getCitationById(id) {
  if (typeof id !== "string") return null;
  const key = id.trim();
  if (key === "") return null;
  return Object.prototype.hasOwnProperty.call(SOURCE_CITATIONS, key)
    ? SOURCE_CITATIONS[key]
    : null;
}

/**
 * Resolve an array of citation IDs into deduplicated frozen citation objects.
 * Never throws; drops unknown or non-string entries while preserving first-seen order.
 */
export function resolveCitations(ids) {
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  const resolved = [];
  for (const rawId of ids) {
    const entry = getCitationById(rawId);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      resolved.push(entry);
    }
  }
  return resolved;
}

/**
 * Partition citation IDs into deduplicated `{ valid, missing }` string arrays.
 * Never throws; reports unknown, blank, or non-string entries in `missing`.
 */
export function verifyCitationIds(ids) {
  if (!Array.isArray(ids)) {
    return { valid: [], missing: [] };
  }
  const seenValid = new Set();
  const seenMissing = new Set();
  const valid = [];
  const missing = [];
  for (const rawId of ids) {
    const entry = getCitationById(rawId);
    if (entry) {
      if (!seenValid.has(entry.id)) {
        seenValid.add(entry.id);
        valid.push(entry.id);
      }
    } else {
      const label = typeof rawId === "string" ? rawId.trim() : String(rawId);
      if (!seenMissing.has(label)) {
        seenMissing.add(label);
        missing.push(label);
      }
    }
  }
  return { valid, missing };
}
