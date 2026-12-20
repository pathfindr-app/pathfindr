#!/usr/bin/env node
/**
 * Pathfindr Celestial Story Studio — Batch 5 Coded Map of the Heavens Captures (Episodes 27–31)
 * =============================================================================================
 * Serves /Users/bradleyarakaki/Desktop/Pathfindr on an ephemeral local HTTP port,
 * drives the production /heavens/ WebGL2 engine (`window.__heavens`) deterministically
 * frame-by-frame via Playwright Chromium (1080x1920 @ 24fps, fresh Chromium per clip +
 * engine.stop() for zero Metal GPU contention & zero flicker), and encodes crisp H.264 MP4s:
 *
 *   1. heavens_b5_ep27_gilded_sidereal_24deg.mp4      (5.50s / 132f)
 *   2. heavens_b5_ep28_archival_28_mansions_zenith.mp4 (5.50s / 132f)
 *   3. heavens_b5_ep29_ahsoka_southern_milkyway.mp4   (5.50s / 132f)
 *   4. heavens_b5_ep30_ahsoka_orion_arabic_stars.mp4  (5.50s / 132f)
 *   5. heavens_b5_ep31_3colorway_orion_world.mp4      (6.00s / 144f)
 *
 * Permanent Visual Rules Enforced:
 *   - Pure `stars`-only mode on ALL Zenith shots (`setSkyVeilMode('stars', { immediate: true })`)
 *     so ZERO 88-constellation text collisions ever occur.
 *   - 100% intact 360° circular borders on all Zenith shots (`setZoom(1.0)`, `setPan(0, 0)`).
 *   - Single-constellation spotlight (`setGuidedConstellationVeil('spotlight')` + `h.isolate(...)`)
 *     ONLY on 3D 3/4 Relief shots, with full label + figure framed inside x = 12%..88%.
 *   - Zero UI chrome, zero flicker, zero black frames.
 *
 * QA frames (start + mid + late extracted directly from each encoded MP4) & contact sheets in:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/qa_batch5/
 *
 * Usage:
 *   node capture_heavens_batch5.cjs --preview-only
 *   node capture_heavens_batch5.cjs --all
 *   node capture_heavens_batch5.cjs --clips ep27,ep28
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');

const ROOT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr';
const OUT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures';
const QA_DIR = path.join(OUT_DIR, 'qa_batch5');
const FFMPEG = '/opt/homebrew/bin/ffmpeg';
const FFPROBE = '/opt/homebrew/bin/ffprobe';
const PORT = 0; // Ephemeral free port -> zero collision with parallel workers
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

// Hide all UI chrome cleanly so the WebGL canvas is 100% pure & unobstructed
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

// Helper injected into page to compute exact offsetMinutes for any target LST (100% deterministic regardless of wall-clock time!)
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
    // Refine once to sub-0.01 deg precision
    h.setOffsetMinutes(estMin, false);
    const lstEst = h.getSkyState().timeState.lstDeg;
    let err = ((targetLstDeg - lstEst) % 360 + 360) % 360;
    if (err > 180) err -= 360;
    const finalMin = estMin + err / degPerMin;
    return { offsetMin: finalMin, degPerMin };
  };

  // Compute exact eastern rising Ascendant ecliptic longitude for given LST & latitude
  window.__computeAscLonDeg = function(lstDeg, latDeg) {
    const eps = 23.4392911 * Math.PI / 180;
    const phi = latDeg * Math.PI / 180;
    const th = lstDeg * Math.PI / 180;
    const y = -Math.cos(th);
    const x = Math.sin(th) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps);
    return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  };
`;

const CLIPS = {
  // 1. Ep 27 — Vedic Jyotish vs. Western Tropical: Gilded Obsidian pure stars-only intact 360° Zenith
  //    with live 3D Brass Drafting Compass sweeping a crisp 30° golden arc representing the 24° Sidereal Ayanamsa offset!
  ep27: {
    id: 'heavens_b5_ep27_gilded_sidereal_24deg',
    frames: 132, // 5.50s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=GILDED_OBSIDIAN&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        // Set real astronomical observer to Varanasi, India (25.32° N, 82.97° E — classical Jyotish observatory latitude)
        h.applyLocalLocation({
          id: 'varanasi',
          label: 'Varanasi, India',
          locationName: 'VARANASI',
          titleLocation: 'VARANASI',
          latDeg: 25.3176,
          lonDeg: 82.9739,
          tzOffsetStr: '+05:30',
          tzLabel: 'IST',
        });
        h.setPreset('GILDED_OBSIDIAN', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        // Pure 'stars' mode: crisp stars + meridian + ecliptic + intact 360° outer rim, ZERO colliding constellation labels!
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        // Fixed 1.0x framing -> 100% intact 360° circular borders!
        h.setZoom(1.0);
        h.setPan(0, 0);
        // LST = 266° -> 276° places North Ecliptic Pole cleanly centered near meridian & sweeps smoothly across the ecliptic arc
        const cal = window.__computeOffsetForLst(266.0);
        window.__ep27BaseMin = cal.offsetMin;
        window.__ep27DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep27BaseMin, false);
        // Live 3D Brass Drafting Compass sweeping a crisp 32° golden Ayanamsa offset arc (inside 24°–36° range)
        h.engine.setSkyDemo({
          mode: 'aspect',
          aspectName: 'Ayanamsa',
          angleDeg: 32,
          lonADeg: 254.0,
          lonBDeg: 286.0,
          tone: 'gold',
          showRimHighlight: true,
          sweepDurationSec: 3.6,
          animateSweep: true,
          dimBackground: true,
          immediate: true,
          paused: false,
        });
        h.engine.setSkyDemoElapsed(0.25);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const lightAz = -20 + e * 40;
      const lightEl = 1 + Math.sin(t * Math.PI) * 5;
      await page.evaluate(({ t, lightAz, lightEl }) => {
        const h = window.__heavens;
        const mins = window.__ep27BaseMin + (t * 10.0) / window.__ep27DegPerMin;
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lightAz, lightEl });
    },
  },

  // 2. Ep 28 — Chinese 28 Lunar Mansions & 4 Guardians: Archival 1850 pure stars-only intact 360° Zenith
  //    set to Beijing (39.90° N) with live 12-House / Polar Division Sweep rotating serenely around the sky!
  ep28: {
    id: 'heavens_b5_ep28_archival_28_mansions_zenith',
    frames: 132, // 5.50s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=ASA_SMITH_1850&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        // Set real astronomical observer to Beijing, China (39.9042° N, 116.4074° E)
        h.applyLocalLocation({
          id: 'beijing',
          label: 'Beijing, China',
          locationName: 'BEIJING',
          titleLocation: 'BEIJING',
          latDeg: 39.9042,
          lonDeg: 116.4074,
          tzOffsetStr: '+08:00',
          tzLabel: 'CST',
        });
        h.setPreset('ASA_SMITH_1850', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        // Pure 'stars' mode -> crisp Archival 1850 copperplate stars + polar & ecliptic divisions, ZERO colliding constellation names!
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        // Fixed 1.0x framing -> 100% intact 360° circular rim!
        h.setZoom(1.0);
        h.setPan(0, 0);
        // LST = 288° -> 324° frames the blazing summer Milky Way, Vega/Deneb/Altair, Big Dipper & North Celestial Pole over Beijing (39.90° N)
        const cal = window.__computeOffsetForLst(288.0);
        window.__ep28BaseMin = cal.offsetMin;
        window.__ep28DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep28BaseMin, false);
        const startAsc = window.__computeAscLonDeg(288.0, 39.9042);
        h.engine.setSkyDemo({
          mode: 'houses',
          ascLonDeg: startAsc,
          showRimHighlight: true,
          dimBackground: true,
          immediate: true,
          paused: false,
        });
        h.engine.setSkyDemoElapsed(0.45);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const lightAz = -18 + e * 36;
      const lightEl = -1 + Math.sin(t * Math.PI) * 5;
      await page.evaluate(({ t, lightAz, lightEl }) => {
        const h = window.__heavens;
        const mins = window.__ep28BaseMin + (t * 36.0) / window.__ep28DegPerMin;
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lightAz, lightEl });
    },
  },

  // 3. Ep 29 — Inca Dark Cloud Constellations: Ahsoka Hologram 3/4 Relief in PURE STARS-only mode
  //    set to Cusco, Peru (-13.53° S, -71.97° W) showcasing the blazing Southern Milky Way & Alpha/Beta Centauri / Southern Cross!
  ep29: {
    id: 'heavens_b5_ep29_ahsoka_southern_milkyway',
    frames: 132, // 5.50s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=AHSOKA_HOLO&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        // Set observer explicitly to Cusco, Peru (-13.5319° S, -71.9675° W)
        h.applyLocalLocation({
          id: 'cusco',
          label: 'Cusco, Peru',
          locationName: 'CUSCO, PERU',
          titleLocation: 'CUSCO',
          latDeg: -13.5319,
          lonDeg: -71.9675,
          tzOffsetStr: '-05:00',
          tzLabel: 'PET',
        });
        h.setPreset('AHSOKA_HOLO', true);
        h.clearIsolation();
        h.engine.clearSkyDemo();
        // PURE STARS-only mode (constellations OFF) + hide ecliptic/grid rails & overlapping sky labels
        // -> 100% unobstructed luminous holographic Southern Milky Way & dark cloud rift over Cusco with ZERO text collisions!
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        h.engine.setPlanetsSuppressed?.(true);
        h.engine.layoutRenderer?.setLayerVisibility?.({
          labels: false,
          greatCircles: false,
          grid: false,
        });
        // Shift -180 days (June Southern Winter Solstice / Inti Raymi night!) so Sun/Mercury/Venus sit below Cusco's horizon!
        // LST = 212° -> 244° puts Southern Cross (RA 188°), Alpha/Beta Centauri (RA 211°–220°),
        // and the blazing Scorpius–Sagittarius Southern Milky Way core arching straight overhead over Cusco (-13.53° S)!
        const cal = window.__computeOffsetForLst(212.0, -180 * 1440);
        window.__ep29BaseMin = cal.offsetMin;
        window.__ep29DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep29BaseMin, false);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-22, 10, 1.18);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = -22 + e * 44;
      const el = 10 + Math.sin(t * Math.PI) * 5;
      const dist = 1.18 - e * 0.14;
      const lightAz = -20 + e * 40;
      await page.evaluate(({ t, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        const mins = window.__ep29BaseMin + (t * 32.0) / window.__ep29DegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, az, el, dist, lightAz });
    },
  },

  // 4. Ep 30 — Arabic Star Names: Ahsoka Hologram 3/4 Relief isolating ONLY Orion (spotlight mode),
  //    zero 88-constellation clutter, full unobstructed ORION label & Betelgeuse/Rigel/Belt framed inside x = 12%..88%!
  ep30: {
    id: 'heavens_b5_ep30_ahsoka_orion_arabic_stars',
    frames: 132, // 5.50s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=AHSOKA_HOLO&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('AHSOKA_HOLO', true);
        h.engine.clearSkyDemo();
        // Single-constellation spotlight: ONLY Orion illuminates while surrounding stars stay luminous!
        h.engine.focus.setDimLevel(0.42);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('spotlight');
        // LST = 79° -> 86° with generous distance (1.34 -> 1.25) keeps BOTH the left-hand ORION label
        // AND the entire Orion figure (Betelgeuse, Rigel, Belt, Lion-skin shield) comfortably inside x = 14%..84%!
        const cal = window.__computeOffsetForLst(79.0);
        window.__ep30BaseMin = cal.offsetMin;
        window.__ep30DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep30BaseMin, false);
        h.isolate('Orion', true);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-14, 10, 1.34);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = -14 + e * 18;
      const el = 10 + Math.sin(t * Math.PI) * 4;
      const dist = 1.34 - e * 0.09;
      const lightAz = -18 + e * 36;
      await page.evaluate(({ t, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        const mins = window.__ep30BaseMin + (t * 7.0) / window.__ep30DegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, az, el, dist, lightAz });
    },
  },

  // 5. Ep 31 — Five Civilizations Reading Orion Finale: 3/4 Relief isolating ONLY Orion performing a seamless
  //    real-time GPU 3-colorway shader morph: Archival 1850 (0–2s) -> Gilded Obsidian (2–4s) -> Ahsoka Hologram (4–6s)!
  ep31: {
    id: 'heavens_b5_ep31_3colorway_orion_world',
    frames: 144, // 6.00s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=ASA_SMITH_1850&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('ASA_SMITH_1850', true);
        h.engine.clearSkyDemo();
        // Single-constellation spotlight isolating ONLY Orion across all 3 colorways!
        h.engine.focus.setDimLevel(0.42);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('spotlight');
        // LST = 79° -> 86° with generous distance (1.34 -> 1.24) keeps ORION label + full figure inside x = 14%..84% start-to-finish!
        const cal = window.__computeOffsetForLst(79.0);
        window.__ep31BaseMin = cal.offsetMin;
        window.__ep31DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep31BaseMin, false);
        h.isolate('Orion', true);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-15, 10, 1.34);
        h.engine.renderOnce(1 / 24);
        window.__ep31Stage = 0;
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = -15 + e * 20;
      const el = 10 + Math.sin(t * Math.PI) * 4;
      const dist = 1.34 - e * 0.10;
      const lightAz = -22 + e * 44;
      // Seamless 0.45s GPU shader morphs centered right at 2.0s (t=0.30) and 4.0s (t=0.63):
      //   0.00s–1.80s: Archival 1850
      //   1.80s–2.25s: smooth morph -> Gilded Obsidian (pure 2.25s–3.78s, incl. mid @ 3.00s)
      //   3.78s–4.23s: smooth morph -> Ahsoka Hologram (pure 4.23s–6.00s, incl. late @ 5.65s)
      const stage = t < 0.30 ? 0 : (t < 0.63 ? 1 : 2);
      await page.evaluate(({ t, az, el, dist, lightAz, stage }) => {
        const h = window.__heavens;
        if (stage !== window.__ep31Stage) {
          window.__ep31Stage = stage;
          if (stage === 1) h.setPreset('GILDED_OBSIDIAN', false);
          if (stage === 2) h.setPreset('AHSOKA_HOLO', false);
        }
        const mins = window.__ep31BaseMin + (t * 7.0) / window.__ep31DegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, az, el, dist, lightAz, stage });
    },
  },
};

function assertNonBlackPng(pngPath, label) {
  const bytes = fs.statSync(pngPath).size;
  if (bytes < 45000) {
    throw new Error(`BLANK/BLACK FRAME DETECTED for ${label}: ${pngPath} is only ${bytes} bytes!`);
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

function encodeMp4(framesDir, outMp4) {
  const args = [
    '-y',
    '-framerate', String(FPS),
    '-i', path.join(framesDir, 'frame_%04d.png'),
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

function extractMp4QaFrames(mp4Path, id, durationSec) {
  const startPng = path.join(QA_DIR, `${id}_start.png`);
  const midPng   = path.join(QA_DIR, `${id}_mid.png`);
  const latePng  = path.join(QA_DIR, `${id}_late.png`);
  const tStart = '0.25';
  const tMid   = (durationSec * 0.50).toFixed(2);
  const tLate  = Math.max(1.0, durationSec - 0.35).toFixed(2);

  for (const [ts, outPng] of [[tStart, startPng], [tMid, midPng], [tLate, latePng]]) {
    const res = spawnSync(FFMPEG, [
      '-y', '-ss', ts, '-i', mp4Path, '-frames:v', '1', '-q:v', '2', outPng,
    ], { stdio: 'pipe' });
    if (res.status !== 0) {
      throw new Error(`ffmpeg QA frame extract failed (${outPng}): ${res.stderr.toString()}`);
    }
    assertNonBlackPng(outPng, `${id}@${ts}s`);
  }
  return { startPng, midPng, latePng };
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

async function captureClip(spec, previewOnly, port) {
  const totalFrames = spec.frames;
  const t0 = Date.now();
  console.log(`\n[b5] === ${spec.id} (${previewOnly ? 'PREVIEW 4f' : `${totalFrames}f @ ${FPS}fps = ${(totalFrames / FPS).toFixed(2)}s`}) ===`);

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

    if (previewOnly) {
      const sampleSet = new Set([
        0,
        Math.floor(totalFrames * 0.35),
        Math.floor(totalFrames * 0.65),
        totalFrames - 1,
      ]);
      const tmpDir = path.join(QA_DIR, `_prev_${spec.id}`);
      fs.rmSync(tmpDir, { recursive: true, force: true });
      fs.mkdirSync(tmpDir, { recursive: true });
      const samplePaths = [];
      for (let idx = 0; idx < totalFrames; idx++) {
        await spec.step(page, idx, totalFrames);
        if (sampleSet.has(idx)) {
          const fp = path.join(tmpDir, `f_${String(idx).padStart(4, '0')}.png`);
          await page.screenshot({ path: fp, type: 'png' });
          assertNonBlackPng(fp, `${spec.id} prev f=${idx}`);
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
      const sheetPath = path.join(QA_DIR, `${spec.id}_preview_sheet.png`);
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
        const fp = path.join(framesDir, `frame_${String(i).padStart(4, '0')}.png`);
        await page.screenshot({ path: fp, type: 'png' });
        assertNonBlackPng(fp, `${spec.id} frame ${i}`);
        if (i % 36 === 0 || i === totalFrames - 1) {
          process.stdout.write(`  frame ${i + 1}/${totalFrames} (${((Date.now() - t0) / 1000).toFixed(1)}s)\n`);
        }
      }

      const outMp4 = path.join(OUT_DIR, `${spec.id}.mp4`);
      encodeMp4(framesDir, outMp4);

      const qaStripFrames = [
        path.join(framesDir, 'frame_0000.png'),
        path.join(framesDir, `frame_${String(Math.floor(totalFrames * 0.35)).padStart(4, '0')}.png`),
        path.join(framesDir, `frame_${String(Math.floor(totalFrames * 0.65)).padStart(4, '0')}.png`),
        path.join(framesDir, `frame_${String(totalFrames - 1).padStart(4, '0')}.png`),
      ];
      const sheetPath = path.join(QA_DIR, `${spec.id}_contact_sheet.png`);
      makeContactSheet(qaStripFrames, sheetPath);

      fs.rmSync(framesDir, { recursive: true, force: true });

      const probe = probeMp4(outMp4);
      const st = probe.streams[0];
      const dur = Number(probe.format.duration);
      const { startPng, midPng, latePng } = extractMp4QaFrames(outMp4, spec.id, dur);

      const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
      console.log(
        `  [DONE] ${outMp4} | ${st.width}x${st.height} @ ${st.r_frame_rate} | ${dur.toFixed(2)}s | ${(Number(probe.format.size) / 1048576).toFixed(2)}MB (${elapsed}s)`
      );
      await page.evaluate(() => window.__heavens?.engine?.dispose?.());
      await context.close();
      return {
        id: spec.id,
        mp4: outMp4,
        width: st.width,
        height: st.height,
        fps: st.r_frame_rate,
        codec: st.codec_name,
        pix_fmt: st.pix_fmt,
        duration: Number(dur.toFixed(2)),
        sizeMB: Number((Number(probe.format.size) / 1048576).toFixed(2)),
        startPng,
        midPng,
        latePng,
        sheetPath,
      };
    }
  } finally {
    await browser.close();
  }
}

async function run() {
  const args = process.argv.slice(2);
  const previewOnly = args.includes('--preview-only');
  let selectedKeys = Object.keys(CLIPS);
  const clipsIdx = args.indexOf('--clips');
  if (clipsIdx >= 0 && args[clipsIdx + 1]) {
    selectedKeys = args[clipsIdx + 1].split(',').map((s) => s.trim()).filter((k) => CLIPS[k]);
  }

  console.log(`[b5] Chromium executable: ${CHROMIUM_EXEC || 'playwright-default'}`);
  const { server, port } = await startStaticServer(ROOT_DIR, PORT);
  console.log(`[b5] HTTP server listening on http://127.0.0.1:${port}`);

  const summary = [];
  try {
    for (const key of selectedKeys) {
      const res = await captureClip(CLIPS[key], previewOnly, port);
      if (res) summary.push(res);
    }
  } finally {
    server.close();
  }

  if (summary.length) {
    const manifestPath = path.join(QA_DIR, 'batch5_manifest.json');
    let merged = summary;
    if (fs.existsSync(manifestPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (Array.isArray(prev)) {
          const byId = new Map(prev.map((x) => [x.id, x]));
          for (const item of summary) byId.set(item.id, item);
          const order = Object.values(CLIPS).map((c) => c.id);
          merged = order.filter((id) => byId.has(id)).map((id) => byId.get(id));
        }
      } catch (_) {}
    }
    fs.writeFileSync(manifestPath, JSON.stringify(merged, null, 2));
    console.log(`\n[b5] Wrote manifest: ${manifestPath}`);
  }
}

run().catch((err) => {
  console.error('[b5] FATAL:', err);
  process.exit(1);
});
