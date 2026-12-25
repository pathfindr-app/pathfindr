/**
 * Pathfindr Skunkworks 3D Natal Wheel-to-Waveform Explorer: State Controller.
 * Strictly isolated under skunkworks/waveform/.
 * Reads saved birth profiles from localStorage read-only when present.
 */

import {
  SHOWCASE_PERSONAS,
  computeBirthChart,
  lonToTropicalSignParts,
} from "../../heavens/src/ephemeris/astrology.js";
import {
  buildSkyFormulaBreakdown,
  computeAspectDirectionality,
} from "../../heavens/src/data/astro-consensus-matrix.js";
import {
  PLANET_COLORS_DARK,
  PLANET_GLYPHS,
} from "../../heavens/src/data/celestial-tokens.js";
import {
  DECADE_BODIES,
  YEAR_BODIES,
  DAYS_PER_JULIAN_YEAR,
  getScopeWindow,
  sampleScopeTracks,
  scanNatalReturns,
  scanRetrogradeStations,
  scanActiveAspectsAtJd,
  evaluateBodyLonDegAtJdUtc,
  evaluateBodyMotionAtJdUtc,
  jdToIsoDate,
  getSignName,
  isValidSavedProfile,
  getPtolemaicAspectRatio,
  buildBlenderExportPayload,
  toFiniteNumberOrNull,
} from "./ephemeris-sampler.js";
import {
  CYLINDER_LENGTH,
  clamp,
  binarySearchSample,
  getVerticalAxisMeta,
  jdToBaseX,
} from "./geometry-math.js";
import { createWaveformScene } from "./waveform-scene.js";
import { createWaveformSonification } from "./sonification.js";
import { createPlanetLabelOverlay } from "./planet-labels.js";
import { SYNTHESIS_ENGINE_AUDIT } from "./synthesis-audit.js";

const BIRTH_PROFILE_STORAGE_KEY = "pathfindr_heavens_birth_profile_v1";
const SAVED_CLIENTS_STORAGE_KEY = "pathfindr.heavens.savedClients.v1";
const MAX_CACHE_ENTRIES = 8;

const DEFAULT_DECADE_VISIBLE = new Set([
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "North Node",
]);

const DEFAULT_YEAR_VISIBLE = new Set([
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
]);

const appState = {
  profiles: [],
  activeProfileId: "rowan",
  natalChart: null,
  scope: "decade",
  nodeMode: "true",
  chordMode: "transit_natal",
  showNestedRings: false,
  showRx: true,
  extrudeTrail: true,
  torusMode: false,
  timeFrame: "flow",
  playDirection: 1,
  playSpeed: 1,
  showZodiacArt: true,
  skySpin: true,
  showPlanetLabels: true,
  showDirections: true,
  visualMode: "photon",
  signalTint: "tinted",
  motionNoise: true,
  selectedBody: null,
  visibleBodies: new Set(DEFAULT_DECADE_VISIBLE),
  jdStart: 0,
  jdEnd: 1,
  focusJdUtc: 0,
  sampledTracks: null,
  returns: [],
  stations: [],
  activeAspects: [],
  isPlaying: false,
  lastPlayTs: 0,
  worker: null,
  workerFailed: false,
  requestCounter: 0,
  latestAppliedRequest: 0,
  pendingRequests: new Map(),
  lastAudioTickTs: 0,
  lastAspectTickTs: 0,
  lastScopeDrawTs: 0,
  scrubRailWidth: 0,
  lastDateText: "",
  lastAgeText: "",
  lastDetailText: "",
  lastAriaVal: "",
  cache: new Map(),
  isScrubbing: false,
  activePointers: new Map(),
  pinchStartDist: null,
  pinchStartZoom: 1,
  tapCandidate: null,
};

const el = {
  canvas: document.getElementById("waveform-canvas"),
  labelOverlay: document.getElementById("label-overlay"),
  stage: document.getElementById("canvas-stage"),
  statusBanner: document.getElementById("status-banner"),
  personaSelect: document.getElementById("persona-select"),
  scopeToggle: document.getElementById("scope-toggle"),
  layersBtn: document.getElementById("layers-btn"),
  layersDrawer: document.getElementById("layers-drawer"),
  layersClose: document.getElementById("layers-close"),
  audioBtn: document.getElementById("audio-btn"),
  audioScope: document.getElementById("audio-scope"),
  auditBtn: document.getElementById("audit-btn"),
  auditDrawer: document.getElementById("audit-drawer"),
  auditClose: document.getElementById("audit-close"),
  auditBody: document.getElementById("audit-body"),
  inspectorSheet: document.getElementById("inspector-sheet"),
  inspectorTitle: document.getElementById("inspector-title"),
  inspectorClose: document.getElementById("inspector-close"),
  inspectorBody: document.getElementById("inspector-body"),
  axisFrameLabel: document.getElementById("axis-frame-label"),
  axisHintLabel: document.getElementById("axis-hint-label"),
  mobWaveAxes: document.getElementById("mob-wave-axes"),
  mobAxisTop: document.getElementById("mob-axis-top"),
  mobAxisMid: document.getElementById("mob-axis-mid"),
  mobAxisBot: document.getElementById("mob-axis-bot"),
  axisKeyBody: document.getElementById("axis-key-body"),
  focusDate: document.getElementById("focus-date"),
  focusAge: document.getElementById("focus-age"),
  focusDetail: document.getElementById("focus-detail"),
  dirBtn: document.getElementById("dir-btn"),
  speedBtn: document.getElementById("speed-btn"),
  playBtn: document.getElementById("play-btn"),
  extrudeBtn: document.getElementById("extrude-btn"),
  movePlaneBtn: document.getElementById("move-plane-btn"),
  titlesBtn: document.getElementById("titles-btn"),
  skySpinBtn: document.getElementById("sky-spin-btn"),
  scrubContainer: document.getElementById("scrub-container"),
  scrubMarkers: document.getElementById("scrub-markers"),
  scrubProgress: document.getElementById("scrub-progress"),
  scrubThumb: document.getElementById("scrub-thumb"),
  morphBtns: Array.from(document.querySelectorAll(".morph-btn")),
  morphSlider: document.getElementById("morph-slider"),
  bodyToggles: document.getElementById("body-toggles"),
  scopeBodyNote: document.getElementById("scope-body-note"),
  nodeBtns: Array.from(document.querySelectorAll("[data-node]")),
  visualBtns: Array.from(document.querySelectorAll("[data-visual]")),
  tintBtns: Array.from(document.querySelectorAll("[data-tint]")),
  tintOptionRow: document.getElementById("tint-option-row"),
  noiseOptionRow: document.getElementById("noise-option-row"),
  toggleNoise: document.getElementById("toggle-noise"),
  toggleExtrude: document.getElementById("toggle-extrude"),
  timeFrameBtns: Array.from(document.querySelectorAll("[data-timeframe]")),
  dirBtns: Array.from(document.querySelectorAll("[data-dir]")),
  toggleZodiacArt: document.getElementById("toggle-zodiac-art"),
  toggleSkySpin: document.getElementById("toggle-sky-spin"),
  togglePlanetLabels: document.getElementById("toggle-planet-labels"),
  toggleDirections: document.getElementById("toggle-directions"),
  chordBtns: Array.from(document.querySelectorAll("[data-chords]")),
  toggleRings: document.getElementById("toggle-rings"),
  toggleRx: document.getElementById("toggle-rx"),
  resetViewBtn: document.getElementById("reset-view-btn"),
  exportBlenderBtn: document.getElementById("export-blender-btn"),
  themeColorMeta: document.querySelector('meta[name="theme-color"]'),
  bottomDock: document.getElementById("bottom-dock"),
  returnList: document.getElementById("return-list"),
};

const sonification = createWaveformSonification();
const labelOverlay = createPlanetLabelOverlay(el.labelOverlay);
const scopeCtx = el.audioScope ? el.audioScope.getContext("2d", { alpha: true }) : null;
const sceneApi = createWaveformScene(el.canvas, { onPlayTick, onFrame: handleSceneFrame });

let lastMobTopPx = -1;
let lastMobMidPx = -1;
let lastMobBotPx = -1;

function drawAudioScopeFrame(now) {
  if (!scopeCtx || !sonification.isEnabled() || el.audioScope.hidden || document.hidden) return;
  if (now - appState.lastScopeDrawTs < 32) return;
  appState.lastScopeDrawTs = now;
  const samples = sonification.getWaveformSamples();
  const c = el.audioScope;
  scopeCtx.clearRect(0, 0, c.width, c.height);
  if (!samples) return;
  scopeCtx.beginPath();
  scopeCtx.strokeStyle = appState.visualMode === "photon" ? "#d6e9f5" : "#6ce8ff";
  scopeCtx.lineWidth = 1.25;
  const invLen = 1 / (samples.length - 1);
  const w = c.width;
  const h = c.height;
  for (let i = 0; i < samples.length; i++) {
    const x = i * invLen * w;
    const y = (samples[i] / 255) * h;
    if (i === 0) scopeCtx.moveTo(x, y);
    else scopeCtx.lineTo(x, y);
  }
  scopeCtx.stroke();
}

function handleSceneFrame({
  now,
  morph,
  width,
  topY,
  midY,
  botY,
  axisMeta,
  labelItems,
  directions,
  centerX,
  centerY,
  wheelScreenR,
  insetTopPx,
  insetBottomPx,
}) {
  drawAudioScopeFrame(now);
  labelOverlay.render({
    now,
    items: labelItems,
    directions,
    centerX,
    centerY,
    wheelScreenR,
    morph,
    topInset: insetTopPx,
    bottomInset: insetBottomPx,
    visualMode: appState.visualMode,
  });
  if (!el.mobWaveAxes) return;
  const show = Boolean(width < 600 && morph >= 0.72 && axisMeta);
  if (el.mobWaveAxes.hidden === show) {
    el.mobWaveAxes.hidden = !show;
  }
  if (!show) return;
  const topLabel = axisMeta.isTimed ? "H10 · Above" : "0° Cap";
  const midLabel = axisMeta.isTimed ? "ASC Front" : "0° Ari";
  const botLabel = axisMeta.isTimed ? "H4 · Below" : "0° Can";
  if (el.mobAxisTop.textContent !== topLabel) el.mobAxisTop.textContent = topLabel;
  if (el.mobAxisMid.textContent !== midLabel) el.mobAxisMid.textContent = midLabel;
  if (el.mobAxisBot.textContent !== botLabel) el.mobAxisBot.textContent = botLabel;
  const tPx = Math.round(topY - 12);
  const mPx = Math.round(midY);
  const bPx = Math.round(botY + 14);
  if (tPx !== lastMobTopPx) {
    el.mobAxisTop.style.top = `${tPx}px`;
    lastMobTopPx = tPx;
  }
  if (mPx !== lastMobMidPx) {
    el.mobAxisMid.style.top = `${mPx}px`;
    lastMobMidPx = mPx;
  }
  if (bPx !== lastMobBotPx) {
    el.mobAxisBot.style.top = `${bPx}px`;
    lastMobBotPx = bPx;
  }
}

function setStatus(text) {
  if (!text) {
    el.statusBanner.hidden = true;
    el.statusBanner.textContent = "";
    return;
  }
  el.statusBanner.textContent = text;
  el.statusBanner.hidden = false;
}

function loadAvailableProfiles() {
  const list = [];
  const seen = new Set();

  const pushProfile = (profile, isSaved = false) => {
    if (!isValidSavedProfile(profile)) return;
    const id = profile.id || `${profile.firstName || "saved"}-${profile.dateStr}`;
    if (seen.has(id)) return;
    seen.add(id);
    const display = profile.firstName || profile.label || "Saved Chart";
    list.push({
      ...profile,
      id,
      displayName: isSaved && display !== "Saved Chart" ? `${display} (Saved)` : display,
    });
  };

  // Read-only import from existing Heavens localStorage if present on origin.
  try {
    const rawPrimary = window.localStorage.getItem(BIRTH_PROFILE_STORAGE_KEY);
    if (rawPrimary) {
      const parsed = JSON.parse(rawPrimary);
      pushProfile(parsed, true);
    }
  } catch {
    // Ignore storage denial or malformed payload.
  }

  try {
    const rawClients = window.localStorage.getItem(SAVED_CLIENTS_STORAGE_KEY);
    if (rawClients) {
      const parsed = JSON.parse(rawClients);
      const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.clients) ? parsed.clients : [];
      for (const client of items) {
        pushProfile(client?.profile || client, true);
      }
    }
  } catch {
    // Ignore storage denial or malformed payload.
  }

  for (const key of ["rowan", "elena", "soren", "maren", "kenji"]) {
    if (SHOWCASE_PERSONAS[key]) {
      pushProfile(SHOWCASE_PERSONAS[key]);
    }
  }

  return list;
}

function populateProfileSelect() {
  el.personaSelect.innerHTML = "";
  for (const p of appState.profiles) {
    const opt = document.createElement("option");
    opt.value = p.id;
    // Keep selector concise on mobile (axis readout clearly states "Noon Chart").
    opt.textContent = p.displayName;
    if (p.id === appState.activeProfileId) opt.selected = true;
    el.personaSelect.appendChild(opt);
  }
}

function getCacheKey(profileId, scope, nodeMode, jdStart, jdEnd) {
  return `${profileId}|${scope}|${nodeMode}|${Math.round(jdStart)}|${Math.round(jdEnd)}`;
}

function putCache(key, value) {
  if (appState.cache.has(key)) appState.cache.delete(key);
  appState.cache.set(key, value);
  while (appState.cache.size > MAX_CACHE_ENTRIES) {
    const oldest = appState.cache.keys().next().value;
    appState.cache.delete(oldest);
  }
}

function ensureWorker() {
  if (appState.workerFailed || typeof Worker === "undefined") return null;
  if (appState.worker) return appState.worker;
  try {
    const w = new Worker("./ephemeris-worker.js", { type: "module" });
    w.addEventListener("message", handleWorkerMessage);
    w.addEventListener("error", () => {
      appState.workerFailed = true;
      appState.worker = null;
      runFallbackSampling(appState.requestCounter);
    });
    appState.worker = w;
    return w;
  } catch {
    appState.workerFailed = true;
    return null;
  }
}

function handleWorkerMessage(event) {
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;
  const meta = appState.pendingRequests.get(msg.requestId);
  appState.pendingRequests.delete(msg.requestId);
  if (!meta) return;

  if (msg.type === "error") {
    if (msg.requestId === appState.requestCounter) {
      setStatus(msg.message || "Ephemeris error");
    }
    return;
  }
  if (msg.type === "sampled") {
    const payload = {
      sampled: msg.sampled,
      returns: msg.returns || [],
      stations: msg.stations || [],
    };
    // Always cache strictly under the request's immutable meta.cacheKey (never mutable appState!).
    putCache(meta.cacheKey, payload);

    // Discard stale responses if a newer transition (including a cache hit) occurred.
    if (
      msg.requestId !== appState.requestCounter ||
      meta.profileId !== appState.activeProfileId ||
      meta.scope !== appState.scope ||
      meta.nodeMode !== appState.nodeMode
    ) {
      return;
    }

    appState.latestAppliedRequest = msg.requestId;
    applySampledPayload(payload);
    setStatus("");
  }
}

function runFallbackSampling(requestId) {
  const meta = appState.pendingRequests.get(requestId);
  if (!meta) return;
  const { scope, jdStart, jdEnd, nodeMode, natalChart, cacheKey, profileId } = meta;
  const bodies = scope === "year" ? YEAR_BODIES : DECADE_BODIES;

  requestAnimationFrame(() => {
    if (requestId !== appState.requestCounter) return;
    const sampled = sampleScopeTracks({ scope, jdStart, jdEnd, bodies, nodeMode });
    requestAnimationFrame(() => {
      appState.pendingRequests.delete(requestId);
      const returns = scanNatalReturns(natalChart, jdStart, jdEnd, bodies, nodeMode);
      const stations = scope === "year" ? scanRetrogradeStations(jdStart, jdEnd, bodies) : [];
      const payload = { sampled, returns, stations };
      putCache(cacheKey, payload);
      if (
        requestId !== appState.requestCounter ||
        profileId !== appState.activeProfileId ||
        scope !== appState.scope ||
        nodeMode !== appState.nodeMode
      ) {
        return;
      }
      appState.latestAppliedRequest = requestId;
      applySampledPayload(payload);
      setStatus("");
    });
  });
}

function applySampledPayload(payload) {
  appState.sampledTracks = payload.sampled.tracks;
  appState.returns = payload.returns;
  appState.stations = payload.stations;

  recomputeActiveAspects(false);
  sceneApi.setChartData({
    natalChart: appState.natalChart,
    jdStart: appState.jdStart,
    jdEnd: appState.jdEnd,
    focusJdUtc: appState.focusJdUtc,
    scope: appState.scope,
    nodeMode: appState.nodeMode,
    sampledTracks: appState.sampledTracks,
    returns: appState.returns,
    visibleBodies: appState.visibleBodies,
    selectedBody: appState.selectedBody,
    activeAspects: appState.activeAspects,
  });

  renderScrubMarkers();
  renderReturnList();
  renderFocusReadout(false);
  updateSonificationFromState();
}

function requestSampling() {
  const win = getScopeWindow(
    appState.scope,
    appState.natalChart?.timeState?.jdUtc,
    appState.focusJdUtc
  );
  if (!win) return;

  appState.jdStart = win.jdStart;
  appState.jdEnd = win.jdEnd;
  if (appState.focusJdUtc < win.jdStart || appState.focusJdUtc > win.jdEnd) {
    appState.focusJdUtc = clamp(win.centerJdUtc, win.jdStart, win.jdEnd);
  }

  const requestId = ++appState.requestCounter;
  for (const id of appState.pendingRequests.keys()) {
    if (id < requestId) appState.pendingRequests.delete(id);
  }

  const cacheKey = getCacheKey(
    appState.activeProfileId,
    appState.scope,
    appState.nodeMode,
    win.jdStart,
    win.jdEnd
  );
  if (appState.cache.has(cacheKey)) {
    appState.latestAppliedRequest = requestId;
    applySampledPayload(appState.cache.get(cacheKey));
    setStatus("");
    return;
  }

  // Record immutable request snapshot keyed by requestId before posting to Worker.
  appState.pendingRequests.set(requestId, {
    profileId: appState.activeProfileId,
    scope: appState.scope,
    nodeMode: appState.nodeMode,
    jdStart: win.jdStart,
    jdEnd: win.jdEnd,
    cacheKey,
    natalChart: appState.natalChart,
  });

  // Reset stale worker payload counts immediately during scope/profile switch.
  appState.sampledTracks = null;
  appState.returns = [];
  appState.stations = [];
  appState.activeAspects = [];
  renderScrubMarkers();
  renderReturnList();
  renderFocusReadout(false);
  sceneApi.setChartData({
    natalChart: appState.natalChart,
    jdStart: appState.jdStart,
    jdEnd: appState.jdEnd,
    focusJdUtc: appState.focusJdUtc,
    scope: appState.scope,
    nodeMode: appState.nodeMode,
    sampledTracks: null,
    returns: [],
    visibleBodies: appState.visibleBodies,
    selectedBody: appState.selectedBody,
    activeAspects: [],
  });

  setStatus("Sampling ephemeris");
  const worker = ensureWorker();
  if (worker) {
    worker.postMessage({
      type: "sample",
      requestId,
      scope: appState.scope,
      jdStart: win.jdStart,
      jdEnd: win.jdEnd,
      bodies: win.bodies,
      nodeMode: appState.nodeMode,
      natalChart: appState.natalChart,
    });
  } else {
    runFallbackSampling(requestId);
  }
}

function getTransitLonMap(exactEval = false) {
  const map = new Map();
  const bodies = appState.scope === "year" ? YEAR_BODIES : DECADE_BODIES;
  for (const body of bodies) {
    if (!appState.visibleBodies.has(body)) continue;
    let lon = null;
    if (exactEval || !appState.sampledTracks?.[body]) {
      lon = evaluateBodyLonDegAtJdUtc(body, appState.focusJdUtc, appState.nodeMode);
    } else {
      const tr = appState.sampledTracks[body];
      lon = binarySearchSample(tr.jdUtc, tr.lonDeg, appState.focusJdUtc);
    }
    if (lon !== null && Number.isFinite(lon)) {
      map.set(body, lon);
    }
  }
  return map;
}

function recomputeActiveAspects(exactEval = false) {
  if (!appState.natalChart || appState.chordMode === "off") {
    appState.activeAspects = [];
    return;
  }
  const lonMap = getTransitLonMap(exactEval);
  appState.activeAspects = scanActiveAspectsAtJd(
    lonMap,
    appState.natalChart,
    appState.focusJdUtc,
    appState.chordMode,
    {
      nodeMode: appState.nodeMode,
      visibleBodies: appState.visibleBodies,
      includeMinor: false,
      exactEval: false,
    }
  );
}

function renderAxisMeta() {
  const meta = getVerticalAxisMeta(appState.natalChart);
  el.axisFrameLabel.textContent = meta.frameSummary;
  el.axisHintLabel.textContent =
    appState.scope === "decade"
      ? appState.torusMode
        ? "100y · Lifetime Torus"
        : "100y · Lifetime Cycles"
      : appState.torusMode
        ? "1y · Annual Torus"
        : "1y · Inner & Retrograde";

  const rows = [
    ["Anchor", meta.anchorLabel],
    ["Top (+Y)", meta.topLabel],
    ["Front (+Z)", meta.midFrontLabel],
    ["Back (-Z)", meta.midBackLabel],
    ["Bottom (-Y)", meta.bottomLabel],
  ];
  if (meta.isTimed && meta.mcHouse !== null) {
    const mcSign = appState.natalChart?.mcSign;
    rows.push(["True MC", `${mcSign?.name || ""} ${mcSign?.degFormatted || ""} · House ${meta.mcHouse}`]);
  }
  el.axisKeyBody.innerHTML =
    rows
      .map(
        ([k, v]) =>
          `<div class="kv-line"><span>${k}</span><strong>${v}</strong></div>`
      )
      .join("") +
    `<p class="sheet-note">${meta.axisNote}</p>` +
    `<p class="sheet-note">Near-side tracks render bright at 2.0 px; far-side tracks dim to 0.75 px on desktop (1.44 px / 0.54 px at 481-599 px; 1.24 px / 0.47 px on phones &lt;= 480 px) so pairs with equal vertical height remain distinct in depth.</p>`;
}

function blendHexUi(hexA, hexB, t) {
  const a = String(hexA || "#eef3fa").replace("#", "");
  const b = String(hexB || "#eef3fa").replace("#", "");
  if (a.length !== 6 || b.length !== 6) return hexA;
  const ar = parseInt(a.slice(0, 2), 16);
  const ag = parseInt(a.slice(2, 4), 16);
  const ab = parseInt(a.slice(4, 6), 16);
  const br = parseInt(b.slice(0, 2), 16);
  const bg = parseInt(b.slice(2, 4), 16);
  const bb = parseInt(b.slice(4, 6), 16);
  const rr = Math.round(ar + (br - ar) * t).toString(16).padStart(2, "0");
  const rg = Math.round(ag + (bg - ag) * t).toString(16).padStart(2, "0");
  const rb = Math.round(ab + (bb - ab) * t).toString(16).padStart(2, "0");
  return `#${rr}${rg}${rb}`;
}

function getSwatchColor(body) {
  const raw = PLANET_COLORS_DARK[body] || "#e5c578";
  if (appState.visualMode !== "photon") return raw;
  if (appState.signalTint === "mono") return "#e8eef6";
  return blendHexUi("#eef3fa", raw, 0.42);
}

function applyThemeChrome() {
  const isPhoton = appState.visualMode === "photon";
  document.body.dataset.theme = isPhoton ? "photon" : "archival";
  if (el.themeColorMeta) {
    el.themeColorMeta.setAttribute("content", isPhoton ? "#020305" : "#070b14");
  }
  for (const b of el.visualBtns) {
    const active = b.dataset.visual === appState.visualMode;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  }
  for (const b of el.tintBtns) {
    const active = b.dataset.tint === appState.signalTint;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  }
  if (el.tintOptionRow) el.tintOptionRow.hidden = !isPhoton;
  if (el.noiseOptionRow) el.noiseOptionRow.hidden = !isPhoton;
  if (el.toggleNoise) el.toggleNoise.checked = appState.motionNoise;
  sceneApi.setVisualOptions({
    visualMode: appState.visualMode,
    signalTint: appState.signalTint,
    motionNoise: appState.motionNoise,
  });
  renderBodyToggles();
}

function buildCurrentBlenderPayload() {
  const profile = appState.profiles.find((p) => p.id === appState.activeProfileId) || null;
  return buildBlenderExportPayload({
    profile,
    natalChart: appState.natalChart,
    scope: appState.scope,
    nodeMode: appState.nodeMode,
    sampledTracks: appState.sampledTracks
      ? {
          scope: appState.scope,
          jdStart: appState.jdStart,
          jdEnd: appState.jdEnd,
          tracks: appState.sampledTracks,
        }
      : null,
    returns: appState.returns,
    stations: appState.stations,
    focusJdUtc: appState.focusJdUtc,
    activeAspects: appState.activeAspects,
    aspectMode: appState.chordMode,
  });
}

function downloadBlenderJson() {
  if (!appState.natalChart || !appState.sampledTracks) {
    setStatus("Wait for ephemeris sampling");
    return;
  }
  const payload = buildCurrentBlenderPayload();
  const safeProfile = String(payload.profile?.id || "chart")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_");
  const filename = `pathfindr_waveform_blender_v1_${safeProfile}_${payload.scope}.json`;
  const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus(`Exported ${filename}`);
  setTimeout(() => {
    if (el.statusBanner.textContent === `Exported ${filename}`) setStatus("");
  }, 2400);
}

function renderBodyToggles() {
  const pool = appState.scope === "year" ? YEAR_BODIES : DECADE_BODIES;
  el.bodyToggles.innerHTML = "";
  for (const body of pool) {
    const on = appState.visibleBodies.has(body);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `body-toggle${on ? " is-on" : ""}`;
    btn.setAttribute("aria-pressed", String(on));
    const col = getSwatchColor(body);
    const glyph = PLANET_GLYPHS[body] || "";
    btn.innerHTML = `<span class="body-swatch" style="background:${col}"></span><span>${glyph} ${body}</span>`;
    btn.addEventListener("click", () => {
      if (appState.visibleBodies.has(body)) {
        if (appState.visibleBodies.size > 1) appState.visibleBodies.delete(body);
      } else {
        appState.visibleBodies.add(body);
      }
      renderBodyToggles();
      recomputeActiveAspects(false);
      sceneApi.setDisplayOptions({ visibleBodies: appState.visibleBodies });
      sceneApi.setFocusState({ activeAspects: appState.activeAspects });
      renderReturnList();
      renderScrubMarkers();
      updateSonificationFromState();
    });
    el.bodyToggles.appendChild(btn);
  }
  el.scopeBodyNote.textContent =
    appState.scope === "decade"
      ? "Switch to 1y view to inspect Sun, Moon, Mercury, Venus, and Mars retrograde loops."
      : "Showing 1-year window around the focus date with daily inner-planet and half-day lunar sampling.";
}

function renderScrubMarkers() {
  el.scrubMarkers.innerHTML = "";
  const span = appState.jdEnd - appState.jdStart;
  if (!(span > 0)) return;

  for (const ret of appState.returns) {
    if (!appState.visibleBodies.has(ret.body)) continue;
    const pct = clamp(((ret.jdUtc - appState.jdStart) / span) * 100, 0, 100);
    const tick = document.createElement("span");
    tick.className = `scrub-tick${ret.isRetrograde ? " is-rx" : ""}`;
    tick.style.left = `${pct.toFixed(3)}%`;
    el.scrubMarkers.appendChild(tick);
  }

  if (appState.scope === "year") {
    for (const st of appState.stations) {
      if (!appState.visibleBodies.has(st.body)) continue;
      const pct = clamp(((st.jdUtc - appState.jdStart) / span) * 100, 0, 100);
      const tick = document.createElement("span");
      tick.className = "scrub-tick is-station";
      tick.style.left = `${pct.toFixed(3)}%`;
      el.scrubMarkers.appendChild(tick);
    }
  }
}

function renderReturnList() {
  el.returnList.innerHTML = "";
  const eligible = appState.returns.filter((r) => appState.visibleBodies.has(r.body));
  const exactReturns = eligible.filter((r) => r.exact);
  const grazeReturns = eligible.filter((r) => !r.exact);
  const shown = [...exactReturns, ...grazeReturns].slice(0, 48);
  shown.sort((a, b) => a.jdUtc - b.jdUtc);
  if (shown.length === 0) {
    el.returnList.innerHTML = `<p class="sheet-note">No exact returns in this span for active bodies.</p>`;
    return;
  }
  for (const ret of shown) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "return-row";
    const passTag = !ret.exact
      ? `${ret.orbDeg.toFixed(1)}° graze`
      : ret.isRetrograde
        ? `P${ret.passIndex} <span class="return-tag-rx">Rx</span>`
        : `P${ret.passIndex}`;
    btn.innerHTML = `<span>${PLANET_GLYPHS[ret.body] || ""} ${ret.body} · ${ret.dateIso}</span><span>${ret.signName} ${ret.degFormatted} · ${passTag}</span>`;
    btn.addEventListener("click", () => {
      appState.focusJdUtc = clamp(ret.jdUtc, appState.jdStart, appState.jdEnd);
      appState.selectedBody = ret.body;
      closeAllDrawers();
      recomputeActiveAspects(true);
      sceneApi.setFocusState({
        focusJdUtc: appState.focusJdUtc,
        activeAspects: appState.activeAspects,
        selectedBody: appState.selectedBody,
      });
      renderFocusReadout(true);
      updateSonificationFromState();
    });
    el.returnList.appendChild(btn);
  }
}

function renderFocusReadout(exactEval = false) {
  const iso = jdToIsoDate(appState.focusJdUtc);
  if (iso !== appState.lastDateText) {
    el.focusDate.textContent = iso;
    appState.lastDateText = iso;
  }
  const birthJd = toFiniteNumberOrNull(appState.natalChart?.timeState?.jdUtc);
  let ageText = "";
  if (birthJd !== null) {
    const age = (appState.focusJdUtc - birthJd) / DAYS_PER_JULIAN_YEAR;
    ageText = age >= 0 ? `Age ${age.toFixed(1)}` : "";
  }
  if (ageText !== appState.lastAgeText) {
    el.focusAge.textContent = ageText;
    appState.lastAgeText = ageText;
  }

  const span = appState.jdEnd - appState.jdStart;
  const frac = span > 0 ? clamp((appState.focusJdUtc - appState.jdStart) / span, 0, 1) : 0;
  // Pure GPU-compositor transform updates (zero forced Layout/Paint per frame).
  el.scrubProgress.style.transform = `scaleX(${frac.toFixed(4)})`;
  const railW = appState.scrubRailWidth > 0 ? appState.scrubRailWidth : 1;
  const thumbX = frac * railW - 5;
  el.scrubThumb.style.transform = `translate3d(${thumbX.toFixed(1)}px, -50%, 0) rotate(45deg)`;
  const ariaVal = String(Math.round(frac * 100));
  if (ariaVal !== appState.lastAriaVal) {
    el.scrubContainer.setAttribute("aria-valuenow", ariaVal);
    appState.lastAriaVal = ariaVal;
  }

  let detailText = "";
  if (appState.selectedBody) {
    const lon = exactEval
      ? evaluateBodyLonDegAtJdUtc(appState.selectedBody, appState.focusJdUtc, appState.nodeMode)
      : appState.sampledTracks?.[appState.selectedBody]
        ? binarySearchSample(
            appState.sampledTracks[appState.selectedBody].jdUtc,
            appState.sampledTracks[appState.selectedBody].lonDeg,
            appState.focusJdUtc
          )
        : evaluateBodyLonDegAtJdUtc(appState.selectedBody, appState.focusJdUtc, appState.nodeMode);
    if (lon !== null) {
      const signParts = lonToTropicalSignParts(lon);
      const signName = getSignName(signParts);
      const motion = exactEval
        ? evaluateBodyMotionAtJdUtc(appState.selectedBody, appState.focusJdUtc, appState.nodeMode)
        : { isRetrograde: null };
      const rxTag = motion.isRetrograde ? " Rx" : "";
      detailText = `${appState.selectedBody} ${signName} ${signParts?.degFormatted || ""}${rxTag}`;
    }
  } else if (appState.activeAspects.length > 0) {
    const top = appState.activeAspects[0];
    detailText = `${top.bodyA} ${top.symbol} ${top.isNatalB ? "n." : ""}${top.bodyB} ${top.orbDeg.toFixed(1)}°`;
  }

  if (detailText !== appState.lastDetailText) {
    el.focusDetail.textContent = detailText;
    appState.lastDetailText = detailText;
  }
}

function renderAuditDrawer() {
  const cousto = sonification.getTable();
  const auditHtml = SYNTHESIS_ENGINE_AUDIT.map(
    (item) => `
      <section class="sheet-section">
        <h3>${item.status} · ${item.lines} lines</h3>
        <div class="formula-step-label">${item.module}</div>
        <p class="sheet-note">${item.role}</p>
        ${item.findings.map((f) => `<p class="sheet-note">· ${f}</p>`).join("")}
      </section>`
  ).join("");

  const tuningRows = Object.values(cousto)
    .filter((entry) => entry.body !== "South Node")
    .map((entry) => {
      const cycleLabel = entry.body === "North Node" ? "nodal regression" : `${entry.periodDays.toFixed(entry.periodDays < 100 ? 2 : 1)} d`;
      const desc = entry.body === "North Node" ? `${entry.body} (${entry.periodDays.toFixed(1)} d ${cycleLabel})` : `${entry.body} (${cycleLabel})`;
      return `<div class="kv-line"><span>${desc}</span><strong>${entry.freqHz.toFixed(2)} Hz · +${entry.octaves} oct</strong></div>`;
    })
    .join("");

  el.auditBody.innerHTML =
    auditHtml +
    `<section class="sheet-section"><h3>Orbital Octave Tuning</h3><div class="audit-table">${tuningRows}</div></section>`;
}

function openDrawer(drawerEl, buttonEl) {
  closeAllDrawers();
  drawerEl.hidden = false;
  if (buttonEl) buttonEl.setAttribute("aria-expanded", "true");
}

function closeAllDrawers() {
  el.layersDrawer.hidden = true;
  el.auditDrawer.hidden = true;
  el.inspectorSheet.hidden = true;
  el.layersBtn.setAttribute("aria-expanded", "false");
  el.auditBtn.setAttribute("aria-expanded", "false");
}

function cleanDisplayDash(text) {
  return String(text || "").replace(/\s+—\s+/g, ": ");
}

function inspectAspect(asp) {
  const nextLonA = evaluateBodyLonDegAtJdUtc(asp.bodyA, appState.focusJdUtc + 1 / 24, appState.nodeMode);
  const nextLonB = asp.isNatalB
    ? asp.lonB
    : evaluateBodyLonDegAtJdUtc(asp.bodyB, appState.focusJdUtc + 1 / 24, appState.nodeMode);
  const motionA = evaluateBodyMotionAtJdUtc(asp.bodyA, appState.focusJdUtc, appState.nodeMode);

  const dir = computeAspectDirectionality({
    lonA: asp.lonA,
    lonB: asp.lonB,
    nextLonA,
    nextLonB,
    exactAngleDeg: asp.aspectAngleDeg,
    bodyAName: asp.bodyA,
    bodyBName: asp.bodyB,
    bothNatal: false,
    fixedB: asp.isNatalB,
    dtDays: 1 / 24,
  });

  const breakdown = buildSkyFormulaBreakdown({
    domain: "astrology",
    bodyAName: asp.bodyA,
    signAName: asp.signA,
    isRetrogradeA: motionA.isRetrograde === true,
    bodyBName: asp.bodyB,
    signBName: asp.signB,
    isNatalB: asp.isNatalB,
    aspectName: asp.aspectName,
    aspectAngleDeg: asp.aspectAngleDeg,
    orbDeg: asp.orbDeg,
    directionality: dir,
  });

  const ratio = getPtolemaicAspectRatio(asp.aspectName);
  const chordNote =
    asp.aspectName === "Conjunction"
      ? "Conjunction halo marks 0° ecliptic coincidence on the single cylinder."
      : `True 3D chord connects exact longitudes on R = 2.0 (${asp.aspectAngleDeg}° arc, ${asp.fraction || ""} circle).`;

  el.inspectorTitle.textContent = `${asp.bodyA} ${asp.symbol} ${asp.isNatalB ? "Natal " : ""}${asp.bodyB}`;
  el.inspectorBody.innerHTML = `
    <div class="kv-line"><span>Aspect</span><strong>${asp.aspectName} (${asp.fraction || asp.aspectAngleDeg + "°"})</strong></div>
    <div class="kv-line"><span>Orb</span><strong>${asp.orbDeg.toFixed(2)}° / ${asp.maxOrb.toFixed(1)}°</strong></div>
    ${ratio !== null ? `<div class="kv-line"><span>Harmonic Ratio</span><strong>${ratio.toFixed(4)}</strong></div>` : ""}
    <p class="sheet-note">${chordNote}</p>
    <div class="formula-steps">
      ${breakdown.steps
        .map(
          (st) => `
          <div class="formula-step">
            <div class="formula-step-num">${st.num}</div>
            <div class="formula-step-label">${cleanDisplayDash(st.label)}</div>
            <div class="formula-step-detail">${cleanDisplayDash(st.detail)}</div>
          </div>`
        )
        .join("")}
    </div>
    <p class="formula-synthesis">${cleanDisplayDash(breakdown.synthesis)}</p>
  `;
  sonification.updateHarmony(asp.bodyA, asp.aspectName);
  openDrawer(el.inspectorSheet, null);
}

function inspectBody(pick) {
  const body = pick.body;
  appState.selectedBody = body;
  const lon = evaluateBodyLonDegAtJdUtc(body, appState.focusJdUtc, appState.nodeMode);
  const signParts = lon !== null ? lonToTropicalSignParts(lon) : null;
  const signName = getSignName(signParts);
  const motion = evaluateBodyMotionAtJdUtc(body, appState.focusJdUtc, appState.nodeMode);
  const natalTarget =
    body === "North Node"
      ? appState.nodeMode === "mean"
        ? appState.natalChart?.meanNorthNodeSign
        : appState.natalChart?.northNodeSign
      : appState.natalChart?.placements?.find((p) => p.name === body);
  const natalLon = toFiniteNumberOrNull(natalTarget?.eclLonDeg);
  const natalParts = natalLon !== null ? lonToTropicalSignParts(natalLon) : null;
  const natalSignName = getSignName(natalParts);
  const matchingReturns = appState.returns.filter((r) => r.body === body).slice(0, 12);
  const ratioFreq = sonification.getTable()[body]?.freqHz ?? null;

  el.inspectorTitle.textContent = `${PLANET_GLYPHS[body] || ""} ${body}`;
  el.inspectorBody.innerHTML = `
    <div class="kv-line"><span>Focus Date</span><strong>${jdToIsoDate(appState.focusJdUtc)}</strong></div>
    <div class="kv-line"><span>Transit Longitude</span><strong>${signParts ? `${signName} ${signParts.degFormatted}` : "Unavailable"}</strong></div>
    <div class="kv-line"><span>Motion</span><strong>${motion.isRetrograde === true ? "Retrograde" : motion.isRetrograde === false ? "Direct" : "Unknown"}${motion.dLonDegPerDay !== null ? ` (${motion.dLonDegPerDay.toFixed(3)}°/d)` : ""}</strong></div>
    <div class="kv-line"><span>Natal Position</span><strong>${natalParts ? `${natalSignName} ${natalParts.degFormatted}` : "Unavailable"}</strong></div>
    ${ratioFreq !== null ? `<div class="kv-line"><span>Orbital Octave</span><strong>${ratioFreq.toFixed(2)} Hz</strong></div>` : ""}
    ${
      matchingReturns.length > 0
        ? `<section class="sheet-section"><h3>Returns</h3><div class="return-list">${matchingReturns
            .map(
              (r) =>
                `<div class="kv-line"><span>${r.dateIso} (${!r.exact ? `${r.orbDeg.toFixed(1)}° graze` : r.isRetrograde ? `P${r.passIndex} Rx` : `P${r.passIndex}`})</span><strong>${r.signName} ${r.degFormatted}</strong></div>`
            )
            .join("")}</div></section>`
        : ""
    }
  `;

  sceneApi.setFocusState({ selectedBody: body });
  renderFocusReadout(true);
  sonification.updateHarmony(body, null);
  openDrawer(el.inspectorSheet, null);
}

function updateSonificationFromState() {
  const topAspect = appState.activeAspects[0] || null;
  const body = appState.selectedBody || topAspect?.bodyA || "Saturn";
  sonification.updateHarmony(body, topAspect?.aspectName || null);
}

function updateMorphButtonsUI(m) {
  for (const btn of el.morphBtns) {
    const isTorusBtn = btn.dataset.torus === "1";
    const active = isTorusBtn
      ? appState.torusMode
      : !appState.torusMode && Math.abs(m - Number.parseFloat(btn.dataset.morph || "0")) < 0.12;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

function setTorusModeUI(on, immediate = false) {
  appState.torusMode = Boolean(on);
  if (appState.torusMode) {
    el.morphSlider.value = "0.5";
    sceneApi.setMorph(0.5, immediate);
  }
  sceneApi.setTorus(appState.torusMode, immediate);
  updateMorphButtonsUI(sceneApi.getMorph());
  renderAxisMeta();
  if (appState.torusMode) {
    sceneApi.setZoom(1.0, immediate);
    sceneApi.setFocusX(0, immediate);
  }
}

function setMorphUI(val, immediate = false) {
  const m = clamp(val, 0, 1);
  if (appState.torusMode) {
    appState.torusMode = false;
    sceneApi.setTorus(false, immediate);
    renderAxisMeta();
  }
  el.morphSlider.value = String(m);
  updateMorphButtonsUI(m);
  sceneApi.setMorph(m, immediate);

  // Smooth portrait framing across 0 -> 0.5 -> 1.0 (no abrupt jump at 0.85).
  if (el.stage.clientWidth < 600) {
    const zTarget = m <= 0.5 ? 1.0 + (m / 0.5) * 0.38 : 1.38 + ((m - 0.5) / 0.5) * 0.72;
    const fxRaw =
      appState.timeFrame === "flow"
        ? 0
        : jdToBaseX(appState.focusJdUtc, appState.jdStart, appState.jdEnd, CYLINDER_LENGTH);
    const fxBlend = m <= 0.5 ? 0 : ((m - 0.5) / 0.5) * clamp(fxRaw, -2.9, 2.9);
    sceneApi.setZoom(zTarget, immediate);
    sceneApi.setFocusX(fxBlend, immediate);
  } else if (m === 0 || m === 1) {
    sceneApi.setZoom(1.0, immediate);
    sceneApi.setFocusX(0, immediate);
  }
}

function selectProfile(profileId) {
  const prof = appState.profiles.find((p) => p.id === profileId) || appState.profiles[0];
  if (!prof) return;
  const prevProfileId = appState.activeProfileId;
  let nextChart = null;
  try {
    nextChart = computeBirthChart(prof);
  } catch (err) {
    appState.activeProfileId = prevProfileId;
    if (el.personaSelect) el.personaSelect.value = prevProfileId;
    setStatus(err?.message || "Invalid birth profile");
    return;
  }

  appState.activeProfileId = prof.id;
  appState.natalChart = nextChart;
  appState.selectedBody = null;

  const birthJd = toFiniteNumberOrNull(appState.natalChart?.timeState?.jdUtc);
  if (birthJd !== null) {
    appState.focusJdUtc =
      appState.scope === "decade" ? birthJd + 29.45 * DAYS_PER_JULIAN_YEAR : birthJd + 30 * DAYS_PER_JULIAN_YEAR;
  }

  renderAxisMeta();
  renderBodyToggles();
  renderFocusReadout(false);
  requestSampling();
}

function setScope(nextScope) {
  if (nextScope === appState.scope) return;
  appState.scope = nextScope;
  el.scopeToggle.textContent = nextScope === "decade" ? "100y" : "1y";
  appState.visibleBodies = new Set(
    nextScope === "decade" ? DEFAULT_DECADE_VISIBLE : DEFAULT_YEAR_VISIBLE
  );
  renderAxisMeta();
  renderBodyToggles();
  requestSampling();
}

const PLAY_SPEEDS = [0.25, 0.5, 1, 2, 4];

function syncMotionControlsUI() {
  if (el.dirBtn) {
    el.dirBtn.textContent = appState.playDirection >= 0 ? "Fwd" : "Rev";
    el.dirBtn.setAttribute("aria-pressed", String(appState.playDirection < 0));
  }
  for (const b of el.dirBtns) {
    const val = Number.parseInt(b.dataset.dir || "1", 10);
    const active = val === appState.playDirection;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  }
  if (el.speedBtn) {
    el.speedBtn.textContent = `${appState.playSpeed}×`;
  }
  if (el.extrudeBtn) {
    el.extrudeBtn.setAttribute("aria-pressed", String(appState.extrudeTrail));
  }
  if (el.toggleExtrude) {
    el.toggleExtrude.checked = appState.extrudeTrail;
  }
  if (el.movePlaneBtn) {
    el.movePlaneBtn.textContent = appState.timeFrame === "flow" ? "Move: Waves" : "Move: Wheel";
    el.movePlaneBtn.setAttribute("aria-pressed", String(appState.timeFrame === "static"));
  }
  for (const b of el.timeFrameBtns) {
    const active = b.dataset.timeframe === appState.timeFrame;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  }
  if (el.titlesBtn) {
    el.titlesBtn.setAttribute("aria-pressed", String(appState.showPlanetLabels));
  }
  if (el.togglePlanetLabels) {
    el.togglePlanetLabels.checked = appState.showPlanetLabels;
  }
  if (el.skySpinBtn) {
    el.skySpinBtn.setAttribute("aria-pressed", String(appState.skySpin));
  }
  if (el.toggleSkySpin) {
    el.toggleSkySpin.checked = appState.skySpin;
  }
  if (el.toggleDirections) {
    el.toggleDirections.checked = appState.showDirections;
  }
}

function setExtrudeTrailState(on) {
  appState.extrudeTrail = Boolean(on);
  syncMotionControlsUI();
  sceneApi.setDisplayOptions({ extrudeTrail: appState.extrudeTrail });
}

function setTimeFrameState(tf) {
  if (tf !== "flow" && tf !== "static") return;
  if (tf === appState.timeFrame) return;
  appState.timeFrame = tf;
  syncMotionControlsUI();
  sceneApi.setDisplayOptions({ timeFrame: tf });
  if (tf === "flow") sceneApi.setFocusX(0, false);
}

function setPlayDirectionState(dir) {
  const next = dir < 0 ? -1 : 1;
  appState.playDirection = next;
  syncMotionControlsUI();
  sceneApi.setDisplayOptions({ playDirection: next });
}

function setPlaySpeedState(spd) {
  const num = Number(spd);
  if (!Number.isFinite(num) || num <= 0) return;
  appState.playSpeed = clamp(num, 0.1, 8);
  syncMotionControlsUI();
  sceneApi.setDisplayOptions({ playSpeed: appState.playSpeed });
}

function setTitlesState(on) {
  appState.showPlanetLabels = Boolean(on);
  labelOverlay.setEnabled(appState.showPlanetLabels);
  syncMotionControlsUI();
  sceneApi.setDisplayOptions({ showPlanetLabels: appState.showPlanetLabels });
}

function setSkySpinState(on) {
  appState.skySpin = Boolean(on);
  syncMotionControlsUI();
  sceneApi.setDisplayOptions({ skySpin: appState.skySpin });
}

function setDirectionsState(on) {
  appState.showDirections = Boolean(on);
  labelOverlay.setDirectionsEnabled(appState.showDirections);
  syncMotionControlsUI();
  sceneApi.setDisplayOptions({ showDirections: appState.showDirections });
}

function onPlayTick(now) {
  if (!appState.isPlaying) return;
  if (!appState.lastPlayTs) {
    appState.lastPlayTs = now;
    appState.lastAspectTickTs = now;
    return;
  }
  const dtSec = Math.min((now - appState.lastPlayTs) / 1000, 0.05);
  appState.lastPlayTs = now;

  const span = appState.jdEnd - appState.jdStart;
  const baseSpeed = appState.scope === "decade" ? span / 48 : span / 26;
  let nextJd = appState.focusJdUtc + dtSec * baseSpeed * appState.playSpeed * appState.playDirection;
  if (nextJd > appState.jdEnd) nextJd = appState.jdStart;
  else if (nextJd < appState.jdStart) nextJd = appState.jdEnd;
  appState.focusJdUtc = nextJd;

  // Scan active aspects at 30 Hz during continuous playback while beads & timeline move at 60 Hz.
  const shouldScanAspects = now - appState.lastAspectTickTs >= 32;
  if (shouldScanAspects) {
    appState.lastAspectTickTs = now;
    recomputeActiveAspects(false);
    sceneApi.setFocusState({
      focusJdUtc: appState.focusJdUtc,
      activeAspects: appState.activeAspects,
    });
  } else {
    sceneApi.setFocusState({
      focusJdUtc: appState.focusJdUtc,
    });
  }

  renderFocusReadout(false);
  if (sonification.isEnabled() && now - appState.lastAudioTickTs >= 220) {
    appState.lastAudioTickTs = now;
    updateSonificationFromState();
  }
}

function safeSetPointerCapture(target, pointerId) {
  try {
    target?.setPointerCapture?.(pointerId);
  } catch {
    // Ignore synthetic or cancelled pointer IDs.
  }
}

function safeReleasePointerCapture(target, pointerId) {
  try {
    if (target?.hasPointerCapture?.(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore synthetic or already-released pointer IDs.
  }
}

function syncDockHeightVar() {
  const h = Math.ceil(el.bottomDock?.getBoundingClientRect?.().height || 168);
  document.documentElement.style.setProperty("--dock-height", `${h}px`);
  const topRect = document.getElementById("axis-readout")?.getBoundingClientRect();
  const topBarRect = document.getElementById("top-bar")?.getBoundingClientRect();
  const topPx = Math.max(topBarRect?.bottom || 0, topRect?.bottom || 0);
  const railRect = el.scrubContainer?.getBoundingClientRect?.();
  if (railRect && railRect.width > 0) {
    appState.scrubRailWidth = railRect.width;
    renderFocusReadout(false);
  }
  sceneApi.setViewportInsets({ topPx, bottomPx: h });
}

function restoreMorphCamera(immediate = false) {
  const m = sceneApi.getMorph();
  sceneApi.resetView();
  if (el.stage.clientWidth < 600) {
    const zTarget = m <= 0.5 ? 1.0 + (m / 0.5) * 0.38 : 1.38 + ((m - 0.5) / 0.5) * 0.72;
    const fxRaw =
      appState.timeFrame === "flow"
        ? 0
        : jdToBaseX(appState.focusJdUtc, appState.jdStart, appState.jdEnd, CYLINDER_LENGTH);
    const fxBlend = m <= 0.5 ? 0 : ((m - 0.5) / 0.5) * clamp(fxRaw, -2.9, 2.9);
    sceneApi.setZoom(zTarget, immediate);
    sceneApi.setFocusX(fxBlend, immediate);
  }
}

function bindEvents() {
  el.personaSelect.addEventListener("change", (e) => {
    selectProfile(e.target.value);
  });

  el.scopeToggle.addEventListener("click", () => {
    setScope(appState.scope === "decade" ? "year" : "decade");
  });

  el.layersBtn.addEventListener("click", () => {
    if (el.layersDrawer.hidden) openDrawer(el.layersDrawer, el.layersBtn);
    else closeAllDrawers();
  });
  el.layersClose.addEventListener("click", closeAllDrawers);

  el.auditBtn.addEventListener("click", () => {
    if (el.auditDrawer.hidden) openDrawer(el.auditDrawer, el.auditBtn);
    else closeAllDrawers();
  });
  el.auditClose.addEventListener("click", closeAllDrawers);
  el.inspectorClose.addEventListener("click", closeAllDrawers);

  el.audioBtn.addEventListener("click", () => {
    const next = !sonification.isEnabled();
    sonification.setEnabled(next);
    el.audioBtn.setAttribute("aria-pressed", String(next));
    el.audioScope.hidden = !next;
    sceneApi.setAudioActive(next);
    if (next) {
      updateSonificationFromState();
    } else if (scopeCtx) {
      scopeCtx.clearRect(0, 0, el.audioScope.width, el.audioScope.height);
    }
  });

  el.dirBtn?.addEventListener("click", () => {
    setPlayDirectionState(appState.playDirection >= 0 ? -1 : 1);
  });

  el.speedBtn?.addEventListener("click", () => {
    const idx = PLAY_SPEEDS.indexOf(appState.playSpeed);
    const next = PLAY_SPEEDS[(idx + 1) % PLAY_SPEEDS.length];
    setPlaySpeedState(next);
  });

  el.extrudeBtn?.addEventListener("click", () => {
    setExtrudeTrailState(!appState.extrudeTrail);
  });

  el.movePlaneBtn?.addEventListener("click", () => {
    setTimeFrameState(appState.timeFrame === "flow" ? "static" : "flow");
  });

  el.titlesBtn?.addEventListener("click", () => {
    setTitlesState(!appState.showPlanetLabels);
  });

  el.skySpinBtn?.addEventListener("click", () => {
    setSkySpinState(!appState.skySpin);
  });

  el.playBtn.addEventListener("click", () => {
    const next = !appState.isPlaying;
    appState.isPlaying = next;
    appState.lastPlayTs = 0;
    appState.lastAspectTickTs = 0;
    el.playBtn.textContent = next ? "Pause" : "Play";
    el.playBtn.setAttribute("aria-pressed", String(next));
    if (next && sonification.isEnabled()) {
      sonification.ensureResumed();
    }
    sceneApi.setPlaying(next);
  });

  for (const btn of el.morphBtns) {
    btn.addEventListener("click", () => {
      if (btn.dataset.torus === "1") {
        setTorusModeUI(true);
      } else {
        const m = Number.parseFloat(btn.dataset.morph || "0");
        setMorphUI(m);
      }
    });
  }

  el.morphSlider.addEventListener("input", (e) => {
    setMorphUI(Number.parseFloat(e.target.value));
  });

  for (const btn of el.visualBtns) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.visual;
      if (mode !== "photon" && mode !== "archival") return;
      if (mode === appState.visualMode) return;
      appState.visualMode = mode;
      applyThemeChrome();
    });
  }

  for (const btn of el.tintBtns) {
    btn.addEventListener("click", () => {
      const tint = btn.dataset.tint;
      if (tint !== "tinted" && tint !== "mono") return;
      if (tint === appState.signalTint) return;
      appState.signalTint = tint;
      applyThemeChrome();
    });
  }

  el.toggleNoise?.addEventListener("change", (e) => {
    appState.motionNoise = e.target.checked;
    applyThemeChrome();
  });

  el.toggleExtrude?.addEventListener("change", (e) => {
    setExtrudeTrailState(e.target.checked);
  });

  for (const btn of el.timeFrameBtns) {
    btn.addEventListener("click", () => {
      setTimeFrameState(btn.dataset.timeframe);
    });
  }

  for (const btn of el.dirBtns) {
    btn.addEventListener("click", () => {
      setPlayDirectionState(Number.parseInt(btn.dataset.dir || "1", 10));
    });
  }

  el.toggleZodiacArt?.addEventListener("change", (e) => {
    appState.showZodiacArt = e.target.checked;
    sceneApi.setDisplayOptions({ showZodiacArt: appState.showZodiacArt });
  });

  el.toggleSkySpin?.addEventListener("change", (e) => {
    setSkySpinState(e.target.checked);
  });

  el.togglePlanetLabels?.addEventListener("change", (e) => {
    setTitlesState(e.target.checked);
  });

  el.toggleDirections?.addEventListener("change", (e) => {
    setDirectionsState(e.target.checked);
  });

  el.exportBlenderBtn?.addEventListener("click", () => {
    downloadBlenderJson();
  });

  for (const btn of el.nodeBtns) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.node;
      if (mode === appState.nodeMode) return;
      appState.nodeMode = mode;
      for (const b of el.nodeBtns) {
        const active = b.dataset.node === mode;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      }
      requestSampling();
    });
  }

  for (const btn of el.chordBtns) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.chords;
      appState.chordMode = mode;
      for (const b of el.chordBtns) {
        const active = b.dataset.chords === mode;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      }
      recomputeActiveAspects(false);
      sceneApi.setDisplayOptions({ chordMode: mode });
      sceneApi.setFocusState({ activeAspects: appState.activeAspects });
      renderFocusReadout(false);
      updateSonificationFromState();
    });
  }

  el.toggleRings.addEventListener("change", (e) => {
    appState.showNestedRings = e.target.checked;
    sceneApi.setDisplayOptions({ showNestedRings: appState.showNestedRings });
  });

  el.toggleRx.addEventListener("change", (e) => {
    appState.showRx = e.target.checked;
    sceneApi.setDisplayOptions({ showRx: appState.showRx });
  });

  el.resetViewBtn?.addEventListener("click", () => {
    restoreMorphCamera(false);
    closeAllDrawers();
  });

  // Timeline scrub rail pointer + keyboard support.
  const applyScrubClientX = (clientX, exactEval) => {
    const rect = el.scrubContainer.getBoundingClientRect();
    if (rect.width <= 0) return;
    const f = clamp((clientX - rect.left) / rect.width, 0, 1);
    appState.focusJdUtc = appState.jdStart + f * (appState.jdEnd - appState.jdStart);
    recomputeActiveAspects(exactEval);
    sceneApi.setFocusState({
      focusJdUtc: appState.focusJdUtc,
      activeAspects: appState.activeAspects,
    });
    if (el.stage.clientWidth < 600 && sceneApi.getMorph() >= 0.85) {
      const fx =
        appState.timeFrame === "flow"
          ? 0
          : jdToBaseX(appState.focusJdUtc, appState.jdStart, appState.jdEnd, CYLINDER_LENGTH);
      sceneApi.setFocusX(clamp(fx, -2.9, 2.9), false);
    }
    renderFocusReadout(exactEval);
    if (exactEval) updateSonificationFromState();
  };

  el.scrubContainer.addEventListener("pointerdown", (e) => {
    appState.isScrubbing = true;
    const rect = el.scrubContainer.getBoundingClientRect();
    if (rect.width > 0) appState.scrubRailWidth = rect.width;
    if (sonification.isEnabled()) sonification.ensureResumed();
    safeSetPointerCapture(el.scrubContainer, e.pointerId);
    applyScrubClientX(e.clientX, false);
  });
  el.scrubContainer.addEventListener("pointermove", (e) => {
    if (!appState.isScrubbing) return;
    applyScrubClientX(e.clientX, false);
  });
  const endScrub = (e) => {
    if (!appState.isScrubbing) return;
    appState.isScrubbing = false;
    safeReleasePointerCapture(el.scrubContainer, e.pointerId);
    applyScrubClientX(e.clientX, true);
  };
  el.scrubContainer.addEventListener("pointerup", endScrub);
  el.scrubContainer.addEventListener("pointercancel", endScrub);

  el.scrubContainer.addEventListener("keydown", (e) => {
    const span = appState.jdEnd - appState.jdStart;
    if (!(span > 0)) return;
    const step = e.shiftKey ? span * 0.05 : span * 0.01;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      appState.focusJdUtc = clamp(appState.focusJdUtc + step, appState.jdStart, appState.jdEnd);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      appState.focusJdUtc = clamp(appState.focusJdUtc - step, appState.jdStart, appState.jdEnd);
    } else {
      return;
    }
    recomputeActiveAspects(true);
    sceneApi.setFocusState({
      focusJdUtc: appState.focusJdUtc,
      activeAspects: appState.activeAspects,
    });
    renderFocusReadout(true);
    updateSonificationFromState();
  });

  // Canvas 1-finger damped orbit, 2-finger pinch zoom, Shift/right pan, tap pick.
  el.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  el.canvas.addEventListener("pointerdown", (e) => {
    if (sonification.isEnabled()) sonification.ensureResumed();
    // Register pointer before capture so cancelled/synthetic IDs never drop tracking.
    appState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey });
    safeSetPointerCapture(el.canvas, e.pointerId);

    if (appState.activePointers.size === 1) {
      appState.tapCandidate = { x: e.clientX, y: e.clientY, time: performance.now() };
      appState.pinchStartDist = null;
    } else if (appState.activePointers.size === 2) {
      const pts = Array.from(appState.activePointers.values());
      appState.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      appState.pinchStartZoom = sceneApi.getZoom();
      appState.tapCandidate = null;
    }
  });

  el.canvas.addEventListener("pointermove", (e) => {
    const prev = appState.activePointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    appState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: prev.button, shift: e.shiftKey });

    if (appState.activePointers.size === 2 && appState.pinchStartDist) {
      const pts = Array.from(appState.activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 4) {
        sceneApi.setZoom(appState.pinchStartZoom * (dist / appState.pinchStartDist));
      }
      return;
    }

    if (appState.tapCandidate && Math.hypot(e.clientX - appState.tapCandidate.x, e.clientY - appState.tapCandidate.y) > 8) {
      appState.tapCandidate = null;
    }

    if (e.shiftKey || prev.button === 2) {
      const panScale = 0.012 / Math.max(sceneApi.getZoom(), 0.4);
      sceneApi.panFocusX(-dx * panScale);
      const nextXBase = jdToBaseX(appState.focusJdUtc, appState.jdStart, appState.jdEnd, CYLINDER_LENGTH);
      if (Number.isFinite(nextXBase)) {
        // Keep focusX pan smooth without overriding scrub rail unintentionally.
      }
    } else {
      sceneApi.nudgeOrbit(-dx * 0.0065, dy * 0.0055);
      el.morphSlider.value = String(sceneApi.getMorph());
      updateMorphButtonsUI(sceneApi.getMorph());
    }
  });

  const endCanvasPointer = (e) => {
    const wasSingleTap =
      appState.tapCandidate &&
      appState.activePointers.size === 1 &&
      performance.now() - appState.tapCandidate.time < 320;
    appState.activePointers.delete(e.pointerId);
    if (appState.activePointers.size < 2) appState.pinchStartDist = null;
    safeReleasePointerCapture(el.canvas, e.pointerId);

    if (wasSingleTap) {
      const pick = sceneApi.pickAtClientPoint(e.clientX, e.clientY);
      if (pick?.pickType === "aspect" && pick.aspect) {
        inspectAspect(pick.aspect);
      } else if (pick?.pickType === "return_pin" && pick.ret) {
        appState.focusJdUtc = clamp(pick.ret.jdUtc, appState.jdStart, appState.jdEnd);
        appState.selectedBody = pick.ret.body;
        recomputeActiveAspects(true);
        sceneApi.setFocusState({
          focusJdUtc: appState.focusJdUtc,
          activeAspects: appState.activeAspects,
          selectedBody: appState.selectedBody,
        });
        renderFocusReadout(true);
        inspectBody({ body: pick.ret.body });
      } else if (pick?.body) {
        inspectBody(pick);
      } else if (appState.selectedBody) {
        appState.selectedBody = null;
        sceneApi.setFocusState({ selectedBody: null });
        renderFocusReadout(false);
      }
    }
    appState.tapCandidate = null;
  };
  el.canvas.addEventListener("pointerup", endCanvasPointer);
  el.canvas.addEventListener("pointercancel", endCanvasPointer);

  el.canvas.addEventListener("dblclick", () => {
    restoreMorphCamera(false);
  });

  el.canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0014);
      sceneApi.setZoom(sceneApi.getZoom() * factor);
    },
    { passive: false }
  );

  const handleResize = () => {
    syncDockHeightVar();
    sceneApi.resize(el.stage.clientWidth, el.stage.clientHeight);
    labelOverlay.resize(el.stage.clientWidth, el.stage.clientHeight, window.devicePixelRatio || 1);
  };
  window.addEventListener("resize", handleResize);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(handleResize).observe(el.stage);
    if (el.bottomDock) new ResizeObserver(syncDockHeightVar).observe(el.bottomDock);
  }
  syncDockHeightVar();

  document.addEventListener("visibilitychange", () => {
    const hidden = document.hidden;
    sceneApi.setSuspended(hidden);
    sonification.handleVisibilityChange(hidden);
  });
}

function init() {
  appState.profiles = loadAvailableProfiles();
  if (!appState.profiles.some((p) => p.id === appState.activeProfileId)) {
    appState.activeProfileId = appState.profiles[0]?.id || "rowan";
  }
  populateProfileSelect();
  renderAuditDrawer();
  bindEvents();
  syncMotionControlsUI();
  applyThemeChrome();
  sceneApi.resize(el.stage.clientWidth, el.stage.clientHeight);
  labelOverlay.resize(el.stage.clientWidth, el.stage.clientHeight, window.devicePixelRatio || 1);
  setMorphUI(0, true);
  selectProfile(appState.activeProfileId);

  // Read-only QA inspection hook (does not mutate production globals).
  window.__PATHFINDR_WAVEFORM__ = {
    getState: () => ({
      profileId: appState.activeProfileId,
      scope: appState.scope,
      nodeMode: appState.nodeMode,
      chordMode: appState.chordMode,
      visualMode: appState.visualMode,
      signalTint: appState.signalTint,
      motionNoise: appState.motionNoise,
      timeFrame: appState.timeFrame,
      torusMode: appState.torusMode,
      extrudeTrail: appState.extrudeTrail,
      playDirection: appState.playDirection,
      playSpeed: appState.playSpeed,
      showZodiacArt: appState.showZodiacArt,
      skySpin: appState.skySpin,
      showPlanetLabels: appState.showPlanetLabels,
      showDirections: appState.showDirections,
      isPlaying: appState.isPlaying,
      audioEnabled: sonification.isEnabled(),
      audioRunning: sonification.isRunning(),
      focusDate: jdToIsoDate(appState.focusJdUtc),
      returnCount: appState.returns.length,
      stationCount: appState.stations.length,
      aspectCount: appState.activeAspects.length,
      scene: sceneApi.getDebugState(),
    }),
    setMorph: (m, immediate = false) => setMorphUI(m, immediate),
    setTorusMode: (on, immediate = false) => setTorusModeUI(on, immediate),
    setScope: (s) => setScope(s),
    setVisualMode: (mode) => {
      if (mode === "photon" || mode === "archival") {
        appState.visualMode = mode;
        applyThemeChrome();
      }
    },
    setSignalTint: (tint) => {
      if (tint === "tinted" || tint === "mono") {
        appState.signalTint = tint;
        applyThemeChrome();
      }
    },
    setMotionNoise: (on) => {
      appState.motionNoise = Boolean(on);
      applyThemeChrome();
    },
    setTimeFrame: (tf) => setTimeFrameState(tf),
    setExtrudeTrail: (on) => setExtrudeTrailState(on),
    setPlayDirection: (dir) => setPlayDirectionState(dir),
    setPlaySpeed: (spd) => setPlaySpeedState(spd),
    setZodiacArt: (on) => {
      appState.showZodiacArt = Boolean(on);
      if (el.toggleZodiacArt) el.toggleZodiacArt.checked = appState.showZodiacArt;
      sceneApi.setDisplayOptions({ showZodiacArt: appState.showZodiacArt });
    },
    setSkySpin: (on) => setSkySpinState(on),
    setPlanetLabels: (on) => setTitlesState(on),
    setDirections: (on) => setDirectionsState(on),
    buildBlenderExport: () => buildCurrentBlenderPayload(),
    setProfile: (id) => {
      el.personaSelect.value = id;
      selectProfile(id);
    },
    openDrawer: (name) => {
      if (name === "layers") openDrawer(el.layersDrawer, el.layersBtn);
      else if (name === "audit") openDrawer(el.auditDrawer, el.auditBtn);
      else closeAllDrawers();
    },
    jumpToDate: (isoDate) => {
      const ms = Date.parse(`${isoDate}T12:00:00Z`);
      if (!Number.isFinite(ms)) return false;
      const jd = ms / 86400000 + 2440587.5;
      appState.focusJdUtc = clamp(jd, appState.jdStart, appState.jdEnd);
      recomputeActiveAspects(true);
      sceneApi.setFocusState({
        focusJdUtc: appState.focusJdUtc,
        activeAspects: appState.activeAspects,
      });
      renderFocusReadout(true);
      updateSonificationFromState();
      return true;
    },
  };
}

init();
