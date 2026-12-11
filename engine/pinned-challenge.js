/* Direct single-round pinned city challenges (/game?c=<slug>) + cliffhanger clip mode. */
(() => {
  'use strict';

  let catalog = null;
  let activeChallenge = null;
  let challengeStartedAt = 0;
  let bannerEl = null;
  let cardEl = null;

  const params = new URLSearchParams(location.search);
  const requestedSlug = (params.get('c') || '').trim().toLowerCase();
  const clipMode = (params.get('clip') || '').trim().toLowerCase();
  const isCliffhangerClip = Boolean(requestedSlug && (clipMode === 'cliffhanger' || clipMode === 'v2'));
  const isV2SteppedClip = Boolean(requestedSlug && clipMode === 'v2');

  if (requestedSlug) {
    document.documentElement.dataset.pinnedChallenge = requestedSlug;
    if (isCliffhangerClip) {
      document.documentElement.dataset.clipCapture = 'cliffhanger';
    }
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function nearestConnectedNode(lat, lng) {
    const g = window.GameState;
    const comp = g?.debug?.largestComponentNodes;
    const ids = comp && comp.size ? comp : g?.nodes?.keys();
    if (!ids) return null;
    let bestId = null;
    let bestD = Infinity;
    for (const id of ids) {
      const n = g.nodes.get(id);
      if (!n) continue;
      const d = haversineKm(lat, lng, n.lat, n.lng);
      if (d < bestD) {
        bestD = d;
        bestId = id;
      }
    }
    return bestId;
  }

  async function loadCatalog() {
    if (catalog) return catalog;
    const res = await fetch('/data/challenges.json?v=20261201', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`challenges.json HTTP ${res.status}`);
    const data = await res.json();
    catalog = Array.isArray(data.challenges) ? data.challenges : [];
    return catalog;
  }

  function ensureUI() {
    if (!bannerEl) {
      bannerEl = document.createElement('div');
      bannerEl.id = 'pinned-challenge-banner';
      bannerEl.hidden = true;
      document.body.append(bannerEl);
    }
    if (!cardEl) {
      cardEl = document.createElement('section');
      cardEl.id = 'pinned-challenge-card';
      cardEl.setAttribute('aria-label', 'Challenge result');
      cardEl.hidden = true;
      document.body.append(cardEl);
    }
  }

  function renderBanner(challenge) {
    ensureUI();
    if (!challenge) {
      bannerEl.hidden = true;
      return;
    }
    bannerEl.replaceChildren();
    const tag = document.createElement('span');
    tag.className = 'pinned-banner-tag';
    tag.textContent = challenge.cityName;
    const route = document.createElement('span');
    route.className = 'pinned-banner-route';
    route.textContent = challenge.routeLabel;
    bannerEl.append(tag, route);
    bannerEl.hidden = false;
  }

  function buildMeterBar(efficiency) {
    const filled =
      efficiency >= 99.5
        ? 10
        : Math.max(0, Math.min(9, Math.floor(efficiency / 10)));
    return '🟩'.repeat(filled) + '⬜'.repeat(10 - filled);
  }

  function buildVerdict(efficiency, diffMeters) {
    if (diffMeters <= 5 || efficiency >= 99.8) return 'Exact shortest street route — you matched A*.';
    if (efficiency >= 96) return `Barely off optimal (+${diffMeters} m). Local-level shortcut.`;
    if (efficiency >= 90) return `Sharp route — within +${diffMeters} m of A*.`;
    if (efficiency >= 80) return `Solid instincts, with a few extra blocks (+${diffMeters} m).`;
    return `Scenic detour (+${diffMeters >= 1000 ? (diffMeters / 1000).toFixed(2) + ' km' : diffMeters + ' m'}). Worth a rematch.`;
  }

  function buildShareText(challenge, stats) {
    const diffMeters = Math.max(0, Math.round((stats.userDistance - stats.optimalDistance) * 1000));
    const deltaStr =
      diffMeters <= 5
        ? 'exact match'
        : diffMeters >= 1000
        ? `+${(diffMeters / 1000).toFixed(2)} km`
        : `+${diffMeters} m`;
    const effStr = stats.efficiency.toFixed(1);
    const bar = buildMeterBar(stats.efficiency);
    return [
      `Pathfindr · ${challenge.cityName} (${challenge.routeLabel})`,
      `${effStr}% optimal · ${stats.userDistance.toFixed(2)} km vs ${stats.optimalDistance.toFixed(2)} km (${deltaStr})`,
      bar,
      `https://www.pathfindr.world/game?c=${challenge.slug}`,
    ].join('\n');
  }

  function hideCard() {
    if (cardEl) cardEl.hidden = true;
  }

  function clear() {
    activeChallenge = null;
    if (bannerEl) bannerEl.hidden = true;
    hideCard();
  }

  function handleResult(stats) {
    if (!activeChallenge || isCliffhangerClip) return false;
    ensureUI();
    const challenge = activeChallenge;
    const diffMeters = Math.max(0, Math.round((stats.userDistance - stats.optimalDistance) * 1000));
    const deltaDisplay =
      diffMeters <= 5
        ? 'Exact'
        : diffMeters >= 1000
        ? `+${(diffMeters / 1000).toFixed(2)} km`
        : `+${diffMeters} m`;
    const shareText = buildShareText(challenge, stats);

    cardEl.replaceChildren();

    const head = document.createElement('div');
    head.className = 'pinned-card-head';
    const titleWrap = document.createElement('div');
    const kicker = document.createElement('span');
    kicker.className = 'pinned-card-kicker';
    kicker.textContent = `${challenge.cityName} · ${challenge.area}`;
    const title = document.createElement('h2');
    title.className = 'pinned-card-title';
    title.textContent = challenge.routeLabel;
    titleWrap.append(kicker, title);

    const eff = document.createElement('div');
    eff.className = 'pinned-card-eff';
    eff.textContent = `${stats.efficiency.toFixed(1)}%`;
    head.append(titleWrap, eff);

    const verdict = document.createElement('p');
    verdict.className = 'pinned-card-verdict';
    verdict.textContent = buildVerdict(stats.efficiency, diffMeters);

    const statGrid = document.createElement('div');
    statGrid.className = 'pinned-card-stats';
    const statItems = [
      ['Your route', `${stats.userDistance.toFixed(2)} km`],
      ['A* shortest', `${stats.optimalDistance.toFixed(2)} km`],
      ['Gap', deltaDisplay],
    ];
    for (const [label, val] of statItems) {
      const cell = document.createElement('div');
      cell.className = 'pinned-card-stat';
      const s = document.createElement('span');
      s.textContent = label;
      const b = document.createElement('strong');
      b.textContent = val;
      cell.append(s, b);
      statGrid.append(cell);
    }

    const shareBox = document.createElement('pre');
    shareBox.className = 'pinned-card-sharebox';
    shareBox.textContent = shareText;

    const actions = document.createElement('div');
    actions.className = 'pinned-card-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'pinned-card-btn primary';
    copyBtn.textContent = 'Copy for comments';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(shareText);
        copyBtn.textContent = 'Copied!';
        window.showToast?.('Score copied — paste it in the comments!', 2400);
        setTimeout(() => { copyBtn.textContent = 'Copy for comments'; }, 1800);
      } catch {
        window.showToast?.('Select the text box above to copy.', 2400);
      }
    });

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'pinned-card-btn';
    retryBtn.textContent = 'Try again';
    retryBtn.addEventListener('click', () => {
      hideCard();
      void startBySlug(challenge.slug);
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'pinned-card-btn';
    nextBtn.textContent = 'Next city';
    nextBtn.addEventListener('click', async () => {
      hideCard();
      const list = await loadCatalog();
      const idx = list.findIndex((c) => c.slug === challenge.slug);
      const next = list[(idx + 1) % list.length];
      if (next) {
        history.replaceState(null, '', `/game?c=${encodeURIComponent(next.slug)}`);
        void startBySlug(next.slug);
      }
    });

    actions.append(copyBtn, retryBtn, nextBtn);

    const isPro = (typeof PathfindrConfig !== 'undefined' && !!PathfindrConfig.isAdFree?.()) || !!window.PathfindrConfig?.isAdFree?.();
    const proBtn = document.createElement('button');
    proBtn.type = 'button';
    proBtn.className = 'pinned-card-pro';
    proBtn.textContent = isPro
      ? 'Drop pins in your own neighborhood · Open Explorer Sandbox →'
      : 'Want to drop pins in your own neighborhood? Unlock Pro · Anywhere on Earth · $2 →';
    proBtn.addEventListener('click', () => {
      if (isPro && typeof window.startExplorerMode === 'function') {
        hideCard();
        window.startExplorerMode();
      } else if (typeof window.showPremiumRequired === 'function') {
        window.showPremiumRequired('Explorer');
      } else {
        location.href = '/game';
      }
    });

    const suggestBtn = document.createElement('button');
    suggestBtn.type = 'button';
    suggestBtn.className = 'pinned-card-pro';
    suggestBtn.style.marginTop = '6px';
    suggestBtn.textContent = 'Know a tricky shortcut in your city? Suggest a route or city →';
    suggestBtn.addEventListener('click', () => {
      window.PathfindrSuggestions?.open?.({ tab: 'submit', category: 'route', city: challenge.cityName || '' });
    });

    const printsBtn = document.createElement('button');
    printsBtn.type = 'button';
    printsBtn.className = 'pinned-card-pro';
    printsBtn.style.marginTop = '4px';
    printsBtn.textContent = 'Frame a map of your favorite place · Pathfindr Prints →';
    printsBtn.addEventListener('click', () => {
      try { window.va?.('event', { name: 'game_to_prints_click', data: { source: 'pinned_challenge', slug: challenge.slug } }); } catch {}
      window.open('/prints/', '_blank', 'noopener');
    });

    const rankSlot = document.createElement('div');
    rankSlot.className = 'pinned-card-rank-slot';
    const elapsedMs = challengeStartedAt ? Math.max(1000, Date.now() - challengeStartedAt) : 0;

    cardEl.append(head, verdict, statGrid, rankSlot, shareBox, actions, proBtn, suggestBtn, printsBtn);
    cardEl.hidden = false;
    try {
      if (typeof window.va === 'function') {
        window.va('event', {
          name: 'challenge_completed',
          data: { slug: challenge.slug, pct: Number(pct.toFixed(1)), extraM: diffM },
        });
      }
    } catch {}

    if (window.PathfindrLeaderboard) {
      const routePayload = Array.isArray(stats.userPathNodes) ? stats.userPathNodes : window.GameState?.userPathNodes || [];
      Promise.resolve(
        window.PathfindrLeaderboard.submitChallenge?.({
          slug: challenge.slug,
          route: routePayload,
          elapsedMs,
        })
      ).finally(() => {
        window.PathfindrLeaderboard.renderInlineRank?.(rankSlot, {
          slug: challenge.slug,
          efficiency: stats.efficiency,
          userDistance: stats.userDistance,
          optimalDistance: stats.optimalDistance,
          elapsedMs,
        });
      });
    }

    requestAnimationFrame(() => {
      window.centerOnRoute?.();
    });
    return true;
  }

  async function waitForEngineReady(timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (
        window.GameState?.map &&
        window.PathfindrPreparedCatalog &&
        typeof window.loadRoadNetwork === 'function' &&
        typeof window.runAStar === 'function'
      ) {
        return true;
      }
      await new Promise((r) => setTimeout(r, 80));
    }
    return false;
  }

  async function startBySlug(slug) {
    const list = await loadCatalog();
    const challenge = list.find((c) => c.slug === slug);
    if (!challenge) {
      window.showToast?.(`Challenge "${slug}" not found.`, 3500);
      return false;
    }

    const ready = await waitForEngineReady();
    if (!ready) return false;

    activeChallenge = challenge;
    hideCard();
    try {
      if (typeof window.va === 'function') {
        window.va('event', { name: 'challenge_loaded', data: { slug: challenge.slug } });
      }
    } catch {}

    if (isCliffhangerClip) {
      document.body.classList.add('clip-capture-mode');
      if (challenge.palette && !params.get('palette')) {
        window.PathfindrPalette?.apply?.(challenge.palette);
      }
    }

    // Hide lobby/overlays cleanly for zero-friction launch
    document.getElementById('splash-screen')?.classList.add('hidden');
    window.hideModeSelector?.();
    window.hideInstructions?.();
    window.hideResults?.();
    window.hideGameOver?.();
    window.disableContinuousPlay?.();
    window.cancelEndpointPrecompute?.();
    window.PathfindrRanked?.clear?.();
    window.PathfindrSharedGame?.clear?.();

    const cityEntry = await window.PathfindrPreparedCatalog.resolve({ preparedSlug: challenge.cityId });
    if (!cityEntry) throw new Error(`Prepared city not found: ${challenge.cityId}`);

    const g = window.GameState;
    window.GameController.enterPhase(window.GamePhase.LOADING);
    window.clearVisualization?.();
    window.clearUserPath?.();
    window.RoundHistory?.clear?.();

    g.gameMode = 'competitive';
    g.currentRound = 1;
    g.totalScore = 0;
    g.roundScores = [];
    g.currentCity = { ...cityEntry };
    g.locationMode = 'pinned';

    g.map.setMaxBounds(null);
    g.map.jumpTo({
      center: [
        (challenge.start[1] + challenge.end[1]) / 2,
        (challenge.start[0] + challenge.end[0]) / 2,
      ],
      zoom: 14.4,
      pitch: 0,
      bearing: 0,
    });

    await window.loadRoadNetwork(g.currentCity);
    window.hideInstructions?.();
    document.getElementById('instructions-overlay')?.classList.add('hidden');
    window.hideLoading?.();
    document.getElementById('loading-overlay')?.classList.add('hidden');
    document.getElementById('location-selector')?.classList.add('hidden');

    const startNode = nearestConnectedNode(challenge.start[0], challenge.start[1]);
    const endNode = nearestConnectedNode(challenge.end[0], challenge.end[1]);
    if (!startNode || !endNode || startNode === endNode) {
      throw new Error(`Could not resolve connected endpoints for ${challenge.slug}`);
    }

    g.startNode = startNode;
    g.endNode = endNode;
    window.setDifficulty?.(challenge.difficulty || 'medium');
    window.placeMarkers?.();
    window.setHUDMode?.('competitive');

    const locEl = document.getElementById('current-location');
    if (locEl) locEl.textContent = `${challenge.cityName} · ${challenge.area}`;
    window.updateRoundDisplay?.();
    window.updateScoreDisplay?.();

    renderBanner(challenge);
    window.GameController.startLoop();
    window.AmbientViz?.start?.();
    window.centerOnRoute?.();

    if (isV2SteppedClip) {
      await setupV2SteppedClip(challenge);
      return true;
    }

    if (isCliffhangerClip) {
      await runCliffhangerPlayback(challenge);
      return true;
    }

    g.gameStarted = true;
    g.userPathNodes = [startNode];
    g.userDistance = 0;
    challengeStartedAt = Date.now();
    window.enableDrawing?.();
    window.GameController.enterPhase(window.GamePhase.PLAYING);
    window.redrawUserPath?.();
    requestAnimationFrame(() => window.centerOnRoute?.());
    return true;
  }

  async function runCliffhangerPlayback(challenge) {
    const g = window.GameState;
    const exploreMs = Math.max(3000, Number(params.get('exploreMs')) || 9500);
    const introHoldMs = Math.max(400, Number(params.get('introMs')) || 1800);
    const endHoldMs = Math.max(400, Number(params.get('holdMs')) || 2200);

    // Wait for Cinema Three.js module & renderer activation
    try {
      await window.PathfindrCinemaModuleReady;
    } catch {}
    const waitStart = Date.now();
    while (document.documentElement.dataset.mapRenderer === 'pending' && Date.now() - waitStart < 6000) {
      await new Promise((r) => setTimeout(r, 60));
    }

    // Leave LOADING phase so "Preparing city…" clears and coordinate frame updates to real city coords
    window.GameController.enterPhase(window.GamePhase.IDLE);

    // Frame S and E with generous symmetrical padding for square 1080x1080 social video
    const sNode = g.nodes.get(g.startNode);
    const eNode = g.nodes.get(g.endNode);
    if (sNode && eNode && g.map?.fitBounds) {
      const minLng = Math.min(sNode.lng, eNode.lng);
      const maxLng = Math.max(sNode.lng, eNode.lng);
      const minLat = Math.min(sNode.lat, eNode.lat);
      const maxLat = Math.max(sNode.lat, eNode.lat);
      g.map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding: { top: 170, bottom: 150, left: 150, right: 150 }, duration: 0, maxZoom: 15.6 }
      );
    } else {
      window.centerOnRoute?.();
    }

    await new Promise((r) => setTimeout(r, 500));
    window.updateMarkerPositions?.();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    window.__pathfindrClipReady = {
      slug: challenge.slug,
      cityName: challenge.cityName,
      routeLabel: challenge.routeLabel,
    };

    // Hold cleanly on S & E before search starts
    await new Promise((r) => setTimeout(r, introHoldMs));

    const result = window.runAStar(g.startNode, g.endNode);
    if (!result?.path?.length) {
      window.__pathfindrClipError = 'No A* path found';
      return;
    }

    g.optimalPath = result.path;
    g.exploredNodes = result.explored;
    window.clearVisualizationState?.();
    window.GameController.enterPhase(window.GamePhase.VISUALIZING);

    await window.runEpicVisualization(result.explored, result.path, () => true, {
      stopBeforePath: true,
      exploreMs,
      holdMs: endHoldMs,
    });

    window.__pathfindrClipDone = {
      slug: challenge.slug,
      exploredCount: result.explored.length,
      pathNodes: result.path.length,
    };
  }

  function pathDistanceKm(nodeIds) {
    const g = window.GameState;
    let total = 0;
    for (let i = 1; i < nodeIds.length; i++) {
      const a = g.nodes.get(nodeIds[i - 1]);
      const b = g.nodes.get(nodeIds[i]);
      if (a && b) total += haversineKm(a.lat, a.lng, b.lat, b.lng);
    }
    return total;
  }

  function cleanLoopbacks(ids) {
    const out = [];
    const seen = new Map();
    for (const id of ids) {
      if (seen.has(id)) {
        const cut = seen.get(id);
        for (let k = cut + 1; k < out.length; k++) seen.delete(out[k]);
        out.length = cut + 1;
      } else {
        seen.set(id, out.length);
        out.push(id);
      }
    }
    return out;
  }

  function buildHumanGuessPath(challenge, startNode, endNode, optimalResult) {
    const optKm = pathDistanceKm(optimalResult.path);
    if (Array.isArray(challenge.humanVia) && challenge.humanVia.length === 2) {
      const viaNode = nearestConnectedNode(challenge.humanVia[0], challenge.humanVia[1]);
      if (viaNode && viaNode !== startNode && viaNode !== endNode) {
        const leg1 = window.runAStar(startNode, viaNode);
        const leg2 = window.runAStar(viaNode, endNode);
        if (leg1?.path?.length > 1 && leg2?.path?.length > 1) {
          const stitched = cleanLoopbacks([...leg1.path, ...leg2.path.slice(1)]);
          const km = pathDistanceKm(stitched);
          if (km > optKm * 1.03) return { path: stitched, km };
        }
      }
    }
    // Fallback: pick a perpendicular offset midpoint ~300m off the straight line
    const g = window.GameState;
    const s = g.nodes.get(startNode);
    const e = g.nodes.get(endNode);
    const midLat = (s.lat + e.lat) / 2;
    const midLng = (s.lng + e.lng) / 2;
    const dLat = e.lat - s.lat;
    const dLng = e.lng - s.lng;
    const len = Math.hypot(dLat, dLng) || 1;
    for (const side of [1, -1]) {
      const viaLat = midLat + side * (-dLng / len) * 0.0032;
      const viaLng = midLng + side * (dLat / len) * 0.0032;
      const viaNode = nearestConnectedNode(viaLat, viaLng);
      if (!viaNode) continue;
      const leg1 = window.runAStar(startNode, viaNode);
      const leg2 = window.runAStar(viaNode, endNode);
      if (leg1?.path?.length > 1 && leg2?.path?.length > 1) {
        const stitched = cleanLoopbacks([...leg1.path, ...leg2.path.slice(1)]);
        const km = pathDistanceKm(stitched);
        if (km > optKm * 1.04) return { path: stitched, km };
      }
    }
    return { path: optimalResult.path, km: optKm };
  }

  function ensureClipTelemetry() {
    let el = document.getElementById('clip-telemetry');
    if (!el) {
      el = document.createElement('div');
      el.id = 'clip-telemetry';
      el.innerHTML =
        '<div class="clip-tel-col"><span class="clip-tel-label" id="clip-tel-l1">THIS ROUTE</span><span class="clip-tel-val accent" id="clip-tel-v1">0.00 km</span></div>' +
        '<div class="clip-tel-sep"></div>' +
        '<div class="clip-tel-col"><span class="clip-tel-label" id="clip-tel-l2">DIRECT ROUTE</span><span class="clip-tel-val" id="clip-tel-v2">MEASURING</span></div>';
      document.body.append(el);
    }
    return el;
  }

  function ensureStoryCaption() {
    let el = document.getElementById('clip-story-caption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'clip-story-caption';
      document.body.append(el);
    }
    return el;
  }

  async function setupV2SteppedClip(challenge) {
    const g = window.GameState;
    const fps = Math.max(24, Math.min(60, Number(params.get('fps')) || 60));
    const totalSec = 13.0;
    const totalFrames = Math.round(totalSec * fps);
    const dtMs = 1000 / fps;

    // Wait for Cinema Three.js module & renderer activation
    try {
      await window.PathfindrCinemaModuleReady;
    } catch {}
    const waitStart = Date.now();
    while (document.documentElement.dataset.mapRenderer === 'pending' && Date.now() - waitStart < 8000) {
      await new Promise((r) => setTimeout(r, 60));
    }

    // Compute exact optimal A* and plausible human local guess on the real road graph
    const optimalResult = window.runAStar(g.startNode, g.endNode);
    if (!optimalResult?.path?.length) {
      window.__pathfindrClipError = 'No A* path found';
      return;
    }
    const optimalKm = pathDistanceKm(optimalResult.path);
    const human = buildHumanGuessPath(challenge, g.startNode, g.endNode, optimalResult);
    const beatMeters = Math.max(0, Math.round((human.km - optimalKm) * 1000));

    // Cumulative distances along human path for silky constant-speed tracing
    const humanCum = [0];
    for (let i = 1; i < human.path.length; i++) {
      const a = g.nodes.get(human.path[i - 1]);
      const b = g.nodes.get(human.path[i]);
      humanCum.push(humanCum[i - 1] + (a && b ? haversineKm(a.lat, a.lng, b.lat, b.lng) : 0));
    }
    const humanTotalDist = humanCum[humanCum.length - 1] || 0.001;

    // Frame all of S, E, human route & optimal route with generous 3D margins
    window.GameController.enterPhase(window.GamePhase.IDLE);
    const allFrameIds = [...human.path, ...optimalResult.path];
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const id of allFrameIds) {
      const n = g.nodes.get(id);
      if (!n) continue;
      if (n.lng < minLng) minLng = n.lng;
      if (n.lng > maxLng) maxLng = n.lng;
      if (n.lat < minLat) minLat = n.lat;
      if (n.lat > maxLat) maxLat = n.lat;
    }
    if (g.map?.fitBounds && Number.isFinite(minLng)) {
      g.map.fitBounds(
        [[minLng, minLat], [maxLng, maxLat]],
        { padding: { top: 265, bottom: 215, left: 115, right: 115 }, duration: 0, maxZoom: 15.4 }
      );
    }

    const baseCenter = g.map.getCenter();
    const baseZoom = g.map.getZoom();
    const basePitch = 34;

    // Apply initial 3D tilt and settle GPU before locking manual clock
    g.map.jumpTo({ center: baseCenter, zoom: baseZoom, pitch: basePitch, bearing: -6.5 });
    await new Promise((r) => setTimeout(r, 600));
    window.updateMarkerPositions?.();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    // Switch to deterministic manual clock & stepped rendering!
    window.GameController.stopLoop();
    window.startRenderLoop = () => {};
    window.PathfindrMotion.managed = true;
    if (window.__pfClock) {
      window.__pfClock.now = window.__pfClock.realNow ? window.__pfClock.realNow() : performance.now();
      window.__pfClock.manual = true;
    }

    const tel = ensureClipTelemetry();
    tel.hidden = false;
    const cap = ensureStoryCaption();
    cap.hidden = false;
    const v1 = document.getElementById('clip-tel-v1');
    const l2 = document.getElementById('clip-tel-l2');
    const v2 = document.getElementById('clip-tel-v2');

    const fromName = challenge.shortFrom || challenge.startLabel || 'Start';
    const toName = challenge.shortTo || challenge.endLabel || 'End';
    const beatStr =
      beatMeters >= 1000
        ? `${(beatMeters / 1000).toFixed(2)} km`
        : `${beatMeters} m`;

    const escapeHtml = (s) =>
      String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const CAP_BEAT_1 = `The walk I always take from <span class="cap-gold">${escapeHtml(fromName)}</span> to <span class="cap-gold">${escapeHtml(toName)}</span>`;
    const CAP_BEAT_2 = `Do you take the <span class="cap-gold">scenic</span> or the <span class="cap-pink">direct</span> route?`;
    const CAP_BEAT_3 = `Turns out the direct way is <span class="cap-pink">${escapeHtml(beatStr)} shorter</span>`;
    let activeCapBeat = 0;

    // Timeline constants (seconds)
    const TRACE_START = 0.55;
    const TRACE_END = 4.75;
    const ASTAR_START = 5.15;
    const ASTAR_EXPLORE_MS = 5800; // finishes at 10.95s
    const ASTAR_HOLD_MS = 3000;

    let vizStarted = false;
    let enteredPlaying = false;

    const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

    // Human-like trace pacing with two brief realistic "thinking" hesitations at major turns
    function humanTraceProgress(p) {
      const clamp = (x) => Math.min(1, Math.max(0, x));
      if (p <= 0.34) return 0.36 * easeInOut(p / 0.34);
      if (p <= 0.41) return 0.36 + 0.02 * ((p - 0.34) / 0.07); // brief turn pause
      if (p <= 0.72) return 0.38 + 0.35 * easeInOut((p - 0.41) / 0.31);
      if (p <= 0.78) return 0.73 + 0.02 * ((p - 0.72) / 0.06); // brief second pause
      return clamp(0.75 + 0.25 * easeInOut((p - 0.78) / 0.22));
    }

    function stepFrame(frameIdx) {
      const t = frameIdx / fps;
      if (window.__pfClock) {
        window.__pfClock.now += dtMs;
      }

      // Smooth 3D cinematic bearing sweep & subtle breathing zoom
      const u = Math.min(1, Math.max(0, t / totalSec));
      const bearing = -6.5 + 13.0 * easeInOut(u);
      const pitch = basePitch + 3.5 * Math.sin(u * Math.PI);
      const zoom = baseZoom + 0.08 * Math.sin(u * Math.PI);
      g.map.jumpTo({ center: baseCenter, zoom, pitch, bearing });
      window.updateMarkerPositions?.();

      // Update 3-beat native story caption
      const nextBeat =
        t < ASTAR_START - 0.15 ? 1 : (t - ASTAR_START) * 1000 < ASTAR_EXPLORE_MS ? 2 : 3;
      if (nextBeat !== activeCapBeat) {
        activeCapBeat = nextBeat;
        cap.innerHTML = nextBeat === 1 ? CAP_BEAT_1 : nextBeat === 2 ? CAP_BEAT_2 : CAP_BEAT_3;
      }

      // Beat 1 & 2: Human tracing route block-by-block with realistic turn hesitations
      if (t >= TRACE_START && !enteredPlaying) {
        enteredPlaying = true;
        g.gameStarted = true;
        g.userPathNodes = [human.path[0]];
        g.userDistance = 0;
        window.GameController.enterPhase(window.GamePhase.PLAYING);
      }

      if (t >= TRACE_START && t < ASTAR_START) {
        const rawP = Math.min(1, Math.max(0, (t - TRACE_START) / (TRACE_END - TRACE_START)));
        const easedP = humanTraceProgress(rawP);
        const targetKm = easedP * humanTotalDist;
        let idx = 1;
        while (idx < humanCum.length - 1 && humanCum[idx] < targetKm) idx++;
        g.userPathNodes = rawP >= 1 ? human.path : human.path.slice(0, Math.max(1, idx + 1));
        g.userDistance = rawP >= 1 ? human.km : targetKm;

        if (v1) v1.textContent = `${g.userDistance.toFixed(2)} km`;
        if (l2 && v2) {
          l2.textContent = 'DIRECT ROUTE';
          v2.textContent = rawP >= 1 ? 'SEARCHING…' : '—';
          v2.className = 'clip-tel-val';
        }
      }

      // Beat 3 & 4: Launch Cinema A* wavefront (keeping human's glowing route on screen!)
      if (t >= ASTAR_START && !vizStarted) {
        vizStarted = true;
        g.userPathNodes = human.path;
        g.userDistance = human.km;
        g.optimalPath = optimalResult.path;
        g.exploredNodes = optimalResult.explored;
        window.clearVisualizationState?.();
        window.GameController.enterPhase(window.GamePhase.VISUALIZING);
        void window.runEpicVisualization(optimalResult.explored, optimalResult.path, () => true, {
          stopBeforePath: true,
          exploreMs: ASTAR_EXPLORE_MS,
          holdMs: ASTAR_HOLD_MS,
        });
      }

      if (vizStarted) {
        const vizElapsed = (t - ASTAR_START) * 1000;
        if (v1) v1.textContent = `${human.km.toFixed(2)} km`;
        if (vizElapsed < ASTAR_EXPLORE_MS) {
          const exploredNow = Math.min(
            optimalResult.explored.length,
            Math.round((vizElapsed / ASTAR_EXPLORE_MS) * optimalResult.explored.length)
          );
          if (l2 && v2) {
            l2.textContent = 'A* SEARCHING';
            v2.textContent = `${exploredNow.toLocaleString()} nodes`;
            v2.className = 'clip-tel-val';
          }
        } else {
          if (l2 && v2) {
            l2.textContent = 'DIRECT ROUTE';
            v2.textContent = `-${beatStr}`;
            v2.className = 'clip-tel-val beat';
          }
        }
      }

      // Step unified engine + Three.js Cinema renderer by exact 16.6667ms
      window.GameController._renderFrame(dtMs);
      if (typeof g.map.triggerRepaint === 'function') g.map.triggerRepaint();
    }

    window.__pathfindrV2 = {
      fps,
      totalFrames,
      totalSec,
      meta: {
        slug: challenge.slug,
        cityName: challenge.cityName,
        routeLabel: challenge.routeLabel,
        humanKm: Number(human.km.toFixed(2)),
        optimalKm: Number(optimalKm.toFixed(2)),
        beatMeters,
        exploredCount: optimalResult.explored.length,
        pathNodes: optimalResult.path.length,
      },
      stepFrame,
    };

    window.__pathfindrClipReady = window.__pathfindrV2.meta;
  }

  // Auto-boot when ?c=<slug> is present in URL
  if (requestedSlug) {
    const boot = () => {
      void startBySlug(requestedSlug).catch((err) => {
        console.error('[PinnedChallenge] Boot failed:', err);
        window.__pathfindrClipError = String(err?.message || err);
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 60), { once: true });
    } else {
      setTimeout(boot, 60);
    }
  }

  window.PathfindrPinnedChallenge = {
    startBySlug,
    handleResult,
    clear,
    active: () => activeChallenge,
    isClipMode: () => isCliffhangerClip,
  };
})();
