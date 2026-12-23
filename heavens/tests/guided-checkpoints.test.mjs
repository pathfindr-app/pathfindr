import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  COLLAR_BOTTOM_SAFE_ZONE_DEG,
  COLLAR_DISC_R,
  COLLAR_VIEWBOX_SIZE,
  isAngleInBottomWhisperZone,
  renderExteriorInstrumentCollar,
  renderInCircleMechanicalPortal,
} from "../src/ui/guided-instrument-collar.js";
import {
  renderGuidedMiniDiagram,
  renderInCircleRetrogradeOrrery,
} from "../src/ui/guided-tour-board.js";
import {
  MIN_APERTURE_ZOOM,
  MAX_APERTURE_ZOOM,
  createGuidedCameraController,
} from "../src/ui/guided-camera.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");

const LEGACY_PII_REGEXES = [
  /\bKyle\b/i,
  /\bWinchester\b/i,
  /1991-06-20/i,
  /June\s+20(?:th)?,?\s*1991/i,
  /Jun\s+20,?\s*1991/i,
  /28°\s*Gemini/i,
  /14°\s*Libra/i,
  /2°\s*Leo/i,
];

function assertZeroLegacyPii(text, label) {
  for (const re of LEGACY_PII_REGEXES) {
    assert.equal(
      re.test(text),
      false,
      `${label} must not contain legacy PII pattern ${re}`
    );
  }
}

/**
 * Parse every `<textPath href="#id">...</textPath>` and its `<path id="..." d="M x0 y0 A ... x1 y1">`
 * from an exterior collar SVG and compute the arc midpoint clock azimuth (0°=12h, 180°=6h).
 */
function extractCollarTextPathMidpoints(svg) {
  const pathArcs = new Map();
  const pathRe = /<path\s+id="([^"]+)"\s+d="M\s*([-\d.]+)\s+([-\d.]+)\s+A\s*([-\d.]+)\s+([-\d.]+)\s+0\s+([01])\s+([01])\s+([-\d.]+)\s+([-\d.]+)"/g;
  let m;
  while ((m = pathRe.exec(svg)) !== null) {
    const id = m[1];
    const x0 = Number(m[2]);
    const y0 = Number(m[3]);
    const r = Number(m[4]);
    const sweep = Number(m[7]);
    const x1 = Number(m[8]);
    const y1 = Number(m[9]);
    const cx = COLLAR_VIEWBOX_SIZE * 0.5;
    const cy = COLLAR_VIEWBOX_SIZE * 0.5;
    const a0 = ((Math.atan2(x0 - cx, -(y0 - cy)) * 180) / Math.PI + 360) % 360;
    const a1 = ((Math.atan2(x1 - cx, -(y1 - cy)) * 180) / Math.PI + 360) % 360;
    let midDeg;
    if (sweep === 1) {
      const span = ((a1 - a0) % 360 + 360) % 360;
      midDeg = (a0 + span * 0.5) % 360;
    } else {
      const span = ((a0 - a1) % 360 + 360) % 360;
      midDeg = ((a0 - span * 0.5) % 360 + 360) % 360;
    }
    const rad = ((midDeg - 90) * Math.PI) / 180;
    pathArcs.set(id, {
      midDeg,
      midX: cx + Math.cos(rad) * r,
      midY: cy + Math.sin(rad) * r,
    });
  }

  const items = [];
  const tpRe = /<textPath\s+href="#([^"]+)"[^>]*>([^<]*)<\/textPath>/g;
  while ((m = tpRe.exec(svg)) !== null) {
    const geom = pathArcs.get(m[1]);
    if (geom) {
      items.push({ id: m[1], text: m[2], ...geom });
    }
  }
  return items;
}

// ---------------------------------------------------------------------------
// 1. M2-T2 Mandatory PII Gate across all owned UI & entrypoint files
// ---------------------------------------------------------------------------
test("M2-T2: Zero legacy Kyle PII strings across collar, board, onboarding, index.html, and app.js", () => {
  const ownedFiles = [
    "index.html",
    "src/ui/guided-instrument-collar.js",
    "src/ui/guided-tour-board.js",
    "src/ui/onboarding-tour.js",
    "src/app.js",
  ];
  for (const rel of ownedFiles) {
    const full = path.join(HEAVENS_DIR, rel);
    const src = fs.readFileSync(full, "utf8");
    assertZeroLegacyPii(src, rel);
  }

  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/app.js"), "utf8");
  assert.equal(
    /\bGUIDED_LESSONS\b/.test(appSrc),
    false,
    "app.js must not route live UI or default launches to legacy GUIDED_LESSONS"
  );
  assert.equal(
    /btn-guided-switch-kyle/.test(appSrc),
    false,
    "app.js must not retain btn-guided-switch-kyle"
  );

  const obSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/onboarding-tour.js"), "utf8");
  assert.match(
    obSrc,
    /Preview 101 Sample Course instead/,
    "onboarding-tour.js escape button must reference 101 Sample Course without persona leakage"
  );
});

// ---------------------------------------------------------------------------
// 2. M2-T1 Cache-Bust Token Gate in heavens/index.html
// ---------------------------------------------------------------------------
test("M2-T1: heavens/index.html bumps all stylesheet and app.js cache-bust tokens to ?v=20261219m8", () => {
  const html = fs.readFileSync(path.join(HEAVENS_DIR, "index.html"), "utf8");
  const expectedAssetPatterns = [
    /\.\/styles\.css\?v=2026122\d+[a-z0-9]*/i,
    /\.\/themes-extra\.css\?v=2026122\d+[a-z0-9]*/i,
    /\.\/onboarding-tour\.css\?v=2026122\d+[a-z0-9]*/i,
    /\.\/src\/sky-sight\/sky-sight-ui\.css\?v=2026122\d+[a-z0-9]*/i,
    /\.\/src\/app\.js\?v=2026122\d+[a-z0-9]*/i,
  ];
  for (const pat of expectedAssetPatterns) {
    assert.match(
      html,
      pat,
      `index.html must include cache-busted asset matching ${pat}`
    );
  }
  assert.equal(
    /\?v=20261217/.test(html),
    false,
    "index.html must not contain stale ?v=20261217* cache-bust tokens"
  );
});

// ---------------------------------------------------------------------------
// 3. Aspect Hinge Portal & 12-Zodiac-Divisions Exterior Collar Safe-Zone Gate
// ---------------------------------------------------------------------------
test("renderInCircleMechanicalPortal('aspect_hinge', { storyStage: 'gold_arm' }) omits Kyle PII and uses generic Birth Sun copy", () => {
  const svg = renderInCircleMechanicalPortal("aspect_hinge", { storyStage: "gold_arm" });
  assertZeroLegacyPii(svg, "aspect_hinge gold_arm portal SVG");
  assert.match(svg, /GOLD HAND · YOUR BIRTH SUN/);
  assert.match(svg, /12 o'clock on your birth sky/);
  assert.match(svg, /◆ YOUR BIRTH SUN/);
});

test("renderExteriorInstrumentCollar with showZodiacWheelDivisions: true renders all 12 divisions and clears [140°, 220°]", () => {
  const configs = [
    { mode: "dual_layer", activeLayer: "both", showZodiacWheelDivisions: true, zodiacWheelOffsetDeg: 0 },
    { mode: "degree_tracker", bodyName: "Sun", signName: "Scorpio", eclLonDeg: 214, pointerAngleDeg: 180, showZodiacWheelDivisions: true, zodiacWheelOffsetDeg: 15 },
    { mode: "houses_dial", ascAngleDeg: 270, activeHouse: 5, showZodiacWheelDivisions: true, zodiacWheelOffsetDeg: 30 },
    { mode: "dual_layer", activeLayer: "intro", showZodiacWheelDivisions: true, activeSign: "Libra", zodiacWheelOffsetDeg: 45 },
  ];

  for (const cfg of configs) {
    const svg = renderExteriorInstrumentCollar(cfg);
    assertZeroLegacyPii(svg, `exterior collar (${cfg.mode})`);

    const divMatches = svg.match(/data-zodiac-division="\d+"/g) || [];
    assert.equal(divMatches.length, 12, `Expected 12 zodiac division sectors for mode=${cfg.mode}`);

    // Confirm zero zodiac wheel textPath labels intrude into COLLAR_BOTTOM_SAFE_ZONE_DEG [140°, 220°]
    const items = extractCollarTextPathMidpoints(svg);
    assert.ok(items.length > 0, `Expected collar rim labels for mode=${cfg.mode}`);
    const wheelItems = items.filter((it) => it.id.startsWith("gic-zw-"));
    assert.ok(wheelItems.length >= 8 && wheelItems.length <= 10, `Expected 8..10 visible non-bottom zodiac rim codes, got ${wheelItems.length}`);
    for (const it of wheelItems) {
      assert.equal(
        isAngleInBottomWhisperZone(it.midDeg),
        false,
        `Zodiac wheel label "${it.text}" landed inside [${COLLAR_BOTTOM_SAFE_ZONE_DEG.min}°, ${COLLAR_BOTTOM_SAFE_ZONE_DEG.max}°] at midDeg=${it.midDeg.toFixed(1)}°`
      );
      assert.ok(
        !(it.midY > 540 && Math.abs(it.midX - 300) < 110),
        `Zodiac wheel label "${it.text}" dropped into bottom whisper band at (${it.midX.toFixed(1)}, ${it.midY.toFixed(1)})`
      );
    }
  }

  // Noon-Chart honesty on houses_dial collar
  const noonCollar = renderExteriorInstrumentCollar({ mode: "houses_dial", timeUnknown: true, activeHouse: 1 });
  assert.match(noonCollar, /NOON CHART/);
  assert.equal(/RISING SIGN/i.test(noonCollar), false, "Noon houses_dial must not show Rising Sign");
});

/**
 * Extract all numeric (x, y) geometry coordinates from <line>, <polygon>, and non-<defs> <path> elements
 * inside the collar SVG, returning { x, y, r, clockDeg } relative to center (300, 300).
 */
function extractCollarGeometryPoints(svg) {
  const body = svg.replace(/<defs>[\s\S]*?<\/defs>/g, "");
  const cx = COLLAR_VIEWBOX_SIZE * 0.5;
  const cy = COLLAR_VIEWBOX_SIZE * 0.5;
  const pts = [];
  const pushPt = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const dx = x - cx;
    const dy = y - cy;
    const r = Math.hypot(dx, dy);
    const clockDeg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    pts.push({ x, y, r, clockDeg });
  };

  const lineRe = /<line\b[^>]*x1="([-\d.]+)"[^>]*y1="([-\d.]+)"[^>]*x2="([-\d.]+)"[^>]*y2="([-\d.]+)"/g;
  let m;
  while ((m = lineRe.exec(body)) !== null) {
    pushPt(Number(m[1]), Number(m[2]));
    pushPt(Number(m[3]), Number(m[4]));
  }

  const polyRe = /<polygon\b[^>]*points="([^"]+)"/g;
  while ((m = polyRe.exec(body)) !== null) {
    const pairRe = /([-\d.]+),([-\d.]+)/g;
    let pm;
    while ((pm = pairRe.exec(m[1])) !== null) {
      pushPt(Number(pm[1]), Number(pm[2]));
    }
  }

  const pathRe = /<path\b[^>]*\bd="([^"]+)"/g;
  while ((m = pathRe.exec(body)) !== null) {
    const d = m[1];
    // M x y / L x y / A rx ry rot large sweep x y
    const segRe = /([MLA])\s*([^MLA Zz]+)/g;
    let sm;
    while ((sm = segRe.exec(d)) !== null) {
      const nums = sm[2].trim().split(/[\s,]+/).map(Number);
      if (sm[1] === "A" && nums.length >= 7) {
        pushPt(nums[5], nums[6]);
      } else if ((sm[1] === "M" || sm[1] === "L") && nums.length >= 2) {
        pushPt(nums[0], nums[1]);
      }
    }
  }
  return pts;
}

test("Chrome QA Fix: showZodiacWheelDivisions omits overlapping 0° header banner & bounds [152°, 208°] <= COLLAR_DISC_R + 12", () => {
  const svg = renderExteriorInstrumentCollar({
    mode: "degree_tracker",
    badge: "12 ZODIAC SIGNS · OUTER WHEEL",
    showZodiacWheelDivisions: true,
    zodiacWheelOffsetDeg: 0,
  });

  // Zero overlapping 0° title colliding with PIS (345°) & ARI (15°)
  const items = extractCollarTextPathMidpoints(svg);
  assert.equal(
    items.some((it) => /12 ZODIAC SIGNS|OUTER WHEEL/i.test(it.text)),
    false,
    "showZodiacWheelDivisions must omit the overlapping 0° '12 ZODIAC SIGNS · OUTER WHEEL' curved banner"
  );
  const pis = items.find((it) => it.text === "PIS");
  const ari = items.find((it) => it.text === "ARI");
  assert.ok(pis && ari, "Expected PIS and ARI rim labels when showZodiacWheelDivisions is active");
  for (const it of items) {
    if (it === pis || it === ari) continue;
    const distToZero = Math.min(it.midDeg, 360 - it.midDeg);
    assert.ok(
      distToZero >= 25,
      `Collar label "${it.text}" at midDeg=${it.midDeg.toFixed(1)}° intrudes into 0° gap between PIS and ARI`
    );
  }

  // Every geometric vertex inside [152°, 208°] must stay strictly <= COLLAR_DISC_R + 12
  const pts = extractCollarGeometryPoints(svg);
  const bottomPts = pts.filter((p) => p.clockDeg >= 152 && p.clockDeg <= 208);
  assert.ok(bottomPts.length > 0, "Expected bottom zodiac wheel geometry points");
  for (const p of bottomPts) {
    assert.ok(
      p.r <= COLLAR_DISC_R + 12,
      `Zodiac wheel bottom point at clockDeg=${p.clockDeg.toFixed(1)}° protruded to r=${p.r.toFixed(1)} (> ${COLLAR_DISC_R + 12})`
    );
  }
});

test("Chrome QA Fix: degree_tracker for Libra (180°–210°) keeps exterior pointer/bracket radius <= COLLAR_DISC_R + 12", () => {
  const svg = renderExteriorInstrumentCollar({
    mode: "degree_tracker",
    bodyName: "Sun",
    signName: "Libra",
    eclLonDeg: 201,
    degInSign: 21,
    pointerAngleDeg: 201,
  });

  const pts = extractCollarGeometryPoints(svg);
  const bottomPts = pts.filter((p) => p.clockDeg >= 150 && p.clockDeg <= 210);
  assert.ok(bottomPts.length > 0, "Expected Libra degree_tracker geometry points in [150°, 210°]");
  for (const p of bottomPts) {
    assert.ok(
      p.r <= COLLAR_DISC_R + 12,
      `Libra degree_tracker bottom vertex at clockDeg=${p.clockDeg.toFixed(1)}° protruded to r=${p.r.toFixed(1)} (> ${COLLAR_DISC_R + 12})`
    );
  }

  // Also verify styles.css bounds .guided-caption-text & .guided-tour-caption-stage cleanly on desktop & mobile
  const css = fs.readFileSync(path.join(HEAVENS_DIR, "styles.css"), "utf8");
  assert.match(css, /\.guided-tour-caption-stage\s*\{[^}]*max-height:\s*min\(256px,\s*31dvh\);[^}]*overflow:\s*hidden;/s);
  assert.match(css, /\.guided-caption-text\s*\{[^}]*max-height:\s*3\.9em;[^}]*overflow-y:\s*auto;/s);
  assert.match(css, /\.guided-caption-text\s*\{[^}]*max-height:\s*3\.78em;[^}]*overflow-y:\s*auto;/s);
});

// ---------------------------------------------------------------------------
// 4. Mini-Diagrams Parameterization, Noon-Chart Honesty & Law 2 Orb Guards
// ---------------------------------------------------------------------------
test("renderGuidedMiniDiagram enforces Noon-Chart honesty, parameterizes signs/synthesis, and emits zero Kyle PII", () => {
  // 4a. natal_card with timeUnknown: true (Kenji-style Noon chart)
  const noonNatal = renderGuidedMiniDiagram("natal_card", {
    timeUnknown: true,
    natalChart: {
      sunSign: { name: "Capricorn", degInSign: 12.4 },
      moonSign: { name: "Pisces", degInSign: 3.8 },
      risingSign: null,
    },
  });
  assertZeroLegacyPii(noonNatal, "natal_card noon");
  assert.match(noonNatal, /NOON CHART/);
  assert.match(noonNatal, /Add Time/);
  assert.match(noonNatal, /12° Capricorn/);
  assert.match(noonNatal, /3° Pisces/);
  assert.equal(/\bRISING\b/.test(noonNatal), false, "Noon natal_card must not display RISING header");

  // 4b. natal_card with empty chart uses neutral fallbacks (zero 28° Gemini / 14° Libra / 2° Leo)
  const emptyNatal = renderGuidedMiniDiagram("natal_card", { natalChart: null, timeUnknown: false });
  assertZeroLegacyPii(emptyNatal, "natal_card empty fallback");
  assert.match(emptyNatal, /Birth Sky/);

  // 4c. active_transit with null orbDeg obeys Law 2 (never coerces null -> 0.0° or 0.04°)
  const nullOrbTransit = renderGuidedMiniDiagram("active_transit", {
    activeTransitHit: {
      transitBodyName: "Jupiter",
      natalLabel: "Natal Moon",
      angleDeg: 120,
      aspectName: "Trine",
      orbDeg: null,
    },
  });
  assertZeroLegacyPii(nullOrbTransit, "active_transit null orb");
  assert.match(nullOrbTransit, /Active · Live Blue Ring/);
  assert.equal(/0\.0° orb|0\.04/.test(nullOrbTransit), false, "null orbDeg must never coerce to 0.0° or 0.04°");

  // 4d. sign_slice dynamically highlights primarySign vs contrastSign (never hardcoded Gemini/Taurus)
  const slicePrimary = renderGuidedMiniDiagram("sign_slice", {
    primarySign: "Scorpio",
    primaryStyle: "DEEP",
    contrastSign: "Libra",
    contrastStyle: "BALANCED",
    activeLegendKey: "Scorpio",
  });
  assertZeroLegacyPii(slicePrimary, "sign_slice Scorpio");
  assert.match(slicePrimary, /SCORPIO \[DEEP\]/);
  assert.match(slicePrimary, /LIBRA \[BALANCED\]/);
  assert.equal(/GEMINI|TAURUS/i.test(slicePrimary), false, "Parameterized sign_slice must not leak Gemini or Taurus");

  // 4e. aspect_protractor synthesis mode is parameterized and Noon-Chart honest
  const synthNoon = renderGuidedMiniDiagram("aspect_protractor", {
    aspectName: "synthesis",
    timeUnknown: true,
    natalChart: { sunSign: { name: "Libra", degInSign: 21.1 } },
    activeTransitHit: {
      dateLabel: "MAY 14, 2026 · REAL SKY",
      transitBodyName: "Jupiter",
      natalLabel: "Libra Sun",
      angleDeg: 120,
      aspectName: "Trine",
      house: 11,
      theme: "Creative expansion",
    },
  });
  assertZeroLegacyPii(synthNoon, "aspect_protractor synthesis");
  assert.match(synthNoon, /MAY 14, 2026 · REAL SKY/);
  assert.match(synthNoon, /LIVE JUPITER \+ 120° TRINE/);
  assert.match(synthNoon, /LIBRA SUN/);
  assert.equal(/· H11/.test(synthNoon), false, "Noon synthesis diagram must omit house suffix H11");

  // 4f. houses_wheel with timeUnknown: true emits NOON CHART & zero hardcoded Leo
  const noonHouses = renderGuidedMiniDiagram("houses_wheel", { timeUnknown: true, natalChart: null });
  assertZeroLegacyPii(noonHouses, "houses_wheel noon");
  assert.match(noonHouses, /NOON CHART/);
  assert.equal(/Leo Rising/i.test(noonHouses), false, "Noon houses_wheel must not fabricate Leo Rising");

  // 4g. renderInCircleRetrogradeOrrery parameterizes planetName, signName & isInferiorPlanet
  const mercuryRx = renderInCircleRetrogradeOrrery(0.5, {
    planetName: "Mercury",
    signName: "Pisces",
    isInferiorPlanet: true,
  });
  assertZeroLegacyPii(mercuryRx, "retrograde orrery Mercury");
  assert.match(mercuryRx, /MERCURY · FASTER/);
  assert.match(mercuryRx, /PISCES/);
  assert.match(mercuryRx, /MERCURY PASSES ON INNER LANE|APPARENT BACKWARD S-LOOP/);
});

// ---------------------------------------------------------------------------
// 5. Guided Camera Reset & Hard Viewport Reset Checkpoint Contract Gate
// ---------------------------------------------------------------------------
test("Guided camera controller reclaims manual 2.4x zoomed & panned state cleanly on reset checkpoint", () => {
  const cam = createGuidedCameraController();
  // Simulate user manually zooming to 2.4x and panning away from center
  cam.setApertureTarget({ zoom: 2.4, u: 0.62, v: -0.48, immediate: true });
  const zoomed = cam.getState();
  assert.ok(zoomed.zoom >= 2.39 && zoomed.zoom <= MAX_APERTURE_ZOOM, "Expected manual 2.4x zoom");
  assert.ok(Math.hypot(zoomed.panX, zoomed.panY) > 0.01, "Expected non-zero manual pan offset");

  // Checkpoint reset restores exact 1.0x centered aperture immediately
  cam.reset({ immediate: true });
  const reset = cam.getState();
  assert.equal(reset.zoom, MIN_APERTURE_ZOOM);
  assert.equal(reset.panX, 0);
  assert.equal(reset.panY, 0);
  assert.equal(reset.isTransitioning, false);
});

test("app.js wires Hard Viewport Reset Checkpoints, beat.sceneDirective, Rim Beacon, Single-Planet Spotlight & __heavensDebug", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/app.js"), "utf8");

  // 5a. Checkpoint helper & telemetry debug hook
  assert.match(appSrc, /function enforceGuidedViewportCheckpoint\s*\(\s*reason/);
  assert.match(appSrc, /function getGuidedCheckpointState\s*\(\s*\)/);
  assert.match(appSrc, /window\.__heavensDebug\s*=\s*Object\.freeze/);
  assert.match(appSrc, /apertureState:\s*engine\.getApertureState\?\.\(\)\s*\?\?\s*null|const apertureState = engine\.getApertureState\?\.\(\)\s*\?\?\s*null/);
  assert.match(appSrc, /checkpointCount:/);
  assert.match(appSrc, /lastCheckpointReason:/);
  assert.match(appSrc, /activeBeatId:/);
  assert.match(appSrc, /activeRimBeacon:/);

  // 5b. Invoked across chapter, step, and midpoint transitions
  assert.match(appSrc, /checkpointReason:\s*"chapter"/);
  assert.match(appSrc, /checkpointReason:\s*nextLesson !== prevLessonIdx \? "chapter" : "step"/);
  assert.match(appSrc, /beatCp === "midpoint" \|\| beatCp === "chapter" \|\| beatCp === "step"/);

  // 5c. Checkpoint clears manual override, stray focus, rim beacon & camera zoom/pan
  assert.match(appSrc, /guidedState\.userManualTapOverride = false;/);
  assert.match(appSrc, /guidedState\.manualPortalOverride = null;/);
  assert.match(appSrc, /guidedState\.detailedSkyView = false;/);
  assert.match(appSrc, /guidedCamera\.reset\(\{\s*immediate:\s*true\s*\}\);/);

  // 5d. beat.sceneDirective consumption: tropicalWedges, clutterDim, single-planet spotlight, houses & rim beacon
  assert.match(appSrc, /validateTropicalWedgesForDemo\(directive\.tropicalWedges\)/);
  assert.match(appSrc, /directive\.demoRimBeacon\.j2000Vec/);
  assert.match(appSrc, /engine\.setHorizonPull\?\.\(rimSpec\)/);
  assert.match(appSrc, /engine\.setHorizonPull\?\.\(null\)/);
  assert.match(appSrc, /preserveHorizonForRimBeacon:\s*hasRimBeacon/);
  assert.match(appSrc, /spotlight\.focusedTransitName/);
  assert.match(appSrc, /resolveTruthfulIauHostEntity\(/);
  assert.match(appSrc, /findIauConstellationForJ2000Vec\(j2000Vec,\s*catalogs\)/);
  assert.match(appSrc, /showZodiacWheelDivisions:\s*Boolean\(directive\?\.spotlight\?\.showZodiacWheelDivisions/);
  assert.match(appSrc, /layerMode === "houses"/);
  assert.match(appSrc, /houseHighlightBodies:\s*houseBodies/);

  // 5e. Section 5 hardening: zero hardcoded 0.04 orb fallback & Law 2 compliance
  assert.equal(
    /toFiniteNumberOrNull\(beat\.realDate\.orbDeg\)\s*\?\?\s*0\.04/.test(appSrc),
    false,
    "updateGuidedDiagramOnly must not fall back to hardcoded 0.04 orbDeg"
  );
  assert.equal(
    /Number\.isFinite\s*\(\s*Number\s*\(/.test(appSrc),
    false,
    "app.js must obey Law 2 with zero unguarded Number.isFinite(Number(...))"
  );
});
