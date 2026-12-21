#!/usr/bin/env node
/**
 * Leda Sky Dispatches — Live Mobile /heavens/ UX Screen Capturer
 * ==============================================================
 * Captures a crisp 1080x2340 @ 24fps (156 frames = 6.50s) live interactive mobile
 * walkthrough of Pathfindr Map of the Heavens (ASA_SMITH_1850 Archival over
 * Haleakala Summit, Maui on Dec 20, 2026 8:00 PM HST) for the 3D iPhone finale:
 *
 *   Phase 1 (f0..34,  0.00s..1.42s): Veiled View -> Engraved Figures Reveal
 *   Phase 2 (f35..94, 1.46s..3.92s): Real Mobile Brass Compass Drawing (Moon <-> Saturn)
 *   Phase 3 (f95..155,3.96s..6.46s): Real Mobile Bottom Sheet Pop-Up (Sky Key)
 *
 * Outputs (under <episode_dir>/captures/):
 *   - mobile_phone_ux_screen.mp4 (1080x2340 @ 24fps H.264 yuv420p, CRF 16, +faststart)
 *   - qa/mobile_ux_f01.png .. mobile_ux_f04.png
 *   - mobile_ux_manifest.json
 *
 * Usage:
 *   node video-studio/leda-sky-dispatches/scripts/capture_mobile_phone_ux.cjs --episode=2026-12-20_winter-solstice-tonight
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');

function resolvePlaywright() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    'playwright',
    'playwright-core',
    path.join(localAppData, 'hermes', 'hermes-agent', '.build', 'webapp-workspace', 'node_modules', '.pnpm', 'playwright-core@1.65.0', 'node_modules', 'playwright-core'),
    '/opt/homebrew/lib/node_modules/playwright',
  ];
  for (const c of candidates) {
    try {
      return require(c);
    } catch (_) {}
  }
  throw new Error('Playwright not found. Install playwright-core or set NODE_PATH.');
}

function resolveTool(name, extra) {
  for (const c of extra) {
    if (c && fs.existsSync(c)) return c;
  }
  return name;
}

const { chromium } = resolvePlaywright();

const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');
const LOCAL_APP_DATA = process.env.LOCALAPPDATA || '';
const FFMPEG = resolveTool('ffmpeg', [
  process.env.PATHFINDR_FFMPEG || '',
  path.join(LOCAL_APP_DATA, 'hermes', 'tools', 'ffmpeg-9.0.1-win32-x64', 'bin', 'ffmpeg.exe'),
  '/opt/homebrew/bin/ffmpeg',
]);
const CHROME_EXEC = resolveTool('', [
  process.env.PATHFINDR_CHROME || '',
  path.join(LOCAL_APP_DATA, 'hermes', 'tools', 'chromium-1254', 'chrome-win64', 'chrome.exe'),
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]);

const FPS = 24;
const TOTAL_FRAMES = 156; // 6.50s @ 24fps
const VIEWPORT = { width: 432, height: 936 }; // 432*2.5 = 1080, 936*2.5 = 2340 (iPhone 16 Pro 9:19.5)
const DEVICE_SCALE_FACTOR = 2.5;

const DEFAULT_OBSERVER = {
  label: 'Haleakala Summit, Maui, HI',
  locationName: 'HALEAKALA SUMMIT',
  titleLocation: 'HALEAKALA SUMMIT',
  latDeg: 20.7097,
  lonDeg: -156.2533,
  ianaTz: 'Pacific/Honolulu',
  tzOffsetStr: '-10:00',
  tzLabel: 'HST',
};
const DEFAULT_START_ISO = '2026-12-20T19:54:00-10:00';
const DEFAULT_PRESET = 'ASA_SMITH_1850';

function loadEpisodeConfig(epDir) {
  let observer = { ...DEFAULT_OBSERVER };
  let startIso = DEFAULT_START_ISO;
  let preset = DEFAULT_PRESET;
  let compassPair = ['Moon', 'Saturn'];
  let truthReceipt = null;

  const dispatchPath = path.join(epDir, 'dispatch.json');
  const truthPath = path.join(epDir, 'truth_receipt.json');
  if (fs.existsSync(truthPath)) {
    try { truthReceipt = JSON.parse(fs.readFileSync(truthPath, 'utf8')); } catch (_) {}
  }
  if (fs.existsSync(dispatchPath)) {
    try {
      const dispatch = JSON.parse(fs.readFileSync(dispatchPath, 'utf8'));
      const ref = dispatch.observer_reference || {};
      const iso = ref.local_time_iso || DEFAULT_START_ISO;
      const tzMatch = String(iso).match(/([+-]\d{2}:\d{2}|Z)$/);
      const tzOffsetStr = tzMatch ? (tzMatch[1] === 'Z' ? '+00:00' : tzMatch[1]) : DEFAULT_OBSERVER.tzOffsetStr;
      const rawLabel = String(ref.label || DEFAULT_OBSERVER.label).replace(/\s*\(.*?\)\s*/g, '').trim();
      const city = rawLabel.split(',')[0].trim();
      observer = {
        label: rawLabel,
        locationName: city.toUpperCase(),
        titleLocation: city.toUpperCase(),
        latDeg: Number(ref.lat_deg ?? DEFAULT_OBSERVER.latDeg),
        lonDeg: Number(ref.lon_deg ?? DEFAULT_OBSERVER.lonDeg),
        ianaTz: ref.iana_tz || DEFAULT_OBSERVER.ianaTz,
        tzOffsetStr,
        tzLabel: ref.tz_label || DEFAULT_OBSERVER.tzLabel,
      };
      const pairBeat = (dispatch.beats || []).find(
        (b) => b?.map_directive?.target_entity && b?.map_directive?.secondary_entity
      );
      if (pairBeat) {
        compassPair = [pairBeat.map_directive.target_entity, pairBeat.map_directive.secondary_entity];
        if (pairBeat.map_directive.datetime_local) startIso = pairBeat.map_directive.datetime_local;
        if (pairBeat.map_directive.preset) preset = pairBeat.map_directive.preset;
      } else if (ref.local_time_iso) {
        startIso = ref.local_time_iso;
      }
      const firstBeatPreset = (dispatch.beats || []).find((b) => b?.map_directive?.preset)?.map_directive?.preset;
      if (firstBeatPreset) preset = firstBeatPreset;
    } catch (_) {}
  }
  return { observer, startIso, preset, compassPair, truthReceipt };
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.bin': 'application/octet-stream',
};

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let fp = path.normalize(path.join(ROOT_DIR, urlPath));
      if (!fp.startsWith(ROOT_DIR)) { res.writeHead(403); res.end('403'); return; }
      if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
      if (!fs.existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function parseArgs(argv) {
  let episodeArg = '2026-12-20_winter-solstice-tonight';
  let sheetPanel = 'skykey';
  for (const a of argv) {
    if (a.startsWith('--episode=')) episodeArg = a.slice(10).trim();
    else if (a.startsWith('--sheet=')) sheetPanel = a.slice(8).trim();
  }
  const epDir = path.isAbsolute(episodeArg)
    ? episodeArg
    : path.join(ROOT_DIR, 'video-studio', 'leda-sky-dispatches', 'episodes', episodeArg);
  return { epDir, sheetPanel };
}

// Keep ONLY real Pathfindr mobile chrome; suppress promo banners, consent, onboarding, and geo prompts
// Also align #mobile-chalk-top-readout, #mobile-chalk-stage-bar, and #mobile-edge-timeline cleanly below studioSafeTop=38
const CLEAN_MOBILE_CSS = `
  #dune-showing-bar,
  #sample-birth-banner,
  #loading-veil,
  #mobile-geo-prompt,
  .pf-consent-root,
  #pathfindr-consent-modal,
  #share-toast,
  #ob-birth-modal,
  #ob-app-tour,
  #ob-sample-pill {
    display: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
  body.is-studio-render #mobile-chalk-top-readout.mobile-chalk-top-readout {
    top: 86px !important;
  }
  body.is-studio-render #mobile-chalk-stage-bar.mobile-chalk-stage-bar {
    top: 124px !important;
  }
  body.is-studio-render #mobile-edge-timeline.mobile-edge-timeline {
    top: 170px !important;
  }
  body.is-studio-render #mobile-focus-whisper.mobile-focus-whisper {
    top: 218px !important;
  }
`;

const PAGE_HELPERS = `
  window.__computeOffsetForIso = function(isoStr) {
    const h = window.__heavens;
    const targetMs = Date.parse(isoStr);
    if (!Number.isFinite(targetMs)) throw new Error('Invalid ISO timestamp: ' + isoStr);
    const targetJd = targetMs / 86400000.0 + 2440587.5;
    h.setOffsetMinutes(0, false);
    const jd0 = h.getSkyState().timeState.jdUtc;
    return { offsetMin: (targetJd - jd0) * 1440.0, jd0, targetJd };
  };

  window.__dismissPopups = function() {
    window.__heavens?.closeOnboarding?.();
    document.querySelectorAll('.pf-consent-root, #pathfindr-consent-modal, #loading-veil, #mobile-geo-prompt, #dune-showing-bar, #sample-birth-banner, [id*="onboarding"], [class*="onboarding"]').forEach(el => {
      el.style.display = 'none';
      el.hidden = true;
    });
    document.querySelectorAll('div, section, aside, dialog').forEach(el => {
      const txt = (el.textContent || '');
      if (
        (txt.includes('LEDA') && (txt.includes('Inscribe my birth sky') || txt.includes('Welcome to Pathfindr') || txt.includes('daily reading'))) ||
        txt.includes('Take interactive sample')
      ) {
        if (el.offsetHeight < 560 && el.offsetWidth < 560) {
          el.style.display = 'none';
          el.remove();
        }
      }
    });
  };

  window.__buildPlanetCompassPoint = function(planetName) {
    const h = window.__heavens;
    const st = h.getSkyState();
    const p = (st?.planets || []).find(b => b && b.name === planetName);
    if (!p) return null;
    return {
      kind: 'sky',
      sourceKey: 'sky:' + p.name,
      bodyName: p.name,
      shortName: p.name,
      label: 'Live ' + p.name,
      entityIndex: p.entityIndex,
      vec: p.j2000Vec || null,
      eclLonDeg: Number.isFinite(Number(p.eclLonDeg)) ? Number(p.eclLonDeg) : null,
      signName: p.zodiac?.name || null,
      isNatal: false,
    };
  };
`;

function encodeMp4(framesDir, outMp4) {
  const res = spawnSync(FFMPEG, [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-framerate', String(FPS),
    '-i', path.join(framesDir, 'frame_%04d.jpg'),
    '-vf', 'scale=1080:2340:flags=lanczos,format=yuv420p',
    '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast',
    '-movflags', '+faststart',
    outMp4,
  ], { stdio: 'inherit' });
  if (res.status !== 0) {
    throw new Error(`FFmpeg failed encoding ${outMp4} (exit ${res.status})`);
  }
}

(async () => {
  const { epDir, sheetPanel } = parseArgs(process.argv.slice(2));
  const { observer: OBSERVER, startIso: START_ISO, preset: PRESET, compassPair, truthReceipt } = loadEpisodeConfig(epDir);
  const capturesDir = path.join(epDir, 'captures');
  const qaDir = path.join(capturesDir, 'qa');
  const outMp4 = path.join(capturesDir, 'mobile_phone_ux_screen.mp4');
  const fDir = path.join(capturesDir, '_f_mobile_ux');
  fs.mkdirSync(qaDir, { recursive: true });
  fs.rmSync(fDir, { recursive: true, force: true });
  fs.mkdirSync(fDir, { recursive: true });

  const t0 = Date.now();
  console.log(`=== Mobile /heavens/ Live UX Screen Capture (1080x2340 @ ${FPS}fps, ${TOTAL_FRAMES}f) ===`);
  console.log(`Observer: ${OBSERVER.label} (${OBSERVER.latDeg}, ${OBSERVER.lonDeg}) | ${START_ISO} | Preset: ${PRESET} | Pair: ${compassPair.join(' <-> ')} | Sheet: ${sheetPanel} | TruthLoaded: ${Boolean(truthReceipt)}`);

  const { server, port } = await startServer();
  const glArgs = process.platform === 'win32'
    ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'];
  const launchOpts = { headless: true, args: glArgs };
  if (CHROME_EXEC) launchOpts.executablePath = CHROME_EXEC;
  const browser = await chromium.launch(launchOpts);

  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
    isMobile: true,
    hasTouch: true,
  });
  const page = await ctx.newPage();

  const consoleErrors = [];
  const consoleWarnings = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    else if (msg.type() === 'warning') consoleWarnings.push(msg.text());
  });
  page.on('pageerror', err => consoleErrors.push(`PAGEERROR: ${err.message || String(err)}`));

  const url = `http://127.0.0.1:${port}/heavens/?studioRender=1&studioSafeTop=38&skipIntro=1&qa_no_consent=1&preset=${encodeURIComponent(PRESET)}&mode=local&play=0`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__heavens && window.__heavens.engine && window.__heavens.isStudioRender === true), { timeout: 25000 });
  await page.waitForTimeout(900);
  await page.addStyleTag({ content: CLEAN_MOBILE_CSS });
  await page.addScriptTag({ content: PAGE_HELPERS });

  const setupInfo = await page.evaluate(({ observer, preset, startIso }) => {
    window.__dismissPopups();
    const h = window.__heavens;
    h.engine.stop();
    if (h.isTarotIntro?.()) {
      h.enterExplorerFromTarot?.({ targetView: 'sky', requestFsOnMobile: false });
    }
    h.setFullScreen(false);
    h.applyLocalLocation(observer);
    h.setPreset(preset, true);
    h.setMyAspectsOnSky(false);
    h.clearIsolation();
    h.engine.clearSkyDemo();
    h.engine.setPlanetsSuppressed?.(false);
    h.setCameraMode('zenith', true);

    const cal = window.__computeOffsetForIso(startIso);
    window.__uxStartOff = cal.offsetMin;
    h.setOffsetMinutes(cal.offsetMin, false);

    // Phase 1 start: authentic Veiled View (sync both UI chrome & engine immediately)
    h.setSkyVeilMode('veiled', { bypassGate: true });
    h.engine.setSkyVeilMode('veiled', { immediate: true });
    h.engine.setGuidedConstellationVeil?.('off');
    h.engine.renderOnce(1 / 24);

    const moon = (h.getSkyState()?.planets || []).find(p => p.name === 'Moon');
    const saturn = (h.getSkyState()?.planets || []).find(p => p.name === 'Saturn');
    return {
      startOff: cal.offsetMin,
      veilMode: h.getSkyVeilMode?.(),
      isStudioRender: h.isStudioRender,
      moon: moon ? { altDeg: Number(moon.altDeg.toFixed(2)), azDeg: Number(moon.azDeg.toFixed(2)), visible: moon.visible } : null,
      saturn: saturn ? { altDeg: Number(saturn.altDeg.toFixed(2)), azDeg: Number(saturn.azDeg.toFixed(2)), visible: saturn.visible } : null,
      hasCompassOrb: Boolean(document.getElementById('btn-mobile-compass-orb')),
      hasDockSheetBtn: Boolean(document.querySelector('button.mobile-dock-btn[data-dock-panel="skykey"]')),
    };
  }, { observer: OBSERVER, preset: PRESET, startIso: START_ISO });

  console.log('  [SETUP]', JSON.stringify(setupInfo));
  await page.waitForTimeout(150);

  // QA frame indices matching the 3 phases cleanly:
  // f08 = Veiled View, f34 = Engraved Figures revealed, f78 = Brass Compass Moon<->Saturn active, f138 = Mobile Bottom Sheet popped up!
  const QA_FRAMES = new Map([
    [8, 'mobile_ux_f01.png'],
    [34, 'mobile_ux_f02.png'],
    [78, 'mobile_ux_f03.png'],
    [138, 'mobile_ux_f04.png'],
  ]);

  const phaseLogs = {};
  let totalRenderMs = 0;
  let totalShotMs = 0;

  for (let i = 0; i < TOTAL_FRAMES; i++) {
    const t = i / (TOTAL_FRAMES - 1);
    const lstDriftMin = t * 5.0; // gentle +5 min LST drift (19:54 -> 19:59 HST, strictly < 88.5% illumination) over 6.5s

    // Trigger real UI transitions at deterministic frame cues
    if (i === 20) {
      // Phase 1b: Veiled -> Figures bloom
      const res = await page.evaluate(() => {
        const h = window.__heavens;
        h.setSkyVeilMode('figures', { bypassGate: true });
        return { veil: h.getSkyVeilMode?.() };
      });
      phaseLogs.f20_figures = res;
    } else if (i === 36) {
      // Phase 2a: Activate real Mobile Brass Compass
      const res = await page.evaluate(() => {
        const btn = document.getElementById('btn-mobile-compass-orb') || document.getElementById('btn-mobile-compass');
        if (btn) btn.click();
        return {
          clickedId: btn?.id || null,
          compassOpen: document.body.classList.contains('is-compass-open'),
          compassMeasuring: document.body.classList.contains('is-compass-measuring'),
        };
      });
      phaseLogs.f36_compass_open = res;
    } else if (i === 44) {
      // Phase 2b: Pin Point A from dispatch/truth_receipt (default Moon)
      const res = await page.evaluate((bodyA) => {
        const h = window.__heavens;
        const ptA = window.__buildPlanetCompassPoint(bodyA);
        if (ptA) h.assignCompassPoint(ptA);
        return { pointA: ptA?.label || null };
      }, compassPair[0]);
      phaseLogs.f44_compass_pointA = res;
    } else if (i === 54) {
      // Phase 2c: Pin Point B from dispatch/truth_receipt (default Saturn) -> Machined Brass Divider Calipers sweep open!
      const res = await page.evaluate((bodyB) => {
        const h = window.__heavens;
        const ptB = window.__buildPlanetCompassPoint(bodyB);
        if (ptB) h.assignCompassPoint(ptB);
        const stageText = document.getElementById('mobile-compass-stage')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 140) || '';
        return { pointB: ptB?.label || null, stageText };
      }, compassPair[1]);
      phaseLogs.f54_compass_pointB = res;
    } else if (i === 95) {
      // Phase 3: Pop up real Mobile Bottom Sheet at half detent (skykey keeps Brass Compass live & reframes map cleanly!)
      const res = await page.evaluate((panelId) => {
        const h = window.__heavens;
        const dockBtn = document.querySelector(`button.mobile-dock-btn[data-dock-panel="${panelId}"]`);
        if (dockBtn) {
          dockBtn.click();
        } else {
          h.openMobileSheet(panelId, { toggle: false, detent: 'half' });
        }
        const sheet = document.getElementById('mobile-sheet');
        return {
          panelId,
          activeSheet: h.getActiveMobileSheet?.(),
          hasMobileSheetClass: document.body.classList.contains('has-mobile-sheet'),
          sheetHidden: sheet ? sheet.hidden : null,
          sheetTitle: document.getElementById('mobile-sheet-title')?.textContent?.trim() || '',
        };
      }, sheetPanel);
      phaseLogs.f95_bottom_sheet = res;
    }

    const rMs = await page.evaluate(({ i, lstDriftMin }) => {
      const h = window.__heavens;
      const tR0 = performance.now();
      h.setOffsetMinutes(window.__uxStartOff + lstDriftMin, true);
      if (i >= 54) {
        // Drive Brass Compass divider caliper sweep smoothly at exact 24fps
        h.engine.setSkyDemoElapsed?.((i - 54) / 24);
      }
      // Smoothly pull the bottom sheet up from resting half (~200px) to a rich 368px view over f100..118
      // while dynamically reframing the live star disc + Brass Compass cleanly above it!
      if (i >= 100) {
        const sheet = document.getElementById('mobile-sheet');
        const body = document.getElementById('mobile-sheet-body');
        const dock = document.getElementById('mobile-glyph-dock');
        if (sheet && !sheet.hidden) {
          const p = Math.min(1, (i - 100) / 18);
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          const startH = window.__uxSheetStartH || (window.__uxSheetStartH = Math.max(185, Math.round(sheet.getBoundingClientRect().height)));
          const targetH = 368;
          const curH = Math.round(startH + (targetH - startH) * ease);
          sheet.dataset.detent = 'full';
          sheet.style.transition = 'none';
          sheet.style.setProperty('--sheet-h', curH + 'px');
          sheet.style.height = curH + 'px';
          const vh = window.innerHeight || 936;
          const dockH = dock ? Math.ceil(dock.getBoundingClientRect().height) : 56;
          const timelineRect = document.getElementById('mobile-edge-timeline')?.getBoundingClientRect();
          const whisperEl = document.getElementById('mobile-focus-whisper');
          const whisperBottom = (whisperEl && !whisperEl.hidden) ? whisperEl.getBoundingClientRect().bottom : 0;
          const topSafePx = Math.ceil(Math.max(timelineRect?.bottom || 216, whisperBottom) + 8);
          const bottomEdgePx = Math.max(topSafePx + 180, Math.floor(vh - dockH - curH - 6));
          h.engine.setMobileSheetDynamicFrame?.({ topSafePx, bottomEdgePx });
          if (body && i >= 112) {
            const sp = Math.min(1, (i - 112) / 24);
            const se = sp < 0.5 ? 2 * sp * sp : 1 - Math.pow(-2 * sp + 2, 2) / 2;
            body.scrollTop = Math.round(se * 116);
          }
        }
      }
      h.engine.renderOnce(1 / 24);
      return performance.now() - tR0;
    }, { i, lstDriftMin });
    totalRenderMs += rMs;

    const tS0 = Date.now();
    const framePath = path.join(fDir, `frame_${String(i).padStart(4, '0')}.jpg`);
    await page.screenshot({ path: framePath, type: 'jpeg', quality: 95 });
    totalShotMs += Date.now() - tS0;

    if (QA_FRAMES.has(i)) {
      const qaPng = path.join(qaDir, QA_FRAMES.get(i));
      await page.screenshot({ path: qaPng, type: 'png' });
    }
  }

  encodeMp4(fDir, outMp4);
  fs.rmSync(fDir, { recursive: true, force: true });

  const fileSizeBytes = fs.statSync(outMp4).size;
  const elapsedSec = (Date.now() - t0) / 1000;

  await page.evaluate(() => window.__heavens?.engine?.dispose?.());
  await ctx.close();
  await browser.close();
  server.close();

  const manifest = {
    schema_version: 'leda-sky-dispatch.mobile-ux-manifest.v1',
    captured_at_utc: new Date().toISOString(),
    mp4_path: 'captures/mobile_phone_ux_screen.mp4',
    resolution: '1080x2340',
    viewport: VIEWPORT,
    device_scale_factor: DEVICE_SCALE_FACTOR,
    fps: FPS,
    frame_count: TOTAL_FRAMES,
    duration_sec: Number((TOTAL_FRAMES / FPS).toFixed(4)),
    file_size_bytes: fileSizeBytes,
    preset: PRESET,
    observer: OBSERVER,
    start_iso: START_ISO,
    sheet_panel: sheetPanel,
    avg_render_ms: Number((totalRenderMs / TOTAL_FRAMES).toFixed(2)),
    avg_screenshot_ms: Number((totalShotMs / TOTAL_FRAMES).toFixed(2)),
    elapsed_sec: Number(elapsedSec.toFixed(2)),
    setup_info: setupInfo,
    phase_logs: phaseLogs,
    qa_frames: Array.from(QA_FRAMES.entries()).map(([frame, file]) => ({ frame, sec: Number((frame / FPS).toFixed(3)), path: `captures/qa/${file}` })),
    console_errors: consoleErrors,
    console_warnings: consoleWarnings.slice(0, 20),
  };
  const manifestPath = path.join(capturesDir, 'mobile_ux_manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  console.log(`[DONE ${elapsedSec.toFixed(1)}s] ${outMp4} (${(fileSizeBytes / 1024).toFixed(0)} KB, ${TOTAL_FRAMES}f @ ${FPS}fps, errs=${consoleErrors.length})`);
  console.log('Phase logs:', JSON.stringify(phaseLogs, null, 2));
})().catch(err => {
  console.error(err);
  process.exit(1);
});
