'use strict';

function parseBody(req) {
  if (!req || req.body == null) return null;
  if (typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return null; }
  }
  return null;
}

function createPrintShippingHandler(deps = {}) {
  const resolveRuntime = deps.getRuntime || (() => require('../prints/server/runtime.cjs').runtime());
  return async function printShippingHandler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.statusCode = 405;
      return res.end();
    }
    try {
      const { settings, service } = resolveRuntime();
      const url = new URL(req.url, settings.origin);
      const provider = url.searchParams.get('provider') || undefined;
      const payload = parseBody(req);
      await service.shipment({
        id: url.searchParams.get('id'),
        key: url.searchParams.get('key'),
        provider,
        payload,
      });
      res.statusCode = 200;
      res.end('ok');
    } catch (e) {
      res.statusCode = e.status || 503;
      res.end(e.status ? 'Invalid callback' : 'Retry shipment update');
    }
  };
}

const handler = createPrintShippingHandler();
module.exports = handler;
module.exports.createPrintShippingHandler = createPrintShippingHandler;
