'use strict';
/**
 * Vercel Serverless API — POST /api/printify-webhook
 * ==================================================
 * Receives Printify shipment webhooks (`order:shipment:created`, `order:shipment:delivered`),
 * verifies HMAC-SHA256 (`X-Pfy-Signature`) when `PRINTIFY_WEBHOOK_SECRET` is configured,
 * looks up the matching `print_orders` row by `external_id`, persists live carrier tracking
 * on `order.design.fulfillment.tracking`, and dispatches customer shipping email via
 * `mail.cjs:sendShipping` with Stripe metadata `notifyOnce` idempotency.
 */

const crypto = require('node:crypto');
const { hash } = require('../prints/server/commerce.cjs');
const { extractPrintifyTracking } = require('../prints/server/printify-fulfillment.cjs');
const Mail = require('../prints/server/mail.cjs');

const HANDLED_EVENTS = new Set(['order:shipment:created', 'order:shipment:delivered']);

function verifyPrintifySignature(rawBody, signatureHeader, secret) {
  if (!secret || typeof secret !== 'string' || !secret.trim()) return false;
  if (!signatureHeader || typeof signatureHeader !== 'string') return false;
  const cleaned = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(cleaned)) return false;
  const expected = crypto.createHmac('sha256', String(secret)).update(rawBody).digest('hex');
  const gotBuf = Buffer.from(cleaned.toLowerCase(), 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (gotBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(gotBuf, expBuf);
}

async function readRawBody(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (typeof req.rawBody === 'string') return Buffer.from(req.rawBody, 'utf8');
  if (req && typeof req[Symbol.asyncIterator] === 'function' && !req.readableEnded) {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 1000000) {
        const err = new Error('Webhook payload too large.');
        err.status = 413;
        throw err;
      }
      chunks.push(Buffer.from(chunk));
    }
    if (chunks.length > 0) return Buffer.concat(chunks);
  }
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');
  return Buffer.alloc(0);
}

function createPrintifyWebhookHandler(deps = {}) {
  const resolveRuntime = deps.getRuntime || (() => require('../prints/server/runtime.cjs').runtime());
  const sendShippingFn = deps.sendShipping || Mail.sendShipping;
  const getSecret = deps.getSecret || (() => process.env.PRINTIFY_WEBHOOK_SECRET || '');

  return async function printifyWebhookHandler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const send = (status, body) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };

    if (req.method !== 'POST') {
      return send(405, { ok: false, error: 'Use POST.' });
    }

    try {
      const rawBuf = await readRawBody(req);
      const secret = String(getSecret() || '').trim();
      if (!secret) {
        return send(503, { ok: false, error: 'Printify webhook secret is not configured.' });
      }
      const sigHeader = req.headers?.['x-pfy-signature'] || req.headers?.['X-Pfy-Signature'] || '';
      if (!verifyPrintifySignature(rawBuf, sigHeader, secret)) {
        return send(401, { ok: false, error: 'Invalid Printify webhook signature.' });
      }

      let event;
      try {
        event = JSON.parse(rawBuf.toString('utf8'));
      } catch {
        return send(400, { ok: false, error: 'Invalid JSON payload.' });
      }

      const eventType = String(event?.type || '').trim();
      if (!HANDLED_EVENTS.has(eventType)) {
        return send(200, { ok: true, ignored: true, type: eventType });
      }

      const resource = event.resource || {};
      const data = resource.data || {};
      const externalId = String(
        data.external_id ||
        resource.external_id ||
        event.external_id ||
        ''
      ).trim();

      if (!externalId) {
        return send(200, { ok: true, ignored: true, reason: 'missing_external_id' });
      }

      const { db, stripe, settings } = resolveRuntime();
      const lookup = await db.from('print_orders').select('*').eq('id', externalId).single();
      if (lookup.error || !lookup.data) {
        return send(200, { ok: true, ignored: true, reason: 'order_not_found', externalId });
      }

      const order = lookup.data;
      const trackingList = extractPrintifyTracking(event);
      const delivered = eventType === 'order:shipment:delivered';
      const nowIso = new Date().toISOString();

      const prevFulfillment = order.design?.fulfillment || {};
      const prevTracking = Array.isArray(prevFulfillment.tracking) ? prevFulfillment.tracking : [];
      const mergedTracking = [...prevTracking];
      for (const item of trackingList) {
        const idx = mergedTracking.findIndex((t) => (item.number && t.number === item.number) || (item.url && t.url === item.url));
        const normalized = { ...item, status: delivered ? 'Delivered' : (item.status || 'Shipped'), updatedAt: nowIso };
        if (idx >= 0) mergedTracking[idx] = normalized;
        else mergedTracking.push(normalized);
      }

      const nextDesign = {
        ...order.design,
        fulfillment: {
          ...prevFulfillment,
          supplier: 'printify',
          supplierOrderId: String(resource.id || prevFulfillment.supplierOrderId || ''),
          status: delivered ? 'Delivered' : 'Shipped',
          tracking: mergedTracking,
          updatedAt: nowIso,
        },
      };

      const nextOrderStatus = order.status === 'needs_attention' ? 'submitted' : order.status;
      const saved = await db.from('print_orders').update({ status: nextOrderStatus, design: nextDesign }).eq('id', order.id);
      if (saved.error) {
        throw new Error('Could not save Printify tracking update.');
      }

      const primary = trackingList[0] || mergedTracking[0] || null;
      let emailed = false;

      if (order.stripe_session_id && primary) {
        const shipmentId = String(primary.number || resource.id || event.id || externalId);
        const idempotencyMetaKey = `pf_pfy_${delivered ? 'deliv' : 'ship'}_${hash(shipmentId).slice(0, 16)}`;
        const session = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
        if (!session.metadata?.[idempotencyMetaKey] && session.customer_details?.email) {
          await sendShippingFn({
            id: order.id,
            shipmentId: `${delivered ? 'deliv' : 'ship'}-${shipmentId}`,
            to: session.customer_details.email,
            title: order.design?.title || 'Map of the Heavens',
            tracking: primary.url || undefined,
            number: primary.number || undefined,
            carrier: primary.carrier || undefined,
            sandbox: (settings?.mode || order.mode) === 'sandbox',
            productKind: order.design?.heavensProduct || 'heavens_tee',
            delivered,
          });
          await stripe.checkout.sessions.update(session.id, {
            metadata: { [idempotencyMetaKey]: nowIso },
          });
          emailed = true;
        }
      }

      return send(200, {
        ok: true,
        orderId: order.id,
        type: eventType,
        emailed,
        trackingCount: mergedTracking.length,
      });
    } catch (err) {
      console.error('Printify webhook failed:', err.message);
      return send(err.status || 500, { ok: false, error: err.status ? err.message : 'Retry Printify webhook.' });
    }
  };
}

const handler = createPrintifyWebhookHandler();
module.exports = handler;
module.exports.createPrintifyWebhookHandler = createPrintifyWebhookHandler;
module.exports.verifyPrintifySignature = verifyPrintifySignature;
module.exports.config = { api: { bodyParser: false } };
