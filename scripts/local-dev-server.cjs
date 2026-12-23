#!/usr/bin/env node
'use strict';

/**
 * Pathfindr Full-Stack Local & Tailscale Dev Server (`npm run dev`)
 * =================================================================
 * Mirrors production `vercel.json` static routes, rewrites, security blocks,
 * cache headers, and all `/api/*.js` serverless functions locally with `.env.local`
 * loaded directly into `process.env`.
 *
 * Works identically on:
 *   - http://127.0.0.1:3000 (local PC)
 *   - http://<tailscale-ip>:3000 (LAN / Tailscale HTTP)
 *   - https://<machine>.<tailnet>.ts.net:3000 (via `tailscale serve --bg --https=3000 http://127.0.0.1:3000`)
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { URL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_DEV_BODY_BYTES = 2 * 1024 * 1024;

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return 0;
  let loaded = 0;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
      val = val.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t');
    }
    if (val === '[SENSITIVE]' || val.includes('[SENSITIVE]')) continue;
    if (process.env[key] === undefined) {
      process.env[key] = val;
      loaded += 1;
    }
  }
  return loaded;
}

const envLoaded = loadDotEnv(path.join(ROOT, '.env.local')) + loadDotEnv(path.join(ROOT, '.env'));

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
});

const BLOCKED_PREFIXES = [
  /^\/api(?:\/.*)?$/i,
  /^\/server(?:\/.*)?$/i,
  /^\/prints\/server(?:\/.*)?$/i,
  /^\/heavens\/server(?:\/.*)?$/i,
  /^\/heavens\/qa(?:\/.*)?$/i,
  /^\/heavens\/tests(?:\/.*)?$/i,
  /^\/heavens1\/server(?:\/.*)?$/i,
  /^\/tests(?:\/.*)?$/i,
  /^\/supabase(?:\/.*)?$/i,
  /^\/scripts(?:\/.*)?$/i,
  /^\/prints\/launch(?:\/.*)?$/i,
  /^\/dist(?:\/.*)?$/i,
  /^\/android(?:\/.*)?$/i,
  /^\/ios(?:\/.*)?$/i,
  /^\/output(?:\/.*)?$/i,
  /^\/owner-workspace(?:\/.*)?$/i,
  /^\/tmp(?:\/.*)?$/i,
  /^\/video-studio(?:\/.*)?$/i,
  /^\/social-studio(?:\/.*)?$/i,
  /^\/studio(?:\/.*)?$/i,
  /^\/map-workshop(?:\/.*)?$/i,
  /^\/marketing(?:\/.*)?$/i,
  /^\/vintage-map-scout(?:\/.*)?$/i,
  /^\/blender-addon(?:\/.*)?$/i,
  /^\/kanban(?:\/.*)?$/i,
  /^\/dashboard(?:\/.*)?$/i,
  /^\/node_modules(?:\/.*)?$/i,
  /^\/ANDROID_SIGNING_INFO\.md$/i,
  /^\/AGENTS\.md$/i,
  /^\/CLAUDE\.md$/i,
  /^\/vercel\.json$/i,
  /^\/capacitor\.config\.json$/i,
  /^\/supabase_setup\.sql$/i,
  /^\/ecosystem\.config\.cjs$/i,
  /^\/package(?:-lock)?\.json$/i,
  /\.(keystore|jks|p8|p12|mobileprovision|cer|pem|env)$/i,
  /^\/\.env/i,
  /^\/\.git(?:\/|$)/i,
  /^\/\.vercel(?:\/|$)/i,
];

const REDIRECT_RULES = [
  { re: /^\/heaven\/?$/, loc: '/heavens/' },
  { re: /^\/heaven1\/?$/, loc: '/heavens/' },
  { re: /^\/heavens1\/?$/, loc: '/heavens/' },
  { re: /^\/heavens1\/(.+)$/, loc: (m) => `/heavens/${m[1]}` },
];

const STATIC_REWRITES = [
  { re: /^\/$/, dest: '/heavens/index.html', noCache: true },
  { re: /^\/heavens\/?$/, dest: '/heavens/index.html', noCache: true },
  { re: /^\/privacy\/?$/, dest: '/website/privacy.html' },
  { re: /^\/terms\/?$/, dest: '/website/terms.html' },
  { re: /^\/data-retention\/?$/, dest: '/website/data-retention.html' },
  { re: /^\/auth-callback\/?$/, dest: '/auth-callback.html' },
  { re: /^\/game\/?$/, dest: '/game/index.html' },
  { re: /^\/shop\/?$/, dest: '/prints/index.html' },
  { re: /^\/(?:links|stars|ig|tt|yt|fb|x)\/?$/, dest: '/links/index.html' },
  { re: /^\/(?:follow|social|socials)\/?$/, dest: '/follow/index.html' },
  { re: /^\/(?:invite|creators)\/?$/, dest: '/invite/index.html', noCache: true },
];

function applyBaseSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
}

function decorateRes(res) {
  if (typeof res.status !== 'function') {
    res.status = function status(code) {
      res.statusCode = code;
      return res;
    };
  }
  if (typeof res.json !== 'function') {
    res.json = function json(payload) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(payload));
      return res;
    };
  }
  if (typeof res.send !== 'function') {
    res.send = function send(payload) {
      if (Buffer.isBuffer(payload) || payload instanceof Uint8Array) {
        res.end(payload);
      } else if (typeof payload === 'object' && payload !== null) {
        return res.json(payload);
      } else {
        res.end(payload == null ? '' : String(payload));
      }
      return res;
    };
  }
  return res;
}

function readRawBody(req, maxBytes = MAX_DEV_BODY_BYTES, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(val);
    };
    const timer = setTimeout(() => {
      const err = new Error('Request body read timed out.');
      err.statusCode = 408;
      req.pause();
      finish(reject, err);
    }, timeoutMs);
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('Request body exceeds local dev limit.');
        err.statusCode = 413;
        req.pause();
        finish(reject, err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => finish(resolve, Buffer.concat(chunks)));
    req.on('aborted', () => {
      const err = new Error('Request aborted by client.');
      err.statusCode = 499;
      finish(reject, err);
    });
    req.on('error', (err) => finish(reject, err));
  });
}

function resolveApiHandlerPath(pathname) {
  const lower = String(pathname || '').toLowerCase();
  if (lower === '/api/track-click') {
    return { file: path.join(ROOT, 'api', 'track.js'), extraQuery: { kind: 'click' } };
  }
  if (lower === '/api/track-open') {
    return { file: path.join(ROOT, 'api', 'track.js'), extraQuery: { kind: 'open' } };
  }
  const rel = lower.replace(/^\/api\//, '').replace(/\/+$/, '');
  if (!rel || rel.includes('..') || rel.includes('\\') || !/^[a-z0-9_/-]+$/.test(rel)) {
    return null;
  }
  const candidate = path.join(ROOT, 'api', `${rel}.js`);
  const resolved = path.resolve(candidate);
  const apiRoot = path.resolve(ROOT, 'api');
  if (!resolved.startsWith(apiRoot + path.sep)) return null;
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    return { file: resolved, extraQuery: {} };
  }
  return null;
}

const UPSTREAM_API_ORIGIN = (process.env.DEV_API_PROXY_ORIGIN || 'https://www.pathfindr.world').replace(/\/+$/, '');
const ALLOW_PROD_MUTATION_PROXY = process.env.DEV_API_PROXY_ALLOW_MUTATIONS === '1';

// Interactive endpoints that require server-only Vercel [SENSITIVE] secrets not returned by `vercel env pull`
// (Webhook routes are intentionally excluded so local dev never proxies webhooks to prod.)
const SECRET_BACKED_API_REQUIREMENTS = Object.freeze({
  '/api/prints': ['PRINTS_MODE', 'SUPABASE_SERVICE_ROLE_KEY', 'PRINTS_ORIGIN'],
  '/api/print-campaign-event': ['SUPABASE_SERVICE_ROLE_KEY'],
  '/api/print-places': ['SUPABASE_SERVICE_ROLE_KEY'],
  '/api/print-shipping': ['PRODIGI_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
  '/api/print-editor': ['SUPABASE_SERVICE_ROLE_KEY'],
  '/api/print-review': ['SUPABASE_SERVICE_ROLE_KEY'],
  '/api/heavens-personal-guide': ['HEAVENS_SUPABASE_SERVICE_ROLE_KEY', 'GEMINI_API_KEY'],
  '/api/heavens-leda-narration': ['HEAVENS_SUPABASE_SERVICE_ROLE_KEY'],
  '/api/heavens-checkout': ['HEAVENS_SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY'],
  '/api/heavens-redeem-invite': ['HEAVENS_SUPABASE_SERVICE_ROLE_KEY', 'HEAVENS_INVITE_CODES'],
});

function needsUpstreamProxy(pathname) {
  const cleanPath = String(pathname || '').toLowerCase().replace(/\/+$/, '');
  const reqKeys = SECRET_BACKED_API_REQUIREMENTS[cleanPath];
  if (!reqKeys) return false;
  return reqKeys.some((k) => !process.env[k] || String(process.env[k]).includes('[SENSITIVE]'));
}

function isSafeReadOnlyProxyRequest(req, normalizedPath, parsedUrl) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  // Pure read-only pricing quote endpoint (no state mutation)
  if (method === 'POST' && normalizedPath.toLowerCase().replace(/\/+$/, '') === '/api/prints') {
    const action = String(parsedUrl.searchParams.get('action') || '').toLowerCase();
    if (action === 'quote') return true;
  }
  return false;
}

function isAllowedDevOrigin(reqOrigin, reqHost = '') {
  if (!reqOrigin) return false;
  const customTailscale = String(process.env.DEV_TAILSCALE_ORIGIN || '').trim();
  if (customTailscale && reqOrigin === customTailscale) return true;
  if (reqHost) {
    try {
      const parsed = new URL(reqOrigin);
      if (parsed.host.toLowerCase() === String(reqHost).trim().toLowerCase()) return true;
    } catch {}
  }
  return (
    reqOrigin === 'capacitor://localhost' ||
    reqOrigin === 'https://localhost' ||
    reqOrigin === 'http://localhost' ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin)
  );
}

function applyProxyCorsHeaders(res, reqOrigin, reqHost = '') {
  if (reqOrigin && isAllowedDevOrigin(reqOrigin, reqHost)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Heavens-Preview-Key');
    res.setHeader('Vary', 'Origin');
  }
}

function isProdUpstreamOrigin(origin) {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === 'pathfindr.world' || host === 'www.pathfindr.world';
  } catch {
    return true;
  }
}

async function proxyApiToUpstream(req, res, normalizedPath, parsedUrl) {
  const cleanPathname = String(normalizedPath || '').toLowerCase().replace(/\/+$/, '');
  const targetUrl = `${UPSTREAM_API_ORIGIN}${cleanPathname}${parsedUrl.search || ''}`;
  const reqOrigin = String(req.headers.origin || '').trim();
  const reqHost = String(req.headers.host || '').trim();

  if (req.method === 'OPTIONS') {
    applyProxyCorsHeaders(res, reqOrigin, reqHost);
    res.statusCode = 204;
    res.end();
    return;
  }

  const isProdTarget = isProdUpstreamOrigin(UPSTREAM_API_ORIGIN);
  if (isProdTarget && !ALLOW_PROD_MUTATION_PROXY && cleanPathname === '/api/print-campaign-event') {
    // Discard dev telemetry locally (never pollute prod analytics, never spam 503 console errors)
    applyProxyCorsHeaders(res, reqOrigin, reqHost);
    res.statusCode = 204;
    res.end();
    return;
  }
  if (isProdTarget && !ALLOW_PROD_MUTATION_PROXY && !isSafeReadOnlyProxyRequest(req, cleanPathname, parsedUrl)) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    applyProxyCorsHeaders(res, reqOrigin, reqHost);
    res.end(JSON.stringify({
      ok: false,
      code: 'DEV_PROD_MUTATION_BLOCKED',
      error: 'Local dev server blocks mutating API calls against live production. Configure local secrets or DEV_API_PROXY_ORIGIN (staging) to test mutations.',
    }));
    return;
  }

  let rawBody = null;
  try {
    rawBody = (req.method !== 'GET' && req.method !== 'HEAD') ? await readRawBody(req) : null;
  } catch (err) {
    res.statusCode = err.statusCode || 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Connection', 'close');
    applyProxyCorsHeaders(res, reqOrigin, reqHost);
    res.end(JSON.stringify({ ok: false, error: err.message || 'Invalid body' }), () => {
      if (err.statusCode === 413 || err.statusCode === 408) req.destroy();
    });
    return;
  }

  const fwdHeaders = {
    Accept: req.headers.accept || 'application/json',
    Origin: UPSTREAM_API_ORIGIN,
  };
  if (req.headers['content-type']) fwdHeaders['Content-Type'] = req.headers['content-type'];
  if (req.headers.authorization) fwdHeaders.Authorization = req.headers.authorization;
  if (req.headers['x-heavens-preview-key']) fwdHeaders['X-Heavens-Preview-Key'] = req.headers['x-heavens-preview-key'];

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: fwdHeaders,
      signal: AbortSignal.timeout(15000),
      ...(rawBody && rawBody.length > 0 ? { body: rawBody } : {}),
    });
    res.statusCode = upstreamRes.status;
    const contentType = upstreamRes.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Pathfindr-Dev-Proxy', 'upstream-readonly');
    applyProxyCorsHeaders(res, reqOrigin, reqHost);
    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    res.end(buf);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    applyProxyCorsHeaders(res, reqOrigin, reqHost);
    res.end(JSON.stringify({ ok: false, error: `Upstream API proxy failed: ${err.message}` }));
  }
}

async function handleApiRequest(req, res, normalizedPath, parsedUrl) {
  if (needsUpstreamProxy(normalizedPath)) {
    await proxyApiToUpstream(req, res, normalizedPath, parsedUrl);
    return;
  }
  const match = resolveApiHandlerPath(normalizedPath);
  if (!match) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'API route not found' }));
    return;
  }

  let handler;
  try {
    handler = require(match.file);
  } catch (err) {
    console.error(`[dev-server] Failed to load ${match.file}:`, err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Failed to load API handler' }));
    return;
  }

  const fn = typeof handler === 'function' ? handler : handler?.default;
  if (typeof fn !== 'function') {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Invalid API handler export' }));
    return;
  }

  // Build req.query matching Vercel serverless runtime
  const query = { ...match.extraQuery };
  for (const [k, v] of parsedUrl.searchParams.entries()) {
    if (Object.prototype.hasOwnProperty.call(query, k)) {
      query[k] = Array.isArray(query[k]) ? [...query[k], v] : [query[k], v];
    } else {
      query[k] = v;
    }
  }
  req.query = query;

  // Preserve raw stream for webhook handlers with bodyParser: false
  const disableBodyParser = handler?.config?.api?.bodyParser === false;
  if (!disableBodyParser && req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    let raw;
    try {
      raw = await readRawBody(req);
    } catch (err) {
      if (!res.headersSent) {
        res.statusCode = err?.statusCode || 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Connection', 'close');
      }
      if (!res.writableEnded) {
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Invalid request body' }), () => {
          if (err?.statusCode === 413 || err?.statusCode === 408) req.destroy();
        });
      }
      return;
    }
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (ct.includes('application/json')) {
      const text = raw.toString('utf8').trim();
      if (!text) {
        req.body = {};
      } else {
        try {
          req.body = JSON.parse(text);
        } catch {
          req.body = text;
        }
      }
    } else if (ct.includes('application/x-www-form-urlencoded')) {
      req.body = Object.fromEntries(new URLSearchParams(raw.toString('utf8')).entries());
    } else {
      req.body = raw.toString('utf8');
    }
  }

  decorateRes(res);
  try {
    await fn(req, res);
    if (!res.writableEnded) {
      res.end();
    }
  } catch (err) {
    console.error(`[dev-server] API error in ${parsedUrl.pathname}:`, err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    if (!res.writableEnded) {
      res.end(JSON.stringify({ ok: false, error: err?.message || 'Internal server error' }));
    }
  }
}

const CANONICAL_ROOT = (() => {
  try {
    return typeof fs.realpathSync.native === 'function' ? fs.realpathSync.native(ROOT) : fs.realpathSync(ROOT);
  } catch {
    return path.resolve(ROOT);
  }
})();

function decodeAndNormalizePath(rawPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  // Reject NUL, backslashes, Windows NTFS ADS (`:` / `::$DATA`), and Windows 8.3 short names (`~`)
  if (decoded.includes('\0') || decoded.includes('\\') || decoded.includes(':') || decoded.includes('~')) return null;
  const normalized = path.posix.normalize(decoded.startsWith('/') ? decoded : '/' + decoded);
  if (normalized.startsWith('/..') || normalized.includes('/../')) return null;
  return normalized;
}

function isBlockedNormalizedPath(normalizedPath) {
  if (!normalizedPath) return true;
  for (const blocked of BLOCKED_PREFIXES) {
    if (blocked.test(normalizedPath)) return true;
  }
  // Block any hidden dotfiles/dotdirs anywhere in the path (e.g. /.env.local, /.git/config)
  if (normalizedPath.split('/').some((seg) => seg.startsWith('.') && seg !== '.')) {
    return true;
  }
  return false;
}

function resolveSafeStaticFile(relUrlPath) {
  const normalized = decodeAndNormalizePath(relUrlPath);
  if (!normalized || isBlockedNormalizedPath(normalized)) return null;
  const fsPath = path.resolve(ROOT, '.' + normalized);
  if (fsPath !== ROOT && !fsPath.startsWith(ROOT + path.sep)) return null;
  try {
    const real = typeof fs.realpathSync.native === 'function' ? fs.realpathSync.native(fsPath) : fs.realpathSync(fsPath);
    if (real !== CANONICAL_ROOT && !real.startsWith(CANONICAL_ROOT + path.sep)) return null;
    const relCanonical = '/' + path.relative(CANONICAL_ROOT, real).split(path.sep).join('/');
    if (isBlockedNormalizedPath(relCanonical)) return null;
    return real;
  } catch {
    return null;
  }
}

function serveStaticFile(req, res, filePath, { noCache = false } = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (stat.isDirectory()) {
    const idx = path.join(filePath, 'index.html');
    if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
      filePath = idx;
      stat = fs.statSync(idx);
    } else {
      return false;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', mime);
  if (noCache || /\.(html|js|mjs|css|json)$/i.test(filePath)) {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=3600');
  }

  // Support Range requests (needed for audio/video scrubbing on iOS Safari & Chrome)
  const rangeHeader = req.headers.range;
  if (rangeHeader && /^bytes=/i.test(rangeHeader) && stat.size > 0) {
    const firstRange = rangeHeader.replace(/^bytes=/i, '').split(',')[0].trim();
    const [startStr, endStr] = firstRange.split('-');
    let start;
    let end;
    if (startStr === '' && endStr !== '') {
      // Suffix byte-range: bytes=-500
      const suffixLen = parseInt(endStr, 10);
      if (Number.isFinite(suffixLen) && suffixLen > 0) {
        start = Math.max(0, stat.size - suffixLen);
        end = stat.size - 1;
      }
    } else {
      start = parseInt(startStr, 10);
      end = endStr ? Math.min(parseInt(endStr, 10), stat.size - 1) : stat.size - 1;
    }
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start < stat.size && start <= end) {
      res.statusCode = 206;
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      if (req.method === 'HEAD') {
        res.end();
        return true;
      }
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => { if (!res.headersSent) res.statusCode = 500; res.end(); });
      stream.pipe(res);
      return true;
    }
    res.statusCode = 416;
    res.setHeader('Content-Range', `bytes */${stat.size}`);
    res.end();
    return true;
  }

  res.statusCode = 200;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', String(stat.size));
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => { if (!res.headersSent) res.statusCode = 500; res.end(); });
  stream.pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  try {
    applyBaseSecurityHeaders(res);

    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    const pathname = decodeAndNormalizePath(parsedUrl.pathname);
    if (!pathname) {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    // Dispatch /api/* case-insensitively BEFORE static blocklist so /API/*.js never falls through to static serving
    if (/^\/api\//i.test(pathname)) {
      await handleApiRequest(req, res, pathname, parsedUrl);
      return;
    }

    if (isBlockedNormalizedPath(pathname)) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }

    for (const rule of REDIRECT_RULES) {
      const m = rule.re.exec(pathname);
      if (m) {
        const target = typeof rule.loc === 'function' ? rule.loc(m) : rule.loc;
        res.statusCode = 308;
        res.setHeader('Location', target + (parsedUrl.search || ''));
        res.end();
        return;
      }
    }

    if (pathname === '/_vercel/insights/script.js') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end('/* local dev stub for Vercel Web Analytics */\n');
      return;
    }

    for (const rw of STATIC_REWRITES) {
      if (rw.re.test(pathname)) {
        const fp = resolveSafeStaticFile(rw.dest);
        if (fp && serveStaticFile(req, res, fp, { noCache: Boolean(rw.noCache) })) {
          return;
        }
      }
    }

    const directPath = resolveSafeStaticFile(pathname);
    if (directPath && serveStaticFile(req, res, directPath, { noCache: pathname.startsWith('/heavens/') })) {
      return;
    }

    // Clean URL `.html` fallback (matches vercel.json last rule)
    if (!path.posix.extname(pathname)) {
      const cleanHtml = resolveSafeStaticFile(`${pathname.replace(/\/+$/, '')}.html`);
      if (cleanHtml && serveStaticFile(req, res, cleanHtml)) {
        return;
      }
    }

    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not Found');
  } catch (err) {
    console.error('[pathfindr-dev] Unhandled request error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    if (!res.writableEnded) {
      res.end(JSON.stringify({ ok: false, error: 'Internal dev server error' }));
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[pathfindr-dev] Full-stack dev mirror running (loaded ${envLoaded} env vars from .env.local)`);
  console.log(`  Local:     http://${HOST}:${PORT}/`);
  console.log(`  Tailscale: Run 'tailscale serve --bg --https=${PORT} http://127.0.0.1:${PORT}' for private HTTPS access`);
});
