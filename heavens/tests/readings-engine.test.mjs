import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  OWNER_EBOOK_WISHLIST,
  SOURCE_CITATIONS,
  getCitationById,
  resolveCitations,
  verifyCitationIds,
} from "../src/data/astro-citations.js";
import {
  LUNAR_PHASE_DEFINITIONS,
  METEOR_SHOWERS,
  SEASONAL_MARKERS,
  SYNODIC_ORBITAL_FACTS,
  isSolarLonInSpan,
  shortestSolarLonDeltaDeg,
} from "../src/data/sky-events-catalog.js";
import {
  CLICHE_BLOCKLIST,
  LIFE_ARENAS,
  PAIR_DYNAMICS,
  arenaForHouse,
  getHouseArenaDetail,
  lookupGlobalAspectInterpretation,
  lookupLunationInterpretation,
  lookupMeteorShowerNote,
  lookupSeasonalMarkerNote,
  lookupSignIngressInterpretation,
  lookupStationInterpretation,
  lookupTransitInterpretation,
  validateAntiClicheText,
} from "../src/data/transit-interpretations-db.js";
import { computeAspectDirectionality } from "../src/data/astro-consensus-matrix.js";
import {
  READINGS_ENGINE_VERSION,
  READING_HORIZONS,
  bisectEventJd,
  computeGlobalSkyWeatherForHorizon,
  computeHellenisticSect,
  computeMoonHourlySpeedDeg,
  computeMoonLonAtJdTt,
  computeMultiHorizonReading,
  computePersonalReadingForHorizon,
  computeSectRelation,
  explainReadingItem,
  normalizeReadingHorizon,
  normalizeReadingMode,
  scanExactTransitPeaks,
  scanGlobalAspectPeaks,
  scanLunationEvents,
  scanMeteorShowers,
  scanSeasonalIngresses,
  scanSignIngresses,
  scanStationEvents,
  scanTemporalEvents,
} from "../src/ephemeris/readings-engine.js";
import { SHOWCASE_PERSONAS, computeBirthChart } from "../src/ephemeris/astrology.js";
import { findIauConstellationForJ2000Vec } from "../src/ephemeris/compass-engine.js";
import {
  CHALDEAN_FACES,
  CLASSICAL_DETRIMENT,
  CLASSICAL_DOMICILE,
  CLASSICAL_EXALTATION,
  CLASSICAL_FALL,
  CLASSICAL_SEVEN,
  DOROTHEAN_TRIPLICITY,
  EGYPTIAN_BOUNDS,
  PLANETARY_JOYS,
  PRIMARY_SOURCE_PASSAGES,
  checkPlanetaryJoy,
  computeAnnualProfection,
  detectMutualReception,
  evaluateClassicalDignity,
  evaluateSolarCondition,
  getBoundRuler,
  getFaceRuler,
  getPrimarySourcePassage,
  getTriplicityRulers,
  resolvePrimaryPassages,
} from "../src/data/classical-rules-db.js";
import { computeSkyState, dateToJdUtc, parseTzOffsetMin } from "../src/ephemeris/ephemeris.js";
import { MAJOR_METEOR_SHOWERS } from "../src/data/astronomical-events.js";
import { LEGACY_PII_PATTERNS } from "../src/ephemeris/truth-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");
const SKY_META = JSON.parse(fs.readFileSync(path.join(HEAVENS_DIR, "data", "sky_meta.json"), "utf8"));

function collectStrings(value, out = [], seen = new WeakSet()) {
  if (value === null || value === undefined) return out;
  if (typeof value === "string") {
    out.push(value);
    return out;
  }
  if (typeof value !== "object") return out;
  if (seen.has(value)) return out;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const v of value) collectStrings(v, out, seen);
    return out;
  }
  for (const k of Object.keys(value)) collectStrings(value[k], out, seen);
  return out;
}

function tokenSet(str) {
  return new Set(
    String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function jaccard(a, b) {
  const sa = tokenSet(a);
  const sb = tokenSet(b);
  if (sa.size === 0 && sb.size === 0) return 1;
  let inter = 0;
  for (const x of sa) {
    if (sb.has(x)) inter += 1;
  }
  const union = sa.size + sb.size - inter;
  return union === 0 ? 0 : inter / union;
}

test("astro-citations.js exposes 15 verified citations, accurate publisher history, and safe lookup helpers", () => {
  const ids = Object.keys(SOURCE_CITATIONS);
  assert.equal(ids.length, 15);
  assert.equal(OWNER_EBOOK_WISHLIST.length, 8);
  assert.equal(getCitationById("meeus_aa")?.author, "Jean Meeus");
  assert.equal(getCitationById("nonexistent_id"), null);
  assert.equal(getCitationById("__proto__"), null);
  assert.equal(getCitationById("toString"), null);

  // Bibliographic accuracy fixes (N13)
  assert.match(getCitationById("rudhyar_lunation").edition, /Servire/i);
  assert.match(getCitationById("hand_planets_in_transit").edition, /Para Research/i);
  assert.match(getCitationById("jpl_standish").verifiedScope, /Pluto/i);

  // Open-access public-domain / NASA / IMO URLs populated on the 5 free sources only
  for (const id of ["ptolemy_tetrabiblos", "valens_anthologies", "lilly_christian_astrology", "jpl_standish", "imo_meteor_showers"]) {
    assert.match(String(getCitationById(id)?.openAccessUrl || ""), /^https:\/\//, `Expected openAccessUrl on ${id}`);
  }
  assert.equal(getCitationById("hand_planets_in_transit")?.openAccessUrl, null);
  assert.equal(getCitationById("meeus_aa")?.openAccessUrl, null);

  const resolved = resolveCitations(["meeus_aa", "meeus_aa", "bad_id", "hand_planets_in_transit"]);
  assert.equal(resolved.length, 2);
  const checked = verifyCitationIds(["ptolemy_tetrabiblos", "missing_ref", "ptolemy_tetrabiblos"]);
  assert.deepEqual(checked.valid, ["ptolemy_tetrabiblos"]);
  assert.deepEqual(checked.missing, ["missing_ref"]);
});

test("sky-events-catalog.js satisfies 10-shower parity, IAU polygon check, pure-astronomy citations & Law 2", () => {
  assert.equal(METEOR_SHOWERS.length, 10);
  assert.ok(METEOR_SHOWERS.some((s) => s.id === "southern_delta_aquariids"));
  assert.equal(SEASONAL_MARKERS.length, 4);
  assert.equal(Object.keys(LUNAR_PHASE_DEFINITIONS).length, 8);
  assert.equal(Object.keys(SYNODIC_ORBITAL_FACTS).length, 12);
  assert.equal(SYNODIC_ORBITAL_FACTS.Uranus.nakedEye, false);

  for (const sh of METEOR_SHOWERS) {
    assert.equal(sh.radiantJ2000Vec.length, 3);
    const norm = Math.hypot(sh.radiantJ2000Vec[0], sh.radiantJ2000Vec[1], sh.radiantJ2000Vec[2]);
    assert.ok(Math.abs(norm - 1) < 1e-6, `${sh.id} radiant vector norm ${norm}`);
    const iauHit = findIauConstellationForJ2000Vec(sh.radiantJ2000Vec, { meta: SKY_META });
    assert.equal(sh.actualPolygonIau, iauHit?.iauCode, `${sh.id} actualPolygonIau mismatch`);
    assert.equal(verifyCitationIds(sh.citations).missing.length, 0);
  }

  for (const mk of SEASONAL_MARKERS) {
    assert.equal(verifyCitationIds(mk.citations).missing.length, 0);
    assert.equal(mk.citations.includes("ptolemy_tetrabiblos"), false, "Pure astronomy marker must not cite Ptolemy in primary citations");
    assert.equal(verifyCitationIds(mk.tropicalAnchorCitations).missing.length, 0);
  }
  for (const lp of Object.values(LUNAR_PHASE_DEFINITIONS)) {
    assert.equal(verifyCitationIds(lp.citations).missing.length, 0);
  }
  for (const orb of Object.values(SYNODIC_ORBITAL_FACTS)) {
    assert.equal(verifyCitationIds(orb.citations).missing.length, 0);
  }

  assert.equal(isSolarLonInSpan(355, 350, 10), true);
  assert.equal(isSolarLonInSpan(5, 350, 10), true);
  assert.equal(isSolarLonInSpan(20, 350, 10), false);
  for (const bad of [null, undefined, "", "   ", false, true, [], {}, NaN, Infinity]) {
    assert.equal(isSolarLonInSpan(bad, 0, 10), false);
    assert.equal(shortestSolarLonDeltaDeg(bad, 10), null);
    assert.equal(arenaForHouse(bad), null);
  }
  assert.equal(shortestSolarLonDeltaDeg(359, 2), 3);
  assert.equal(shortestSolarLonDeltaDeg(0, 180), 180);
  assert.equal(arenaForHouse("6"), "career");
  assert.equal(arenaForHouse(13), null);
  assert.equal(arenaForHouse(2.5), null);
});

test("transit-interpretations-db.js enforces anti-cliche, null-on-invalid, active Rx honesty, H4/H5 & aspect neutrality", () => {
  assert.ok(CLICHE_BLOCKLIST.length >= 30);
  assert.ok(Object.keys(PAIR_DYNAMICS).length === 134);
  assert.ok(LIFE_ARENAS.career && LIFE_ARENAS.relationships && LIFE_ARENAS.inner);

  // Expanded cliché blocklist (N12)
  for (const bad of [
    "You will meet your soulmate at Starbucks this week.",
    "Unexpected money is coming your way!",
    "Buckle up for a cosmic rollercoaster.",
    "Your boss might give you a raise soon.",
    "Everything happens for a reason, twin flame.",
    "You will meet somebody special at a cafe.",
    "Money is flowing your way soon.",
    "The stars are aligned for your love life.",
    "Uranus brings a wild rollercoaster of emotions.",
    "It is meant to be.",
    "Mercury retrograde is wreaking havoc.",
  ]) {
    assert.equal(validateAntiClicheText(bad).passed, false, `Expected cliche catch for: ${bad}`);
  }

  // H6: strict null returns on invalid inputs (no silent wrong-data fallbacks!)
  assert.equal(lookupSeasonalMarkerNote({ marker: "completely_bogus_nonsense" }), null);
  assert.equal(lookupSeasonalMarkerNote({ marker: null }), null);
  assert.equal(lookupSeasonalMarkerNote({ marker: { solarLonDeg: null } }), null);
  assert.equal(lookupLunationInterpretation({ phaseName: "Super Blood Moon" }), null);
  assert.equal(lookupStationInterpretation({ planet: "Chiron", direction: "direct" }), null);
  assert.equal(lookupStationInterpretation({ planet: "Mars", direction: "direct_from_retrograde" }), null);
  assert.equal(lookupSignIngressInterpretation({ planet: "Chiron", fromSign: "Aries", toSign: "Taurus" }), null);
  assert.equal(lookupMeteorShowerNote({ shower: null }), null);
  assert.equal(lookupTransitInterpretation({ transitBody: "Bogus", natalBody: "Sun", aspectName: "Square" }), null);

  // C2: retrograde_active reports ongoing negative speed, never 0°/day station!
  const activeRx = lookupStationInterpretation({
    planet: "Jupiter",
    direction: "retrograde_active",
    sign: "Leo",
    degFormatted: "26°59'",
    dLonDegPerDay: -0.021,
    horizon: "30d",
  });
  assert.match(activeRx.headline, /Retrograde \(Active\)/i);
  assert.doesNotMatch(activeRx.summary, /hits station/i);
  assert.match(activeRx.astronomyNote, /-0\.021°\/day/);
  assert.doesNotMatch(activeRx.astronomyNote, /0°\/day/);

  // H4: Geminids radiant constellation name appears in summary
  const geminids = METEOR_SHOWERS.find((s) => s.id === "geminids");
  const ursidsSample = METEOR_SHOWERS.find((s) => s.id === "ursids");
  assert.match(lookupMeteorShowerNote({ shower: geminids, isPeak: true, daysFromPeak: 0.2, moonIllumPct: 20 }).summary, /constellation Gemini/i);
  assert.match(lookupMeteorShowerNote({ shower: ursidsSample, isPeak: false, daysFromPeak: 3.185, moonIllumPct: 96 }).headline, /Peaks in 3d/i);
  assert.match(lookupMeteorShowerNote({ shower: ursidsSample, isPeak: false, daysFromPeak: -3.185, moonIllumPct: 96 }).headline, /3d Past Peak/i);
  assert.match(lookupMeteorShowerNote({ shower: ursidsSample, isPeak: true, daysFromPeak: 1.1, moonIllumPct: 40 }).headline, /Near Peak/i);
  assert.match(lookupMeteorShowerNote({ shower: ursidsSample, isPeak: true, daysFromPeak: 0.2, moonIllumPct: 40 }).headline, /Peak Night/i);

  // Distinct transitHouse vs natalHouse + "now" lead + aspect-neutral Moon->Moon sextile
  const moonSextile = lookupTransitInterpretation({
    transitBody: "Moon",
    natalBody: "Moon",
    aspectName: "Sextile",
    transitSign: "Aries",
    natalSign: "Aquarius",
    transitHouse: 6,
    natalHouse: 4,
    motionState: "Applying",
    currentOrbDeg: 2.1,
    cyclePhase: "Waxing",
    horizon: "now",
    orbDeg: 2.1,
  });
  assert.match(moonSextile.summary, /^Right now,/);
  assert.match(moonSextile.summary, /6th-house/);
  assert.match(moonSextile.summary, /4th house/);
  assert.doesNotMatch(moonSextile.summary, /\breturns to\b/i);

  // H5: isPersonal: false suppresses "your natal" AND houses; timeUnknown: true suppresses houses
  const nonPersonal = lookupTransitInterpretation({
    transitBody: "Saturn",
    natalBody: "Pluto",
    aspectName: "Square",
    transitSign: "Aries",
    natalSign: "Scorpio",
    transitHouse: 5,
    natalHouse: 8,
    motionState: "Applying",
    cyclePhase: "Waxing",
    isPersonal: false,
    sectRelation: null,
    horizon: "7d",
    orbDeg: 1.5,
  });
  assert.match(nonPersonal.summary, /^During this week's window,/);
  assert.match(nonPersonal.summary, /\bnatal Pluto\b/i);
  assert.doesNotMatch(nonPersonal.summary, /your natal/i);
  assert.doesNotMatch(nonPersonal.summary, /house/i);
  assert.doesNotMatch(nonPersonal.nuanceNote, /sect/i);

  const personalUnknown = lookupTransitInterpretation({
    transitBody: "Saturn",
    natalBody: "Pluto",
    aspectName: "Square",
    transitSign: "Aries",
    natalSign: "Scorpio",
    transitHouse: 5,
    natalHouse: 8,
    isPersonal: true,
    timeUnknown: true,
    horizon: "7d",
    orbDeg: 1.5,
  });
  assert.match(personalUnknown.summary, /your natal Pluto/i);
  assert.doesNotMatch(personalUnknown.summary, /house/i);

  // All 122 PAIR_DYNAMICS entries clean of clichés and aspect leaks
  for (const [k, entry] of Object.entries(PAIR_DYNAMICS)) {
    const allEntryText = [entry.label, entry.dynamic, entry.conjEdge, entry.flowEdge, entry.tenseEdge, entry.focus, entry.prompt].filter(Boolean).join(" ");
    assert.equal(validateAntiClicheText(allEntryText).passed, true, `Cliche in PAIR_DYNAMICS[${k}]`);
    assert.doesNotMatch(entry.dynamic || "", /\b(return|returns|conjunction|opposition|square|trine|sextile)\b/i, `Aspect leak in PAIR_DYNAMICS[${k}]`);
  }

  const mkNorth = lookupSeasonalMarkerNote({ marker: SEASONAL_MARKERS[3], hemisphere: "Northern" });
  const mkSouth = lookupSeasonalMarkerNote({ marker: SEASONAL_MARKERS[3], hemisphere: "Southern" });
  assert.match(mkNorth.headline, /December Solstice \(Northern Hemisphere\)/i);
  assert.match(mkSouth.headline, /December Solstice \(Southern Hemisphere\)/i);
  assert.match(mkNorth.summary, /winter \(shortest day/i);
  assert.match(mkSouth.summary, /summer \(longest day/i);
  assert.equal(getHouseArenaDetail(10)?.arena, "career");
});

test("computeAspectDirectionality fixedB preserves Waxing/Waning on outer-to-inner transits (N7)", () => {
  const dir = computeAspectDirectionality({
    lonA: 10.0, // transiting Saturn in Aries
    lonB: 280.0, // fixed natal Sun in Capricorn
    nextLonA: 10.08,
    nextLonB: 280.0,
    exactAngleDeg: 90,
    bodyAName: "Saturn",
    bodyBName: "Sun",
    bothNatal: false,
    fixedB: true,
  });
  assert.equal(dir.cyclePhase, "Waxing");
});

test("readings-engine.js temporal scanners, retrograde multi-hits, lunar speed, DST & error guards", () => {
  assert.equal(READINGS_ENGINE_VERSION, "1.1.0");
  assert.deepEqual(Object.keys(READING_HORIZONS), ["now", "24h", "7d", "30d"]);
  assert.equal(normalizeReadingHorizon("rightNow"), "now");
  assert.equal(normalizeReadingHorizon("daily"), "24h");
  assert.equal(normalizeReadingHorizon("weekly"), "7d");
  assert.equal(normalizeReadingHorizon("monthly"), "30d");
  assert.equal(normalizeReadingMode("sky_weather"), "global");
  assert.equal(normalizeReadingMode("anything_else"), "personal");

  // Hellenistic sect honesty on timeUnknown chart
  const kenjiChart = computeBirthChart(SHOWCASE_PERSONAS.kenji);
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  assert.equal(computeHellenisticSect(kenjiChart).sect, "unknown");
  assert.equal(computeSectRelation("Jupiter", "unknown"), null);
  assert.ok(["day", "night"].includes(computeHellenisticSect(rowanChart).sect));

  // H3: Real lunar speed differs at perigee vs apogee
  const speedPerigee = computeMoonHourlySpeedDeg(dateToJdUtc("2026-12-23", "12:00:00", "+00:00") + 69.2 / 86400);
  const speedApogee = computeMoonHourlySpeedDeg(dateToJdUtc("2026-12-09", "12:00:00", "+00:00") + 69.2 / 86400);
  assert.ok(speedPerigee > speedApogee + 0.08, `Expected perigee > apogee speed (${speedPerigee} vs ${speedApogee})`);

  // N10: bisectEventJd sign-change bracket guard
  assert.equal(bisectEventJd((x) => x * x + 1, -2, 3), null);
  assert.equal(bisectEventJd((x) => x - 10, 0, 5), null);
  const root = bisectEventJd((x) => x - 5.25, 0, 10, 24);
  assert.ok(root !== null && Math.abs(root - 5.25) < 1e-5);

  // B1: Out-of-range timezone offsets rejected cleanly in parseTzOffsetMin & sanitized in readings-engine
  for (const badTz of ["+99:99", "+25:00", "+05:99", "-13:00", "+15:00"]) {
    assert.throws(() => parseTzOffsetMin(badTz), `Expected parseTzOffsetMin(${badTz}) to throw`);
  }
  const badTzReading = computeGlobalSkyWeatherForHorizon({
    observationDate: "2026-12-19T08:50:00Z",
    horizon: "now",
    latDeg: 20.7984,
    lonDeg: -156.3319,
    tzOffsetStr: "+99:99",
    ianaTz: "Fake/Zone",
  });
  assert.equal(badTzReading.asOf.tzOffsetStr, "+00:00");
  assert.match(badTzReading.asOf.isoLocal, /^2026-12-19T/);

  // B3: Single-source-of-truth meteor shower parity between astronomical-events.js & sky-events-catalog.js
  assert.equal(MAJOR_METEOR_SHOWERS.length, METEOR_SHOWERS.length);
  for (const sh of METEOR_SHOWERS) {
    const slug = sh.id.replace(/_/g, "-");
    const match = MAJOR_METEOR_SHOWERS.find((m) => m.id === slug);
    assert.ok(match, `Missing shower ${slug} in astronomical-events.js`);
    assert.equal(match.zhr, sh.zhr, `ZHR mismatch for ${sh.id}: ${match.zhr} vs ${sh.zhr}`);
    assert.equal(match.parentBody, sh.parentBody, `parentBody mismatch for ${sh.id}`);
    assert.equal(match.actualPolygonIau, sh.actualPolygonIau, `actualPolygonIau mismatch for ${sh.id}`);
  }
  const lyrMatch = MAJOR_METEOR_SHOWERS.find((m) => m.id === "lyrids");
  const perMatch = MAJOR_METEOR_SHOWERS.find((m) => m.id === "perseids");
  assert.match(lyrMatch.note, /Her/);
  assert.match(perMatch.note, /Cas/);

  // B2 + P2 #3: Daytime glare reflected in global 24h overview & stearns-margins UI copy
  const gNoon24 = computeGlobalSkyWeatherForHorizon({
    observationDate: "2026-12-19T22:00:00Z",
    horizon: "24h",
    latDeg: 20.7984,
    lonDeg: -156.3319,
    tzOffsetStr: "-10:00",
  });
  assert.match(gNoon24.overview, /daytime glare/i);

  // M10: explicit invalid observationDate throws TypeError instead of silently using Date.now()
  assert.throws(() => computeGlobalSkyWeatherForHorizon({ observationDate: "not-a-date", horizon: "24h" }), TypeError);
  assert.throws(() => computeGlobalSkyWeatherForHorizon({ observationDate: "", horizon: "24h" }), TypeError);

  // Astronomical benchmarks Dec 19, 2026 + 30d
  const jdDec19 = dateToJdUtc("2026-12-19", "08:50:00", "+00:00");
  const moonLon = computeMoonLonAtJdTt(jdDec19 + 69.2 / 86400);
  assert.ok(Number.isFinite(moonLon) && moonLon >= 0 && moonLon < 360);

  const lun30 = scanLunationEvents(jdDec19, 30, rowanChart);
  assert.equal(lun30.length, 4);
  // USNO Dec 24, 2026 Full Moon is ~01:28 UTC; Meeus Ch. 25 + barycenter lands at 01:29:57Z
  assert.match(lun30[0].isoUtc, /^2026-12-24T01:[23]/);
  const lq = lun30.find((l) => l.phaseName === "Last Quarter");
  assert.equal(lq.angleDeg, 90);
  assert.equal(lq.elongTargetDeg, 270);

  const seasonal = scanSeasonalIngresses(jdDec19, 30);
  assert.equal(seasonal.length, 1);
  // USNO / JPL DE441 Dec 21, 2026 Winter Solstice is 20:50:15 UTC; VSOP87B lands at 20:50:12Z (-2.3s)
  assert.match(seasonal[0].isoUtc, /^2026-12-21T20:50:/);

  const stations = scanStationEvents(jdDec19, 30, rowanChart);
  // NASA JPL DE441 Mars station retrograde peak is 2027-01-10T12:58:50Z; VSOP87B lands at 12:58:33Z (-17s)
  assert.ok(stations.some((s) => s.planet === "Mars" && s.type === "station_retrograde" && /^2027-01-10T12:5/.test(s.isoUtc)));

  // N6: iauCode & actualPolygonIau populated on meteor showers
  const showersDec = scanMeteorShowers(jdDec19, 30, 47.6);
  const ursids = showersDec.find((s) => s.showerId === "ursids");
  assert.equal(ursids.iauCode, "UMi");
  assert.equal(ursids.actualPolygonIau, "UMi");
  assert.match(ursids.headline, /Peaks in 3d/i);

  // N4: Retrograde double/triple hits preserved! (Mercury crossing ~3° Aries in 55d from 2025-03-01)
  const jdMar2025 = dateToJdUtc("2025-03-01", "00:00:00", "+00:00");
  const mar2025Chart = computeBirthChart({
    dateStr: "2025-03-23",
    timeStr: "12:00:00",
    tzOffsetStr: "+00:00",
    latDeg: 0,
    lonDeg: 0,
    timeUnknown: true,
  });
  const mercHits = scanExactTransitPeaks(jdMar2025, 55, mar2025Chart).filter(
    (h) => h.transitPlanet === "Mercury" && h.natalBody === "Sun" && h.aspectName === "Conjunction" && h.isExactPeakInWindow
  );
  assert.equal(mercHits.length, 3, `Expected 3 Mercury retrograde crossings of ~3° Aries, got ${mercHits.length}`);

  // IANA DST check across spring-forward 2026-03-08
  const dstReading = computeGlobalSkyWeatherForHorizon({
    observationDate: "2026-03-07T08:00:00Z",
    horizon: "7d",
    latDeg: 34.0522,
    lonDeg: -118.2437,
    tzOffsetStr: "-08:00",
    ianaTz: "America/Los_Angeles",
  });
  assert.ok(dstReading.sections.lunations.some((l) => /-07:00$/.test(l.timestamp.isoLocal)), "Expected PDT -07:00 after DST transition");

  const ingresses = scanSignIngresses(jdDec19, 30, rowanChart);
  assert.ok(ingresses.some((ig) => ig.planet === "Sun" && ig.toSign === "Capricorn"));
  const globalPeaks = scanGlobalAspectPeaks(jdDec19, 30);
  assert.ok(globalPeaks.length > 0);
  const unified = scanTemporalEvents({ startJdUtc: jdDec19, rangeDays: 30, natalChart: rowanChart, mode: "personal" });
  assert.ok(unified.timeline.length > 0);
});

test("Multi-horizon readings satisfy C1/N1/N2/N5/H1/H7/H8/N9, Kenji timeUnknown & Law 3", () => {
  const obs = "2026-12-19T08:50:00Z";

  // N1 + H2 + Law 2: global mode with skyState derives Maui -10:00; without observer coords keeps lat/lon null (never Null Island 0,0)
  const mauiSky = computeSkyState({ dateStr: "2026-12-18", timeStr: "22:50:00", tzOffsetStr: "-10:00", latDeg: 20.7984, lonDeg: -156.3319 });
  assert.equal(mauiSky.timeState.tzOffsetStr, "-10:00");
  const gMaui = computeMultiHorizonReading({
    birthProfile: SHOWCASE_PERSONAS.elena, // must be IGNORED in global mode!
    skyState: mauiSky,
    horizon: "24h",
    mode: "global",
  });
  assert.equal(gMaui.asOf.tzOffsetStr, "-10:00");
  assert.equal(gMaui.asOf.observerAvailable, true);
  const gNeutral = computeGlobalSkyWeatherForHorizon({
    birthProfile: SHOWCASE_PERSONAS.kenji, // must be IGNORED in global mode!
    observationDate: obs,
    horizon: "30d",
  });
  assert.equal(gNeutral.asOf.latDeg, null);
  assert.equal(gNeutral.asOf.lonDeg, null);
  assert.equal(gNeutral.asOf.observerAvailable, false);
  assert.equal(gNeutral.asOf.tzOffsetStr, "+00:00");

  // Law 2 zero preservation: explicit numeric (0, 0) at Prime Meridian/Equator MUST be preserved (never nullified)
  const gZeroOrigin = computeGlobalSkyWeatherForHorizon({
    observationDate: obs,
    horizon: "now",
    latDeg: 0,
    lonDeg: 0,
    tzOffsetStr: "+00:00",
  });
  assert.equal(gZeroOrigin.asOf.latDeg, 0);
  assert.equal(gZeroOrigin.asOf.lonDeg, 0);
  assert.equal(gZeroOrigin.asOf.observerAvailable, true);

  // H1: zero "Birth time unknown" leaks inside global mode items/why/traditionSummary!
  for (const it of gNeutral.items) {
    const why = explainReadingItem(it);
    assert.doesNotMatch(`${why.whyText} ${why.traditionSummary}`, /birth time/i);
    assert.ok(why.geometrySummary.length > 0, `Empty geometrySummary on global ${it.kind}`);
  }

  // N9: Daytime high-noon Maui Pluto is telescopic, never "daytime glare"
  const gNoon = computeGlobalSkyWeatherForHorizon({
    observationDate: "2026-12-19T22:00:00Z",
    horizon: "now",
    latDeg: 20.7984,
    lonDeg: -156.3319,
    tzOffsetStr: "-10:00",
  });
  const plutoVis = gNoon.sections.visiblePlanets.find((v) => v.name === "Pluto");
  if (plutoVis) {
    assert.equal(plutoVis.nakedEye, false);
    assert.doesNotMatch(plutoVis.observingStatus || "", /daytime glare/i);
  }

  // C1 + N2 + N5 + H7 across all 4 horizons x 2 modes
  for (const horizon of ["now", "24h", "7d", "30d"]) {
    const p = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.rowan, observationDate: obs, horizon });
    const g = computeGlobalSkyWeatherForHorizon({ observationDate: obs, horizon, latDeg: 20.7984, lonDeg: -156.3319, tzOffsetStr: "-10:00" });

    assert.equal(verifyCitationIds(p.provenance.citationIds).missing.length, 0);
    assert.equal(verifyCitationIds(g.provenance.citationIds).missing.length, 0);
    assert.equal(p.provenance.antiClicheAudit.passed, true);
    assert.equal(g.provenance.antiClicheAudit.passed, true);

    for (const it of p.items) {
      const why = explainReadingItem(it);
      assert.ok(why.geometrySummary.length > 0, `Empty geometrySummary on personal ${horizon} ${it.kind}`);
      if (it.kind === "transit_peak" || it.kind === "transit_active") {
        assert.ok(Number.isFinite(it.transitLonDeg), `Missing transitLonDeg on ${it.title}`);
        assert.ok(Number.isFinite(it.natalLonDeg), `Missing natalLonDeg on ${it.title}`);
        assert.ok(it.detail.length > 0, `Dead-lettered detail on ${it.title}`);
      }
      assert.doesNotMatch(why.whyText, /applying \(0\.0° orb\)/i);
      assert.doesNotMatch(why.geometrySummary, /270° Square/i);
      assert.doesNotMatch(why.geometrySummary, /retrograde_active/i);
    }
  }

  // H3: liveMoment uses computed motionPerHourDeg
  const pNow = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.rowan, observationDate: obs, horizon: "now" });
  assert.ok(Number.isFinite(pNow.liveMoment.moon.motionPerHourDeg));
  assert.notEqual(pNow.liveMoment.moon.motionPerHourDeg, 0.55);

  // Kenji timeUnknown across ALL 4 horizons
  for (const horizon of ["now", "24h", "7d", "30d"]) {
    const k = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.kenji, observationDate: obs, horizon });
    assert.equal(k.timeUnknown, true);
    assert.equal(k.sect.sect, "unknown");
    for (const it of k.items) {
      assert.equal(it.house ?? null, null);
      assert.equal(it.provenance?.geometry?.natalHouse ?? null, null);
      assert.equal(it.provenance?.geometry?.transitHouse ?? null, null);
      assert.doesNotMatch(String(it.subtitle || ""), /\bH\d{1,2}\b/);
      assert.doesNotMatch(String(it.summary || ""), /\b\d+(st|nd|rd|th)[- ]house\b/i);
    }
  }
});

test("Strong differentiation across 5 personas on BOTH 24h AND 30d horizons (N8)", () => {
  const obs = "2026-12-19T08:50:00Z";
  const personas = Object.values(SHOWCASE_PERSONAS);

  for (const horizon of ["24h", "30d"]) {
    const readings = personas.map((bp) =>
      computeMultiHorizonReading({ birthProfile: bp, observationDate: obs, horizon, mode: "personal" })
    );
    assert.equal(new Set(readings.map((r) => r.differentiationKey)).size, 5, `${horizon} keys must all be unique`);

    let pairs = 0;
    let totalSim = 0;
    for (let i = 0; i < readings.length; i++) {
      for (let j = i + 1; j < readings.length; j++) {
        const a = readings[i].items.slice(0, 6).map((x) => `${x.title} ${x.summary}`).join(" ");
        const b = readings[j].items.slice(0, 6).map((x) => `${x.title} ${x.summary}`).join(" ");
        totalSim += jaccard(a, b);
        pairs += 1;
      }
    }
    const avgSim = totalSim / pairs;
    assert.ok(avgSim < 0.58, `${horizon} persona top-6 summaries too similar (avg Jaccard ${avgSim.toFixed(3)})`);
  }

  // Day-to-day differentiation
  const days = ["2026-12-19T08:50:00Z", "2026-12-20T08:50:00Z", "2026-12-21T08:50:00Z", "2026-12-22T08:50:00Z", "2026-12-23T08:50:00Z"];
  const daily = days.map((d) => computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.rowan, observationDate: d, horizon: "24h" }));
  assert.equal(new Set(daily.map((r) => r.differentiationKey)).size, 5);
});

test("Phase 2 (v1.1.0): classical-rules-db.js bounds, faces, dignity, reception, solar condition, profections & 2026-2027 eclipses", () => {
  // 1. All 12 Egyptian Bounds sum strictly to 30°, 36 Chaldean faces start/end on Mars
  assert.equal(CLASSICAL_SEVEN.length, 7);
  assert.equal(Object.keys(EGYPTIAN_BOUNDS).length, 12);
  for (const [sign, rows] of Object.entries(EGYPTIAN_BOUNDS)) {
    assert.equal(rows.length, 5, `${sign} must have 5 Egyptian bounds`);
    let cursor = 0;
    for (const [start, end, ruler] of rows) {
      assert.equal(start, cursor, `${sign} bound gap at ${start}`);
      assert.ok(end > start && end <= 30);
      assert.ok(["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].includes(ruler));
      cursor = end;
    }
    assert.equal(cursor, 30, `${sign} bounds must sum to 30°`);
  }
  assert.deepEqual(CHALDEAN_FACES.Aries[0], [0, 10, "Mars"]);
  assert.deepEqual(CHALDEAN_FACES.Pisces[2], [20, 30, "Mars"]);
  assert.equal(getBoundRuler(0)?.ruler, "Jupiter");
  assert.equal(getFaceRuler(355)?.ruler, "Mars");
  assert.equal(getTriplicityRulers("Aries")?.day, "Sun");
  assert.equal(DOROTHEAN_TRIPLICITY.Fire.day, "Sun");
  assert.equal(CLASSICAL_DOMICILE.Scorpio, "Mars");
  assert.equal(CLASSICAL_EXALTATION.Aries.ruler, "Sun");
  assert.equal(CLASSICAL_DETRIMENT.Aquarius, "Sun");
  assert.equal(CLASSICAL_FALL.Libra.ruler, "Sun");
  assert.equal(PLANETARY_JOYS.Venus, 5);
  assert.equal(Object.keys(PRIMARY_SOURCE_PASSAGES).length, 12);
  assert.equal(getPrimarySourcePassage("__proto__"), null);
  assert.equal(resolvePrimaryPassages(["profections", "profections", "bad"]).length, 1);

  // 2. Solar conditions (Cazimi / Combust / Under the Beams / Free + wrap-around + non-classical null)
  assert.equal(evaluateSolarCondition("Mercury", 10.2, 10.0)?.state, "Cazimi");
  assert.equal(evaluateSolarCondition("Mercury", 359.9, 0.1)?.state, "Cazimi");
  assert.equal(evaluateSolarCondition("Venus", 15.0, 10.0)?.state, "Combust");
  assert.equal(evaluateSolarCondition("Mars", 22.0, 10.0)?.state, "Under the Beams");
  assert.equal(evaluateSolarCondition("Jupiter", 45.0, 10.0)?.state, "Free of Beams");
  assert.equal(evaluateSolarCondition("Sun", 10.0, 10.0), null);
  assert.equal(evaluateSolarCondition("Uranus", 10.1, 10.0), null);
  assert.equal(evaluateSolarCondition("Mercury", null, 10.0), null);

  // 3. Lilly essential dignity & Mutual Reception & Planetary Joys
  const mercVirgo = evaluateClassicalDignity("Mercury", 155.0, "day"); // 5° Virgo: Domicile +5, Exalt +4, Bound +2 = +11
  assert.equal(mercVirgo.score, 11);
  const sunLeoUnknown = evaluateClassicalDignity("Sun", 139.0, "unknown"); // Domicile +5 only (sect unknown skips triplicity!)
  assert.equal(sunLeoUnknown.score, 5);
  assert.equal(sunLeoUnknown.sectUsed, false);

  const mrDom = detectMutualReception("Mars", 190.0, "Venus", 10.0); // Mars in Libra <-> Venus in Aries
  assert.equal(mrDom.active, true);
  assert.equal(mrDom.kind, "domicile");
  assert.equal(detectMutualReception("Uranus", 190.0, "Venus", 10.0).active, false);

  assert.equal(checkPlanetaryJoy("Venus", 5, false)?.inJoy, true);
  assert.equal(checkPlanetaryJoy("Venus", 5, true), null);

  // 4. Annual Profections exact calendar birthday rollover + timeUnknown honesty
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan); // 1994-10-14 Scorpio Rising
  const kenjiChart = computeBirthChart(SHOWCASE_PERSONAS.kenji);
  const dayBefore = computeAnnualProfection(rowanChart, dateToJdUtc("2026-10-13", "12:00:00", "+00:00"));
  const birthday = computeAnnualProfection(rowanChart, dateToJdUtc("2026-10-14", "12:00:00", "+00:00"));
  assert.equal(dayBefore.available, true);
  assert.equal(dayBefore.age, 31);
  assert.equal(dayBefore.profectedHouse, 8);
  assert.equal(dayBefore.yearLord, "Mercury");
  assert.equal(birthday.available, true);
  assert.equal(birthday.age, 32);
  assert.equal(birthday.profectedHouse, 9);
  assert.equal(birthday.profectedSign, "Cancer");
  assert.equal(birthday.yearLord, "Moon");
  assert.equal(computeAnnualProfection(kenjiChart, dateToJdUtc("2026-12-19", "08:50:00", "+00:00")).available, false);

  // 5. Real 2026-2027 Solar/Lunar Eclipses & Dec 24, 2026 Supermoon (non-eclipse!)
  const gAug2026 = computeGlobalSkyWeatherForHorizon({ observationDate: "2026-08-05T00:00:00Z", horizon: "30d" });
  const augSolar = gAug2026.sections.lunations.find((l) => l.eclipse?.kind === "solar_eclipse");
  const augLunar = gAug2026.sections.lunations.find((l) => l.eclipse?.kind === "lunar_eclipse");
  assert.ok(augSolar && /^2026-08-12/.test(augSolar.isoUtc), "Expected Aug 12, 2026 Solar Eclipse");
  assert.ok(augLunar && /^2026-08-28/.test(augLunar.isoUtc), "Expected Aug 28, 2026 Lunar Eclipse");
  assert.match(gAug2026.overview, /Solar Eclipse/i);

  const gFeb2027 = computeGlobalSkyWeatherForHorizon({ observationDate: "2027-02-01T00:00:00Z", horizon: "30d" });
  assert.ok(gFeb2027.sections.lunations.some((l) => l.eclipse?.kind === "solar_eclipse" && /^2027-02-06/.test(l.isoUtc)));
  assert.ok(gFeb2027.sections.lunations.some((l) => l.eclipse?.kind === "penumbral_lunar_eclipse" && /^2027-02-20/.test(l.isoUtc)));

  // E1: Danjon/Meeus Ch. 54 lunar-latitude + distance eclipse accuracy across 2025-2028 (zero false positives!)
  const fourYrLun = scanLunationEvents(dateToJdUtc("2025-01-01", "00:00:00", "+00:00"), 1461, null);
  for (const nonEclipseDate of ["2025-02-28", "2025-08-23", "2026-09-11"]) {
    const hit = fourYrLun.find((l) => l.isoUtc.startsWith(nonEclipseDate));
    assert.ok(hit, `Expected New Moon on ${nonEclipseDate}`);
    assert.equal(hit.eclipse, null, `False eclipse alert on non-eclipse New Moon ${nonEclipseDate}`);
  }
  assert.equal(fourYrLun.find((l) => l.isoUtc.startsWith("2027-07-18"))?.eclipse?.kind, "penumbral_lunar_eclipse");
  assert.equal(fourYrLun.find((l) => l.isoUtc.startsWith("2027-08-17"))?.eclipse?.kind, "penumbral_lunar_eclipse");
  assert.equal(fourYrLun.find((l) => l.isoUtc.startsWith("2028-01-12"))?.eclipse?.kind, "lunar_eclipse");
  assert.equal(fourYrLun.filter((l) => l.eclipse?.isEclipse).length, 18, "Expected exact 18 NASA eclipses in 2025-2028");

  const gDec2026 = computeGlobalSkyWeatherForHorizon({ observationDate: "2026-12-19T08:50:00Z", horizon: "30d" });
  const decFull = gDec2026.sections.lunations.find((l) => l.phaseName === "Full Moon");
  assert.equal(decFull.eclipse, null);
  assert.equal(decFull.lunarDistance?.kind, "perigee");
  assert.match(decFull.lunarDistance?.label || "", /Supermoon/i);

  // 6. Profection Year Lord + Primary Passages wired into personal reading & explainReadingItem (strict Law 3 on astronomy)
  const pRowan = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.rowan, observationDate: "2026-12-19T08:50:00Z", horizon: "30d" });
  assert.equal(pRowan.profection?.available, true);
  assert.equal(pRowan.profection?.yearLord, "Moon");
  assert.ok(pRowan.items.some((it) => it.isYearLordActivated === true), "Expected Year Lord activation on Rowan 30d");
  const leadWhy = explainReadingItem(pRowan.items[0]);
  assert.ok(Array.isArray(leadWhy.primaryPassages) && leadWhy.primaryPassages.length > 0);

  const pKenji = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.kenji, observationDate: "2026-12-19T08:50:00Z", horizon: "30d" });
  assert.equal(pKenji.profection?.available, false);
  assert.equal(pKenji.items.some((it) => it.isYearLordActivated === true), false);

  for (const sh of gDec2026.sections.meteorShowers) {
    const whySh = explainReadingItem(sh);
    assert.ok(whySh.primaryPassages.every((p) => p.citationId === "imo_meteor_showers"), "Law 3: meteor shower must only carry astronomy passages");
  }
});

test("Static guardrails: zero meeus_algorithms, zero fake sky-beam fallback, zero Law 2/PII, and fast 30d scan", () => {
  const engineSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ephemeris/readings-engine.js"), "utf8");
  assert.equal(engineSrc.includes("meeus_algorithms"), false, "Dangling meeus_algorithms ID remained");
  assert.equal(engineSrc.includes("SYNODIC_ORBITAL_FACTS?.synodicMonthDays"), false, "Wrong SYNODIC_ORBITAL_FACTS?.synodicMonthDays read remained");

  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/app.js"), "utf8");
  const transitBlock = appSrc.slice(appSrc.indexOf('if (kind === "transit_aspect")'), appSrc.indexOf('if (kind === "transit_aspect")') + 900);
  assert.equal(transitBlock.includes("getVisibleEclipticAnchorDeg"), false, "Fake viewport anchor fallback remained in transit_aspect");

  const marginsSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/stearns-margins.js"), "utf8");
  assert.equal(marginsSrc.includes("lm.moon.hourlyMotionDeg"), false, "Old hourlyMotionDeg read remained");
  assert.match(marginsSrc, /vp\.daytimeGlare\s*\?\s*"Daytime glare"/, "B2: daytimeGlare badge missing in stearns-margins.js");
  assert.match(marginsSrc, /weather\.isDaytimeSky/, "B2: daytime empty-state check missing in stearns-margins.js");

  const files = [
    "src/data/astro-citations.js",
    "src/data/classical-rules-db.js",
    "src/data/sky-events-catalog.js",
    "src/data/transit-interpretations-db.js",
    "src/ephemeris/readings-engine.js",
    "tests/readings-engine.test.mjs",
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(HEAVENS_DIR, rel), "utf8");
    for (const rx of LEGACY_PII_PATTERNS) {
      assert.equal(rx.test(src), false, `Legacy PII ${rx} leaked in ${rel}`);
    }
    if (!rel.startsWith("tests/")) {
      assert.equal(/Number\.isFinite\(\s*Number\(/.test(src), false, `Unguarded Number.isFinite(Number(...)) in ${rel}`);
      assert.equal(/Number\([^)]+\)\s*\|\|\s*0/.test(src), false, `Unguarded Number(x) || 0 in ${rel}`);
      assert.equal(/toFiniteNumberOrNull\([^)]*(?:eclLon|eclLat|orb|Orb|alt|Alt|az|Az|DegPerDay|Motion)[^)]*\)\s*\?\?\s*0\b/.test(src), false, `Law 2 ?? 0 coercion on astro field in ${rel}`);
      assert.equal(/\b(document|window)\.[A-Za-z_$]/.test(src), false, `DOM global in pure module ${rel}`);
    }
  }

  // Runtime PII scan across all 5 personas
  for (const bp of Object.values(SHOWCASE_PERSONAS)) {
    const out = computeMultiHorizonReading({ birthProfile: bp, observationDate: "2026-12-19T08:50:00Z", horizon: "30d", mode: "personal" });
    const allText = collectStrings(out).join(" ");
    for (const rx of LEGACY_PII_PATTERNS) {
      assert.equal(rx.test(allText), false, `Runtime PII ${rx} leaked for ${bp.id}`);
    }
  }

  const t0 = performance.now();
  computeGlobalSkyWeatherForHorizon({ observationDate: "2026-12-19T08:50:00Z", horizon: "30d" });
  const gMs = performance.now() - t0;
  assert.ok(gMs < 350, `Global 30d too slow: ${gMs.toFixed(1)}ms`);

  const t1 = performance.now();
  computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.rowan, observationDate: "2026-12-19T08:50:00Z", horizon: "30d" });
  const pMs = performance.now() - t1;
  assert.ok(pMs < 900, `Personal 30d too slow: ${pMs.toFixed(1)}ms`);
});

test("Industry-parity ranking: zero Moon spam in 7d, tight outer-planet orbs in 24h, mirror-axis dedupe & prose variety", () => {
  const obs = "2026-12-19T08:50:00Z";
  // Rowan has Moon as Year Lord in Dec 2026 — previously caused Moon to crowd 7d.
  const r7 = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.rowan, observationDate: obs, horizon: "7d" });
  const transitItems7 = r7.items.filter((it) => it.kind === "transit_peak" || it.kind === "transit_active");
  const moonItems7 = transitItems7.filter((it) => it.transitPlanet === "Moon");
  assert.ok(transitItems7.length >= 4, "Expected at least 4 personal transits in 7d");
  assert.ok(moonItems7.length <= 2, `7d Moon crowding regressed: ${moonItems7.length} Moon items`);

  // 24h must never leak wide-orb (> 2.5°) non-peaking outer planet transits
  const r24 = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.rowan, observationDate: obs, horizon: "24h" });
  const outerSet = new Set(["Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]);
  for (const it of r24.items) {
    if (it.kind === "transit_active" && outerSet.has(it.transitPlanet)) {
      assert.ok((it.orbDeg ?? 99) <= 2.51, `Wide-orb active outer transit leaked into 24h: ${it.title} (${it.orbDeg}°)`);
    }
  }

  // Mirror-axis deduplication: no item pair shares same transitPlanet on Ascendant + Descendant simultaneously
  for (const horizon of ["24h", "7d", "30d"]) {
    const rd = computePersonalReadingForHorizon({ birthProfile: SHOWCASE_PERSONAS.elena, observationDate: obs, horizon });
    const transits = rd.items.filter((it) => it.kind === "transit_peak" || it.kind === "transit_active");
    for (let i = 0; i < transits.length; i++) {
      for (let j = i + 1; j < transits.length; j++) {
        const a = transits[i];
        const b = transits[j];
        if (a.transitPlanet === b.transitPlanet && a.isExactPeakInWindow === b.isExactPeakInWindow) {
          const pairNames = [a.natalBodyName, b.natalBodyName].sort().join("|");
          if (pairNames === "Ascendant|Descendant" || pairNames === "IC|Midheaven") {
            const dt = Math.abs((a.timestamp?.jdUtc ?? 0) - (b.timestamp?.jdUtc ?? 0));
            assert.ok(dt >= 0.03, `Duplicate mirror-axis angle pair in ${horizon}: ${a.title} & ${b.title}`);
          }
        }
      }
    }
  }

  // Fast-to-outer bespoke pair dynamics (134 total pairs)
  assert.ok(Object.keys(PAIR_DYNAMICS).length >= 134, `Expected >= 134 bespoke PAIR_DYNAMICS, got ${Object.keys(PAIR_DYNAMICS).length}`);
  for (const key of ["Sun->Neptune", "Venus->Uranus", "Venus->Pluto", "Mars->Pluto"]) {
    assert.ok(PAIR_DYNAMICS[key], `Missing bespoke pair ${key}`);
  }
});

test("QA #1 Blocker 4: unified dignity matches classicalDignity for classical seven planets and modernRulership for outer planets", () => {
  const CLASSICAL_SEVEN_SET = new Set(["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]);
  const OUTER_SET = new Set(["Uranus", "Neptune", "Pluto"]);
  let classicalChecked = 0;
  let minorClassicalDignityChecked = 0;
  let outerChecked = 0;

  for (const bp of [SHOWCASE_PERSONAS.rowan, SHOWCASE_PERSONAS.elena, SHOWCASE_PERSONAS.amara]) {
    const rd = computePersonalReadingForHorizon({
      birthProfile: bp,
      observationDate: "2026-12-19T08:50:00Z",
      horizon: "30d",
    });
    const transits = rd.items.filter((it) => it.kind === "transit_peak" || it.kind === "transit_active");
    for (const it of transits) {
      if (CLASSICAL_SEVEN_SET.has(it.transitPlanet) && it.classicalDignity) {
        classicalChecked += 1;
        assert.equal(
          it.dignity?.system,
          "classical_hellenistic",
          `${it.transitPlanet} transit must emit classical_hellenistic unified dignity`
        );
        assert.equal(
          it.dignity?.kind,
          it.classicalDignity.primaryStatus,
          `${it.transitPlanet} dignity.kind (${it.dignity?.kind}) contradicted classicalDignity.primaryStatus (${it.classicalDignity.primaryStatus})`
        );
        assert.equal(it.dignity?.primaryStatus, it.classicalDignity.primaryStatus);
        assert.equal(it.dignity?.score, it.classicalDignity.score);
        assert.equal(it.dignity?.isPeregrine, it.classicalDignity.isPeregrine);
        if (["Triplicity", "Bound", "Face", "Triplicity (Sect Unknown)"].includes(it.classicalDignity.primaryStatus)) {
          minorClassicalDignityChecked += 1;
          assert.notEqual(
            it.dignity?.kind,
            "Peregrine",
            `${it.transitPlanet} in ${it.classicalDignity.primaryStatus} must NEVER emit dignity.kind === "Peregrine"`
          );
        }
      } else if (OUTER_SET.has(it.transitPlanet)) {
        outerChecked += 1;
        assert.equal(it.classicalDignity, null);
        assert.equal(it.dignity?.system, "modern_psychological");
        assert.equal(it.dignity?.kind, it.modernRulership?.kind);
      }
    }
  }

  assert.ok(classicalChecked >= 5, `Expected >= 5 classical transits verified, got ${classicalChecked}`);
  assert.ok(
    minorClassicalDignityChecked >= 1,
    `Expected >= 1 classical planet in Triplicity/Bound/Face verified (non-vacuous), got ${minorClassicalDignityChecked}`
  );
  assert.ok(outerChecked >= 1, `Expected >= 1 outer planet transit verified, got ${outerChecked}`);
});
