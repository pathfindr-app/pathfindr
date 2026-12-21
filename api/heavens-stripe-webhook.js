'use strict';
/**
 * Vercel Serverless API — POST /api/heavens-stripe-webhook
 * ========================================================
 * Authoritative Stripe webhook handler for Map of the Heavens web digital
 * purchases and subscriptions (`muhoktuvudgtrtavrtmq`):
 *   - `checkout.session.completed` / `checkout.session.async_payment_succeeded`
 *   - `invoice.paid`
 *   - `customer.subscription.deleted` (and canceled/unpaid `customer.subscription.updated`)
 *
 * Security Posture:
 *   - Verifies Stripe HMAC-SHA256 `stripe-signature` against raw request body
 *     (timing-safe comparison + 5-minute replay tolerance).
 *   - Fails CLOSED (503) if webhook secret or Heavens Supabase service role is missing.
 *   - Writes atomically & idempotently to `public.transactions` and `public.users`.
 *   - On subscription deletion, revokes `heavens_daily_oracle_expires_at` while
 *     preserving `heavens_full_folio` ONLY if the user holds a separate lifetime
 *     Full Folio or `$49+` physical unlock transaction.
 */

const crypto = require('node:crypto');

const MAX_WEBHOOK_BYTES = 1024 * 1024;
const SIGNATURE_TOLERANCE_SEC = 300;
const LIFETIME_FOLIO_PRODUCTS = new Set([
  'heavens_full_folio',
  'heavens_poster',
  'heavens_tee',
  'heavens_tarot',
  'heavens_physical_unlock',
]);

function verifyStripeSignature(rawBody, signatureHeader, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!secret || typeof signatureHeader !== 'string' || !signatureHeader.trim()) {
    throw Object.assign(new Error('Missing Stripe signature or webhook secret.'), { status: 400 });
  }
  const parts = signatureHeader.split(',').map((s) => s.trim()).filter(Boolean);
  let timestamp = null;
  const signatures = [];
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 't') timestamp = Number(val);
    else if (key === 'v1') signatures.push(val);
  }
  if (!Number.isFinite(timestamp) || signatures.length === 0) {
    throw Object.assign(new Error('Malformed Stripe-Signature header.'), { status: 400 });
  }
  if (Math.abs(nowSec - timestamp) > SIGNATURE_TOLERANCE_SEC) {
    throw Object.assign(new Error('Stripe webhook timestamp outside tolerance.'), { status: 400 });
  }
  const payload = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`, 'utf8')
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const matched = signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
  if (!matched) {
    throw Object.assign(new Error('Invalid Stripe webhook signature.'), { status: 400 });
  }
  return JSON.parse(payload);
}

async function readRawBody(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (typeof req.rawBody === 'string') return Buffer.from(req.rawBody, 'utf8');
  if (req && typeof req[Symbol.asyncIterator] === 'function' && !req.readableEnded) {
    const chunks = [];
    let len = 0;
    for await (const chunk of req) {
      len += chunk.length;
      if (len > MAX_WEBHOOK_BYTES) {
        throw Object.assign(new Error('Webhook payload too large.'), { status: 413 });
      }
      chunks.push(Buffer.from(chunk));
    }
    if (chunks.length > 0) return Buffer.concat(chunks);
  }
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');
  return Buffer.alloc(0);
}

let cachedDefaultHeavensDb = null;
function getDefaultHeavensDb(env = process.env) {
  if (cachedDefaultHeavensDb) return cachedDefaultHeavensDb;
  const url = env.HEAVENS_SUPABASE_URL;
  const key = env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = require('@supabase/supabase-js');
  cachedDefaultHeavensDb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedDefaultHeavensDb;
}

function computeOracleExpiryIso({ periodEndUnix = null, productKey = '' } = {}) {
  if (Number.isFinite(Number(periodEndUnix)) && Number(periodEndUnix) > 0) {
    // Add 24h billing-retry grace buffer on top of Stripe period_end
    return new Date((Number(periodEndUnix) + 86400) * 1000).toISOString();
  }
  const days = String(productKey).includes('annual') ? 367 : 32;
  return new Date(Date.now() + days * 86400 * 1000).toISOString();
}

async function resolveHeavensUserId(hDb, { metadataUserId, clientReferenceId, stripeCustomerId, email }) {
  const candidateId = metadataUserId || clientReferenceId || null;
  if (candidateId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(candidateId))) {
    const { data } = await hDb.from('users').select('id').eq('id', candidateId).maybeSingle();
    if (data?.id) return data.id;
  }
  if (stripeCustomerId) {
    const { data } = await hDb.from('users').select('id').eq('stripe_customer_id', stripeCustomerId).maybeSingle();
    if (data?.id) return data.id;
  }
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (cleanEmail) {
    const { data } = await hDb.from('users').select('id').eq('email', cleanEmail).maybeSingle();
    if (data?.id) return data.id;
  }
  return null;
}

async function userHasSeparateLifetimeFolio(hDb, userId) {
  if (!userId) return false;
  const { data, error } = await hDb
    .from('transactions')
    .select('product_id, status, metadata')
    .eq('user_id', userId)
    .eq('status', 'completed');
  if (error || !Array.isArray(data)) return false;
  return data.some(
    (tx) => LIFETIME_FOLIO_PRODUCTS.has(tx.product_id) || tx.metadata?.unlocks_full_folio === 'true'
  );
}

function createHeavensStripeWebhookHandler(deps = {}) {
  const env = deps.env || process.env;
  const resolveHeavensDb = deps.getHeavensDb || (() => getDefaultHeavensDb(env));
  const resolveWebhookSecret = deps.getWebhookSecret || (() => String(env.HEAVENS_STRIPE_WEBHOOK_SECRET || env.STRIPE_HEAVENS_WEBHOOK_SECRET || '').trim());
  const nowSecFn = deps.nowSec || (() => Math.floor(Date.now() / 1000));

  return async function heavensStripeWebhookHandler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const reply = (status, body) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };

    if (req.method !== 'POST') {
      return reply(405, { ok: false, error: 'Method not allowed. Use POST.' });
    }

    const secret = resolveWebhookSecret();
    const hDb = resolveHeavensDb();
    if (!secret || !hDb) {
      return reply(503, { ok: false, error: 'Heavens Stripe webhook is not configured.' });
    }

    let event;
    try {
      const rawBody = await readRawBody(req);
      event = verifyStripeSignature(rawBody, req.headers?.['stripe-signature'], secret, nowSecFn());
    } catch (err) {
      return reply(err?.status || 400, { ok: false, error: err?.message || 'Invalid signature.' });
    }

    try {
      const nowIso = new Date().toISOString();

      if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
        const session = event.data?.object || {};
        if (session.metadata?.product_type !== 'heavens_digital') {
          return reply(200, { received: true, skipped: true, reason: 'not_heavens_digital' });
        }
        if (!['paid', 'no_payment_required'].includes(session.payment_status)) {
          return reply(200, { received: true, skipped: true, reason: 'unpaid_session' });
        }

        const productKey = String(session.metadata?.heavens_product_key || 'heavens_full_folio').trim();
        const isOracleSub = productKey === 'heavens_daily_oracle_monthly' || productKey === 'heavens_daily_oracle_annual' || session.mode === 'subscription';
        const customerId = typeof session.customer === 'string' ? session.customer : (session.customer?.id || null);
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : (session.subscription?.id || null);
        const email = (session.customer_details?.email || session.customer_email || '').trim().toLowerCase() || null;

        const userId = await resolveHeavensUserId(hDb, {
          metadataUserId: session.metadata?.heavens_user_id,
          clientReferenceId: session.client_reference_id,
          stripeCustomerId: customerId,
          email,
        });

        const expiresAt = isOracleSub
          ? computeOracleExpiryIso({ periodEndUnix: session.metadata?.current_period_end, productKey })
          : null;

        const txRow = {
          user_id: userId,
          email,
          stripe_customer_id: customerId,
          stripe_session_id: session.id,
          stripe_subscription_id: subscriptionId,
          amount: Number.isFinite(Number(session.amount_total)) ? Number(session.amount_total) : null,
          currency: String(session.currency || 'usd').toLowerCase(),
          status: 'completed',
          product_id: productKey,
          metadata: {
            event_id: event.id,
            event_type: event.type,
            mode: session.mode || (isOracleSub ? 'subscription' : 'payment'),
            ...(expiresAt ? { expires_at: expiresAt } : {}),
            ...(isOracleSub ? {} : { unlocks_full_folio: 'true' }),
          },
        };

        const txRes = await hDb.from('transactions').upsert(txRow, { onConflict: 'stripe_session_id' });
        if (txRes?.error) {
          throw new Error(`Failed to record transaction: ${txRes.error.message}`);
        }

        if (userId) {
          const userUpdate = {
            has_purchased: true,
            purchase_date: nowIso,
            heavens_full_folio: true,
            ...(customerId ? { stripe_customer_id: customerId } : {}),
            ...(expiresAt ? { heavens_daily_oracle_expires_at: expiresAt } : {}),
          };
          const userRes = await hDb.from('users').update(userUpdate).eq('id', userId);
          if (userRes?.error) {
            throw new Error(`Failed to update user entitlements: ${userRes.error.message}`);
          }
        }

        return reply(200, {
          received: true,
          handled: event.type,
          userId,
          productId: productKey,
          expiresAt,
        });
      }

      if (event.type === 'invoice.paid') {
        const invoice = event.data?.object || {};
        const customerId = typeof invoice.customer === 'string' ? invoice.customer : (invoice.customer?.id || null);
        const subscriptionId = typeof invoice.subscription === 'string'
          ? invoice.subscription
          : (invoice.parent?.subscription_details?.subscription || invoice.subscription?.id || null);
        const line0 = Array.isArray(invoice.lines?.data) ? invoice.lines.data[0] : null;
        const meta = {
          ...(line0?.metadata || {}),
          ...(invoice.subscription_details?.metadata || {}),
          ...(invoice.parent?.subscription_details?.metadata || {}),
          ...(invoice.metadata || {}),
        };
        const email = (invoice.customer_email || '').trim().toLowerCase() || null;

        let userId = await resolveHeavensUserId(hDb, {
          metadataUserId: meta.heavens_user_id,
          stripeCustomerId: customerId,
          email,
        });

        let productKey = meta.heavens_product_key || '';
        if (!productKey && subscriptionId) {
          const { data: priorTx } = await hDb
            .from('transactions')
            .select('user_id, product_id')
            .eq('stripe_subscription_id', subscriptionId)
            .maybeSingle();
          if (priorTx?.product_id) productKey = priorTx.product_id;
          if (!userId && priorTx?.user_id) userId = priorTx.user_id;
        }

        if (meta.product_type !== 'heavens_digital' && !productKey.startsWith('heavens_daily_oracle')) {
          return reply(200, { received: true, skipped: true, reason: 'not_heavens_subscription_invoice' });
        }

        if (!productKey) {
          const interval = line0?.price?.recurring?.interval || line0?.plan?.interval || 'month';
          productKey = interval === 'year' ? 'heavens_daily_oracle_annual' : 'heavens_daily_oracle_monthly';
        }

        const periodEndUnix = line0?.period?.end || invoice.period_end || null;
        const expiresAt = computeOracleExpiryIso({ periodEndUnix, productKey });

        const txRow = {
          user_id: userId,
          email,
          stripe_customer_id: customerId,
          stripe_session_id: `inv:${invoice.id}`,
          stripe_subscription_id: subscriptionId,
          stripe_invoice_id: invoice.id,
          amount: Number.isFinite(Number(invoice.amount_paid)) ? Number(invoice.amount_paid) : null,
          currency: String(invoice.currency || 'usd').toLowerCase(),
          status: 'completed',
          product_id: productKey,
          metadata: {
            event_id: event.id,
            event_type: event.type,
            billing_reason: invoice.billing_reason || null,
            expires_at: expiresAt,
          },
        };

        const txRes = await hDb.from('transactions').upsert(txRow, { onConflict: 'stripe_session_id' });
        if (txRes?.error) {
          throw new Error(`Failed to record invoice transaction: ${txRes.error.message}`);
        }

        if (userId) {
          const userUpdate = {
            has_purchased: true,
            heavens_full_folio: true,
            heavens_daily_oracle_expires_at: expiresAt,
            ...(customerId ? { stripe_customer_id: customerId } : {}),
          };
          const userRes = await hDb.from('users').update(userUpdate).eq('id', userId);
          if (userRes?.error) {
            throw new Error(`Failed to extend Daily Oracle entitlement: ${userRes.error.message}`);
          }
        }

        return reply(200, {
          received: true,
          handled: 'invoice.paid',
          userId,
          productId: productKey,
          expiresAt,
        });
      }

      if (
        event.type === 'customer.subscription.deleted' ||
        (event.type === 'customer.subscription.updated' && ['canceled', 'unpaid', 'incomplete_expired'].includes(event.data?.object?.status))
      ) {
        const sub = event.data?.object || {};
        const customerId = typeof sub.customer === 'string' ? sub.customer : (sub.customer?.id || null);
        const meta = sub.metadata || {};

        let userId = await resolveHeavensUserId(hDb, {
          metadataUserId: meta.heavens_user_id,
          stripeCustomerId: customerId,
        });
        let productKey = meta.heavens_product_key || '';
        if ((!userId || !productKey) && sub.id) {
          const { data: priorTx } = await hDb
            .from('transactions')
            .select('user_id, product_id')
            .eq('stripe_subscription_id', sub.id)
            .maybeSingle();
          if (!userId && priorTx?.user_id) userId = priorTx.user_id;
          if (!productKey && priorTx?.product_id) productKey = priorTx.product_id;
        }

        if (meta.product_type !== 'heavens_digital' && !productKey.startsWith('heavens_daily_oracle') && !userId) {
          return reply(200, { received: true, skipped: true, reason: 'not_heavens_subscription' });
        }

        const endedIso = Number.isFinite(Number(sub.ended_at))
          ? new Date(Number(sub.ended_at) * 1000).toISOString()
          : nowIso;

        const txRes = await hDb.from('transactions').upsert(
          {
            user_id: userId,
            stripe_customer_id: customerId,
            stripe_session_id: `sub_del:${sub.id}`,
            stripe_subscription_id: sub.id,
            amount: 0,
            currency: String(sub.currency || 'usd').toLowerCase(),
            status: 'canceled',
            product_id: productKey || 'heavens_daily_oracle',
            metadata: {
              event_id: event.id,
              event_type: event.type,
              ended_at: endedIso,
            },
          },
          { onConflict: 'stripe_session_id' }
        );
        if (txRes?.error) {
          throw new Error(`Failed to record subscription cancellation: ${txRes.error.message}`);
        }

        let keptFullFolio = false;
        if (userId) {
          keptFullFolio = await userHasSeparateLifetimeFolio(hDb, userId);
          const userUpdate = {
            heavens_daily_oracle_expires_at: endedIso,
            heavens_full_folio: keptFullFolio,
            has_purchased: keptFullFolio,
          };
          const userRes = await hDb.from('users').update(userUpdate).eq('id', userId);
          if (userRes?.error) {
            throw new Error(`Failed to revoke Daily Oracle entitlement: ${userRes.error.message}`);
          }
        }

        return reply(200, {
          received: true,
          handled: event.type,
          userId,
          revokedAt: endedIso,
          keptFullFolio,
        });
      }

      return reply(200, { received: true, ignored: event.type });
    } catch (err) {
      console.error('Heavens Stripe webhook processing failed:', err?.message || err);
      return reply(500, { ok: false, error: 'Retry webhook' });
    }
  };
}

const handler = createHeavensStripeWebhookHandler();
module.exports = handler;
module.exports.config = { api: { bodyParser: false } };
module.exports.createHeavensStripeWebhookHandler = createHeavensStripeWebhookHandler;
module.exports.verifyStripeSignature = verifyStripeSignature;
