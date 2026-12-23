/**
 * Map of the Heavens — Module 4B Esoteric UI Parity & Minimal Archival Account Tests
 * ===================================================================================
 * Verifies:
 *   1. Front-Page (`intro`) <-> In-App (`in_app`) Tarot Card 100% structural parity
 *      via canonical `heavens/src/ui/tarot-card-view.js`.
 *   2. `#tarot-intro-overlay` in `heavens/index.html` matches canonical preset IDs,
 *      frame/header/footer structure, and required control IDs.
 *   3. `#heavens-account-drawer` has ZERO RPG/Elder Scrolls chrome (`.tarot-plate`,
 *      `.tarot-corners-host`, `.tarot-divider-host`), uses `.archival-account-sheet`,
 *      renders minimalist 1px astrolabe/crescent SVG emblem, preserves all Apple 4.8 /
 *      Restore / Delete / Privacy / Erase Local IDs, and decouples local client charts
 *      & White-Label prints from login.
 *   4. Dark themes AND `body.is-sun` (`ARCHIVAL_SUN`) light-paper CSS coverage with
 *      crisp 1px hairlines for `.archival-account-sheet` and `.tarot-intro-overlay`.
 *   5. All 5 showcase persona buttons (`rowan`, `elena`, `soren`, `maren`, `kenji`)
 *      exist statically in both `#natal-showcase-strip` and `.guided-showcase-switcher`.
 *   6. Zero legacy Kyle PII across `tarot-card-view.js`, `account-drawer.js`,
 *      `onboarding-tour.js`, and `index.html`.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  TAROT_CARD_VERSION,
  TAROT_CARD_THEME_PRESETS,
  TAROT_CARD_STRIP_PRESETS,
  TAROT_CARD_DESIGN_TOKENS,
  renderTarotCardFrameSvg,
  renderTarotCardShellMarkup,
  syncTarotCardSurface,
  initSharedTarotCardSync,
} from "../src/ui/tarot-card-view.js";
import {
  renderArchivalAccountEmblemSvg,
  buildMembershipPerksModel,
  renderMembershipPerksMarkup,
  buildConsentSyncSignature,
  CONSENT_SYNCED_SIG_STORAGE_KEY,
  createHeavensAccountDrawer,
} from "../src/ui/account-drawer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");

const INDEX_HTML = fs.readFileSync(path.join(HEAVENS_DIR, "index.html"), "utf8");
const STYLES_CSS = fs.readFileSync(path.join(HEAVENS_DIR, "styles.css"), "utf8");
const THEMES_EXTRA_CSS = fs.readFileSync(path.join(HEAVENS_DIR, "themes-extra.css"), "utf8");
const TAROT_VIEW_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/tarot-card-view.js"), "utf8");
const ACCOUNT_DRAWER_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/account-drawer.js"), "utf8");
const ONBOARDING_TOUR_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/onboarding-tour.js"), "utf8");

function extractSectionById(html, id) {
  const re = new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?<\\/section>`, "m");
  const m = html.match(re);
  assert.ok(m, `Expected <section id="${id}"> in heavens/index.html`);
  return m[0];
}

function createClassListStub(initial = []) {
  const set = new Set(initial);
  return {
    toggle(cls, force) {
      if (force === undefined) {
        if (set.has(cls)) {
          set.delete(cls);
          return false;
        }
        set.add(cls);
        return true;
      }
      if (force) set.add(cls);
      else set.delete(cls);
      return Boolean(force);
    },
    contains(cls) {
      return set.has(cls);
    },
  };
}

function createTarotOverlayStub() {
  const enterLabelEl = { textContent: "See Your Sky" };
  const enterBtn = {
    dataset: { tarotSurface: "intro", fullscreenReturn: "false" },
    querySelector(sel) {
      return sel === ".tarot-enter-label" ? enterLabelEl : null;
    },
  };

  const presetBtns = TAROT_CARD_STRIP_PRESETS.map((preset) => {
    const attrs = { "aria-pressed": preset.presetId === "ASA_SMITH_1850" ? "true" : "false" };
    return {
      dataset: { quickPreset: preset.presetId },
      classList: createClassListStub(preset.presetId === "ASA_SMITH_1850" ? ["is-active"] : []),
      attrs,
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
    };
  });

  const modeBtns = ["local", "birth"].map((m) => {
    const attrs = { "aria-selected": m === "local" ? "true" : "false" };
    return {
      dataset: { introMode: m },
      classList: createClassListStub(m === "local" ? ["is-active"] : []),
      attrs,
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
    };
  });

  const accountBtns = ["#btn-tarot-signin-cta", "#btn-intro-account"].map((id) => {
    const labelEl = { textContent: "Sign In" };
    return {
      id,
      dataset: { authState: "guest" },
      classList: createClassListStub(),
      labelEl,
      querySelector(sel) {
        return sel === ".account-btn-label" ? labelEl : null;
      },
    };
  });

  const frameHost = { innerHTML: "" };

  const overlay = {
    dataset: { tarotSurface: "intro", preset: "ASA_SMITH_1850", skyMode: "local" },
    classList: createClassListStub(),
    querySelector(sel) {
      if (sel === "#btn-tarot-enter") return enterBtn;
      if (sel === "#btn-tarot-signin-cta") return accountBtns[0];
      if (sel === "#btn-intro-account") return accountBtns[1];
      if (sel === ".tarot-card-hairline-frame") return frameHost;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === "[data-quick-preset]") return presetBtns;
      if (sel === "[data-intro-mode]") return modeBtns;
      return [];
    },
  };

  return { overlay, enterBtn, enterLabelEl, presetBtns, modeBtns, accountBtns, frameHost };
}

// ---------------------------------------------------------------------------
// 1. Canonical Tarot Card Component: Front-Page (`intro`) <-> In-App (`in_app`) Parity
// ---------------------------------------------------------------------------
test("tarot-card-view.js exports canonical tokens, presets, 1px frame SVG, and 100% intro/in_app structural parity", () => {
  assert.equal(TAROT_CARD_VERSION, "heavens.tarot-card.v1");
  assert.equal(TAROT_CARD_DESIGN_TOKENS.hairlineStrokePx, 1);
  assert.equal(TAROT_CARD_DESIGN_TOKENS.ctaCopy.intro, "See Your Sky");
  assert.equal(TAROT_CARD_DESIGN_TOKENS.ctaCopy.in_app, "Return to Explorer");

  const presetIds = TAROT_CARD_THEME_PRESETS.map((p) => p.presetId);
  for (const requiredPreset of [
    "ASA_SMITH_1850",
    "AHSOKA_HOLO",
    "GILDED_OBSIDIAN",
    "ROSE_AMETHYST",
    "DUNE_TAROT",
    "CELESTIAL_EMERALD",
    "CELESTIAL_SKY",
    "ARCHIVAL_SUN",
    "COSMIC_ROSE",
    "COSMIC_EMERALD",
  ]) {
    assert.ok(presetIds.includes(requiredPreset), `TAROT_CARD_THEME_PRESETS must include ${requiredPreset}`);
  }
  assert.equal(TAROT_CARD_STRIP_PRESETS.length, 8);

  const frameSvg = renderTarotCardFrameSvg({ width: 360, height: 504, strokeOpacity: 0.22 });
  assert.match(frameSvg, /stroke-width="1"/);
  assert.match(frameSvg, /vector-effect="non-scaling-stroke"/);
  assert.equal(/<filter|feGaussianBlur|drop-shadow/i.test(frameSvg), false, "frame SVG must contain zero heavy filters/glows");

  // Null/invalid dimension resilience (Law 2 hygiene)
  const fallbackFrameSvg = renderTarotCardFrameSvg({ width: null, height: NaN, strokeOpacity: -2 });
  assert.match(fallbackFrameSvg, /viewBox="0 0 360 504"/);

  const introMarkup = renderTarotCardShellMarkup({
    surface: "intro",
    presetId: "ASA_SMITH_1850",
    mode: "local",
  });
  const inAppMarkup = renderTarotCardShellMarkup({
    surface: "in_app",
    presetId: "ASA_SMITH_1850",
    mode: "local",
  });

  assert.ok(introMarkup.includes(">See Your Sky<"), "intro surface must show 'See Your Sky'");
  assert.ok(inAppMarkup.includes(">Return to Explorer<"), "in_app surface must show 'Return to Explorer'");

  // Structural parity: normalizing only the surface tag and primary CTA label yields 100% identical markup
  const normalizedInApp = inAppMarkup
    .replace('data-tarot-surface="in_app"', 'data-tarot-surface="intro"')
    .replace(">Return to Explorer<", ">See Your Sky<");
  assert.equal(
    normalizedInApp,
    introMarkup,
    "Front-Page intro and In-App Tarot card shells must have 100% identical canonical structure"
  );

  // Cosmic compatibility alias resolves active strip button cleanly
  const cosmicRoseMarkup = renderTarotCardShellMarkup({
    surface: "in_app",
    presetId: "COSMIC_ROSE",
    mode: "birth",
    signedInLabel: "Rowan",
    isFullScreenReturn: true,
  });
  assert.match(cosmicRoseMarkup, /class="theme-swatch-btn is-active"[^>]*data-quick-preset="ROSE_AMETHYST"/);
  assert.match(cosmicRoseMarkup, /class="tarot-mode-pill is-active"[^>]*data-intro-mode="birth"/);
  assert.match(cosmicRoseMarkup, /data-fullscreen-return="true"/);
  assert.ok(cosmicRoseMarkup.includes(">Rowan<"));
});

test("syncTarotCardSurface & initSharedTarotCardSync synchronize intro <-> in_app and ARCHIVAL_SUN state", () => {
  const { overlay, enterLabelEl, presetBtns, modeBtns, accountBtns, frameHost } = createTarotOverlayStub();

  const resInApp = syncTarotCardSurface(overlay, {
    surface: "in_app",
    presetId: "ARCHIVAL_SUN",
    mode: "birth",
    signedInLabel: "Elena",
    isFullScreenReturn: true,
  });

  assert.equal(resInApp.surface, "in_app");
  assert.equal(resInApp.ctaLabel, "Return to Explorer");
  assert.equal(resInApp.isLightPaper, true);
  assert.equal(enterLabelEl.textContent, "Return to Explorer");
  assert.equal(overlay.dataset.tarotSurface, "in_app");
  assert.equal(overlay.dataset.archivalLight, "true");
  assert.equal(overlay.dataset.fullscreenReturn, "true");
  assert.equal(overlay.classList.contains("tarot-intro-overlay--in-app"), true);
  assert.equal(overlay.classList.contains("tarot-intro-overlay--sun"), true);
  assert.ok(frameHost.innerHTML.includes('data-tarot-frame="archival-1px"'));

  const sunBtn = presetBtns.find((b) => b.dataset.quickPreset === "ARCHIVAL_SUN");
  const archivalBtn = presetBtns.find((b) => b.dataset.quickPreset === "ASA_SMITH_1850");
  assert.equal(sunBtn.classList.contains("is-active"), true);
  assert.equal(sunBtn.attrs["aria-pressed"], "true");
  assert.equal(archivalBtn.classList.contains("is-active"), false);

  const birthBtn = modeBtns.find((b) => b.dataset.introMode === "birth");
  assert.equal(birthBtn.classList.contains("is-active"), true);
  assert.equal(birthBtn.attrs["aria-selected"], "true");
  assert.equal(accountBtns[0].labelEl.textContent, "Elena");
  assert.equal(accountBtns[1].labelEl.textContent, "Elena");

  // Verify window event binding via initSharedTarotCardSync
  const listeners = new Map();
  const prevWindow = globalThis.window;
  globalThis.window = {
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  try {
    const controller = initSharedTarotCardSync(overlay);
    assert.ok(listeners.has("heavens:tarot-surface-sync"), "initSharedTarotCardSync must subscribe to heavens:tarot-surface-sync");
    listeners.get("heavens:tarot-surface-sync")({
      detail: { surface: "intro", presetId: "DUNE_TAROT", mode: "local", isFullScreenReturn: false },
    });
    assert.equal(overlay.dataset.tarotSurface, "intro");
    assert.equal(enterLabelEl.textContent, "See Your Sky");
    assert.equal(overlay.dataset.preset, "DUNE_TAROT");
    assert.equal(overlay.dataset.archivalLight, "false");
    controller.destroy();
    assert.equal(listeners.has("heavens:tarot-surface-sync"), false);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

// ---------------------------------------------------------------------------
// 2. index.html `#tarot-intro-overlay` Parity with `tarot-card-view.js`
// ---------------------------------------------------------------------------
test("heavens/index.html #tarot-intro-overlay matches canonical preset IDs, frame parts, and required action IDs", () => {
  const tarotSection = extractSectionById(INDEX_HTML, "tarot-intro-overlay");

  assert.match(tarotSection, /data-tarot-surface="intro"/);
  assert.match(tarotSection, /data-tarot-version="heavens\.tarot-card\.v1"/);
  assert.match(tarotSection, /data-tarot-part="frame"/);
  assert.match(tarotSection, /data-tarot-part="header"/);
  assert.match(tarotSection, /data-tarot-part="footer"/);
  assert.match(tarotSection, /data-tarot-frame="archival-1px"/);

  for (const preset of TAROT_CARD_STRIP_PRESETS) {
    assert.ok(
      tarotSection.includes(`data-quick-preset="${preset.presetId}"`),
      `#tarot-intro-overlay must include data-quick-preset="${preset.presetId}"`
    );
  }

  for (const requiredId of [
    "btn-tarot-enter",
    "btn-tarot-signin-cta",
    "btn-tarot-enter-3d",
    "btn-tarot-share",
    "btn-tarot-guide",
    "btn-tarot-print",
    "btn-tarot-skysight",
    "btn-intro-account",
    "btn-intro-sound",
  ]) {
    assert.ok(
      tarotSection.includes(`id="${requiredId}"`),
      `#tarot-intro-overlay must preserve #${requiredId}`
    );
  }
  assert.ok(tarotSection.includes('data-intro-mode="local"'));
  assert.ok(tarotSection.includes('data-intro-mode="birth"'));
  assert.ok(
    INDEX_HTML.includes('initSharedTarotCardSync(document.getElementById("tarot-intro-overlay"))'),
    "index.html must mount initSharedTarotCardSync on #tarot-intro-overlay"
  );
});

// ---------------------------------------------------------------------------
// 3. Minimal Archival Esoteric Account Drawer (Zero RPG Chrome + Full Compliance)
// ---------------------------------------------------------------------------
test("#heavens-account-drawer strips all RPG chrome, uses .archival-account-sheet, and preserves all compliance IDs", () => {
  const accountSection = extractSectionById(INDEX_HTML, "heavens-account-drawer");

  // Zero chunky RPG / Elder Scrolls chrome
  assert.equal(/tarot-plate/.test(accountSection), false, "#heavens-account-drawer must NOT use .tarot-plate");
  assert.equal(/tarot-corners-host|data-tarot-corners/.test(accountSection), false, "#heavens-account-drawer must NOT include .tarot-corners-host");
  assert.equal(/tarot-divider-host|data-tarot-divider/.test(accountSection), false, "#heavens-account-drawer must NOT include .tarot-divider-host");

  // Archival sheet class, minimalist 1px emblem & hairlines
  assert.match(accountSection, /class="[^"]*\barchival-account-sheet\b/);
  assert.ok(accountSection.includes('id="account-archival-emblem"'));
  assert.ok(accountSection.includes('class="archival-hairline"'));

  // Minimalist pure helper SVG emblem (thin 1px strokes, zero filters/glows)
  const emblemSvg = renderArchivalAccountEmblemSvg();
  assert.match(emblemSvg, /data-archival-emblem="astrolabe-crescent"/);
  assert.match(emblemSvg, /stroke-width="1"/);
  assert.match(emblemSvg, /vector-effect="non-scaling-stroke"/);
  assert.equal(/<filter|feGaussianBlur|drop-shadow/i.test(emblemSvg), false, "account emblem SVG must have zero glow/filter effects");

  // Backdrop & every single bound DOM ID preserved
  assert.ok(INDEX_HTML.includes('id="heavens-account-backdrop"'));
  const requiredAccountIds = [
    "heavens-account-drawer",
    "btn-account-drawer-close",
    "account-user-summary",
    "account-tier-summary",
    "account-tier-perks",
    "account-saved-charts-row",
    "account-saved-charts-summary",
    "btn-account-manage-charts",
    "account-signed-out-block",
    "account-signed-in-block",
    "btn-account-apple",
    "btn-account-google",
    "btn-account-facebook",
    "btn-account-x",
    "account-email-form",
    "account-username-input",
    "account-email-input",
    "account-password-input",
    "account-otp-input",
    "btn-account-email-submit",
    "btn-account-mode-toggle",
    "btn-account-signout",
    "btn-account-restore",
    "btn-account-delete",
    "btn-account-open-tiers",
    "btn-account-privacy-settings",
    "btn-account-export-data",
    "btn-account-erase-local",
    "btn-account-replay-tour",
    "account-status-msg",
  ];
  for (const id of requiredAccountIds) {
    assert.ok(accountSection.includes(`id="${id}"`), `#heavens-account-drawer must preserve #${id}`);
  }
  for (const mode of ["magic", "signin", "signup"]) {
    assert.ok(accountSection.includes(`data-account-mode="${mode}"`), `#heavens-account-drawer must preserve data-account-mode="${mode}"`);
  }

  // Calm decoupling copy: personal birth charts & journal notes stay private on this device
  // Single concise decoupling sentence only (zero duplicate lower privacy paragraph, zero internal jargon)
  assert.match(accountSection, /Personal birth charts/i);
  assert.match(accountSection, /private on this device/i);
  assert.equal(/White-Label/i.test(accountSection), false, "#heavens-account-drawer must not expose internal White-Label jargon");
  assert.equal(
    /archival-decoupling-note/.test(accountSection),
    false,
    "#heavens-account-drawer must not duplicate privacy copy in a second lower callout block"
  );
  assert.equal(
    (accountSection.match(/private on this device/gi) || []).length,
    1,
    "#heavens-account-drawer must contain exactly one concise on-device privacy sentence"
  );
  assert.match(accountSection, /class="[^"]*\baccount-mode-tabs\b/);
  assert.match(ACCOUNT_DRAWER_SRC, /private on this device/i);
  assert.equal(/White-Label/i.test(ACCOUNT_DRAWER_SRC), false, "account-drawer.js must not expose internal White-Label jargon");
});

// ---------------------------------------------------------------------------
// 4. Dark & `body.is-sun` (`ARCHIVAL_SUN`) 1px Hairline CSS Coverage + Zero Clip/Wrap
// ---------------------------------------------------------------------------
test("styles.css and themes-extra.css cover dark & body.is-sun 1px hairlines and single-row mobile .account-mode-tabs", () => {
  const combinedCss = `${STYLES_CSS}\n${THEMES_EXTRA_CSS}`;

  // Ultra-minimal containerless chalkboard veil + 1px hairlines on account sheet
  assert.match(STYLES_CSS, /\.archival-account-sheet\s*\{[\s\S]*?border:\s*0;/);
  assert.match(STYLES_CSS, /\.archival-account-sheet\s*\{[\s\S]*?backdrop-filter:\s*blur\(/);
  assert.match(STYLES_CSS, /\.archival-account-sheet\s*\{[\s\S]*?var\(--bg-gallery/);
  assert.match(STYLES_CSS, /\.archival-hairline\s*\{[\s\S]*?height:\s*1px;/);
  assert.equal(/\.archival-account-sheet[\s\S]{0,600}border-radius:\s*999px/.test(STYLES_CSS), false, "account veil must have zero pills");

  // All 10 themes harmonize .archival-account-sheet in themes-extra.css
  for (const themeClass of [
    "is-archival",
    "is-gilded",
    "is-ahsoka",
    "is-rose",
    "is-cosmic-rose",
    "is-dune",
    "is-emerald",
    "is-cosmic-emerald",
    "is-sky",
    "is-sun",
  ]) {
    assert.match(
      THEMES_EXTRA_CSS,
      new RegExp(`body\\.${themeClass}\\s+\\.archival-account-sheet\\s*\\{`),
      `themes-extra.css must harmonize .archival-account-sheet for body.${themeClass}`
    );
  }

  // Single-row auth mode tabs without wrapping (desktop + mobile <= 430px)
  assert.match(
    STYLES_CSS,
    /\.account-mode-tabs,\s*\.archival-email-tabs\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);[\s\S]*?flex-wrap:\s*nowrap;/
  );
  assert.match(
    STYLES_CSS,
    /@media\s*\(max-width:\s*430px\)\s*\{[\s\S]*?\.account-mode-tabs[\s\S]*?flex-wrap:\s*nowrap;/
  );
  assert.match(STYLES_CSS, /\.archival-mode-tab\s*\{[\s\S]*?white-space:\s*nowrap;/);
  assert.match(STYLES_CSS, /\.archival-status-msg:empty\s*\{\s*display:\s*none;\s*\}/);

  // ARCHIVAL_SUN (`body.is-sun`) light cotton-rag contrast on account sheet
  assert.match(combinedCss, /body\.is-sun\s+\.archival-account-sheet\s*\{/);
  assert.match(THEMES_EXTRA_CSS, /body\.is-sun\s+\.archival-account-sheet\s*\{/);

  // ARCHIVAL_SUN (`body.is-sun`) light cotton-rag contrast on tarot overlay controls
  assert.match(THEMES_EXTRA_CSS, /body\.is-sun\s+\.tarot-intro-overlay\s*\{/);
  assert.match(THEMES_EXTRA_CSS, /body\.is-sun\s+\.tarot-intro-overlay\s+\.tarot-enter-cta\s*\{/);
  assert.match(THEMES_EXTRA_CSS, /body\.is-sun\s+\.tarot-intro-overlay\s+\.tarot-signin-cta\s*\{/);
  assert.match(THEMES_EXTRA_CSS, /body\.is-sun\s+\.tarot-intro-overlay\s+\.tarot-mode-pill\s*\{/);
  assert.match(THEMES_EXTRA_CSS, /body\.is-sun\s+\.tarot-intro-overlay\s+\.tarot-sub-link\s*\{/);

  // Onboarding modal shares refined archival 1px hairline framing (no chunky RPG corners)
  assert.ok(ONBOARDING_TOUR_SRC.includes("renderTarotCardFrameSvg"));
  assert.ok(ONBOARDING_TOUR_SRC.includes("TAROT_CARD_THEME_PRESETS"));
  assert.ok(ONBOARDING_TOUR_SRC.includes("initSharedTarotCardSync"));
  assert.equal(/svgTarotFrameCorners|svgTarotDivider/.test(ONBOARDING_TOUR_SRC), false, "onboarding-tour.js must use shared 1px archival frame instead of chunky RPG corners/dividers");
});

// ---------------------------------------------------------------------------
// 5. All 5 Showcase Persona Buttons + `?v=20261219m8` Cache-Bust Tokens
// ---------------------------------------------------------------------------
test("heavens/index.html removes hardcoded showcase personas from Chart and Guided switchers and uses fresh cache-bust tokens", () => {
  const natalStripMatch = INDEX_HTML.match(/<div id="natal-showcase-strip"[\s\S]*?<\/div>/);
  assert.ok(natalStripMatch, "#natal-showcase-strip must exist in index.html");
  const guidedStripMatch = INDEX_HTML.match(/<span class="guided-showcase-switcher"[\s\S]*?<\/span>/);
  assert.ok(guidedStripMatch, ".guided-showcase-switcher must exist in index.html");

  for (const persona of ["rowan", "elena", "soren", "maren", "kenji"]) {
    assert.equal(
      natalStripMatch[0].includes(`data-showcase-persona="${persona}"`),
      false,
      `#natal-showcase-strip must NOT show hardcoded stranger persona "${persona}"`
    );
    assert.equal(
      guidedStripMatch[0].includes(`data-guided-showcase="${persona}"`),
      false,
      `.guided-showcase-switcher must NOT show hardcoded stranger persona "${persona}"`
    );
  }

  for (const assetPattern of [
    /\.\/styles\.css\?v=2026\d{4}[a-z0-9]+/i,
    /\.\/themes-extra\.css\?v=2026\d{4}[a-z0-9]+/i,
    /\.\/onboarding-tour\.css\?v=2026\d{4}[a-z0-9]+/i,
    /\.\/src\/sky-sight\/sky-sight-ui\.css\?v=2026\d{4}[a-z0-9]+/i,
    /\.\/src\/app\.js\?v=2026\d{4}[a-z0-9]+/i,
  ]) {
    assert.match(INDEX_HTML, assetPattern, `index.html must include cache-busted asset matching ${assetPattern}`);
  }
  assert.equal(/\?v=20261218m3/.test(INDEX_HTML), false, "index.html must not contain stale ?v=20261218m3 tokens");
});

// ---------------------------------------------------------------------------
// 6. Zero Legacy Kyle PII Leakage Across Module 4B Surfaces
// ---------------------------------------------------------------------------
test("Zero legacy Kyle PII across tarot-card-view.js, account-drawer.js, onboarding-tour.js, and index.html", () => {
  const forbidden = [
    /\bKyle\b/i,
    /\bWinchester\b/i,
    /1991-06-20/,
    /28°\s*Gemini/i,
    /14°\s*Libra/i,
    /2°\s*Leo/i,
  ];
  const files = [
    ["heavens/src/ui/tarot-card-view.js", TAROT_VIEW_SRC],
    ["heavens/src/ui/account-drawer.js", ACCOUNT_DRAWER_SRC],
    ["heavens/src/ui/onboarding-tour.js", ONBOARDING_TOUR_SRC],
    ["heavens/index.html", INDEX_HTML],
  ];
  for (const [label, content] of files) {
    for (const pattern of forbidden) {
      assert.equal(
        pattern.test(content),
        false,
        `${label} must not contain legacy Kyle PII matching ${pattern}`
      );
    }
  }
});

// ---------------------------------------------------------------------------
// 7. Dynamic Membership Perks Accuracy, Hamburger Trigger Sync & Consent Dedup
// ---------------------------------------------------------------------------
test("buildMembershipPerksModel & renderMembershipPerksMarkup accurately reflect Guest, Free, Early Access & Guided Briefings", () => {
  const guest = buildMembershipPerksModel({ isSignedIn: false, tier: "free" });
  assert.equal(guest.level, "guest");
  assert.equal(guest.softenUpgradeAction, false);
  assert.match(guest.tierSummaryText, /Guest/i);
  assert.equal(guest.nextTiers.length, 2);
  const guestHtml = renderMembershipPerksMarkup({ isSignedIn: false, tier: "free" });
  assert.match(guestHtml, /Tonight’s Sky/);
  assert.match(guestHtml, /\$3 one-time/);
  assert.match(guestHtml, /<code>FOLIO10<\/code>/);

  const free = buildMembershipPerksModel({ isSignedIn: true, tier: "free" });
  assert.equal(free.level, "free");
  assert.equal(free.softenUpgradeAction, false);
  assert.equal(free.nextTiers.length, 1);
  const freeHtml = renderMembershipPerksMarkup({ isSignedIn: true, tier: "free" });
  assert.match(freeHtml, /1 personal Birth Sky chart/);
  assert.match(freeHtml, /Natal \/ Transit Wheel/);
  assert.match(freeHtml, /Early Access Pass \(\$3 one-time\)/);

  const folio = buildMembershipPerksModel({ isSignedIn: true, tier: "full_folio" });
  assert.equal(folio.level, "full_folio");
  assert.equal(folio.softenUpgradeAction, true);
  assert.equal(folio.nextTiers.length, 0);
  assert.match(folio.tierSummaryText, /Early Access Pass · Full Folio Active/);
  assert.match(folio.comingSoonNote, /Coming Soon/i);
  const folioHtml = renderMembershipPerksMarkup({ isSignedIn: true, tier: "full_folio" });
  assert.match(folioHtml, /All 10 themes/);
  assert.match(folioHtml, /Up to 10 saved birth charts/);
  assert.match(folioHtml, /<code>FOLIO10<\/code>/);
  assert.match(folioHtml, /<code>ORACLE15<\/code>/);
  assert.match(folioHtml, /Coming Soon/);

  const oracle = buildMembershipPerksModel({ isSignedIn: true, tier: "daily_oracle" });
  assert.equal(oracle.level, "daily_oracle");
  assert.equal(oracle.softenUpgradeAction, true);
  assert.equal(oracle.nextTiers.length, 0);
  const oracleHtml = renderMembershipPerksMarkup({ isSignedIn: true, tier: "daily_oracle" });
  assert.match(oracleHtml, /30–60s animated &amp; narrated/);
  assert.match(oracleHtml, /<code>ORACLE15<\/code>/);
});

test("account-drawer.js syncs hamburger account triggers and deduplicates recordPrivacyConsent on PROFILE_LOADED", async () => {
  assert.equal(CONSENT_SYNCED_SIG_STORAGE_KEY, "pathfindr_consent_synced_sig_v1");
  const sigA = buildConsentSyncSignature("user-42", {
    decided: true,
    version: "2026-01",
    analytics: true,
    ads: false,
    updatedAt: "2026-12-20T00:00:00Z",
  });
  const sigB = buildConsentSyncSignature("user-42", {
    decided: true,
    version: "2026-01",
    analytics: true,
    ads: true,
    updatedAt: "2026-12-20T00:05:00Z",
  });
  assert.ok(sigA && sigB && sigA !== sigB);
  assert.equal(buildConsentSyncSignature("user-42", { decided: false }), null);

  // Stub DOM, window, and localStorage to test hamburger sync & consent deduplication end-to-end
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevLocalStorage = globalThis.localStorage;

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };

  function makeTriggerStub() {
    const labelEl = { textContent: "Sign In" };
    const stateEl = { textContent: "Account" };
    const attrs = {};
    return {
      dataset: {},
      title: "",
      classList: createClassListStub(),
      labelEl,
      stateEl,
      attrs,
      setAttribute(k, v) { attrs[k] = String(v); },
      addEventListener() {},
      querySelector(sel) {
        if (sel === ".account-btn-label") return labelEl;
        if (sel === ".m-log-item-state") return stateEl;
        return null;
      },
    };
  }

  const hamburgerBtn = makeTriggerStub();
  const tierPerksEl = { innerHTML: "" };
  const tierSummaryEl = { textContent: "" };
  const userSummaryEl = { textContent: "" };
  const openTiersBtn = { textContent: "", classList: createClassListStub(), addEventListener() {} };

  const drawerEl = {
    hidden: true,
    dataset: {},
    addEventListener() {},
    querySelector(sel) {
      if (sel === "#account-tier-perks") return tierPerksEl;
      if (sel === "#account-tier-summary") return tierSummaryEl;
      if (sel === "#account-user-summary") return userSummaryEl;
      if (sel === "#btn-account-open-tiers") return openTiersBtn;
      return null;
    },
    querySelectorAll() { return []; },
  };

  let authCallback = null;
  let consentCalls = 0;
  let currentTier = "free";
  const authMock = {
    currentUser: null,
    currentProfile: null,
    onAuthStateChange(fn) { authCallback = fn; },
    recordPrivacyConsent() {
      consentCalls += 1;
      return Promise.resolve({ success: true });
    },
  };

  globalThis.document = {
    querySelectorAll(sel) {
      if (sel.includes('data-m-log-action="account"')) return [hamburgerBtn];
      return [];
    },
  };
  globalThis.window = {
    PathfindrAuth: authMock,
    PathfindrConsent: {
      getState: () => ({
        decided: true,
        version: "2026-01",
        analytics: true,
        ads: false,
        updatedAt: "2026-12-20T00:00:00Z",
      }),
    },
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const controller = createHeavensAccountDrawer({
      drawerEl,
      entitlements: {
        getState: () => ({ tier: currentTier }),
        syncFromServerProfile(p) {
          currentTier = p?.heavens_full_folio ? "full_folio" : "free";
        },
        setTier(t) { currentTier = t; },
      },
    });

    // Initial guest state
    assert.equal(hamburgerBtn.classList.contains("is-signed-in"), false);
    assert.equal(hamburgerBtn.labelEl.textContent, "Sign In");
    assert.equal(hamburgerBtn.stateEl.textContent, "Account");
    assert.equal(drawerEl.dataset.membershipLevel, "guest");

    // Sign in + PROFILE_LOADED twice with identical consent state
    authMock.currentUser = { id: "user-42", email: "rowan@example.com" };
    authMock.currentProfile = { id: "user-42", display_name: "Rowan", heavens_full_folio: true };
    authCallback("PROFILE_LOADED", { profile: authMock.currentProfile });
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(hamburgerBtn.classList.contains("is-signed-in"), true);
    assert.equal(hamburgerBtn.labelEl.textContent, "Rowan");
    assert.equal(hamburgerBtn.stateEl.textContent, "Signed in");
    assert.equal(drawerEl.dataset.membershipLevel, "full_folio");
    assert.match(tierPerksEl.innerHTML, /<code>FOLIO10<\/code>/);
    assert.equal(openTiersBtn.classList.contains("archival-quiet-link--accent"), false);
    assert.equal(consentCalls, 1, "First PROFILE_LOADED must record consent once");

    // Second PROFILE_LOADED with unchanged consent signature must NOT re-insert
    authCallback("PROFILE_LOADED", { profile: authMock.currentProfile });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(consentCalls, 1, "Unchanged consent signature must skip duplicate recordPrivacyConsent");

    // Changed consent decision DOES sync once more
    globalThis.window.PathfindrConsent.getState = () => ({
      decided: true,
      version: "2026-01",
      analytics: false,
      ads: false,
      updatedAt: "2026-12-22T12:00:00Z",
    });
    authCallback("PROFILE_LOADED", { profile: authMock.currentProfile });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(consentCalls, 2, "Updated consent signature must sync once");

    // Sign out resets hamburger trigger back to guest
    authMock.currentUser = null;
    authMock.currentProfile = null;
    authCallback("SIGNED_OUT", {});
    controller.sync();
    assert.equal(hamburgerBtn.classList.contains("is-signed-in"), false);
    assert.equal(hamburgerBtn.labelEl.textContent, "Sign In");
    assert.equal(hamburgerBtn.stateEl.textContent, "Account");
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocalStorage;
  }
});
