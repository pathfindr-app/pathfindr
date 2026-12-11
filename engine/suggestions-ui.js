/* Community Suggestion & Upvote Board UI for Pathfindr (Cities, Route Challenges, Features, Bugs). */
(() => {
  'use strict';

  const CLIENT_ID_KEY = 'pathfindr_client_id_v1';
  const CATEGORIES = [
    { id: 'city', label: 'City Request', placeholder: 'e.g. Chicago, IL or Kyoto, Japan' },
    { id: 'route', label: 'Route Challenge', placeholder: 'e.g. Union Station → Navy Pier' },
    { id: 'feature', label: 'Feature Idea', placeholder: 'e.g. Street names on hover, co-op mode' },
    { id: 'bug', label: 'Bug Report', placeholder: 'e.g. Road disconnected near bridge' },
  ];

  const state = {
    open: false,
    tab: 'submit', // 'submit' | 'board'
    category: 'city',
    filter: 'all',
    sort: 'top',
    items: [],
    loading: false,
    isAdmin: false,
    prefillCity: '',
  };

  let overlay = null;
  let bodyEl = null;
  let tabSubmitBtn = null;
  let tabBoardBtn = null;

  function getClientId() {
    try {
      let id = localStorage.getItem(CLIENT_ID_KEY);
      if (!id) {
        id = (crypto?.randomUUID?.() || (Math.random().toString(36).slice(2) + Date.now().toString(36)));
        localStorage.setItem(CLIENT_ID_KEY, id);
      }
      return id;
    } catch {
      return 'anon';
    }
  }

  async function authHeaders() {
    const headers = { 'Content-Type': 'application/json', 'X-Client-Id': getClientId() };
    try {
      const auth = window.PathfindrAuth;
      if (auth?.client?.auth?.getSession) {
        const { data } = await auth.client.auth.getSession();
        if (data?.session?.access_token) {
          headers.Authorization = 'Bearer ' + data.session.access_token;
        }
      }
    } catch {}
    return headers;
  }

  function trackEvent(name, props) {
    try {
      if (typeof window.va === 'function') window.va('event', { name, data: props || {} });
    } catch {}
  }

  function ensureDOM() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'pf-suggestions-overlay';
    overlay.hidden = true;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    const dialog = document.createElement('div');
    dialog.className = 'pf-sug-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', 'Community Suggestions');

    const header = document.createElement('div');
    header.className = 'pf-sug-header';
    const hText = document.createElement('div');
    const kicker = document.createElement('span');
    kicker.className = 'pf-sug-kicker';
    kicker.textContent = 'Community Roadmap';
    const title = document.createElement('h2');
    title.className = 'pf-sug-title';
    title.textContent = 'Suggest a City, Route, or Feature';
    hText.append(kicker, title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pf-sug-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Close suggestions');
    closeBtn.addEventListener('click', close);
    header.append(hText, closeBtn);

    const tabs = document.createElement('div');
    tabs.className = 'pf-sug-tabs';
    tabSubmitBtn = document.createElement('button');
    tabSubmitBtn.type = 'button';
    tabSubmitBtn.className = 'pf-sug-tab';
    tabSubmitBtn.textContent = '+ Suggest';
    tabSubmitBtn.addEventListener('click', () => {
      state.tab = 'submit';
      render();
    });

    tabBoardBtn = document.createElement('button');
    tabBoardBtn.type = 'button';
    tabBoardBtn.className = 'pf-sug-tab';
    tabBoardBtn.textContent = '▲ Community Requests';
    tabBoardBtn.addEventListener('click', () => {
      state.tab = 'board';
      render();
      void fetchBoard();
    });
    tabs.append(tabSubmitBtn, tabBoardBtn);

    bodyEl = document.createElement('div');
    bodyEl.className = 'pf-sug-body';

    dialog.append(header, tabs, bodyEl);
    overlay.append(dialog);
    document.body.append(overlay);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.open) close();
    });
  }

  function formatRelDate(iso) {
    try {
      const diff = Date.now() - new Date(iso).getTime();
      const mins = Math.max(1, Math.floor(diff / 60000));
      if (mins < 60) return `${mins}m ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs}h ago`;
      const days = Math.floor(hrs / 24);
      return `${days}d ago`;
    } catch {
      return '';
    }
  }

  async function fetchBoard() {
    state.loading = true;
    render();
    try {
      const headers = await authHeaders();
      const qs = new URLSearchParams({
        category: state.filter,
        sort: state.sort,
        limit: '50',
      });
      const r = await fetch('/api/suggestions?' + qs.toString(), { headers });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || 'Could not load suggestions');
      state.items = Array.isArray(d.items) ? d.items : [];
      state.isAdmin = Boolean(d.isAdmin);
    } catch (e) {
      state.items = [];
      console.warn('[Suggestions] load error:', e);
    } finally {
      state.loading = false;
      render();
    }
  }

  async function toggleUpvote(item) {
    try {
      const headers = await authHeaders();
      const r = await fetch('/api/suggestions', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'upvote', id: item.id, clientId: getClientId() }),
      });
      const d = await r.json();
      if (!r.ok) return;
      item.upvotes = d.upvotes;
      item.voted = d.voted;
      render();
    } catch {}
  }

  async function updateStatus(item, nextStatus) {
    try {
      const headers = await authHeaders();
      const r = await fetch('/api/suggestions', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'status', id: item.id, status: nextStatus }),
      });
      if (r.ok) {
        item.status = nextStatus;
        if (nextStatus === 'archived') {
          state.items = state.items.filter((x) => x.id !== item.id);
        }
        render();
      }
    } catch {}
  }

  function renderSubmitForm() {
    const form = document.createElement('form');
    form.style.display = 'flex';
    form.style.flexDirection = 'column';
    form.style.gap = '12px';

    const catRow = document.createElement('div');
    catRow.className = 'pf-sug-cats';
    for (const c of CATEGORIES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pf-sug-cat' + (state.category === c.id ? ' active' : '');
      b.textContent = c.label;
      b.addEventListener('click', () => {
        state.category = c.id;
        render();
      });
      catRow.append(b);
    }
    form.append(catRow);

    const activeCat = CATEGORIES.find((c) => c.id === state.category) || CATEGORIES[0];

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pf-sug-field';
    const titleLbl = document.createElement('label');
    titleLbl.textContent =
      state.category === 'city'
        ? 'Which city or neighborhood should we add?'
        : state.category === 'route'
        ? 'Route name (Start → Finish)'
        : state.category === 'bug'
        ? 'What went wrong?'
        : 'What should we build next?';
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'pf-sug-input';
    titleInput.required = true;
    titleInput.maxLength = 120;
    titleInput.placeholder = activeCat.placeholder;
    titleWrap.append(titleLbl, titleInput);
    form.append(titleWrap);

    const detailsWrap = document.createElement('div');
    detailsWrap.className = 'pf-sug-field';
    const detailsLbl = document.createElement('label');
    detailsLbl.textContent =
      state.category === 'route'
        ? 'Why is this route tricky / fun? (optional)'
        : 'Details or context (optional)';
    const detailsInput = document.createElement('textarea');
    detailsInput.className = 'pf-sug-textarea';
    detailsInput.maxLength = 600;
    detailsInput.placeholder =
      state.category === 'route'
        ? 'e.g. Everyone takes the avenue, but the side street shortcut saves 250 m!'
        : 'Any landmarks, links, or ideas…';
    detailsWrap.append(detailsLbl, detailsInput);
    form.append(detailsWrap);

    const metaRow = document.createElement('div');
    metaRow.className = 'pf-sug-row';

    const cityWrap = document.createElement('div');
    cityWrap.className = 'pf-sug-field';
    const cityLbl = document.createElement('label');
    cityLbl.textContent = 'City / Location (optional)';
    const cityInput = document.createElement('input');
    cityInput.type = 'text';
    cityInput.className = 'pf-sug-input';
    cityInput.maxLength = 100;
    cityInput.value = state.prefillCity || window.GameState?.currentCity?.name || '';
    cityInput.placeholder = 'e.g. Paris, Austin, Tokyo';
    cityWrap.append(cityLbl, cityInput);

    const handleWrap = document.createElement('div');
    handleWrap.className = 'pf-sug-field';
    const handleLbl = document.createElement('label');
    handleLbl.textContent = 'Reddit handle / name (optional)';
    const handleInput = document.createElement('input');
    handleInput.type = 'text';
    handleInput.className = 'pf-sug-input';
    handleInput.maxLength = 60;
    handleInput.value = window.PathfindrAuth?.currentProfile?.username || '';
    handleInput.placeholder = 'u/yourname (for shoutouts)';
    handleWrap.append(handleLbl, handleInput);

    metaRow.append(cityWrap, handleWrap);
    form.append(metaRow);

    // Honeypot
    const hpInput = document.createElement('input');
    hpInput.type = 'text';
    hpInput.className = 'pf-sug-hp';
    hpInput.tabIndex = -1;
    hpInput.autocomplete = 'off';
    form.append(hpInput);

    const msg = document.createElement('div');
    msg.className = 'pf-sug-msg';

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'pf-sug-submit';
    submitBtn.textContent = 'Submit to Community Board';

    form.append(msg, submitBtn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const titleVal = titleInput.value.trim();
      if (titleVal.length < 2) {
        msg.className = 'pf-sug-msg';
        msg.textContent = 'Please enter at least 2 characters.';
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting…';
      msg.textContent = '';

      try {
        const headers = await authHeaders();
        const r = await fetch('/api/suggestions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'submit',
            category: state.category,
            title: titleVal,
            details: detailsInput.value.trim(),
            city_name: cityInput.value.trim(),
            author_handle: handleInput.value.trim(),
            hp: hpInput.value,
            clientId: getClientId(),
          }),
        });
        const d = await r.json();
        if (!r.ok) throw Error(d.error || 'Could not submit suggestion.');
        trackEvent('suggestion_submitted', { category: state.category });
        window.showToast?.('Suggestion posted! Thanks for helping shape Pathfindr.', 3200);
        state.tab = 'board';
        state.filter = 'all';
        state.sort = 'new';
        render();
        void fetchBoard();
      } catch (err) {
        msg.className = 'pf-sug-msg';
        msg.textContent = err.message || 'Could not submit right now.';
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit to Community Board';
      }
    });

    bodyEl.append(form);
  }

  function renderBoard() {
    const filters = document.createElement('div');
    filters.className = 'pf-sug-filters';

    const catGroup = document.createElement('div');
    catGroup.className = 'pf-sug-cats';
    for (const [id, label] of [
      ['all', 'All'],
      ['city', 'Cities'],
      ['route', 'Routes'],
      ['feature', 'Features'],
      ['bug', 'Bugs'],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pf-sug-cat' + (state.filter === id ? ' active' : '');
      b.textContent = label;
      b.addEventListener('click', () => {
        state.filter = id;
        void fetchBoard();
      });
      catGroup.append(b);
    }

    const sortGroup = document.createElement('div');
    sortGroup.className = 'pf-sug-cats';
    for (const [id, label] of [
      ['top', 'Top'],
      ['new', 'Newest'],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pf-sug-cat' + (state.sort === id ? ' active' : '');
      b.textContent = label;
      b.addEventListener('click', () => {
        state.sort = id;
        void fetchBoard();
      });
      sortGroup.append(b);
    }
    filters.append(catGroup, sortGroup);
    bodyEl.append(filters);

    if (state.loading) {
      const loading = document.createElement('div');
      loading.className = 'pf-sug-empty';
      loading.textContent = 'Loading community requests…';
      bodyEl.append(loading);
      return;
    }

    if (!state.items.length) {
      const empty = document.createElement('div');
      empty.className = 'pf-sug-empty';
      empty.textContent = 'No requests here yet — be the first to suggest a city, route, or feature!';
      bodyEl.append(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'pf-sug-list';

    for (const item of state.items) {
      const card = document.createElement('div');
      card.className = 'pf-sug-card';

      const voteBtn = document.createElement('button');
      voteBtn.type = 'button';
      voteBtn.className = 'pf-sug-vote' + (item.voted ? ' voted' : '');
      voteBtn.innerHTML = `<span>▲</span><span>${item.upvotes || 0}</span>`;
      voteBtn.setAttribute('aria-label', `Upvote ${item.title}`);
      voteBtn.addEventListener('click', () => void toggleUpvote(item));

      const main = document.createElement('div');
      main.className = 'pf-sug-card-main';

      const meta = document.createElement('div');
      meta.className = 'pf-sug-card-meta';
      const catBadge = document.createElement('span');
      catBadge.className = `pf-sug-badge cat-${item.category}`;
      catBadge.textContent = item.category;
      meta.append(catBadge);

      if (item.status && item.status !== 'open') {
        const stBadge = document.createElement('span');
        stBadge.className = `pf-sug-badge st-${item.status}`;
        stBadge.textContent = item.status;
        meta.append(stBadge);
      }

      const h = document.createElement('h3');
      h.className = 'pf-sug-card-title';
      h.textContent = item.title;
      main.append(meta, h);

      if (item.details) {
        const p = document.createElement('p');
        p.className = 'pf-sug-card-details';
        p.textContent = item.details;
        main.append(p);
      }

      const foot = document.createElement('div');
      foot.className = 'pf-sug-card-foot';
      const bits = [];
      if (item.city_name) bits.push(`📍 ${item.city_name}`);
      if (item.author_handle) bits.push(`by ${item.author_handle}`);
      if (item.created_at) bits.push(formatRelDate(item.created_at));
      foot.textContent = bits.join(' · ');

      if (state.isAdmin) {
        const sel = document.createElement('select');
        sel.style.cssText = 'margin-left:auto;background:#101524;color:#d6e4ff;border:1px solid rgba(255,255,255,0.2);border-radius:6px;font-size:11px;padding:2px 6px;';
        for (const st of ['open', 'planned', 'shipped', 'archived']) {
          const opt = document.createElement('option');
          opt.value = st;
          opt.textContent = st;
          opt.selected = item.status === st;
          sel.append(opt);
        }
        sel.addEventListener('change', () => void updateStatus(item, sel.value));
        foot.append(sel);
      }

      main.append(foot);
      card.append(voteBtn, main);
      list.append(card);
    }

    bodyEl.append(list);
  }

  function render() {
    ensureDOM();
    overlay.hidden = !state.open;
    if (!state.open) return;

    tabSubmitBtn.classList.toggle('active', state.tab === 'submit');
    tabBoardBtn.classList.toggle('active', state.tab === 'board');

    bodyEl.replaceChildren();
    if (state.tab === 'submit') renderSubmitForm();
    else renderBoard();
  }

  function open({ tab = 'submit', category = 'city', city = '' } = {}) {
    state.open = true;
    state.tab = tab;
    if (CATEGORIES.some((c) => c.id === category)) state.category = category;
    state.prefillCity = city || '';
    render();
    if (tab === 'board') void fetchBoard();
  }

  function close() {
    state.open = false;
    render();
  }

  function injectEntryPoints() {
    // 1. Add "Suggest" button next to Lobby #leaderboard-btn
    const lbBtn = document.getElementById('leaderboard-btn');
    if (lbBtn && !document.getElementById('community-suggest-btn')) {
      const btn = document.createElement('button');
      btn.id = 'community-suggest-btn';
      btn.type = 'button';
      btn.className = lbBtn.className || 'lobby-secondary-btn';
      btn.textContent = 'Suggest';
      btn.title = 'Suggest a city, route challenge, or feature';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        open({ tab: 'submit', category: 'city' });
      });
      lbBtn.insertAdjacentElement('afterend', btn);
      if (!document.getElementById('lobby-prints-btn')) {
        const printsLink = document.createElement('a');
        printsLink.id = 'lobby-prints-btn';
        printsLink.href = '/prints/';
        printsLink.className = lbBtn.className || 'lobby-secondary-btn';
        printsLink.style.textDecoration = 'none';
        printsLink.textContent = 'Wall Prints';
        printsLink.title = 'Explore museum-grade custom island & map prints';
        printsLink.addEventListener('click', () => {
          try { window.va?.('event', { name: 'game_to_prints_click', data: { source: 'lobby' } }); } catch {}
        });
        btn.insertAdjacentElement('afterend', printsLink);
      }
    }

    // 2. Add "Suggest a City / Idea" button inside #mobile-options-sheet menu
    const sheet = document.getElementById('mobile-options-sheet');
    if (sheet && !document.getElementById('menu-suggest-btn')) {
      const target = sheet.querySelector('#city-rankings-btn') || sheet.querySelector('.sheet-actions, .options-list, button');
      if (target && target.parentElement) {
        const btn = document.createElement('button');
        btn.id = 'menu-suggest-btn';
        btn.type = 'button';
        btn.className = target.className || '';
        btn.textContent = 'Suggest a City / Idea';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          if (typeof sheet.close === 'function' && sheet.open) sheet.close();
          open({ tab: 'submit', category: 'city' });
        });
        target.insertAdjacentElement('afterend', btn);
      }
    }
  }

  function init() {
    ensureDOM();
    injectEntryPoints();
    setTimeout(injectEntryPoints, 120);
    setTimeout(injectEntryPoints, 800);
  }

  window.PathfindrSuggestions = { open, close };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
