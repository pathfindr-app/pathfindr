/**
 * Map of the Heavens — Shared Architecture Contracts (Frozen for Milestone 1)
 * ============================================================================
 * Single source of truth for coordinate conventions, physical sheet geometry,
 * binary catalog formats, shader preset schemas, monotonic 19-layer Z-stack,
 * and multi-target Focus / Isolation state (with continuous 60fps motion).
 *
 * Strictly isolated under `heavens/`. Do NOT mutate files outside `heavens/`.
 */

export const HEAVENS_VERSION = "0.1.0-m1";

// ---------------------------------------------------------------------------
// 1. Canonical Maui Benchmark Instant (matches output/celestial-heavens/REVIEW.md)
// ---------------------------------------------------------------------------
export const MAUI_BENCHMARK = Object.freeze({
  locationName: "MAUI, HAWAI\u02BBI", // genuine U+02BB okina
  titleLocation: "MAUI",
  latDeg: 20.7984,
  lonDeg: -156.3319,
  dateStr: "2026-12-13",
  timeStr: "21:11:15",
  tzOffsetStr: "-10:00",
  tzLabel: "HST",
  // Verified benchmark metrics from scripts/celestial_ephemeris.py & REVIEW.md
  expected: Object.freeze({
    jdUtc: 2461388.79947917,
    lstDeg: 34.456277,
    starCounts: Object.freeze({ 1: 10, 2: 35, 3: 72, 4: 323, 5: 934, total: 1374 }),
    moonAltDeg: 9.1991,
    moonAzDeg: 249.2734,
    moonPhasePct: 22.8,
    moonBrightLimbPaDiscDeg: -7.9525,
    saturnAltDeg: 57.6409,
    saturnAzDeg: 235.2681,
  }),
});

// ---------------------------------------------------------------------------
// 2. Physical 16 x 20 in Sheet Geometry (exact meters, centered at (0, 0))
//    Matches scripts/celestial_layout_engine.py & build_celestial_heavens_blend.py
// ---------------------------------------------------------------------------
export const SHEET = Object.freeze({
  widthM: 0.4064, // 16.000 in
  heightM: 0.5080, // 20.000 in
  aspect: 0.4064 / 0.5080, // exact 4:5 (0.8)
  neatlineOuterInsetM: 0.0175, // 17.5 mm uniform all 4 sides
  neatlineGapM: 0.0032, // 3.2 mm crisp double-stroke channel
  neatlineInnerInsetM: 0.0207, // 20.7 mm uniform all 4 sides
  neatlineOuterStrokeMm: 0.95,
  neatlineInnerStrokeMm: 0.62,
  discCxM: 0.0,
  discCyM: 0.0270,
  discRM: 0.1650, // inner horizon rim (r = 1.0 in disc UV) — balanced breathing room inside double neatline & above Ephemeris
  discOuterRimRM: 0.1678,
  discInnerRimStrokeMm: 0.65,
  discOuterRimStrokeMm: 0.45,
  starClipR: 0.996,
  artClipR: 0.992,
  mwClipR: 0.992,
});

export function uvToMeters(u, v) {
  return [SHEET.discCxM + u * SHEET.discRM, SHEET.discCyM + v * SHEET.discRM];
}

export function metersToUv(xM, yM) {
  return [(xM - SHEET.discCxM) / SHEET.discRM, (yM - SHEET.discCyM) / SHEET.discRM];
}

// ---------------------------------------------------------------------------
// 3. 5-Tier 1850 Asa Smith / Muir Way Star Jewelry Specifications
//    Matches scripts/celestial_layout_engine.py & build_celestial_heavens_blend.py
// ---------------------------------------------------------------------------
export const STAR_TIERS = Object.freeze([
  Object.freeze({ tier: 1, ordinal: "1st", shape: "sunburst_8pt", rays: 8, outerRadiusMm: 3.25, innerRatio: 0.31, diagRatio: 0.73, haloRadiusMm: 3.75, magMax: 1.5 }),
  Object.freeze({ tier: 2, ordinal: "2nd", shape: "starburst_6pt", rays: 6, outerRadiusMm: 2.45, innerRatio: 0.29, diagRatio: 1.00, haloRadiusMm: 2.85, magMax: 2.5 }),
  Object.freeze({ tier: 3, ordinal: "3rd", shape: "cross_star_4pt", rays: 4, outerRadiusMm: 1.70, innerRatio: 0.26, diagRatio: 1.00, haloRadiusMm: 2.05, magMax: 3.5 }),
  Object.freeze({ tier: 4, ordinal: "4th", shape: "diamond_4pt", rays: 4, outerRadiusMm: 1.05, innerRatio: 0.34, diagRatio: 1.00, haloRadiusMm: 1.35, magMax: 4.5 }),
  Object.freeze({ tier: 5, ordinal: "5th", shape: "pinpoint_dot", rays: 0, outerRadiusMm: 0.30, innerRatio: 1.00, diagRatio: 1.00, haloRadiusMm: 0.48, magMax: 5.5 }),
]);

export function starTierForMag(mag) {
  if (mag < 1.5) return 1;
  if (mag < 2.5) return 2;
  if (mag < 3.5) return 3;
  if (mag < 4.5) return 4;
  if (mag < 5.5) return 5;
  return 6;
}

// ---------------------------------------------------------------------------
// 4. Strict Monotonic 19-Layer Z-Stack (Zero Z-Fighting / Zero Inversion)
//    Ported 1:1 from scripts/pathfindr_celestial_studio_ui.py
// ---------------------------------------------------------------------------
export const LAYER_STACK_SPEC = Object.freeze([
  ["graticule",        0.000030, "low",  0.000020],
  ["boundaries",       0.000030, "low",  0.000014],
  ["milky_way",        0.000045, "low",  0.000014],
  ["constellation_art",0.000056, "low",  0.000016],
  ["asterism",         0.000040, "low",  0.000014],
  ["gc_meridian_ko",   0.000004, "flat", 0.000014],
  ["gc_meridian",      0.000068, "low",  0.000012],
  ["gc_equator_ko",    0.000004, "flat", 0.000014],
  ["gc_equator",       0.000068, "low",  0.000012],
  ["gc_ecliptic_ko",   0.000004, "flat", 0.000014],
  ["gc_ecliptic",      0.000068, "low",  0.000012],
  ["star_knockouts",   0.000004, "flat", 0.000016],
  ["stars",            0.000150, "hero", 0.000012],
  ["planet_knockouts", 0.000004, "flat", 0.000016],
  ["planets",          0.000160, "hero", 0.000012],
  ["neatline",         0.000100, "hero", 0.000014],
  ["legend_stars",     0.000150, "hero", 0.000012],
  ["text_knockouts",   0.000004, "flat", 0.000016],
  ["typography",       0.000084, "font", 0.000014],
]);

/**
 * Compute strictly monotonic Z positions and scales for all 19 layers at any emboss in [0, 8].
 * Note: WebGL depth precision uses a scaled visual relief multiplier (Z_SCALE_MULT = 1.0 in meters,
 * camera near=0.05, far=3.0) so float24 depth buffer resolves every layer cleanly with zero fighting.
 */
export function computeLayerZState(emboss) {
  const e = Math.max(0.0, Number(emboss) || 0.0);
  const sLow = Math.max(0.18, 0.16 + 0.18 * e);
  const sHero = Math.max(0.20, 0.25 + 0.52 * e);
  const fontExt = 0.000028 * Math.max(0.18, 0.22 + 0.36 * e);
  const fontBev = 0.000008 * Math.min(1.8, Math.max(0.15, 0.25 + 0.30 * e));

  const state = {};
  let zCursor = 0.000005; // paper surface at Z = 0.0
  let renderOrder = 1;
  for (const [key, localH, grp, gap] of LAYER_STACK_SPEC) {
    const zBot = zCursor + gap;
    let zScale = 1.0;
    let zLoc = zBot;
    let actualH = localH;
    if (grp === "low") {
      zScale = sLow;
      actualH = localH * zScale;
    } else if (grp === "hero") {
      zScale = sHero;
      actualH = localH * zScale;
    } else if (grp === "font") {
      const halfH = fontExt + fontBev;
      zLoc = zBot + halfH;
      actualH = 2.0 * halfH;
    }
    const zTop = zBot + actualH;
    state[key] = {
      zBot,
      zLoc,
      zTop,
      zScale,
      actualH,
      renderOrder: renderOrder++,
    };
    zCursor = zTop;
  }
  return state;
}

// ---------------------------------------------------------------------------
// 5. Binary Catalog Formats (J2000.0 Canonical Unit-Sphere Frame)
//    All binary files are Little-Endian.
// ---------------------------------------------------------------------------
export const CATALOG_FORMATS = Object.freeze({
  /**
   * stars.bin:
   *   Header (16 bytes): magic "HSTR" (4B), version u16, count u32, reserved (6B)
   *   Per star (20 bytes, stride = 20):
   *     f32 ex, f32 ey, f32 ez    (J2000 unit equatorial vector)
   *     i16 mag_x1000             (visual magnitude * 1000)
   *     i16 bv_x1000              (B-V color index * 1000)
   *     u16 con_entity_idx        (1..88 constellation EntityIndex, 0 = none)
   *     u16 flags                 (bit0..2 = tier 1..6, bit3 = hasProperName)
   *   Metadata in sky_meta.json maps starIndex -> { hip, name, bayer, con } for named/bright stars.
   */
  STARS_MAGIC: "HSTR",
  STARS_STRIDE: 20,

  /**
   * constellations.bin:
   *   Header (16 bytes): magic "HCON" (4B), version u16, strokeCount u32, vertexCount u32, reserved u16
   *   Stroke table (strokeCount * 8 bytes):
   *     u16 con_entity_idx        (1..88 EntityIndex matching sky_meta.json)
   *     u8  weight_class          (0 = primary_contour 0.24mm, 1 = secondary 0.18mm, 2 = fine_detail 0.12mm)
   *     u8  flags                 (bit0 = closed)
   *     u32 vert_offset           (starting vertex index; vert_count = next.vert_offset - vert_offset)
   *   Vertex buffer (vertexCount * 6 bytes):
   *     i16 ex_q, i16 ey_q, i16 ez_q  (quantized unit vector * 32767, re-normalized on load/GPU)
   */
  CONSTELLATIONS_MAGIC: "HCON",

  /**
   * milkyway.bin:
   *   Header (16 bytes): magic "HMWY" (4B), version u16, pointCount u32, reserved (6B)
   *   Per stipple (8 bytes):
   *     i16 ex_q, i16 ey_q, i16 ez_q  (J2000 unit sphere * 32767)
   *     u8  size_q                    (0..255 -> 0.10..0.38 mm radius)
   *     u8  alpha_q                   (0..255 -> density/alpha weight)
   */
  MILKYWAY_MAGIC: "HMWY",
});

// ---------------------------------------------------------------------------
// 6. Multi-Target Focus / Isolation System (Entity Index Table: 0..255)
//    Enables selecting 1 or MULTIPLE objects of importance while smoothly
//    dimming non-selected entities AND keeping 60fps sky motion running!
// ---------------------------------------------------------------------------
export const ENTITY_SLOTS = Object.freeze({
  MAX_ENTITIES: 256,
  // 0: Background / uncategorized
  BACKGROUND: 0,
  // 1..88: Constellations (index assigned deterministically in sky_meta.json `constellations[i].entityIndex`)
  CONSTELLATION_BASE: 1,
  // 100..111: Solar System Bodies & Lunar Nodes
  PLANET_BASE: 100,
  PLANET_IDS: Object.freeze({
    Sun: 100,
    Moon: 101,
    Mercury: 102,
    Venus: 103,
    Mars: 104,
    Jupiter: 105,
    Saturn: 106,
    Uranus: 107,
    Neptune: 108,
    Pluto: 109,
  }),
  NORTH_NODE: 110,
  SOUTH_NODE: 111,
  // 120..129: Structural Celestial Features (selectable for isolation!)
  MILKY_WAY: 120,
  ECLIPTIC: 121,
  EQUATOR: 122,
  MERIDIAN: 123,
  GRATICULE: 124,
  BOUNDARIES: 125,
  ZENITH: 126,
  POLE_STAR: 127,
  // 140..255: Hero Named Stars (optional individual star selection in Wave 2)
  HERO_STAR_BASE: 140,
});

/**
 * Focus / Isolation State Machine Helper.
 * Produces a 256-entry Float32Array of smoothly damped per-entity visibility weights
 * (uploaded to a 256x1 RedFormat/RGBAFormat DataTexture uniform `uFocusTex` on the GPU)
 * so dimming & highlighting transitions smoothly at 60fps DURING continuous sky rotation.
 *
 * Semantics:
 *   - When `selectedIds.size === 0` (no isolation active): every entity weight targets `1.0`.
 *   - When `selectedIds.size > 0`:
 *       - Selected entities target `highlightBoost` (e.g., `1.18` for subtle extra luminance/bloom).
 *       - Non-selected entities target `dimLevel` (default `0.16`, configurable `0.05..0.55`).
 *       - Structural frame/neatline stays legible (`>= 0.55`).
 */
export function createFocusController(options = {}) {
  const dimLevel = options.dimLevel ?? 0.16;
  const highlightBoost = options.highlightBoost ?? 1.18;
  const dampSpeed = options.dampSpeed ?? 11.5; // crisp, immediate exponential damping rate (1/sec)

  const selected = new Set(); // Set<number> of entity indices
  const current = new Float32Array(ENTITY_SLOTS.MAX_ENTITIES).fill(1.0);
  const target = new Float32Array(ENTITY_SLOTS.MAX_ENTITIES).fill(1.0);
  let currentDimLevel = dimLevel;
  let dirty = true;

  function recomputeTargets() {
    if (selected.size === 0) {
      target.fill(1.0);
    } else {
      target.fill(currentDimLevel);
      // Keep background subtle
      target[ENTITY_SLOTS.BACKGROUND] = currentDimLevel * 0.75;
      for (const idx of selected) {
        if (idx >= 0 && idx < ENTITY_SLOTS.MAX_ENTITIES) {
          target[idx] = highlightBoost;
        }
      }
    }
    dirty = true;
  }

  return {
    selected,
    weights: current,
    targets: target,
    isActive() {
      return selected.size > 0;
    },
    toggle(entityIdx, multi = true) {
      if (entityIdx == null || entityIdx < 0 || entityIdx >= ENTITY_SLOTS.MAX_ENTITIES) return;
      if (!multi) {
        const hadOnly = selected.size === 1 && selected.has(entityIdx);
        selected.clear();
        if (!hadOnly) selected.add(entityIdx);
      } else if (selected.has(entityIdx)) {
        selected.delete(entityIdx);
      } else {
        selected.add(entityIdx);
      }
      recomputeTargets();
    },
    selectMany(indices) {
      selected.clear();
      for (const idx of indices) {
        if (idx >= 0 && idx < ENTITY_SLOTS.MAX_ENTITIES) selected.add(idx);
      }
      recomputeTargets();
    },
    clear() {
      if (selected.size === 0) return;
      selected.clear();
      recomputeTargets();
    },
    setDimLevel(level) {
      currentDimLevel = Math.max(0.04, Math.min(0.85, Number(level)));
      recomputeTargets();
    },
    getDimLevel() {
      return currentDimLevel;
    },
    /** Advance smooth damping each frame; returns true if any weight changed (needs GPU texture upload). */
    step(dtSec) {
      if (!dirty) return false;
      const alpha = 1.0 - Math.exp(-dampSpeed * Math.min(0.1, Math.max(0.001, dtSec)));
      let maxDelta = 0.0;
      for (let i = 0; i < ENTITY_SLOTS.MAX_ENTITIES; i++) {
        const d = target[i] - current[i];
        if (Math.abs(d) < 1e-4) {
          current[i] = target[i];
        } else {
          current[i] += d * alpha;
          const absD = Math.abs(target[i] - current[i]);
          if (absD > maxDelta) maxDelta = absD;
        }
      }
      if (maxDelta < 1e-4) dirty = false;
      return true;
    },
    /** Immediate snap (useful for headless deterministic QA captures). */
    snap() {
      current.set(target);
      dirty = false;
    },
  };
}
