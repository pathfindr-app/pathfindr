'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

test('Pathfindr iOS identity, Capacitor v8 alignment, and zero-AdMob/zero-ATT posture are enforced', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies['@capacitor/ios'], '@capacitor/ios must be installed');
  assert.ok(pkg.dependencies['@capacitor-community/apple-sign-in'], 'native Apple Sign-In plugin must be installed');
  assert.equal(pkg.dependencies['@capacitor-community/admob'], undefined, 'AdMob must be removed');
  assert.match(pkg.dependencies['@capacitor/cli'], /^\^8\./, '@capacitor/cli must align with Capacitor 8');

  const capCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8'));
  assert.equal(capCfg.appName, 'Pathfindr');
  assert.equal(capCfg.appId, 'world.pathfindr.app');

  const plist = fs.readFileSync(path.join(ROOT, 'ios/App/App/Info.plist'), 'utf8');
  assert.ok(plist.includes('<string>Pathfindr</string>'), 'CFBundleDisplayName must be Pathfindr');
  assert.ok(!plist.includes('GADApplicationIdentifier'), 'Info.plist must not contain AdMob App ID');
  assert.ok(!plist.includes('NSUserTrackingUsageDescription'), 'Info.plist must not request ATT tracking');
  assert.ok(!plist.includes('SKAdNetworkItems'), 'Info.plist must not include SKAdNetworkItems');

  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-build.yml'), 'utf8');
  assert.ok(workflow.includes("Set :CFBundleDisplayName 'Pathfindr'"));
  assert.ok(workflow.includes('PrivacyInfo.xcprivacy.bak'), 'ios-build.yml must preserve committed PrivacyInfo.xcprivacy SSOT');
  assert.ok(workflow.includes('TARGETED_DEVICE_FAMILY=1'));
  assert.ok(workflow.includes('com.apple.developer.applesignin'));

  const cfg = require(path.join(ROOT, 'config.js'));
  assert.equal(cfg.app.name, 'Pathfindr');
  assert.equal(cfg.admob.enabledOnIOS, false);
  assert.equal(cfg.heavensApiOrigin, 'https://www.pathfindr.world');
});

test('api/heavens-geocode.js and api/heavens-geo.js emit Capacitor iOS CORS headers and handle OPTIONS', async () => {
  const geocodeHandler = require(path.join(ROOT, 'api/heavens-geocode.js'));
  const geoHandler = require(path.join(ROOT, 'api/heavens-geo.js'));

  const makeRes = () => {
    const headers = {};
    return {
      statusCode: 200,
      headers,
      body: '',
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      end(chunk = '') { this.body += chunk; },
    };
  };

  for (const handler of [geocodeHandler, geoHandler]) {
    const res = makeRes();
    await handler(
      { method: 'OPTIONS', headers: { origin: 'capacitor://localhost' }, url: '/' },
      res
    );
    assert.equal(res.statusCode, 204);
    assert.equal(res.headers['access-control-allow-origin'], 'capacitor://localhost');
  }

  const geoRes = makeRes();
  await geoHandler(
    {
      method: 'GET',
      headers: {
        origin: 'capacitor://localhost',
        'x-vercel-ip-latitude': '20.7984',
        'x-vercel-ip-longitude': '-156.3319',
        'x-vercel-ip-city': 'Wailuku',
        'x-vercel-ip-country': 'US',
      },
      url: '/api/heavens-geo',
    },
    geoRes
  );
  assert.equal(geoRes.statusCode, 200);
  assert.equal(geoRes.headers['access-control-allow-origin'], 'capacitor://localhost');
  const parsed = JSON.parse(geoRes.body);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.city, 'Wailuku');
});

test('getDigitalDisplayPrice cleanly separates Web ($3) from iOS StoreKit localized priceString', async () => {
  const mod = await import('../heavens/src/ui/entitlements.js');

  // Web environment -> web catalog price
  global.window = {
    location: { protocol: 'https:', hostname: 'www.pathfindr.world' },
  };
  const webPrice = mod.getDigitalDisplayPrice('heavens_full_folio');
  assert.equal(webPrice.source, 'web_catalog');
  assert.equal(webPrice.shortPrice, '$3');

  // iOS native before RevenueCat loads -> neutral storekit_pending (never flashes hardcoded USD $1.99 or $3)
  global.window = {
    location: { protocol: 'capacitor:', hostname: 'localhost' },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
    PathfindrConfig: {
      platform: 'ios',
      catalog: { digital: { heavens_full_folio: { iosFallbackPriceDisplay: '$1.99' } } },
    },
  };
  const iosPending = mod.getDigitalDisplayPrice('heavens_full_folio');
  assert.equal(iosPending.source, 'storekit_pending');
  assert.equal(iosPending.shortPrice, '');
  assert.equal(iosPending.priceLabel, 'One-time unlock');

  // iOS native with StoreKit localized price loaded via RevenueCat
  global.window.PathfindrPayments = {
    products: [{ id: 'heavens_full_folio', price: '€1.99' }],
  };
  const iosStoreKit = mod.getDigitalDisplayPrice('heavens_full_folio');
  assert.equal(iosStoreKit.source, 'app_store_storekit');
  assert.equal(iosStoreKit.priceLabel, '€1.99 one-time');

  delete global.window;
});

test('auth.js uses native SignInWithApple + signInWithIdToken on iOS before web OAuth fallback', async () => {
  let idTokenPayload = null;
  const env = {
    window: {
      location: { origin: 'capacitor://localhost', protocol: 'capacitor:', pathname: '/heavens/' },
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        Plugins: {
          SignInWithApple: {
            async authorize(opts) {
              assert.equal(opts.clientId, 'world.pathfindr.app');
              assert.ok(opts.nonce && opts.nonce.length >= 32);
              return { response: { identityToken: 'apple-jwt-token-xyz' } };
            },
          },
        },
      },
    },
    PathfindrConfig: {
      app: { bundleId: 'world.pathfindr.app' },
      getAppSurface: () => 'heavens',
    },
    crypto: require('node:crypto').webcrypto,
    TextEncoder,
    console: { log() {}, warn() {}, error() {} },
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'auth.js'), 'utf8') + ';globalThis.auth = PathfindrAuth;', env);
  env.auth.client = {
    auth: {
      async signInWithIdToken(payload) {
        idTokenPayload = payload;
        return { data: { user: { id: 'user-123' } }, error: null };
      },
    },
  };
  env.auth.loadProfile = async () => {};

  const res = await env.auth.signInWithApple();
  assert.equal(res.success, true);
  assert.equal(res.nativeApple, true);
  assert.equal(idTokenPayload.provider, 'apple');
  assert.equal(idTokenPayload.token, 'apple-jwt-token-xyz');
  assert.ok(idTokenPayload.nonce && idTokenPayload.nonce.length >= 32);
});

test('Info.plist, PrivacyInfo.xcprivacy, and CI workflows enforce ITMS-90683/ITMS-91053 & zero-tracker posture', () => {
  const plist = fs.readFileSync(path.join(ROOT, 'ios/App/App/Info.plist'), 'utf8');
  for (const key of [
    'NSCameraUsageDescription',
    'NSLocationWhenInUseUsageDescription',
    'NSLocationAlwaysAndWhenInUseUsageDescription',
    'NSMotionUsageDescription',
    'ITSAppUsesNonExemptEncryption',
  ]) {
    assert.ok(plist.includes(`<key>${key}</key>`), `Info.plist must include ${key}`);
  }
  assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);

  const priv = fs.readFileSync(path.join(ROOT, 'ios/App/App/PrivacyInfo.xcprivacy'), 'utf8');
  assert.match(priv, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  for (const reason of ['CA92.1', 'C617.1', '35F9.1', 'E174.1']) {
    assert.ok(priv.includes(`<string>${reason}</string>`), `PrivacyInfo.xcprivacy must include ${reason}`);
  }

  const buildWf = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-build.yml'), 'utf8');
  assert.ok(buildWf.includes('ITSAppUsesNonExemptEncryption'), 'ios-build.yml must check ITSAppUsesNonExemptEncryption in IPA');
  assert.ok(buildWf.includes('NSPrivacyTracking'), 'ios-build.yml must check NSPrivacyTracking=false in IPA');
  assert.ok(buildWf.includes('AppIcon60x60@2x.png'), 'ios-build.yml must verify AppIcon exists in IPA');

  const simWf = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-sim-smoke.yml'), 'utf8');
  assert.ok(simWf.includes('AppIcon.appiconset'), 'ios-sim-smoke.yml must generate AppIcon.appiconset');
  assert.ok(simWf.includes('PrivacyInfo.xcprivacy'), 'ios-sim-smoke.yml must validate PrivacyInfo.xcprivacy');
  assert.ok(simWf.includes('sim_settled.png'), 'ios-sim-smoke.yml must wait past splash and fail if stuck');
  assert.ok(simWf.includes("default: 'macos-15'"), 'ios-sim-smoke.yml should default to Apple Silicon macos-15');
});

test('iOS runtime modules suppress FOLIO10/ORACLE15 perks, Full Folio/Early Access copy, and analytics on native iOS', async () => {
  const entMod = await import('../heavens/src/ui/entitlements.js');
  const acctMod = await import('../heavens/src/ui/account-drawer.js');
  const veilsMod = await import('../heavens/src/ui/membership-veils.js');
  const analyticsMod = await import('../heavens/src/ui/analytics.js');

  global.window = {
    location: { protocol: 'capacitor:', hostname: 'localhost', pathname: '/heavens/', search: '', hash: '' },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
    PathfindrConfig: { platform: 'ios' },
  };
  global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

  const ctrl = entMod.createEntitlementController();
  ctrl.setTier('full_folio');
  assert.equal(ctrl.getPhysicalPerk(), null, 'iOS must not expose FOLIO10 physical coupon in IAP/app flow');
  ctrl.setTier('daily_oracle');
  assert.equal(ctrl.getPhysicalPerk(), null, 'iOS must not expose ORACLE15 physical coupon in IAP/app flow');

  for (const tier of ['free', 'full_folio', 'daily_oracle']) {
    for (const isSignedIn of [false, true]) {
      const html = acctMod.renderMembershipPerksMarkup({ isSignedIn, tier });
      assert.equal(/Full Folio|Early Access|Coming Soon|FOLIO10|ORACLE15|Google Play|Stripe/i.test(html), false,
        `iOS account perks leaked banned copy for tier=${tier} signedIn=${isSignedIn}: ${html}`);
    }
  }

  for (const featureKey of ['all_finishes', 'all_veils', 'unlimited_profiles', 'full_time_travel', 'all_guide_lessons']) {
    const copy = veilsMod.describeLockedFeatureContext({ featureKey });
    assert.match(copy, /Pathfindr Pass/, `iOS lock copy for ${featureKey} must say Pathfindr Pass`);
    assert.equal(/Full Folio|Early Access|Coming Soon|FOLIO10|10% lifetime/i.test(copy), false,
      `iOS lock copy leaked banned wording for ${featureKey}: ${copy}`);
  }

  // Analytics must remain completely disabled on native iOS even on a non-localhost hostname
  let tracked = false;
  global.window.location = { protocol: 'https:', hostname: 'www.pathfindr.world', pathname: '/heavens/' };
  global.window.PathfindrTelemetry = { track: () => { tracked = true; } };
  analyticsMod.trackHeavensEvent('heavens_test_event');
  assert.equal(tracked, false, 'Native iOS must never emit telemetry events');
  global.sessionStorage = { getItem: () => '{"channel":"meta","utm_source":"fb"}', setItem() {} };
  assert.deepEqual(analyticsMod.collectHeavensAttribution(), {}, 'Native iOS must never read web attribution storage');

  // Capacitor protocol fallback must still trigger analytics firewall even without Capacitor bridge object
  global.window = {
    location: { protocol: 'capacitor:', hostname: 'localhost', pathname: '/heavens/' },
    PathfindrTelemetry: { track: () => { tracked = true; } },
  };
  analyticsMod.trackHeavensEvent('heavens_test_event_2');
  assert.equal(tracked, false, 'capacitor: protocol must never emit telemetry events');

  // describeLockedFeatureContext must ignore banned custom reason text on iOS
  const sanitizedReason = veilsMod.describeLockedFeatureContext({
    featureKey: 'all_finishes',
    reason: 'Unlock Full Folio with FOLIO10 (Early Access)',
  });
  assert.match(sanitizedReason, /Pathfindr Pass/);
  assert.equal(/Full Folio|Early Access|FOLIO10/i.test(sanitizedReason), false);

  delete global.window;
  delete global.localStorage;
  delete global.sessionStorage;
});

test('Stage 1 regression guards: dist scrubbing, empty StoreKit price, single store listener, safe-area CSS, and CI parity', () => {
  const buildSrc = fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8');
  assert.match(buildSrc, /\/all 10 themes[\s\S]*?\/gi/, 'build.js payments.js regex must be case-insensitive');

  const deskSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/desktop-instruments.js'), 'utf8');
  assert.match(deskSrc, /lockShortPrice\s*\?\s*`All 10 \(\$\{escapeXml\(lockShortPrice\)\}\)/,
    'desktop-instruments.js must guard empty lockShortPrice before rendering All 10 (...)');

  const appSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/app.js'), 'utf8');
  assert.equal(/getElementById\("order-full-store-link"\)\?\.addEventListener/.test(appSrc), false,
    'app.js must not attach a duplicate #order-full-store-link listener alongside commerce-studio.js');

  const stylesCss = fs.readFileSync(path.join(ROOT, 'heavens/styles.css'), 'utf8');
  assert.match(stylesCss, /\.share-toast\s*\{[^}]*env\(safe-area-inset-bottom/,
    '.share-toast must respect env(safe-area-inset-bottom)');
  assert.match(stylesCss, /@media\s*\(max-width:\s*1039px\)[\s\S]*?orientation:\s*landscape\)\s*\{\s*\.heavens-commerce-drawer,[\s\S]*?env\(safe-area-inset-top/,
    '.heavens-commerce-drawer mobile/landscape rule must respect env(safe-area-inset-top)');

  const authCb = fs.readFileSync(path.join(ROOT, 'auth-callback.html'), 'utf8');
  assert.ok(authCb.includes('viewport-fit=cover'), 'auth-callback.html must include viewport-fit=cover');

  const veilsSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/membership-veils.js'), 'utf8');
  assert.match(veilsSrc, /result\?\.redirected\s*\|\|\s*result\?\.pending[\s\S]*?nativeIOS/,
    'membership-veils.js pending checkout status must branch on nativeIOS');

  const simWf = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-sim-smoke.yml'), 'utf8');
  assert.ok(simWf.includes('PrivacyInfo.xcprivacy.bak'), 'ios-sim-smoke.yml must preserve PrivacyInfo.xcprivacy across cap add ios');
  assert.ok(simWf.includes('.removeAlpha()'), 'ios-sim-smoke.yml must strip alpha before computing RGB pixel diff');
  assert.ok(simWf.includes('CFBundleURLTypes'), 'ios-sim-smoke.yml must configure pathfindr:// URL scheme');

  const buildWf = fs.readFileSync(path.join(ROOT, '.github/workflows/ios-build.yml'), 'utf8');
  assert.ok(buildWf.includes('distinctIds.size > 1'), 'ios-build.yml must guard against multi-target pbxproj overwrite');
  assert.ok(buildWf.includes('Failed to match Capacitor pbxproj anchors'), 'ios-build.yml must fail closed on missing pbxproj anchors');

  // Verify fresh dist/ outputs contain zero mangled sentences and zero residual banned config/payments strings
  const distPay = fs.readFileSync(path.join(ROOT, 'dist/payments.js'), 'utf8');
  assert.equal(/10% lifetime store savings|15% off physical|Early Access/i.test(distPay), false,
    'dist/payments.js must have zero Early Access / store savings / 15% off physical copy');
  const distVeils = fs.readFileSync(path.join(ROOT, 'dist/heavens/src/ui/membership-veils.js'), 'utf8');
  assert.equal(/Early Access unlocked — Pathfindr Pass unlocked/i.test(distVeils), false,
    'dist/heavens/src/ui/membership-veils.js must not contain mangled double-unlock message');
  assert.equal(/isNativeIOS\(\)\s*\?\s*"Pathfindr Pass unlocked\."\s*:\s*"Pathfindr Pass unlocked\."/.test(distVeils), false,
    'dist/heavens/src/ui/membership-veils.js must not contain redundant Pathfindr Pass ternary');
  const distHtml = fs.readFileSync(path.join(ROOT, 'dist/heavens/index.html'), 'utf8');
  assert.ok(distHtml.includes('<div class="veil-invite-block" hidden>'),
    'dist/heavens/index.html must ship .veil-invite-block hidden statically');
  assert.equal(distHtml.includes('Native App Store waitlist'), false,
    'dist/heavens/index.html must strip PWA waitlist title attribute');
  assert.equal(/Map of the Heavens/i.test(distHtml), false,
    'dist/heavens/index.html must contain zero retired Map of the Heavens copy');
  assert.equal(/Map of the Heavens/i.test(distPay), false,
    'dist/payments.js must contain zero retired Map of the Heavens copy');
  const distCfg = fs.readFileSync(path.join(ROOT, 'dist/config.js'), 'utf8');
  assert.equal(/sky walkthrough,\s*synastry\./i.test(distCfg), false,
    'dist/config.js must not contain mangled ", synastry." grammar');
  const distCat = fs.readFileSync(path.join(ROOT, 'dist/heavens/data/merch-catalog.json'), 'utf8');
  assert.equal(/Full Folio|15% off all physical/i.test(distCat), false,
    'dist/heavens/data/merch-catalog.json must not contain Full Folio or 15% off promo copy');
  assert.equal(fs.existsSync(path.join(ROOT, 'dist/prints/celestial-mockup-compositor.js')), false,
    'Dead celestial-mockup-compositor.js (missing 8/9 assets) must not ship in dist/');
});

test('Stage 2 L1 behavioral guards: first-time Apple Sign-In without Postgrest .catch(), guest IAP refresh, store stopPropagation, and restore labels', async () => {
  // 1) First-time native Sign in with Apple with givenName/familyName/authorizationCode and thenable WITHOUT .catch()
  let revokeStoreCalled = false;
  let profileLoaded = false;
  let webOauthFallbackCalled = false;
  const env = {
    window: {
      location: { origin: 'capacitor://localhost', protocol: 'capacitor:', pathname: '/heavens/' },
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        Plugins: {
          SignInWithApple: {
            async authorize() {
              return {
                response: {
                  identityToken: 'apple-jwt-first-login',
                  authorizationCode: 'apple-auth-code-123',
                  givenName: 'Ada',
                  familyName: 'Lovelace',
                },
              };
            },
          },
        },
      },
    },
    PathfindrConfig: {
      app: { bundleId: 'world.pathfindr.app' },
      heavensApiOrigin: 'https://www.pathfindr.world',
      getAppSurface: () => 'heavens',
    },
    fetch: async (url, opts) => {
      if (String(url).includes('/api/heavens-apple-revoke')) {
        const body = JSON.parse(opts.body);
        if (body.action === 'store' && body.authorizationCode === 'apple-auth-code-123') {
          revokeStoreCalled = true;
        }
      }
      return { ok: true, async json() { return { ok: true }; } };
    },
    AbortController,
    setTimeout,
    clearTimeout,
    crypto: require('node:crypto').webcrypto,
    TextEncoder,
    console: { log() {}, warn() {}, error() {} },
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'auth.js'), 'utf8') + ';globalThis.auth = PathfindrAuth;', env);
  env.auth.client = {
    auth: {
      async signInWithIdToken() {
        return { data: { user: { id: 'u-first' }, session: { access_token: 'tok-123' } }, error: null };
      },
      async updateUser() { return { data: {}, error: null }; },
    },
    from() {
      return {
        update() {
          return {
            eq() {
              // Deliberately mimic Supabase PostgrestFilterBuilder: thenable with NO .catch() method!
              return { then(cb) { return Promise.resolve({ error: null }).then(cb); } };
            },
          };
        },
      };
    },
  };
  env.auth.loadProfile = async () => { profileLoaded = true; };
  env.auth.signInWithProvider = async () => { webOauthFallbackCalled = true; return { success: false }; };

  const res = await env.auth.signInWithApple();
  assert.equal(res.success, true, 'First-time Apple Sign-In must not throw TypeError on PostgrestFilterBuilder');
  assert.equal(res.nativeApple, true);
  assert.equal(revokeStoreCalled, true, 'Must store Apple authorizationCode for Guideline 5.1.1(v) revocation');
  assert.equal(profileLoaded, true, 'Must await loadProfile after first-time native Apple Sign-In');
  assert.equal(webOauthFallbackCalled, false, 'Must never fall back to web OAuth after native Face ID succeeds');

  // 2) Guest iOS IAP refreshNativeEntitlements() must unlock when PathfindrPayments returns { heavens_full_folio: true } (no .success key)
  const entMod = await import('../heavens/src/ui/entitlements.js');
  global.window = {
    location: { protocol: 'capacitor:', hostname: 'localhost', pathname: '/heavens/', search: '', hash: '' },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
    PathfindrConfig: { platform: 'ios' },
    PathfindrPayments: {
      async refreshNativeEntitlements() {
        return { heavens_full_folio: true, heavens_daily_oracle: false, premium: false };
      },
    },
  };
  global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const ctrl = entMod.createEntitlementController();
  const refreshOut = await ctrl.refreshNativeEntitlements();
  assert.equal(refreshOut.tier, 'full_folio', 'Guest iOS IAP must unlock on refreshNativeEntitlements without .success property');
  assert.equal(refreshOut.restored, true);
  delete global.window;
  delete global.localStorage;

  // 3) commerce-studio.js #order-full-store-link must stopPropagation() so app.js global handler doesn't double-open Browser
  const commSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/commerce-studio.js'), 'utf8');
  assert.match(commSrc, /fullStoreLinkEl\?\.addEventListener\("click"[\s\S]*?e\.stopPropagation\(\);/,
    'commerce-studio.js must call e.stopPropagation() on #order-full-store-link to avoid double Browser.open()');

  // 4) account-drawer.js restore handler must map full_folio -> Pathfindr Pass & daily_oracle -> Guided Briefings on iOS
  const acctSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/account-drawer.js'), 'utf8');
  assert.match(acctSrc, /btnRestore\?\.addEventListener\("click"[\s\S]*?Pathfindr Pass[\s\S]*?Guided Briefings/,
    'account-drawer.js restore message must use Pathfindr Pass / Guided Briefings on iOS');
  assert.match(acctSrc, /res\?\.nativeApple/, 'account-drawer.js must not say Redirecting after native Apple Sign-In completes');

  // 5) consent.js manual settings modal hides analytics toggle on ad-free iOS
  const consentSrc = fs.readFileSync(path.join(ROOT, 'consent.js'), 'utf8');
  assert.match(consentSrc, /\} else if \(isIosAdFree\) \{[\s\S]*?zero third-party analytics/,
    'consent.js must hide unreachable analytics opt-in checkbox on ad-free iOS');

  // 6) Verify Capacitor CORS OPTIONS handling across Heavens API routes
  const makeRes = () => {
    const headers = {};
    return { statusCode: 200, headers, body: '', setHeader(k, v) { headers[k.toLowerCase()] = v; }, end(c = '') { this.body += c; } };
  };
  for (const rel of ['api/heavens-apple-revoke.js', 'api/heavens-checkout.js', 'api/heavens-leda-narration.js', 'api/heavens-personal-guide.js', 'api/heavens-redeem-invite.js', 'api/prints.js']) {
    const handler = require(path.join(ROOT, rel));
    const res = makeRes();
    await handler({ method: 'OPTIONS', headers: { origin: 'capacitor://localhost' }, url: '/' }, res);
    assert.equal(res.statusCode, 204, `${rel} OPTIONS must return 204`);
    assert.equal(res.headers['access-control-allow-origin'], 'capacitor://localhost', `${rel} must allow capacitor://localhost`);
  }
});

test('Stage 2 L2 behavioral guards: StoreKit Ask-to-Buy pending (code 20), guest refund downgrade, iOS printCreditAvailable=false, full PII sweep & consent.js acceptAll', async () => {
  // 1) payments.js maps RevenueCat PAYMENT_PENDING_ERROR ('20') to { pending: true } (Ask-to-Buy) and skips checkStripeRedirect on native iOS
  const payEnv = {
    window: {
      location: { protocol: 'capacitor:', hostname: 'localhost', search: '?purchase=success', pathname: '/heavens/' },
      Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
      history: { replaceState() { throw new Error('checkStripeRedirect must not run on native iOS'); } },
      dispatchEvent() {},
    },
    PathfindrConfig: {
      platform: 'ios',
      revenuecat: { apiKey: { ios: 'appl_test' }, products: { heavens_full_folio: 'heavens_full_folio' }, entitlements: {} },
    },
    CustomEvent: class CustomEvent { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    document: { addEventListener() {} },
    URLSearchParams,
    console: { log() {}, warn() {}, error() {} },
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'payments.js'), 'utf8') + ';globalThis.payments = PathfindrPayments;', payEnv);
  payEnv.payments.initialized = true;
  payEnv.payments.Purchases = {
    async getOfferings() {
      return {
        current: {
          availablePackages: [
            { identifier: '$rc_lifetime', product: { identifier: 'heavens_full_folio' } },
          ],
        },
      };
    },
    async purchasePackage() {
      const err = new Error('Deferred payment pending');
      err.code = '20';
      throw err;
    },
    async getCustomerInfo() {
      return { customerInfo: { entitlements: { active: {} } } };
    },
  };
  payEnv.payments.products = [{ id: 'heavens_full_folio', package: { identifier: '$rc_lifetime' } }];
  const pendingOut = await payEnv.payments.purchaseRevenueCatProduct('heavens_full_folio');
  assert.equal(pendingOut.pending, true, 'RevenueCat code 20 (Ask-to-Buy) must return pending: true');
  assert.equal(pendingOut.success, false);
  await payEnv.payments.checkStripeRedirect();
  const emptyAuthoritative = await payEnv.payments.refreshNativeEntitlements();
  assert.equal(emptyAuthoritative.authoritative, true, 'Live getCustomerInfo() success must mark authoritative: true');
  payEnv.payments.Purchases.getCustomerInfo = async () => { throw new Error('offline'); };
  const offlineFallback = await payEnv.payments.refreshNativeEntitlements();
  assert.equal(offlineFallback.authoritative, false, 'Offline getCustomerInfo() error must mark authoritative: false');

  // 2) entitlements.js downgrades refunded guest IAP on authoritative:true, preserves on authoritative:false, and keeps printCreditAvailable=false on iOS
  const entMod = await import('../heavens/src/ui/entitlements.js');
  const mem = new Map();
  global.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  global.window = {
    location: { protocol: 'capacitor:', hostname: 'localhost', pathname: '/heavens/', search: '', hash: '' },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
    PathfindrConfig: { platform: 'ios' },
    PathfindrPayments: {
      async refreshNativeEntitlements() {
        return { heavens_full_folio: false, heavens_daily_oracle: false, premium: false, authoritative: false };
      },
    },
  };
  const ctrl = entMod.createEntitlementController();
  ctrl.setTier('full_folio', { unlockedVia: 'revenuecat_iap' });
  await ctrl.refreshNativeEntitlements();
  assert.equal(ctrl.getState().tier, 'full_folio', 'Offline non-authoritative refresh must preserve unlocked guest pass');
  global.window.PathfindrPayments.refreshNativeEntitlements = async () => ({
    heavens_full_folio: false, heavens_daily_oracle: false, premium: false, authoritative: true,
  });
  await ctrl.refreshNativeEntitlements();
  assert.equal(ctrl.getState().tier, 'free', 'Authoritative empty RevenueCat response must downgrade refunded/expired guest pass');
  ctrl.syncFromServerProfile({ heavens_full_folio: true, print_credit_redeemed: false });
  assert.equal(ctrl.getState().printCreditAvailable, false, 'iOS syncFromServerProfile must never set printCreditAvailable=true');
  delete global.window;
  delete global.localStorage;

  // 3) auth.js _clearLocalAccountStorage purges consent UUID + pending invite + sessionStorage birth PII on Heavens deletion
  const ls = new Map([
    ['pathfindr_consent_synced_sig_v1', 'user-uuid-123|2026-12-19|0|0|'],
    ['pathfindr_consent_v2', '{"decided":true}'],
    ['pathfindr_pending_invite_code_v1', 'FREE2026'],
    ['unrelated_keep', 'ok'],
  ]);
  const ss = new Map([
    ['pathfindr_pending_guest_birth_v1', '{"date":"1990-01-01"}'],
    ['pf_sid_v1', 'sid-123'],
  ]);
  const clearEnv = {
    window: { location: { origin: 'capacitor://localhost', protocol: 'capacitor:', pathname: '/heavens/' } },
    PathfindrConfig: { getAppSurface: () => 'heavens', heavensSupabase: { url: 'https://abc.supabase.co' } },
    localStorage: {
      get length() { return ls.size; },
      key: (i) => Array.from(ls.keys())[i] || null,
      getItem: (k) => ls.get(k) || null,
      removeItem: (k) => ls.delete(k),
    },
    sessionStorage: { removeItem: (k) => ss.delete(k) },
    console: { log() {}, warn() {}, error() {} },
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'auth.js'), 'utf8') + ';globalThis.auth = PathfindrAuth;', clearEnv);
  clearEnv.auth._clearLocalAccountStorage();
  assert.equal(ls.has('pathfindr_consent_synced_sig_v1'), false, 'Deleted user UUID must be purged');
  assert.equal(ls.has('pathfindr_consent_v2'), false);
  assert.equal(ls.has('pathfindr_pending_invite_code_v1'), false);
  assert.equal(ls.has('unrelated_keep'), true);
  assert.equal(ss.has('pathfindr_pending_guest_birth_v1'), false, 'Guest birth PII in sessionStorage must be purged');
  assert.equal(ss.has('pf_sid_v1'), false);

  // 4) consent.js acceptAll() must force analytics: false on ad-free iOS (even with capacitor: protocol fallback)
  const cMem = new Map();
  const cEnv = {
    window: {
      location: { protocol: 'capacitor:', hostname: 'localhost', pathname: '/heavens/', search: '' },
      PathfindrConfig: { platform: 'ios', admob: { enabledOnIOS: false } },
    },
    localStorage: { getItem: (k) => cMem.get(k) || null, setItem: (k, v) => cMem.set(k, v), removeItem: (k) => cMem.delete(k) },
    navigator: { language: 'en-US' },
    Intl,
    Date,
    console: { log() {}, warn() {}, error() {} },
  };
  cEnv.globalThis = cEnv;
  cEnv.self = cEnv;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'consent.js'), 'utf8'), cEnv);
  const st = cEnv.window.PathfindrConsent.acceptAll();
  assert.equal(st.analytics, false, 'Ad-free iOS acceptAll() must never persist analytics: true');
  assert.equal(st.advertising, false, 'Ad-free iOS acceptAll() must never persist advertising: true');

  // 5) Landscape mobile-ui.css must override portrait left/max-height on #mobile-sheet.mobile-sheet
  const mCss = fs.readFileSync(path.join(ROOT, 'heavens/mobile-ui.css'), 'utf8');
  assert.match(mCss, /@media\s*\(max-width:\s*1039px\)\s*and\s*\(max-height:\s*500px\)\s*and\s*\(orientation:\s*landscape\)[\s\S]*?#mobile-sheet\.mobile-sheet\[data-detent="half"\][\s\S]*?left:\s*auto\s*!important/,
    'mobile-ui.css must dock #mobile-sheet to right in iPhone landscape without portrait left/max-height override');
});
