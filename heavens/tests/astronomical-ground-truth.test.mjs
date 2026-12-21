import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import { readFileSync } from "node:fs";
import {
  applyAtmosphericRefractionDeg,
  buildGreatCircles,
  buildNutationMatrix,
  buildSkyMatrix,
  computeBodyEclipticLonDeg,
  computeBodyJ2000UnitVec,
  computeDeltaTSec,
  computeLunarNodes,
  computeMoonGeocentricEcliptic,
  computeNutation,
  computePlanetRetrogradeState,
  computeSkyState,
  computeSolarSystem,
  computeTimeState,
  dateToJdUtc,
  eclipticLonLatToJ2000Vec,
  jdToGastDeg,
  jdToGmstDeg,
  meanObliquityDeg,
  resolveIanaTzOffsetStr,
  trueObliquityDeg,
} from "../src/ephemeris/ephemeris.js";
import {
  KNOWN_LOCATIONS,
  SHOWCASE_PERSONAS,
  computeAscendantAndMc,
  computeBirthChart,
  computeDailyNatalBrief,
  eclipticLonToZodiac,
  lonToTropicalSignParts,
} from "../src/ephemeris/astrology.js";
import {
  evaluateCompassMeasurement,
  extractBodyArchetypeKey,
  findIauConstellationForJ2000Vec,
  getCanonicalAspectOrb,
  projectJ2000ToLiveAltAz,
} from "../src/ephemeris/compass-engine.js";
import { getPlanetaryFluency } from "../src/data/astro-consensus-matrix.js";
import {
  evaluateClassicalDignity,
  evaluateSolarCondition,
} from "../src/data/classical-rules-db.js";
import { SYNODIC_ORBITAL_FACTS } from "../src/data/sky-events-catalog.js";
import { CONSTELLATION_LORE } from "../src/data/constellation-lore.js";
import { ICONIC_SKY_LOCATIONS } from "../src/data/iconic-skies.js";
import {
  SOLSTICES_EQUINOXES,
  getActiveAndUpcomingAstronomicalEvents,
} from "../src/data/astronomical-events.js";
import {
  auditTruthClaims,
  computeVerifiedTruthSnapshot,
  reconcileTropicalAndIau,
} from "../src/ephemeris/truth-engine.js";
import {
  computeGlobalSkyWeatherForHorizon,
  computeSectRelation,
  scanSeasonalIngresses,
} from "../src/ephemeris/readings-engine.js";
import {
  inferNearestIanaTz,
  resolveTimezoneForDate,
} from "../src/ui/world-location-picker.js";
import { computeMagneticDeclinationDeg } from "../src/sky-sight/sensors.js";
import { parseDuneShowingFromUrl } from "../src/ui/dune-showing.js";
import {
  buildDailyLedaLesson,
  buildMonthlyLedaLesson,
  buildNatalIntroLesson,
  createPersonalizedLedaAdapter,
} from "../src/ui/leda-personalization.js";
import { buildPersonalizedChartAndAppTour } from "../src/ui/personal-guide-compiler.js";
import { createPersonalGuideClient } from "../src/ui/personal-guide-client.js";
import { compileEpisode, enforceEngineLawsOnCourse } from "../src/engine/story-engine.js";
import {
  svgAspectAngleBadge,
  svgAspectGeometryWheel,
} from "../src/ui/aspect-geometry-inset.js";
import { renderCompassCrossSectionSvg } from "../src/ui/desktop-instruments.js";
import { renderGuidedMiniDiagram } from "../src/ui/guided-tour-board.js";
import { buildFirstSkyInteractiveEpisode } from "../src/engine/first-sky-episode.js";

const require = createRequire(import.meta.url);
const { runFourLevelGuideQA } = require("../server/guide-qa-gate.cjs");

const RAD2DEG = 180.0 / Math.PI;
const DEG2RAD = Math.PI / 180.0;

function angularSepDegFromRaDec(ra1Deg, dec1Deg, ra2Deg, dec2Deg) {
  const r1 = ra1Deg * DEG2RAD;
  const d1 = dec1Deg * DEG2RAD;
  const r2 = ra2Deg * DEG2RAD;
  const d2 = dec2Deg * DEG2RAD;
  const cosSep = Math.max(
    -1,
    Math.min(1, Math.sin(d1) * Math.sin(d2) + Math.cos(d1) * Math.cos(d2) * Math.cos(r1 - r2))
  );
  return Math.acos(cosSep) * RAD2DEG;
}

function angularSepDegFromVecs(v1, v2) {
  const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
  return Math.acos(dot) * RAD2DEG;
}

function shortestLonDiffDeg(a, b) {
  let d = Math.abs((((a - b) % 360) + 360) % 360);
  if (d > 180) d = 360 - d;
  return d;
}

// ============================================================================
// 1. MEEUS CH. 12 GMST & CH. 47 MOON GROUND TRUTH
// ============================================================================
test("External Ground Truth: Meeus Ch. 12 GMST (1987-04-10 00:00:00 UTC = 197.693195° ± 0.5\")", () => {
  const jd = dateToJdUtc("1987-04-10", "00:00:00", "+00:00");
  assert.equal(jd, 2446895.5, "JD for 1987-04-10 00:00 UTC must be 2446895.5");
  const gmst = jdToGmstDeg(jd);
  const expected = 197.693195;
  const errArcsec = Math.abs(gmst - expected) * 3600.0;
  assert.ok(
    errArcsec <= 0.5,
    `Meeus Ch. 12 GMST error ${errArcsec.toFixed(3)}" exceeds 0.5" (got ${gmst.toFixed(6)}°, expected ${expected}°)`
  );
});

test("External Ground Truth: Meeus Ch. 47 Moon Mean (133.162655° ± 2\") & JPL DE441 Apparent (133.166689° ± 5\") Longitude", () => {
  // 1992-04-12 00:00:00 TD = JD 2448724.5
  const jdTt = 2448724.5;
  const moonGeo = computeMoonGeocentricEcliptic(jdTt);
  const moonAppLon = computeBodyEclipticLonDeg("Moon", jdTt);

  const expectedMean = 133.162655; // Meeus Ex 47.a (mean equinox of date)
  const expectedApp = 133.166689;  // NASA JPL Horizons DE441 apparent longitude (+16.59" Δψ)
  const meanErrArcsec = shortestLonDiffDeg(moonGeo.meanEclLonDeg, expectedMean) * 3600.0;
  const appErrArcsec = shortestLonDiffDeg(moonAppLon, expectedApp) * 3600.0;

  assert.ok(
    meanErrArcsec <= 2.0,
    `Meeus Ch. 47 Moon mean error ${meanErrArcsec.toFixed(2)}" exceeds 2" (got ${moonGeo.meanEclLonDeg.toFixed(6)}°, expected ${expectedMean}°)`
  );
  assert.ok(
    appErrArcsec <= 5.0,
    `JPL DE441 Moon apparent error ${appErrArcsec.toFixed(2)}" exceeds 5" (got ${moonAppLon.toFixed(6)}°, expected ${expectedApp}°)`
  );
});

// ============================================================================
// 2. ECLIPSE, TRANSITS & GREAT CONJUNCTION BENCHMARKS (USNO / JPL HORIZONS)
// ============================================================================
test("External Ground Truth: 2026 Total Solar Eclipse (Iceland), 2012 Transit of Venus, 2019 Transit of Mercury, 2020 Great Conjunction", () => {
  // A. 2026 Total Solar Eclipse — West Iceland (Látrabjarg / Breiðafjörður: 65.50°N, -24.53°W) at 2026-08-12T17:47:06Z
  const eclipseTs = computeTimeState("2026-08-12", "17:47:06", "+00:00", -24.53);
  const eclipseSys = computeSolarSystem(eclipseTs, 65.50);
  const eclSun = eclipseSys.find((b) => b.name === "Sun");
  const eclMoon = eclipseSys.find((b) => b.name === "Moon");
  const eclipseSep = angularSepDegFromRaDec(eclSun.raDeg, eclSun.decDeg, eclMoon.raDeg, eclMoon.decDeg);
  assert.ok(
    eclipseSep < 0.05,
    `2026 Iceland Total Solar Eclipse topocentric Sun-Moon sep ${eclipseSep.toFixed(4)}° must be < 0.05°`
  );

  // B. 2012 Transit of Venus — 2012-06-06T01:29:36Z (JPL geocentric sep ≈ 0.154°)
  const venusJdUtc = dateToJdUtc("2012-06-06", "01:29:36", "+00:00");
  const venusJdTt = venusJdUtc + computeDeltaTSec(venusJdUtc) / 86400.0;
  const venusSep = angularSepDegFromVecs(
    computeBodyJ2000UnitVec("Sun", venusJdTt),
    computeBodyJ2000UnitVec("Venus", venusJdTt)
  );
  assert.ok(
    Math.abs(venusSep - 0.154) <= 0.02,
    `2012 Transit of Venus Sun-Venus sep ${venusSep.toFixed(4)}° must be 0.154° ± 0.02°`
  );

  // C. 2019 Transit of Mercury — 2019-11-11T15:19:48Z (JPL geocentric sep ≈ 0.021°)
  const mercJdUtc = dateToJdUtc("2019-11-11", "15:19:48", "+00:00");
  const mercJdTt = mercJdUtc + computeDeltaTSec(mercJdUtc) / 86400.0;
  const mercSep = angularSepDegFromVecs(
    computeBodyJ2000UnitVec("Sun", mercJdTt),
    computeBodyJ2000UnitVec("Mercury", mercJdTt)
  );
  assert.ok(
    Math.abs(mercSep - 0.021) <= 0.02,
    `2019 Transit of Mercury Sun-Mercury sep ${mercSep.toFixed(4)}° must be 0.021° ± 0.02°`
  );

  // D. 2020 Great Conjunction Jupiter–Saturn — 2020-12-21T18:22:00Z (JPL geocentric sep ≈ 0.102°)
  const gcJdUtc = dateToJdUtc("2020-12-21", "18:22:00", "+00:00");
  const gcJdTt = gcJdUtc + computeDeltaTSec(gcJdUtc) / 86400.0;
  const gcSep = angularSepDegFromVecs(
    computeBodyJ2000UnitVec("Jupiter", gcJdTt),
    computeBodyJ2000UnitVec("Saturn", gcJdTt)
  );
  assert.ok(
    Math.abs(gcSep - 0.102) <= 0.03,
    `2020 Great Conjunction Jupiter-Saturn sep ${gcSep.toFixed(4)}° must be 0.102° ± 0.03°`
  );
});

// ============================================================================
// 3. DYNAMIC NASA ESPENAK-MEEUS DELTA-T
// ============================================================================
test("External Ground Truth: NASA Espenak-Meeus computeDeltaTSec across 2500 BCE to 2026 CE", () => {
  const dt1900 = computeDeltaTSec(dateToJdUtc("1900-01-01", "00:00:00", "+00:00"));
  const dt1991 = computeDeltaTSec(dateToJdUtc("1991-06-20", "00:00:00", "+00:00"));
  const dt2026 = computeDeltaTSec(dateToJdUtc("2026-06-01", "00:00:00", "+00:00"));
  // 1 CE (Jan 1, year 1 ≈ JD 1721425.5) and 2500 BCE (year -2499 ≈ JD 808318.0)
  const dt1CE = computeDeltaTSec(1721425.5);
  const dt2500BCE = computeDeltaTSec(808318.0);

  assert.ok(Math.abs(dt1900 - (-2.8)) < 1.5, `1900 ΔT ${dt1900.toFixed(2)}s expected ~-2.8s`);
  assert.ok(Math.abs(dt1991 - 58.0) < 1.5, `1991 ΔT ${dt1991.toFixed(2)}s expected ~58s`);
  assert.ok(Math.abs(dt2026 - 69.2) < 3.0, `2026 ΔT ${dt2026.toFixed(2)}s expected ~69.2s`);
  assert.ok(Math.abs(dt1CE - 10573) < 400, `1 CE ΔT ${dt1CE.toFixed(0)}s expected ~10,573s`);
  assert.ok(Math.abs(dt2500BCE - 59670) < 1500, `2500 BCE ΔT ${dt2500BCE.toFixed(0)}s expected ~59,670s`);
});

// ============================================================================
// 4. MOON HELPER PARITY (NO CRASH, NO [1,0,0], MATCHES COMPUTESOLARSYSTEM)
// ============================================================================
test("Moon Helper Parity: computeBodyEclipticLonDeg & computeBodyJ2000UnitVec match computeSolarSystem within <1.1° parallax", () => {
  const ts = computeTimeState("2026-09-15", "04:00:00", "+00:00", -74.006);
  const moonLon = computeBodyEclipticLonDeg("Moon", ts.jdTt);
  const moonVec = computeBodyJ2000UnitVec("Moon", ts.jdTt);

  assert.ok(Number.isFinite(moonLon) && moonLon >= 0 && moonLon < 360);
  assert.equal(moonVec.length, 3);
  const norm = Math.hypot(moonVec[0], moonVec[1], moonVec[2]);
  assert.ok(Math.abs(norm - 1.0) < 1e-6, `Moon unit vector must be normalized (got ${norm})`);
  assert.ok(
    !(Math.abs(moonVec[0] - 1) < 1e-6 && Math.abs(moonVec[1]) < 1e-6 && Math.abs(moonVec[2]) < 1e-6),
    "Moon J2000 unit vector must NEVER fall back to [1,0,0]"
  );

  const sys = computeSolarSystem(ts, 40.7128);
  const moonSys = sys.find((b) => b.name === "Moon");
  assert.ok(moonSys, "computeSolarSystem must return Moon");
  const lonDiff = shortestLonDiffDeg(moonLon, moonSys.eclLonDeg);
  const vecSep = angularSepDegFromVecs(moonVec, moonSys.j2000Vec);
  assert.ok(lonDiff < 1.1, `Geocentric vs topocentric Moon longitude diff ${lonDiff.toFixed(3)}° must be < 1.1°`);
  assert.ok(vecSep < 1.1, `Geocentric vs topocentric Moon J2000 sep ${vecSep.toFixed(3)}° must be < 1.1°`);
});

// ============================================================================
// 5. SOUTHERN HEMISPHERE LOCAL MERIDIAN & POLAR LATITUDE ASCENDANT/MC
// ============================================================================
test("Southern Hemisphere Local Meridian: buildGreatCircles(90, -33.87, 23.436) spans v=-1..+1 with valid negative-dec lower ticks", () => {
  const gc = buildGreatCircles(90, -33.87, 23.436);
  assert.ok(Array.isArray(gc.meridian) && gc.meridian.length >= 1 && gc.meridian[0].length >= 50);
  assert.ok(Array.isArray(gc.meridianPtsDeg) && gc.meridianPtsDeg.length > 20);
  assert.ok(Array.isArray(gc.meridianTicks) && gc.meridianTicks.length > 0);

  for (const [, , dec] of gc.meridianPtsDeg) {
    assert.ok(Number.isFinite(dec) && Math.abs(dec) <= 90.001, `Invalid meridian dec ${dec}°`);
  }
  for (const tick of gc.meridianTicks) {
    assert.ok(Number.isFinite(tick.deg) && Math.abs(tick.deg) <= 90.001, `Invalid tick dec ${tick.deg}°`);
  }

  const lowerNegTicks = gc.meridianTicks.filter((t) => t.branch === "lower" && t.deg < 0);
  assert.ok(lowerNegTicks.length >= 2, "Sydney meridian must include negative-declination lower-culmination ticks");

  const vVals = gc.meridianPtsDeg.map((p) => p[1]);
  assert.ok(Math.min(...vVals) <= -0.99, `Meridian must reach South horizon v=-1 (min=${Math.min(...vVals)})`);
  assert.ok(Math.max(...vVals) >= 0.99, `Meridian must reach North horizon v=+1 (max=${Math.max(...vVals)})`);
});

test("Polar Latitude Ascendant & MC: Tromsø (69.65°N) flags polarLatitude & mcBelowHorizon; ±90° stays finite", () => {
  const eps = meanObliquityDeg(2461000.5);

  // Tromsø at LST 270° (Winter Solstice point on upper meridian: dec = -23.44° -> alt = 90 - 69.65 - 23.44 = -3.09° < 0!)
  const tromsoBelow = computeAscendantAndMc(270, 69.65, eps);
  assert.equal(tromsoBelow.polarLatitude, true);
  assert.equal(tromsoBelow.mcBelowHorizon, true, "At 69.65°N and LST 270°, MC (-23.4° dec) is genuinely below the horizon");
  assert.ok(tromsoBelow.mcAltDeg < 0);

  // Tromsø at LST 90° (Summer Solstice point on upper meridian: dec = +23.44° -> alt = +43.8° > 0)
  const tromsoAbove = computeAscendantAndMc(90, 69.65, eps);
  assert.equal(tromsoAbove.polarLatitude, true);
  assert.equal(tromsoAbove.mcBelowHorizon, false);
  assert.ok(tromsoAbove.mcAltDeg > 40);

  // Exact Poles (±90°): finite outputs, zero NaN, polarSingular flagged
  for (const poleLat of [90.0, -90.0]) {
    const res = computeAscendantAndMc(123.4, poleLat, eps);
    assert.equal(res.polarSingular, true);
    assert.equal(res.polarLatitude, true);
    assert.ok(Number.isFinite(res.ascendantLonDeg));
    assert.ok(Number.isFinite(res.mcLonDeg));
    assert.ok(Number.isFinite(res.descendantLonDeg));
    assert.ok(Number.isFinite(res.icLonDeg));
  }
});

// ============================================================================
// 6. SIGN-CUSP SSOT & TRUTH-ENGINE REGRESSIONS
// ============================================================================
test("Sign-Cusp SSOT: 29.995° formats identically as Aries 29°59' in astrology.js and truth-engine.js", () => {
  const aParts = lonToTropicalSignParts(29.995);
  const aZod = eclipticLonToZodiac(29.995);
  const tRec = reconcileTropicalAndIau({ eclLonDeg: 29.995 });

  assert.equal(aParts.sign.name, "Aries");
  assert.equal(aParts.wholeDeg, 29);
  assert.equal(aParts.arcMin, 59);
  assert.equal(aParts.degFormatted, "29°59'");
  assert.equal(aZod.name, "Aries");
  assert.equal(aZod.degFormatted, "29°59'");
  assert.equal(tRec.tropical.signName, "Aries");
  assert.equal(tRec.tropical.degFormatted, "29°59'");
});

test("truth-engine.js: fixedB outer-planet Waxing/Waning, True Lunar Node Direct (2026-01-09), & mixed-copy COPY_SIGN_MISMATCH", () => {
  // A. True Lunar Node Direct motion on 2026-01-09
  const jan9Snap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: "2026-01-09T12:00:00Z",
    latDeg: 40.7128,
    lonDeg: -74.006,
    tzOffsetStr: "-05:00",
    majorOnly: true,
  });
  const liveNode = jan9Snap.liveByName["North Node"];
  assert.ok(liveNode, "truthSnapshot must compute live North Node");
  assert.equal(
    liveNode.isRetrograde,
    false,
    `True North Node on 2026-01-09 is in Direct motion (got isRetrograde=${liveNode.isRetrograde}, dLon=${liveNode.dLonDegPerDay})`
  );

  // B. Outer-planet Waxing/Waning relative to FIXED natal target (fixedB: true)
  // Pick a transit from an active snapshot and verify its directionality matches fixed natal lon
  const decSnap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.elena,
    observationDate: "2026-12-18T18:00:00Z",
    latDeg: 40.7128,
    lonDeg: -74.006,
    tzOffsetStr: "-05:00",
    majorOnly: true,
  });
  assert.ok(Array.isArray(decSnap.activeTransits) && decSnap.activeTransits.length > 0);
  for (const tr of decSnap.activeTransits) {
    assert.ok(tr.directionality, `Active transit ${tr.liveBody}-${tr.natalBody} must include directionality`);
    const liveLon = decSnap.liveByName[tr.liveBody]?.tropical?.eclLonDeg;
    const natLon = decSnap.natalByName[tr.natalBody]?.tropical?.eclLonDeg;
    const diffForward = (((liveLon - natLon) % 360) + 360) % 360;
    if (diffForward > 1 && diffForward < 179) {
      assert.equal(tr.directionality.cyclePhase, "Waxing", `${tr.liveBody} (${liveLon.toFixed(1)}°) ahead of fixed natal ${tr.natalBody} (${natLon.toFixed(1)}°) must be Waxing`);
    } else if (diffForward > 181 && diffForward < 359) {
      assert.equal(tr.directionality.cyclePhase, "Waning", `${tr.liveBody} (${liveLon.toFixed(1)}°) behind fixed natal ${tr.natalBody} (${natLon.toFixed(1)}°) must be Waning`);
    }
  }

  // C. Mixed birth + live prose: COPY_SIGN_MISMATCH catches fabricated live sign
  const realBirthSunSign = decSnap.natalByName.Sun.tropical.signName;
  const realLiveMarsSign = decSnap.liveByName.Mars.tropical.signName;
  const fakeLiveMarsSign = realLiveMarsSign === "Gemini" ? "Capricorn" : "Gemini";
  const audit = auditTruthClaims(
    [
      {
        kind: "copy",
        text: `Your birth Sun in ${realBirthSunSign} meets live Mars in ${fakeLiveMarsSign}.`,
      },
    ],
    decSnap
  );
  assert.equal(audit.passed, false, "Fabricated live Mars sign in mixed birth+live prose must fail auditTruthClaims");
  assert.ok(
    audit.defects.some((d) => d.code === "COPY_SIGN_MISMATCH" && d.body === "Mars"),
    `Expected COPY_SIGN_MISMATCH for Mars, got: ${JSON.stringify(audit.defects)}`
  );
});

// ============================================================================
// 7. READINGS-ENGINE REGRESSIONS (OUTER PLANETS, CAZIMI/COMBUST, MERCURY SECT)
// ============================================================================
test("readings-engine.js: Pluto/Neptune NOT Stationary in now, 2026-03-07 Sun-Mercury solarCondition, & Mercury dual sect", () => {
  // A. Pluto & Neptune must NOT be falsely labeled Stationary during normal motion in horizon: "now"
  // Non-vacuous check: directly verify live retrograde/velocity states AND globalNow items
  const jdJun15 = dateToJdUtc("2026-06-15", "12:00:00", "+00:00");
  const jdJun15Tt = jdJun15 + computeDeltaTSec(jdJun15) / 86400.0;
  for (const outer of ["Pluto", "Neptune"]) {
    const rxState = computePlanetRetrogradeState(outer, jdJun15Tt);
    assert.ok(rxState && Number.isFinite(rxState.dLonDegPerDay), `${outer} must yield finite daily motion`);
    assert.ok(
      Math.abs(rxState.dLonDegPerDay) > 0.002,
      `${outer} on 2026-06-15 must NOT be Stationary (dLon=${rxState.dLonDegPerDay})`
    );
  }
  const globalNow = computeGlobalSkyWeatherForHorizon({
    observationDate: "2026-06-15T12:00:00Z",
    horizon: "now",
    latDeg: 40.7128,
    lonDeg: -74.006,
    tzOffsetStr: "-04:00",
  });
  const falseStations = (globalNow.items || []).filter(
    (it) =>
      (it.transitBodyName === "Pluto" || it.transitBodyName === "Neptune" || it.planet === "Pluto" || it.planet === "Neptune") &&
      it.motionState === "Stationary"
  );
  assert.equal(falseStations.length, 0, "Pluto & Neptune must not emit false Stationary states in horizon:'now'");

  // B. Global Sun–Mercury inferior conjunction (2026-03-07) detects solarCondition (Cazimi or Combust)
  const mar7 = computeGlobalSkyWeatherForHorizon({
    observationDate: "2026-03-07T06:00:00Z",
    horizon: "24h",
    latDeg: 40.7128,
    lonDeg: -74.006,
    tzOffsetStr: "-05:00",
  });
  const sunMerc = (mar7.items || []).find(
    (it) =>
      it.aspectName === "Conjunction" &&
      ((it.transitBodyName === "Sun" && it.natalBodyName === "Mercury") ||
        (it.transitBodyName === "Mercury" && it.natalBodyName === "Sun") ||
        (it.bodyA === "Sun" && it.bodyB === "Mercury") ||
        (it.bodyA === "Mercury" && it.bodyB === "Sun") ||
        (Array.isArray(it.bodies) && it.bodies.includes("Sun") && it.bodies.includes("Mercury")))
  );
  assert.ok(sunMerc, "2026-03-07 24h global sky weather must detect Sun–Mercury Conjunction");
  const solarCond = sunMerc.classicalCondition?.solarCondition || sunMerc.classicalContext?.solarCondition || null;
  assert.ok(solarCond && solarCond.isNotable, "Sun–Mercury conjunction on 2026-03-07 must detect notable solarCondition");
  assert.ok(
    /cazimi|combust/i.test(String(solarCond.state || solarCond.label || "")),
    `Expected Cazimi/Combust solarCondition, got: ${JSON.stringify(solarCond)}`
  );

  // C. Mercury dual sect (Morning/Oriental = Day, Evening/Occidental = Night)
  assert.equal(computeSectRelation("Mercury", "day", "morning"), "in_sect");
  assert.equal(computeSectRelation("Mercury", "day", "evening"), "out_of_sect");
  assert.equal(computeSectRelation("Mercury", "night", "evening"), "in_sect");
  assert.equal(computeSectRelation("Mercury", "night", "morning"), "out_of_sect");
  assert.equal(computeSectRelation("Mercury", "day", "oriental"), "in_sect");
  assert.equal(computeSectRelation("Mercury", "night", "occidental"), "in_sect");
});

// ============================================================================
// 8. WORLD-LOCATION-PICKER DST, HISTORICAL LMT & IANA INFERENCE
// ============================================================================
test("world-location-picker.js: NYC DST transition morning (2026-03-08), 1850 LMT (-04:56), & inferNearestIanaTz", () => {
  const preDst = resolveTimezoneForDate("America/New_York", "2026-03-08", -74.006, "00:30:00");
  assert.equal(preDst.tzOffsetStr, "-05:00", "2026-03-08 00:30 NYC must still be EST (-05:00)");

  const postDst = resolveTimezoneForDate("America/New_York", "2026-03-08", -74.006, "12:00:00");
  assert.equal(postDst.tzOffsetStr, "-04:00", "2026-03-08 12:00 NYC must be EDT (-04:00)");

  const lmt1850 = resolveTimezoneForDate("America/New_York", "1850-07-04", -74.006, "12:00:00");
  assert.equal(lmt1850.tzOffsetStr, "-04:56", "1850 NYC must resolve Local Mean Time (-04:56)");

  assert.equal(inferNearestIanaTz(40.7128, -74.006), "America/New_York");
  assert.equal(inferNearestIanaTz(35.6762, 139.6503), "Asia/Tokyo");
  assert.equal(inferNearestIanaTz(-33.8688, 151.2093), "Australia/Sydney");
});

// ============================================================================
// 9. WMM-2025 MAGNETIC DECLINATION & DUNE SHOWING DEEP-LINK
// ============================================================================
test("sensors.js: Full N=12 WMM-2025 magnetic declination within ±0.01° of official NOAA NCEI API across 12 global cities", () => {
  // Exact official NOAA NCEI Geomag Calculator API (model WMM-2025, epoch 2026-07-02 = 2026.4987)
  const references = [
    { name: "Alert, Nunavut", lat: 82.5018, lon: -62.3481, noaaDeg: -39.38795 },
    { name: "Seattle, WA", lat: 47.6062, lon: -122.3321, noaaDeg: 14.90511 },
    { name: "Wellington, NZ", lat: -41.2865, lon: 174.7762, noaaDeg: 23.26858 },
    { name: "McMurdo, Antarctica", lat: -77.8419, lon: 166.6863, noaaDeg: 140.11511 },
    { name: "Maui, HI", lat: 20.7984, lon: -156.3319, noaaDeg: 9.32657 },
    { name: "NYC, NY", lat: 40.7128, lon: -74.0060, noaaDeg: -12.47444 },
    { name: "London, UK", lat: 51.5074, lon: -0.1278, noaaDeg: 1.16187 },
    { name: "Sydney, AU", lat: -33.8688, lon: 151.2093, noaaDeg: 12.82071 },
    { name: "Tokyo, JP", lat: 35.6762, lon: 139.6503, noaaDeg: -7.93135 },
    { name: "Reykjavik, IS", lat: 64.1466, lon: -21.9426, noaaDeg: -11.13512 },
    { name: "Johannesburg, ZA", lat: -26.2041, lon: 28.0473, noaaDeg: -20.75542 },
    { name: "Sao Paulo, BR", lat: -23.5505, lon: -46.6333, noaaDeg: -21.87935 },
  ];
  for (const ref of references) {
    const got = computeMagneticDeclinationDeg(ref.lat, ref.lon, 2026.4987);
    assert.ok(
      Number.isFinite(got) && Math.abs(got - ref.noaaDeg) <= 0.01,
      `${ref.name} WMM-2025 declination ${got?.toFixed(5)}° deviates > 0.01° from NOAA NCEI ${ref.noaaDeg}°`
    );
  }
});

test("dune-showing.js: ?theater=AMC+Lincoln+Square resolves NYC (~40.77°N, -73.98°W), NEVER Null Island (0, 0)", () => {
  const params = new URLSearchParams("theater=AMC+Lincoln+Square");
  const parsed = parseDuneShowingFromUrl(params);
  assert.ok(parsed, "Featured theater query must resolve");
  assert.ok(Math.abs(parsed.latDeg - 40.77) < 0.05, `Expected ~40.77°N, got ${parsed.latDeg}`);
  assert.ok(Math.abs(parsed.lonDeg - (-73.98)) < 0.05, `Expected ~-73.98°W, got ${parsed.lonDeg}`);
  assert.notEqual(parsed.latDeg, 0);
  assert.notEqual(parsed.lonDeg, 0);
});

// ============================================================================
// 10. LEDA QUIET SKY, ADAPTER, PERSONAL GUIDE CLIENT & QA GATE REGRESSIONS
// ============================================================================
test("leda-personalization.js: Daily quiet sky compiles with ZERO TypeError; Monthly quiet sky emits zero fabricated Trine; adapter forwards getObserverLocation & finalScript", async () => {
  const birthProfile = SHOWCASE_PERSONAS.rowan;
  const natalChart = computeBirthChart(birthProfile);

  // Force a quiet-sky daily brief (aspectName: null -> topAspect === null) to prove ZERO TypeError crash in Step 4!
  const quietDaily = buildDailyLedaLesson({
    birthProfile,
    natalChart,
    dailyBrief: {
      highlights: [
        {
          kind: "quiet_sky",
          hasActiveAspect: false,
          isGentleWeather: true,
          transitPlanet: "Sun",
          natalBodyName: "Sun",
          aspectName: null,
          angleDeg: null,
          orbDeg: null,
          separationDeg: 42.3,
        },
      ],
    },
    nowDateStr: "2026-07-14",
    displayName: "Rowan",
  });
  assert.equal(quietDaily.steps.length, 4);
  assert.equal(quietDaily.headlineTransit?.aspectName, "Quiet Sky");
  assert.ok(quietDaily.steps[3].narrationScript.length > 40);

  // Force a quiet-month outlook (zero peakTransits) to verify zero fabricated Trine & honest Step 4 closing
  const quietMonthly = buildMonthlyLedaLesson({
    birthProfile,
    natalChart,
    outlook: { alerts: [], peakTransits: [] },
    nowDateStr: "2026-07-14",
    displayName: "Rowan",
  });
  assert.equal(quietMonthly.steps.length, 4);
  assert.equal(quietMonthly.hasPeakTransit, false);
  const m2Text = quietMonthly.steps[1].narrationScript;
  const m4Text = quietMonthly.steps[3].narrationScript;
  assert.ok(!/\bTrine\b/i.test(m2Text), "Quiet-month Step 2 must NOT fabricate a Trine aspect");
  assert.ok(!/peak transit/i.test(m4Text), "Quiet-month Step 4 must NOT claim a peak transit date");

  // Adapter getObserverLocation + requestNarrationAudio finalScript/polished preservation
  let obsCalls = 0;
  const adapter = createPersonalizedLedaAdapter({
    getBirthProfile: () => birthProfile,
    getNatalChart: () => natalChart,
    getObserverLocation: () => {
      obsCalls++;
      return { latDeg: -33.8688, lonDeg: 151.2093, ianaTz: "Australia/Sydney" };
    },
    getDisplayName: () => "Rowan",
    previewUnlocked: true,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        audioUrl: "https://cdn.example.com/leda.wav",
        durationSec: 22.5,
        finalScript: "Polished Leda narration verified by QA gate.",
        polished: true,
        alignedBeats: [],
      }),
    }),
  });
  const compiledDaily = adapter.compileTrack("daily_leda", { nowDateStr: "2026-07-14" });
  assert.ok(obsCalls >= 1, "Adapter must invoke getObserverLocation when compiling track");
  const step0 = compiledDaily.steps[0];
  const audioRes = await adapter.requestNarrationAudio(step0);
  assert.equal(audioRes.ok, true);
  assert.equal(audioRes.finalScript, "Polished Leda narration verified by QA gate.");
  assert.equal(audioRes.polished, true);
  assert.equal(step0.narrationScript, "Polished Leda narration verified by QA gate.");
  assert.equal(step0.caption, "Polished Leda narration verified by QA gate.");

  // personal-guide-client.js preserves finalScript & polished and syncs step caption
  const client = createPersonalGuideClient({
    getAuthToken: async () => "test-token",
    narrationEndpoint: "/api/heavens-leda-narration",
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        audioUrl: "https://cdn.example.com/step.wav",
        durationSec: 18.0,
        finalScript: "Client polished narration text.",
        polished: true,
        alignedBeats: [],
      }),
    }),
  });
  const mockStep = {
    clipId: "test_step",
    estSec: 20,
    caption: "Raw unpolished text.",
    narrationScript: "Raw unpolished text.",
    beats: [{ atFrac: 0, anchorPhrase: "Raw" }],
    audioSource: { kind: "on_demand_tts", cacheKey: "leda_12345678:2026-07-14:test:step" },
  };
  const clientRes = await client.requestStepNarration(mockStep);
  assert.equal(clientRes.ok, true);
  assert.equal(clientRes.finalScript, "Client polished narration text.");
  assert.equal(clientRes.polished, true);
  assert.equal(mockStep.narrationScript, "Client polished narration text.");
  assert.equal(mockStep.caption, "Client polished narration text.");
});

test("personal-guide-compiler.js + story-engine.js: Quiet-sky day & Station Direct (personal_m4_2) pass runFourLevelGuideQA cleanly", () => {
  const birthProfile = SHOWCASE_PERSONAS.rowan;
  const natalChart = computeBirthChart(birthProfile);
  const course = compileEpisode("intro_astrology_course", {
    displayName: "Rowan",
    readingFor: "self",
    birthProfile,
    natalChart,
    nowDateStr: "2026-07-14",
    observerLocation: { latDeg: 40.7128, lonDeg: -74.006, ianaTz: "America/New_York" },
  });

  // Verify personal_m4_2 stationDirect beat is backed in chartFacts.verifiedDates
  const m4s2 = course.lessons.flatMap((l) => l.steps).find((s) => s.clipId === "personal_m4_2");
  assert.ok(m4s2, "Course must include personal_m4_2");
  const sdBeat = m4s2.beats.find((b) => b.stage?.clampPhase === "station_dir" && b.realDate?.iso);
  if (sdBeat) {
    const sdIso = sdBeat.realDate.iso.slice(0, 10);
    const backed = course.chartFacts.verifiedDates.some(
      (vd) => vd.isoDate === sdIso && vd.transitPlanet === sdBeat.realDate.liveBody && vd.isStationEvent === true
    );
    assert.equal(backed, true, `personal_m4_2 station_dir (${sdIso}) must be backed in chartFacts.verifiedDates`);
  }

  // Verify full 4-level QA gate passes with ZERO defects!
  const qa = runFourLevelGuideQA(course);
  assert.equal(
    qa.passed,
    true,
    `compileEpisode(intro_astrology_course) must pass runFourLevelGuideQA: ${JSON.stringify(
      (qa.tiers || []).map((t) => ({ tier: t.tier, pass: t.pass, defects: t.defects }))
    )}`
  );
});

test("guide-qa-gate.cjs: rejects orbDeg:null (INVALID_OR_NULL_ORB), catches swapped Sun/Moon signs, & accepts real IAU host constellations", () => {
  const birthProfile = SHOWCASE_PERSONAS.elena;
  const natalChart = computeBirthChart(birthProfile);
  const baseTour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    readingFor: "self",
    birthProfile,
    natalChart,
    nowDateStr: "2026-12-18",
  });
  const baseCourse = enforceEngineLawsOnCourse(baseTour, {
    natalChart,
    birthProfile,
    readingFor: "self",
  });

  // 1. Rejects orbDeg: null on a non-station aspect beat -> INVALID_OR_NULL_ORB
  const nullOrbTour = structuredClone(baseCourse);
  const aspectVd = nullOrbTour.chartFacts.verifiedDates.find(
    (vd) => vd && !vd.isStationEvent && ["Conjunction", "Sextile", "Square", "Trine", "Opposition"].includes(vd.aspectName)
  );
  assert.ok(aspectVd, "Tour must have at least one aspect entry in verifiedDates");
  aspectVd.orbDeg = null;
  const qaNullOrb = runFourLevelGuideQA(nullOrbTour);
  assert.equal(qaNullOrb.passed, false, "Aspect entry with orbDeg: null must be rejected");
  assert.ok(
    qaNullOrb.tiers[1].defects.some((d) => d.includes("INVALID_OR_NULL_ORB")),
    `Expected INVALID_OR_NULL_ORB defect, got: ${JSON.stringify(qaNullOrb.tiers[1].defects)}`
  );

  // 2. Catches swapped Sun / Moon signs
  const swappedTour = structuredClone(baseCourse);
  const origSun = swappedTour.chartFacts.sunSign;
  swappedTour.chartFacts.sunSign = swappedTour.chartFacts.moonSign;
  swappedTour.chartFacts.moonSign = origSun;
  const qaSwapped = runFourLevelGuideQA(swappedTour);
  assert.equal(qaSwapped.passed, false, "Swapped Sun/Moon signs must fail Tier 2 fact-lock");
  assert.ok(
    qaSwapped.tiers[1].defects.some((d) => /contradicted verified (Sun|Moon) sign/i.test(d)),
    `Expected sign contradiction defect, got: ${JSON.stringify(qaSwapped.tiers[1].defects)}`
  );

  // 3. Accepts real IAU host constellations (sunIauHost / moonIauHost) even when precessed off namesake sign
  const iauHostTour = structuredClone(baseCourse);
  iauHostTour.chartFacts.sunIauHost = "Pisces";
  iauHostTour.chartFacts.moonIauHost = "Capricornus";
  const m1s1 = iauHostTour.lessons[0].steps[0];
  m1s1.beats[0].stage.highlightConstellations = ["Pisces"];
  m1s1.beats[1].stage.highlightConstellations = ["Pisces", "Capricornus"];
  const qaIau = runFourLevelGuideQA(iauHostTour);
  assert.equal(
    qaIau.passed,
    true,
    `Real IAU host constellations (sunIauHost/moonIauHost) must pass QA gate: ${JSON.stringify(qaIau.tiers?.[3]?.defects)}`
  );
});

// ============================================================================
// 11. OBSERVATORY-GRADE NASA JPL DE441 & SWISS EPHEMERIS DE431 PER-BODY LOCK
// ============================================================================
test("External Ground Truth: Per-body JPL DE441 / Swiss Ephemeris DE431 lock (1991 Winchester, 1998 Kenji Jupiter cusp, 2026 Maui & Vernal Equinox)", () => {
  // A. Winchester, VA 1991-06-20 08:30 EDT — Verified vs NASA JPL DE441 & SwissEph 2.10.03 DE431
  const winChart = computeBirthChart({
    dateStr: "1991-06-20",
    timeStr: "08:30:00",
    tzOffsetStr: "-04:00",
    latDeg: 39.1857,
    lonDeg: -78.1633,
  });
  const winExpected = {
    Sun: 88.69544,      // 28°41'43.6" Gemini
    Moon: 194.85475,    // 14°51'17.1" Libra
    Mercury: 92.79547,  // 02°47'43.7" Cancer
    Venus: 133.88967,   // 13°53'22.8" Leo
    Mars: 134.81850,    // 14°49'06.6" Leo
    Jupiter: 132.36322, // 12°21'47.6" Leo
    Saturn: 305.92650,  // 05°55'35.4" Aquarius
    Uranus: 282.37878,  // 12°22'43.6" Capricorn
    Neptune: 285.84422, // 15°50'39.2" Capricorn
    Pluto: 227.95408,   // 17°57'14.7" Scorpio
  };
  for (const [name, expDeg] of Object.entries(winExpected)) {
    const pl = winChart.placements.find((p) => p.name === name);
    assert.ok(pl, `Missing placement ${name}`);
    const errArcsec = shortestLonDiffDeg(pl.eclLonDeg, expDeg) * 3600.0;
    const tol = name === "Moon" ? 6.0 : 2.5;
    assert.ok(errArcsec <= tol, `Winchester 1991 ${name} err ${errArcsec.toFixed(2)}" > ${tol}"`);
  }
  assert.ok(shortestLonDiffDeg(winChart.risingSign.eclLonDeg, 122.22911) * 3600 <= 1.0, "Winchester 1991 Ascendant must match SwissEph within 1\"");
  assert.ok(shortestLonDiffDeg(winChart.mcSign.eclLonDeg, 19.02919) * 3600 <= 1.0, "Winchester 1991 Midheaven must match SwissEph within 1\"");

  const winNodes = computeLunarNodes(winChart.timeState.jdTt);
  assert.ok(shortestLonDiffDeg(winNodes.meanNorthLonDeg, 290.10475) * 3600 <= 1.0, "Mean Node (with Δψ) must match SwissEph SE_MEAN_NODE within 1\"");
  assert.ok(shortestLonDiffDeg(winNodes.trueNorthLonDeg, 289.12681) * 3600 <= 30.0, "True Node must match JPL DE441 osculating OM within 30\"");

  // B. Kenji 1998-02-04 12:00 JST — Jupiter is unequivocally 29°55'20" Aquarius (JPL DE441 & SwissEph DE431)
  const kenjiChart = computeBirthChart(SHOWCASE_PERSONAS.kenji);
  const kenjiJup = kenjiChart.placements.find((p) => p.name === "Jupiter");
  assert.equal(typeof kenjiJup.sign === "string" ? kenjiJup.sign : kenjiJup.sign?.name, "Aquarius");
  assert.ok(shortestLonDiffDeg(kenjiJup.eclLonDeg, 329.92236) * 3600 <= 2.0, "Kenji 1998 Jupiter must match DE441 329.92236° within 2\"");

  // C. 2026 Vernal Equinox timestamp within 10s of JPL DE441 (2026-03-20T14:45:59Z)
  const jdMar15 = dateToJdUtc("2026-03-15", "00:00:00", "+00:00");
  const marSeasonal = scanSeasonalIngresses(jdMar15, 10);
  const vernal = marSeasonal.find((s) => /vernal|march/i.test(s.name || s.label || "") || s.targetLonDeg === 0);
  assert.ok(vernal, "Must detect 2026 Vernal Equinox");
  const vernalErrSec = Math.abs(Date.parse(vernal.isoUtc) - Date.parse("2026-03-20T14:45:59Z")) / 1000.0;
  assert.ok(vernalErrSec <= 10.0, `2026 Vernal Equinox error ${vernalErrSec.toFixed(1)}s must be <= 10s (got ${vernal.isoUtc})`);

  // D. Saemundsson atmospheric refraction at horizon matches JPL DE441 (+28.4' at +0.0666° true alt)
  const refSunAlt = applyAtmosphericRefractionDeg(0.0666);
  assert.ok(Math.abs(refSunAlt - 0.5401) <= 0.01, `Horizon refraction ${refSunAlt.toFixed(4)}° must match JPL/Saemundsson ~0.5401°`);
});

// ============================================================================
// 12. ALL-6-MODES LEDA QA GATE + SERVER-SIDE FORGED CHART REJECTION
// ============================================================================
test("guide-qa-gate.cjs & api/heavens-personal-guide.js: all 6 tour modes PASS QA and server rejects forged birth charts (422)", async () => {
  const birthProfile = SHOWCASE_PERSONAS.rowan;
  const natalChart = computeBirthChart(birthProfile);

  const wrapSingleLesson = (lesson, mode) => ({
    mode,
    displayName: "Rowan",
    readingFor: "self",
    chartFacts: lesson.chartFacts,
    lessons: [lesson],
  });
  const modesToVerify = [
    buildFirstSkyInteractiveEpisode({ birthProfile, natalChart, displayName: "Rowan", nowDateStr: "2026-12-18" }),
    compileEpisode("intro_astrology_course", { displayName: "Rowan", readingFor: "self", birthProfile, natalChart, nowDateStr: "2026-12-18" }),
    compileEpisode("houses_vs_constellations", { displayName: "Rowan", readingFor: "self", birthProfile, natalChart, nowDateStr: "2026-12-18" }),
    wrapSingleLesson(buildDailyLedaLesson({ birthProfile, natalChart, nowDateStr: "2026-12-18", displayName: "Rowan" }), "daily_leda"),
    wrapSingleLesson(buildMonthlyLedaLesson({ birthProfile, natalChart, nowDateStr: "2026-12-18", displayName: "Rowan" }), "monthly_leda"),
    wrapSingleLesson(buildNatalIntroLesson({ birthProfile, natalChart, nowDateStr: "2026-12-18", displayName: "Rowan" }), "natal_intro"),
  ];

  for (const tour of modesToVerify) {
    const qa = runFourLevelGuideQA(tour);
    assert.equal(
      qa.passed,
      true,
      `Mode "${tour.mode || tour.id}" must pass runFourLevelGuideQA: ${JSON.stringify((qa.tiers || []).map((t) => ({ tier: t.tier, defects: t.defects })))}`
    );
  }

  // Server-side forged birth chart rejection: 1991-06-20 is Gemini Sun, NOT Pisces Sun
  const { verifyChartFactsAstronomically, createPersonalGuideHandler } = require("../../api/heavens-personal-guide.js");
  const forgedChartFacts = {
    birthDate: "1991-06-20",
    sunSign: "Pisces",
    sunDeg: "15°",
    moonSign: "Aries",
    moonDeg: "10°",
    risingSign: "Capricorn",
    risingDeg: "5°",
    timeUnknown: false,
  };
  const astroCheck = await verifyChartFactsAstronomically(forgedChartFacts);
  assert.equal(astroCheck.valid, false, "verifyChartFactsAstronomically must reject forged 1991-06-20 Pisces Sun");
  assert.ok(astroCheck.errors.some((e) => /Sun|Gemini|Pisces/i.test(e)));

  const guideHandler = createPersonalGuideHandler({
    getStore: () => ({
      authorizeRequest: async () => ({ user: { id: "test-user", email: "test@example.com" }, isOwnerPreview: true }),
      assertCanGenerate() {},
    }),
  });
  let statusCode = 0;
  let rawBody = "";
  const fakeReq = {
    method: "POST",
    headers: { authorization: "Bearer test" },
    body: {
      tour: {
        mode: "first_sky_interactive",
        chartSignature: "leda_1234567890abcdef",
        chartFacts: forgedChartFacts,
        lessons: [],
      },
    },
  };
  const fakeRes = {
    setHeader() {},
    writeHead(c) { statusCode = c; },
    status(c) { statusCode = c; return this; },
    json(obj) { rawBody = JSON.stringify(obj); return this; },
    end(str = "") { if (!statusCode) statusCode = this.statusCode || 200; rawBody = String(str || rawBody); return this; },
  };
  await guideHandler(fakeReq, fakeRes);
  assert.equal(statusCode, 422, `Forged 1991-06-20 Pisces chart must return HTTP 422 (got ${statusCode}: ${rawBody})`);
});

// ============================================================================
// 13. READING <-> BRASS COMPASS <-> MICRO-DIAGRAM 1:1 PARITY LOCK
// ============================================================================
test("UI & Diagram Parity: Live Sun medallion, Natal Midheaven schema, 8/8 Retrograde reversal, Sky Weather Sun-Rx guard, minor badges, Radix orbs, & 89/89 IAU vertices", () => {
  // A. Law 2 computeAscendantAndMc + Sydney LST=270° < 360 + natalAspects longitude schema
  assert.equal(computeAscendantAndMc(null, 40, 23.4), null);
  assert.equal(computeAscendantAndMc("", 40, 23.4), null);
  const sydAngles = computeAscendantAndMc(270, -33.8688, 23.435889);
  assert.ok(sydAngles.ascendantLonDeg >= 0 && sydAngles.ascendantLonDeg < 360, `Sydney LST=270 Asc must be < 360 (got ${sydAngles.ascendantLonDeg})`);

  const winChart = computeBirthChart({
    dateStr: "1991-06-20",
    timeStr: "08:30:00",
    tzOffsetStr: "-04:00",
    latDeg: 39.1857,
    lonDeg: -78.1633,
  });
  const mcAspect = winChart.natalAspects.find((a) => a.bodyB === "Midheaven" || a.bodyA === "Midheaven");
  assert.ok(mcAspect && mcAspect.kind === "natal_aspect" && Number.isFinite(mcAspect.transitLonDeg) && Number.isFinite(mcAspect.natalLonDeg));

  // B. Right Brass Compass Cross-Section renders Live Sun as Live Cyan Circle, NEVER Natal Gold Diamond
  const meas = evaluateCompassMeasurement(
    { label: "Sun", name: "Sun", kind: "planet", isNatal: false, eclLonDeg: 262.30, j2000Vec: [0.1, -0.9, -0.4] },
    { label: "Natal Midheaven", name: "Midheaven", kind: "natal", isNatal: true, eclLonDeg: 19.02, j2000Vec: [0.9, 0.3, 0.1] },
    {}
  );
  const crossSvg = renderCompassCrossSectionSvg(meas, {
    labelA: "Sun",
    labelB: "Natal Midheaven",
  });
  const markerASection = crossSvg.match(/<g class="cds-marker cds-marker--a">[\s\S]*?<\/g>\s*<g class="cds-marker cds-marker--b">/);
  assert.ok(markerASection, "Cross-section SVG must render both Marker A and Marker B");
  assert.match(markerASection[0], /data-role="live"/, "Live Sun (Marker A) must render as Live Cyan Circle (data-role=\"live\"), NEVER Natal Gold Diamond");
  const markerBSection = crossSvg.match(/<g class="cds-marker cds-marker--b">[\s\S]*$/);
  assert.ok(markerBSection, "Cross-section SVG must render Marker B");
  assert.match(markerBSection[0], /data-role="natal"|cds-marker-dot/, "Natal Midheaven (Marker B) must render with natal role");

  // C. Guided Tour Retrograde Orbit genuinely reverses backward for ALL 8 planets (Mercury..Pluto)
  for (const p of ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
    const isInf = p === "Mercury" || p === "Venus";
    const svg45 = renderGuidedMiniDiagram("retrograde_orbit", { planetName: p, isInferiorPlanet: isInf, rxFrac: 0.45 });
    const svg55 = renderGuidedMiniDiagram("retrograde_orbit", { planetName: p, isInferiorPlanet: isInf, rxFrac: 0.55 });
    const m45 = svg45.match(/<!-- Apparent star position beacon -->\s*<circle cx="([\d.]+)"/);
    const m55 = svg55.match(/<!-- Apparent star position beacon -->\s*<circle cx="([\d.]+)"/);
    assert.ok(m45 && m55, `Retrograde beacon cx missing for ${p}`);
    const x45 = Number(m45[1]);
    const x55 = Number(m55[1]);
    assert.ok(x55 < x45, `${p} retrograde mini-diagram must move backward at opposition (x45=${x45}, x55=${x55})`);
  }

  // D. Minor aspects never fall back to Retrograde S-Loop icon
  for (const minor of ["Semi-Sextile", "Semi-Square", "Quintile", "Sesquiquadrate", "Quincunx"]) {
    const badge = svgAspectAngleBadge(minor);
    assert.ok(!/retrograde/i.test(badge), `${minor} badge must NOT render Retrograde S-Loop`);
  }

  // E. Sky Weather Sun △ Jupiter Rx: Sun never gets Rx stamp, Jupiter does
  const skyWheel = svgAspectGeometryWheel({
    transitBody: "Sun",
    transitLonDeg: 262.3,
    natalBody: "Jupiter",
    natalLonDeg: 147.0,
    aspectName: "Trine",
    angleDeg: 120,
    orbDeg: 4.7,
    isRetrograde: false,
    natalIsRetrograde: true,
    isGlobalSky: true,
  });
  assert.ok(!/Sun[^<]*Rx/i.test(skyWheel), "Sun must NEVER display Rx");
  assert.match(skyWheel, /agi-retro-arc--natal|Jupiter[^<]*Rx/i);

  // F. Radix Wheel draws COMPASS_ASPECTS wide orbs (e.g., 7.5° Conjunction)
  const radixSvg = svgAspectGeometryWheel({
    ascLonDeg: 0,
    allNatalPoints: [
      { name: "Sun", lonDeg: 10.0, eclLonDeg: 10.0 },
      { name: "Venus", lonDeg: 17.5, eclLonDeg: 17.5 },
    ],
  });
  assert.match(radixSvg, /Conjunction|agi-radix-chord|agi-natal-aspect|stroke-dasharray/i, "Radix wheel must draw 7.5° Conjunction per COMPASS_ASPECTS SSOT");

  // G. 89/89 IAU Delporte polygon vertices resolve with zero nulls
  const meta = JSON.parse(readFileSync(new URL("../data/sky_meta.json", import.meta.url), "utf8"));
  const catalogs = { meta };
  let nullVertices = 0;
  for (const poly of meta.boundaries) {
    if (!poly?.verts?.length) continue;
    const hit = findIauConstellationForJ2000Vec(poly.verts[0], catalogs);
    if (!hit) nullVertices++;
  }
  assert.equal(nullVertices, 0, "All 89 IAU Delporte boundary vertices must resolve without returning null");
});

// ============================================================================
// 14. UPSTREAM CORE ENGINE CONTRACT LOCKS (TRACK 2 — ALL 12 INVARIANTS)
// ============================================================================
test("Track 2 Core Engine Contract Locks: 10-body Solar System, Nutation Matrix N, Dual-Frame Moon, Instantaneous Speeds, DST, Magnitudes, Dignities & Clause-Scoped Auditor", () => {
  // 1. Native 10-body computeSolarSystem & no duplicate Pluto in computeSkyState / computeBirthChart
  const tsNow = computeTimeState("2026-07-04", "12:00:00", "-04:00", -74.006);
  const sys10 = computeSolarSystem(tsNow, 40.7128);
  assert.equal(sys10.length, 10, "computeSolarSystem() must natively return all 10 canonical bodies");
  assert.ok(sys10.some((b) => b.name === "Pluto"), "computeSolarSystem() must include Pluto natively");
  const sky10 = computeSkyState({
    latDeg: 40.7128,
    lonDeg: -74.006,
    dateStr: "2026-07-04",
    timeStr: "12:00:00",
    ianaTz: "America/New_York",
  });
  assert.equal(sky10.planets.length, 10, "computeSkyState().planets must contain 10 unique bodies (no duplicate Pluto)");
  assert.equal(sky10.timeState.tzOffsetStr, "-04:00", "Dynamic IANA DST must resolve NYC 2026-07-04 to -04:00 EDT");

  // 2. Nutation Matrix N in buildSkyMatrix + N^T in eclipticLonLatToJ2000Vec exact round-trip
  const N = buildNutationMatrix(tsNow.jdUtc);
  // Check N^T * N = I
  const dot00 = N[0] * N[0] + N[1] * N[1] + N[2] * N[2];
  const dot01 = N[0] * N[3] + N[1] * N[4] + N[2] * N[5];
  assert.ok(Math.abs(dot00 - 1.0) < 1e-12 && Math.abs(dot01) < 1e-12, "Nutation matrix N must be orthonormal");
  // Project ecliptic point at Ascendant through skyMatrix: altitude must be ~0.00° (< 0.005°)
  const ascAngles = computeAscendantAndMc(tsNow.lstDeg, 40.7128, tsNow.obliquityDeg);
  const ascJ2000 = eclipticLonLatToJ2000Vec(ascAngles.ascendantLonDeg, 0, tsNow.jdUtc, tsNow.obliquityDeg);
  const ascHz = projectJ2000ToLiveAltAz(ascJ2000, buildSkyMatrix(tsNow.lstDeg, 40.7128, tsNow.jdUtc));
  assert.ok(Math.abs(ascHz.altDeg) < 0.005, `Ascendant via E*N*P * P^T*N^T must sit on horizon (got alt=${ascHz.altDeg}°)`);

  // 3. Dual-frame Moon J2000 vectors (j2000GeoVec matches computeBodyJ2000UnitVec to < 0.001°)
  const moonObj = sys10.find((b) => b.name === "Moon");
  const geoMoonRef = computeBodyJ2000UnitVec("Moon", tsNow.jdTt);
  assert.ok(Array.isArray(moonObj.j2000GeoVec) && Array.isArray(moonObj.j2000TopoVec));
  assert.deepEqual(moonObj.j2000Vec, moonObj.j2000TopoVec);
  const geoErrDeg = angularSepDegFromVecs(moonObj.j2000GeoVec, geoMoonRef);
  assert.ok(geoErrDeg < 1e-4, `moon.j2000GeoVec must match computeBodyJ2000UnitVec("Moon") to < 0.0001° (got ${geoErrDeg}°)`);

  // 4. Real instantaneous daily speeds for Sun (aphelion vs perihelion) & Moon (not hardcoded)
  const tsPeri = computeTimeState("2026-01-03", "12:00:00", "+00:00", 0);
  const tsAph = computeTimeState("2026-07-06", "12:00:00", "+00:00", 0);
  const sunPeri = computeSolarSystem(tsPeri, 0).find((b) => b.name === "Sun");
  const sunAph = computeSolarSystem(tsAph, 0).find((b) => b.name === "Sun");
  assert.ok(sunPeri.dLonDegPerDay > 1.015 && sunPeri.dLonDegPerDay < 1.022, `Perihelion Sun speed ${sunPeri.dLonDegPerDay}°/d`);
  assert.ok(sunAph.dLonDegPerDay > 0.950 && sunAph.dLonDegPerDay < 0.957, `Aphelion Sun speed ${sunAph.dLonDegPerDay}°/d`);
  assert.ok(moonObj.dLonDegPerDay > 11.5 && moonObj.dLonDegPerDay < 15.6);

  // 5. datetimeUtc ':59Z' millisecond truncation fixed for Rowan & Maren
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const marenChart = computeBirthChart(SHOWCASE_PERSONAS.maren);
  assert.equal(rowanChart.timeState.datetimeUtc, "1994-10-14T16:45:00Z", "Rowan datetimeUtc must be 16:45:00Z, never 16:44:59Z");
  assert.equal(marenChart.timeState.datetimeUtc, "1989-11-22T10:10:00Z", "Maren datetimeUtc must be 10:10:00Z, never 10:09:59Z");

  // 6. Dynamic IANA DST resolution + KNOWN_LOCATIONS cleanup
  assert.equal(resolveIanaTzOffsetStr("America/New_York", "2026-07-04", "12:00:00"), "-04:00");
  assert.equal(resolveIanaTzOffsetStr("America/New_York", "2026-01-15", "12:00:00"), "-05:00");
  assert.equal(KNOWN_LOCATIONS.some((l) => l.id === "winchester-va"), false, "Legacy owner-PII winchester-va must be removed from KNOWN_LOCATIONS");
  const nycLoc = KNOWN_LOCATIONS.find((l) => l.id === "nyc");
  const nycJulyChart = computeBirthChart({ ...nycLoc, dateStr: "2026-07-04", timeStr: "12:00:00" });
  assert.equal(nycJulyChart.timeState.tzOffsetStr, "-04:00", "NYC KNOWN_LOCATIONS on 2026-07-04 must auto-resolve EDT (-04:00)");

  // 7. Refined Saturn ring inclination magnitude (edge-on 2025-03-23 dimmer than open rings 2017-10-15)
  const satEdge = computeSolarSystem(computeTimeState("2025-03-23", "12:00:00", "+00:00", 0), 0).find((b) => b.name === "Saturn");
  const satOpen = computeSolarSystem(computeTimeState("2017-10-15", "12:00:00", "+00:00", 0), 0).find((b) => b.name === "Saturn");
  assert.ok(satEdge.mag > satOpen.mag + 0.4, `Edge-on Saturn (${satEdge.mag.toFixed(2)}) must be >0.4 mag fainter than open-ring Saturn (${satOpen.mag.toFixed(2)})`);

  // 8. apparentVisible present on all 10 bodies
  for (const b of sys10) {
    assert.equal(typeof b.apparentVisible, "boolean", `${b.name} must carry boolean apparentVisible`);
    assert.equal(b.apparentVisible, b.refractedAltDeg >= 0.0);
  }

  // 9. isBirthEpoch threshold tightened to 1 minute (birth + 12h is live transit, not birth epoch)
  const birthPlus12hSky = computeSkyState({
    latDeg: SHOWCASE_PERSONAS.rowan.latDeg,
    lonDeg: SHOWCASE_PERSONAS.rowan.lonDeg,
    jdUtc: rowanChart.timeState.jdUtc + 0.5,
    tzOffsetStr: SHOWCASE_PERSONAS.rowan.tzOffsetStr,
  });
  const brief12h = computeDailyNatalBrief(birthPlus12hSky, rowanChart);
  assert.equal(
    brief12h.highlights.some((h) => /^Natal\s+\w+\s+Retrograde/.test(h.headline || "")),
    false,
    "birth + 12h must be evaluated as live transits, NOT birth-epoch natal retrogrades"
  );

  // 10-11. Canonical aspect orbs, Mean Node separation, Lunar Nodes in natalAspects, Cazimi 0.28° gate & dignities
  const orbContract = getCanonicalAspectOrb("Conjunction", { context: "transit", horizon: "24h", transitBody: "Saturn" });
  assert.equal(orbContract.maxOrb, 2.5);
  assert.equal(orbContract.compassMaxOrb, 8.0);
  assert.equal(orbContract.orbTier, "transit_outer_tight");
  assert.equal(extractBodyArchetypeKey({ kind: "node", label: "Mean Node" }), "Mean North Node");
  assert.equal(extractBodyArchetypeKey({ kind: "node", label: "True Node" }), "North Node");
  assert.equal(
    rowanChart.natalAspects.some(
      (a) => (a.bodyA === "North Node" && a.bodyB === "South Node") || (a.bodyA === "South Node" && a.bodyB === "North Node")
    ),
    false,
    "natalAspects must skip trivial North Node <-> South Node 180° opposition"
  );
  assert.equal(evaluateSolarCondition("Mercury", 10.1, 10.0, 0.5)?.state, "Combust", "0.5° ecliptic latitude must fail 0.28° Cazimi solar-disk gate");
  assert.equal(evaluateSolarCondition("Mercury", 10.1, 10.0, 0.15)?.state, "Cazimi", "0.15° ecliptic latitude inside 0.28° solar disk is genuine Cazimi");
  // Jupiter at 22° Leo (142°): Fire triplicity night ruler, not domicile/exalt/bound(Mercury)/face(Mars) -> must NOT be falsely Peregrine when sect is unknown
  const jupLeoUnknown = evaluateClassicalDignity("Jupiter", 142.0, "unknown");
  assert.equal(jupLeoUnknown.isPeregrine, false, "Triplicity ruler with unknown sect must not be falsely downgraded to Peregrine");
  assert.equal(jupLeoUnknown.sectDependentTriplicity, true);
  assert.equal(getPlanetaryFluency("Mercury", "Virgo")?.kind, "Domicile & Exaltation");

  // 12. truth-engine <Sign> <Body> + clause-scoped date exclusion + static data corrections
  const snap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: "2026-12-18T18:00:00Z",
    latDeg: 40.7128,
    lonDeg: -74.006,
    tzOffsetStr: "-05:00",
    majorOnly: true,
  });
  const signFirstAudit = auditTruthClaims(
    [{ kind: "copy", text: "Your Aries Sun meets live Scorpio Mars." }],
    snap
  );
  assert.equal(signFirstAudit.passed, false, "<Sign> <Body> prose mismatch must fail auditTruthClaims");
  assert.ok(signFirstAudit.defects.some((d) => d.code === "COPY_SIGN_MISMATCH" && d.body === "Sun"));
  assert.ok(signFirstAudit.defects.some((d) => d.code === "COPY_SIGN_MISMATCH" && d.body === "Mars"));

  const clauseDateAudit = auditTruthClaims(
    [{ kind: "copy", text: "On January 20, 2027, Mars enters Aquarius. Tonight, live Sun is in Gemini." }],
    snap
  );
  assert.equal(clauseDateAudit.passed, false, "Future date in Sentence 1 must NOT exempt present-tense lie in Sentence 2");
  assert.ok(clauseDateAudit.defects.some((d) => d.code === "COPY_SIGN_MISMATCH" && d.body === "Sun"));

  assert.equal(SYNODIC_ORBITAL_FACTS.Mercury.motionFrame, "heliocentric");
  assert.ok(Math.abs(SYNODIC_ORBITAL_FACTS.Mercury.geocentricMeanDailyMotionDeg - 0.985609) < 1e-4);
  assert.match(CONSTELLATION_LORE.Oph.note, /Nov 29.*Dec 18/);
  assert.match(ICONIC_SKY_LOCATIONS.find((s) => s.id === "uluru-australia").blurb, /~45°/);
  assert.match(SOLSTICES_EQUINOXES[0].summary, /Nearly equal day and night/i);
  const mar20Events = getActiveAndUpcomingAstronomicalEvents("2026-03-20T12:00:00Z");
  const marEq = mar20Events.find((e) => e.id === "vernal-equinox");
  assert.ok(marEq && marEq.status === "peak", "Bisected 2026 March Equinox must peak on 2026-03-20 UTC");
});
