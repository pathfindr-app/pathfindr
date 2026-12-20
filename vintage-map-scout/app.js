/* ==========================================================================
   Pathfindr Vintage Public-Domain Map Scout — Dashboard Controller
   ========================================================================== */

(function () {
  "use strict";

  const QUEUE_STORAGE_KEY = "pathfindr_vintage_map_queue_v1";

  const state = {
    catalog: null,
    scope: "us", // us | hawaii | world | all
    selectedState: null, // 2-letter code or null
    selectedIsland: "all",
    selectedWorldGroup: "all",
    category: "all",
    era: "all",
    source: "all",
    sort: "curated",
    query: "",
    queue: loadQueue(),
    toastTimer: null,
    activeModalMap: null,
  };

  // DOM References
  const el = {
    statTotal: document.getElementById("statTotal"),
    statStates: document.getElementById("statStates"),
    statHawaii: document.getElementById("statHawaii"),
    statWorld: document.getElementById("statWorld"),
    tabCountUs: document.getElementById("tabCountUs"),
    tabCountHawaii: document.getElementById("tabCountHawaii"),
    tabCountWorld: document.getElementById("tabCountWorld"),
    tabCountAll: document.getElementById("tabCountAll"),
    usTileMapSection: document.getElementById("usTileMapSection"),
    usTileMap: document.getElementById("usTileMap"),
    clearStateBtn: document.getElementById("clearStateBtn"),
    selectedStateBanner: document.getElementById("selectedStateBanner"),
    bannerStateCode: document.getElementById("bannerStateCode"),
    bannerStateName: document.getElementById("bannerStateName"),
    bannerStateMeta: document.getElementById("bannerStateMeta"),
    bannerStateLinks: document.getElementById("bannerStateLinks"),
    hawaiiInfoSection: document.getElementById("hawaiiInfoSection"),
    islandQuickChips: document.getElementById("islandQuickChips"),
    worldInfoSection: document.getElementById("worldInfoSection"),
    worldGroupChips: document.getElementById("worldGroupChips"),
    searchInput: document.getElementById("searchInput"),
    categoryPills: document.getElementById("categoryPills"),
    eraPills: document.getElementById("eraPills"),
    sourceSelect: document.getElementById("sourceSelect"),
    sortSelect: document.getElementById("sortSelect"),
    resultsCountText: document.getElementById("resultsCountText"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    cardsGrid: document.getElementById("cardsGrid"),
    emptyState: document.getElementById("emptyState"),
    emptyResetBtn: document.getElementById("emptyResetBtn"),
    catalogTimestamp: document.getElementById("catalogTimestamp"),
    // Modal
    plateModal: document.getElementById("plateModal"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    modalImg: document.getElementById("modalImg"),
    modalThumbNote: document.getElementById("modalThumbNote"),
    modalBadges: document.getElementById("modalBadges"),
    modalTitle: document.getElementById("modalTitle"),
    modalMetaList: document.getElementById("modalMetaList"),
    modalPrimaryActions: document.getElementById("modalPrimaryActions"),
    modalColabCode: document.getElementById("modalColabCode"),
    modalCopyColabBtn: document.getElementById("modalCopyColabBtn"),
    // Queue Drawer
    openQueueBtn: document.getElementById("openQueueBtn"),
    closeQueueBtn: document.getElementById("closeQueueBtn"),
    queueBackdrop: document.getElementById("queueBackdrop"),
    queueDrawer: document.getElementById("queueDrawer"),
    queueCountBadge: document.getElementById("queueCountBadge"),
    drawerCountBadge: document.getElementById("drawerCountBadge"),
    queueList: document.getElementById("queueList"),
    exportQueueBtn: document.getElementById("exportQueueBtn"),
    copyQueueBtn: document.getElementById("copyQueueBtn"),
    clearQueueBtn: document.getElementById("clearQueueBtn"),
    toast: document.getElementById("toast"),
  };

  function loadQueue() {
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveQueue() {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(state.queue));
    } catch {
      // Ignore storage quota issues
    }
    updateQueueBadges();
  }

  function isQueued(mapId) {
    return state.queue.some((item) => item.id === mapId);
  }

  function toggleQueue(mapObj) {
    const idx = state.queue.findIndex((item) => item.id === mapObj.id);
    if (idx >= 0) {
      state.queue.splice(idx, 1);
      saveQueue();
      showToast(`Removed "${truncate(mapObj.title, 42)}" from Approval Queue`);
    } else {
      state.queue.unshift({
        id: mapObj.id,
        title: mapObj.title,
        year: mapObj.year,
        region: mapObj.region,
        source: mapObj.source,
        map_type: mapObj.map_type,
        pd_basis: mapObj.pd_basis,
        item_url: mapObj.item_url,
        download_url: mapObj.download_url,
        thumbnail_url: mapObj.thumbnail_url,
        approved_at: new Date().toISOString(),
        notes: "",
        colab_config: mapObj.colab_config,
      });
      saveQueue();
      showToast(`Approved & queued "${truncate(mapObj.title, 42)}"`);
    }
    renderCards();
    renderQueueDrawer();
  }

  function updateQueueBadges() {
    const n = state.queue.length;
    el.queueCountBadge.textContent = String(n);
    el.drawerCountBadge.textContent = String(n);
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2800);
  }

  function truncate(str, max) {
    if (!str) return "";
    return str.length > max ? str.slice(0, max - 1) + "…" : str;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function copyToClipboard(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label || "Copied to clipboard");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showToast(label || "Copied to clipboard");
    }
  }

  function formatColabSnippet(mapObj) {
    const cfg = mapObj.colab_config || {};
    const editionId = cfg.edition_id || mapObj.id.replace(/-/g, "_");
    const wrapped = { [editionId]: cfg };
    return JSON.stringify(wrapped, null, 2);
  }

  function buildQueueExportPayload() {
    const editions = {};
    for (const item of state.queue) {
      const cfg = item.colab_config || {};
      const key = cfg.edition_id || item.id.replace(/-/g, "_");
      editions[key] = cfg;
    }
    return {
      exported_at: new Date().toISOString(),
      source: "Pathfindr Vintage Public-Domain Map Scout",
      approved_count: state.queue.length,
      approved_maps: state.queue.map((item) => ({
        id: item.id,
        title: item.title,
        year: item.year,
        region: item.region,
        source: item.source,
        map_type: item.map_type,
        pd_basis: item.pd_basis,
        item_url: item.item_url,
        download_url: item.download_url,
        approved_at: item.approved_at,
        notes: item.notes || "",
      })),
      colab_l4_editions: editions,
    };
  }

  function downloadJsonFile(filename, dataObj) {
    const blob = new Blob([JSON.stringify(dataObj, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ---------- Rendering: US 50-State Tile Map ---------- */
  function renderUsTileMap() {
    if (!state.catalog) return;
    const states = state.catalog.states || [];
    el.usTileMap.innerHTML = states
      .map((st) => {
        const selected = state.selectedState === st.code;
        return `
          <button
            type="button"
            class="state-tile${selected ? " is-selected" : ""}"
            data-state="${escapeHtml(st.code)}"
            style="grid-row: ${st.row + 1}; grid-column: ${st.col + 1};"
            title="${escapeHtml(st.name)} (${st.map_count} verified plates)"
            aria-pressed="${selected ? "true" : "false"}"
          >
            <span class="state-tile-code">${escapeHtml(st.code)}</span>
            <span class="state-tile-count">${st.map_count}</span>
          </button>
        `;
      })
      .join("");

    el.clearStateBtn.hidden = !state.selectedState;

    if (state.selectedState) {
      const st = states.find((s) => s.code === state.selectedState);
      if (st) {
        el.selectedStateBanner.hidden = false;
        el.bannerStateCode.textContent = st.code;
        el.bannerStateName.textContent = st.name;
        el.bannerStateMeta.textContent = `Featured USGS Landmark: ${st.landmark} · ${st.map_count} verified public-domain plates`;
        const links = st.deep_links || {};
        el.bannerStateLinks.innerHTML = [
          links.topoview
            ? `<a href="${escapeHtml(links.topoview)}" target="_blank" rel="noopener noreferrer" class="btn btn-accent btn-sm">Open USGS TopoView (${escapeHtml(st.code)})</a>`
            : "",
          links.ngmdb
            ? `<a href="${escapeHtml(links.ngmdb)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">USGS NGMDB Geology</a>`
            : "",
          links.noaa
            ? `<a href="${escapeHtml(links.noaa)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">NOAA Historical Charts</a>`
            : "",
          links.loc
            ? `<a href="${escapeHtml(links.loc)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">More on LoC.gov</a>`
            : "",
        ].join("");
      }
    } else {
      el.selectedStateBanner.hidden = true;
    }
  }

  /* ---------- Rendering: Hawaiian Island Chips ---------- */
  function renderHawaiiChips() {
    if (!state.catalog) return;
    const hiMaps = state.catalog.maps.filter((m) => m.scope === "hawaii");
    const islands = Array.from(new Set(hiMaps.map((m) => m.island).filter(Boolean)));
    const allBtn = `<button type="button" class="chip${state.selectedIsland === "all" ? " is-active" : ""}" data-island="all">All Islands (${hiMaps.length})</button>`;
    const islandBtns = islands
      .map(
        (isl) =>
          `<button type="button" class="chip${state.selectedIsland === isl ? " is-active" : ""}" data-island="${escapeHtml(isl)}">${escapeHtml(isl)}</button>`
      )
      .join("");
    el.islandQuickChips.innerHTML = allBtn + islandBtns;
  }

  /* ---------- Filtering & Sorting ---------- */
  function getFilteredMaps() {
    if (!state.catalog) return [];
    const q = state.query.trim().toLowerCase();

    const filtered = state.catalog.maps.filter((m) => {
      if (state.scope === "us") {
        if (m.scope !== "us") return false;
        if (state.selectedState && m.state_code !== state.selectedState) return false;
      } else if (state.scope === "hawaii") {
        if (m.scope !== "hawaii") return false;
        if (state.selectedIsland !== "all" && m.island !== state.selectedIsland) return false;
      } else if (state.scope === "world") {
        if (m.scope !== "world") return false;
        if (state.selectedWorldGroup !== "all" && m.world_group !== state.selectedWorldGroup) return false;
      }

      if (state.category !== "all" && m.map_type !== state.category) return false;
      if (state.era !== "all" && m.era !== state.era) return false;
      if (state.source !== "all" && m.source !== state.source) return false;

      if (q) {
        const hay = [
          m.title,
          m.author,
          m.state_name,
          m.state_code,
          m.island,
          m.region,
          m.landmark,
          m.source,
          m.map_type,
          m.bulletin,
          m.year != null ? String(m.year) : "",
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sort === "oldest") {
      filtered.sort((a, b) => (a.year || 9999) - (b.year || 9999));
    } else if (state.sort === "newest") {
      filtered.sort((a, b) => (b.year || 0) - (a.year || 0));
    } else if (state.sort === "region") {
      filtered.sort((a, b) => (a.region || "").localeCompare(b.region || ""));
    }
    return filtered;
  }

  function hasActiveFilters() {
    return Boolean(
      state.query.trim() ||
        state.category !== "all" ||
        state.era !== "all" ||
        state.source !== "all" ||
        (state.scope === "us" && state.selectedState) ||
        (state.scope === "hawaii" && state.selectedIsland !== "all") ||
        (state.scope === "world" && state.selectedWorldGroup !== "all")
    );
  }

  /* ---------- Rendering: Map Cards ---------- */
  function renderCards() {
    const maps = getFilteredMaps();
    const totalInScope = (state.catalog?.maps || []).filter((m) =>
      state.scope === "all" ? true : m.scope === state.scope
    ).length;

    const scopeLabel =
      state.scope === "us"
        ? state.selectedState
          ? `state ${state.selectedState}`
          : "all 50 US states"
        : state.scope === "hawaii"
          ? "Hawaiian Islands"
          : state.scope === "world"
            ? "World & Iconic Cities"
            : "entire vault";

    el.resultsCountText.textContent = `Showing ${maps.length} of ${totalInScope} verified plates in ${scopeLabel}`;
    el.resetFiltersBtn.hidden = !hasActiveFilters();

    if (maps.length === 0) {
      el.cardsGrid.innerHTML = "";
      el.emptyState.hidden = false;
      return;
    }

    el.emptyState.hidden = true;
    el.cardsGrid.innerHTML = maps
      .map((m) => {
        const queued = isQueued(m.id);
        const dl = m.deep_links || {};
        const topoLink = dl.topoview || dl.ngmdb || dl.loc || m.item_url;
        const topoLabel =
          m.scope === "us" || m.scope === "hawaii"
            ? `TopoView / NGMDB`
            : "Explore Archive";
        const yearStr = m.year ? String(m.year) : "Historic";
        const regionLabel = m.state_code ? `${m.region} (${m.state_code})` : m.region;

        return `
          <article class="map-card${queued ? " is-queued" : ""}" data-map-id="${escapeHtml(m.id)}">
            <div class="card-media" data-action="inspect" data-map-id="${escapeHtml(m.id)}" title="Click to inspect full plate & Colab L4 config">
              <img
                src="${escapeHtml(m.thumbnail_url || "")}"
                alt="${escapeHtml(m.title)}"
                loading="lazy"
                referrerpolicy="no-referrer"
                onerror="this.style.display='none'; this.nextElementSibling.hidden=false;"
              />
              <div class="card-media-fallback" hidden>
                <span>Archival Preview Unavailable</span>
                <span>Click View Source to open plate</span>
              </div>
              <div class="card-badges-top">
                <span class="badge-pd" title="${escapeHtml(m.pd_basis)}">
                  ✓ Verified PD · Commercial OK
                </span>
                <span class="badge-year">${escapeHtml(yearStr)}</span>
              </div>
              ${m.studio_ready ? `<span class="badge-studio">Colab L4 Ready</span>` : ""}
            </div>

            <div class="card-body">
              <div class="card-eyebrow">
                <span>${escapeHtml(regionLabel)}</span>
                <span class="card-type-pill">${escapeHtml(m.map_type)}</span>
              </div>

              <h3 class="card-title" title="${escapeHtml(m.title)}">${escapeHtml(m.title)}</h3>
              <p class="card-meta">${escapeHtml(m.author)} · ${escapeHtml(m.source)}</p>
              <p class="card-pd-basis">${escapeHtml(m.pd_basis)}</p>

              <div class="card-actions">
                <div class="card-action-row">
                  <a
                    href="${escapeHtml(m.item_url)}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-primary btn-flex"
                  >View Source / Download</a>
                  ${
                    m.stearns_pdf_url
                      ? `<a href="${escapeHtml(m.stearns_pdf_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" title="Direct USGS Stearns Bulletin PDF">USGS PDF</a>`
                      : `<a href="${escapeHtml(topoLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">${escapeHtml(topoLabel)}</a>`
                  }
                </div>

                <div class="card-action-row">
                  <button
                    type="button"
                    class="btn btn-accent btn-flex"
                    data-action="copy-colab"
                    data-map-id="${escapeHtml(m.id)}"
                  >Copy Colab Config</button>
                  <button
                    type="button"
                    class="btn ${queued ? "btn-queued" : "btn-ghost"}"
                    data-action="toggle-queue"
                    data-map-id="${escapeHtml(m.id)}"
                  >${queued ? "✓ Approved" : "+ Queue"}</button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  /* ---------- Modal Inspector ---------- */
  function openModal(mapObj) {
    state.activeModalMap = mapObj;
    el.modalImg.src = mapObj.thumbnail_url || "";
    el.modalImg.alt = mapObj.title;
    if (mapObj.thumbnail_note) {
      el.modalThumbNote.textContent = mapObj.thumbnail_note;
      el.modalThumbNote.hidden = false;
    } else {
      el.modalThumbNote.hidden = true;
    }

    el.modalBadges.innerHTML = `
      <span class="badge-pd">✓ ${escapeHtml(mapObj.pd_basis)}</span>
      <span class="card-type-pill">${escapeHtml(mapObj.map_type)}</span>
      <span class="card-type-pill">${escapeHtml(mapObj.era)}</span>
    `;
    el.modalTitle.textContent = mapObj.title;

    const metaPairs = [
      ["Region", mapObj.state_code ? `${mapObj.region} (${mapObj.state_code})` : mapObj.region],
      ["Year", mapObj.year ? String(mapObj.year) : "Historic"],
      ["Author / Agency", mapObj.author],
      ["Archive Source", mapObj.source],
      ["Commercial Use", "Verified Public Domain — Safe for commercial print editions"],
    ];
    if (mapObj.bulletin) metaPairs.push(["Bulletin", mapObj.bulletin]);
    if (mapObj.scale) metaPairs.push(["Scale", mapObj.scale]);
    if (mapObj.landmark) metaPairs.push(["USGS Landmark", mapObj.landmark]);

    el.modalMetaList.innerHTML = metaPairs
      .map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`)
      .join("");

    const dl = mapObj.deep_links || {};
    const actionBtns = [
      `<a href="${escapeHtml(mapObj.item_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Open Archive Item</a>`,
    ];
    if (mapObj.download_url && mapObj.download_url !== mapObj.item_url) {
      actionBtns.push(
        `<a href="${escapeHtml(mapObj.download_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">High-Res Scan / File</a>`
      );
    }
    if (mapObj.stearns_pdf_url) {
      actionBtns.push(
        `<a href="${escapeHtml(mapObj.stearns_pdf_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">USGS Stearns PDF</a>`
      );
    }
    if (dl.topoview) {
      actionBtns.push(
        `<a href="${escapeHtml(dl.topoview)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">USGS TopoView</a>`
      );
    }
    if (dl.ngmdb) {
      actionBtns.push(
        `<a href="${escapeHtml(dl.ngmdb)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">USGS NGMDB</a>`
      );
    }
    if (dl.noaa) {
      actionBtns.push(
        `<a href="${escapeHtml(dl.noaa)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">NOAA Charts</a>`
      );
    }
    el.modalPrimaryActions.innerHTML = actionBtns.join("");
    el.modalColabCode.textContent = formatColabSnippet(mapObj);
    el.plateModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    el.plateModal.hidden = true;
    state.activeModalMap = null;
    document.body.style.overflow = "";
  }

  /* ---------- Approval Queue Drawer ---------- */
  function openQueueDrawer() {
    renderQueueDrawer();
    el.queueBackdrop.hidden = false;
    el.queueDrawer.classList.add("is-open");
    el.queueDrawer.setAttribute("aria-hidden", "false");
  }

  function closeQueueDrawer() {
    el.queueBackdrop.hidden = true;
    el.queueDrawer.classList.remove("is-open");
    el.queueDrawer.setAttribute("aria-hidden", "true");
  }

  function renderQueueDrawer() {
    updateQueueBadges();
    if (state.queue.length === 0) {
      el.queueList.innerHTML = `
        <div class="queue-empty">
          <p><strong>No maps queued yet.</strong></p>
          <p>Click <em>+ Queue</em> on any verified map card during your morning scout to assemble an approved production batch for Colab L4 Studio.</p>
        </div>
      `;
      return;
    }

    el.queueList.innerHTML = state.queue
      .map(
        (item) => `
        <div class="queue-item" data-queue-id="${escapeHtml(item.id)}">
          <div class="queue-item-top">
            <img class="queue-item-thumb" src="${escapeHtml(item.thumbnail_url || "")}" alt="" referrerpolicy="no-referrer" />
            <div class="queue-item-info">
              <p class="queue-item-title">${escapeHtml(truncate(item.title, 70))}</p>
              <p class="queue-item-meta">${escapeHtml(item.region)} · ${escapeHtml(item.year || "Historic")} · ${escapeHtml(item.source)}</p>
            </div>
          </div>
          <input
            type="text"
            class="queue-note-input"
            placeholder="Add morning review note (e.g. 36x24 landscape, bump relief 4.5x)..."
            value="${escapeHtml(item.notes || "")}"
            data-action="queue-note"
            data-queue-id="${escapeHtml(item.id)}"
          />
          <div class="queue-item-actions">
            <button type="button" class="btn btn-accent btn-xs" data-action="queue-copy-one" data-queue-id="${escapeHtml(item.id)}">Copy Colab JSON</button>
            <button type="button" class="btn btn-ghost btn-xs" data-action="queue-remove" data-queue-id="${escapeHtml(item.id)}">Remove</button>
          </div>
        </div>
      `
      )
      .join("");
  }

  /* ---------- Scope Switching ---------- */
  function setScope(nextScope) {
    state.scope = nextScope;
    document.querySelectorAll(".scope-tab").forEach((btn) => {
      const active = btn.dataset.scope === nextScope;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    el.usTileMapSection.hidden = nextScope !== "us";
    el.hawaiiInfoSection.hidden = nextScope !== "hawaii";
    el.worldInfoSection.hidden = nextScope !== "world";
    renderCards();
  }

  function resetAllFilters() {
    state.query = "";
    state.category = "all";
    state.era = "all";
    state.source = "all";
    state.selectedState = null;
    state.selectedIsland = "all";
    state.selectedWorldGroup = "all";
    el.searchInput.value = "";
    el.sourceSelect.value = "all";

    el.categoryPills.querySelectorAll(".pill").forEach((p) =>
      p.classList.toggle("is-active", p.dataset.category === "all")
    );
    el.eraPills.querySelectorAll(".pill").forEach((p) =>
      p.classList.toggle("is-active", p.dataset.era === "all")
    );
    el.worldGroupChips.querySelectorAll(".chip").forEach((c) =>
      c.classList.toggle("is-active", c.dataset.worldGroup === "all")
    );
    renderUsTileMap();
    renderHawaiiChips();
    renderCards();
  }

  /* ---------- Event Wiring ---------- */
  function bindEvents() {
    document.querySelectorAll(".scope-tab").forEach((btn) => {
      btn.addEventListener("click", () => setScope(btn.dataset.scope));
    });

    el.usTileMap.addEventListener("click", (evt) => {
      const tile = evt.target.closest(".state-tile");
      if (!tile) return;
      const code = tile.dataset.state;
      state.selectedState = state.selectedState === code ? null : code;
      renderUsTileMap();
      renderCards();
    });

    el.clearStateBtn.addEventListener("click", () => {
      state.selectedState = null;
      renderUsTileMap();
      renderCards();
    });

    el.islandQuickChips.addEventListener("click", (evt) => {
      const chip = evt.target.closest(".chip");
      if (!chip) return;
      state.selectedIsland = chip.dataset.island;
      renderHawaiiChips();
      renderCards();
    });

    el.worldGroupChips.addEventListener("click", (evt) => {
      const chip = evt.target.closest(".chip");
      if (!chip) return;
      state.selectedWorldGroup = chip.dataset.worldGroup;
      el.worldGroupChips.querySelectorAll(".chip").forEach((c) =>
        c.classList.toggle("is-active", c.dataset.worldGroup === state.selectedWorldGroup)
      );
      renderCards();
    });

    el.searchInput.addEventListener("input", () => {
      state.query = el.searchInput.value;
      renderCards();
    });

    el.categoryPills.addEventListener("click", (evt) => {
      const pill = evt.target.closest(".pill");
      if (!pill) return;
      state.category = pill.dataset.category;
      el.categoryPills.querySelectorAll(".pill").forEach((p) =>
        p.classList.toggle("is-active", p.dataset.category === state.category)
      );
      renderCards();
    });

    el.eraPills.addEventListener("click", (evt) => {
      const pill = evt.target.closest(".pill");
      if (!pill) return;
      state.era = pill.dataset.era;
      el.eraPills.querySelectorAll(".pill").forEach((p) =>
        p.classList.toggle("is-active", p.dataset.era === state.era)
      );
      renderCards();
    });

    el.sourceSelect.addEventListener("change", () => {
      state.source = el.sourceSelect.value;
      renderCards();
    });

    el.sortSelect.addEventListener("change", () => {
      state.sort = el.sortSelect.value;
      renderCards();
    });

    el.resetFiltersBtn.addEventListener("click", resetAllFilters);
    el.emptyResetBtn.addEventListener("click", resetAllFilters);

    // Delegated Card Actions
    el.cardsGrid.addEventListener("click", (evt) => {
      const target = evt.target.closest("[data-action]");
      if (!target) return;
      const mapId = target.dataset.mapId;
      const mapObj = state.catalog?.maps.find((m) => m.id === mapId);
      if (!mapObj) return;

      const action = target.dataset.action;
      if (action === "inspect") {
        openModal(mapObj);
      } else if (action === "copy-colab") {
        copyToClipboard(
          formatColabSnippet(mapObj),
          `Copied Colab L4 JSON config for "${truncate(mapObj.title, 36)}"`
        );
      } else if (action === "toggle-queue") {
        toggleQueue(mapObj);
      }
    });

    // Modal controls
    el.closeModalBtn.addEventListener("click", closeModal);
    el.plateModal.addEventListener("click", (evt) => {
      if (evt.target === el.plateModal) closeModal();
    });
    el.modalCopyColabBtn.addEventListener("click", () => {
      if (!state.activeModalMap) return;
      copyToClipboard(
        formatColabSnippet(state.activeModalMap),
        "Copied Colab L4 JSON config to clipboard"
      );
    });

    // Queue Drawer controls
    el.openQueueBtn.addEventListener("click", openQueueDrawer);
    el.closeQueueBtn.addEventListener("click", closeQueueDrawer);
    el.queueBackdrop.addEventListener("click", closeQueueDrawer);

    el.exportQueueBtn.addEventListener("click", () => {
      if (state.queue.length === 0) {
        showToast("Queue is empty — approve at least one map first.");
        return;
      }
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadJsonFile(`pathfindr-approved-maps-${dateStr}.json`, buildQueueExportPayload());
      showToast(`Exported ${state.queue.length} approved map(s) as JSON`);
    });

    el.copyQueueBtn.addEventListener("click", () => {
      if (state.queue.length === 0) {
        showToast("Queue is empty — approve at least one map first.");
        return;
      }
      copyToClipboard(
        JSON.stringify(buildQueueExportPayload().colab_l4_editions, null, 2),
        `Copied ${state.queue.length} Colab L4 edition config(s)`
      );
    });

    el.clearQueueBtn.addEventListener("click", () => {
      if (state.queue.length === 0) return;
      state.queue = [];
      saveQueue();
      renderQueueDrawer();
      renderCards();
      showToast("Cleared Approval Queue");
    });

    el.queueList.addEventListener("click", (evt) => {
      const btn = evt.target.closest("[data-action]");
      if (!btn) return;
      const qid = btn.dataset.queueId;
      const item = state.queue.find((q) => q.id === qid);
      if (!item) return;

      if (btn.dataset.action === "queue-remove") {
        state.queue = state.queue.filter((q) => q.id !== qid);
        saveQueue();
        renderQueueDrawer();
        renderCards();
        showToast("Removed plate from Approval Queue");
      } else if (btn.dataset.action === "queue-copy-one") {
        copyToClipboard(formatColabSnippet(item), "Copied Colab L4 config");
      }
    });

    el.queueList.addEventListener("input", (evt) => {
      const input = evt.target.closest("[data-action='queue-note']");
      if (!input) return;
      const qid = input.dataset.queueId;
      const item = state.queue.find((q) => q.id === qid);
      if (item) {
        item.notes = input.value;
        saveQueue();
      }
    });

    document.addEventListener("keydown", (evt) => {
      if (evt.key === "Escape") {
        if (!el.plateModal.hidden) closeModal();
        if (el.queueDrawer.classList.contains("is-open")) closeQueueDrawer();
      }
    });
  }

  /* ---------- Bootstrap ---------- */
  async function init() {
    bindEvents();
    updateQueueBadges();

    try {
      const resp = await fetch("./catalog.json", { cache: "no-cache" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      state.catalog = data;

      const stats = data.stats || {};
      el.statTotal.textContent = String(stats.total_maps ?? data.maps.length);
      el.statStates.textContent = `${stats.us_states_covered ?? 50}/50`;
      el.statHawaii.textContent = String(stats.hawaii_maps_count ?? 0);
      el.statWorld.textContent = String(stats.world_maps_count ?? 0);

      el.tabCountUs.textContent = `${stats.us_maps_count ?? 0} plates`;
      el.tabCountHawaii.textContent = `${stats.hawaii_maps_count ?? 0} plates`;
      el.tabCountWorld.textContent = `${stats.world_maps_count ?? 0} plates`;
      el.tabCountAll.textContent = `${stats.total_maps ?? data.maps.length} plates`;

      if (data.generated_at) {
        const dt = new Date(data.generated_at);
        el.catalogTimestamp.textContent = `Verified catalog built: ${dt.toLocaleString()}`;
      }

      renderUsTileMap();
      renderHawaiiChips();
      renderCards();
    } catch (err) {
      el.resultsCountText.textContent = `Could not load catalog.json (${err.message}). Serve this folder over HTTP (e.g. python3 -m http.server).`;
    }
  }

  init();
})();
