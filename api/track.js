'use strict';
const { record } = require('../prints/server/tracking.cjs');

const gif = Buffer.from('R0lGODlhAQABAPAAAP///wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');

function destination(req) {
  const origin = process.env.PRINTS_ORIGIN ? new URL(process.env.PRINTS_ORIGIN).origin : `https://${req.headers.host || 'www.pathfindr.world'}`;
  const url = new URL(req.url, origin);
  const raw = url.searchParams.get('to') || '/prints/';
  const target = new URL(raw, origin);
  if (target.origin !== origin) return `${origin}/prints/`;
  return target.pathname + target.search + target.hash;
}

function resolveKind(url) {
  const explicit = (url.searchParams.get('kind') || '').toLowerCase();
  if (explicit === 'click' || explicit === 'open') return explicit;
  if (url.pathname.endsWith('/track-open') || url.pathname === '/api/track-open') return 'open';
  return 'click';
}

module.exports = async function handler(req, res) {
  const origin = process.env.PRINTS_ORIGIN ? new URL(process.env.PRINTS_ORIGIN).origin : `https://${req.headers.host || 'www.pathfindr.world'}`;
  const url = new URL(req.url, origin);
  const kind = resolveKind(url);

  if (kind === 'open') {
    try {
      await record({
        event: 'open',
        campaign: url.searchParams.get('campaign'),
        cid: url.searchParams.get('cid'),
        params: Object.fromEntries(url.searchParams.entries())
      }, req);
    } catch (e) {
      console.error('Print campaign open tracking failed:', e.message);
    }
    res.statusCode = 200;
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Content-Type', 'image/gif');
    res.end(gif);
    return;
  }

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
