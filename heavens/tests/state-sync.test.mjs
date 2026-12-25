import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { SHOWCASE_PERSONAS } from "../src/ephemeris/astrology.js";
import {
  evaluateCompassMeasurement,
  toFiniteNumberOrNull,
} from "../src/ephemeris/compass-engine.js";
import { computeSkyState } from "../src/ephemeris/ephemeris.js";
import { computeVerifiedTruthSnapshot } from "../src/ephemeris/truth-engine.js";
import {
  ACTION_TYPES,
  STATE_BUS_VERSION,
  SURFACE_NAMES,
  createHeavensStateBus,
} from "../src/ui/state-bus.js";
import {
  deriveOppositeSign,
  formatBirthStamp,
} from "../src/ui/stearns-margins.js";
import {
  azAltToEnu,
  formatAzAlt,
  formatCompassCardinal,
} from "../src/sky-sight/target-resolver.js";
import {
  aimToEnuQuaternion,
  reverseNearestCityLabel,
  w3cEulerToEnuQuaternion,
} from "../src/sky-sight/sensors.js";
import {
  buildLocationProfile,
  resolveTimezoneForDate,
} from "../src/ui/world-location-picker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");

function loadCatalogsForTests() {
  const metaPath = path.join(HEAVENS_DIR, "data", "sky_meta.json");
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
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

const CATALOGS = loadCatalogsForTests();
const FIXED_OBS_ISO = "2026-12-13T21:11:15-10:00";

function attachAllSurfaceSubscribers(bus) {
  assert.strictEqual(
    bus.getSyncedStateSnapshot().allSurfacesSynced,
    false,
    "Honest sync contract: stateBus MUST report allSurfacesSynced === false when zero surface subscribers are registered"
  );
  const counts = Object.fromEntries(SURFACE_NAMES.map((name) => [name, 0]));
  const unsubs = SURFACE_NAMES.map((name) =>
    bus.subscribeSurface(name, () => {
      counts[name] += 1;
    })
  );
  return {
    counts,
    unsubscribeAll() {
      for (const unsub of unsubs) unsub();
    },
  };
}

function listJsFilesRecursive(dirPath) {
  const out = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      out.push(...listJsFilesRecursive(full));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      out.push(full);
    }
  }
  return out;
}

test("HeavensStateBus atomic 6-surface fan-out on Explorer planet & constellation clicks (Law 2 & Law 3)", () => {
  const truth = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: FIXED_OBS_ISO,
    catalogs: CATALOGS,
  });

  const bus = createHeavensStateBus({
    activeProfile: SHOWCASE_PERSONAS.rowan,
    activePersonaId: "rowan",
    observationDate: FIXED_OBS_ISO,
    truthSnapshot: truth,
    activeMode: "local",
    activeView: "sky",
  });

  assert.strictEqual(STATE_BUS_VERSION, "heavens.state-bus.v1");
  assert.deepStrictEqual([...SURFACE_NAMES], [
    "sidePanel",
    "outerCollar",
    "mapLegend",
    "focusPin",
    "brassCompass",
    "dailyLeda",
  ]);

  const receivedBySurface = Object.fromEntries(SURFACE_NAMES.map((s) => [s, []]));
  const unsubs = SURFACE_NAMES.map((surfaceName) =>
    bus.subscribeSurface(surfaceName, (surfState, fullState, action) => {
      receivedBySurface[surfaceName].push({
        revision: fullState.revision,
        syncedRevision: surfState.syncedRevision,
        actionType: action.type,
      });
    })
  );

  // (a) Explorer live planet click (Jupiter from real verified truth snapshot)
  const liveJup = truth.liveByName.Jupiter;
  assert.ok(liveJup, "Verified truth snapshot must include live Jupiter");

  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "planet",
      id: "Jupiter",
      name: "Jupiter",
      entityIndex: liveJup.entityIndex,
      signName: liveJup.tropical.signName,
      degInSign: liveJup.tropical.degInSign,
      eclLonDeg: liveJup.tropical.eclLonDeg,
      altDeg: liveJup.horizontal?.altDeg ?? null,
      isRetrograde: liveJup.isRetrograde,
      isAstrological: true,
      houseNum: liveJup.transitHouse,
    },
    activeWedges: [
      {
        signIndex: liveJup.tropical.signIndex,
        signName: liveJup.tropical.signName,
        startLonDeg: liveJup.tropical.signIndex * 30,
        endLonDeg: liveJup.tropical.signIndex * 30 + 30,
        markerLonDeg: liveJup.tropical.eclLonDeg,
      },
    ],
    truthSnapshot: truth,
  });

  const snap = bus.getSyncedStateSnapshot();
  assert.strictEqual(snap.revision, 1);
  assert.strictEqual(snap.allSurfacesSynced, true);
  assert.strictEqual(snap.activePersonaId, "rowan");

  for (const surfaceName of SURFACE_NAMES) {
    assert.strictEqual(receivedBySurface[surfaceName].length, 1, `Surface ${surfaceName} must receive synchronous fan-out`);
    assert.strictEqual(receivedBySurface[surfaceName][0].revision, 1);
    assert.strictEqual(snap.surfaces[surfaceName].syncedRevision, 1);
  }

  assert.strictEqual(snap.surfaces.sidePanel.targetKey, "planet:Jupiter");
  assert.ok(snap.surfaces.sidePanel.headline.includes("Jupiter"));
  assert.strictEqual(snap.surfaces.outerCollar.activeBody, "Jupiter");
  assert.strictEqual(snap.surfaces.outerCollar.activeSign, liveJup.tropical.signName);
  assert.strictEqual(snap.surfaces.mapLegend.highlightedBody, "Jupiter");
  assert.strictEqual(snap.surfaces.focusPin.visible, true);
  assert.strictEqual(snap.surfaces.focusPin.wedgeCount, 1);
  assert.deepStrictEqual(snap.surfaces.focusPin.wedgeSigns, [liveJup.tropical.signName]);

  // Explorer constellation click (Hercules) — Law 3 strict astronomy separation
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "constellation",
      id: "Her",
      name: "Hercules",
      entityIndex: 40,
      iauCode: "Her",
      signName: "Sagittarius", // Must be stripped by Law 3!
      eclLonDeg: 256.3,        // Must be stripped to null by Law 3!
      degInSign: 16.3,         // Must be stripped to null by Law 3!
    },
    activeWedges: [],
  });

  const constSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(constSnap.revision, 2);
  assert.strictEqual(constSnap.allSurfacesSynced, true);
  assert.strictEqual(constSnap.selectedTarget.kind, "constellation");
  assert.strictEqual(constSnap.selectedTarget.isAstrological, false);
  assert.strictEqual(constSnap.selectedTarget.eclLonDeg, null, "Law 3: Constellation eclLonDeg must remain null");
  assert.strictEqual(constSnap.selectedTarget.signName, null, "Law 3: Constellation must never carry tropical signName");
  assert.strictEqual(constSnap.selectedTarget.degInSign, null, "Law 3: Constellation degInSign must remain null");
  assert.strictEqual(constSnap.surfaces.mapLegend.activeEntityKey, "Her");
  assert.strictEqual(constSnap.surfaces.mapLegend.highlightedBody, null);

  // Law 2: nullish / blank / boolean values NEVER coerce to 0, while legitimate 0 is preserved
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "planet",
      id: "Mars",
      name: "Mars",
      entityIndex: false,
      eclLonDeg: null,
      degInSign: "",
      altDeg: undefined,
      isAstrological: true,
    },
  });
  const law2Snap = bus.getSyncedStateSnapshot();
  assert.strictEqual(law2Snap.selectedTarget.entityIndex, null);
  assert.strictEqual(law2Snap.selectedTarget.eclLonDeg, null);
  assert.strictEqual(law2Snap.selectedTarget.degInSign, null);
  assert.strictEqual(law2Snap.selectedTarget.altDeg, null);

  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "planet",
      id: "Sun",
      name: "Sun",
      entityIndex: 100,
      eclLonDeg: 0,
      degInSign: -0,
      altDeg: 0,
      signName: "Aries",
      isAstrological: true,
    },
  });
  const zeroSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(zeroSnap.selectedTarget.eclLonDeg, 0);
  assert.strictEqual(Object.is(zeroSnap.selectedTarget.degInSign, 0), true);
  assert.strictEqual(zeroSnap.selectedTarget.altDeg, 0);

  // Immutability & JSON safety of getSyncedStateSnapshot()
  const serialized = JSON.stringify(zeroSnap);
  assert.ok(serialized.includes('"busVersion":"heavens.state-bus.v1"'));
  zeroSnap.surfaces.sidePanel.headline = "MUTATED_OUTSIDE";
  assert.notStrictEqual(bus.getSyncedStateSnapshot().surfaces.sidePanel.headline, "MUTATED_OUTSIDE");

  for (const unsub of unsubs) unsub();
});

test("HeavensStateBus switches cleanly across all 5 Showcase Personas (Rowan, Elena, Soren, Maren, Kenji) with Kenji Noon-Chart honesty", () => {
  const personaOrder = ["rowan", "elena", "soren", "maren", "kenji"];
  assert.deepStrictEqual(Object.keys(SHOWCASE_PERSONAS), personaOrder);

  const bus = createHeavensStateBus();
  const sub = attachAllSurfaceSubscribers(bus);

  for (const personaId of personaOrder) {
    const profile = SHOWCASE_PERSONAS[personaId];
    const truth = computeVerifiedTruthSnapshot({
      birthProfile: profile,
      observationDate: FIXED_OBS_ISO,
      catalogs: CATALOGS,
    });

    bus.dispatch(ACTION_TYPES.SELECT_PERSONA, {
      personaId,
      profile,
      observationDate: FIXED_OBS_ISO,
      truthSnapshot: truth,
    });

    const snap = bus.getSyncedStateSnapshot();
    assert.strictEqual(snap.allSurfacesSynced, true, `${personaId}: all 6 surfaces must share exact syncedRevision`);
    assert.strictEqual(snap.activePersonaId, personaId);
    assert.strictEqual(snap.surfaces.dailyLeda.personaId, personaId);
    assert.ok(snap.surfaces.sidePanel.birthStamp.includes(profile.firstName), `${personaId}: sidePanel birthStamp must include firstName`);

    if (truth.activeTransits.length > 0) {
      assert.ok(snap.truthMeta.topTransit, `${personaId}: truthMeta.topTransit must exist when activeTransits > 0`);
      assert.strictEqual(
        snap.truthMeta.topTransit.transitBody,
        truth.activeTransits[0].liveBody,
        `${personaId}: truthMeta.topTransit.transitBody must populate from truth-engine liveBody`
      );
      assert.strictEqual(
        snap.truthMeta.topTransit.natalBody,
        truth.activeTransits[0].natalBody,
        `${personaId}: truthMeta.topTransit.natalBody must match truth-engine natalBody`
      );
    }

    // Zero legacy Kyle PII in any surface
    const jsonText = JSON.stringify(snap);
    assert.strictEqual(/Kyle|Winchester|1991-06-20/i.test(jsonText), false, `${personaId}: zero legacy Kyle PII`);

    if (personaId === "maren") {
      assert.strictEqual(snap.truthMeta.hemisphere, "Southern", "Maren (Sydney) must compile Southern Hemisphere sky");
      assert.ok(snap.activeProfile.latDeg < 0);
    }

    if (personaId === "kenji") {
      assert.strictEqual(snap.activeProfile.timeUnknown, true);
      assert.strictEqual(snap.truthMeta.timeUnknown, true);
      assert.strictEqual(snap.truthMeta.risingSign, null, "Kenji Noon Chart must NOT emit a Rising sign");
      assert.strictEqual(snap.truthMeta.mcSign, null, "Kenji Noon Chart must NOT emit a Midheaven");
      assert.strictEqual(snap.surfaces.sidePanel.timeUnknown, true);
      assert.strictEqual(snap.surfaces.outerCollar.activeHouse, null, "Kenji Noon Chart outerCollar.activeHouse MUST be null");

      // Attempt to inject a bogus house via guided beat & markSurfaceSynced — bus MUST enforce null!
      bus.dispatch(ACTION_TYPES.SET_GUIDED_BEAT, {
        beatId: "kenji_noon_test",
        activeMode: "guided",
        collar: { mode: "dual_layer", activeHouse: 10 },
        selectedTarget: {
          kind: "planet",
          id: "Sun",
          name: "Sun",
          signName: "Aquarius",
          degInSign: 15,
          eclLonDeg: 315,
          houseNum: 10,
          isAstrological: true,
        },
      });
      bus.markSurfaceSynced("outerCollar", { activeHouse: 1 });

      const kenjiAfter = bus.getSyncedStateSnapshot();
      assert.strictEqual(kenjiAfter.surfaces.outerCollar.activeHouse, null, "Noon-Chart guard must reject fabricated activeHouse");
      assert.strictEqual(kenjiAfter.selectedTarget.houseNum, null, "Noon-Chart guard must null out selectedTarget.houseNum");
    }
  }
  for (const name of SURFACE_NAMES) {
    assert.ok(sub.counts[name] >= personaOrder.length, `Surface ${name} subscriber must execute for every persona switch`);
  }
  sub.unsubscribeAll();
});

test("HeavensStateBus enforces Brass Compass Law 3 domain separation (Constellation Pair vs Planetary Aspect) & Guided/Leda Beat sync", () => {
  const skyState = computeSkyState(
    {
      latDeg: 20.7984,
      lonDeg: -156.3319,
      dateStr: "2026-12-13",
      timeStr: "21:11:15",
      tzOffsetStr: "-10:00",
    },
    CATALOGS
  );

  const bus = createHeavensStateBus({
    activeProfile: SHOWCASE_PERSONAS.rowan,
    activePersonaId: "rowan",
    observationDate: FIXED_OBS_ISO,
  });
  const sub = attachAllSurfaceSubscribers(bus);

  // 1. Astronomy Domain: Hercules <-> Sextans (Canonical Vector A)
  const herc = CATALOGS.constellationByCode.get("her");
  const sex = CATALOGS.constellationByCode.get("sex");
  const ptHerc = {
    kind: "constellation",
    label: herc.name,
    entityIndex: herc.entityIndex,
    vec: herc.centroidJ2000,
    eclLonDeg: null,
    hostConIauCode: herc.iauCode,
    hostConName: herc.name,
  };
  const ptSex = {
    kind: "constellation",
    label: sex.name,
    entityIndex: sex.entityIndex,
    vec: sex.centroidJ2000,
    eclLonDeg: null,
    hostConIauCode: sex.iauCode,
    hostConName: sex.name,
  };
  const astroMeas = evaluateCompassMeasurement(ptHerc, ptSex, {
    skyMatrix: skyState.skyMatrix,
    catalogs: CATALOGS,
  });

  bus.dispatch(ACTION_TYPES.UPDATE_COMPASS, {
    active: true,
    anchorA: ptHerc,
    anchorB: ptSex,
    measurement: astroMeas,
  });

  const compAstroSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(compAstroSnap.allSurfacesSynced, true);
  assert.strictEqual(compAstroSnap.surfaces.brassCompass.active, true);
  assert.strictEqual(compAstroSnap.surfaces.brassCompass.domain, "astronomy");
  assert.strictEqual(compAstroSnap.compassState.measurement.mode, "constellation_pair");
  assert.strictEqual(compAstroSnap.compassState.measurement.eclDelta, null);
  assert.strictEqual(compAstroSnap.compassState.measurement.aspectMatch, null);
  assert.ok(compAstroSnap.surfaces.brassCompass.readout.includes("102.9\u00b0 Fixed Sky Arc"));
  assert.strictEqual(/Conjunction|Sextile|Square|Trine|Opposition/i.test(compAstroSnap.surfaces.brassCompass.readout), false);

  // 2. Astrology Domain: Live Venus <-> Mars Sextile on Maui Benchmark (Canonical Vector D)
  const venus = skyState.planets.find((p) => p.name === "Venus");
  const mars = skyState.planets.find((p) => p.name === "Mars");
  const ptVenus = {
    kind: "planet",
    label: "Live Venus",
    bodyName: "Venus",
    entityIndex: venus.entityIndex,
    vec: venus.j2000Vec,
    eclLonDeg: venus.eclLonDeg,
  };
  const ptMars = {
    kind: "planet",
    label: "Live Mars",
    bodyName: "Mars",
    entityIndex: mars.entityIndex,
    vec: mars.j2000Vec,
    eclLonDeg: mars.eclLonDeg,
  };
  const planetMeas = evaluateCompassMeasurement(ptVenus, ptMars, {
    skyMatrix: skyState.skyMatrix,
    catalogs: CATALOGS,
  });

  bus.dispatch(ACTION_TYPES.UPDATE_COMPASS, {
    active: true,
    anchorA: ptVenus,
    anchorB: ptMars,
    measurement: planetMeas,
  });

  const compPlanetSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(compPlanetSnap.allSurfacesSynced, true);
  assert.strictEqual(compPlanetSnap.surfaces.brassCompass.domain, "astrology");
  assert.strictEqual(compPlanetSnap.compassState.measurement.mode, "astrological_aspect");
  assert.strictEqual(compPlanetSnap.compassState.measurement.aspectMatch?.name, "Sextile");
  assert.strictEqual(
    compPlanetSnap.compassState.measurement.aspectMatch?.angleDeg,
    60,
    "P1 #2 regression: compass-engine aspectMatch.angle (60) must map to angleDeg === 60 (never null)"
  );
  assert.strictEqual(
    compPlanetSnap.compassState.measurement.nearestAspect?.angleDeg,
    60,
    "P1 #2 regression: compass-engine nearestAspect.angle (60) must map to angleDeg === 60 (never null)"
  );
  assert.ok(toFiniteNumberOrNull(compPlanetSnap.compassState.measurement.eclDelta) !== null);
  assert.ok(compPlanetSnap.surfaces.brassCompass.readout.includes("Sextile"));

  // 2b. Live Sun <-> Jupiter Trine (compass-engine `.angle === 120` preserved) + Close Brass Compass clears readout/domain
  const sun = skyState.planets.find((p) => p.name === "Sun");
  const jup = skyState.planets.find((p) => p.name === "Jupiter");
  const ptSun = {
    kind: "planet",
    label: "Live Sun",
    bodyName: "Sun",
    entityIndex: sun.entityIndex,
    vec: sun.j2000Vec,
    eclLonDeg: sun.eclLonDeg,
  };
  const ptJup = {
    kind: "planet",
    label: "Live Jupiter",
    bodyName: "Jupiter",
    entityIndex: jup.entityIndex,
    vec: jup.j2000Vec,
    eclLonDeg: jup.eclLonDeg,
  };
  const trineMeas = evaluateCompassMeasurement(ptSun, ptJup, {
    skyMatrix: skyState.skyMatrix,
    catalogs: CATALOGS,
  });
  assert.strictEqual(trineMeas.aspectMatch?.name, "Trine");
  assert.strictEqual(trineMeas.aspectMatch?.angle, 120);

  // Pass the real compass-engine measurement verbatim (no synthetic readout override!) so state-bus genuinely derives readout
  bus.dispatch(ACTION_TYPES.UPDATE_COMPASS, {
    active: true,
    anchorA: ptSun,
    anchorB: ptJup,
    measurement: trineMeas,
  });
  const trineSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(trineSnap.compassState.measurement.aspectMatch?.name, "Trine");
  assert.strictEqual(
    trineSnap.compassState.measurement.aspectMatch?.angleDeg,
    120,
    "P1 #2 regression: UPDATE_COMPASS must preserve compass-engine Trine angle === 120 as angleDeg === 120"
  );
  assert.strictEqual(trineSnap.compassState.measurement.nearestAspect?.angleDeg, 120);
  assert.ok(
    trineSnap.surfaces.brassCompass.readout.includes("Trine"),
    `stateBus must derive Trine readout directly from evaluateCompassMeasurement (got "${trineSnap.surfaces.brassCompass.readout}")`
  );

  // Close Brass Compass (active: false, measurement: null) -> must wipe readout & domain completely
  bus.dispatch(ACTION_TYPES.UPDATE_COMPASS, {
    active: false,
    anchorA: null,
    anchorB: null,
    measurement: null,
  });
  const closedSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(closedSnap.allSurfacesSynced, true);
  assert.strictEqual(closedSnap.surfaces.brassCompass.active, false);
  assert.strictEqual(closedSnap.surfaces.brassCompass.domain, null, "Closing Brass Compass must reset domain to null");
  assert.strictEqual(closedSnap.surfaces.brassCompass.readout, "", "Closing Brass Compass must clear readout to empty string");

  // 3. Guided Tour / Daily Leda beat update fans out across all 6 surfaces
  bus.dispatch(ACTION_TYPES.SET_GUIDED_BEAT, {
    beatId: "ch2_s1_b0",
    activeMode: "guided",
    ledaMode: "daily_leda",
    caption: "Tonight Mars illuminates your 30-degree Virgo corridor.",
    vetoVerdict: "pass",
    activeWedges: [
      { signIndex: 5, signName: "Virgo", startLonDeg: 150, endLonDeg: 180, markerLonDeg: mars.eclLonDeg },
    ],
    selectedTarget: {
      kind: "planet",
      id: "Mars",
      name: "Mars",
      entityIndex: mars.entityIndex,
      signName: "Virgo",
      degInSign: 6.29,
      eclLonDeg: mars.eclLonDeg,
      isAstrological: true,
      houseNum: 10,
    },
    collar: { mode: "dual_layer", activeSign: "Virgo", activeBody: "Mars", activeHouse: 10 },
  });

  const beatSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(beatSnap.allSurfacesSynced, true);
  assert.strictEqual(beatSnap.activeBeatId, "ch2_s1_b0");
  assert.strictEqual(beatSnap.surfaces.dailyLeda.beatId, "ch2_s1_b0");
  assert.strictEqual(beatSnap.surfaces.dailyLeda.caption, "Tonight Mars illuminates your 30-degree Virgo corridor.");
  assert.strictEqual(beatSnap.surfaces.outerCollar.activeSign, "Virgo");
  assert.strictEqual(beatSnap.surfaces.outerCollar.activeHouse, 10);
  assert.strictEqual(beatSnap.surfaces.focusPin.wedgeCount, 1);
  assert.deepStrictEqual(beatSnap.surfaces.focusPin.wedgeSigns, ["Virgo"]);
  sub.unsubscribeAll();
});

test("M3-T1: app.js resets rim-beacon beats to baseline offset 0 (not stale prevOffset) and guarantees enuZ < -0.02", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "app.js"), "utf8");
  const rimIdx = appSrc.indexOf("if (hasRimBeacon) {");
  assert.ok(rimIdx > 0, "app.js must contain if (hasRimBeacon) block");
  const rimBlock = appSrc.slice(rimIdx, rimIdx + 4000);

  assert.ok(
    rimBlock.includes("if (!beat?.realDate?.iso && !directive.observationIso)"),
    "M3-T1: hasRimBeacon block must guard on !beat?.realDate?.iso && !directive.observationIso"
  );
  assert.ok(
    rimBlock.includes("const baseOff = 0;"),
    "M3-T1: hasRimBeacon block must reset to offset 0 (live Now sky), not stale Explorer prevOffset"
  );
  assert.strictEqual(
    rimBlock.includes("guidedState.prevOffset"),
    false,
    "M3-T1: hasRimBeacon block must NOT rely on stale shifted guidedState.prevOffset"
  );
  assert.ok(
    rimBlock.includes("enuZ >= -0.02"),
    "M3-T1: hasRimBeacon block must project demoRimBeacon.j2000Vec against live skyMatrix and verify enuZ < -0.02"
  );
  assert.ok(
    rimBlock.includes("guidedCamera.setSkyOffset(rimOff);"),
    "M3-T1: hasRimBeacon block must reset guidedCamera sky offset"
  );
  assert.ok(
    rimBlock.includes("applySkyAtContinuousOffset(rimOff, false, false);"),
    "M3-T1: hasRimBeacon block must apply verified below-horizon sky offset before setting horizon pull"
  );
  assert.ok(
    rimBlock.indexOf("applySkyAtContinuousOffset(rimOff, false, false);") < rimBlock.indexOf("engine.setHorizonPull?.(rimSpec);"),
    "M3-T1: below-horizon offset guarantee must execute before engine.setHorizonPull(rimSpec)"
  );
});

test("QA Regressions: persona house recomputation (Jupiter in Leo: 10->11->1->3->null), focusPin Orion switch clear & guided pill sync", () => {
  const bus = createHeavensStateBus();
  const sub = attachAllSurfaceSubscribers(bus);

  // Select Jupiter in Leo (26° Leo = 146° ecliptic lon)
  const rowanTruth = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: FIXED_OBS_ISO,
    catalogs: CATALOGS,
  });
  bus.dispatch(ACTION_TYPES.SELECT_PERSONA, {
    personaId: "rowan",
    profile: SHOWCASE_PERSONAS.rowan,
    observationDate: FIXED_OBS_ISO,
    truthSnapshot: rowanTruth,
  });
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "planet",
      id: "Jupiter",
      name: "Jupiter",
      entityIndex: 105,
      signName: "Leo",
      degInSign: 26.2,
      eclLonDeg: 146.2,
      isRetrograde: true,
      isAstrological: true,
      houseNum: 10,
    },
    activeWedges: [
      { signIndex: 4, signName: "Leo", startLonDeg: 120, endLonDeg: 150, markerLonDeg: 146.2 },
    ],
  });

  // Switch across all 5 personas while Jupiter (Leo) remains selected -> houses MUST recompute 10 -> 11 -> 1 -> 3 -> null
  const expectedHouseByPersona = [
    ["rowan", 10],
    ["elena", 11],
    ["soren", 1],
    ["maren", 3],
    ["kenji", null],
  ];
  for (const [personaId, expectedHouse] of expectedHouseByPersona) {
    const profile = SHOWCASE_PERSONAS[personaId];
    const truth = computeVerifiedTruthSnapshot({
      birthProfile: profile,
      observationDate: FIXED_OBS_ISO,
      catalogs: CATALOGS,
    });
    bus.dispatch(ACTION_TYPES.SELECT_PERSONA, {
      personaId,
      profile,
      observationDate: FIXED_OBS_ISO,
      truthSnapshot: truth,
    });
    const snap = bus.getSyncedStateSnapshot();
    assert.strictEqual(snap.allSurfacesSynced, true);
    assert.strictEqual(
      snap.selectedTarget.houseNum,
      expectedHouse,
      `${personaId}: Jupiter (Leo) selectedTarget.houseNum must recompute to ${expectedHouse}`
    );
    assert.strictEqual(
      snap.surfaces.outerCollar.activeHouse,
      expectedHouse,
      `${personaId}: Jupiter (Leo) outerCollar.activeHouse must recompute to ${expectedHouse}`
    );
  }

  // Verify Jupiter focusPin is populated before switching to Orion
  const beforeOrion = bus.getSyncedStateSnapshot();
  assert.strictEqual(beforeOrion.surfaces.focusPin.visible, true);
  assert.ok(beforeOrion.surfaces.focusPin.label.includes("Jupiter"));

  // Switch target from Jupiter (planet) to Orion (constellation) -> focusPin MUST clear cleanly with zero stale Jupiter text
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "constellation",
      id: "Ori",
      name: "Orion",
      entityIndex: 59,
      iauCode: "Ori",
    },
    activeWedges: [],
  });
  const afterOrion = bus.getSyncedStateSnapshot();
  assert.strictEqual(afterOrion.allSurfacesSynced, true);
  assert.strictEqual(afterOrion.surfaces.focusPin.visible, false, "Constellation click must hide planet focusPin");
  assert.strictEqual(afterOrion.surfaces.focusPin.label, "", "Constellation click must clear stale Jupiter focusPin label");
  assert.strictEqual(/Jupiter/i.test(afterOrion.surfaces.focusPin.label), false);
  assert.strictEqual(afterOrion.surfaces.outerCollar.activeHouse, null);
  assert.strictEqual(afterOrion.surfaces.outerCollar.activeSign, null, "Law 3: non-astrological constellation must not inherit Sun tropical sign on outerCollar");
  sub.unsubscribeAll();

  // Static check: app.js has zero degInSign ?? 0 coercions and keeps showcase pills synced via stateBus
  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "app.js"), "utf8");
  assert.strictEqual(/degInSign\s*\?\?\s*0/.test(appSrc), false, "Law 2: zero degInSign ?? 0 in app.js");
  assert.ok(
    appSrc.includes('document.querySelectorAll("[data-guided-showcase]")'),
    "app.js must sync .guided-showcase-switcher pills dynamically with stateBus.activePersonaId"
  );
  assert.ok(
    appSrc.includes("skyFocusPinLabelEl.textContent = \"\";"),
    "app.js syncSkyFocusPin must clear hidden focusPin label text to prevent stale resurrection"
  );

  // Verify addToAtlasStack, removeFromAtlasStack, and replaceAtlasStack all sync stateBus via syncInspectedTargetToStateBus()
  assert.ok(appSrc.includes("function syncInspectedTargetToStateBus("), "app.js must define syncInspectedTargetToStateBus()");
  const addIdx = appSrc.indexOf("function addToAtlasStack(");
  const remIdx = appSrc.indexOf("function removeFromAtlasStack(");
  const repIdx = appSrc.indexOf("function replaceAtlasStack(");
  assert.ok(addIdx > 0 && remIdx > addIdx && repIdx > remIdx);
  assert.ok(
    appSrc.slice(addIdx, remIdx).includes("syncInspectedTargetToStateBus("),
    "addToAtlasStack must call syncInspectedTargetToStateBus() so #sky-search and toggleAtlasTarget sync all 6 surfaces"
  );
  assert.ok(
    appSrc.slice(remIdx, appSrc.indexOf("function toggleAtlasTarget(")).includes("syncInspectedTargetToStateBus("),
    "removeFromAtlasStack must call syncInspectedTargetToStateBus() so chip removal updates all 6 surfaces"
  );
  assert.ok(
    appSrc.slice(repIdx, appSrc.indexOf("function clearAllIsolation(")).includes("syncInspectedTargetToStateBus("),
    "replaceAtlasStack must call syncInspectedTargetToStateBus()"
  );
});

test("M3-T2: stearns-margins.js has zero legacy Kyle PII, zero Law 2 degInSign ?? 0 coercions, and honest fallback formatting", () => {
  // Runtime checks on exported helpers
  assert.strictEqual(formatBirthStamp("", ""), "Birth Sky");
  assert.strictEqual(formatBirthStamp("", "Tokyo, Japan"), "Birth Sky \u00b7 Tokyo");
  assert.strictEqual(formatBirthStamp("1998-02-04", "Tokyo, Japan"), "Feb 4, 1998 \u00b7 Tokyo");
  assert.strictEqual(formatBirthStamp("invalid", "Sydney, Australia"), "Birth Sky \u00b7 Sydney");

  const oppNull = deriveOppositeSign({ name: "Leo", index: 4, degInSign: null, eclLonDeg: null }, null);
  assert.strictEqual(oppNull.name, "Aquarius");
  assert.strictEqual(oppNull.degInSign, null, "Law 2: deriveOppositeSign must not coerce null degInSign to 0");
  assert.strictEqual(oppNull.eclLonDeg, null, "Law 2: deriveOppositeSign must not coerce null eclLonDeg to 0");
  assert.strictEqual(oppNull.degFormatted, "", "Law 2: deriveOppositeSign must not fabricate 0°00' when degInSign is null");

  const oppZero = deriveOppositeSign({ name: "Aries", index: 0, degInSign: 0, eclLonDeg: 0 }, null);
  assert.strictEqual(oppZero.name, "Libra");
  assert.strictEqual(oppZero.degInSign, 0);
  assert.strictEqual(oppZero.eclLonDeg, 180);

  // Static PII & Law 2 checks on stearns-margins.js
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "stearns-margins.js"), "utf8");
  const bannedPii = ["Kyle", "Winchester", "1991-06-20", "28\u00b0 Gemini", "14\u00b0 Libra", "2\u00b0 Leo"];
  for (const token of bannedPii) {
    assert.strictEqual(marginsSrc.includes(token), false, `M3-T2: stearns-margins.js must not contain legacy PII "${token}"`);
  }

  assert.strictEqual(/degInSign\s*\?\?\s*0/.test(marginsSrc), false, "M3-T2: zero degInSign ?? 0 coercions in stearns-margins.js");
  assert.strictEqual(/Number\(p\.eclLonDeg\)\s*\|\|\s*0/.test(marginsSrc), false, "M3-T2: zero Number(p.eclLonDeg) || 0 in stearns-margins.js");
  assert.strictEqual(/Number\.isFinite\s*\(\s*Number\s*\(/.test(marginsSrc), false, "Law 2: zero unguarded Number.isFinite(Number(...)) in stearns-margins.js");

  // Preserved CamelCase aliases (referenced by compass-accuracy.test.mjs)
  assert.ok(marginsSrc.includes('"NorthNode"'), "stearns-margins.js must preserve NorthNode alias");
  assert.ok(marginsSrc.includes('"SouthNode"'), "stearns-margins.js must preserve SouthNode alias");
  assert.ok(marginsSrc.includes('"ImumCoeli"'), "stearns-margins.js must preserve ImumCoeli alias");
});

test("M3-T3: obsolete heavens/src/ui/guided-tour-data.js is deleted cleanly", () => {
  const deletedPath = path.join(HEAVENS_DIR, "src", "ui", "guided-tour-data.js");
  assert.strictEqual(fs.existsSync(deletedPath), false, "M3-T3: heavens/src/ui/guided-tour-data.js must not exist on disk");
});

test("Module 4A integration guardrails: stateBus, 5-Persona Switcher, Tarot Parity Seam & __heavensDebug.getSyncedState", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "app.js"), "utf8");
  const busSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "state-bus.js"), "utf8");

  // Law 2 static check on state-bus.js
  assert.strictEqual(/Number\.isFinite\s*\(\s*Number\s*\(/.test(busSrc), false, "state-bus.js must obey Law 2");

  // Wiring checks in app.js
  assert.ok(appSrc.includes('from "./ui/state-bus.js"'), "app.js must import state-bus.js");
  assert.ok(appSrc.includes('from "./ephemeris/truth-engine.js"'), "app.js must import computeVerifiedTruthSnapshot from truth-engine.js");
  assert.ok(appSrc.includes("createHeavensStateBus("), "app.js must instantiate stateBus");
  assert.ok(appSrc.includes("Object.values(SHOWCASE_PERSONAS)"), "app.js must idempotently populate all 5 SHOWCASE_PERSONAS");
  assert.ok(appSrc.includes("heavens:tarot-surface-sync"), "app.js must dispatch heavens:tarot-surface-sync custom event");
  assert.ok(appSrc.includes("tarotIntroOverlayEl.dataset.tarotSurface"), "app.js must set tarotIntroOverlayEl.dataset.tarotSurface");
  assert.ok(appSrc.includes("function returnToTarotCard"), "app.js must define returnToTarotCard");
  assert.ok(appSrc.includes("getSyncedState,"), "app.js must expose getSyncedState on window.__heavensDebug");

  // Verify setAppView("tarot") keeps Explorer active with live framed Tarot plate instead of kicking back to homepage intro
  const setViewIdx = appSrc.indexOf("function setAppView(nextView)");
  assert.ok(setViewIdx > 0);
  const tarotBranch = appSrc.slice(setViewIdx, setViewIdx + 800);
  assert.ok(
    tarotBranch.includes('engine.setLayoutMode("plate")'),
    "setAppView('tarot') must render the framed Tarot poster plate inside Explorer"
  );

  // Verify app.js clears DOM compass readout text when compass closes or readout is null
  assert.ok(
    appSrc.includes('if (compassSepDegEl) compassSepDegEl.textContent = "";'),
    "app.js must clear #compass-sep-deg text when compass closes or has no readout"
  );
  assert.ok(
    appSrc.includes('if (compassAspectValEl) compassAspectValEl.textContent = "";'),
    "app.js must clear #compass-aspect-val text when compass closes or has no readout"
  );
});

test("QA Tier 2 VETO Fixes: Law 2 null-to-zero elimination across sky-sight/spandrels/inspector/location-picker & Ch V precession collar", () => {
  // 1. target-resolver.js: null/blank/boolean inputs NEVER coerce to 0, while genuine 0 is preserved
  assert.strictEqual(azAltToEnu(null, 45), null);
  assert.strictEqual(azAltToEnu(90, undefined), null);
  assert.strictEqual(azAltToEnu("", ""), null);
  assert.ok(Array.isArray(azAltToEnu(0, 0)));
  assert.strictEqual(formatCompassCardinal(null), "\u2014");
  assert.strictEqual(formatCompassCardinal(""), "\u2014");
  assert.strictEqual(formatCompassCardinal(0), "N");
  assert.strictEqual(formatAzAlt(null, null), "\u2014");
  assert.strictEqual(formatAzAlt(180, undefined), "\u2014");
  assert.strictEqual(formatAzAlt(0, 0), "000\u00b0 N \u00b7 +0.0\u00b0");

  // 2. sensors.js: null coordinates/angles return null instead of coercing to 0
  assert.strictEqual(aimToEnuQuaternion(null, 30), null);
  assert.strictEqual(aimToEnuQuaternion(90, ""), null);
  assert.ok(aimToEnuQuaternion(0, 0, 0) !== null);
  assert.strictEqual(w3cEulerToEnuQuaternion(null, 90, 0), null);
  assert.strictEqual(reverseNearestCityLabel(null, -156.3), null);
  assert.strictEqual(reverseNearestCityLabel(20.8, undefined), null);
  assert.ok(reverseNearestCityLabel(0, -140, "2026-12-13") !== null);

  // 3. world-location-picker.js: missing coords stay null (never Null Island 0,0), finite 0 preserved
  const missingLoc = buildLocationProfile({ name: "Unknown", latDeg: null, lonDeg: undefined });
  assert.strictEqual(missingLoc.latDeg, null);
  assert.strictEqual(missingLoc.lonDeg, null);
  const zeroLoc = buildLocationProfile({ name: "Prime Meridian", latDeg: 0, lonDeg: 0 });
  assert.strictEqual(zeroLoc.latDeg, 0);
  assert.strictEqual(zeroLoc.lonDeg, 0);
  const fallbackTz = resolveTimezoneForDate(null, "2026-12-13", null);
  assert.strictEqual(fallbackTz.tzOffsetStr, "+00:00");
  assert.strictEqual(fallbackTz.tzLabel, "UTC");

  // 4. Universal static Law 2 audit across EVERY JS file in heavens/src/**/*.js
  const allSrcFiles = listJsFilesRecursive(path.join(HEAVENS_DIR, "src"));
  assert.ok(allSrcFiles.length >= 60, `Expected full heavens/src/**/*.js scan (found ${allSrcFiles.length} files)`);
  const law2CoercionRe = /Number\s*\(\s*(?:[a-zA-Z0-9_?.]*?\.)?(?:azDeg|altDeg|latDeg|lonDeg|lstDeg|eclLonDeg|eclLatDeg|raDeg|decDeg|orbDeg|angleDeg|headingDeg|rollDeg|declinationDeg|oblDeg|greatCircleDeg|eclipticDeltaDeg)\s*(?:\|\||\?\?)\s*0\s*\)|Number\s*\(\s*(?:[a-zA-Z0-9_?.]*?\.)?(?:azDeg|altDeg|latDeg|lonDeg|lstDeg|eclLonDeg|eclLatDeg|raDeg|decDeg|orbDeg|angleDeg|headingDeg|rollDeg|declinationDeg|oblDeg|greatCircleDeg|eclipticDeltaDeg)\s*\)\s*\|\|\s*0/;
  for (const absPath of allSrcFiles) {
    const rel = path.relative(HEAVENS_DIR, absPath).replace(/\\/g, "/");
    const src = fs.readFileSync(absPath, "utf8");
    assert.strictEqual(
      /Number\.isFinite\s*\(\s*Number\s*\(/.test(src),
      false,
      `Law 2: zero banned Number.isFinite(Number(...)) in ${rel}`
    );
    assert.strictEqual(
      law2CoercionRe.test(src),
      false,
      `Law 2: zero banned null-to-zero numeric coercion on astronomical angles/coords in ${rel}`
    );
  }

  // 5. Ch V Step 2 precession collar avoids duplicate "150 BCE -> 150 BCE -> 2026 CE"
  const collarSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "guided-instrument-collar.js"), "utf8");
  assert.ok(
    collarSrc.includes('yearLabel === "150 BCE"'),
    "guided-instrument-collar.js must handle yearLabel === '150 BCE' without duplicating '150 BCE -> 150 BCE'"
  );
});

test("Wave 2 Team D: Real Push-Down SSOT StateBus slices, zero Pluto/obliquity/MP3 leaks, & UI parity guardrails", () => {
  const skyState = computeSkyState(
    {
      latDeg: 20.7984,
      lonDeg: -156.3319,
      dateStr: "2026-12-13",
      timeStr: "21:11:15",
      tzOffsetStr: "-10:00",
    },
    CATALOGS
  );

  const bus = createHeavensStateBus({
    activeProfile: SHOWCASE_PERSONAS.rowan,
    activePersonaId: "rowan",
    observationDate: FIXED_OBS_ISO,
    theme: "ASA_SMITH_1850",
    veil: "figures",
  });
  const sub = attachAllSurfaceSubscribers(bus);

  // 1. Canonical push-down actions: SET_THEME, SET_VEIL, SET_LAYERS, SET_OBSERVER, SET_SKY_STATE, SET_ACTIVE_DEMO, SET_ATLAS_STACK
  const seenActions = [];
  const unsub = bus.subscribe((st, meta) => {
    seenActions.push({ type: meta.type, theme: st.theme, veil: st.veil, rev: st.revision });
  });

  bus.dispatch(ACTION_TYPES.SET_THEME, { theme: "AHSOKA_HOLO" });
  bus.dispatch(ACTION_TYPES.SET_VEIL, { veil: "veiled" });
  bus.dispatch(ACTION_TYPES.SET_LAYERS, { showAspectBeams: true, showGoldMarkers: false });
  bus.dispatch(ACTION_TYPES.SET_OBSERVER, {
    label: "Tokyo, Japan",
    latDeg: 35.6762,
    lonDeg: 139.6503,
    tzOffsetStr: "+09:00",
    ianaTz: "Asia/Tokyo",
  });
  bus.dispatch(ACTION_TYPES.SET_SKY_STATE, { skyState, observationDate: FIXED_OBS_ISO });
  bus.dispatch(ACTION_TYPES.SET_ACTIVE_DEMO, { kind: "retrograde", stepIdx: 1, tourPlaying: true, meta: { label: "Mars Rx" } });
  bus.dispatch(ACTION_TYPES.SET_ATLAS_STACK, { atlasStack: [104, 59, 104] });

  const liveState = bus.getState();
  assert.strictEqual(liveState.skyState, skyState, "SET_SKY_STATE stores live skyState ref on bus state");

  const snap = bus.getSyncedStateSnapshot();
  assert.strictEqual(snap.allSurfacesSynced, true);
  assert.strictEqual(snap.theme, "AHSOKA_HOLO");
  assert.strictEqual(snap.veil, "veiled");
  assert.deepStrictEqual(snap.layers, {
    showGoldMarkers: false,
    showCyanMarkers: true,
    showAspectBeams: true,
    showMyAspectsOnSky: true,
  });
  assert.strictEqual(snap.observer.label, "Tokyo, Japan");
  assert.strictEqual(snap.observer.latDeg, 35.6762);
  assert.strictEqual(snap.observer.ianaTz, "Asia/Tokyo");
  assert.strictEqual(snap.hasSkyState, true);
  assert.strictEqual(snap.activeDemo.kind, "retrograde");
  assert.deepStrictEqual(snap.atlasStack, [104, 59]);
  assert.ok(JSON.stringify(snap).includes('"theme":"AHSOKA_HOLO"'), "Snapshot remains JSON-safe with live skyState ref");

  // Veil alias "all" normalizes to canonical "figures"
  bus.dispatch(ACTION_TYPES.SET_VEIL, { veil: "all" });
  assert.strictEqual(bus.getSyncedStateSnapshot().veil, "figures");

  // Law 2: null observer coordinates remain null (never coerce to 0)
  bus.dispatch(ACTION_TYPES.SET_OBSERVER, { label: "Unknown", latDeg: null, lonDeg: "" });
  const nullObsSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(nullObsSnap.observer.latDeg, null);
  assert.strictEqual(nullObsSnap.observer.lonDeg, null);

  // CLEAR_SELECTION clears atlasStack cleanly
  bus.dispatch(ACTION_TYPES.CLEAR_SELECTION);
  assert.deepStrictEqual(bus.getSyncedStateSnapshot().atlasStack, []);
  assert.ok(seenActions.length >= 9);
  unsub();
  sub.unsubscribeAll();

  // 2. Static guardrails across Team D owned files
  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "app.js"), "utf8");
  const engineSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "render", "engine.js"), "utf8");
  const planetMeshesSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "render", "planet-meshes.js"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "stearns-margins.js"), "utf8");
  const inspectorSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "constellation-inspector.js"), "utf8");
  const desktopSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "desktop-instruments.js"), "utf8");
  const mobileSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "mobile-instruments.js"), "utf8");
  const commerceSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "commerce-studio.js"), "utf8");

  // Zero redundant computePluto bolt-ons (computeSolarSystem natively includes Pluto)
  for (const [name, src] of [
    ["app.js", appSrc],
    ["render/engine.js", engineSrc],
    ["ui/stearns-margins.js", marginsSrc],
    ["ui/constellation-inspector.js", inspectorSrc],
  ]) {
    assert.strictEqual(/\bcomputePluto\b/.test(src), false, `${name} must not bolt on computePluto (native in computeSolarSystem)`);
  }

  // Zero hardcoded obliquity 23.439* in app.js or stearns-margins.js
  assert.strictEqual(/23\.439/.test(appSrc), false, "app.js must use trueObliquityDeg / meanObliquityDeg instead of hardcoded 23.439*");
  assert.strictEqual(/23\.439/.test(marginsSrc), false, "stearns-margins.js must use trueObliquityDeg instead of hardcoded 23.439*");

  // Zero hardcoded Maui moon phase 0.228 in planet-meshes.js
  assert.strictEqual(/\b0\.228\b/.test(planetMeshesSrc), false, "planet-meshes.js must not hardcode Maui 0.228 moon phase fallback");

  // Zero deleted legacy PII MP3 calls in app.js (only ambient_yoga.mp3 allowed)
  const audioRefs = appSrc.match(/assets\/audio\/guide\/[^\s"'`]+/g) || [];
  assert.deepStrictEqual(audioRefs, ["assets/audio/guide/ambient_yoga.mp3"], "Only ambient_yoga.mp3 may be referenced under assets/audio/guide/");

  // Leda live sky & catalogs wiring, Studio setObservationDateTime, canonical search target, AR Sky-Sight view restore, veil preview restore
  assert.ok(appSrc.includes("getSkyState: () => currentSkyState"), "app.js must wire live getSkyState into Leda adapter");
  assert.ok(appSrc.includes("getCatalogs: () => catalogs"), "app.js must wire live getCatalogs into Leda adapter");
  assert.ok(appSrc.includes("setObservationDateTime:"), "app.js must expose window.__heavens.setObservationDateTime");
  assert.ok(appSrc.includes("function selectCanonicalTarget("), "app.js must route search commit through canonical selectCanonicalTarget");
  assert.ok(appSrc.includes("previousVeilBeforePreview"), "app.js must restore user's actual previous veil after locked veil preview");
  assert.ok(appSrc.includes("constellationInspector.setStack([], null);"), "applyBirthProfileUpdate must clear constellationInspector DOM");

  // Mean Node must not silently alias to True Node in stearns-margins.js
  assert.ok(marginsSrc.includes("meanNorthNodeSign?.eclLonDeg"), "stearns-margins.js must resolve mean node from meanNorthNodeSign");

  // Desktop & Mobile default parity (skyVeil: 'veiled', showAspects: false) + Commerce Studio stateBus reactivity
  assert.ok(desktopSrc.includes('skyVeil: "veiled"'), "desktop-instruments.js must default skyVeil to 'veiled'");
  assert.ok(mobileSrc.includes('skyVeil: "veiled"'), "mobile-instruments.js must default skyVeil to 'veiled'");
  assert.ok(mobileSrc.includes("showAspects: false"), "mobile-instruments.js must default showAspects to false");
  assert.ok(commerceSrc.includes("syncFromContext"), "commerce-studio.js must expose syncFromContext for live stateBus updates");
});

test("Red-Team QA Fixer Team D: dynamic houses_dial MC/IC, precession-nutation, local calendar dates, AR exit, damping settle, atomic profile/persona sync, clearSkyDemo/globe parity, locked veil 3rd-tap, commerce sync, & Law 2/Mean Node", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "app.js"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "stearns-margins.js"), "utf8");
  const desktopSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "desktop-instruments.js"), "utf8");
  const mobileSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "mobile-instruments.js"), "utf8");
  const commerceSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "ui", "commerce-studio.js"), "utf8");

  // 1. QA #1 BLOCKER 1: houses_dial collar passes dynamic mcHouse/icHouse/ascLonDeg/mcLonDeg/natalChart
  const housesDialIdx = appSrc.indexOf('if (mode === "houses_dial")');
  assert.ok(housesDialIdx > 0);
  const housesDialBlock = appSrc.slice(housesDialIdx, housesDialIdx + 1600);
  assert.ok(housesDialBlock.includes("mcHouse"), "houses_dial collar must pass mcHouse");
  assert.ok(housesDialBlock.includes("icHouse"), "houses_dial collar must pass icHouse");
  assert.ok(housesDialBlock.includes("ascLonDeg: ascLon"), "houses_dial collar must pass ascLonDeg");
  assert.ok(housesDialBlock.includes("mcLonDeg"), "houses_dial collar must pass mcLonDeg");
  assert.ok(housesDialBlock.includes("natalChart,"), "houses_dial collar must pass natalChart");
  assert.ok(housesDialBlock.includes("natalChart?.icSign?.house ?? 4"), "houses_dial IC legendKey must use dynamic icSign.house");
  assert.ok(housesDialBlock.includes("natalChart?.mcSign?.house ?? 10"), "houses_dial MC legendKey must use dynamic mcSign.house");

  // 2. QA #1 SECONDARY #2: zero remaining buildPrecessionMatrix calls in app.js (all upgraded to buildPrecessionNutationMatrix)
  assert.strictEqual(/\bbuildPrecessionMatrix\b/.test(appSrc), false, "app.js must not call buildPrecessionMatrix; use buildPrecessionNutationMatrix");
  assert.ok((appSrc.match(/\bbuildPrecessionNutationMatrix\(/g) || []).length >= 3, "app.js must call buildPrecessionNutationMatrix at all 3 sites");

  // 3. QA #3 BLOCKER 6: local calendar date formatting (zero new Date().toISOString().slice(0, 10) rollover)
  assert.ok(appSrc.includes("function formatLocalDateIso("), "app.js must define formatLocalDateIso");
  assert.strictEqual(/new Date\(\)\.toISOString\(\)\.slice\(0,\s*10\)/.test(appSrc), false, "app.js must not use new Date().toISOString().slice(0, 10) for local calendar dates");

  // 4. QA #2 BLOCKER 1: AR exit with restore: false resets appView & dispatches SET_VIEW + SET_VIEW_TRANSFORM
  const onModeChangeIdx = appSrc.indexOf("onModeChange: ({ active }) => {");
  assert.ok(onModeChangeIdx > 0);
  const onModeChangeBlock = appSrc.slice(onModeChangeIdx, onModeChangeIdx + 2200);
  assert.ok(onModeChangeBlock.includes('if (appView === "skysight")'), "onModeChange({ active: false }) must reset stuck skysight appView when snap === null");
  assert.ok(onModeChangeBlock.includes("ACTION_TYPES.SET_VIEW"), "onModeChange({ active: false }) must dispatch SET_VIEW when snap === null");
  assert.ok(onModeChangeBlock.includes("ACTION_TYPES.SET_VIEW_TRANSFORM"), "onModeChange({ active: false }) must dispatch SET_VIEW_TRANSFORM when snap === null");

  // 5. QA #2 BLOCKER 2: damping settle calls applySkyAtContinuousOffset(targetOffset, false, true), onScrubEnd settles before setPlaying(true), stearns-margins dead code removed
  const dampIdx = appSrc.indexOf("const diff = targetOffset - renderedOffset;");
  assert.ok(dampIdx > 0);
  const dampBlock = appSrc.slice(dampIdx, dampIdx + 900);
  assert.ok(dampBlock.includes("Math.abs(diff) <= eps * 2"), "damping loop must settle directly when |diff| <= eps * 2");
  assert.ok(dampBlock.includes("applySkyAtContinuousOffset(targetOffset, false, true);"), "damping loop must call non-scrubbing settle pass");
  const scrubEndIdx = appSrc.indexOf("onScrubEnd: () => {");
  assert.ok(scrubEndIdx > 0);
  const scrubEndBlock = appSrc.slice(scrubEndIdx, scrubEndIdx + 320);
  assert.ok(
    scrubEndBlock.indexOf("applySkyAtContinuousOffset(targetOffset, false, true);") >= 0 &&
    scrubEndBlock.indexOf("applySkyAtContinuousOffset(targetOffset, false, true);") < scrubEndBlock.indexOf("setPlaying(true);"),
    "mobileInstruments.onScrubEnd must settle sky before resuming playback"
  );
  const structElseIdx = marginsSrc.indexOf("if (structuralChanged) {");
  assert.ok(structElseIdx > 0);
  const structBlock = marginsSrc.slice(structElseIdx, structElseIdx + 1400);
  assert.strictEqual(structBlock.includes("if (!isPlaybackTick && currentCatalogs)"), false, "stearns-margins.js must not keep unreachable !isPlaybackTick branches inside else of structuralChanged");

  // 6. QA #2 BLOCKER 3: skipTruthBusDispatch prevents double computeVerifiedTruthSnapshot & torn intermediate SET_OBSERVATION
  assert.ok(appSrc.includes("applySkyAtContinuousOffset(0, false, true, { skipTruthBusDispatch: true });"), "applyBirthProfileUpdate birth mode must suppress intermediate SET_OBSERVATION");
  assert.ok(appSrc.includes("applySkyAtContinuousOffset(renderedOffset, false, false, { skipTruthBusDispatch: true });"), "applyBirthProfileUpdate local mode must suppress intermediate SET_OBSERVATION");
  assert.ok(appSrc.includes("if (!skipTruthBusDispatch) {"), "applySkyAtContinuousOffset must honor skipTruthBusDispatch");

  // 7. QA #2 BLOCKER 4: teardownActiveFocus (delegated by clearSkyDemo) restores prevFormulaStack without clearing selection + 3D globe clicks delegate to selectCanonicalTarget
  const teardownIdx = appSrc.indexOf("function teardownActiveFocus(");
  assert.ok(teardownIdx > 0, "app.js must define consolidated teardownActiveFocus()");
  const teardownBlock = appSrc.slice(teardownIdx, teardownIdx + 2800);
  assert.ok(
    teardownBlock.includes("replaceAtlasStack(prevFormulaStack") &&
    teardownBlock.includes("if (!prevFormulaStack || prevFormulaStack.length === 0)") &&
    teardownBlock.includes("ACTION_TYPES.CLEAR_SELECTION"),
    "teardownActiveFocus must only dispatch CLEAR_SELECTION when prevFormulaStack is not restored"
  );
  const clearDemoIdx = appSrc.indexOf("function clearSkyDemo(");
  assert.ok(clearDemoIdx > 0 && appSrc.slice(clearDemoIdx, clearDemoIdx + 600).includes("teardownActiveFocus("), "clearSkyDemo must delegate cleanly to teardownActiveFocus()");
  assert.ok(
    appSrc.includes("selectCanonicalTarget(hit.entityIndex, { toggle: true, openDetails: true });"),
    "3D globe entity clicks must delegate cleanly to selectCanonicalTarget so all active demos clear"
  );

  // 8. QA #2 BLOCKER 5: locked veil 3rd-tap rejection reverts/preserves actual active veil across desktop & mobile
  assert.ok(appSrc.includes('return setSkyVeilMode(meta?.canonicalVeil || (veilId === "all" ? "figures" : veilId));'), "app.js onSelectVeil must return boolean acceptance result");
  assert.ok((desktopSrc.match(/if \(accepted === false\)/g) || []).length >= 2, "desktop-instruments.js must revert veil highlight when onSelectVeil returns false");
  assert.ok((mobileSrc.match(/if \(accepted === false\)/g) || []).length >= 2, "mobile-instruments.js must revert veil highlight when onSelectVeil returns false");

  // 9. QA #2 BLOCKER 6: commerce-studio subscribes to SET_OBSERVATION & SET_LAYERS and forwards storefront parity params
  assert.ok(commerceSrc.includes("ACTION_TYPES.SET_OBSERVATION"), "commerce-studio.js must refresh on SET_OBSERVATION");
  assert.ok(commerceSrc.includes("ACTION_TYPES.SET_LAYERS"), "commerce-studio.js must refresh on SET_LAYERS");
  assert.ok(commerceSrc.includes("ctx.buildStorefrontUrl") && commerceSrc.includes("tzOffset") && commerceSrc.includes("duneTheater") && commerceSrc.includes('"beams"'), "commerce-studio.js must forward full storefront parity params on #order-full-store-link");

  // 10. QA #2 BLOCKER 7: zero Law 2 orbDeg/angleDeg ?? 0 coercions, Mean Node fidelity, & stearns-margins SET_PROFILE timeStr/timeUnknown signature
  assert.strictEqual(appSrc.includes("toFiniteNumberOrNull(h.orbDeg) ?? 0.0"), false, "app.js must not fabricate 0.0 orbDeg");
  assert.strictEqual(appSrc.includes("toFiniteNumberOrNull(dirBeam.angleDeg) ?? 0"), false, "app.js must not coerce dirBeam.angleDeg to 0");
  assert.strictEqual(appSrc.includes("toFiniteNumberOrNull(beat.realDate.aspectAngle) ?? 0"), false, "app.js must not coerce beat.realDate.aspectAngle to 0");
  assert.ok(appSrc.includes('if (canonical === "Mean North Node") return natalChart.meanNorthNodeSign || null;'), "app.js must resolve Mean North Node to meanNorthNodeSign");
  const setProfIdx = marginsSrc.indexOf('if (actType === "SET_PROFILE" || actType === "SELECT_PERSONA")');
  assert.ok(setProfIdx > 0);
  const setProfBlock = marginsSrc.slice(setProfIdx, setProfIdx + 900);
  assert.ok(setProfBlock.includes("prof.timeStr") && setProfBlock.includes("prof.timeUnknown"), "stearns-margins.js SET_PROFILE change signature must include timeStr and timeUnknown");
});
