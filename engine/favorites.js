/* Shared Favorites store for Explorer, Visualizer playlists, and Destination Globe (supports prepared + custom Overpass places). */
(() => {
  'use strict';

  const STORAGE_KEY = 'pathfindr_favorites_v1';

  function keyFor(city) {
    if (!city) return '';
    if (city.preparedSlug || city.slug) return 'slug:' + String(city.preparedSlug || city.slug).toLowerCase();
    const lat = Number(city.lat);
    const lng = Number(city.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return `geo:${lat.toFixed(3)},${lng.toFixed(3)}`;
    }
    return 'name:' + String(city.name || '').trim().toLowerCase();
  }

  function normalize(city) {
    if (!city) return null;
    const slug = city.preparedSlug || city.slug || null;
    const lat = Number(city.lat);
    const lng = Number(city.lng);
    if (!slug && (!Number.isFinite(lat) || !Number.isFinite(lng))) return null;
    return {
      key: keyFor(city),
      slug,
      name: String(city.name || 'Saved Place').trim(),
      country: city.country ? String(city.country) : '',
      lat: Number.isFinite(lat) ? lat : 0,
      lng: Number.isFinite(lng) ? lng : 0,
      custom: Boolean(!slug),
      savedAt: Date.now(),
    };
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((item) => item && item.key && item.name) : [];
    } catch {
      return [];
    }
  }

  let items = load();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
    window.dispatchEvent(new CustomEvent('pathfindr:favoriteschange', { detail: { items: list() } }));
  }

  function list() {
    return items.map((x) => ({ ...x }));
  }

  function has(city) {
    const k = keyFor(city);
    return Boolean(k && items.some((x) => x.key === k));
  }

  function toggle(city) {
    const entry = normalize(city);
    if (!entry) return false;
    const idx = items.findIndex((x) => x.key === entry.key);
    if (idx !== -1) {
      const removed = items.splice(idx, 1)[0];
      save();
      window.showToast?.(`Removed ${removed.name} from Favorites`, 2000);
      return false;
    }
    items.unshift(entry);
    if (items.length > 60) items.length = 60;
    save();
    window.showToast?.(`★ Saved ${entry.name} to Favorites`, 2200);
    return true;
  }

  function remove(key) {
    const idx = items.findIndex((x) => x.key === key);
    if (idx === -1) return false;
    items.splice(idx, 1);
    save();
    return true;
  }

  async function jumpTo(item) {
    if (!item) return;
    if (item.slug && window.PathfindrPreparedCatalog) {
      const mode = window.GameState?.gameMode;
      const inActiveSession =
        window.GameState?.visualizerState?.active ||
        (mode === 'explorer' && window.GameController?.phase !== window.GamePhase?.MENU);
      if (inActiveSession && typeof window.navigateToCity === 'function') {
        await window.navigateToCity({ ...item, preparedSlug: item.slug });
      } else {
        await window.PathfindrPreparedCatalog.select(item.slug);
      }
      return;
    }
    document.getElementById('location-selector')?.classList.add('hidden');
    await window.navigateToCity?.({
      id: item.key,
      name: item.name,
      country: item.country || '',
      lat: Number(item.lat),
      lng: Number(item.lng),
      custom: true,
    });
  }

  window.PathfindrFavorites = {
    list,
    has,
    toggle,
    remove,
    jumpTo,
    keyFor,
  };
})();
