/* Unified tabbed Leaderboard UI, post-round Inline Rank Widget & Challenge submission helper. */
(() => {
  'use strict';

  const CURATED_CHALLENGES = [
    { slug: 'paris', cityName: 'Paris', routeLabel: 'Place Saint-Michel → Place des Vosges' },
    { slug: 'miami', cityName: 'Miami', routeLabel: 'Brickell City Centre → Bayside' },
    { slug: 'brooklyn', cityName: 'Brooklyn', routeLabel: 'Domino Park → McCarren Park' },
    { slug: 'manhattan', cityName: 'Manhattan', routeLabel: "Hell's Kitchen → Central Park South" },
    { slug: 'queens', cityName: 'Queens', routeLabel: 'Gantry Plaza → Queensboro Plaza' },
    { slug: 'new-cairo-lotus', cityName: 'New Cairo', routeLabel: 'Lotus West Petal → Lotus East Ring' },
  ];

  const CURATED_BY_SLUG = new Map(CURATED_CHALLENGES.map((c) => [c.slug, c]));

  const TABS = [
    { id: 'challenge', label: 'Challenge / City' },
    { id: 'global', label: 'Global' },
    { id: 'daily', label: 'Daily' },
  ];

  const state = {
    isOpen: false,
    activeTab: 'challenge',
    boardMode: 'challenge', // 'challenge' | 'city'
    selectedSlug: 'paris',
    requestToken: 0,
    previousFocus: null,
  };

  let modalEl = null;
  let dialogEl = null;
  let tabButtons = {};
  let controlsEl = null;
  let bodyEl = null;
  let footerEl = null;
  let inlineTokenCounter = 0;

  /* ------------------------------------------------------------------------
     Helpers: Auth, Formatting & Network
     ------------------------------------------------------------------------ */

  function getAuth() {
    if (typeof window.PathfindrAuth !== 'undefined' && window.PathfindrAuth) {
      return window.PathfindrAuth;
    }
    if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth) {
      return PathfindrAuth;
    }
    return null;
  }

  function isLoggedIn() {
    const auth = getAuth();
    try {
      return Boolean(auth && typeof auth.isLoggedIn === 'function' && auth.isLoggedIn());
    } catch {
      return false;
    }
  }

  function getCurrentUserIdentity() {
    const auth = getAuth();
    if (!auth) return { id: null, username: '' };
    const id = auth.currentUser?.id ? String(auth.currentUser.id) : null;
    const rawName =
      (typeof auth.getUsername === 'function' ? auth.getUsername() : '') ||
      auth.currentProfile?.username ||
      auth.currentUser?.user_metadata?.username ||
      '';
    return { id, username: String(rawName || '').trim() };
  }

  function isCurrentUserRow(row, identity) {
    if (!row || !identity) return false;
    if (identity.id && row.user_id && String(row.user_id) === identity.id) {
      return true;
    }
    if (
      identity.username &&
      row.username &&
      String(row.username).trim().toLowerCase() === identity.username.toLowerCase()
    ) {
      return true;
    }
    return false;
  }

  function getCurrentCityEntry() {
    const catalog = window.PathfindrPreparedCatalog;
    const currentCity = window.GameState?.currentCity;
    if (!catalog) return null;
    if (currentCity && typeof catalog.find === 'function') {
      const found = catalog.find(currentCity);
      if (found) return found;
    }
    return null;
  }

  function getPreparedCityEntries() {
    const catalog = window.PathfindrPreparedCatalog;
    const entries = Array.isArray(catalog?.entries) ? catalog.entries : [];
    const seen = new Set();
    const out = [];
    const current = getCurrentCityEntry();
    if (current?.slug) {
      seen.add(current.slug);
      out.push({ slug: current.slug, name: current.name || current.slug, isCurrent: true });
    }
    for (const entry of entries) {
      if (!entry?.slug || seen.has(entry.slug)) continue;
      seen.add(entry.slug);
      out.push({ slug: entry.slug, name: entry.name || entry.slug, isCurrent: false });
    }
    return out;
  }

  function formatAccuracy(val, fallbackEfficiency) {
    if (val !== null && val !== undefined && val !== '') {
      const n = Number(val);
      if (Number.isFinite(n)) {
        return `${(n / 10000).toFixed(1)}%`;
      }
    }
    if (fallbackEfficiency !== null && fallbackEfficiency !== undefined && fallbackEfficiency !== '') {
      const eff = Number(fallbackEfficiency);
      if (Number.isFinite(eff)) {
        return `${eff.toFixed(1)}%`;
      }
    }
    return '—';
  }

  function formatDistance(row) {
    if (!row) return '—';
    const metersCandidates = [row.distance_meters, row.user_meters, row.meters, row.distance_m];
    for (const m of metersCandidates) {
      if (m !== null && m !== undefined && m !== '') {
        const num = Number(m);
        if (Number.isFinite(num) && num >= 0) {
          return `${(num / 1000).toFixed(2)} km`;
        }
      }
    }
    const kmCandidates = [row.distance_km, row.user_km, row.distance];
    for (const km of kmCandidates) {
      if (km !== null && km !== undefined && km !== '') {
        const num = Number(km);
        if (Number.isFinite(num) && num >= 0) {
          return `${num.toFixed(2)} km`;
        }
      }
    }
    return '—';
  }

  function formatTime(elapsedMs) {
    const ms = Number(elapsedMs);
    if (!Number.isFinite(ms) || ms <= 0) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  function formatPoints(row) {
    const raw = row?.cumulative_points ?? row?.total_points ?? row?.points ?? 0;
    const n = Number(raw);
    return Number.isFinite(n) ? n.toLocaleString() : '0';
  }

  function formatCitiesCount(row) {
    const raw = row?.cities_count ?? row?.cities ?? 0;
    const n = Number(raw);
    return Number.isFinite(n) ? String(n) : '0';
  }

  function createTimeoutSignal(ms) {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
  }

  async function fetchJson(url, options = {}) {
    const { signal, cleanup } = createTimeoutSignal(options.timeoutMs || 15000);
    try {
      const res = await fetch(url, {
        method: options.method || 'GET',
        headers: options.headers,
        body: options.body,
        signal,
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }
      return data || {};
    } finally {
      cleanup();
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /* ------------------------------------------------------------------------
     Modal Construction & Lifecycle
     ------------------------------------------------------------------------ */

  function ensureModal() {
    if (modalEl) return modalEl;

    modalEl = el('div');
    modalEl.id = 'pathfindr-leaderboard-modal';
    modalEl.hidden = true;

    dialogEl = el('div', 'pf-lb-dialog');
    dialogEl.setAttribute('role', 'dialog');
    dialogEl.setAttribute('aria-modal', 'true');
    dialogEl.setAttribute('aria-labelledby', 'pf-lb-title');
    dialogEl.tabIndex = -1;

    // Header
    const header = el('header', 'pf-lb-header');
    const titleGroup = el('div', 'pf-lb-title-group');
    const icon = el('div', 'pf-lb-icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/>' +
      '<path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>' +
      '</svg>';

    const titleCopy = el('div');
    const eyebrow = el('span', 'pf-lb-eyebrow', 'Pathfindr Rankings');
    const title = el('h2', 'pf-lb-title', 'Leaderboard');
    title.id = 'pf-lb-title';
    titleCopy.append(eyebrow, title);
    titleGroup.append(icon, titleCopy);

    const closeBtn = el('button', 'pf-lb-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close leaderboard');
    closeBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<path d="M18 6 6 18M6 6l12 12"/>' +
      '</svg>';
    closeBtn.addEventListener('click', close);

    header.append(titleGroup, closeBtn);

    // Tabs
    const tabList = el('div', 'pf-lb-tabs');
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Leaderboard views');

    tabButtons = {};
    TABS.forEach((t, idx) => {
      const btn = el('button', 'pf-lb-tab', t.label);
      btn.type = 'button';
      btn.id = `pf-lb-tab-${t.id}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', 'false');
      btn.setAttribute('aria-controls', 'pf-lb-panel');
      btn.dataset.tab = t.id;
      btn.addEventListener('click', () => switchTab(t.id));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          const next = TABS[(idx + dir + TABS.length) % TABS.length];
          switchTab(next.id);
          tabButtons[next.id]?.focus();
        }
      });
      tabButtons[t.id] = btn;
      tabList.append(btn);
    });

    // Context controls (dropdown / daily hero / subbar)
    controlsEl = el('div', 'pf-lb-controls');

    // Scrollable body
    bodyEl = el('div', 'pf-lb-body');
    bodyEl.id = 'pf-lb-panel';
    bodyEl.setAttribute('role', 'tabpanel');

    // Footer
    footerEl = el('footer', 'pf-lb-footer');

    dialogEl.append(header, tabList, controlsEl, bodyEl, footerEl);
    modalEl.append(dialogEl);

    // Backdrop click closes modal
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) close();
    });

    document.body.append(modalEl);
    return modalEl;
  }

  function handleKeyDown(e) {
    if (!state.isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  function renderFooter(myRow) {
    if (!footerEl) return;
    footerEl.replaceChildren();

    const text = el('div', 'pf-lb-footer-text');
    if (isLoggedIn()) {
      const { username } = getCurrentUserIdentity();
      if (myRow && myRow.rank != null) {
        const strongName = el('strong', null, username || 'You');
        const strongRank = el('strong', null, `#${myRow.rank}`);
        text.append('Signed in as ', strongName, ' · Currently ', strongRank, ' on this board');
      } else {
        const strongName = el('strong', null, username || 'You');
        text.append('Signed in as ', strongName, ' · Complete a ranked run to appear on this board');
      }
      footerEl.append(text);
    } else {
      text.textContent = 'Sign in to save ranked runs and climb the global standings.';
      const signInBtn = el('button', 'pf-lb-btn compact primary', 'Sign in');
      signInBtn.type = 'button';
      signInBtn.addEventListener('click', () => {
        close();
        getAuth()?.showAuthModal?.('signup');
      });
      footerEl.append(text, signInBtn);
    }
  }

  function renderSkeleton(count = 6) {
    if (!bodyEl) return;
    bodyEl.replaceChildren();
    const wrap = el('div', 'pf-lb-skeleton-list');
    wrap.setAttribute('aria-busy', 'true');
    wrap.setAttribute('aria-label', 'Loading rankings');
    for (let i = 0; i < count; i++) {
      wrap.append(el('div', 'pf-lb-skeleton'));
    }
    bodyEl.append(wrap);
  }

  function renderStateCard({ title, description, actionLabel, onAction }) {
    if (!bodyEl) return;
    bodyEl.replaceChildren();
    const box = el('div', 'pf-lb-state');
    box.append(el('h3', 'pf-lb-state-title', title));
    if (description) box.append(el('p', 'pf-lb-state-desc', description));
    if (actionLabel && typeof onAction === 'function') {
      const btn = el('button', 'pf-lb-btn primary', actionLabel);
      btn.type = 'button';
      btn.addEventListener('click', onAction);
      box.append(btn);
    }
    bodyEl.append(box);
  }

  function buildRankCell(rankValue) {
    const td = el('td', 'col-rank');
    const n = Number(rankValue);
    const badge = el('span', 'pf-lb-rank');
    if (n === 1) badge.classList.add('rank-1');
    else if (n === 2) badge.classList.add('rank-2');
    else if (n === 3) badge.classList.add('rank-3');
    badge.textContent = Number.isFinite(n) && n > 0 ? `#${n}` : '—';
    td.append(badge);
    return td;
  }

  function buildPlayerCell(username, isMe) {
    const td = el('td');
    const wrap = el('div', 'pf-lb-player');
    const nameEl = el('span', 'pf-lb-player-name', username || 'Pilot');
    wrap.append(nameEl);
    if (isMe) {
      wrap.append(el('span', 'pf-lb-you-badge', 'You'));
    }
    td.append(wrap);
    return td;
  }

  function renderTable({ columns, rows, buildRowCells }) {
    if (!bodyEl) return null;
    bodyEl.replaceChildren();

    const identity = getCurrentUserIdentity();
    const logged = isLoggedIn();
    let myRow = null;

    const wrap = el('div', 'pf-lb-table-wrap');
    const table = el('table', 'pf-lb-table');

    const thead = el('thead');
    const headRow = el('tr');
    for (const col of columns) {
      const th = el('th', col.className || '', col.label);
      th.scope = 'col';
      headRow.append(th);
    }
    thead.append(headRow);

    const tbody = el('tbody');
    rows.forEach((row, index) => {
      const rankNum = row.rank != null ? Number(row.rank) : index + 1;
      const normalized = { ...row, rank: rankNum };
      const isMe = logged && isCurrentUserRow(normalized, identity);
      if (isMe && !myRow) myRow = normalized;

      const tr = el('tr');
      if (isMe) tr.classList.add('pf-lb-row-me');
      const cells = buildRowCells(normalized, isMe);
      for (const td of cells) tr.append(td);
      tbody.append(tr);
    });

    table.append(thead, tbody);
    wrap.append(table);
    bodyEl.append(wrap);
    return myRow;
  }

  /* ------------------------------------------------------------------------
     Tab Loaders: Challenge / City, Global, Daily
     ------------------------------------------------------------------------ */

  function renderChallengeControls(subtitleText, playerCount) {
    if (!controlsEl) return;
    controlsEl.hidden = false;
    controlsEl.replaceChildren();

    const row = el('div', 'pf-lb-selector-row');
    const selectWrap = el('div', 'pf-lb-select-wrap');
    const select = el('select', 'pf-lb-select');
    select.setAttribute('aria-label', 'Choose a curated challenge or city board');

    // Group 1: 6 curated challenges
    const challengeGroup = document.createElement('optgroup');
    challengeGroup.label = 'Curated Challenges';
    for (const c of CURATED_CHALLENGES) {
      const opt = document.createElement('option');
      opt.value = `challenge:${c.slug}`;
      opt.textContent = `${c.cityName} · ${c.routeLabel}`;
      challengeGroup.append(opt);
    }
    select.append(challengeGroup);

    // Group 2: Prepared cities (5-round ranked)
    const cityEntries = getPreparedCityEntries();
    if (cityEntries.length) {
      const cityGroup = document.createElement('optgroup');
      cityGroup.label = '5-Round City Ranked';
      for (const city of cityEntries) {
        const opt = document.createElement('option');
        opt.value = `city:${city.slug}`;
        opt.textContent = city.isCurrent ? `${city.name} (Current City)` : city.name;
        cityGroup.append(opt);
      }
      select.append(cityGroup);
    }

    const desiredVal = `${state.boardMode}:${state.selectedSlug}`;
    const hasOption = Array.from(select.options).some((o) => o.value === desiredVal);
    if (!hasOption && state.boardMode === 'city' && state.selectedSlug) {
      const fallbackGroup = document.createElement('optgroup');
      fallbackGroup.label = 'City Ranked';
      const opt = document.createElement('option');
      opt.value = desiredVal;
      opt.textContent = state.selectedSlug;
      fallbackGroup.append(opt);
      select.append(fallbackGroup);
    }
    select.value = hasOption || state.boardMode === 'city' ? desiredVal : 'challenge:paris';

    select.addEventListener('change', () => {
      const val = select.value || '';
      const sepIdx = val.indexOf(':');
      if (sepIdx === -1) return;
      state.boardMode = val.slice(0, sepIdx);
      state.selectedSlug = val.slice(sepIdx + 1);
      void loadChallengeOrCityBoard();
    });

    const chevron = el('span', 'pf-lb-select-chevron');
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="m6 9 6 6 6-6"/>' +
      '</svg>';

    selectWrap.append(select, chevron);
    row.append(selectWrap);

    if (state.boardMode === 'challenge' && CURATED_BY_SLUG.has(state.selectedSlug)) {
      const activePinned = window.PathfindrPinnedChallenge?.active?.();
      const isAlreadyPlayingThis = activePinned && activePinned.slug === state.selectedSlug;
      const playBtn = el('button', 'pf-lb-btn primary', isAlreadyPlayingThis ? 'Retry' : 'Play');
      playBtn.type = 'button';
      playBtn.addEventListener('click', () => {
        const slug = state.selectedSlug;
        close();
        if (window.PathfindrPinnedChallenge?.startBySlug) {
          try {
            history.replaceState(null, '', `/game?c=${encodeURIComponent(slug)}`);
          } catch {}
          void window.PathfindrPinnedChallenge.startBySlug(slug);
        } else {
          window.location.href = `/game?c=${encodeURIComponent(slug)}`;
        }
      });
      row.append(playBtn);
    }

    controlsEl.append(row);

    if (subtitleText || playerCount != null) {
      const sub = el('div', 'pf-lb-subbar');
      sub.append(el('span', 'pf-lb-subbar-text', subtitleText || ''));
      if (playerCount != null) {
        const label = playerCount === 1 ? '1 player' : `${playerCount} players`;
        sub.append(el('span', 'pf-lb-count-pill', label));
      }
      controlsEl.append(sub);
    }
  }

  async function loadChallengeOrCityBoard() {
    const token = ++state.requestToken;
    const isChallenge = state.boardMode === 'challenge';
    const slug = state.selectedSlug || 'paris';
    const challengeMeta = CURATED_BY_SLUG.get(slug);

    renderChallengeControls(
      isChallenge
        ? challengeMeta?.routeLabel || 'Single-round precision route challenge'
        : '5-round city ranked · accuracy first, then time',
      null
    );
    renderSkeleton(6);
    renderFooter(null);

    try {
      const url = isChallenge
        ? `/api/ranked?action=challenge_board&slug=${encodeURIComponent(slug)}`
        : `/api/ranked?action=board&slug=${encodeURIComponent(slug)}`;
      const data = await fetchJson(url);
      if (token !== state.requestToken) return;

      const rows = Array.isArray(data.rows) ? data.rows : [];
      const subtitle = isChallenge
        ? challengeMeta?.routeLabel || data.routeLabel || 'Accuracy first · fastest time breaks ties'
        : data.rules || 'Accuracy first · time second · collectibles break ties';

      renderChallengeControls(subtitle, rows.length);

      if (!rows.length) {
        renderStateCard({
          title: isChallenge
            ? `No runs on ${challengeMeta?.cityName || slug} yet`
            : `No ranked runs for ${data.place || slug} yet`,
          description: isChallenge
            ? 'Be the first to set the benchmark accuracy on this street challenge.'
            : 'Sign in and complete 5 ranked rounds in this city to claim #1.',
          actionLabel: isChallenge ? 'Play This Challenge' : null,
          onAction: isChallenge
            ? () => {
                close();
                if (window.PathfindrPinnedChallenge?.startBySlug) {
                  void window.PathfindrPinnedChallenge.startBySlug(slug);
                } else {
                  window.location.href = `/game?c=${encodeURIComponent(slug)}`;
                }
              }
            : null,
        });
        renderFooter(null);
        return;
      }

      const myRow = isChallenge
        ? renderTable({
            columns: [
              { label: 'Rank', className: 'col-rank' },
              { label: 'Player', className: '' },
              { label: 'Acc', className: 'num col-acc' },
              { label: 'Dist', className: 'num col-dist' },
              { label: 'Time', className: 'num col-time' },
            ],
            rows,
            buildRowCells: (row, isMe) => [
              buildRankCell(row.rank),
              buildPlayerCell(row.username, isMe),
              el('td', 'num col-acc', formatAccuracy(row.accuracy, row.efficiency)),
              el('td', 'num col-dist col-muted', formatDistance(row)),
              el('td', 'num col-time col-muted', formatTime(row.elapsed_ms)),
            ],
          })
        : renderTable({
            columns: [
              { label: 'Rank', className: 'col-rank' },
              { label: 'Player', className: '' },
              { label: 'Acc', className: 'num col-acc' },
              { label: 'Time', className: 'num col-time' },
              { label: 'Tokens', className: 'num col-tokens' },
            ],
            rows,
            buildRowCells: (row, isMe) => [
              buildRankCell(row.rank),
              buildPlayerCell(row.username, isMe),
              el('td', 'num col-acc', formatAccuracy(row.accuracy, row.efficiency)),
              el('td', 'num col-time col-muted', formatTime(row.elapsed_ms)),
              el('td', 'num col-tokens col-muted', String(row.collectibles ?? 0)),
            ],
          });

      renderFooter(myRow);
    } catch (err) {
      if (token !== state.requestToken) return;
      renderStateCard({
        title: 'Unable to load rankings',
        description: err?.message || 'Please check your connection and try again.',
        actionLabel: 'Retry',
        onAction: () => void loadChallengeOrCityBoard(),
      });
      renderFooter(null);
    }
  }

  async function loadGlobalBoard() {
    const token = ++state.requestToken;

    controlsEl.hidden = false;
    controlsEl.replaceChildren();
    const sub = el('div', 'pf-lb-subbar');
    sub.style.marginTop = '0';
    sub.append(el('span', 'pf-lb-subbar-text', 'Cumulative standings across all cities & challenges'));
    controlsEl.append(sub);

    renderSkeleton(7);
    renderFooter(null);

    try {
      const data = await fetchJson('/api/ranked?action=global_board');
      if (token !== state.requestToken) return;

      const rows = Array.isArray(data.rows) ? data.rows : [];
      controlsEl.replaceChildren();
      const loadedSub = el('div', 'pf-lb-subbar');
      loadedSub.style.marginTop = '0';
      loadedSub.append(
        el('span', 'pf-lb-subbar-text', 'Cumulative standings across all cities & challenges'),
        el('span', 'pf-lb-count-pill', rows.length === 1 ? '1 player' : `${rows.length} players`)
      );
      controlsEl.append(loadedSub);

      if (!rows.length) {
        renderStateCard({
          title: 'Global standings are warming up',
          description: 'Complete ranked city runs or curated challenges while signed in to earn global points.',
        });
        renderFooter(null);
        return;
      }

      const myRow = renderTable({
        columns: [
          { label: 'Rank', className: 'col-rank' },
          { label: 'Player', className: '' },
          { label: 'Points', className: 'num col-points' },
          { label: 'Cities', className: 'num col-cities' },
          { label: 'Avg Acc', className: 'num col-acc' },
        ],
        rows,
        buildRowCells: (row, isMe) => [
          buildRankCell(row.rank),
          buildPlayerCell(row.username, isMe),
          el('td', 'num col-points', formatPoints(row)),
          el('td', 'num col-cities col-muted', formatCitiesCount(row)),
          el('td', 'num col-acc col-muted', formatAccuracy(row.avg_accuracy, row.avg_efficiency)),
        ],
      });

      renderFooter(myRow);
    } catch (err) {
      if (token !== state.requestToken) return;
      renderStateCard({
        title: 'Global standings unavailable',
        description: err?.message || 'Could not reach the leaderboard service right now.',
        actionLabel: 'Retry',
        onAction: () => void loadGlobalBoard(),
      });
      renderFooter(null);
    }
  }

  function renderDailyHero(dailyInfo, disabled = false) {
    if (!controlsEl) return;
    controlsEl.hidden = false;
    controlsEl.replaceChildren();

    const hero = el('div', 'pf-lb-daily-hero');
    const meta = el('div', 'pf-lb-daily-meta');
    const dateLabel = dailyInfo?.date ? `Daily · ${dailyInfo.date}` : "Today's Featured City";
    meta.append(
      el('span', 'pf-lb-daily-date', dateLabel),
      el('h3', 'pf-lb-daily-city', dailyInfo?.place?.name || 'Loading daily destination…'),
      el('p', 'pf-lb-daily-desc', '5-round ranked challenge · accuracy first, then time')
    );

    const playBtn = el('button', 'pf-lb-btn primary', "Play Today's Daily");
    playBtn.type = 'button';
    playBtn.disabled = disabled || !dailyInfo?.place?.slug;
    playBtn.addEventListener('click', () => {
      close();
      if (typeof window.PathfindrRanked?.daily === 'function') {
        void window.PathfindrRanked.daily();
      } else {
        window.showToast?.('Daily challenge is unavailable on this page.', 3000);
      }
    });

    hero.append(meta, playBtn);
    controlsEl.append(hero);
  }

  async function loadDailyBoard() {
    const token = ++state.requestToken;
    renderDailyHero(null, true);
    renderSkeleton(6);
    renderFooter(null);

    try {
      const dailyData = await fetchJson('/api/ranked?action=daily');
      if (token !== state.requestToken) return;

      const dailySlug = dailyData?.place?.slug;
      if (!dailySlug) {
        throw new Error('Daily destination unavailable');
      }

      renderDailyHero(dailyData, false);

      const boardData = await fetchJson(
        `/api/ranked?action=board&slug=${encodeURIComponent(dailySlug)}&daily=true`
      );
      if (token !== state.requestToken) return;

      const rows = Array.isArray(boardData.rows) ? boardData.rows : [];
      if (!rows.length) {
        renderStateCard({
          title: `No runs on ${dailyData.place.name} today`,
          description: 'Be the first to finish today’s 5-round daily challenge and set the pace.',
          actionLabel: "Play Today's Daily",
          onAction: () => {
            close();
            void window.PathfindrRanked?.daily?.();
          },
        });
        renderFooter(null);
        return;
      }

      const myRow = renderTable({
        columns: [
          { label: 'Rank', className: 'col-rank' },
          { label: 'Player', className: '' },
          { label: 'Acc', className: 'num col-acc' },
          { label: 'Time', className: 'num col-time' },
          { label: 'Tokens', className: 'num col-tokens' },
        ],
        rows,
        buildRowCells: (row, isMe) => [
          buildRankCell(row.rank),
          buildPlayerCell(row.username, isMe),
          el('td', 'num col-acc', formatAccuracy(row.accuracy, row.efficiency)),
          el('td', 'num col-time col-muted', formatTime(row.elapsed_ms)),
          el('td', 'num col-tokens col-muted', String(row.collectibles ?? 0)),
        ],
      });

      renderFooter(myRow);
    } catch (err) {
      if (token !== state.requestToken) return;
      renderDailyHero(null, true);
      renderStateCard({
        title: 'Daily leaderboard unavailable',
        description: err?.message || 'Today’s daily destination could not be loaded.',
        actionLabel: 'Retry',
        onAction: () => void loadDailyBoard(),
      });
      renderFooter(null);
    }
  }

  function syncTabSelection() {
    for (const t of TABS) {
      const btn = tabButtons[t.id];
      if (!btn) continue;
      const active = t.id === state.activeTab;
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
    }
    if (bodyEl) {
      bodyEl.setAttribute('aria-labelledby', `pf-lb-tab-${state.activeTab}`);
    }
  }

  function switchTab(tabId) {
    if (!TABS.some((t) => t.id === tabId)) return;
    state.activeTab = tabId;
    syncTabSelection();
    if (tabId === 'challenge') void loadChallengeOrCityBoard();
    else if (tabId === 'global') void loadGlobalBoard();
    else if (tabId === 'daily') void loadDailyBoard();
  }

  /* ------------------------------------------------------------------------
     Public Modal API: open / openChallenge / openGlobal / openDaily / close
     ------------------------------------------------------------------------ */

  function open(options = {}) {
    ensureModal();
    const opts = typeof options === 'string' ? { tab: options } : (options || {});

    const activePinned = window.PathfindrPinnedChallenge?.active?.();
    const currentCity = getCurrentCityEntry();

    if (opts.slug) {
      const slug = String(opts.slug).trim().toLowerCase();
      if (opts.mode === 'city') {
        state.boardMode = 'city';
        state.selectedSlug = slug;
      } else if (opts.mode === 'challenge' || CURATED_BY_SLUG.has(slug)) {
        state.boardMode = 'challenge';
        state.selectedSlug = slug;
      } else {
        state.boardMode = 'city';
        state.selectedSlug = slug;
      }
    } else if (activePinned?.slug) {
      state.boardMode = 'challenge';
      state.selectedSlug = activePinned.slug;
    } else if (opts.mode === 'city' && currentCity?.slug) {
      state.boardMode = 'city';
      state.selectedSlug = currentCity.slug;
    } else if (currentCity?.slug && !CURATED_BY_SLUG.has(state.selectedSlug)) {
      state.boardMode = 'city';
      state.selectedSlug = currentCity.slug;
    } else if (!state.selectedSlug) {
      state.boardMode = 'challenge';
      state.selectedSlug = 'paris';
    }

    const nextTab = opts.tab && TABS.some((t) => t.id === opts.tab) ? opts.tab : 'challenge';

    if (!state.isOpen) {
      state.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      state.isOpen = true;
      modalEl.hidden = false;
      document.addEventListener('keydown', handleKeyDown, true);
      requestAnimationFrame(() => {
        if (modalEl && state.isOpen) modalEl.classList.add('is-open');
      });
    }

    switchTab(nextTab);
    requestAnimationFrame(() => {
      tabButtons[state.activeTab]?.focus?.({ preventScroll: true });
    });
  }

  function openChallenge(slug) {
    const activePinned = window.PathfindrPinnedChallenge?.active?.();
    const targetSlug = slug || activePinned?.slug || 'paris';
    open({ tab: 'challenge', mode: 'challenge', slug: targetSlug });
  }

  function openGlobal() {
    open({ tab: 'global' });
  }

  function openDaily() {
    open({ tab: 'daily' });
  }

  function close() {
    if (!state.isOpen || !modalEl) return;
    state.isOpen = false;
    state.requestToken++;
    modalEl.classList.remove('is-open');
    document.removeEventListener('keydown', handleKeyDown, true);

    const ref = modalEl;
    setTimeout(() => {
      if (!state.isOpen && ref) {
        ref.hidden = true;
      }
    }, 180);

    const prev = state.previousFocus;
    state.previousFocus = null;
    if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
      try {
        prev.focus({ preventScroll: true });
      } catch {}
    }
  }

  /* ------------------------------------------------------------------------
     Challenge Submission Helper
     ------------------------------------------------------------------------ */

  async function submitChallenge({ slug, route, elapsedMs } = {}) {
    try {
      if (!slug || !isLoggedIn()) return null;
      const auth = getAuth();
      if (!auth?.client?.auth?.getSession) return null;

      const { data } = await auth.client.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) return null;

      const result = await fetchJson('/api/ranked', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'challenge_submit',
          slug,
          route,
          elapsedMs,
        }),
        timeoutMs: 20000,
      });
      return result;
    } catch (err) {
      console.warn('[Leaderboard] Challenge submission skipped:', err?.message || err);
      return null;
    }
  }

  /* ------------------------------------------------------------------------
     Compact Inline Rank Widget (for post-round Pinned Challenge card)
     ------------------------------------------------------------------------ */

  function computeProjectedPlacement(rows, myAccuracy, elapsedMs, logged, identity, reportedTotal) {
    const safeRows = Array.isArray(rows) ? rows : [];
    const totalFromApi = Number(reportedTotal);

    if (logged) {
      const existingIdx = safeRows.findIndex((r) => isCurrentUserRow(r, identity));
      if (existingIdx !== -1) {
        const existing = safeRows[existingIdx];
        const existingAcc = Number(existing.accuracy ?? 0);
        if (existingAcc >= myAccuracy) {
          const rank = existing.rank != null ? Number(existing.rank) : existingIdx + 1;
          const total = Number.isFinite(totalFromApi) && totalFromApi >= safeRows.length
            ? totalFromApi
            : safeRows.length;
          return { rank, total: Math.max(rank, total) };
        }
      }
    }

    const otherRows = logged
      ? safeRows.filter((r) => !isCurrentUserRow(r, identity))
      : safeRows;
    const hadOwnRow = otherRows.length !== safeRows.length;

    let betterCount = 0;
    for (const r of otherRows) {
      const rAcc = Number(r.accuracy ?? 0);
      if (rAcc > myAccuracy) {
        betterCount++;
      } else if (
        rAcc === myAccuracy &&
        elapsedMs > 0 &&
        Number(r.elapsed_ms) > 0 &&
        Number(r.elapsed_ms) < elapsedMs
      ) {
        betterCount++;
      }
    }

    const rank = betterCount + 1;
    const baseTotal =
      Number.isFinite(totalFromApi) && totalFromApi >= safeRows.length
        ? totalFromApi - (hadOwnRow ? 1 : 0)
        : otherRows.length;
    const total = Math.max(rank, baseTotal + 1);
    return { rank, total };
  }

  async function renderInlineRank(
    containerEl,
    { slug, efficiency, userDistance, optimalDistance, elapsedMs } = {}
  ) {
    const target =
      typeof containerEl === 'string' ? document.querySelector(containerEl) : containerEl;
    if (!target || !(target instanceof HTMLElement) || !slug) return null;

    const renderToken = String(++inlineTokenCounter);
    target.dataset.pfRankToken = renderToken;

    // Immediate sleek loading placeholder
    const shell = el('div', 'pf-inline-rank');
    shell.append(el('div', 'pf-inline-rank-loading'));
    target.replaceChildren(shell);

    const logged = isLoggedIn();
    const identity = getCurrentUserIdentity();
    const myAccuracy = Math.max(0, Math.min(1000000, Math.round(Number(efficiency || 0) * 10000)));
    const elapsed = Number(elapsedMs) > 0 ? Number(elapsedMs) : 0;

    try {
      const data = await fetchJson(`/api/ranked?action=challenge_board&slug=${encodeURIComponent(slug)}`);
      if (target.dataset.pfRankToken !== renderToken) return null;

      const rows = Array.isArray(data.rows) ? data.rows : [];
      const { rank, total } = computeProjectedPlacement(
        rows,
        myAccuracy,
        elapsed,
        logged,
        identity,
        data.total
      );
      const isRecord = rank === 1;

      const widget = el('div', isRecord ? 'pf-inline-rank is-record' : 'pf-inline-rank');
      const info = el('div', 'pf-inline-rank-info');
      const pill = el('span', 'pf-inline-rank-pill', `#${rank}`);

      const copy = el('div', 'pf-inline-rank-copy');
      if (logged) {
        copy.textContent = isRecord
          ? total > 1
            ? `Ranked #1 of ${total} — New record!`
            : 'Ranked #1 — New record!'
          : `Ranked #${rank} of ${total}`;
      } else {
        const headline = isRecord
          ? total > 1
            ? `You'd place #1 of ${total} — New record!`
            : "You'd place #1 — New record!"
          : `You'd place #${rank} of ${total}`;
        copy.append(
          document.createTextNode(headline),
          el('span', 'pf-inline-rank-sub', 'Sign in to claim your rank')
        );
      }

      info.append(pill, copy);

      const actions = el('div', 'pf-inline-rank-actions');
      if (logged) {
        const viewBtn = el('button', 'pf-lb-btn compact primary', 'View Leaderboard');
        viewBtn.type = 'button';
        viewBtn.addEventListener('click', () => openChallenge(slug));
        actions.append(viewBtn);
      } else {
        const claimBtn = el('button', 'pf-lb-btn compact primary', 'Sign in & Claim');
        claimBtn.type = 'button';
        claimBtn.addEventListener('click', () => {
          getAuth()?.showAuthModal?.('signup');
        });
        const boardBtn = el('button', 'pf-lb-btn compact', 'View Board');
        boardBtn.type = 'button';
        boardBtn.addEventListener('click', () => openChallenge(slug));
        actions.append(claimBtn, boardBtn);
      }

      widget.append(info, actions);
      target.replaceChildren(widget);
      return { rank, total, isRecord, logged };
    } catch {
      if (target.dataset.pfRankToken !== renderToken) return null;

      // Graceful offline/error fallback
      const fallback = el('div', 'pf-inline-rank');
      const info = el('div', 'pf-inline-rank-info');
      info.append(
        el('div', 'pf-inline-rank-copy', logged ? 'Challenge standings' : 'Sign in to claim your rank')
      );
      const actions = el('div', 'pf-inline-rank-actions');
      if (!logged) {
        const signInBtn = el('button', 'pf-lb-btn compact primary', 'Sign in & Claim');
        signInBtn.type = 'button';
        signInBtn.addEventListener('click', () => getAuth()?.showAuthModal?.('signup'));
        actions.append(signInBtn);
      }
      const viewBtn = el('button', 'pf-lb-btn compact', 'View Leaderboard');
      viewBtn.type = 'button';
      viewBtn.addEventListener('click', () => openChallenge(slug));
      actions.append(viewBtn);

      fallback.append(info, actions);
      target.replaceChildren(fallback);
      return null;
    }
  }

  /* ------------------------------------------------------------------------
     Smooth Integration with Existing Lobby / HUD / Ranked Entry Points
     ------------------------------------------------------------------------ */

  function openFromRankedBoard(daily = false) {
    if (daily) {
      openDaily();
      return;
    }
    const activePinned = window.PathfindrPinnedChallenge?.active?.();
    if (activePinned?.slug) {
      openChallenge(activePinned.slug);
      return;
    }
    const currentCity = getCurrentCityEntry();
    if (currentCity?.slug) {
      open({ tab: 'challenge', mode: 'city', slug: currentCity.slug });
      return;
    }
    openChallenge('paris');
  }

  function wireEntryPoints() {
    // 1. Replace window.PathfindrRanked.board smoothly
    if (window.PathfindrRanked) {
      window.PathfindrRanked.board = (daily = false) => openFromRankedBoard(Boolean(daily));
    }

    // 2. Wire #city-rankings-btn inside #mobile-options-sheet (created by ranked-play.js)
    const cityRankBtn = document.getElementById('city-rankings-btn');
    if (cityRankBtn && !cityRankBtn.dataset.pfLbWired) {
      cityRankBtn.dataset.pfLbWired = '1';
      cityRankBtn.onclick = (e) => {
        e.preventDefault();
        const sheet = document.getElementById('mobile-options-sheet');
        if (sheet && typeof sheet.close === 'function' && sheet.open) {
          sheet.close();
        }
        openFromRankedBoard(false);
      };
    }

    // 3. Wire #leaderboard-btn if present in Lobby / HUD
    const lbBtn = document.getElementById('leaderboard-btn');
    if (lbBtn && !lbBtn.dataset.pfLbWired) {
      lbBtn.dataset.pfLbWired = '1';
      lbBtn.addEventListener('click', (e) => {
        e.preventDefault();
        open();
      });
    }
  }

  // Delegated fallback in case #leaderboard-btn is injected dynamically later
  document.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('#leaderboard-btn');
    if (btn && !btn.dataset.pfLbWired) {
      e.preventDefault();
      open();
    }
  });

  function initWiring() {
    wireEntryPoints();
    // Run a tick later so we also hook buttons added by ranked-play.js's setTimeout(..., 0)
    setTimeout(wireEntryPoints, 40);

    const auth = getAuth();
    if (auth && Array.isArray(auth.listeners)) {
      auth.listeners.push(() => {
        if (state.isOpen) {
          switchTab(state.activeTab);
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWiring, { once: true });
  } else {
    initWiring();
  }

  window.PathfindrLeaderboard = {
    open,
    openChallenge,
    openGlobal,
    openDaily,
    close,
    submitChallenge,
    renderInlineRank,
  };
})();
