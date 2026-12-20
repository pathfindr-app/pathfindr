/**
 * Map of the Heavens — Museum-Grade Visual Presets & Color Utilities
 * ==================================================================
 * Ported 1:1 from `scripts/pathfindr_celestial_studio_ui.py` (`PRESETS`)
 * and tuned for Pathfindr's HalfFloatType 2.75-sigma circular HDR bloom.
 *
 * Strictly isolated under `heavens/src/render/`.
 */

export const DEFAULT_PRESET_ID = "ASA_SMITH_1850";

/**
 * Convert sRGB hex string (`#rrggbb`) to linear RGB triplet `[r, g, b]` in `[0, 1]`.
 * Matches Blender's `hex_to_linear_rgba` IEC 61966-2-1 transfer function.
 */
export function hexToLinearRgb(hex) {
  const clean = String(hex || "#000000").trim().replace(/^#/, "");
  const r8 = parseInt(clean.slice(0, 2), 16) || 0;
  const g8 = parseInt(clean.slice(2, 4), 16) || 0;
  const b8 = parseInt(clean.slice(4, 6), 16) || 0;
  return [srgbToLinear(r8 / 255), srgbToLinear(g8 / 255), srgbToLinear(b8 / 255)];
}

export function srgbToLinear(c) {
  if (c <= 0.04045) return c / 12.92;
  return Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c) {
  const v = Math.max(0, Math.min(1, c));
  if (v <= 0.0031308) return v * 12.92;
  return 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

export function lerpLinearRgb(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function linearRgbToHex(rgb) {
  const toHex = (c) =>
    Math.round(linearToSrgb(c) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

/** Shortest-arc degree interpolation for azimuth angles. */
function lerpAngleDeg(a, b, t) {
  let diff = ((b - a + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

export const PRESETS = Object.freeze({
  ASA_SMITH_1850: Object.freeze({
    id: "ASA_SMITH_1850",
    label: "1850 Asa Smith Archival",
    // Cotton-rag substrate calibrated post-ACESFilmic to match render_archival_full.png
    // (target mean RGB ~[39-42, 38-41, 35-37], bg_std ~[2.6-3.4])
    paper: Object.freeze({
      baseHex: "#2d2c28",
      mottleHex: "#41403b",
      roughness: 0.93,
      specular: 0.12,
      grain: 0.56,
      plateDebossDepth: 0.00022,
      bumpStrength: 0.28,
      backdropHex: "#0e0e0d",
      maxLum: 0.175,
    }),
    // Aged cream burin ink palette
    ink: Object.freeze({
      primaryHex: "#dfd5bd",      // Stars, Neatline, Labels
      greatCircleHex: "#c8bea6",  // Slim railroad bands
      artHex: "#a69c86",          // Softened archival constellation engravings behind Mag 1-2 starbursts
      stippleHex: "#bdb49d",      // Airy Milky Way hand-stipple river
      graticuleHex: "#797264",    // Quiet RA/Dec hairlines
      boundariesHex: "#6a6458",   // Subdued IAU dashed boundaries
      asterismHex: "#a89f8a",     // Toggleable asterisms
    }),
    // Matte archival letterpress ink (zero metallic sheen)
    foil: Object.freeze({
      metallic: 0.0,
      roughness: 0.88,
      microGrainStrength: 0.06,
      microBumpStrength: 0.05,
    }),
    emboss: 0.30,
    strokeWeight: 0.78,
    starSpectralMix: 0.24,
    opacity: Object.freeze({
      constellation: 0.94,
      asterism: 0.0,
      boundaries: 0.60,
      graticule: 0.55,
      railroad: 0.92,
      milkyWayScale: 1.05,
      milkyWayDensity: 0.92,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 315.0,
      keyElevationDeg: 52.0,
      keyIntensity: 1.00,
      keyColorHex: "#fff7eb",
      fillIntensity: 1.00,
      fillColorHex: "#fbfbfd",
      rimIntensity: 0.15,
      rimColorHex: "#ffebc7",
      ambientIntensity: 0.18,
      ambientColorHex: "#f5f0e6",
      exposure: 0.92,
    }),
    // Whisper-subtle optical starlight bloom ONLY on Mag 1-2 star cores;
    // paper stays < 0.18 luminance and fine ink stays < 0.84 -> ZERO bloom leak.
    bloom: Object.freeze({
      strength: 0.11,
      radius: 0.36,
      threshold: 0.96,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.32,
      starTier2HdrBoost: 1.12,
      starTier3HdrBoost: 1.00,
      moonHdrBoost: 1.10,
      planetHdrBoost: 1.06,
      bevelHdrBoost: 1.00,
      inkHdrCap: 0.78,
    }),
    holo: Object.freeze({
      mode: 0.0,
      nebulaDeepHex: "#020a10",
      nebulaMidHex: "#082938",
      nebulaBrightHex: "#175870",
      cyanAccentHex: "#ebd08e",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.145,
    }),
    duneOrnament: 0.0,
  }),

  GILDED_OBSIDIAN: Object.freeze({
    id: "GILDED_OBSIDIAN",
    label: "Gilded Obsidian Gold Foil",
    // Deep matte obsidian cotton rag calibrated post-ACESFilmic to match render_drip_gold_macro.png
    paper: Object.freeze({
      baseHex: "#202024",
      mottleHex: "#303035",
      roughness: 0.94,
      specular: 0.12,
      grain: 0.62,
      plateDebossDepth: 0.00042,
      bumpStrength: 0.34,
      backdropHex: "#121215",
      maxLum: 0.175,
    }),
    // Hammered 22k antique gold foil palette (warm saturation survives ACESFilmic highlights)
    ink: Object.freeze({
      primaryHex: "#f0be52",      // Hammered 22k antique gold foil
      greatCircleHex: "#dfa946",  // Brushed gold railroad bands
      artHex: "#d29e44",          // Warm brushed champagne gold
      stippleHex: "#deb050",      // Gold dust stipple
      graticuleHex: "#8c7242",    // Muted antique bronze graticule
      boundariesHex: "#766038",   // Subtle bronze IAU bounds
      asterismHex: "#b89048",
    }),
    // Brushed 22k hammered gold foil
    foil: Object.freeze({
      metallic: 0.96,
      roughness: 0.26,
      microGrainStrength: 0.08,
      microBumpStrength: 0.12,
    }),
    emboss: 3.20,
    strokeWeight: 0.92,
    starSpectralMix: 0.34,
    opacity: Object.freeze({
      constellation: 1.0,
      asterism: 0.0,
      boundaries: 0.52,
      graticule: 0.48,
      railroad: 0.95,
      milkyWayScale: 0.98,
      milkyWayDensity: 0.90,
    }),
    // Side-raking gallery key (az 248 deg, el 26 deg) + warm foil rim
    lighting: Object.freeze({
      keyAzimuthDeg: 248.0,
      keyElevationDeg: 26.0,
      keyIntensity: 2.40,
      keyColorHex: "#fff7eb",
      fillIntensity: 0.34,
      fillColorHex: "#fbfbfd",
      rimIntensity: 1.45,
      rimColorHex: "#ffebc7",
      ambientIntensity: 0.10,
      ambientColorHex: "#f5e8cc",
      exposure: 1.06,
    }),
    // Selective 2.75-sigma circular HDR bloom on Mag 1-2 starbursts, Moon crescent,
    // visible planets, and raking specular gold bevel glints.
    bloom: Object.freeze({
      strength: 0.36,
      radius: 0.46,
      threshold: 0.88,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.85,
      starTier2HdrBoost: 1.42,
      starTier3HdrBoost: 1.08,
      moonHdrBoost: 1.45,
      planetHdrBoost: 1.45,
      bevelHdrBoost: 1.48,
      inkHdrCap: 1.15,
    }),
    holo: Object.freeze({
      mode: 0.0,
      nebulaDeepHex: "#020a10",
      nebulaMidHex: "#082938",
      nebulaBrightHex: "#175870",
      cyanAccentHex: "#ebd08e",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.145,
    }),
    duneOrnament: 0.0,
  }),

  AHSOKA_HOLO: Object.freeze({
    id: "AHSOKA_HOLO",
    label: "Ahsoka Hologram",
    // Deep midnight petrol-teal space void matching ahsoka_kf_270_midnight.png
    paper: Object.freeze({
      baseHex: "#020a10",
      mottleHex: "#0b3244",
      roughness: 0.90,
      specular: 0.16,
      grain: 0.48,
      plateDebossDepth: 0.00018,
      bumpStrength: 0.16,
      backdropHex: "#01060a",
      maxLum: 0.175,
    }),
    // Molten suspended-gold hologram linework + subtle Seatos petrol-teal grid
    ink: Object.freeze({
      primaryHex: "#f6cc62",      // Luminous molten gold stars, rim, labels
      greatCircleHex: "#e8ba52",  // Holographic gold railroad bands
      artHex: "#dba644",          // Warm suspended-gold constellation engravings
      stippleHex: "#d6a955",      // Golden-teal stardust Milky Way
      graticuleHex: "#2e6d82",    // Quiet Seatos petrol-teal coordinate grid
      boundariesHex: "#25586b",   // Subdued deep-teal IAU boundaries
      asterismHex: "#f0be4f",     // Glowing gold asterisms
    }),
    foil: Object.freeze({
      metallic: 0.86,
      roughness: 0.24,
      microGrainStrength: 0.14,
      microBumpStrength: 0.14,
    }),
    emboss: 2.20,
    strokeWeight: 0.96,
    starSpectralMix: 0.56,
    opacity: Object.freeze({
      constellation: 1.0,
      asterism: 0.0,
      boundaries: 0.56,
      graticule: 0.54,
      railroad: 0.96,
      milkyWayScale: 1.04,
      milkyWayDensity: 0.95,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 280.0,
      keyElevationDeg: 38.0,
      keyIntensity: 2.25,
      keyColorHex: "#fff4d8",
      fillIntensity: 0.62,
      fillColorHex: "#d8f2ff",
      rimIntensity: 1.55,
      rimColorHex: "#ffdf9e",
      ambientIntensity: 0.20,
      ambientColorHex: "#b8dce8",
      exposure: 1.08,
    }),
    bloom: Object.freeze({
      strength: 0.38,
      radius: 0.48,
      threshold: 0.88,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.95,
      starTier2HdrBoost: 1.48,
      starTier3HdrBoost: 1.12,
      moonHdrBoost: 1.46,
      planetHdrBoost: 1.48,
      bevelHdrBoost: 1.42,
      inkHdrCap: 1.24,
    }),
    holo: Object.freeze({
      mode: 1.0,
      nebulaDeepHex: "#020a10",
      nebulaMidHex: "#082938",
      nebulaBrightHex: "#175870",
      cyanAccentHex: "#5ce0ff",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.145,
    }),
    duneOrnament: 0.0,
  }),

  ROSE_AMETHYST: Object.freeze({
    id: "ROSE_AMETHYST",
    label: "Archival Rose",
    // Flat matte cotton-rag archival paper in soft dusty pastel rose (zero cosmic nebula swirls)
    paper: Object.freeze({
      baseHex: "#6e4756",
      mottleHex: "#875c6d",
      roughness: 0.93,
      specular: 0.12,
      grain: 0.58,
      plateDebossDepth: 0.00024,
      bumpStrength: 0.30,
      backdropHex: "#24151c",
      maxLum: 0.32,
    }),
    // Crisp matte pearl-ivory archival burin ink
    ink: Object.freeze({
      primaryHex: "#fff8fa",      // Crisp pearl-ivory stars, double neatline, labels
      greatCircleHex: "#f4e2ea",  // Soft blush-cream railroad bands
      artHex: "#e3cad5",          // Softened archival pastel-ivory constellation engravings
      stippleHex: "#ebd5df",      // Airy Milky Way hand-stipple river
      graticuleHex: "#ad8496",    // Quiet dusty-rose coordinate grid
      boundariesHex: "#966f81",   // Subdued rosewood IAU boundaries
      asterismHex: "#fff0f5",     // Clean pearl-ivory asterisms
    }),
    // Matte archival letterpress ink (zero metallic sheen)
    foil: Object.freeze({
      metallic: 0.0,
      roughness: 0.88,
      microGrainStrength: 0.06,
      microBumpStrength: 0.05,
    }),
    emboss: 0.32,
    strokeWeight: 0.82,
    starSpectralMix: 0.22,
    opacity: Object.freeze({
      constellation: 0.95,
      asterism: 0.0,
      boundaries: 0.58,
      graticule: 0.54,
      railroad: 0.94,
      milkyWayScale: 1.04,
      milkyWayDensity: 0.92,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 315.0,
      keyElevationDeg: 52.0,
      keyIntensity: 1.05,
      keyColorHex: "#fff7fa",
      fillIntensity: 1.05,
      fillColorHex: "#fdf6f9",
      rimIntensity: 0.16,
      rimColorHex: "#ffe6f0",
      ambientIntensity: 0.22,
      ambientColorHex: "#f5e8ee",
      exposure: 0.96,
    }),
    bloom: Object.freeze({
      strength: 0.12,
      radius: 0.36,
      threshold: 0.96,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.36,
      starTier2HdrBoost: 1.14,
      starTier3HdrBoost: 1.00,
      moonHdrBoost: 1.12,
      planetHdrBoost: 1.08,
      bevelHdrBoost: 1.00,
      inkHdrCap: 0.84,
    }),
    holo: Object.freeze({
      mode: 0.0,
      nebulaDeepHex: "#241323",
      nebulaMidHex: "#542d4d",
      nebulaBrightHex: "#975b85",
      cyanAccentHex: "#f4c2dc",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.22,
    }),
    duneOrnament: 0.0,
  }),

  DUNE_TAROT: Object.freeze({
    id: "DUNE_TAROT",
    label: "Dune Tarot",
    // Sun-baked Arrakis desert-night umber cotton rag + warm spice-amber horizon dusk glow
    paper: Object.freeze({
      baseHex: "#26180d",
      mottleHex: "#412a18",
      roughness: 0.92,
      specular: 0.13,
      grain: 0.62,
      plateDebossDepth: 0.00038,
      bumpStrength: 0.34,
      backdropHex: "#120b06",
      maxLum: 0.21,
    }),
    // Hammered Arrakis desert-brass & burnished spice-gold tarot engraving ink
    ink: Object.freeze({
      primaryHex: "#f5c56b",      // Burnished Arrakis spice-gold stars, tarot filigree, labels
      greatCircleHex: "#e3a448",  // Desert-brass railroad bands
      artHex: "#cf8e3b",          // Warm ochre-gold constellation engravings
      stippleHex: "#e6b15a",      // Drifting Arrakis spice-gold Milky Way
      graticuleHex: "#946838",    // Antique desert-bronze coordinate grid
      boundariesHex: "#78532b",   // Subdued umber IAU boundaries
      asterismHex: "#f8cf7d",     // Luminous spice-gold asterisms
    }),
    foil: Object.freeze({
      metallic: 0.88,
      roughness: 0.27,
      microGrainStrength: 0.10,
      microBumpStrength: 0.13,
    }),
    emboss: 2.65,
    strokeWeight: 0.94,
    starSpectralMix: 0.30,
    opacity: Object.freeze({
      constellation: 1.0,
      asterism: 0.0,
      boundaries: 0.54,
      graticule: 0.52,
      railroad: 0.96,
      milkyWayScale: 1.02,
      milkyWayDensity: 0.94,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 256.0,
      keyElevationDeg: 28.0,
      keyIntensity: 2.30,
      keyColorHex: "#fff2d6",
      fillIntensity: 0.44,
      fillColorHex: "#ffe6c4",
      rimIntensity: 1.50,
      rimColorHex: "#ffc878",
      ambientIntensity: 0.14,
      ambientColorHex: "#f2d6ab",
      exposure: 1.06,
    }),
    bloom: Object.freeze({
      strength: 0.34,
      radius: 0.46,
      threshold: 0.88,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.84,
      starTier2HdrBoost: 1.42,
      starTier3HdrBoost: 1.08,
      moonHdrBoost: 1.46,
      planetHdrBoost: 1.44,
      bevelHdrBoost: 1.44,
      inkHdrCap: 1.16,
    }),
    holo: Object.freeze({
      mode: 0.46,
      nebulaDeepHex: "#180f08",
      nebulaMidHex: "#482a13",
      nebulaBrightHex: "#7d4a1e",
      cyanAccentHex: "#49c6ff",   // Eyes-of-Ibad spice-sapphire active focus accent
      shimmerStrength: 0.0,
      dustOpacity: 0.26,          // Subtle drifting Arrakis spice motes
      nebulaMaxLum: 0.20,
    }),
    duneOrnament: 1.0,
  }),

  CELESTIAL_EMERALD: Object.freeze({
    id: "CELESTIAL_EMERALD",
    label: "Archival Sage",
    // Calm, soft archival botanical-emerald cotton-rag paper (zero cosmic nebula swirls)
    paper: Object.freeze({
      baseHex: "#3a6855",
      mottleHex: "#4c7d68",
      roughness: 0.93,
      specular: 0.11,
      grain: 0.56,
      plateDebossDepth: 0.00024,
      bumpStrength: 0.28,
      backdropHex: "#1b3329",
      maxLum: 0.33,
    }),
    // Crisp matte warm cream-ivory burin ink (high legibility on soft botanical emerald)
    ink: Object.freeze({
      primaryHex: "#fffdf6",      // Crisp archival ivory stars, double neatline, labels
      greatCircleHex: "#f3ecda",  // Slim cream railroad bands
      artHex: "#e0d8c2",          // Softened archival botanical-atlas constellation engravings
      stippleHex: "#eae2ce",      // Airy Milky Way hand-stipple river
      graticuleHex: "#a7c5b6",    // Quiet sage-slate coordinate grid
      boundariesHex: "#92b2a2",   // Subdued botanical IAU boundaries
      asterismHex: "#fcf7e8",
    }),
    // Matte archival letterpress ink (zero metallic sheen)
    foil: Object.freeze({
      metallic: 0.0,
      roughness: 0.88,
      microGrainStrength: 0.06,
      microBumpStrength: 0.05,
    }),
    emboss: 0.32,
    strokeWeight: 0.82,
    starSpectralMix: 0.24,
    opacity: Object.freeze({
      constellation: 0.95,
      asterism: 0.0,
      boundaries: 0.58,
      graticule: 0.54,
      railroad: 0.94,
      milkyWayScale: 1.04,
      milkyWayDensity: 0.92,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 315.0,
      keyElevationDeg: 52.0,
      keyIntensity: 1.04,
      keyColorHex: "#fff8ea",
      fillIntensity: 1.04,
      fillColorHex: "#f5fbf7",
      rimIntensity: 0.16,
      rimColorHex: "#ffefc8",
      ambientIntensity: 0.20,
      ambientColorHex: "#e6f0ea",
      exposure: 0.95,
    }),
    bloom: Object.freeze({
      strength: 0.12,
      radius: 0.36,
      threshold: 0.96,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.34,
      starTier2HdrBoost: 1.14,
      starTier3HdrBoost: 1.00,
      moonHdrBoost: 1.12,
      planetHdrBoost: 1.08,
      bevelHdrBoost: 1.00,
      inkHdrCap: 0.82,
    }),
    holo: Object.freeze({
      mode: 0.0,
      nebulaDeepHex: "#05130f",
      nebulaMidHex: "#0f3429",
      nebulaBrightHex: "#205c48",
      cyanAccentHex: "#9fe8cc",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.185,
    }),
    duneOrnament: 0.0,
  }),

  COSMIC_ROSE: Object.freeze({
    id: "COSMIC_ROSE",
    label: "Cosmic Rose Nebula",
    paper: Object.freeze({
      baseHex: "#311b2e",
      mottleHex: "#4f2c4a",
      roughness: 0.90,
      specular: 0.14,
      grain: 0.46,
      plateDebossDepth: 0.00022,
      bumpStrength: 0.20,
      backdropHex: "#1b101b",
      maxLum: 0.26,
    }),
    ink: Object.freeze({
      primaryHex: "#fff9fc",
      greatCircleHex: "#f6e5f0",
      artHex: "#e3c7da",
      stippleHex: "#f0d8e8",
      graticuleHex: "#b68dab",
      boundariesHex: "#9b7492",
      asterismHex: "#fff0f8",
    }),
    foil: Object.freeze({
      metallic: 0.24,
      roughness: 0.40,
      microGrainStrength: 0.06,
      microBumpStrength: 0.07,
    }),
    emboss: 1.15,
    strokeWeight: 0.90,
    starSpectralMix: 0.18,
    opacity: Object.freeze({
      constellation: 0.98,
      asterism: 0.0,
      boundaries: 0.56,
      graticule: 0.54,
      railroad: 0.96,
      milkyWayScale: 1.04,
      milkyWayDensity: 0.92,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 300.0,
      keyElevationDeg: 46.0,
      keyIntensity: 1.55,
      keyColorHex: "#fff7fb",
      fillIntensity: 0.92,
      fillColorHex: "#fdf4fa",
      rimIntensity: 0.72,
      rimColorHex: "#ffdcf0",
      ambientIntensity: 0.24,
      ambientColorHex: "#f2dce9",
      exposure: 1.04,
    }),
    bloom: Object.freeze({
      strength: 0.24,
      radius: 0.42,
      threshold: 0.92,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.56,
      starTier2HdrBoost: 1.26,
      starTier3HdrBoost: 1.05,
      moonHdrBoost: 1.28,
      planetHdrBoost: 1.24,
      bevelHdrBoost: 1.12,
      inkHdrCap: 0.98,
    }),
    holo: Object.freeze({
      mode: 0.86,
      nebulaDeepHex: "#241323",
      nebulaMidHex: "#542d4d",
      nebulaBrightHex: "#975b85",
      cyanAccentHex: "#f4b4dd",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.26,
    }),
    duneOrnament: 0.0,
  }),

  COSMIC_EMERALD: Object.freeze({
    id: "COSMIC_EMERALD",
    label: "Cosmic Emerald Nebula",
    paper: Object.freeze({
      baseHex: "#0c201a",
      mottleHex: "#17372d",
      roughness: 0.91,
      specular: 0.14,
      grain: 0.52,
      plateDebossDepth: 0.00028,
      bumpStrength: 0.24,
      backdropHex: "#040d0a",
      maxLum: 0.185,
    }),
    ink: Object.freeze({
      primaryHex: "#f3e0b2",
      greatCircleHex: "#dec58a",
      artHex: "#bfa775",
      stippleHex: "#d8c698",
      graticuleHex: "#467a66",
      boundariesHex: "#366151",
      asterismHex: "#f5e4b8",
    }),
    foil: Object.freeze({
      metallic: 0.70,
      roughness: 0.34,
      microGrainStrength: 0.08,
      microBumpStrength: 0.10,
    }),
    emboss: 1.95,
    strokeWeight: 0.90,
    starSpectralMix: 0.32,
    opacity: Object.freeze({
      constellation: 0.98,
      asterism: 0.0,
      boundaries: 0.54,
      graticule: 0.52,
      railroad: 0.94,
      milkyWayScale: 1.02,
      milkyWayDensity: 0.92,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 288.0,
      keyElevationDeg: 38.0,
      keyIntensity: 2.00,
      keyColorHex: "#fff7e2",
      fillIntensity: 0.64,
      fillColorHex: "#e6fff4",
      rimIntensity: 1.18,
      rimColorHex: "#ffe6b8",
      ambientIntensity: 0.18,
      ambientColorHex: "#d4efe2",
      exposure: 1.04,
    }),
    bloom: Object.freeze({
      strength: 0.28,
      radius: 0.44,
      threshold: 0.90,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.70,
      starTier2HdrBoost: 1.34,
      starTier3HdrBoost: 1.06,
      moonHdrBoost: 1.36,
      planetHdrBoost: 1.34,
      bevelHdrBoost: 1.28,
      inkHdrCap: 1.08,
    }),
    holo: Object.freeze({
      mode: 0.72,
      nebulaDeepHex: "#05130f",
      nebulaMidHex: "#0f3429",
      nebulaBrightHex: "#205c48",
      cyanAccentHex: "#7ef0c8",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.185,
    }),
    duneOrnament: 0.0,
  }),

  CELESTIAL_SKY: Object.freeze({
    id: "CELESTIAL_SKY",
    label: "Archival Sky",
    // Flat matte cotton-rag archival paper in calm slate sky blue (zero cosmic nebula swirls)
    paper: Object.freeze({
      baseHex: "#396889",
      mottleHex: "#4d7fa1",
      roughness: 0.93,
      specular: 0.11,
      grain: 0.56,
      plateDebossDepth: 0.00024,
      bumpStrength: 0.28,
      backdropHex: "#152836",
      maxLum: 0.36,
    }),
    // Crisp matte cloud-white & pearl-ivory archival burin ink
    ink: Object.freeze({
      primaryHex: "#ffffff",      // Crisp cloud-white stars, double neatline, labels
      greatCircleHex: "#ecf6fd",  // Airy sky-ivory railroad bands
      artHex: "#d5e9f7",          // Softened pale ice-blue constellation engravings
      stippleHex: "#e3f2fc",      // Delicate Milky Way hand-stipple river
      graticuleHex: "#9bc3de",    // Quiet cerulean coordinate grid
      boundariesHex: "#84b0cf",   // Subdued sky IAU boundaries
      asterismHex: "#f4faff",     // Clean cloud-white asterisms
    }),
    // Matte archival letterpress ink (zero metallic sheen)
    foil: Object.freeze({
      metallic: 0.0,
      roughness: 0.88,
      microGrainStrength: 0.06,
      microBumpStrength: 0.05,
    }),
    emboss: 0.32,
    strokeWeight: 0.84,
    starSpectralMix: 0.16,
    opacity: Object.freeze({
      constellation: 0.96,
      asterism: 0.0,
      boundaries: 0.58,
      graticule: 0.54,
      railroad: 0.95,
      milkyWayScale: 1.04,
      milkyWayDensity: 0.92,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 315.0,
      keyElevationDeg: 52.0,
      keyIntensity: 1.05,
      keyColorHex: "#f7fbff",
      fillIntensity: 1.05,
      fillColorHex: "#f5fbff",
      rimIntensity: 0.16,
      rimColorHex: "#e4f4ff",
      ambientIntensity: 0.24,
      ambientColorHex: "#e8f4fc",
      exposure: 0.96,
    }),
    bloom: Object.freeze({
      strength: 0.10,
      radius: 0.34,
      threshold: 0.96,
      smoothWidth: 0.28,
      starTier1HdrBoost: 1.32,
      starTier2HdrBoost: 1.12,
      starTier3HdrBoost: 1.00,
      moonHdrBoost: 1.10,
      planetHdrBoost: 1.08,
      bevelHdrBoost: 1.00,
      inkHdrCap: 0.86,
    }),
    holo: Object.freeze({
      mode: 0.0,
      nebulaDeepHex: "#152b3b",
      nebulaMidHex: "#2d5775",
      nebulaBrightHex: "#5a8eb3",
      cyanAccentHex: "#fff2b8",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.24,
    }),
    duneOrnament: 0.0,
  }),

  ARCHIVAL_SUN: Object.freeze({
    id: "ARCHIVAL_SUN",
    label: "Archival Sun",
    // Flat matte cotton-rag archival paper in warm sunlit light yellow with deep sepia copperplate ink
    paper: Object.freeze({
      baseHex: "#e8d278",
      mottleHex: "#f4e396",
      roughness: 0.94,
      specular: 0.08,
      grain: 0.56,
      plateDebossDepth: 0.00024,
      bumpStrength: 0.26,
      backdropHex: "#bfaa54",
      maxLum: 0.80,
    }),
    // Deep antique espresso-sepia copperplate engraving ink (high contrast on sunlit yellow paper)
    ink: Object.freeze({
      primaryHex: "#261d10",      // Crisp espresso-sepia stars, double neatline, labels
      greatCircleHex: "#3a2d19",  // Deep walnut railroad bands
      artHex: "#5c4a2b",          // Classic umber constellation engravings
      stippleHex: "#6f5b37",      // Warm sepia Milky Way hand-stipple river
      graticuleHex: "#9b8756",    // Quiet antique-ochre coordinate grid
      boundariesHex: "#8d794a",   // Subdued ochre-umber IAU boundaries
      asterismHex: "#362916",     // Clean espresso asterisms
    }),
    // Matte archival copperplate ink (zero metallic sheen)
    foil: Object.freeze({
      metallic: 0.0,
      roughness: 0.92,
      microGrainStrength: 0.05,
      microBumpStrength: 0.04,
    }),
    emboss: 0.28,
    strokeWeight: 0.86,
    starSpectralMix: 0.0,
    opacity: Object.freeze({
      constellation: 0.96,
      asterism: 0.0,
      boundaries: 0.62,
      graticule: 0.56,
      railroad: 0.95,
      milkyWayScale: 1.04,
      milkyWayDensity: 0.88,
    }),
    lighting: Object.freeze({
      keyAzimuthDeg: 315.0,
      keyElevationDeg: 54.0,
      keyIntensity: 1.02,
      keyColorHex: "#fffdf4",
      fillIntensity: 1.04,
      fillColorHex: "#fffcf2",
      rimIntensity: 0.12,
      rimColorHex: "#fff7dc",
      ambientIntensity: 0.26,
      ambientColorHex: "#fcf6e0",
      exposure: 0.94,
    }),
    bloom: Object.freeze({
      strength: 0.0,
      radius: 0.30,
      threshold: 0.98,
      smoothWidth: 0.24,
      starTier1HdrBoost: 1.00,
      starTier2HdrBoost: 1.00,
      starTier3HdrBoost: 1.00,
      moonHdrBoost: 1.00,
      planetHdrBoost: 1.00,
      bevelHdrBoost: 1.00,
      inkHdrCap: 0.72,
    }),
    holo: Object.freeze({
      mode: 0.0,
      nebulaDeepHex: "#8f7e46",
      nebulaMidHex: "#bda968",
      nebulaBrightHex: "#e3d394",
      cyanAccentHex: "#165d7a",
      shimmerStrength: 0.0,
      dustOpacity: 0.0,
      nebulaMaxLum: 0.24,
    }),
    duneOrnament: 0.0,
  }),
});

export function getPreset(name) {
  return PRESETS[name] || PRESETS[DEFAULT_PRESET_ID];
}

export function listPresetIds() {
  return Object.keys(PRESETS);
}

/**
 * Convert a preset definition into pre-linearized runtime state for fast GPU uniform updates
 * and smooth cross-fading between `ASA_SMITH_1850` and `GILDED_OBSIDIAN`.
 */
export function resolvePresetState(presetOrName) {
  const p = typeof presetOrName === "string" ? getPreset(presetOrName) : presetOrName;
  return {
    id: p.id,
    label: p.label,
    paper: {
      baseRgb: hexToLinearRgb(p.paper.baseHex),
      mottleRgb: hexToLinearRgb(p.paper.mottleHex),
      backdropRgb: hexToLinearRgb(p.paper.backdropHex),
      roughness: p.paper.roughness,
      specular: p.paper.specular,
      grain: p.paper.grain,
      plateDebossDepth: p.paper.plateDebossDepth,
      bumpStrength: p.paper.bumpStrength,
      maxLum: p.paper.maxLum ?? 0.175,
    },
    ink: {
      primaryRgb: hexToLinearRgb(p.ink.primaryHex),
      greatCircleRgb: hexToLinearRgb(p.ink.greatCircleHex),
      artRgb: hexToLinearRgb(p.ink.artHex),
      stippleRgb: hexToLinearRgb(p.ink.stippleHex),
      graticuleRgb: hexToLinearRgb(p.ink.graticuleHex),
      boundariesRgb: hexToLinearRgb(p.ink.boundariesHex),
      asterismRgb: hexToLinearRgb(p.ink.asterismHex),
    },
    foil: {
      metallic: p.foil.metallic,
      roughness: p.foil.roughness,
      microGrainStrength: p.foil.microGrainStrength,
      microBumpStrength: p.foil.microBumpStrength,
    },
    emboss: p.emboss,
    strokeWeight: p.strokeWeight,
    starSpectralMix: p.starSpectralMix ?? 0.45,
    opacity: { ...p.opacity },
    lighting: {
      keyAzimuthDeg: p.lighting.keyAzimuthDeg,
      keyElevationDeg: p.lighting.keyElevationDeg,
      keyIntensity: p.lighting.keyIntensity,
      keyRgb: hexToLinearRgb(p.lighting.keyColorHex),
      fillIntensity: p.lighting.fillIntensity,
      fillRgb: hexToLinearRgb(p.lighting.fillColorHex),
      rimIntensity: p.lighting.rimIntensity,
      rimRgb: hexToLinearRgb(p.lighting.rimColorHex),
      ambientIntensity: p.lighting.ambientIntensity,
      ambientRgb: hexToLinearRgb(p.lighting.ambientColorHex),
      exposure: p.lighting.exposure,
    },
    bloom: { ...p.bloom },
    holo: {
      mode: p.holo?.mode ?? 0.0,
      nebulaDeepRgb: hexToLinearRgb(p.holo?.nebulaDeepHex || "#020a10"),
      nebulaMidRgb: hexToLinearRgb(p.holo?.nebulaMidHex || "#082938"),
      nebulaBrightRgb: hexToLinearRgb(p.holo?.nebulaBrightHex || "#175870"),
      cyanAccentRgb: hexToLinearRgb(p.holo?.cyanAccentHex || "#5ce0ff"),
      shimmerStrength: p.holo?.shimmerStrength ?? 0.0,
      dustOpacity: p.holo?.dustOpacity ?? 0.0,
      nebulaMaxLum: p.holo?.nebulaMaxLum ?? 0.145,
    },
    duneOrnament: p.duneOrnament ?? 0.0,
  };
}

/**
 * Smoothly interpolate two resolved preset states (`t` in `[0, 1]`).
 */
export function lerpPresetState(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return {
    id: k < 0.5 ? a.id : b.id,
    label: k < 0.5 ? a.label : b.label,
    paper: {
      baseRgb: lerpLinearRgb(a.paper.baseRgb, b.paper.baseRgb, k),
      mottleRgb: lerpLinearRgb(a.paper.mottleRgb, b.paper.mottleRgb, k),
      backdropRgb: lerpLinearRgb(a.paper.backdropRgb, b.paper.backdropRgb, k),
      roughness: lerpNum(a.paper.roughness, b.paper.roughness, k),
      specular: lerpNum(a.paper.specular, b.paper.specular, k),
      grain: lerpNum(a.paper.grain, b.paper.grain, k),
      plateDebossDepth: lerpNum(a.paper.plateDebossDepth, b.paper.plateDebossDepth, k),
      bumpStrength: lerpNum(a.paper.bumpStrength, b.paper.bumpStrength, k),
      maxLum: lerpNum(a.paper.maxLum ?? 0.175, b.paper.maxLum ?? 0.175, k),
    },
    ink: {
      primaryRgb: lerpLinearRgb(a.ink.primaryRgb, b.ink.primaryRgb, k),
      greatCircleRgb: lerpLinearRgb(a.ink.greatCircleRgb, b.ink.greatCircleRgb, k),
      artRgb: lerpLinearRgb(a.ink.artRgb, b.ink.artRgb, k),
      stippleRgb: lerpLinearRgb(a.ink.stippleRgb, b.ink.stippleRgb, k),
      graticuleRgb: lerpLinearRgb(a.ink.graticuleRgb, b.ink.graticuleRgb, k),
      boundariesRgb: lerpLinearRgb(a.ink.boundariesRgb, b.ink.boundariesRgb, k),
      asterismRgb: lerpLinearRgb(a.ink.asterismRgb, b.ink.asterismRgb, k),
    },
    foil: {
      metallic: lerpNum(a.foil.metallic, b.foil.metallic, k),
      roughness: lerpNum(a.foil.roughness, b.foil.roughness, k),
      microGrainStrength: lerpNum(a.foil.microGrainStrength, b.foil.microGrainStrength, k),
      microBumpStrength: lerpNum(a.foil.microBumpStrength, b.foil.microBumpStrength, k),
    },
    emboss: lerpNum(a.emboss, b.emboss, k),
    strokeWeight: lerpNum(a.strokeWeight, b.strokeWeight, k),
    starSpectralMix: lerpNum(a.starSpectralMix ?? 0.45, b.starSpectralMix ?? 0.45, k),
    opacity: {
      constellation: lerpNum(a.opacity.constellation, b.opacity.constellation, k),
      asterism: lerpNum(a.opacity.asterism, b.opacity.asterism, k),
      boundaries: lerpNum(a.opacity.boundaries, b.opacity.boundaries, k),
      graticule: lerpNum(a.opacity.graticule, b.opacity.graticule, k),
      railroad: lerpNum(a.opacity.railroad, b.opacity.railroad, k),
      milkyWayScale: lerpNum(a.opacity.milkyWayScale, b.opacity.milkyWayScale, k),
      milkyWayDensity: lerpNum(a.opacity.milkyWayDensity, b.opacity.milkyWayDensity, k),
    },
    lighting: {
      keyAzimuthDeg: lerpAngleDeg(a.lighting.keyAzimuthDeg, b.lighting.keyAzimuthDeg, k),
      keyElevationDeg: lerpNum(a.lighting.keyElevationDeg, b.lighting.keyElevationDeg, k),
      keyIntensity: lerpNum(a.lighting.keyIntensity, b.lighting.keyIntensity, k),
      keyRgb: lerpLinearRgb(a.lighting.keyRgb, b.lighting.keyRgb, k),
      fillIntensity: lerpNum(a.lighting.fillIntensity, b.lighting.fillIntensity, k),
      fillRgb: lerpLinearRgb(a.lighting.fillRgb, b.lighting.fillRgb, k),
      rimIntensity: lerpNum(a.lighting.rimIntensity, b.lighting.rimIntensity, k),
      rimRgb: lerpLinearRgb(a.lighting.rimRgb, b.lighting.rimRgb, k),
      ambientIntensity: lerpNum(a.lighting.ambientIntensity, b.lighting.ambientIntensity, k),
      ambientRgb: lerpLinearRgb(a.lighting.ambientRgb, b.lighting.ambientRgb, k),
      exposure: lerpNum(a.lighting.exposure, b.lighting.exposure, k),
    },
    bloom: {
      strength: lerpNum(a.bloom.strength, b.bloom.strength, k),
      radius: lerpNum(a.bloom.radius, b.bloom.radius, k),
      threshold: lerpNum(a.bloom.threshold, b.bloom.threshold, k),
      smoothWidth: lerpNum(a.bloom.smoothWidth, b.bloom.smoothWidth, k),
      starTier1HdrBoost: lerpNum(a.bloom.starTier1HdrBoost, b.bloom.starTier1HdrBoost, k),
      starTier2HdrBoost: lerpNum(a.bloom.starTier2HdrBoost, b.bloom.starTier2HdrBoost, k),
      starTier3HdrBoost: lerpNum(a.bloom.starTier3HdrBoost, b.bloom.starTier3HdrBoost, k),
      moonHdrBoost: lerpNum(a.bloom.moonHdrBoost, b.bloom.moonHdrBoost, k),
      planetHdrBoost: lerpNum(a.bloom.planetHdrBoost, b.bloom.planetHdrBoost, k),
      bevelHdrBoost: lerpNum(a.bloom.bevelHdrBoost, b.bloom.bevelHdrBoost, k),
      inkHdrCap: lerpNum(a.bloom.inkHdrCap, b.bloom.inkHdrCap, k),
    },
    holo: {
      mode: lerpNum(a.holo?.mode ?? 0, b.holo?.mode ?? 0, k),
      nebulaDeepRgb: lerpLinearRgb(a.holo?.nebulaDeepRgb || [0, 0, 0], b.holo?.nebulaDeepRgb || [0, 0, 0], k),
      nebulaMidRgb: lerpLinearRgb(a.holo?.nebulaMidRgb || [0, 0, 0], b.holo?.nebulaMidRgb || [0, 0, 0], k),
      nebulaBrightRgb: lerpLinearRgb(a.holo?.nebulaBrightRgb || [0, 0, 0], b.holo?.nebulaBrightRgb || [0, 0, 0], k),
      cyanAccentRgb: lerpLinearRgb(a.holo?.cyanAccentRgb || [0.1, 0.7, 1], b.holo?.cyanAccentRgb || [0.1, 0.7, 1], k),
      shimmerStrength: lerpNum(a.holo?.shimmerStrength ?? 0, b.holo?.shimmerStrength ?? 0, k),
      dustOpacity: lerpNum(a.holo?.dustOpacity ?? 0, b.holo?.dustOpacity ?? 0, k),
      nebulaMaxLum: lerpNum(a.holo?.nebulaMaxLum ?? 0.145, b.holo?.nebulaMaxLum ?? 0.145, k),
    },
    duneOrnament: lerpNum(a.duneOrnament ?? 0, b.duneOrnament ?? 0, k),
  };
}
