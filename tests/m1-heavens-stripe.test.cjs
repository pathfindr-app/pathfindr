'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const { createHeavensCheckoutHandler } = require('../api/heavens-checkout.js');
const { createHeavensStripeWebhookHandler } = require('../api/heavens-stripe-webhook.js');

function signStripePayload(payloadStr, secret, ts = Math.floor(Date.now() / 1000)) {
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${payloadStr}`, 'utf8').digest('hex');
  return `t=${ts},v1=${sig}`;
}

function makeRes() {
  const headers = {};
  let body = '';
  return {
    statusCode: 200,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    end(chunk = '') { body += chunk; },
    json() { return JSON.parse(body || '{}'); },
    headers,
  };
}

function createMockHeavensDb(initialUsers = []) {
  const users = new Map(initialUsers.map((u) => [u.id, { ...u }]));
  const transactions = new Map();

  const db = {
    auth: {
      getUser: async (token) => {
        const u = [...users.values()].find((r) => r._token === token);
        return u ? { data: { user: { id: u.id, email: u.email } }, error: null } : { data: { user: null }, error: Error('Invalid token') };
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
            const key = v.stripe_session_id || v.revenuecat_event_id || v.print_order_id || crypto.randomUUID();
            transactions.set(key, { ...(transactions.get(key) || {}), ...v });
          }
          return Promise.resolve({ data: v, error: null });
        },
        eq(k, v) { filters.push([k, v]); return q; },
        maybeSingle() {
          if (table === 'users') {
            const found = [...users.values()].find((r) => filters.every(([k, v]) => r[k] === v)) || null;
            return Promise.resolve({ data: found ? { ...found } : null, error: null });
          }
          if (table === 'transactions') {
            const found = [...transactions.values()].find((r) => filters.every(([k, v]) => r[k] === v)) || null;
            return Promise.resolve({ data: found ? { ...found } : null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            if (table === 'users' && action === 'update') {
              const found = [...users.values()].find((r) => filters.every(([k, v]) => r[k] === v));
              if (found) Object.assign(found, values);
              return { data: found || null, error: null };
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

test('P0-2: /api/heavens-checkout requires Heavens JWT, enforces server product allowlist, and blocks open redirects', async () => {
  const uid = 'aaaaaaaa-1111-4111-8111-111111111111';
  const { db } = createMockHeavensDb([
    { id: uid, email: 'stargazer@pathfindr.test', _token: 'jwt-valid', stripe_customer_id: null, heavens_full_folio: false, heavens_daily_oracle_expires_at: null },
  ]);
  const stripeCalls = [];
  const stripe = {
    checkout: {
      sessions: {
        create: async (params) => {
          stripeCalls.push(params);
          return { id: `cs_test_${stripeCalls.length}`, url: `https://checkout.stripe.com/c/pay/cs_test_${stripeCalls.length}` };
        },
      },
    },
  };

  const handler = createHeavensCheckoutHandler({
    env: { PRINTS_ORIGIN: 'https://www.pathfindr.world' },
    getHeavensDb: () => db,
    getStripe: () => stripe,
  });

  // 1. Missing JWT -> 401
  let res = makeRes();
  await handler({ method: 'POST', headers: {}, body: { productKey: 'heavens_full_folio' } }, res);
  assert.equal(res.statusCode, 401);

  // 2. Unknown product / arbitrary priceId -> 400
  res = makeRes();
  await handler({ method: 'POST', headers: { authorization: 'Bearer jwt-valid' }, body: { productKey: 'evil_tier', priceId: 'price_1_cent' } }, res);
  assert.equal(res.statusCode, 400);

  // 3. Full Folio one-time checkout (mode: 'payment') + blocks evil successUrl
  res = makeRes();
  await handler({
    method: 'POST',
    headers: { authorization: 'Bearer jwt-valid' },
    body: {
      productKey: 'heavens_full_folio',
      mode: 'subscription', // ignored by server
      priceId: 'price_attacker', // ignored by server
      successUrl: 'https://evil.attacker.com/phish',
    },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().mode, 'payment');
  assert.equal(stripeCalls[0].mode, 'payment');
  assert.equal(stripeCalls[0].line_items[0].price_data.unit_amount, 300);
  assert.equal(stripeCalls[0].metadata.heavens_user_id, uid);
  assert.ok(stripeCalls[0].success_url.startsWith('https://www.pathfindr.world/heavens/'));

  // 4. Daily Oracle monthly subscription (mode: 'subscription' + recurring month + subscription_data.metadata)
  res = makeRes();
  await handler({
    method: 'POST',
    headers: { authorization: 'Bearer jwt-valid' },
    body: { productKey: 'heavens_daily_oracle_monthly' },
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().mode, 'subscription');
  assert.equal(stripeCalls[1].mode, 'subscription');
  assert.equal(stripeCalls[1].line_items[0].price_data.unit_amount, 399);
  assert.equal(stripeCalls[1].line_items[0].price_data.recurring.interval, 'month');
  assert.equal(stripeCalls[1].subscription_data.metadata.heavens_product_key, 'heavens_daily_oracle_monthly');
});

test('P0-2: /api/heavens-stripe-webhook handles checkout.session.completed, invoice.paid, and customer.subscription.deleted atomically via signed HTTP', async () => {
  const uidSubOnly = 'bbbbbbbb-2222-4222-8222-222222222222';
  const uidLifetime = 'cccccccc-3333-4333-8333-333333333333';
  const { db, users, transactions } = createMockHeavensDb([
    { id: uidSubOnly, email: 'sub@pathfindr.test', has_purchased: false, heavens_full_folio: false, heavens_daily_oracle_expires_at: null, stripe_customer_id: null },
    { id: uidLifetime, email: 'folio@pathfindr.test', has_purchased: false, heavens_full_folio: false, heavens_daily_oracle_expires_at: null, stripe_customer_id: null },
  ]);

  const webhookSecret = 'whsec_test_heavens_secret_123456';
  const handler = createHeavensStripeWebhookHandler({
    getHeavensDb: () => db,
    getWebhookSecret: () => webhookSecret,
  });

  const server = http.createServer((req, res) => handler(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    const postEvent = async (eventObj, badSig = false) => {
      const payload = JSON.stringify(eventObj);
      const sig = badSig ? 't=1,v1=deadbeef' : signStripePayload(payload, webhookSecret);
      const { stdout } = await execFileAsync('curl.exe', [
        '-s', '-w', '\nHTTP=%{http_code}',
        '-X', 'POST', `http://127.0.0.1:${port}/api/heavens-stripe-webhook`,
        '-H', 'Content-Type: application/json',
        '-H', `Stripe-Signature: ${sig}`,
        '-d', payload,
      ]);
      const [bodyLine, statusLine] = stdout.trim().split('\n');
      return { status: Number(statusLine.replace('HTTP=', '')), json: JSON.parse(bodyLine) };
    };

    // 1. Bad signature rejected with 400
    const bad = await postEvent({ id: 'evt_bad', type: 'checkout.session.completed', data: { object: {} } }, true);
    assert.equal(bad.status, 400);

    // 2. checkout.session.completed for lifetime Full Folio
    const folioEvt = await postEvent({
      id: 'evt_folio_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_live_folio_1',
          mode: 'payment',
          payment_status: 'paid',
          amount_total: 1299,
          currency: 'usd',
          customer: 'cus_lifetime_1',
          client_reference_id: uidLifetime,
          customer_details: { email: 'folio@pathfindr.test' },
          metadata: {
            product_type: 'heavens_digital',
            heavens_product_key: 'heavens_full_folio',
            heavens_user_id: uidLifetime,
          },
        },
      },
    });
    assert.equal(folioEvt.status, 200);
    assert.equal(users.get(uidLifetime).heavens_full_folio, true);
    assert.equal(users.get(uidLifetime).stripe_customer_id, 'cus_lifetime_1');
    assert.equal(transactions.get('cs_live_folio_1').status, 'completed');

    // 3. checkout.session.completed for Daily Oracle monthly subscription
    const subCheckout = await postEvent({
      id: 'evt_sub_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_live_oracle_1',
          mode: 'subscription',
          payment_status: 'paid',
          amount_total: 399,
          currency: 'usd',
          customer: 'cus_sub_1',
          subscription: 'sub_oracle_1',
          client_reference_id: uidSubOnly,
          customer_details: { email: 'sub@pathfindr.test' },
          metadata: {
            product_type: 'heavens_digital',
            heavens_product_key: 'heavens_daily_oracle_monthly',
            heavens_user_id: uidSubOnly,
          },
        },
      },
    });
    assert.equal(subCheckout.status, 200);
    assert.equal(users.get(uidSubOnly).heavens_full_folio, true);
    assert.ok(Date.parse(users.get(uidSubOnly).heavens_daily_oracle_expires_at) > Date.now());

    // 4. invoice.paid renews Daily Oracle with exact Stripe period.end + 24h grace
    const futurePeriodEnd = Math.floor(Date.now() / 1000) + 45 * 86400;
    const invPaid = await postEvent({
      id: 'evt_inv_1',
      type: 'invoice.paid',
      data: {
        object: {
          id: 'in_oracle_renewal_1',
          customer: 'cus_sub_1',
          subscription: 'sub_oracle_1',
          customer_email: 'sub@pathfindr.test',
          amount_paid: 399,
          currency: 'usd',
          billing_reason: 'subscription_cycle',
          lines: {
            data: [{
              period: { end: futurePeriodEnd },
              metadata: { product_type: 'heavens_digital', heavens_product_key: 'heavens_daily_oracle_monthly', heavens_user_id: uidSubOnly },
            }],
          },
        },
      },
    });
    assert.equal(invPaid.status, 200);
    const expectedExp = new Date((futurePeriodEnd + 86400) * 1000).toISOString();
    assert.equal(users.get(uidSubOnly).heavens_daily_oracle_expires_at, expectedExp);
    assert.equal(transactions.get('inv:in_oracle_renewal_1').stripe_invoice_id, 'in_oracle_renewal_1');

    // 5. customer.subscription.deleted revokes Daily Oracle & non-lifetime Full Folio
    const endedUnix = Math.floor(Date.now() / 1000) - 10;
    const subDel = await postEvent({
      id: 'evt_sub_del_1',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_oracle_1',
          customer: 'cus_sub_1',
          status: 'canceled',
          ended_at: endedUnix,
          metadata: { product_type: 'heavens_digital', heavens_product_key: 'heavens_daily_oracle_monthly', heavens_user_id: uidSubOnly },
        },
      },
    });
    assert.equal(subDel.status, 200);
    assert.ok(Date.parse(users.get(uidSubOnly).heavens_daily_oracle_expires_at) <= Date.now());
    assert.equal(users.get(uidSubOnly).heavens_full_folio, false);
    assert.equal(transactions.get('sub_del:sub_oracle_1').status, 'canceled');
  } finally {
    server.close();
  }
});

test('P0-2: payments.js routes Heavens web digital SKUs to /api/heavens-checkout with Bearer JWT', async () => {
  let calledUrl = null;
  let calledOpts = null;
  const env = {
    URL,
    document: { addEventListener() {} },
    window: { location: { origin: 'https://www.pathfindr.world', pathname: '/heavens/', href: '' } },
    PathfindrConfig: {
      platform: 'web',
      stripe: { priceId: 'price_legacy', heavensCheckoutEndpoint: '/api/heavens-checkout' },
      catalog: { digital: { heavens_daily_oracle_monthly: { billingType: 'subscription' } } },
    },
    PathfindrAuth: {
      initialized: true,
      client: { auth: { getSession: async () => ({ data: { session: { access_token: 'heavens-jwt-xyz' } } }) } },
    },
    console: { log() {}, error() {}, warn() {} },
    fetch: async (url, opts) => {
      calledUrl = url;
      calledOpts = opts;
      return { ok: true, status: 200, json: async () => ({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_heavens_sub_1', sessionId: 'cs_heavens_sub_1' }) };
    },
  };
  vm.runInNewContext(fs.readFileSync('payments.js', 'utf8') + ';globalThis.payments=PathfindrPayments;', env);
  const result = await env.payments.purchaseDigitalProduct('heavens_daily_oracle_monthly');
  assert.equal(result.success, true);
  assert.equal(result.redirected, true);
  assert.equal(calledUrl, '/api/heavens-checkout');
  assert.equal(calledOpts.headers.Authorization, 'Bearer heavens-jwt-xyz');
  assert.equal(JSON.parse(calledOpts.body).productKey, 'heavens_daily_oracle_monthly');
  assert.equal(env.window.location.href, 'https://checkout.stripe.com/c/pay/cs_heavens_sub_1');
});

test('POST /api/heavens-checkout action=verify verifies paid session, unlocks user idempotently, and blocks mismatched/unpaid sessions', async () => {
  const uid = '33333333-3333-4333-8333-333333333333';
  const otherUid = '44444444-4444-4444-8444-444444444444';
  const { db: fakeDb, users, transactions } = createMockHeavensDb([
    { id: uid, email: 'buyer@pathfindr.test', _token: `valid:${uid}`, has_purchased: false, heavens_full_folio: false },
  ]);
  const sessions = {
    cs_live_paid_verify_1: {
      id: 'cs_live_paid_verify_1',
      mode: 'payment',
      payment_status: 'paid',
      amount_total: 300,
      currency: 'usd',
      customer: 'cus_verify_1',
      client_reference_id: uid,
      customer_details: { email: 'buyer@pathfindr.test' },
      metadata: {
        product_type: 'heavens_digital',
        heavens_product_key: 'heavens_full_folio',
        heavens_user_id: uid,
      },
    },
    cs_live_unpaid_verify_2: {
      id: 'cs_live_unpaid_verify_2',
      mode: 'payment',
      payment_status: 'unpaid',
      amount_total: 300,
      currency: 'usd',
      client_reference_id: uid,
      metadata: {
        product_type: 'heavens_digital',
        heavens_product_key: 'heavens_full_folio',
        heavens_user_id: uid,
      },
    },
    cs_live_other_user_3: {
      id: 'cs_live_other_user_3',
      mode: 'payment',
      payment_status: 'paid',
      amount_total: 300,
      currency: 'usd',
      client_reference_id: otherUid,
      metadata: {
        product_type: 'heavens_digital',
        heavens_product_key: 'heavens_full_folio',
        heavens_user_id: otherUid,
      },
    },
  };
  const fakeStripe = {
    checkout: {
      sessions: {
        create: async () => ({ id: 'cs_unused', url: 'https://checkout.stripe.com/unused' }),
        retrieve: async (id) => sessions[id] || null,
      },
    },
  };

  const handler = createHeavensCheckoutHandler({
    env: { PRINTS_ORIGIN: 'https://www.pathfindr.world' },
    getHeavensDb: () => fakeDb,
    getStripe: () => fakeStripe,
  });

  // 1. Unpaid session does NOT unlock
  const unpaidRes = makeRes();
  await handler({
    method: 'POST',
    headers: { origin: 'https://www.pathfindr.world', authorization: `Bearer valid:${uid}` },
    body: { action: 'verify', sessionId: 'cs_live_unpaid_verify_2' },
  }, unpaidRes);
  assert.equal(unpaidRes.statusCode, 200);
  assert.equal(unpaidRes.json().unlocked, false);
  assert.equal(users.get(uid).heavens_full_folio, false);

  // 2. Session owned by another user is rejected (403)
  const otherRes = makeRes();
  await handler({
    method: 'POST',
    headers: { origin: 'https://www.pathfindr.world', authorization: `Bearer valid:${uid}` },
    body: { action: 'verify', sessionId: 'cs_live_other_user_3' },
  }, otherRes);
  assert.equal(otherRes.statusCode, 403);
  assert.equal(users.get(uid).heavens_full_folio, false);

  // 3. Paid session owned by user unlocks immediately and records transaction idempotently
  const paidRes = makeRes();
  await handler({
    method: 'POST',
    headers: { origin: 'https://www.pathfindr.world', authorization: `Bearer valid:${uid}` },
    body: { action: 'verify', sessionId: 'cs_live_paid_verify_1' },
  }, paidRes);
  assert.equal(paidRes.statusCode, 200);
  const paidBody = paidRes.json();
  assert.equal(paidBody.verified, true);
  assert.equal(paidBody.unlocked, true);
  assert.equal(paidBody.tier, 'full_folio');
  assert.equal(users.get(uid).heavens_full_folio, true);
  assert.equal(users.get(uid).has_purchased, true);
  assert.equal(users.get(uid).stripe_customer_id, 'cus_verify_1');
  assert.equal(transactions.get('cs_live_paid_verify_1').status, 'completed');
});
