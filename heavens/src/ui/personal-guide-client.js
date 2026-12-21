/**
 * Map of the Heavens — Personalized Guide & Leda Narration Client Bridge
 * ======================================================================
 * Browser + Capacitor iOS/Android client for:
 *   1. `POST /api/heavens-leda-narration`  — Single-step on-demand Gemini 3.8
 *      Flash TTS (`Leda`) + `gemini-transcribe-1` word-level beat alignment.
 *   2. `GET / POST / DELETE /api/heavens-personal-guide` — Deliver, list, and
 *      delete personalized Chart & App Guided Tours in the user's Supabase
 *      account (`public.personalized_guides`).
 *
 * Offline / Guest Safe:
 *   - Automatically resolves production HTTPS base URL inside Capacitor native
 *     shells (`capacitor://localhost` / `https://localhost`).
 *   - Tracks `expiresAt` on cached signed URLs (evicts 5 min before expiry).
 *   - Decouples caller `AbortSignal` from shared inflight requests so aborting
 *     one caller never kills a sibling request.
 *   - Surfaces distinct `UNAUTHORIZED` / `ENTITLEMENT_REQUIRED` codes so UI
 *     can prompt sign-in or upgrade cleanly.
 */

import { isNativeCapacitor } from "./entitlements.js";
import { applyAlignedBeatsToStep } from "./personal-guide-compiler.js";

const PROD_ORIGIN = "https://www.pathfindr.world";
const CACHE_EXPIRY_BUFFER_MS = 5 * 60 * 1000; // Refresh 5 minutes before signed URL expires

export function resolveHeavensApiUrl(path = "/api/heavens-leda-narration") {
  const cleanPath = String(path || "").startsWith("/") ? path : `/${path}`;
  if (typeof window !== "undefined") {
    const isNative = isNativeCapacitor();
    const proto = window.location?.protocol || "";
    const host = window.location?.hostname || "";
    if (isNative || proto === "capacitor:" || proto === "file:") {
      const base = (window.PathfindrConfig?.heavensApiOrigin || PROD_ORIGIN).replace(/\/$/, "");
      return `${base}${cleanPath}`;
    }
    if (host === "localhost" || host === "127.0.0.1") {
      return cleanPath;
    }
  }
  return cleanPath;
}

function hashScriptKey(str) {
  const s = String(str || "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function isCacheEntryFresh(entry) {
  if (!entry) return false;
  if (!entry.expiresAt) return true;
  const expMs = Date.parse(entry.expiresAt);
  if (!Number.isFinite(expMs)) return true;
  return expMs - Date.now() > CACHE_EXPIRY_BUFFER_MS;
}

export function createPersonalGuideClient({
  getAuthToken = null,
  previewKey = null,
  fetchImpl = typeof globalThis !== "undefined" ? globalThis.fetch : null,
  narrationEndpoint = null,
  guideEndpoint = null,
} = {}) {
  const stepCache = new Map();
  const inflight = new Map();

  async function resolveHeaders() {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    let token = null;
    if (typeof getAuthToken === "function") {
      try {
        token = await getAuthToken();
      } catch {
        token = null;
      }
    } else if (typeof window !== "undefined" && window.PathfindrAuth) {
      try {
        if (!window.PathfindrAuth.initialized && typeof window.PathfindrAuth.init === "function") {
          await window.PathfindrAuth.init();
        }
        if (window.PathfindrAuth.client?.auth?.getSession) {
          const { data } = await window.PathfindrAuth.client.auth.getSession();
          token = data?.session?.access_token || null;
        }
      } catch {
        token = null;
      }
    }
    if (token) headers.Authorization = `Bearer ${token}`;
    if (previewKey) headers["X-Heavens-Preview-Key"] = String(previewKey);
    return headers;
  }

  async function requestStepNarration(step, { signal, alignBeats = true, polish = false, chartFacts = null } = {}) {
    const audioCfg = step?.audioSource || {};
    const cacheKey = String(audioCfg.cacheKey || step?.clipId || "");
    const memKey = `${cacheKey}:${hashScriptKey(step?.narrationScript || "")}`;
    const fallback = (reason, status = null, code = null) => ({
      ok: false,
      mode: "captioned_instrument",
      fallbackMode: "captioned_instrument",
      cacheKey,
      reason,
      code,
      status,
    });

    const buildPrebakedSampleResult = () => {
      const url = typeof audioCfg?.sampleAudioUrl === "string" ? audioCfg.sampleAudioUrl.trim() : "";
      if (!url || audioCfg?.sampleAudioScriptMismatch === true) return null;
      // Never claim word-level exact alignment when wordTimings are absent (honest estimated fractions only)
      const alignedBeats = Array.isArray(step.beats)
        ? step.beats.map((b, idx) => ({
            index: idx,
            atFrac: Number(b.atFrac ?? 0),
            estSec: Number(b.estSec ?? 0),
            matched: false,
            exact: false,
            estimated: true,
            anchorPhrase: b.anchorPhrase || "",
          }))
        : null;
      return {
        ok: true,
        mode: "voiced_instrument",
        prebakedSample: true,
        audioUrl: url,
        mimeType: "audio/mpeg",
        durationSec: step.estSec,
        wordTimings: null,
        alignedBeats,
        cacheHit: true,
        cacheKey,
        expiresAt: null,
      };
    };

    if (!step || !step.narrationScript) return fallback("missing_script");
    if (signal?.aborted) return fallback("aborted");

    if (stepCache.has(memKey)) {
      const cached = stepCache.get(memKey);
      if (isCacheEntryFresh(cached)) {
        if (cached.alignedBeats) applyAlignedBeatsToStep(step, cached.alignedBeats, cached.durationSec);
        return cached;
      }
      stepCache.delete(memKey);
    }

    const doFetch = fetchImpl;
    if (typeof doFetch !== "function") return fallback("fetch_unavailable");

    let sharedPromise = inflight.get(memKey);
    if (!sharedPromise) {
      const url = narrationEndpoint || resolveHeavensApiUrl(audioCfg.endpoint || "/api/heavens-leda-narration");
      const beatAnchors = Array.isArray(step.beats)
        ? step.beats.map((b, idx) => ({
            index: idx,
            anchorPhrase: b.anchorPhrase || "",
            fallbackAtFrac: b.atFrac,
          }))
        : [];

      const payload = {
        voiceId: audioCfg.voiceId || "leda-v1",
        cacheKey,
        clipId: step.clipId,
        script: step.narrationScript,
        wpm: 155,
        alignBeats: Boolean(alignBeats && beatAnchors.length > 0),
        beatAnchors,
        polish: Boolean(polish),
        chartFacts: polish && chartFacts ? chartFacts : undefined,
      };

      // Intentionally do NOT attach a single caller's AbortSignal to the shared inflight promise
      sharedPromise = (async () => {
        try {
          const headers = await resolveHeaders();
          if (
            typeof window !== "undefined" &&
            window.PathfindrAuth?.initialized &&
            !headers.Authorization &&
            !headers["X-Heavens-Preview-Key"]
          ) {
            return buildPrebakedSampleResult() || fallback("auth_required", 401, "UNAUTHORIZED");
          }
          let res = await doFetch(url, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
          });
          // Local static dev server fallback: if /api/* returns 404 on localhost, call production HTTPS API (CORS-allowed)
          if (
            res &&
            res.status === 404 &&
            !narrationEndpoint &&
            typeof window !== "undefined" &&
            (window.location?.hostname === "localhost" || window.location?.hostname === "127.0.0.1") &&
            url.startsWith("/")
          ) {
            const prodBase = (window.PathfindrConfig?.heavensApiOrigin || PROD_ORIGIN).replace(/\/$/, "");
            res = await doFetch(`${prodBase}${url}`, {
              method: "POST",
              headers,
              body: JSON.stringify(payload),
            });
          }
          const data = await res?.json?.().catch(() => null);
          if (!res || !res.ok) {
            const status = res?.status ?? null;
            if (status === 401) {
              const sampleRes = buildPrebakedSampleResult();
              if (sampleRes) return sampleRes;
            }
            const code = data?.code || (status === 401 ? "UNAUTHORIZED" : status === 403 ? "ENTITLEMENT_REQUIRED" : null);
            const reason =
              status === 401 ? "auth_required" :
              status === 403 ? "entitlement_required" :
              "endpoint_unavailable";
            return fallback(reason, status, code);
          }
          if (!data || !data.audioUrl) {
            return fallback("invalid_audio_response", res.status);
          }
          const result = {
            ok: true,
            mode: "voiced_instrument",
            audioUrl: data.audioUrl,
            mimeType: data.mimeType || "audio/wav",
            durationSec: Number.isFinite(Number(data.durationSec)) && Number(data.durationSec) > 0
              ? Number(data.durationSec)
              : step.estSec,
            wordTimings: Array.isArray(data.wordTimings) ? data.wordTimings : null,
            alignedBeats: Array.isArray(data.alignedBeats) ? data.alignedBeats : null,
            finalScript: typeof data.finalScript === "string" && data.finalScript.trim()
              ? data.finalScript
              : null,
            polished: Boolean(data.polished),
            cacheHit: Boolean(data.cacheHit),
            cacheKey: data.cacheKey || cacheKey,
            expiresAt: data.expiresAt || null,
          };
          stepCache.set(memKey, result);
          return result;
        } catch {
          return fallback("network_fallback");
        } finally {
          inflight.delete(memKey);
        }
      })();
      inflight.set(memKey, sharedPromise);
    }

    // Race against caller-local AbortSignal without killing shared inflight work for other callers
    const result = await (signal
      ? new Promise((resolve) => {
          if (signal.aborted) return resolve(fallback("aborted"));
          const onAbort = () => resolve(fallback("aborted"));
          signal.addEventListener("abort", onAbort, { once: true });
          sharedPromise.then((res) => {
            signal.removeEventListener("abort", onAbort);
            resolve(res);
          });
        })
      : sharedPromise);

    if (result?.ok) {
      if (result.finalScript && step && typeof step === "object") {
        const prevScript = step.narrationScript;
        if (!step.caption || step.caption === prevScript) {
          step.caption = result.finalScript;
        }
        step.narrationScript = result.finalScript;
      }
      if (result.alignedBeats) {
        applyAlignedBeatsToStep(step, result.alignedBeats, result.durationSec);
      }
    }
    return result;
  }

  function prefetchNextStep(lessons, lessonIdx, stepIdx, opts = {}) {
    if (!Array.isArray(lessons) || !lessons.length) return null;
    const curLesson = lessons[lessonIdx];
    let nextStep = null;
    if (curLesson && stepIdx + 1 < curLesson.steps.length) {
      nextStep = curLesson.steps[stepIdx + 1];
    } else if (lessonIdx + 1 < lessons.length && lessons[lessonIdx + 1]?.steps?.length) {
      nextStep = lessons[lessonIdx + 1].steps[0];
    }
    if (!nextStep || nextStep.audioSource?.kind !== "on_demand_tts") return null;
    return requestStepNarration(nextStep, opts);
  }

  async function deliverTourToAccount(compiledTour, { synthesizeSteps = [0], signal } = {}) {
    const doFetch = fetchImpl;
    if (typeof doFetch !== "function") return { ok: false, reason: "fetch_unavailable" };
    const url = guideEndpoint || resolveHeavensApiUrl("/api/heavens-personal-guide");
    try {
      const headers = await resolveHeaders();
      const sanitizedLessons = (compiledTour.lessons || []).map((lesson) => ({
        ...lesson,
        steps: (lesson.steps || []).map((st) => {
          if (!st?.audioSource) return st;
          const { audioUrl: _dropUrl, expiresAt: _dropExp, ...cleanAudioSource } = st.audioSource;
          return { ...st, audioSource: cleanAudioSource };
        }),
      }));
      const res = await doFetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "deliver",
          tour: {
            schemaVersion: compiledTour.schemaVersion,
            mode: compiledTour.mode,
            chartSignature: compiledTour.chartSignature,
            displayName: compiledTour.displayName,
            dateStr: compiledTour.dateStr,
            timeUnknown: compiledTour.timeUnknown,
            chartFacts: compiledTour.chartFacts,
            lessons: sanitizedLessons,
          },
          synthesizeSteps,
        }),
        signal,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          status: res.status,
          code: data?.code || null,
          error: data?.error || "Account delivery failed",
          qa: data?.qa || null,
        };
      }
      return data;
    } catch (err) {
      return { ok: false, reason: err?.name === "AbortError" ? "aborted" : "network_error" };
    }
  }

  async function listAccountGuides({ signal } = {}) {
    const doFetch = fetchImpl;
    if (typeof doFetch !== "function") return { ok: false, guides: [] };
    const url = guideEndpoint || resolveHeavensApiUrl("/api/heavens-personal-guide");
    try {
      const headers = await resolveHeaders();
      const res = await doFetch(url, { method: "GET", headers, signal });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) return { ok: false, status: res.status, guides: [] };
      return data;
    } catch {
      return { ok: false, guides: [] };
    }
  }

  async function deleteAccountGuide(guideId, { signal } = {}) {
    const doFetch = fetchImpl;
    if (typeof doFetch !== "function" || !guideId) return { ok: false, deleted: false };
    const base = guideEndpoint || resolveHeavensApiUrl("/api/heavens-personal-guide");
    const sep = base.includes("?") ? "&" : "?";
    const url = `${base}${sep}id=${encodeURIComponent(guideId)}`;
    try {
      const headers = await resolveHeaders();
      const res = await doFetch(url, { method: "DELETE", headers, signal });
      const data = await res.json().catch(() => null);
      return { ok: Boolean(res.ok && data?.ok), deleted: Boolean(data?.deleted), status: res.status };
    } catch {
      return { ok: false, deleted: false };
    }
  }

  return {
    requestStepNarration,
    prefetchNextStep,
    deliverTourToAccount,
    listAccountGuides,
    deleteAccountGuide,
    clearMemoryCache: () => stepCache.clear(),
  };
}
