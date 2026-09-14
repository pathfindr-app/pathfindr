'use strict';
const { record } = require('../prints/server/tracking.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const send = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
  if (req.method !== 'POST') return send(405, { error: 'Use POST.' });
  try {
    if (Number(req.headers['content-length']) > 20000) return send(413, { error: 'Campaign event is too large.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    await record(body, req);
    return send(200, { ok: true });
  } catch (e) {
    console.error('Print campaign event tracking failed:', e.message);
    return send(200, { ok: true });
  }
};
