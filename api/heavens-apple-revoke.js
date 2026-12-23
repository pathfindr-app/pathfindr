'use strict';
/**
 * Vercel Serverless API — POST /api/heavens-apple-revoke
 * ======================================================
 * Apple App Store Guideline 5.1.1(v) mandatory Sign in with Apple token
 * exchange & revocation endpoint for native iOS (`world.pathfindr.app`).
 *
 * Actions:
 *   - `action: "store"`  — Exchanges an Apple `authorizationCode` for a
 *     `refresh_token` and stores an AES-256-GCM encrypted copy in the user's
 *     server-only Supabase `app_metadata` (never readable/writable by clients).
 *   - `action: "revoke"` — Calls `https://appleid.apple.com/auth/revoke` using
 *     either the stored encrypted `refresh_token` or a fresh `authorizationCode`
 *     immediately before `delete_own_account()` executes.
 */

const crypto = require('node:crypto');
const { applyApiCors } = require('./_cors.cjs');

const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
const APPLE_REVOKE_URL = 'https://appleid.apple.com/auth/revoke';

function applyCors(req, res) {
  applyApiCors(req, res, {
    env: process.env,
    methods: 'POST, OPTIONS',
    headers: 'Content-Type, Authorization',
    cacheControl: 'no-store',
    contentType: 'application/json',
  });
}

function getSupabaseAdmin(env = process.env) {
  const url = env.HEAVENS_SUPABASE_URL || env.SUPABASE_URL;
  const key = env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = require('@supabase/supabase-js');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function deriveEncKey(secret) {
  return crypto.createHash('sha256').update(String(secret || '')).digest();
}

function encryptToken(plaintext, secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveEncKey(secret), iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

function decryptToken(blob, secret) {
  const parts = String(blob || '').split('.');
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, encB64] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveEncKey(secret),
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const dec = Buffer.concat([decipher.update(Buffer.from(encB64, 'base64url')), decipher.final()]);
  return dec.toString('utf8');
}

function mintAppleClientSecret({ teamId, clientId, keyId, privateKeyPem }) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: teamId,
    iat: now,
    exp: now + 300,
    aud: 'https://appleid.apple.com',
    sub: clientId,
  })).toString('base64url');
  const normalizedPem = String(privateKeyPem || '').replace(/\\n/g, '\n');
  const sig = crypto
    .sign('sha256', Buffer.from(`${header}.${payload}`), { key: normalizedPem, dsaEncoding: 'ieee-p1363' })
    .toString('base64url');
  return `${header}.${payload}.${sig}`;
}

async function exchangeAuthCodeForRefreshToken({ authorizationCode, clientId, clientSecret }) {
  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code: String(authorizationCode),
    grant_type: 'authorization_code',
  });
  const resp = await fetch(APPLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.refresh_token) {
    throw new Error(data?.error_description || data?.error || `Apple token exchange failed (${resp.status})`);
  }
  return { refreshToken: data.refresh_token, accessToken: data.access_token || null };
}

async function revokeAppleRefreshToken({ token, tokenTypeHint = 'refresh_token', clientId, clientSecret }) {
  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    token: String(token),
    token_type_hint: tokenTypeHint,
  });
  const resp = await fetch(APPLE_REVOKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`Apple /auth/revoke failed (${resp.status}): ${body.slice(0, 180)}`);
  }
  return true;
}

module.exports = async function heavensAppleRevokeHandler(req, res) {
  applyCors(req, res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  const reply = (status, body) => {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST') {
    return reply(405, { ok: false, error: 'Method not allowed' });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return reply(503, { ok: false, error: 'Supabase admin is not configured' });
  }

  const bearer = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!bearer) {
    return reply(401, { ok: false, error: 'Missing Authorization Bearer token' });
  }

  const { data: authData, error: authErr } = await db.auth.getUser(bearer);
  if (authErr || !authData?.user) {
    return reply(401, { ok: false, error: 'Invalid or expired session' });
  }
  const user = authData.user;

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const action = String(body?.action || '').trim().toLowerCase();
  const authorizationCode = String(body?.authorizationCode || '').trim();

  const teamId = String(process.env.APPLE_TEAM_ID || '4AX82YZPXC').trim();
  const clientId = String(process.env.APPLE_CLIENT_ID || 'world.pathfindr.app').trim();
  const keyId = String(process.env.APPLE_SIGNIN_KEY_ID || '').trim();
  const privateKeyPem = String(process.env.APPLE_SIGNIN_PRIVATE_KEY || '').trim();
  const encSecret = String(
    process.env.APPLE_TOKEN_ENC_SECRET ||
    process.env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  );

  if (!keyId || !privateKeyPem) {
    // Graceful status so account deletion is never deadlocked if Apple Sign-In key is still being provisioned
    return reply(200, { ok: false, skipped: true, reason: 'apple_signin_key_not_configured' });
  }

  try {
    const clientSecret = mintAppleClientSecret({ teamId, clientId, keyId, privateKeyPem });

    if (action === 'store') {
      if (!authorizationCode) {
        return reply(400, { ok: false, error: 'Missing authorizationCode' });
      }
      const { refreshToken } = await exchangeAuthCodeForRefreshToken({
        authorizationCode,
        clientId,
        clientSecret,
      });
      const encrypted = encryptToken(refreshToken, encSecret);
      const nextMeta = { ...(user.app_metadata || {}), apple_rt_enc: encrypted };
      const { error: updErr } = await db.auth.admin.updateUserById(user.id, { app_metadata: nextMeta });
      if (updErr) {
        return reply(500, { ok: false, error: updErr.message });
      }
      return reply(200, { ok: true, stored: true });
    }

    if (action === 'revoke') {
      let refreshToken = null;
      if (user.app_metadata?.apple_rt_enc) {
        try {
          refreshToken = decryptToken(user.app_metadata.apple_rt_enc, encSecret);
        } catch {
          refreshToken = null;
        }
      }
      if (!refreshToken && authorizationCode) {
        const exchanged = await exchangeAuthCodeForRefreshToken({
          authorizationCode,
          clientId,
          clientSecret,
        });
        refreshToken = exchanged.refreshToken;
      }
      if (!refreshToken) {
        return reply(200, { ok: false, revoked: false, reason: 'no_apple_refresh_token' });
      }
      await revokeAppleRefreshToken({
        token: refreshToken,
        tokenTypeHint: 'refresh_token',
        clientId,
        clientSecret,
      });
      return reply(200, { ok: true, revoked: true });
    }

    return reply(400, { ok: false, error: 'Unsupported action (expected "store" or "revoke")' });
  } catch (err) {
    console.error('[AppleRevoke] Error:', err?.message || err);
    return reply(502, { ok: false, error: err?.message || 'Apple token operation failed' });
  }
};
