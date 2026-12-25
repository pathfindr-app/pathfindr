/**
 * ESM Module Web Worker wrapping Pathfindr SSOT ephemeris sampling and return/station scans.
 * Transfers Float64Array and Uint8Array backing buffers zero-copy to the main thread.
 */

import {
  sampleScopeTracks,
  scanNatalReturns,
  scanRetrogradeStations,
} from "./ephemeris-sampler.js";

self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== "object" || msg.type !== "sample") return;

  const {
    requestId,
    scope,
    jdStart,
    jdEnd,
    bodies,
    nodeMode,
    natalChart,
  } = msg;

  try {
    const sampled = sampleScopeTracks({
      scope,
      jdStart,
      jdEnd,
      bodies,
      nodeMode,
    });
    const returns = scanNatalReturns(natalChart, jdStart, jdEnd, bodies, nodeMode);
    // Station markers are rendered only in 1-year scope; skip 90y full scan for fast startup.
    const stations = scope === "year" ? scanRetrogradeStations(jdStart, jdEnd, bodies) : [];

    const transferList = [];
    for (const track of Object.values(sampled.tracks)) {
      transferList.push(track.jdUtc.buffer, track.lonDeg.buffer, track.isRx.buffer);
    }

    self.postMessage(
      {
        type: "sampled",
        requestId,
        sampled,
        returns,
        stations,
      },
      transferList
    );
  } catch (err) {
    self.postMessage({
      type: "error",
      requestId,
      message: err?.message || "Ephemeris worker failed",
    });
  }
});
