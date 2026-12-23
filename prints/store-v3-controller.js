/**
 * Pathfindr Celestial Storefront v3 — Real-Time Reactive Controller
 * =========================================================================
 * Connects the real Pathfindr astronomical engine (`heavens/src/*`),
 * unified merch artwork compositor (`prints/merch-engine.js`), live 3D &
 * Blender Altar presentation engine (`prints/store-3d-stage.js`), and
 * Stripe Embedded Checkout + $1 Custom Date Unlock (`/api/prints`).
 *
 * Strictly obeys `heavens/AGENTS.md` Laws 1–4:
 *   - Real astronomical ephemeris & catalog provenance (`computeSkyState`, `computeBirthChart`).
 *   - `toFiniteNumberOrNull` everywhere numeric inputs cross boundaries.
 *   - Strict separation of IAU sky astronomy vs tropical astrology.
 */

import { MAUI_BENCHMARK } from "/heavens/src/contracts.js";
import { computeSkyState } from "/heavens/src/ephemeris/ephemeris.js";
import { computeBirthChart } from "/heavens/src/ephemeris/astrology.js";
import { loadCatalogs } from "/heavens/src/ephemeris/catalog-loader.js";
import { toFiniteNumberOrNull } from "/heavens/src/ephemeris/compass-engine.js";
import { formatPosterNatalCopy } from "/heavens/src/data/esoteric-lexicon.js";
import { createLayoutRenderer } from "/heavens/src/layout/layout-renderer.js";
import { createHeavensEngine } from "/heavens/src/render/engine.js";
import * as worldLocationPicker from "/heavens/src/ui/world-location-picker.js";
import {
  BIRTH_PROFILE_STORAGE_KEY,
  loadSavedBirthCharts,
  loadLocalBirthProfile,
  saveLocalBirthProfile,
} from "/heavens/src/ui/onboarding-tour.js";

import {
  buildCheckoutArtworkBundle,
  buildUnifiedMerchModel,
  drawTheWorkCompassOverlay,
  MAX_CHECKOUT_PAYLOAD_BYTES,
  preloadZodiacSanctumVectors,
  trimCapturedPlateSafe,
  renderUnifiedPlateArtwork,
  renderTarotBackArtwork,
  renderTeeBackArtworkCanvas,
  renderEsotericMagicSquareCanvas,
} from "/prints/merch-engine.js";

import {
  CUSTOM_DATE_UNLOCK_CENTS,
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
  getPosterFrameColors,
  resolvePosterRetailCents,
  resolveTarotEdition,
  resolveTeeBlank,
  normalizePlateTheme,
  normalizeSkyVeil,
  normalizeFocusedConstellations,
} from "/prints/catalog-ssot.mjs";

import { createStore3DStage } from "/prints/store-3d-stage.js";

const {
  attachWorldLocationPicker,
  resolveTimezoneForDate,
  parseDirectCoordinates,
} = worldLocationPicker;

const FALLBACK_STRIPE_PK =
  "pk_live_51SmYlPF241gDG9XDTe2tTZ11giUqHTLBgS5nAF27M3eWCM8CyzoMVfCDhAWrlurQ39VK1T0l76UmmtTDOk7bA4Tj00vJHJ2htU";
const CUSTOM_DATE_UNLOCK_KEY = "pf_custom_date_unlock_v1";
const HEAVENS_ENTITLEMENTS_KEY = "pathfindr_heavens_entitlement_v1";
const HEAVENS_ENTITLEMENTS_LEGACY_KEY = "pathfindr_heavens_entitlements_v1";
const HEAVENS_SUPABASE_AUTH_KEY = "sb-muhoktuvudgtrtavrtmq-auth-token";
const SAVED_MOMENTS_KEY = "pathfindr.heavens.savedMoments.v1";
const MAX_FREE_SAVED_SKIES = 5;
const POSTER_INTL_SHIPPING_CENTS = 1400;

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

const CURATED_MOMENTS = Object.freeze([
  Object.freeze({ id: "solstice", label: "Winter Solstice", dateStr: "2026-12-21", timeStr: "21:00", useExactTime: true }),
  Object.freeze({ id: "equinox", label: "Vernal Equinox", dateStr: "2026-03-20", timeStr: "21:00", useExactTime: true }),
  Object.freeze({ id: "orion", label: "Orion Midnight", dateStr: "2026-01-15", timeStr: "23:30", useExactTime: true }),
  Object.freeze({ id: "fullmoon", label: "Full Moon", dateStr: "2026-05-01", timeStr: "22:00", useExactTime: true }),
]);

const POSTER_FINISHES = Object.freeze(
  [
    { id: "fine-art", label: "Fine Art Matte", deliveryFormat: "print", paperType: "fine-art" },
    { id: "cotton", label: "Cotton Rag", deliveryFormat: "print", paperType: "cotton" },
    { id: "gold-foil", label: "22k Gold Foil", deliveryFormat: "print", paperType: "gold-foil", requiresGoldFoil: true },
    { id: "framed", label: "Solid Wood Framed", deliveryFormat: "framed", paperType: "fine-art" },
  ].filter((f) => !f.requiresGoldFoil || HEAVENS_POSTER.goldFoilEnabled)
);

const FRAME_SWATCHES = Object.freeze({
  black: { label: "Black", hex: "#171718" },
  natural: { label: "Natural", hex: "#c8a472" },
  brown: { label: "Walnut", hex: "#5c3d28" },
  white: { label: "White", hex: "#f1ede4" },
  gold: { label: "Gold", hex: "#bfa054" },
});

const TEE_INK_SWATCHES = Object.freeze([
  Object.freeze({ id: "gold", label: "22k Gold", hex: "#e8c468", border: "rgba(250, 224, 140, 0.72)" }),
  Object.freeze({ id: "white", label: "Chalk White", hex: "#f4f1ea", border: "rgba(255, 255, 255, 0.55)" }),
  Object.freeze({ id: "black", label: "Obsidian Black", hex: "#141210", border: "rgba(218, 182, 100, 0.45)" }),
]);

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

function pad2(n) {
  return String(Math.abs(Math.trunc(n))).padStart(2, "0");
}

function isValidCalendarDate(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!m) return false;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (y < 1000 || y > 2999 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function localWallToUtcIso(dateStr, hmStr, tzOffsetStr) {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  const tm = /^(\d{2}):(\d{2})/.exec(String(hmStr || "12:00"));
  if (!dm || !tm) return new Date().toISOString();
  const offM = /^([+-])(\d{2}):?(\d{2})$/.exec(String(tzOffsetStr || "+00:00").trim());
  const offMins = offM ? (offM[1] === "-" ? -1 : 1) * (parseInt(offM[2], 10) * 60 + parseInt(offM[3], 10)) : 0;
  const localMs = Date.UTC(
    parseInt(dm[1], 10),
    parseInt(dm[2], 10) - 1,
    parseInt(dm[3], 10),
    parseInt(tm[1], 10),
    parseInt(tm[2], 10),
    0
  );
  return new Date(localMs - offMins * 60000).toISOString();
}

function getPosterPreviewDims(sizeId) {
  switch (String(sizeId || "16x20")) {
    case "24x36":
      return { width: 1400, height: 2100 };
    case "12x16":
    case "18x24":
      return { width: 1500, height: 2000 };
    case "8x10":
    case "16x20":
    default:
      return { width: 1600, height: 2000 };
  }
}

function getLocalTodayDateStr() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function getCurrentTimeHm1() {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function hmToMinutes(hm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hm || "21:00"));
  if (!m) return 21 * 60;
  return Math.max(0, Math.min(23 * 60 + 59, parseInt(m[1], 10) * 60 + parseInt(m[2], 10)));
}

function minutesToHm(mins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(Number(mins) || 0)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

function loadAppSavedSkies() {
  try {
    const raw = localStorage.getItem(SAVED_MOMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m) => m && typeof m === "object").slice(0, 12);
  } catch {
    return [];
  }
}

function persistAppSavedSkies(list) {
  try {
    localStorage.setItem(SAVED_MOMENTS_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // Ignore storage errors
  }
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
  const telemetryAttr = (typeof window !== "undefined" && typeof window.PathfindrTelemetry?.getAttribution === "function")
    ? (window.PathfindrTelemetry.getAttribution() || {})
    : {};
  return {
    ...telemetryAttr,
    adsConsent,
    utm_source: params.get("utm_source") || telemetryAttr.utm_source || "",
    utm_medium: params.get("utm_medium") || telemetryAttr.utm_medium || "",
    utm_campaign: params.get("utm_campaign") || telemetryAttr.utm_campaign || "",
    utm_content: params.get("utm_content") || telemetryAttr.utm_content || "",
    referrer: typeof document !== "undefined" ? (document.referrer || telemetryAttr.referrer || "").slice(0, 200) : "",
    path: typeof location !== "undefined" ? location.pathname : "/prints/",
  };
}

function parseUrlHydration() {
  if (typeof window === "undefined") return {};
  const p = new URLSearchParams(window.location.search);
  const out = {};

  const prod = String(p.get("product") || "").toLowerCase();
  if (["tarot", "tee", "poster"].includes(prod)) out.product = prod;

  const mode = String(p.get("mode") || "").toLowerCase();
  if (["tonight", "birth", "saved", "curated", "custom"].includes(mode)) {
    out.skySource = mode === "curated" ? "saved" : mode;
  }

  const rawDate = p.get("date");
  if (rawDate && isValidCalendarDate(rawDate)) {
    out.dateStr = rawDate;
    if (!out.skySource) out.skySource = "birth";
  }

  const rawTime = p.get("time");
  if (rawTime && /^\d{2}:\d{2}/.test(rawTime)) {
    out.timeStr = rawTime.slice(0, 5);
    out.useExactTime = true;
  }

  if (p.has("exact")) {
    out.useExactTime = p.get("exact") === "1" || p.get("exact") === "true";
  }

  const latDeg = toFiniteNumberOrNull(p.get("lat"));
  const lonDeg = toFiniteNumberOrNull(p.get("lon"));
  if (latDeg !== null && lonDeg !== null && Math.abs(latDeg) <= 90 && Math.abs(lonDeg) <= 180) {
    const rawLabel = String(p.get("label") || p.get("city") || "").trim().slice(0, 72);
    const label = rawLabel || `${latDeg.toFixed(2)}°, ${lonDeg.toFixed(2)}°`;
    const shortTitle = label.split(",")[0].trim().toUpperCase().slice(0, 32) || "CUSTOM SKY";
    const ianaTz = String(p.get("ianaTz") || "").trim() || inferIanaTzForCoords(latDeg, lonDeg);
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

  if (p.has("preset")) out.presetId = normalizePlateTheme(p.get("preset"), DEFAULT_PLATE_THEME);
  if (p.has("veil")) out.skyVeil = normalizeSkyVeil(p.get("veil"), DEFAULT_SKY_VEIL);
  const rawTier = String(p.get("tier") || "").toLowerCase();
  if (["saved", "clean", "spotlight", "work"].includes(rawTier)) out.printTier = rawTier;
  if (p.has("name")) out.customName = String(p.get("name") || "").trim().slice(0, 28);
  if (p.has("title")) out.customTitle = String(p.get("title") || "").trim().slice(0, 38);
  if (p.has("focus")) {
    out.focusTokens = normalizeFocusedConstellations(
      String(p.get("focus") || "").split(",").map((s) => s.trim()).filter(Boolean)
    );
  }
  if (p.get("date_unlock") === "success" && p.get("session_id")) {
    out.dateUnlockSessionId = p.get("session_id");
  }
  if (p.get("checkout") === "success" && p.get("session_id")) {
    out.returnSessionId = p.get("session_id");
    out.returnOrderId = p.get("order") || p.get("id") || "";
    out.returnToken = p.get("token") || "";
  }

  return out;
}

function readLocalHeavensTier() {
  try {
    const raw =
      localStorage.getItem(HEAVENS_ENTITLEMENTS_KEY) ||
      localStorage.getItem(HEAVENS_ENTITLEMENTS_LEGACY_KEY);
    if (!raw) return "free";
    const parsed = JSON.parse(raw);
    if (parsed?.tier === "daily_oracle" || parsed?.heavens_daily_oracle || parsed?.entitlements?.heavens_daily_oracle) {
      return "daily_oracle";
    }
    if (
      parsed?.tier === "full_folio" ||
      parsed?.heavens_full_folio ||
      parsed?.fullFolio ||
      parsed?.entitlements?.heavens_full_folio
    ) {
      return "full_folio";
    }
    return "free";
  } catch {
    return "free";
  }
}

function hasLocalFolioEntitlement() {
  const tier = readLocalHeavensTier();
  return tier === "full_folio" || tier === "daily_oracle";
}

function getLocalMemberCoupon() {
  const tier = readLocalHeavensTier();
  if (tier === "daily_oracle") return "ORACLE15";
  if (tier === "full_folio") return "FOLIO10";
  return "";
}

function readOptionalSupabaseAccessToken() {
  try {
    const directRaw = localStorage.getItem(HEAVENS_SUPABASE_AUTH_KEY);
    if (directRaw) {
      const directParsed = JSON.parse(directRaw);
      if (directParsed?.access_token && typeof directParsed.access_token === "string") {
        return directParsed.access_token;
      }
    }
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.includes("auth-token")) continue;
      const parsed = JSON.parse(localStorage.getItem(k) || "null");
      if (parsed?.access_token && typeof parsed.access_token === "string") {
        return parsed.access_token;
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return "";
}

let stripeScriptPromise = null;
function loadStripeJs() {
  if (typeof window !== "undefined" && typeof window.Stripe === "function") {
    return Promise.resolve(window.Stripe);
  }
  if (stripeScriptPromise) return stripeScriptPromise;
  stripeScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://js.stripe.com/v3/";
    s.async = true;
    s.onload = () => {
      if (typeof window.Stripe === "function") resolve(window.Stripe);
      else reject(new Error("Stripe.js failed to initialize"));
    };
    s.onerror = () => {
      stripeScriptPromise = null;
      reject(new Error("Could not load Stripe.js"));
    };
    document.head.appendChild(s);
  });
  return stripeScriptPromise;
}

/**
 * Mount the Pathfindr v3 Celestial Storefront.
 */
export async function mountStorefrontV3() {
  const skyCanvasEl = document.getElementById("pf-live-sky-canvas");
  const stageMountEl = document.getElementById("pf-stage-mount");
  if (!skyCanvasEl || !stageMountEl) return null;

  const urlInit = parseUrlHydration();

  // DOM References
  const prodTabBtns = Array.from(document.querySelectorAll("[data-store-product]"));
  const themeDotBtns = Array.from(document.querySelectorAll("[data-art-preset]"));
  const skyStatusEl = document.getElementById("pf-plate-status");
  const skyFocusRowEl = document.getElementById("pf-focused-chips");
  const compassOverlayEl = document.getElementById("pf-live-compass-overlay");
  const scrubberEl = document.getElementById("pf-time-scrubber");
  const exactTimeInputEl = document.getElementById("pf-exact-time-input");
  const scrubberReadoutEl = document.getElementById("pf-time-readout");
  const scrubberNowBtn = document.getElementById("pf-time-now");
  const sourceBtns = Array.from(document.querySelectorAll("[data-sky-source]"));
  const savedCountEl = document.getElementById("pf-saved-count");
  const sourceDetailEl = document.getElementById("pf-source-detail");
  const customLockEl = document.getElementById("pf-custom-lock");
  const tierBtns = Array.from(document.querySelectorAll("[data-print-tier]"));
  const tierSavedBtn = document.getElementById("pf-tier-saved-btn");
  const tierHintEl = document.getElementById("pf-tier-hint");
  const locationInputEl = document.getElementById("pf-art-location");
  const locationResultsEl = document.getElementById("pf-art-location-results");
  const nameInputEl = document.getElementById("pf-art-name");

  const stageBarEl = document.getElementById("pf-stage-bar");
  const buyKickerEl = document.getElementById("pf-buy-kicker");
  const buyTitleEl = document.getElementById("pf-buy-title");
  const buySpecEl = document.getElementById("pf-buy-spec");
  const buyOptionsEl = document.getElementById("pf-buy-options");

  const priceEls = Array.from(document.querySelectorAll("[data-buy-price]"));
  const shipEls = Array.from(document.querySelectorAll("[data-buy-ship]"));
  const buyTriggerBtns = Array.from(document.querySelectorAll("[data-buy-trigger]"));
  const buyStatusEl = document.getElementById("pf-buy-status");

  // Stripe Modal & Relief Drawer
  const stripeModalEl = document.getElementById("pf-stripe-modal");
  const stripeItemEl = document.getElementById("pf-stripe-item");
  const stripeBodyEl = document.getElementById("pf-stripe-body");
  const stripeCloseBtn = document.getElementById("pf-stripe-close");

  const reliefDrawerEl = document.getElementById("pf-relief-drawer");
  const reliefOpenBtns = Array.from(document.querySelectorAll("[data-relief-open]"));
  const reliefCloseBtn = document.getElementById("pf-relief-close");

  // =========================================================================
  // STOREFRONT STATE
  // =========================================================================
  const initialCustomDateToken = localStorage.getItem(CUSTOM_DATE_UNLOCK_KEY) || "";
  const initialCustomDateUnlocked = hasLocalFolioEntitlement() || Boolean(initialCustomDateToken);
  const initialSkySource = urlInit.skySource === "custom" && !initialCustomDateUnlocked
    ? (urlInit.dateStr ? "birth" : "tonight")
    : (urlInit.skySource || "tonight");

  const state = {
    activeProduct: urlInit.product || "tee", // Hero 3D Blowing Tee or URL-requested product
    skySource: initialSkySource, // "tonight" | "birth" | "curated" | "custom"
    curatedId: "solstice",
    customDateUnlocked: initialCustomDateUnlocked,
    customDateToken: initialCustomDateToken,

    dateStr: urlInit.dateStr || getLocalTodayDateStr(),
    timeStr: urlInit.timeStr || (urlInit.useExactTime === false ? "12:00" : "21:00"),
    useExactTime: typeof urlInit.useExactTime === "boolean" ? urlInit.useExactTime : true,
    location: urlInit.location ? { ...urlInit.location } : { ...DEFAULT_LOCATION },
    presetId: normalizePlateTheme(urlInit.presetId || DEFAULT_PLATE_THEME, DEFAULT_PLATE_THEME),
    printTier: urlInit.printTier || "spotlight", // "saved" | "clean" | "spotlight" | "work"
    skyVeil: urlInit.skyVeil || "stars",
    savedStyleSnapshot: (urlInit.skyVeil || urlInit.focusTokens?.length || urlInit.printTier)
      ? (() => {
          const sv = urlInit.skyVeil || (urlInit.printTier === "clean" || urlInit.printTier === "spotlight" ? "stars" : urlInit.printTier === "work" ? "veiled" : "figures");
          const ft = Array.isArray(urlInit.focusTokens) ? [...urlInit.focusTokens] : [];
          return {
            label: "Imported from Atlas",
            skyVeil: sv,
            guidedVeil: (sv === "focus" || (sv === "stars" && (ft.length > 0 || urlInit.printTier === "spotlight"))) ? "spotlight" : "off",
            focusedConstellations: ft,
            showCompass: urlInit.printTier === "work",
            savedMode: urlInit.skySource === "birth" ? "birth" : "local",
          };
        })()
      : null,
    customName: urlInit.customName || "",
    customTitle: urlInit.customTitle || "",
    relevantConstellations: [], // Auto-derived from planets/natal chart for active date
    focusedConstellations: [],
    userTouchedFocus: false,
    trimmedTarotPlateUrl: null,

    // Product option states
    tarot: {
      editionId: HEAVENS_TAROT.defaultEdition,
      viewMode: "front", // "front" | "back" | "duo" | "video"
      country: "US",
    },
    tee: {
      blankId: HEAVENS_TEE.defaultBlankId,
      shirtColor: HEAVENS_TEE.defaultColor,
      inkColor: "gold", // "gold" | "white" | "black"
      userPickedInk: false,
      shirtSize: HEAVENS_TEE.defaultSize,
      viewSide: "back", // "back" | "front"
      loupeEnabled: true,
      country: "US",
    },
    poster: {
      finishId: "fine-art",
      size: HEAVENS_POSTER.defaultSize,
      frameColor: HEAVENS_POSTER.defaultFrameColor,
      viewMode: "plate", // "plate" (razor-sharp closeup) | "wall" (2.5× room scale)
      country: "US",
    },

    // Live computed astronomical & artwork caches
    birthChart: null,
    skyState: null,
    merchModel: null,
    trimmedPlateUrl: null,
    tarotFrontUrl: null,
    tarotBackUrl: null,
    posterArtUrl: null,
    liveQuote: null,
    checkoutBusy: false,
  };

  // =========================================================================
  // INITIALIZE STUDIO STAGE, DETAIL INSPECTOR & ASTRONOMICAL ENGINE
  // =========================================================================
  const detailModalEl = document.getElementById("pf-detail-modal");
  const detailTitleEl = document.getElementById("pf-detail-title");
  const detailGridEl = document.getElementById("pf-detail-grid");
  const detailCloseBtn = document.getElementById("pf-detail-close");

  function closeDetailModal() {
    if (detailModalEl) detailModalEl.hidden = true;
  }

  async function openDetailModal(focusProduct = state.activeProduct) {
    if (!detailModalEl || !detailGridEl) return;
    if (focusProduct === "tee") {
      await stage.waitForPendingTeeRebuild?.();
    }
    detailGridEl.textContent = "";
    const art = stage.getHiResArt?.() || {};
    const sw = TEE_COLOR_SWATCHES[state.tee.shirtColor] || TEE_COLOR_SWATCHES.pepper;
    const clothBg = sw.bg || "#383533";

    const addCanvasPanel = (srcCanvas, title, caption, bgHex = null) => {
      if (!srcCanvas) return;
      const panel = document.createElement("div");
      panel.className = "pf-detail-panel";
      const k = document.createElement("span");
      k.className = "pf-kicker";
      k.textContent = title;
      const c = document.createElement("canvas");
      c.width = srcCanvas.width;
      c.height = srcCanvas.height;
      const ctx = c.getContext("2d");
      if (bgHex) {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(srcCanvas, 0, 0);
      const cap = document.createElement("span");
      cap.className = "pf-detail-panel-cap";
      cap.textContent = caption;
      panel.append(k, c, cap);
      detailGridEl.appendChild(panel);
    };

    const addImgPanel = (srcUrl, title, caption) => {
      if (!srcUrl) return;
      const panel = document.createElement("div");
      panel.className = "pf-detail-panel";
      const k = document.createElement("span");
      k.className = "pf-kicker";
      k.textContent = title;
      const im = document.createElement("img");
      im.src = srcUrl;
      im.alt = title;
      const cap = document.createElement("span");
      cap.className = "pf-detail-panel-cap";
      cap.textContent = caption;
      panel.append(k, im, cap);
      detailGridEl.appendChild(panel);
    };

    if (focusProduct === "tee") {
      if (detailTitleEl) detailTitleEl.textContent = `1:1 Garment Print Detail · ${sw.label}`;
      addCanvasPanel(
        art.teeFrontCanvas,
        "Front Left Chest · 4×4 Arcane Magic Square",
        "Engraved constellation vector sanctum & 12 planetary degrees",
        clothBg
      );
      addCanvasPanel(
        art.teeBackCanvas,
        "Upper Back · Sky Globe & Borderless Ephemeris",
        "Spans wide across the shoulders · 300 DPI DTG master",
        clothBg
      );
    } else if (focusProduct === "tarot") {
      if (detailTitleEl) detailTitleEl.textContent = "5×7\" 400gsm Tarot Card · Front & Reverse Detail";
      addImgPanel(art.tarotFrontUrl || state.tarotFrontUrl, "Front · Sky Plate", "Date, time & geographic coordinates");
      addImgPanel(art.tarotBackUrl || state.tarotBackUrl, "Reverse · 4×4 Magic Square", "Constellation vector sanctum & ephemeris");
    } else {
      if (detailTitleEl) detailTitleEl.textContent = "Museum Archival Sky Print · Full Detail";
      addImgPanel(art.posterArtUrl || state.posterArtUrl, "Archival Wall Plate", "300 DPI custom celestial engraving");
    }

    detailModalEl.hidden = false;
  }

  detailCloseBtn?.addEventListener("click", closeDetailModal);
  detailModalEl?.addEventListener("click", (e) => {
    if (e.target === detailModalEl) closeDetailModal();
  });

  let zoomReadoutEl = null;
  const stage = createStore3DStage({
    containerEl: stageMountEl,
    onZoomChange: (z) => {
      if (zoomReadoutEl) zoomReadoutEl.textContent = `${Math.round(z * 100)}%`;
    },
  });

  // Expand Interactive Sky Map Composer
  const skyDiscWrapEl = document.getElementById("pf-sky-disc-wrap");
  const skyBackdropEl = document.getElementById("pf-sky-backdrop");
  const expandSkyBtn = document.getElementById("pf-expand-sky-btn");
  let skyExpanded = false;

  function setSkyExpanded(next) {
    skyExpanded = Boolean(next);
    skyDiscWrapEl?.classList.toggle("is-sky-expanded", skyExpanded);
    if (skyBackdropEl) skyBackdropEl.hidden = !skyExpanded;
    if (expandSkyBtn) {
      expandSkyBtn.setAttribute("aria-expanded", String(skyExpanded));
      expandSkyBtn.textContent = skyExpanded ? "Done ×" : "Expand ↗";
    }
    requestAnimationFrame(() => {
      engine?.resize?.();
      engine?.renderOnce?.();
      if (!skyExpanded) scheduleStageCapture(60);
    });
  }

  expandSkyBtn?.addEventListener("click", () => setSkyExpanded(!skyExpanded));
  skyBackdropEl?.addEventListener("click", () => setSkyExpanded(false));
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (skyExpanded) setSkyExpanded(false);
      if (detailModalEl && !detailModalEl.hidden) closeDetailModal();
    }
  });

  if (skyStatusEl) skyStatusEl.textContent = "Loading star catalog & ephemeris…";
  const [catalogs] = await Promise.all([
    loadCatalogs("/heavens/data"),
    preloadZodiacSanctumVectors("/prints/data/zodiac-sanctum-vectors.json"),
  ]);

  const constellations = Array.isArray(catalogs?.meta?.constellations) ? catalogs.meta.constellations : [];
  const conByEntity = new Map();
  const conByToken = new Map();
  for (const c of constellations) {
    if (!Number.isInteger(c.entityIndex)) continue;
    conByEntity.set(c.entityIndex, c);
    if (c.iauCode) conByToken.set(String(c.iauCode).toLowerCase(), c);
    if (c.abbr) conByToken.set(String(c.abbr).toLowerCase(), c);
    if (c.name) conByToken.set(String(c.name).toLowerCase(), c);
  }

  const engine = createHeavensEngine({
    canvas: skyCanvasEl,
    catalogs,
    layoutBuilder: createLayoutRenderer,
    initialPreset: state.presetId,
  });
  engine.setLayoutMode("plate");
  engine.setFullScreenFraming?.(false);
  engine.setMobileBroadsheet?.(true);
  engine.setFocusedOrbitEnabled(false);
  // Store-only isolation: keep live store sky map free of rotating retrograde rings, glowing horizon pull arcs & holo dust!
  engine.setStorePreviewCleanOverlays?.(true);

  await engine.initFonts("/heavens/assets/fonts");
  engine.renderOnce?.();

  function renderLiveCompassOverlay() {
    if (!compassOverlayEl) return;
    const rect = skyCanvasEl.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (compassOverlayEl.width !== pw || compassOverlayEl.height !== ph) {
      compassOverlayEl.width = pw;
      compassOverlayEl.height = ph;
    }
    const ctx = compassOverlayEl.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, pw, ph);
    if (!state.merchModel || state.merchModel.printTier !== "work") return;

    // Align compass bezel accurately onto the live sky disc geometry
    const bounds = engine.getPosterScreenBounds?.();
    let cx = pw * 0.5;
    let cy = ph * 0.464;
    let rad = Math.min(pw, ph) * 0.402;
    let innerScale = 1.0;
    if (
      bounds &&
      Number.isFinite(bounds.discCenterX) &&
      Number.isFinite(bounds.discCenterY) &&
      Number.isFinite(bounds.discRadiusPx) &&
      bounds.discRadiusPx > 10
    ) {
      cx = (bounds.discCenterX - rect.left) * dpr;
      cy = (bounds.discCenterY - rect.top) * dpr;
      rad = bounds.discRadiusPx * dpr;
      innerScale = 1.0;
    } else if (bounds && Number.isFinite(bounds.width) && bounds.width > 10) {
      cx = (bounds.left - rect.left + bounds.width * 0.5) * dpr;
      cy = (bounds.top - rect.top + bounds.height * 0.464) * dpr;
      rad = bounds.width * 0.408 * dpr;
    }
    const theme = PLATE_THEMES[state.presetId] || PLATE_THEMES[DEFAULT_PLATE_THEME];
    const isLight = Boolean(theme.isLight);
    drawTheWorkCompassOverlay(ctx, cx, cy, rad, state.merchModel, {
      hi: isLight ? "#241608" : "#fae08c",
      main: isLight ? "#5a3914" : "#e6c064",
      rule: isLight ? "rgba(90, 57, 20, 0.78)" : "rgba(218, 182, 100, 0.78)",
      showOutsideRim: true,
      innerScale,
    });
  }

  // =========================================================================
  // HELPER COMPUTATIONS
  // =========================================================================
  function getActiveSkyModeForMerch() {
    if (state.skySource === "tonight") return "tonight";
    if (state.skySource === "birth") return "birth";
    if (state.skySource === "saved") {
      return state.savedStyleSnapshot?.savedMode === "birth" ? "birth" : "preselected";
    }
    if (state.skySource === "curated") return "preselected";
    return "custom";
  }

  function getPosterFinishSpec(id) {
    return POSTER_FINISHES.find((f) => f.id === id) || POSTER_FINISHES[0];
  }

  function getActivePricing() {
    if (state.activeProduct === "tarot") {
      const spec = resolveTarotEdition(state.tarot.editionId) || HEAVENS_TAROT_EDITIONS[HEAVENS_TAROT.defaultEdition];
      const itemCents = spec.retailCents;
      const shipCents = state.tarot.country === "US"
        ? (itemCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? 0 : spec.usShippingCents)
        : spec.intlShippingCents;
      return {
        label: spec.label,
        itemCents,
        shipCents,
        totalCents: itemCents + shipCents,
        country: state.tarot.country,
        unlocksFolio: itemCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
      };
    }

    if (state.activeProduct === "tee") {
      const blank = resolveTeeBlank(state.tee.blankId) || HEAVENS_TEE_BLANKS[HEAVENS_TEE.defaultBlankId];
      const itemCents = blank.retailCents + (state.tee.shirtSize === "2XL" ? blank.xxlSurcharge : 0);
      const shipCents = state.tee.country === "US"
        ? (itemCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? blank.usShippingCents : SUB_49_US_SHIPPING_CENTS)
        : blank.intlShippingCents;
      const colorLabel = TEE_COLOR_SWATCHES[state.tee.shirtColor]?.label || state.tee.shirtColor;
      return {
        label: `Heavyweight Celestial Tee · ${colorLabel} · ${state.tee.shirtSize}`,
        itemCents,
        shipCents,
        totalCents: itemCents + shipCents,
        country: state.tee.country,
        unlocksFolio: itemCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
      };
    }

    const fin = getPosterFinishSpec(state.poster.finishId);
    const itemCents = resolvePosterRetailCents(state.poster.size, fin.deliveryFormat, fin.paperType) || 7900;
    const shipCents = state.poster.country === "US"
      ? (itemCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? 0 : SUB_49_US_SHIPPING_CENTS)
      : POSTER_INTL_SHIPPING_CENTS;
    const szLabel = HEAVENS_POSTER_SIZES[state.poster.size]?.shortLabel || state.poster.size;
    return {
      label: `Celestial Sky Print · ${szLabel} · ${fin.label}`,
      itemCents,
      shipCents,
      totalCents: itemCents + shipCents,
      country: state.poster.country,
      unlocksFolio: itemCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
    };
  }

  let quoteTimer = null;
  let quoteSeq = 0;

  function renderPricingUi() {
    const p = getActivePricing();
    const displayItem = state.liveQuote?.retailCents ?? p.itemCents;
    const displayShip = state.liveQuote?.shippingCents ?? p.shipCents;
    const appliedCoupon = state.liveQuote?.coupon || "";
    const memberSavingsTag = appliedCoupon === "ORACLE15"
      ? " · 15% Member Savings"
      : appliedCoupon === "FOLIO10"
        ? " · 10% Member Savings"
        : "";
    const isIosAppReferrer = detectIosAppStorefront();
    const isUs = p.country === "US";
    const shipText = (displayShip === 0
      ? (!isIosAppReferrer && p.unlocksFolio && !appliedCoupon ? "Free US Shipping · Full Folio Included" : "Free US Shipping")
      : `+${formatUsd(displayShip)} ${isUs ? "US" : "Intl"} Shipping`) + memberSavingsTag;

    for (const el of priceEls) el.textContent = formatUsd(displayItem);
    for (const el of shipEls) el.textContent = shipText;
  }

  function emitStoreEvent(name, data = {}, opts = {}) {
    try {
      window.PathfindrTelemetry?.track?.(name, {
        product: state.activeProduct,
        sky_source: state.skySource,
        preset: state.presetId,
        ...data,
      }, opts);
    } catch {}
  }

  let skyConfigEmitTimer = null;
  function emitSkyConfigured(reason) {
    clearTimeout(skyConfigEmitTimer);
    skyConfigEmitTimer = setTimeout(() => {
      emitStoreEvent("store_sky_configured", {
        reason,
        tier: state.printTier,
        use_exact_time: Boolean(state.useExactTime),
      }, { funnelStep: "configured_product" });
    }, 350);
  }

  function scheduleLiveQuote() {
    state.liveQuote = null;
    renderPricingUi();
    clearTimeout(quoteTimer);
    quoteTimer = setTimeout(async () => {
      const seq = ++quoteSeq;
      const t0 = performance.now ? performance.now() : Date.now();
      try {
        let body;
        if (state.activeProduct === "tarot") {
          body = { heavensProduct: "heavens_tarot", tarotEdition: state.tarot.editionId, country: state.tarot.country };
        } else if (state.activeProduct === "tee") {
          body = {
            heavensProduct: "heavens_tee",
            blankId: state.tee.blankId,
            shirtColor: state.tee.shirtColor,
            shirtSize: state.tee.shirtSize,
            country: state.tee.country,
          };
        } else {
          const fin = getPosterFinishSpec(state.poster.finishId);
          body = {
            heavensProduct: "heavens_poster",
            size: state.poster.size,
            deliveryFormat: fin.deliveryFormat,
            paperType: fin.paperType,
            frameColor: state.poster.frameColor,
            country: state.poster.country,
          };
        }
        const headers = { "Content-Type": "application/json" };
        const bearer = readOptionalSupabaseAccessToken();
        const memberCoupon = bearer ? getLocalMemberCoupon() : "";
        if (bearer) headers.Authorization = `Bearer ${bearer}`;
        const requestBody = memberCoupon ? { ...body, coupon: memberCoupon } : body;
        let res = await fetch("/api/prints?action=quote", {
          method: "POST",
          headers,
          body: JSON.stringify(requestBody),
        });
        // If member coupon is rejected (e.g. stale cache or expired token), gracefully retry without coupon
        if (!res.ok && memberCoupon && (res.status === 400 || res.status === 401 || res.status === 403)) {
          res = await fetch("/api/prints?action=quote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
        }
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        if (seq !== quoteSeq || !json) return;
        const retail = toFiniteNumberOrNull(json.item ?? json.retailCents ?? json.itemCents ?? json.priceCents);
        const ship = toFiniteNumberOrNull(json.shipping ?? json.shippingCents);
        if (retail !== null && ship !== null) {
          state.liveQuote = {
            retailCents: retail,
            shippingCents: ship,
            coupon: typeof json.coupon === "string" ? json.coupon : "",
            discountCents: toFiniteNumberOrNull(json.discount) ?? 0,
          };
          renderPricingUi();
          emitStoreEvent("store_quote_loaded", {
            total_cents: retail + ship,
            item_cents: retail,
            shipping_cents: ship,
            latency_ms: Math.round((performance.now ? performance.now() : Date.now()) - t0),
          }, { funnelStep: "viewed_quote" });
        }
      } catch {
        // Keep instant locked SSOT fallback pricing
      }
    }, 260);
  }

  // =========================================================================
  // REAL-TIME SKY + PRODUCT ARTWORK PIPELINE
  // =========================================================================
  let captureTimer = null;
  let artSeq = 0;

  async function refreshStageArtwork() {
    if (!state.trimmedPlateUrl || !state.merchModel) return;
    const seq = ++artSeq;

    const sw = TEE_COLOR_SWATCHES[state.tee.shirtColor] || TEE_COLOR_SWATCHES.pepper;
    const lightGarment = sw.inkPolarity === "light";

    const tarotPlateUrl = state.trimmedTarotPlateUrl || state.trimmedPlateUrl;

    const posterDims = getPosterPreviewDims(state.poster.size);
    // Generate high-resolution artwork matching exact aspect ratio of selected poster size (zero letterboxing!)
    const [tarotFrontUrl, posterArtUrl, teeBackCanvas] = await Promise.all([
      renderUnifiedPlateArtwork(tarotPlateUrl, state.merchModel, {
        width: 1400,
        height: 1960,
        variant: "tarot",
      }),
      renderUnifiedPlateArtwork(state.trimmedPlateUrl, state.merchModel, {
        width: posterDims.width,
        height: posterDims.height,
        variant: "poster",
      }),
      renderTeeBackArtworkCanvas(state.trimmedPlateUrl, state.merchModel, {
        lightGarment,
        inkColor: state.tee.inkColor,
        width: 1536,
        height: 2048,
      }),
    ]);

    const tarotBackUrl = renderTarotBackArtwork(state.merchModel, {
      width: 1400,
      height: 1960,
    });
    const teeFrontCanvas = renderEsotericMagicSquareCanvas(state.merchModel, {
      lightGround: lightGarment,
      inkColor: state.tee.inkColor,
      width: 1200,
      height: 1395,
      includeHeaderFooter: true,
      ornateVernier: true,
    });

    if (seq !== artSeq) return;

    state.tarotFrontUrl = tarotFrontUrl;
    state.tarotBackUrl = tarotBackUrl;
    state.posterArtUrl = posterArtUrl;

    await stage.updateArtwork({
      trimmedPlateUrl: state.trimmedPlateUrl,
      merchModel: state.merchModel,
      tarotFrontUrl,
      tarotBackUrl,
      posterArtUrl,
      teeBackCanvas,
      teeFrontCanvas,
    });

    renderMiniEphemerisAndSquare();
  }

  function scheduleStageCapture(delayMs = 110) {
    clearTimeout(captureTimer);
    captureTimer = setTimeout(async () => {
      try {
        const raw = engine.capturePosterDataUrl({
          width: 1280,
          height: 1600,
          preserveFocus: true,
          planetLabelScale: 1.0,
          skyLabelScale: 1.0,
        });
        const rawTarot = engine.capturePosterDataUrl({
          width: 1440,
          height: 1800,
          preserveFocus: true,
          planetLabelScale: 1.52,
          skyLabelScale: 1.24,
        });
        if (!raw) return;
        const [trimmedMain, trimmedTarot] = await Promise.all([
          trimCapturedPlateSafe(raw),
          rawTarot ? trimCapturedPlateSafe(rawTarot) : Promise.resolve(null),
        ]);
        state.trimmedPlateUrl = trimmedMain;
        state.trimmedTarotPlateUrl = trimmedTarot || trimmedMain;
        await refreshStageArtwork();
      } catch {
        // Ignore transient capture errors during rapid scrub
      }
    }, delayMs);
  }

  function syncScrubberDisplay() {
    const shownHm = state.useExactTime ? state.timeStr : "12:00";
    const mins = hmToMinutes(shownHm);
    if (scrubberEl && Number(scrubberEl.value) !== mins) {
      scrubberEl.value = String(mins);
    }
    if (exactTimeInputEl && exactTimeInputEl.value !== shownHm) {
      exactTimeInputEl.value = shownHm;
    }
    if (scrubberReadoutEl) {
      const tzLbl = state.skyState?.tzLabel || state.location.tzLabel || "UTC";
      scrubberReadoutEl.textContent = state.useExactTime ? tzLbl : `Noon · ${tzLbl}`;
    }
  }

  function updateSky({ captureDelayMs = 110 } = {}) {
    const loc = state.location;
    const safeDate = isValidCalendarDate(state.dateStr) ? state.dateStr : getLocalTodayDateStr();
    const safeHm = state.useExactTime && /^\d{2}:\d{2}/.test(state.timeStr) ? state.timeStr.slice(0, 5) : "12:00";
    const fullTime = `${safeHm}:00`;

    const tz = resolveTimezoneForDate(loc.ianaTz, safeDate, loc.lonDeg, fullTime);
    loc.tzOffsetStr = tz.tzOffsetStr;
    loc.tzLabel = tz.tzLabel;
    const skyState = computeSkyState(
      {
        latDeg: loc.latDeg,
        lonDeg: loc.lonDeg,
        dateStr: safeDate,
        timeStr: fullTime,
        tzOffsetStr: tz.tzOffsetStr,
      },
      catalogs
    );
    skyState.showSun = Boolean(
      skyState.sun && Number.isFinite(skyState.sun.altDeg) && skyState.sun.altDeg > -2.0
    );

    const birthChart = computeBirthChart(
      {
        latDeg: loc.latDeg,
        lonDeg: loc.lonDeg,
        dateStr: safeDate,
        timeStr: fullTime,
        tzOffsetStr: tz.tzOffsetStr,
        timeUnknown: !state.useExactTime,
      },
      catalogs
    );

    const posterCopy = formatPosterNatalCopy(birthChart);
    const birthLine = state.useExactTime
      ? `${formatPrettyDate(safeDate).toUpperCase()} · ${safeHm} ${tz.tzLabel} · ${loc.titleLocation}`
      : `${formatPrettyDate(safeDate).toUpperCase()} · ${loc.titleLocation}`;

    skyState.locationName = loc.locationName;
    skyState.titleLocation = loc.titleLocation;
    skyState.dateStr = safeDate;
    skyState.timeStr = fullTime;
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

    const cleanName = String(state.customName || "").trim();
    const cleanTitle = String(state.customTitle || "").trim();
    skyState.customLeftTitle = cleanTitle
      ? cleanTitle.toUpperCase().slice(0, 38)
      : (cleanName ? `${cleanName.toUpperCase()} · SKY OVER ${loc.titleLocation}`.slice(0, 38) : null);

    state.skyState = skyState;
    state.birthChart = birthChart;
    const effectiveMerchTier = state.printTier === "saved"
      ? (state.savedStyleSnapshot?.showCompass ? "work" : "spotlight")
      : state.printTier;
    state.merchModel = buildUnifiedMerchModel({
      birthChart,
      skyState,
      skyMode: getActiveSkyModeForMerch(),
      printTier: effectiveMerchTier,
      dateStr: safeDate,
      timeStr: safeHm,
      useExactTime: state.useExactTime,
      timeUnknown: !state.useExactTime,
      location: loc,
      customName: cleanName,
      customTitle: cleanTitle,
      presetId: state.presetId,
    });

    // Compute relevant constellations holding the user's Sun, Moon, Rising & planets for Spotlight / The Work
    const relCodes = [];
    const pushRelEntity = (eid) => {
      const c = conByEntity.get(eid);
      if (c?.iauCode && !relCodes.includes(c.iauCode) && relCodes.length < 6) {
        relCodes.push(c.iauCode);
      }
    };
    for (const eid of birthChart?.bigThreeEntityIds || []) pushRelEntity(eid);
    for (const eid of birthChart?.allNatalConEntityIds || []) pushRelEntity(eid);
    state.relevantConstellations = relCodes;

    if (!state.userTouchedFocus && state.printTier !== "saved" && (state.printTier === "spotlight" || state.printTier === "work")) {
      applyFocusedTokens(relCodes);
    } else {
      renderFocusedRow();
    }

    engine.setSkyState(skyState);
    engine.renderOnce?.();
    renderLiveCompassOverlay();

    syncScrubberDisplay();
    renderMiniEphemerisAndSquare();

    if (skyStatusEl) {
      const timeDesc = state.useExactTime ? `${safeHm} ${tz.tzLabel}` : "Solar Noon";
      skyStatusEl.textContent = `${formatPrettyDate(safeDate)} · ${timeDesc} · ${loc.label}`;
    }

    scheduleStageCapture(captureDelayMs);
  }

  // =========================================================================
  // CONSTELLATION FOCUS ON LIVE SKY DISC
  // =========================================================================
  function syncFocusFromEngine() {
    const codes = [];
    for (const idx of engine.focus.selected) {
      const c = conByEntity.get(idx);
      if (c?.iauCode) codes.push(c.iauCode);
      if (codes.length >= MAX_FOCUSED_CONSTELLATIONS) break;
    }
    state.focusedConstellations = codes;
    renderFocusedRow();
  }

  function applyFocusedTokens(tokens) {
    engine.focus.clear();
    const list = normalizeFocusedConstellations(tokens);
    const indices = [];
    for (const tok of list) {
      const c = conByToken.get(String(tok).toLowerCase());
      if (c && Number.isInteger(c.entityIndex) && !indices.includes(c.entityIndex)) {
        indices.push(c.entityIndex);
        if (indices.length >= MAX_FOCUSED_CONSTELLATIONS) break;
      }
    }
    if (indices.length) engine.focus.selectMany(indices);
    engine.snapFocus();
    engine.renderOnce?.();
    syncFocusFromEngine();
  }

  function renderFocusedRow() {
    if (!skyFocusRowEl) return;
    skyFocusRowEl.textContent = "";

    if (state.printTier === "clean") {
      const hint = document.createElement("span");
      hint.className = "pf-sky-focus-hint";
      hint.textContent = "Clean plate active — switch to Spotlight or The Work to highlight constellations";
      skyFocusRowEl.appendChild(hint);
      return;
    }

    // Show all relevant date constellations + any extra user-clicked constellations as 1-click ticks!
    const allCodes = [];
    for (const c of state.relevantConstellations) {
      if (!allCodes.includes(c)) allCodes.push(c);
    }
    for (const c of state.focusedConstellations) {
      if (!allCodes.includes(c)) allCodes.push(c);
    }

    if (!allCodes.length) {
      const hint = document.createElement("span");
      hint.className = "pf-sky-focus-hint";
      hint.textContent = "Click any constellation on the sky map to highlight it";
      skyFocusRowEl.appendChild(hint);
      return;
    }

    const activeSet = new Set(state.focusedConstellations.map((c) => c.toLowerCase()));
    for (const code of allCodes) {
      const con = conByToken.get(code.toLowerCase());
      if (!con) continue;
      const isOn = activeSet.has(code.toLowerCase());
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pf-focus-link${isOn ? "" : " pf-focus-link--off"}`;
      btn.setAttribute("aria-pressed", String(isOn));
      btn.textContent = isOn ? `✓ ${con.name}` : `+ ${con.name}`;
      btn.title = isOn ? `Click to untick ${con.name}` : `Click to highlight ${con.name}`;
      btn.addEventListener("click", () => {
        state.userTouchedFocus = true;
        engine.focus.toggle(con.entityIndex, true);
        engine.snapFocus();
        engine.renderOnce?.();
        syncFocusFromEngine();
        scheduleStageCapture(80);
      });
      skyFocusRowEl.appendChild(btn);
    }

    if (state.focusedConstellations.length > 0) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "pf-focus-link pf-focus-link--clear";
      clearBtn.textContent = "Clear All";
      clearBtn.title = "Clear all highlighted constellations";
      clearBtn.addEventListener("click", () => {
        state.userTouchedFocus = true;
        applyFocusedTokens([]);
        scheduleStageCapture(80);
      });
      skyFocusRowEl.appendChild(clearBtn);
    }

    if (state.userTouchedFocus && state.relevantConstellations.length) {
      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "pf-focus-link pf-focus-link--clear";
      resetBtn.textContent = "Reset";
      resetBtn.addEventListener("click", () => {
        state.userTouchedFocus = false;
        applyFocusedTokens(state.relevantConstellations);
        scheduleStageCapture(80);
      });
      skyFocusRowEl.appendChild(resetBtn);
    }
  }

  skyCanvasEl.addEventListener("click", (e) => {
    const hit = engine.pickAtClientPoint?.(e.clientX, e.clientY);
    if (!hit || !Number.isInteger(hit.entityIndex) || hit.entityIndex < 1 || hit.entityIndex > 88) return;
    if (!engine.focus.selected.has(hit.entityIndex) && engine.focus.selected.size >= MAX_FOCUSED_CONSTELLATIONS) return;
    if (state.printTier === "clean") {
      state.printTier = "spotlight";
      state.skyVeil = "stars";
      if (state.merchModel) {
        state.merchModel = { ...state.merchModel, printTier: "spotlight" };
      }
      engine.setSkyVeilMode?.("stars", { immediate: true });
      engine.setGuidedConstellationVeil?.("spotlight");
      syncTierUi();
    }
    state.userTouchedFocus = true;
    engine.focus.toggle(hit.entityIndex, true);
    engine.snapFocus();
    engine.renderOnce?.();
    syncFocusFromEngine();
    scheduleStageCapture(80);
  });

  // =========================================================================
  // THEME & 3-TIER PRINT STYLE CONTROLS (CLEAN PLATE · SPOTLIGHT · THE WORK)
  // =========================================================================
  const TIER_META = Object.freeze({
    saved: {
      veil: "figures",
      guided: "off",
      hint: "Exact view & constellation styling preserved as saved from the Map of the Heavens.",
    },
    clean: {
      veil: "stars",
      guided: "off",
      hint: "Clean plate: crisp stars, zenith, pole star, ecliptic & visible planets.",
    },
    spotlight: {
      veil: "stars",
      guided: "spotlight",
      hint: "Clean plate + relevant constellations illuminated with vector engraving — tick or Clear All below.",
    },
    work: {
      veil: "veiled",
      guided: "off",
      hint: "Full atlas plate + Brass Celestial Compass, planetary rings & aspect arcs.",
    },
  });

  function syncTierUi() {
    if (tierSavedBtn) {
      tierSavedBtn.hidden = !state.savedStyleSnapshot;
    }
    for (const btn of tierBtns) {
      const active = btn.dataset.printTier === state.printTier;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    if (tierHintEl) {
      if (state.printTier === "saved" && state.savedStyleSnapshot?.label) {
        tierHintEl.textContent = `Preserved exact saved view: ${state.savedStyleSnapshot.label}.`;
      } else {
        tierHintEl.textContent = TIER_META[state.printTier]?.hint || "";
      }
    }
  }

  function setPrintTier(tierId, { skipCapture = false } = {}) {
    const next = (tierId === "saved" && state.savedStyleSnapshot)
      ? "saved"
      : (TIER_META[tierId] && tierId !== "saved" ? tierId : "spotlight");
    state.printTier = next;

    let veilToApply = TIER_META[next].veil;
    let guidedToApply = TIER_META[next].guided;
    let merchTier = next;

    if (next === "saved" && state.savedStyleSnapshot) {
      const snap = state.savedStyleSnapshot;
      veilToApply = snap.skyVeil || "figures";
      guidedToApply = snap.guidedVeil || "off";
      merchTier = snap.showCompass ? "work" : "spotlight";
      state.skyVeil = veilToApply;
      state.userTouchedFocus = true;
      applyFocusedTokens(snap.focusedConstellations || []);
    } else {
      state.skyVeil = veilToApply;
      if (next === "clean") {
        engine.focus.clear();
        engine.snapFocus();
        syncFocusFromEngine();
      } else if (!state.userTouchedFocus && state.relevantConstellations.length) {
        applyFocusedTokens(state.relevantConstellations);
      } else {
        renderFocusedRow();
      }
    }

    syncTierUi();

    if (state.merchModel) {
      state.merchModel = { ...state.merchModel, printTier: merchTier };
    }

    engine.setSkyVeilMode?.(veilToApply, { immediate: true });
    engine.setGuidedConstellationVeil?.(guidedToApply);
    engine.renderOnce?.();
    renderLiveCompassOverlay();
    if (!skipCapture) scheduleStageCapture(80);
  }

  function setPreset(presetId) {
    state.presetId = normalizePlateTheme(presetId, DEFAULT_PLATE_THEME);
    document.body.dataset.preset = state.presetId;
    document.body.classList.toggle("pf-theme-sun", state.presetId === "ARCHIVAL_SUN");
    const themeSpec = PLATE_THEMES[state.presetId];
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && themeSpec?.backdropHex) metaTheme.setAttribute("content", themeSpec.backdropHex);

    for (const btn of themeDotBtns) {
      const active = btn.dataset.artPreset === state.presetId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }

    engine.setPreset(state.presetId, { immediate: true });
    engine.renderOnce?.();
    renderLiveCompassOverlay();
    stage.setThemePreset?.(state.presetId);
    if (state.merchModel) {
      state.merchModel = {
        ...state.merchModel,
        presetId: state.presetId,
        theme: PLATE_THEMES[state.presetId] || PLATE_THEMES[DEFAULT_PLATE_THEME],
      };
    }
    renderMiniEphemerisAndSquare();
    scheduleStageCapture(75);
  }

  function setVeil(veilId) {
    const v = normalizeSkyVeil(veilId, DEFAULT_SKY_VEIL);
    if (v === "stars") return setPrintTier("clean");
    if (v === "focus") return setPrintTier("spotlight");
    return setPrintTier("work");
  }

  for (const btn of themeDotBtns) {
    btn.addEventListener("click", () => {
      setPreset(btn.dataset.artPreset);
      emitSkyConfigured("theme");
    });
  }
  for (const btn of tierBtns) {
    btn.addEventListener("click", () => {
      state.userTouchedFocus = false;
      setPrintTier(btn.dataset.printTier);
      emitSkyConfigured("tier");
    });
  }

  function detectIosAppStorefront() {
    if (typeof window === "undefined") return false;
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("platform") === "ios" || sp.get("app") === "ios") {
        sessionStorage.setItem("pf_ios_app_storefront", "1");
        return true;
      }
      return sessionStorage.getItem("pf_ios_app_storefront") === "1";
    } catch {
      return false;
    }
  }

  // Apply Apple 3.1.1 / 2.3.10 / 3.1.3(e) walled-garden rules when opened from the iOS app popover:
  // 1) Never sell a digital-only $1 Custom Date Unlock via Stripe inside the iOS popover (allow free custom date entry for physical prints).
  // 2) Hide Atlas ↗ (/heavens/) web escape hatch so reviewers stay inside physical storefront.
  // 3) Use clean "Easy Checkout · Apple Pay & Card" copy (no Google Pay or processor jargon).
  function applyIosStorefrontCompliance() {
    if (!detectIosAppStorefront()) return;
    state.customDateUnlocked = true;
    for (const a of document.querySelectorAll('a[href="/heavens/"], a[href^="/heavens/?"], a[href="/game"], a[href="/game/"]')) {
      a.hidden = true;
      a.setAttribute("aria-hidden", "true");
    }
    for (const brandLink of document.querySelectorAll('a.pf-s3-brand[href="/"]')) {
      brandLink.removeAttribute("href");
      brandLink.setAttribute("aria-disabled", "true");
      brandLink.style.pointerEvents = "none";
    }
    for (const el of document.querySelectorAll(".pf-trust-line")) {
      el.textContent = "Easy Checkout \u00b7 Apple Pay & Card";
      el.classList.add("is-ios-hydrated");
    }
    const secureSpan = document.querySelector(".pf-stripe-secure span");
    if (secureSpan) {
      secureSpan.textContent = "Pathfindr \u00b7 Easy Checkout";
      secureSpan.classList.add("is-ios-hydrated");
    }
  }

  // =========================================================================
  // SKY SOURCE MODES: TONIGHT | MY BIRTH | CURATED | CUSTOM
  // =========================================================================
  function syncCustomLockBadge() {
    if (customLockEl) {
      const isIos = detectIosAppStorefront();
      if (isIos) {
        customLockEl.textContent = "";
      } else {
        customLockEl.textContent = state.customDateUnlocked ? "✦" : `· ${formatUsd(CUSTOM_DATE_UNLOCK_CENTS)}`;
      }
    }
  }

  function applySavedBirthProfile(profile) {
    if (!profile || !profile.dateStr) return;
    state.dateStr = profile.dateStr;
    state.useExactTime = !profile.timeUnknown;
    state.timeStr = profile.timeUnknown ? "12:00" : String(profile.timeStr || "12:00").slice(0, 5);
    if (profile.firstName && !state.customName) {
      state.customName = profile.firstName;
      if (nameInputEl) nameInputEl.value = state.customName;
    }
    if (toFiniteNumberOrNull(profile.latDeg) !== null && toFiniteNumberOrNull(profile.lonDeg) !== null) {
      state.location = {
        label: profile.label || `${profile.latDeg.toFixed(2)}°, ${profile.lonDeg.toFixed(2)}°`,
        locationName: profile.locationName || String(profile.label || "").toUpperCase(),
        titleLocation: profile.titleLocation || String(profile.label || "").split(",")[0].toUpperCase(),
        latDeg: profile.latDeg,
        lonDeg: profile.lonDeg,
        ianaTz: profile.ianaTz || inferIanaTzForCoords(profile.latDeg, profile.lonDeg),
        tzOffsetStr: profile.tzOffsetStr || "+00:00",
        tzLabel: profile.tzLabel || "UTC",
      };
      if (locationInputEl) locationInputEl.value = state.location.label;
    }
    updateSky({ captureDelayMs: 75 });
  }

  function renderSourceDetail() {
    if (!sourceDetailEl) return;
    sourceDetailEl.textContent = "";

    for (const btn of sourceBtns) {
      const active = btn.dataset.skySource === state.skySource;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    syncCustomLockBadge();
    const savedList = loadAppSavedSkies();
    if (savedCountEl) {
      savedCountEl.textContent = savedList.length > 0 ? `(${savedList.length})` : "";
    }

    if (state.skySource === "tonight") {
      const note = document.createElement("span");
      note.className = "pf-source-note";
      note.textContent = "Tonight's live sky — glide the time rail above to watch constellations rotate.";
      sourceDetailEl.appendChild(note);
      return;
    }

    if (state.skySource === "birth") {
      const savedCharts = loadSavedBirthCharts();
      const localProfile = loadLocalBirthProfile();
      const charts = savedCharts.length ? savedCharts : (localProfile && !localProfile.isSample ? [localProfile] : []);

      if (charts.length > 0) {
        const label = document.createElement("span");
        label.className = "pf-source-note";
        label.textContent = "Imported:";
        sourceDetailEl.appendChild(label);

        for (const ch of charts.slice(0, 3)) {
          const btn = document.createElement("button");
          btn.type = "button";
          const isCurrent = ch.dateStr === state.dateStr;
          btn.className = `pf-hairline-btn${isCurrent ? " is-active" : ""}`;
          btn.textContent = ch.firstName ? `${ch.firstName} (${formatPrettyDate(ch.dateStr)})` : formatPrettyDate(ch.dateStr);
          btn.addEventListener("click", () => {
            applySavedBirthProfile(ch);
            renderSourceDetail();
          });
          sourceDetailEl.appendChild(btn);
        }
        return;
      }

      // Clean inline 1-line Birth Sky inscriber (free!) + 1-click Atlas import link
      const row = document.createElement("div");
      row.className = "pf-inline-date-row";

      const dateLbl = document.createElement("label");
      dateLbl.className = "pf-sr-only";
      dateLbl.htmlFor = "pf-birth-date-input";
      dateLbl.textContent = "Your birth date";

      const dateIn = document.createElement("input");
      dateIn.type = "date";
      dateIn.id = "pf-birth-date-input";
      dateIn.name = "birthDate";
      dateIn.className = "pf-ledger-input";
      dateIn.value = state.dateStr;

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "pf-hairline-btn is-active";
      saveBtn.textContent = "Set Birth Sky";
      saveBtn.addEventListener("click", () => {
        if (!dateIn.value) return;
        const saved = saveLocalBirthProfile({
          firstName: state.customName || "",
          dateStr: dateIn.value,
          timeStr: `${state.timeStr}:00`,
          timeUnknown: !state.useExactTime,
          label: state.location.label,
          locationName: state.location.locationName,
          titleLocation: state.location.titleLocation,
          latDeg: state.location.latDeg,
          lonDeg: state.location.lonDeg,
          ianaTz: state.location.ianaTz,
          tzOffsetStr: state.location.tzOffsetStr,
          tzLabel: state.location.tzLabel,
          isSample: false,
        });
        state.dateStr = dateIn.value;
        if (saved) applySavedBirthProfile(saved);
        else updateSky({ captureDelayMs: 75 });
        renderSourceDetail();
      });

      row.appendChild(dateLbl);
      row.appendChild(dateIn);
      row.appendChild(saveBtn);
      if (!detectIosAppStorefront()) {
        const atlasLink = document.createElement("a");
        atlasLink.href = "/heavens/";
        atlasLink.className = "pf-s3-quiet-link";
        atlasLink.textContent = "Atlas ↗";
        row.appendChild(atlasLink);
      }
      sourceDetailEl.appendChild(row);
      return;
    }

    if (state.skySource === "saved" || state.skySource === "curated") {
      const saved = loadAppSavedSkies();
      const maxSlots = hasLocalFolioEntitlement() ? 12 : MAX_FREE_SAVED_SKIES;
      if (saved.length > 0) {
        for (const mom of saved.slice(0, maxSlots)) {
          const wrap = document.createElement("span");
          wrap.className = "pf-saved-item-wrap";
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "pf-hairline-btn";
          const shortDate = mom.dateStr ? formatPrettyDate(mom.dateStr) : (mom.timestampIso ? formatPrettyDate(mom.timestampIso.slice(0, 10)) : "");
          btn.textContent = mom.title || `${mom.locationLabel || "Saved Sky"}${shortDate ? ` · ${shortDate}` : ""}`;
          btn.title = "Load this exact saved view from the Map of the Heavens";
          btn.addEventListener("click", () => {
            const lat = toFiniteNumberOrNull(mom.latDeg);
            const lon = toFiniteNumberOrNull(mom.lonDeg);
            let targetIanaTz = mom.ianaTz || state.location.ianaTz;
            if (lat !== null && lon !== null) {
              const lbl = mom.locationLabel || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
              targetIanaTz = mom.ianaTz || inferIanaTzForCoords(lat, lon);
              state.location = {
                label: lbl,
                locationName: lbl.toUpperCase(),
                titleLocation: lbl.split(",")[0].trim().toUpperCase(),
                latDeg: lat,
                lonDeg: lon,
                ianaTz: targetIanaTz,
                tzOffsetStr: "+00:00",
                tzLabel: "UTC",
              };
              if (locationInputEl) locationInputEl.value = state.location.label;
            }
            state.useExactTime = mom.exactTime !== false;
            if (mom.dateStr && isValidCalendarDate(mom.dateStr)) {
              state.dateStr = mom.dateStr;
              if (mom.timeStr && /^\d{2}:\d{2}/.test(mom.timeStr)) {
                state.timeStr = mom.timeStr.slice(0, 5);
              } else if (!state.useExactTime) {
                state.timeStr = "12:00";
              }
            } else if (mom.timestampIso) {
              const dt = new Date(mom.timestampIso);
              if (!Number.isNaN(dt.getTime())) {
                try {
                  const fmt = new Intl.DateTimeFormat("en-CA", {
                    timeZone: targetIanaTz || "UTC",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });
                  const parts = Object.fromEntries(fmt.formatToParts(dt).map((p) => [p.type, p.value]));
                  const hh = parts.hour === "24" ? "00" : parts.hour;
                  const candidateDate = `${parts.year}-${parts.month}-${parts.day}`;
                  if (isValidCalendarDate(candidateDate)) state.dateStr = candidateDate;
                  if (state.useExactTime && /^\d{2}$/.test(hh) && /^\d{2}$/.test(parts.minute)) {
                    state.timeStr = `${hh}:${parts.minute}`;
                  } else if (!state.useExactTime) {
                    state.timeStr = "12:00";
                  }
                } catch {
                  state.dateStr = dt.toISOString().slice(0, 10);
                }
              }
            }
            if (mom.presetId) setPreset(mom.presetId);
            const savedVeilRaw = String(mom.skyVeil || "figures").toLowerCase();
            const savedVeil = ["figures", "veiled", "stars", "focus"].includes(savedVeilRaw) ? savedVeilRaw : "figures";
            const savedFocus = Array.isArray(mom.focusedConstellations) ? [...mom.focusedConstellations] : [];
            state.savedStyleSnapshot = {
              label: mom.title || mom.locationLabel || "Saved Sky",
              skyVeil: savedVeil,
              guidedVeil: (savedVeil === "focus" || (savedVeil === "stars" && savedFocus.length > 0)) ? "spotlight" : "off",
              focusedConstellations: savedFocus,
              showCompass: mom.printTier === "work",
              savedMode: mom.mode === "birth" ? "birth" : "local",
            };
            setPrintTier("saved", { skipCapture: true });
            updateSky({ captureDelayMs: 65 });
          });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "pf-saved-del-btn";
          delBtn.textContent = "×";
          delBtn.setAttribute("aria-label", `Remove ${mom.title || "saved sky"}`);
          delBtn.title = "Remove saved sky";
          delBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const remaining = loadAppSavedSkies().filter((item) => item.id !== mom.id);
            persistAppSavedSkies(remaining);
            renderSourceDetail();
          });

          wrap.append(btn, delBtn);
          sourceDetailEl.appendChild(wrap);
        }
      } else {
        const note = document.createElement("span");
        note.className = "pf-source-note";
        note.textContent = "Save up to 5 skies free in the Atlas or right here:";
        sourceDetailEl.appendChild(note);
        for (const m of CURATED_MOMENTS.slice(0, 2)) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `pf-hairline-btn${m.id === state.curatedId ? " is-active" : ""}`;
          btn.textContent = m.label;
          btn.addEventListener("click", () => {
            state.curatedId = m.id;
            state.dateStr = m.dateStr;
            state.timeStr = m.timeStr;
            state.useExactTime = m.useExactTime;
            renderSourceDetail();
            updateSky({ captureDelayMs: 75 });
          });
          sourceDetailEl.appendChild(btn);
        }
      }

      if (saved.length < maxSlots) {
        const saveHereBtn = document.createElement("button");
        saveHereBtn.type = "button";
        saveHereBtn.className = "pf-hairline-btn is-active";
        saveHereBtn.textContent = hasLocalFolioEntitlement()
          ? `+ Save Sky (${saved.length})`
          : `+ Save Sky (${saved.length}/${MAX_FREE_SAVED_SKIES})`;
        saveHereBtn.addEventListener("click", () => {
          const cur = loadAppSavedSkies();
          if (cur.length >= maxSlots) return;
          const hmForSave = state.useExactTime ? state.timeStr : "12:00";
          const tz = resolveTimezoneForDate(
            state.location.ianaTz,
            state.dateStr,
            state.location.lonDeg,
            `${hmForSave}:00`
          );
          const effectiveTier = state.printTier === "saved"
            ? (state.savedStyleSnapshot?.showCompass ? "work" : "saved")
            : state.printTier;
          const entry = {
            id: `moment_${Date.now()}`,
            title: `${state.location.titleLocation} · ${formatPrettyDate(state.dateStr)} ${hmForSave}`,
            savedAtIso: new Date().toISOString(),
            timestampIso: localWallToUtcIso(state.dateStr, hmForSave, tz.tzOffsetStr),
            dateStr: state.dateStr,
            timeStr: hmForSave,
            exactTime: state.useExactTime,
            mode: state.skySource === "birth" ? "birth" : "local",
            locationLabel: state.location.label,
            latDeg: state.location.latDeg,
            lonDeg: state.location.lonDeg,
            ianaTz: state.location.ianaTz,
            presetId: state.presetId,
            skyVeil: state.skyVeil,
            printTier: effectiveTier,
            focusedConstellations: [...state.focusedConstellations],
          };
          persistAppSavedSkies([entry, ...cur]);
          renderSourceDetail();
        });
        sourceDetailEl.appendChild(saveHereBtn);
      } else {
        const fullNote = document.createElement("span");
        fullNote.className = "pf-source-note";
        fullNote.textContent = hasLocalFolioEntitlement()
          ? `${maxSlots}/${maxSlots} saved — tap × to free a slot.`
          : `${MAX_FREE_SAVED_SKIES}/${MAX_FREE_SAVED_SKIES} free slots full — tap × to replace one.`;
        sourceDetailEl.appendChild(fullNote);
      }
      return;
    }

    // Custom Date Mode — enforce unlock gate on Web; free for physical customization inside iOS popover (Apple 3.1.1)
    if (!state.customDateUnlocked && !detectIosAppStorefront()) {
      const customPriceLabel = formatUsd(CUSTOM_DATE_UNLOCK_CENTS);
      const msg = document.createElement("span");
      msg.className = "pf-source-note";
      msg.textContent = `Unlock any historical date & time for ${customPriceLabel}.`;
      const unlockBtn = document.createElement("button");
      unlockBtn.type = "button";
      unlockBtn.className = "pf-hairline-btn is-active";
      unlockBtn.textContent = `Unlock · ${customPriceLabel} →`;
      unlockBtn.addEventListener("click", () => openCustomDateUnlockModal());
      sourceDetailEl.append(msg, unlockBtn);
      return;
    }

    // Custom Date Mode (unlocked!)
    const row = document.createElement("div");
    row.className = "pf-inline-date-row";

    const dateLbl = document.createElement("label");
    dateLbl.className = "pf-sr-only";
    dateLbl.htmlFor = "pf-custom-date-input";
    dateLbl.textContent = "Custom date in history";

    const dateIn = document.createElement("input");
    dateIn.type = "date";
    dateIn.id = "pf-custom-date-input";
    dateIn.name = "customDate";
    dateIn.className = "pf-ledger-input";
    dateIn.value = state.dateStr;
    dateIn.addEventListener("change", () => {
      if (!dateIn.value) return;
      state.dateStr = dateIn.value;
      updateSky({ captureDelayMs: 80 });
    });

    const timeLbl = document.createElement("label");
    timeLbl.className = "pf-sr-only";
    timeLbl.htmlFor = "pf-custom-time-input";
    timeLbl.textContent = "Custom local time";

    const timeIn = document.createElement("input");
    timeIn.type = "time";
    timeIn.id = "pf-custom-time-input";
    timeIn.name = "customTime";
    timeIn.className = "pf-ledger-input";
    timeIn.value = state.timeStr;
    timeIn.addEventListener("change", () => {
      if (!timeIn.value) return;
      state.timeStr = timeIn.value.slice(0, 5);
      state.useExactTime = true;
      updateSky({ captureDelayMs: 80 });
    });

    const unlockedTag = document.createElement("span");
    unlockedTag.className = "pf-source-note";
    unlockedTag.textContent = "Unlocked";

    row.appendChild(dateLbl);
    row.appendChild(dateIn);
    row.appendChild(timeLbl);
    row.appendChild(timeIn);
    row.appendChild(unlockedTag);
    sourceDetailEl.appendChild(row);
  }

  function selectSkySource(nextSource) {
    if (nextSource === "custom" && !state.customDateUnlocked) {
      openCustomDateUnlockModal();
      return;
    }
    state.skySource = nextSource;

    if (nextSource === "tonight") {
      state.dateStr = getLocalTodayDateStr();
      state.timeStr = "21:00";
      state.useExactTime = true;
      updateSky({ captureDelayMs: 75 });
    } else if (nextSource === "birth") {
      const savedCharts = loadSavedBirthCharts();
      const localProfile = loadLocalBirthProfile();
      const best = savedCharts[0] || (localProfile && !localProfile.isSample ? localProfile : null);
      if (best) {
        applySavedBirthProfile(best);
      } else {
        updateSky({ captureDelayMs: 75 });
      }
    } else if (nextSource === "saved" || nextSource === "curated") {
      const saved = loadAppSavedSkies();
      if (!saved.length) {
        const m = CURATED_MOMENTS.find((c) => c.id === state.curatedId) || CURATED_MOMENTS[0];
        state.dateStr = m.dateStr;
        state.timeStr = m.timeStr;
        state.useExactTime = m.useExactTime;
        updateSky({ captureDelayMs: 75 });
      }
    } else if (nextSource === "custom") {
      updateSky({ captureDelayMs: 75 });
    }

    renderSourceDetail();
  }

  for (const btn of sourceBtns) {
    btn.addEventListener("click", () => {
      selectSkySource(btn.dataset.skySource);
      emitSkyConfigured("sky_source");
    });
  }

  // Synth Time Scrubber (1-minute resolution!) + Direct Exact-Minute Typing
  scrubberEl?.addEventListener("input", () => {
    state.timeStr = minutesToHm(scrubberEl.value);
    state.useExactTime = true;
    updateSky({ captureDelayMs: 115 });
    emitSkyConfigured("time_scrubber");
  });

  exactTimeInputEl?.addEventListener("change", () => {
    const val = String(exactTimeInputEl.value || "").slice(0, 5);
    if (!/^\d{2}:\d{2}$/.test(val)) return;
    state.timeStr = val;
    state.useExactTime = true;
    updateSky({ captureDelayMs: 75 });
  });

  scrubberNowBtn?.addEventListener("click", () => {
    state.timeStr = getCurrentTimeHm1();
    state.useExactTime = true;
    if (state.skySource === "tonight") {
      state.dateStr = getLocalTodayDateStr();
    }
    updateSky({ captureDelayMs: 75 });
  });

  // City & Optional Inscription hairline inputs
  if (locationInputEl) locationInputEl.value = state.location.label;
  if (nameInputEl) nameInputEl.value = state.customName;

  if (locationInputEl && locationResultsEl) {
    attachWorldLocationPicker({
      inputEl: locationInputEl,
      resultsEl: locationResultsEl,
      showMapCue: false,
      getDateStr: () => state.dateStr,
      onSelect: (loc) => {
        state.location = loc;
        updateSky({ captureDelayMs: 85 });
      },
    });
  }

  let nameTimer = null;
  nameInputEl?.addEventListener("input", () => {
    state.customName = nameInputEl.value.trim().slice(0, 28);
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => updateSky({ captureDelayMs: 120 }), 160);
  });

  // =========================================================================
  // CENTER STAGE VIEW BAR & RIGHT COLUMN PRODUCT OPTIONS
  // =========================================================================
  function renderStageBar() {
    if (!stageBarEl) return;
    stageBarEl.textContent = "";

    const addBtn = (label, active, onClick) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pf-hairline-btn${active ? " is-active" : ""}`;
      btn.setAttribute("aria-pressed", String(active));
      btn.textContent = label;
      btn.addEventListener("click", onClick);
      stageBarEl.appendChild(btn);
    };
    const addSep = () => {
      const sep = document.createElement("span");
      sep.className = "pf-stage-bar-sep";
      sep.setAttribute("aria-hidden", "true");
      stageBarEl.appendChild(sep);
    };

    const addZoomControls = () => {
      addBtn("−", false, () => stage.zoomOut?.());
      const pct = document.createElement("button");
      pct.type = "button";
      pct.className = "pf-hairline-btn pf-zoom-readout";
      pct.textContent = `${Math.round((stage.getZoom?.() || 1) * 100)}%`;
      pct.title = "Reset zoom to 100%";
      pct.addEventListener("click", () => stage.resetZoom?.());
      zoomReadoutEl = pct;
      stageBarEl.appendChild(pct);
      addBtn("+", false, () => stage.zoomIn?.());
    };

    if (state.activeProduct === "tee") {
      addBtn("Back · Sky & Ephemeris", state.tee.viewSide === "back", () => {
        state.tee.viewSide = "back";
        stage.setTeeView("back");
        renderStageBar();
      });
      addBtn("Front · Magic Square", state.tee.viewSide === "front", () => {
        state.tee.viewSide = "front";
        stage.setTeeView("front");
        renderStageBar();
      });
      addSep();
      addZoomControls();
      addSep();
      addBtn("1:1 Print Art ↗", false, () => openDetailModal("tee"));
      return;
    }

    if (state.activeProduct === "tarot") {
      const views = [
        ["front", "Front · Sky"],
        ["back", "Back · Square"],
        ["duo", "Duo"],
        ["video", "Foil Video"],
      ];
      for (const [id, label] of views) {
        addBtn(label, state.tarot.viewMode === id, () => {
          state.tarot.viewMode = id;
          stage.setTarotView(id);
          renderStageBar();
        });
      }
      if (state.tarot.viewMode !== "video") {
        addSep();
        addZoomControls();
        addSep();
        addBtn("1:1 Card Art ↗", false, () => openDetailModal("tarot"));
      }
      return;
    }

    const fin = getPosterFinishSpec(state.poster.finishId);
    const sz = HEAVENS_POSTER_SIZES[state.poster.size];
    addBtn("Print Close-Up", state.poster.viewMode !== "wall", () => {
      state.poster.viewMode = "plate";
      stage.setPosterOptions({ viewMode: "plate" });
      renderStageBar();
    });
    addBtn(`On Wall · ${sz?.shortLabel || state.poster.size}`, state.poster.viewMode === "wall", () => {
      state.poster.viewMode = "wall";
      stage.setPosterOptions({ viewMode: "wall" });
      renderStageBar();
    });
    addSep();
    addZoomControls();
    addSep();
    addBtn("1:1 Print Art ↗", false, () => openDetailModal("poster"));
  }

  function buildCountryRow(tabId, currentCountry, onChange) {
    const row = document.createElement("div");
    row.className = "pf-country-row";
    const selectId = `pf-ship-country-${tabId}`;
    const lbl = document.createElement("label");
    lbl.className = "pf-kicker";
    lbl.htmlFor = selectId;
    lbl.textContent = "Ship To";
    const sel = document.createElement("select");
    sel.id = selectId;
    sel.name = "country";
    sel.className = "pf-ledger-select";
    for (const code of SUPPORTED_COUNTRIES) {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = `${COUNTRY_NAMES[code] || code} (${code})`;
      if (code === currentCountry) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => onChange(sel.value || "US"));
    row.appendChild(lbl);
    row.appendChild(sel);
    return row;
  }

  function renderMiniEphemerisAndSquare() {
    const m = state.merchModel;
    if (!m) return;
    const triadEl = document.getElementById("pf-mini-triad");
    const subEl = document.getElementById("pf-mini-sub");
    if (triadEl) {
      triadEl.textContent = state.activeProduct === "tee"
        ? "Constellation Vector Sanctum"
        : "4×4 Magic Square · Constellation Art";
    }
    if (subEl) {
      subEl.textContent = `${m.ephemerisTitle} · ${m.dateTimeLine}`;
    }

    const msqMini = document.getElementById("pf-mini-msq-canvas");
    const msqMiniBtn = document.getElementById("pf-mini-msq-btn");
    if (msqMini) {
      const sw = TEE_COLOR_SWATCHES[state.tee.shirtColor] || TEE_COLOR_SWATCHES.pepper;
      const isLightTheme = document.body.dataset.preset === "ARCHIVAL_SUN";
      if (msqMiniBtn && state.activeProduct === "tee") {
        msqMiniBtn.style.background = sw.bg || "#252422";
      }
      const src = renderEsotericMagicSquareCanvas(m, {
        lightGround: state.activeProduct === "tee" ? (sw.inkPolarity === "light") : isLightTheme,
        inkColor: state.activeProduct === "tee" ? state.tee.inkColor : null,
        width: 360,
        height: 420,
        includeHeaderFooter: true,
        ornateVernier: true,
      });
      msqMini.width = 360;
      msqMini.height = 420;
      const ctx = msqMini.getContext("2d");
      ctx.clearRect(0, 0, 360, 420);
      ctx.drawImage(src, 0, 0, 360, 420);
    }
  }

  function renderProductOptions() {
    if (!buyOptionsEl) return;
    buyOptionsEl.textContent = "";

    const makeSection = (kickerText) => {
      const wrap = document.createElement("div");
      wrap.className = "pf-strip-block";
      const k = document.createElement("span");
      k.className = "pf-kicker";
      k.textContent = kickerText;
      wrap.appendChild(k);
      return wrap;
    };

    if (state.activeProduct === "tarot") {
      const spec = resolveTarotEdition(state.tarot.editionId) || HEAVENS_TAROT_EDITIONS[HEAVENS_TAROT.defaultEdition];
      if (buyKickerEl) {
        buyKickerEl.textContent = spec.id === "folio-3"
          ? "3-Card 5×7\" Collector Folio"
          : "5×7\" Double-Sided Collector Card";
      }
      if (buyTitleEl) {
        buyTitleEl.textContent = spec.id === "matte-350"
          ? "Archival Matte Celestial Tarot"
          : spec.id === "folio-3"
            ? "3-Card Gold-Foil Celestial Folio"
            : "Gold-Foil Celestial Tarot";
      }
      if (buySpecEl) buySpecEl.textContent = spec.finishSpec;

      const edSec = makeSection("Edition");
      const edRow = document.createElement("div");
      edRow.className = "pf-hairline-row";
      for (const ed of Object.values(HEAVENS_TAROT_EDITIONS)) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = ed.id === spec.id;
        btn.className = `pf-hairline-btn${active ? " is-active" : ""}`;
        btn.innerHTML = `${ed.shortLabel} <span class="pf-opt-meta">${formatUsd(ed.retailCents)}</span>`;
        btn.addEventListener("click", () => {
          state.tarot.editionId = ed.id;
          state.liveQuote = null;
          stage.setTarotEdition(ed.id);
          renderProductOptions();
          renderPricingUi();
          scheduleLiveQuote();
        });
        edRow.appendChild(btn);
      }
      edSec.appendChild(edRow);
      buyOptionsEl.appendChild(edSec);

      buyOptionsEl.appendChild(
        buildCountryRow("tarot", state.tarot.country, (code) => {
          state.tarot.country = code;
          scheduleLiveQuote();
        })
      );

      // Compact live Ephemeris readout + Physical Specimen Craft Ledger (eliminates empty right-column desert!)
      const eph = document.createElement("div");
      eph.className = "pf-eph-mini";
      eph.innerHTML = `
        <div class="pf-eph-mini-copy">
          <span class="pf-kicker">Engraved On Reverse</span>
          <span class="pf-eph-triad" id="pf-mini-triad">☉ · ☽</span>
          <span class="pf-eph-sub" id="pf-mini-sub">4×4 Arcane Magic Square &amp; Ephemeris</span>
        </div>
      `;
      buyOptionsEl.appendChild(eph);

      const ledger = document.createElement("div");
      ledger.className = "pf-spec-ledger";
      ledger.innerHTML = `
        <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Cardstock</span><span class="pf-spec-ledger-val">${spec.id === "matte-350" ? "350gsm Rigid Matte" : "400gsm Elite Smooth"}</span></div>
        <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Process</span><span class="pf-spec-ledger-val">${spec.id === "matte-350" ? "300 DPI Archival CMYK" : "CMYK Color + 22k Hot Foil"}</span></div>
        <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Dimensions</span><span class="pf-spec-ledger-val">5×7" · 127 × 177.8 mm</span></div>
        <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Edges</span><span class="pf-spec-ledger-val">${spec.id === "matte-350" ? "Precision Rounded 3 mm" : "Gilded 22k Gold · 3 mm"}</span></div>
      `;
      buyOptionsEl.appendChild(ledger);
      renderMiniEphemerisAndSquare();
      return;
    }

    if (state.activeProduct === "tee") {
      const blank = resolveTeeBlank(state.tee.blankId) || HEAVENS_TEE_BLANKS[HEAVENS_TEE.defaultBlankId];
      if (buyKickerEl) buyKickerEl.textContent = "Garment-Dyed Heavyweight Cotton";
      if (buyTitleEl) buyTitleEl.textContent = "Celestial Sky & Magic Square Tee";
      if (buySpecEl) buySpecEl.textContent = "Comfort Colors 1717 · 6.1 oz garment-dyed US cotton";

      // Colorway circular dots (zero pill boxes!)
      const colSec = makeSection("Garment Colorway");
      const colRow = document.createElement("div");
      colRow.className = "pf-swatch-row";
      for (const cid of blank.colorways) {
        const sw = TEE_COLOR_SWATCHES[cid];
        if (!sw) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        const active = cid === state.tee.shirtColor;
        btn.className = `pf-dot-opt${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.innerHTML = `<span class="pf-swatch-circle" style="background:${sw.bg};border-color:${sw.border}"></span><span>${sw.label}</span>`;
        btn.addEventListener("click", async () => {
          state.tee.shirtColor = cid;
          if (!state.tee.userPickedInk) {
            state.tee.inkColor = sw.inkPolarity === "light" ? "black" : "gold";
          }
          renderProductOptions();
          await stage.setTeeAppearance?.({
            shirtColor: state.tee.shirtColor,
            inkColor: state.tee.inkColor,
          });
          renderMiniEphemerisAndSquare();
          scheduleLiveQuote();
        });
        colRow.appendChild(btn);
      }
      colSec.appendChild(colRow);
      buyOptionsEl.appendChild(colSec);

      // Ink Color Picker (22k Gold · Chalk White · Obsidian Black on ANY shirt!)
      const inkSec = makeSection("Ink Color");
      const inkRow = document.createElement("div");
      inkRow.className = "pf-swatch-row";
      for (const ink of TEE_INK_SWATCHES) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = ink.id === state.tee.inkColor;
        btn.className = `pf-dot-opt${active ? " is-active" : ""}`;
        btn.setAttribute("aria-pressed", String(active));
        btn.innerHTML = `<span class="pf-swatch-circle" style="background:${ink.hex};border-color:${ink.border}"></span><span>${ink.label}</span>`;
        btn.addEventListener("click", async () => {
          state.tee.inkColor = ink.id;
          state.tee.userPickedInk = true;
          renderProductOptions();
          await stage.setTeeAppearance?.({
            shirtColor: state.tee.shirtColor,
            inkColor: state.tee.inkColor,
          });
          renderMiniEphemerisAndSquare();
        });
        inkRow.appendChild(btn);
      }
      inkSec.appendChild(inkRow);
      const activeSw = TEE_COLOR_SWATCHES[state.tee.shirtColor] || TEE_COLOR_SWATCHES.pepper;
      const isToneOnTone =
        (activeSw.inkPolarity === "dark" && state.tee.inkColor === "black") ||
        (activeSw.inkPolarity === "light" && state.tee.inkColor === "white");
      if (isToneOnTone) {
        const warn = document.createElement("span");
        warn.className = "pf-contrast-warn";
        warn.textContent = "Tone-on-tone low-contrast pairing (subtle stealth print on this shirt).";
        inkSec.appendChild(warn);
      }
      buyOptionsEl.appendChild(inkSec);

      // Sizes (S M L XL 2XL)
      const szSec = makeSection("Size");
      const szRow = document.createElement("div");
      szRow.className = "pf-hairline-row";
      for (const sz of HEAVENS_TEE.sizes) {
        const btn = document.createElement("button");
        btn.type = "button";
        const active = sz === state.tee.shirtSize;
        btn.className = `pf-hairline-btn${active ? " is-active" : ""}`;
        btn.innerHTML = sz === "2XL"
          ? `2XL <span class="pf-opt-meta">+${formatUsd(blank.xxlSurcharge)}</span>`
          : sz;
        btn.addEventListener("click", () => {
          state.tee.shirtSize = sz;
          renderProductOptions();
          scheduleLiveQuote();
        });
        szRow.appendChild(btn);
      }
      szSec.appendChild(szRow);
      buyOptionsEl.appendChild(szSec);

      // Enlarged clickable 4×4 Magic Square preview (opens 1:1 Detail Inspector!)
      const msqBox = document.createElement("div");
      msqBox.className = "pf-eph-mini";
      msqBox.innerHTML = `
        <button type="button" class="pf-msq-mini-btn" id="pf-mini-msq-btn" aria-label="Zoom 4×4 Magic Square detail">
          <canvas class="pf-msq-mini-canvas" id="pf-mini-msq-canvas" width="360" height="420"></canvas>
        </button>
        <div class="pf-eph-mini-copy">
          <span class="pf-kicker">Left Chest · 4×4 Magic Square</span>
          <span class="pf-eph-triad" id="pf-mini-triad">Constellation Vector Sanctum</span>
          <span class="pf-eph-sub" id="pf-mini-sub">Linked to shoulder-blade sky globe</span>
          <button type="button" class="pf-focus-link" id="pf-mini-zoom-link" style="align-self:flex-start;margin-top:2px;">Inspect 1:1 Detail &nearr;</button>
        </div>
      `;
      buyOptionsEl.appendChild(msqBox);
      msqBox.querySelector("#pf-mini-msq-btn")?.addEventListener("click", () => openDetailModal("tee"));
      msqBox.querySelector("#pf-mini-zoom-link")?.addEventListener("click", () => openDetailModal("tee"));

      buyOptionsEl.appendChild(
        buildCountryRow("tee", state.tee.country, (code) => {
          state.tee.country = code;
          scheduleLiveQuote();
        })
      );

      const teeLedger = document.createElement("div");
      teeLedger.className = "pf-spec-ledger";
      teeLedger.innerHTML = `
        <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Blank</span><span class="pf-spec-ledger-val">Comfort Colors 1717 · 6.1 oz</span></div>
        <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Print</span><span class="pf-spec-ledger-val">300 DPI DTG · Front &amp; Back</span></div>
      `;
      buyOptionsEl.appendChild(teeLedger);

      renderMiniEphemerisAndSquare();
      return;
    }

    // Archival & Framed Wall Print
    const fin = getPosterFinishSpec(state.poster.finishId);
    const validSizes = Object.values(HEAVENS_POSTER_SIZES).filter(
      (sz) => resolvePosterRetailCents(sz.id, fin.deliveryFormat, fin.paperType) !== null
    );
    if (!validSizes.some((s) => s.id === state.poster.size)) {
      state.poster.size = validSizes[0]?.id || HEAVENS_POSTER.defaultSize;
    }
    const allowedFrames = getPosterFrameColors(state.poster.size);
    if (!allowedFrames.includes(state.poster.frameColor)) {
      state.poster.frameColor = allowedFrames[0] || HEAVENS_POSTER.defaultFrameColor;
    }

    if (buyKickerEl) buyKickerEl.textContent = "Museum Archival Wall Plate";
    if (buyTitleEl) buyTitleEl.textContent = "Celestial Sky Print";
    if (buySpecEl) {
      buySpecEl.textContent = fin.deliveryFormat === "framed"
        ? "20 mm solid wood frame · archival matte print · ready to hang"
        : "Archival 300 DPI fine art print verified by our Maui studio";
    }

    // Finish
    const finSec = makeSection("Paper & Finish");
    const finRow = document.createElement("div");
    finRow.className = "pf-hairline-row";
    for (const f of POSTER_FINISHES) {
      const btn = document.createElement("button");
      btn.type = "button";
      const active = f.id === fin.id;
      btn.className = `pf-hairline-btn${active ? " is-active" : ""}`;
      btn.textContent = f.label;
      btn.addEventListener("click", () => {
        state.poster.finishId = f.id;
        const nextFin = getPosterFinishSpec(f.id);
        stage.setPosterOptions({
          size: state.poster.size,
          deliveryFormat: nextFin.deliveryFormat,
          paperType: nextFin.paperType,
          frameColor: state.poster.frameColor,
        });
        renderProductOptions();
        renderStageBar();
        scheduleLiveQuote();
      });
      finRow.appendChild(btn);
    }
    finSec.appendChild(finRow);
    buyOptionsEl.appendChild(finSec);

    // Sizes
    const szSec = makeSection("Plate Size");
    const szRow = document.createElement("div");
    szRow.className = "pf-hairline-row";
    for (const sz of validSizes) {
      const cents = resolvePosterRetailCents(sz.id, fin.deliveryFormat, fin.paperType);
      const btn = document.createElement("button");
      btn.type = "button";
      const active = sz.id === state.poster.size;
      btn.className = `pf-hairline-btn${active ? " is-active" : ""}`;
      btn.innerHTML = `${sz.shortLabel} <span class="pf-opt-meta">${formatUsd(cents)}</span>`;
      btn.addEventListener("click", async () => {
        state.poster.size = sz.id;
        const nextAllowedFrames = getPosterFrameColors(sz.id);
        if (!nextAllowedFrames.includes(state.poster.frameColor)) {
          state.poster.frameColor = nextAllowedFrames[0] || HEAVENS_POSTER.defaultFrameColor;
        }
        state.liveQuote = null;
        stage.setPosterOptions({
          size: sz.id,
          deliveryFormat: fin.deliveryFormat,
          paperType: fin.paperType,
          frameColor: state.poster.frameColor,
        });
        renderProductOptions();
        renderPricingUi();
        renderStageBar();
        scheduleLiveQuote();
        await refreshStageArtwork();
      });
      szRow.appendChild(btn);
    }
    szSec.appendChild(szRow);
    buyOptionsEl.appendChild(szSec);

    // Solid Wood Frame Color Swatches (only when Framed)
    if (fin.deliveryFormat === "framed") {
      const frSec = makeSection("Solid Wood Frame");
      const frRow = document.createElement("div");
      frRow.className = "pf-swatch-row";
      for (const fc of allowedFrames) {
        const sw = FRAME_SWATCHES[fc] || { label: fc, hex: "#222" };
        const btn = document.createElement("button");
        btn.type = "button";
        const active = fc === state.poster.frameColor;
        btn.className = `pf-dot-opt${active ? " is-active" : ""}`;
        btn.innerHTML = `<span class="pf-swatch-circle" style="background:${sw.hex}"></span><span>${sw.label}</span>`;
        btn.addEventListener("click", () => {
          state.poster.frameColor = fc;
          stage.setPosterOptions({
            size: state.poster.size,
            deliveryFormat: fin.deliveryFormat,
            paperType: fin.paperType,
            frameColor: fc,
          });
          renderProductOptions();
          renderStageBar();
          scheduleLiveQuote();
        });
        frRow.appendChild(btn);
      }
      frSec.appendChild(frRow);
      buyOptionsEl.appendChild(frSec);
    }

    buyOptionsEl.appendChild(
      buildCountryRow("poster", state.poster.country, (code) => {
        state.poster.country = code;
        scheduleLiveQuote();
      })
    );

    const printLedger = document.createElement("div");
    printLedger.className = "pf-spec-ledger";
    printLedger.innerHTML = `
      <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Stock</span><span class="pf-spec-ledger-val">${fin.paperType === "cotton" ? "310gsm Hahnemühle Rag" : "200gsm Museum Matte"}</span></div>
      <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Resolution</span><span class="pf-spec-ledger-val">300 DPI Pigment Giclée</span></div>
      <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Format</span><span class="pf-spec-ledger-val">${fin.deliveryFormat === "framed" ? "20 mm Wood · Ready to Hang" : "Archival Unframed Sheet"}</span></div>
      <div class="pf-spec-ledger-row"><span class="pf-spec-ledger-key">Inspection</span><span class="pf-spec-ledger-val">Studio Verified Before Ship</span></div>
    `;
    buyOptionsEl.appendChild(printLedger);
  }

  function setActiveProduct(prodId) {
    const next = ["tarot", "tee", "poster"].includes(prodId) ? prodId : "tee";
    state.activeProduct = next;

    for (const btn of prodTabBtns) {
      const active = btn.dataset.storeProduct === next;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    }

    stage.setProduct(next);
    if (next === "poster") {
      const fin = getPosterFinishSpec(state.poster.finishId);
      stage.setPosterOptions({
        size: state.poster.size,
        deliveryFormat: fin.deliveryFormat,
        paperType: fin.paperType,
        frameColor: state.poster.frameColor,
        viewMode: state.poster.viewMode || "plate",
      });
    } else if (next === "tarot") {
      stage.setTarotEdition(state.tarot.editionId);
      stage.setTarotView(state.tarot.viewMode);
    } else {
      stage.setTeeView(state.tee.viewSide);
      stage.setTeeAppearance?.({
        shirtColor: state.tee.shirtColor,
        inkColor: state.tee.inkColor,
      });
    }

    renderStageBar();
    renderProductOptions();
    scheduleLiveQuote();
  }

  for (const btn of prodTabBtns) {
    btn.addEventListener("click", () => {
      const prevProduct = state.activeProduct;
      const nextProduct = btn.dataset.storeProduct;
      setActiveProduct(nextProduct);
      if (nextProduct && nextProduct !== prevProduct) {
        emitStoreEvent("store_product_switched", {
          prev_product: prevProduct,
          product: nextProduct,
        }, { funnelStep: "interacted_product" });
      }
    });
  }

  // =========================================================================
  // TRUSTWORTHY STRIPE EMBEDDED CHECKOUT MODAL + $1 CUSTOM DATE UNLOCK
  // =========================================================================
  let activeEmbeddedCheckout = null;

  function closeStripeModal() {
    if (activeEmbeddedCheckout) {
      try {
        activeEmbeddedCheckout.destroy();
      } catch {
        // Ignore cleanup errors
      }
      activeEmbeddedCheckout = null;
    }
    if (stripeModalEl) stripeModalEl.hidden = true;
    if (stripeBodyEl) stripeBodyEl.textContent = "";
    state.checkoutBusy = false;
    for (const b of buyTriggerBtns) b.disabled = false;
  }

  stripeCloseBtn?.addEventListener("click", closeStripeModal);
  stripeModalEl?.addEventListener("click", (e) => {
    if (e.target === stripeModalEl) closeStripeModal();
  });

  function openStripeModalShell(itemSummaryText, loadingText = "Connecting securely to Stripe…") {
    if (stripeItemEl) stripeItemEl.textContent = itemSummaryText;
    if (stripeBodyEl) {
      stripeBodyEl.innerHTML = `<div class="pf-stripe-loading">${loadingText}</div>`;
    }
    if (stripeModalEl) stripeModalEl.hidden = false;
  }

  function renderStripeFallbackCard({ title, message, redirectUrl = "", ctaText = "Continue to Stripe Checkout →" }) {
    if (!stripeBodyEl) return;
    stripeBodyEl.textContent = "";
    const wrap = document.createElement("div");
    wrap.className = "pf-stripe-fallback";
    const h3 = document.createElement("h3");
    h3.textContent = title;
    const p = document.createElement("p");
    p.textContent = message;
    wrap.appendChild(h3);
    wrap.appendChild(p);

    if (redirectUrl) {
      const a = document.createElement("a");
      a.className = "pf-stripe-btn-primary";
      a.href = redirectUrl;
      a.textContent = ctaText;
      wrap.appendChild(a);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "pf-stripe-btn-secondary";
    closeBtn.textContent = "Return to Storefront";
    closeBtn.addEventListener("click", closeStripeModal);
    wrap.appendChild(closeBtn);

    stripeBodyEl.appendChild(wrap);
  }

  async function mountStripeEmbedded({
    clientSecret,
    publishableKey,
    fallbackUrl = "",
    onSessionComplete,
  }) {
    if (!stripeBodyEl) return;
    if (!clientSecret) {
      if (fallbackUrl) {
        renderStripeFallbackCard({
          title: detectIosAppStorefront() ? "Ready for Easy Checkout" : "Ready for Stripe Checkout",
          message: detectIosAppStorefront()
            ? "Complete your physical order securely with Apple Pay or Card."
            : "Complete your order securely on Stripe with Card, Link, Apple Pay, or Google Pay.",
          redirectUrl: fallbackUrl,
        });
      } else {
        renderStripeFallbackCard({
          title: "Checkout Unavailable",
          message: "Please email help@pathfindr.world and our studio will assist you right away.",
        });
      }
      return;
    }

    try {
      const StripeCtor = await loadStripeJs();
      const pk = publishableKey || window.PathfindrConfig?.stripe?.publishableKey || FALLBACK_STRIPE_PK;
      const stripe = StripeCtor(pk);

      stripeBodyEl.textContent = "";
      const mountDiv = document.createElement("div");
      mountDiv.id = "pf-stripe-checkout-mount";
      stripeBodyEl.appendChild(mountDiv);

      activeEmbeddedCheckout = await stripe.initEmbeddedCheckout({
        clientSecret,
        onComplete: async () => {
          if (typeof onSessionComplete === "function") {
            await onSessionComplete();
          }
        },
      });
      activeEmbeddedCheckout.mount(mountDiv);
    } catch (err) {
      console.error("Stripe Embedded Checkout init error:", err);
      const isIosStore = detectIosAppStorefront();
      renderStripeFallbackCard({
        title: isIosStore ? "Continue to Easy Checkout" : "Continue to Stripe Checkout",
        message: fallbackUrl
          ? (isIosStore
              ? "The embedded checkout sheet could not open. Tap below to complete your physical order securely."
              : "Your browser blocked the embedded payment frame. Click below to finish securely on checkout.stripe.com.")
          : (err?.message || (isIosStore ? "Could not load Easy Checkout right now." : "Could not load Stripe payment form right now.")),
        redirectUrl: fallbackUrl,
      });
    }
  }

  async function verifySessionStatus({ sessionId, orderId = "", token = "" }) {
    const res = await fetch("/api/prints?action=session_status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        ...(orderId ? { id: orderId } : {}),
        ...(token ? { token } : {}),
      }),
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, data: json };
  }

  function unlockCustomDatesWithToken(unlockToken) {
    state.customDateUnlocked = true;
    if (unlockToken) {
      state.customDateToken = unlockToken;
      try {
        localStorage.setItem(CUSTOM_DATE_UNLOCK_KEY, unlockToken);
      } catch {
        // Ignore quota errors
      }
    }
    syncCustomLockBadge();
    const savedList = loadAppSavedSkies();
    if (savedCountEl) {
      savedCountEl.textContent = savedList.length > 0 ? `(${savedList.length})` : "";
    }
  }

  async function openCustomDateUnlockModal() {
    if (detectIosAppStorefront()) {
      state.customDateUnlocked = true;
      syncCustomLockBadge();
      renderSourceDetail();
      return;
    }
    const customPriceLabel = formatUsd(CUSTOM_DATE_UNLOCK_CENTS);
    emitStoreEvent("store_checkout_click", {
      product: "heavens_custom_date",
      total_cents: CUSTOM_DATE_UNLOCK_CENTS,
      currency: "USD",
    }, { funnelStep: "started_checkout", urgent: true });
    openStripeModalShell(
      `Unlock Any Date in History · ${customPriceLabel} one-time`,
      `Preparing ${customPriceLabel} Custom Date Unlock…`
    );

    try {
      const headers = { "Content-Type": "application/json" };
      const bearer = readOptionalSupabaseAccessToken();
      if (bearer) headers.Authorization = `Bearer ${bearer}`;

      const res = await fetch("/api/prints?action=checkout", {
        method: "POST",
        headers,
        body: JSON.stringify({
          heavensProduct: "heavens_custom_date",
          uiMode: "embedded",
          returnPath: "/prints/",
          requestId: generateUuidV4(),
          attribution: collectAttribution(),
        }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(json.error || `Could not start the ${customPriceLabel} Custom Date Unlock.`);
      }

      // Member free unlock ($0)
      if (json.unlocked && json.unlockToken) {
        unlockCustomDatesWithToken(json.unlockToken);
        closeStripeModal();
        state.skySource = "custom";
        renderSourceDetail();
        updateSky({ captureDelayMs: 75 });
        return;
      }

      const sessionId = json.sessionId || "";
      emitStoreEvent("store_checkout_opened", {
        product: "heavens_custom_date",
        total_cents: CUSTOM_DATE_UNLOCK_CENTS,
        currency: "USD",
      }, { funnelStep: "embedded_stripe", urgent: true });
      await mountStripeEmbedded({
        clientSecret: json.clientSecret || "",
        publishableKey: json.publishableKey || "",
        fallbackUrl: json.url || "",
        onSessionComplete: async () => {
          const { data } = await verifySessionStatus({ sessionId });
          if (data?.unlockToken || data?.unlocked || data?.paid) {
            try {
              const dk = `pf_store_purchase_${sessionId || "custom_date"}`;
              if (!localStorage.getItem(dk)) {
                localStorage.setItem(dk, "1");
                emitStoreEvent("store_purchase_verified", {
                  product: "heavens_custom_date",
                  total_cents: CUSTOM_DATE_UNLOCK_CENTS,
                  currency: "USD",
                }, { funnelStep: "purchased", urgent: true });
              }
            } catch {}
          }
          if (data?.unlockToken) {
            unlockCustomDatesWithToken(data.unlockToken);
            closeStripeModal();
            state.skySource = "custom";
            renderSourceDetail();
            updateSky({ captureDelayMs: 75 });
          } else if (data?.unlocked || data?.paid) {
            state.customDateUnlocked = true;
            syncCustomLockBadge();
    const savedList = loadAppSavedSkies();
    if (savedCountEl) {
      savedCountEl.textContent = savedList.length > 0 ? `(${savedList.length})` : "";
    }
            closeStripeModal();
            state.skySource = "custom";
            renderSourceDetail();
            updateSky({ captureDelayMs: 75 });
          }
        },
      });
    } catch (err) {
      renderStripeFallbackCard({
        title: "Custom Date Unlock",
        message: err?.message || (detectIosAppStorefront() ? "Could not connect to Easy Checkout right now. Please try again in a moment." : "Could not connect to Stripe right now. Please try again in a moment."),
      });
    }
  }

  async function startPhysicalBuyNow() {
    if (state.checkoutBusy) return;
    state.checkoutBusy = true;
    for (const b of buyTriggerBtns) b.disabled = true;
    if (buyStatusEl) buyStatusEl.textContent = "Rendering print-ready celestial master…";

    const pricing = getActivePricing();
    emitStoreEvent("store_checkout_click", {
      total_cents: pricing.totalCents,
      item_cents: pricing.itemCents,
      country: pricing.country,
      currency: "USD",
    }, { funnelStep: "started_checkout", urgent: true });
    openStripeModalShell(
      `${pricing.label} · ${formatUsd(pricing.itemCents)}`,
      detectIosAppStorefront()
        ? "Rendering print-ready celestial master & opening Easy Checkout…"
        : "Rendering print-ready celestial master & connecting to Stripe…"
    );

    try {
      const productKind = state.activeProduct === "tarot"
        ? "heavens_tarot"
        : state.activeProduct === "tee"
          ? "heavens_tee"
          : "heavens_poster";

      const captureW = productKind === "heavens_poster" ? 2400 : 1800;
      const captureH = productKind === "heavens_poster" ? 3000 : 2250;
      const isTarotCheckout = productKind === "heavens_tarot";
      const rawHiRes = engine.capturePosterDataUrl({
        width: captureW,
        height: captureH,
        preserveFocus: true,
        planetLabelScale: isTarotCheckout ? 1.52 : 1.0,
        skyLabelScale: isTarotCheckout ? 1.24 : 1.0,
      });
      if (!rawHiRes) throw new Error("Could not capture your sky plate artwork.");
      const trimmedHiRes = await trimCapturedPlateSafe(rawHiRes);

      const sw = TEE_COLOR_SWATCHES[state.tee.shirtColor] || TEE_COLOR_SWATCHES.pepper;
      const bundle = await buildCheckoutArtworkBundle({
        rawPlateUrl: rawHiRes,
        trimmedPlateUrl: trimmedHiRes,
        merchModel: state.merchModel,
        productKind,
        size: state.poster.size,
        tarotEdition: state.tarot.editionId,
        lightGarment: sw.inkPolarity === "light",
        inkColor: state.tee.inkColor,
        maxPayloadBytes: MAX_CHECKOUT_PAYLOAD_BYTES,
      });

      let productExtra = {};
      if (productKind === "heavens_tarot") {
        const spec = resolveTarotEdition(state.tarot.editionId) || HEAVENS_TAROT_EDITIONS[HEAVENS_TAROT.defaultEdition];
        productExtra = {
          tarotEdition: spec.id,
          country: state.tarot.country,
          pattern: "tarot-arcana",
          title: state.customTitle || `${spec.shortLabel} · Map of the Heavens`,
        };
      } else if (productKind === "heavens_tee") {
        productExtra = {
          teeTrack: "track_b",
          blankId: state.tee.blankId,
          shirtColor: state.tee.shirtColor,
          inkColor: state.tee.inkColor,
          shirtSize: state.tee.shirtSize,
          country: state.tee.country,
          pattern: "magic-square",
          title: state.customTitle || `${state.merchModel?.sunSign || "Celestial"} · Magic Square Tee`,
        };
      } else {
        const fin = getPosterFinishSpec(state.poster.finishId);
        productExtra = {
          size: state.poster.size,
          deliveryFormat: fin.deliveryFormat,
          paperType: fin.paperType,
          frameColor: state.poster.frameColor,
          country: state.poster.country,
          pattern: "classic-plate",
          title: state.customTitle || "Map of the Heavens",
        };
      }

      const payload = {
        heavensProduct: productKind,
        uiMode: "embedded",
        returnPath: "/prints/",
        skyMode: getActiveSkyModeForMerch(),
        preset: state.presetId,
        printTier: state.printTier,
        customName: state.customName,
        skyVeil: state.printTier === "spotlight" ? "focus" : state.skyVeil,
        focusedConstellations: [...state.focusedConstellations],
        birthDate: state.dateStr,
        birthTime: state.useExactTime ? state.timeStr : "",
        timeKnown: Boolean(state.useExactTime),
        birthLocation: state.location.label,
        sunSign: state.merchModel?.sunSign || "",
        moonSign: state.merchModel?.moonSign || "",
        risingSign: state.useExactTime ? (state.merchModel?.risingSign || "") : "",
        subtitle: `${formatPrettyDate(state.dateStr)} · ${state.location.label}`,
        proofApproved: true,
        requestId: generateUuidV4(),
        artworkDataUrl: bundle.artworkDataUrl,
        ...bundle.extraArtFields,
        ...productExtra,
        attribution: collectAttribution(),
      };

      const headers = { "Content-Type": "application/json" };
      const bearer = readOptionalSupabaseAccessToken();
      const memberCoupon = bearer ? (state.liveQuote?.coupon || getLocalMemberCoupon()) : "";
      if (bearer) headers.Authorization = `Bearer ${bearer}`;
      if (memberCoupon) payload.coupon = memberCoupon;

      const serialized = JSON.stringify(payload);
      if (serialized.length > MAX_CHECKOUT_PAYLOAD_BYTES) {
        throw new Error("Artwork payload exceeded the upload limit. Please try again.");
      }

      let res = await fetch("/api/prints?action=checkout", {
        method: "POST",
        headers,
        body: serialized,
      });
      if (!res.ok && memberCoupon && (res.status === 400 || res.status === 401 || res.status === 403)) {
        const retryPayload = { ...payload };
        delete retryPayload.coupon;
        res = await fetch("/api/prints?action=checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(retryPayload),
        });
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || (!json.clientSecret && !json.url)) {
        throw new Error(
          json.error ||
            "Please email help@pathfindr.world and our studio will assist you right away."
        );
      }

      if (buyStatusEl) buyStatusEl.textContent = "";

      const sessionId = json.sessionId || "";
      const orderId = json.orderId || "";
      const token = json.token || "";

      emitStoreEvent("store_checkout_opened", {
        total_cents: pricing.totalCents,
        country: pricing.country,
        currency: "USD",
      }, { funnelStep: "embedded_stripe", urgent: true });

      await mountStripeEmbedded({
        clientSecret: json.clientSecret || "",
        publishableKey: json.publishableKey || "",
        fallbackUrl: json.url || "",
        onSessionComplete: async () => {
          const { data } = await verifySessionStatus({ sessionId, orderId, token });
          try {
            const dk = `pf_store_purchase_${sessionId || orderId || "order"}`;
            if (!localStorage.getItem(dk)) {
              localStorage.setItem(dk, "1");
              emitStoreEvent("store_purchase_verified", {
                total_cents: pricing.totalCents,
                country: pricing.country,
                currency: "USD",
              }, { funnelStep: "purchased", urgent: true });
            }
          } catch {}
          if (data?.unlockToken) {
            unlockCustomDatesWithToken(data.unlockToken);
          } else if (data?.unlocksFullFolio) {
            state.customDateUnlocked = true;
            syncCustomLockBadge();
    const savedList = loadAppSavedSkies();
    if (savedCountEl) {
      savedCountEl.textContent = savedList.length > 0 ? `(${savedList.length})` : "";
    }
          }
          const fallbackReceiptUrl = orderId && token
            ? `/prints/receipt?id=${encodeURIComponent(orderId)}&token=${encodeURIComponent(token)}&source=heavens`
            : "";
          const fulfillDesc = productKind === "heavens_poster"
            ? "Your archival wall print is queued for Maui studio review"
            : productKind === "heavens_tee"
              ? "Your custom garment-dyed tee is queued for production"
              : "Your custom 5×7\" tarot edition is queued for production";
          const suppressDigitalUnlockCopy = detectIosAppStorefront();
          renderStripeFallbackCard({
            title: "Order Confirmed — Thank You",
            message: `${fulfillDesc}${
              data?.customerEmail ? ` · Receipt sent to ${data.customerEmail}` : ""
            }.${!suppressDigitalUnlockCopy && data?.unlocksFullFolio ? " Full Folio access in Map of the Heavens is now unlocked." : ""}`,
            redirectUrl: data?.receiptUrl || fallbackReceiptUrl,
            ctaText: "View Receipt →",
          });
        },
      });
    } catch (err) {
      emitStoreEvent("store_checkout_error", {
        error: String(err?.message || "checkout_failed").slice(0, 120),
      }, { urgent: true });
      if (buyStatusEl) buyStatusEl.textContent = err?.message || "Could not start checkout.";
      renderStripeFallbackCard({
        title: "Checkout Could Not Open",
        message: err?.message || "Please try again or email help@pathfindr.world.",
      });
    } finally {
      state.checkoutBusy = false;
      for (const b of buyTriggerBtns) b.disabled = false;
    }
  }

  for (const btn of buyTriggerBtns) {
    btn.addEventListener("click", startPhysicalBuyNow);
  }

  // =========================================================================
  // VERIFY RETURNED $1 DATE UNLOCK OR PERSISTED TOKEN ON LOAD
  // =========================================================================
  async function verifyPersistedOrReturnedUnlock() {
    if (urlInit.dateUnlockSessionId) {
      try {
        const res = await fetch("/api/prints?action=verify_date_unlock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: urlInit.dateUnlockSessionId }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.unlocked && json.unlockToken) {
          unlockCustomDatesWithToken(json.unlockToken);
          state.skySource = "custom";
          renderSourceDetail();
        }
      } catch {
        // Ignore network errors
      }
      return;
    }

    if (state.customDateToken) {
      try {
        const res = await fetch("/api/prints?action=verify_date_unlock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ unlockToken: state.customDateToken }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.unlocked) {
          unlockCustomDatesWithToken(json.unlockToken || state.customDateToken);
        } else if (res.status === 403) {
          try {
            localStorage.removeItem(CUSTOM_DATE_UNLOCK_KEY);
          } catch {
            // Ignore storage errors
          }
          state.customDateToken = "";
          state.customDateUnlocked = detectIosAppStorefront() || hasLocalFolioEntitlement();
          syncCustomLockBadge();
    const savedList = loadAppSavedSkies();
    if (savedCountEl) {
      savedCountEl.textContent = savedList.length > 0 ? `(${savedList.length})` : "";
    }
          if (state.skySource === "custom" && !state.customDateUnlocked) {
            state.skySource = "tonight";
            renderSourceDetail();
          }
        }
      } catch {
        // Keep optimistic local unlock offline
      }
    }
  }

  // =========================================================================
  // 3D RELIEF MAPS DRAWER (#pf-relief-drawer)
  // =========================================================================
  const openReliefDrawer = () => {
    if (reliefDrawerEl) reliefDrawerEl.hidden = false;
  };
  const closeReliefDrawer = () => {
    if (reliefDrawerEl) reliefDrawerEl.hidden = true;
  };
  for (const btn of reliefOpenBtns) btn.addEventListener("click", openReliefDrawer);
  reliefCloseBtn?.addEventListener("click", closeReliefDrawer);
  reliefDrawerEl?.addEventListener("click", (e) => {
    if (e.target === reliefDrawerEl) closeReliefDrawer();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (stripeModalEl && !stripeModalEl.hidden) closeStripeModal();
      if (reliefDrawerEl && !reliefDrawerEl.hidden) closeReliefDrawer();
    }
  });

  // =========================================================================
  // INITIAL HYDRATION & LIVE BOOT
  // =========================================================================
  applyIosStorefrontCompliance();
  syncCustomLockBadge();
  setPreset(state.presetId);
  setPrintTier(state.savedStyleSnapshot ? "saved" : state.printTier, { skipCapture: true });
  renderSourceDetail();
  renderFocusedRow();
  setActiveProduct(state.activeProduct);
  emitStoreEvent("store_viewed", {
    initial_product: state.activeProduct,
    sky_source: state.skySource,
  }, { funnelStep: "viewed_product" });
  updateSky({ captureDelayMs: 60 });

  verifyPersistedOrReturnedUnlock();

  const ro = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => {
        engine.resize?.();
        engine.renderOnce?.();
        renderLiveCompassOverlay();
        stage.resize();
      })
    : null;
  ro?.observe(skyCanvasEl.parentElement || skyCanvasEl);

  // Settle initial canvas geometry & artwork capture once webfonts & WebGL settle
  requestAnimationFrame(() => {
    engine.resize?.();
    engine.renderOnce?.();
    renderLiveCompassOverlay();
  });
  setTimeout(() => {
    engine.resize?.();
    engine.renderOnce?.();
    renderLiveCompassOverlay();
    scheduleStageCapture(0);
  }, 340);

  return {
    getState: () => ({ ...state }),
    setProduct: setActiveProduct,
    setPreset,
    setVeil,
    selectSkySource,
    destroy() {
      clearTimeout(captureTimer);
      clearTimeout(quoteTimer);
      ro?.disconnect();
      closeStripeModal();
      stage.destroy();
      engine.stop?.();
      engine.dispose?.();
    },
  };
}
