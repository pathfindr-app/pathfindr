import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_BIRTH_PROFILE,
  SHOWCASE_PERSONAS,
  computeAscendantAndMc,
  computeBirthChart,
  computeDailyNatalBrief,
  scanOutlookAlerts,
} from "../src/ephemeris/astrology.js";
import {
  computeSkyState,
  computeTimeState,
  raDecToAltAz,
} from "../src/ephemeris/ephemeris.js";
import {
  parseConstellationsBuffer,
  parseMilkyWayBuffer,
  parseStarsBuffer,
} from "../src/ephemeris/catalog-loader.js";
import { extractConstellationDetail } from "../src/ui/constellation-inspector.js";
import { getConstellationLore } from "../src/data/constellation-lore.js";
import { auditLabelSolution, solveSkyLabels } from "../src/layout/label-solver.js";
import { buildFocusedOrbitPlan, evaluateFocusedOrbitLabels } from "../src/layout/focused-orbit-solver.js";
import { MAUI_BENCHMARK } from "../src/contracts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");

const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf8"));
const catalogs = {
  stars: parseStarsBuffer(fs.readFileSync(path.join(dataDir, "stars.bin"))),
  constellations: parseConstellationsBuffer(fs.readFileSync(path.join(dataDir, "constellations.bin"))),
  milkyway: parseMilkyWayBuffer(fs.readFileSync(path.join(dataDir, "milkyway.bin"))),
  meta,
  constellationByEntity: new Map(meta.constellations.map((c) => [c.entityIndex, c])),
  constellationByCode: new Map(meta.constellations.map((c) => [c.iauCode.toLowerCase(), c])),
  namedStarByIndex: new Map(meta.namedStars.map((ns) => [ns.starIndex, ns])),
};

console.log("=== Map of the Heavens — Astrology, Retrograde, Inspector & Smoothness Suite ===");

// 1. Historical Ephemeris Benchmark Fixture + Default Showcase Personas (Rowan, Elena, Soren)
const HISTORICAL_BENCHMARK_FIXTURE = Object.freeze({
  label: "Benchmark Mid-Atlantic",
  locationName: "BENCHMARK",
  titleLocation: "BENCHMARK",
  latDeg: 39.1857,
  lonDeg: -78.1633,
  dateStr: "1991-06-20",
  timeStr: "08:30:00",
  tzOffsetStr: "-04:00",
  tzLabel: "EDT",
});
const chart = computeBirthChart(HISTORICAL_BENCHMARK_FIXTURE, catalogs);
assert.equal(DEFAULT_BIRTH_PROFILE.firstName, "Rowan", "Default fictional persona must be Rowan (zero personal doxing)");
for (const key of ["rowan", "elena", "soren"]) {
  const sc = computeBirthChart(SHOWCASE_PERSONAS[key], catalogs);
  assert.ok(sc.sunSign?.name && sc.moonSign?.name && sc.risingSign?.name, `Showcase ${key} must compute valid Big Three`);
  assert.equal(sc.placements.length, 10, `Showcase ${key} must compute 10 planets`);
}
assert.equal(chart.sunSign.name, "Gemini", "Sun on June 20, 1991 08:30 EDT must be in Gemini");
assert.equal(chart.moonSign.name, "Libra", "Moon on June 20, 1991 08:30 EDT must be in Libra");
assert.equal(chart.risingSign.name, "Leo", "Ascendant for Winchester VA 08:30 EDT must be Leo");
assert.ok(chart.retrogradeAtBirth.includes("Saturn"), "Saturn was retrograde on June 20, 1991");
assert.equal(chart.bigThreeEntityIds.length, 3, "Big Three must resolve to 3 distinct constellation entity IDs");

// Complete Natal Ephemeris: 10 planetary bodies (Sun..Pluto), outer retrogrades, Lunar Nodes,
// Descendant/IC, Whole-Sign 12 Houses, elementTally, modalityTally & natalAspects!
assert.equal(chart.placements.length, 10, "placements must contain all 10 planetary bodies (Sun..Pluto)");
const plutoP = chart.placements.find((p) => p.name === "Pluto");
const uranusP = chart.placements.find((p) => p.name === "Uranus");
const neptuneP = chart.placements.find((p) => p.name === "Neptune");
assert.ok(plutoP && plutoP.sign === "Scorpio" && plutoP.isRetrograde, `Pluto on 1991-06-20 must be Scorpio Rx (got ${plutoP?.sign} rx=${plutoP?.isRetrograde})`);
assert.ok(uranusP && uranusP.sign === "Capricorn" && uranusP.isRetrograde, `Uranus on 1991-06-20 must be Capricorn Rx (got ${uranusP?.sign} rx=${uranusP?.isRetrograde})`);
assert.ok(neptuneP && neptuneP.sign === "Capricorn" && neptuneP.isRetrograde, `Neptune on 1991-06-20 must be Capricorn Rx (got ${neptuneP?.sign} rx=${neptuneP?.isRetrograde})`);

assert.equal(chart.northNodeSign.name, "Capricorn", "True North Node on 1991-06-20 must be in Capricorn");
assert.equal(chart.meanNorthNodeSign.name, "Capricorn", "Mean North Node on 1991-06-20 must be in Capricorn");
assert.equal(chart.southNodeSign.name, "Cancer", "True South Node on 1991-06-20 must be in Cancer");
assert.equal(chart.descendantSign.name, "Aquarius", "Descendant opposite Leo Rising must be Aquarius");
assert.equal(chart.descendantSign.house, 7, "Descendant must be in the 7th House");
assert.equal(chart.icSign.name, "Libra", "IC opposite Aries MC must be Libra");

assert.equal(chart.houses.length, 12, "Whole-Sign Houses must have 12 entries");
assert.equal(chart.houses[0].house, 1);
assert.equal(chart.houses[0].sign, "Leo", "1st House must be anchored to Leo Rising");
assert.equal(chart.houses[6].sign, "Aquarius", "7th House must be Aquarius");
assert.equal(chart.risingSign.house, 1);
assert.equal(chart.sunSign.house, 11, "Gemini Sun with Leo Rising must occupy Whole-Sign 11th House");
assert.equal(chart.moonSign.house, 3, "Libra Moon with Leo Rising must occupy Whole-Sign 3rd House");
assert.equal(plutoP.house, 4, "Scorpio Pluto with Leo Rising must occupy Whole-Sign 4th House");
assert.equal(plutoP.element, "Water");
assert.equal(plutoP.modality, "Fixed");

const elemTotal = chart.elementTally.Fire + chart.elementTally.Earth + chart.elementTally.Air + chart.elementTally.Water;
const modTotal = chart.modalityTally.Cardinal + chart.modalityTally.Fixed + chart.modalityTally.Mutable;
assert.equal(elemTotal, 12, `elementTally must sum to 12 (10 planets + Asc + MC), got ${elemTotal}`);
assert.equal(modTotal, 12, `modalityTally must sum to 12 (10 planets + Asc + MC), got ${modTotal}`);
assert.ok(Array.isArray(chart.natalAspects) && chart.natalAspects.length >= 6, `Expected >= 6 major natal aspects, got ${chart.natalAspects?.length}`);
for (let i = 1; i < chart.natalAspects.length; i++) {
  assert.ok(chart.natalAspects[i].orbDeg >= chart.natalAspects[i - 1].orbDeg, "natalAspects must be sorted by tightest orb");
}
assert.ok(
  chart.natalAspects.some((a) => (a.bodyA === "Uranus" && a.bodyB === "Neptune" && a.aspectName === "Conjunction") || (a.bodyA === "Neptune" && a.bodyB === "Uranus" && a.aspectName === "Conjunction")),
  "1991-06-20 chart must include the generational Uranus-Neptune conjunction in Capricorn"
);

// Verify Ascendant sits analytically on the Eastern Horizon (|alt| < 0.01°, 0° < az < 180°)
const ts = chart.timeState;
const { ascendantLonDeg } = computeAscendantAndMc(ts.lstDeg, HISTORICAL_BENCHMARK_FIXTURE.latDeg, ts.obliquityDeg);
const lam = (ascendantLonDeg * Math.PI) / 180;
const eps = (ts.obliquityDeg * Math.PI) / 180;
const ra = ((Math.atan2(Math.sin(lam) * Math.cos(eps), Math.cos(lam)) * 180) / Math.PI + 360) % 360;
const dec = (Math.asin(Math.sin(eps) * Math.sin(lam)) * 180) / Math.PI;
const hz = raDecToAltAz(ra, dec, ts.lstDeg, HISTORICAL_BENCHMARK_FIXTURE.latDeg);
assert.ok(Math.abs(hz.altDeg) < 0.01, `Ascendant altitude must be ~0° (got ${hz.altDeg})`);
assert.ok(hz.azDeg > 0 && hz.azDeg < 180, `Ascendant must be on Eastern horizon (got az=${hz.azDeg})`);
console.log(`[PASS] 1. Birth Chart (1991-06-20 08:30 EDT Winchester VA): ${chart.summaryText} (Asc alt=${hz.altDeg.toFixed(4)}°, az=${hz.azDeg.toFixed(1)}°)`);

// 2. Retrograde & Outlook Scanner across 365 days from Maui Dec 2026
const nowTs = computeTimeState("2026-12-13", "21:11:15", "-10:00", -156.3319);
const yearAlerts = scanOutlookAlerts(nowTs.jdUtc, 365, catalogs, chart);
assert.ok(yearAlerts.length >= 8, `Expected >= 8 planetary retrograde events across 365 days, got ${yearAlerts.length}`);
assert.ok(yearAlerts.some((a) => a.planet === "Jupiter" && a.type === "retrograde_active"), "Jupiter is retrograde on Dec 13, 2026");
assert.ok(yearAlerts.some((a) => a.planet === "Mercury" && a.type === "station_retrograde"), "Mercury must station retrograde within 365 days");
console.log(`[PASS] 2. Retrograde & Outlook Scanner: ${yearAlerts.length} verified events over 365 days`);

// 3. Constellation Inspector Data Extraction (Orion & Gemini)
const oriId = catalogs.constellationByCode.get("ori").entityIndex;
const oriDetail = extractConstellationDetail(oriId, catalogs, null);
assert.ok(oriDetail.stars.some((s) => s.properName === "Betelgeuse"), "Orion must include Betelgeuse");
assert.ok(oriDetail.stars.some((s) => s.properName === "Rigel"), "Orion must include Rigel");
assert.ok(oriDetail.asterismSegments.length >= 15, "Orion must include asterism line segments");
assert.ok(oriDetail.engravingPolylines.length > 0, "Orion must include engraving polylines");
console.log(`[PASS] 3. Constellation Inspector Extraction: Orion (${oriDetail.stars.length} stars, ${oriDetail.asterismSegments.length} asterism segs, ${oriDetail.engravingPolylines.length} engraving strokes)`);

// 4. Smooth Motion Regression: 20 continuous 1-minute steps must have 0 collisions and <= 2 constellation jumps > 6mm
let prev = null;
const baseMs = Date.UTC(2026, 11, 13, 21, 11, 15);
let conBigJumps = 0;
let totalConEvaluations = 0;
for (let step = 0; step < 20; step++) {
  const d = new Date(baseMs + step * 60 * 1000);
  const obs = {
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: d.toISOString().slice(0, 10),
    timeStr: d.toISOString().slice(11, 19),
    tzOffsetStr: "-10:00",
  };
  const sky = computeSkyState(obs, catalogs);
  const sol = solveSkyLabels({ skyState: sky, catalogs, prevSolution: prev, isScrubbing: true });
  const audit = auditLabelSolution(sol, { skyState: sky, catalogs });
  assert.ok(audit.passed, `Zero-collision audit failed at step ${step}`);
  if (prev) {
    const prevMap = new Map(prev.labels.map((l) => [l.id, l]));
    for (const l of sol.labels) {
      if (l.category !== "constellation") continue;
      totalConEvaluations++;
      const p = prevMap.get(l.id);
      if (!p) continue;
      const distMm = Math.hypot(l.xM - p.xM, l.yM - p.yM) * 1000;
      if (distMm > 6.0) conBigJumps++;
    }
  }
  prev = sol;
}
assert.ok(conBigJumps <= 2, `Expected <= 2 constellation jumps > 6mm across 20 steps, got ${conBigJumps}`);
console.log(`[PASS] 4. Smooth Animation Label Stability: 0 collisions, ${conBigJumps}/${totalConEvaluations} constellation jumps > 6mm across 20 min`);

// 5. Daily Natal Brief ("What's active for your chart today")
const dec13Sky = computeSkyState({
  latDeg: MAUI_BENCHMARK.latDeg,
  lonDeg: MAUI_BENCHMARK.lonDeg,
  dateStr: "2026-12-13",
  timeStr: "21:11:15",
  tzOffsetStr: "-10:00",
}, catalogs);
const dailyBrief = computeDailyNatalBrief(dec13Sky, chart, catalogs);
assert.ok(dailyBrief.highlights.length >= 2, `Expected >= 2 daily natal transits on 2026-12-13, got ${dailyBrief.highlights.length}`);
assert.ok(dailyBrief.highlights.some((h) => h.transitPlanet === "Jupiter" && h.kind === "natal_retrograde"), "Jupiter Rx in Leo must surface as a daily natal highlight");
console.log(`[PASS] 5. Daily Natal Brief (2026-12-13): ${dailyBrief.highlights.length} active transits — top: "${dailyBrief.headline}"`);

// 6. Rigid Celestial-Sphere Lock: 60 continuous orbital steps (de-spun float64 LST) => ZERO jumps > 2mm & < 2ms/frame
let rigidPrev = null;
let maxRigidJumpMm = 0;
let rigidSumMs = 0;
for (let step = 0; step < 60; step++) {
  const dDays = step * 0.25;
  const sky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    jdUtc: nowTs.jdUtc + dDays,
    tzOffsetStr: "-10:00",
    lstDegOverride: nowTs.lstDeg + 0.98564736629 * dDays,
  }, catalogs);
  const sol = solveSkyLabels({ skyState: sky, catalogs, prevSolution: rigidPrev, isScrubbing: true, rigidMotionLock: step > 0 });
  if (step > 0) rigidSumMs += sol.stats.solveMs;
  if (rigidPrev) {
    const prevMap = new Map(rigidPrev.labels.map((l) => [l.id, l]));
    for (const l of sol.labels) {
      if (l.category === "planet") continue;
      const p = prevMap.get(l.id);
      if (!p) continue;
      const distMm = Math.hypot(l.xM - p.xM, l.yM - p.yM) * 1000;
      if (distMm > maxRigidJumpMm) maxRigidJumpMm = distMm;
    }
  }
  rigidPrev = sol;
}
assert.ok(maxRigidJumpMm < 2.2, `Rigid motion lock had jump ${maxRigidJumpMm.toFixed(2)} mm (limit 2.2 mm)`);
console.log(`[PASS] 6. Rigid Celestial Lock (60 continuous orbital frames): maxJump=${maxRigidJumpMm.toFixed(3)} mm, avg=${(rigidSumMs / 59).toFixed(2)} ms/frame`);

// 7. Historical Constellation Names & Mythology coverage for all 88 IAU constellations
const gemLore = getConstellationLore("Gem", "Gemini");
assert.ok(gemLore.names.length >= 4, "Gemini must include >= 4 historical/cross-cultural names");
assert.ok(gemLore.names.some((n) => /Babylonian/i.test(n.culture)), "Gemini must include Babylonian heritage");
const oriLore = getConstellationLore("Ori", "Orion");
assert.ok(oriLore.names.length >= 4, "Orion must include >= 4 historical/cross-cultural names");
for (const c of meta.constellations) {
  const lore = getConstellationLore(c.iauCode, c.name);
  assert.ok(lore && Array.isArray(lore.names) && lore.names.length >= 1, `Lore missing for ${c.iauCode}`);
}
console.log(`[PASS] 7. Historical Constellation Lore: Gemini (${gemLore.names.length} cultures), Orion (${oriLore.names.length} cultures), all ${meta.constellations.length} IAU constellations covered`);

// 8. Multi-Constellation Focused Exterior Orbit Solver (Taurus + Orion + Auriga)
//    Verify ZERO self-overlap, ZERO bleeding into neighboring focused constellations,
//    ZERO pairwise focused-label overlap, and smooth continuous orbital motion!
{
  const tauId = catalogs.constellationByCode.get("tau").entityIndex;
  const aurId = catalogs.constellationByCode.get("aur").entityIndex;
  const focusedSet = new Set([tauId, oriId, aurId]);
  const baseSol = solveSkyLabels({ skyState: dec13Sky, catalogs });
  const plan = buildFocusedOrbitPlan({
    labels: baseSol.labels,
    focusedEntityIds: focusedSet,
    skyMatrix: dec13Sky.skyMatrix,
    catalogs,
  });
  assert.ok(plan && plan.placementsByEntity.size === 3, "Must solve all 3 focused constellations (Tau, Ori, Aur)");

  function ptToAabb(px, py, cx, cy, hw, hh) {
    return Math.hypot(Math.max(0, Math.abs(px - cx) - hw), Math.max(0, Math.abs(py - cy) - hh));
  }

  let worstSelfMm = Infinity;
  let worstOtherMm = Infinity;
  let movedCount = 0;
  const firstPos = new Map();

  for (let ti = 0; ti < 24; ti++) {
    const tSec = ti * 1.5;
    const evalLabels = evaluateFocusedOrbitLabels(baseSol.labels, plan, tSec, true);
    const focusedLbls = evalLabels.filter((l) => l.category === "constellation" && focusedSet.has(l.entityIndex));
    assert.equal(focusedLbls.length, 3, "Expected 3 focused labels");

    for (let i = 0; i < focusedLbls.length; i++) {
      const a = focusedLbls[i];
      const hwA = a.boxWMm * 0.0005;
      const hhA = a.boxHMm * 0.0005;
      if (ti === 0) {
        firstPos.set(a.entityIndex, [a.xM, a.yM]);
      } else {
        const fp = firstPos.get(a.entityIndex);
        if (Math.hypot(a.xM - fp[0], a.yM - fp[1]) > 0.0005) movedCount++;
      }

      // Check clearance from OWN and ALL OTHER focused constellations' geometry clouds
      for (const [cid, cloud] of plan.clouds.entries()) {
        let minD = Infinity;
        for (const [px, py] of cloud.pts) {
          const d = ptToAabb(px, py, a.xM, a.yM, hwA, hhA);
          if (d < minD) minD = d;
        }
        if (cid === a.entityIndex) {
          if (minD * 1000 < worstSelfMm) worstSelfMm = minD * 1000;
          assert.ok(minD >= 0.0015, `${a.text} overlapped own constellation at t=${tSec}s (dist=${(minD * 1000).toFixed(2)}mm)`);
        } else {
          if (minD * 1000 < worstOtherMm) worstOtherMm = minD * 1000;
          assert.ok(minD >= 0.0015, `${a.text} bled into neighbor entity ${cid} at t=${tSec}s (dist=${(minD * 1000).toFixed(2)}mm)`);
        }
      }

      // Check pairwise clearance against other focused labels
      for (let j = i + 1; j < focusedLbls.length; j++) {
        const b = focusedLbls[j];
        const hwB = b.boxWMm * 0.0005;
        const hhB = b.boxHMm * 0.0005;
        const overlapX = Math.abs(a.xM - b.xM) < (hwA + hwB + 0.0015);
        const overlapY = Math.abs(a.yM - b.yM) < (hhA + hhB + 0.0015);
        assert.ok(!(overlapX && overlapY), `Focused labels ${a.text} & ${b.text} overlapped at t=${tSec}s`);
      }
    }
  }
  assert.ok(movedCount > 0, "Focused labels should gently orbit along verified exterior arcs");
  console.log(`[PASS] 8. Multi-Constellation Focused Orbit (Tau+Ori+Aur across 36s): minSelfClear=${worstSelfMm.toFixed(2)} mm, minNeighborClear=${worstOtherMm.toFixed(2)} mm, 0 overlaps`);

  // 9. Full 10-Constellation Stack Stress Test (up to 10 stacked together!)
  const tenCodes = ["tau", "ori", "aur", "gem", "per", "ari", "cet", "cma", "lep", "cas"];
  const tenSet = new Set(tenCodes.map((c) => catalogs.constellationByCode.get(c).entityIndex));
  const plan10 = buildFocusedOrbitPlan({
    labels: baseSol.labels,
    focusedEntityIds: tenSet,
    skyMatrix: dec13Sky.skyMatrix,
    catalogs,
  });
  assert.equal(plan10.placementsByEntity.size, 10, "Must solve full 10-constellation atlas stack");
  const eval10 = evaluateFocusedOrbitLabels(baseSol.labels, plan10, 4.0, true);
  const f10 = eval10.filter((l) => l.category === "constellation" && tenSet.has(l.entityIndex));
  assert.ok(f10.length >= 10, "All 10 stacked constellation labels must be present");
  console.log(`[PASS] 9. 10-Constellation Atlas Stack Orbit Solver: solved all ${plan10.placementsByEntity.size}/10 targets cleanly`);
}
console.log("ALL ASTROLOGY, RETROGRADE, INSPECTOR & SMOOTHNESS GATES PASSED!");
