#!/usr/bin/env node
/**
 * Pathfindr Celestial Story Studio — Batch 2 Coded Map of the Heavens Web Engine Captures
 * =======================================================================================
 * Serves /Users/bradleyarakaki/Desktop/Pathfindr on local HTTP port 8796,
 * drives window.__heavens deterministically frame-by-frame via Playwright Chromium
 * (1080x1920 @ 24fps, 5.5–7.0s each, fresh Chromium per clip + engine.stop() for zero
 * Metal GPU contention), and encodes crisp H.264 MP4s into:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/
 * Plus QA frames (start + late extracted directly from each encoded MP4) & contact sheets in:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/qa_batch2/
 *
 * Usage:
 *   node capture_heavens_batch2.cjs --preview-only
 *   node capture_heavens_batch2.cjs --all
 *   node capture_heavens_batch2.cjs --clips ep08,ep09
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');

const ROOT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr';
const OUT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures';
const QA_DIR = path.join(OUT_DIR, 'qa_batch2');
const FFMPEG = '/opt/homebrew/bin/ffmpeg';
const FFPROBE = '/opt/homebrew/bin/ffprobe';
const PORT = 8796;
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

const DISCIPLINE_PILL_CSS = `
  #btn-menu, #btn-fullscreen, #btn-exit-fullscreen, #studio-rail,
  #studio-menu, #menu-backdrop, #focus-tray, .atlas-wing, #mobile-target-cue, #constellation-overlay {
    display: none !important;
  }
  .top-left-chrome {
    left: 50% !important;
    transform: translateX(-50%) !important;
    top: 48px !important;
    z-index: 30 !important;
  }
  .discipline-switch {
    font-size: 16px !important;
    letter-spacing: 0.22em !important;
    padding: 9px 24px !important;
    background: rgba(8, 28, 38, 0.72) !important;
    backdrop-filter: blur(10px) !important;
    border: 1px solid rgba(246, 204, 98, 0.50) !important;
    border-radius: 999px !important;
    transition: background 320ms ease, border-color 320ms ease !important;
  }
  body.is-archival .discipline-switch {
    background: rgba(34, 32, 28, 0.84) !important;
    border-color: rgba(223, 213, 189, 0.52) !important;
  }
  body.is-gilded .discipline-switch {
    background: rgba(20, 19, 22, 0.80) !important;
    border-color: rgba(240, 190, 82, 0.60) !important;
  }
  body.is-gilded .disc-tab.is-active {
    color: #f4c860 !important;
    border-bottom-color: #f4c860 !important;
  }
  body.is-archival .disc-tab.is-active {
    color: #f0e4c6 !important;
    border-bottom-color: #ecc46a !important;
  }
`;

const CLIPS = {
  // 1. Ep 08 — Enheduanna: Archival 1850 transitioning smoothly into 3/4 Relief, sweeping Moon & stars
  ep08: {
    id: 'heavens_b2_ep08_archival_lunar',
    frames: 132, // 5.5s @ 24fps
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?clean=1&preset=ASA_SMITH_1850&view=zenith&mode=outlook`,
    setup: async (page) => {
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setPreset('ASA_SMITH_1850', true);
        h.setDiscipline('astronomy');
        h.setMode('outlook');
        h.setOutlookRange('monthly');
        h.clearIsolation();
        h.setCameraMode('zenith', true);
        h.engine.setMacroOrbit(-14, 4, 1.04);
        h.setOffsetDays(5.5, false);
        h.engine.renderOnce(1 / 24);
        window.__ep08Switched = false;
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      // Sweep 5.1 days (5.5 -> 10.6) so the sculpted Moon stays high & centered across Taurus/Gemini/Orion in Zenith -> 3/4 Relief!
      const days = 5.5 + t * 5.1;
      const to3q = t >= 0.28;
      const orbitT = Math.max(0, (t - 0.28) / 0.72);
      const az = -14 + easeInOutSine(orbitT) * 26;
      const el = 4 + easeInOutSine(orbitT) * 5;
      const dist = 1.04 - easeInOutSine(orbitT) * 0.08;
      await page.evaluate(({ days, to3q, az, el, dist }) => {
        const h = window.__heavens;
        if (to3q && !window.__ep08Switched) {
          window.__ep08Switched = true;
          h.setCameraMode('macro3q', false);
        }
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetDays(days, false);
        h.engine.renderOnce(1 / 24);
      }, { days, to3q, az, el, dist });
    },
  },

  // 2. Ep 09 — Babylon: Gilded Obsidian in Birth Chart / Astrology mode showcasing 12 Zodiac Houses & Classical Planets
  ep09: {
    id: 'heavens_b2_ep09_gilded_birth_chart',
    frames: 132, // 5.5s @ 24fps
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?preset=GILDED_OBSIDIAN&view=zenith&mode=birth`,
    setup: async (page) => {
      await page.addStyleTag({ content: DISCIPLINE_PILL_CSS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setPreset('GILDED_OBSIDIAN', true);
        h.setMode('birth');
        h.setDiscipline('astrology');
        h.clearIsolation();
        h.setCameraMode('zenith', true);
        // Offset +120..+320 min keeps Sun, Mercury, Venus, Mars, Jupiter gleaming across the zodiac ecliptic!
        h.setOffsetMinutes(120, false);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const mins = 120 + t * 200; // 3.3-hour smooth motion across zodiac houses
      const zoom = 1.0 + e * 0.10;
      const lightAz = -18 + e * 36;
      const lightEl = -4 + Math.sin(t * Math.PI) * 8;
      await page.evaluate(({ mins, zoom, lightAz, lightEl }) => {
        const h = window.__heavens;
        h.engine.setZoom(zoom);
        h.engine.setRakingLightOffset(lightAz, lightEl);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, zoom, lightAz, lightEl });
    },
  },

  // 3. Ep 10 — Dendera Zodiac: Starts in Archival 1850 (Zenith), smoothly morphs to Ahsoka & toggles Astronomy -> Astrology
  ep10: {
    id: 'heavens_b2_ep10_archival_to_ahsoka',
    frames: 144, // 6.0s @ 24fps
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?preset=ASA_SMITH_1850&view=zenith&mode=local`,
    setup: async (page) => {
      await page.addStyleTag({ content: DISCIPLINE_PILL_CSS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setPreset('ASA_SMITH_1850', true);
        h.setDiscipline('astronomy');
        h.setMode('local');
        h.clearIsolation();
        h.setCameraMode('zenith', true);
        h.setOffsetMinutes(-40, false);
        h.engine.renderOnce(1 / 24);
        window.__ep10Preset = false;
        window.__ep10Astro = false;
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const mins = -40 + t * 260;
      const toAhsoka = t >= 0.34;
      const toAstro = t >= 0.58;
      const lightAz = -12 + easeInOutSine(t) * 24;
      await page.evaluate(({ mins, toAhsoka, toAstro, lightAz }) => {
        const h = window.__heavens;
        if (toAhsoka && !window.__ep10Preset) {
          window.__ep10Preset = true;
          h.setPreset('AHSOKA_HOLO', false); // Smooth 0.45s cross-morph!
        }
        if (toAstro && !window.__ep10Astro) {
          window.__ep10Astro = true;
          h.setDiscipline('astrology');
          h.setMode('birth');
        }
        h.engine.setRakingLightOffset(lightAz, 0);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, toAhsoka, toAstro, lightAz });
    },
  },

  // 4. Ep 11 — Caroline Herschel: Ahsoka colorway in Zenith sweeping smoothly across the deep northern sky (Andromeda/Cassiopeia)
  ep11: {
    id: 'heavens_b2_ep11_ahsoka_zenith_sweep',
    frames: 132, // 5.5s @ 24fps
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?clean=1&preset=AHSOKA_HOLO&view=zenith&mode=outlook`,
    setup: async (page) => {
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setPreset('AHSOKA_HOLO', true);
        h.setDiscipline('astronomy');
        h.setMode('outlook');
        h.setOutlookRange('yearly');
        h.clearIsolation();
        h.setCameraMode('zenith', true);
        h.engine.setZoom(1.0);
        h.engine.setPan(0.0, 0.0);
        h.setOffsetDays(210.0, false);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const days = 210.0 + t * 55.0;
      const zoom = 1.0 + e * 0.38;
      const panX = 0.0 - e * 0.022;
      const panY = 0.0 + e * 0.038; // Glide smoothly northward centering Andromeda & Cassiopeia!
      await page.evaluate(({ days, zoom, panX, panY }) => {
        const h = window.__heavens;
        h.engine.setZoom(zoom);
        h.engine.setPan(panX, panY);
        h.setOffsetDays(days, false);
        h.engine.renderOnce(1 / 24);
      }, { days, zoom, panX, panY });
    },
  },

  // 5. Ep 12 — Zodiac Precession: Gilded colorway with clean unobstructed live Astronomy / Astrology toggle
  ep12: {
    id: 'heavens_b2_ep12_gilded_astro_switch',
    frames: 144, // 6.0s @ 24fps
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?preset=GILDED_OBSIDIAN&view=zenith&mode=birth`,
    setup: async (page) => {
      await page.addStyleTag({ content: DISCIPLINE_PILL_CSS });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setPreset('GILDED_OBSIDIAN', true);
        h.setMode('birth');
        h.setDiscipline('astrology');
        h.clearIsolation();
        h.setCameraMode('zenith', true);
        h.setOffsetMinutes(120, false);
        h.engine.renderOnce(1 / 24);
        window.__ep12Phase = 0;
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const mins = 120 + t * 200;
      const lightAz = -20 + easeInOutSine(t) * 40;
      // Cleanly toggle: Astrology (0-2.3s) -> Astronomy (2.3-4.3s) -> Astrology (4.3-6.0s)
      const phase = t < 0.38 ? 0 : (t < 0.72 ? 1 : 2);
      await page.evaluate(({ mins, lightAz, phase }) => {
        const h = window.__heavens;
        if (phase !== window.__ep12Phase) {
          window.__ep12Phase = phase;
          if (phase === 1) {
            h.setDiscipline('astronomy');
            h.setMode('local');
          } else if (phase === 2) {
            h.setDiscipline('astrology');
            h.setMode('birth');
          }
        }
        h.engine.setRakingLightOffset(lightAz, 2);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, lightAz, phase });
    },
  },

  // 6. Ep 13 — Henrietta Swan Leavitt: Ahsoka colorway in 3/4 Relief sculptural view slowly rotating the star-field vault
  ep13: {
    id: 'heavens_b2_ep13_ahsoka_34relief',
    frames: 132, // 5.5s @ 24fps
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?clean=1&preset=AHSOKA_HOLO&view=macro3q&mode=local`,
    setup: async (page) => {
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setPreset('AHSOKA_HOLO', true);
        h.setDiscipline('astronomy');
        h.setMode('local');
        h.clearIsolation();
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(-26, 6, 1.08);
        h.setOffsetMinutes(-90, false);
        h.engine.renderOnce(1 / 24);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const mins = -90 + t * 270;
      const az = -26 + e * 52;
      const el = 6 + Math.sin(t * Math.PI) * 7;
      const dist = 1.08 - e * 0.14;
      await page.evaluate(({ mins, az, el, dist }) => {
        const h = window.__heavens;
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, az, el, dist });
    },
  },

  // 7. Ep 14 — Cecilia Payne Finale: 7.0s cycling ALL THREE colorways (Archival 1850 -> Gilded -> Ahsoka) + Zenith -> 3/4 Relief!
  ep14: {
    id: 'heavens_b2_ep14_finale_3colorways',
    frames: 168, // 7.0s @ 24fps
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?clean=1&preset=ASA_SMITH_1850&view=zenith&mode=local`,
    setup: async (page) => {
      await page.evaluate(() => {
        const h = window.__heavens;
        h.engine.stop();
        h.setPreset('ASA_SMITH_1850', true);
        h.setDiscipline('astronomy');
        h.setMode('local');
        h.clearIsolation();
        h.setCameraMode('zenith', true);
        h.engine.setMacroOrbit(-18, 4, 1.08);
        h.setOffsetMinutes(-100, false);
        h.engine.renderOnce(1 / 24);
        window.__ep14Stage = 0;
        window.__ep14Cam = false;
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const mins = -100 + t * 340;
      // 0.00-0.31: Archival 1850 (Zenith)
      // 0.31-0.64: Smooth morph -> Gilded Obsidian, then tilt -> 3/4 Relief at 0.42
      // 0.64-1.00: Smooth morph -> Ahsoka Hologram in 3/4 Relief with gentle sculptural orbit!
      const stage = t < 0.31 ? 0 : (t < 0.64 ? 1 : 2);
      const to3q = t >= 0.42;
      const orbitT = Math.max(0, (t - 0.42) / 0.58);
      const az = -18 + easeInOutSine(orbitT) * 38;
      const el = 4 + easeInOutSine(orbitT) * 6;
      const dist = 1.08 - easeInOutSine(orbitT) * 0.14;
      const lightAz = -18 + easeInOutSine(t) * 36;
      await page.evaluate(({ mins, stage, to3q, az, el, dist, lightAz }) => {
        const h = window.__heavens;
        if (stage !== window.__ep14Stage) {
          window.__ep14Stage = stage;
          if (stage === 1) h.setPreset('GILDED_OBSIDIAN', false);
          if (stage === 2) h.setPreset('AHSOKA_HOLO', false);
        }
        if (to3q && !window.__ep14Cam) {
          window.__ep14Cam = true;
          h.setCameraMode('macro3q', false);
        }
        h.engine.setRakingLightOffset(lightAz, 2);
        h.engine.setMacroOrbit(az, el, dist);
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, stage, to3q, az, el, dist, lightAz });
    },
  },
};

function assertNonBlackPng(pngPath, label) {
  const bytes = fs.statSync(pngPath).size;
  // A solid black 1080x1920 PNG compresses to ~9KB; real star-map WebGL renders are >250KB!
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
  console.log(`\n[batch2-capture] === ${spec.id} (${previewOnly ? 'PREVIEW 4f' : `${totalFrames}f @ ${FPS}fps = ${(totalFrames / FPS).toFixed(2)}s`}) ===`);

  // Fresh Chromium browser per clip guarantees zero Metal GPU context loss across clips!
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
            const s = window.__heavens.getSkyState();
            const visPlanets = (s?.planets || [])
              .filter((p) => p.visible && (p.name !== 'Sun' || s.showSun))
              .map((p) => `${p.name}(alt=${Math.round(p.altDeg)}°)`);
            return { visPlanets, stars: s?.starCounts?.total || 0, lost: Boolean(window.__webglContextLost) };
          });
          if (info.lost) contextLost = true;
          console.log(`  [prev f=${idx}] stars=${info.stars} planets=[${info.visPlanets.join(', ')}]`);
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
  console.log(`[batch2-capture] HTTP server listening on http://127.0.0.1:${PORT}`);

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
    const manifestPath = path.join(QA_DIR, 'batch2_manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(summary, null, 2));
    console.log(`\n[batch2-capture] Wrote manifest: ${manifestPath}`);
  }
}

run().catch((err) => {
  console.error('[batch2-capture] FATAL:', err);
  process.exit(1);
});
