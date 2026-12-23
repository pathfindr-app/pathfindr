const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

function loadConsent({ gpc = false, dnt = '0', tz = 'America/New_York', lang = 'en-US', native = false, storageInit = {} } = {}) {
  const store = new Map(Object.entries(storageInit));
  const localStorage = {
    get length() { return store.size; },
    key(i) { return Array.from(store.keys())[i] || null; },
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  const sessionStorage = { clear() {} };
  const origDTF = Intl.DateTimeFormat;
  const mockIntl = {
    DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: tz }) }),
  };
  const context = {
    URL,
    URLSearchParams,
    Intl: mockIntl,
    localStorage,
    sessionStorage,
    navigator: {
      language: lang,
      globalPrivacyControl: gpc,
      doNotTrack: dnt,
    },
    location: new URL('https://www.pathfindr.world/heavens/'),
    Capacitor: native ? { isNativePlatform: () => true } : undefined,
    console,
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'consent.js'), 'utf8'), context);
  // Restore reference sanity
  assert.ok(origDTF);
  return { consent: context.PathfindrConsent, store, context };
}

test('consent manager is fail-closed by default and enforces region age thresholds (India 18+, EEA 16+, US 13+)', () => {
  const india = loadConsent({ tz: 'Asia/Kolkata', lang: 'en-IN' });
  assert.equal(india.consent.getRegionProfile().region, 'IN');
  assert.equal(india.consent.getRegionProfile().minAge, 18);
  assert.equal(india.consent.canUse('essential'), true);
  assert.equal(india.consent.canUse('analytics'), false);
  assert.equal(india.consent.canUse('advertising'), false);

  const eu = loadConsent({ tz: 'Europe/Berlin', lang: 'de-DE' });
  assert.equal(eu.consent.getRegionProfile().region, 'EEA_UK_CH');
  assert.equal(eu.consent.getRegionProfile().minAge, 16);

  const brazil = loadConsent({ tz: 'America/Sao_Paulo', lang: 'pt-BR' });
  assert.equal(brazil.consent.getRegionProfile().region, 'LATAM');
  assert.equal(brazil.consent.getRegionProfile().minAge, 16);

  const us = loadConsent({ tz: 'America/Los_Angeles', lang: 'en-US' });
  assert.equal(us.consent.getRegionProfile().region, 'US');
  assert.equal(us.consent.getRegionProfile().minAge, 13);
});

test('Global Privacy Control (GPC) and minor status permanently block advertising/tracking even if acceptAll is called', () => {
  const gpcEnv = loadConsent({ gpc: true, tz: 'America/Los_Angeles' });
  gpcEnv.consent.acceptAll();
  assert.equal(gpcEnv.consent.canUse('advertising'), false);
  assert.equal(gpcEnv.consent.canUse('personalized_ads'), false);
  assert.equal(gpcEnv.consent.canUse('analytics'), true);
  assert.equal(gpcEnv.store.get('pathfindr-ads-consent-v1'), 'no');

  const minorEnv = loadConsent({ tz: 'Asia/Kolkata', lang: 'hi-IN' });
  minorEnv.consent.setConsent({ decided: true, analytics: true, advertising: true, isMinor: true });
  assert.equal(minorEnv.consent.canUse('analytics'), false);
  assert.equal(minorEnv.consent.canUse('advertising'), false);
  assert.equal(minorEnv.consent.canUse('personalized_ads'), false);
  assert.equal(minorEnv.store.get('pathfindr-ads-consent-v1'), 'no');
});

test('local data export & local data erasure work cleanly for guest users', () => {
  const env = loadConsent({
    storageInit: {
      heavens_natal_profile: JSON.stringify({ birthDate: '1991-06-20', city: 'Mumbai' }),
      'sb-secret-token': 'do-not-export',
    },
  });
  env.consent.acceptAll();
  const exported = env.consent.exportLocalDeviceData();
  assert.equal(exported.localStorageRecords.heavens_natal_profile.city, 'Mumbai');
  assert.equal(exported.localStorageRecords['sb-secret-token'], undefined);

  const erased = env.consent.eraseLocalDeviceData();
  assert.ok(erased.removedCount >= 3);
  assert.equal(env.store.get('heavens_natal_profile'), undefined);
  assert.equal(env.consent.canUse('advertising'), false);
});

test('ads.js runs Google UMP before ATT and enforces npa:true on both iOS and Android unless authorized', async () => {
  const callOrder = [];
  let bannerOpts = null;
  const mockAdMob = {
    async requestConsentInfo(opts) {
      callOrder.push(['UMP_INFO', opts]);
      return { status: 'REQUIRED', isConsentFormAvailable: true, privacyOptionsRequirementStatus: 'REQUIRED' };
    },
    async showConsentForm() {
      callOrder.push(['UMP_FORM']);
    },
    async trackingAuthorizationStatus() {
      callOrder.push(['ATT_STATUS']);
      return { status: 'denied' };
    },
    async initialize(opts) {
      callOrder.push(['ADMOB_INIT', opts]);
    },
    addListener() {},
    async prepareInterstitial() {},
    async prepareRewardedAd() {},
    async showBanner(opts) {
      bannerOpts = opts;
    },
  };

  // Default Pathfindr iOS ships ad-free (enabledOnIOS !== true) -> zero AdMob init / zero ATT prompt
  const iosDefaultEnv = {
    window: {
      Capacitor: { Plugins: { AdMob: mockAdMob } },
      PathfindrConsent: loadConsent({ tz: 'Europe/Paris' }).consent,
    },
    navigator: { globalPrivacyControl: false },
    PathfindrConfig: {
      platform: 'ios',
      admob: { enabledOnIOS: false, testing: false, banner: { ios: '' }, interstitial: { ios: '' }, rewarded: { ios: '' } },
      features: { rewardedAds: false },
      isAdFree: () => false,
    },
    console: { log() {}, warn() {}, error() {} },
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'ads.js'), 'utf8') + ';globalThis.ads = PathfindrAds;', iosDefaultEnv);
  await iosDefaultEnv.ads.init();
  await iosDefaultEnv.ads.showBanner('bottom');
  assert.equal(callOrder.length, 0);

  // If iOS ads are explicitly opted in, UMP -> ATT -> Initialize still enforces npa: true
  const env = {
    window: {
      Capacitor: { Plugins: { AdMob: mockAdMob } },
      PathfindrConsent: loadConsent({ tz: 'Europe/Paris' }).consent,
    },
    navigator: { globalPrivacyControl: false },
    PathfindrConfig: {
      platform: 'ios',
      admob: { enabledOnIOS: true, testing: false, banner: { ios: 'ca-test-banner' }, interstitial: { ios: 'ca-test-int' }, rewarded: { ios: 'ca-test-rew' } },
      features: { rewardedAds: true },
      isAdFree: () => false,
    },
    console: { log() {}, warn() {}, error() {} },
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'ads.js'), 'utf8') + ';globalThis.ads = PathfindrAds;', env);
  await env.ads.init();
  await env.ads.showBanner('bottom');

  assert.equal(callOrder[0][0], 'UMP_INFO');
  assert.equal(callOrder[1][0], 'UMP_FORM');
  assert.ok(callOrder.findIndex((c) => c[0] === 'ATT_STATUS') > callOrder.findIndex((c) => c[0] === 'UMP_FORM'));
  assert.ok(callOrder.findIndex((c) => c[0] === 'ADMOB_INIT') > callOrder.findIndex((c) => c[0] === 'ATT_STATUS'));
  assert.equal(bannerOpts.npa, true);

  // Test Android with declined/undecided app consent -> npa MUST be true!
  env.PathfindrConfig.platform = 'android';
  assert.equal(env.ads.shouldUseNonPersonalizedAds(), true);
});

test('global legal pages, vercel routes, iOS PrivacyInfo.xcprivacy, and Migration 037 satisfy global compliance checks', () => {
  const privacyHtml = fs.readFileSync(path.join(ROOT, 'website/privacy.html'), 'utf8');
  for (const required of [
    'privacy@pathfindr.world',
    'Digital Personal Data Protection Act, 2023',
    'Right to Nominate',
    'Data Protection Board of India',
    'under 18',
    'LGPD',
    'ANPD',
    'Agencia de Acceso a la Informaci',
    'Law No. 21.719',
    'Global Privacy Control',
    'Right to Appeal',
    'Standard Contractual Clauses',
    'data-retention.html',
    'id="account-deletion"',
  ]) {
    assert.ok(privacyHtml.includes(required), `website/privacy.html missing: ${required}`);
  }

  const termsHtml = fs.readFileSync(path.join(ROOT, 'website/terms.html'), 'utf8');
  for (const required of [
    'third-party beneficiaries',
    '24 hours before the end of the current billing period',
    'entertainment, artistic, educational, and reflective purposes only',
    'CDC Art. 49',
    'Consumer Protection Act 2019',
    'Art. 16(c)',
  ]) {
    assert.ok(termsHtml.includes(required), `website/terms.html missing: ${required}`);
  }

  const retentionHtml = fs.readFileSync(path.join(ROOT, 'website/data-retention.html'), 'utf8');
  assert.ok(retentionHtml.includes('365 days'));
  assert.ok(retentionHtml.includes('enforce_data_retention'));

  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const routeSrcs = vercel.routes.map((r) => r.src);
  assert.ok(routeSrcs.includes('^/privacy/?$'));
  assert.ok(routeSrcs.includes('^/terms/?$'));
  assert.ok(routeSrcs.includes('^/data-retention/?$'));
  assert.ok(vercel.routes[0].headers['Strict-Transport-Security']);

  const iosYml = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-build.yml'), 'utf8');
  assert.ok(iosYml.includes('cstr6suwn9.skadnetwork'));
  assert.ok(iosYml.includes('NSPrivacyCollectedDataTypeDeviceID'));
  assert.ok(iosYml.includes('NSPrivacyCollectedDataTypeAdvertisingData'));
  assert.ok(iosYml.includes('NSPrivacyAccessedAPICategoryUserDefaults'));
  assert.ok(iosYml.includes('NSPrivacyAccessedAPICategorySystemBootTime'));

  const heavensHtml = fs.readFileSync(path.join(ROOT, 'heavens/index.html'), 'utf8');
  assert.ok(heavensHtml.includes('../consent.js'));
  assert.ok(heavensHtml.includes('btn-account-privacy-settings'));
  assert.ok(heavensHtml.includes('btn-account-export-data'));
  assert.ok(heavensHtml.includes('btn-account-erase-local'));
  assert.ok(heavensHtml.includes('renew automatically unless cancelled at least 24 hours'));

  const mig037 = fs.readFileSync(path.join(ROOT, 'supabase/migrations/037_global_data_retention_and_privacy.sql'), 'utf8');
  assert.ok(mig037.includes('CREATE TABLE IF NOT EXISTS public.user_privacy_consents'));
  assert.ok(mig037.includes('CREATE OR REPLACE FUNCTION public.record_privacy_consent'));
  assert.ok(mig037.includes('CREATE OR REPLACE FUNCTION public.export_own_data'));
  assert.ok(mig037.includes('CREATE OR REPLACE FUNCTION public.enforce_data_retention'));
  assert.ok(mig037.includes('GRANT EXECUTE ON FUNCTION public.enforce_data_retention() TO service_role'));
});
