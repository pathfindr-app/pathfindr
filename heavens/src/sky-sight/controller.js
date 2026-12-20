/**
 * Map of the Heavens — Unified Sky Sight Controller (Mode A + Mode B)
 * =====================================================================
 * Orchestrates BOTH Sky Sight experiences from a single minimal HUD:
 *   - Mode A (`"a"`): Live Astrolabe / Compass Sight inside the existing
 *     zenith planisphere (`mode-a-sight.js`), smoothly rotating the chart so
 *     top-of-screen matches device compass bearing, projecting the brass
 *     reticle onto `(azDeg, altDeg)`, and tracing constellations via `uFocusTex`.
 *   - Mode B (`"b"`): True First-Person 3D Sky Dome / Live Camera AR Trace
 *     renderer (`sky-sight-dome.js`) with 5-tier faceted stars, engraved
 *     constellations, planets/Moon, horizon compass ring, center brass reticle,
 *     and 1-tap toggle between themed Dark Sky Dome and Live Camera AR Overlay.
 *
 * Restores 100% of prior app/camera/focus/veil/playback state cleanly on exit
 * and releases all WebGL, camera track, and sensor listeners without leaks.
 */

import { DEFAULT_PRESET_ID } from "../render/presets.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { createSkySightDome } from "../render/sky-sight-dome.js";
import { createModeASight, getCardinalDirection, mod360, shortestAngleDeltaDeg } from "./mode-a-sight.js";
import { createSkySightSensors } from "./sensors.js";
import { createSkyTargetResolver, formatAzAlt } from "./target-resolver.js";

const CARDINAL_CALIBRATION_DEFS = Object.freeze([
  { key: "N", label: "North", deg: 0 },
  { key: "E", label: "East", deg: 90 },
  { key: "S", label: "South", deg: 180 },
  { key: "W", label: "West", deg: 270 },
]);

function getCardinalDef(deg) {
  const d = mod360(toFiniteNumberOrNull(deg) ?? 180);
  return CARDINAL_CALIBRATION_DEFS.find((c) => Math.abs(shortestAngleDeltaDeg(c.deg, d)) < 45)
    || CARDINAL_CALIBRATION_DEFS[2];
}

function buildCenterReticleMarkup() {
  const ticks = [];
  const deg2rad = Math.PI / 180;
  for (let deg = 0; deg < 360; deg += 15) {
    const isMajor = deg % 90 === 0;
    const isMid = deg % 45 === 0;
    const rIn = isMajor ? 47 : isMid ? 51 : 53.5;
    const rOut = isMajor ? 61 : 58;
    const rad = (deg - 90) * deg2rad;
    const x1 = (Math.cos(rad) * rIn).toFixed(2);
    const y1 = (Math.sin(rad) * rIn).toFixed(2);
    const x2 = (Math.cos(rad) * rOut).toFixed(2);
    const y2 = (Math.sin(rad) * rOut).toFixed(2);
    ticks.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${isMajor ? "reticle-tick-major" : "reticle-tick-minor"}"/>`
    );
  }
  return `
    <svg class="sky-sight-reticle-svg" viewBox="-76 -76 152 152" width="124" height="124" focusable="false">
      <g class="reticle-dial">
        <circle cx="0" cy="0" r="58" class="reticle-ring-outer"/>
        <circle cx="0" cy="0" r="49" class="reticle-ring-inner"/>
        <g class="reticle-ticks">${ticks.join("")}</g>
      </g>
      <g class="reticle-crosshairs">
        <line x1="-45" y1="0" x2="-19" y2="0" class="reticle-crosshair"/>
        <line x1="19" y1="0" x2="45" y2="0" class="reticle-crosshair"/>
        <line x1="0" y1="-45" x2="0" y2="-19" class="reticle-crosshair"/>
        <line x1="0" y1="19" x2="0" y2="45" class="reticle-crosshair"/>
        <line x1="-14" y1="0" x2="-7.5" y2="0" class="reticle-crosshair-fine"/>
        <line x1="7.5" y1="0" x2="14" y2="0" class="reticle-crosshair-fine"/>
        <line x1="0" y1="-14" x2="0" y2="-7.5" class="reticle-crosshair-fine"/>
        <line x1="0" y1="7.5" x2="0" y2="14" class="reticle-crosshair-fine"/>
      </g>
      <g class="reticle-aperture">
        <circle cx="0" cy="0" r="18" class="reticle-ring-aperture"/>
        <circle cx="0" cy="0" r="5.5" class="reticle-eye"/>
        <circle cx="0" cy="0" r="1.4" class="reticle-pinpoint"/>
      </g>
      <g class="reticle-brackets">
        <path d="M -25 -15 L -25 -25 L -15 -25" class="reticle-bracket"/>
        <path d="M 15 -25 L 25 -25 L 25 -15" class="reticle-bracket"/>
        <path d="M 25 15 L 25 25 L 15 25" class="reticle-bracket"/>
        <path d="M -15 25 L -25 25 L -25 15" class="reticle-bracket"/>
      </g>
    </svg>
  `;
}

function formatLatLonCompact(latDeg, lonDeg) {
  const latH = latDeg >= 0 ? "N" : "S";
  const lonH = lonDeg >= 0 ? "E" : "W";
  return `${Math.abs(latDeg).toFixed(2)}\u00b0${latH} ${Math.abs(lonDeg).toFixed(2)}\u00b0${lonH}`;
}

export function createSkySightController({
  stageEl = null,
  canvasSlotEl = null,
  engine = null,
  catalogs = null,
  getSkyState = null,
  getCurrentViewState = null,
  getPreset = () => DEFAULT_PRESET_ID,
  getSkyVeilMode = () => "figures",
  applyLocationProfile = null,
  onInspectEntity = null,
  onModeChange = null,
  onCloseTransientUi = null,
  soundEngine = null,
} = {}) {
  const resolver = createSkyTargetResolver({ catalogs });
  const sensors = createSkySightSensors({
    useSimulatedAim: false,
    onCameraChange: () => syncUiState(),
  });

  let modeA = null;
  let dome = null;
  let domeStageEl = null;
  let domeReticleEl = null;
  let hudEl = null;
  let hudRefs = null;

  let active = false;
  let currentMode = "a"; // "a" | "b"
  let arEnabled = false;
  let gpsLocked = false;
  let gpsAcquiring = false;
  let gpsLabelText = "";
  let gpsStatusHint = "";
  let sensorPermissionNeeded =
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof DeviceOrientationEvent.requestPermission === "function";

  let sessionSnapshot = null;
  let modeRafId = null;
  let lastLoopAt = 0;

  // Mode B trace & target state
  const domeTracedSet = new Set();
  let domeTarget = null;
  let lastDomeTargetKey = "";
  let lastDomeCardinalIdx = -1;
  let lastTelemetry = null;
  let domeFovDeg = 62;

  // Calibration UI & directional edge-glow guidance state
  let calibrationOpen = false;
  let selectedCardinalDeg = 180; // Default: South (front = top of circle)
  let calStatusFeedback = "";
  let calFeedbackTimer = null;

  // Drag / pinch interaction state for Mode B (and Mode A fallback)
  let domePointerId = null;
  let domeLastX = 0;
  let domeLastY = 0;
  const domePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartFov = 62;

  function ensureModeA() {
    if (modeA) return modeA;
    modeA = createModeASight({
      hostEl: canvasSlotEl || stageEl || (typeof document !== "undefined" ? document.body : null),
      engine,
      sensors,
      resolver,
      onSelectEntity: () => syncTelemetryBar(),
      onTraceChange: () => syncUiState(),
    });
    return modeA;
  }

  function ensureHud() {
    if (hudEl || typeof document === "undefined") return;
    const host = stageEl || document.body;

    hudEl = document.createElement("section");
    hudEl.id = "sky-sight-hud";
    hudEl.className = "sky-sight-hud";
    hudEl.hidden = true;
    hudEl.setAttribute("aria-label", "Sky Sight Live Observation Controls");

    hudEl.innerHTML = `
      <header class="sky-sight-topbar">
        <div class="sky-sight-mode-switch" role="tablist" aria-label="Sky Sight mode">
          <button id="btn-skysight-mode-a" class="sky-sight-mode-btn is-active" type="button" role="tab" aria-selected="true" data-sight-mode="a">Compass Sight</button>
          <button id="btn-skysight-mode-b" class="sky-sight-mode-btn" type="button" role="tab" aria-selected="false" data-sight-mode="b">3D Sky Dome</button>
        </div>

        <span class="sky-sight-bar-divider sky-sight-bar-divider--top" aria-hidden="true"></span>

        <div class="sky-sight-gps-chip">
          <button id="btn-skysight-gps" class="sky-sight-gps-btn" type="button" aria-pressed="false" title="Lock sky to your live GPS coordinates">Use GPS</button>
          <span id="skysight-coords" class="sky-sight-coords" aria-live="polite">Maui, Hawai\u02bbi</span>
        </div>

        <span class="sky-sight-bar-divider sky-sight-bar-divider--top" aria-hidden="true"></span>

        <button id="btn-skysight-gyro" class="sky-sight-ctrl-btn sky-sight-sensor-btn" type="button" title="Enable or toggle device compass and drag aim">Compass</button>

        <button id="btn-skysight-exit" class="sky-sight-exit-btn" type="button" title="Exit Sky Sight (Esc)">Exit &times;</button>
      </header>

      <div id="skysight-cal-glow-ring" class="skysight-cal-glow-ring" hidden aria-hidden="true">
        <svg class="skysight-cal-glow-svg" viewBox="-112 -112 224 224" focusable="false">
          <circle cx="0" cy="0" r="102" class="skysight-cal-glow-track"/>
          <g class="skysight-cal-arc skysight-cal-arc--top">
            <path d="M -38 -94.6 A 102 102 0 0 1 38 -94.6" class="skysight-cal-arc-stroke"/>
            <circle cx="0" cy="-102" r="5.5" class="skysight-cal-orb"/>
          </g>
          <g class="skysight-cal-arc skysight-cal-arc--right">
            <path d="M 94.6 -38 A 102 102 0 0 1 94.6 38" class="skysight-cal-arc-stroke"/>
            <circle cx="102" cy="0" r="5.5" class="skysight-cal-orb"/>
          </g>
          <g class="skysight-cal-arc skysight-cal-arc--bottom">
            <path d="M 38 94.6 A 102 102 0 0 1 -38 94.6" class="skysight-cal-arc-stroke"/>
            <circle cx="0" cy="102" r="5.5" class="skysight-cal-orb"/>
          </g>
          <g class="skysight-cal-arc skysight-cal-arc--left">
            <path d="M -94.6 38 A 102 102 0 0 1 -94.6 -38" class="skysight-cal-arc-stroke"/>
            <circle cx="-102" cy="0" r="5.5" class="skysight-cal-orb"/>
          </g>
        </svg>
        <div id="skysight-cal-glow-cue" class="skysight-cal-glow-cue"></div>
      </div>

      <div class="sky-sight-bottom-stack">
        <section id="skysight-cal-panel" class="skysight-cal-panel" hidden aria-label="Compass calibration">
          <div class="skysight-cal-head">
            <span class="skysight-cal-title">Calibrate Heading</span>
            <span id="skysight-cal-badge" class="skysight-cal-badge">Checking</span>
            <button id="btn-skysight-cal-close" class="skysight-cal-close" type="button" aria-label="Close calibration">&times;</button>
          </div>
          <div class="skysight-cal-fig8">
            <svg class="skysight-fig8-svg" viewBox="0 0 40 18" width="32" height="14" aria-hidden="true" focusable="false">
              <path d="M20 9 C15 2 5 2 5 9 C5 16 15 16 20 9 C25 2 35 2 35 9 C35 16 25 16 20 9 Z" fill="none" stroke="currentColor" stroke-width="1.2"/>
            </svg>
            <span id="skysight-cal-hint" class="skysight-cal-hint">Trace a gentle figure-8, or lock a cardinal below.</span>
          </div>
          <div class="skysight-cal-cardinals" role="group" aria-label="Select cardinal at top of circle">
            <button class="skysight-cardinal-btn" type="button" data-cal-cardinal="0" aria-pressed="false">N</button>
            <button class="skysight-cardinal-btn" type="button" data-cal-cardinal="90" aria-pressed="false">E</button>
            <button class="skysight-cardinal-btn is-active" type="button" data-cal-cardinal="180" aria-pressed="true">S</button>
            <button class="skysight-cardinal-btn" type="button" data-cal-cardinal="270" aria-pressed="false">W</button>
          </div>
          <p id="skysight-cal-instruction" class="skysight-cal-instruction">Face South (top of circle), then lock heading</p>
          <div class="skysight-cal-actions">
            <button id="btn-skysight-cal-lock" class="sky-sight-ctrl-btn skysight-cal-lock-btn" type="button">Lock South Here</button>
            <button id="btn-skysight-cal-reset" class="sky-sight-ctrl-btn skysight-cal-reset-btn" type="button">Reset Lock</button>
          </div>
        </section>

        <div id="skysight-telemetry" class="sky-sight-telemetry-badge" aria-live="polite">
          <span id="skysight-telemetry-name" class="sky-sight-telemetry-name">Sweep the Heavens</span>
          <span id="skysight-telemetry-meta" class="sky-sight-telemetry-meta">0\u00b0 N \u00b7 +45.0\u00b0</span>
        </div>

        <nav class="sky-sight-bottombar" aria-label="Sky Sight actions">
          <button id="btn-skysight-aperture" class="sky-sight-ctrl-btn" type="button" aria-pressed="false" title="Toggle close-up aperture zoom lock">Aperture Zoom</button>
          <button id="btn-skysight-ar" class="sky-sight-ctrl-btn" type="button" aria-pressed="false" hidden title="Toggle live camera AR overlay">Camera AR</button>
          <button id="btn-skysight-calibrate" class="sky-sight-ctrl-btn skysight-calibrate-trigger" type="button" aria-pressed="false" aria-controls="skysight-cal-panel" title="Calibrate compass heading or lock cardinal direction">
            <span class="skysight-cal-dot" aria-hidden="true"></span>
            <span>Calibrate</span>
          </button>
          <span class="sky-sight-bar-divider sky-sight-bar-divider--bottom" aria-hidden="true"></span>
          <button id="btn-skysight-trace" class="sky-sight-ctrl-btn" type="button" aria-pressed="false" title="Pin and illuminate targeted constellation">
            <span>Trace Figure</span>
            <span id="skysight-trace-count" class="sky-sight-trace-count" data-count="0"></span>
          </button>
          <button id="btn-skysight-clear-traces" class="sky-sight-ctrl-btn" type="button" hidden title="Clear pinned traces">Clear</button>
          <button id="btn-skysight-inspect" class="sky-sight-ctrl-btn" type="button" hidden title="Open constellation or planet details">Lore</button>
        </nav>
      </div>
    `;

    host.appendChild(hudEl);

    hudRefs = {
      btnModeA: hudEl.querySelector("#btn-skysight-mode-a"),
      btnModeB: hudEl.querySelector("#btn-skysight-mode-b"),
      btnGps: hudEl.querySelector("#btn-skysight-gps"),
      coordsEl: hudEl.querySelector("#skysight-coords"),
      btnGyro: hudEl.querySelector("#btn-skysight-gyro"),
      btnExit: hudEl.querySelector("#btn-skysight-exit"),
      telemetryEl: hudEl.querySelector("#skysight-telemetry"),
      telemetryNameEl: hudEl.querySelector("#skysight-telemetry-name"),
      telemetryMetaEl: hudEl.querySelector("#skysight-telemetry-meta"),
      btnAperture: hudEl.querySelector("#btn-skysight-aperture"),
      btnAr: hudEl.querySelector("#btn-skysight-ar"),
      btnCalibrate: hudEl.querySelector("#btn-skysight-calibrate"),
      calGlowRingEl: hudEl.querySelector("#skysight-cal-glow-ring"),
      calGlowCueEl: hudEl.querySelector("#skysight-cal-glow-cue"),
      calPanelEl: hudEl.querySelector("#skysight-cal-panel"),
      calBadgeEl: hudEl.querySelector("#skysight-cal-badge"),
      calHintEl: hudEl.querySelector("#skysight-cal-hint"),
      calInstructionEl: hudEl.querySelector("#skysight-cal-instruction"),
      btnCalClose: hudEl.querySelector("#btn-skysight-cal-close"),
      btnCalLock: hudEl.querySelector("#btn-skysight-cal-lock"),
      btnCalReset: hudEl.querySelector("#btn-skysight-cal-reset"),
      cardinalBtns: Array.from(hudEl.querySelectorAll("[data-cal-cardinal]")),
      btnTrace: hudEl.querySelector("#btn-skysight-trace"),
      traceCountEl: hudEl.querySelector("#skysight-trace-count"),
      btnClearTraces: hudEl.querySelector("#btn-skysight-clear-traces"),
      btnInspect: hudEl.querySelector("#btn-skysight-inspect"),
    };

    hudRefs.btnModeA?.addEventListener("click", (e) => {
      e.stopPropagation();
      setMode("a");
    });
    hudRefs.btnModeB?.addEventListener("click", (e) => {
      e.stopPropagation();
      setMode("b");
    });
    hudRefs.btnGps?.addEventListener("click", (e) => {
      e.stopPropagation();
      requestGps();
    });
    hudRefs.btnGyro?.addEventListener("click", (e) => {
      e.stopPropagation();
      const orient = sensors.getOrientationState();
      if (orient.hasLiveSensor) {
        const turnOffSensor = orient.mode === "sensor";
        sensors.setUseSimulatedAim(turnOffSensor);
        if (!turnOffSensor) {
          sensors.startOrientation();
        }
        syncUiState();
      } else if (orient.permissionState === "prompt" || orient.permissionState === "denied") {
        requestOrientationAccess();
      } else {
        // Desktop / non-gyro browser: keep drag aim clean without re-calling iOS permission prompts
        sensors.setUseSimulatedAim(true);
        syncUiState();
      }
    });
    hudRefs.btnExit?.addEventListener("click", (e) => {
      e.stopPropagation();
      exit();
    });
    hudRefs.btnAperture?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleApertureZoom();
    });
    hudRefs.btnAr?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleAr();
    });
    hudRefs.btnCalibrate?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleCalibrationPanel();
    });
    hudRefs.btnCalClose?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleCalibrationPanel(false);
    });
    hudRefs.cardinalBtns?.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const deg = toFiniteNumberOrNull(btn.dataset.calCardinal);
        if (deg !== null) {
          selectedCardinalDeg = mod360(deg);
          modeA?.setCalibrationGuidance?.({ active: calibrationOpen, targetCardinalDeg: selectedCardinalDeg });
          sensors.triggerHaptic("tick");
          syncUiState();
          syncGlowRing();
        }
      });
    });
    hudRefs.btnCalLock?.addEventListener("click", (e) => {
      e.stopPropagation();
      calibrateToCardinal(selectedCardinalDeg);
    });
    hudRefs.btnCalReset?.addEventListener("click", (e) => {
      e.stopPropagation();
      clearManualHeadingOffset();
    });
    hudRefs.btnTrace?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTrace();
    });
    hudRefs.btnClearTraces?.addEventListener("click", (e) => {
      e.stopPropagation();
      clearTraces();
    });
    hudRefs.btnInspect?.addEventListener("click", (e) => {
      e.stopPropagation();
      const target = getActiveTarget();
      if (target && typeof onInspectEntity === "function") {
        onInspectEntity(target);
      }
    });
  }

  function ensureDomeStage() {
    if (typeof document === "undefined") return;
    if (!domeStageEl) {
      domeStageEl = document.createElement("div");
      domeStageEl.id = "sky-sight-dome-stage";
      domeStageEl.className = "sky-sight-dome-stage";
      domeStageEl.hidden = true;
      const host = stageEl || document.body;
      host.appendChild(domeStageEl);
      attachDomeInteractions(domeStageEl);
    }
    if (!dome) {
      dome = createSkySightDome({
        containerEl: domeStageEl,
        catalogs,
        resolver,
        initialPreset: getPreset() || DEFAULT_PRESET_ID,
        initialSkyVeil: getSkyVeilMode() || "figures",
      });
      const sky = getSkyState?.();
      if (sky) dome.setSkyState(sky);
      domeFovDeg = 62;
      dome.setFov(domeFovDeg);
    }
    if (!domeReticleEl) {
      domeReticleEl = document.createElement("div");
      domeReticleEl.id = "sky-sight-dome-reticle";
      domeReticleEl.className = "sky-sight-dome-reticle";
      domeReticleEl.setAttribute("aria-hidden", "true");
      domeReticleEl.innerHTML = buildCenterReticleMarkup();
      domeStageEl.appendChild(domeReticleEl);
    }
  }

  function teardownDomeStage() {
    sensors.stopCamera();
    arEnabled = false;
    if (dome) {
      dome.dispose();
      dome = null;
    }
    if (domeReticleEl) {
      domeReticleEl.remove();
      domeReticleEl = null;
    }
    if (domeStageEl) {
      domeStageEl.remove();
      domeStageEl = null;
    }
    domePointers.clear();
    domePointerId = null;
    domeTarget = null;
    lastDomeTargetKey = "";
  }

  function attachDomeInteractions(el) {
    el.addEventListener("pointerdown", (e) => {
      if (!active || currentMode !== "b") return;
      domePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore in synthetic environments
      }
      if (domePointers.size === 1) {
        domePointerId = e.pointerId;
        domeLastX = e.clientX;
        domeLastY = e.clientY;
      } else if (domePointers.size === 2) {
        const pts = Array.from(domePointers.values());
        pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchStartFov = domeFovDeg;
      }
    });

    el.addEventListener("pointermove", (e) => {
      if (!active || currentMode !== "b") return;
      if (!domePointers.has(e.pointerId)) return;
      domePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (domePointers.size === 2 && pinchStartDist > 10) {
        const pts = Array.from(domePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const nextFov = Math.max(28, Math.min(92, pinchStartFov * (pinchStartDist / Math.max(10, dist))));
        domeFovDeg = nextFov;
        dome?.setFov(nextFov);
        return;
      }

      if (e.pointerId !== domePointerId) return;
      const dx = e.clientX - domeLastX;
      const dy = e.clientY - domeLastY;
      domeLastX = e.clientX;
      domeLastY = e.clientY;
      const w = Math.max(240, el.clientWidth || window.innerWidth || 800);
      const h = Math.max(240, el.clientHeight || window.innerHeight || 600);
      const fovInfo = dome?.getFovInfo?.();
      const vFov = fovInfo?.effectiveFovDeg ?? domeFovDeg;
      const hFov = fovInfo?.hFovDeg ?? vFov * (w / h);
      const degPerPxX = hFov / w;
      const degPerPxY = vFov / h;
      sensors.nudgeSimulatedAim(-dx * degPerPxX, dy * degPerPxY, 0);
    });

    const releasePtr = (e) => {
      domePointers.delete(e.pointerId);
      if (e.pointerId === domePointerId) {
        domePointerId = null;
      }
    };
    el.addEventListener("pointerup", releasePtr);
    el.addEventListener("pointercancel", releasePtr);

    el.addEventListener(
      "wheel",
      (e) => {
        if (!active || currentMode !== "b") return;
        e.preventDefault();
        domeFovDeg = Math.max(28, Math.min(92, domeFovDeg + e.deltaY * 0.04));
        dome?.setFov(domeFovDeg);
      },
      { passive: false }
    );
  }

  function getActiveTarget() {
    if (!active) return null;
    return currentMode === "b" ? domeTarget : modeA?.getActiveTarget?.() || null;
  }

  function getTracedIds() {
    if (currentMode === "b") return Array.from(domeTracedSet);
    return modeA?.getTracedIds?.() || [];
  }

  function syncTelemetryBar() {
    if (!hudRefs || !active) return;
    const t = lastTelemetry || {};
    const azDeg = t.azDeg ?? 0;
    const altDeg = t.altDeg ?? 45;
    const azStr = formatAzAlt(azDeg, altDeg);
    const target = t.target || null;
    const belowHorizon = Boolean(t.belowHorizon);

    if (hudRefs.telemetryEl) {
      hudRefs.telemetryEl.classList.toggle("is-locked", Boolean(target));
      hudRefs.telemetryEl.classList.toggle("is-below-horizon", belowHorizon);
    }

    if (target) {
      if (hudRefs.telemetryNameEl) hudRefs.telemetryNameEl.textContent = target.name || "Celestial Target";
      const isNarrow = typeof window !== "undefined" && window.innerWidth <= 560;
      const extra = [azStr];
      if (target.subtitle) {
        const sub = isNarrow
          ? String(target.subtitle).replace(/\s*illuminated/gi, "")
          : target.subtitle;
        extra.push(sub);
      } else if (target.constellation) {
        extra.push(target.constellation);
      }
      const magNum = toFiniteNumberOrNull(target.mag);
      if (
        !isNarrow &&
        magNum !== null &&
        !String(target.subtitle || "").includes("Mag")
      ) {
        extra.push(`Mag ${magNum.toFixed(1)}`);
      }
      if (belowHorizon) extra.push("Below Horizon");
      if (hudRefs.telemetryMetaEl) hudRefs.telemetryMetaEl.textContent = extra.join(" \u00b7 ");
    } else {
      if (hudRefs.telemetryNameEl) {
        hudRefs.telemetryNameEl.textContent = belowHorizon ? "Below Horizon" : "Sweep the Heavens";
      }
      if (hudRefs.telemetryMetaEl) {
        hudRefs.telemetryMetaEl.textContent = `${azStr} \u00b7 ${getCardinalDirection(azDeg)} Sky`;
      }
    }

    if (hudRefs.btnInspect) {
      hudRefs.btnInspect.hidden = !(target && (target.constellationEntityIdx || target.entityIndex));
    }
    syncGlowRing();
  }

  function syncGlowRing() {
    if (!hudRefs?.calGlowRingEl || !active) return;
    const ringEl = hudRefs.calGlowRingEl;
    const cueEl = hudRefs.calGlowCueEl;
    const orient = sensors.getOrientationState();
    const heading = toFiniteNumberOrNull(lastTelemetry?.headingDeg) ?? toFiniteNumberOrNull(orient.headingDeg);
    const alt = toFiniteNumberOrNull(lastTelemetry?.altDeg) ?? toFiniteNumberOrNull(orient.altDeg);

    let direction = null;
    let cueText = "";

    if (calibrationOpen && heading !== null) {
      const def = getCardinalDef(selectedCardinalDeg);
      const deltaDeg = shortestAngleDeltaDeg(heading, def.deg);
      if (Math.abs(deltaDeg) <= 8) {
        direction = "aligned";
        cueText = `${def.label} Aligned \u2713`;
      } else if (deltaDeg > 0) {
        direction = "right";
        cueText = "Turn Right \u21BB";
      } else {
        direction = "left";
        cueText = "Turn Left \u21BA";
      }
    } else if (alt !== null && alt < 0) {
      direction = "up";
      cueText = "Tilt Up \u2191";
    }

    if (!direction) {
      ringEl.hidden = true;
      ringEl.dataset.dir = "";
      return;
    }

    // Position glow ring squarely around the live circular sky aperture (Mode A disc or Mode B viewport)
    const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
    const vh = typeof window !== "undefined" ? window.innerHeight : 768;
    const bounds = currentMode === "a" ? engine?.getPosterScreenBounds?.() : null;
    const cx = toFiniteNumberOrNull(bounds?.discCenterX) ?? vw * 0.5;
    const cy = toFiniteNumberOrNull(bounds?.discCenterY) ?? vh * 0.48;
    const rawR = toFiniteNumberOrNull(bounds?.discRadiusPx) ?? Math.min(vw, vh) * 0.42;
    const sizePx = Math.max(180, Math.min(Math.min(vw, vh) - 18, rawR * 2 + 16));

    ringEl.style.left = `${cx.toFixed(1)}px`;
    ringEl.style.top = `${cy.toFixed(1)}px`;
    ringEl.style.width = `${sizePx.toFixed(1)}px`;
    ringEl.style.height = `${sizePx.toFixed(1)}px`;
    ringEl.dataset.dir = direction;
    ringEl.dataset.cuePos = (cy - sizePx * 0.5) >= 124 ? "above" : "inside";
    ringEl.classList.toggle("is-aligned", direction === "aligned");
    ringEl.hidden = false;

    if (cueEl) {
      cueEl.textContent = cueText;
    }
  }

  function syncCalibrationUi() {
    if (!hudRefs) return;
    const cal = sensors.getCalibrationState();
    const def = getCardinalDef(selectedCardinalDeg);

    if (hudRefs.btnCalibrate) {
      hudRefs.btnCalibrate.classList.toggle("is-active", calibrationOpen);
      hudRefs.btnCalibrate.classList.toggle("is-locked", cal.hasManualLock);
      hudRefs.btnCalibrate.classList.toggle("needs-cal", !cal.hasManualLock && cal.accuracyQuality === "poor");
      hudRefs.btnCalibrate.setAttribute("aria-pressed", String(calibrationOpen));
    }

    if (hudRefs.calPanelEl) {
      hudRefs.calPanelEl.hidden = !calibrationOpen;
    }

    if (hudRefs.calBadgeEl) {
      let badgeLabel = "Compass Ready";
      let badgeTone = "neutral";
      if (cal.hasManualLock) {
        const rounded = Math.round(cal.manualOffsetDeg);
        const sign = rounded >= 0 ? "+" : "";
        badgeLabel = `Manual Lock ${sign}${rounded}\u00b0`;
        badgeTone = "locked";
      } else if (cal.source === "simulated") {
        badgeLabel = "Drag Aim";
        badgeTone = "neutral";
      } else if (cal.accuracyQuality === "good") {
        badgeLabel = "Good";
        badgeTone = "good";
      } else if (cal.accuracyQuality === "fair") {
        badgeLabel = "Fair";
        badgeTone = "fair";
      } else if (cal.accuracyQuality === "poor") {
        badgeLabel = "Needs Calibration";
        badgeTone = "poor";
      }
      hudRefs.calBadgeEl.textContent = badgeLabel;
      hudRefs.calBadgeEl.dataset.tone = badgeTone;
    }

    if (hudRefs.calHintEl) {
      hudRefs.calHintEl.textContent =
        calStatusFeedback || "Trace a gentle figure-8, or lock a cardinal below.";
    }

    if (hudRefs.cardinalBtns) {
      for (const btn of hudRefs.cardinalBtns) {
        const deg = toFiniteNumberOrNull(btn.dataset.calCardinal);
        const isSel = deg !== null && Math.abs(shortestAngleDeltaDeg(deg, def.deg)) < 1;
        btn.classList.toggle("is-active", isSel);
        btn.setAttribute("aria-pressed", String(isSel));
      }
    }

    if (hudRefs.calInstructionEl) {
      hudRefs.calInstructionEl.textContent = `Face ${def.label} (top of circle), then lock heading`;
    }

    if (hudRefs.btnCalLock) {
      hudRefs.btnCalLock.textContent = `Lock ${def.label} Here`;
    }

    if (hudRefs.btnCalReset) {
      hudRefs.btnCalReset.disabled = !cal.hasManualLock;
    }
  }

  function toggleCalibrationPanel(forceOpen = null) {
    calibrationOpen = typeof forceOpen === "boolean" ? forceOpen : !calibrationOpen;
    modeA?.setCalibrationGuidance?.({
      active: calibrationOpen,
      targetCardinalDeg: selectedCardinalDeg,
    });
    sensors.triggerHaptic("tick");
    syncUiState();
    syncGlowRing();
    return calibrationOpen;
  }

  function flashCalFeedback(msg) {
    calStatusFeedback = msg;
    if (calFeedbackTimer) clearTimeout(calFeedbackTimer);
    calFeedbackTimer = setTimeout(() => {
      calStatusFeedback = "";
      calFeedbackTimer = null;
      syncCalibrationUi();
    }, 3200);
  }

  function calibrateToCardinal(targetCardinalDeg = selectedCardinalDeg) {
    const def = getCardinalDef(targetCardinalDeg);
    selectedCardinalDeg = def.deg;
    const res = sensors.calibrateToCardinal(def.deg);
    const rounded = Math.round(res.offsetDeg);
    const sign = rounded >= 0 ? "+" : "";
    flashCalFeedback(`Locked ${def.label} at top of circle (${sign}${rounded}\u00b0).`);
    sensors.triggerHaptic("lock");
    soundEngine?.play?.("tapSoft");
    if (active && currentMode === "a") {
      const t = modeA?.update?.({ skyState: getSkyState?.(), dtSec: 0.016, immediate: true });
      if (t) lastTelemetry = { mode: "a", ...t };
    } else if (active && currentMode === "b") {
      stepModeB(0.016);
    }
    syncUiState();
    syncGlowRing();
    return res;
  }

  function clearManualHeadingOffset() {
    const res = sensors.clearManualHeadingOffset();
    flashCalFeedback("Manual heading lock cleared.");
    sensors.triggerHaptic("tick");
    if (active && currentMode === "a") {
      const t = modeA?.update?.({ skyState: getSkyState?.(), dtSec: 0.016, immediate: true });
      if (t) lastTelemetry = { mode: "a", ...t };
    } else if (active && currentMode === "b") {
      stepModeB(0.016);
    }
    syncUiState();
    syncGlowRing();
    return res;
  }

  function syncUiState() {
    if (!hudRefs) return;
    const isA = currentMode === "a";
    const isB = currentMode === "b";

    hudRefs.btnModeA?.classList.toggle("is-active", isA);
    hudRefs.btnModeA?.setAttribute("aria-selected", String(isA));
    hudRefs.btnModeB?.classList.toggle("is-active", isB);
    hudRefs.btnModeB?.setAttribute("aria-selected", String(isB));

    if (hudRefs.btnAperture) {
      hudRefs.btnAperture.hidden = !isA;
      const zoomOn = Boolean(modeA?.isApertureZoomEnabled?.());
      hudRefs.btnAperture.classList.toggle("is-active", zoomOn);
      hudRefs.btnAperture.setAttribute("aria-pressed", String(zoomOn));
      hudRefs.btnAperture.textContent = zoomOn ? "Zoom 1.8\u00d7" : "Aperture Zoom";
    }

    if (hudRefs.btnAr) {
      hudRefs.btnAr.hidden = !isB;
      const camSt = sensors.getCameraState();
      const on = isB && arEnabled;
      hudRefs.btnAr.classList.toggle("is-active", on);
      hudRefs.btnAr.setAttribute("aria-pressed", String(on));
      hudRefs.btnAr.textContent =
        camSt.status === "requesting"
          ? "Starting Camera..."
          : camSt.status === "denied"
            ? "Camera Blocked"
            : on
              ? "Dark Sky Dome"
              : "Camera AR";
    }

    if (hudRefs.btnGps) {
      hudRefs.btnGps.classList.toggle("is-locked", gpsLocked);
      hudRefs.btnGps.classList.toggle("is-acquiring", gpsAcquiring);
      hudRefs.btnGps.setAttribute("aria-pressed", String(gpsLocked));
      hudRefs.btnGps.textContent = gpsAcquiring
        ? "Locating..."
        : gpsLocked
          ? "GPS Locked"
          : "Use GPS";
    }

    if (hudRefs.coordsEl) {
      const sky = getSkyState?.();
      if (gpsStatusHint) {
        hudRefs.coordsEl.textContent = gpsStatusHint;
      } else if (gpsLabelText) {
        hudRefs.coordsEl.textContent = gpsLabelText;
      } else if (sky?.latDeg != null && sky?.lonDeg != null) {
        hudRefs.coordsEl.textContent = formatLatLonCompact(sky.latDeg, sky.lonDeg);
      }
    }

    const orient = sensors.getOrientationState();
    if (hudRefs.btnGyro) {
      const permState = orient.permissionState || (sensorPermissionNeeded ? "prompt" : "granted");
      const needsReq = permState === "prompt" || permState === "denied";
      const isLiveCompass = orient.mode === "sensor";
      hudRefs.btnGyro.hidden = false;
      hudRefs.btnGyro.classList.toggle("is-active", isLiveCompass);
      hudRefs.btnGyro.setAttribute("aria-pressed", String(isLiveCompass));
      hudRefs.btnGyro.textContent = isLiveCompass
        ? `Compass ${Math.round(orient.headingDeg)}\u00b0`
        : permState === "denied"
          ? "Compass Denied"
          : (needsReq ? "Enable Compass" : "Drag Aim");
    }

    const tracedIds = getTracedIds();
    const target = getActiveTarget();
    const targetFocusIdx =
      target?.focusEntityIndex ??
      target?.constellationEntityIdx ??
      (target?.entityIndex != null && target.entityIndex < 140 ? target.entityIndex : null);
    const isTargetTraced = targetFocusIdx != null && tracedIds.includes(targetFocusIdx);

    if (hudRefs.btnTrace) {
      hudRefs.btnTrace.classList.toggle("is-active", isTargetTraced);
      hudRefs.btnTrace.setAttribute("aria-pressed", String(isTargetTraced));
    }
    if (hudRefs.traceCountEl) {
      hudRefs.traceCountEl.dataset.count = String(tracedIds.length);
      hudRefs.traceCountEl.textContent = tracedIds.length > 0 ? String(tracedIds.length) : "";
    }
    if (hudRefs.btnClearTraces) {
      hudRefs.btnClearTraces.hidden = tracedIds.length === 0;
    }

    if (domeReticleEl) {
      domeReticleEl.classList.toggle("is-locked", Boolean(target));
      domeReticleEl.classList.toggle("is-traced", isTargetTraced);
    }

    syncCalibrationUi();
    syncTelemetryBar();
  }

  function stepModeB(dtSec) {
    if (!dome || !active || currentMode !== "b") return;
    sensors.stepOrientation(dtSec);
    const orient = sensors.getOrientationState();
    const sky = getSkyState?.();

    dome.setCameraQuaternion(orient.quaternion);

    const cardinalIdx = Math.floor(((mod360(orient.azDeg + 22.5)) % 360) / 90);
    if (lastDomeCardinalIdx !== -1 && cardinalIdx !== lastDomeCardinalIdx) {
      sensors.triggerHaptic("horizon");
    }
    lastDomeCardinalIdx = cardinalIdx;

    const resolved = sky?.skyMatrix
      ? resolver.resolve({
          azDeg: orient.azDeg,
          altDeg: orient.altDeg,
          skyState: sky,
          skyMatrix: sky.skyMatrix,
          aboveHorizonOnly: true,
          hideSun: sky.showSun === false || Boolean(sky.hideSun),
        })
      : null;

    const nextKey = resolved ? `${resolved.kind}:${resolved.id}:${resolved.entityIndex}` : "";
    if (nextKey !== lastDomeTargetKey) {
      lastDomeTargetKey = nextKey;
      domeTarget = resolved;
      if (resolved) {
        sensors.triggerHaptic("lock");
      }
      syncUiState();
    } else {
      domeTarget = resolved;
    }

    const veil = getSkyVeilMode?.() || "figures";
    const hideConVeil = veil === "stars" || veil === "planets";
    const hoveredEntityIdx =
      domeTarget?.kind === "planet"
        ? domeTarget.entityIndex
        : domeTarget?.kind === "constellation"
          ? (hideConVeil ? null : domeTarget.entityIndex)
          : (domeTarget?.kind === "star" && !hideConVeil ? domeTarget.constellationEntityIdx : null);

    const focusIds = [];
    if (hoveredEntityIdx != null && hoveredEntityIdx > 0) focusIds.push(hoveredEntityIdx);
    for (const id of domeTracedSet) {
      if (!focusIds.includes(id)) focusIds.push(id);
    }
    dome.setFocusedEntities(focusIds);
    dome.setTracedEntities(Array.from(domeTracedSet));
    dome.renderOnce(dtSec);

    lastTelemetry = {
      mode: "b",
      azDeg: orient.azDeg,
      altDeg: orient.altDeg,
      headingDeg: orient.headingDeg,
      cardinal: getCardinalDirection(orient.azDeg),
      target: domeTarget,
      belowHorizon: orient.altDeg < 0,
      arEnabled,
      fovDeg: domeFovDeg,
      tracedIds: Array.from(domeTracedSet),
    };
    syncCalibrationUi();
    syncTelemetryBar();
  }

  function startModeLoop() {
    if (modeRafId !== null || typeof requestAnimationFrame !== "function") return;
    lastLoopAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    const tick = (now) => {
      if (!active) {
        modeRafId = null;
        return;
      }
      modeRafId = requestAnimationFrame(tick);
      const dtSec = Math.min(0.08, Math.max(0.001, (now - lastLoopAt) * 0.001));
      lastLoopAt = now;

      if (currentMode === "a") {
        sensors.stepOrientation(dtSec);
        const sky = getSkyState?.();
        const t = modeA?.update?.({ skyState: sky, dtSec });
        if (t) {
          lastTelemetry = { mode: "a", ...t };
          syncTelemetryBar();
        }
      } else {
        stepModeB(dtSec);
      }
    };
    modeRafId = requestAnimationFrame(tick);
  }

  function stopModeLoop() {
    if (modeRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(modeRafId);
      modeRafId = null;
    }
  }

  async function requestOrientationAccess() {
    try {
      const res = await sensors.requestOrientationPermission();
      const status = res?.status || res?.state || (res?.granted ? "granted" : "denied");
      sensorPermissionNeeded = status === "prompt" || status === "denied";
      if (res?.granted) {
        sensors.setUseSimulatedAim(false);
        sensors.startOrientation();
      }
      syncUiState();
      return res;
    } catch {
      sensorPermissionNeeded = true;
      syncUiState();
      return { granted: false, status: "denied", state: "denied", source: "error" };
    }
  }

  async function requestGps() {
    if (gpsAcquiring) return null;
    gpsAcquiring = true;
    gpsStatusHint = "Acquiring GPS...";
    syncUiState();

    try {
      const loc = await sensors.requestGpsLocation();
      gpsAcquiring = false;
      gpsLocked = true;
      gpsStatusHint = "";
      gpsLabelText = `${loc.shortLabel || loc.label} (${formatLatLonCompact(loc.latDeg, loc.lonDeg)})`;
      if (typeof applyLocationProfile === "function") {
        const withinRegion = Boolean(loc.nearestCity && (loc.distanceKm == null || loc.distanceKm <= 250));
        const safeName = withinRegion
          ? (loc.distanceKm <= 30 ? loc.nearestCity.name : loc.shortLabel || `Near ${loc.nearestCity.name}`)
          : (loc.shortLabel || loc.label || formatLatLonCompact(loc.latDeg, loc.lonDeg));
        applyLocationProfile({
          name: safeName,
          locationName: loc.label || safeName,
          admin1: withinRegion ? (loc.nearestCity?.admin1 || "") : "",
          country: withinRegion ? (loc.nearestCity?.country || "") : "",
          ianaTz: withinRegion ? (loc.nearestCity?.ianaTz || null) : null,
          titleLocation: (withinRegion && loc.distanceKm <= 30
            ? (loc.nearestCity?.titleLocation || loc.shortLabel || "LIVE SKY")
            : (loc.shortLabel || "LIVE SKY")).toUpperCase(),
          latDeg: loc.latDeg,
          lonDeg: loc.lonDeg,
          tzOffsetStr: loc.tzOffsetStr,
          tzLabel: loc.tzLabel,
          source: "gps",
        });
      }
      const sky = getSkyState?.();
      if (dome && sky) dome.setSkyState(sky);
      sensors.triggerHaptic("lock");
      soundEngine?.play?.("tapSoft");
      syncUiState();
      return loc;
    } catch (err) {
      gpsAcquiring = false;
      gpsLocked = false;
      const denied = err?.code === "PERMISSION_DENIED" || err?.code === 1;
      gpsStatusHint = denied ? "Location permission declined — using map place" : "GPS unavailable — using map place";
      syncUiState();
      setTimeout(() => {
        if (gpsStatusHint.startsWith("GPS") || gpsStatusHint.startsWith("Location")) {
          gpsStatusHint = "";
          syncUiState();
        }
      }, 4200);
      return null;
    }
  }

  async function setArEnabled(enabled) {
    if (!active || currentMode !== "b" || !dome) return { arEnabled: false };
    const want = Boolean(enabled);
    if (!want) {
      sensors.stopCamera();
      arEnabled = false;
      dome.setArEnabled(false);
      syncUiState();
      return { arEnabled: false, camera: sensors.getCameraState() };
    }

    const videoEl = dome.getVideoElement();
    const camState = await sensors.startCamera(videoEl);
    if (camState.active) {
      arEnabled = true;
      dome.setArEnabled(true);
      sensors.triggerHaptic("mode");
    } else {
      arEnabled = false;
      dome.setArEnabled(false);
    }
    syncUiState();
    return { arEnabled, camera: camState };
  }

  async function toggleAr() {
    return setArEnabled(!arEnabled);
  }

  function setMode(nextMode = "a") {
    const mode = String(nextMode).toLowerCase() === "b" ? "b" : "a";
    if (!active) {
      return enter(mode);
    }
    if (mode === currentMode) return { mode: currentMode };

    const prevMode = currentMode;
    const prevTraces = prevMode === "a" ? (modeA?.getTracedIds?.() || []) : Array.from(domeTracedSet);

    if (prevMode === "a") {
      modeA?.exit?.({ restore: false });
    } else {
      teardownDomeStage();
      engine?.start?.();
    }

    currentMode = mode;
    if (currentMode === "a") {
      ensureModeA().enter({ currentViewState: sessionSnapshot });
      modeA?.setCalibrationGuidance?.({ active: calibrationOpen, targetCardinalDeg: selectedCardinalDeg });
      if (prevTraces.length > 0) {
        modeA.setTracedIds?.(prevTraces);
      }
      const sky = getSkyState?.();
      if (sky) {
        const t = modeA?.update?.({ skyState: sky, dtSec: 0.016, immediate: true });
        if (t) lastTelemetry = { mode: "a", ...t };
      }
      engine?.resize?.();
    } else {
      domeTracedSet.clear();
      for (const id of prevTraces) domeTracedSet.add(id);
      engine?.stop?.();
      ensureDomeStage();
      if (domeStageEl) domeStageEl.hidden = false;
      const w = domeStageEl?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1024);
      const h = domeStageEl?.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 768);
      dome?.resize(w, h);
      stepModeB(1 / 60);
    }

    sensors.triggerHaptic("mode");
    soundEngine?.play?.("viewSwitch");
    syncUiState();
    onModeChange?.({ active: true, mode: currentMode });
    return { active: true, mode: currentMode };
  }

  function enter(initialMode = "a") {
    const mode = String(initialMode).toLowerCase() === "b" ? "b" : "a";
    onCloseTransientUi?.();
    ensureHud();

    if (!active) {
      const snap = getCurrentViewState?.() || {};
      sessionSnapshot = {
        layoutMode: snap.layoutMode ?? engine?.getLayoutMode?.() ?? "stage",
        cameraMode: snap.cameraMode ?? engine?.getCameraMode?.() ?? "zenith",
        zoom: snap.zoom ?? engine?.getZoom?.() ?? 1.0,
        panX: snap.panX ?? engine?.getPan?.()?.x ?? 0.0,
        panY: snap.panY ?? engine?.getPan?.()?.y ?? 0.0,
        skyVeilMode: snap.skyVeilMode ?? getSkyVeilMode() ?? "figures",
        dimLevel: engine?.focus?.getDimLevel?.() ?? 0.16,
        focusIds: Array.isArray(snap.focusIds)
          ? [...snap.focusIds]
          : Array.from(engine?.focus?.selected || []),
      };
      active = true;
      if (typeof document !== "undefined") {
        document.body.classList.add("is-sky-sight");
      }
      if (hudEl) hudEl.hidden = false;
      sensors.startOrientation();
    }

    currentMode = mode;
    if (mode === "a") {
      teardownDomeStage();
      engine?.start?.();
      ensureModeA().enter({ currentViewState: sessionSnapshot });
      modeA?.setCalibrationGuidance?.({ active: calibrationOpen, targetCardinalDeg: selectedCardinalDeg });
      engine?.resize?.();
      const sky = getSkyState?.();
      if (sky) {
        const t = modeA?.update?.({ skyState: sky, dtSec: 0.016, immediate: true });
        if (t) lastTelemetry = { mode: "a", ...t };
      }
    } else {
      modeA?.exit?.({ restore: false });
      engine?.stop?.();
      ensureDomeStage();
      if (domeStageEl) domeStageEl.hidden = false;
      const w = domeStageEl?.clientWidth || (typeof window !== "undefined" ? window.innerWidth : 1024);
      const h = domeStageEl?.clientHeight || (typeof window !== "undefined" ? window.innerHeight : 768);
      dome?.resize(w, h);
      stepModeB(1 / 60);
    }

    startModeLoop();
    sensors.triggerHaptic("mode");
    soundEngine?.play?.("tarotEnter");
    syncUiState();
    onModeChange?.({ active: true, mode: currentMode });
    return { active: true, mode: currentMode };
  }

  function exit({ restore = true } = {}) {
    if (!active) return { active: false };
    active = false;
    calibrationOpen = false;
    if (calFeedbackTimer) {
      clearTimeout(calFeedbackTimer);
      calFeedbackTimer = null;
    }
    calStatusFeedback = "";
    stopModeLoop();
    sensors.stopOrientation();
    sensors.stopCamera();

    modeA?.setCalibrationGuidance?.({ active: false });
    modeA?.exit?.({ restore: false });
    if (hudRefs?.calGlowRingEl) hudRefs.calGlowRingEl.hidden = true;
    if (hudRefs?.calPanelEl) hudRefs.calPanelEl.hidden = true;
    teardownDomeStage();
    domeTracedSet.clear();
    domeTarget = null;
    lastDomeTargetKey = "";
    lastDomeCardinalIdx = -1;
    lastTelemetry = null;

    if (typeof document !== "undefined") {
      document.body.classList.remove("is-sky-sight");
    }
    if (hudEl) hudEl.hidden = true;

    const snap = sessionSnapshot;
    sessionSnapshot = null;

    engine?.setCompassBearing?.(null);
    if (restore && snap && engine) {
      engine.setLayoutMode?.(snap.layoutMode);
      engine.setCameraMode?.(snap.cameraMode, { immediate: true });
      engine.setZoom?.(snap.zoom);
      engine.setPan?.(snap.panX, snap.panY);
      if (snap.skyVeilMode) {
        engine.setSkyVeilMode?.(snap.skyVeilMode, { immediate: true });
      }
      if (engine.focus) {
        if (snap.dimLevel != null) {
          engine.focus.setDimLevel?.(snap.dimLevel);
        }
        if (snap.focusIds?.length > 0) {
          engine.focus.selectMany?.(snap.focusIds);
        } else {
          engine.focus.clear?.();
        }
      }
    }

    engine?.start?.();
    engine?.resize?.();
    engine?.renderOnce?.(0);
    soundEngine?.play?.("tarotReturn");
    onModeChange?.({ active: false, mode: null });
    return { active: false, restored: Boolean(restore && snap) };
  }

  function toggleApertureZoom() {
    if (!active || currentMode !== "a") return false;
    const on = modeA?.toggleApertureZoom?.();
    sensors.triggerHaptic("tick");
    syncUiState();
    return on;
  }

  function toggleTrace() {
    if (!active) return null;
    if (currentMode === "a") {
      const res = modeA?.toggleTraceTarget?.();
      syncUiState();
      return res;
    }
    const idx =
      domeTarget?.constellationEntityIdx ??
      (domeTarget?.entityIndex != null && domeTarget.entityIndex < 140 ? domeTarget.entityIndex : null);
    if (!Number.isFinite(idx) || idx <= 0) {
      return { pinned: false, entityIndex: null, tracedIds: Array.from(domeTracedSet) };
    }
    let pinned;
    if (domeTracedSet.has(idx)) {
      domeTracedSet.delete(idx);
      pinned = false;
    } else {
      domeTracedSet.add(idx);
      pinned = true;
    }
    sensors.triggerHaptic("lock");
    stepModeB(0);
    syncUiState();
    return { pinned, entityIndex: idx, tracedIds: Array.from(domeTracedSet) };
  }

  function clearTraces() {
    if (currentMode === "a") {
      modeA?.clearTraces?.();
    } else {
      domeTracedSet.clear();
      stepModeB(0);
    }
    syncUiState();
    return [];
  }

  function handlePresetChange(presetId) {
    if (dome) dome.setPreset(presetId, { immediate: false });
  }

  function handleSkyVeilChange(veilMode) {
    if (dome) dome.setSkyVeilMode(veilMode, { immediate: false });
  }

  function handleSkyStateUpdate(skyState) {
    if (dome && skyState) dome.setSkyState(skyState);
  }

  function handleResize() {
    if (!active) return;
    if (currentMode === "b" && dome && domeStageEl) {
      const w = domeStageEl.clientWidth || window.innerWidth || 1024;
      const h = domeStageEl.clientHeight || window.innerHeight || 768;
      dome.resize(w, h);
    }
  }

  function handleCanvasPointerDrag(dxPx, dyPx) {
    if (!active) return false;
    if (currentMode === "a") {
      modeA?.handlePointerDrag?.(dxPx, dyPx);
      return true;
    }
    return false;
  }

  function handleCanvasTap(clientX, clientY) {
    if (!active || currentMode !== "a") return false;
    modeA?.aimAtClientPoint?.(clientX, clientY);
    return true;
  }

  function dispose() {
    exit({ restore: false });
    sensors.dispose();
    if (hudEl) {
      hudEl.remove();
      hudEl = null;
      hudRefs = null;
    }
  }

  return {
    enter,
    exit,
    setMode,
    isActive: () => active,
    getMode: () => (active ? currentMode : null),
    requestGps,
    requestOrientationAccess,
    setArEnabled,
    toggleAr,
    toggleApertureZoom,
    toggleCalibrationPanel,
    calibrateToCardinal,
    clearManualHeadingOffset,
    setManualHeadingOffsetDeg: (deg) => {
      const next = sensors.setManualHeadingOffsetDeg(deg);
      if (active && currentMode === "a") {
        const t = modeA?.update?.({ skyState: getSkyState?.(), dtSec: 0.016, immediate: true });
        if (t) lastTelemetry = { mode: "a", ...t };
      } else if (active && currentMode === "b") {
        stepModeB(0.016);
      }
      syncUiState();
      return next;
    },
    getCalibrationState: () => sensors.getCalibrationState(),
    toggleTrace,
    clearTraces,
    setSimulatedAim: (opts) => {
      const st = sensors.setSimulatedAim(opts);
      if (active && currentMode === "a") {
        const t = modeA?.update?.({ skyState: getSkyState?.(), dtSec: 0.05 });
        if (t) lastTelemetry = { mode: "a", ...t };
        syncTelemetryBar();
      } else if (active && currentMode === "b") {
        stepModeB(0.05);
      }
      return st;
    },
    nudgeSimulatedAim: (dAz, dAlt, dRoll) => {
      const st = sensors.nudgeSimulatedAim(dAz, dAlt, dRoll);
      if (active && currentMode === "a") {
        const t = modeA?.update?.({ skyState: getSkyState?.(), dtSec: 0.05 });
        if (t) lastTelemetry = { mode: "a", ...t };
        syncTelemetryBar();
      } else if (active && currentMode === "b") {
        stepModeB(0.05);
      }
      return st;
    },
    handlePresetChange,
    handleSkyVeilChange,
    handleSkyStateUpdate,
    handleResize,
    handleCanvasPointerDrag,
    handleCanvasTap,
    getTelemetry: () => lastTelemetry,
    getDomeMetrics: () => dome?.getMetrics?.() || null,
    getCameraState: () => sensors.getCameraState(),
    getOrientationState: () => sensors.getOrientationState(),
    getSensors: () => sensors,
    getModeA: () => modeA,
    getDome: () => dome,
    dispose,
  };
}
