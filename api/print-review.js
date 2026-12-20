'use strict';

function defaultGetRuntime() {
  return require('../prints/server/runtime.cjs').runtime();
}

function getAllowedReviewOrigins(configuredOrigin) {
  const allowed = new Set();
  if (!configuredOrigin) return allowed;
  try {
    const u = new URL(configuredOrigin);
    allowed.add(u.origin);
    const host = u.hostname.toLowerCase();
    const portSuffix = u.port ? `:${u.port}` : '';
    if (host.startsWith('www.')) {
      allowed.add(`${u.protocol}//${host.slice(4)}${portSuffix}`);
    } else if (host.includes('.') && !host.startsWith('localhost')) {
      allowed.add(`${u.protocol}//www.${host}${portSuffix}`);
    }
  } catch {}
  return allowed;
}

function isAllowedReviewOrigin(reqOrigin, configuredOrigin) {
  if (typeof reqOrigin !== 'string' || !reqOrigin) return false;
  return getAllowedReviewOrigins(configuredOrigin).has(reqOrigin);
}

function createPrintReviewHandler({ getRuntime = defaultGetRuntime } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const reply = (code, data) => {
      res.statusCode = code;
      res.end(JSON.stringify(data));
    };
    if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
    try {
      const { settings, service } = getRuntime();
      if (!isAllowedReviewOrigin(req.headers?.origin, settings.origin)) {
        return reply(403, { error: 'Open the private review page.' });
      }
      if (Number(req.headers?.['content-length']) > 4096) {
        return reply(413, { error: 'Request too large.' });
      }
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || JSON.stringify(body).length > 4096 || !['load', 'approve'].includes(body.action)) {
        return reply(400, { error: 'Invalid review request.' });
      }
      return reply(200, await service.reviewOrder(body));
    } catch (e) {
      console.error('Print review failed:', e.message);
      return reply(e.status || 502, {
        error: e.status
          ? e.message
          : 'The order could not be updated. Refresh to check its status before retrying.',
      });
    }
  };
}

const handler = createPrintReviewHandler();
handler.createPrintReviewHandler = createPrintReviewHandler;
handler.isAllowedReviewOrigin = isAllowedReviewOrigin;
handler.getAllowedReviewOrigins = getAllowedReviewOrigins;
module.exports = handler;
