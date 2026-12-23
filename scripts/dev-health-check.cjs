#!/usr/bin/env node
'use strict';

/**
 * Pathfindr Dev & Staging Health Check (`npm run dev:check`)
 * ==========================================================
 * Verifies that your local dev server (`npm run dev` / `vercel dev`) or a
 * Vercel Preview staging URL is properly wired to Supabase, geocoding,
 * geolocation, and print-shop APIs before you ever push to production.
 *
 * Usage:
 *   node scripts/dev-health-check.cjs
 *   node scripts/dev-health-check.cjs http://localhost:3000
 *   node scripts/dev-health-check.cjs https://your-staging-preview.vercel.app
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TARGET_ORIGIN = (process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');

function loadEnvKeyNames(filePath) {
  if (!fs.existsSync(filePath)) return new Set();
  const keys = new Set();
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)?$/);
    if (m && m[2] && m[2].trim() !== '' && m[2].trim() !== '""' && m[2].trim() !== "''") {
      keys.add(m[1]);
    }
  }
  return keys;
}

async function checkEndpoint(label, url, { method = 'GET', headers = {}, body = null, expectStatus = [200], checkJson = null } = {}) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method,
      headers: { Accept: 'application/json', ...headers },
      ...(body ? { body } : {}),
    });
    const ms = Date.now() - started;
    const okStatus = expectStatus.includes(res.status);
    let detail = `HTTP ${res.status} (${ms}ms)`;
    let passed = okStatus;
    if (okStatus && checkJson) {
      const json = await res.json().catch(() => null);
      const checkRes = checkJson(json, res);
      if (checkRes !== true) {
        passed = false;
        detail += ` — ${checkRes}`;
      }
    }
    console.log(`  [${passed ? 'PASS' : 'FAIL'}] ${label}: ${detail}`);
    return passed;
  } catch (err) {
    console.log(`  [FAIL] ${label}: ${err.message}`);
    return false;
  }
}

async function main() {
  console.log(`\nPathfindr Dev/Staging Environment Audit`);
  console.log(`Target: ${TARGET_ORIGIN}\n`);

  let allOk = true;

  // 1. Local .env.local key audit (presence only — never prints values)
  if (/^http:\/\/(localhost|127\.0\.0\.1)/i.test(TARGET_ORIGIN)) {
    console.log('1. Checking local .env.local wiring (key presence only):');
    const envKeys = loadEnvKeyNames(path.join(ROOT, '.env.local'));
    const requiredKeys = [
      'HEAVENS_SUPABASE_URL',
      'HEAVENS_SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
      'STRIPE_SECRET_KEY',
      'PRODIGI_API_KEY',
      'PRINTIFY_API_TOKEN',
    ];
    for (const key of requiredKeys) {
      const has = envKeys.has(key);
      console.log(`  [${has ? 'PASS' : 'WARN'}] ${key} ${has ? 'present' : 'missing in .env.local (run: npx vercel env pull .env.local)'}`);
      if (!has && key.startsWith('HEAVENS_')) allOk = false;
    }
    console.log('');
  }

  // 2. Check Heavens Supabase reachability directly (public anon config)
  console.log('2. Checking Heavens Supabase reachability:');
  const cfg = require(path.join(ROOT, 'config.js'));
  const sbUrl = cfg?.heavensSupabase?.url;
  const sbAnon = cfg?.heavensSupabase?.anonKey;
  if (sbUrl && sbAnon) {
    const sbOk = await checkEndpoint(
      'Heavens Supabase Auth health',
      `${sbUrl}/auth/v1/health`,
      { headers: { apikey: sbAnon } }
    );
    if (!sbOk) allOk = false;
  } else {
    console.log('  [FAIL] Heavens Supabase config missing in config.js');
    allOk = false;
  }

  // 3. Check live server routes + iOS Capacitor CORS headers
  console.log('\n3. Checking API routes & Capacitor iOS CORS headers:');
  const checks = [
    checkEndpoint('Root / serves Pathfindr Heavens', `${TARGET_ORIGIN}/`, { expectStatus: [200] }),
    checkEndpoint(
      'Geocode API + iOS CORS (/api/heavens-geocode?q=Maui)',
      `${TARGET_ORIGIN}/api/heavens-geocode?q=Maui`,
      {
        headers: { Origin: 'capacitor://localhost' },
        checkJson: (json, res) => {
          if (!json?.ok || !Array.isArray(json.results) || json.results.length === 0) {
            return 'no geocode results returned';
          }
          const cors = res.headers.get('access-control-allow-origin');
          if (cors !== 'capacitor://localhost') {
            return `missing iOS CORS header (got: ${cors || 'none'})`;
          }
          return true;
        },
      }
    ),
    checkEndpoint(
      'IP Geo API + iOS CORS (/api/heavens-geo)',
      `${TARGET_ORIGIN}/api/heavens-geo`,
      {
        headers: { Origin: 'capacitor://localhost' },
        checkJson: (json, res) => {
          if (!json || typeof json.ok !== 'boolean') return 'invalid geo response';
          const cors = res.headers.get('access-control-allow-origin');
          if (cors !== 'capacitor://localhost') {
            return `missing iOS CORS header (got: ${cors || 'none'})`;
          }
          return true;
        },
      }
    ),
    checkEndpoint(
      'Physical Prints Quote API + iOS CORS (/api/prints?action=quote)',
      `${TARGET_ORIGIN}/api/prints?action=quote`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'capacitor://localhost',
        },
        body: JSON.stringify({
          heavensProduct: 'heavens_poster',
          size: '16x20',
          deliveryFormat: 'print',
          paperType: 'fine-art',
          country: 'US',
        }),
        checkJson: (json, res) => {
          if (!Number.isSafeInteger(json?.total)) return 'invalid quote payload';
          const cors = res.headers.get('access-control-allow-origin');
          if (cors !== 'capacitor://localhost') {
            return `missing iOS CORS header (got: ${cors || 'none'})`;
          }
          return true;
        },
      }
    ),
  ];

  const results = await Promise.all(checks);
  if (results.some((r) => !r)) allOk = false;

  console.log(`\nOverall Dev/Staging Health: ${allOk ? 'READY' : 'ISSUES FOUND'}\n`);
  if (!allOk) {
    console.log('Tip: Start local full-stack dev with `npm run dev` (runs Vercel serverless APIs + static files),');
    console.log('or test a Vercel Preview URL: `npm run dev:check -- https://your-preview.vercel.app`.\n');
    process.exit(1);
  }
}

main();
