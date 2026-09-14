'use strict';
const { record } = require('../prints/server/tracking.cjs');

const gif = Buffer.from('R0lGODlhAQABAPAAAP///wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');

module.exports = async function handler(req, res) {
  const origin = process.env.PRINTS_ORIGIN ? new URL(process.env.PRINTS_ORIGIN).origin : `https://${req.headers.host || 'www.pathfindr.world'}`;
  const url = new URL(req.url, origin);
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
};
