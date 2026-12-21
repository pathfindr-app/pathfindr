'use strict';
const crypto = require('node:crypto');
const { record, recordBatch } = require('../prints/server/tracking.cjs');
const { buildLiveSummary } = require('../prints/server/funnel-summary.cjs');

function hasValidReportKey(req) {
  const expected = String(process.env.PATHFINDR_REPORT_KEY || '').trim();
  const supplied = String(req.headers?.['x-report-key'] || '').trim();
  if (expected.length < 32 || supplied.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied, 'utf8'), Buffer.from(expected, 'utf8'));
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const send = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method === 'GET' && req.headers?.['x-report-key']) {
    if (!hasValidReportKey(req)) return send(403, { error: 'Forbidden.' });
    try {
      const url = new URL(req.url || '/', 'https://www.pathfindr.world');
      const hours = Number(url.searchParams.get('hours') || 24);
      const includeQa = url.searchParams.get('include_qa') === '1';
      const summary = await buildLiveSummary({ hours, includeQa });
      return send(200, summary);
    } catch (e) {
      console.error('Telemetry summary query failed:', e.message);
      return send(500, { error: 'Telemetry summary unavailable.' });
    }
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
