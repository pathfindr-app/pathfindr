/* Unified floating control dock for Explorer & Visualizer modes (shares Cinema palettes & custom-city search). */
(() => {
  'use strict';

  let root = null;
  let bar = null;
  let recap = null;
  let favPop = null;
  let favOpen = false;
  let lastExplorerResult = null;
  let lastRenderSig = '';

  function paletteName() {
    const p = window.PathfindrPalette;
    if (!p?.choices?.length) return 'Cosmic';
    return p.choices.find((c) => c.id === p.current)?.name || 'Cosmic';
  }

  function cyclePalette() {
    const p = window.PathfindrPalette;
    if (!p?.choices?.length) return;
    const idx = p.choices.findIndex((c) => c.id === p.current);
    const next = p.choices[(idx + 1) % p.choices.length];
    p.apply(next.id);
    render();
  }

  function openLocationSearch() {
    const btn = document.getElementById('location-display');
    if (btn) btn.click();
    setTimeout(() => {
      const input = document.getElementById('inline-location-search');
      if (input) {
        input.focus();
        input.placeholder = 'Search any city on Earth...';
      }
    }, 40);
  }

  function makeBtn(label, onClick, opts = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mode-dock-btn' + (opts.primary ? ' primary' : '');
    if (opts.swatch) {
      const dot = document.createElement('span');
      dot.className = 'mode-dock-swatch';
      dot.setAttribute('aria-hidden', 'true');
      b.append(dot);
    }
    b.append(document.createTextNode(label));
    if (opts.disabled) b.disabled = true;
    if (opts.pressed !== undefined) b.setAttribute('aria-pressed', String(Boolean(opts.pressed)));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  }

  function ensureDOM() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'mode-dock';
    root.hidden = true;
    recap = document.createElement('div');
    recap.className = 'mode-dock-recap';
    recap.hidden = true;
    favPop = document.createElement('div');
    favPop.className = 'mode-dock-recap mode-dock-favs';
    favPop.hidden = true;
    bar = document.createElement('div');
    bar.className = 'mode-dock-bar';
    root.append(recap, favPop, bar);
    document.body.append(root);
  }

  function renderFavoritesPop() {
    if (!favPop) return;
    const favs = window.PathfindrFavorites?.list?.() || [];
    if (!favOpen) {
      favPop.hidden = true;
      return;
    }
    favPop.hidden = false;
    favPop.replaceChildren();
    favPop.style.flexDirection = 'column';
    favPop.style.alignItems = 'stretch';
    favPop.style.gap = '8px';

    const head = document.createElement('div');
    head.style.display = 'flex';
    head.style.justifyContent = 'space-between';
    head.style.alignItems = 'center';
    head.style.gap = '10px';
    const title = document.createElement('span');
    title.className = 'mode-dock-recap-score';
    title.style.fontSize = '13px';
    title.textContent = `★ Saved Favorites (${favs.length})`;
    head.append(title, makeBtn('Close', () => { favOpen = false; render(); }));
    favPop.append(head);

    if (!favs.length) {
      const empty = document.createElement('span');
      empty.className = 'mode-dock-recap-detail';
      empty.textContent = 'Star any prepared city or custom OpenStreetMap spot to jump back anytime.';
      favPop.append(empty);
      return;
    }
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.flexWrap = 'wrap';
    row.style.gap = '6px';
    for (const item of favs.slice(0, 12)) {
      const chip = makeBtn(item.name, async () => {
        favOpen = false;
        render();
        await window.PathfindrFavorites?.jumpTo?.(item);
      });
      row.append(chip);
    }
    favPop.append(row);
  }

  function formatDelta(userKm, optimalKm) {
    const diffM = Math.round((userKm - optimalKm) * 1000);
    if (diffM <= 5) return 'Exact shortest route!';
    return diffM >= 1000 ? `+${(diffM / 1000).toFixed(2)} km vs A*` : `+${diffM} m vs A*`;
  }

  function renderRecap() {
    if (!recap) return;
    const g = window.GameState;
    if (!lastExplorerResult || g?.gameMode !== 'explorer' || g?.gameStarted) {
      recap.hidden = true;
      return;
    }
    const r = lastExplorerResult;
    recap.hidden = false;
    recap.replaceChildren();

    const metrics = document.createElement('div');
    metrics.className = 'mode-dock-recap-metrics';
    const score = document.createElement('span');
    score.className = 'mode-dock-recap-score';
    score.textContent = `${r.efficiency.toFixed(1)}% optimal`;
    const detail = document.createElement('span');
    detail.className = 'mode-dock-recap-detail';
    detail.textContent = `You ${r.userDistance.toFixed(2)} km · A* ${r.optimalDistance.toFixed(2)} km (${formatDelta(r.userDistance, r.optimalDistance)})`;
    metrics.append(score, detail);

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';
    actions.append(
      makeBtn('Try again', () => {
        lastExplorerResult = null;
        renderRecap();
        window.startExplorerChallenge?.();
      }, { primary: true }),
      makeBtn('Copy', async () => {
        const text = `${r.cityName || 'Pathfindr'} (Explorer)\nMy route: ${r.userDistance.toFixed(2)} km | A* shortest: ${r.optimalDistance.toFixed(2)} km (${r.efficiency.toFixed(1)}% optimal)\nhttps://www.pathfindr.world/game`;
        try {
          await navigator.clipboard.writeText(text);
          window.showToast?.('Route result copied!', 2200);
        } catch {}
      }),
      makeBtn('Dismiss', () => {
        lastExplorerResult = null;
        renderRecap();
      })
    );
    recap.append(metrics, actions);
  }

  function render(force = false) {
    ensureDOM();
    const g = window.GameState;
    const phase = document.body.dataset.gamePhase || '';
    const mode = g?.gameMode;
    const isStream = window.StreamConfig?.enabled;

    if (isStream || !['explorer', 'visualizer'].includes(mode) || ['menu', 'loading'].includes(phase)) {
      if (!root.hidden) root.hidden = true;
      lastRenderSig = 'hidden';
      return;
    }

    const curCity = g.currentCity;
    const cityKey = curCity ? (curCity.preparedSlug || curCity.slug || curCity.id || curCity.name || '') : '';
    const isFav = Boolean(curCity && window.PathfindrFavorites?.has?.(curCity));
    const favCount = window.PathfindrFavorites?.list?.().length || 0;
    const pal = paletteName();
    const hasStart = g.explorerState?.customStart != null;
    const hasEnd = g.explorerState?.customEnd != null;
    const drawing = Boolean(g.gameStarted);
    const rangeLabel = window.PathfindrExplorerRange?.get?.()?.shortLabel || 'Classic';
    const ctrl = window.PathfindrVisualizerControls;
    const paused = Boolean(ctrl?.isPaused?.());
    const cam = window.PathfindrVisualizerCamera?.state?.();
    const orbiting = Boolean(cam?.enabled && !cam?.paused);
    const studioOpen = Boolean(window.PathfindrVisualizerStudio?.isOpen?.());
    const recapSig = lastExplorerResult
      ? `${lastExplorerResult.userDistance.toFixed(3)}:${lastExplorerResult.optimalDistance.toFixed(3)}`
      : '';

    const sig = [
      mode, phase, cityKey, isFav, favCount, favOpen, pal,
      hasStart, hasEnd, drawing, rangeLabel, paused, orbiting, studioOpen, recapSig
    ].join('|');

    if (!force && sig === lastRenderSig && !root.hidden) {
      return;
    }
    lastRenderSig = sig;

    root.hidden = false;
    bar.replaceChildren();

    if (mode === 'explorer') {
      const hasBoth = hasStart && hasEnd;
      const statusText = drawing
        ? 'Tracing route — reach E'
        : !hasStart
        ? 'Tap any road to place Start (S)'
        : !hasEnd
        ? 'Tap another road to place End (E)'
        : 'Pins ready';

      const status = document.createElement('span');
      status.className = 'mode-dock-status';
      status.textContent = statusText;
      bar.append(status);

      if (!drawing) {
        bar.append(
          makeBtn('Trace route', () => { lastExplorerResult = null; window.startExplorerChallenge?.(); }, { primary: true, disabled: !hasBoth }),
          makeBtn('Run A*', () => { lastExplorerResult = null; window.explorerShowRoute?.(); }, { disabled: !hasBoth }),
          makeBtn(`Range: ${rangeLabel}`, () => { window.PathfindrExplorerRange?.cycle?.(); }),
          makeBtn('Clear', () => { lastExplorerResult = null; window.resetExplorer?.(); window.clearExplorerPaths?.(); render(true); }, { disabled: !hasStart && !hasEnd })
        );
      } else {
        bar.append(
          makeBtn(`Range: ${rangeLabel}`, () => { window.PathfindrExplorerRange?.cycle?.(); }),
          makeBtn('Reset trace', () => { window.clearUserPath?.(); window.startExplorerChallenge?.(); })
        );
      }
      bar.append(
        makeBtn(isFav ? '★ Saved' : '☆ Favorite', () => { if (curCity) window.PathfindrFavorites?.toggle?.(curCity); }, { pressed: isFav, disabled: !curCity }),
        makeBtn(favCount ? `★ Favorites (${favCount})` : '★ Favorites', () => { favOpen = !favOpen; render(true); }, { pressed: favOpen }),
        makeBtn('Any place', openLocationSearch),
        makeBtn('Load here', () => { window.PathfindrPlaceAccess?.loadAtMapCenter?.(); }),
        makeBtn(`Skin: ${pal}`, cyclePalette, { swatch: true }),
        makeBtn('Frame a map ↗', () => {
          try { window.va?.('event', { name: 'game_to_prints_click', data: { source: 'explorer_dock' } }); } catch {}
          window.open('/prints/', '_blank', 'noopener');
        })
      );
      renderRecap();
      renderFavoritesPop();
      return;
    }

    if (mode === 'visualizer') {
      recap.hidden = true;
      favOpen = false;
      if (favPop) favPop.hidden = true;

      bar.append(
        makeBtn(paused ? 'Resume' : 'Pause', () => { ctrl?.togglePause?.(); render(true); }, { primary: paused }),
        makeBtn('Next', () => { ctrl?.nextRoute?.(); }),
        makeBtn('Next city', () => { ctrl?.nextCity?.(); }),
        makeBtn(isFav ? '★ Saved' : '☆ Favorite', () => { if (curCity) window.PathfindrFavorites?.toggle?.(curCity); }, { pressed: isFav, disabled: !curCity }),
        makeBtn(orbiting ? 'Orbiting' : 'Orbit', () => { window.PathfindrVisualizerCamera?.toggle?.(); render(true); }, { pressed: orbiting }),
        makeBtn('Studio & Playlist', () => { window.PathfindrVisualizerStudio?.toggle?.(); render(true); }, { pressed: studioOpen }),
        makeBtn(`Skin: ${pal}`, cyclePalette, { swatch: true }),
        makeBtn('Frame a map ↗', () => {
          try { window.va?.('event', { name: 'game_to_prints_click', data: { source: 'visualizer_dock' } }); } catch {}
          window.open('/prints/', '_blank', 'noopener');
        })
      );
    }
  }

  function showExplorerResult(result) {
    lastExplorerResult = result;
    render();
  }

  function clearExplorerResult() {
    lastExplorerResult = null;
    render();
  }

  function init() {
    ensureDOM();
    new MutationObserver(() => render(false)).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-game-phase'],
    });
    window.addEventListener('pathfindr:palettechange', () => render(true));
    window.addEventListener('pathfindr:favoriteschange', () => render(true));
    render(true);
  }

  window.PathfindrModeDock = { render, showExplorerResult, clearExplorerResult };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
