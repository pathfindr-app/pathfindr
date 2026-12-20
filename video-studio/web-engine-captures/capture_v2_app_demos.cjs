#!/usr/bin/env node
/**
 * Pathfindr Celestial Story Studio — V2 Real Interactive /heavens/ App Demo Library
 * =================================================================================
 * Captures authentic, astronomically accurate Mobile UI (real top bar + interactive tap
 * ripple clicking & highlighting the exact constellation/mode/skin) AND Desktop Web App
 * showcases (sunlit editorial parchment framing the live desktop Pathfindr studio).
 *
 * Output:
 *   video-studio/web-engine-captures/v2-app-demos/<id>.mp4  (1080x1920 @ 24fps H.264)
 *   video-studio/web-engine-captures/v2-app-demos/phone_screens/<id>_screen.mp4 (780x1688 for Blender 3D phone rig!)
 *   video-studio/web-engine-captures/v2-app-demos/qa/sheet_<id>.png (4-frame QA strip)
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
  const candidates = [...extra];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return name;
}

const { chromium } = resolvePlaywright();

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT_DIR, 'video-studio', 'web-engine-captures', 'v2-app-demos');
const PHONE_DIR = path.join(OUT_DIR, 'phone_screens');
const QA_DIR = path.join(OUT_DIR, 'qa');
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
const FRAMES = 96; // 4.00s @ 24fps — crisp, fast capture for all 18 real interactive app demos

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(PHONE_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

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

function easeInOutSine(t) {
  t = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

// Native ?studioRender=1 in heavens/src/app.js handles modal/promo suppression & header padding cleanly.
// Inject ONLY the studio tap ripple and live status pill styling here.
const CLEAN_UI_CSS = `
  #v2-tap-ring {
    position: fixed;
    z-index: 99999;
    pointer-events: none;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    border: 2.5px solid rgba(246, 204, 98, 0.95);
    background: radial-gradient(circle, rgba(246, 204, 98, 0.36) 0%, rgba(246, 204, 98, 0.0) 70%);
    box-shadow: 0 0 18px rgba(246, 204, 98, 0.55);
    transform: translate(-50%, -50%) scale(0.4);
    opacity: 0;
  }
  #v2-live-pill {
    position: fixed;
    left: 50%;
    bottom: 66px;
    transform: translateX(-50%);
    z-index: 99998;
    pointer-events: none;
    padding: 8px 18px;
    border-radius: 999px;
    background: rgba(14, 20, 32, 0.84);
    border: 1.5px solid rgba(218, 186, 114, 0.85);
    color: #F6E9CE;
    font-family: 'EB Garamond', Georgia, serif;
    font-size: 15px;
    letter-spacing: 0.08em;
    white-space: nowrap;
    box-shadow: 0 6px 22px rgba(0,0,0,0.28);
    opacity: 0;
  }
`;

const PAGE_HELPERS = `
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
    return { offsetMin: estMin + err / degPerMin, degPerMin };
  };
  window.__dismissPopups = function() {
    window.__heavens?.closeOnboarding?.();
    document.querySelectorAll('.pf-consent-root, #pathfindr-consent-modal, #loading-veil, [id*="onboarding"], [class*="onboarding"]').forEach(el => el.remove());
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
    if (!document.getElementById('v2-tap-ring')) {
      const r = document.createElement('div'); r.id = 'v2-tap-ring'; document.body.appendChild(r);
    }
    if (!document.getElementById('v2-live-pill')) {
      const p = document.createElement('div'); p.id = 'v2-live-pill'; document.body.appendChild(p);
    }
  };
  window.__setTapVisual = function(xPct, yPct, tapProgress, pillText, pillAlpha) {
    const r = document.getElementById('v2-tap-ring');
    const p = document.getElementById('v2-live-pill');
    if (r) {
      r.style.left = xPct + '%';
      r.style.top = yPct + '%';
      if (tapProgress <= 0 || tapProgress >= 1) {
        r.style.opacity = '0';
      } else {
        const sc = 0.55 + tapProgress * 1.15;
        const op = Math.sin(tapProgress * Math.PI);
        r.style.transform = 'translate(-50%, -50%) scale(' + sc.toFixed(3) + ')';
        r.style.opacity = op.toFixed(3);
      }
    }
    if (p) {
      p.textContent = pillText || '';
      p.style.opacity = (pillText ? pillAlpha : 0).toFixed(3);
    }
  };
`;

const LOCS = {
  maui:     { id: 'maui',     label: 'Maui, Hawaii',    locationName: 'MAUI',     titleLocation: 'MAUI',     latDeg: 20.7984,  lonDeg: -156.3319, tzOffsetStr: '-10:00', tzLabel: 'HST' },
  athens:   { id: 'athens',   label: 'Athens, Greece',  locationName: 'ATHENS',   titleLocation: 'ATHENS',   latDeg: 37.9838,  lonDeg: 23.7275,   tzOffsetStr: '+02:00', tzLabel: 'EET' },
  delphi:   { id: 'delphi',   label: 'Delphi, Greece',  locationName: 'DELPHI',   titleLocation: 'DELPHI',   latDeg: 38.4824,  lonDeg: 22.5010,   tzOffsetStr: '+02:00', tzLabel: 'EET' },
  florence: { id: 'florence', label: 'Florence, Italy', locationName: 'FLORENCE', titleLocation: 'FLORENCE', latDeg: 43.7696,  lonDeg: 11.2558,   tzOffsetStr: '+01:00', tzLabel: 'CET' },
  giza:     { id: 'giza',     label: 'Giza, Egypt',     locationName: 'GIZA',     titleLocation: 'GIZA',     latDeg: 29.9792,  lonDeg: 31.1342,   tzOffsetStr: '+02:00', tzLabel: 'EET' },
  cusco:    { id: 'cusco',    label: 'Cusco, Peru',     locationName: 'CUSCO',    titleLocation: 'CUSCO',    latDeg: -13.5319, lonDeg: -71.9675,  tzOffsetStr: '-05:00', tzLabel: 'PET' },
  varanasi: { id: 'varanasi', label: 'Varanasi, India', locationName: 'VARANASI', titleLocation: 'VARANASI', latDeg: 25.3176,  lonDeg: 82.9739,   tzOffsetStr: '+05:30', tzLabel: 'IST' },
  babylon:  { id: 'babylon',  label: 'Babylon, Iraq',   locationName: 'BABYLON',  titleLocation: 'BABYLON',  latDeg: 32.5422,  lonDeg: 44.4211,   tzOffsetStr: '+03:00', tzLabel: 'AST' },
  hven:     { id: 'hven',     label: 'Hven, Denmark',   locationName: 'HVEN',     titleLocation: 'HVEN',     latDeg: 55.9070,  lonDeg: 12.6960,   tzOffsetStr: '+01:00', tzLabel: 'CET' },
};

// Mobile interactive spotlight spec: starts looking at sky, golden tap clicks constellation at t=0.20, isolates & highlights it with smooth orbit!
function makeMobileClickSpotlight({ id, preset, location, targets, badge, lstStart, lstSpan = 10, azStart = -16, azSpan = 18, distStart = 1.65, distEnd = 1.38, savePhone = false }) {
  return {
    id, kind: 'mobile', savePhone, preset,
    url: (port) => `http://127.0.0.1:${port}/heavens/?studioRender=1&studioSafeTop=${savePhone ? 34 : 12}&skipIntro=1&qa_no_consent=1&preset=${preset}&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: CLEAN_UI_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS });
      await page.evaluate(({ preset, location, lstStart, azStart, distStart }) => {
        window.__dismissPopups();
        const h = window.__heavens;
        h.engine.stop();
        if (location) h.applyLocalLocation(location);
        h.setPreset(preset, true);
        h.clearIsolation();
        h.engine.clearSkyDemo();
        h.engine.setPlanetsSuppressed?.(false);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        h.engine.setGuidedConstellationVeil('off');
        const cal = window.__computeOffsetForLst(lstStart, 0);
        window.__bMin = cal.offsetMin; window.__dpm = cal.degPerMin;
        h.setOffsetMinutes(window.__bMin, false);
        h.setCameraMode('macro3q', true);
        h.engine.setMacroOrbit(azStart, 12, distStart);
        window.__clicked = false;
        h.engine.renderOnce(1/24);
      }, { preset, location, lstStart, azStart, distStart });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      const az = azStart + e * azSpan;
      const dist = distStart + e * (distEnd - distStart);
      const tapP = (t >= 0.14 && t <= 0.34) ? (t - 0.14) / 0.20 : 0;
      const pillA = t < 0.24 ? 0 : Math.min(1, (t - 0.24) / 0.12);
      await page.evaluate(({ t, lstSpan, az, dist, tapP, pillA, targets, badge }) => {
        const h = window.__heavens;
        if (t >= 0.22 && !window.__clicked) {
          window.__clicked = true;
          h.engine.focus.setDimLevel(0.42);
          h.engine.setGuidedConstellationVeil('spotlight');
          h.isolate(targets, true);
        }
        h.engine.setRakingLightOffset(-18 + t * 36, 4);
        h.engine.setMacroOrbit(az, 10 + Math.sin(t * Math.PI) * 4, dist);
        h.setOffsetMinutes(window.__bMin + (t * lstSpan) / window.__dpm, false);
        window.__setTapVisual(50, 48, tapP, badge, pillA);
        h.engine.renderOnce(1/24);
      }, { t, lstSpan, az, dist, tapP, pillA, targets, badge });
    },
  };
}

function makeMobileModeOrSkin({ id, modeType, preset, presets, location, targets, badge, lstStart, lstSpan = 16, savePhone = true }) {
  return {
    id, kind: 'mobile', savePhone, preset: preset || presets[0],
    url: (port) => `http://127.0.0.1:${port}/heavens/?studioRender=1&studioSafeTop=${savePhone ? 34 : 12}&skipIntro=1&qa_no_consent=1&preset=${preset || presets[0]}&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: CLEAN_UI_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS });
      await page.evaluate(({ modeType, preset, presets, location, targets, lstStart }) => {
        window.__dismissPopups();
        const h = window.__heavens;
        h.engine.stop();
        if (location) h.applyLocalLocation(location);
        h.setPreset(preset || presets[0], true);
        const cal = window.__computeOffsetForLst(lstStart, 0);
        window.__bMin = cal.offsetMin; window.__dpm = cal.degPerMin;
        h.setOffsetMinutes(window.__bMin, false);
        if (modeType === 'skins') {
          h.engine.setSkyVeilMode('figures', { immediate: true });
          h.engine.setGuidedConstellationVeil('spotlight');
          h.isolate(targets || 'Orion', true);
          h.setCameraMode('macro3q', true);
          h.engine.setMacroOrbit(-14, 11, 1.44);
          window.__stage = 0;
        } else if (modeType === 'birth') {
          h.setCameraMode('zenith', true);
          h.engine.setSkyVeilMode('stars', { immediate: true });
          h.setZoom(1.0);
          window.__switched = false;
        } else if (modeType === 'compass') {
          h.setCameraMode('zenith', true);
          h.engine.setSkyVeilMode('figures', { immediate: true });
          h.setZoom(1.0);
          h.engine.setSkyDemo({
            mode: 'aspect', aspectName: 'Live Compass', angleDeg: 62, lonADeg: 220, lonBDeg: 282,
            tone: 'gold', showRimHighlight: true, sweepDurationSec: 4.0, animateSweep: true, dimBackground: false, immediate: true, paused: false,
          });
          h.engine.setSkyDemoElapsed(0.2);
        } else if (modeType === 'solstice') {
          h.setCameraMode('zenith', true);
          h.engine.setSkyVeilMode('figures', { immediate: true });
          h.engine.setPlanetsSuppressed?.(false);
          h.setZoom(1.0);
          h.engine.setSkyDemo({
            mode: 'houses', ascLonDeg: 270, showRimHighlight: true, dimBackground: false, immediate: true, paused: false,
          });
        } else if (modeType === 'tarot3d') {
          h.setCameraMode('zenith', true);
          h.engine.setSkyVeilMode('figures', { immediate: true });
          h.isolate(['Orion', 'Taurus'], true);
          window.__entered3d = false;
        }
        h.engine.renderOnce(1/24);
      }, { modeType, preset, presets, location, targets, lstStart });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      await page.evaluate(({ t, e, modeType, presets, lstSpan, badge }) => {
        const h = window.__heavens;
        h.engine.setRakingLightOffset(-20 + e * 40, 4);
        h.setOffsetMinutes(window.__bMin + (t * lstSpan) / window.__dpm, false);
        if (modeType === 'skins') {
          const st = t < 0.25 ? 0 : (t < 0.50 ? 1 : (t < 0.75 ? 2 : 3));
          if (st !== window.__stage) { window.__stage = st; h.setPreset(presets[st], false); }
          h.engine.setMacroOrbit(-16 + e * 28, 10 + Math.sin(t * Math.PI) * 4, 1.46 - e * 0.14);
          const names = ['ARCHIVAL 1850', 'ROSE AMETHYST', 'CELESTIAL EMERALD', 'GILDED OBSIDIAN'];
          window.__setTapVisual(42, 6, (t % 0.25) < 0.08 ? (t % 0.25) / 0.08 : 0, 'SKIN · ' + names[st], 0.95);
        } else if (modeType === 'birth') {
          const tapP = (t >= 0.22 && t <= 0.40) ? (t - 0.22) / 0.18 : 0;
          if (t >= 0.30 && !window.__switched) {
            window.__switched = true;
            h.setMode('birth', { immediate: true });
            h.engine.setSkyDemo({ mode: 'houses', ascLonDeg: 145, showRimHighlight: true, dimBackground: false, immediate: true, paused: false });
          }
          window.__setTapVisual(28, 5, tapP, t >= 0.30 ? 'BIRTH SKY · 12 HOUSES LIVE' : 'TONIGHT · LIVE SKY', 0.95);
        } else if (modeType === 'compass') {
          h.setBearing?.(e * 48);
          window.__setTapVisual(62, 5, (t >= 0.12 && t <= 0.30) ? (t - 0.12) / 0.18 : 0, badge, Math.min(1, t * 4));
        } else if (modeType === 'solstice') {
          window.__setTapVisual(50, 50, (t >= 0.15 && t <= 0.32) ? (t - 0.15) / 0.17 : 0, badge, Math.min(1, t * 4));
        } else if (modeType === 'tarot3d') {
          const tapP = (t >= 0.24 && t <= 0.40) ? (t - 0.24) / 0.16 : 0;
          if (t >= 0.34 && !window.__entered3d) {
            window.__entered3d = true;
            h.setCameraMode('macro3q', true);
            h.setPreset('GILDED_OBSIDIAN', false);
          }
          if (window.__entered3d) {
            const u = (t - 0.34) / 0.66;
            h.engine.setMacroOrbit(-18 + u * 26, 9 + u * 6, 1.50 - u * 0.20);
          }
          window.__setTapVisual(50, 52, tapP, t >= 0.34 ? '3D RELIEF SKY EXPLORER' : 'TAROT · SKY PLATE', 0.95);
        }
        h.engine.renderOnce(1/24);
      }, { t, e, modeType, presets, lstSpan, badge });
    },
  };
}

function makeDesktopShowcase({ id, preset, presets, location, targets, modeType = 'spotlight', badge, lstStart, lstSpan = 14 }) {
  return {
    id, kind: 'desktop', preset: preset || presets[0],
    url: (port) => `http://127.0.0.1:${port}/heavens/?studioRender=1&skipIntro=1&qa_no_consent=1&preset=${preset || presets[0]}&mode=local&play=0`,
    setup: async (page) => {
      await page.addStyleTag({ content: CLEAN_UI_CSS });
      await page.addScriptTag({ content: PAGE_HELPERS });
      await page.evaluate(({ modeType, preset, presets, location, targets, lstStart }) => {
        window.__dismissPopups();
        const h = window.__heavens;
        h.engine.stop();
        if (location) h.applyLocalLocation(location);
        h.setPreset(preset || presets[0], true);
        const cal = window.__computeOffsetForLst(lstStart, 0);
        window.__bMin = cal.offsetMin; window.__dpm = cal.degPerMin;
        h.setOffsetMinutes(window.__bMin, false);
        h.engine.setSkyVeilMode('figures', { immediate: true });
        if (modeType === 'spotlight' || modeType === 'skins') {
          h.engine.setGuidedConstellationVeil('spotlight');
          h.isolate(targets, true);
          h.setCameraMode('macro3q', true);
          h.engine.setMacroOrbit(-14, 11, 1.48);
          window.__stage = 0;
        } else if (modeType === 'birth') {
          h.setCameraMode('zenith', true);
          h.setMode('birth', { immediate: true });
          h.engine.setSkyDemo({ mode: 'houses', ascLonDeg: 112, showRimHighlight: true, dimBackground: false, immediate: true, paused: false });
        } else if (modeType === 'compass') {
          h.setCameraMode('zenith', true);
          h.engine.setSkyDemo({
            mode: 'aspect', aspectName: 'Live Compass', angleDeg: 64, lonADeg: 225, lonBDeg: 289,
            tone: 'gold', showRimHighlight: true, sweepDurationSec: 4.0, animateSweep: true, dimBackground: false, immediate: true, paused: false,
          });
        }
        h.engine.renderOnce(1/24);
      }, { modeType, preset, presets, location, targets, lstStart });
    },
    step: async (page, i, total) => {
      const t = i / (total - 1);
      const e = easeInOutSine(t);
      await page.evaluate(({ t, e, modeType, presets, lstSpan, badge }) => {
        const h = window.__heavens;
        h.engine.setRakingLightOffset(-20 + e * 40, 4);
        h.setOffsetMinutes(window.__bMin + (t * lstSpan) / window.__dpm, false);
        if (modeType === 'skins') {
          const st = t < 0.33 ? 0 : (t < 0.66 ? 1 : 2);
          if (st !== window.__stage) { window.__stage = st; h.setPreset(presets[st], false); }
          h.engine.setMacroOrbit(-16 + e * 24, 10 + Math.sin(t * Math.PI) * 4, 1.50 - e * 0.14);
        } else if (modeType === 'spotlight') {
          h.engine.setMacroOrbit(-14 + e * 20, 10 + Math.sin(t * Math.PI) * 4, 1.48 - e * 0.12);
        }
        window.__setTapVisual(50, 48, (t >= 0.18 && t <= 0.34) ? (t - 0.18) / 0.16 : 0, badge, Math.min(1, t * 4));
        h.engine.renderOnce(1/24);
      }, { t, e, modeType, presets, lstSpan, badge });
    },
  };
}

const SPECS = [
  // 14 Mobile Interactive App Demos (savePhone=true exports 780x1688 raw screen for Blender 3D iPhone!)
  makeMobileClickSpotlight({ id: 'mobile_rose_andromeda_cassiopeia', preset: 'ROSE_AMETHYST', location: LOCS.florence, targets: ['Cassiopeia', 'Andromeda'], badge: 'CASSIOPEIA & ANDROMEDA · LIVE SKY', lstStart: 6.0, distStart: 2.02, distEnd: 1.78, savePhone: true }),
  makeMobileClickSpotlight({ id: 'mobile_archival_orion_click', preset: 'ASA_SMITH_1850', location: LOCS.giza, targets: 'Orion', badge: 'ORION · REAL HYG STARS', lstStart: 79.0, distStart: 1.45, distEnd: 1.24, savePhone: true }),
  makeMobileClickSpotlight({ id: 'mobile_emerald_taurus_pleiades', preset: 'CELESTIAL_EMERALD', location: LOCS.maui, targets: 'Taurus', badge: 'TAURUS & PLEIADES · LIVE', lstStart: 55.0, distStart: 1.50, distEnd: 1.28, savePhone: false }),
  makeMobileClickSpotlight({ id: 'mobile_rose_virgo_spica', preset: 'ROSE_AMETHYST', location: LOCS.athens, targets: 'Virgo', badge: 'VIRGO & SPICA · LIVE SKY', lstStart: 196.0, distStart: 1.88, distEnd: 1.66, savePhone: false }),
  makeMobileClickSpotlight({ id: 'mobile_rose_delphinus_delphi', preset: 'ROSE_AMETHYST', location: LOCS.delphi, targets: 'Delphinus', badge: 'DELPHINUS OVER DELPHI · 38.5°N', lstStart: 308.0, distStart: 1.68, distEnd: 1.46, savePhone: false }),
  makeMobileClickSpotlight({ id: 'mobile_emerald_pisces_babylon', preset: 'CELESTIAL_EMERALD', location: LOCS.babylon, targets: 'Pisces', badge: 'PISCES OVER BABYLON · LIVE', lstStart: 8.0, distStart: 1.72, distEnd: 1.50, savePhone: false }),
  makeMobileClickSpotlight({ id: 'mobile_archival_leo_varanasi', preset: 'ASA_SMITH_1850', location: LOCS.varanasi, targets: 'Leo', badge: 'LEO · SIDEREAL SKY OVER VARANASI', lstStart: 156.0, distStart: 1.56, distEnd: 1.36, savePhone: false }),
  makeMobileClickSpotlight({ id: 'mobile_sky_scorpius_cusco', preset: 'CELESTIAL_SKY', location: LOCS.cusco, targets: 'Scorpius', badge: 'SCORPIUS & SOUTHERN MILKY WAY', lstStart: 250.0, distStart: 1.60, distEnd: 1.38, savePhone: false }),
  makeMobileClickSpotlight({ id: 'mobile_sky_draco_thuban', preset: 'CELESTIAL_SKY', location: LOCS.giza, targets: ['Draco', 'Ursa Minor'], badge: 'DRACO & THUBAN · POLE STAR AXIS', lstStart: 210.0, distStart: 1.85, distEnd: 1.62, savePhone: false }),
  makeMobileModeOrSkin({ id: 'mobile_sun_solstice_ecliptic', modeType: 'solstice', preset: 'ARCHIVAL_SUN', location: LOCS.athens, badge: 'SOLAR ECLIPTIC · 12 HOUSES', lstStart: 270.0, savePhone: false }),
  makeMobileModeOrSkin({ id: 'mobile_dune_birth_sky_switch', modeType: 'birth', preset: 'GILDED_OBSIDIAN', location: LOCS.babylon, badge: 'BIRTH SKY · LIVE EXPLORER', lstStart: 278.0, savePhone: true }),
  makeMobileModeOrSkin({ id: 'mobile_skin_switcher_tour', modeType: 'skins', presets: ['ASA_SMITH_1850', 'ROSE_AMETHYST', 'CELESTIAL_EMERALD', 'GILDED_OBSIDIAN'], location: LOCS.maui, targets: 'Orion', badge: 'PATHFINDR SKINS', lstStart: 79.0, savePhone: true }),
  makeMobileModeOrSkin({ id: 'mobile_sky_lunar_compass', modeType: 'compass', preset: 'CELESTIAL_SKY', location: LOCS.maui, badge: 'INTERACTIVE STAR COMPASS · LIVE', lstStart: 264.0, savePhone: true }),
  makeMobileModeOrSkin({ id: 'mobile_tarot_to_3d_explorer', modeType: 'tarot3d', preset: 'DUNE_TAROT', location: LOCS.maui, badge: 'TAROT → 3D SKY', lstStart: 79.0, savePhone: true }),

  // 4 Desktop Web App Interactive Showcases
  makeDesktopShowcase({ id: 'desktop_archival_orion_studio', preset: 'ASA_SMITH_1850', location: LOCS.giza, targets: 'Orion', modeType: 'spotlight', badge: 'PATHFINDR DESKTOP · ORION SPOTLIGHT', lstStart: 79.0 }),
  makeDesktopShowcase({ id: 'desktop_rose_andromeda_skins', presets: ['ROSE_AMETHYST', 'CELESTIAL_EMERALD', 'ARCHIVAL_SUN'], location: LOCS.florence, targets: ['Cassiopeia', 'Andromeda'], modeType: 'skins', badge: 'PATHFINDR DESKTOP · LIVE SKINS', lstStart: 6.0 }),
  makeDesktopShowcase({ id: 'desktop_obsidian_birth_toggle', preset: 'GILDED_OBSIDIAN', location: LOCS.hven, modeType: 'birth', badge: 'PATHFINDR DESKTOP · BIRTH SKY & PLANETS', lstStart: 24.0 }),
  makeDesktopShowcase({ id: 'desktop_sky_compass_explorer', preset: 'CELESTIAL_SKY', location: LOCS.maui, modeType: 'compass', badge: 'PATHFINDR DESKTOP · LIVE STAR COMPASS', lstStart: 264.0 }),
];

function encodeMobile(framesDir, outMp4, phoneOutMp4) {
  // 1) Raw 1080x1920 phone screen MP4 (exact 9:16 for Blender 3D iPhone mockup!)
  if (phoneOutMp4) {
    spawnSync(FFMPEG, [
      '-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS),
      '-i', path.join(framesDir, 'frame_%04d.jpg'),
      '-vf', 'scale=1080:1920,format=yuv420p',
      '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-movflags', '+faststart', phoneOutMp4,
    ], { stdio: 'inherit' });
  }
  // 2) Full 1080x1920 9:16 crisp mobile app MP4 (100% uncropped top bar + sky!)
  spawnSync(FFMPEG, [
    '-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS),
    '-i', path.join(framesDir, 'frame_%04d.jpg'),
    '-vf', 'scale=1080:1920,format=yuv420p',
    '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-movflags', '+faststart', outMp4,
  ], { stdio: 'inherit' });
}

function encodeDesktopInVerticalEditorialFrame(framesDir, outMp4) {
  // Full-frame 1080x1920 editorial composition:
  //   - Upper panel (y=108..764): full uncropped 16:10 desktop studio window (1036x648 + 4px brass border)
  //   - Lower panel (y=796..1796): clean center starfield macro crop (1040x880 from x=460,y=160 of 1920x1200,
  //     zero top-left HUD cropping and zero 25-35% bottom cream void!)
  const vf = [
    "color=c=#FAF3E6:s=1080x1920:r=24:d=4.0[bg]",
    "[0:v]scale=1036:648:flags=lanczos,pad=1044:656:4:4:color=#C9A65E[win]",
    "[0:v]crop=1000:860:520:200,scale=1036:992:flags=lanczos,pad=1044:1000:4:4:color=#C9A65E[zoom]",
    "[bg][win]overlay=(W-w)/2:108[tmp1]",
    "[tmp1][zoom]overlay=(W-w)/2:796,format=yuv420p[vout]",
  ].join(';');
  const res = spawnSync(FFMPEG, [
    '-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS),
    '-i', path.join(framesDir, 'frame_%04d.jpg'),
    '-filter_complex', vf, '-map', '[vout]',
    '-t', '4.0', '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-movflags', '+faststart', outMp4,
  ], { stdio: 'inherit' });
  if (res.status !== 0) throw new Error(`FFmpeg desktop encode failed (${res.status})`);
}

function makeSheet(outMp4, outSheet) {
  const ts = [0.2, 1.3, 2.5, 3.7];
  const tmp = [];
  for (let k = 0; k < 4; k++) {
    const p = path.join(QA_DIR, `_t_${path.basename(outMp4)}_${k}.png`);
    spawnSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(ts[k]), '-i', outMp4, '-vframes', '1', p]);
    tmp.push(p);
  }
  spawnSync(FFMPEG, [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', tmp[0], '-i', tmp[1], '-i', tmp[2], '-i', tmp[3],
    '-filter_complex', '[0:v]scale=270:480[a];[1:v]scale=270:480[b];[2:v]scale=270:480[c];[3:v]scale=270:480[d];[a][b][c][d]hstack=inputs=4[out]',
    '-map', '[out]', outSheet,
  ]);
  tmp.forEach(p => fs.existsSync(p) && fs.unlinkSync(p));
}

async function runOne(spec, browser, port, force = false) {
  const outMp4 = path.join(OUT_DIR, `${spec.id}.mp4`);
  const phoneMp4 = spec.savePhone ? path.join(PHONE_DIR, `${spec.id}_screen.mp4`) : null;
  const sheetPng = path.join(QA_DIR, `sheet_${spec.id}.png`);
  if (!force && fs.existsSync(outMp4) && fs.statSync(outMp4).size > 200000 && (!phoneMp4 || fs.existsSync(phoneMp4))) {
    console.log(`[SKIP EXISTS] ${spec.id}`);
    return;
  }
  const t0 = Date.now();
  console.log(`[CAPTURE] ${spec.id} (${spec.kind}, studioRender=1)...`);
  const vp = spec.kind === 'mobile'
    ? { viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 };
  const ctx = await browser.newContext(vp);
  const page = await ctx.newPage();
  await page.goto(spec.url(port), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__heavens && window.__heavens.engine && window.__heavens.isStudioRender === true), { timeout: 25000 });
  await page.waitForTimeout(900);
  await spec.setup(page);
  await page.waitForTimeout(250);

  // Verify native ?studioRender=1 suppressed all promo banners and onboarding modals
  const audit = await page.evaluate(() => {
    window.__dismissPopups();
    const dune = document.getElementById('dune-showing-bar');
    const duneVis = dune ? (getComputedStyle(dune).display !== 'none' && !dune.hidden) : false;
    const crown = document.getElementById('mobile-crown');
    const crownRect = crown ? crown.getBoundingClientRect() : null;
    return {
      isStudioRender: Boolean(window.__heavens?.isStudioRender),
      duneBannerVisible: duneVis,
      crownLeft: crownRect ? Math.round(crownRect.left) : null,
      crownTop: crownRect ? Math.round(crownRect.top) : null,
    };
  });
  console.log(`  [AUDIT ${spec.id}]`, JSON.stringify(audit));
  if (audit.duneBannerVisible) {
    throw new Error(`Studio render QA failed: #dune-showing-bar still visible on ${spec.id}`);
  }
  const fDir = path.join(OUT_DIR, `_f_${spec.id}`);
  fs.rmSync(fDir, { recursive: true, force: true });
  fs.mkdirSync(fDir, { recursive: true });
  for (let i = 0; i < FRAMES; i++) {
    await spec.step(page, i, FRAMES);
    await page.screenshot({ path: path.join(fDir, `frame_${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
  }
  if (spec.kind === 'mobile') {
    encodeMobile(fDir, outMp4, phoneMp4);
  } else {
    encodeDesktopInVerticalEditorialFrame(fDir, outMp4);
  }
  makeSheet(outMp4, sheetPng);
  fs.rmSync(fDir, { recursive: true, force: true });
  await page.evaluate(() => window.__heavens?.engine?.dispose?.());
  await ctx.close();
  console.log(`  [DONE ${((Date.now() - t0) / 1000).toFixed(1)}s] ${spec.id}.mp4`);
}

(async () => {
  const { server, port } = await startServer();
  const glArgs = process.platform === 'win32'
    ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'];
  const launchOpts = { headless: true, args: glArgs };
  if (CHROME_EXEC) launchOpts.executablePath = CHROME_EXEC;
  const browser = await chromium.launch(launchOpts);
  const onlyArg = process.argv.find(a => a.startsWith('--only='));
  const force = process.argv.includes('--force');
  const wanted = onlyArg ? new Set(onlyArg.slice(7).split(',').map(s => s.trim()).filter(Boolean)) : null;
  for (const spec of SPECS) {
    if (wanted && !wanted.has(spec.id)) continue;
    await runOne(spec, browser, port, force);
  }
  await browser.close();
  server.close();
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(SPECS.map(s => ({ id: s.id, kind: s.kind, preset: s.preset, savePhone: !!s.savePhone })), null, 2));
  console.log('ALL V2 APP DEMOS COMPLETE!');
})().catch(e => { console.error(e); process.exit(1); });
