import test from "node:test";
import assert from "node:assert/strict";
import {
  CONSENSUS_BODIES,
  CONSENSUS_SIGNS,
  CONSENSUS_ASPECTS,
  getPlanetaryFluency,
  computeAspectDirectionality,
  buildSkyFormulaBreakdown,
} from "../src/data/astro-consensus-matrix.js";

test("10-Team Consensus Matrix covers all 16 bodies/angles/nodes, 12 signs, 5 major aspects, and fluency", () => {
  assert.equal(Object.keys(CONSENSUS_BODIES).length, 16);
  assert.equal(Object.keys(CONSENSUS_SIGNS).length, 12);
  assert.equal(Object.keys(CONSENSUS_ASPECTS).length, 5);
  assert.equal(getPlanetaryFluency("Sun", "Leo")?.kind, "Domicile");
  assert.equal(getPlanetaryFluency("Sun", "Aries")?.kind, "Exaltation");
  assert.equal(getPlanetaryFluency("Sun", "Aquarius")?.kind, "Detriment");
  assert.equal(getPlanetaryFluency("Sun", "Libra")?.kind, "Fall");
});

test("computeAspectDirectionality obeys Law 2 null guard and classifies Applying, Exact, Separating, Waxing & Waning", () => {
  assert.equal(computeAspectDirectionality({ lonA: null, lonB: 10, exactAngleDeg: 90 }), null);
  assert.equal(computeAspectDirectionality({ lonA: "", lonB: 10, exactAngleDeg: 90 }), null);

  // Applying Waxing Square: A at 87°, B at 0° -> delta 87° (orb 3°); 1h later A at 87.5° -> delta 87.5° (orb 2.5° < 3°)
  const applying = computeAspectDirectionality({
    lonA: 87.0,
    lonB: 0.0,
    nextLonA: 87.5,
    nextLonB: 0.0,
    exactAngleDeg: 90,
  });
  assert.equal(applying.motionState, "Applying");
  assert.equal(applying.cyclePhase, "Waxing");

  // Separating Waning Square: A at 272°, B at 0° -> delta 88° (orb 2°); 1h later A at 273° -> delta 87° (orb 3° > 2°)
  const separating = computeAspectDirectionality({
    lonA: 272.0,
    lonB: 0.0,
    nextLonA: 273.0,
    nextLonB: 0.0,
    exactAngleDeg: 90,
  });
  assert.equal(separating.motionState, "Separating");
  assert.equal(separating.cyclePhase, "Waning");

  // Exact Peak (< 0.5° orb)
  const exact = computeAspectDirectionality({
    lonA: 120.2,
    lonB: 0.0,
    nextLonA: 120.3,
    nextLonB: 0.0,
    exactAngleDeg: 120,
    bodyAName: "Sun",
    bodyBName: "Jupiter",
  });
  assert.equal(exact.motionState, "Exact Peak");

  // Natal-to-Natal fixed geometry never misreports Stationary
  const natalPair = computeAspectDirectionality({
    lonA: 90.0,
    lonB: 0.0,
    nextLonA: 90.0,
    nextLonB: 0.0,
    exactAngleDeg: 90,
    bothNatal: true,
  });
  assert.equal(natalPair.motionState, "Natal Fixed");

  // Slower A (Saturn at 0°) vs faster B (Moon at 90°): Moon - Saturn = +90° -> Waxing (never inverted!)
  const slowFast = computeAspectDirectionality({
    lonA: 0.0,
    lonB: 90.0,
    nextLonA: 0.0,
    nextLonB: 90.5,
    exactAngleDeg: 90,
    bodyAName: "Saturn",
    bodyBName: "Moon",
  });
  assert.equal(slowFast.cyclePhase, "Waxing");
});

test("buildSkyFormulaBreakdown enforces Gate-0 Astronomy vs Astrology separation (Law 3)", () => {
  const astroSky = buildSkyFormulaBreakdown({
    domain: "astronomy",
    bodyAName: "Cetus",
    bodyBName: "Cepheus",
    greatCircleDeg: 78.4,
  });
  assert.equal(astroSky.domain, "astronomy");
  assert.match(astroSky.synthesis, /78\.4°/);
  assert.doesNotMatch(astroSky.synthesis, /Square|Trine|Conjunction/);

  const dir = computeAspectDirectionality({
    lonA: 88.0,
    lonB: 0.0,
    nextLonA: 88.4,
    nextLonB: 0.0,
    exactAngleDeg: 90,
  });
  const formula = buildSkyFormulaBreakdown({
    domain: "astrology",
    bodyAName: "Mars",
    signAName: "Gemini",
    bodyBName: "Sun",
    signBName: "Aries",
    isNatalB: true,
    aspectName: "Square",
    aspectAngleDeg: 90,
    orbDeg: 2.0,
    directionality: dir,
  });
  assert.equal(formula.domain, "astrology");
  assert.equal(formula.steps.length, 5);
  assert.match(formula.synthesis, /Mars/);
  assert.match(formula.synthesis, /building toward exactness/);
});

test("buildSkyFormulaBreakdown resolves all 5 COMPASS_ASPECTS minor aspects case-insensitively without Open Angle fallback", () => {
  const minorCases = [
    ["Quincunx", 150],
    ["Semi-Sextile", 30],
    ["Semi-Square", 45],
    ["Quintile", 72],
    ["Sesquiquadrate", 135],
    ["semi-sextile", 30],
    ["semi-square", 45],
  ];
  for (const [name, angle] of minorCases) {
    const out = buildSkyFormulaBreakdown({
      domain: "astrology",
      bodyAName: "Moon",
      signAName: "Cancer",
      bodyBName: "Venus",
      signBName: "Gemini",
      aspectName: name,
      aspectAngleDeg: angle,
      orbDeg: 0.8,
    });
    const angleStep = out.steps.find((s) => s.num === "3 · ANGLE");
    assert.ok(angleStep, `missing 3 · ANGLE for ${name}`);
    assert.notEqual(angleStep.label, "Open Angle", `${name} must not fall back to Open Angle`);
    assert.match(angleStep.label, new RegExp(`${angle}°`), `${name} should report ${angle}°`);
  }
});
