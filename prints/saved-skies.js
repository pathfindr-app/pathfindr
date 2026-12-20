/**
 * Pathfindr Celestial Store — Free Account & Saved Skies Manager (Up to 10 Entries)
 * =================================================================================
 * Allows visitors to create a free Pathfindr account (Google OAuth or passwordless
 * Email Magic Link) and save up to 10 family, friend, or milestone skies privately
 * in Supabase (`public.print_designs` with Row Level Security `auth.uid() = user_id`).
 *
 * Design rules:
 *   - Strictly boxless engraved aesthetic (zero shaded cards/modals; hairline rules).
 *   - Pending sky state is preserved in sessionStorage across OAuth/Magic-Link redirects
 *     so clicking "Save this sky" -> sign in -> returns ready to save immediately.
 *   - Enforces the 10-entry free-account cap cleanly on client (and mirrored in SQL).
 */

import { FREE_SAVED_SKIES_LIMIT } from "/prints/catalog-ssot.mjs";

export { FREE_SAVED_SKIES_LIMIT };
const SAVED_SKY_KIND = "heavens_sky_v1";
const PENDING_SKY_STORAGE_KEY = "pathfindr_pending_saved_sky_v1";

function ensureSupabaseSdk() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.supabase?.createClient) return Promise.resolve(window.supabase);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-pf-supabase-sdk="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.supabase || null), { once: true });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "/vendor/supabase.js";
    script.dataset.pfSupabaseSdk = "1";
    script.onload = () => resolve(window.supabase || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

function getAccountConfig() {
  if (typeof window === "undefined") return null;
  if (window.PrintAccountConfig?.url && window.PrintAccountConfig?.key) {
    return window.PrintAccountConfig;
  }
  return {
    url: "https://wxlglepsypmpnupxexoc.supabase.co",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind4bGdsZXBzeXBtcG51cHhleG9jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc2ODgwMDIsImV4cCI6MjA4MzI2NDAwMn0.f_X3NWT6Gck2m4UDCqkvScJ-CwBH8oO22pELTflFxJ8",
  };
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatShortDate(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!m) return dateStr || "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[Math.max(0, Math.min(11, Number(m[2]) - 1))]} ${Number(m[3])}, ${m[1]}`;
}

export function serializeSkySnapshot(studioState, label = "") {
  const loc = studioState?.location || {};
  const cleanLabel = String(label || studioState?.customTitle || loc.titleLocation || loc.label || "Saved Sky")
    .trim()
    .slice(0, 80);
  return {
    kind: SAVED_SKY_KIND,
    version: 1,
    label: cleanLabel || "Saved Sky",
    dateStr: String(studioState?.dateStr || ""),
    timeStr: String(studioState?.timeStr || "21:00"),
    useExactTime: Boolean(studioState?.useExactTime),
    customTitle: String(studioState?.customTitle || "").slice(0, 38),
    presetId: String(studioState?.presetId || "ASA_SMITH_1850"),
    skyVeil: String(studioState?.skyVeil || "veiled"),
    patternId: String(studioState?.patternId || "classic-plate"),
    focusedConstellations: Array.isArray(studioState?.focusedConstellations)
      ? studioState.focusedConstellations.slice(0, 12)
      : [],
    location: {
      label: String(loc.label || "Maui, Hawaiʻi"),
      locationName: String(loc.locationName || "MAUI, HAWAIʻI"),
      titleLocation: String(loc.titleLocation || "MAUI"),
      latDeg: (loc.latDeg !== null && loc.latDeg !== undefined && loc.latDeg !== "" && Number.isFinite(Number(loc.latDeg))) ? Number(loc.latDeg) : null,
      lonDeg: (loc.lonDeg !== null && loc.lonDeg !== undefined && loc.lonDeg !== "" && Number.isFinite(Number(loc.lonDeg))) ? Number(loc.lonDeg) : null,
      ianaTz: loc.ianaTz || null,
      tzOffsetStr: String(loc.tzOffsetStr || "-10:00"),
      tzLabel: String(loc.tzLabel || "HST"),
    },
    savedAt: new Date().toISOString(),
  };
}

export async function mountSavedSkiesPanel({
  panelEl,
  triggerBtnEl = null,
  counterEl = null,
  getStudioState,
  onLoadSky,
} = {}) {
  if (!panelEl || typeof getStudioState !== "function") return null;

  let client = null;
  let user = null;
  let savedRows = [];
  let activeEditId = null;
  let busy = false;
  let isOpen = false;
  let statusMessage = "";

  const sdk = await ensureSupabaseSdk();
  const cfg = getAccountConfig();
  if (sdk?.createClient && cfg?.url && cfg?.key) {
    client = sdk.createClient(cfg.url, cfg.key, {
      auth: {
        storageKey: "pathfindr-prints-auth",
        detectSessionInUrl: true,
        persistSession: true,
      },
    });
  }

  function setStatus(msg) {
    statusMessage = msg || "";
    const el = panelEl.querySelector("[data-saved-status]");
    if (el) el.textContent = statusMessage;
  }

  function updateTriggerCopy() {
    if (triggerBtnEl) {
      if (user) {
        triggerBtnEl.textContent = `Saved Skies (${savedRows.length}/${FREE_SAVED_SKIES_LIMIT})`;
      } else {
        triggerBtnEl.textContent = `Save This Sky · Free (${FREE_SAVED_SKIES_LIMIT} slots)`;
      }
    }
    if (counterEl) {
      counterEl.textContent = user
        ? `${savedRows.length} / ${FREE_SAVED_SKIES_LIMIT} saved`
        : `Free account · save up to ${FREE_SAVED_SKIES_LIMIT}`;
    }
  }

  function stashPendingSky(label) {
    try {
      const payload = serializeSkySnapshot(getStudioState(), label);
      sessionStorage.setItem(PENDING_SKY_STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  function popPendingSky() {
    try {
      const raw = sessionStorage.getItem(PENDING_SKY_STORAGE_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(PENDING_SKY_STORAGE_KEY);
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async function fetchSavedRows() {
    if (!client || !user) {
      savedRows = [];
      return;
    }
    const { data, error } = await client
      .from("print_designs")
      .select("id,name,design,updated_at")
      .contains("design", { kind: SAVED_SKY_KIND })
      .order("updated_at", { ascending: false })
      .limit(FREE_SAVED_SKIES_LIMIT + 10);
    if (error) throw error;
    savedRows = (data || []).filter((r) => r?.design?.kind === SAVED_SKY_KIND);
  }

  async function saveCurrentSky(rawName, existingId = null) {
    if (!client || !user) {
      setStatus("Sign in with a free account first to save up to 10 skies.");
      return false;
    }
    const st = getStudioState();
    const defaultName = `${st.customTitle || st.location?.titleLocation || "My Sky"} · ${formatShortDate(st.dateStr)}`;
    const name = String(rawName || defaultName).trim().slice(0, 80);
    if (!name) {
      setStatus("Enter a short name (e.g., Mom, Leo's Birthday, or Our Night).");
      return false;
    }

    const matchByName = savedRows.find((r) => r.name.toLowerCase() === name.toLowerCase());
    const targetId = existingId || matchByName?.id || null;

    if (!targetId && savedRows.length >= FREE_SAVED_SKIES_LIMIT) {
      setStatus(`Free accounts hold up to ${FREE_SAVED_SKIES_LIMIT} saved skies. Remove one below or reuse an existing name to update it.`);
      return false;
    }

    const snapshot = serializeSkySnapshot(st, name);
    const row = {
      user_id: user.id,
      name,
      design: snapshot,
      updated_at: new Date().toISOString(),
    };
    if (targetId) row.id = targetId;

    const { data, error } = await client
      .from("print_designs")
      .upsert(row)
      .select("id")
      .single();
    if (error) throw error;

    activeEditId = data?.id || targetId;
    await fetchSavedRows();
    render();
    setStatus(`Saved "${name}" (${savedRows.length}/${FREE_SAVED_SKIES_LIMIT}). Load it anytime on any device.`);
    return true;
  }

  async function deleteSavedSky(id, name) {
    if (!client || !user || !id) return;
    const { error } = await client.from("print_designs").delete().eq("id", id);
    if (error) throw error;
    if (activeEditId === id) activeEditId = null;
    await fetchSavedRows();
    render();
    setStatus(`Removed "${name}". ${FREE_SAVED_SKIES_LIMIT - savedRows.length} free slots open.`);
  }

  function render() {
    updateTriggerCopy();
    if (!isOpen) {
      panelEl.hidden = true;
      return;
    }
    panelEl.hidden = false;

    const st = getStudioState();
    const suggestedName = st?.customTitle
      ? st.customTitle
      : `${st?.location?.titleLocation || "My Sky"} · ${formatShortDate(st?.dateStr)}`;

    if (!user) {
      panelEl.innerHTML = `
        <div class="pf-saved-head">
          <div>
            <p class="pf-kicker">Free Account &middot; Up to ${FREE_SAVED_SKIES_LIMIT} Saved Skies</p>
            <h3 class="pf-saved-title">Save dates for yourself, family &amp; gifts.</h3>
          </div>
          <button type="button" class="pf-inline-action" data-saved-close aria-label="Close saved skies">Close &times;</button>
        </div>
        <p class="pf-saved-lead">Keep up to ${FREE_SAVED_SKIES_LIMIT} birth dates, anniversaries, and custom plates ready to pull up in one click whenever you order a tarot card, print, or tee.</p>
        <div class="pf-saved-auth-row">
          <button type="button" class="pf-action-link pf-action-link--primary" data-saved-oauth="google">Continue with Google &rarr;</button>
          <form class="pf-saved-email-form" data-saved-email-form>
            <input type="email" class="pf-input" data-saved-email-input required placeholder="or enter your email for a sign-in link" autocomplete="email" />
            <button type="submit" class="pf-inline-action">Send Link &rarr;</button>
          </form>
        </div>
        <p class="pf-saved-privacy">Stored privately in encrypted Supabase under your account only. Delete individual entries or your entire account anytime. <a href="/privacy">Privacy Policy &rarr;</a></p>
        <p class="pf-saved-status" data-saved-status aria-live="polite">${esc(statusMessage)}</p>
      `;
    } else {
      const remaining = Math.max(0, FREE_SAVED_SKIES_LIMIT - savedRows.length);
      const listHtml = savedRows.length
        ? savedRows
            .map((row) => {
              const d = row.design || {};
              const meta = [formatShortDate(d.dateStr), d.location?.label].filter(Boolean).join(" · ");
              return `
                <div class="pf-saved-row">
                  <button type="button" class="pf-saved-load" data-saved-load="${esc(row.id)}">
                    <span class="pf-saved-name">${esc(row.name)}</span>
                    <span class="pf-saved-meta">${esc(meta)}</span>
                  </button>
                  <button type="button" class="pf-saved-del" data-saved-del="${esc(row.id)}" data-saved-del-name="${esc(row.name)}" aria-label="Delete ${esc(row.name)}">&times;</button>
                </div>
              `;
            })
            .join("")
        : `<p class="pf-saved-empty">No saved skies yet. Save the current date above to start your family library.</p>`;

      panelEl.innerHTML = `
        <div class="pf-saved-head">
          <div>
            <p class="pf-kicker">Saved Skies &middot; ${savedRows.length} of ${FREE_SAVED_SKIES_LIMIT} Free Slots Used (${remaining} left)</p>
            <p class="pf-saved-acct">Signed in as ${esc(user.email || "Pathfindr Member")}</p>
          </div>
          <div class="pf-saved-head-actions">
            <button type="button" class="pf-inline-action" data-saved-signout>Sign out</button>
            <button type="button" class="pf-inline-action" data-saved-close aria-label="Close saved skies">Close &times;</button>
          </div>
        </div>
        <form class="pf-saved-save-form" data-saved-save-form>
          <input type="text" class="pf-input" data-saved-name-input maxlength="80" value="${esc(suggestedName)}" placeholder="Name this sky (e.g. Mom, Maya's Birthday, Our Wedding)" />
          <button type="submit" class="pf-action-link pf-action-link--primary">${savedRows.length >= FREE_SAVED_SKIES_LIMIT ? "Update Matching Entry" : "Save Current Sky"} &rarr;</button>
        </form>
        <div class="pf-saved-list">${listHtml}</div>
        <p class="pf-saved-privacy">Private to your account &middot; <a href="/privacy#account-deletion">Export or delete account data &rarr;</a></p>
        <p class="pf-saved-status" data-saved-status aria-live="polite">${esc(statusMessage)}</p>
      `;
    }

    bindPanelEvents();
  }

  function bindPanelEvents() {
    panelEl.querySelector("[data-saved-close]")?.addEventListener("click", () => {
      isOpen = false;
      render();
    });

    panelEl.querySelector("[data-saved-oauth='google']")?.addEventListener("click", async () => {
      if (!client || busy) return;
      busy = true;
      setStatus("Opening Google sign-in…");
      try {
        stashPendingSky();
        const returnUrl = `${location.origin}${location.pathname}${location.search}#saved-skies`;
        const { error } = await client.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: returnUrl },
        });
        if (error) throw error;
      } catch (err) {
        setStatus(err?.message || "Could not start Google sign-in. Try email link below.");
      } finally {
        busy = false;
      }
    });

    panelEl.querySelector("[data-saved-email-form]")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!client || busy) return;
      const email = String(panelEl.querySelector("[data-saved-email-input]")?.value || "").trim();
      if (!email) return;
      busy = true;
      setStatus("Sending your sign-in link…");
      try {
        stashPendingSky();
        const returnUrl = `${location.origin}${location.pathname}${location.search}#saved-skies`;
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: returnUrl, shouldCreateUser: true },
        });
        if (error) throw error;
        setStatus("Check your inbox for a one-click sign-in link. Your current sky will be waiting.");
      } catch (err) {
        setStatus(err?.message || "Could not send sign-in link. Please try again.");
      } finally {
        busy = false;
      }
    });

    panelEl.querySelector("[data-saved-save-form]")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const nameInput = panelEl.querySelector("[data-saved-name-input]");
      busy = true;
      setStatus("Saving sky to your private library…");
      try {
        await saveCurrentSky(nameInput?.value || "");
      } catch (err) {
        setStatus(err?.message || "Could not save right now. Please try again.");
      } finally {
        busy = false;
      }
    });

    for (const btn of panelEl.querySelectorAll("[data-saved-load]")) {
      btn.addEventListener("click", () => {
        const id = btn.dataset.savedLoad;
        const found = savedRows.find((r) => r.id === id);
        if (!found?.design) return;
        activeEditId = found.id;
        onLoadSky?.(found.design, found.name);
        setStatus(`Loaded "${found.name}". Every product preview below updated.`);
      });
    }

    for (const btn of panelEl.querySelectorAll("[data-saved-del]")) {
      btn.addEventListener("click", async () => {
        if (busy) return;
        const id = btn.dataset.savedDel;
        const name = btn.dataset.savedDelName || "this sky";
        busy = true;
        try {
          await deleteSavedSky(id, name);
        } catch (err) {
          setStatus(err?.message || "Could not delete entry.");
        } finally {
          busy = false;
        }
      });
    }

    panelEl.querySelector("[data-saved-signout]")?.addEventListener("click", async () => {
      if (!client || busy) return;
      busy = true;
      try {
        await client.auth.signOut();
        user = null;
        savedRows = [];
        activeEditId = null;
        setStatus("Signed out.");
        render();
      } finally {
        busy = false;
      }
    });
  }

  async function refreshAuth() {
    if (!client) {
      updateTriggerCopy();
      return;
    }
    try {
      const { data } = await client.auth.getUser();
      user = data?.user || null;
      if (user) {
        await fetchSavedRows();
        const pending = popPendingSky();
        if (pending && location.hash === "#saved-skies") {
          isOpen = true;
          onLoadSky?.(pending, pending.label);
        }
      } else {
        savedRows = [];
      }
    } catch {
      user = null;
      savedRows = [];
    }
    render();
  }

  triggerBtnEl?.addEventListener("click", () => {
    isOpen = !isOpen;
    render();
    if (isOpen) {
      panelEl.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    }
  });

  client?.auth?.onAuthStateChange?.(() => {
    setTimeout(() => refreshAuth(), 0);
  });

  await refreshAuth();

  return {
    open() {
      isOpen = true;
      render();
    },
    close() {
      isOpen = false;
      render();
    },
    refresh: refreshAuth,
    getCount: () => savedRows.length,
    getLimit: () => FREE_SAVED_SKIES_LIMIT,
  };
}
