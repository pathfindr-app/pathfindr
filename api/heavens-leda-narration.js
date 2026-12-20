'use strict';
/**
 * Vercel Serverless API — POST /api/heavens-leda-narration
 * ========================================================
 * Synthesizes personalized studio narration using the locked Leda voice
 * (`gemini-3.8-flash-tts`), extracts verbatim word-level timestamps via
 * `gemini-transcribe-1`, aligns every Guided Instrument beat with -0.30s
 * anticipation lead, caches ephemerally by zero-PII `(cacheKey, scriptHash, voiceId)`,
 * and returns a signed audio URL + aligned beats to Web, iOS, and Android apps.
 *
 * Security Posture:
 *   - Fails CLOSED with 503 if Supabase store is not configured (never spends
 *     Gemini API credits unauthenticated).
 *   - Enforces paid entitlement by default (`HEAVENS_ENFORCE_PAID_LEDA !== 'false'`).
 */

const {
  LOCKED_VOICE_NAME,
  LOCKED_LEDA_STYLE,
  synthesizeLedaSpeech,
  transcribeWordTimings,
  polishPersonalizedScript,
} = require('../heavens/server/gemini-audio.cjs');
const { alignBeatsToWordTimings } = require('../heavens/server/beat-aligner.cjs');
const {
  isValidCacheKey,
  sha256Hex,
  createSupabaseDeliveryStore,
} = require('../heavens/server/guide-delivery-store.cjs');

const MAX_SCRIPT_CHARS = 2400;
const MAX_BODY_BYTES = 120000;

function getAllowedOrigins() {
  const defaults = [
    'https://www.pathfindr.world',
    'https://pathfindr.world',
    'capacitor://localhost',
    'https://localhost',
    'http://localhost',
    'http://127.0.0.1',
  ];
  const extra = String(process.env.HEAVENS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...defaults, ...extra];
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  const allowed = getAllowedOrigins();
  if (allowed.includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  return false;
}

function applyCors(req, res) {
  const origin = req.headers?.origin || '';
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Heavens-Preview-Key');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function inferModeFromCacheKey(cacheKey) {
  const s = String(cacheKey || '').toLowerCase();
  if (s.includes('daily_leda')) return 'daily_leda';
  if (s.includes('monthly_leda')) return 'monthly_leda';
  if (s.includes('personal_chart_and_app_tour')) return 'personal_chart_and_app_tour';
  if (s.includes('first_sky_interactive')) return 'first_sky_interactive';
  if (s.includes('natal_intro')) return 'natal_intro';
  return 'daily_leda';
}

let cachedDefaultStore = null;
function getDefaultStore() {
  if (cachedDefaultStore) return cachedDefaultStore;
  const url = process.env.HEAVENS_SUPABASE_URL;
  const key = process.env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  cachedDefaultStore = createSupabaseDeliveryStore({ db });
  return cachedDefaultStore;
}

function createNarrationHandler(deps = {}) {
  const synthFn = deps.synthesizeLedaSpeech || synthesizeLedaSpeech;
  const transcribeFn = deps.transcribeWordTimings || transcribeWordTimings;
  const polishFn = deps.polishPersonalizedScript || polishPersonalizedScript;
  const resolveStore = deps.getStore || getDefaultStore;

  return async function heavensLedaNarrationHandler(req, res) {
    applyCors(req, res);
    const reply = (status, data) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== 'POST') {
      return reply(405, { ok: false, error: 'Method not allowed. Use POST.' });
    }
    if (req.headers?.origin && !isOriginAllowed(req.headers.origin)) {
      return reply(403, { ok: false, error: 'Origin not allowed.' });
    }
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
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
      return reply(413, { ok: false, error: 'Request payload too large.' });
    }

    const rawScript = String(body.script || '').trim();
    const cacheKey = String(body.cacheKey || '').trim();
    const clipId = String(body.clipId || 'clip').trim().slice(0, 64);
    const voiceId = String(body.voiceId || 'leda-v1').trim();
    const alignBeats = body.alignBeats !== false;
    const beatAnchors = Array.isArray(body.beatAnchors) ? body.beatAnchors.slice(0, 16) : [];
    const wantPolish = Boolean(body.polish);

    if (!rawScript) {
      return reply(400, { ok: false, error: 'Missing required narration script.' });
    }
    if (rawScript.length > MAX_SCRIPT_CHARS) {
      return reply(400, { ok: false, error: `Script exceeds ${MAX_SCRIPT_CHARS} character limit.` });
    }
    if (!isValidCacheKey(cacheKey)) {
      return reply(400, {
        ok: false,
        error: 'Invalid anonymous cacheKey format (expected leda_<hex>:<bucket>:<mode>:<clipId>).',
      });
    }
    if (voiceId !== 'leda-v1') {
      return reply(400, { ok: false, error: 'Voice is locked to leda-v1 (Leda).' });
    }

    // FAIL CLOSED: never spend Gemini API credits when auth/entitlement store is unconfigured
    const store = resolveStore();
    if (!store) {
      return reply(503, {
        ok: false,
        mode: 'captioned_instrument',
        code: 'HEAVENS_DB_NOT_CONFIGURED',
        error: 'Map of the Heavens narration service is not configured on this environment.',
      });
    }

    try {
      const authCtx = await store.authorizeRequest({
        authHeader: req.headers?.authorization,
        previewHeader: req.headers?.['x-heavens-preview-key'],
      });
      store.assertCanGenerate(authCtx, inferModeFromCacheKey(cacheKey));

      // Optional fact-locked warm conversational polish via Gemini 4 Hydrogen
      let finalScript = rawScript;
      let polishMeta = { polished: false, reason: 'disabled' };
      if (wantPolish) {
        polishMeta = await polishFn({
          script: rawScript,
          chartFacts: body.chartFacts || null,
          anchorPhrases: beatAnchors.map((b) => b.anchorPhrase).filter(Boolean),
          apiKey: deps.apiKey,
          fetchImpl: deps.fetchImpl,
        });
        finalScript = polishMeta.script || rawScript;
      }

      const scriptHash = sha256Hex(`${LOCKED_VOICE_NAME}\n${LOCKED_LEDA_STYLE}\n${finalScript}`);
      const requireAlignedBeats = Boolean(alignBeats && beatAnchors.length > 0);

      // 1. Check ephemeral zero-PII audio cache (prevents unaligned cache poisoning)
      const cached = await store.lookupAudioCache({
        cacheKey,
        scriptHash,
        voiceId,
        requireAlignedBeats,
      });
      if (cached) {
        return reply(200, {
          ok: true,
          mode: 'voiced_instrument',
          cacheHit: true,
          cacheKey: cached.cacheKey,
          clipId,
          voice: LOCKED_VOICE_NAME,
          audioUrl: cached.audioUrl,
          mimeType: cached.mimeType,
          durationSec: cached.durationSec,
          wordTimings: cached.wordTimings,
          alignedBeats: cached.alignedBeats,
          expiresAt: cached.expiresAt,
        });
      }

      // 2. Synthesize studio narration via Gemini 3.8 Flash TTS (`Leda`)
      const synth = await synthFn({
        script: finalScript,
        voice: LOCKED_VOICE_NAME,
        style: LOCKED_LEDA_STYLE,
        apiKey: deps.apiKey,
        fetchImpl: deps.fetchImpl,
      });

      // 3. Extract verbatim word-level timestamps & align beats with -0.30s anticipation lead
      let wordTimings = [];
      let alignedBeats = null;
      let alignmentStats = null;
      if (alignBeats) {
        try {
          const stt = await transcribeFn({
            audioBuffer: synth.audioBuffer,
            mimeType: synth.mimeType,
            apiKey: deps.apiKey,
            fetchImpl: deps.fetchImpl,
          });
          wordTimings = stt.wordTimings || [];
        } catch {
          wordTimings = [];
        }
        if (beatAnchors.length > 0) {
          const aligned = alignBeatsToWordTimings({
            beatAnchors,
            wordTimings,
            durationSec: synth.durationSec || 0,
          });
          alignedBeats = aligned.alignedBeats;
          alignmentStats = {
            matchedBeats: aligned.matchedBeats,
            totalBeats: aligned.totalBeats,
            alignmentRatio: aligned.alignmentRatio,
          };
        }
      }

      const finalDurationSec =
        synth.durationSec ||
        (wordTimings.length ? Number((wordTimings[wordTimings.length - 1].endSec + 0.35).toFixed(2)) : null);

      // 4. Upload to anonymous ephemeral Storage path & return fresh signed URL
      // Guard T3-B1: never persist 0%-matched/failed alignment into cache when beatAnchors were requested!
      const cacheableAlignedBeats =
        alignmentStats && alignmentStats.alignmentRatio < 0.6 ? [] : alignedBeats;
      const delivery = await store.storeAudioAndCache({
        cacheKey,
        scriptHash,
        voiceId,
        audioBuffer: synth.audioBuffer,
        mimeType: synth.mimeType,
        durationSec: finalDurationSec,
        wordTimings,
        alignedBeats: cacheableAlignedBeats,
      });

      return reply(200, {
        ok: true,
        mode: 'voiced_instrument',
        cacheHit: false,
        cacheKey,
        clipId,
        voice: LOCKED_VOICE_NAME,
        polished: polishMeta.polished,
        audioUrl: delivery.audioUrl,
        mimeType: delivery.mimeType,
        durationSec: finalDurationSec,
        wordTimings,
        alignedBeats,
        alignmentStats,
        expiresAt: delivery.expiresAt,
      });
    } catch (err) {
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      return reply(status, {
        ok: false,
        mode: 'captioned_instrument',
        code: err?.code || 'NARRATION_FAILED',
        error: err?.status ? err.message : 'Unable to generate narration right now. Captioned instrument mode remains active.',
      });
    }
  };
}

const handler = createNarrationHandler();
module.exports = handler;
module.exports.createNarrationHandler = createNarrationHandler;
