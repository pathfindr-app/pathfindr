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

const { applyApiCors } = require('./_cors.cjs');

module.exports = async function handler(req, res) {
  applyApiCors(req, res, {
    env: process.env,
    methods: 'GET, HEAD, OPTIONS',
    headers: 'Content-Type, Accept',
    cacheControl: 'no-store',
    contentType: 'application/json; charset=utf-8',
  });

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
  if (method === 'HEAD') {
    res.statusCode = 200;
    res.end();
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
