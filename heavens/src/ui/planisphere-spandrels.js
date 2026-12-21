/**
 * Map of the Heavens — Team C: Antique Planisphere Spandrels & Curved Arc Typography
 * ===================================================================================
 * Orchestrates:
 *   1. Exact live circular sky-disc pixel geometry -> drives CSS `shape-outside: circle(...)`
 *      contour floats in both left & right spandrels AND 4 delicate SVG `<textPath>` curved
 *      arc headers echoing the exact sky hemisphere radius.
 *   2. Explicit ASTRONOMY | ASTROLOGY discipline rendering across the 4 planisphere spandrels:
 *      - Astronomy: Plate Metadata & Coordinate Ledger (NW), Interactive 5-Tier Magnitude
 *        Legend (Mid-Left), Stacked Atlas Entries I..X (SW), Interactive Circular Deep-Sky
 *        Cluster Inset Selector & Plate (NE), Growing Monograph Field Notes I..X (SE).
 *      - Astrology: Natal Big Three (NW), Active Daily Transits & Retrograde Watch (SW),
 *        Complete Natal Planetary Positions Ledger Sun..Saturn (NE), Natal Birth Coordinates
 *        & Houses Axis (SE) — with full bidirectional map correspondence & 2-step expand!
 */

import { ENTITY_SLOTS, SHEET, STAR_TIERS } from "../contracts.js";
import {
  CLUSTER_CODES_ORDERED,
  CLUSTER_PLATES,
  pickBestVisibleClusterCode,
  renderClusterInsetCanvas,
} from "./cluster-inset.js";
import { ROMAN_NUMERALS } from "./constellation-inspector.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function formatLatLon(latDeg, lonDeg) {
  const latVal = toFiniteNumberOrNull(latDeg);
  const lonVal = toFiniteNumberOrNull(lonDeg);
  if (latVal === null || lonVal === null) return "\u2014";
  const latH = latVal >= 0 ? "N" : "S";
  const lonH = lonVal >= 0 ? "E" : "W";
  const aLat = Math.abs(latVal);
  const aLon = Math.abs(lonVal);
  const latTotalMin = Math.round(aLat * 60);
  const latD = Math.floor(latTotalMin / 60);
  const latM = latTotalMin % 60;
  const lonTotalMin = Math.round(aLon * 60);
  const lonD = Math.floor(lonTotalMin / 60);
  const lonM = lonTotalMin % 60;
  return `${latD}\u00b0${String(latM).padStart(2, "0")}\u2032${latH} \u00b7 ${lonD}\u00b0${String(lonM).padStart(2, "0")}\u2032${lonH}`;
}

function formatLst(lstDeg) {
  const lstVal = toFiniteNumberOrNull(lstDeg);
  if (lstVal === null) return "\u2014";
  const norm = ((lstVal % 360) + 360) % 360;
  const totalSec = Math.round((norm / 15.0) * 3600);
  const hh = Math.floor(totalSec / 3600) % 24;
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, "0")}h ${String(mm).padStart(2, "0")}m ${String(ss).padStart(2, "0")}s`;
}

function padIndex(i) {
  return String(i + 1).padStart(2, "0");
}

/**
 * Generate an authentic engraved geometric SVG star glyph matching STAR_TIERS (1..5).
 */
function buildStarTierSvg(tier) {
  if (tier === 1) {
    // 8-point sunburst
    return `<svg class="mag-star-svg" viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
      <polygon points="9,1.2 10.3,6.4 14.5,3.5 11.6,7.7 16.8,9 11.6,10.3 14.5,14.5 10.3,11.6 9,16.8 7.7,11.6 3.5,14.5 6.4,10.3 1.2,9 6.4,7.7 3.5,3.5 7.7,6.4" fill="currentColor" />
    </svg>`;
  }
  if (tier === 2) {
    // 6-point starburst
    return `<svg class="mag-star-svg" viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
      <polygon points="9,2.2 10.3,6.8 14.9,5.6 11.5,9 14.9,12.4 10.3,11.2 9,15.8 7.7,11.2 3.1,12.4 6.5,9 3.1,5.6 7.7,6.8" fill="currentColor" />
    </svg>`;
  }
  if (tier === 3) {
    // 4-point cross star
    return `<svg class="mag-star-svg" viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
      <polygon points="9,3.0 10.4,7.6 15.0,9 10.4,10.4 9,15.0 7.6,10.4 3.0,9 7.6,7.6" fill="currentColor" />
    </svg>`;
  }
  if (tier === 4) {
    // 4-point diamond
    return `<svg class="mag-star-svg" viewBox="0 0 18 18" width="13" height="13" aria-hidden="true">
      <polygon points="9,4.6 11.2,9 9,13.4 6.8,9" fill="currentColor" />
    </svg>`;
  }
  // 5th mag pinpoint dot
  return `<svg class="mag-star-svg" viewBox="0 0 18 18" width="12" height="12" aria-hidden="true">
    <circle cx="9" cy="9" r="2.2" fill="currentColor" />
  </svg>`;
}

/**
 * Compute visible star counts per magnitude tier (1..5) and find best visible exemplar constellation per tier.
 */
function analyzeVisibleMagnitudeTiers(catalogs, skyState) {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 };
  const exemplars = { 1: null, 2: null, 3: null, 4: null, 5: null };
  if (!catalogs?.stars || !skyState?.skyMatrix) return { counts, exemplars };

  const stars = catalogs.stars;
  const namedMap = catalogs.namedStarByIndex;
  const M = skyState.skyMatrix;

  for (let i = 0; i < stars.count; i++) {
    const i3 = i * 3;
    const ex = stars.positions[i3];
    const ey = stars.positions[i3 + 1];
    const ez = stars.positions[i3 + 2];
    const enuZ = M[2] * ex + M[5] * ey + M[8] * ez;
    if (enuZ <= 0.0) continue;
    const enuX = M[0] * ex + M[3] * ey + M[6] * ez;
    const enuY = M[1] * ex + M[4] * ey + M[7] * ez;
    const inv = 1.0 / (1.0 + enuZ);
    const u = -enuX * inv;
    const v = enuY * inv;
    if (u * u + v * v > SHEET.starClipR * SHEET.starClipR) continue;

    const mag = stars.mags[i];
    if (mag >= 5.5) continue;
    const tier = mag < 1.5 ? 1 : (mag < 2.5 ? 2 : (mag < 3.5 ? 3 : (mag < 4.5 ? 4 : 5)));
    counts[tier]++;
    counts.total++;

    const conIdx = stars.conEntityIdx[i];
    if (!conIdx) continue;
    const ns = namedMap?.get(i);
    // Prefer higher-altitude named stars in distinct constellations
    const score = enuZ * 2.0 + (ns?.name ? 1.5 : 0) - Math.abs(mag - (tier - 0.3)) * 0.25;
    if (!exemplars[tier] || score > exemplars[tier].score) {
      const conMeta = catalogs.constellationByEntity?.get(conIdx);
      exemplars[tier] = {
        score,
        starIndex: i,
        starName: ns?.name || conMeta?.name || `Mag ${tier}`,
        conEntityIndex: conIdx,
        conName: conMeta?.name || "",
        mag,
      };
    }
  }
  return { counts, exemplars };
}

/**
 * Create an SVG arc path string centered at (cx, cy) with radius R from startDeg to endDeg.
 * sweep = 1 for clockwise (top arcs NW/NE), sweep = 0 for counter-clockwise (bottom arcs SW/SE).
 */
function svgArcD(cx, cy, r, startDeg, endDeg, sweep) {
  const s = (startDeg * Math.PI) / 180;
  const e = (endDeg * Math.PI) / 180;
  const x0 = cx + r * Math.cos(s);
  const y0 = cy + r * Math.sin(s);
  const x1 = cx + r * Math.cos(e);
  const y1 = cy + r * Math.sin(e);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/**
 * Create the Planisphere Spandrels + Curved Arc Typography + Interactive Cluster Inset controller.
 */
export function createPlanisphereSpandrels({
  stageEl,
  arcsSvgEl,
  spandrelLeftEl,
  spandrelRightEl,
  // Astronomy containers
  astroMetaEl,
  magLegendEl,
  atlasListEl,
  clusterTabsEl,
  clusterCanvasEl,
  clusterMetaEl,
  clusterActionEl,
  monographNotesEl,
  // Astrology containers
  natalBig3El,
  natalTriadBtn,
  natalTransitsEl,
  natalPositionsEl,
  natalCoordsEl,
  // Callbacks
  onAtlasEntryClick = null,
  onAtlasEntryDetail = null,
  onAtlasEntryRemove = null,
  onMagnitudePreview = null,
  onClusterIsolate = null,
  onClusterDetail = null,
  onAstroEntityClick = null,
  onHighlightTriad = null,
  onSwitchToBirthSky = null,
  onOpenBirthEditor = null,
}) {
  let discipline = "astronomy"; // "astronomy" | "astrology"
  let currentPresetId = "AHSOKA_HOLO";
  let currentCatalogs = null;
  let currentSkyState = null;
  let currentNatalChart = null;
  let currentDailyBrief = null;
  let currentStackDetails = [];
  let currentSelectedSet = new Set();
  let currentActiveEntity = null;
  let activeMagTier = null;
  let manualClusterCode = null; // user-picked cluster code when multiple cluster constellations stacked
  let activeClusterCode = "Tau";
  let lastAstroRowKey = null; // tracks 2-step click-to-expand on astrology rows
  let lastTierStatsKey = "";
  let cachedTierStats = null;

  // -------------------------------------------------------------------------
  // 1. Live Circular Sky Geometry -> CSS `shape-outside: circle(...)` + SVG Arcs
  // -------------------------------------------------------------------------
  function updateGeometry({
    viewportW = window.innerWidth,
    viewportH = window.innerHeight,
    layoutMode = "stage",
    isFullScreen = false,
    zenithZoom = 1.0,
    zenithPanX = 0.0,
    zenithPanY = 0.0,
    cameraMode = "zenith",
  } = {}) {
    const aspect = Math.max(0.2, viewportW / Math.max(1, viewportH));
    const isPortraitMobile = viewportW < viewportH && viewportW <= 720;
    const isStageDesktop = layoutMode === "stage" && viewportW > 860 && cameraMode === "zenith";

    const discVisualR = isFullScreen ? 0.205 : (isPortraitMobile ? 0.202 : 0.210);
    const bottomBreathY = isFullScreen ? -0.011 : (isPortraitMobile ? -0.008 : -0.012);
    const halfH = aspect >= 1.0 ? discVisualR : discVisualR / aspect;
    const metersPerPx = ((2.0 * halfH) / Math.max(0.5, zenithZoom)) / Math.max(1, viewportH);

    const rimRPx = SHEET.discOuterRimRM / metersPerPx;
    const clearRPx = 0.197 / metersPerPx;
    const discCxPx = viewportW * 0.5 - zenithPanX / metersPerPx;
    const discCyPx = viewportH * 0.5 + (bottomBreathY + zenithPanY) / metersPerPx;

    // Update CSS custom properties driving `shape-outside: circle(...)` floats!
    const topInset = 52;
    const botInset = 54;
    const scrollH = Math.max(260, viewportH - topInset - botInset);
    const cyRel = Math.max(40, discCyPx - topInset);
    const arcClearPad = viewportW >= 1220 ? 30 : 22;
    const contourR = Math.round(clearRPx + arcClearPad);
    const maxContourW = Math.max(60, Math.round(viewportW * 0.5 - 210));
    const contourW = Math.min(contourR, maxContourW);

    if (stageEl) {
      stageEl.style.setProperty("--sp-circle-r", `${contourR}px`);
      stageEl.style.setProperty("--sp-circle-w", `${contourW}px`);
      stageEl.style.setProperty("--sp-cy-rel", `${Math.round(cyRel)}px`);
      stageEl.style.setProperty("--sp-scroll-h", `${Math.round(scrollH)}px`);
    }

    // Show spandrels only in Desktop circular stage mode (calm zenith)
    const showSpandrels = isStageDesktop && !isFullScreen && viewportW >= 1040;
    document.body.classList.toggle("has-planisphere-spandrels", showSpandrels);

    // Update 4 delicate SVG curved arc headers echoing the exact sky circle radius!
    if (!arcsSvgEl) return;
    const showArcs =
      showSpandrels &&
      zenithZoom >= 0.90 &&
      zenithZoom <= 1.14 &&
      Math.abs(zenithPanX) < 0.025 &&
      Math.abs(zenithPanY) < 0.025;

    arcsSvgEl.style.opacity = showArcs ? "1" : "0";
    if (!showArcs) return;

    arcsSvgEl.setAttribute("viewBox", `0 0 ${viewportW} ${viewportH}`);
    const arcR = clearRPx + 11;
    const arcRBottom = clearRPx + 17;

    const labels = discipline === "astrology"
      ? {
          nw: "NATAL PLANISPHERE \u00b7 BIG THREE",
          ne: "NATAL POSITIONS \u00b7 SUN \u2014 SATURN",
          sw: "DAILY TRANSITS \u00b7 RETROGRADE WATCH",
          se: "NATAL EPOCH \u00b7 COORDINATES",
        }
      : {
          nw: "PLATE I \u00b7 CELESTIAL HEMISPHERE",
          ne: "SURVEY PLATE \u00b7 DEEP-SKY INSET",
          sw: "MAGNITUDE SCALE \u00b7 ATLAS STACK",
          se: "MONOGRAPH NOTES \u00b7 I \u2014 X",
        };

    const defs = [
      { id: "arc-nw", r: arcR, a0: 204, a1: 244, sweep: 1, text: labels.nw },
      { id: "arc-ne", r: arcR, a0: 296, a1: 336, sweep: 1, text: labels.ne },
      { id: "arc-sw", r: arcRBottom, a0: 156, a1: 116, sweep: 0, text: labels.sw },
      { id: "arc-se", r: arcRBottom, a0: 64, a1: 24, sweep: 0, text: labels.se },
    ];

    arcsSvgEl.textContent = "";
    const defsEl = document.createElementNS(SVG_NS, "defs");
    const groupEl = document.createElementNS(SVG_NS, "g");
    groupEl.setAttribute("class", "planisphere-arc-group");

    for (const d of defs) {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("id", d.id);
      p.setAttribute("d", svgArcD(discCxPx, discCyPx, d.r, d.a0, d.a1, d.sweep));
      p.setAttribute("fill", "none");
      defsEl.appendChild(p);

      // Subtle engraved guide arc hugging just inside the curved text
      const guideR = d.sweep === 1 ? d.r - 4.5 : d.r - 10.5;
      const guide = document.createElementNS(SVG_NS, "path");
      guide.setAttribute("d", svgArcD(discCxPx, discCyPx, guideR, d.a0, d.a1, d.sweep));
      guide.setAttribute("class", "planisphere-arc-rule");
      groupEl.appendChild(guide);

      // Tiny radial hairline ticks at both ends of each curved spandrel arc
      for (const ang of [d.a0, d.a1]) {
        const rad = (ang * Math.PI) / 180;
        const tick = document.createElementNS(SVG_NS, "line");
        tick.setAttribute("x1", (discCxPx + (guideR - 3.5) * Math.cos(rad)).toFixed(2));
        tick.setAttribute("y1", (discCyPx + (guideR - 3.5) * Math.sin(rad)).toFixed(2));
        tick.setAttribute("x2", (discCxPx + (guideR + 3.5) * Math.cos(rad)).toFixed(2));
        tick.setAttribute("y2", (discCyPx + (guideR + 3.5) * Math.sin(rad)).toFixed(2));
        tick.setAttribute("class", "planisphere-arc-tick");
        groupEl.appendChild(tick);
      }

      const txt = document.createElementNS(SVG_NS, "text");
      txt.setAttribute("class", "planisphere-arc-text");
      const tp = document.createElementNS(SVG_NS, "textPath");
      tp.setAttribute("href", `#${d.id}`);
      tp.setAttribute("startOffset", "50%");
      tp.setAttribute("text-anchor", "middle");
      tp.textContent = d.text;
      txt.appendChild(tp);
      groupEl.appendChild(txt);
    }

    arcsSvgEl.appendChild(defsEl);
    arcsSvgEl.appendChild(groupEl);
  }

  // -------------------------------------------------------------------------
  // 2. Astronomy Mode Rendering
  // -------------------------------------------------------------------------
  function renderPlateMetadata() {
    if (!astroMetaEl || !currentSkyState) return;
    const sk = currentSkyState;
    const loc = sk.locationName || "MAUI, HAWAI\u02BBI";
    const coords = formatLatLon(sk.latDeg, sk.lonDeg);
    const lstDeg = toFiniteNumberOrNull(sk.timeState?.lstDeg);
    const lstHms = formatLst(lstDeg);
    const lstDisplay = lstDeg !== null ? `${lstHms} (${lstDeg.toFixed(1)}\u00b0)` : "\u2014";
    const latVal = toFiniteNumberOrNull(sk.latDeg);
    const decZen = latVal !== null ? `${latVal >= 0 ? "+" : ""}${latVal.toFixed(1)}\u00b0` : "\u2014";
    const visStars = cachedTierStats?.counts?.total ?? 0;

    astroMetaEl.innerHTML = `
      <div class="sp-section-head">
        <span class="sp-kicker">I &middot; Plate Coordinates</span>
      </div>
      <div class="sp-plate-loc">${loc}</div>
      <div class="sp-meta-grid">
        <div class="sp-meta-row"><span class="sp-meta-k">Coords</span><span class="sp-meta-v">${coords}</span></div>
        <div class="sp-meta-row"><span class="sp-meta-k">Epoch</span><span class="sp-meta-v">${sk.dateStr || ""} &middot; ${(sk.timeStr || "").slice(0, 5)} ${sk.tzLabel || ""}</span></div>
        <div class="sp-meta-row"><span class="sp-meta-k">LST</span><span class="sp-meta-v">${lstDisplay}</span></div>
        <div class="sp-meta-row"><span class="sp-meta-k">Zenith</span><span class="sp-meta-v">Alt 90\u00b0 &middot; Dec ${decZen} &middot; ${visStars.toLocaleString()} stars</span></div>
      </div>
    `;
  }

  function renderMagnitudeLegend() {
    if (!magLegendEl || !cachedTierStats) return;
    const { counts, exemplars } = cachedTierStats;
    magLegendEl.textContent = "";

    const head = document.createElement("div");
    head.className = "sp-section-head";
    head.innerHTML = `<span class="sp-kicker">II &middot; Magnitude Scale</span><span class="sp-kicker-note">Click to preview</span>`;
    magLegendEl.appendChild(head);

    const list = document.createElement("div");
    list.className = "mag-tier-list";

    for (const spec of STAR_TIERS) {
      const t = spec.tier;
      const ex = exemplars[t];
      const cnt = counts[t] || 0;
      const wrap = document.createElement("div");
      wrap.className = "sp-row-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mag-tier-row";
      if (activeMagTier === t) btn.classList.add("is-active");
      const rangeStr = t === 1 ? "< 1.5" : `${(t - 0.5).toFixed(1)}\u2013${(t + 0.5).toFixed(1)}`;
      btn.innerHTML = `
        <span class="mag-tier-glyph">${buildStarTierSvg(t)}</span>
        <span class="mag-tier-ord">${spec.ordinal}</span>
        <span class="mag-tier-range">m ${rangeStr}</span>
        <span class="mag-tier-cnt">${cnt}</span>
      `;
      btn.title = ex
        ? `Preview ${spec.ordinal} magnitude (${ex.starName} in ${ex.conName})`
        : `${spec.ordinal} magnitude stars (${cnt} visible)`;
      btn.addEventListener("click", () => {
        if (activeMagTier === t) {
          activeMagTier = null;
          if (typeof onMagnitudePreview === "function") onMagnitudePreview(null, null);
        } else {
          activeMagTier = t;
          if (typeof onMagnitudePreview === "function") onMagnitudePreview(t, ex);
        }
        renderMagnitudeLegend();
      });
      wrap.appendChild(btn);
      list.appendChild(wrap);
    }

    magLegendEl.appendChild(list);

    if (activeMagTier && exemplars[activeMagTier]) {
      const ex = exemplars[activeMagTier];
      const note = document.createElement("div");
      note.className = "mag-preview-note";
      note.textContent = `${STAR_TIERS[activeMagTier - 1].ordinal} Mag \u00b7 ${ex.starName} (m ${ex.mag.toFixed(1)}) in ${ex.conName}`;
      magLegendEl.appendChild(note);
    }
  }

  function renderAtlasStackList() {
    if (!atlasListEl) return;
    atlasListEl.textContent = "";

    const head = document.createElement("div");
    head.className = "sp-section-head";
    const countLabel = currentStackDetails.length > 0
      ? `${ROMAN_NUMERALS[currentStackDetails.length - 1] || currentStackDetails.length} / X`
      : "0 / X";
    head.innerHTML = `<span class="sp-kicker">III &middot; Atlas Stack</span><span class="sp-kicker-count">${countLabel}</span>`;
    atlasListEl.appendChild(head);

    if (currentStackDetails.length === 0) {
      const empty = document.createElement("p");
      empty.className = "sp-empty-note";
      empty.textContent = "Click constellations, planets, or great circles on the hemisphere to stack up to X atlas entries.";
      atlasListEl.appendChild(empty);
      return;
    }

    const compact = currentStackDetails.length >= 6;
    const ul = document.createElement("div");
    ul.className = compact ? "sp-atlas-list is-compact" : "sp-atlas-list";

    currentStackDetails.forEach((detail, idx) => {
      const isActive = detail.entityIndex === currentActiveEntity;
      const row = document.createElement("div");
      row.className = "sp-atlas-entry";
      if (isActive) row.classList.add("is-active");
      row.setAttribute("role", "button");
      row.tabIndex = 0;

      row.innerHTML = `
        <span class="sp-atlas-head">
          <span class="sp-atlas-idx">
            <span class="sp-diamond" aria-hidden="true"></span>
            <span>${padIndex(idx)} &middot; ${ROMAN_NUMERALS[idx] || idx + 1}</span>
          </span>
          <span class="sp-atlas-controls">
            <button type="button" class="sp-detail-link" title="Expand full dossier">Detail &#x2197;</button>
            <button type="button" class="sp-remove-btn" title="Remove from stack" aria-label="Remove ${detail.title}">&times;</button>
          </span>
        </span>
        <span class="sp-atlas-title-row">
          <span class="sp-atlas-title">${detail.title}</span>
          <span class="sp-atlas-meaning">${detail.meaning || ""}</span>
        </span>
      `;

      const detailBtn = row.querySelector(".sp-detail-link");
      detailBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onAtlasEntryDetail === "function") onAtlasEntryDetail(detail.entityIndex);
      });

      const removeBtn = row.querySelector(".sp-remove-btn");
      removeBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onAtlasEntryRemove === "function") onAtlasEntryRemove(detail.entityIndex);
      });

      const triggerRow = () => {
        if (isActive) {
          // 2nd click on already-active side entry expands the gently blurred editorial dossier!
          if (typeof onAtlasEntryDetail === "function") onAtlasEntryDetail(detail.entityIndex);
        } else {
          // 1st click corresponds with & highlights on the live sky map!
          if (typeof onAtlasEntryClick === "function") onAtlasEntryClick(detail.entityIndex);
        }
      };

      row.addEventListener("click", triggerRow);
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          triggerRow();
        }
      });

      ul.appendChild(row);
    });

    atlasListEl.appendChild(ul);
  }

  function resolveClusterInsetSelection() {
    // Collect all cluster-bearing constellations currently in the stack
    const stackedClusterCodes = [];
    for (const d of currentStackDetails) {
      const code = d.meta?.iauCode;
      if (code && CLUSTER_PLATES[code] && !stackedClusterCodes.includes(code)) {
        stackedClusterCodes.push(code);
      }
    }

    if (stackedClusterCodes.length > 0) {
      if (manualClusterCode && stackedClusterCodes.includes(manualClusterCode)) {
        activeClusterCode = manualClusterCode;
      } else {
        // Default to active entity if it has a cluster plate, else latest stacked cluster
        const activeDetail = currentStackDetails.find((d) => d.entityIndex === currentActiveEntity);
        const activeCode = activeDetail?.meta?.iauCode;
        activeClusterCode = (activeCode && CLUSTER_PLATES[activeCode])
          ? activeCode
          : stackedClusterCodes[stackedClusterCodes.length - 1];
      }
      return { mode: "stacked_clusters", codes: stackedClusterCodes, plate: CLUSTER_PLATES[activeClusterCode], fallbackConMeta: null };
    }

    // If a non-cluster constellation is actively stacked, show its tangent-plane star plate!
    const activeDetail = currentStackDetails.find((d) => d.entityIndex === currentActiveEntity);
    if (activeDetail && activeDetail.kind === "constellation") {
      return { mode: "con_plate", codes: [], plate: null, fallbackConMeta: activeDetail.meta };
    }

    // Idle opening view: showcase highest visible celebrated deep-sky cluster above current horizon
    const best = manualClusterCode && CLUSTER_PLATES[manualClusterCode]
      ? manualClusterCode
      : pickBestVisibleClusterCode(currentCatalogs, currentSkyState);
    activeClusterCode = best;
    return { mode: "featured_cluster", codes: [best], plate: CLUSTER_PLATES[best], fallbackConMeta: null };
  }

  function renderClusterInset() {
    if (!clusterCanvasEl || !currentCatalogs) return;
    const sel = resolveClusterInsetSelection();

    // Render interactive cluster selector hairline tabs when 2+ cluster constellations are stacked
    if (clusterTabsEl) {
      clusterTabsEl.textContent = "";
      if (sel.mode === "stacked_clusters" && sel.codes.length >= 2) {
        clusterTabsEl.hidden = false;
        sel.codes.forEach((code) => {
          const p = CLUSTER_PLATES[code];
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "cluster-tab-btn";
          if (code === activeClusterCode) btn.classList.add("is-active");
          btn.textContent = p.shortLabel;
          btn.addEventListener("click", () => {
            manualClusterCode = code;
            activeClusterCode = code;
            renderClusterInset();
          });
          clusterTabsEl.appendChild(btn);
        });
      } else {
        clusterTabsEl.hidden = true;
      }
    }

    const insetMetrics = renderClusterInsetCanvas(clusterCanvasEl, {
      plate: sel.plate,
      fallbackConMeta: sel.fallbackConMeta,
      catalogs: currentCatalogs,
      presetId: currentPresetId,
    });

    if (clusterMetaEl) {
      if (sel.plate) {
        const p = sel.plate;
        clusterMetaEl.innerHTML = `
          <div class="cluster-plate-title">${p.title}</div>
          <div class="cluster-plate-sub">${p.conName} &middot; ${p.catalog} &middot; ${p.distance}</div>
          <p class="cluster-plate-note">${p.note}</p>
        `;
      } else if (sel.fallbackConMeta) {
        const dynScaleDeg = toFiniteNumberOrNull(insetMetrics?.scaleBarDeg ?? clusterCanvasEl?.dataset?.scaleBarDeg) ?? 5;
        const scaleLabel = Number.isInteger(dynScaleDeg) ? String(dynScaleDeg) : String(Number(dynScaleDeg.toFixed(2)));
        clusterMetaEl.innerHTML = `
          <div class="cluster-plate-title">${sel.fallbackConMeta.name} Survey Plate</div>
          <div class="cluster-plate-sub">IAU ${sel.fallbackConMeta.iauCode} &middot; Tangent Field</div>
          <p class="cluster-plate-note">Real J2000 HYG projection with asterism alignment and ${scaleLabel}\u00b0 angular scale bar.</p>
        `;
      }
    }

    if (clusterActionEl) {
      const targetCode = sel.plate?.iauCode || sel.fallbackConMeta?.iauCode;
      const conMeta = targetCode ? currentCatalogs.constellationByCode?.get(targetCode.toLowerCase()) : null;
      if (conMeta) {
        const inStack = currentSelectedSet.has(conMeta.entityIndex);
        clusterActionEl.hidden = false;
        clusterActionEl.textContent = inStack ? "Dossier \u2197" : "Isolate \u2192";
        clusterActionEl.onclick = () => {
          if (inStack) {
            if (typeof onClusterDetail === "function") onClusterDetail(conMeta.entityIndex);
          } else {
            if (typeof onClusterIsolate === "function") onClusterIsolate(conMeta.entityIndex);
          }
        };
      } else {
        clusterActionEl.hidden = true;
      }
    }
  }

  function renderMonographNotes() {
    if (!monographNotesEl) return;
    monographNotesEl.textContent = "";

    const head = document.createElement("div");
    head.className = "sp-section-head";
    head.innerHTML = `<span class="sp-kicker">Monograph Field Notes</span>`;
    monographNotesEl.appendChild(head);

    if (currentStackDetails.length === 0) {
      const p = document.createElement("p");
      p.className = "sp-empty-note";
      p.textContent = "Historical mythology, cross-cultural nomenclature, and live ephemeris accumulate here as targets are stacked.";
      monographNotesEl.appendChild(p);
      return;
    }

    const compact = currentStackDetails.length >= 5;
    const list = document.createElement("div");
    list.className = compact ? "sp-monograph-list is-compact" : "sp-monograph-list";

    // Display active target first or in stack order with active expanded
    currentStackDetails.forEach((detail, idx) => {
      const isActive = detail.entityIndex === currentActiveEntity;
      const card = document.createElement("div");
      card.className = "sp-note-entry";
      if (isActive) card.classList.add("is-active");
      card.setAttribute("role", "button");
      card.tabIndex = 0;

      const loreExcerpt = detail.lore?.note || detail.summaryLine || "";
      const cultures = (detail.lore?.names || []).slice(0, 2).map((n) => `${n.culture} ${n.name}`).join(" \u00b7 ");
      const factsLine = detail.kind === "body" && detail.facts?.length
        ? detail.facts.slice(0, 3).map((f) => `${f.key} ${f.val}`).join(" \u00b7 ")
        : detail.summaryLine;

      card.innerHTML = `
        <div class="sp-note-head">
          <span class="sp-note-title">${ROMAN_NUMERALS[idx] || idx + 1} &middot; ${detail.title}</span>
          <button type="button" class="sp-detail-link" title="Expand full dossier">Detail &#x2197;</button>
        </div>
        <div class="sp-note-sub">${factsLine}</div>
        ${isActive || !compact ? `<p class="sp-note-body">${loreExcerpt}</p>` : ""}
        ${isActive && cultures ? `<div class="sp-note-cultures">${cultures}</div>` : ""}
      `;

      const detBtn = card.querySelector(".sp-detail-link");
      detBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onAtlasEntryDetail === "function") onAtlasEntryDetail(detail.entityIndex);
      });

      const handleClick = () => {
        if (isActive) {
          if (typeof onAtlasEntryDetail === "function") onAtlasEntryDetail(detail.entityIndex);
        } else {
          if (typeof onAtlasEntryClick === "function") onAtlasEntryClick(detail.entityIndex);
        }
      };

      card.addEventListener("click", handleClick);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      });

      list.appendChild(card);
    });

    monographNotesEl.appendChild(list);
  }

  // -------------------------------------------------------------------------
  // 3. Astrology Mode Rendering (Boxless Natal Planisphere Folio)
  // -------------------------------------------------------------------------
  function handleAstroRowInteraction(rowKey, entityIds, primaryEntityId) {
    const validIds = entityIds.filter((x) => x != null);
    if (!validIds.length) return;
    const isAlreadyHighlighted =
      lastAstroRowKey === rowKey &&
      validIds.every((id) => currentSelectedSet.has(id));

    if (isAlreadyHighlighted) {
      // 2nd click -> open gently blurred full editorial dossier!
      if (typeof onAstroEntityClick === "function") {
        onAstroEntityClick({ entityIds: validIds, primaryEntityId: primaryEntityId ?? validIds[0], expand: true });
      }
    } else {
      lastAstroRowKey = rowKey;
      // 1st click -> immediately highlight & isolate on live circular sky map!
      if (typeof onAstroEntityClick === "function") {
        onAstroEntityClick({ entityIds: validIds, primaryEntityId: primaryEntityId ?? validIds[0], expand: false });
      }
    }
  }

  function renderNatalBigThree() {
    if (!natalBig3El || !currentNatalChart) return;
    natalBig3El.textContent = "";

    const isTimeUnknown = Boolean(currentNatalChart.timeUnknown || currentNatalChart.profile?.timeUnknown);
    const triad = [
      {
        key: "big3-sun",
        role: "Sun",
        planetId: ENTITY_SLOTS.PLANET_IDS.Sun,
        data: currentNatalChart.sunSign,
      },
      {
        key: "big3-moon",
        role: "Moon",
        planetId: ENTITY_SLOTS.PLANET_IDS.Moon,
        data: currentNatalChart.moonSign,
      },
      {
        key: "big3-rising",
        role: "Rising",
        planetId: null,
        data: isTimeUnknown ? null : currentNatalChart.risingSign,
      },
    ];

    for (const item of triad) {
      const wrap = document.createElement("div");
      wrap.className = "sp-row-wrap";
      if (!item.data) {
        const row = document.createElement("div");
        row.className = "sp-triad-row sp-triad-row--unknown";
        row.innerHTML = `
          <span class="sp-triad-role">${item.role}</span>
          <span class="sp-triad-sign">Noon Chart &middot; Time Unknown</span>
          <span class="sp-triad-deg">&mdash;</span>
        `;
        wrap.appendChild(row);
        natalBig3El.appendChild(wrap);
        continue;
      }
      const conId = item.data.entityIndex;
      const ids = [conId, item.planetId].filter((x) => x != null);
      const isLit = ids.some((id) => currentSelectedSet.has(id));
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sp-triad-row";
      if (isLit) btn.classList.add("is-active");
      btn.innerHTML = `
        <span class="sp-triad-role">${item.role}</span>
        <span class="sp-triad-sign">${item.data.glyph || ""}\uFE0E ${item.data.name || ""}</span>
        <span class="sp-triad-deg">${item.data.degFormatted || ""}</span>
      `;
      btn.title = `Click to highlight ${item.role} (${item.data.name || ""}) on sky; click again for full dossier`;
      btn.addEventListener("click", () => {
        handleAstroRowInteraction(item.key, ids, conId ?? item.planetId);
      });
      wrap.appendChild(btn);
      natalBig3El.appendChild(wrap);
    }

    if (natalTriadBtn) {
      natalTriadBtn.onclick = () => {
        lastAstroRowKey = "triad-all";
        if (typeof onHighlightTriad === "function") onHighlightTriad();
      };
    }
  }

  function renderNatalTransits() {
    if (!natalTransitsEl) return;
    natalTransitsEl.textContent = "";

    const highlights = currentDailyBrief?.highlights || [];
    const activeRxPlanets = (currentSkyState?.planets || []).filter((p) => p.isRetrograde);

    if (highlights.length === 0 && activeRxPlanets.length === 0) {
      const empty = document.createElement("p");
      empty.className = "sp-empty-note";
      empty.textContent = "No tight major transits or retrogrades active today. Click any natal sign above to isolate on the sky.";
      natalTransitsEl.appendChild(empty);
      return;
    }

    for (let i = 0; i < highlights.length; i++) {
      const h = highlights[i];
      const ids = [h.transitEntityId, h.natalConEntityId].filter((x) => x != null);
      const isLit = ids.length > 0 && ids.some((id) => currentSelectedSet.has(id));
      const rowKey = `transit-${i}-${h.transitPlanet}-${h.natalConEntityId}`;

      const wrap = document.createElement("div");
      wrap.className = "sp-row-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sp-transit-row sp-transit-row--${h.tone || "flow"}`;
      if (isLit) btn.classList.add("is-active");
      btn.innerHTML = `
        <span class="sp-transit-pip" aria-hidden="true"></span>
        <span class="sp-transit-copy">
          <span class="sp-transit-title">${h.title}</span>
          <span class="sp-transit-detail">${h.detail}</span>
        </span>
      `;
      btn.title = "Click to isolate transit on sky; click again to open full dossier";
      btn.addEventListener("click", () => {
        handleAstroRowInteraction(rowKey, ids, h.natalConEntityId ?? h.transitEntityId);
      });
      wrap.appendChild(btn);
      natalTransitsEl.appendChild(wrap);
    }

    // Retrograde watch footer line for any sky retrograde not already featured
    for (const rxP of activeRxPlanets) {
      if (highlights.some((h) => h.transitPlanet === rxP.name && h.kind === "natal_retrograde")) continue;
      const isLit = currentSelectedSet.has(rxP.entityIndex);
      const wrap = document.createElement("div");
      wrap.className = "sp-row-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sp-transit-row sp-transit-row--tension";
      if (isLit) btn.classList.add("is-active");
      btn.innerHTML = `
        <span class="sp-transit-pip" aria-hidden="true"></span>
        <span class="sp-transit-copy">
          <span class="sp-transit-title">${rxP.name} Retrograde (\u211E)</span>
          <span class="sp-transit-detail">Apparent retrograde motion active in today's sky</span>
        </span>
      `;
      btn.addEventListener("click", () => {
        handleAstroRowInteraction(`rx-${rxP.name}`, [rxP.entityIndex], rxP.entityIndex);
      });
      wrap.appendChild(btn);
      natalTransitsEl.appendChild(wrap);
    }
  }

  function renderNatalPositions() {
    if (!natalPositionsEl || !currentNatalChart) return;
    natalPositionsEl.textContent = "";

    const classical = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
    const rows = (currentNatalChart.placements || []).filter((p) => classical.includes(p.name));

    for (const p of rows) {
      const ids = [p.entityIndex, p.constellationEntityIndex].filter((x) => x != null);
      const isLit = ids.some((id) => currentSelectedSet.has(id));
      const rowKey = `natal-pos-${p.name}`;

      const wrap = document.createElement("div");
      wrap.className = "sp-row-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sp-natal-pos-row";
      if (isLit) btn.classList.add("is-active");
      const rxHtml = p.isRetrograde ? `<span class="rx-mark">\u211E</span>` : "";
      btn.innerHTML = `
        <span class="sp-natal-body">${p.symbol} ${p.name}</span>
        <span class="sp-natal-sign">${p.glyph}\uFE0E ${p.sign} ${p.degFormatted}${rxHtml}</span>
      `;
      btn.title = `Click to isolate ${p.name} & ${p.sign} on live sky; click again for full dossier`;
      btn.addEventListener("click", () => {
        handleAstroRowInteraction(rowKey, ids, p.constellationEntityIndex ?? p.entityIndex);
      });
      wrap.appendChild(btn);
      natalPositionsEl.appendChild(wrap);
    }
  }

  function renderNatalCoordinates() {
    if (!natalCoordsEl || !currentNatalChart) return;
    const prof = currentNatalChart.profile || {};
    const coords = formatLatLon(prof.latDeg, prof.lonDeg);
    const isTimeUnknown = Boolean(currentNatalChart.timeUnknown || prof.timeUnknown);
    const asc = isTimeUnknown ? null : currentNatalChart.risingSign;
    const mc = isTimeUnknown ? null : currentNatalChart.mcSign;
    const timeShort = (prof.timeStr || "08:30").slice(0, 5);
    const epochHtml = isTimeUnknown
      ? `${prof.dateStr || ""} &middot; Noon Chart &middot; Time Unknown`
      : `${prof.dateStr || ""} &middot; ${timeShort} ${prof.tzLabel || ""}`;
    const ascHtml = asc
      ? `${asc.glyph || ""}\uFE0E ${asc.name || ""} ${asc.degFormatted || ""}`
      : "Noon Chart &middot; Time Unknown";
    const mcHtml = mc
      ? `${mc.glyph || ""}\uFE0E ${mc.name || ""} ${mc.degFormatted || ""}`
      : "Noon Chart &middot; Time Unknown";

    natalCoordsEl.innerHTML = `
      <div class="sp-section-head">
        <span class="sp-kicker">Natal Birth Coordinates</span>
      </div>
      <div class="sp-plate-loc">${prof.locationName || prof.label || ""}</div>
      <div class="sp-meta-grid">
        <div class="sp-meta-row"><span class="sp-meta-k">Coords</span><span class="sp-meta-v">${coords}</span></div>
        <div class="sp-meta-row"><span class="sp-meta-k">Epoch</span><span class="sp-meta-v">${epochHtml}</span></div>
        <div class="sp-meta-row"><span class="sp-meta-k">Ascendant</span><span class="sp-meta-v">${ascHtml}</span></div>
        <div class="sp-meta-row"><span class="sp-meta-k">Midheaven</span><span class="sp-meta-v">${mcHtml}</span></div>
      </div>
      <div class="sp-astro-actions">
        <button id="sp-btn-birth-sky" type="button" class="sp-detail-link">View Birth Sky &rarr;</button>
        <button id="sp-btn-edit-birth" type="button" class="sp-detail-link">Edit Birth Data</button>
      </div>
    `;

    natalCoordsEl.querySelector("#sp-btn-birth-sky")?.addEventListener("click", () => {
      if (typeof onSwitchToBirthSky === "function") onSwitchToBirthSky();
    });
    natalCoordsEl.querySelector("#sp-btn-edit-birth")?.addEventListener("click", () => {
      if (typeof onOpenBirthEditor === "function") onOpenBirthEditor();
    });
  }

  // -------------------------------------------------------------------------
  // 4. Unified Update Entrypoints
  // -------------------------------------------------------------------------
  function renderAll() {
    if (spandrelLeftEl) spandrelLeftEl.dataset.discipline = discipline;
    if (spandrelRightEl) spandrelRightEl.dataset.discipline = discipline;

    if (discipline === "astronomy") {
      renderPlateMetadata();
      renderMagnitudeLegend();
      renderAtlasStackList();
      renderClusterInset();
      renderMonographNotes();
    } else {
      renderNatalBigThree();
      renderNatalTransits();
      renderNatalPositions();
      renderNatalCoordinates();
    }
  }

  function updateSky({ catalogs, skyState, natalChart, dailyBrief }) {
    currentCatalogs = catalogs || currentCatalogs;
    currentSkyState = skyState || currentSkyState;
    currentNatalChart = natalChart || currentNatalChart;
    currentDailyBrief = dailyBrief || currentDailyBrief;

    // Recompute magnitude tier stats when minute changes (cheap & crisp!)
    const key = `${currentSkyState?.dateStr || ""}_${(currentSkyState?.timeStr || "").slice(0, 5)}_${currentSkyState?.locationName || ""}`;
    if (key !== lastTierStatsKey && currentCatalogs && currentSkyState) {
      lastTierStatsKey = key;
      cachedTierStats = analyzeVisibleMagnitudeTiers(currentCatalogs, currentSkyState);
    }
    renderAll();
  }

  function updateStack({ stackDetails, selectedSet, activeEntityIndex }) {
    currentStackDetails = Array.isArray(stackDetails) ? stackDetails : [];
    currentSelectedSet = new Set(selectedSet || []);
    currentActiveEntity = activeEntityIndex ?? null;
    if (currentSelectedSet.size === 0) {
      lastAstroRowKey = null;
      activeMagTier = null;
    }
    renderAll();
  }

  function setDiscipline(nextDiscipline, geomOpts = null) {
    discipline = nextDiscipline === "astrology" ? "astrology" : "astronomy";
    document.body.classList.toggle("is-discipline-astrology", discipline === "astrology");
    document.body.classList.toggle("is-discipline-astronomy", discipline === "astronomy");
    if (geomOpts) updateGeometry(geomOpts);
    renderAll();
  }

  function setPreset(presetId) {
    currentPresetId = presetId || "AHSOKA_HOLO";
    if (discipline === "astronomy") {
      renderClusterInset();
    }
  }

  function selectClusterInset(iauCode) {
    if (!iauCode) return null;
    const norm = Object.keys(CLUSTER_PLATES).find((k) => k.toLowerCase() === String(iauCode).toLowerCase());
    if (!norm) return null;
    manualClusterCode = norm;
    activeClusterCode = norm;
    if (discipline === "astronomy") renderClusterInset();
    return CLUSTER_PLATES[norm];
  }

  return {
    updateGeometry,
    updateSky,
    updateStack,
    setDiscipline,
    getDiscipline: () => discipline,
    setPreset,
    selectClusterInset,
    getActiveClusterInset: () => CLUSTER_PLATES[activeClusterCode] || null,
    getClusterCodes: () => [...CLUSTER_CODES_ORDERED],
    clearMagnitudePreview: () => { activeMagTier = null; renderMagnitudeLegend(); },
  };
}
