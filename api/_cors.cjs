'use strict';
/**
 * Pathfindr Canonical API CORS & Origin Allowlist SSOT (`api/_cors.cjs`)
 * =====================================================================
 * Single Source of Truth shared across every Vercel serverless function under `api/`.
 *
 * Security invariants:
 *   - NEVER matches wildcard `*.vercel.app` (third-party subdomains are globally claimable).
 *   - Allows exact production domains (`www.pathfindr.world`, `pathfindr.world`, `pathfindralpha.vercel.app`),
 *     exact Capacitor iOS/Android shell origins (`capacitor://localhost`, `https://localhost`, `ionic://localhost`),
 *     exact Vercel deployment URLs (`VERCEL_URL`, `VERCEL_BRANCH_URL`), and explicit env allowlists
 *     (`PRINTS_ORIGIN`, `HEAVENS_ALLOWED_ORIGINS`).
 *   - Allows `http://localhost:*` / `http://127.0.0.1:*` ONLY outside production (`VERCEL_ENV !== 'production'`).
 *   - Always sets `X-Content-Type-Options: nosniff` and `Vary: Origin`.
 */

const BASE_ALLOWED_ORIGINS = Object.freeze([
  'https://www.pathfindr.world',
  'https://pathfindr.world',
  'https://pathfindralpha.vercel.app',
  'capacitor://localhost',
  'https://localhost',
  'ionic://localhost',
]);

const LOCALHOST_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function normalizeOrigin(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    // WHATWG URL returns literal "null" for .origin on non-special schemes (capacitor://, ionic://).
    // Reconstruct exact scheme + host ONLY for Capacitor/Ionic native shells with no credentials.
    if (parsed.origin === 'null') {
      if (
        (parsed.protocol === 'capacitor:' || parsed.protocol === 'ionic:') &&
        parsed.host &&
        !parsed.username &&
        !parsed.password
      ) {
        return `${parsed.protocol}//${parsed.host.toLowerCase()}`;
      }
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

function getAllowedOrigins(env = process.env) {
  const allowed = new Set(BASE_ALLOWED_ORIGINS);
  if (env.PRINTS_ORIGIN) {
    const o = normalizeOrigin(env.PRINTS_ORIGIN);
    if (o) allowed.add(o);
  }
  if (env.VERCEL_URL) {
    const o = normalizeOrigin(`https://${String(env.VERCEL_URL).replace(/^https?:\/\//i, '')}`);
    if (o) allowed.add(o);
  }
  if (env.VERCEL_BRANCH_URL) {
    const o = normalizeOrigin(`https://${String(env.VERCEL_BRANCH_URL).replace(/^https?:\/\//i, '')}`);
    if (o) allowed.add(o);
  }
  const extra = String(env.HEAVENS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => normalizeOrigin(s))
    .filter(Boolean);
  for (const o of extra) allowed.add(o);
  return allowed;
}

function isOriginAllowed(origin, env = process.env) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (getAllowedOrigins(env).has(normalized)) return true;
  if (env.VERCEL_ENV !== 'production' && LOCALHOST_ORIGIN_RE.test(normalized)) {
    return true;
  }
  return false;
}

function isTrustedReturnOrigin(origin, env = process.env) {
  if (!origin) return false;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (getAllowedOrigins(env).has(normalized)) return true;
  if (env.VERCEL_ENV !== 'production' && LOCALHOST_ORIGIN_RE.test(normalized)) {
    return true;
  }
  return false;
}

function applyApiCors(req, res, {
  env = process.env,
  methods = 'GET, POST, OPTIONS',
  headers = 'Content-Type, Authorization',
  cacheControl = 'no-store',
  contentType = 'application/json',
} = {}) {
  const origin = req?.headers?.origin || '';
  res.setHeader('Vary', 'Origin');
  if (origin && isOriginAllowed(origin, env)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', headers);
  if (cacheControl) res.setHeader('Cache-Control', cacheControl);
  if (contentType) res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

module.exports = {
  BASE_ALLOWED_ORIGINS,
  LOCALHOST_ORIGIN_RE,
  normalizeOrigin,
  getAllowedOrigins,
  isOriginAllowed,
  isTrustedReturnOrigin,
  applyApiCors,
};
