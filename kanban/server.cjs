'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PATHFINDR_KANBAN_PORT || 4177);
const DIR = __dirname;
const BOARD_FILE = path.join(DIR, 'board.json');
const HTML_FILE = path.join(DIR, 'index.html');

function readBoard() {
  return JSON.parse(fs.readFileSync(BOARD_FILE, 'utf8'));
}

function writeBoard(data) {
  data.updatedAt = new Date().toISOString();
  const tmp = BOARD_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, BOARD_FILE);
  return data;
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');

  const host = req.headers.host || '';
  if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) {
    return sendJson(res, 403, { error: 'Localhost access only.' });
  }

  const url = new URL(req.url, `http://${host}`);

  try {
    if (url.pathname === '/api/board' && req.method === 'GET') {
      return sendJson(res, 200, readBoard());
    }

    if (url.pathname === '/api/board' && req.method === 'PUT') {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${host}`) {
        return sendJson(res, 403, { error: 'Same-origin writes only.' });
      }
      const chunks = [];
      let total = 0;
      for await (const c of req) {
        total += c.length;
        if (total > 2_000_000) return sendJson(res, 413, { error: 'Payload too large.' });
        chunks.push(c);
      }
      const next = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!Array.isArray(next.cards) || !Array.isArray(next.columns)) {
        return sendJson(res, 400, { error: 'Invalid board payload.' });
      }
      const saved = writeBoard(next);
      return sendJson(res, 200, saved);
    }

    if ((url.pathname === '/' || url.pathname === '/index.html') && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      fs.createReadStream(HTML_FILE).pipe(res);
      return;
    }

    sendJson(res, 404, { error: 'Not found.' });
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Pathfindr Unified Kanban running at http://localhost:${PORT}/`);
});
