/**
 * Map of the Heavens — Privacy-Respecting Analytics, Attribution & Pixel Bridge
 * =============================================================================
 * Wires all Pathfindr production measurement stacks cleanly into `/heavens/`:
 *   1. Vercel Web Analytics (`/_vercel/insights/script.js`)
 *   2. First-Party Telemetry (`/prints/telemetry.js` -> `/api/print-campaign-event`)
 *   3. Meta Pixel `2536987270098224` (`/prints/ads.js`, strictly opt-in + GPC/DNT)
 *   4. Configurable TikTok Pixel (`ttq`, enabled via `window.PATHFINDR_TIKTOK_PIXEL_ID`
 *      or `<meta name="tiktok-pixel-id" content="...">`, strictly opt-in + GPC/DNT)
 *
 * Global Compliance & App Store Guarantees:
 *   - Native WebView Pixel Firewall: NEVER loads web Meta/TikTok tracking pixels inside
 *     native iOS/Android Capacitor apps (Apple Guideline 5.1.2 / ATT parity).
 *   - Strict Opt-In (GDPR, UK GDPR, India DPDP Act 2023, Brazil LGPD, CPRA/GPC):
 *     Advertising pixels NEVER fire until affirmative opt-in consent is granted and
 *     neither Global Privacy Control nor minor protection is active.
 *   - Offline / PWA / QA Safe: Skips network scripts when offline or in `?clean=1` / `?benchmark=1`.
 */

import { isNativeCapacitor } from "./entitlements.js";

const META_PIXEL_ID = "2536987270098224";
const INTERNAL_OPT_OUT_KEY = "pf_internal_owner_v1";
const EXCLUDED_OWNER_EMAIL_HASHES = new Set([
  "fe63cce47fdcfdb3",
  "a929325463a579e3",
  "90f3b0820d311002",
  "36e4d76ab6ad3705",
  "6b64af59d8f3b2c0",
]);
const EXCLUDED_OWNER_UIDS = new Set([
  "599b69b4-851a-457f-88c6-015a58f09bb9",
  "a5b04472-79b6-442f-91ba-379082262e93",
  "321cdddd-ec3c-4d8a-812b-d7f10e747dc8",
  "72706c2d-942b-47f1-8821-6e47f64b120d",
  "d8375ad2-ce49-4fda-8b45-812d0c227afa",
  "e9b29cef-50c6-4134-afaa-d7c203a1b4ca",
]);

function hashOwnerEmail(raw) {
  const s = String(raw || "").trim().toLowerCase();
  const at = s.indexOf("@");
  const norm = at < 1 ? s : s.slice(0, at).replace(/\+.*$/, "") + s.slice(at);
  if (!norm) return "";
  const input = "pf_owner_v1:" + norm;
  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x01000193 >>> 0;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

function isExcludedOwnerUser(user) {
  if (!user || typeof user !== "object") return false;
  const uid = String(user.id || "").trim().toLowerCase();
  if (uid && EXCLUDED_OWNER_UIDS.has(uid)) return true;
  const email = user.email || user.user_metadata?.email || "";
  if (email && EXCLUDED_OWNER_EMAIL_HASHES.has(hashOwnerEmail(email))) return true;
  return false;
}

function isInternalOwnerExcluded() {
  try {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location?.search || "");
      if (sp.get("pf_track_test") === "1") return false;
      if (sp.get("pf_opt_out") === "1") {
        try { localStorage.setItem(INTERNAL_OPT_OUT_KEY, "1"); } catch {}
        return true;
      }
      if (window.PathfindrTelemetry?.isInternalExcluded?.()) return true;
      if (isExcludedOwnerUser(window.PathfindrAuth?.currentUser)) {
        try { localStorage.setItem(INTERNAL_OPT_OUT_KEY, "1"); } catch {}
        return true;
      }
    }
    if (typeof localStorage !== "undefined") {
      if (localStorage.getItem(INTERNAL_OPT_OUT_KEY) === "1") return true;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !/^sb-[a-z0-9-]+-auth-token$/i.test(k)) continue;
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          const u = parsed?.user || parsed?.currentSession?.user || parsed?.session?.user || null;
          if (isExcludedOwnerUser(u)) {
            localStorage.setItem(INTERNAL_OPT_OUT_KEY, "1");
            return true;
          }
        } catch {}
      }
    }
  } catch {}
  return false;
}

function isPrivacyBlocked() {
  if (typeof navigator === "undefined") return true;
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === "1") return true;
  try {
    const consent = typeof window !== "undefined" ? window.PathfindrConsent : null;
    if (consent?.getState?.().isMinor) return true;
  } catch {}
  return false;
}

function canUseAnalytics() {
  if (isNativeCapacitor() || isInternalOwnerExcluded()) return false;
  try {
    const consent = typeof window !== "undefined" ? window.PathfindrConsent : null;
    if (consent && typeof consent.getState === "function") {
      const st = consent.getState();
      if (st.isMinor) return false;
      if (st.decided && !st.analytics) return false;
      return true;
    }
  } catch {}
  return !isPrivacyBlocked();
}

export function trackHeavensEvent(eventName, data = {}, opts = {}) {
  if (!eventName || isNativeCapacitor() || !canUseAnalytics()) return;
  try {
    window.PathfindrTelemetry?.track?.(eventName, data, opts);
  } catch {}
}

function canUseAdvertisingPixels() {
  if (isNativeCapacitor() || isInternalOwnerExcluded() || isPrivacyBlocked()) return false;
  try {
    const consent = typeof window !== "undefined" ? window.PathfindrConsent : null;
    if (consent && typeof consent.canUse === "function") {
      return consent.canUse("advertising");
    }
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem("pathfindr-ads-consent-v1") === "yes";
    }
  } catch {}
  return false;
}

function loadScriptQuietly(src, { attrs = {} } = {}) {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      resolve(false);
      return;
    }
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve(true);
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.defer = true;
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

function initTikTokPixel(pixelId) {
  if (!pixelId || typeof window === "undefined" || !canUseAdvertisingPixels()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (window.ttq?.__heavensLoaded) return;

  const w = window;
  w.TiktokAnalyticsObject = "ttq";
  const ttq = (w.ttq = w.ttq || []);
  ttq.methods = [
    "page", "track", "identify", "instances", "debug", "on", "off",
    "once", "ready", "alias", "group", "enableCookie", "disableCookie",
  ];
  ttq.setAndDefer = function (t, e) {
    t[e] = function () {
      t.push([e].concat(Array.prototype.slice.call(arguments, 0)));
    };
  };
  for (let i = 0; i < ttq.methods.length; i++) {
    ttq.setAndDefer(ttq, ttq.methods[i]);
  }
  ttq.instance = function (t) {
    const e = ttq._i[t] || [];
    for (let n = 0; n < ttq.methods.length; n++) ttq.setAndDefer(e, ttq.methods[n]);
    return e;
  };
  ttq.load = function (e, n) {
    const src = "https://analytics.tiktok.com/i18n/pixel/events.js";
    ttq._i = ttq._i || {};
    ttq._i[e] = [];
    ttq._i[e]._u = src;
    ttq._t = ttq._t || {};
    ttq._t[e] = +new Date();
    ttq._o = ttq._o || {};
    ttq._o[e] = n || {};
    loadScriptQuietly(`${src}?sdkid=${encodeURIComponent(e)}&lib=ttq`);
  };
  ttq.__heavensLoaded = true;
  ttq.load(pixelId);
  ttq.page();
}

export function initHeavensAnalytics({ cleanMode = false, isBenchmarkMode = false } = {}) {
  if (typeof window === "undefined" || cleanMode || isBenchmarkMode || isNativeCapacitor()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(window.location.hostname || "")) return;

  let analyticsBooted = false;
  let adPixelsBooted = false;

  const bootAnalyticsIfAllowed = () => {
    if (analyticsBooted || isNativeCapacitor() || !canUseAnalytics()) return;
    analyticsBooted = true;

    // 1. Vercel Web Analytics (web only)
    if (!isNativeCapacitor()) {
      loadScriptQuietly("/_vercel/insights/script.js");
    }

    // 2. First-Party Pathfindr Telemetry (skip duplicate page_view if HTML already booted telemetry.js)
    const alreadyLoaded = Boolean(window.PathfindrTelemetry?.__loaded);
    loadScriptQuietly("/prints/telemetry.js").then((ok) => {
      if (ok && !alreadyLoaded && window.PathfindrTelemetry?.track) {
        window.PathfindrTelemetry.track("heavens_page_view", {
          product: "map_of_the_heavens",
          standalone_pwa: Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator?.standalone),
        });
      }
    });
  };

  const bootAdPixelsIfAllowed = () => {
    if (!canUseAdvertisingPixels()) {
      try {
        if (typeof window.fbq === "function") window.fbq("consent", "revoke");
        if (typeof window.ttq?.disableCookie === "function") window.ttq.disableCookie();
      } catch {}
      return;
    }
    if (adPixelsBooted) {
      try {
        if (typeof window.fbq === "function") window.fbq("consent", "grant");
      } catch {}
      return;
    }
    adPixelsBooted = true;

    // 3. Meta Pixel via /prints/ads.js (preserve heavens URL params & suppress unstyled floating button)
    const savedUrl = window.location.pathname + window.location.search + window.location.hash;
    const beforeBtns = new Set(Array.from(document.querySelectorAll("body > button")));
    loadScriptQuietly("/prints/ads.js").then((ok) => {
      if (!ok) return;
      try {
        if (window.location.pathname + window.location.search + window.location.hash !== savedUrl) {
          window.history.replaceState(null, "", savedUrl);
        }
      } catch {}
      // Hide the plain system-ui button injected by /prints/ads.js so the celestial stage stays pristine;
      // privacy preferences remain callable via PathfindrConsent inside our esoteric drawer.
      for (const btn of Array.from(document.querySelectorAll("body > button"))) {
        if (!beforeBtns.has(btn) && /(Advertising privacy|Your Privacy Choices)/i.test(btn.textContent || "")) {
          btn.hidden = true;
          btn.setAttribute("aria-hidden", "true");
          btn.style.display = "none";
        }
      }
    });

    // 4. Configurable TikTok Pixel (`ttq`)
    const metaPixel = document.querySelector('meta[name="tiktok-pixel-id"]')?.getAttribute("content")?.trim() || "";
    const ttId = String(window.PATHFINDR_TIKTOK_PIXEL_ID || metaPixel || "").trim();
    if (ttId && /^[A-Z0-9]{8,40}$/i.test(ttId)) {
      initTikTokPixel(ttId);
    }
  };

  const start = () => {
    bootAnalyticsIfAllowed();
    bootAdPixelsIfAllowed();
    if (window.PathfindrConsent?.onChange && !window.__heavensConsentSubscribed) {
      window.__heavensConsentSubscribed = true;
      window.PathfindrConsent.onChange(() => {
        bootAnalyticsIfAllowed();
        bootAdPixelsIfAllowed();
      });
    }
  };

  // Defer analytics initialization until after WebGL first paint so zero frame budget is impacted
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(start, { timeout: 2200 });
  } else {
    setTimeout(start, 900);
  }
}

export function collectHeavensAttribution() {
  if (isNativeCapacitor()) return {};
  const out = {};
  try {
    if (canUseAdvertisingPixels()) {
      out.adsConsent = true;
      if (window.PrintAds?.attribution) Object.assign(out, window.PrintAds.attribution());
    }
  } catch {}
  try {
    const sid = sessionStorage.getItem("pf_sid_v1") || localStorage.getItem("pf_sid_v1");
    const vid = localStorage.getItem("pf_vid_v1");
    if (sid) out.pf_sid = sid;
    if (vid) out.pf_vid = vid;
    const lastAttr = JSON.parse(sessionStorage.getItem("pf_attr_last_v1") || "{}");
    if (lastAttr?.channel) out.channel = lastAttr.channel;
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content"]) {
      if (!out[k] && lastAttr?.[k]) out[k] = lastAttr[k];
    }
  } catch {}
  return out;
}

export function trackHeavensViewOrder({ productKind, valueUsd }) {
  if (canUseAnalytics()) {
    try {
      window.PathfindrTelemetry?.track?.("heavens_order_studio_open", {
        product_kind: productKind,
        value_usd: valueUsd,
      }, { funnelStep: "viewed_product" });
    } catch {}
  }
  if (canUseAdvertisingPixels()) {
    try {
      if (typeof window.fbq === "function") {
        window.fbq("track", "ViewContent", {
          content_ids: [productKind || "heavens_poster"],
          content_type: "product",
          value: Number(valueUsd) || 79,
          currency: "USD",
        });
      }
    } catch {}
    try {
      if (typeof window.ttq?.track === "function") {
        window.ttq.track("ViewContent", {
          content_id: productKind || "heavens_poster",
          content_type: "product",
          value: Number(valueUsd) || 79,
          currency: "USD",
        });
      }
    } catch {}
  }
}

export function trackHeavensCheckout({ productKind, sku, valueUsd, size, finish }) {
  const id = sku || productKind || "heavens_poster";
  const val = Number(valueUsd) || 79;
  if (canUseAnalytics()) {
    try {
      window.PathfindrTelemetry?.track?.("heavens_initiate_checkout", {
        product_kind: productKind,
        sku: id,
        size,
        finish,
        value_usd: val,
        meta_pixel_id: META_PIXEL_ID,
      }, { funnelStep: "initiated_checkout", urgent: true });
    } catch {}
  }
  if (canUseAdvertisingPixels()) {
    try {
      if (typeof window.fbq === "function") {
        window.fbq("track", "InitiateCheckout", {
          content_ids: [id],
          content_type: "product",
          value: val,
          currency: "USD",
        });
      }
    } catch {}
    try {
      if (typeof window.ttq?.track === "function") {
        window.ttq.track("InitiateCheckout", {
          content_id: id,
          content_type: "product",
          value: val,
          currency: "USD",
        });
      }
    } catch {}
  }
}
