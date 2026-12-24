/**
 * Map of the Heavens — Engraved Esoteric Natal Wheel & Bi-Wheel Verification Suite
 * ================================================================================
 * Verifies:
 *   1. Exact counter-clockwise tropical wheel geometry (ASC at 9 o'clock, IC 6, DSC 3, MC 12)
 *   2. Law 1 & Law 2: Real ephemeris provenance & zero null-to-zero coercion
 *   3. Law 3 & Law 4: Strict Astronomy vs. Astrology separation & single COMPASS_ASPECTS engine
 *   4. Noon-Chart Honesty across all 5 Showcase Personas (especially Kenji `timeUnknown: true`)
 *   5. Dense stellium anti-collision relaxation including 0°/360° wraparound
 *   6. All 3 ring modes (natal, biwheel, live), standalone & overlay SVGs, and 10-theme CSS tokens
 *   7. Full StateBus, index.html, desktop/mobile instruments, stearns-margins, and app.js integration
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NATAL_WHEEL_VERSION,
  WHEEL_SYMBOL_KEY_BODIES,
  WHEEL_SYMBOL_KEY_ELEMENTS,
  buildNatalWheelModel,
  computeWheelAspects,
  lonToWheelPoint,
  renderNatalWheelSvg,
  renderNatalWheelSymbolKeyHtml,
  spreadWheelAngles,
} from "../src/ui/natal-wheel-view.js";
import { SHOWCASE_PERSONAS, computeBirthChart, lonToTropicalSignParts } from "../src/ephemeris/astrology.js";
import { computeSolarSystem, computeTimeState } from "../src/ephemeris/ephemeris.js";
import { COMPASS_ASPECTS } from "../src/ephemeris/compass-engine.js";
import { ASPECT_EXPLAINERS, buildTransparentTransitReading } from "../src/data/astrology-primer.js";
import { ACTION_TYPES, SURFACE_NAMES, createHeavensStateBus } from "../src/ui/state-bus.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");

const INDEX_HTML = fs.readFileSync(path.join(HEAVENS_DIR, "index.html"), "utf8");
const WHEEL_CSS = fs.readFileSync(path.join(HEAVENS_DIR, "natal-wheel.css"), "utf8");
const WHEEL_JS = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/natal-wheel-view.js"), "utf8");
const APP_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/app.js"), "utf8");
const DESKTOP_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/desktop-instruments.js"), "utf8");
const MOBILE_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/mobile-instruments.js"), "utf8");
const STEARNS_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/stearns-margins.js"), "utf8");

function makeLiveSkyState(dateStr = "2026-12-22", timeStr = "12:00:00", latDeg = 20.7984, lonDeg = -156.3319) {
  const timeState = computeTimeState(dateStr, timeStr, "-10:00", lonDeg);
  const planets = computeSolarSystem(timeState, latDeg);
  return {
    timeState,
    latDeg,
    lonDeg,
    planets,
    allPlanets: planets,
  };
}

test("Counter-clockwise zodiac geometry anchors ASC at 9 o'clock and advances I->IV->VII->X", () => {
  const asc = 225.5;
  const pAsc = lonToWheelPoint(500, 500, 400, asc, asc);
  const pIc = lonToWheelPoint(500, 500, 400, asc + 90, asc);
  const pDsc = lonToWheelPoint(500, 500, 400, asc + 180, asc);
  const pMc = lonToWheelPoint(500, 500, 400, asc + 270, asc);

  assert.ok(Math.abs(pAsc.x - 100) < 1e-6 && Math.abs(pAsc.y - 500) < 1e-6, "ASC must sit at 9 o'clock (100, 500)");
  assert.ok(Math.abs(pIc.x - 500) < 1e-6 && Math.abs(pIc.y - 900) < 1e-6, "ASC+90° must sit at 6 o'clock (500, 900)");
  assert.ok(Math.abs(pDsc.x - 900) < 1e-6 && Math.abs(pDsc.y - 500) < 1e-6, "DSC must sit at 3 o'clock (900, 500)");
  assert.ok(Math.abs(pMc.x - 500) < 1e-6 && Math.abs(pMc.y - 100) < 1e-6, "ASC+270° must sit at 12 o'clock (500, 100)");

  // Law 2 null guards: invalid longitudes return null, never 0° Aries
  for (const bad of [null, undefined, "", "  ", NaN, Infinity, false, {}, []]) {
    assert.equal(lonToWheelPoint(500, 500, 400, bad, 0), null, `lonToWheelPoint must return null for ${String(bad)}`);
  }
});

test("Law 3 & Law 4: computeWheelAspects strictly rejects constellations/stars and uses COMPASS_ASPECTS only", () => {
  const validA = { id: "natal:Sun", kind: "natal", name: "Sun", displayName: "Sun", eclLonDeg: 10, isNatal: true };
  const validB = { id: "natal:Moon", kind: "natal", name: "Moon", displayName: "Moon", eclLonDeg: 130.5, isNatal: true };
  const constellation = { id: "con:40", kind: "constellation", entityIndex: 40, name: "Hercules", eclLonDeg: null };
  const bogusConstellation = { id: "con:75", kind: "constellation", entityIndex: 75, name: "Sextans", eclLonDeg: 10 };
  const fixedStar = { id: "star:Sirius", kind: "fixed_star", name: "Sirius", eclLonDeg: 104 };

  const aspects = computeWheelAspects([validA, validB, constellation, bogusConstellation, fixedStar], null, { filter: "all" });
  assert.equal(aspects.length, 1, "Only the valid astrological Sun-Moon pair may form an aspect");
  assert.equal(aspects[0].aspectName, "Trine");
  assert.ok(Math.abs(aspects[0].orbDeg - 0.5) < 1e-6);

  // Verify every computed aspect conforms to COMPASS_ASPECTS
  const allowedNames = new Set(COMPASS_ASPECTS.map((a) => a.name));
  for (const asp of aspects) {
    assert.ok(allowedNames.has(asp.aspectName), `Aspect "${asp.aspectName}" must exist in COMPASS_ASPECTS`);
  }
});

test("Stellium anti-collision relaxation spreads crowded bodies cleanly across 0°/360° wraparound", () => {
  const stellium = [
    { id: "a", eclLonDeg: 358.2 },
    { id: "b", eclLonDeg: 359.1 },
    { id: "c", eclLonDeg: 359.8 },
    { id: "d", eclLonDeg: 0.4 },
    { id: "e", eclLonDeg: 1.2 },
  ];
  const spread = spreadWheelAngles(stellium, 11.0, 24.0);
  assert.equal(spread.length, 5);
  // Every true eclLonDeg must remain unmodified
  for (const item of spread) {
    const orig = stellium.find((s) => s.id === item.id);
    assert.equal(item.eclLonDeg, orig.eclLonDeg, "spreadWheelAngles must never mutate true eclLonDeg");
  }
  // Minimum pairwise display separation must be well clear of collisions
  for (let i = 0; i < spread.length; i += 1) {
    for (let j = i + 1; j < spread.length; j += 1) {
      let d = Math.abs(spread[i].displayLon - spread[j].displayLon);
      if (d > 180) d = 360 - d;
      assert.ok(d >= 8.5, `Stellium display separation (${d.toFixed(2)}°) must prevent overlapping glyphs`);
    }
  }
});

test("All 5 Showcase Personas compile valid Natal, Bi-Wheel & Live models with strict Kenji Noon-Chart Honesty", () => {
  const liveSky = makeLiveSkyState();

  for (const [id, persona] of Object.entries(SHOWCASE_PERSONAS)) {
    const chart = computeBirthChart(persona);

    for (const ringMode of ["natal", "biwheel", "live"]) {
      const model = buildNatalWheelModel({
        natalChart: chart,
        skyState: liveSky,
        ringMode,
        aspectFilter: "major",
        presetId: id === "maren" ? "ARCHIVAL_SUN" : "ASA_SMITH_1850",
        latDeg: persona.latDeg,
        profileLabel: persona.firstName,
      });

      assert.equal(model.version, NATAL_WHEEL_VERSION);
      assert.ok(model.innerBodies.length >= 10, `${id} (${ringMode}) must plot all planetary bodies`);
      if (ringMode === "biwheel") {
        assert.ok(model.outerBodies.length >= 10, `${id} biwheel must plot live transit ring`);
      }

      if (persona.timeUnknown && ringMode !== "live") {
        // Strict Noon-Chart Honesty for Kenji
        assert.equal(model.timeUnknown, true, "Kenji must preserve timeUnknown === true");
        assert.equal(model.hasHouses, false, "Kenji must NOT fabricate houses");
        assert.equal(model.houses.length, 0, "Kenji houses array must be empty");
        assert.equal(model.angles, null, "Kenji must NOT fabricate ASC/DSC/MC/IC");
        assert.equal(model.anchorLonDeg, 0, "Kenji must anchor cleanly at 0° Aries");
      } else if (!persona.timeUnknown) {
        assert.equal(model.hasHouses, true, `${id} (${ringMode}) must compute 12 Whole-Sign houses`);
        assert.equal(model.houses.length, 12);
        assert.ok(model.angles?.asc && model.angles?.mc, `${id} (${ringMode}) must compute ASC & MC`);
      }

      const svg = renderNatalWheelSvg(model);
      assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"), `${id} (${ringMode}) must render complete SVG`);
      assert.equal(/\bNaN\b|\bundefined\b/.test(svg), false, `${id} (${ringMode}) SVG must never contain NaN or undefined`);
      if (persona.timeUnknown && ringMode !== "live") {
        assert.match(svg, /Noon Chart/, "Kenji SVG must show honest Noon Chart anchor");
        assert.equal(/nw-house-roman/.test(svg), false, "Kenji SVG must omit Roman house numerals");
        assert.equal(/nw-angle-spear/.test(svg), false, "Kenji SVG must omit ASC/MC angle spears");
      } else {
        assert.match(svg, /nw-house-roman/, `${id} (${ringMode}) SVG must render Roman house numerals`);
        assert.match(svg, /ASC /, `${id} (${ringMode}) SVG must render ASC axis tag`);
      }
    }
  }
});

test("StateBus, HTML, CSS 10-theme tokens, and Desktop/Mobile/App integration contracts pass with zero PII", () => {
  // 1. StateBus accepts "wheel" view and dedicated natalWheel SSOT slice while preserving 6-surface contract
  const bus = createHeavensStateBus({ activeView: "sky" });
  assert.equal(SURFACE_NAMES.length, 6, "SURFACE_NAMES must preserve canonical 6-surface contract");
  bus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: "wheel" });
  assert.equal(bus.getState().activeView, "wheel");
  bus.dispatch(ACTION_TYPES.SET_NATAL_WHEEL, { visible: true, overlayMode: false, ringMode: "natal", aspectFilter: "all", aspectCount: 9 });
  assert.equal(bus.getState().natalWheel.visible, true);
  assert.equal(bus.getState().natalWheel.ringMode, "natal");
  assert.equal(bus.getState().natalWheel.aspectCount, 9);

  // 2. HTML mounts stage, stylesheet, and Wheel view triggers across Desktop, Fullscreen & Mobile
  assert.match(INDEX_HTML, /href="\.\/natal-wheel\.css\?v=[A-Za-z0-9_-]+"/, "index.html must link cache-busted natal-wheel.css");
  assert.ok(INDEX_HTML.includes('id="natal-wheel-stage"'), "index.html must mount #natal-wheel-stage");
  assert.ok(INDEX_HTML.includes('data-app-view="wheel"'), "index.html must include top Wheel view button");
  assert.ok(INDEX_HTML.includes('data-fs-view="wheel"'), "index.html must include fullscreen Wheel view button");
  assert.ok(INDEX_HTML.includes('data-mobile-view="wheel"'), "index.html must include mobile Wheel view tile");

  // 3. All 10 theme selectors covered in natal-wheel.css
  for (const sel of [
    "body.is-ahsoka",
    "body.is-archival",
    "body.is-gilded",
    "body.is-rose",
    "body.is-cosmic-rose",
    "body.is-dune",
    "body.is-emerald",
    "body.is-cosmic-emerald",
    "body.is-sky",
    "body.is-sun",
  ]) {
    assert.ok(WHEEL_CSS.includes(sel), `natal-wheel.css must theme ${sel}`);
  }

  // 4. Desktop, Mobile, Stearns Chart panel & App wiring (dedicated standalone Wheel View — zero sky overlay clutter!)
  assert.ok(DESKTOP_SRC.includes('id: "wheel"'), "desktop-instruments.js must include Wheel plate view");
  assert.ok(MOBILE_SRC.includes('key: "wheel"'), "mobile-instruments.js must include front-and-center Wheel stage toggle");
  assert.ok(MOBILE_SRC.includes('id: "wheel"'), "mobile-instruments.js must include Wheel plate view");
  assert.ok(STEARNS_SRC.includes("st-natal-wheel-launcher"), "stearns-margins.js must render Natal Wheel launcher inside Chart panel");
  assert.equal(WHEEL_JS.includes("Overlay on Sky"), false, "natal-wheel-view.js must not show Overlay on Sky toggle in dedicated Wheel View");
  assert.ok(APP_SRC.includes("createNatalWheelController"), "app.js must instantiate createNatalWheelController");
  assert.ok(APP_SRC.includes("#natal-wheel-stage"), "app.js OUTSIDE_TAP_IGNORE_SELECTOR must include #natal-wheel-stage");

  // 5. Law 2 static check + Zero legacy PII
  assert.equal(/Number\.isFinite\s*\(\s*Number\s*\(/.test(WHEEL_JS), false, "natal-wheel-view.js must never use bare Number.isFinite(Number(...))");
  assert.equal(/\bKyle\b|\bWinchester\b|1991-06-20/i.test(WHEEL_JS + WHEEL_CSS), false, "Zero legacy PII in Natal Wheel files");
});

test("Layer 1 QA Regression Guards: True Node Direct (2026-01-09), Bi-Wheel ASC/MC parity, zero 28-chord truncation, themePreviewPresetId & polar latitude safety", () => {
  // 1. Law 1: Live True Lunar Node on canonical direct date (2026-01-09) MUST report isRetrograde === false!
  const directSky = makeLiveSkyState("2026-01-09", "12:00:00", 20.7984, -156.3319);
  const directModel = buildNatalWheelModel({
    natalChart: computeBirthChart(SHOWCASE_PERSONAS.rowan),
    skyState: directSky,
    ringMode: "live",
  });
  const liveNN = directModel.innerBodies.find((b) => b.name === "North Node");
  assert.ok(liveNN, "Live mode must include True North Node");
  assert.equal(liveNN.isRetrograde, false, "Law 1: True North Node is DIRECT on 2026-01-09 and must NEVER be hardcoded retrograde");

  // 2. Zero silent 28-chord truncation on dense charts (Rowan >= 29, Maren >= 31)
  const rowanNatal = buildNatalWheelModel({ natalChart: computeBirthChart(SHOWCASE_PERSONAS.rowan), ringMode: "natal", aspectFilter: "major" });
  const marenNatal = buildNatalWheelModel({ natalChart: computeBirthChart(SHOWCASE_PERSONAS.maren), ringMode: "natal", aspectFilter: "major" });
  assert.ok(rowanNatal.aspects.length >= 29, `Rowan natal aspects (${rowanNatal.aspects.length}) must not silently truncate at 28`);
  assert.ok(marenNatal.aspects.length >= 31, `Maren natal aspects (${marenNatal.aspects.length}) must not silently truncate at 28`);

  // 3. Bi-Wheel includes transits to Natal ASC/MC (verify with synthetic transit conjunct Rowan's exact ASC)
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const fakeAscTransitSky = {
    timeState: computeTimeState("2026-12-22", "12:00:00", "+00:00", 0),
    latDeg: 47.6,
    planets: [
      { name: "Jupiter", entityIndex: 105, eclLonDeg: rowanChart.risingSign.eclLonDeg, visible: true, isRetrograde: false },
    ],
  };
  const biModel = buildNatalWheelModel({ natalChart: rowanChart, skyState: fakeAscTransitSky, ringMode: "biwheel", aspectFilter: "major" });
  assert.ok(
    biModel.aspects.some((a) => a.a.name === "Jupiter" && a.b.name === "Ascendant" && a.aspectName === "Conjunction"),
    "Bi-Wheel must detect transits to Natal Ascendant"
  );

  // 4. Polar latitude (78° N Svalbard) computes safely with zero NaN
  const polarSky = makeLiveSkyState("2026-12-22", "12:00:00", 78.2232, 15.6267);
  const polarModel = buildNatalWheelModel({ natalChart: rowanChart, skyState: polarSky, ringMode: "live", latDeg: 78.2232 });
  const polarSvg = renderNatalWheelSvg(polarModel);
  assert.equal(/\bNaN\b|\bundefined\b/.test(polarSvg), false, "Polar latitude wheel SVG must never contain NaN");

  // 5. SSOT imports + theme preview sync in app.js
  assert.ok(WHEEL_JS.includes("findCompassAspectForDelta"), "natal-wheel-view.js must delegate aspect evaluation to compass-engine.js");
  assert.ok(WHEEL_JS.includes("ZODIAC_PATHS_24"), "natal-wheel-view.js must import ZODIAC_PATHS_24 from esoteric-glyphs.js");
  assert.ok(APP_SRC.includes("themePreviewPresetId || activePresetId"), "app.js must sync wheel palette during locked theme previews");
});

test("Layer 2 Red-Team Regression Guards: 12-body super-stellium, DSC/IC conjunctions, null natalChart fallback, Noon-Chart birth-sky guard & full all-aspect parity", () => {
  // 1. Dense 12-body super-stellium spreads cleanly without collapsing below 8° pairwise gap
  const superStellium = Array.from({ length: 12 }, (_, i) => ({
    id: `natal:B${i}`,
    name: `B${i}`,
    eclLonDeg: 100 + i * 0.15,
  }));
  const spread12 = spreadWheelAngles(superStellium, 12.2, 18.0);
  const sorted12 = [...spread12].sort((a, b) => a.displayLon - b.displayLon);
  let minGap12 = Infinity;
  for (let i = 0; i < sorted12.length; i += 1) {
    const a = sorted12[i].displayLon;
    const b = sorted12[(i + 1) % sorted12.length].displayLon + (i === sorted12.length - 1 ? 360 : 0);
    minGap12 = Math.min(minGap12, b - a);
  }
  assert.ok(minGap12 >= 8.0, `12-body super-stellium min display gap (${minGap12.toFixed(2)}°) must stay >= 8°`);

  // 2. DSC & IC conjunctions are emitted (never dead endpoints!)
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const rowanBaseModel = buildNatalWheelModel({ natalChart: rowanChart, ringMode: "natal" });
  const dscLon = rowanBaseModel.angles.dsc.eclLonDeg;
  const icLon = rowanBaseModel.angles.ic.eclLonDeg;
  const dscIcSky = {
    timeState: computeTimeState("2026-12-22", "12:00:00", "+00:00", 0),
    latDeg: 47.6,
    planets: [
      { name: "Sun", entityIndex: 100, eclLonDeg: dscLon, visible: true, isRetrograde: false },
      { name: "Mars", entityIndex: 104, eclLonDeg: icLon, visible: true, isRetrograde: false },
    ],
  };
  const dscIcModel = buildNatalWheelModel({ natalChart: rowanChart, skyState: dscIcSky, ringMode: "biwheel", aspectFilter: "major" });
  assert.ok(
    dscIcModel.aspects.some((a) => a.a.name === "Sun" && a.b.name === "Descendant" && a.aspectName === "Conjunction"),
    "Bi-Wheel must detect exact Conjunction to Natal Descendant"
  );
  assert.ok(
    dscIcModel.aspects.some((a) => a.a.name === "Mars" && a.b.name === "IC" && a.aspectName === "Conjunction"),
    "Bi-Wheel must detect exact Conjunction to Natal IC"
  );

  // 3. Null natalChart in "natal" mode falls back cleanly to "live" instead of rendering a blank wheel
  const liveSky = makeLiveSkyState("2026-12-22", "12:00:00", 20.7984, -156.3319);
  const nullNatalModel = buildNatalWheelModel({ natalChart: null, skyState: liveSky, ringMode: "natal" });
  assert.equal(nullNatalModel.ringMode, "live", "Null natalChart in natal mode must fall back cleanly to live");
  assert.ok(nullNatalModel.innerBodies.length >= 10, "Fallback live model must populate innerBodies");

  // 4. Kenji Noon Chart with isBirthSkyState=true NEVER fabricates live angles/houses
  const kenjiChart = computeBirthChart(SHOWCASE_PERSONAS.kenji);
  const kenjiNoonLive = buildNatalWheelModel({
    natalChart: kenjiChart,
    skyState: liveSky,
    ringMode: "live",
    isBirthSkyState: true,
  });
  assert.equal(kenjiNoonLive.hasHouses, false, "Noon Chart birth skyState must NEVER fabricate houses");
  assert.equal(kenjiNoonLive.angles, null, "Noon Chart birth skyState must NEVER fabricate angles");
  assert.equal(kenjiNoonLive.timeUnknown, true, "Noon Chart birth skyState must preserve timeUnknown=true");

  // 5. Bi-Wheel "all" mode does not silently truncate at 64 aspects when real aspects exceed 64
  const rowanBiAll = buildNatalWheelModel({
    natalChart: rowanChart,
    skyState: liveSky,
    ringMode: "biwheel",
    aspectFilter: "all",
  });
  assert.ok(rowanBiAll.aspects.length > 64, `Bi-Wheel all-aspects (${rowanBiAll.aspects.length}) must not silently truncate at 64`);

  // 6. Integration guards: true live sky in BIRTH mode, standalone-only wheel view (cancels out sky map), live placement honesty
  assert.ok(APP_SRC.includes("resolveTrueLiveSkyStateForWheel"), "app.js must supply true live sky state even in BIRTH mode");
  assert.ok(APP_SRC.includes('setAppView(appView === "wheel" ? "sky" : "wheel")'), "app.js must toggle dedicated standalone Wheel View cleanly");
  assert.ok(APP_SRC.includes('appView !== "sky" && appView !== "wheel"'), "onGlobalAspectClick must preserve Wheel View");
  assert.ok(STEARNS_SRC.includes("isLiveCtx"), "stearns-margins.js must render honest live placement readings for live nodes/angles");
});

test("Layer 3 QA Tier 2 Regression Guards: 0° wraparound Jacobi spread, >= 19px conjunction badge separation, StateBus snapshot/SYNC_ALL, top-pass angle tags & 60fps BIRTH-mode guard", () => {
  // 1. 12 identical bodies at exact 0.0° spread cleanly with ZERO 0°/360° wraparound collapse!
  const zeroCluster = Array.from({ length: 12 }, (_, i) => ({
    id: `natal:Z${i}`,
    name: `Z${i}`,
    eclLonDeg: 0,
  }));
  const spreadZero = spreadWheelAngles(zeroCluster, 12.2, 18.0);
  const sortedZero = [...spreadZero].sort((a, b) => a.displayLon - b.displayLon);
  let minZeroGap = Infinity;
  for (let i = 0; i < sortedZero.length; i += 1) {
    const a = sortedZero[i].displayLon;
    const b = sortedZero[(i + 1) % sortedZero.length].displayLon + (i === sortedZero.length - 1 ? 360 : 0);
    minZeroGap = Math.min(minZeroGap, b - a);
  }
  assert.ok(minZeroGap >= 8.0, `12 identical bodies at 0° must not collapse across 0°/360° (minGap=${minZeroGap.toFixed(3)}°)`);

  // 2. Conjunction badges on dense Rowan Bi-Wheel have >= 19px Euclidean center-to-center spacing (ZERO 0.0px stacking!)
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const liveSky = makeLiveSkyState("2026-12-22", "12:00:00", 20.7984, -156.3319);
  const rowanBi = buildNatalWheelModel({ natalChart: rowanChart, skyState: liveSky, ringMode: "biwheel", aspectFilter: "major" });
  const biSvg = renderNatalWheelSvg(rowanBi);
  const conjCenters = [...biSvg.matchAll(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="9\.8" class="nw-conj-badge-well"/g)]
    .map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
  for (let i = 0; i < conjCenters.length; i += 1) {
    for (let j = i + 1; j < conjCenters.length; j += 1) {
      const d = Math.hypot(conjCenters[i].x - conjCenters[j].x, conjCenters[i].y - conjCenters[j].y);
      assert.ok(d >= 18.5, `Conjunction badges ${i} & ${j} overlap too closely (${d.toFixed(2)}px < 18.5px)`);
    }
  }

  // 3. Overlay angle tags render in top pass AFTER planet medallions so glyphs never slice ASC/DSC/MC/IC
  const overlaySvg = renderNatalWheelSvg(buildNatalWheelModel({ natalChart: rowanChart, skyState: liveSky, ringMode: "biwheel", overlayMode: true }));
  const planetsOuterIdx = overlaySvg.indexOf('class="nw-planets-outer"');
  const angleTopIdx = overlaySvg.indexOf('class="nw-angle-tags-top"');
  assert.ok(planetsOuterIdx > 0 && angleTopIdx > planetsOuterIdx, "nw-angle-tags-top must render AFTER nw-planets-outer");

  // 4. StateBus exposes natalWheel in getSyncedStateSnapshot() and accepts it in SYNC_ALL
  const bus = createHeavensStateBus({ activeView: "sky" });
  bus.dispatch(ACTION_TYPES.SYNC_ALL, {
    activeView: "wheel",
    natalWheel: { visible: true, overlayMode: false, ringMode: "biwheel", aspectFilter: "flow", aspectCount: 18 },
  });
  const snap = bus.getSyncedStateSnapshot();
  assert.equal(snap.natalWheel?.visible, true, "getSyncedStateSnapshot() must include natalWheel.visible");
  assert.equal(snap.natalWheel?.aspectFilter, "flow", "SYNC_ALL must update state.natalWheel");

  // 5. 60fps loop (syncLiveReadingInstruments) uses resolveTrueLiveSkyStateForWheel() (zero raw currentSkyState leak!)
  const syncLoopIdx = APP_SRC.indexOf("function syncLiveReadingInstruments");
  assert.ok(syncLoopIdx > 0);
  const syncLoopSnippet = APP_SRC.slice(syncLoopIdx, syncLoopIdx + 3200);
  assert.ok(syncLoopSnippet.includes("resolveTrueLiveSkyStateForWheel()"), "syncLiveReadingInstruments must use resolveTrueLiveSkyStateForWheel()");
  assert.equal(syncLoopSnippet.includes("skyState: currentSkyState,\n        presetId"), false, "syncLiveReadingInstruments must NOT feed raw currentSkyState to wheel");
});

test("Layer 4 Red-Team 2 Regression Guards: minor aspects in ASPECT_EXPLAINERS, live transit epoch lock, zero blackout on stale selection, off-center opposition badges & paper-only WebGL mode", () => {
  // 1. Law 1 & Law 4: All 5 minor aspects exist in ASPECT_EXPLAINERS with exact degrees (NEVER falsified as 0° Conjunction!)
  for (const [name, expectedDeg] of [
    ["Semi-Sextile", 30],
    ["Semi-Square", 45],
    ["Quintile", 72],
    ["Sesquiquadrate", 135],
    ["Quincunx", 150],
  ]) {
    assert.equal(ASPECT_EXPLAINERS[name]?.angleDeg, expectedDeg, `ASPECT_EXPLAINERS.${name} must be ${expectedDeg}°`);
  }

  // 2. Clicking a minor transit aspect (e.g. Quincunx 150°) OR live transit while skyState is birth-epoch keeps exact angle & live epoch
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  const birthSky = makeLiveSkyState(SHOWCASE_PERSONAS.rowan.dateStr, SHOWCASE_PERSONAS.rowan.timeStr, SHOWCASE_PERSONAS.rowan.latDeg, SHOWCASE_PERSONAS.rowan.lonDeg);
  const minorReading = buildTransparentTransitReading(
    {
      kind: "transit_aspect",
      isTransit: true,
      transitBodyName: "South Node",
      transitLonDeg: 141.8,
      transitSign: "Leo",
      transitDegFormatted: "21°48'",
      natalBodyName: "Uranus",
      aspectName: "Quincunx",
      angleDeg: 150,
      orbDeg: 0.4,
    },
    rowanChart,
    birthSky
  );
  assert.ok(minorReading.headline.includes("(150°)"), `Minor aspect headline must show 150°, got: ${minorReading.headline}`);
  assert.equal(minorReading.headline.includes("(0°)"), false, "Minor aspect must NEVER fall back to 0°");
  assert.ok(/Leo/i.test(minorReading.howDerived), `Live South Node must report its real Leo degree, got: ${minorReading.howDerived}`);
  assert.equal(/At the moment of your birth/i.test(minorReading.howDerived), false, "Explicit isTransit=true hit must NEVER be rewritten as birth-epoch");

  // 3. Stale selectedAspectId or selectedBodyId after filter/mode switch NEVER dims 100% of planets/chords (zero blackout!)
  const liveSky = makeLiveSkyState("2026-12-22", "12:00:00", 20.7984, -156.3319);
  const staleFilterModel = buildNatalWheelModel({
    natalChart: rowanChart,
    skyState: liveSky,
    ringMode: "biwheel",
    aspectFilter: "flow",
    selectedAspectId: "live:Mars__square__natal:Sun", // Filtered out by "flow"!
  });
  const staleFilterSvg = renderNatalWheelSvg(staleFilterModel);
  assert.equal(staleFilterSvg.includes("nw-planet-node--natal is-dimmed"), false, "Stale filtered-out selectedAspectId must NEVER dim planets");

  // 4. Opposition midpoint badges stay strictly outside the r=22 center rose (>= 34px from 500,500) & >= 18px apart from all other badges
  const biSvg = renderNatalWheelSvg(buildNatalWheelModel({ natalChart: rowanChart, skyState: liveSky, ringMode: "biwheel", aspectFilter: "major" }));
  const midBadges = [...biSvg.matchAll(/class="nw-chord-badge[^"]*" transform="translate\(([0-9.]+), ([0-9.]+)\)"/g)]
    .map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
  for (const b of midBadges) {
    const rCenter = Math.hypot(b.x - 500, b.y - 500);
    assert.ok(rCenter >= 34, `Aspect badge at (${b.x},${b.y}) sits behind center rose (r=${rCenter.toFixed(1)}px < 34px)`);
  }
  for (let i = 0; i < midBadges.length; i += 1) {
    for (let j = i + 1; j < midBadges.length; j += 1) {
      const d = Math.hypot(midBadges[i].x - midBadges[j].x, midBadges[i].y - midBadges[j].y);
      assert.ok(d >= 18.5, `Aspect badges ${i} & ${j} overlap (${d.toFixed(1)}px < 18.5px)`);
    }
  }

  // 5. No flat r=690 halo blob in standalone SVG; engine.setWheelViewPaperOnly wired in app.js
  assert.equal(biSvg.includes("nw-standalone-paper-halo"), false, "Standalone wheel must sit directly on genuine WebGL cotton-rag paper without flat halo blob");
  assert.ok(APP_SRC.includes("setWheelViewPaperOnly"), "app.js must toggle engine.setWheelViewPaperOnly in Standalone Wheel View");
});

test("Compact Nestable Wheel-Only Symbol Key, Enlarged Icons, Visibility Toggle & Sky<->Wheel Placement Parity", () => {
  // 1. Symbol Key contains all 12 canonical bodies, 4 zodiac elements, rings, aspects & nestable <details> groups
  const keyHtml = renderNatalWheelSymbolKeyHtml({ isLightPaper: false, selectedBodyName: "Sun" });
  assert.equal(WHEEL_SYMBOL_KEY_BODIES.length, 12);
  assert.equal(WHEEL_SYMBOL_KEY_ELEMENTS.length, 4);
  for (const b of WHEEL_SYMBOL_KEY_BODIES) {
    assert.ok(keyHtml.includes(`data-nw-key-body="${b.name}"`), `Symbol key missing ${b.name}`);
  }
  for (const el of ["Fire", "Earth", "Air", "Water"]) {
    assert.ok(keyHtml.includes(el), `Symbol key missing element ${el}`);
  }
  assert.ok(keyHtml.includes('class="nw-key-group" data-nw-key-group="bodies" open'), "Planets group should be nestable");
  assert.ok(keyHtml.includes('class="nw-key-group" data-nw-key-group="elements"'), "Zodiac Colors group should be nestable");
  assert.ok(keyHtml.includes('class="nw-key-group" data-nw-key-group="aspects"'), "Aspects group should be nestable");
  assert.ok(WHEEL_CSS.includes("body:not(.is-wheel-view) .nw-symbol-key"), "Symbol key must strictly hide outside Wheel View");

  // 2. Exact < 0.001° placement parity between Sky planets & Wheel live bodies across BOTH today and custom paused date
  const rowanChart = computeBirthChart(SHOWCASE_PERSONAS.rowan);
  for (const [dateStr, timeStr] of [["2026-12-22", "18:30:00"], ["2026-12-29", "04:15:00"]]) {
    const sky = makeLiveSkyState(dateStr, timeStr, 20.7984, -156.3319);
    const wheel = buildNatalWheelModel({ natalChart: rowanChart, skyState: sky, ringMode: "biwheel" });
    for (const p of sky.planets) {
      const wb = wheel.outerBodies.find((b) => b.name === p.name);
      assert.ok(wb, `Wheel missing live ${p.name} for ${dateStr} ${timeStr}`);
      const diff = Math.abs(((wb.eclLonDeg - p.eclLonDeg + 540) % 360) - 180);
      assert.ok(diff < 0.001, `${p.name} Sky vs Wheel longitude drift ${diff.toFixed(5)}° exceeds 0.001°`);
      assert.equal(wb.signName, lonToTropicalSignParts(p.eclLonDeg)?.sign?.name, `${p.name} sign mismatch between Sky and Wheel`);
    }
  }

  // 3. Visibility toggle & paused-canvas guards in engine.js and app.js
  const engineSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/render/engine.js"), "utf8");
  const suppIdx = engineSrc.indexOf("function setPlanetsSuppressed");
  assert.ok(suppIdx > 0 && engineSrc.slice(suppIdx, suppIdx + 600).includes("renderOnce(0)"), "setPlanetsSuppressed must call renderOnce(0)");
  const clearIdx = engineSrc.indexOf("function clearSkyDemo()");
  assert.ok(clearIdx > 0 && engineSrc.slice(clearIdx, clearIdx + 240).includes("renderOnce(0)"), "clearSkyDemo must call renderOnce(0)");
  assert.ok(APP_SRC.includes("wasInWheel ? true :"), "Clicking Planets/Natal from Wheel View must return to Sky with layer visible");
});
