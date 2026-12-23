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
  assert.ok(workflow.includes('<key>NSPrivacyTracking</key>\n            <false/>'));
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
