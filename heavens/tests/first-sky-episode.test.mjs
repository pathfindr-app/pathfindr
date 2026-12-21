/**
 * Map of the Heavens — `first_sky_interactive` V4 StoryEngine Test Suite
 * ======================================================================
 * Verifies "Leda's Interactive First Sky" across:
 *   - ALL 5 showcase personas (`rowan`, `elena`, `soren`, `maren`, `kenji`)
 *   - BOTH pronoun modes (`"self"`, `"other"`)
 *   - 3 distinct picked observation dates (`2026-12-19`, `2026-12-23`, `2027-01-10`)
 *   = 30/30 full end-to-end StoryVerifier runs (all 12 mechanical laws, 0 violations)
 *   - Real IAU sky_meta.json catalog precession check
 *   - Anti-cliché audit across 100% of generated copy
 *   - Noon-Chart honesty (Kenji: zero fake Rising/Houses/Sect/Year Lord)
 *   - Strict pronoun coherence (`self` vs `other`)
 *   - Interactive controls, `whyData` provenance, `horizonSnapshots`, and Law 1–4 / Zero-PII static checks
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { SHOWCASE_PERSONAS, computeBirthChart } from "../src/ephemeris/astrology.js";
import { validateAntiClicheText } from "../src/data/transit-interpretations-db.js";
import { LEGACY_PII_PATTERNS } from "../src/ephemeris/truth-engine.js";
import {
  compileEpisode,
  enforceEngineLawsOnCourse,
  listEpisodeTemplates,
} from "../src/engine/story-engine.js";
import { verifyCompiledStoryEndToEnd } from "../src/engine/story-verifier.js";
import {
  FIRST_SKY_ROWAN_SAMPLE_AUDIO,
  FIRST_SKY_TEMPLATE_ID,
} from "../src/engine/first-sky-episode.js";
import { createPersonalGuideClient } from "../src/ui/personal-guide-client.js";

const require = createRequire(import.meta.url);
const { alignBeatsToWordTimings } = require("../server/beat-aligner.cjs");
const { STRICT_CACHE_KEY_RE } = require("../server/guide-delivery-store.cjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

const SKY_META_RAW = JSON.parse(
  fs.readFileSync(path.join(HEAVENS_ROOT, "data/sky_meta.json"), "utf8")
);
const SKY_META_CATALOG = {
  meta: SKY_META_RAW,
  constellationByEntity: new Map(SKY_META_RAW.constellations.map((c) => [c.entityIndex, c])),
  constellationByCode: new Map(SKY_META_RAW.constellations.map((c) => [c.iauCode.toLowerCase(), c])),
};

const PERSONA_KEYS = ["rowan", "elena", "soren", "maren", "kenji"];
const PICKED_DATES = ["2026-12-19", "2026-12-23", "2027-01-10"];
const PRONOUN_MODES = ["self", "other"];

test("Auto-Registration & StoryEngine Export: first_sky_interactive is registered in listEpisodeTemplates() and enforceEngineLawsOnCourse is exported", () => {
  const templates = listEpisodeTemplates();
  assert.ok(templates.includes("first_sky_interactive"), "first_sky_interactive must auto-register via story-engine.js");
  assert.ok(templates.includes("intro_astrology_course"), "intro_astrology_course must remain registered");
  assert.ok(templates.includes("cusp_explainer"), "cusp_explainer must remain registered");
  assert.ok(templates.includes("houses_vs_constellations"), "houses_vs_constellations must remain registered");
  assert.equal(typeof enforceEngineLawsOnCourse, "function", "enforceEngineLawsOnCourse must be exported");
});

function collectAllCopyStrings(course) {
  const texts = [];
  for (const lesson of course.lessons || []) {
    for (const step of lesson.steps || []) {
      if (step.title) texts.push({ where: `${step.clipId}.title`, text: step.title });
      if (step.caption) texts.push({ where: `${step.clipId}.caption`, text: step.caption });
      if (step.narrationScript) texts.push({ where: `${step.clipId}.narrationScript`, text: step.narrationScript });
      for (const beat of step.beats || []) {
        if (beat.chalk) texts.push({ where: `${beat.beatId}.chalk`, text: beat.chalk });
        if (beat.formula) texts.push({ where: `${beat.beatId}.formula`, text: beat.formula });
        if (beat.spokenText) texts.push({ where: `${beat.beatId}.spokenText`, text: beat.spokenText });
        if (beat.interactiveAction?.prompt) {
          texts.push({ where: `${beat.beatId}.interactiveAction.prompt`, text: beat.interactiveAction.prompt });
        }
      }
    }
  }
  return texts;
}

test("30/30 End-to-End StoryVerifier Matrix: ALL 5 Personas × 2 Pronoun Modes × 3 Picked Dates PASS all 12 Laws with 0 Violations", () => {
  let runs = 0;
  for (const key of PERSONA_KEYS) {
    const profile = SHOWCASE_PERSONAS[key];
    for (const readingFor of PRONOUN_MODES) {
      for (const nowDateStr of PICKED_DATES) {
        runs++;
        const report = verifyCompiledStoryEndToEnd({
          templateId: FIRST_SKY_TEMPLATE_ID,
          displayName: profile.firstName,
          readingFor,
          birthProfile: profile,
          nowDateStr,
        });
        assert.equal(
          report.passed,
          true,
          `${key}/${readingFor}/${nowDateStr} failed with ${report.violationCount} violation(s): ${JSON.stringify(report.violations)}`
        );
        assert.equal(report.totalChapters, 5, `${key}/${nowDateStr} must have 5 chapters`);
        assert.equal(report.totalSteps, 5, `${key}/${nowDateStr} must have 5 steps`);
        assert.equal(report.totalBeats, 10, `${key}/${nowDateStr} must have 10 beats`);
      }
    }
  }
  assert.equal(runs, 30, "Matrix must execute all 30 persona × pronoun × date combinations");
});

test("Curriculum Architecture, Interactive Controls, Why-This Provenance, and Horizon Snapshots", () => {
  const profile = SHOWCASE_PERSONAS.rowan;
  const course = compileEpisode(FIRST_SKY_TEMPLATE_ID, {
    displayName: profile.firstName,
    readingFor: "self",
    birthProfile: profile,
    nowDateStr: "2026-12-23",
    catalogs: SKY_META_CATALOG,
  });

  assert.equal(course.mode, FIRST_SKY_TEMPLATE_ID);
  assert.equal(course.lessonCount, 5);
  assert.equal(course.stepCount, 5);
  assert.ok(course.estTotalSec >= 160 && course.estTotalSec <= 190, `Duration ${course.estTotalSec}s should be ~2.5-3 min (160-190s)`);

  // Exact 5 chapter labels
  assert.deepEqual(
    course.lessons.map((l) => l.label),
    [
      "1 \u00b7 YOUR SKY",
      "2 \u00b7 STARS VS SIGNS",
      "3 \u00b7 LIVE TRANSIT",
      "4 \u00b7 TIME HORIZONS",
      "5 \u00b7 YOUR INSTRUMENT",
    ]
  );

  // Chapter 1: Live sky + Birth snapshot + Sect + Year Lord + buttons
  const [ch1b0, ch1b1] = course.lessons[0].steps[0].beats;
  assert.equal(ch1b0.beatId, "fs_ch1_b0");
  assert.equal(ch1b1.beatId, "fs_ch1_b1");
  assert.equal(ch1b0.esotericDiagram.kind, "dual_sky_arcana");
  assert.ok(course.sect && (course.sect.sect === "day" || course.sect.sect === "night"));
  assert.ok(course.profection && course.profection.available && course.profection.yearLord);
  assert.deepEqual(
    ch1b0.interactiveAction.buttons.map((b) => b.id),
    ["toggle_birth_live", "pick_date"]
  );

  // Chapter 2: 1.95x locked-rim aperture zoom + precession_split with real IAU constellation + Houses
  const [ch2b0, ch2b1] = course.lessons[1].steps[0].beats;
  assert.equal(ch2b0.camera.zoom, 1.95);
  assert.equal(ch2b0.camera.focus, "natal:Sun");
  assert.equal(ch2b0.camera.rimLocked, true);
  assert.equal(ch2b0.esotericDiagram.kind, "three_wheels_arcana");
  assert.equal(ch2b0.esotericDiagram.data.activeRing, "precession_split");
  assert.equal(ch2b0.esotericDiagram.data.tropicalSign, "Libra");
  assert.equal(ch2b0.esotericDiagram.data.iauName, "Virgo", "Rowan's Libra Sun sits astronomically in IAU Virgo");
  assert.equal(ch2b1.collar.mode, "houses_dial");
  assert.equal(ch2b1.camera.zoom, 1.45);
  assert.ok(Number.isInteger(ch2b1.sceneDirective.spotlight.activeHouse));
  assert.deepEqual(
    ch2b0.interactiveAction.buttons.map((b) => b.id),
    ["toggle_stars_signs", "toggle_houses"]
  );
  assert.equal(ch2b0.interactiveAction.buttons[1].disabled, false);

  // Chapter 3: Brass Compass Hinge + Live Sky Transit Beam + Why This? proof
  const [ch3b0, ch3b1] = course.lessons[2].steps[0].beats;
  assert.equal(ch3b0.portal.kind, "aspect_hinge");
  assert.ok(ch3b0.portal.goldLabel && ch3b0.portal.blueLabel);
  assert.ok(ch3b1.sceneDirective.aspectBeam, "Ch 3 Beat 1 must include verified aspectBeam");
  assert.equal(ch3b1.stage.drawLiveCompass, true);
  assert.equal(ch3b1.esotericDiagram.kind, "aspect_arcana");
  assert.ok(ch3b0.interactiveAction.whyData && ch3b1.interactiveAction.whyData);
  assert.ok(ch3b1.interactiveAction.whyData.geometrySummary.length > 5);
  assert.ok(ch3b1.interactiveAction.whyData.traditionSummary.length > 5);
  assert.ok(ch3b1.interactiveAction.whyData.citations.length > 0);
  assert.deepEqual(
    ch3b1.interactiveAction.buttons.map((b) => b.id),
    ["show_why", "replay_compass"]
  );

  // Chapter 4: 24h/7d/30d horizonSnapshots + slew forward to real upcoming lunation (Dec 24 UTC Full Moon in Cancer)
  const [ch4b0, ch4b1] = course.lessons[3].steps[0].beats;
  assert.equal(ch4b0.collar.mode, "pace_compare");
  assert.equal(ch4b0.collar.activeFocus, "both");
  assert.ok(ch4b0.interactiveAction.horizonSnapshots["24h"]);
  assert.ok(ch4b0.interactiveAction.horizonSnapshots["7d"]);
  assert.ok(ch4b0.interactiveAction.horizonSnapshots["30d"]);
  assert.ok(ch4b1.realDate?.iso, "Ch 4 Beat 1 must slew forward to upcoming lunation ISO");
  assert.equal(ch4b1.sceneDirective.observationIso, ch4b1.realDate.iso);
  assert.match(ch4b1.realDate.iso, /^2026-12-24T/, "From Dec 23 20:00Z, next lunation is Dec 24 UTC Full Moon");
  assert.deepEqual(
    ch4b1.interactiveAction.buttons.map((b) => b.id),
    ["horizon_24h", "horizon_7d", "horizon_30d", "jump_lunation"]
  );

  // Chapter 5: Two Worlds + Below-Horizon Rim Beacon + Launchpad buttons
  const [ch5b0, ch5b1] = course.lessons[4].steps[0].beats;
  assert.ok(ch5b0.sceneDirective.demoRimBeacon && ch5b0.sceneDirective.demoRimBeacon.active);
  assert.ok(ch5b0.sceneDirective.demoRimBeacon.altDeg < 0);
  assert.deepEqual(
    ch5b1.interactiveAction.buttons.map((b) => b.id),
    ["cycle_theme", "open_live_reading", "compare_original"]
  );
  assert.equal(ch5b1.interactiveAction.buttons[2].templateId, "intro_astrology_course");
});

test("Noon-Chart Honesty (Kenji): zero fake Rising, Houses, Sect, or Year Lord + houses toggle disabled", () => {
  const kenji = SHOWCASE_PERSONAS.kenji;
  for (const readingFor of PRONOUN_MODES) {
    for (const nowDateStr of PICKED_DATES) {
      const course = compileEpisode(FIRST_SKY_TEMPLATE_ID, {
        displayName: kenji.firstName,
        readingFor,
        birthProfile: kenji,
        nowDateStr,
        catalogs: SKY_META_CATALOG,
      });

      assert.equal(course.timeUnknown, true);
      assert.equal(course.sect, null, "Noon chart must suppress Hellenistic sect");
      assert.equal(course.profection, null, "Noon chart must suppress Annual Profection Year Lord");

      const ch2b1 = course.lessons[1].steps[0].beats[1];
      assert.equal(ch2b1.sceneDirective.layerMode, "birth");
      assert.equal(ch2b1.sceneDirective.spotlight.activeHouse, null);
      assert.equal(ch2b1.interactiveAction.buttons.find((b) => b.id === "toggle_houses")?.disabled, true);

      for (const { where, text } of collectAllCopyStrings(course)) {
        assert.equal(
          /\bHouse\s+(?:1[0-2]|[1-9])\b/i.test(text),
          false,
          `Noon chart leaked specific House number in ${where}: "${text}"`
        );
        assert.equal(
          /\b(?:Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)\s+Rising\b/i.test(text),
          false,
          `Noon chart leaked Rising sign in ${where}: "${text}"`
        );
        assert.equal(
          /\b(?:Day|Night)\s+Chart\b/i.test(text),
          false,
          `Noon chart leaked Day/Night Chart sect claim in ${where}: "${text}"`
        );
      }
    }
  }
});

test("Strict Pronoun Coherence & Anti-Cliché Audit across ALL 30 Matrix Runs", () => {
  for (const key of PERSONA_KEYS) {
    const profile = SHOWCASE_PERSONAS[key];
    const possRe = new RegExp(`\\b${profile.firstName}[\u2019']s\\b`, "i");
    for (const readingFor of PRONOUN_MODES) {
      for (const nowDateStr of PICKED_DATES) {
        const course = compileEpisode(FIRST_SKY_TEMPLATE_ID, {
          displayName: profile.firstName,
          readingFor,
          birthProfile: profile,
          nowDateStr,
        });

        for (const { where, text } of collectAllCopyStrings(course)) {
          const cliche = validateAntiClicheText(text);
          assert.equal(
            cliche.passed,
            true,
            `Cliché detected in ${key}/${readingFor}/${nowDateStr} (${where}): ${JSON.stringify(cliche.violations)}`
          );

          if (readingFor === "self") {
            assert.equal(
              possRe.test(text),
              false,
              `Self mode leaked third-person possessive "${profile.firstName}'s" in ${where}: "${text}"`
            );
          } else {
            assert.equal(
              /\byours?\b/i.test(text),
              false,
              `Other mode leaked "your/yours" in ${where}: "${text}"`
            );
          }
        }
      }
    }
  }
});

test("Synthetic Neutral Persona (Maya · 1994-10-14 07:35 EDT New York) compiles & passes StoryVerifier", () => {
  const mayaProfile = {
    firstName: "Maya",
    dateStr: "1994-10-14",
    timeStr: "07:35:00",
    tzOffsetStr: "-04:00",
    latDeg: 40.7128,
    lonDeg: -74.006,
    label: "New York, NY",
    timeUnknown: false,
  };
  const report = verifyCompiledStoryEndToEnd({
    templateId: FIRST_SKY_TEMPLATE_ID,
    displayName: "Maya",
    readingFor: "self",
    birthProfile: mayaProfile,
    nowDateStr: "2026-12-23",
  });
  assert.equal(report.passed, true, `Maya failed StoryVerifier: ${JSON.stringify(report.violations)}`);
  assert.equal(report.totalChapters, 5);
  assert.equal(report.totalBeats, 10);
});

test("Static Guardrails: Zero Legacy PII & Zero Law 2 Coercion in first-sky-episode.js and its test suite", () => {
  const episodeSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/engine/first-sky-episode.js"), "utf8");
  assert.equal(
    /Number\.isFinite\s*\(\s*Number\s*\(/.test(episodeSrc),
    false,
    "first-sky-episode.js violated Law 2 with bare Number coercion"
  );

  const files = [
    path.join(HEAVENS_ROOT, "src/engine/first-sky-episode.js"),
    path.join(HEAVENS_ROOT, "tests/first-sky-episode.test.mjs"),
  ];
  for (const filePath of files) {
    const src = fs.readFileSync(filePath, "utf8");
    for (const rx of LEGACY_PII_PATTERNS) {
      assert.equal(
        rx.test(src),
        false,
        `${path.basename(filePath)} leaked legacy PII matching ${rx}`
      );
    }
  }
});

test("P0-3: first_sky_interactive emits on_demand_tts, keeps Rowan sampleAudioUrl null (no mismatched UI MP3s), falls back to captioned_instrument on 401, and achieves 10/10 verified word alignment", async () => {
  // 1. All 5 showcase personas emit valid on_demand_tts + strict cacheKey + 100% word alignment
  for (const key of PERSONA_KEYS) {
    const profile = SHOWCASE_PERSONAS[key];
    const course = compileEpisode(FIRST_SKY_TEMPLATE_ID, {
      displayName: profile.firstName,
      readingFor: "self",
      birthProfile: profile,
      nowDateStr: "2026-12-23",
      catalogs: SKY_META_CATALOG,
    });

    assert.equal(course.lessons.length, 5);
    assert.ok(course.chartFacts, `${key}: first_sky_interactive must emit structured chartFacts`);
    assert.equal(course.chartFacts.displayName, profile.firstName);
    assert.equal(course.chartFacts.timeUnknown, Boolean(profile.timeUnknown));
    assert.ok(Array.isArray(course.chartFacts.verifiedDates) && course.chartFacts.verifiedDates.length >= 2);
    let totalMatched = 0;
    let totalBeats = 0;
    for (const lesson of course.lessons) {
      const step = lesson.steps[0];
      assert.equal(step.audioSource?.kind, "on_demand_tts", `${key}/${step.clipId} must emit on_demand_tts`);
      assert.equal(step.audioSource?.endpoint, "/api/heavens-leda-narration");
      assert.equal(step.audioSource?.voiceId, "leda-v1");
      assert.match(step.audioSource?.cacheKey || "", STRICT_CACHE_KEY_RE, `${key}/${step.clipId} cacheKey must match strict regex`);

      // Build word timings directly from narrationScript and verify 100% beat alignment
      const words = step.narrationScript.trim().split(/\s+/).filter(Boolean);
      const stepDur = step.estSec || 34;
      const dt = stepDur / Math.max(1, words.length);
      const wordTimings = words.map((w, i) => ({
        word: w,
        startSec: Number((i * dt).toFixed(3)),
        endSec: Number(((i + 0.85) * dt).toFixed(3)),
      }));
      const beatAnchors = step.beats.map((b, idx) => ({
        index: idx,
        anchorPhrase: b.anchorPhrase || "",
        fallbackAtFrac: b.atFrac,
      }));
      const aligned = alignBeatsToWordTimings({ beatAnchors, wordTimings, durationSec: stepDur });
      assert.equal(
        aligned.alignmentRatio,
        1,
        `${key}/${step.clipId} failed 100% word alignment (${aligned.matchedBeats}/${aligned.totalBeats})`
      );
      totalMatched += aligned.matchedBeats;
      totalBeats += aligned.totalBeats;

      // Dynamic live astronomy narration must NEVER play mismatched generic onboarding UI MP3s
      assert.equal(step.audioSource.sampleAudioUrl, null, `${key}/${step.clipId} must set sampleAudioUrl: null`);
      assert.equal(step.audioSource.sampleAudioKind, undefined, `${key}/${step.clipId} must not attach mismatched prebaked_sample`);
      if (key === "rowan") {
        assert.equal(FIRST_SKY_ROWAN_SAMPLE_AUDIO[step.clipId], null);
      }
    }
    assert.equal(totalBeats, 10);
    assert.equal(totalMatched, 10);
  }

  // 2. Signed-out Rowan preview does NOT attach mismatched MP3s AND client falls back cleanly to captioned_instrument on 401
  const rowanSignedOut = compileEpisode(FIRST_SKY_TEMPLATE_ID, {
    displayName: SHOWCASE_PERSONAS.rowan.firstName,
    readingFor: "self",
    birthProfile: SHOWCASE_PERSONAS.rowan,
    nowDateStr: "2026-12-23",
    signedOut: true,
    catalogs: SKY_META_CATALOG,
  });
  for (const lesson of rowanSignedOut.lessons) {
    const step = lesson.steps[0];
    assert.equal(step.audioSource.kind, "on_demand_tts");
    assert.equal(step.audioSource.sampleAudioUrl, null);
    assert.equal(step.audioSource.audioUrl, undefined);
  }

  const rowanOnline = compileEpisode(FIRST_SKY_TEMPLATE_ID, {
    displayName: SHOWCASE_PERSONAS.rowan.firstName,
    readingFor: "self",
    birthProfile: SHOWCASE_PERSONAS.rowan,
    nowDateStr: "2026-12-23",
    catalogs: SKY_META_CATALOG,
  });
  const guestClient = createPersonalGuideClient({
    getAuthToken: async () => null,
    narrationEndpoint: "/api/heavens-leda-narration",
    fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ code: "UNAUTHORIZED" }) }),
  });
  const guestRes = await guestClient.requestStepNarration(rowanOnline.lessons[0].steps[0]);
  assert.equal(guestRes.ok, false, "Signed-out Rowan preview must fall back cleanly on 401 instead of playing mismatched MP3");
  assert.equal(guestRes.mode, "captioned_instrument");
  assert.equal(guestRes.status, 401);
  assert.equal(guestRes.code, "UNAUTHORIZED");
});
