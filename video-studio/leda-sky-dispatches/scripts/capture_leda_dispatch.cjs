#!/usr/bin/env node
/**
 * Leda Sky Dispatches — Reusable Deterministic 24fps Live /heavens/ Capturer
 * ==========================================================================
 * Captures astronomically accurate, high-resolution 1080x1080 live WebGL footage
 * from `/heavens/?studioRender=1&clean=1` for every live beat in a Dispatch's
 * `dispatch.json`, locked strictly to `audio/word_timestamps.json` beat durations
 * when available.
 *
 * Outputs (under <episode_dir>/captures/):
 *   - map_beats/<beat_id>.mp4    (1080x1080 @ 24fps H.264 yuv420p, CRF 16, +faststart)
 *   - qa/<beat_id>_start.png     (first frame audit PNG)
 *   - qa/<beat_id>_mid.png       (midpoint audit PNG)
 *   - qa/<beat_id>_end.png       (final frame audit PNG)
 *   - capture_manifest.json      (exact measured screen coords, bounds, timings, audits)
 *
 * Usage:
 *   node video-studio/leda-sky-dispatches/scripts/capture_leda_dispatch.cjs
 *   node video-studio/leda-sky-dispatches/scripts/capture_leda_dispatch.cjs --episode=2026-12-20_winter-solstice-tonight --force
 *   node video-studio/leda-sky-dispatches/scripts/capture_leda_dispatch.cjs --only=b04_moon,b07_jupiter_late --force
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
const VIEWPORT = { width: 1080, height: 1080 };
const SHEET_DISC_R_M = 0.1650;
const SHEET_DISC_CX_M = 0.0;
const SHEET_DISC_CY_M = 0.0270;
const STAGE_DISC_SCALE = SHEET_DISC_R_M / 0.1710;
const STAGE_DISC_VISUAL_R = 0.218 * STAGE_DISC_SCALE;
const STAGE_BOTTOM_BREATH_Y = -0.008 * STAGE_DISC_SCALE;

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

function easeInOutQuint(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function clampAperturePan(panX, panY, zoom) {
  const z = Math.max(1.0, Math.min(2.6, zoom));
  if (z <= 1.0001) return { panX: 0, panY: 0, maxPan: 0 };
  const maxPan = SHEET_DISC_R_M * (1 - 1 / z) * 0.90;
  const dist = Math.hypot(panX, panY);
  if (dist <= maxPan || dist <= 1e-9) return { panX, panY, maxPan };
  const s = maxPan / dist;
  return { panX: panX * s, panY: panY * s, maxPan };
}

function uvToSafePan(u, v, zoom) {
  return clampAperturePan(u * SHEET_DISC_R_M, v * SHEET_DISC_R_M, zoom);
}

function parseObserver(dispatch) {
  const ref = dispatch.observer_reference || {};
  const iso = ref.local_time_iso || '2026-12-20T20:00:00-10:00';
  const tzMatch = String(iso).match(/([+-]\d{2}:\d{2}|Z)$/);
  const tzOffsetStr = tzMatch ? (tzMatch[1] === 'Z' ? '+00:00' : tzMatch[1]) : '-10:00';
  const rawLabel = String(ref.label || 'Haleakala Summit, Maui, HI').replace(/\s*\(.*?\)\s*/g, '').trim();
  const city = rawLabel.split(',')[0].trim();
  return {
    label: rawLabel,
    locationName: city.toUpperCase(),
    titleLocation: city.toUpperCase(),
    latDeg: Number(ref.lat_deg ?? 20.7097),
    lonDeg: Number(ref.lon_deg ?? -156.2533),
    ianaTz: ref.iana_tz || (tzOffsetStr === '-10:00' ? 'Pacific/Honolulu' : 'America/Chicago'),
    tzOffsetStr,
    tzLabel: ref.tz_label || 'HST',
  };
}

function parseArgs(argv) {
  let episodeArg = '2026-12-20_winter-solstice-tonight';
  let only = null;
  let force = false;
  for (const a of argv) {
    if (a.startsWith('--episode=')) episodeArg = a.slice(10).trim();
    else if (a.startsWith('--only=')) only = new Set(a.slice(7).split(',').map(s => s.trim()).filter(Boolean));
    else if (a === '--force') force = true;
  }
  const epDir = path.isAbsolute(episodeArg)
    ? episodeArg
    : path.join(ROOT_DIR, 'video-studio', 'leda-sky-dispatches', 'episodes', episodeArg);
  return { epDir, only, force };
}

const PURE_MAP_CSS = `
  body.is-studio-render #top-bar,
  body.is-studio-render #bottom-bar,
  body.is-studio-render #fs-control-bar,
  body.is-studio-render #fs-tools-dock,
  body.is-studio-render #fs-floating-panel,
  body.is-studio-render #fs-floating-controls,
  body.is-studio-render #btn-fs-reveal-ui,
  body.is-studio-render #btn-menu,
  body.is-studio-render #desktop-veil-toolbar,
  body.is-studio-render #desktop-theme-dropdown,
  body.is-studio-render #btn-fs-print-shop,
  body.is-studio-render #studio-rail,
  body.is-studio-render #sky-live-clock,
  body.is-studio-render #view-orb-instrument,
  body.is-studio-render #desktop-compass-orb,
  body.is-studio-render #saved-moments-trigger,
  body.is-studio-render #saved-moments-drawer,
  body.is-studio-render #sky-zoom-pill,
  body.is-studio-render #sky-map-legend,
  body.is-studio-render #sky-compass-pill,
  body.is-studio-render #mobile-crown,
  body.is-studio-render #mobile-folio-nav,
  body.is-studio-render #mobile-target-cue,
  body.is-studio-render #mobile-chalk-stage-bar,
  body.is-studio-render #chronometer-bar,
  body.is-studio-render .chronometer-bar,
  body.is-studio-render #focus-tray,
  body.is-studio-render #focus-strip,
  body.is-studio-render .focus-strip,
  body.is-studio-render .stearns-margin,
  body.is-studio-render .sky-live-clock,
  body.is-studio-render .sky-live-compass,
  body.is-studio-render .exit-fullscreen-trigger,
  body.is-studio-render .poster-fs-corner-btn,
  body.is-studio-render #dune-showing-bar,
  body.is-studio-render #sample-birth-banner,
  body.is-studio-render #loading-veil,
  body.is-studio-render .pf-consent-root,
  body.is-studio-render #share-toast {
    display: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
`;

// In-page helper functions for exact coordinate projection and state audits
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

  window.__computeDiscScreenCoords = function(u, v, zoom, panX, panY) {
    const discRM = ${SHEET_DISC_R_M};
    const discCxM = ${SHEET_DISC_CX_M};
    const discCyM = ${SHEET_DISC_CY_M};
    const halfH = ${STAGE_DISC_VISUAL_R};
    const breathY = ${STAGE_BOTTOM_BREATH_Y};
    const invZ = 1.0 / Math.max(0.5, zoom);
    const camCenterX = discCxM + panX;
    const camCenterY = discCyM + breathY * invZ + panY;
    const xM = discCxM + u * discRM;
    const yM = discCyM + v * discRM;
    const normX = 0.5 + (xM - camCenterX) / (2.0 * halfH * invZ);
    const normY = 0.5 - (yM - camCenterY) / (2.0 * halfH * invZ);
    return {
      normX: Number(normX.toFixed(4)),
      normY: Number(normY.toFixed(4)),
      px: Number((normX * ${VIEWPORT.width}).toFixed(1)),
      py: Number((normY * ${VIEWPORT.height}).toFixed(1)),
      inFrame: normX >= 0 && normX <= 1 && normY >= 0 && normY <= 1,
    };
  };

  window.__measureEntities = function(names, zoom, panX, panY, discBounds) {
    const h = window.__heavens;
    const st = h.getSkyState();
    const out = {};
    const planets = st.planets || [];
    const conLabels = st.constellations || st.constellationCentroids || [];
    const starList = st.brightStars || st.stars || [];
    const catCons = (h.catalogs && h.catalogs.meta && h.catalogs.meta.constellations) || [];
    const wantedSet = new Set(names);

    // Exact precessed skyMatrix projection (matching compass-engine.js projectJ2000ToLiveAltAz
    // bit-for-bit, eliminating ~22' raw-J2000 star/constellation reticle drift!)
    const skyMatrixRaw = st.skyMatrix || null;
    const skyMatrixEl = skyMatrixRaw
      ? ((ArrayBuffer.isView(skyMatrixRaw) || Array.isArray(skyMatrixRaw)) ? skyMatrixRaw : skyMatrixRaw.elements)
      : null;
    const projectVecToAltAz = (vec, lstDeg, latDeg) => {
      if (!vec || vec.length < 3) return null;
      const n = Math.hypot(vec[0], vec[1], vec[2]);
      if (!Number.isFinite(n) || n < 1e-12) return null;
      const ux = vec[0] / n, uy = vec[1] / n, uz = vec[2] / n;
      let altDeg, azDeg;
      if (skyMatrixEl && skyMatrixEl.length >= 9) {
        const enuX = skyMatrixEl[0] * ux + skyMatrixEl[3] * uy + skyMatrixEl[6] * uz;
        const enuY = skyMatrixEl[1] * ux + skyMatrixEl[4] * uy + skyMatrixEl[7] * uz;
        const enuZ = skyMatrixEl[2] * ux + skyMatrixEl[5] * uy + skyMatrixEl[8] * uz;
        altDeg = Math.atan2(enuZ, Math.hypot(enuX, enuY)) * 180 / Math.PI;
        azDeg = ((Math.atan2(enuX, enuY) * 180 / Math.PI) % 360 + 360) % 360;
      } else {
        const ra = Math.atan2(uy, ux) * 180 / Math.PI;
        const dec = Math.asin(Math.max(-1, Math.min(1, uz))) * 180 / Math.PI;
        const ha = ((lstDeg - ra) % 360 + 540) % 360 - 180;
        const haR = ha * Math.PI / 180;
        const decR = dec * Math.PI / 180;
        const latR = latDeg * Math.PI / 180;
        const sinAlt = Math.sin(decR) * Math.sin(latR) + Math.cos(decR) * Math.cos(latR) * Math.cos(haR);
        const altR = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
        const cosAlt = Math.max(1e-7, Math.cos(altR));
        const sinAz = -Math.cos(decR) * Math.sin(haR) / cosAlt;
        const cosAz = (Math.sin(decR) - Math.sin(latR) * sinAlt) / (Math.cos(latR) * cosAlt);
        azDeg = ((Math.atan2(sinAz, cosAz) * 180 / Math.PI) + 360) % 360;
        altDeg = altR * 180 / Math.PI;
      }
      const r = Math.tan(((90 - altDeg) * Math.PI / 180) * 0.5);
      const azR = azDeg * Math.PI / 180;
      const u = -r * Math.sin(azR);
      const v = r * Math.cos(azR);
      return { altDeg, azDeg, u, v, r, visible: altDeg >= 0 };
    };

    const lstDeg = st.timeState ? st.timeState.lstDeg : 0;
    const latDeg = st.latDeg != null ? st.latDeg : 41.8781;

    for (const p of planets) {
      if (!wantedSet.has(p.name)) continue;
      const sc = window.__computeDiscScreenCoords(p.u, p.v, zoom, panX, panY);
      out[p.name] = {
        kind: 'body',
        altDeg: Number(p.altDeg.toFixed(2)),
        azDeg: Number(p.azDeg.toFixed(2)),
        discU: Number(p.u.toFixed(4)),
        discV: Number(p.v.toFixed(4)),
        discR: Number(p.r.toFixed(4)),
        aboveHorizon: Boolean(p.visible ?? p.altDeg >= 0),
        ...sc,
      };
    }

    for (const c of catCons) {
      if (!wantedSet.has(c.name) && !wantedSet.has(c.iauCode)) continue;
      if (out[c.name]) continue;
      const vec = c.centroidJ2000 || c.labelVec || c.centroidVec || c.j2000Vec || (c.raDeg != null && c.decDeg != null
        ? [Math.cos(c.decDeg*Math.PI/180)*Math.cos(c.raDeg*Math.PI/180), Math.cos(c.decDeg*Math.PI/180)*Math.sin(c.raDeg*Math.PI/180), Math.sin(c.decDeg*Math.PI/180)]
        : null);
      if (vec) {
        const pr = projectVecToAltAz(vec, lstDeg, latDeg);
        if (pr) {
          const sc = window.__computeDiscScreenCoords(pr.u, pr.v, zoom, panX, panY);
          out[c.name] = {
            kind: 'constellation',
            altDeg: Number(pr.altDeg.toFixed(2)),
            azDeg: Number(pr.azDeg.toFixed(2)),
            discU: Number(pr.u.toFixed(4)),
            discV: Number(pr.v.toFixed(4)),
            discR: Number(pr.r.toFixed(4)),
            aboveHorizon: pr.visible,
            ...sc,
          };
        }
      }
    }

    // Measure requested bright stars from catalog binary vectors (starsVecs / stars.vec) or meta
    const catStars = (h.catalogs && h.catalogs.meta && (h.catalogs.meta.namedStars || h.catalogs.meta.brightStars)) || [];
    const starVecs = (h.catalogs && (h.catalogs.stars?.positions || h.catalogs.starPos || h.catalogs.starVecs || h.catalogs.stars?.pos || h.catalogs.stars?.xyz)) || null;
    for (const s of catStars) {
      const sn = s.name || s.proper;
      if (!sn || !wantedSet.has(sn) || out[sn]) continue;
      let vec = s.j2000Vec || null;
      if (!vec && starVecs && Number.isInteger(s.starIndex)) {
        const i3 = s.starIndex * 3;
        if (i3 + 2 < starVecs.length) {
          vec = [starVecs[i3], starVecs[i3 + 1], starVecs[i3 + 2]];
        }
      }
      if (!vec && h.catalogs && h.catalogs.stars && Array.isArray(h.catalogs.stars) && h.catalogs.stars[s.starIndex]) {
        const stItem = h.catalogs.stars[s.starIndex];
        if (stItem.j2000Vec) vec = stItem.j2000Vec;
        else if (Number.isFinite(stItem.x)) vec = [stItem.x, stItem.y, stItem.z];
      }
      if (vec) {
        const pr = projectVecToAltAz(vec, lstDeg, latDeg);
        if (pr) {
          const sc = window.__computeDiscScreenCoords(pr.u, pr.v, zoom, panX, panY);
          out[sn] = {
            kind: 'star',
            altDeg: Number(pr.altDeg.toFixed(2)),
            azDeg: Number(pr.azDeg.toFixed(2)),
            discU: Number(pr.u.toFixed(4)),
            discV: Number(pr.v.toFixed(4)),
            discR: Number(pr.r.toFixed(4)),
            aboveHorizon: pr.visible,
            ...sc,
          };
        }
      }
    }

    // Measure raw disc center & rim in current viewport for reference
    const b = discBounds || h.getPosterScreenBounds();
    return {
      dateStr: st.dateStr,
      timeStr: st.timeStr,
      tzLabel: st.tzLabel,
      lstDeg: Number(lstDeg.toFixed(3)),
      showSun: Boolean(st.showSun),
      zoom: Number(zoom.toFixed(4)),
      panX: Number(panX.toFixed(5)),
      panY: Number(panY.toFixed(5)),
      discCenterX: Number(b.discCenterX.toFixed(2)),
      discCenterY: Number(b.discCenterY.toFixed(2)),
      discRadiusPx: Number(b.discRadiusPx.toFixed(2)),
      entities: out,
    };
  };

  window.__auditStudioDom = function() {
    const ids = ['#dune-showing-bar', '#sample-birth-banner', '#loading-veil', '#onboarding-overlay', '#heavens-onboarding-overlay', '#guided-tour-overlay', '#top-bar', '#bottom-bar', '#fs-control-bar', '#fs-tools-dock', '#desktop-veil-toolbar', '#desktop-theme-dropdown', '#btn-fs-print-shop', '#studio-rail', '#sky-live-clock', '#view-orb-instrument', '#desktop-compass-orb', '#saved-moments-trigger', '#sky-zoom-pill', '#sky-map-legend', '#mobile-crown', '.pf-consent-root'];
    const visibleModals = [];
    for (const sel of ids) {
      document.querySelectorAll(sel).forEach(el => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01 && r.width > 1 && r.height > 1) {
          visibleModals.push({ sel, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) });
        }
      });
    }
    return {
      isStudioRender: Boolean(window.__heavens && window.__heavens.isStudioRender),
      visibleModals,
      canvasCount: document.querySelectorAll('canvas').length,
      bodyClasses: document.body.className,
    };
  };
`;

function resolveBeatDuration(beat, wordTimestamps) {
  if (wordTimestamps && Array.isArray(wordTimestamps.beat_timings)) {
    const match = wordTimestamps.beat_timings.find(t => t.beat_id === beat.beat_id);
    if (match && Number.isFinite(match.duration_sec) && match.duration_sec > 0) {
      return {
        source: 'word_timestamps.json',
        startSec: Number(match.start_sec),
        endSec: Number(match.end_sec),
        durationSec: Number(match.duration_sec),
      };
    }
  }
  return {
    source: 'dispatch.json',
    startSec: Number(beat.start_sec ?? 0),
    endSec: Number(beat.end_sec ?? beat.duration_sec),
    durationSec: Number(beat.duration_sec),
  };
}

// Lookup known disc UV anchors from truth_receipt.json so we can smoothly center targets
function buildTruthAnchorLookup(truthReceipt, observerId = 'chicago') {
  const map = {};
  const obs = truthReceipt?.observers?.[observerId] || truthReceipt?.observers?.chicago;
  if (!obs) return map;
  for (const list of [obs.planets20Local, obs.stars20Local, obs.constellations20Local]) {
    for (const item of list || []) {
      if (item && item.name && Number.isFinite(item.discU) && Number.isFinite(item.discV)) {
        map[item.name] = { u: item.discU, v: item.discV, altDeg: item.altDeg, azDeg: item.azDeg };
      }
    }
  }
  return map;
}

function getBeatCameraAnchor(beat, truthAnchors) {
  const d = beat.map_directive || {};
  if (beat.beat_id === 'b01_intro' || beat.beat_id === 'b01_hook') {
    return { u: 0.0, v: -0.04 };
  }
  if (beat.beat_id === 'b03_solstitium_arc' || beat.beat_id === 'b03b_solstice_sky_disc') {
    // Haleakala Dec 21 solar noon Sun: alt 45.85 deg S -> u=0.0, v=-0.415
    return { u: 0.0, v: -0.38 };
  }
  if (beat.beat_id === 'b05_haleakala_moon_saturn') {
    // Frame nicely between high East Moon and high SW Saturn
    return { u: 0.05, v: -0.14 };
  }
  if (beat.beat_id === 'b06_orion_sirius') {
    // Pan gently toward eastern horizon (Orion, Taurus, Sirius)
    return { u: -0.52, v: -0.14 };
  }
  if (Number.isFinite(d.target_disc_u) && Number.isFinite(d.target_disc_v)) {
    return { u: d.target_disc_u, v: d.target_disc_v };
  }
  const t = d.target_entity;
  if (t && truthAnchors[t]) {
    return { u: truthAnchors[t].u, v: truthAnchors[t].v };
  }
  return { u: 0, v: 0 };
}

function encodeBeatMp4(framesDir, outMp4) {
  const res = spawnSync(FFMPEG, [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-framerate', String(FPS),
    '-i', path.join(framesDir, 'frame_%04d.jpg'),
    '-vf', 'format=yuv420p',
    '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast',
    '-movflags', '+faststart',
    outMp4,
  ], { stdio: 'inherit' });
  if (res.status !== 0) {
    throw new Error(`FFmpeg failed encoding ${outMp4} (exit ${res.status})`);
  }
}

async function captureBeat({ beat, timing, observer, truthAnchors, browser, port, outDir, qaDir, force }) {
  const d = beat.map_directive || {};
  const preset = d.preset || 'ASA_SMITH_1850';
  const outMp4 = path.join(outDir, `${beat.beat_id}.mp4`);
  const frameCount = Math.ceil(timing.durationSec * FPS) + 1;
  const capturedDurSec = Number((frameCount / FPS).toFixed(4));

  const t0 = Date.now();
  console.log(`\n[CAPTURE] ${beat.beat_id} | preset=${preset} | dur=${timing.durationSec.toFixed(3)}s (${frameCount}f @ 24fps)`);

  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const consoleWarnings = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    else if (msg.type() === 'warning') consoleWarnings.push(msg.text());
  });
  page.on('pageerror', err => consoleErrors.push(`PAGEERROR: ${err.message || String(err)}`));

  const url = `http://127.0.0.1:${port}/heavens/?studioRender=1&clean=1&skipIntro=1&qa_no_consent=1&preset=${encodeURIComponent(preset)}&mode=local&frame=stage&play=0`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__heavens && window.__heavens.engine && window.__heavens.isStudioRender === true), { timeout: 25000 });
  await page.waitForTimeout(750);
  await page.addStyleTag({ content: PURE_MAP_CSS });
  await page.addScriptTag({ content: PAGE_HELPERS });

  const hasSweep = Boolean(d.time_sweep_from_iso && d.time_sweep_to_iso);
  const startIso = hasSweep ? d.time_sweep_from_iso : (d.datetime_local || '2026-12-20T20:00:00-06:00');
  const endIso = hasSweep ? d.time_sweep_to_iso : null;
  const lstSlewMin = Number(d.lst_slew_minutes ?? 0);
  const zStart = Number(d.camera_zoom_start ?? 1.0);
  const zEnd = Number(d.camera_zoom_end ?? 1.0);
  const anchor = getBeatCameraAnchor(beat, truthAnchors);
  const isolateEntities = Array.isArray(d.isolate_entities) ? d.isolate_entities : null;
  const spotlightVeil = Boolean(d.spotlight_veil);
  const layerMode = String(d.layer_mode || 'live').toLowerCase();

  // Setup deterministic observer, preset, date/time, veil, isolation, and layer
  const setupInfo = await page.evaluate(({ observer, preset, startIso, endIso, isolateEntities, spotlightVeil, layerMode, zStart, anchor, beatId }) => {
    const h = window.__heavens;
    h.engine.stop();
    h.setFullScreen(true);
    h.setLayoutMode('stage');
    h.setCameraMode('zenith', true);
    h.applyLocalLocation(observer);
    h.setPreset(preset, true);
    // Keep public sky dispatch completely clean of Rowan's sample natal markers & personal beams
    h.setMyAspectsOnSky(false);
    h.engine.clearSkyDemo();
    h.engine.setPlanetsSuppressed?.(false);
    h.clearIsolation();
    h.engine.setSkyVeilMode('figures', { immediate: true });
    h.engine.setGuidedConstellationVeil('off');

    const startCal = window.__computeOffsetForIso(startIso);
    const endCal = endIso ? window.__computeOffsetForIso(endIso) : null;
    window.__dispStartOff = startCal.offsetMin;
    window.__dispEndOff = endCal ? endCal.offsetMin : null;

    h.setOffsetMinutes(startCal.offsetMin, false);

    if (isolateEntities && isolateEntities.length > 0) {
      h.engine.focus.setDimLevel(0.38);
      if (spotlightVeil) h.engine.setGuidedConstellationVeil('spotlight');
      h.isolate(isolateEntities, true);
    }

    // Clean ecliptic/solstice arc highlight on solstice noon beat (zero fake astrology houses!)
    if ((beatId === 'b02_solstice' || beatId === 'b03_solstitium_arc' || beatId === 'b03b_solstice_sky_disc') && layerMode === 'ecliptic') {
      h.engine.setSkyDemo({
        mode: 'aspect',
        aspectName: 'Winter Solstice · 270°',
        angleDeg: 90,
        lonADeg: 225,
        lonBDeg: 270,
        tone: 'gold',
        showRimHighlight: true,
        sweepDurationSec: 5.5,
        animateSweep: true,
        dimBackground: false,
        immediate: true,
        paused: false,
      });
    }

    const b = h.getPosterScreenBounds();
    const audit = window.__auditStudioDom();
    h.engine.renderOnce(1 / 24);
    return {
      startOff: startCal.offsetMin,
      endOff: endCal ? endCal.offsetMin : null,
      jd0: startCal.jd0,
      bounds: b,
      audit,
    };
  }, { observer, preset, startIso, endIso, isolateEntities, spotlightVeil, layerMode, zStart, anchor, beatId: beat.beat_id });

  if (setupInfo.audit.visibleModals.length > 0) {
    console.warn(`  [WARN] Visible modals/chrome on ${beat.beat_id}:`, JSON.stringify(setupInfo.audit.visibleModals));
  }

  const measureNames = ['Sun', 'Moon', 'Saturn', 'Jupiter', 'Orion', 'Taurus', 'Aldebaran', 'Betelgeuse', 'Rigel', 'Sirius', 'Ursa Minor', 'Polaris'];
  const fDir = path.join(outDir, `_f_${beat.beat_id}`);
  fs.rmSync(fDir, { recursive: true, force: true });
  fs.mkdirSync(fDir, { recursive: true });

  const midIdx = Math.floor((frameCount - 1) / 2);
  const endIdx = frameCount - 1;
  const snapshots = { start: null, mid: null, end: null };
  let totalScreenshotMs = 0;
  let totalRenderMs = 0;

  for (let i = 0; i < frameCount; i++) {
    const t = frameCount > 1 ? i / (frameCount - 1) : 1;
    const e = beat.beat_id === 'b01_hook' ? easeInOutCubic(t) : easeInOutQuint(t);
    const z = zStart + (zEnd - zStart) * e;
    // Scale pan weight softly by zoom progress so zoom=1.0 starts centered and smoothly focuses onto target!
    const panWeight = z <= 1.001 ? 0 : Math.min(1, (z - 1.0) / Math.max(0.25, Math.max(zStart, zEnd) - 1.0));
    const pan = uvToSafePan(anchor.u * panWeight, anchor.v * panWeight, z);
    const offDelta = hasSweep
      ? (setupInfo.endOff - setupInfo.startOff) * e
      : lstSlewMin * e;

    const rRes = await page.evaluate(({ offDelta, z, panX, panY, t, timingDur, hasEclipticDemo, needMeasure, measureNames, bounds }) => {
      const h = window.__heavens;
      const tR0 = performance.now();
      h.setOffsetMinutes(window.__dispStartOff + offDelta, true);
      h.setZoom(z);
      h.setPan(panX, panY);
      if (hasEclipticDemo) {
        h.engine.setSkyDemoElapsed?.(t * timingDur);
      }
      h.engine.renderOnce(1 / 24);
      const renderMs = performance.now() - tR0;
      const measured = needMeasure ? window.__measureEntities(measureNames, z, panX, panY, bounds) : null;
      return { renderMs, measured };
    }, {
      offDelta,
      z,
      panX: pan.panX,
      panY: pan.panY,
      t,
      timingDur: timing.durationSec,
      hasEclipticDemo: (beat.beat_id === 'b02_solstice' || beat.beat_id === 'b03_solstitium_arc' || beat.beat_id === 'b03b_solstice_sky_disc'),
      needMeasure: i === 0 || i === midIdx || i === endIdx,
      measureNames,
      bounds: setupInfo.bounds,
    });

    totalRenderMs += rRes.renderMs;
    if (i === 0) snapshots.start = rRes.measured;
    if (i === midIdx) snapshots.mid = rRes.measured;
    if (i === endIdx) snapshots.end = rRes.measured;

    const tS0 = Date.now();
    const framePath = path.join(fDir, `frame_${String(i).padStart(4, '0')}.jpg`);
    await page.screenshot({ path: framePath, type: 'jpeg', quality: 94 });
    totalScreenshotMs += Date.now() - tS0;

    if (i === 0) fs.copyFileSync(framePath, path.join(qaDir, `${beat.beat_id}_start.jpg`));
    if (i === midIdx) fs.copyFileSync(framePath, path.join(qaDir, `${beat.beat_id}_mid.jpg`));
    if (i === endIdx) fs.copyFileSync(framePath, path.join(qaDir, `${beat.beat_id}_end.jpg`));
  }

  encodeBeatMp4(fDir, outMp4);
  // Extract crisp lossless PNGs at start/mid/end from the actual encoded MP4 for visual QA
  for (const [label, sec] of [['start', 0.05], ['mid', capturedDurSec * 0.5], ['end', Math.max(0.05, capturedDurSec - 0.1)]]) {
    spawnSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-ss', sec.toFixed(3), '-i', outMp4, '-vframes', '1', path.join(qaDir, `${beat.beat_id}_${label}.png`)]);
    const jpgTmp = path.join(qaDir, `${beat.beat_id}_${label}.jpg`);
    if (fs.existsSync(jpgTmp)) fs.unlinkSync(jpgTmp);
  }
  fs.rmSync(fDir, { recursive: true, force: true });

  const fileSizeBytes = fs.statSync(outMp4).size;
  await page.evaluate(() => window.__heavens?.engine?.dispose?.());
  await ctx.close();

  const elapsedSec = (Date.now() - t0) / 1000;
  console.log(`  [DONE ${elapsedSec.toFixed(1)}s] ${beat.beat_id}.mp4 (${(fileSizeBytes / 1024).toFixed(0)} KB, avgRender=${(totalRenderMs / frameCount).toFixed(1)}ms, avgShot=${(totalScreenshotMs / frameCount).toFixed(1)}ms, errs=${consoleErrors.length})`);

  return {
    beat_id: beat.beat_id,
    mp4_path: path.relative(epDirForRel(outDir), outMp4).replace(/\\/g, '/'),
    preset,
    layer_mode: layerMode,
    target_entity: d.target_entity || null,
    isolate_entities: isolateEntities,
    spotlight_veil: spotlightVeil,
    datetime_start: startIso,
    datetime_end: endIso || startIso,
    lst_slew_minutes: hasSweep ? Math.round(setupInfo.endOff - setupInfo.startOff) : lstSlewMin,
    camera_zoom_start: zStart,
    camera_zoom_end: zEnd,
    camera_anchor_uv: anchor,
    duration_source: timing.source,
    target_duration_sec: timing.durationSec,
    timeline_start_sec: timing.startSec,
    timeline_end_sec: timing.endSec,
    frame_count: frameCount,
    fps: FPS,
    captured_duration_sec: capturedDurSec,
    resolution: `${VIEWPORT.width}x${VIEWPORT.height}`,
    file_size_bytes: fileSizeBytes,
    avg_render_ms: Number((totalRenderMs / frameCount).toFixed(2)),
    avg_screenshot_ms: Number((totalScreenshotMs / frameCount).toFixed(2)),
    elapsed_sec: Number(elapsedSec.toFixed(2)),
    is_studio_render: setupInfo.audit.isStudioRender,
    visible_modals_after_css: setupInfo.audit.visibleModals,
    console_errors: consoleErrors,
    console_warnings: consoleWarnings.slice(0, 20),
    poster_screen_bounds: setupInfo.bounds,
    measured_snapshots: snapshots,
  };
}

function epDirForRel(outDir) {
  return path.resolve(outDir, '..', '..');
}

(async () => {
  const { epDir, only, force } = parseArgs(process.argv.slice(2));
  const dispatchPath = path.join(epDir, 'dispatch.json');
  const truthPath = path.join(epDir, 'truth_receipt.json');
  const wordTsPath = path.join(epDir, 'audio', 'word_timestamps.json');
  if (!fs.existsSync(dispatchPath)) throw new Error(`Missing dispatch.json at ${dispatchPath}`);

  const dispatch = JSON.parse(fs.readFileSync(dispatchPath, 'utf8'));
  const truthReceipt = fs.existsSync(truthPath) ? JSON.parse(fs.readFileSync(truthPath, 'utf8')) : null;
  const wordTimestamps = fs.existsSync(wordTsPath) ? JSON.parse(fs.readFileSync(wordTsPath, 'utf8')) : null;
  const observer = parseObserver(dispatch);
  const obsKey = observer.tzLabel === 'HST' ? 'maui' : 'chicago';
  const truthAnchors = buildTruthAnchorLookup(truthReceipt, obsKey);

  const capturesDir = path.join(epDir, 'captures');
  const mapBeatsDir = path.join(capturesDir, 'map_beats');
  const qaDir = path.join(capturesDir, 'qa');
  fs.mkdirSync(mapBeatsDir, { recursive: true });
  fs.mkdirSync(qaDir, { recursive: true });

  const liveBeats = (dispatch.beats || []).filter(b => b.kind !== 'nanobanana_cutaway');
  console.log(`=== Leda Sky Dispatch Live Capture: ${dispatch.dispatch_id} ===`);
  console.log(`Observer: ${observer.label} (${observer.latDeg}, ${observer.lonDeg}, ${observer.tzLabel})`);
  console.log(`Timing source: ${wordTimestamps ? 'audio/word_timestamps.json' : 'dispatch.json'} | Live beats: ${liveBeats.length}`);

  const { server, port } = await startServer();
  const glArgs = process.platform === 'win32'
    ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist']
    : ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'];
  const launchOpts = { headless: true, args: glArgs };
  if (CHROME_EXEC) launchOpts.executablePath = CHROME_EXEC;
  const browser = await chromium.launch(launchOpts);

  const manifestPath = path.join(capturesDir, 'capture_manifest.json');
  let prevBeats = [];
  if ((!force || only) && fs.existsSync(manifestPath)) {
    try { prevBeats = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).beats || []; } catch (_) {}
  }
  const byId = new Map(prevBeats.map(b => [b.beat_id, b]));

  for (const beat of liveBeats) {
    if (only && !only.has(beat.beat_id)) continue;
    const timing = resolveBeatDuration(beat, wordTimestamps);
    const outMp4 = path.join(mapBeatsDir, `${beat.beat_id}.mp4`);
    if (!force && byId.has(beat.beat_id) && fs.existsSync(outMp4) && fs.statSync(outMp4).size > 100000) {
      console.log(`[SKIP EXISTS] ${beat.beat_id}`);
      continue;
    }
    const rec = await captureBeat({
      beat, timing, observer, truthAnchors, browser, port,
      outDir: mapBeatsDir, qaDir, force,
    });
    byId.set(beat.beat_id, rec);
  }

  await browser.close();
  server.close();

  const orderedBeats = liveBeats.map(b => byId.get(b.beat_id)).filter(Boolean);
  const manifest = {
    schema_version: 'leda-sky-dispatch.capture-manifest.v1',
    dispatch_id: dispatch.dispatch_id,
    captured_at_utc: new Date().toISOString(),
    viewport: VIEWPORT,
    device_scale_factor: 1,
    fps: FPS,
    observer,
    url_flags: 'studioRender=1&clean=1&skipIntro=1&qa_no_consent=1&mode=local&frame=stage&play=0',
    total_live_beats: orderedBeats.length,
    total_frames: orderedBeats.reduce((s, b) => s + (b.frame_count || 0), 0),
    total_console_errors: orderedBeats.reduce((s, b) => s + ((b.console_errors || []).length), 0),
    beats: orderedBeats,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`\nALL LIVE BEATS COMPLETE! Manifest -> ${manifestPath}`);
})().catch(err => {
  console.error(err);
  process.exit(1);
});
