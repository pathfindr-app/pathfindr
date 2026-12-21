/**
 * Map of the Heavens — Annual Sky Events, Phases & Orbital Facts Catalog
 * ======================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Strictly obeys heavens/AGENTS.md Laws 1–4:
 *   - Law 1: Real IMO meteor shower parameters, Meeus/IAU cardinal solar
 *     longitude markers, and JPL Standish (1992/2006) Table 1 orbital rates.
 *     Constellation IAU codes and names match `heavens/data/sky_meta.json`.
 *   - Law 2: All numeric helper checks route through `toFiniteNumberOrNull`
 *     and `mod360` from `../ephemeris/compass-engine.js` (zero null->0 coercion).
 *   - Law 3: Strict separation between astronomical sky phenomena (meteor
 *     showers, seasonal geometry, orbital cadence, illuminated fraction) and
 *     Western tropical astrological traditions (cardinal ingresses, solilunar
 *     octant symbolism).
 */

import { mod360, toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const DEG2RAD = Math.PI / 180.0;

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

function radecDegToJ2000UnitVec(raDeg, decDeg) {
  const ra = toFiniteNumberOrNull(raDeg);
  const dec = toFiniteNumberOrNull(decDeg);
  if (ra === null || dec === null) return null;
  const r = ra * DEG2RAD;
  const d = dec * DEG2RAD;
  const cd = Math.cos(d);
  return Object.freeze([
    cd * Math.cos(r),
    cd * Math.sin(r),
    Math.sin(d),
  ]);
}

/**
 * 10 major annual IMO meteor showers indexed by solar longitude (lambda_Sun).
 * Meteor showers are atmospheric debris-stream encounters (pure astronomy),
 * NOT astrological signs, houses, or planetary aspects (Law 3).
 *
 * `radiantConstellationIau` preserves the shower's traditional namesake IAU
 * constellation, while `actualPolygonIau` records the exact J2000 Delporte
 * boundary polygon hit by `radiantJ2000Vec` in `heavens/data/sky_meta.json`.
 */
export const METEOR_SHOWERS = deepFreeze([
  {
    id: "quadrantids",
    name: "Quadrantids",
    peakSolarLonDeg: 283.16,
    activeStartSolarLonDeg: 278.0,
    activeEndSolarLonDeg: 288.0,
    radiantRaDeg: 230.0,
    radiantDecDeg: 49.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(230.0, 49.0),
    radiantConstellationIau: "Boo",
    radiantConstellationName: "Bo\u00f6tes",
    actualPolygonIau: "Boo",
    zhr: 120,
    speedKmS: 41,
    parentBody: "2003 EH1",
    typicalPeakLabel: "Jan 3\u20134",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Typical peak ZHR is ~80\u2013120 during a sharp window of only a few hours; radiant lies in northern Bo\u00f6tes (historically Quadrans Muralis), best viewed pre-dawn from northern latitudes.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "lyrids",
    name: "Lyrids",
    peakSolarLonDeg: 32.32,
    activeStartSolarLonDeg: 24.0,
    activeEndSolarLonDeg: 36.0,
    radiantRaDeg: 271.0,
    radiantDecDeg: 34.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(271.0, 34.0),
    radiantConstellationIau: "Lyr",
    radiantConstellationName: "Lyra",
    actualPolygonIau: "Her",
    zhr: 18,
    speedKmS: 49,
    parentBody: "C/1861 G1 (Thatcher)",
    typicalPeakLabel: "Apr 22\u201323",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Reliable mid-strength shower with medium-fast meteors and occasional bright persistent trains; peak ZHR is ~18. Named for nearby Lyra (near Vega); its J2000 peak radiant (RA 271°, Dec +34°) lies just across the IAU border in eastern Hercules.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "eta_aquariids",
    name: "Eta Aquariids",
    peakSolarLonDeg: 45.5,
    activeStartSolarLonDeg: 29.0,
    activeEndSolarLonDeg: 68.0,
    radiantRaDeg: 338.0,
    radiantDecDeg: -1.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(338.0, -1.0),
    radiantConstellationIau: "Aqr",
    radiantConstellationName: "Aquarius",
    actualPolygonIau: "Aqr",
    zhr: 50,
    speedKmS: 66,
    parentBody: "1P/Halley",
    typicalPeakLabel: "May 5\u20136",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Fast pre-dawn stream from Halley's Comet with a broad peak around ZHR ~50; favors tropical and southern-hemisphere skies where Aquarius rises higher before twilight.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "southern_delta_aquariids",
    name: "Southern Delta Aquariids",
    peakSolarLonDeg: 127.0,
    activeStartSolarLonDeg: 110.0,
    activeEndSolarLonDeg: 150.0,
    radiantRaDeg: 340.0,
    radiantDecDeg: -16.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(340.0, -16.0),
    radiantConstellationIau: "Aqr",
    radiantConstellationName: "Aquarius",
    actualPolygonIau: "Aqr",
    zhr: 25,
    speedKmS: 41,
    parentBody: "96P/Machholz",
    typicalPeakLabel: "Jul 30\u201331",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Broad, steady medium-speed shower (ZHR ~25) associated with comet 96P/Machholz; best viewed after midnight from tropical and southern-hemisphere latitudes where Aquarius climbs higher.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "perseids",
    name: "Perseids",
    peakSolarLonDeg: 140.0,
    activeStartSolarLonDeg: 114.0,
    activeEndSolarLonDeg: 152.0,
    radiantRaDeg: 48.0,
    radiantDecDeg: 58.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(48.0, 58.0),
    radiantConstellationIau: "Per",
    radiantConstellationName: "Perseus",
    actualPolygonIau: "Cas",
    zhr: 100,
    speedKmS: 59,
    parentBody: "109P/Swift-Tuttle",
    typicalPeakLabel: "Aug 12\u201313",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Dependable high-rate northern-summer shower (ZHR ~100) known for swift bright meteors and frequent trains; rates climb after midnight. Its J2000 peak radiant (RA 48°, Dec +58°) sits right along the Perseus\u2013Cassiopeia IAU boundary.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "draconids",
    name: "Draconids",
    peakSolarLonDeg: 195.4,
    activeStartSolarLonDeg: 193.0,
    activeEndSolarLonDeg: 198.0,
    radiantRaDeg: 262.0,
    radiantDecDeg: 54.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(262.0, 54.0),
    radiantConstellationIau: "Dra",
    radiantConstellationName: "Draco",
    actualPolygonIau: "Dra",
    zhr: 10,
    speedKmS: 20,
    parentBody: "21P/Giacobini-Zinner",
    typicalPeakLabel: "Oct 8\u20139",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Slow, gentle evening-peak shower because Draco sits highest after dusk; nominal ZHR is ~10 or lower but highly variable with occasional strong outbursts near parent-comet perihelion.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "orionids",
    name: "Orionids",
    peakSolarLonDeg: 208.0,
    activeStartSolarLonDeg: 189.0,
    activeEndSolarLonDeg: 226.0,
    radiantRaDeg: 95.0,
    radiantDecDeg: 16.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(95.0, 16.0),
    radiantConstellationIau: "Ori",
    radiantConstellationName: "Orion",
    actualPolygonIau: "Ori",
    zhr: 20,
    speedKmS: 66,
    parentBody: "1P/Halley",
    typicalPeakLabel: "Oct 21\u201322",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Earth's second annual crossing of Halley's Comet debris stream; produces fast meteors (ZHR ~20) over a broad plateau visible from both hemispheres after midnight.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "leonids",
    name: "Leonids",
    peakSolarLonDeg: 235.27,
    activeStartSolarLonDeg: 224.0,
    activeEndSolarLonDeg: 248.0,
    radiantRaDeg: 152.0,
    radiantDecDeg: 22.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(152.0, 22.0),
    radiantConstellationIau: "Leo",
    radiantConstellationName: "Leo",
    actualPolygonIau: "Leo",
    zhr: 15,
    speedKmS: 71,
    parentBody: "55P/Tempel-Tuttle",
    typicalPeakLabel: "Nov 17\u201318",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Among the fastest major annual streams (71 km/s) due to head-on retrograde geometry; typical ZHR is ~15 with rare historic storm cycles near 33-year comet returns.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "geminids",
    name: "Geminids",
    peakSolarLonDeg: 262.2,
    activeStartSolarLonDeg: 251.0,
    activeEndSolarLonDeg: 268.0,
    radiantRaDeg: 112.0,
    radiantDecDeg: 33.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(112.0, 33.0),
    radiantConstellationIau: "Gem",
    radiantConstellationName: "Gemini",
    actualPolygonIau: "Gem",
    zhr: 150,
    speedKmS: 35,
    parentBody: "3200 Phaethon",
    typicalPeakLabel: "Dec 13\u201314",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Typically the strongest reliable annual shower (IMO nominal peak ZHR ~120\u2013150/hr), notable for dense, moderate-speed rocky-asteroid debris from 3200 Phaethon visible from evening through pre-dawn.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
  {
    id: "ursids",
    name: "Ursids",
    peakSolarLonDeg: 270.7,
    activeStartSolarLonDeg: 265.0,
    activeEndSolarLonDeg: 275.0,
    radiantRaDeg: 217.0,
    radiantDecDeg: 76.0,
    radiantJ2000Vec: radecDegToJ2000UnitVec(217.0, 76.0),
    radiantConstellationIau: "UMi",
    radiantConstellationName: "Ursa Minor",
    actualPolygonIau: "UMi",
    zhr: 10,
    speedKmS: 33,
    parentBody: "8P/Tuttle",
    typicalPeakLabel: "Dec 22\u201323",
    observingNote:
      "Pure atmospheric meteoroid-debris event (not an astrological sign or aspect). Modest solstice-week northern shower (ZHR ~10, occasional short enhancements) radiating from circumpolar Ursa Minor; unobservable from most southern latitudes.",
    citations: ["imo_meteor_showers", "iau_1976_2000"],
  },
]);

/**
 * 4 cardinal solar longitude markers (equinoxes and solstices).
 * Astronomical season definitions are strictly distinguished from tropical
 * zodiac ingress labels (Law 3).
 */
export const SEASONAL_MARKERS = deepFreeze([
  {
    id: "vernal_equinox",
    name: "March Equinox",
    northernName: "Vernal Equinox (Spring)",
    southernName: "Autumnal Equinox (Autumn)",
    solarLonDeg: 0,
    tropicalIngressSign: "Aries",
    astronomyNote:
      "Sun crosses the celestial equator northward (declination 0°), defining the origin of tropical ecliptic longitude (λ_Sun = 0°); roughly equal day and night globally. Because of axial precession, the Sun lies in astronomical constellation Pisces rather than Aries.",
    citations: ["meeus_aa", "iau_1976_2000"],
    tropicalAnchorCitations: ["ptolemy_tetrabiblos"],
  },
  {
    id: "june_solstice",
    name: "June Solstice",
    northernName: "Summer Solstice (Longest Day)",
    southernName: "Winter Solstice (Shortest Day)",
    solarLonDeg: 90,
    tropicalIngressSign: "Cancer",
    astronomyNote:
      "Sun reaches its maximum northern declination (≈ +23.44°, equal to Earth's obliquity of date) at λ_Sun = 90°; marks peak daylight duration in the Northern Hemisphere and minimum daylight in the Southern Hemisphere.",
    citations: ["meeus_aa", "iau_1976_2000"],
    tropicalAnchorCitations: ["ptolemy_tetrabiblos"],
  },
  {
    id: "autumnal_equinox",
    name: "September Equinox",
    northernName: "Autumnal Equinox (Autumn)",
    southernName: "Vernal Equinox (Spring)",
    solarLonDeg: 180,
    tropicalIngressSign: "Libra",
    astronomyNote:
      "Sun crosses the celestial equator southward (declination 0°) at λ_Sun = 180°, giving nearly equal day and night across latitudes and initiating the southward half of the solar year.",
    citations: ["meeus_aa", "iau_1976_2000"],
    tropicalAnchorCitations: ["ptolemy_tetrabiblos"],
  },
  {
    id: "december_solstice",
    name: "December Solstice",
    northernName: "Winter Solstice (Shortest Day)",
    southernName: "Summer Solstice (Longest Day)",
    solarLonDeg: 270,
    tropicalIngressSign: "Capricorn",
    astronomyNote:
      "Sun reaches its maximum southern declination (≈ -23.44°) at λ_Sun = 270°; marks minimum daylight duration in the Northern Hemisphere and peak daylight in the Southern Hemisphere.",
    citations: ["meeus_aa", "iau_1976_2000"],
    tropicalAnchorCitations: ["ptolemy_tetrabiblos"],
  },
]);

/**
 * 8-phase solilunar cycle definitions keyed by the exact phase names emitted
 * by `heavens/src/ephemeris/ephemeris.js`.
 *
 * Centered 45° elongation bands partition `[0°, 360°)` continuously without
 * overlap (note `New Moon` wraps across `337.5° -> 22.5°`). Instantaneous
 * display labeling in `ephemeris.js` uses tighter illuminated-fraction gates
 * (Meeus Ch. 48: <2% New, >98% Full, 50% ± 4% Quarters), while Rudhyar's
 * interpretive cycle starts each 45° octant at the exact phase angle.
 */
export const LUNAR_PHASE_DEFINITIONS = deepFreeze({
  "New Moon": {
    name: "New Moon",
    elongTargetDeg: 0,
    elongMinDeg: 337.5,
    elongMaxDeg: 22.5,
    isPrimaryQuarter: true,
    cycleRole: "Conjunction & Seed",
    astronomyNote:
      "Geocentric ecliptic elongation near 0°; the sunlit lunar hemisphere faces away from Earth (< ~3.8% lit inside this 45° centered band; ephemeris.js tags instantaneous New Moon below 2% illuminated). Best window for dark-sky observing.",
    traditionalNote:
      "In Rudhyar's eight-phase solilunar cycle (0°–45° sector), marks fresh initiation, quiet reset, and emerging intent before visible light returns.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
  "Waxing Crescent": {
    name: "Waxing Crescent",
    elongTargetDeg: 45,
    elongMinDeg: 22.5,
    elongMaxDeg: 67.5,
    isPrimaryQuarter: false,
    cycleRole: "Emergence & Momentum",
    astronomyNote:
      "Growing eastern elongation from the Sun (~3.8%–30.9% illuminated across this centered band). Appears low above the western horizon shortly after sunset, exhibiting earthshine on the dark disc when the crescent is slender.",
    traditionalNote:
      "Corresponds to the Crescent phase (45°–90° in Rudhyar's octant arc), symbolizing tentative differentiation, curiosity, and early commitment to a new cycle.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
  "First Quarter": {
    name: "First Quarter",
    elongTargetDeg: 90,
    elongMinDeg: 67.5,
    elongMaxDeg: 112.5,
    isPrimaryQuarter: true,
    cycleRole: "Opening Square & Action",
    astronomyNote:
      "Exact quadrature occurs at 90° elongation (half-lit disc; ephemeris.js tags instantaneous First Quarter within 50% ± 4% illuminated). Rises near local solar noon, transits near sunset, and sets near midnight.",
    traditionalNote:
      "Rudhyar's First Quarter sector (90°–135°) frames constructive friction: clearing early obstacles and making a tangible decision that carries intent into form.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
  "Waxing Gibbous": {
    name: "Waxing Gibbous",
    elongTargetDeg: 135,
    elongMinDeg: 112.5,
    elongMaxDeg: 157.5,
    isPrimaryQuarter: false,
    cycleRole: "Refinement & Preparation",
    astronomyNote:
      "More than half illuminated and still brightening (~69.1%–96.2% lit across this centered band). Dominates the evening sky before midnight; oblique lighting along the terminator highlights highland craters.",
    traditionalNote:
      "Maps to Rudhyar's Gibbous sector (135°–180°), emphasizing adjustment, craft, analysis, and perfecting details prior to peak visibility.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
  "Full Moon": {
    name: "Full Moon",
    elongTargetDeg: 180,
    elongMinDeg: 157.5,
    elongMaxDeg: 202.5,
    isPrimaryQuarter: true,
    cycleRole: "Opposition & Culmination",
    astronomyNote:
      "Geocentric ecliptic elongation near 180° (> ~96.2% lit inside this centered band; ephemeris.js tags instantaneous Full Moon above 98% illuminated). Rises near sunset, transits near midnight, and brightens the night sky enough to mask faint stars.",
    traditionalNote:
      "Rudhyar's Full Moon sector (180°–225°) highlights culmination, illumination, relational feedback, and objective awareness of what began at the New Moon.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
  "Waning Gibbous": {
    name: "Waning Gibbous",
    elongTargetDeg: 225,
    elongMinDeg: 202.5,
    elongMaxDeg: 247.5,
    isPrimaryQuarter: false,
    cycleRole: "Distribution & Sharing",
    astronomyNote:
      "Illumination decreases after opposition (~96.2% down to ~69.1% lit across this centered band). Rises later each evening after sunset and lingers high into the pre-dawn sky.",
    traditionalNote:
      "Known as the Disseminating phase (225°–270°) in Rudhyar's framework: translating insight into shared lessons, storytelling, and practical distribution.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
  "Last Quarter": {
    name: "Last Quarter",
    elongTargetDeg: 270,
    elongMinDeg: 247.5,
    elongMaxDeg: 292.5,
    isPrimaryQuarter: true,
    cycleRole: "Closing Square & Reorientation",
    astronomyNote:
      "Exact waning quadrature occurs at 270° elongation (half-lit disc opposite First Quarter; ephemeris.js tags instantaneous Last Quarter within 50% ± 4% illuminated). Rises near midnight and sits overhead near sunrise.",
    traditionalNote:
      "Rudhyar's Last Quarter sector (270°–315°) underscores reassessment, editing down outdated commitments, and reorienting priorities for the next cycle.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
  "Waning Crescent": {
    name: "Waning Crescent",
    elongTargetDeg: 315,
    elongMinDeg: 292.5,
    elongMaxDeg: 337.5,
    isPrimaryQuarter: false,
    cycleRole: "Release & Closure",
    astronomyNote:
      "Final shrinking crescent before conjunction (~30.9% down to ~3.8% lit across this centered band). Appears low in the eastern sky ahead of sunrise, restoring dark evening skies for deep-sky viewing.",
    traditionalNote:
      "Called the Balsamic phase (315°–360°) in Rudhyar's cycle, associated with rest, distillation, letting go, and clearing space before renewal.",
    citations: ["meeus_aa", "elp_2000_82", "rudhyar_lunation"],
  },
});

/**
 * Astronomical mean orbital motions, periods, synodic cadences, and naked-eye
 * visibility for the 12 core ephemeris bodies/points.
 * Mean daily rates and synodic periods derive directly from JPL Standish
 * (1992/2006) Table 1 (`PLANET_ELEMENTS` in `ephemeris.js`) and Meeus Ch. 47.
 * Each record explicitly labels `motionFrame` ("geocentric" vs "heliocentric")
 * and exposes both `heliocentricMeanDailyMotionDeg` and `geocentricMeanDailyMotionDeg`
 * so inferior planets (Mercury, Venus) are never mistaken for 4.09°/d geocentric movers.
 */
export const SYNODIC_ORBITAL_FACTS = deepFreeze({
  Sun: {
    motionFrame: "geocentric",
    meanDailyMotionDeg: 0.985609,
    geocentricMeanDailyMotionDeg: 0.985609,
    heliocentricMeanDailyMotionDeg: null,
    orbitalPeriodLabel: "365.24 d tropical / 365.26 d sidereal (Earth orbit)",
    synodicPeriodDays: null,
    retrogradeCadence: "Never retrograde (apparent solar motion along the ecliptic)",
    nakedEye: true,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Moon: {
    motionFrame: "geocentric",
    meanDailyMotionDeg: 13.176358,
    geocentricMeanDailyMotionDeg: 13.176358,
    heliocentricMeanDailyMotionDeg: null,
    orbitalPeriodLabel: "27.32 d sidereal / 29.53 d synodic",
    synodicPeriodDays: 29.53,
    retrogradeCadence: "Never retrograde (prograde geocentric motion)",
    nakedEye: true,
    citations: ["elp_2000_82", "meeus_aa"],
  },
  Mercury: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 4.092339,
    heliocentricMeanDailyMotionDeg: 4.092339,
    geocentricMeanDailyMotionDeg: 0.985609,
    geocentricTypicalDirectDegPerDay: 1.383,
    geocentricSpeedRangeDegPerDay: [-1.4, 2.2],
    orbitalPeriodLabel: "87.97 d heliocentric (0.24 yr; stays within ~28° of Sun geocentrically)",
    synodicPeriodDays: 115.88,
    retrogradeCadence: "~3 times per year (~21\u201324 days each)",
    nakedEye: true,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Venus: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 1.60213,
    heliocentricMeanDailyMotionDeg: 1.60213,
    geocentricMeanDailyMotionDeg: 0.985609,
    geocentricTypicalDirectDegPerDay: 1.2,
    geocentricSpeedRangeDegPerDay: [-0.63, 1.26],
    orbitalPeriodLabel: "224.70 d heliocentric (0.62 yr; stays within ~47° of Sun geocentrically)",
    synodicPeriodDays: 583.92,
    retrogradeCadence: "Every ~19 months (~584 d; ~40\u201342 days each)",
    nakedEye: true,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Mars: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 0.524033,
    heliocentricMeanDailyMotionDeg: 0.524033,
    geocentricMeanDailyMotionDeg: 0.524033,
    orbitalPeriodLabel: "686.98 d (1.88 yr)",
    synodicPeriodDays: 779.94,
    retrogradeCadence: "Every ~26 months (~780 d; ~60\u201380 days each)",
    nakedEye: true,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Jupiter: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 0.083087,
    heliocentricMeanDailyMotionDeg: 0.083087,
    geocentricMeanDailyMotionDeg: 0.083087,
    orbitalPeriodLabel: "4,332.8 d (11.86 yr)",
    synodicPeriodDays: 398.88,
    retrogradeCadence: "Every ~13 months (~399 d; ~120 days each)",
    nakedEye: true,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Saturn: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 0.03347,
    heliocentricMeanDailyMotionDeg: 0.03347,
    geocentricMeanDailyMotionDeg: 0.03347,
    orbitalPeriodLabel: "10,755.9 d (29.45 yr)",
    synodicPeriodDays: 378.1,
    retrogradeCadence: "Every ~12.4 months (~378 d; ~138 days each)",
    nakedEye: true,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Uranus: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 0.011731,
    heliocentricMeanDailyMotionDeg: 0.011731,
    geocentricMeanDailyMotionDeg: 0.011731,
    orbitalPeriodLabel: "30,687.4 d (84.02 yr)",
    synodicPeriodDays: 369.66,
    retrogradeCadence: "Every ~12.1 months (~370 d; ~150 days each)",
    nakedEye: false,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Neptune: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 0.005981,
    heliocentricMeanDailyMotionDeg: 0.005981,
    geocentricMeanDailyMotionDeg: 0.005981,
    orbitalPeriodLabel: "60,189.7 d (164.79 yr)",
    synodicPeriodDays: 367.49,
    retrogradeCadence: "Every ~12.1 months (~367 d; ~158 days each)",
    nakedEye: false,
    citations: ["jpl_standish", "meeus_aa"],
  },
  Pluto: {
    motionFrame: "heliocentric",
    meanDailyMotionDeg: 0.003976,
    heliocentricMeanDailyMotionDeg: 0.003976,
    geocentricMeanDailyMotionDeg: 0.003976,
    orbitalPeriodLabel: "90,553.0 d (247.92 yr)",
    synodicPeriodDays: 366.74,
    retrogradeCadence: "Every ~12.1 months (~367 d; ~160 days each)",
    nakedEye: false,
    citations: ["jpl_standish", "meeus_aa"],
  },
  "North Node": {
    motionFrame: "geocentric",
    meanDailyMotionDeg: -0.052954,
    geocentricMeanDailyMotionDeg: -0.052954,
    heliocentricMeanDailyMotionDeg: null,
    orbitalPeriodLabel: "18.61 yr retrograde nodal cycle (mean)",
    synodicPeriodDays: 346.62,
    retrogradeCadence: "Mean node always regresses; True (osculating) node alternates briefly direct/retrograde",
    nakedEye: false,
    citations: ["meeus_aa", "elp_2000_82"],
  },
  "South Node": {
    motionFrame: "geocentric",
    meanDailyMotionDeg: -0.052954,
    geocentricMeanDailyMotionDeg: -0.052954,
    heliocentricMeanDailyMotionDeg: null,
    orbitalPeriodLabel: "18.61 yr retrograde nodal cycle (mean, opposite North Node)",
    synodicPeriodDays: 346.62,
    retrogradeCadence: "Mean node always regresses; True (osculating) node alternates briefly direct/retrograde",
    nakedEye: false,
    citations: ["meeus_aa", "elp_2000_82"],
  },
});

/**
 * Shortest angular distance in degrees `[0, 180]` between two solar longitudes.
 * Returns `null` if either input fails strict `toFiniteNumberOrNull` validation
 * (Law 2: zero null/blank/boolean/object coercion).
 */
export function shortestSolarLonDeltaDeg(lonA, lonB) {
  const a = toFiniteNumberOrNull(lonA);
  const b = toFiniteNumberOrNull(lonB);
  if (a === null || b === null) return null;
  const r = mod360(a - b);
  if (r === null) return null;
  const out = r <= 180.0 ? r : 360.0 - r;
  return out === 0 ? 0 : out;
}

/**
 * Check whether `solarLonDeg` lies inclusively inside `[startLonDeg, endLonDeg]`
 * along the `0°..360°` circle, handling wrap-around spans such as `350°..10°`
 * or `337.5°..22.5°`. Returns `false` if any argument fails `toFiniteNumberOrNull`.
 */
export function isSolarLonInSpan(solarLonDeg, startLonDeg, endLonDeg) {
  const lon = toFiniteNumberOrNull(solarLonDeg);
  const start = toFiniteNumberOrNull(startLonDeg);
  const end = toFiniteNumberOrNull(endLonDeg);
  if (lon === null || start === null || end === null) return false;
  const nLon = mod360(lon);
  const nStart = mod360(start);
  const nEnd = mod360(end);
  if (nLon === null || nStart === null || nEnd === null) return false;
  if (nStart <= nEnd) {
    return nLon >= nStart && nLon <= nEnd;
  }
  return nLon >= nStart || nLon <= nEnd;
}
