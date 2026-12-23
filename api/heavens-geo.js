'use strict';

/**
 * Map of the Heavens — Vercel Edge IP Geolocation Endpoint
 * ========================================================
 * Reads Vercel's built-in edge geolocation headers to offer an instant,
 * privacy-preserving approximate observer sky on initial load without
 * triggering a browser GPS prompt. Never persists IP addresses.
 */

function toFiniteCoordOrNull(value, maxAbs) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'object') return null;
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > maxAbs) return null;
  return Object.is(n, -0) ? 0 : n;
}

function readHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return String(direct[0] || '').trim();
  return typeof direct === 'string' ? direct.trim() : '';
}

function decodeGeoHeader(raw) {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).replace(/\s+/g, ' ').trim();
  } catch (_) {
    return raw.replace(/\s+/g, ' ').trim();
  }
}

function applyGeoCors(req, res) {
  const origin = String(req?.headers?.origin || '').trim();
  res.setHeader('Vary', 'Origin');
  if (!origin) return;
  const allowed =
    origin === 'https://www.pathfindr.world' ||
    origin === 'https://pathfindr.world' ||
    origin === 'capacitor://localhost' ||
    origin === 'https://localhost' ||
    origin === 'http://localhost' ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  }
}

module.exports = async function handler(req, res) {
  applyGeoCors(req, res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const method = String(req?.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (method !== 'GET' && method !== 'HEAD') {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  const headers = req?.headers || {};
  const latDeg = toFiniteCoordOrNull(readHeader(headers, 'x-vercel-ip-latitude'), 90);
  const lonDeg = toFiniteCoordOrNull(readHeader(headers, 'x-vercel-ip-longitude'), 180);

  if (latDeg === null || lonDeg === null) {
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false, source: 'none' }));
    return;
  }

  const city = decodeGeoHeader(readHeader(headers, 'x-vercel-ip-city'));
  const region = decodeGeoHeader(readHeader(headers, 'x-vercel-ip-country-region'));
  const country = decodeGeoHeader(readHeader(headers, 'x-vercel-ip-country'));
  const ianaTzRaw = decodeGeoHeader(readHeader(headers, 'x-vercel-ip-timezone'));
  const ianaTz = ianaTzRaw || null;

  res.statusCode = 200;
  res.end(JSON.stringify({
    ok: true,
    source: 'vercel-ip',
    city,
    region,
    country,
    latDeg,
    lonDeg,
    ianaTz,
  }));
};
