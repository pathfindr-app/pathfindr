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

import { HEAVENS_PRICING, getMaxSavedBirthCharts } from "./entitlements.js";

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
  onManageBirthCharts = null,
} = {}) {
  if (!drawerEl) {
    return { open() {}, close() {}, isOpen: () => false, sync() {} };
  }

  let isOpen = false;
  let busy = false;
  let deleteConfirmArmed = false;
  let eraseLocalConfirmArmed = false;
  let emailAuthMode = "magic"; // "magic" | "signin" | "signup"
  let otpSent = false;
  let lastFocusedEl = null;

  const emblemHostEl = drawerEl.querySelector("#account-archival-emblem");
  if (emblemHostEl && !emblemHostEl.querySelector("svg")) {
    emblemHostEl.innerHTML = renderArchivalAccountEmblemSvg();
  }

  const userSummaryEl = drawerEl.querySelector("#account-user-summary");
  const tierSummaryEl = drawerEl.querySelector("#account-tier-summary");
  const savedChartsSummaryEl = drawerEl.querySelector("#account-saved-charts-summary");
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
        localStorage.removeItem("pathfindr_heavens_entitlement_v1");
      }
    } catch {}
  }

  function sync() {
    const auth = getAuth();
    const user = auth?.currentUser || null;
    const entState = entitlements?.getState?.() || { tier: "free" };
    const tierMeta = HEAVENS_PRICING.tiers[entState.tier] || HEAVENS_PRICING.tiers.free;

    if (userSummaryEl) {
      const label = user
        ? (auth?.currentProfile?.display_name || user.email || auth?.currentProfile?.username || "Pathfindr Member")
        : "";
      userSummaryEl.textContent = user
        ? `Signed in as ${label} — birth details remain strictly on this device.`
        : "Exploring as Guest — Tonight\u2019s live sky, local client charts, and White-Label print exports stay strictly on this device; sign in free to cast your personal Birth Sky.";
    }
    const shortIdentity = user
      ? String(
          auth?.currentProfile?.display_name ||
          auth?.currentProfile?.username ||
          (user.email ? user.email.split("@")[0] : "") ||
          "Member"
        ).trim().slice(0, 14)
      : "";
    for (const btn of openBtns) {
      if (!btn) continue;
      btn.classList.toggle("is-signed-in", Boolean(user));
      btn.dataset.authState = user ? "signed_in" : "guest";
      const lbl = btn.querySelector(".account-btn-label");
      if (lbl) {
        lbl.textContent = user ? shortIdentity : "Sign In";
      }
      btn.title = user
        ? `Signed in as ${auth?.currentProfile?.display_name || user.email || shortIdentity} · Account & Membership`
        : "Sign in to your account (required for live personalized Leda voice & sync)";
      btn.setAttribute("aria-label", btn.title);
    }
    if (tierSummaryEl) {
      tierSummaryEl.textContent = `Membership: ${tierMeta.name} (${tierMeta.priceLabel || tierMeta.monthlyLabel})`;
    }
    if (savedChartsSummaryEl) {
      const count = typeof getSavedChartsCount === "function" ? Math.max(0, Number(getSavedChartsCount()) || 0) : 0;
      const maxCharts = getMaxSavedBirthCharts(entitlements);
      savedChartsSummaryEl.textContent = maxCharts > 1
        ? `Saved Birth Charts: ${count} / ${maxCharts} on this device`
        : `Saved Birth Charts: ${count} / ${maxCharts} (Free)`;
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

  async function startSocialSignIn(providerLabel, invokeFn) {
    if (busy) return;
    busy = true;
    try {
      window.PathfindrTelemetry?.track?.("heavens_signin_started", {
        provider: String(providerLabel || "social").toLowerCase(),
        surface: "account_drawer",
      }, { funnelStep: "heavens_signin_started", urgent: true });
    } catch {}
    setStatus(`Opening Sign in with ${providerLabel}\u2026`);
    try {
      const auth = await ensureAuthReady();
      if (!auth) return;
      const res = await invokeFn(auth);
      if (!res?.success) setStatus(res?.error || `${providerLabel} sign-in did not complete.`);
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
        window.PathfindrTelemetry?.track?.("heavens_signin_started", {
          provider: "email_magic",
          surface: "account_drawer",
        }, { funnelStep: "heavens_signin_started", urgent: true });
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
            await entitlements?.restorePurchases?.();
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
      window.PathfindrTelemetry?.track?.("heavens_signin_started", {
        provider: emailAuthMode === "signup" ? "email_signup" : "email_password",
        surface: "account_drawer",
      }, { funnelStep: "heavens_signin_started", urgent: true });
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
        await entitlements?.restorePurchases?.();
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
      setStatus(
        res.restored
          ? `Restored ${res.tier.replace("_", " ")} membership.`
          : (res.error || "No prior purchases found for this account.")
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

  btnManageCharts?.addEventListener("click", () => {
    setOpen(false);
    if (typeof onManageBirthCharts === "function") onManageBirthCharts();
  });

  btnPrivacySettings?.addEventListener("click", () => {
    setOpen(false);
    if (typeof window !== "undefined" && typeof window.PathfindrConsent?.showPreferences === "function") {
      window.PathfindrConsent.showPreferences({ mode: "settings" });
    } else if (typeof window !== "undefined" && typeof window.PathfindrAds?.showPrivacyOptionsForm === "function") {
      window.PathfindrAds.showPrivacyOptionsForm();
    } else if (typeof window !== "undefined" && typeof window.PrintAds?.preferences === "function") {
      window.PrintAds.preferences();
    } else {
      setStatus("Privacy settings are managed in your browser or device settings.");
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

      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pathfindr-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatus(cloudExport ? "Exported your account and local device data (JSON)." : "Exported your local device data (JSON).");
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
      try { localStorage.clear(); sessionStorage.clear(); } catch {}
      setStatus("Erased local data from this device.");
    }
    sync();
  });

  // Stay synced with auth & entitlement state changes
  entitlements?.onChange?.(() => sync());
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
              auth.recordPrivacyConsent(consentState).catch?.(() => {});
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
