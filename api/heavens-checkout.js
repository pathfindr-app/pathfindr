'use strict';
/**
 * Vercel Serverless API — POST /api/heavens-checkout
 * ==================================================
 * Web-only Stripe Checkout session creator for Map of the Heavens digital tiers:
 *   - `heavens_full_folio`           ($3.00 one-time Early Access Pass, mode: 'payment')
 *   - `heavens_daily_oracle_monthly` ($3.99/mo,                          mode: 'subscription')
 *   - `heavens_daily_oracle_annual`  ($29.99/yr,                         mode: 'subscription')
 *
 * Security Posture:
 *   - Requires a valid Heavens Supabase Auth Bearer JWT (`muhoktuvudgtrtavrtmq`).
 *   - Strict server-side product allowlist — ignores any client-supplied priceId or mode.
 *   - Validates successUrl / cancelUrl against allowlisted origins (blocks open redirects).
 *   - Fails CLOSED with 503 if Stripe or Heavens Supabase credentials are missing.
 */

const { getAllowedOrigins, isOriginAllowed, isTrustedReturnOrigin, applyApiCors } = require('./_cors.cjs');

const HEAVENS_DIGITAL_PRODUCTS = Object.freeze({
  heavens_full_folio: Object.freeze({
    id: 'heavens_full_folio',
    sku: 'HVN-DIG-FOLIO',
    mode: 'payment',
    amountCents: 300,
    currency: 'usd',
    envPriceKey: 'STRIPE_PRICE_HEAVENS_FULL_FOLIO',
    entitlement: 'heavens_full_folio',
    name: 'Map of the Heavens — Early Access Pass',
    description: 'Introductory early access unlock: all 10 themes, all sky veils, multiple saved birth charts, full time travel, Leda App Guide & Intro to Astrology 101 + 10% lifetime print & merch savings.',
  }),
  heavens_daily_oracle_monthly: Object.freeze({
    id: 'heavens_daily_oracle_monthly',
    sku: 'HVN-DIG-ORACLE-MO',
    mode: 'subscription',
    interval: 'month',
    amountCents: 399,
    currency: 'usd',
    envPriceKey: 'STRIPE_PRICE_HEAVENS_DAILY_ORACLE_MONTHLY',
    entitlement: 'heavens_daily_oracle',
    name: 'Map of the Heavens — Daily Oracle (Monthly)',
    description: 'Monthly membership: Full Folio + daily personalized AI & Leda voiced sky walkthrough, synastry, and 15% off physical prints & apparel.',
  }),
  heavens_daily_oracle_annual: Object.freeze({
    id: 'heavens_daily_oracle_annual',
    sku: 'HVN-DIG-ORACLE-YR',
    mode: 'subscription',
    interval: 'year',
    amountCents: 2999,
    currency: 'usd',
    envPriceKey: 'STRIPE_PRICE_HEAVENS_DAILY_ORACLE_ANNUAL',
    entitlement: 'heavens_daily_oracle',
    name: 'Map of the Heavens — Daily Oracle (Annual)',
    description: 'Annual membership: Full Folio + daily personalized AI & Leda voiced sky walkthrough, synastry, and 15% off physical prints & apparel.',
  }),
});

const MAX_BODY_BYTES = 16384;

function applyCors(req, res, env = process.env) {
  applyApiCors(req, res, {
    env,
    methods: 'POST, OPTIONS',
    headers: 'Content-Type, Authorization',
    cacheControl: 'no-store',
    contentType: 'application/json',
  });
}

function sanitizeReturnUrl(rawUrl, fallbackUrl, env = process.env) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallbackUrl;
  try {
    const parsed = new URL(rawUrl.trim());
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(parsed.origin);
    if (isLocal && env.VERCEL_ENV === 'production') return fallbackUrl;
    if (parsed.protocol !== 'https:' && !isLocal) return fallbackUrl;
    if (!isTrustedReturnOrigin(parsed.origin, env)) return fallbackUrl;
    return parsed.href;
  } catch {
    return fallbackUrl;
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

let cachedDefaultStripe = null;
function getDefaultStripe(env = process.env) {
  if (cachedDefaultStripe) return cachedDefaultStripe;
  const secretKey = env.HEAVENS_STRIPE_SECRET_KEY || env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;
  const Stripe = require('stripe');
  cachedDefaultStripe = new Stripe(secretKey);
  return cachedDefaultStripe;
}

function buildLineItem(spec, env = process.env) {
  const configuredPriceId = String(env[spec.envPriceKey] || '').trim();
  if (configuredPriceId && /^price_[A-Za-z0-9_]+$/.test(configuredPriceId)) {
    return { price: configuredPriceId, quantity: 1 };
  }
  const priceData = {
    currency: spec.currency,
    unit_amount: spec.amountCents,
    product_data: {
      name: spec.name,
      description: spec.description,
      tax_code: 'txcd_10103001',
      metadata: {
        heavens_product_key: spec.id,
        heavens_sku: spec.sku,
      },
    },
  };
  if (spec.mode === 'subscription') {
    priceData.recurring = { interval: spec.interval };
  }
  return { price_data: priceData, quantity: 1 };
}

function createHeavensCheckoutHandler(deps = {}) {
  const env = deps.env || process.env;
  const resolveHeavensDb = deps.getHeavensDb || (() => getDefaultHeavensDb(env));
  const resolveStripe = deps.getStripe || (() => getDefaultStripe(env));

  return async function heavensCheckoutHandler(req, res) {
    applyCors(req, res, env);
    const reply = (status, body) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== 'POST') {
      return reply(405, { ok: false, error: 'Method not allowed. Use POST.' });
    }
    if (req.headers?.origin && !isOriginAllowed(req.headers.origin, env)) {
      return reply(403, { ok: false, error: 'Origin not allowed.' });
    }
    if (Number(req.headers?.['content-length'] || 0) > MAX_BODY_BYTES) {
      return reply(413, { ok: false, error: 'Request payload too large.' });
    }

    let body = req.body;
    if (typeof body === 'string') {
      if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
        return reply(413, { ok: false, error: 'Request payload too large.' });
      }
      try {
        body = JSON.parse(body);
      } catch {
        return reply(400, { ok: false, error: 'Invalid JSON request body.' });
      }
    }
    if (!body || typeof body !== 'object') {
      return reply(400, { ok: false, error: 'Request body must be a JSON object.' });
    }

    const action = String(body.action || 'create').trim().toLowerCase();
    const isVerifyAction = action === 'verify';

    let spec = null;
    if (!isVerifyAction) {
      const productKey = String(body.productKey || '').trim();
      spec = HEAVENS_DIGITAL_PRODUCTS[productKey];
      if (!spec) {
        return reply(400, {
          ok: false,
          code: 'INVALID_PRODUCT',
          error: 'Choose a valid Map of the Heavens digital tier (heavens_full_folio, heavens_daily_oracle_monthly, or heavens_daily_oracle_annual).',
        });
      }
    }

    const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return reply(401, {
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Sign in to your Map of the Heavens account before upgrading.',
      });
    }

    const hDb = resolveHeavensDb();
    const stripe = resolveStripe();
    if (!hDb || !stripe) {
      return reply(503, {
        ok: false,
        code: 'CHECKOUT_NOT_CONFIGURED',
        error: 'Map of the Heavens digital checkout is temporarily unavailable.',
      });
    }

    try {
      const { data: userData, error: userErr } = await hDb.auth.getUser(token);
      if (userErr || !userData?.user?.id) {
        return reply(401, {
          ok: false,
          code: 'INVALID_TOKEN',
          error: 'Invalid or expired session. Please sign in again.',
        });
      }
      const user = userData.user;

      if (isVerifyAction) {
        const sessionId = String(body.sessionId || '').trim();
        if (!/^cs_[A-Za-z0-9_]{6,200}$/.test(sessionId)) {
          return reply(400, {
            ok: false,
            code: 'INVALID_SESSION_ID',
            error: 'Provide a valid Stripe Checkout session ID.',
          });
        }
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (!session || session.metadata?.product_type !== 'heavens_digital') {
          return reply(404, {
            ok: false,
            code: 'SESSION_NOT_FOUND',
            error: 'Checkout session not found for Map of the Heavens.',
          });
        }
        const sessionUserId = session.metadata?.heavens_user_id || session.client_reference_id || null;
        const sessionEmail = String(session.customer_details?.email || session.customer_email || '').trim().toLowerCase();
        const userEmail = String(user.email || '').trim().toLowerCase();
        const ownsSession = Boolean(
          (sessionUserId && sessionUserId === user.id) ||
          (!sessionUserId && sessionEmail && userEmail && sessionEmail === userEmail)
        );
        if (!ownsSession) {
          return reply(403, {
            ok: false,
            code: 'SESSION_MISMATCH',
            error: 'This checkout session belongs to a different account.',
          });
        }
        if (session.status && session.status !== 'complete') {
          return reply(200, {
            ok: true,
            verified: false,
            unlocked: false,
            sessionId: session.id,
            sessionStatus: session.status,
          });
        }
        if (!['paid', 'no_payment_required'].includes(session.payment_status)) {
          return reply(200, {
            ok: true,
            verified: false,
            unlocked: false,
            sessionId: session.id,
            paymentStatus: session.payment_status || 'unpaid',
          });
        }

        const existingTxRes = await hDb
          .from('transactions')
          .select('id, status, created_at')
          .eq('stripe_session_id', session.id)
          .maybeSingle();
        if (existingTxRes?.error) {
          throw new Error(`Failed to check existing transaction: ${existingTxRes.error.message}`);
        }
        const existingTxStatus = String(existingTxRes?.data?.status || '').toLowerCase();
        if (['refunded', 'disputed', 'revoked', 'chargeback'].includes(existingTxStatus)) {
          return reply(200, {
            ok: true,
            verified: false,
            unlocked: false,
            sessionId: session.id,
            reason: 'PAYMENT_REVOKED',
          });
        }

        const productKey = String(session.metadata?.heavens_product_key || 'heavens_full_folio').trim();
        const isOracleSub =
          productKey === 'heavens_daily_oracle_monthly' ||
          productKey === 'heavens_daily_oracle_annual' ||
          session.mode === 'subscription';
        const customerId = typeof session.customer === 'string' ? session.customer : (session.customer?.id || null);
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : (session.subscription?.id || null);
        const nowIso = new Date().toISOString();
        let expiresAt = null;
        if (isOracleSub) {
          if (!subscriptionId || typeof stripe.subscriptions?.retrieve !== 'function') {
            return reply(200, {
              ok: true,
              verified: false,
              unlocked: false,
              sessionId: session.id,
              reason: 'SUBSCRIPTION_UNVERIFIABLE',
            });
          }
          const sub = await stripe.subscriptions.retrieve(subscriptionId);
          const subStatus = String(sub?.status || '').toLowerCase();
          const periodEndSec = Number(sub?.current_period_end);
          if (!['active', 'trialing'].includes(subStatus) || !Number.isFinite(periodEndSec) || periodEndSec * 1000 <= Date.now()) {
            return reply(200, {
              ok: true,
              verified: false,
              unlocked: false,
              sessionId: session.id,
              subscriptionStatus: subStatus || 'inactive',
            });
          }
          expiresAt = new Date(periodEndSec * 1000).toISOString();
        } else if (session.payment_intent && typeof stripe.paymentIntents?.retrieve === 'function') {
          const piId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
          if (piId) {
            let pi;
            try {
              pi = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge'] });
            } catch (piErr) {
              return reply(503, {
                ok: false,
                code: 'PAYMENT_VERIFICATION_UNAVAILABLE',
                error: 'Could not verify payment status with Stripe. Please retry.',
              });
            }
            if (pi?.status && pi.status !== 'succeeded') {
              return reply(200, {
                ok: true,
                verified: false,
                unlocked: false,
                sessionId: session.id,
                paymentIntentStatus: pi.status,
              });
            }
            const charge = pi?.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
            if (
              (charge?.status && charge.status !== 'succeeded') ||
              charge?.refunded ||
              charge?.disputed ||
              (Number(charge?.amount_refunded) > 0 && Number(charge?.amount_refunded) >= Number(charge?.amount || 0))
            ) {
              return reply(200, {
                ok: true,
                verified: false,
                unlocked: false,
                sessionId: session.id,
                reason: 'PAYMENT_REFUNDED',
              });
            }
          }
        }

        const txRow = {
          user_id: user.id,
          email: sessionEmail || userEmail || null,
          stripe_customer_id: customerId,
          stripe_session_id: session.id,
          stripe_subscription_id: subscriptionId,
          amount: Number.isFinite(Number(session.amount_total)) ? Number(session.amount_total) : null,
          currency: String(session.currency || 'usd').toLowerCase(),
          status: 'completed',
          product_id: productKey,
          metadata: {
            source: 'checkout_return_verify',
            mode: session.mode || (isOracleSub ? 'subscription' : 'payment'),
            ...(expiresAt ? { expires_at: expiresAt } : {}),
            ...(isOracleSub ? {} : { unlocks_full_folio: 'true' }),
          },
        };
        const txRes = await hDb.from('transactions').upsert(txRow, { onConflict: 'stripe_session_id' });
        if (txRes?.error) {
          throw new Error(`Failed to record verified transaction: ${txRes.error.message}`);
        }
        const existingUserRes = await hDb
          .from('users')
          .select('purchase_date')
          .eq('id', user.id)
          .maybeSingle();
        const preservedPurchaseDate = existingUserRes?.data?.purchase_date || nowIso;
        const userUpdate = {
          has_purchased: true,
          purchase_date: preservedPurchaseDate,
          heavens_full_folio: true,
          ...(customerId ? { stripe_customer_id: customerId } : {}),
          ...(expiresAt ? { heavens_daily_oracle_expires_at: expiresAt } : {}),
        };
        const userRes = await hDb.from('users').update(userUpdate).eq('id', user.id);
        if (userRes?.error) {
          throw new Error(`Failed to activate verified entitlement: ${userRes.error.message}`);
        }

        return reply(200, {
          ok: true,
          verified: true,
          unlocked: true,
          tier: isOracleSub ? 'daily_oracle' : 'full_folio',
          productId: productKey,
          sessionId: session.id,
          expiresAt,
        });
      }

      const { data: profile } = await hDb
        .from('users')
        .select('id, email, stripe_customer_id, heavens_full_folio, heavens_daily_oracle_expires_at')
        .eq('id', user.id)
        .maybeSingle();

      const originBase = (env.PRINTS_ORIGIN || 'https://www.pathfindr.world').replace(/\/$/, '');
      const defaultSuccess = `${originBase}/heavens/?checkout=success&sku=${encodeURIComponent(spec.id)}&session_id={CHECKOUT_SESSION_ID}`;
      const defaultCancel = `${originBase}/heavens/?checkout=cancelled`;
      const successUrl = sanitizeReturnUrl(body.successUrl, defaultSuccess, env);
      const cancelUrl = sanitizeReturnUrl(body.cancelUrl, defaultCancel, env);

      const metadata = {
        product_type: 'heavens_digital',
        heavens_product_key: spec.id,
        heavens_sku: spec.sku,
        heavens_user_id: user.id,
        heavens_entitlement: spec.entitlement,
      };

      const sessionParams = {
        mode: spec.mode,
        client_reference_id: user.id,
        line_items: [buildLineItem(spec, env)],
        metadata,
        success_url: successUrl,
        cancel_url: cancelUrl,
        allow_promotion_codes: false,
        automatic_tax: { enabled: true },
        branding_settings: {
          display_name: 'Map of the Heavens · Pathfindr',
          background_color: '#070a14',
          button_color: '#c9a24b',
          font_family: 'lora',
          border_style: 'rectangular',
        },
      };

      if (profile?.stripe_customer_id) {
        sessionParams.customer = profile.stripe_customer_id;
        sessionParams.customer_update = { address: 'auto' };
      } else {
        const email = user.email || profile?.email || undefined;
        if (email) sessionParams.customer_email = email;
        if (spec.mode === 'payment') {
          sessionParams.customer_creation = 'always';
        }
      }

      if (spec.mode === 'subscription') {
        sessionParams.subscription_data = { metadata };
      }

      const session = await stripe.checkout.sessions.create(sessionParams);
      if (!session?.url) {
        return reply(502, { ok: false, error: 'Stripe did not return a checkout URL.' });
      }

      return reply(200, {
        ok: true,
        url: session.url,
        sessionId: session.id,
        productKey: spec.id,
        mode: spec.mode,
      });
    } catch (err) {
      console.error('Heavens digital checkout failed:', err?.message || err);
      return reply(err?.status && err.status >= 400 && err.status < 600 ? err.status : 502, {
        ok: false,
        code: err?.code || 'CHECKOUT_FAILED',
        error: err?.status ? err.message : 'Unable to start checkout right now. Please try again.',
      });
    }
  };
}

const handler = createHeavensCheckoutHandler();
module.exports = handler;
module.exports.createHeavensCheckoutHandler = createHeavensCheckoutHandler;
module.exports.HEAVENS_DIGITAL_PRODUCTS = HEAVENS_DIGITAL_PRODUCTS;
