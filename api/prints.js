'use strict';
const { runtime } = require('../prints/server/runtime.cjs');
const { hash } = require('../prints/server/commerce.cjs');
const StudioEditions = require('../prints/studio-editions.js');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const send = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
  if (req.method === 'GET' && new URL(req.url, 'https://www.pathfindr.world').searchParams.get('action') === 'availability') {
    let configured=false;
    try { require('../prints/server/commerce.cjs').environment(); configured=true; } catch {}
    const live=process.env.PRINTS_MODE==='live';
    return send(200,{available:configured&&live,cities:configured&&live?(process.env.PRINTS_LIVE_CITIES||'maui').split(',').map(s=>s.trim()).filter(Boolean):[],digital:configured&&live&&process.env.PRINTS_ALLOW_DIGITAL_ORDERS==='true',physical:configured&&live&&process.env.PRINTS_ALLOW_LIVE_ORDERS==='true',canvas:configured&&live&&process.env.PRINTS_ALLOW_LIVE_ORDERS==='true'&&process.env.PRINTS_ALLOW_CANVAS_ORDERS==='true'});
  }
  if (req.method !== 'POST') return send(405, { error: 'Use POST.' });
  try {
    const { settings, db, service } = runtime();
    if (req.headers.origin && req.headers.origin !== settings.origin) return send(403, { error: 'Open checkout from Pathfindr Print Studio.' });
    const action = new URL(req.url, settings.origin).searchParams.get('action');
    if (!['quote', 'checkout', 'status','download'].includes(action)) return send(404, { error: 'Unknown print action.' });
    if (Number(req.headers['content-length']) > 750000) return send(413, { error: 'Design file is too large.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== 'object' || JSON.stringify(body).length > 750000) return send(400, { error: 'Invalid print request.' });
    const address = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    const rate = await db.rpc('reserve_print_request', { p_key: hash(`${process.env.PRINTS_STRIPE_WEBHOOK_SECRET}:${address}`), p_action: action==='download'?'status':action });
    if (rate.error) throw Error('Print service is temporarily unavailable.');
    if (!rate.data) return send(429, { error: 'Too many requests. Please wait a minute and try again.' });
    if(action==='quote')service.assertAvailable(body.studioEdition?(StudioEditions.get(body.studioEdition)?.city||body.city):body.city);
    const result = action === 'quote' ? await service.quote(body.size, body.country,body.deliveryFormat,body.frameColor,body.coupon,body.paperType,body.edition,body.studioEdition) : await service[action](body);
    return send(200, result);
  } catch (e) { console.error('Print request failed:', e.message); return send(e.status || 502, { error: e.status ? e.message : 'The print service could not complete this request. Please try again. If you already paid, use your receipt to contact help@pathfindr.world.' }); }
};
