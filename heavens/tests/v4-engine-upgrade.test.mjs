import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { SHOWCASE_PERSONAS } from "../src/ephemeris/astrology.js";
import {
  PLANET_COLORS_DARK,
  PLANET_COLORS_LIGHT,
  getCanonicalPlanetColor,
  getThemeVisualPalette,
  renderPlanetMedallionSvg,
  resolvePlanetToken,
} from "../src/data/celestial-tokens.js";
import {
  FOCUS_FONT_MAX_BOOST,
  composeLabelRenderScale,
  computeFocusLabelScale,
  easeInOutCubic,
  stepFocusProgress,
} from "../src/layout/focus-typography.js";
import {
  compileEpisode,
  listEpisodeTemplates,
} from "../src/engine/story-engine.js";
import {
  extractBeatVisualBacking,
  verifyCompiledStoryEndToEnd,
} from "../src/engine/story-verifier.js";
import { renderEsotericTarotPlateHtml } from "../src/engine/esoteric-tarot-diagrams.js";
import { ACTION_TYPES, createHeavensStateBus } from "../src/ui/state-bus.js";
import { renderCompassCrossSectionSvg } from "../src/ui/desktop-instruments.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");

function loadCatalogs() {
  const meta = JSON.parse(fs.readFileSync(path.join(HEAVENS_DIR, "data", "sky_meta.json"), "utf8"));
  const constellationByEntity = new Map();
  const constellationByCode = new Map();
  for (const c of meta.constellations || []) {
    if (c.entityIndex != null) constellationByEntity.set(c.entityIndex, c);
    if (c.iauCode) constellationByCode.set(String(c.iauCode).toLowerCase(), c);
  }
  return {
    meta,
    constellations: meta.constellations || [],
    boundaries: meta.boundaries || [],
    constellationByEntity,
    constellationByCode,
  };
}

const CATALOGS = loadCatalogs();

test("V4 Celestial Tokens: 12-body distinct mineral pigments, Natal◆ vs Live◎ medallions & 10-theme palettes", () => {
  const bodies = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "Rising", "MC"];
  const darkHexes = new Set(bodies.map((b) => PLANET_COLORS_DARK[b]));
  const lightHexes = new Set(bodies.map((b) => PLANET_COLORS_LIGHT[b]));
  assert.strictEqual(darkHexes.size, 12, "All 12 bodies must have distinct dark mineral pigments");
  assert.strictEqual(lightHexes.size, 12, "All 12 bodies must have distinct light ARCHIVAL_SUN mineral pigments");

  const natalSun = renderPlanetMedallionSvg("Sun", { role: "natal", size: 18 });
  const liveJup = renderPlanetMedallionSvg("Jupiter", { role: "live", size: 18, isRetrograde: true });
  assert.ok(natalSun.includes("planet-medallion--natal") && natalSun.includes("<polygon"), "Natal medallion must use gold diamond frame");
  assert.ok(liveJup.includes("planet-medallion--live") && liveJup.includes("<circle"), "Live medallion must use luminous circular bezel");
  assert.ok(liveJup.includes(getCanonicalPlanetColor("Jupiter", false)), "Live Jupiter medallion must carry canonical pigment");

  const tok = resolvePlanetToken("Venus", { isLightPaper: true, role: "live" });
  assert.strictEqual(tok.hex, PLANET_COLORS_LIGHT.Venus);
  assert.strictEqual(tok.rgb.length, 3);

  for (const theme of ["ARCHIVAL_SUN", "AHSOKA_HOLO", "COSMIC_ROSE", "COSMIC_EMERALD", "DUNE_TAROT"]) {
    const pal = getThemeVisualPalette(theme);
    assert.ok(pal.bg && pal.gold && pal.cyan && pal.ember, `Theme ${theme} palette must be complete`);
  }
});

test("V4 Focus Typography (+15% Ease-In/Ease-Out): monotonic S-curve & Law 2 null safety", () => {
  assert.strictEqual(FOCUS_FONT_MAX_BOOST, 0.15);
  assert.strictEqual(computeFocusLabelScale(0), 1.0);
  assert.strictEqual(computeFocusLabelScale(0.5), 1.075);
  assert.strictEqual(computeFocusLabelScale(1.0), 1.15);
  assert.ok(easeInOutCubic(0.25) < 0.25 && easeInOutCubic(0.75) > 0.75, "Cubic S-curve eases smoothly in and out");

  // Law 2: nullish inputs never throw or produce NaN
  assert.strictEqual(computeFocusLabelScale(null), 1.0);
  assert.strictEqual(computeFocusLabelScale(""), 1.0);
  assert.strictEqual(composeLabelRenderScale(null, 1.0), 1.15);
  assert.strictEqual(composeLabelRenderScale(0.8, 1.0), 0.92);

  let t = 0;
  t = stepFocusProgress(t, true, 0.15);
  assert.ok(t > 0.45 && t < 0.55);
  t = stepFocusProgress(t, true, 0.20);
  assert.strictEqual(t, 1.0);
  t = stepFocusProgress(t, false, 0.17);
  assert.ok(t > 0.45 && t < 0.55);
});

test("V4 StoryEngine: m2s2 slow outer planets beat, golden 30° band explanation, date honesty & locked-rim aperture zoom", () => {
  const rowan = SHOWCASE_PERSONAS.rowan;
  const ep = compileEpisode("intro_astrology_course", {
    displayName: rowan.firstName,
    readingFor: "other",
    birthProfile: rowan,
    nowDateStr: "2027-03-15",
    catalogs: CATALOGS,
  });

  // 1. m1s1 explains golden 30° zodiac band + date honesty (March 15, 2027, zero "tonight")
  const m1s1 = ep.lessons[0].steps[0];
  assert.ok(/thirty-degree zodiac band/i.test(m1s1.narrationScript), "m1s1 must explain the golden 30° zodiac band");
  assert.ok(/March 15(?:th)?, 2027/i.test(m1s1.narrationScript), "m1s1 must speak exact snapshot date");
  assert.ok(!/\btonight\b/i.test(m1s1.narrationScript), "m1s1 must not hardcode stale 'tonight'");

  // 2. m1s2 planet spotlights restore locked-rim aperture zoom (> 1.5x) & defer cyan wedges until B7
  const m1s2 = ep.lessons[0].steps[1];
  assert.ok(m1s2.beats[1].camera.zoom >= 1.5 && m1s2.beats[1].camera.rimLocked === true, "Planet spotlight must use locked-rim aperture zoom >= 1.5x");
  assert.strictEqual(m1s2.beats[1].sceneDirective.tropicalWedges.length, 0, "m1s2 planet spotlights must defer 30° wedges until B7");
  assert.ok(!/\btonight\b/i.test(m1s2.narrationScript), "m1s2 must not hardcode stale 'tonight'");

  // 3. m2s2 now has 3 beats including Beat 2 for "slow outer planets" (Jupiter + Saturn + pace_arcana)!
  const m2s2 = ep.lessons[1].steps[1];
  assert.strictEqual(m2s2.beats.length, 3, "m2s2 must emit 3 beats (orrery, Moon return, slow outer planets)");
  assert.strictEqual(m2s2.beats[0].portal.kind, "off", "m2s2 Beat 0 keeps main sky map visible (no full-map takeover)");
  assert.strictEqual(m2s2.beats[0].esotericDiagram.kind, "pace_arcana", "m2s2 Beat 0 renders simultaneous pace_arcana chalkboard");
  assert.ok(m2s2.beats[1].camera.zoom >= 1.75 && m2s2.beats[1].camera.rimLocked, "m2s2 Beat 1 Moon return zooms cleanly inside locked rim");
  const outerBacking = extractBeatVisualBacking(m2s2.beats[2], { esotericDiagram: m2s2.beats[2].esotericDiagram });
  assert.ok(outerBacking.planets.has("Jupiter") && outerBacking.planets.has("Saturn"), "m2s2 Beat 2 must visually back Jupiter & Saturn");

  // 4. m6s2 splits 3rd, 4th, and all-4 elements into 3 clean beats
  const m6s2 = ep.lessons[5].steps[1];
  assert.strictEqual(m6s2.beats.length, 3, "m6s2 must have 3 beats (3rd elem, 4th elem, all-4 synthesis)");

  // 5. m7s1 includes Beat 2 for 30-day timeline + Moon Return
  const m7s1 = ep.lessons[6].steps[0];
  assert.strictEqual(m7s1.beats.length, 3, "m7s1 must have 3 beats (toggle, Daily Reading, 30-Day Rail jump)");
});

test("V4 Modular Stress-Test Episode: houses_vs_constellations passes all 12 Laws across all 5 Showcase Personas × 2 Pronoun Modes", () => {
  assert.ok(listEpisodeTemplates().includes("houses_vs_constellations"), "houses_vs_constellations must be registered");

  for (const id of ["rowan", "elena", "soren", "maren", "kenji"]) {
    const prof = SHOWCASE_PERSONAS[id];
    for (const readingFor of ["other", "self"]) {
      const report = verifyCompiledStoryEndToEnd({
        templateId: "houses_vs_constellations",
        displayName: prof.firstName,
        readingFor,
        birthProfile: prof,
        nowDateStr: "2026-12-18",
      });
      assert.strictEqual(report.passed, true, `houses_vs_constellations failed on ${id} (${readingFor}): ${JSON.stringify(report.violations)}`);
      assert.strictEqual(report.totalBeats, 6);
      assert.ok(report.beatReports.some((b) => b.zoom >= 1.9 && b.rimLocked), "Step 2 Beat 1 must engage 1.95x locked-rim aperture zoom");
    }
  }

  // Verify new Tarot plates animate across t=0.15..0.85 in both Dark & ARCHIVAL_SUN
  for (const kind of ["pace_arcana", "three_wheels_arcana"]) {
    for (const isLightPaper of [false, true]) {
      const early = renderEsotericTarotPlateHtml({ kind, data: { focus: "outer", activeRing: "houses_spin" } }, { progressFrac: 0.15, isLightPaper });
      const late = renderEsotericTarotPlateHtml({ kind, data: { focus: "outer", activeRing: "houses_spin" } }, { progressFrac: 0.85, isLightPaper });
      assert.ok(early.includes("<svg") && early !== late, `${kind} must render animated SVG (light=${isLightPaper})`);
    }
  }
});

test("V4 StateBus Chronometer & ViewTransform + Compass Planet Medallions (Law 3 preserved)", () => {
  const bus = createHeavensStateBus({ activeMode: "local" });
  const chronHits = [];
  const viewHits = [];
  bus.subscribeChronometer((c) => chronHits.push(c));
  bus.subscribeViewTransform((v) => viewHits.push(v));

  bus.dispatch(ACTION_TYPES.SET_CHRONOMETER, {
    mode: "live",
    dateLabel: "MAR 15, 2027",
    exactStamp: "MAR 15, 2027 · 20:00 UTC",
    progressFrac: 0.5,
  });
  assert.strictEqual(chronHits.length, 1);
  assert.strictEqual(bus.getSyncedStateSnapshot().chronometer.dateLabel, "MAR 15, 2027");

  bus.dispatch(ACTION_TYPES.SET_VIEW_TRANSFORM, { zoom: 1.85, apertureZoom: 1.85, panX: 0.1, panY: -0.05 });
  assert.strictEqual(viewHits.length, 1);
  assert.strictEqual(viewHits[0].isDirty, true);

  bus.dispatch(ACTION_TYPES.RESET_VIEW);
  assert.strictEqual(viewHits.length, 2);
  assert.strictEqual(viewHits[1].isDirty, false);
  assert.strictEqual(viewHits[1].zoom, 1.0);

  // Brass Compass Cross-Section renders color-coded planet medallions for planets, NOT for constellations!
  const planetSvg = renderCompassCrossSectionSvg(
    {
      mode: "astrological_aspect",
      sepDeg: 60.1,
      eclDelta: 60.0,
      astroA: { horizontal: { altDeg: 35, azDeg: 140 } },
      astroB: { horizontal: { altDeg: 48, azDeg: 210 } },
      aspectMatch: { name: "Sextile", orbDeg: 0.2 },
    },
    { labelA: "Natal Sun", labelB: "Jupiter" }
  );
  assert.ok(planetSvg.includes("planet-medallion--natal") && planetSvg.includes('data-planet="Sun"'), "Compass SVG must render color-coded Natal Sun medallion");
  assert.ok(planetSvg.includes("planet-medallion--live") && planetSvg.includes('data-planet="Jupiter"'), "Compass SVG must render color-coded Live Jupiter medallion");
  assert.ok(planetSvg.includes("cds-zenith-inset") && planetSvg.includes("cds-marker-dot"), "Compass SVG must plot real horizontal alt/az coordinates into zenith inset");

  const conSvg = renderCompassCrossSectionSvg(
    {
      mode: "constellation_pair",
      sepDeg: 102.9,
      eclDelta: null,
      astroA: { horizontal: { altDeg: 22, azDeg: 95 } },
      astroB: { horizontal: { altDeg: 18, azDeg: 240 } },
      aspectMatch: null,
    },
    { labelA: "Hercules", labelB: "Sextans" }
  );
  assert.ok(!conSvg.includes("planet-medallion"), "Law 3: Constellation pair must NOT render planet medallions");
});
