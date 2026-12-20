#!/usr/bin/env node
/**
 * Pathfindr Celestial Story Studio — Cardstock v2 /heavens/ Theme Library & Star-Search Capture
 * =============================================================================================
 * Owner's Strict Mandate:
 *   - ZERO AHSOKA_HOLO, ZERO COSMIC_* nebula, 100% solid cotton-rag cardstock plate themes!
 *   - 1080x1920 @ 24fps, H.264 yuv420p, CRF 18, 5.50s (132f) / 6.00s (144f) for 3-theme morphs.
 *   - ZERO UI chrome, ZERO colliding constellation text, 100% intact 360° rims on ALL Zenith shots.
 *   - On ALL 3/4 Relief spotlight shots: isolate ONLY the target 1-2 constellations in spotlight
 *     mode, framed inside x = 15%..85%, y = 22%..76%, with planets suppressed to avoid label clutter.
 *   - On ALL pure stars drift / Southern Milky Way shots: labels:false, grid:false, greatCircles:false.
 *
 * Output directory:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/cardstock-v2/
 * Contact sheets:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/cardstock-v2/qa/sheet_<name>.png
 * Manifest:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/cardstock-v2/manifest.json
 *
 * Usage:
 *   node capture_cardstock_v2.cjs --preview-only
 *   node capture_cardstock_v2.cjs --all
 *   node capture_cardstock_v2.cjs --clips c02,c03,c04 --preview-only
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');

const ROOT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr';
const OUT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/cardstock-v2';
const QA_DIR = path.join(OUT_DIR, 'qa');
const FFMPEG = '/opt/homebrew/bin/ffmpeg';
const FFPROBE = '/opt/homebrew/bin/ffprobe';
const PORT = 0;
const FPS = 24;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

function resolveChromiumExecutable() {
  const candidates = [
    '/Users/bradleyarakaki/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  const cacheDir = '/Users/bradleyarakaki/Library/Caches/ms-playwright';
  if (fs.existsSync(cacheDir)) {
    const dirs = fs.readdirSync(cacheDir)
      .filter((d) => d.startsWith('chromium_headless_shell-'))
      .sort()
      .reverse();
    for (const d of dirs) {
      candidates.unshift(path.join(cacheDir, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'));
    }
  }
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const CHROMIUM_EXEC = resolveChromiumExecutable();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.mjs':  'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf':  'font/ttf',
  '.woff2':'font/woff2',
  '.bin':  'application/octet-stream',
};

function startStaticServer(rootDir, port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        let filePath = path.normalize(path.join(rootDir, urlPath));
        if (!filePath.startsWith(rootDir)) {
          res.writeHead(403); res.end('Forbidden'); return;
        }
        if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }
        if (!fs.existsSync(filePath)) {
          res.writeHead(404); res.end('Not found'); return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        });
        fs.createReadStream(filePath).pipe(res);
      } catch (e) {
        res.writeHead(500); res.end(String(e));
      }
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function easeInOutSine(t) {
  t = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

const PURE_STAGE_CSS = `
  #stage > *:not(#poster-viewport-slot),
  #mobile-glyph-dock, #mobile-sheet, #mobile-sheet-backdrop, #fs-tools-dock,
  #tarot-intro-overlay, #top-bar, #mobile-crown, #btn-menu, #btn-fullscreen,
  #btn-exit-fullscreen, #studio-rail, #stearns-left, #stearns-right, #menu-backdrop,
  #focus-tray, #sky-demo-stage, #sky-target-status, #mobile-folio-nav, #mobile-folios,
  #constellation-overlay, #guided-tour-overlay, #print-studio-overlay, #share-toast,
  .heavens-drawer-backdrop, .heavens-commerce-drawer, .heavens-pwa-drawer,
  .heavens-account-drawer, .poster-fs-corner-btn, .birth-quick-ribbon, .place-finish-popover {
    display: none !important;
    opacity: 0 !important;
    pointer-events: none !important;
  }
  html, body, #stage, #poster-viewport-slot, #heavens-canvas {
    width: 100% !important;
    height: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: hidden !important;
  }
`;

const PAGE_HELPERS_JS = `
  window.__computeOffsetForLst = function(targetLstDeg, anchorMin = 0) {
    const h = window.__heavens;
    h.setOffsetMinutes(anchorMin, false);
    const lst0 = h.getSkyState().timeState.lstDeg;
    h.setOffsetMinutes(anchorMin + 60, false);
    const lst60 = h.getSkyState().timeState.lstDeg;
    const degPerMin = (((lst60 - lst0) % 360) + 360) % 360 / 60;
    let delta = ((targetLstDeg - lst0) % 360 + 360) % 360;
    if (delta > 180) delta -= 360;
    const estMin = anchorMin + delta / degPerMin;
    h.setOffsetMinutes(estMin, false);
    const lstEst = h.getSkyState().timeState.lstDeg;
    let err = ((targetLstDeg - lstEst) % 360 + 360) % 360;
    if (err > 180) err -= 360;
    const finalMin = estMin + err / degPerMin;
    return { offsetMin: finalMin, degPerMin };
  };

  window.__computeAscLonDeg = function(lstDeg, latDeg) {
    const eps = 23.4392911 * Math.PI / 180;
    const phi = latDeg * Math.PI / 180;
    const th = lstDeg * Math.PI / 180;
    const y = -Math.cos(th);
    const x = Math.sin(th) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps);
    return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  };
`;

const LOCATIONS = {
  maui:     { id: 'maui',     label: 'Maui, Hawaii',    locationName: 'MAUI',     titleLocation: 'MAUI',     latDeg: 20.7984,  lonDeg: -156.3319, tzOffsetStr: '-10:00', tzLabel: 'HST' },
  athens:   { id: 'athens',   label: 'Athens, Greece',  locationName: 'ATHENS',   titleLocation: 'ATHENS',   latDeg: 37.9838,  lonDeg: 23.7275,   tzOffsetStr: '+02:00', tzLabel: 'EET' },
  delphi:   { id: 'delphi',   label: 'Delphi, Greece',  locationName: 'DELPHI',   titleLocation: 'DELPHI',   latDeg: 38.4824,  lonDeg: 22.5010,   tzOffsetStr: '+02:00', tzLabel: 'EET' },
  florence: { id: 'florence', label: 'Florence, Italy', locationName: 'FLORENCE', titleLocation: 'FLORENCE', latDeg: 43.7696,  lonDeg: 11.2558,   tzOffsetStr: '+01:00', tzLabel: 'CET' },
  beijing:  { id: 'beijing',  label: 'Beijing, China',  locationName: 'BEIJING',  titleLocation: 'BEIJING',  latDeg: 39.9042,  lonDeg: 116.4074,  tzOffsetStr: '+08:00', tzLabel: 'CST' },
  giza:     { id: 'giza',     label: 'Giza, Egypt',     locationName: 'GIZA',     titleLocation: 'GIZA',     latDeg: 29.9792,  lonDeg: 31.1342,   tzOffsetStr: '+02:00', tzLabel: 'EET' },
  cusco:    { id: 'cusco',    label: 'Cusco, Peru',     locationName: 'CUSCO',    titleLocation: 'CUSCO',    latDeg: -13.5319, lonDeg: -71.9675,  tzOffsetStr: '-05:00', tzLabel: 'PET' },
  varanasi: { id: 'varanasi', label: 'Varanasi, India', locationName: 'VARANASI', titleLocation: 'VARANASI', latDeg: 25.3176,  lonDeg: 82.9739,   tzOffsetStr: '+05:30', tzLabel: 'IST' },
  babylon:  { id: 'babylon',  label: 'Babylon, Iraq',   locationName: 'BABYLON',  titleLocation: 'BABYLON',  latDeg: 32.5422,  lonDeg: 44.4211,   tzOffsetStr: '+03:00', tzLabel: 'AST' },
};

// Reusable builder: Intact 360° Zenith pure-stars plate with brass compass OR 12-house polar sweep
function makeZenithClip({
  id, preset, location, lstStart, lstSpan, anchorMin = 0,
  demoKind, demoOpts = {}, suppressPlanets = true, description,
}) {
  return {
    id,
    preset,
    view: 'zenith',
    description,
    frames: 132,
    sampleFractions: [0, 0.33, 0.66, 0.99],
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=${preset}&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(({ preset, location, lstStart, anchorMin, demoKind, demoOpts, suppressPlanets }) => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        if (location) h.applyLocalLocation(location);
        h.setPreset(preset, true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        h.engine.setPlanetsSuppressed?.(suppressPlanets);
        h.setZoom(1.0);
        h.setPan(0, 0);
        const cal = window.__computeOffsetForLst(lstStart, anchorMin);
        window.__clipBaseMin = cal.offsetMin;
        window.__clipDegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__clipBaseMin, false);
        if (demoKind === 'houses') {
          const startAsc = window.__computeAscLonDeg(lstStart, location ? location.latDeg : 20.8);
          h.engine.setSkyDemo({
            mode: 'houses',
            ascLonDeg: startAsc,
            showRimHighlight: true,
            dimBackground: demoOpts.dimBackground ?? false,
            immediate: true,
            paused: false,
            ...demoOpts,
          });
          h.engine.setSkyDemoElapsed(0.45);
        } else if (demoKind === 'compass') {
          h.engine.setSkyDemo({
            mode: 'aspect',
            aspectName: demoOpts.aspectName || 'Trine',
            angleDeg: demoOpts.angleDeg ?? 60,
            lonADeg: demoOpts.lonADeg ?? 230.0,
            lonBDeg: demoOpts.lonBDeg ?? 290.0,
            tone: demoOpts.tone || 'gold',
            showRimHighlight: true,
            sweepDurationSec: 3.8,
            animateSweep: true,
            dimBackground: demoOpts.dimBackground ?? false,
            immediate: true,
            paused: false,
          });
          h.engine.setSkyDemoElapsed(0.25);
        }
        h.engine.renderOnce(1 / 24);
      }, { preset, location, lstStart, anchorMin, demoKind, demoOpts, suppressPlanets });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const lightAz = -18 + e * 36;
      const lightEl = 1 + Math.sin(t * Math.PI) * 5;
      await page.evaluate(({ t, lstSpan, lightAz, lightEl }) => {
        const h = window.__heavens;
        const mins = window.__clipBaseMin + (t * lstSpan) / window.__clipDegPerMin;
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lstSpan, lightAz, lightEl });
    },
  };
}

// Reusable builder: 3/4 Relief single/dual constellation spotlight on solid cardstock
function makeSpotlightClip({
  id, preset, location, isolateTargets, lstStart, lstSpan, anchorMin = 0,
  azStart = -14, azSpan = 18, elStart = 10, elArc = 4, distStart = 1.34, distSpan = -0.09,
  dimLevel = 0.42, description,
}) {
  return {
    id,
    preset,
    view: 'macro3q',
    isolate: Array.isArray(isolateTargets) ? isolateTargets : [isolateTargets],
    description,
    frames: 132,
    sampleFractions: [0, 0.33, 0.66, 0.99],
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=${preset}&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(({ preset, location, isolateTargets, lstStart, anchorMin, azStart, elStart, distStart, dimLevel }) => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        if (location) h.applyLocalLocation(location);
        h.setPreset(preset, true);
        h.engine.clearSkyDemo();
        h.engine.setPlanetsSuppressed?.(true);
        h.engine.focus.setDimLevel(dimLevel);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('spotlight');
        const cal = window.__computeOffsetForLst(lstStart, anchorMin);
        window.__clipBaseMin = cal.offsetMin;
        window.__clipDegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__clipBaseMin, false);
        h.isolate(isolateTargets, true);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(azStart, elStart, distStart);
        h.engine.renderOnce(1 / 24);
      }, { preset, location, isolateTargets, lstStart, anchorMin, azStart, elStart, distStart, dimLevel });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = azStart + e * azSpan;
      const el = elStart + Math.sin(t * Math.PI) * elArc;
      const dist = distStart + e * distSpan;
      const lightAz = -18 + e * 36;
      await page.evaluate(({ t, lstSpan, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        const mins = window.__clipBaseMin + (t * lstSpan) / window.__clipDegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lstSpan, az, el, dist, lightAz });
    },
  };
}

// Reusable builder: 3/4 Relief pure stars clean cardstock drift (ZERO labels, ZERO grid, ZERO greatCircles)
function makeStarsDriftClip({
  id, preset, location, lstStart, lstSpan, anchorMin = 0,
  azStart = -22, azSpan = 42, elStart = 10, elArc = 5, distStart = 1.18, distSpan = -0.14,
  description,
}) {
  return {
    id,
    preset,
    view: 'macro3q',
    description,
    frames: 132,
    sampleFractions: [0, 0.33, 0.66, 0.99],
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=${preset}&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(({ preset, location, lstStart, anchorMin, azStart, elStart, distStart }) => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        if (location) h.applyLocalLocation(location);
        h.setPreset(preset, true);
        h.clearIsolation();
        h.engine.clearSkyDemo();
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        h.engine.setPlanetsSuppressed?.(true);
        h.engine.layoutRenderer?.setLayerVisibility?.({
          labels: false,
          greatCircles: false,
          grid: false,
        });
        const cal = window.__computeOffsetForLst(lstStart, anchorMin);
        window.__clipBaseMin = cal.offsetMin;
        window.__clipDegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__clipBaseMin, false);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(azStart, elStart, distStart);
        h.engine.renderOnce(1 / 24);
      }, { preset, location, lstStart, anchorMin, azStart, elStart, distStart });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = azStart + e * azSpan;
      const el = elStart + Math.sin(t * Math.PI) * elArc;
      const dist = distStart + e * distSpan;
      const lightAz = -20 + e * 40;
      await page.evaluate(({ t, lstSpan, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        const mins = window.__clipBaseMin + (t * lstSpan) / window.__clipDegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lstSpan, az, el, dist, lightAz });
    },
  };
}

// Reusable builder: 6.00s (144f) seamless real-time CARDSTOCK-ONLY 3-theme GPU shader morph
function make3ColorwayMorphClip({
  id, presets, mode, isolateTargets = null, location, lstStart, lstSpan,
  azStart = -15, azSpan = 20, elStart = 10, elArc = 4, distStart = 1.34, distSpan = -0.10,
  description,
}) {
  return {
    id,
    preset: presets.join(' -> '),
    view: 'macro3q',
    isolate: isolateTargets ? (Array.isArray(isolateTargets) ? isolateTargets : [isolateTargets]) : [],
    description,
    frames: 144, // 6.00s @ 24fps
    sampleFractions: [0.02, 0.48, 0.78, 0.99],
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=${presets[0]}&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(({ presets, mode, isolateTargets, location, lstStart, azStart, elStart, distStart }) => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        if (location) h.applyLocalLocation(location);
        h.setPreset(presets[0], true);
        h.engine.clearSkyDemo();
        h.engine.setPlanetsSuppressed?.(true);
        const cal = window.__computeOffsetForLst(lstStart, 0);
        window.__clipBaseMin = cal.offsetMin;
        window.__clipDegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__clipBaseMin, false);
        if (mode === 'spotlight' && isolateTargets) {
          h.engine.focus.setDimLevel(0.42);
          h.engine.setSkyVeilMode('figures', { immediate: true });
          h.engine.setGuidedConstellationVeil('spotlight');
          h.isolate(isolateTargets, true);
        } else {
          h.clearIsolation();
          h.engine.setSkyVeilMode('stars', { immediate: true });
          h.engine.setGuidedConstellationVeil('off');
          h.engine.layoutRenderer?.setLayerVisibility?.({
            labels: false,
            greatCircles: false,
            grid: false,
          });
        }
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(azStart, elStart, distStart);
        h.engine.renderOnce(1 / 24);
        window.__morphStage = 0;
      }, { presets, mode, isolateTargets, location, lstStart, azStart, elStart, distStart });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = azStart + e * azSpan;
      const el = elStart + Math.sin(t * Math.PI) * elArc;
      const dist = distStart + e * distSpan;
      const lightAz = -22 + e * 44;
      const stage = t < 0.30 ? 0 : (t < 0.63 ? 1 : 2);
      await page.evaluate(({ t, lstSpan, az, el, dist, lightAz, stage, presets }) => {
        const h = window.__heavens;
        if (stage !== window.__morphStage) {
          window.__morphStage = stage;
          h.setPreset(presets[stage], false);
        }
        const mins = window.__clipBaseMin + (t * lstSpan) / window.__clipDegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lstSpan, az, el, dist, lightAz, stage, presets });
    },
  };
}

const CLIPS = {
  // 1. ROSE_AMETHYST intact 360° Zenith, pure stars + live brass compass sweep
  c01: makeZenithClip({
    id: 'cardstock_rose_zenith_moon',
    preset: 'ROSE_AMETHYST',
    location: LOCATIONS.maui,
    lstStart: 256.0,
    lstSpan: 14.0,
    demoKind: 'compass',
    demoOpts: { aspectName: 'Lunar Arc', angleDeg: 58, lonADeg: 225.0, lonBDeg: 283.0, tone: 'gold', dimBackground: false },
    description: 'ROSE_AMETHYST intact 360° Zenith, pure stars + live brass compass sweep',
  }),

  // 2. ROSE_AMETHYST 3/4 Relief isolating ONLY Virgo + Spica — Ep 34 Astraea
  c02: makeSpotlightClip({
    id: 'cardstock_rose_virgo_spotlight',
    preset: 'ROSE_AMETHYST',
    location: LOCATIONS.athens,
    isolateTargets: 'Virgo',
    lstStart: 196.0,
    lstSpan: 8.0,
    azStart: -12,
    azSpan: 16,
    elStart: 10,
    elArc: 4,
    distStart: 1.80,
    distSpan: -0.08,
    description: 'ROSE_AMETHYST 3/4 Relief isolating ONLY Virgo + Spica (Ep 34 Astraea)',
  }),

  // 3. ROSE_AMETHYST 3/4 Relief isolating Cassiopeia + Andromeda — Ep 11, 13, 36
  c03: makeSpotlightClip({
    id: 'cardstock_rose_cassiopeia_andromeda',
    preset: 'ROSE_AMETHYST',
    location: LOCATIONS.florence,
    isolateTargets: ['Cassiopeia', 'Andromeda'],
    lstStart: 6.0,
    lstSpan: 10.0,
    azStart: -18,
    azSpan: 16,
    elStart: 10,
    elArc: 4,
    distStart: 2.02,
    distSpan: -0.08,
    description: 'ROSE_AMETHYST 3/4 Relief isolating Cassiopeia + Andromeda (Ep 11, 13, 36)',
  }),

  // 4. ROSE_AMETHYST 3/4 Relief isolating ONLY Delphinus over Delphi 38.48° N — Ep 32
  c04: makeSpotlightClip({
    id: 'cardstock_rose_delphinus_delphi',
    preset: 'ROSE_AMETHYST',
    location: LOCATIONS.delphi,
    isolateTargets: 'Delphinus',
    lstStart: 308.0,
    lstSpan: 7.0,
    azStart: -22,
    azSpan: 14,
    elStart: 10,
    elArc: 4,
    distStart: 1.58,
    distSpan: -0.08,
    description: 'ROSE_AMETHYST 3/4 Relief isolating ONLY Delphinus over Delphi 38.48° N (Ep 32)',
  }),

  // 5. ROSE_AMETHYST 3/4 Relief isolating ONLY Orion — Ep 14 Cecilia Payne & female-facing
  c05: makeSpotlightClip({
    id: 'cardstock_rose_orion_spotlight',
    preset: 'ROSE_AMETHYST',
    location: LOCATIONS.maui,
    isolateTargets: 'Orion',
    lstStart: 79.0,
    lstSpan: 7.0,
    azStart: -14,
    azSpan: 18,
    elStart: 10,
    elArc: 4,
    distStart: 1.34,
    distSpan: -0.09,
    description: 'ROSE_AMETHYST 3/4 Relief isolating ONLY Orion (Ep 14 Cecilia Payne)',
  }),

  // 6. ROSE_AMETHYST pure stars clean cardstock drift — female-facing filler replacement
  c06: makeStarsDriftClip({
    id: 'cardstock_rose_stars_drift',
    preset: 'ROSE_AMETHYST',
    location: LOCATIONS.maui,
    lstStart: 72.0,
    lstSpan: 24.0,
    azStart: -22,
    azSpan: 44,
    elStart: 10,
    elArc: 5,
    distStart: 1.16,
    distSpan: -0.14,
    description: 'ROSE_AMETHYST pure stars clean cardstock drift (labels/grid/greatCircles OFF)',
  }),

  // 7. CELESTIAL_EMERALD intact 360° Zenith, pure stars + live 12-house polar sweep — Ep 28 / Ep 37
  c07: makeZenithClip({
    id: 'cardstock_sage_zenith_compass',
    preset: 'CELESTIAL_EMERALD',
    location: LOCATIONS.beijing,
    lstStart: 288.0,
    lstSpan: 32.0,
    demoKind: 'houses',
    demoOpts: { dimBackground: false },
    description: 'CELESTIAL_EMERALD intact 360° Zenith, pure stars + live 12-house polar sweep (Ep 28 / Ep 37)',
  }),

  // 8. CELESTIAL_EMERALD 3/4 Relief isolating ONLY Pisces — Ep 23 Three Magi
  c08: makeSpotlightClip({
    id: 'cardstock_sage_pisces_spotlight',
    preset: 'CELESTIAL_EMERALD',
    location: LOCATIONS.babylon,
    isolateTargets: 'Pisces',
    lstStart: 8.0,
    lstSpan: 8.0,
    azStart: -16,
    azSpan: 18,
    elStart: 10,
    elArc: 4,
    distStart: 1.66,
    distSpan: -0.08,
    description: 'CELESTIAL_EMERALD 3/4 Relief isolating ONLY Pisces (Ep 23 Three Magi)',
  }),

  // 9. CELESTIAL_EMERALD 3/4 Relief isolating ONLY Taurus / Pleiades — Ep 18 / Ep 21 / Ep 25
  c09: makeSpotlightClip({
    id: 'cardstock_sage_taurus_pleiades',
    preset: 'CELESTIAL_EMERALD',
    location: LOCATIONS.maui,
    isolateTargets: 'Taurus',
    lstStart: 55.0,
    lstSpan: 10.0,
    azStart: -16,
    azSpan: 18,
    elStart: 9,
    elArc: 4,
    distStart: 1.38,
    distSpan: -0.08,
    description: 'CELESTIAL_EMERALD 3/4 Relief isolating ONLY Taurus / Pleiades (Ep 18 / 21 / 25)',
  }),

  // 10. CELESTIAL_EMERALD pure stars clean sage cardstock drift
  c10: makeStarsDriftClip({
    id: 'cardstock_sage_stars_drift',
    preset: 'CELESTIAL_EMERALD',
    location: LOCATIONS.beijing,
    lstStart: 285.0,
    lstSpan: 26.0,
    azStart: -22,
    azSpan: 44,
    elStart: 10,
    elArc: 5,
    distStart: 1.16,
    distSpan: -0.14,
    description: 'CELESTIAL_EMERALD pure stars clean sage cardstock drift (labels/grid/greatCircles OFF)',
  }),

  // 11. CELESTIAL_SKY intact 360° Zenith, pure stars + live brass compass — Ep 25 / Ep 35
  c11: makeZenithClip({
    id: 'cardstock_sky_zenith_lunar',
    preset: 'CELESTIAL_SKY',
    location: LOCATIONS.maui,
    lstStart: 264.0,
    lstSpan: 16.0,
    demoKind: 'compass',
    demoOpts: { aspectName: 'Lunar Tide', angleDeg: 64, lonADeg: 232.0, lonBDeg: 296.0, tone: 'gold', dimBackground: false },
    description: 'CELESTIAL_SKY intact 360° Zenith, pure stars + live brass compass (Ep 25 / Ep 35)',
  }),

  // 12. CELESTIAL_SKY 3/4 Relief isolating ONLY Orion — Ep 16 Giza / Ep 30 Arabic
  c12: makeSpotlightClip({
    id: 'cardstock_sky_orion_spotlight',
    preset: 'CELESTIAL_SKY',
    location: LOCATIONS.giza,
    isolateTargets: 'Orion',
    lstStart: 79.0,
    lstSpan: 7.0,
    azStart: -14,
    azSpan: 18,
    elStart: 10,
    elArc: 4,
    distStart: 1.34,
    distSpan: -0.09,
    description: 'CELESTIAL_SKY 3/4 Relief isolating ONLY Orion over Giza (Ep 16 / Ep 30)',
  }),

  // 13. CELESTIAL_SKY 3/4 Relief Cusco -13.53° S June night pure stars — Ep 29 Inca
  c13: makeStarsDriftClip({
    id: 'cardstock_sky_southern_milkyway',
    preset: 'CELESTIAL_SKY',
    location: LOCATIONS.cusco,
    lstStart: 212.0,
    lstSpan: 32.0,
    anchorMin: -180 * 1440,
    azStart: -18,
    azSpan: 36,
    elStart: 10,
    elArc: 5,
    distStart: 1.06,
    distSpan: -0.08,
    description: 'CELESTIAL_SKY 3/4 Relief Cusco -13.53° S June night Southern Milky Way pure stars (Ep 29 Inca)',
  }),

  // 14. CELESTIAL_SKY pure stars clean slate-blue cardstock drift
  c14: makeStarsDriftClip({
    id: 'cardstock_sky_stars_drift',
    preset: 'CELESTIAL_SKY',
    location: LOCATIONS.giza,
    lstStart: 38.0,
    lstSpan: 26.0,
    azStart: -18,
    azSpan: 36,
    elStart: 10,
    elArc: 5,
    distStart: 1.02,
    distSpan: -0.08,
    description: 'CELESTIAL_SKY pure stars clean slate-blue cardstock drift (labels/grid/greatCircles OFF)',
  }),

  // 15. ASA_SMITH_1850 3/4 Relief isolating ONLY Orion — Archival 3D standard
  c15: makeSpotlightClip({
    id: 'cardstock_archival_3d_orion',
    preset: 'ASA_SMITH_1850',
    location: LOCATIONS.maui,
    isolateTargets: 'Orion',
    lstStart: 79.0,
    lstSpan: 7.0,
    azStart: -14,
    azSpan: 18,
    elStart: 10,
    elArc: 4,
    distStart: 1.34,
    distSpan: -0.09,
    description: 'ASA_SMITH_1850 3/4 Relief isolating ONLY Orion (Archival 3D standard)',
  }),

  // 16. ASA_SMITH_1850 3/4 Relief isolating Leo — Ep 27 Vedic
  c16: makeSpotlightClip({
    id: 'cardstock_archival_3d_leo_cancer',
    preset: 'ASA_SMITH_1850',
    location: LOCATIONS.varanasi,
    isolateTargets: 'Leo',
    lstStart: 156.0,
    lstSpan: 9.0,
    azStart: -12,
    azSpan: 16,
    elStart: 10,
    elArc: 4,
    distStart: 1.46,
    distSpan: -0.08,
    description: 'ASA_SMITH_1850 3/4 Relief isolating ONLY Leo over Varanasi (Ep 27 Vedic)',
  }),

  // 17. DUNE_TAROT intact 360° Zenith, pure stars + live 12-house sweep — Ep 33 / Ep 10 / Ep 09
  c17: makeZenithClip({
    id: 'cardstock_dune_tarot_zenith',
    preset: 'DUNE_TAROT',
    location: LOCATIONS.babylon,
    lstStart: 278.0,
    lstSpan: 30.0,
    demoKind: 'houses',
    demoOpts: { dimBackground: true },
    description: 'DUNE_TAROT intact 360° Zenith, pure stars + live 12-house sweep (Ep 33 / 10 / 09)',
  }),

  // 18. Seamless 3-theme CARDSTOCK-ONLY morph: ASA_SMITH_1850 -> ROSE_AMETHYST -> GILDED_OBSIDIAN (Orion spotlight, 6.00s)
  c18: make3ColorwayMorphClip({
    id: 'cardstock_3colorway_orion_morph',
    presets: ['ASA_SMITH_1850', 'ROSE_AMETHYST', 'GILDED_OBSIDIAN'],
    mode: 'spotlight',
    isolateTargets: 'Orion',
    location: LOCATIONS.maui,
    lstStart: 79.0,
    lstSpan: 7.0,
    azStart: -15,
    azSpan: 20,
    elStart: 10,
    elArc: 4,
    distStart: 1.34,
    distSpan: -0.10,
    description: 'CARDSTOCK-ONLY 3-theme morph ASA_SMITH_1850 -> ROSE_AMETHYST -> GILDED_OBSIDIAN isolating Orion (6.00s / Ep 31)',
  }),

  // 19. Seamless 3-theme CARDSTOCK-ONLY morph: ASA_SMITH_1850 -> CELESTIAL_EMERALD -> GILDED_OBSIDIAN (pure stars, 6.00s)
  c19: make3ColorwayMorphClip({
    id: 'cardstock_3colorway_stars_morph',
    presets: ['ASA_SMITH_1850', 'CELESTIAL_EMERALD', 'GILDED_OBSIDIAN'],
    mode: 'stars',
    location: LOCATIONS.maui,
    lstStart: 62.0,
    lstSpan: 24.0,
    azStart: -22,
    azSpan: 44,
    elStart: 10,
    elArc: 5,
    distStart: 1.16,
    distSpan: -0.14,
    description: 'CARDSTOCK-ONLY 3-theme morph ASA_SMITH_1850 -> CELESTIAL_EMERALD -> GILDED_OBSIDIAN pure stars (6.00s / Ep 26)',
  }),

  // 20. ARCHIVAL_SUN warm sunlit sepia intact 360° Zenith, pure stars + brass compass — Ep 22 / 37 / 38
  c20: makeZenithClip({
    id: 'cardstock_sun_zenith_solar',
    preset: 'ARCHIVAL_SUN',
    location: LOCATIONS.athens,
    lstStart: 270.0,
    lstSpan: 14.0,
    demoKind: 'compass',
    demoOpts: { aspectName: 'Solstice', angleDeg: 62, lonADeg: 238.0, lonBDeg: 300.0, tone: 'tension', dimBackground: false },
    description: 'ARCHIVAL_SUN warm sunlit sepia intact 360° Zenith, pure stars + brass compass (Ep 22 / 37 / 38)',
  }),
};

function assertNonBlackFrame(imgPath, label) {
  const bytes = fs.statSync(imgPath).size;
  if (bytes < 20000) {
    throw new Error(`BLANK/BLACK FRAME DETECTED for ${label}: ${imgPath} is only ${bytes} bytes!`);
  }
}

function makeContactSheet(framePaths, outPng) {
  const args = ['-y'];
  for (const fp of framePaths) args.push('-i', fp);
  args.push(
    '-filter_complex',
    '[0:v]scale=270:480[a];[1:v]scale=270:480[b];[2:v]scale=270:480[c];[3:v]scale=270:480[d];[a][b][c][d]hstack=inputs=4[out]',
    '-map', '[out]',
    outPng
  );
  const res = spawnSync(FFMPEG, args, { stdio: 'pipe' });
  if (res.status !== 0) {
    throw new Error(`ffmpeg contact sheet failed: ${res.stderr.toString()}`);
  }
}

function encodeMp4(framesDir, outMp4, ext = 'jpg') {
  const args = [
    '-y',
    '-framerate', String(FPS),
    '-i', path.join(framesDir, `frame_%04d.${ext}`),
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '18',
    '-preset', 'medium',
    '-movflags', '+faststart',
    outMp4,
  ];
  const res = spawnSync(FFMPEG, args, { stdio: 'pipe' });
  if (res.status !== 0) {
    throw new Error(`ffmpeg mp4 encode failed: ${res.stderr.toString()}`);
  }
}

function probeMp4(mp4Path) {
  const res = spawnSync(FFPROBE, [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,r_frame_rate,avg_frame_rate,codec_name,pix_fmt,nb_frames',
    '-show_entries', 'format=duration,size',
    '-of', 'json',
    mp4Path,
  ], { stdio: 'pipe' });
  if (res.status !== 0) {
    throw new Error(`ffprobe failed: ${res.stderr.toString()}`);
  }
  return JSON.parse(res.stdout.toString());
}

async function captureClip(key, spec, previewOnly, port) {
  const totalFrames = spec.frames;
  const t0 = Date.now();
  console.log(`\n[cardstock-v2:${key}] === ${spec.id} (${previewOnly ? 'PREVIEW 4f' : `${totalFrames}f @ ${FPS}fps = ${(totalFrames / FPS).toFixed(2)}s`}) ===`);

  const launchOpts = {
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=metal',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
    ],
  };
  if (CHROMIUM_EXEC) launchOpts.executablePath = CHROMIUM_EXEC;

  const browser = await chromium.launch(launchOpts);

  try {
    const context = await browser.newContext({
      viewport: { width: 540, height: 960 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    let contextLost = false;
    page.on('pageerror', (err) => console.error(`  [pageerror] ${err.message}`));

    const targetUrl = typeof spec.url === 'function' ? spec.url(port) : spec.url;
    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.__heavens && window.__heavens.engine), { timeout: 25000 });
    await page.evaluate(() => {
      const veil = document.getElementById('loading-veil');
      if (veil) veil.style.display = 'none';
      const cv = document.getElementById('heavens-canvas');
      if (cv) {
        cv.addEventListener('webglcontextlost', () => {
          window.__webglContextLost = true;
        });
      }
    });
    await spec.setup(page);
    await page.waitForTimeout(150);

    const sampleIndices = (spec.sampleFractions || [0, 0.33, 0.66, 0.99]).map((f) =>
      Math.max(0, Math.min(totalFrames - 1, Math.round(f * (totalFrames - 1))))
    );

    if (previewOnly) {
      const sampleSet = new Set(sampleIndices);
      const tmpDir = path.join(QA_DIR, `_prev_${spec.id}`);
      fs.rmSync(tmpDir, { recursive: true, force: true });
      fs.mkdirSync(tmpDir, { recursive: true });
      const samplePaths = [];
      for (let idx = 0; idx < totalFrames; idx++) {
        await spec.step(page, idx, totalFrames);
        if (sampleSet.has(idx)) {
          const fp = path.join(tmpDir, `f_${String(idx).padStart(4, '0')}.png`);
          await page.screenshot({ path: fp, type: 'png' });
          assertNonBlackFrame(fp, `${spec.id} prev f=${idx}`);
          samplePaths.push(fp);
          const info = await page.evaluate(() => {
            const h = window.__heavens;
            const m = h.getMetrics();
            const d = h.getSkyDemoState();
            return {
              preset: m.preset,
              cam: m.cameraMode,
              veil: h.getSkyVeilMode(),
              focus: m.activeFocusIds,
              demo: d?.engineDemo?.mode || null,
              lst: Number(h.getSkyState().timeState.lstDeg.toFixed(1)),
              lost: Boolean(window.__webglContextLost),
            };
          });
          if (info.lost) contextLost = true;
          console.log(`  [prev f=${idx}] preset=${info.preset} cam=${info.cam} veil=${info.veil} focus=[${info.focus}] demo=${info.demo} lst=${info.lst}°`);
        }
      }
      if (contextLost) throw new Error(`WebGL context lost during ${spec.id}`);
      const sheetPath = path.join(QA_DIR, `sheet_${spec.id}.png`);
      makeContactSheet(samplePaths, sheetPath);
      fs.rmSync(tmpDir, { recursive: true, force: true });
      console.log(`  [preview] Saved ${sheetPath} in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
      await page.evaluate(() => window.__heavens?.engine?.dispose?.());
      await context.close();
      return null;
    } else {
      const framesDir = path.join(OUT_DIR, `_frames_${spec.id}`);
      fs.rmSync(framesDir, { recursive: true, force: true });
      fs.mkdirSync(framesDir, { recursive: true });

      for (let i = 0; i < totalFrames; i++) {
        await spec.step(page, i, totalFrames);
        const fp = path.join(framesDir, `frame_${String(i).padStart(4, '0')}.jpg`);
        await page.screenshot({ path: fp, type: 'jpeg', quality: 98 });
        assertNonBlackFrame(fp, `${spec.id} frame ${i}`);
        if (i % 44 === 0 || i === totalFrames - 1) {
          process.stdout.write(`  frame ${i + 1}/${totalFrames} (${((Date.now() - t0) / 1000).toFixed(1)}s)\n`);
        }
      }

      const outMp4 = path.join(OUT_DIR, `${spec.id}.mp4`);
      encodeMp4(framesDir, outMp4, 'jpg');

      const qaStripFrames = sampleIndices.map((idx) =>
        path.join(framesDir, `frame_${String(idx).padStart(4, '0')}.jpg`)
      );
      const sheetPath = path.join(QA_DIR, `sheet_${spec.id}.png`);
      makeContactSheet(qaStripFrames, sheetPath);

      fs.rmSync(framesDir, { recursive: true, force: true });

      const probe = probeMp4(outMp4);
      const st = probe.streams[0];
      const dur = Number(probe.format.duration);

      const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
      console.log(
        `  [DONE] ${outMp4} | ${st.width}x${st.height} @ ${st.r_frame_rate} | ${dur.toFixed(2)}s | ${(Number(probe.format.size) / 1048576).toFixed(2)}MB (${elapsed}s)`
      );
      await page.evaluate(() => window.__heavens?.engine?.dispose?.());
      await context.close();
      return {
        key,
        id: spec.id,
        file: `${spec.id}.mp4`,
        mp4: outMp4,
        sheet: sheetPath,
        preset: spec.preset,
        view: spec.view,
        isolate: spec.isolate || [],
        description: spec.description,
        width: st.width,
        height: st.height,
        fps: st.r_frame_rate,
        codec: st.codec_name,
        pix_fmt: st.pix_fmt,
        frames: Number(st.nb_frames || totalFrames),
        duration: Number(dur.toFixed(2)),
        sizeMB: Number((Number(probe.format.size) / 1048576).toFixed(2)),
      };
    }
  } finally {
    await browser.close();
  }
}

async function run() {
  const args = process.argv.slice(2);
  const previewOnly = args.includes('--preview-only');
  const skipExisting = args.includes('--skip-existing');
  let selectedKeys = Object.keys(CLIPS);
  const clipsIdx = args.indexOf('--clips');
  if (clipsIdx >= 0 && args[clipsIdx + 1]) {
    selectedKeys = args[clipsIdx + 1].split(',').map((s) => s.trim()).filter((k) => CLIPS[k]);
  }

  console.log(`[cardstock-v2] Chromium executable: ${CHROMIUM_EXEC || 'playwright-default'}`);
  const { server, port } = await startStaticServer(ROOT_DIR, PORT);
  console.log(`[cardstock-v2] HTTP server listening on http://127.0.0.1:${port}`);

  const summary = [];
  try {
    for (const key of selectedKeys) {
      const spec = CLIPS[key];
      const existingMp4 = path.join(OUT_DIR, `${spec.id}.mp4`);
      const existingSheet = path.join(QA_DIR, `sheet_${spec.id}.png`);
      if (!previewOnly && skipExisting && fs.existsSync(existingMp4) && fs.statSync(existingMp4).size > 500000) {
        const probe = probeMp4(existingMp4);
        const st = probe.streams[0];
        const dur = Number(probe.format.duration);
        console.log(`\n[cardstock-v2:${key}] [SKIP-EXISTING] ${spec.id}.mp4 | ${st.width}x${st.height} @ ${st.r_frame_rate} | ${dur.toFixed(2)}s | ${(Number(probe.format.size) / 1048576).toFixed(2)}MB`);
        summary.push({
          key,
          id: spec.id,
          file: `${spec.id}.mp4`,
          mp4: existingMp4,
          sheet: existingSheet,
          preset: spec.preset,
          view: spec.view,
          isolate: spec.isolate || [],
          description: spec.description,
          width: st.width,
          height: st.height,
          fps: st.r_frame_rate,
          codec: st.codec_name,
          pix_fmt: st.pix_fmt,
          frames: Number(st.nb_frames || spec.frames),
          duration: Number(dur.toFixed(2)),
          sizeMB: Number((Number(probe.format.size) / 1048576).toFixed(2)),
        });
        continue;
      }
      const res = await captureClip(key, spec, previewOnly, port);
      if (res) summary.push(res);
    }
  } finally {
    server.close();
  }

  if (summary.length) {
    const manifestPath = path.join(OUT_DIR, 'manifest.json');
    let merged = summary;
    if (fs.existsSync(manifestPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const prevClips = Array.isArray(prev) ? prev : (Array.isArray(prev.clips) ? prev.clips : []);
        if (prevClips.length) {
          const byId = new Map(prevClips.map((x) => [x.id, x]));
          for (const item of summary) byId.set(item.id, item);
          const order = Object.values(CLIPS).map((c) => c.id);
          merged = order.filter((id) => byId.has(id)).map((id) => byId.get(id));
        }
      } catch (_) {}
    }
    const payload = {
      version: 'cardstock-v2',
      generatedAt: new Date().toISOString(),
      spec: { width: 1080, height: 1920, fps: FPS, codec: 'h264', pix_fmt: 'yuv420p', crf: 18 },
      zeroAhsokaVerified: merged.every((c) => !String(c.preset).includes('AHSOKA') && !String(c.preset).includes('COSMIC')),
      totalClips: merged.length,
      clips: merged,
    };
    fs.writeFileSync(manifestPath, JSON.stringify(payload, null, 2));
    console.log(`\n[cardstock-v2] Wrote manifest (${merged.length} clips): ${manifestPath}`);
  }
}

run().catch((err) => {
  console.error('[cardstock-v2] FATAL:', err);
  process.exit(1);
});
