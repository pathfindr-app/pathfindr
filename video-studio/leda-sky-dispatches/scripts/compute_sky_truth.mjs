#!/usr/bin/env node
/**
 * Leda Sky Dispatches — Deterministic Code-First Astronomical Truth Generator
 * ============================================================================
 * Calls Pathfindr's own pure ES modules under `heavens/src/` directly:
 *   - ephemeris/ephemeris.js
 *   - ephemeris/compass-engine.js
 *   - ephemeris/truth-engine.js
 *   - ephemeris/readings-engine.js
 *   - data/astronomical-events.js
 *   - ui/scene-directive.js
 *
 * Computes:
 *   1. Exact December 2026 Solstice instant (Sun true tropical λ = 270.000°) via bisection.
 *   2. Exact planets (Sun..Pluto), Moon phase/illumination/elongation, retrograde states.
 *   3. Exact Alt/Az/compass/disc(u,v) for US mid-latitudes (NYC, Chicago, LA) + Maui HI
 *      for tonight (Dec 20, 2026 evening, local 20:00 + 02:00 UTC Dec 21 reference).
 *   4. Bright visible stars & major constellations above horizon (from sky_meta.json + stars.bin).
 *   5. Global sky weather (`computeGlobalSkyWeatherForHorizon`) & active events (Ursids, Geminids ending, Solstice).
 *   6. SceneDirective verification via `buildSceneDirectiveBeat` (fail-closed TRUTH_VETO).
 *
 * Usage:
 *   node video-studio/leda-sky-dispatches/scripts/compute_sky_truth.mjs \
 *     --out video-studio/leda-sky-dispatches/episodes/2026-12-20_winter-solstice-tonight/truth_receipt.json
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..", "..", "..");

function importHeavens(relPath) {
  return import(pathToFileURL(path.join(ROOT_DIR, "heavens", "src", relPath)).href);
}

const ephemeris = await importHeavens("ephemeris/ephemeris.js");
const compass = await importHeavens("ephemeris/compass-engine.js");
const truthEngine = await importHeavens("ephemeris/truth-engine.js");
const readingsEngine = await importHeavens("ephemeris/readings-engine.js");
const astroEvents = await importHeavens("data/astronomical-events.js");
const sceneDirective = await importHeavens("ui/scene-directive.js");
const catalogLoader = await importHeavens("ephemeris/catalog-loader.js");

function parseArgs(argv) {
  const outIdx = argv.indexOf("--out");
  const dateIdx = argv.indexOf("--date");
  return {
    outPath: outIdx >= 0 && argv[outIdx + 1]
      ? path.resolve(process.cwd(), argv[outIdx + 1])
      : path.join(ROOT_DIR, "video-studio", "leda-sky-dispatches", "episodes", "2026-12-20_winter-solstice-tonight", "truth_receipt.json"),
    dateStr: dateIdx >= 0 && argv[dateIdx + 1] ? argv[dateIdx + 1] : "2026-12-20",
  };
}

function jdUtcToDate(jdUtc) {
  return new Date((jdUtc - 2440587.5) * 86400000.0);
}

function formatLocalTz(dateObj, timeZone) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(dateObj);
}

function deltaTDays(jdUtc) {
  const sec = compass.toFiniteNumberOrNull(ephemeris.computeDeltaTSec(jdUtc));
  return (sec !== null ? sec : 69.2) / 86400.0;
}

/**
 * Bisect exact UTC Julian Date where Sun tropical ecliptic longitude crosses targetLonDeg.
 */
function findExactSolarLongitudeJdUtc(targetLonDeg, startJdUtc, endJdUtc) {
  const wrapSigned = (lon) => {
    let d = ((lon - targetLonDeg) % 360 + 360) % 360;
    if (d > 180) d -= 360;
    return d;
  };
  let lo = startJdUtc;
  let hi = endJdUtc;
  const f = (jdUtc) => wrapSigned(ephemeris.computeBodyEclipticLonDeg("Sun", jdUtc + deltaTDays(jdUtc)));
  let fLo = f(lo);
  let fHi = f(hi);
  if (fLo * fHi > 0) {
    throw new Error(`Solar longitude ${targetLonDeg} not bracketed: fLo=${fLo}, fHi=${fHi}`);
  }
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    const fMid = f(mid);
    if (Math.abs(fMid) < 1e-9 || (hi - lo) * 86400 < 0.05) {
      return mid;
    }
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return 0.5 * (lo + hi);
}

function ensureTenPlanets(planets, timeState, latDeg) {
  const seen = new Set();
  const out = [];
  for (const p of Array.isArray(planets) ? planets : []) {
    if (!p || !p.name || seen.has(p.name)) continue;
    seen.add(p.name);
    out.push(p);
  }
  if (!seen.has("Pluto") && typeof ephemeris.computePluto === "function") {
    const pluto = ephemeris.computePluto(timeState, latDeg);
    if (pluto && pluto.name === "Pluto") {
      seen.add("Pluto");
      out.push(pluto);
    }
  }
  return out;
}

function computeDiurnalCrossing(latDeg, declDeg, horizonAltDeg = 0.0) {
  const phi = (latDeg * Math.PI) / 180;
  const dec = (declDeg * Math.PI) / 180;
  const h0Rad = (horizonAltDeg * Math.PI) / 180;
  const cosH = Math.max(-1, Math.min(1, (Math.sin(h0Rad) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec))));
  const haDeg = (Math.acos(cosH) * 180) / Math.PI;
  const atHa = (ha) => {
    const H = (ha * Math.PI) / 180;
    const sinAlt = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H);
    const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
    const cosAlt = Math.max(1e-7, Math.cos(alt));
    const sinAz = (-Math.cos(dec) * Math.sin(H)) / cosAlt;
    const cosAz = (Math.sin(dec) - Math.sin(phi) * sinAlt) / (Math.cos(phi) * cosAlt);
    const azDeg = ((Math.atan2(sinAz, cosAz) * 180) / Math.PI + 360) % 360;
    return { altDeg: Number(((alt * 180) / Math.PI).toFixed(3)), azDeg: Number(azDeg.toFixed(3)) };
  };
  return {
    halfDayHourAngleDeg: Number(haDeg.toFixed(4)),
    sunrise: atHa(-haDeg),
    solarNoon: atHa(0.0),
    sunset: atHa(+haDeg),
  };
}

function loadCatalogs() {
  const dataDir = path.join(ROOT_DIR, "heavens", "data");
  const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf8"));
  const starsBuf = fs.readFileSync(path.join(dataDir, "stars.bin"));
  const stars = catalogLoader.parseStarsBuffer(starsBuf);
  const constellationsBuf = fs.readFileSync(path.join(dataDir, "constellations.bin"));
  const constellations = catalogLoader.parseConstellationsBuffer(constellationsBuf);

  const constellationByEntity = new Map();
  for (const c of meta.constellations || []) {
    constellationByEntity.set(c.entityIndex, c);
  }
  return { meta, stars, constellations, constellationByEntity };
}

function computeStarVisibility(catalogs, skyMatrix, targetNames) {
  const out = [];
  const metaStars = catalogs.meta.namedStars || catalogs.meta.stars || [];
  const nameSet = new Set(targetNames.map((n) => n.toLowerCase()));
  for (const st of metaStars) {
    const label = String(st.name || st.proper || "").trim();
    if (!label || !nameSet.has(label.toLowerCase())) continue;
    const idx = typeof st.starIndex === "number" ? st.starIndex : (typeof st.starIdx === "number" ? st.starIdx : null);
    let j2000Vec = st.vec || st.pos || null;
    if (!j2000Vec && idx !== null && idx >= 0 && idx < catalogs.stars.count) {
      const i3 = idx * 3;
      j2000Vec = [catalogs.stars.positions[i3], catalogs.stars.positions[i3 + 1], catalogs.stars.positions[i3 + 2]];
    }
    if (!j2000Vec && typeof st.raDeg === "number" && typeof st.decDeg === "number") {
      const r = st.raDeg * Math.PI / 180;
      const d = st.decDeg * Math.PI / 180;
      j2000Vec = [Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)];
    }
    if (!j2000Vec) continue;
    const hz = compass.projectJ2000ToLiveAltAz(j2000Vec, skyMatrix);
    if (!hz) continue;
    const disc = ephemeris.altAzToDisc(hz.altDeg, hz.azDeg);
    out.push({
      name: label,
      mag: st.mag ?? null,
      constellation: st.con || st.iauCode || null,
      altDeg: Number(hz.altDeg.toFixed(2)),
      azDeg: Number(hz.azDeg.toFixed(2)),
      compassDir: hz.compassDir,
      aboveHorizon: hz.aboveHorizon,
      discU: Number(disc.u.toFixed(4)),
      discV: Number(disc.v.toFixed(4)),
      discR: Number(disc.r.toFixed(4)),
      circleNormX: Number((0.5 + disc.u * 0.5).toFixed(4)),
      circleNormY: Number((0.5 - disc.v * 0.5).toFixed(4)),
    });
  }
  out.sort((a, b) => b.altDeg - a.altDeg);
  return out;
}

function computeConstellationCenters(catalogs, skyMatrix, targetNames) {
  const out = [];
  const wanted = new Set(targetNames.map((n) => n.toLowerCase()));
  for (const c of catalogs.meta.constellations || []) {
    if (!wanted.has(String(c.name || "").toLowerCase()) && !wanted.has(String(c.iauCode || "").toLowerCase())) {
      continue;
    }
    // Use centroidJ2000 from sky_meta.json first, else fallback to anchorVec/centerVec/stars
    let cx = 0, cy = 0, cz = 0, cnt = 0;
    if (Array.isArray(c.centroidJ2000) && c.centroidJ2000.length === 3) {
      [cx, cy, cz] = c.centroidJ2000;
      cnt = 1;
    } else if (Array.isArray(c.anchorVec) && c.anchorVec.length === 3) {
      [cx, cy, cz] = c.anchorVec;
      cnt = 1;
    } else if (Array.isArray(c.centerVec) && c.centerVec.length === 3) {
      [cx, cy, cz] = c.centerVec;
      cnt = 1;
    } else if (typeof c.raDeg === "number" && typeof c.decDeg === "number") {
      const r = c.raDeg * Math.PI / 180;
      const d = c.decDeg * Math.PI / 180;
      cx = Math.cos(d) * Math.cos(r);
      cy = Math.cos(d) * Math.sin(r);
      cz = Math.sin(d);
      cnt = 1;
    } else {
      for (let i = 0; i < catalogs.stars.count; i++) {
        if (catalogs.stars.conEntityIdx[i] === c.entityIndex) {
          cx += catalogs.stars.positions[i * 3];
          cy += catalogs.stars.positions[i * 3 + 1];
          cz += catalogs.stars.positions[i * 3 + 2];
          cnt++;
        }
      }
    }
    if (!cnt) continue;
    const norm = Math.hypot(cx, cy, cz);
    const vec = [cx / norm, cy / norm, cz / norm];
    const hz = compass.projectJ2000ToLiveAltAz(vec, skyMatrix);
    if (!hz) continue;
    const disc = ephemeris.altAzToDisc(hz.altDeg, hz.azDeg);
    out.push({
      name: c.name,
      iauCode: c.iauCode,
      entityIndex: c.entityIndex,
      altDeg: Number(hz.altDeg.toFixed(2)),
      azDeg: Number(hz.azDeg.toFixed(2)),
      compassDir: hz.compassDir,
      aboveHorizon: hz.aboveHorizon,
      discU: Number(disc.u.toFixed(4)),
      discV: Number(disc.v.toFixed(4)),
      discR: Number(disc.r.toFixed(4)),
      // Normalized screen coords in zenith circle [0..1] where (0.5, 0.5) is zenith, r=1 maps to edge
      circleNormX: Number((0.5 + disc.u * 0.5).toFixed(4)),
      circleNormY: Number((0.5 - disc.v * 0.5).toFixed(4)),
    });
  }
  out.sort((a, b) => b.altDeg - a.altDeg);
  return out;
}

const args = parseArgs(process.argv.slice(2));
const catalogs = loadCatalogs();

// 1. Dynamic Year Solstices from --date (Winter λ = 270.000°, Summer λ = 90.000°)
const targetYearMatch = String(args.dateStr || "").match(/^(\d{4})-/);
const targetYear = targetYearMatch ? parseInt(targetYearMatch[1], 10) : 2026;
const solLo = ephemeris.dateToJdUtc(`${targetYear}-12-20`, "00:00:00", "UTC");
const solHi = ephemeris.dateToJdUtc(`${targetYear}-12-23`, "12:00:00", "UTC");
const solsticeJdUtc = findExactSolarLongitudeJdUtc(270.0, solLo, solHi);
const solsticeDate = jdUtcToDate(solsticeJdUtc);
const solsticeDeltaTSec = ephemeris.computeDeltaTSec(solsticeJdUtc);
const solsticeJdTt = solsticeJdUtc + solsticeDeltaTSec / 86400.0;
const solsticeSunLon = ephemeris.computeBodyEclipticLonDeg("Sun", solsticeJdTt);
const solsticeTrueObliqDeg = ephemeris.trueObliquityDeg(solsticeJdTt);
const solsticeGastDeg = ephemeris.jdToGastDeg(solsticeJdUtc, solsticeJdTt);
const solLamRad = (solsticeSunLon * Math.PI) / 180;
const solEpsRad = (solsticeTrueObliqDeg * Math.PI) / 180;
const solsticeSunRaDeg = ((Math.atan2(Math.sin(solLamRad) * Math.cos(solEpsRad), Math.cos(solLamRad)) * 180) / Math.PI + 360) % 360;
const solsticeSunDecDeg = (Math.asin(Math.max(-1, Math.min(1, Math.sin(solEpsRad) * Math.sin(solLamRad)))) * 180) / Math.PI;
let subsolarLonDeg = ((solsticeSunRaDeg - solsticeGastDeg) % 360 + 540) % 360 - 180;
const HALEAKALA_LAT_DEG = 20.7097;
const HALEAKALA_LON_DEG = -156.2533;
const HALEAKALA_ELEV_M = 3055.0;
const HALEAKALA_DIP_DEG = (Math.acos(6371000.0 / (6371000.0 + HALEAKALA_ELEV_M)) * 180) / Math.PI;
const REFRACTION_HORIZON_DEG = -0.833;
const HALEAKALA_APPARENT_HORIZON_ALT_DEG = REFRACTION_HORIZON_DEG - HALEAKALA_DIP_DEG;
const haleakalaHourAngleAtSolsticeDeg = (((HALEAKALA_LON_DEG - subsolarLonDeg) % 360) + 540) % 360 - 180;
const haleakalaSolsticeAltAz = ephemeris.raDecToAltAz(
  solsticeSunRaDeg,
  solsticeSunDecDeg,
  (solsticeGastDeg + HALEAKALA_LON_DEG + 360) % 360,
  HALEAKALA_LAT_DEG
);

// Summer solstice for same year (June λ = 90.000°)
const sumLo = ephemeris.dateToJdUtc(`${targetYear}-06-19`, "00:00:00", "UTC");
const sumHi = ephemeris.dateToJdUtc(`${targetYear}-06-23`, "12:00:00", "UTC");
const summerSolsticeJdUtc = findExactSolarLongitudeJdUtc(90.0, sumLo, sumHi);
const summerSolsticeDate = jdUtcToDate(summerSolsticeJdUtc);
const summerSolsticeJdTt = summerSolsticeJdUtc + deltaTDays(summerSolsticeJdUtc);
const summerTrueObliqDeg = ephemeris.trueObliquityDeg(summerSolsticeJdTt);
const solsticeRec = truthEngine.reconcileTropicalAndIau({
  eclLonDeg: solsticeSunLon,
  jdUtc: solsticeJdUtc,
  catalogs,
});

// 2. Observer locations for US launch + Haleakala Summit, Maui (consistent with dispatch.json & Blender)
const OBSERVERS = [
  { id: "nyc", label: "New York, NY", latDeg: 40.7128, lonDeg: -74.006, tzOffsetStr: "-05:00", ianaTz: "America/New_York", tzLabel: "EST", localDate: args.dateStr, localTime: "20:00:00" },
  { id: "chicago", label: "Chicago, IL", latDeg: 41.8781, lonDeg: -87.6298, tzOffsetStr: "-06:00", ianaTz: "America/Chicago", tzLabel: "CST", localDate: args.dateStr, localTime: "20:00:00" },
  { id: "la", label: "Los Angeles, CA", latDeg: 34.0522, lonDeg: -118.2437, tzOffsetStr: "-08:00", ianaTz: "America/Los_Angeles", tzLabel: "PST", localDate: args.dateStr, localTime: "20:00:00" },
  { id: "maui", label: "Haleakala Summit, Maui, HI", latDeg: HALEAKALA_LAT_DEG, lonDeg: HALEAKALA_LON_DEG, elevM: HALEAKALA_ELEV_M, tzOffsetStr: "-10:00", ianaTz: "Pacific/Honolulu", tzLabel: "HST", localDate: args.dateStr, localTime: "20:00:00" },
];

const STAR_TARGETS = [
  "Sirius", "Betelgeuse", "Rigel", "Aldebaran", "Capella", "Procyon",
  "Pollux", "Castor", "Vega", "Altair", "Deneb", "Fomalhaut", "Polaris", "Bellatrix",
];

const CON_TARGETS = [
  "Orion", "Taurus", "Gemini", "Canis Major", "Auriga", "Perseus",
  "Cassiopeia", "Andromeda", "Pegasus", "Ursa Minor", "Ursa Major", "Cygnus",
  "Sagittarius", "Capricornus", "Aquarius", "Pisces", "Aries", "Leo", "Virgo",
];

const observerSnapshots = {};
for (const obs of OBSERVERS) {
  const sky = ephemeris.computeSkyState({
    dateStr: obs.localDate,
    timeStr: obs.localTime,
    tzOffsetStr: obs.tzOffsetStr,
    latDeg: obs.latDeg,
    lonDeg: obs.lonDeg,
  }, catalogs);
  const ts = sky.timeState;
  const globalNow = readingsEngine.computeGlobalSkyWeatherForHorizon({
    observationDate: ts.jdUtc,
    horizon: "24h",
    latDeg: obs.latDeg,
    lonDeg: obs.lonDeg,
    tzOffsetStr: obs.tzOffsetStr,
    catalogs,
  });

  const allPlanets20 = ensureTenPlanets(sky.planets, ts, obs.latDeg);
  const planets = allPlanets20.map((p) => {
    const hz = compass.projectJ2000ToLiveAltAz(p.j2000Vec, sky.skyMatrix);
    const refractedAltDeg = hz ? ephemeris.applyAtmosphericRefractionDeg(hz.altDeg) : null;
    const disc = hz ? ephemeris.altAzToDisc(hz.altDeg, hz.azDeg) : null;
    const rec = truthEngine.reconcileTropicalAndIau({
      eclLonDeg: p.eclLonDeg,
      j2000Vec: p.j2000Vec,
      jdUtc: ts.jdUtc,
      obliquityDeg: ts.obliquityDeg,
      catalogs,
    });
    const rawPhasePct = compass.toFiniteNumberOrNull(p.phasePct ?? p.illumPct);
    return {
      name: p.name,
      mag: compass.toFiniteNumberOrNull(p.mag) !== null ? Number(Number(p.mag).toFixed(2)) : null,
      phaseName: p.phaseName || null,
      phasePct: rawPhasePct !== null ? Number(rawPhasePct.toFixed(1)) : null,
      illumPct: rawPhasePct !== null ? Number(rawPhasePct.toFixed(1)) : null,
      isRetrograde: Boolean(p.isRetrograde),
      altDeg: hz ? Number(hz.altDeg.toFixed(2)) : null,
      refractedAltDeg: refractedAltDeg !== null ? Number(refractedAltDeg.toFixed(2)) : null,
      azDeg: hz ? Number(hz.azDeg.toFixed(2)) : null,
      compassDir: hz ? hz.compassDir : null,
      aboveHorizon: hz ? hz.aboveHorizon : null,
      discU: disc ? Number(disc.u.toFixed(4)) : null,
      discV: disc ? Number(disc.v.toFixed(4)) : null,
      discR: disc ? Number(disc.r.toFixed(4)) : null,
      circleNormX: disc ? Number((0.5 + disc.u * 0.5).toFixed(4)) : null,
      circleNormY: disc ? Number((0.5 - disc.v * 0.5).toFixed(4)) : null,
      tropicalSign: rec?.tropical?.signName || null,
      tropicalDeg: rec?.tropical?.degFormatted || null,
      eclLonDeg: rec?.tropical?.eclLonDeg !== undefined ? Number(rec.tropical.eclLonDeg.toFixed(3)) : null,
      iauConstellation: rec?.astronomical?.iauName || null,
      iauCode: rec?.astronomical?.iauCode || null,
      precessionOffset: rec?.precessionReconciliation?.isOffset ?? null,
    };
  });

  // Also check late evening 22:00 local for all 10 bodies (including Pluto & refractedAltDeg)
  const sky22 = ephemeris.computeSkyState({
    dateStr: obs.localDate,
    timeStr: "22:00:00",
    tzOffsetStr: obs.tzOffsetStr,
    latDeg: obs.latDeg,
    lonDeg: obs.lonDeg,
  }, catalogs);
  const planets22 = ensureTenPlanets(sky22.planets, sky22.timeState, obs.latDeg).map((p) => {
    const hz = compass.projectJ2000ToLiveAltAz(p.j2000Vec, sky22.skyMatrix);
    const refractedAltDeg = hz ? ephemeris.applyAtmosphericRefractionDeg(hz.altDeg) : null;
    return {
      name: p.name,
      altDeg: hz ? Number(hz.altDeg.toFixed(2)) : null,
      refractedAltDeg: refractedAltDeg !== null ? Number(refractedAltDeg.toFixed(2)) : null,
      azDeg: hz ? Number(hz.azDeg.toFixed(2)) : null,
      compassDir: hz ? hz.compassDir : null,
      aboveHorizon: hz ? hz.aboveHorizon : null,
    };
  });

  // Check sunrise/sunset approximation for Dec 20-21 daylight note + sunset check
  observerSnapshots[obs.id] = {
    observer: obs,
    timeState: {
      datetimeLocal: ts.datetimeLocal,
      datetimeUtc: ts.datetimeUtc,
      jdUtc: Number(ts.jdUtc.toFixed(6)),
      lstDeg: Number(ts.lstDeg.toFixed(3)),
    },
    planets20Local: planets,
    planets22Local: planets22,
    visiblePlanetsFromReadingsEngine: (globalNow?.sections?.visiblePlanets || []).map((v) => ({
      name: v.name,
      altDeg: v.altDeg,
      azDeg: v.azDeg,
      compassDir: v.compassDir,
      mag: v.mag,
      aboveHorizon: v.aboveHorizon,
      nakedEye: v.nakedEye,
      observingStatus: v.observingStatus,
    })),
    moonSummary: globalNow?.liveMoment?.moon || null,
    stars20Local: computeStarVisibility(catalogs, sky.skyMatrix, STAR_TARGETS),
    constellations20Local: computeConstellationCenters(catalogs, sky.skyMatrix, CON_TARGETS),
    astronomicalEvents: astroEvents.getActiveAndUpcomingAstronomicalEvents(new Date(ts.datetimeUtc), {
      sunLonDeg: planets.find((p) => p.name === "Sun")?.eclLonDeg ?? null,
      windowDays: 14,
    }),
  };
}

// 3. Also compute Jupiter & Saturn rise/check at 19:00 / 21:00 / 23:00 CST for Chicago (and EST for NYC)
const nycRef = observerSnapshots.nyc;
const chiRef = observerSnapshots.chicago;
const laRef = observerSnapshots.la;

// Check when Orion / Jupiter / Saturn are visible tonight across 18:00..23:00 EST (NYC)
const hourlyTonightNyc = [];
for (let h = 17; h <= 23; h++) {
  const skyH = ephemeris.computeSkyState({
    dateStr: args.dateStr,
    timeStr: `${String(h).padStart(2, "0")}:00:00`,
    tzOffsetStr: "-05:00",
    latDeg: 40.7128,
    lonDeg: -74.006,
  }, catalogs);
  const row = { localTimeEst: `${h}:00`, lstDeg: Number(skyH.timeState.lstDeg.toFixed(2)), bodies: {} };
  const tenH = ensureTenPlanets(skyH.planets, skyH.timeState, 40.7128);
  for (const name of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
    const p = tenH.find((x) => x.name === name);
    if (!p) continue;
    const hz = compass.projectJ2000ToLiveAltAz(p.j2000Vec, skyH.skyMatrix);
    const refractedAltDeg = hz ? ephemeris.applyAtmosphericRefractionDeg(hz.altDeg) : null;
    row.bodies[name] = {
      altDeg: Number(hz.altDeg.toFixed(1)),
      refractedAltDeg: refractedAltDeg !== null ? Number(refractedAltDeg.toFixed(1)) : null,
      azDeg: Number(hz.azDeg.toFixed(1)),
      dir: hz.compassDir,
      up: hz.aboveHorizon,
    };
  }
  hourlyTonightNyc.push(row);
}

// 4. Validate SceneDirective beats using truth-engine + scene-directive (FAIL-CLOSED TRUTH_VETO)
// Use neutral sky observer profile (no personal PII) for Chicago/NYC evening check
const neutralProfile = {
  firstName: "Skywatcher",
  dateStr: args.dateStr,
  timeStr: "20:00:00",
  tzOffsetStr: "-06:00",
  latDeg: 41.8781,
  lonDeg: -87.6298,
  label: "Chicago, IL",
  timeUnknown: false,
};
const truthSnapshot = truthEngine.computeVerifiedTruthSnapshot({
  birthProfile: neutralProfile,
  observationDate: { dateStr: args.dateStr, timeStr: "20:00:00", tzOffsetStr: "-06:00" },
  latDeg: 41.8781,
  lonDeg: -87.6298,
  tzOffsetStr: "-06:00",
  catalogs,
});

const sunLive = truthSnapshot.liveByName?.Sun;
const jupLive = truthSnapshot.liveByName?.Jupiter;
const satLive = truthSnapshot.liveByName?.Saturn;
const moonLive = truthSnapshot.liveByName?.Moon;

const directiveChecks = [];
const beatSpecs = [
  {
    beatId: "d01_b1_hook",
    layerMode: "ecliptic",
    camera: { zoom: 1.35, focus: "center", easeSec: 1.2 },
    iauConstellations: ["Sagittarius"],
    tropicalWedges: sunLive ? [{ eclLonDeg: sunLive.tropical.eclLonDeg, tone: "gold" }] : [],
    spokenText: `Tomorrow the Sun reaches the December Solstice at 270 degrees ecliptic longitude, zero degrees tropical Capricorn, against the stars of Sagittarius.`,
  },
  {
    beatId: "d01_b2_saturn",
    layerMode: "live",
    camera: { zoom: 1.55, focus: "Saturn", easeSec: 1.2 },
    spotlight: { focusedTransitName: "Saturn", showEclipticTrack: true },
    iauConstellations: satLive?.astronomical?.iauName ? [satLive.astronomical.iauName] : [],
    spokenText: `Step outside around 8 PM tonight and look ${observerSnapshots.chicago.planets20Local.find(p => p.name === "Saturn")?.compassDir} for Saturn.`,
  },
  {
    beatId: "d01_b3_moon",
    layerMode: "live",
    camera: { zoom: 1.65, focus: "Moon", easeSec: 1.2 },
    spotlight: { focusedTransitName: "Moon" },
    iauConstellations: moonLive?.astronomical?.iauName ? [moonLive.astronomical.iauName] : [],
    spokenText: `The Moon tonight is ${observerSnapshots.chicago.moonSummary?.phaseName || "visible"} at ${Math.round(observerSnapshots.chicago.moonSummary?.illumPct || 0)} percent lit.`,
  },
  {
    beatId: "d01_b4_orion",
    layerMode: "live",
    camera: { zoom: 1.45, focus: "Orion", easeSec: 1.2 },
    iauConstellations: ["Orion", "Taurus"],
    spokenText: `East to southeast, Orion and Taurus climb high into the solstice night sky.`,
  },
  {
    beatId: "d01_b5_jupiter",
    layerMode: "live",
    camera: { zoom: 1.5, focus: "Jupiter", easeSec: 1.2 },
    spotlight: { focusedTransitName: "Jupiter" },
    iauConstellations: jupLive?.astronomical?.iauName ? [jupLive.astronomical.iauName] : [],
    spokenText: `Look toward ${observerSnapshots.chicago.planets22Local.find(p => p.name === "Jupiter")?.compassDir} later tonight as Jupiter rises in ${jupLive?.astronomical?.iauName || "Leo"}.`,
  },
];

for (const bs of beatSpecs) {
  const built = sceneDirective.buildSceneDirectiveBeat(bs, truthSnapshot, { catalogs });
  directiveChecks.push({
    beatId: built.beatId,
    layerMode: built.layerMode,
    camera: built.camera,
    iauConstellations: built.iauConstellations,
    tropicalWedges: built.tropicalWedges.map((w) => ({ signName: w.signName, startDeg: w.startDeg })),
    vetoReceipt: built.vetoReceipt,
  });
}

// 5. Inspect below-horizon beacon test for stress reporting
const belowBeacon = sceneDirective.selectBelowHorizonPlanet(truthSnapshot, { tone: "cyan" });

const receipt = {
  schemaVersion: "leda-sky-dispatch.truth-receipt.v1",
  generatedAtUtc: new Date().toISOString(),
  targetDate: args.dateStr,
  sourceEngines: [
    "heavens/src/ephemeris/ephemeris.js",
    "heavens/src/ephemeris/compass-engine.js",
    "heavens/src/ephemeris/truth-engine.js",
    "heavens/src/ephemeris/readings-engine.js",
    "heavens/src/data/astronomical-events.js",
    "heavens/src/ui/scene-directive.js",
  ],
  winterSolstice2026: {
    targetYear,
    exactUtcIso: solsticeDate.toISOString(),
    jdUtc: Number(solsticeJdUtc.toFixed(7)),
    deltaTSec: Number(solsticeDeltaTSec.toFixed(3)),
    trueObliquityDeg: Number(solsticeTrueObliqDeg.toFixed(6)),
    solarEclipticLonDeg: Number(solsticeSunLon.toFixed(6)),
    solarDeclinationDeg: Number(solsticeSunDecDeg.toFixed(6)),
    subsolarLatDeg: Number(solsticeSunDecDeg.toFixed(4)),
    subsolarLonDeg: Number(subsolarLonDeg.toFixed(4)),
    haleakalaAtSolstice: {
      latDeg: HALEAKALA_LAT_DEG,
      lonDeg: HALEAKALA_LON_DEG,
      elevM: HALEAKALA_ELEV_M,
      hourAngleDeg: Number(haleakalaHourAngleAtSolsticeDeg.toFixed(3)),
      solarAltDeg: Number(haleakalaSolsticeAltAz.altDeg.toFixed(3)),
      solarRefractedAltDeg: Number(ephemeris.applyAtmosphericRefractionDeg(haleakalaSolsticeAltAz.altDeg).toFixed(3)),
      solarAzDeg: Number(haleakalaSolsticeAltAz.azDeg.toFixed(3)),
    },
    tropicalSign: solsticeRec.tropical.signName,
    tropicalDeg: solsticeRec.tropical.degFormatted,
    iauBackgroundConstellation: solsticeRec.astronomical.iauName,
    iauCode: solsticeRec.astronomical.iauCode,
    precessionExplanation: solsticeRec.precessionReconciliation.explanation,
    localTimes: {
      utc: formatLocalTz(solsticeDate, "UTC"),
      nyc_est: formatLocalTz(solsticeDate, "America/New_York"),
      chicago_cst: formatLocalTz(solsticeDate, "America/Chicago"),
      denver_mst: formatLocalTz(solsticeDate, "America/Denver"),
      la_pst: formatLocalTz(solsticeDate, "America/Los_Angeles"),
      maui_hst: formatLocalTz(solsticeDate, "Pacific/Honolulu"),
      london_gmt: formatLocalTz(solsticeDate, "Europe/London"),
    },
  },
  summerSolstice: {
    targetYear,
    exactUtcIso: summerSolsticeDate.toISOString(),
    jdUtc: Number(summerSolsticeJdUtc.toFixed(7)),
    trueObliquityDeg: Number(summerTrueObliqDeg.toFixed(6)),
    solarDeclinationDeg: Number(summerTrueObliqDeg.toFixed(6)),
  },
  haleakalaSolsticeGeometry: {
    latDeg: HALEAKALA_LAT_DEG,
    lonDeg: HALEAKALA_LON_DEG,
    elevM: HALEAKALA_ELEV_M,
    refractionHorizonDeg: REFRACTION_HORIZON_DEG,
    summitDipDeg: Number(HALEAKALA_DIP_DEG.toFixed(4)),
    apparentHorizonAltDeg: Number(HALEAKALA_APPARENT_HORIZON_ALT_DEG.toFixed(4)),
    juneSolsticeGeometric: computeDiurnalCrossing(HALEAKALA_LAT_DEG, +summerTrueObliqDeg, 0.0),
    juneSolsticeApparent: computeDiurnalCrossing(HALEAKALA_LAT_DEG, +summerTrueObliqDeg, HALEAKALA_APPARENT_HORIZON_ALT_DEG),
    decSolsticeGeometric: computeDiurnalCrossing(HALEAKALA_LAT_DEG, solsticeSunDecDeg, 0.0),
    decSolsticeApparent: computeDiurnalCrossing(HALEAKALA_LAT_DEG, solsticeSunDecDeg, HALEAKALA_APPARENT_HORIZON_ALT_DEG),
  },
  observers: observerSnapshots,
  hourlyTonightNycEst: hourlyTonightNyc,
  sceneDirectiveVerification: {
    allPassed: directiveChecks.every((d) => d.vetoReceipt.verdict === "PASS"),
    beats: directiveChecks,
    belowHorizonRimBeaconTest: belowBeacon,
  },
};

fs.mkdirSync(path.dirname(args.outPath), { recursive: true });
fs.writeFileSync(args.outPath, JSON.stringify(receipt, null, 2));

console.log("=== WINTER SOLSTICE 2026 ===");
console.log(JSON.stringify(receipt.winterSolstice2026, null, 2));
console.log("\n=== CHICAGO 8:00 PM CST (PLANETS) ===");
for (const p of chiRef.planets20Local) {
  console.log(`  ${p.name.padEnd(8)} alt=${String(p.altDeg).padStart(6)}° az=${String(p.azDeg).padStart(6)}° (${p.compassDir.padEnd(3)}) up=${p.aboveHorizon} sign=${p.tropicalSign} ${p.tropicalDeg} IAU=${p.iauConstellation} mag=${p.mag} rx=${p.isRetrograde}`);
}
console.log("\n=== CHICAGO 10:00 PM CST (PLANETS) ===");
for (const p of chiRef.planets22Local) {
  console.log(`  ${p.name.padEnd(8)} alt=${String(p.altDeg).padStart(6)}° az=${String(p.azDeg).padStart(6)}° (${p.compassDir.padEnd(3)}) up=${p.aboveHorizon}`);
}
console.log("\n=== NYC 8:00 PM EST (PLANETS) ===");
for (const p of nycRef.planets20Local) {
  if (["Sun", "Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury"].includes(p.name)) {
    console.log(`  ${p.name.padEnd(8)} alt=${String(p.altDeg).padStart(6)}° az=${String(p.azDeg).padStart(6)}° (${p.compassDir.padEnd(3)}) up=${p.aboveHorizon} IAU=${p.iauConstellation} mag=${p.mag}`);
  }
}
console.log("\n=== LA 8:00 PM PST (PLANETS) ===");
for (const p of laRef.planets20Local) {
  if (["Sun", "Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury"].includes(p.name)) {
    console.log(`  ${p.name.padEnd(8)} alt=${String(p.altDeg).padStart(6)}° az=${String(p.azDeg).padStart(6)}° (${p.compassDir.padEnd(3)}) up=${p.aboveHorizon} IAU=${p.iauConstellation} mag=${p.mag}`);
  }
}
console.log("\n=== CHICAGO 8:00 PM CST (TOP CONSTELLATIONS) ===");
for (const c of chiRef.constellations20Local.slice(0, 12)) {
  console.log(`  ${c.name.padEnd(14)} (${c.iauCode}) alt=${String(c.altDeg).padStart(6)}° az=${String(c.azDeg).padStart(6)}° (${c.compassDir.padEnd(3)}) u=${c.discU} v=${c.discV}`);
}
console.log("\n=== CHICAGO 8:00 PM CST (BRIGHT STARS) ===");
for (const s of chiRef.stars20Local.slice(0, 10)) {
  console.log(`  ${s.name.padEnd(12)} alt=${String(s.altDeg).padStart(6)}° az=${String(s.azDeg).padStart(6)}° (${s.compassDir.padEnd(3)}) mag=${s.mag}`);
}
console.log("\n=== MOON & EVENTS ===");
console.log("  Moon:", JSON.stringify(chiRef.moonSummary));
console.log("  Events:", chiRef.astronomicalEvents.map((e) => `${e.name}: ${e.statusLabel}`).join(" | "));
console.log(`\n=== HOURLY NYC EST (Dec 20, 2026) ===`);
for (const r of hourlyTonightNyc) {
  const b = r.bodies;
  console.log(`  ${r.localTimeEst}: Sun ${b.Sun.altDeg}° | Moon ${b.Moon.altDeg}° ${b.Moon.dir} | Sat ${b.Saturn.altDeg}° ${b.Saturn.dir} | Jup ${b.Jupiter.altDeg}° ${b.Jupiter.dir} | Mars ${b.Mars.altDeg}° ${b.Mars.dir}`);
}
console.log(`\n[VERIFIED] SceneDirective allPassed=${receipt.sceneDirectiveVerification.allPassed}`);
console.log(`[SAVED] ${args.outPath}`);
