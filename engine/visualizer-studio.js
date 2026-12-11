/* Visualizer Studio: City Playlist builder, multi-wave cascade, city-wide span, speed, 3D tilt, and auto-hide UI. */
(() => {
  'use strict';

  const STORAGE_KEY = 'pathfindr_viz_studio_v1';
  const DEFAULT_CONFIG = {
    span: 'citywide',      // 'citywide' | 'neighborhood'
    waves: 2,              // 1 | 2 | 3 simultaneous interleaved A* wavefronts
    speed: 1.0,            // 0.7 | 1.0 | 1.65
    tilt3d: true,          // gentle 3D building extrusion tilt
    autoHide: true,        // auto-fade HUD & dock after 2.5s idle in Visualizer
    showFacts: false,      // cleaner canvas by default in Visualizer
    routesPerCity: 5,      // 3 | 5 | 10 | 0 (0 = stay on current city)
    preset: 'global',      // 'global' | 'us' | 'featured' | 'playlist'
    playlist: [],          // [{ slug?, name, lat, lng, custom?, country? }]
  };

  const FEATURED_SLUGS = ['paris', 'miami', 'brooklyn', 'manhattan', 'queens', 'new-cairo-lotus'];

  let config = loadConfig();
  let playlistIndex = 0;
  let drawer = null;
  let idleTimer = null;
  let searchTimer = null;

  function loadConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        return {
          ...DEFAULT_CONFIG,
          ...saved,
          playlist: Array.isArray(saved.playlist) ? saved.playlist : [],
        };
      }
    } catch {}
    return { ...DEFAULT_CONFIG };
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {}
    syncEffects();
  }

  function syncEffects() {
    const g = window.GameState;
    if (g?.visualizerState) {
      g.visualizerState.maxPerCity = config.routesPerCity === 0 ? 999999 : config.routesPerCity;
    }
    if (g?.gameMode === 'visualizer') {
      document.body.classList.toggle('visualizer-hide-facts', !config.showFacts);
      if (g.map?.easeTo) {
        const targetPitch = config.tilt3d ? 36 : 0;
        if (Math.abs((g.map.getPitch?.() || 0) - targetPitch) > 4) {
          g.map.easeTo({ pitch: targetPitch, duration: 650 });
        }
      }
      if (config.span === 'citywide' && g.map?.getZoom?.() > 13.7) {
        window.frameVisualizerCityScale?.(true);
      }
      resetIdleTimer();
    } else {
      clearIdle();
      document.body.classList.remove('visualizer-hide-facts');
    }
  }

  function clearIdle() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    document.body.classList.remove('visualizer-ui-idle');
  }

  function resetIdleTimer() {
    document.body.classList.remove('visualizer-ui-idle');
    if (idleTimer) clearTimeout(idleTimer);
    const g = window.GameState;
    const drawerOpen = drawer && !drawer.hidden;
    const searchOpen = !document.getElementById('location-search-inline')?.classList.contains('hidden');
    if (
      !config.autoHide ||
      !g?.visualizerState?.active ||
      g.gameMode !== 'visualizer' ||
      drawerOpen ||
      searchOpen
    ) {
      return;
    }
    idleTimer = setTimeout(() => {
      if (window.GameState?.visualizerState?.active && (!drawer || drawer.hidden)) {
        document.body.classList.add('visualizer-ui-idle');
      }
    }, 2600);
  }

  function isOpen() {
    return Boolean(drawer && !drawer.hidden);
  }

  function open() {
    ensureDrawer();
    drawer.hidden = false;
    clearIdle();
    renderDrawer();
  }

  function close() {
    if (drawer) drawer.hidden = true;
    resetIdleTimer();
    window.PathfindrModeDock?.render();
  }

  function toggle() {
    if (isOpen()) close();
    else open();
  }

  async function nextCity() {
    const cat = window.PathfindrPreparedCatalog;
    if (config.preset === 'favorites') {
      const favs = window.PathfindrFavorites?.list?.() || [];
      if (favs.length > 0) {
        const item = favs[playlistIndex % favs.length];
        playlistIndex = (playlistIndex + 1) % favs.length;
        if (item.slug && cat) {
          try {
            return await cat.resolve({ preparedSlug: item.slug });
          } catch {}
        }
        if (item.custom && window.PathfindrPlaceAccess) {
          const pack = await window.PathfindrPlaceAccess.prepare(item);
          return pack.location;
        }
      }
    }
    if (config.preset === 'playlist' && config.playlist.length > 0) {
      const item = config.playlist[playlistIndex % config.playlist.length];
      playlistIndex = (playlistIndex + 1) % config.playlist.length;
      if (item.slug && cat) {
        try {
          return await cat.resolve({ preparedSlug: item.slug });
        } catch {}
      }
      if (item.custom && window.PathfindrPlaceAccess) {
        const pack = await window.PathfindrPlaceAccess.prepare(item);
        return pack.location;
      }
    }
    if (config.preset === 'featured' && cat) {
      const slug = FEATURED_SLUGS[playlistIndex % FEATURED_SLUGS.length];
      playlistIndex = (playlistIndex + 1) % FEATURED_SLUGS.length;
      try {
        return await cat.resolve({ preparedSlug: slug });
      } catch {}
    }
    if (config.preset === 'us' && cat) {
      const picked = cat.pick('us');
      if (picked) return await cat.resolve(picked);
    }
    return null; // fall back to default preloaded reserve city
  }

  function addToPlaylist(city) {
    const key = city.slug || `${Number(city.lat).toFixed(3)},${Number(city.lng).toFixed(3)}`;
    if (config.playlist.some((p) => (p.slug || `${Number(p.lat).toFixed(3)},${Number(p.lng).toFixed(3)}`) === key)) {
      window.showToast?.(`${city.name} is already in your playlist.`, 2000);
      return;
    }
    config.playlist.push({
      slug: city.preparedSlug || city.slug || null,
      name: city.name,
      country: city.country || '',
      lat: Number(city.lat),
      lng: Number(city.lng),
      custom: Boolean(city.custom && !city.preparedSlug && !city.slug),
    });
    config.preset = 'playlist';
    saveConfig();
    renderDrawer();
    window.showToast?.(`Added ${city.name} to Visualizer playlist`, 2200);
  }

  function movePlaylistItem(idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= config.playlist.length) return;
    const copy = [...config.playlist];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    config.playlist = copy;
    saveConfig();
    renderDrawer();
  }

  function removePlaylistItem(idx) {
    config.playlist.splice(idx, 1);
    if (!config.playlist.length && config.preset === 'playlist') {
      config.preset = 'global';
    }
    saveConfig();
    renderDrawer();
  }

  function ensureDrawer() {
    if (drawer) return;
    drawer = document.createElement('aside');
    drawer.id = 'viz-studio-drawer';
    drawer.setAttribute('aria-label', 'Visualizer Studio');
    drawer.hidden = true;
    document.body.append(drawer);
  }

  function makePillGroup(label, options, currentVal, onSelect) {
    const sec = document.createElement('div');
    sec.className = 'viz-studio-section';
    const lbl = document.createElement('span');
    lbl.className = 'viz-studio-label';
    lbl.textContent = label;
    const row = document.createElement('div');
    row.className = 'viz-studio-pills';
    for (const [val, text] of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'viz-studio-pill' + (currentVal === val ? ' active' : '');
      btn.textContent = text;
      btn.addEventListener('click', () => {
        onSelect(val);
        saveConfig();
        renderDrawer();
      });
      row.append(btn);
    }
    sec.append(lbl, row);
    return sec;
  }

  function renderDrawer() {
    ensureDrawer();
    drawer.replaceChildren();

    const head = document.createElement('div');
    head.className = 'viz-studio-head';
    const hWrap = document.createElement('div');
    const sub = document.createElement('span');
    sub.className = 'viz-studio-sub';
    sub.textContent = 'Visualizer Studio';
    const title = document.createElement('h3');
    title.className = 'viz-studio-title';
    title.textContent = 'Lightshow & City Playlist';
    hWrap.append(sub, title);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'viz-studio-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Close studio');
    closeBtn.addEventListener('click', close);
    head.append(hWrap, closeBtn);
    drawer.append(head);

    // 1. Route Span
    drawer.append(
      makePillGroup(
        'Route Span',
        [
          ['citywide', 'City-Wide'],
          ['neighborhood', 'Neighborhood'],
        ],
        config.span,
        (v) => {
          config.span = v;
        }
      )
    );

    // 2. Multi-Wave Simultaneous Searches
    drawer.append(
      makePillGroup(
        'Simultaneous Waves',
        [
          [1, '1× Classic'],
          [2, '2× Dual'],
          [3, '3× Swarm'],
        ],
        config.waves,
        (v) => {
          config.waves = v;
        }
      )
    );

    // 3. Speed & Camera
    drawer.append(
      makePillGroup(
        'Playback Speed',
        [
          [0.7, 'Chill'],
          [1.0, 'Normal'],
          [1.65, 'Hyper'],
        ],
        config.speed,
        (v) => {
          config.speed = v;
        }
      )
    );

    // 4. Display toggles
    const toggleSec = document.createElement('div');
    toggleSec.className = 'viz-studio-section';
    const toggleLbl = document.createElement('span');
    toggleLbl.className = 'viz-studio-label';
    toggleLbl.textContent = 'Atmosphere';
    const toggleRow = document.createElement('div');
    toggleRow.className = 'viz-studio-pills';
    const toggles = [
      ['3D Tilt', config.tilt3d, () => { config.tilt3d = !config.tilt3d; }],
      ['Auto-Hide UI', config.autoHide, () => { config.autoHide = !config.autoHide; }],
      ['City Facts', config.showFacts, () => { config.showFacts = !config.showFacts; }],
    ];
    for (const [text, active, fn] of toggles) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'viz-studio-pill' + (active ? ' active' : '');
      b.textContent = text;
      b.addEventListener('click', () => {
        fn();
        saveConfig();
        renderDrawer();
      });
      toggleRow.append(b);
    }
    toggleSec.append(toggleLbl, toggleRow);
    drawer.append(toggleSec);

    // 5. Live Skins
    if (window.PathfindrPalette?.choices?.length) {
      drawer.append(
        makePillGroup(
          'Skin / Palette',
          window.PathfindrPalette.choices.map((c) => [c.id, c.name]),
          window.PathfindrPalette.current,
          (id) => {
            window.PathfindrPalette.apply(id);
          }
        )
      );
    }

    const div = document.createElement('div');
    div.className = 'viz-studio-divider';
    drawer.append(div);

    // 6. Rotation Preset & Routes per city
    const favCount = window.PathfindrFavorites?.list?.().length || 0;
    drawer.append(
      makePillGroup(
        'City Rotation',
        [
          ['global', 'Global Tour'],
          ['featured', 'Featured 6'],
          ['us', 'US Grids'],
          ['favorites', `★ Favorites (${favCount})`],
          ['playlist', `My Playlist (${config.playlist.length})`],
        ],
        config.preset,
        (v) => {
          config.preset = v;
          playlistIndex = 0;
        }
      )
    );

    drawer.append(
      makePillGroup(
        'Routes Per City',
        [
          [3, '3'],
          [5, '5'],
          [10, '10'],
          [0, 'Stay Here'],
        ],
        config.routesPerCity,
        (v) => {
          config.routesPerCity = v;
        }
      )
    );

    // 7. Playlist Search & Add (Prepared + Anywhere on Earth!)
    const plSec = document.createElement('div');
    plSec.className = 'viz-studio-section';
    const plLbl = document.createElement('span');
    plLbl.className = 'viz-studio-label';
    plLbl.textContent = 'Build City Playlist (Prepared or Any City on Earth)';
    const searchRow = document.createElement('div');
    searchRow.className = 'viz-playlist-search-row';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'viz-playlist-input';
    input.placeholder = 'Add Paris, Tokyo, Kihei, Austin…';
    const addCurBtn = document.createElement('button');
    addCurBtn.type = 'button';
    addCurBtn.className = 'viz-studio-pill';
    addCurBtn.textContent = '+ Current';
    addCurBtn.addEventListener('click', () => {
      const c = window.GameState?.currentCity;
      if (c) addToPlaylist(c);
    });
    searchRow.append(input, addCurBtn);

    const searchResults = document.createElement('div');
    searchResults.className = 'viz-playlist-results';

    input.addEventListener('input', () => {
      if (searchTimer) clearTimeout(searchTimer);
      const q = input.value.trim();
      if (q.length < 2) {
        searchResults.replaceChildren();
        return;
      }
      searchTimer = setTimeout(async () => {
        searchResults.replaceChildren();
        const prepared = window.PathfindrPreparedCatalog?.search(q)?.slice(0, 5) || [];
        for (const city of prepared) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'viz-playlist-result-btn';
          btn.innerHTML = `<span>${city.name}</span><span style="opacity:.6;font-size:11px">Instant · + Add</span>`;
          btn.addEventListener('click', () => {
            addToPlaylist(city);
            input.value = '';
            searchResults.replaceChildren();
          });
          searchResults.append(btn);
        }
        // Always offer Live OpenStreetMap geocoding for ANY place on Earth
        const osmBtn = document.createElement('button');
        osmBtn.type = 'button';
        osmBtn.className = 'viz-playlist-result-btn';
        osmBtn.innerHTML = `<span>Search "${q}" on OpenStreetMap</span><span style="color:var(--ui-accent,#7ce8ff);font-size:11px">Anywhere ↗</span>`;
        osmBtn.addEventListener('click', async () => {
          osmBtn.textContent = 'Searching Earth…';
          const places = (await window.PathfindrPlaceAccess?.customSearch?.(q)) || [];
          searchResults.replaceChildren();
          for (const place of places.slice(0, 5)) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'viz-playlist-result-btn';
            b.innerHTML = `<span>${place.name}</span><span style="opacity:.6;font-size:11px">+ Add</span>`;
            b.addEventListener('click', () => {
              addToPlaylist(place);
              input.value = '';
              searchResults.replaceChildren();
            });
            searchResults.append(b);
          }
        });
        searchResults.append(osmBtn);
      }, 220);
    });

    const queue = document.createElement('div');
    queue.className = 'viz-playlist-queue';
    if (!config.playlist.length) {
      const empty = document.createElement('div');
      empty.className = 'viz-playlist-empty';
      empty.textContent = 'No cities queued yet. Add any prepared or custom city above.';
      queue.append(empty);
    } else {
      const curName = window.GameState?.currentCity?.name;
      config.playlist.forEach((item, idx) => {
        const row = document.createElement('div');
        row.className = 'viz-playlist-item' + (item.name === curName ? ' current' : '');
        const name = document.createElement('span');
        name.className = 'viz-playlist-item-name';
        name.textContent = `${idx + 1}. ${item.name}`;
        name.title = 'Jump to this city now';
        name.addEventListener('click', async () => {
          playlistIndex = (idx + 1) % config.playlist.length;
          close();
          await window.navigateToCity?.(item.slug ? { ...item, preparedSlug: item.slug } : item);
        });
        const btns = document.createElement('div');
        btns.className = 'viz-playlist-item-btns';
        const up = document.createElement('button');
        up.type = 'button';
        up.className = 'viz-mini-btn';
        up.textContent = '↑';
        up.addEventListener('click', () => movePlaylistItem(idx, -1));
        const dn = document.createElement('button');
        dn.type = 'button';
        dn.className = 'viz-mini-btn';
        dn.textContent = '↓';
        dn.addEventListener('click', () => movePlaylistItem(idx, 1));
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'viz-mini-btn';
        rm.textContent = '×';
        rm.addEventListener('click', () => removePlaylistItem(idx));
        btns.append(up, dn, rm);
        row.append(name, btns);
        queue.append(row);
      });
    }

    plSec.append(plLbl, searchRow, searchResults, queue);
    drawer.append(plSec);
  }

  function initIdleListeners() {
    const wake = () => {
      if (window.GameState?.visualizerState?.active) resetIdleTimer();
    };
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
    window.addEventListener('pathfindr:palettechange', () => {
      if (isOpen()) renderDrawer();
    });
    window.addEventListener('pathfindr:favoriteschange', () => {
      if (isOpen()) renderDrawer();
    });
  }

  window.PathfindrVisualizerStudio = {
    getConfig: () => ({ ...config }),
    open,
    close,
    toggle,
    isOpen,
    nextCity,
    addToPlaylist,
    syncEffects,
    resetIdleTimer,
    clearIdle,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initIdleListeners, { once: true });
  } else {
    initIdleListeners();
  }
})();
