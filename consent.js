/**
 * Pathfindr & Map of the Heavens — Unified Global Privacy, Consent & Age-Assurance Manager
 * =========================================================================================
 * Single source of truth for user consent across Web, PWA, iOS, and Android covering:
 *   - EU / EEA / UK / Switzerland (GDPR, UK GDPR, ePrivacy, FADP, Google EU User Consent Policy)
 *   - India (DPDP Act 2023 & Rules: itemized notice, affirmative opt-in, easy withdrawal, <18 no targeted ads)
 *   - Brazil & South America (LGPD Art. 7/8/14/18, Argentina Law 25.326, Chile Law 21.719, Colombia Law 1581, Mexico LFPDPPP)
 *   - United States (CCPA/CPRA "Sharing" opt-out, Global Privacy Control [GPC], VCDPA, CPA, CTDPA, TDPSA, COPPA)
 *   - Canada (PIPEDA / Quebec Law 25), Japan (APPI), South Korea (PIPA), Australia (Privacy Act)
 *
 * Design Guarantees:
 *   - Privacy-by-Default (Fail-Closed): Third-party advertising pixels (Meta/TikTok) and personalized ads
 *     NEVER activate until affirmative opt-in consent is stored AND GPC/DNT is not enabled AND user is not a minor.
 *   - Equal-Prominence Choices (Zero Dark Patterns): "Essential Only" and "Accept All" have identical visual weight.
 *   - Instant Withdrawal: Re-openable anytime from Account / Privacy Settings or footer "Your Privacy Choices".
 *   - Syncs legacy `pathfindr-ads-consent-v1` key so existing print-shop modules stay 100% compatible.
 *   - Silent in QA/clean/benchmark modes (`?clean=1`, `?benchmark=1`).
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'pathfindr_consent_v2';
  const LEGACY_ADS_KEY = 'pathfindr-ads-consent-v1';
  const POLICY_VERSION = '2026-12-19';
  const CONSENT_SCHEMA_VERSION = 2;

  const EEA_UK_CH_TZ_PREFIXES = [
    'Europe/',
    'Atlantic/Azores',
    'Atlantic/Canary',
    'Atlantic/Faroe',
    'Atlantic/Madeira',
    'Atlantic/Reykjavik',
  ];

  const INDIA_TZ = new Set(['Asia/Kolkata', 'Asia/Calcutta']);

  const LATAM_TZ_PREFIXES = [
    'America/Sao_Paulo',
    'America/Fortaleza',
    'America/Recife',
    'America/Belem',
    'America/Manaus',
    'America/Bahia',
    'America/Cuiaba',
    'America/Campo_Grande',
    'America/Porto_Velho',
    'America/Rio_Branco',
    'America/Araguaina',
    'America/Maceio',
    'America/Santarem',
    'America/Boa_Vista',
    'America/Noronha',
    'America/Argentina/',
    'America/Buenos_Aires',
    'America/Santiago',
    'America/Bogota',
    'America/Lima',
    'America/Montevideo',
    'America/Asuncion',
    'America/La_Paz',
    'America/Guayaquil',
    'America/Caracas',
    'America/Mexico_City',
    'America/Monterrey',
    'America/Cancun',
    'America/Tijuana',
  ];

  const APAC_STRICT_TZ = new Set(['Asia/Seoul', 'Asia/Tokyo', 'Asia/Singapore']);

  const listeners = new Set();

  function safeGet(key) {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, val);
    } catch (_) {
      // Ignore private browsing / storage quota errors
    }
  }

  function safeRemove(key) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch (_) {}
  }

  function isNativePlatform() {
    try {
      return Boolean(root.Capacitor?.isNativePlatform?.());
    } catch (_) {
      return false;
    }
  }

  function isGlobalPrivacyControlEnabled() {
    try {
      const nav = root.navigator;
      if (!nav) return false;
      return nav.globalPrivacyControl === true || nav.doNotTrack === '1' || nav.doNotTrack === 'yes';
    } catch (_) {
      return false;
    }
  }

  function detectRegionProfile() {
    let tz = '';
    let lang = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch (_) {}
    try {
      lang = (root.navigator?.language || '').toLowerCase();
    } catch (_) {}

    if (INDIA_TZ.has(tz) || /-in\b/.test(lang) || /^(hi|bn|te|mr|ta|gu|kn|ml|pa|or|as)\b/.test(lang)) {
      return {
        region: 'IN',
        label: 'India (DPDP Act)',
        minAge: 18,
        strictOptIn: true,
        requiresItemizedNotice: true,
      };
    }

    if (EEA_UK_CH_TZ_PREFIXES.some((p) => tz.startsWith(p))) {
      return {
        region: 'EEA_UK_CH',
        label: 'EEA / UK / Switzerland (GDPR)',
        minAge: 16,
        strictOptIn: true,
        requiresItemizedNotice: true,
      };
    }

    if (LATAM_TZ_PREFIXES.some((p) => tz.startsWith(p)) || /-(br|ar|cl|co|pe|uy|py|ec|bo|mx)\b/.test(lang)) {
      return {
        region: 'LATAM',
        label: 'South & Latin America (LGPD / LATAM)',
        minAge: 16,
        strictOptIn: true,
        requiresItemizedNotice: true,
      };
    }

    if (APAC_STRICT_TZ.has(tz) || /-(kr|jp|sg)\b/.test(lang)) {
      return {
        region: 'APAC_OPT_IN',
        label: 'Asia-Pacific (APPI / PIPA / PDPA)',
        minAge: 14,
        strictOptIn: true,
        requiresItemizedNotice: true,
      };
    }

    if (tz.startsWith('America/Toronto') || tz.startsWith('America/Montreal') || tz.startsWith('America/Vancouver') || /-ca\b/.test(lang)) {
      return {
        region: 'CA',
        label: 'Canada (PIPEDA / Law 25)',
        minAge: 14,
        strictOptIn: true,
        requiresItemizedNotice: true,
      };
    }

    if (tz.startsWith('America/') || tz.startsWith('Pacific/Honolulu') || /-us\b/.test(lang)) {
      return {
        region: 'US',
        label: 'United States (CCPA/CPRA & State Privacy)',
        minAge: 13,
        strictOptIn: true, // Privacy-by-default globally for 3rd-party ad pixels
        requiresItemizedNotice: true,
      };
    }

    return {
      region: 'GLOBAL',
      label: 'Global Privacy Standard',
      minAge: 16,
      strictOptIn: true,
      requiresItemizedNotice: true,
    };
  }

  function defaultState() {
    const profile = detectRegionProfile();
    const gpc = isGlobalPrivacyControlEnabled();
    const legacy = safeGet(LEGACY_ADS_KEY);
    return {
      schemaVersion: CONSENT_SCHEMA_VERSION,
      policyVersion: POLICY_VERSION,
      decided: legacy === 'yes' || legacy === 'no',
      updatedAt: null,
      region: profile.region,
      minAge: profile.minAge,
      essential: true,
      analytics: false,
      advertising: !gpc && legacy === 'yes',
      isMinor: false,
      ageConfirmed: false,
      gpcApplied: gpc,
    };
  }

  function readState() {
    const profile = detectRegionProfile();
    const gpc = isGlobalPrivacyControlEnabled();
    const raw = safeGet(STORAGE_KEY);
    if (!raw) {
      return defaultState();
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaultState();
      const isMinor = parsed.isMinor === true;
      const advertisingAllowed = !gpc && !isMinor && parsed.advertising === true;
      return {
        schemaVersion: CONSENT_SCHEMA_VERSION,
        policyVersion: typeof parsed.policyVersion === 'string' ? parsed.policyVersion : POLICY_VERSION,
        decided: parsed.decided === true,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
        region: typeof parsed.region === 'string' ? parsed.region : profile.region,
        minAge: Number.isFinite(parsed.minAge) ? parsed.minAge : profile.minAge,
        essential: true,
        analytics: !isMinor && parsed.analytics === true,
        advertising: advertisingAllowed,
        isMinor,
        ageConfirmed: parsed.ageConfirmed === true,
        gpcApplied: gpc,
      };
    } catch (_) {
      return defaultState();
    }
  }

  let currentState = readState();

  function syncLegacyAdsKey(state) {
    if (state.decided) {
      safeSet(LEGACY_ADS_KEY, state.advertising && !state.gpcApplied && !state.isMinor ? 'yes' : 'no');
    }
  }

  function notifyListeners(state) {
    listeners.forEach((cb) => {
      try {
        cb(state);
      } catch (_) {}
    });
    try {
      if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
        root.dispatchEvent(new root.CustomEvent('pathfindr:consent-changed', { detail: state }));
      }
    } catch (_) {}
  }

  async function syncConsentAuditToBackend(state) {
    try {
      const auth = root.PathfindrAuth;
      if (auth && auth.isLoggedIn && auth.isLoggedIn() && typeof auth.recordPrivacyConsent === 'function') {
        await auth.recordPrivacyConsent({
          policyVersion: state.policyVersion,
          region: state.region,
          analytics: state.analytics,
          advertising: state.advertising,
          isMinor: state.isMinor,
          gpcApplied: state.gpcApplied,
        });
      }
    } catch (_) {
      // Non-blocking audit sync
    }
  }

  function saveState(patch = {}) {
    const profile = detectRegionProfile();
    const gpc = isGlobalPrivacyControlEnabled();
    const prev = readState();
    const isMinor = patch.isMinor !== undefined ? Boolean(patch.isMinor) : prev.isMinor;
    const nextAnalytics = isMinor ? false : (patch.analytics !== undefined ? Boolean(patch.analytics) : prev.analytics);
    const nextAdvertising = (gpc || isMinor) ? false : (patch.advertising !== undefined ? Boolean(patch.advertising) : prev.advertising);

    const next = {
      schemaVersion: CONSENT_SCHEMA_VERSION,
      policyVersion: POLICY_VERSION,
      decided: patch.decided !== undefined ? Boolean(patch.decided) : true,
      updatedAt: new Date().toISOString(),
      region: patch.region || prev.region || profile.region,
      minAge: profile.minAge,
      essential: true,
      analytics: nextAnalytics,
      advertising: nextAdvertising,
      isMinor,
      ageConfirmed: patch.ageConfirmed !== undefined ? Boolean(patch.ageConfirmed) : (prev.ageConfirmed || !isMinor),
      gpcApplied: gpc,
    };

    currentState = next;
    safeSet(STORAGE_KEY, JSON.stringify(next));
    syncLegacyAdsKey(next);
    notifyListeners(next);
    syncConsentAuditToBackend(next);
    return next;
  }

  function canUse(category) {
    const state = readState();
    currentState = state;
    if (category === 'essential') return true;
    if (state.isMinor) return false;
    if (category === 'analytics') {
      return state.decided && state.analytics === true;
    }
    if (category === 'advertising' || category === 'personalized_ads') {
      if (state.gpcApplied) return false;
      return state.decided && state.advertising === true;
    }
    return false;
  }

  function shouldSkipBanner() {
    try {
      if (typeof root.location === 'undefined') return true;
      // Pathfindr iOS ships 100% ad-free & analytics-free; never auto-pop a web cookie/analytics consent banner on iOS launch
      const isIosNative = Boolean(
        root.Capacitor?.getPlatform?.() === 'ios' ||
        root.location?.protocol === 'capacitor:' ||
        (root.Capacitor?.isNativePlatform?.() && root.PathfindrConfig?.platform === 'ios')
      );
      if (isIosNative && root.PathfindrConfig?.admob?.enabledOnIOS === false) {
        return true;
      }
      const params = new URLSearchParams(root.location.search || '');
      if (params.get('clean') === '1' || params.get('benchmark') === '1' || params.get('qa_no_consent') === '1') {
        return true;
      }
      if (/^\/(website\/)?(privacy|terms|data-retention|support)(\.html)?$/i.test(root.location.pathname || '')) {
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function resolveLegalUrl(page) {
    try {
      const path = String(root.location?.pathname || '');
      if (path.startsWith('/heavens')) return `../website/${page}.html`;
      if (path.startsWith('/prints')) return `/website/${page}.html`;
      return `/website/${page}.html`;
    } catch (_) {
      return `https://www.pathfindr.world/website/${page}.html`;
    }
  }

  function removeModal() {
    try {
      root.document?.getElementById('pathfindr-consent-modal')?.remove();
    } catch (_) {}
  }

  function ensureConsentStyles(doc) {
    if (!doc || !doc.head || doc.getElementById('pf-consent-styles')) return;
    const style = doc.createElement('style');
    style.id = 'pf-consent-styles';
    style.textContent = `
      .pf-consent-root {
        position: fixed;
        z-index: 10080;
        font-family: "EB Garamond", Georgia, serif;
        box-sizing: border-box;
      }
      .pf-consent-root--settings {
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding:
          max(14px, env(safe-area-inset-top, 0px) + 10px)
          max(14px, env(safe-area-inset-right, 0px) + 10px)
          max(14px, env(safe-area-inset-bottom, 0px) + 10px)
          max(14px, env(safe-area-inset-left, 0px) + 10px);
        background: var(--overlay-scrim, rgba(4, 8, 16, 0.56));
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
      }
      .pf-consent-root--banner {
        left: 16px;
        bottom: calc(16px + env(safe-area-inset-bottom, 0px));
        max-width: 380px;
        width: calc(100vw - 32px);
        pointer-events: auto;
      }
      .pf-consent-card {
        width: 100%;
        max-height: 82vh;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        background: var(--drawer-bg, rgba(12, 16, 26, 0.94));
        border: 1px solid var(--line-mid, rgba(216, 178, 92, 0.34));
        box-shadow: 0 12px 36px rgba(0, 0, 0, 0.42);
        color: var(--ink-cream, #efe6d2);
        padding: 13px 15px;
        border-radius: 6px;
        box-sizing: border-box;
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
      }
      .pf-consent-root--settings .pf-consent-card {
        max-width: 420px;
        padding: 18px 20px;
      }
      .pf-consent-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin: 0 0 6px;
      }
      .pf-consent-title {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        color: var(--ink-gold, #e8c468);
        letter-spacing: 0.03em;
        line-height: 1.2;
      }
      .pf-consent-close {
        border: none;
        background: transparent;
        color: var(--ink-muted, rgba(239, 230, 210, 0.72));
        font-size: 20px;
        line-height: 1;
        padding: 2px 6px;
        cursor: pointer;
      }
      .pf-consent-badge {
        font-size: 10px;
        letter-spacing: 0.1em;
        padding: 2px 6px;
        border-radius: 3px;
        border: 1px solid var(--line-hair, rgba(216, 178, 92, 0.24));
        color: var(--ink-muted, rgba(239, 230, 210, 0.72));
        font-family: system-ui, -apple-system, sans-serif;
        flex-shrink: 0;
      }
      .pf-consent-intro {
        margin: 0 0 9px;
        font-size: 13px;
        line-height: 1.4;
        color: var(--ink-muted, rgba(239, 230, 210, 0.72));
        font-family: system-ui, -apple-system, sans-serif;
      }
      .pf-consent-gpc {
        margin: 0 0 8px;
        padding: 6px 8px;
        border: 1px solid var(--line-mid, rgba(216, 178, 92, 0.34));
        border-radius: 4px;
        font-size: 11.5px;
        line-height: 1.35;
        color: var(--ink-gold, #e8c468);
        font-family: system-ui, -apple-system, sans-serif;
      }
      .pf-consent-age-row {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin: 0 0 8px;
        cursor: pointer;
        font-size: 12px;
        line-height: 1.35;
        font-family: system-ui, -apple-system, sans-serif;
        color: var(--ink-cream, #efe6d2);
      }
      .pf-consent-toggles {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0 0 10px;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .pf-consent-opt-row {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        padding: 7px 9px;
        border: 1px solid var(--line-hair, rgba(216, 178, 92, 0.22));
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        line-height: 1.35;
        color: var(--ink-cream, #efe6d2);
      }
      .pf-consent-checkbox {
        margin: 2px 0 0;
        width: 14px;
        height: 14px;
        flex: 0 0 auto;
        accent-color: var(--ink-gold, #e8c468);
        cursor: pointer;
      }
      .pf-consent-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 8px;
      }
      .pf-consent-btn {
        flex: 1 1 0;
        padding: 8px 10px;
        border-radius: 4px;
        font-size: 11.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        font-weight: 600;
        cursor: pointer;
        font-family: system-ui, -apple-system, sans-serif;
        border: 1px solid var(--line-mid, rgba(216, 178, 92, 0.34));
        background: transparent;
        color: var(--ink-gold, #e8c468);
        white-space: nowrap;
        transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
      }
      .pf-consent-btn--save {
        flex: 0 0 auto;
        padding: 8px 12px;
        border-color: var(--line-hair, rgba(216, 178, 92, 0.24));
        color: var(--ink-cream, #efe6d2);
      }
      .pf-consent-ump {
        width: 100%;
        margin: 0 0 8px;
        padding: 7px 9px;
        border: 1px dashed var(--line-mid, rgba(216, 178, 92, 0.34));
        border-radius: 4px;
        background: transparent;
        color: var(--ink-gold, #e8c468);
        font-size: 11.5px;
        cursor: pointer;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .pf-consent-links {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-family: system-ui, -apple-system, sans-serif;
        color: var(--ink-muted, rgba(239, 230, 210, 0.72));
      }
      .pf-consent-links a {
        color: var(--ink-muted, rgba(239, 230, 210, 0.72));
        text-decoration: underline;
        text-underline-offset: 2px;
      }

      /* Mobile (<= 1039px): ultra-slim, non-intrusive bottom bar that never obscures the circular sky */
      @media (max-width: 1039px) {
        .pf-consent-root--banner {
          left: max(8px, env(safe-area-inset-left, 0px) + 6px);
          right: max(8px, env(safe-area-inset-right, 0px) + 6px);
          bottom: calc(8px + env(safe-area-inset-bottom, 0px));
          width: auto;
          max-width: 440px;
          margin: 0 auto;
        }
        .pf-consent-root--banner .pf-consent-card {
          padding: 9px 11px 8px;
          border-radius: 8px;
          max-height: 40dvh;
          box-shadow: 0 8px 26px rgba(0, 0, 0, 0.36);
        }
        .pf-consent-root--banner .pf-consent-head {
          margin: 0 0 3px;
          gap: 6px;
        }
        .pf-consent-root--banner .pf-consent-title {
          font-size: 14px;
          letter-spacing: 0.04em;
        }
        .pf-consent-root--banner .pf-consent-badge {
          font-size: 9.5px;
          padding: 1px 5px;
        }
        .pf-consent-root--banner .pf-consent-intro {
          margin: 0 0 5px;
          font-size: 11px;
          line-height: 1.28;
        }
        .pf-consent-root--banner .pf-consent-gpc {
          margin: 0 0 5px;
          padding: 4px 7px;
          font-size: 10.5px;
          line-height: 1.25;
        }
        .pf-consent-root--banner .pf-consent-age-row {
          margin: 0 0 5px;
          gap: 6px;
          font-size: 11px;
          line-height: 1.25;
        }
        .pf-consent-root--banner .pf-consent-toggles {
          gap: 4px;
          margin: 0 0 6px;
        }
        .pf-consent-root--banner .pf-consent-opt-row {
          padding: 5px 7px;
          gap: 6px;
          font-size: 11px;
          line-height: 1.25;
        }
        .pf-consent-root--banner .pf-consent-checkbox {
          margin: 1px 0 0;
          width: 13px;
          height: 13px;
        }
        .pf-consent-root--banner .pf-consent-actions {
          gap: 6px;
          margin: 0 0 5px;
        }
        .pf-consent-root--banner .pf-consent-btn {
          padding: 6px 8px;
          min-height: 34px;
          font-size: 10.5px;
          letter-spacing: 0.05em;
        }
        .pf-consent-root--banner .pf-consent-links {
          font-size: 10px;
          gap: 5px;
        }
        #pathfindr-consent-modal.pf-consent-root--settings {
          position: fixed !important;
          inset: 0 !important;
          top: 0 !important;
          right: 0 !important;
          bottom: 0 !important;
          left: 0 !important;
          width: 100% !important;
          max-width: none !important;
          max-height: none !important;
          margin: 0 !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          padding:
            max(14px, env(safe-area-inset-top, 0px) + 10px)
            max(14px, env(safe-area-inset-right, 0px) + 10px)
            max(14px, env(safe-area-inset-bottom, 0px) + 10px)
            max(14px, env(safe-area-inset-left, 0px) + 10px) !important;
          border: none !important;
          background: var(--overlay-scrim, rgba(4, 8, 16, 0.56)) !important;
          box-shadow: none !important;
          overflow: auto !important;
          z-index: 10080 !important;
        }
        #pathfindr-consent-modal.pf-consent-root--settings .pf-consent-card {
          max-height: 82dvh !important;
          padding: 16px 18px !important;
        }
      }

      /* Light Archival Sun (cotton-rag paper) readability on Desktop & Mobile */
      body:is(.is-sun, .pf-theme-sun) .pf-consent-root--settings,
      body:is(.is-sun, .pf-theme-sun) #pathfindr-consent-modal.pf-consent-root--settings {
        background: rgba(244, 238, 224, 0.52) !important;
        border: none !important;
        box-shadow: none !important;
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-card {
        background: rgba(252, 248, 239, 0.96);
        border-color: rgba(68, 52, 28, 0.24);
        box-shadow: 0 12px 32px rgba(48, 36, 18, 0.16);
        color: #241c11;
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-title {
        color: #241c11;
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-close,
      body:is(.is-sun, .pf-theme-sun) .pf-consent-badge,
      body:is(.is-sun, .pf-theme-sun) .pf-consent-intro,
      body:is(.is-sun, .pf-theme-sun) .pf-consent-links,
      body:is(.is-sun, .pf-theme-sun) .pf-consent-links a {
        color: #53422b;
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-badge {
        border-color: rgba(68, 52, 28, 0.22);
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-age-row {
        color: #241c11;
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-opt-row {
        color: #241c11;
        border-color: rgba(68, 52, 28, 0.18);
        background: rgba(242, 235, 218, 0.56);
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-gpc {
        color: #4a371c;
        border-color: rgba(68, 52, 28, 0.3);
        background: rgba(242, 235, 218, 0.72);
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-checkbox {
        accent-color: #3a2b17;
      }
      /* Strictly equal-prominence Essential Only & Accept buttons on light Archival Sun (zero dark patterns) */
      body:is(.is-sun, .pf-theme-sun) .pf-consent-btn,
      body:is(.is-sun, .pf-theme-sun) .pf-consent-ump,
      body:is(.is-sun, .pf-theme-sun) #pathfindr-consent-modal.pf-consent-root .pf-consent-actions .pf-consent-btn,
      body:is(.is-sun, .pf-theme-sun) #pathfindr-consent-modal.pf-consent-root .pf-consent-actions .pf-consent-btn:first-of-type {
        color: #241c11 !important;
        border-color: rgba(68, 52, 28, 0.38) !important;
        background: rgba(255, 253, 247, 0.86) !important;
        font-weight: 600 !important;
      }
      body:is(.is-sun, .pf-theme-sun) .pf-consent-btn:hover,
      body:is(.is-sun, .pf-theme-sun) .pf-consent-btn:focus-visible,
      body:is(.is-sun, .pf-theme-sun) #pathfindr-consent-modal.pf-consent-root .pf-consent-actions .pf-consent-btn:hover,
      body:is(.is-sun, .pf-theme-sun) #pathfindr-consent-modal.pf-consent-root .pf-consent-actions .pf-consent-btn:focus-visible {
        background: rgba(236, 224, 188, 0.92) !important;
        border-color: rgba(48, 36, 18, 0.62) !important;
        color: #241c11 !important;
        outline: none;
      }
    `;
    doc.head.appendChild(style);
  }

  function showPreferences({ mode = 'banner' } = {}) {
    if (typeof root.document === 'undefined' || !root.document.body) return false;
    removeModal();

    const doc = root.document;
    ensureConsentStyles(doc);
    const state = readState();
    const profile = detectRegionProfile();
    const gpc = isGlobalPrivacyControlEnabled();
    const nativeApp = isNativePlatform();
    const isSettings = mode === 'settings';

    const container = doc.createElement('div');
    container.id = 'pathfindr-consent-modal';
    container.className = `pf-consent-root ${isSettings ? 'pf-consent-root--settings' : 'pf-consent-root--banner pf-consent-root--bar'}`;
    container.setAttribute('role', 'dialog');
    container.setAttribute('aria-modal', isSettings ? 'true' : 'false');
    container.setAttribute('aria-label', isSettings ? 'Privacy Preferences' : 'Privacy and Age Notice');

    if (isSettings) {
      container.addEventListener('click', (e) => {
        if (e.target === container) removeModal();
      });
    }

    const card = doc.createElement('section');
    card.className = 'pf-consent-card';

    const headerRow = doc.createElement('div');
    headerRow.className = 'pf-consent-head';

    const title = doc.createElement('h2');
    title.className = 'pf-consent-title';
    title.textContent = isSettings ? 'Privacy Preferences' : 'Privacy & Age';
    headerRow.appendChild(title);

    if (isSettings) {
      const closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'pf-consent-close';
      closeBtn.setAttribute('aria-label', 'Close privacy preferences');
      closeBtn.textContent = '\u00D7';
      closeBtn.addEventListener('click', removeModal);
      headerRow.appendChild(closeBtn);
    } else {
      const regionBadge = doc.createElement('span');
      regionBadge.className = 'pf-consent-badge';
      regionBadge.textContent = `${profile.minAge}+`;
      regionBadge.title = profile.label;
      headerRow.appendChild(regionBadge);
    }
    card.appendChild(headerRow);

    const isIosAdFree = Boolean(
      (nativeApp || root.location?.protocol === 'capacitor:') &&
      (root.Capacitor?.getPlatform?.() === 'ios' || root.PathfindrConfig?.platform === 'ios' || root.location?.protocol === 'capacitor:') &&
      root.PathfindrConfig?.admob?.enabledOnIOS !== true
    );

    const intro = doc.createElement('p');
    intro.className = 'pf-consent-intro';
    intro.textContent = 'Birth charts stay on your device. Essential security is always on.';
    card.appendChild(intro);

    if (gpc && !isIosAdFree) {
      const gpcNote = doc.createElement('p');
      gpcNote.className = 'pf-consent-gpc';
      gpcNote.textContent = 'Global Privacy Control / DNT active: advertising pixels are disabled.';
      card.appendChild(gpcNote);
    }

    // Age confirmation checkbox (checked by default = adult; unchecking enforces minor protections)
    const ageBox = doc.createElement('label');
    ageBox.className = 'pf-consent-age-row';
    const ageCheck = doc.createElement('input');
    ageCheck.type = 'checkbox';
    ageCheck.id = 'pf-consent-age-adult';
    ageCheck.className = 'pf-consent-checkbox';
    ageCheck.checked = !state.isMinor;
    const ageText = doc.createElement('span');
    ageText.textContent = `I confirm I\u2019m ${profile.minAge}+ (or have guardian permission).`;
    ageBox.appendChild(ageCheck);
    ageBox.appendChild(ageText);
    card.appendChild(ageBox);

    // Optional consent toggle(s)
    const togglesWrap = doc.createElement('div');
    togglesWrap.id = 'pf-consent-toggles';
    togglesWrap.className = 'pf-consent-toggles';

    function makeCompactCheck(id, text, checked, disabled) {
      const row = doc.createElement('label');
      row.className = 'pf-consent-opt-row';
      const input = doc.createElement('input');
      input.type = 'checkbox';
      input.id = id;
      input.className = 'pf-consent-checkbox';
      input.checked = Boolean(checked);
      input.disabled = Boolean(disabled);
      const span = doc.createElement('span');
      span.textContent = text;
      row.appendChild(input);
      row.appendChild(span);
      return { row, input };
    }

    let optionalInput = null;
    let analyticsInput = null;
    let adsInput = null;

    if (!isSettings) {
      const optLabel = isIosAdFree
        ? 'Opt in to anonymous product analytics & diagnostics'
        : (gpc
          ? 'Opt in to analytics & diagnostics (ads blocked by GPC)'
          : 'Opt in to analytics, diagnostics & advertising');
      const optRow = makeCompactCheck(
        'pf-consent-optional',
        optLabel,
        state.decided ? (isIosAdFree ? state.analytics : (state.analytics || state.advertising)) : false,
        state.isMinor
      );
      optionalInput = optRow.input;
      togglesWrap.appendChild(optRow.row);
    } else if (isIosAdFree) {
      const noTrackNote = doc.createElement('p');
      noTrackNote.className = 'pf-consent-intro';
      noTrackNote.textContent = 'Pathfindr iOS ships with zero ads, zero cross-app tracking, and zero third-party analytics.';
      togglesWrap.appendChild(noTrackNote);
    } else {
      const analyticsRow = makeCompactCheck(
        'pf-consent-analytics',
        'Product analytics & diagnostics (never includes birth details)',
        state.decided ? state.analytics : false,
        state.isMinor
      );
      analyticsInput = analyticsRow.input;
      togglesWrap.appendChild(analyticsRow.row);
      const adsRow = makeCompactCheck(
        'pf-consent-ads',
        nativeApp
          ? 'Personalized ads on free tier (declining serves non-personalized ads)'
          : 'Advertising & conversion measurement cookies (Meta / TikTok)',
        state.decided ? state.advertising : false,
        gpc || state.isMinor
      );
      adsInput = adsRow.input;
      togglesWrap.appendChild(adsRow.row);
    }
    card.appendChild(togglesWrap);

    // Compact equal-prominence buttons (CNIL / EDPB / DPDP / LGPD compliant)
    const btnRow = doc.createElement('div');
    btnRow.className = 'pf-consent-actions';

    const rejectBtn = doc.createElement('button');
    rejectBtn.type = 'button';
    rejectBtn.id = 'btn-consent-essential-only';
    rejectBtn.className = 'pf-consent-btn';
    rejectBtn.textContent = isIosAdFree && isSettings ? 'Done' : 'Essential Only';

    const acceptBtn = doc.createElement('button');
    acceptBtn.type = 'button';
    acceptBtn.id = 'btn-consent-accept-all';
    acceptBtn.className = 'pf-consent-btn';
    acceptBtn.textContent = 'Accept';
    if (isIosAdFree && isSettings) {
      acceptBtn.hidden = true;
    }

    const saveBtn = doc.createElement('button');
    saveBtn.type = 'button';
    saveBtn.id = 'btn-consent-save-choices';
    saveBtn.className = 'pf-consent-btn pf-consent-btn--save';
    saveBtn.textContent = 'Save';
    if (!isSettings || isIosAdFree) {
      saveBtn.hidden = true;
    }

    function revealSaveInBanner() {
      if (!isSettings) saveBtn.hidden = false;
    }

    ageCheck.addEventListener('change', () => {
      const minor = !ageCheck.checked;
      if (optionalInput) {
        if (minor) optionalInput.checked = false;
        optionalInput.disabled = minor;
      }
      if (analyticsInput) {
        if (minor) analyticsInput.checked = false;
        analyticsInput.disabled = minor;
      }
      if (adsInput) {
        if (minor) adsInput.checked = false;
        adsInput.disabled = minor || gpc;
      }
      revealSaveInBanner();
    });

    if (optionalInput) {
      optionalInput.addEventListener('change', revealSaveInBanner);
    }

    rejectBtn.addEventListener('click', () => {
      saveState({
        decided: true,
        analytics: false,
        advertising: false,
        isMinor: !ageCheck.checked,
        ageConfirmed: ageCheck.checked,
      });
      removeModal();
    });

    acceptBtn.addEventListener('click', () => {
      const minor = !ageCheck.checked;
      saveState({
        decided: true,
        analytics: !minor && !isIosAdFree,
        advertising: !minor && !gpc && !isIosAdFree,
        isMinor: minor,
        ageConfirmed: !minor,
      });
      removeModal();
    });

    saveBtn.addEventListener('click', () => {
      const minor = !ageCheck.checked;
      const analyticsChoice = optionalInput
        ? optionalInput.checked
        : Boolean(analyticsInput?.checked);
      const adsChoice = isIosAdFree
        ? false
        : (optionalInput ? optionalInput.checked : Boolean(adsInput?.checked));
      saveState({
        decided: true,
        analytics: !minor && analyticsChoice,
        advertising: !minor && !gpc && !isIosAdFree && adsChoice,
        isMinor: minor,
        ageConfirmed: !minor,
      });
      removeModal();
    });

    btnRow.appendChild(rejectBtn);
    btnRow.appendChild(acceptBtn);
    btnRow.appendChild(saveBtn);
    card.appendChild(btnRow);

    // Native Google UMP Privacy Options button (Android/AdMob only; NEVER shown on ad-free iOS!)
    if (nativeApp && !isIosAdFree && typeof root.PathfindrAds?.showPrivacyOptionsForm === 'function') {
      const umpBtn = doc.createElement('button');
      umpBtn.type = 'button';
      umpBtn.id = 'btn-consent-ump-options';
      umpBtn.className = 'pf-consent-ump';
      umpBtn.textContent = 'Manage AdMob Regional Consent';
      umpBtn.addEventListener('click', () => {
        root.PathfindrAds.showPrivacyOptionsForm();
      });
      card.appendChild(umpBtn);
    }

    const links = doc.createElement('div');
    links.className = 'pf-consent-links';
    const linkDefs = [
      ['Privacy', resolveLegalUrl('privacy')],
      ['Data', resolveLegalUrl('data-retention')],
      ['Terms', resolveLegalUrl('terms')],
    ];
    linkDefs.forEach(([label, href], idx) => {
      if (idx > 0) {
        const sep = doc.createElement('span');
        sep.textContent = '\u00B7';
        sep.setAttribute('aria-hidden', 'true');
        links.appendChild(sep);
      }
      const a = doc.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label;
      if (nativeApp && root.Capacitor?.Plugins?.Browser?.open) {
        a.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          let url = /^https?:/i.test(href) ? href : `https://www.pathfindr.world${href.startsWith('/') ? href : `/${href.replace(/^\.\.\//, '')}`}`;
          url = url
            .replace(/\/website\/privacy\.html/i, '/privacy')
            .replace(/\/website\/terms\.html/i, '/terms')
            .replace(/\/website\/data-retention\.html/i, '/data-retention');
          if (isIosAdFree && !/[?&]platform=ios\b/i.test(url)) {
            url += (url.includes('?') ? '&' : '?') + 'platform=ios';
          }
          root.Capacitor.Plugins.Browser.open({ url, presentationStyle: 'popover' }).catch(() => {
            root.open?.(url, '_blank', 'noopener,noreferrer');
          });
        });
      }
      links.appendChild(a);
    });
    card.appendChild(links);

    container.appendChild(card);
    doc.body.appendChild(container);
    return true;
  }

  function promptIfNeeded() {
    if (shouldSkipBanner()) return false;
    const state = readState();
    if (state.decided) return false;
    return showPreferences({ mode: 'banner' });
  }

  function eraseLocalDeviceData() {
    const removed = [];
    const isIosNative = Boolean(
      root.Capacitor?.getPlatform?.() === 'ios' ||
      root.location?.protocol === 'capacitor:' ||
      (root.Capacitor?.isNativePlatform?.() && root.PathfindrConfig?.platform === 'ios')
    );
    try {
      if (typeof localStorage !== 'undefined') {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          // On iOS, preserve active Supabase session keys (`sb-*`) so Erase Local Data never silently corrupts signed-in state
          const matchAuth = !isIosNative && k && k.startsWith('sb-');
          if (k && (k.startsWith('pathfindr') || k.startsWith('heavens') || k.startsWith('pf_') || matchAuth)) {
            keys.push(k);
          }
        }
        keys.forEach((k) => {
          localStorage.removeItem(k);
          removed.push(k);
        });
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.clear();
      }
    } catch (_) {}
    currentState = defaultState();
    notifyListeners(currentState);
    return { removedCount: removed.length, removedKeys: removed };
  }

  function exportLocalDeviceData() {
    const localData = {};
    try {
      if (typeof localStorage !== 'undefined') {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('pathfindr') || k.startsWith('heavens') || k.startsWith('pf_')) && !k.includes('token') && !k.startsWith('sb-')) {
            const raw = localStorage.getItem(k);
            try {
              localData[k] = JSON.parse(raw);
            } catch (_) {
              localData[k] = raw;
            }
          }
        }
      }
    } catch (_) {}
    return {
      exportedAt: new Date().toISOString(),
      policyVersion: POLICY_VERSION,
      consentState: readState(),
      localStorageRecords: localData,
    };
  }

  const PathfindrConsent = {
    POLICY_VERSION,
    STORAGE_KEY,
    getState() {
      currentState = readState();
      return { ...currentState };
    },
    getConsent() {
      currentState = readState();
      return { ...currentState };
    },
    getRegionProfile: detectRegionProfile,
    isGlobalPrivacyControlEnabled,
    canUse,
    setConsent(patch) {
      return saveState(patch);
    },
    acceptAll() {
      const iosAdFree = Boolean(
        (isNativePlatform() || root.location?.protocol === 'capacitor:') &&
        (root.Capacitor?.getPlatform?.() === 'ios' || root.PathfindrConfig?.platform === 'ios' || root.location?.protocol === 'capacitor:') &&
        root.PathfindrConfig?.admob?.enabledOnIOS !== true
      );
      return saveState({ decided: true, analytics: !iosAdFree, advertising: !iosAdFree, isMinor: false, ageConfirmed: true });
    },
    rejectNonEssential() {
      return saveState({ decided: true, analytics: false, advertising: false });
    },
    withdrawAll() {
      return saveState({ decided: true, analytics: false, advertising: false });
    },
    reset() {
      safeRemove(STORAGE_KEY);
      safeRemove(LEGACY_ADS_KEY);
      currentState = defaultState();
      notifyListeners(currentState);
      return currentState;
    },
    onChange(cb) {
      if (typeof cb === 'function') listeners.add(cb);
      return () => listeners.delete(cb);
    },
    showPreferences,
    promptIfNeeded,
    eraseLocalDeviceData,
    exportLocalDeviceData,
  };

  root.PathfindrConsent = PathfindrConsent;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PathfindrConsent;
  }
})(typeof window !== 'undefined' ? window : globalThis);
