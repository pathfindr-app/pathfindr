/**
 * Map of the Heavens — Harold T. Stearns Rectangular Deep-Sky Survey Inset (`INSERT A`)
 * ======================================================================================
 * Renders an authentic USGS rectangular double-neatline survey plate inset using REAL
 * J2000 HYG stars (`catalogs.stars`), constellation asterism segments, true RA/Dec
 * coordinate tick labels, North arrow, dashed Messier/NGC rings, and alternating
 * graphical degree scale bar (`0  2.5°  5°`).
 */

import { j2000VecToEquatorial, toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const DEG2RAD = Math.PI / 180.0;

/**
 * Celebrated deep-sky cluster & asterism plates keyed by IAU constellation code.
 * Coordinates are genuine J2000.0 RA (degrees) and Dec (degrees).
 */
export const CLUSTER_PLATES = Object.freeze({
  Tau: Object.freeze({
    iauCode: "Tau",
    conName: "Taurus",
    shortLabel: "M45 · Tau",
    title: "M45 Pleiades & Hyades",
    catalog: "M45 / Mel 25",
    raDeg: 61.8,
    decDeg: 20.2,
    fovDeg: 18.5,
    scaleBarDeg: 5,
    distance: "444 / 153 ly",
    note: "Seven Sisters open cluster beside the V-shaped Hyades stream framing orange giant Aldebaran.",
    rings: [
      { label: "M45 Pleiades", raDeg: 56.85, decDeg: 24.12, radiusDeg: 1.55, nebula: true },
      { label: "Hyades", raDeg: 66.75, decDeg: 15.87, radiusDeg: 2.75, nebula: false },
    ],
  }),
  Ori: Object.freeze({
    iauCode: "Ori",
    conName: "Orion",
    shortLabel: "M42 · Ori",
    title: "M42 Great Nebula & Belt",
    catalog: "M42 / NGC 1976",
    raDeg: 83.85,
    decDeg: -2.8,
    fovDeg: 12.0,
    scaleBarDeg: 2,
    distance: "1,344 ly",
    note: "Orion's three-star Belt above the Sword and the luminous Trapezium stellar nursery of M42.",
    rings: [
      { label: "M42 Nebula", raDeg: 83.82, decDeg: -5.39, radiusDeg: 1.05, nebula: true },
      { label: "Belt", raDeg: 84.05, decDeg: -1.20, radiusDeg: 1.95, nebula: false },
    ],
  }),
  And: Object.freeze({
    iauCode: "And",
    conName: "Andromeda",
    shortLabel: "M31 · And",
    title: "M31 Great Andromeda Galaxy",
    catalog: "M31 / NGC 224",
    raDeg: 10.68,
    decDeg: 41.27,
    fovDeg: 18.0,
    scaleBarDeg: 4,
    distance: "2.54 Mly",
    note: "Our nearest giant spiral neighbor, spanning six full Moons across the autumn sky northwest of Mirach.",
    rings: [
      { label: "M31 Andromeda", raDeg: 10.68, decDeg: 41.27, radiusDeg: 1.85, nebula: true },
      { label: "Mirach", raDeg: 17.43, decDeg: 35.62, radiusDeg: 1.15, nebula: false },
    ],
  }),
  Per: Object.freeze({
    iauCode: "Per",
    conName: "Perseus",
    shortLabel: "h+χ · Per",
    title: "Double Cluster",
    catalog: "NGC 869 / 884",
    raDeg: 35.1,
    decDeg: 57.15,
    fovDeg: 11.0,
    scaleBarDeg: 2,
    distance: "7,500 ly",
    note: "Twin jewel-box supergiant clusters h & χ Persei gleaming along the Perseus Arm of the Milky Way.",
    rings: [
      { label: "NGC 869", raDeg: 34.75, decDeg: 57.13, radiusDeg: 0.72, nebula: true },
      { label: "NGC 884", raDeg: 35.60, decDeg: 57.15, radiusDeg: 0.72, nebula: true },
    ],
  }),
  Cnc: Object.freeze({
    iauCode: "Cnc",
    conName: "Cancer",
    shortLabel: "M44 · Cnc",
    title: "M44 Beehive Cluster",
    catalog: "M44 / Praesepe",
    raDeg: 130.05,
    decDeg: 19.8,
    fovDeg: 12.5,
    scaleBarDeg: 2,
    distance: "577 ly",
    note: "Ancient Praesepe ('The Manger'), a rich open cluster of ~1,000 stars flanked by the Aselli.",
    rings: [
      { label: "M44 Beehive", raDeg: 130.02, decDeg: 19.98, radiusDeg: 1.25, nebula: true },
    ],
  }),
  UMa: Object.freeze({
    iauCode: "UMa",
    conName: "Ursa Major",
    shortLabel: "Plough · UMa",
    title: "The Plough & Mizar–Alcor",
    catalog: "ζ UMa / M81",
    raDeg: 186.0,
    decDeg: 55.8,
    fovDeg: 28.0,
    scaleBarDeg: 5,
    distance: "80 ly",
    note: "Seven-star circumpolar Dipper asterism with the famed naked-eye optical pair Mizar and Alcor.",
    rings: [
      { label: "Mizar–Alcor", raDeg: 200.98, decDeg: 54.93, radiusDeg: 1.65, nebula: false },
    ],
  }),
  Sco: Object.freeze({
    iauCode: "Sco",
    conName: "Scorpius",
    shortLabel: "M6/M7 · Sco",
    title: "M6 / M7 & Antares",
    catalog: "M6 · M7 · α Sco",
    raDeg: 256.5,
    decDeg: -31.0,
    fovDeg: 22.0,
    scaleBarDeg: 5,
    distance: "550 / 980 ly",
    note: "Ruby supergiant Antares paired with Ptolemy's Cluster (M7) and the Butterfly Cluster (M6) above the stinger.",
    rings: [
      { label: "M7 Ptolemy", raDeg: 268.47, decDeg: -34.79, radiusDeg: 1.55, nebula: true },
      { label: "M6 Butterfly", raDeg: 265.08, decDeg: -32.25, radiusDeg: 1.20, nebula: false },
      { label: "Antares", raDeg: 247.35, decDeg: -26.43, radiusDeg: 1.45, nebula: false },
    ],
  }),
  Sgr: Object.freeze({
    iauCode: "Sgr",
    conName: "Sagittarius",
    shortLabel: "Core · Sgr",
    title: "Galactic Core & Lagoon",
    catalog: "Sgr A* / M8 / M20",
    raDeg: 270.8,
    decDeg: -25.2,
    fovDeg: 15.0,
    scaleBarDeg: 3,
    distance: "26,670 ly",
    note: "Looking directly into the Milky Way's central bulge past the Lagoon (M8) and Trifid (M20) nebulae.",
    rings: [
      { label: "Galactic Core", raDeg: 266.42, decDeg: -29.01, radiusDeg: 1.40, nebula: true },
      { label: "M8 Lagoon", raDeg: 270.92, decDeg: -24.38, radiusDeg: 1.15, nebula: true },
    ],
  }),
  Aur: Object.freeze({
    iauCode: "Aur",
    conName: "Auriga",
    shortLabel: "M36–38 · Aur",
    title: "M36 / M37 / M38 Clusters",
    catalog: "M36 · M37 · M38",
    raDeg: 84.5,
    decDeg: 34.4,
    fovDeg: 14.0,
    scaleBarDeg: 2,
    distance: "4,100–4,500 ly",
    note: "A luminous triad of winter Milky Way open clusters strung across the southern pentagon of Auriga.",
    rings: [
      { label: "M38", raDeg: 82.17, decDeg: 35.85, radiusDeg: 0.78, nebula: true },
      { label: "M36", raDeg: 84.08, decDeg: 34.14, radiusDeg: 0.68, nebula: false },
      { label: "M37", raDeg: 88.08, decDeg: 32.55, radiusDeg: 0.82, nebula: true },
    ],
  }),
  Gem: Object.freeze({
    iauCode: "Gem",
    conName: "Gemini",
    shortLabel: "M35 · Gem",
    title: "M35 & The Twin Stars",
    catalog: "M35 / Castor & Pollux",
    raDeg: 102.0,
    decDeg: 25.4,
    fovDeg: 22.0,
    scaleBarDeg: 5,
    distance: "2,800 ly",
    note: "Foot-of-Gemini open cluster M35 gleaming near the ecliptic opposite beacon twins Castor and Pollux.",
    rings: [
      { label: "M35 Cluster", raDeg: 92.25, decDeg: 24.33, radiusDeg: 1.35, nebula: true },
    ],
  }),
  Lyr: Object.freeze({
    iauCode: "Lyr",
    conName: "Lyra",
    shortLabel: "M57 · Lyr",
    title: "M57 Ring Nebula & Vega",
    catalog: "M57 / α Lyr",
    raDeg: 282.8,
    decDeg: 36.2,
    fovDeg: 12.5,
    scaleBarDeg: 2,
    distance: "2,300 ly / 25 ly",
    note: "Sapphire beacon Vega beside the Double-Double and the glowing planetary shell of the Ring Nebula.",
    rings: [
      { label: "M57 Ring", raDeg: 283.40, decDeg: 33.03, radiusDeg: 0.90, nebula: true },
      { label: "Vega", raDeg: 279.23, decDeg: 38.78, radiusDeg: 1.15, nebula: false },
    ],
  }),
  Cyg: Object.freeze({
    iauCode: "Cyg",
    conName: "Cygnus",
    shortLabel: "NGC 7000 · Cyg",
    title: "North America Nebula & Deneb",
    catalog: "NGC 7000 / IC 1318",
    raDeg: 311.5,
    decDeg: 43.0,
    fovDeg: 16.0,
    scaleBarDeg: 3,
    distance: "2,590 ly",
    note: "Supergiant Deneb illuminating the vast emission clouds of the North America and Sadr regions.",
    rings: [
      { label: "NGC 7000", raDeg: 314.70, decDeg: 44.33, radiusDeg: 1.60, nebula: true },
      { label: "Sadr Cloud", raDeg: 305.56, decDeg: 40.26, radiusDeg: 1.35, nebula: true },
    ],
  }),
  Cas: Object.freeze({
    iauCode: "Cas",
    conName: "Cassiopeia",
    shortLabel: "NGC 457 · Cas",
    title: "Owl Cluster, M103 & The W",
    catalog: "NGC 457 / M103",
    raDeg: 16.5,
    decDeg: 59.8,
    fovDeg: 18.0,
    scaleBarDeg: 4,
    distance: "7,900 ly",
    note: "Circumpolar Milky Way crown studded with rich star clusters along the northern galactic plane.",
    rings: [
      { label: "NGC 457 Owl", raDeg: 19.88, decDeg: 58.29, radiusDeg: 1.15, nebula: true },
      { label: "M103", raDeg: 23.34, decDeg: 60.65, radiusDeg: 0.95, nebula: true },
    ],
  }),
  Leo: Object.freeze({
    iauCode: "Leo",
    conName: "Leo",
    shortLabel: "Triplet · Leo",
    title: "Leo Triplet & Regulus",
    catalog: "M65 · M66 · NGC 3628",
    raDeg: 164.0,
    decDeg: 15.5,
    fovDeg: 24.0,
    scaleBarDeg: 5,
    distance: "35 Mly / 79 ly",
    note: "Royal ecliptic star Regulus guarding the spring galaxy realm of the interacting Leo Triplet.",
    rings: [
      { label: "Leo Triplet", raDeg: 169.85, decDeg: 13.10, radiusDeg: 1.45, nebula: true },
      { label: "Regulus", raDeg: 152.09, decDeg: 11.97, radiusDeg: 1.35, nebula: false },
    ],
  }),
  Vir: Object.freeze({
    iauCode: "Vir",
    conName: "Virgo",
    shortLabel: "M87 · Vir",
    title: "Virgo Galaxy Cluster",
    catalog: "M87 / Markarian's Chain",
    raDeg: 187.5,
    decDeg: 12.6,
    fovDeg: 15.0,
    scaleBarDeg: 3,
    distance: "54 Mly",
    note: "The gravitational heart of our Local Supercluster, anchored by giant elliptical galaxy M87.",
    rings: [
      { label: "M87 Virgo A", raDeg: 187.71, decDeg: 12.39, radiusDeg: 1.35, nebula: true },
      { label: "Markarian", raDeg: 186.65, decDeg: 13.20, radiusDeg: 1.25, nebula: true },
    ],
  }),
  Lib: Object.freeze({
    iauCode: "Lib",
    conName: "Libra",
    shortLabel: "NGC 5897 · Lib",
    title: "The Scales & NGC 5897",
    catalog: "NGC 5897 / α Lib",
    raDeg: 227.5,
    decDeg: -16.5,
    fovDeg: 18.0,
    scaleBarDeg: 4,
    distance: "40,800 ly",
    note: "Wide naked-eye optical double Zubenelgenubi balancing the gossamer globular cluster NGC 5897.",
    rings: [
      { label: "NGC 5897", raDeg: 229.35, decDeg: -21.01, radiusDeg: 1.15, nebula: true },
      { label: "α Librae", raDeg: 222.72, decDeg: -16.04, radiusDeg: 1.10, nebula: false },
    ],
  }),
  Peg: Object.freeze({
    iauCode: "Peg",
    conName: "Pegasus",
    shortLabel: "M15 · Peg",
    title: "M15 Great Pegasus Globular",
    catalog: "M15 / NGC 7078",
    raDeg: 325.5,
    decDeg: 13.0,
    fovDeg: 18.0,
    scaleBarDeg: 4,
    distance: "33,600 ly",
    note: "One of the oldest and densest globular clusters in the Milky Way halo, gleaming northwest of Enif.",
    rings: [
      { label: "M15 Globular", raDeg: 322.49, decDeg: 12.17, radiusDeg: 1.25, nebula: true },
      { label: "Enif", raDeg: 326.05, decDeg: 9.88, radiusDeg: 1.10, nebula: false },
    ],
  }),
  CMa: Object.freeze({
    iauCode: "CMa",
    conName: "Canis Major",
    shortLabel: "M41 · CMa",
    title: "M41 & Sirius Beacon",
    catalog: "M41 / α CMa",
    raDeg: 101.8,
    decDeg: -19.5,
    fovDeg: 14.5,
    scaleBarDeg: 3,
    distance: "2,300 ly / 8.6 ly",
    note: "Sirius, brightest star in Earth's night sky, presiding four degrees north of Aristotle's open cluster M41.",
    rings: [
      { label: "M41 Cluster", raDeg: 101.50, decDeg: -20.73, radiusDeg: 1.15, nebula: true },
      { label: "Sirius", raDeg: 101.29, decDeg: -16.72, radiusDeg: 1.30, nebula: false },
    ],
  }),
  Her: Object.freeze({
    iauCode: "Her",
    conName: "Hercules",
    shortLabel: "M13 · Her",
    title: "M13 Great Hercules Cluster",
    catalog: "M13 / NGC 6205",
    raDeg: 252.5,
    decDeg: 36.8,
    fovDeg: 15.0,
    scaleBarDeg: 3,
    distance: "22,200 ly",
    note: "Over 300,000 ancient suns packed into a blazing sphere along the western flank of the Keystone.",
    rings: [
      { label: "M13 Globular", raDeg: 250.42, decDeg: 36.46, radiusDeg: 1.20, nebula: true },
    ],
  }),
  Cru: Object.freeze({
    iauCode: "Cru",
    conName: "Crux",
    shortLabel: "Jewel · Cru",
    title: "Jewel Box & Coalsack",
    catalog: "NGC 4755 / Coalsack",
    raDeg: 189.5,
    decDeg: -60.8,
    fovDeg: 12.0,
    scaleBarDeg: 2,
    distance: "6,440 / 600 ly",
    note: "The Southern Cross framing the polychromatic Jewel Box cluster against the dark Coalsack dust cloud.",
    rings: [
      { label: "Jewel Box", raDeg: 193.41, decDeg: -60.36, radiusDeg: 0.90, nebula: true },
      { label: "Coalsack", raDeg: 192.50, decDeg: -63.00, radiusDeg: 1.95, nebula: false },
    ],
  }),
  Car: Object.freeze({
    iauCode: "Car",
    conName: "Carina",
    shortLabel: "η Car · Car",
    title: "Eta Carinae Nebula",
    catalog: "NGC 3372 / IC 2602",
    raDeg: 161.2,
    decDeg: -60.8,
    fovDeg: 14.0,
    scaleBarDeg: 3,
    distance: "8,500 ly",
    note: "Towering southern star-forming nebula surrounding hypergiant Eta Carinae above the Southern Pleiades.",
    rings: [
      { label: "η Carinae", raDeg: 161.26, decDeg: -59.87, radiusDeg: 1.65, nebula: true },
      { label: "S. Pleiades", raDeg: 160.74, decDeg: -64.40, radiusDeg: 1.25, nebula: true },
    ],
  }),
  Aqr: Object.freeze({
    iauCode: "Aqr",
    conName: "Aquarius",
    shortLabel: "M2 · Aqr",
    title: "M2 Globular & Saturn Nebula",
    catalog: "M2 / NGC 7009",
    raDeg: 319.5,
    decDeg: -6.0,
    fovDeg: 16.5,
    scaleBarDeg: 3,
    distance: "37,500 ly",
    note: "Rich halo globular cluster M2 paired with the winged planetary shell of the Saturn Nebula.",
    rings: [
      { label: "M2 Globular", raDeg: 323.36, decDeg: -0.82, radiusDeg: 1.20, nebula: true },
      { label: "Saturn Neb.", raDeg: 316.04, decDeg: -11.36, radiusDeg: 1.05, nebula: true },
    ],
  }),
  Psc: Object.freeze({
    iauCode: "Psc",
    conName: "Pisces",
    shortLabel: "M74 · Psc",
    title: "M74 Phantom Spiral",
    catalog: "M74 / NGC 628",
    raDeg: 22.8,
    decDeg: 15.2,
    fovDeg: 15.0,
    scaleBarDeg: 3,
    distance: "32 Mly",
    note: "A textbook face-on grand-design spiral galaxy poised quietly beside bright ribbon star Eta Piscium.",
    rings: [
      { label: "M74 Phantom", raDeg: 24.17, decDeg: 15.78, radiusDeg: 1.25, nebula: true },
      { label: "η Piscium", raDeg: 22.87, decDeg: 15.35, radiusDeg: 1.00, nebula: false },
    ],
  }),
  Ari: Object.freeze({
    iauCode: "Ari",
    conName: "Aries",
    shortLabel: "Hamal · Ari",
    title: "Hamal, Sheratan & Mesarthim",
    catalog: "α · β · γ Ari",
    raDeg: 30.2,
    decDeg: 21.4,
    fovDeg: 14.0,
    scaleBarDeg: 3,
    distance: "66 ly",
    note: "The Ram's luminous curved trio led by orange giant Hamal and classic telescopic binary Mesarthim.",
    rings: [
      { label: "Hamal", raDeg: 31.79, decDeg: 23.46, radiusDeg: 1.10, nebula: false },
      { label: "Mesarthim", raDeg: 28.38, decDeg: 19.29, radiusDeg: 0.95, nebula: false },
    ],
  }),
  Cap: Object.freeze({
    iauCode: "Cap",
    conName: "Capricornus",
    shortLabel: "M30 · Cap",
    title: "M30 Globular & Deneb Algedi",
    catalog: "M30 / NGC 7099",
    raDeg: 323.5,
    decDeg: -20.0,
    fovDeg: 16.5,
    scaleBarDeg: 3,
    distance: "27,100 ly",
    note: "Core-collapsed globular cluster M30 shimmering below the Sea-Goat's eastern beacon Deneb Algedi.",
    rings: [
      { label: "M30 Globular", raDeg: 325.09, decDeg: -23.18, radiusDeg: 1.20, nebula: true },
      { label: "Deneb Algedi", raDeg: 326.76, decDeg: -16.13, radiusDeg: 1.10, nebula: false },
    ],
  }),
  Boo: Object.freeze({
    iauCode: "Boo",
    conName: "Bo\u00f6tes",
    shortLabel: "Arcturus · Boo",
    title: "Arcturus & Izar Double",
    catalog: "α · ε Bo\u00f6tis",
    raDeg: 217.5,
    decDeg: 23.5,
    fovDeg: 18.0,
    scaleBarDeg: 4,
    distance: "36.7 ly",
    note: "Golden-amber giant Arcturus, brightest star of the northern celestial hemisphere, beneath jewel binary Izar.",
    rings: [
      { label: "Arcturus", raDeg: 213.92, decDeg: 19.18, radiusDeg: 1.40, nebula: false },
      { label: "Izar", raDeg: 221.25, decDeg: 27.07, radiusDeg: 1.10, nebula: false },
    ],
  }),
  Dra: Object.freeze({
    iauCode: "Dra",
    conName: "Draco",
    shortLabel: "NGC 6543 · Dra",
    title: "Cat's Eye Nebula & Dragon Head",
    catalog: "NGC 6543 / γ Dra",
    raDeg: 268.5,
    decDeg: 59.0,
    fovDeg: 18.5,
    scaleBarDeg: 4,
    distance: "3,300 ly",
    note: "The intricate Cat's Eye planetary nebula perched near the North Ecliptic Pole above zenith star Eltanin.",
    rings: [
      { label: "Cat's Eye", raDeg: 269.64, decDeg: 66.63, radiusDeg: 1.15, nebula: true },
      { label: "Eltanin", raDeg: 269.15, decDeg: 51.49, radiusDeg: 1.25, nebula: false },
    ],
  }),
});

export const CLUSTER_CODES_ORDERED = Object.freeze([
  "Tau", "Ori", "And", "Per", "Aur", "Gem",
  "Cnc", "Lyr", "Cyg", "Cas", "CMa", "Leo",
  "Vir", "Boo", "Her", "UMa", "Dra", "Peg",
  "Sco", "Sgr", "Cru", "Car", "Lib", "Aqr",
  "Psc", "Ari", "Cap",
]);

function raDecToUnitVec(raDeg, decDeg) {
  const ra = raDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const cd = Math.cos(dec);
  return [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)];
}

function buildSkyTangentBasis(centerVec) {
  const cl = Math.hypot(centerVec[0], centerVec[1], centerVec[2]) || 1;
  const cx = centerVec[0] / cl;
  const cy = centerVec[1] / cl;
  const cz = centerVec[2] / cl;

  const isPolarFallback = Math.abs(cz) > 0.96;
  let px = 0, py = 0, pz = 1;
  if (isPolarFallback) { px = 0; py = 1; pz = 0; }

  // East vector = pole x center (normalized), North = center x East
  let ex = py * cz - pz * cy;
  let ey = pz * cx - px * cz;
  let ez = px * cy - py * cx;
  const el = Math.hypot(ex, ey, ez) || 1;
  ex /= el; ey /= el; ez /= el;

  const nx = cy * ez - cz * ey;
  const ny = cz * ex - cx * ez;
  const nz = cx * ey - cy * ex;

  // Project true celestial North (0, 0, 1) onto tangent basis (e, n):
  // canvas +x = -e, canvas -y (up) = +n => clockwise rotation from vertical-up is atan2(-e[2], n[2])
  const northArrowRotRad = (isPolarFallback && Math.hypot(ez, nz) > 1e-6)
    ? Math.atan2(-ez, nz)
    : 0;
  return { c: [cx, cy, cz], e: [ex, ey, ez], n: [nx, ny, nz], isPolarFallback, northArrowRotRad };
}

function projectGnomonicDeg(vec, basis) {
  const dot = vec[0] * basis.c[0] + vec[1] * basis.c[1] + vec[2] * basis.c[2];
  if (dot <= 0.15) return null;
  const xe = (vec[0] * basis.e[0] + vec[1] * basis.e[1] + vec[2] * basis.e[2]) / dot;
  const yn = (vec[0] * basis.n[0] + vec[1] * basis.n[1] + vec[2] * basis.n[2]) / dot;
  // Sky chart orientation: North up (-y canvas), East left (-x canvas)
  return [(-xe * 180) / Math.PI, (yn * 180) / Math.PI];
}

function starColor(bv, presetId) {
  if (presetId === "AHSOKA_HOLO") {
    if (bv < 0.0) return "#9ceeff";
    if (bv < 0.45) return "#fff6dd";
    if (bv < 0.95) return "#f7cf6a";
    return "#ff9d5c";
  }
  if (presetId === "GILDED_OBSIDIAN") {
    if (bv < 0.0) return "#f8ecd2";
    if (bv < 0.6) return "#f4ca68";
    return "#e89e46";
  }
  if (presetId === "ROSE_AMETHYST") {
    if (bv < 0.0) return "#ffffff";
    if (bv < 0.55) return "#fff3fa";
    return "#f4d0e6";
  }
  if (presetId === "DUNE_TAROT") {
    if (bv < 0.0) return "#9ce4ff";
    if (bv < 0.5) return "#fff0cc";
    return "#f2bc5a";
  }
  if (presetId === "CELESTIAL_EMERALD") {
    if (bv < 0.0) return "#e2fff4";
    if (bv < 0.55) return "#f7eccb";
    return "#dfc17c";
  }
  if (presetId === "CELESTIAL_SKY") {
    if (bv < 0.0) return "#ffffff";
    if (bv < 0.55) return "#f4faff";
    return "#fff4cf";
  }
  if (presetId === "ARCHIVAL_SUN") {
    if (bv < 0.0) return "#1f3242";
    if (bv < 0.55) return "#261d10";
    return "#4a3318";
  }
  if (bv < 0.0) return "#e8edf5";
  if (bv < 0.55) return "#efe7d3";
  return "#dfc094";
}

function insetPalette(presetId) {
  if (presetId === "AHSOKA_HOLO") {
    return {
      rimOuter: "rgba(232, 196, 104, 0.68)",
      rimInner: "rgba(232, 196, 104, 0.30)",
      cornerGold: "#f6d479",
      grid: "rgba(232, 196, 104, 0.13)",
      asterism: "rgba(246, 204, 98, 0.56)",
      clusterRing: "rgba(124, 238, 255, 0.84)",
      nebulaGlow: "rgba(104, 224, 255, 0.22)",
      label: "#f2e2bc",
      clusterLabel: "#7ceeff",
      scaleInk: "rgba(232, 196, 104, 0.84)",
      bgGlow: "rgba(6, 16, 24, 0.58)",
    };
  }
  if (presetId === "GILDED_OBSIDIAN") {
    return {
      rimOuter: "rgba(229, 184, 86, 0.68)",
      rimInner: "rgba(229, 184, 86, 0.30)",
      cornerGold: "#f8d77f",
      grid: "rgba(229, 184, 86, 0.12)",
      asterism: "rgba(240, 190, 82, 0.50)",
      clusterRing: "rgba(132, 230, 255, 0.80)",
      nebulaGlow: "rgba(240, 190, 82, 0.17)",
      label: "#f4e4bf",
      clusterLabel: "#84e6ff",
      scaleInk: "rgba(229, 184, 86, 0.80)",
      bgGlow: "rgba(18, 16, 13, 0.56)",
    };
  }
  if (presetId === "ROSE_AMETHYST") {
    return {
      rimOuter: "rgba(250, 224, 240, 0.72)",
      rimInner: "rgba(244, 198, 226, 0.34)",
      cornerGold: "#fff2f9",
      grid: "rgba(244, 198, 226, 0.16)",
      asterism: "rgba(255, 246, 252, 0.62)",
      clusterRing: "rgba(246, 184, 224, 0.86)",
      nebulaGlow: "rgba(218, 146, 194, 0.24)",
      label: "#fff6fb",
      clusterLabel: "#ffd6ef",
      scaleInk: "rgba(248, 218, 236, 0.86)",
      bgGlow: "rgba(38, 21, 37, 0.62)",
    };
  }
  if (presetId === "DUNE_TAROT") {
    return {
      rimOuter: "rgba(240, 184, 92, 0.72)",
      rimInner: "rgba(224, 158, 68, 0.32)",
      cornerGold: "#f7cd78",
      grid: "rgba(232, 168, 76, 0.14)",
      asterism: "rgba(245, 197, 107, 0.56)",
      clusterRing: "rgba(73, 198, 255, 0.86)",
      nebulaGlow: "rgba(232, 156, 62, 0.20)",
      label: "#f7e2b8",
      clusterLabel: "#6cd4ff",
      scaleInk: "rgba(240, 184, 92, 0.84)",
      bgGlow: "rgba(28, 17, 9, 0.62)",
    };
  }
  if (presetId === "CELESTIAL_EMERALD") {
    return {
      rimOuter: "rgba(228, 204, 146, 0.68)",
      rimInner: "rgba(202, 178, 122, 0.30)",
      cornerGold: "#f3e0b2",
      grid: "rgba(180, 214, 192, 0.14)",
      asterism: "rgba(242, 222, 172, 0.54)",
      clusterRing: "rgba(126, 240, 200, 0.84)",
      nebulaGlow: "rgba(110, 216, 176, 0.20)",
      label: "#f5e8c8",
      clusterLabel: "#8ff5d4",
      scaleInk: "rgba(228, 204, 146, 0.82)",
      bgGlow: "rgba(8, 22, 18, 0.60)",
    };
  }
  if (presetId === "CELESTIAL_SKY") {
    return {
      rimOuter: "rgba(238, 248, 255, 0.74)",
      rimInner: "rgba(216, 236, 250, 0.36)",
      cornerGold: "#ffffff",
      grid: "rgba(216, 236, 250, 0.18)",
      asterism: "rgba(248, 252, 255, 0.66)",
      clusterRing: "rgba(255, 242, 184, 0.88)",
      nebulaGlow: "rgba(164, 214, 246, 0.24)",
      label: "#f8fcff",
      clusterLabel: "#fff2b8",
      scaleInk: "rgba(238, 248, 255, 0.88)",
      bgGlow: "rgba(31, 61, 86, 0.62)",
    };
  }
  if (presetId === "ARCHIVAL_SUN") {
    return {
      rimOuter: "rgba(58, 44, 22, 0.72)",
      rimInner: "rgba(58, 44, 22, 0.34)",
      cornerGold: "#261d10",
      grid: "rgba(78, 62, 36, 0.18)",
      asterism: "rgba(42, 32, 16, 0.64)",
      clusterRing: "rgba(22, 93, 122, 0.84)",
      nebulaGlow: "rgba(196, 172, 98, 0.24)",
      label: "#261d10",
      clusterLabel: "#165d7a",
      scaleInk: "rgba(48, 36, 18, 0.86)",
      bgGlow: "rgba(232, 219, 168, 0.76)",
    };
  }
  return {
    rimOuter: "rgba(217, 197, 152, 0.58)",
    rimInner: "rgba(217, 197, 152, 0.26)",
    cornerGold: "#efe0bc",
    grid: "rgba(217, 197, 152, 0.12)",
    asterism: "rgba(223, 213, 189, 0.46)",
    clusterRing: "rgba(123, 220, 255, 0.78)",
    nebulaGlow: "rgba(223, 213, 189, 0.15)",
    label: "#e8dec6",
    clusterLabel: "#7bdcff",
    scaleInk: "rgba(217, 197, 152, 0.78)",
    bgGlow: "rgba(19, 18, 16, 0.54)",
  };
}

function drawInsetStar(ctx, x, y, mag, col) {
  const r = mag < 1.2 ? 4.3 : (mag < 2.2 ? 3.2 : (mag < 3.3 ? 2.2 : (mag < 4.5 ? 1.5 : 0.95)));
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = col;
  if (mag < 2.4) {
    const rays = mag < 1.4 ? 8 : 6;
    const ir = r * 0.34;
    ctx.beginPath();
    for (let i = 0; i < rays * 2; i++) {
      const a = (Math.PI * i) / rays - Math.PI * 0.5;
      const rad = i % 2 === 0 ? r : ir;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Pick the highest-elevation celebrated cluster constellation currently visible above the horizon.
 */
export function pickBestVisibleClusterCode(catalogs, skyState) {
  if (!catalogs || !skyState?.skyMatrix) return "Tau";
  const M = skyState.skyMatrix;
  let bestCode = "Tau";
  let bestAlt = -2;
  for (const code of CLUSTER_CODES_ORDERED) {
    const plate = CLUSTER_PLATES[code];
    const v = raDecToUnitVec(plate.raDeg, plate.decDeg);
    const enuZ = M[2] * v[0] + M[5] * v[1] + M[8] * v[2];
    if (enuZ > bestAlt) {
      bestAlt = enuZ;
      bestCode = code;
    }
  }
  return bestCode;
}

/**
 * Render an authentic Harold T. Stearns (1942/1945 USGS Hawaii) Rectangular Survey Plate Inset
 * (`INSERT A`) for either:
 *   - A celebrated Deep-Sky Cluster plate (`CLUSTER_PLATES[iauCode]`), OR
 *   - Any non-cluster constellation (`fallbackConMeta`) as a crisp tangent-plane star plate!
 *
 * Strictly sharp 0px-radius rectangular double hairline neatline, perimeter RA/Dec degree ticks,
 * corner `INSERT A` stamp, celestial North arrow, real HYG stars, dashed cluster rings, and
 * alternating engraved graphical degree scale bar (`0  1°  2°  5°`).
 */
/**
 * Estimate a tight, well-framed angular FOV (`14°..34°`) for any non-curated constellation
 * directly from the angular spread of its real HYG member stars around its centroid.
 */
function computeAutoConFovDeg(fallbackConMeta, catalogs, centerVec) {
  const stars = catalogs?.stars;
  const conEnt = fallbackConMeta?.entityIndex;
  if (!stars || !conEnt || !centerVec) return 24.0;
  const cl = Math.hypot(centerVec[0], centerVec[1], centerVec[2]) || 1;
  const cx = centerVec[0] / cl, cy = centerVec[1] / cl, cz = centerVec[2] / cl;
  const conIdxArr = stars.conEntityIndices || stars.conEntityIdx;
  if (!conIdxArr) return 24.0;

  const seps = [];
  for (let i = 0; i < stars.count; i++) {
    if (conIdxArr[i] !== conEnt) continue;
    if (stars.mags[i] > 5.2) continue;
    const i3 = i * 3;
    const dot = Math.max(-1, Math.min(1,
      stars.positions[i3] * cx + stars.positions[i3 + 1] * cy + stars.positions[i3 + 2] * cz
    ));
    seps.push((Math.acos(dot) * 180) / Math.PI);
  }
  if (seps.length < 2) return 20.0;
  seps.sort((a, b) => a - b);
  const p88 = seps[Math.min(seps.length - 1, Math.floor(seps.length * 0.88))];
  return Math.max(14.0, Math.min(34.0, Math.round(p88 * 2.35)));
}

/**
 * Render an authentic Illuminated Tarot / Harold T. Stearns Rectangular Survey Plate Inset
 * (`INSERT A`) for:
 *   - A live Solar System body (`bodyTarget`: Sun, Moon, Mercury..Pluto) centered on `(raDeg, decDeg)`, OR
 *   - Any of 27 celebrated Deep-Sky Cluster/Galaxy plates (`CLUSTER_PLATES[iauCode]`), OR
 *   - Any non-curated constellation (`fallbackConMeta`) with auto-fitted tight FOV (`14°..34°`)!
 */
export function renderClusterInsetCanvas(canvas, { plate = null, fallbackConMeta = null, bodyTarget = null, livePlanets = [], catalogs, presetId = "AHSOKA_HOLO", zoomed = false }) {
  if (!canvas || !catalogs?.stars) return;
  const pal = insetPalette(presetId);
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(150, Math.round(rect.width || canvas.width || (zoomed ? 520 : 176)));
  const cssH = Math.max(114, Math.round(rect.height || Math.round(cssW * (zoomed ? 0.72 : 0.74))));
  const isMini = !zoomed && cssW < 220;
  const isLarge = zoomed || cssW >= 360;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  // Sharp rectangular Stearns / Tarot inset frame bounds
  const padL = isLarge ? 36 : (isMini ? 18 : 24);
  const padR = isLarge ? 12 : 5;
  const padT = isLarge ? 20 : (isMini ? 11 : 14);
  const padB = isLarge ? 32 : (isMini ? 19 : 24);
  const boxX = padL;
  const boxY = padT;
  const boxW = cssW - padL - padR;
  const boxH = cssH - padT - padB;
  const cx = boxX + boxW * 0.5;
  const cy = boxY + boxH * 0.5;
  const halfMin = Math.min(boxW, boxH) * 0.5;

  let centerVec;
  let fovDeg;
  let scaleBarDeg;
  let targetIau = null;
  let rings = [];
  let explicitCenterRa = null;
  let explicitCenterDec = null;

  const rawJ2000 = Array.isArray(bodyTarget?.j2000Vec) && bodyTarget.j2000Vec.length >= 3
    ? [
        toFiniteNumberOrNull(bodyTarget.j2000Vec[0]),
        toFiniteNumberOrNull(bodyTarget.j2000Vec[1]),
        toFiniteNumberOrNull(bodyTarget.j2000Vec[2]),
      ]
    : null;
  const hasBodyJ2000 = Boolean(rawJ2000 && rawJ2000[0] !== null && rawJ2000[1] !== null && rawJ2000[2] !== null);
  const bodyRaDeg = toFiniteNumberOrNull(bodyTarget?.raDeg);
  const bodyDecDeg = toFiniteNumberOrNull(bodyTarget?.decDeg);
  if (bodyTarget && (hasBodyJ2000 || (bodyRaDeg !== null && bodyDecDeg !== null))) {
    if (hasBodyJ2000) {
      // Canonical J2000 frame matches HYG stars & asterisms to < 0.001° (eliminates of-date ~0.38° shift!)
      const bLen = Math.hypot(rawJ2000[0], rawJ2000[1], rawJ2000[2]) || 1.0;
      centerVec = [rawJ2000[0] / bLen, rawJ2000[1] / bLen, rawJ2000[2] / bLen];
      const eqJ2000 = j2000VecToEquatorial(centerVec);
      explicitCenterRa = eqJ2000 ? eqJ2000.raDeg : bodyRaDeg;
      explicitCenterDec = eqJ2000 ? eqJ2000.decDeg : bodyDecDeg;
    } else {
      explicitCenterRa = bodyRaDeg;
      explicitCenterDec = bodyDecDeg;
      centerVec = raDecToUnitVec(explicitCenterRa, explicitCenterDec);
    }
    fovDeg = toFiniteNumberOrNull(bodyTarget.fovDeg) ?? 16.0;
    scaleBarDeg = fovDeg <= 14 ? 2 : 3;
    targetIau = null;
    rings = [];
  } else if (plate) {
    explicitCenterRa = plate.raDeg;
    explicitCenterDec = plate.decDeg;
    centerVec = raDecToUnitVec(plate.raDeg, plate.decDeg);
    fovDeg = plate.fovDeg;
    scaleBarDeg = plate.scaleBarDeg;
    targetIau = plate.iauCode;
    rings = plate.rings || [];
  } else if (fallbackConMeta?.centroidJ2000) {
    centerVec = fallbackConMeta.centroidJ2000;
    fovDeg = computeAutoConFovDeg(fallbackConMeta, catalogs, centerVec);
    scaleBarDeg = fovDeg <= 16 ? 3 : (fovDeg <= 24 ? 4 : 5);
    targetIau = fallbackConMeta.iauCode;
  } else {
    explicitCenterRa = 61.8;
    explicitCenterDec = 20.2;
    centerVec = raDecToUnitVec(61.8, 20.2);
    fovDeg = 18.5;
    scaleBarDeg = 5;
  }

  const basis = buildSkyTangentBasis(centerVec);
  const halfFovDeg = fovDeg * 0.5;
  const pxPerDeg = (halfMin * 0.94) / halfFovDeg;
  const toPx = (dxDeg, dyDeg) => [cx + dxDeg * pxPerDeg, cy - dyDeg * pxPerDeg];

  // Subtle archival plate field tint strictly inside the sharp rectangular neatline
  ctx.fillStyle = pal.bgGlow;
  ctx.fillRect(boxX, boxY, boxW, boxH);

  // Clip interior sky field strictly inside the rectangular Stearns frame
  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX + 2, boxY + 2, boxW - 4, boxH - 4);
  ctx.clip();

  // Delicate USGS survey cross-graticule grid lines aligned 1:1 with perimeter RA/Dec border ticks
  const raTickCount = isMini ? 2 : 3;
  const decTickCount = isLarge ? 3 : 2;
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  const cols = raTickCount + 1;
  const rows = decTickCount + 1;
  for (let i = 1; i < cols; i++) {
    const gx = boxX + (boxW * i) / cols;
    ctx.moveTo(gx, boxY); ctx.lineTo(gx, boxY + boxH);
  }
  for (let j = 1; j < rows; j++) {
    const gy = boxY + (boxH * j) / rows;
    ctx.moveTo(boxX, gy); ctx.lineTo(boxX + boxW, gy);
  }
  ctx.stroke();

  // Asterism lines for target constellation (collect drawn segments for label clearance)
  const astList = catalogs.meta?.asterisms || [];
  const drawnAsterismSegs = [];
  ctx.strokeStyle = pal.asterism;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const ast of astList) {
    if (targetIau && ast.iauCode !== targetIau && astList.length > 12) {
      let near = false;
      for (const seg of ast.segments || []) {
        const p0 = projectGnomonicDeg(seg[0], basis);
        if (p0 && Math.hypot(p0[0], p0[1]) < halfFovDeg * 1.4) { near = true; break; }
      }
      if (!near) continue;
    }
    for (const seg of ast.segments || []) {
      const p0 = projectGnomonicDeg(seg[0], basis);
      const p1 = projectGnomonicDeg(seg[1], basis);
      if (!p0 || !p1) continue;
      if (Math.hypot(p0[0], p0[1]) > halfFovDeg * 1.6 && Math.hypot(p1[0], p1[1]) > halfFovDeg * 1.6) continue;
      const [x0, y0] = toPx(p0[0], p0[1]);
      const [x1, y1] = toPx(p1[0], p1[1]);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      drawnAsterismSegs.push([x0, y0, x1, y1]);
    }
  }
  ctx.stroke();

  // Cluster / Nebula soft glows + dashed survey rings
  for (const ring of rings) {
    const rv = raDecToUnitVec(ring.raDeg, ring.decDeg);
    const rp = projectGnomonicDeg(rv, basis);
    if (!rp) continue;
    const [rx, ry] = toPx(rp[0], rp[1]);
    const rr = Math.max(7, ring.radiusDeg * pxPerDeg);

    if (ring.nebula) {
      const ng = ctx.createRadialGradient(rx, ry, 1, rx, ry, rr * 1.25);
      ng.addColorStop(0, pal.nebulaGlow);
      ng.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(rx, ry, rr * 1.25, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.strokeStyle = pal.clusterRing;
    ctx.lineWidth = 0.9;
    ctx.setLineDash([3, 2.2]);
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Project REAL HYG catalog stars inside the rectangular FOV
  const starsData = catalogs.stars;
  const namedMap = catalogs.namedStarByIndex;
  const maxAng = Math.hypot((boxW * 0.5) / pxPerDeg, (boxH * 0.5) / pxPerDeg) * 1.05;
  const cosCut = Math.cos(Math.min(80, maxAng) * DEG2RAD);
  const labelCandidates = [];
  const drawnBrightStars = [];

  // Build normalized ring-label token set to deduplicate HYG star labels vs ring annotations
  const ringLabelNorms = new Set();
  const ringCentersPx = [];
  for (const ring of rings) {
    const raw = String(ring.label || "").toLowerCase();
    ringLabelNorms.add(raw);
    const tokens = raw.replace(/[^a-z\u00e0-\u024f\s-]/g, " ").split(/[\s-]+/);
    for (const tok of tokens) {
      if (tok.length >= 4 && !["cluster", "nebula", "globular", "triplet", "chain", "cloud", "great", "phantom", "saturn", "jewel", "double"].includes(tok)) {
        ringLabelNorms.add(tok);
      }
    }
    const rv = raDecToUnitVec(ring.raDeg, ring.decDeg);
    const rp = projectGnomonicDeg(rv, basis);
    if (rp) {
      const [rx, ry] = toPx(rp[0], rp[1]);
      ringCentersPx.push({ rx, ry, raw });
    }
  }

  // Headline star prioritization from active plate's title, catalog & note (e.g. Sheratan, Castor, Pollux, Alpheratz)
  const headlineCorpus = plate
    ? `${plate.title || ""} ${plate.catalog || ""} ${plate.note || ""}`.toLowerCase()
    : "";

  for (let i = 0; i < starsData.count; i++) {
    const i3 = i * 3;
    const ex = starsData.positions[i3];
    const ey = starsData.positions[i3 + 1];
    const ez = starsData.positions[i3 + 2];
    const dot = ex * basis.c[0] + ey * basis.c[1] + ez * basis.c[2];
    if (dot < cosCut) continue;

    const p = projectGnomonicDeg([ex, ey, ez], basis);
    if (!p) continue;
    const [px, py] = toPx(p[0], p[1]);
    if (px < boxX + 5 || px > boxX + boxW - 5 || py < boxY + 5 || py > boxY + boxH - 5) continue;

    const mag = starsData.mags[i];
    const bv = starsData.bvs[i];
    drawInsetStar(ctx, px, py, mag, starColor(bv, presetId));

    if (mag < 3.6) {
      const sr = mag < 1.2 ? 4.3 : (mag < 2.2 ? 3.2 : (mag < 3.3 ? 2.2 : 1.6));
      drawnBrightStars.push({ px, py, r: sr });
    }

    const ns = namedMap?.get(i);
    if (ns?.name && mag < 4.5) {
      const lowName = String(ns.name).toLowerCase().trim();
      const firstWord = lowName.split(/\s+/)[0];
      // Deduplicate against ring labels (exact match, token match, or star directly centered inside a named ring)
      let dupOfRing = ringLabelNorms.has(lowName) || (firstWord.length >= 4 && ringLabelNorms.has(firstWord));
      if (!dupOfRing) {
        for (const rc of ringCentersPx) {
          if (Math.hypot(px - rc.rx, py - rc.ry) < 6.5 && (rc.raw.includes(lowName) || rc.raw.includes(firstWord))) {
            dupOfRing = true;
            break;
          }
        }
      }
      if (!dupOfRing) {
        const isHeadline = Boolean(
          headlineCorpus && lowName.length >= 4 && headlineCorpus.includes(lowName)
        );
        labelCandidates.push({ name: ns.name, px, py, mag, isHeadline });
      }
    }
  }

  // Fast segment-to-AABB intersection test for asterism stroke clearance
  function segHitsRect(x0, y0, x1, y1, rx0, ry0, rx1, ry1) {
    let t0 = 0.0, t1 = 1.0;
    const dx = x1 - x0, dy = y1 - y0;
    const edges = [[-dx, x0 - rx0], [dx, rx1 - x0], [-dy, y0 - ry0], [dy, ry1 - y0]];
    for (let e = 0; e < 4; e++) {
      const p = edges[e][0], q = edges[e][1];
      if (Math.abs(p) < 1e-9) {
        if (q < 0) return false;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  // Non-overlapping labels (reserving top-left INSET A stamp, top-right North arrow badge, bright stars, rings & asterism strokes)
  const naBadgeW = isLarge ? 24 : (isMini ? 16 : 19);
  const naBadgeH = isLarge ? 34 : (isMini ? 22 : 26);
  const naBadgeX = boxX + boxW - naBadgeW - (isLarge ? 6 : 4);
  const naBadgeY = boxY + (isLarge ? 6 : 4);

  const ringDiscsPx = [];
  for (const ring of rings) {
    const rv = raDecToUnitVec(ring.raDeg, ring.decDeg);
    const rp = projectGnomonicDeg(rv, basis);
    if (!rp) continue;
    const [rx, ry] = toPx(rp[0], rp[1]);
    const rr = Math.max(isMini ? 5 : 7, ring.radiusDeg * pxPerDeg);
    ringDiscsPx.push({ rx, ry, rr });
  }

  const placed = [
    { x: boxX + 2, y: boxY + 2, w: isLarge ? 78 : 48, h: isLarge ? 20 : 14 },
    { x: naBadgeX - 2, y: naBadgeY - 2, w: naBadgeW + 4, h: naBadgeH + 4 },
  ];
  function canPlace(x, y, w, h, { checkStars = true, checkAsterism = true, checkRings = false } = {}) {
    if (x < boxX + 5 || x + w > boxX + boxW - 5 || y < boxY + 5 || y + h > boxY + boxH - 5) return false;
    for (const b of placed) {
      if (!(x + w + 3 < b.x || x > b.x + b.w + 3 || y + h + 2 < b.y || y > b.y + b.h + 2)) return false;
    }
    if (checkRings) {
      for (let i = 0; i < ringDiscsPx.length; i++) {
        const rd = ringDiscsPx[i];
        const pad = rd.rr + 4.5;
        const nearestX = Math.max(x, Math.min(rd.rx, x + w));
        const nearestY = Math.max(y, Math.min(rd.ry, y + h));
        if (Math.hypot(rd.rx - nearestX, rd.ry - nearestY) < pad) {
          return false;
        }
      }
    }
    if (checkStars) {
      for (let i = 0; i < drawnBrightStars.length; i++) {
        const bs = drawnBrightStars[i];
        const pad = bs.r + 2.5;
        if (bs.px >= x - pad && bs.px <= x + w + pad && bs.py >= y - pad && bs.py <= y + h + pad) {
          return false;
        }
      }
    }
    if (checkAsterism) {
      for (let i = 0; i < drawnAsterismSegs.length; i++) {
        const s = drawnAsterismSegs[i];
        if (segHitsRect(s[0], s[1], s[2], s[3], x - 2, y - 1.5, x + w + 2, y + h + 1.5)) {
          return false;
        }
      }
    }
    return true;
  }

  const ringFontPx = isLarge ? 12.5 : (isMini ? 8.5 : 10);
  const starFontPx = isLarge ? 12 : (isMini ? 8.5 : 10);
  const maxStarLabels = isLarge ? 10 : (isMini ? 2 : 4);

  ctx.textBaseline = "middle";
  ctx.font = `italic ${ringFontPx}px "EB Garamond", Georgia, serif`;
  for (const ring of rings) {
    const rv = raDecToUnitVec(ring.raDeg, ring.decDeg);
    const rp = projectGnomonicDeg(rv, basis);
    if (!rp) continue;
    const [rx, ry] = toPx(rp[0], rp[1]);
    const rr = Math.max(isMini ? 5 : 7, ring.radiusDeg * pxPerDeg);
    const tw = ctx.measureText(ring.label).width;
    // Guarantee >= 5px clear separation between dashed target ring circumference and label box edge!
    const minRingGap = isLarge ? 6.5 : 5.5;
    const offV = Math.ceil(ringFontPx * 0.5) + minRingGap;
    const offH = minRingGap + 1.0;
    const diagOff = rr * 0.72 + minRingGap;
    const candidates = [
      [rx - tw * 0.5, ry - rr - offV],
      [rx - tw * 0.5, ry + rr + offV],
      [rx + rr + offH, ry],
      [rx - rr - tw - offH, ry],
      [rx + diagOff, ry - diagOff],
      [rx - diagOff - tw, ry - diagOff],
      [rx + diagOff, ry + diagOff],
      [rx - diagOff - tw, ry + diagOff],
    ];
    let placedRing = false;
    for (const checkAst of [true, false]) {
      for (const [lx, ly] of candidates) {
        if (canPlace(lx, ly - ringFontPx * 0.5, tw, ringFontPx + 1, { checkStars: true, checkAsterism: checkAst })) {
          placed.push({ x: lx, y: ly - ringFontPx * 0.5, w: tw, h: ringFontPx + 1 });
          ctx.lineWidth = isLarge ? 3.2 : 2.4;
          ctx.strokeStyle = "rgba(1, 7, 12, 0.90)";
          ctx.strokeText(ring.label, lx, ly);
          ctx.fillStyle = pal.clusterLabel;
          ctx.fillText(ring.label, lx, ly);
          placedRing = true;
          break;
        }
      }
      if (placedRing) break;
    }
  }

  // Engraved live planet / Sun / Moon target reticle at field center when `bodyTarget` is provided
  if (bodyTarget && explicitCenterRa !== null) {
    const retR = isLarge ? 15 : (isMini ? 9 : 11);
    const isRx = Boolean(bodyTarget.isRetrograde);
    const reticleCol = isRx ? "#e86b58" : pal.clusterRing;
    const pipCol = isRx ? "#f28472" : pal.cornerGold;

    // Soft halo glow behind live body
    const bg = ctx.createRadialGradient(cx, cy, 1, cx, cy, retR * 1.45);
    bg.addColorStop(0, isRx ? "rgba(232, 107, 88, 0.28)" : pal.nebulaGlow);
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, retR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Dashed outer astrometric ring + 4 crosshair ticks
    ctx.save();
    ctx.strokeStyle = reticleCol;
    ctx.lineWidth = isLarge ? 1.1 : 0.85;
    ctx.setLineDash([3, 2.2]);
    ctx.beginPath();
    ctx.arc(cx, cy, retR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const tickIn = retR * 0.56;
    const tickOut = retR + (isLarge ? 5 : 3.5);
    ctx.beginPath();
    ctx.moveTo(cx - tickOut, cy); ctx.lineTo(cx - tickIn, cy);
    ctx.moveTo(cx + tickIn, cy);  ctx.lineTo(cx + tickOut, cy);
    ctx.moveTo(cx, cy - tickOut); ctx.lineTo(cx, cy - tickIn);
    ctx.moveTo(cx, cy + tickIn);  ctx.lineTo(cx, cy + tickOut);
    ctx.stroke();
    ctx.restore();

    // Luminous central body disc
    ctx.fillStyle = pipCol;
    ctx.beginPath();
    ctx.arc(cx, cy, isLarge ? 3.8 : 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Crisp body label cleanly above reticle (zero raw Unicode Rx fallback!)
    const lblText = `${bodyTarget.name || "Body"}${isRx ? " Rx" : ""}`;
    const bfPx = isLarge ? 13 : (isMini ? 9 : 10.5);
    ctx.font = `italic ${bfPx}px "EB Garamond", Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const ly = cy - retR - (isLarge ? 7 : 5);
    ctx.lineWidth = isLarge ? 3.2 : 2.4;
    ctx.strokeStyle = "rgba(1, 7, 12, 0.92)";
    ctx.strokeText(lblText, cx, ly);
    ctx.fillStyle = reticleCol;
    ctx.fillText(lblText, cx, ly);

    // Reserve center reticle footprint so star labels never overlap it
    placed.push({
      x: cx - retR - 14,
      y: ly - bfPx - 2,
      w: (retR + 14) * 2,
      h: retR * 2 + bfPx + 10,
    });
  }

  // Project live Solar System planets falling inside the FOV (close planetary conjunctions & ecliptic visitors!)
  if (Array.isArray(livePlanets) && livePlanets.length > 0) {
    const normalizeBodyLabel = (raw) =>
      String(raw || "")
        .trim()
        .toLowerCase()
        .replace(/^(?:natal|live|transit)\s+/i, "")
        .trim();
    const rawTargetName = String(bodyTarget?.name || "").trim();
    const targetIsNatal = Boolean(bodyTarget?.isNatal || /^natal\s+/i.test(rawTargetName));
    const targetNorm = normalizeBodyLabel(rawTargetName);
    const pFontPx = isLarge ? 11.5 : (isMini ? 8.2 : 9.5);
    const pDotR = isLarge ? 3.2 : (isMini ? 2.1 : 2.5);
    for (const lp of livePlanets) {
      if (!lp || !lp.name) continue;
      const lpNorm = normalizeBodyLabel(lp.name);
      if (!targetIsNatal && targetNorm && lpNorm === targetNorm) continue;
      let pVec = null;
      if (Array.isArray(lp.j2000Vec) && lp.j2000Vec.length >= 3) {
        const vx = toFiniteNumberOrNull(lp.j2000Vec[0]);
        const vy = toFiniteNumberOrNull(lp.j2000Vec[1]);
        const vz = toFiniteNumberOrNull(lp.j2000Vec[2]);
        if (vx !== null && vy !== null && vz !== null) {
          const vl = Math.hypot(vx, vy, vz);
          if (vl > 1e-9) {
            pVec = [vx / vl, vy / vl, vz / vl];
          }
        }
      } else {
        const pra = toFiniteNumberOrNull(lp.raDeg);
        const pdec = toFiniteNumberOrNull(lp.decDeg);
        if (pra !== null && pdec !== null) {
          pVec = raDecToUnitVec(pra, pdec);
        }
      }
      if (!pVec) continue;
      const g = projectGnomonicDeg(pVec, basis);
      if (!g) continue;
      const [px, py] = toPx(g[0], g[1]);
      if (px < boxX + 5 || px > boxX + boxW - 5 || py < boxY + 5 || py > boxY + boxH - 5) continue;
      // Avoid overlapping center reticle when a natal target and its live counterpart share exact coordinates
      if (targetIsNatal && targetNorm && lpNorm === targetNorm && Math.hypot(px - cx, py - cy) < (isLarge ? 10 : 7)) {
        continue;
      }

      const isRx = Boolean(lp.isRetrograde);
      const ringCol = isRx ? "#e86b58" : pal.clusterRing;
      const fillCol = isRx ? "#f28472" : pal.cornerGold;

      ctx.save();
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = isLarge ? 1.0 : 0.8;
      ctx.beginPath();
      ctx.arc(px, py, pDotR + (isLarge ? 3.0 : 2.2), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.arc(px, py, pDotR, 0, Math.PI * 2);
      ctx.fill();

      const displayLpName = (targetIsNatal && lpNorm === targetNorm && !/^live\s+/i.test(String(lp.name)))
        ? `Live ${lp.name}`
        : lp.name;
      const pLabel = `${displayLpName}${isRx ? " Rx" : ""}`;
      ctx.font = `italic ${pFontPx}px "EB Garamond", Georgia, serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const tw = ctx.measureText(pLabel).width;
      const offX = pDotR + (isLarge ? 6 : 4.5);
      const offY = pDotR + (isLarge ? 6 : 4.5);
      const pCandidates = [
        [px + offX, py - offY],
        [px - tw - offX, py - offY],
        [px + offX, py + offY],
        [px - tw - offX, py + offY],
        [px + offX + 2, py],
        [px - tw - offX - 2, py],
      ];
      let chosen = null;
      for (const [lx, ly] of pCandidates) {
        if (canPlace(lx, ly - pFontPx * 0.5, tw, pFontPx + 1, { checkStars: false, checkAsterism: false })) {
          chosen = [lx, ly];
          break;
        }
      }
      if (!chosen) {
        const clampedX = Math.max(boxX + 4, Math.min(boxX + boxW - tw - 4, px + offX));
        const clampedY = Math.max(boxY + pFontPx * 0.6 + 2, Math.min(boxY + boxH - pFontPx * 0.6 - 2, py + offY));
        chosen = [clampedX, clampedY];
      }
      placed.push({ x: chosen[0], y: chosen[1] - pFontPx * 0.5, w: tw, h: pFontPx + 1 });
      ctx.lineWidth = isLarge ? 3.0 : 2.2;
      ctx.strokeStyle = "rgba(1, 7, 12, 0.92)";
      ctx.strokeText(pLabel, chosen[0], chosen[1]);
      ctx.fillStyle = ringCol;
      ctx.fillText(pLabel, chosen[0], chosen[1]);
      ctx.restore();
    }
  }

  labelCandidates.sort((a, b) => (b.isHeadline ? 1 : 0) - (a.isHeadline ? 1 : 0) || (a.mag - b.mag));
  ctx.font = `400 ${starFontPx}px "EB Garamond", Georgia, serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let starLbls = 0;
  for (const st of labelCandidates) {
    if (starLbls >= maxStarLabels) break;
    const tw = ctx.measureText(st.name).width;
    const offX = isLarge ? 8 : 6.5;
    const offY = isLarge ? 8.5 : 7;
    const tries = [
      [st.px + offX, st.py - offY],
      [st.px - tw - offX, st.py - offY],
      [st.px + offX, st.py + offY],
      [st.px - tw - offX, st.py + offY],
      [st.px + offX + 2, st.py],
      [st.px - tw - offX - 2, st.py],
      [st.px - tw * 0.5, st.py - offY - 3],
      [st.px - tw * 0.5, st.py + offY + 3],
    ];
    let didPlace = false;
    const astPasses = st.isHeadline ? [true, false] : [true];
    for (const checkAst of astPasses) {
      for (const [lx, ly] of tries) {
        if (canPlace(lx, ly - starFontPx * 0.5, tw, starFontPx + 1, { checkStars: true, checkAsterism: checkAst, checkRings: true })) {
          placed.push({ x: lx, y: ly - starFontPx * 0.5, w: tw, h: starFontPx + 1 });
          ctx.lineWidth = isLarge ? 3.0 : 2.4;
          ctx.strokeStyle = "rgba(1, 7, 12, 0.90)";
          ctx.strokeText(st.name, lx, ly);
          ctx.fillStyle = pal.label;
          ctx.fillText(st.name, lx, ly);
          starLbls++;
          didPlace = true;
          break;
        }
      }
      if (didPlace) break;
    }
  }

  // Stearns corner stamp (`INSET A`) inside top-left of inset plate
  ctx.font = `400 ${isLarge ? 11 : (isMini ? 7.5 : 8.5)}px "EB Garamond", Georgia, serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.lineWidth = isLarge ? 2.8 : 2.0;
  ctx.strokeStyle = "rgba(1, 7, 12, 0.88)";
  ctx.strokeText("INSET A", boxX + (isLarge ? 9 : 5), boxY + (isLarge ? 7 : 4));
  ctx.fillStyle = pal.scaleInk;
  ctx.fillText("INSET A", boxX + (isLarge ? 9 : 5), boxY + (isLarge ? 7 : 4));

  // Stearns Celestial North Arrow inside crisp dark-vellum top-right badge (never collides with border asterisms!)
  ctx.save();
  ctx.fillStyle = presetId === "GILDED_OBSIDIAN"
    ? "rgba(14, 12, 10, 0.88)"
    : (presetId === "ROSE_AMETHYST"
      ? "rgba(32, 18, 31, 0.88)"
      : (presetId === "DUNE_TAROT"
        ? "rgba(24, 15, 8, 0.88)"
        : (presetId === "CELESTIAL_EMERALD"
          ? "rgba(7, 20, 16, 0.88)"
          : (presetId === "CELESTIAL_SKY"
            ? "rgba(28, 54, 76, 0.88)"
            : (presetId === "ARCHIVAL_SUN"
              ? "rgba(236, 224, 174, 0.92)"
              : (presetId === "ASA_SMITH_1850" ? "rgba(18, 17, 15, 0.88)" : "rgba(4, 11, 17, 0.88)"))))));
  ctx.fillRect(naBadgeX, naBadgeY, naBadgeW, naBadgeH);
  ctx.strokeStyle = pal.rimInner;
  ctx.lineWidth = 0.65;
  ctx.strokeRect(naBadgeX + 0.5, naBadgeY + 0.5, naBadgeW - 1, naBadgeH - 1);

  const nax = naBadgeX + naBadgeW * 0.5;
  const nay = naBadgeY + naBadgeH * 0.48;
  ctx.strokeStyle = pal.clusterRing;
  ctx.fillStyle = pal.clusterRing;
  ctx.lineWidth = isLarge ? 1.1 : 0.8;
  // Rotate arrow to point toward true celestial North when polar tangent basis is active (|cz| > 0.96)
  ctx.save();
  const arrowPivotY = nay - (isLarge ? 3.5 : 2.0);
  ctx.translate(nax, arrowPivotY);
  if (basis.northArrowRotRad) {
    ctx.rotate(basis.northArrowRotRad);
  }
  ctx.beginPath();
  ctx.moveTo(0, isLarge ? 8.0 : 4.5);
  ctx.lineTo(0, isLarge ? -6.0 : -3.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, isLarge ? -8.5 : -5.5);
  ctx.lineTo(-(isLarge ? 3.0 : 1.9), isLarge ? -3.0 : -2.0);
  ctx.lineTo(isLarge ? 3.0 : 1.9, isLarge ? -3.0 : -2.0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = `italic ${isLarge ? 10.5 : (isMini ? 7.5 : 8.5)}px "EB Garamond", Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = pal.scaleInk;
  ctx.fillText("N", nax, nay + (isLarge ? 5.5 : 3.2));
  ctx.restore();

  ctx.restore(); // end interior rectangular clip

  // Warm Gilded Tarot Double-Hairline Neatline + Corner Diamond Finials!
  ctx.strokeStyle = pal.rimOuter;
  ctx.lineWidth = isLarge ? 1.25 : 0.95;
  ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

  ctx.strokeStyle = pal.rimInner;
  ctx.lineWidth = isLarge ? 0.75 : 0.55;
  ctx.strokeRect(boxX + 3.5, boxY + 3.5, boxW - 7, boxH - 7);

  // 4-Corner Tarot Diamond Ticks anchored to the double-neatline intersections
  const dSz = isLarge ? 3.4 : (isMini ? 2.0 : 2.5);
  const corners = [
    [boxX + 0.5, boxY + 0.5],
    [boxX + boxW - 0.5, boxY + 0.5],
    [boxX + boxW - 0.5, boxY + boxH - 0.5],
    [boxX + 0.5, boxY + boxH - 0.5],
  ];
  ctx.fillStyle = pal.cornerGold;
  for (const [kx, ky] of corners) {
    ctx.beginPath();
    ctx.moveTo(kx, ky - dSz);
    ctx.lineTo(kx + dSz, ky);
    ctx.lineTo(kx, ky + dSz);
    ctx.lineTo(kx - dSz, ky);
    ctx.closePath();
    ctx.fill();
  }

  // Perimeter RA/Dec coordinate ticks & genuine Stearns coordinate labels along top & left neatlines!
  // Always use exact inverse gnomonic projection at all declinations (eliminates mid-dec cos(dec) RA drift & polar fallback errors).
  ctx.strokeStyle = pal.rimOuter;
  ctx.lineWidth = isLarge ? 0.85 : 0.65;
  ctx.font = `400 ${isLarge ? 11 : (isMini ? 6.8 : 8)}px "EB Garamond", Georgia, serif`;
  ctx.fillStyle = pal.scaleInk;
  ctx.beginPath();
  const dyTopDeg = (cy - boxY) / pxPerDeg;
  for (let i = 1; i <= raTickCount; i++) {
    const frac = i / (raTickCount + 1);
    const tx = boxX + boxW * frac;
    const dxDeg = (tx - cx) / pxPerDeg;

    let raDegTick = null;
    const xe = -dxDeg * DEG2RAD;
    const yn = dyTopDeg * DEG2RAD;
    const vx = basis.c[0] + xe * basis.e[0] + yn * basis.n[0];
    const vy = basis.c[1] + xe * basis.e[1] + yn * basis.n[1];
    const vz = basis.c[2] + xe * basis.e[2] + yn * basis.n[2];
    const eqTick = j2000VecToEquatorial([vx, vy, vz]);
    if (eqTick && Math.abs(eqTick.decDeg) < 89.2) {
      raDegTick = ((eqTick.raDeg % 360) + 360) % 360;
    }

    ctx.moveTo(tx, boxY); ctx.lineTo(tx, boxY + (isLarge ? 5 : 3));
    ctx.moveTo(tx, boxY + boxH); ctx.lineTo(tx, boxY + boxH - (isLarge ? 5 : 3));

    if (raDegTick !== null) {
      const raTotalMin = Math.round((raDegTick / 15) * 60) % 1440;
      const rh = Math.floor(raTotalMin / 60) % 24;
      const rm = raTotalMin % 60;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${rh}h${String(rm).padStart(2, "0")}`, tx, boxY - (isLarge ? 4 : 2));
    }
  }
  const dxLeftDeg = (boxX - cx) / pxPerDeg;
  for (let j = 1; j <= decTickCount; j++) {
    const frac = j / (decTickCount + 1);
    const ty = boxY + boxH * frac;
    const dyDeg = (cy - ty) / pxPerDeg;
    const xe = -dxLeftDeg * DEG2RAD;
    const yn = dyDeg * DEG2RAD;
    const vx = basis.c[0] + xe * basis.e[0] + yn * basis.n[0];
    const vy = basis.c[1] + xe * basis.e[1] + yn * basis.n[1];
    const vz = basis.c[2] + xe * basis.e[2] + yn * basis.n[2];
    const eqTick = j2000VecToEquatorial([vx, vy, vz]);
    const rawDec = eqTick ? eqTick.decDeg : null;
    if (rawDec === null || rawDec < -90.0 || rawDec > 90.0) continue; // Never print impossible declinations past ±90° pole

    ctx.moveTo(boxX, ty); ctx.lineTo(boxX + (isLarge ? 5 : 3), ty);
    ctx.moveTo(boxX + boxW, ty); ctx.lineTo(boxX + boxW - (isLarge ? 5 : 3), ty);

    const decTick = Math.max(-90, Math.min(90, Math.round(rawDec)));
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`${decTick >= 0 ? "+" : ""}${decTick}\u00b0`, boxX - (isLarge ? 5 : 2.5), ty);
  }
  ctx.stroke();

  // Authentic Stearns Alternating Graphical Degree Scale Bar (`0  ½  scaleBarDeg°`) below frame
  // Adjust scaleBarDeg to a clean round degree value so `barW === scaleBarDeg * pxPerDeg` is ALWAYS cartographically true!
  const minBarW = isMini ? 38 : 48;
  const maxBarW = boxW * 0.56;
  const NICE_SCALE_DEGS = [0.5, 1, 2, 3, 5, 10, 15, 20];
  if (scaleBarDeg * pxPerDeg < minBarW || scaleBarDeg * pxPerDeg > maxBarW) {
    const inRange = NICE_SCALE_DEGS.filter((d) => d * pxPerDeg >= minBarW && d * pxPerDeg <= maxBarW);
    if (inRange.length > 0) {
      scaleBarDeg = inRange.reduce((best, d) =>
        Math.abs(d - scaleBarDeg) < Math.abs(best - scaleBarDeg) ? d : best
      , inRange[0]);
    } else {
      const targetW = (minBarW + maxBarW) * 0.5;
      scaleBarDeg = NICE_SCALE_DEGS.reduce((best, d) =>
        Math.abs(d * pxPerDeg - targetW) < Math.abs(best * pxPerDeg - targetW) ? d : best
      , NICE_SCALE_DEGS[0]);
    }
  }
  const barW = scaleBarDeg * pxPerDeg;
  if (canvas?.dataset) {
    canvas.dataset.scaleBarDeg = String(scaleBarDeg);
  }
  const barH = isLarge ? 4.5 : 3.0;
  const barX0 = cx - barW * 0.5;
  const barY = boxY + boxH + (isLarge ? 10 : 5);
  const segs = 4;
  const segW = barW / segs;

  ctx.strokeStyle = pal.scaleInk;
  ctx.lineWidth = isLarge ? 0.85 : 0.65;
  ctx.strokeRect(barX0, barY, barW, barH);
  ctx.fillStyle = pal.scaleInk;
  for (let s = 0; s < segs; s++) {
    if (s % 2 === 0) {
      ctx.fillRect(barX0 + s * segW, barY, segW, barH);
    }
  }

  ctx.font = `400 ${isLarge ? 11.5 : (isMini ? 7.5 : 9)}px "EB Garamond", Georgia, serif`;
  ctx.fillStyle = pal.scaleInk;
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  const fmtBarDeg = (v) => (Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2))));
  ctx.fillText("0", barX0, barY + barH + (isLarge ? 3.5 : 2));
  ctx.fillText(`${fmtBarDeg(scaleBarDeg / 2)}\u00b0`, barX0 + barW * 0.5, barY + barH + (isLarge ? 3.5 : 2));
  ctx.fillText(`${fmtBarDeg(scaleBarDeg)}\u00b0`, barX0 + barW, barY + barH + (isLarge ? 3.5 : 2));

  ctx.restore();
  return { scaleBarDeg, fovDeg };
}
