import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { computeBirthChart, SHOWCASE_PERSONAS } from "../src/ephemeris/astrology.js";
import {
  evaluateCompassMeasurement,
  normalizeCanonicalBodyName,
  normalizeCanonicalTargetId,
} from "../src/ephemeris/compass-engine.js";
import {
  computeSkyState,
  computeTimeState,
  dateToJdUtc,
  jdUtcToIsoTimestamp,
  jdUtcToLocalParts,
  parseTzOffsetMin,
} from "../src/ephemeris/ephemeris.js";
import { computeVerifiedTruthSnapshot } from "../src/ephemeris/truth-engine.js";
import { buildHonestSheetFrameSpec } from "../src/layout/frame-geometry.js";
import { svgAspectGeometryWheel } from "../src/ui/aspect-geometry-inset.js";
import {
  DESKTOP_THEME_CATALOG,
  renderCompassCrossSectionSvg,
} from "../src/ui/desktop-instruments.js";
import {
  buildNatalWheelModel,
  createNatalWheelController,
} from "../src/ui/natal-wheel-view.js";
import {
  ACTION_TYPES,
  SURFACE_NAMES,
  createHeavensStateBus,
} from "../src/ui/state-bus.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");

function loadCatalogs() {
  const meta = JSON.parse(fs.readFileSync(path.join(HEAVENS_DIR, "data", "sky_meta.json"), "utf8"));
  return {
    meta,
    constellations: meta.constellations || [],
    constellationByEntity: new Map((meta.constellations || []).map((c) => [c.entityIndex, c])),
    constellationByCode: new Map((meta.constellations || []).map((c) => [String(c.iauCode).toLowerCase(), c])),
  };
}

function listJsFilesRecursive(dirPath) {
  const files = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) files.push(...listJsFilesRecursive(full));
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(full);
  }
  return files;
}

const CATALOGS = loadCatalogs();

// =============================================================================
// 1. P0-2: 60-Minute Birth-Timestamp Round-Trip via Real Production Converters
// =============================================================================
test("P0-2: real production JD-to-local/ISO converters have 0/60 off-by-one errors and zero unrounded JD*86400000 calls remain in heavens/src", () => {
  const epochs = [
    { dateStr: "1988-09-14", tzOffsetStr: "-06:00", hour: 8, latDeg: 39.7392, lonDeg: -104.9903, label: "Denver MDT (-360m)" },
    { dateStr: "1995-03-21", tzOffsetStr: "-08:00", hour: 19, latDeg: 34.0522, lonDeg: -118.2437, label: "Los Angeles PST (-480m)" },
    { dateStr: "1992-11-08", tzOffsetStr: "+05:30", hour: 6, latDeg: 19.076, lonDeg: 72.8777, label: "Mumbai IST (+330m)" },
    { dateStr: "2003-07-29", tzOffsetStr: "+05:45", hour: 18, latDeg: 27.7172, lonDeg: 85.324, label: "Kathmandu NPT (+345m)" },
  ];

  for (const ep of epochs) {
    const tzOffsetMin = parseTzOffsetMin(ep.tzOffsetStr);
    const [expYear, expMonth, expDay] = ep.dateStr.split("-").map(Number);

    for (let m = 0; m < 60; m++) {
      const timeStr = `${String(ep.hour).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
      const jdUtc = dateToJdUtc(ep.dateStr, timeStr, ep.tzOffsetStr);

      // 1. Real exported ephemeris.js local wall-clock converter
      const parts = jdUtcToLocalParts(jdUtc, tzOffsetMin);
      assert.ok(parts, `${ep.label} min=${m} jdUtcToLocalParts returned null`);
      assert.equal(parts.year, expYear, `${ep.label} min=${m} year mismatch`);
      assert.equal(parts.month, expMonth, `${ep.label} min=${m} month mismatch`);
      assert.equal(parts.day, expDay, `${ep.label} min=${m} day mismatch`);
      assert.equal(parts.hour, ep.hour, `${ep.label} min=${m} hour mismatch`);
      assert.equal(parts.minute, m, `${ep.label} min=${m} minute off-by-one`);
      assert.equal(parts.second, 0, `${ep.label} min=${m} second drift`);
      assert.equal(parts.dateStr, ep.dateStr, `${ep.label} min=${m} dateStr mismatch`);
      assert.equal(parts.timeStr, timeStr, `${ep.label} min=${m} timeStr mismatch`);

      // 2. Real exported ephemeris.js ISO UTC converter & computeTimeState round-trip
      const isoUtc = jdUtcToIsoTimestamp(jdUtc);
      assert.ok(isoUtc && isoUtc.endsWith("Z"), `${ep.label} min=${m} jdUtcToIsoTimestamp invalid`);
      const tsFromJd = computeTimeState({ jdUtc, tzOffsetStr: ep.tzOffsetStr, lonDeg: ep.lonDeg });
      assert.equal(
        tsFromJd.datetimeLocal.slice(0, 19),
        `${ep.dateStr}T${timeStr}`,
        `${ep.label} min=${m} computeTimeState({jdUtc}) local minute drift`
      );
      assert.equal(tsFromJd.datetimeUtc, isoUtc, `${ep.label} min=${m} computeTimeState vs jdUtcToIsoTimestamp drift`);

      // 3. Real astrology.js & truth-engine.js round-trip on boundary minutes
      if (m === 0 || m === 17 || m === 59) {
        const chart = computeBirthChart(
          {
            dateStr: ep.dateStr,
            timeStr,
            tzOffsetStr: ep.tzOffsetStr,
            latDeg: ep.latDeg,
            lonDeg: ep.lonDeg,
          },
          CATALOGS
        );
        assert.ok(Math.abs(chart.timeState.jdUtc - jdUtc) < 1e-10, `${ep.label} min=${m} computeBirthChart jdUtc drift`);
        const snap = computeVerifiedTruthSnapshot({
          birthProfile: {
            firstName: "Audit",
            label: ep.label,
            dateStr: ep.dateStr,
            timeStr,
            tzOffsetStr: ep.tzOffsetStr,
            latDeg: ep.latDeg,
            lonDeg: ep.lonDeg,
          },
          observationDate: isoUtc,
          latDeg: ep.latDeg,
          lonDeg: ep.lonDeg,
          tzOffsetStr: ep.tzOffsetStr,
          catalogs: CATALOGS,
        });
        assert.ok(Math.abs(snap.observation.jdUtc - jdUtc) < 1e-10, `${ep.label} min=${m} truth-engine jdUtc drift`);
        assert.equal(snap.skyState.timeState.datetimeUtc, isoUtc, `${ep.label} min=${m} truth-engine datetimeUtc drift`);
      }
    }
  }

  // 4. Static scan: ZERO unrounded `(jd - 2440587.5) * 86400000` / `(jd - UNIX_EPOCH_JD) * MS_PER_DAY` across heavens/src/**/*.js
  const jdToMsRe = /\(\s*[^()\n]+-\s*(?:2440587\.5|UNIX_EPOCH_JD)\s*\)\s*\*\s*(?:86400000(?:\.0)?|DAY_MS|MS_PER_DAY)/;
  const allSrcFiles = listJsFilesRecursive(path.join(HEAVENS_DIR, "src"));
  for (const absPath of allSrcFiles) {
    const rel = path.relative(HEAVENS_DIR, absPath).replace(/\\/g, "/");
    const lines = fs.readFileSync(absPath, "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(?:\/\*|\*|\/\/)/.test(line)) continue;
      if (jdToMsRe.test(line)) {
        assert.ok(
          /Math\.round\s*\(/.test(line),
          `Unrounded JD-to-ms conversion detected at ${rel}:${i + 1}: ${line.trim()}`
        );
      }
    }
  }
});

// =============================================================================
// 2. P1-3: Natal Aspect Parity Across 6 Unseen Non-Showcase Real-World Charts
// =============================================================================
test("P1-3: computeBirthChart().natalAspects and buildNatalWheelModel(natal/major).aspects match 1:1 across 6 unseen real-world charts", () => {
  const unseenCharts = [
    {
      label: "Denver, CO (1988)",
      latDeg: 39.7392,
      lonDeg: -104.9903,
      dateStr: "1988-09-14",
      timeStr: "07:42:00",
      tzOffsetStr: "-06:00",
      tzLabel: "MDT",
    },
    {
      label: "Cairo, Egypt (2000 0° Aries Equinox Cusp)",
      latDeg: 30.0444,
      lonDeg: 31.2357,
      dateStr: "2000-03-20",
      timeStr: "09:35:00",
      tzOffsetStr: "+02:00",
      tzLabel: "EET",
    },
    {
      label: "Reykjavik, Iceland (64°N High Latitude)",
      latDeg: 64.1466,
      lonDeg: -21.9426,
      dateStr: "1984-12-21",
      timeStr: "14:18:00",
      tzOffsetStr: "+00:00",
      tzLabel: "GMT",
    },
    {
      label: "Buenos Aires, Argentina (Southern Hemisphere)",
      latDeg: -34.6037,
      lonDeg: -58.3816,
      dateStr: "1997-05-03",
      timeStr: "21:15:00",
      tzOffsetStr: "-03:00",
      tzLabel: "ART",
    },
    {
      label: "Mumbai, India (+05:30 Half-Hour TZ)",
      latDeg: 19.076,
      lonDeg: 72.8777,
      dateStr: "1992-11-08",
      timeStr: "06:05:00",
      tzOffsetStr: "+05:30",
      tzLabel: "IST",
    },
    {
      label: "Kathmandu, Nepal (+05:45 Quarter-Hour TZ)",
      latDeg: 27.7172,
      lonDeg: 85.324,
      dateStr: "2003-07-29",
      timeStr: "18:22:00",
      tzOffsetStr: "+05:45",
      tzLabel: "NPT",
    },
  ];

  const aspectSignature = (aName, bName, aspectName) => {
    const pair = [normalizeCanonicalBodyName(aName), normalizeCanonicalBodyName(bName)].sort();
    return `${pair[0]}|${pair[1]}::${String(aspectName || "").trim()}`;
  };

  for (const profile of unseenCharts) {
    const natalChart = computeBirthChart(profile, CATALOGS);
    const wheelModel = buildNatalWheelModel({
      natalChart,
      ringMode: "natal",
      aspectFilter: "major",
    });

    assert.equal(
      natalChart.natalAspects.length,
      wheelModel.aspects.length,
      `${profile.label}: computeBirthChart (${natalChart.natalAspects.length}) vs wheel (${wheelModel.aspects.length}) count mismatch`
    );

    const chartSigs = natalChart.natalAspects
      .map((a) => aspectSignature(a.bodyA, a.bodyB, a.aspectName))
      .sort();
    const wheelSigs = wheelModel.aspects
      .map((a) => aspectSignature(a.a?.name, a.b?.name, a.aspectName))
      .sort();

    assert.deepEqual(
      wheelSigs,
      chartSigs,
      `${profile.label}: natal aspect sets diverged between astrology.js and natal-wheel-view.js`
    );
  }
});

// =============================================================================
// 3. P0-5 & P1-2: Aspect-Geometry-Inset Law 3 & Single-Natal Role Honesty
// =============================================================================
test("P0-5 & P1-2: svgAspectGeometryWheel never misclassifies 76°/104°/Live Sky Angle, resolves 72° Quintile, and tags single Natal placements accurately", () => {
  const svg76 = svgAspectGeometryWheel({
    transitBody: "Venus",
    transitLonDeg: 10,
    natalBodyKey: "Mars",
    natalLabel: "Natal Mars",
    natalLonDeg: 86,
    aspectName: "Live Sky Angle",
    angleDeg: 76,
  });
  assert.equal(/Sextile|Square|Trine|Conjunction|Opposition/i.test(svg76), false, "76° Live Sky Angle must NEVER be classified as Sextile/Square");

  const svg104 = svgAspectGeometryWheel({
    transitBody: "Jupiter",
    transitLonDeg: 10,
    natalBodyKey: "Saturn",
    natalLabel: "Natal Saturn",
    natalLonDeg: 114,
    aspectName: "Live Sky Angle",
    angleDeg: 104,
  });
  assert.equal(/Sextile|Square|Trine|Conjunction|Opposition/i.test(svg104), false, "104° Live Sky Angle must NEVER be classified as Square/Trine");

  const svg72 = svgAspectGeometryWheel({
    transitBody: "Sun",
    transitLonDeg: 10,
    natalBodyKey: "Mercury",
    natalLabel: "Natal Mercury",
    natalLonDeg: 82,
    angleDeg: 72,
  });
  assert.match(svg72, /Quintile/i, "72° ecliptic separation must genuinely resolve to Quintile");

  // Single Natal placement via transit slot with isNatal: true
  const singleNatalA = svgAspectGeometryWheel({
    transitBody: "Saturn",
    transitLonDeg: 315.4,
    transitSign: "Aquarius",
    isNatal: true,
    kind: "natal",
  });
  assert.match(singleNatalA, /data-agi-single-role="natal"/, "Single natal placement must emit data-agi-single-role=\"natal\"");
  assert.equal(singleNatalA.includes('data-agi-transit-body="Sun"'), false, "Single natal Saturn must NEVER fabricate data-agi-transit-body=\"Sun\"");

  // Single Natal placement via natal slot only (transitLonDeg: null)
  const singleNatalB = svgAspectGeometryWheel({
    natalBodyKey: "Moon",
    natalLabel: "Natal Moon",
    natalLonDeg: 162.5,
    natalSign: "Virgo",
    isNatal: true,
  });
  assert.match(singleNatalB, /data-agi-single-role="natal"/, "Natal-slot-only placement must emit data-agi-single-role=\"natal\"");
  assert.equal(singleNatalB.includes('data-agi-transit-body="Sun"'), false, "Single natal Moon must NEVER fabricate data-agi-transit-body=\"Sun\"");
});

// =============================================================================
// 4. P1-4: Canonical Body Name & Target ID Normalization
// =============================================================================
test("P1-4: normalizeCanonicalBodyName and normalizeCanonicalTargetId normalize node/angle aliases cleanly", () => {
  const bodyCases = [
    ["NorthNode", "North Node"],
    ["true_node", "North Node"],
    ["SouthNode", "South Node"],
    ["ImumCoeli", "IC"],
    ["MediumCoeli", "Midheaven"],
    ["MC", "Midheaven"],
    ["ASC", "Ascendant"],
    ["DSC", "Descendant"],
  ];

  for (const [input, expected] of bodyCases) {
    assert.equal(
      normalizeCanonicalBodyName(input),
      expected,
      `normalizeCanonicalBodyName("${input}") expected "${expected}"`
    );
  }

  assert.equal(normalizeCanonicalTargetId("natal:NorthNode"), "natal:North Node");
  assert.equal(normalizeCanonicalTargetId("SouthNode", "natal"), "natal:South Node");
  assert.equal(normalizeCanonicalTargetId("ImumCoeli", "natal"), "natal:IC");
  assert.equal(normalizeCanonicalTargetId("true_node", "live"), "live:North Node");
  assert.equal(normalizeCanonicalTargetId("MC", "natal"), "natal:Midheaven");
  assert.equal(normalizeCanonicalTargetId("ASC", "natal"), "natal:Ascendant");
  assert.equal(normalizeCanonicalTargetId("DSC", "natal"), "natal:Descendant");
  assert.equal(normalizeCanonicalTargetId("constellation:Her"), "constellation:Her");
});

// =============================================================================
// 5. P0-3 & P2-1: Honest StateBus Sync, Chronometer Init & Atomic Compass/Profile
// =============================================================================
test("P0-3 & P2-1: stateBus reports truthful sync status, initializes chronometer, and preserves Compass atomically on SET_PROFILE", () => {
  const skyState = computeSkyState(
    {
      latDeg: 39.7392,
      lonDeg: -104.9903,
      dateStr: "2026-12-13",
      timeStr: "21:11:15",
      tzOffsetStr: "-07:00",
    },
    CATALOGS
  );

  const bus = createHeavensStateBus({
    activeProfile: SHOWCASE_PERSONAS.rowan,
    activePersonaId: "rowan",
    observationDate: "2026-12-14T04:11:15Z",
    skyState,
  });

  // 1. Chronometer initialized cleanly from observationDate & skyState
  const initSnap = bus.getSyncedStateSnapshot();
  assert.equal(initSnap.chronometer.isoUtc, "2026-12-14T04:11:15Z");
  assert.ok(Number.isFinite(initSnap.chronometer.jdUtc), "chronometer.jdUtc must be finite at init");
  assert.equal(initSnap.allSurfacesSynced, false, "0 subscribers MUST yield allSurfacesSynced === false");

  // 2. Partial subscribers (5/6) still honestly report allSurfacesSynced === false
  const unsubs = [];
  for (const name of SURFACE_NAMES.slice(0, 5)) {
    unsubs.push(bus.subscribeSurface(name, () => {}));
  }
  bus.dispatch(ACTION_TYPES.SET_MODE, { activeMode: "local" });
  assert.equal(bus.getSyncedStateSnapshot().allSurfacesSynced, false, "5/6 subscribers MUST yield allSurfacesSynced === false");

  // 3. All 6 subscribers attached -> allSurfacesSynced === true after dispatch
  unsubs.push(bus.subscribeSurface(SURFACE_NAMES[5], () => {}));
  bus.dispatch(ACTION_TYPES.SET_MODE, { activeMode: "local" });
  assert.equal(bus.getSyncedStateSnapshot().allSurfacesSynced, true, "6/6 healthy subscribers must yield allSurfacesSynced === true");

  // 4. Throwing subscriber honestly invalidates sync
  const throwingUnsub = bus.subscribeSurface("brassCompass", () => {
    throw new Error("Simulated surface render failure");
  });
  bus.dispatch(ACTION_TYPES.SET_MODE, { activeMode: "local" });
  assert.equal(bus.getSyncedStateSnapshot().allSurfacesSynced, false, "Throwing surface subscriber must mark allSurfacesSynced === false");
  throwingUnsub();

  // 5. Atomic SET_PROFILE with preserveCompass: true keeps Compass active without nulling compassState.active
  const venus = skyState.planets.find((p) => p.name === "Venus");
  const mars = skyState.planets.find((p) => p.name === "Mars");
  const ptVenus = { kind: "planet", label: "Live Venus", bodyName: "Venus", entityIndex: venus.entityIndex, vec: venus.j2000Vec, eclLonDeg: venus.eclLonDeg };
  const ptMars = { kind: "planet", label: "Live Mars", bodyName: "Mars", entityIndex: mars.entityIndex, vec: mars.j2000Vec, eclLonDeg: mars.eclLonDeg };
  const meas = evaluateCompassMeasurement(ptVenus, ptMars, { skyMatrix: skyState.skyMatrix, catalogs: CATALOGS });

  bus.dispatch(ACTION_TYPES.UPDATE_COMPASS, { active: true, anchorA: ptVenus, anchorB: ptMars, measurement: meas });
  assert.equal(bus.getSyncedStateSnapshot().compassState.active, true);

  bus.dispatch(ACTION_TYPES.SET_PROFILE, {
    profile: SHOWCASE_PERSONAS.elena,
    activePersonaId: "elena",
    preserveCompass: true,
  });
  const afterProfile = bus.getSyncedStateSnapshot();
  assert.equal(afterProfile.allSurfacesSynced, true);
  assert.equal(afterProfile.activePersonaId, "elena");
  assert.equal(afterProfile.compassState.active, true, "SET_PROFILE with preserveCompass must keep compassState.active === true");
  assert.equal(afterProfile.surfaces.brassCompass.active, true);

  for (const unsub of unsubs) unsub();

  // 6. Boot chronometer hydration WITHOUT initial skyState + Birth Mode kicker/date/location switch
  const bootBus = createHeavensStateBus({
    activeProfile: SHOWCASE_PERSONAS.elena,
    activePersonaId: "elena",
    observationDate: "2026-12-14T04:11:15Z",
    observer: {
      label: "Denver, CO",
      locationName: "Denver, CO",
      latDeg: 39.7392,
      lonDeg: -104.9903,
      tzOffsetStr: "-07:00",
      tzLabel: "MST",
    },
  });
  const bootChrono = bootBus.getState().chronometer;
  assert.ok(Number.isFinite(bootChrono.jdUtc), "chronometer.jdUtc must hydrate on boot even without skyState");
  assert.ok(Number.isFinite(bootChrono.lstDeg), "chronometer.lstDeg must hydrate on boot even without skyState");
  assert.equal(bootChrono.kicker, "LIVE SKY");
  assert.equal(bootChrono.dateIso, "2026-12-13");
  assert.equal(bootChrono.tzLabel, "MST");
  assert.equal(bootChrono.locationLabel, "Denver, CO");
  assert.ok(bootChrono.exactStamp.includes("Dec 13, 2026"), `Expected exactStamp to contain date, got "${bootChrono.exactStamp}"`);

  // Switch to Birth Mode -> chronometer immediately switches to BIRTH SKY & Elena's birth date/location
  bootBus.dispatch(ACTION_TYPES.SET_MODE, { activeMode: "birth" });
  const birthChrono = bootBus.getState().chronometer;
  assert.equal(birthChrono.mode, "birth");
  assert.equal(birthChrono.kicker, "BIRTH SKY");
  assert.equal(birthChrono.dateIso, SHOWCASE_PERSONAS.elena.dateStr);
  assert.ok(Number.isFinite(birthChrono.jdUtc), "Birth Mode chronometer.jdUtc must be finite");
  assert.ok(birthChrono.locationLabel.includes("Denver") || birthChrono.locationLabel === (SHOWCASE_PERSONAS.elena.label || SHOWCASE_PERSONAS.elena.locationName));
});

// =============================================================================
// 6. P0-10: Real natalWheelController.bindStateBus(bus) Reverse Sync
// =============================================================================
test("P0-10: natalWheelController.bindStateBus(bus) syncs planet, aspect, constellation & clear events from stateBus", () => {
  const natalChart = computeBirthChart(SHOWCASE_PERSONAS.rowan, CATALOGS);
  const skyState = computeSkyState(
    {
      latDeg: 39.7392,
      lonDeg: -104.9903,
      dateStr: "2026-12-13",
      timeStr: "21:11:15",
      tzOffsetStr: "-07:00",
    },
    CATALOGS
  );
  const bus = createHeavensStateBus({
    activeProfile: SHOWCASE_PERSONAS.rowan,
    activePersonaId: "rowan",
    natalChart,
    skyState,
  });

  const controller = createNatalWheelController({ mountEl: null });
  assert.equal(typeof controller.bindStateBus, "function", "natalWheelController must expose bindStateBus()");
  assert.equal(typeof controller.syncFromStateBus, "function", "natalWheelController must expose syncFromStateBus()");

  const unbind = controller.bindStateBus(bus);

  // Planet selection syncs live:Jupiter into wheel selection
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: { kind: "planet", id: "Jupiter", name: "Jupiter", eclLonDeg: 146.2, signName: "Leo", isAstrological: true },
  });
  assert.equal(controller.getState().selectedBodyId, "live:Jupiter");
  assert.equal(controller.getState().selectedAspectId, null);

  // Natal selection syncs natal:Moon
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: { kind: "natal", id: "Moon", name: "Moon", eclLonDeg: natalChart.moonSign.eclLonDeg, signName: natalChart.moonSign.name, isAstrological: true },
  });
  assert.equal(controller.getState().selectedBodyId, "natal:Moon");

  // Non-astrological constellation clears stale wheel selection (Law 3)
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: { kind: "constellation", id: "Ori", name: "Orion", entityIndex: 60 },
  });
  assert.equal(controller.getState().selectedBodyId, null);
  assert.equal(controller.getState().selectedAspectId, null);

  // Active aspect syncs selectedAspectId
  bus.dispatch(ACTION_TYPES.SET_ACTIVE_ASPECT, {
    activeAspect: { transitBody: "Venus", natalBody: "Mars", aspectName: "Sextile", angleDeg: 60, orbDeg: 1.2 },
  });
  assert.equal(controller.getState().selectedAspectId, "live:Venus__sextile__natal:Mars");

  // SELECT_TARGET after an aspect chord MUST clear activeAspect & prevent Bi-Wheel chord hijack!
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: { kind: "natal", id: "Sun", name: "Sun", eclLonDeg: natalChart.sunSign.eclLonDeg, signName: natalChart.sunSign.name, isAstrological: true },
  });
  assert.equal(bus.getState().activeAspect, null, "SELECT_TARGET without activeAspect must clear stateBus.activeAspect");
  assert.equal(controller.getState().selectedAspectId, null, "SELECT_TARGET must clear stale selectedAspectId on wheel");
  assert.equal(controller.getState().selectedBodyId, "natal:Sun", "SELECT_TARGET must select natal:Sun without chord hijack");

  // Birth Mode must NEVER overwrite natalWheelController's live skyState or downgrade full profileLabel!
  const fullBirthLabel = "Rowan \u00b7 1995-03-21 \u00b7 Portland, OR";
  controller.updateData({ skyState, profileLabel: fullBirthLabel });
  const birthEpochSky = computeSkyState(
    {
      latDeg: SHOWCASE_PERSONAS.rowan.latDeg,
      lonDeg: SHOWCASE_PERSONAS.rowan.lonDeg,
      dateStr: SHOWCASE_PERSONAS.rowan.dateStr,
      timeStr: SHOWCASE_PERSONAS.rowan.timeStr,
      tzOffsetStr: SHOWCASE_PERSONAS.rowan.tzOffsetStr,
    },
    CATALOGS
  );
  bus.dispatch(ACTION_TYPES.SET_MODE, { activeMode: "birth" });
  bus.dispatch(ACTION_TYPES.SET_SKY_STATE, { skyState: birthEpochSky });
  assert.equal(
    controller.getState().skyState,
    skyState,
    "Birth Mode bus skyState must NEVER overwrite Bi-Wheel live transit skyState"
  );
  assert.equal(
    controller.getState().profileLabel,
    fullBirthLabel,
    "syncFromStateBus must NEVER downgrade full profileLabel to bare firstName"
  );

  // CLEAR_SELECTION clears wheel selection
  bus.dispatch(ACTION_TYPES.CLEAR_SELECTION);
  assert.equal(controller.getState().selectedBodyId, null);
  assert.equal(controller.getState().selectedAspectId, null);

  unbind();
  controller.destroy();
});

// =============================================================================
// 6b. P1-6: Honest Sheet Frame (title_right.chars NEVER fabricates Maui/December)
// =============================================================================
test("P1-6: buildHonestSheetFrameSpec(null) renders '—' in title_right.chars with ZERO Maui/December fabrication", () => {
  const spec = buildHonestSheetFrameSpec(null);
  const titleRight = spec.archedTitle.find((item) => item && item.id === "title_right");
  assert.ok(titleRight, "archedTitle must include title_right");
  assert.equal(titleRight.text, "\u2014");
  const bakedChars = (titleRight.chars || []).map((c) => c.char).join("");
  assert.equal(bakedChars, "\u2014", `title_right.chars must bake "—" only, got "${bakedChars}"`);
  assert.equal(/DECEMBER|2026|MAUI/i.test(bakedChars), false, "title_right.chars must NEVER contain fabricated Maui date");
});

// =============================================================================
// 7. P1-16: Compass Elevation Dome Near-Zenith Label De-Collision
// =============================================================================
test("P1-16: renderCompassCrossSectionSvg keeps +78°/+85°/+90° marker labels strictly clear of +90° ZENITH crown", () => {
  const parseMarkerLabels = (svg) => {
    const labels = [];
    const re = /<text class="cds-marker-label" x="([^"]+)" y="([^"]+)" text-anchor="([^"]+)">([^<]*)<\/text>/g;
    for (const m of svg.matchAll(re)) {
      const x = Number(m[1]);
      const y = Number(m[2]);
      const anchor = m[3];
      const [x0, x1] = anchor === "end" ? [x - 76, x] : [x, x + 76];
      labels.push({ x, y, anchor, x0, x1, text: m[4] });
    }
    return labels;
  };

  const assertClearOfZenithCrown = (svg, caseName) => {
    const labels = parseMarkerLabels(svg);
    assert.ok(labels.length >= 1, `${caseName}: expected at least 1 marker label in SVG`);
    for (const lbl of labels) {
      // "+90° ZENITH" sits at x=160, y=29, text-anchor="middle" (box x=[112,208], y=[19..34], dome apex y=36).
      // Marker baseline y < 52 puts cap-top <= 42 inside the crown zone!
      const horizHitsCrown = Math.min(lbl.x1, 208) > Math.max(lbl.x0, 112);
      assert.equal(
        horizHitsCrown && lbl.y < 52,
        false,
        `${caseName}: label "${lbl.text}" at (x=${lbl.x}, y=${lbl.y}, anchor=${lbl.anchor}) collides with +90° ZENITH crown`
      );
      // Right-edge "ABOVE HORIZON" sits at x=304, y=46, text-anchor="end" (x=[224,306], y=[36..49])
      const horizHitsAbove = Math.min(lbl.x1, 306) > Math.max(lbl.x0, 224);
      assert.equal(
        horizHitsAbove && lbl.y >= 36 && lbl.y <= 52,
        false,
        `${caseName}: label "${lbl.text}" at (x=${lbl.x}, y=${lbl.y}) collides with ABOVE HORIZON`
      );
    }
  };

  // Single +78° Live Uranus near zenith
  const svg78 = renderCompassCrossSectionSvg(
    {
      mode: "single",
      astroA: { horizontal: { altDeg: 78, azDeg: 180 }, kind: "planet" },
    },
    { labelA: "Live Uranus", singleAnchor: true, bearingDeg: 0 }
  );
  assertClearOfZenithCrown(svg78, "Single +78° Live Uranus");

  // Single +90° exact zenith target
  const svg90 = renderCompassCrossSectionSvg(
    {
      mode: "single",
      astroA: { horizontal: { altDeg: 90, azDeg: 0 }, kind: "star" },
    },
    { labelA: "Zenith Star", singleAnchor: true, bearingDeg: 0 }
  );
  assertClearOfZenithCrown(svg90, "Single +90° Zenith");

  // Dual high-altitude pair (+78° Live Uranus vs +74° Natal Sun)
  const svgDualHigh = renderCompassCrossSectionSvg(
    {
      mode: "astrological_aspect",
      sepDeg: 4.2,
      eclDelta: 4.2,
      aspectMatch: { name: "Conjunction", symbol: "☌", angle: 0, orbDeg: 4.2 },
      astroA: { horizontal: { altDeg: 78, azDeg: 175 }, kind: "planet" },
      astroB: { horizontal: { altDeg: 74, azDeg: 195 }, kind: "natal", isNatal: true },
    },
    { labelA: "Live Uranus", labelB: "Natal Sun", bearingDeg: 0 }
  );
  assertClearOfZenithCrown(svgDualHigh, "Dual +78° & +74°");

  // Dual extreme zenith pair (+88° & +72° at identical azimuth)
  const svgExtreme = renderCompassCrossSectionSvg(
    {
      mode: "astrological_aspect",
      sepDeg: 16.0,
      astroA: { horizontal: { altDeg: 88, azDeg: 90 }, kind: "planet" },
      astroB: { horizontal: { altDeg: 72, azDeg: 90 }, kind: "planet" },
    },
    { labelA: "Live Mars", labelB: "Live Jupiter", bearingDeg: 0 }
  );
  assertClearOfZenithCrown(svgExtreme, "Dual +88° & +72° same azimuth");
});

// =============================================================================
// 8. Service Worker Disk Integrity & Brand / PII / Theme Invariants
// =============================================================================
test("Service Worker precache entries all exist on disk & active UI/source obey brand, PII, and theme-naming invariants", () => {
  // 1. Every local file in heavens/sw.js PRECACHE_URLS must exist on disk
  const swSrc = fs.readFileSync(path.join(HEAVENS_DIR, "sw.js"), "utf8");
  const precacheMatch = swSrc.match(/const PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(precacheMatch, "sw.js must define PRECACHE_URLS");
  const entries = [...precacheMatch[1].matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]);
  assert.ok(entries.length >= 25, `Expected full precache manifest, got ${entries.length}`);
  for (const entry of entries) {
    if (entry === "./") continue;
    const cleanRel = entry.replace(/^\.\//, "").split("?")[0];
    assert.ok(
      fs.existsSync(path.join(HEAVENS_DIR, cleanRel)),
      `sw.js PRECACHE_URLS references missing file: ${entry}`
    );
  }

  // 2. Canonical theme naming: "Indigo Holo" present, cosmic nebula themes (COSMIC_ROSE, COSMIC_EMERALD) listed last, zero "plates" wording in theme paywalls
  const themeNames = DESKTOP_THEME_CATALOG.map((t) => t.fullLabel);
  const themeIds = DESKTOP_THEME_CATALOG.map((t) => t.id);
  assert.ok(themeNames.includes("Indigo Holo"), "Canonical theme catalog must include 'Indigo Holo'");
  const roseIdx = themeIds.indexOf("COSMIC_ROSE");
  const emeraldIdx = themeIds.indexOf("COSMIC_EMERALD");
  assert.ok(
    roseIdx >= themeIds.length - 2 && emeraldIdx >= themeIds.length - 2,
    `COSMIC_ROSE & COSMIC_EMERALD must be listed last in theme catalog (got indices ${roseIdx}, ${emeraldIdx} of ${themeIds.length})`
  );

  // 3. Active heavens/index.html & heavens/src/**/*.js: zero non-comment retired "Map of the Heavens", zero owner PII leaks, zero "engraved/cosmic/sky/theme plates", zero "Holo Indigo" / user-facing "Ahsoka" labels
  const bannedPlatesRe = /(?<!deep-)\b(?:engraved|cosmic|sky|theme)\s+plates\b/i;
  const bannedHoloIndigoRe = /\bHolo\s+Indigo\b/i;
  const bannedAhsokaLabelRe = /(?:>\s*Ahsoka\s*<|label\s*:\s*["']Ahsoka["']|title\s*:\s*["']Ahsoka["']|fullLabel\s*:\s*["'][^"']*Ahsoka[^"']*["'])/i;
  const indexHtml = fs.readFileSync(path.join(HEAVENS_DIR, "index.html"), "utf8");
  assert.equal(/Map of the Heavens/i.test(indexHtml), false, "heavens/index.html must never contain retired 'Map of the Heavens'");
  assert.equal(/1991-06-20|Winchester|\bKyle\b/i.test(indexHtml), false, "heavens/index.html must contain zero owner PII");
  assert.equal(bannedPlatesRe.test(indexHtml), false, "heavens/index.html must call themes 'themes', never 'plates'");
  assert.equal(bannedHoloIndigoRe.test(indexHtml), false, "heavens/index.html must use canonical 'Indigo Holo', never 'Holo Indigo'");
  assert.equal(bannedAhsokaLabelRe.test(indexHtml), false, "heavens/index.html must never expose 'Ahsoka' as a user-facing theme label");

  const piiBlockerAllowlist = new Set([
    "src/ephemeris/truth-engine.js",
    "src/ui/scene-directive.js",
    "src/data/world-cities.js",
  ]);
  const allSrcFiles = listJsFilesRecursive(path.join(HEAVENS_DIR, "src"));
  for (const absPath of allSrcFiles) {
    const rel = path.relative(HEAVENS_DIR, absPath).replace(/\\/g, "/");
    const src = fs.readFileSync(absPath, "utf8");
    const lines = src.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(?:\/\*|\*|\/\/)/.test(line)) continue;
      assert.equal(
        /Map of the Heavens/i.test(line),
        false,
        `Retired brand 'Map of the Heavens' leaked into executable code at ${rel}:${i + 1}`
      );
      assert.equal(
        bannedPlatesRe.test(line),
        false,
        `Theme paywall/UI must not call themes 'plates' at ${rel}:${i + 1}`
      );
      if (rel.startsWith("src/ui/")) {
        assert.equal(
          bannedHoloIndigoRe.test(line),
          false,
          `UI file must use canonical 'Indigo Holo', never 'Holo Indigo' at ${rel}:${i + 1}`
        );
        assert.equal(
          bannedAhsokaLabelRe.test(line),
          false,
          `UI file must never expose 'Ahsoka' as a user-facing label at ${rel}:${i + 1}`
        );
      }
      if (!piiBlockerAllowlist.has(rel)) {
        assert.equal(
          /1991-06-20|\bWinchester\b|\bKyle\b/i.test(line),
          false,
          `Owner PII leaked into ${rel}:${i + 1}`
        );
      }
    }
  }
});
