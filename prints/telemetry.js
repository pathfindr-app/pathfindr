/* First-party full-funnel behavioral telemetry for Pathfindr (pathfindr.world).
 * Captures page views, Core Web Vitals, section visibility, scroll depth, every UI click,
 * dead/rage clicks, form interactions, JS/image errors, active dwell time, and ecommerce
 * conversion milestones without storing PII, custom map text, or receipt tokens. */
(() => {
  'use strict';
  if (window.PathfindrTelemetry?.__loaded) return;

  const ENDPOINT = '/api/print-campaign-event';
  const VID_KEY = 'pf_vid_v1';
  const VISIT_COUNT_KEY = 'pf_visits_v1';
  const SID_KEY = 'pf_sid_v1';
  const SID_TS_KEY = 'pf_sid_ts_v1';
  const FIRST_ATTR_KEY = 'pf_attr_first_v1';
  const LAST_ATTR_KEY = 'pf_attr_last_v1';
  const FUNNEL_KEY = 'pf_funnel_v1';
  const PAGE_IDX_KEY = 'pf_pidx_v1';
  const PREV_PATH_KEY = 'pf_prev_path_v1';
  const INTERNAL_OPT_OUT_KEY = 'pf_internal_owner_v1';
  const SESSION_TTL_MS = 30 * 60 * 1000;
  const FLUSH_INTERVAL_MS = 4000;
  const FLUSH_BATCH_SIZE = 12;

  // Hashed owner identifiers (FNV-1a 64-bit of "pf_owner_v1:<normalized_email>") + internal auth UIDs.
  // Excludes owner/QA accounts from first-party telemetry, Vercel Analytics, and third-party bridges
  // without exposing personal emails in client-side source.
  const EXCLUDED_OWNER_EMAIL_HASHES = new Set([
    'fe63cce47fdcfdb3', // submerged (submerg5d)
    'a929325463a579e3', // submerged alias
    '90f3b0820d311002', // pathfindr.game
    '36e4d76ab6ad3705', // owner Apple relay
    '6b64af59d8f3b2c0'  // owner business / +qa aliases
  ]);
  const EXCLUDED_OWNER_UIDS = new Set([
    '599b69b4-851a-457f-88c6-015a58f09bb9',
    'a5b04472-79b6-442f-91ba-379082262e93',
    '321cdddd-ec3c-4d8a-812b-d7f10e747dc8',
    '72706c2d-942b-47f1-8821-6e47f64b120d',
    'd8375ad2-ce49-4fda-8b45-812d0c227afa',
    'e9b29cef-50c6-4134-afaa-d7c203a1b4ca'
  ]);

  const SENSITIVE_PARAMS = new Set([
    'token', 'access_token', 'refresh_token', 'key', 'secret',
    'password', 'auth', 'signature', 'email', 'phone',
    'fbclid', 'gclid', 'ttclid', 'msclkid', 'rdt_cid'
  ]);
  const SAFE_QUERY_KEYS = new Set([
    'edition', 'island', 'product', 'size', 'format', 'frame', 'theme',
    'checkout', 'demo', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'cid'
  ]);
  const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const HEX_TOKEN_RE = /\b[a-f0-9]{32,}\b/gi;
  const DEBUG = /[?&]pf_debug=1(?:&|$)/.test(location.search) || window.__PF_TELEMETRY_DEBUG === true;

  function storageGet(store, key) {
    try { return store.getItem(key); } catch { return null; }
  }
  function storageSet(store, key, value) {
    try { store.setItem(key, value); } catch {}
  }
  function storageRemove(store, key) {
    try { store.removeItem(key); } catch {}
  }
  function normalizeOwnerEmail(raw) {
    const s = String(raw || '').trim().toLowerCase();
    const at = s.indexOf('@');
    if (at < 1) return s;
    return s.slice(0, at).replace(/\+.*$/, '') + s.slice(at);
  }
  function hashOwnerEmail(raw) {
    const norm = normalizeOwnerEmail(raw);
    if (!norm) return '';
    const input = 'pf_owner_v1:' + norm;
    let h1 = 0x811c9dc5 >>> 0;
    let h2 = 0x01000193 >>> 0;
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i) & 0xff;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }
  function isExcludedOwnerUser(user) {
    if (!user || typeof user !== 'object') return false;
    const uid = String(user.id || '').trim().toLowerCase();
    if (uid && EXCLUDED_OWNER_UIDS.has(uid)) return true;
    const email = user.email || user.user_metadata?.email || '';
    if (email && EXCLUDED_OWNER_EMAIL_HASHES.has(hashOwnerEmail(email))) return true;
    return false;
  }
  function scanLocalStorageForExcludedAuth() {
    try {
      if (typeof localStorage === 'undefined' || typeof localStorage.length !== 'number') return false;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !/^sb-[a-z0-9-]+-auth-token$/i.test(k)) continue;
        const raw = storageGet(localStorage, k);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          const u = parsed?.user || parsed?.currentSession?.user || parsed?.session?.user || null;
          if (isExcludedOwnerUser(u)) return true;
        } catch {}
      }
    } catch {}
    return false;
  }
  function randomId(prefix) {
    let hex = '';
    try {
      if (crypto && crypto.randomUUID) {
        hex = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      } else if (crypto && crypto.getRandomValues) {
        const bytes = new Uint8Array(8);
        crypto.getRandomValues(bytes);
        hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch {}
    if (!hex) hex = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
    return `${prefix}_${Date.now().toString(36)}_${hex}`;
  }

  function cleanText(raw, max = 100) {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(EMAIL_RE, '[redacted]')
      .replace(HEX_TOKEN_RE, '[redacted]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);
  }

  function cleanPath(rawUrl) {
    try {
      const u = new URL(rawUrl || location.href, location.origin);
      const out = new URLSearchParams();
      for (const [k, v] of u.searchParams.entries()) {
        const lk = k.toLowerCase();
        if (SENSITIVE_PARAMS.has(lk)) continue;
        if (lk === 'code' && /auth-callback/i.test(u.pathname)) continue;
        if (SAFE_QUERY_KEYS.has(lk) || lk === 'code') {
          const cv = cleanText(v, 64);
          if (cv) out.set(k, cv);
        }
      }
      const qs = out.toString();
      return u.pathname + (qs ? '?' + qs : '');
    } catch {
      return location.pathname || '/';
    }
  }

  function detectPageType(pathname = location.pathname) {
    const p = (pathname || '/').replace(/\/+$/, '') || '/';
    if (p === '/') return 'home';
    if (p === '/links' || p === '/stars' || p === '/ig' || p === '/tt' || p === '/yt' || p === '/fb' || p === '/x') return 'links';
    if (p === '/heavens' || p.startsWith('/heavens/')) return 'heavens';
    if (p === '/prints') return 'shop';
    if (p === '/prints/studio') return 'studio';
    if (p === '/prints/builder' || p === '/prints/try/builder') return 'builder';
    if (p === '/prints/islands') return 'islands';
    if (p === '/prints/hawaii') return 'hawaii';
    if (p === '/prints/maui-guide') return 'maui_guide';
    if (p === '/prints/canvas-demo') return 'canvas_demo';
    if (p === '/prints/receipt') return 'receipt';
    if (p === '/prints/policies') return 'policies';
    if (p === '/prints/references') return 'references';
    if (p === '/prints/mug') return 'mug';
    if (p.startsWith('/prints/campaigns/')) return 'campaign';
    if (p === '/game' || p.startsWith('/game/')) return 'game';
    return 'other';
  }

  function detectPlatform(pageType) {
    if (window.Capacitor?.isNativePlatform?.()) return window.Capacitor.getPlatform?.() || 'native';
    return pageType === 'game' ? 'web_game' : 'web_prints';
  }

  function detectDeviceInfo() {
    const ua = navigator.userAgent || '';
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    const device_type = w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';
    let in_app_browser = null;
    if (/Instagram/i.test(ua)) in_app_browser = 'instagram';
    else if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) in_app_browser = 'facebook';
    else if (/Reddit\/|RedditVersion|com\.reddit\.frontpage/i.test(ua)) in_app_browser = 'reddit';
    else if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) in_app_browser = 'tiktok';
    else if (/Twitter|X\//i.test(ua)) in_app_browser = 'x';
    else if (/Snapchat/i.test(ua)) in_app_browser = 'snapchat';
    else if (/Line\//i.test(ua)) in_app_browser = 'line';

    let os = 'other';
    if (/iPhone|iPad|iPod/i.test(ua)) os = 'ios';
    else if (/Android/i.test(ua)) os = 'android';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macos';
    else if (/Windows/i.test(ua)) os = 'windows';
    else if (/Linux/i.test(ua)) os = 'linux';

    let browser = 'other';
    if (in_app_browser) browser = in_app_browser;
    else if (/Edg\//i.test(ua)) browser = 'edge';
    else if (/CriOS|Chrome\//i.test(ua)) browser = 'chrome';
    else if (/FxiOS|Firefox\//i.test(ua)) browser = 'firefox';
    else if (/Safari\//i.test(ua)) browser = 'safari';

    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return {
      device_type,
      os,
      browser,
      in_app_browser,
      viewport_w: w,
      viewport_h: h,
      screen_w: window.screen?.width || 0,
      screen_h: window.screen?.height || 0,
      dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
      touch: ('ontouchstart' in window) || (navigator.maxTouchPoints > 0),
      lang: cleanText(navigator.language || '', 24),
      tz: cleanText(tz, 48),
      conn_type: cleanText(conn?.effectiveType || '', 16) || null
    };
  }

  function classifyChannel(params, refHost, inAppBrowser) {
    const src = (params.utm_source || '').toLowerCase();
    const med = (params.utm_medium || '').toLowerCase();
    const host = (refHost || '').toLowerCase();
    const isRedditSrc = src === 'reddit' || src === 'rdt' || /^r_[a-z0-9_]+$/i.test(src);
    const isRedditRef = /(^|\.)reddit\.com$|(^|\.)redd\.it$|com\.reddit\.frontpage|reddit\.app\.link/.test(host);
    const isRedditIab = inAppBrowser === 'reddit';
    if (params.has_rdt_cid || (isRedditSrc && /cpc|ppc|paid/.test(med))) return 'reddit_ads';
    if (isRedditSrc && /^(dm|chat|pm|message|direct_message)$/.test(med)) return 'reddit_dm';
    if (isRedditSrc || isRedditRef || isRedditIab) return 'reddit_organic';
    const isPaidMed = /paid|cpc|ppc|cpm|ad\b|paidsocial|paid_social/.test(med);
    if (params.has_fbclid || (isPaidMed && /^(fb|ig|meta|facebook|instagram)$/.test(src)) || /paid_social|paidsocial/.test(med)) {
      if (src === 'google' || params.has_gclid) return 'google_ads';
      if (src === 'tiktok' || params.has_ttclid) return 'tiktok_ads';
      return 'meta_ads';
    }
    if (params.has_gclid || (src === 'google' && isPaidMed)) return 'google_ads';
    if (params.has_ttclid || (src === 'tiktok' && isPaidMed)) return 'tiktok_ads';
    if (med === 'email' || params.cid || /email|newsletter|klaviyo|resend/.test(src)) return 'email';
    if (/^(ig|fb|instagram|facebook|tiktok|youtube|yt|x|twitter|threads|pinterest|linktree|beacons|link_hub)$/.test(src) || /instagram|facebook|fb\.com|l\.instagram|l\.facebook|m\.facebook|t\.co|twitter|x\.com|tiktok|pinterest|youtube|linktr\.ee|beacons\.ai/.test(host)) return 'social_organic';
    if (/google\.|bing\.|duckduckgo\.|search\.yahoo|ecosia|perplexity|chatgpt/.test(host)) return 'search_organic';
    if (host && host !== location.hostname) return 'referral';
    return 'direct';
  }

  // Identity & rolling 30-min session across /, /prints/*, and /game
  let visitorId = storageGet(localStorage, VID_KEY);
  let visitCount = Number(storageGet(localStorage, VISIT_COUNT_KEY) || '0') || 0;
  let isReturning = Boolean(visitorId);
  if (!visitorId) {
    visitorId = randomId('v');
    storageSet(localStorage, VID_KEY, visitorId);
  }

  const nowMs = Date.now();
  let sessionId = storageGet(sessionStorage, SID_KEY) || storageGet(localStorage, SID_KEY);
  const lastSidTs = Number(storageGet(localStorage, SID_TS_KEY) || '0') || 0;
  let isNewSession = false;
  if (!sessionId || (lastSidTs && nowMs - lastSidTs > SESSION_TTL_MS)) {
    sessionId = randomId('s');
    isNewSession = true;
    visitCount += 1;
    storageSet(localStorage, VISIT_COUNT_KEY, String(visitCount));
    storageSet(sessionStorage, FUNNEL_KEY, '[]');
    storageSet(sessionStorage, PAGE_IDX_KEY, '0');
  }
  storageSet(sessionStorage, SID_KEY, sessionId);
  storageSet(localStorage, SID_KEY, sessionId);
  storageSet(localStorage, SID_TS_KEY, String(nowMs));

  const pageType = detectPageType();
  const platform = detectPlatform(pageType);
  const currentPath = cleanPath(location.href);
  const prevPath = storageGet(sessionStorage, PREV_PATH_KEY) || null;
  const pageIndex = (Number(storageGet(sessionStorage, PAGE_IDX_KEY) || '0') || 0) + 1;
  storageSet(sessionStorage, PAGE_IDX_KEY, String(pageIndex));
  storageSet(sessionStorage, PREV_PATH_KEY, currentPath);

  const deviceInfo = detectDeviceInfo();

  // Attribution (first-touch + last-touch)
  const sp = new URLSearchParams(location.search);
  let refHost = '';
  try {
    if (document.referrer) {
      const refUrl = new URL(document.referrer);
      if (refUrl.hostname !== location.hostname) refHost = refUrl.hostname.toLowerCase();
    }
  } catch {}

  const freshAttr = {};
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'cid']) {
    const val = sp.get(key);
    if (val && /^[a-zA-Z0-9_.:@-]{1,128}$/.test(val)) freshAttr[key] = val;
  }
  const aliasPath = (location.pathname || '/').replace(/\/+$/, '').toLowerCase();
  const aliasSourceMap = { '/ig': 'instagram', '/tt': 'tiktok', '/yt': 'youtube', '/fb': 'facebook', '/x': 'x' };
  if (!freshAttr.utm_source && aliasSourceMap[aliasPath]) {
    freshAttr.utm_source = aliasSourceMap[aliasPath];
    if (!freshAttr.utm_medium) freshAttr.utm_medium = 'bio';
    if (!freshAttr.utm_campaign) freshAttr.utm_campaign = 'see_your_sky';
  }
  if (sp.has('fbclid')) freshAttr.has_fbclid = true;
  if (sp.has('gclid')) freshAttr.has_gclid = true;
  if (sp.has('ttclid')) freshAttr.has_ttclid = true;
  if (sp.has('rdt_cid')) freshAttr.has_rdt_cid = true;
  if (refHost) freshAttr.referrer_host = refHost;

  let storedLastAttr = {};
  try { storedLastAttr = JSON.parse(storageGet(sessionStorage, LAST_ATTR_KEY) || '{}') || {}; } catch {}
  const hasNewCampaign = Boolean(freshAttr.utm_source || freshAttr.utm_campaign || freshAttr.has_fbclid || freshAttr.has_gclid || freshAttr.has_ttclid || freshAttr.has_rdt_cid || freshAttr.cid);
  const mergedAttr = hasNewCampaign
    ? { ...freshAttr, landing_path: storedLastAttr.landing_path || currentPath }
    : { landing_path: currentPath, ...storedLastAttr, ...freshAttr };
  mergedAttr.channel = classifyChannel(mergedAttr, mergedAttr.referrer_host || refHost, deviceInfo.in_app_browser);
  storageSet(sessionStorage, LAST_ATTR_KEY, JSON.stringify(mergedAttr));

  let firstAttr = null;
  try { firstAttr = JSON.parse(storageGet(localStorage, FIRST_ATTR_KEY) || 'null'); } catch {}
  if (!firstAttr || !firstAttr.channel) {
    firstAttr = { ...mergedAttr, landing_path: currentPath };
    storageSet(localStorage, FIRST_ATTR_KEY, JSON.stringify(firstAttr));
  }

  const sessionStartMs = nowMs;
  const pageLoadMs = performance.now ? performance.now() : 0;
  let activeMs = 0;
  let lastTickMs = Date.now();
  let lastActivityMs = Date.now();
  let isVisible = document.visibilityState !== 'hidden';
  let maxScrollPct = 0;
  let clickCount = 0;
  let interactionCount = 0;
  let deadClickCount = 0;
  let rageClickCount = 0;
  let lastSection = null;
  let exitTarget = null;
  let lastExitTs = 0;

  const sentFunnels = new Set();
  try {
    for (const s of JSON.parse(storageGet(sessionStorage, FUNNEL_KEY) || '[]')) sentFunnels.add(s);
  } catch {}
  const pendingFunnels = [];
  const queue = [];
  let hasSentAnyBatch = false;
  let internalMarkerSent = false;

  // Owner / internal account exclusion (persisted per-browser once detected or toggled via ?pf_opt_out=1)
  const FORCE_TRACK_TEST = sp.get('pf_track_test') === '1';
  if (sp.get('pf_opt_out') === '1') {
    storageSet(localStorage, INTERNAL_OPT_OUT_KEY, '1');
  } else if (sp.get('pf_opt_out') === '0') {
    storageRemove(localStorage, INTERNAL_OPT_OUT_KEY);
  }
  let internalExcluded = false;
  function refreshInternalExclusion(explicitUser = null) {
    if (FORCE_TRACK_TEST) {
      internalExcluded = false;
      return false;
    }
    const matchedUser =
      (explicitUser && isExcludedOwnerUser(explicitUser)) ||
      isExcludedOwnerUser(window.PathfindrAuth?.currentUser) ||
      scanLocalStorageForExcludedAuth();
    if (matchedUser) {
      storageSet(localStorage, INTERNAL_OPT_OUT_KEY, '1');
      internalExcluded = true;
      return true;
    }
    if (storageGet(localStorage, INTERNAL_OPT_OUT_KEY) === '1') {
      internalExcluded = true;
      return true;
    }
    return internalExcluded;
  }
  refreshInternalExclusion();

  function markSessionAsInternalOwner() {
    if (internalMarkerSent || !hasSentAnyBatch) return;
    internalMarkerSent = true;
    try {
      const markerPayload = JSON.stringify({
        session: {
          id: sessionId,
          platform,
          app_version: 'telemetry-v1',
          device_info: {
            visitor_id: visitorId,
            internal_owner: true
          }
        },
        events: [],
        funnels: []
      });
      if (navigator.sendBeacon) {
        if (navigator.sendBeacon(ENDPOINT, new Blob([markerPayload], { type: 'text/plain;charset=UTF-8' }))) return;
      }
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: markerPayload,
        keepalive: true
      }).catch(() => {});
    } catch {}
  }

  function identifyUser(user) {
    if (refreshInternalExclusion(user)) {
      queue.length = 0;
      pendingFunnels.length = 0;
      markSessionAsInternalOwner();
      return true;
    }
    return false;
  }

  function setInternalOptOut(enabled) {
    if (enabled) {
      storageSet(localStorage, INTERNAL_OPT_OUT_KEY, '1');
      internalExcluded = true;
      queue.length = 0;
      pendingFunnels.length = 0;
      markSessionAsInternalOwner();
    } else {
      storageRemove(localStorage, INTERNAL_OPT_OUT_KEY);
      internalExcluded = false;
    }
    return internalExcluded;
  }

  function isInternalExcluded() {
    return refreshInternalExclusion();
  }

  function recordActivity() {
    lastActivityMs = Date.now();
    storageSet(localStorage, SID_TS_KEY, String(lastActivityMs));
  }

  function tickActiveTime() {
    const now = Date.now();
    const delta = now - lastTickMs;
    lastTickMs = now;
    if (isVisible && delta > 0 && delta < 5000 && (now - lastActivityMs) < 30000) {
      activeMs += delta;
    }
    if (activeMs >= 10000 && !sentFunnels.has('site_engaged')) {
      markFunnel('site_engaged');
      track('engaged_10s', { active_ms: Math.round(activeMs), max_scroll_pct: maxScrollPct, interaction_count: interactionCount });
    }
  }
  setInterval(tickActiveTime, 1000);

  function markFunnel(step) {
    if (!step || sentFunnels.has(step) || !isAnalyticsAllowed()) return;
    sentFunnels.add(step);
    pendingFunnels.push(step);
    storageSet(sessionStorage, FUNNEL_KEY, JSON.stringify([...sentFunnels]));
  }

  function baseContext() {
    return {
      visitor_id: visitorId,
      page_type: pageType,
      path: currentPath,
      channel: mergedAttr.channel,
      device_type: deviceInfo.device_type,
      ...(deviceInfo.in_app_browser ? { in_app_browser: deviceInfo.in_app_browser } : {}),
      ...(mergedAttr.utm_source ? { utm_source: mergedAttr.utm_source } : {}),
      ...(mergedAttr.utm_medium ? { utm_medium: mergedAttr.utm_medium } : {}),
      ...(mergedAttr.utm_campaign ? { utm_campaign: mergedAttr.utm_campaign } : {}),
      ...(mergedAttr.utm_content ? { utm_content: mergedAttr.utm_content } : {})
    };
  }

  function isAnalyticsAllowed() {
    if (isInternalExcluded()) return false;
    try {
      if (window.PathfindrConsent) {
        const st = window.PathfindrConsent.getState();
        if (st.isMinor) return false;
        if (st.decided && !st.analytics) return false;
      }
    } catch {}
    return true;
  }

  function isHeavensSurface() {
    try {
      const meta = document.querySelector?.('meta[name="pathfindr-app-surface"]');
      if (meta?.getAttribute?.('content') === 'heavens') return true;
      const p = (location.pathname || '/').replace(/\/+$/, '') || '/';
      return p === '/heavens' || p.startsWith('/heavens/');
    } catch {
      return false;
    }
  }

  function decorateUrl(href, extra = {}) {
    try {
      const url = new URL(href, location.origin);
      if (url.origin !== location.origin) return href;
      const carry = {
        utm_source: mergedAttr.utm_source || '',
        utm_medium: mergedAttr.utm_medium || '',
        utm_campaign: mergedAttr.utm_campaign || '',
        utm_content: mergedAttr.utm_content || '',
        ...extra
      };
      for (const [k, v] of Object.entries(carry)) {
        if (v && !url.searchParams.has(k)) url.searchParams.set(k, String(v).slice(0, 128));
      }
      return url.pathname + url.search + url.hash;
    } catch {
      return href;
    }
  }

  const VA_KEY_EVENTS = new Set([
    'link_hub_view',
    'link_hub_click',
    'heavens_landed',
    'heavens_entered_sky',
    'heavens_birth_sky_opened',
    'heavens_theme_changed',
    'heavens_shop_clicked',
    'heavens_signin_started',
    'heavens_checkout_started',
    'heavens_purchase_verified',
    'store_viewed',
    'store_product_switched',
    'store_sky_configured',
    'store_checkout_click',
    'store_checkout_opened',
    'store_purchase_verified',
    'receipt_purchase_verified',
    'cross_nav_game'
  ]);

  function track(eventName, data = {}, opts = {}) {
    if (!eventName || typeof eventName !== 'string') return;
    if (!isAnalyticsAllowed()) return;
    if (opts.funnelStep) markFunnel(opts.funnelStep);
    const ev = {
      session_id: sessionId,
      event_name: eventName,
      platform,
      app_version: 'telemetry-v1',
      created_at: new Date().toISOString(),
      event_data: {
        ...baseContext(),
        ms_since_load: Math.round((performance.now ? performance.now() : 0) - pageLoadMs),
        ...data
      }
    };
    queue.push(ev);
    if (DEBUG) console.log('%c[PF Telemetry]', 'color:#284d3d;font-weight:700', eventName, ev.event_data);
    try {
      if (window.PathfindrAnalyticsBridge?.capture) {
        window.PathfindrAnalyticsBridge.capture(eventName, ev.event_data);
      }
    } catch {}
    if (VA_KEY_EVENTS.has(eventName) && !opts.skipVa) {
      try {
        if (typeof window.va === 'function') {
          const vaData = {};
          for (const k of ['page_type', 'channel', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'link_id', 'product', 'to_preset', 'provider', 'target_view']) {
            if (ev.event_data[k] !== undefined && ev.event_data[k] !== null && ev.event_data[k] !== '') {
              vaData[k] = String(ev.event_data[k]).slice(0, 64);
            }
          }
          window.va('event', { name: eventName, data: vaData });
        }
      } catch {}
    }
    if (opts.urgent || queue.length >= FLUSH_BATCH_SIZE) {
      flush(Boolean(opts.beacon));
    }
  }

  function buildSessionPayload(ended = false) {
    return {
      id: sessionId,
      platform,
      app_version: 'telemetry-v1',
      total_duration_ms: Math.max(0, Math.round(activeMs)),
      ended,
      device_info: {
        visitor_id: visitorId,
        is_returning: isReturning,
        visit_count: visitCount,
        channel: mergedAttr.channel,
        first_channel: firstAttr?.channel || mergedAttr.channel,
        landing_path: mergedAttr.landing_path || currentPath,
        last_path: currentPath,
        referrer_host: mergedAttr.referrer_host || refHost || null,
        utm_source: mergedAttr.utm_source || null,
        utm_medium: mergedAttr.utm_medium || null,
        utm_campaign: mergedAttr.utm_campaign || null,
        utm_content: mergedAttr.utm_content || null,
        cid: mergedAttr.cid || null,
        has_fbclid: Boolean(mergedAttr.has_fbclid),
        page_count: pageIndex,
        ...deviceInfo
      }
    };
  }

  function flush(useBeacon = false, ended = false) {
    if (!isAnalyticsAllowed()) { queue.length = 0; pendingFunnels.length = 0; return; }
    if (!queue.length && !pendingFunnels.length && !ended) return;
    const events = queue.splice(0, 50);
    const funnels = pendingFunnels.splice(0, 12);
    hasSentAnyBatch = true;
    const payload = JSON.stringify({
      session: buildSessionPayload(ended),
      events,
      funnels
    });
    if (useBeacon && navigator.sendBeacon) {
      const ok = navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
      if (ok) return;
    }
    try {
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {});
    } catch {}
  }

  setInterval(() => flush(false, false), FLUSH_INTERVAL_MS);

  // Page view + initial funnel step
  markFunnel('site_landed');
  if (['studio', 'builder', 'maui_guide'].includes(pageType)) {
    markFunnel('viewed_product');
  }

  const initialSafeQuery = {};
  for (const [k, v] of sp.entries()) {
    const lk = k.toLowerCase();
    if (SAFE_QUERY_KEYS.has(lk)) initialSafeQuery[lk] = cleanText(v, 64);
  }
  const heavensSurface = isHeavensSurface();
  track('page_view', {
    title: cleanText(document.title || '', 120),
    page_index: pageIndex,
    is_entry: pageIndex === 1,
    is_new_session: isNewSession,
    is_returning: isReturning,
    visit_count: visitCount,
    from_path: prevPath,
    referrer_host: refHost || null,
    in_app_browser: deviceInfo.in_app_browser,
    viewport_w: deviceInfo.viewport_w,
    viewport_h: deviceInfo.viewport_h,
    has_fbclid: Boolean(mergedAttr.has_fbclid),
    edition: initialSafeQuery.edition || null,
    island: initialSafeQuery.island || null,
    product: initialSafeQuery.product || null,
    ...(heavensSurface ? { app_surface: 'heavens' } : {})
  });
  if (heavensSurface) {
    track('heavens_landed', {
      is_root: pageType === 'home',
      is_entry: pageIndex === 1,
      direct_sky: !/[?&](?:intro|tarotIntro)=1(?:&|$)/.test(location.search || ''),
      standalone_pwa: Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone)
    }, { funnelStep: 'heavens_landed' });
  }

  // Checkout cancellation detection (universal across studio & builder)
  if (sp.get('checkout') === 'cancelled') {
    track('checkout_cancelled', {
      edition: initialSafeQuery.edition || null,
      island: initialSafeQuery.island || null,
      product: initialSafeQuery.product || null
    }, { funnelStep: 'checkout_cancelled', urgent: true });
  }

  // Scroll depth tracking
  const sentScrollMilestones = new Set();
  function checkScroll() {
    recordActivity();
    const doc = document.documentElement;
    const scrollable = Math.max(1, (doc.scrollHeight || 0) - (window.innerHeight || 0));
    const pct = Math.max(0, Math.min(100, Math.round(((window.scrollY || 0) / scrollable) * 100)));
    if (pct > maxScrollPct) maxScrollPct = pct;
    for (const m of [25, 50, 75, 90, 100]) {
      if (maxScrollPct >= m && !sentScrollMilestones.has(m)) {
        sentScrollMilestones.add(m);
        if (m >= 50) markFunnel('site_engaged');
        track('scroll_milestone', { depth_pct: m, active_ms: Math.round(activeMs) });
      }
    }
  }
  window.addEventListener('scroll', checkScroll, { passive: true });

  // Section visibility tracking (IntersectionObserver)
  function initSectionObserver() {
    if (typeof IntersectionObserver !== 'function') return;
    const targets = document.querySelectorAll(
      'section[id], [data-track-section], .gallery-row[id], .studio-stage, .studio-panel, .studio-quote, .studio-holiday-box, .studio-specs, .game-promo, footer'
    );
    if (!targets.length) return;
    const timers = new Map();
    const seen = new Set();
    const labelFor = (el) => {
      if (el.dataset?.trackSection) return el.dataset.trackSection;
      if (el.id) return el.id;
      if (el.tagName === 'FOOTER') return 'footer';
      const cls = Array.from(el.classList || []).find((c) => /^(studio-|game-|geo-|holiday-|standalone-)/.test(c));
      if (cls) return cls;
      const h = el.querySelector('h1,h2,h3');
      return cleanText(h?.textContent || el.tagName.toLowerCase(), 48);
    };
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        const name = labelFor(el);
        if (!name || seen.has(name)) continue;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
          if (!timers.has(el)) {
            timers.set(el, setTimeout(() => {
              timers.delete(el);
              if (seen.has(name)) return;
              seen.add(name);
              lastSection = name;
              track('section_view', { section: name, max_scroll_pct: maxScrollPct });
              io.unobserve(el);
            }, 450));
          }
        } else if (timers.has(el)) {
          clearTimeout(timers.get(el));
          timers.delete(el);
        }
      }
    }, { threshold: [0.35, 0.6] });
    targets.forEach((el) => io.observe(el));
  }

  // Element helpers for click & friction tracking
  function nearestSection(el) {
    let cur = el;
    while (cur && cur !== document.body) {
      if (cur.dataset?.trackSection) return cur.dataset.trackSection;
      if (cur.id && (cur.tagName === 'SECTION' || cur.tagName === 'HEADER' || cur.tagName === 'FOOTER' || cur.classList?.contains('gallery-row') || cur.classList?.contains('step-panel'))) {
        return cur.id;
      }
      if (cur.tagName === 'HEADER') return 'header';
      if (cur.tagName === 'FOOTER') return 'footer';
      if (cur.classList?.contains('studio-stage')) return 'studio-stage';
      if (cur.classList?.contains('studio-panel')) return 'studio-panel';
      if (cur.classList?.contains('studio-lightbox')) return 'studio-lightbox';
      if (cur.classList?.contains('game-promo')) return 'game-promo';
      cur = cur.parentElement;
    }
    return 'main';
  }

  function elementLabel(el) {
    if (!el) return '';
    if (el.dataset?.trackLabel) return cleanText(el.dataset.trackLabel, 80);
    if (el.getAttribute?.('aria-label')) return cleanText(el.getAttribute('aria-label'), 80);
    if (el.title) return cleanText(el.title, 80);
    if (el.tagName === 'IMG') return cleanText(el.alt || el.src.split('/').pop(), 80);
    const txt = cleanText(el.textContent || '', 80);
    if (txt) return txt;
    return cleanText(el.id || el.name || el.tagName.toLowerCase(), 60);
  }

  // Rage click detector + universal delegated click & dead-click capture
  const recentClicks = [];
  const INTERACTIVE_SELECTOR = 'a[href], button, summary, [role="button"], [role="tab"], [role="link"], label, select, input, textarea, [data-track], .studio-media-wrap';

  document.addEventListener('click', (e) => {
    recordActivity();
    const x = Math.round(e.clientX || 0);
    const y = Math.round(e.clientY || 0);
    const now = Date.now();
    const docH = Math.max(1, document.documentElement.scrollHeight || 1);
    const x_pct = Math.round((x / Math.max(1, window.innerWidth)) * 100);
    const y_pct = Math.round(((y + (window.scrollY || 0)) / docH) * 100);
    const viewport_y_pct = Math.round((y / Math.max(1, window.innerHeight)) * 100);

    // Rage click detection (3+ pointer clicks within 750ms in 45px radius; skip keyboard/synthetic 0,0 & carousel steppers)
    const rawTarget = e.target instanceof Element ? e.target : null;
    if (!rawTarget) return;
    const interactive = rawTarget.closest(INTERACTIVE_SELECTOR);
    const section = nearestSection(interactive || rawTarget);
    const isStepper = Boolean(interactive && interactive.matches('.studio-nav-btn, .studio-lightbox-nav, .palette-arrow, [aria-label*="Previous"], [aria-label*="Next"]'));
    if ((x !== 0 || y !== 0) && !isStepper) {
      while (recentClicks.length && now - recentClicks[0].t > 750) recentClicks.shift();
      recentClicks.push({ x, y, t: now });
      const nearby = recentClicks.filter((c) => Math.hypot(c.x - x, c.y - y) <= 45);
      if (nearby.length === 3) {
        rageClickCount += 1;
        track('rage_click', {
          el_tag: (interactive || rawTarget).tagName.toLowerCase(),
          el_id: (interactive || rawTarget).id || null,
          label: elementLabel(interactive || rawTarget),
          section,
          x_pct,
          y_pct
        }, { urgent: true });
      }
    }

    // Disabled button click = high-signal dead click
    if (interactive && interactive.matches('button:disabled, input:disabled, [aria-disabled="true"]')) {
      deadClickCount += 1;
      track('dead_click', {
        reason: 'disabled_control',
        el_tag: interactive.tagName.toLowerCase(),
        el_id: interactive.id || null,
        label: elementLabel(interactive),
        section,
        x_pct,
        y_pct
      });
      return;
    }

    // Click on non-interactive visual/text element (image, price, heading, card)
    if (!interactive) {
      if (rawTarget.matches('img, h1, h2, h3, h4, figcaption, .studio-card, .studio-quote, .studio-top-price, .holiday-card, .price-sub')) {
        deadClickCount += 1;
        track('dead_click', {
          reason: 'non_interactive',
          el_tag: rawTarget.tagName.toLowerCase(),
          el_id: rawTarget.id || null,
          el_class: cleanText(String(rawTarget.className || ''), 60) || null,
          label: elementLabel(rawTarget),
          section,
          x_pct,
          y_pct
        });
      }
      return;
    }

    clickCount += 1;
    interactionCount += 1;
    if (interactionCount >= 2) markFunnel('site_engaged');

    const el_tag = interactive.tagName.toLowerCase();
    const el_id = interactive.id || null;
    const label = elementLabel(interactive);
    const rawHref = el_tag === 'a' ? interactive.getAttribute('href') : null;
    let href = null;
    let isOutbound = false;
    let contactType = null;

    if (rawHref) {
      if (/^tel:/i.test(rawHref)) contactType = 'phone';
      else if (/^sms:/i.test(rawHref)) contactType = 'sms';
      else if (/^mailto:/i.test(rawHref)) contactType = 'email';
      else if (rawHref.startsWith('#')) href = rawHref;
      else {
        try {
          const parsed = new URL(rawHref, location.origin);
          if (parsed.origin !== location.origin) {
            isOutbound = true;
            href = parsed.hostname + parsed.pathname.slice(0, 80);
            exitTarget = parsed.hostname;
          } else {
            href = cleanPath(parsed.href);
            exitTarget = href;
          }
        } catch {
          href = cleanText(rawHref, 120);
        }
      }
    }

    const trackPayload = {
      el_tag,
      el_id,
      label,
      section,
      href,
      x_pct,
      y_pct,
      viewport_y_pct,
      ...(interactive.dataset?.track ? { track_key: cleanText(interactive.dataset.track, 64) } : {}),
      ...(interactive.dataset?.edition ? { edition: cleanText(interactive.dataset.edition, 64) } : {})
    };

    if (contactType) {
      track('contact_click', { contact_type: contactType, label, section }, { urgent: true });
    } else if (isOutbound) {
      track('outbound_click', trackPayload, { urgent: true, beacon: true });
    } else {
      track('ui_click', trackPayload);
      if (href && (href === '/game' || href.startsWith('/game?'))) {
        track('cross_nav_game', { section, label }, { urgent: true, beacon: true });
      }
    }
  }, true);

  // Form / select / checkbox / details change tracking (never captures personal text input values!)
  const focusTimes = new WeakMap();
  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || !t.matches('input, select, textarea')) return;
    recordActivity();
    focusTimes.set(t, Date.now());
    track('field_focus', {
      el_id: t.id || null,
      el_type: t.getAttribute('type') || t.tagName.toLowerCase(),
      section: nearestSection(t)
    });
  }, true);

  document.addEventListener('focusout', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || !t.matches('input, select, textarea')) return;
    const start = focusTimes.get(t);
    const dwell_ms = start ? Date.now() - start : null;
    const has_value = Boolean((t.value || '').trim().length);
    track('field_blur', {
      el_id: t.id || null,
      el_type: t.getAttribute('type') || t.tagName.toLowerCase(),
      section: nearestSection(t),
      dwell_ms,
      has_value
    });
  }, true);

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    recordActivity();
    interactionCount += 1;
    if (t.tagName === 'SELECT') {
      track('control_change', {
        el_tag: 'select',
        el_id: t.id || null,
        value: cleanText(t.value || '', 64),
        section: nearestSection(t)
      });
    } else if (t.tagName === 'INPUT' && (t.type === 'checkbox' || t.type === 'radio')) {
      track('control_change', {
        el_tag: t.type,
        el_id: t.id || null,
        checked: Boolean(t.checked),
        section: nearestSection(t)
      });
    }
  }, true);

  document.addEventListener('toggle', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.tagName !== 'DETAILS') return;
    recordActivity();
    interactionCount += 1;
    const sum = t.querySelector('summary');
    track('accordion_toggle', {
      el_id: t.id || null,
      label: cleanText(sum?.textContent || '', 80),
      open: Boolean(t.open),
      section: nearestSection(t)
    });
  }, true);

  // Core Web Vitals & Performance
  const vitals = { lcp_ms: null, cls: 0, fcp_ms: null, inp_ms: null };
  try {
    if (typeof PerformanceObserver === 'function') {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) vitals.lcp_ms = Math.round(last.startTime);
      }).observe({ type: 'largest-contentful-paint', buffered: true });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) vitals.cls = Math.round((vitals.cls + entry.value) * 10000) / 10000;
        }
      }).observe({ type: 'layout-shift', buffered: true });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.name === 'first-contentful-paint') vitals.fcp_ms = Math.round(entry.startTime);
        }
      }).observe({ type: 'paint', buffered: true });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration && (!vitals.inp_ms || entry.duration > vitals.inp_ms)) {
            vitals.inp_ms = Math.round(entry.duration);
          }
        }
      }).observe({ type: 'event', buffered: true, durationThreshold: 40 });
    }
  } catch {}

  let vitalsSent = false;
  function sendVitals() {
    if (vitalsSent) return;
    vitalsSent = true;
    const nav = performance.getEntriesByType?.('navigation')?.[0];
    const ttfb_ms = nav ? Math.round(nav.responseStart - nav.requestStart) : null;
    const dom_ready_ms = nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : null;
    const load_ms = nav && nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd - nav.startTime) : null;
    track('web_vitals', {
      ttfb_ms: ttfb_ms >= 0 ? ttfb_ms : null,
      dom_ready_ms: dom_ready_ms >= 0 ? dom_ready_ms : null,
      load_ms: load_ms >= 0 ? load_ms : null,
      fcp_ms: vitals.fcp_ms,
      lcp_ms: vitals.lcp_ms,
      cls: vitals.cls,
      inp_ms: vitals.inp_ms
    });
  }
  window.addEventListener('load', () => setTimeout(sendVitals, 1800), { once: true });

  // Runtime JS, Promise, and broken Image error tracking
  let errorCount = 0;
  window.addEventListener('error', (e) => {
    if (errorCount >= 8) return;
    const t = e.target;
    if (t && t !== window && t.tagName === 'IMG') {
      errorCount += 1;
      track('image_error', {
        src: cleanPath(t.currentSrc || t.src || ''),
        alt: cleanText(t.alt || '', 60),
        section: nearestSection(t)
      });
      return;
    }
    if (e.message) {
      errorCount += 1;
      track('js_error', {
        message: cleanText(e.message, 160),
        source: cleanPath(e.filename || ''),
        line: Number(e.lineno) || null
      }, { urgent: true });
    }
  }, true);

  window.addEventListener('unhandledrejection', (e) => {
    if (errorCount >= 8) return;
    errorCount += 1;
    const msg = e.reason?.message || String(e.reason || 'Unhandled rejection');
    track('unhandled_rejection', { message: cleanText(msg, 160) }, { urgent: true });
  });

  // Accurate exit & visibility tracking (deduplicated across visibilitychange + pagehide)
  function sendExit(trigger) {
    const now = Date.now();
    if (now - lastExitTs < 1500) {
      flush(true, trigger === 'pagehide');
      return;
    }
    lastExitTs = now;
    tickActiveTime();
    if (!vitalsSent) sendVitals();
    const totalMs = Math.max(0, now - sessionStartMs);
    const bounced = pageIndex === 1 && activeMs < 10000 && interactionCount === 0 && maxScrollPct < 50;
    track('page_exit', {
      trigger,
      active_ms: Math.round(activeMs),
      total_ms: totalMs,
      max_scroll_pct: maxScrollPct,
      click_count: clickCount,
      interaction_count: interactionCount,
      dead_click_count: deadClickCount,
      rage_click_count: rageClickCount,
      bounced,
      last_section: lastSection,
      exit_target: exitTarget
    });
    flush(true, trigger === 'pagehide');
  }

  document.addEventListener('visibilitychange', () => {
    isVisible = document.visibilityState !== 'hidden';
    lastTickMs = Date.now();
    if (!isVisible) {
      sendExit('visibility_hidden');
    } else {
      lastExitTs = 0;
      recordActivity();
    }
  });

  window.addEventListener('pagehide', () => {
    sendExit('pagehide');
  });

  // Pointer / key activity listeners to keep active dwell time honest
  for (const evType of ['pointerdown', 'keydown', 'touchstart']) {
    window.addEventListener(evType, recordActivity, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSectionObserver, { once: true });
  } else {
    initSectionObserver();
  }

  const getIdentity = () => ({
    pf_sid: sessionId,
    pf_vid: visitorId,
    channel: mergedAttr.channel,
    first_channel: firstAttr?.channel || mergedAttr.channel,
    utm_source: mergedAttr.utm_source || '',
    utm_medium: mergedAttr.utm_medium || '',
    utm_campaign: mergedAttr.utm_campaign || '',
    utm_content: mergedAttr.utm_content || '',
    landing_path: mergedAttr.landing_path || currentPath,
    referrer_host: mergedAttr.referrer_host || refHost || '',
    referrer: refHost || '',
    in_app_browser: deviceInfo.in_app_browser || ''
  });

  window.PathfindrTelemetry = {
    __loaded: true,
    track,
    funnel: markFunnel,
    flush,
    decorateUrl,
    isAllowed: isAnalyticsAllowed,
    isInternalExcluded,
    identifyUser,
    setInternalOptOut,
    activeMs: () => Math.round(activeMs),
    maxScroll: () => maxScrollPct,
    pageType: () => pageType,
    identity: getIdentity,
    getAttribution: getIdentity
  };
})();
