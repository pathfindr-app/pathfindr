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
  DEFAULT_TTS_TIMEOUT_MS,
  DEFAULT_STT_TIMEOUT_MS,
  MAX_STEP_SYNTH_BUDGET_MS,
  synthesizeLedaSpeech,
  transcribeWordTimings,
  polishPersonalizedScript,
  hasVerifiableChartFacts,
  validateScriptAgainstChartFacts,
} = require('../heavens/server/gemini-audio.cjs');
const { alignBeatsToWordTimings } = require('../heavens/server/beat-aligner.cjs');
const {
  isValidCacheKey,
  sha256Hex,
  estimateAiCostMicrocents,
  createSingleFlightCoalescer,
  createSupabaseDeliveryStore,
} = require('../heavens/server/guide-delivery-store.cjs');

const MAX_SCRIPT_CHARS = 2400;
const MAX_BODY_BYTES = 120000;

const ALLOWED_NARRATION_MODES = Object.freeze(new Set([
  'daily_leda',
  'monthly_leda',
  'personal_chart_and_app_tour',
  'first_sky_interactive',
  'houses_vs_constellations',
  'natal_intro',
]));

const FOLIO_TOUR_MODES = Object.freeze(new Set([
  'personal_chart_and_app_tour',
  'first_sky_interactive',
  'houses_vs_constellations',
  'natal_intro',
]));

const MODE_CLIP_ID_PATTERNS = Object.freeze({
  daily_leda: /^daily_leda_[1-4]$/,
  monthly_leda: /^monthly_leda_[1-4]$/,
  natal_intro: /^natal_intro_[1-3]$/,
  first_sky_interactive: /^fs_ch[1-5]$/,
  houses_vs_constellations: /^hvc_m1_[1-3]$/,
  personal_chart_and_app_tour: /^personal_m[1-7]_[1-5]$/,
});

const FOLIO_MAX_SCRIPT_CHARS_BY_MODE = Object.freeze({
  natal_intro: 900,
  first_sky_interactive: 1300,
  houses_vs_constellations: 1900,
  personal_chart_and_app_tour: 1900,
});

function stableStringify(val) {
  if (val === null || val === undefined) return 'null';
  if (typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableStringify).join(',')}]`;
  const keys = Object.keys(val).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(val[k])}`).join(',')}}`;
}

// Detects Daily/Monthly Oracle brief payloads smuggled under a Full Folio tour cacheKey
const ORACLE_BRIEF_SMUGGLING_RE = new RegExp([
  '\\b(?:daily|monthly)\\s+(?:leda|oracle|brief|horoscope)\\b',
  '\\bmonthly\\s+leda\\s+outlook\\b',
  '\\b30-day\\s+monthly\\s+leda\\b',
  'welcome\\s+back\\s+to\\s+your\\s+sky\\s+for\\b',
  'your\\s+day\\s+comes\\s+into\\s+focus',
  'today[\\u2019\']s\\s+tightest\\s+live\\s+alignment',
  'right\\s+underneath\\s+your\\s+main\\s+transit',
  'coloring\\s+today[\\u2019\']s\\s+pace',
  'bringing\\s+your\\s+whole\\s+sky\\s+together\\s+for\\b',
  'check\\s+back\\s+tomorrow\\b',
  'over\\s+the\\s+next\\s+month\\b',
  'standout\\s+personal\\s+transit\\s+of\\s+the\\s+month',
  'jump\\s+your\\s+(?:live\\s+)?star\\s+map\\s+forward\\s+to\\b',
  'watch\\s+[a-z]+\\s+station\\s+retrograde',
  'month[\\u2019\']s\\s+headline\\s+(?:new|full)\\s+moon',
  'resets\\s+the\\s+monthly\\s+slate',
  'keep\\s+these\\s+dates\\s+in\\s+your\\s+pocket',
].join('|'), 'i');

const NATAL_INTRO_FORBIDDEN_RE = /\b(?:30-day|monthly\s+outlook|daily\s+reading)\b/i;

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

function parseStrictCacheKey(cacheKey) {
  const parts = String(cacheKey || '').split(':');
  if (parts.length !== 4) return null;
  const [signature, bucket, mode, clipId] = parts;
  if (!ALLOWED_NARRATION_MODES.has(mode)) return null;
  return { signature, bucket, mode, clipId };
}

function assertValidFolioTourRequest({ authCtx, parsedKey, explicitMode, clipId, rawScript, beatAnchors, wantPolish }) {
  if (explicitMode && explicitMode !== parsedKey.mode) {
    const err = new Error('Requested narration mode does not match cacheKey mode.');
    err.status = 403;
    err.code = 'TIER_ESCALATION_BLOCKED';
    throw err;
  }

  const hasDailyOracle = Boolean(authCtx?.isPreviewKey || authCtx?.entitlement?.hasDailyOracle);
  if (wantPolish && !hasDailyOracle) {
    const err = new Error('Daily Oracle membership is required for AI narration polish.');
    err.status = 403;
    err.code = 'POLISH_TIER_REQUIRED';
    throw err;
  }

  if (hasDailyOracle) return;

  if (!FOLIO_TOUR_MODES.has(parsedKey.mode)) {
    const err = new Error('Daily Oracle membership is required for live personalized Daily/Monthly Leda audio.');
    err.status = 403;
    err.code = 'ENTITLEMENT_REQUIRED';
    throw err;
  }

  if (clipId !== parsedKey.clipId) {
    const err = new Error('Requested clipId does not match cacheKey clip identifier.');
    err.status = 403;
    err.code = 'TIER_ESCALATION_BLOCKED';
    throw err;
  }

  const clipPattern = MODE_CLIP_ID_PATTERNS[parsedKey.mode];
  if (!clipPattern || !clipPattern.test(parsedKey.clipId)) {
    const err = new Error(`Invalid clipId "${parsedKey.clipId}" for Full Folio mode "${parsedKey.mode}".`);
    err.status = 403;
    err.code = 'TIER_ESCALATION_BLOCKED';
    throw err;
  }

  const maxChars = FOLIO_MAX_SCRIPT_CHARS_BY_MODE[parsedKey.mode] || MAX_SCRIPT_CHARS;
  if (rawScript.length > maxChars) {
    const err = new Error(`Script exceeds ${maxChars} character limit for Full Folio mode "${parsedKey.mode}".`);
    err.status = 403;
    err.code = 'TIER_ESCALATION_BLOCKED';
    throw err;
  }

  const anchorText = (Array.isArray(beatAnchors) ? beatAnchors : [])
    .map((b) => String(b?.anchorPhrase || ''))
    .join(' ');
  const combined = `${rawScript}\n${anchorText}`;
  if (
    ORACLE_BRIEF_SMUGGLING_RE.test(combined) ||
    (parsedKey.mode === 'natal_intro' && NATAL_INTRO_FORBIDDEN_RE.test(combined))
  ) {
    const err = new Error('Daily or Monthly Oracle brief narration requires a Daily Oracle membership.');
    err.status = 403;
    err.code = 'TIER_ESCALATION_BLOCKED';
    throw err;
  }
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
  const singleFlight = deps.singleFlight || createSingleFlightCoalescer();
  const polishedScriptCache = new Map();
  const rememberPolishedScript = (key, text) => {
    if (!key || typeof text !== 'string' || !text.trim()) return;
    if (polishedScriptCache.size >= 512) {
      const oldestKey = polishedScriptCache.keys().next().value;
      if (oldestKey !== undefined) polishedScriptCache.delete(oldestKey);
    }
    polishedScriptCache.set(key, text);
  };
  const synthBudgetMs = Number.isFinite(Number(deps.synthBudgetMs))
    ? Math.max(5000, Math.min(MAX_STEP_SYNTH_BUDGET_MS, Number(deps.synthBudgetMs)))
    : MAX_STEP_SYNTH_BUDGET_MS;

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
    const voiceId = String(body.voiceId || 'leda-v1').trim();
    const alignBeats = body.alignBeats !== false;
    const beatAnchors = Array.isArray(body.beatAnchors) ? body.beatAnchors.slice(0, 16) : [];
    const wantPolish = Boolean(body.polish);
    const explicitMode = body.mode != null && String(body.mode).trim() !== ''
      ? String(body.mode).trim()
      : null;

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
    const parsedKey = parseStrictCacheKey(cacheKey);
    if (!parsedKey) {
      return reply(400, {
        ok: false,
        code: 'INVALID_CACHE_KEY_MODE',
        error: 'Unsupported narration mode in cacheKey.',
      });
    }
    if (explicitMode && !ALLOWED_NARRATION_MODES.has(explicitMode)) {
      return reply(400, {
        ok: false,
        code: 'INVALID_MODE',
        error: `Unsupported narration mode "${explicitMode}".`,
      });
    }
    const clipId = body.clipId != null && String(body.clipId).trim() !== ''
      ? String(body.clipId).trim().slice(0, 64)
      : parsedKey.clipId;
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
      const resolvedMode = parsedKey.mode;
      store.assertCanGenerate(authCtx, resolvedMode);
      assertValidFolioTourRequest({
        authCtx,
        parsedKey,
        explicitMode,
        clipId,
        rawScript,
        beatAnchors,
        wantPolish,
      });

      const consumeAllowanceFn = deps.consumeAiAllowance || (
        typeof store.consumeAiAllowance === 'function' ? store.consumeAiAllowance : null
      );
      if (!consumeAllowanceFn && !authCtx?.isPreviewKey) {
        const err = new Error('AI quota verification service is currently unavailable.');
        err.status = 503;
        err.code = 'AI_QUOTA_UNAVAILABLE';
        throw err;
      }

      const requireAlignedBeats = Boolean(alignBeats && beatAnchors.length > 0);
      const rawScriptHash = sha256Hex(`${LOCKED_VOICE_NAME}\n${LOCKED_LEDA_STYLE}\n${rawScript}`);
      const allowPolish = Boolean(
        wantPolish && (
          authCtx?.isPreviewKey ||
          (authCtx?.entitlement?.hasDailyOracle && process.env.HEAVENS_ENABLE_PUBLIC_POLISH === 'true')
        )
      );
      const hasChartFacts = hasVerifiableChartFacts(body.chartFacts);
      const isAstroOrPersonalized = Boolean(
        ALLOWED_NARRATION_MODES.has(resolvedMode) ||
        /\b(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Rising|Ascendant|Midheaven|House\s+\d+|Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces|retrograde|conjunction|sextile|square|trine|opposition)\b/i.test(rawScript)
      );
      const canRunPolish = Boolean(allowPolish && (hasChartFacts || !isAstroOrPersonalized));
      const polishContextFingerprint = canRunPolish
        ? stableStringify({
            cacheKey,
            mode: resolvedMode,
            clipId,
            chartFacts: hasChartFacts ? body.chartFacts : null,
            anchors: beatAnchors.map((b) => String(b?.anchorPhrase || '')),
          })
        : '';
      const polishInputHash = canRunPolish
        ? sha256Hex(`${LOCKED_VOICE_NAME}\n${LOCKED_LEDA_STYLE}\npolish:v2\n${polishContextFingerprint}\n${rawScript}`)
        : null;
      const polishScriptCacheKey = polishInputHash ? `${cacheKey}|${polishInputHash}|${voiceId}` : null;

      // 1. Check ephemeral zero-PII audio cache BEFORE running/billing polish or cold TTS
      if (canRunPolish && polishInputHash) {
        const polishedInputCached = await store.lookupAudioCache({
          cacheKey,
          scriptHash: polishInputHash,
          voiceId,
          requireAlignedBeats,
        });
        if (polishedInputCached) {
          const cachedPolishedScript =
            (typeof polishedInputCached.finalScript === 'string' && polishedInputCached.finalScript.trim()) ||
            (polishScriptCacheKey ? polishedScriptCache.get(polishScriptCacheKey) : null) ||
            rawScript;
          return reply(200, {
            ok: true,
            mode: 'voiced_instrument',
            cacheHit: true,
            coalesced: false,
            cacheKey: polishedInputCached.cacheKey,
            clipId,
            voice: LOCKED_VOICE_NAME,
            polished: true,
            finalScript: cachedPolishedScript,
            audioUrl: polishedInputCached.audioUrl,
            mimeType: polishedInputCached.mimeType,
            durationSec: polishedInputCached.durationSec,
            wordTimings: polishedInputCached.wordTimings,
            alignedBeats: polishedInputCached.alignedBeats,
            expiresAt: polishedInputCached.expiresAt,
          });
        }
      }

      if (!canRunPolish) {
        const rawCached = await store.lookupAudioCache({
          cacheKey,
          scriptHash: rawScriptHash,
          voiceId,
          requireAlignedBeats,
        });
        if (rawCached) {
          return reply(200, {
            ok: true,
            mode: 'voiced_instrument',
            cacheHit: true,
            coalesced: false,
            cacheKey: rawCached.cacheKey,
            clipId,
            voice: LOCKED_VOICE_NAME,
            polished: false,
            finalScript: rawScript,
            audioUrl: rawCached.audioUrl,
            mimeType: rawCached.mimeType,
            durationSec: rawCached.durationSec,
            wordTimings: rawCached.wordTimings,
            alignedBeats: rawCached.alignedBeats,
            expiresAt: rawCached.expiresAt,
          });
        }
      }

      // Optional fact-locked warm conversational polish via Gemini 4 Hydrogen
      // Strictly restricted to owner preview key or Daily Oracle tier with explicit server opt-in.
      // Fail-closed: NEVER pass unverified AI rewrite when verifiable chartFacts are missing on a personalized/astrological script!
      // Only consumes polish allowance if polish actually runs, succeeds, and passes QA fact-lock.
      let finalScript = rawScript;
      let polishMeta = { polished: false, reason: 'disabled' };
      if (allowPolish) {
        if (!hasChartFacts && isAstroOrPersonalized) {
          // Close QA bypass: skip AI rewrite and return deterministic canonical script directly!
          finalScript = rawScript;
          polishMeta = { polished: false, reason: 'missing_chart_facts_skipped' };
        } else {
          const anchorPhraseList = beatAnchors.map((b) => b.anchorPhrase).filter(Boolean);
          polishMeta = await polishFn({
            script: rawScript,
            chartFacts: hasChartFacts ? body.chartFacts : null,
            anchorPhrases: anchorPhraseList,
            apiKey: deps.apiKey,
            fetchImpl: deps.fetchImpl,
          });
          const candidateScript = String(polishMeta?.script || '').trim() || rawScript;
          if (polishMeta?.polished && candidateScript !== rawScript) {
            const qaCheck = validateScriptAgainstChartFacts(candidateScript, {
              original: rawScript,
              chartFacts: hasChartFacts ? body.chartFacts : null,
              anchorPhrases: anchorPhraseList,
              checkLengthDrift: true,
            });
            if (!qaCheck.ok) {
              finalScript = rawScript;
              polishMeta = { polished: false, reason: `qa_fact_lock_reverted:${qaCheck.reason}` };
            } else {
              finalScript = candidateScript;
            }
          } else {
            finalScript = rawScript;
            polishMeta = { polished: false, reason: polishMeta?.reason || 'unmodified' };
          }

          if (polishMeta.polished && !authCtx?.isPreviewKey && consumeAllowanceFn) {
            await consumeAllowanceFn({
              authCtx,
              endpoint: 'heavens-leda-narration',
              mode: `${resolvedMode}_polish`,
              units: 1,
              costMicrocents: 5000,
            });
          }
        }
      }

      const scriptHash = finalScript === rawScript
        ? rawScriptHash
        : sha256Hex(`${LOCKED_VOICE_NAME}\n${LOCKED_LEDA_STYLE}\n${finalScript}`);
      const flightKey = `${cacheKey}|${polishInputHash || scriptHash}|${voiceId}|${requireAlignedBeats ? 'aligned' : 'raw'}`;

      // Check cache for finalScriptHash (handles both polished output hits and fallback to rawScriptHash when polish reverted)
      if (allowPolish) {
        const postPolishCached = await store.lookupAudioCache({
          cacheKey,
          scriptHash,
          voiceId,
          requireAlignedBeats,
        });
        if (postPolishCached) {
          return reply(200, {
            ok: true,
            mode: 'voiced_instrument',
            cacheHit: true,
            coalesced: false,
            cacheKey: postPolishCached.cacheKey,
            clipId,
            voice: LOCKED_VOICE_NAME,
            polished: polishMeta.polished,
            finalScript,
            audioUrl: postPolishCached.audioUrl,
            mimeType: postPolishCached.mimeType,
            durationSec: postPolishCached.durationSec,
            wordTimings: postPolishCached.wordTimings,
            alignedBeats: postPolishCached.alignedBeats,
            expiresAt: postPolishCached.expiresAt,
          });
        }
      }

      // 2. Single-flight coalesce concurrent cold synthesis for the exact same key (<45s budget)
      const { value: synthResult, coalesced } = await singleFlight.run(flightKey, async () => {
        // Re-check cache once inside single-flight in case a sibling finished milliseconds earlier
        const lateHit = await store.lookupAudioCache({
          cacheKey,
          scriptHash,
          voiceId,
          requireAlignedBeats,
        });
        if (lateHit) {
          return {
            cacheHit: true,
            audioUrl: lateHit.audioUrl,
            mimeType: lateHit.mimeType,
            durationSec: lateHit.durationSec,
            wordTimings: lateHit.wordTimings,
            alignedBeats: lateHit.alignedBeats,
            alignmentStats: null,
            expiresAt: lateHit.expiresAt,
          };
        }

        // Enforce per-user daily call limit & monthly spend cap BEFORE cold Gemini TTS/STT spend
        if (consumeAllowanceFn) {
          await consumeAllowanceFn({
            authCtx,
            endpoint: 'heavens-leda-narration',
            mode: resolvedMode,
            units: 1,
            costMicrocents: estimateAiCostMicrocents({
              scriptChars: finalScript.length,
              alignBeats,
              polish: false,
            }),
          });
        }

        const tStart = Date.now();
        const ttsTimeoutMs = Math.min(DEFAULT_TTS_TIMEOUT_MS, Math.max(8000, synthBudgetMs - 14000));
        const synth = await synthFn({
          script: finalScript,
          voice: LOCKED_VOICE_NAME,
          style: LOCKED_LEDA_STYLE,
          timeoutMs: ttsTimeoutMs,
          apiKey: deps.apiKey,
          fetchImpl: deps.fetchImpl,
        });

        // 3. Extract verbatim word-level timestamps & align beats with -0.30s anticipation lead
        let wordTimings = [];
        let alignedBeats = null;
        let alignmentStats = null;
        if (alignBeats) {
          const remainingMs = synthBudgetMs - (Date.now() - tStart);
          const sttTimeoutMs = Math.min(DEFAULT_STT_TIMEOUT_MS, remainingMs - 2000);
          if (sttTimeoutMs >= 3000) {
            try {
              const stt = await transcribeFn({
                audioBuffer: synth.audioBuffer,
                mimeType: synth.mimeType,
                timeoutMs: sttTimeoutMs,
                apiKey: deps.apiKey,
                fetchImpl: deps.fetchImpl,
              });
              wordTimings = stt.wordTimings || [];
            } catch {
              wordTimings = [];
            }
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
        // Guard T3-B1: when beatAnchors were requested and alignmentRatio < 0.6,
        // skip persistent Storage upload & DB cache write (zero orphaned WAV blobs or
        // unusable cache rows), while still returning the audio cleanly for playback!
        const alignmentHealthy =
          !requireAlignedBeats || !alignmentStats || alignmentStats.alignmentRatio >= 0.6;
        if (alignmentHealthy) {
          const delivery = await store.storeAudioAndCache({
            cacheKey,
            scriptHash,
            voiceId,
            audioBuffer: synth.audioBuffer,
            mimeType: synth.mimeType,
            durationSec: finalDurationSec,
            wordTimings,
            alignedBeats,
          });
          // Also index polished audio under polishInputHash so replays with allowPolish===true
          // hit cache on first lookup with ZERO Gemini polish/TTS/STT calls and exact polished finalScript!
          if (allowPolish && polishMeta.polished && polishInputHash && polishInputHash !== scriptHash) {
            if (polishScriptCacheKey) {
              rememberPolishedScript(polishScriptCacheKey, finalScript);
            }
            try {
              await store.storeAudioAndCache({
                cacheKey,
                scriptHash: polishInputHash,
                voiceId,
                audioBuffer: synth.audioBuffer,
                mimeType: synth.mimeType,
                durationSec: finalDurationSec,
                wordTimings,
                alignedBeats,
                finalScript,
              });
            } catch {
              // Secondary index write failure must never fail primary audio delivery
            }
          }

          return {
            cacheHit: false,
            cacheSkipped: false,
            audioUrl: delivery.audioUrl,
            mimeType: delivery.mimeType,
            durationSec: finalDurationSec,
            wordTimings,
            alignedBeats,
            alignmentStats,
            expiresAt: delivery.expiresAt,
          };
        }

        const inlineAudioUrl = `data:${synth.mimeType || 'audio/wav'};base64,${synth.audioBuffer.toString('base64')}`;
        return {
          cacheHit: false,
          cacheSkipped: true,
          audioUrl: inlineAudioUrl,
          mimeType: synth.mimeType || 'audio/wav',
          durationSec: finalDurationSec,
          wordTimings,
          alignedBeats,
          alignmentStats,
          expiresAt: null,
        };
      });

      return reply(200, {
        ok: true,
        mode: 'voiced_instrument',
        cacheHit: Boolean(synthResult.cacheHit),
        cacheSkipped: Boolean(synthResult.cacheSkipped),
        coalesced: Boolean(coalesced),
        cacheKey,
        clipId,
        voice: LOCKED_VOICE_NAME,
        polished: polishMeta.polished,
        finalScript,
        audioUrl: synthResult.audioUrl,
        mimeType: synthResult.mimeType,
        durationSec: synthResult.durationSec,
        wordTimings: synthResult.wordTimings,
        alignedBeats: synthResult.alignedBeats,
        alignmentStats: synthResult.alignmentStats,
        expiresAt: synthResult.expiresAt,
      });
    } catch (err) {
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      if (status === 429 && err?.code === 'QUOTA_EXCEEDED') {
        return reply(429, {
          ok: false,
          mode: 'captioned_instrument',
          error: 'QUOTA_EXCEEDED',
          code: 'QUOTA_EXCEEDED',
          message: err.message,
          reason: err.quota?.reason || 'daily_quota_exceeded',
          dayUsed: err.quota?.dayUsed ?? null,
          dailyLimit: err.quota?.dailyLimit ?? null,
          resetAt: err.quota?.resetAt ?? null,
          monthCostMicrocents: err.quota?.monthCostMicrocents ?? null,
          monthlyCapMicrocents: err.quota?.monthlyCapMicrocents ?? null,
        });
      }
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
