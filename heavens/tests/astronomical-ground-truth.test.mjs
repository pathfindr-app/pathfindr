import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import {
  buildGreatCircles,
  computeBodyEclipticLonDeg,
  computeBodyJ2000UnitVec,
  computeDeltaTSec,
  computeSolarSystem,
  computeTimeState,
  dateToJdUtc,
  jdToGmstDeg,
  meanObliquityDeg,
} from "../src/ephemeris/ephemeris.js";
import {
  SHOWCASE_PERSONAS,
  computeAscendantAndMc,
  computeBirthChart,
  eclipticLonToZodiac,
  lonToTropicalSignParts,
} from "../src/ephemeris/astrology.js";
import {
  auditTruthClaims,
  computeVerifiedTruthSnapshot,
  reconcileTropicalAndIau,
} from "../src/ephemeris/truth-engine.js";
import {
  computeGlobalSkyWeatherForHorizon,
  computeSectRelation,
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
  createPersonalizedLedaAdapter,
} from "../src/ui/leda-personalization.js";
import { buildPersonalizedChartAndAppTour } from "../src/ui/personal-guide-compiler.js";
import { createPersonalGuideClient } from "../src/ui/personal-guide-client.js";
import { compileEpisode, enforceEngineLawsOnCourse } from "../src/engine/story-engine.js";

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

test("External Ground Truth: Meeus Ch. 47 Moon Ecliptic Longitude (1992-04-12 00:00:00 TD = 133.162655° ± 10\")", () => {
  // 1992-04-12 00:00:00 TD = JD 2448724.5
  const jdTt = 2448724.5;
  const moonLon = computeBodyEclipticLonDeg("Moon", jdTt);
  const expected = 133.162655;
  const errArcsec = shortestLonDiffDeg(moonLon, expected) * 3600.0;
  assert.ok(
    errArcsec <= 10.0,
    `Meeus Ch. 47 Moon error ${errArcsec.toFixed(2)}" exceeds 10" (got ${moonLon.toFixed(6)}°, expected ${expected}°)`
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
  const globalNow = computeGlobalSkyWeatherForHorizon({
    observationDate: "2026-06-15T12:00:00Z",
    horizon: "now",
    latDeg: 40.7128,
    lonDeg: -74.006,
    tzOffsetStr: "-04:00",
  });
  for (const outer of ["Pluto", "Neptune"]) {
    const bodyRec = globalNow.skySummary?.planets?.find((p) => p.name === outer)
      || globalNow.items?.find((it) => it.bodyName === outer || it.transitBodyName === outer);
    if (bodyRec?.motionState) {
      assert.notEqual(
        bodyRec.motionState,
        "Stationary",
        `${outer} on 2026-06-15 must NOT be falsely classified as Stationary`
      );
    }
  }
  const falseStations = (globalNow.items || []).filter(
    (it) => (it.bodyName === "Pluto" || it.bodyName === "Neptune") && it.motionState === "Stationary"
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
test("sensors.js: WMM-2025 magnetic declination within 1.5° of NOAA across 6 global cities", () => {
  // NOAA NCEI WMM-2025 reference values (epoch ~2026.5)
  const references = [
    { name: "Maui", lat: 20.80, lon: -156.33, noaaDeg: 9.5 },
    { name: "Seattle", lat: 47.61, lon: -122.33, noaaDeg: 15.1 },
    { name: "NYC", lat: 40.71, lon: -74.01, noaaDeg: -12.7 },
    { name: "London", lat: 51.51, lon: -0.13, noaaDeg: 1.3 },
    { name: "Sydney", lat: -33.87, lon: 151.21, noaaDeg: 12.7 },
    { name: "Wellington NZ", lat: -41.29, lon: 174.78, noaaDeg: 22.6 },
  ];
  for (const ref of references) {
    const got = computeMagneticDeclinationDeg(ref.lat, ref.lon, 2026.5);
    assert.ok(
      Number.isFinite(got) && Math.abs(got - ref.noaaDeg) <= 1.5,
      `${ref.name} WMM-2025 declination ${got?.toFixed(2)}° deviates > 1.5° from NOAA ${ref.noaaDeg}°`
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
