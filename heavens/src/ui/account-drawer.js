/**
 * Map of the Heavens — Esoteric Account, Sign-In, Restore & Account Deletion Drawer
 * =================================================================================
 * Store Compliance:
 *   - Apple Guideline 4.8: Sign in with Apple (`PathfindrAuth.signInWithApple()`)
 *     alongside Google (`PathfindrAuth.signInWithGoogle()`) and Email Sign-In.
 *   - Apple Guideline 3.1.1 / Google Play: Visible Restore Purchases button wired to
 *     `entitlements.restorePurchases()` -> `PathfindrPayments.restorePurchases()`.
 *   - Apple Guideline 5.1.1(v) / Google Play Data Deletion: Visible Delete Account
 *     action wired to `PathfindrAuth.showDeleteAccountModal()` /
 *     `PathfindrAuth.deleteAccount({ confirmed: true })`.
 *
 * Offline / PWA Safe:
 *   - Guards all calls to `window.PathfindrAuth` and `window.PathfindrPayments`
 *     so offline / sandboxed WebGL sessions never throw errors.
 */

import { ENTITLEMENT_STORAGE_KEY, HEAVENS_PRICING, getDigitalDisplayPrice, getMaxSavedBirthCharts, isNativeIOS } from "./entitlements.js";

export const CONSENT_SYNCED_SIG_STORAGE_KEY = "pathfindr_consent_synced_sig_v1";

/**
 * Compute a deterministic privacy-consent sync signature so `PROFILE_LOADED`
 * only writes to `user_privacy_consents` when the user's consent decision changed.
 */
export function buildConsentSyncSignature(userId, consentState) {
  if (!userId || !consentState || !consentState.decided) return null;
  const uid = String(userId).trim();
  if (!uid) return null;
  const version = String(consentState.policyVersion ?? consentState.version ?? "");
  const analytics = consentState.analytics ? "1" : "0";
  const ads = (consentState.advertising ?? consentState.ads) ? "1" : "0";
  const updatedAt = String(consentState.updatedAt ?? "");
  return `${uid}|${version}|${analytics}|${ads}|${updatedAt}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Build the accurate, entitlements-locked membership summary & perks breakdown
 * for the active user level (`guest`, `free`, `full_folio`, or `daily_oracle`).
 */
export function buildMembershipPerksModel({ isSignedIn = false, tier = "free" } = {}) {
  const nativeIOS = isNativeIOS();
  const fullFolioMeta = HEAVENS_PRICING.tiers.full_folio;
  const displayPrice = getDigitalDisplayPrice("heavens_full_folio");
  const fullFolioDisplayPrice = displayPrice.priceLabel;
  const iosPassLabel = displayPrice.shortPrice ? `Pathfindr Pass (${fullFolioDisplayPrice})` : "Pathfindr Pass";
  const oracleMeta = HEAVENS_PRICING.tiers.daily_oracle;
  const effectiveLevel =
    tier === "daily_oracle"
      ? "daily_oracle"
      : tier === "full_folio"
        ? "full_folio"
        : isSignedIn
          ? "free"
          : "guest";

  if (effectiveLevel === "daily_oracle") {
    return {
      level: "daily_oracle",
      tierSummaryText: `${oracleMeta.name} · Active`,
      kicker: `Active with ${oracleMeta.name}`,
      activePerks: nativeIOS
        ? [
            "Everything in Pathfindr Pass, including all 10 sky themes & all sky veils",
            "Up to 10 saved birth charts on this device & full time travel (6h–1y)",
            "30–60s animated & narrated natal & daily sky briefings",
          ]
        : [
            "Everything in Early Access, including all 10 themes & all sky veils",
            "Up to 10 saved birth charts on this device & full time travel (6h–1y)",
            "30–60s animated & narrated natal & daily sky briefings",
            `Synastry & ${oracleMeta.physicalDiscountPct}% store savings (code ${oracleMeta.discountCode})`,
          ],
      nextTiers: [],
      comingSoonNote: null,
      softenUpgradeAction: true,
    };
  }

  if (effectiveLevel === "full_folio") {
    if (nativeIOS) {
      return {
        level: "full_folio",
        tierSummaryText: "Pathfindr Pass · Active",
        kicker: "Active with Pathfindr Pass",
        activePerks: [
          "All 10 sky themes unlocked forever",
          "All sky veils — Figures, Veiled, Stars, Planets & Focus",
          "Up to 10 saved birth charts on this device & Natal / Transit Wheel",
          "Full time travel (6h, 24h, 7d, 30d & 1 year) & all 6 Leda lessons",
        ],
        nextTiers: [],
        comingSoonNote: null,
        softenUpgradeAction: true,
      };
    }
    return {
      level: "full_folio",
      tierSummaryText: `${fullFolioMeta.name} · Full Folio Active`,
      kicker: `Active with ${fullFolioMeta.name} · Full Folio`,
      activePerks: [
        "All 10 themes (with more added regularly)",
        "All sky veils — Figures, Veiled, Stars, Planets & Focus",
        "Up to 10 saved birth charts on this device & Natal / Transit Wheel",
        "Full time travel (6h, 24h, 7d, 30d & 1 year) & all 6 Leda lessons",
        `${fullFolioMeta.physicalDiscountPct}% lifetime store savings — code ${fullFolioMeta.discountCode}`,
      ],
      nextTiers: [],
      comingSoonNote: `${oracleMeta.name} (30–60s animated & narrated natal & daily sky briefings, synastry & ${oracleMeta.physicalDiscountPct}% store savings via ${oracleMeta.discountCode}) — Coming Soon.`,
      softenUpgradeAction: true,
    };
  }

  if (effectiveLevel === "free") {
    return {
      level: "free",
      tierSummaryText: `${HEAVENS_PRICING.tiers.free.name} · $0`,
      kicker: `Active with ${HEAVENS_PRICING.tiers.free.name} · $0`,
      activePerks: [
        "Live geolocated Tonight’s Sky & Today’s Daily Rundown",
        "1 personal Birth Sky chart (computed & kept on-device) & Natal / Transit Wheel",
        "Saved sky moments & cross-device account sync",
        "Archival theme (live previews of all 10), Figures & Veiled skies, Brass Compass, Sky Sight & Calendar Journal",
      ],
      nextTiers: [
        nativeIOS
          ? {
              label: iosPassLabel,
              detail: "All 10 sky themes, all sky veils (Figures, Veiled, Stars, Planets & Focus), up to 10 saved birth charts, full time travel (6h–1y), and all 6 Leda lessons.",
            }
          : {
              label: `${fullFolioMeta.name} (${fullFolioDisplayPrice})`,
              detail: `All 10 themes (more added regularly), all sky veils (Figures, Veiled, Stars, Planets & Focus), up to 10 saved birth charts, full time travel (6h–1y), all 6 Leda lessons & ${fullFolioMeta.physicalDiscountPct}% lifetime store savings (${fullFolioMeta.discountCode}).`,
            },
      ],
      comingSoonNote: null,
      softenUpgradeAction: false,
    };
  }

  return {
    level: "guest",
    tierSummaryText: "Guest · $0 · No Account",
    kicker: "Included as Guest · $0",
    activePerks: [
      "Live geolocated Tonight’s Sky & Today’s Daily Rundown",
      "1 personal Birth Sky chart (computed & kept on-device) & Natal / Transit Wheel",
      "Archival theme (plus live previews of all 10), Figures & Veiled skies, Brass Compass, Sky Sight & Calendar Journal",
    ],
    nextTiers: [
      {
        label: "Free Account ($0)",
        detail: "Cross-device account sync, saved sky moments & personalized voiced tours.",
      },
      nativeIOS
        ? {
            label: iosPassLabel,
            detail: "All 10 sky themes, all sky veils, up to 10 saved birth charts, full time travel (6h–1y), and all 6 Leda lessons.",
          }
        : {
            label: `${fullFolioMeta.name} (${fullFolioDisplayPrice})`,
            detail: `All 10 themes, all sky veils, up to 10 saved birth charts, full time travel (6h–1y), all 6 Leda lessons & ${fullFolioMeta.physicalDiscountPct}% store savings (${fullFolioMeta.discountCode}).`,
          },
    ],
    comingSoonNote: null,
    softenUpgradeAction: false,
  };
}

function highlightDiscountCodes(escapedText) {
  return escapedText.replace(/\b(FOLIO10|ORACLE15)\b/g, "<code>$1</code>");
}

export function renderMembershipPerksMarkup({ isSignedIn = false, tier = "free" } = {}) {
  const model = buildMembershipPerksModel({ isSignedIn, tier });
  const parts = [
    `<p class="archival-perks-kicker">${escapeHtml(model.kicker)}</p>`,
    `<ul class="archival-perks-list">`,
    ...model.activePerks.map((item) => `  <li>${highlightDiscountCodes(escapeHtml(item))}</li>`),
    `</ul>`,
  ];
  if (model.nextTiers.length > 0) {
    parts.push(`<div class="archival-perks-next">`);
    for (const next of model.nextTiers) {
      parts.push(
        `  <p class="archival-perks-next-item"><strong>${escapeHtml(next.label)}:</strong> ${highlightDiscountCodes(escapeHtml(next.detail))}</p>`
      );
    }
    parts.push(`</div>`);
  }
  if (model.comingSoonNote) {
    parts.push(`<p class="archival-perks-footnote">${highlightDiscountCodes(escapeHtml(model.comingSoonNote))}</p>`);
  }
  return parts.join("\n");
}

/**
 * Render the minimalist archival geometric astrolabe & crescent emblem SVG
 * for the calm `.archival-account-sheet` header (thin 1px strokes, zero glow/emboss).
 */
export function renderArchivalAccountEmblemSvg({ size = 34, strokeOpacity = 0.74 } = {}) {
  const safeSize = typeof size === "number" && Number.isFinite(size) && size > 0 ? Math.round(size) : 34;
  const op =
    typeof strokeOpacity === "number" && Number.isFinite(strokeOpacity) && strokeOpacity >= 0 && strokeOpacity <= 1
      ? strokeOpacity
      : 0.74;
  const subtleOp = Number((op * 0.48).toFixed(3));

  return [
    `<svg class="archival-account-emblem-svg" data-archival-emblem="astrolabe-crescent" viewBox="0 0 36 36" width="${safeSize}" height="${safeSize}" aria-hidden="true" focusable="false">`,
    `  <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" stroke-width="1" stroke-opacity="${subtleOp}" vector-effect="non-scaling-stroke" />`,
    `  <circle cx="18" cy="18" r="11.2" fill="none" stroke="currentColor" stroke-width="1" stroke-opacity="${op}" vector-effect="non-scaling-stroke" />`,
    `  <line x1="18" y1="1.5" x2="18" y2="5.6" stroke="currentColor" stroke-width="1" stroke-opacity="${op}" stroke-linecap="round" vector-effect="non-scaling-stroke" />`,
    `  <line x1="18" y1="30.4" x2="18" y2="34.5" stroke="currentColor" stroke-width="1" stroke-opacity="${op}" stroke-linecap="round" vector-effect="non-scaling-stroke" />`,
    `  <line x1="1.5" y1="18" x2="5.6" y2="18" stroke="currentColor" stroke-width="1" stroke-opacity="${op}" stroke-linecap="round" vector-effect="non-scaling-stroke" />`,
    `  <line x1="30.4" y1="18" x2="34.5" y2="18" stroke="currentColor" stroke-width="1" stroke-opacity="${op}" stroke-linecap="round" vector-effect="non-scaling-stroke" />`,
    `  <path d="M20.4 12.1 A6.2 6.2 0 1 0 20.4 23.9 A4.9 4.9 0 1 1 20.4 12.1 Z" fill="none" stroke="currentColor" stroke-width="1" stroke-opacity="${op}" stroke-linejoin="round" vector-effect="non-scaling-stroke" />`,
    `  <circle cx="22.8" cy="18" r="1.05" fill="currentColor" fill-opacity="${op}" />`,
    `</svg>`,
  ].join("\n");
}

export function createHeavensAccountDrawer({
  drawerEl,
  backdropEl,
  openBtns = [],
  closeBtn = null,
  entitlements = null,
  onOpen = null,
  onOpenTiers = null,
  onProfileLoaded = null,
  onAuthChange = null,
  getSavedChartsCount = null,
  getSavedCharts = null,
  onSelectSavedChart = null,
  onDeleteSavedChart = null,
  onManageBirthCharts = null,
  onEraseLocalData = null,
  onOpenStorefront = null,
} = {}) {
  if (!drawerEl) {
    return { open() {}, close() {}, isOpen: () => false, sync() {} };
  }

  let isOpen = false;
  let busy = false;
  let deleteConfirmArmed = false;
  let eraseLocalConfirmArmed = false;
  let armedChartDeleteId = null;
  let emailAuthMode = "magic"; // "magic" | "signin" | "signup"
  let otpSent = false;
  let lastFocusedEl = null;

  const emblemHostEl = drawerEl.querySelector("#account-archival-emblem");
  if (emblemHostEl && !emblemHostEl.querySelector("svg")) {
    emblemHostEl.innerHTML = renderArchivalAccountEmblemSvg();
  }

  const scrollEl = drawerEl.querySelector(".archival-account-scroll");
  const userSummaryEl = drawerEl.querySelector("#account-user-summary");
  const tierSummaryEl = drawerEl.querySelector("#account-tier-summary");
  const tierPerksEl = drawerEl.querySelector("#account-tier-perks");
  const savedChartsSummaryEl = drawerEl.querySelector("#account-saved-charts-summary");
  const savedChartsListEl = drawerEl.querySelector("#account-saved-charts-list");
  const btnManageCharts = drawerEl.querySelector("#btn-account-manage-charts");
  const signedOutBlock = drawerEl.querySelector("#account-signed-out-block");
  const signedInBlock = drawerEl.querySelector("#account-signed-in-block");
  const btnApple = drawerEl.querySelector("#btn-account-apple");
  const btnGoogle = drawerEl.querySelector("#btn-account-google");
  const btnFacebook = drawerEl.querySelector("#btn-account-facebook");
  const btnX = drawerEl.querySelector("#btn-account-x");
  const modeTabs = Array.from(drawerEl.querySelectorAll("[data-account-mode]"));
  const emailForm = drawerEl.querySelector("#account-email-form");
  const usernameInput = drawerEl.querySelector("#account-username-input");
  const emailInput = drawerEl.querySelector("#account-email-input");
  const passwordInput = drawerEl.querySelector("#account-password-input");
  const otpInput = drawerEl.querySelector("#account-otp-input");
  const btnEmailSubmit = drawerEl.querySelector("#btn-account-email-submit");
  const btnEmailModeToggle = drawerEl.querySelector("#btn-account-mode-toggle");
  const btnSignOut = drawerEl.querySelector("#btn-account-signout");
  const btnRestore = drawerEl.querySelector("#btn-account-restore");
  const btnDelete = drawerEl.querySelector("#btn-account-delete");
  const btnOpenTiers = drawerEl.querySelector("#btn-account-open-tiers");
  const btnOpenShop = drawerEl.querySelector("#btn-account-open-shop");
  const btnPrivacySettings = drawerEl.querySelector("#btn-account-privacy-settings");
  const btnExportData = drawerEl.querySelector("#btn-account-export-data");
  const btnEraseLocal = drawerEl.querySelector("#btn-account-erase-local");
  const statusEl = drawerEl.querySelector("#account-status-msg");

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg || "";
  }

  function getAuth() {
    return typeof window !== "undefined" ? window.PathfindrAuth : null;
  }

  function clearCachedEntitlementState(reason = "signed_out") {
    entitlements?.setTier?.("free", { unlockedVia: reason });
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(ENTITLEMENT_STORAGE_KEY);
      }
    } catch {}
  }

  function sync() {
    const auth = getAuth();
    const user = auth?.currentUser || null;
    const entState = entitlements?.getState?.() || { tier: "free" };
    const perksModel = buildMembershipPerksModel({
      isSignedIn: Boolean(user),
      tier: entState.tier,
    });

    drawerEl.dataset.membershipLevel = perksModel.level;

    if (userSummaryEl) {
      const label = user
        ? (auth?.currentProfile?.display_name || user.email || auth?.currentProfile?.username || "Pathfindr Member")
        : "";
      userSummaryEl.textContent = user
        ? `Signed in as ${label}. Birth details and journal notes stay private on this device.`
        : "Exploring as Guest. Personal birth charts and journal notes stay private on this device.";
    }
    const shortIdentity = user
      ? String(
          auth?.currentProfile?.display_name ||
          auth?.currentProfile?.username ||
          (user.email ? user.email.split("@")[0] : "") ||
          "Member"
        ).trim().slice(0, 14)
      : "";
    const triggerSet = new Set(Array.isArray(openBtns) ? openBtns.filter(Boolean) : []);
    if (typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
      for (const el of document.querySelectorAll('[data-m-log-action="account"], [data-account-trigger="true"]')) {
        if (el) triggerSet.add(el);
      }
    }
    for (const btn of triggerSet) {
      btn.classList.toggle("is-signed-in", Boolean(user));
      btn.dataset.authState = user ? "signed_in" : "guest";
      const lbl = btn.querySelector(".account-btn-label");
      if (lbl) {
        lbl.textContent = user ? shortIdentity : "Sign In";
      }
      const stateEl = btn.querySelector(".m-log-item-state");
      if (stateEl) {
        stateEl.textContent = user ? "Signed in" : "Account";
      }
      btn.title = user
        ? `Signed in as ${auth?.currentProfile?.display_name || user.email || shortIdentity} · Account & Membership`
        : "Sign in to your account (required for live personalized Leda voice & sync)";
      btn.setAttribute("aria-label", btn.title);
    }
    if (tierSummaryEl) {
      tierSummaryEl.textContent = perksModel.tierSummaryText;
    }
    if (tierPerksEl) {
      tierPerksEl.innerHTML = renderMembershipPerksMarkup({
        isSignedIn: Boolean(user),
        tier: entState.tier,
      });
    }
    if (btnOpenTiers) {
      btnOpenTiers.classList.toggle("archival-quiet-link--accent", !perksModel.softenUpgradeAction);
      btnOpenTiers.textContent = perksModel.softenUpgradeAction
        ? "Explore All 10 Themes"
        : (isNativeIOS() ? "Pathfindr Pass & Upgrades" : "Membership & Upgrades");
    }
    if (savedChartsSummaryEl) {
      const chartsList = typeof getSavedCharts === "function" ? (getSavedCharts() || []) : null;
      const count = chartsList
        ? chartsList.length
        : (typeof getSavedChartsCount === "function" ? Math.max(0, Number(getSavedChartsCount()) || 0) : 0);
      const maxCharts = getMaxSavedBirthCharts(entitlements);
      savedChartsSummaryEl.textContent = maxCharts > 1
        ? `Saved Birth Charts: ${count} / ${maxCharts} on this device`
        : `Saved Birth Charts: ${count} / ${maxCharts} (Free)`;

      if (savedChartsListEl) {
        const rows = Array.isArray(chartsList) ? chartsList : [];
        savedChartsListEl.hidden = rows.length === 0;
        savedChartsListEl.innerHTML = "";
        for (const c of rows) {
          const cid = String(c.chartId || `${c.firstName || ""}|${c.dateStr || ""}`);
          const displayName = String(c.firstName || c.titleLocation || c.dateStr || "Birth Chart").trim();
          const subLine = [c.dateStr || "", c.label || c.titleLocation || ""].filter(Boolean).join(" \u00B7 ");
          const li = document.createElement("li");
          li.className = "archival-saved-chart-item";
          const isArmed = armedChartDeleteId === cid;
          li.innerHTML = `
            <div class="archival-saved-chart-meta">
              <strong class="archival-saved-chart-name">${escapeHtml(displayName)}</strong>
              ${subLine ? `<span class="archival-saved-chart-sub">${escapeHtml(subLine)}</span>` : ""}
            </div>
            <div class="archival-saved-chart-actions">
              <button type="button" class="archival-quiet-link" data-acct-chart-open="1">Open</button>
              <button type="button" class="archival-quiet-link archival-quiet-link--danger" data-acct-chart-del="1">${isArmed ? "Confirm Remove" : "Remove"}</button>
            </div>
          `;
          li.querySelector("[data-acct-chart-open]")?.addEventListener("click", () => {
            armedChartDeleteId = null;
            setOpen(false);
            onSelectSavedChart?.(c);
          });
          li.querySelector("[data-acct-chart-del]")?.addEventListener("click", () => {
            if (armedChartDeleteId !== cid) {
              armedChartDeleteId = cid;
              setStatus(`Tap "Confirm Remove" to delete ${displayName} from this device.`);
              sync();
              return;
            }
            armedChartDeleteId = null;
            onDeleteSavedChart?.(c);
            setStatus(`Removed ${displayName} from this device.`);
            sync();
          });
          savedChartsListEl.appendChild(li);
        }
      }
    }
    if (signedOutBlock) signedOutBlock.hidden = Boolean(user);
    if (signedInBlock) signedInBlock.hidden = !user;

    for (const tab of modeTabs) {
      const active = tab.dataset.accountMode === emailAuthMode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    }

    if (usernameInput) usernameInput.hidden = emailAuthMode !== "signup";
    if (passwordInput) {
      const needsPassword = emailAuthMode === "signin" || emailAuthMode === "signup";
      passwordInput.hidden = !needsPassword;
      passwordInput.required = needsPassword;
      passwordInput.autocomplete = emailAuthMode === "signup" ? "new-password" : "current-password";
    }
    if (otpInput) {
      otpInput.hidden = !(emailAuthMode === "magic" && otpSent);
    }
    if (btnEmailSubmit) {
      if (emailAuthMode === "magic") {
        btnEmailSubmit.textContent = otpSent ? "Verify 6-Digit Code" : "Email One-Click Sign-In Link";
      } else if (emailAuthMode === "signup") {
        btnEmailSubmit.textContent = "Create Account";
      } else {
        btnEmailSubmit.textContent = "Sign In with Email";
      }
    }
    if (btnEmailModeToggle) {
      if (emailAuthMode === "magic") {
        btnEmailModeToggle.textContent = "Use Password";
      } else if (emailAuthMode === "signin") {
        btnEmailModeToggle.textContent = "New here? Create Account";
      } else {
        btnEmailModeToggle.textContent = "Use Magic Link";
      }
    }
    if (!user) {
      deleteConfirmArmed = false;
      if (btnDelete) btnDelete.textContent = "Delete Account";
    }
  }

  async function ensureAuthReady() {
    const auth = getAuth();
    if (!auth) {
      setStatus("Account services are unavailable offline. Your local sky & charts remain available.");
      return null;
    }
    if (!auth.initialized && typeof auth.init === "function") {
      try { await auth.init(); } catch {}
    }
    if (!auth.client) {
      setStatus("Unable to reach authentication server right now. Check your connection and retry.");
      return null;
    }
    return auth;
  }

  function handleEscapeKey(e) {
    if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      setOpen(false);
    }
  }

  function setOpen(next) {
    const nextOpen = Boolean(next);
    if (nextOpen === isOpen && drawerEl.hidden === !nextOpen) return;
    isOpen = nextOpen;
    if (isOpen && typeof onOpen === "function") onOpen();
    if (isOpen && typeof document !== "undefined") {
      lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    drawerEl.hidden = !isOpen;
    if (backdropEl) backdropEl.hidden = !isOpen;
    if (typeof window !== "undefined") {
      if (isOpen) {
        window.addEventListener("keydown", handleEscapeKey);
      } else {
        window.removeEventListener("keydown", handleEscapeKey);
      }
    }
    if (isOpen) {
      deleteConfirmArmed = false;
      eraseLocalConfirmArmed = false;
      armedChartDeleteId = null;
      if (btnDelete) btnDelete.textContent = "Delete Account";
      if (btnEraseLocal) btnEraseLocal.textContent = "Erase Local Data";
      setStatus("");
      sync();
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => {
          const focusTarget = closeBtn || drawerEl.querySelector("button:not([hidden]), input:not([hidden])");
          focusTarget?.focus?.({ preventScroll: true });
        });
      }
    } else if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      try { lastFocusedEl.focus({ preventScroll: true }); } catch {}
      lastFocusedEl = null;
    }
  }

  for (const btn of openBtns) {
    btn?.addEventListener("click", () => setOpen(true));
  }
  closeBtn?.addEventListener("click", () => setOpen(false));
  backdropEl?.addEventListener("click", () => setOpen(false));
  drawerEl.addEventListener("click", (e) => {
    if (e.target === drawerEl || e.target === scrollEl) {
      setOpen(false);
    }
  });

  async function startSocialSignIn(providerLabel, invokeFn) {
    if (busy) return;
    busy = true;
    try {
      if (!isNativeIOS()) {
        window.PathfindrTelemetry?.track?.("heavens_signin_started", {
          provider: String(providerLabel || "social").toLowerCase(),
          surface: "account_drawer",
        }, { funnelStep: "heavens_signin_started", urgent: true });
      }
    } catch {}
    setStatus(`Opening Sign in with ${providerLabel}\u2026`);
    try {
      const auth = await ensureAuthReady();
      if (!auth) return;
      const res = await invokeFn(auth);
      if (!res?.success) setStatus(res?.error || `${providerLabel} sign-in did not complete.`);
      else if (res?.nativeApple) setStatus("Signed in with Apple.");
      else setStatus(`Redirecting to ${providerLabel} sign-in\u2026`);
    } finally {
      busy = false;
      sync();
    }
  }

  btnApple?.addEventListener("click", () => startSocialSignIn("Apple", (auth) => auth.signInWithApple()));
  btnGoogle?.addEventListener("click", () => startSocialSignIn("Google", (auth) => auth.signInWithGoogle()));
  btnFacebook?.addEventListener("click", () => startSocialSignIn("Facebook", (auth) => auth.signInWithFacebook()));
  btnX?.addEventListener("click", () => startSocialSignIn("X", (auth) => auth.signInWithX()));

  for (const tab of modeTabs) {
    tab.addEventListener("click", () => {
      const nextMode = tab.dataset.accountMode;
      if (nextMode === "magic" || nextMode === "signin" || nextMode === "signup") {
        emailAuthMode = nextMode;
        if (nextMode !== "magic") otpSent = false;
        setStatus("");
        sync();
      }
    });
  }

  btnEmailModeToggle?.addEventListener("click", () => {
    if (emailAuthMode === "magic") emailAuthMode = "signin";
    else if (emailAuthMode === "signin") emailAuthMode = "signup";
    else emailAuthMode = "magic";
    if (emailAuthMode !== "magic") otpSent = false;
    setStatus("");
    sync();
  });

  emailForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const email = String(emailInput?.value || "").trim();
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

    if (emailAuthMode === "magic") {
      if (!isValidEmail) {
        setStatus("Enter a valid email address.");
        return;
      }
      try {
        if (!isNativeIOS()) {
          window.PathfindrTelemetry?.track?.("heavens_signin_started", {
            provider: "email_magic",
            surface: "account_drawer",
          }, { funnelStep: "heavens_signin_started", urgent: true });
        }
      } catch {}
      const otpCode = String(otpInput?.value || "").trim();
      busy = true;
      if (btnEmailSubmit) btnEmailSubmit.disabled = true;
      try {
        const auth = await ensureAuthReady();
        if (!auth) return;
        if (otpSent && otpCode) {
          setStatus("Verifying code\u2026");
          const res = await auth.verifyEmailOtp(email, otpCode);
          if (res?.success) {
            if (otpInput) otpInput.value = "";
            otpSent = false;
            setStatus("Signed in cleanly.");
            if (isNativeIOS()) {
              await entitlements?.refreshNativeEntitlements?.();
            } else {
              await entitlements?.restorePurchases?.();
            }
          } else {
            setStatus(res?.error || "Verification code did not match.");
          }
        } else {
          setStatus("Sending one-click sign-in link\u2026");
          const res = await auth.signInWithMagicLink(email);
          if (res?.success) {
            otpSent = true;
            setStatus("Check your inbox for your one-click link or 6-digit code.");
          } else {
            setStatus(res?.error || "Could not send sign-in link right now.");
          }
        }
      } finally {
        busy = false;
        if (btnEmailSubmit) btnEmailSubmit.disabled = false;
        sync();
      }
      return;
    }

    const password = String(passwordInput?.value || "");
    const username = String(usernameInput?.value || "").trim() || email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20) || "stargazer";
    if (!isValidEmail || password.length < 6) {
      setStatus("Enter a valid email and password (6+ characters).");
      return;
    }
    try {
      if (!isNativeIOS()) {
        window.PathfindrTelemetry?.track?.("heavens_signin_started", {
          provider: emailAuthMode === "signup" ? "email_signup" : "email_password",
          surface: "account_drawer",
        }, { funnelStep: "heavens_signin_started", urgent: true });
      }
    } catch {}
    busy = true;
    if (btnEmailSubmit) btnEmailSubmit.disabled = true;
    setStatus(emailAuthMode === "signup" ? "Creating account\u2026" : "Signing in\u2026");
    try {
      const auth = await ensureAuthReady();
      if (!auth) return;
      const res = emailAuthMode === "signup" && typeof auth.signUp === "function"
        ? await auth.signUp(email, password, username)
        : await auth.login(email, password);
      if (res?.success) {
        if (passwordInput) passwordInput.value = "";
        setStatus(emailAuthMode === "signup" ? "Account created! Check your inbox if confirmation is required." : "Signed in cleanly.");
        if (isNativeIOS()) {
          await entitlements?.refreshNativeEntitlements?.();
        } else {
          await entitlements?.restorePurchases?.();
        }
      } else {
        setStatus(res?.error || (emailAuthMode === "signup" ? "Could not create account." : "Sign-in failed. Verify your email and password."));
      }
    } finally {
      busy = false;
      if (btnEmailSubmit) btnEmailSubmit.disabled = false;
      sync();
    }
  });

  btnRestore?.addEventListener("click", async () => {
    if (busy || !entitlements) return;
    busy = true;
    setStatus("Restoring previous purchases\u2026");
    try {
      const res = await entitlements.restorePurchases();
      const tierLabel = isNativeIOS()
        ? (res.tier === "full_folio" ? "Pathfindr Pass" : (res.tier === "daily_oracle" ? "Guided Briefings" : res.tier.replace("_", " ")))
        : res.tier.replace("_", " ");
      setStatus(
        res.restored
          ? `Restored ${tierLabel} membership.`
          : (res.error || (isNativeIOS() ? "No prior App Store purchases found." : "No prior purchases found for this account."))
      );
    } finally {
      busy = false;
      sync();
    }
  });

  btnSignOut?.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    setStatus("Signing out\u2026");
    try {
      const auth = getAuth();
      if (auth?.logout) await auth.logout();
      clearCachedEntitlementState("signed_out");
      setStatus("Signed out.");
    } finally {
      busy = false;
      sync();
    }
  });

  btnDelete?.addEventListener("click", async () => {
    if (busy) return;
    const auth = await ensureAuthReady();
    if (!auth) return;
    if (typeof auth.showDeleteAccountModal === "function") {
      setOpen(false);
      auth.showDeleteAccountModal();
      return;
    }
    // Two-step inline confirmation fallback calling deleteAccount({ confirmed: true })
    if (!deleteConfirmArmed) {
      deleteConfirmArmed = true;
      btnDelete.textContent = "Confirm Permanent Account Deletion";
      setStatus("Tap again to permanently delete your account and personal data.");
      return;
    }
    busy = true;
    setStatus("Permanently deleting account\u2026");
    try {
      const res = await auth.deleteAccount({ confirmed: true });
      if (res?.success) {
        clearCachedEntitlementState("account_deleted");
        setStatus("Your account and personal data have been permanently deleted.");
      } else {
        setStatus(res?.error || "Could not delete account right now.");
      }
    } finally {
      busy = false;
      deleteConfirmArmed = false;
      btnDelete.textContent = "Delete Account";
      sync();
    }
  });

  btnOpenTiers?.addEventListener("click", () => {
    setOpen(false);
    if (typeof onOpenTiers === "function") onOpenTiers();
  });

  btnOpenShop?.addEventListener("click", () => {
    setOpen(false);
    if (typeof onOpenStorefront === "function") onOpenStorefront();
  });

  btnManageCharts?.addEventListener("click", () => {
    setOpen(false);
    if (typeof onManageBirthCharts === "function") onManageBirthCharts();
  });

  btnPrivacySettings?.addEventListener("click", () => {
    setOpen(false);
    if (typeof window !== "undefined" && typeof window.PathfindrConsent?.showPreferences === "function") {
      window.PathfindrConsent.showPreferences({ mode: "settings" });
    } else if (!isNativeIOS() && typeof window !== "undefined" && typeof window.PathfindrAds?.showPrivacyOptionsForm === "function") {
      window.PathfindrAds.showPrivacyOptionsForm();
    } else if (!isNativeIOS() && typeof window !== "undefined" && typeof window.PrintAds?.preferences === "function") {
      window.PrintAds.preferences();
    } else {
      setStatus(isNativeIOS() ? "Privacy settings are managed in your device settings." : "Privacy settings are managed in your browser or device settings.");
    }
  });

  btnExportData?.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    setStatus("Preparing your personal data export (JSON)\u2026");
    try {
      const localExport = typeof window !== "undefined" && typeof window.PathfindrConsent?.exportLocalDeviceData === "function"
        ? window.PathfindrConsent.exportLocalDeviceData()
        : { exportedAt: new Date().toISOString(), localStorageRecords: {} };

      let cloudExport = null;
      const auth = getAuth();
      if (auth?.currentUser && typeof auth.exportUserData === "function") {
        const res = await auth.exportUserData();
        if (res?.success) {
          cloudExport = res.data;
        }
      }

      const bundle = {
        service: "Pathfindr & Map of the Heavens",
        exported_at: new Date().toISOString(),
        account_data: cloudExport,
        local_device_data: localExport,
      };

      const jsonText = JSON.stringify(bundle, null, 2);
      const filename = `pathfindr-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([jsonText], { type: "application/json" });
      if (isNativeIOS()) {
        // Store prepared export so a fresh user-gesture tap on Share / Copy never fails WebKit gesture expiry after async cloud fetch!
        const shareExportPayload = async () => {
          let shared = false;
          try {
            const file = typeof File === "function" ? new File([blob], filename, { type: "application/json" }) : null;
            if (file && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
              await navigator.share({ title: "Pathfindr Personal Data Export", files: [file] });
              shared = true;
            } else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(jsonText);
              shared = true;
              setStatus("Copied your personal data export (JSON) to clipboard.");
            }
          } catch {}
          return shared;
        };
        const immediateShared = await shareExportPayload();
        if (immediateShared) {
          if (!statusEl?.textContent?.includes("clipboard")) {
            setStatus("Ready to save or share your personal data export (JSON).");
          }
        } else if (statusEl) {
          statusEl.textContent = "";
          const readySpan = document.createElement("span");
          readySpan.textContent = "Export ready. ";
          const tapBtn = document.createElement("button");
          tapBtn.type = "button";
          tapBtn.className = "archival-link-btn";
          tapBtn.textContent = "Tap to Share or Copy JSON";
          tapBtn.addEventListener("click", async () => {
            const ok = await shareExportPayload();
            if (!ok) setStatus("Email privacy@pathfindr.world for an emailed copy of your data export.");
          });
          statusEl.appendChild(readySpan);
          statusEl.appendChild(tapBtn);
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        setStatus(cloudExport ? "Exported your account and local device data (JSON)." : "Exported your local device data (JSON).");
      }
    } catch {
      setStatus("Could not generate export right now. Email privacy@pathfindr.world for assistance.");
    } finally {
      busy = false;
    }
  });

  btnEraseLocal?.addEventListener("click", () => {
    if (busy) return;
    if (!eraseLocalConfirmArmed) {
      eraseLocalConfirmArmed = true;
      btnEraseLocal.textContent = "Tap Again to Erase Local Data";
      setStatus("This clears saved local birth charts, preferences, and consent storage on this device.");
      return;
    }
    eraseLocalConfirmArmed = false;
    btnEraseLocal.textContent = "Erase Local Data";
    if (typeof window !== "undefined" && typeof window.PathfindrConsent?.eraseLocalDeviceData === "function") {
      const res = window.PathfindrConsent.eraseLocalDeviceData();
      setStatus(`Erased ${res.removedCount} local data records from this device.`);
    } else {
      try {
        for (const k of Object.keys(localStorage)) {
          if (/^(pathfindr|heavens|pf_)/i.test(k) && !k.startsWith("sb-")) localStorage.removeItem(k);
        }
      } catch {}
      setStatus("Erased local data from this device.");
    }
    if (typeof onEraseLocalData === "function") {
      try { onEraseLocalData(); } catch {}
    }
    sync();
  });

  // Stay synced with auth, entitlement & async StoreKit product loads
  entitlements?.onChange?.(() => sync());
  if (typeof window !== "undefined") {
    window.addEventListener("pathfindr:products-loaded", () => sync());
  }
  if (typeof window !== "undefined") {
    const bindAuthListener = () => {
      const auth = getAuth();
      if (auth && typeof auth.onAuthStateChange === "function" && !auth.__heavensDrawerBound) {
        auth.__heavensDrawerBound = true;
        auth.onAuthStateChange((event, payload) => {
          if (event === "ACCOUNT_DELETED") {
            clearCachedEntitlementState("account_deleted");
          } else if (event === "SIGNED_OUT") {
            clearCachedEntitlementState("signed_out");
          } else if (event === "AUTH_ERROR" && payload?.error) {
            setStatus(payload.error);
          } else if (event === "PROFILE_LOADED") {
            const loadedProfile = payload?.profile || auth.currentProfile || null;
            if (typeof entitlements?.syncFromServerProfile === "function") {
              entitlements.syncFromServerProfile(loadedProfile, { source: "profile_sync" });
            } else {
              const hasFull = Boolean(auth.hasHeavensFullFolio?.());
              const hasOracle = Boolean(auth.hasHeavensDailyOracle?.());
              entitlements?.applyPaymentsEntitlementResult?.(
                { hasFullFolio: hasFull, hasDailyOracle: hasOracle },
                "profile_sync",
                { authoritative: true }
              );
            }
            const consentState = window.PathfindrConsent?.getState?.();
            if (consentState?.decided && typeof auth.recordPrivacyConsent === "function") {
              const userId = auth.currentUser?.id || loadedProfile?.id || "";
              const nextSig = buildConsentSyncSignature(userId, consentState);
              let prevSig = null;
              try {
                if (typeof localStorage !== "undefined") {
                  prevSig = localStorage.getItem(CONSENT_SYNCED_SIG_STORAGE_KEY);
                }
              } catch {}
              if (nextSig && nextSig !== prevSig) {
                Promise.resolve(auth.recordPrivacyConsent(consentState))
                  .then((res) => {
                    if (res === undefined || res?.success !== false) {
                      try {
                        if (typeof localStorage !== "undefined") {
                          localStorage.setItem(CONSENT_SYNCED_SIG_STORAGE_KEY, nextSig);
                        }
                      } catch {}
                    }
                  })
                  .catch(() => {});
              }
            }
            if (typeof onProfileLoaded === "function") {
              onProfileLoaded(payload?.profile || auth.currentProfile || null);
            }
          }
          if (typeof onAuthChange === "function") {
            try { onAuthChange(event, payload, auth.currentUser || null); } catch {}
          }
          sync();
        });
      }
    };
    bindAuthListener();
    window.addEventListener("load", bindAuthListener, { once: true });
  }

  sync();
  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    isOpen: () => isOpen,
    sync,
  };
}
