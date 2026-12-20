import test from "node:test";
import assert from "node:assert/strict";

import {
  RETRO_PERIOD_SEC,
  computeRetrogradeCycleAt,
  svgAspectAngleBadge,
  svgAspectGeometryWheel,
  svgRetrogradeLoopDiagram,
  syncAspectAngleBadge,
  syncAspectGeometryWheel,
  syncRetrogradeLoopDiagram,
} from "../src/ui/aspect-geometry-inset.js";

function makeMockEl(tag, initialAttrs = {}, text = "") {
  const attrs = new Map(Object.entries(initialAttrs));
  return {
    tag,
    textContent: text,
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    _attrs: attrs,
  };
}

function makeMockSvg(rootAttrs, childMap) {
  const root = makeMockEl("svg", rootAttrs);
  root.querySelector = (sel) => childMap[sel] || null;
  return root;
}

test("svgAspectGeometryWheel, svgRetrogradeLoopDiagram, and svgAspectAngleBadge emit live-sync hooks", () => {
  const aspectSvg = svgAspectGeometryWheel({
    transitBody: "Jupiter",
    transitLonDeg: 147.2,
    transitSign: "Leo",
    natalLabel: "Natal Rising",
    natalBodyKey: "Ascendant",
    natalLonDeg: 147.0,
    natalSign: "Leo",
    aspectName: "Conjunction",
    angleDeg: 0,
    orbDeg: 0.2,
    isRetrograde: true,
    ascLonDeg: 122.2,
  });
  assert.match(aspectSvg, /data-agi-mode="aspect"/);
  assert.match(aspectSvg, /data-agi-aspect-key="Conjunction"/);
  assert.match(aspectSvg, /class="agi-anim-conj-wave"/);
  assert.match(aspectSvg, /class="agi-anim-natal-wave"/);
  assert.match(aspectSvg, /class="agi-anim-transit-wave"/);
  assert.match(aspectSvg, /class="agi-anim-rx-bead"/);

  const singleRxSvg = svgAspectGeometryWheel({
    transitBody: "Jupiter",
    transitLonDeg: 147.0,
    transitSign: "Leo",
    natalLonDeg: null,
    isRetrograde: true,
    ascLonDeg: 122.2,
  });
  assert.match(singleRxSvg, /data-agi-mode="single"/);
  assert.match(singleRxSvg, /data-agi-is-rx="1"/);
  assert.match(singleRxSvg, /class="agi-anim-station-rx"/);
  assert.match(singleRxSvg, /class="agi-anim-station-dir"/);
  assert.match(singleRxSvg, /class="agi-anim-badge-sub"/);

  const rxDiagSvg = svgRetrogradeLoopDiagram({
    planetName: "Jupiter",
    signName: "Leo",
    degFormatted: "27° 00'",
  });
  assert.match(rxDiagSvg, /class="agi-rx-ray"/);
  assert.match(rxDiagSvg, /class="agi-rx-earth"/);
  assert.match(rxDiagSvg, /class="agi-rx-planet"/);
  assert.match(rxDiagSvg, /class="agi-rx-sky-dot"/);
  assert.match(rxDiagSvg, /class="agi-rx-pill-text"/);

  const badgeSvg = svgAspectAngleBadge("Retrograde", { size: 30 });
  assert.match(badgeSvg, /data-agi-badge-key="Retrograde"/);
  assert.match(badgeSvg, /class="agi-badge-rx-dot"/);
});

test("computeRetrogradeCycleAt matches Greater Map 9.0s period and phase transitions", () => {
  assert.equal(RETRO_PERIOD_SEC, 9.0);
  const fwd = computeRetrogradeCycleAt(0.9, 0.30, 0.70, 9.0);
  const stRx = computeRetrogradeCycleAt(2.7, 0.30, 0.70, 9.0);
  const midRx = computeRetrogradeCycleAt(4.5, 0.30, 0.70, 9.0);
  const stDir = computeRetrogradeCycleAt(6.3, 0.30, 0.70, 9.0);
  const fwdOut = computeRetrogradeCycleAt(8.1, 0.30, 0.70, 9.0);

  assert.equal(fwd.phase, "forward_in");
  assert.equal(stRx.phase, "station_rx");
  assert.equal(midRx.phase, "retrograde");
  assert.ok(Math.abs(midRx.progress - 0.5) < 1e-6);
  assert.equal(stDir.phase, "station_dir");
  assert.equal(fwdOut.phase, "forward_out");
});

test("syncRetrogradeLoopDiagram locks collinear E->P->S sightline & phase pill to Greater Map state", () => {
  const nodes = {
    ".agi-rx-ray-glow": makeMockEl("line"),
    ".agi-rx-ray": makeMockEl("line"),
    ".agi-rx-sky-wave": makeMockEl("circle"),
    ".agi-rx-sky-halo": makeMockEl("circle"),
    ".agi-rx-sky-dot": makeMockEl("circle"),
    ".agi-rx-planet-halo": makeMockEl("circle"),
    ".agi-rx-planet": makeMockEl("circle"),
    ".agi-rx-earth-wave": makeMockEl("circle"),
    ".agi-rx-earth-halo": makeMockEl("circle"),
    ".agi-rx-earth": makeMockEl("circle"),
    ".agi-rx-sun-halo": makeMockEl("circle"),
    ".agi-rx-pill-bg": makeMockEl("rect"),
    ".agi-rx-pill-text": makeMockEl("text", {}, "Apparent Rx loop"),
    ".agi-rx-station-rx": makeMockEl("polygon"),
    ".agi-rx-station-dir": makeMockEl("polygon"),
  };
  const svg = makeMockSvg({ "data-agi-rx-planet": "Jupiter" }, nodes);

  // At Station Rx (u = rxU), sky dot reaches eastern turnaround (~150.1)
  syncRetrogradeLoopDiagram(svg, {
    demoState: { active: true, mode: "retrograde", elapsedSec: 2.7, progress: 0.30, rawU: 0.30, rxU: 0.30, dirU: 0.70, phase: "station_rx", paused: false },
  });
  const sxStationRx = Number(nodes[".agi-rx-sky-dot"].getAttribute("cx"));
  assert.ok(sxStationRx > 145 && sxStationRx < 155, `Expected Station Rx near 150, got ${sxStationRx}`);
  assert.equal(nodes[".agi-rx-pill-text"].textContent, "Station Rx · Pause");

  // At Mid-Retrograde (u = 0.50), Earth, Planet, and Sky beacon align dead-center at x = 130
  syncRetrogradeLoopDiagram(svg, {
    demoState: { active: true, mode: "retrograde", elapsedSec: 4.5, progress: 0.50, rawU: 0.50, rxU: 0.30, dirU: 0.70, phase: "retrograde", paused: false },
  });
  assert.equal(nodes[".agi-rx-earth"].getAttribute("cx"), "130.00");
  assert.equal(nodes[".agi-rx-planet"].getAttribute("cx"), "130.00");
  assert.equal(nodes[".agi-rx-sky-dot"].getAttribute("cx"), "130.00");
  assert.equal(nodes[".agi-rx-pill-text"].textContent, "Apparent Rx loop");

  // At Station Direct (u = dirU), sky dot reaches western turnaround (~109.9), strictly left of Station Rx!
  syncRetrogradeLoopDiagram(svg, {
    demoState: { active: true, mode: "retrograde", elapsedSec: 6.3, progress: 0.70, rawU: 0.70, rxU: 0.30, dirU: 0.70, phase: "station_dir", paused: false },
  });
  const sxStationDir = Number(nodes[".agi-rx-sky-dot"].getAttribute("cx"));
  assert.ok(sxStationDir > 105 && sxStationDir < 115, `Expected Station Direct near 110, got ${sxStationDir}`);
  assert.ok(sxStationDir < sxStationRx - 30, "Retrograde loop must sweep unmistakably backward");
  assert.equal(nodes[".agi-rx-pill-text"].textContent, "Station Direct");
});

test("syncAspectGeometryWheel & syncAspectAngleBadge animate sweep, sonar waves, and live transit longitude", () => {
  const nodes = {
    ".agi-anim-sector": makeMockEl("path"),
    ".agi-anim-ecliptic-arc": makeMockEl("path"),
    ".agi-anim-arc-gauge": makeMockEl("path"),
    ".agi-anim-leg-natal": makeMockEl("line"),
    ".agi-anim-leg-transit": makeMockEl("line"),
    ".agi-anim-chord-glow": makeMockEl("line"),
    ".agi-anim-chord": makeMockEl("line"),
    ".agi-anim-conj-ring": makeMockEl("circle"),
    ".agi-anim-conj-wave": makeMockEl("circle"),
    ".agi-anim-natal-tick": makeMockEl("line"),
    ".agi-anim-transit-tick": makeMockEl("line"),
    ".agi-anim-natal-wave": makeMockEl("circle"),
    ".agi-anim-natal-ring": makeMockEl("circle"),
    ".agi-anim-natal-halo": makeMockEl("circle"),
    ".agi-anim-natal-shell": makeMockEl("circle"),
    ".agi-anim-natal-core": makeMockEl("circle"),
    ".agi-anim-transit-wave": makeMockEl("circle"),
    ".agi-anim-transit-ring": makeMockEl("circle"),
    ".agi-anim-transit-halo": makeMockEl("circle"),
    ".agi-anim-transit-shell": makeMockEl("circle"),
    ".agi-anim-transit-core": makeMockEl("circle"),
    ".agi-anim-badge-ring": makeMockEl("circle"),
    ".agi-anim-orb-text": makeMockEl("text", {}, "1.0° orb"),
    ".agi-anim-chord-grad": makeMockEl("linearGradient"),
    ".agi-anim-cyan-halo-grad": makeMockEl("radialGradient"),
    ".agi-anim-rx-halo-grad": makeMockEl("radialGradient"),
  };
  const wheelSvg = makeMockSvg({
    "data-agi-mode": "aspect",
    "data-agi-anchor-lon": "120",
    "data-agi-transit-lon": "147",
    "data-agi-natal-lon": "146",
    "data-agi-aspect-key": "Conjunction",
    "data-agi-is-rx": "0",
    "data-agi-transit-body": "Jupiter",
  }, nodes);

  syncAspectGeometryWheel(wheelSvg, {
    demoState: { active: true, mode: "aspect", elapsedSec: 0.4, sweepFrac: 0.65, paused: false },
    skyState: { planets: [{ name: "Jupiter", eclLonDeg: 148.5 }] },
    mode: "local",
    liveTransitSync: true,
  });
  const rWaveA = Number(nodes[".agi-anim-natal-wave"].getAttribute("r"));
  assert.ok(rWaveA > 6.5, `Expected expanded sonar wave, got ${rWaveA}`);
  assert.equal(nodes[".agi-anim-orb-text"].textContent, "2.5° orb");

  const badgeNodes = {
    ".agi-badge-rim": makeMockEl("circle"),
    ".agi-badge-pulse": makeMockEl("circle"),
    ".agi-badge-wave": makeMockEl("circle"),
  };
  const badgeSvg = makeMockSvg({ "data-agi-badge-key": "Conjunction" }, badgeNodes);
  syncAspectAngleBadge(badgeSvg, { demoState: { active: true, mode: "aspect", elapsedSec: 0.9 } });
  assert.ok(Number(badgeNodes[".agi-badge-wave"].getAttribute("r")) > 4.0);
});
