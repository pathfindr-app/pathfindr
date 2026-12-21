/**
 * Map of the Heavens — "The Stars Over Your Dune Showing" Theater & Showtime Module
 * ==================================================================================
 * Powers the signature Dune Tarot theatrical keepsake experience:
 *   - Pick from curated landmark IMAX / 70mm cinemas OR enter any custom theater name
 *     paired with any worldwide city (via offline commercial-safe `WORLD_CITIES`) or
 *     direct coordinates.
 *   - Choose Opening Night (Dec 18, 2026) quick showtime presets or any custom date/time.
 *   - Computes the exact real astronomical sky directly over that theater at that
 *     exact showtime, stamps the 3D engraved arched header (`THE STARS OVER <THEATER>`),
 *     and generates a shareable deep-link URL.
 */

import {
  attachWorldLocationPicker,
  buildLocationProfile,
  resolveTimezoneForDate,
} from "./world-location-picker.js";
import {
  attachCelestialDatePicker,
  attachCelestialTimePicker,
} from "./celestial-date-picker.js";
import { normalizeLocationSearchText } from "../data/world-cities.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

export const DUNE_RELEASE_SHOWTIMES = Object.freeze([
  { id: "dec17_preview", label: "Dec 17 · 7:00 PM", sub: "Preview", dateStr: "2026-12-17", timeStr: "19:00:00" },
  { id: "dec18_opening", label: "Dec 18 · 7:00 PM", sub: "Opening Night", dateStr: "2026-12-18", timeStr: "19:00:00" },
  { id: "dec18_late",    label: "Dec 18 · 10:15 PM", sub: "Late IMAX", dateStr: "2026-12-18", timeStr: "22:15:00" },
  { id: "dec19_matinee", label: "Dec 19 · 2:30 PM", sub: "Matinee", dateStr: "2026-12-19", timeStr: "14:30:00" },
  { id: "dec19_evening", label: "Dec 19 · 7:30 PM", sub: "Saturday", dateStr: "2026-12-19", timeStr: "19:30:00" },
]);

export const FEATURED_DUNE_THEATERS = Object.freeze([
  // Hawaiʻi
  { name: "Regal Maui Mall", fullName: "Regal Maui Mall Megaplex", city: "Kahului, Maui", latDeg: 20.8893, lonDeg: -156.4729, ianaTz: "Pacific/Honolulu" },
  { name: "Consolidated Ward", fullName: "Consolidated Theatres Ward 16", city: "Honolulu, HI", latDeg: 21.2923, lonDeg: -157.8527, ianaTz: "Pacific/Honolulu" },
  { name: "Regal Dole Cannery", fullName: "Regal Dole Cannery IMAX", city: "Honolulu, HI", latDeg: 21.3204, lonDeg: -157.8689, ianaTz: "Pacific/Honolulu" },
  // Iconic 70mm / Flagship IMAX US
  { name: "AMC Lincoln Square", fullName: "AMC Lincoln Square 13 IMAX", city: "New York, NY", latDeg: 40.7749, lonDeg: -73.9819, ianaTz: "America/New_York" },
  { name: "TCL Chinese Theatre", fullName: "TCL Chinese Theatre IMAX", city: "Hollywood, CA", latDeg: 34.1020, lonDeg: -118.3409, ianaTz: "America/Los_Angeles" },
  { name: "AMC CityWalk IMAX", fullName: "AMC Universal CityWalk IMAX", city: "Los Angeles, CA", latDeg: 34.1364, lonDeg: -118.3526, ianaTz: "America/Los_Angeles" },
  { name: "AMC Metreon 16", fullName: "AMC Metreon 16 IMAX", city: "San Francisco, CA", latDeg: 37.7842, lonDeg: -122.4033, ianaTz: "America/Los_Angeles" },
  { name: "Regal Irvine Spectrum", fullName: "Regal Irvine Spectrum IMAX", city: "Irvine, CA", latDeg: 33.6508, lonDeg: -117.7440, ianaTz: "America/Los_Angeles" },
  { name: "Alamo South Lamar", fullName: "Alamo Drafthouse South Lamar", city: "Austin, TX", latDeg: 30.2557, lonDeg: -97.7627, ianaTz: "America/Chicago" },
  { name: "Bob Bullock IMAX", fullName: "Bullock Museum IMAX Theatre", city: "Austin, TX", latDeg: 30.2804, lonDeg: -97.7387, ianaTz: "America/Chicago" },
  { name: "Boeing IMAX Seattle", fullName: "Pacific Science Center IMAX", city: "Seattle, WA", latDeg: 47.6193, lonDeg: -122.3510, ianaTz: "America/Los_Angeles" },
  { name: "AMC River East 21", fullName: "AMC River East 21", city: "Chicago, IL", latDeg: 41.8915, lonDeg: -87.6184, ianaTz: "America/Chicago" },
  { name: "Cinemark Dallas IMAX", fullName: "Cinemark 17 & IMAX", city: "Dallas, TX", latDeg: 32.9125, lonDeg: -96.8891, ianaTz: "America/Chicago" },
  { name: "Harkins Arizona Mills", fullName: "Harkins Arizona Mills IMAX", city: "Tempe, AZ", latDeg: 33.3834, lonDeg: -111.9647, ianaTz: "America/Phoenix" },
  { name: "Airbus IMAX VA", fullName: "Airbus IMAX Udvar-Hazy", city: "Chantilly, VA", latDeg: 38.9109, lonDeg: -77.4442, ianaTz: "America/New_York" },
  { name: "Regal Mall of Georgia", fullName: "Regal Mall of Georgia IMAX", city: "Buford, GA", latDeg: 34.0667, lonDeg: -83.9873, ianaTz: "America/New_York" },
  { name: "AMC Boston Common", fullName: "AMC Boston Common 19", city: "Boston, MA", latDeg: 42.3532, lonDeg: -71.0641, ianaTz: "America/New_York" },
  { name: "Autonation IMAX", fullName: "AutoNation IMAX Museum", city: "Fort Lauderdale, FL", latDeg: 26.1206, lonDeg: -80.1483, ianaTz: "America/New_York" },
  { name: "AMC Westminster 24", fullName: "AMC Westminster Promenade", city: "Denver, CO", latDeg: 39.8897, lonDeg: -105.0725, ianaTz: "America/Denver" },
  { name: "Regal Opry Mills", fullName: "Regal Opry Mills IMAX", city: "Nashville, TN", latDeg: 36.2039, lonDeg: -86.6928, ianaTz: "America/Chicago" },
  { name: "AMC King of Prussia", fullName: "Regal UA King of Prussia IMAX", city: "King of Prussia, PA", latDeg: 40.0884, lonDeg: -75.3941, ianaTz: "America/New_York" },
  // Global Iconic Cinemas
  { name: "BFI IMAX London", fullName: "BFI IMAX Waterloo", city: "London, UK", latDeg: 51.5050, lonDeg: -0.1135, ianaTz: "Europe/London" },
  { name: "Scotiabank Toronto", fullName: "Scotiabank Theatre IMAX", city: "Toronto, ON", latDeg: 43.6490, lonDeg: -79.3910, ianaTz: "America/Toronto" },
  { name: "Cineplex Vaughan", fullName: "Cineplex Vaughan IMAX", city: "Vaughan, ON", latDeg: 43.7885, lonDeg: -79.5469, ianaTz: "America/Toronto" },
  { name: "Le Grand Rex", fullName: "Le Grand Rex", city: "Paris, France", latDeg: 48.8706, lonDeg: 2.3478, ianaTz: "Europe/Paris" },
  { name: "IMAX Melbourne", fullName: "IMAX Melbourne Museum", city: "Melbourne, AU", latDeg: -37.8035, lonDeg: 144.9704, ianaTz: "Australia/Melbourne" },
  { name: "TOHO Shinjuku IMAX", fullName: "TOHO Cinemas Shinjuku IMAX", city: "Tokyo, Japan", latDeg: 35.6951, lonDeg: 139.7019, ianaTz: "Asia/Tokyo" },
  { name: "CGV Yongsan IMAX", fullName: "CGV Yongsan I'Park Mall IMAX", city: "Seoul, South Korea", latDeg: 37.5298, lonDeg: 126.9648, ianaTz: "Asia/Seoul" },
]);

const DUNE_THEATERS_INDEXED = FEATURED_DUNE_THEATERS.map((t) => ({
  ...t,
  _haystack: normalizeLocationSearchText(`${t.name} ${t.fullName} ${t.city}`),
}));

/**
 * Search curated landmark theaters by name or city.
 */
export function searchFeaturedTheaters(query) {
  const q = normalizeLocationSearchText(query || "");
  if (!q) return DUNE_THEATERS_INDEXED.slice(0, 7);
  const tokens = q.split(" ").filter(Boolean);
  return DUNE_THEATERS_INDEXED.filter((t) =>
    tokens.every((tok) => t._haystack.includes(tok))
  ).slice(0, 7);
}

/**
 * Real-Galaxy Dune Astronomical Lore (Frank Herbert's Dune Canon):
 * Arrakis is the 3rd planet orbiting Canopus (Alpha Carinae, HIP 30438),
 * the second-brightest star in Earth's night sky (~310 light-years away in Carina),
 * orbited by its two moons: Krelln (First Moon, bearing a human fist) and
 * Arvon (Second Moon, bearing the kangaroo mouse Muad'Dib).
 */
export const CANOPUS_ARRAKIS_LORE = Object.freeze({
  starName: "Canopus",
  bayer: "\u03b1 Carinae",
  hip: 30438,
  starIndex: 1,
  constellation: "Carina",
  constellationEntityIndex: 13,
  distanceLy: 310,
  magnitude: -0.62,
  // Verified J2000 unit equatorial vector from heavens/data/stars.bin (starIndex 1)
  j2000Vec: Object.freeze([-0.06322231, 0.60274202, -0.79542756]),
  planetName: "Arrakis",
  orbitPosition: "3rd planet of Canopus",
  moons: Object.freeze([
    { name: "Krelln", role: "First Moon", figure: "Human Fist" },
    { name: "Arvon", role: "Second Moon", figure: "Muad'Dib (Desert Mouse)" },
  ]),
  summary: "In Frank Herbert's Dune, Arrakis is the 3rd planet orbiting Canopus (\u03b1 Carinae, 310 ly in Carina), circled by twin moons Krelln (First Moon) and Arvon (Muad'Dib).",
});

/**
 * Normalize the Dune Tarot 3D arched left header so it reads
 * "CELESTIAL SKY OVER MY DUNE SHOWING" with exact 0.000° mirror symmetry,
 * while the theater name engraves cleanly in the colophon & Ephemeris subtitle.
 */
export function formatDunePlateLeftTitle(_theaterName = "", _fallbackCity = "") {
  return "CELESTIAL SKY OVER MY DUNE SHOWING";
}

export function formatDuneShowtimePill(dateStr, timeStr, tzLabel = "") {
  const dParts = String(dateStr || "2026-12-18").split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = months[Math.max(0, Math.min(11, (dParts[1] || 12) - 1))];
  const day = dParts[2] || 18;
  const tParts = String(timeStr || "19:00").split(":").map(Number);
  const h24 = Number.isFinite(tParts[0]) ? tParts[0] : 19;
  const min = Number.isFinite(tParts[1]) ? tParts[1] : 0;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mm = String(min).padStart(2, "0");
  return `${m} ${day}, ${dParts[0] || 2026} \u00b7 ${h12}:${mm} ${ampm}${tzLabel ? ` ${tzLabel}` : ""}`;
}

/**
 * Parse `?theater=...` URL params for shareable Dune Showing deep-links.
 */
export function parseDuneShowingFromUrl(params) {
  if (!params) return null;
  const theater = String(params.get("theater") || "").trim();
  if (!theater) return null;
  const city = String(params.get("city") || "").trim();
  const lat = toFiniteNumberOrNull(params.get("lat"));
  const lon = toFiniteNumberOrNull(params.get("lon"));
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(params.get("date") || ""))
    ? params.get("date")
    : "2026-12-18";
  const rawTime = String(params.get("time") || "19:00").trim();
  const timeStr = /^\d{1,2}:\d{2}(:\d{2})?$/.test(rawTime)
    ? (rawTime.length === 5 ? `${rawTime}:00` : rawTime)
    : "19:00:00";
  const ianaTz = String(params.get("ianaTz") || "").trim() || null;

  if (lat === null || lon === null) {
    // Try matching a featured theater by name
    const match = searchFeaturedTheaters(theater)[0];
    if (match) {
      const tz = resolveTimezoneForDate(match.ianaTz, dateStr, match.lonDeg, timeStr);
      return {
        theaterName: theater,
        cityLabel: city || match.city,
        latDeg: match.latDeg,
        lonDeg: match.lonDeg,
        ianaTz: match.ianaTz,
        tzOffsetStr: tz.tzOffsetStr,
        tzLabel: tz.tzLabel,
        dateStr,
        timeStr,
      };
    }
    return null;
  }
  const tz = resolveTimezoneForDate(ianaTz, dateStr, lon, timeStr);
  return {
    theaterName: theater,
    cityLabel: city || `${Math.abs(lat).toFixed(2)}\u00b0${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}\u00b0${lon >= 0 ? "E" : "W"}`,
    latDeg: lat,
    lonDeg: lon,
    ianaTz,
    tzOffsetStr: tz.tzOffsetStr,
    tzLabel: tz.tzLabel,
    dateStr,
    timeStr,
  };
}

/**
 * Mount the interactive Dune Showing Modal & Trigger Ribbon controller.
 */
export function createDuneShowingController({
  modalEl,
  closeBtn,
  theaterInput,
  theaterResultsEl,
  cityInput,
  cityResultsEl,
  dateInput,
  timeInput,
  quickTimesEl,
  previewBadgeEl,
  applyBtn,
  shareBtn,
  clearBtn,
  statusEl,
  getCurrentLocation = () => null,
  onApplyShowing = null,
  onClearShowing = null,
  onShareShowing = null,
}) {
  let activeShowing = null;
  let draftCity = null; // { label, latDeg, lonDeg, ianaTz }

  function ensureDraftCity() {
    if (draftCity) return draftCity;
    const cur = getCurrentLocation?.();
    if (cur && Number.isFinite(cur.latDeg) && Number.isFinite(cur.lonDeg)) {
      draftCity = {
        label: cur.label || cur.locationName || "Maui, Hawai\u02BBi",
        latDeg: cur.latDeg,
        lonDeg: cur.lonDeg,
        ianaTz: cur.ianaTz || null,
      };
      return draftCity;
    }
    draftCity = {
      label: "Kahului, Maui",
      latDeg: 20.8893,
      lonDeg: -156.4729,
      ianaTz: "Pacific/Honolulu",
    };
    return draftCity;
  }

  function updatePreview() {
    if (!previewBadgeEl) return;
    const theaterName = String(theaterInput?.value || "").trim() || "Your Theater";
    const c = ensureDraftCity();
    const dStr = dateInput?.value || "2026-12-18";
    const rawT = timeInput?.value || "19:00";
    const tStr = rawT.length === 5 ? `${rawT}:00` : rawT;
    const tz = resolveTimezoneForDate(c.ianaTz, dStr, c.lonDeg, tStr);
    const leftArc = formatDunePlateLeftTitle(theaterName, c.label);
    const when = formatDuneShowtimePill(dStr, tStr, tz.tzLabel);
    previewBadgeEl.innerHTML = `
      <div class="dune-preview-arc">${escapeHtml(leftArc)}</div>
      <div class="dune-preview-sub">${escapeHtml(theaterName)} &middot; ${escapeHtml(when)} &middot; ${escapeHtml(c.label)}</div>
    `;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderTheaterDropdown(query) {
    if (!theaterResultsEl) return;
    const hits = searchFeaturedTheaters(query);
    if (!hits.length) {
      theaterResultsEl.hidden = true;
      theaterResultsEl.textContent = "";
      return;
    }
    theaterResultsEl.innerHTML = hits
      .map(
        (t, idx) => `
      <button class="st-drop-item dune-theater-item" type="button" data-theater-idx="${idx}">
        <span class="st-drop-name">${escapeHtml(t.fullName)}</span>
        <span class="st-drop-meta">${escapeHtml(t.city)}</span>
      </button>`
      )
      .join("");
    theaterResultsEl.hidden = false;

    const btns = theaterResultsEl.querySelectorAll(".dune-theater-item");
    btns.forEach((btn, idx) => {
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const t = hits[idx];
        if (!t) return;
        if (theaterInput) theaterInput.value = t.name;
        draftCity = {
          label: t.city,
          latDeg: t.latDeg,
          lonDeg: t.lonDeg,
          ianaTz: t.ianaTz,
        };
        if (cityInput) cityInput.value = t.city;
        theaterResultsEl.hidden = true;
        updatePreview();
      });
    });
  }

  // Wire city picker (reuses existing offline commercial-safe worldwide city database!)
  const cityPicker = attachWorldLocationPicker({
    inputEl: cityInput,
    resultsEl: cityResultsEl,
    getDateStr: () => dateInput?.value || "2026-12-18",
    onSelect: (loc) => {
      draftCity = {
        label: loc.label,
        latDeg: loc.latDeg,
        lonDeg: loc.lonDeg,
        ianaTz: loc.ianaTz,
      };
      updatePreview();
    },
  });

  // Wire theater input autocomplete
  theaterInput?.addEventListener("focus", () => renderTheaterDropdown(theaterInput.value));
  theaterInput?.addEventListener("input", () => {
    renderTheaterDropdown(theaterInput.value);
    updatePreview();
  });
  theaterInput?.addEventListener("blur", () => {
    setTimeout(() => {
      if (theaterResultsEl) theaterResultsEl.hidden = true;
    }, 160);
  });

  // Mount branded vernier sliders + direct controls for Showing Date & Showtime (zero OS calendar popup!)
  attachCelestialDatePicker(dateInput, {
    minYear: 2024,
    maxYear: 2030,
    defaultDate: "2026-12-18",
    compact: true,
    ariaLabel: "Showing date sliders and direct selectors",
  });
  attachCelestialTimePicker(timeInput, {
    defaultTime: "19:00",
    compact: true,
    ariaLabel: "Showtime sliders and direct selectors",
  });

  dateInput?.addEventListener("change", () => {
    syncQuickTimeButtons();
    updatePreview();
  });
  timeInput?.addEventListener("change", () => {
    syncQuickTimeButtons();
    updatePreview();
  });

  // Render quick Dune release showtime buttons
  function syncQuickTimeButtons() {
    if (!quickTimesEl) return;
    const curD = dateInput?.value || "";
    const curT = String(timeInput?.value || "").slice(0, 5);
    for (const btn of quickTimesEl.querySelectorAll("[data-dune-slot]")) {
      const slot = DUNE_RELEASE_SHOWTIMES.find((s) => s.id === btn.dataset.duneSlot);
      const on = Boolean(slot && slot.dateStr === curD && slot.timeStr.slice(0, 5) === curT);
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
  }

  if (quickTimesEl) {
    quickTimesEl.innerHTML = DUNE_RELEASE_SHOWTIMES.map(
      (s) => `
      <button class="dune-slot-chip" type="button" data-dune-slot="${s.id}" aria-pressed="false">
        <span class="dune-slot-main">${escapeHtml(s.label)}</span>
        <span class="dune-slot-sub">${escapeHtml(s.sub)}</span>
      </button>`
    ).join("");
    quickTimesEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-dune-slot]");
      if (!btn) return;
      const slot = DUNE_RELEASE_SHOWTIMES.find((s) => s.id === btn.dataset.duneSlot);
      if (!slot) return;
      if (dateInput) dateInput.value = slot.dateStr;
      if (timeInput) timeInput.value = slot.timeStr.slice(0, 5);
      syncQuickTimeButtons();
      updatePreview();
    });
  }

  function buildShowingPayload() {
    const theaterName = String(theaterInput?.value || "").trim();
    const c = ensureDraftCity();
    const dStr = /^\d{4}-\d{2}-\d{2}$/.test(String(dateInput?.value || ""))
      ? dateInput.value
      : "2026-12-18";
    const rawT = String(timeInput?.value || "19:00").trim();
    const tStr = /^\d{1,2}:\d{2}(:\d{2})?$/.test(rawT)
      ? (rawT.length === 5 ? `${rawT}:00` : rawT)
      : "19:00:00";
    const tz = resolveTimezoneForDate(c.ianaTz, dStr, c.lonDeg, tStr);
    const finalTheater = theaterName || c.label;
    return {
      theaterName: finalTheater,
      cityLabel: c.label,
      latDeg: c.latDeg,
      lonDeg: c.lonDeg,
      ianaTz: c.ianaTz,
      tzOffsetStr: tz.tzOffsetStr,
      tzLabel: tz.tzLabel,
      dateStr: dStr,
      timeStr: tStr,
      plateLeftTitle: formatDunePlateLeftTitle(finalTheater, c.label),
      plateBadge: "DUNE SHOWING",
      locationLine: finalTheater.toUpperCase(),
      cityUpper: c.label.toUpperCase(),
    };
  }

  function open() {
    if (!modalEl) return;
    if (activeShowing) {
      if (theaterInput) theaterInput.value = activeShowing.theaterName;
      draftCity = {
        label: activeShowing.cityLabel,
        latDeg: activeShowing.latDeg,
        lonDeg: activeShowing.lonDeg,
        ianaTz: activeShowing.ianaTz,
      };
      if (cityInput) cityInput.value = activeShowing.cityLabel;
      if (dateInput) dateInput.value = activeShowing.dateStr;
      if (timeInput) timeInput.value = String(activeShowing.timeStr || "19:00").slice(0, 5);
    } else {
      const c = ensureDraftCity();
      if (cityInput && !cityInput.value) cityInput.value = c.label;
      if (dateInput && !dateInput.value) dateInput.value = "2026-12-18";
      if (timeInput && !timeInput.value) timeInput.value = "19:00";
    }
    if (clearBtn) clearBtn.hidden = !activeShowing;
    if (statusEl) statusEl.textContent = "";
    syncQuickTimeButtons();
    updatePreview();
    modalEl.hidden = false;
    setTimeout(() => theaterInput?.focus(), 40);
  }

  function close() {
    if (!modalEl) return;
    modalEl.hidden = true;
    cityPicker.close?.();
    if (theaterResultsEl) theaterResultsEl.hidden = true;
  }

  applyBtn?.addEventListener("click", () => {
    const payload = buildShowingPayload();
    activeShowing = payload;
    if (clearBtn) clearBtn.hidden = false;
    onApplyShowing?.(payload);
    close();
  });

  shareBtn?.addEventListener("click", async () => {
    const payload = buildShowingPayload();
    activeShowing = payload;
    onApplyShowing?.(payload);
    const msg = await onShareShowing?.(payload);
    if (statusEl) {
      statusEl.textContent = msg || "Showing link copied to clipboard!";
    }
  });

  clearBtn?.addEventListener("click", () => {
    activeShowing = null;
    if (clearBtn) clearBtn.hidden = true;
    onClearShowing?.();
    close();
  });

  closeBtn?.addEventListener("click", () => close());
  modalEl?.addEventListener("click", (e) => {
    if (e.target === modalEl) close();
  });

  function setShowing(showing) {
    if (!showing) {
      activeShowing = null;
      return;
    }
    const c = buildLocationProfile(
      {
        name: showing.cityLabel || "Custom Location",
        latDeg: showing.latDeg,
        lonDeg: showing.lonDeg,
        ianaTz: showing.ianaTz,
      },
      showing.dateStr
    );
    activeShowing = {
      ...showing,
      cityLabel: showing.cityLabel || c.label,
      tzOffsetStr: showing.tzOffsetStr || c.tzOffsetStr,
      tzLabel: showing.tzLabel || c.tzLabel,
      plateLeftTitle: formatDunePlateLeftTitle(showing.theaterName, showing.cityLabel),
      plateBadge: "DUNE SHOWING",
      locationLine: String(showing.theaterName || c.label).toUpperCase(),
      cityUpper: String(showing.cityLabel || c.label).toUpperCase(),
    };
  }

  return {
    open,
    close,
    isOpen: () => Boolean(modalEl && !modalEl.hidden),
    getShowing: () => activeShowing,
    setShowing,
  };
}
