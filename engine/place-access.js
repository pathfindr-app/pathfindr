/* Prepared maps first; Explorer & Visualizer Pro unlock live OpenStreetMap Overpass anywhere on Earth,
   with non-blocking background loading so players can jump into a nearby preloaded city while waiting. */
(() => {
  'use strict';
  let dialog = null;
  let banner = null;
  let request = 0;
  let activeBgJob = null;

  function shortName(name) {
    return String(name || 'Custom place').split(',').slice(0, 2).join(',').trim();
  }

  async function token() {
    const { data } = await PathfindrAuth.client.auth.getSession();
    return data.session?.access_token;
  }

  async function call(body, signal) {
    const jwt = await token();
    if (!jwt) throw Object.assign(Error('Sign in to load live maps anywhere on Earth.'), { status: 401 });
    const r = await fetch('/api/places', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt },
      body: JSON.stringify(body),
      signal,
    });
    const d = await r.json();
    if (!r.ok) throw Object.assign(Error(d.error || 'Live map unavailable'), { status: r.status, busy: d.busy });
    return d;
  }

  function nearest(city) {
    return (window.PathfindrPreparedCatalog?.entries || [])
      .map((e) => ({
        e,
        d: Math.hypot((e.location.lng - city.lng) * Math.cos((city.lat * Math.PI) / 180), e.location.lat - city.lat),
      }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map((x) => x.e);
  }

  function ensureBanner() {
    if (banner) return banner;
    banner = document.createElement('div');
    banner.id = 'pf-bg-loader';
    banner.className = 'pf-bg-loader';
    banner.hidden = true;
    document.body.append(banner);
    return banner;
  }

  function hideBanner() {
    if (banner) {
      banner.hidden = true;
      banner.replaceChildren();
    }
  }

  function renderBgBanner(job) {
    const el = ensureBanner();
    if (!job || job.dismissed) {
      hideBanner();
      return;
    }
    el.hidden = false;
    el.replaceChildren();
    el.classList.toggle('ready', job.status === 'ready');
    el.classList.toggle('error', job.status === 'error');

    const dot = document.createElement('span');
    dot.className = 'pf-bg-dot';
    const text = document.createElement('span');
    text.className = 'pf-bg-text';
    const label = shortName(job.city.name);

    if (job.status === 'loading') {
      text.textContent = `Loading ${label} in background…`;
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'pf-bg-dismiss';
      cancelBtn.textContent = '×';
      cancelBtn.setAttribute('aria-label', 'Cancel background load');
      cancelBtn.onclick = () => {
        job.dismissed = true;
        job.controller?.abort();
        if (activeBgJob === job) activeBgJob = null;
        hideBanner();
      };
      el.append(dot, text, cancelBtn);
    } else if (job.status === 'ready') {
      text.textContent = `${label} is ready!`;
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'pf-bg-action';
      goBtn.textContent = 'Jump in →';
      goBtn.onclick = async () => {
        job.dismissed = true;
        if (activeBgJob === job) activeBgJob = null;
        hideBanner();
        if (job.pack?.location) {
          await window.navigateToCity?.(job.pack.location);
        }
      };
      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'pf-bg-dismiss';
      dismissBtn.textContent = '×';
      dismissBtn.setAttribute('aria-label', 'Dismiss notification');
      dismissBtn.onclick = () => {
        job.dismissed = true;
        if (activeBgJob === job) activeBgJob = null;
        hideBanner();
      };
      el.append(dot, text, goBtn, dismissBtn);
    } else if (job.status === 'error') {
      text.textContent = `${label}: ${job.errorMessage || 'Overpass busy'}`;
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'pf-bg-action';
      retryBtn.textContent = 'Retry';
      retryBtn.onclick = () => {
        job.dismissed = true;
        if (activeBgJob === job) activeBgJob = null;
        hideBanner();
        void window.navigateToCity?.(job.city);
      };
      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'pf-bg-dismiss';
      dismissBtn.textContent = '×';
      dismissBtn.onclick = () => {
        job.dismissed = true;
        if (activeBgJob === job) activeBgJob = null;
        hideBanner();
      };
      el.append(dot, text, retryBtn, dismissBtn);
    }
  }

  function close() {
    request++;
    dialog?.close();
  }

  function buildPackFromRaw(city, raw) {
    const nodes = new Map();
    const ways = raw.elements.filter((e) => e.type === 'way' && e.tags?.highway && e.nodes?.length === e.geometry?.length);
    for (const w of ways) {
      w.geometry.forEach((n, i) => nodes.set(w.nodes[i], { type: 'node', id: w.nodes[i], lat: n.lat, lon: n.lon }));
    }
    if (nodes.size < 80) throw Error('Not enough connected roads were returned for this location.');
    const key = 'custom:' + Date.now() + ':' + (city.id || `${city.lat.toFixed(3)},${city.lng.toFixed(3)}`);
    const roads = { elements: [...nodes.values(), ...ways] };
    const pack = {
      location: { ...city, packId: key, custom: true },
      roads,
      buildings: PathfindrCity.convert(raw),
      world: PathfindrWorldData.convert(raw),
      labels: PathfindrPlaceData.labels(raw),
      facts: [],
      custom: true,
    };
    window.PathfindrCityPacks[key] = pack;
    return pack;
  }

  function panel(title, message, city, { job = null, isLoading = false } = {}) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'route-share-dialog place-access-dialog';
      dialog.addEventListener('cancel', () => {
        request++;
      });
      document.body.append(dialog);
    }
    dialog.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = message;
    dialog.append(h, p);

    const nearby = city ? nearest(city) : [];
    for (const e of nearby) {
      const b = document.createElement('button');
      b.textContent = isLoading ? `Play ${e.name} while it loads →` : `Play ${e.name}`;
      b.onclick = async () => {
        if (job && isLoading) {
          job.detachToBackground();
        } else {
          close();
        }
        await window.navigateToCity?.({ ...e.location, name: e.name, preparedSlug: e.slug, packId: e.placeId + '@' + e.version });
      };
      dialog.append(b);
    }

    const backBtn = document.createElement('button');
    if (isLoading && job && window.GameState?.currentCity) {
      backBtn.textContent = 'Keep playing current map (load in background)';
      backBtn.onclick = () => job.detachToBackground();
    } else {
      backBtn.textContent = isLoading ? 'Cancel' : 'Back to current map';
      backBtn.onclick = () => {
        if (job) {
          job.dismissed = true;
          job.controller?.abort();
          if (activeBgJob === job) activeBgJob = null;
          hideBanner();
        }
        close();
      };
    }
    dialog.append(backBtn);
    if (!dialog.open) dialog.showModal();
    return p;
  }

  async function search(q, signal) {
    const ready = PathfindrPreparedCatalog.search(q);
    let catalogMatches = [];
    try {
      const r = await fetch('/api/places?q=' + encodeURIComponent(q), { signal });
      if (r.ok) catalogMatches = (await r.json()).places || [];
    } catch (e) {
      if (e.name === 'AbortError') throw e;
    }
    const seen = new Set(ready.map((c) => c.name.toLowerCase()));
    const combined = [...ready];
    for (const place of catalogMatches) {
      const key = String(place.name || '').toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(place);
      }
    }
    return combined;
  }

  async function customSearch(q, { silent = false, onError = null } = {}) {
    if (!PathfindrConfig.isAdFree()) {
      if (!silent) showPremiumRequired('Custom locations');
      return [];
    }
    const id = ++request;
    const p = silent ? null : panel('Find any place on Earth', 'Searching OpenStreetMap…');
    try {
      const d = await call({ action: 'geocode', query: q }, AbortSignal.timeout(12000));
      if (id !== request) return [];
      if (!silent) dialog?.close();
      return d.places || [];
    } catch (e) {
      if (id === request) {
        if (!silent && p) p.textContent = e.message;
        if (typeof onError === 'function') onError(e);
      }
      return [];
    }
  }

  async function prepare(city) {
    // If this custom pack was ALREADY loaded in the background, return it immediately!
    if (city?.packId && window.PathfindrCityPacks?.[city.packId]) {
      return window.PathfindrCityPacks[city.packId];
    }
    if (!PathfindrConfig.isAdFree()) {
      showPremiumRequired('Custom locations');
      throw Error('Pro required');
    }

    // Cancel any previous background job
    if (activeBgJob) {
      activeBgJob.dismissed = true;
      activeBgJob.controller?.abort();
      activeBgJob = null;
      hideBanner();
    }

    const id = ++request;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 44000);
    let foregroundReject = null;

    const job = {
      city,
      controller,
      status: 'loading',
      backgrounded: false,
      dismissed: false,
      pack: null,
      errorMessage: null,
      detachToBackground() {
        if (this.backgrounded) return;
        this.backgrounded = true;
        dialog?.close();
        renderBgBanner(this);
        if (foregroundReject) {
          const rej = foregroundReject;
          foregroundReject = null;
          rej(Object.assign(Error('Backgrounded'), { backgrounded: true }));
        }
      },
    };
    activeBgJob = job;

    const label = shortName(city.name);
    panel(
      `Building live map: ${label}`,
      `First-time custom places download live OpenStreetMap streets (usually 5–15 seconds, then cached for instant loads). Play a nearby preloaded city while ${label} loads — we’ll notify you the second it’s ready!`,
      city,
      { job, isLoading: true }
    );

    const fetchPromise = (async () => {
      try {
        const { raw } = await call({ action: 'map', lat: city.lat, lng: city.lng }, controller.signal);
        clearTimeout(timeoutId);
        const pack = buildPackFromRaw(city, raw);
        job.pack = pack;
        job.status = 'ready';
        if (job.backgrounded && !job.dismissed) {
          renderBgBanner(job);
          if (window.SoundEngine?.initialized) window.SoundEngine.hover?.();
          window.showToast?.(`${label} is ready! Click "Jump in" at the top right.`, 4500);
        } else if (!job.dismissed && id === request) {
          dialog?.close();
          if (activeBgJob === job) activeBgJob = null;
          hideBanner();
        }
        return pack;
      } catch (e) {
        clearTimeout(timeoutId);
        if (job.dismissed) throw e;
        job.status = 'error';
        job.errorMessage = e.name === 'AbortError'
          ? 'OpenStreetMap took too long to respond.'
          : e.message;
        if (job.backgrounded) {
          renderBgBanner(job);
        } else if (id === request) {
          panel(e.busy ? 'OpenStreetMap servers are busy' : 'Live map unavailable', job.errorMessage, city);
        }
        throw e;
      }
    })();

    return new Promise((resolve, reject) => {
      foregroundReject = reject;
      fetchPromise.then(
        (pack) => {
          if (!job.backgrounded) {
            foregroundReject = null;
            resolve(pack);
          }
        },
        (err) => {
          if (!job.backgrounded) {
            foregroundReject = null;
            reject(err);
          }
        }
      );
    });
  }

  async function loadAtMapCenter() {
    const map = window.GameState?.map;
    if (!map) return;
    const center = map.getCenter();
    const label = `${center.lat.toFixed(3)}°, ${center.lng.toFixed(3)}°`;
    await window.navigateToCity?.({
      id: `coords:${center.lat.toFixed(3)}:${center.lng.toFixed(3)}`,
      name: `Custom Area (${label})`,
      lat: center.lat,
      lng: center.lng,
      custom: true,
    });
  }

  window.PathfindrPlaceAccess = { search, customSearch, prepare, loadAtMapCenter, nearest, close };
})();
