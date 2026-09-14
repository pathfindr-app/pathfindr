'use strict';
const { record } = require('../prints/server/tracking.cjs');

function destination(req) {
  const origin = process.env.PRINTS_ORIGIN ? new URL(process.env.PRINTS_ORIGIN).origin : `https://${req.headers.host || 'www.pathfindr.world'}`;
  const url = new URL(req.url, origin);
  const raw = url.searchParams.get('to') || '/prints/';
  const target = new URL(raw, origin);
  if (target.origin !== origin) return `${origin}/prints/`;
  return target.pathname + target.search + target.hash;
}

module.exports = async function handler(req, res) {
  const origin = process.env.PRINTS_ORIGIN ? new URL(process.env.PRINTS_ORIGIN).origin : `https://${req.headers.host || 'www.pathfindr.world'}`;
  const url = new URL(req.url, origin);
  const to = destination(req);
  try {
    await record({
      event: 'click',
      campaign: url.searchParams.get('campaign'),
      link: url.searchParams.get('link'),
      cid: url.searchParams.get('cid'),
      path: to,
      params: Object.fromEntries(url.searchParams.entries())
    }, req);
  } catch (e) {
    console.error('Print campaign click tracking failed:', e.message);
  }
  res.statusCode = 302;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', to);
  res.end();
};
