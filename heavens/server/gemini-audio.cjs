'use strict';
/**
 * Map of the Heavens — Gemini Audio, Transcription & Script Polish Engine
 * =======================================================================
 * Pure Node.js REST client targeting the official Google Gemini Interactions API
 * (`https://generativelanguage.googleapis.com/v1beta/interactions`) with ZERO
 * native binary dependencies (runs natively on Vercel Serverless + Node 20+).
 *
 * Wire Contract Compliance:
 *   - Explicitly passes `stream: false` (Interactions API defaults to SSE streaming!)
 *   - Explicitly sends `Api-Revision: 2026-05-20` for raw REST `steps`/`user_input` schema
 *   - Explicitly sets `store: false` so user narrations are NOT stored server-side
 *
 * Models (Locked Current Generation):
 *   - TTS Narration:      `gemini-3.8-flash-tts` (Voice: `Leda` + `speech_metadata` style)
 *   - Word Alignment STT: `gemini-transcribe-1`  (mode: `verbatim`, `timestamp_granularities: ["word"]`)
 *   - Optional Polish:    `gemini-4-hydrogen`    (fact-locked warm storytelling refinement)
 */

const { parseDurationSec } = require('./beat-aligner.cjs');
const {
  toFiniteNumberOrNull,
  extractNatalBodySignClaims,
  extractLiveBodySignClaims,
  extractNatalHouseClaims,
  extractRetrogradeClaims,
  resolveExpectedNatalBody,
} = require('./guide-qa-gate.cjs');

const BANNED_POLISH_JARGON = Object.freeze([
  /\bIAU\b/,
  /\bJ2000\b/,
  /\bephemeris\b/i,
  /\bFOV\b/,
  /\borb\b/i,
]);

const TIME_UNKNOWN_HOUSE_RE = /\b(?:House\s+(?:1[0-2]|[1-9])|(?:1st|2nd|3rd|[4-9]th|1[0-2]th|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\s+house)\b/i;

const VALID_CHART_FACT_SIGNS = new Set([
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
]);
const VALID_CHART_FACT_SIGN_KEYS = Object.freeze([
  'sunSign', 'moonSign', 'risingSign', 'mcSign',
  'mercurySign', 'venusSign', 'marsSign', 'jupiterSign',
  'saturnSign', 'uranusSign', 'neptuneSign', 'plutoSign',
]);

/**
 * Returns true ONLY if `chartFacts` carries at least one verifiable canonical
 * zodiac sign (e.g., `sunSign`, `moonSign`, any planet sign key, a non-empty
 * `natalBodies` entry with a canonical `.sign`, or a non-empty `liveSky` entry
 * with a canonical `.sign`). Prevents stub objects like `{ displayName: "Maya" }`
 * from bypassing astronomical fact-lock.
 */
function hasVerifiableChartFacts(chartFacts) {
  if (!chartFacts || typeof chartFacts !== 'object') return false;
  for (const key of VALID_CHART_FACT_SIGN_KEYS) {
    const val = typeof chartFacts[key] === 'string' ? chartFacts[key].trim() : '';
    if (val && VALID_CHART_FACT_SIGNS.has(val)) return true;
  }
  if (chartFacts.natalBodies && typeof chartFacts.natalBodies === 'object') {
    for (const rec of Object.values(chartFacts.natalBodies)) {
      const sign = typeof rec?.sign === 'string' ? rec.sign.trim() : '';
      if (sign && VALID_CHART_FACT_SIGNS.has(sign)) return true;
    }
  }
  if (chartFacts.liveSky && typeof chartFacts.liveSky === 'object') {
    for (const rec of Object.values(chartFacts.liveSky)) {
      const sign = typeof rec?.sign === 'string' ? rec.sign.trim() : '';
      if (sign && VALID_CHART_FACT_SIGNS.has(sign)) return true;
    }
  }
  return false;
}

function parseWholeDegOrNull(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.floor(raw) : null;
  const m = String(raw).trim().match(/^(\d{1,2})\s*(?:\u00b0|deg(?:ree)?s?)?/i);
  if (!m) return null;
  return toFiniteNumberOrNull(m[1]);
}

/**
 * Collect all locked fact tokens present in `original` from `chartFacts` + `anchorPhrases`.
 */
function buildLockedFactTokens({ original, chartFacts = null, anchorPhrases = [] } = {}) {
  const origLower = String(original || '').toLowerCase();
  const candidates = [
    ...(Array.isArray(anchorPhrases) ? anchorPhrases : []),
    chartFacts?.displayName,
    chartFacts?.sunSign,
    chartFacts?.sunDeg,
    toFiniteNumberOrNull(chartFacts?.sunHouse) !== null ? `House ${Math.round(Number(chartFacts.sunHouse))}` : null,
    chartFacts?.moonSign,
    chartFacts?.moonDeg,
    toFiniteNumberOrNull(chartFacts?.moonHouse) !== null ? `House ${Math.round(Number(chartFacts.moonHouse))}` : null,
    chartFacts?.risingSign,
    chartFacts?.risingDeg,
    chartFacts?.mcSign,
    chartFacts?.mcDeg,
    chartFacts?.mercurySign,
    chartFacts?.mercuryDeg,
    chartFacts?.venusSign,
    chartFacts?.venusDeg,
    chartFacts?.marsSign,
    chartFacts?.marsDeg,
    chartFacts?.jupiterSign,
    chartFacts?.jupiterDeg,
    chartFacts?.saturnSign,
    chartFacts?.saturnDeg,
    chartFacts?.uranusSign,
    chartFacts?.uranusDeg,
    chartFacts?.neptuneSign,
    chartFacts?.neptuneDeg,
    chartFacts?.plutoSign,
    chartFacts?.plutoDeg,
    chartFacts?.dominantElement,
  ];

  if (chartFacts?.natalBodies && typeof chartFacts.natalBodies === 'object') {
    for (const rec of Object.values(chartFacts.natalBodies)) {
      if (!rec || typeof rec !== 'object') continue;
      if (rec.sign) candidates.push(rec.sign);
      if (rec.deg) candidates.push(rec.deg);
      const h = toFiniteNumberOrNull(rec.house);
      if (h !== null) candidates.push(`House ${Math.round(h)}`);
    }
  }

  if (Array.isArray(chartFacts?.verifiedDates)) {
    for (const d of chartFacts.verifiedDates) {
      if (!d || typeof d !== 'object') continue;
      candidates.push(d.dateSpoken, d.transitPlanet, d.natalBodyName, d.aspectName);
      const ang = toFiniteNumberOrNull(d.angleDeg);
      if (ang !== null) {
        candidates.push(`${ang}-degree`, `${ang}\u00b0`);
      }
    }
  }

  const seen = new Set();
  const locked = [];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const tok = raw.trim();
    if (!tok) continue;
    const lower = tok.toLowerCase();
    if (seen.has(lower)) continue;
    if (origLower && !origLower.includes(lower)) continue;
    seen.add(lower);
    locked.push(tok);
  }
  return locked;
}

/**
 * Verify a candidate narration script (polished or externally supplied) against
 * `chartFacts`, locked `factTokens`, word-count drift (±20%), zero sample leakage,
 * banned astro-jargon, body-to-sign swaps, spoken degrees, and timeUnknown honesty.
 */
function validateScriptAgainstChartFacts(
  candidate,
  { original = '', chartFacts = null, anchorPhrases = [], factTokens = null, checkLengthDrift = true } = {}
) {
  const cand = String(candidate || '').trim();
  if (!cand) return { ok: false, reason: 'empty_model_output' };

  const orig = String(original || '').trim();
  if (checkLengthDrift && orig) {
    const origWords = orig.split(/\s+/).length;
    const candWords = cand.split(/\s+/).length;
    if (candWords < origWords * 0.8 || candWords > origWords * 1.2) {
      return { ok: false, reason: 'length_drift_reverted' };
    }
  }

  const isKyleUser = /^kyle\b/i.test(String(chartFacts?.displayName || '').trim());
  if (!isKyleUser && /\bkyle\b|\bwinchester\b|\bjune 20(?:th)?,?\s*1991\b/i.test(cand)) {
    return { ok: false, reason: 'sample_leak_reverted' };
  }

  for (const jargonRe of BANNED_POLISH_JARGON) {
    if (jargonRe.test(cand) && (!orig || !jargonRe.test(orig))) {
      return { ok: false, reason: 'banned_jargon_reverted' };
    }
  }

  if (/\b(?:spin|spinning)\s+backward\b/i.test(cand) && (!orig || !/\b(?:spin|spinning)\s+backward\b/i.test(orig))) {
    return { ok: false, reason: 'orbital_mechanics_error_reverted' };
  }

  const lockedTokens = Array.isArray(factTokens)
    ? factTokens
    : buildLockedFactTokens({ original: orig, chartFacts, anchorPhrases });

  const candLower = cand.toLowerCase();
  for (const phrase of lockedTokens) {
    if (!candLower.includes(phrase.toLowerCase())) {
      return { ok: false, reason: `missing_locked_phrase:${phrase}` };
    }
  }

  // Defense-in-depth: extract baseline claims from `original` (when present) so even a stub
  // `chartFacts` (e.g. `{ displayName: "Maya" }`) can NEVER permit hallucinated sign/house drift!
  const origNatalByBody = new Map();
  const origLiveByBody = new Map();
  const origHouseByBody = new Map();
  if (orig) {
    for (const oc of extractNatalBodySignClaims(orig)) {
      if (!origNatalByBody.has(oc.body)) origNatalByBody.set(oc.body, new Set());
      origNatalByBody.get(oc.body).add(oc.sign);
    }
    for (const oc of extractLiveBodySignClaims(orig)) {
      if (!origLiveByBody.has(oc.body)) origLiveByBody.set(oc.body, new Set());
      origLiveByBody.get(oc.body).add(oc.sign);
    }
    for (const oh of extractNatalHouseClaims(orig)) {
      if (!origHouseByBody.has(oh.body)) origHouseByBody.set(oh.body, new Set());
      origHouseByBody.get(oh.body).add(oh.house);
    }
  }

  const hasFactsObj = Boolean(chartFacts && typeof chartFacts === 'object');
  const claims = extractNatalBodySignClaims(cand);
  for (const c of claims) {
    if ((c.body === 'Rising' || c.body === 'Midheaven') && hasFactsObj && chartFacts.timeUnknown === true) {
      return { ok: false, reason: `time_unknown_fabrication_reverted:${c.body}` };
    }
    const exp = hasFactsObj ? resolveExpectedNatalBody(chartFacts, c.body) : null;
    if (exp) {
      if (exp.sign && c.sign !== exp.sign) {
        return { ok: false, reason: `body_sign_mismatch_reverted:${c.body}:${c.sign}` };
      }
      if (c.deg !== null && exp.deg !== null && c.deg !== exp.deg) {
        return { ok: false, reason: `body_degree_mismatch_reverted:${c.body}:${c.deg}` };
      }
    } else if (orig) {
      const allowedOrigSigns = origNatalByBody.get(c.body);
      if (!allowedOrigSigns || !allowedOrigSigns.has(c.sign)) {
        return { ok: false, reason: `unverified_body_sign_drift_reverted:${c.body}:${c.sign}` };
      }
    }
  }

  if (hasFactsObj && chartFacts.timeUnknown === true && TIME_UNKNOWN_HOUSE_RE.test(cand)) {
    return { ok: false, reason: 'time_unknown_fabrication_reverted:House' };
  }

  if (!hasFactsObj || chartFacts.timeUnknown !== true) {
    const houseClaims = extractNatalHouseClaims(cand);
    for (const hc of houseClaims) {
      const exp = hasFactsObj ? resolveExpectedNatalBody(chartFacts, hc.body) : null;
      if (exp && exp.house !== null) {
        if (hc.house !== exp.house) {
          return { ok: false, reason: `body_house_mismatch_reverted:${hc.body}:House${hc.house}` };
        }
      } else if (orig) {
        const allowedOrigHouses = origHouseByBody.get(hc.body);
        if (!allowedOrigHouses || !allowedOrigHouses.has(hc.house)) {
          return { ok: false, reason: `unverified_body_house_drift_reverted:${hc.body}:House${hc.house}` };
        }
      }
    }
  }

  if (hasFactsObj) {
    const rxClaims = extractRetrogradeClaims(cand);
    if (Array.isArray(chartFacts.natalRetrogrades)) {
      const natRxSet = new Set(chartFacts.natalRetrogrades.map((x) => String(x || '').trim().toLowerCase()));
      for (const rc of rxClaims) {
        if (rc.scope === 'natal' && !natRxSet.has(rc.body.toLowerCase())) {
          return { ok: false, reason: `retrograde_mismatch_reverted:natal:${rc.body}` };
        }
      }
    }
    if (Array.isArray(chartFacts.liveRetrogrades)) {
      const liveRxSet = new Set(chartFacts.liveRetrogrades.map((x) => String(x || '').trim().toLowerCase()));
      for (const rc of rxClaims) {
        if (rc.scope === 'live' && !liveRxSet.has(rc.body.toLowerCase())) {
          return { ok: false, reason: `retrograde_mismatch_reverted:live:${rc.body}` };
        }
      }
    }
  }

  const liveClaims = extractLiveBodySignClaims(cand);
  for (const lc of liveClaims) {
    const liveRec = hasFactsObj && chartFacts.liveSky && typeof chartFacts.liveSky === 'object'
      ? chartFacts.liveSky[lc.body]
      : null;
    if (liveRec && typeof liveRec === 'object') {
      if (liveRec.sign && lc.sign !== liveRec.sign) {
        return { ok: false, reason: `live_body_sign_mismatch_reverted:${lc.body}:${lc.sign}` };
      }
      const expDeg = parseWholeDegOrNull(liveRec.deg);
      if (lc.deg !== null && expDeg !== null && lc.deg !== expDeg) {
        return { ok: false, reason: `live_body_degree_mismatch_reverted:${lc.body}:${lc.deg}` };
      }
    } else if (orig) {
      const allowedOrigLive = origLiveByBody.get(lc.body);
      if (!allowedOrigLive || !allowedOrigLive.has(lc.sign)) {
        return { ok: false, reason: `unverified_live_body_sign_drift_reverted:${lc.body}:${lc.sign}` };
      }
    }
  }

  return { ok: true, reason: 'ok' };
}

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const GEMINI_API_REVISION = '2026-05-20';

const LOCKED_TTS_MODEL = 'gemini-3.8-flash-tts';
const LOCKED_VOICE_NAME = 'Leda';
const LOCKED_TRANSCRIBE_MODEL = 'gemini-transcribe-1';
const LOCKED_POLISH_MODEL = 'gemini-4-hydrogen';

const LOCKED_LEDA_STYLE =
  'Warm, cozy, intimate close-mic storytelling; genuinely human, calm, and ' +
  'conversational like a knowledgeable friend showing you the night sky, ' +
  'natural unhurried pacing, zero announcer polish, zero whisperiness.';

/**
 * Parse a RIFF/WAVE buffer to verify exact audio duration, sample rate, and
 * non-silent RMS/peak energy so corrupted or silent clips never ship to users.
 * Scans all chunks until both `fmt ` and `data` are located (supports any chunk order).
 */
function parseWavMetrics(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) {
    return { valid: false, reason: 'buffer_too_small', byteLength: buffer ? buffer.length : 0 };
  }
  const riff = buffer.toString('ascii', 0, 4);
  const wave = buffer.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || wave !== 'WAVE') {
    return { valid: false, reason: 'not_riff_wave', byteLength: buffer.length };
  }

  let offset = 12;
  let foundFmt = false;
  let audioFormat = 1;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    if (chunkId === 'fmt ' && bodyStart + 16 <= buffer.length) {
      foundFmt = true;
      audioFormat = buffer.readUInt16LE(bodyStart);
      channels = buffer.readUInt16LE(bodyStart + 2);
      sampleRate = buffer.readUInt32LE(bodyStart + 4);
      bitsPerSample = buffer.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, buffer.length - bodyStart);
    }
    if (foundFmt && dataOffset >= 0) break;
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (!foundFmt || dataOffset < 0 || dataSize <= 0 || !sampleRate || !channels || !bitsPerSample) {
    return { valid: false, reason: 'missing_fmt_or_data_chunk', byteLength: buffer.length };
  }

  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const totalFrames = Math.floor(dataSize / (bytesPerSample * channels));
  const durationSec = Number((totalFrames / sampleRate).toFixed(2));

  // Sample PCM energy (16-bit signed LE or 32-bit float) to reject silent/dead audio
  let peak = 0;
  let sumSq = 0;
  let sampleCount = 0;
  if (audioFormat === 1 && bitsPerSample === 16) {
    const stride = Math.max(2, Math.floor(dataSize / 8000) * 2);
    for (let pos = dataOffset; pos + 2 <= dataOffset + dataSize; pos += stride) {
      const s = buffer.readInt16LE(pos) / 32768.0;
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      sumSq += s * s;
      sampleCount++;
    }
  } else if (audioFormat === 3 && bitsPerSample === 32) {
    const stride = Math.max(4, Math.floor(dataSize / 16000) * 4);
    for (let pos = dataOffset; pos + 4 <= dataOffset + dataSize; pos += stride) {
      const s = buffer.readFloatLE(pos);
      if (!Number.isFinite(s)) continue;
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      sumSq += s * s;
      sampleCount++;
    }
  }

  if (sampleCount === 0) {
    return { valid: false, reason: 'unsupported_pcm_format', byteLength: buffer.length, audioFormat, bitsPerSample };
  }

  const rms = Math.sqrt(sumSq / sampleCount);
  const rmsDb = rms > 1e-7 ? Number((20 * Math.log10(rms)).toFixed(1)) : -96;

  return {
    valid: durationSec > 0.25,
    byteLength: buffer.length,
    audioFormat,
    channels,
    sampleRate,
    bitsPerSample,
    durationSec,
    peakAmp: Number(peak.toFixed(4)),
    rmsDb,
    isSilent: rmsDb < -55,
  };
}

/**
 * Low-level REST helper for `v1beta/interactions` with `Api-Revision` header,
 * explicit `stream: false`, and retry ONLY on transient 429/502/503 (never AbortError).
 */
async function callGeminiInteractions(body, { apiKey, fetchImpl = globalThis.fetch, maxRetries = 2, timeoutMs = 45000 } = {}) {
  const key = apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.status = 503;
    err.code = 'MISSING_GEMINI_API_KEY';
    throw err;
  }
  if (typeof fetchImpl !== 'function') {
    const err = new Error('Fetch implementation unavailable.');
    err.status = 500;
    throw err;
  }

  const payload = { stream: false, ...body };
  let lastErr = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(GEMINI_INTERACTIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
          'Api-Revision': GEMINI_API_REVISION,
        },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      });

      const rawText = await res.text();
      let json = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        json = null;
      }

      if (res.ok && json) return json;

      const status = res.status;
      const errMsg = json?.error?.message || rawText.slice(0, 300) || `HTTP ${status}`;
      if ((status === 429 || status === 503 || status === 502) && attempt < maxRetries) {
        const delayMs = 600 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      const err = new Error(`Gemini Interactions API error (${status}): ${errMsg}`);
      err.status = status >= 400 && status < 600 ? status : 502;
      err.geminiResponse = json;
      throw err;
    } catch (err) {
      lastErr = err;
      // Never blindly retry aborts/timeouts (prevents duplicate paid TTS synthesis & serverless timeout cascades)
      if (
        err?.name === 'AbortError' ||
        err?.code === 'MISSING_GEMINI_API_KEY' ||
        (err?.status && err.status < 500 && err.status !== 429)
      ) {
        if (err?.name === 'AbortError') {
          err.status = 504;
          err.code = 'GEMINI_TIMEOUT';
        }
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
        continue;
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Gemini Interactions request failed.');
}

/**
 * Flatten content parts from both `steps[].content[]` (2026-05-20 REST schema)
 * and legacy `outputs[]` responses.
 */
function iterContentParts(resp) {
  const parts = [];
  const steps = Array.isArray(resp?.steps) ? resp.steps : [];
  for (const step of steps) {
    if (Array.isArray(step?.content)) {
      for (const part of step.content) parts.push(part);
    } else if (step && typeof step === 'object') {
      parts.push(step);
    }
  }
  const outputs = Array.isArray(resp?.outputs) ? resp.outputs : [];
  for (const out of outputs) {
    if (Array.isArray(out?.content)) {
      for (const part of out.content) parts.push(part);
    } else if (out && typeof out === 'object') {
      parts.push(out);
    }
  }
  return parts;
}

/**
 * Extract the last audio block `{ data, mimeType }` from a `v1beta/interactions` response.
 */
function extractAudioFromInteraction(resp) {
  if (resp?.output_audio?.data) {
    return {
      data: resp.output_audio.data,
      mimeType: resp.output_audio.mime_type || 'audio/wav',
    };
  }
  let found = null;
  for (const part of iterContentParts(resp)) {
    if (part?.type === 'audio' && part.data) {
      found = { data: part.data, mimeType: part.mime_type || 'audio/wav' };
    }
  }
  return found;
}

/**
 * Extract verbatim text and `word_info[]` timestamps from a `gemini-transcribe-1`
 * response. Supports BOTH `ann.text` AND `start_index`/`end_index` UTF-8 byte
 * offsets into `part.text`, across both `steps[].content[]` and `outputs[]`.
 */
function extractWordTimingsFromInteraction(resp) {
  const words = [];
  let transcriptText = '';

  for (const part of iterContentParts(resp)) {
    const partText = part?.type === 'text' && typeof part.text === 'string' ? part.text : '';
    if (partText) {
      transcriptText += (transcriptText ? ' ' : '') + partText;
    }
    const partUtf8 = partText ? Buffer.from(partText, 'utf8') : null;
    const annotations = Array.isArray(part?.annotations) ? part.annotations : [];
    for (const ann of annotations) {
      if (ann?.type !== 'word_info') continue;
      let wordStr = typeof ann.text === 'string' ? ann.text.trim() : '';
      if (!wordStr && partUtf8 && Number.isInteger(ann.start_index) && Number.isInteger(ann.end_index) && ann.end_index > ann.start_index) {
        wordStr = partUtf8.subarray(ann.start_index, ann.end_index).toString('utf8').trim();
      }
      const startSec = parseDurationSec(ann.start_offset ?? ann.startOffset);
      const endSec = parseDurationSec(ann.end_offset ?? ann.endOffset);
      if (wordStr && startSec != null) {
        words.push({
          word: wordStr,
          startSec: Number(startSec.toFixed(3)),
          endSec: endSec != null ? Number(endSec.toFixed(3)) : Number((startSec + 0.18).toFixed(3)),
        });
      }
    }
  }

  return {
    text: (transcriptText || resp?.output_text || '').trim(),
    wordTimings: words,
  };
}

/**
 * Synthesize studio Leda narration via `gemini-3.8-flash-tts` on `v1beta/interactions`.
 */
const DEFAULT_TTS_TIMEOUT_MS = 26000;
const DEFAULT_STT_TIMEOUT_MS = 16000;
const MAX_STEP_SYNTH_BUDGET_MS = 44000;

async function synthesizeLedaSpeech({
  script,
  voice = LOCKED_VOICE_NAME,
  style = LOCKED_LEDA_STYLE,
  model = LOCKED_TTS_MODEL,
  timeoutMs = DEFAULT_TTS_TIMEOUT_MS,
  apiKey,
  fetchImpl,
} = {}) {
  const cleanScript = String(script || '').trim();
  if (!cleanScript) {
    const err = new Error('Narration script cannot be empty.');
    err.status = 400;
    throw err;
  }

  const reqBody = {
    model,
    store: false,
    stream: false,
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text: cleanScript,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
      },
    ],
    response_format: {
      type: 'audio',
    },
    generation_config: {
      speech_config: [
        { voice },
      ],
    },
  };

  const safeTimeoutMs = Number.isFinite(Number(timeoutMs))
    ? Math.max(4000, Math.min(30000, Number(timeoutMs)))
    : DEFAULT_TTS_TIMEOUT_MS;
  const resp = await callGeminiInteractions(reqBody, {
    apiKey,
    fetchImpl,
    timeoutMs: safeTimeoutMs,
    maxRetries: safeTimeoutMs <= 16000 ? 0 : 1,
  });
  const audioBlock = extractAudioFromInteraction(resp);
  if (!audioBlock || !audioBlock.data) {
    const err = new Error('Gemini TTS response did not include audio data.');
    err.status = 502;
    throw err;
  }

  const audioBuffer = Buffer.from(audioBlock.data, 'base64');
  const mimeType = audioBlock.mimeType || 'audio/wav';
  const wavMetrics = mimeType.includes('wav') ? parseWavMetrics(audioBuffer) : null;

  if (wavMetrics && (!wavMetrics.valid || wavMetrics.isSilent)) {
    const err = new Error(`Synthesized audio failed integrity check (${wavMetrics.reason || 'silent_output'}).`);
    err.status = 502;
    err.wavMetrics = wavMetrics;
    throw err;
  }

  return {
    model,
    voice,
    mimeType,
    audioBuffer,
    byteLength: audioBuffer.length,
    durationSec: wavMetrics ? wavMetrics.durationSec : null,
    wavMetrics,
  };
}

/**
 * Transcribe synthesized audio with `gemini-transcribe-1` to extract exact
 * word-level timestamps for animation beat-locking.
 */
async function transcribeWordTimings({
  audioBuffer,
  mimeType = 'audio/wav',
  languageCodes = ['en-US'],
  model = LOCKED_TRANSCRIBE_MODEL,
  timeoutMs = DEFAULT_STT_TIMEOUT_MS,
  apiKey,
  fetchImpl,
} = {}) {
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    return { text: '', wordTimings: [] };
  }

  const reqBody = {
    model,
    store: false,
    stream: false,
    input: [
      {
        type: 'audio',
        data: audioBuffer.toString('base64'),
        mime_type: mimeType,
      },
    ],
    generation_config: {
      transcription_config: {
        mode: {
          type: 'verbatim',
          timestamp_granularities: ['word'],
        },
        language_codes: languageCodes,
      },
    },
  };

  const safeTimeoutMs = Number.isFinite(Number(timeoutMs))
    ? Math.max(3000, Math.min(20000, Number(timeoutMs)))
    : DEFAULT_STT_TIMEOUT_MS;
  const resp = await callGeminiInteractions(reqBody, {
    apiKey,
    fetchImpl,
    timeoutMs: safeTimeoutMs,
    maxRetries: safeTimeoutMs <= 10000 ? 0 : 1,
  });
  return extractWordTimingsFromInteraction(resp);
}

/**
 * Optional warm conversational polish via `gemini-4-hydrogen` with strict
 * astronomical fact-locking: if the polished draft drops ANY locked sign,
 * planet, degree, element, date, or beat anchor phrase (or injects Kyle/jargon),
 * cleanly reverts to the verified deterministic script.
 */
async function polishPersonalizedScript({
  script,
  chartFacts = null,
  anchorPhrases = [],
  model = LOCKED_POLISH_MODEL,
  apiKey,
  fetchImpl,
} = {}) {
  const original = String(script || '').trim();
  if (!original) return { script: original, polished: false, reason: 'empty' };

  const factTokens = buildLockedFactTokens({ original, chartFacts, anchorPhrases });

  const systemInstruction =
    'You are Leda, the warm, human, conversational narrator of Pathfindr Map of the Heavens. ' +
    'Lightly smooth the phrasing of the narration script so it sounds natural spoken aloud. ' +
    'HARD RULES: ' +
    '(1) NEVER alter any planet name, zodiac sign, degree, house number, aspect name/angle, or calendar date. ' +
    '(2) NEVER invent planet positions, degrees, constellations, horizon directions, retrograde states, or Rising/House claims not present in the source script. ' +
    '(3) Keep EVERY exact cue phrase listed under REQUIRED_PHRASES verbatim so animations stay locked to your voice. ' +
    '(4) Never introduce technical jargon (IAU, J2000, ephemeris, FOV, orb). ' +
    '(5) Keep length within +/-20% of the input. Output ONLY the final spoken narration text.';

  const reqBody = {
    model,
    store: false,
    stream: false,
    system_instruction: systemInstruction,
    input: [
      `REQUIRED_PHRASES: ${JSON.stringify(factTokens)}`,
      `DRAFT_SCRIPT: ${original}`,
    ].join('\n\n'),
  };

  try {
    const resp = await callGeminiInteractions(reqBody, { apiKey, fetchImpl, timeoutMs: 25000 });
    let candidate = resp?.output_text || '';
    if (!candidate) {
      const texts = iterContentParts(resp)
        .filter((p) => p?.type === 'text' && typeof p.text === 'string')
        .map((p) => p.text);
      if (texts.length) candidate = texts.join(' ');
    }
    candidate = String(candidate || '').trim().replace(/^["']|["']$/g, '');
    const check = validateScriptAgainstChartFacts(candidate, {
      original,
      chartFacts,
      anchorPhrases,
      factTokens,
      checkLengthDrift: true,
    });
    if (!check.ok) {
      return { script: original, polished: false, reason: check.reason };
    }
    return { script: candidate, polished: true, reason: 'ok' };
  } catch (err) {
    return { script: original, polished: false, reason: err?.message || 'polish_failed' };
  }
}

module.exports = {
  GEMINI_INTERACTIONS_URL,
  GEMINI_API_REVISION,
  LOCKED_TTS_MODEL,
  LOCKED_VOICE_NAME,
  LOCKED_TRANSCRIBE_MODEL,
  LOCKED_POLISH_MODEL,
  LOCKED_LEDA_STYLE,
  DEFAULT_TTS_TIMEOUT_MS,
  DEFAULT_STT_TIMEOUT_MS,
  MAX_STEP_SYNTH_BUDGET_MS,
  parseWavMetrics,
  extractAudioFromInteraction,
  extractWordTimingsFromInteraction,
  buildLockedFactTokens,
  hasVerifiableChartFacts,
  validateScriptAgainstChartFacts,
  synthesizeLedaSpeech,
  transcribeWordTimings,
  polishPersonalizedScript,
};
