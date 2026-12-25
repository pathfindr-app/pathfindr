/**
 * Optional, muted-by-default Web Audio harmonic engine using Cousto orbital octaves
 * and Ptolemaic superparticular aspect ratios (`d / (d - 1)` from `CONSENSUS_ASPECTS`).
 *
 * Uses a zero-allocation persistent 2-voice synth graph (root + harmonic interval)
 * so playback and scrubbing glide smoothly via AudioParam `setTargetAtTime` with
 * zero oscillator churn, zero GC pauses, and rock-solid iOS WebKit & Android support.
 */

import {
  computeCoustoFrequencies,
  getPtolemaicAspectRatio,
} from "./ephemeris-sampler.js";

const SILENT_GAIN = 0.0001;
const MASTER_LEVEL = 0.28;
const ROOT_LEVEL = 0.24;
const HARM_RATIO_LEVEL = 0.16;
const HARM_UNISON_LEVEL = 0.14;

export function createWaveformSonification() {
  const coustoTable = computeCoustoFrequencies();
  let ctx = null;
  let masterGain = null;
  let analyser = null;
  let scopeData = null;
  let voices = null;
  let enabled = false;
  let currentAspect = null;
  let currentBaseBody = "Saturn";
  let suspendTimer = null;
  let unlocked = false;

  function clearSuspendTimer() {
    if (suspendTimer !== null) {
      clearTimeout(suspendTimer);
      suspendTimer = null;
    }
  }

  function ensureContext() {
    if (ctx) return ctx;
    const Ctor =
      typeof window !== "undefined"
        ? window.AudioContext || window.webkitAudioContext
        : null;
    if (!Ctor) return null;

    try {
      ctx = new Ctor({ latencyHint: "interactive" });
    } catch {
      ctx = new Ctor();
    }

    const now = ctx.currentTime;
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(SILENT_GAIN, now);

    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.76;
    scopeData = new Uint8Array(analyser.fftSize);

    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    // Persistent 2-voice synth pool created ONCE: zero node creation/disposal during Play.
    const baseFreq = coustoTable[currentBaseBody]?.freqHz ?? coustoTable.Saturn?.freqHz ?? 147.85;

    const rootOsc = ctx.createOscillator();
    const rootFilter = ctx.createBiquadFilter();
    const rootGain = ctx.createGain();
    rootOsc.type = "sine";
    rootOsc.frequency.setValueAtTime(baseFreq, now);
    rootFilter.type = "lowpass";
    rootFilter.frequency.setValueAtTime(1400, now);
    rootGain.gain.setValueAtTime(ROOT_LEVEL, now);
    rootOsc.connect(rootFilter);
    rootFilter.connect(rootGain);
    rootGain.connect(masterGain);

    const harmOsc = ctx.createOscillator();
    const harmFilter = ctx.createBiquadFilter();
    const harmGain = ctx.createGain();
    harmOsc.type = "triangle";
    harmOsc.frequency.setValueAtTime(baseFreq * 1.5, now);
    harmFilter.type = "lowpass";
    harmFilter.frequency.setValueAtTime(860, now);
    harmGain.gain.setValueAtTime(SILENT_GAIN, now);
    harmOsc.connect(harmFilter);
    harmFilter.connect(harmGain);
    harmGain.connect(masterGain);

    rootOsc.start(now);
    harmOsc.start(now);

    voices = {
      rootOsc,
      rootFilter,
      rootGain,
      harmOsc,
      harmFilter,
      harmGain,
      harmType: "triangle",
    };

    return ctx;
  }

  function unlockSync() {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    try {
      if (audioCtx.state === "suspended" || audioCtx.state === "interrupted") {
        audioCtx.resume().catch(() => {});
      }
      if (!unlocked) {
        // iOS WebKit & Android Chrome synchronous 1-sample silent prime inside user gesture.
        const buf = audioCtx.createBuffer(1, 1, audioCtx.sampleRate || 22050);
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(audioCtx.destination);
        src.start(0);
        unlocked = true;
      }
    } catch {
      // Headless or restricted context; fail softly without throwing.
    }
    return true;
  }

  function applyVoiceTargets(baseBody, aspectName, immediate = false) {
    if (!ctx || !voices || !masterGain) return;
    const baseFreq = coustoTable[baseBody]?.freqHz ?? coustoTable.Saturn?.freqHz ?? 147.85;
    const ratio = aspectName ? getPtolemaicAspectRatio(aspectName) : null;
    const now = ctx.currentTime;
    const freqTau = immediate ? 0.015 : 0.065;
    const gainTau = immediate ? 0.02 : 0.075;

    try {
      voices.rootOsc.frequency.setTargetAtTime(baseFreq, now, freqTau);
      voices.rootGain.gain.setTargetAtTime(ROOT_LEVEL, now, gainTau);

      if (ratio !== null && ratio > 1.0) {
        if (voices.harmType !== "triangle") {
          voices.harmOsc.type = "triangle";
          voices.harmFilter.frequency.setTargetAtTime(860, now, 0.04);
          voices.harmType = "triangle";
        }
        voices.harmOsc.frequency.setTargetAtTime(baseFreq * ratio, now, freqTau);
        voices.harmGain.gain.setTargetAtTime(HARM_RATIO_LEVEL, now, gainTau);
      } else if (ratio === 1.0) {
        // Conjunction unison shimmer (gentle 0.8 Hz acoustic beat).
        if (voices.harmType !== "sine") {
          voices.harmOsc.type = "sine";
          voices.harmFilter.frequency.setTargetAtTime(1400, now, 0.04);
          voices.harmType = "sine";
        }
        voices.harmOsc.frequency.setTargetAtTime(baseFreq + 0.8, now, freqTau);
        voices.harmGain.gain.setTargetAtTime(HARM_UNISON_LEVEL, now, gainTau);
      } else {
        voices.harmGain.gain.setTargetAtTime(SILENT_GAIN, now, gainTau);
      }

      if (enabled) {
        masterGain.gain.setTargetAtTime(MASTER_LEVEL, now, immediate ? 0.03 : 0.07);
      }
    } catch {
      // Ignore AudioParam errors during context teardown.
    }
  }

  function ensureResumed() {
    if (!enabled || !ctx) return;
    if (ctx.state === "suspended" || ctx.state === "interrupted") {
      try {
        ctx.resume().catch(() => {});
      } catch {
        // Ignore resume errors outside gesture.
      }
    }
  }

  function setEnabled(next) {
    const flag = Boolean(next);
    if (flag === enabled) {
      if (enabled) ensureResumed();
      return enabled;
    }
    enabled = flag;
    clearSuspendTimer();

    if (enabled) {
      unlockSync();
      applyVoiceTargets(currentBaseBody, currentAspect, true);
    } else if (ctx && masterGain) {
      const now = ctx.currentTime;
      try {
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(SILENT_GAIN, now, 0.015);
      } catch {
        // Ignore if closing.
      }
      suspendTimer = setTimeout(() => {
        suspendTimer = null;
        if (!enabled && ctx && ctx.state === "running") {
          ctx.suspend().catch(() => {});
        }
      }, 65);
    }
    return enabled;
  }

  function updateHarmony(baseBody, aspectName = null) {
    const nextBody = baseBody && coustoTable[baseBody] ? baseBody : currentBaseBody;
    const nextAspect = aspectName || null;
    const changed = nextBody !== currentBaseBody || nextAspect !== currentAspect;
    currentBaseBody = nextBody;
    currentAspect = nextAspect;
    if (enabled && changed) {
      applyVoiceTargets(currentBaseBody, currentAspect, false);
    }
  }

  function handleVisibilityChange(hidden) {
    if (!ctx) return;
    clearSuspendTimer();
    if (hidden) {
      if (masterGain) {
        try {
          masterGain.gain.cancelScheduledValues(ctx.currentTime);
          masterGain.gain.setTargetAtTime(SILENT_GAIN, ctx.currentTime, 0.012);
        } catch {
          // Ignore.
        }
      }
      if (ctx.state === "running") {
        ctx.suspend().catch(() => {});
      }
    } else if (enabled) {
      ctx.resume().catch(() => {});
      applyVoiceTargets(currentBaseBody, currentAspect, true);
    }
  }

  function getWaveformSamples() {
    if (!enabled || !analyser || !scopeData || !ctx || ctx.state !== "running") return null;
    analyser.getByteTimeDomainData(scopeData);
    return scopeData;
  }

  function getTable() {
    return coustoTable;
  }

  function dispose() {
    enabled = false;
    clearSuspendTimer();
    if (voices) {
      try {
        voices.rootOsc.stop();
        voices.harmOsc.stop();
        voices.rootOsc.disconnect();
        voices.rootFilter.disconnect();
        voices.rootGain.disconnect();
        voices.harmOsc.disconnect();
        voices.harmFilter.disconnect();
        voices.harmGain.disconnect();
      } catch {
        // Already stopped.
      }
      voices = null;
    }
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
      masterGain = null;
      analyser = null;
      scopeData = null;
    }
  }

  return {
    isEnabled: () => enabled,
    isRunning: () => Boolean(enabled && ctx && ctx.state === "running"),
    setEnabled,
    ensureResumed,
    updateHarmony,
    handleVisibilityChange,
    getWaveformSamples,
    getTable,
    dispose,
  };
}
