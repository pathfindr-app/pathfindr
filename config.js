/**
 * Pathfindr Configuration
 *
 * IMPORTANT: Replace placeholder values with your actual API keys before deploying.
 * Never commit real API keys to version control.
 */

const PathfindrConfig = {
  // ===========================================
  // SUPABASE - Pathfindr Road-Game Authentication & Database (LEGACY / WEB GAME)
  // Get these from: https://supabase.com/dashboard/project/YOUR_PROJECT/settings/api
  // ===========================================
  supabase: {
    url: 'https://wxlglepsypmpnupxexoc.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind4bGdsZXBzeXBtcG51cHhleG9jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc2ODgwMDIsImV4cCI6MjA4MzI2NDAwMn0.f_X3NWT6Gck2m4UDCqkvScJ-CwBH8oO22pELTflFxJ8',
  },

  // ===========================================
  // HEAVENS SUPABASE - Dedicated Isolated Project for Map of the Heavens
  // 100% isolated users, natal charts, entitlements, privacy consents & retention
  // from the Pathfindr road game (`wxlglepsypmpnupxexoc`).
  // ===========================================
  heavensSupabase: {
    url: 'https://muhoktuvudgtrtavrtmq.supabase.co',
    anonKey: 'sb_publishable_CDQGFO66BXvBiwxla_NHwQ_t5OHWc7Z',
  },

  // ===========================================
  // HEAVENS OAUTH PUBLIC CLIENT IDS (Secrets remain strictly server-side in Supabase Auth)
  // ===========================================
  heavensOAuth: {
    google: {
      projectId: 'map-of-the-heavens',
      webClientId: '660924649641-iir66hfghceqbgh76152f85hulc5rkl4.apps.googleusercontent.com',
      iosClientId: '660924649641-if5ho3gen58sac8df3mhctqn9k06k7en.apps.googleusercontent.com',
      androidClientId: '660924649641-si9flsi1q5kgp46int222vrb85je4n0l.apps.googleusercontent.com',
    },
    apple: {
      // Enrollment ID L94KXZPSD8 (submerg5d@gmail.com) activating
      servicesId: 'world.pathfindr.heavens.signin',
    },
    facebook: {
      appId: '1164646412934847',
    },
    x: {
      clientId: 'LTF1dUZMR3NTb2FZS3pwSmlqLTY6MTpjaQ',
    },
  },

  // ===========================================
  // GOOGLE ADMOB - Legacy Road-Game Ads (DISABLED ON PATHFINDR iOS)
  // Pathfindr iOS ships with zero third-party ads and zero ATT tracking.
  // ===========================================
  admob: {
    enabledOnIOS: false,
    // App IDs (Android legacy only)
    appId: {
      ios: '',
      android: 'ca-app-pub-9697527729469740~6163363259',
    },
    // Ad Unit IDs
    banner: {
      ios: 'ca-app-pub-9697527729469740/9112960222',
      android: 'ca-app-pub-9697527729469740/9983188767',
    },
    interstitial: {
      ios: 'ca-app-pub-9697527729469740/6750698376',
      android: 'ca-app-pub-9697527729469740/8615617845',
    },
    rewarded: {
      ios: '',  // Add later if needed
      android: '',  // Add later if needed
    },
    // Test mode - automatically disabled on production domains and native release builds.
    // scripts/build.js stamps app.releaseBuild = true for store releases unless --debug-ads is passed.
    // Overridable locally via PathfindrConfig.admob.testing or window.__PATHFINDR_DEBUG_ADS__ = true.
    testing: false,
  },

  // ===========================================
  // STRIPE - Web Digital & All-Platform Physical Goods (Apple 3.1.3(e))
  // Get these from: https://dashboard.stripe.com/apikeys
  // ===========================================
  stripe: {
    publishableKey: 'pk_live_51SmYlPF241gDG9XDTe2tTZ11giUqHTLBgS5nAF27M3eWCM8CyzoMVfCDhAWrlurQ39VK1T0l76UmmtTDOk7bA4Tj00vJHJ2htU',
    priceId: 'price_1Smgc6F241gDG9XDTt9aK3Io', // Legacy Pathfindr web game Pro ($2)
    // Optional Heavens web-only Stripe price IDs (native iOS/Android MUST use RevenueCat IAP per Apple 3.1.1)
    heavensPriceIds: {
      heavens_full_folio: '',
      heavens_daily_oracle_monthly: '',
      heavens_daily_oracle_annual: '',
    },
    heavensCheckoutEndpoint: '/api/heavens-checkout',
    physicalCheckoutEndpoint: 'https://www.pathfindr.world/api/prints?action=checkout',
  },

  // ===========================================
  // REVENUECAT - In-App Purchases (iOS & Android — Apple 3.1.1 / Google Play Billing)
  // Get these from: https://app.revenuecat.com/
  // ===========================================
  revenuecat: {
    // Public SDK API Keys (one per platform; never put secret keys here)
    apiKey: {
      ios: 'YOUR_REVENUECAT_IOS_API_KEY',          // Populate from RevenueCat dashboard before iOS TestFlight
      android: 'goog_YtSHMcSsmTibhXcGCPvHccYJIwB', // RevenueCat public API key for Android
    },
    // Store Product IDs (must match App Store Connect & Google Play Console)
    products: {
      heavens_full_folio: 'heavens_full_folio',                     // $12.99 one-time non-consumable
      heavens_daily_oracle_monthly: 'heavens_daily_oracle_monthly', // $3.99/mo auto-renewable subscription
      heavens_daily_oracle_annual: 'heavens_daily_oracle_annual',   // $29.99/yr auto-renewable subscription
      premium: 'pathfindr_premium',                                 // Legacy Pathfindr web game Pro
    },
    // Entitlement IDs configured in RevenueCat
    entitlements: {
      heavens_full_folio: 'heavens_full_folio',
      heavens_daily_oracle: 'heavens_daily_oracle',
      premium: 'premium',
    },
  },

  // ===========================================
  // COMMERCE COMPLIANCE CATALOG (Apple 3.1.1 vs 3.1.3(e))
  // ===========================================
  catalog: {
    digital: {
      heavens_full_folio: {
        id: 'heavens_full_folio',
        entitlement: 'heavens_full_folio',
        title: 'Pathfindr — Early Access Pass',
        description: 'Early access introductory unlock: all 10 engraved plate themes, all sky veils, multiple saved birth charts, full time travel, Leda App Guide & Intro to Astrology 101, plus 10% lifetime store savings.',
        priceDisplay: '$3.00',
        iosFallbackPriceDisplay: '$1.99',
        priceCents: 300,
        iosPriceCents: 199,
        billingType: 'one_time',
        nativeChannel: 'revenuecat_iap',
        webChannel: 'stripe',
        appleGuideline: '3.1.1',
      },
      heavens_daily_oracle_monthly: {
        id: 'heavens_daily_oracle_monthly',
        entitlement: 'heavens_daily_oracle',
        title: 'Daily Oracle — Monthly',
        description: 'Daily personalized AI + Leda voiced sky walkthrough, synastry, and 15% off physical prints & apparel.',
        priceDisplay: '$3.99/mo',
        priceCents: 399,
        billingType: 'subscription',
        period: 'monthly',
        nativeChannel: 'revenuecat_iap',
        webChannel: 'stripe',
        appleGuideline: '3.1.1',
      },
      heavens_daily_oracle_annual: {
        id: 'heavens_daily_oracle_annual',
        entitlement: 'heavens_daily_oracle',
        title: 'Daily Oracle — Annual',
        description: 'Daily personalized AI + Leda voiced sky walkthrough, synastry, and 15% off physical prints & apparel (save 37%).',
        priceDisplay: '$29.99/yr',
        priceCents: 2999,
        billingType: 'subscription',
        period: 'annual',
        nativeChannel: 'revenuecat_iap',
        webChannel: 'stripe',
        appleGuideline: '3.1.1',
      },
      pathfindr_premium: {
        id: 'pathfindr_premium',
        entitlement: 'premium',
        title: 'Pathfindr Pro (Web)',
        description: 'Remove ads + unlock Explorer & Visualizer modes in Pathfindr web game.',
        priceDisplay: '$2.00',
        priceCents: 200,
        billingType: 'one_time',
        nativeChannel: 'revenuecat_iap',
        webChannel: 'stripe',
        appleGuideline: '3.1.1',
      },
    },
    physical: {
      // Apple Guideline 3.1.3(e) & Google Play Payments Policy:
      // Physical fine-art prints & shipped heavyweight cotton apparel MUST use Stripe Checkout / Apple Pay
      // on ALL platforms (web, iOS, Android) and MUST NOT use In-App Purchase.
      billingAllPlatforms: 'stripe_apple_pay',
      iapProhibited: true,
      appleGuideline: '3.1.3(e)',
      fullFolioBonusThresholdUsd: 49,
      allowedCheckoutOrigins: [
        'https://checkout.stripe.com',
        'https://www.pathfindr.world',
        'https://pathfindr.world',
      ],
    },
  },

  // ===========================================
  // APP SETTINGS
  // ===========================================
  heavensApiOrigin: 'https://www.pathfindr.world',
  app: {
    name: 'Pathfindr',
    bundleId: 'world.pathfindr.app',
    version: '1.1.0',
    buildId: 'pathfindr-20261222.01',
    releaseBuild: false, // Stamped to true by scripts/build.js for native store builds
  },

  // ===========================================
  // GOOGLE ADSENSE - Web Ads
  // Get these from: https://www.google.com/adsense/
  // ===========================================
  adsense: {
    // Your AdSense publisher ID (ca-pub-XXXXXXXXXXXXXXXX)
    publisherId: 'ca-pub-9697527729469740',
    // Ad slot IDs
    slots: {
      banner: '7519750912',  // Pathfindr Banner - horizontal responsive
      interstitial: null,    // Web interstitials handled by Auto ads
    },
  },

  // ===========================================
  // AD PLACEMENT SETTINGS
  // ===========================================
  ads: {
    showInlineBetweenRounds: false,   // Keep the route recap and Next Round unobstructed
    showBannerOnMenu: false,           // No banner on main menu
    showBannerBetweenRounds: false,    // Results stay focused on the route and score
    interstitialEveryRounds: 10,       // Free solo play: one transition ad per ten completed rounds
    bannerPosition: 'top',             // Top of screen during round recaps
  },

  // ===========================================
  // FEATURE FLAGS
  // ===========================================
  features: {
    leaderboards: true,
    playerJourney: true,
    rewardedAds: true,
  },

  // ===========================================
  // FREE ANALYTICS & SESSION REPLAY (Public Client Tokens Only — Zero Secrets)
  // Loaded via /analytics-providers.js honoring consent.js, GPC, DNT & minor protections.
  // ===========================================
  analytics: {
    posthogKey: 'phc_s7YzQNmBRhtb7gXiWCmbqE8AxaZ99964GFGibDSrHG8t',
    posthogHost: 'https://us.i.posthog.com',
    clarityId: 'zwfmapwpu1',
  },

  // ===========================================
  // ADMIN CONFIGURATION (UI convenience ONLY — NEVER a server trust boundary)
  // Server-side authorization MUST use Supabase JWT app_metadata.role === 'admin'
  // or service_role keys, NEVER client config.
  // ===========================================
  admin: {
    // Checked only against verified Supabase auth session user (never mutable window.pathfindrUser)
    emails: [
      'pathfindr.game@gmail.com',
      'pathfinder.game@gmail.com',
    ],
  },

  // ===========================================
  // SOCIAL CHANNELS / COMMUNITY SETTINGS
  // ===========================================
  social: {
    supportEmail: 'hello@pathfindr.world',
    channels: {
      x: 'https://x.com/Pathfindr',
      instagram: 'https://www.instagram.com/pathfindr/',
    },

    // Optional webhook used for in-app feedback. For safety, this defaults to empty.
    feedbackWebhook: '',

    // If no webhook is configured, feedback goes to email above via mailto.
    feedbackTag: 'soft-launch-feedback',
  },
};

// Detect platform
PathfindrConfig.platform = (() => {
  if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform()) {
    return window.Capacitor.getPlatform(); // 'ios' or 'android'
  }
  return 'web';
})();

// Gate AdMob test mode safely:
// - Release builds (app.releaseBuild === true) and production hosts ALWAYS use testing = false.
// - Local dev servers (localhost / 127.0.0.1 / explicit debug flag) safely use testing = true.
PathfindrConfig.admob.testing = (() => {
  if (PathfindrConfig.app.releaseBuild === true) return false;
  if (typeof window !== 'undefined') {
    if (window.__PATHFINDR_RELEASE__ === true) return false;
    if (window.__PATHFINDR_DEBUG_ADS__ === true) return true;
    const host = window.location?.hostname || '';
    if (host === 'pathfindr.world' || host === 'www.pathfindr.world') return false;
    if (host === 'localhost' || host === '127.0.0.1') {
      // On Capacitor native WebView, hostname is 'localhost', so only enable test ads if NOT a release build
      return !window.Capacitor?.isNativePlatform?.();
    }
  }
  return false;
})();

// Helper to check if user has purchased ad-free / digital unlock
// Uses PathfindrAuth as source of truth to prevent console tampering
PathfindrConfig.isAdFree = () => {
  // Admins are always ad-free (UI-only check backed by verified Supabase session)
  if (PathfindrConfig.isAdmin()) return true;
  if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.hasPurchased) {
    return PathfindrAuth.hasPurchased();
  }
  return false;
};

// Helper to detect which isolated app surface is active ('heavens' vs 'game')
PathfindrConfig.getAppSurface = () => {
  if (typeof window !== 'undefined') {
    if (window.__PATHFINDR_APP_SURFACE__ === 'heavens') return 'heavens';
    if (window.__PATHFINDR_APP_SURFACE__ === 'game') return 'game';
    if (typeof document !== 'undefined') {
      const meta = document.querySelector('meta[name="pathfindr-app-surface"]');
      if (meta?.getAttribute('content') === 'heavens') return 'heavens';
      if (document.getElementById('heavens-account-drawer')) return 'heavens';
    }
    const path = String(window.location?.pathname || '');
    if (/^\/heavens(\/|$)/i.test(path)) return 'heavens';
    // Native mobile Capacitor builds (`scripts/build.js`) ship Map of the Heavens as primary app
    if (window.Capacitor?.isNativePlatform?.() && window.location?.hostname === 'localhost') {
      return 'heavens';
    }
  }
  return 'game';
};

// Route Heavens strictly to its isolated Supabase project (never silently fall back to game DB)
PathfindrConfig.getSupabaseConfig = (surface = PathfindrConfig.getAppSurface()) => {
  if (surface === 'heavens') {
    const hs = PathfindrConfig.heavensSupabase;
    if (hs && hs.url && hs.anonKey && !hs.url.includes('YOUR_') && !hs.anonKey.includes('YOUR_')) {
      return hs;
    }
    return { url: '', anonKey: '', isolatedMissing: true };
  }
  return PathfindrConfig.supabase;
};

// Helper to check if current user is an admin (UI-only — NEVER trusted for server authorization)
// SECURITY: Never reads mutable window.pathfindrUser; delegates strictly to verified PathfindrAuth session.
PathfindrConfig.isAdmin = () => {
  if (typeof PathfindrAuth !== 'undefined' && typeof PathfindrAuth.isAdmin === 'function') {
    return PathfindrAuth.isAdmin();
  }
  return false;
};

// Expose globally on window for scripts/modules accessing window.PathfindrConfig
if (typeof window !== 'undefined') {
  window.PathfindrConfig = PathfindrConfig;
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PathfindrConfig;
}
