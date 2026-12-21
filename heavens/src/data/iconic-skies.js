/**
 * Map of the Heavens — Curated Daily Rotating Iconic Astronomical Landmarks
 * =========================================================================
 * Twelve revered historical, sacred, and astronomical observing sites across
 * six continents with verified geographic coordinates and IANA timezones.
 * Used as a deterministic daily sky destination when IP geolocation is
 * unavailable or when a visitor explores the live firmament.
 */

export const ICONIC_SKY_LOCATIONS = Object.freeze([
  Object.freeze({
    id: "haleakala-maui",
    name: "Haleakal\u0101 Summit",
    admin1: "Maui, Hawai\u02BBi",
    country: "United States",
    latDeg: 20.7097,
    lonDeg: -156.2533,
    ianaTz: "Pacific/Honolulu",
    titleLocation: "HALEAKAL\u0100 SUMMIT",
    blurb: "House of the Sun — 3,055 m volcanic summit above the Pacific inversion layer with crisp equatorial-to-southern horizons.",
  }),
  Object.freeze({
    id: "stonehenge-wiltshire",
    name: "Stonehenge",
    admin1: "Wiltshire",
    country: "United Kingdom",
    latDeg: 51.1789,
    lonDeg: -1.8262,
    ianaTz: "Europe/London",
    titleLocation: "STONEHENGE",
    blurb: "Neolithic sarsen stone ring aligned along the summer solstice sunrise and winter solstice sunset axis on Salisbury Plain.",
  }),
  Object.freeze({
    id: "machu-picchu-peru",
    name: "Machu Picchu",
    admin1: "Cusco",
    country: "Peru",
    latDeg: -13.1631,
    lonDeg: -72.5450,
    ianaTz: "America/Lima",
    titleLocation: "MACHU PICCHU",
    blurb: "High Andean citadel of the Intihuatana solar stone and Torreon solstice windows beneath the Southern Cross.",
  }),
  Object.freeze({
    id: "chaco-canyon-nm",
    name: "Chaco Canyon",
    admin1: "New Mexico",
    country: "United States",
    latDeg: 36.0585,
    lonDeg: -107.9616,
    ianaTz: "America/Denver",
    titleLocation: "CHACO CANYON",
    blurb: "Ancestral Puebloan International Dark Sky Park famed for Fajada Butte's solstice Sun Dagger and lunar standstill alignments.",
  }),
  Object.freeze({
    id: "purple-mountain-nanjing",
    name: "Purple Mountain Observatory",
    admin1: "Nanjing",
    country: "China",
    latDeg: 32.0672,
    lonDeg: 118.8294,
    ianaTz: "Asia/Shanghai",
    titleLocation: "PURPLE MOUNTAIN",
    blurb: "Historic Zijinshan ridge overlooking Nanjing, preserving Ming-dynasty bronze armillary spheres beside modern telescopes.",
  }),
  Object.freeze({
    id: "giza-plateau-egypt",
    name: "Giza Plateau",
    admin1: "Giza",
    country: "Egypt",
    latDeg: 29.9792,
    lonDeg: 31.1342,
    ianaTz: "Africa/Cairo",
    titleLocation: "GIZA PLATEAU",
    blurb: "Ancient limestone plateau whose Great Pyramid aligns within arcminutes of true cardinal north and the circumpolar stars.",
  }),
  Object.freeze({
    id: "tikal-guatemala",
    name: "Tikal",
    admin1: "Pet\u00E9n",
    country: "Guatemala",
    latDeg: 17.2220,
    lonDeg: -89.6237,
    ianaTz: "America/Guatemala",
    titleLocation: "TIKAL",
    blurb: "Classic Maya temple towers rising above the Pet\u00E9n canopy where astronomer-scribes tracked Venus synodic cycles and eclipses.",
  }),
  Object.freeze({
    id: "mauna-kea-hawaii",
    name: "Mauna Kea",
    admin1: "Hawai\u02BBi",
    country: "United States",
    latDeg: 19.8207,
    lonDeg: -155.4681,
    ianaTz: "Pacific/Honolulu",
    titleLocation: "MAUNA KEA",
    blurb: "Sacred 4,207 m summit in the central Pacific commanding views of the entire northern celestial sphere and most of the southern sky.",
  }),
  Object.freeze({
    id: "angkor-wat-cambodia",
    name: "Angkor Wat",
    admin1: "Siem Reap",
    country: "Cambodia",
    latDeg: 13.4125,
    lonDeg: 103.8670,
    ianaTz: "Asia/Phnom_Penh",
    titleLocation: "ANGKOR WAT",
    blurb: "Twelfth-century Khmer temple mountain whose western causeway frames the vernal and autumnal equinox sunrise over the central tower.",
  }),
  Object.freeze({
    id: "sedona-arizona",
    name: "Sedona",
    admin1: "Arizona",
    country: "United States",
    latDeg: 34.8697,
    lonDeg: -111.7610,
    ianaTz: "America/Phoenix",
    titleLocation: "SEDONA",
    blurb: "High-desert red-rock amphitheater and certified International Dark Sky Community under dry Colorado Plateau skies.",
  }),
  Object.freeze({
    id: "delphi-greece",
    name: "Delphi",
    admin1: "Phocis",
    country: "Greece",
    latDeg: 38.4824,
    lonDeg: 22.5010,
    ianaTz: "Europe/Athens",
    titleLocation: "DELPHI",
    blurb: "Sanctuary of Apollo terraced into the southern slopes of Mount Parnassus beneath clear Aegean constellations.",
  }),
  Object.freeze({
    id: "uluru-australia",
    name: "Uluru",
    admin1: "Northern Territory",
    country: "Australia",
    latDeg: -25.3444,
    lonDeg: 131.0369,
    ianaTz: "Australia/Darwin",
    titleLocation: "ULURU",
    blurb: "Red Centre monolith beneath pristine southern skies where the Milky Way core arches overhead and the Magellanic Clouds culminate ~45° above the southern horizon.",
  }),
]);

/**
 * Deterministically select one iconic astronomical landmark per UTC calendar day.
 */
export function getDailyIconicSkyLocation(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const safeDate = Number.isFinite(d.getTime()) ? d : new Date();
  const utcDayIndex = Math.floor(
    Date.UTC(safeDate.getUTCFullYear(), safeDate.getUTCMonth(), safeDate.getUTCDate()) / 86400000
  );
  const len = ICONIC_SKY_LOCATIONS.length;
  const idx = ((utcDayIndex % len) + len) % len;
  const site = ICONIC_SKY_LOCATIONS[idx];
  const shortRegion = site.country === "United States" && site.admin1
    ? site.admin1
    : (site.admin1 && site.admin1 !== site.name ? site.admin1 : site.country);
  const label = shortRegion ? `${site.name}, ${shortRegion}` : site.name;

  return {
    id: site.id,
    name: site.name,
    admin1: site.admin1,
    country: site.country,
    latDeg: site.latDeg,
    lonDeg: site.lonDeg,
    ianaTz: site.ianaTz,
    titleLocation: site.titleLocation,
    blurb: site.blurb,
    label,
    locationName: label.toUpperCase(),
  };
}
