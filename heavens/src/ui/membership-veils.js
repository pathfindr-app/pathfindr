/**
 * Map of the Heavens — Minimal Containerless Membership, Birth-Gate & Theme-Preview Veils
 * =======================================================================================
 * Strictly box-free, pill-free, container-free esoteric design:
 *   - Pure EB Garamond typography, 1px engraved gold hairlines, astrolabe line-art SVG,
 *     and underlined hairline actions floating over a calm frosted-blur sky backdrop.
 *   - Decoupled 100% from the physical Print & Merch checkout drawer (`#heavens-order-drawer`).
 *   - Full Apple App Store & Google Play compliance:
 *     - Sign in with Apple alongside Google & Email Magic Link (Apple Guideline 4.8).
 *     - Visible Restore Purchases + non-trapping sample preview (Apple 3.1.1 & 5.1.1(v)).
 *     - Clear billing disclosures, on-device birth privacy guarantee, Privacy/Terms/Retention links.
 */

import { HEAVENS_PRICING, getDigitalDisplayPrice, isNativeIOS, resolveHeavensApiUrl } from "./entitlements.js";
import { renderArchivalAccountEmblemSvg } from "./account-drawer.js";

export const PENDING_BIRTH_AUTH_STORAGE_KEY = "pathfindr_pending_birth_after_auth_v1";
export const PENDING_GUEST_BIRTH_STORAGE_KEY = "pathfindr_pending_guest_birth_v1";
export const PENDING_INVITE_STORAGE_KEY = "pathfindr_pending_invite_code_v1";
const INVITE_CODE_RE = /^[A-Z0-9_-]{3,40}$/;

export function normalizeClientInviteCode(raw) {
  const s = String(raw || "").trim().toUpperCase();
  return INVITE_CODE_RE.test(s) ? s : null;
}

export function getPendingInviteCode() {
  try {
    if (typeof localStorage === "undefined") return null;
    return normalizeClientInviteCode(localStorage.getItem(PENDING_INVITE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function setPendingInviteCode(raw) {
  const code = normalizeClientInviteCode(raw);
  if (!code) return null;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(PENDING_INVITE_STORAGE_KEY, code);
    }
  } catch {}
  return code;
}

export function clearPendingInviteCode() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    }
  } catch {}
}

export function captureInviteCodeFromLocation(searchStr = null) {
  if (isNativeIOS()) {
    return { code: null, capturedFromUrl: false };
  }
  try {
    const rawSearch = typeof searchStr === "string"
      ? searchStr
      : (typeof window !== "undefined" ? window.location?.search || "" : "");
    const sp = new URLSearchParams(rawSearch);
    const fromUrl = normalizeClientInviteCode(sp.get("invite") || sp.get("invite_code"));
    if (fromUrl) {
      setPendingInviteCode(fromUrl);
      return { code: fromUrl, capturedFromUrl: true };
    }
  } catch {}
  const stored = getPendingInviteCode();
  return { code: stored, capturedFromUrl: false };
}

export function resolveInviteApiUrl(code = null) {
  const qs = code ? `?code=${encodeURIComponent(code)}` : "";
  return resolveHeavensApiUrl(`/api/heavens-redeem-invite${qs}`);
}

const FEATURE_LOCK_COPY = Object.freeze({
  all_finishes: {
    context: "All 10 themes (with more added regularly) unlock with Early Access.",
  },
  all_veils: {
    context: "Figures and Veiled are free for everyone. Stars, Planets & Focus sky veils unlock with Early Access.",
  },
  unlimited_profiles: {
    context: "You get 1 personal birth chart free on this device. Unlock up to 10 saved birth charts for family and friends with Early Access.",
  },
  full_time_travel: {
    context: "Multi-day, 30-day & yearly time travel unlocks with Early Access.",
  },
  all_guide_lessons: {
    context: "Leda\u2019s App Guide & Intro to Astrology 101 (all 6 lessons) unlock with Early Access.",
  },
  daily_ai_oracle: {
    context: "Guided animated & narrated daily briefings are coming soon in our upcoming monthly tier.",
  },
  synastry: {
    context: "Synastry & guided animated chart walkthroughs are coming soon in our upcoming monthly tier.",
  },
});

const IOS_FEATURE_LOCK_COPY = Object.freeze({
  all_finishes: {
    context: "All 10 sky themes unlock with Pathfindr Pass.",
  },
  all_veils: {
    context: "Figures and Veiled are free for everyone. Stars, Planets & Focus sky veils unlock with Pathfindr Pass.",
  },
  unlimited_profiles: {
    context: "You get 1 personal birth chart free on this device. Unlock up to 10 saved birth charts for family and friends with Pathfindr Pass.",
  },
  full_time_travel: {
    context: "Multi-day, 30-day & yearly time travel unlocks with Pathfindr Pass.",
  },
  all_guide_lessons: {
    context: "Leda\u2019s App Guide & Intro to Astrology 101 (all 6 lessons) unlock with Pathfindr Pass.",
  },
});

export function describeLockedFeatureContext(lockInfo = null, getThemeMeta = null) {
  const nativeIOS = isNativeIOS();
  if (!lockInfo || typeof lockInfo !== "object") {
    return nativeIOS
      ? "One-time unlock gives you all 10 sky themes, all sky veils, up to 10 saved birth charts, full time travel, and all 6 Leda lessons."
      : "One quiet pass unlocks all 10 themes (more added regularly), up to 10 saved birth charts, full Tarot veils, and 10% lifetime store savings.";
  }
  if (lockInfo.presetId) {
    const meta = typeof getThemeMeta === "function" ? getThemeMeta(lockInfo.presetId) : null;
    const themeName = lockInfo.label || meta?.fullLabel || meta?.name || "This theme";
    return nativeIOS
      ? `${themeName} is included in Pathfindr Pass \u2014 unlock all 10 sky themes forever.`
      : `${themeName} is part of Early Access — unlock all 10 themes (more added regularly) forever.`;
  }
  if (
    typeof lockInfo.reason === "string" &&
    lockInfo.reason.trim() &&
    lockInfo.reason.trim() !== "saved_charts_limit" &&
    !(nativeIOS && /Full\s+Folio|Early\s+Access|Coming\s+Soon|FOLIO10|ORACLE15|10%\s*(?:lifetime\s+)?store\s+savings|15%\s*off|Stripe|Google\s+Play|\$49\+|print\s+credit|free\s+for\s+life/i.test(lockInfo.reason))
  ) {
    return lockInfo.reason.trim();
  }
  if (nativeIOS) {
    const iosCopy = IOS_FEATURE_LOCK_COPY[lockInfo.featureKey];
    if (iosCopy?.context) return iosCopy.context;
    return "One-time unlock gives you all 10 sky themes, all sky veils, up to 10 saved birth charts, full time travel, and all 6 Leda lessons.";
  }
  const presetCopy = FEATURE_LOCK_COPY[lockInfo.featureKey];
  if (presetCopy?.context) return presetCopy.context;
  return "One quiet pass unlocks all 10 themes (more added regularly), up to 10 saved birth charts, full Tarot veils, and 10% lifetime store savings.";
}

function getAuth() {
  return typeof window !== "undefined" ? window.PathfindrAuth : null;
}

function isUserSignedIn() {
  const auth = getAuth();
  return Boolean(auth?.currentUser || auth?.isLoggedIn?.());
}

export function consumePendingBirthAfterAuth() {
  try {
    if (typeof sessionStorage === "undefined") return false;
    const raw = sessionStorage.getItem(PENDING_BIRTH_AUTH_STORAGE_KEY);
    if (!raw) return false;
    sessionStorage.removeItem(PENDING_BIRTH_AUTH_STORAGE_KEY);
    return raw === "1";
  } catch {
    return false;
  }
}

export function markPendingBirthAfterAuth() {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(PENDING_BIRTH_AUTH_STORAGE_KEY, "1");
    }
  } catch {}
}

export function stashPendingGuestBirthProfile(profile) {
  if (!profile || typeof profile !== "object" || !profile.dateStr) return false;
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(
        PENDING_GUEST_BIRTH_STORAGE_KEY,
        JSON.stringify({
          firstName: String(profile.firstName || "").trim(),
          dateStr: String(profile.dateStr || "").trim(),
          timeStr: String(profile.timeStr || "12:00:00").trim(),
          timeUnknown: Boolean(profile.timeUnknown),
          label: String(profile.label || "").trim(),
          locationName: String(profile.locationName || "").trim(),
          titleLocation: String(profile.titleLocation || "").trim(),
          latDeg: profile.latDeg,
          lonDeg: profile.lonDeg,
          ianaTz: profile.ianaTz || null,
          tzOffsetStr: profile.tzOffsetStr || null,
          tzLabel: profile.tzLabel || null,
          isSample: false,
        })
      );
      return true;
    }
  } catch {}
  return false;
}

export function peekPendingGuestBirthProfile() {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(PENDING_GUEST_BIRTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.dateStr) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function consumePendingGuestBirthProfile() {
  const prof = peekPendingGuestBirthProfile();
  clearPendingGuestBirthProfile();
  return prof;
}

export function clearPendingGuestBirthProfile() {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(PENDING_GUEST_BIRTH_STORAGE_KEY);
    }
  } catch {}
}

export function createHeavensMembershipVeils({
  upgradeVeilEl,
  birthGateVeilEl,
  whisperEl,
  inviteWhisperEl = null,
  entitlements,
  getThemeMeta = null,
  onOpen = null,
  onBirthAuthenticated = null,
  onPreviewSampleBirth = null,
  onWhisperHoverChange = null,
  onDismissWhisper = null,
  onInviteClaimed = null,
} = {}) {
  let upgradeOpen = false;
  let birthGateOpen = false;
  let upgradeBusy = false;
  let birthBusy = false;
  let upgradeOtpSent = false;
  let birthOtpSent = false;
  let activeLockInfo = null;
  let activeBirthIntent = "birth_mode";
  let lastFocusedEl = null;
  let activeWhisperOnUnlock = null;
  let inviteCodeExpanded = false;
  let inviteWhisperDismissed = false;
  let inviteRedeemInFlight = false;
  let activeInviteMeta = null;

  // Render astrolabe emblems cleanly if hosts exist
  for (const host of [
    upgradeVeilEl?.querySelector("[data-veil-emblem]"),
    birthGateVeilEl?.querySelector("[data-veil-emblem]"),
  ]) {
    if (host && !host.querySelector("svg")) {
      host.innerHTML = renderArchivalAccountEmblemSvg({ size: 32, strokeOpacity: 0.76 });
    }
  }

  // Upgrade veil refs
  const upgradeScrollEl = upgradeVeilEl?.querySelector("#upgrade-veil-scroll");
  const upgradeCloseBtn = upgradeVeilEl?.querySelector("#btn-upgrade-veil-close");
  const upgradeNotNowBtn = upgradeVeilEl?.querySelector("#btn-upgrade-not-now");
  const upgradeNotNowMobileBtn = upgradeVeilEl?.querySelector("#btn-upgrade-not-now-mobile");
  const upgradeContextEl = upgradeVeilEl?.querySelector("#upgrade-veil-context");
  const upgradeTierStatusEl = upgradeVeilEl?.querySelector("#upgrade-veil-tier-status");
  const upgradeOfferPriceEl = upgradeVeilEl?.querySelector("#upgrade-offer-price");
  const upgradeAuthBlockEl = upgradeVeilEl?.querySelector("#upgrade-veil-auth-block");
  const upgradeAppleBtn = upgradeVeilEl?.querySelector("#btn-upgrade-apple");
  const upgradeGoogleBtn = upgradeVeilEl?.querySelector("#btn-upgrade-google");
  const upgradeFacebookBtn = upgradeVeilEl?.querySelector("#btn-upgrade-facebook");
  const upgradeXBtn = upgradeVeilEl?.querySelector("#btn-upgrade-x");
  const upgradeEmailToggleBtn = upgradeVeilEl?.querySelector("#btn-upgrade-email-toggle");
  const upgradeEmailForm = upgradeVeilEl?.querySelector("#upgrade-veil-email-form");
  const upgradeEmailInput = upgradeVeilEl?.querySelector("#upgrade-veil-email");
  const upgradeOtpInput = upgradeVeilEl?.querySelector("#upgrade-veil-otp");
  const upgradeEmailSubmitBtn = upgradeVeilEl?.querySelector("#btn-upgrade-email-submit");
  const upgradeCheckoutBtn = upgradeVeilEl?.querySelector("#btn-upgrade-early-access");
  const upgradeCheckoutMobileBtn = upgradeVeilEl?.querySelector("#btn-upgrade-early-access-mobile");
  const upgradeRestoreBtn = upgradeVeilEl?.querySelector("#btn-upgrade-restore");
  const upgradeRestoreMobileBtn = upgradeVeilEl?.querySelector("#btn-upgrade-restore-mobile");
  const upgradeStatusEl = upgradeVeilEl?.querySelector("#upgrade-veil-status");
  const upgradeDisclosureEl = upgradeVeilEl?.querySelector(".veil-disclosure");
  const upgradeInviteBlockEl = upgradeVeilEl?.querySelector(".veil-invite-block");
  const upgradeInviteToggleBtn = upgradeVeilEl?.querySelector("#btn-upgrade-invite-toggle");
  const upgradeInviteForm = upgradeVeilEl?.querySelector("#upgrade-veil-invite-form");
  const upgradeInviteInput = upgradeVeilEl?.querySelector("#upgrade-veil-invite-code");
  const upgradeInviteSubmitBtn = upgradeVeilEl?.querySelector("#btn-upgrade-invite-submit");
  const upgradePlateBtns = Array.from(upgradeVeilEl?.querySelectorAll("[data-veil-preset]") || []);
  const upgradeVeilPreviewBtns = Array.from(upgradeVeilEl?.querySelectorAll("[data-veil-preview-src]") || []);
  const upgradeSpotlightImg = upgradeVeilEl?.querySelector("#upgrade-spotlight-img");
  const upgradeSpotlightName = upgradeVeilEl?.querySelector("#upgrade-spotlight-name");
  const upgradeSpotlightNote = upgradeVeilEl?.querySelector("#upgrade-spotlight-note");

  // Invite active whisper refs
  const inviteWhisperTextEl = inviteWhisperEl?.querySelector("#invite-active-whisper-text");
  const inviteWhisperCtaBtn = inviteWhisperEl?.querySelector("#btn-invite-active-claim");
  const inviteWhisperDismissBtn = inviteWhisperEl?.querySelector("#btn-invite-active-dismiss");

  // Birth-gate veil refs
  const birthScrollEl = birthGateVeilEl?.querySelector("#birth-gate-scroll");
  const birthCloseBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-close");
  const birthStayBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-stay");
  const birthSampleBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-sample");
  const birthUpgradeLinkBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-early-access");
  const birthAppleBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-apple");
  const birthGoogleBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-google");
  const birthFacebookBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-facebook");
  const birthXBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-x");
  const birthEmailForm = birthGateVeilEl?.querySelector("#birth-gate-email-form");
  const birthEmailInput = birthGateVeilEl?.querySelector("#birth-gate-email");
  const birthOtpInput = birthGateVeilEl?.querySelector("#birth-gate-otp");
  const birthEmailSubmitBtn = birthGateVeilEl?.querySelector("#btn-birth-gate-email-submit");
  const birthHeadingEl = birthGateVeilEl?.querySelector("#birth-gate-heading");
  const birthSubtitleEl = birthGateVeilEl?.querySelector("#birth-gate-subtitle");
  const birthStatusEl = birthGateVeilEl?.querySelector("#birth-gate-status");

  // Theme preview whisper refs
  const whisperTextEl = whisperEl?.querySelector("#theme-preview-whisper-text");
  const whisperUnlockBtn = whisperEl?.querySelector("#btn-theme-preview-unlock");
  const whisperDismissBtn = whisperEl?.querySelector("#btn-theme-preview-dismiss");
  const whisperProgressEl = whisperEl?.querySelector("#theme-preview-whisper-progress");

  function setUpgradeStatus(msg) {
    if (upgradeStatusEl) upgradeStatusEl.textContent = msg || "";
  }

  function setBirthStatus(msg) {
    if (birthStatusEl) birthStatusEl.textContent = msg || "";
  }

  async function ensureAuthReady(setStatusFn) {
    const auth = getAuth();
    if (!auth) {
      setStatusFn("Account services are unavailable offline.");
      return null;
    }
    if (!auth.initialized && typeof auth.init === "function") {
      try { await auth.init(); } catch {}
    }
    if (!auth.client) {
      setStatusFn("Unable to reach authentication right now. Check your connection and retry.");
      return null;
    }
    return auth;
  }

  let upgradeEmailExpanded = false;

  function setUpgradeEmailExpanded(next) {
    upgradeEmailExpanded = Boolean(next);
    if (upgradeEmailForm) upgradeEmailForm.hidden = !upgradeEmailExpanded;
    if (upgradeEmailToggleBtn) {
      upgradeEmailToggleBtn.setAttribute("aria-expanded", String(upgradeEmailExpanded));
      upgradeEmailToggleBtn.classList.toggle("veil-text-link--accent", upgradeEmailExpanded);
    }
  }

  function selectShowcasePlate(presetId, { updateContext = false } = {}) {
    if (!upgradePlateBtns.length) return;
    for (const vBtn of upgradeVeilPreviewBtns) vBtn.classList.remove("is-active");
    const match =
      upgradePlateBtns.find((btn) => btn.dataset.veilPreset === presetId) ||
      upgradePlateBtns.find((btn) => btn.dataset.veilPreset === "GILDED_OBSIDIAN") ||
      upgradePlateBtns[0];
    if (!match) return;
    for (const btn of upgradePlateBtns) {
      const selected = btn === match;
      btn.classList.toggle("is-selected", selected);
      btn.setAttribute("aria-pressed", String(selected));
    }
    const label = match.dataset.veilLabel || "Gilded Obsidian";
    const src = match.dataset.veilSrc || "";
    const isFree = match.dataset.veilFree === "true";
    if (upgradeSpotlightImg && src) {
      upgradeSpotlightImg.src = src;
      upgradeSpotlightImg.alt = `${label} engraved sky plate`;
    }
    if (upgradeSpotlightName) {
      upgradeSpotlightName.textContent = label;
    }
    if (upgradeSpotlightNote) {
      upgradeSpotlightNote.textContent = isNativeIOS()
        ? (isFree
            ? "Included free with every sky. Unlock all 9 additional sky themes with Pathfindr Pass."
            : "Included in Pathfindr Pass. All 10 sky themes unlocked forever.")
        : (isFree
            ? "Included free with every sky. Unlock 9 more themes (more coming soon)."
            : "Unlocked with Early Access. All 10 themes forever, with more coming soon.");
    }
    if (updateContext && upgradeContextEl) {
      upgradeContextEl.textContent = isNativeIOS()
        ? (isFree
            ? `${label} is included free. Unlock all 9 additional sky themes with Pathfindr Pass.`
            : `${label} is included in Pathfindr Pass. Unlock all 10 sky themes forever.`)
        : (isFree
            ? `${label} is included free. Unlock all 9 remaining themes (more coming soon).`
            : `${label} is part of Early Access. Unlock all 10 themes (more coming soon) forever.`);
    }
  }

  function selectTarotVeilPreview(btn) {
    if (!btn) return;
    for (const pBtn of upgradePlateBtns) {
      pBtn.classList.remove("is-selected");
      pBtn.setAttribute("aria-pressed", "false");
    }
    for (const vBtn of upgradeVeilPreviewBtns) {
      vBtn.classList.toggle("is-active", vBtn === btn);
    }
    const src = btn.dataset.veilPreviewSrc || "";
    const label = btn.dataset.veilPreviewLabel || "Tarot Sky Veil";
    const note = btn.dataset.veilPreviewNote || "";
    if (upgradeSpotlightImg && src) {
      upgradeSpotlightImg.src = src;
      upgradeSpotlightImg.alt = `${label} full engraved Tarot plate`;
    }
    if (upgradeSpotlightName) upgradeSpotlightName.textContent = label;
    if (upgradeSpotlightNote && note) upgradeSpotlightNote.textContent = note;
    if (upgradeContextEl && note) upgradeContextEl.textContent = `${label}: ${note}`;
    if (upgradeScrollEl && typeof window !== "undefined" && window.innerWidth <= 1039) {
      upgradeScrollEl.scrollTo?.({ top: 0, behavior: "smooth" });
    }
  }

  function syncUpgradeUi() {
    if (!upgradeVeilEl) return;
    const signedIn = isUserSignedIn();
    const entState = entitlements?.getState?.() || { tier: "free" };
    const hasEarlyAccess = entState.tier === "full_folio" || entState.tier === "daily_oracle";
    const tierMeta = HEAVENS_PRICING.tiers[entState.tier] || HEAVENS_PRICING.tiers.free;
    const nativeIOS = isNativeIOS();
    const displayPrice = getDigitalDisplayPrice("heavens_full_folio");
    const folioPriceLabel = displayPrice.priceLabel;
    const folioShortPrice = displayPrice.shortPrice;

    if (upgradeDisclosureEl && nativeIOS) {
      upgradeDisclosureEl.textContent =
        "One-time App Store purchase with no recurring billing. Charged to your Apple Account. Use Restore Purchases anytime to sync across devices.";
    }
    if (nativeIOS && upgradeVeilEl) {
      const headingEl = upgradeVeilEl.querySelector("#upgrade-veil-heading");
      if (headingEl) headingEl.textContent = "Unlock Pathfindr Pass";
      const offerNameEl = upgradeVeilEl.querySelector(".veil-offer-name");
      if (offerNameEl) offerNameEl.textContent = "Pathfindr Pass";
      const betaNoteEl = upgradeVeilEl.querySelector(".veil-beta-note");
      if (betaNoteEl) betaNoteEl.textContent = "One-time lifetime unlock. No subscription.";
      const themesHeading = upgradeVeilEl.querySelector(".veil-themes-heading");
      if (themesHeading && /coming soon/i.test(themesHeading.textContent || "")) {
        themesHeading.textContent = "All 10 Sky Themes Included";
      }
      const themesSub = upgradeVeilEl.querySelector(".veil-themes-sub");
      if (themesSub && /coming soon/i.test(themesSub.textContent || "")) {
        themesSub.textContent = "Archival Free \u00b7 9 Unlock";
      }
      for (const li of upgradeVeilEl.querySelectorAll(".veil-feature-list li")) {
        if (/\(more coming soon\)/i.test(li.textContent || "")) {
          li.textContent = li.textContent.replace(/\s*\(more coming soon\)/gi, "");
        }
      }
      // Apple HIG 4.8: Sign in with Apple buttons must never abbreviate to bare "Apple"
      for (const appleSpan of document.querySelectorAll("#btn-upgrade-apple span, #btn-birth-gate-apple span")) {
        appleSpan.textContent = "Continue with Apple";
      }
    }
    // Sync every price-bearing kicker & button across upgrade veil, birth gate, and theme preview whisper (Law 3.1.1 & Apple 2.2)
    const chromeKicker = upgradeVeilEl?.querySelector?.(".veil-chrome-brand .veil-kicker");
    if (chromeKicker) {
      chromeKicker.textContent = nativeIOS
        ? `Pathfindr Pass \u00b7 ${folioPriceLabel}`
        : `Early Access \u00b7 ${folioPriceLabel}`;
    }
    if (typeof document !== "undefined") {
      const birthEarlyBtn = document.getElementById("btn-birth-gate-early-access");
      if (birthEarlyBtn) {
        birthEarlyBtn.textContent = nativeIOS
          ? (folioShortPrice ? `Pathfindr Pass (${folioShortPrice})` : "Pathfindr Pass")
          : `Early Access (${folioShortPrice})`;
      }
      const previewUnlockBtn = document.getElementById("btn-theme-preview-unlock");
      if (previewUnlockBtn) {
        previewUnlockBtn.textContent = nativeIOS && !folioShortPrice
          ? "Unlock all 10"
          : `Unlock all 10 (${folioShortPrice})`;
      }
      for (const cta of document.querySelectorAll("[data-theme-lock-cta]")) {
        const fmt = cta.getAttribute("data-theme-lock-cta");
        if (nativeIOS) {
          cta.textContent = fmt === "all10"
            ? (folioShortPrice ? `All 10 (${folioShortPrice}) \u2192` : "All 10 \u2192")
            : (folioShortPrice ? `Pathfindr Pass (${folioShortPrice})` : "Pathfindr Pass");
        } else {
          cta.textContent = fmt === "all10"
            ? `All 10 (${folioShortPrice}) \u2192`
            : `Early Access (${folioShortPrice})`;
        }
      }
    }
    if (upgradeInviteBlockEl) {
      upgradeInviteBlockEl.hidden = nativeIOS || hasEarlyAccess;
    }

    const pendingInvite = nativeIOS ? null : getPendingInviteCode();
    if (upgradeOfferPriceEl) {
      upgradeOfferPriceEl.textContent = pendingInvite && !hasEarlyAccess
        ? `$0 with invite ${pendingInvite} (normally ${folioPriceLabel})`
        : folioPriceLabel;
    }
    if (upgradeContextEl) {
      upgradeContextEl.textContent = pendingInvite && !hasEarlyAccess
        ? `Your free Early Access invite (${pendingInvite}) unlocks the ${folioShortPrice} edition for life — all 10 themes, sky veils, up to 10 saved birth charts, full time travel, and Leda’s 6 lessons.`
        : describeLockedFeatureContext(activeLockInfo, getThemeMeta);
    }
    if (upgradeTierStatusEl) {
      const auth = getAuth();
      const email = auth?.currentUser?.email;
      const activeTierLabel = nativeIOS && entState.tier === "full_folio" ? "Pathfindr Pass" : tierMeta.name;
      upgradeTierStatusEl.textContent = hasEarlyAccess
        ? `Active: ${activeTierLabel}${email ? ` \u00b7 ${email}` : ""}`
        : (signedIn
            ? `Signed in${email ? ` as ${email}` : ""} \u00b7 Free Account`
            : "Guest \u00b7 Tonight\u2019s Sky & Daily Rundown");
    }
    if (upgradeAuthBlockEl) {
      // Apple 5.1.1(v): Never place a sign-in wall above native iOS In-App Purchase!
      upgradeAuthBlockEl.hidden = nativeIOS || signedIn || hasEarlyAccess;
    }
    if (upgradeEmailForm && upgradeEmailToggleBtn) {
      upgradeEmailForm.hidden = !upgradeEmailExpanded;
    }
    if (upgradeOtpInput) {
      upgradeOtpInput.hidden = !upgradeOtpSent;
    }
    if (upgradeEmailSubmitBtn) {
      upgradeEmailSubmitBtn.textContent = upgradeOtpSent ? "Verify 6-Digit Code" : "Send Sign-In Link";
    }
    if (upgradeInviteToggleBtn) {
      upgradeInviteToggleBtn.hidden = nativeIOS || hasEarlyAccess;
      upgradeInviteToggleBtn.setAttribute("aria-expanded", String(inviteCodeExpanded));
    }
    if (upgradeInviteForm) {
      upgradeInviteForm.hidden = nativeIOS || hasEarlyAccess || !inviteCodeExpanded;
    }
    if (upgradeInviteInput && pendingInvite && !upgradeInviteInput.value) {
      upgradeInviteInput.value = pendingInvite;
    }
    const ctaText = pendingInvite
      ? (signedIn
          ? `Claim Free Early Access · Invite ${pendingInvite}`
          : `Sign in above to claim Free Early Access`)
      : nativeIOS
        ? (folioShortPrice ? `Unlock Pathfindr Pass \u00b7 ${folioPriceLabel}` : "Unlock Pathfindr Pass")
        : `Unlock Early Access · ${folioPriceLabel}`;
    for (const btn of [upgradeCheckoutBtn, upgradeCheckoutMobileBtn]) {
      if (!btn) continue;
      btn.hidden = hasEarlyAccess;
      btn.disabled = upgradeBusy;
      btn.textContent = ctaText;
    }
    syncInviteWhisperUi();
  }

  function syncInviteWhisperUi({ customMessage = null, celebrate = false } = {}) {
    if (!inviteWhisperEl) return;
    if (customMessage) {
      inviteWhisperEl.hidden = false;
      inviteWhisperEl.dataset.state = celebrate ? "claimed" : "notice";
      if (inviteWhisperTextEl) inviteWhisperTextEl.textContent = customMessage;
      if (inviteWhisperCtaBtn) inviteWhisperCtaBtn.hidden = true;
      if (inviteWhisperDismissBtn) inviteWhisperDismissBtn.hidden = false;
      return;
    }
    const entState = entitlements?.getState?.() || { tier: "free" };
    const hasEarlyAccess = entState.tier === "full_folio" || entState.tier === "daily_oracle";
    const pendingInvite = isNativeIOS() ? null : getPendingInviteCode();
    if (!pendingInvite || hasEarlyAccess || inviteWhisperDismissed || upgradeOpen || birthGateOpen) {
      inviteWhisperEl.hidden = true;
      return;
    }
    const signedIn = isUserSignedIn();
    const seatsNote = activeInviteMeta && Number.isFinite(activeInviteMeta.seatsRemaining) && activeInviteMeta.seatsRemaining > 1
      ? ` \u00b7 ${activeInviteMeta.seatsRemaining} spots left`
      : "";
    inviteWhisperEl.hidden = false;
    inviteWhisperEl.dataset.state = "pending";
    if (inviteWhisperTextEl) {
      const sp = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
      inviteWhisperTextEl.textContent = signedIn
        ? `Free Early Access invite (${pendingInvite}) ready${seatsNote}`
        : `Free Early Access invite (${pendingInvite})${seatsNote} \u00b7 Try now or sign in free to unlock (${sp} edition)`;
    }
    if (inviteWhisperCtaBtn) {
      inviteWhisperCtaBtn.hidden = false;
      inviteWhisperCtaBtn.textContent = signedIn ? "Activate Free Access" : "Claim Free Access";
    }
    if (inviteWhisperDismissBtn) {
      inviteWhisperDismissBtn.hidden = false;
    }
  }

  async function validatePendingInviteStatus(codeOverride = null) {
    if (isNativeIOS()) return null;
    const code = normalizeClientInviteCode(codeOverride || getPendingInviteCode());
    if (!code) return null;
    try {
      const res = await fetch(resolveInviteApiUrl(code), { method: "GET" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) return null;
      if (json.valid === false) {
        clearPendingInviteCode();
        activeInviteMeta = null;
        const msg = json.exhausted
          ? `All spots for invite ${code} have been claimed.`
          : json.expired
            ? `Invite ${code} has expired.`
            : `Invite code ${code} is not active.`;
        syncInviteWhisperUi({ customMessage: msg });
        setTimeout(() => {
          if (inviteWhisperEl?.dataset?.state === "notice") inviteWhisperEl.hidden = true;
        }, 5000);
        return json;
      }
      activeInviteMeta = json;
      syncUpgradeUi();
      return json;
    } catch {
      return null;
    }
  }

  async function redeemInviteCodeNow(rawCode = null, { silent = false } = {}) {
    if (isNativeIOS()) return { ok: false, reason: "ios_unsupported" };
    const code = normalizeClientInviteCode(rawCode || getPendingInviteCode());
    if (!code) {
      if (!silent) setUpgradeStatus("Enter a valid invite code (letters, numbers, dashes or underscores).");
      return { ok: false, reason: "invalid_format" };
    }
    if (inviteRedeemInFlight) return { ok: false, reason: "in_flight" };
    const auth = await ensureAuthReady(silent ? () => {} : setUpgradeStatus);
    if (!auth) return { ok: false, reason: "auth_unavailable" };
    if (!isUserSignedIn()) {
      setPendingInviteCode(code);
      if (!silent) {
        const sp = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
        setUpgradeStatus(`Invite ${code} saved. Sign in above with Apple, Google, Facebook, X, or Email to claim Early Access (${sp} edition) free for life.`);
      }
      syncUpgradeUi();
      return { ok: false, reason: "auth_required", saved: true };
    }
    const entState = entitlements?.getState?.() || { tier: "free" };
    if (entState.tier === "full_folio" || entState.tier === "daily_oracle") {
      clearPendingInviteCode();
      syncUpgradeUi();
      if (!silent) setUpgradeStatus("Early Access is already active on your account.");
      return { ok: true, alreadyUnlocked: true, tier: entState.tier };
    }

    inviteRedeemInFlight = true;
    upgradeBusy = true;
    if (!silent) setUpgradeStatus(`Claiming free Early Access with invite ${code}\u2026`);
    syncUpgradeUi();
    try {
      const sessRes = await auth.client?.auth?.getSession?.();
      const accessToken = sessRes?.data?.session?.access_token || "";
      if (!accessToken) {
        if (!silent) setUpgradeStatus("Please sign in again to claim your invite.");
        return { ok: false, reason: "missing_token" };
      }
      const res = await fetch(resolveInviteApiUrl(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ code }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok || !json?.unlocked) {
        if (["INVALID_INVITE", "INVITE_EXHAUSTED", "INVITE_EXPIRED", "INVITE_INACTIVE"].includes(json?.code)) {
          clearPendingInviteCode();
          activeInviteMeta = null;
        }
        const errMsg = json?.error || "Could not redeem that invite code right now.";
        if (!silent) setUpgradeStatus(errMsg);
        else {
          syncInviteWhisperUi({ customMessage: errMsg });
          setTimeout(() => {
            if (inviteWhisperEl?.dataset?.state === "notice") inviteWhisperEl.hidden = true;
          }, 5500);
        }
        return { ok: false, error: errMsg, code: json?.code || "FAILED" };
      }

      clearPendingInviteCode();
      activeInviteMeta = null;
      inviteCodeExpanded = false;
      if (typeof auth.refreshProfile === "function") {
        await auth.refreshProfile().catch(() => {});
      }
      if (auth.currentProfile && typeof entitlements?.syncFromServerProfile === "function") {
        entitlements.syncFromServerProfile(auth.currentProfile, { source: "invite_code" });
      } else {
        entitlements?.setTier?.(json.tier === "daily_oracle" ? "daily_oracle" : "full_folio", {
          unlockedVia: "invite_code",
        });
      }
      const sp = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
      const successMsg = json.alreadyUnlocked
        ? `Early Access (${sp} edition) is already active on your account.`
        : `Early Access (${sp} edition) unlocked free for life. Welcome to Pathfindr.`;
      if (!silent) setUpgradeStatus(successMsg);
      if (upgradeOpen) {
        setTimeout(() => closeUpgrade(), 950);
      }
      syncInviteWhisperUi({ customMessage: successMsg, celebrate: true });
      setTimeout(() => {
        if (inviteWhisperEl?.dataset?.state === "claimed") inviteWhisperEl.hidden = true;
      }, 6500);
      try {
        if (!isNativeIOS()) {
          window.PathfindrTelemetry?.track?.("heavens_invite_redeemed", {
            invite_code: code,
            already_unlocked: Boolean(json.alreadyUnlocked),
          }, { funnelStep: "invite_redeemed", urgent: true });
        }
      } catch {}
      if (typeof onInviteClaimed === "function") {
        try { onInviteClaimed(json); } catch {}
      }
      return json;
    } catch (err) {
      const msg = err?.message || "Could not reach invite verification right now.";
      if (!silent) setUpgradeStatus(msg);
      return { ok: false, error: msg };
    } finally {
      inviteRedeemInFlight = false;
      upgradeBusy = false;
      syncUpgradeUi();
    }
  }

  async function tryAutoRedeemPendingInvite() {
    if (isNativeIOS()) return null;
    const code = getPendingInviteCode();
    if (!code || !isUserSignedIn()) return null;
    const entState = entitlements?.getState?.() || { tier: "free" };
    if (entState.tier === "full_folio" || entState.tier === "daily_oracle") {
      clearPendingInviteCode();
      syncUpgradeUi();
      return null;
    }
    return redeemInviteCodeNow(code, { silent: !upgradeOpen });
  }

  function syncBirthGateUi() {
    if (!birthGateVeilEl) return;
    if (birthOtpInput) {
      birthOtpInput.hidden = !birthOtpSent;
    }
    if (birthEmailSubmitBtn) {
      birthEmailSubmitBtn.textContent = birthOtpSent ? "Verify 6-Digit Code" : "Continue with Email";
    }
    const isSaveBirth = activeBirthIntent === "save_birth";
    if (birthHeadingEl) {
      birthHeadingEl.textContent = isSaveBirth
        ? "Save your Birth Sky"
        : "One quiet step to your custom star map";
    }
    if (birthSampleBtn) {
      birthSampleBtn.hidden = isSaveBirth;
      const nextSep = birthSampleBtn.nextElementSibling;
      if (nextSep && nextSep.classList?.contains("veil-sep")) {
        nextSep.hidden = isSaveBirth;
      }
    }
    if (birthStayBtn) {
      birthStayBtn.textContent = isSaveBirth ? "Keep exploring without saving" : "Stay on Today";
    }
    if (birthSubtitleEl) {
      const pendingInvite = isNativeIOS() ? null : getPendingInviteCode();
      const sp = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
      birthSubtitleEl.textContent = pendingInvite
        ? isSaveBirth
          ? `Your free Early Access invite (${pendingInvite}) is ready. Sign in free to save your Birth Sky and unlock the ${sp} Early Access edition for life.`
          : `Your free Early Access invite (${pendingInvite}) is ready. Sign in free to cast your Birth Sky and unlock the ${sp} Early Access edition for life.`
        : isSaveBirth
          ? "Sign in free to save your personal Birth Sky on this device and keep your preferences synced across devices."
          : activeBirthIntent === "edit_birth"
            ? "Sign in free to cast and save your personal Birth Sky. Computed locally on this device and never sold."
            : "Sign in free to cast your personal Birth Sky, like the living chart shimmering behind this veil. Tonight\u2019s geolocated sky and daily rundown remain free anytime.";
    }
  }

  function handleEscape(e) {
    if (e.key !== "Escape") return;
    if (upgradeOpen) {
      e.preventDefault();
      closeUpgrade();
    } else if (birthGateOpen) {
      e.preventDefault();
      closeBirthGate();
    }
  }

  function syncEscapeListener() {
    if (typeof window === "undefined") return;
    if (upgradeOpen || birthGateOpen) {
      window.addEventListener("keydown", handleEscape);
    } else {
      window.removeEventListener("keydown", handleEscape);
    }
  }

  function openUpgrade(lockInfo = null) {
    if (!upgradeVeilEl) return;
    if (birthGateOpen) closeBirthGate({ restoreFocus: false });
    hideThemePreviewWhisper();
    activeLockInfo = lockInfo || null;
    if (typeof onOpen === "function") onOpen("upgrade");
    if (typeof document !== "undefined" && !upgradeOpen) {
      lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    upgradeOpen = true;
    upgradeVeilEl.hidden = false;
    setUpgradeEmailExpanded(upgradeOtpSent);
    setUpgradeStatus("");
    syncUpgradeUi();
    // On iOS, if StoreKit offerings haven't loaded yet, retry loading and refresh localized priceString
    if (isNativeIOS() && typeof window !== "undefined" && window.PathfindrPayments) {
      const hasProducts = Array.isArray(window.PathfindrPayments.products) && window.PathfindrPayments.products.length > 0;
      if (!hasProducts) {
        Promise.resolve()
          .then(async () => {
            if (!window.PathfindrPayments.initialized || !window.PathfindrPayments.Purchases) {
              await window.PathfindrPayments.init?.();
            }
            if (!window.PathfindrPayments.products?.length) {
              await window.PathfindrPayments.loadProducts?.();
            }
          })
          .then(() => { if (upgradeOpen) syncUpgradeUi(); })
          .catch(() => {});
      }
    }
    selectShowcasePlate(activeLockInfo?.presetId || "GILDED_OBSIDIAN", { updateContext: false });
    if (upgradeScrollEl) upgradeScrollEl.scrollTop = 0;
    upgradeVeilEl.scrollTop = 0;
    syncEscapeListener();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (upgradeScrollEl) upgradeScrollEl.scrollTop = 0;
        upgradeCloseBtn?.focus?.({ preventScroll: true });
      });
    }
  }

  function closeUpgrade({ restoreFocus = true } = {}) {
    if (!upgradeVeilEl || !upgradeOpen) return;
    upgradeOpen = false;
    upgradeVeilEl.hidden = true;
    syncEscapeListener();
    if (restoreFocus && lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      try { lastFocusedEl.focus({ preventScroll: true }); } catch {}
      lastFocusedEl = null;
    }
  }

  function openBirthGate({ intent = "birth_mode", reason = null } = {}) {
    if (!birthGateVeilEl) return;
    if (upgradeOpen) closeUpgrade({ restoreFocus: false });
    hideThemePreviewWhisper();
    activeBirthIntent = intent || "birth_mode";
    if (typeof onOpen === "function") onOpen("birth_gate");
    if (typeof document !== "undefined" && !birthGateOpen) {
      lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    birthGateOpen = true;
    birthGateVeilEl.hidden = false;
    setBirthStatus(reason || "");
    syncBirthGateUi();
    if (birthScrollEl) birthScrollEl.scrollTop = 0;
    birthGateVeilEl.scrollTop = 0;
    syncEscapeListener();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (birthScrollEl) birthScrollEl.scrollTop = 0;
        (birthCloseBtn || birthEmailInput)?.focus?.({ preventScroll: true });
      });
    }
  }

  function closeBirthGate({ restoreFocus = true } = {}) {
    if (!birthGateVeilEl || !birthGateOpen) return;
    birthGateOpen = false;
    birthGateVeilEl.hidden = true;
    syncEscapeListener();
    if (restoreFocus && lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      try { lastFocusedEl.focus({ preventScroll: true }); } catch {}
      lastFocusedEl = null;
    }
  }

  function showThemePreviewWhisper({
    label = "",
    mode = "hover",
    durationMs = 4000,
    onUnlock = null,
  } = {}) {
    if (!whisperEl) return;
    activeWhisperOnUnlock = typeof onUnlock === "function" ? onUnlock : null;
    whisperEl.dataset.previewMode = mode;
    if (whisperTextEl) {
      whisperTextEl.textContent = mode === "tap"
        ? `Previewing ${label} \u00b7 Reverts shortly`
        : `Previewing ${label} \u00b7 Click to preview`;
    }
    if (whisperUnlockBtn) {
      whisperUnlockBtn.hidden = mode !== "tap";
    }
    if (whisperDismissBtn) {
      whisperDismissBtn.hidden = mode !== "tap";
    }
    if (whisperProgressEl) {
      whisperProgressEl.hidden = mode !== "tap";
      if (mode === "tap") {
        whisperProgressEl.style.transition = "none";
        whisperProgressEl.style.transform = "scaleX(1)";
        // Force reflow so hairline sweeps smoothly from 1 -> 0
        void whisperProgressEl.offsetWidth;
        whisperProgressEl.style.transition = `transform ${Math.max(500, durationMs)}ms linear`;
        whisperProgressEl.style.transform = "scaleX(0)";
      }
    }
    whisperEl.hidden = false;
  }

  function hideThemePreviewWhisper() {
    if (!whisperEl) return;
    whisperEl.hidden = true;
    activeWhisperOnUnlock = null;
    if (whisperProgressEl) {
      whisperProgressEl.style.transition = "none";
      whisperProgressEl.style.transform = "scaleX(0)";
    }
  }

  // Backdrop click dismissal (clicking directly on the blurred veil backdrop or scroll gutter)
  upgradeVeilEl?.addEventListener("click", (e) => {
    if (e.target === upgradeVeilEl || e.target === upgradeScrollEl) closeUpgrade();
  });
  birthGateVeilEl?.addEventListener("click", (e) => {
    if (e.target === birthGateVeilEl || e.target === birthScrollEl) closeBirthGate();
  });

  upgradeCloseBtn?.addEventListener("click", () => closeUpgrade());
  upgradeNotNowBtn?.addEventListener("click", () => closeUpgrade());
  upgradeNotNowMobileBtn?.addEventListener("click", () => closeUpgrade());
  birthCloseBtn?.addEventListener("click", () => closeBirthGate());
  birthStayBtn?.addEventListener("click", () => closeBirthGate());

  for (const plateBtn of upgradePlateBtns) {
    plateBtn.addEventListener("click", () => {
      selectShowcasePlate(plateBtn.dataset.veilPreset, { updateContext: true });
    });
  }

  for (const veilBtn of upgradeVeilPreviewBtns) {
    veilBtn.addEventListener("click", () => {
      selectTarotVeilPreview(veilBtn);
    });
  }

  upgradeEmailToggleBtn?.addEventListener("click", () => {
    const next = !upgradeEmailExpanded;
    setUpgradeEmailExpanded(next);
    if (next) {
      upgradeEmailInput?.focus?.({ preventScroll: true });
    }
  });

  birthSampleBtn?.addEventListener("click", () => {
    closeBirthGate({ restoreFocus: false });
    if (typeof onPreviewSampleBirth === "function") onPreviewSampleBirth();
  });

  birthUpgradeLinkBtn?.addEventListener("click", () => {
    openUpgrade({
      featureKey: "all_finishes",
      reason: isNativeIOS()
        ? "Pathfindr Pass unlocks all 10 sky themes, all sky veils, up to 10 saved birth charts, full time travel, and all 6 Leda lessons."
        : "Early Access unlocks all 10 themes (more coming soon), up to 10 saved birth charts, and 10% lifetime store savings.",
    });
  });

  // Social sign-in handlers (Upgrade & Birth Gate)
  async function runSocialAuth(providerLabel, invokeFn, { setStatusFn, markBirthIntent = false }) {
    if (upgradeBusy || birthBusy) return;
    upgradeBusy = true;
    birthBusy = true;
    setStatusFn(`Opening Sign in with ${providerLabel}\u2026`);
    try {
      if (!isNativeIOS()) {
        window.PathfindrTelemetry?.track?.("heavens_signin_started", {
          provider: String(providerLabel || "social").toLowerCase(),
          surface: markBirthIntent ? "birth_gate" : "upgrade_veil",
        }, { funnelStep: "heavens_signin_started", urgent: true });
      }
    } catch {}
    if (markBirthIntent) markPendingBirthAfterAuth();
    try {
      const auth = await ensureAuthReady(setStatusFn);
      if (!auth) return;
      const res = await invokeFn(auth);
      if (!res?.success) {
        setStatusFn(res?.error || `${providerLabel} sign-in did not complete.`);
      } else if (res?.nativeApple) {
        setStatusFn("Signed in with Apple.");
      } else {
        setStatusFn(`Redirecting to ${providerLabel}\u2026`);
      }
    } finally {
      upgradeBusy = false;
      birthBusy = false;
      syncUpgradeUi();
      syncBirthGateUi();
    }
  }

  upgradeAppleBtn?.addEventListener("click", () =>
    runSocialAuth("Apple", (a) => a.signInWithApple(), { setStatusFn: setUpgradeStatus })
  );
  upgradeGoogleBtn?.addEventListener("click", () =>
    runSocialAuth("Google", (a) => a.signInWithGoogle(), { setStatusFn: setUpgradeStatus })
  );
  upgradeFacebookBtn?.addEventListener("click", () =>
    runSocialAuth("Facebook", (a) => a.signInWithFacebook(), { setStatusFn: setUpgradeStatus })
  );
  upgradeXBtn?.addEventListener("click", () =>
    runSocialAuth("X", (a) => a.signInWithX(), { setStatusFn: setUpgradeStatus })
  );
  birthAppleBtn?.addEventListener("click", () =>
    runSocialAuth("Apple", (a) => a.signInWithApple(), { setStatusFn: setBirthStatus, markBirthIntent: true })
  );
  birthGoogleBtn?.addEventListener("click", () =>
    runSocialAuth("Google", (a) => a.signInWithGoogle(), { setStatusFn: setBirthStatus, markBirthIntent: true })
  );
  birthFacebookBtn?.addEventListener("click", () =>
    runSocialAuth("Facebook", (a) => a.signInWithFacebook(), { setStatusFn: setBirthStatus, markBirthIntent: true })
  );
  birthXBtn?.addEventListener("click", () =>
    runSocialAuth("X", (a) => a.signInWithX(), { setStatusFn: setBirthStatus, markBirthIntent: true })
  );

  // Email Magic Link + 6-digit OTP sign-in (Upgrade Veil)
  upgradeEmailForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (upgradeBusy) return;
    const email = String(upgradeEmailInput?.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setUpgradeStatus("Enter a valid email address.");
      return;
    }
    const otp = String(upgradeOtpInput?.value || "").trim();
    upgradeBusy = true;
    if (upgradeEmailSubmitBtn) upgradeEmailSubmitBtn.disabled = true;
    try {
      if (!isNativeIOS()) {
        window.PathfindrTelemetry?.track?.("heavens_signin_started", {
          provider: "email_magic",
          surface: "upgrade_veil",
        }, { funnelStep: "heavens_signin_started", urgent: true });
      }
    } catch {}
    try {
      const auth = await ensureAuthReady(setUpgradeStatus);
      if (!auth) return;
      if (upgradeOtpSent && otp) {
        setUpgradeStatus("Verifying code\u2026");
        const res = await auth.verifyEmailOtp(email, otp);
        if (res?.success) {
          upgradeOtpSent = false;
          if (upgradeOtpInput) upgradeOtpInput.value = "";
          setUpgradeStatus(isNativeIOS() ? "Signed in. Tap below to unlock Pathfindr Pass." : "Signed in. Tap below to unlock Early Access.");
          if (isNativeIOS()) {
            await entitlements?.refreshNativeEntitlements?.();
          } else {
            await entitlements?.restorePurchases?.();
          }
        } else {
          setUpgradeStatus(res?.error || "Verification code did not match.");
        }
      } else {
        setUpgradeStatus("Sending one-click sign-in link\u2026");
        const res = await auth.signInWithMagicLink(email);
        if (res?.success) {
          upgradeOtpSent = true;
          setUpgradeStatus("Check your inbox for your sign-in link or enter the 6-digit code below.");
        } else {
          setUpgradeStatus(res?.error || "Could not send sign-in link right now.");
        }
      }
    } finally {
      upgradeBusy = false;
      if (upgradeEmailSubmitBtn) upgradeEmailSubmitBtn.disabled = false;
      syncUpgradeUi();
    }
  });

  // Email Magic Link + 6-digit OTP sign-in (Birth Gate Veil)
  birthEmailForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (birthBusy) return;
    const email = String(birthEmailInput?.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setBirthStatus("Enter a valid email address.");
      return;
    }
    const otp = String(birthOtpInput?.value || "").trim();
    birthBusy = true;
    if (birthEmailSubmitBtn) birthEmailSubmitBtn.disabled = true;
    markPendingBirthAfterAuth();
    try {
      if (!isNativeIOS()) {
        window.PathfindrTelemetry?.track?.("heavens_signin_started", {
          provider: "email_magic",
          surface: "birth_gate",
        }, { funnelStep: "heavens_signin_started", urgent: true });
      }
    } catch {}
    try {
      const auth = await ensureAuthReady(setBirthStatus);
      if (!auth) return;
      if (birthOtpSent && otp) {
        setBirthStatus("Verifying code\u2026");
        const res = await auth.verifyEmailOtp(email, otp);
        if (res?.success) {
          birthOtpSent = false;
          if (birthOtpInput) birthOtpInput.value = "";
          setBirthStatus("Welcome in.");
          if (isNativeIOS()) {
            await entitlements?.refreshNativeEntitlements?.();
          } else {
            await entitlements?.restorePurchases?.();
          }
          closeBirthGate({ restoreFocus: false });
          if (typeof onBirthAuthenticated === "function") {
            onBirthAuthenticated({ intent: activeBirthIntent });
          }
        } else {
          setBirthStatus(res?.error || "Verification code did not match.");
        }
      } else {
        setBirthStatus("Sending one-click sign-in link\u2026");
        const res = await auth.signInWithMagicLink(email);
        if (res?.success) {
          birthOtpSent = true;
          setBirthStatus("Check your inbox for your one-click link or 6-digit code.");
        } else {
          setBirthStatus(res?.error || "Could not send sign-in link right now.");
        }
      }
    } finally {
      birthBusy = false;
      if (birthEmailSubmitBtn) birthEmailSubmitBtn.disabled = false;
      syncBirthGateUi();
    }
  });

  // Early Access Checkout CTA (Apple 5.1.1(v): iOS allows direct StoreKit IAP as Guest; Web requires account for Stripe sync)
  async function handleUpgradeCheckout() {
    if (upgradeBusy) return;
    const nativeIOS = isNativeIOS();
    const pendingInvite = nativeIOS ? null : getPendingInviteCode();
    if (!nativeIOS && !isUserSignedIn()) {
      const sp = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
      setUpgradeStatus(
        pendingInvite
          ? `Sign in with Apple, Google, Facebook, X, or Email above to claim Early Access (${sp} edition) free with invite ${pendingInvite}.`
          : "Sign in with Apple, Google, Facebook, X, or Email above so Early Access stays linked to your account."
      );
      if (upgradeAuthBlockEl && !upgradeAuthBlockEl.hidden) {
        try {
          upgradeAuthBlockEl.scrollIntoView({ behavior: "smooth", block: "center" });
        } catch {}
      }
      return;
    }
    if (pendingInvite) {
      await redeemInviteCodeNow(pendingInvite, { silent: false });
      return;
    }
    upgradeBusy = true;
    syncUpgradeUi();
    try {
      if (!isNativeIOS()) {
        const webUsd = (HEAVENS_PRICING.tiers.full_folio?.priceCents || 300) / 100;
        window.PathfindrTelemetry?.track?.("heavens_checkout_started", {
          product_key: "heavens_full_folio",
          value_usd: webUsd,
          currency: "USD",
        }, { funnelStep: "heavens_checkout_started", urgent: true });
      }
    } catch {}
    setUpgradeStatus("Connecting to secure checkout\u2026");
    try {
      if (typeof window !== "undefined" && typeof window.PathfindrPayments?.purchaseDigitalProduct === "function") {
        const result = await window.PathfindrPayments.purchaseDigitalProduct("heavens_full_folio", {
          successUrl: `${window.location.origin}/heavens/?checkout=success&sku=heavens_full_folio&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${window.location.origin}/heavens/?checkout=cancelled`,
        });
        if (result?.redirected || result?.pending) {
          setUpgradeStatus(
            nativeIOS
              ? "Waiting for App Store confirmation\u2026 Pathfindr Pass unlocks automatically once approved."
              : "Redirecting to secure checkout\u2026 Early Access unlocks automatically once payment is verified."
          );
        } else if (result?.success) {
          const mapped = entitlements?.applyPaymentsEntitlementResult?.(result, result.channel || "digital_purchase");
          if (!mapped) {
            entitlements?.setTier?.("full_folio", { unlockedVia: result.channel || "digital_purchase" });
          }
          setUpgradeStatus(isNativeIOS() ? "Pathfindr Pass unlocked." : "Early Access unlocked — welcome to Pathfindr.");
          setTimeout(() => closeUpgrade(), 900);
        } else if (result?.cancelled) {
          setUpgradeStatus("Checkout cancelled.");
        } else {
          setUpgradeStatus(result?.error || "Checkout is temporarily unavailable. Please try again in a moment.");
        }
      } else {
        setUpgradeStatus("Payments module is loading. Please try again in a moment.");
      }
    } catch (err) {
      setUpgradeStatus(err?.message || "Could not start checkout right now.");
    } finally {
      upgradeBusy = false;
      syncUpgradeUi();
    }
  }

  async function handleUpgradeRestore() {
    if (upgradeBusy || !entitlements) return;
    upgradeBusy = true;
    setUpgradeStatus("Checking previous purchases\u2026");
    try {
      const res = await entitlements.restorePurchases();
      const tierLabel = isNativeIOS()
        ? (res.tier === "full_folio" ? "Pathfindr Pass" : (res.tier === "daily_oracle" ? "Guided Briefings" : res.tier.replace("_", " ")))
        : (res.tier === "full_folio" ? "Early Access" : res.tier.replace("_", " "));
      setUpgradeStatus(
        res.restored
          ? `Restored ${tierLabel} membership.`
          : (res.error || (isNativeIOS() ? "No prior App Store purchases found." : "No prior purchases found for this account."))
      );
    } finally {
      upgradeBusy = false;
      syncUpgradeUi();
    }
  }

  upgradeCheckoutBtn?.addEventListener("click", handleUpgradeCheckout);
  upgradeCheckoutMobileBtn?.addEventListener("click", handleUpgradeCheckout);
  upgradeRestoreBtn?.addEventListener("click", handleUpgradeRestore);
  upgradeRestoreMobileBtn?.addEventListener("click", handleUpgradeRestore);

  upgradeInviteToggleBtn?.addEventListener("click", () => {
    inviteCodeExpanded = !inviteCodeExpanded;
    syncUpgradeUi();
    if (inviteCodeExpanded) upgradeInviteInput?.focus?.();
  });

  upgradeInviteForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isNativeIOS()) return;
    const entered = normalizeClientInviteCode(upgradeInviteInput?.value || "");
    if (!entered) {
      setUpgradeStatus("Enter a valid invite code (letters, numbers, dashes or underscores).");
      return;
    }
    setPendingInviteCode(entered);
    await redeemInviteCodeNow(entered, { silent: false });
  });

  inviteWhisperCtaBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isNativeIOS()) return;
    const pendingInvite = getPendingInviteCode();
    const sp = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
    if (isUserSignedIn() && pendingInvite) {
      redeemInviteCodeNow(pendingInvite, { silent: false });
    } else {
      openUpgrade({
        featureKey: "all_finishes",
        reason: pendingInvite
          ? `Sign in free below to claim our ${sp} Early Access edition for life with invite ${pendingInvite}.`
          : null,
      });
    }
  });

  inviteWhisperDismissBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    inviteWhisperDismissed = true;
    if (inviteWhisperEl) inviteWhisperEl.hidden = true;
  });

  // Theme preview whisper events
  whisperEl?.addEventListener("pointerenter", () => {
    if (typeof onWhisperHoverChange === "function") onWhisperHoverChange(true);
  });
  whisperEl?.addEventListener("pointerleave", () => {
    if (typeof onWhisperHoverChange === "function") onWhisperHoverChange(false);
  });
  whisperUnlockBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const cb = activeWhisperOnUnlock;
    hideThemePreviewWhisper();
    if (typeof cb === "function") cb();
    else openUpgrade({ featureKey: "all_finishes" });
  });
  whisperDismissBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    hideThemePreviewWhisper();
    if (typeof onDismissWhisper === "function") onDismissWhisper();
  });

  entitlements?.onChange?.(() => syncUpgradeUi());
  if (typeof window !== "undefined") {
    window.addEventListener("pathfindr:products-loaded", () => syncUpgradeUi());
  }
  // Hydrate localized price & iOS guards immediately on mount so pre-hydration text never flashes!
  syncUpgradeUi();

  function handleAuthStateUpdate(user) {
    syncUpgradeUi();
    syncBirthGateUi();
    if (!isNativeIOS() && user && getPendingInviteCode()) {
      tryAutoRedeemPendingInvite().catch(() => {});
    }
    if (user && birthGateOpen) {
      closeBirthGate({ restoreFocus: false });
      if (typeof onBirthAuthenticated === "function") {
        onBirthAuthenticated({ intent: activeBirthIntent });
      }
    }
  }

  return {
    openUpgrade,
    closeUpgrade,
    isUpgradeOpen: () => upgradeOpen,
    openBirthGate,
    closeBirthGate,
    isBirthGateOpen: () => birthGateOpen,
    showThemePreviewWhisper,
    hideThemePreviewWhisper,
    handleAuthStateUpdate,
    validatePendingInviteStatus,
    redeemInviteCodeNow,
    tryAutoRedeemPendingInvite,
    sync: () => {
      syncUpgradeUi();
      syncBirthGateUi();
    },
  };
}
