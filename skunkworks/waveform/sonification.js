/**
 * Optional, muted-by-default Web Audio harmonic engine using Cousto orbital octaves
 * and Ptolemaic superparticular aspect ratios (`d / (d - 1)` from `CONSENSUS_ASPECTS`).
 * Provides live `AnalyserNode` (`fftSize: 512`) time-domain samples only when enabled.
 */

import {
  computeCoustoFrequencies,
  getPtolemaicAspectRatio,
} from "./ephemeris-sampler.js";

export function createWaveformSonification() {
  const coustoTable = computeCoustoFrequencies();
  let ctx = null;
  let masterGain = null;
  let analyser = null;
  let scopeData = null;
  let activeOscs = [];
  let enabled = false;
  let currentAspect = null;
  let currentBaseBody = "Saturn";

  function ensureContext() {
    if (ctx) return ctx;
    const Ctor =
      typeof window !== "undefined"
        ? window.AudioContext || window.webkitAudioContext
        : null;
    if (!Ctor) return null;
    ctx = new Ctor();
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.72;
    scopeData = new Uint8Array(analyser.fftSize);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);
    return ctx;
  }

  function unlockSync() {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    try {
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      // iOS WebKit synchronous silent buffer prime inside the user gesture handler.
      const buf = audioCtx.createBuffer(1, 1, 22050);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(audioCtx.destination);
      src.start(0);
    } catch {
      // Headless or restricted context; fail softly without throwing.
    }
    return true;
  }

  function stopVoices(fast = false) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const tau = fast ? 0.015 : 0.04;
    const stopDelay = fast ? 0.04 : 0.14;
    const toStop = activeOscs;
    activeOscs = [];
    for (const voice of toStop) {
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setTargetAtTime(0.0001, now, tau);
        voice.osc.stop(now + stopDelay);
        const cleanupMs = Math.ceil((stopDelay + 0.05) * 1000);
        setTimeout(() => {
          try {
            voice.osc.disconnect();
            voice.filter.disconnect();
            voice.gain.disconnect();
          } catch {
            // Already disconnected.
          }
        }, cleanupMs);
      } catch {
        // Already stopped.
      }
    }
  }

  function startVoices(baseBody, aspectName) {
    if (!enabled || !ctx || !masterGain) return;
    stopVoices();
    const baseFreq = coustoTable[baseBody]?.freqHz ?? coustoTable.Saturn?.freqHz ?? 147.85;
    const ratio = aspectName ? getPtolemaicAspectRatio(aspectName) : null;
    const now = ctx.currentTime;

    const specs = [{ freq: baseFreq, amp: 0.24, type: "sine" }];
    if (ratio !== null && ratio > 1.0) {
      specs.push({ freq: baseFreq * ratio, amp: 0.16, type: "triangle" });
    } else if (ratio === 1.0) {
      // Conjunction unison shimmer (gentle 0.8 Hz acoustic beat).
      specs.push({ freq: baseFreq + 0.8, amp: 0.14, type: "sine" });
    }

    for (const s of specs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      osc.type = s.type;
      osc.frequency.setValueAtTime(s.freq, now);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(s.type === "triangle" ? 900 : 1400, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.setTargetAtTime(s.amp, now, 0.08);
      osc.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      osc.start(now);
      activeOscs.push({ osc, gain: g, filter: lp });
    }

    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(0.28, now, 0.08);
  }

  function setEnabled(next) {
    const flag = Boolean(next);
    if (flag === enabled) return enabled;
    enabled = flag;
    if (enabled) {
      unlockSync();
      startVoices(currentBaseBody, currentAspect);
    } else {
      stopVoices(true);
      if (ctx && masterGain) {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
      }
      if (ctx && ctx.state === "running") {
        ctx.suspend().catch(() => {});
      }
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
      startVoices(currentBaseBody, currentAspect);
    }
  }

  function handleVisibilityChange(hidden) {
    if (!ctx) return;
    if (hidden) {
      stopVoices(true);
      if (ctx.state === "running") ctx.suspend().catch(() => {});
    } else if (enabled) {
      ctx.resume().catch(() => {});
      startVoices(currentBaseBody, currentAspect);
    }
  }

  function getWaveformSamples() {
    if (!enabled || !analyser || !scopeData) return null;
    analyser.getByteTimeDomainData(scopeData);
    return scopeData;
  }

  function getTable() {
    return coustoTable;
  }

  function dispose() {
    enabled = false;
    stopVoices();
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    updateHarmony,
    handleVisibilityChange,
    getWaveformSamples,
    getTable,
    dispose,
  };
}
