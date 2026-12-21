/**
 * Map of the Heavens — Sky Sight Mode A: Live Astrolabe / Compass Sight
 * =====================================================================
 * Locks the zenith stereographic planisphere to the observer's live magnetic/true
 * compass bearing (`top of screen = headingDeg`), projects the device sightline
 * `(azDeg, altDeg)` onto the engraved sky disc via `altAzToDisc`, resolves stars/
 * constellations/planets along the sightline, highlights live + user-pinned traces
 * via `uFocusTex`, and drives an antique engraved brass SVG reticle overlay.
 */

import { altAzToDisc, discToAltAz } from "../ephemeris/ephemeris.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { SHEET, metersToUv, uvToMeters } from "../contracts.js";
import { clampAperturePan } from "../ui/guided-camera.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;
const APERTURE_LOCKED_ZOOM = 1.80;
const BELOW_HORIZON_RIM_R = 0.985;
const CARDINAL_AXES_DEG = Object.freeze([0, 90, 180, 270]);
const CARDINAL_LABELS_8 = Object.freeze(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]);

export function mod360(deg) {
  const n = toFiniteNumberOrNull(deg);
  if (n === null) return 0;
  const r = n % 360;
  return r < 0 ? r + 360 : r;
}

export function clamp(val, lo, hi) {
  const n = toFiniteNumberOrNull(val);
  if (n === null) return lo;
  return Math.max(lo, Math.min(hi, n));
}

export function shortestAngleDeltaDeg(fromDeg, toDeg) {
  let d = (((toDeg - fromDeg) % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

export function getCardinalDirection(deg) {
  const idx = Math.round(mod360(deg) / 45) % 8;
  return CARDINAL_LABELS_8[idx];
}

function createReticleElement() {
  if (typeof document === "undefined") return null;

  const root = document.createElement("div");
  root.id = "sky-sight-reticle";
  root.className = "sky-sight-reticle";
  root.setAttribute("aria-hidden", "true");

  // 24 calibrated degree ticks (every 15 deg), with emphasized 90 deg cardinal hairs
  const ticks = [];
  for (let deg = 0; deg < 360; deg += 15) {
    const isMajor = deg % 90 === 0;
    const isMid = deg % 45 === 0;
    const rIn = isMajor ? 47 : isMid ? 51 : 53.5;
    const rOut = isMajor ? 61 : 58;
    const rad = (deg - 90) * DEG2RAD;
    const x1 = (Math.cos(rad) * rIn).toFixed(2);
    const y1 = (Math.sin(rad) * rIn).toFixed(2);
    const x2 = (Math.cos(rad) * rOut).toFixed(2);
    const y2 = (Math.sin(rad) * rOut).toFixed(2);
    ticks.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${isMajor ? "reticle-tick-major" : "reticle-tick-minor"}"/>`
    );
  }

  root.innerHTML = `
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
      <g class="reticle-horizon-arrow" transform="rotate(0)">
        <path d="M -16 -59 A 61 61 0 0 1 16 -59" class="reticle-horizon-arc"/>
        <path d="M 0 -74 L -5.5 -62.5 L 0 -65 L 5.5 -62.5 Z" class="reticle-horizon-tip"/>
      </g>
    </svg>
    <div class="sky-sight-reticle-tag">
      <span class="sky-sight-reticle-name"></span>
      <span class="sky-sight-reticle-meta"></span>
    </div>
  `;

  return root;
}

function normalizeTarget(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = raw.name || raw.label || raw.title || raw.commonName || "";
  const rawEntityIdx = toFiniteNumberOrNull(raw.entityIndex) ?? toFiniteNumberOrNull(raw.entityId);
  const conEntityIdx =
    toFiniteNumberOrNull(raw.conEntityIdx) ??
    toFiniteNumberOrNull(raw.constellationEntityIdx) ??
    toFiniteNumberOrNull(raw.constellationEntityIndex);

  if (!name && rawEntityIdx == null && conEntityIdx == null && raw.id == null) return null;

  // Star entities (>= 140) illuminate via their owning constellation slot (1..88) in `uFocusTex`.
  const focusEntityIndex =
    rawEntityIdx != null && rawEntityIdx > 0 && rawEntityIdx < 140
      ? rawEntityIdx
      : (conEntityIdx != null && conEntityIdx > 0 && conEntityIdx < 140 ? conEntityIdx : rawEntityIdx);

  const magVal = raw.mag ?? raw.magnitude;
  const distVal = raw.angularDistDeg ?? raw.separationDeg ?? raw.distDeg;

  return {
    ...raw,
    id: raw.id ?? raw.iauCode ?? raw.abbr ?? (focusEntityIndex != null ? `ent_${focusEntityIndex}` : name),
    name: name || (conEntityIdx != null ? `Constellation #${conEntityIdx}` : "Celestial Target"),
    type: raw.type || raw.kind || "target",
    entityIndex: rawEntityIdx,
    conEntityIdx,
    focusEntityIndex,
    mag: toFiniteNumberOrNull(magVal),
    constellation: raw.constellation || raw.constellationName || raw.hostConstellation || raw.iauCode || null,
    azDeg: toFiniteNumberOrNull(raw.azDeg),
    altDeg: toFiniteNumberOrNull(raw.altDeg),
    angularDistDeg: toFiniteNumberOrNull(distVal),
  };
}

function getFocusIndicesForTarget(target) {
  if (!target) return [];
  const out = [];
  if (Number.isFinite(target.focusEntityIndex) && target.focusEntityIndex > 0) {
    out.push(target.focusEntityIndex);
  }
  if (Number.isFinite(target.conEntityIdx) && target.conEntityIdx > 0 && target.conEntityIdx !== target.focusEntityIndex) {
    out.push(target.conEntityIdx);
  }
  return out;
}

/**
 * Create the Mode A (Live Astrolabe / Compass Sight) controller.
 */
export function createModeASight({
  hostEl,
  engine,
  sensors,
  resolver,
  onSelectEntity = null,
  onTraceChange = null,
} = {}) {
  let active = false;
  let prevViewSnapshot = null;

  // Reticle DOM handles
  let reticleEl = null;
  let horizonArrowEl = null;
  let tagEl = null;
  let tagNameEl = null;
  let tagMetaEl = null;
  let useFixedPositioning = false;

  // Smoothed orientation & zoom/pan state
  let smoothHeadingDeg = 0;
  let smoothAzDeg = 0;
  let smoothAltDeg = 45;
  let hasOrientationSample = false;

  let apertureZoomEnabled = false;
  let currentZoom = 1.0;
  let currentPanX = 0.0;
  let currentPanY = 0.0;
  let lastAppliedZoom = 1.0;
  let lastAppliedPanX = 0.0;
  let lastAppliedPanY = 0.0;

  // Target tracking, focus isolation & trace pinning
  const tracedSet = new Set();
  let activeTarget = null;
  let lastTargetKey = "";
  let lastFocusSig = "";

  // Calibration guidance state (cardinal alignment helper)
  let calGuidanceActive = false;
  let calTargetCardinalDeg = 180;

  // Haptic rate limiting
  let lastCardinalHapticAt = 0;
  let lastLockHapticAt = 0;

  // Fallback manual aim state when `sensors` is read-only / desktop static
  let localAim = null;
  let localAimBaseline = null;

  let lastTelemetry = null;

  function nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now();
  }

  function readSensorOrientation() {
    const raw = sensors?.getOrientationState?.() || {};
    const rawAz = toFiniteNumberOrNull(raw.azDeg) ?? toFiniteNumberOrNull(raw.azimuthDeg);
    const rawAlt = toFiniteNumberOrNull(raw.altDeg) ?? toFiniteNumberOrNull(raw.altitudeDeg);
    const rawHeading =
      toFiniteNumberOrNull(raw.headingDeg) ??
      toFiniteNumberOrNull(raw.compassDeg) ??
      toFiniteNumberOrNull(raw.bearingDeg) ??
      rawAz;
    const azDeg = mod360(rawAz !== null ? rawAz : 180);
    const altDeg = clamp(rawAlt !== null ? rawAlt : 45, -88, 90);
    const headingDeg = mod360(rawHeading !== null ? rawHeading : azDeg);
    const mode = raw.mode || "desktop";
    const screenNormalZ = toFiniteNumberOrNull(raw.screenNormalZ);
    const isFlatHold =
      typeof raw.isFlatHold === "boolean"
        ? raw.isFlatHold
        : (screenNormalZ !== null ? screenNormalZ >= Math.SQRT1_2 : altDeg <= -45);
    return { azDeg, altDeg, headingDeg, mode, screenNormalZ, isFlatHold };
  }

  function computeDirectionalGuidance(headingDeg, altDeg, isFlatHold = false) {
    if (calGuidanceActive) {
      const target = mod360(calTargetCardinalDeg);
      const deltaDeg = shortestAngleDeltaDeg(headingDeg, target);
      if (Math.abs(deltaDeg) <= 8) {
        return {
          active: true,
          kind: "calibrate",
          targetCardinalDeg: target,
          deltaDeg,
          direction: "aligned",
          cueText: "Aligned \u2713",
        };
      }
      const dir = deltaDeg > 0 ? "right" : "left";
      return {
        active: true,
        kind: "calibrate",
        targetCardinalDeg: target,
        deltaDeg,
        direction: dir,
        cueText: dir === "right" ? "Turn Right \u21BB" : "Turn Left \u21BA",
      };
    }
    if (isFlatHold) {
      return {
        active: true,
        kind: "flat_hold",
        targetCardinalDeg: null,
        deltaDeg: null,
        direction: "up",
        cueText: "Hold Overhead \u2191",
      };
    }
    if (altDeg < 0) {
      return {
        active: true,
        kind: "horizon",
        targetCardinalDeg: null,
        deltaDeg: null,
        direction: "up",
        cueText: "Tilt Up \u2191",
      };
    }
    return {
      active: false,
      kind: null,
      targetCardinalDeg: null,
      deltaDeg: null,
      direction: null,
      cueText: "",
    };
  }

  function getEffectiveOrientation() {
    const sensorState = readSensorOrientation();
    if (localAim) {
      // If hardware IMU starts moving after manual inspection, yield cleanly back to live sensors.
      if (localAimBaseline) {
        const dH = Math.abs(shortestAngleDeltaDeg(localAimBaseline.headingDeg, sensorState.headingDeg));
        const dAz = Math.abs(shortestAngleDeltaDeg(localAimBaseline.azDeg, sensorState.azDeg));
        const dAlt = Math.abs(sensorState.altDeg - localAimBaseline.altDeg);
        if (dH > 1.8 || dAz > 1.8 || dAlt > 1.8) {
          localAim = null;
          localAimBaseline = null;
          return sensorState;
        }
      }
      return {
        azDeg: localAim.azDeg,
        altDeg: localAim.altDeg,
        headingDeg: localAim.headingDeg,
        mode: "manual",
        screenNormalZ: -Math.sin(localAim.altDeg * DEG2RAD),
        isFlatHold: localAim.altDeg <= -45,
      };
    }
    return sensorState;
  }

  function writeManualOrientation(nextAz, nextAlt, nextHeading) {
    const azDeg = mod360(nextAz);
    const altDeg = clamp(nextAlt, -45, 90);
    const headingDeg = mod360(nextHeading);

    if (typeof sensors?.setManualOrientation === "function") {
      sensors.setManualOrientation({ azDeg, altDeg, headingDeg });
      localAim = null;
      localAimBaseline = null;
    } else if (typeof sensors?.setOrientation === "function") {
      sensors.setOrientation({ azDeg, altDeg, headingDeg });
      localAim = null;
      localAimBaseline = null;
    } else {
      localAim = { azDeg, altDeg, headingDeg };
      localAimBaseline = readSensorOrientation();
    }

    smoothAzDeg = azDeg;
    smoothAltDeg = altDeg;
    smoothHeadingDeg = headingDeg;
    hasOrientationSample = true;
  }

  function projectToClient(xM, yM, headingDeg, zoom, panX, panY) {
    if (typeof engine?.projectWorldToClient === "function") {
      const pt = engine.projectWorldToClient(xM, yM, 0);
      if (pt && Number.isFinite(pt.clientX) && Number.isFinite(pt.clientY)) {
        return { clientX: pt.clientX, clientY: pt.clientY };
      }
    }

    const bounds = engine?.getPosterScreenBounds?.();
    if (!bounds || !Number.isFinite(bounds.discCenterX) || !Number.isFinite(bounds.discRadiusPx)) {
      const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
      const vh = typeof window !== "undefined" ? window.innerHeight : 800;
      return { clientX: vw * 0.5, clientY: vh * 0.5 };
    }

    const pxPerM = (bounds.discRadiusPx * Math.max(0.5, zoom)) / SHEET.discRM;
    const dxM = xM - SHEET.discCxM;
    const dyM = yM - SHEET.discCyM;
    const hRad = headingDeg * DEG2RAD;
    const cosH = Math.cos(hRad);
    const sinH = Math.sin(hRad);
    const screenDxM = dxM * cosH + dyM * sinH - panX;
    const screenDyM = -dxM * sinH + dyM * cosH - panY;

    return {
      clientX: bounds.discCenterX + screenDxM * pxPerM,
      clientY: bounds.discCenterY - screenDyM * pxPerM,
    };
  }

  function clientToDiscPoint(clientX, clientY) {
    if (typeof engine?.clientToSheetPoint === "function") {
      const hit = engine.clientToSheetPoint(clientX, clientY);
      if (hit && Number.isFinite(hit.u) && Number.isFinite(hit.v)) {
        return hit;
      }
    }

    const bounds = engine?.getPosterScreenBounds?.();
    if (!bounds || !Number.isFinite(bounds.discCenterX) || !Number.isFinite(bounds.discRadiusPx)) {
      return null;
    }

    const pxPerM = (bounds.discRadiusPx * Math.max(0.5, currentZoom)) / SHEET.discRM;
    const screenDxM = (clientX - bounds.discCenterX) / pxPerM + currentPanX;
    const screenDyM = -(clientY - bounds.discCenterY) / pxPerM + currentPanY;

    const hRad = smoothHeadingDeg * DEG2RAD;
    const cosH = Math.cos(hRad);
    const sinH = Math.sin(hRad);

    // Transpose of camera rotation matrix maps screen XY back to world XY
    const dxM = screenDxM * cosH - screenDyM * sinH;
    const dyM = screenDxM * sinH + screenDyM * cosH;

    const xM = SHEET.discCxM + dxM;
    const yM = SHEET.discCyM + dyM;
    const [u, v] = metersToUv(xM, yM);
    return { xM, yM, u, v };
  }

  function syncFocusIsolation() {
    if (!engine?.focus) return;
    const ids = new Set(tracedSet);
    for (const idx of getFocusIndicesForTarget(activeTarget)) {
      ids.add(idx);
    }
    const sorted = Array.from(ids).sort((a, b) => a - b);
    const sig = sorted.join(",");
    if (sig === lastFocusSig) return;
    lastFocusSig = sig;
    if (sorted.length > 0) {
      engine.focus.selectMany?.(sorted);
    } else {
      engine.focus.clear?.();
    }
  }

  function maybeFireCardinalHaptic(prevHeading, nextHeading) {
    if (typeof sensors?.triggerHaptic !== "function") return;
    const stepDelta = Math.abs(shortestAngleDeltaDeg(prevHeading, nextHeading));
    if (stepDelta <= 1e-4 || stepDelta > 35) return;

    const ts = nowMs();
    if (ts - lastCardinalHapticAt < 220) return;

    for (const axis of CARDINAL_AXES_DEG) {
      const prevSigned = shortestAngleDeltaDeg(axis, prevHeading);
      const nextSigned = shortestAngleDeltaDeg(axis, nextHeading);
      if (Math.abs(prevSigned) < 20 && Math.abs(nextSigned) < 20) {
        if ((prevSigned < 0 && nextSigned >= 0) || (prevSigned > 0 && nextSigned <= 0)) {
          lastCardinalHapticAt = ts;
          sensors.triggerHaptic("horizon");
          return;
        }
      }
    }
  }

  function mountReticle() {
    if (typeof document === "undefined" || !hostEl) return;
    if (reticleEl && reticleEl.parentElement === hostEl) return;

    const stale = hostEl.querySelector?.("#sky-sight-reticle");
    if (stale) stale.remove();

    reticleEl = createReticleElement();
    if (!reticleEl) return;

    const hostPos = typeof window !== "undefined" && window.getComputedStyle
      ? window.getComputedStyle(hostEl).position
      : "relative";
    useFixedPositioning = hostEl === document.body || hostPos === "static";
    reticleEl.style.position = useFixedPositioning ? "fixed" : "absolute";

    horizonArrowEl = reticleEl.querySelector(".reticle-horizon-arrow");
    tagEl = reticleEl.querySelector(".sky-sight-reticle-tag");
    tagNameEl = reticleEl.querySelector(".sky-sight-reticle-name");
    tagMetaEl = reticleEl.querySelector(".sky-sight-reticle-meta");

    hostEl.appendChild(reticleEl);
  }

  function updateReticleDom({
    clientX,
    clientY,
    azDeg,
    altDeg,
    belowHorizon,
    isFlatHold = false,
    target,
  }) {
    if (!reticleEl || !hostEl) return;

    let leftPx = clientX;
    let topPx = clientY;
    if (!useFixedPositioning && typeof hostEl.getBoundingClientRect === "function") {
      const rect = hostEl.getBoundingClientRect();
      leftPx = clientX - rect.left;
      topPx = clientY - rect.top;
    }

    reticleEl.style.left = `${leftPx.toFixed(2)}px`;
    reticleEl.style.top = `${topPx.toFixed(2)}px`;

    const isLocked = Boolean(target);
    const activeFocusIdx = target?.focusEntityIndex ?? null;
    const isTraced = activeFocusIdx != null && tracedSet.has(activeFocusIdx);

    reticleEl.classList.toggle("is-locked", isLocked);
    reticleEl.classList.toggle("is-below-horizon", Boolean(belowHorizon));
    reticleEl.classList.toggle("is-traced", isTraced);

    if (belowHorizon && horizonArrowEl) {
      const bounds = engine?.getPosterScreenBounds?.();
      const cx = bounds?.discCenterX ?? (typeof window !== "undefined" ? window.innerWidth * 0.5 : 0);
      const cy = bounds?.discCenterY ?? (typeof window !== "undefined" ? window.innerHeight * 0.5 : 0);
      const arrowDeg = Math.atan2(clientY - cy, clientX - cx) * RAD2DEG + 90;
      horizonArrowEl.setAttribute("transform", `rotate(${arrowDeg.toFixed(1)})`);
    }

    if (tagEl && tagNameEl && tagMetaEl) {
      const azRounded = Math.round(mod360(azDeg)) % 360;
      const altRounded = Math.round(altDeg);
      const altSign = altRounded >= 0 ? "+" : "";
      const azCard = getCardinalDirection(azDeg);

      if (target) {
        tagNameEl.textContent = target.name;
        const parts = [];
        if (target.mag != null) parts.push(`Mag ${target.mag.toFixed(1)}`);
        if (target.constellation && target.constellation !== target.name) {
          parts.push(target.constellation);
        }
        parts.push(`Az ${azRounded}° ${azCard}`);
        parts.push(`Alt ${altSign}${altRounded}°`);
        tagMetaEl.textContent = parts.join(" · ");
      } else if (belowHorizon && isFlatHold) {
        tagNameEl.textContent = "Hold Overhead";
        tagMetaEl.textContent = `Sky view (E left / W right) \u00b7 ${azRounded}\u00b0 ${azCard}`;
      } else if (belowHorizon) {
        tagNameEl.textContent = "Below Horizon";
        tagMetaEl.textContent = `Az ${azRounded}° ${azCard} · Alt ${altSign}${altRounded}°`;
      } else {
        tagNameEl.textContent = `${azRounded}° ${azCard}`;
        tagMetaEl.textContent = `Alt ${altSign}${altRounded}°`;
      }

      const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
      const vh = typeof window !== "undefined" ? window.innerHeight : 800;
      tagEl.classList.toggle("is-flip-top", clientY > vh - 175);
      tagEl.classList.toggle("is-align-left", clientX < 118);
      tagEl.classList.toggle("is-align-right", clientX > vw - 118);
    }
  }

  function resolveLiveTarget({ azDeg, altDeg, skyState, u, v, xM, yM, belowHorizon, clientX, clientY }) {
    if (belowHorizon) return null;
    let raw = null;
    if (typeof resolver?.resolve === "function") {
      raw = resolver.resolve({
        azDeg,
        altDeg,
        skyState,
        skyMatrix: skyState?.skyMatrix,
        u,
        v,
        xM,
        yM,
        belowHorizon: false,
        aboveHorizonOnly: true,
        hideSun: skyState?.showSun === false || Boolean(skyState?.hideSun),
        planetRadiusDeg: apertureZoomEnabled ? 4.2 : 5.2,
        starRadiusDeg: apertureZoomEnabled ? 2.5 : 3.4,
        constellationRadiusDeg: apertureZoomEnabled ? 5.8 : 7.5,
      });
    } else if (typeof resolver?.resolveAtAltAz === "function") {
      raw = resolver.resolveAtAltAz(azDeg, altDeg, skyState);
    } else if (typeof engine?.pickAtClientPoint === "function") {
      raw = engine.pickAtClientPoint(clientX, clientY);
    }
    return normalizeTarget(raw);
  }

  function applyZoomAndPanIfChanged() {
    if (Math.abs(currentZoom - lastAppliedZoom) > 1e-4) {
      engine?.setZoom?.(currentZoom);
      lastAppliedZoom = currentZoom;
    }
    if (
      Math.abs(currentPanX - lastAppliedPanX) > 1e-5 ||
      Math.abs(currentPanY - lastAppliedPanY) > 1e-5
    ) {
      engine?.setPan?.(currentPanX, currentPanY);
      lastAppliedPanX = currentPanX;
      lastAppliedPanY = currentPanY;
    }
  }

  function enter({ currentViewState = null } = {}) {
    const curPan = engine?.getPan?.();
    prevViewSnapshot = {
      layoutMode: currentViewState?.layoutMode ?? engine?.getLayoutMode?.() ?? "plate",
      cameraMode: currentViewState?.cameraMode ?? engine?.getCameraMode?.() ?? "zenith",
      zoom: toFiniteNumberOrNull(currentViewState?.zoom) ?? (toFiniteNumberOrNull(engine?.getZoom?.()) || 1.0),
      panX: toFiniteNumberOrNull(currentViewState?.panX) ?? (toFiniteNumberOrNull(curPan?.x ?? curPan?.panX) ?? 0.0),
      panY: toFiniteNumberOrNull(currentViewState?.panY) ?? (toFiniteNumberOrNull(curPan?.y ?? curPan?.panY) ?? 0.0),
      focusIds: Array.isArray(currentViewState?.focusIds)
        ? [...currentViewState.focusIds]
        : Array.from(engine?.focus?.selected || []),
      dimLevel: engine?.focus?.getDimLevel?.() ?? 0.16,
      skyVeilMode: currentViewState?.skyVeilMode ?? engine?.getSkyVeilMode?.() ?? "figures",
    };

    engine?.focus?.setDimLevel?.(0.38);

    active = true;
    hasOrientationSample = false;
    apertureZoomEnabled = false;
    currentZoom = 1.0;
    currentPanX = 0.0;
    currentPanY = 0.0;
    lastAppliedZoom = 1.0;
    lastAppliedPanX = 0.0;
    lastAppliedPanY = 0.0;
    activeTarget = null;
    lastTargetKey = "";
    lastFocusSig = "";
    localAim = null;
    localAimBaseline = null;

    engine?.setLayoutMode?.("stage");
    engine?.setCameraMode?.("zenith", { immediate: true });
    engine?.setZoom?.(1.0);
    engine?.setPan?.(0, 0);

    const initOrient = getEffectiveOrientation();
    smoothHeadingDeg = initOrient.headingDeg;
    smoothAzDeg = initOrient.azDeg;
    smoothAltDeg = initOrient.altDeg;
    hasOrientationSample = true;
    engine?.setCompassBearing?.(smoothHeadingDeg);

    mountReticle();
    syncFocusIsolation();

    return true;
  }

  function update({ skyState = null, dtSec = 1 / 60, immediate = false } = {}) {
    if (!active) return lastTelemetry;

    const dt = clamp(dtSec, 0.001, 0.1);
    const orient = getEffectiveOrientation();
    const prevHeading = smoothHeadingDeg;

    if (!hasOrientationSample || immediate || orient.mode === "desktop" || orient.mode === "manual") {
      smoothHeadingDeg = orient.headingDeg;
      smoothAzDeg = orient.azDeg;
      smoothAltDeg = orient.altDeg;
      hasOrientationSample = true;
    } else {
      const hAlpha = 1.0 - Math.exp(-16.0 * dt);
      const aAlpha = 1.0 - Math.exp(-20.0 * dt);
      smoothHeadingDeg = mod360(
        smoothHeadingDeg + shortestAngleDeltaDeg(smoothHeadingDeg, orient.headingDeg) * hAlpha
      );
      smoothAzDeg = mod360(
        smoothAzDeg + shortestAngleDeltaDeg(smoothAzDeg, orient.azDeg) * aAlpha
      );
      smoothAltDeg = clamp(
        smoothAltDeg + (orient.altDeg - smoothAltDeg) * aAlpha,
        -88,
        90
      );
    }

    engine?.setCompassBearing?.(smoothHeadingDeg);
    maybeFireCardinalHaptic(prevHeading, smoothHeadingDeg);

    const belowHorizon = smoothAltDeg < 0;
    const disc = altAzToDisc(Math.max(0, smoothAltDeg), smoothAzDeg);
    let u = disc.u;
    let v = disc.v;
    let r = disc.r;

    if (belowHorizon) {
      const azRad = smoothAzDeg * DEG2RAD;
      r = BELOW_HORIZON_RIM_R;
      u = -r * Math.sin(azRad);
      v = r * Math.cos(azRad);
    }

    const [xM, yM] = uvToMeters(u, v);

    // Smooth aperture zoom (1.0x <-> 1.80x) and circular aperture pan clamping
    const targetZoom = apertureZoomEnabled ? APERTURE_LOCKED_ZOOM : 1.0;
    const zAlpha = 1.0 - Math.exp(-8.5 * dt);
    currentZoom = Math.abs(targetZoom - currentZoom) < 1e-3
      ? targetZoom
      : currentZoom + (targetZoom - currentZoom) * zAlpha;

    let desiredPanX = 0;
    let desiredPanY = 0;
    if (currentZoom > 1.005) {
      const worldDx = xM - SHEET.discCxM;
      const worldDy = yM - SHEET.discCyM;
      const hRad = smoothHeadingDeg * DEG2RAD;
      const cosH = Math.cos(hRad);
      const sinH = Math.sin(hRad);
      const screenTargetX = worldDx * cosH + worldDy * sinH;
      const screenTargetY = -worldDx * sinH + worldDy * cosH;
      const clampedPan = clampAperturePan(
        screenTargetX,
        screenTargetY,
        currentZoom,
        SHEET.discRM
      );
      desiredPanX = clampedPan.panX;
      desiredPanY = clampedPan.panY;
    }
    const pAlpha = 1.0 - Math.exp(-9.0 * dt);
    currentPanX = Math.abs(desiredPanX - currentPanX) < 1e-5
      ? desiredPanX
      : currentPanX + (desiredPanX - currentPanX) * pAlpha;
    currentPanY = Math.abs(desiredPanY - currentPanY) < 1e-5
      ? desiredPanY
      : currentPanY + (desiredPanY - currentPanY) * pAlpha;

    applyZoomAndPanIfChanged();

    const { clientX, clientY } = projectToClient(
      xM,
      yM,
      smoothHeadingDeg,
      currentZoom,
      currentPanX,
      currentPanY
    );

    const nextTarget = resolveLiveTarget({
      azDeg: smoothAzDeg,
      altDeg: smoothAltDeg,
      skyState,
      u,
      v,
      xM,
      yM,
      belowHorizon,
      clientX,
      clientY,
    });

    const nextTargetKey = nextTarget
      ? `${nextTarget.type}:${nextTarget.id}:${nextTarget.entityIndex ?? ""}`
      : "";

    if (nextTargetKey !== lastTargetKey) {
      lastTargetKey = nextTargetKey;
      activeTarget = nextTarget;
      if (nextTarget) {
        const ts = nowMs();
        if (ts - lastLockHapticAt >= 120) {
          lastLockHapticAt = ts;
          sensors?.triggerHaptic?.("lock");
        }
      }
      onSelectEntity?.(activeTarget);
    } else {
      activeTarget = nextTarget;
    }

    syncFocusIsolation();

    const isFlatHold = Boolean(orient.isFlatHold);

    updateReticleDom({
      clientX,
      clientY,
      azDeg: smoothAzDeg,
      altDeg: smoothAltDeg,
      belowHorizon,
      isFlatHold,
      target: activeTarget,
    });

    const directionalGuidance = computeDirectionalGuidance(smoothHeadingDeg, smoothAltDeg, isFlatHold);
    const chiralityHint = isFlatHold
      ? "Flat hold (sky view: E left / W right) \u00b7 Hold overhead for direct sky alignment"
      : "Overhead sky chart (E left / W right)";

    lastTelemetry = {
      azDeg: smoothAzDeg,
      altDeg: smoothAltDeg,
      headingDeg: smoothHeadingDeg,
      cardinal: getCardinalDirection(smoothHeadingDeg),
      azCardinal: getCardinalDirection(smoothAzDeg),
      target: activeTarget,
      belowHorizon,
      isFlatHold,
      chiralityHint,
      apertureZoom: currentZoom,
      apertureZoomEnabled,
      tracedIds: Array.from(tracedSet),
      reticleClient: { x: clientX, y: clientY },
      discUv: { u, v, r },
      directionalGuidance,
    };

    return lastTelemetry;
  }

  function setCalibrationGuidance({ active: on = false, targetCardinalDeg = 180 } = {}) {
    calGuidanceActive = Boolean(on);
    const parsedTarget = toFiniteNumberOrNull(targetCardinalDeg);
    if (parsedTarget !== null) {
      calTargetCardinalDeg = mod360(parsedTarget);
    }
    return { active: calGuidanceActive, targetCardinalDeg: calTargetCardinalDeg };
  }

  function setApertureZoom(on) {
    apertureZoomEnabled = Boolean(on);
    return apertureZoomEnabled;
  }

  function toggleApertureZoom() {
    return setApertureZoom(!apertureZoomEnabled);
  }

  function toggleTraceTarget() {
    const idx = activeTarget?.focusEntityIndex ?? activeTarget?.conEntityIdx ?? activeTarget?.entityIndex ?? null;
    if (!Number.isFinite(idx) || idx <= 0) {
      return { pinned: false, entityIndex: null, tracedIds: Array.from(tracedSet) };
    }

    let pinned;
    if (tracedSet.has(idx)) {
      tracedSet.delete(idx);
      pinned = false;
    } else {
      tracedSet.add(idx);
      pinned = true;
    }

    syncFocusIsolation();
    sensors?.triggerHaptic?.("lock");
    const tracedIds = Array.from(tracedSet);
    onTraceChange?.(tracedIds, {
      action: pinned ? "pin" : "unpin",
      entityIndex: idx,
      target: activeTarget,
    });

    return { pinned, entityIndex: idx, tracedIds };
  }

  function clearTraces() {
    if (tracedSet.size === 0) return [];
    tracedSet.clear();
    syncFocusIsolation();
    onTraceChange?.([], { action: "clear", entityIndex: null, target: null });
    return [];
  }

  function setTracedIds(ids) {
    tracedSet.clear();
    if (Array.isArray(ids) || ids instanceof Set) {
      for (const raw of ids) {
        const idx = toFiniteNumberOrNull(raw);
        if (idx !== null && idx > 0) tracedSet.add(idx);
      }
    }
    syncFocusIsolation();
    return Array.from(tracedSet);
  }

  function handlePointerDrag(dxPx, dyPx) {
    if (!active) return null;
    const dx = toFiniteNumberOrNull(dxPx) ?? 0;
    const dy = toFiniteNumberOrNull(dyPx) ?? 0;
    if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return null;

    if (typeof sensors?.applyPointerDrag === "function") {
      sensors.applyPointerDrag(dx, dy);
      return getEffectiveOrientation();
    }

    const bounds = engine?.getPosterScreenBounds?.();
    const discRadiusPx = Math.max(120, (bounds?.discRadiusPx || 240) * currentZoom);
    const degPerPx = 90.0 / discRadiusPx;

    const cur = getEffectiveOrientation();
    // Overhead planisphere (East = -u): dragging RIGHT moves North sky at top RIGHT (+dx increases heading & az)
    const nextHeading = mod360(cur.headingDeg + dx * degPerPx);
    const nextAz = mod360(cur.azDeg + dx * degPerPx);
    const nextAlt = clamp(cur.altDeg + dy * degPerPx, -40, 90);

    writeManualOrientation(nextAz, nextAlt, nextHeading);
    return { azDeg: nextAz, altDeg: nextAlt, headingDeg: nextHeading, mode: "manual" };
  }

  function aimAtClientPoint(clientX, clientY) {
    if (!active) return null;
    const cx = toFiniteNumberOrNull(clientX);
    const cy = toFiniteNumberOrNull(clientY);
    if (cx === null || cy === null) return null;
    const pt = clientToDiscPoint(cx, cy);
    if (!pt) return null;

    const { altDeg, azDeg } = discToAltAz(pt.u, pt.v);
    const clampedAlt = clamp(altDeg, -40, 90);
    const cur = getEffectiveOrientation();

    // Keep current compass heading steady so the chart does not spin under the user's tap/cursor.
    writeManualOrientation(azDeg, clampedAlt, cur.headingDeg);
    return { azDeg, altDeg: clampedAlt, headingDeg: cur.headingDeg, mode: "manual" };
  }

  function exit({ restore = true } = {}) {
    if (!active && !reticleEl && !prevViewSnapshot) {
      return { restored: false };
    }

    active = false;
    hasOrientationSample = false;

    if (reticleEl) {
      reticleEl.remove();
      reticleEl = null;
    }
    horizonArrowEl = null;
    tagEl = null;
    tagNameEl = null;
    tagMetaEl = null;

    engine?.setCompassBearing?.(null);

    tracedSet.clear();
    activeTarget = null;
    lastTargetKey = "";
    lastFocusSig = "";
    localAim = null;
    localAimBaseline = null;
    apertureZoomEnabled = false;
    currentZoom = 1.0;
    currentPanX = 0.0;
    currentPanY = 0.0;
    lastAppliedZoom = 1.0;
    lastAppliedPanX = 0.0;
    lastAppliedPanY = 0.0;
    lastTelemetry = null;

    const snap = prevViewSnapshot;
    prevViewSnapshot = null;

    if (restore && snap) {
      engine?.setLayoutMode?.(snap.layoutMode);
      engine?.setCameraMode?.(snap.cameraMode, { immediate: true });
      engine?.setZoom?.(snap.zoom);
      engine?.setPan?.(snap.panX, snap.panY);
      if (snap.skyVeilMode) {
        engine?.setSkyVeilMode?.(snap.skyVeilMode, { immediate: true });
      }
      if (engine?.focus) {
        if (snap.dimLevel != null) {
          engine.focus.setDimLevel?.(snap.dimLevel);
        }
        if (Array.isArray(snap.focusIds) && snap.focusIds.length > 0) {
          engine.focus.selectMany?.(snap.focusIds);
        } else {
          engine.focus.clear?.();
        }
      }
    }

    return { restored: Boolean(restore && snap) };
  }

  return {
    enter,
    update,
    toggleApertureZoom,
    setApertureZoom,
    setCalibrationGuidance,
    toggleTraceTarget,
    clearTraces,
    setTracedIds,
    handlePointerDrag,
    aimAtClientPoint,
    exit,
    isActive: () => active,
    isApertureZoomEnabled: () => apertureZoomEnabled,
    getTracedIds: () => Array.from(tracedSet),
    getActiveTarget: () => activeTarget,
    getLastTelemetry: () => lastTelemetry,
  };
}
