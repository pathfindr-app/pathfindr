'use strict';
/**
 * Vercel Serverless API — GET / POST / DELETE /api/heavens-personal-guide
 * =======================================================================
 * Full account-level Personalized Chart & App Guided Tour delivery API:
 *   - `GET`    — List all personalized guides delivered to the signed-in user's
 *                Map of the Heavens account (re-signing all audio URLs fresh!).
 *   - `POST`   — Validate via 4-Level Runtime QA Gate, synthesize requested
 *                steps (deduplicated, max 1 per call), re-verify Tier 3 & 4
 *                post-audio QA, and persist to `public.personalized_guides`
 *                (preview-key requests return an ephemeral receipt without
 *                touching FK-bound `auth.users` rows).
 *   - `DELETE` — Delete a specific delivered personalized guide from the account.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  LOCKED_VOICE_NAME,
  LOCKED_LEDA_STYLE,
  DEFAULT_TTS_TIMEOUT_MS,
  DEFAULT_STT_TIMEOUT_MS,
  MAX_STEP_SYNTH_BUDGET_MS,
  synthesizeLedaSpeech,
  transcribeWordTimings,
} = require('../heavens/server/gemini-audio.cjs');
const { alignBeatsToWordTimings } = require('../heavens/server/beat-aligner.cjs');
const { runFourLevelGuideQA, toFiniteNumberOrNull } = require('../heavens/server/guide-qa-gate.cjs');
const {
  isValidCacheKey,
  isValidChartSignature,
  sha256Hex,
  estimateAiCostMicrocents,
  createSingleFlightCoalescer,
  createSupabaseDeliveryStore,
} = require('../heavens/server/guide-delivery-store.cjs');

const MAX_BODY_BYTES = 500000;
const MAX_SCRIPT_CHARS = 2400;
const MAX_SYNC_SYNTH_STEPS = 1;
const ALLOWED_GUIDE_MODES = new Set([
  'personal_chart_and_app_tour',
  'first_sky_interactive',
  'daily_leda',
  'monthly_leda',
  'natal_intro',
]);
const CANONICAL_ZODIAC_SIGNS = new Set([
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
]);

function parseSignDegreeInRange(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 && raw < 30 ? raw : NaN;
  }
  const s = String(raw).trim();
  if (!s) return NaN;
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:\u00b0(?:\s*\d{1,2}['\u2032]?)?|deg(?:ree)?s?)?$/i);
  if (!m) return NaN;
  const n = toFiniteNumberOrNull(m[1]);
  if (n === null || n < 0 || n >= 30) return NaN;
  return n;
}

function isValidIsoCalendarDate(str) {
  const m = String(str || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * Lightweight server-side astronomical sanity validation on `tour.chartFacts`
 * before spending Gemini TTS/STT quota.
 */
function validateChartFactsSanity(chartFacts) {
  const errors = [];
  if (!chartFacts || typeof chartFacts !== 'object') {
    return { valid: true, errors };
  }

  if (chartFacts.birthDate != null && !isValidIsoCalendarDate(chartFacts.birthDate)) {
    errors.push(`Invalid chartFacts.birthDate "${chartFacts.birthDate}" (expected valid YYYY-MM-DD).`);
  }
  if (chartFacts.sunSign != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.sunSign)) {
    errors.push(`Invalid chartFacts.sunSign "${chartFacts.sunSign}".`);
  }
  if (chartFacts.moonSign != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.moonSign)) {
    errors.push(`Invalid chartFacts.moonSign "${chartFacts.moonSign}".`);
  }
  if (chartFacts.sunDeg != null && Number.isNaN(parseSignDegreeInRange(chartFacts.sunDeg))) {
    errors.push(`Invalid chartFacts.sunDeg "${chartFacts.sunDeg}" (expected 0..29\u00b0).`);
  }
  if (chartFacts.moonDeg != null && Number.isNaN(parseSignDegreeInRange(chartFacts.moonDeg))) {
    errors.push(`Invalid chartFacts.moonDeg "${chartFacts.moonDeg}" (expected 0..29\u00b0).`);
  }

  if (chartFacts.timeUnknown === false) {
    if (chartFacts.birthDate != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.risingSign)) {
      errors.push(`Exact-time chart with birthDate requires a valid canonical chartFacts.risingSign (found "${chartFacts.risingSign}").`);
    } else if (chartFacts.risingSign != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.risingSign)) {
      errors.push(`Invalid chartFacts.risingSign "${chartFacts.risingSign}".`);
    }
    if (chartFacts.risingDeg != null && Number.isNaN(parseSignDegreeInRange(chartFacts.risingDeg))) {
      errors.push(`Invalid chartFacts.risingDeg "${chartFacts.risingDeg}" (expected 0..29\u00b0).`);
    }
    for (const hKey of ['sunHouse', 'moonHouse']) {
      if (chartFacts[hKey] != null) {
        const hVal = toFiniteNumberOrNull(chartFacts[hKey]);
        if (hVal === null || !Number.isInteger(hVal) || hVal < 1 || hVal > 12) {
          errors.push(`Invalid chartFacts.${hKey} "${chartFacts[hKey]}" (expected integer 1..12).`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

let _heavensAstroModulesPromise = null;
async function loadHeavensAstroModules() {
  if (!_heavensAstroModulesPromise) {
    const ephUrl = pathToFileURL(path.resolve(__dirname, '../heavens/src/ephemeris/ephemeris.js')).href;
    const astUrl = pathToFileURL(path.resolve(__dirname, '../heavens/src/ephemeris/astrology.js')).href;
    _heavensAstroModulesPromise = Promise.all([import(ephUrl), import(astUrl)]).then(([eph, ast]) => ({
      ...eph,
      ...ast,
    }));
  }
  return _heavensAstroModulesPromise;
}

/**
 * Real server-side astronomical cross-verification of `tour.chartFacts` against
 * analytical ephemeris (`ephemeris.js` + `astrology.js`) before QA/TTS spend.
 * Fails closed (returns `{ valid: false, errors }`) on forged/contradictory birth charts.
 */
async function verifyChartFactsAstronomically(chartFacts, birthProfile = null) {
  const errors = [];
  if (!chartFacts || typeof chartFacts !== 'object') {
    return { valid: true, errors };
  }

  const rawBirthDate = chartFacts.birthDate || birthProfile?.dateStr || null;
  if (!rawBirthDate || !isValidIsoCalendarDate(rawBirthDate)) {
    return { valid: true, errors };
  }

  const mods = await loadHeavensAstroModules();
  const dateStr = String(rawBirthDate).trim();
  const timeStr = String(birthProfile?.timeStr || chartFacts.birthTime || '').trim();
  const tzOffsetStr = String(birthProfile?.tzOffsetStr || chartFacts.tzOffsetStr || '+00:00').trim();
  const latDeg = toFiniteNumberOrNull(birthProfile?.latDeg ?? chartFacts.latDeg);
  const lonDeg = toFiniteNumberOrNull(birthProfile?.lonDeg ?? chartFacts.lonDeg);
  const timeUnknown = Boolean(chartFacts.timeUnknown || birthProfile?.timeUnknown || !timeStr);

  // Case A: Full birth timestamp + coordinates supplied -> exact birth chart verification
  if (!timeUnknown && latDeg !== null && lonDeg !== null) {
    const verifiedChart = mods.computeBirthChart({
      dateStr,
      timeStr,
      tzOffsetStr,
      latDeg,
      lonDeg,
      timeUnknown: false,
    });
    if (chartFacts.sunSign && verifiedChart?.sunSign?.name && chartFacts.sunSign !== verifiedChart.sunSign.name) {
      errors.push(
        `Forged or mismatched chartFacts.sunSign "${chartFacts.sunSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} (ephemeris verified: ${verifiedChart.sunSign.name}).`
      );
    }
    if (chartFacts.moonSign && verifiedChart?.moonSign?.name && chartFacts.moonSign !== verifiedChart.moonSign.name) {
      errors.push(
        `Forged or mismatched chartFacts.moonSign "${chartFacts.moonSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} (ephemeris verified: ${verifiedChart.moonSign.name}).`
      );
    }
    if (chartFacts.risingSign && verifiedChart?.risingSign?.name && chartFacts.risingSign !== verifiedChart.risingSign.name) {
      errors.push(
        `Forged or mismatched chartFacts.risingSign "${chartFacts.risingSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} at (${latDeg}, ${lonDeg}) (ephemeris verified: ${verifiedChart.risingSign.name}).`
      );
    }
    return { valid: errors.length === 0, errors };
  }

  // Case B: Date-only birthDate (no exact time/timezone) -> check full ±1.5° global-timezone Sun span across the calendar date
  if (chartFacts.sunSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.sunSign)) {
    const jdNoon = mods.dateToJdUtc(dateStr, '12:00:00', '+00:00');
    const validSunSigns = new Set();
    // Sample UTC-14h..UTC+12h around the full 24h calendar date plus ±1.5° boundary tolerance
    for (const dOff of [-1.25, -0.5, 0, 0.5, 1.25]) {
      const jdUtc = jdNoon + dOff;
      const dtSec = toFiniteNumberOrNull(mods.computeDeltaTSec(jdUtc)) ?? 69.2;
      const lon = mods.computeBodyEclipticLonDeg('Sun', jdUtc + dtSec / 86400.0);
      for (const pad of [-1.5, 0, 1.5]) {
        const z = mods.eclipticLonToZodiac(lon + pad);
        if (z?.name) validSunSigns.add(z.name);
      }
    }
    if (validSunSigns.size > 0 && !validSunSigns.has(chartFacts.sunSign)) {
      errors.push(
        `Forged or astronomically impossible chartFacts.sunSign "${chartFacts.sunSign}" for birthDate ${dateStr} (ephemeris valid Sun sign(s): ${[...validSunSigns].join('/')}).`
      );
    }
  }

  // If exact UTC/local birth time + tzOffsetStr exist (even without lat/lon), also verify Moon sign!
  if (!timeUnknown && timeStr && chartFacts.moonSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.moonSign)) {
    const verifiedNoLoc = mods.computeBirthChart({
      dateStr,
      timeStr,
      tzOffsetStr,
      latDeg: 0,
      lonDeg: 0,
      timeUnknown: true,
    });
    if (verifiedNoLoc?.moonSign?.name && chartFacts.moonSign !== verifiedNoLoc.moonSign.name) {
      errors.push(
        `Forged or mismatched chartFacts.moonSign "${chartFacts.moonSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} (ephemeris verified: ${verifiedNoLoc.moonSign.name}).`
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

function isOriginAllowed(origin) {
  if (!origin) return true;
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
  if ([...defaults, ...extra].includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  return false;
}

function applyCors(req, res) {
  const origin = req.headers?.origin || '';
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Heavens-Preview-Key');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function extractQueryParam(req, key) {
  if (req?.query && req.query[key] != null) return String(req.query[key]).trim();
  if (req?.url) {
    try {
      const u = new URL(req.url, 'http://localhost');
      return String(u.searchParams.get(key) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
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

function createPersonalGuideHandler(deps = {}) {
  const synthFn = deps.synthesizeLedaSpeech || synthesizeLedaSpeech;
  const transcribeFn = deps.transcribeWordTimings || transcribeWordTimings;
  const resolveStore = deps.getStore || getDefaultStore;
  const singleFlight = deps.singleFlight || createSingleFlightCoalescer();
  const synthBudgetMs = Number.isFinite(Number(deps.synthBudgetMs))
    ? Math.max(5000, Math.min(MAX_STEP_SYNTH_BUDGET_MS, Number(deps.synthBudgetMs)))
    : MAX_STEP_SYNTH_BUDGET_MS;

  return async function heavensPersonalGuideHandler(req, res) {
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
    if (req.headers?.origin && !isOriginAllowed(req.headers.origin)) {
      return reply(403, { ok: false, error: 'Origin not allowed.' });
    }

    const store = resolveStore();
    if (!store) {
      return reply(503, {
        ok: false,
        code: 'HEAVENS_DB_NOT_CONFIGURED',
        error: 'Map of the Heavens account delivery store is not configured on this environment.',
      });
    }

    try {
      const authCtx = await store.authorizeRequest({
        authHeader: req.headers?.authorization,
        previewHeader: req.headers?.['x-heavens-preview-key'],
      });

      if (req.method === 'GET') {
        if (!authCtx?.user?.id) {
          return reply(401, { ok: false, error: 'Sign in with a user account to list saved guides.' });
        }
        const guides = await store.listPersonalizedGuides(authCtx.user.id);
        return reply(200, { ok: true, userId: authCtx.user.id, count: guides.length, guides });
      }

      if (req.method === 'DELETE') {
        if (!authCtx?.user?.id) {
          return reply(401, { ok: false, error: 'Sign in with a user account to delete saved guides.' });
        }
        const guideId = extractQueryParam(req, 'id');
        if (!guideId) return reply(400, { ok: false, error: 'Missing guide id.' });
        const deleted = await store.deletePersonalizedGuide(authCtx.user.id, guideId);
        return reply(deleted ? 200 : 404, { ok: deleted, deleted });
      }

      if (req.method !== 'POST') {
        return reply(405, { ok: false, error: 'Use GET, POST, or DELETE.' });
      }

      if (Number(req.headers?.['content-length'] || 0) > MAX_BODY_BYTES) {
        return reply(413, { ok: false, error: 'Tour manifest payload too large.' });
      }

      let body = req.body;
      if (typeof body === 'string') {
        if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
          return reply(413, { ok: false, error: 'Tour manifest payload too large.' });
        }
        try {
          body = JSON.parse(body);
        } catch {
          return reply(400, { ok: false, error: 'Invalid JSON body.' });
        }
      }
      if (!body || typeof body !== 'object') {
        return reply(400, { ok: false, error: 'Invalid JSON body.' });
      }
      if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
        return reply(413, { ok: false, error: 'Tour manifest payload too large.' });
      }

      const tour = body.tour;
      if (!tour || !Array.isArray(tour.lessons) || !isValidChartSignature(tour.chartSignature)) {
        return reply(400, { ok: false, error: 'Missing compiled tour manifest or invalid chartSignature.' });
      }
      const tourMode = String(tour.mode || 'personal_chart_and_app_tour').trim();
      if (!ALLOWED_GUIDE_MODES.has(tourMode)) {
        return reply(400, { ok: false, error: `Unsupported tour mode "${tourMode}".` });
      }

      store.assertCanGenerate(authCtx, tourMode);

      // 0. Server-side astronomical sanity & ephemeris cross-check on chartFacts BEFORE running QA / spending TTS quota
      const factsSanity = validateChartFactsSanity(tour.chartFacts);
      if (!factsSanity.valid) {
        return reply(400, {
          ok: false,
          code: 'INVALID_CHART_FACTS',
          error: `Malformed or impossible astronomical chartFacts: ${factsSanity.errors[0]}`,
          details: factsSanity.errors,
        });
      }
      const astroCheck = await verifyChartFactsAstronomically(tour.chartFacts, body.birthProfile || tour.birthProfile || null);
      if (!astroCheck.valid) {
        return reply(422, {
          ok: false,
          code: 'CHART_FACTS_EPHEMERIS_MISMATCH',
          error: `Astronomical ephemeris verification failed: ${astroCheck.errors[0]}`,
          details: astroCheck.errors,
        });
      }

      // 1. Pre-synthesis 4-Level QA Gate (blocks malformed, leaked, PII-containing, or inaccurate tours)
      const preQA = runFourLevelGuideQA(tour);
      if (!preQA.passed) {
        return reply(422, {
          ok: false,
          code: 'QA_GATE_VETO',
          error: 'Personalized guide failed 4-Level Quality Assurance Gate and was blocked from delivery.',
          qa: preQA,
        });
      }

      // 2. Cap synchronous synthesis strictly to 1 step per request (<45s budget inside 60s Vercel limit)
      const allSteps = tour.lessons.flatMap((l) => l.steps || []);
      const requestedIndices = Array.isArray(body.synthesizeSteps)
        ? [...new Set(body.synthesizeSteps.filter((n) => Number.isInteger(n) && n >= 0 && n < allSteps.length))]
        : [];
      const synthIndices = requestedIndices.slice(0, MAX_SYNC_SYNTH_STEPS);
      const deferredSteps = requestedIndices.slice(MAX_SYNC_SYNTH_STEPS);

      // Validate per-step script bounds and cacheKey mode consistency before spending TTS credits
      for (const idx of synthIndices) {
        const step = allSteps[idx];
        const scriptStr = String(step?.narrationScript || '').trim();
        if (!scriptStr || scriptStr.length > MAX_SCRIPT_CHARS) {
          return reply(400, { ok: false, error: `Step ${step?.clipId || idx} narrationScript exceeds ${MAX_SCRIPT_CHARS} character cap.` });
        }
        const fallbackBucket = String(tour.dateStr || '2026-12').slice(0, 7);
        const ck = String(step.audioSource?.cacheKey || `${tour.chartSignature}:${fallbackBucket}:${tourMode}:${step.clipId}`);
        if (!isValidCacheKey(ck) || ck.split(':')[2] !== tourMode) {
          return reply(400, { ok: false, error: `Invalid or mismatched cacheKey mode for ${step?.clipId || idx}.` });
        }
      }

      const audioClips = {};
      const audioArtifacts = [];
      const consumeAllowanceFn = deps.consumeAiAllowance || (
        typeof store.consumeAiAllowance === 'function' ? store.consumeAiAllowance : null
      );

      for (const idx of synthIndices) {
        const step = allSteps[idx];
        const fallbackBucket = String(tour.dateStr || '2026-12').slice(0, 7);
        const cacheKey = String(
          step.audioSource?.cacheKey ||
          `${tour.chartSignature}:${fallbackBucket}:${tourMode}:${step.clipId}`
        );
        const scriptHash = sha256Hex(`${LOCKED_VOICE_NAME}\n${LOCKED_LEDA_STYLE}\n${step.narrationScript}`);
        const requireAlignedBeats = Array.isArray(step.beats) && step.beats.length > 0;

        let clipResult = await store.lookupAudioCache({
          cacheKey,
          scriptHash,
          voiceId: 'leda-v1',
          requireAlignedBeats,
        });

        if (!clipResult) {
          const flightKey = `${cacheKey}|${scriptHash}|leda-v1|${requireAlignedBeats ? 'aligned' : 'raw'}`;
          const { value: sfResult, coalesced } = await singleFlight.run(flightKey, async () => {
            const lateHit = await store.lookupAudioCache({
              cacheKey,
              scriptHash,
              voiceId: 'leda-v1',
              requireAlignedBeats,
            });
            if (lateHit) return lateHit;

            // Enforce per-user daily call limit & monthly spend cap BEFORE cold Gemini TTS/STT spend
            if (!consumeAllowanceFn && !authCtx?.isPreviewKey) {
              const err = new Error('AI quota verification service is currently unavailable.');
              err.status = 503;
              err.code = 'AI_QUOTA_UNAVAILABLE';
              throw err;
            }
            if (consumeAllowanceFn) {
              await consumeAllowanceFn({
                authCtx,
                endpoint: 'heavens-personal-guide',
                mode: tourMode,
                units: 1,
                costMicrocents: estimateAiCostMicrocents({
                  scriptChars: String(step.narrationScript || '').length,
                  alignBeats: true,
                  polish: false,
                }),
              });
            }

            const tStart = Date.now();
            const ttsTimeoutMs = Math.min(DEFAULT_TTS_TIMEOUT_MS, Math.max(8000, synthBudgetMs - 14000));
            const synth = await synthFn({
              script: step.narrationScript,
              voice: LOCKED_VOICE_NAME,
              style: LOCKED_LEDA_STYLE,
              timeoutMs: ttsTimeoutMs,
              apiKey: deps.apiKey,
              fetchImpl: deps.fetchImpl,
            });
            let wordTimings = [];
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
            const beatAnchors = (step.beats || []).map((b, bIdx) => ({
              index: bIdx,
              anchorPhrase: b.anchorPhrase || '',
              fallbackAtFrac: b.atFrac,
            }));
            const aligned = alignBeatsToWordTimings({
              beatAnchors,
              wordTimings,
              durationSec: synth.durationSec || step.estSec,
            });

            // Guard T3-B1: NEVER poison 30-day cache with a failed-STT / low-alignment clip!
            const alignmentHealthy = !requireAlignedBeats || aligned.alignmentRatio >= 0.6;
            if (alignmentHealthy) {
              const stored = await store.storeAudioAndCache({
                cacheKey,
                scriptHash,
                voiceId: 'leda-v1',
                audioBuffer: synth.audioBuffer,
                mimeType: synth.mimeType,
                durationSec: aligned.durationSec,
                wordTimings,
                alignedBeats: aligned.alignedBeats,
              });
              return {
                cacheHit: false,
                audioUrl: stored.audioUrl,
                storagePath: stored.storagePath,
                mimeType: stored.mimeType,
                durationSec: aligned.durationSec,
                alignedBeats: aligned.alignedBeats,
                expiresAt: stored.expiresAt,
                wavMetrics: synth.wavMetrics,
              };
            }
            return {
              cacheHit: false,
              audioUrl: null,
              storagePath: null,
              mimeType: synth.mimeType,
              durationSec: aligned.durationSec,
              alignedBeats: aligned.alignedBeats,
              expiresAt: null,
              wavMetrics: synth.wavMetrics,
            };
          });
          clipResult = { ...sfResult, coalesced: Boolean(coalesced) };
        }

        if (Array.isArray(clipResult.alignedBeats) && clipResult.alignedBeats.length === (step.beats || []).length) {
          step.estSec = clipResult.durationSec || step.estSec;
          clipResult.alignedBeats.forEach((ab, bIdx) => {
            step.beats[bIdx].atFrac = ab.atFrac;
            step.beats[bIdx].estSec = ab.estSec;
            step.beats[bIdx].audioSynced = Boolean(ab.matched);
          });
        }

        audioClips[step.clipId] = {
          audioUrl: clipResult.audioUrl,
          storagePath: clipResult.storagePath,
          mimeType: clipResult.mimeType,
          durationSec: clipResult.durationSec,
          expiresAt: clipResult.expiresAt || null,
          cacheHit: Boolean(clipResult.cacheHit),
          coalesced: Boolean(clipResult.coalesced),
        };
        audioArtifacts.push({
          clipId: step.clipId,
          voice: LOCKED_VOICE_NAME,
          voiceId: 'leda-v1',
          durationSec: clipResult.durationSec,
          wavMetrics: clipResult.wavMetrics || null,
          alignedBeats: clipResult.alignedBeats || [],
        });
      }

      // 3. Final post-synthesis 4-Level QA Gate
      const finalQA = runFourLevelGuideQA(tour, { audioArtifacts });
      if (!finalQA.passed) {
        return reply(422, {
          ok: false,
          code: 'QA_GATE_VETO_POST_AUDIO',
          error: 'Synthesized audio failed post-synthesis 4-Level QA Gate.',
          qa: finalQA,
        });
      }

      // 4. Owner Preview Key skips FK-bound DB insert and returns clean ephemeral preview receipt
      if (authCtx.isPreviewKey || !authCtx.user?.id) {
        return reply(200, {
          ok: true,
          delivered: false,
          previewMode: true,
          chartSignature: tour.chartSignature,
          qa: finalQA,
          audioClips,
          deferredSteps,
        });
      }

      // 5. Deliver verified personalized guide to signed-in user's Supabase account
      const saved = await store.savePersonalizedGuide({
        userId: authCtx.user.id,
        chartSignature: tour.chartSignature,
        mode: tour.mode || 'personal_chart_and_app_tour',
        displayName: tour.displayName || authCtx.user.displayName || null,
        manifest: tour,
        qaReport: finalQA,
        audioClips,
        status: 'ready',
      });

      return reply(200, {
        ok: true,
        delivered: true,
        guideId: saved.id,
        status: saved.status,
        chartSignature: saved.chart_signature,
        qa: finalQA,
        audioClips,
        deferredSteps,
        expiresAt: saved.expires_at,
      });
    } catch (err) {
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      if (status === 429 && err?.code === 'QUOTA_EXCEEDED') {
        return reply(429, {
          ok: false,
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
        code: err?.code || 'GUIDE_DELIVERY_FAILED',
        error: err?.status ? err.message : 'Unable to process personalized guide request right now.',
      });
    }
  };
}

const handler = createPersonalGuideHandler();
module.exports = handler;
module.exports.createPersonalGuideHandler = createPersonalGuideHandler;
module.exports.validateChartFactsSanity = validateChartFactsSanity;
module.exports.verifyChartFactsAstronomically = verifyChartFactsAstronomically;
