/**
 * Guided Instrument Engine Contract & Anti-Reward-Hacking Invariant Suite
 * =======================================================================
 * Mechanically enforces every non-negotiable invariant in
 * `heavens/qa/GUIDED_ENGINE_CONTRACT.md` so no future edit can silently
 * cut off the Pathfindr circle, drop the live Brass Compass, break
 * retrograde/precession motion, omit off-horizon planet rim beacons, or
 * drop Four Elements / Magic Square synchronization.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SHOWCASE_PERSONAS, computeBirthChart } from "../src/ephemeris/astrology.js";
import { buildPersonalizedChartAndAppTour } from "../src/ui/personal-guide-compiler.js";
import { renderExteriorInstrumentCollar } from "../src/ui/guided-instrument-collar.js";
import {
  buildMagicSquareCells,
  renderInstrumentClockHtml,
  renderNatalMagicSquareHtml,
  resolvePlanetHex,
} from "../src/ui/magic-square.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

const elenaProfile = SHOWCASE_PERSONAS.elena;
const elenaChart = computeBirthChart(elenaProfile);
const kenjiProfile = SHOWCASE_PERSONAS.kenji;
const kenjiChart = computeBirthChart(kenjiProfile);

test("Invariant 7: 'For Me (self)' vs 'Someone Else (other)' pronoun personalization", () => {
  const selfTour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    readingFor: "self",
    birthProfile: elenaProfile,
    natalChart: elenaChart,
    nowDateStr: "2026-12-18",
  });
  const otherTour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    readingFor: "other",
    birthProfile: elenaProfile,
    natalChart: elenaChart,
    nowDateStr: "2026-12-18",
  });

  const selfAllText = selfTour.lessons.flatMap((l) => l.steps.map((s) => s.narrationScript)).join(" ");
  const otherAllText = otherTour.lessons.flatMap((l) => l.steps.map((s) => s.narrationScript)).join(" ");

  assert.equal(/Elena[’']s/i.test(selfAllText), false, "For Me mode must NOT repeat 'Elena's' robotically");
  assert.ok(/\byour birth\b/i.test(selfAllText), "For Me mode must address the user directly ('your birth...')");
  assert.ok(/Elena[’']s/i.test(otherAllText), "Someone Else mode must preserve Elena's name");
});

test("Invariant 1 & 2: Ch III Aspects monotonic progression, zoom=1.0 unclipped, & live Brass Compass on sky jumps", () => {
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    readingFor: "other",
    birthProfile: elenaProfile,
    natalChart: elenaChart,
    nowDateStr: "2026-12-18",
  });
  const ch3 = tour.lessons[2];
  assert.equal(ch3.steps.length, 5, "Ch III must have all 5 major aspect steps");

  const expectedFrom = [0, 0, 60, 90, 120];
  const expectedTo = [0, 60, 90, 120, 180];

  ch3.steps.forEach((step, idx) => {
    const b0 = step.beats[0];
    const b1 = step.beats[1];
    assert.equal(b0.portal?.kind, "aspect_hinge", `m3_${idx + 1} Beat 0 must open aspect_hinge`);
    assert.equal(b0.portal?.fromAngleDeg, expectedFrom[idx], `m3_${idx + 1} must sweep monotonically from ${expectedFrom[idx]}°`);
    assert.equal(b0.portal?.angleDeg, expectedTo[idx], `m3_${idx + 1} target angle must be ${expectedTo[idx]}°`);

    assert.equal(b1.camera?.zoom, 1.0, `m3_${idx + 1} Beat 1 must keep zoom=1.0 so instrument circle is never cut off`);
    assert.equal(b1.collar?.mode, "aspect_vernier", `m3_${idx + 1} Beat 1 must keep exterior aspect_vernier live`);
    assert.equal(b1.stage?.drawLiveCompass, true, `m3_${idx + 1} Beat 1 must draw live Brass Drafting Compass on star map`);
    assert.equal(b1.stage?.veilMode, "zodiac_belt", `m3_${idx + 1} Beat 1 must hide non-zodiac clutter`);
    assert.ok(b1.clockSpec?.dateLabel, `m3_${idx + 1} Beat 1 must supply live transit clockSpec`);
  });
});

test("Invariant 4: Ch IV Retrograde & Station Direct emit real retrograde layerMode, zoom=1.0, & zodiac_belt veil", () => {
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    readingFor: "other",
    birthProfile: elenaProfile,
    natalChart: elenaChart,
    nowDateStr: "2026-12-18",
  });
  const ch4 = tour.lessons[3];
  const m4s1b1 = ch4.steps[0].beats[1];
  const m4s2b0 = ch4.steps[1].beats[0];
  const m4s2b1 = ch4.steps[1].beats[1];

  for (const [label, beat] of [["m4_1_b1", m4s1b1], ["m4_2_b0", m4s2b0], ["m4_2_b1", m4s2b1]]) {
    assert.equal(beat.camera?.zoom, 1.0, `${label} must lock zoom=1.0 (unclipped circle)`);
    assert.equal(beat.stage?.mode, "retrograde", `${label} must run mode="retrograde"`);
    assert.equal(beat.sceneDirective?.layerMode, "retrograde", `${label} sceneDirective.layerMode must be "retrograde"`);
    assert.equal(beat.stage?.veilMode, "zodiac_belt", `${label} must restrict constellations to zodiac_belt`);
    assert.equal(beat.stage?.dimBackground, true, `${label} must NOT light up all 88 random constellations`);
    assert.ok(beat.clockSpec?.mode === "retrograde", `${label} must carry retrograde clockSpec`);
  }
  assert.equal(m4s2b0.stage?.clampPhase, "station_dir", "Station Direct beat 0 must clamp to station_dir");
  assert.equal(m4s2b1.stage?.clampPhase, "station_dir", "Station Direct beat 1 must clamp to station_dir");
});

test("Invariant 5: Ch V Precession locks zoom=1.0, equinox anchor, rim highlight, epoch clock, & zodiac-only veil", () => {
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    readingFor: "other",
    birthProfile: elenaProfile,
    natalChart: elenaChart,
    nowDateStr: "2026-12-18",
  });
  const ch5 = tour.lessons[4];
  for (const step of ch5.steps) {
    for (const beat of step.beats) {
      assert.equal(beat.camera?.zoom, 1.0, `${step.clipId} must keep full instrument unclipped (zoom=1.0)`);
      assert.equal(beat.stage?.veilMode, "zodiac_belt", `${step.clipId} must show zodiac constellations only`);
      assert.equal(beat.stage?.dimBackground, true, `${step.clipId} must keep background clutter dimmed`);
      assert.equal(beat.stage?.showVernalEquinoxAnchor, true, `${step.clipId} must anchor 0° Aries equinox`);
      assert.equal(beat.stage?.showRimHighlight, true, `${step.clipId} must light instrument rim`);
      assert.ok(beat.clockSpec?.mode === "precession", `${step.clipId} must feed the Epoch Clock`);
    }
  }
  assert.equal(ch5.steps[1].beats[0].clockSpec?.startYear, -150);
  assert.equal(ch5.steps[1].beats[0].clockSpec?.endYear, 2026);
});

test("Invariant 6: Ch VI Four Elements attaches real elementPlacements & Natal Magic Square syncs cleanly (with Kenji Noon-Chart honesty)", () => {
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    readingFor: "other",
    birthProfile: elenaProfile,
    natalChart: elenaChart,
    nowDateStr: "2026-12-18",
  });
  const ch6 = tour.lessons[5];
  for (const step of ch6.steps) {
    for (const beat of step.beats) {
      assert.equal(beat.stage?.mode, "elements");
      assert.equal(beat.stage?.veilMode, "zodiac_belt");
      assert.equal(beat.stage?.dimBackground, true);
      assert.ok(Array.isArray(beat.stage?.elementPlacements), `${step.clipId} must supply elementPlacements`);
      for (const ep of beat.stage.elementPlacements) {
        assert.ok(Number.isFinite(ep.lonDeg), `elementPlacement ${ep.name} must have finite lonDeg`);
      }
    }
  }

  // Magic Square syncs active Element & spoken bodies on Elena
  const msqHtml = renderNatalMagicSquareHtml(elenaChart, {
    activeElement: "Water",
    activeBodies: ["Venus", "Mars"],
    readingFor: "self",
    ownerName: "Elena",
  });
  assert.ok(msqHtml.includes("YOUR NATAL SQUARE"), "For Me mode header must read YOUR NATAL SQUARE");
  assert.ok(msqHtml.includes('data-msq-element="Water"'), "Magic Square must tag Water cells");
  assert.ok(msqHtml.includes("msq-cell is-lit is-primary"), "Spoken planets must illuminate as primary cells");

  // Kenji Noon-Chart honesty: Rising cell must NEVER fabricate a Rising sign
  const kenjiCells = buildMagicSquareCells(kenjiChart, { timeUnknown: true });
  const risingCell = kenjiCells.find((c) => c.body === "Rising");
  assert.equal(risingCell?.sign, "Noon", "Noon Chart Rising cell must honestly show 'Noon'");
  assert.equal(risingCell?.unavailable, true);

  // Chronometer Clock renders cleanly
  const clkHtml = renderInstrumentClockHtml({
    mode: "precession",
    dateLabel: "150 BCE → 2026 CE",
    subLabel: "Drift 15.2°",
    progressFrac: 0.5,
  });
  assert.ok(clkHtml.includes("150 BCE"), "Clock must render live epoch label");
});

test("Invariant 2 & 3: Boxless pinned callouts (zero opaque RPG rect) + Planet-colored Emissive Off-Horizon Rim Beacons", () => {
  const jupHex = resolvePlanetHex("Jupiter", false);
  const svg = renderExteriorInstrumentCollar({
    mode: "aspect_vernier",
    angleDeg: 180,
    aspectName: "Opposition",
    startAngleDeg: 35,
    endAngleDeg: 215,
    pinnedCallouts: [
      { x: 300, y: 210, title: "LIVE JUPITER · VIRGO", sub: "OCT 22, 2027", accent: "cyan" },
    ],
    offHorizonBeacons: [
      { bodyName: "Jupiter", sign: "Virgo", clockDeg: 215, colorHex: jupHex, glyph: "♃" },
    ],
  });
  assert.ok(svg.includes('fill="none" fill-opacity="0"'), "Pinned callouts must be boxless (zero opaque RPG rectangle)");
  assert.ok(svg.includes("guided-offhorizon-beacons"), "Collar must render off-horizon emissive rim beacon group");
  assert.ok(svg.includes(jupHex), "Off-horizon beacon must use Jupiter's canonical planet color");
  assert.ok(svg.includes("♃"), "Off-horizon beacon must display Jupiter's canonical planet symbol");
  assert.ok(svg.includes("BELOW HORIZON"), "Off-horizon beacon must include below-horizon rim track cue");
});

test("Static Guardrails: app.js director invariants & Law 2 compliance on magic-square.js", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const msqSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/magic-square.js"), "utf8");

  assert.ok(appSrc.includes('if (layerMode === "retrograde")'), "app.js must handle layerMode === 'retrograde' inside directive consumer");
  assert.ok(appSrc.includes("collectAutoOffHorizonBeacons"), "app.js must automatically collect off-horizon rim beacons");
  assert.ok(appSrc.includes("drawLiveCompass:"), "app.js must forward drawLiveCompass to sky-demo-layer");
  assert.ok(appSrc.includes("syncGuidedInstrumentWings"), "app.js must sync right-wing Chronometer Clock & Magic Square");
  assert.equal(/Number\.isFinite\s*\(\s*Number\s*\(/.test(msqSrc), false, "magic-square.js must obey Law 2 (no Number.isFinite(Number(...)))");
});
