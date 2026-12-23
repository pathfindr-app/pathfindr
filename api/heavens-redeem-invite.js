'use strict';
/**
 * Vercel Serverless API — GET / POST /api/heavens-redeem-invite
 * =============================================================
 * Redeems creator / astrologer invite codes for Map of the Heavens.
 *
 * STRICT ENTITLEMENT SCOPE:
 *   - Grants ONLY `heavens_full_folio = TRUE` (the $3 one-time Early Access Pass:
 *     all 10 plate themes, all sky veils, up to 10 saved birth charts, full time
 *     travel 24H-1Y, Leda's 6 lessons, Natal Wheel + 10% lifetime store savings).
 *   - NEVER grants or modifies `heavens_daily_oracle_expires_at` or any future
 *     recurring AI/subscription tier.
 *
 * Dual-Path Persistence:
 *   1. Primary: Dedicated `public.invite_codes` + atomic `redeem_heavens_invite`
 *      Postgres RPC (from `supabase/heavens/005_invite_codes.sql`).
 *   2. Zero-Wait Fallback (active before Migration 005 is applied): Reads invite
 *      definitions from `HEAVENS_INVITE_CODES` JSON env var, counts seats against
 *      `public.transactions` (`stripe_session_id LIKE 'invite:<CODE>:%'`), records
 *      a $0 `heavens_full_folio` transaction audit row, and sets `heavens_full_folio = true`
 *      on `public.users`.
 */

const CODE_REGEX = /^[A-Z0-9_-]{3,40}$/;
const MAX_BODY_BYTES = 4096;

function normalizeInviteCode(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!CODE_REGEX.test(s)) return null;
  return s;
}

function getAllowedOrigins(env = process.env) {
  const defaults = [
    'https://www.pathfindr.world',
    'https://pathfindr.world',
  ];
  if (env.PRINTS_ORIGIN) {
    try { defaults.push(new URL(env.PRINTS_ORIGIN).origin); } catch {}
  }
  const extra = String(env.HEAVENS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...defaults, ...extra]);
}

function isOriginAllowed(origin, env = process.env) {
  if (!origin) return true;
  if (getAllowedOrigins(env).has(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  return false;
}

function applyCors(req, res, env = process.env) {
  const origin = req.headers?.origin || '';
  if (origin && isOriginAllowed(origin, env)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function parseEnvInviteMap(env = process.env) {
  const raw = String(env.HEAVENS_INVITE_CODES || '').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for (const [k, v] of Object.entries(parsed)) {
      const code = normalizeInviteCode(k);
      if (!code || !v || typeof v !== 'object') continue;
      const maxUses = Number.isFinite(Number(v.maxUses ?? v.max_uses))
        ? Math.max(1, Math.min(100000, Math.floor(Number(v.maxUses ?? v.max_uses))))
        : 1;
      out[code] = {
        code,
        label: typeof v.label === 'string' && v.label.trim() ? v.label.trim().slice(0, 120) : 'Early Access Invite',
        creatorHandle: typeof (v.creatorHandle ?? v.creator_handle) === 'string'
          ? String(v.creatorHandle ?? v.creator_handle).trim().slice(0, 64)
          : null,
        maxUses,
        expiresAt: typeof (v.expiresAt ?? v.expires_at) === 'string' ? String(v.expiresAt ?? v.expires_at).trim() : null,
        isActive: v.isActive !== false && v.is_active !== false,
      };
    }
    return out;
  } catch {
    return {};
  }
}

function isMissingSchemaObjectError(err) {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '');
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    /does not exist|could not find the (table|function)/i.test(msg)
  );
}

let cachedDefaultHeavensDb = null;
function getDefaultHeavensDb(env = process.env) {
  if (cachedDefaultHeavensDb) return cachedDefaultHeavensDb;
  const url = env.HEAVENS_SUPABASE_URL;
  const key = env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = require('@supabase/supabase-js');
  cachedDefaultHeavensDb = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedDefaultHeavensDb;
}

async function countFallbackCodeUses(hDb, code) {
  const { count, error } = await hDb
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('product_id', 'heavens_full_folio')
    .like('stripe_session_id', `invite:${code}:%`);
  if (error) throw new Error(`Invite seat count failed: ${error.message}`);
  return Number.isFinite(Number(count)) ? Number(count) : 0;
}

async function inspectInviteStatus(hDb, code, env) {
  // Path 1: Dedicated public.invite_codes table (Migration 005)
  const dbRes = await hDb
    .from('invite_codes')
    .select('code, label, max_uses, uses_count, expires_at, is_active')
    .eq('code', code)
    .maybeSingle();

  if (!dbRes.error && dbRes.data) {
    const row = dbRes.data;
    const expired = Boolean(row.expires_at && Date.parse(row.expires_at) <= Date.now());
    const seatsRemaining = Math.max(0, Number(row.max_uses || 0) - Number(row.uses_count || 0));
    const exhausted = seatsRemaining <= 0;
    const valid = Boolean(row.is_active && !expired && !exhausted);
    return {
      found: true,
      valid,
      code: row.code,
      label: row.label || 'Early Access Invite',
      seatsRemaining,
      exhausted,
      expired,
      inactive: !row.is_active,
      source: 'db',
    };
  }

  // If DB table exists and simply didn't have the code, ALSO allow env fallback if configured
  if (dbRes.error && !isMissingSchemaObjectError(dbRes.error)) {
    throw new Error(`Invite lookup failed: ${dbRes.error.message}`);
  }

  // Path 2: HEAVENS_INVITE_CODES env map + transactions seat counter
  const envMap = parseEnvInviteMap(env);
  const spec = envMap[code];
  if (!spec) {
    return { found: false, valid: false, code, reason: 'invalid_code' };
  }
  const expired = Boolean(spec.expiresAt && Date.parse(spec.expiresAt) <= Date.now());
  const used = await countFallbackCodeUses(hDb, code);
  const seatsRemaining = Math.max(0, spec.maxUses - used);
  const exhausted = seatsRemaining <= 0;
  const valid = Boolean(spec.isActive && !expired && !exhausted);
  return {
    found: true,
    valid,
    code: spec.code,
    label: spec.label,
    seatsRemaining,
    exhausted,
    expired,
    inactive: !spec.isActive,
    source: 'env',
  };
}

function mapReasonToHttp(reason) {
  switch (reason) {
    case 'invalid_code':
      return { status: 404, code: 'INVALID_INVITE', error: 'This invite code was not recognized.' };
    case 'inactive':
      return { status: 410, code: 'INVITE_INACTIVE', error: 'This invite link is no longer active.' };
    case 'expired':
      return { status: 410, code: 'INVITE_EXPIRED', error: 'This invite link has expired.' };
    case 'exhausted':
      return { status: 409, code: 'INVITE_EXHAUSTED', error: 'All spots for this invite link have been claimed.' };
    default:
      return { status: 400, code: 'INVITE_REJECTED', error: 'Unable to redeem this invite code.' };
  }
}

async function redeemViaEnvFallback(hDb, user, code, env) {
  const envMap = parseEnvInviteMap(env);
  const spec = envMap[code];
  if (!spec) {
    return { ok: false, reason: 'invalid_code' };
  }

  const nowIso = new Date().toISOString();
  const userEmail = String(user.email || '').trim().toLowerCase() || null;

  // Ensure user row exists
  const ensureRes = await hDb
    .from('users')
    .upsert({ id: user.id, ...(userEmail ? { email: userEmail } : {}) }, { onConflict: 'id', ignoreDuplicates: true });
  if (ensureRes?.error) {
    throw new Error(`Could not initialize user profile: ${ensureRes.error.message}`);
  }

  const { data: profile, error: profErr } = await hDb
    .from('users')
    .select('id, email, has_purchased, purchase_date, heavens_full_folio, heavens_daily_oracle_expires_at')
    .eq('id', user.id)
    .maybeSingle();
  if (profErr) {
    throw new Error(`Could not load user profile: ${profErr.message}`);
  }

  const oracleExp = profile?.heavens_daily_oracle_expires_at
    ? Date.parse(profile.heavens_daily_oracle_expires_at)
    : NaN;
  const hasOracle = Number.isFinite(oracleExp) && oracleExp > Date.now();
  const hasFullFolio = Boolean(hasOracle || profile?.heavens_full_folio || profile?.has_purchased);

  if (hasFullFolio) {
    const used = await countFallbackCodeUses(hDb, code);
    return {
      ok: true,
      unlocked: true,
      alreadyUnlocked: true,
      tier: hasOracle ? 'daily_oracle' : 'full_folio',
      code,
      label: spec.label,
      seatsRemaining: Math.max(0, spec.maxUses - used),
    };
  }

  if (!spec.isActive) return { ok: false, reason: 'inactive' };
  if (spec.expiresAt && Date.parse(spec.expiresAt) <= Date.now()) return { ok: false, reason: 'expired' };

  const usedBefore = await countFallbackCodeUses(hDb, code);
  if (usedBefore >= spec.maxUses) {
    return { ok: false, reason: 'exhausted' };
  }

  const sessionKey = `invite:${code}:${user.id}`;
  const txRow = {
    user_id: user.id,
    email: userEmail || profile?.email || null,
    stripe_session_id: sessionKey,
    amount: 0,
    currency: 'usd',
    status: 'completed',
    product_id: 'heavens_full_folio',
    metadata: {
      source: 'invite_code',
      invite_code: code,
      ...(spec.creatorHandle ? { creator_handle: spec.creatorHandle } : {}),
      unlocks_full_folio: 'true',
    },
  };
  const txRes = await hDb.from('transactions').upsert(txRow, { onConflict: 'stripe_session_id' });
  if (txRes?.error) {
    throw new Error(`Failed to record invite transaction: ${txRes.error.message}`);
  }

  // STRICT: Grant ONLY heavens_full_folio ($3 Early Access Pass). NEVER modify heavens_daily_oracle_expires_at.
  const userUpdate = {
    has_purchased: true,
    purchase_date: profile?.purchase_date || nowIso,
    heavens_full_folio: true,
  };
  const userRes = await hDb.from('users').update(userUpdate).eq('id', user.id);
  if (userRes?.error) {
    throw new Error(`Failed to activate Early Access entitlement: ${userRes.error.message}`);
  }

  return {
    ok: true,
    unlocked: true,
    alreadyUnlocked: false,
    tier: 'full_folio',
    code,
    label: spec.label,
    seatsRemaining: Math.max(0, spec.maxUses - (usedBefore + 1)),
  };
}

function createHeavensRedeemInviteHandler(deps = {}) {
  const env = deps.env || process.env;
  const resolveHeavensDb = deps.getHeavensDb || (() => getDefaultHeavensDb(env));

  return async function heavensRedeemInviteHandler(req, res) {
    applyCors(req, res, env);
    const reply = (status, body) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'POST') {
      return reply(405, { ok: false, error: 'Method not allowed. Use GET or POST.' });
    }
    if (req.headers?.origin && !isOriginAllowed(req.headers.origin, env)) {
      return reply(403, { ok: false, error: 'Origin not allowed.' });
    }

    const hDb = resolveHeavensDb();
    if (!hDb) {
      return reply(503, {
        ok: false,
        code: 'INVITES_NOT_CONFIGURED',
        error: 'Invite redemption is temporarily unavailable.',
      });
    }

    if (req.method === 'GET') {
      try {
        const parsedUrl = new URL(req.url || '/', 'https://www.pathfindr.world');
        const code = normalizeInviteCode(parsedUrl.searchParams.get('code') || parsedUrl.searchParams.get('invite'));
        if (!code) {
          return reply(400, { ok: false, valid: false, code: 'INVALID_FORMAT', error: 'Provide a valid invite code.' });
        }
        const status = await inspectInviteStatus(hDb, code, env);
        return reply(200, {
          ok: true,
          ...status,
          tier: 'full_folio',
          grants: 'Early Access Pass ($3 one-time edition, free for life)',
        });
      } catch (err) {
        console.error('Heavens invite status lookup failed:', err?.message || err);
        return reply(502, { ok: false, error: 'Unable to check invite status right now.' });
      }
    }

    // POST — Authenticated redemption
    if (Number(req.headers?.['content-length'] || 0) > MAX_BODY_BYTES) {
      return reply(413, { ok: false, error: 'Request payload too large.' });
    }

    let body = req.body;
    if (typeof body === 'string') {
      if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
        return reply(413, { ok: false, error: 'Request payload too large.' });
      }
      try {
        body = JSON.parse(body);
      } catch {
        return reply(400, { ok: false, error: 'Invalid JSON request body.' });
      }
    }
    if (!body || typeof body !== 'object') {
      return reply(400, { ok: false, error: 'Request body must be a JSON object.' });
    }

    const code = normalizeInviteCode(body.code || body.invite);
    if (!code) {
      return reply(400, {
        ok: false,
        code: 'INVALID_FORMAT',
        error: 'Enter a valid invite code (letters, numbers, dashes or underscores).',
      });
    }

    const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return reply(401, {
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Sign in with a free account to claim your Early Access invite.',
      });
    }

    try {
      const { data: userData, error: userErr } = await hDb.auth.getUser(token);
      if (userErr || !userData?.user?.id) {
        return reply(401, {
          ok: false,
          code: 'INVALID_TOKEN',
          error: 'Invalid or expired session. Please sign in again.',
        });
      }
      const user = userData.user;

      // Path 1: Try dedicated atomic Postgres RPC (Migration 005)
      let rpcUsed = false;
      if (typeof hDb.rpc === 'function') {
        const rpcRes = await hDb.rpc('redeem_heavens_invite', {
          p_user_id: user.id,
          p_code: code,
          p_email: user.email || null,
        });
        if (!rpcRes?.error && rpcRes?.data && typeof rpcRes.data === 'object') {
          const d = rpcRes.data;
          if (d.ok === true) {
            rpcUsed = true;
            return reply(200, {
              ok: true,
              unlocked: true,
              alreadyUnlocked: Boolean(d.already_unlocked),
              tier: d.tier === 'daily_oracle' ? 'daily_oracle' : 'full_folio',
              code: d.code || code,
              label: d.label || 'Early Access Invite',
              seatsRemaining: Number.isFinite(Number(d.seats_remaining)) ? Number(d.seats_remaining) : null,
              grants: 'Early Access Pass ($3 one-time edition, free for life)',
            });
          }
          // If RPC said invalid_code, still allow env fallback map if present; otherwise return exact RPC rejection
          if (d.reason && d.reason !== 'invalid_code') {
            const mapped = mapReasonToHttp(d.reason);
            return reply(mapped.status, { ok: false, ...mapped });
          }
          const envMap = parseEnvInviteMap(env);
          if (!envMap[code]) {
            const mapped = mapReasonToHttp(d.reason || 'invalid_code');
            return reply(mapped.status, { ok: false, ...mapped });
          }
        } else if (rpcRes?.error && !isMissingSchemaObjectError(rpcRes.error)) {
          throw new Error(`Invite RPC failed: ${rpcRes.error.message}`);
        }
      }

      if (!rpcUsed) {
        const fb = await redeemViaEnvFallback(hDb, user, code, env);
        if (!fb.ok) {
          const mapped = mapReasonToHttp(fb.reason);
          return reply(mapped.status, { ok: false, ...mapped });
        }
        return reply(200, {
          ok: true,
          unlocked: true,
          alreadyUnlocked: Boolean(fb.alreadyUnlocked),
          tier: fb.tier,
          code: fb.code,
          label: fb.label,
          seatsRemaining: fb.seatsRemaining,
          grants: 'Early Access Pass ($3 one-time edition, free for life)',
        });
      }
    } catch (err) {
      console.error('Heavens invite redemption failed:', err?.message || err);
      return reply(502, {
        ok: false,
        code: 'INVITE_REDEMPTION_FAILED',
        error: 'Unable to claim your invite right now. Please try again in a moment.',
      });
    }
  };
}

const handler = createHeavensRedeemInviteHandler();
module.exports = handler;
module.exports.createHeavensRedeemInviteHandler = createHeavensRedeemInviteHandler;
module.exports.normalizeInviteCode = normalizeInviteCode;
module.exports.parseEnvInviteMap = parseEnvInviteMap;
