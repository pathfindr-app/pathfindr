/**
 * Map of the Heavens — Canonical `SceneDirective` Script-to-Code Compiler
 * ========================================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Implements the deterministic Code-First -> Script-Second -> Fail-Closed VETO
 * pipeline obeying `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`:
 *
 *   1. Code-First: Computes verified astronomical & astrological truth FIRST
 *      via `truth-engine.js` (`computeVerifiedTruthSnapshot`, `reconcileTropicalAndIau`),
 *      `compass-engine.js` (`COMPASS_ASPECTS`, `toFiniteNumberOrNull`, `projectJ2000ToLiveAltAz`),
 *      `astro-consensus-matrix.js` (`CONSENSUS_*`), and `sky-demo-layer.js`
 *      (`computeTropicalWedgeSpec`).
 *   2. Script-Second: Assembles beat narration, chalk, and formula copy directly
 *      from the verified `SceneDirective` and `CONSENSUS_*` dictionaries.
 *   3. Fail-Closed VETO: Audits EVERY beat and step through `auditTruthClaims`
 *      + `enforceTruthVeto` and throws a hard `TRUTH_VETO` Error on any blocking
 *      factual, Law 2, Law 3, Noon-chart, or PII defect.
 */

import {
  CONSENSUS_ASPECTS,
  CONSENSUS_BODIES,
  CONSENSUS_ELEMENTS,
  CONSENSUS_HOUSES,
  CONSENSUS_RETROGRADE,
  CONSENSUS_SIGNS,
  buildSkyFormulaBreakdown,
  computeAspectDirectionality,
} from "../data/astro-consensus-matrix.js";
import {
  COMPASS_ASPECTS,
  computeEclipticDeltaDeg,
  evaluateCompassMeasurement,
  findCompassAspectForDelta,
  mod360 as strictMod360,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import {
  buildSkyMatrix,
  computeBodyEclipticLonDeg,
  computeBodyJ2000UnitVec,
  computeDeltaTSec,
  computeTimeState,
  eclipticLonLatToJ2000Vec,
} from "../ephemeris/ephemeris.js";
import {
  LEGACY_PII_PATTERNS,
  auditTruthClaims,
  computeVerifiedTruthSnapshot,
  enforceTruthVeto,
  reconcileTropicalAndIau,
} from "../ephemeris/truth-engine.js";
import { computeTropicalWedgeSpec } from "../render/sky-demo-layer.js";

export const SCENE_DIRECTIVE_SCHEMA_VERSION = "heavens.scene-directive.v1";

const VALID_CHECKPOINTS = new Set(["chapter", "step", "midpoint", null]);
const VALID_LAYER_MODES = new Set([
  "intro",
  "birth",
  "live",
  "dual_transit",
  "ecliptic",
  "sign_compare",
  "houses",
  "rim_beacon",
  "elements",
  "precession",
  "retrograde",
  "portal",
]);
const VALID_VEIL_MODES = new Set(["spotlight", "zodiac_belt", "off"]);
const VALID_FRAMINGS = new Set(["wide", "medium", "tight"]);

const HARD_PII_PATTERNS_ALWAYS_BLOCKED = Object.freeze([
  /1991-06-20/i,
  /June\s+20(?:th)?,?\s*1991/i,
  /Jun\s+20,?\s*1991/i,
  /\bWinchester\b/i,
]);

const EPHEMERIS_3D_BODIES = new Set([
  "Sun", "Moon", "Mercury", "Venus", "Mars",
  "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);

const VALID_IAU_88_NAMES = new Set([
  "Andromeda", "Antlia", "Apus", "Aquarius", "Aquila", "Ara", "Aries", "Auriga",
  "Bootes", "Bo\u00f6tes", "Caelum", "Camelopardalis", "Cancer", "Canes Venatici",
  "Canis Major", "Canis Minor", "Capricornus", "Carina", "Cassiopeia", "Centaurus",
  "Cepheus", "Cetus", "Chamaeleon", "Circinus", "Columba", "Coma Berenices",
  "Corona Australis", "Corona Borealis", "Corvus", "Crater", "Crux", "Cygnus",
  "Delphinus", "Dorado", "Draco", "Equuleus", "Eridanus", "Fornax", "Gemini",
  "Grus", "Hercules", "Horologium", "Hydra", "Hydrus", "Indus", "Lacerta", "Leo",
  "Leo Minor", "Lepus", "Libra", "Lupus", "Lynx", "Lyra", "Mensa", "Microscopium",
  "Monoceros", "Musca", "Norma", "Octans", "Ophiuchus", "Orion", "Pavo", "Pegasus",
  "Perseus", "Phoenix", "Pictor", "Pisces", "Piscis Austrinus", "Puppis", "Pyxis",
  "Reticulum", "Sagitta", "Sagittarius", "Scorpius", "Sculptor", "Scutum", "Serpens",
  "Sextans", "Taurus", "Telescopium", "Triangulum", "Triangulum Australe", "Tucana",
  "Ursa Major", "Ursa Minor", "Vela", "Virgo", "Volans", "Vulpecula",
]);
const VALID_IAU_LOWER_MAP = new Map(
  Array.from(VALID_IAU_88_NAMES).map((n) => [n.toLowerCase(), n])
);

const PREFERRED_RIM_BEACON_ORDER = Object.freeze([
  "Mars",
  "Jupiter",
  "Saturn",
  "Venus",
  "Mercury",
  "Moon",
  "Sun",
  "Uranus",
  "Neptune",
  "Pluto",
]);

function createTruthVetoError(message, vetoReceipt, context = {}) {
  const err = new Error(message);
  err.name = "TruthVetoError";
  err.code = "TRUTH_VETO";
  err.vetoReceipt = vetoReceipt;
  err.defects = vetoReceipt?.blockingDefects || [];
  err.context = context;
  return err;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function jdUtcToIsoUtc(jdUtc) {
  const safeJd = toFiniteNumberOrNull(jdUtc);
  if (safeJd === null) return null;
  const ms = Math.round((safeJd - 2440587.5) * 86400000.0);
  if (!Number.isFinite(ms)) return null;
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

function isValidUnitVec3(vec) {
  if (!vec || (!Array.isArray(vec) && !ArrayBuffer.isView(vec)) || vec.length < 3) {
    return false;
  }
  const x = toFiniteNumberOrNull(vec[0]);
  const y = toFiniteNumberOrNull(vec[1]);
  const z = toFiniteNumberOrNull(vec[2]);
  if (x === null || y === null || z === null) return false;
  const len = Math.hypot(x, y, z);
  return Number.isFinite(len) && len > 1e-6;
}

function normalizeDirectionalityLabel(dirInput) {
  if (!dirInput) return "Applying";
  const raw = typeof dirInput === "string"
    ? dirInput
    : (typeof dirInput.motionState === "string" ? dirInput.motionState : "");
  const low = raw.trim().toLowerCase();
  if (low.includes("exact")) return "Exact";
  if (low.includes("separat")) return "Separating";
  if (low.includes("apply")) return "Applying";
  return "Applying";
}

function deriveFraming(zoom, explicitFraming) {
  if (typeof explicitFraming === "string" && VALID_FRAMINGS.has(explicitFraming)) {
    return explicitFraming;
  }
  if (zoom <= 1.15) return "wide";
  if (zoom <= 1.48) return "medium";
  return "tight";
}

function isExplicitUserNamedKyle(displayName, truthSnapshot) {
  const cleanName = String(displayName || "").trim();
  if (!/^kyle\b/i.test(cleanName)) return false;
  const dateStr = String(truthSnapshot?.profile?.dateStr || "");
  const label = String(truthSnapshot?.profile?.label || "");
  if (/1991-06-20/i.test(dateStr) || /\bWinchester\b/i.test(label)) {
    return false;
  }
  return true;
}

function sanitizeCopyForExplicitKyleUser(text, displayName) {
  const str = String(text || "");
  const cleanName = String(displayName || "").trim();
  if (!cleanName) return str;
  const firstToken = cleanName.split(/\s+/)[0];
  const esc = firstToken.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return str.replace(new RegExp(`\\b${esc}(?:['\u2019]s?)?\\b`, "gi"), "Guest");
}

/**
 * Select a real, currently below-horizon live planet (`altDeg < 0`) with a verified
 * J2000 unit vector from `truthSnapshot` so the Rim Beacon teaching beat illuminates
 * a genuine below-horizon body on the outer rim.
 *
 * Strictly obeys Law 1 & Law 2: returns `null` if no valid snapshot/planet exists.
 */
export function selectBelowHorizonPlanet(
  truthSnapshot,
  { preferredBodies = PREFERRED_RIM_BEACON_ORDER, tone = "cyan" } = {}
) {
  if (!truthSnapshot || !Array.isArray(truthSnapshot.livePlacements) || !truthSnapshot.livePlacements.length) {
    return null;
  }

  const orderMap = new Map(preferredBodies.map((name, idx) => [name, idx]));

  const pickFromRecords = (records) => {
    const below = [];
    for (const p of records) {
      const alt = toFiniteNumberOrNull(p?.horizontal?.altDeg);
      const az = toFiniteNumberOrNull(p?.horizontal?.azDeg);
      const vec = p?.astronomical?.j2000Vec;
      if (alt === null || az === null || alt >= 0 || !isValidUnitVec3(vec)) continue;
      below.push({
        name: p.name,
        altDeg: alt,
        azDeg: az,
        j2000Vec: [Number(vec[0]), Number(vec[1]), Number(vec[2])],
        prefRank: orderMap.has(p.name) ? orderMap.get(p.name) : 99,
        // Prefer planets comfortably below the horizon (-45°..-4°) so rim beacon is unambiguous
        depthScore: alt <= -4 && alt >= -55 ? 0 : 1,
      });
    }
    if (!below.length) return null;
    below.sort((a, b) => {
      if (a.depthScore !== b.depthScore) return a.depthScore - b.depthScore;
      if (a.prefRank !== b.prefRank) return a.prefRank - b.prefRank;
      return a.altDeg - b.altDeg;
    });
    const chosen = below[0];
    return {
      active: true,
      bodyName: chosen.name,
      j2000Vec: chosen.j2000Vec,
      altDeg: Number(chosen.altDeg.toFixed(2)),
      azimuthDeg: Number(chosen.azDeg.toFixed(2)),
      tone: tone === "gold" ? "gold" : "cyan",
    };
  };

  const directHit = pickFromRecords(truthSnapshot.livePlacements);
  if (directHit) return directHit;

  // Rare edge case: if an extreme stellium puts all 10 live planets above the horizon
  // at this exact instant, project the same live J2000 vectors 12 hours later when
  // Earth has rotated 180° so a real planet is guaranteed below the local horizon.
  const obs = truthSnapshot.observation;
  const baseJd = toFiniteNumberOrNull(obs?.jdUtc);
  const latDeg = toFiniteNumberOrNull(obs?.latDeg);
  const lonDeg = toFiniteNumberOrNull(obs?.lonDeg);
  if (baseJd === null || latDeg === null || lonDeg === null) return null;

  const shiftedJd = baseJd + 0.5;
  const ts = computeTimeState({
    jdUtc: shiftedJd,
    lonDeg,
    tzOffsetStr: obs?.tzOffsetStr || "+00:00",
  });
  const skyMat = buildSkyMatrix(ts.lstDeg, latDeg, shiftedJd);
  const shiftedRecords = truthSnapshot.livePlacements.map((p) => {
    const vec = p?.astronomical?.j2000Vec;
    const hz = isValidUnitVec3(vec) ? projectJ2000ToLiveAltAz(vec, skyMat) : null;
    return { ...p, horizontal: hz };
  });
  const shiftedHit = pickFromRecords(shiftedRecords);
  if (!shiftedHit) return null;
  return {
    ...shiftedHit,
    shiftedObservationIso: jdUtcToIsoUtc(shiftedJd),
  };
}

/**
 * Resolve an exact UTC ISO observation timestamp (searching hourly offsets within ±12h
 * of `baseJdUtc`) that places all featured `targetLons` cleanly above the observer's
 * local horizon (`altDeg > 0`), maximizing the minimum altitude across targets.
 *
 * Strictly obeys Law 1 & Law 2 (skips any non-finite/nullish longitude via `toFiniteNumberOrNull`).
 */
export function resolveInFrameObservationTimestamp({
  targetLons = [],
  targetBodies = [],
  baseJdUtc = null,
  baseIso = null,
  latDeg = 47.6062,
  lonDeg = -122.3321,
  tzOffsetStr = "+00:00",
  obliquityDeg = 23.43929111,
  minPreferredAltDeg = 14.0,
} = {}) {
  let startJd = toFiniteNumberOrNull(baseJdUtc);
  if (startJd === null && typeof baseIso === "string" && baseIso.trim()) {
    const ms = toFiniteNumberOrNull(Date.parse(baseIso.trim()));
    if (ms !== null) startJd = ms / 86400000.0 + 2440587.5;
  }
  if (startJd === null) {
    startJd = Date.now() / 86400000.0 + 2440587.5;
  }

  const safeLat = toFiniteNumberOrNull(latDeg) ?? 0;
  const safeLon = toFiniteNumberOrNull(lonDeg) ?? 0;
  const safeObl = toFiniteNumberOrNull(obliquityDeg) ?? 23.43929111;
  const startDtDays = (toFiniteNumberOrNull(computeDeltaTSec(startJd)) ?? 69.2) / 86400.0;
  const startJdTt = startJd + startDtDays;

  const rawTargets = Array.isArray(targetLons) ? targetLons : [targetLons];
  const bodyList = Array.isArray(targetBodies) ? targetBodies : [];
  const targetVecs = [];
  for (let i = 0; i < rawTargets.length; i++) {
    const entry = rawTargets[i];
    const obj = entry && typeof entry === "object" ? entry : null;
    const bodyName = obj?.bodyName || (typeof bodyList[i] === "string" ? bodyList[i] : null);
    const lon = strictMod360(obj ? obj.eclLonDeg : entry);
    let vec = obj && isValidUnitVec3(obj.j2000Vec) ? obj.j2000Vec : null;
    if (!vec && bodyName && EPHEMERIS_3D_BODIES.has(bodyName)) {
      const computed = computeBodyJ2000UnitVec(bodyName, startJdTt);
      if (isValidUnitVec3(computed)) vec = computed;
    }
    if (!vec && lon !== null) {
      vec = eclipticLonLatToJ2000Vec(lon, 0.0, startJd, safeObl);
    }
    if (vec) {
      targetVecs.push({
        eclLonDeg: lon,
        bodyName: bodyName || null,
        vec,
      });
    }
  }
  // Also allow body-only targets passed via targetBodies beyond targetLons
  for (let i = rawTargets.length; i < bodyList.length; i++) {
    const bodyName = typeof bodyList[i] === "string" ? bodyList[i] : null;
    if (bodyName && EPHEMERIS_3D_BODIES.has(bodyName)) {
      const vec = computeBodyJ2000UnitVec(bodyName, startJdTt);
      if (isValidUnitVec3(vec)) {
        targetVecs.push({ eclLonDeg: strictMod360(computeBodyEclipticLonDeg(bodyName, startJdTt)), bodyName, vec });
      }
    }
  }

  if (!targetVecs.length) {
    return {
      jdUtc: startJd,
      iso: jdUtcToIsoUtc(startJd),
      minAltDeg: null,
      allAboveHorizon: true,
      targetPositions: [],
    };
  }

  const evalAtJd = (jd) => {
    const ts = computeTimeState({ jdUtc: jd, lonDeg: safeLon, tzOffsetStr });
    const skyMat = buildSkyMatrix(ts.lstDeg, safeLat, jd);
    let minAlt = Infinity;
    let sumAlt = 0;
    const positions = [];
    for (const tv of targetVecs) {
      const hz = projectJ2000ToLiveAltAz(tv.vec, skyMat);
      const alt = toFiniteNumberOrNull(hz?.altDeg) ?? -90;
      const az = toFiniteNumberOrNull(hz?.azDeg) ?? 0;
      if (alt < minAlt) minAlt = alt;
      sumAlt += alt;
      positions.push({
        eclLonDeg: tv.eclLonDeg,
        altDeg: Number(alt.toFixed(2)),
        azDeg: Number(az.toFixed(2)),
        aboveHorizon: alt >= 0,
      });
    }
    return { jdUtc: jd, minAltDeg: minAlt, avgAltDeg: sumAlt / targetVecs.length, positions };
  };

  // Evaluate base instant first — keep it unmodified if all featured targets are already comfortably high
  let best = evalAtJd(startJd);
  if (best.minAltDeg >= minPreferredAltDeg) {
    return {
      jdUtc: best.jdUtc,
      iso: jdUtcToIsoUtc(best.jdUtc),
      minAltDeg: Number(best.minAltDeg.toFixed(2)),
      allAboveHorizon: best.minAltDeg > 0,
      targetPositions: best.positions,
    };
  }

  // Search ±1h .. ±12h around base instant to find cleanest in-frame window
  for (let h = 1; h <= 12; h++) {
    for (const sign of [1, -1]) {
      const cand = evalAtJd(startJd + (sign * h) / 24.0);
      if (
        cand.minAltDeg > best.minAltDeg + 0.05 ||
        (Math.abs(cand.minAltDeg - best.minAltDeg) <= 0.05 && cand.avgAltDeg > best.avgAltDeg)
      ) {
        best = cand;
      }
    }
  }

  return {
    jdUtc: best.jdUtc,
    iso: jdUtcToIsoUtc(best.jdUtc),
    minAltDeg: Number(best.minAltDeg.toFixed(2)),
    allAboveHorizon: best.minAltDeg > 0,
    targetPositions: best.positions,
  };
}

/**
 * Resolve validated `tropicalWedges` via `computeTropicalWedgeSpec` (strictly skipping
 * any `null` outputs) while deriving strictly truthful background `iauConstellations`
 * via `reconcileTropicalAndIau`.
 */
function buildValidatedWedges(wedgeInputs = []) {
  const wedges = [];
  const seenKey = new Set();
  for (const w of Array.isArray(wedgeInputs) ? wedgeInputs : []) {
    if (w == null) continue;
    const rawLon = typeof w === "number" || typeof w === "string" ? w : w.eclLonDeg;
    const opts = typeof w === "object"
      ? {
          signName: w.signName,
          tone: w.tone,
          alpha: w.alpha,
          showTicks: w.showTicks,
          showGates: w.showGates,
        }
      : {};
    const spec = computeTropicalWedgeSpec(rawLon, opts);
    if (!spec) continue;
    const key = `${spec.signIndex}:${spec.tone || "default"}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    wedges.push(spec);
  }
  return wedges;
}

function resolveTruthfulIauConstellations(explicitNames, truthSnapshot, bodyRefs = []) {
  const out = [];
  const pushValidIau = (name) => {
    if (typeof name !== "string") return;
    const trimmed = name.trim();
    if (!trimmed) return;
    // Reject non-IAU tropical names like "Scorpio" or "Capricorn" (Law 3)
    const canonical = VALID_IAU_LOWER_MAP.get(trimmed.toLowerCase());
    if (!canonical) return;
    if (!out.includes(canonical)) {
      out.push(canonical);
    }
  };
  for (const n of Array.isArray(explicitNames) ? explicitNames : []) {
    pushValidIau(n);
  }
  if (!out.length && truthSnapshot) {
    for (const ref of Array.isArray(bodyRefs) ? bodyRefs : []) {
      const rec = ref?.isNatal
        ? truthSnapshot.natalByName?.[ref.body]
        : truthSnapshot.liveByName?.[ref.body];
      if (rec?.astronomical?.iauName) {
        pushValidIau(rec.astronomical.iauName);
      }
    }
  }
  return out;
}

function buildEpochTruthSnapshot(baseSnapshot, observationIso, catalogs = null, cacheMap = null) {
  if (!baseSnapshot || typeof observationIso !== "string" || !observationIso.trim()) {
    return baseSnapshot;
  }
  const key = observationIso.trim();
  if (cacheMap && cacheMap.has(key)) return cacheMap.get(key);
  const obsMs = toFiniteNumberOrNull(Date.parse(key));
  const baseJdUtc = toFiniteNumberOrNull(baseSnapshot?.observation?.jdUtc);
  if (obsMs === null) return baseSnapshot;
  const obsJdUtc = obsMs / 86400000.0 + 2440587.5;
  if (baseJdUtc !== null && Math.abs(obsJdUtc - baseJdUtc) <= 0.01) {
    if (cacheMap) cacheMap.set(key, baseSnapshot);
    return baseSnapshot;
  }
  const obsJdTt = obsJdUtc + (toFiniteNumberOrNull(computeDeltaTSec(obsJdUtc)) ?? 69.2) / 86400.0;
  const liveByName = {};
  for (const bodyName of EPHEMERIS_3D_BODIES) {
    const lon = strictMod360(computeBodyEclipticLonDeg(bodyName, obsJdTt));
    if (lon === null) continue;
    const rec = reconcileTropicalAndIau({
      eclLonDeg: lon,
      jdUtc: obsJdUtc,
      catalogs,
    });
    if (rec) {
      liveByName[bodyName] = {
        ...(baseSnapshot?.liveByName?.[bodyName] || {}),
        name: bodyName,
        tropical: rec.tropical,
        astronomical: rec.astronomical,
      };
    }
  }
  const epochSnap = {
    ...baseSnapshot,
    observation: {
      ...(baseSnapshot.observation || {}),
      jdUtc: obsJdUtc,
      jdTt: obsJdTt,
      isoUtc: key,
    },
    liveByName,
  };
  if (cacheMap) cacheMap.set(key, epochSnap);
  return epochSnap;
}

/**
 * Build & fail-closed verify a single beat's canonical `beat.sceneDirective` matching
 * the Section 4 wire contract. Throws `TruthVetoError` (`code: "TRUTH_VETO"`) on
 * ANY Tier 4/5 blocking defect.
 */
export function buildSceneDirectiveBeat(spec = {}, truthSnapshot, opts = {}) {
  if (!truthSnapshot || typeof truthSnapshot !== "object" || !truthSnapshot.natalByName) {
    const veto = enforceTruthVeto(auditTruthClaims([], null));
    throw createTruthVetoError(
      `SceneDirective VETO (${spec.beatId || "unknown"}): missing verified truthSnapshot.`,
      veto,
      { beatId: spec.beatId || null }
    );
  }

  const beatId = String(spec.beatId || "beat_unnamed").trim();
  const checkpoint = VALID_CHECKPOINTS.has(spec.checkpoint) ? spec.checkpoint : null;
  const layerMode = VALID_LAYER_MODES.has(spec.layerMode) ? spec.layerMode : "intro";
  const timeUnknown = Boolean(truthSnapshot.timeUnknown || truthSnapshot.profile?.timeUnknown);
  const displayName = opts.displayName ?? spec.displayName ?? "";
  const isNamedKyle = isExplicitUserNamedKyle(displayName, truthSnapshot);

  // 1. Camera (clamped strictly within [1.0, 2.1] and easeSec [1.0, 1.4])
  const rawZoom = toFiniteNumberOrNull(spec.camera?.zoom);
  const zoom = Number(clamp(rawZoom ?? 1.0, 1.0, 2.1).toFixed(2));
  const rawEase = toFiniteNumberOrNull(spec.camera?.easeSec);
  const easeSec = Number(clamp(rawEase ?? 1.2, 1.0, 1.4).toFixed(2));
  const camera = {
    zoom,
    focus: typeof spec.camera?.focus === "string" && spec.camera.focus.trim()
      ? spec.camera.focus.trim()
      : "center",
    framing: deriveFraming(zoom, spec.camera?.framing),
    easeSec,
  };

  // 2. Below-Horizon Rim Beacon vs. In-Frame Rotation
  let demoRimBeacon = false;
  let observationIso =
    typeof spec.observationIso === "string" && spec.observationIso.trim()
      ? spec.observationIso.trim()
      : null;

  if (spec.demoRimBeacon) {
    let beacon = null;
    if (spec.demoRimBeacon === true) {
      beacon = selectBelowHorizonPlanet(truthSnapshot, { tone: spec.rimBeaconTone || "cyan" });
    } else if (typeof spec.demoRimBeacon === "object") {
      beacon = spec.demoRimBeacon;
    }
    const altVal = toFiniteNumberOrNull(beacon?.altDeg);
    const azVal = toFiniteNumberOrNull(beacon?.azimuthDeg);
    if (!beacon || !beacon.active || altVal === null || altVal >= 0 || azVal === null || !isValidUnitVec3(beacon.j2000Vec)) {
      const defect = {
        index: -1,
        code: "INVALID_RIM_BEACON",
        severity: "blocking",
        message: `Beat "${beatId}" requested demoRimBeacon without a verified below-horizon planet (altDeg < 0, finite j2000Vec).`,
      };
      const veto = { verdict: "VETO", blockingDefects: [defect], summary: defect.message };
      throw createTruthVetoError(veto.summary, veto, { beatId });
    }
    if (beacon.shiftedObservationIso && !observationIso) {
      observationIso = beacon.shiftedObservationIso;
    }
    demoRimBeacon = {
      active: true,
      bodyName: String(beacon.bodyName),
      j2000Vec: [Number(beacon.j2000Vec[0]), Number(beacon.j2000Vec[1]), Number(beacon.j2000Vec[2])],
      altDeg: Number(altVal.toFixed(2)),
      azimuthDeg: Number(azVal.toFixed(2)),
      tone: beacon.tone === "gold" ? "gold" : "cyan",
    };
  }

  const rotateToLons = demoRimBeacon
    ? []
    : (Array.isArray(spec.rotateToLons) ? spec.rotateToLons : [])
        .map((l) => strictMod360(l))
        .filter((l) => l !== null)
        .map((l) => Number(l.toFixed(3)));

  // 3. Clutter Dimming
  const dimBackgroundStars = Boolean(spec.clutterDim?.dimBackgroundStars);
  const veilMode = VALID_VEIL_MODES.has(spec.clutterDim?.veilMode)
    ? spec.clutterDim.veilMode
    : (dimBackgroundStars ? "spotlight" : "off");
  const rawStarDim = toFiniteNumberOrNull(spec.clutterDim?.starDimFactor);
  const starDimFactor = Number(
    clamp(rawStarDim ?? (dimBackgroundStars ? 0.35 : 1.0), 0.25, 1.0).toFixed(2)
  );
  const clutterDim = {
    dimBackgroundStars,
    veilMode,
    starDimFactor,
  };

  // 4. Spotlight
  const rawActiveHouse = toFiniteNumberOrNull(spec.spotlight?.activeHouse);
  const activeHouse = rawActiveHouse !== null ? Math.round(rawActiveHouse) : null;
  const focusedTransitName =
    typeof spec.spotlight?.focusedTransitName === "string" && spec.spotlight.focusedTransitName.trim()
      ? spec.spotlight.focusedTransitName.trim()
      : null;
  const focusedTransitNames = Array.isArray(spec.spotlight?.focusedTransitNames)
    ? spec.spotlight.focusedTransitNames.filter((n) => typeof n === "string" && n.trim())
    : [];
  const focusedNatalLabel =
    typeof spec.spotlight?.focusedNatalLabel === "string" && spec.spotlight.focusedNatalLabel.trim()
      ? spec.spotlight.focusedNatalLabel.trim()
      : null;
  const focusedNatalBodies = Array.isArray(spec.spotlight?.focusedNatalBodies)
    ? spec.spotlight.focusedNatalBodies.filter((n) => typeof n === "string" && n.trim())
    : [];
  const houseHighlightBodies = Array.isArray(spec.spotlight?.houseHighlightBodies)
    ? spec.spotlight.houseHighlightBodies.filter((n) => typeof n === "string" && n.trim())
    : [];

  const spotlight = {
    focusedTransitName,
    focusedTransitNames,
    focusedNatalLabel,
    focusedNatalBodies,
    showEclipticTrack: Boolean(spec.spotlight?.showEclipticTrack),
    showZodiacWheelDivisions: Boolean(spec.spotlight?.showZodiacWheelDivisions),
    activeHouse,
    houseHighlightBodies,
  };

  // 5. Validated Tropical Wedges & Truthful IAU Constellations
  const tropicalWedges = buildValidatedWedges(spec.tropicalWedges);
  const iauConstellations = resolveTruthfulIauConstellations(
    spec.iauConstellations,
    truthSnapshot,
    spec.iauBodyRefs
  );

  // 6. Verified Aspect Beam (if present)
  let aspectBeam = null;
  const extraDefects = [];
  if (spec.aspectBeam && typeof spec.aspectBeam === "object") {
    const ab = spec.aspectBeam;
    const fromLonDeg = strictMod360(ab.fromLonDeg);
    const toLonDeg = strictMod360(ab.toLonDeg);
    const angleDeg = toFiniteNumberOrNull(ab.angleDeg);
    const orbDeg = toFiniteNumberOrNull(ab.orbDeg);

    if (fromLonDeg === null || toLonDeg === null || angleDeg === null || orbDeg === null) {
      extraDefects.push({
        index: -1,
        code: "INVALID_ASPECT_BEAM_COORDS",
        severity: "blocking",
        message: `Beat "${beatId}" aspectBeam supplied non-finite coordinate or orb (Law 2 violation).`,
      });
    } else {
      // Verify aspect angle directly against single COMPASS_ASPECTS orb contract!
      const delta = computeEclipticDeltaDeg(fromLonDeg, toLonDeg);
      const targetAsp = COMPASS_ASPECTS.find(
        (a) => a.name.toLowerCase() === String(ab.aspectName || "").trim().toLowerCase()
      );
      if (!targetAsp || delta === null || Math.abs(delta - targetAsp.angle) > targetAsp.maxOrb + 0.05) {
        extraDefects.push({
          index: -1,
          code: "ASPECT_BEAM_OUT_OF_ORB",
          severity: "blocking",
          message: `Beat "${beatId}" aspectBeam claims ${ab.fromBody} ${ab.aspectName} ${ab.toNatalBody}, but Δλ=${delta !== null ? delta.toFixed(2) : "?"}° exceeds COMPASS_ASPECTS maxOrb.`,
        });
      }
      aspectBeam = {
        fromBody: String(ab.fromBody || ""),
        fromLonDeg: Number(fromLonDeg.toFixed(3)),
        fromSign: String(ab.fromSign || ""),
        toNatalBody: String(ab.toNatalBody || ""),
        toLonDeg: Number(toLonDeg.toFixed(3)),
        toSign: String(ab.toSign || ""),
        aspectName: String(ab.aspectName || ""),
        angleDeg: Number(angleDeg),
        orbDeg: Number(orbDeg.toFixed(2)),
        directionality: normalizeDirectionalityLabel(ab.directionality),
      };
    }
  }

  // 7. Assemble Truth Claims & Run Tier 4 Audit + Tier 5 VETO
  const truthClaims = Array.isArray(spec.truthClaims) ? [...spec.truthClaims] : [];

  // House spotlight claim -> automatically vetoes timeUnknown fake houses or wrong house numbers
  if (spotlight.activeHouse !== null) {
    truthClaims.push({
      kind: "house",
      claimedHouse: spotlight.activeHouse,
      body: spotlight.houseHighlightBodies[0] || undefined,
      isNatal: true,
    });
  }

  // Live OR future-date aspectBeam -> ALWAYS verify against true ephemeris (NO unverified bypass!)
  if (aspectBeam) {
    const usesFutureOrAlternateDate = Boolean(spec.isFutureRealDate || spec.skipLiveAspectAudit);
    const futureObsIso = observationIso || (typeof spec.realDate?.iso === "string" ? spec.realDate.iso.trim() : null);
    const liveLonTol = toFiniteNumberOrNull(opts.maxDegError) ?? 1.5;
    if (!usesFutureOrAlternateDate || !futureObsIso) {
      const fromIsNatalExplicit = spec.aspectBeam?.fromIsNatal === true;
      const toIsNatalExplicit = spec.aspectBeam?.toIsNatal !== false;
      const fromLookupKey = aspectBeam.fromBody === "Rising"
        ? "Ascendant"
        : (aspectBeam.fromBody === "MC" ? "Midheaven" : aspectBeam.fromBody);
      const toLookupKey = aspectBeam.toNatalBody === "Rising"
        ? "Ascendant"
        : (aspectBeam.toNatalBody === "MC" ? "Midheaven" : aspectBeam.toNatalBody);

      const fromPrimaryMap = fromIsNatalExplicit ? truthSnapshot?.natalByName : truthSnapshot?.liveByName;
      const fromFallbackMap = fromIsNatalExplicit ? null : truthSnapshot?.natalByName;
      const fromDirectRec = fromPrimaryMap?.[aspectBeam.fromBody] || fromPrimaryMap?.[fromLookupKey] || null;
      const fromRec = fromDirectRec || fromFallbackMap?.[aspectBeam.fromBody] || fromFallbackMap?.[fromLookupKey] || null;
      const resolvedFromIsNatal = Boolean(fromIsNatalExplicit || (!fromDirectRec && fromRec));

      const toPrimaryMap = toIsNatalExplicit ? truthSnapshot?.natalByName : truthSnapshot?.liveByName;
      const toFallbackMap = toIsNatalExplicit ? null : truthSnapshot?.natalByName;
      const toDirectRec = toPrimaryMap?.[aspectBeam.toNatalBody] || toPrimaryMap?.[toLookupKey] || null;
      const toRec = toDirectRec || toFallbackMap?.[aspectBeam.toNatalBody] || toFallbackMap?.[toLookupKey] || null;
      const resolvedToIsNatal = Boolean(toIsNatalExplicit ? Boolean(toDirectRec) : (!toDirectRec && toRec));

      const verifiedFromLon = strictMod360(fromRec?.tropical?.eclLonDeg);
      const verifiedToLon = strictMod360(toRec?.tropical?.eclLonDeg);

      if (verifiedFromLon === null) {
        extraDefects.push({
          index: -1,
          code: "LIVE_ASPECT_UNKNOWN_BODY",
          severity: "blocking",
          message: `Beat "${beatId}" live aspectBeam references unverified source body "${aspectBeam.fromBody}" (missing from truthSnapshot).`,
        });
      } else {
        const fromLonErr = computeEclipticDeltaDeg(verifiedFromLon, aspectBeam.fromLonDeg);
        if (fromLonErr === null || fromLonErr > liveLonTol) {
          extraDefects.push({
            index: -1,
            code: "LIVE_ASPECT_FROM_LON_MISMATCH",
            severity: "blocking",
            message: `Beat "${beatId}" live aspectBeam claims ${aspectBeam.fromBody} at ${aspectBeam.fromLonDeg.toFixed(2)}°, but verified truthSnapshot longitude is ${verifiedFromLon.toFixed(2)}° (Δ=${fromLonErr !== null ? fromLonErr.toFixed(2) : "?"}° > ${liveLonTol}°).`,
          });
        }
      }

      if (verifiedToLon === null) {
        extraDefects.push({
          index: -1,
          code: "LIVE_ASPECT_UNKNOWN_BODY",
          severity: "blocking",
          message: `Beat "${beatId}" live aspectBeam references unverified target body "${aspectBeam.toNatalBody}" (missing from truthSnapshot).`,
        });
      } else {
        const toLonErr = computeEclipticDeltaDeg(verifiedToLon, aspectBeam.toLonDeg);
        if (toLonErr === null || toLonErr > liveLonTol) {
          extraDefects.push({
            index: -1,
            code: "LIVE_ASPECT_TO_LON_MISMATCH",
            severity: "blocking",
            message: `Beat "${beatId}" live aspectBeam claims ${aspectBeam.toNatalBody} at ${aspectBeam.toLonDeg.toFixed(2)}°, but verified truthSnapshot longitude is ${verifiedToLon.toFixed(2)}° (Δ=${toLonErr !== null ? toLonErr.toFixed(2) : "?"}° > ${liveLonTol}°).`,
          });
        }
      }

      truthClaims.push({
        kind: "aspect",
        body: aspectBeam.fromBody,
        isNatal: resolvedFromIsNatal,
        bodyB: aspectBeam.toNatalBody,
        isNatalB: resolvedToIsNatal,
        claimedAspect: aspectBeam.aspectName,
      });
    } else if (EPHEMERIS_3D_BODIES.has(aspectBeam.fromBody)) {
      const obsMs = toFiniteNumberOrNull(Date.parse(futureObsIso));
      if (obsMs === null) {
        extraDefects.push({
          index: -1,
          code: "INVALID_FUTURE_ASPECT_ISO",
          severity: "blocking",
          message: `Beat "${beatId}" future aspectBeam supplied unparseable observationIso "${futureObsIso}".`,
        });
      } else {
        const obsJdUtc = obsMs / 86400000.0 + 2440587.5;
        const obsJdTt = obsJdUtc + (toFiniteNumberOrNull(computeDeltaTSec(obsJdUtc)) ?? 69.2) / 86400.0;
        const trueFromLon = strictMod360(computeBodyEclipticLonDeg(aspectBeam.fromBody, obsJdTt));
        const lonErr = computeEclipticDeltaDeg(trueFromLon, aspectBeam.fromLonDeg);
        const natalLookupKey = aspectBeam.toNatalBody === "Rising"
          ? "Ascendant"
          : (aspectBeam.toNatalBody === "MC" ? "Midheaven" : aspectBeam.toNatalBody);
        const natalSnapRec =
          truthSnapshot?.natalByName?.[aspectBeam.toNatalBody] ||
          truthSnapshot?.natalByName?.[natalLookupKey] ||
          null;
        const verifiedNatalLon = strictMod360(natalSnapRec?.tropical?.eclLonDeg);
        const natalLonErr = verifiedNatalLon !== null
          ? computeEclipticDeltaDeg(verifiedNatalLon, aspectBeam.toLonDeg)
          : null;
        const targetAsp = COMPASS_ASPECTS.find(
          (a) => a.name.toLowerCase() === String(aspectBeam.aspectName || "").trim().toLowerCase()
        );
        const effectiveNatalLon = verifiedNatalLon !== null ? verifiedNatalLon : aspectBeam.toLonDeg;
        const trueDelta = computeEclipticDeltaDeg(trueFromLon, effectiveNatalLon);
        if (verifiedNatalLon === null) {
          extraDefects.push({
            index: -1,
            code: "FUTURE_ASPECT_UNKNOWN_NATAL_BODY",
            severity: "blocking",
            message: `Beat "${beatId}" future aspectBeam references unverified natal target "${aspectBeam.toNatalBody}" (missing from truthSnapshot.natalByName).`,
          });
        } else if (natalLonErr === null || natalLonErr > 0.5) {
          extraDefects.push({
            index: -1,
            code: "FUTURE_ASPECT_NATAL_LON_MISMATCH",
            severity: "blocking",
            message: `Beat "${beatId}" future aspectBeam claims natal ${aspectBeam.toNatalBody} at ${aspectBeam.toLonDeg.toFixed(2)}°, but verified chart longitude is ${verifiedNatalLon.toFixed(2)}° (Δ=${natalLonErr !== null ? natalLonErr.toFixed(2) : "?"}° > 0.5°).`,
          });
        }
        if (trueFromLon === null || lonErr === null || lonErr > 0.5) {
          extraDefects.push({
            index: -1,
            code: "FUTURE_ASPECT_EPHEMERIS_MISMATCH",
            severity: "blocking",
            message: `Beat "${beatId}" future aspectBeam claims ${aspectBeam.fromBody} at ${aspectBeam.fromLonDeg.toFixed(2)}° on ${futureObsIso}, but verified ephemeris is ${trueFromLon !== null ? trueFromLon.toFixed(2) : "?"}° (Δ=${lonErr !== null ? lonErr.toFixed(2) : "?"}° > 0.5°).`,
          });
        } else if (!targetAsp || trueDelta === null || Math.abs(trueDelta - targetAsp.angle) > targetAsp.maxOrb + 0.05) {
          extraDefects.push({
            index: -1,
            code: "FUTURE_ASPECT_OUT_OF_ORB",
            severity: "blocking",
            message: `Beat "${beatId}" future aspectBeam claims ${aspectBeam.fromBody} ${aspectBeam.aspectName} ${aspectBeam.toNatalBody} on ${futureObsIso}, but true ephemeris Δλ=${trueDelta !== null ? trueDelta.toFixed(2) : "?"}° exceeds maxOrb.`,
          });
        }
      }
    } else {
      extraDefects.push({
        index: -1,
        code: "FUTURE_ASPECT_UNKNOWN_BODY",
        severity: "blocking",
        message: `Beat "${beatId}" future aspectBeam references unverifiable source body "${aspectBeam.fromBody}".`,
      });
    }
  }

  // Copy claims (chalk, formula, spokenText)
  const copyTexts = [spec.chalk, spec.formula, spec.spokenText]
    .filter((s) => typeof s === "string" && s.trim().length > 0);

  for (const rawText of copyTexts) {
    // Always block 1991-06-20 / June 20, 1991 / Winchester even if user is named "Kyle Smith"
    for (const rx of HARD_PII_PATTERNS_ALWAYS_BLOCKED) {
      if (rx.test(rawText)) {
        extraDefects.push({
          index: -1,
          code: "PII_LEAKAGE",
          severity: "blocking",
          message: `Beat "${beatId}" leaked hardcoded personal PII matching ${rx}.`,
        });
      }
    }
    const auditedText = isNamedKyle
      ? sanitizeCopyForExplicitKyleUser(rawText, displayName)
      : rawText;
    truthClaims.push({ kind: "copy", text: auditedText });
  }

  // If caller explicitly supplied custom claims with an explicit Kyle user name in copy,
  // still enforce HARD_PII_PATTERNS_ALWAYS_BLOCKED across all claims
  const normalizedClaims = isNamedKyle
    ? truthClaims.map((c) => {
        if (c && c.kind === "copy" && typeof c.text === "string") {
          return { ...c, text: sanitizeCopyForExplicitKyleUser(c.text, displayName) };
        }
        return c;
      })
    : truthClaims;

  const beatAuditSnapshot = observationIso
    ? buildEpochTruthSnapshot(truthSnapshot, observationIso, opts.catalogs || null)
    : truthSnapshot;

  const auditResult = auditTruthClaims(normalizedClaims, beatAuditSnapshot, {
    maxDegError: toFiniteNumberOrNull(opts.maxDegError) ?? 1.5,
    allowHistoricalFixture: false,
    catalogs: opts.catalogs || null,
  });

  if (extraDefects.length > 0) {
    auditResult.defects.push(...extraDefects);
    auditResult.passed = false;
  }

  // Extra Noon-Chart guard: if timeUnknown and any claim explicitly references a house
  if (timeUnknown && spotlight.activeHouse !== null && auditResult.passed) {
    auditResult.defects.push({
      index: -1,
      code: "FAKE_HOUSE_TIME_UNKNOWN",
      severity: "blocking",
      message: `Beat "${beatId}" set activeHouse=${spotlight.activeHouse} on a timeUnknown Noon chart.`,
    });
    auditResult.passed = false;
  }

  const vetoReceipt = enforceTruthVeto(auditResult);
  if (vetoReceipt.verdict !== "PASS") {
    throw createTruthVetoError(
      `SceneDirective VETO on beat "${beatId}": ${vetoReceipt.summary} (${vetoReceipt.blockingDefects.map((d) => d.message).join(" | ")})`,
      vetoReceipt,
      { beatId }
    );
  }

  // Keep `truthClaims` compact & Zero-PII (never store birth date strings)
  const storedClaims = truthClaims.map((c) => {
    if (c.kind === "copy") {
      return { kind: "copy", length: String(c.text || "").length };
    }
    return { ...c };
  });

  return {
    schemaVersion: SCENE_DIRECTIVE_SCHEMA_VERSION,
    beatId,
    checkpoint,
    layerMode,
    camera,
    observationIso,
    rotateToLons,
    clutterDim,
    spotlight,
    tropicalWedges,
    iauConstellations,
    aspectBeam,
    demoRimBeacon,
    truthClaims: storedClaims,
    vetoReceipt: {
      verdict: "PASS",
      totalClaims: auditResult.totalClaims,
      blockingDefects: [],
    },
  };
}

/**
 * Code-First -> Script-Second -> Fail-Closed VETO Beat Compiler.
 *
 * 1. Computes/validates the astronomical & visual `SceneDirective` FIRST.
 * 2. Generates or binds beat narration (`spokenText`), `chalk`, and `formula`
 *    from the verified `SceneDirective` and `CONSENSUS_*` dictionaries.
 * 3. Audits EVERY structured claim AND the assembled script copy through
 *    `auditTruthClaims` + `enforceTruthVeto` (hard throw on `VETO`).
 */
export function compileVerifiedBeatScript({
  beatId,
  truthSnapshot,
  directiveSpec = {},
  narrationBuilder = null,
  spokenText = "",
  chalk = "",
  formula = "",
  truthClaims = [],
  displayName = "",
  catalogs = null,
  maxDegError = 1.5,
} = {}) {
  const consensusBundle = {
    BODIES: CONSENSUS_BODIES,
    SIGNS: CONSENSUS_SIGNS,
    ASPECTS: CONSENSUS_ASPECTS,
    HOUSES: CONSENSUS_HOUSES,
    ELEMENTS: CONSENSUS_ELEMENTS,
    RETROGRADE: CONSENSUS_RETROGRADE,
    buildSkyFormulaBreakdown,
    computeAspectDirectionality,
    reconcileTropicalAndIau,
  };

  // Phase 1 (Code-First): build & verify astronomical/visual directive
  const preDirective = buildSceneDirectiveBeat(
    {
      ...directiveSpec,
      beatId,
      truthClaims,
      displayName,
    },
    truthSnapshot,
    { catalogs, displayName, maxDegError }
  );

  // Phase 2 (Script-Second): derive copy strictly from the verified directive & consensus matrix
  let finalSpoken = spokenText;
  let finalChalk = chalk;
  let finalFormula = formula;
  let extraBuilderClaims = [];

  if (typeof narrationBuilder === "function") {
    const built = narrationBuilder(preDirective, truthSnapshot, consensusBundle) || {};
    if (typeof built.spokenText === "string") finalSpoken = built.spokenText;
    if (typeof built.chalk === "string") finalChalk = built.chalk;
    if (typeof built.formula === "string") finalFormula = built.formula;
    if (Array.isArray(built.truthClaims)) extraBuilderClaims = built.truthClaims;
  }

  // Phase 3 (Fail-Closed VETO): re-verify with final script, chalk, formula & any builder claims
  const directive = buildSceneDirectiveBeat(
    {
      ...directiveSpec,
      beatId,
      // Reuse resolved demoRimBeacon & observationIso from phase 1
      demoRimBeacon: preDirective.demoRimBeacon,
      observationIso: preDirective.observationIso,
      chalk: finalChalk,
      formula: finalFormula,
      spokenText: finalSpoken,
      truthClaims: [...truthClaims, ...extraBuilderClaims],
      displayName,
    },
    truthSnapshot,
    { catalogs, displayName, maxDegError }
  );

  return {
    directive,
    spokenText: finalSpoken,
    chalk: finalChalk,
    formula: finalFormula,
    vetoReceipt: directive.vetoReceipt,
  };
}

/**
 * Audit every step and beat in a compiled lesson against its `truthSnapshot`,
 * enforcing complete `beat.sceneDirective` coverage, valid `tropicalWedges`,
 * valid below-horizon `demoRimBeacon`, and Tier 4/5 `enforceTruthVeto === "PASS"`.
 */
export function verifyLessonDirectives(lesson, truthSnapshot, opts = {}) {
  const throwOnVeto = opts.throwOnVeto !== false;
  const displayName = opts.displayName ?? "";
  const isNamedKyle = isExplicitUserNamedKyle(displayName, truthSnapshot);
  const blockingDefects = [];
  let totalBeats = 0;
  let totalClaims = 0;

  if (!lesson || !Array.isArray(lesson.steps) || !lesson.steps.length) {
    blockingDefects.push({
      index: -1,
      code: "EMPTY_LESSON",
      severity: "blocking",
      message: "Lesson is missing steps[] for SceneDirective verification.",
    });
  } else {
    const epochSnapCache = new Map();
    const baseJdUtc = toFiniteNumberOrNull(truthSnapshot?.observation?.jdUtc);
    const claimsBySnapshot = new Map();
    const pushCopyClaim = (snap, text) => {
      let arr = claimsBySnapshot.get(snap);
      if (!arr) {
        arr = [];
        claimsBySnapshot.set(snap, arr);
      }
      arr.push({
        kind: "copy",
        text: isNamedKyle ? sanitizeCopyForExplicitKyleUser(text, displayName) : text,
      });
    };

    for (let sIdx = 0; sIdx < lesson.steps.length; sIdx++) {
      const step = lesson.steps[sIdx];
      const stepTag = `${lesson.id || "lesson"}:${step?.clipId || `step_${sIdx}`}`;
      const beats = Array.isArray(step?.beats) ? step.beats : [];

      let stepFutureIso = null;
      for (const b of beats) {
        const candIso = b?.realDate?.iso || b?.sceneDirective?.observationIso || null;
        if (typeof candIso === "string" && candIso.trim()) {
          const cMs = toFiniteNumberOrNull(Date.parse(candIso));
          if (cMs !== null) {
            const cJd = cMs / 86400000.0 + 2440587.5;
            if (baseJdUtc === null || Math.abs(cJd - baseJdUtc) > 0.01) {
              stepFutureIso = candIso.trim();
              break;
            }
          }
        }
      }
      const stepAuditSnapshot = stepFutureIso
        ? buildEpochTruthSnapshot(truthSnapshot, stepFutureIso, opts.catalogs || null, epochSnapCache)
        : truthSnapshot;

      const texts = [step?.title, step?.caption, step?.narrationScript].filter(
        (t) => typeof t === "string" && t.trim().length > 0
      );
      for (const raw of texts) {
        for (const rx of HARD_PII_PATTERNS_ALWAYS_BLOCKED) {
          if (rx.test(raw)) {
            blockingDefects.push({
              index: sIdx,
              code: "PII_LEAKAGE",
              severity: "blocking",
              message: `${stepTag}: leaked hardcoded PII matching ${rx}.`,
            });
          }
        }
        pushCopyClaim(stepAuditSnapshot, raw);
      }

      for (let bIdx = 0; bIdx < beats.length; bIdx++) {
        totalBeats++;
        const beat = beats[bIdx];
        const sd = beat?.sceneDirective;
        const bTag = `${stepTag}.beat[${bIdx}]`;

        if (!sd || typeof sd !== "object") {
          blockingDefects.push({
            index: bIdx,
            code: "MISSING_SCENE_DIRECTIVE",
            severity: "blocking",
            message: `${bTag}: missing beat.sceneDirective.`,
          });
          continue;
        }
        if (sd.schemaVersion !== SCENE_DIRECTIVE_SCHEMA_VERSION) {
          blockingDefects.push({
            index: bIdx,
            code: "INVALID_SCHEMA_VERSION",
            severity: "blocking",
            message: `${bTag}: invalid sceneDirective.schemaVersion "${sd.schemaVersion}".`,
          });
        }
        if (!VALID_CHECKPOINTS.has(sd.checkpoint)) {
          blockingDefects.push({
            index: bIdx,
            code: "INVALID_CHECKPOINT",
            severity: "blocking",
            message: `${bTag}: invalid sceneDirective.checkpoint "${sd.checkpoint}".`,
          });
        }
        if (sd.vetoReceipt?.verdict !== "PASS") {
          blockingDefects.push({
            index: bIdx,
            code: "UNVERIFIED_BEAT",
            severity: "blocking",
            message: `${bTag}: sceneDirective.vetoReceipt.verdict is "${sd.vetoReceipt?.verdict}" (expected "PASS").`,
          });
        }
        if (!Array.isArray(sd.tropicalWedges)) {
          blockingDefects.push({
            index: bIdx,
            code: "INVALID_TROPICAL_WEDGES",
            severity: "blocking",
            message: `${bTag}: tropicalWedges must be an array.`,
          });
        } else {
          for (const w of sd.tropicalWedges) {
            if (!w || w.spanDeg !== 30 || toFiniteNumberOrNull(w.startDeg) === null || toFiniteNumberOrNull(w.endDeg) === null) {
              blockingDefects.push({
                index: bIdx,
                code: "NULL_OR_INVALID_WEDGE",
                severity: "blocking",
                message: `${bTag}: tropicalWedges contains null or invalid wedge entry.`,
              });
            }
          }
        }
        if (sd.demoRimBeacon && sd.demoRimBeacon !== false) {
          const alt = toFiniteNumberOrNull(sd.demoRimBeacon.altDeg);
          const az = toFiniteNumberOrNull(sd.demoRimBeacon.azimuthDeg);
          if (!sd.demoRimBeacon.active || alt === null || alt >= 0 || az === null || !isValidUnitVec3(sd.demoRimBeacon.j2000Vec)) {
            blockingDefects.push({
              index: bIdx,
              code: "INVALID_RIM_BEACON",
              severity: "blocking",
              message: `${bTag}: demoRimBeacon must target a verified below-horizon planet (altDeg < 0, finite j2000Vec).`,
            });
          }
        }
        if (truthSnapshot?.timeUnknown && sd.spotlight?.activeHouse !== null) {
          blockingDefects.push({
            index: bIdx,
            code: "FAKE_HOUSE_TIME_UNKNOWN",
            severity: "blocking",
            message: `${bTag}: activeHouse=${sd.spotlight.activeHouse} emitted on a timeUnknown Noon chart.`,
          });
        }

        // Audit beat copy (chalk, formula) against THAT beat's own observation epoch
        const beatIso = beat?.realDate?.iso || sd?.observationIso || null;
        const beatSnap = beatIso
          ? buildEpochTruthSnapshot(truthSnapshot, beatIso, opts.catalogs || null, epochSnapCache)
          : stepAuditSnapshot;
        for (const fieldText of [beat?.chalk, beat?.formula]) {
          if (typeof fieldText === "string" && fieldText.trim()) {
            pushCopyClaim(beatSnap, fieldText);
          }
        }
        totalClaims += Number(sd.vetoReceipt?.totalClaims) || 0;
      }
    }

    if (truthSnapshot) {
      for (const [snap, claims] of claimsBySnapshot.entries()) {
        if (!claims.length) continue;
        const copyAudit = auditTruthClaims(claims, snap, {
          allowHistoricalFixture: false,
          catalogs: opts.catalogs || null,
        });
        totalClaims += copyAudit.totalClaims;
        if (!copyAudit.passed) {
          blockingDefects.push(...copyAudit.defects);
        }
      }
    }
  }

  const vetoReceipt = enforceTruthVeto({
    totalClaims,
    passedClaims: blockingDefects.length === 0 ? totalClaims : 0,
    defects: blockingDefects,
    passed: blockingDefects.length === 0,
  });

  if (vetoReceipt.verdict !== "PASS" && throwOnVeto) {
    throw createTruthVetoError(
      `Lesson "${lesson?.id || "unknown"}" failed SceneDirective verification: ${vetoReceipt.summary} (${blockingDefects.map((d) => d.message).join(" | ")})`,
      vetoReceipt,
      { lessonId: lesson?.id || null }
    );
  }

  return {
    passed: vetoReceipt.verdict === "PASS",
    verdict: vetoReceipt.verdict,
    totalBeats,
    totalClaims,
    blockingDefects: vetoReceipt.blockingDefects,
    vetoReceipt,
  };
}
