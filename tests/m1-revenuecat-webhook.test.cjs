'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const { createHeavensRevenueCatWebhookHandler } = require('../api/heavens-revenuecat-webhook.js');
const { createNarrationHandler } = require('../api/heavens-leda-narration.js');
const { createSupabaseDeliveryStore } = require('../heavens/server/guide-delivery-store.cjs');

function createSharedHeavensDb(uid, token, email) {
  const users = new Map([
    [uid, {
      id: uid,
      email,
      display_name: 'Native Buyer',
      has_purchased: false,
      heavens_full_folio: false,
      heavens_daily_oracle_expires_at: null,
      revenuecat_app_user_id: null,
    }],
  ]);
  const transactions = new Map();
  const audioCache = new Map();

  const db = {
    auth: {
      getUser: async (t) =>
        t === token
          ? { data: { user: { id: uid, email } }, error: null }
          : { data: { user: null }, error: Error('Invalid JWT') },
    },
    rpc: async (fnName, params) => {
      if (fnName === 'consume_heavens_ai_allowance') {
        return {
          data: {
            allowed: true,
            day_used: 1,
            daily_limit: params?.p_daily_limit || 15,
            month_cost_microcents: params?.p_cost_microcents || 1000,
            monthly_cap_microcents: params?.p_monthly_cap_microcents || 2500000,
            reset_at: new Date(Date.now() + 86400 * 1000).toISOString(),
          },
          error: null,
        };
      }
      return { data: null, error: Error(`Unknown RPC ${fnName}`) };
    },
    storage: {
      from() {
        return {
          upload: async () => ({ error: null }),
          createSignedUrl: async (p) => ({ data: { signedUrl: `https://signed.heavens.test/${p}` }, error: null }),
        };
      },
    },
    from(table) {
      let action = 'select';
      let values = null;
      const filters = [];
      const q = {
        select() { action = 'select'; return q; },
        update(v) { action = 'update'; values = v; return q; },
        upsert(v) {
          action = 'upsert';
          values = v;
          if (table === 'transactions') {
            transactions.set(v.revenuecat_event_id, { ...v });
          } else if (table === 'leda_audio_cache') {
            audioCache.set(`${v.cache_key}|${v.script_hash}|${v.voice_id}`, { ...v });
          }
          return Promise.resolve({ data: v, error: null });
        },
        eq(k, v) { filters.push([k, v]); return q; },
        gt() { return q; },
        maybeSingle() {
          if (table === 'users') {
            const u = [...users.values()].find((r) => filters.every(([k, v]) => r[k] === v)) || null;
            return Promise.resolve({ data: u ? { ...u } : null, error: null });
          }
          if (table === 'leda_audio_cache') {
            return Promise.resolve({ data: null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            if (table === 'users' && action === 'update') {
              const u = [...users.values()].find((r) => filters.every(([k, v]) => r[k] === v));
              if (u) Object.assign(u, values);
              return { data: u || null, error: null };
            }
            if (table === 'transactions' && action === 'select') {
              const list = [...transactions.values()].filter((r) => filters.every(([k, v]) => r[k] === v));
              return { data: list, error: null };
            }
            return { data: null, error: null };
          }).then(resolve, reject);
        },
      };
      return q;
    },
  };
  return { db, users, transactions };
}

test('P0-3: Signed RevenueCat INITIAL_PURCHASE + EXPIRATION updates public.users and flips /api/heavens-leda-narration 403 -> 200 -> 403', async () => {
  const uid = 'dddddddd-4444-4444-8444-444444444444';
  const jwt = 'jwt-native-ios-buyer';
  const rcSecret = 'rc_whsec_heavens_super_secret_key_2026';

  const { db, users, transactions } = createSharedHeavensDb(uid, jwt, 'ios@pathfindr.test');
  const rcHandler = createHeavensRevenueCatWebhookHandler({
    getHeavensDb: () => db,
    getAuthSecret: () => rcSecret,
  });
  const deliveryStore = createSupabaseDeliveryStore({ db, enforcePaidEntitlement: true });
  const narrationHandler = createNarrationHandler({
    getStore: () => deliveryStore,
    synthesizeLedaSpeech: async () => ({
      audioBuffer: Buffer.from('RIFF....WAVEfmt '),
      mimeType: 'audio/wav',
      durationSec: 4.2,
    }),
    transcribeWordTimings: async () => ({ wordTimings: [] }),
  });

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      req.body = Buffer.concat(chunks).toString('utf8');
      if (req.url.startsWith('/api/heavens-revenuecat-webhook')) return rcHandler(req, res);
      if (req.url.startsWith('/api/heavens-leda-narration')) return narrationHandler(req, res);
      res.statusCode = 404;
      res.end('{}');
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    const postJson = async (pathUrl, body, authHeader) => {
      const args = [
        '-s', '-w', '\nHTTP=%{http_code}',
        '-X', 'POST', `http://127.0.0.1:${port}${pathUrl}`,
        '-H', 'Content-Type: application/json',
      ];
      if (authHeader) args.push('-H', `Authorization: ${authHeader}`);
      args.push('-d', JSON.stringify(body));
      const { stdout } = await execFileAsync('curl.exe', args);
      const [bodyLine, statusLine] = stdout.trim().split('\n');
      return { status: Number(statusLine.replace('HTTP=', '')), json: JSON.parse(bodyLine) };
    };

    const narrationReq = {
      script: 'Tonight Jupiter stands high in Taurus above your horizon.',
      cacheKey: 'leda_abcdef12:2026-12:daily_leda:step_01',
      clipId: 'step_01',
      voiceId: 'leda-v1',
      alignBeats: false,
    };

    // 0. Before purchase -> 403 ENTITLEMENT_REQUIRED
    const pre = await postJson('/api/heavens-leda-narration', narrationReq, `Bearer ${jwt}`);
    assert.equal(pre.status, 403);
    assert.equal(pre.json.code, 'ENTITLEMENT_REQUIRED');

    // 1. Unauthorized webhook rejected -> 401
    const unauth = await postJson('/api/heavens-revenuecat-webhook', { event: { id: 'rc_bad', type: 'INITIAL_PURCHASE' } }, 'Bearer wrong_secret');
    assert.equal(unauth.status, 401);

    // 2. Signed RevenueCat INITIAL_PURCHASE for heavens_daily_oracle_monthly
    const expFutureMs = Date.now() + 30 * 86400 * 1000;
    const initRes = await postJson('/api/heavens-revenuecat-webhook', {
      api_version: '1.0',
      event: {
        id: 'rc_evt_init_001',
        type: 'INITIAL_PURCHASE',
        app_user_id: uid,
        product_id: 'heavens_daily_oracle_monthly',
        entitlement_ids: ['heavens_daily_oracle', 'heavens_full_folio'],
        purchased_at_ms: Date.now(),
        expiration_at_ms: expFutureMs,
        price_in_purchased_currency: 3.99,
        currency: 'USD',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
      },
    }, `Bearer ${rcSecret}`);
    assert.equal(initRes.status, 200);
    assert.equal(users.get(uid).heavens_daily_oracle_expires_at, new Date(expFutureMs).toISOString());
    assert.equal(users.get(uid).heavens_full_folio, true);
    assert.equal(transactions.get('rc_evt_init_001').status, 'completed');

    // 3. /api/heavens-leda-narration now returns 200!
    const live = await postJson('/api/heavens-leda-narration', narrationReq, `Bearer ${jwt}`);
    assert.equal(live.status, 200);
    assert.equal(live.json.ok, true);
    assert.equal(live.json.mode, 'voiced_instrument');

    // 4. Signed RevenueCat EXPIRATION revokes Daily Oracle immediately
    const expPastMs = Date.now() - 5000;
    const expRes = await postJson('/api/heavens-revenuecat-webhook', {
      api_version: '1.0',
      event: {
        id: 'rc_evt_exp_002',
        type: 'EXPIRATION',
        app_user_id: uid,
        product_id: 'heavens_daily_oracle_monthly',
        entitlement_ids: ['heavens_daily_oracle'],
        expiration_at_ms: expPastMs,
        store: 'APP_STORE',
        environment: 'PRODUCTION',
      },
    }, `Bearer ${rcSecret}`);
    assert.equal(expRes.status, 200);
    assert.ok(Date.parse(users.get(uid).heavens_daily_oracle_expires_at) <= Date.now());
    assert.equal(users.get(uid).heavens_full_folio, false);

    // 5. /api/heavens-leda-narration returns 403 ENTITLEMENT_REQUIRED again!
    const post = await postJson('/api/heavens-leda-narration', narrationReq, `Bearer ${jwt}`);
    assert.equal(post.status, 403);
    assert.equal(post.json.code, 'ENTITLEMENT_REQUIRED');
  } finally {
    server.close();
  }
});
