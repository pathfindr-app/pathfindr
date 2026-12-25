import test from "node:test";
import assert from "node:assert/strict";
import {
  DAYS_PER_JULIAN_YEAR,
  toFiniteNumberOrNull,
  sampleScopeTracks,
  scanNatalReturns,
  scanRetrogradeStations,
  scanActiveAspectsAtJd,
  computeCoustoFrequencies,
  getPtolemaicAspectRatio,
  computeBirthChart,
} from "../ephemeris-sampler.js";
import { SHOWCASE_PERSONAS } from "../../../heavens/src/ephemeris/astrology.js";
import { signedWrap180 } from "../geometry-math.js";

test("Law 2: toFiniteNumberOrNull rejects null, empty string, false, array, NaN, Infinity and keeps valid 0", () => {
  assert.equal(toFiniteNumberOrNull(null), null);
  assert.equal(toFiniteNumberOrNull(undefined), null);
  assert.equal(toFiniteNumberOrNull(""), null);
  assert.equal(toFiniteNumberOrNull("   "), null);
  assert.equal(toFiniteNumberOrNull(false), null);
  assert.equal(toFiniteNumberOrNull(true), null);
  assert.equal(toFiniteNumberOrNull([]), null);
  assert.equal(toFiniteNumberOrNull({}), null);
  assert.equal(toFiniteNumberOrNull(Number.NaN), null);
  assert.equal(toFiniteNumberOrNull(Number.POSITIVE_INFINITY), null);
  assert.equal(toFiniteNumberOrNull(0), 0);
  assert.equal(toFiniteNumberOrNull("0"), 0);
  assert.equal(toFiniteNumberOrNull(-0), 0);
});

test("Rowan verified 90y Saturn, Uranus, and True North Node returns match SSOT dates", () => {
  const rowan = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const start = rowan.timeState.jdUtc;
  const end = start + 90 * DAYS_PER_JULIAN_YEAR;

  const returns = scanNatalReturns(rowan, start, end, ["Saturn", "Uranus", "North Node"], "true");
  const satExact = returns
    .filter((r) => r.body === "Saturn" && r.exact)
    .map((r) => `${r.dateIso}${r.isRetrograde ? ":Rx" : ""}`);
  const satGraze = returns.filter((r) => r.body === "Saturn" && !r.exact);
  const uraDates = returns
    .filter((r) => r.body === "Uranus" && r.exact)
    .map((r) => `${r.dateIso}${r.isRetrograde ? ":Rx" : ""}`);
  const nnDates = returns
    .filter((r) => r.body === "North Node" && r.exact)
    .map((r) => r.dateIso);

  assert.deepEqual(satExact, [
    "2023-05-14",
    "2023-07-22:Rx",
    "2024-01-30",
    "2053-03-05",
    "2082-04-16",
    "2082-08-25:Rx",
    "2083-01-11",
  ]);
  // Real 2053-11-10 retrograde station graze within orb (1.60 deg), flagged exact: false.
  assert.equal(satGraze.length, 1);
  assert.equal(satGraze[0].dateIso, "2053-11-10");
  assert.equal(satGraze[0].isRetrograde, true);
  assert.ok(satGraze[0].orbDeg > 1.4 && satGraze[0].orbDeg < 1.8);
  assert.deepEqual(uraDates, [
    "2077-03-11",
    "2077-06-14:Rx",
    "2077-12-27",
  ]);
  assert.deepEqual(nnDates, [
    "2013-07-08",
    "2032-01-28",
    "2050-08-19",
    "2069-03-09",
  ]);
});

test("Zero false aspects from sin(theta) = sin(180 - theta) pairs (10 deg vs 170 deg is NOT conjunction)", () => {
  const rowan = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  // 10 deg and 170 deg share identical sin(phi) yet sit 160 deg apart.
  assert.ok(Math.abs(Math.sin((10 * Math.PI) / 180) - Math.sin((170 * Math.PI) / 180)) < 1e-12);

  const synthetic = new Map([
    ["Sun", 10.0],
    ["Mars", 170.0],
  ]);
  const aspects = scanActiveAspectsAtJd(
    synthetic,
    rowan,
    rowan.timeState.jdUtc,
    "transit_transit",
    { bodies: ["Sun", "Mars"], includeMinor: false }
  );
  assert.equal(aspects.length, 0, "160 deg separation must produce zero major aspects");
});

test("Trivial opposite axes (NN|SN, ASC|DSC, IC|MC) are skipped in transit_natal scan", () => {
  const rowan = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const nnLon = rowan.northNodeSign.eclLonDeg;
  const synthetic = new Map([["North Node", nnLon]]);
  const aspects = scanActiveAspectsAtJd(
    synthetic,
    rowan,
    rowan.timeState.jdUtc,
    "transit_natal",
    { bodies: ["North Node"], nodeMode: "true" }
  );
  assert.ok(!aspects.some((a) => a.bodyA === "North Node" && a.bodyB === "South Node"));
});

test("1y scope detects real Mercury retrograde inversions (dLon/dt < 0) and station flips", () => {
  const start = 2460310.5; // 2024-01-01 UTC
  const end = start + 365.25;
  const sampled = sampleScopeTracks({
    scope: "year",
    jdStart: start,
    jdEnd: end,
    bodies: ["Mercury"],
    nodeMode: "true",
  });
  const merc = sampled.tracks.Mercury;
  assert.ok(merc.jdUtc instanceof Float64Array);
  assert.ok(merc.lonDeg instanceof Float64Array);
  assert.ok(merc.isRx instanceof Uint8Array);

  let rxCount = 0;
  let negSlopeCount = 0;
  for (let i = 1; i < merc.count; i++) {
    if (merc.isRx[i] === 1) rxCount += 1;
    if (signedWrap180(merc.lonDeg[i] - merc.lonDeg[i - 1]) < 0) negSlopeCount += 1;
  }
  assert.ok(rxCount >= 40, `Expected >= 40 Mercury Rx days in 2024, got ${rxCount}`);
  assert.ok(negSlopeCount >= 40, `Expected >= 40 negative slope steps for Mercury in 2024, got ${negSlopeCount}`);

  const stations = scanRetrogradeStations(start, end, ["Mercury"]);
  assert.ok(stations.length >= 4, `Expected >= 4 Mercury stations in 2024, got ${stations.length}`);
  assert.ok(stations.some((s) => s.direction === "retrograde"));
  assert.ok(stations.some((s) => s.direction === "direct"));
});

test("Cousto orbital frequencies stay in [130.8, 261.7) Hz and Ptolemaic ratios are exact", () => {
  const table = computeCoustoFrequencies();
  for (const body of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "North Node"]) {
    const entry = table[body];
    assert.ok(entry && Number.isFinite(entry.freqHz), `Missing Cousto entry for ${body}`);
    assert.ok(entry.freqHz >= 130.8 && entry.freqHz < 261.7, `${body} freq ${entry.freqHz} out of octave`);
  }
  // Sun / Earth tropical-sidereal tone lands near ~136.10 Hz.
  assert.ok(Math.abs(table.Sun.freqHz - 136.10) < 0.25);

  assert.equal(getPtolemaicAspectRatio("Conjunction"), 1);
  assert.equal(getPtolemaicAspectRatio("Opposition"), 2);
  assert.equal(getPtolemaicAspectRatio("Trine"), 1.5);
  assert.ok(Math.abs(getPtolemaicAspectRatio("Square") - 4 / 3) < 1e-12);
  assert.ok(Math.abs(getPtolemaicAspectRatio("Sextile") - 1.2) < 1e-12);
});
