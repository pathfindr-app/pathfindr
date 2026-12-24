/**
 * Pathfindr Unified Free Analytics Bridge — PostHog + Microsoft Clarity
 * =====================================================================
 * Connects Pathfindr's first-party telemetry (`prints/telemetry.js`) to:
 *   1. PostHog Free Tier (1M events/mo, 5k replays/mo, multi-step UTM funnels)
 *   2. Microsoft Clarity (free forever unlimited replays, heatmaps, dead/rage clicks)
 *
 * Privacy & Compliance Guarantees:
 *   - Native Capacitor WebView firewall: never loads third-party analytics SDKs in iOS/Android apps.
 *   - Localhost / QA safe: skips network SDK loading on localhost, ?clean=1, ?benchmark=1, ?qa_no_consent=1.
 *   - Respects `window.PathfindrConsent`, GPC, DNT, and minor flag:
 *       * Minor / GPC / DNT / explicitly declined analytics -> zero third-party SDK loading or capture.
 *       * Explicitly opted-in analytics (`decided && analytics`) -> full session replay + cookie persistence.
 *       * Undecided in US (`region === 'US'`) -> memory-only PostHog (no cookies) + Clarity cookieless mode (`analytics_Storage: 'denied'`).
 *       * Undecided in strict opt-in regions (EEA/UK/CH/IN/LATAM/CA/APAC) -> waits for affirmative opt-in.
 *   - Strict PII scrubbing: strips emails, hex tokens, birth fields, names, and receipt tokens before forwarding.
 */
(function (root) {
  'use strict';
  if (root.PathfindrAnalyticsBridge?.__loaded) return;

  const SENSITIVE_KEYS = new Set([
    'email', 'phone', 'name', 'first_name', 'last_name', 'custom_name',
    'birth_date', 'birth_time', 'birth_location', 'birth_place',
    'token', 'access_token', 'refresh_token', 'signature', 'key', 'secret',
    'fbclid', 'gclid', 'ttclid', 'msclkid', 'rdt_cid', 'password', 'auth'
  ]);
  const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const HEX_TOKEN_RE = /\b[a-f0-9]{32,}\b/gi;
  const MASK_SELECTOR = '.pf-sensitive, [data-mask-analytics], input[type="email"], input[type="password"], #birth-date, #birth-time, #birth-location, #ob-birth-date, #ob-birth-time, #ob-birth-place, #ob-birth-name, #pf-art-name, #pf-art-location, #dune-theater-input, #dune-city-input';

  let posthogBooted = false;
  let clarityBooted = false;
  let activeMode = 'off'; // 'off' | 'cookieless' | 'full'
  const pendingEvents = [];

  function isLocalOrQa() {
    try {
      const host = String(root.location?.hostname || '').toLowerCase();
      if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(host)) return true;
      const sp = new URLSearchParams(root.location?.search || '');
      if (sp.get('clean') === '1' || sp.get('benchmark') === '1' || sp.get('qa_no_consent') === '1') return true;
      if (root.Capacitor?.isNativePlatform?.()) return true;
      if (root.navigator?.onLine === false) return true;
      return false;
    } catch {
      return true;
    }
  }

  function isGpcOrDnt() {
    try {
      const nav = root.navigator;
      return Boolean(nav && (nav.globalPrivacyControl === true || nav.doNotTrack === '1' || nav.doNotTrack === 'yes'));
    } catch {
      return true;
    }
  }

  function isInternalOwnerExcluded() {
    try {
      if (root.PathfindrTelemetry?.isInternalExcluded?.()) return true;
      if (typeof root.localStorage !== 'undefined' && root.localStorage.getItem('pf_internal_owner_v1') === '1') {
        const sp = new URLSearchParams(root.location?.search || '');
        if (sp.get('pf_track_test') !== '1') return true;
      }
    } catch {}
    return false;
  }

  function getConsentMode() {
    if (isLocalOrQa() || isGpcOrDnt() || isInternalOwnerExcluded()) return 'off';
    try {
      const consent = root.PathfindrConsent;
      if (consent && typeof consent.getState === 'function') {
        const st = consent.getState();
        if (st.isMinor || st.gpcApplied) return 'off';
        if (st.decided) return st.analytics ? 'full' : 'off';
        // Undecided: US uses cookieless/memory-only mode until opt-in; strict regions wait for explicit consent.
        return st.region === 'US' ? 'cookieless' : 'off';
      }
    } catch {}
    // Pages without consent.js (e.g. sleek /links bio page): still honor GPC/DNT above and keep cookieless-only.
    return 'cookieless';
  }

  function sanitizeProps(input) {
    if (!input || typeof input !== 'object') return {};
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(input)) {
      if (n >= 32) break;
      const lk = String(k).toLowerCase();
      if (SENSITIVE_KEYS.has(lk)) continue;
      if (v === null || v === undefined) continue;
      if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
        out[k] = v;
        n++;
      } else if (typeof v === 'string') {
        const clean = v.replace(EMAIL_RE, '[redacted]').replace(HEX_TOKEN_RE, '[redacted]').trim().slice(0, 160);
        if (clean) {
          out[k] = clean;
          n++;
        }
      }
    }
    return out;
  }

  function getAnalyticsConfig() {
    const cfg = root.PathfindrConfig?.analytics || {};
    const metaPh = root.document?.querySelector?.('meta[name="posthog-key"]')?.getAttribute?.('content')?.trim() || '';
    const metaCl = root.document?.querySelector?.('meta[name="clarity-id"]')?.getAttribute?.('content')?.trim() || '';
    const posthogKey = String(root.PATHFINDR_POSTHOG_KEY || cfg.posthogKey || metaPh || '').trim();
    const posthogHost = String(root.PATHFINDR_POSTHOG_HOST || cfg.posthogHost || 'https://us.i.posthog.com').trim().replace(/\/+$/, '');
    const clarityId = String(root.PATHFINDR_CLARITY_ID || cfg.clarityId || metaCl || '').trim();
    return { posthogKey, posthogHost, clarityId };
  }

  function initPostHog(key, host, mode) {
    if (!key || !/^phc_[a-zA-Z0-9_-]{16,120}$/.test(key)) return;
    if (posthogBooted) {
      try {
        if (mode === 'off') {
          root.posthog?.opt_out_capturing?.();
        } else if (mode === 'full') {
          root.posthog?.set_config?.({ persistence: 'localStorage+cookie' });
          root.posthog?.opt_in_capturing?.();
        }
      } catch {}
      return;
    }
    if (mode === 'off') return;
    posthogBooted = true;

    /* Standard lightweight PostHog loader snippet */
    (function (t, e) {
      let o, n, p, r;
      e.__SV || (t.posthog = e, e._i = [], e.init = function (i, s, a) {
        function g(t2, e2) {
          const o2 = e2.split('.');
          2 == o2.length && (t2 = t2[o2[0]], e2 = o2[1]);
          t2[e2] = function () { t2.push([e2].concat(Array.prototype.slice.call(arguments, 0))); };
        }
        (p = t.document.createElement('script')).type = 'text/javascript';
        p.crossOrigin = 'anonymous';
        p.async = true;
        p.src = s.api_host.replace('.i.posthog.com', '-assets.i.posthog.com') + '/static/array.js';
        (r = t.document.getElementsByTagName('script')[0]).parentNode.insertBefore(p, r);
        let u = e;
        for (void 0 !== a ? u = e[a] = [] : a = 'posthog', u.people = u.people || [], u.toString = function (t2) {
          let e2 = 'posthog'; return 'posthog' !== a && (e2 += '.' + a), t2 || (e2 += ' (stub)'), e2;
        }, u.people.toString = function () { return u.toString(1) + '.people (stub)'; },
        o = 'init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug'.split(' '), n = 0; n < o.length; n++) g(u, o[n]);
        e._i.push([i, s, a]);
      }, e.__SV = 1);
    })(root, root.posthog || []);

    const tel = root.PathfindrTelemetry?.getAttribution?.() || {};
    const bootstrapDistinctId = mode === 'cookieless' && tel.pf_vid ? tel.pf_vid : undefined;
    root.posthog.init(key, {
      api_host: host,
      person_profiles: 'identified_only',
      persistence: mode === 'full' ? 'localStorage+cookie' : 'memory',
      capture_pageview: true,
      capture_pageleave: true,
      autocapture: true,
      mask_all_text: false,
      mask_all_element_attributes: false,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: MASK_SELECTOR,
      },
      ...(bootstrapDistinctId ? { bootstrap: { distinctID: bootstrapDistinctId } } : {}),
    });

    const attrProps = sanitizeProps({
      channel: tel.channel,
      first_channel: tel.first_channel,
      utm_source: tel.utm_source,
      utm_medium: tel.utm_medium,
      utm_campaign: tel.utm_campaign,
      utm_content: tel.utm_content,
      in_app_browser: tel.in_app_browser,
      landing_path: tel.landing_path,
      pf_sid: tel.pf_sid,
    });
    if (Object.keys(attrProps).length) {
      try { root.posthog.register(attrProps); } catch {}
    }
  }

  function initClarity(id, mode) {
    if (!id || !/^[a-z0-9]{6,20}$/i.test(id)) return;
    if (clarityBooted) {
      try {
        root.clarity?.('consentv2', {
          ad_Storage: 'denied',
          analytics_Storage: mode === 'full' ? 'granted' : 'denied',
        });
      } catch {}
      return;
    }
    if (mode === 'off') return;
    clarityBooted = true;

    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(root, root.document, 'clarity', 'script', id);

    try {
      root.clarity('consentv2', {
        ad_Storage: 'denied',
        analytics_Storage: mode === 'full' ? 'granted' : 'denied',
      });
      const tel = root.PathfindrTelemetry?.getAttribution?.() || {};
      if (tel.channel) root.clarity('set', 'channel', tel.channel);
      if (tel.utm_source) root.clarity('set', 'utm_source', tel.utm_source);
      if (tel.utm_medium) root.clarity('set', 'utm_medium', tel.utm_medium);
      if (tel.utm_campaign) root.clarity('set', 'utm_campaign', tel.utm_campaign);
      if (tel.utm_content) root.clarity('set', 'utm_content', tel.utm_content);
      if (tel.in_app_browser) root.clarity('set', 'in_app_browser', tel.in_app_browser);
      if (tel.pf_sid) root.clarity('set', 'pf_sid', tel.pf_sid);
    } catch {}
  }

  function flushPending() {
    if (activeMode === 'off') {
      pendingEvents.length = 0;
      return;
    }
    while (pendingEvents.length) {
      const [name, props] = pendingEvents.shift();
      forwardEvent(name, props);
    }
  }

  function forwardEvent(name, props) {
    if (activeMode === 'off') return;
    if (posthogBooted && typeof root.posthog?.capture === 'function') {
      try { root.posthog.capture(name, props); } catch {}
    }
    if (clarityBooted && typeof root.clarity === 'function') {
      // Send high-signal funnel & interaction events to Clarity (avoid flooding with scroll ticks)
      if (!/^(scroll_milestone|field_focus|field_blur|web_vitals)$/.test(name)) {
        try { root.clarity('event', name); } catch {}
      }
    }
  }

  function syncProviders() {
    const mode = getConsentMode();
    activeMode = mode;
    const { posthogKey, posthogHost, clarityId } = getAnalyticsConfig();
    if (posthogKey) initPostHog(posthogKey, posthogHost, mode);
    if (clarityId) initClarity(clarityId, mode);
    flushPending();
  }

  function capture(eventName, eventData) {
    if (!eventName || typeof eventName !== 'string') return;
    const cleanProps = sanitizeProps(eventData);
    if (!posthogBooted && !clarityBooted) {
      if (pendingEvents.length < 40) pendingEvents.push([eventName, cleanProps]);
      return;
    }
    forwardEvent(eventName, cleanProps);
  }

  function start() {
    syncProviders();
    try {
      if (root.PathfindrConsent?.onChange) {
        root.PathfindrConsent.onChange(() => syncProviders());
      }
    } catch {}
  }

  if (root.document?.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', () => {
      if (typeof root.requestIdleCallback === 'function') root.requestIdleCallback(start, { timeout: 1800 });
      else setTimeout(start, 250);
    }, { once: true });
  } else {
    if (typeof root.requestIdleCallback === 'function') root.requestIdleCallback(start, { timeout: 1800 });
    else setTimeout(start, 250);
  }

  root.PathfindrAnalyticsBridge = {
    __loaded: true,
    capture,
    sync: syncProviders,
    getMode: () => activeMode,
    sanitizeProps,
  };
})(typeof window !== 'undefined' ? window : globalThis);
