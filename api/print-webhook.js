'use strict';
const { runtime } = require('../prints/server/runtime.cjs');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  try {
    const { stripe, service, settings } = runtime();
    const chunks = []; let length = 0;
    for await (const chunk of req) { length += chunk.length; if (length > 1000000) { res.statusCode = 413; return res.end(); } chunks.push(Buffer.from(chunk)); }
    let event;
    try { event = stripe.webhooks.constructEvent(Buffer.concat(chunks), req.headers['stripe-signature'], process.env.PRINTS_STRIPE_WEBHOOK_SECRET); }
    catch { res.statusCode = 400; return res.end('Invalid signature'); }
    if (event.livemode !== (settings.mode === 'live')) { res.statusCode = 400; return res.end('Environment mismatch'); }
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) await service.fulfill(event.data.object);
    res.statusCode = 200; res.end('ok');
  } catch (e) { console.error('Print fulfillment needs retry:', e.message); res.statusCode = 500; res.end('Retry fulfillment'); }
};
module.exports.config = { api: { bodyParser: false } };
