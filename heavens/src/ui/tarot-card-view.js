/**
 * Map of the Heavens — Canonical Shared Tarot Card Surface Component
 * ==================================================================
 * Single source of truth unifying the Front-Page Intro Tarot Card (`surface: "intro"`)
 * and the In-App Tarot Card View (`surface: "in_app"`).
 *
 * Design invariants:
 *   - Zero external dependencies; 100% Node-testable & Browser-ready.
 *   - Archival 1px geometric hairlines (no chunky RPG corner blocks or heavy glows).
 *   - 100% DOM structure, preset seal, mode pill, and sub-action parity across
 *     `intro` and `in_app` surfaces (primary CTA copy adapts cleanly:
 *     "Enter the Sky" on `intro` vs. "Return to Explorer" on `in_app`).
 *   - Full dark-folio and `ARCHIVAL_SUN` (`body.is-sun`) sunlit cotton-rag harmony.
 */

export const TAROT_CARD_VERSION = "heavens.tarot-card.v1";
export const CIRCULAR_SKY_INTRO_VERSION = "heavens.circular-sky-intro.v1";

export const TAROT_CARD_THEME_PRESETS = Object.freeze([
  Object.freeze({
    presetId: "ASA_SMITH_1850",
    label: "Archival",
    title: "Archival theme",
    seal: "archival",
    isLightPaper: false,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  Object.freeze({
    presetId: "AHSOKA_HOLO",
    label: "Indigo Holo",
    title: "Indigo Holo theme",
    seal: "indigo",
    isLightPaper: false,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  Object.freeze({
    presetId: "GILDED_OBSIDIAN",
    label: "Obsidian",
    title: "Obsidian theme",
    seal: "obsidian",
    isLightPaper: false,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  Object.freeze({
    presetId: "ROSE_AMETHYST",
    label: "Rose",
    title: "Rose Amethyst theme",
    seal: "rose",
    isLightPaper: false,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  Object.freeze({
    presetId: "DUNE_TAROT",
    label: "Dune",
    title: "Dune Tarot theme",
    seal: "dune",
    isLightPaper: false,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  Object.freeze({
    presetId: "CELESTIAL_EMERALD",
    label: "Emerald",
    title: "Celestial Emerald theme",
    seal: "emerald",
    isLightPaper: false,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  Object.freeze({
    presetId: "CELESTIAL_SKY",
    label: "Sky",
    title: "Archival Sky theme",
    seal: "sky",
    isLightPaper: false,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  Object.freeze({
    presetId: "ARCHIVAL_SUN",
    label: "Sun",
    title: "Archival Sun theme",
    seal: "sun",
    isLightPaper: true,
    showInIntroStrip: true,
    aliasOf: null,
  }),
  // Compatibility aliases preserved for Cosmic Foil variants
  Object.freeze({
    presetId: "COSMIC_ROSE",
    label: "Cosmic Rose",
    title: "Cosmic Rose theme",
    seal: "rose",
    isLightPaper: false,
    showInIntroStrip: false,
    aliasOf: "ROSE_AMETHYST",
  }),
  Object.freeze({
    presetId: "COSMIC_EMERALD",
    label: "Cosmic Emerald",
    title: "Cosmic Emerald theme",
    seal: "emerald",
    isLightPaper: false,
    showInIntroStrip: false,
    aliasOf: "CELESTIAL_EMERALD",
  }),
]);

export const TAROT_CARD_STRIP_PRESETS = Object.freeze(
  TAROT_CARD_THEME_PRESETS.filter((preset) => preset.showInIntroStrip)
);

export const TAROT_CARD_DESIGN_TOKENS = Object.freeze({
  version: TAROT_CARD_VERSION,
  aspectRatio: "5 / 7",
  aspectProportion: 5 / 7,
  hairlineStrokePx: 1,
  hairlineStrokeOpacity: 0.16,
  innerInsetPx: 8,
  cornerTickPx: 10,
  typography: Object.freeze({
    fontFamily: '"EB Garamond", Georgia, serif',
    kickerSizePx: 10,
    kickerTracking: "0.22em",
    ctaSizePx: 13.5,
    ctaTracking: "0.20em",
    modePillSizePx: 12,
    subLinkSizePx: 12,
  }),
  ctaCopy: Object.freeze({
    intro: "See Your Sky",
    in_app: "Return to Explorer",
  }),
  palettes: Object.freeze({
    dark: Object.freeze({
      hairline: "rgba(232, 214, 174, 0.16)",
      hairlineStrong: "rgba(232, 214, 174, 0.34)",
      surface: "rgba(10, 12, 18, 0.86)",
      ctaBg: "rgba(14, 16, 22, 0.84)",
      ink: "#f3ead6",
      inkMuted: "rgba(229, 218, 194, 0.76)",
      accent: "#e8c87a",
    }),
    archivalSun: Object.freeze({
      hairline: "rgba(58, 44, 22, 0.22)",
      hairlineStrong: "rgba(58, 44, 22, 0.50)",
      surface: "rgba(244, 235, 196, 0.96)",
      ctaBg: "rgba(248, 240, 204, 0.96)",
      ink: "#1f170c",
      inkMuted: "#4e3e24",
      accent: "#165d7a",
    }),
  }),
});

const PRESET_LOOKUP = new Map(
  TAROT_CARD_THEME_PRESETS.map((preset) => [preset.presetId, preset])
);

const SYNC_CLEANUP_MAP = new WeakMap();

function toPositiveFinite(value, fallback) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  return fallback;
}

function toUnitOpacity(value, fallback) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1) {
    return value;
  }
  return fallback;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeSurface(surface) {
  return surface === "in_app" ? "in_app" : "intro";
}

function normalizeMode(mode) {
  return mode === "birth" ? "birth" : "local";
}

function resolvePresetRecord(presetId) {
  const key = String(presetId || "").trim();
  return PRESET_LOOKUP.get(key) || PRESET_LOOKUP.get("ASA_SMITH_1850");
}

function resolveStripPresetId(presetId) {
  const rec = resolvePresetRecord(presetId);
  return rec.aliasOf || rec.presetId;
}

/**
 * Render a minimalist archival 1px geometric frame SVG (zero heavy RPG brackets,
 * zero SVG filters or blur glows). Uses `vector-effect="non-scaling-stroke"` so
 * the frame stays a crisp 1px engraved hairline at every viewport scale.
 */
export function renderTarotCardFrameSvg({
  width = 360,
  height = 504,
  strokeOpacity = 0.22,
  inset = 8,
  className = "tarot-archival-frame-svg",
} = {}) {
  const w = Math.round(toPositiveFinite(width, 360));
  const h = Math.round(toPositiveFinite(height, 504));
  const op = toUnitOpacity(strokeOpacity, 0.22);
  const innerOp = Number((op * 0.56).toFixed(3));
  const tickOp = Number(Math.min(1, op * 1.45).toFixed(3));
  const pad = Math.min(Math.floor(Math.min(w, h) * 0.12), Math.max(4, Math.round(toPositiveFinite(inset, 8))));
  const innerPad = pad + 5;
  const tick = Math.min(12, Math.max(6, Math.round(Math.min(w, h) * 0.025)));
  const cx = Number((w / 2).toFixed(1));
  const cy = Number((h / 2).toFixed(1));
  const safeClass = escapeHtml(className || "tarot-archival-frame-svg");

  return [
    `<svg class="${safeClass}" data-tarot-frame="archival-1px" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true" focusable="false">`,
    `  <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" fill="none" stroke="currentColor" stroke-width="1" stroke-opacity="${op}" vector-effect="non-scaling-stroke" />`,
    `  <rect x="${innerPad}" y="${innerPad}" width="${w - innerPad * 2}" height="${h - innerPad * 2}" fill="none" stroke="currentColor" stroke-width="1" stroke-opacity="${innerOp}" vector-effect="non-scaling-stroke" />`,
    `  <line x1="${cx}" y1="${pad - 3}" x2="${cx}" y2="${innerPad + 3}" stroke="currentColor" stroke-width="1" stroke-opacity="${tickOp}" vector-effect="non-scaling-stroke" />`,
    `  <line x1="${cx}" y1="${h - innerPad - 3}" x2="${cx}" y2="${h - pad + 3}" stroke="currentColor" stroke-width="1" stroke-opacity="${tickOp}" vector-effect="non-scaling-stroke" />`,
    `  <line x1="${pad - 3}" y1="${cy}" x2="${innerPad + 3}" y2="${cy}" stroke="currentColor" stroke-width="1" stroke-opacity="${tickOp}" vector-effect="non-scaling-stroke" />`,
    `  <line x1="${w - innerPad - 3}" y1="${cy}" x2="${w - pad + 3}" y2="${cy}" stroke="currentColor" stroke-width="1" stroke-opacity="${tickOp}" vector-effect="non-scaling-stroke" />`,
    `  <path d="M${pad} ${pad + tick} V${pad} H${pad + tick} M${w - pad - tick} ${pad} H${w - pad} V${pad + tick} M${pad} ${h - pad - tick} V${h - pad} H${pad + tick} M${w - pad - tick} ${h - pad} H${w - pad} V${h - pad - tick}" fill="none" stroke="currentColor" stroke-width="1" stroke-opacity="${tickOp}" vector-effect="non-scaling-stroke" />`,
    `</svg>`,
  ].join("\n");
}

/**
 * Render the canonical Tarot Card shell inner markup for BOTH `intro` and `in_app`
 * surfaces. Structure, preset seals, mode tabs, hairline frame, and action IDs are
 * 100% identical; only the primary CTA label adapts (`Enter the Sky` vs `Return to Explorer`).
 */
export function renderTarotCardShellMarkup({
  surface = "intro",
  presetId = "ASA_SMITH_1850",
  mode = "local",
  signedInLabel = "",
  isFullScreenReturn = false,
} = {}) {
  const normalizedSurface = normalizeSurface(surface);
  const normalizedMode = normalizeMode(mode);
  const stripPresetId = resolveStripPresetId(presetId);
  const ctaLabel = TAROT_CARD_DESIGN_TOKENS.ctaCopy[normalizedSurface];
  const cleanSignedLabel = String(signedInLabel || "").trim();
  const isSignedIn = cleanSignedLabel.length > 0;
  const accountLabel = isSignedIn ? escapeHtml(cleanSignedLabel) : "Sign In";
  const signedInCls = isSignedIn ? " is-signed-in" : "";
  const authState = isSignedIn ? "signed_in" : "guest";
  const fsReturnAttr = isFullScreenReturn ? "true" : "false";

  const presetButtonsHtml = TAROT_CARD_STRIP_PRESETS.map((preset) => {
    const active = preset.presetId === stripPresetId;
    return [
      `          <button class="theme-swatch-btn${active ? " is-active" : ""}" type="button" aria-pressed="${active ? "true" : "false"}" data-quick-preset="${preset.presetId}" title="${escapeHtml(preset.title)}">`,
      `            <span class="theme-seal theme-seal--${preset.seal}" aria-hidden="true"></span>`,
      `            <span>${escapeHtml(preset.label)}</span>`,
      `          </button>`,
    ].join("\n");
  }).join("\n");

  const tonightActive = normalizedMode === "local";
  const birthActive = normalizedMode === "birth";

  const frameSvg = renderTarotCardFrameSvg({
    width: 1000,
    height: 1400,
    strokeOpacity: 0.2,
    inset: 10,
    className: "tarot-archival-frame-svg",
  });

  return [
    `      <div class="tarot-card-hairline-frame" data-tarot-part="frame" aria-hidden="true">`,
    `        ${frameSvg}`,
    `      </div>`,
    `      <header class="tarot-intro-top tarot-card-header" data-tarot-part="header">`,
    `        <div class="theme-swatch-strip theme-swatch-strip--intro" role="group" aria-label="Theme">`,
    `          <span class="top-theme-label">Theme</span>`,
    presetButtonsHtml,
    `        </div>`,
    `        <div class="tarot-intro-top-right">`,
    `          <nav class="tarot-intro-mode" role="tablist" aria-label="Card sky mode">`,
    `            <button class="tarot-mode-pill${tonightActive ? " is-active" : ""}" type="button" role="tab" aria-selected="${tonightActive ? "true" : "false"}" data-intro-mode="local">Today</button>`,
    `            <span class="top-mode-sep" aria-hidden="true">&middot;</span>`,
    `            <button class="tarot-mode-pill${birthActive ? " is-active" : ""}" type="button" role="tab" aria-selected="${birthActive ? "true" : "false"}" data-intro-mode="birth">Birth Sky</button>`,
    `          </nav>`,
    `          <button id="btn-intro-account" class="tarot-sub-link top-account-btn${signedInCls}" type="button" data-auth-state="${authState}" title="Sign in or manage your Pathfindr account" aria-label="Account and Sign In">`,
    `            <span class="account-status-dot" aria-hidden="true"></span>`,
    `            <span class="account-btn-label">${accountLabel}</span>`,
    `          </button>`,
    `          <button id="btn-intro-sound" class="esoteric-icon-btn" type="button" aria-pressed="false" data-sound-toggle="true" title="Toggle celestial UI sounds" aria-label="Toggle celestial UI sounds">`,
    `            <span class="ui-glyph-host" data-ui-glyph="soundOn" data-ui-glyph-size="15"></span>`,
    `          </button>`,
    `        </div>`,
    `      </header>`,
    ``,
    `      <footer class="tarot-intro-footer tarot-card-footer" data-tarot-part="footer">`,
    `        <div class="tarot-intro-primary-row">`,
    `          <button id="btn-tarot-enter" class="tarot-enter-cta" type="button" data-tarot-surface="${normalizedSurface}" data-fullscreen-return="${fsReturnAttr}">`,
    `            <span class="ui-glyph-host tarot-enter-glyph" data-ui-glyph="sky" data-ui-glyph-size="17" aria-hidden="true"></span>`,
    `            <span class="tarot-enter-label">${ctaLabel}</span>`,
    `            <span class="tarot-enter-arrow" aria-hidden="true">&rarr;</span>`,
    `          </button>`,
    `          <button id="btn-tarot-signin-cta" class="tarot-signin-cta${signedInCls}" type="button" data-auth-state="${authState}" title="Sign in with Apple, Google, or Email to sync your membership across devices">`,
    `            <span class="account-status-dot" aria-hidden="true"></span>`,
    `            <span class="account-btn-label">${accountLabel}</span>`,
    `          </button>`,
    `        </div>`,
    `        <div class="tarot-intro-subactions">`,
    `          <button id="btn-tarot-enter-3d" class="tarot-sub-link" type="button">`,
    `            <span class="ui-glyph-host" data-ui-glyph="relief3d" data-ui-glyph-size="13" aria-hidden="true"></span>`,
    `            <span>3D Relief</span>`,
    `          </button>`,
    `          <span class="top-mode-sep" aria-hidden="true">&middot;</span>`,
    `          <button id="btn-tarot-share" class="tarot-sub-link" type="button">`,
    `            <span class="ui-glyph-host" data-ui-glyph="share" data-ui-glyph-size="13" aria-hidden="true"></span>`,
    `            <span>Share Card</span>`,
    `          </button>`,
    `          <span class="top-mode-sep" aria-hidden="true">&middot;</span>`,
    `          <button id="btn-tarot-guide" class="tarot-sub-link" type="button">`,
    `            <span class="ui-glyph-host" data-ui-glyph="guide" data-ui-glyph-size="13" aria-hidden="true"></span>`,
    `            <span>Guide</span>`,
    `          </button>`,
    `          <span class="top-mode-sep tarot-sub-sep--hide-sm" aria-hidden="true">&middot;</span>`,
    `          <button id="btn-tarot-print" class="tarot-sub-link" type="button">`,
    `            <span>Print &amp; Merch</span>`,
    `          </button>`,
    `          <span class="top-mode-sep" aria-hidden="true">&middot;</span>`,
    `          <button id="btn-tarot-skysight" class="tarot-sub-link" type="button">`,
    `            <svg class="sky-sight-trigger-glyph" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">`,
    `              <circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="1.1" />`,
    `              <circle cx="8" cy="8" r="1.4" fill="currentColor" />`,
    `              <line x1="8" y1="1.2" x2="8" y2="3.8" stroke="currentColor" stroke-width="1.1" />`,
    `              <line x1="8" y1="12.2" x2="8" y2="14.8" stroke="currentColor" stroke-width="1.1" />`,
    `              <line x1="1.2" y1="8" x2="3.8" y2="8" stroke="currentColor" stroke-width="1.1" />`,
    `              <line x1="12.2" y1="8" x2="14.8" y2="8" stroke="currentColor" stroke-width="1.1" />`,
    `            </svg>`,
    `            <span><span class="skysight-trigger-prefix">Sky </span>Sight</span>`,
    `          </button>`,
    `        </div>`,
    `      </footer>`,
  ].join("\n");
}

/**
 * Synchronize a live `#tarot-intro-overlay` DOM element (or lightweight test stub)
 * with the canonical Tarot Card surface state (`intro` vs `in_app`, active preset,
 * sky mode, fullscreen return flag, and optional signed-in label).
 */
export function syncTarotCardSurface(overlayEl, state = {}) {
  const existingSurface = overlayEl?.dataset?.tarotSurface;
  const existingPreset = overlayEl?.dataset?.preset;
  const existingMode = overlayEl?.dataset?.skyMode;

  const surface = normalizeSurface(state.surface ?? existingSurface ?? "intro");
  const presetRec = resolvePresetRecord(state.presetId ?? existingPreset ?? "ASA_SMITH_1850");
  const stripPresetId = presetRec.aliasOf || presetRec.presetId;
  const mode = normalizeMode(state.mode ?? existingMode ?? "local");
  const isFullScreenReturn = Boolean(state.isFullScreenReturn);
  const ctaLabel = TAROT_CARD_DESIGN_TOKENS.ctaCopy[surface];

  if (overlayEl) {
    if (overlayEl.dataset) {
      overlayEl.dataset.tarotVersion = TAROT_CARD_VERSION;
      overlayEl.dataset.tarotSurface = surface;
      overlayEl.dataset.preset = presetRec.presetId;
      overlayEl.dataset.skyMode = mode;
      overlayEl.dataset.fullscreenReturn = isFullScreenReturn ? "true" : "false";
      overlayEl.dataset.archivalLight = presetRec.isLightPaper ? "true" : "false";
    }
    if (overlayEl.classList?.toggle) {
      overlayEl.classList.toggle("tarot-intro-overlay--in-app", surface === "in_app");
      overlayEl.classList.toggle("tarot-intro-overlay--sun", presetRec.isLightPaper);
    }

    const enterBtn = overlayEl.querySelector?.("#btn-tarot-enter");
    if (enterBtn) {
      if (enterBtn.dataset) {
        enterBtn.dataset.tarotSurface = surface;
        enterBtn.dataset.fullscreenReturn = isFullScreenReturn ? "true" : "false";
      }
      const enterLabelEl = enterBtn.querySelector?.(".tarot-enter-label");
      if (enterLabelEl) {
        enterLabelEl.textContent = ctaLabel;
      }
    }

    const presetBtns = overlayEl.querySelectorAll?.("[data-quick-preset]");
    if (presetBtns && typeof presetBtns.forEach === "function") {
      presetBtns.forEach((btn) => {
        const active = btn.dataset?.quickPreset === stripPresetId;
        btn.classList?.toggle?.("is-active", active);
        btn.setAttribute?.("aria-pressed", String(active));
      });
    }

    const modeBtns = overlayEl.querySelectorAll?.("[data-intro-mode]");
    if (modeBtns && typeof modeBtns.forEach === "function") {
      modeBtns.forEach((btn) => {
        const active = btn.dataset?.introMode === mode;
        btn.classList?.toggle?.("is-active", active);
        btn.setAttribute?.("aria-selected", String(active));
      });
    }

    if (typeof state.signedInLabel === "string") {
      const cleanLabel = state.signedInLabel.trim();
      const signedIn = cleanLabel.length > 0;
      const accountBtns = [
        overlayEl.querySelector?.("#btn-tarot-signin-cta"),
        overlayEl.querySelector?.("#btn-intro-account"),
      ].filter(Boolean);
      for (const btn of accountBtns) {
        btn.classList?.toggle?.("is-signed-in", signedIn);
        if (btn.dataset) btn.dataset.authState = signedIn ? "signed_in" : "guest";
        const lbl = btn.querySelector?.(".account-btn-label");
        if (lbl) lbl.textContent = signedIn ? cleanLabel : "Sign In";
      }
    }

    // Ensure archival 1px frame host stays hydrated if DOM was pared down
    const frameHost = overlayEl.querySelector?.(".tarot-card-hairline-frame");
    if (frameHost && typeof frameHost.innerHTML === "string" && !frameHost.innerHTML.trim()) {
      frameHost.innerHTML = renderTarotCardFrameSvg({
        width: 1000,
        height: 1400,
        strokeOpacity: 0.2,
        inset: 10,
        className: "tarot-archival-frame-svg",
      });
    }
  }

  return {
    version: TAROT_CARD_VERSION,
    surface,
    presetId: presetRec.presetId,
    stripPresetId,
    mode,
    ctaLabel,
    isLightPaper: presetRec.isLightPaper,
    isFullScreenReturn,
  };
}

/**
 * Attach canonical Front-Page <-> In-App Tarot Card synchronization on `window`
 * for `"heavens:tarot-surface-sync"` events. Idempotent per overlay element.
 */
export function initSharedTarotCardSync(overlayEl = null) {
  const target =
    overlayEl ||
    (typeof document !== "undefined" ? document.getElementById("tarot-intro-overlay") : null);

  if (!target) {
    return {
      sync: (nextState = {}) => syncTarotCardSurface(null, nextState),
      destroy() {},
    };
  }

  const existing = SYNC_CLEANUP_MAP.get(target);
  if (existing) return existing;

  const initialPreset =
    (typeof document !== "undefined" && document.body?.dataset?.preset) ||
    target.dataset?.preset ||
    "ASA_SMITH_1850";
  const initialMode =
    (typeof document !== "undefined" && document.body?.dataset?.skyMode) ||
    target.dataset?.skyMode ||
    "local";
  const initialSurface = target.dataset?.tarotSurface || "intro";

  syncTarotCardSurface(target, {
    surface: initialSurface,
    presetId: initialPreset,
    mode: initialMode,
  });

  const handleSurfaceSync = (event) => {
    const detail = event?.detail && typeof event.detail === "object" ? event.detail : {};
    syncTarotCardSurface(target, detail);
  };

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("heavens:tarot-surface-sync", handleSurfaceSync);
  }

  const api = {
    sync: (nextState = {}) => syncTarotCardSurface(target, nextState),
    destroy() {
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("heavens:tarot-surface-sync", handleSurfaceSync);
      }
      SYNC_CLEANUP_MAP.delete(target);
    },
  };

  SYNC_CLEANUP_MAP.set(target, api);
  return api;
}

export const initTarotCardView = initSharedTarotCardSync;

// ===========================================================================
// CIRCULAR STAR MAP SVG & DIRECT LOCATION PERMISSION INTRO OVERLAY
// ===========================================================================

const CIRCULAR_MAP_CONSTELLATIONS = Object.freeze([
  // Ursa Major (Big Dipper) — upper-left northern vault
  Object.freeze({
    id: "ursa-major",
    stars: [
      { x: 102, y: 118, r: 2.0, major: true },  // Dubhe
      { x: 97, y: 136, r: 1.65 },               // Merak
      { x: 118, y: 141, r: 1.55 },              // Phecda
      { x: 126, y: 123, r: 1.4 },               // Megrez
      { x: 144, y: 114, r: 1.85 },              // Alioth
      { x: 162, y: 104, r: 1.65 },              // Mizar
      { x: 179, y: 108, r: 1.75 },              // Alkaid
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
  }),
  // Cassiopeia (W asterism) — upper-right northern vault
  Object.freeze({
    id: "cassiopeia",
    stars: [
      { x: 214, y: 95, r: 1.65 },
      { x: 229, y: 111, r: 1.85 },
      { x: 243, y: 102, r: 1.75 },
      { x: 256, y: 119, r: 1.55 },
      { x: 272, y: 108, r: 1.45 },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  }),
  // Orion (Hourglass & 3-star Belt) — lower-left sky
  Object.freeze({
    id: "orion",
    stars: [
      { x: 104, y: 208, r: 2.2, major: true },  // Betelgeuse
      { x: 136, y: 214, r: 1.7 },               // Bellatrix
      { x: 113, y: 237, r: 1.65 },              // Alnitak
      { x: 121, y: 240, r: 1.7 },               // Alnilam
      { x: 129, y: 243, r: 1.6 },               // Mintaka
      { x: 102, y: 268, r: 1.5 },               // Saiph
      { x: 137, y: 273, r: 2.25, major: true }, // Rigel
    ],
    edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
  }),
  // Cygnus (Northern Cross) — mid-right sky
  Object.freeze({
    id: "cygnus",
    stars: [
      { x: 260, y: 164, r: 2.15, major: true }, // Deneb
      { x: 237, y: 186, r: 1.7 },               // Sadr
      { x: 206, y: 212, r: 1.55 },              // Albireo
      { x: 261, y: 204, r: 1.5 },               // Gienah
      { x: 216, y: 166, r: 1.5 },               // Delta Cyg
    ],
    edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
  }),
  // Leo (Sickle & Haunch) — lower-right ecliptic vault
  Object.freeze({
    id: "leo",
    stars: [
      { x: 236, y: 246, r: 1.35 },
      { x: 246, y: 237, r: 1.45 },
      { x: 257, y: 240, r: 1.4 },
      { x: 259, y: 252, r: 1.55 },
      { x: 247, y: 265, r: 2.1, major: true },  // Regulus
      { x: 217, y: 273, r: 1.55 },
      { x: 194, y: 266, r: 1.8 },               // Denebola
      { x: 214, y: 253, r: 1.45 },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 4]],
  }),
]);

const CIRCULAR_MAP_FIELD_STARS = Object.freeze([
  [180, 62, 1.35], [148, 72, 1.0], [202, 74, 0.95], [82, 148, 1.2], [72, 184, 1.3],
  [84, 224, 1.05], [154, 174, 1.15], [176, 198, 1.0], [164, 232, 1.2], [172, 286, 1.35],
  [148, 298, 0.95], [224, 140, 1.1], [286, 146, 1.15], [294, 188, 1.25], [282, 232, 1.05],
  [264, 282, 1.0], [192, 134, 0.9], [134, 166, 0.95], [200, 174, 0.85], [116, 182, 0.9],
  [66, 164, 0.85], [122, 86, 1.1], [244, 78, 1.0], [284, 126, 0.9], [90, 250, 0.85],
  [234, 294, 0.95], [182, 306, 1.1], [118, 292, 0.9], [68, 206, 0.8], [298, 208, 0.85],
]);

/**
 * Render an authentic, zero-network engraved Pathfindr circular star map SVG:
 * double antique aperture rim, 72 exact 5° ticks, cardinal N/E/S/W horizon marks,
 * subtle zodiac ecliptic arc, major constellations (Ursa Major, Cassiopeia, Orion,
 * Cygnus, Leo) & magnitude-weighted bright star points, with gentle slow celestial
 * wheel rotation. 100% theme-aware via `currentColor` + CSS variables.
 */
export function renderCircularStarMapSvg({
  size = 264,
  className = "sky-intro-map-svg",
  clipId = "sky-intro-aperture-clip",
} = {}) {
  const dim = Math.round(toPositiveFinite(size, 264));
  const safeClass = escapeHtml(className || "sky-intro-map-svg");
  const safeClipId = escapeHtml(clipId || "sky-intro-aperture-clip");
  const cx = 180;
  const cy = 180;

  // 72 exact 5-degree graduation ticks around the outer brass aperture rim
  const tickLines = [];
  for (let i = 0; i < 72; i += 1) {
    const deg = i * 5;
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMedium = !isMajor && deg % 15 === 0;
    const rOuter = 166;
    const rInner = isMajor ? 156 : (isMedium ? 159.5 : 162);
    const strokeW = isMajor ? "1.15" : (isMedium ? "0.85" : "0.65");
    const opacity = isMajor ? "0.8" : (isMedium ? "0.48" : "0.32");
    const x1 = (cx + Math.cos(rad) * rInner).toFixed(2);
    const y1 = (cy + Math.sin(rad) * rInner).toFixed(2);
    const x2 = (cx + Math.cos(rad) * rOuter).toFixed(2);
    const y2 = (cy + Math.sin(rad) * rOuter).toFixed(2);
    tickLines.push(
      `    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="${strokeW}" stroke-opacity="${opacity}" />`
    );
  }

  // 12 zodiac ecliptic node markers along the tilted ecliptic circle (cx=180, cy=204, r=104)
  const eclCx = 180;
  const eclCy = 204;
  const eclR = 104;
  const eclipticNodes = [];
  for (let i = 0; i < 12; i += 1) {
    const rad = ((i * 30 - 90) * Math.PI) / 180;
    const nx = (eclCx + Math.cos(rad) * eclR).toFixed(2);
    const ny = (eclCy + Math.sin(rad) * eclR).toFixed(2);
    eclipticNodes.push(
      `      <circle cx="${nx}" cy="${ny}" r="1.45" fill="currentColor" fill-opacity="0.56" />`
    );
  }

  // Major constellation figures + bright magnitude-weighted star points
  const constellationLines = [];
  const constellationStars = [];
  for (const con of CIRCULAR_MAP_CONSTELLATIONS) {
    for (const [a, b] of con.edges) {
      const sa = con.stars[a];
      const sb = con.stars[b];
      constellationLines.push(
        `      <line x1="${sa.x}" y1="${sa.y}" x2="${sb.x}" y2="${sb.y}" stroke="currentColor" stroke-width="0.72" stroke-opacity="0.38" />`
      );
    }
    for (const s of con.stars) {
      if (s.major) {
        constellationStars.push(
          `      <circle cx="${s.x}" cy="${s.y}" r="${(s.r * 2.15).toFixed(2)}" fill="none" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.34" />`
        );
      }
      constellationStars.push(
        `      <circle cx="${s.x}" cy="${s.y}" r="${s.r}" fill="currentColor" fill-opacity="${s.major ? "0.96" : "0.84"}" />`
      );
    }
  }

  const fieldStarMarkup = CIRCULAR_MAP_FIELD_STARS.map(
    ([x, y, r]) =>
      `      <circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" fill-opacity="${r >= 1.25 ? "0.72" : "0.46"}" />`
  ).join("\n");

  return [
    `<svg class="${safeClass}" data-circular-sky-map="archival-v1" viewBox="0 0 360 360" width="${dim}" height="${dim}" role="img" aria-label="Pathfindr circular star map" focusable="false">`,
    `  <defs>`,
    `    <clipPath id="${safeClipId}">`,
    `      <circle cx="180" cy="180" r="147.5" />`,
    `    </clipPath>`,
    `  </defs>`,
    `  <circle class="sky-intro-vault-bg" cx="180" cy="180" r="148" />`,
    `  <g class="sky-intro-graticule" aria-hidden="true">`,
    `    <circle cx="180" cy="180" r="96" fill="none" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.14" stroke-dasharray="1.5 4.5" />`,
    `    <circle cx="180" cy="180" r="48" fill="none" stroke="currentColor" stroke-width="0.55" stroke-opacity="0.12" />`,
    `    <line x1="33" y1="180" x2="327" y2="180" stroke="currentColor" stroke-width="0.55" stroke-opacity="0.11" />`,
    `    <line x1="180" y1="33" x2="180" y2="327" stroke="currentColor" stroke-width="0.55" stroke-opacity="0.11" />`,
    `  </g>`,
    `  <g clip-path="url(#${safeClipId})">`,
    `    <g class="sky-intro-celestial-wheel">`,
    `      <g class="sky-intro-ecliptic" data-ecliptic-arc="true">`,
    `        <circle cx="${eclCx}" cy="${eclCy}" r="${eclR}" fill="none" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.42" stroke-dasharray="3 4" />`,
    eclipticNodes.join("\n"),
    `      </g>`,
    `      <g class="sky-intro-constellations" data-constellations="true">`,
    constellationLines.join("\n"),
    `      </g>`,
    `      <g class="sky-intro-field-stars">`,
    fieldStarMarkup,
    `      </g>`,
    `      <g class="sky-intro-bright-stars">`,
    constellationStars.join("\n"),
    `        <path class="sky-intro-polaris" d="M180 148.5 L181.3 152.7 L185.5 154 L181.3 155.3 L180 159.5 L178.7 155.3 L174.5 154 L178.7 152.7 Z" fill="currentColor" fill-opacity="0.95" />`,
    `        <circle cx="180" cy="154" r="7.2" fill="none" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.34" />`,
    `      </g>`,
    `    </g>`,
    `  </g>`,
    `  <g class="sky-intro-aperture-rim" data-ring-ticks="72">`,
    `    <circle cx="180" cy="180" r="166" fill="none" stroke="currentColor" stroke-width="1.05" stroke-opacity="0.62" />`,
    `    <circle cx="180" cy="180" r="156" fill="none" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.4" />`,
    `    <circle cx="180" cy="180" r="148" fill="none" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.26" />`,
    tickLines.join("\n"),
    `    <line x1="180" y1="10" x2="180" y2="14" stroke="currentColor" stroke-width="1.15" stroke-opacity="0.82" />`,
    `    <line x1="180" y1="346" x2="180" y2="350" stroke="currentColor" stroke-width="1.15" stroke-opacity="0.82" />`,
    `    <line x1="10" y1="180" x2="14" y2="180" stroke="currentColor" stroke-width="1.15" stroke-opacity="0.82" />`,
    `    <line x1="346" y1="180" x2="350" y2="180" stroke="currentColor" stroke-width="1.15" stroke-opacity="0.82" />`,
    `  </g>`,
    `  <g class="sky-intro-cardinals" font-family="&quot;EB Garamond&quot;, Georgia, serif" font-size="11" letter-spacing="0.08em" fill="currentColor" fill-opacity="0.86" text-anchor="middle">`,
    `    <text data-cardinal="N" x="180" y="9.5">N</text>`,
    `    <text data-cardinal="S" x="180" y="359">S</text>`,
    `    <text data-cardinal="E" x="5.5" y="183.5">E</text>`,
    `    <text data-cardinal="W" x="354.5" y="183.5">W</text>`,
    `  </g>`,
    `</svg>`,
  ].join("\n");
}

function renderLocationPinGlyph() {
  return [
    `<svg class="sky-intro-loc-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">`,
    `  <circle cx="8" cy="8" r="4.8" fill="none" stroke="currentColor" stroke-width="1.15" />`,
    `  <circle cx="8" cy="8" r="1.5" fill="currentColor" />`,
    `  <line x1="8" y1="1" x2="8" y2="3.3" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" />`,
    `  <line x1="8" y1="12.7" x2="8" y2="15" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" />`,
    `  <line x1="1" y1="8" x2="3.3" y2="8" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" />`,
    `  <line x1="12.7" y1="8" x2="15" y2="8" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" />`,
    `</svg>`,
  ].join("");
}

/**
 * Render the complete Circular Sky Boot / Intro markup (replacing the generic
 * spinning rings): engraved circular star map SVG + "Loading your sky…" directly
 * underneath + accessible "Allow Location" button (`data-intro-action="allow-location"`)
 * + graceful "Continue without location" fallback.
 */
export function renderCircularSkyIntroMarkup({
  statusText = "Loading your sky\u2026",
  locationState = "idle", // "idle" | "locating" | "aligned" | "fallback"
  locationCity = "",
  showContinueWithout = false,
  mapSize = 264,
} = {}) {
  const state = ["idle", "locating", "aligned", "fallback"].includes(locationState)
    ? locationState
    : "idle";
  const cleanCity = String(locationCity || "").trim();
  const resolvedStatus =
    state === "locating"
      ? "Locating your sky\u2026"
      : state === "aligned"
        ? (cleanCity ? `Sky aligned to ${cleanCity}` : "Sky aligned to your horizon")
        : String(statusText || "Loading your sky\u2026");

  const locBtnLabel =
    state === "locating"
      ? "Locating your sky\u2026"
      : state === "aligned"
        ? (cleanCity ? `Aligned \u00b7 ${cleanCity}` : "Location Aligned")
        : state === "fallback"
          ? "Try Location Again"
          : "Allow Location";

  const showFallbackBtn = Boolean(showContinueWithout || state === "fallback");
  const isBusy = state === "locating";
  const isAligned = state === "aligned";

  return [
    `<div id="sky-intro-stage" class="sky-intro-stage" data-circular-sky-intro="true" data-circular-sky-version="${CIRCULAR_SKY_INTRO_VERSION}" data-location-state="${state}">`,
    `  <div class="sky-intro-brand" aria-hidden="true">`,
    `    <span class="sky-intro-title">PATHFINDR</span>`,
    `  </div>`,
    `  <div class="sky-intro-map-frame">`,
    `    ${renderCircularStarMapSvg({ size: mapSize })}`,
    `  </div>`,
    `  <p id="sky-intro-status" class="sky-intro-status" data-intro-status aria-live="polite">${escapeHtml(resolvedStatus)}</p>`,
    `  <div class="sky-intro-actions">`,
    `    <button id="btn-intro-allow-location" type="button" class="sky-intro-loc-btn${isAligned ? " is-aligned" : ""}" data-intro-action="allow-location" aria-busy="${isBusy ? "true" : "false"}"${isBusy ? " disabled" : ""}>`,
    `      ${renderLocationPinGlyph()}`,
    `      <span class="sky-intro-loc-label">${escapeHtml(locBtnLabel)}</span>`,
    `    </button>`,
    `    <button id="btn-intro-continue-without-location" type="button" class="sky-intro-fallback-btn" data-intro-action="continue-without-location"${showFallbackBtn ? "" : " hidden"}>`,
    `      Continue without location`,
    `    </button>`,
    `  </div>`,
    `</div>`,
  ].join("\n");
}

function defaultRequestBrowserGeolocation() {
  return new Promise((resolve) => {
    try {
      const capGeo =
        typeof window !== "undefined" &&
        window.Capacitor?.isNativePlatform?.() &&
        window.Capacitor?.Plugins?.Geolocation;
      if (capGeo && typeof capGeo.getCurrentPosition === "function") {
        Promise.resolve(
          typeof capGeo.requestPermissions === "function"
            ? capGeo.requestPermissions().catch(() => {})
            : null
        )
          .then(() =>
            capGeo.getCurrentPosition({
              enableHighAccuracy: false,
              timeout: 9000,
              maximumAge: 300000,
            })
          )
          .then((pos) => {
            const lat = pos?.coords?.latitude;
            const lon = pos?.coords?.longitude;
            resolve(
              Number.isFinite(lat) && Number.isFinite(lon)
                ? { ok: true, latDeg: lat, lonDeg: lon }
                : { ok: false, reason: "invalid_coords" }
            );
          })
          .catch(() => resolve({ ok: false, reason: "denied" }));
        return;
      }

      if (typeof navigator === "undefined" || !navigator.geolocation) {
        resolve({ ok: false, reason: "unsupported" });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos?.coords?.latitude;
          const lon = pos?.coords?.longitude;
          resolve(
            Number.isFinite(lat) && Number.isFinite(lon)
              ? { ok: true, latDeg: lat, lonDeg: lon }
              : { ok: false, reason: "invalid_coords" }
          );
        },
        () => resolve({ ok: false, reason: "denied" }),
        { enableHighAccuracy: false, timeout: 9000, maximumAge: 300000 }
      );
    } catch {
      resolve({ ok: false, reason: "error" });
    }
  });
}

/**
 * Upgrade a live `#loading-veil` (or intro overlay slot) in-place with the
 * engraved Circular Star Map SVG and direct "Allow Location" permission flow.
 * Zero network fetches, zero PII, full Web + iOS Capacitor parity.
 */
export function mountCircularSkyIntro(
  containerEl = null,
  {
    onRequestLocation = null,
    onLocationResolved = null,
    onContinueWithoutLocation = null,
    initialStatus = "Loading your sky\u2026",
    mapSize = 264,
    replaceContent = true,
    showContinueWithout = false,
  } = {}
) {
  const target =
    containerEl ||
    (typeof document !== "undefined" ? document.getElementById("loading-veil") : null);

  if (!target) {
    return {
      setStatus() {},
      setLocationState() {},
      triggerAllowLocation: async () => ({ ok: false, reason: "no_container" }),
      getState: () => ({ locationState: "idle", statusText: initialStatus, city: "" }),
      destroy() {},
    };
  }

  let locationState = "idle";
  let statusText = String(initialStatus || "Loading your sky\u2026");
  let resolvedCity = "";
  let inFlight = false;
  let destroyed = false;

  target.classList?.add?.("is-circular-sky-intro");

  const existingStage = target.querySelector?.("[data-circular-sky-intro]");
  if (!existingStage && replaceContent && typeof target.innerHTML === "string") {
    target.innerHTML = renderCircularSkyIntroMarkup({
      statusText,
      locationState,
      showContinueWithout,
      mapSize,
    });
  }

  const stageEl = target.querySelector?.("[data-circular-sky-intro]") || target;
  const statusEl = target.querySelector?.("[data-intro-status]") || null;
  const allowBtn = target.querySelector?.('[data-intro-action="allow-location"]') || null;
  const allowLabelEl = allowBtn?.querySelector?.(".sky-intro-loc-label") || null;
  const fallbackBtn =
    target.querySelector?.('[data-intro-action="continue-without-location"]') || null;

  function renderState() {
    if (destroyed) return;
    if (stageEl?.dataset) {
      stageEl.dataset.locationState = locationState;
    }
    if (statusEl) {
      statusEl.textContent = statusText;
    }
    if (allowBtn) {
      const busy = locationState === "locating";
      const aligned = locationState === "aligned";
      allowBtn.disabled = busy;
      allowBtn.setAttribute?.("aria-busy", busy ? "true" : "false");
      allowBtn.classList?.toggle?.("is-aligned", aligned);
      allowBtn.classList?.toggle?.("is-locating", busy);
      const nextLabel = busy
        ? "Locating your sky\u2026"
        : aligned
          ? (resolvedCity ? `Aligned \u00b7 ${resolvedCity}` : "Location Aligned")
          : locationState === "fallback"
            ? "Try Location Again"
            : "Allow Location";
      if (allowLabelEl) {
        allowLabelEl.textContent = nextLabel;
      } else {
        allowBtn.textContent = nextLabel;
      }
    }
    if (fallbackBtn) {
      fallbackBtn.hidden = !(showContinueWithout || locationState === "fallback");
    }
  }

  function setStatus(nextText) {
    if (destroyed || typeof nextText !== "string" || !nextText.trim()) return;
    statusText = nextText.trim();
    renderState();
  }

  function setLocationState(nextState, { city = "", statusText: customStatus = "" } = {}) {
    if (destroyed) return;
    const valid = ["idle", "locating", "aligned", "fallback"].includes(nextState)
      ? nextState
      : "idle";
    locationState = valid;
    if (typeof city === "string" && city.trim()) {
      resolvedCity = city.trim();
    }
    if (customStatus) {
      statusText = customStatus;
    } else if (valid === "locating") {
      statusText = "Locating your sky\u2026";
    } else if (valid === "aligned") {
      statusText = resolvedCity
        ? `Sky aligned to ${resolvedCity}`
        : "Sky aligned to your horizon";
    } else if (valid === "fallback") {
      statusText = "Location unavailable \u00b7 using default sky";
    }
    renderState();
  }

  async function triggerAllowLocation() {
    if (destroyed || inFlight) return { ok: false, reason: "busy" };
    inFlight = true;
    setLocationState("locating");

    try {
      const rawResult =
        typeof onRequestLocation === "function"
          ? await onRequestLocation()
          : await defaultRequestBrowserGeolocation();

      if (destroyed) return { ok: false, reason: "destroyed" };

      const ok =
        rawResult === true ||
        (typeof rawResult === "string" && rawResult.trim().length > 0) ||
        Boolean(rawResult && typeof rawResult === "object" && rawResult.ok !== false && (rawResult.ok === true || rawResult.city || rawResult.label || Number.isFinite(rawResult.latDeg)));

      if (ok) {
        const cityName =
          typeof rawResult === "string"
            ? rawResult.trim()
            : String(rawResult?.city || rawResult?.label || "").trim();
        setLocationState("aligned", { city: cityName });
        try {
          onLocationResolved?.(rawResult);
        } catch {
          // Non-fatal callback guard
        }
        return { ok: true, city: cityName, result: rawResult };
      }

      setLocationState("fallback");
      return { ok: false, reason: rawResult?.reason || "denied" };
    } catch {
      if (!destroyed) setLocationState("fallback");
      return { ok: false, reason: "error" };
    } finally {
      inFlight = false;
    }
  }

  const handleAllowClick = (e) => {
    e?.stopPropagation?.();
    triggerAllowLocation();
  };

  const handleFallbackClick = (e) => {
    e?.stopPropagation?.();
    try {
      onContinueWithoutLocation?.();
    } catch {
      // Non-fatal
    }
  };

  allowBtn?.addEventListener?.("click", handleAllowClick);
  fallbackBtn?.addEventListener?.("click", handleFallbackClick);
  renderState();

  return {
    setStatus,
    setLocationState,
    triggerAllowLocation,
    getState: () => ({
      locationState,
      statusText,
      city: resolvedCity,
    }),
    destroy() {
      destroyed = true;
      allowBtn?.removeEventListener?.("click", handleAllowClick);
      fallbackBtn?.removeEventListener?.("click", handleFallbackClick);
    },
  };
}
