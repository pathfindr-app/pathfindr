'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadAuthEnv({
  pathname = '/heavens/',
  surfaceMeta = 'heavens',
  hasDrawerEl = true,
  native = false,
  heavensSupabase = { url: 'https://heavens-isolated.supabase.co', anonKey: 'heavens-anon-fixture' },
  userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
} = {}) {
  const storage = new Map();
  const createdClients = [];
  const deepLinkListeners = [];
  const browserCalls = [];
  const rpcCalls = [];
  let oauthCalls = [];
  let otpCalls = [];
  let verifyOtpCalls = [];
  let exchangeCodeCalls = [];

  const localStorage = {
    get length() { return storage.size; },
    key(i) { return Array.from(storage.keys())[i] || null; },
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear(),
  };

  const mockClient = {
    auth: {
      onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
      getSession: async () => ({ data: { session: null } }),
      signInWithOAuth: async (opts) => {
        oauthCalls.push(opts);
        return { data: { url: `https://auth.example/authorize?provider=${opts.provider}` }, error: null };
      },
      signInWithOtp: async (opts) => {
        otpCalls.push(opts);
        return { data: {}, error: null };
      },
      verifyOtp: async (opts) => {
        verifyOtpCalls.push(opts);
        return { data: { user: { id: 'u-otp-1', email: opts.email } }, error: null };
      },
      exchangeCodeForSession: async (code) => {
        exchangeCodeCalls.push(code);
        return { data: { session: { user: { id: 'u-pkce-1' } } }, error: null };
      },
      setSession: async () => ({ data: {}, error: null }),
      signOut: async () => ({ error: null }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { id: 'u-1', username: 'stargazer_1', has_purchased: false, heavens_full_folio: false },
            error: null,
          }),
        }),
      }),
    }),
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      if (name === 'save_natal_profile' && args?.p_birth_date === '1999-01-01') {
        return {
          data: {
            saved: false,
            locked: true,
            upgrade_required: true,
            locked_birth_date: '1991-06-20',
            message: 'Free accounts are locked to one natal birthday.',
          },
          error: null,
        };
      }
      if (name === 'delete_own_account') {
        return { data: { deleted: true, deleted_at: '2026-12-16T00:00:00Z' }, error: null };
      }
      return { data: { saved: true, locked: true }, error: null };
    },
  };

  const context = {
    URL,
    URLSearchParams,
    console: { log() {}, warn() {}, error() {} },
    localStorage,
    navigator: { userAgent },
    location: {
      origin: native ? 'capacitor://localhost' : 'https://www.pathfindr.world',
      protocol: native ? 'capacitor:' : 'https:',
      hostname: native ? 'localhost' : 'www.pathfindr.world',
      pathname,
    },
    document: {
      querySelector(sel) {
        if (sel === 'meta[name="pathfindr-app-surface"]' && surfaceMeta) {
          return { getAttribute: () => surfaceMeta };
        }
        return null;
      },
      getElementById(id) {
        if (id === 'heavens-account-drawer' && hasDrawerEl) return {};
        return null;
      },
    },
    supabase: {
      createClient(url, anonKey, options) {
        createdClients.push({ url, anonKey, options });
        return mockClient;
      },
    },
    Capacitor: native
      ? {
          isNativePlatform: () => true,
          getPlatform: () => 'ios',
          Plugins: {
            App: { addListener: (_ev, fn) => deepLinkListeners.push(fn) },
            Browser: {
              open: async (opts) => browserCalls.push(['open', opts]),
              close: async () => browserCalls.push(['close']),
            },
          },
        }
      : undefined,
    open: () => {},
  };
  context.window = context;

  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8'), context);
  if (heavensSupabase !== undefined) {
    context.PathfindrConfig.heavensSupabase = heavensSupabase;
  }
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'auth.js'), 'utf8'), context);

  return {
    context,
    config: context.PathfindrConfig,
    auth: context.PathfindrAuth,
    storage,
    createdClients,
    deepLinkListeners,
    browserCalls,
    rpcCalls,
    oauthCalls,
    otpCalls,
    verifyOtpCalls,
    exchangeCodeCalls,
  };
}

test('strict account isolation routes Heavens to dedicated Supabase and fails closed if unconfigured', async () => {
  // 1. Fail closed when heavensSupabase is blank/unconfigured (NEVER falls back to wxlglepsypmpnupxexoc!)
  const unconfigured = loadAuthEnv({
    pathname: '/heavens/',
    heavensSupabase: { url: '', anonKey: '' },
  });
  assert.equal(unconfigured.config.getAppSurface(), 'heavens');
  assert.equal(unconfigured.config.getSupabaseConfig('heavens').isolatedMissing, true);
  await unconfigured.auth.init();
  assert.equal(unconfigured.createdClients.length, 0);
  assert.equal(unconfigured.auth.client, null);

  // 2. Configured Heavens uses dedicated URL + PKCE flowType
  const heavensEnv = loadAuthEnv({ pathname: '/heavens/' });
  await heavensEnv.auth.init();
  assert.equal(heavensEnv.createdClients.length, 1);
  assert.equal(heavensEnv.createdClients[0].url, 'https://heavens-isolated.supabase.co');
  assert.equal(heavensEnv.createdClients[0].options?.auth?.flowType, 'pkce');

  // 3. Pathfindr road game keeps legacy wxlglepsypmpnupxexoc config untouched
  const gameEnv = loadAuthEnv({ pathname: '/', surfaceMeta: null, hasDrawerEl: false });
  assert.equal(gameEnv.config.getAppSurface(), 'game');
  await gameEnv.auth.init();
  assert.equal(gameEnv.createdClients.length, 1);
  assert.equal(gameEnv.createdClients[0].url, 'https://wxlglepsypmpnupxexoc.supabase.co');
});

test('one-click Social OAuth supports Apple, Google, Facebook, X and strictly rejects Discord/Twitch', async () => {
  const env = loadAuthEnv({ pathname: '/heavens/' });
  await env.auth.init();

  const providers = [...env.auth.getAvailableOAuthProviders().map((p) => p.id)];
  assert.deepEqual(providers, ['apple', 'google', 'facebook', 'x']);
  assert.equal(providers.includes('discord'), false);
  assert.equal(providers.includes('twitch'), false);

  await env.auth.signInWithApple();
  await env.auth.signInWithGoogle();
  await env.auth.signInWithFacebook();
  await env.auth.signInWithX();

  assert.deepEqual([...env.oauthCalls.map((c) => c.provider)], ['apple', 'google', 'facebook', 'x']);
  assert.equal(env.oauthCalls[0].options.scopes, 'name email');
  assert.equal(env.oauthCalls[0].options.redirectTo, 'https://www.pathfindr.world/heavens/');

  const discordRes = await env.auth.signInWithProvider('discord');
  const twitchRes = await env.auth.signInWithProvider('twitch');
  assert.equal(discordRes.success, false);
  assert.equal(twitchRes.success, false);
});

test('native Capacitor OAuth uses auth-callback PKCE deep-link flow and blocks host-prefix spoofing', async () => {
  const env = loadAuthEnv({ pathname: '/heavens/', native: true });
  await env.auth.init();

  await env.auth.signInWithGoogle();
  assert.equal(env.oauthCalls[0].options.skipBrowserRedirect, true);
  assert.equal(env.oauthCalls[0].options.redirectTo, 'https://www.pathfindr.world/auth-callback?app=heavens&native=1');
  assert.equal(env.browserCalls[0][0], 'open');

  // Host-prefix spoofing MUST be rejected
  await env.deepLinkListeners[0]({ url: 'pathfindr://auth.evil.com/?code=steal_me' });
  assert.equal(env.exchangeCodeCalls.length, 0);

  // Valid PKCE callback exchanges code and closes Browser sheet
  await env.deepLinkListeners[0]({ url: 'pathfindr://auth?code=pkce_valid_123' });
  assert.deepEqual([...env.exchangeCodeCalls], ['pkce_valid_123']);
  assert.equal(env.browserCalls.some(([kind]) => kind === 'close'), true);
});

test('passwordless Magic Link, 6-digit OTP, single-birthday lock RPC, and scoped account deletion work cleanly', async () => {
  const env = loadAuthEnv({ pathname: '/heavens/' });
  await env.auth.init();

  const otpRes = await env.auth.signInWithMagicLink('StarGazer@Example.com');
  assert.equal(otpRes.success, true);
  assert.equal(env.otpCalls[0].email, 'stargazer@example.com');

  const verifyRes = await env.auth.verifyEmailOtp('StarGazer@Example.com', '123456');
  assert.equal(verifyRes.success, true);
  assert.equal(env.auth.currentUser.id, 'u-otp-1');

  const lockErr = await env.auth.saveNatalProfile({ birthDate: '1999-01-01' });
  assert.equal(lockErr.success, false);
  assert.equal(lockErr.upgradeRequired, true);
  assert.equal(lockErr.lockedBirthDate, '1991-06-20');

  // Account deletion wipes ONLY Heavens & active project's sb- token, preserving road-game token
  env.storage.set('sb-heavens-isolated-auth-token', 'heavens-token');
  env.storage.set('sb-wxlglepsypmpnupxexoc-auth-token', 'game-token');
  env.storage.set('heavens_natal_profile', '{}');
  env.storage.set('pathfindr_game_state', '{}');

  const delRes = await env.auth.deleteAccount({ confirmed: true });
  assert.equal(delRes.success, true);
  assert.equal(env.storage.get('sb-heavens-isolated-auth-token'), undefined);
  assert.equal(env.storage.get('heavens_natal_profile'), undefined);
  assert.equal(env.storage.get('sb-wxlglepsypmpnupxexoc-auth-token'), 'game-token');
  assert.equal(env.storage.get('pathfindr_game_state'), '{}');
});

test('auth-callback.html supports PKCE ?code= + #hash forwarding for native deep links and /heavens/ web redirects', () => {
  const callbackHtml = fs.readFileSync(path.join(ROOT, 'auth-callback.html'), 'utf8');
  const scriptMatch = callbackHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'auth-callback.html script block present');

  function runCallback({ search = '', hash = '', ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints = 0 } = {}) {
    const locationObj = { search, hash, href: '' };
    const timers = [];
    const dom = {
      error: { textContent: '', appendChild() {} },
      message: { textContent: '' },
      loader: { style: {} },
    };
    const ctx = {
      URLSearchParams,
      navigator: { userAgent: ua, maxTouchPoints },
      window: { location: locationObj },
      document: {
        getElementById: (id) => (id === 'error' ? dom.error : null),
        querySelector: (sel) => (sel === '.message' ? dom.message : sel === '.loader' ? dom.loader : null),
        createElement: () => ({ style: {}, setAttribute() {} }),
        createTextNode: (t) => ({ textContent: t }),
      },
      setTimeout: (fn) => { timers.push(fn); return timers.length; },
    };
    vm.runInNewContext(scriptMatch[1], ctx);
    return { locationObj, timers };
  }

  // Native iOS PKCE code redirect -> pathfindr://auth?code=...
  const mobilePkce = runCallback({ search: '?app=heavens&native=1&code=abc_pkce_999' });
  assert.equal(mobilePkce.locationObj.href, 'pathfindr://auth?code=abc_pkce_999');

  // Web /heavens/ PKCE redirect -> /heavens/?code=...
  const webPkce = runCallback({
    search: '?app=heavens&code=web_pkce_777',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  });
  webPkce.timers[0]();
  assert.equal(webPkce.locationObj.href, '/heavens/?code=web_pkce_777');

  // Legacy Pathfindr game implicit hash redirect preserves exact compatibility with stage-homepage-release.cjs
  assert.ok(callbackHtml.includes("window.location.href = '/' + hash"), 'Preserves stage-homepage-release.cjs hook');
});

test('Heavens Account Drawer UI exposes Apple, Google, Facebook, X + Magic Link without Discord or Twitch, and isolated SQL schema is complete', () => {
  const html = fs.readFileSync(path.join(ROOT, 'heavens/index.html'), 'utf8');
  assert.ok(html.includes('<meta name="pathfindr-app-surface" content="heavens" />'));
  assert.ok(html.includes('id="btn-account-apple"'));
  assert.ok(html.includes('id="btn-account-google"'));
  assert.ok(html.includes('id="btn-account-facebook"'));
  assert.ok(html.includes('id="btn-account-x"'));
  assert.ok(html.includes('id="btn-account-mode-magic"'));
  assert.ok(html.includes('id="account-otp-input"'));
  assert.equal(/discord|twitch/i.test(html), false, 'Discord and Twitch must be excluded from Heavens UI');

  const drawerSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/account-drawer.js'), 'utf8');
  assert.ok(drawerSrc.includes('signInWithFacebook'));
  assert.ok(drawerSrc.includes('signInWithX'));
  assert.ok(drawerSrc.includes('signInWithMagicLink'));
  assert.ok(drawerSrc.includes('verifyEmailOtp'));
  assert.equal(/discord|twitch/i.test(drawerSrc), false, 'Discord and Twitch must be excluded from account-drawer.js');

  const sql = fs.readFileSync(path.join(ROOT, 'supabase/heavens/001_heavens_isolated_schema.sql'), 'utf8');
  for (const required of [
    'CREATE TABLE IF NOT EXISTS public.users',
    'heavens_full_folio',
    'heavens_daily_oracle_expires_at',
    'revenuecat_app_user_id',
    'natal_birth_date',
    'CREATE TABLE IF NOT EXISTS public.natal_charts',
    'CREATE OR REPLACE FUNCTION public.protect_purchase_status()',
    'CREATE OR REPLACE FUNCTION public.save_natal_profile(',
    'CREATE TABLE IF NOT EXISTS public.user_privacy_consents',
    'CREATE OR REPLACE FUNCTION public.record_privacy_consent(',
    'CREATE OR REPLACE FUNCTION public.export_own_data()',
    'CREATE OR REPLACE FUNCTION public.delete_own_account()',
    'CREATE OR REPLACE FUNCTION public.enforce_data_retention()',
    "'0 3 * * *'",
  ]) {
    assert.ok(sql.includes(required), `Missing required SQL construct: ${required}`);
  }
});
