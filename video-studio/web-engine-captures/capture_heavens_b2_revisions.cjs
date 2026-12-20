#!/usr/bin/env node
/**
 * Pathfindr Celestial Story Studio — Batch 2 Revision Coded Map of the Heavens Captures
 * =====================================================================================
 * Serves /Users/bradleyarakaki/Desktop/Pathfindr on local HTTP port 8797,
 * drives the production /heavens/ WebGL2 engine (`window.__heavens`) deterministically
 * frame-by-frame via Playwright Chromium (1080x1920 @ 24fps, fresh Chromium per clip +
 * engine.stop() for zero Metal GPU contention & zero flicker), and encodes crisp H.264 MP4s:
 *
 *   1. heavens_b2r_ep09_12houses_split.mp4          (4.5s / 108f)
 *   2. heavens_b2r_ep11_archival_stars_clean.mp4    (5.5s / 132f)
 *   3. heavens_b2r_ep12_trajectories_compass.mp4    (6.0s / 144f)
 *   4. heavens_b2r_ep13_archival_34relief_stars.mp4 (5.5s / 132f)
 *   5. heavens_b2r_ep14_34relief_orion_focus.mp4    (6.0s / 144f)
 *
 * QA frames (start + late extracted directly from each encoded MP4) & contact sheets in:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/qa_b2_revisions/
 *
 * Usage:
 *   node capture_heavens_b2_revisions.cjs --preview-only
 *   node capture_heavens_b2_revisions.cjs --all
 *   node capture_heavens_b2_revisions.cjs --clips ep09,ep11
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');

const ROOT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr';
const OUT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures';
const QA_DIR = path.join(OUT_DIR, 'qa_b2_revisions');
const FFMPEG = '/opt/homebrew/bin/ffmpeg';
const FFPROBE = '/opt/homebrew/bin/ffprobe';
const PORT = 8797;
const FPS = 24;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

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
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

function easeInOutSine(t) {
  t = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

// Hide all chrome cleanly (including mobile glyph dock, tarot intro, sheets) so the WebGL canvas is 100% pure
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

// Refined EB Garamond floating Astronomy / Astrology pill for Ep 12 (matches Batch 2 visual identity)
const EP12_PILL_CSS = `
  ${PURE_STAGE_CSS}
  #b2r-discipline-pill {
    position: fixed;
    top: 66px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 90;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    padding: 9px 26px;
    border-radius: 999px;
    background: rgba(20, 19, 22, 0.84);
    backdrop-filter: blur(10px);
    border: 1px solid rgba(240, 190, 82, 0.58);
    font-family: "EB Garamond", Georgia, serif;
    font-size: 15px;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: rgba(236, 224, 196, 0.52);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.45);
  }
  #b2r-discipline-pill .pill-tab {
    padding-bottom: 2px;
    border-bottom: 1.5px solid transparent;
    transition: color 220ms ease, border-color 220ms ease;
  }
  #b2r-discipline-pill .pill-tab.is-active {
    color: #f4c860;
    border-bottom-color: #f4c860;
  }
  #b2r-discipline-pill .pill-sep {
    opacity: 0.42;
    font-size: 13px;
  }
`;

const CLIPS = {
  // 1. Ep 09 — Babylon: Gilded Obsidian Zenith showing the circular sky cleanly divided into 12 Houses (30° divisions)
  ep09: {
    id: 'heavens_b2r_ep09_12houses_split',
    frames: 108, // 4.5s @ 24fps
    url: `http://127.0.0.1:${PORT}/heavens/?clean=1&skipIntro=1&frame=stage&preset=GILDED_OBSIDIAN&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('GILDED_OBSIDIAN', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        // Clean minimal middle display option ('veiled') so the 12 house divisions pop unmistakably over crisp stars
        h.engine.setSkyVeilMode('veiled', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        h.setZoom(1.0);
        h.setPan(0, 0);
        h.setOffsetMinutes(40, false);
        h.engine.setSkyDemo({
          mode: 'houses',
          ascLonDeg: 35.0,
          showRimHighlight: true,
          dimBackground: true,
          immediate: true,
          paused: false,
        });
        h.engine.setSkyDemoElapsed(0.55);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const mins = 40 + t * 55;
      const lightAz = -18 + e * 36;
      const lightEl = -2 + Math.sin(t * Math.PI) * 6;
      await page.evaluate(({ mins, lightAz, lightEl }) => {
        const h = window.__heavens;
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, lightAz, lightEl });
    },
  },

  // 2. Ep 11 — Caroline Herschel: Archival 1850, constellations OFF (Pure Stars), smooth sweep, 100% intact circular borders
  ep11: {
    id: 'heavens_b2r_ep11_archival_stars_clean',
    frames: 132, // 5.5s @ 24fps
    url: `http://127.0.0.1:${PORT}/heavens/?clean=1&skipIntro=1&frame=stage&preset=ASA_SMITH_1850&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('ASA_SMITH_1850', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        h.engine.clearSkyDemo();
        // Constellations OFF ('stars' = Pure Stars + Milky Way stipple + crisp archival great circles + intact circular horizon rim!)
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        // Fixed 1.0x framing -> ZERO zoom cutoff, 100% intact clean circular borders!
        h.setZoom(1.0);
        h.setPan(0, 0);
        h.setOffsetMinutes(-45, false);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      // Gentle 4.5-hour celestial vault sweep across the Archival 1850 zenith circle
      const mins = -45 + t * 270;
      const lightAz = -16 + e * 32;
      const lightEl = -2 + Math.sin(t * Math.PI) * 5;
      await page.evaluate(({ mins, lightAz, lightEl }) => {
        const h = window.__heavens;
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, lightAz, lightEl });
    },
  },

  // 3. Ep 12 — Zodiac Precession: Gilded colorway with live 3D Brass Drafting Compass, trajectory arcs, ecliptic drift & Astronomy / Astrology switch
  ep12: {
    id: 'heavens_b2r_ep12_trajectories_compass',
    frames: 144, // 6.0s @ 24fps
    url: `http://127.0.0.1:${PORT}/heavens/?clean=1&skipIntro=1&frame=stage&preset=GILDED_OBSIDIAN&view=zenith&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: EP12_PILL_CSS });
      await page.evaluate(() => {
        const pill = document.createElement('div');
        pill.id = 'b2r-discipline-pill';
        pill.innerHTML = `<span id="pill-astro-nomy" class="pill-tab is-active">Astronomy</span><span class="pill-sep">/</span><span id="pill-astro-logy" class="pill-tab">Astrology</span>`;
        document.body.appendChild(pill);

        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('GILDED_OBSIDIAN', true);
        h.setCameraMode('zenith', true);
        h.clearIsolation();
        // Clean 'veiled' middle option so the live brass compass, ecliptic arc & compass rim pop with zero clutter
        h.engine.setSkyVeilMode('veiled', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        h.setZoom(1.0);
        h.setPan(0, 0);
        // offsetMinutes = 910 puts LST ≈ 262° over Maui -> North Ecliptic Pole sits high at alt +44°
        // and the Ecliptic sweeps in a dramatic grand bow across the entire southern sky!
        h.setOffsetMinutes(910, false);

        // Phase 0 (0.0s - 3.0s, ASTRONOMY): Live 3D Brass Drafting Compass hinged at North Ecliptic Pole
        // opening downward across a sweeping 90° Ecliptic arc + double brass protractor + 90° corner + 360° compass rim!
        h.engine.setSkyDemo({
          mode: 'aspect',
          aspectName: 'Square',
          angleDeg: 90,
          lonADeg: 245.0,
          lonBDeg: 335.0,
          tone: 'flow',
          showRimHighlight: true,
          sweepDurationSec: 2.1,
          animateSweep: true,
          dimBackground: true,
          immediate: true,
          paused: false,
        });
        h.engine.setSkyDemoElapsed(0.35);
        window.__ep12Phase = 0;
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const mins = 910 + t * 75;
      const lightAz = -20 + e * 40;
      const lightEl = 2 + Math.sin(t * Math.PI) * 5;
      const phase = t < 0.50 ? 0 : 1;
      await page.evaluate(({ mins, lightAz, lightEl, phase }) => {
        const h = window.__heavens;
        if (phase !== window.__ep12Phase) {
          window.__ep12Phase = phase;
          const nomy = document.getElementById('pill-astro-nomy');
          const logy = document.getElementById('pill-astro-logy');
          if (phase === 1) {
            nomy?.classList.remove('is-active');
            logy?.classList.add('is-active');
            // Phase 1 (3.0s - 6.0s, ASTROLOGY): 30° Tropical Zodiac caliper + live axial precession ecliptic drift arc + illuminated 360° compass rim!
            h.engine.setSkyDemo({
              mode: 'precession',
              signIndex: 9,
              signName: 'Capricorn',
              tropicalStartDeg: 270,
              tropicalEndDeg: 300,
              showDriftArc: true,
              driftSpanDeg: 30.4,
              showRimHighlight: true,
              sweepDurationSec: 1.7,
              animateSweep: true,
              multiBrackets: [
                { startDeg: 240, spanDeg: 30 },
                { startDeg: 270, spanDeg: 30 },
                { startDeg: 300, spanDeg: 30 },
              ],
              iauSpans: [
                { startDeg: 246.0, spanDeg: 33.4 },
                { startDeg: 279.4, spanDeg: 28.0 },
                { startDeg: 307.4, spanDeg: 23.9 },
              ],
              dimBackground: true,
              immediate: true,
              paused: false,
            });
          }
        }
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, lightAz, lightEl, phase });
    },
  },

  // 4. Ep 13 — Henrietta Swan Leavitt: Archival 1850 in 3/4 Relief sculptural view with constellation figures OFF (Pure Stars + Milky Way stipple)
  ep13: {
    id: 'heavens_b2r_ep13_archival_34relief_stars',
    frames: 132, // 5.5s @ 24fps
    url: `http://127.0.0.1:${PORT}/heavens/?clean=1&skipIntro=1&frame=stage&preset=ASA_SMITH_1850&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('ASA_SMITH_1850', true);
        h.clearIsolation();
        h.engine.clearSkyDemo();
        // Constellations OFF ('stars' = pure sculpted starfield + hand-stippled Milky Way river + archival railroad lines!)
        h.engine.setSkyVeilMode('stars', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        h.setOffsetMinutes(45, false);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-22, 9, 1.12);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const mins = 45 + t * 145;
      const az = -22 + e * 42;
      const el = 9 + Math.sin(t * Math.PI) * 5;
      const dist = 1.12 - e * 0.12;
      const lightAz = -18 + e * 36;
      await page.evaluate(({ mins, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        h.engine.setRakingLightOffset(lightAz, 4);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, az, el, dist, lightAz });
    },
  },

  // 5. Ep 14 — Cecilia Payne Finale: Clean 3/4 Relief cycling Archival 1850 -> Gilded -> Ahsoka with ONLY ORION focused/highlighted!
  ep14: {
    id: 'heavens_b2r_ep14_34relief_orion_focus',
    frames: 144, // 6.0s @ 24fps
    url: `http://127.0.0.1:${PORT}/heavens/?clean=1&skipIntro=1&frame=stage&preset=ASA_SMITH_1850&view=macro3q&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: PURE_STAGE_CSS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setLayoutMode('stage');
        h.engine.setFullScreenFraming(true);
        h.setPreset('ASA_SMITH_1850', true);
        h.engine.clearSkyDemo();
        // Keep surrounding stars softly visible while ONLY Orion's constellation engraving & label shine!
        h.engine.focus.setDimLevel(0.42);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('spotlight');
        // Set time where Orion sits high & centered over Maui (~22:40 - 23:45 HST)
        h.setOffsetMinutes(85, false);
        h.isolate('Orion', true);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-18, 9, 1.08);
        h.engine.renderOnce(1 / 24);
        window.__ep14Stage = 0;
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const mins = 85 + t * 70;
      // 0.00-0.32: Archival 1850 (3/4 Relief on Orion)
      // 0.32-0.65: Smooth cross-morph -> Gilded Obsidian (3/4 Relief on Orion)
      // 0.65-1.00: Smooth cross-morph -> Ahsoka Hologram (3/4 Relief on Orion)
      const stage = t < 0.32 ? 0 : (t < 0.65 ? 1 : 2);
      const az = -18 + e * 32;
      const el = 9 + Math.sin(t * Math.PI) * 5;
      const dist = 1.08 - e * 0.10;
      const lightAz = -20 + e * 40;
      await page.evaluate(({ mins, stage, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        if (stage !== window.__ep14Stage) {
          window.__ep14Stage = stage;
          if (stage === 1) h.setPreset('GILDED_OBSIDIAN', false);
          if (stage === 2) h.setPreset('AHSOKA_HOLO', false);
        }
        h.engine.setRakingLightOffset(lightAz, 3);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, stage, az, el, dist, lightAz });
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

async function captureClip(spec, previewOnly) {
  const totalFrames = spec.frames;
  const t0 = Date.now();
  console.log(`\n[b2-rev] === ${spec.id} (${previewOnly ? 'PREVIEW 4f' : `${totalFrames}f @ ${FPS}fps = ${(totalFrames / FPS).toFixed(2)}s`}) ===`);

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=metal',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 540, height: 960 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    let contextLost = false;
    page.on('pageerror', (err) => console.error(`  [pageerror] ${err.message}`));

    await page.goto(spec.url, { waitUntil: 'networkidle', timeout: 30000 });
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
              lost: Boolean(window.__webglContextLost),
            };
          });
          if (info.lost) contextLost = true;
          console.log(`  [prev f=${idx}] preset=${info.preset} cam=${info.cam} veil=${info.veil} focus=[${info.focus}] demo=${info.demo}`);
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

  const server = await startStaticServer(ROOT_DIR, PORT);
  console.log(`[b2-rev] HTTP server listening on http://127.0.0.1:${PORT}`);

  const summary = [];
  try {
    for (const key of selectedKeys) {
      const res = await captureClip(CLIPS[key], previewOnly);
      if (res) summary.push(res);
    }
  } finally {
    server.close();
  }

  if (summary.length) {
    const manifestPath = path.join(QA_DIR, 'b2_revisions_manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(summary, null, 2));
    console.log(`\n[b2-rev] Wrote manifest: ${manifestPath}`);
  }
}

run().catch((err) => {
  console.error('[b2-rev] FATAL:', err);
  process.exit(1);
});
