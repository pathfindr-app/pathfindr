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
    label: "Indigo",
    title: "Indigo theme",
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
    intro: "Enter the Sky",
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
    `            <button class="tarot-mode-pill${tonightActive ? " is-active" : ""}" type="button" role="tab" aria-selected="${tonightActive ? "true" : "false"}" data-intro-mode="local">Tonight</button>`,
    `            <span class="top-mode-sep" aria-hidden="true">&middot;</span>`,
    `            <button class="tarot-mode-pill${birthActive ? " is-active" : ""}" type="button" role="tab" aria-selected="${birthActive ? "true" : "false"}" data-intro-mode="birth">Birth Sky</button>`,
    `          </nav>`,
    `          <button id="btn-intro-account" class="tarot-sub-link top-account-btn${signedInCls}" type="button" data-auth-state="${authState}" title="Sign in or manage your Map of the Heavens account" aria-label="Account and Sign In">`,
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
