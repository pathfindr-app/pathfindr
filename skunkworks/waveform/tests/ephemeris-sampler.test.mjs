import test from "node:test";
import assert from "node:assert/strict";
import {
  DAYS_PER_JULIAN_YEAR,
  toFiniteNumberOrNull,
  getSignName,
  isValidSavedProfile,
  getNatalTargets,
  sampleScopeTracks,
  scanNatalReturns,
  scanRetrogradeStations,
  scanActiveAspectsAtJd,
  buildBlenderExportPayload,
  computeCoustoFrequencies,
  getPtolemaicAspectRatio,
  computeBirthChart,
  lonToTropicalSignParts,
  ZODIAC_SIGNS,
} from "../ephemeris-sampler.js";

const VALID_SIGN_NAMES = new Set(ZODIAC_SIGNS.map((s) => s.name));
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
  const uraReturns = returns.filter((r) => r.body === "Uranus" && r.exact);
  const uraDates = uraReturns.map((r) => `${r.dateIso}${r.isRetrograde ? ":Rx" : ""}`);
  const nnAll = returns.filter((r) => r.body === "North Node");
  const nnDates = nnAll.map((r) => r.dateIso);

  assert.deepEqual(satExact, [
    "2023-05-14",
    "2023-07-22:Rx",
    "2024-01-30",
    "2053-03-05",
    "2082-04-16",
    "2082-08-25:Rx",
    "2083-01-11",
  ]);
  // Real 2053-11-10 retrograde station graze within orb (1.60 deg), flagged exact: false, graze: true, passIndex: null.
  assert.equal(satGraze.length, 1);
  assert.equal(satGraze[0].dateIso, "2053-11-10");
  assert.equal(satGraze[0].isRetrograde, true);
  assert.equal(satGraze[0].graze, true);
  assert.equal(satGraze[0].passIndex, null);
  assert.ok(satGraze[0].orbDeg > 1.4 && satGraze[0].orbDeg < 1.8);
  assert.deepEqual(uraDates, [
    "2077-03-11",
    "2077-06-14:Rx",
    "2077-12-27",
  ]);
  // Exact Uranus triple return MUST be numbered P1, P2, P3 (never bumped by grazes).
  assert.deepEqual(uraReturns.map((r) => r.passIndex), [1, 2, 3]);
  // True North Node must contain ZERO wobble grazes — exact 4 nodal returns only.
  assert.equal(nnAll.every((r) => r.exact === true), true);
  assert.deepEqual(nnDates, [
    "2013-07-08",
    "2032-01-28",
    "2050-08-19",
    "2069-03-09",
  ]);

  // Every single return MUST carry a valid non-empty zodiac sign name.
  for (const r of returns) {
    assert.ok(VALID_SIGN_NAMES.has(r.signName), `Invalid return signName for ${r.body} ${r.dateIso}: "${r.signName}"`);
  }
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
  for (const s of stations) {
    assert.ok(VALID_SIGN_NAMES.has(s.signName), `Invalid station signName: "${s.signName}"`);
  }
});

test("getSignName, South Node, and scanActiveAspectsAtJd always populate valid zodiac sign names", () => {
  assert.equal(getSignName(lonToTropicalSignParts(225.48)), "Scorpio");
  const rowan = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const natalTargets = getNatalTargets(rowan, "true");
  const southNode = natalTargets.find((t) => t.name === "South Node");
  assert.ok(southNode && VALID_SIGN_NAMES.has(southNode.sign), `Invalid South Node sign: "${southNode?.sign}"`);
  for (const t of natalTargets) {
    assert.ok(VALID_SIGN_NAMES.has(t.sign), `Invalid natal target sign for ${t.name}: "${t.sign}"`);
  }

  const jd = rowan.timeState.jdUtc + 29.45 * DAYS_PER_JULIAN_YEAR;
  const aspects = scanActiveAspectsAtJd(null, rowan, jd, "transit_natal", {
    bodies: ["Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "North Node"],
    nodeMode: "true",
    exactEval: true,
  });
  assert.ok(aspects.length > 0);
  for (const a of aspects) {
    assert.ok(VALID_SIGN_NAMES.has(a.signA), `Invalid signA for ${a.bodyA}: "${a.signA}"`);
    assert.ok(VALID_SIGN_NAMES.has(a.signB), `Invalid signB for ${a.bodyB}: "${a.signB}"`);
  }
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

test("isValidSavedProfile rejects malformed dates, impossible calendars, bad times, and out-of-range coords", () => {
  assert.equal(isValidSavedProfile(null), false);
  assert.equal(isValidSavedProfile({}), false);
  assert.equal(isValidSavedProfile({ dateStr: "", latDeg: 40, lonDeg: -74 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "bad", latDeg: 40, lonDeg: -74 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "1994-99-99", latDeg: 40, lonDeg: -74 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "2023-02-29", latDeg: 40, lonDeg: -74 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "1994-10-14", latDeg: 999, lonDeg: -74 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "1994-10-14", latDeg: 40, lonDeg: -220 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "1994-10-14", latDeg: null, lonDeg: -74 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "1994-10-14", timeStr: "25:00:00", latDeg: 40, lonDeg: -74 }), false);
  assert.equal(isValidSavedProfile({ dateStr: "2024-02-29", timeStr: "12:30:00", latDeg: 40.7, lonDeg: -74.0 }), true);
  assert.equal(isValidSavedProfile({ dateStr: "1994-10-14", timeUnknown: true, latDeg: 47.6, lonDeg: -122.3 }), true);
});

function assertNoBadValues(val, path = "root") {
  assert.notEqual(val, undefined, `Found undefined at ${path}`);
  if (typeof val === "number") {
    assert.ok(Number.isFinite(val), `Non-finite number at ${path}: ${val}`);
    return;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      assertNoBadValues(val[i], `${path}[${i}]`);
    }
    return;
  }
  if (val && typeof val === "object") {
    for (const [k, v] of Object.entries(val)) {
      assertNoBadValues(v, `${path}.${k}`);
    }
  }
}

test("buildBlenderExportPayload emits deterministic pathfindr_waveform_blender_v1 schema with zero NaN/undefined", () => {
  const rowanProf = SHOWCASE_PERSONAS.rowan;
  const rowan = computeBirthChart(rowanProf);
  const start = rowan.timeState.jdUtc;
  const end = start + 90 * DAYS_PER_JULIAN_YEAR;
  const focusJd = start + 29.45 * DAYS_PER_JULIAN_YEAR;
  const sampled = sampleScopeTracks({
    scope: "decade",
    jdStart: start,
    jdEnd: end,
    bodies: ["Saturn", "Uranus", "North Node"],
    nodeMode: "true",
  });
  const returns = scanNatalReturns(rowan, start, end, ["Saturn", "Uranus", "North Node"], "true");
  const aspects = scanActiveAspectsAtJd(null, rowan, focusJd, "transit_natal", {
    bodies: ["Saturn", "Uranus", "North Node"],
    nodeMode: "true",
    exactEval: true,
  });

  const payload = buildBlenderExportPayload({
    profile: rowanProf,
    natalChart: rowan,
    scope: "decade",
    nodeMode: "true",
    sampledTracks: sampled,
    returns,
    stations: [],
    focusJdUtc: focusJd,
    activeAspects: aspects,
    aspectMode: "transit_natal",
  });

  assert.equal(payload.schema, "pathfindr_waveform_blender_v1");
  assert.deepEqual(payload.cylinder, { radius: 2.0, length: 12.0 });
  assert.equal(payload.timeUnknown, false);
  assert.ok(payload.angles.asc && payload.angles.mc && payload.angles.houses.length === 12);
  assertNoBadValues(payload);

  // JSON round-trip stays clean and lossless.
  const roundTrip = JSON.parse(JSON.stringify(payload));
  assert.equal(roundTrip.schema, "pathfindr_waveform_blender_v1");
  assertNoBadValues(roundTrip);

  // Every track point lies strictly on R_0 = 2.0 cylinder (zero noise distortion).
  const satTrack = roundTrip.tracks.find((t) => t.name === "Saturn");
  assert.ok(satTrack && satTrack.isOuter === true && satTrack.points.length > 500);
  for (const pt of satTrack.points) {
    assert.equal(pt.length, 7);
    const r = Math.hypot(pt[4], pt[5]);
    assert.ok(Math.abs(r - 2.0) < 1e-4, `Saturn track drifted from R=2.0 cylinder: ${r}`);
  }

  // Exact Rowan Saturn return dates preserved in export.
  const satExactDates = roundTrip.returns
    .filter((r) => r.body === "Saturn" && r.exact)
    .map((r) => `${r.dateIso}${r.isRetrograde ? ":Rx" : ""}`);
  assert.deepEqual(satExactDates, [
    "2023-05-14",
    "2023-07-22:Rx",
    "2024-01-30",
    "2053-03-05",
    "2082-04-16",
    "2082-08-25:Rx",
    "2083-01-11",
  ]);

  // Aspects at focus carry exact required contract fields.
  assert.ok(roundTrip.activeAspectsAtFocus.length > 0);
  for (const a of roundTrip.activeAspectsAtFocus) {
    assert.ok(a.pA && a.pB && a.aspectName && typeof a.orbDeg === "number");
    assert.ok(typeof a.colorHex === "string" && a.colorHex.startsWith("#"));
    assert.equal(typeof a.isExact, "boolean");
  }

  // Also works when caller passes raw `.tracks` map directly.
  const payloadFromMap = buildBlenderExportPayload({
    profile: rowanProf,
    natalChart: rowan,
    scope: "decade",
    sampledTracks: sampled.tracks,
    returns,
    focusJdUtc: focusJd,
  });
  assert.equal(payloadFromMap.tracks.length, 3);
  assertNoBadValues(payloadFromMap);

  // Kenji (Noon chart, timeUnknown: true) strictly exports null angles & [] houses.
  const kenjiProf = SHOWCASE_PERSONAS.kenji;
  const kenji = computeBirthChart(kenjiProf);
  const kenjiSampled = sampleScopeTracks({
    scope: "decade",
    jdStart: kenji.timeState.jdUtc,
    jdEnd: kenji.timeState.jdUtc + 10 * DAYS_PER_JULIAN_YEAR,
    bodies: ["Saturn"],
    nodeMode: "true",
  });
  const kenjiPayload = buildBlenderExportPayload({
    profile: kenjiProf,
    natalChart: kenji,
    scope: "decade",
    sampledTracks: kenjiSampled,
    focusJdUtc: kenji.timeState.jdUtc,
  });
  assert.equal(kenjiPayload.timeUnknown, true);
  assert.deepEqual(kenjiPayload.angles, {
    asc: null,
    dsc: null,
    mc: null,
    ic: null,
    houses: [],
  });
  for (const p of kenjiPayload.natalPlacements) {
    assert.equal(p.house, null, `Noon chart placement ${p.name} must have null house`);
  }
  assertNoBadValues(kenjiPayload);
});
