#!/usr/bin/env node
/**
 * Pathfindr Celestial Story Studio — Batch 3 Coded Map of the Heavens Captures (Episodes 15–21)
 * =============================================================================================
 * Serves /Users/bradleyarakaki/Desktop/Pathfindr on local HTTP port 8799,
 * drives the production /heavens/ WebGL2 engine (`window.__heavens`) deterministically
 * frame-by-frame via Playwright Chromium (1080x1920 @ 24fps, fresh Chromium per clip +
 * engine.stop() for zero Metal GPU contention & zero flicker), and encodes crisp H.264 MP4s:
 *
 *   1. heavens_b3_ep15_gilded_meridian_compass.mp4  (5.5s / 132f)
 *   2. heavens_b3_ep16_ahsoka_orion_spotlight.mp4   (5.5s / 132f)
 *   3. heavens_b3_ep17_archival_solstice_compass.mp4(5.5s / 132f)
 *   4. heavens_b3_ep18_ahsoka_maui_stars.mp4        (5.5s / 132f)
 *   5. heavens_b3_ep19_gilded_equinox_venus.mp4     (5.5s / 132f)
 *   6. heavens_b3_ep20_archival_scorpius_spotlight.mp4 (5.5s / 132f)
 *   7. heavens_b3_ep21_ahsoka_taurus_spotlight.mp4  (6.0s / 144f)
 *
 * Permanent Visual Rules Enforced:
 *   - NEVER clutter 3D 3/4 Relief shots with all 88 constellations:
 *     uses EITHER pure `stars` mode OR `setGuidedConstellationVeil('spotlight')` + single `h.isolate(...)`.
 *   - 100% intact circular borders on all Zenith shots (`setZoom(1.0)`, `setPan(0, 0)`).
 *   - Showcases all 3 signature colorways (Archival 1850, Gilded Obsidian, Ahsoka Hologram).
 *
 * QA frames (start + late extracted directly from each encoded MP4) & contact sheets in:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/qa_batch3/
 *
 * Usage:
 *   node capture_heavens_batch3.cjs --preview-only
 *   node capture_heavens_batch3.cjs --all
 *   node capture_heavens_batch3.cjs --clips ep15,ep16
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');

const ROOT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr';
const OUT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures';
const QA_DIR = path.join(OUT_DIR, 'qa_batch3');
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
  // Also scan ms-playwright cache dynamically for any newer headless shell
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
  window.__computeOffsetForLst = function(targetLstDeg) {
    const h = window.__heavens;
    h.setOffsetMinutes(0, false);
    const lst0 = h.getSkyState().timeState.lstDeg;
    h.setOffsetMinutes(60, false);
    const lst60 = h.getSkyState().timeState.lstDeg;
    const degPerMin = (((lst60 - lst0) % 360) + 360) % 360 / 60;
    let delta = ((targetLstDeg - lst0) % 360 + 360) % 360;
    if (delta > 180) delta -= 360;
    const estMin = delta / degPerMin;
    // Refine once to sub-0.01 deg precision
    h.setOffsetMinutes(estMin, false);
    const lstEst = h.getSkyState().timeState.lstDeg;
    let err = ((targetLstDeg - lstEst) % 360 + 360) % 360;
    if (err > 180) err -= 360;
    const finalMin = estMin + err / degPerMin;
    return { offsetMin: finalMin, degPerMin };
  };
`;

const CLIPS = {
  // 1. Ep 15 — Giza Sacred Geometry: Gilded Obsidian Zenith (veiled) with live 3D Brass Drafting Compass
  //    hinged right on the true North-South Meridian (LST ~ 270°) + cardinal 90° Square sweep + 360° rim!
  ep15: {
    id: 'heavens_b3_ep15_gilded_meridian_compass',
    frames: 132, // 5.5s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=GILDED_OBSIDIAN&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('GILDED_OBSIDIAN', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        // Clean 'veiled' middle mode so the brass compass, true N-S meridian & 360° rim pop crisply
        h.engine.setSkyVeilMode('veiled', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        // Fixed 1.0x framing -> 100% intact circular borders!
        h.setZoom(1.0);
        h.setPan(0, 0);
        // LST = 264° -> 276° sweeps symmetrically across LST = 270° (North Ecliptic Pole dead-center on True N-S Meridian!)
        const cal = window.__computeOffsetForLst(264.0);
        window.__ep15BaseMin = cal.offsetMin;
        window.__ep15DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep15BaseMin, false);
        h.engine.setSkyDemo({
          mode: 'aspect',
          aspectName: 'Square',
          angleDeg: 90,
          lonADeg: 225.0,
          lonBDeg: 315.0,
          tone: 'flow',
          showRimHighlight: true,
          sweepDurationSec: 3.4,
          animateSweep: true,
          dimBackground: true,
          immediate: true,
          paused: false,
        });
        h.engine.setSkyDemoElapsed(0.28);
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
        const mins = window.__ep15BaseMin + (t * 12.0) / window.__ep15DegPerMin;
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lightAz, lightEl });
    },
  },

  // 2. Ep 16 — Giza Orion Star Shafts: Ahsoka Hologram 3/4 Relief isolating ONLY Orion
  //    gliding gently around Orion's Belt & blazing Sirius!
  ep16: {
    id: 'heavens_b3_ep16_ahsoka_orion_spotlight',
    frames: 132, // 5.5s @ 24fps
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
        // Single-constellation spotlight: ONLY Orion shines while surrounding stars (incl. blazing Sirius) stay luminous!
        h.engine.focus.setDimLevel(0.42);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('spotlight');
        // LST = 86° -> 99° puts Orion's Belt (RA 84°) & blazing Sirius (RA 101°) high & centered!
        const cal = window.__computeOffsetForLst(86.0);
        window.__ep16BaseMin = cal.offsetMin;
        window.__ep16DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep16BaseMin, false);
        h.isolate('Orion', true);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-20, 9, 1.08);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = -20 + e * 38;
      const el = 9 + Math.sin(t * Math.PI) * 5;
      const dist = 1.08 - e * 0.11;
      const lightAz = -18 + e * 36;
      await page.evaluate(({ t, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        const mins = window.__ep16BaseMin + (t * 13.0) / window.__ep16DegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, az, el, dist, lightAz });
    },
  },

  // 3. Ep 17 — Stonehenge Megalith Computer: Archival 1850 Zenith (veiled) with live 3D Brass Drafting Compass
  //    sweeping a grand 120° solstice ecliptic arc + 100% intact circular borders!
  ep17: {
    id: 'heavens_b3_ep17_archival_solstice_compass',
    frames: 132, // 5.5s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=ASA_SMITH_1850&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('ASA_SMITH_1850', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        h.engine.setSkyVeilMode('veiled', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        // Fixed 1.0x framing -> 100% intact circular borders!
        h.setZoom(1.0);
        h.setPan(0, 0);
        // LST = 270° -> 280° keeps North Ecliptic Pole high AND both endpoints (222° & 330° -> 108° solstice ecliptic arc centered near 270° Solstice) 100% visible above horizon for the entire clip!
        const cal = window.__computeOffsetForLst(270.0);
        window.__ep17BaseMin = cal.offsetMin;
        window.__ep17DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep17BaseMin, false);
        h.engine.setSkyDemo({
          mode: 'aspect',
          aspectName: 'Trine',
          angleDeg: 112,
          lonADeg: 222.0,
          lonBDeg: 334.0,
          tone: 'gold',
          showRimHighlight: true,
          sweepDurationSec: 3.4,
          animateSweep: true,
          dimBackground: true,
          immediate: true,
          paused: false,
        });
        h.engine.setSkyDemoElapsed(0.28);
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
        const mins = window.__ep17BaseMin + (t * 10.0) / window.__ep17DegPerMin;
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, lightAz, lightEl });
    },
  },

  // 4. Ep 18 — Hawaiʻi Star Temples: Ahsoka Hologram 3/4 Relief in PURE STARS mode over Maui (20.8°N)
  //    centered on rising Makaliʻi (Pleiades) & sculptural Milky Way vault (ZERO constellation clutter!)
  ep18: {
    id: 'heavens_b3_ep18_ahsoka_maui_stars',
    frames: 132, // 5.5s @ 24fps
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
        h.clearIsolation();
        h.engine.clearSkyDemo();
        // Pure Stars mode (constellations OFF) -> luminous Ahsoka sculptural vault over Maui 20.8°N!
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        // LST = 50° -> 78° puts Makaliʻi / Pleiades (RA 56.8°, Dec +24.1°) right near zenith over Maui (20.8°N)!
        const cal = window.__computeOffsetForLst(50.0);
        window.__ep18BaseMin = cal.offsetMin;
        window.__ep18DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep18BaseMin, false);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-24, 8, 1.12);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = -24 + e * 46;
      const el = 8 + Math.sin(t * Math.PI) * 5;
      const dist = 1.12 - e * 0.13;
      const lightAz = -20 + e * 40;
      await page.evaluate(({ t, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        const mins = window.__ep18BaseMin + (t * 28.0) / window.__ep18DegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, az, el, dist, lightAz });
    },
  },

  // 5. Ep 19 — Chichén Itzá Equinox Serpent: Gilded Obsidian Zenith (veiled) showing live
  //    Equinox Ecliptic/Equator crossing (180°) & bright Venus trajectory sweep along the Ecliptic, 100% intact borders!
  ep19: {
    id: 'heavens_b3_ep19_gilded_equinox_venus',
    frames: 132, // 5.5s @ 24fps
    url: (port) => `http://127.0.0.1:${port}/heavens/?clean=1&skipIntro=1&frame=stage&preset=GILDED_OBSIDIAN&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS_JS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('GILDED_OBSIDIAN', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        h.engine.setSkyVeilMode('veiled', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        // Fixed 1.0x framing -> 100% intact circular borders!
        h.setZoom(1.0);
        h.setPan(0, 0);
        // LST = 194° -> 210° frames BOTH the Autumnal Equinox Ecliptic/Equator crossing (180°) AND blazing live Venus (~219.4°)!
        const cal = window.__computeOffsetForLst(194.0);
        window.__ep19BaseMin = cal.offsetMin;
        window.__ep19DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep19BaseMin, false);
        const venus = (h.getSkyState().planets || []).find((p) => p.name === 'Venus');
        window.__ep19VenusLon = Number.isFinite(venus?.eclLonDeg) ? venus.eclLonDeg : 219.4;
        h.engine.setSkyDemo({
          mode: 'natal_transits',
          revealStage: 3,
          spotlight: true,
          natalIgnitePulse: true,
          animateBeams: true,
          showRimHighlight: true,
          dimBackground: true,
          natalAnchors: [{ lonDeg: 180.0 }],
          transitPoints: [{
            lonDeg: 186.0,
            spotlight: true,
            scale: 1.28,
            motionArcDeg: -14.0,
            forwardArcDeg: 22.0,
          }],
          beams: [{
            fromLonDeg: 180.0,
            toLonDeg: window.__ep19VenusLon,
            tone: 'gold',
            angleDeg: Math.abs(window.__ep19VenusLon - 180.0),
          }],
          immediate: true,
          paused: false,
        });
        h.engine.setSkyDemoElapsed(0.20);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const lightAz = -18 + e * 36;
      const lightEl = 1 + Math.sin(t * Math.PI) * 5;
      await page.evaluate(({ t, e, lightAz, lightEl }) => {
        const h = window.__heavens;
        const mins = window.__ep19BaseMin + (t * 16.0) / window.__ep19DegPerMin;
        const vLon = window.__ep19VenusLon;
        const curLon = 182.0 + e * (vLon - 182.0);
        const wakeDeg = -(6.0 + e * 28.0);
        const fwdDeg = Math.max(10.0, 26.0 - e * 12.0);
        h.engine.setSkyDemo({
          mode: 'natal_transits',
          keepElapsed: true,
          revealStage: 3,
          spotlight: true,
          natalIgnitePulse: true,
          animateBeams: true,
          showRimHighlight: true,
          dimBackground: true,
          natalAnchors: [{ lonDeg: 180.0 }],
          transitPoints: [{
            lonDeg: curLon,
            spotlight: true,
            scale: 1.38,
            motionArcDeg: wakeDeg,
            forwardArcDeg: fwdDeg,
          }],
          beams: [{
            fromLonDeg: 180.0,
            toLonDeg: curLon,
            tone: 'gold',
            angleDeg: Math.abs(curLon - 180.0),
          }],
          paused: false,
        });
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, e, lightAz, lightEl });
    },
  },

  // 6. Ep 20 — Göbekli Tepe Pillar 43: Archival 1850 3/4 Relief isolating ONLY Scorpius
  //    over pure sculpted starfield!
  ep20: {
    id: 'heavens_b3_ep20_archival_scorpius_spotlight',
    frames: 132, // 5.5s @ 24fps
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
        // Single-constellation spotlight: ONLY Scorpius shines over sculpted Archival 1850 starfield!
        h.engine.focus.setDimLevel(0.42);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('spotlight');
        // LST = 245° -> 254° places Scorpius at full upper culmination with generous framing so SCORPIUS label never clips!
        const cal = window.__computeOffsetForLst(245.0);
        window.__ep20BaseMin = cal.offsetMin;
        window.__ep20DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep20BaseMin, false);
        h.isolate('Scorpius', true);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-14, 9, 1.22);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = -14 + e * 24;
      const el = 9 + Math.sin(t * Math.PI) * 4;
      const dist = 1.22 - e * 0.08;
      const lightAz = -18 + e * 36;
      await page.evaluate(({ t, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        const mins = window.__ep20BaseMin + (t * 9.0) / window.__ep20DegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, az, el, dist, lightAz });
    },
  },

  // 7. Ep 21 — The Seven Sisters Finale: Smooth Archival 1850 -> Ahsoka Hologram 3/4 Relief
  //    isolating ONLY Taurus (spotlighting the Pleiades / Seven Sisters region cleanly!)
  ep21: {
    id: 'heavens_b3_ep21_ahsoka_taurus_spotlight',
    frames: 144, // 6.0s @ 24fps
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
        // Single-constellation spotlight: ONLY Taurus (housing Pleiades / Seven Sisters) shines cleanly!
        h.engine.focus.setDimLevel(0.42);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('spotlight');
        // LST = 55° -> 65° puts Taurus & Pleiades high & centered with generous breathing room so TAURUS label never clips!
        const cal = window.__computeOffsetForLst(55.0);
        window.__ep21BaseMin = cal.offsetMin;
        window.__ep21DegPerMin = cal.degPerMin;
        h.setOffsetMinutes(window.__ep21BaseMin, false);
        h.isolate('Taurus', true);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-16, 9, 1.24);
        h.engine.renderOnce(1 / 24);
        window.__ep21Morphed = false;
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = -16 + e * 24;
      const el = 9 + Math.sin(t * Math.PI) * 4;
      const dist = 1.24 - e * 0.08;
      const lightAz = -20 + e * 40;
      const shouldMorph = t >= 0.36;
      await page.evaluate(({ t, az, el, dist, lightAz, shouldMorph }) => {
        const h = window.__heavens;
        if (shouldMorph && !window.__ep21Morphed) {
          window.__ep21Morphed = true;
          h.setPreset('AHSOKA_HOLO', false);
        }
        const mins = window.__ep21BaseMin + (t * 10.0) / window.__ep21DegPerMin;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { t, az, el, dist, lightAz, shouldMorph });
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
  const latePng = path.join(QA_DIR, `${id}_late.png`);
  const tStart = '0.25';
  const tLate = Math.max(1.0, durationSec - 0.35).toFixed(2);

  for (const [ts, outPng] of [[tStart, startPng], [tLate, latePng]]) {
    const res = spawnSync(FFMPEG, [
      '-y', '-ss', ts, '-i', mp4Path, '-frames:v', '1', '-q:v', '2', outPng,
    ], { stdio: 'pipe' });
    if (res.status !== 0) {
      throw new Error(`ffmpeg QA frame extract failed (${outPng}): ${res.stderr.toString()}`);
    }
    assertNonBlackPng(outPng, `${id}@${ts}s`);
  }
  return { startPng, latePng };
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
  console.log(`\n[b3] === ${spec.id} (${previewOnly ? 'PREVIEW 4f' : `${totalFrames}f @ ${FPS}fps = ${(totalFrames / FPS).toFixed(2)}s`}) ===`);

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
        Math.floor(totalFrames * 0.36),
        Math.floor(totalFrames * 0.68),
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
        path.join(framesDir, `frame_${String(Math.floor(totalFrames * 0.36)).padStart(4, '0')}.png`),
        path.join(framesDir, `frame_${String(Math.floor(totalFrames * 0.68)).padStart(4, '0')}.png`),
        path.join(framesDir, `frame_${String(totalFrames - 1).padStart(4, '0')}.png`),
      ];
      const sheetPath = path.join(QA_DIR, `${spec.id}_contact_sheet.png`);
      makeContactSheet(qaStripFrames, sheetPath);

      fs.rmSync(framesDir, { recursive: true, force: true });

      const probe = probeMp4(outMp4);
      const st = probe.streams[0];
      const dur = Number(probe.format.duration);
      const { startPng, latePng } = extractMp4QaFrames(outMp4, spec.id, dur);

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

  console.log(`[b3] Chromium executable: ${CHROMIUM_EXEC || 'playwright-default'}`);
  const { server, port } = await startStaticServer(ROOT_DIR, PORT);
  console.log(`[b3] HTTP server listening on http://127.0.0.1:${port}`);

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
    const manifestPath = path.join(QA_DIR, 'batch3_manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(summary, null, 2));
    console.log(`\n[b3] Wrote manifest: ${manifestPath}`);
  }
}

run().catch((err) => {
  console.error('[b3] FATAL:', err);
  process.exit(1);
});
