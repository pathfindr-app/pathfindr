import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  PROVENANCE_METHOD_LABELS,
  addBoundedSetKey,
  computeNatalHighlightState,
  describeProvenanceMethod,
  getItemReadingKey,
  isExpandableReadingItem,
  makeReadingContextKey,
  makeWhyStorageKey,
  matchGlobalAspectItem,
  normalizeReadingKeyToken,
  resolveReadingRowAction,
} from "../src/ui/reading-card-state.js";
import {
  computeMultiHorizonReading,
  explainReadingItem,
} from "../src/ephemeris/readings-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

test("normalizeReadingKeyToken strips domain prefixes and maps classical angle/node aliases", () => {
  assert.equal(normalizeReadingKeyToken("Natal Ascendant"), "ascendant");
  assert.equal(normalizeReadingKeyToken("Your Rising"), "ascendant");
  assert.equal(normalizeReadingKeyToken("asc"), "ascendant");
  assert.equal(normalizeReadingKeyToken("DSC"), "descendant");
  assert.equal(normalizeReadingKeyToken("desc"), "descendant");
  assert.equal(normalizeReadingKeyToken("Medium Coeli"), "midheaven");
  assert.equal(normalizeReadingKeyToken("MC"), "midheaven");
  assert.equal(normalizeReadingKeyToken("IC"), "imumcoeli");
  assert.equal(normalizeReadingKeyToken("Live True Node"), "northnode");
  assert.equal(normalizeReadingKeyToken("Rahu"), "northnode");
  assert.equal(normalizeReadingKeyToken("Ketu"), "southnode");
  assert.equal(normalizeReadingKeyToken("north_node"), "northnode");
});

test("makeReadingContextKey matches aliases, sorts global & natal pairs, unifies rx/bodyA, guards transit false-twins, and isolates passages", () => {
  const fromMh = {
    kind: "transit_aspect",
    transitPlanet: "Venus",
    natalLabel: "Natal Rising",
    aspectName: "Conjunction",
  };
  const fromBrief = {
    kind: "aspect",
    transitBodyName: "Venus",
    natalBodyName: "Ascendant",
    aspectName: "Conjunction",
  };
  assert.equal(
    makeReadingContextKey({ kind: "natal_aspect", hit: fromMh }),
    makeReadingContextKey({ kind: "natal_aspect", hit: fromBrief })
  );

  // Global overhead pairs match regardless of ordering or omitted hit.kind
  const g1 = makeReadingContextKey({ kind: "natal_aspect", hit: { kind: "global_aspect", bodyA: "Venus", bodyB: "Mars", aspectName: "Trine" } });
  const g2 = makeReadingContextKey({ kind: "natal_aspect", hit: { bodyA: "Mars", bodyB: "Venus", aspectName: "Trine" } }, { isGlobalAspect: true });
  assert.equal(g1, g2);
  assert.equal(g1, "aspect:global_aspect:mars:venus:trine");

  // Reversed natal_aspect pairs also sort deterministically
  const n1 = makeReadingContextKey({ kind: "natal_aspect", hit: { kind: "natal_aspect", bodyA: "Venus", bodyB: "Jupiter", aspectName: "Sextile", isTransit: false } });
  const n2 = makeReadingContextKey({ kind: "natal_aspect", hit: { kind: "natal_aspect", bodyA: "Jupiter", bodyB: "Venus", aspectName: "Sextile", isTransit: false } });
  assert.equal(n1, n2);
  assert.equal(n1, "aspect:natal_aspect:jupiter:venus:sextile");

  // False-twin guard: natal_aspect with isTransit: true must classify as transit, not natal_aspect
  const transitTwin = makeReadingContextKey({
    kind: "natal_aspect",
    hit: { kind: "natal_aspect", transitPlanet: "Venus", natalLabel: "Natal Jupiter", aspectName: "Sextile", isTransit: true },
  });
  assert.match(transitTwin, /^aspect:transit:/);
  assert.notEqual(transitTwin, n1);

  // Station & natal_retrograde & outlook type:* unify on rx:<planet>, including bodyA fallback
  assert.equal(
    getItemReadingKey({ kind: "station", transitPlanet: "Jupiter" }),
    getItemReadingKey({ kind: "natal_retrograde", transitBodyName: "Jupiter" })
  );
  assert.equal(
    getItemReadingKey({ type: "retrograde_active", planet: "Jupiter" }),
    "rx:jupiter"
  );
  assert.equal(
    getItemReadingKey({ type: "station_retrograde", planet: "Mercury" }),
    "rx:mercury"
  );
  assert.equal(
    getItemReadingKey({ type: "station_direct", planet: "Saturn" }),
    "rx:saturn"
  );
  assert.equal(
    makeReadingContextKey({ kind: "natal_aspect", hit: { type: "retrograde_active", planet: "Venus" } }),
    "rx:venus"
  );
  assert.equal(
    getItemReadingKey({ kind: "natal_retrograde", bodyA: "Mercury" }),
    "rx:mercury"
  );
  assert.equal(
    makeReadingContextKey({ kind: "natal_aspect", hit: { kind: "station", bodyA: "Saturn" } }),
    "rx:saturn"
  );

  // it.isGlobalAspect === true routes through global_aspect key normalization
  assert.equal(
    getItemReadingKey({ isGlobalAspect: true, bodyA: "Saturn", bodyB: "Mars", aspectName: "Square" }),
    "aspect:global_aspect:mars:saturn:square"
  );

  // Multi-passage hits in 7d/30d windows stay distinct (peakJdUtc & exactJdUtc)
  const pass1 = getItemReadingKey({
    kind: "transit_aspect",
    transitPlanet: "Moon",
    natalLabel: "Natal Saturn",
    aspectName: "Square",
    isExactPeakInWindow: true,
    peakJdUtc: 2461400.12,
  });
  const pass2 = getItemReadingKey({
    kind: "transit_aspect",
    transitPlanet: "Moon",
    natalLabel: "Natal Saturn",
    aspectName: "Square",
    isExactPeakInWindow: true,
    exactJdUtc: 2461428.45,
  });
  assert.notEqual(pass1, pass2);

  // Bogus short numeric ID suffix (e.g. t_202612) must NOT be treated as a JD passage bucket
  const plainA = getItemReadingKey({
    kind: "transit_aspect",
    transitPlanet: "Mars",
    natalLabel: "Natal Sun",
    aspectName: "Trine",
    id: "mars_sun_t_202612",
  });
  const plainB = getItemReadingKey({
    kind: "transit_aspect",
    transitPlanet: "Mars",
    natalLabel: "Natal Sun",
    aspectName: "Trine",
  });
  assert.equal(plainA, plainB);

  // Genuine 9-digit scaled JD suffix IS preserved as a passage bucket
  const scaledJd = getItemReadingKey({
    kind: "transit_aspect",
    transitPlanet: "Mars",
    natalLabel: "Natal Sun",
    aspectName: "Trine",
    id: "mars_sun_246140012",
  });
  assert.match(scaledJd, /:p246140012$/);

  // Ingress distinguishes toSign properly; lunation distinguishes sign/phase
  assert.notEqual(
    getItemReadingKey({ kind: "ingress", transitPlanet: "Sun", fromSign: "Sagittarius", toSign: "Capricorn" }),
    getItemReadingKey({ kind: "ingress", transitPlanet: "Sun", fromSign: "Capricorn", toSign: "Aquarius" })
  );
  assert.notEqual(
    getItemReadingKey({ kind: "lunation", transitPlanet: "Moon", sign: "Cancer", phaseName: "Full Moon" }),
    getItemReadingKey({ kind: "lunation", transitPlanet: "Moon", sign: "Capricorn", phaseName: "New Moon" })
  );

  // Live vs Natal placements stay strictly isolated
  assert.notEqual(
    makeReadingContextKey({ kind: "natal_placement", bodyName: "Sun", isLive: true }),
    makeReadingContextKey({ kind: "natal_placement", bodyName: "Sun", isLive: false })
  );
});

test("resolveReadingRowAction & isExpandableReadingItem keep render chevrons and click dispatch in 1:1 sync", () => {
  assert.equal(resolveReadingRowAction({ kind: "lunation", transitPlanet: "Moon", sign: "Cancer" }), null);
  assert.equal(resolveReadingRowAction({ kind: "ingress", transitPlanet: "Sun", toSign: "Capricorn" }), null);
  assert.equal(resolveReadingRowAction({ kind: "station" }), null);
  assert.equal(isExpandableReadingItem({ kind: "station" }), false);

  // bodyA-only station / natal_retrograde / outlook alert types
  assert.deepEqual(resolveReadingRowAction({ kind: "station", bodyA: "Mercury" }), { type: "retrograde", planet: "Mercury" });
  assert.deepEqual(resolveReadingRowAction({ kind: "natal_retrograde", bodyA: "Saturn" }), { type: "retrograde", planet: "Saturn" });
  assert.deepEqual(resolveReadingRowAction({ type: "retrograde_active", planet: "Jupiter" }), { type: "retrograde", planet: "Jupiter" });
  assert.deepEqual(resolveReadingRowAction({ type: "station_direct", planet: "Uranus" }), { type: "retrograde", planet: "Uranus" });
  assert.equal(isExpandableReadingItem({ kind: "natal_retrograde", bodyA: "Saturn" }), true);

  // natalLabel: null items with natalBodyName / bodyB still resolve cleanly
  assert.deepEqual(
    resolveReadingRowAction({ kind: "global_aspect", bodyA: "Mars", bodyB: "Jupiter", aspectName: "Trine", natalLabel: null }),
    { type: "aspect", actor: "Mars", target: "Jupiter", isGlobalAspect: true }
  );
  assert.deepEqual(
    resolveReadingRowAction({ kind: "natal_aspect", transitPlanet: "Venus", natalBodyName: "Moon", natalLabel: null, aspectName: "Sextile" }),
    { type: "aspect", actor: "Venus", target: "Moon", isGlobalAspect: false }
  );
  assert.equal(isExpandableReadingItem({ kind: "global_aspect", bodyA: "Sun", bodyB: "Saturn", aspectName: "Square" }), true);
  // Missing target must NOT claim expandability
  assert.equal(isExpandableReadingItem({ kind: "global_aspect", bodyA: "Sun", aspectName: "Square" }), false);
  assert.equal(isExpandableReadingItem(null), false);
});

test("matchGlobalAspectItem disambiguates multi-passage peaks by JD/orb proximity and rejects distant future peaks", () => {
  const pool = [
    { kind: "global_aspect", id: "moon_mars_sq_early", bodyA: "Moon", bodyB: "Mars", aspectName: "Square", isExactPeakInWindow: true, peakJdUtc: 2461401.0, orbDeg: 0.1, currentOrbDeg: 4.8 },
    { kind: "global_aspect", id: "moon_mars_sq_live", bodyA: "Mars", bodyB: "Moon", aspectName: "Square", isExactPeakInWindow: false, orbDeg: 0.4, currentOrbDeg: 0.4 },
    { kind: "global_aspect", id: "moon_mars_sq_late", bodyA: "Moon", bodyB: "Mars", aspectName: "Square", isExactPeakInWindow: true, peakJdUtc: 2461428.0, orbDeg: 0.0, currentOrbDeg: 7.2 },
  ];

  // Live alignment (no JD, orbDeg 0.45) must bind live row, NOT early future peak
  assert.equal(matchGlobalAspectItem({ bodyA: "Moon", bodyB: "Mars", aspectName: "Square", orbDeg: 0.45 }, pool)?.id, "moon_mars_sq_live");

  // Explicit JD alignment binds matching passage
  assert.equal(matchGlobalAspectItem({ bodyA: "Moon", bodyB: "Mars", aspectName: "Square", peakJdUtc: 2461427.8 }, pool)?.id, "moon_mars_sq_late");

  // Distant peak with orb delta > 1.5° returns null instead of leaking wrong provenance
  assert.equal(
    matchGlobalAspectItem({ bodyA: "Moon", bodyB: "Mars", aspectName: "Square", orbDeg: 0.5 }, [pool[2]]),
    null
  );

  // Ambiguous query (no JD, no orb) with multiple window peaks refuses to guess
  assert.equal(matchGlobalAspectItem({ bodyA: "Moon", bodyB: "Mars", aspectName: "Square" }, pool), null);

  // Future peak with currentOrbDeg: null MUST NOT match live alignment via exact-peak orbDeg
  assert.equal(
    matchGlobalAspectItem(
      { bodyA: "Moon", bodyB: "Mars", aspectName: "Square", orbDeg: 0.05 },
      [{ kind: "global_aspect", id: "future_null_cur", bodyA: "Moon", bodyB: "Mars", aspectName: "Square", isExactPeakInWindow: true, peakJdUtc: 2461428.0, orbDeg: 0.02, currentOrbDeg: null }]
    ),
    null
  );
});

test("computeNatalHighlightState enforces strict Law 3 / Today-vs-Natal domain isolation and accurate aria roles", () => {
  // Global overhead alignment NEVER highlights Natal Chart buttons
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", isGlobalAspect: true, hit: { kind: "global_aspect", bodyA: "Mars", bodyB: "Jupiter" } }, "Mars"),
    { isLit: false, isDirectPlacement: false, isLinkedHighlight: false }
  );

  // station & natal_retrograde sky-motion guides NEVER highlight natal planet buttons
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "natal_retrograde", bodyA: "Mercury", natalLabel: "Mercury" } }, "Mercury"),
    { isLit: false, isDirectPlacement: false, isLinkedHighlight: false }
  );
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "station", bodyA: "Saturn", natalLabel: "Saturn" } }, "Saturn"),
    { isLit: false, isDirectPlacement: false, isLinkedHighlight: false }
  );
  assert.deepEqual(
    computeNatalHighlightState({ kind: "retrograde_guide", planetName: "Jupiter" }, "Jupiter"),
    { isLit: false, isDirectPlacement: false, isLinkedHighlight: false }
  );

  // Live sky placement NEVER highlights Natal placement button
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_placement", isLive: true, bodyName: "Sun" }, "Sun"),
    { isLit: false, isDirectPlacement: false, isLinkedHighlight: false }
  );

  // Natal placement sets isDirectPlacement=true (aria-expanded) only for matching body
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_placement", isLive: false, bodyName: "Rising" }, "Ascendant"),
    { isLit: true, isDirectPlacement: true, isLinkedHighlight: false }
  );

  // Live transit highlights ONLY the natal target (linked highlight), NEVER the transiting planet's natal twin
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "transit_aspect", transitPlanet: "Venus", natalLabel: "Natal Ascendant", isTransit: true } }, "Venus"),
    { isLit: false, isDirectPlacement: false, isLinkedHighlight: false }
  );
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "transit_aspect", transitPlanet: "Venus", natalLabel: "Natal Ascendant", isTransit: true } }, "Ascendant"),
    { isLit: true, isDirectPlacement: false, isLinkedHighlight: true }
  );

  // False-twin natal_aspect with isTransit: true only highlights natal target, NOT transit actor
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "natal_aspect", bodyA: "Venus", bodyB: "Jupiter", isTransit: true } }, "Venus"),
    { isLit: false, isDirectPlacement: false, isLinkedHighlight: false }
  );
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "natal_aspect", bodyA: "Venus", bodyB: "Jupiter", isTransit: true } }, "Jupiter"),
    { isLit: true, isDirectPlacement: false, isLinkedHighlight: true }
  );

  // Natal-to-natal aspect links both endpoints as linked highlights
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "natal_aspect", bodyA: "Venus", bodyB: "Jupiter", isTransit: false } }, "Venus"),
    { isLit: true, isDirectPlacement: false, isLinkedHighlight: true }
  );
  assert.deepEqual(
    computeNatalHighlightState({ kind: "natal_aspect", hit: { kind: "natal_aspect", bodyA: "Venus", bodyB: "Jupiter", isTransit: false } }, "Jupiter"),
    { isLit: true, isDirectPlacement: false, isLinkedHighlight: true }
  );
});

test("matchGlobalAspectItem & real readings-engine global reading share provenance and ? open-state keys", () => {
  const reading = computeMultiHorizonReading({
    mode: "global",
    horizon: "7d",
    observationDate: "2026-12-23T18:00:00Z",
    latDeg: 20.8987,
    lonDeg: -156.47,
    tzOffsetStr: "-10:00",
  });
  assert.equal(reading.asOf.latDeg, 20.8987, "computeMultiHorizonReading must honor deterministic latDeg");
  assert.equal(reading.asOf.lonDeg, -156.47, "computeMultiHorizonReading must honor deterministic lonDeg");
  assert.equal(reading.asOf.observerAvailable, true);
  assert.ok(String(reading.asOf.isoUtc || "").startsWith("2026-12-23T18:00"), `Expected deterministic UTC epoch 2026-12-23T18:00, got ${reading.asOf.isoUtc}`);
  const pool = [
    ...(Array.isArray(reading?.items) ? reading.items : []),
    ...(Array.isArray(reading?.sections?.globalAspectPeaks) ? reading.sections.globalAspectPeaks : []),
  ];
  const sampleGlobal = pool.find((it) => it && (it.kind === "global_aspect" || (it.bodyA && it.bodyB && it.aspectName)));
  assert.ok(sampleGlobal, "Expected real readings-engine 7d global reading to contain at least one global aspect");

  const reversedAlignment = {
    bodyA: sampleGlobal.bodyB || sampleGlobal.natalBodyName,
    bodyB: sampleGlobal.bodyA || sampleGlobal.transitBodyName,
    aspectName: sampleGlobal.aspectName,
    peakJdUtc: sampleGlobal.peakJdUtc ?? sampleGlobal.exactJdUtc,
    orbDeg: sampleGlobal.currentOrbDeg ?? sampleGlobal.orbDeg,
  };
  const matched = matchGlobalAspectItem(reversedAlignment, pool);
  assert.ok(matched, "matchGlobalAspectItem must match reversed body ordering");

  const cardKey = makeWhyStorageKey(matched, { profileScope: "p1", mode: "local", isGlobalAspect: true });
  const heroKey = makeWhyStorageKey(matched, { profileScope: "p1", mode: "local", isGlobalAspect: true });
  assert.equal(cardKey, heroKey);

  const why = explainReadingItem(matched);
  assert.ok(why.whyText && !why.whyText.includes("_"), `explainReadingItem leaked snake_case in whyText: ${why.whyText}`);
});

test("makeWhyStorageKey shares card/hero state, scopes by profile, mode, and isGlobalAspect, and addBoundedSetKey enforces FIFO cap", () => {
  const cardKey = makeWhyStorageKey(
    { kind: "transit_aspect", transitPlanet: "Venus", natalLabel: "Natal Rising", aspectName: "Conjunction" },
    { profileScope: "u1", mode: "local" }
  );
  const heroKey = makeWhyStorageKey(
    { kind: "aspect", transitBodyName: "Venus", natalBodyName: "Ascendant", aspectName: "Conjunction" },
    { profileScope: "u1", mode: "local" }
  );
  assert.equal(cardKey, heroKey);

  const globalKey = makeWhyStorageKey(
    { bodyA: "Venus", bodyB: "Ascendant", aspectName: "Conjunction" },
    { profileScope: "u1", mode: "local", isGlobalAspect: true }
  );
  assert.notEqual(globalKey, cardKey);

  const birthKey = makeWhyStorageKey(
    { kind: "aspect", transitBodyName: "Venus", natalBodyName: "Ascendant", aspectName: "Conjunction" },
    { profileScope: "u1", mode: "birth" }
  );
  const otherProfileKey = makeWhyStorageKey(
    { kind: "aspect", transitBodyName: "Venus", natalBodyName: "Ascendant", aspectName: "Conjunction" },
    { profileScope: "u2", mode: "local" }
  );
  assert.notEqual(cardKey, birthKey);
  assert.notEqual(cardKey, otherProfileKey);

  const s = new Set();
  for (let i = 0; i < 65; i++) addBoundedSetKey(s, `k${i}`, 60);
  assert.equal(s.size, 60);
  assert.equal(s.has("k0"), false);
  assert.equal(s.has("k64"), true);
});

test("describeProvenanceMethod covers every registered solver ID without leaking raw snake_case", () => {
  for (const id of Object.keys(PROVENANCE_METHOD_LABELS)) {
    const label = describeProvenanceMethod(id);
    assert.doesNotMatch(label, /_/, `Method label must not contain underscores: ${label}`);
    assert.ok(label.length >= 12);
  }
  assert.doesNotMatch(describeProvenanceMethod("some_unknown_solver_id"), /_/);
});

test("Static CSS & markup guardrails for ARIA-pure flex ?, SSOT click dispatch, scroll cues, Sun contrast, and whisper clearance", () => {
  const styles = fs.readFileSync(path.join(HEAVENS_ROOT, "styles.css"), "utf8");
  const mobileCss = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const desktopCss = fs.readFileSync(path.join(HEAVENS_ROOT, "desktop-ui.css"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/stearns-margins.js"), "utf8");
  const mobileJs = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const appJs = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const rulesDb = fs.readFileSync(path.join(HEAVENS_ROOT, "src/data/classical-rules-db.js"), "utf8");
  const indexHtml = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");

  assert.match(marginsSrc, /btn\.setAttribute\("aria-label",\s*"Why this\? View geometry and sources"\)/);
  assert.match(marginsSrc, /btn\.setAttribute\("aria-controls",\s*panelId\)/);
  assert.match(marginsSrc, /body\.hidden\s*=\s*!initiallyOpen/);
  assert.match(marginsSrc, /body\.hidden\s*=\s*!next/);
  assert.match(marginsSrc, /\.reading-item-head\s*\{[^}]*display:\s*flex;/);
  assert.match(marginsSrc, /\.reading-hero-row\s*\{[^}]*display:\s*flex;/);
  assert.match(marginsSrc, /\.reading-why-body\[hidden\]\s*\{[^}]*display:\s*none\s*!important;/);
  assert.match(marginsSrc, /\.st-row-chev\s*\{[^}]*align-self:\s*flex-start;/);
  assert.doesNotMatch(marginsSrc, /sum\.textContent\s*=\s*"Why this\?"/);
  assert.doesNotMatch(marginsSrc, /text-decoration-style:\s*dotted/);
  assert.match(marginsSrc, /attachCollapsibleHero\(/);
  assert.match(marginsSrc, /isExpandableReadingItem\(/);
  assert.match(marginsSrc, /isRetrograde:\s*bodyARx\s*\}\)/);
  assert.equal((marginsSrc.match(/resolveReadingRowAction\(/g) || []).length >= 4, true, "All 4 list click handlers must share resolveReadingRowAction");
  assert.match(marginsSrc, /renderReadingInsertBody\(\);[\s\S]*?finally\s*\{\s*notifySheetLayoutChanged\(\);/);
  assert.match(marginsSrc, /matchGlobalAspectItem\(/);
  assert.match(marginsSrc, /heavens:sheet-layout-changed/);
  assert.match(mobileJs, /heavens:sheet-layout-changed/);
  assert.match(mobileJs, /scheduleRefreshScrollCue/);
  assert.match(appJs, /collapseFocusedItem\(\)/);
  assert.match(appJs, /!\/\\brx\\b\/i\.test\(labelStr\)/);
  assert.equal((appJs.match(/heavens:sheet-layout-changed/g) || []).length >= 3, true, "collapseFocusedItem and Aspects head toggles must notify scroll cue");
  assert.doesNotMatch(rulesDb, /Tetrabiblos I\.17–21;\s*Tetrabiblos I\.17–21/);
  assert.match(indexHtml, /id="btn-reading-collapse"[^>]*hidden/);

  assert.match(styles, /\.stearns-zoom-overlay\s*\{[^}]*z-index:\s*66;[^}]*touch-action:\s*pan-y;/);
  assert.match(styles, /\.constellation-overlay\s*\{[^}]*z-index:\s*66;/);
  assert.match(styles, /\.dossier-close-btn\s*\{[^}]*z-index:\s*68;/);
  assert.match(styles, /\.share-toast\s*\{[^}]*z-index:\s*72;/);
  assert.match(styles, /\.formula-connector-label\s*\{[^}]*white-space:\s*nowrap;/);
  assert.match(desktopCss, /#fs-floating-panel\s+\.formula-connector-label\s*\{[^}]*white-space:\s*nowrap\s*!important;/);
  assert.doesNotMatch(desktopCss, /#fs-floating-panel\s+\.reading-item-card\.has-why\s*>\s*\.st-transit-row/);
  assert.match(mobileCss, /body\.is-sun\s+#mobile-sheet-body\s+\.reading-why-summary\s*\{[^}]*#6e4209\s*!important;[^}]*opacity:\s*1\s*!important;/);
  assert.match(mobileCss, /body\.is-sun\s+#mobile-sheet-body\s+\.reading-why-summary\.is-open[^{]*\{[^}]*#0e5874\s*!important/);
  assert.doesNotMatch(mobileCss, /#mobile-sheet\s+#mobile-sheet-body\s*\{[^}]*contain:\s*layout/);
  assert.match(mobileCss, /#mobile-sheet\s+#mobile-sheet-body\s*\{[^}]*overflow-x:\s*hidden;[^}]*touch-action:\s*pan-y;/);
  assert.match(mobileCss, /#mobile-sheet\.mobile-sheet\s*\{[^}]*overflow:\s*hidden;/);
  assert.match(mobileCss, /\.stearns-zoom-overlay,[\s\S]*?backdrop-filter:\s*none\s*!important;/);
  assert.match(mobileCss, /\.m-focus-whisper-primary\s*\{[^}]*display:\s*block;[^}]*text-overflow:\s*ellipsis;/);

  // Enforce non-brittle minimum clearance for #mobile-focus-whisper below #mobile-edge-timeline across Today, Birth, and compact heights
  const readOffset = (re, label) => {
    const m = mobileCss.match(re);
    assert.ok(m, `Missing top rule for ${label}`);
    return Number.parseInt(m[1], 10);
  };
  const todayTl = readOffset(/(?<!is-birth-mode\s)#mobile-edge-timeline\.mobile-edge-timeline\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/, "today timeline");
  const birthTl = readOffset(/body\.is-birth-mode\s+#mobile-edge-timeline\.mobile-edge-timeline\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/, "birth timeline");
  const todayBase = readOffset(/(?<!is-birth-mode\s)#mobile-focus-whisper\.mobile-focus-whisper\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/, "today whisper");
  const birthBase = readOffset(/body\.is-birth-mode\s+#mobile-focus-whisper\.mobile-focus-whisper\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/, "birth whisper");
  assert.ok(todayBase - todayTl >= 78, `Today whisper clearance (${todayBase - todayTl}px) must stay >= 78px below timeline`);
  assert.ok(birthBase - birthTl >= 78, `Birth whisper clearance (${birthBase - birthTl}px) must stay >= 78px below timeline`);

  const compactMatch = mobileCss.match(/@media\s*\(max-height:\s*700px\)\s*\{([\s\S]*?)\n  \}/);
  assert.ok(compactMatch, "Missing @media (max-height: 700px) block");
  const compactTodayTl = compactMatch[1].match(/(?<!is-birth-mode\s)#mobile-edge-timeline\.mobile-edge-timeline\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/);
  const compactBirthTl = compactMatch[1].match(/body\.is-birth-mode\s+#mobile-edge-timeline\.mobile-edge-timeline\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/);
  const compactToday = compactMatch[1].match(/(?<!is-birth-mode\s)#mobile-focus-whisper\.mobile-focus-whisper\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/);
  const compactBirth = compactMatch[1].match(/body\.is-birth-mode\s+#mobile-focus-whisper\.mobile-focus-whisper\s*\{[^}]*top:\s*calc\(var\(--m-top-pad\)\s*\+\s*(\d+)px\);/);
  assert.ok(compactToday && compactTodayTl && (Number.parseInt(compactToday[1], 10) - Number.parseInt(compactTodayTl[1], 10)) >= 78, "Compact Today whisper clearance must stay >= 78px below timeline");
  assert.ok(compactBirth && compactBirthTl && (Number.parseInt(compactBirth[1], 10) - Number.parseInt(compactBirthTl[1], 10)) >= 78, "Compact Birth whisper clearance must stay >= 78px below timeline");
});
