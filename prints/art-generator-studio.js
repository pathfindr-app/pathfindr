/**
 * Pathfindr — Live Celestial Studio, Scale-Verified Mockups & Direct Checkout
 * ===========================================================================
 * Shared by the Homepage Lobby (`/`) and Celestial Storefront (`/prints/`).
 *
 * Architecture guarantees:
 *   - 100% SSOT pricing, SKUs, sizes, frames, colorways, themes, veils, patterns
 *     from `/prints/catalog-ssot.mjs` (zero hardcoded prices or SKUs).
 *   - Real physical-scale canvas mockups from `/prints/celestial-mockup-compositor.js`.
 *   - Free Saved Skies (up to 10 entries) via `/prints/saved-skies.js`.
 *   - Law 1–4 compliant ephemeris & natal chart calculations via
 *     `/heavens/src/ephemeris/ephemeris.js`, `astrology.js`, and `compass-engine.js`.
 */

import { MAUI_BENCHMARK } from "/heavens/src/contracts.js";
import { computeSkyState } from "/heavens/src/ephemeris/ephemeris.js";
import { computeBirthChart, ZODIAC_SIGNS } from "/heavens/src/ephemeris/astrology.js";
import { loadCatalogs } from "/heavens/src/ephemeris/catalog-loader.js";
import { toFiniteNumberOrNull } from "/heavens/src/ephemeris/compass-engine.js";
import { formatPosterNatalCopy } from "/heavens/src/data/esoteric-lexicon.js";
import { createLayoutRenderer } from "/heavens/src/layout/layout-renderer.js";
import { createHeavensEngine } from "/heavens/src/render/engine.js";
import * as worldLocationPicker from "/heavens/src/ui/world-location-picker.js";
const {
  attachWorldLocationPicker,
  resolveTimezoneForDate,
  parseDirectCoordinates,
} = worldLocationPicker;

function inferIanaTzForCoords(latDeg, lonDeg) {
  if (typeof worldLocationPicker.inferNearestIanaTz === "function") {
    return worldLocationPicker.inferNearestIanaTz(latDeg, lonDeg);
  }
  if (typeof parseDirectCoordinates === "function") {
    const direct = parseDirectCoordinates(`${latDeg}, ${lonDeg}`);
    if (direct?.ianaTz) return direct.ianaTz;
  }
  return null;
}

import {
  buildCheckoutArtworkBundle,
  buildUnifiedMerchModel,
  MAX_CHECKOUT_PAYLOAD_BYTES,
  trimCapturedPlateSafe,
  renderUnifiedPlateArtwork,
  renderTarotBackArtwork,
  renderTeeBackArtworkCanvas,
} from "/prints/merch-engine.js";

import {
  FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
  SUB_49_US_SHIPPING_CENTS,
  MAX_FOCUSED_CONSTELLATIONS,
  SUPPORTED_COUNTRIES,
  HEAVENS_TAROT,
  HEAVENS_TAROT_EDITIONS,
  HEAVENS_POSTER,
  HEAVENS_POSTER_SIZES,
  HEAVENS_TEE,
  HEAVENS_TEE_BLANKS,
  TEE_COLOR_SWATCHES,
  PLATE_THEMES,
  DEFAULT_PLATE_THEME,
  DEFAULT_SKY_VEIL,
  DEFAULT_ARTWORK_PATTERN,
  getPosterFrameColors,
  resolvePosterRetailCents,
  resolveTarotEdition,
  resolveTeeBlank,
  normalizePlateTheme,
  normalizeSkyVeil,
  normalizeArtworkPattern,
  normalizeFocusedConstellations,
} from "/prints/catalog-ssot.mjs";

import {
  renderBedsideTarotMockup,
  renderWallPrintMockup,
  renderHeavyweightTeeMockup,
  renderMagicSquareCanvas,
} from "/prints/celestial-mockup-compositor.js";

import { mountSavedSkiesPanel } from "/prints/saved-skies.js";

const DEFAULT_LOCATION = Object.freeze({
  label: "Maui, Hawaiʻi",
  locationName: "MAUI, HAWAIʻI",
  titleLocation: "MAUI",
  latDeg: MAUI_BENCHMARK.latDeg,
  lonDeg: MAUI_BENCHMARK.lonDeg,
  ianaTz: "Pacific/Honolulu",
  tzOffsetStr: "-10:00",
  tzLabel: "HST",
});

const COUNTRY_NAMES = Object.freeze({
  US: "United States",
  CA: "Canada",
  GB: "United Kingdom",
  AU: "Australia",
  DE: "Germany",
  FR: "France",
});

const ALL_POSTER_FINISHES = Object.freeze([
  Object.freeze({ id: "fine-art",         label: "Fine Art Matte 200gsm",        deliveryFormat: "print",  paperType: "fine-art" }),
  Object.freeze({ id: "cotton",           label: "Hahnemühle Cotton 308gsm",     deliveryFormat: "print",  paperType: "cotton" }),
  Object.freeze({ id: "gold-foil",        label: "22k Metallic Gold Foil 350gsm", deliveryFormat: "print",  paperType: "gold-foil", requiresGoldFoil: true }),
  Object.freeze({ id: "framed",           label: "Solid Wood Framed",            deliveryFormat: "framed", paperType: "fine-art" }),
  Object.freeze({ id: "framed-gold-foil", label: 'Framed 22k Gold Foil 16×20"',  deliveryFormat: "framed", paperType: "gold-foil", requiresGoldFoil: true }),
]);
const POSTER_FINISHES = Object.freeze(
  ALL_POSTER_FINISHES.filter((f) => !f.requiresGoldFoil || HEAVENS_POSTER.goldFoilEnabled)
);

const FRAME_LABELS = Object.freeze({
  black: "Black",
  natural: "Natural",
  brown: "Brown",
  white: "White",
  gold: "Gold",
});

const POSTER_INTL_SHIPPING_CENTS = 1400;

let sharedCatalogsPromise = null;

function getSharedCatalogs(dataBasePath = "/heavens/data") {
  if (!sharedCatalogsPromise) {
    sharedCatalogsPromise = loadCatalogs(dataBasePath).catch((err) => {
      sharedCatalogsPromise = null;
      throw err;
    });
  }
  return sharedCatalogsPromise;
}

function pad2(n) {
  return String(Math.abs(Math.trunc(n))).padStart(2, "0");
}

function getLocalTodayDateStr() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function formatUsd(cents) {
  const n = Number(cents || 0) / 100;
  return n % 1 === 0 ? `$${n.toFixed(0)}` : `$${n.toFixed(2)}`;
}

function formatPrettyDate(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!m) return dateStr || "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mi = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
  return `${months[mi]} ${parseInt(m[3], 10)}, ${m[1]}`;
}

function toRoman(num) {
  const n = Math.trunc(Number(num));
  if (!Number.isFinite(n) || n <= 0 || n >= 4000) return String(num || "");
  const map = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let rem = n;
  let out = "";
  for (const [val, sym] of map) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

function formatRomanEpoch(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!m) return "EPHEMERIS NATALIS";
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const mo = months[Math.max(0, Math.min(11, parseInt(m[2], 10) - 1))];
  return `${mo} ${toRoman(parseInt(m[3], 10))} · ${toRoman(parseInt(m[1], 10))}`;
}

function generateUuidV4() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function collectAttribution() {
  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const adsConsent = Boolean(typeof window !== "undefined" && window.PathfindrConsent?.canUse?.("advertising"));
  return {
    adsConsent,
    utm_source: params.get("utm_source") || "",
    utm_medium: params.get("utm_medium") || "",
    utm_campaign: params.get("utm_campaign") || "",
    utm_content: params.get("utm_content") || "",
    referrer: typeof document !== "undefined" ? (document.referrer || "").slice(0, 200) : "",
    path: typeof location !== "undefined" ? location.pathname : "/prints/",
  };
}

function encodeCanvasUnderLimit(canvas, mime = "image/jpeg", initialQuality = 0.94, maxDataUrlBytes = 4_150_000) {
  if (mime === "image/png") {
    return canvas.toDataURL("image/png");
  }
  let q = initialQuality;
  let out = canvas.toDataURL("image/jpeg", q);
  while (out.length > maxDataUrlBytes && q > 0.72) {
    q = Number((q - 0.05).toFixed(2));
    out = canvas.toDataURL("image/jpeg", q);
  }
  return out;
}

function loadImg(src) {
  return new Promise((resolve) => {
    if (!src || typeof Image === "undefined") return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCover(ctx, img, dx, dy, dw, dh) {
  const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dstRatio = dw / Math.max(1, dh);
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawFourPointStar(ctx, cx, cy, rOuter, rInner, fillStyle) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function formatCoordCaption(latDeg, lonDeg) {
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lat === null || lon === null) return "";
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"} · ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
}

function parseUrlHydration() {
  if (typeof window === "undefined") return {};
  const p = new URLSearchParams(window.location.search);
  const out = {};

  const rawDate = p.get("date");
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    out.dateStr = rawDate;
  }

  const rawTime = p.get("time");
  if (rawTime && /^\d{2}:\d{2}/.test(rawTime)) {
    out.timeStr = rawTime.slice(0, 5);
  }

  if (p.has("exact")) {
    out.useExactTime = p.get("exact") === "1" || p.get("exact") === "true";
  } else if (out.timeStr) {
    out.useExactTime = true;
  }

  const latDeg = toFiniteNumberOrNull(p.get("lat"));
  const lonDeg = toFiniteNumberOrNull(p.get("lon"));
  if (latDeg !== null && lonDeg !== null && Math.abs(latDeg) <= 90 && Math.abs(lonDeg) <= 180) {
    const rawLabel = String(p.get("label") || p.get("city") || "").trim().slice(0, 72);
    const label = rawLabel || `${latDeg.toFixed(2)}°, ${lonDeg.toFixed(2)}°`;
    const shortTitle = label.split(",")[0].trim().toUpperCase().slice(0, 32) || "CUSTOM SKY";
    const rawIanaTz = String(p.get("ianaTz") || "").trim();
    const ianaTz = rawIanaTz || inferIanaTzForCoords(latDeg, lonDeg);
    out.location = {
      label,
      locationName: label.toUpperCase(),
      titleLocation: shortTitle,
      latDeg,
      lonDeg,
      ianaTz,
      tzOffsetStr: "+00:00",
      tzLabel: "UTC",
    };
  }

  if (p.has("preset")) {
    out.presetId = normalizePlateTheme(p.get("preset"), DEFAULT_PLATE_THEME);
  }
  if (p.has("veil")) {
    out.skyVeil = normalizeSkyVeil(p.get("veil"), DEFAULT_SKY_VEIL);
  }
  if (p.has("pattern")) {
    out.patternId = normalizeArtworkPattern(p.get("pattern"), DEFAULT_ARTWORK_PATTERN);
  }
  if (p.has("title")) {
    out.customTitle = String(p.get("title") || "").trim().slice(0, 38);
  }
  if (p.has("focus")) {
    const rawFocus = String(p.get("focus") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    out.focusTokens = normalizeFocusedConstellations(rawFocus);
  }

  return out;
}

function buildNatalMagicSquareSummary(birthChart, state) {
  if (!birthChart) return null;
  const asText = (g) => (g ? String(g).replace(/\uFE0F/g, "").replace(/([\u2600-\u27BF])/g, "$1\uFE0E") : "");
  const exactTime = Boolean(state.useExactTime) && !birthChart.timeUnknown;
  const cells = [];
  const placements = Array.isArray(birthChart.placements) ? birthChart.placements : [];
  const byName = new Map(placements.map((p) => [p.name, p]));

  const fmtWholeDeg = (obj, isRx = false) => {
    const degVal = toFiniteNumberOrNull(obj?.degInSign);
    return degVal !== null ? `${Math.floor(Math.max(0, degVal))}°${isRx ? "℞" : ""}` : "";
  };

  // Slots 0–2 MUST be Sun, Moon, and Ascendant (or South Node on Noon Chart) to match
  // renderEsotericMagicSquareCanvas luminary/angle dashed frame (slots 0..2)!
  const sunP = byName.get("Sun");
  if (birthChart.sunSign || sunP) {
    cells.push({
      body: "Sun",
      glyph: asText("☉"),
      signGlyph: asText(birthChart.sunSign?.glyph || sunP?.glyph || ""),
      degLabel: fmtWholeDeg(birthChart.sunSign || sunP),
    });
  }
  const moonP = byName.get("Moon");
  if (birthChart.moonSign || moonP) {
    cells.push({
      body: "Moon",
      glyph: asText("☽"),
      signGlyph: asText(birthChart.moonSign?.glyph || moonP?.glyph || ""),
      degLabel: fmtWholeDeg(birthChart.moonSign || moonP),
    });
  }
  // Slot 2: Ascendant ONLY when exact birth time is known (Law 3); otherwise True South Node
  if (exactTime && birthChart.risingSign) {
    cells.push({
      body: "Ascendant",
      glyph: "ASC",
      signGlyph: asText(birthChart.risingSign.glyph || ""),
      degLabel: fmtWholeDeg(birthChart.risingSign),
    });
  } else if (birthChart.southNodeSign) {
    cells.push({
      body: "South Node",
      glyph: asText("☋"),
      signGlyph: asText(birthChart.southNodeSign.glyph || ""),
      degLabel: fmtWholeDeg(birthChart.southNodeSign),
    });
  }
  // Slot 3: True North Node
  if (birthChart.northNodeSign) {
    cells.push({
      body: "North Node",
      glyph: asText("☊"),
      signGlyph: asText(birthChart.northNodeSign.glyph || ""),
      degLabel: fmtWholeDeg(birthChart.northNodeSign),
    });
  }
  // Slots 4–11: Mercury through Pluto
  for (const bodyName of ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
    const p = byName.get(bodyName);
    if (!p) continue;
    cells.push({
      body: bodyName,
      glyph: asText(p.symbol || "✦"),
      signGlyph: asText(p.glyph || ""),
      degLabel: fmtWholeDeg(p, p.isRetrograde),
      isRetrograde: Boolean(p.isRetrograde),
    });
  }

  // Element Tally SSOT from astrology.js (10 planets + Rising + MC = 12 exact / 10 Noon)
  const elementTally = { Fire: 0, Air: 0, Earth: 0, Water: 0 };
  if (birthChart.elementTally && typeof birthChart.elementTally === "object") {
    for (const el of ["Fire", "Air", "Earth", "Water"]) {
      const v = toFiniteNumberOrNull(birthChart.elementTally[el]);
      elementTally[el] = v !== null ? Math.round(v) : 0;
    }
  }

  return {
    romanEpoch: formatRomanEpoch(state.dateStr),
    useExactTime: exactTime,
    timeUnknown: !exactTime,
    sunGlyph: asText(birthChart.sunSign?.glyph || "☉"),
    sunSign: birthChart.sunSign?.name || "SOL",
    moonSign: birthChart.moonSign?.name || "",
    risingSign: exactTime && birthChart.risingSign ? birthChart.risingSign.name : "",
    footerLabel: `${state.location.titleLocation || "EARTH"} · PATHFINDR`,
    cells: cells.slice(0, 12),
    elementTally,
  };
}

function populateCountrySelect(selectEl, selectedCountry) {
  if (!selectEl) return;
  selectEl.textContent = "";
  for (const code of SUPPORTED_COUNTRIES) {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent = `${COUNTRY_NAMES[code] || code} (${code})`;
    if (code === selectedCountry) opt.selected = true;
    selectEl.appendChild(opt);
  }
}

function hydrateSsotDisplayLabels() {
  const tarotPrices = Object.values(HEAVENS_TAROT_EDITIONS).map((e) => e.retailCents);
  const tarotMin = Math.min(...tarotPrices);
  const tarotMax = Math.max(...tarotPrices);

  const posterAllPrices = [];
  for (const sz of Object.values(HEAVENS_POSTER_SIZES)) {
    for (const v of [sz.fineArt, sz.cotton, sz.goldFoil, sz.framed, sz.framedGoldFoil]) {
      if (Number.isFinite(v)) posterAllPrices.push(v);
    }
  }
  const posterMin = Math.min(...posterAllPrices);
  const posterMax = Math.max(...posterAllPrices);

  const teePrices = Object.values(HEAVENS_TEE_BLANKS).map((b) => b.retailCents);
  const teeMin = Math.min(...teePrices);
  const teeMax = Math.max(...teePrices);

  for (const el of document.querySelectorAll('[data-ssot-price="tarot-from"]')) {
    el.textContent = `From ${formatUsd(tarotMin)}`;
  }
  for (const el of document.querySelectorAll('[data-ssot-price="poster-from"]')) {
    el.textContent = `From ${formatUsd(posterMin)}`;
  }
  for (const el of document.querySelectorAll('[data-ssot-price="tee-from"]')) {
    el.textContent = formatUsd(teeMin);
  }
  for (const el of document.querySelectorAll('[data-ssot-jump="tarot"]')) {
    el.textContent = `5×7 Gold-Foil Tarot (${formatUsd(tarotMin)}–${formatUsd(tarotMax)})`;
  }
  for (const el of document.querySelectorAll('[data-ssot-jump="poster"]')) {
    el.textContent = `Wall Prints (${formatUsd(posterMin)}–${formatUsd(posterMax)})`;
  }
  for (const el of document.querySelectorAll('[data-ssot-jump="tee"]')) {
    el.textContent = `Magic Square Tee (${formatUsd(teeMin)}–${formatUsd(teeMax)})`;
  }
}

/**
 * Mount the interactive Celestial Studio + Live Scale Mockups + Direct Checkout.
 */
export async function mountCelestialArtStudio({
  canvasEl,
  statusEl = null,
  nameInputEl = null,
  dateInputEl = null,
  timeInputEl = null,
  timeWrapEl = null,
  useExactTimeEl = null,
  locationInputEl = null,
  locationResultsEl = null,
  titleInputEl = null,
  themeStripEls = [],
  veilButtons = [],
  patternButtons = [],
  quickPresetButtons = [],
  focusPickButtons = [],
  focusedChipsEl = null,
  savedTriggerEl = null,
  navSavedTriggerEl = null,
  savedCounterEl = null,
  savedPanelEl = null,
  initialPreset = DEFAULT_PLATE_THEME,
  initialVeil = DEFAULT_SKY_VEIL,
  initialDate = null,
  initialTime = "21:00",
  onSnapshot = null,
  onThemeChange = null,
  dataBasePath = "/heavens/data",
  fontsBasePath = "/heavens/assets/fonts",
} = {}) {
  if (!canvasEl) return null;

  hydrateSsotDisplayLabels();

  const urlInit = parseUrlHydration();

  const state = {
    dateStr: urlInit.dateStr || initialDate || getLocalTodayDateStr(),
    timeStr: urlInit.timeStr || initialTime || "21:00",
    useExactTime: typeof urlInit.useExactTime === "boolean" ? urlInit.useExactTime : false,
    location: urlInit.location ? { ...urlInit.location } : { ...DEFAULT_LOCATION },
    presetId: normalizePlateTheme(urlInit.presetId || initialPreset, DEFAULT_PLATE_THEME),
    skyVeil: normalizeSkyVeil(urlInit.skyVeil || initialVeil, DEFAULT_SKY_VEIL),
    patternId: "classic-plate",
    customName: "",
    customTitle: urlInit.customTitle || "",
    focusedConstellations: [], // array of IAU codes e.g. ["Ori", "Cas"]
    sunSign: "Sagittarius",
    moonSign: "",
    risingSign: "",
    birthChart: null,
    natalSummary: null,
    merchModel: null,
    trimmedPlateUrl: null,
    tarotFrontUrl: null,
    tarotBackUrl: null,
    posterArtUrl: null,
    snapshotUrl: null,
    skyState: null,
    ready: false,
  };

  // Per-spread checkout configuration state (100% SSOT defaults)
  const tarotState = {
    editionId: HEAVENS_TAROT.defaultEdition,
    viewMode: "front", // "front" | "back" | "duo" | "video"
    country: "US",
    busy: false,
  };

  const posterState = {
    finishId: "fine-art",
    size: HEAVENS_POSTER.defaultSize,
    frameColor: HEAVENS_POSTER.defaultFrameColor,
    country: "US",
    busy: false,
  };

  const teeState = {
    blankId: HEAVENS_TEE.defaultBlankId,
    shirtColor: HEAVENS_TEE.defaultColor,
    shirtSize: HEAVENS_TEE.defaultSize,
    viewSide: "back",
    country: "US",
    busy: false,
  };

  const setStatus = (msg) => {
    if (statusEl) statusEl.textContent = msg;
  };

  setStatus("Loading star catalog & ephemeris…");

  const catalogs = await getSharedCatalogs(dataBasePath);

  // Build constellation lookup tables from verified `catalogs.meta`
  const constellations = Array.isArray(catalogs?.meta?.constellations)
    ? catalogs.meta.constellations
    : [];
  const conByEntity = new Map();
  const conByToken = new Map();
  for (const c of constellations) {
    if (!Number.isInteger(c.entityIndex)) continue;
    conByEntity.set(c.entityIndex, c);
    if (c.iauCode) conByToken.set(String(c.iauCode).toLowerCase(), c);
    if (c.abbr) conByToken.set(String(c.abbr).toLowerCase(), c);
    if (c.name) conByToken.set(String(c.name).toLowerCase(), c);
  }

  function resolveConstellation(token) {
    if (!token) return null;
    if (token === "__SUN_SIGN__") {
      // Law 3: Prefer the verified astronomical IAU host constellation of the Sun
      // (which can differ from the tropical Zodiac sign due to ~24° axial precession)
      const sunHostEntity = state.birthChart?.sunSign?.iauHostEntityIndex;
      if (Number.isInteger(sunHostEntity) && conByEntity.has(sunHostEntity)) {
        return conByEntity.get(sunHostEntity);
      }
      const sunHostCode = state.birthChart?.sunSign?.iauHostCode;
      if (sunHostCode) {
        const hostCon = conByToken.get(String(sunHostCode).toLowerCase());
        if (hostCon) return hostCon;
      }
      const signMeta = ZODIAC_SIGNS.find((z) => z.name === state.sunSign);
      if (signMeta?.iauCode) {
        return conByToken.get(signMeta.iauCode.toLowerCase()) || null;
      }
      return null;
    }
    return conByToken.get(String(token).trim().toLowerCase()) || null;
  }

  const engine = createHeavensEngine({
    canvas: canvasEl,
    catalogs,
    layoutBuilder: createLayoutRenderer,
    initialPreset: state.presetId,
  });
  engine.setLayoutMode("plate");
  engine.setFullScreenFraming?.(false);
  engine.setMobileBroadsheet?.(true);
  engine.setFocusedOrbitEnabled(false);

  await engine.initFonts(fontsBasePath);
  engine.renderOnce?.();

  let snapshotTimer = null;
  let mockupRenderSeq = 0;

  // Dynamically scan captured WebGL pixels inward from all 4 edges against the sampled
  // corner backdrop color + pure-black WebGL clear color so BOTH dark (`ASA_SMITH_1850`)
  // and light (`ARCHIVAL_SUN`) plates crop cleanly with ZERO protruding black strip.
  function trimCapturedPlate(rawDataUrl) {
    if (!rawDataUrl || typeof document === "undefined") return Promise.resolve(rawDataUrl);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth;
          const h = img.naturalHeight;
          const work = document.createElement("canvas");
          work.width = w;
          work.height = h;
          const wctx = work.getContext("2d", { willReadFrequently: true });
          wctx.drawImage(img, 0, 0, w, h);
          const data = wctx.getImageData(0, 0, w, h).data;

          // Sample outer 4 corners (guaranteed gallery backdrop outside paper plate)
          const corners = [
            [2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3],
          ];
          const rs = [], gs = [], bs = [];
          for (const [cx, cy] of corners) {
            const off = (cy * w + cx) * 4;
            rs.push(data[off]);
            gs.push(data[off + 1]);
            bs.push(data[off + 2]);
          }
          rs.sort((a, b) => a - b);
          gs.sort((a, b) => a - b);
          bs.sort((a, b) => a - b);
          const bgR = (rs[1] + rs[2]) * 0.5;
          const bgG = (gs[1] + gs[2]) * 0.5;
          const bgB = (bs[1] + bs[2]) * 0.5;

          const isPlatePx = (x, y) => {
            const off = (y * w + x) * 4;
            const r = data[off];
            const g = data[off + 1];
            const b = data[off + 2];
            // Reject pure-black WebGL clear border
            if (r + g + b <= 5) return false;
            const diff = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
            return diff > 6;
          };

          const SAMPLES = 48;
          const rowIsPlate = (y) => {
            let hits = 0;
            const x0 = Math.floor(w * 0.22);
            const x1 = Math.floor(w * 0.78);
            const step = Math.max(1, (x1 - x0) / SAMPLES);
            for (let i = 0; i < SAMPLES; i++) {
              if (isPlatePx(Math.min(w - 1, Math.round(x0 + i * step)), y)) hits++;
            }
            return hits >= SAMPLES * 0.5;
          };

          const colIsPlate = (x) => {
            let hits = 0;
            const y0 = Math.floor(h * 0.22);
            const y1 = Math.floor(h * 0.78);
            const step = Math.max(1, (y1 - y0) / SAMPLES);
            for (let i = 0; i < SAMPLES; i++) {
              if (isPlatePx(x, Math.min(h - 1, Math.round(y0 + i * step)))) hits++;
            }
            return hits >= SAMPLES * 0.5;
          };

          let top = 0;
          while (top < Math.floor(h * 0.32) && !rowIsPlate(top)) top++;
          let bottom = h - 1;
          while (bottom > Math.floor(h * 0.68) && !rowIsPlate(bottom)) bottom--;
          let left = 0;
          while (left < Math.floor(w * 0.32) && !colIsPlate(left)) left++;
          let right = w - 1;
          while (right > Math.floor(w * 0.68) && !colIsPlate(right)) right--;

          // Inset by 2px so zero 1px anti-aliased border seam remains
          left = Math.min(w - 2, left + 2);
          top = Math.min(h - 2, top + 2);
          right = Math.max(left + 2, right - 2);
          bottom = Math.max(top + 2, bottom - 2);

          let sx = left;
          let sy = top;
          let cw = right - left + 1;
          let ch = bottom - top + 1;

          // Safety fallback if ultra-dark theme had nearly identical backdrop & paper
          if (cw < w * 0.62 || ch < h * 0.62 || cw > w * 0.995 && ch > h * 0.995) {
            const isPortraitSmall = w < h && w <= 1039;
            const margin = isPortraitSmall ? 1.075 : 1.115;
            const worldOffsetY = isPortraitSmall ? -0.042 : -0.010;
            const sheetH = 0.508;
            cw = Math.round(w / margin) - 4;
            ch = Math.round(h / margin) - 4;
            sx = Math.round((w - cw) / 2);
            const pxShiftY = Math.round((worldOffsetY / (sheetH * margin)) * h);
            sy = Math.max(2, Math.min(h - ch - 2, Math.round((h - ch) / 2) + pxShiftY));
          }

          const out = document.createElement("canvas");
          out.width = cw;
          out.height = ch;
          const octx = out.getContext("2d");
          octx.drawImage(work, sx, sy, cw, ch, 0, 0, cw, ch);
          resolve(out.toDataURL("image/png") || rawDataUrl);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });
  }

  /**
   * Real Plate Pattern Compositor:
   *   - `classic-plate`: clean museum hemisphere sky plate
   *   - `tarot-arcana`:  engraved double gold hairline tarot border, 4-point celestial
   *                      corner stars, top Roman epoch cartouche, bottom tarot inscription
   *   - `magic-square`:  Birth Sky Disc (upper 60%) + live 4×4 Arcane Magic Square &
   *                      Ephemeris Natalis ledger (lower 36%)
   */
  async function composePatternPlate(
    trimmedDataUrl,
    {
      patternId = state.patternId,
      width = 800,
      height = 1000,
      cardRole = null, // null | "sun" | "moon" | "rising"
      mime = "image/png",
      quality = 0.94,
      maxBytes = 4_150_000,
    } = {}
  ) {
    if (!trimmedDataUrl || typeof document === "undefined") return trimmedDataUrl;
    const plateImg = await loadImg(trimmedDataUrl);
    if (!plateImg) return trimmedDataUrl;

    const normPattern = normalizeArtworkPattern(patternId, DEFAULT_ARTWORK_PATTERN);
    const theme = PLATE_THEMES[state.presetId] || PLATE_THEMES[DEFAULT_PLATE_THEME];
    const isLight = Boolean(theme.isLight);
    const paperFill = theme.paperHex || "#2d2c28";
    const inkPrimary = theme.inkHex || "#f4ebd4";
    const inkAccent = theme.accentHex || "#dfcca2";
    const borderSoft = isLight ? "rgba(42, 30, 13, 0.42)" : "rgba(244, 212, 126, 0.45)";
    const borderHi = isLight ? "rgba(110, 68, 12, 0.88)" : "rgba(244, 212, 126, 0.88)";

    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d");

    if (normPattern === "classic-plate" && !cardRole) {
      ctx.fillStyle = paperFill;
      ctx.fillRect(0, 0, width, height);
      drawCover(ctx, plateImg, 0, 0, width, height);
      return encodeCanvasUnderLimit(c, mime, quality, maxBytes);
    }

    // Engraved paper ground
    ctx.fillStyle = paperFill;
    ctx.fillRect(0, 0, width, height);

    const s = width / 1000;

    if (normPattern === "tarot-arcana") {
      const mOuter = Math.round(32 * s);
      const mInner = Math.round(46 * s);

      // Double gold/ink hairline border
      ctx.strokeStyle = borderHi;
      ctx.lineWidth = Math.max(1.5, 2.2 * s);
      ctx.strokeRect(mOuter, mOuter, width - mOuter * 2, height - mOuter * 2);

      ctx.strokeStyle = borderSoft;
      ctx.lineWidth = Math.max(1, 1.2 * s);
      ctx.strokeRect(mInner, mInner, width - mInner * 2, height - mInner * 2);

      // 4-point corner celestial star ornaments
      const starInset = mInner + Math.round(24 * s);
      const starR = Math.max(5, 11 * s);
      const starIn = starR * 0.34;
      drawFourPointStar(ctx, starInset, starInset, starR, starIn, borderHi);
      drawFourPointStar(ctx, width - starInset, starInset, starR, starIn, borderHi);
      drawFourPointStar(ctx, starInset, height - starInset, starR, starIn, borderHi);
      drawFourPointStar(ctx, width - starInset, height - starInset, starR, starIn, borderHi);

      // Top Roman Numeral & Epoch Cartouche
      const romanTag = cardRole === "sun"
        ? "I · SOLIS · SUN PLATE"
        : cardRole === "moon"
          ? "II · LUNAE · MOON PLATE"
          : cardRole === "rising"
            ? "III · ASCENDENS · NATAL PLATE"
            : `ARCANA · ${formatRomanEpoch(state.dateStr)}`;

      const topY = mInner + Math.round(46 * s);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = inkPrimary;
      ctx.font = `500 ${Math.round(28 * s)}px "EB Garamond", Georgia, serif`;
      ctx.fillText(romanTag, width / 2, topY);

      // Subtle hairline rule under top cartouche
      ctx.strokeStyle = borderSoft;
      ctx.lineWidth = Math.max(1, 1.1 * s);
      ctx.beginPath();
      ctx.moveTo(mInner + 64 * s, topY + 26 * s);
      ctx.lineTo(width - mInner - 64 * s, topY + 26 * s);
      ctx.stroke();

      // Framed central sky plate window
      const artX = mInner + Math.round(34 * s);
      const artY = topY + Math.round(44 * s);
      const artW = width - artX * 2;
      const footerH = Math.round(168 * s);
      const artH = Math.max(100, height - artY - mInner - footerH);

      ctx.save();
      ctx.beginPath();
      ctx.rect(artX, artY, artW, artH);
      ctx.clip();
      drawCover(ctx, plateImg, artX, artY, artW, artH);
      ctx.restore();

      ctx.strokeStyle = borderHi;
      ctx.lineWidth = Math.max(1.2, 1.8 * s);
      ctx.strokeRect(artX, artY, artW, artH);

      // Bottom Tarot Inscription in EB Garamond
      const footTop = artY + artH + Math.round(34 * s);
      let mainTitle;
      if (cardRole === "moon") {
        mainTitle = `☽ ${String(state.moonSign || "LUNA").toUpperCase()} MOON`;
      } else if (cardRole === "rising") {
        mainTitle = state.useExactTime && state.risingSign
          ? `ASC ${String(state.risingSign).toUpperCase()} RISING`
          : `☉ ${String(state.sunSign || "SOL").toUpperCase()} NATAL FOLIO`;
      } else {
        const rawSunGlyph = state.birthChart?.sunSign?.glyph || "☉";
        const sunGlyph = String(rawSunGlyph).replace(/\uFE0F/g, "").replace(/([\u2600-\u27BF])/g, "$1\uFE0E");
        mainTitle = state.customTitle
          ? state.customTitle.toUpperCase()
          : `${sunGlyph} ${String(state.sunSign || "SOL").toUpperCase()} · ${formatPrettyDate(state.dateStr).toUpperCase()}`;
      }

      ctx.fillStyle = inkPrimary;
      ctx.font = `400 ${Math.round(36 * s)}px "EB Garamond", Georgia, serif`;
      ctx.fillText(mainTitle, width / 2, footTop + Math.round(14 * s));

      const coords = formatCoordCaption(state.location.latDeg, state.location.lonDeg);
      const subLine = `${String(state.location.label || "").toUpperCase()}${coords ? `  ·  ${coords}` : ""}`;
      ctx.fillStyle = inkAccent;
      ctx.font = `400 ${Math.round(21 * s)}px "EB Garamond", Georgia, serif`;
      ctx.fillText(subLine, width / 2, footTop + Math.round(62 * s));

      // Fine ornament divider between main title and location
      ctx.strokeStyle = borderSoft;
      ctx.lineWidth = Math.max(1, 1 * s);
      ctx.beginPath();
      ctx.moveTo(width * 0.30, footTop + Math.round(39 * s));
      ctx.lineTo(width * 0.47, footTop + Math.round(39 * s));
      ctx.moveTo(width * 0.53, footTop + Math.round(39 * s));
      ctx.lineTo(width * 0.70, footTop + Math.round(39 * s));
      ctx.stroke();
      drawFourPointStar(ctx, width / 2, footTop + Math.round(39 * s), 5.5 * s, 2 * s, borderHi);

      return encodeCanvasUnderLimit(c, mime, quality, maxBytes);
    }

    // `magic-square` Pattern: Birth Sky Disc (upper 60%) + Live 4×4 Arcane Magic Square & Ephemeris Ledger (lower 36%)
    const pad = Math.round(36 * s);
    ctx.strokeStyle = borderHi;
    ctx.lineWidth = Math.max(1.4, 2 * s);
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
    ctx.strokeStyle = borderSoft;
    ctx.lineWidth = Math.max(1, 1 * s);
    ctx.strokeRect(pad + 10 * s, pad + 10 * s, width - (pad + 10 * s) * 2, height - (pad + 10 * s) * 2);

    // Top Header
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const headTitle = cardRole === "rising"
      ? (state.useExactTime && state.risingSign
          ? `III · ${String(state.risingSign).toUpperCase()} RISING · MAGIC SQUARE`
          : "III · EPHEMERIS NATALIS · MAGIC SQUARE")
      : (state.customTitle
          ? state.customTitle.toUpperCase()
          : `${formatRomanEpoch(state.dateStr)} · EPHEMERIS NATALIS`);
    ctx.fillStyle = inkPrimary;
    ctx.font = `500 ${Math.round(28 * s)}px "EB Garamond", Georgia, serif`;
    ctx.fillText(headTitle, width / 2, pad + Math.round(48 * s));

    // Upper 56%: Circular Birth Sky Disc framed with concentric engraved rings
    const discAreaTop = pad + Math.round(80 * s);
    const discAreaH = Math.round(height * 0.52);
    const discR = Math.min(width * 0.39, discAreaH * 0.47);
    const discCx = width / 2;
    const discCy = discAreaTop + discAreaH * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.arc(discCx, discCy, discR, 0, Math.PI * 2);
    ctx.clip();
    // Zoom into the central star-hemisphere disc of the museum plate
    const srcMin = Math.min(plateImg.naturalWidth, plateImg.naturalHeight);
    const srcCrop = srcMin * 0.84;
    const srcX = (plateImg.naturalWidth - srcCrop) / 2;
    const srcY = (plateImg.naturalHeight - srcCrop) * 0.45;
    ctx.drawImage(plateImg, srcX, srcY, srcCrop, srcCrop, discCx - discR, discCy - discR, discR * 2, discR * 2);
    ctx.restore();

    ctx.strokeStyle = borderHi;
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.beginPath();
    ctx.arc(discCx, discCy, discR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = borderSoft;
    ctx.lineWidth = Math.max(1, 1.1 * s);
    ctx.beginPath();
    ctx.arc(discCx, discCy, discR + 10 * s, 0, Math.PI * 2);
    ctx.stroke();

    // Hairline separator before Magic Square & Ephemeris Strip
    const lowerTop = discAreaTop + discAreaH + Math.round(18 * s);
    ctx.strokeStyle = borderSoft;
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.beginPath();
    ctx.moveTo(pad + 34 * s, lowerTop);
    ctx.lineTo(width - pad - 34 * s, lowerTop);
    ctx.stroke();

    // Lower Left: Live 4×4 Arcane Magic Square
    const lowerH = Math.max(120, height - lowerTop - pad - Math.round(34 * s));
    const msqH = Math.round(lowerH * 0.94);
    const msqW = Math.round(msqH * (1600 / 1860));
    const msqX = pad + Math.round(44 * s);
    const msqY = lowerTop + Math.round((lowerH - msqH) * 0.55);

    if (state.natalSummary) {
      const msqCanvas = renderMagicSquareCanvas(state.natalSummary, {
        lightGarment: isLight,
        width: Math.max(440, msqW),
        height: Math.max(512, msqH),
      });
      ctx.drawImage(msqCanvas, msqX, msqY, msqW, msqH);
    }

    // Lower Right: Ephemeris Natalis Ledger
    const ledgerX = msqX + msqW + Math.round(42 * s);
    const ledgerW = Math.max(160, width - pad - Math.round(44 * s) - ledgerX);
    let ly = msqY + Math.round(28 * s);

    ctx.textAlign = "left";
    ctx.fillStyle = inkAccent;
    ctx.font = `500 ${Math.round(19 * s)}px "EB Garamond", Georgia, serif`;
    ctx.fillText("EPHEMERIS NATALIS", ledgerX, ly);
    ly += Math.round(34 * s);

    ctx.fillStyle = inkPrimary;
    ctx.font = `400 ${Math.round(26 * s)}px "EB Garamond", Georgia, serif`;
    ctx.fillText(String(state.location.label || "Maui, Hawaiʻi"), ledgerX, ly, ledgerW);
    ly += Math.round(30 * s);

    const coords = formatCoordCaption(state.location.latDeg, state.location.lonDeg);
    ctx.fillStyle = inkAccent;
    ctx.font = `400 ${Math.round(19 * s)}px "EB Garamond", Georgia, serif`;
    ctx.fillText(`${formatPrettyDate(state.dateStr)} · ${coords}`, ledgerX, ly, ledgerW);
    ly += Math.round(28 * s);

    // Hairline divider
    ctx.strokeStyle = borderSoft;
    ctx.beginPath();
    ctx.moveTo(ledgerX, ly);
    ctx.lineTo(ledgerX + ledgerW, ly);
    ctx.stroke();
    ly += Math.round(28 * s);

    const rows = [];
    if (state.birthChart?.sunSign) rows.push(`☉ Sun      ${state.birthChart.sunSign.glyph} ${state.birthChart.sunSign.name} ${state.birthChart.sunSign.degFormatted || ""}`);
    if (state.birthChart?.moonSign) rows.push(`☽ Moon     ${state.birthChart.moonSign.glyph} ${state.birthChart.moonSign.name} ${state.birthChart.moonSign.degFormatted || ""}`);
    if (state.useExactTime && state.birthChart?.risingSign) {
      rows.push(`ASC Rising  ${state.birthChart.risingSign.glyph} ${state.birthChart.risingSign.name} ${state.birthChart.risingSign.degFormatted || ""}`);
    } else {
      rows.push("Solar Noon Ephemeris (Exact time omitted)");
    }
    const extraBodies = (state.birthChart?.placements || []).filter((p) =>
      ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].includes(p.name)
    );
    for (const p of extraBodies.slice(0, 4)) {
      rows.push(`${p.symbol} ${p.name.padEnd(7, " ")} ${p.glyph || ""} ${p.sign || ""} ${p.degFormatted || ""}${p.isRetrograde ? " ℞" : ""}`);
    }

    ctx.fillStyle = inkPrimary;
    ctx.font = `400 ${Math.round(20 * s)}px "EB Garamond", Georgia, serif`;
    const rowStep = Math.round(Math.min(34 * s, (msqY + msqH - ly) / Math.max(1, rows.length)));
    for (const line of rows) {
      ctx.fillText(line.trim(), ledgerX, ly, ledgerW);
      ly += rowStep;
    }

    return encodeCanvasUnderLimit(c, mime, quality, maxBytes);
  }

  function updatePatternViewportOverlay() {
    const overlayImg = document.getElementById("pf-pattern-preview-img");
    if (!overlayImg) return;
    if (state.patternId === "classic-plate" || !state.snapshotUrl) {
      overlayImg.hidden = true;
      return;
    }
    overlayImg.src = state.snapshotUrl;
    overlayImg.hidden = false;
  }

  function applyBodyTheme(presetId) {
    if (typeof document === "undefined") return;
    const norm = normalizePlateTheme(presetId, DEFAULT_PLATE_THEME);
    document.body.dataset.preset = norm;
    document.body.classList.toggle("pf-theme-sun", norm === "ARCHIVAL_SUN");
    const themeSpec = PLATE_THEMES[norm];
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && themeSpec?.backdropHex) {
      metaTheme.setAttribute("content", themeSpec.backdropHex);
    }
  }

  function syncThemeButtons() {
    for (const strip of themeStripEls) {
      if (!strip) continue;
      for (const btn of strip.querySelectorAll("[data-art-preset]")) {
        const active = btn.dataset.artPreset === state.presetId;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      }
    }
  }

  function syncVeilButtons() {
    for (const btn of veilButtons) {
      const active = btn.dataset.artVeil === state.skyVeil;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
  }

  function syncPatternButtons() {
    for (const btn of patternButtons) {
      const active = btn.dataset.artPattern === state.patternId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
  }

  function syncTimeFieldVisibility() {
    if (useExactTimeEl) useExactTimeEl.checked = state.useExactTime;
    if (timeWrapEl) timeWrapEl.hidden = !state.useExactTime;
    if (timeInputEl) timeInputEl.disabled = !state.useExactTime;
  }

  function syncFocusStateFromEngine() {
    const codes = [];
    for (const idx of engine.focus.selected) {
      const c = conByEntity.get(idx);
      if (c?.iauCode) {
        codes.push(c.iauCode);
      }
      if (codes.length >= MAX_FOCUSED_CONSTELLATIONS) break;
    }
    state.focusedConstellations = codes;
    renderFocusedConstellationUi();
  }

  function applyFocusedTokens(tokens) {
    engine.focus.clear();
    const list = normalizeFocusedConstellations(tokens);
    const indices = [];
    for (const tok of list) {
      const c = resolveConstellation(tok);
      if (c && Number.isInteger(c.entityIndex) && !indices.includes(c.entityIndex)) {
        indices.push(c.entityIndex);
        if (indices.length >= MAX_FOCUSED_CONSTELLATIONS) break;
      }
    }
    if (indices.length > 0) {
      engine.focus.selectMany(indices);
    }
    engine.snapFocus(); engine.renderOnce?.();
    syncFocusStateFromEngine();
  }

  function renderFocusedConstellationUi() {
    // Update quick-pick active underlines
    const activeCodes = new Set(state.focusedConstellations.map((c) => c.toLowerCase()));
    const sunCon = resolveConstellation("__SUN_SIGN__");
    for (const btn of focusPickButtons) {
      const token = btn.dataset.focusPick;
      if (token === "__CLEAR__") {
        btn.classList.remove("is-active");
        continue;
      }
      if (token === "__SUN_SIGN__") {
        btn.textContent = state.sunSign ? `Sun Sign (${state.sunSign})` : "Sun Sign";
        const on = Boolean(sunCon && activeCodes.has(sunCon.iauCode.toLowerCase()));
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-pressed", String(on));
        continue;
      }
      const con = resolveConstellation(token);
      const on = Boolean(con && activeCodes.has(con.iauCode.toLowerCase()));
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }

    if (!focusedChipsEl) return;
    focusedChipsEl.textContent = "";
    if (state.focusedConstellations.length === 0) {
      focusedChipsEl.hidden = true;
      return;
    }
    focusedChipsEl.hidden = false;
    for (const code of state.focusedConstellations) {
      const con = resolveConstellation(code);
      if (!con) continue;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "pf-focus-chip";
      chip.setAttribute("aria-label", `Remove ${con.name} highlight`);
      chip.textContent = `${con.name} ×`;
      chip.addEventListener("click", () => {
        engine.focus.toggle(con.entityIndex, true);
        engine.snapFocus(); engine.renderOnce?.();
        syncFocusStateFromEngine();
        scheduleSnapshot(90);
      });
      focusedChipsEl.appendChild(chip);
    }
    if (state.focusedConstellations.length > 0) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "pf-focus-chip pf-focus-chip--clear";
      clearBtn.textContent = "Clear all";
      clearBtn.addEventListener("click", () => {
        engine.focus.clear();
        engine.snapFocus(); engine.renderOnce?.();
        syncFocusStateFromEngine();
        scheduleSnapshot(90);
      });
      focusedChipsEl.appendChild(clearBtn);
    }
  }

  // =========================================================================
  // LIVE SCALE-VERIFIED PRODUCT MOCKUP RENDERING
  // =========================================================================
  function getPosterFinishSpec(finishId) {
    return POSTER_FINISHES.find((f) => f.id === finishId) || POSTER_FINISHES[0];
  }

  function renderMagicSquareDetailPreview() {
    const detailCanvas = document.querySelector('[data-mockup-canvas="msq-detail"]');
    const model = state.merchModel || state.natalSummary;
    if (!detailCanvas || !model) return;
    const sw = TEE_COLOR_SWATCHES[teeState.shirtColor] || TEE_COLOR_SWATCHES.pepper;
    const lightGarment = sw.inkPolarity === "light";
    const srcCanvas = renderMagicSquareCanvas(model, {
      lightGarment,
      width: 360,
      height: 418,
    });
    detailCanvas.width = 360;
    detailCanvas.height = 418;
    const ctx = detailCanvas.getContext("2d");
    ctx.fillStyle = sw.bg;
    ctx.fillRect(0, 0, detailCanvas.width, detailCanvas.height);
    ctx.drawImage(srcCanvas, 0, 0, detailCanvas.width, detailCanvas.height);

    const summaryEl = document.querySelector("[data-msq-summary]");
    if (summaryEl) {
      const parts = [
        state.sunSign ? `☉ ${state.sunSign}` : "",
        state.moonSign ? `☽ ${state.moonSign}` : "",
        state.useExactTime && state.risingSign ? `ASC ${state.risingSign}` : "",
      ].filter(Boolean);
      summaryEl.textContent = `${parts.join(" · ")} — ${formatPrettyDate(state.dateStr)} · ${state.location.label}`;
    }

    const timeNoteEl = document.querySelector("[data-msq-time-note]");
    if (timeNoteEl) {
      timeNoteEl.textContent = state.useExactTime
        ? `Exact time (${state.timeStr}) active — includes Rising Sign (Ascendant) & houses.`
        : "Solar Noon ephemeris — add exact birth time above to unlock Rising Sign & houses.";
    }
  }

  function renderLiveAstroStrip() {
    const strip = document.querySelector("[data-live-astro-strip]");
    if (!strip || !state.merchModel) return;
    const m = state.merchModel;
    const who = m.customName ? `${m.customName}'s Sky` : `Celestial Sky over ${m.cityRaw}`;
    const bigThree = [
      m.sunSign ? `${m.sunGlyph} Sun in ${m.sunSign}` : "",
      m.moonSign ? `${m.moonGlyph} Moon in ${m.moonSign}` : "",
      m.risingSign ? `ASC ${m.risingSign} Rising` : "",
    ].filter(Boolean).join("  ·  ");

    const titleEl = strip.querySelector("[data-astro-who]");
    const triadEl = strip.querySelector("[data-astro-triad]");
    const metaEl = strip.querySelector("[data-astro-meta]");
    const ctaLink = strip.querySelector("[data-astro-open-app]");
    if (titleEl) titleEl.textContent = who;
    if (triadEl) triadEl.textContent = bigThree || "Calculated live from real star catalogs & planetary ephemeris";
    if (metaEl) metaEl.textContent = `${m.dateTimeLine}${m.coordsLine ? `  ·  ${m.coordsLine}` : ""}`;
    if (ctaLink) {
      const params = new URLSearchParams({
        date: state.dateStr,
        lat: String(state.location.latDeg),
        lon: String(state.location.lonDeg),
        city: state.location.label,
        preset: state.presetId,
      });
      if (state.location.ianaTz) params.set("ianaTz", state.location.ianaTz);
      if (state.useExactTime) params.set("time", state.timeStr);
      ctaLink.setAttribute("href", `/heavens/?${params.toString()}`);
    }
  }

  async function refreshAllMockups() {
    if (!state.trimmedPlateUrl || !state.merchModel) return;
    const seq = ++mockupRenderSeq;
    const tasks = [];

    // 1. Render exact native 5:7 Tarot Front & Ornate Magic Square Back (ZERO side clipping!)
    const [tarotFrontUrl, posterArtUrl] = await Promise.all([
      renderUnifiedPlateArtwork(state.trimmedPlateUrl, state.merchModel, {
        width: 750,
        height: 1050,
        variant: "tarot",
      }),
      renderUnifiedPlateArtwork(state.trimmedPlateUrl, state.merchModel, {
        width: 800,
        height: 1000,
        variant: "poster",
      }),
    ]);
    const tarotBackUrl = renderTarotBackArtwork(state.merchModel, {
      width: 750,
      height: 1050,
    });
    if (seq !== mockupRenderSeq) return;

    state.tarotFrontUrl = tarotFrontUrl;
    state.tarotBackUrl = tarotBackUrl;
    state.posterArtUrl = posterArtUrl;
    state.snapshotUrl = posterArtUrl;

    // 2. Tarot Canvases (Front, Back Magic Square, Duo, or 3-Card Folio on real Blender 4.2 scene)
    const tarotCanvases = document.querySelectorAll('[data-mockup-canvas="tarot"]');
    for (const c of tarotCanvases) {
      const explicitView = c.dataset.tarotCardSide || (tarotState.viewMode === "video" ? "front" : tarotState.viewMode);
      tasks.push(
        renderBedsideTarotMockup(c, tarotFrontUrl, {
          edition: tarotState.editionId,
          viewMode: explicitView,
          artBackUrl: tarotBackUrl,
        })
      );
    }

    // 3. Dedicated Tarot Back preview canvases (e.g. homepage live keepsake grid!)
    const tarotBackCanvases = document.querySelectorAll('[data-mockup-canvas="tarot-back"]');
    for (const c of tarotBackCanvases) {
      tasks.push(
        renderBedsideTarotMockup(c, tarotFrontUrl, {
          edition: "foil-400",
          viewMode: "back",
          artBackUrl: tarotBackUrl,
        })
      );
    }

    // 4. Wall Print Canvases (same canonical plate design + live Ephemeris, native scale)
    const wallCanvases = document.querySelectorAll('[data-mockup-canvas="wall"]');
    const pFin = getPosterFinishSpec(posterState.finishId);
    for (const c of wallCanvases) {
      tasks.push(
        renderWallPrintMockup(c, posterArtUrl, {
          size: posterState.size,
          deliveryFormat: pFin.deliveryFormat,
          paperType: pFin.paperType,
          frameColor: posterState.frameColor,
        })
      );
    }

    // 5. Heavyweight Tee Canvases (Redesigned V6+ BIG shoulder-blade globe + borderless Ephemeris!)
    const sw = TEE_COLOR_SWATCHES[teeState.shirtColor] || TEE_COLOR_SWATCHES.pepper;
    const lightGarment = sw.inkPolarity === "light";
    const teeBackCanvas = await renderTeeBackArtworkCanvas(state.trimmedPlateUrl, state.merchModel, {
      lightGarment,
      width: 900,
      height: 1104,
    });
    if (seq !== mockupRenderSeq) return;

    const teeCanvases = document.querySelectorAll('[data-mockup-canvas="tee"]');
    for (const c of teeCanvases) {
      tasks.push(
        renderHeavyweightTeeMockup(c, teeBackCanvas, {
          side: teeState.viewSide,
          blankId: teeState.blankId,
          shirtColor: teeState.shirtColor,
          merchModel: state.merchModel,
        })
      );
    }

    renderMagicSquareDetailPreview();
    renderLiveAstroStrip();

    await Promise.all(tasks);
    if (seq !== mockupRenderSeq) return;

    if (typeof onSnapshot === "function") {
      onSnapshot(state.snapshotUrl, { ...state });
    }
  }

  async function refreshPatternSnapshotAndMockups() {
    if (!state.trimmedPlateUrl) return;
    await refreshAllMockups();
  }

  function scheduleSnapshot(delayMs = 180) {
    clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(async () => {
      try {
        const raw = engine.capturePosterDataUrl({
          width: 1120,
          height: 1400,
          preserveFocus: true,
        });
        if (raw) {
          state.trimmedPlateUrl = await trimCapturedPlateSafe(raw);
          await refreshAllMockups();
        }
      } catch {
        // Ignore transient WebGL capture timing errors
      }
    }, delayMs);
  }

  // =========================================================================
  // SKY & BIRTH CHART CALCULATION (Laws 1–4 Compliant + Live Plate Ephemeris!)
  // =========================================================================
  function updateSky({ immediate = false } = {}) {
    const loc = state.location;
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(state.dateStr)
      ? state.dateStr
      : getLocalTodayDateStr();
    // Noon-Chart consistency: when exact birth time is unknown, both the sky plate AND
    // natal ephemeris use 12:00:00 (matching /heavens Noon Chart — zero 135°/5° Moon split!)
    const safeHm = state.useExactTime && /^\d{2}:\d{2}/.test(state.timeStr)
      ? state.timeStr.slice(0, 5)
      : "12:00";
    const plateFullTime = state.useExactTime ? `${safeHm}:00` : "12:00:00";
    const chartFullTime = state.useExactTime ? plateFullTime : "12:00:00";

    const tz = resolveTimezoneForDate(loc.ianaTz, safeDate, loc.lonDeg, plateFullTime);
    const skyState = computeSkyState(
      {
        latDeg: loc.latDeg,
        lonDeg: loc.lonDeg,
        dateStr: safeDate,
        timeStr: plateFullTime,
        tzOffsetStr: tz.tzOffsetStr,
      },
      catalogs
    );

    // Exact Law 1–3 birth chart for live plate center Ephemeris, Magic Square & checkout metadata
    const birthChart = computeBirthChart(
      {
        latDeg: loc.latDeg,
        lonDeg: loc.lonDeg,
        dateStr: safeDate,
        timeStr: chartFullTime,
        tzOffsetStr: tz.tzOffsetStr,
        timeUnknown: !state.useExactTime,
      },
      catalogs
    );

    // Attach live bottom-center engraved NATAL CHART / EPHEMERIS right onto the WebGL plate!
    const posterCopy = formatPosterNatalCopy(birthChart);
    const birthLine = state.useExactTime
      ? `${formatPrettyDate(safeDate).toUpperCase()} · ${safeHm} ${tz.tzLabel} · ${loc.titleLocation}`
      : `${formatPrettyDate(safeDate).toUpperCase()} · ${loc.titleLocation}`;

    skyState.locationName = loc.locationName;
    skyState.titleLocation = loc.titleLocation;
    skyState.dateStr = safeDate;
    skyState.timeStr = plateFullTime;
    skyState.tzLabel = tz.tzLabel;
    skyState.natalSummary = posterCopy
      ? {
          header: state.customName
            ? `${state.customName.toUpperCase()} · EPHEMERIS`
            : posterCopy.header,
          subheader: posterCopy.subheader,
          birthLine,
          bigThreeLine: posterCopy.triadLine,
          planetsLine: posterCopy.personalLine,
          outerLine: posterCopy.outerLine,
          housesLine: posterCopy.elementLine,
          elementLine: posterCopy.elementLine,
          glossaryLine: posterCopy.glossaryKeyCompact || posterCopy.glossaryKey,
        }
      : null;

    const cleanTitle = String(state.customTitle || "").trim();
    const cleanName = String(state.customName || "").trim();
    skyState.customLeftTitle = cleanTitle
      ? cleanTitle.toUpperCase().slice(0, 38)
      : (cleanName ? `${cleanName.toUpperCase()} · SKY OVER ${loc.titleLocation}`.slice(0, 38) : null);

    state.birthChart = birthChart;
    state.sunSign = birthChart?.sunSign?.name || "Sagittarius";
    state.moonSign = birthChart?.moonSign?.name || "";
    state.risingSign = state.useExactTime && birthChart?.risingSign ? birthChart.risingSign.name : "";
    state.natalSummary = buildNatalMagicSquareSummary(birthChart, state);
    state.merchModel = buildUnifiedMerchModel({
      birthChart,
      skyState,
      dateStr: safeDate,
      timeStr: safeHm,
      useExactTime: state.useExactTime,
      timeUnknown: !state.useExactTime,
      location: loc,
      customName: state.customName,
      customTitle: state.customTitle,
      presetId: state.presetId,
    });
    state.skyState = skyState;

    engine.setSkyState(skyState);
    engine.renderOnce?.();
    renderFocusedConstellationUi();
    renderMagicSquareDetailPreview();
    renderLiveAstroStrip();

    const timeDescriptor = state.useExactTime
      ? `${safeHm} ${tz.tzLabel}`
      : `Celestial Sky (${tz.tzLabel})`;
    setStatus(`${formatPrettyDate(safeDate)} · ${timeDescriptor} · ${loc.label}`);
    scheduleSnapshot(immediate ? 80 : 220);
  }

  function setPreset(presetId, { immediate = true } = {}) {
    state.presetId = normalizePlateTheme(presetId, DEFAULT_PLATE_THEME);
    engine.setPreset(state.presetId, { immediate: true });
    engine.renderOnce?.();
    applyBodyTheme(state.presetId);
    syncThemeButtons();
    if (state.merchModel) {
      state.merchModel = {
        ...state.merchModel,
        presetId: state.presetId,
        theme: PLATE_THEMES[state.presetId] || PLATE_THEMES[DEFAULT_PLATE_THEME],
      };
    }
    if (typeof onThemeChange === "function") {
      onThemeChange(state.presetId);
    }
    scheduleSnapshot(immediate ? 80 : 140);
  }

  function setVeil(veil) {
    state.skyVeil = normalizeSkyVeil(veil, DEFAULT_SKY_VEIL);
    engine.setSkyVeilMode?.(state.skyVeil, { immediate: true });
    engine.renderOnce?.();
    syncVeilButtons();
    scheduleSnapshot(120);
  }

  function setPattern(patternId) {
    state.patternId = normalizeArtworkPattern(patternId, DEFAULT_ARTWORK_PATTERN);
    syncPatternButtons();
    if (state.trimmedPlateUrl) {
      refreshPatternSnapshotAndMockups();
    } else {
      scheduleSnapshot(60);
    }
  }

  // =========================================================================
  // DIRECT INLINE CHECKOUT SUBMISSION (/api/prints?action=checkout)
  // =========================================================================
  async function submitDirectCheckout({ productKind, ctaEl, statusOutEl, buildExtraPayload }) {
    const statusSet = (msg) => {
      if (statusOutEl) statusOutEl.textContent = msg;
    };
    const origLabel = ctaEl?.dataset.origLabel || ctaEl?.textContent || "Checkout with Stripe / Apple Pay";
    if (ctaEl && !ctaEl.dataset.origLabel) ctaEl.dataset.origLabel = origLabel;

    if (ctaEl) {
      ctaEl.disabled = true;
      ctaEl.textContent = "Preparing secure Stripe Checkout…";
    }
    statusSet("Rendering print-ready celestial master for Maui studio verification…");

    try {
      const captureW = productKind === "heavens_poster" ? 2400 : 1800;
      const captureH = productKind === "heavens_poster" ? 3000 : 2250;
      const rawHiRes = engine.capturePosterDataUrl({
        width: captureW,
        height: captureH,
        preserveFocus: true,
      });
      if (!rawHiRes) throw Error("Could not capture your sky plate preview.");
      const trimmedHiRes = await trimCapturedPlateSafe(rawHiRes);

      let extra = typeof buildExtraPayload === "function"
        ? await buildExtraPayload({ trimmedHiRes })
        : {};

      let artworkDataUrl = extra.artworkDataUrl || null;
      if (!artworkDataUrl) {
        const sw = TEE_COLOR_SWATCHES[extra.shirtColor || teeState.shirtColor] || TEE_COLOR_SWATCHES.pepper;
        const bundle = await buildCheckoutArtworkBundle({
          rawPlateUrl: rawHiRes,
          trimmedPlateUrl: trimmedHiRes,
          merchModel: state.merchModel,
          productKind,
          size: extra.size || posterState.size,
          tarotEdition: extra.tarotEdition || tarotState.editionId,
          lightGarment: sw.inkPolarity === "light",
          maxPayloadBytes: MAX_CHECKOUT_PAYLOAD_BYTES,
        });
        artworkDataUrl = bundle.artworkDataUrl;
        extra = { ...extra, ...bundle.extraArtFields };
      }

      const basePayload = {
        heavensProduct: productKind,
        preset: state.presetId,
        skyVeil: state.skyVeil,
        pattern: state.patternId,
        focusedConstellations: [...state.focusedConstellations],
        birthDate: state.dateStr,
        birthTime: state.useExactTime ? state.timeStr : "",
        timeKnown: Boolean(state.useExactTime),
        birthLocation: state.location.label,
        sunSign: state.sunSign,
        moonSign: state.moonSign,
        risingSign: state.useExactTime ? state.risingSign : "",
        subtitle: `${formatPrettyDate(state.dateStr)} · ${state.location.label}`,
        proofApproved: true,
        requestId: generateUuidV4(),
        returnPath: "/prints/",
        artworkDataUrl,
        attribution: collectAttribution(),
      };

      const payload = { ...basePayload, ...extra };
      const serializedPayload = JSON.stringify(payload);
      if (serializedPayload.length > MAX_CHECKOUT_PAYLOAD_BYTES) {
        throw Error("Artwork payload exceeded the upload limit. Please try again.");
      }

      const res = await fetch("/api/prints?action=checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: serializedPayload,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        throw Error(
          json.error ||
            "Checkout is connecting right now. Email help@pathfindr.world or text 808-250-7337 to order directly."
        );
      }
      const checkoutUrl = new URL(json.url);
      if (checkoutUrl.protocol !== "https:" || !checkoutUrl.href.startsWith("https://checkout.stripe.com/")) {
        throw Error("Checkout returned an unexpected URL.");
      }
      statusSet("Opening Stripe Checkout…");
      window.location.assign(checkoutUrl.href);
    } catch (err) {
      statusSet(err?.message || "Could not start checkout right now. Please try again.");
    } finally {
      if (ctaEl) {
        ctaEl.disabled = false;
        ctaEl.textContent = origLabel;
      }
    }
  }

  // =========================================================================
  // SPREAD 1: 5×7 GOLD-FOIL TAROT CARDS (QPMN)
  // =========================================================================
  function mountTarotSpread() {
    const editionsRow = document.querySelector("[data-tarot-editions]");
    const viewButtons = Array.from(document.querySelectorAll("[data-tarot-view]"));
    const tarotVideoWrap = document.querySelector("[data-tarot-video-wrap]");
    const tarotCanvasEl = document.querySelector('#product-tarot [data-mockup-canvas="tarot"]');
    const countryEl = document.querySelector("[data-tarot-country]");
    const priceEl = document.querySelector("[data-tarot-price]");
    const shipEl = document.querySelector("[data-tarot-ship]");
    const specEl = document.querySelector("[data-tarot-spec]");
    const ctaEl = document.querySelector("[data-tarot-cta]");
    const statusOutEl = document.querySelector("[data-tarot-status]");
    if (!editionsRow) return;

    populateCountrySelect(countryEl, tarotState.country);

    function syncTarotViewButtons() {
      const showVideo = tarotState.viewMode === "video";
      for (const btn of viewButtons) {
        const active = btn.dataset.tarotView === tarotState.viewMode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      }
      if (tarotVideoWrap) {
        tarotVideoWrap.hidden = !showVideo;
        const vid = tarotVideoWrap.querySelector("video");
        if (vid) {
          if (showVideo) vid.play?.().catch(() => {});
          else vid.pause?.();
        }
      }
      if (tarotCanvasEl) {
        tarotCanvasEl.hidden = showVideo;
      }
    }

    for (const btn of viewButtons) {
      btn.addEventListener("click", () => {
        tarotState.viewMode = btn.dataset.tarotView || "front";
        syncTarotViewButtons();
        if (tarotState.viewMode !== "video") {
          refreshAllMockups();
        }
      });
    }
    syncTarotViewButtons();

    function renderTarotControls() {
      const spec = resolveTarotEdition(tarotState.editionId) || HEAVENS_TAROT_EDITIONS[HEAVENS_TAROT.defaultEdition];
      editionsRow.textContent = "";
      for (const ed of Object.values(HEAVENS_TAROT_EDITIONS)) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = ed.id === spec.id;
        btn.className = `pf-opt-btn${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.innerHTML = `${ed.shortLabel} <span class="pf-opt-price">&middot; ${formatUsd(ed.retailCents)}</span>`;
        btn.addEventListener("click", () => {
          tarotState.editionId = ed.id;
          renderTarotControls();
          refreshAllMockups();
        });
        editionsRow.appendChild(btn);
      }

      if (specEl) specEl.textContent = spec.finishSpec;

      const shipCents = tarotState.country === "US"
        ? (spec.retailCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? 0 : spec.usShippingCents)
        : spec.intlShippingCents;
      if (priceEl) priceEl.textContent = formatUsd(spec.retailCents);
      if (shipEl) {
        shipEl.textContent = shipCents === 0
          ? "Free US shipping · Stripe & Apple Pay"
          : `+${formatUsd(shipCents)} ${tarotState.country === "US" ? "US" : "Intl"} shipping · Stripe & Apple Pay`;
      }
    }

    countryEl?.addEventListener("change", () => {
      tarotState.country = countryEl.value || "US";
      renderTarotControls();
    });

    ctaEl?.addEventListener("click", async () => {
      if (tarotState.busy) return;
      tarotState.busy = true;
      const spec = resolveTarotEdition(tarotState.editionId) || HEAVENS_TAROT_EDITIONS[HEAVENS_TAROT.defaultEdition];
      try {
        await submitDirectCheckout({
          productKind: "heavens_tarot",
          ctaEl,
          statusOutEl,
          buildExtraPayload: () => ({
            tarotEdition: spec.id,
            country: tarotState.country,
            pattern: state.patternId === "classic-plate" ? "tarot-arcana" : state.patternId,
            title: state.customTitle || `${spec.shortLabel} · Map of the Heavens`,
          }),
        });
      } finally {
        tarotState.busy = false;
      }
    });

    renderTarotControls();
  }

  // =========================================================================
  // SPREAD 2: MULTI-SIZE ARCHIVAL, 22K GOLD-FOIL & FRAMED WALL PRINTS (PRODIGI)
  // =========================================================================
  function mountPosterSpread() {
    const finishesRow = document.querySelector("[data-poster-finishes]");
    const sizesRow = document.querySelector("[data-poster-sizes]");
    const frameWrap = document.querySelector("[data-poster-frame-wrap]");
    const framesRow = document.querySelector("[data-poster-frames]");
    const countryEl = document.querySelector("[data-poster-country]");
    const priceEl = document.querySelector("[data-poster-price]");
    const shipEl = document.querySelector("[data-poster-ship]");
    const folioEl = document.querySelector("[data-poster-folio]");
    const scaleCapEl = document.querySelector("[data-wall-scale-caption]");
    const ctaEl = document.querySelector("[data-poster-cta]");
    const statusOutEl = document.querySelector("[data-poster-status]");
    if (!finishesRow || !sizesRow) return;

    populateCountrySelect(countryEl, posterState.country);

    function validSizesForFinish(finishSpec) {
      return Object.values(HEAVENS_POSTER_SIZES).filter(
        (sz) => resolvePosterRetailCents(sz.id, finishSpec.deliveryFormat, finishSpec.paperType) !== null
      );
    }

    function renderPosterControls() {
      const fin = getPosterFinishSpec(posterState.finishId);
      const validSizes = validSizesForFinish(fin);
      if (!validSizes.some((s) => s.id === posterState.size)) {
        posterState.size = validSizes[0]?.id || HEAVENS_POSTER.defaultSize;
      }

      const allowedFrames = getPosterFrameColors(posterState.size);
      if (!allowedFrames.includes(posterState.frameColor)) {
        posterState.frameColor = allowedFrames[0] || HEAVENS_POSTER.defaultFrameColor;
      }

      // Finishes
      finishesRow.textContent = "";
      for (const f of POSTER_FINISHES) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = f.id === fin.id;
        btn.className = `pf-opt-btn${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.textContent = f.label;
        btn.addEventListener("click", () => {
          posterState.finishId = f.id;
          renderPosterControls();
          refreshAllMockups();
        });
        finishesRow.appendChild(btn);
      }

      // Sizes (hiding invalid combinations automatically per SSOT)
      sizesRow.textContent = "";
      for (const sz of validSizes) {
        const cents = resolvePosterRetailCents(sz.id, fin.deliveryFormat, fin.paperType);
        const btn = document.createElement("button");
        btn.type = "button";
        const active = sz.id === posterState.size;
        btn.className = `pf-opt-btn${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.innerHTML = `${sz.shortLabel} <span class="pf-opt-price">&middot; ${formatUsd(cents)}</span>`;
        btn.addEventListener("click", () => {
          posterState.size = sz.id;
          renderPosterControls();
          refreshAllMockups();
        });
        sizesRow.appendChild(btn);
      }

      // Solid Wood Frame selector (only shown when framed; filtered by getPosterFrameColors)
      const isFramed = fin.deliveryFormat === "framed";
      if (frameWrap) frameWrap.hidden = !isFramed;
      if (framesRow && isFramed) {
        framesRow.textContent = "";
        for (const fc of allowedFrames) {
          const btn = document.createElement("button");
          btn.type = "button";
          const active = fc === posterState.frameColor;
          btn.className = `pf-opt-btn${active ? " is-active" : ""}`;
          btn.setAttribute("aria-pressed", String(active));
          btn.textContent = FRAME_LABELS[fc] || fc;
          btn.addEventListener("click", () => {
            posterState.frameColor = fc;
            renderPosterControls();
            refreshAllMockups();
          });
          framesRow.appendChild(btn);
        }
      }

      const retailCents = resolvePosterRetailCents(posterState.size, fin.deliveryFormat, fin.paperType) || 0;
      const shipCents = posterState.country === "US"
        ? (retailCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? 0 : SUB_49_US_SHIPPING_CENTS)
        : POSTER_INTL_SHIPPING_CENTS;
      const totalCents = retailCents + shipCents;
      const unlocksFolio = totalCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS;

      if (priceEl) priceEl.textContent = formatUsd(retailCents);
      if (shipEl) {
        shipEl.textContent = shipCents === 0
          ? "Free US shipping ($49+) · Stripe & Apple Pay"
          : `+${formatUsd(shipCents)} ${posterState.country === "US" ? "US" : "Intl"} shipping · Stripe & Apple Pay`;
      }
      if (folioEl) {
        folioEl.hidden = !unlocksFolio;
      }

      const szSpec = HEAVENS_POSTER_SIZES[posterState.size];
      if (scaleCapEl && szSpec) {
        const frameSuffix = isFramed ? ` in ${FRAME_LABELS[posterState.frameColor] || posterState.frameColor} 20 mm solid wood frame` : "";
        scaleCapEl.textContent = `Shown at true ${szSpec.shortLabel} scale${frameSuffix} above an 84" walnut credenza.`;
      }
    }

    countryEl?.addEventListener("change", () => {
      posterState.country = countryEl.value || "US";
      renderPosterControls();
    });

    ctaEl?.addEventListener("click", async () => {
      if (posterState.busy) return;
      posterState.busy = true;
      const fin = getPosterFinishSpec(posterState.finishId);
      try {
        await submitDirectCheckout({
          productKind: "heavens_poster",
          ctaEl,
          statusOutEl,
          buildExtraPayload: () => ({
            size: posterState.size,
            deliveryFormat: fin.deliveryFormat,
            paperType: fin.paperType,
            frameColor: posterState.frameColor,
            country: posterState.country,
            title: state.customTitle || "Map of the Heavens",
          }),
        });
      } finally {
        posterState.busy = false;
      }
    });

    renderPosterControls();
  }

  // =========================================================================
  // SPREAD 3: HEAVYWEIGHT MAGIC SQUARE & BIRTH-SKY TEE (PRINTIFY)
  // =========================================================================
  function mountTeeSpread() {
    const blanksRow = document.querySelector("[data-tee-blanks]");
    const colorsRow = document.querySelector("[data-tee-colors]");
    const sizesRow = document.querySelector("[data-tee-sizes]");
    const viewButtons = Array.from(document.querySelectorAll("[data-tee-view]"));
    const countryEl = document.querySelector("[data-tee-country]");
    const priceEl = document.querySelector("[data-tee-price]");
    const shipEl = document.querySelector("[data-tee-ship]");
    const specEl = document.querySelector("[data-tee-spec]");
    const folioEl = document.querySelector("[data-tee-folio]");
    const ctaEl = document.querySelector("[data-tee-cta]");
    const statusOutEl = document.querySelector("[data-tee-status]");
    if (!blanksRow || !colorsRow || !sizesRow) return;

    populateCountrySelect(countryEl, teeState.country);

    function syncTeeViewButtons() {
      for (const btn of viewButtons) {
        const active = btn.dataset.teeView === teeState.viewSide;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      }
    }

    for (const btn of viewButtons) {
      btn.addEventListener("click", () => {
        teeState.viewSide = btn.dataset.teeView === "front" ? "front" : "back";
        syncTeeViewButtons();
        refreshAllMockups();
      });
    }

    function renderTeeControls() {
      const blank = resolveTeeBlank(teeState.blankId) || HEAVENS_TEE_BLANKS[HEAVENS_TEE.defaultBlankId];
      if (!blank.colorways.includes(teeState.shirtColor)) {
        teeState.shirtColor = blank.colorways[0];
      }

      if (specEl) specEl.textContent = blank.spec;

      // Blanks (only show verified checkout-enabled blanks with a valid Printify blueprintId)
      const enabledBlanks = Object.values(HEAVENS_TEE_BLANKS).filter(
        (b) => b.availableForCheckout !== false && Boolean(b.blueprintId)
      );
      if (!enabledBlanks.some((b) => b.id === blank.id)) {
        teeState.blankId = enabledBlanks[0]?.id || HEAVENS_TEE.defaultBlankId;
      }
      blanksRow.textContent = "";
      for (const b of enabledBlanks) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = b.id === blank.id;
        btn.className = `pf-opt-btn${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        const shortName = b.id === "CC-1717" ? "Comfort Colors 1717 6.1oz" : "Shaka Wear 7.5oz";
        btn.innerHTML = `${shortName} <span class="pf-opt-price">&middot; ${formatUsd(b.retailCents)}</span>`;
        btn.addEventListener("click", () => {
          teeState.blankId = b.id;
          renderTeeControls();
          refreshAllMockups();
        });
        blanksRow.appendChild(btn);
      }

      // Colorway swatches
      colorsRow.textContent = "";
      for (const cid of blank.colorways) {
        const sw = TEE_COLOR_SWATCHES[cid];
        if (!sw) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        const active = cid === teeState.shirtColor;
        btn.className = `pf-opt-btn${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.innerHTML = `<span class="pf-color-dot" style="background:${sw.bg};border-color:${sw.border}"></span>${sw.label}`;
        btn.addEventListener("click", () => {
          teeState.shirtColor = cid;
          renderTeeControls();
          refreshAllMockups();
        });
        colorsRow.appendChild(btn);
      }

      // Sizes
      sizesRow.textContent = "";
      for (const sz of HEAVENS_TEE.sizes) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = sz === teeState.shirtSize;
        btn.className = `pf-opt-btn${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.textContent = sz === "2XL" ? `2XL (+${formatUsd(blank.xxlSurcharge)})` : sz;
        btn.addEventListener("click", () => {
          teeState.shirtSize = sz;
          renderTeeControls();
        });
        sizesRow.appendChild(btn);
      }

      const itemCents = blank.retailCents + (teeState.shirtSize === "2XL" ? blank.xxlSurcharge : 0);
      const shipCents = teeState.country === "US"
        ? (itemCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? blank.usShippingCents : SUB_49_US_SHIPPING_CENTS)
        : blank.intlShippingCents;
      const unlocksFolio = (itemCents + shipCents) >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS;

      if (priceEl) priceEl.textContent = formatUsd(itemCents);
      if (shipEl) {
        shipEl.textContent = shipCents === 0
          ? "Free US shipping · Stripe & Apple Pay"
          : `+${formatUsd(shipCents)} Intl shipping · Stripe & Apple Pay`;
      }
      if (folioEl) folioEl.hidden = !unlocksFolio;

      renderMagicSquareDetailPreview();
    }

    countryEl?.addEventListener("change", () => {
      teeState.country = countryEl.value || "US";
      renderTeeControls();
    });

    ctaEl?.addEventListener("click", async () => {
      if (teeState.busy) return;
      teeState.busy = true;
      try {
        await submitDirectCheckout({
          productKind: "heavens_tee",
          ctaEl,
          statusOutEl,
          buildExtraPayload: () => ({
            teeTrack: "track_b",
            blankId: teeState.blankId,
            shirtColor: teeState.shirtColor,
            shirtSize: teeState.shirtSize,
            country: teeState.country,
            pattern: state.patternId === "classic-plate" ? "magic-square" : state.patternId,
            title: state.customTitle || `${state.sunSign} · Magic Square Birth-Sky Tee`,
          }),
        });
      } finally {
        teeState.busy = false;
      }
    });

    syncTeeViewButtons();
    renderTeeControls();
  }

  // =========================================================================
  // HYDRATE INPUTS & WIRE CONTROLS
  // =========================================================================
  if (dateInputEl) dateInputEl.value = state.dateStr;
  if (timeInputEl) timeInputEl.value = state.timeStr;
  if (locationInputEl) locationInputEl.value = state.location.label;
  if (titleInputEl) titleInputEl.value = state.customTitle;
  syncTimeFieldVisibility();

  dateInputEl?.addEventListener("change", () => {
    if (dateInputEl.value) {
      state.dateStr = dateInputEl.value;
      updateSky();
    }
  });

  timeInputEl?.addEventListener("change", () => {
    if (timeInputEl.value) {
      state.timeStr = timeInputEl.value;
      state.useExactTime = true;
      syncTimeFieldVisibility();
      updateSky();
    }
  });

  useExactTimeEl?.addEventListener("change", () => {
    state.useExactTime = Boolean(useExactTimeEl.checked);
    syncTimeFieldVisibility();
    updateSky();
  });

  let titleTimer = null;
  titleInputEl?.addEventListener("input", () => {
    state.customTitle = titleInputEl.value;
    clearTimeout(titleTimer);
    titleTimer = setTimeout(() => updateSky(), 180);
  });

  let nameTimer = null;
  nameInputEl?.addEventListener("input", () => {
    state.customName = nameInputEl.value.trim().slice(0, 28);
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => updateSky(), 180);
  });

  let locationPicker = null;
  if (locationInputEl && locationResultsEl) {
    locationPicker = attachWorldLocationPicker({
      inputEl: locationInputEl,
      resultsEl: locationResultsEl,
      getDateStr: () => state.dateStr,
      onSelect: (loc) => {
        state.location = loc;
        updateSky();
      },
    });
  }

  for (const strip of themeStripEls) {
    if (!strip) continue;
    for (const btn of strip.querySelectorAll("[data-art-preset]")) {
      btn.addEventListener("click", () => {
        setPreset(btn.dataset.artPreset);
      });
    }
  }

  for (const btn of veilButtons) {
    btn.addEventListener("click", () => {
      setVeil(btn.dataset.artVeil);
    });
  }

  for (const btn of patternButtons) {
    btn.addEventListener("click", () => {
      setPattern(btn.dataset.artPattern);
    });
  }

  for (const btn of quickPresetButtons) {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.quickMoment;
      for (const b of quickPresetButtons) {
        b.classList.toggle("is-active", b === btn);
      }
      // Never inject "THE NIGHT..." — always keep plate as "CELESTIAL SKY OVER <CITY>" + date & time!
      if (kind === "tonight" || kind === "today") {
        state.dateStr = getLocalTodayDateStr();
        state.timeStr = "21:00";
        state.useExactTime = false;
        state.customTitle = "";
      } else if (kind === "birthday") {
        state.dateStr = "1994-10-14";
        state.timeStr = "09:30";
        state.useExactTime = true;
        state.customTitle = "";
      } else if (kind === "anniversary") {
        state.dateStr = "2022-06-21";
        state.timeStr = "18:30";
        state.useExactTime = true;
        state.customTitle = "";
      } else if (kind === "solstice") {
        state.dateStr = "2026-12-21";
        state.timeStr = "12:00";
        state.useExactTime = true;
        state.customTitle = "";
      }
      if (dateInputEl) dateInputEl.value = state.dateStr;
      if (timeInputEl) timeInputEl.value = state.timeStr;
      if (titleInputEl) titleInputEl.value = state.customTitle;
      syncTimeFieldVisibility();
      updateSky();
    });
  }

  // Click directly on the live engraved sky plate to highlight/toggle constellations
  canvasEl.addEventListener("click", (e) => {
    const hit = engine.pickAtClientPoint?.(e.clientX, e.clientY);
    if (!hit || !Number.isInteger(hit.entityIndex)) return;
    if (hit.entityIndex < 1 || hit.entityIndex > 88) return;
    if (!engine.focus.selected.has(hit.entityIndex) && engine.focus.selected.size >= MAX_FOCUSED_CONSTELLATIONS) {
      return;
    }
    engine.focus.toggle(hit.entityIndex, true);
    engine.snapFocus(); engine.renderOnce?.();
    syncFocusStateFromEngine();
    scheduleSnapshot(90);
  });

  for (const btn of focusPickButtons) {
    btn.addEventListener("click", () => {
      const token = btn.dataset.focusPick;
      if (token === "__CLEAR__") {
        engine.focus.clear();
        engine.snapFocus(); engine.renderOnce?.();
        syncFocusStateFromEngine();
        scheduleSnapshot(90);
        return;
      }
      const con = resolveConstellation(token);
      if (!con) return;
      if (!engine.focus.selected.has(con.entityIndex) && engine.focus.selected.size >= MAX_FOCUSED_CONSTELLATIONS) {
        return;
      }
      engine.focus.toggle(con.entityIndex, true);
      engine.snapFocus(); engine.renderOnce?.();
      syncFocusStateFromEngine();
      scheduleSnapshot(90);
    });
  }

  // Mount Saved Skies panel (`prints/saved-skies.js`)
  let savedSkiesApi = null;
  if (savedPanelEl) {
    savedSkiesApi = await mountSavedSkiesPanel({
      panelEl: savedPanelEl,
      triggerBtnEl: savedTriggerEl,
      counterEl: savedCounterEl,
      getStudioState: () => ({ ...state, location: { ...state.location } }),
      onLoadSky: (saved) => {
        if (!saved) return;
        if (saved.dateStr && /^\d{4}-\d{2}-\d{2}$/.test(saved.dateStr)) {
          state.dateStr = saved.dateStr;
          if (dateInputEl) dateInputEl.value = state.dateStr;
        }
        if (saved.timeStr) {
          state.timeStr = saved.timeStr;
          if (timeInputEl) timeInputEl.value = state.timeStr;
        }
        state.useExactTime = Boolean(saved.useExactTime);
        syncTimeFieldVisibility();
        if (typeof saved.customTitle === "string") {
          state.customTitle = saved.customTitle.slice(0, 38);
          if (titleInputEl) titleInputEl.value = state.customTitle;
        }
        if (saved.location && toFiniteNumberOrNull(saved.location.latDeg) !== null && toFiniteNumberOrNull(saved.location.lonDeg) !== null) {
          state.location = { ...DEFAULT_LOCATION, ...saved.location };
          locationPicker?.setValue?.(state.location.label);
          if (locationInputEl) locationInputEl.value = state.location.label;
        }
        if (saved.presetId) setPreset(saved.presetId, { immediate: true });
        if (saved.skyVeil) setVeil(saved.skyVeil);
        if (saved.patternId) setPattern(saved.patternId);
        applyFocusedTokens(saved.focusedConstellations || []);
        updateSky({ immediate: true });
      },
    });

    navSavedTriggerEl?.addEventListener("click", () => {
      savedSkiesApi?.open?.();
      savedPanelEl.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    });
  }

  // Mount the 3 direct-checkout flagship spreads (if present on /prints/)
  mountTarotSpread();
  mountPosterSpread();
  mountTeeSpread();

  // Initialize theme, veil (`veiled` default), pattern, focus, and initial sky
  applyBodyTheme(state.presetId);
  syncThemeButtons();
  engine.setSkyVeilMode?.(state.skyVeil, { immediate: true });
  syncVeilButtons();
  syncPatternButtons();
  updateSky({ immediate: true });
  if (urlInit.focusTokens?.length) {
    applyFocusedTokens(urlInit.focusTokens);
  }

  // Resize observer so plate always stays razor-crisp
  const ro = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => {
        engine.resize?.();
        engine.renderOnce?.();
      })
    : null;
  ro?.observe(canvasEl.parentElement || canvasEl);

  state.ready = true;

  // Ensure initial mockups capture once fonts & WebGL settle
  setTimeout(() => scheduleSnapshot(0), 380);

  return {
    getState: () => ({ ...state }),
    setPreset,
    setVeil,
    setPattern,
    setFocus: applyFocusedTokens,
    destroy() {
      clearTimeout(snapshotTimer);
      ro?.disconnect();
      engine.stop?.();
      engine.dispose?.();
    },
  };
}
