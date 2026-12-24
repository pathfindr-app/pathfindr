import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  clearPendingGuestBirthProfile,
  consumePendingGuestBirthProfile,
  describeLockedFeatureContext,
  peekPendingGuestBirthProfile,
  PENDING_BIRTH_AUTH_STORAGE_KEY,
  PENDING_GUEST_BIRTH_STORAGE_KEY,
  stashPendingGuestBirthProfile,
} from "../src/ui/membership-veils.js";
import { createEntitlementController, HEAVENS_PRICING } from "../src/ui/entitlements.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

test("Early Access pricing matrix locks $3 one-time introductory rate, 10% lifetime store savings & Coming Soon monthly tier", () => {
  assert.equal(HEAVENS_PRICING.tiers.full_folio.priceCents, 300);
  assert.equal(HEAVENS_PRICING.tiers.full_folio.physicalDiscountPct, 10);
  assert.equal(HEAVENS_PRICING.tiers.full_folio.discountCode, "FOLIO10");
  assert.match(HEAVENS_PRICING.tiers.full_folio.introductoryNotice, /introductory early access/i);
  assert.equal(/\bbeta\b/i.test(HEAVENS_PRICING.tiers.full_folio.introductoryNotice), false, "Apple 2.2: introductoryNotice must not say beta");
  assert.equal(/\bbeta\b/i.test(HEAVENS_PRICING.tiers.full_folio.introductoryLabel), false, "Apple 2.2: introductoryLabel must not say beta");
  const veilsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/membership-veils.js"), "utf8");
  const idxHtml = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  assert.equal(/Early Access Beta/i.test(veilsSrc), false, "Apple 2.2: membership-veils.js must not stamp 'Early Access Beta' onto live DOM");
  assert.equal(/Early Access Beta/i.test(idxHtml), false, "Apple 2.2: index.html must not contain 'Early Access Beta'");
  assert.equal(HEAVENS_PRICING.tiers.daily_oracle.comingSoon, true);
});

test("describeLockedFeatureContext generates calm theme-specific and feature-specific copy", () => {
  const gildedCopy = describeLockedFeatureContext({
    featureKey: "all_finishes",
    presetId: "GILDED_OBSIDIAN",
    label: "Gilded Obsidian",
  });
  assert.match(gildedCopy, /Gilded Obsidian/);
  assert.match(gildedCopy, /Early Access/i);

  const multiBirthCopy = describeLockedFeatureContext({ featureKey: "unlimited_profiles" });
  assert.match(multiBirthCopy, /1 personal birth chart/i);
  assert.equal(PENDING_BIRTH_AUTH_STORAGE_KEY, "pathfindr_pending_birth_after_auth_v1");
});

test("index.html decouples Early Access & Birth Gate from the merch drawer with containerless App Store compliant markup", () => {
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");

  // Merch drawer no longer contains Folio Tiers / membership upsell tab
  assert.equal(html.includes('data-order-tab="membership"'), false);
  assert.equal(html.includes('id="order-pane-membership"'), false);

  // Dedicated minimal veils & feather-light theme preview whisper exist
  assert.ok(html.includes('id="heavens-upgrade-veil"'));
  assert.ok(html.includes('id="heavens-birth-gate-veil"'));
  assert.ok(html.includes('id="theme-preview-whisper"'));

  // Key copy, visual showcase, all 4 OAuth logins & App Store disclosures present
  assert.ok(html.includes("One-time unlock") || html.includes("One-Time Unlock"));
  assert.ok(html.includes("Introductory early access pass"));
  assert.ok(html.includes("Leda App Guide &amp; Intro to Astrology 101"));
  assert.ok(html.includes("Personal Guided Briefings"));
  assert.ok(html.includes("Coming Soon"));
  assert.ok(html.includes("One quiet step to your custom star map"));
  assert.ok(html.includes('id="btn-upgrade-apple"'));
  assert.ok(html.includes('id="btn-upgrade-google"'));
  assert.ok(html.includes('id="btn-upgrade-facebook"'));
  assert.ok(html.includes('id="btn-upgrade-x"'));
  assert.ok(html.includes('id="btn-birth-gate-facebook"'));
  assert.ok(html.includes('id="btn-birth-gate-x"'));
  assert.ok(html.includes("./assets/showcase/theme-archival.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-gilded.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-indigo.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-rose.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-dune.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-emerald.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-sky.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-cosmic-rose.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-cosmic-emerald.jpg"));
  assert.ok(html.includes("./assets/showcase/theme-sun.jpg"));
  assert.ok(html.includes("./assets/showcase/veils-triptych.jpg"));
  assert.ok(html.includes("./assets/showcase/veil-veiled.jpg"));
  assert.ok(html.includes("./assets/showcase/veil-stars.jpg"));
  assert.ok(html.includes("More coming soon"));
  assert.ok(html.includes("Up to 10 Birth Charts"));
  assert.ok(html.includes('id="account-saved-charts-summary"'));
  assert.ok(html.includes('id="btn-account-manage-charts"'));
  assert.ok(html.includes("../prints/assets/mockups/tarot-blender-duo-v2.jpg"));
  assert.ok(html.includes('id="upgrade-veil-scroll"'));
  assert.ok(html.includes('id="btn-upgrade-early-access-mobile"'));
  assert.ok(html.includes("Restore Purchases"));
  assert.ok(html.includes("Preview sample chart"));
  assert.ok(html.includes("Privacy Policy"));
  assert.ok(html.includes("Terms of Service"));
});

test("app.js uses calm theme previews and containerless upgrade/birth veils (never opening merch drawer for membership)", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  assert.equal(appSrc.includes('heavensCommerceStudio.open({ tab: "membership"'), false);
  assert.equal(appSrc.includes('heavensCommerceStudio?.open?.({ tab: "membership"'), false);
  assert.ok(appSrc.includes("createHeavensMembershipVeils"));
  assert.ok(appSrc.includes("startLockedThemePreview"));
  assert.ok(appSrc.includes("endLockedThemePreview"));
  assert.ok(appSrc.includes("requiresBirthAccountGate"));
});

test("styles.css keeps upgrade veil, birth gate veil, and preview whisper strictly box-free & pill-free", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "styles.css"), "utf8");
  const idx = css.indexOf(".heavens-esoteric-veil {");
  assert.ok(idx !== -1, "Missing .heavens-esoteric-veil styles");
  const section = css.slice(idx);
  assert.ok(section.includes("backdrop-filter: blur("));
  assert.equal(section.includes("border-radius: 999px"), false, "Veil styles must not contain pills");
  assert.ok(section.includes(".theme-preview-whisper"));
});

test("Track 4 release hardening: Owner IP rule, ES module identity, SW/HTTP revalidation, /heavens1/ retirement & studio-render CSS", () => {
  const repoRoot = path.resolve(HEAVENS_ROOT, "..");

  // 1. Owner Hard IP Rule: zero clean_png_export on any tier or veil copy
  for (const tier of Object.values(HEAVENS_PRICING.tiers)) {
    assert.equal(tier.features.includes("clean_png_export"), false, `${tier.id} must not expose clean_png_export`);
  }
  const veilsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/membership-veils.js"), "utf8");
  assert.equal(veilsSrc.includes("clean_png_export"), false);
  const indexHtml = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  assert.equal(/clean png export/i.test(indexHtml), false, "index.html must not advertise Clean PNG Export");

  // 2. Single ES module registry identity for tarot-card-view.js
  assert.ok(
    indexHtml.includes('from "./src/ui/tarot-card-view.js";'),
    "index.html must import unversioned ./src/ui/tarot-card-view.js to share WeakMaps with onboarding-tour.js"
  );
  assert.equal(/tarot-card-view\.js\?v=/.test(indexHtml), false, "index.html must not version-fork tarot-card-view.js");

  // 3. vercel.json HTTP revalidation + /heavens1/ 308 retirement
  const vercel = JSON.parse(fs.readFileSync(path.join(repoRoot, "vercel.json"), "utf8"));
  const routes = vercel.routes || [];
  const mustRevalidate = "public, max-age=0, must-revalidate";
  for (const src of ["^/heavens/?$", "^/heavens/sw\\.js$", "^/heavens/(.*\\.(?:html|js|mjs|css|json))$", "^/$"]) {
    const r = routes.find((item) => item.src === src);
    assert.ok(r && r.headers?.["Cache-Control"] === mustRevalidate, `vercel.json missing must-revalidate header on ${src}`);
  }
  for (const src of ["^/heaven1/?$", "^/heavens1/?$"]) {
    const r = routes.find((item) => item.src === src);
    assert.ok(r && r.status === 308 && r.headers?.Location === "/heavens/", `vercel.json must 308 redirect ${src} to /heavens/`);
  }

  // 4. Service worker network-first no-cache + full live src/ precache + updateViaCache: "none"
  const swSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "sw.js"), "utf8");
  assert.match(swSrc, /CACHE_NAME = "heavens-v2026122[1-9]-[a-z0-9-]+"/);
  assert.ok(swSrc.includes('cache: "no-cache"'));
  const entSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/entitlements.js"), "utf8");
  assert.ok(entSrc.includes('updateViaCache: "none"'));

  const liveSrcFiles = [];
  function walkSrc(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walkSrc(full);
      else if (ent.isFile() && ent.name.endsWith(".js") && ent.name !== "planisphere-spandrels.js") {
        liveSrcFiles.push("./" + path.relative(HEAVENS_ROOT, full).replace(/\\/g, "/"));
      }
    }
  }
  walkSrc(path.join(HEAVENS_ROOT, "src"));
  for (const rel of liveSrcFiles) {
    if (rel === "./src/app.js") {
      assert.match(swSrc, /"\.\/src\/app\.js\?v=[a-z0-9]+"/i, "sw.js PRECACHE_URLS missing versioned ./src/app.js");
    } else {
      assert.ok(swSrc.includes(`"${rel}"`), `sw.js PRECACHE_URLS missing live module: ${rel}`);
    }
  }

  // 5. body.is-clean and body.is-studio-render hide all 13 desktop HUD elements
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "styles.css"), "utf8");
  const hudIds = [
    "#fs-control-bar",
    "#fs-tools-dock",
    "#fs-floating-panel",
    "#desktop-veil-toolbar",
    "#desktop-theme-dropdown",
    "#btn-fs-print-shop",
    "#view-orb-instrument",
    "#desktop-compass-orb",
    "#saved-moments-trigger",
    "#sky-zoom-pill",
    "#sky-map-legend",
    "#sky-live-clock",
    "#studio-rail",
  ];
  for (const id of hudIds) {
    assert.ok(css.includes(`body.is-clean ${id}`), `styles.css missing body.is-clean ${id}`);
    assert.ok(css.includes(`body.is-studio-render ${id}`), `styles.css missing body.is-studio-render ${id}`);
  }
});

test("Free entry splash, unlocked Veiled landing, guest 1-chart access, and Pathfindr · See Your Stars preview cards", () => {
  const repoRoot = path.resolve(HEAVENS_ROOT, "..");
  const heavensHtml = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(HEAVENS_ROOT, "styles.css"), "utf8");

  // 1. Entry splash shows PATHFINDR + Circular Star Map intro + Loading your sky...
  assert.ok(heavensHtml.includes('class="sky-intro-map-svg"'));
  assert.ok(heavensHtml.includes('<span class="sky-intro-title">PATHFINDR</span>'));
  assert.ok(heavensHtml.includes('Loading your sky&hellip;'));
  assert.match(appSrc, /mountCircularSkyIntro\(loadingVeil/);
  assert.ok(stylesCss.includes("@keyframes loadingRingSpin"));
  assert.ok(stylesCss.includes("@keyframes loadingStarTwinkle"));

  // 2. Veiled is unlocked for everybody and is the landing default veil
  assert.match(appSrc, /FREE_SKY_VEILS\s*=\s*new Set\(\["figures",\s*"veiled"\]\)/);
  assert.match(appSrc, /let skyVeilMode\s*=\s*"veiled"/);
  assert.match(appSrc, /const initialVeilMode\s*=\s*SKY_VEIL_ORDER\.includes\(initialVeilParam\)\s*\?\s*initialVeilParam\s*:\s*"veiled"/);

  // 3. Guests can enter 1 birth chart without an account
  assert.match(appSrc, /if \(intent === "birth_mode" \|\| intent === "edit_birth" \|\| intent === "first_birth"\)\s*\{\s*return false;\s*\}/);

  // 4. Preview card meta tags say Pathfindr · See Your Stars across main entry HTML pages
  for (const relPath of ["heavens/index.html", "index.html", "links/index.html", "invite/index.html"]) {
    const html = fs.readFileSync(path.join(repoRoot, relPath), "utf8");
    assert.ok(html.includes('<meta property="og:title" content="Pathfindr · See Your Stars" />'), `${relPath} missing og:title Pathfindr · See Your Stars`);
    assert.ok(html.includes('<meta name="twitter:title" content="Pathfindr · See Your Stars" />'), `${relPath} missing twitter:title Pathfindr · See Your Stars`);
  }
});

test("Guest Birth Sky cast stashes pending profile for Save-to-Sign-In and clears cleanly on consume", () => {
  const store = new Map();
  const prevSession = globalThis.sessionStorage;
  try {
    globalThis.sessionStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    assert.equal(PENDING_GUEST_BIRTH_STORAGE_KEY, "pathfindr_pending_guest_birth_v1");
    assert.equal(peekPendingGuestBirthProfile(), null);
    const ok = stashPendingGuestBirthProfile({
      firstName: "Avery",
      dateStr: "1994-07-19",
      timeStr: "08:42:00",
      timeUnknown: false,
      label: "Maui, Hawaiʻi",
      locationName: "MAUI, HAWAIʻI",
      titleLocation: "MAUI",
      latDeg: 20.8893,
      lonDeg: -156.4729,
      ianaTz: "Pacific/Honolulu",
    });
    assert.equal(ok, true);
    const peeked = peekPendingGuestBirthProfile();
    assert.equal(peeked?.firstName, "Avery");
    assert.equal(peeked?.dateStr, "1994-07-19");
    assert.equal(peeked?.isSample, false);
    const consumed = consumePendingGuestBirthProfile();
    assert.equal(consumed?.firstName, "Avery");
    assert.equal(peekPendingGuestBirthProfile(), null);

    stashPendingGuestBirthProfile({ dateStr: "1990-01-01", firstName: "Kai" });
    clearPendingGuestBirthProfile();
    assert.equal(peekPendingGuestBirthProfile(), null);

    const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
    const tourSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/onboarding-tour.js"), "utf8");
    const veilSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/membership-veils.js"), "utf8");
    const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
    assert.ok(appSrc.includes("promptSignInToSaveGuestBirth"));
    assert.ok(appSrc.includes("commitPendingGuestBirthOnAuth"));
    assert.ok(appSrc.includes('intent: "save_birth"'));
    assert.ok(tourSrc.includes("isUnsavedGuestCast"));
    assert.ok(veilSrc.includes('activeBirthIntent === "save_birth"'));
    assert.ok(veilSrc.includes("Save your Birth Sky"));
    assert.ok(html.includes('id="btn-fs-save-birth"'));
    assert.ok(html.includes('id="btn-ribbon-save-birth"'));
  } finally {
    if (prevSession === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = prevSession;
  }
});

test("Native iOS syncFromServerProfile preserves active RevenueCat IAP via union without throwing", () => {
  const prevWindow = globalThis.window;
  try {
    globalThis.window = {
      Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" },
      location: { protocol: "capacitor:", hostname: "localhost" },
      PathfindrPayments: {
        activeEntitlements: { heavens_full_folio: true },
        getActiveEntitlements: async () => ({ heavens_full_folio: true }),
      },
    };
    const ent = createEntitlementController();
    const resolved = ent.syncFromServerProfile(
      { has_purchased: false, heavens_full_folio: false },
      { source: "profile_loaded" }
    );
    assert.equal(resolved, "full_folio", "Native RevenueCat IAP must never be downgraded to free by an unsynced Supabase profile");
    assert.equal(ent.getState().tier, "full_folio");
    assert.equal(ent.getState().unlockedVia, "revenuecat_union");
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
