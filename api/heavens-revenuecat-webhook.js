'use strict';
/**
 * Vercel Serverless API — POST /api/heavens-revenuecat-webhook
 * ============================================================
 * Authoritative RevenueCat Server-to-Server webhook handler for Map of the
 * Heavens native iOS (App Store) and Android (Google Play) IAPs.
 *
 * Syncs `public.users` (`heavens_full_folio`, `heavens_daily_oracle_expires_at`,
 * `has_purchased`, `revenuecat_app_user_id`) and `public.transactions`
 * (`revenuecat_event_id` idempotent ledger) in Heavens Supabase
 * (`muhoktuvudgtrtavrtmq`) so native buyers immediately unlock server-gated
 * `/api/heavens-leda-narration` and `/api/heavens-personal-guide`.
 *
 * Security Posture:
 *   - Verifies Authorization header secret (`REVENUECAT_WEBHOOK_AUTH_SECRET`)
 *     using constant-time comparison (`crypto.timingSafeEqual`).
 *   - Fails CLOSED (503) when secret or Heavens Supabase service role is missing.
 */

const crypto = require('node:crypto');

const MAX_WEBHOOK_BYTES = 512 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GRANT_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'NON_RENEWING_PURCHASE',
  'UNCANCELLATION',
  'PRODUCT_CHANGE',
  'SUBSCRIPTION_EXTENDED',
  'TEMPORARY_ENTITLEMENT_GRANT',
]);

const REVOKE_EVENTS = new Set([
  'EXPIRATION',
  'REFUND',
  'REVOKE',
]);

const LIFETIME_FOLIO_PRODUCTS = new Set([
  'heavens_full_folio',
  'heavens_poster',
  'heavens_tee',
  'heavens_tarot',
  'heavens_physical_unlock',
]);

function timingSafeSecretMatch(authHeader, expectedSecret) {
  if (!expectedSecret || typeof authHeader !== 'string') return false;
  const expected = String(expectedSecret).trim();
  if (expected.length < 16) return false;
  const supplied = authHeader.trim().replace(/^Bearer\s+/i, '').trim();
  const a = Buffer.from(supplied, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  let raw;
  if (Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
  else if (typeof req.body === 'string') raw = req.body;
  else {
    const chunks = [];
    let len = 0;
    for await (const chunk of req) {
      len += chunk.length;
      if (len > MAX_WEBHOOK_BYTES) {
        throw Object.assign(new Error('Webhook payload too large.'), { status: 413 });
      }
      chunks.push(Buffer.from(chunk));
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Invalid JSON webhook payload.'), { status: 400 });
  }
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

async function resolveHeavensUserId(hDb, event) {
  const candidates = [
    event.app_user_id,
    event.original_app_user_id,
    ...(Array.isArray(event.aliases) ? event.aliases : []),
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  for (const id of candidates) {
    if (UUID_RE.test(id)) {
      const { data } = await hDb.from('users').select('id').eq('id', id).maybeSingle();
      if (data?.id) return data.id;
    }
  }
  for (const rcId of candidates) {
    const { data } = await hDb.from('users').select('id').eq('revenuecat_app_user_id', rcId).maybeSingle();
    if (data?.id) return data.id;
  }
  const attrEmail = String(event.subscriber_attributes?.$email?.value || '').trim().toLowerCase();
  if (attrEmail) {
    const { data } = await hDb.from('users').select('id').eq('email', attrEmail).maybeSingle();
    if (data?.id) return data.id;
  }
  return null;
}

async function userHasSeparateLifetimeFolio(hDb, userId, excludeProductId = null) {
  if (!userId) return false;
  const { data, error } = await hDb
    .from('transactions')
    .select('product_id, status, metadata')
    .eq('user_id', userId)
    .eq('status', 'completed');
  if (!error && Array.isArray(data)) {
    const fromTx = data.some((tx) => {
      if (excludeProductId && tx.product_id === excludeProductId) return false;
      return LIFETIME_FOLIO_PRODUCTS.has(tx.product_id) || tx.metadata?.unlocks_full_folio === 'true';
    });
    if (fromTx) return true;
  }
  // Preserve non-transaction lifetime unlocks (e.g. invite code redemptions) when revoking a separate Daily Oracle subscription
  if (!excludeProductId) {
    try {
      const { data: redemptions } = await hDb
        .from('coupon_redemptions')
        .select('id')
        .eq('user_id', userId)
        .limit(1);
      if (Array.isArray(redemptions) && redemptions.length > 0) return true;
    } catch {}
  }
  return false;
}

function classifyRevenueCatEvent(event) {
  const productId = String(event.product_id || '').trim();
  const entIds = Array.isArray(event.entitlement_ids)
    ? event.entitlement_ids.map((e) => String(e || '').trim())
    : (event.entitlement_id ? [String(event.entitlement_id).trim()] : []);

  const isDailyOracle =
    entIds.includes('heavens_daily_oracle') ||
    productId.startsWith('heavens_daily_oracle');
  const isFullFolioLifetime =
    !isDailyOracle &&
    (entIds.includes('heavens_full_folio') || productId === 'heavens_full_folio');

  return { productId, entIds, isDailyOracle, isFullFolioLifetime };
}

function createHeavensRevenueCatWebhookHandler(deps = {}) {
  const env = deps.env || process.env;
  const resolveHeavensDb = deps.getHeavensDb || (() => getDefaultHeavensDb(env));
  const resolveAuthSecret = deps.getAuthSecret || (() => env.REVENUECAT_WEBHOOK_AUTH_SECRET || env.HEAVENS_REVENUECAT_WEBHOOK_SECRET || '');

  return async function heavensRevenueCatWebhookHandler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const reply = (status, body) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };

    if (req.method !== 'POST') {
      return reply(405, { ok: false, error: 'Method not allowed. Use POST.' });
    }

    const secret = resolveAuthSecret();
    const hDb = resolveHeavensDb();
    if (!secret || !hDb) {
      return reply(503, { ok: false, error: 'RevenueCat webhook is not configured.' });
    }

    if (!timingSafeSecretMatch(req.headers?.authorization, secret)) {
      return reply(401, { ok: false, error: 'Unauthorized RevenueCat webhook signature.' });
    }

    let payload;
    try {
      payload = await readJsonBody(req);
    } catch (err) {
      return reply(err?.status || 400, { ok: false, error: err?.message || 'Invalid JSON body.' });
    }

    const event = payload?.event;
    if (!event || typeof event !== 'object' || !event.type || !event.id) {
      return reply(400, { ok: false, error: 'Missing RevenueCat event object, id, or type.' });
    }

    const eventType = String(event.type).trim().toUpperCase();
    if (eventType === 'TEST') {
      return reply(200, { received: true, handled: 'TEST' });
    }

    try {
      const nowIso = new Date().toISOString();
      const userId = await resolveHeavensUserId(hDb, event);
      const { productId, entIds, isDailyOracle, isFullFolioLifetime } = classifyRevenueCatEvent(event);
      const email = String(event.subscriber_attributes?.$email?.value || '').trim().toLowerCase() || null;
      const amountCents = Number.isFinite(Number(event.price_in_purchased_currency))
        ? Math.round(Number(event.price_in_purchased_currency) * 100)
        : null;
      const currency = String(event.currency || 'USD').toLowerCase();

      if (GRANT_EVENTS.has(eventType)) {
        let expiresAt = null;
        if (isDailyOracle) {
          const expMs = Number(event.expiration_at_ms);
          if (Number.isFinite(expMs) && expMs > 0) {
            expiresAt = new Date(expMs).toISOString();
          } else {
            const days = productId.includes('annual') ? 367 : 32;
            expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
          }
        }
        const purchaseIso = Number.isFinite(Number(event.purchased_at_ms))
          ? new Date(Number(event.purchased_at_ms)).toISOString()
          : nowIso;

        const txRes = await hDb.from('transactions').upsert(
          {
            user_id: userId,
            email,
            revenuecat_event_id: String(event.id),
            amount: amountCents,
            currency,
            status: 'completed',
            product_id: productId || (isDailyOracle ? 'heavens_daily_oracle' : 'heavens_full_folio'),
            metadata: {
              source: 'revenuecat',
              event_type: eventType,
              environment: event.environment || 'PRODUCTION',
              store: event.store || null,
              entitlement_ids: entIds,
              ...(expiresAt ? { expires_at: expiresAt } : {}),
              ...(isFullFolioLifetime ? { unlocks_full_folio: 'true' } : {}),
            },
          },
          { onConflict: 'revenuecat_event_id' }
        );
        if (txRes?.error) {
          throw new Error(`Failed to persist RevenueCat transaction: ${txRes.error.message}`);
        }

        if (userId) {
          const userUpdate = {
            has_purchased: true,
            purchase_date: purchaseIso,
            heavens_full_folio: true,
            revenuecat_app_user_id: String(event.app_user_id || userId),
            ...(expiresAt ? { heavens_daily_oracle_expires_at: expiresAt } : {}),
          };
          const userRes = await hDb.from('users').update(userUpdate).eq('id', userId);
          if (userRes?.error) {
            throw new Error(`Failed to update user RevenueCat entitlements: ${userRes.error.message}`);
          }
        }

        return reply(200, {
          received: true,
          handled: eventType,
          userId,
          productId,
          expiresAt,
        });
      }

      if (REVOKE_EVENTS.has(eventType)) {
        const expMs = Number(event.expiration_at_ms);
        const revokedIso = Number.isFinite(expMs) && expMs <= Date.now()
          ? new Date(expMs).toISOString()
          : nowIso;

        const txRes = await hDb.from('transactions').upsert(
          {
            user_id: userId,
            email,
            revenuecat_event_id: String(event.id),
            amount: amountCents,
            currency,
            status: eventType === 'REFUND' ? 'refunded' : 'expired',
            product_id: productId || (isDailyOracle ? 'heavens_daily_oracle' : 'heavens_full_folio'),
            metadata: {
              source: 'revenuecat',
              event_type: eventType,
              environment: event.environment || 'PRODUCTION',
              entitlement_ids: entIds,
              revoked_at: revokedIso,
            },
          },
          { onConflict: 'revenuecat_event_id' }
        );
        if (txRes?.error) {
          throw new Error(`Failed to record RevenueCat revocation: ${txRes.error.message}`);
        }

        let keptFullFolio = false;
        if (userId) {
          keptFullFolio = await userHasSeparateLifetimeFolio(
            hDb,
            userId,
            isFullFolioLifetime ? 'heavens_full_folio' : null
          );
          const userUpdate = {
            ...(isDailyOracle ? { heavens_daily_oracle_expires_at: revokedIso } : {}),
            heavens_full_folio: keptFullFolio,
            has_purchased: keptFullFolio,
          };
          const userRes = await hDb.from('users').update(userUpdate).eq('id', userId);
          if (userRes?.error) {
            throw new Error(`Failed to revoke user RevenueCat entitlements: ${userRes.error.message}`);
          }
        }

        return reply(200, {
          received: true,
          handled: eventType,
          userId,
          revokedAt: revokedIso,
          keptFullFolio,
        });
      }

      if (eventType === 'TRANSFER') {
        const transferredTo = Array.isArray(event.transferred_to) ? event.transferred_to : [];
        const transferredFrom = Array.isArray(event.transferred_from) ? event.transferred_from : [];
        const targetUuid = transferredTo.map((v) => String(v || '').trim()).find((v) => UUID_RE.test(v)) || userId;
        if (!targetUuid) {
          return reply(200, { received: true, handled: 'TRANSFER', skipped: 'no_target_user_uuid' });
        }
        let grantFolio = isFullFolioLifetime || entIds.includes('heavens_full_folio');
        let grantOracleExpiresAt = null;
        // Check prior anonymous RevenueCat transactions or live RevenueCat subscriber API so Guest -> Signed-In transfers always unlock server-side!
        const rcSecret = String(env.REVENUECAT_SECRET_API_KEY || '').trim();
        if (!grantFolio && rcSecret && typeof fetch === 'function') {
          try {
            const subResp = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(targetUuid)}`, {
              method: 'GET',
              headers: { Authorization: `Bearer ${rcSecret}`, Accept: 'application/json' },
            });
            if (subResp.ok) {
              const subJson = await subResp.json().catch(() => null);
              const ents = subJson?.subscriber?.entitlements || {};
              const isEntLive = (ent) => Boolean(ent && (!ent.expires_date || Date.parse(ent.expires_date) > Date.now()));
              if (isEntLive(ents.heavens_full_folio) || isEntLive(ents.premium)) grantFolio = true;
              if (isEntLive(ents.heavens_daily_oracle)) {
                grantFolio = true;
                grantOracleExpiresAt = ents.heavens_daily_oracle.expires_date || null;
              }
            }
          } catch {}
        }
        if (!grantFolio && transferredFrom.length > 0) {
          try {
            const { data: anonTxs } = await hDb
              .from('transactions')
              .select('id, product_id, status')
              .eq('status', 'completed')
              .in('product_id', Array.from(LIFETIME_FOLIO_PRODUCTS))
              .is('user_id', null)
              .limit(20);
            if (Array.isArray(anonTxs) && anonTxs.length > 0) grantFolio = true;
          } catch {}
        }
        const transferUpdate = {
          revenuecat_app_user_id: targetUuid,
          ...(grantFolio ? { heavens_full_folio: true, has_purchased: true } : {}),
          ...(grantOracleExpiresAt ? { heavens_daily_oracle_expires_at: grantOracleExpiresAt } : {}),
        };
        const userRes = await hDb.from('users').update(transferUpdate).eq('id', targetUuid);
        if (userRes?.error) {
          throw new Error(`Failed to apply RevenueCat TRANSFER to user: ${userRes.error.message}`);
        }
        return reply(200, {
          received: true,
          handled: 'TRANSFER',
          userId: targetUuid,
          grantedFullFolio: grantFolio,
        });
      }

      if (eventType === 'CANCELLATION' && userId && isDailyOracle && Number.isFinite(Number(event.expiration_at_ms))) {
        // User turned off auto-renew; keep access active strictly through paid expiration_at_ms
        const paidThroughIso = new Date(Number(event.expiration_at_ms)).toISOString();
        await hDb.from('users').update({ heavens_daily_oracle_expires_at: paidThroughIso }).eq('id', userId);
        return reply(200, { received: true, handled: 'CANCELLATION', userId, paidThrough: paidThroughIso });
      }

      return reply(200, { received: true, ignored: eventType });
    } catch (err) {
      console.error('RevenueCat webhook processing failed:', err?.message || err);
      return reply(500, { ok: false, error: 'Retry webhook' });
    }
  };
}

const handler = createHeavensRevenueCatWebhookHandler();
module.exports = handler;
module.exports.createHeavensRevenueCatWebhookHandler = createHeavensRevenueCatWebhookHandler;
module.exports.timingSafeSecretMatch = timingSafeSecretMatch;
