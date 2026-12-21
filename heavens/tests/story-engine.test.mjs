/**
 * Map of the Heavens — NASA-Grade Modular Story Engine & End-to-End Verifier Suite
 * ================================================================================
 * Mechanically tests EVERY chapter, EVERY step, and EVERY beat across 3 diverse
 * charts (Elena, Rowan, Kenji) + BOTH modular episode templates (`intro_astrology_course`
 * and `cusp_explainer`) + BOTH pronoun perspectives (`"other"` and `"self"`), plus
 * Law 2 static guardrails and Magic Square / Tarot Plate / Cusp Detector invariants.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { SHOWCASE_PERSONAS, computeBirthChart } from "../src/ephemeris/astrology.js";
import { computePersonalReadingForHorizon } from "../src/ephemeris/readings-engine.js";
import {
  collectElementPlacements,
  detectChartCusps,
} from "../src/engine/celestial-rules.js";
import {
  compileEpisode,
  listEpisodeTemplates,
  registerEpisodeTemplate,
} from "../src/engine/story-engine.js";
import { verifyCompiledStoryEndToEnd } from "../src/engine/story-verifier.js";
import { renderEsotericTarotPlateHtml } from "../src/engine/esoteric-tarot-diagrams.js";
import { buildMagicSquareCells, renderNatalMagicSquareHtml } from "../src/ui/magic-square.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const { runTier1SchemaAndLeakAudit } = require("../server/guide-qa-gate.cjs");

test("StoryEngine Registry: supports modular episode templates (intro_astrology_course + cusp_explainer + custom registration)", () => {
  const templates = listEpisodeTemplates();
  assert.ok(templates.includes("intro_astrology_course"));
  assert.ok(templates.includes("cusp_explainer"));

  registerEpisodeTemplate("_test_smoke_micro", ({ displayName }) => ({
    mode: "_test_smoke_micro",
    displayName,
    lessons: [],
    lessonCount: 0,
    stepCount: 0,
  }));
  const smoke = compileEpisode("_test_smoke_micro", { displayName: "TestUser" });
  assert.equal(smoke.mode, "_test_smoke_micro");
  assert.equal(smoke.displayName, "TestUser");
});

test("Astronomical Cusp Detector: accurately detects real cusps on Elena (Mars 0° Pisces), Rowan (MC 29° Leo), & Kenji (Jupiter 29°55' Aquarius -> Pisces cusp, Neptune 0° Aquarius)", () => {
  const elenaChart = computeBirthChart(SHOWCASE_PERSONAS.elena);
  const elenaCusps = detectChartCusps(elenaChart, { thresholdDeg: 1.5 });
  assert.ok(elenaCusps.some((c) => c.body === "Mars" && c.sign === "Pisces" && c.neighborSign === "Aquarius"));

  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const rowanCusps = detectChartCusps(rowanChart, { thresholdDeg: 1.5 });
  assert.ok(rowanCusps.some((c) => c.body === "MC" && c.sign === "Leo" && c.neighborSign === "Virgo"));

  // Verified vs NASA JPL DE441 & Swiss Ephemeris DE431: on 1998-02-04 03:00 UTC (12:00 JST),
  // Jupiter is at 29°55'20" Aquarius (0°05' before its 10:51:45 UTC ingress into Pisces).
  const kenjiChart = computeBirthChart(SHOWCASE_PERSONAS.kenji);
  const kenjiCusps = detectChartCusps(kenjiChart, { thresholdDeg: 1.5, timeUnknown: true });
  assert.ok(kenjiCusps.some((c) => c.body === "Jupiter" && c.sign === "Aquarius" && c.neighborSign === "Pisces"));
  assert.ok(kenjiCusps.some((c) => c.body === "Neptune" && c.sign === "Aquarius"));
  assert.equal(kenjiCusps.some((c) => c.isAngle), false, "Noon Chart must NEVER report fabricated Rising/MC cusps");
});

test("End-to-End Story Verifier: ALL 7 Chapters / ALL Beats PASS across 3 Parallel Charts (Elena, Rowan, Kenji) × 2 Templates × 2 Pronoun Modes", () => {
  for (const key of ["elena", "rowan", "kenji"]) {
    const profile = SHOWCASE_PERSONAS[key];
    for (const templateId of ["intro_astrology_course", "cusp_explainer"]) {
      for (const readingFor of ["other", "self"]) {
        const report = verifyCompiledStoryEndToEnd({
          templateId,
          displayName: profile.firstName,
          readingFor,
          birthProfile: profile,
          nowDateStr: "2026-12-18",
        });
        assert.equal(
          report.passed,
          true,
          `${key}/${templateId}/${readingFor} failed with ${report.violationCount} violations: ${JSON.stringify(report.violations)}`
        );
        if (templateId === "intro_astrology_course") {
          assert.equal(report.totalChapters, 7, `${key} intro course must have all 7 chapters`);
          assert.ok(report.totalBeats >= 50, `${key} intro course must verify all beats (got ${report.totalBeats})`);
        } else {
          assert.equal(report.totalChapters, 1);
          assert.ok(report.totalBeats >= 2);
        }
      }
    }
  }
});

test("Natal Magic Square Honesty: MC fills 12th cell cleanly on timed charts (Elena WAT 4 = 4 real cells) and stays 'Noon' on Kenji", () => {
  const elenaChart = computeBirthChart(SHOWCASE_PERSONAS.elena);
  const elenaWater = collectElementPlacements(elenaChart, "Water", { timeUnknown: false });
  assert.equal(elenaWater.length, 4, "Elena Water tally (4) must match all 4 real Water placements (Venus, Mars, Pluto, MC)");

  const elenaCells = buildMagicSquareCells(elenaChart, { timeUnknown: false });
  const mcCell = elenaCells.find((c) => c.body === "MC");
  assert.equal(mcCell?.sign, "Cancer");
  assert.equal(mcCell?.unavailable, undefined);

  const msqWaterHtml = renderNatalMagicSquareHtml(elenaChart, {
    activeElement: "Water",
    activeBodies: elenaWater.map((x) => x.name),
    readingFor: "other",
    ownerName: "Elena",
  });
  const litMatches = msqWaterHtml.match(/class="msq-cell is-lit/g) || [];
  assert.equal(litMatches.length, 4, "Elena Magic Square during Water beat must light up all 4 Water cells");

  const kenjiChart = computeBirthChart(SHOWCASE_PERSONAS.kenji);
  const kenjiCells = buildMagicSquareCells(kenjiChart, { timeUnknown: true });
  assert.equal(kenjiCells.find((c) => c.body === "Rising")?.sign, "Noon");
  assert.equal(kenjiCells.find((c) => c.body === "MC")?.sign, "Noon");
});

test("Esoteric Tarot Diagrams: render valid SVG engravings for all 8 Arcana kinds in Dark & Light Paper palettes", () => {
  const kinds = [
    "aspect_arcana",
    "retrograde_arcana",
    "precession_arcana",
    "elements_arcana",
    "cusp_arcana",
    "houses_arcana",
    "rim_beacon_arcana",
    "dual_sky_arcana",
  ];
  for (const kind of kinds) {
    for (const isLightPaper of [false, true]) {
      const html = renderEsotericTarotPlateHtml({ kind, data: {} }, { progressFrac: 0.5, isLightPaper });
      assert.ok(html.includes("<svg"), `${kind} (light=${isLightPaper}) must output SVG`);
      assert.ok(html.includes("ARCANA"), `${kind} must render Tarot Arcana inscription`);
    }
  }
});

test("Static Law 2 Guardrail: all files in heavens/src/engine/ contain zero unguarded Number.isFinite(Number(...))", () => {
  const engineDir = path.join(HEAVENS_ROOT, "src/engine");
  const files = fs.readdirSync(engineDir).filter((f) => f.endsWith(".js"));
  assert.ok(files.length >= 5, "Engine directory must contain all 5 core modules");
  for (const f of files) {
    const src = fs.readFileSync(path.join(engineDir, f), "utf8");
    assert.equal(
      /Number\.isFinite\s*\(\s*Number\s*\(/.test(src),
      false,
      `${f} violated Law 2 with Number.isFinite(Number(...))`
    );
  }
});

test("P0-2: daily_leda, monthly_leda & natal_intro pass verifyCompiledStoryEndToEnd() (12 laws) + Zero-DB-PII Tier 1 QA across all 5 SHOWCASE_PERSONAS and match readings-engine.js headline transit", () => {
  const templates = listEpisodeTemplates();
  for (const reqTpl of ["daily_leda", "monthly_leda", "natal_intro"]) {
    assert.ok(templates.includes(reqTpl), `StoryEngine must register "${reqTpl}"`);
  }

  const personaEntries = Object.entries(SHOWCASE_PERSONAS);
  assert.equal(personaEntries.length, 5, "Must audit all 5 SHOWCASE_PERSONAS");

  for (const [key, profile] of personaEntries) {
    const natalChart = computeBirthChart(profile);
    const reading24h = computePersonalReadingForHorizon({
      birthProfile: profile,
      natalChart,
      observationDate: "2026-12-20",
      latDeg: profile.latDeg,
      lonDeg: profile.lonDeg,
      tzOffsetStr: profile.tzOffsetStr,
      horizon: "24h",
    });
    const expectedHeadlineTransit =
      reading24h.items.find((it) => it?.isTransit) ||
      reading24h.sections?.transitPeaks?.[0] ||
      null;

    for (const templateId of ["daily_leda", "monthly_leda", "natal_intro"]) {
      for (const readingFor of ["other", "self"]) {
        const report = verifyCompiledStoryEndToEnd({
          templateId,
          displayName: profile.firstName,
          readingFor,
          birthProfile: profile,
          natalChart,
          nowDateStr: "2026-12-20",
        });
        assert.equal(
          report.passed,
          true,
          `${key}/${templateId}/${readingFor} failed StoryVerifier with ${report.violationCount} violations: ${JSON.stringify(report.violations)}`
        );

        const ep = compileEpisode(templateId, {
          displayName: profile.firstName,
          readingFor,
          birthProfile: profile,
          natalChart,
          nowDateStr: "2026-12-20",
        });

        // Tier 1 Schema + Zero-DB-PII audit MUST PASS with 0 defects (no raw birthdates anywhere!)
        const t1 = runTier1SchemaAndLeakAudit(ep);
        assert.equal(
          t1.pass,
          true,
          `${key}/${templateId}/${readingFor} failed Tier 1 Zero-DB-PII QA: ${JSON.stringify(t1.defects)}`
        );
        const birthYear = String(profile.dateStr).slice(0, 4);
        assert.equal(
          JSON.stringify(ep.lessons).includes(birthYear),
          false,
          `${key}/${templateId} leaked raw birth year ${birthYear} in lessons JSON`
        );

        // Anchor phrases remain sequentially verbatim even after "other" pronoun transform
        for (const step of ep.lessons[0].steps) {
          let cursor = 0;
          const lower = step.narrationScript.toLowerCase();
          for (const b of step.beats) {
            const anchor = String(b.anchorPhrase || "").trim();
            assert.ok(anchor.length >= 3, `${key}/${templateId}/${step.clipId} missing anchorPhrase`);
            const pos = lower.indexOf(anchor.toLowerCase(), cursor);
            assert.ok(
              pos >= cursor,
              `${key}/${templateId}/${readingFor}/${step.clipId} anchorPhrase "${anchor}" not found sequentially in script`
            );
            cursor = pos + anchor.length;
          }
        }

        // Daily Leda MUST match readings-engine.js headline transit (zero dual-truth contradiction!)
        if (templateId === "daily_leda" && expectedHeadlineTransit) {
          assert.equal(
            ep.headlineTransit?.transitPlanet,
            expectedHeadlineTransit.transitPlanet,
            `${key} daily_leda transitPlanet mismatch vs readings-engine.js`
          );
          assert.equal(
            ep.headlineTransit?.natalBodyName,
            expectedHeadlineTransit.natalBodyName,
            `${key} daily_leda natalBodyName mismatch vs readings-engine.js`
          );
          assert.equal(
            ep.headlineTransit?.aspectName,
            expectedHeadlineTransit.aspectName,
            `${key} daily_leda aspectName mismatch vs readings-engine.js`
          );
          const s2Script = ep.lessons[0].steps[1].narrationScript;
          assert.ok(
            s2Script.includes(expectedHeadlineTransit.transitPlanet) &&
            s2Script.includes(expectedHeadlineTransit.aspectName) &&
            s2Script.includes(expectedHeadlineTransit.natalBodyName),
            `${key} daily_leda step 2 narration must match readings-engine headline transit (${expectedHeadlineTransit.transitPlanet} ${expectedHeadlineTransit.aspectName} ${expectedHeadlineTransit.natalBodyName})`
          );
        }
      }
    }
  }
});
