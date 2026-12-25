import { mountCelestialArtStudio } from "/prints/art-generator-studio.js";
import { DEFAULT_PLATE_THEME, DEFAULT_SKY_VEIL } from "/prints/catalog-ssot.mjs";

function mountReliefCarousels() {
  for (const root of document.querySelectorAll("[data-relief-carousel]")) {
    const track = root.querySelector("[data-carousel-track]");
    const prevBtn = root.querySelector("[data-carousel-prev]");
    const nextBtn = root.querySelector("[data-carousel-next]");
    const counterEl = root.querySelector("[data-carousel-counter]");
    if (!track) continue;

    const items = Array.from(track.querySelectorAll(".pf-relief-item"));
    const updateStatus = () => {
      const cardW = items[0]?.getBoundingClientRect().width || 300;
      const gap = 22;
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(track.scrollLeft / Math.max(1, cardW + gap))));
      if (counterEl) {
        counterEl.textContent = `${idx + 1} / ${items.length}`;
      }
      if (prevBtn) prevBtn.disabled = track.scrollLeft <= 6;
      if (nextBtn) nextBtn.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 6;
    };

    const scrollByCard = (dir) => {
      const cardW = items[0]?.getBoundingClientRect().width || 320;
      track.scrollBy({ left: dir * (cardW + 22) * 1.5, behavior: "smooth" });
    };

    prevBtn?.addEventListener("click", () => scrollByCard(-1));
    nextBtn?.addEventListener("click", () => scrollByCard(1));
    track.addEventListener("scroll", updateStatus, { passive: true });
    window.addEventListener("resize", updateStatus, { passive: true });
    updateStatus();
  }
}

function boot() {
  for (const btn of document.querySelectorAll("[data-consent-open]")) {
    btn.addEventListener("click", () => {
      window.PathfindrConsent?.showPreferences?.({ mode: "settings" });
    });
  }

  // Dedicated v3 Zero-Scroll Celestial Storefront (`/prints/`, `/shop/`)
  if (document.body.classList.contains("pf-store-app")) {
    import("/prints/store-v3-controller.js?v=20261221s9")
      .then(({ mountStorefrontV3 }) => mountStorefrontV3())
      .catch((err) => {
        console.error("Celestial storefront v3 failed to initialize:", err);
        const statusEl = document.getElementById("pf-plate-status");
        if (statusEl) {
          statusEl.textContent = "Live sky preview requires WebGL. Open Pathfindr Astro Tool or email help@pathfindr.world.";
        }
      });
    return;
  }

  // Root `/` Homepage Lobby (preserved untouched)
  mountReliefCarousels();

  const canvasEl = document.getElementById("pf-live-sky-canvas");
  if (!canvasEl) return;

  const statusEl = document.getElementById("pf-plate-status");
  const nameInputEl = document.getElementById("pf-art-name");
  const dateInputEl = document.getElementById("pf-art-date");
  const timeInputEl = document.getElementById("pf-art-time");
  const timeWrapEl = document.getElementById("pf-art-time-wrap");
  const useExactTimeEl = document.getElementById("pf-art-exact-time");
  const locationInputEl = document.getElementById("pf-art-location");
  const locationResultsEl = document.getElementById("pf-art-location-results");
  const titleInputEl = document.getElementById("pf-art-title");
  const themeStripEls = Array.from(document.querySelectorAll("[data-art-theme-strip]"));
  const veilButtons = Array.from(document.querySelectorAll("[data-art-veil]"));
  const patternButtons = Array.from(document.querySelectorAll("[data-art-pattern]"));
  const quickPresetButtons = Array.from(document.querySelectorAll("[data-quick-moment]"));
  const focusPickButtons = Array.from(document.querySelectorAll("[data-focus-pick]"));
  const focusedChipsEl = document.getElementById("pf-focused-chips");
  const savedTriggerEl = document.getElementById("pf-saved-trigger");
  const navSavedTriggerEl = document.getElementById("pf-nav-saved-trigger");
  const savedCounterEl = document.getElementById("pf-saved-counter");
  const savedPanelEl = document.getElementById("pf-saved-skies-panel");

  mountCelestialArtStudio({
    canvasEl,
    statusEl,
    nameInputEl,
    dateInputEl,
    timeInputEl,
    timeWrapEl,
    useExactTimeEl,
    locationInputEl,
    locationResultsEl,
    titleInputEl,
    themeStripEls,
    veilButtons,
    patternButtons,
    quickPresetButtons,
    focusPickButtons,
    focusedChipsEl,
    savedTriggerEl,
    navSavedTriggerEl,
    savedCounterEl,
    savedPanelEl,
    initialPreset: DEFAULT_PLATE_THEME,
    initialVeil: DEFAULT_SKY_VEIL,
  }).catch((err) => {
    console.error("Celestial art studio failed to initialize:", err);
    if (statusEl) {
      statusEl.textContent = "Live sky preview requires WebGL. Open Pathfindr Astro Tool or email help@pathfindr.world.";
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
