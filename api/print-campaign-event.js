'use strict';
const { record, recordBatch } = require('../prints/server/tracking.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const send = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') return send(405, { error: 'Use POST.' });
  try {
    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > 65536) return send(413, { error: 'Event payload is too large.' });
    let rawBody = req.body;
    if (Buffer.isBuffer(rawBody)) rawBody = rawBody.toString('utf8');
    if (typeof rawBody === 'string' && rawBody.length > 65536) return send(413, { error: 'Event payload is too large.' });
    const body = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
    if (!body || typeof body !== 'object') return send(200, { ok: true });
    if (Array.isArray(body.events) || body.session || Array.isArray(body.funnels)) {
      await recordBatch(body, req);
    } else {
      await record(body, req);
    }
    return send(200, { ok: true });
  } catch (e) {
    console.error('Telemetry event tracking failed:', e.message);
    return send(200, { ok: true });
  }
};
