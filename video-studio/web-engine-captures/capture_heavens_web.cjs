#!/usr/bin/env node
/**
 * Pathfindr Celestial Story Studio — Live Coded Map of the Heavens Web Engine Captures
 * Serves /Users/bradleyarakaki/Desktop/Pathfindr on an ephemeral local HTTP port (8795),
 * drives window.__heavens deterministically frame-by-frame via Playwright Chromium (1080x1920 @ 24fps),
 * and encodes crisp H.264 MP4s + 4-frame QA contact sheets into:
 *   /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures/
 *
 * Usage:
 *   node capture_heavens_web.cjs --preview-only
 *   node capture_heavens_web.cjs --all
 *   node capture_heavens_web.cjs --clips lunar,astro,planets,maui
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');

const ROOT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr';
const OUT_DIR = '/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/web-engine-captures';
const QA_DIR = path.join(OUT_DIR, 'qa');
const FFMPEG = '/opt/homebrew/bin/ffmpeg';
const PORT = 8795;
const FPS = 24;
const NUM_FRAMES = 120; // 5.0s @ 24fps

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

const CLIPS = {
  lunar: {
    id: 'heavens_web_lunar_cycles',
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?clean=1&preset=AHSOKA_HOLO&view=macro3q&mode=outlook`,
    setup: async (page) => {
      await page.evaluate(() => {
        const h = window.__heavens;
        h.setPreset('AHSOKA_HOLO', true);
        h.setMode('outlook');
        h.setOutlookRange('monthly');
        h.setCameraMode('macro3q', true);
        h.setOffsetDays(6.0, false);
        h.engine.renderOnce(0.016);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      // Sweep 14 days so the Moon glides right across Orion/Gemini/Cancer/Taurus in bright macro 3/4!
      const days = 6.0 + t * 14.0;
      await page.evaluate(({ days }) => {
        const h = window.__heavens;
        h.setOffsetDays(days, false);
        h.engine.renderOnce(1 / 24);
      }, { days });
    },
  },
  astro: {
    id: 'heavens_web_astro_switch',
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?preset=AHSOKA_HOLO&view=zenith&mode=local`,
    setup: async (page) => {
      // Keep ONLY the sleek Astronomy / Astrology discipline switch centered cleanly at top; hide other chrome
      await page.addStyleTag({
        content: `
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
            padding: 9px 22px !important;
            background: rgba(8, 28, 38, 0.65) !important;
            backdrop-filter: blur(8px) !important;
            border: 1px solid rgba(246, 204, 98, 0.45) !important;
            border-radius: 999px !important;
          }
        `
      });
      await page.evaluate(() => {
        const h = window.__heavens;
        h.setPreset('AHSOKA_HOLO', true);
        h.setDiscipline('astronomy');
        h.setCameraMode('zenith', true);
        h.setOffsetMinutes(-30, false);
        h.engine.renderOnce(0.016);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const switched = t >= 0.40;
      const mins = -30 + t * 210;
      await page.evaluate(({ switched, mins }) => {
        const h = window.__heavens;
        if (switched && !window.__didAstroSwitch) {
          window.__didAstroSwitch = true;
          h.setDiscipline('astrology');
          h.setMode('birth');
        }
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { switched, mins });
    },
  },
  planets: {
    id: 'heavens_web_planets_ecliptic',
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?clean=1&preset=AHSOKA_HOLO&view=macro3q&mode=outlook`,
    setup: async (page) => {
      await page.evaluate(() => {
        const h = window.__heavens;
        h.setPreset('AHSOKA_HOLO', true);
        h.setMode('outlook');
        h.setOutlookRange('yearly');
        // Keep full luminous golden constellations visible behind the planets (no dark dim-out!)
        h.clearIsolation();
        h.setCameraMode('macro3q', true);
        h.setOffsetDays(95.0, false);
        h.engine.renderOnce(0.016);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const days = 95.0 + t * 90.0; // Rich planetary sweep across bright zodiac constellations + Mars/Moon/Jupiter
      await page.evaluate(({ days }) => {
        const h = window.__heavens;
        h.setOffsetDays(days, false);
        h.engine.renderOnce(1 / 24);
      }, { days });
    },
  },
  maui: {
    id: 'heavens_web_maui_live',
    url: `http://127.0.0.1:${PORT}/output/heavens-variants/design-a/?clean=1&preset=AHSOKA_HOLO&view=zenith&mode=local`,
    setup: async (page) => {
      await page.evaluate(() => {
        const h = window.__heavens;
        h.setPreset('AHSOKA_HOLO', true);
        h.setDiscipline('astronomy');
        h.setMode('local');
        h.setCameraMode('zenith', true);
        h.setOffsetMinutes(-90, false);
        h.engine.renderOnce(0.016);
      });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      // Smoothly glide from zenith Maui sky plate into dramatic 3/4 macro relief while Maui stars rotate 5 hours!
      const mins = -90 + t * 300;
      const to3q = t >= 0.34;
      await page.evaluate(({ mins, to3q }) => {
        const h = window.__heavens;
        if (to3q && !window.__switched3q) {
          window.__switched3q = true;
          h.setCameraMode('macro3q', false);
        }
        h.setOffsetMinutes(mins, false);
        h.engine.renderOnce(1 / 24);
      }, { mins, to3q });
    },
  },
};

function makeContactSheet(framePaths, outPng) {
  // 4-frame horizontal strip (each 270x480 -> 1080x480 crisp QA sheet)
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

async function run() {
  const args = process.argv.slice(2);
  const previewOnly = args.includes('--preview-only');
  let selectedKeys = Object.keys(CLIPS);
  const clipsIdx = args.indexOf('--clips');
  if (clipsIdx >= 0 && args[clipsIdx + 1]) {
    selectedKeys = args[clipsIdx + 1].split(',').map((s) => s.trim()).filter((k) => CLIPS[k]);
  }

  const server = await startStaticServer(ROOT_DIR, PORT);
  console.log(`[web-capture] HTTP server listening on http://127.0.0.1:${PORT}`);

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
    for (const key of selectedKeys) {
      const spec = CLIPS[key];
      const t0 = Date.now();
      console.log(`\n[web-capture] === ${spec.id} (${previewOnly ? 'PREVIEW 4f' : `${NUM_FRAMES}f @ ${FPS}fps`}) ===`);

      const context = await browser.newContext({
        viewport: { width: 540, height: 960 },
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();
      page.on('pageerror', (err) => console.error(`  [pageerror] ${err.message}`));

      await page.goto(spec.url, { waitUntil: 'networkidle', timeout: 25000 });
      await page.waitForFunction(() => Boolean(window.__heavens && window.__heavens.engine), { timeout: 20000 });
      // Wait for loading veil to fade out
      await page.evaluate(() => {
        const veil = document.getElementById('loading-veil');
        if (veil) veil.style.display = 'none';
      });
      await spec.setup(page);
      await page.waitForTimeout(250);

      if (previewOnly) {
        const sampleIndices = [0, 39, 79, 119];
        const tmpDir = path.join(QA_DIR, `_prev_${spec.id}`);
        fs.mkdirSync(tmpDir, { recursive: true });
        const samplePaths = [];
        for (const idx of sampleIndices) {
          await spec.step(page, idx, NUM_FRAMES);
          const fp = path.join(tmpDir, `f_${String(idx).padStart(4, '0')}.png`);
          await page.screenshot({ path: fp, type: 'png' });
          samplePaths.push(fp);
        }
        const sheetPath = path.join(QA_DIR, `${spec.id}_preview_sheet.png`);
        makeContactSheet(samplePaths, sheetPath);
        console.log(`  [preview] Saved ${sheetPath} in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
      } else {
        const framesDir = path.join(OUT_DIR, `_frames_${spec.id}`);
        fs.rmSync(framesDir, { recursive: true, force: true });
        fs.mkdirSync(framesDir, { recursive: true });

        for (let i = 0; i < NUM_FRAMES; i++) {
          await spec.step(page, i, NUM_FRAMES);
          const fp = path.join(framesDir, `frame_${String(i).padStart(4, '0')}.png`);
          await page.screenshot({ path: fp, type: 'png' });
          if (i % 30 === 0 || i === NUM_FRAMES - 1) {
            process.stdout.write(`  frame ${i + 1}/${NUM_FRAMES} (${((Date.now() - t0) / 1000).toFixed(1)}s)\n`);
          }
        }

        const outMp4 = path.join(OUT_DIR, `${spec.id}.mp4`);
        encodeMp4(framesDir, outMp4);

        const qaFrames = [
          path.join(framesDir, 'frame_0000.png'),
          path.join(framesDir, 'frame_0040.png'),
          path.join(framesDir, 'frame_0080.png'),
          path.join(framesDir, `frame_${String(NUM_FRAMES - 1).padStart(4, '0')}.png`),
        ];
        const sheetPath = path.join(QA_DIR, `${spec.id}_contact_sheet.png`);
        makeContactSheet(qaFrames, sheetPath);

        // Clean up raw frames after verifying MP4 + contact sheet exist
        fs.rmSync(framesDir, { recursive: true, force: true });
        const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
        console.log(`  [DONE] ${outMp4} + ${sheetPath} (${elapsed}s)`);
      }

      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('[web-capture] FATAL:', err);
  process.exit(1);
});
