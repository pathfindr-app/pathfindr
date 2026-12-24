/**
 * Map of the Heavens — Locked Pricing Matrix, Entitlements & PWA Install Controller
 * =================================================================================
 * Pricing Matrix (Locked):
 *   - Guest ($0, no account): Live geolocated Tonight's Sky, Today's Daily Rundown, Archival theme,
 *     live hover/tap previews of paid themes, physical print & merch checkout enabled.
 *   - Free Account ($0): Everything in Guest + 1 personal Birth Sky chart (computed locally on-device)
 *     and saved sky syncing across devices.
 *   - Early Access Pass / Full Folio ($3 one-time introductory rate): All 10 engraved plate themes,
 *     all sky veils, up to 10 saved birth charts, full time travel (24H-1Y), all 6 Leda
 *     guide lessons, + 10% lifetime store savings (FOLIO10).
 *   - Daily Oracle (Monthly — Coming Soon): Everything in Early Access + brief 30–60s animated &
 *     narrated natal chart walkthrough and daily sky briefings + 15% off physical products (ORACLE15).
 *   - Physical Unlock Bonus: Any physical print or heavyweight merch order $49+ unlocks
 *     Early Access / Full Folio for free.
 *
 * Payment Compliance Split:
 *   - Physical goods (ALL platforms — Web, iOS, Android): Stripe Checkout + Apple Pay
 *     (Apple Guideline 3.1.3(e) — 0% Apple cut, IAP prohibited for physical goods).
 *   - Digital goods (Native iOS/Android Capacitor): RevenueCat IAP + mandatory Restore Purchases.
 *   - Digital goods (Web / PWA): Stripe Checkout.
 */

export const HEAVENS_PRICING = Object.freeze({
  PHYSICAL_UNLOCK_THRESHOLD_CENTS: 4900,
  SUB_49_US_SHIPPING_CENTS: 695,
  FULL_FOLIO_DISCOUNT_PCT: 10,
  ORACLE_PHYSICAL_DISCOUNT_PCT: 15,
  tiers: {
    free: {
      id: "free",
      sku: "HVN-DIG-FREE",
      name: "Free Stargazer",
      priceLabel: "$0",
      billing: "free",
      features: ["live_sky", "sun_sign", "lesson_1", "physical_checkout"],
      summary: "Live geolocated Tonight's Sky, daily rundown, and 1 personal Birth Sky chart on-device (no sign-in required).",
    },
    full_folio: {
      id: "full_folio",
      sku: "HVN-DIG-FOLIO",
      name: "Early Access Pass",
      priceCents: 300,
      priceLabel: "$3 one-time",
      introductoryLabel: "Early Access · Introductory Price",
      introductoryNotice: "Introductory early access pass. One-time unlock with no subscription.",
      billing: "one_time",
      discountCode: "FOLIO10",
      physicalDiscountPct: 10,
      features: [
        "live_sky", "sun_sign", "lesson_1", "physical_checkout",
        "all_finishes", "all_veils", "complete_birth_chart",
        "unlimited_profiles", "full_time_travel", "all_guide_lessons",
        "physical_discount_10",
      ],
      summary: "All 10 themes (more coming soon), up to 10 saved birth charts, Leda App Guide & Intro to Astrology 101, and 10% lifetime store savings.",
    },
    daily_oracle: {
      id: "daily_oracle",
      skuMonthly: "HVN-DIG-ORACLE-MO",
      skuAnnual: "HVN-DIG-ORACLE-YR",
      name: "Guided Briefings",
      comingSoon: true,
      monthlyCents: 399,
      annualCents: 2999,
      monthlyLabel: "Coming Soon",
      annualLabel: "Coming Soon",
      billing: "subscription",
      discountCode: "ORACLE15",
      physicalDiscountPct: 15,
      features: [
        "live_sky", "sun_sign", "lesson_1", "physical_checkout",
        "all_finishes", "all_veils", "complete_birth_chart",
        "unlimited_profiles", "full_time_travel", "all_guide_lessons",
        "daily_ai_oracle", "synastry", "physical_discount_15",
      ],
      summary: "Brief 30–60s animated & narrated walkthroughs of your natal chart and daily sky, plus 15% store savings.",
    },
  },
});

export const FREE_MAX_BIRTH_CHARTS = 1;
export const EARLY_ACCESS_MAX_BIRTH_CHARTS = 10;

/**
 * Resolve the active user's maximum saved on-device birth charts.
 * Free accounts get 1 editable personal chart; Early Access / Daily Oracle unlock up to 10.
 */
export function getMaxSavedBirthCharts(entitlementsOrHasFeature) {
  let unlocked = false;
  if (typeof entitlementsOrHasFeature === "function") {
    unlocked = Boolean(entitlementsOrHasFeature("unlimited_profiles"));
  } else if (entitlementsOrHasFeature && typeof entitlementsOrHasFeature.hasFeature === "function") {
    unlocked = Boolean(entitlementsOrHasFeature.hasFeature("unlimited_profiles"));
  } else if (typeof entitlementsOrHasFeature === "boolean") {
    unlocked = entitlementsOrHasFeature;
  } else if (entitlementsOrHasFeature && typeof entitlementsOrHasFeature === "object" && typeof entitlementsOrHasFeature.tier === "string") {
    const tierDef = HEAVENS_PRICING.tiers[entitlementsOrHasFeature.tier];
    unlocked = Boolean(tierDef?.features?.includes("unlimited_profiles"));
  }
  return unlocked ? EARLY_ACCESS_MAX_BIRTH_CHARTS : FREE_MAX_BIRTH_CHARTS;
}

export const ENTITLEMENT_STORAGE_KEY = "pathfindr_heavens_entitlement_v1";
export const PROD_HEAVENS_ORIGIN = "https://www.pathfindr.world";
const WAITLIST_STORAGE_KEY = "pathfindr_heavens_waitlist_v1";
const PROD_PRINTS_API_BASE = `${PROD_HEAVENS_ORIGIN}/api/prints`;

export function isNativeCapacitor() {
  if (typeof window === "undefined") return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  if (window.location?.protocol === "capacitor:") return true;
  return false;
}

export function isNativeIOS() {
  if (!isNativeCapacitor()) return false;
  if (typeof window === "undefined") return false;
  if (window.Capacitor?.getPlatform?.() === "ios") return true;
  if (window.PathfindrConfig?.platform === "ios") return true;
  return window.location?.protocol === "capacitor:";
}

/**
 * Resolve the customer-facing display price for a digital product, keeping Web and iOS cleanly separated.
 * On native iOS, ALWAYS prefers Apple StoreKit's localized priceString from RevenueCat when loaded.
 */
export function getDigitalDisplayPrice(productKey = "heavens_full_folio") {
  const webDefault = HEAVENS_PRICING.tiers.full_folio?.priceLabel || "$3 one-time";
  if (!isNativeIOS()) {
    return {
      shortPrice: webDefault.split(/\s+/)[0] || "$3",
      priceLabel: webDefault,
      source: "web_catalog",
    };
  }
  const targetId =
    (typeof window !== "undefined" && window.PathfindrConfig?.revenuecat?.products?.[productKey]) ||
    productKey;
  const rcProducts =
    typeof window !== "undefined" && Array.isArray(window.PathfindrPayments?.products)
      ? window.PathfindrPayments.products
      : [];
  const rcMatch = rcProducts.find(
    (p) => p?.id === targetId || p?.id === productKey || p?.packageId === productKey
  );
  if (rcMatch?.price) {
    const shortPrice = String(rcMatch.price).trim();
    return {
      shortPrice,
      priceLabel: `${shortPrice} one-time`,
      loading: false,
      source: "app_store_storekit",
    };
  }
  // Apple Guideline 2.3 / 3.1.1: Never flash a hardcoded USD fallback price on iOS before StoreKit returns localized priceString.
  return {
    shortPrice: "",
    priceLabel: "One-time unlock",
    loading: true,
    source: "storekit_pending",
  };
}

/**
 * Single Source of Truth: Resolve `/api/heavens-*` safely for BOTH web origins
 * and Capacitor native WebView origins (`capacitor://localhost` / `https://localhost`).
 */
export function resolveHeavensApiUrl(path = "/api/heavens-leda-narration") {
  const cleanPath = String(path || "").startsWith("/") ? path : `/${path}`;
  if (typeof window !== "undefined") {
    const isNative = isNativeCapacitor();
    const proto = window.location?.protocol || "";
    const host = window.location?.hostname || "";
    if (isNative || proto === "capacitor:" || proto === "file:") {
      const base = (window.PathfindrConfig?.heavensApiOrigin || "https://www.pathfindr.world").replace(/\/$/, "");
      return `${base}${cleanPath}`;
    }
    if (host === "localhost" || host === "127.0.0.1") {
      return cleanPath;
    }
  }
  return cleanPath;
}

/**
 * Resolve `/api/prints` safely for BOTH web origins and Capacitor native WebView origins
 * (`capacitor://localhost` / `https://localhost` inside native iOS/Android shells).
 */
export function resolvePrintsApiUrl(action) {
  const qs = action ? `?action=${encodeURIComponent(action)}` : "";
  if (typeof window !== "undefined") {
    const isNative = isNativeCapacitor();
    const isNativeLocalhost = isNative && (window.location?.hostname === "localhost" || window.location?.protocol === "capacitor:");
    if (isNative || isNativeLocalhost) {
      const configured = window.PathfindrConfig?.stripe?.physicalCheckoutEndpoint || PROD_PRINTS_API_BASE;
      return `${configured.replace(/\?.*$/, "")}${qs}`;
    }
  }
  return `/api/prints${qs}`;
}

/**
 * Map PathfindrPayments.restorePurchases() / activeEntitlements response into canonical Heavens tier.
 */
export function resolveTierFromPaymentsResult(result) {
  if (!result || typeof result !== "object") return null;
  if (["free", "full_folio", "daily_oracle"].includes(result.tier)) {
    return result.tier === "free" ? null : result.tier;
  }
  if (result.hasDailyOracle || result.activeEntitlements?.heavens_daily_oracle) {
    return "daily_oracle";
  }
  if (
    result.hasFullFolio ||
    result.isPremium ||
    result.activeEntitlements?.heavens_full_folio ||
    result.activeEntitlements?.premium
  ) {
    return "full_folio";
  }
  return null;
}

/**
 * Apple Guideline 3.1.3(e) & Google Play compliant payment rail router.
 */
export function getPaymentRail(productKind = "physical") {
  if (productKind === "physical") {
    return "stripe_apple_pay";
  }
  return isNativeCapacitor() ? "revenuecat_iap" : "stripe_checkout";
}

function readStoredEntitlement() {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(ENTITLEMENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && ["free", "full_folio", "daily_oracle"].includes(parsed.tier)) {
      return parsed;
    }
  } catch {}
  return null;
}

function writeStoredEntitlement(state) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(ENTITLEMENT_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {}
}

export function createEntitlementController({ enforceGate = true } = {}) {
  let state = readStoredEntitlement() || {
    tier: "free",
    unlockedVia: null,
    orderId: null,
    printCreditAvailable: false,
    updatedAt: null,
  };
  let gateEnforced = Boolean(enforceGate);
  const listeners = new Set();

  // Detect Stripe checkout / physical unlock return and schedule verified server entitlement refresh (NEVER self-grant from URL params!)
  let pendingCheckoutVerify = false;
  if (typeof window !== "undefined") {
    try {
      const sp = new URLSearchParams(window.location.search);
      const isLocalDev = /^(localhost|127\.0\.0\.1)$/i.test(window.location?.hostname || "");
      if (sp.get("paywall") === "1") gateEnforced = true;
      else if (isLocalDev && sp.get("paywall") === "0") gateEnforced = false;
      if (sp.get("checkout") === "success" || sp.has("session_id")) {
        pendingCheckoutVerify = true;
      }
    } catch {}
  }

  function emit() {
    for (const fn of listeners) {
      try { fn(getState()); } catch {}
    }
  }

  function getState() {
    return {
      ...state,
      gateEnforced,
      nativeApp: isNativeCapacitor(),
      physicalPaymentRail: getPaymentRail("physical"),
      digitalPaymentRail: getPaymentRail("digital"),
    };
  }

  function hasFeature(featureKey) {
    // Preserve all free / QA workflows when paywall gate is explicitly disabled in local dev
    if (!gateEnforced) return true;
    const tierDef = HEAVENS_PRICING.tiers[state.tier] || HEAVENS_PRICING.tiers.free;
    return tierDef.features.includes(featureKey);
  }

  function requireFeature(featureKey, onLocked = null) {
    if (hasFeature(featureKey)) return true;
    const requiredTier = HEAVENS_PRICING.tiers.full_folio.features.includes(featureKey)
      ? "full_folio"
      : "daily_oracle";
    if (typeof onLocked === "function") {
      try { onLocked({ featureKey, requiredTier, currentTier: state.tier }); } catch {}
    }
    return false;
  }

  function getPhysicalPerk() {
    if (isNativeIOS()) return null;
    if (state.tier === "daily_oracle") {
      return {
        code: "ORACLE15",
        label: "15% Daily Oracle Member Savings",
        type: "percent",
        value: 15,
      };
    }
    if (state.tier === "full_folio") {
      return {
        code: "FOLIO10",
        label: "10% Lifetime Early Access Savings",
        type: "percent",
        value: 10,
      };
    }
    return null;
  }

  function applyPhysicalOrderUnlock(totalCents, orderId = null) {
    if (Number(totalCents) >= HEAVENS_PRICING.PHYSICAL_UNLOCK_THRESHOLD_CENTS && state.tier === "free") {
      state = {
        ...state,
        tier: "full_folio",
        unlockedVia: "physical_order_49_plus",
        orderId,
        printCreditAvailable: false,
        updatedAt: new Date().toISOString(),
      };
      writeStoredEntitlement(state);
      emit();
      return true;
    }
    return false;
  }

  function setTier(tier, { unlockedVia = "manual", printCreditAvailable = false } = {}) {
    if (!["free", "full_folio", "daily_oracle"].includes(tier)) return;
    state = {
      ...state,
      tier,
      unlockedVia,
      printCreditAvailable: tier === "full_folio" ? Boolean(printCreditAvailable) : false,
      updatedAt: new Date().toISOString(),
    };
    writeStoredEntitlement(state);
    emit();
  }

  function applyPaymentsEntitlementResult(result, unlockedVia = "payments_sync", { authoritative = false } = {}) {
    const resolvedTier = resolveTierFromPaymentsResult(result);
    if (resolvedTier) {
      setTier(resolvedTier, {
        unlockedVia,
        printCreditAvailable: !isNativeIOS() && resolvedTier === "full_folio" && state.tier === "free",
      });
      return resolvedTier;
    }
    if (authoritative) {
      // Server/store confirmed no active paid entitlement — override any tampered localStorage cache!
      setTier("free", { unlockedVia, printCreditAvailable: false });
      return "free";
    }
    return null;
  }

  /**
   * Authoritatively reconcile client entitlement state with a server `public.users` profile.
   * On web, overrides any tampered localStorage tier (including downgrading to `free`).
   * On native Capacitor (iOS/Android), takes the UNION (highest tier) of Supabase profile AND
   * live verified RevenueCat `activeEntitlements` so an Apple/Google IAP is NEVER revoked while
   * the webhook syncs asynchronously or for Guest-to-Account upgrades!
   */
  function syncFromServerProfile(profile, { source = "server_profile" } = {}) {
    let serverTier = "free";
    let printCreditAvailable = false;
    if (profile && typeof profile === "object") {
      const oracleExp = profile.heavens_daily_oracle_expires_at
        ? Date.parse(profile.heavens_daily_oracle_expires_at)
        : NaN;
      const hasDailyOracle = Number.isFinite(oracleExp) && oracleExp > Date.now();
      const hasFullFolio = Boolean(hasDailyOracle || profile.heavens_full_folio || profile.has_purchased);
      serverTier = hasDailyOracle ? "daily_oracle" : (hasFullFolio ? "full_folio" : "free");
      printCreditAvailable = !isNativeIOS() && serverTier === "full_folio" && profile.print_credit_redeemed !== true;
    }

    let finalTier = serverTier;
    let finalSource = source;
    if (isNativeCapacitor() && typeof window !== "undefined") {
      const nativeEnts = window.PathfindrPayments?.activeEntitlements || null;
      const nativeTier = resolveTierFromPaymentsResult({ activeEntitlements: nativeEnts }) || "free";
      const rank = { free: 0, full_folio: 1, daily_oracle: 2 };
      if ((rank[nativeTier] || 0) > (rank[finalTier] || 0)) {
        finalTier = nativeTier;
        finalSource = "revenuecat_union";
      }
    }

    setTier(finalTier, {
      unlockedVia: finalSource,
      printCreditAvailable: finalTier === "full_folio" && printCreditAvailable,
    });
    return finalTier;
  }

  async function refreshNativeEntitlements() {
    if (!isNativeIOS()) {
      return { restored: state.tier !== "free", rail: getPaymentRail("digital"), tier: state.tier };
    }
    try {
      const profile = typeof window !== "undefined" ? window.PathfindrAuth?.currentProfile : null;
      if (typeof window !== "undefined" && window.PathfindrPayments?.refreshNativeEntitlements) {
        const res = await window.PathfindrPayments.refreshNativeEntitlements();
        if (res && typeof res === "object" && !res.error) {
          const normalized =
            res.activeEntitlements ||
            res.tier ||
            res.hasFullFolio !== undefined ||
            res.hasDailyOracle !== undefined
              ? res
              : { activeEntitlements: res };
          applyPaymentsEntitlementResult(normalized, "revenuecat_refresh", {
            authoritative: !profile && res.authoritative === true,
          });
        }
      }
      if (profile) {
        syncFromServerProfile(profile);
      }
      return { restored: state.tier !== "free", rail: getPaymentRail("digital"), tier: state.tier };
    } catch (err) {
      return { restored: state.tier !== "free", rail: getPaymentRail("digital"), tier: state.tier, error: err?.message || null };
    }
  }

  async function restorePurchases() {
    if (typeof window !== "undefined" && window.PathfindrPayments?.restorePurchases) {
      try {
        const restored = await window.PathfindrPayments.restorePurchases();
        const authoritative = Boolean(restored && restored.success === true && !restored.error);
        const nativeIOS = isNativeIOS();
        const mappedTier = applyPaymentsEntitlementResult(
          restored,
          isNativeCapacitor() ? "revenuecat_restore" : "account_restore",
          // On iOS, never wipe a valid server-synced web entitlement when StoreKit returns free
          { authoritative: nativeIOS ? false : authoritative }
        );
        if (nativeIOS && window.PathfindrAuth?.currentProfile) {
          syncFromServerProfile(window.PathfindrAuth.currentProfile);
        } else if (nativeIOS && authoritative && (!mappedTier || mappedTier === "free") && !window.PathfindrAuth?.currentUser) {
          setTier("free", { unlockedVia: "revenuecat_restore" });
        }
        return {
          restored: Boolean((mappedTier && mappedTier !== "free") || state.tier !== "free"),
          rail: getPaymentRail("digital"),
          tier: state.tier,
          error: restored?.error || null,
        };
      } catch (err) {
        return {
          restored: state.tier !== "free",
          rail: getPaymentRail("digital"),
          tier: state.tier,
          error: err?.message || "Could not restore purchases right now.",
        };
      }
    }
    return { restored: state.tier !== "free", rail: getPaymentRail("digital"), tier: state.tier };
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Listen for live entitlement updates dispatched by payments.js (e.g. native RevenueCat purchase/restore)
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pathfindr:entitlement-updated", (ev) => {
      const detail = ev?.detail;
      if (detail && typeof detail === "object") {
        if (detail.tier === "free" && detail.reset === true) {
          setTier("free", { unlockedVia: detail.source || "entitlement_reset" });
          return;
        }
        const mapped = applyPaymentsEntitlementResult(detail, detail.source || "entitlement_event");
        if (mapped) return;
      }
      const stored = readStoredEntitlement();
      if (stored && stored.tier !== state.tier) {
        state = { ...state, ...stored };
        emit();
      }
    });

    if (pendingCheckoutVerify || state.tier !== "free") {
      window.addEventListener("load", () => {
        // Apple 3.1.1: Never auto-call Purchases.restorePurchases() on cold iOS launch (pops Apple ID prompts & can overwrite web tiers).
        if (isNativeIOS()) {
          refreshNativeEntitlements().catch(() => {});
          return;
        }
        // Avoid racing before PathfindrAuth.init() finishes on web (app.js handles post-init checkout verification)
        if (!isNativeCapacitor() && window.PathfindrAuth && !window.PathfindrAuth.initialized) return;
        restorePurchases().catch(() => {});
      }, { once: true });
    }
  }

  return {
    getState,
    hasFeature,
    requireFeature,
    getPhysicalPerk,
    applyPhysicalOrderUnlock,
    applyPaymentsEntitlementResult,
    syncFromServerProfile,
    setTier,
    setGateEnforced(v) { gateEnforced = Boolean(v); emit(); },
    refreshNativeEntitlements,
    restorePurchases,
    needsCheckoutVerify: () => pendingCheckoutVerify,
    onChange,
  };
}

/**
 * Progressive Web App Install & Native App Store Waitlist Drawer Controller.
 * Registers `./sw.js`, captures `beforeinstallprompt`, detects iOS/Android/Standalone,
 * and powers the subtle box-free esoteric "Install App / Native Coming Soon" drawer.
 */
export function createPwaController({
  drawerEl,
  backdropEl,
  openBtns = [],
  closeBtn = null,
  installBtn = null,
  statusEl = null,
  iosStepsEl = null,
  waitlistForm = null,
  waitlistEmailInput = null,
  waitlistStatusEl = null,
  onOpen = null,
} = {}) {
  let deferredPrompt = null;
  let isOpen = false;

  // Never expose PWA Home-Screen install or "Native App Store & Google Play Coming Soon" inside a native Capacitor app!
  if (isNativeCapacitor()) {
    for (const btn of openBtns) {
      if (btn) btn.hidden = true;
    }
    if (drawerEl) drawerEl.hidden = true;
    if (backdropEl) backdropEl.hidden = true;
    return {
      open: () => {},
      close: () => {},
      isOpen: () => false,
    };
  }

  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const isIos = /iPad|iPhone|iPod/.test(ua) || (typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = typeof window !== "undefined" && (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.navigator?.standalone === true
  );

  // Register clean static + network-first HTML service worker (web/PWA only, skipped inside native Capacitor)
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator && !isNativeCapacitor()) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).catch(() => {});
    }, { once: true });
  }

  function syncUi() {
    if (installBtn) {
      installBtn.hidden = isStandalone || (!deferredPrompt && isIos);
      installBtn.textContent = deferredPrompt ? "Install Heavens App" : "Add to Home Screen";
    }
    if (iosStepsEl) {
      iosStepsEl.hidden = isStandalone || (!isIos && Boolean(deferredPrompt));
    }
    if (statusEl) {
      if (isStandalone) {
        statusEl.textContent = "Installed on your home screen. Live sky updates arrive automatically.";
      } else if (deferredPrompt) {
        statusEl.textContent = "Ready to install directly as a full-screen standalone app.";
      } else if (isIos) {
        statusEl.textContent = "Install free on iOS Safari right now — full-screen sky with zero browser bars.";
      } else {
        statusEl.textContent = "Add Map of the Heavens to your home screen for instant offline ephemeris access.";
      }
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPrompt = e;
      syncUi();
    });
    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      if (statusEl) statusEl.textContent = "Map of the Heavens has been installed.";
      if (installBtn) installBtn.hidden = true;
    });
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    if (isOpen && typeof onOpen === "function") onOpen();
    if (drawerEl) drawerEl.hidden = !isOpen;
    if (backdropEl) backdropEl.hidden = !isOpen;
    syncUi();
  }

  for (const btn of openBtns) {
    btn?.addEventListener("click", () => setOpen(true));
  }
  closeBtn?.addEventListener("click", () => setOpen(false));
  backdropEl?.addEventListener("click", () => setOpen(false));

  installBtn?.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try {
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === "accepted" && statusEl) {
          statusEl.textContent = "Installing Map of the Heavens to your home screen...";
        }
      } catch {}
      deferredPrompt = null;
      syncUi();
      return;
    }
    if (iosStepsEl) iosStepsEl.hidden = false;
  });

  // Restore saved waitlist email state
  try {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(WAITLIST_STORAGE_KEY) : null;
    if (saved && waitlistStatusEl) {
      waitlistStatusEl.textContent = `You're on the Native App Store list (${saved}).`;
    }
  } catch {}

  waitlistForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = String(waitlistEmailInput?.value || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      if (waitlistStatusEl) waitlistStatusEl.textContent = "Please enter a valid email address.";
      return;
    }
    const submitBtn = waitlistForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    if (waitlistStatusEl) waitlistStatusEl.textContent = "Reserving your early-access spot\u2026";
    try {
      const res = await fetch(resolvePrintsApiUrl("waitlist"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, platform: isIos ? "ios" : "android" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false || json?.persisted === false) {
        if (waitlistStatusEl) {
          waitlistStatusEl.textContent = json?.error || "Could not save your signup right now. Please try again shortly.";
        }
        return;
      }
      try {
        if (typeof localStorage !== "undefined") localStorage.setItem(WAITLIST_STORAGE_KEY, email);
      } catch {}
      if (waitlistStatusEl) waitlistStatusEl.textContent = "Reserved — we'll notify you when Native iOS & Android launch.";
      if (waitlistEmailInput) waitlistEmailInput.value = "";
    } catch {
      if (waitlistStatusEl) waitlistStatusEl.textContent = "Network unavailable — please retry when online to reserve your spot.";
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  syncUi();
  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    isOpen: () => isOpen,
  };
}
