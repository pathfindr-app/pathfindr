'use strict';
/**
 * Map of the Heavens — Account Delivery, Entitlements & Ephemeral Audio Cache Store
 * =================================================================================
 * Connects Vercel API functions to the dedicated Map of the Heavens Supabase project
 * (`HEAVENS_SUPABASE_URL` / `HEAVENS_SUPABASE_SERVICE_ROLE_KEY`):
 *   - Fails CLOSED by default (`enforcePaidEntitlement` defaults `true` unless
 *     explicitly set `HEAVENS_ENFORCE_PAID_LEDA=false` in staging).
 *   - Verifies Supabase Auth Bearer JWT (`auth.getUser(token)`)
 *   - Resolves server-side entitlements from `public.users`
 *   - Uses composite cache keys `(cache_key, script_hash, voice_id)` and strictly
 *     anonymous ephemeral storage paths (zero cross-user UUID exposure, zero path
 *     traversal, zero `alignBeats: false` cache poisoning)
 *   - Re-signs `audio_clips_json` storage paths fresh on every `GET` so 30-day
 *     delivered guides NEVER serve expired 6-hour URLs
 *   - Purges Storage blobs cleanly via the official Supabase Storage REST API
 *     (`db.storage.from(bucket).remove(...)` — never forbidden SQL `DELETE FROM storage.objects`)
 */

const crypto = require('node:crypto');

const DEFAULT_BUCKET = 'heavens-leda-audio';
const SIGNED_URL_TTL_SEC = 60 * 60 * 6; // 6 hours
const STRICT_CACHE_KEY_RE = /^leda_[a-f0-9]{8,32}:[a-zA-Z0-9_-]{2,40}:[a-zA-Z0-9_-]{2,40}:[a-zA-Z0-9_-]{2,64}$/;
const STRICT_SIGNATURE_RE = /^leda_[a-f0-9]{8,32}$/;

const DEFAULT_AI_QUOTA_BY_TIER = Object.freeze({
  free: Object.freeze({ dailyLimit: 3, monthlyCapMicrocents: 100000 }),
  full_folio: Object.freeze({ dailyLimit: 6, monthlyCapMicrocents: 350000 }),
  daily_oracle: Object.freeze({ dailyLimit: 15, monthlyCapMicrocents: 2500000 }),
});

function resolveAiQuotaPolicy(tier = 'free', overrides = null) {
  const normalized = String(tier || 'free').toLowerCase();
  const base = DEFAULT_AI_QUOTA_BY_TIER[normalized] || DEFAULT_AI_QUOTA_BY_TIER.free;
  const custom = overrides && overrides[normalized] ? overrides[normalized] : null;
  const dailyLimit = Number.isInteger(custom?.dailyLimit) && custom.dailyLimit > 0
    ? custom.dailyLimit
    : base.dailyLimit;
  const monthlyCapMicrocents = Number.isInteger(custom?.monthlyCapMicrocents) && custom.monthlyCapMicrocents > 0
    ? custom.monthlyCapMicrocents
    : base.monthlyCapMicrocents;
  return { tier: normalized, dailyLimit, monthlyCapMicrocents };
}

function estimateAiCostMicrocents({ scriptChars = 0, alignBeats = true, polish = false } = {}) {
  let cost = alignBeats ? 10000 : 7500;
  if (polish) cost += 5000;
  if (Number(scriptChars) > 1200) cost += 2500;
  return cost;
}

function buildQuotaExceededError(quotaData = {}) {
  const reason = String(quotaData?.reason || 'daily_quota_exceeded');
  const message = reason === 'monthly_spend_cap_exceeded'
    ? 'Monthly Leda narration allowance reached. Captioned instrument mode remains active.'
    : 'Daily Leda narration allowance reached. Captioned instrument mode remains active.';
  const err = new Error(message);
  err.status = 429;
  err.code = 'QUOTA_EXCEEDED';
  err.quota = {
    reason,
    dayUsed: quotaData?.day_used ?? quotaData?.dayUsed ?? null,
    dailyLimit: quotaData?.daily_limit ?? quotaData?.dailyLimit ?? null,
    resetAt: quotaData?.reset_at ?? quotaData?.resetAt ?? null,
    monthCostMicrocents: quotaData?.month_cost_microcents ?? quotaData?.monthCostMicrocents ?? null,
    monthlyCapMicrocents: quotaData?.monthly_cap_microcents ?? quotaData?.monthlyCapMicrocents ?? null,
  };
  return err;
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str || ''), 'utf8').digest('hex');
}

function isValidCacheKey(key) {
  return typeof key === 'string' && STRICT_CACHE_KEY_RE.test(key) && !key.includes('..');
}

function isValidChartSignature(sig) {
  return typeof sig === 'string' && STRICT_SIGNATURE_RE.test(sig);
}

function resolveTtlHours(modeOrKey) {
  const s = String(modeOrKey || '').toLowerCase();
  if (s.includes('daily_leda')) return 24;
  if (s.includes('monthly_leda')) return 24 * 7;
  if (s.includes('personal_chart_and_app_tour') || s.includes('first_sky_interactive') || s.includes('natal_intro')) return 24 * 30;
  return 24 * 7;
}

/**
 * Hardened storage path sanitizer: splits on `:` / `/` and strips ALL dots,
 * traversal segments (`..`), and special characters so path traversal is impossible.
 */
function sanitizeStorageSegment(raw) {
  const parts = String(raw || 'clip')
    .split(/[:/\\]+/)
    .map((seg) => seg.replace(/[^a-zA-Z0-9_-]/g, ''))
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  return (parts.length ? parts.join('/') : 'clip').slice(0, 160);
}

function computeEntitlementFromProfile(profile) {
  if (!profile || typeof profile !== 'object') {
    return { tier: 'free', hasFullFolio: false, hasDailyOracle: false };
  }
  const nowMs = Date.now();
  const oracleExp = profile.heavens_daily_oracle_expires_at
    ? Date.parse(profile.heavens_daily_oracle_expires_at)
    : NaN;
  const hasDailyOracle = Number.isFinite(oracleExp) && oracleExp > nowMs;
  const hasFullFolio = Boolean(hasDailyOracle || profile.heavens_full_folio || profile.has_purchased);
  const tier = hasDailyOracle ? 'daily_oracle' : (hasFullFolio ? 'full_folio' : 'free');
  return { tier, hasFullFolio, hasDailyOracle };
}

function timingSafeMatch(supplied, expected) {
  if (!supplied || !expected) return false;
  const a = Buffer.from(String(supplied), 'utf8');
  const b = Buffer.from(String(expected), 'utf8');
  if (a.length !== b.length || b.length < 16) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * In-process single-flight coalescer: ensures concurrent duplicate synthesis
 * requests for the exact same `(cacheKey, scriptHash, voiceId, aligned)` key
 * share ONE Gemini TTS + STT execution instead of duplicating API spend.
 */
function createSingleFlightCoalescer() {
  const inflight = new Map();

  async function run(key, fn) {
    const existing = inflight.get(key);
    if (existing) {
      const value = await existing;
      return { value, coalesced: true };
    }
    const promise = (async () => fn())();
    inflight.set(key, promise);
    try {
      const value = await promise;
      return { value, coalesced: false };
    } finally {
      if (inflight.get(key) === promise) {
        inflight.delete(key);
      }
    }
  }

  return {
    run,
    size: () => inflight.size,
    has: (key) => inflight.has(key),
  };
}

const defaultSingleFlight = createSingleFlightCoalescer();

/**
 * Create the production Supabase-backed delivery & cache store.
 */
function createSupabaseDeliveryStore({
  db,
  bucket = process.env.HEAVENS_LEDA_STORAGE_BUCKET || DEFAULT_BUCKET,
  previewKey = process.env.HEAVENS_LEDA_PREVIEW_KEY || '',
  enforcePaidEntitlement = process.env.HEAVENS_ENFORCE_PAID_LEDA !== 'false',
  quotaLimitsByTier = null,
  consumeAiAllowanceImpl = null,
} = {}) {
  if (!db) {
    throw new Error('Supabase client (`db`) is required for createSupabaseDeliveryStore.');
  }

  const rcVerifyCache = new Map();
  const rcGuestDailyUsage = new Map();

  async function verifyRevenueCatGuestEntitlement(rawAppUserId) {
    const rcId = String(rawAppUserId || '').trim();
    if (!rcId || rcId.length > 160 || !/^[a-zA-Z0-9._:@$-]+$/.test(rcId)) return null;
    const rcSecret = String(process.env.REVENUECAT_SECRET_API_KEY || '').trim();
    if (!rcSecret || typeof fetch !== 'function') return null;

    const now = Date.now();
    const cached = rcVerifyCache.get(rcId);
    if (cached && cached.expiresAt > now) {
      return cached.entitlement;
    }
    try {
      const resp = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(rcId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${rcSecret}`,
          Accept: 'application/json',
        },
      });
      if (!resp.ok) return null;
      const payload = await resp.json().catch(() => null);
      const ents = payload?.subscriber?.entitlements || {};
      const isEntActive = (ent) => {
        if (!ent || typeof ent !== 'object') return false;
        if (!ent.expires_date) return true;
        const exp = Date.parse(ent.expires_date);
        return Number.isFinite(exp) && exp > now;
      };
      const hasDailyOracle = isEntActive(ents.heavens_daily_oracle);
      const hasFullFolio = hasDailyOracle || isEntActive(ents.heavens_full_folio) || isEntActive(ents.premium);
      const entitlement = {
        tier: hasDailyOracle ? 'daily_oracle' : (hasFullFolio ? 'full_folio' : 'free'),
        hasFullFolio,
        hasDailyOracle,
      };
      if (rcVerifyCache.size >= 250) rcVerifyCache.clear();
      rcVerifyCache.set(rcId, { entitlement, expiresAt: now + 5 * 60 * 1000 });
      return entitlement;
    } catch {
      return null;
    }
  }

  async function authorizeRequest({ authHeader, previewHeader, revenueCatAppUserId } = {}) {
    if (previewHeader && previewKey && timingSafeMatch(previewHeader, previewKey)) {
      return {
        authorized: true,
        isPreviewKey: true,
        user: null, // Preview key has no auth.users row; skips FK-bound DB persistence cleanly
        entitlement: { tier: 'daily_oracle', hasFullFolio: true, hasDailyOracle: true },
      };
    }

    const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
    if (!token && revenueCatAppUserId) {
      const rcEntitlement = await verifyRevenueCatGuestEntitlement(revenueCatAppUserId);
      if (rcEntitlement?.hasFullFolio) {
        return {
          authorized: true,
          isPreviewKey: false,
          isRevenueCatGuest: true,
          revenueCatAppUserId: String(revenueCatAppUserId).trim(),
          user: null,
          entitlement: rcEntitlement,
        };
      }
      const err = new Error('Pathfindr Pass is required for voiced Leda lessons.');
      err.status = 403;
      err.code = 'ENTITLEMENT_REQUIRED';
      throw err;
    }
    if (!token) {
      const err = new Error('Sign in to your account to generate personalized Leda narration.');
      err.status = 401;
      throw err;
    }

    const { data: userData, error: userErr } = await db.auth.getUser(token);
    if (userErr || !userData?.user) {
      const err = new Error('Invalid or expired session token. Please sign in again.');
      err.status = 401;
      throw err;
    }

    const user = userData.user;
    const { data: profile } = await db
      .from('users')
      .select('id, email, display_name, has_purchased, heavens_full_folio, heavens_daily_oracle_expires_at')
      .eq('id', user.id)
      .maybeSingle();

    const entitlement = computeEntitlementFromProfile(profile);
    return {
      authorized: true,
      isPreviewKey: false,
      user: { id: user.id, email: user.email, displayName: profile?.display_name || null },
      entitlement,
    };
  }

  function assertCanGenerate(authCtx, mode = 'daily_leda') {
    if (!enforcePaidEntitlement || authCtx?.isPreviewKey) return true;
    const ent = authCtx?.entitlement || { hasFullFolio: false, hasDailyOracle: false };
    const needsOracle = mode === 'daily_leda' || mode === 'monthly_leda';
    const allowed = needsOracle ? ent.hasDailyOracle : ent.hasFullFolio;
    if (!allowed) {
      const err = new Error(
        needsOracle
          ? 'Daily Oracle membership is required for live personalized Daily/Monthly Leda audio.'
          : 'Full Folio or Daily Oracle membership is required to generate personalized tours.'
      );
      err.status = 403;
      err.code = 'ENTITLEMENT_REQUIRED';
      throw err;
    }
    return true;
  }

  /**
   * Atomically reserve per-user daily call allowance and monthly spend cap via
   * `public.consume_heavens_ai_allowance(...)` BEFORE triggering cold Gemini API spend.
   * Fails CLOSED (503) if the RPC is missing or errors.
   */
  async function consumeAiAllowance({
    authCtx,
    endpoint = 'unknown',
    mode = 'unknown',
    units = 1,
    costMicrocents = 10000,
    dailyLimit = null,
    monthlyCapMicrocents = null,
  } = {}) {
    if (authCtx?.isPreviewKey) {
      return { allowed: true, bypassed: true, reason: 'preview_key' };
    }
    if (authCtx?.isRevenueCatGuest && authCtx?.revenueCatAppUserId) {
      const dayKey = `${authCtx.revenueCatAppUserId}:${new Date().toISOString().slice(0, 10)}`;
      const used = Number(rcGuestDailyUsage.get(dayKey) || 0);
      const guestDailyCap = 24;
      if (used + units > guestDailyCap) {
        const err = new Error('Daily Leda audio limit reached for today. Please try again tomorrow.');
        err.status = 429;
        err.code = 'AI_DAILY_LIMIT_EXCEEDED';
        throw err;
      }
      if (rcGuestDailyUsage.size >= 500) rcGuestDailyUsage.clear();
      rcGuestDailyUsage.set(dayKey, used + units);
      return { allowed: true, bypassed: false, reason: 'revenuecat_guest', remaining: guestDailyCap - (used + units) };
    }
    const userId = authCtx?.user?.id || null;
    if (!userId) {
      const err = new Error('Authentication required to consume Leda AI allowance.');
      err.status = 401;
      err.code = 'AUTH_REQUIRED';
      throw err;
    }

    const policy = resolveAiQuotaPolicy(authCtx?.entitlement?.tier, quotaLimitsByTier);
    const effDailyLimit = Number.isInteger(dailyLimit) && dailyLimit > 0 ? dailyLimit : policy.dailyLimit;
    const effMonthlyCap = Number.isInteger(monthlyCapMicrocents) && monthlyCapMicrocents > 0
      ? monthlyCapMicrocents
      : policy.monthlyCapMicrocents;
    const effUnits = Math.max(1, Math.min(20, Math.round(Number(units) || 1)));
    const effCost = Math.max(0, Math.round(Number(costMicrocents) || 0));

    let data = null;
    if (typeof consumeAiAllowanceImpl === 'function') {
      data = await consumeAiAllowanceImpl({
        userId,
        tier: policy.tier,
        endpoint: String(endpoint || 'unknown').slice(0, 64),
        mode: String(mode || 'unknown').slice(0, 64),
        units: effUnits,
        costMicrocents: effCost,
        dailyLimit: effDailyLimit,
        monthlyCapMicrocents: effMonthlyCap,
      });
    } else {
      if (typeof db?.rpc !== 'function') {
        const err = new Error('AI quota enforcement RPC is unavailable.');
        err.status = 503;
        err.code = 'AI_QUOTA_UNAVAILABLE';
        throw err;
      }
      const res = await db.rpc('consume_heavens_ai_allowance', {
        p_user_id: userId,
        p_endpoint: String(endpoint || 'unknown').slice(0, 64),
        p_mode: String(mode || 'unknown').slice(0, 64),
        p_units: effUnits,
        p_cost_microcents: effCost,
        p_daily_limit: effDailyLimit,
        p_monthly_cap_microcents: effMonthlyCap,
      });
      if (res?.error) {
        const err = new Error('AI quota verification service is currently unavailable.');
        err.status = 503;
        err.code = 'AI_QUOTA_UNAVAILABLE';
        throw err;
      }
      data = res?.data;
    }

    if (!data || typeof data !== 'object') {
      const err = new Error('Invalid response from AI quota enforcement service.');
      err.status = 503;
      err.code = 'AI_QUOTA_UNAVAILABLE';
      throw err;
    }

    if (data.allowed !== true) {
      if (data.reason === 'auth_required') {
        const err = new Error('Authentication required to consume Leda AI allowance.');
        err.status = 401;
        err.code = 'AUTH_REQUIRED';
        throw err;
      }
      throw buildQuotaExceededError(data);
    }

    return data;
  }

  async function lookupAudioCache({ cacheKey, scriptHash, voiceId = 'leda-v1', requireAlignedBeats = false }) {
    if (!isValidCacheKey(cacheKey)) return null;
    const { data, error } = await db
      .from('leda_audio_cache')
      .select('*')
      .eq('cache_key', cacheKey)
      .eq('script_hash', scriptHash)
      .eq('voice_id', voiceId)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();

    if (error || !data || !data.storage_path) return null;

    const aligned = Array.isArray(data.aligned_beats_json) ? data.aligned_beats_json : [];
    if (requireAlignedBeats) {
      const matched = aligned.filter((b) => b && b.matched).length;
      if (aligned.length === 0 || matched / aligned.length < 0.6) {
        // Prevent cache poisoning: an unaligned or failed-STT clip must NEVER satisfy an aligned request
        return null;
      }
    }

    const { data: signed, error: signErr } = await db.storage
      .from(bucket)
      .createSignedUrl(data.storage_path, SIGNED_URL_TTL_SEC);

    if (signErr || !signed?.signedUrl) return null;

    return {
      cacheHit: true,
      cacheKey: data.cache_key,
      storagePath: data.storage_path,
      audioUrl: signed.signedUrl,
      mimeType: data.mime_type || 'audio/wav',
      durationSec: Number(data.duration_sec) || null,
      wordTimings: Array.isArray(data.word_timings_json) ? data.word_timings_json : null,
      alignedBeats: aligned.length ? aligned : null,
      expiresAt: new Date(Date.now() + SIGNED_URL_TTL_SEC * 1000).toISOString(),
    };
  }

  async function storeAudioAndCache({
    cacheKey,
    scriptHash,
    voiceId = 'leda-v1',
    audioBuffer,
    mimeType = 'audio/wav',
    durationSec = null,
    wordTimings = null,
    alignedBeats = null,
  }) {
    if (!isValidCacheKey(cacheKey)) {
      const err = new Error('Invalid cacheKey for storage.');
      err.status = 400;
      throw err;
    }
    const ext = mimeType.includes('mpeg') || mimeType.includes('mp3') ? 'mp3' : 'wav';
    // Strictly anonymous ephemeral path including voiceId (matches composite PK, zero user UUIDs!)
    const storagePath = `ephemeral/${sanitizeStorageSegment(cacheKey)}/${sanitizeStorageSegment(voiceId)}/${scriptHash.slice(0, 16)}.${ext}`;

    const { error: uploadErr } = await db.storage
      .from(bucket)
      .upload(storagePath, audioBuffer, {
        contentType: mimeType,
        upsert: true,
        cacheControl: '3600',
      });

    if (uploadErr) {
      throw new Error(`Storage upload failed (${bucket}/${storagePath}): ${uploadErr.message}`);
    }

    const ttlHours = resolveTtlHours(cacheKey);
    const cacheExpiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();

    const { error: upsertErr } = await db.from('leda_audio_cache').upsert(
      {
        cache_key: cacheKey,
        script_hash: scriptHash,
        voice_id: voiceId,
        storage_path: storagePath,
        mime_type: mimeType,
        duration_sec: durationSec,
        byte_size: audioBuffer.length,
        word_timings_json: wordTimings || [],
        aligned_beats_json: alignedBeats || [],
        expires_at: cacheExpiresAt,
      },
      { onConflict: 'cache_key,script_hash,voice_id' }
    );
    if (upsertErr) {
      throw new Error(`Audio cache write failed: ${upsertErr.message}`);
    }

    const { data: signed, error: signErr } = await db.storage
      .from(bucket)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SEC);

    if (signErr || !signed?.signedUrl) {
      throw new Error(`Signed URL creation failed: ${signErr?.message || 'unknown'}`);
    }

    return {
      storagePath,
      audioUrl: signed.signedUrl,
      mimeType,
      expiresAt: new Date(Date.now() + SIGNED_URL_TTL_SEC * 1000).toISOString(),
    };
  }

  /**
   * Re-sign every stored `storagePath` inside `audio_clips_json` so 30-day
   * delivered guides always return fresh, valid 6-hour signed URLs on `GET`.
   */
  async function resignGuideAudioClips(clipsMap) {
    if (!clipsMap || typeof clipsMap !== 'object') return {};
    const fresh = {};
    const freshExpiry = new Date(Date.now() + SIGNED_URL_TTL_SEC * 1000).toISOString();
    for (const [clipId, meta] of Object.entries(clipsMap)) {
      if (!meta || typeof meta !== 'object') continue;
      if (meta.storagePath) {
        const { data: signed } = await db.storage
          .from(bucket)
          .createSignedUrl(meta.storagePath, SIGNED_URL_TTL_SEC);
        fresh[clipId] = {
          ...meta,
          audioUrl: signed?.signedUrl || meta.audioUrl || null,
          expiresAt: signed?.signedUrl ? freshExpiry : meta.expiresAt || null,
        };
      } else {
        fresh[clipId] = meta;
      }
    }
    return fresh;
  }

  async function savePersonalizedGuide({
    userId,
    chartSignature,
    mode,
    displayName,
    manifest,
    qaReport,
    audioClips = {},
    status = 'ready',
  }) {
    if (!userId) {
      const err = new Error('Signed-in user account is required to save a personalized guide.');
      err.status = 401;
      throw err;
    }
    if (!isValidChartSignature(chartSignature)) {
      const err = new Error('Invalid chartSignature.');
      err.status = 400;
      throw err;
    }
    const ttlHours = resolveTtlHours(mode);
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();

    // Strip ephemeral signed URLs before storing; persist canonical `storagePath` and re-sign on read
    const persistedClips = {};
    for (const [clipId, meta] of Object.entries(audioClips || {})) {
      persistedClips[clipId] = {
        storagePath: meta.storagePath || null,
        mimeType: meta.mimeType || 'audio/wav',
        durationSec: meta.durationSec || null,
      };
    }

    const row = {
      user_id: userId,
      chart_signature: chartSignature,
      mode,
      display_name: displayName || null,
      status,
      manifest_json: manifest,
      qa_report_json: qaReport,
      audio_clips_json: persistedClips,
      expires_at: expiresAt,
    };

    const { data, error } = await db
      .from('personalized_guides')
      .upsert(row, { onConflict: 'user_id,chart_signature,mode' })
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to persist personalized guide: ${error.message}`);
    }
    return data;
  }

  async function listPersonalizedGuides(userId) {
    if (!userId) return [];
    const { data, error } = await db
      .from('personalized_guides')
      .select('id, chart_signature, mode, display_name, status, manifest_json, qa_report_json, audio_clips_json, created_at, updated_at, expires_at')
      .eq('user_id', userId)
      .gt('expires_at', new Date().toISOString())
      .order('updated_at', { ascending: false })
      .limit(20);
    if (error) throw new Error(`Failed to list personalized guides: ${error.message}`);
    const rows = data || [];
    for (const r of rows) {
      r.audio_clips_json = await resignGuideAudioClips(r.audio_clips_json);
    }
    return rows;
  }

  async function deletePersonalizedGuide(userId, guideId) {
    if (!userId || !guideId) return false;
    const { data: existing } = await db
      .from('personalized_guides')
      .select('id, audio_clips_json')
      .eq('user_id', userId)
      .eq('id', guideId)
      .maybeSingle();
    if (!existing) return false;

    const { error } = await db
      .from('personalized_guides')
      .delete()
      .eq('user_id', userId)
      .eq('id', guideId);
    if (error) throw new Error(`Failed to delete personalized guide: ${error.message}`);
    return true;
  }

  /**
   * Purge expired audio blobs via the official Supabase Storage REST API
   * (called by scheduled server/cron worker; NEVER runs forbidden SQL DELETE on storage.objects).
   */
  async function purgeExpiredAudioBlobs() {
    const nowIso = new Date().toISOString();
    const { data: expired, error: queryErr } = await db
      .from('leda_audio_cache')
      .select('cache_key, script_hash, voice_id, storage_path')
      .lt('expires_at', nowIso)
      .limit(500);
    if (queryErr) {
      throw new Error(`Failed to query expired audio cache rows: ${queryErr.message}`);
    }
    const rows = expired || [];
    const paths = [...new Set(rows.map((r) => r.storage_path).filter(Boolean))];
    if (paths.length) {
      const { error: removeErr } = await db.storage.from(bucket).remove(paths);
      if (removeErr) {
        throw new Error(`Failed to purge expired Storage blobs: ${removeErr.message}`);
      }
      // Scope DB delete strictly to the exact Storage batch removed (never orphan >500 expired blobs!)
      const { error: delErr } = await db
        .from('leda_audio_cache')
        .delete()
        .in('storage_path', paths);
      if (delErr) {
        throw new Error(`Failed to delete expired audio cache metadata: ${delErr.message}`);
      }
    }
    return { purgedCount: paths.length };
  }

  return {
    authorizeRequest,
    assertCanGenerate,
    consumeAiAllowance,
    lookupAudioCache,
    storeAudioAndCache,
    savePersonalizedGuide,
    listPersonalizedGuides,
    deletePersonalizedGuide,
    purgeExpiredAudioBlobs,
  };
}

/**
 * In-memory delivery & cache store for deterministic unit/integration tests.
 */
function createMemoryDeliveryStore({
  usersByToken = {},
  previewKey = 'test-preview-key-1234567890',
  enforcePaidEntitlement = true,
  quotaLimitsByTier = null,
  consumeAiAllowanceImpl = null,
} = {}) {
  const audioCache = new Map();
  const blobs = new Map(); // storagePath -> { audioUrl, mimeType }
  const guides = new Map(); // id -> row
  const aiUsageLedger = [];

  async function authorizeRequest({ authHeader, previewHeader } = {}) {
    if (previewHeader && previewKey && timingSafeMatch(previewHeader, previewKey)) {
      return {
        authorized: true,
        isPreviewKey: true,
        user: null,
        entitlement: { tier: 'daily_oracle', hasFullFolio: true, hasDailyOracle: true },
      };
    }
    const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      const err = new Error('Authentication required.');
      err.status = 401;
      throw err;
    }
    const entry = usersByToken[token];
    if (!entry) {
      const err = new Error('Invalid or expired session token.');
      err.status = 401;
      throw err;
    }
    return {
      authorized: true,
      isPreviewKey: false,
      user: { id: entry.id, email: entry.email, displayName: entry.displayName || null },
      entitlement: computeEntitlementFromProfile(entry.profile),
    };
  }

  function assertCanGenerate(authCtx, mode = 'daily_leda') {
    if (!enforcePaidEntitlement || authCtx?.isPreviewKey) return true;
    const ent = authCtx?.entitlement || { hasFullFolio: false, hasDailyOracle: false };
    const needsOracle = mode === 'daily_leda' || mode === 'monthly_leda';
    const allowed = needsOracle ? ent.hasDailyOracle : ent.hasFullFolio;
    if (!allowed) {
      const err = new Error('Membership required for personalized Leda audio.');
      err.status = 403;
      err.code = 'ENTITLEMENT_REQUIRED';
      throw err;
    }
    return true;
  }

  async function consumeAiAllowance({
    authCtx,
    endpoint = 'unknown',
    mode = 'unknown',
    units = 1,
    costMicrocents = 10000,
    dailyLimit = null,
    monthlyCapMicrocents = null,
  } = {}) {
    if (authCtx?.isPreviewKey) {
      return { allowed: true, bypassed: true, reason: 'preview_key' };
    }
    if (authCtx?.isRevenueCatGuest && authCtx?.revenueCatAppUserId) {
      const dayKey = `${authCtx.revenueCatAppUserId}:${new Date().toISOString().slice(0, 10)}`;
      const used = Number(rcGuestDailyUsage.get(dayKey) || 0);
      const guestDailyCap = 24;
      if (used + units > guestDailyCap) {
        const err = new Error('Daily Leda audio limit reached for today. Please try again tomorrow.');
        err.status = 429;
        err.code = 'AI_DAILY_LIMIT_EXCEEDED';
        throw err;
      }
      if (rcGuestDailyUsage.size >= 500) rcGuestDailyUsage.clear();
      rcGuestDailyUsage.set(dayKey, used + units);
      return { allowed: true, bypassed: false, reason: 'revenuecat_guest', remaining: guestDailyCap - (used + units) };
    }
    const userId = authCtx?.user?.id || null;
    if (!userId) {
      const err = new Error('Authentication required to consume Leda AI allowance.');
      err.status = 401;
      err.code = 'AUTH_REQUIRED';
      throw err;
    }

    const policy = resolveAiQuotaPolicy(authCtx?.entitlement?.tier, quotaLimitsByTier);
    const effDailyLimit = Number.isInteger(dailyLimit) && dailyLimit > 0 ? dailyLimit : policy.dailyLimit;
    const effMonthlyCap = Number.isInteger(monthlyCapMicrocents) && monthlyCapMicrocents > 0
      ? monthlyCapMicrocents
      : policy.monthlyCapMicrocents;
    const effUnits = Math.max(1, Math.min(20, Math.round(Number(units) || 1)));
    const effCost = Math.max(0, Math.round(Number(costMicrocents) || 0));

    if (typeof consumeAiAllowanceImpl === 'function') {
      const data = await consumeAiAllowanceImpl({
        userId,
        tier: policy.tier,
        endpoint: String(endpoint || 'unknown').slice(0, 64),
        mode: String(mode || 'unknown').slice(0, 64),
        units: effUnits,
        costMicrocents: effCost,
        dailyLimit: effDailyLimit,
        monthlyCapMicrocents: effMonthlyCap,
      });
      if (!data || typeof data !== 'object') {
        const err = new Error('Invalid response from AI quota enforcement service.');
        err.status = 503;
        err.code = 'AI_QUOTA_UNAVAILABLE';
        throw err;
      }
      if (data.allowed !== true) {
        if (data.reason === 'auth_required') {
          const err = new Error('Authentication required to consume Leda AI allowance.');
          err.status = 401;
          err.code = 'AUTH_REQUIRED';
          throw err;
        }
        throw buildQuotaExceededError(data);
      }
      return data;
    }

    const now = new Date();
    const dayBucket = now.toISOString().slice(0, 10);
    const monthBucket = dayBucket.slice(0, 7);
    const nextDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();

    const dayUsed = aiUsageLedger
      .filter((r) => r.userId === userId && r.dayBucket === dayBucket)
      .reduce((acc, r) => acc + r.units, 0);

    if (dayUsed + effUnits > effDailyLimit) {
      throw buildQuotaExceededError({
        allowed: false,
        reason: 'daily_quota_exceeded',
        day_used: dayUsed,
        daily_limit: effDailyLimit,
        reset_at: nextDay,
      });
    }

    const monthCost = aiUsageLedger
      .filter((r) => r.userId === userId && r.monthBucket === monthBucket)
      .reduce((acc, r) => acc + r.costMicrocents, 0);

    if (monthCost + effCost > effMonthlyCap) {
      throw buildQuotaExceededError({
        allowed: false,
        reason: 'monthly_spend_cap_exceeded',
        month_cost_microcents: monthCost,
        monthly_cap_microcents: effMonthlyCap,
      });
    }

    aiUsageLedger.push({
      userId,
      tier: policy.tier,
      endpoint: String(endpoint || 'unknown').slice(0, 64),
      mode: String(mode || 'unknown').slice(0, 64),
      dayBucket,
      monthBucket,
      units: effUnits,
      costMicrocents: effCost,
      dailyLimit: effDailyLimit,
      monthlyCapMicrocents: effMonthlyCap,
      createdAt: now.toISOString(),
    });

    return {
      allowed: true,
      day_used: dayUsed + effUnits,
      daily_limit: effDailyLimit,
      month_cost_microcents: monthCost + effCost,
      monthly_cap_microcents: effMonthlyCap,
    };
  }

  async function lookupAudioCache({ cacheKey, scriptHash, voiceId = 'leda-v1', requireAlignedBeats = false }) {
    if (!isValidCacheKey(cacheKey)) return null;
    const hit = audioCache.get(`${cacheKey}|${scriptHash}|${voiceId}`);
    if (!hit) return null;
    if (requireAlignedBeats) {
      const aligned = Array.isArray(hit.alignedBeats) ? hit.alignedBeats : [];
      const matched = aligned.filter((b) => b && b.matched).length;
      if (aligned.length === 0 || matched / aligned.length < 0.6) {
        return null;
      }
    }
    return { ...hit, cacheHit: true };
  }

  async function storeAudioAndCache({
    cacheKey,
    scriptHash,
    voiceId = 'leda-v1',
    audioBuffer,
    mimeType = 'audio/wav',
    durationSec = null,
    wordTimings = null,
    alignedBeats = null,
  }) {
    if (!isValidCacheKey(cacheKey)) {
      const err = new Error('Invalid cacheKey for storage.');
      err.status = 400;
      throw err;
    }
    const storagePath = `ephemeral/${sanitizeStorageSegment(cacheKey)}/${sanitizeStorageSegment(voiceId)}/${scriptHash.slice(0, 16)}.wav`;
    const audioUrl = `data:${mimeType};base64,${audioBuffer.toString('base64')}`;
    const expiresAt = new Date(Date.now() + SIGNED_URL_TTL_SEC * 1000).toISOString();
    blobs.set(storagePath, { audioUrl, mimeType });
    const record = {
      cacheKey,
      storagePath,
      audioUrl,
      mimeType,
      durationSec,
      wordTimings,
      alignedBeats,
      expiresAt,
    };
    audioCache.set(`${cacheKey}|${scriptHash}|${voiceId}`, record);
    return record;
  }

  async function savePersonalizedGuide({
    userId,
    chartSignature,
    mode,
    displayName,
    manifest,
    qaReport,
    audioClips = {},
    status = 'ready',
  }) {
    if (!userId) {
      const err = new Error('Signed-in user account required.');
      err.status = 401;
      throw err;
    }
    if (!isValidChartSignature(chartSignature)) {
      const err = new Error('Invalid chartSignature.');
      err.status = 400;
      throw err;
    }
    const existing = [...guides.values()].find(
      (g) => g.user_id === userId && g.chart_signature === chartSignature && g.mode === mode
    );
    const id = existing ? existing.id : crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const persistedClips = {};
    for (const [clipId, meta] of Object.entries(audioClips || {})) {
      persistedClips[clipId] = {
        storagePath: meta.storagePath || null,
        mimeType: meta.mimeType || 'audio/wav',
        durationSec: meta.durationSec || null,
      };
    }
    const row = {
      id,
      user_id: userId,
      chart_signature: chartSignature,
      mode,
      display_name: displayName || null,
      status,
      manifest_json: manifest,
      qa_report_json: qaReport,
      audio_clips_json: persistedClips,
      created_at: existing ? existing.created_at : nowIso,
      updated_at: nowIso,
      expires_at: new Date(Date.now() + resolveTtlHours(mode) * 3600 * 1000).toISOString(),
    };
    guides.set(id, row);
    return row;
  }

  async function listPersonalizedGuides(userId) {
    const freshExpiry = new Date(Date.now() + SIGNED_URL_TTL_SEC * 1000).toISOString();
    return [...guides.values()]
      .filter((g) => g.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((row) => {
        const freshClips = {};
        for (const [cid, meta] of Object.entries(row.audio_clips_json || {})) {
          const blob = meta.storagePath ? blobs.get(meta.storagePath) : null;
          freshClips[cid] = {
            ...meta,
            audioUrl: blob?.audioUrl || null,
            expiresAt: blob ? freshExpiry : null,
          };
        }
        return { ...row, audio_clips_json: freshClips };
      });
  }

  async function deletePersonalizedGuide(userId, guideId) {
    const g = guides.get(guideId);
    if (!g || g.user_id !== userId) return false;
    guides.delete(guideId);
    return true;
  }

  return {
    authorizeRequest,
    assertCanGenerate,
    consumeAiAllowance,
    lookupAudioCache,
    storeAudioAndCache,
    savePersonalizedGuide,
    listPersonalizedGuides,
    deletePersonalizedGuide,
    purgeExpiredAudioBlobs: async () => ({ purgedCount: 0 }),
    _audioCache: audioCache,
    _guides: guides,
    _aiUsageLedger: aiUsageLedger,
  };
}

module.exports = {
  DEFAULT_BUCKET,
  SIGNED_URL_TTL_SEC,
  STRICT_CACHE_KEY_RE,
  STRICT_SIGNATURE_RE,
  DEFAULT_AI_QUOTA_BY_TIER,
  isValidCacheKey,
  isValidChartSignature,
  sanitizeStorageSegment,
  sha256Hex,
  resolveTtlHours,
  computeEntitlementFromProfile,
  resolveAiQuotaPolicy,
  estimateAiCostMicrocents,
  buildQuotaExceededError,
  createSingleFlightCoalescer,
  defaultSingleFlight,
  createSupabaseDeliveryStore,
  createMemoryDeliveryStore,
};
